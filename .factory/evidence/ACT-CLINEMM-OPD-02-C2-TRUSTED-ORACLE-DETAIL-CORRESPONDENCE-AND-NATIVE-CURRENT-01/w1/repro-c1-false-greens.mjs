/**
 * ACT-CLINEMM-OPD-02-C2 (W1a) — REPRODUCE THE THREE FALSE-GREEN CONTROLS
 * against the FROZEN C1 comparator, from the preserved historical C1 fixture.
 *
 * The historical C1 receipt / raw oracle are used as FIXTURE ONLY. Nothing is
 * written to the C1 evidence directory.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..", "..")
const C1 = join(
	REPO,
	".factory/evidence/ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01/w1b",
)
const C1_MODULE = join(
	REPO,
	"tools/formal-verification/verification/opd02c1.compiled-correspondence.ts",
)

const { admitAndCompare, parseOracleRows } = await import(C1_MODULE)

const sha256 = (b) => createHash("sha256").update(b).digest("hex")
const raw0 = readFileSync(join(C1, "opd02c1-compiled-correspondence.raw-oracle.txt"), "utf8")
const receipt0 = JSON.parse(readFileSync(join(C1, "opd02c1-compiled-correspondence.receipt.json"), "utf8"))
// The ADMITTED parsed rows come from the preserved REAL raw oracle bytes — not
// from the receipt's comparison rows (those are RowComparison, not OracleRow).
const parsed0 = parseOracleRows(raw0)
if (!parsed0.ok) throw new Error(`fixture reparse failed: ${parsed0.reason}`)
const baseRows = parsed0.rows

const baseRun = () => ({
	receipt: JSON.parse(JSON.stringify(receipt0.oracleReceipt)),
	rawStdout: raw0,
	rows: baseRows,
})

const out = []
const rec = (name, run, extra = {}) => {
	const { admissionFailures, comparison } = admitAndCompare(run)
	const row = {
		control: name,
		admissionFailures,
		dispatch: comparison.dispatch,
		ok: comparison.ok,
		rowsPassed: comparison.total.passed,
		rowsRequired: comparison.total.required,
		fieldsCompared: comparison.total.fieldsCompared,
		fieldsPassed: comparison.total.fieldsPassed,
		mismatches: comparison.mismatches.length,
		...extra,
	}
	out.push(row)
	console.log(JSON.stringify(row))
}

// ── BASELINE (historical fixture, on its own terms) ────────────────────────
rec("FIXTURE_BASELINE_HISTORICAL", baseRun())

// ── R1: nonexistent executable paths with coherent recorded metadata ───────
{
	const run = baseRun()
	run.receipt.harnessPath = "/definitely/absent/opd02c1.compiled-oracle.harness.dfy"
	run.receipt.modelPath = "/definitely/absent/opd02.pause-authority.dfy"
	run.receipt.artifactPath = "/definitely/absent/harness.js"
	rec("R1_NONEXISTENT_EXECUTABLE_PATHS", run, {
		absentPaths: [run.receipt.harnessPath, run.receipt.modelPath, run.receipt.artifactPath],
		recordedArtifactSha256: run.receipt.artifactSha256,
		recordedArtifactSize: run.receipt.artifactSize,
	})
}

// ── R2: raw-vs-parsed divergence (raw mutated, parsed rows unchanged) ──────
{
	const run = baseRun()
	const mutatedRaw = raw0.replace(
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\t",
		"ROW\tW4-16-rt-reconnaissance\tcaused:mode_switch\t",
	)
	if (mutatedRaw === raw0) throw new Error("R2 mutation did not apply")
	run.rawStdout = mutatedRaw
	rec("R2_RAW_PARSED_DIVERGENCE", run, {
		rawSha256Before: sha256(raw0),
		rawSha256After: sha256(mutatedRaw),
	})
}

// ── R2b: SAME raw-vs-parsed divergence with a COHERENT rehash ──────────────
{
	const run = baseRun()
	const mutatedRaw = raw0.replace(
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\t",
		"ROW\tW4-16-rt-reconnaissance\tcaused:mode_switch\t",
	)
	run.rawStdout = mutatedRaw
	run.receipt.stdoutSha256 = sha256(mutatedRaw)
	rec("R2B_RAW_PARSED_DIVERGENCE_COHERENT_REHASH", run, {
		rawSha256Before: sha256(raw0),
		rawSha256After: sha256(mutatedRaw),
		coherentStdoutDigest: run.receipt.stdoutSha256,
	})
}

// ── R3: E9 detail collapse with a coherent rehash + reparsed rows ──────────
{
	const run = baseRun()
	const mutatedRaw = raw0.replace(
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tstagnation_reconnaissance\t",
		"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\tstagnation_recovery\t",
	)
	if (mutatedRaw === raw0) throw new Error("R3 mutation did not apply")
	const reparsed = parseOracleRows(mutatedRaw)
	if (!reparsed.ok) throw new Error(`R3 reparse failed: ${reparsed.reason}`)
	run.rawStdout = mutatedRaw
	run.rows = reparsed.rows
	run.receipt.stdoutSha256 = sha256(mutatedRaw)
	rec("R3_E9_DETAIL_COLLAPSE", run, {
		rawSha256Before: sha256(raw0),
		rawSha256After: sha256(mutatedRaw),
		reparsedRowCount: reparsed.rows.length,
		w416Detail: reparsed.rows.find((r) => r.id === "W4-16-rt-reconnaissance")?.detail,
	})
}

// ── R3b: input-key alteration with unchanged diagnosis ────────────────────
{
	const run = baseRun()
	const mutatedRaw = raw0.replace(
		/ROW\tW4-15-rt-stagnation-recovery\tcaused:execution_stagnation_exhausted\tstagnation_recovery\twriter=session-event-turn-complete-interrupted-resumable;hold=absent_or_unknown;ev=unique\(terminalStatus=aborted,terminalOutcome=applied,abortOrigin=runtime_controlled_stop,stopAuthority=terminal_authority,stopReason=execution_stagnation_recovery_exhausted\)/,
		"ROW\tW4-15-rt-stagnation-recovery\tcaused:execution_stagnation_exhausted\tstagnation_recovery\twriter=session-event-turn-complete-interrupted-resumable;hold=absent_or_unknown;ev=unique(terminalStatus=aborted,terminalOutcome=applied,abortOrigin=runtime_controlled_stop,stopAuthority=terminal_authority,stopReason=operator_cancellation)",
	)
	if (mutatedRaw === raw0) throw new Error("R3b mutation did not apply")
	const reparsed = parseOracleRows(mutatedRaw)
	if (!reparsed.ok) throw new Error(`R3b reparse failed: ${reparsed.reason}`)
	run.rawStdout = mutatedRaw
	run.rows = reparsed.rows
	run.receipt.stdoutSha256 = sha256(mutatedRaw)
	rec("R3B_INPUT_KEY_ALTERATION_UNCHANGED_DIAGNOSIS", run, {
		rawSha256After: sha256(mutatedRaw),
		w415InputKey: reparsed.rows.find((r) => r.id === "W4-15-rt-stagnation-recovery")?.inputKey,
	})
}

const path = join(HERE, "repro-c1-false-greens.result.json")
const { writeFileSync } = await import("node:fs")
writeFileSync(path, `${JSON.stringify({ controls: out }, null, 2)}\n`)
console.log(`RESULT=${path}`)
