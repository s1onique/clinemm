import type { ModelInfo } from "@cline/llms";
import type {
	AgentCompletionGateDecision,
	AgentConfig,
	AgentHooks,
	AgentMode,
	AgentTool,
	BasicLogger,
	ConsecutiveMistakeLimitContext,
	ConsecutiveMistakeLimitDecision,
	ExtensionContext,
	HookErrorMode,
	ITelemetryService,
	MessageWithMetadata,
	SessionExecutionConfig,
	SessionPromptConfig,
	SessionWorkspaceConfig,
} from "@cline/shared";
import type { ToolRoutingRule } from "../extensions/tools/model-tool-routing";
import type { TeamEvent } from "../extensions/tools/team";
import type { CoreAdjudicationConfig } from "./adjudication-config";
import type { ProviderConfig } from "./provider-settings";

export type CoreAgentMode = AgentMode;

export interface CoreModelConfig {
	providerId: string;
	modelId: string;
	apiKey?: string;
	baseUrl?: string;
	headers?: Record<string, string>;
	providerConfig?: ProviderConfig;
	knownModels?: Record<string, ModelInfo>;
	/**
	 * Request model-side thinking/reasoning when supported.
	 */
	thinking?: boolean;
	/**
	 * Explicit reasoning effort override for capable models.
	 */
	reasoningEffort?: ProviderConfig["reasoningEffort"];
	/**
	 * Explicit thinking/reasoning token budget for capable models.
	 */
	thinkingBudgetTokens?: number;
	/**
	 * Maximum output tokens per API call.
	 */
	maxTokensPerTurn?: number;
	/**
	 * Sampling temperature per API call.
	 */
	temperature?: number;
}

export interface CoreRuntimeFeatures {
	enableTools: boolean;
	enableSpawnAgent: boolean;
	enableAgentTeams: boolean;
	disableMcpSettingsTools?: boolean;
	mcpApps?: boolean;
	yolo?: boolean;
}

export type CoreCompactionMode = "auto" | "manual" | "overflow_recovery";

export interface CoreCompactionBudget {
	request: {
		/** Estimated tokens for the full provider request. */
		inputTokens: number;
		/** Effective provider input limit. */
		maxInputTokens: number;
		/** Full-request token count that triggers automatic compaction. */
		triggerTokens: number;
		/** Full-request token count the strategy output should fit within. */
		targetTokens: number;
		/** Fixed system-prompt, tool-definition, and request framing cost. */
		overheadTokens: number;
		thresholdRatio: number;
		utilizationRatio: number;
	};
	messages: {
		/** Estimated tokens in the compactable message transcript. */
		inputTokens: number;
		/** Message budget corresponding to the full-request trigger. */
		triggerTokens: number;
		/** Message budget the strategy should compact toward. */
		targetTokens: number;
	};
}

export interface CoreCompactionContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	messages: MessageWithMetadata[];
	model: {
		id: string;
		provider: string;
		info?: ModelInfo;
	};
	mode: CoreCompactionMode;
	budget: CoreCompactionBudget;
	/**
	 * Aborted when the turn is cancelled. Custom `compact` implementations
	 * that call models or external services should observe it so a cancelled
	 * or recovering turn is not blocked on a stalled compaction.
	 */
	abortSignal?: AbortSignal;
	/**
	 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01.
	 *
	 * The channel through which a compaction reports the PROVIDER-REPORTED
	 * USAGE of the auxiliary inferences it performed — today, the
	 * summarization request.
	 *
	 * WHY IT IS A CHANNEL AND NOT A RETURN VALUE
	 * -------------------------------------------
	 *
	 * The compaction's RESULT describes the transcript it produced. A
	 * compaction that REJECTED its candidate, was CANCELLED, or was refused
	 * at the persistence boundary produces NO transcript — so a usage field
	 * on the result would be lost exactly in the cases where the inference
	 * was still paid for.
	 *
	 * A rejected summary is not free inference. The channel is therefore
	 * OUT OF BAND: it carries the usage out of the compaction whatever the
	 * compaction's outcome, and it carries nothing when no usage was
	 * reported.
	 */
	reportAuxiliaryUsage?: (usage: CoreCompactionSummarizationUsage) => void;
}

