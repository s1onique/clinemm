import type * as LlmsProviders from "@cline/llms";
import type {
	AgentFinishReason,
	AgentMode,
	AgentResult,
	AgentRuntimeEvent,
	AgentRuntimeRecoverySnapshot,
	RuntimeConfigExtensionKind
} from "@cline/shared";
import type {
	McpAppResourceReadRequest,
	McpAppToolBinding,
	McpAppToolCallRequest,
	McpResourceReadResult,
	McpToolCallResult,
} from "../../extensions/mcp";
import type { HookEventPayload } from "../../hooks";
import type { CheckpointEntry } from "../../hooks/checkpoint-hooks";
import type { ProviderSettings } from "../../services/llms/provider-settings";
import type { SessionCompactionState } from "../../session/models/session-compaction";
import type { SessionManifest } from "../../session/models/session-manifest";
import type { SessionSource } from "../../types/common";
import type {
	ClineCoreStartConfig,
	CoreSessionConfig,
} from "../../types/config";
import type {
	CoreSessionEvent,
	SessionPendingPrompt,
} from "../../types/events";
import type { SessionRecord } from "../../types/sessions";
import type { RuntimeCapabilities } from "../capabilities";
import type { ConnectionUpdate } from "../config/connection-update";

export const SESSION_NOT_FOUND_ERROR_CODE = "session_not_found";

export class SessionNotFoundError extends Error {
	readonly code = SESSION_NOT_FOUND_ERROR_CODE;

	constructor(
		readonly sessionId?: string,
		message?: string,
	) {
		super(
			message ??
				(sessionId ? `session not found: ${sessionId}` : "session not found"),
		);
		this.name = "SessionNotFoundError";
	}
}

export function isSessionNotFoundError(
	error: unknown,
): error is SessionNotFoundError {
	return (
		error instanceof SessionNotFoundError ||
		(typeof error === "object" &&
			error !== null &&
			"code" in error &&
			(error as { code?: unknown }).code === SESSION_NOT_FOUND_ERROR_CODE)
	);
}

function errorMessageOf(error: unknown): string {
	if (error instanceof Error) {
		return error.message;
	}
	if (typeof error === "object" && error !== null && "message" in error) {
		const message = (error as { message?: unknown }).message;
		return typeof message === "string" ? message : "";
	}
	return typeof error === "string" ? error : "";
}

/**
 * A session that cannot serve another turn, whatever the caller does with it.
 *
 * Two distinct causes, one remedy: the session is gone (`session_not_found`,
 * after a hub restart, a deletion, or retention cleanup), or its runtime is stuck
 * with a run that never drained (`session_run_in_progress`). A caller holding a
 * long-lived mapping to that session — a connector thread, for instance — has to
 * replace the session rather than keep retrying against it.
 *
 * Errors reaching a connector have crossed the hub's JSON boundary, so the code
 * may be gone and only the message survives; both are checked, which also keeps
 * this working when the hub and the CLI are different versions.
 */
export function isUnusableSessionError(error: unknown): boolean {
	if (isSessionNotFoundError(error)) {
		return true;
	}
	if (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		(error as { code?: unknown }).code === "session_run_in_progress"
	) {
		return true;
	}
	return errorMessageOf(error).includes(
		"shutdown called while a run is in progress",
	);
}

type LocalOnlyCoreSessionConfigKeys =
	| "hooks"
	| "logger"
	| "telemetry"
	| "extensionContext"
	| "extraTools"
	| "extensions"
	| "onTeamEvent"
	| "onConsecutiveMistakeLimitReached";

export type RuntimeSessionConfig = Omit<
	CoreSessionConfig,
	LocalOnlyCoreSessionConfigKeys | "checkpoint" | "compaction"
> & {
	checkpoint?: Omit<
		NonNullable<CoreSessionConfig["checkpoint"]>,
		"createCheckpoint"
	>;
	compaction?: Omit<NonNullable<CoreSessionConfig["compaction"]>, "compact">;
};

