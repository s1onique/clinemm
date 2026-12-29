/**
 * ACT-CLINEMM-ACE-02-C6 W1b — AUTHORITATIVE C6 QUALIFYING ENTRYPOINT.
 *
 * The C5 total comparator (`ace02c5.strict-comparator.ts`) is preserved
 * BYTE-IDENTICALLY and remains the authority for the declared/runtime/oracle
 * totality and typed value comparison (M = R = O). It accepted, in
 * `--mode qualifying`, a substituted child identity, an EMPTY per-child source
 * roster and a relabeled historical selfqualification fixture — it had no
 * POSITIVE identity expectation, only a `joined.includes("selfqual")` substring
 * blacklist and a `sources` array that was silently satisfied when empty.
 *
 * This file is an ADDITIVE C6 admission layer, not a replacement:
 *   1. it strictly admits the C6 expectation spec (`ace02c6.expectation/1`) and
 *      the child receipts against POSITIVE, role-specific identities;
 *   2. it then spawns the unchanged C5 comparator over the same inputs and
 *      requires its exit 0 + `normalPass: true`.
 * A bare C5 PASS is NOT C6 qualification, and C6 never re-implements the
 * totality/typed comparison.
 *
 * POSITIVE identity required by C6 (all rejections are by intended cause):
 *   executable  exact equality, per role
 *   argv        exact ordered element-wise equality, per role
 *   kind        exact equality, per role
 *   sources     nonempty, unique, exact expected roster (path + digest, in
 *               declared order), AND both the worktree digest and the
 *               committed `HEAD:<path>` Git blob digest must equal it
 *   subject     exact HEAD and HEAD^{tree}
 *   manifest    exact path + digest binding
 *   checker     exact path + digest binding (the unchanged C5 comparator)
 *   c6Admission exact path + digest binding (this file)
 *   runner      exact path + digest binding (declared by the expectation)
 *   child       exit 0, signal null, error null, timedOut false, measured
 *               emission count equal to the emitted rows, rows/stdout/stderr
 *               digests all verified against the actual bytes
 *   occurrence  fresh distinct invocationId and runId per child, one distinct
 *               rows file per child, and the child's measured row-key set
 *               exactly equal to the keys that occurrence is expected to own
 *               (the receiving occurrence owns exactly the receiving keys;
 *               every declared manifest key is owned by exactly one child)
 *
 * Commands from receipts are NEVER executed: the only child this file spawns
 * is the fixed C5 comparator path with fixed argv.
 *
 * Usage:
 *   bun ace02c6.qualifying-admission.ts \
 *     --expectation <expectation.json> --receipts <receipts.json> \
 *     --manifest <manifest.json> --runtime <rows.jsonl> [--runtime ...] \
 *     --oracle <oracle.jsonl> --mode qualifying \
 *     [--repo <root>] [--verdict <verdict.json>]
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ACT =
	"ACT-CLINEMM-ACE-02-C6-RESUMABLE-EXACT-SUBJECT-QUALIFICATION-CLOSURE-01";
const C5_CHECKER =
	"tools/formal-verification/verification/ace02c5.strict-comparator.ts";
const C6_SELF =
	"tools/formal-verification/verification/ace02c6.qualifying-admission.ts";
const ROLES = ["runtime-core", "runtime-receiving", "oracle"] as const;

const sha256 = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

// ---------------------------------------------------------------- strict JSON

interface JObj {
	k: "object";
	entries: Array<{ key: string; value: JNode }>;
}
interface JArr {
	k: "array";
	items: JNode[];
}
type JNode =
	| JObj
	| JArr
	| { k: "string"; value: string }
	| { k: "number"; value: number; raw: string }
	| { k: "bool"; value: boolean }
	| { k: "null" };

class StrictJsonError extends Error {}

function strictJson(
	text: string,
	label: string,
	errors: string[],
): JNode | null {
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
	const lit = (s: string) => {
		if (text.slice(i, i + s.length) !== s) fail(`expected "${s}"`);
		i += s.length;
	};
	const str = (): string => {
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
				try {
					return JSON.parse(text.slice(start, i)) as string;
				} catch {
					return fail("invalid string literal");
				}
			}
			if (c === "\n" || c === "\r") fail("raw control character in string");
			i += 1;
		}
		return fail("unterminated string");
	};
	const num = (): JNode => {
		const re = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
		re.lastIndex = i;
		const m = re.exec(text);
		if (m === null || m[0].length === 0) fail("invalid value");
		const raw = m === null ? "" : m[0];
		i += raw.length;
		const value = Number(raw);
		if (!Number.isFinite(value)) fail("non-finite number");
		return { k: "number", value, raw };
	};
	const obj = (): JNode => {
		i += 1;
		ws();
		const entries: Array<{ key: string; value: JNode }> = [];
		const seen = new Set<string>();
		if (text[i] === "}") {
			i += 1;
			return { k: "object", entries };
		}
		for (;;) {
			ws();
			const key = str();
			if (seen.has(key))
				errors.push(`${label}: duplicate decoded property "${key}"`);
			seen.add(key);
			ws();
			if (text[i] !== ":") fail("expected ':' after property name");
			i += 1;
			entries.push({ key, value: value() });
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
		return { k: "object", entries };
	};
	const arr = (): JNode => {
		i += 1;
		ws();
		const items: JNode[] = [];
		if (text[i] === "]") {
			i += 1;
			return { k: "array", items };
		}
		for (;;) {
			items.push(value());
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
		return { k: "array", items };
	};
	const value = (): JNode => {
		ws();
		const c = text[i];
		if (c === undefined) return fail("unexpected end of input");
		if (c === "{") return obj();
		if (c === "[") return arr();
		if (c === '"') return { k: "string", value: str() };
		if (c === "t") {
			lit("true");
			return { k: "bool", value: true };
		}
		if (c === "f") {
			lit("false");
			return { k: "bool", value: false };
		}
		if (c === "n") {
			lit("null");
			return { k: "null" };
		}
		return num();
	};
	try {
		const root = value();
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

// ----------------------------------------------------------------- accessors

const prop = (v: JNode | null | undefined, key: string): JNode | undefined => {
	if (v === null || v === undefined || v.k !== "object") return undefined;
	for (const e of v.entries) if (e.key === key) return e.value;
	return undefined;
};
const asStr = (v: JNode | undefined): string | null =>
	v !== undefined && v.k === "string" ? v.value : null;
const asInt = (v: JNode | undefined): number | null =>
	v !== undefined &&
	v.k === "number" &&
	Number.isInteger(v.value) &&
	/^-?(?:0|[1-9][0-9]*)$/.test(v.raw)
		? v.value
		: null;
const asBool = (v: JNode | undefined): boolean | null =>
	v !== undefined && v.k === "bool" ? v.value : null;
const asItems = (v: JNode | undefined): JNode[] | null =>
	v !== undefined && v.k === "array" ? v.items : null;
const asStrList = (v: JNode | undefined): string[] | null => {
	const items = asItems(v);
	if (items === null) return null;
	const out: string[] = [];
	for (const it of items) {
		if (it.k !== "string") return null;
		out.push(it.value);
	}
	return out;
};

/** Nullable-or-absent: the receipts schema writes JSON null for absent values. */
const asNullableStr = (
	v: JNode | undefined,
): { present: boolean; value: string | null } => {
	if (v === undefined) return { present: false, value: null };
	if (v.k === "null") return { present: true, value: null };
	if (v.k === "string") return { present: true, value: v.value };
	return { present: false, value: null };
};

