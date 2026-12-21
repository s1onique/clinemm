// ACT-CLINEMM-HAA-04-02-C1 — executable cross-check: the Dafny COMPOSED
// structured projection model vs the REAL production MessageBuilder AND the
// REAL installed selected-path admission authority (SessionRuntime
// createRuntimeHooks().beforeModel consumed by AgentRuntime with a non-network
// synthetic provider spy).
//
// Verification-only tooling. It translates the Dafny harness with verification
// ENABLED, executes the emitted JavaScript under bun, and compares each
// Dafny-produced outcome (class, counted aggregate, exact per-record UTF-16
// code units incl. query/result/error/success/facts/revision) against the REAL
// `MessageBuilder.buildForApi` output for the same structured records + cap.
// Evidence class: SYNTHETIC_REAL (not LIVE).
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0402c1.structured-cross-check.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-HAA-04-02-C1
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
const HARNESS = join(HERE, "haa0402c1.structured-harness.dfy");
const MODEL = join(HERE, "haa0402c1.composed-structured-projection.dfy");
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules");
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun");
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun");
const DAFNY = process.env.DAFNY_BIN ?? "dafny";

function arg(name: string): string | null {
	const i = process.argv.indexOf(name);
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null;
}
const OUT_DIR = arg("--out-dir");

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex");
}

function run(cmd: string[], cwd: string) {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout: 900_000,
	});
	return {
		status: proc.status,
		out: `${proc.stdout ?? ""}${proc.stderr ?? ""}`,
	};
}

const failures: string[] = [];
function check(ok: boolean, message: string) {
	if (!ok) failures.push(message);
}

// --------------------------------------------------------------------------
// REAL selected-path dispatch probe (same authority as HAA-04-01-C1).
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
			content: [
				{
					type: "tool-call",
					toolCallId: "tool_1",
					toolName: "run_commands",
					input: {},
				},
			],
		},
		{
			id: "msg_tool",
			role: "tool",
			createdAt: 2,
			content: [
				{
					type: "tool-result",
					toolCallId: "tool_1",
					toolName: "run_commands",
					output,
					isError: false,
				},
			],
		},
	];
}

interface Driven {
	readonly status: string;
	readonly dispatchCount: number;
}

async function observeSelectedDispatch(
	cap: number,
	output: unknown,
): Promise<Driven> {
	const originalCap = process.env[MAX_TOOL_RESULT_ENV];
	const originalBytes = process.env[MAX_TOTAL_BYTES_ENV];
	process.env[MAX_TOOL_RESULT_ENV] = String(cap);
	process.env[MAX_TOTAL_BYTES_ENV] = "6000000";
	try {
		const session = new SessionRuntime({
			providerId: "anthropic",
			modelId: "claude-3-5-sonnet",
			apiKey: "test-key",
			systemPrompt: "You are a helpful assistant.",
			tools: [],
			hooks: {
				beforeModel: async () => ({ messages: agentConversation(output) }),
			},
		} as never);
		await (
			session as unknown as { ensureExtensionsInitialized(): Promise<void> }
		).ensureExtensionsInitialized();
		const installed = (
			session as unknown as { createRuntimeHooks(): { beforeModel: unknown } }
		).createRuntimeHooks();
		const model = new DispatchSpyModel();
		const runtime = new AgentRuntime({
			model,
			prepareTurn: async () => ({}),
			hooks: { beforeModel: installed.beforeModel },
		} as never);
		const result = await runtime.run("hello");
		return { status: result.status, dispatchCount: model.requests.length };
	} finally {
		if (originalCap === undefined) delete process.env[MAX_TOOL_RESULT_ENV];
		else process.env[MAX_TOOL_RESULT_ENV] = originalCap;
		if (originalBytes === undefined) delete process.env[MAX_TOTAL_BYTES_ENV];
		else process.env[MAX_TOTAL_BYTES_ENV] = originalBytes;
	}
}

// --------------------------------------------------------------------------
// Executable Dafny oracle (verification ENABLED translation + JS execution).
// --------------------------------------------------------------------------
const modelSource = readFileSync(MODEL, "utf8");
const harnessSource = readFileSync(HARNESS, "utf8");
const dafnyVersion = run([DAFNY, "--version"], HERE).out.trim();

