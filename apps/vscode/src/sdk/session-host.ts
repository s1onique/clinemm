import type {
	ClineCoreListHistoryOptions,
	ClineCoreStartInput,
	CompareCheckpointInput,
	CompareCheckpointResult,
	CompletionProvenance,
	CompletionProvenanceWriteResult,
	CoreSessionEvent,
	HookEventPayload,
	PendingPromptCountRead,
	PendingPromptMutationResult,
	PendingPromptsDeleteInput,
	PendingPromptsListInput,
	PendingPromptsUpdateInput,
	RestoreInput,
	RestoreResult,
	SendSessionInput,
	SessionAccumulatedUsage,
	SessionCompactionState,
	SessionHistoryRecord,
	SessionPendingPrompt,
	SessionRecord,
	StartSessionInput,
	StartSessionResult,
} from "@cline/core"
import type {
	AgentResult,
	AgentRuntimeEvent,
	AgentRuntimeRecoverySnapshot,
	AgentRuntimeStateSnapshot,
	ExecutionStagnationDecisionSnapshot,
} from "@cline/shared"

export interface SdkSessionHost {
	readonly runtimeAddress: string | undefined
	start(input: StartSessionInput): Promise<StartSessionResult>
	start(input: ClineCoreStartInput): Promise<StartSessionResult>
	send(input: SendSessionInput): Promise<AgentResult | undefined>
	getAccumulatedUsage(sessionId: string): Promise<SessionAccumulatedUsage | undefined>
	abort(sessionId: string, reason?: unknown): Promise<void>
	stop(sessionId: string): Promise<void>
	dispose(reason?: string): Promise<void>
	get(sessionId: string): Promise<SessionRecord | undefined>
	list(limit?: number, options?: Omit<ClineCoreListHistoryOptions, "limit">): Promise<SessionHistoryRecord[]>
	listHistory(options?: ClineCoreListHistoryOptions): Promise<SessionHistoryRecord[]>
	delete(sessionId: string): Promise<boolean>
	readMessages(sessionId: string): Promise<SdkInitialMessages>
	/**
	 * Like readMessages, but prefers the live in-memory conversation when the
	 * session is still resident, so an in-flight (or just-aborted) turn is not
	 * lost to the persisted transcript lagging behind.
	 */
	readLiveMessages?(sessionId: string): Promise<SdkInitialMessages>
	updateSessionCompactionState?(sessionId: string, state: SessionCompactionState): Promise<{ updated: boolean }>
	restore(input: RestoreInput): Promise<RestoreResult>
	/** Diffs a checkpoint snapshot against the current working tree. */
	compareCheckpoint?(input: CompareCheckpointInput): Promise<CompareCheckpointResult>
	update(
		sessionId: string,
		updates: {
			prompt?: string | null
			metadata?: Record<string, unknown> | null
			title?: string | null
		},
	): Promise<{ updated: boolean }>
	handleHookEvent(payload: HookEventPayload): Promise<void>
	pendingPrompts(action: "list", input: PendingPromptsListInput): Promise<SessionPendingPrompt[]>
	pendingPrompts(action: "update", input: PendingPromptsUpdateInput): Promise<PendingPromptMutationResult>
	pendingPrompts(action: "delete", input: PendingPromptsDeleteInput): Promise<PendingPromptMutationResult>
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01 /
	 * CORRECTION01:
	 * Synchronous authoritative accessor for the count of pending prompts
	 * queued for `sessionId`. Reaches the canonical
	 * `ClineCore.pendingPrompts.count(sessionId)` service operation, which
	 * is the transport-neutral service-style method that every backend
	 * implementing `PendingPromptsServiceApi` MUST provide.
	 *
	 * Returns a {@link PendingPromptCountRead} discriminated union —
	 * NOT a bare number — so the Q5 consumer can distinguish "queue is
	 * known to be empty" from "queue mirror has not yet been
	 * initialized for this session". The latter case produces
	 * `{ available: false }`, which Q5 treats as "authority
	 * unavailable — do NOT authorize operator handoff" rather than
	 * "queue is empty".
	 *
	 * This is the AUTHORITATIVE boundary for the Q5 composition seam —
	 * a wake enqueued into the queue at time T is observable to the Q5
	 * writer at time T (same JavaScript turn), regardless of whether
	 * `getStateToPostToWebview` has run.
	 */
	pendingPrompts(action: "count", input: { sessionId: string }): PendingPromptCountRead
	subscribe(listener: (event: CoreSessionEvent) => void): () => void
	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: subscribe to canonical recovery
	 * state transitions for the current task. The listener receives
	 * `(sessionId, recovery)` once per externally-meaningful change. The
	 * host uses this to feed the cumulative `recoveryBudgetFailures` counter
	 * exposed on the TaskHeader (CORRECTION02 rename: this is a
	 * bounded-recovery control-plane metric, not a total of recoverable
	 * tool failures) — it is an OBSERVER-ONLY stream; nothing on the
	 * recovery-policy or runtime-control path reads from it.
	 *
	 * Optional. Implementations that don't ship recovery projections (e.g.
	 * the standalone core for legacy host bridges) may omit this method.
	 */
	subscribeRecoveryStateChange?(listener: (sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void): () => void
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * subscribe to canonical `AgentRuntimeEvent`s for the active
	 * session. Mirrors `subscribeRecoveryStateChange?` (recovery
	 * projection only) but exposes the full canonical event surface.
	 *
	 * Optional. Implementations that don't expose raw canonical events
	 * (e.g. remote/hub hosts that proxy legacy `AgentEvent`s only)
	 * MUST omit this method.
	 */
	subscribeRuntimeEvents?(listener: (sessionId: string, event: AgentRuntimeEvent) => void): () => void
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-F1-CANONICAL-RUNTIME-EVENT-SEAM01-ELM-02F-CORRECTION01:
	 * Returns the canonical `AgentRuntimeStateSnapshot` of the
	 * currently active `AgentRuntime` instance for `sessionId`, if
	 * any. This is the canonical arbiter source that ELM-02F
	 * unblocks — when the result is non-`undefined`, the
	 * `TaskStateShadow` wiring uses the canonical `mapper`; when
	 * `undefined`, the legacy mirror is preserved as the
	 * FALLBACK. Hub/Remote hosts omit this method by design; the
	 * method-absent and returns-undefined cases collapse to a
	 * single fallback at the consumer via `?.()`. See ELM-02F
	 * plan §1.2 (CONTRACT_2) and §3 T4_SOURCE_SELECTION.
	 *
	 * Optional. Implementations that don't expose the canonical
	 * runtime snapshot (e.g. remote/hub hosts) MUST omit this
	 * method.
	 */
	runtimeSnapshot?(sessionId: string | undefined): AgentRuntimeStateSnapshot | undefined
	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
	 * Returns the CAPTURE-TIME DECISION SNAPSHOT of the currently active
	 * `AgentRuntime` instance for `sessionId`, if any.
	 *
	 * It carries the incumbent DEC-01 decision history and accounting as
	 * they are AT THE MOMENT OF THE CALL, so a MANUAL incident capture
	 * taken while the task is still EXECUTING carries the ACTUAL CURRENTLY
	 * RETAINED decision evidence — without waiting for a controlled stop
	 * and without continuously publishing the whole history.
	 *
	 * It returns `undefined` when there is no live runtime to observe
	 * (no active session, no live `AgentRuntime`, or a host that cannot
	 * surface it). The consumer MUST report that as RUNTIME UNAVAILABILITY
	 * and MUST NEVER substitute an older snapshot for it.
	 *
	 * Optional, exactly like `runtimeSnapshot?()`: hosts that cannot
	 * surface the live runtime MUST omit this method.
	 */
	executionStagnationDecisionSnapshot?(sessionId: string | undefined): ExecutionStagnationDecisionSnapshot | undefined
	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-02 (W1): the durable completion-authority
	 * provenance write. Purpose-bound: the caller is the completion coordinator's
	 * own hold/commit observation, and the record it passes names ONE completion
	 * proposal by its own tool-call identity.
	 *
	 * Optional, exactly like `runtimeSnapshot?()`: a host that cannot make the
	 * decision durable MUST omit this method, so the coordinator records nothing
	 * rather than fabricating a durable success.
	 */
	recordCompletionProvenance?(provenance: CompletionProvenance): Promise<CompletionProvenanceWriteResult>
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION06-ELM-PRODUCTION-WIRING:
	 * Synchronous accessor for the names of the tools the runtime
	 * will register on the next model request for `sessionId`. The
	 * CORRECTION06 C3 capability projection derives the actual
	 * resumed-turn tool registry from this list — never from a
	 * configured/global/prompt-derived approximation.
	 *
	 * Returns `undefined` for backends that cannot surface the
	 * live registry (e.g. remote/hub proxies without an in-process
	 * runtime); the consumer falls back to the historical default
	 * `[command_status, submit_and_exit]` snapshot in that case.
	 */
	liveTools?(sessionId: string | undefined): readonly string[] | undefined
	updateSessionModel?(sessionId: string, modelId: string): Promise<void>
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
	 * REMOVED.
	 *
	 * The provisional `pendingPromptsCount?(sessionId)` method on
	 * `SdkSessionHost` has been removed. Pending-prompt count
	 * authority now lives at the canonical `pendingPrompts` service
	 * boundary — i.e. `sdkHost.pendingPrompts.count(sessionId)` is
	 * the transport-neutral service-style accessor that every
	 * backend implementing `PendingPromptsServiceApi` MUST provide.
	 *
	 * Per the upstream architecture rule (ARCHITECTURE.md lines
	 * 454-460): pending-prompt query/mutation semantics are
	 * intentionally outside the minimal `RuntimeHost` primitive
	 * vocabulary. `SdkSessionHost` mirrors that rule: the count
	 * accessor is reached through the grouped `pendingPrompts`
	 * service, NOT through a separate host-level primitive.
	 */
}

export type SdkInitialMessages = NonNullable<StartSessionInput["initialMessages"]>

/**
 * Reads the current conversation of a session. The persisted transcript is
 * written after Core reports a turn done, so a host that tracks live
 * sessions is asked for the in-memory conversation first; the persisted
 * transcript is the answer for a host that does not, or for a session that
 * is no longer resident. Every reader that maps a visible message to its
 * position in the conversation must use this, so that a lookup and the edit
 * it enables agree on which messages exist.
 */
export function readCurrentMessages(
	sessionHost: Pick<SdkSessionHost, "readMessages" | "readLiveMessages">,
	sessionId: string,
): Promise<SdkInitialMessages> {
	return sessionHost.readLiveMessages?.(sessionId) ?? sessionHost.readMessages(sessionId)
}
