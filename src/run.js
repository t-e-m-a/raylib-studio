import { WASI, File, OpenFile, ConsoleStdout } from "@bjorn3/browser_wasi_shim";
onmessage = async ({ data: { binary, input } }) => {
	let log = ["", ""],
		size = 0,
		code = 1,
		mem = 0;
	const dec = [new TextDecoder(), new TextDecoder()];
	function output(i) {
		return new ConsoleStdout((b) => {
			if ((size += b.length) > 1048576) throw Error("출력 제한 1 MiB 초과");
			log[i] += dec[i].decode(b, { stream: true });
		});
	}
	const wasi = new WASI(
		["answer"],
		[],
		[
			new OpenFile(new File(new TextEncoder().encode(input))),
			output(0),
			output(1),
		],
		{ debug: false },
	);
	let start = performance.now();
	try {
		const { instance } = await WebAssembly.instantiate(binary, {
			wasi_snapshot_preview1: wasi.wasiImport,
		});
		postMessage({ started: true });
		start = performance.now();
		code = wasi.start(instance);
		mem = instance.exports.memory.buffer.byteLength;
	} catch (e) {
		log[1] += String(e);
	}
	postMessage({
		out: log[0] + dec[0].decode(),
		err: log[1] + dec[1].decode(),
		code,
		ms: performance.now() - start,
		mem,
		size,
	});
};
