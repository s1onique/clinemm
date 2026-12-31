import type {
	CoreSessionEvent,
	ITelemetryService,
	PreparedRemoteConfigCoreIntegration,
	RestoreInput,
	RestoreResult,
	StartSessionResult,
} from "@cline/core"
import { formatModeSwitchNotice, type ModeSwitchNotice } from "@cline/shared"
import type { Mode } from "@shared/storage/types"
import { StateManager } from "@/core/storage/StateManager"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import { McpHub } from "@/services/mcp/McpHub"
import type { RuntimeErrorIncident } from "@/shared/ExtensionMessage"
import { Logger } from "@/shared/services/Logger"
import type { ActiveSession } from "./cline-session-factory"
import type { CommandJobLifecycleEvent, CommandJobState } from "./command-job-manager"
import { clearPrimeInjectionStateForSession } from "./hooks-adapter"
import { recordLifecycleClear } from "./lifecycle-clear-recorder"
import { checkpointMycEvaluation, recordMycEvaluation } from "./myc-evaluation-recorder"
import type { SdkForegroundCommandCoordinator } from "./sdk-foreground-command-coordinator"
import { buildToolPolicies } from "./sdk-tool-policies"
import type { SdkSessionHost } from "./session-host"
import type { HostToolchainSelection } from "./toolchain-dependency-binding"
import { getRetainedAbortOriginClass } from "./turn-abort-origin"
import { VscodeSessionHost } from "./vscode-session-host"

type RequestToolApprovalHandler = NonNullable<Parameters<typeof VscodeSessionHost.create>[0]["requestToolApproval"]>
type AskQuestionHandler = NonNullable<Parameters<typeof VscodeSessionHost.create>[0]["askQuestion"]>
type EditorExecutorHandler = NonNullable<Parameters<typeof VscodeSessionHost.create>[0]["editorExecutor"]>
type ApplyPatchExecutorHandler = NonNullable<Parameters<typeof VscodeSessionHost.create>[0]["applyPatchExecutor"]>
type ReadFileExecutorHandler = NonNullable<Parameters<typeof VscodeSessionHost.create>[0]["readFileExecutor"]>

