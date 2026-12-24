/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01 — W3.
 *
 * FRESH F08 T1–T4 CORRESPONDENCE.
 *
 * Provenance: the independent F08 formal expectations below (verified
 * `espc02c1.terminal-absorption.dfy` lemmas, requirement text and source
 * markers) are carried over unchanged from the child predecessor's
 * t-correspondence harness. What changed is ONLY the witness input: this
 * module reads the STRUCTURED VITEST REPORT produced by the CURRENT invocation
 * and binds every row to the NAMED tests that actually PASSED in that run —
 * never a historical log, never a canned PASS, never a bare pass count.
 *
 * For each row it requires, from the current run:
 *   — the named tests are present in the report with status "passed";
 *   — each source marker occurs in the witness source AND inside the body of
 *     one of that row's named tests (assertion identity, not a grep);
 *   — every formal oracle lemma still exists in the verified F08 model.
 *
 * Run: bun <this file> --esr-report <json> --host-report <json> --out <json>
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex");

const MODEL_REL = "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy";
const ESR_REL = "sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts";
const HOST_REL =
	"sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts";

export interface NamedWitnessRow {
	readonly row: string;
	readonly requirement: string;
	readonly report: "esr" | "host";
	readonly oracleLeaves: readonly string[];
	readonly namedTests: readonly string[];
	readonly sourceMarkers: readonly string[];
}

export const F08_NAMED_WITNESS_ROWS: readonly NamedWitnessRow[] = [
	{
		row: "T1",
		requirement:
			"Below threshold or applicable recovery/authorized intervention reachable: no premature termination.",
		report: "esr",
		oracleLeaves: [
			"F08a_BelowThresholdDoesNotTerminate",
			"F08a_CorrectiveAvailableDoesNotTerminate",
			"F08a_NoPreemptAuthorizedIntervention",
			"F08a_ContinuationPermittedDoesNotTerminate",
		],
		namedTests: [
			"reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15",
			"qualified finite task-global composition ADMITS the recovery at run 4 (run 4→5)",
			"legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5",
		],
		sourceMarkers: [
			"reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15",
			"ADMITS the recovery at run 4 (run 4→5)",
			"legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5",
		],
	},
	{
		row: "T2",
		requirement:
			"Finite non-progress reaches real terminal evaluation and one actual terminal application; dispatch counters stop with surplus rounds offered.",
		report: "esr",
		oracleLeaves: [
			"F08b_AdmissibleApplicationChangesState",
			"F08b_OnlyAdmissibleChangesApplicationCount",
			"F08c_ApplicationStopsAutonomousDispatch",
			"F08c_QueuedWorkNotDispatchedAfterApplication",
		],
		namedTests: [
			"conserves one charge and one delivery per attempt and one terminal application",
			"stops at the bounded terminal decision and dispatches nothing afterwards",
		],
		sourceMarkers: [
			"expect(terminalEvaluations).toHaveLength(1);",
			"expect(terminalApplications).toHaveLength(1);",
			"expect(application.terminalEvaluationSeq).toBe(evaluation.seq);",
			"expect(run.dispatched).toBe(24 + 15);",
			"expect(run.consumed).toBe(run.dispatched);",
			"steps: incidentTailTrajectory(20),",
			"expect(run.status).toBe(\"aborted\");",
			"expect(run.records.at(-1)?.kind).toBe(\"terminal_application\");",
		],
	},
	{
		row: "T3",
		requirement:
			"Attempted autonomous continuation after application: zero further provider dispatches; repeated/stale/foreign application creates no authority.",
		report: "esr",
		oracleLeaves: [
			"F08b_DuplicateApplicationNoEffect",
			"F08b_ForeignAuthorityNoEffect",
			"F08b_StaleEvaluationNoEffect",
			"F08c_AppliedAbsorbingAcrossAttempts",
			"F08c_ApplicationAbsorbsSubsequentAttempts",
		],
		namedTests: [
			"stops at the bounded terminal decision and dispatches nothing afterwards",
			"publishes the canonical stop reason and authority on the observed channels",
		],
		sourceMarkers: [
			"expect(charges.every((c) => c.seq < terminalEvaluations[0].seq)).toBe(true);",
			"// nothing follows the terminal application: no auto-resume, no renewal",
			"expect(byKind(run.records, \"terminal_application\")).toHaveLength(1);",
		],
	},
	{
		row: "T4",
		requirement:
			"Authorized operator Resume/new admitted run or independently authorized late settlement separates from autonomous continuation and does not resurrect old authority.",
		report: "host",
		oracleLeaves: [
			"F08c_AppliedAbsorbingAcrossAttempts",
			"F08c_AppliedStepNoChange",
			"F08c_ApplicationAbsorbsSubsequentAttempts",
		],
		namedTests: [
			"W3.2 (ESR-W03/W04, RETARGETED BY ESR-R01): NORMAL-completion continuation — Resume starts a FRESH repetition episode",
			"W4.1 (ESR-W05/W06, RETARGETED BY ESR-R01): entry-point EQUIVALENCE — neither entry reterminates on a stale count",
			"R1: an interrupted epoch's repetition episode does not decide the resumed epoch",
			"C04 (TASK-GLOBAL AUTHORITY): an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished",
		],
		sourceMarkers: [
			"Resume starts a FRESH repetition episode",
			"an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished",
			"neither entry reterminates on a stale count",
			"an interrupted epoch's repetition episode does not decide the resumed epoch",
		],
	},
];