// Mirrors BudgetPolicyIntent in extensions/context/budget-projection/types.ts.
// Keep this public API type decoupled from the internal projection module.
export type CoreCompactionBudgetPolicyIntent =
	| "agentic_summary"
	| "basic_compaction_projection"
	| "normal_provider_request";

// Mirrors LiveTailHandling in extensions/context/budget-projection/types.ts.
// Keep this public API type decoupled from the internal projection module.
export type CoreCompactionLiveTailHandling =
	| "included_verbatim"
	| "included_degraded"
	| "summarized_as_context"
	| "omitted_with_warning"
	| "preserved_out_of_band";

export interface CoreCompactionBudgetMetadata {
	policyIntent: CoreCompactionBudgetPolicyIntent;
	actionCount: number;
	warningCount: number;
	liveTailHandling: CoreCompactionLiveTailHandling;
}

export interface CoreCompactionResult {
	messages: MessageWithMetadata[];
	budget?: CoreCompactionBudgetMetadata;
}

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01.
 *
 * The provider-reported usage of ONE summarization inference.
 *
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-02 §4):
 * the `inferenceId` is the PHYSICAL provider request identity, as
 * reported by the transport itself.
 */
export interface CoreCompactionSummarizationUsage {
	/**
	 * The PHYSICAL provider request this usage belongs to.
	 *
	 * It is the transport's own per-request identity, so two
	 * summarization invocations that share one logical iteration are
	 * distinguishable.
	 */
	inferenceId: string;
	/** What the inference was for. */
	kind: "summarization";
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens?: number;
	cacheWriteTokens?: number;
	totalCost?: number;
	reasoningTokenCount?: number;
}

export interface CoreCompactionSummarizerConfig {
	providerId: string;
	modelId: string;
	apiKey?: string;
	baseUrl?: string;
	headers?: Record<string, string>;
	/**
	 * Optional pre-resolved model metadata for the summarizer. Supplying either
	 * this or `knownModels` lets agentic compaction budget summary input against
	 * the summarizer model's actual context window instead of falling back to the
	 * active model's window.
	 */
	modelInfo?: ModelInfo;
	knownModels?: Record<string, ModelInfo>;
	providerConfig?: ProviderConfig;
	maxOutputTokens?: number;
}

export type CoreCompactionStrategy = "basic" | "agentic";

export interface CoreCompactionConfig {
	enabled?: boolean;
	strategy?: CoreCompactionStrategy;
	preserveRecentTokens?: number;
	summarizer?: CoreCompactionSummarizerConfig;
	/**
	 * ACT-CLINEMM-USER-CONTEXT-CEILING01: user-controlled effective context/input
	 * ceiling. Undefined means Auto (use the canonical model/provider effective
	 * input capacity). A positive integer lowers the operating capacity that
	 * drives auto-compaction; it can never expand the model/provider limit.
	 */
	userContextCeiling?: number;
	compact?: (
		context: CoreCompactionContext,
	) =>
		| Promise<CoreCompactionResult | undefined>
		| CoreCompactionResult
		| undefined;
}

/**
 * Context passed to a custom `createCheckpoint` implementation.
 */
export interface CoreCheckpointContext {
	/** Absolute path to the working directory of the session. */
	cwd: string;
	/** The session identifier. */
	sessionId: string;
	/** Monotonically increasing run counter for this session (starts at 1). */
	runCount: number;
}

/**
 * Configuration for the built-in git-based checkpoint feature.
 *
 * Checkpoints capture a restorable snapshot of the workspace at the start of
 * each root-agent run so that changes made during a session can be rolled back.
 *
 * @example Disable checkpoints entirely:
 * ```ts
 * checkpoint: { enabled: false }
 * ```
 *
 * @example Bring your own checkpoint implementation:
 * ```ts
 * checkpoint: {
 *   createCheckpoint: async ({ cwd, sessionId, runCount }) => {
 *     const ref = await mySnapshotFn(cwd);
 *     return { ref, createdAt: Date.now(), runCount };
 *   },
 * }
 * ```
 */
