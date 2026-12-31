import { buildPauseAuthorityFacts } from "../../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { classifyPauseAuthority, decodePauseAuthorityOutbound } from "../../../../apps/vscode/src/sdk/pause-authority-elm.ts"
import { selectSelectedPauseReason } from "../../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
import { MessageIdMinter } from "../../../../apps/vscode/src/sdk/message-id-minter.ts"
import { TurnStateTracker } from "../../../../apps/vscode/src/sdk/turn-state-tracker.ts"
console.log("imports_ok")
const f = buildPauseAuthorityFacts("session-event-turn-complete-interrupted-resumable", "sess_probe", "occ_probe", undefined)
console.log("facts=" + JSON.stringify(f))
console.log("decode=" + JSON.stringify(decodePauseAuthorityOutbound({ kind: "nope" }, "req1")))
const t = new TurnStateTracker(new MessageIdMinter())
t.setWithWriter("resumable", undefined, { writerId: "controller-cancel-task", taskId: "t", epoch: 1 })
console.log("resumable_reason=" + JSON.stringify(selectSelectedPauseReason(t.get(), undefined)))
t.setWithWriter("completed", undefined, { writerId: "controller-cancel-task" })
console.log("after_completed_reason=" + JSON.stringify(selectSelectedPauseReason(t.get(), undefined)))
