import { createIcons, icons } from "lucide";
import { marked } from "marked";
import clean from "dompurify";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
const $ = (id) => document.getElementById(id),
	all = (s) => [...document.querySelectorAll(s)],
	aside = document.querySelector("aside"),
	compact = matchMedia("(max-width:1140px)"),
	style = document.documentElement.style;
const btn = (parent, label, fn, active = false) => {
	const b = document.createElement("button");
	b.textContent = label;
	b.onclick = fn;
	b.classList.toggle("active", active);
	parent.append(b);
	return b;
};
let toastId;
function toast(msg) {
	$("toast").hidden = false;
	$("toast").textContent = msg;
	clearTimeout(toastId);
	toastId = setTimeout(() => ($("toast").hidden = true), 3000);
}
const defaults = {
	font: "monospace",
	ui: "Tema",
	mode: "auto",
	size: "16",
	language: "17",
	compare: "trim",
	limit: "2",
};
const sample =
	'#include <bits/stdc++.h>\nusing namespace std;\n\nint main(){\n\tios::sync_with_stdio(false);\n\tcin.tie(nullptr);\n\n\tint a,b;\n\tcin>>a>>b;\n\tcout<<a+b<<"\\n";\n\n\treturn 0;\n}\n';
function fresh(id, demo = false) {
	return {
		id,
		name: demo ? "A+B" : "",
		files: {
			[id + ".cpp"]: demo
				? sample
				: sample.replace(/\tint a[^]*?\n\n/, "\t\n\n"),
		},
		cases: demo
			? [
					{ stdin: "1 2", expected: "3", judge: true },
					{ stdin: "10 20", expected: "30", judge: true },
				]
			: [{ stdin: "", expected: "", judge: false }],
		tc: "",
		sc: "",
		tags: "",
		note: "",
		tier: "",
		status: "미해결",
		history: [],
		elapsed: 0,
		created: Date.now(),
		updated: Date.now(),
	};
}
let db,
	s = {
		current: "1000",
		prefs: { ...defaults },
		items: { 1000: fresh("1000", true) },
	},
	p,
	file,
	idx = 0,
	results = [],
	editor,
	loading = false,
	order = false,
	last = 0,
	busy = false,
	compiler,
	runner,
	alarm,
	serial = 0,
	cache;
