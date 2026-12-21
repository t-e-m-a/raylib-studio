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


# Editor appearance is browser-local and independent of project/build settings.
for name in ('editor-preferences.js', 'editor-preferences.css', 'tema.woff2'):
	(root/'src'/name).write_bytes((custom/'overrides'/name).read_bytes())

replace_once(root/'src/main.js',
	"import './tablet-input.js';",
	"import './tablet-input.js';\nimport './editor-preferences.css';\nimport { bindEditorPreferences, loadEditorPreferences, saveEditorPreferences } from './editor-preferences.js';")
replace_once(root/'src/main.js',
	"    this.tabsUI = new TabsUI(tabsContainer, this.editorManager);",
	"    this.applyEditorPreferences = bindEditorPreferences(this.editorManager, loadEditorPreferences());\n    this.tabsUI = new TabsUI(tabsContainer, this.editorManager);")
replace_once(root/'src/main.js',
	"          this.mode = newConfig.mode;",
	"          this.applyEditorPreferences(saveEditorPreferences(newConfig.editorPreferences ?? loadEditorPreferences()));\n          this.mode = newConfig.mode;")
replace_once(root/'src/components/settings.js',
	"import { clearWasmCache } from '../toolchain/wasm-cache.js';",
	"import { clearWasmCache } from '../toolchain/wasm-cache.js';\nimport { editorPreferenceFields, loadEditorPreferences, readEditorPreferences } from '../editor-preferences.js';")
replace_once(root/'src/components/settings.js',
	'        <div class="modal-body">',
	'        <div class="modal-body">\n          ${editorPreferenceFields(loadEditorPreferences())}')
replace_once(root/'src/components/settings.js',
	'        this.onSave(this.config);',
	'        this.config.editorPreferences = readEditorPreferences(modalOverlay);\n        this.onSave(this.config);')

(root/'test'/'editor-preferences.test.js').write_bytes((custom/'overrides'/'editor-preferences.test.js').read_bytes())
data=json.loads(package.read_text(encoding='utf-8'))
data['scripts']['test'] += ' && node test/editor-preferences.test.js'
package.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Editor font and tab preferences applied.')

# Reduce duplicated read-only sysroot data and keep the compiler out of the
# runtime's memory budget on mobile devices.
for name in ('runtime-stability.js','frame-pacer.js'):
	(root/'src'/name).write_bytes((custom/'overrides'/name).read_bytes())
(root/'src/vfs/compact-sysroot.js').write_bytes((custom/'overrides/compact-sysroot.js').read_bytes())
replace_once(root/'src/vfs/shared-sysroot.js',
	"import { normalizePath } from './vfs.js';",
	"import { normalizePath } from './vfs.js';\nimport { buildCompactSysroot } from './compact-sysroot.js';")
replace_once(root/'src/vfs/shared-sysroot.js',
	"  return buildSharedSysroot(fileEntries, options);",
	"  return buildCompactSysroot(fileEntries, options);")

replace_once(root/'src/main.js',
	"import './tablet-input.js';",
	"import './tablet-input.js';\nimport { isMemoryConstrainedDevice, releaseIdleCompiler, reportInterruptedRun, markRun } from './runtime-stability.js';")
replace_once(root/'src/main.js',
	"    this.toolchain = new CompilerClient({",
	"    this.lowMemoryMode = isMemoryConstrainedDevice();\n    this.toolchain = new CompilerClient({")
replace_once(root/'src/main.js',
	"""      await this.toolchain.init((status, progress) => {
        reportBootProgress(bootProgress, status, progress);
      });""",
	"""      if (!this.lowMemoryMode) {
        await this.toolchain.init((status, progress) => {
          reportBootProgress(bootProgress, status, progress);
        });
      }""")
replace_once(root/'src/main.js',
	"""    this.toolchain._getLlvmBox({ silent: true }).catch(err => {
      console.warn('Toolchain background pre-initialization notice:', err);
    });""",
	"""    if (!this.lowMemoryMode) {
      this.toolchain._getLlvmBox({ silent: true }).catch(err => {
        console.warn('Toolchain background pre-initialization notice:', err);
      });
    }
    reportInterruptedRun(message => this.terminal?.write(message));
    if (this.lowMemoryMode) this.terminal?.write('[Raylib Studio] Mobile memory-saving mode: compiler loads on demand.\\r\\n');""")