export interface SdkSessionLifecycleOptions {
	mcpHub: McpHub
	requestToolApproval: RequestToolApprovalHandler
	askQuestion: AskQuestionHandler
	/** Custom `editor` executor (diff-view edit pipeline); replaces the SDK's disk writer. */
	editorExecutor?: EditorExecutorHandler
	/** Custom `apply_patch` executor (reverts the diff preview, then applies via the SDK default). */
	applyPatchExecutor?: ApplyPatchExecutorHandler
	/** Custom `read_files` executor (resolves relative paths against the workspace root). */
	readFileExecutor?: ReadFileExecutorHandler
	onSessionEvent: (event: CoreSessionEvent) => void
	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: per-tool-start hook. Fires
	 * exactly once per canonical `tool-started` runtime event (post
	 * chat-translation: `content_start(tool)`). Receives the SDK
	 * `AgentContentStartEvent` for the tool. NOT called for tool
	 * updates (`content_update`) or finishes (`content_end`).
	 */
	onToolStarted?: (event: import("@cline/shared").AgentContentStartEvent) => void
	/** Lazy factory for the VscodeTerminalManager (foreground terminal support). */
	getTerminalManager?: () => VscodeTerminalManager
	/** Registry of in-flight foreground executions for "Proceed While Running". */
	foregroundCommands?: SdkForegroundCommandCoordinator
	/** Resolves once the applicable remote config is ready for a new SDK session. */
	beforeStartSession?: () => Promise<void>
	/** Returns the latest prepared remote-config integration, if remote config is active. */
	getRemoteConfigIntegration?: () => PreparedRemoteConfigCoreIntegration | undefined
	/** Shared SDK telemetry service owned by SdkController. */
	telemetry?: ITelemetryService
	onSendStart?: (sessionId: string) => void
	onSendComplete: (sessionId: string) => Promise<void> | void
	onSendError: (error: unknown, sessionId: string) => Promise<void> | void
	/**
	 * Returns (and clears) a pending user-initiated plan/act switch recorded by
	 * SdkModeCoordinator for this session, so fireAndForgetSend — the single
	 * funnel for outbound turn sends — can stamp a <mode_notice> onto the next
	 * message. Consumed exactly once; null when no switch is pending.
	 */
	consumeModeSwitchNotice?: (sessionId: string) => ModeSwitchNotice | null
	/**
	 * ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION02: bind the user-armed
	 * session-autonomy pre-arm to the new SDK session id when this session
	 * is allocated. This is the ONLY caller of consumePendingOverride and
	 * the authoritative site where the arm becomes a bound override. The
	 * store itself has a pure getOverride() — we do not consume the arm
	 * from any query path. See SessionAutoApprovalStore for the contract.
	 */
	consumePendingOverride?: (sessionId: string) => void
	/**
	 * ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
	 * Setting-driven capability snapshot source forwarded to the
	 * shared VscodeSessionHost. Required so the LIVE primary session
	 * (and resume-from-history sessions) read the persisted
	 * `clinemmSafeYoloAllowNetwork` / `clinemmSafeYoloAllowSshAgent`
	 * values from StateManager instead of falling back to the env-only
	 * network path. The 5 SdkController.ts callsites
	 * (`createTempSessionHost` for followup / compaction / edit /
	 * regenerate) already wire this; this field closes the
	 * `getOrCreateSharedHost` gap that the live UI=true → deny
	 * specimen exposed.
	 */
	safeYoloCapabilitySource?: () => {
		readonly network: boolean | undefined
		readonly sshAgent: boolean | undefined
	}
	onDidBecomeIdle?: () => void
	/**
	 * ACT-CLINEMM-ELM-PENDING-PROMPT-CORRELATION-REPAIR01 / CPR01:
	 * canonical runtime-event subscription REBIND hook.
	 *
	 * The canonical runtime-event subscription is POINT_IN_TIME:
	 * `LocalRuntimeHost.subscribeRuntimeEvents` walks the host's session map
	 * and attaches the listener to the `SessionRuntime` that is live AT CALL
	 * TIME. When the lifecycle REPLACES the active session -- which
	 * `replaceActiveSession` does for every mode / terminal-mode / provider /
	 * MCP / auto-approval rebuild -- a NEW `SessionRuntime` is installed under
	 * the (possibly identical) session id, and the previously attached
	 * listener keeps observing the DISPOSED runtime.
	 *
	 * The consequence was measured at the production seam by
	 * `apps/vscode/src/sdk/__tests__/elm-pending-prompt-correlation-repair01.cpr01.c24-c-bridge.test.ts`:
	 * after the replacement the stale subscription observed ZERO canonical
	 * events, so the `continuation_started(promptId, runId)` join never fired
	 * for the continuation turns, the continuation prompt stayed
	 * `PromptScheduled` in the Elm completion authority, and the completion
	 * was withheld on `pending_prompt` (CPR01-02 RED) -- while the turns
	 * themselves executed normally (CPR01-03 GREEN after the re-attach).
	 *
	 * This hook is invoked by `replaceActiveSession` AFTER the replacement
	 * session is installed, with the replacement's session id. The host
	 * (production: `SdkController`) re-attaches the canonical subscription
	 * for that id. It is OPTIONAL: a host that does not wire it keeps the
	 * legacy behavior (no rebind), so the lifecycle never depends on the
	 * shadow/authority wiring existing.
	 *
	 * The FOLLOW-UP RESUME path has its own rebind
	 * (`SdkFollowupCoordinator.resumeSessionFromTask` ->
	 * `onCanonicalRuntimeRebind`); that path does NOT go through
	 * `replaceActiveSession`, so the two rebinds do not overlap.
	 */
	onCanonicalRuntimeRebind?: (sessionId: string) => void
	/**
	 * ACT-MYC-CLINEMM02-C: session-start prime trigger.
	 *
	 * Invoked by `SdkSessionLifecycle.startNewSession` AFTER
	 * `this.activeSession` is installed (the canonical "new session
	 * is live" seam). The host (production: `SdkController`) wires
	 * this to a callback that runs `runMycPrimeOnSessionStart` over
	 * the session-bound MCP transport. The lifecycle does NOT
	 * depend on myc availability — when the host omits this option
	 * (or it returns a Promise that rejects), the session proceeds
	 * unchanged.
	 *
	 * Fire-and-forget by design: the lifecycle does NOT await the
	 * returned Promise. Prime runs in the background so the
	 * lifecycle's caller (initTask / reinit) is not delayed by the
	 * callTool round-trip.
	 */
	onMycPrimeRequested?: (input: { sessionId: string; cwd?: string }) => void | Promise<unknown>
	/**
	 * ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: lifecycle callback for the
	 * background `run_commands` path. Forwarded to the host so the
	 * run_commands tool can flip the projection when it returns RUNNING
	 * / reaches a terminal state. The host owns the projection; the
	 * session lifecycle is the pass-through.
	 *
	 * ACT-CLINEMM-BACKGROUND-COMMAND-TERMINAL-CARD-PROJECTION01
	 * (correction01 / Factory
	 * HALT_MULTI_JOB_START_SIGNAL_DROPPED): the runner now fires
	 * the start signal PER RUNNING job (no longer gated on aggregate
	 * 0->1 cardinality) AND threads the per-job terminal reason on
	 * the terminal callback. Both signatures are forwarded as-is so
	 * the controller can keep its per-job projection map and
	 * reason-pill rendering in sync.
	 */
	onBackgroundStateChange?: (
		running: boolean,
		jobId: string | undefined,
		terminalState?: Exclude<CommandJobState, "running">,
		/**
		 * ACT-CLINEMM-P0-RUN-COMMANDS-NONTERMINAL-RESULT-AUTHORITY01
		 * (RCNC02-05/06): the monotonicity evidence forwarded by
		 * the bounded fix's `onRunningObserved` callback. See
		 * `vscode-run-commands-tool.ts:onBackgroundStateChange`
		 * for the contract. Pass-through only.
		 */
		evidence?: { isLiveInManager?: boolean },
		/**
		 * ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01
		 * (PHCF01 / PHCF17 -- OWNER ISOLATION): the LAUNCH-TIME
		 * OWNER SESSION ID of the job (`CommandJob.ownerSessionId`).
		 * Pass-through only -- see
		 * `vscode-session-host.ts:onBackgroundStateChange`.
		 */
		ownerSessionId?: string,
	) => void
	/**
	 * ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: the originating
	 * task-operation generation authority. The lifecycle does NOT
	 * own a separate generation counter; it consults this single
	 * authority via `isOperationCurrent(token)` before installing
	 * `this.activeSession` after `sdkHost.start()`. A stale token
	 * means a newer intent has superseded this operation; the
	 * lifecycle disposes the just-started session and returns
	 * `{ status: "superseded", startedSessionId? }`. The
	 * `startedSessionId` is only present on the load-bearing
	 * post-start fence path (the disposed session is observable
	 * for logging/test purposes); pre-host fence paths carry no
	 * extra field. `sdkHost` is never returned on `"superseded"`
	 * because there is no live host to expose.
	 */
	isOperationCurrent?: (token: number) => boolean
	/**
	 * ACT-CLINEMM-ACTIVE-COMMAND-GAUGE-LIVE-PROJECTION-DISCRIMINATOR01:
	 *
	 * CommandJob lifecycle telemetry sink forwarded into the shared
	 * host built by `getOrCreateSharedHost`. Required at this seam
	 * because the live primary-session path runs through this shared
	 * host — the 6 temp-host callsites in `SdkController.ts` pass
	 * this sink explicitly, but the shared-host factory previously
	 * omitted it, silently dropping every CommandJob lifecycle event
	 * from the production primary-session host. With this field
	 * wired, the live primary-session CommandJobManager receives the
	 * post-delta `activeCommandJobs` enrichment on every event and
	 * forwards it to the `TaskTelemetryTracker`.
	 *
	 * When omitted (Hub/Remote, tests), the manager silently drops
	 * events — preserving the pre-ACT zero-overhead default.
	 */
	onCommandJobLifecycle?: (event: CommandJobLifecycleEvent) => void
	/**
	 * ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01 +
	 * ACT-CLINEMM-ACTIVE-COMMAND-GAUGE-LIVE-PROJECTION-DISCRIMINATOR01:
	 *
	 * Structured ClineMM runtime error incident sink forwarded into
	 * the shared host built by `getOrCreateSharedHost`. The shared
	 * CommandJobManager surfaces structured EPERM and
	 * `command_containment_failed` incidents to this sink; with this
	 * field wired, the live primary-session incidents flow into the
	 * canonical task-scoped `TaskTelemetryTracker.recordRuntimeError`
	 * counter.
	 *
	 * When omitted (Hub/Remote, tests), the manager silently drops
	 * incidents — preserving the pre-ACT behavior.
	 */
	onRuntimeError?: (incident: RuntimeErrorIncident) => void
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * opt-in notify-on-terminal coordinator. Forwarded into the
	 * shared host built by `getOrCreateSharedHost` so the
	 * run_commands tool can register markers on
	 * `start.state === "running" && notifyOnCompletion === true`.
	 * When omitted, the tool falls back to the pre-ACT
	 * fire-and-forget path with zero state delta.
	 */
	backgroundNotifyCoordinator?: import("./background-notify-coordinator").BackgroundNotifyCoordinator
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
	 * resolve the active owner (sessionId, taskId) at marker
	 * registration time. Returns undefined when no active owner
	 * is available (the coordinator treats this as owner_absent
	 * and discards).
	 */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
	 *
	 * Per-turn ownership-recording hook forwarded to the shared
	 * host's `createVscodeExtraTools` so the run_commands tool can
	 * record `jobId`s launched by THIS turn. The host (production:
	 * `SdkController`) wires this to
	 * `messageTranslatorState.recordLaunchedBackgroundJob(jobId)`.
	 * OPTIONAL — when omitted the run_commands tool falls back to
	 * fire-and-forget behavior with zero state delta.
	 */
	recordLaunchedBackgroundJob?: (jobId: string) => void
	/**
	 * ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 (W1): the AUTHORITATIVE
	 * execution epoch, forwarded to the shared host.
	 *
	 * The shared host built by `getOrCreateSharedHost` is the LIVE
	 * primary-session host: every active task runs on it. The HEP
	 * compaction shadow is installed by that host, and its receipt is
	 * scoped to the execution epoch the decision was OBSERVED in.
	 *
	 * The epoch authority itself lives on the `SdkController` (the
	 * message translator's minter), exactly as it does for the six
	 * temp-host callsites — so this option is a pass-through of the SAME
	 * authority, never a second counter and never a default.
	 *
	 * When it is ABSENT the shadow receipt carries NO epoch: the
	 * observation is reported as `EPOCH_UNRESOLVED` rather than being
	 * filed under a fabricated epoch.
	 */
	currentEpoch?: () => number | undefined
	/**
	 * ACT-CLINEMM-TDI-01-C1 (P0.1): THE HOST-OWNED TRUSTED TOOLCHAIN SELECTION.
	 *
	 * `SdkSessionLifecycle.getOrCreateSharedHost()` builds the LIVE
	 * primary-session host every active task runs on. Before this option
	 * existed the shared host never received a trusted selection, so the live
	 * `CommandJobManager` had `toolchainBindingProvider === undefined` and the
	 * ordinary admitted child stayed on the backend's ambient parent-env PATH
	 * (RCT-01-C2-C1-C6: host checks PASS while the ordinary child has neither
	 * Bun nor Node).
	 *
	 * The selection is supplied by the HOST (the composition root's own trusted
	 * configuration) — never by a model argument, a command string, repository
	 * content or an agent-inherited environment. When it is ABSENT the
	 * incumbent ambient-lookup behaviour is preserved and NO pinned dependency
	 * injection is claimed: an out-of-scope / unconfigured lane, which is
	 * distinct from a configured-but-unavailable failure (which fails closed).
	 */
	trustedToolchainSelection?: HostToolchainSelection
}

