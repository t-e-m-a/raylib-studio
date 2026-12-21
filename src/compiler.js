import { runClang } from "./llvm/bundle.js";
const bits =
	"algorithm array bitset cassert cctype cerrno cfloat climits cmath complex cstddef cstdint cstdio cstdlib cstring ctime deque exception functional iomanip ios iostream iterator limits list map memory numeric optional queue random ratio regex set sstream stack stdexcept string string_view tuple type_traits unordered_map unordered_set utility valarray variant vector bit charconv forward_list inttypes.h locale new ostream streambuf system_error typeinfo typeindex chrono"
		.split(" ")
		.map((h) => "#include <" + h + ">")
		.join("\n");
onmessage = async ({ data: { files, standard } }) => {
	let log = "",
		d = new TextDecoder();
	try {
		const v = { bits: { "stdc++.h": "#pragma once\n" + bits } },
			args = [
				"clang++",
				"-std=gnu++" + standard,
				"-I.",
				"-Iinclude",
				"-fno-exceptions",
				"-O1",
				"-Wall",
				"-Wl,-z,stack-size=8388608",
			];
		for (const [name, code] of Object.entries(files)) {
			let dir = v,
				path = name.split("/"),
				base = path.pop();
			for (const p of path) dir = dir[p] ??= {};
			dir[base] = code;
			if (/\.cpp$/.test(name)) args.push("./" + name);
		}
		const out = await runClang([...args, "-o", "answer.wasm"], v, {
			stderr: (b) => {
				if (b) log += d.decode(b, { stream: true });
			},
		});
		postMessage({ binary: out["answer.wasm"], log });
	} catch (e) {
		postMessage({ log: log || String(e) });
	}
};
