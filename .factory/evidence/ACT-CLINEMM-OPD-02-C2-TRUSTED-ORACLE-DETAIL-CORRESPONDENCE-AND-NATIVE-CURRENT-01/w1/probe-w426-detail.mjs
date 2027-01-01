import { resolvePauseCauseForWriter, buildPauseAuthorityFacts } from "../../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
	getSdkAbortCauseSnapshots,
} from "../../../../sdk/packages/core/dist/index.js"
import { ModelBehaviorTraceRecorder } from "../../../../sdk/packages/shared/dist/index.js"

const RT = "session-event-turn-complete-interrupted-resumable"
const S1 = "1798999000001_opd02c2_s1"
const R1 = "occ_opd02c2_1"

function retain(sessionId, runId, authority, reason) {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (event, payload) => {
		const stored = recorder.record(event, { sessionId, runId, modelRequestId: "req" }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	emit("model_request_start", {})
	emit("run_abort_requested", {
		abortOrigin: "runtime_controlled_stop",
		initiator: "agent_runtime",
		stopAuthority: authority,
		stopReason: reason,
	})
	emit("run_terminated", {
		status: "aborted",
		terminalPath: "controlled_stop",
		stopReason: reason,
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 1,
	})
}

const cases = [
	["W4-26", "runtime_hook", "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"],
	["W4-25", "runtime_hook", "twl_control_plane_bound_exhausted"],
	["W4-24", "runtime_hook", "twl_work_plane_admission_denied:work_plane_admission_denied"],
	["W4-16", "terminal_authority", "execution_stagnation_reconnaissance_continuation_exhausted"],
]

for (const [id, authority, reason] of cases) {
	_resetSdkAbortCauseRetention()
	retain(S1, R1, authority, reason)
	const snaps = getSdkAbortCauseSnapshots()
	const res = resolvePauseCauseForWriter(RT, S1, R1, undefined)
	console.log(`\n=== ${id} reason=${reason}`)
	console.log(`  snapshots=${snaps.length}`)
	const facts = buildPauseAuthorityFacts(RT, S1, R1, undefined)
	console.log(`  facts.evidence=${JSON.stringify(facts.evidence)}`)
	console.log(`  resolution.diagnosis=${JSON.stringify(res?.diagnosis)}`)
	console.log(`  resolution.detail=${JSON.stringify(res?.detail)}`)
	console.log(`  sourceOccurrence=${JSON.stringify(res?.sourceOccurrence)}`)
}
