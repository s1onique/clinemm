import { CLINE_ACCOUNT_AUTH_ERROR_MESSAGE } from "@shared/ClineAccount"
import type { ClineMessage, TurnPhase } from "@shared/ExtensionMessage"
import type { Mode } from "@shared/storage/types"
import type { ClineAskResponse } from "@shared/WebviewMessage"
import type { StateManager } from "@/core/storage/StateManager"
import { Logger } from "@/shared/services/Logger"
import { isBoundApprovalDecisionResponse } from "./approval-request-identity"
import type { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import type { SdkMessageCoordinator } from "./sdk-message-coordinator"
import type { SdkSessionConfigBuilder } from "./sdk-session-config-builder"
import type { SdkSessionLifecycle } from "./sdk-session-lifecycle"
import type { SdkTaskHistory } from "./sdk-task-history"
import { prepareTaskResumeStartInput } from "./sdk-task-resume"
import type { SdkSessionHost } from "./session-host"
import type { TaskProxy } from "./task-proxy"
import { establishResumedActivationBaseline } from "./task-work-ledger/session-host"
import type { VscodeSessionHost } from "./vscode-session-host"

type StartInput = Parameters<VscodeSessionHost["start"]>[0]
type SessionConfig = Awaited<ReturnType<SdkSessionConfigBuilder["build"]>>

/**
 * Sent when the user resumes a task without typing anything: a turn cannot
 * start without a prompt, so the Resume button needs a synthetic one. Never
 * include the original task text here — the model treats it as new
 * instructions and redoes already-completed work (#12975). Hidden from the
 * transcript by isSyntheticUserPrompt via the [TASK RESUMPTION] prefix.
 */
const TASK_RESUMPTION_PROMPT = "[TASK RESUMPTION] Please continue where you left off."

export interface SdkFollowupCoordinatorOptions {
	stateManager: StateManager
	interactions: SdkInteractionCoordinator
	sessions: SdkSessionLifecycle
	messages: SdkMessageCoordinator
	taskHistory: SdkTaskHistory
	sessionConfigBuilder: SdkSessionConfigBuilder
	getTask: () => TaskProxy | undefined
	createTempSessionHost: () => Promise<SdkSessionHost>
	getWorkspaceRoot: () => Promise<string>
	loadInitialMessages: (sessionHost: SdkSessionHost, taskId: string) => Promise<unknown[] | undefined>
	buildStartSessionInput: (config: SessionConfig, input: { cwd: string; mode: Mode }) => StartInput
	resolveContextMentions: (text: string) => Promise<string>
	isClineManagedProviderActive: () => boolean
	emitClineAuthError: () => void
	resetMessageTranslator: () => void
	postStateToWebview: () => Promise<void>
	/** Serializes transcript preparation and session start with rebuilds and displayed-task compaction. */
	runExclusive: (operation: () => Promise<void>) => Promise<void>
	/**
	 * Called when resuming a task fails. askResponse moved the turn phase to
	 * streaming before delegating here, so the failure must move it to a
	 * terminal phase or the footer stays stuck on Thinking/Cancel.
	 */
	onResumeFailed: () => void
	/**
	 * Called when a follow-up ends without starting a turn (the displayed task
	 * changed, or no session could be chosen). Settles the streaming phase that
	 * askResponse pre-set, for the same reason as onResumeFailed.
	 */
	onFollowUpAbandoned: () => void
	/**
	 * ACT-CLINEMM-FOLLOWUP-RESUME-SUBSCRIPTION-PARITY01-CORRECTION02:
	 * Called after a successful `sessions.startNewSession(...)` in the
	 * follow-up resume seam. The VS Code-side adapter (SdkController)
	 * uses this to re-bind the canonical runtime-event subscription
	 * to the newly-active `sdkHost/sessionId`, closing the
	 * D2c_PATH_ASYMMETRY (the follow-up resume path previously
	 * bypassed `attachCanonicalRuntimeEventSubscription`, leaving the
	 * canonical subscription's listener pool bound to the
	 * OLD `SessionRuntime` instance — events from the new agent
	 * were lost).
	 *
	 * Called exactly once per successful follow-up resume (the
	 * supersession guards in `resumeSessionFromTask` already handle
	 * any non-started outcome via `endStartedResume` +
	 * `abandonFollowUp`).
	 *
	 * The coordinator passes the **resumed session id** (the
	 * `startResult.sessionId` reported by the lifecycle). The
	 * controller decides whether to re-attach by comparing it
	 * against the currently-active session id AT CALL TIME — if the
	 * active session has changed between the `startNewSession`
	 * resolution and the callback firing, the controller skips the
	 * re-attach (a different user intent owns the active session).
	 */
	onCanonicalRuntimeRebind?: (resumedSessionId: string) => void
	/**
	 * ACT-CLINEMM-OPD-01-C9-C2 — TRUSTED SAME-TASK RESUME/FOLLOW-UP ACTIVATION
	 * BOUNDARY.
	 *
	 * `continueIdleSession` (in-place same-task continuation) and
	 * `resumeSessionFromTask` (history-rebuild same-task resume) are genuine
	 * activation producers for a same-logical-task successor run. Like
	 * `SdkTaskStartCoordinator.initTask`/`reinitExistingTaskFromId` (C9), they
	 * dispatch the first prompt directly (`fireAndForgetSend`) and never emit
	 * `pending_prompt_submitted`. Without an accepted-owner supersession the
	 * predecessor run's `acceptedOwnerRunId` survived, so the successor's own
	 * independent `iteration_start` could not bind and its authentic terminal
	 * was rejected at the admission fence, stranding the phase in `streaming`
	 * (the incident post-terminal Working).
	 *
	 * The host wires this to the session-event coordinator's
	 * `notifyTrustedTaskActivation()`. It is called EXACTLY ONCE per admitted
	 * activation, at a safe synchronous boundary AFTER all current-operation
	 * identity checks and BEFORE `fireAndForgetSend` can emit the successor's
	 * independent start.
	 */
	onTrustedTaskActivation?: () => void
}

export class SdkFollowupCoordinator {
	constructor(private readonly options: SdkFollowupCoordinatorOptions) {}

	async askResponse(
		prompt?: string,
		images?: string[],
		files?: string[],
		askResponse?: ClineAskResponse,
		turnPhaseAtSubmit?: TurnPhase,
		approvalRequestId?: string,
	): Promise<void> {
		if (this.options.interactions.resolvePendingToolApproval(prompt, askResponse, images, files, approvalRequestId)) {
			return
		}

		// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 (F03b): a bound approval decision
		// whose identity did not settle the live pending command approval
		// (no pending slot, or stale/foreign after settlement) is consumed as a
		// no-op here. It must NOT fall through into ask-question settlement,
		// follow-up queueing or resume — that would reinterpret a stale
		// decision as fresh authority over an unrelated route.
		if (isBoundApprovalDecisionResponse(askResponse, approvalRequestId)) {
			Logger.warn(
				`[SdkController] Refusing unbound approval decision response (responseType=${askResponse}); no matching pending approval; handled no-op`,
			)
			return
		}

		if (this.options.interactions.resolvePendingAskQuestion(prompt, images, files)) {
			return
		}

		const activeSession = this.options.sessions.getActiveSession()
		const task = this.options.getTask()
		const submittedDuringActiveTurn = turnPhaseAtSubmit === "streaming" || turnPhaseAtSubmit === "awaiting_approval"
		if (activeSession && (activeSession.isRunning || submittedDuringActiveTurn)) {
			await this.queueToActiveSession(activeSession, task?.taskId, prompt, images, files)
			return
		}

		await this.options.runExclusive(async () => {
			// Task navigation and follow-up selection share this rebuild boundary.
			// Still recheck logical identity because navigation may have completed
			// before this operation acquired the boundary.
			// Compare by taskId: reloading the same task allocates a new TaskProxy,
			// and the user's follow-up should survive that.
			if (task && this.options.getTask()?.taskId !== task.taskId) {
				await this.abandonFollowUp(
					`askResponse: Task changed while waiting to resume ${task.taskId}; cancelling follow-up`,
				)
				return
			}

			const currentSession = this.options.sessions.getActiveSession()
			if (currentSession && (currentSession.isRunning || submittedDuringActiveTurn)) {
				await this.queueToActiveSession(currentSession, task?.taskId, prompt, images, files)
				return
			}

			// Stopping a turn keeps the session alive, so a matching idle
			// session is continued in place — mirroring the CLI, which reuses
			// the live session after an abort. Rebuilding from task history is
			// reserved for tasks without a live session (opened from history,
			// extension host reload).
			if (currentSession && (!task || currentSession.sessionId === task.taskId)) {
				await this.continueIdleSession(currentSession, prompt, images, files)
				return
			}

			if (task) {
				Logger.log(`[SdkController] askResponse: Resuming task ${task.taskId} before follow-up`)
				await this.tryResumeSessionFromTask(task, prompt, images, files)
				return
			}

			Logger.error("[SdkController] askResponse: No active session")
			await this.abandonFollowUp("askResponse: No active session to receive the follow-up")
		})
	}

	/** Queue a follow-up onto a session whose turn is still running. */
	private async queueToActiveSession(
		activeSession: NonNullable<ReturnType<SdkSessionLifecycle["getActiveSession"]>>,
		displayedTaskId: string | undefined,
		prompt?: string,
		images?: string[],
		files?: string[],
	): Promise<void> {
		const { sessionId } = activeSession
		Logger.log(`[SdkController] Session is running - queuing follow-up message for session: ${sessionId}`)

		// The submitted turn phase is authoritative when the lifecycle flag is
		// briefly stale. Keep passive rebuilds behind the active turn while mention
		// resolution runs. Core owns the queue: it shows the prompt in the webview
		// at once, and a later session rebuild carries the queue over.
		this.options.sessions.setRunning(true)
		const resolvedPrompt = prompt ? await this.options.resolveContextMentions(prompt) : ""
		if (displayedTaskId && this.options.getTask()?.taskId !== displayedTaskId) {
			await this.abandonFollowUp(`Task changed while resolving a follow-up for ${displayedTaskId}; cancelling follow-up`)
			return
		}

		const currentSession = this.options.sessions.getActiveSession()
		if (!currentSession || (displayedTaskId && currentSession.sessionId !== displayedTaskId)) {
			await this.abandonFollowUp("askResponse: Session ended before the follow-up could be queued")
			return
		}
		this.options.sessions.fireAndForgetSend(
			currentSession.sdkHost,
			currentSession.sessionId,
			resolvedPrompt,
			images,
			files,
			"queue",
		)
	}

	/**
	 * Continue a live idle session in place instead of tearing it down and
	 * rebuilding it from task history. A bare resume (no user content) sends
	 * the synthetic resumption prompt without echoing a user bubble;
	 * user-provided content is echoed and sent as-is. If the session's abort
	 * is still settling, the runtime auto-queues the send and drains it once
	 * the abort completes.
	 */
	private async continueIdleSession(
		activeSession: NonNullable<ReturnType<SdkSessionLifecycle["getActiveSession"]>>,
		prompt?: string,
		images?: string[],
		files?: string[],
	): Promise<void> {
		const { sdkHost, sessionId } = activeSession
		Logger.log(`[SdkController] Continuing idle session for follow-up: ${sessionId}`)

		// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (R1) — the resumed run is a
		// NEW execution activation, so the PREVIOUS episode's scheduling
		// exhaustion must not refuse its first model request.
		//
		// This is reached ONLY from the explicit operator Resume gesture (the
		// `resume_task` / `resume_completed_task` ask), never from an automatic
		// retry after an arbitrary abort. It re-establishes the EXISTING
		// activation baseline: no ledger reset, no fabricated progress, no
		// allocation renewal and no work-plane bypass — the resumed run still
		// faces the ordinary admission decision and still gets only ONE
		// permitted continuation attempt for its own episode.
		establishResumedActivationBaseline(sessionId)

		this.options.sessions.setRunning(true)
		// Bump the epoch before echoing the bubble, as resumeSessionFromTask does.
		// Echoed first, the bubble would carry the old epoch while a state snapshot
		// built moments later carries the new one; that snapshot replaces the
		// webview transcript wholesale, and the bubble's stale-epoch copies are
		// then dropped for good.
		this.options.resetMessageTranslator()
		if (prompt?.trim() || images?.length || files?.length) {
			this.emitUserFeedback(sessionId, prompt, images, files)
		}

		const effectivePrompt = prompt?.trim() || TASK_RESUMPTION_PROMPT
		const resolvedPrompt = await this.options.resolveContextMentions(effectivePrompt)

		// ACT-CLINEMM-OPD-01-C9-C2 — CURRENT-OPERATION IDENTITY FENCE.
		//
		// Mention resolution above is an async gap. A newer user intent may have
		// replaced the active session or displayed task while it ran; an
		// abandoned/superseded resume must NOT transfer accepted-owner authority
		// and must NOT dispatch a successor into the replacement. Compare the
		// live active session object identity (a replacement is a distinct
		// object even when a rebuild reuses the same session id) and the
		// displayed task id (a reload allocates a new TaskProxy but keeps the
		// same taskId).
		const liveSession = this.options.sessions.getActiveSession()
		const liveTask = this.options.getTask()
		if (liveSession !== activeSession || (liveTask !== undefined && liveTask.taskId !== sessionId)) {
			await this.abandonFollowUp(
				`askResponse: Resume target changed while resolving mentions for ${sessionId}; cancelling follow-up`,
			)
			return
		}

		// ACT-CLINEMM-OPD-01-C9-C2 — TRUSTED SAME-TASK RESUME ACTIVATION BOUNDARY.
		//
		// This is a genuine new same-task activation: it dispatches a successor
		// run directly (`fireAndForgetSend`) and never emits
		// `pending_prompt_submitted`. Supersede the predecessor accepted-owner
		// authority BEFORE the successor's own independently identified
		// `iteration_start` can bind (and synchronously with the dispatch below,
		// so no async gap lets an abandoned operation reclaim ownership). Without
		// this the predecessor owner survived and rejected the successor's
		// authentic terminal at the admission fence (the incident defect).
		this.options.onTrustedTaskActivation?.()
		this.options.sessions.fireAndForgetSend(sdkHost, sessionId, resolvedPrompt, images, files)
	}

	private async tryResumeSessionFromTask(task: TaskProxy, prompt?: string, images?: string[], files?: string[]): Promise<void> {
		try {
			await this.resumeSessionFromTask(task, prompt, images, files)
		} catch (error) {
			if (this.options.getTask()?.taskId !== task.taskId) {
				// Settle the pre-set streaming phase, but do not emit the stale
				// failure into the newly displayed task's transcript.
				await this.abandonFollowUp(`Suppressing resume failure for task no longer displayed: ${task.taskId}`)
				return
			}
			Logger.error("[SdkController] Failed to resume session from task:", error)

			const errorMsg = error instanceof Error ? error.message : String(error)
			const isClineAuth =
				this.options.isClineManagedProviderActive() &&
				(errorMsg.includes(CLINE_ACCOUNT_AUTH_ERROR_MESSAGE) ||
					errorMsg.toLowerCase().includes("missing api key") ||
					errorMsg.toLowerCase().includes("unauthorized"))

			if (isClineAuth) {
				this.options.emitClineAuthError()
			} else {
				this.options.messages.emitSessionEvents(
					[
						{
							ts: Date.now(),
							type: "say",
							say: "error",
							text: `Failed to resume task: ${errorMsg}`,
							partial: false,
						},
					],
					{ type: "status", payload: { sessionId: task.taskId, status: "error" } },
				)
			}
			this.options.onResumeFailed()
			await this.options.postStateToWebview()
		}
	}

	private async resumeSessionFromTask(task: TaskProxy, prompt?: string, images?: string[], files?: string[]): Promise<void> {
		const taskId = task.taskId
		Logger.log(`[SdkController] Resuming session from task: ${taskId}`)

		const historyItem = await this.options.taskHistory.findHistoryItem(taskId)
		const resumeStart = await prepareTaskResumeStartInput(this.options, taskId)
		// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (R1) — the rebuilt-from-
		// history resume is an EXPLICIT operator Resume gesture too, so the
		// PREVIOUS episode's scheduling exhaustion must not refuse its first
		// model request. Same authority and same conservation as the live-
		// session path: no ledger reset, no fabricated progress, no allocation
		// renewal, no work-plane bypass.
		establishResumedActivationBaseline(taskId)
		// Targeting checks below compare by taskId (logical identity): reloading
		// the same task allocates a new TaskProxy and must not cancel the
		// follow-up. Cleanup (endStartedResume) uses object identity instead.
		if (this.options.getTask()?.taskId !== taskId) {
			await this.abandonFollowUp(`Task changed before resume start for ${taskId}; cancelling follow-up`)
			return
		}

		Logger.log(`[SdkController] Resuming with ${resumeStart.initialMessages?.length ?? 0} initial messages`)

		const startOutcome = await this.options.sessions.startNewSession({
			...resumeStart,
			interactive: true,
		})

		// The fork's session-lifecycle authority reports supersession
		// explicitly (the start was aborted because a newer intent won).
		// A superseded resume has no usable session — abandon the follow-up.
		if (startOutcome.status === "superseded") {
			await this.abandonFollowUp(`Resume start superseded for ${taskId}; cancelled follow-up`)
			return
		}
		const { startResult, sdkHost } = startOutcome

		if (this.options.getTask()?.taskId !== taskId) {
			await this.endStartedResume(sdkHost, startResult.sessionId)
			await this.abandonFollowUp(`Task changed during resume start for ${taskId}; cancelled follow-up`)
			return
		}

		// ACT-CLINEMM-FOLLOWUP-RESUME-SUBSCRIPTION-PARITY01-CORRECTION02:
		// Re-bind the canonical runtime-event subscription to the
		// newly-active session. Without this, the canonical subscription's
		// listener pool remains bound to the OLD `SessionRuntime` (which
		// was disposed by `sessions.startNewSession`'s internal
		// `endActiveSession("startNewSession")`), so canonical events
		// from the new agent are lost.
		//
		// The coordinator passes the RESUMED session id reported by the
		// lifecycle. The controller's callback body is the identity
		// fence: it only re-attaches if `sessions.getActiveSession()` at
		// call time still matches `startResult.sessionId`. If a newer
		// user intent has superseded this follow-up resume between the
		// `await startNewSession(...)` boundary and this callback
		// firing, the active session id will NOT match and the rebind is
		// skipped (the new intent's session owns the active slot).
		//
		// The earlier "superseded branch" + "no-arg callback" shape was
		// removed in CORRECTION02: the no-token `startNewSession`
		// overload this coordinator calls is typed as returning
		// `status: "started"` only — the speculative `superseded`
		// branch was statically unreachable on the production contract,
		// and the "bind whoever is currently active" no-arg contract
		// could re-attach a stale rebind to the wrong session under
		// any future concurrent-replacement path.
		//
		// Called exactly once per successful follow-up resume that
		// passes the task-identity guard above.
		this.options.onCanonicalRuntimeRebind?.(startResult.sessionId)

		try {
			if (historyItem) {
				historyItem.ts = Date.now()
				historyItem.modelId = resumeStart.config.modelId
				await this.options.taskHistory.updateTaskHistoryItem(historyItem)
				if (this.options.getTask()?.taskId !== taskId) {
					await this.endStartedResume(sdkHost, startResult.sessionId)
					await this.abandonFollowUp(`Task changed while updating history for ${taskId}; cancelled follow-up`)
					return
				}
			}

			const effectivePrompt = prompt?.trim() || TASK_RESUMPTION_PROMPT
			const resolvedPrompt = await this.options.resolveContextMentions(effectivePrompt)
			if (this.options.getTask()?.taskId !== taskId) {
				await this.endStartedResume(sdkHost, startResult.sessionId)
				await this.abandonFollowUp(`Task changed while resolving mentions for ${taskId}; cancelled follow-up`)
				return
			}

			if (task.taskId !== startResult.sessionId) {
				task.taskId = startResult.sessionId
			}
			this.options.resetMessageTranslator()

			// Echo whenever the user supplied content, including attachment-only
			// resumes, and include the attachments in the bubble. This also keeps the
			// visible transcript aligned with SDK history for edit/regenerate ordinal
			// mapping: a resumption prompt carrying user attachments is counted as a
			// visible user message, a bare resumption prompt is not.
			if (prompt?.trim() || images?.length || files?.length) {
				this.emitUserFeedback(startResult.sessionId, prompt, images, files)
			}

			await this.options.postStateToWebview()
			// Compare against the original taskId: a proxy reloaded from history
			// carries it, while task.taskId may have been reassigned above.
			if (this.options.getTask()?.taskId !== taskId && this.options.getTask() !== task) {
				await this.endStartedResume(sdkHost, startResult.sessionId)
				await this.abandonFollowUp(`Task changed while posting resumed state for ${taskId}; cancelled follow-up`)
				return
			}

			// ACT-CLINEMM-OPD-01-C9-C2 — TRUSTED SAME-TASK RESUME ACTIVATION
			// BOUNDARY (history-rebuild route). Every task/session/rebind guard
			// above has passed (task still current, subscription rebound); this is
			// the safe synchronous boundary immediately before the successor is
			// dispatched. Supersede the predecessor accepted owner so the rebuilt
			// session's OWN independent `iteration_start` can bind and its
			// authentic terminal is admitted. Same narrow authority kernel as the
			// in-place `continueIdleSession` route; no new store/counter.
			this.options.onTrustedTaskActivation?.()
			this.options.sessions.fireAndForgetSend(sdkHost, startResult.sessionId, resolvedPrompt, images, files)
		} catch (error) {
			await this.endStartedResume(sdkHost, startResult.sessionId)
			throw error
		}
	}

	private async endStartedResume(sdkHost: SdkSessionHost, sessionId: string): Promise<void> {
		// startNewSession installs the session before resolving. Clear that exact
		// session synchronously, but never stop a replacement session.
		const activeSession = this.options.sessions.getActiveSession()
		if (activeSession?.sdkHost === sdkHost && activeSession.sessionId === sessionId) {
			await this.options.sessions.endActiveSession("followupTargetChanged", { awaitStop: true })
		}
	}

	/** Settle the pre-set streaming phase for a follow-up that started no turn. */
	private async abandonFollowUp(detail: string): Promise<void> {
		Logger.log(`[SdkController] ${detail}`)
		this.options.onFollowUpAbandoned()
		await this.options.postStateToWebview()
	}

	private emitUserFeedback(sessionId: string, prompt?: string, images?: string[], files?: string[]): void {
		const hasPrompt = !!prompt?.trim()
		const hasImages = !!images?.length
		const hasFiles = !!files?.length
		if (!hasPrompt && !hasImages && !hasFiles) {
			return
		}

		const userMessage: ClineMessage = {
			ts: Date.now(),
			type: "say",
			say: "user_feedback",
			text: prompt ?? "",
			images,
			files,
			partial: false,
		}
		this.options.messages.appendAndEmit([userMessage], {
			type: "status",
			payload: { sessionId, status: "running" },
		})
	}
}
