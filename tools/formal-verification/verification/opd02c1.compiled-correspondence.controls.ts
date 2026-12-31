/**
 * ACT-CLINEMM-OPD-02-C1 (W1b) — COMPARATOR AND TRUSTED-ADMISSION CONTROLS.
 *
 * QUALIFICATION-ONLY. Drives the SAME composition the real run uses
 * (`admitAndCompare` / `validateReceiptAdmission` / `strictJsonParse`), never a
 * copy. Two classes:
 *
 *   REFUSAL CONTROLS  — the owned invocation receipt or the row stream is
 *                       defective; the composition MUST refuse BEFORE consuming
 *                       a row (`dispatch: 0`) with a NAMED reason.
 *   VALUE CONTROLS    — a VALID-SHAPED wrong value; admission MUST PASS and the
 *                       comparison MUST run (`dispatch: 56`) and report the
 *                       exact mismatch (a value defect can never be laundered
 *                       into a refusal by a stale hash).
 *
 * Usage: bun opd02c1.compiled-correspondence.controls.ts [--receipt-dir <dir>]
 */
import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	admitAndCompare,
	invokeCompiledOracle,
	type OracleRun,
	parseOracleRows,
	strictJsonParse,
	validateReceiptAdmission,
} from "./opd02c1.compiled-correspondence.ts"

const ACT_ID = "ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01"
const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

interface ControlResult {
	readonly id: string
	readonly kind: "refusal" | "value" | "receipt"
	readonly expectedCondition: string
	readonly observed: string
	readonly dispatch: number
	readonly pass: boolean
}

const results: ControlResult[] = []

// The REAL baseline invocation. Every controlled payload is derived from it,
// so a control can never pass merely because the harness never ran.
const baseline = invokeCompiledOracle()
const baselineComposition = admitAndCompare(baseline)
results.push({
	id: "CTL-00-baseline-admitted",
	kind: "value",
	expectedCondition: "admission clean, dispatch=56, ALL_PASS",
	observed: `admissionFailures=${baselineComposition.admissionFailures.length} refusal=${baselineComposition.comparison.refusalReasons.join(",") || "none"} ok=${baselineComposition.comparison.ok}`,
	dispatch: baselineComposition.comparison.dispatch,
	pass:
		baselineComposition.admissionFailures.length === 0 &&
		baselineComposition.comparison.ok &&
		baselineComposition.comparison.dispatch === 56,
})

const rowLines = (stdout: string): string[] => stdout.split("\n").filter((l) => l.startsWith("ROW\t"))

/** Rebuild a controlled OracleRun from a mutated row stream. */
function fromStdout(stdout: string, receiptPatch: Record<string, unknown> = {}): OracleRun {
	const parsed = parseOracleRows(stdout)
	return {
		receipt: {
			...baseline.receipt,
			stdoutSha256: sha256(stdout),
			rowLineCount: rowLines(stdout).length,
			...receiptPatch,
		} as OracleRun["receipt"],
		rawStdout: stdout,
		rows: parsed.ok ? parsed.rows : [],
	}
}

/** A refusal control: dispatch MUST be 0 and the named condition MUST appear. */
function refusalControl(
	id: string,
	expectedCondition: string,
	run: OracleRun,
	reasonToken: string,
): void {
	const composed = admitAndCompare(run)
	const reasons = [...composed.admissionFailures, ...composed.comparison.refusalReasons]
	const matched = reasons.some((r) => r.includes(reasonToken))
	results.push({
		id,
		kind: "refusal",
		expectedCondition,
		observed: `dispatch=${composed.comparison.dispatch} reasons=${reasons.join("|") || "none"}`,
		dispatch: composed.comparison.dispatch,
		pass: composed.comparison.dispatch === 0 && matched,
	})
}

