// ACT-CLINEMM-HAA-04-02-C2 — executable cross-check: the Dafny ORIGIN-AWARE late
// byte-budget decision vs the REAL production MessageBuilder AND the REAL
// installed selected-path admission authority (SessionRuntime
// createRuntimeHooks().beforeModel consumed by AgentRuntime with a non-network
// synthetic provider spy).
//
// Verification-only tooling. Translates the Dafny harness with verification
// ENABLED, executes the emitted JavaScript under bun, and compares each
// Dafny-produced outcome (stage-1 PS, composed QS, late decision + exact
// omitted original units) against the REAL `MessageBuilder.buildForApi` on a
// single-record grid (query="" + empty tool input so the effective late byte
// target equals the configured budget T). Evidence class: SYNTHETIC_REAL.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0402c2.late-cross-check.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-HAA-04-02-C2
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MessageBuilder } from "../../../sdk/packages/core/src/session/services/message-builder";
import { SessionRuntime } from "../../../sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator";
import { AgentRuntime } from "../../../sdk/packages/agents/src/index";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const MODEL = join(HERE, "haa0402c2.composed-omission-conservation.dfy");
const HARNESS = join(HERE, "haa0402c2.late-harness.dfy");
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules");
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun");
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";

function arg(name: string): string | null {
	const i = process.argv.indexOf(name);
	return i >= 0 && i + 1 < process.argv.length ? (process.argv[i + 1] as string) : null;
}
const OUT_DIR = arg("--out-dir");

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex");
}
function run(cmd: string[], cwd: string) {
	const proc = spawnSync(cmd[0] as string, cmd.slice(1), { cwd, encoding: "utf8", timeout: 900_000 });
	return { status: proc.status, out: `${proc.stdout ?? ""}${proc.stderr ?? ""}` };
}
const failures: string[] = [];
function check(ok: boolean, message: string) {
	if (!ok) failures.push(message);
}

// --------------------------------------------------------------------------
// REAL selected-path dispatch probe.
// --------------------------------------------------------------------------
const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS";
const MAX_TOTAL_BYTES_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOTAL_TEXT_BYTES";

class DispatchSpyModel {
	public readonly requests: unknown[] = [];
	async stream(request: unknown) {
		this.requests.push(request);
		return (async function* () {
			yield { type: "text-delta", text: "ok" };
			yield { type: "finish", reason: "stop" };
		})();
	}
}
function agentConversation(output: unknown): unknown[] {
	return [
		{
			id: "msg_assistant",
			role: "assistant",
			createdAt: 1,
			content: [{ type: "tool-call", toolCallId: "tool_1", toolName: "run_commands", input: {} }],
		},
		{
			id: "msg_tool",
			role: "tool",
			createdAt: 2,
			content: [
				{ type: "tool-result", toolCallId: "tool_1", toolName: "run_commands", output, isError: false },
			],
		},
	];
}
async function observeSelectedDispatch(cap: number, T: number, output: unknown) {
	const origCap = process.env[MAX_TOOL_RESULT_ENV];
	const origBytes = process.env[MAX_TOTAL_BYTES_ENV];
	process.env[MAX_TOOL_RESULT_ENV] = String(cap);
	process.env[MAX_TOTAL_BYTES_ENV] = String(T);
	try {
		const session = new SessionRuntime({
			providerId: "anthropic",
			modelId: "claude-3-5-sonnet",
			apiKey: "test-key",
			systemPrompt: "You are a helpful assistant.",
			tools: [],
			hooks: { beforeModel: async () => ({ messages: agentConversation(output) }) },
		} as never);
		await (session as unknown as { ensureExtensionsInitialized(): Promise<void> }).ensureExtensionsInitialized();
		const installed = (session as unknown as { createRuntimeHooks(): { beforeModel: unknown } }).createRuntimeHooks();
		const model = new DispatchSpyModel();
		const runtime = new AgentRuntime({
			model,
			prepareTurn: async () => ({}),
			hooks: { beforeModel: installed.beforeModel },
		} as never);
		const result = await runtime.run("hello");
		return { status: result.status, dispatchCount: model.requests.length };
	} finally {
		if (origCap === undefined) delete process.env[MAX_TOOL_RESULT_ENV];
		else process.env[MAX_TOOL_RESULT_ENV] = origCap;
		if (origBytes === undefined) delete process.env[MAX_TOTAL_BYTES_ENV];
		else process.env[MAX_TOTAL_BYTES_ENV] = origBytes;
	}
}

