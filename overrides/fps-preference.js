// Reserved input-buffer word following the frame mailbox and runner flag.
export const FPS_OFFSET=384;
export const FPS_CHOICES=[10,15,20,24,30,45,60,90,120];
export function normalizeFPS(value,mobile=false){
	const n=Number(value);
	return FPS_CHOICES.includes(n)?n:(mobile?20:60);
}
export function readFPS(mobile=false){
	try{return normalizeFPS(localStorage.getItem(mobile?'raylib-studio-fps-mobile':'raylib-studio-fps-desktop'),mobile);}
	catch{return normalizeFPS(null,mobile);}
}
export function writeFPS(value,mobile=false){
	const fps=normalizeFPS(value,mobile);
	try{localStorage.setItem(mobile?'raylib-studio-fps-mobile':'raylib-studio-fps-desktop',String(fps));}catch{}
	return fps;
}
export function frameRateWord(buffer){
	return typeof SharedArrayBuffer!=='undefined'&&buffer instanceof SharedArrayBuffer&&buffer.byteLength>=FPS_OFFSET+4?new Int32Array(buffer,FPS_OFFSET,1):null;
}
export function setFrameRate(buffer,value,mobile=false){
	const word=frameRateWord(buffer);
	if(word)Atomics.store(word,0,normalizeFPS(value,mobile));
}
export function bindFPSSelect(select,mobile,getBuffer){
	select.replaceChildren(...FPS_CHOICES.map(fps=>{
		const option=select.ownerDocument.createElement('option');
		option.value=String(fps);option.textContent=fps+' FPS';return option;
	}));
	select.value=String(readFPS(mobile));
	select.title=mobile?'FPS 제한 · 높은 값은 태블릿에서 크래시 가능성이 커질 수 있어.':'최대 화면 표시 FPS';
	const update=()=>setFrameRate(getBuffer(),writeFPS(select.value,mobile),mobile);
	select.addEventListener('change',update);
	update();
	return update;
}
