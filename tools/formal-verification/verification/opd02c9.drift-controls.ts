/**
 * ACT-CLINEMM-OPD-02-C9 W1 — REAL BYTE-LEVEL DRIFT CONTROLS.
 *
 * RB3's guard must re-read ACTUAL bytes, not a supplied snapshot string. These
 * arms mutate real files on isolated outside-repo scratch (the runner's own
 * temp scratch) and prove the guard fires by reading the bytes back. NO tracked
 * working-tree file is ever mutated.
 *
 * Honest classification: a REAL byte-level drift witness on isolated scratch,
 * NOT a mid-invocation injected drift inside a running dispatch — the runner
 * completes before the mutation. What it proves is that the guard compares real
 * disk bytes and real sizes to the retained identity, and that a fresh re-run
 * after the scratch mutation is still GREEN.
 * SYNTHETIC_REAL, not LIVE. No production change.
 */
import { createHash } from "node:crypto"
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { c9ClosureDrift, c9ReverifyFile, captureC9Closure } from "./opd02c9.receipt-binding.ts"
import { assertC9Capability, runC9QualifyingInvocation } from "./opd02c9.trusted-invocation.ts"

const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const sha = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex")
let failures = 0
const check = (label: string, ok: boolean, detail: string): void => {
	if (!ok) failures += 1
	line(`c9drift ${label} ${ok ? "GREEN" : "RED"} ${detail}`)
}

async function main(): Promise<void> {
	const run = await runC9QualifyingInvocation()
	const cap = run.capability
	check("baseline_green", run.qualifying && assertC9Capability(cap), `verdict=${cap.verdict}`)

	// ── A1: the REAL executed transformed driver drifts on disk ───────────────
	const driverPath = cap.transportDriverPath
	const driverBefore = existsSync(driverPath) ? readFileSync(driverPath) : undefined
	check(
		"driver_real_bytes_retained",
		driverBefore !== undefined && sha(driverBefore) === cap.transportDriverSha256,
		`sha=${cap.transportDriverSha256.slice(0, 12)} bytes=${driverBefore?.length ?? -1}`,
	)
	check(
		"driver_clean_passes_guard",
		c9ReverifyFile(driverPath, cap.transportDriverSha256, cap.transportDriverBytes, "DRIFT_DRIVER").length === 0,
		"clean driver passes",
	)

	// Real mutation of the REAL driver bytes (runner scratch, outside the repo).
	appendFileSync(driverPath, "\n// c9 drift control probe\n")
	const afterMutation = readFileSync(driverPath)
	check(
		"driver_bytes_really_changed",
		sha(afterMutation) !== cap.transportDriverSha256 && afterMutation.length !== driverBefore!.length,
		`new_sha=${sha(afterMutation).slice(0, 12)} new_bytes=${afterMutation.length} was=${driverBefore!.length}`,
	)
	const driftGuard = c9ReverifyFile(driverPath, cap.transportDriverSha256, cap.transportDriverBytes, "DRIFT_DRIVER")
	check(
		"driver_drift_detected",
		driftGuard.some((f) => f.startsWith("DRIFT_DRIVER_CHANGED:")),
		`failures=${driftGuard.length} first=${driftGuard[0] ?? "none"}`,
	)

	// ── A2: the REAL compiled artifact is REPLACED keeping its own path ───────
	const artifactPath = cap.transportArtifactPath
	writeFileSync(artifactPath, readFileSync(artifactPath).toString("utf8").replace("_dafny", "_dafny "))
	const replaced = readFileSync(artifactPath)
	check(
		"artifact_replaced_same_path",
		sha(replaced) !== cap.transportArtifactSha256,
		`new_sha=${sha(replaced).slice(0, 12)} was=${cap.transportArtifactSha256.slice(0, 12)}`,
	)
	const artifactGuard = c9ReverifyFile(
		artifactPath,
		cap.transportArtifactSha256,
		cap.transportArtifactBytes,
		"DRIFT_ARTIFACT",
	)
	check(
		"artifact_replacement_detected",
		artifactGuard.some((f) => f.startsWith("DRIFT_ARTIFACT_CHANGED:")),
		`failures=${artifactGuard.length} first=${artifactGuard[0] ?? "none"}`,
	)

	// ── A3: a bound file DISAPPEARS from disk ────────────────────────────────
	rmSync(artifactPath, { force: true })
	const goneGuard = c9ReverifyFile(
		artifactPath,
		cap.transportArtifactSha256,
		cap.transportArtifactBytes,
		"DRIFT_ARTIFACT",
	)
	check(
		"artifact_disappearance_detected",
		goneGuard.some((f) => f.startsWith("DRIFT_ARTIFACT_DISAPPEARED:")),
		`failures=${goneGuard.length} first=${goneGuard[0] ?? "none"}`,
	)

	// ── A4: closure drift — a REAL snapshot vs a REAL live capture ────────────
	const snapshot = captureC9Closure()
	check(
		"closure_self_consistent",
		c9ClosureDrift(snapshot, captureC9Closure()).length === 0,
		`closure_files=${snapshot.length}`,
	)
	const drifted = snapshot.map((c, i) => (i === 0 ? { ...c, sha256: sha(`${c.sha256}:drift`) } : c))
	const driftReport = c9ClosureDrift(drifted, captureC9Closure())
	check(
		"closure_drift_detected",
		driftReport.some((f) => f.startsWith("C9_CLOSURE_DRIFT:")),
		`failures=${driftReport.length} first=${driftReport[0] ?? "none"}`,
	)
	const absent = snapshot.map((c, i) => (i === 1 ? { ...c, sha256: "ABSENT" } : c))
	check(
		"closure_absence_detected",
		c9ClosureDrift(absent, captureC9Closure()).some((f) => f.startsWith("C9_CLOSURE_FILE_ABSENT:")),
		"absent closure member refused",
	)

	// ── A5: a fresh re-run on the SAME tracked subject is still GREEN ────────
	const rerun = await runC9QualifyingInvocation()
	check(
		"fresh_rerun_still_green_after_scratch_mutation",
		rerun.qualifying && rerun.capability.verdict === "ADMITTED_GREEN",
		`verdict=${rerun.capability.verdict} compared_rows=${rerun.capability.comparedRows}`,
	)
	check(
		"fresh_rerun_semantics_unchanged",
		rerun.capability.observedRawSha256 === cap.observedRawSha256,
		`observed_raw_sha=${rerun.capability.observedRawSha256.slice(0, 12)}`,
	)
	check(
		"tracked_closure_unmutated",
		c9ClosureDrift(captureC9Closure(), captureC9Closure()).length === 0,
		`tracked closure still ${captureC9Closure().length} members`,
	)

	line(`c9drift_FAILURES=${failures}`)
	line(`c9drift_ALL_PASS=${failures === 0}`)
	if (failures !== 0) process.exit(1)
}

if (import.meta.main) await main()