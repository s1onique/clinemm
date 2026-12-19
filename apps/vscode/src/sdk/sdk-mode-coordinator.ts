import { getProviderAuthStorageId } from "@cline/core"
import { createModeSwitchNoticeTracker, type ModeSwitchNotice, type ModeSwitchNoticeTracker } from "@cline/shared"
import { normalizeVscodeMode } from "@shared/act-only-mode"
import type { ChatContent } from "@shared/ChatContent"
import type { ClineMessage, TurnPhase } from "@shared/ExtensionMessage"
import type { Mode } from "@shared/storage/types"
import type { TurnStateWriterId } from "@shared/turn-state-writer-provenance"
import type { StateManager } from "@/core/storage/StateManager"
import { Logger } from "@/shared/services/Logger"
import type { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import type { SdkMessageCoordinator } from "./sdk-message-coordinator"
import type { SdkSessionConfigBuilder } from "./sdk-session-config-builder"
import { isAbortError, type SdkSessionLifecycle } from "./sdk-session-lifecycle"
import type { SdkSessionRebuildScheduler } from "./sdk-session-rebuild-scheduler"
import { ACT_MODE_CONTINUATION_PROMPT } from "./sdk-user-message-mapping"
import type { SessionAutoApprovalOverride } from "./session-auto-approval"
import type { SdkSessionHost } from "./session-host"
import type { TaskProxy } from "./task-proxy"
import type { VscodeSessionHost } from "./vscode-session-host"

type StartInput = Parameters<VscodeSessionHost["start"]>[0]
type InitialMessages = StartInput["initialMessages"]
type SessionConfig = Awaited<ReturnType<SdkSessionConfigBuilder["build"]>>

function usesClineAccountAuth(providerId: string): boolean {
	return getProviderAuthStorageId(providerId) === "cline"
}

export { ACT_MODE_CONTINUATION_PROMPT }

export interface SdkModeCoordinatorOptions {
	stateManager: StateManager
	sessions: SdkSessionLifecycle
	interactions: SdkInteractionCoordinator
	messages: SdkMessageCoordinator
	sessionConfigBuilder: SdkSessionConfigBuilder
	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * Resolver that returns the override for the rebuilding session.
	 * Wired to `controller.sessionAutoApproval.getOverride(sessionId)` so
	 * a mode rebuild on an active session preserves the bound override
	 * (and does not pick up a pre-arm intent for the next task).
	 */
	resolveSessionAutoApprovalOverride: (sessionId: string) => SessionAutoApprovalOverride
	getTask: () => TaskProxy | undefined
	getWorkspaceRoot: () => Promise<string>
	loadInitialMessages: (sdkHost: SdkSessionHost, sessionId: string) => Promise<unknown[]>
	buildStartSessionInput: (config: SessionConfig, input: { cwd: string; mode: Mode }) => StartInput
	emitClineAuthError: () => void
	resetMessageTranslator: () => void
	postStateToWebview: () => Promise<void>
	/** Authoritative phase of the current turn, from the controller's TurnStateTracker. */
	getTurnPhase: () => TurnPhase
	/**
	 * Sets the authoritative turn phase. Aborting a running turn for a mode
	 * change must settle the phase to "resumable" (mirroring cancelTask):
	 * leaving it on "streaming" keeps the footer stuck on Thinking with the
	 * input disabled, and leaving it on "awaiting_approval" keeps dead
	 * Approve/Reject buttons wired to an approval that was already denied.
	 */
	setTurnPhase: (phase: TurnPhase, anchorTs?: number, writerId?: TurnStateWriterId) => void
	resolveContextMentions: (text: string) => Promise<string>
	/**
	 * Called right before an auto-continue send kicks off a new turn. Mirrors
	 * initTask/askResponse: moves the turn phase to "streaming" (footer shows
	 * Thinking + Cancel instead of the stale awaiting_followup state) and clears
	 * the previous turn's completion signal.
	 */
	onAutoContinueStarting: () => void
	/**
	 * Called when the rebuild throws after onAutoContinueStarting already flipped
	 * the phase to "streaming" (e.g. resolveContextMentions failed). Moves the
	 * phase to "error" so the footer matches the error message that was emitted,
	 * instead of showing a phantom run.
	 */
	onAutoContinueFailed: () => void
	rebuilds: Pick<SdkSessionRebuildScheduler, "runExclusive">
}

export class SdkModeCoordinator {
	/**
	 * Pending user-initiated mode switch, stamped as a <mode_notice> onto the
	 * next outbound message by SdkSessionLifecycle.fireAndForgetSend. Shares the
	 * CLI's round-trip-cancelling tracker (@cline/shared), scoped to the session
	 * it was recorded for: unlike the CLI, the extension hops between tasks, and
	 * a notice recorded while looking at task A must not leak onto a message
	 * sent to task B (whose transcript never saw the "from" mode).
	 */
	private modeSwitchNoticeTracker: ModeSwitchNoticeTracker = createModeSwitchNoticeTracker()
	private modeSwitchNoticeSessionId: string | null = null

	constructor(private readonly options: SdkModeCoordinatorOptions) {}

	/**
	 * Returns (and clears) the pending mode-switch notice when the outbound
	 * message targets the session the switch was recorded for; otherwise leaves
	 * it pending — mode is a global setting, so the notice stays valid for the
	 * recorded session even if the user visits another task in between.
	 */
	consumeModeSwitchNotice(sessionId: string): ModeSwitchNotice | null {
		if (this.modeSwitchNoticeSessionId !== sessionId) {
			return null
		}
		const notice = this.modeSwitchNoticeTracker.consume()
		if (notice) {
			this.modeSwitchNoticeSessionId = null
		}
		return notice
	}

	private recordModeSwitchNotice(sessionId: string, from: Mode | undefined, to: Mode): void {
		if (from !== "plan" && from !== "act") {
			return
		}
		if (this.modeSwitchNoticeSessionId !== sessionId) {
			// A stale notice for another session is superseded rather than merged:
			// round-trip cancellation only makes sense within one transcript.
			this.modeSwitchNoticeTracker = createModeSwitchNoticeTracker()
		}
		this.modeSwitchNoticeSessionId = sessionId
		this.modeSwitchNoticeTracker.record(from, to)
	}

	async togglePlanActMode(modeToSwitchTo: Mode, _chatContent?: ChatContent): Promise<boolean> {
		// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01:
		// The VS Code extension is Act-only. A legacy Plan/Act toggle request
		// still serializes under the EXISTING rebuild authority lock (and after
		// any in-flight session start settles) so it can never race a
		// start/rebuild, but it is then a deterministic no-op:
		//   - no mode change, no session rebuild,
		//   - no draft/attachment consumption,
		//   - no submitted turn, synthetic "user approved the plan" message,
		//     provider request, or tool execution.
		// A compatible legacy Act request is idempotent, not implicit
		// authorization, and is likewise a no-op.
		return this.options.rebuilds.runExclusive(async () => {
			await this.options.sessions.waitForSessionStarts()
			Logger.log(`[SdkController] Ignoring legacy Plan/Act toggle request '${modeToSwitchTo}' (VS Code is Act-only)`)
			return false
		})
	}

	/**
	 * Returns true only when the auto-continue send was actually handed to the
	 * session, so callers can tell consumed user content apart from rebuilds
	 * that bailed early (auth error, disposed session, thrown rebuild).
	 */
	async rebuildSessionForMode(
		newMode: Mode,
		options: {
			autoContinue?: boolean
			userContinuationPrompt?: string
			userImages?: string[]
			userFiles?: string[]
		} = {},
	): Promise<boolean> {
		return this.options.rebuilds.runExclusive(() => this.performRebuildSessionForMode(newMode, options))
	}

	private async performRebuildSessionForMode(
		newMode: Mode,
		options: {
			autoContinue?: boolean
			userContinuationPrompt?: string
			userImages?: string[]
			userFiles?: string[]
		},
	): Promise<boolean> {
		// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01: a rebuild always
		// targets the VS Code Act mode; a legacy "plan" target is normalized.
		newMode = normalizeVscodeMode(newMode)
		const activeSession = this.options.sessions.getActiveSession()
		// The mode the model is actually running under. It is the "from" side of
		// the mode notice.
		const previousMode = activeSession?.mode ?? this.options.stateManager.getGlobalSettingsKey("mode")
		// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01-C1:
		// A reboot target was normalized to Act above. Every failure ROLLBACK in
		// this legacy rebuild path must ALSO normalize: the observed previous
		// mode can be a legacy "plan" (historical Plan session / legacy persisted
		// setting), and writing it back would re-persist an effective Plan behind
		// the Act-only webview. The rollback authority is the host effective
		// mode, never the observed legacy value.
		const rollbackMode = normalizeVscodeMode(previousMode)
		this.options.stateManager.setGlobalState("mode", newMode)

		if (!activeSession) {
			await this.options.postStateToWebview()
			return false
		}
		if (activeSession.mode === newMode) {
			// Only the setting had drifted; the session already has this mode's tools.
			await this.options.postStateToWebview()
			return false
		}

		const { sdkHost: oldManager, sessionId: oldSessionId } = activeSession
		const wasRunning = activeSession.isRunning

		Logger.log(`[SdkController] Rebuilding session ${oldSessionId} for mode change -> ${newMode} (wasRunning=${wasRunning})`)

		// Reflect the persisted mode immediately. Session replacement can wait on
		// aborts, provider setup, and MCP initialization, but none of that should
		// make the toggle feel unresponsive. A failed rebuild posts again after
		// rolling back to the previous mode.
		try {
			await this.options.postStateToWebview()
		} catch (error) {
			// A detached webview must not prevent the active session from being
			// rebuilt with tools matching the newly persisted mode.
			Logger.warn("[SdkController] Failed to post mode state before session rebuild:", error)
		}

		if (wasRunning) {
			await this.cancelRunningTurnForModeChange(oldManager, oldSessionId)
		}

		// The replacement is seeded from the session's messages, which miss a
		// prompt until its turn ends: a toggle right after a send (one made while
		// the task was starting) aborts before Core has added it. If the turn is
		// still in flight, keep the session, which gets the prompt when the turn
		// ends, and the mode it was built for.
		if (!(await this.options.sessions.waitForTurnSend(activeSession))) {
			this.options.stateManager.setGlobalState("mode", rollbackMode)
			await this.options.postStateToWebview()
			return false
		}

		let sessionReplaced = false
		try {
			const initialMessages = await this.options.loadInitialMessages(oldManager, oldSessionId)
			const cwd = await this.options.getWorkspaceRoot()
			const config = await this.options.sessionConfigBuilder.build({
				cwd,
				mode: newMode,
				// ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
				// mode-rebuild preserves the bound override for the active
				// session id (NOT the pre-arm intent — that's reserved for
				// the next-task case in SdkTaskStartCoordinator.initTask).
				sessionAutoApprovalOverride: this.options.resolveSessionAutoApprovalOverride(oldSessionId),
				// ACT-CLINEMM-ADJUDICATION-VSCODE-ACTIVATION-01-CORRECTION01:
				// the mode rebuild RECONSTRUCTS the existing session, so
				// the producer must know WHICH session it is building
				// for. Without this the producer cannot distinguish an
				// existing session from a new task, and a pending
				// (unconsumed) adjudication arm could attach to this
				// unrelated session.
				sessionId: oldSessionId,
			})
			Logger.log(
				`[SdkController] Mode rebuild config: mode=${newMode}, provider=${config.providerId}, model=${config.modelId}, hasApiKey=${!!config.apiKey}`,
			)
			config.sessionId = oldSessionId

			if (usesClineAccountAuth(config.providerId) && !config.apiKey) {
				Logger.warn(
					`[SdkController] Mode rebuild: new mode '${newMode}' provider is '${config.providerId}' but no Cline auth token - emitting auth error`,
				)
				// The session still runs with the old mode's tools, so roll the
				// setting back to keep the UI toggle coherent with it.
				this.options.stateManager.setGlobalState("mode", rollbackMode)
				this.options.emitClineAuthError()
				await this.options.postStateToWebview()
				return false
			}

			const startInput = this.options.buildStartSessionInput(config, {
				cwd,
				mode: newMode,
			})
			const rebuildResult = await this.options.sessions.replaceActiveSession({
				expectedSession: activeSession,
				startInput,
				initialMessages: initialMessages as InitialMessages,
				disposeReason: "modeChange",
			})
			if (!rebuildResult) {
				// Replacement was refused. When the session we tried to replace is
				// still the active one (e.g. a queued turn started running in the
				// meantime), it still has the previous mode's tools, so roll the
				// setting back — same reasoning as the auth guard above. When another
				// session took over (or none is left), the superseding flow owns the
				// mode now and the setting must not be clobbered.
				if (this.options.sessions.getActiveSession() === activeSession) {
					this.options.stateManager.setGlobalState("mode", rollbackMode)
				}
				await this.options.postStateToWebview()
				return false
			}

			sessionReplaced = true
			const { startResult } = rebuildResult
			const task = this.options.getTask()
			if (task && task.taskId !== startResult.sessionId) {
				Logger.warn(
					`[SdkController] Mode rebuild returned a new session ID (${startResult.sessionId}); updating task proxy`,
				)
				task.taskId = startResult.sessionId
			}

			this.options.resetMessageTranslator()
			// Record only after the session is actually replaced: a rebuild that
			// fails earlier rolls the mode setting back, and a notice for a switch
			// that never took effect would lie to the model.
			this.recordModeSwitchNotice(startResult.sessionId, previousMode, newMode)
			// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01:
			// The legacy Plan->Act AUTO-CONTINUE path is REMOVED. Migration must
			// never launch a send, emit a synthetic "user approved the plan"
			// message, consume a draft/attachment, or make a provider request as
			// a side effect. `continuationSent` therefore stays false.
			void options
			// The early pre-rebuild post already showed the new mode, but state can
			// change during the rebuild: aborting a running turn appends finalized
			// messages (clineMessages ride on the state post), and auto-continue
			// flips the running flag and turn phase. Post again so the webview
			// converges on the post-rebuild state.
			await this.options.postStateToWebview()

			Logger.log(`[SdkController] Session rebuilt for mode ${newMode}: ${oldSessionId} -> ${startResult.sessionId}`)
		} catch (error) {
			Logger.error("[SdkController] Failed to rebuild session for mode change:", error)
			if (!sessionReplaced) {
				// The old session is still the active one and still has the old
				// mode's tools; leaving the setting flipped would show a toggle
				// that disagrees with what the agent can actually do.
				this.options.stateManager.setGlobalState("mode", rollbackMode)
			}
			const errorMessage: ClineMessage = {
				ts: Date.now(),
				type: "say",
				say: "error",
				text: `Failed to switch mode: ${error instanceof Error ? error.message : String(error)}`,
				partial: false,
			}
			this.options.messages.appendAndEmit([errorMessage], {
				type: "status",
				payload: { sessionId: oldSessionId, status: "error" },
			})
			await this.options.postStateToWebview()
		}
		return false
	}

	private async cancelRunningTurnForModeChange(oldManager: SdkSessionHost, oldSessionId: string): Promise<void> {
		this.options.interactions.clearPending("Mode changed")
		this.options.messages.cancelPendingSave()
		try {
			await oldManager.abort(oldSessionId)
		} catch (error) {
			if (!isAbortError(error)) {
				Logger.error("[SdkController] Failed to abort old session during mode change:", error)
			}
		}
		this.options.sessions.setRunning(false)

		const task = this.options.getTask()
		if (task?.messageStateHandler) {
			const current = task.messageStateHandler.getClineMessages()
			const finalized = this.options.messages.finalizeMessagesForSave(current)
			this.options.messages.appendMessages(finalized)
		}

		// The turn was aborted mid-flight, so nothing will ever settle its phase:
		// the aborted session's done event is fenced off as a stale event once the
		// rebuild unsubscribes it. Mirror cancelTask — append a resume ask and mark
		// the turn resumable — so the footer offers Resume Task with the input
		// enabled instead of an eternal Thinking spinner (aborted while streaming)
		// or dead approval buttons (aborted while awaiting approval). When the
		// rebuild auto-continues, onAutoContinueStarting flips the phase back to
		// streaming before anything is sent.
		const resumeMessage: ClineMessage = {
			ts: Date.now(),
			type: "ask",
			ask: "resume_task",
			text: "",
			partial: false,
		}
		this.options.messages.appendAndEmit([resumeMessage], {
			type: "status",
			payload: { sessionId: oldSessionId, status: "cancelled" },
		})
		this.options.setTurnPhase("resumable", resumeMessage.ts, "mode-coordinator-mode-switch-resumable")
	}
}
