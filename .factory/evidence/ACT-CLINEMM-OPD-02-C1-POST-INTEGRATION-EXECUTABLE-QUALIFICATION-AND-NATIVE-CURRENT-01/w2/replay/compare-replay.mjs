// ACT-CLINEMM-OPD-02-C1 W2 — FRESH INDEPENDENT REPLAY comparison.
// Reads the FRESH replay receipt and the W1b baseline receipt and requires the
// SAME ordered normalized semantic rows. Volatile raw identity (the process-
// owned scratch dir) is projected through the documented scratchDir field; all
// semantic row fields must be EXACTLY equal.
import { readFileSync } from "node:fs"

const [replayPath, basePath] = process.argv.slice(2)
if (!replayPath || !basePath) {
	console.error("usage: compare-replay.mjs <replay-receipt> <w1b-receipt>")
	process.exit(2)
}
const replay = JSON.parse(readFileSync(replayPath, "utf8"))
const base = JSON.parse(readFileSync(basePath, "utf8"))

const rowKeys = ["id", "family", "expected", "bridge", "committed", "detail", "inputKey", "fieldsCompared", "fieldsPassed", "pass"]
const AC = (r) => Object.fromEntries(rowKeys.map((k) => [k, r[k] ?? null]))

const failures = []
if (replay.allPass !== true) failures.push("REPLAY_NOT_PASS")
if (replay.admissionFailures.length !== 0) failures.push("REPLAY_ADMISSION_FAILURES")
if (replay.refusalReasons.length !== 0) failures.push("REPLAY_REFUSAL_REASONS")
if (replay.dispatch !== base.dispatch) failures.push(`REPLAY_DISPATCH:${replay.dispatch}!=${base.dispatch}`)
if (JSON.stringify(replay.total) !== JSON.stringify(base.total)) failures.push("REPLAY_TOTAL_DIFFERS")
if (JSON.stringify(replay.families) !== JSON.stringify(base.families)) failures.push("REPLAY_FAMILIES_DIFFER")
if (replay.mismatches.length !== 0) failures.push("REPLAY_MISMATCHES")
if (replay.rows.length !== base.rows.length) failures.push(`REPLAY_ROW_COUNT:${replay.rows.length}!=${base.rows.length}`)

const rowDiffs = []
for (let i = 0; i < Math.min(replay.rows.length, base.rows.length); i += 1) {
	const a = AC(replay.rows[i])
	const b = AC(base.rows[i])
	if (JSON.stringify(a) !== JSON.stringify(b)) rowDiffs.push({ index: i, id: replay.rows[i].id, replay: a, baseline: b })
}
if (rowDiffs.length > 0) failures.push("REPLAY_ROWS_DIFFER")

// scratch dirs must be DISJOINT (fresh invocation, no reuse of historical raw)
if (replay.oracleReceipt.scratchDir === base.oracleReceipt.scratchDir) failures.push("REPLAY_REUSED_SCRATCH")
if (replay.oracleReceipt.modelSha256 !== base.oracleReceipt.modelSha256) failures.push("REPLAY_MODEL_SHA_DIFFERS")
if (replay.oracleReceipt.harnessSha256 !== base.oracleReceipt.harnessSha256) failures.push("REPLAY_HARNESS_SHA_DIFFERS")

console.log(
	JSON.stringify(
		{
			ok: failures.length === 0,
			failures,
			baseScratch: base.oracleReceipt.scratchDir,
			replayScratch: replay.oracleReceipt.scratchDir,
			baseArtifactSha256: base.oracleReceipt.artifactSha256,
			replayArtifactSha256: replay.oracleReceipt.artifactSha256,
			baseStdoutSha256: base.oracleReceipt.stdoutSha256,
			replayStdoutSha256: replay.oracleReceipt.stdoutSha256,
			dispatch: replay.dispatch,
			total: replay.total,
			rows: replay.rows.length,
			rowDiffs,
		},
		null,
		2,
	),
)
if (failures.length > 0) process.exit(1)
