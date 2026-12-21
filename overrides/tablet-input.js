import { InputCoordinator, GraphicsWindowUI } from 'canvas-wasi';
import { copySharedFrame } from './mobile-framebuffer.js';
import { bindFPSSelect, readFPS, setFrameRate, frameRateWord } from './fps-preference.js';
import { isMemoryConstrainedDevice } from './runtime-stability.js';

const keymap = {
	Space:32, Escape:256, Enter:257, Tab:258, Backspace:259, Delete:261,
	ArrowRight:262, ArrowLeft:263, ArrowDown:264, ArrowUp:265,
	ShiftLeft:340, ShiftRight:344, ControlLeft:341, ControlRight:345,
	AltLeft:342, AltRight:346, Home:268, End:269, PageUp:266, PageDown:267,
	Semicolon:59, Equal:61, Comma:44, Minus:45, Period:46, Slash:47,
	Backquote:96, BracketLeft:91, Backslash:92, BracketRight:93, Quote:39,
};
for (let n=0;n<26;n++) keymap['Key'+String.fromCharCode(65+n)]=65+n;
for (let n=0;n<10;n++) keymap['Digit'+n]=48+n;
for (let n=1;n<=12;n++) keymap['F'+n]=289+n;

function installInput(coordinator, canvas, popup) {
	const doc=canvas.ownerDocument, win=popup||doc.defaultView;
	const cleanup=[], timers=new Map(), pressed=new Set(), resetButtons=[];
	let pointer=null, releaseTimer=0, downAt=0, mouseMask=0;
	const controls=doc.createElement('div');
	controls.className='studio-touch-controls';
	const toggle=doc.createElement('button');
	toggle.type='button'; toggle.textContent='⌨ 조작 키';
	toggle.setAttribute('aria-expanded','false');
	const keys=doc.createElement('div');
	keys.className='studio-touch-keys';keys.hidden=true;
	controls.append(toggle,keys);
	if(!coordinator.sharedBuffer){
		const warning=doc.createElement('span');warning.textContent='입력에 필요한 브라우저 공유 메모리가 비활성화돼 있어. 다시 로드한 뒤 실행해 줘.';controls.append(warning);
	}
	canvas.parentElement.insertAdjacentElement('afterend',controls);
	function on(target,type,fn,opts) {
		target.addEventListener(type,fn,opts);
		cleanup.push(()=>target.removeEventListener(type,fn,opts));
	}
	function syncQueues() {
		const v=coordinator.sharedView;
		if (!v) return;
		if(v.getInt32(108,true)===0)coordinator.keyPressedQueue.length=0;
		if(v.getInt32(240,true)===0)coordinator.charPressedQueue.length=0;
		if(v.getFloat32(32,true)===0)coordinator.mouseWheelX=0;
		if(v.getFloat32(36,true)===0)coordinator.mouseWheelY=0;
	}
	function publish(event) {
		coordinator.updateSharedState();
		// A synchronous Wasm loop cannot drain Worker messages. The shared
		// buffer already carries the input, so avoid queueing redundant copies.
		if(!coordinator.sharedBuffer)coordinator.notifyListeners(event);
	}
	function focus() { try{canvas.focus({preventScroll:true});}catch{canvas.focus();} }
	function coords(e) {
		const r=canvas.getBoundingClientRect();
		const scale=Math.max(0.0001,Math.min(r.width/Math.max(1,canvas.width),r.height/Math.max(1,canvas.height)));
		coordinator.mouseX=(e.clientX-r.left-(r.width-canvas.width*scale)/2)/scale;
		coordinator.mouseY=(e.clientY-r.top-(r.height-canvas.height*scale)/2)/scale;
	}
	function mouse(e,mask) {
		syncQueues(); if(e)coords(e);
		coordinator.mouseButtons=mask;
		publish({type:'mouse',x:coordinator.mouseX,y:coordinator.mouseY,buttons:mask,wheel:coordinator.mouseWheelY});
	}
	function key(code,character,down) {
		if(!Number.isInteger(code)||code<=0||code>=512)return;
		syncQueues();
		const word=code>>>5,bit=1<<(code&31);
		if(down) {
			if(!(coordinator.keysDown[word]&bit)&&coordinator.keyPressedQueue.length<32)coordinator.keyPressedQueue.push(code);
			coordinator.keysDown[word]|=bit;
			if(character&&[...character].length===1&&coordinator.charPressedQueue.length<32)coordinator.charPressedQueue.push(character.codePointAt(0));
		}else coordinator.keysDown[word]&=~bit;
		if(code===256&&down)coordinator.shouldClose=true;
		publish({type:down?'keydown':'keyup',key:code});
	}
	function reset() {
		clearTimeout(releaseTimer);releaseTimer=0;pointer=null;mouseMask=0;
		for(const t of timers.values())clearTimeout(t);
		timers.clear();pressed.clear();resetButtons.forEach(fn=>fn());
		syncQueues();
		coordinator.keysDown.fill(0);coordinator.mouseButtons=0;
		coordinator.keyPressedQueue.length=0;coordinator.charPressedQueue.length=0;
		for(const b of keys.children)b.classList.remove('held');
		publish({type:'blur'});
	}
	canvas.style.touchAction='none';
	canvas.style.userSelect='none';
	canvas.style.webkitUserSelect='none';
	canvas.style.webkitTouchCallout='none';
	canvas.tabIndex=0;
	on(canvas,'pointerdown',e=>{
		if(pointer!==null&&pointer!==e.pointerId)return;
		e.preventDefault();focus();clearTimeout(releaseTimer);releaseTimer=0;
		pointer=e.pointerId;downAt=performance.now();
		mouseMask=e.pointerType==='mouse'?e.buttons:1;
		try{canvas.setPointerCapture(e.pointerId);}catch{}
		mouse(e,mouseMask);
	});
	on(canvas,'pointermove',e=>{
		if(pointer!==null&&pointer!==e.pointerId)return;
		if(pointer===null&&e.pointerType!=='mouse')return;
		if(pointer!==null)e.preventDefault();
		mouse(e,pointer===null?e.buttons:mouseMask);
	});
	function end(e,cancel=false) {
		if(e.pointerId!==pointer)return;
		if(!cancel&&e.pointerType==='mouse'&&e.buttons){mouseMask=e.buttons;mouse(e,mouseMask);return;}
		pointer=null;mouseMask=0;
		if(!cancel)coords(e);
		const delay=e.pointerType==='mouse'||cancel?0:Math.max(0,80-(performance.now()-downAt));
		clearTimeout(releaseTimer);
		if(delay)releaseTimer=setTimeout(()=>{releaseTimer=0;mouse(null,0);},delay);
		else mouse(null,0);
	}
	on(win,'pointerup',e=>end(e),true);
	on(win,'pointercancel',e=>end(e,true),true);
	on(canvas,'lostpointercapture',e=>end(e,true));
	on(canvas,'pointerleave',e=>{if(pointer===null&&!releaseTimer&&e.pointerType==='mouse'){syncQueues();coordinator.mouseX=-1;coordinator.mouseY=-1;mouse(null,0);}});
	on(canvas,'contextmenu',e=>e.preventDefault());
	on(canvas,'wheel',e=>{
		e.preventDefault();syncQueues();coords(e);
		coordinator.mouseWheelX+=Math.sign(e.deltaX);
		coordinator.mouseWheelY-=Math.sign(e.deltaY);
		publish({type:'mouse',x:coordinator.mouseX,y:coordinator.mouseY,buttons:coordinator.mouseButtons,wheel:coordinator.mouseWheelY});
	},{passive:false});
	function codeOf(e) {
		return keymap[e.code]||keymap[e.key]||(e.key?.length===1?e.key.toUpperCase().charCodeAt(0):e.keyCode);
	}
	on(win,'keydown',e=>{
		if(doc.activeElement!==canvas||e.metaKey||e.ctrlKey&&e.key!=='Control')return;
		const code=codeOf(e);if(!code)return;
		e.preventDefault();e.stopPropagation();pressed.add(code);key(code,e.key,true);
	},true);
	on(win,'keyup',e=>{
		const code=codeOf(e);if(!pressed.delete(code))return;
		e.preventDefault();e.stopPropagation();key(code,'',false);
	},true);
	on(canvas,'blur',reset);
	on(win,'blur',reset);
	on(doc,'visibilitychange',()=>{if(doc.hidden)reset();});
	on(toggle,'pointerdown',e=>e.preventDefault());
	on(toggle,'click',()=>{keys.hidden=!keys.hidden;toggle.setAttribute('aria-expanded',String(!keys.hidden));focus();});
	for(const [label,code,character] of [
		['↑',265],['←',263],['↓',264],['→',262],['Space',32,' '],['Enter',257],
		...Array.from('QWERTYUIOPASDFGHJKLZXCVBNM0123456789',c=>[c,c.charCodeAt(0),c.toLowerCase()]),
		['Backspace',259],['Tab',258],
	]) {
		const b=doc.createElement('button');b.type='button';b.textContent=label;keys.append(b);
		let id=null,start=0;
		resetButtons.push(()=>{id=null;});
		on(b,'pointerdown',e=>{
			e.preventDefault();e.stopPropagation();focus();if(id!==null)return;
			clearTimeout(timers.get(code));timers.delete(code);
			id=e.pointerId;start=performance.now();try{b.setPointerCapture(id);}catch{}
			b.classList.add('held');key(code,character,true);
		});
		function up(e,immediate=false) {
			if(e.pointerId!==id)return;
			e.preventDefault();id=null;b.classList.remove('held');
			const release=()=>{timers.delete(code);key(code,'',false);};
			const delay=immediate?0:Math.max(0,80-(performance.now()-start));
			if(delay)timers.set(code,setTimeout(release,delay));else release();
		}
		on(b,'pointerup',e=>up(e));on(b,'pointercancel',e=>up(e,true));
		on(b,'lostpointercapture',e=>up(e,true));
		on(b,'contextmenu',e=>e.preventDefault());
	}
	return ()=>{reset();cleanup.forEach(fn=>fn());controls.remove();};
}

