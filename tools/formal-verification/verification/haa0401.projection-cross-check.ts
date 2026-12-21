// ACT-CLINEMM-HAA-04-01 — executable cross-check: Dafny reference model vs
// the REAL production MessageBuilder projection.
//
// Verification-only tooling. It translates the Dafny harness with verification
// ENABLED, executes the emitted JavaScript under bun, and compares each
// Dafny-produced outcome (class, omitted count, exact UTF-16 code-unit text)
// against the REAL `MessageBuilder.buildForApi` output for the same logical
// eligible content shape and cap.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0401.projection-cross-check.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-HAA-04-01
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
const HARNESS = join(HERE, "haa0401.projection-harness.dfy");
const MODEL = join(HERE, "haa0401.shape-invariant-tool-result-projection.dfy");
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
		timeout: 600_000,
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

// ACT-CLINEMM-HAA-04-01-C1 — REAL selected-path dispatch probe.
// Drives the installed SessionRuntime.beforeModel admission authority through
// AgentRuntime with a non-network synthetic provider spy and reports the ACTUAL
// provider dispatch count and terminal status for the given cap/output. This is
// how a projection-level refusal is observed as real non-admission/dispatch
// rather than inferred from input length.
const MAX_TOOL_RESULT_ENV = "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS";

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
					toolName: "custom_tool",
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
					toolName: "custom_tool",
					output,
					isError: false,
				},
			],
		},
	];
}

async function observeSelectedDispatch(
	cap: number,
	output: unknown,
): Promise<{ status: string; dispatchCount: number }> {
	const originalEnv = process.env[MAX_TOOL_RESULT_ENV];
	process.env[MAX_TOOL_RESULT_ENV] = String(cap);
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
		if (originalEnv === undefined) {
			delete process.env[MAX_TOOL_RESULT_ENV];
		} else {
			process.env[MAX_TOOL_RESULT_ENV] = originalEnv;
		}
	}
}

const modelSource = readFileSync(MODEL, "utf8");
const harnessSource = readFileSync(HARNESS, "utf8");
const dafnyVersion = run([DAFNY, "--version"], HERE).out.trim();

// No-bypass scan over the model + harness (comment-stripped).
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

// Executable Dafny oracle.
const oracleDir = mkdtempSync(join(tmpdir(), "haa0401-oracle-"));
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

// ------------------------------------------------------------------ TS cases
interface TsCase {
	readonly id: string;
	readonly cap: number;
	readonly content: string | string[];
}

function repeatChar(ch: string, count: number): string {
	return ch.repeat(count);
}
function repeatCodeUnit(unit: number, count: number): string {
	return String.fromCharCode(unit).repeat(count);
}
const emojiPair = String.fromCharCode(0xd83d, 0xde00);
function concatAll(parts: readonly string[]): string {
	return parts.join("");
}

const CASES: readonly TsCase[] = [
	{ id: "empty_string", cap: 0, content: "" },
	{ id: "under_string", cap: 5, content: repeatChar("A", 4) },
	{ id: "exact_string", cap: 5, content: repeatChar("A", 5) },
	{ id: "over_single_small", cap: 60, content: repeatChar("B", 70) },
	{
		id: "over_single_split_two",
		cap: 60,
		content: concatAll([repeatChar("A", 35), repeatChar("Z", 35)]),
	},
	{
		id: "over_blocks_two",
		cap: 60,
		content: [repeatChar("A", 35), repeatChar("Z", 35)],
	},
	{
		id: "many_small_blocks",
		cap: 500,
		content: Array.from({ length: 50 }, () => repeatChar("A", 200)),
	},
	{ id: "marker_digit_boundary", cap: 200, content: repeatChar("C", 1000) },
	{
		id: "marker_digit_boundary_large",
		cap: 200,
		content: repeatChar("D", 1500),
	},
	{ id: "utf16_emoji_boundary", cap: 49, content: emojiPair.repeat(30) },
	{
		id: "utf16_non_ascii",
		cap: 100,
		content: repeatCodeUnit(0x00e9, 160),
	},
	{ id: "tiny_cap_refusal", cap: 10, content: repeatChar("A", 100) },
	{
		id: "default_split_large",
		cap: 8000,
		content: [repeatChar("A", 7000), repeatChar("Z", 7000)],
	},
	{
		id: "default_single_large",
		cap: 8000,
		content: concatAll([repeatChar("A", 7000), repeatChar("Z", 7000)]),
	},
	{ id: "configured_smaller_cap", cap: 45, content: repeatChar("E", 100) },
	{
		id: "many_blocks_mixed_sizes",
		cap: 120,
		content: [
			repeatChar("A", 1000),
			repeatChar("B", 1),
			repeatChar("C", 2000),
			repeatChar("D", 1),
		],
	},
	{
		id: "split_equivalence_string",
		cap: 60,
		content: concatAll([repeatChar("A", 35), repeatChar("Z", 35)]),
	},
];

