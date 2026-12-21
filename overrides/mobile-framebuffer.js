// One reusable CPU readback + one shared framebuffer per resolution.
// No ImageBitmap/GPU-surface transfer on the mobile compatibility path.
export function createMobileFrameSender(gl, mailbox, post, now=()=>performance.now()) {
	let raw=null, pixels=null, width=0, height=0, frames=0, last=now();
	return () => {
		if(Atomics.compareExchange(mailbox,0,0,1)!==0)return;
		try {
			const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
			if(w<=0||h<=0){Atomics.store(mailbox,0,0);return;}
			if(w*h>8_388_608)throw new Error('Mobile canvas is too large. Use a canvas up to 3840 x 2160.');
			if(w!==width||h!==height){
				width=w;height=h;
				raw=new Uint8Array(w*h*4);
				pixels=new Uint8Array(new SharedArrayBuffer(raw.byteLength));
			}
			// readPixels synchronizes GPU commands and prevents graphics queues from growing.
			gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,raw);
			const stride=w*4;
			for(let y=0;y<h;y++)pixels.set(raw.subarray((h-1-y)*stride,(h-y)*stride),y*stride);
			post({type:'frame_buffer',buffer:pixels.buffer,width:w,height:h});
			frames++;
			const t=now();
			if(t-last>=1000){post({type:'fps',fps:Math.round(frames*1000/(t-last))});last=t;frames=0;}
		}catch(e){Atomics.store(mailbox,0,0);throw e;}
	};
}

export function copySharedFrame(buffer,width,height,ctx,cached){
	if(!cached||cached.width!==width||cached.height!==height)cached=ctx.createImageData(width,height);
	cached.data.set(new Uint8Array(buffer));
	ctx.putImageData(cached,0,0);
	return cached;
}