function toSessionMode(mode: string | undefined): Mode | undefined {
	return mode === "plan" || mode === "act" ? mode : undefined
}

export class SdkSessionLifecycle {
	private activeSession: ActiveSession | undefined
	private sharedHost: SdkSessionHost | undefined
	private sharedHostPromise: Promise<SdkSessionHost> | undefined
	private sharedHostUnsubscribe: (() => void) | undefined
	/**
	 * Stops still in flight, keyed by sessionId. Mode/MCP rebuilds and
	 * follow-up resumes reuse the sessionId of the session they replace, and
	 * core cleanup is keyed by sessionId, so a same-id start that overlaps a
	 * stop would be torn down by the old session's late cleanup.
	 * startNewSession consults this map to enforce stop-before-start, the same
	 * sequencing the CLI uses.
	 */
	private readonly pendingStops = new Map<string, Promise<void>>()
	/**
	 * Counts turns started on the active session. A send whose promise settles
	 * after a newer turn began (Core drained a queued prompt) must not mark the
	 * session idle, or a passive rebuild could replace it mid-turn.
	 */
	private turnGeneration = 0
	/**
	 * Session starts that read the mode setting outside the rebuild lock (new
	 * task, edited message, checkpoint restore). Until one settles, the session
	 * it is building is not active yet, so a mode toggle waits for it instead
	 * of mistaking "no active session" for "nothing to rebuild".
	 */
	private readonly pendingStarts = new Set<Promise<void>>()
	/**
	 * Settles with each session's latest turn send. Core adds the prompt to the
	 * conversation only when its agent loop picks the turn up, so a turn
	 * aborted right after its send is missing from the session's messages
	 * until the send settles.
	 */
	private readonly turnSends = new WeakMap<ActiveSession, Promise<void>>()

	constructor(private readonly options: SdkSessionLifecycleOptions) {}

	/**
	 * Runs a session start, from reading the mode setting until the new
	 * session is active and its first turn is sent, as one tracked unit.
	 */
	async trackSessionStart<T>(operation: () => Promise<T>): Promise<T> {
		const run = operation()
		const settled = run.then(
			() => undefined,
			() => undefined,
		)
		this.pendingStarts.add(settled)
		try {
			return await run
		} finally {
			this.pendingStarts.delete(settled)
		}
	}

	/** Resolves once no tracked session start is in flight. */
	async waitForSessionStarts(): Promise<void> {
		while (this.pendingStarts.size > 0) {
			await Promise.all(this.pendingStarts)
		}
	}

	/** Waits for `session`'s latest turn send to settle; false if it is still in flight after `timeoutMs`. */
	async waitForTurnSend(session: ActiveSession, timeoutMs = 3000): Promise<boolean> {
		const send = this.turnSends.get(session)
		if (send && !(await this.waitForStop(send, timeoutMs))) {
			Logger.warn(`[SdkController] Timed out after ${timeoutMs}ms waiting for the turn of ${session.sessionId} to settle`)
			return false
		}
		return true
	}

	getActiveSession(): ActiveSession | undefined {
		return this.activeSession
	}

	setRunning(isRunning: boolean): void {
		const activeSession = this.activeSession
		if (!activeSession || activeSession.isRunning === isRunning) {
			return
		}
		activeSession.isRunning = isRunning
		if (isRunning) {
			this.turnGeneration += 1
		} else {
			this.options.onDidBecomeIdle?.()
		}
	}