export interface CoreCheckpointConfig {
	/**
	 * Whether to create checkpoints on each root-agent run start.
	 * Defaults to `false` — checkpoints are **opt-in**. Set to `true` to
	 * enable the built-in git stash/ref checkpoint behaviour for this session.
	 */
	enabled?: boolean;
	/**
	 * Replace the built-in git stash/ref checkpoint logic with a custom
	 * implementation. Called once at the start of each root-agent run (before
	 * the first agent iteration).
	 *
	 * Return an object with at least `ref`, `createdAt`, and `runCount` to have
	 * the entry recorded in session metadata, or return `undefined` to skip
	 * writing a checkpoint for that run.
	 */
	createCheckpoint?: (context: CoreCheckpointContext) =>
		| Promise<
				| {
						ref: string;
						createdAt: number;
						runCount: number;
						kind?: "stash" | "commit";
				  }
				| undefined
		  >
		| {
				ref: string;
				createdAt: number;
				runCount: number;
				kind?: "stash" | "commit";
		  }
		| undefined;
}

export interface CoreSessionConfig
	extends CoreModelConfig,
		CoreRuntimeFeatures,
		Omit<SessionWorkspaceConfig, "workspaceRoot">,
		Omit<SessionPromptConfig, "systemPrompt">,
		Omit<
			SessionExecutionConfig,
			| "enableTools"
			| "teamName"
			| "missionLogIntervalSteps"
			| "missionLogIntervalMs"
			| "maxConsecutiveMistakes"
		> {
	/**
	 * Core/hub runtime session identifier.
	 *
	 * When provided, this becomes the host-owned id for persistence, hub
	 * subscriptions, send/abort/stop commands, and approval routing. When
	 * omitted, the runtime host creates one. This is distinct from the agent
	 * conversation id, which is generated by the conversation store for
	 * transcript/tool/hook context.
	 */
	sessionId?: string;
	/**
	 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W3).
	 *
	 * Host-supplied completion constraints, merged by the runtime builder into
	 * the runtime's `completionPolicy`. The host uses `completionGate` to bind a
	 * durable engineering authority (the task work ledger) to the runtime's own
	 * completion decision: a non-empty answer HOLDS completion and the loop
	 * continues.
	 *
	 * The field is additive: when the host supplies nothing, the built
	 * completion policy is exactly what it was before.
	 */
	completionPolicy?: {
		completionGate?: (
			sessionId?: string,
		) =>
			| Promise<string | AgentCompletionGateDecision | undefined>
			| string
			| AgentCompletionGateDecision
			| undefined;
	};
	/**
	 * HCE-02 CORRECTION-01: operator-authorized resource limits for THIS task.
	 *
	 * Forwarded by the host into the agent config; the task-authority owner
	 * (the runtime host that owns the session lifetime) constructs ONE
	 * envelope per session id and hands that same envelope to every runtime
	 * it recreates for the task. DEFAULT OFF when absent.
	 */
	resourceLimits?: import("@cline/shared").AgentResourceLimits;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): the OPERATOR's
	 * DELEGATED ADDITIVE GRANT authority for this task.
	 *
	 * It is the ABSOLUTE ceiling the task may EVER reach and the permitted
	 * size of ONE additive grant. It is DISTINCT from `resourceLimits`, which
	 * is the task's CURRENT allocation.
	 *
	 * It is read only from the operator's own configuration boundary, so
	 * nothing in a task, a prompt or a model response can supply or raise it.
	 * ABSENT means no delegated reserve, and the incumbent fixed-budget
	 * behaviour is preserved exactly.
	 */
	resourceGrantDelegation?: {
		readonly authorizedLogicalRequests: number;
		readonly trancheSize: number;
	};
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02): the HOST-OWNED
	 * READER of the COMMITTED TWL allocation state.
	 *
	 * It is the committed-evidence boundary the delegated grant is decided
	 * against. The runtime host calls it ONLY at the moment the task's logical
	 * allocation is exhausted, so a task that is not exhausted never resolves
	 * evidence and never pays for it.
	 *
	 * ABSENT means the host owns no committed ledger for this task, so no
	 * grant can be justified and the incumbent refusal stands (fail closed).
	 */
	resourceGrantCommittedStateReader?: () =>
		| import("../runtime/host/task-resource-additive-grant-authority").CommittedTwlItem
		| undefined;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-01: the HOST-OWNED READER of the AUTHORITATIVE VETOES
	 * in force for this task.
	 *
	 * It carries the incumbent authorities the host owns: the operator's
	 * cancellation, the TWL owner's blocked termination and the
	 * stagnation-recovery authority. A delegated grant may never override
	 * any of them.
	 *
	 * The provider-quota blocker is deliberately NOT among them: it is a
	 * standing blocker on the envelope, not an operator decision to stop
	 * the task.
	 *
	 * ABSENT means the host supplies no veto authority, so the grant is
	 * decided on the committed evidence alone.
	 *
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
	 * — CORRECTION-03: the reader's `undefined` return means the authority
	 * could NOT be established, which is DISTINCT from an absent reader.
	 * The grant is refused with `AUTHORITY_UNAVAILABLE`: it is never
	 * collapsed into "no veto in force" (which would silently permit the
	 * grant) and never reported as a specific veto (which would falsely
	 * attribute a cancellation the host never observed).
	 */
	resourceGrantVetoReader?: () =>
		| readonly import("../runtime/host/task-resource-additive-grant-authority").AdditiveGrantVeto[]
		| undefined;
	workspaceRoot?: string;
	systemPrompt: string;
	teamName?: string;
	missionLogIntervalSteps?: number;
	missionLogIntervalMs?: number;
	hooks?: AgentHooks;
	hookErrorMode?: HookErrorMode;
	logger?: BasicLogger;
	telemetry?: ITelemetryService;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: optional read-only observation
	 * sink. The session REPORTS observable model behavior (request
	 * boundaries, tool boundaries, loop-detector verdicts, compaction
	 * boundaries) through it. No value is ever read back, so the sink cannot
	 * influence execution.
	 *
	 * When absent (the default), the session is observationally inert.
	 */
	modelBehaviorTraceSink?: import("@cline/shared").ModelBehaviorTraceSink;
	/**
	 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1 (AMENDMENT A1)
	 * / TANC-01-C1-AD01: the COMMITTED TOOL-RESULT HANDOFF notification.
	 *
	 * Reported by the runtime at its real conversation-commit seam — after a
	 * tool result has been pushed into the transcript — with the runtime's own
	 * invocation identity (`toolCallId`) and the tool name.
	 *
	 * This is deliberately NOT the diagnostic `modelBehaviorTraceSink`: a host
	 * uses it to advance an EXISTING settlement authority whose prerequisite
	 * (an acknowledged delivery into the conversation) has just become true.
	 * The runtime neither decides nor observes an outcome.
	 *
	 * When absent (the default) the runtime pays a single null check per tool
	 * result and behaves bit-identically to a build without this feature.
	 */
	onToolResultCommitted?: (input: {
		toolCallId: string;
		toolName: string;
		/**
		 * TANC-01-C1-A2 (W1): the runtime's OWN error classification of the
		 * committed part. A settlement authority must not treat a failed
		 * invocation as a delivered observation.
		 */
		isError: boolean;
		/**
		 * TANC-01-C1-A2 (W1): the committed part's output exactly as it
		 * entered the conversation. The host authenticates the EXACT
		 * observation against it; an invocation identity alone is not
		 * evidence that a successful terminal observation was delivered.
		 */
		output: unknown;
	}) => void;
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): optional read-only
	 * observation sink for the compaction SHADOW.
	 *
	 * The seam REPORTS the authoritative compaction decision through it.
	 * The shadow candidate is computed OUTSIDE the production path and is
	 * never read back, so the sink cannot influence the decision, the PCK
	 * checkpoint, or any evidence-retention step.
	 *
	 * DEFAULT OFF: when absent the seam performs no shadow work at all.
	 */
	compactionShadowSink?: import("@cline/shared").CompactionShadowSink;
	extensionContext?: ExtensionContext;
	extraTools?: AgentTool[];
	pluginPaths?: string[];
	/**
	 * Additional Agent Plugins v1 package roots. Paths are resolved by the
	 * execution host, so hub clients do not load package contents themselves.
	 */
	agentPluginPaths?: string[];
	extensions?: AgentConfig["extensions"];
	execution?: AgentConfig["execution"];
	compaction?: CoreCompactionConfig;
	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01.
	 *
	 * The OPT-IN, HOST-SUPPLIED adjudication contract.
	 *
	 * When it is absent (the default), the runtime behaves EXACTLY as
	 * before: no adjudication candidate is parsed into continuity state, no
	 * adjudication section is ever added to a compaction summary, and the
	 * model is never asked to publish one.
	 *
	 * When it is present AND enabled, the runtime:
	 *
	 *   - exposes a bounded, opaque, session-scoped evidence handle on each
	 *     source-reading tool result, so the model can cite evidence
	 *     without having to reproduce a provider-issued identifier;
	 *   - validates a published candidate against the supplied vocabulary
	 *     and the canonical tool-call/result record; and
	 *   - carries an ACCEPTED candidate forward across compaction
	 *     independently of the summarizer's choice of wording.
	 *
	 * The accepted candidate remains MODEL-AUTHORED and PROVISIONAL. It is
	 * never promoted above its canonical evidence.
	 */
	adjudication?: CoreAdjudicationConfig;
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (R1).
	 *
	 * The OPT-IN, HOST-SUPPLIED execution-stagnation recovery policy.
	 *
	 * When absent (the default), the runtime behaves EXACTLY as before: no
	 * execution round is classified, no corrective instruction is injected,
	 * and no recovery accounting exists.
	 *
	 * When present AND enabled, the agent runtime observes each execution
	 * round and, after a configurable streak of consecutive rounds that
	 * produced no productive step, injects ONE runtime-owned corrective
	 * instruction before the next model request. Execution continues
	 * AUTOMATICALLY — no user confirmation is required and no additional
	 * authority is granted.
	 */
	executionStagnationPolicy?: AgentConfig["executionStagnationPolicy"];
	/**
	 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01 (AMENDMENT-01).
	 *
	 * The OPT-IN, HOST-SUPPLIED recovery-only generation override policy.
	 *
	 * A BOUNDED BEHAVIORAL EXPERIMENT: it attaches ONE request-local
	 * output-budget increase to the next authorized recovery request. It is
	 * NOT a global generation-limit increase, NOT a compaction-threshold
	 * change and NOT a provider or model switch.
	 *
	 * When absent (the default), the runtime behaves EXACTLY as before: no
	 * override is ever armed, no request ever carries a different output
	 * allowance, and no recovery accounting exists.
	 */
	recoveryOutputOverridePolicy?: AgentConfig["recoveryOutputOverridePolicy"];
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01 (R2).
	 *
	 * The OPT-IN, HOST-SUPPLIED bounded-objective recovery policy.
	 *
	 * When absent (the default), the runtime behaves EXACTLY as before: no
	 * selection inference is made, no bounded objective is dispatched, and
	 * no recovery accounting exists. The existing R1 behaviour is also
	 * unchanged.
	 *
	 * When present AND enabled, the agent runtime — after the R1
	 * corrective-instruction allowance has been EXHAUSTED and the
	 * trajectory is STILL unproductive — selects ONE bounded, independently
	 * verifiable objective derived from the parent task and makes it the
	 * CURRENT EXECUTION TARGET of the next dispatched model request.
	 *
	 * The parent task remains authoritative: the objective is a child of
	 * it, the parent's completion obligations are untouched, and the
	 * parent's terminal completion tool is never invoked on the objective's
	 * behalf.
	 *
	 * EXPERIMENTAL: the policy's limits are experimental bounds for this
	 * implementation, not permanent production defaults.
	 */
	boundedObjectivePolicy?: AgentConfig["boundedObjectivePolicy"];
	/**
	 * ACT-CLINEMM-INFERENCE-ADMISSION-COVERAGE-01 (IAC-01 / W3).
	 *
	 * The task's ONE `ResourceAdmissionEnvelope`, as the host resolved it.
	 *
	 * A DELEGATED child agent (a `spawn_agent` sub-agent or a team
	 * teammate) is built from this configuration, so carrying the envelope
	 * here is what makes the child belong to the SAME governed task
	 * instead of minting a fresh, unbounded entitlement of its own.
	 *
	 * This is the EXISTING propagation mechanism — the delegated agent's
	 * runtime already prefers a supplied envelope over minting one
	 * (`config.resourceBudget ?? new ResourceAdmissionEnvelope(...)`) —
	 * not a new accounting hierarchy. Absent means "no task envelope",
	 * which is the incumbent DEFAULT OFF behaviour.
	 */
	resourceBudget?: AgentConfig["resourceBudget"];
	/**
	 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1).
	 *
	 * The QUALIFIED CONSTRUCTION PROVENANCE published by THIS host (the task
	 * owner) onto the session configuration. See
	 * `AgentRuntimeConfig["taskGlobalInferenceAuthority"]`.
	 *
	 * It is established at exactly one place — the host's own envelope
	 * resolution (`resolveTaskResourceBudget`) — and is ABSENT by default, so
	 * a caller that supplies its own `resourceBudget` never obtains it.
	 */
	taskGlobalInferenceAuthority?: AgentConfig["taskGlobalInferenceAuthority"];
	/**
	 * ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01):
	 * optional read-only observation sink for the R2 bounded-objective
	 * SELECTION boundary.
	 *
	 * The runtime REPORTS the generated objective text, the parsed
	 * proposal, the exact validation disposition and the failing field or
	 * reference. The runtime never reads a decision back, so the sink can
	 * never influence the selection, the validation, or the completion
	 * authority.
	 *
	 * DEFAULT OFF: when absent (the default), the runtime pays a single
	 * null check at the boundary and behaves exactly as before.
	 */
	boundedObjectiveSelectionTraceSink?: AgentConfig["boundedObjectiveSelectionTraceSink"];
	checkpoint?: CoreCheckpointConfig;
	onTeamEvent?: (event: TeamEvent) => void;
	onConsecutiveMistakeLimitReached?: (
		context: ConsecutiveMistakeLimitContext,
	) =>
		| Promise<ConsecutiveMistakeLimitDecision>
		| ConsecutiveMistakeLimitDecision;
	toolRoutingRules?: ToolRoutingRule[];
	/**
	 * ACT-CLINEMM-SEATBELT-YOLO-COMPLETION-AUTHORITY-IMPLEMENTATION01.
	 *
	 * When true, the runtime registers the `submit_and_exit` tool and
	 * honors the host-side submit executor. The VS Code host derives this
	 * from `interactive && YOLO_REQUESTED && SEATBELT_SELECTED && SEATBELT_AVAILABLE`
	 * at session construction time. When undefined or false, the runtime
	 * falls back to the regular text-based completion path.
	 *
	 * This field is additive: existing hosts that don't set it preserve
	 * bit-equivalent behavior (the default is false in `ToolPresets.act`).
	 */
	enableSubmitAndExit?: boolean;
	/**
	 * Optional skill allowlist for the `skills` tool. When provided, only these
	 * skills are surfaced in tool metadata and invocable by name.
	 */
	skills?: string[];
	workspaceMetadata?: string;
}

/**
 * Public ClineCore start configuration. The execution host resolves `cwd`
 * before constructing a runtime, assigning the shared chat workspace when both
 * workspace paths are omitted.
 */
export type ClineCoreStartConfig = Omit<CoreSessionConfig, "cwd"> & {
	cwd?: string;
};
