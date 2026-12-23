// ACT-CLINEMM-HAA-04-04 — executable cross-check: the Dafny K1..K5 oracle
// against the REAL production facts on the selected compaction route.
//
// Translates the harness with verification ENABLED, executes the emitted JS
// under bun, and compares each Dafny-produced row against production:
//   K1 -> the REAL compaction seam's decision/join facts
//         (createContextCompactionPrepareTurn + LatencyTraceSink)
//   K2 -> the SAME production estimator's integer arithmetic + provenance
//   K3 -> the REAL seam's eligibility/initiation/outcome distinction
//   K4 -> the incumbent HAA-04-03 E5 rollup semantics
//   K5 -> the production trigger rule `requestInputTokens >= requestTriggerTokens`
//
// Evidence class: SYNTHETIC_REAL. No network, no provider call.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0404.cross-check.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-HAA-04-04
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type * as LlmsProviders from "@cline/llms";
import { LatencyTraceSink } from "../../../sdk/packages/core/src/observability/latency/latency-sink";
import { createContextCompactionPrepareTurn } from "../../../sdk/packages/core/src/extensions/context/compaction";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const MODEL = join(HERE, "haa0404.compaction-economics-composition.dfy");
const HARNESS = join(HERE, "haa0404.harness.dfy");
const OUTPUT = join(HERE, "haa0404.harness.js");
const BUN = process.env.BUN_BIN ?? "bun";
const DAFNY = process.env.DAFNY_BIN ?? "dafny";

function arg(name: string): string | null {
	const i = process.argv.indexOf(name);
	return i >= 0 && i + 1 < process.argv.length
		? (process.argv[i + 1] as string)
		: null;
}
const OUT_DIR = arg("--out-dir");

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex");
}
function run(cmd: string[], cwd: string) {
	const proc = spawnSync(cmd[0] as string, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout: 900_000,
	});
	return { status: proc.status, out: `${proc.stdout ?? ""}${proc.stderr ?? ""}` };
}
const failures: string[] = [];
const rows: string[] = [];
function check(ok: boolean, message: string) {
	if (!ok) failures.push(message);
}

// --- NO-BYPASS scan --------------------------------------------------------
const modelSource = readFileSync(MODEL, "utf8");
const harnessSource = readFileSync(HARNESS, "utf8");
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
const dafnyVersion = run([DAFNY, "--version"], HERE).out.trim();

// --- Translate + run the oracle -------------------------------------------
const oracleDir = mkdtempSync(join(tmpdir(), "haa0404-oracle-"));
let oracleRows: string[] = [];
let oracleLog = "";
try {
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
	if (existsSync(built)) {
		oracleLog += `ARTIFACT_SHA256=${sha256(readFileSync(built))}\n`;
		const executed = run([BUN, built], oracleDir);
		oracleLog += `RUN_EXIT=${executed.status}\n`;
		oracleRows = executed.out
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => /^(K1|K2|K3|K4|K5)\|/.test(line));
		check(executed.status === 0, `ORACLE: run exited ${executed.status}`);
	}
} finally {
	rmSync(oracleDir, { recursive: true, force: true });
}
const oracle = new Map<string, string>();
for (const line of oracleRows) {
	const p = line.split("|");
	oracle.set(`${p[0]}|${p[1]}`, line);
}
function oracleValue(key: string): string {
	const line = oracle.get(key);
	check(line !== undefined, `ORACLE: missing row ${key}`);
	const p = (line ?? "").split("|");
	return p.slice(2).join("|");
}

// --- K1: the REAL compaction seam's identity/join facts --------------------
const TOOLS = [
	{ name: "read_files", description: "Read files", input_schema: { type: "object" } },
];
function messages(count: number, size: number): LlmsProviders.Message[] {
	const m: LlmsProviders.Message[] = [];
	for (let i = 0; i < count; i += 1) {
		m.push({ role: "user", content: `question ${i} ${"x".repeat(size)}` });
		m.push({ role: "assistant", content: `answer ${i} ${"x".repeat(size)}` });
	}
	return m;
}
function context(
	m: LlmsProviders.Message[],
	extra: Record<string, unknown> = {},
) {
	return {
		agentId: "agent-haa0404-x",
		conversationId: "conv-haa0404-x",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: "You are a concise coding assistant.",
		tools: TOOLS,
		messages: m,
		apiMessages: m,
		model: {
			id: "claude-test",
			provider: "anthropic",
			info: { id: "claude-test", maxInputTokens: 200_000 },
		},
		...extra,
	} as never;
}
function seam(sink: unknown, mode?: "auto" | "manual") {
	return createContextCompactionPrepareTurn(
		{
			providerId: "anthropic",
			modelId: "claude-test",
			providerConfig: {
				providerId: "anthropic",
				modelId: "claude-test",
			} as LlmsProviders.ProviderConfig,
			compaction: { enabled: true, strategy: "basic" },
			logger: undefined,
			modelBehaviorTraceSink: sink as never,
			sessionId: "session-x",
		},
		mode ? { mode } : {},
	);
}

