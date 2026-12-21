import assert from 'node:assert/strict';
import { InputCoordinator, GraphicsWindowUI } from 'canvas-wasi';
import '../src/tablet-input.js';

class Element extends EventTarget {
	constructor(doc) {
		super();this.ownerDocument=doc;this.style={};this.children=[];
		this.classList={add(){},remove(){}};
	}
	append(...els){this.children.push(...els);}
	setAttribute(){}
	remove(){this.removed=true;}
	focus(){this.ownerDocument.activeElement=this;}
	setPointerCapture(){}
	getBoundingClientRect(){return {left:20,top:50,width:400,height:225};}
}
const doc=new EventTarget(),win=new EventTarget();
doc.defaultView=win;win.PointerEvent=class {};
doc.createElement=()=>new Element(doc);
const canvas=new Element(doc);
canvas.width=800;canvas.height=450;
canvas.parentElement={insertAdjacentElement(_,el){this.controls=el;}};
const buffer=new SharedArrayBuffer(512),v=new DataView(buffer);
const c=new InputCoordinator({sharedBuffer:buffer});
function fire(target,type,props={}) {
	const e=new Event(type,{cancelable:true});
	Object.assign(e,props);e.stopPropagation=()=>{};target.dispatchEvent(e);return e;
}
const press=(id=1)=>fire(canvas,'pointerdown',{pointerId:id,pointerType:'touch',clientX:220,clientY:162.5});
c.attachListeners(canvas);
assert.equal(canvas.style.touchAction,'none');
assert.equal(press().defaultPrevented,true);
assert.equal(doc.activeElement,canvas);
assert.equal(v.getFloat32(24,true),400);assert.equal(v.getFloat32(28,true),225);
assert.equal(v.getUint32(40,true),1);
fire(canvas,'pointermove',{pointerId:1,pointerType:'touch',clientX:320,clientY:100});
assert.equal(v.getFloat32(24,true),600);
fire(win,'pointerup',{pointerId:1,pointerType:'touch',clientX:320,clientY:100});
await new Promise(r=>setTimeout(r,100));
assert.equal(v.getUint32(40,true),0);
press();fire(win,'pointercancel',{pointerId:1,pointerType:'touch'});
assert.equal(v.getUint32(40,true),0);
for(let n=0;n<40;n++){
	fire(win,'keydown',{code:'KeyA',key:'a'});
	assert.equal(v.getUint32(52,true)&2,2);
	assert.equal(v.getInt32(108,true),1);
	v.setInt32(108,0,true);v.setInt32(240,0,true);
	fire(win,'keyup',{code:'KeyA',key:'a'});
	assert.equal(v.getUint32(52,true)&2,0);
}
const panel=canvas.parentElement.controls;
const button=panel.children[1].children.find(b=>b.textContent==='W');
fire(button,'pointerdown',{pointerId:3});
assert.equal(v.getUint32(52,true)&(1<<23),1<<23);
fire(win,'blur');
assert.equal(v.getUint32(52,true),0);
fire(button,'pointerdown',{pointerId:4});
assert.equal(v.getUint32(52,true)&(1<<23),1<<23);
fire(button,'pointerup',{pointerId:4});
await new Promise(r=>setTimeout(r,100));
assert.equal(v.getUint32(52,true),0);
const mock=Object.create(GraphicsWindowUI.prototype);
mock.inputCoordinator=c;
mock.renderBitmap=()=>{};
mock.isCanvasVisible=()=>true;
mock.setActivity=()=>{};
Atomics.store(new Int32Array(buffer,376,1),0,1);
mock.renderFrame({});
assert.equal(Atomics.load(new Int32Array(buffer,376,1),0),0);
c.detach();assert.equal(panel.removed,true);
press();assert.equal(v.getUint32(40,true),0);
console.log('Tablet input: scaled touch, focus, keyboard queue, virtual key release, frame mailbox and cleanup passed.');
