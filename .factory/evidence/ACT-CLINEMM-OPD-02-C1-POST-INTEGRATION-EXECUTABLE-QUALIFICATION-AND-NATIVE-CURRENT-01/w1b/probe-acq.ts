import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import { buildPauseAuthorityFacts } from "../../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { classifyPauseAuthority } from "../../../../apps/vscode/src/sdk/pause-authority-elm.ts"

const RT = "session-event-turn-complete-interrupted-resumable"
const S = "1798999000000_probe"
const O = "occ_probe_1"
_resetSdkAbortCauseRetention()
const rec = new ModelBehaviorTraceRecorder()
rec.setEnabled(true)
setSdkAbortCauseRecordProvider(() => rec.getRecords())
const see = (ev: "model_request_start" | "run_abort_requested" | "run_terminated") => (p: Record<string, unknown>) => {
	const stored = rec.record(ev, { sessionId: S, runId: O, modelRequestId: "req" }, p)
	observeSdkAbortCauseRecord(stored)
	captureSdkAbortCauseSnapshot(stored)
}
see("model_request_start")({})
see("run_abort_requested")({ abortOrigin: "runtime_controlled_stop", initiator: "agent_runtime", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_exhausted" })
see("run_terminated")({ status: "aborted", terminalPath: "controlled_stop", stopReason: "execution_stagnation_recovery_exhausted", stagnationTerminalOutcome: "applied", stagnationTerminalEvaluationSeq: 1 })
console.log("facts=" + JSON.stringify(buildPauseAuthorityFacts(RT, S, O, undefined)))
console.log("diag=" + JSON.stringify(classifyPauseAuthority(buildPauseAuthorityFacts(RT, S, O, undefined))))
console.log("wrongOcc=" + JSON.stringify(buildPauseAuthorityFacts(RT, S, "occ_other", undefined).evidence))
console.log("wrongSess=" + JSON.stringify(buildPauseAuthorityFacts(RT, "other_session", O, undefined).evidence))