function codeUnits(value: string): string {
	const units: number[] = [];
	for (let i = 0; i < value.length; i++) {
		units.push(value.charCodeAt(i));
	}
	return `[${units.join(",")}]`;
}

interface OracleRow {
	readonly class: string;
	readonly omitted: number;
	readonly text: string;
	readonly admit: boolean;
	readonly dispatch: string;
}
const oracleById = new Map<string, OracleRow>();
for (const row of oracleRows) {
	const parts = row.split("|");
	// CASE|<id>|CAP|<cap>|CLASS|<cls>|OMITTED|<n>|TEXT|<units>|ADMIT|<bool>|DISPATCH|<status>
	oracleById.set(parts[1] ?? "", {
		class: parts[5] ?? "",
		omitted: Number(parts[7] ?? ""),
		text: parts[9] ?? "",
		admit: parts[11] === "true",
		dispatch: parts[13] ?? "",
	});
}

const rows: string[] = [];
for (const tsCase of CASES) {
	const oracle = oracleById.get(tsCase.id);
	check(!!oracle, `ORACLE_ROW: missing row for ${tsCase.id}`);
	if (!oracle) continue;
	const content =
		typeof tsCase.content === "string"
			? tsCase.content
			: tsCase.content.map((text) => ({ type: "text" as const, text }));
	const messages = [
		{
			role: "assistant" as const,
			content: [
				{
					type: "tool_use" as const,
					id: "tool_1",
					name: "custom_tool",
					input: {},
				},
			],
		},
		{
			role: "user" as const,
			content: [
				{
					type: "tool_result" as const,
					tool_use_id: "tool_1",
					name: "custom_tool",
					content,
				},
			],
		},
	];
	const builder = new MessageBuilder({
		maxToolResultChars: tsCase.cap,
	});
	const projected = builder.buildForApi(messages as never);
	// ACT-CLINEMM-HAA-04-01-C1: observe the REAL production refusal outcome
	// recorded by the MessageBuilder (not inferred from input length/cap).
	const runtimeRefused = builder.getRefusedEligibleToolResults().length > 0;
	const block = (
		projected[1]?.content as Array<{
			type?: string;
			content?: unknown;
		}>
	)?.find((entry) => entry.type === "tool_result");
	const blockContent = block?.content as unknown;
	const originalLogical =
		typeof tsCase.content === "string"
			? tsCase.content
			: tsCase.content.join("");
	const outputLogical =
		typeof blockContent === "string"
			? blockContent
			: Array.isArray(blockContent)
				? blockContent
						.filter((entry: { type?: string }) => entry.type === "text")
						.map((entry: { text?: string }) => entry.text ?? "")
						.join("")
				: "";
	const shapePreserved =
		typeof tsCase.content === "string"
			? typeof blockContent === "string"
			: Array.isArray(blockContent) &&
				blockContent.length === tsCase.content.length;

	let actualClass: string;
	let actualOmitted = -1;
	if (runtimeRefused) {
		actualClass = "REFUSED";
	} else if (shapePreserved && outputLogical === originalLogical) {
		actualClass = "UNCHANGED";
	} else {
		actualClass = "TRUNCATED";
		const markerPattern = /\n\n\.\.\.\[truncated (\d+) chars\]\.\.\.\n\n/;
		const match = markerPattern.exec(outputLogical);
		check(!!match, `MARKER: missing exact marker for ${tsCase.id}`);
		if (match) {
			actualOmitted = Number(match[1]);
			const markerLength = match[0].length;
			const retainedSource = outputLogical.length - markerLength;
			check(
				outputLogical.length <= tsCase.cap,
				`BOUND: ${tsCase.id} ${outputLogical.length} > ${tsCase.cap}`,
			);
			check(
				actualOmitted + retainedSource === originalLogical.length,
				`OMISSION: ${tsCase.id} count mismatch`,
			);
			const prefix = outputLogical.slice(0, match.index);
			const suffix = outputLogical.slice(match.index + markerLength);
			check(
				prefix === originalLogical.slice(0, match.index),
				`HEAD: ${tsCase.id} retained head differs`,
			);
			check(
				originalLogical.endsWith(suffix),
				`TAIL: ${tsCase.id} retained tail differs`,
			);
		}
	}
	check(
		actualClass === oracle.class,
		`CLASS: ${tsCase.id} TS=${actualClass} DAFNY=${oracle.class}`,
	);
	check(
		actualOmitted === oracle.omitted,
		`OMITTED: ${tsCase.id} TS=${actualOmitted} DAFNY=${oracle.omitted}`,
	);
	check(
		codeUnits(outputLogical) === oracle.text,
		`TEXT: ${tsCase.id} TS code units differ from Dafny reference`,
	);
	const actualAdmitted = !runtimeRefused;
	check(
		actualAdmitted === oracle.admit,
		`ADMIT: ${tsCase.id} TS=${actualAdmitted} DAFNY=${oracle.admit}`,
	);
	let dispatchCount = -1;
	let terminal = "NOT_PROBED";
	const isPositiveControl = tsCase.id === "under_string";
	if (!oracle.admit || isPositiveControl) {
		const observed = await observeSelectedDispatch(tsCase.cap, content);
		dispatchCount = observed.dispatchCount;
		terminal = observed.status;
		if (!oracle.admit) {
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
		`CROSSCHECK|${tsCase.id}|TS_CLASS=${actualClass}|DAFNY_CLASS=${oracle.class}|TS_OMITTED=${actualOmitted}|DAFNY_OMITTED=${oracle.omitted}|TEXT_MATCH=${codeUnits(outputLogical) === oracle.text}|TS_ADMIT=${actualAdmitted}|DAFNY_ADMIT=${oracle.admit}|DISPATCH_COUNT=${dispatchCount}|TERMINAL=${terminal}`,
	);
}

check(
	oracleRows.length === CASES.length,
	`ORACLE_COUNT: rows=${oracleRows.length} cases=${CASES.length}`,
);

const receipt = {
	act: "ACT-CLINEMM-HAA-04-01",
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
		join(outDir, "haa0401-cross-check-receipt.json"),
		`${JSON.stringify(receipt, null, 2)}\n`,
	);
	writeFileSync(join(outDir, "haa0401-oracle-output.txt"), oracleLog);
	writeFileSync(
		join(outDir, "haa0401-cross-check-rows.txt"),
		`${rows.join("\n")}\n`,
	);
}
for (const row of rows) console.log(row);
console.log(
	`HAA0401_CROSS_CHECK rows=${rows.length} failures=${failures.length} dafny=${dafnyVersion}`,
);
for (const failure of failures) console.log(`FAIL ${failure}`);
if (failures.length > 0) process.exit(1);