// ── REFUSAL CONTROLS — zero row consumption ────────────────────────────────
{
	// Missing row: the last ROW line dropped.
	const lines = baseline.rawStdout.split("\n")
	const lastRowIdx = lines.reduce((acc, l, i) => (l.startsWith("ROW\t") ? i : acc), -1)
	const missing = lines.filter((_, i) => i !== lastRowIdx).join("\n")
	refusalControl("CTL-R01-missing-row", "dispatch=0, row count refused", fromStdout(missing), "ROW_LINE_COUNT")
}
{
	// Extra row: a duplicate of the last ROW line appended.
	const lines = baseline.rawStdout.split("\n")
	const lastRow = [...lines].reverse().find((l) => l.startsWith("ROW\t")) ?? ""
	const extra = [...lines, lastRow].join("\n")
	refusalControl("CTL-R02-extra-row", "dispatch=0, extra row refused", fromStdout(extra), "ROW_LINE_COUNT")
}
{
	// Reordered rows: two ROW lines swapped.
	const lines = baseline.rawStdout.split("\n")
	const idx = lines.reduce<number[]>((acc, l, i) => (l.startsWith("ROW\t") ? [...acc, i] : acc), [])
	const swapped = [...lines]
	const a = idx[0]!
	const b = idx[1]!
	swapped[a] = lines[b]!
	swapped[b] = lines[a]!
	refusalControl("CTL-R03-reordered-rows", "dispatch=0, order refused", fromStdout(swapped.join("\n")), "ORACLE_IDS_NOT_EXACT_ORDER")
}
{
	// Duplicate row id: the first ROW line duplicated in place.
	const lines = baseline.rawStdout.split("\n")
	const idx = lines.findIndex((l) => l.startsWith("ROW\t"))
	const dup = [...lines.slice(0, idx + 1), lines[idx]!, ...lines.slice(idx + 1)].join("\n")
	refusalControl("CTL-R04-duplicate-row-id", "dispatch=0, duplicate id refused", fromStdout(dup), "DUPLICATE")
}
{
	// Malformed enum: a valid-shaped line whose diagnosis token is not closed.
	const mutated = baseline.rawStdout
		.split("\n")
		.map((l) => (l.startsWith("ROW\t") ? l.replace(/\tcaused:[^\t]*\t/, "\tNOT_A_CLOSED_TOKEN\t") : l))
		.join("\n")
	refusalControl(
		"CTL-R05-malformed-enum",
		"dispatch=0, closed-enum refused",
		fromStdout(mutated),
		"MALFORMED_ENUM",
	)
}
{
	// Empty roster: the begin marker kept, every ROW line removed.
	const empty = baseline.rawStdout
		.split("\n")
		.filter((l) => !l.startsWith("ROW\t"))
		.join("\n")
	refusalControl("CTL-R06-empty-roster", "dispatch=0, empty roster refused", fromStdout(empty), "ROW_LINE_COUNT")
}
{
	// Stale/unpinned model digest in the owned receipt.
	refusalControl(
		"CTL-R07-stale-model-digest",
		"dispatch=0, model anchor refused",
		fromStdout(baseline.rawStdout, { modelSha256: "0".repeat(64) }),
		"MODEL_",
	)
}
{
	// Roster digest mismatch (the frozen roster binding was welded).
	refusalControl(
		"CTL-R08-roster-digest",
		"dispatch=0, roster digest refused",
		fromStdout(baseline.rawStdout, { rosterSha256: "0".repeat(64) }),
		"ROSTER_DIGEST_MISMATCH",
	)
}
{
	// Missing artifact digest (the compiled artifact was not produced).
	refusalControl(
		"CTL-R09-missing-artifact",
		"dispatch=0, artifact refused",
		fromStdout(baseline.rawStdout, { artifactSha256: "", artifactSize: 0 }),
		"ARTIFACT_",
	)
}
{
	// Build/run not clean.
	refusalControl(
		"CTL-R10-build-not-clean",
		"dispatch=0, build exit refused",
		fromStdout(baseline.rawStdout, { buildExit: 2 }),
		"BUILD_NOT_CLEAN",
	)
	refusalControl(
		"CTL-R11-run-not-clean",
		"dispatch=0, run exit refused",
		fromStdout(baseline.rawStdout, { runExit: 3 }),
		"RUN_NOT_CLEAN",
	)
}

