from pathlib import Path
import sys

p=Path(sys.argv[1])/'node_modules/canvas-window/src/ui/canvas-window.js'
s=p.read_text()
prefix="""const studioMobile = /\/runner\.html$/.test(globalThis.location?.pathname || '') || /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '') ||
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

# Keep reserved frame-mailbox bytes intact when the UI resets input on InitWindow.
q=Path(sys.argv[1])/'node_modules/canvas-window/src/input/input-coordinator.js'
s=q.read_text()
old='this.sharedU8.fill(0);'
if s.count(old)!=1:raise RuntimeError('Unexpected InputCoordinator reset source')
q.write_text(s.replace(old,'this.sharedU8.fill(0, 0, 376);'))