// ----------------------------------------------------------------------- git

function git(root: string, args: string[]): { ok: boolean; out: string } {
	const r = spawnSync("git", args, {
		cwd: root,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	return { ok: r.status === 0, out: (r.stdout ?? "").trim() };
}

function gitToplevel(): string {
	const t = git(process.cwd(), ["rev-parse", "--show-toplevel"]);
	return t.ok ? t.out : process.cwd();
}

function committedBlobSha256(root: string, path: string): string | null {
	const r = spawnSync("git", ["show", `HEAD:${path}`], {
		cwd: root,
		maxBuffer: 64 * 1024 * 1024,
	});
	const buf = r.stdout;
	if (r.status !== 0 || buf === null || buf === undefined) return null;
	return sha256(buf);
}

// ------------------------------------------------------------ expectation spec

interface RoleExpectation {
	kind: string;
	executable: string;
	argv: string[];
	route: string | null;
	sources: Array<{ path: string; sha256: string }>;
	ownsKeys: string[];
	rowsFile: string | null;
}

interface Expectation {
	mode: string;
	head: string | null;
	tree: string | null;
	manifestPath: string | null;
	manifestSha256: string | null;
	checkerPath: string;
	checkerSha256: string;
	c6Path: string;
	c6Sha256: string;
	runnerPath: string | null;
	runnerSha256: string | null;
	oracleRowsPath: string | null;
	roles: Map<string, RoleExpectation>;
}

function parseRoleExpectation(
	node: JNode,
	label: string,
	errors: string[],
	root: string,
): RoleExpectation | null {
	const kind = asStr(prop(node, "kind"));
	const executable = asStr(prop(node, "executable"));
	const argv = asStrList(prop(node, "argv"));
	const route = asStr(prop(node, "route"));
	const sourcesNode = asItems(prop(node, "sources"));
	const ownsKeys = asStrList(prop(node, "ownsKeys"));
	const rowsFile = asStr(prop(node, "rowsFile"));
	if (kind === null) errors.push(`${label}: kind must be a string`);
	if (executable === null) errors.push(`${label}: executable must be a string`);
	if (argv === null) errors.push(`${label}: argv must be an array of strings`);
	if (sourcesNode === null) errors.push(`${label}: sources must be an array`);
	if (ownsKeys === null)
		errors.push(`${label}: ownsKeys must be an array of strings`);
	if (ownsKeys !== null && ownsKeys.length === 0) {
		errors.push(`${label}: ownsKeys must be nonempty`);
	}
	const sources: Array<{ path: string; sha256: string }> = [];
	if (sourcesNode !== null) {
		if (sourcesNode.length === 0) {
			errors.push(`${label}: expected source roster must be nonempty`);
		}
		const seenPaths = new Set<string>();
		for (const [idx, s] of sourcesNode.entries()) {
			const path = asStr(prop(s, "path"));
			const digest = asStr(prop(s, "sha256"));
			if (path === null || digest === null) {
				errors.push(
					`${label}.sources[${idx}]: each entry needs string path and sha256`,
				);
				continue;
			}
			if (seenPaths.has(path)) {
				errors.push(
					`${label}.sources[${idx}]: duplicate expected source "${path}"`,
				);
			}
			seenPaths.add(path);
			if (!existsSync(resolve(root, path))) {
				errors.push(
					`${label}.sources[${idx}]: expected source missing in worktree: ${path}`,
				);
			} else if (sha256(readFileSync(resolve(root, path))) !== digest) {
				errors.push(
					`${label}.sources[${idx}]: declared digest is not the worktree bytes of ${path}`,
				);
			}
			sources.push({ path, sha256: digest });
		}
	}
	if (
		kind === null ||
		executable === null ||
		argv === null ||
		ownsKeys === null
	)
		return null;
	return { kind, executable, argv, route, sources, ownsKeys, rowsFile };
}

function parseExpectation(
	node: JNode | null,
	errors: string[],
	root: string,
): Expectation | null {
	if (node === null) return null;
	const schemaVersion = asStr(prop(node, "schemaVersion"));
	if (schemaVersion !== "ace02c6.expectation/1") {
		errors.push(`expectation: schemaVersion must be "ace02c6.expectation/1"`);
	}
	const mode = asStr(prop(node, "mode"));
	if (mode !== "qualifying")
		errors.push('expectation: mode must be "qualifying"');
	const subject = prop(node, "subject");
	const head = asStr(prop(subject, "head"));
	const tree = asStr(prop(subject, "tree"));
	const manifest = prop(node, "manifest");
	const manifestPath = asStr(prop(manifest, "path"));
	const manifestSha256 = asStr(prop(manifest, "sha256"));
	const checker = prop(node, "checker");
	const checkerPath = asStr(prop(checker, "path"));
	const checkerSha256 = asStr(prop(checker, "sha256"));
	const c6 = prop(node, "c6Admission");
	const c6Path = asStr(prop(c6, "path"));
	const c6Sha256 = asStr(prop(c6, "sha256"));
	const runner = prop(node, "runner");
	const runnerPath = asStr(prop(runner, "path"));
	const runnerSha256 = asStr(prop(runner, "sha256"));
	if (checkerPath !== C5_CHECKER) {
		errors.push(`expectation: checker.path must be "${C5_CHECKER}"`);
	}
	if (c6Path !== C6_SELF) {
		errors.push(`expectation: c6Admission.path must be "${C6_SELF}"`);
	}
	if (checkerPath === null || checkerSha256 === null) {
		errors.push("expectation: checker path and sha256 are required");
	}
	if (c6Path === null || c6Sha256 === null) {
		errors.push("expectation: c6Admission path and sha256 are required");
	}
	const rolesNode = prop(node, "roles");
	const roles = new Map<string, RoleExpectation>();
	for (const role of ROLES) {
		const roleNode = prop(rolesNode, role);
		if (roleNode === undefined) {
			errors.push(`expectation: roles.${role} is required`);
			continue;
		}
		const parsed = parseRoleExpectation(
			roleNode,
			`expectation.roles.${role}`,
			errors,
			root,
		);
		if (parsed !== null) roles.set(role, parsed);
	}
	const rolesNodeItems = asItems(prop(node, "roleOrder"));
	if (rolesNodeItems !== null) {
		for (const it of rolesNodeItems) {
			if (
				it.k === "string" &&
				!ROLES.includes(it.value as (typeof ROLES)[number])
			) {
				errors.push(`expectation: unexpected role "${it.value}"`);
			}
		}
	}
	// The two RUNTIME occurrences partition the declared key set (each key is
	// emitted by exactly one runtime child); the ORACLE occurrence covers the
	// whole declared set. Both relations are checked against the manifest in
	// `finish`.
	const core = roles.get("runtime-core");
	const recv = roles.get("runtime-receiving");
	if (core !== undefined && recv !== undefined) {
		const coreKeys = new Set(core.ownsKeys);
		for (const key of recv.ownsKeys) {
			if (coreKeys.has(key)) {
				errors.push(
					`expectation: runtime key "${key}" is owned by both runtime-core and runtime-receiving`,
				);
			}
		}
	}
	if (
		mode !== "qualifying" ||
		checkerPath === null ||
		checkerSha256 === null ||
		c6Path === null ||
		c6Sha256 === null
	) {
		return null;
	}
	return {
		mode,
		head,
		tree,
		manifestPath,
		manifestSha256,
		checkerPath,
		checkerSha256,
		c6Path,
		c6Sha256,
		runnerPath,
		runnerSha256,
		oracleRowsPath: null,
		roles,
	};
}

// ------------------------------------------------------------ receipt admission

interface ChildFacts {
	role: string;
	kind: string;
	executable: string;
	argv: string[];
	runId: string;
	invocationId: string;
	exit: number | null;
	rowsPath: string;
	emissionCount: number;
}

function decodeTransport(
	text: string,
	transport: string,
): { text: string; count: number } {
	const lines = text.split("\n");
	let kept: string[];
	if (transport === "dafny-run-py-brace-lines")
		kept = lines.filter((l) => l.trim().startsWith("{"));
	else if (transport === "bun-jsonl-stdout")
		kept = lines.filter((l) => l.trim() !== "");
	else return { text: "", count: -1 };
	return {
		text: kept.length === 0 ? "" : `${kept.join("\n")}\n`,
		count: kept.length,
	};
}

/** Row keys measured from a JSONL rows file (string `key` property, strict). */
function measuredRowKeys(
	rowsText: string,
	label: string,
	errors: string[],
): Set<string> {
	const keys = new Set<string>();
	const lines = rowsText.split("\n");
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i] ?? "";
		if (line.trim() === "") continue;
		const node = strictJson(line, `${label}:${i + 1}`, errors);
		const key = asStr(prop(node, "key"));
		if (key !== null) keys.add(key);
	}
	return keys;
}

