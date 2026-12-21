from pathlib import Path
import sys

p=Path(sys.argv[1])/'node_modules/canvas-window/src/ui/canvas-window.js'
s=p.read_text()
prefix="""const studioMobile = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '') ||
	(/Macintosh/i.test(globalThis.navigator?.userAgent || '') && (globalThis.navigator?.maxTouchPoints || 0)>1) ||
	(typeof globalThis.navigator?.deviceMemory==='number' && globalThis.navigator.deviceMemory<=4);
"""
for canvas,ctx in [('this.canvas','this.ctx'),('this.popupCanvas','this.popupCtx')]:
	old=f"{ctx} = {canvas}.getContext('bitmaprenderer');"
	new=f"{ctx} = studioMobile ? {canvas}.getContext('2d', {{alpha:false, willReadFrequently:true}}) : {canvas}.getContext('bitmaprenderer');"
	if s.count(old)!=1:
		raise RuntimeError(f'Unexpected CanvasWindow source: {old}')
	s=s.replace(old,new)
p.write_text(prefix+s)
print('Mobile CanvasWindow uses a CPU-backed 2D display.')
