// ACT-CLINEMM-HAA-04-03 — executable cross-check: the Dafny E1-E5 oracle vs the
// REAL production decisions.
//
// Translates the harness with verification ENABLED, executes the emitted JS
// under bun, and compares each Dafny-produced outcome against:
//   E4 -> deriveTokenAccounting        (token-accounting.ts, repaired this ACT)
//   E2 -> computeStageConservation     (context-economics-attribution.ts, new)
//   E3 -> classifyRequestSeries        (context-economics-attribution.ts, new)
//   E5 -> reconcileObservations + computeAttemptPopulation (identity/population)
//
// Evidence class: SYNTHETIC_REAL. No network, no provider call.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/haa0403.cross-check.ts \
//     --out-dir .factory/acts/ACT-CLINEMM-HAA-04-03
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
import { deriveTokenAccounting } from "../../../sdk/packages/core/src/observability/pck-cache-latency/token-accounting";
import {
	classifyRequestSeries,
	computeStageConservation,
	type SurfaceRelation,
} from "../../../sdk/packages/core/src/observability/pck-cache-latency/context-economics-attribution";
import { reconcileObservations } from "../../../sdk/packages/core/src/observability/pck-cache-latency/identity";
import { computeAttemptPopulation } from "../../../sdk/packages/core/src/observability/pck-cache-latency/population";
import type { PhysicalRequestObservation } from "../../../sdk/packages/core/src/observability/pck-cache-latency/types";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const MODEL = join(HERE, "haa0403.context-economics-attribution.dfy");
const HARNESS = join(HERE, "haa0403.harness.dfy");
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
const rows: string[] = [];
function check(ok: boolean, message: string) {
	if (!ok) failures.push(message);
}

// --- NO-BYPASS scan --------------------------------------------------------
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

// --- Translate + run the oracle -------------------------------------------
const oracleDir = mkdtempSync(join(tmpdir(), "haa0403-oracle-"));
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
			.filter((line) => /^(E4|E2E?|E3|E5)\|/.test(line));
		check(executed.status === 0, `ORACLE: run exited ${executed.status}`);
	}
} finally {
	rmSync(oracleDir, { recursive: true, force: true });
}
const oracle = new Map<string, string>();
const oracleList: string[] = [];
function oracleKey(line: string): string {
	const p = line.split("|");
	if (p[0] === "E4") return p.slice(0, 5).join("|");
	if (p[0] === "E2") return p.slice(0, 3).join("|");
	if (p[0] === "E2E") return p.slice(0, 2).join("|");
	if (p[0] === "E3") return p.slice(0, 5).join("|");
	if (p[0] === "E5") return p.slice(0, 2).join("|");
	return line;
}
for (const line of oracleRows) {
	oracleList.push(line);
	oracle.set(oracleKey(line), line);
}

// --- TS mirror + comparison ------------------------------------------------
const SEM: Record<string, "input-includes-cache" | "input-excludes-cache" | undefined> = {
	includes: "input-includes-cache",
	excludes: "input-excludes-cache",
	unavailable: undefined,
};
function num(v: string): number | undefined {
	return v === "-" ? undefined : Number(v);
}
function fmt(v: number | undefined): string {
	return v === undefined ? "-" : String(v);
}
function tsE4(semName: string, inputS: string, readS: string, writeS: string): string {
	const a = deriveTokenAccounting({
		physicalRequestId: "x",
		identityBoundary: "transport-attempt",
		inputTokens: num(inputS),
		cacheReadTokens: num(readS),
		cacheWriteTokens: num(writeS),
		accountingSemantics: SEM[semName],
	});
	const ratio = a.cacheReuseRatio !== undefined ? "1" : "0";
	return `E4|${semName}|${inputS}|${readS}|${writeS}|T|${fmt(a.totalInputTokens)}|U|${fmt(a.uncachedInputTokens)}|R|${ratio}`;
}

// E4 grid mirrors haa0403.harness.dfy E4Grid().
const E4_GRID: ReadonlyArray<[string, string, string, string]> = [
	["includes", "1000", "800", "100"],
	["includes", "1000", "800", "-"],
	["includes", "1000", "-", "100"],
	["includes", "1000", "1200", "100"],
	["includes", "100", "500", "-"],
	["includes", "0", "0", "0"],
	["excludes", "100", "50", "20"],
	["excludes", "100", "50", "-"],
	["excludes", "100", "-", "20"],
	["excludes", "100", "-", "-"],
	["excludes", "0", "0", "0"],
	["unavailable", "100", "50", "20"],
	["includes", "-", "50", "20"],
];
for (const [sem, i, r, w] of E4_GRID) {
	const expected = tsE4(sem, i, r, w);
	const key = expected.split("|").slice(0, 5).join("|");
	const actual = oracle.get(key);
	check(actual === expected, `E4 MISMATCH ${key}: oracle=${actual ?? "(none)"} ts=${expected}`);
	rows.push(`E4 ${expected === actual ? "OK" : "FAIL"} ${expected}`);
}