// ── VALUE CONTROLS — admitted, compared, MISMATCH reported ─────────────────
{
	// A valid-shaped WRONG expected value for one host-owned row.
	const mutated = baseline.rawStdout
		.split("\n")
		.map((l) =>
			l.startsWith("ROW\tW4-01-controller-cancel\t")
				? l.replace("\tcaused:operator_interruption\t", "\tcaused:mode_switch\t")
				: l,
		)
		.join("\n")
	const composed = admitAndCompare(fromStdout(mutated))
	const mismatch = composed.comparison.mismatches.find((m) => m.id === "W4-01-controller-cancel")
	results.push({
		id: "CTL-V01-wrong-value-reaches-comparison",
		kind: "value",
		expectedCondition: "admission clean, dispatch=56, exact mismatch W4-01 bridge+committed",
		observed: `admissionFailures=${composed.admissionFailures.length} dispatch=${composed.comparison.dispatch} mismatches=${composed.comparison.mismatches.map((m) => `${m.id}:${m.field}`).join(",") || "none"}`,
		dispatch: composed.comparison.dispatch,
		pass:
			composed.admissionFailures.length === 0 &&
			composed.comparison.dispatch === 56 &&
			mismatch !== undefined &&
			mismatch.expected === "caused:mode_switch" &&
			mismatch.observed === "caused:operator_interruption",
	})
}
{
	// A valid-shaped WRONG value on an additive acquisition row.
	const mutated = baseline.rawStdout
		.split("\n")
		.map((l) =>
			l.startsWith("ROW\tA1-01-acq-exact-occurrence-binds\t")
				? l.replace("\tcaused:execution_stagnation_exhausted\t", "\tcaused:bounded_recovery_exhausted\t")
				: l,
		)
		.join("\n")
	const composed = admitAndCompare(fromStdout(mutated))
	const mismatch = composed.comparison.mismatches.find((m) => m.id === "A1-01-acq-exact-occurrence-binds")
	results.push({
		id: "CTL-V02-additive-wrong-value",
		kind: "value",
		expectedCondition: "admission clean, dispatch=56, exact mismatch A1-01 observed",
		observed: `admissionFailures=${composed.admissionFailures.length} dispatch=${composed.comparison.dispatch} mismatches=${composed.comparison.mismatches.map((m) => `${m.id}:${m.field}`).join(",") || "none"}`,
		dispatch: composed.comparison.dispatch,
		pass:
			composed.admissionFailures.length === 0 &&
			composed.comparison.dispatch === 56 &&
			mismatch !== undefined &&
			mismatch.expected === "caused:bounded_recovery_exhausted" &&
			mismatch.observed === "caused:execution_stagnation_exhausted",
	})
}