const date = (t) => new Date(t).toLocaleString("ko-KR");
function save(edit = false) {
	if (edit) {
		p.updated = Date.now();
		if (p.status === "미해결") $("status").value = p.status = "풀이 중";
	}
	if (!db) {
		$("saved").textContent = "저장 불가 · ZIP 백업 필요";
		return;
	}
	$("saved").textContent = "저장 중";
	try {
		const tx = db.transaction("studio", "readwrite");
		tx.objectStore("studio").put(s, "data");
		tx.oncomplete = () => {
			$("saved").textContent = "✓ 자동 저장됨";
		};
		tx.onabort = () => {
			$("saved").textContent = "저장 실패 · ZIP 백업 필요";
		};
	} catch {
		$("saved").textContent = "저장 실패 · ZIP 백업 필요";
	}
}
function listing() {
	let a = Object.values(s.items),
		q = $("query").value.trim().toLowerCase();
	$("count").textContent =
		a.filter((x) => x.status === "해결").length + " / " + a.length;
	$("list").replaceChildren();
	for (let x of a.sort((a, b) =>
		order
			? a.id.localeCompare(b.id, "en", { numeric: true })
			: b.updated - a.updated,
	)) {
		if (
			($("filter").value && x.status !== $("filter").value) ||
			![x.id, x.name, x.tags].join(" ").toLowerCase().includes(q)
		)
			continue;
		let b = btn($("list"), "", () => open(x.id), p === x);
		b.innerHTML = "<i></i><span><small></small></span>";
		b.firstChild.className =
			"dot s" + ["미해결", "풀이 중", "해결"].indexOf(x.status);
		b.title = x.status;
		b.lastChild.firstChild.textContent = x.id + "  ·  " + x.status;
		b.lastChild.append(x.name || x.id + ".cpp");
	}
}
function meta() {
	$("title").innerHTML = "<b></b>";
	$("title").firstChild.textContent = "#" + p.id;
	$("title").append(p.name || p.id + ".cpp");
	$("link").href = "https://www.acmicpc.net/problem/" + p.id;
	$("lookup").hidden = $("link").hidden = !/^\d+$/.test(p.id);
	$("metadata").textContent = p.origin || "";
	$("dates").textContent =
		"생성 " +
		date(p.created) +
		" · 수정 " +
		date(p.updated) +
		(p.solved ? " · 해결 " + date(p.solved) : "");
	listing();
}
$("lookup").onclick = async () => {
	if (
		p.origin === "직접 편집" &&
		!confirm("직접 입력한 문제 정보를 조회 결과로 바꿀까?")
	)
		return;
	$("metadata").textContent = "조회 중…";
	await lookup(p);
};
async function lookup(x) {
	let id = x.id,
		original = [x.name, x.tier, x.tags].join("|");
	for (const [src, url] of [
		["solved.ac", "https://solved.ac/api/v3/problem/show?problemId=" + id],
		[
			"solved.ac 공개 기록 · 현재 정보와 다를 수 있어",
			"https://raw.githubusercontent.com/Hiyabye/solvedac/main/data/" +
				String(Math.floor(+id / 1000)).padStart(2, "0") +
				"xxx/" +
				id +
				".json",
		],
	]) {
		try {
			let data = await (
				await fetch(url, { signal: AbortSignal.timeout(4500) })
			).json();
			if (data.problemId != id || !data.titleKo) continue;
			if (original !== [x.name, x.tier, x.tags].join("|")) return;
			let l = data.level;
			x.name = data.titleKo;
			x.tier =
				l > 0
					? ["Bronze", "Silver", "Gold", "Platinum", "Diamond", "Ruby"][
							Math.floor((l - 1) / 5)
						] +
						" " +
						(5 - ((l - 1) % 5))
					: "Unrated";
			x.tags = (data.tags || [])
				.map(
					(t) =>
						t.displayNames?.find((n) => n.language === "ko")?.name || t.key,
				)
				.join(", ");
			x.origin = src;
			if (p === x) {
				for (let k of ["name", "tier", "tags"]) $(k).value = x[k];
				meta();
			}
			save();
			return;
		} catch {}
	}
	if (p === x) $("metadata").textContent = "조회 실패 · 직접 입력할 수 있어.";
}
function tick() {
	$("timer").classList.toggle("active", !!last);
	if (last) {
		let now = Date.now();
		p.elapsed += now - last;
		last = now;
		save();
	}
	$("timer").textContent =
		(last ? "Ⅱ " : "◷ ") +
		[3600, 60, 1]
			.map((n, i) =>
				String(Math.floor(p.elapsed / 1000 / n) % (i ? 60 : 1e6)).padStart(
					2,
					"0",
				),
			)
			.join(":");
}
$("timer").onclick = () => {
	tick();
	last = last ? 0 : Date.now();
	tick();
};
setInterval(() => {
	if (last) tick();
}, 1000);
function view(id) {
	for (let v of all(".view")) v.hidden = v.id !== id;
	for (let b of all("nav button"))
		b.classList.toggle("active", b.dataset.view === id);
}
for (let b of all("nav button")) b.onclick = () => view(b.dataset.view);
function open(id) {
	stop();
	last = 0;
	s.current = id;
	p = s.items[id] ??= fresh(id);
	tick();
	idx = 0;
	results = [];
	aside.hidden = compact.matches || aside.hidden;
	for (let k of ["status", "name", "tier", "tags", "note", "tc", "sc"])
		$(k).value = p[k];
	$("md").hidden = true;
	$("note").hidden = false;
	$("preview").textContent = "Markdown 미리보기";
	$("log").replaceChildren();
	$("log").hidden = true;
	$("summary").textContent = "실행 준비 완료";
	meta();
	historyList();
	tab(id + ".cpp");
	cases();
	view("tests");
	save();
	if (/^\d+$/.test(id) && !p.origin && !p.tags && (!p.name || id === "1000"))
		lookup(p);
}
$("open").onsubmit = (e) => {
	e.preventDefault();
	open($("num").value);
	$("num").value = "";
	$("num").blur();
};
$("menu").onclick = () => (aside.hidden = !aside.hidden);
compact.onchange = () => (aside.hidden = compact.matches);
document.querySelector("main").addEventListener(
	"click",
	(e) => {
		if (compact.matches && !aside.hidden) {
			aside.hidden = true;
			e.stopPropagation();
			e.preventDefault();
		}
	},
	true,
);
$("new").onclick = () => {
	let n = 1;
	while (s.items["practice" + n]) n++;
	open("practice" + n);
};
$("query").oninput = $("filter").onchange = listing;
$("sort").onclick = () => {
	order = !order;
	$("sort").lastChild.textContent = order ? "번호순" : "최근순";
	listing();
};
$("del").onclick = () => {
	if (confirm(p.id + " 코드와 기록을 삭제할까?")) {
		delete s.items[p.id];
		open(Object.keys(s.items)[0] || "practice1");
	}
};
for (let k of ["name", "tier", "tags", "note", "tc", "sc", "status"])
	$(k).oninput = () => {
		p[k] = $(k).value;
		p.updated = Date.now();
		if (k === "status") {
			p.solved = p.status === "해결" ? Date.now() : 0;
			if (p.solved) last = 0;
			tick();
		}
		if (["name", "tier", "tags"].includes(k)) p.origin = "직접 편집";
		meta();
		save();
	};