// --------------------------------------------------------------------------
// Executable Dafny oracle (verification ENABLED translation + JS execution).
// --------------------------------------------------------------------------
const modelSource = readFileSync(MODEL, "utf8");
const harnessSource = readFileSync(HARNESS, "utf8");
const dafnyVersion = run([DAFNY, "--version"], HERE).out.trim();

for (const [name, source] of [
	["model", modelSource],
	["harness", harnessSource],
] as const) {
	const stripped = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
	for (const [pattern, label] of [
		[/\bassume\b/, "assume"],
		[/\{:axiom\}/, "axiom"],
		[/\{:verify\s+false\}/, "verify false"],
		[/\bexpect\b/, "expect"],
		[/\{:extern\}/, "extern"],
	] as const) {
		check(!pattern.test(stripped), `NO_BYPASS: ${name} contains ${label}`);
	}
}

const oracleDir = mkdtempSync(join(tmpdir(), "haa0402c2-oracle-"));
let oracleRows: string[] = [];
let oracleLog = "";
try {
	symlinkSync(NODE_MODULES, join(oracleDir, "node_modules"), "dir");
	const translate = run(
		[DAFNY, "translate", "js", "--include-runtime", HARNESS, "-o", join(oracleDir, "harness")],
		HERE,
	);
	oracleLog += `TRANSLATE_EXIT=${translate.status}\n${translate.out}\n`;
	const built = join(oracleDir, "harness.js");
	check(existsSync(built), "ORACLE: Dafny JS artifact missing");
	check(translate.status === 0, `ORACLE: translate exited ${translate.status}`);
	if (existsSync(built)) {
		oracleLog += `ARTIFACT_SHA256=${sha256(readFileSync(built))}\n`;
		const executed = run([BUN, built], oracleDir);
		oracleLog += `RUN_EXIT=${executed.status}\n`;
		oracleRows = executed.out
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.startsWith("CASE|"));
		check(executed.status === 0, `ORACLE: run exited ${executed.status}`);
	}
} finally {
	rmSync(oracleDir, { recursive: true, force: true });
}