/** Workspace paths may be omitted only at the session-start boundary. */
export type StartSessionConfig = Omit<RuntimeSessionConfig, "cwd"> & {
	cwd?: string;
};

export type LocalRuntimeBootstrapConfig = Pick<
	CoreSessionConfig,
	LocalOnlyCoreSessionConfigKeys
> & {
	checkpoint?: Pick<
		NonNullable<CoreSessionConfig["checkpoint"]>,
		"createCheckpoint"
	> &
		Partial<NonNullable<CoreSessionConfig["checkpoint"]>>;
	compaction?: Pick<NonNullable<CoreSessionConfig["compaction"]>, "compact"> &
		Partial<NonNullable<CoreSessionConfig["compaction"]>>;
};

export interface LocalRuntimeStartOptions {
	hooks?: LocalRuntimeBootstrapConfig["hooks"];
	logger?: LocalRuntimeBootstrapConfig["logger"];
	telemetry?: LocalRuntimeBootstrapConfig["telemetry"];
	extensionContext?: LocalRuntimeBootstrapConfig["extensionContext"];
	extraTools?: LocalRuntimeBootstrapConfig["extraTools"];
	extensions?: LocalRuntimeBootstrapConfig["extensions"];
	onTeamEvent?: LocalRuntimeBootstrapConfig["onTeamEvent"];
	onConsecutiveMistakeLimitReached?: LocalRuntimeBootstrapConfig["onConsecutiveMistakeLimitReached"];
	checkpoint?: LocalRuntimeBootstrapConfig["checkpoint"];
	compaction?: LocalRuntimeBootstrapConfig["compaction"];
	modelCatalogDefaults?: Partial<NonNullable<ProviderSettings["modelCatalog"]>>;
	userInstructionService?: import("../../extensions/config").UserInstructionConfigService;
	configExtensions?: RuntimeConfigExtensionKind[];
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I4C): the host-supplied, PER-SESSION, OPTIONAL
	 * skill-invocation observation sink. It is forwarded to the runtime builder
	 * input, where it is bound into THIS runtime's own instruction extension
	 * construction (never onto a shared workspace-scoped config service).
	 * Absent => the incumbent observer-less path, byte-identical.
	 */
	skillInvocationObserver?: import("../../extensions/config").SkillInvocationObserver;
	onTeamRestored?: () => void;
}

export interface StartSessionInput {
	config: StartSessionConfig;
	/** The process/client that starts the session. E.g., "vscode", "cli". */
	source?: SessionSource;
	/** How the session was initiated, such as user, automation, or subagent. */
	mode?: string;
	prompt?: string;
	interactive?: boolean;
	sessionMetadata?: Record<string, unknown>;
	initialMessages?: LlmsProviders.MessageWithMetadata[];
	initialCompactionState?: SessionCompactionState;
	userImages?: string[];
	userFiles?: string[];
	/**
	 * Host-local bootstrap options. These are intentionally isolated from the
	 * transport-neutral runtime session config so all runtime hosts share the
	 * same execution contract while still allowing host-specific preparation.
	 */
	localRuntime?: LocalRuntimeStartOptions;
	capabilities?: RuntimeCapabilities;
	toolPolicies?: import("@cline/shared").AgentConfig["toolPolicies"];
	/**
	 * Which plugins this session uses, shaped like `toolPolicies`:
	 * `{ "*": { enabled: true }, "my-plugin": { enabled: false } }`. Plugins
	 * are enabled by default. Plugin tools still go through `toolPolicies`.
	 */
	plugins?: import("@cline/shared").PluginPolicies;
}

/** Session input after the execution host has resolved a concrete workspace. */
export interface ResolvedStartSessionInput
	extends Omit<StartSessionInput, "config"> {
	config: RuntimeSessionConfig;
}

