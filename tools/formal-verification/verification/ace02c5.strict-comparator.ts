/**
 * ACT-CLINEMM-ACE-02-C5 W1b — TOTAL C5 CORRESPONDENCE CHECKER.
 *
 * The C5 manifest is a TOTAL FINITE CONTRACT, not an intersection. For the
 * declared entry set M (unique (key, field) pairs) and the normalized runtime
 * projection R and oracle projection O this checker requires M = R = O with
 * |M| > 0, and then compares EVERY declared value exactly (typed).
 *
 * Distinct raw transport schemas are kept separate and each is strict-parsed
 * with a real tokenizer (decoded duplicate object properties rejected,
 * including escaped spellings):
 *   manifest : { rows: [{ key, family, arm?, fields: { name: typeSpec } }] }
 *   runtime  : JSONL  { key, family, arm?, fields: { name: value } }
 *   oracle   : JSONL  { key, field, value }
 *   receipts : JSON   child / subject / manifest / source bindings
 *
 * CLI exit 0 iff admission AND exact total match AND (qualifying) receipt
 * binding pass. Every parse/schema/receipt/value failure is nonzero.
 *
 * Usage:
 *   bun ace02c5.strict-comparator.ts \
 *     --manifest <manifest.json> \
 *     --runtime <rows.jsonl> [--runtime <rows2.jsonl>] \
 *     --oracle <oracle.jsonl> \
 *     [--receipts <receipts.json>] \
 *     --mode selfqual|qualifying \
 *     [--repo <repoRoot>] [--verdict <verdict.json>]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------------------------------------------------------------- strict JSON

interface JNodeObject {
	kind: "object";
	entries: Array<{ key: string; value: JNode }>;
}
interface JNodeArray {
	kind: "array";
	items: JNode[];
}
type JNode =
	| { kind: "string"; value: string }
	| { kind: "number"; value: number; raw: string }
	| { kind: "bool"; value: boolean }
	| { kind: "null" }
	| JNodeArray
	| JNodeObject;

class StrictJsonError extends Error {}

function parseStrictJson(text: string, label: string, errors: string[]): JNode | null {
	let i = 0;
	const n = text.length;
	const fail = (msg: string): never => {
		throw new StrictJsonError(`${label}: ${msg} at offset ${i}`);
	};
	const ws = () => {
		while (i < n) {
			const c = text[i];
			if (c === " " || c === "\t" || c === "\n" || c === "\r") i += 1;
			else break;
		}
	};
	const expect = (lit: string) => {
		if (text.slice(i, i + lit.length) !== lit) fail(`expected "${lit}"`);
		i += lit.length;
	};
	const stringToken = (): string => {
		if (text[i] !== '"') fail("string must start with a quote");
		const start = i;
		i += 1;
		while (i < n) {
			const c = text[i];
			if (c === "\\") {
				i += 2;
				continue;
			}
			if (c === '"') {
				i += 1;
				const raw = text.slice(start, i);
				try {
					return JSON.parse(raw) as string;
				} catch {
					fail("invalid string literal");
					return "";
				}
			}
			if (c === "\n" || c === "\r") fail("raw control character in string");
			i += 1;
		}
		return fail("unterminated string");
	};
	const numberToken = (): JNode => {
		const re = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
		re.lastIndex = i;
		const m = re.exec(text);
		if (m === null || m[0].length === 0) fail("invalid value");
		const raw = m === null ? "" : m[0];
		i += raw.length;
		const value = Number(raw);
		if (!Number.isFinite(value)) fail("non-finite number");
		return { kind: "number", value, raw };
	};
	const valueAt = (): JNode => {
		ws();
		const c = text[i];
		if (c === undefined) return fail("unexpected end of input");
		if (c === "{") return object();
		if (c === "[") return array();
		if (c === '"') return { kind: "string", value: stringToken() };
		if (c === "t") {
			expect("true");
			return { kind: "bool", value: true };
		}
		if (c === "f") {
			expect("false");
			return { kind: "bool", value: false };
		}
		if (c === "n") {
			expect("null");
			return { kind: "null" };
		}
		return numberToken();
	};
	const object = (): JNode => {
		i += 1;
		ws();
		const entries: Array<{ key: string; value: JNode }> = [];
		const seen = new Set<string>();
		if (text[i] === "}") {
			i += 1;
			return { kind: "object", entries };
		}
		for (;;) {
			ws();
			const key = stringToken();
			if (seen.has(key)) errors.push(`${label}: duplicate decoded property "${key}"`);
			seen.add(key);
			ws();
			if (text[i] !== ":") fail("expected ':' after property name");
			i += 1;
			const value = valueAt();
			entries.push({ key, value });
			ws();
			if (text[i] === ",") {
				i += 1;
				continue;
			}
			if (text[i] === "}") {
				i += 1;
				break;
			}
			fail("expected ',' or '}'");
		}
		return { kind: "object", entries };
	};
	const array = (): JNode => {
		i += 1;
		ws();
		const items: JNode[] = [];
		if (text[i] === "]") {
			i += 1;
			return { kind: "array", items };
		}
		for (;;) {
			items.push(valueAt());
			ws();
			if (text[i] === ",") {
				i += 1;
				continue;
			}
			if (text[i] === "]") {
				i += 1;
				break;
			}
			fail("expected ',' or ']'");
		}
		return { kind: "array", items };
	};
	try {
		const root = valueAt();
		ws();
		if (i !== n) fail("trailing content after JSON value");
		return root;
	} catch (e) {
		if (e instanceof StrictJsonError) {
			errors.push(String(e.message));
			return null;
		}
		throw e;
	}
}

function isObject(v: JNode | null | undefined): v is JNodeObject {
	return v !== null && v !== undefined && v.kind === "object";
}

function prop(v: JNode | null | undefined, key: string): JNode | undefined {
	if (!isObject(v)) return undefined;
	for (const e of v.entries) if (e.key === key) return e.value;
	return undefined;
}

function asString(v: JNode | null | undefined): string | null {
	return v !== null && v !== undefined && v.kind === "string" ? v.value : null;
}

function asInt(v: JNode | null | undefined): number | null {
	if (v === null || v === undefined) return null;
	if (v.kind !== "number") return null;
	if (!Number.isInteger(v.value) || !/^-?(?:0|[1-9][0-9]*)$/.test(v.raw)) return null;
	return v.value;
}

function asBool(v: JNode | null | undefined): boolean | null {
	return v !== null && v !== undefined && v.kind === "bool" ? v.value : null;
}

function asArray(v: JNode | null | undefined): JNode[] | null {
	return v !== null && v !== undefined && v.kind === "array" ? v.items : null;
}

// --------------------------------------------------------------- declared type

type TypeSpec =
	| { kind: "string" | "bool" | "int" | "null" }
	| { kind: "vector"; of: TypeSpec };

function parseTypeSpec(text: string, where: string, errors: string[]): TypeSpec | null {
	if (text.endsWith("[]")) {
		const inner = parseTypeSpec(text.slice(0, -2), where, errors);
		return inner === null ? null : { kind: "vector", of: inner };
	}
	if (text === "string" || text === "bool" || text === "int" || text === "null") {
		return { kind: text };
	}
	errors.push(`${where}: unsupported declared type "${text}"`);
	return null;
}

function typedOk(node: JNode, spec: TypeSpec): boolean {
	switch (spec.kind) {
		case "string":
			return node.kind === "string";
		case "bool":
			return node.kind === "bool";
		case "null":
			return node.kind === "null";
		case "int":
			return (
				node.kind === "number" &&
				Number.isInteger(node.value) &&
				/^-?(?:0|[1-9][0-9]*)$/.test(node.raw)
			);
		case "vector":
			return node.kind === "array" && node.items.every((item) => typedOk(item, spec.of));
	}
}

function typedNodeEquals(a: JNode, b: JNode): boolean {
	if (a.kind !== b.kind) return false;
	if (a.kind === "string" && b.kind === "string") return a.value === b.value;
	if (a.kind === "bool" && b.kind === "bool") return a.value === b.value;
	if (a.kind === "number" && b.kind === "number") return a.value === b.value;
	if (a.kind === "null") return true;
	if (a.kind === "array" && b.kind === "array") {
		return (
			a.items.length === b.items.length &&
			a.items.every((item, idx) => typedNodeEquals(item, b.items[idx] as JNode))
		);
	}
	if (a.kind === "object" && b.kind === "object") {
		if (a.entries.length !== b.entries.length) return false;
		for (const ea of a.entries) {
			const eb = b.entries.find((x) => x.key === ea.key);
			if (eb === undefined) return false;
			if (!typedNodeEquals(ea.value, eb.value)) return false;
		}
		return true;
	}
	return false;
}

function render(node: JNode): unknown {
	switch (node.kind) {
		case "string":
			return node.value;
		case "number":
			return node.raw.includes(".") || /[eE]/.test(node.raw) ? node.raw : node.value;
		case "bool":
			return node.value;
		case "null":
			return null;
		case "array":
			return node.items.map(render);
		case "object": {
			const out: Record<string, unknown> = {};
			for (const e of node.entries) out[e.key] = render(e.value);
			return out;
		}
	}
}

// --------------------------------------------------------------------- helpers

function sha256(buf: Buffer | string): string {
	return createHash("sha256").update(buf).digest("hex");
}

function parseJsonlStrict(
	text: string,
	label: string,
	errors: string[],
): Array<{ line: number; node: JNode }> {
	const out: Array<{ line: number; node: JNode }> = [];
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i] as string;
		if (line.trim() === "") continue;
		const node = parseStrictJson(line, `${label}:${i + 1}`, errors);
		if (node !== null) out.push({ line: i + 1, node });
	}
	return out;
}

interface RowSpec {
	key: string;
	family: string;
	arm: string | null;
	fields: Map<string, TypeSpec>;
}

interface CliArgs {
	manifest: string;
	runtimes: string[];
	oracle: string;
	receipts: string | null;
	mode: "selfqual" | "qualifying";
	repo: string;
	verdict: string | null;
}

function parseCli(argv: string[]): { args: CliArgs | null; errors: string[] } {
	const errors: string[] = [];
	const runtimes: string[] = [];
	let manifest = "";
	let oracle = "";
	let receipts: string | null = null;
	let mode = "";
	let repo = process.cwd();
	let verdict: string | null = null;
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i] as string;
		const next = (): string => {
			i += 1;
			return argv[i] as string;
		};
		if (a === "--manifest") manifest = next();
		else if (a === "--runtime") runtimes.push(next());
		else if (a === "--oracle") oracle = next();
		else if (a === "--receipts") receipts = next();
		else if (a === "--mode") mode = next();
		else if (a === "--repo") repo = next();
		else if (a === "--verdict") verdict = next();
		else errors.push(`unknown argument "${a}"`);
	}
	if (manifest === "") errors.push("--manifest is required");
	if (oracle === "") errors.push("--oracle is required");
	if (runtimes.length === 0) errors.push("at least one --runtime is required");
	if (mode !== "selfqual" && mode !== "qualifying") {
		errors.push("--mode selfqual|qualifying is required");
	}
	return {
		args:
			errors.length === 0
				? {
						manifest,
						runtimes,
						oracle,
						receipts,
						mode: mode as "selfqual" | "qualifying",
						repo,
						verdict,
					}
				: null,
		errors,
	};
}

// ------------------------------------------------------------------ admission

interface DeclaredEntry {
	key: string;
	field: string;
	family: string;
	arm: string | null;
	spec: TypeSpec;
}

function rowIdent(key: string, arm: string | null): string {
	return arm === null ? key : `${key}#${arm}`;
}

function entryIdent(key: string, field: string): string {
	return `${key}\u0000${field}`;
}

function gitOut(repo: string, gitArgs: string[]): { ok: boolean; text: string } {
	const r = spawnSync("git", gitArgs, { cwd: repo, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
	return { ok: r.status === 0, text: (r.stdout ?? "").trim() };
}

function gitShowSha(repo: string, path: string): string | null {
	const r = spawnSync("git", ["show", `HEAD:${path}`], {
		cwd: repo,
		maxBuffer: 32 * 1024 * 1024,
	});
	if (r.status !== 0) return null;
	const out = r.stdout;
	if (out === null || out === undefined) return null;
	return sha256(out);
}

interface ChildReceipt {
	kind: string;
	role: string;
	qualification: string;
	executable: string;
	argv: string[];
	route: string;
	runId: string;
	invocationId: string;
	exit: number | null;
	signal: string | null;
	error: string | null;
	timedOut: boolean;
	emissionCount: number;
	rowsPath: string;
	stdoutPath: string;
	stderrPath: string;
	transportDecode: string;
}

function readChildReceipt(
	node: JNode,
	label: string,
	errors: string[],
): ChildReceipt | null {
	const kind = asString(prop(node, "kind"));
	const role = asString(prop(node, "role"));
	const qualification = asString(prop(node, "qualification"));
	const executable = asString(prop(node, "executable"));
	const route = asString(prop(node, "route"));
	const runId = asString(prop(node, "runId"));
	const invocationId = asString(prop(node, "invocationId"));
	const transportDecode = asString(prop(node, "transportDecode"));
	const argvNodes = asArray(prop(node, "argv"));
	const argv: string[] = [];
	if (argvNodes !== null) for (const a of argvNodes) if (a.kind === "string") argv.push(a.value);
	const exitNode = prop(node, "exit");
	const exit = exitNode !== undefined && exitNode.kind === "number" ? asInt(exitNode) : null;
	const exitIsNull = exitNode !== undefined && exitNode.kind === "null";
	const signalNode = prop(node, "signal");
	const signal = signalNode !== undefined && signalNode.kind === "string" ? signalNode.value : null;
	const signalIsNull = signalNode !== undefined && signalNode.kind === "null";
	const errorNode = prop(node, "error");
	const error = errorNode !== undefined && errorNode.kind === "string" ? errorNode.value : null;
	const errorIsNull = errorNode !== undefined && errorNode.kind === "null";
	const timedOut = asBool(prop(node, "timedOut"));
	const emissionCount = asInt(prop(node, "emissionCount"));
	const rowsPath = asString(prop(node, "rowsPath"));
	const stdoutPath = asString(prop(node, "stdoutPath"));
	const stderrPath = asString(prop(node, "stderrPath"));
	if (
		kind === null ||
		role === null ||
		qualification === null ||
		executable === null ||
		route === null ||
		runId === null ||
		invocationId === null ||
		transportDecode === null ||
		argvNodes === null ||
		argv.length !== argvNodes.length ||
		emissionCount === null ||
		timedOut === null ||
		rowsPath === null ||
		stdoutPath === null ||
		stderrPath === null ||
		!(exit !== null || exitIsNull) ||
		!(signal !== null || signalIsNull) ||
		!(error !== null || errorIsNull)
	) {
		errors.push(`${label}: incomplete child receipt`);
		return null;
	}
	return {
		kind,
		role,
		qualification,
		executable,
		argv,
		route,
		runId,
		invocationId,
		exit,
		signal,
		error,
		timedOut,
		emissionCount,
		rowsPath,
		stdoutPath,
		stderrPath,
		transportDecode,
	};
}

function decodeTransport(text: string, transport: string): { text: string; count: number } {
	const lines = text.split("\n");
	let kept: string[];
	if (transport === "dafny-run-py-brace-lines") {
		kept = lines.filter((l) => l.trim().startsWith("{"));
	} else if (transport === "bun-jsonl-stdout") {
		kept = lines.filter((l) => l.trim() !== "");
	} else {
		return { text: "", count: -1 };
	}
	return { text: kept.length === 0 ? "" : `${kept.join("\n")}\n`, count: kept.length };
}

// ----------------------------------------------------------------------- main

function main(): number {
	const argv = process.argv.slice(2);
	let verdictPath: string | null = null;
	for (let i = 0; i < argv.length; i += 1) {
		if (argv[i] === "--verdict") verdictPath = argv[i + 1] ?? null;
	}
	const { args, errors: cliErrors } = parseCli(argv);
	const admissionErrors: string[] = [...cliErrors];
	const mismatches: Array<Record<string, unknown>> = [];
	const verdictExtra: Record<string, unknown> = {};

	const manifestText = args === null ? "" : readFileSync(args.manifest, "utf8");
	const manifestNode =
		args === null ? null : parseStrictJson(manifestText, "manifest", admissionErrors);
	const manifestRows = asArray(prop(manifestNode, "rows"));
	const declaredEntryCount = asInt(prop(manifestNode, "declaredEntryCount"));
	const declaredKeyCount = asInt(prop(manifestNode, "declaredKeyCount"));
	const manifestMode = asString(prop(manifestNode, "mode"));
	const manifestSha = args === null ? "" : sha256(manifestText);
	const checkerSelfPath = process.argv[1] ?? "";
	const checkerSha =
		checkerSelfPath !== "" && existsSync(checkerSelfPath)
			? sha256(readFileSync(checkerSelfPath))
			: "";

	// ---- M: the declared total entry set ------------------------------------
	const declared = new Map<string, DeclaredEntry>();
	if (args !== null) {
		if (manifestNode === null) admissionErrors.push("manifest: not strict-parseable");
		if (manifestRows === null) admissionErrors.push("manifest: rows must be an array");
		if (declaredEntryCount === null) {
			admissionErrors.push("manifest: declaredEntryCount must be an exact integer");
		}
		if (declaredKeyCount === null) {
			admissionErrors.push("manifest: declaredKeyCount must be an exact integer");
		}
		if (manifestMode === null) admissionErrors.push("manifest: mode must be a string");
		else if (manifestMode !== args.mode) {
			admissionErrors.push(
				`manifest: mode "${manifestMode}" does not match checker mode "${args.mode}"`,
			);
		}
		const seenRowIdents = new Set<string>();
		for (const [idx, rowNode] of (manifestRows ?? []).entries()) {
			const label = `manifest.rows[${idx}]`;
			const key = asString(prop(rowNode, "key"));
			const family = asString(prop(rowNode, "family"));
			const armNode = prop(rowNode, "arm");
			const arm = armNode === undefined ? null : asString(armNode);
			const fieldsNode = prop(rowNode, "fields");
			if (key === null) admissionErrors.push(`${label}: key must be a string`);
			if (family === null) admissionErrors.push(`${label}: family must be a string`);
			if (armNode !== undefined && arm === null) {
				admissionErrors.push(`${label}: arm must be a string when present`);
			}
			if (!isObject(fieldsNode)) admissionErrors.push(`${label}: fields must be an object`);
			if (key === null || family === null || !isObject(fieldsNode)) continue;
			const rid = rowIdent(key, arm);
			if (seenRowIdents.has(rid)) admissionErrors.push(`${label}: duplicate declared row "${rid}"`);
			seenRowIdents.add(rid);
			if (fieldsNode.entries.length === 0) {
				admissionErrors.push(`${label}: declared row "${rid}" has no fields`);
			}
			for (const entry of fieldsNode.entries) {
				const where = `${label}.fields.${entry.key}`;
				const typeText = asString(entry.value);
				if (typeText === null) {
					admissionErrors.push(`${where}: declared type must be a string`);
					continue;
				}
				const spec = parseTypeSpec(typeText, where, admissionErrors);
				if (spec === null) continue;
				const id = entryIdent(key, entry.key);
				if (declared.has(id)) {
					admissionErrors.push(`manifest: duplicate declared entry "${key}.${entry.key}"`);
				}
				declared.set(id, { key, field: entry.key, family, arm, spec });
			}
		}
		const distinctKeys = new Set<string>();
		for (const e of declared.values()) distinctKeys.add(rowIdent(e.key, e.arm));
		if (declared.size === 0) admissionErrors.push("manifest: empty declared entry set is prohibited");
		if (declaredEntryCount !== null && declaredEntryCount !== declared.size) {
			admissionErrors.push(
				`manifest: declaredEntryCount ${declaredEntryCount} != actual declared entries ${declared.size}`,
			);
		}
		if (declaredKeyCount !== null && declaredKeyCount !== distinctKeys.size) {
			admissionErrors.push(
				`manifest: declaredKeyCount ${declaredKeyCount} != actual declared keys ${distinctKeys.size}`,
			);
		}
	}
	// ---- R: normalized runtime projection (identity = (key, arm) + field) ----
	const runtimeValues = new Map<string, { family: string; arm: string | null; node: JNode }>();
	const runtimeRows = new Map<string, { family: string; arm: string | null }>();
	if (args !== null) {
		for (const rtPath of args.runtimes) {
			const rtText = readFileSync(rtPath, "utf8");
			const rows = parseJsonlStrict(rtText, `runtime(${rtPath})`, admissionErrors);
			for (const { line, node } of rows) {
				const label = `runtime(${rtPath}):${line}`;
				const key = asString(prop(node, "key"));
				const family = asString(prop(node, "family"));
				const armNode = prop(node, "arm");
				const arm = armNode === undefined ? null : asString(armNode);
				const fieldsNode = prop(node, "fields");
				if (key === null || family === null || !isObject(fieldsNode)) {
					admissionErrors.push(
						`${label}: runtime row must carry string key, string family and object fields`,
					);
					continue;
				}
				if (armNode !== undefined && arm === null) {
					admissionErrors.push(`${label}: arm must be a string when present`);
					continue;
				}
				const rid = rowIdent(key, arm);
				if (runtimeRows.has(rid)) admissionErrors.push(`${label}: duplicate runtime row "${rid}"`);
				runtimeRows.set(rid, { family, arm });
				for (const f of fieldsNode.entries) {
					const id = entryIdent(key, f.key);
					if (runtimeValues.has(id)) {
						admissionErrors.push(`${label}: duplicate runtime entry "${key}.${f.key}"`);
					}
					runtimeValues.set(id, { family, arm, node: f.value });
				}
			}
		}
	}

	// ---- O: normalized oracle projection (identity = (key, field)) ----------
	const oracleValues = new Map<string, JNode>();
	if (args !== null) {
		const oracleText = readFileSync(args.oracle, "utf8");
		const rows = parseJsonlStrict(oracleText, `oracle(${args.oracle})`, admissionErrors);
		for (const { line, node } of rows) {
			const label = `oracle(${args.oracle}):${line}`;
			const key = asString(prop(node, "key"));
			const field = asString(prop(node, "field"));
			const valueNode = prop(node, "value");
			if (key === null || field === null) {
				admissionErrors.push(`${label}: oracle row must carry string key and string field`);
				continue;
			}
			if (valueNode === undefined) {
				admissionErrors.push(`${label}: oracle row missing value`);
				continue;
			}
			const id = entryIdent(key, field);
			if (oracleValues.has(id)) {
				admissionErrors.push(`${label}: duplicate oracle (key,field) row "${key}.${field}"`);
				continue;
			}
			oracleValues.set(id, valueNode);
		}
	}

	// ---- set equality M = R = O (totality: no intersection relaxation) ------
	const missingInRuntime: string[] = [];
	const extraInRuntime: string[] = [];
	const missingInOracle: string[] = [];
	const extraInOracle: string[] = [];
	if (args !== null) {
		for (const id of declared.keys()) {
			if (!runtimeValues.has(id)) missingInRuntime.push(declared.get(id) ? entryName(declared.get(id) as DeclaredEntry) : id);
			if (!oracleValues.has(id)) missingInOracle.push(declared.get(id) ? entryName(declared.get(id) as DeclaredEntry) : id);
		}
		for (const id of runtimeValues.keys()) {
			if (!declared.has(id)) {
				const rt = runtimeValues.get(id);
				extraInRuntime.push(`${id.split("\u0000")[0]}.${id.split("\u0000")[1]}`);
				void rt;
			}
		}
		for (const id of oracleValues.keys()) {
			if (!declared.has(id)) {
				const parts = id.split("\u0000");
				extraInOracle.push(`${parts[0]}.${parts[1]}`);
			}
		}
	}
	for (const n of missingInRuntime.slice(0, 20)) admissionErrors.push(`totality: runtime is missing declared entry ${n}`);
	if (missingInRuntime.length > 20) {
		admissionErrors.push(`totality: ... ${missingInRuntime.length - 20} more runtime declarations missing`);
	}
	if (missingInRuntime.length > 0 && missingInRuntime.length <= 20) {
		// already listed
	}
	for (const n of missingInOracle.slice(0, 20)) admissionErrors.push(`totality: oracle is missing declared entry ${n}`);
	if (missingInOracle.length > 20) {
		admissionErrors.push(`totality: ... ${missingInOracle.length - 20} more oracle declarations missing`);
	}
	for (const n of extraInRuntime.slice(0, 20)) admissionErrors.push(`totality: runtime emits undeclared entry ${n}`);
	if (extraInRuntime.length > 20) {
		admissionErrors.push(`totality: ... ${extraInRuntime.length - 20} more undeclared runtime entries`);
	}
	for (const n of extraInOracle.slice(0, 20)) admissionErrors.push(`totality: oracle emits undeclared entry ${n}`);
	if (extraInOracle.length > 20) {
		admissionErrors.push(`totality: ... ${extraInOracle.length - 20} more undeclared oracle entries`);
	}

	// ---- exact typed value comparison over every declared entry ------------
	let matched = 0;
	const perFamily = new Map<
		string,
		{ expected: number; matched: number; mismatch: number; typeError: number }
	>();
	for (const [id, e] of declared) {
		const fam = perFamily.get(e.family) ?? { expected: 0, matched: 0, mismatch: 0, typeError: 0 };
		fam.expected += 1;
		perFamily.set(e.family, fam);
		const rt = runtimeValues.get(id);
		const ov = oracleValues.get(id);
		if (rt === undefined || ov === undefined) continue;
		if (rt.family !== e.family) {
			admissionErrors.push(
				`schema: runtime row family "${rt.family}" for ${e.key} disagrees with declared "${e.family}"`,
			);
		}
		if (rt.arm !== e.arm) {
			admissionErrors.push(
				`schema: runtime row arm ${JSON.stringify(rt.arm)} for ${e.key} disagrees with declared ${JSON.stringify(e.arm)}`,
			);
		}
		const rtOk = typedOk(rt.node, e.spec);
		const ovOk = typedOk(ov, e.spec);
		if (!rtOk || !ovOk) {
			fam.typeError += 1;
			admissionErrors.push(
				`type: ${e.key}.${e.field} declared ${specText(e.spec)} runtime=${rtOk ? "ok" : String(render(rt.node))} oracle=${ovOk ? "ok" : String(render(ov))}`,
			);
			continue;
		}
		if (typedNodeEquals(rt.node, ov)) {
			matched += 1;
			fam.matched += 1;
		} else {
			fam.mismatch += 1;
			mismatches.push({
				key: e.key,
				field: e.field,
				family: e.family,
				oracle: render(ov),
				runtime: render(rt.node),
			});
		}
	}
	if (runtimeRows.size === 0 && args !== null) admissionErrors.push("runtime: zero runtime rows admitted");

	// ---- receipts: subject / manifest / checker / child / source binding ----
	if (args !== null) {
		if (args.mode === "qualifying" && (args.receipts === null || args.receipts === "")) {
			admissionErrors.push("receipts: qualifying mode requires --receipts");
		}
		if (args.receipts !== null && args.receipts !== "") {
			const receiptText = readFileSync(args.receipts, "utf8");
			const receiptNode = parseStrictJson(receiptText, "receipts", admissionErrors);
			const rMode = asString(prop(receiptNode, "mode"));
			const expectedQualification =
				args.mode === "qualifying" ? "qualifying" : "selfqualification";
			if (rMode === null) admissionErrors.push("receipts: mode must be a string");
			else if (rMode !== args.mode) {
				admissionErrors.push(`receipts: mode "${rMode}" does not match checker mode "${args.mode}"`);
			}
			const rManifestSha = asString(prop(prop(receiptNode, "manifest"), "sha256"));
			if (rManifestSha === null) admissionErrors.push("receipts: manifest.sha256 missing");
			else if (rManifestSha !== manifestSha) {
				admissionErrors.push(`receipts: manifest sha256 ${rManifestSha} != actual ${manifestSha}`);
			}
			const rCheckerSha = asString(prop(prop(receiptNode, "checker"), "sha256"));
			if (rCheckerSha === null) admissionErrors.push("receipts: checker.sha256 missing");
			else if (rCheckerSha !== checkerSha) {
				admissionErrors.push(`receipts: checker sha256 ${rCheckerSha} != actual ${checkerSha}`);
			}
			if (args.mode === "qualifying") {
				const head = gitOut(args.repo, ["rev-parse", "HEAD"]);
				const tree = gitOut(args.repo, ["rev-parse", "HEAD^{tree}"]);
				if (!head.ok || !tree.ok) admissionErrors.push("receipts: cannot resolve git HEAD/TREE");
				const rHead = asString(prop(prop(receiptNode, "subject"), "head"));
				const rTree = asString(prop(prop(receiptNode, "subject"), "tree"));
				if (rHead !== head.text) {
					admissionErrors.push(`receipts: subject head "${String(rHead)}" != actual HEAD "${head.text}"`);
				}
				if (rTree !== tree.text) {
					admissionErrors.push(`receipts: subject tree "${String(rTree)}" != actual TREE "${tree.text}"`);
				}
			}
			const children = asArray(prop(receiptNode, "children"));
			if (children === null) admissionErrors.push("receipts: children must be an array");
			const parsedChildren: ChildReceipt[] = [];
			for (const [idx, childNode] of (children ?? []).entries()) {
				const parsed = readChildReceipt(childNode, `receipts.children[${idx}]`, admissionErrors);
				if (parsed === null) continue;
				parsedChildren.push(parsed);
				validateChild(
					parsed,
					childNode,
					args.mode,
					expectedQualification,
					admissionErrors,
				);
			}
			const invocations = new Set<string>();
			const runIds = new Set<string>();
			for (const c of parsedChildren) {
				if (invocations.has(c.invocationId)) {
					admissionErrors.push(`receipts: duplicate invocationId "${c.invocationId}"`);
				}
				invocations.add(c.invocationId);
				if (runIds.has(c.runId)) admissionErrors.push(`receipts: duplicate runId "${c.runId}"`);
				runIds.add(c.runId);
			}
			// Role roster and rows binding apply in BOTH modes: exactly one child
			// per semantic role, and the rows files this checker reads must be
			// exactly those children's rows files.
			const requiredRoles = ["runtime-core", "runtime-receiving", "oracle"];
			for (const roleName of requiredRoles) {
				const found = parsedChildren.filter((c) => c.role === roleName);
				if (found.length !== 1) {
					admissionErrors.push(
						`receipts: exactly one "${roleName}" role child is required (found ${found.length})`,
					);
				}
			}
			for (const c of parsedChildren) {
				if (!requiredRoles.includes(c.role)) {
					admissionErrors.push(`receipts: unexpected child role "${c.role}"`);
				}
			}
			const coreChild = parsedChildren.find((c) => c.role === "runtime-core");
			const recvChild = parsedChildren.find((c) => c.role === "runtime-receiving");
			const oracleChild = parsedChildren.find((c) => c.role === "oracle");
			if (coreChild !== undefined && recvChild !== undefined) {
				const passed = new Set(args.runtimes.map((p) => resolve(p)));
				const bound = new Set([resolve(coreChild.rowsPath), resolve(recvChild.rowsPath)]);
				for (const p of passed) {
					if (!bound.has(p)) admissionErrors.push(`receipts: --runtime "${p}" is not a receipt rows file`);
				}
				for (const p of bound) {
					if (!passed.has(p)) admissionErrors.push(`receipts: child rows "${p}" was not admitted`);
				}
			}
			if (oracleChild !== undefined && resolve(args.oracle) !== resolve(oracleChild.rowsPath)) {
				admissionErrors.push("receipts: --oracle is not the oracle child rows file");
			}
			verdictExtra.children = parsedChildren.map((c) => ({
				kind: c.kind,
				qualification: c.qualification,
				exit: c.exit,
				emissionCount: c.emissionCount,
				invocationId: c.invocationId,
			}));
		}
	}

	return finish(
		args,
		verdictPath,
		admissionErrors,
		mismatches,
		matched,
		perFamily,
		declared.size,
		verdictExtra,
		manifestSha,
		checkerSha,
		runtimeValues.size,
		oracleValues.size,
	);
}

// --------------------------------------------------------------------- helpers

function entryName(e: DeclaredEntry): string {
	return `${e.key}.${e.field}`;
}

function specText(spec: TypeSpec): string {
	return spec.kind === "vector" ? `${specText(spec.of)}[]` : spec.kind;
}

function validateChild(
	parsed: ChildReceipt,
	childNode: JNode,
	mode: "selfqual" | "qualifying",
	expectedQualification: string,
	errors: string[],
): void {
	const tag = `receipts: child "${parsed.kind}"`;
	if (parsed.qualification !== expectedQualification) {
		errors.push(`${tag} qualification "${parsed.qualification}" != required "${expectedQualification}"`);
	}
	if (parsed.exit !== 0) errors.push(`${tag} exit ${String(parsed.exit)} is not 0`);
	if (parsed.signal !== null) errors.push(`${tag} signal ${parsed.signal} is not null`);
	if (parsed.error !== null) errors.push(`${tag} error ${parsed.error} is not null`);
	if (parsed.timedOut) errors.push(`${tag} timed out`);
	if (parsed.executable === "") errors.push(`${tag} executable missing`);
	if (parsed.route === "") errors.push(`${tag} route missing`);
	const joined = [parsed.executable, ...parsed.argv].join(" ");
	if (mode === "qualifying" && joined.includes("selfqual")) {
		errors.push(`${tag} is a selfqualification child (${joined})`);
	}
	let present = true;
	for (const p of [parsed.rowsPath, parsed.stdoutPath, parsed.stderrPath]) {
		if (!existsSync(p)) {
			errors.push(`${tag} file missing: ${p}`);
			present = false;
		}
	}
	if (!present) return;
	const rowsText = readFileSync(parsed.rowsPath, "utf8");
	const stdoutText = readFileSync(parsed.stdoutPath, "utf8");
	const stderrText = readFileSync(parsed.stderrPath, "utf8");
	const decoded = decodeTransport(stdoutText, parsed.transportDecode);
	if (decoded.count < 0) {
		errors.push(`${tag} unknown transportDecode "${parsed.transportDecode}"`);
	} else if (decoded.text !== rowsText) {
		errors.push(`${tag} rows file is not the documented decode of its raw stdout`);
	}
	const rowCount = rowsText.split("\n").filter((l) => l.trim() !== "").length;
	if (parsed.emissionCount !== rowCount) {
		errors.push(`${tag} emissionCount ${parsed.emissionCount} != measured rows ${rowCount}`);
	}
	if (asString(prop(childNode, "rowsSha256")) !== sha256(rowsText)) {
		errors.push(`${tag} rowsSha256 mismatch`);
	}
	if (asString(prop(childNode, "stdoutSha256")) !== sha256(stdoutText)) {
		errors.push(`${tag} stdoutSha256 mismatch`);
	}
	if (asString(prop(childNode, "stderrSha256")) !== sha256(stderrText)) {
		errors.push(`${tag} stderrSha256 mismatch`);
	}
	const sources = asArray(prop(childNode, "sources"));
	if (sources === null) {
		errors.push(`${tag} sources must be an array`);
		return;
	}
	const top = gitOut(process.cwd(), ["rev-parse", "--show-toplevel"]);
	const root = top.ok ? top.text : process.cwd();
	for (const s of sources) {
		const path = asString(prop(s, "path"));
		const want = asString(prop(s, "sha256"));
		if (path === null || want === null) {
			errors.push(`${tag} source entry must carry path and sha256`);
			continue;
		}
		const worktreePath = resolve(root, path);
		if (!existsSync(worktreePath)) {
			errors.push(`${tag} source missing in worktree: ${path}`);
			continue;
		}
		const actual = sha256(readFileSync(worktreePath));
		if (actual !== want) errors.push(`${tag} source ${path} worktree sha256 ${actual} != ${want}`);
		if (mode === "qualifying") {
			const blob = gitShowSha(root, path);
			if (blob === null) errors.push(`${tag} source ${path} is not committed at HEAD`);
			else if (blob !== want) errors.push(`${tag} source ${path} committed blob sha256 ${blob} != ${want}`);
		}
	}
}

function finish(
	args: CliArgs | null,
	verdictPath: string | null,
	admissionErrors: string[],
	mismatches: Array<Record<string, unknown>>,
	matched: number,
	perFamily: Map<string, { expected: number; matched: number; mismatch: number; typeError: number }>,
	declaredCount: number,
	verdictExtra: Record<string, unknown>,
	manifestSha: string,
	checkerSha: string,
	runtimeCount: number,
	oracleCount: number,
): number {
	const families: Record<string, unknown> = {};
	for (const [fam, v] of [...perFamily.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
		families[fam] = v;
	}
	// Total pass requires zero admission errors (which include every totality,
	// schema, type and receipt failure) AND zero value mismatches AND a
	// non-empty declared contract. No intersection relaxation exists here.
	const totalOk = admissionErrors.length === 0 && mismatches.length === 0 && declaredCount > 0;
	const verdict = {
		act: "ACT-CLINEMM-ACE-02-C5-COMPARATOR-TOTALITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01",
		checker: "ace02c5.strict-comparator/1",
		checkerSha256: checkerSha,
		mode: args === null ? null : args.mode,
		inputs: {
			manifest: args === null ? null : args.manifest,
			manifestSha256: manifestSha,
			runtimes: args === null ? [] : args.runtimes,
			oracle: args === null ? null : args.oracle,
			receipts: args === null ? null : args.receipts,
		},
		admission: { admissionErrorCount: admissionErrors.length, admissionErrors },
		counts: {
			expected: declaredCount,
			admittedRuntimeEntries: runtimeCount,
			admittedOracleEntries: oracleCount,
			matched,
			mismatched: mismatches.length,
		},
		families,
		mismatches,
		receipts: verdictExtra,
		normalPass: totalOk,
	};
	if (verdictPath !== null && verdictPath !== "") {
		writeFileSync(verdictPath, `${JSON.stringify(verdict, null, 2)}\n`);
	}
	console.log(
		JSON.stringify({
			normalPass: totalOk,
			admissionErrors: admissionErrors.length,
			expected: declaredCount,
			matched,
			mismatched: mismatches.length,
		}),
	);
	return totalOk ? 0 : 1;
}

process.exitCode = main();

// __APPEND_MARK__