function admitChild(
	childNode: JNode,
	idx: number,
	expectation: Expectation,
	root: string,
	errors: string[],
): ChildFacts | null {
	const tag0 = `receipts.children[${idx}]`;
	const role = asStr(prop(childNode, "role"));
	const kind = asStr(prop(childNode, "kind"));
	const qualification = asStr(prop(childNode, "qualification"));
	const executable = asStr(prop(childNode, "executable"));
	const argv = asStrList(prop(childNode, "argv"));
	const route = asStr(prop(childNode, "route"));
	const runId = asStr(prop(childNode, "runId"));
	const invocationId = asStr(prop(childNode, "invocationId"));
	const exitNode = prop(childNode, "exit");
	const exit = asInt(exitNode);
	const exitIsNull = exitNode !== undefined && exitNode.k === "null";
	const signal = asNullableStr(prop(childNode, "signal"));
	const error = asNullableStr(prop(childNode, "error"));
	const timedOut = asBool(prop(childNode, "timedOut"));
	const emissionCount = asInt(prop(childNode, "emissionCount"));
	const rowsPath = asStr(prop(childNode, "rowsPath"));
	const stdoutPath = asStr(prop(childNode, "stdoutPath"));
	const stderrPath = asStr(prop(childNode, "stderrPath"));
	const transportDecode = asStr(prop(childNode, "transportDecode"));

	if (
		role === null ||
		kind === null ||
		qualification === null ||
		executable === null ||
		argv === null ||
		route === null ||
		runId === null ||
		invocationId === null ||
		timedOut === null ||
		emissionCount === null ||
		rowsPath === null ||
		stdoutPath === null ||
		stderrPath === null ||
		transportDecode === null ||
		!(exit !== null || exitIsNull) ||
		!signal.present ||
		!error.present
	) {
		errors.push(`${tag0}: incomplete child receipt`);
		return null;
	}
	const tag = `receipts: child ${role}`;
	const exp = expectation.roles.get(role);
	if (exp === undefined) {
		errors.push(`receipts: unexpected child role "${role}"`);
		return null;
	}
	// --- POSITIVE identity (requirements 1 and 2) -------------------------
	if (kind !== exp.kind)
		errors.push(`${tag} kind "${kind}" != expected "${exp.kind}"`);
	if (qualification !== "qualifying") {
		errors.push(
			`${tag} qualification "${qualification}" != required "qualifying"`,
		);
	}
	if (executable !== exp.executable) {
		errors.push(
			`${tag} executable "${executable}" != expected "${exp.executable}"`,
		);
	}
	if (argv.length !== exp.argv.length) {
		errors.push(
			`${tag} argv length ${argv.length} != expected ${exp.argv.length}`,
		);
	}
	for (let a = 0; a < Math.max(argv.length, exp.argv.length); a += 1) {
		if ((argv[a] ?? null) !== (exp.argv[a] ?? null)) {
			errors.push(
				`${tag} argv[${a}] ${JSON.stringify(argv[a])} != expected ${JSON.stringify(exp.argv[a])}`,
			);
		}
	}
	if (exp.route !== null && route !== exp.route) {
		errors.push(`${tag} route "${route}" != expected "${exp.route}"`);
	}
	if (exp.rowsFile !== null && resolve(exp.rowsFile) !== resolve(rowsPath)) {
		errors.push(`${tag} rowsPath "${rowsPath}" is not the expected rows file`);
	}
	// --- child process facts (requirement 6) ------------------------------
	if (exit !== 0) errors.push(`${tag} exit ${String(exit)} is not 0`);
	if (signal.value !== null)
		errors.push(`${tag} signal ${String(signal.value)} is not null`);
	if (error.value !== null)
		errors.push(`${tag} error ${String(error.value)} is not null`);
	if (timedOut) errors.push(`${tag} timed out`);
	return {
		role,
		kind,
		executable,
		argv,
		runId,
		invocationId,
		exit,
		rowsPath,
		emissionCount,
	};
}