$("record").onclick = () => {
	p.history.unshift({ at: Date.now(), result: $("result").value });
	if ($("result").value === "AC") {
		$("status").value = "해결";
		$("status").oninput();
	}
	historyList();
	save();
};
function historyList() {
	$("history").replaceChildren();
	for (let [i, h] of p.history.entries()) {
		let a = document.createElement("div");
		a.textContent = h.result + " · " + date(h.at);
		btn(a, "×", () => {
			p.history.splice(i, 1);
			historyList();
			save();
		});
		$("history").append(a);
	}
}
$("preview").onclick = () => {
	$("md").hidden = !$("md").hidden;
	$("note").hidden = !$("md").hidden;
	$("preview").textContent = $("md").hidden ? "Markdown 미리보기" : "편집";
	$("md").innerHTML = clean.sanitize(marked.parse(p.note), {
		ALLOWED_TAGS:
			"h1 h2 h3 h4 p br strong em pre code ul ol li blockquote table tr td th thead tbody del hr".split(
				" ",
			),
	});
};
const plain = $("plain"),
	valid = (n) => /^(?:include\/)?[\w-]+\.(?:cpp|hpp|h)$/.test(n);
function changed(code) {
	if (loading || !p) return;
	p.files[file] = code;
	results = [];
	show();
	save(true);
	listing();
}
plain.oninput = () => changed(plain.value);
function tab(name) {
	file = name;
	loading = true;
	plain.value = p.files[file];
	if (editor) {
		editor.setValue(plain.value);
		editor.setScrollTop(0);
	}
	loading = false;
	$("tabs").replaceChildren();
	for (let f in p.files) {
		let b = btn($("tabs"), f, () => tab(f), file === f);
		if (file === f) $("tabs").scrollLeft = b.offsetLeft;
	}
	$("remove").disabled = busy || file === p.id + ".cpp";
}
$("addfile").onclick = () => {
	let f = prompt("파일 이름 (.h, .hpp, .cpp)", "helper.h");
	if (!f) return;
	if (!valid(f))
		return toast("영문, 숫자, _, - 또는 include/ 폴더를 사용해 줘");
	p.files[f] ??= "";
	tab(f);
	save();
};
$("remove").onclick = () => {
	if (confirm(file + " 삭제할까?")) {
		delete p.files[file];
		tab(p.id + ".cpp");
		save();
	}
};
$("copy").onclick = async () => {
	try {
		await navigator.clipboard.writeText(p.files[file]);
		toast("코드를 복사했어");
	} catch {
		toast("전체 선택 후 복사해 줘");
	}
};
let fmt;
$("format").onclick = async () => {
	try {
		fmt ??= import("./clang-format-web.js").then(async (f) => {
			await f.default();
			return f;
		});
		let f = await fmt;
		if (busy) return;
		let code = f.format(
			p.files[file],
			"main.cpp",
			"{BasedOnStyle: LLVM, UseTab: Always, TabWidth: 4, IndentWidth: 4, SpaceBeforeParens: Never, ColumnLimit: 0}",
		);
		if (!plain.hidden) {
			plain.value = code;
			changed(code);
		} else
			editor.executeEdits("format", [
				{ range: editor.getModel().getFullModelRange(), text: code },
			]);
		toast("정렬 완료");
	} catch (e) {
		toast(String(e));
	}
};
function insert(value) {
	if (busy) return;
	if (!plain.hidden) {
		plain.focus();
		plain.setRangeText(value, plain.selectionStart, plain.selectionEnd, "end");
		plain.oninput();
	} else {
		editor.focus();
		editor.trigger("keys", "type", { text: value });
	}
}
for (let v of [
	"Tab",
	"{",
	"}",
	"(",
	")",
	"[",
	"]",
	"<",
	">",
	";",
	'"',
	"'",
	"#",
	"&",
	"|",
	"\\",
])
	btn($("keys"), v, () => insert(v === "Tab" ? "\t" : v)).onpointerdown = (e) =>
		e.preventDefault();
