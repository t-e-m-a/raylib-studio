// Pace before transferToImageBitmap so skipped frames allocate no bitmap.
export function createFramePacer({mobile=false,mailbox=null,now=()=>performance.now(),wait=(ms)=>{
	if(mailbox&&ms>0)Atomics.wait(mailbox,0,Atomics.load(mailbox,0),ms);
}}={}) {
	const interval=1000/(mobile?30:60);
	let next=0;
	return function present(swap) {
		if(mobile&&mailbox){
			const delay=next-now();
			if(delay>0)wait(delay);
		}
		const time=now();
		if(time+0.5<next)return false;
		next=time+interval;
		// If UI is occluded or stalled don't allocate a new GPU image.
		if(mailbox&&Atomics.load(mailbox,0)!==0)return false;
		swap();
		return true;
	};
}
