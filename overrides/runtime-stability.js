// Mobile Chromium devices have smaller per-tab renderer/GPU budgets.
// Desktop touch laptops are intentionally left in the normal profile.
export function isMemoryConstrainedDevice(navigatorLike=globalThis.navigator) {
	const ua=navigatorLike?.userAgent||'';
	return /Android|iPhone|iPad|iPod/i.test(ua)||
		(/Macintosh/i.test(ua)&&(navigatorLike?.maxTouchPoints||0)>1)||
		(typeof navigatorLike?.deviceMemory==='number'&&navigatorLike.deviceMemory<=4);
}

export function releaseIdleCompiler(client) {
	if(!client?.useWorker||!client.worker||!client.isReady||client.isCompiling||client.pendingRequests.size)return false;
	client.worker.terminate();
	client.worker=null;client.isReady=false;client.initPromise=null;
	return true;
}

const RUN_KEY='raylib-studio-active-run';
export function reportInterruptedRun(write) {
	try{
		if(sessionStorage.getItem(RUN_KEY)){
			sessionStorage.removeItem(RUN_KEY);
			write('\r\n[Raylib Studio] The previous program was interrupted by a page reload or browser exit. Your saved workspace is preserved.\r\n');
		}
	}catch{}
}
export function markRun(active) {
	try{if(active)sessionStorage.setItem(RUN_KEY,'1');else sessionStorage.removeItem(RUN_KEY);}catch{}
}