export function splitCoreSessionConfig(config: ClineCoreStartConfig): {
	config: StartSessionConfig;
	localRuntime?: LocalRuntimeStartOptions;
} {
	const {
		hooks,
		logger,
		telemetry,
		extensionContext,
		extraTools,
		extensions,
		onTeamEvent,
		onConsecutiveMistakeLimitReached,
		checkpoint,
		compaction,
		...transportConfig
	} = config;

	const localConfigOverrides: Partial<LocalRuntimeBootstrapConfig> = {};
	if (hooks) localConfigOverrides.hooks = hooks;
	if (logger) localConfigOverrides.logger = logger;
	if (telemetry) localConfigOverrides.telemetry = telemetry;
	if (extensionContext)
		localConfigOverrides.extensionContext = extensionContext;
	if (extraTools) localConfigOverrides.extraTools = extraTools;
	if (extensions) localConfigOverrides.extensions = extensions;
	if (onTeamEvent) localConfigOverrides.onTeamEvent = onTeamEvent;
	if (onConsecutiveMistakeLimitReached) {
		localConfigOverrides.onConsecutiveMistakeLimitReached =
			onConsecutiveMistakeLimitReached;
	}
	if (checkpoint?.createCheckpoint) {
		localConfigOverrides.checkpoint = checkpoint;
	}
	if (compaction?.compact) {
		localConfigOverrides.compaction = compaction;
	}

	const localRuntime =
		Object.keys(localConfigOverrides).length > 0
			? (localConfigOverrides as LocalRuntimeStartOptions)
			: undefined;

	return {
		config: {
			...transportConfig,
			...(checkpoint ? { checkpoint: { enabled: checkpoint.enabled } } : {}),
			...(compaction
				? {
						compaction: {
							enabled: compaction.enabled,
							strategy: compaction.strategy,
							preserveRecentTokens: compaction.preserveRecentTokens,
							summarizer: compaction.summarizer,
							// ACT-CLINEMM-MODEL-BEHAVIOR-LIVE-EVENT-COVERAGE01:
							// the user-controlled operating ceiling MUST
							// survive this split.
							//
							// This function rebuilds the `compaction` object
							// field-by-field, so any field not listed here is
							// silently dropped. `userContextCeiling` was
							// missing, which is why every production compaction
							// decision used the model's own 1048576-token budget
							// instead of the session's configured 512000-token
							// ceiling.
							userContextCeiling: compaction.userContextCeiling,
						},
					}
				: {}),
		},
		...(localRuntime ? { localRuntime } : {}),
	};
}

export interface StartSessionResult {
	sessionId: string;
	manifest: SessionManifest;
	manifestPath: string;
	messagesPath: string;
	result?: AgentResult;
	/**
	 * Plugins the session asked for but does not have because they failed or
	 * are disabled. Clients should show these to the user.
	 */
	pluginIssues?: import("@cline/shared").SessionPluginIssue[];
}

export interface SendSessionInput {
	sessionId: string;
	prompt: string;
	mode?: AgentMode;
	userImages?: string[];
	userFiles?: string[];
	delivery?: "queue" | "steer";
	timeoutMs?: number;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-CONTINUATION-CARDINALITY-AUTHORITY01 (P1 fix):
	 *
	 * Optional correlation token for the originating background
	 * command / job. Used by the dogfood-only CCARD capture so the
	 * JSONL can correlate one logical job through C4 → C5 → C6 →
	 * C7 → C8. The terminal-wake path supplies it; the explicit
	 * user path leaves it undefined.
	 *
	 * Backward-compatible: no SDK semantic mutation. The field is
	 * only consumed by the optional capture hooks (and threaded
	 * into `PendingPromptEntry.jobId` when delivery is queue/steer).
	 */
	jobId?: string;
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION01-STRUCTURAL-BOUNDARY:
	 *
	 * Optional host-runtime-control provenance discriminator.
	 * Set ONLY by the trusted host on continuations it owns
	 * (the SdkController continuation factory). When present, the
	 * runtime tags the resulting AgentMessage with structural
	 * metadata (`runtimeAuthority = "host_runtime_control"`,
	 * `kind = "runtime_completion_continuation"`) so the model
	 * boundary sees authority distinct from a user-typed prompt.
	 *
	 * Survives queue enqueue → drain → deps.send → AgentRuntime →
	 * state.messages → model request.
	 *
	 * Backward-compatible: explicit-user and worker turns leave it
	 * undefined. The runtime MUST NOT invent a value.
	 */
	runtimeControlKind?: import("../../runtime/turn-queue/pending-prompt-service").RuntimeControlKind;
}