// E2 grid mirrors haa0403.harness.dfy E2Grid(): signed telescoping via the new
// production computeStageConservation.
interface E2Case {
	readonly id: string;
	readonly values: readonly number[];
}
const E2_GRID: readonly E2Case[] = [
	{ id: "shrink_1000_900_700_650", values: [1000, 900, 700, 650] },
	{ id: "growth_100_140_40", values: [100, 140, 40] },
	{ id: "single_5", values: [5] },
	{ id: "zero_zero", values: [0, 0] },
];
for (const c of E2_GRID) {
	const obs = c.values.map((v, i) => ({
		stage: `s${i}`,
		unit: "utf8-bytes",
		scope: "scope",
		value: v,
	}));
	const t = computeStageConservation(obs);
	const net = c.values.length >= 2 && t.exact ? String(t.net) : "-";
	const edges = t.edges
		.filter((e) => e.status === "exact")
		.map((e) => e.delta)
		.join(",");
	const expected = `E2|${c.id}|NET|${net}|EDGES|${edges}`;
	const actual = oracle.get(expected.split("|").slice(0, 3).join("|"));
	if (c.values.length < 2) {
		check(t.exact === false && t.net === undefined && edges === "", `E2 DEGENERATE ${c.id}`);
		rows.push(`E2 OK ${c.id} (degenerate: exact=false edges empty)`);
		continue;
	}
	check(actual === expected, `E2 MISMATCH ${c.id}: oracle=${actual ?? "(none)"} ts=${expected}`);
	rows.push(`E2 ${actual === expected ? "OK" : "FAIL"} ${expected}`);
}

interface E2Edge {
	readonly id: string;
	readonly a?: number;
	readonly b?: number;
	readonly compatible: boolean;
}
const E2_EDGES: readonly E2Edge[] = [
	{ id: "grow_10_30", a: 10, b: 30, compatible: true },
	{ id: "shrink_30_10", a: 30, b: 10, compatible: true },
	{ id: "absent_left", b: 30, compatible: true },
	{ id: "absent_right", a: 30, compatible: true },
	{ id: "incompatible", a: 10, b: 8, compatible: false },
];
for (const e of E2_EDGES) {
	const obs = [
		{ stage: "a", unit: e.compatible ? "u" : "u-x", scope: "s", ...(e.a !== undefined ? { value: e.a } : {}) },
		{ stage: "b", unit: "u", scope: "s", ...(e.b !== undefined ? { value: e.b } : {}) },
	];
	const t = computeStageConservation(obs);
	const edge = t.edges[0];
	let expectedStatus: string;
	if (edge.status === "scope-incompatible") expectedStatus = "incompatible";
	else if (edge.status === "unknown") expectedStatus = "unknown";
	else expectedStatus = `exact:${edge.delta}`;
	const expected = `E2E|${e.id}|${expectedStatus}`;
	const actual = oracle.get(expected.split("|").slice(0, 2).join("|"));
	check(actual === expected, `E2E MISMATCH ${e.id}: oracle=${actual ?? "(none)"} ts=${expected}`);
	rows.push(`E2E ${actual === expected ? "OK" : "FAIL"} ${expected}`);
}

interface E3Case {
	readonly hasPrev: boolean;
	readonly scopeChanged: boolean;
	readonly sameLogical: boolean;
	readonly surface: SurfaceRelation;
}
const E3_GRID: readonly E3Case[] = [
	{ hasPrev: false, scopeChanged: false, sameLogical: false, surface: "equal" },
	{ hasPrev: true, scopeChanged: false, sameLogical: true, surface: "equal" },
	{ hasPrev: true, scopeChanged: false, sameLogical: false, surface: "equal" },
	{ hasPrev: true, scopeChanged: false, sameLogical: false, surface: "append" },
	{ hasPrev: true, scopeChanged: false, sameLogical: false, surface: "replaced" },
	{ hasPrev: true, scopeChanged: false, sameLogical: true, surface: "append" },
	{ hasPrev: true, scopeChanged: false, sameLogical: true, surface: "replaced" },
	{ hasPrev: true, scopeChanged: true, sameLogical: true, surface: "equal" },
	{ hasPrev: true, scopeChanged: false, sameLogical: false, surface: "unknown" },
	{ hasPrev: true, scopeChanged: false, sameLogical: true, surface: "unknown" },
];
for (const c of E3_GRID) {
	const cls = classifyRequestSeries({
		hasPrevious: c.hasPrev,
		scopeChanged: c.scopeChanged,
		sameLogicalRequest: c.sameLogical,
		surface: c.surface,
	}).classification;
	const prefix = `E3|${c.hasPrev ? "1" : "0"}|${c.scopeChanged ? "1" : "0"}|${c.sameLogical ? "1" : "0"}|${c.surface}`;
	const expected = `${prefix}|${cls}`;
	const actual = oracle.get(prefix);
	check(actual === expected, `E3 MISMATCH ${prefix}: oracle=${actual ?? "(none)"} ts=${expected}`);
	rows.push(`E3 ${actual === expected ? "OK" : "FAIL"} ${expected}`);
}