replace_once(root/'src/main.js',
	"""      const exitCode = await this.toolchain.executeCommand({""",
	"""      clearTimeout(this.compilerIdleTimer);
      const exitCode = await this.toolchain.executeCommand({""")
replace_once(root/'src/main.js',
	"""        environ,
      });

      if (this.fileTreeUI) this.fileTreeUI.render();""",
	"""        environ,
      }).finally(() => {
        if (this.lowMemoryMode) {
          clearTimeout(this.compilerIdleTimer);
          this.compilerIdleTimer = setTimeout(() => releaseIdleCompiler(this.toolchain), 8000);
        }
      });

      if (this.fileTreeUI) this.fileTreeUI.render();""")
replace_once(root/'src/main.js',
	"      const res = await this.runtimeManager.runBinary(wasmBytes, [cmd, ...args], {",
	"""      if (this.lowMemoryMode) {
        clearTimeout(this.compilerIdleTimer);
        if (releaseIdleCompiler(this.toolchain)) {
          // Allow browser to reclaim the terminated compiler worker.
          await new Promise(resolve => setTimeout(resolve, 150));
        }
      }
      markRun(true);
      const res = await this.runtimeManager.runBinary(wasmBytes, [cmd, ...args], {""")
replace_once(root/'src/main.js',
	"""        onStdout: stdoutRedirect ? ((data) => { capturedStdout += data; }) : null,
      });""",
	"""        onStdout: stdoutRedirect ? ((data) => { capturedStdout += data; }) : null,
      }).finally(() => markRun(false));""")

replace_once(root/'src/workers/runtime.worker.js',
	"import { createRaylibHost } from 'raylib-wasi';",
	"import { createRaylibHost } from 'raylib-wasi';\nimport { isMemoryConstrainedDevice } from '../runtime-stability.js';\nimport { createFramePacer } from '../frame-pacer.js';")
replace_once(root/'src/workers/runtime.worker.js',
	"    const offscreen = new OffscreenCanvas(800, 450);",
	"    const mobile = isMemoryConstrainedDevice();\n    const offscreen = new OffscreenCanvas(800, 450);")
replace_once(root/'src/workers/runtime.worker.js',
	"      antialias: true,",
	"      antialias: !mobile,")
replace_once(root/'src/workers/runtime.worker.js',
	"    const raylibImports = raylibHost.getImports();",
	"""    const raylibImports = raylibHost.getImports();
    const present = createFramePacer({mobile, mailbox:frameMailbox});
    const swap = raylibImports.raylib.raylib_host_swap_buffers;
    raylibImports.raylib.raylib_host_swap_buffers = () => {
      if (gl && gl.isContextLost()) throw new Error('WebGL context lost. Restart the program after closing other tabs.');
      present(swap);
    };""")
(root/'test'/'stability.test.js').write_bytes((custom/'overrides/stability.test.js').read_bytes())
data=json.loads(package.read_text(encoding='utf-8'))
data['scripts']['test'] += ' && node test/stability.test.js'
package.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Compact sysroot and mobile low-memory runtime applied.')

# Mobile compatibility rendering: read pixels synchronously into a fixed shared
# buffer rather than transferring a succession of GPU-backed ImageBitmaps.
(root/'src/mobile-framebuffer.js').write_bytes((custom/'overrides/mobile-framebuffer.js').read_bytes())
replace_once(root/'src/workers/runtime.worker.js',
	"import { createFramePacer } from '../frame-pacer.js';",
	"import { createFramePacer } from '../frame-pacer.js';\nimport { createMobileFrameSender } from '../mobile-framebuffer.js';")
replace_once(root/'src/workers/runtime.worker.js',
	"    let lastPresented = -Infinity;",
	"""    if (mobile && !frameMailbox) throw new Error('Shared input memory is unavailable. Reload once before running graphics.');
    if (!gl) throw new Error('WebGL unavailable on this browser.');
    let lastPresented = -Infinity;""")