// No-bypass scan over model + harness (comment-stripped).
for (const [name, source] of [
	["model", modelSource],
	["harness", harnessSource],
] as const) {
	const stripped = source
		.replace(/\/\*[\s\S]*?\*\//g, "")
		.replace(/\/\/[^\n]*/g, "");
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

const oracleDir = mkdtempSync(join(tmpdir(), "haa0402c1-oracle-"));
let oracleRows: string[] = [];
let oracleLog = "";
try {
	symlinkSync(NODE_MODULES, join(oracleDir, "node_modules"), "dir");
	const translate = run(
		[
			DAFNY,
			"translate",
			"js",
			"--include-runtime",
			HARNESS,
			"-o",
			join(oracleDir, "harness"),
		],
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

interface OracleRecord {
	readonly q: string;
	readonly r: string;
	readonly e: string;
	readonly s: string;
	readonly f: string;
	readonly v: string;
}
interface OracleRow {
	readonly cls: string;
	readonly count: number;
	readonly records: OracleRecord[];
}

function parseOracleRow(row: string): {
	id: string;
	cap: number;
	row: OracleRow;
} | null {
	// CASE|<id>|CAP|<cap>|CLASS|<cls>|COUNT|<count>|N|<n>
	//   [|Q|<units>|R|<units>|E|<units>|S|<0|1>|F|<units>|V|<NONE|units>]...
	const parts = row.split("|");
	if (parts[0] !== "CASE" || parts.length < 10) return null;
	const id = parts[1] ?? "";
	const cap = Number(parts[3] ?? "");
	const cls = parts[5] ?? "";
	const count = Number(parts[7] ?? "");
	const n = Number(parts[9] ?? "");
	const records: OracleRecord[] = [];
	let i = 10;
	for (let k = 0; k < n; k++) {
		const q = parts[i + 1] ?? "";
		const r = parts[i + 3] ?? "";
		const e = parts[i + 5] ?? "";
		const s = parts[i + 7] ?? "";
		const f = parts[i + 9] ?? "";
		const v = parts[i + 11] ?? "";
		records.push({ q, r, e, s, f, v });
		i += 12;
	}
	return { id, cap, row: { cls, count, records } };
}

const oracleById = new Map<string, { cap: number; row: OracleRow }>();
for (const line of oracleRows) {
	const parsed = parseOracleRow(line);
	if (parsed) oracleById.set(parsed.id, { cap: parsed.cap, row: parsed.row });
}

// --------------------------------------------------------------------------
// TS case grid — MUST mirror haa0402c1.structured-harness.dfy exactly.
// --------------------------------------------------------------------------
type Rec = Record<string, unknown>;
interface StructuredCase {
	readonly id: string;
	readonly cap: number;
	readonly records: Rec[];
}

function cu(unit: number, count: number): string {
	return String.fromCharCode(unit).repeat(count);
}
const EMOJI_PAIR = String.fromCharCode(0xd83d, 0xde00);

const CASES: readonly StructuredCase[] = [
	{
		id: "under_cap",
		cap: 500,
		records: [
			{ query: cu(65, 3), result: cu(66, 20), success: true },
			{ query: cu(65, 3), result: cu(66, 20), error: cu(67, 4), success: false },
		],
	},
	{
		id: "exact_cap",
		cap: 6,
		records: [{ query: cu(65, 1), result: cu(66, 5), success: true }],
	},
	{
		id: "feasible_empty_slots",
		cap: 100,
		records: [
			{ query: cu(65, 3), result: cu(66, 1000), success: true },
			{ query: cu(65, 3), result: "", success: true },
			{ query: cu(65, 5), result: "", success: true },
			{ query: cu(65, 4), result: "", success: true },
		],
	},
	{
		id: "infeasible_protected",
		cap: 500,
		records: [{ query: cu(65, 600), result: cu(66, 1), success: true }],
	},
	{
		id: "infeasible_marker",
		cap: 100,
		records: [
			{ query: cu(65, 1), result: cu(66, 60), success: true },
			{ query: cu(65, 1), result: cu(66, 60), success: true },
			{ query: cu(65, 1), result: cu(66, 60), success: true },
			{ query: cu(65, 1), result: cu(66, 60), success: true },
		],
	},
	{
		id: "mixed_success_failure",
		cap: 500,
		records: [
			{ query: cu(65, 4), result: cu(66, 900), success: true },
			{ query: cu(65, 5), result: "", error: cu(67, 900), success: false },
		],
	},
	{
		id: "revision_unchanged",
		cap: 500,
		records: [
			{
				query: cu(65, 2),
				result: cu(66, 5),
				success: true,
				observation: { observationId: cu(68, 5) },
				sourceRevision: cu(82, 3),
			},
		],
	},
	{
		id: "revision_shaped",
		cap: 60,
		records: [
			{
				query: cu(65, 2),
				result: cu(66, 200),
				success: true,
				observation: { observationId: cu(68, 5) },
				sourceRevision: cu(82, 3),
			},
		],
	},
	{
		id: "utf16_emoji",
		cap: 49,
		records: [
			{ query: cu(65, 1), result: EMOJI_PAIR.repeat(30), success: true },
		],
	},
	{
		id: "marker_digit_boundary",
		cap: 200,
		records: [{ query: cu(65, 1), result: cu(67, 1000), success: true }],
	},
	{
		id: "duplicate_query",
		cap: 100,
		records: [
			{ query: cu(65, 4), result: cu(66, 100), success: true },
			{ query: cu(65, 4), result: cu(66, 100), success: true },
		],
	},
	{
		id: "fact_heavy",
		cap: 40,
		records: [
			{
				query: cu(65, 1),
				result: cu(66, 100),
				success: true,
				observation: { observationId: cu(68, 4) },
			},
		],
	},
	{
		id: "many_supported",
		cap: 100,
		records: [
			{ query: cu(65, 1), result: cu(66, 40), success: true },
			{ query: cu(65, 1), result: cu(66, 40), success: true },
			{ query: cu(65, 1), result: cu(66, 40), success: true },
		],
	},
];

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

function recordUnits(record: Rec): OracleRecord {
	return {
		q: codeUnits(typeof record.query === "string" ? record.query : ""),
		r: codeUnits(typeof record.result === "string" ? record.result : ""),
		e: codeUnits(typeof record.error === "string" ? record.error : ""),
		s: record.success === true ? "1" : "0",
		f: codeUnits(factText(record)),
		v:
			typeof record.sourceRevision === "string"
				? codeUnits(record.sourceRevision)
				: "NONE",
	};
}

function totalCount(records: readonly Rec[]): number {
	let total = 0;
	for (const record of records) {
		for (const key of ["query", "result", "error", "sourceRevision"] as const) {
			const value = record[key];
			if (typeof value === "string") total += value.length;
		}
		total += factText(record).length;
	}
	return total;
}

function conversation(records: Rec[]) {
	return [
		{
			role: "assistant" as const,
			content: [
				{ type: "tool_use" as const, id: "tool_1", name: "run_commands", input: {} },
			],
		},
		{
			role: "user" as const,
			content: [
				{
					type: "tool_result" as const,
					tool_use_id: "tool_1",
					name: "run_commands",
					content: records,
				},
			],
		},
	];
}

function projectedRecords(messages: unknown[]): Rec[] {
	for (const message of messages as Array<{ content?: unknown }>) {
		if (!Array.isArray(message.content)) continue;
		for (const block of message.content as Array<{
			type?: string;
			content?: unknown;
		}>) {
			if (block.type === "tool_result") return block.content as Rec[];
		}
	}
	throw new Error("missing tool_result block");
}

const sameRecords = (a: readonly OracleRecord[], b: readonly OracleRecord[]) =>
	JSON.stringify(a) === JSON.stringify(b);

const rows: string[] = [];
for (const tsCase of CASES) {
	const oracle = oracleById.get(tsCase.id);
	check(!!oracle, `ORACLE_ROW: missing row for ${tsCase.id}`);
	if (!oracle) continue;
	const messages = conversation(tsCase.records.map((r) => ({ ...r })));
	const canonicalBefore = JSON.stringify(messages);
	const builder = new MessageBuilder({
		maxToolResultChars: tsCase.cap,
		maxTotalTextBytes: 6_000_000,
	});
	const out = builder.buildForApi(messages as never);
	const refused = builder.getRefusedEligibleToolResults().length > 0;
	const outRecords = refused ? [] : projectedRecords(out);
	const outUnits = outRecords.map(recordUnits);
	const inUnits = tsCase.records.map(recordUnits);
	const actualClass = refused
		? "REFUSED"
		: sameRecords(inUnits, outUnits)
			? "UNCHANGED"
			: "PROJECTED";
	const actualCount = refused ? -1 : totalCount(outRecords);
	check(
		actualClass === oracle.row.cls,
		`CLASS: ${tsCase.id} TS=${actualClass} DAFNY=${oracle.row.cls}`,
	);
	check(
		actualCount === oracle.row.count,
		`COUNT: ${tsCase.id} TS=${actualCount} DAFNY=${oracle.row.count}`,
	);
	if (!refused) {
		check(
			sameRecords(outUnits, oracle.row.records),
			`RECORDS: ${tsCase.id} TS output differs from Dafny reference`,
		);
		check(
			outUnits.length === oracle.row.records.length,
			`CARDINALITY: ${tsCase.id} TS=${outUnits.length} DAFNY=${oracle.row.records.length}`,
		);
		check(
			totalCount(outRecords) <= tsCase.cap,
			`BOUND: ${tsCase.id} counted=${totalCount(outRecords)} cap=${tsCase.cap}`,
		);
	}
	check(
		JSON.stringify(messages) === canonicalBefore,
		`CANONICAL: ${tsCase.id} input mutated`,
	);
	let dispatchCount = -1;
	let terminal = "NOT_PROBED";
	const isPositiveControl =
		tsCase.id === "feasible_empty_slots" || tsCase.id === "under_cap";
	if (refused || isPositiveControl) {
		const observed = await observeSelectedDispatch(tsCase.cap, tsCase.records);
		dispatchCount = observed.dispatchCount;
		terminal = observed.status;
		if (refused) {
			check(
				dispatchCount === 0,
				`DISPATCH: ${tsCase.id} refused content dispatched count=${dispatchCount}`,
			);
			check(
				terminal !== "completed",
				`TERMINAL: ${tsCase.id} refused request ended completed`,
			);
		} else {
			check(
				dispatchCount === 1,
				`POSITIVE_CONTROL: ${tsCase.id} admitted expected dispatch 1 got ${dispatchCount}`,
			);
		}
	}
	rows.push(
		`CROSSCHECK|${tsCase.id}|TS_CLASS=${actualClass}|DAFNY_CLASS=${oracle.row.cls}|TS_COUNT=${actualCount}|DAFNY_COUNT=${oracle.row.count}|RECORDS_MATCH=${refused ? "n/a" : sameRecords(outUnits, oracle.row.records)}|TS_ADMIT=${!refused}|DAFNY_ADMIT=${oracle.row.cls !== "REFUSED"}|DISPATCH_COUNT=${dispatchCount}|TERMINAL=${terminal}`,
	);
}

check(
	oracleRows.length === CASES.length,
	`ORACLE_COUNT: rows=${oracleRows.length} cases=${CASES.length}`,
);

const receipt = {
	act: "ACT-CLINEMM-HAA-04-02-C1",
	model_sha256: sha256(modelSource),
	harness_sha256: sha256(harnessSource),
	dafny_version: dafnyVersion,
	oracle_rows: oracleRows.length,
	ts_cases: CASES.length,
	failures,
	rows,
};
if (OUT_DIR) {
	const outDir = resolve(REPO, OUT_DIR);
	mkdirSync(outDir, { recursive: true });
	writeFileSync(
		join(outDir, "haa0402c1-cross-check-receipt.json"),
		`${JSON.stringify(receipt, null, 2)}\n`,
	);
	writeFileSync(join(outDir, "haa0402c1-oracle-output.txt"), oracleLog);
	writeFileSync(
		join(outDir, "haa0402c1-cross-check-rows.txt"),
		`${rows.join("\n")}\n`,
	);
}
for (const row of rows) console.log(row);
console.log(
	`HAA0402C1_CROSS_CHECK rows=${rows.length} failures=${failures.length} dafny=${dafnyVersion}`,
);
for (const failure of failures) console.log(`FAIL ${failure}`);
if (failures.length > 0) process.exit(1);