interface VitestAssertion {
	readonly title?: unknown;
	readonly status?: unknown;
}

interface VitestFileResult {
	readonly name?: unknown;
	readonly status?: unknown;
	readonly assertionResults?: unknown;
}

interface ParsedVitestReport {
	readonly raw: Record<string, unknown>;
	readonly byTitle: Map<string, string>;
	readonly files: Array<{ name: string; status: string; assertions: number }>;
}

function parseVitestReport(raw: Record<string, unknown>): ParsedVitestReport {
	const byTitle = new Map<string, string>();
	const files: Array<{ name: string; status: string; assertions: number }> = [];
	const results = raw.testResults;
	if (Array.isArray(results)) {
		for (const fileEntry of results as VitestFileResult[]) {
			const assertions = Array.isArray(fileEntry.assertionResults)
				? (fileEntry.assertionResults as VitestAssertion[])
				: [];
			files.push({
				name: typeof fileEntry.name === "string" ? fileEntry.name : "",
				status: typeof fileEntry.status === "string" ? fileEntry.status : "",
				assertions: assertions.length,
			});
			for (const assertion of assertions) {
				if (typeof assertion.title !== "string") continue;
				byTitle.set(assertion.title, typeof assertion.status === "string" ? assertion.status : "unknown");
			}
		}
	}
	return { raw, byTitle, files };
}

/** Line span [start, end] of each named test body, derived from the source text. */
function namedTestSpans(source: string): Map<string, { start: number; end: number }> {
	const lines = source.split("\n");
	const starts: Array<{ line: number; title: string }> = [];
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!;
		if (!/^\s*it\(/.test(line)) continue;
		const match = /it\(\s*"((?:[^"\\]|\\.)*)"/.exec(line);
		if (match === null) continue;
		starts.push({ line: i + 1, title: match[1]! });
	}
	const spans = new Map<string, { start: number; end: number }>();
	for (let i = 0; i < starts.length; i++) {
		const current = starts[i]!;
		const nextLine = i + 1 < starts.length ? starts[i + 1]!.line : lines.length + 1;
		spans.set(current.title, { start: current.line, end: nextLine - 1 });
	}
	return spans;
}

function markerOccursWithin(source: string, marker: string, span: { start: number; end: number } | undefined): boolean {
	if (span === undefined) return false;
	const lines = source.split("\n");
	const hits: number[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (lines[i]!.includes(marker)) hits.push(i + 1);
	}
	return hits.some((line) => line >= span.start && line <= span.end);
}

export interface RowOutcome {
	readonly row: string;
	readonly requirement: string;
	readonly report: string;
	readonly oracleLeavesPresent: boolean;
	readonly namedTestsPassed: readonly string[];
	readonly namedTestsMissingOrNotPassed: readonly string[];
	readonly sourceMarkersPresent: boolean;
	readonly sourceMarkersInsideNamedTests: boolean;
	readonly missingMarkers: readonly string[];
	readonly status: "MATCH" | "MISMATCH";
}

function evaluateRow(
	row: NamedWitnessRow,
	model: string,
	sources: Record<"esr" | "host", string>,
	spans: Record<"esr" | "host", Map<string, { start: number; end: number }>>,
	reports: Record<"esr" | "host", ParsedVitestReport>,
): RowOutcome {
	const source = sources[row.report];
	const report = reports[row.report];
	const oracleLeavesPresent = row.oracleLeaves.every((name) => model.includes(`lemma ${name}`));
	const passed: string[] = [];
	const missing: string[] = [];
	for (const title of row.namedTests) {
		if (report.byTitle.get(title) === "passed") passed.push(title);
		else missing.push(title);
	}
	const missingMarkers = row.sourceMarkers.filter((marker) => !source.includes(marker));
	const sourceMarkersPresent = missingMarkers.length === 0;
	const sourceMarkersInsideNamedTests = row.sourceMarkers.every((marker) => {
		if (!source.includes(marker)) return false;
		return row.namedTests.some((title) => markerOccursWithin(source, marker, spans[row.report].get(title)));
	});
	const status =
		oracleLeavesPresent && missing.length === 0 && sourceMarkersPresent && sourceMarkersInsideNamedTests
			? "MATCH"
			: "MISMATCH";
	return {
		row: row.row,
		requirement: row.requirement,
		report: row.report,
		oracleLeavesPresent,
		namedTestsPassed: passed,
		namedTestsMissingOrNotPassed: missing,
		sourceMarkersPresent,
		sourceMarkersInsideNamedTests,
		missingMarkers,
		status,
	};
}