replace_once(root/'src/workers/runtime.worker.js',
	"    const swap = raylibImports.raylib.raylib_host_swap_buffers;",
	"""    const swap = mobile
      ? createMobileFrameSender(gl, frameMailbox, postMessage)
      : raylibImports.raylib.raylib_host_swap_buffers;""")
replace_once(root/'src/main.js',
	"Mobile memory-saving mode: compiler loads on demand.",
	"Mobile compatibility mode: compiler loads on demand, CPU framebuffer, 20 FPS.")

# Restrict the COI service-worker reload to startup; never reload an open IDE
# on a delayed update or controller change.
(root/'public/coi-serviceworker.js').write_bytes((custom/'overrides/coi-serviceworker.js').read_bytes())
replace_once(root/'src/main.js',
	"""window.addEventListener('DOMContentLoaded', () => {
  initApp();
});""",
	"""window.addEventListener('DOMContentLoaded', async () => {
  if (window.raylibIsolationReady && !window.crossOriginIsolated) {
    document.getElementById('app').textContent = 'Preparing browser graphics and input…';
    await window.raylibIsolationReady;
  }
  initApp();
});""")

(root/'test/mobile-compat.test.js').write_bytes((custom/'overrides/mobile-compat.test.js').read_bytes())
data=json.loads(package.read_text(encoding='utf-8'))
data['scripts']['test'] += ' && node test/mobile-compat.test.js'
package.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Mobile CPU framebuffer and startup-only isolation reload applied.')

# Run mobile graphics in a separate top-level, compiler-free document.
# Its only inputs are the compiled executable and workspace files from IndexedDB.
for name in ('runner.js','runner.css','runner-state.js'):
	(root/'src'/name).write_bytes((custom/'overrides'/name).read_bytes())
(root/'runner.html').write_bytes((custom/'overrides/runner.html').read_bytes())
replace_once(root/'vite.config.js',
	"    rollupOptions: {\n      output: {",
	"""    rollupOptions: {
      input: {main: path.resolve(process.cwd(), 'index.html'), runner: path.resolve(process.cwd(), 'runner.html')},
      output: {""")
replace_once(root/'src/main.js',
	"import { VFS } from './vfs/vfs.js';",
	"import { VFS, normalizePath } from './vfs/vfs.js';\nimport { RUNNER_KEY, RETURN_KEY, isRaylibBinary, isWorkspaceFile } from './runner-state.js';")
replace_once(root/'src/main.js',
	"    setupAutoSync(this.vfs);",
	"    this.stopAutoSync = setupAutoSync(this.vfs);")
replace_once(root/'src/main.js',
	"    this.lowMemoryMode = isMemoryConstrainedDevice();",
	"""    this.lowMemoryMode = isMemoryConstrainedDevice() ||
      new URLSearchParams(location.search).has('lite') ||
      (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);""")
replace_once(root/'src/main.js',
	"Mobile compatibility mode: compiler loads on demand, CPU framebuffer, 20 FPS.",
	"Mobile execution mode: graphics run in a separate low-memory page.")
replace_once(root/'src/main.js',
	"""    if (this.vfs.exists('/workspace/src/main.c')) {
      this.editorManager.openFile('/workspace/src/main.c');
    }""",
	"""    const restoredFile = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    if (restoredFile && this.vfs.exists(restoredFile)) this.editorManager.openFile(restoredFile);
    else if (this.vfs.exists('/workspace/src/main.c')) {
      this.editorManager.openFile('/workspace/src/main.c');
    }""")