const attach=InputCoordinator.prototype.attachListeners;
InputCoordinator.prototype.attachListeners=function(canvas,popup=null) {
	// Preserve original API for headless consumers and legacy browsers.
	if(!canvas?.ownerDocument?.defaultView?.PointerEvent||!canvas.parentElement)return attach.call(this,canvas,popup);
	this.detach();
	this.cleanupFn=installInput(this,canvas,popup);
};

// The producer uses reserved shared-buffer word 376 as a one-frame mailbox.
const render=GraphicsWindowUI.prototype.renderFrame;
GraphicsWindowUI.prototype.renderFrame=function(bitmap) {
	try{return render.call(this,bitmap);}
	finally{
		const buf=this.inputCoordinator?.sharedBuffer;
		if(buf&&buf.byteLength>=380)Atomics.store(new Int32Array(buf,376,1),0,0);
	}
};

// Mobile frames are ordinary CPU pixels, not transferred GPU surfaces.
// Return the mailbox only after the visible canvas has copied the pixels.
const renderBuffer=GraphicsWindowUI.prototype.renderFrameBuffer;
GraphicsWindowUI.prototype.renderFrameBuffer=function(buffer,width,height){
	if(typeof SharedArrayBuffer==='undefined'||!(buffer instanceof SharedArrayBuffer))return renderBuffer.call(this,buffer,width,height);
	const shared=this.inputCoordinator?.sharedBuffer;
	try{
		if(this.isPoppedOut&&(!this.popupWindow||this.popupWindow.closed)){
			this.isPoppedOut=false;this.popupWindow=null;this.popupCanvas=null;this.popupCtx=null;this.show();
		}
		const ctx=this.isPoppedOut&&this.popupCtx?this.popupCtx:this.ctx;
		if(ctx&&this.isCanvasVisible()&&typeof ctx.putImageData==='function'){
			this.studioFrame=copySharedFrame(buffer,width,height,ctx,this.studioFrame);
		}
		this.setActivity(!this.isCanvasVisible());
	}finally{
		if(shared&&shared.byteLength>=380)Atomics.store(new Int32Array(shared,376,1),0,0);
	}
};

// In the regular IDE, place the FPS limit beside the graphics-window controls.
const openGraphics=GraphicsWindowUI.prototype.open;
GraphicsWindowUI.prototype.open=function(...args){
	const result=openGraphics.apply(this,args);
	if(typeof document==='undefined'||document.getElementById('fps-limit'))return result;
	const actions=this.container?.querySelector('.graphics-actions');
	if(!actions)return result;
	const buffer=()=>this.inputCoordinator?.sharedBuffer;
	const mobile=isMemoryConstrainedDevice();
	let select=actions.querySelector('.studio-fps-select');
	if(!select){
		select=actions.ownerDocument.createElement('select');
		select.className='studio-fps-select';select.setAttribute('aria-label','최대 FPS');
		actions.prepend(select);
		bindFPSSelect(select,mobile,buffer);
	}else{
		select.value=String(readFPS(mobile));
		setFrameRate(buffer(),select.value,mobile);
	}
	select.disabled=!frameRateWord(buffer());
	return result;
};