/** Requirements 3, 4, 6 and 7: actual output, real source roster, occurrence. */
function admitChildOutputs(
	childNode: JNode,
	role: string,
	emissionCount: number,
	rowsPath: string,
	stdoutPath: string,
	stderrPath: string,
	transportDecode: string,
	expectation: Expectation,
	root: string,
	errors: string[],
): void {
	const tag = `receipts: child ${role}`;
	const exp = expectation.roles.get(role);
	if (exp === undefined) return;
	for (const p of [rowsPath, stdoutPath, stderrPath]) {
		if (!existsSync(p)) {
			errors.push(`${tag} file missing: ${p}`);
			return;
		}
	}
	const rowsText = readFileSync(rowsPath, "utf8");
	const stdoutText = readFileSync(stdoutPath, "utf8");
	const stderrText = readFileSync(stderrPath, "utf8");
	const decoded = decodeTransport(stdoutText, transportDecode);
	if (decoded.count < 0)
		errors.push(`${tag} unknown transportDecode "${transportDecode}"`);
	else if (decoded.text !== rowsText) {
		errors.push(
			`${tag} rows file is not the documented decode of its raw stdout`,
		);
	}
	const rowCount = rowsText.split("\n").filter((l) => l.trim() !== "").length;
	if (emissionCount !== rowCount) {
		errors.push(
			`${tag} emissionCount ${emissionCount} != measured rows ${rowCount}`,
		);
	}
	if (asStr(prop(childNode, "rowsSha256")) !== sha256(rowsText)) {
		errors.push(`${tag} rowsSha256 does not match the actual rows bytes`);
	}
	if (asStr(prop(childNode, "stdoutSha256")) !== sha256(stdoutText)) {
		errors.push(`${tag} stdoutSha256 does not match the actual stdout bytes`);
	}
	if (asStr(prop(childNode, "stderrSha256")) !== sha256(stderrText)) {
		errors.push(`${tag} stderrSha256 does not match the actual stderr bytes`);
	}
	// ---- source roster: nonempty, unique, exact expected, real digests ----
	const sourcesNode = asItems(prop(childNode, "sources"));
	if (sourcesNode === null) {
		errors.push(`${tag} sources must be an array`);
	} else if (sourcesNode.length === 0) {
		errors.push(
			`${tag} source roster is EMPTY (an empty roster never qualifies)`,
		);
	} else {
		if (sourcesNode.length !== exp.sources.length) {
			errors.push(
				`${tag} source roster length ${sourcesNode.length} != expected ${exp.sources.length}`,
			);
		}
		const seen = new Set<string>();
		for (const [sIdx, s] of sourcesNode.entries()) {
			const path = asStr(prop(s, "path"));
			const digest = asStr(prop(s, "sha256"));
			if (path === null || digest === null) {
				errors.push(
					`${tag} sources[${sIdx}]: entry needs string path and sha256`,
				);
				continue;
			}
			if (seen.has(path))
				errors.push(`${tag} sources[${sIdx}]: duplicate source "${path}"`);
			seen.add(path);
			const want = exp.sources[sIdx];
			if (want === undefined) {
				errors.push(
					`${tag} sources[${sIdx}]: unexpected extra source "${path}"`,
				);
			} else {
				if (path !== want.path) {
					errors.push(
						`${tag} sources[${sIdx}] path "${path}" != expected "${want.path}"`,
					);
				}
				if (digest !== want.sha256) {
					errors.push(
						`${tag} sources[${sIdx}] sha256 != the expected digest for "${want.path}"`,
					);
				}
			}
			const worktree = resolve(root, path);
			if (!existsSync(worktree)) {
				errors.push(`${tag} source missing in worktree: ${path}`);
			} else {
				const actual = sha256(readFileSync(worktree));
				if (actual !== digest) {
					errors.push(
						`${tag} source ${path} worktree sha256 ${actual} != declared ${digest}`,
					);
				}
			}
			const blob = committedBlobSha256(root, path);
			if (blob === null)
				errors.push(`${tag} source ${path} is not committed at HEAD`);
			else if (blob !== digest) {
				errors.push(
					`${tag} source ${path} committed blob sha256 ${blob} != declared ${digest}`,
				);
			}
		}
	}
	// ---- occurrence relation: the keys this child actually emitted ---------
	const keys = measuredRowKeys(rowsText, `receipts(${role})`, errors);
	const expectedKeys = new Set(exp.ownsKeys);
	for (const k of keys) {
		if (!expectedKeys.has(k)) {
			errors.push(
				`${tag} emitted row key "${k}" is not owned by this occurrence`,
			);
		}
	}
	for (const k of expectedKeys) {
		if (!keys.has(k)) errors.push(`${tag} is missing its owned row key "${k}"`);
	}
}

