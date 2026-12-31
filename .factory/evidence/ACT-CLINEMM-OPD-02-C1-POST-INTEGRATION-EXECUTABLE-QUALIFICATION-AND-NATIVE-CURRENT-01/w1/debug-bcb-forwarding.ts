/**
 * W1a debug probe (ACT-owned scratch): observe what the REAL coordinator
 * forwards to setTurnPhase when a completion attempt is held by each hold
 * conjunct. Read-only against production code; no production byte changes.
 */
import { MessageIdMinter } from "../../../../apps/vscode/src/sdk/message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../../../../apps/vscode/src/sdk/message-translator"
import { SdkSessionEventCoordinator } from "../../../../apps/vscode/src/sdk/sdk-session-event-coordinator"
import { resolvePauseCauseForWriter } from "../../../../apps/vscode/src/sdk/turn-abort-origin"
import { TurnStateTracker } from "../../../../apps/vscode/src/sdk/turn-state-tracker"

const SESSION_ID = "1798900000000_opd02c1bcb"
const TASK_ID = "conv_opd02c1_bcb_task"

async function probe(label: string, providers: { count: number; ids: string[]; owner: boolean }) {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, occ, holdReason) =>
		resolvePauseCauseForWriter(writerId, SESSION_ID, occ, holdReason),
	)
	const translatorState = new MessageTranslatorState(minter)
	const forwarded: Array<{ phase: string; writerId?: string; holdReason?: string }> = []
	let running = false
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: () => {},
				startResult: { sessionId: SESSION_ID },
				isRunning: running,
			}),
			setRunning: (next: boolean) => {
				running = next
			},
		},
		messages: { appendAndEmit: () => {} },
		taskHistory: { updateTaskUsage: () => {} },
		getTask: () => ({ taskId: TASK_ID }),
		postStateToWebview: async () => {},
		setTurnPhase: (phase, anchorTs, writerId, occ, holdReason) => {
			forwarded.push({ phase, writerId, holdReason })
			tracker.setWithWriter(phase, anchorTs, {
				writerId: writerId ?? "unknown-legacy-writer",
				taskId: SESSION_ID,
				epoch: minter.epoch,
				...(occ !== undefined ? { interruptionOccurrence: occ } : {}),
				...(holdReason !== undefined ? { holdReason } : {}),
			})
		},
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "probe" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => providers.owner,
		getUnconsumedOwnedTerminalResultCount: () => providers.count,
		getUnconsumedOwnedTerminalJobIds: () => providers.ids,
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
		liveTools: () => ["run_commands", "command_status"],
	} as never)

	tracker.setWithWriter("streaming", undefined, { writerId: "task-start-init-task" as never })
	translatorState.setAttemptCompletionSeen()
	translatorState.setTerminalResponseCommittedThisTurn()
	await coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: SESSION_ID, event: { type: "done", reason: "aborted", text: "", iterations: 1 } },
	} as never)

	console.log(
		`[${label}] forwarded=${JSON.stringify(forwarded)} phase=${tracker.currentPhase} writer=${tracker.currentWriterId} cause=${tracker.get().pauseReason?.cause} diagnosis=${JSON.stringify(tracker.get().pauseReason?.diagnosis)}`,
	)
}

await probe("held_obligation", { count: 2, ids: ["cmd_a", "cmd_b"], owner: false })
await probe("owner_still_running", { count: 0, ids: [], owner: true })
await probe("none", { count: 0, ids: [], owner: false })
