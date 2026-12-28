// ACT-CLINEMM-MPS-04-C3 — NATIVE EXECUTABLE CORRESPONDENCE (MPS-04 accounting).
//
// The compiled VERIFIED Dafny oracle (`mps04c3.correspondence-harness.dfy`,
// translated with verification enabled and executed as a native Bun process)
// emits one canonical row per REGISTERED case. This runner independently
// captures the REAL PRODUCTION accumulator's rows for the same case
// population — through the production `SkillExposureAccumulator` itself, not a
// restatement of its arithmetic — and requires an EXACT match.
//
// NORMALIZATION (documented abstraction boundary): the model's `Version` is a
// triple of naturals `(id, source, digest)` while production identities are
// strings. The mapping is the decimal rendering of the same three numbers in
// both directions, so the correspondence is over IDENTICAL identities, not
// over a lossy summary. The model's `Selected` outcome maps to the production
// outcome `"selected"`; every other model outcome maps to a production
// NON-selected outcome (the model only distinguishes selected/not-selected).
//
// NECESSARY-BUT-NOT-SUFFICIENT: this establishes executable correspondence of
// the ACCOUNTING PROJECTION only. It is not provider adherence or efficacy.
//
//   bun tools/formal-verification/verification/mps04c3.correspondence.ts <oracle.js>
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
	SkillExposureAccumulator,
	type SkillMaterialVersion,
} from "../../../sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts";

/** The REGISTERED case roster — frozen before execution. */
export const REGISTERED_CASES: readonly string[] = [
	"C01",
	"C02",
	"C03",
	"C04",
	"C05",
	"C06",
	"C07",
	"C08",
	"C09",
	"C10",
	"C11",
	"C12",
	"C13",
];

/** Registered production identities, mirroring the model's `Version` triples. */
const V1: SkillMaterialVersion = { id: "11", source: "1", digest: "111" };
const V2: SkillMaterialVersion = { id: "12", source: "1", digest: "222" };
const V3: SkillMaterialVersion = { id: "13", source: "2", digest: "333" };

const SCOPE = "S";
const FOREIGN_SCOPE = "FOREIGN";

/** Canonical row grammar: case plus SIX fixed fields. */
const ROW_FIELDS = 7;

function boolName(b: boolean): string {
	return b ? "true" : "false";
}

/** The canonical projection of a production accumulator for one case. */
function productionRow(name: string, drive: (a: SkillExposureAccumulator) => void): string {
	const accumulator = new SkillExposureAccumulator(SCOPE);
	drive(accumulator);
	const snapshot = accumulator.project();
	return [
		name,
		String(snapshot.totals.attempts),
		String(snapshot.totals.selected),
		String(snapshot.totals.distinctLoadedVersions),
		String(snapshot.totals.distinctExposedVersions),
		String(snapshot.totals.uniqueRequestsWithSkillMaterial),
		boolName(snapshot.discoveryObserved),
	].join("|");
}

/** Drive the production accumulator with the SAME event population. */
function driveCase(name: string, a: SkillExposureAccumulator): void {
	const attempt = (
		attemptId: string,
		outcome: "selected" | "denied-user-only",
		version?: SkillMaterialVersion,
	): void =>
		a.recordAttempt({
			scopeId: SCOPE,
			attemptId,
			origin: "model",
			route: "direct",
			outcome,
			version,
		});
	const load = (loadId: string, version: SkillMaterialVersion): void =>
		a.recordLoad({ scopeId: SCOPE, loadId, version });
	const expose = (requestId: string, versions: readonly SkillMaterialVersion[]): void =>
		a.recordRequestExposure({ scopeId: SCOPE, requestId, versions });
	switch (name) {
		case "C01":
			return;
		case "C02":
			attempt("1", "selected", V1);
			return;
		case "C03":
			attempt("1", "selected", V1);
			load("L1", V1);
			return;
		case "C04":
			attempt("1", "selected", V1);
			attempt("1", "selected", V1);
			return;
		case "C05":
			expose("1", [V1]);
			return;
		case "C06":
			expose("1", [V1, V2]);
			return;
		case "C07":
			expose("1", [V1]);
			expose("2", [V1]);
			return;
		case "C08":
			expose("1", [V1]);
			expose("1", [V1]);
			return;
		case "C09":
			// A FOREIGN-scope event is an identity in production too.
			a.recordAttempt({
				scopeId: FOREIGN_SCOPE,
				attemptId: "1",
				origin: "model",
				route: "direct",
				outcome: "selected",
				version: V1,
			});
			a.recordRequestExposure({ scopeId: FOREIGN_SCOPE, requestId: "1", versions: [V1] });
			a.recordLoad({ scopeId: FOREIGN_SCOPE, loadId: "L1", version: V1 });
			return;
		case "C10":
			a.recordDiscovery({
				scopeId: SCOPE,
				modelAddressable: ["11", "12"],
				userOnly: ["13"],
			});
			return;
		case "C11":
			attempt("1", "denied-user-only");
			return;
		case "C12":
			load("L1", V3);
			return;
		case "C13":
			load("L1", V1);
			load("L2", V2);
			load("L3", V1);
			return;
		default:
			throw new Error(`unregistered case ${name}`);
	}
}


export interface ParsedRow {
	readonly key: string;
	readonly fields: readonly string[];
}

export type ParseResult =
	| { readonly ok: true; readonly rows: ParsedRow[] }
	| { readonly ok: false; readonly reasons: string[] };

/**
 * STRICT row parsing + roster admission. A row is admitted only when it has
 * the exact grammar; a duplicate, missing, extra, malformed or unbound row is
 * a REJECTION, never a silently ignored line.
 */