	/** Records Core's queue length for the active session; see ActiveSession.queuedPromptCount. */
	setQueuedPromptCount(count: number): void {
		const activeSession = this.activeSession
		if (!activeSession || activeSession.queuedPromptCount === count) {
			return
		}
		activeSession.queuedPromptCount = count
		if (count === 0 && !activeSession.isRunning) {
			this.options.onDidBecomeIdle?.()
		}
	}

	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01:
	 * Public wrapper around the private `endActiveSession` for bounded
	 * session-clear paths that aren't full replacements. Used by the
	 * `SdkSessionAutoApprovalCoordinator` failure handler to drop the
	 * active session when a rebuild fails — without that, the OLD
	 * runtime would continue running with a stale `submit_and_exit`
	 * toolset while the canonical `SessionAutoApprovalStore` already
	 * reflects the user's NEW override. Tearing down on failure matches
	 * the reviewer's preferred failure policy: "current runtime is
	 * marked STALE_FOR_COMPLETION_AUTHORITY. next safe session rebuild /
	 * task construction obtains the new completion-authority state."
	 *
	 * Returns the disposed session (if any) so callers can chain cleanup.
	 */
	async clearActiveSession(reason: string): Promise<ActiveSession | undefined> {
		return this.endActiveSession(reason)
	}

	private clearActiveSessionReference(): ActiveSession | undefined {
		const activeSession = this.activeSession
		this.activeSession = undefined
		return activeSession
	}

	async endActiveSession(
		reason: string,
		options: { awaitStop?: boolean; timeoutMs?: number } = {},
	): Promise<ActiveSession | undefined> {
		// ACT-CLINEMM-COMPLETION-AUTHORITY-SESSION-LIFECYCLE01 — CALLER-REASON
		// DISCRIMINATOR. Snapshot the caller reason at the funnel, BEFORE the
		// `clearActiveSessionReference` mutation. The recorder is dogfood-only
		// (no-op in `public` profile); this call has zero semantic effect on
		// lifecycle ordering, host disposal, or the awaited stop.
		//
		// We record EVEN when `activeSession` is undefined (the early-return
		// branch below) so the LIVE dump can distinguish "clear fired while
		// activeSession was already undefined" from "clear never fired at
		// all". Both branches share the same funnel and both are valid
		// observations the LIVE needs.
		recordLifecycleClear(reason)

		const activeSession = this.clearActiveSessionReference()
		if (!activeSession) {
			return undefined
		}

		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the
		// session END at the canonical lifecycle boundary. The
		// recorder is dogfood-only (a strict no-op when disabled),
		// so the lifecycle ordering, host disposal, and the awaited
		// stop are unaffected. The checkpoint is EVENT-DRIVEN: it
		// happens here, INDEPENDENT of whether the C10 completion
		// flow succeeded.
		recordMycEvaluation(activeSession.sessionId, "session_end", {
			detail: reason,
		})
		checkpointMycEvaluation(activeSession.sessionId)

		// ACT-MYC-CLINEMM02-C-CORRECTION02 (P1 bounded map): drop the
		// per-session prime-injection flag when the host session ends
		// (new install / replace / fence-supersede). Without this,
		// `primeInjectedSessionIds` would grow unbounded across the
		// host's lifetime. Idempotent: safe to call even if the
		// session was never primed.
		clearPrimeInjectionStateForSession(activeSession.sessionId)

		this.safeUnsubscribe(activeSession, reason)
		const stopPromise = this.trackSessionStop(activeSession.sdkHost, activeSession.sessionId, reason)
		if (options.awaitStop) {
			const timeoutMs = options.timeoutMs ?? 3000
			const stopped = await this.waitForStop(stopPromise, timeoutMs)
			if (!stopped) {
				Logger.warn(
					`[SdkController] Timed out stopping SDK session ${activeSession.sessionId} after ${timeoutMs}ms (${reason})`,
				)
			}
		}
		return activeSession
	}

	/**
	 * Resolves once any in-flight stop for `sessionId` has settled. Callers that
	 * start a session outside startNewSession (e.g. on an isolated host) must
	 * wait here first, or the old session's late cleanup tears down the new one.
	 */
	async waitForPendingStop(sessionId: string): Promise<void> {
		const pendingStop = this.pendingStops.get(sessionId)
		if (pendingStop) {
			Logger.log(`[SdkController] Waiting for session ${sessionId} to stop before restarting it`)
			await pendingStop
		}
	}

	async updateActiveSessionModel(modelId: string): Promise<boolean> {
		const activeSession = this.activeSession
		if (!activeSession?.sdkHost.updateSessionModel) {
			return false
		}

		await activeSession.sdkHost.updateSessionModel(activeSession.sessionId, modelId)
		return true
	}