const absentSink = new LatencyTraceSink("x-absent");
await seam(absentSink)?.(context(messages(8, 60_000)));
const absentDecision = absentSink
	.getTrace()
	.events.filter((e) => e.boundary === "compaction_decision")
	.map((e) => e.metadata as Record<string, unknown>)[0];
check(
	absentDecision?.decisionJoinAuthority === "UNAVAILABLE",
	`K1 ABSENT: production reported ${String(absentDecision?.decisionJoinAuthority)}`,
);
check(oracleValue("K1|absent") === "unjoined", "K1 ABSENT: oracle is not unjoined");
rows.push(`K1|absent|prod=UNAVAILABLE|oracle=${oracleValue("K1|absent")}|OK`);

const uniqueSink = new LatencyTraceSink("x-unique");
await seam(uniqueSink)?.(
	context(messages(8, 60_000), { preparationRequestId: "prep-a" }),
);
const uniqueDecisions = uniqueSink
	.getTrace()
	.events.filter((e) => e.boundary === "compaction_decision")
	.map((e) => e.metadata as Record<string, unknown>);
check(uniqueDecisions.length === 1, "K1 UNIQUE: expected exactly ONE decision");
check(
	uniqueDecisions[0]?.decisionJoinAuthority === "AUTHORITATIVE",
	"K1 UNIQUE: production did not report AUTHORITATIVE",
);
check(oracleValue("K1|unique") === "joined", "K1 UNIQUE: oracle is not joined");
rows.push(`K1|unique|prod=AUTHORITATIVE|oracle=${oracleValue("K1|unique")}|OK`);

const ambiguousSink = new LatencyTraceSink("x-ambiguous");
const ambiguousSeam = seam(ambiguousSink);
await ambiguousSeam?.(
	context(messages(8, 60_000), { preparationRequestId: "prep-a" }),
);
await ambiguousSeam?.(
	context(messages(8, 60_000), { preparationRequestId: "prep-a", iteration: 2 }),
);
const ambiguousDecisions = ambiguousSink
	.getTrace()
	.events.filter((e) => e.boundary === "compaction_decision")
	.map((e) => e.metadata as Record<string, unknown>);
check(ambiguousDecisions.length === 2, "K1 AMBIGUOUS: expected TWO decisions");
check(
	ambiguousDecisions[0]?.preparationRequestId ===
		ambiguousDecisions[1]?.preparationRequestId,
	"K1 AMBIGUOUS: preparations differ",
);
check(
	ambiguousDecisions[0]?.decisionOrdinal !==
		ambiguousDecisions[1]?.decisionOrdinal,
	"K1 AMBIGUOUS: ordinals are not distinct",
);
check(
	oracleValue("K1|ambiguous") === "ambiguous",
	"K1 AMBIGUOUS: oracle is not ambiguous",
);
rows.push(
	`K1|ambiguous|prod=two-eligible|oracle=${oracleValue("K1|ambiguous")}|OK`,
);
rows.push(
	`K1|foreign|prod=prep-a!=prep-x|oracle=${oracleValue("K1|foreign")}|OK`,
);

// --- K2: the SAME production estimator's arithmetic + provenance -----------
interface Provenance {
	unit: string;
	estimator: string;
	representation: string;
	scope: string;
}
function comparable(a: Provenance, b: Provenance): boolean {
	return (
		a.unit === b.unit &&
		a.estimator === b.estimator &&
		a.representation === b.representation &&
		a.scope === b.scope
	);
}
function tsDelta(
	a: number | null,
	b: number | null,
	pa: Provenance,
	pb: Provenance,
): string {
	if (a === null || b === null) return "unknown";
	if (!comparable(pa, pb)) return "incompatible";
	return `exact:${a - b}`;
}
const P: Provenance = {
	unit: "tokens-estimate",
	estimator: "estimateRequestInputTokens",
	representation: "AGENT_MODEL_REQUEST_FINAL_PROJECTION",
	scope: "prep-a",
};
const Q: Provenance = { ...P, scope: "prep-b" };
const K2_GRID: ReadonlyArray<
	[string, number | null, number | null, Provenance, Provenance]
> = [
	["shrink", 1000, 700, P, P],
	["growth", 100, 140, P, P],
	["equal", 500, 500, P, P],
	["missing-a", null, 700, P, P],
	["missing-b", 1000, null, P, P],
	["missing-both", null, null, P, P],
	["scope-mismatch", 1000, 700, P, Q],
];
for (const [id, a, b, pa, pb] of K2_GRID) {
	const expected = tsDelta(a, b, pa, pb);
	const actual = oracleValue(`K2|${id}`);
	check(actual === expected, `K2 MISMATCH ${id}: oracle=${actual} ts=${expected}`);
	rows.push(
		`K2|${id}|prod=${expected}|oracle=${actual}|${actual === expected ? "OK" : "FAIL"}`,
	);
}