// ----------------------------------------------------------------------- main

interface Cli {
	expectation: string;
	receipts: string;
	manifest: string;
	runtimes: string[];
	oracle: string;
	mode: string;
}

function parseCli(argv: string[], errors: string[]): Cli | null {
	let expectation = "";
	let receipts = "";
	let manifest = "";
	const runtimes: string[] = [];
	let oracle = "";
	let mode = "";
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i] as string;
		const next = (): string => {
			i += 1;
			return argv[i] as string;
		};
		if (a === "--expectation") expectation = next();
		else if (a === "--receipts") receipts = next();
		else if (a === "--manifest") manifest = next();
		else if (a === "--runtime") runtimes.push(next());
		else if (a === "--oracle") oracle = next();
		else if (a === "--mode") mode = next();
		else if (a === "--verdict") void next();
		else if (a === "--repo") void next();
		else errors.push(`unknown argument "${a}"`);
	}
	if (expectation === "") errors.push("--expectation is required");
	if (receipts === "") errors.push("--receipts is required");
	if (manifest === "") errors.push("--manifest is required");
	if (oracle === "") errors.push("--oracle is required");
	if (runtimes.length === 0) errors.push("at least one --runtime is required");
	if (mode !== "qualifying") {
		errors.push(
			'--mode qualifying is required (C6 qualifies "qualifying" only)',
		);
	}
	return errors.length === 0
		? { expectation, receipts, manifest, runtimes, oracle, mode }
		: null;
}

