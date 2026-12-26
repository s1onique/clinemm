/**
 * R1 independent reproduction — ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C1.
 *
 * Executes the ACTUAL production capture function with a hostile but valid-shaped
 * synthetic observation whose source identity (B) differs from the requested
 * subject (A). Expected contract: A's report keeps its independently sampled
 * report-captured anchor, but BOTH observation-derived components (task-start
 * anchor, OBS05 duration) must be unavailable, and the report must stay
 * attributed to A.
 *
 * SYNTHETIC_OBSERVATION + REAL_PRODUCTION_CODE. Not LIVE.
 */

import { captureTerminalTaskTiming } from "../../../../apps/vscode/src/sdk/task-work-ledger/terminal-task-timing"

const result = captureTerminalTaskTiming({
	subjectTaskId: "A",
	wallClock: () => 2000,
	readObservation: () => ({
		subjectTaskId: "B",
		taskStartedAtMs: 1000,
		duration: {
			taskId: "B",
			elapsedMs: 50,
			activeMs: 50,
			waitingMs: 0,
			unknownMs: 0,
			phase: "active",
			coverage: "complete",
		},
	}),
})

console.log(JSON.stringify(result))

if (result.taskStartedAt !== null || result.duration !== null) {
	console.error("R1_REPRODUCED_FOREIGN_ATTACH")
	process.exit(1)
}
console.log("R1_NOT_REPRODUCED")
process.exit(0)