export interface SessionAccumulatedUsage {
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	cacheWriteTokens: number;
	totalCost: number;
}

export interface SessionUsageSummary {
	usage?: SessionAccumulatedUsage;
	aggregateUsage?: SessionAccumulatedUsage;
}

export interface PendingPromptMutationResult {
	sessionId: string;
	prompts: SessionPendingPrompt[];
	prompt?: SessionPendingPrompt;
	updated?: boolean;
	removed?: boolean;
}

export interface PendingPromptsListInput {
	sessionId: string;
}

export interface PendingPromptsUpdateInput {
	sessionId: string;
	promptId: string;
	prompt?: string;
	mode?: AgentMode;
	delivery?: "queue" | "steer";
}

export interface PendingPromptsDeleteInput {
	sessionId: string;
	promptId: string;
}

/**
 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01-CORRECTION01:
 *
 * Availability-aware read result for the `pendingPrompts.count(sessionId)`
 * service operation. Backends whose mirror can lag the authoritative hub
 * queue (HubRuntimeHost / RemoteRuntimeHost) MUST return
 * `{ available: false }` whenever the session has never been initialized
 * in this host, and `{ available: true; count }` once any of the
 * authoritative sources has populated the mirror (initial `list(...)`
 * reply, `update`/`delete` reply, or a `session.pending_prompts`
 * event payload).
 *
 * LocalRuntimeHost, whose queue is in-memory and mutated synchronously
 * inside PendingPromptsController, ALWAYS returns
 * `{ available: true; count }` — its authority is synchronous and
 * unconditional.
 *
 * Q5 consumers MUST treat `{ available: false }` as "authority
 * unavailable for this read; do NOT authorize operator handoff",
 * NOT as "queue is empty". This closes the
 * PROVISIONAL_FAIL_OPEN_RISK that an unmirrored Hub session would
 * otherwise be read as `count = 0` and authorize `awaiting_followup`
 * despite authoritative work pending remotely.
 */
export type PendingPromptCountRead =
	| { available: true; count: number }
	| { available: false };

export interface PendingPromptsServiceApi {
	/** Select and steer the current queue head atomically in the runtime. */
	steerFirst(
		input: PendingPromptsListInput,
	): Promise<PendingPromptMutationResult>;
	list(input: PendingPromptsListInput): Promise<SessionPendingPrompt[]>;
	update(
		input: PendingPromptsUpdateInput,
	): Promise<PendingPromptMutationResult>;
	delete(
		input: PendingPromptsDeleteInput,
	): Promise<PendingPromptMutationResult>;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01 /
	 * CORRECTION01:
	 *
	 * Synchronous authoritative accessor for the count of pending prompts
	 * queued for `sessionId`. Returns a {@link PendingPromptCountRead}
	 * discriminated union — NOT a bare number — so callers can
	 * distinguish "queue is known to be empty" from "queue mirror has
	 * not yet been initialized for this session". AUTHORITATIVE
	 * transport-neutral authority — every backend that exposes
	 * `pendingPrompts` MUST implement this.
	 *
	 * Semantics:
	 *   - LocalRuntimeHost: ALWAYS returns
	 *     `{ available: true; count: active.pendingPrompts.length }`.
	 *     The queue is mutated synchronously inside
	 *     `PendingPromptService.enqueue`/`update`/`delete`/`clear`, so
	 *     a wake enqueued at time T is observable at time T (same
	 *     JavaScript turn).
	 *   - HubRuntimeHost / RemoteRuntimeHost: returns
	 *     `{ available: false }` when the session has never been
	 *     initialized on this host (no `list(...)` reply and no
	 *     `session.pending_prompts` event has reached this host yet).
	 *     Returns `{ available: true; count: N }` once any of those
	 *     sources has populated the mirror. The mirror is keyed by
	 *     sessionId and seeded from:
	 *       (a) the authoritative reply of `requestPendingPromptsList`,
	 *       (b) the reply of `requestPendingPromptUpdate` /
	 *           `requestPendingPromptDelete`,
	 *       (c) the `session.pending_prompts` event payload.
	 *     This mirrors the upstream `pendingPrompts.steerFirst`
	 *     "synchronous core operation" pattern (ARCHITECTURE.md lines
	 *     989-993). On `stopSession` / `deleteSession` / `dispose`,
	 *     both the mirror entry AND the "initialized" marker are
	 *     cleared so the next `count(...)` returns `{ available: false }`.
	 *
	 * Failsafe: never throws. When `sessionId` is empty the
	 * implementation returns `{ available: false }` — the empty
	 * sessionId is not a valid authority target and must not be read
	 * as "queue is empty" by callers.
	 *
	 * Surface stability: STABLE. Part of the canonical `ClineCore.pendingPrompts`
	 * service per the upstream architecture rule that pending-prompt query/
	 * mutation semantics belong OUTSIDE the minimal `RuntimeHost` primitive
	 * vocabulary.
	 */
	count(sessionId: string): PendingPromptCountRead;
}