plain.onkeydown = (e) => {
	if (e.key === "Tab") {
		e.preventDefault();
		insert("\t");
	}
};
let initializing = false;
function apply() {
	const t = s.prefs;
	for (let k in defaults) $(k).value = t[k];
	style.setProperty("--ui", t.ui);
	style.setProperty("--size", t.size + "px");
	style.setProperty("--font", t.font);
	$("std").textContent = "C++" + t.language;
	const rich =
		t.mode === "monaco" ||
		(t.mode === "auto" && !matchMedia("(pointer:coarse)").matches);
	if (rich && !editor && !initializing) {
		initializing = true;
		window.require.config({ paths: { vs: "./vs" } });
		window.require(
			["vs/editor/editor.main"],
			() => {
				monaco.editor.defineTheme("studio", {
					base: "vs-dark",
					inherit: true,
					rules: [
						{ token: "keyword", foreground: "c4a5ff" },
						{ token: "string", foreground: "a3dfb7" },
						{ token: "number", foreground: "f5bd89" },
					],
					colors: {
						"editor.background": "#17171c",
						"editor.lineHighlightBackground": "#222229",
						"editorLineNumber.foreground": "#727286",
					},
				});
				editor = monaco.editor.create($("monaco"), {
					language: "cpp",
					theme: "studio",
					automaticLayout: true,
					minimap: { enabled: false },
					insertSpaces: false,
					tabSize: 4,
					detectIndentation: false,
					scrollBeyondLastLine: false,
					padding: { top: 17 },
					lineNumbersMinChars: 3,
					fontLigatures: false,
				});
				editor.onDidChangeModelContent(() => changed(editor.getValue()));
				editor.onDidChangeCursorPosition(
					({ position: v }) =>
						($("pos").textContent = "Ln " + v.lineNumber + ", Col " + v.column),
				);
				apply();
			},
			() => toast("기본 편집기로 실행 중"),
		);
	}
	plain.hidden = !!(rich && editor);
	$("monaco").hidden = !plain.hidden;
	if (p) tab(file);
	editor?.updateOptions({
		fontFamily: t.font + ", monospace",
		fontSize: +t.size,
		lineHeight: Math.round(t.size * 1.55),
	});
	document.fonts.ready.then(() => window.monaco?.editor?.remeasureFonts?.());
}
for (let k in defaults)
	$(k).onchange = () => {
		s.prefs[k] = $(k).value;
		apply();
		save();
		results = [];
		cases();
	};
