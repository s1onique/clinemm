/**
 * Build an `AgentRuntimeConfig` from an `AgentConfig` plus session-owned
 * supporting objects (model handler, tools, hooks, plugins, telemetry).
 *
 * The function is intentionally **pure**: it does not create handlers or tools
 * itself; it receives them already resolved from the caller (`SessionRuntime`)
 * and wires them into an `AgentRuntimeConfig`.
 *
 * Fields that do **not** round-trip into `AgentRuntimeConfig`
 * (e.g. `execution.maxConsecutiveMistakes`, `execution.loopDetection`) are
 * consumed by `SessionRuntime` / `MistakeTracker` /
 * `LoopDetectionTracker` — not passed through here.
 */

import type {
	AgentConfig,
	AgentMessage,
	AgentModel,
	AgentRuntimeConfig,
	AgentRuntimeHooks,
	AgentRuntimePlugin,
	AgentRuntimePrepareTurnContext,
	AgentRuntimePrepareTurnResult,
	AgentTool,
	BasicLogger,
	InstructionCompositionProvenance,
	ITelemetryService,
	ModelBehaviorTraceSink,
} from "@cline/shared";
import { version as clineCoreVersion } from "../../../package.json";

/**
 * Inputs required to assemble an `AgentRuntimeConfig`. Distinct from
 * `AgentConfig` because some of these (the model adapter, the hook
 * bridge's runtime-hooks bag, a resolved plugin list) can only be
 * produced inside `SessionRuntime`.
 */
export interface CreateAgentRuntimeConfigInput {
	readonly agentConfig: AgentConfig;
	/**
	 * Core/hub runtime session identifier used for host lifecycle operations,
	 * event routing, persistence, and approval delivery.
	 */
	readonly sessionId?: string;
	readonly agentId: string;
	/**
	 * Agent conversation/transcript identifier used by tools, hooks, telemetry,
	 * and model history correlation.
	 */
	readonly conversationId?: string;
	readonly parentAgentId?: string;
	/** The role label for teammates (`AgentConfig.role` in sub-agent configs). */
	readonly agentRole?: string;
	/** Pre-built model adapter (produced by `apiHandlerToAgentModel`). */
	readonly model: AgentModel;
	readonly logger?: BasicLogger;
	readonly telemetry?: ITelemetryService;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: optional read-only observation
	 * sink forwarded to the agent runtime.
	 */
	readonly modelBehaviorTraceSink?: ModelBehaviorTraceSink;
	/** Pre-built tool array (builtins + plugin-contributed + session extras). */
	readonly tools?: readonly AgentTool<unknown, unknown>[];
	readonly toolContextMetadata?: Record<string, unknown>;
	/** Pre-resolved plugin list from the plugin loader. */
	readonly plugins?: readonly AgentRuntimePlugin[];
	/** Runtime hooks supplied by the session/runtime builder. */
	readonly hooks?: Partial<AgentRuntimeHooks>;
	/** Host-owned context pipeline invoked before runtime model hooks. */
	readonly prepareTurn?: (
		context: AgentRuntimePrepareTurnContext,
	) =>
		| Promise<AgentRuntimePrepareTurnResult | undefined>
		| AgentRuntimePrepareTurnResult
		| undefined;
	/** Host-derived diagnostics merged into the run-end telemetry. */
	readonly runEndTelemetryProperties?: AgentRuntimeConfig["runEndTelemetryProperties"];
	/** Seed messages (usually `session.conversation.getMessages()`). */
	readonly initialMessages?: readonly AgentMessage[];
	/**
	 * Optional completion-policy override. Pass `null` for model modes that
	 * cannot call tools (for example image generation).
	 */
	readonly completionPolicy?: AgentRuntimeConfig["completionPolicy"] | null;
	/**
	 * Override for `AgentRuntimeConfig.systemPrompt` — useful when
	 * the caller has composed additional guidance (e.g. via
	 * `LocalRuntimeHost.composeSystemPrompt`). Defaults to
	 * `agentConfig.systemPrompt`.
	 */
	readonly systemPrompt?: string;
	/**
	 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the provenance of the
	 * effective instruction composition the `systemPrompt` was composed from.
	 *
	 * It is carried alongside the composed prompt so the runtime can bind it
	 * to the model request it issues, which is what makes an OBSERVED
	 * provider request joinable to its instruction composition.
	 */
	readonly instructionProvenance?: InstructionCompositionProvenance;
}

