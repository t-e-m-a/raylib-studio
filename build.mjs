import fs from "node:fs";
import { build } from "esbuild";
fs.mkdirSync("dist", { recursive: true });
for (const f of ["index.html", "ui.css", "tema.woff2"])
	fs.copyFileSync("src/" + f, "dist/" + f);
for (const [a, b] of [
	["monaco-editor/min/vs", "vs"],
	["@yowasp/clang/gen", "llvm"],
])
	fs.cpSync("node_modules/" + a, "dist/" + b, { recursive: true });
for (const f of ["web.js", "binding.js", "runtime.js", "host.js", "path.js"])
	fs.copyFileSync(
		"node_modules/@wasm-fmt/clang-format/clang-format-" + f,
		"dist/clang-format-" + f,
	);
fs.copyFileSync(
	"node_modules/@wasm-fmt/clang-format/clang-format.wasm",
	"dist/clang-format.wasm",
);
await build({
	entryPoints: ["src/app.js", "src/compiler.js", "src/run.js"],
	bundle: true,
	format: "esm",
	outdir: "dist",
	target: "es2022",
	external: ["./llvm/bundle.js", "./clang-format-web.js"],
});
fs.mkdirSync("dist/licenses", { recursive: true });
for (const pkg of Object.keys(
	JSON.parse(fs.readFileSync("package.json")).dependencies,
)) {
	const root = "node_modules/" + pkg + "/";
	for (const name of fs
		.readdirSync(root)
		.filter((x) => /^(license|notice|ThirdParty)/i.test(x)))
		fs.copyFileSync(
			root + name,
			"dist/licenses/" + pkg.replace("/", "-") + "-" + name + ".txt",
		);
}
fs.copyFileSync("NOTICE.md", "dist/licenses/NOTICE.txt");