	async startNewSession(
		startInput: Parameters<VscodeSessionHost["start"]>[0],
		/**
		 * ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: the originating
		 * task-operation token. The lifecycle carries this through the
		 * awaited `sdkHost.start()` boundary and refuses to install
		 * `this.activeSession` if a newer intent has superseded this
		 * operation. Pass-through from `SdkTaskStartCoordinator.initTask`
		 * (and `reinitExistingTaskFromId`); SdkController wires the
		 * token from the shared `TaskOperationFence`.
		 *
		 * When undefined, the fence check is skipped. This is the
		 * legacy behavior for callers that have not yet been updated
		 * to thread a token through (e.g. the four
		 * `replaceActiveSession` callers — mode/terminal/provider/MCP
		 * rebuilds). Threading tokens through those callers is a
		 * separate follow-up ACT; the parent race targeted here is
		 * initTask ↔ clearTask, which goes through the explicit token
		 * path.
		 */
		operationToken?: number,
		/**
		 * Session-scoped host (e.g. a CloudSessionHost) to start on instead of the
		 * shared local host. Its events are routed to onSessionEvent for as long
		 * as the session is active; tool policies are left to the host.
		 */
		hostOverride?: SdkSessionHost,
		/**
		 * Rechecked at every suspension point so a stale start cannot replace its
		 * successor. Upstream's supersession channel THROWS
		 * `SessionStartSupersededError`; the fork's operation-token fence
		 * returns the `superseded` status instead. Both channels are honored —
		 * upstream's for its own callers, the fork's for the token-threaded
		 * ones.
		 */
		shouldContinue: () => boolean = () => true,
	): Promise<
		| {
				status: "started"
				startResult: StartSessionResult
				sdkHost: SdkSessionHost
		  }
		| {
				status: "superseded"
				/** Present only when a session was started and then disposed. */
				startedSessionId?: string
				/** Absent on the superseded path — no session is usable. */
				startResult?: undefined
				sdkHost?: undefined
		  }
	> {
		// FENCE-FIRST (P0): the fence must reject a stale token BEFORE
		// any destructive lifecycle action. The previous ordering
		// called `endActiveSession("startNewSession")` first, allowing
		// a stale operation to terminate the newer operation's session
		// before its own supersession was detected. A stale operation
		// MUST NOT terminate, clear, replace, or install any session
		// belonging to a newer operation.
		const isCurrent = (t: number) => this.options.isOperationCurrent?.(t) ?? true
		if (operationToken !== undefined && !isCurrent(operationToken)) {
			Logger.debug(
				`[SdkController] startNewSession: pre-endActiveSession supersession; operationToken=${operationToken} abandoned`,
			)
			// We haven't touched activeSession yet — no cleanup needed.
			return { status: "superseded" }
		}

		if (!shouldContinue()) {
			throw new SessionStartSupersededError()
		}
		if (this.activeSession) {
			await this.endActiveSession("startNewSession")
			// FENCE again after the awaited endActiveSession — a
			// concurrent clearTask or new initTask could have advanced
			// the fence during the await.
			if (operationToken !== undefined && !isCurrent(operationToken)) {
				Logger.debug(
					`[SdkController] startNewSession: post-endActiveSession supersession; operationToken=${operationToken} abandoned`,
				)
				return { status: "superseded" }
			}
		}

		// Same-id starts must wait for the previous session's stop to finish;
		// see pendingStops. A fresh id cannot conflict, so it never waits.
		const requestedSessionId = startInput.config?.sessionId?.trim()
		if (requestedSessionId) {
			await this.waitForPendingStop(requestedSessionId)
			// FENCE after waitForPendingStop await — defensive check.
			if (operationToken !== undefined && !isCurrent(operationToken)) {
				Logger.debug(
					`[SdkController] startNewSession: post-waitForPendingStop supersession; operationToken=${operationToken} abandoned`,
				)
				return { status: "superseded" }
			}
		}
		if (!shouldContinue()) {
			throw new SessionStartSupersededError()
		}

		const autoApprovalSettings = StateManager.get().getGlobalSettingsKey("autoApprovalSettings")
		const toolPolicies =
			!hostOverride && autoApprovalSettings ? buildToolPolicies(autoApprovalSettings, this.options.mcpHub) : undefined

		const sdkHost = hostOverride ?? (await this.getOrCreateSharedHost())
		if (!shouldContinue()) {
			throw new SessionStartSupersededError()
		}

		// FENCE again after getOrCreateSharedHost await — defensive
		// check; the host-creation path can theoretically await too.
		if (operationToken !== undefined && !isCurrent(operationToken)) {
			Logger.debug(
				`[SdkController] startNewSession: pre-host.start supersession; operationToken=${operationToken} abandoned`,
			)
			// The shared host was created but no session was started,
			// so there is no `startedSessionId` to surface. Return
			// the closed state without exposing the host (the caller
			// has nothing to use it for).
			return { status: "superseded" }
		}

		const startResult = await sdkHost.start({
			...startInput,
			...(toolPolicies ? { toolPolicies } : {}),
		})

		// LOAD-BEARING POST-START FENCE: this is the critical race
		// window the parent RED reproduces. If a newer intent (e.g.
		// concurrent clearTask or initTask B) advanced the fence
		// while we were awaiting host.start, dispose the just-started
		// session via `trackSessionStop` (so `pendingStops`
		// bookkeeping protects against same-id collision with a
		// future start) and return `superseded`. Do NOT install
		// `this.activeSession`.
		if (operationToken !== undefined && !isCurrent(operationToken)) {
			Logger.debug(
				`[SdkController] startNewSession: post-start supersession; disposing just-started session=${startResult.sessionId}`,
			)
			this.trackSessionStop(sdkHost, startResult.sessionId, "superseded-by-fence")
			// The session was just started but is being disposed; we DO NOT
			// return a live `sdkHost` (it is no longer usable). Surface the
			// disposed sessionId so logs/tests can name the supersession.
			return { status: "superseded", startedSessionId: startResult.sessionId }
		}

		if (!shouldContinue()) {
			await sdkHost.stop(startResult.sessionId)
			throw new SessionStartSupersededError()
		}
		this.activeSession = {
			sessionId: startResult.sessionId,
			startConfig: startInput.config
				? {
						providerId: startInput.config.providerId,
						modelId: startInput.config.modelId,
					}
				: undefined,
			mode: toSessionMode(startInput.config?.mode),
			sdkHost,
			unsubscribe: hostOverride ? this.subscribeSessionHost(hostOverride) : () => {},
			startResult,
			isRunning: true,
			queuedPromptCount: 0,
		}

		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the
		// session START at the canonical lifecycle boundary (the
		// moment the fresh active session is installed). The recorder
		// is dogfood-only (a strict no-op when disabled), so the
		// lifecycle ordering is unaffected.
		recordMycEvaluation(startResult.sessionId, "session_start")

		// ACT-CLINEMM-SESSION-AUTONOMY01-CORRECTION02:
		// consume any user-armed pre-arm intent and bind it to this
		// brand-new session id. This is the authoritative consumption
		// site; the store's getOverride() is pure and never consumes.
		this.options.consumePendingOverride?.(startResult.sessionId)

		// ACT-MYC-CLINEMM02-C-CORRECTION01: session-start prime automation.
		// The active session is now installed. AWAIT the `myc prime`
		// invocation over the session-bound MCP transport BEFORE the
		// lifecycle returns `started`. This closes the reviewer-flagged
		// race: under the prior ACT code the prime ran fire-and-forget,
		// so the first model request could race ahead of the callTool
		// round-trip — the model never saw the prime text even though
		// the singleton was eventually populated. The helper is
		// fail-safe (records `status: "failed"` + emits Logger.warn)
		// so a missing/broken myc config never blocks the session.
		// Awaiting only adds the callTool latency to the session-start
		// path (~100-500ms in the happy path; bounded by the MCP timeout).
		await this.options.onMycPrimeRequested?.({
			sessionId: startResult.sessionId,
			cwd: startInput.config?.cwd,
		})

		return { status: "started", startResult, sdkHost }
	}

	/**
	 * Makes an already-running conversation on a session-scoped host the active
	 * session without starting a new one (e.g. reopening a cloud session that
	 * keeps running in its sandbox). Events flow to onSessionEvent until the
	 * session is ended; the host itself is not stopped when it is.
	 */
	async attachExistingSession(input: {
		sdkHost: SdkSessionHost
		sessionId: string
		startConfig?: ActiveSession["startConfig"]
		isRunning: boolean
		shouldContinue?: () => boolean
	}): Promise<ActiveSession> {
		if (input.shouldContinue?.() === false) {
			throw new SessionStartSupersededError()
		}
		if (this.activeSession) {
			await this.endActiveSession("attachExistingSession")
		}
		if (input.shouldContinue?.() === false) {
			throw new SessionStartSupersededError()
		}
		const session: ActiveSession = {
			sessionId: input.sessionId,
			startConfig: input.startConfig,
			sdkHost: input.sdkHost,
			unsubscribe: this.subscribeSessionHost(input.sdkHost),
			isRunning: input.isRunning,
			queuedPromptCount: 0,
		}
		this.activeSession = session
		return session
	}

	async endActiveSessionIfHost(host: SdkSessionHost, reason: string): Promise<void> {
		if (this.activeSession?.sdkHost === host) {
			await this.endActiveSession(reason)
		}
	}