// --------------------------------------------------------------------------
// TS case grid — MUST mirror haa0402c2.late-harness.dfy exactly.
// --------------------------------------------------------------------------
const BUDGET_MARKER = /\.\.\.\[truncated (\d+) chars to fit provider request budget\]\.\.\./;
function budgetMarker(omitted: number): string {
	return `\n\n...[truncated ${omitted} chars to fit provider request budget]...\n\n`;
}
const EMOJI_PAIR = String.fromCharCode(0xd83d, 0xde00);
interface LateCase {
	readonly id: string;
	readonly cap: number;
	readonly T: number;
	readonly result: string;
	readonly error?: string;
	readonly success: boolean;
}
const CASES: readonly LateCase[] = [
	{ id: "feasible_300", cap: 8000, T: 300, result: "z".repeat(1000), success: true },
	{ id: "feasible_200", cap: 8000, T: 200, result: "z".repeat(1000), success: true },
	{ id: "floor_63", cap: 8000, T: 63, result: "z".repeat(1000), success: true },
	{ id: "floor_62", cap: 8000, T: 62, result: "z".repeat(1000), success: true },
	{ id: "tiny_100", cap: 8000, T: 100, result: "z".repeat(1000), success: true },
	{ id: "tiny_30", cap: 8000, T: 30, result: "z".repeat(1000), success: true },
	{ id: "tiny_10", cap: 8000, T: 10, result: "z".repeat(1000), success: true },
	{ id: "under_6000000", cap: 8000, T: 6000000, result: "z".repeat(1000), success: true },
	{ id: "successive_500", cap: 8000, T: 500, result: "A".repeat(10000), success: true },
	{ id: "emoji_300", cap: 8000, T: 300, result: EMOJI_PAIR.repeat(500), success: true },
	{ id: "emoji_63", cap: 8000, T: 63, result: EMOJI_PAIR.repeat(500), success: true },
	{ id: "digit999", cap: 8000, T: 200, result: "A".repeat(999), success: true },
	{ id: "digit1000", cap: 8000, T: 200, result: "A".repeat(1000), success: true },
	{ id: "digit1001", cap: 8000, T: 200, result: "A".repeat(1001), success: true },
	{ id: "literal_marker", cap: 8000, T: 50, result: budgetMarker(5), success: true },
	{ id: "empty_slot", cap: 8000, T: 300, result: "", success: true },
	{ id: "error_slot", cap: 8000, T: 300, result: "", error: "E".repeat(1000), success: false },
	{ id: "cap_refusal", cap: 10, T: 6000000, result: "z".repeat(1000), success: true },
];

interface OracleRec {
	readonly q: string;
	readonly r: string;
	readonly e: string;
	readonly s: string;
	readonly f: string;
	readonly v: string;
}
interface OracleRow {
	readonly cls: string;
	readonly ps: OracleRec | null;
	readonly qs: OracleRec | null;
	readonly dr: string;
	readonly de: string;
}
function readRec(p: string[], i: number): { rec: OracleRec; next: number } {
	// Q|units|R|units|E|units|S|0|1|F|units|V|NONE|units
	const q = p[i + 1] ?? "";
	const r = p[i + 3] ?? "";
	const e = p[i + 5] ?? "";
	const s = p[i + 7] ?? "";
	const f = p[i + 9] ?? "";
	const v = p[i + 11] ?? "";
	return { rec: { q, r, e, s, f, v }, next: i + 12 };
}
function parseRow(row: string): { id: string; cap: number; T: number; o: OracleRow } | null {
	const p = row.split("|");
	if (p[0] !== "CASE") return null;
	const id = p[1] ?? "";
	const cap = Number(p[3] ?? "");
	const T = Number(p[5] ?? "");
	const cls = p[7] ?? "";
	if (cls === "REFUSED") return { id, cap, T, o: { cls, ps: null, qs: null, dr: "REFUSED", de: "REFUSED" } };
	// tokens: ...|CLASS|cls|PS|<rec>|QS|<rec>|DR|dec|DE|dec
	const psIdx = p.indexOf("PS");
	const qsIdx = p.indexOf("QS");
	const drIdx = p.indexOf("DR");
	const deIdx = p.indexOf("DE");
	if (psIdx < 0 || qsIdx < 0 || drIdx < 0 || deIdx < 0) return null;
	const { rec: ps } = readRec(p, psIdx + 1);
	const { rec: qs } = readRec(p, qsIdx + 1);
	const dr = p[drIdx + 1] ?? "";
	const de = p[deIdx + 1] ?? "";
	return { id, cap, T, o: { cls, ps, qs, dr, de } };
}
const oracleById = new Map<string, { cap: number; T: number; o: OracleRow }>();
for (const line of oracleRows) {
	const parsed = parseRow(line);
	if (parsed) oracleById.set(parsed.id, { cap: parsed.cap, T: parsed.T, o: parsed.o });
}