export interface PendingPromptsRuntimeService {
	readonly pendingPrompts: PendingPromptsServiceApi;
}

export interface SessionUsageRuntimeService {
	getAccumulatedUsage(
		sessionId: string,
	): Promise<SessionUsageSummary | undefined>;
}

export type SessionConnectionUpdate = ConnectionUpdate;

export interface SessionModelRuntimeService {
	updateSessionModel(sessionId: string, modelId: string): Promise<void>;
}

export interface SessionConnectionRuntimeService {
	updateSessionConnection(
		sessionId: string,
		updates: SessionConnectionUpdate,
	): Promise<void>;
}

export interface McpAppsRuntimeService {
	resolveMcpAppTool(
		sessionId: string,
		toolName: string,
	): Promise<McpAppToolBinding | undefined>;
	readMcpAppResource(
		sessionId: string,
		request: McpAppResourceReadRequest,
	): Promise<McpResourceReadResult>;
	callMcpAppTool(
		sessionId: string,
		request: McpAppToolCallRequest,
	): Promise<McpToolCallResult>;
}

export interface CommandExecutionRuntimeService {
	proceedWhileRunning(sessionId: string, toolCallId?: string): Promise<number>;
}

export interface RuntimeHostSubscribeOptions {
	sessionId?: string;
}

export interface RestoreSessionInput {
	sessionId: string;
	checkpointRunCount: number;
	cwd?: string;
	restore?: {
		messages?: boolean;
		workspace?: boolean;
		omitCheckpointMessageFromSession?: boolean;
	};
	start?: StartSessionInput;
}

export interface RestoreSessionResult {
	sessionId?: string;
	startResult?: StartSessionResult;
	messages?: LlmsProviders.MessageWithMetadata[];
	checkpoint: CheckpointEntry;
}

export interface ListSessionsOptions {
	/** Only root sessions: excludes subagent and team-task child rows. */
	rootOnly?: boolean;
}

/**
 * ACT-CLINEMM-TASK-INTERACTION-OWNERSHIP-PROJECTION01-LIVE-CAPTURE01-CORRECTION01
 * Host-ownership diagnostic shape. NOT re-exported from
 * `sdk/packages/core/src/index.ts` -- it is intentionally internal to
 * the package, accessed only by `ClineCore.captureHostOwnershipFacts`
 * and consumed by the apps/vscode diagnostic via `VscodeSessionHost.readHostFacts`.
 *
 * REMOVAL TRIGGER: first of (root cause classified, capture
 * insufficient, successor evidence supersedes this diagnostic).
 */