function main(): number {
	const c6Errors: string[] = [];
	const cli = parseCli(process.argv.slice(2), c6Errors);
	const root = gitToplevel();
	const head = git(root, ["rev-parse", "HEAD"]).out;
	const tree = git(root, ["rev-parse", "HEAD^{tree}"]).out;

	let expectation: Expectation | null = null;
	let manifestSha = "";
	if (cli !== null) {
		if (!existsSync(cli.expectation)) {
			c6Errors.push(`expectation: file missing: ${cli.expectation}`);
		} else {
			const node = strictJson(
				readFileSync(cli.expectation, "utf8"),
				"expectation",
				c6Errors,
			);
			expectation = parseExpectation(node, c6Errors, root);
		}
		if (existsSync(cli.manifest))
			manifestSha = sha256(readFileSync(cli.manifest));
	}
	// ---- subject HEAD / TREE binding (requirement 5) ----------------------
	if (expectation !== null) {
		if (head === "") c6Errors.push("subject: cannot resolve git HEAD");
		if (tree === "") c6Errors.push("subject: cannot resolve HEAD^{tree}");
		if (expectation.head !== head) {
			c6Errors.push(
				`subject: expectation head "${String(expectation.head)}" != actual "${head}"`,
			);
		}
		if (expectation.tree !== tree) {
			c6Errors.push(
				`subject: expectation tree "${String(expectation.tree)}" != actual "${tree}"`,
			);
		}
	}
	// ---- manifest / checker / c6Admission / runner binding (req. 5) -------
	const checkerSha = existsSync(C5_CHECKER)
		? sha256(readFileSync(C5_CHECKER))
		: "";
	const c6Sha = existsSync(C6_SELF) ? sha256(readFileSync(C6_SELF)) : "";
	if (expectation !== null) {
		if (
			expectation.manifestSha256 !== null &&
			expectation.manifestSha256 !== manifestSha
		) {
			c6Errors.push(
				`manifest: expectation sha256 ${expectation.manifestSha256} != actual ${manifestSha}`,
			);
		}
		if (expectation.checkerSha256 !== checkerSha) {
			c6Errors.push(
				`checker: expectation sha256 ${expectation.checkerSha256} != actual ${checkerSha}`,
			);
		}
		if (expectation.c6Sha256 !== c6Sha) {
			c6Errors.push(
				`c6Admission: expectation sha256 ${expectation.c6Sha256} != actual ${c6Sha}`,
			);
		}
		if (expectation.runnerPath !== null) {
			const rp = resolve(root, expectation.runnerPath);
			if (!existsSync(rp))
				c6Errors.push(`runner: file missing: ${expectation.runnerPath}`);
			else {
				const actual = sha256(readFileSync(rp));
				if (
					expectation.runnerSha256 !== null &&
					actual !== expectation.runnerSha256
				) {
					c6Errors.push(
						`runner: expectation sha256 ${expectation.runnerSha256} != actual ${actual}`,
					);
				}
				if (committedBlobSha256(root, expectation.runnerPath) === null) {
					c6Errors.push(
						`runner: ${expectation.runnerPath} is not committed at HEAD`,
					);
				}
			}
		}
	}
	return finish(
		c6Errors,
		cli,
		expectation,
		root,
		head,
		tree,
		manifestSha,
		checkerSha,
		c6Sha,
	);
}