/**
 * Produce an `AgentRuntimeConfig` from session-owned runtime inputs.
 */
export function createAgentRuntimeConfig(
	input: CreateAgentRuntimeConfigInput,
): AgentRuntimeConfig {
	const { agentConfig } = input;

	const modelOptions = buildModelOptions(agentConfig);
	const messageModelInfo = buildMessageModelInfo(agentConfig);
	const hooks = input.hooks;
	const toolExecution = resolveToolExecution(agentConfig.maxParallelToolCalls);

	const config: AgentRuntimeConfig = {
		distinctId: agentConfig.distinctId,
		clientName: agentConfig.extensionContext?.client?.name,
		clientVersion: agentConfig.extensionContext?.client?.version,
		clineCoreVersion,
		sessionId: input.sessionId ?? agentConfig.sessionId,
		agentId: input.agentId,
		conversationId: input.conversationId,
		parentAgentId: input.parentAgentId,
		agentRole: input.agentRole,
		systemPrompt: input.systemPrompt ?? agentConfig.systemPrompt,
		instructionProvenance: input.instructionProvenance,
		messageModelInfo,
		model: input.model,
		modelOptions,
		modelTools: agentConfig.modelTools,
		tools: input.tools,
		hooks,
		prepareTurn: input.prepareTurn,
		consumePendingUserMessage: agentConfig.consumePendingUserMessage,
		plugins: input.plugins,
		logger: input.logger ?? agentConfig.logger,
		telemetry: input.telemetry ?? agentConfig.telemetry,
		// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: forward the read-only
		// observation sink so the agent runtime can report its real model
		// request and tool boundaries. The sink is never consulted for a
		// decision.
		modelBehaviorTraceSink:
			input.modelBehaviorTraceSink ?? agentConfig.modelBehaviorTraceSink,
		// ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01:
		// forward the host-configured COMMITTED TOOL-RESULT HANDOFF hook into
		// the `AgentRuntimeConfig` the runtime actually receives.
		//
		// This builder constructs the runtime config FIELD-BY-FIELD, so a
		// field not listed here is SILENTLY DROPPED. `onToolResultCommitted`
		// was missing, so `AgentRuntime.config.onToolResultCommitted` was
		// always `undefined` in production: `notifyToolResultCommitted`
		// returned early and the deferred canonical observation registered by
		// `command_status` was never committed — the obligation stayed
		// unconsumed and the completion barrier held forever.
		//
		// Forwarded VERBATIM: the hook is the host's own settlement boundary
		// and the runtime neither decides nor observes an outcome.
		onToolResultCommitted: agentConfig.onToolResultCommitted,
		runEndTelemetryProperties: input.runEndTelemetryProperties,
		initialMessages: input.initialMessages,
		completionPolicy:
			input.completionPolicy === null
				? undefined
				: (input.completionPolicy ?? agentConfig.completionPolicy),
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (R1): forward the
		// runtime-owned execution-stagnation recovery policy. It is OPT-IN:
		// absent means the runtime behaves exactly as before.
		executionStagnationPolicy: agentConfig.executionStagnationPolicy,
		// ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01 (AMENDMENT-01):
		// forward the OPT-IN, host-supplied recovery-only generation
		// override policy. It is OPT-IN and DEFAULT_OFF: absent means the
		// runtime behaves exactly as before — no override is ever armed and
		// no request ever carries a different output allowance.
		recoveryOutputOverridePolicy: agentConfig.recoveryOutputOverridePolicy,
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01 (R2): forward
		// the runtime-owned bounded-objective recovery policy. It is OPT-IN:
		// absent means the runtime behaves exactly as before — no selection
		// inference, no dispatch, no accounting.
		boundedObjectivePolicy: agentConfig.boundedObjectivePolicy,
		// ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01):
		// forward the OPT-IN, host-supplied R2 selection observation sink so
		// the agent runtime can report the selector's actual RESPONSE and the
		// exact validation disposition.
		//
		// It is READ-ONLY: the runtime REPORTS facts through it and never
		// reads a decision back, so it cannot influence the selection, the
		// validation, or the completion authority. When absent (the default)
		// the runtime pays a single null check and behaves exactly as
		// before.
		boundedObjectiveSelectionTraceSink:
			agentConfig.boundedObjectiveSelectionTraceSink,
		maxIterations: agentConfig.maxIterations,
		// HCE-02 CORRECTION-01 (W0): forward the operator-authorized resource
		// limits so the task-authority owner (the runtime host) can construct
		// and CONSERVE one envelope per task. DEFAULT OFF when absent.
		resourceLimits: agentConfig.resourceLimits,
		// HCE-02 CORRECTION-01 (W0): the envelope the TASK OWNER (runtime host)
		// owns for this session. Passing it here is what makes runtime
		// recreation conserve the same authorization instead of minting one.
		resourceBudget: agentConfig.resourceBudget,
		// ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1):
		// forward the QUALIFIED CONSTRUCTION PROVENANCE the task owner (the
		// runtime host) published. It is ABSENT unless the host established it
		// at its own construction boundary, so an SDK consumer building this
		// config directly stays LEGACY by default.
		taskGlobalInferenceAuthority: agentConfig.taskGlobalInferenceAuthority,
		toolExecution,
		toolPolicies: agentConfig.toolPolicies,
		toolContextMetadata: input.toolContextMetadata,
		requestToolApproval: agentConfig.requestToolApproval,
	};

	return config;
}