	private subscribeSessionHost(sdkHost: SdkSessionHost): () => void {
		return this.createSafeUnsubscribe(sdkHost.subscribe(this.options.onSessionEvent), "session-host")
	}

	async replaceActiveSession(options: {
		expectedSession: ActiveSession
		startInput: Parameters<VscodeSessionHost["start"]>[0]
		initialMessages?: Parameters<VscodeSessionHost["start"]>[0]["initialMessages"]
		disposeReason: string
		/**
		 * ACT-CLINEMM-TASK-CONTROL-LIVENESS01-FIX01: the originating
		 * task-operation token. Each caller of `replaceActiveSession`
		 * (mode switch, terminal mode change, provider change, MCP
		 * change) allocates its own token and threads it through so
		 * the post-start fence check can detect supersession. Optional
		 * for now; threading this through the four callers is a
		 * separate follow-up ACT.
		 */
		operationToken?: number
	}): Promise<
		| {
				oldSessionId: string
				startResult: StartSessionResult
				sdkHost: SdkSessionHost
		  }
		| undefined
	> {
		const oldSession = this.activeSession
		if (!oldSession || oldSession !== options.expectedSession || oldSession.isRunning) {
			return undefined
		}

		const { sessionId: oldSessionId } = oldSession

		// ACT-CLINEMM-MYC-REAL-WORKFLOW-AUTOCAPTURE01: record the
		// session REPLACEMENT at the canonical lifecycle boundary,
		// BEFORE the old session is torn down. The recorder is
		// dogfood-only (a strict no-op when disabled), so the
		// replacement ordering is unaffected. The replacement is
		// recorded on the OLD session bundle (the one being
		// replaced) so the evidence chain for that bundle shows the
		// continuation into a new session id.
		recordMycEvaluation(oldSessionId, "session_replace", {
			detail: options.disposeReason,
		})
		checkpointMycEvaluation(oldSessionId)

		// No need to await the stop here: callers reuse oldSessionId in the
		// startInput, and startNewSession waits on the pending stop for it.
		await this.endActiveSession(options.disposeReason)

		// Legacy callers (no token) take the legacy overload; new callers
		// take the fenced overload. The two overloads have different
		// return shapes so TypeScript can narrow correctly.
		const result = await (options.operationToken !== undefined
			? this.startNewSession(
					{
						...options.startInput,
						...(options.initialMessages ? { initialMessages: options.initialMessages } : {}),
					},
					options.operationToken,
				)
			: this.startNewSession({
					...options.startInput,
					...(options.initialMessages ? { initialMessages: options.initialMessages } : {}),
				}))
		if (result.status === "superseded") {
			return undefined
		}
		const { startResult, sdkHost } = result
		this.setRunning(false)

		// ACT-CLINEMM-ELM-PENDING-PROMPT-CORRELATION-REPAIR01 / CPR01:
		// REBIND the canonical runtime-event subscription to the
		// replacement session.
		//
		// The replacement installs a NEW `SessionRuntime` (the host's
		// `startSession` -> `this.sessions.set(sessionId, active)`), so the
		// listener attached to the PREVIOUS runtime is now observing a
		// disposed runtime. Without this rebind the canonical
		// `run-started` event of every subsequent turn is lost, the
		// `continuation_started(promptId, runId)` join never fires, and the
		// Elm completion authority holds the completion on `pending_prompt`
		// forever (CPR01-02 RED).
		//
		// The rebind is fired with the REPLACEMENT's session id, and only
		// after the replacement session is installed. The host owns the
		// identity fence (the host re-attaches only if this session is
		// still the active one at call time).
		//
		// The hook is OPTIONAL. A host that does not wire it keeps the
		// legacy behavior unchanged.
		this.options.onCanonicalRuntimeRebind?.(startResult.sessionId)

		return { oldSessionId, startResult, sdkHost }
	}

	async restoreActiveSession(input: RestoreInput): Promise<RestoreResult> {
		const activeSession = this.activeSession
		if (!activeSession) {
			throw new Error("No active SDK session to restore")
		}

		const sourceSessionId = activeSession.sessionId
		const restored = await activeSession.sdkHost.restore(input)
		if (!restored.startResult || !restored.sessionId) {
			return restored
		}

		this.activeSession = {
			...activeSession,
			sessionId: restored.sessionId,
			startConfig: input.start?.config
				? {
						providerId: input.start.config.providerId,
						modelId: input.start.config.modelId,
					}
				: activeSession.startConfig,
			mode: toSessionMode(input.start?.config?.mode) ?? activeSession.mode,
			startResult: restored.startResult,
			isRunning: false,
			queuedPromptCount: 0,
		}

		if (restored.sessionId !== sourceSessionId) {
			const stopPromise = this.trackSessionStop(activeSession.sdkHost, sourceSessionId, "restoreActiveSession")
			stopPromise.catch((error) => {
				Logger.warn(`[SdkController] Failed to stop source session after checkpoint restore: ${sourceSessionId}`, error)
			})
		}

		return restored
	}

	async dispose(reason = "SdkSessionLifecycle.dispose"): Promise<void> {
		await this.endActiveSession(reason, { awaitStop: true })

		const sharedHost = this.sharedHost ?? (await this.sharedHostPromise?.catch(() => undefined))
		this.sharedHost = undefined
		this.sharedHostPromise = undefined
		this.sharedHostUnsubscribe?.()
		this.sharedHostUnsubscribe = undefined
		await sharedHost?.dispose(reason)
	}

	private createSafeUnsubscribe(unsubscribe: () => void, label: string): () => void {
		let unsubscribed = false
		return () => {
			if (unsubscribed) {
				return
			}
			unsubscribed = true
			try {
				unsubscribe()
			} catch (error) {
				Logger.warn(`[SdkController] Failed to unsubscribe SDK session listener (${label}):`, error)
			}
		}
	}

	private safeUnsubscribe(activeSession: ActiveSession, reason: string): void {
		activeSession.unsubscribe()
		Logger.debug(`[SdkController] Unsubscribed SDK session listener: ${activeSession.sessionId} (${reason})`)
	}

	private ensureSharedHostSubscription(sdkHost: SdkSessionHost): void {
		if (this.sharedHostUnsubscribe) {
			return
		}
		const userHandler = this.options.onSessionEvent
		const toolHandler = this.options.onToolStarted
		const handler = toolHandler
			? (event: CoreSessionEvent) => {
					userHandler(event)
					if (event.type === "agent_event") {
						const agentEvent = event.payload.event
						if (agentEvent.type === "content_start" && agentEvent.contentType === "tool") {
							toolHandler(agentEvent as import("@cline/shared").AgentContentStartEvent)
						}
					}
				}
			: userHandler
		this.sharedHostUnsubscribe = this.createSafeUnsubscribe(sdkHost.subscribe(handler), "shared-host")
	}

