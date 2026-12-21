from pathlib import Path
import sys

root=Path(sys.argv[1]).resolve()
custom=Path(__file__).resolve().parent
html=root/'index.html'
content=html.read_text(encoding='utf-8')
content=content.replace('<title>C/C++ Web IDE</title>','<title>Raylib Studio — Browser C++ IDE</title>')
content=content.replace('<link rel="stylesheet" href="./src/style.css" />','<link rel="stylesheet" href="./src/style.css" />\n    <link rel="stylesheet" href="./src/raylib-studio-theme.css" />')
html.write_text(content,encoding='utf-8')
(root/'src'/'raylib-studio-theme.css').write_text((custom/'overrides'/'theme.css').read_text(encoding='utf-8'),encoding='utf-8')
print('Branding + Monaco-compatible theme applied.')

# Install tablet-aware input before the application creates its runtime.
import json
for name in ('tablet-input.js', 'tablet-input.css'):
	(root/'src'/name).write_text((custom/'overrides'/name).read_text(encoding='utf-8'),encoding='utf-8')

def replace_once(path, before, after):
	data=path.read_text(encoding='utf-8')
	if data.count(before)!=1:
		raise RuntimeError(f'Unexpected upstream source in {path}: {before[:80]}')
	path.write_text(data.replace(before,after,1),encoding='utf-8')

replace_once(root/'src/main.js', "import 'canvas-wasi/style.css';",
	"import 'canvas-wasi/style.css';\nimport './tablet-input.css';\nimport './tablet-input.js';")
replace_once(root/'src/workers/runtime.worker.js',
	"    const raylibHost = createRaylibHost({",
	"""    const frameMailbox = inputSharedBuffer && inputSharedBuffer.byteLength >= 380
      ? new Int32Array(inputSharedBuffer, 376, 1) : null;
    let lastPresented = -Infinity;
    const raylibHost = createRaylibHost({""")
replace_once(root/'src/workers/runtime.worker.js',
	"""        if (bitmap) {
          postMessage({ type: 'frame', bitmap }, [bitmap]);
        }""",
	"""        if (!bitmap) return;
        const now = performance.now();
        // Limit browser presentation to 60 FPS. Keep at most one transferred
        // bitmap outstanding when the display thread cannot keep up.
        if (now - lastPresented < 1000 / 60 - 0.5 ||
            (frameMailbox && Atomics.compareExchange(frameMailbox, 0, 0, 1) !== 0)) {
          bitmap.close();
          return;
        }
        try {
          postMessage({ type: 'frame', bitmap }, [bitmap]);
          lastPresented = now;
        } catch (error) {
          if (frameMailbox) Atomics.store(frameMailbox, 0, 0);
          bitmap.close();
          throw error;
        }""")
(root/'test'/'tablet-input.test.js').write_text((custom/'overrides'/'tablet-input.test.js').read_text(encoding='utf-8'),encoding='utf-8')
package=root/'package.json'
data=json.loads(package.read_text(encoding='utf-8'))
data['scripts']['test'] += ' && node test/tablet-input.test.js'
package.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Tablet pointer input, virtual keys and frame backpressure applied.')