replace_once(root/'src/main.js',
	"""      if (this.lowMemoryMode) {
        clearTimeout(this.compilerIdleTimer);
        if (releaseIdleCompiler(this.toolchain)) {
          // Allow browser to reclaim the terminated compiler worker.
          await new Promise(resolve => setTimeout(resolve, 150));
        }
      }
      markRun(true);""",
	"""      const entry = normalizePath(execPath);
      if (this.lowMemoryMode && isWorkspaceFile(entry) && isRaylibBinary(wasmBytes) && !shouldCapture && !stdinData) {
        // Persist open editor tabs and the executable before leaving the IDE.
        if (this.editorManager.hasAnyDirtyFiles()) {
          for (const file of this.editorManager.getOpenFiles()) {
            if (this.editorManager.isDirty(file)) this.editorManager.saveFile(file);
          }
        }
        this.stopAutoSync?.();
        try {
          await saveWorkspace(this.vfs);
          const forced = new URLSearchParams(location.search).has('lite');
          sessionStorage.setItem(RUNNER_KEY, JSON.stringify({
            entry, argv: [cmd, ...(args || [])], environ: environ || {},
            returnUrl: forced ? './?lite=1' : './', autoStart: true,
          }));
          const active = this.editorManager.getActivePath();
          if (active) sessionStorage.setItem(RETURN_KEY, active);
        } catch (err) {
          this.stopAutoSync = setupAutoSync(this.vfs);
          throw new Error('Could not save the workspace for mobile execution: ' + err.message);
        }
        clearTimeout(this.compilerIdleTimer);
        releaseIdleCompiler(this.toolchain);
        this.shellWorker?.terminate();
        this.editorManager.dispose();
        // Replace rather than opening a second tab/iframe: the editor's
        // renderer state and sysroot can be reclaimed before graphics start.
        document.body.textContent = 'Opening the low-memory graphics runner…';
        location.replace('./runner.html');
        return await new Promise(() => {});
      }
      if (this.lowMemoryMode) {
        clearTimeout(this.compilerIdleTimer);
        if (releaseIdleCompiler(this.toolchain)) await new Promise(resolve => setTimeout(resolve, 150));
      }
      markRun(true);""")
replace_once(root/'src/workers/runtime.worker.js',
	"    const mobile = isMemoryConstrainedDevice();",
	"""    const standalone = inputSharedBuffer && inputSharedBuffer.byteLength >= 384 &&
      Atomics.load(new Int32Array(inputSharedBuffer, 380, 1), 0) === 1;
    const mobile = standalone || isMemoryConstrainedDevice();""")
(root/'test/runner-state.test.js').write_bytes((custom/'overrides/runner-state.test.js').read_bytes())
data=json.loads(package.read_text(encoding='utf-8'))
data['scripts']['test'] += ' && node test/runner-state.test.js'
package.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Standalone low-memory execution page applied.')

# The FPS setting is shared with the synchronous WASM loop through a reserved
# input buffer word, so it changes while the program is running.
(root/'src/fps-preference.js').write_bytes((custom/'overrides/fps-preference.js').read_bytes())
replace_once(root/'src/workers/runtime.worker.js',
	"import { createFramePacer } from '../frame-pacer.js';",
	"import { createFramePacer } from '../frame-pacer.js';\nimport { frameRateWord } from '../fps-preference.js';")
replace_once(root/'src/workers/runtime.worker.js',
	"    const present = createFramePacer({mobile, mailbox:frameMailbox});",
	"    const present = createFramePacer({mobile, mailbox:frameMailbox, fpsWord:frameRateWord(inputSharedBuffer)});")
replace_once(root/'src/workers/runtime.worker.js',
	"    let lastPresented = -Infinity;\n","")
replace_once(root/'src/workers/runtime.worker.js',
	"""        const now = performance.now();
        // Limit browser presentation to 60 FPS. Keep at most one transferred
        // bitmap outstanding when the display thread cannot keep up.
        if (now - lastPresented < 1000 / 60 - 0.5 ||
            (frameMailbox && Atomics.compareExchange(frameMailbox, 0, 0, 1) !== 0)) {""",
	"""        // The frame pacer enforces the selected limit before this callback.
        if (frameMailbox && Atomics.compareExchange(frameMailbox, 0, 0, 1) !== 0) {""")
replace_once(root/'src/workers/runtime.worker.js',
	"          lastPresented = now;\n","")
(root/'test/fps-preference.test.js').write_bytes((custom/'overrides/fps-preference.test.js').read_bytes())
data=json.loads(package.read_text(encoding='utf-8'))
data['scripts']['test'] += ' && node test/fps-preference.test.js'
package.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Live FPS configuration applied.')