	/**
	 * Starts the session's stop and records it in pendingStops until it
	 * settles. The returned promise never rejects.
	 */
	private trackSessionStop(sdkHost: SdkSessionHost, sessionId: string, reason: string): Promise<void> {
		const startedAt = Date.now()
		// ACT-MYC-CLINEMM02-A2A-SESSION-BOUND-MCP-ENV01 Stage 5:
		// Production release seam. Teardown the per-session MCP child
		// owned by `sessionId` in parallel with `sdkHost.stop(sessionId)`
		// — both must settle before this stop is considered complete.
		// The MCP teardown sits inside Promise.all so a failure in
		// either cannot wedge `pendingStops`.
		const mcpHub = this.options.mcpHub
		const stopPromise = Promise.all([
			sdkHost.stop(sessionId),
			mcpHub.disconnectSession(sessionId).catch((error: unknown) => {
				Logger.warn(`[SdkController] Failed to disconnect MCP session ${sessionId} (${reason}):`, error)
			}),
		])
			.then(() => {
				const elapsed = Date.now() - startedAt
				if (elapsed > 250) {
					Logger.log(`[SdkController] SDK session ${sessionId} stopped in ${elapsed}ms (${reason})`)
				}
			})
			.catch((error: unknown) => {
				Logger.warn(`[SdkController] Failed to stop SDK session ${sessionId} (${reason}):`, error)
			})
			.finally(() => {
				if (this.pendingStops.get(sessionId) === stopPromise) {
					this.pendingStops.delete(sessionId)
				}
			})
		this.pendingStops.set(sessionId, stopPromise)
		return stopPromise
	}

	private async waitForStop(stopPromise: Promise<void>, timeoutMs: number): Promise<boolean> {
		let timeoutHandle: ReturnType<typeof setTimeout> | undefined
		try {
			const timeout = new Promise<"timeout">((resolve) => {
				timeoutHandle = setTimeout(() => resolve("timeout"), timeoutMs)
			})
			const result = await Promise.race([stopPromise.then(() => "stopped" as const), timeout])
			return result === "stopped"
		} finally {
			clearTimeout(timeoutHandle)
		}
	}

	private async getOrCreateSharedHost(): Promise<SdkSessionHost> {
		if (this.sharedHost) {
			this.ensureSharedHostSubscription(this.sharedHost)
			return this.sharedHost
		}
		if (!this.sharedHostPromise) {
			// Host-lifetime dependencies only. Anything task/session-specific must be
			// supplied to sdkHost.start(...), otherwise it can leak across reused sessions.
			this.sharedHostPromise = VscodeSessionHost.create({
				mcpHub: this.options.mcpHub,
				requestToolApproval: this.options.requestToolApproval,
				askQuestion: this.options.askQuestion,
				editorExecutor: this.options.editorExecutor,
				applyPatchExecutor: this.options.applyPatchExecutor,
				readFileExecutor: this.options.readFileExecutor,
				getTerminalManager: this.options.getTerminalManager,
				foregroundCommands: this.options.foregroundCommands,
				beforeStartSession: this.options.beforeStartSession,
				getRemoteConfigIntegration: this.options.getRemoteConfigIntegration,
				telemetry: this.options.telemetry,
				// ACT-CLINEMM-RUNTIME-TASK-PROGRESSION01: pass-through to the
				// host so the run_commands tool can flip the projection when
				// it returns RUNNING / reaches a terminal state.
				onBackgroundStateChange: this.options.onBackgroundStateChange,
				// ACT-CLINEMM-SEATBELT-NETWORK-LIVE-DOWNSTREAM-RECON01:
				// forward the setting-driven capability source to the
				// shared VscodeSessionHost. Without this, every live
				// primary-session and resume-from-history command build
				// receives safeYoloCapabilitySource=undefined inside the
				// CommandJobManager and falls through to the env-only
				// network path — yielding network="deny" regardless of
				// the persisted clinemmSafeYoloAllowNetwork=true.
				safeYoloCapabilitySource: this.options.safeYoloCapabilitySource,
				// ACT-CLINEMM-TDI-01-C1 (P0.1): forward the HOST-OWNED trusted
				// toolchain selection to the LIVE primary-session host.
				//
				// This is the 7th host creation site — the shared host every
				// active task runs on. Without this wire the live
				// CommandJobManager has `toolchainBindingProvider === undefined`
				// and the ordinary admitted child resolves tools from the
				// backend's ambient parent-env PATH, while the fixed host
				// verification route can still PASS (RCT-01-C2-C1-C6).
				//
				// ABSENT selection = intentional out-of-scope / unconfigured
				// lane (incumbent ambient behaviour preserved, NO pinned DI
				// claimed). A CONFIGURED selection that fails to resolve is a
				// different state: the manager refuses prelaunch and never
				// falls back to ambient lookup.
				trustedToolchainSelection: this.options.trustedToolchainSelection,
				// ACT-CLINEMM-ACTIVE-COMMAND-GAUGE-LIVE-PROJECTION-DISCRIMINATOR01:
				// forward the CommandJob lifecycle sink. The shared host is
				// the live primary-session host; without this wire the
				// production CommandJobManager silently drops every event
				// (the manager's `emitCommandJobLifecycle` no-ops when the
				// sink is undefined), leaving the live `⎇ N` gauge hidden
				// for the entire useful lifetime of a long-running command.
				onCommandJobLifecycle: this.options.onCommandJobLifecycle,
				// ACT-CLINEMM-TASK-HEADER-RUNTIME-ERROR-COUNTER01:
				// mirror the runtime-error sink through to the shared host
				// so the live primary-session CommandJobManager surfaces
				// structured EPERM / `command_containment_failed` incidents
				// to the host-owned `TaskTelemetryTracker`.
				onRuntimeError: this.options.onRuntimeError,
				// ACT-CLINEMM-BACKGROUND-COMMAND-NOTIFY-ON-TERMINAL01:
				// forward the host-owned opt-in coordinator + active-owner
				// resolver through to the shared host so the
				// run_commands tool can register markers on
				// `start.state === "running" onRuntimeError: this.options.onRuntimeError,onRuntimeError: this.options.onRuntimeError, notifyOnCompletion === true`.
				backgroundNotifyCoordinator: this.options.backgroundNotifyCoordinator,
				resolveActiveOwner: this.options.resolveActiveOwner,
				// ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 (W1): forward
				// the AUTHORITATIVE execution epoch to the LIVE
				// primary-session host.
				//
				// The six temp-host callsites in `SdkController.ts` already
				// forward it, but the shared host — the host every active
				// task actually runs on — did not, so every live HEP
				// observation was classified EPOCH_UNRESOLVED and never
				// reached the epoch-scoped Flight Recorder.
				currentEpoch: this.options.currentEpoch,
				// ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
				// forward the per-turn ownership-recording hook.
				recordLaunchedBackgroundJob: this.options.recordLaunchedBackgroundJob,
			})
				.then((sdkHost) => {
					this.ensureSharedHostSubscription(sdkHost)
					this.sharedHost = sdkHost
					return sdkHost
				})
				.finally(() => {
					this.sharedHostPromise = undefined
				})
		}
		return this.sharedHostPromise
	}