// --------------------------------------------------------------------------
// TS helpers.
// --------------------------------------------------------------------------
type Rec = Record<string, unknown>;
const utf8 = (s: string) => Buffer.byteLength(s, "utf8");
function codeUnits(value: string): string {
	const units: number[] = [];
	for (let i = 0; i < value.length; i++) units.push(value.charCodeAt(i));
	return `[${units.join(",")}]`;
}
function factText(record: Rec): string {
	let out = "";
	for (const key of ["mutation", "observation"] as const) {
		const fact = record[key];
		if (fact && typeof fact === "object") {
			for (const item of Object.values(fact as Record<string, unknown>)) {
				if (typeof item === "string") out += item;
			}
		}
	}
	return out;
}
function recordUnits(record: Rec): OracleRec {
	return {
		q: codeUnits(typeof record.query === "string" ? record.query : ""),
		r: codeUnits(typeof record.result === "string" ? record.result : ""),
		e: codeUnits(typeof record.error === "string" ? record.error : ""),
		s: record.success === true ? "1" : "0",
		f: codeUnits(factText(record)),
		v: typeof record.sourceRevision === "string" ? codeUnits(record.sourceRevision) : "NONE",
	};
}
const sameRec = (a: OracleRec, b: OracleRec) => JSON.stringify(a) === JSON.stringify(b);
function conversation(records: Rec[]) {
	return [
		{
			role: "assistant" as const,
			content: [{ type: "tool_use" as const, id: "tool_1", name: "run_commands", input: {} }],
		},
		{
			role: "user" as const,
			content: [{ type: "tool_result" as const, tool_use_id: "tool_1", name: "run_commands", content: records }],
		},
	];
}
function projectedRecords(messages: unknown[]): Rec[] {
	for (const message of messages as Array<{ content?: unknown }>) {
		if (!Array.isArray(message.content)) continue;
		for (const block of message.content as Array<{ type?: string; content?: unknown }>) {
			if (block.type === "tool_result") return block.content as Rec[];
		}
	}
	throw new Error("missing tool_result block");
}
function build(records: Rec[], cap: number, T: number) {
	const messages = conversation(records.map((r) => ({ ...r })));
	const before = JSON.stringify(messages);
	const builder = new MessageBuilder({ maxToolResultChars: cap, maxTotalTextBytes: T });
	const out = builder.buildForApi(messages as never);
	const refused = builder.getRefusedEligibleToolResults().length > 0;
	const recs = refused ? [] : projectedRecords(out);
	return { refused, records: recs, canonicalUnchanged: JSON.stringify(messages) === before };
}
function hasLoneSurrogate(text: string): boolean {
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		if (c >= 0xd800 && c <= 0xdbff) {
			const n = text.charCodeAt(i + 1);
			if (!(n >= 0xdc00 && n <= 0xdfff)) return true;
			i++;
		} else if (c >= 0xdc00 && c <= 0xdfff) return true;
	}
	return false;
}
/** Independent origin-partition check; returns the omitted original units. */
function assertZone(origin: string, text: string, id: string, slot: string): number | null {
	const m = BUDGET_MARKER.exec(text);
	if (!m) {
		check(false, `MARKER: ${id}.${slot} shaped slot missing budget marker`);
		return null;
	}
	const omitted = Number(m[1]);
	const marker = budgetMarker(omitted);
	const pos = text.indexOf(marker);
	if (pos < 0) {
		check(false, `MARKER: ${id}.${slot} marker text mismatch`);
		return null;
	}
	check(text.indexOf(marker, pos + marker.length) === -1, `MARKER: ${id}.${slot} more than one generated marker`);
	const prefix = text.slice(0, pos);
	const suffix = text.slice(pos + marker.length);
	const retained = prefix.length + suffix.length;
	check(retained + omitted === origin.length, `PARTITION: ${id}.${slot} retained(${retained})+omitted(${omitted}) != origin(${origin.length})`);
	check(prefix === origin.slice(0, prefix.length), `PARTITION: ${id}.${slot} head is not an exact origin slice`);
	check(suffix === (suffix.length === 0 ? "" : origin.slice(origin.length - suffix.length)), `PARTITION: ${id}.${slot} tail is not an exact origin slice`);
	check(text.length === retained + marker.length, `MARKER: ${id}.${slot} marker units counted as retained`);
	check(!hasLoneSurrogate(text), `UTF16: ${id}.${slot} lone surrogate after shaping`);
	return omitted;
}
/** Derive the production late decision from (origin, stage-1, final, target). */
function classifySlot(origin: string, stage1: string, final: string, T: number, id: string, slot: string): string {
	if (final !== stage1) {
		const omitted = assertZone(origin, final, id, slot);
		check(utf8(final) <= T, `BYTE: ${id}.${slot} shaped bytes ${utf8(final)} > target ${T}`);
		check(final.length <= stage1.length, `CAP: ${id}.${slot} grew beyond stage-1`);
		return `TRUNCATED:${omitted}`;
	}
	const fits = origin.length <= stage1.length && utf8(origin) <= T;
	return fits ? "UNCHANGED" : "INFEASIBLE";
}