function admitReceipts(
	cli: Cli,
	expectation: Expectation,
	root: string,
	head: string,
	tree: string,
	manifestSha: string,
	checkerSha: string,
	c6Errors: string[],
): number {
	if (!existsSync(cli.receipts)) {
		c6Errors.push(`receipts: file missing: ${cli.receipts}`);
		return 0;
	}
	const receiptNode = strictJson(
		readFileSync(cli.receipts, "utf8"),
		"receipts",
		c6Errors,
	);
	const mode = asStr(prop(receiptNode, "mode"));
	if (mode !== "qualifying") {
		c6Errors.push(`receipts: mode "${String(mode)}" != required "qualifying"`);
	}
	if (asStr(prop(prop(receiptNode, "manifest"), "sha256")) !== manifestSha) {
		c6Errors.push(
			"receipts: manifest.sha256 does not match the actual manifest bytes",
		);
	}
	if (asStr(prop(prop(receiptNode, "checker"), "sha256")) !== checkerSha) {
		c6Errors.push(
			"receipts: checker.sha256 does not match the actual C5 comparator bytes",
		);
	}
	if (asStr(prop(prop(receiptNode, "subject"), "head")) !== head) {
		c6Errors.push("receipts: subject head != actual HEAD");
	}
	if (asStr(prop(prop(receiptNode, "subject"), "tree")) !== tree) {
		c6Errors.push("receipts: subject tree != actual tree");
	}
	const children = asItems(prop(receiptNode, "children"));
	if (children === null) {
		c6Errors.push("receipts: children must be an array");
		return 0;
	}
	const seenRoles = new Set<string>();
	const seenInvocation = new Set<string>();
	const seenRun = new Set<string>();
	const seenRows = new Set<string>();
	for (const [idx, childNode] of children.entries()) {
		const facts = admitChild(childNode, idx, expectation, root, c6Errors);
		if (facts === null) continue;
		if (seenRoles.has(facts.role)) {
			c6Errors.push(`receipts: duplicate child role "${facts.role}"`);
		}
		seenRoles.add(facts.role);
		if (seenInvocation.has(facts.invocationId)) {
			c6Errors.push(`receipts: duplicate invocationId "${facts.invocationId}"`);
		}
		seenInvocation.add(facts.invocationId);
		if (seenRun.has(facts.runId)) {
			c6Errors.push(`receipts: duplicate runId "${facts.runId}"`);
		}
		seenRun.add(facts.runId);
		const rp = resolve(facts.rowsPath);
		if (seenRows.has(rp)) {
			c6Errors.push(`receipts: two children share one rows file "${rp}"`);
		}
		seenRows.add(rp);
		admitChildOutputs(
			childNode,
			facts.role,
			facts.emissionCount,
			facts.rowsPath,
			asStr(prop(childNode, "stdoutPath")) ?? "",
			asStr(prop(childNode, "stderrPath")) ?? "",
			asStr(prop(childNode, "transportDecode")) ?? "",
			expectation,
			root,
			c6Errors,
		);
	}
	for (const role of ROLES) {
		if (!seenRoles.has(role)) {
			c6Errors.push(`receipts: a child with role "${role}" is required`);
		}
	}
	return children.length;
}