	fireAndForgetSend(
		sdkHost: SdkSessionHost,
		sessionId: string,
		prompt: string,
		images?: string[],
		files?: string[],
		delivery?: "queue" | "steer",
	): void {
		// Captured by object identity, not sessionId: rebuilds (mode change) reuse
		// the same sessionId for the replacement session, so only reference
		// equality can tell this send's session apart from a successor. If the
		// session was replaced by the time the send settles, the settle callbacks
		// must not run bookkeeping against the successor (e.g. flipping a live
		// auto-continued run to isRunning=false, which makes the event coordinator
		// treat the new turn's completion as a cancelled-turn straggler). The
		// same applies within one session when Core drains a queued prompt into
		// a new turn before this send's promise settles.
		const sessionAtSend = this.activeSession
		const turnAtSend = this.turnGeneration
		const isSuperseded = (label: string): boolean => {
			if (this.activeSession === sessionAtSend && this.turnGeneration === turnAtSend) {
				return false
			}
			Logger.debug(`[SdkController] Ignoring ${label} of superseded send for session: ${sessionId}`)
			return true
		}
		// Mark a preceding user-initiated mode switch on this message so the model
		// sees exactly when the rules changed, instead of only inferring it from
		// the user_input mode attribute flipping (mirrors the CLI's
		// run-interactive stamping). The notice survives prepareTurnInput's
		// normalizeUserInput sanitize and is hidden from display surfaces by
		// stripModeNotices.
		const notice = this.options.consumeModeSwitchNotice?.(sessionId)
		const noticedPrompt = notice ? `${formatModeSwitchNotice(notice.from, notice.to)}\n${prompt}` : prompt
		this.options.onSendStart?.(sessionId)
		const send = sdkHost.send({
			sessionId,
			prompt: noticedPrompt,
			userImages: images,
			userFiles: files,
			delivery,
		})
		if (sessionAtSend && delivery !== "queue" && delivery !== "steer") {
			this.turnSends.set(
				sessionAtSend,
				send.then(
					() => undefined,
					() => undefined,
				),
			)
		}
		send.then(async () => {
			if (delivery === "queue" || delivery === "steer") {
				Logger.log(`[SdkController] Message queued for session: ${sessionId}`)
				return
			}
			if (isSuperseded("completion")) {
				return
			}
			Logger.log(`[SdkController] Agent turn completed for session: ${sessionId}`)
			this.setRunning(false)
			await this.options.onSendComplete(sessionId)
		}).catch(async (error: unknown) => {
			// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (R2) — SUPERSEDED-RUN
			// FENCING.
			//
			// The EXISTING execution fence is consulted FIRST, before ANY
			// settlement bookkeeping. It is the mechanism that stops an OLDER
			// turn's settlement from running bookkeeping against a SUCCESSOR
			// turn, and its own comment names the exact hazard:
			//
			//   "If the session was replaced by the time the send settles, the
			//    settle callbacks must not run bookkeeping against the successor
			//    (e.g. flipping a live auto-continued run to isRunning=false,
			//    which makes the event coordinator treat the new turn's
			//    completion as a cancelled-turn straggler)."
			//
			// The abort-error projection below WRITES running state and
			// invokes the host-facing error authority, so it is settlement
			// bookkeeping too and must be fenced by exactly the same rule as
			// the completion and the ordinary-failure paths. A STALE abort —
			// one that arrives after a NEW activation has begun — must not
			// flip the successor's running state, and must not publish a
			// failure that is not the operator's current truth.
			//
			// The fence is REUSED verbatim; no new fence, counter, state
			// machine or channel is introduced. It is consulted BEFORE the
			// abort-origin classification so that a superseded send is
			// ignored for the same reason a superseded completion is
			// ignored: the send no longer owns the turn.
			if (isSuperseded("failure")) {
				return
			}
			if (isAbortError(error)) {
				// ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (R2) — TRUTHFUL
				// REFUSAL PROJECTION.
				//
				// An abort-shaped rejection used to be swallowed here with
				// ONLY a debug log: no `onSendError`, no turn-phase change
				// and nothing visible to the operator. Because
				// `performCanonicalTurnStart` has already pre-set the turn
				// phase to "streaming" for the resumed turn, the operator was
				// left looking at a footer stuck on Thinking/Cancel with no
				// error and no refusal — the silent no-op this ACT forbids.
				//
				// The refusal is now PROJECTED through the EXISTING error
				// authority (`onSendError`), which the controller already uses
				// to move the turn phase to a terminal `error` phase and to
				// publish the failure. No new channel, no new state machine
				// and no new phase are introduced.
				//
				// CONSERVATION: an abort caused by the OPERATOR's own
				// cancellation is NOT a refusal of the operator's intent — it
				// is the requested outcome, and the cancellation authority has
				// already committed its own truthful phase. So an
				// operator-explicit abort keeps its existing handling; only a
				// RUNTIME-internal abort (or an unknown origin) is projected as
				// a refusal, because only those can leave an advertised
				// Resume action that cannot run.
				//
				// The origin is read from the EXISTING retained-abort-origin
				// classifier (`getRetainedAbortOriginClass`), which reads the
				// SDK's retained abort-cause snapshots. It never infers the
				// origin from the terminal status.
				const originClass = getRetainedAbortOriginClass(sessionId)
				if (originClass === "operator_explicit_abort") {
					Logger.debug(`[SdkController] Agent turn aborted by the operator (expected): ${sessionId}`)
					return
				}
				Logger.error(`[SdkController] Agent turn aborted (${originClass}): ${sessionId}`, error)
				this.setRunning(false)
				await this.options.onSendError(error, sessionId)
				return
			}
			Logger.error("[SdkController] Agent turn failed:", error)
			this.setRunning(false)
			await this.options.onSendError(error, sessionId)
		})
	}
}

export class SessionStartSupersededError extends Error {
	constructor() {
		super("Session start was superseded")
		this.name = "SessionStartSupersededError"
	}
}

export function isAbortError(error: unknown): boolean {
	if (error instanceof Error) {
		return error.name === "AbortError" || error.message.toLowerCase().includes("aborted")
	}
	return false
}