// --------------------------------------------------------------------------
// Cross-check loop.
// --------------------------------------------------------------------------
const SPY_IDS = new Set([
	"feasible_300",
	"tiny_100",
	"successive_500",
	"error_slot",
	"empty_slot",
	"cap_refusal",
]);
const rows: string[] = [];
for (const c of CASES) {
	const oracle = oracleById.get(c.id);
	check(!!oracle, `ORACLE_ROW: missing ${c.id}`);
	if (!oracle) continue;
	const rec: Rec = { query: "", result: c.result, success: c.success };
	if (c.error !== undefined) rec.error = c.error;
	const records = [rec];
	const stage1 = build(records, c.cap, 6000000);
	const final = build(records, c.cap, c.T);
	const refused = final.refused;
	const inUnits = recordUnits(rec);
	const s1Units = stage1.refused ? null : recordUnits(stage1.records[0] ?? {});
	const finUnits = refused ? null : recordUnits(final.records[0] ?? {});
	const actualClass = refused ? "REFUSED" : s1Units && sameRec(inUnits, s1Units) ? "UNCHANGED" : "PROJECTED";
	check(actualClass === oracle.o.cls, `CLASS: ${c.id} TS=${actualClass} DAFNY=${oracle.o.cls}`);
	check(final.canonicalUnchanged, `CANONICAL: ${c.id} input mutated`);
	let dr = "REFUSED";
	let de = "REFUSED";
	let psMatch = "n/a";
	let qsMatch = "n/a";
	let dispatchCount = -1;
	let terminal = "NOT_PROBED";
	if (!refused) {
		const s1r = stage1.records[0] ?? {};
		const finr = final.records[0] ?? {};
		const s1Res = typeof s1r.result === "string" ? s1r.result : "";
		const finRes = typeof finr.result === "string" ? finr.result : "";
		const s1Err = typeof s1r.error === "string" ? s1r.error : "";
		const finErr = typeof finr.error === "string" ? finr.error : "";
		dr = classifySlot(c.result, s1Res, finRes, c.T, c.id, "result");
		de = classifySlot(c.error ?? "", s1Err, finErr, c.T, c.id, "error");
		const psOk = !!s1Units && !!oracle.o.ps && sameRec(s1Units, oracle.o.ps);
		const qsOk = !!finUnits && !!oracle.o.qs && sameRec(finUnits, oracle.o.qs);
		psMatch = String(psOk);
		qsMatch = String(qsOk);
		check(psOk, `PS: ${c.id} stage-1 differs from Dafny PS`);
		check(qsOk, `QS: ${c.id} final differs from Dafny QS`);
		check(dr === oracle.o.dr, `DECISION.R: ${c.id} TS=${dr} DAFNY=${oracle.o.dr}`);
		check(de === oracle.o.de, `DECISION.E: ${c.id} TS=${de} DAFNY=${oracle.o.de}`);
		if (c.result.length > 0) check(finRes.length > 0, `NONEMPTY: ${c.id} nonempty result became empty`);
		if ((c.error ?? "").length > 0) check(finErr.length > 0, `NONEMPTY: ${c.id} nonempty error became empty`);
		check(
			typeof finr.sourceRevision === "undefined" && (oracle.o.qs?.v ?? "NONE") === "NONE",
			`REVISION: ${c.id} unexpected revision`,
		);
	}
	if (SPY_IDS.has(c.id)) {
		const obs = await observeSelectedDispatch(c.cap, c.T, records);
		dispatchCount = obs.dispatchCount;
		terminal = obs.status;
		if (refused) {
			check(dispatchCount === 0, `DISPATCH: ${c.id} refused content dispatched count=${dispatchCount}`);
			check(terminal !== "completed", `TERMINAL: ${c.id} refused request ended completed`);
		} else {
			check(dispatchCount === 1, `POSITIVE: ${c.id} admitted expected dispatch 1 got ${dispatchCount}`);
		}
	}
	rows.push(
		`CROSSCHECK|${c.id}|TS_CLASS=${actualClass}|DAFNY_CLASS=${oracle.o.cls}|DR=${dr}|DAFNY_DR=${oracle.o.dr}|DE=${de}|DAFNY_DE=${oracle.o.de}|PS_MATCH=${psMatch}|QS_MATCH=${qsMatch}|DISPATCH_COUNT=${dispatchCount}|TERMINAL=${terminal}`,
	);
}