$("prefs").onclick = () => $("settings").showModal();
$("close").onclick = () => $("settings").close();
const grip = $("grip");
grip.onpointerdown = (e) => grip.setPointerCapture(e.pointerId);
grip.onpointermove = (e) => {
	if (!grip.hasPointerCapture(e.pointerId)) return;
	let a = $("work").getBoundingClientRect(),
		v = innerWidth <= 850;
	style.setProperty(
		v ? "--bottom" : "--right",
		Math.min(
			72,
			Math.max(
				20,
				100 *
					(v
						? (a.bottom - e.clientY) / a.height
						: (a.right - e.clientX) / a.width),
			),
		) + "%",
	);
};
function show() {
	const r = results[idx];
	$("verdict").textContent = r?.title || "실행 결과";
	$("verdict").className = r?.color || "";
	$("output").textContent = r?.out ?? "실행하면 여기에 출력돼.";
	$("metrics").textContent = r?.metrics || "";
	for (let [i, b] of [...$("cases").children].entries()) {
		b.classList.remove("fail", "pass");
		if (results[i]?.color) b.classList.add(results[i].color);
	}
}
function cases() {
	$("cases").replaceChildren();
	p.cases.forEach((c, i) => {
		let b = btn(
			$("cases"),
			"Case " + (i + 1),
			() => {
				idx = i;
				cases();
			},
			idx === i,
		);
		if (idx === i) $("cases").scrollLeft = b.offsetLeft;
	});
	$("less").disabled = p.cases.length === 1 || busy;
	for (let k of ["stdin", "expected"]) $(k).value = p.cases[idx][k];
	$("judge").checked = p.cases[idx].judge;
	show();
}
for (let k of ["stdin", "expected", "judge"])
	$(k).oninput = () => {
		let c = p.cases[idx];
		c[k] = k === "judge" ? $(k).checked : $(k).value;
		if (k === "expected") $("judge").checked = c.judge = !!c.expected;
		results[idx] = null;
		show();
		save();
	};