function parseArgs(argv: readonly string[]): Record<string, string> {
	const out: Record<string, string> = {};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]!;
		if (!arg.startsWith("--")) continue;
		const value = argv[i + 1];
		if (value === undefined || value.startsWith("--")) continue;
		out[arg.slice(2)] = value;
		i++;
	}
	return out;
}

function main(): void {
	const args = parseArgs(process.argv.slice(2));
	const esrReportPath = args["esr-report"];
	const hostReportPath = args["host-report"];
	const outPath = args["out"];
	if (!esrReportPath || !hostReportPath || !outPath) {
		process.stderr.write(
			"espc02c1.t-correspondence.current: --esr-report <json> --host-report <json> --out <json> are all required\n",
		);
		process.exit(2);
	}
	const model = readFileSync(join(REPO, MODEL_REL), "utf8");
	const esrSource = readFileSync(join(REPO, ESR_REL), "utf8");
	const hostSource = readFileSync(join(REPO, HOST_REL), "utf8");
	const sources: Record<"esr" | "host", string> = { esr: esrSource, host: hostSource };
	const spans: Record<"esr" | "host", Map<string, { start: number; end: number }>> = {
		esr: namedTestSpans(esrSource),
		host: namedTestSpans(hostSource),
	};
	const reports: Record<"esr" | "host", ParsedVitestReport> = {
		esr: parseVitestReport(JSON.parse(readFileSync(esrReportPath, "utf8")) as Record<string, unknown>),
		host: parseVitestReport(JSON.parse(readFileSync(hostReportPath, "utf8")) as Record<string, unknown>),
	};
	const rows = F08_NAMED_WITNESS_ROWS.map((row) => evaluateRow(row, model, sources, spans, reports));
	const reportShapeFailures: string[] = [];
	for (const [key, expectedTotal, expectedBasename] of [
		["esr", 12, basename(ESR_REL)],
		["host", 11, basename(HOST_REL)],
	] as const) {
		const parsed = reports[key];
		const total = parsed.raw.numTotalTests;
		const passed = parsed.raw.numPassedTests;
		const failed = parsed.raw.numFailedTests;
		const pending = parsed.raw.numPendingTests;
		if (total !== expectedTotal) reportShapeFailures.push(`${key.toUpper}:TOTAL:${String(total)}`);
		if (passed !== expectedTotal) reportShapeFailures.push(`${key.toUpper()}:PASSED:${String(passed)}`);
		if (failed !== 0) reportShapeFailures.push(`${key.toUpper()}:FAILED:${String(failed)}`);
		if (pending !== 0) reportShapeFailures.push(`${key.toUpper()}:PENDING:${String(pending)}`);
		if (parsed.raw.success !== true) reportShapeFailures.push(`${key.toUpper()}:SUCCESS_NOT_TRUE`);
		if (parsed.files.length !== 1) reportShapeFailures.push(`${key.toUpper()}:FILE_COUNT:${parsed.files.length}`);
		else {
			const only = parsed.files[0]!;
			if (!only.name.endsWith(expectedBasename)) reportShapeFailures.push(`${key.toUpper()}:FOREIGN_FILE:${only.name}`);
			if (only.status !== "passed") reportShapeFailures.push(`${key.toUpper()}:FILE_NOT_PASSED:${only.status}`);
			if (only.assertions !== expectedTotal) {
				reportShapeFailures.push(`${key.toUpper()}:ASSERTIONS:${only.assertions}`);
			}
		}
		if (typeof parsed.raw.startTime !== "number") reportShapeFailures.push(`${key.toUpper()}:STARTTIME_ABSENT`);
	}
	const allMatch = rows.every((row) => row.status === "MATCH") && reportShapeFailures.length === 0;
	const receipt = {
		act: "ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01",
		layer: "W3-F08-FRESH",
		kind: "ESPC02_COMPOSED_F08_NAMED_WITNESS_CORRESPONDENCE",
		evidenceLabel: "SYNTHETIC_REAL",
		oracle: "verified F08 model lemmas; expectations never generated by production",
		model: { path: MODEL_REL, sha256: sha256(model) },
		witnesses: {
			esr01: { path: ESR_REL, sha256: sha256(esrSource) },
			hostStopResume: { path: HOST_REL, sha256: sha256(hostSource) },
		},
		receipts: {
			esr: { path: esrReportPath, sha256: sha256(readFileSync(esrReportPath)) },
			host: { path: hostReportPath, sha256: sha256(readFileSync(hostReportPath)) },
		},
		harness: {
			path: "tools/formal-verification/verification/espc02c1.t-correspondence.current.ts",
			sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
		},
		rows,
		reportShapeFailures,
		allMatch,
		mismatches: rows.filter((row) => row.status !== "MATCH").map((row) => row.row),
	};
	writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
	console.log(`fresh T correspondence: ${rows.map((row) => `${row.row}=${row.status}`).join(" ")} allMatch=${allMatch}`);
	if (reportShapeFailures.length > 0) console.log(`reportShapeFailures=${reportShapeFailures.join(",")}`);
	console.log(`receipt=${outPath}`);
	process.exit(allMatch ? 0 : 1);
}

if (import.meta.main) {
	main();
}