// E5 grid mirrors haa0403.harness.dfy E5Grid() using the REAL identity +
// population functions (reconcileObservations + computeAttemptPopulation).
interface E5Rec {
	readonly receipt: number;
	readonly tokens: number;
}
interface E5Case {
	readonly id: string;
	readonly recs: readonly E5Rec[];
	readonly complete: boolean;
}
const E5_GRID: readonly E5Case[] = [
	{ id: "distinct_complete", recs: [{ receipt: 1, tokens: 100 }, { receipt: 2, tokens: 50 }], complete: true },
	{ id: "distinct_incomplete", recs: [{ receipt: 1, tokens: 100 }], complete: false },
	{ id: "conflict_duplicate", recs: [{ receipt: 1, tokens: 100 }, { receipt: 1, tokens: 200 }], complete: true },
	{ id: "identical_duplicate", recs: [{ receipt: 1, tokens: 100 }, { receipt: 1, tokens: 100 }], complete: true },
	{ id: "empty_complete", recs: [], complete: true },
	{ id: "equal_usage_distinct_receipt", recs: [{ receipt: 1, tokens: 100 }, { receipt: 2, tokens: 100 }], complete: true },
];
for (const c of E5_GRID) {
	const observations: PhysicalRequestObservation[] = c.recs.map((rec) => ({
		physicalRequestId: `rec-${rec.receipt}`,
		identityBoundary: "transport-attempt",
		inputTokens: rec.tokens,
		capturedAt: "2026-12-21T00:00:00.000Z",
	}));
	const reconciled = reconcileObservations(observations);
	const declared = c.complete ? c.recs.length : c.recs.length + 1;
	const population = computeAttemptPopulation(
		reconciled.observations.map((o) => ({
			physicalRequestId: o.physicalRequestId,
			declaredAttemptCount: declared,
		})),
	);
	let tsClass: string;
	if (reconciled.conflicts.length > 0) {
		tsClass = "conflict";
	} else if (
		!population.coverageComplete ||
		reconciled.observations.length < c.recs.length
	) {
		tsClass = "partial";
	} else {
		const total = reconciled.observations.reduce((s, o) => s + (o.inputTokens ?? 0), 0);
		tsClass = `exact:${total}`;
	}
	const expected = `E5|${c.id}|${tsClass}`;
	const actual = oracle.get(expected.split("|").slice(0, 2).join("|"));
	check(actual === expected, `E5 MISMATCH ${c.id}: oracle=${actual ?? "(none)"} ts=${expected}`);
	rows.push(`E5 ${actual === expected ? "OK" : "FAIL"} ${expected}`);
}

// --- Report ----------------------------------------------------------------
const header = [
	`DAFNY_VERSION=${dafnyVersion}`,
	`MODEL_SHA256=${sha256(modelSource)}`,
	`HARNESS_SHA256=${sha256(harnessSource)}`,
	`ORACLE_ROWS=${oracleList.length}`,
	`CROSS_CHECK_ROWS=${rows.length}`,
	`FAILURES=${failures.length}`,
].join("\n");
const out = `${header}\n--- ORACLE ---\n${oracleList.join("\n")}\n--- CROSS-CHECK ---\n${rows.join("\n")}\n--- FAILURES ---\n${failures.length > 0 ? failures.join("\n") : "(none)"}\n`;
console.log(out);
if (OUT_DIR) {
	mkdirSync(OUT_DIR, { recursive: true });
	writeFileSync(join(OUT_DIR, "haa0403-cross-check.txt"), `${out}\n`, "utf8");
	writeFileSync(join(OUT_DIR, "haa0403-oracle-output.txt"), `${oracleLog}\n${oracleList.join("\n")}\n`, "utf8");
	const receipt = {
		dafnyVersion,
		modelSha256: sha256(modelSource),
		harnessSha256: sha256(harnessSource),
		oracleRows: oracleList.length,
		crossCheckRows: rows.length,
		failures,
		passed: failures.length === 0,
	};
	writeFileSync(join(OUT_DIR, "haa0403-cross-check-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`, "utf8");
}
process.exit(failures.length === 0 ? 0 : 1);

