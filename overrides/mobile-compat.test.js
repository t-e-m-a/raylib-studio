import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createMobileFrameSender,copySharedFrame} from '../src/mobile-framebuffer.js';

const box=new Int32Array(new SharedArrayBuffer(4));
const frames=[];
let reads=0;
const gl={drawingBufferWidth:2,drawingBufferHeight:2,RGBA:6408,UNSIGNED_BYTE:5121,
	readPixels(x,y,w,h,format,type,raw){reads++;raw.set([1,2,3,255,4,5,6,255,7,8,9,255,10,11,12,255]);}};
const send=createMobileFrameSender(gl,box,msg=>frames.push(msg));
send();
assert.equal(reads,1);
assert.equal(frames[0].type,'frame_buffer');
assert.deepEqual([...new Uint8Array(frames[0].buffer)],[7,8,9,255,10,11,12,255,1,2,3,255,4,5,6,255]);
send();assert.equal(reads,1);
Atomics.store(box,0,0);send();
assert.equal(frames[1].buffer,frames[0].buffer);
let writes=0,allocations=0;
const ctx={createImageData(w,h){allocations++;return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)};},putImageData(image){writes++;assert.equal(image.data[0],7);}};
let img=copySharedFrame(frames[0].buffer,2,2,ctx);
img=copySharedFrame(frames[0].buffer,2,2,ctx,img);
assert.equal(allocations,1);assert.equal(writes,2);
gl.drawingBufferWidth=4000;gl.drawingBufferHeight=4000;Atomics.store(box,0,0);
assert.throws(send,/too large/);assert.equal(Atomics.load(box,0),0);

const source=fs.readFileSync('public/coi-serviceworker.js','utf8');
async function setup({timeout=false,isolated=false,attempted=false}={}){
	let reloads=0,callback;
	const n=new EventTarget();n.controller=null;n.register=()=>Promise.resolve(new EventTarget());
	const w={crossOriginIsolated:isolated,location:{reload(){reloads++;}}};
	const storage=new Map(attempted?[['raylib-studio-coi-attempt','1']]:[]);
	vm.runInNewContext(source,{window:w,navigator:{serviceWorker:n},sessionStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},document:{currentScript:{src:'test'}},console,setTimeout:fn=>(callback=fn,1),clearTimeout(){}});
	await Promise.resolve();
	if(timeout)callback();
	n.controller={};n.dispatchEvent(new Event('controllerchange'));
	n.dispatchEvent(new Event('controllerchange'));
	if(timeout||isolated||attempted)await w.raylibIsolationReady;
	return reloads;
}
assert.equal(await setup(),1);
assert.equal(await setup({timeout:true}),0);
assert.equal(await setup({isolated:true}),0);
assert.equal(await setup({attempted:true}),0);
console.log('Mobile framebuffer reuse, pixel orientation, mailbox and startup-only reload passed.');