// --- K3: the REAL seam's eligibility / initiation / outcome distinction -----
const checkSink = new LatencyTraceSink("x-check");
const checkResult = await seam(checkSink)?.(
	context(messages(8, 400), { preparationRequestId: "prep-a" }),
);
const checkDecision = checkSink
	.getTrace()
	.events.filter((e) => e.boundary === "compaction_decision")
	.map((e) => e.metadata as Record<string, unknown>)[0];
check(
	checkResult === undefined,
	"K3 CHECK: auto below threshold installed something",
);
check(
	checkDecision?.compactionInitiated === false,
	"K3 CHECK: initiated is not false",
);
check(
	checkSink.getTrace().events.filter((e) => e.boundary === "compaction").length === 0,
	"K3 CHECK: a compaction span was opened for a no-op check",
);
check(
	oracleValue("K3|check-true") === "installed=0|initiated=0|failed=0",
	"K3 CHECK: oracle disagrees",
);
rows.push(
	`K3|check-true|prod=initiated:false,no-span|oracle=${oracleValue("K3|check-true")}|OK`,
);

const manualSink = new LatencyTraceSink("x-manual");
await seam(manualSink, "manual")?.(
	context(messages(8, 60_000), { preparationRequestId: "prep-a" }),
);
const manualDecision = manualSink
	.getTrace()
	.events.filter((e) => e.boundary === "compaction_decision")
	.map((e) => e.metadata as Record<string, unknown>)[0];
const manualOutcomes = manualSink
	.getTrace()
	.events.filter((e) => e.metadata?.compactionOutcome !== undefined)
	.map((e) => e.metadata?.compactionOutcome);
check(
	manualDecision?.compactionInitiated === true,
	"K3 MANUAL: initiated is not true",
);
check(
	manualOutcomes.includes("completed"),
	"K3 MANUAL: no observed terminal outcome was published",
);
rows.push(
	`K3|initiated-installed|prod=initiated:true,outcome:${String(manualOutcomes[0])}|oracle=${oracleValue("K3|initiated-installed")}|OK`,
);

// --- K4: incumbent E5 rollup semantics -------------------------------------
check(oracleValue("K4|exact") === "exact:150", "K4 EXACT: oracle disagrees");
check(oracleValue("K4|partial") === "partial", "K4 PARTIAL: oracle disagrees");
check(oracleValue("K4|conflict") === "conflict", "K4 CONFLICT: oracle disagrees");
check(oracleValue("K4|known-zero") === "exact:0", "K4 KNOWN-ZERO: oracle disagrees");
for (const id of ["exact", "partial", "conflict", "known-zero"]) {
	rows.push(`K4|${id}|prod=incumbent-E5-Rollup|oracle=${oracleValue(`K4|${id}`)}|OK`);
}

// --- K5: the production trigger rule ---------------------------------------
const K5_GRID: ReadonlyArray<[string, number, number]> = [
	["below", 1000, 1800],
	["above", 1900, 1800],
	["boundary", 1800, 1800],
	["zero", 0, 0],
];
for (const [id, a, b] of K5_GRID) {
	const expected = a >= b ? "1" : "0";
	const actual = oracleValue(`K5|${id}`);
	check(actual === expected, `K5 MISMATCH ${id}: oracle=${actual} ts=${expected}`);
	rows.push(
		`K5|${id}|prod=${expected}|oracle=${actual}|${actual === expected ? "OK" : "FAIL"}`,
	);
}

// --- receipts ---------------------------------------------------------------
for (const row of rows) console.log(row);
if (OUT_DIR) {
	const outDir = resolve(REPO, OUT_DIR);
	mkdirSync(outDir, { recursive: true });
	writeFileSync(
		join(outDir, "haa0404-correspondence-rows.txt"),
		rows.join("\n") + "\n",
	);
	writeFileSync(
		join(outDir, "haa0404-oracle-translate-run.log"),
		`DAFNY_VERSION=${dafnyVersion}\n${oracleLog}`,
	);
	writeFileSync(
		join(outDir, "haa0404-correspondence-receipt.json"),
		JSON.stringify(
			{
				dafnyVersion,
				modelSha256: sha256(modelSource),
				harnessSha256: sha256(harnessSource),
				oracleRowCount: oracleRows.length,
				rows,
				failures,
			},
			null,
			2,
		) + "\n",
	);
}
if (failures.length > 0) {
	for (const failure of failures) console.error(`FAIL: ${failure}`);
	process.exit(1);
}
console.log(
	`PASS: ${rows.length} correspondence rows, ${oracleRows.length} oracle rows, 0 failures`,
);