export interface HostOwnershipFactsSnapshotInternal {
	readonly lastInteractiveTurnFinishReason?: AgentFinishReason;
	readonly sessionStatus?: string;
	readonly pendingPromptCount?: number;
	readonly drainingPendingPrompts?: boolean;
	readonly agentCanStartRun?: boolean;
}

/**
 * RuntimeHost is the transport/runtime boundary for core session execution.
 * Callers must normalize broad local config into `RuntimeSessionConfig`
 * plus optional named `localRuntime` bootstrap fields before invoking a host.
 */
export interface RuntimeHost {
	readonly runtimeAddress?: string;
	startSession(input: StartSessionInput): Promise<StartSessionResult>;
	runTurn(input: SendSessionInput): Promise<AgentResult | undefined>;
	restoreSession(input: RestoreSessionInput): Promise<RestoreSessionResult>;
	abort(sessionId: string, reason?: unknown): Promise<void>;
	stopSession(sessionId: string): Promise<void>;
	dispose(reason?: string): Promise<void>;
	getSession(sessionId: string): Promise<SessionRecord | undefined>;
	listSessions(
		limit?: number,
		options?: ListSessionsOptions,
	): Promise<SessionRecord[]>;
	/**
	 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-01:
	 *
	 * PERSIST-ONLY, host-owned completion-authority provenance. Records the
	 * authority's own HOLD or COMMIT decision for ONE identified completion
	 * proposal.
	 *
	 * Contract (responsibility, not topology):
	 *   - MUST NOT dispatch: no provider request, no model-facing prompt, no
	 *     tool execution, no scheduling round, no background delivery, no new
	 *     ledger obligation.
	 *   - MUST be identity-bound and idempotent: the same
	 *     `(sessionId, taskId, completionId, episodeEpoch, state,
	 *     observationSeq)` observation records at most once.
	 *   - MUST be inert for model input construction (the record is
	 *     `displayOnly`, so `messageToAgentMessages` drops it).
	 *   - MUST return the truthful outcome. `persisted` may only be reported
	 *     once the required provenance actually reached the acknowledged
	 *     persistence boundary; an absent capability is `unsupported`, never a
	 *     durable write; a failed write is `failed` and retryable.
	 *
	 * Optional: hosts that do not own the local transcript (hub/remote) omit it,
	 * and callers must classify that absence as `unsupported`.
	 */
	recordCompletionProvenance?(
		provenance: import("./completion-authority-provenance").CompletionProvenance,
	): Promise<import("./completion-authority-provenance").CompletionProvenanceWriteResult>;
	deleteSession(sessionId: string): Promise<boolean>;
	updateSession(
		sessionId: string,
		updates: {
			prompt?: string | null;
			metadata?: Record<string, unknown> | null;
			title?: string | null;
		},
	): Promise<{ updated: boolean }>;
	updateSessionCompactionState(
		sessionId: string,
		state: SessionCompactionState,
	): Promise<{ updated: boolean }>;
	readSessionCompactionState(
		sessionId: string,
	): Promise<SessionCompactionState | undefined>;
	readSessionMessages(
		sessionId: string,
	): Promise<LlmsProviders.MessageWithMetadata[]>;
	/**
	 * Like {@link readSessionMessages}, but prefers the resident session's
	 * in-memory conversation over the persisted transcript. Disk persistence
	 * happens at assistant-message/turn boundaries (and abort() does not
	 * flush), so this is the accurate read for callers that need the
	 * conversation of an in-flight or just-aborted turn — e.g. rebuilding a
	 * session for a mode switch. Optional: hosts without live-session access
	 * (e.g. hub clients) fall back to the persisted transcript.
	 */
	readLiveSessionMessages?(
		sessionId: string,
	): Promise<LlmsProviders.MessageWithMetadata[]>;
	dispatchHookEvent(payload: HookEventPayload): Promise<void>;
	subscribe(
		listener: (event: CoreSessionEvent) => void,
		options?: RuntimeHostSubscribeOptions,
	): () => void;
	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: subscribe to canonical
	 * recovery-state transitions for a session. Implementations forward
	 * each `recovery-state-changed` runtime event to the listener with
	 * the projected `AgentRuntimeRecoverySnapshot`. The sessionId
	 * parameter lets hosts ignore events from stale sessions.
	 *
	 * Optional. Hosts without recovery-projection support (legacy host
	 * bridges) may omit this method. Listeners are observation-only:
	 * nothing on the recovery-policy path reads back from them.
	 */
	subscribeRecoveryStateChange?(
		listener: (sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void,
	): () => void;
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * subscribe to raw canonical `AgentRuntimeEvent`s from any active
	 * session hosted by this runtime host. The listener receives
	 * `(sessionId, event)` tuples so consumers can filter by session.
	 *
	 * Parallel to `subscribeRecoveryStateChange?` (recovery snapshot
	 * only) but exposes the full canonical event surface, including
	 * `execution-state-changed` and `recovery-state-changed` (which
	 * `RuntimeEventAdapter.translate()` drops to `[]`).
	 *
	 * Optional. Hosts that cannot surface raw canonical events (legacy
	 * host bridges; hub clients without direct AgentRuntime access)
	 * MUST omit this method. Consumers MUST treat the absence of the
	 * method as "canonical seam unavailable for this host". Listeners
	 * are observation-only; nothing on the recovery-policy, task-control,
	 * or tool-execution path reads from them.
	 */
	subscribeRuntimeEvents?(
		listener: (sessionId: string, event: AgentRuntimeEvent) => void,
	): () => void;
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-F1-CANONICAL-RUNTIME-EVENT-SEAM01-ELM-02F-CORRECTION01:
	 * Returns the canonical `LiveAgentRuntimeStateSnapshot` of the
	 * currently active `AgentRuntime` instance for `sessionId`, if
	 * any. The proxy chain (`ClineCore.runtimeSnapshot?.()` →
	 * `SdkSessionHost.runtimeSnapshot?.()` → this method) reaches
	 * the canonical `AgentRuntime.snapshot()` for the arbiter
	 * source that ELM-02F unblocks.
	 *
	 * Optional. Hosts that cannot surface the canonical runtime
	 * snapshot (legacy host bridges; hub clients without direct
	 * AgentRuntime access) MUST omit this method. Consumers MUST
	 * treat the absence of the method as "canonical seam
	 * unavailable for this host" — at the consumer this is
	 * observationally identical to "method present but returns
	 * undefined", and production code uses `?.()` so the two
	 * absence states collapse to a single legacy-mirror fallback.
	 */
	getActiveRuntimeSnapshot?(
		sessionId: string | undefined,
	): import("@cline/shared").LiveAgentRuntimeStateSnapshot | undefined;
	/**
	 * ACT-CLINEMM-LONG-HORIZON-PENDING-PROMPT-AUTHORITY-TRANSPORT01:
	 * REMOVED.
	 *
	 * The provisional `getPendingPromptsCount?(sessionId)` primitive
	 * has been removed. Pending-prompt count authority now lives at
	 * the canonical `ClineCore.pendingPrompts` service boundary
	 * (per the upstream architecture rule that pending-prompt
	 * query/mutation semantics belong OUTSIDE the minimal
	 * `RuntimeHost` primitive vocabulary, ARCHITECTURE.md lines
	 * 454-460).
	 *
	 * Consumers (e.g. `SdkController.getPendingPromptCount`,
	 * `SdkSessionEventCoordinator`'s Q5 guard chain) now reach
	 * `activeSession.sdkHost.pendingPrompts.count(sessionId)`,
	 * which is a transport-neutral service-style operation that
	 * every backend implementing `PendingPromptsServiceApi` MUST
	 * provide.
	 */
	/**
	 * Whether this host currently holds a live-event subscription for the
	 * session. Optional: only hosts that subscribe to sessions individually
	 * (e.g. hub clients) have anything to report.
	 */
	hasSessionSubscription?(sessionId: string): boolean;
}

export type RuntimeHostMode = "auto" | "local" | "hub" | "remote";