// ── RECEIPT-JSON CONTROLS — strict schema, duplicate keys ─────────────────
const receiptText = JSON.stringify(
	{
		actId: ACT_ID,
		evidenceClass: "SYNTHETIC_REAL",
		oracleReceipt: baseline.receipt,
		admissionFailures: [],
		refusalReasons: [],
		dispatch: 56,
		families: {},
		total: baselineComposition.comparison.total,
		mismatches: [],
		allPass: true,
		rows: [],
	},
	null,
	2,
)
{
	const failures = validateReceiptAdmission(receiptText, baseline)
	results.push({
		id: "CTL-J01-valid-receipt-admitted",
		kind: "receipt",
		expectedCondition: "no receipt admission failure",
		observed: failures.join("|") || "none",
		dispatch: baselineComposition.comparison.dispatch,
		pass: failures.length === 0,
	})
}
{
	const dupKey = receiptText.replace('"allPass": true,', '"allPass": true,\n  "allPass": false,')
	const failures = validateReceiptAdmission(dupKey, baseline)
	results.push({
		id: "CTL-J02-duplicate-json-key",
		kind: "receipt",
		expectedCondition: "JSON_DUPLICATE_KEY refused",
		observed: failures.join("|") || "none",
		dispatch: 0,
		pass: failures.some((f) => f.includes("JSON_DUPLICATE_KEY")),
	})
}
{
	const unknownField = receiptText.replace('"allPass": true,', '"allPass": true,\n  "forgedPass": true,')
	const failures = validateReceiptAdmission(unknownField, baseline)
	results.push({
		id: "CTL-J03-unknown-field",
		kind: "receipt",
		expectedCondition: "RECEIPT_UNKNOWN_FIELD refused",
		observed: failures.join("|") || "none",
		dispatch: 0,
		pass: failures.some((f) => f.includes("RECEIPT_UNKNOWN_FIELD:forgedPass")),
	})
}
{
	const altered = receiptText.replace(
		`"artifactSha256": "${baseline.receipt.artifactSha256}"`,
		`"artifactSha256": "${"f".repeat(64)}"`,
	)
	const failures = validateReceiptAdmission(altered, baseline)
	results.push({
		id: "CTL-J04-altered-digest",
		kind: "receipt",
		expectedCondition: "RECEIPT_DIGEST_MISMATCH refused",
		observed: failures.join("|") || "none",
		dispatch: 0,
		pass: failures.some((f) => f.includes("RECEIPT_DIGEST_MISMATCH:artifactSha256")),
	})
}
{
	const wrongAct = receiptText.replace(ACT_ID, "ACT-SOME-OTHER")
	const failures = validateReceiptAdmission(wrongAct, baseline)
	results.push({
		id: "CTL-J05-wrong-act",
		kind: "receipt",
		expectedCondition: "RECEIPT_WRONG_ACT refused",
		observed: failures.join("|") || "none",
		dispatch: 0,
		pass: failures.some((f) => f.includes("RECEIPT_WRONG_ACT")),
	})
}
{
	const notPass = receiptText.replace('"allPass": true', '"allPass": false')
	const failures = validateReceiptAdmission(notPass, baseline)
	results.push({
		id: "CTL-J06-not-pass",
		kind: "receipt",
		expectedCondition: "RECEIPT_NOT_PASS refused",
		observed: failures.join("|") || "none",
		dispatch: 0,
		pass: failures.some((f) => f.includes("RECEIPT_NOT_PASS")),
	})
}
{
	const dup = strictJsonParse('{"a": 1, "a": 2}')
	const ok = strictJsonParse('{"a": 1, "b": 2}')
	results.push({
		id: "CTL-J07-strict-json-duplicate-discriminator",
		kind: "receipt",
		expectedCondition: "duplicate key refused, distinct keys accepted",
		observed: `dup=${dup.ok ? "accepted" : dup.reason} ok=${ok.ok ? "accepted" : ok.reason}`,
		dispatch: 0,
		pass: !dup.ok && dup.reason.includes("JSON_DUPLICATE_KEY") && ok.ok,
	})
}

// ── REPORT ────────────────────────────────────────────────────────────────
const failed = results.filter((r) => !r.pass)
for (const r of results) {
	console.log(`${r.pass ? "PASS" : "FAIL"} ${r.id} kind=${r.kind} dispatch=${r.dispatch} :: ${r.observed}`)
}
console.log(`CONTROLS total=${results.length} passed=${results.length - failed.length} failed=${failed.length}`)

const receiptDirIdx = process.argv.indexOf("--receipt-dir")
if (receiptDirIdx >= 0) {
	const dir = process.argv[receiptDirIdx + 1]
	if (dir !== undefined) {
		writeFileSync(
			join(dir, "opd02c1-compiled-correspondence.controls.json"),
			`${JSON.stringify({ actId: ACT_ID, baselineOracleReceipt: baseline.receipt, results }, null, 2)}\n`,
		)
	}
}
if (failed.length > 0) process.exit(1)