// Revision conservation (non-oracle): infeasible soft target keeps the
// assertion; a feasible late shape drops it; payload stays nonempty.
const revRows: string[] = [];
{
	const retained = build([{ query: "", result: "z".repeat(1000), success: true, sourceRevision: "rev" }], 8000, 62);
	const shaped = build([{ query: "", result: "z".repeat(1000), success: true, sourceRevision: "rev" }], 8000, 300);
	const r1 = retained.records[0] ?? {};
	const r2 = shaped.records[0] ?? {};
	check(r1.sourceRevision === "rev", "REV: infeasible soft target must keep sourceRevision");
	check(r2.sourceRevision === undefined, "REV: feasible late shape must drop sourceRevision");
	check((r1.result as string).length > 0 && (r2.result as string).length > 0, "REV: nonempty preserved");
	revRows.push(`REVISION|retained_T62|sourceRevision=${String(r1.sourceRevision)}|resultLen=${(r1.result as string).length}`);
	revRows.push(`REVISION|shaped_T300|sourceRevision=${String(r2.sourceRevision)}|resultLen=${(r2.result as string).length}`);
}

check(oracleRows.length === CASES.length, `ORACLE_COUNT: rows=${oracleRows.length} cases=${CASES.length}`);

const receipt = {
	act: "ACT-CLINEMM-HAA-04-02-C2",
	model_sha256: sha256(modelSource),
	harness_sha256: sha256(harnessSource),
	dafny_version: dafnyVersion,
	oracle_rows: oracleRows.length,
	ts_cases: CASES.length,
	failures,
	rows,
	revision_rows: revRows,
};
if (OUT_DIR) {
	const outDir = resolve(REPO, OUT_DIR);
	mkdirSync(outDir, { recursive: true });
	writeFileSync(join(outDir, "haa0402c2-cross-check-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`);
	writeFileSync(join(outDir, "haa0402c2-oracle-output.txt"), oracleLog);
	writeFileSync(join(outDir, "haa0402c2-cross-check-rows.txt"), `${[...rows, ...revRows].join("\n")}\n`);
}
for (const row of rows) console.log(row);
for (const row of revRows) console.log(row);
console.log(`HAA0402C2_CROSS_CHECK rows=${rows.length} revRows=${revRows.length} failures=${failures.length} dafny=${dafnyVersion}`);
for (const failure of failures) console.log(`FAIL ${failure}`);
if (failures.length > 0) process.exit(1);



