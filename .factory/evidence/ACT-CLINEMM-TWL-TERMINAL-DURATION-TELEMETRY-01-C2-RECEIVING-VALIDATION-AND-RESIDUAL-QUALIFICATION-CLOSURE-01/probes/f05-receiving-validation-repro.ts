/**
 * F05 independent reproduction — ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C2.
 *
 * Executes the ACTUAL production receiving seam
 * (`bindTaskTimingToSubject` -> `buildTerminalTelemetryReport`) with a
 * same-subject, type-shaped observation whose duration is (a) arithmetically
 * inconsistent and (b) missing while claimed available.
 *
 * Contract: an admitted same-subject observation must be VALUE-validated at the
 * receiving boundary. Nonconserving numbers must never be published as
 * accounting, and a malformed shape must never throw during rendering.
 *
 * SYNTHETIC_OBSERVATION + REAL_PRODUCTION_CODE. Not LIVE.
 */

import { bindTaskTimingToSubject } from "../../../../apps/vscode/src/sdk/task-work-ledger/terminal-task-timing"
import { buildTerminalTelemetryReport } from "../../../../apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report"

let failures = 0

// --- Probe 1: same-subject, nonconserving duration (elapsed 1 != 2 + 0 + 0) ---
const bad = {
	scope: "task",
	taskId: "A",
	taskStartedAt: null,
	reportCapturedAt: null,
	durationAvailability: "available",
	duration: {
		elapsedMs: 1,
		activeMs: 2,
		waitingMs: 0,
		unknownMs: 0,
		coverage: "complete",
	},
}
const report1 = buildTerminalTelemetryReport(
	{ kind: "unavailable", reason: "test" },
	"failed",
	bindTaskTimingToSubject("A", bad as never),
)
console.log(JSON.stringify(report1?.taskTiming))
console.log(report1?.markdown)
if (report1?.taskTiming?.duration !== null) {
	console.error("F05_R3a_REPRODUCED_NONCONSERVING_DURATION_ADMITTED")
	failures += 1
}

// --- Probe 2: same-subject, claimed-available duration MISSING ---
const missing = {
	scope: "task",
	taskId: "A",
	taskStartedAt: null,
	reportCapturedAt: null,
	durationAvailability: "available",
}
try {
	const report2 = buildTerminalTelemetryReport(
		{ kind: "unavailable", reason: "test" },
		"failed",
		bindTaskTimingToSubject("A", missing as never),
	)
	console.log(JSON.stringify(report2?.taskTiming))
	if (report2?.taskTiming?.duration !== null) {
		console.error("F05_R3b_REPRODUCED_MISSING_DURATION_ADMITTED")
		failures += 1
	}
} catch (error) {
	console.error(`F05_R3b_REPRODUCED_RENDERING_THROW: ${(error as Error).message}`)
	failures += 1
}

process.exit(failures === 0 ? 0 : 1)