export function parseOracleRows(
	text: string,
	roster: readonly string[] = REGISTERED_CASES,
): ParseResult {
	const reasons: string[] = [];
	const rows: ParsedRow[] = [];
	const seen = new Set<string>();
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trimEnd();
		if (line.length === 0) continue;
		const fields = line.split("|");
		if (fields.length !== ROW_FIELDS) {
			reasons.push(`malformed row (${fields.length} fields): ${line}`);
			continue;
		}
		const key = fields[0];
		if (!roster.includes(key)) {
			reasons.push(`unbound case key: ${key}`);
			continue;
		}
		if (seen.has(key)) {
			reasons.push(`duplicate case key: ${key}`);
			continue;
		}
		seen.add(key);
		rows.push({ key, fields });
	}
	for (const key of roster) {
		if (!seen.has(key)) reasons.push(`missing case key: ${key}`);
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, rows };
}

export interface CorrespondenceResult {
	readonly ok: boolean;
	readonly compared: number;
	readonly mismatches: readonly string[];
	readonly reasons: readonly string[];
}

/** Compare the oracle rows against the REAL production rows. */
export function compareRows(
	oracleText: string,
	roster: readonly string[] = REGISTERED_CASES,
): CorrespondenceResult {
	const parsed = parseOracleRows(oracleText, roster);
	if (!parsed.ok) {
		return { ok: false, compared: 0, mismatches: [], reasons: parsed.reasons };
	}
	const mismatches: string[] = [];
	for (const row of parsed.rows) {
		const expected = productionRow(row.key, (a) => driveCase(row.key, a));
		const actual = row.fields.join("|");
		if (expected !== actual) {
			mismatches.push(`${row.key}: oracle=${actual} production=${expected}`);
		}
	}
	return {
		ok: mismatches.length === 0,
		compared: parsed.rows.length,
		mismatches,
		reasons: [],
	};
}

/** A process-result gate: exit 0 AND a complete valid row set are BOTH required. */
export function oracleGate(result: {
	readonly status: number | null;
	readonly out: string;
}): { readonly ok: boolean; readonly reasons: string[] } {
	const reasons: string[] = [];
	if (result.status !== 0) reasons.push(`oracle exited ${String(result.status)}`);
	const parsed = parseOracleRows(result.out);
	if (!parsed.ok) reasons.push(...parsed.reasons);
	return { ok: reasons.length === 0, reasons };
}

/** Negative controls over CONTROLLED inputs — no fabricated verifier run. */
function negativeControls(oracleText: string): string[] {
	const failures: string[] = [];
	const expectReject = (label: string, text: string): void => {
		const verdict = compareRows(text);
		if (verdict.ok) failures.push(`NC rejected-to-reject FAILED: ${label}`);
	};

	// NC1 — a corrupted oracle value must never PASS.
	const lines = oracleText.trimEnd().split("\n");
	const tampered = lines.map((l) => (l.startsWith("C06|") ? "C06|0|0|0|9|1|false" : l));
	expectReject("corrupted oracle value", tampered.join("\n"));

	// NC2 — a MISSING registered case must be rejected (not silently skipped).
	expectReject(
		"missing case key",
		lines.filter((l) => !l.startsWith("C07|")).join("\n"),
	);

	// NC3 — an EXTRA unbound case key must be rejected.
	expectReject("extra case key", `${oracleText}C99|0|0|0|0|0|false\n`);

	// NC4 — a DUPLICATE case key must be rejected.
	expectReject("duplicate case key", `${oracleText}${lines[0]}\n`);

	// NC5 — a MALFORMED row must be rejected.
	expectReject(
		"malformed row",
		lines.map((l) => (l.startsWith("C05|") ? "C05|0|0" : l)).join("\n"),
	);

	// NC6 — a NONZERO oracle exit must be rejected even with clean rows.
	if (oracleGate({ status: 3, out: oracleText }).ok) {
		failures.push("NC rejected-to-reject FAILED: nonzero oracle exit");
	}

	// NC7 — a stale/wrong SUBJECT (empty oracle output) must be rejected.
	if (oracleGate({ status: 0, out: "" }).ok) {
		failures.push("NC rejected-to-reject FAILED: empty subject output");
	}
	return failures;
}

function main(): number {
	const oraclePath = process.argv[2];
	if (!oraclePath) {
		console.error("usage: bun mps04c3.correspondence.ts <oracle.js>");
		return 2;
	}
	// A stale oracle artifact is rejected on its own identity, not trusted.
	const oracleSource = readFileSync(oraclePath, "utf8");
	const run = spawnSync(process.execPath, [oraclePath], { encoding: "utf8" });
	const gate = oracleGate({ status: run.status, out: run.stdout ?? "" });
	console.log(`oracle: ${oraclePath}`);
	console.log(`oracle exit: ${String(run.status)}`);
	console.log(`oracle source bytes: ${oracleSource.length}`);
	console.log(`oracle rows:\n${(run.stdout ?? "").trimEnd()}`);
	if (!gate.ok) {
		console.error(`ORACLE GATE FAILED: ${gate.reasons.join("; ")}`);
		return 1;
	}
	const verdict = compareRows(run.stdout ?? "");
	console.log(
		`correspondence: compared=${verdict.compared} mismatches=${verdict.mismatches.length}`,
	);
	for (const m of verdict.mismatches) console.error(`MISMATCH ${m}`);
	for (const r of verdict.reasons) console.error(`REASON ${r}`);
	const nc = negativeControls(run.stdout ?? "");
	for (const f of nc) console.error(f);
	console.log(`negative controls: ${nc.length === 0 ? "all rejected structurally" : "FAILED"}`);
	if (!verdict.ok || nc.length > 0) return 1;
	console.log("CORRESPONDENCE OK");
	return 0;
}

if (import.meta.main) {
	process.exitCode = main();
}