// =============================================================================
// Helpers
// =============================================================================

/**
 * Collect the provider-/reasoning-related fields from `AgentConfig`
 * into `AgentRuntimeConfig.modelOptions`. Kept undefined when every
 * field is undefined so the runtime does not receive an empty object.
 */
export function buildModelOptions(
	config: AgentConfig,
): Record<string, unknown> | undefined {
	const options: Record<string, unknown> = {};
	if (config.thinking !== undefined) {
		options.thinking = config.thinking;
	}
	if (config.reasoningEffort !== undefined) {
		options.reasoningEffort = config.reasoningEffort;
	}
	if (config.thinkingBudgetTokens !== undefined) {
		options.thinkingBudgetTokens = config.thinkingBudgetTokens;
	}
	if (config.maxTokensPerTurn !== undefined) {
		options.maxTokensPerTurn = config.maxTokensPerTurn;
	}
	if (config.temperature !== undefined) {
		options.temperature = config.temperature;
	}
	if (config.apiTimeoutMs !== undefined) {
		options.apiTimeoutMs = config.apiTimeoutMs;
	}
	return Object.keys(options).length > 0 ? options : undefined;
}

/**
 * Compose `messageModelInfo` from the provider-related fields per
 * §3.2.1: `{ id: modelId, provider: providerId, family:
 * providerConfig?.family }`.
 */
export function buildMessageModelInfo(
	config: AgentConfig,
): AgentMessage["modelInfo"] {
	const family = (config.providerConfig as { family?: string } | undefined)
		?.family;
	return {
		id: config.modelId,
		provider: config.providerId,
		family,
	};
}

/**
 * `"parallel"` when `maxParallelToolCalls ≥ 2`, `"sequential"` when
 * `1`, `undefined` when the caller did not specify.
 */
export function resolveToolExecution(
	maxParallelToolCalls: number | undefined,
): "sequential" | "parallel" | undefined {
	if (maxParallelToolCalls === undefined) {
		return undefined;
	}
	return maxParallelToolCalls >= 2 ? "parallel" : "sequential";
}