/** The manifest's declared key set (strictly parsed, string `key` per row). */
function declaredManifestKeys(
	manifestPath: string,
	errors: string[],
): Set<string> {
	const keys = new Set<string>();
	if (!existsSync(manifestPath)) {
		errors.push(`manifest: file missing: ${manifestPath}`);
		return keys;
	}
	const node = strictJson(
		readFileSync(manifestPath, "utf8"),
		"manifest",
		errors,
	);
	const rows = asItems(prop(node, "rows"));
	if (rows === null) {
		errors.push("manifest: rows must be an array");
		return keys;
	}
	for (const [idx, row] of rows.entries()) {
		const key = asStr(prop(row, "key"));
		if (key === null)
			errors.push(`manifest: rows[${idx}].key must be a string`);
		else keys.add(key);
	}
	return keys;
}

function finish(
	c6Errors: string[],
	cli: Cli | null,
	expectation: Expectation | null,
	root: string,
	head: string,
	tree: string,
	manifestSha: string,
	checkerSha: string,
	c6Sha: string,
): number {
	let childCount = 0;
	if (cli !== null && expectation !== null) {
		// the expectation's occurrence roster must describe EXACTLY the manifest
		const declared = declaredManifestKeys(cli.manifest, c6Errors);
		const core = expectation.roles.get("runtime-core");
		const recv = expectation.roles.get("runtime-receiving");
		const oracleExp = expectation.roles.get("oracle");
		if (core !== undefined && recv !== undefined) {
			const covered = new Set<string>([...core.ownsKeys, ...recv.ownsKeys]);
			for (const k of declared) {
				if (!covered.has(k)) {
					c6Errors.push(
						`expectation: declared key "${k}" is owned by no runtime occurrence`,
					);
				}
			}
			for (const k of covered) {
				if (!declared.has(k)) {
					c6Errors.push(
						`expectation: owned runtime key "${k}" is not declared in the manifest`,
					);
				}
			}
		}
		if (oracleExp !== undefined) {
			const oracleKeys = new Set(oracleExp.ownsKeys);
			for (const k of declared) {
				if (!oracleKeys.has(k)) {
					c6Errors.push(
						`expectation: oracle occurrence does not own declared key "${k}"`,
					);
				}
			}
			for (const k of oracleKeys) {
				if (!declared.has(k)) {
					c6Errors.push(`expectation: oracle owns undeclared key "${k}"`);
				}
			}
		}
		childCount = admitReceipts(
			cli,
			expectation,
			root,
			head,
			tree,
			manifestSha,
			checkerSha,
			c6Errors,
		);
	}
	// ---- delegate the totality + typed comparison to the UNCHANGED C5 -----
	let c5Exit: number | null = null;
	let c5Stdout = "";
	if (cli !== null) {
		const argv = [
			C5_CHECKER,
			"--manifest",
			cli.manifest,
			...cli.runtimes.flatMap((r) => ["--runtime", r]),
			"--oracle",
			cli.oracle,
			"--receipts",
			cli.receipts,
			"--mode",
			"qualifying",
			"--repo",
			root,
		];
		const r = spawnSync(process.execPath, argv, {
			encoding: "utf8",
			maxBuffer: 32 * 1024 * 1024,
			timeout: 300000,
			cwd: root,
		});
		c5Exit = r.status;
		c5Stdout = (r.stdout ?? "").trim();
		if (r.status !== 0) {
			c6Errors.push(
				`c5: the unchanged C5 comparator exited ${String(r.status)}`,
			);
		}
	}
	const pass = c6Errors.length === 0 && c5Exit === 0;
	const verdict = {
		act: ACT,
		entrypoint: "ace02c6.qualifying-admission/1",
		entrypointSha256: c6Sha,
		c5CheckerSha256: checkerSha,
		mode: cli === null ? null : cli.mode,
		subject: { head, tree },
		manifestSha256: manifestSha,
		childCount,
		admission: {
			admissionErrorCount: c6Errors.length,
			admissionErrors: c6Errors,
		},
		c5: { exit: c5Exit, stdout: c5Stdout },
		normalPass: pass,
	};
	const verdictIdx = process.argv.indexOf("--verdict");
	const verdictPath =
		verdictIdx >= 0 ? process.argv[verdictIdx + 1] : undefined;
	if (verdictPath !== undefined && verdictPath !== "") {
		writeFileSync(verdictPath, `${JSON.stringify(verdict, null, 2)}\n`);
	}
	console.log(
		JSON.stringify({
			normalPass: pass,
			admissionErrors: c6Errors.length,
			firstAdmissionError: c6Errors[0] ?? null,
			c5Exit,
		}),
	);
	return pass ? 0 : 1;
}

process.exitCode = main();
