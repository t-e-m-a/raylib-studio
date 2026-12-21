import { normalizeFPS } from './fps-preference.js';

// Pace before transferToImageBitmap so skipped frames allocate no bitmap.
export function createFramePacer({mobile=false,mailbox=null,fpsWord=null,now=()=>performance.now(),wait=(ms)=>{
	if(mailbox&&ms>0)Atomics.wait(mailbox,0,Atomics.load(mailbox,0),ms);
}}={}) {
	let last=-Infinity;
	return function present(swap) {
		const fps=normalizeFPS(fpsWord?Atomics.load(fpsWord,0):null,mobile);
		const interval=1000/fps;
		const next=last+interval;
		if(mobile&&mailbox){
			const delay=next-now();
			if(delay>0)wait(delay);
		}
		const time=now();
		if(time+0.5<next)return false;
		last=time;
		// If UI is occluded or stalled don't allocate a new GPU image.
		if(mailbox&&Atomics.load(mailbox,0)!==0)return false;
		swap();
		return true;
	};
}