$("more").onclick = () => {
	idx = p.cases.push({ stdin: "", expected: "", judge: false }) - 1;
	cases();
	save();
};
$("less").onclick = () => {
	if (confirm("현재 케이스를 삭제할까?")) {
		p.cases.splice(idx, 1);
		results.splice(idx, 1);
		idx = Math.max(0, idx - 1);
		cases();
		save();
	}
};
$("toggle").onclick = () => ($("log").hidden = !$("log").hidden);
function log(msg) {
	$("log").replaceChildren();
	for (let line of msg.split("\n").slice(0, 200)) {
		let m = line.match(
			/(?:^|\/)((?:include\/)?[\w-]+\.(?:cpp|h|hpp)):(\d+):(\d+):/,
		);
		let b = btn($("log"), line, () => {
			if (!m || !Object.hasOwn(p.files, m[1])) return;
			tab(m[1]);
			if (plain.hidden) {
				editor.setPosition({ lineNumber: +m[2], column: +m[3] });
				editor.revealLineInCenter(+m[2]);
				editor.focus();
			} else {
				plain.focus();
				plain.selectionStart = plain.selectionEnd =
					plain.value
						.split("\n")
						.slice(0, m[2] - 1)
						.join("\n").length +
					(+m[2] > 1 ? 1 : 0) +
					Number(m[3]) -
					1;
			}
		});
		if (line.includes("error:")) b.className = "fail";
	}
	$("log").hidden = !msg;
}
function lock(v) {
	busy = v;
	$("run").innerHTML = v
		? "■ 중지"
		: '<i data-lucide="play"></i>전체 실행<kbd>Ctrl ↵</kbd>';
	createIcons({ icons });
	for (let k of ["prefs", "more", "one", "judge", "addfile", "format"])
		$(k).disabled = v;
	for (let k of ["stdin", "expected", "plain"]) $(k).readOnly = v;
	editor?.updateOptions({ readOnly: v });
	$("less").disabled = v || p.cases.length === 1;
	$("remove").disabled = v || file === p.id + ".cpp";
}
function stop() {
	if (!busy) return;
	serial++;
	clearTimeout(alarm);
	runner?.terminate();
	compiler?.terminate();
	compiler = null;
	lock(false);
	$("summary").textContent = "실행 중지됨";
}
function execute(worker, data, ms) {
	return new Promise((resolve, reject) => {
		const timeout = () => {
			worker.terminate();
			reject(Error("시간 제한 초과"));
		};
		alarm = setTimeout(timeout, ms);
		worker.onerror = (e) => {
			clearTimeout(alarm);
			reject(Error(e.message || "Worker 로드 실패"));
		};
		worker.onmessage = ({ data: d }) => {
			clearTimeout(alarm);
			if (d.started) alarm = setTimeout(timeout, s.prefs.limit * 1000);
			else resolve(d);
		};
		worker.postMessage(data);
	});
}
function compare(str) {
	if (s.prefs.compare === "tokens") return str.trim().split(/\s+/).join("\n");
	return s.prefs.compare === "trim"
		? str
				.split("\n")
				.map((x) => x.trimEnd())
				.join("\n")
				.trimEnd()
		: str;
}
async function run(one = false) {
	if (busy) return stop();
	let token = ++serial,
		indices = one ? [idx] : p.cases.map((_, i) => i);
	lock(true);
	view("tests");
	log("");
	for (let i of indices) results[i] = null;
	show();
	try {
		let request = { files: p.files, standard: s.prefs.language },
			key = JSON.stringify(request);
		$("summary").textContent = compiler
			? "컴파일 중…"
			: "컴파일러 준비 및 컴파일 중 · 첫 실행 약 104 MB";
		compiler ??= new Worker("./compiler.js", { type: "module" });
		let d =
			cache?.key === key ? cache : await execute(compiler, request, 180000);
		if (token !== serial) return;
		log(d.log);
		if (!d.binary) {
			$("summary").textContent = "컴파일 실패 · 콘솔 확인";
			return;
		}
		cache = { ...d, key };
		let pass = 0,
			failed = 0;
		for (let i of indices) {
			$("summary").textContent = "Case " + (i + 1) + " 실행 중…";
			runner = new Worker("./run.js", { type: "module" });
			let c = p.cases[i];
			try {
				let r = await execute(
					runner,
					{ binary: d.binary, input: c.stdin },
					15000,
				);
				if (token !== serial) return;
				let a = compare(r.out),
					b = compare(c.expected),
					ok = !r.code && (!c.judge || a === b),
					diff = "";
				if (!r.code && !ok) {
					let j = 0;
					while (a[j] === b[j]) j++;
					diff =
						" · 첫 차이 " +
						(j + 1) +
						"번째 문자 · 예상 " +
						JSON.stringify(b.slice(j, j + 30)) +
						" / 실제 " +
						JSON.stringify(a.slice(j, j + 30));
				}
				results[i] = {
					title: r.code
						? "실행 오류"
						: !c.judge
							? "실행 완료"
							: ok
								? "통과"
								: "출력 불일치",
					color: !ok ? "fail" : c.judge ? "pass" : "",
					out: r.out + (r.err ? "\n[stderr]\n" + r.err : ""),
					metrics:
						r.ms.toFixed(2) +
						" ms · " +
						(r.mem / 1048576).toFixed(1) +
						" MiB · exit " +
						r.code +
						diff,
				};
				if (ok && c.judge) pass++;
				if (!ok) failed++;
			} catch (e) {
				failed++;
				results[i] = { title: "실행 오류", color: "fail", out: e.message };
			}
			runner.terminate();
			show();
		}
		$("summary").textContent =
			indices.length +
			"개 실행 · " +
			pass +
			" 통과 · " +
			failed +
			" 실패 · " +
			(indices.length - pass - failed) +
			" 미비교";
	} catch (e) {
		compiler?.terminate();
		compiler = null;
		log(String(e));
		$("summary").textContent = "컴파일러 오류";
	} finally {
		if (token === serial) lock(false);
	}
}
$("one").onclick = () => run(true);
$("run").onclick = () => run();
window.addEventListener(
	"keydown",
	(e) => {
		if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
			e.preventDefault();
			run();
		}
	},
	true,
);
$("export").onclick = () => {
	const z = { "studio.json": strToU8(JSON.stringify(s)) };
	for (let x of Object.values(s.items)) {
		for (let [f, code] of Object.entries(x.files))
			z[x.id + "/" + f] = strToU8(code);
		z[x.id + "/notes.md"] = strToU8(x.note);
	}
	let a = document.createElement("a");
	a.download = "cpp-studio-" + Date.now() + ".zip";
	a.href = URL.createObjectURL(
		new Blob([zipSync(z)], { type: "application/zip" }),
	);
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};
$("import").onclick = () => $("zip").click();
$("zip").onchange = async () => {
	let f = $("zip").files[0];
	$("zip").value = "";
	if (!f) return;
	try {
		if (f.size > 50000000) throw Error();
		let data = unzipSync(new Uint8Array(await f.arrayBuffer()), {
			filter: (e) => e.name === "studio.json" && e.originalSize < 50000000,
		});
		let a = JSON.parse(strFromU8(data["studio.json"]));
		if (!Object.hasOwn(a.items, a.current)) throw Error();
		for (const [id, x] of Object.entries(a.items)) {
			if (
				!/^(practice)?[1-9]\d*$/.test(id) ||
				x.id !== id ||
				typeof x.files[id + ".cpp"] !== "string" ||
				Object.entries(x.files).some(
					([k, v]) => !valid(k) || typeof v !== "string",
				) ||
				!Array.isArray(x.cases) ||
				!x.cases.length ||
				!x.cases.every(
					(c) =>
						typeof c.stdin === "string" &&
						typeof c.expected === "string" &&
						typeof c.judge === "boolean",
				) ||
				!Array.isArray(x.history) ||
				!x.history.every(
					(h) => typeof h?.result === "string" && Number.isFinite(h.at),
				) ||
				Object.keys(fresh(id)).some(
					(k) => typeof x[k] !== typeof fresh(id)[k],
				) ||
				typeof (x.origin ?? "") !== "string"
			)
				throw Error();
		}
		for (let k in defaults)
			if (
				k === "size"
					? !/^(1[2-9]|2[0-6])$/.test(a.prefs[k])
					: ![...$(k).options].some((o) => o.value === a.prefs[k])
			)
				throw Error();
		if (
			!confirm(
				"백업에서 " +
					Object.keys(a.items).length +
					"개를 가져올까? 같은 번호의 작업과 설정은 백업으로 교체돼.",
			)
		)
			return;
		stop();
		Object.assign(s.items, a.items);
		s.prefs = a.prefs;
		open(a.current);
		apply();
		toast("가져오기 완료");
	} catch {
		toast("올바른 cpp-studio 백업 ZIP을 선택해 줘");
	}
};
async function start() {
	try {
		s = await new Promise((resolve, reject) => {
			let r = indexedDB.open("cpp-studio", 1);
			r.onupgradeneeded = () => r.result.createObjectStore("studio");
			r.onerror = r.onblocked = reject;
			r.onsuccess = () => {
				const q = r.result
					.transaction("studio")
					.objectStore("studio")
					.get("data");
				q.onerror = reject;
				q.onsuccess = () => {
					db = r.result;
					resolve(q.result || s);
				};
			};
		});
	} catch {
		toast("로컬 저장소 사용 불가 · ZIP으로 보관해 줘");
	}
	createIcons({ icons });
	aside.hidden = compact.matches;
	open(s.current);
	apply();
}
start();
if (window.visualViewport) {
	const fit = () => {
		if (visualViewport.scale === 1)
			style.setProperty("--vh", visualViewport.height + "px");
	};
	visualViewport.addEventListener("resize", fit);
	fit();
}
