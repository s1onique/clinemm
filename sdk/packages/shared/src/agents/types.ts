/**
 * Agent Types and Zod Schemas
 *
 * Canonical type definitions for agent configuration, events, hooks,
 * extensions, and results.
 *
 * ProviderConfig is left as `unknown` here so that shared stays
 * dependency-free of @cline/llms. Consuming packages narrow it
 * via re-exports. ModelInfo lives in shared (../llms/model-info)
 * and is used directly.
 */

import { z } from "zod";
import type {
	AgentCompletionGateDecision,
	AgentRuntimeHooks,
	AgentTool,
	ProviderErrorClass,
} from "../agent";
import type { ExtensionContext } from "../extensions/context";
import type {
	AgentExtensionApi,
	AgentExtensionHooks,
	AgentExtensionRegistry as AgentExtensionRegistryGeneric,
	ContributionRegistryExtension,
	PluginManifest,
	PluginSetupContext,
} from "../extensions/contribution-registry";
import type { HookControl } from "../hooks/contracts";
import type { GeneratedMedia } from "../llms/media";
import type { Message, MessageWithMetadata } from "../llms/messages";
import type { ModelInfo } from "../llms/model-info";
import type { PolicyRefusal } from "../llms/tools";
import { ModelInfoSchema } from "../llms/model-info";
import type { ModelTool } from "../llms/model-tools";
import {
	type ReasoningEffort,
	ReasoningEffortSchema,
} from "../llms/reasoning-options";
// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the optional
// decision reason the host predicate may report alongside the boolean.
import type { LoopObservationDecision } from "../runtime/loop-observation-decision";
import type { BoundedObjectivePolicy } from "./bounded-objective";
import type {
	ExecutionStagnationPolicy,
	RecoveryOutputOverridePolicy,
} from "./execution-stagnation";

export {
	REASONING_LEVELS,
	type ReasoningEffort,
	ReasoningEffortSchema,
	type ReasoningLevel,
	ReasoningLevelSchema,
} from "../llms/reasoning-options";

import type {
	ToolApprovalRequest,
	ToolApprovalResult,
	ToolCallRecord,
	ToolPolicy,
} from "../llms/tools";
import { ToolCallRecordSchema } from "../llms/tools";
import type { BasicLogger } from "../logging/logger";
import type { ITelemetryService } from "../services/telemetry";
import type { WorkspaceInfo } from "../session/workspace";

// =============================================================================
// Agent Events
// =============================================================================

/**
 * Events emitted during agent execution
 */
export type AgentEvent =
	| AgentContentStartEvent
	| AgentContentUpdateEvent
	| AgentContentEndEvent
	| AgentIterationStartEvent
	| AgentIterationEndEvent
	| AgentNoticeEvent
	| AgentUsageEvent
	| AgentDoneEvent
	| AgentErrorEvent;

export type AgentContentType = "text" | "reasoning" | "media" | "tool";

export interface AgentEventMetadata {
	/** Current ID */
	agentId?: string;
	/** Task ID */
	conversationId?: string;
	/** ID of the agent that created this agent */
	parentAgentId?: string | null;
}

export interface AgentContentStartEvent extends AgentEventMetadata {
	type: "content_start";
	contentType: AgentContentType;
	/** The text chunk received from the model */
	text?: string;
	/** Accumulated text so far in this turn */
	accumulated?: string;
	/** The reasoning/thinking text from the model */
	reasoning?: string;
	/** Whether this is redacted reasoning */
	redacted?: boolean;
	/** Name of the tool being called */
	toolName?: string;
	/** Unique identifier for this tool call */
	toolCallId?: string;
	/** Input being passed to the tool */
	input?: unknown;
	/** Where a model tool is executed; absent for ordinary local tools. */
	execution?: "client" | "provider";
}

export interface AgentContentUpdateEvent extends AgentEventMetadata {
	type: "content_update";
	contentType: "tool";
	/** Name of the tool emitting progress */
	toolName?: string;
	/** Unique identifier for this tool call */
	toolCallId?: string;
	/** Partial result emitted by the tool */
	update: unknown;
}

export interface AgentContentEndEvent extends AgentEventMetadata {
	type: "content_end";
	contentType: AgentContentType;
	/** Final text generated for this turn */
	text?: string;
	/** Final reasoning/thinking text generated for this turn */
	reasoning?: string;
	/** Generated media returned by the model. */
	media?: GeneratedMedia;
	/** Name of the tool that completed */
	toolName?: string;
	/** Unique identifier for this tool call */
	toolCallId?: string;
	/** Output from the tool */
	output?: unknown;
	/** Error message if the tool failed */
	error?: string;
	/** Time taken in milliseconds for tool content */
	durationMs?: number;
	/** Where a model tool is executed; absent for ordinary local tools. */
	execution?: "client" | "provider";
	/**
	 * ACT-CLINEMM-REJECTED-COMMAND-PRESENTATION-TRUTH01: lifecycle
	 * disposition of the tool content block, discriminated at the
	 * runtime boundary where the fact is known. Distinct from the
	 * structured `ToolRuntimeOutcome.failureClass`: this field is the
	 * narrow lifecycle signal the webview needs to present a command
	 * row truthfully — "executed" vs "rejected before execution".
	 *
	 * Set ONLY for `contentType: "tool"` events; omitted for text and
	 * reasoning content, which have no execution lifecycle.
	 *
	 * "executed"                  ⇒ the tool's executor was invoked.
	 *                                The result may still be an error;
	 *                                downstream consumers may consult
	 *                                the structured `error` / `output`
	 *                                / `durationMs` fields on this
	 *                                event to differentiate success
	 *                                from executed-but-failed. Note:
	 *                                the VS Code webview
	 *                                `CommandOutputRow` status pill
	 *                                currently renders `Completed`
	 *                                for any `executed` row whose
	 *                                `commandCompleted` is true (no
	 *                                separate `Failed` pill yet);
	 *                                presence of an error body is
	 *                                surfaced through the existing
	 *                                error-rendering path, not
	 *                                through this field.
	 * "rejected_before_execution" ⇒ the runtime declined to invoke the
	 *                                executor (input parse error, policy
	 *                                deny, user reject, etc.). No
	 *                                approval was requested if the
	 *                                decision happened before the
	 *                                approval callback ran; consult the
	 *                                structured failure class for the
	 *                                exact reason. The webview must
	 *                                present this as a request-lifecycle
	 *                                rejection, NOT as an
	 *                                approval-pending prompt and NOT
	 *                                as an execution result.
	 *
	 * ABSENT for consumers and producers that pre-date the field.
	 * Translation code MUST treat absence as opaque — do not
	 * synthesize "executed" from absence.
	 */
	executionDisposition?: "executed" | "rejected_before_execution";
	/**
	 * ACT-CLINEMM-ALM-05-C1 (R3): the TRUSTED, host-established typed policy
	 * refusal for THIS scoped occurrence, when the runtime stamped one on the
	 * tool-result part.
	 *
	 * It is decoded here through the STRICT `decodePolicyRefusal` — a shape-
	 * valid but untrusted payload (tool output, MCP payload, model text) never
	 * populates it, because the runtime writes it ONLY from the host's own
	 * deny decision. Presentation consumers MUST use THIS typed value to render
	 * a policy-refused status and MUST NOT infer it from the free-text
	 * `error` string.
	 *
	 * ABSENT for every other outcome (ordinary allow, operator decline, tool
	 * failure, cancellation): absence means "no trusted policy refusal".
	 */
	policyRefusal?: PolicyRefusal;
}

export interface AgentIterationStartEvent extends AgentEventMetadata {
	type: "iteration_start";
	/** The iteration number (1-based) */
	iteration: number;
	/**
	 * ACT-CLINEMM-OPD-01-C3-C6 — the execution-run identity of the run that
	 * published this iteration (`AgentRuntimeEvent` `turn-started` snapshot
	 * `runId`). This is an INDEPENDENT identity publication that reaches the
	 * host BEFORE any terminal `done` for the same run, so the accepted
	 * current-occurrence authority never has to infer ownership from the
	 * terminal event itself. ABSENT for legacy producers that pre-date the
	 * field; consumers MUST treat absence as "no independent identity
	 * available", never as a synthesized owner.
	 */
	runId?: string;
}

export interface AgentIterationEndEvent extends AgentEventMetadata {
	type: "iteration_end";
	/** The iteration number that just completed */
	iteration: number;
	/** Whether this iteration had any tool calls */
	hadToolCalls: boolean;
	/** Number of tool calls in this iteration */
	toolCallCount: number;
}

export interface AgentUsageEvent extends AgentEventMetadata {
	type: "usage";
	/** Number of input tokens for this turn */
	inputTokens: number;
	/** Number of output tokens for this turn */
	outputTokens: number;
	/** Tokens read from cache */
	cacheReadTokens?: number;
	/** Tokens written to cache */
	cacheWriteTokens?: number;
	/** Cost for this turn */
	cost?: number;
	/** Reasoning/thinking tokens for this turn, already excluded from outputTokens */
	reasoningTokenCount?: number;

	/** Accumulated totals */
	totalInputTokens: number;
	totalCacheReadTokens?: number;
	totalCacheWriteTokens?: number;
	totalOutputTokens: number;
	totalCost?: number;

	/**
	 * ACT-CLINEMM-CTX-01-C1 (C1-BRIDGE / R08): the REQUEST-BOUND ATTRIBUTION
	 * of the usage this event reports.
	 *
	 * `inputTokens`/`totalInputTokens` above are the AGGREGATE EXPENDITURE of
	 * the turn: the production retry middleware sums every PHYSICAL ATTEMPT,
	 * because the provider billed every one of them. They are NOT the context
	 * occupancy of any one request, and they are never substituted for it.
	 *
	 * The fields below carry the incumbent CMP09 PHYSICAL-REQUEST OCCUPANCY
	 * AUTHORITY and the request-bound model identity / capacity through the
	 * owning SDK event seam, so the host never has to reconstruct them from
	 * aggregate usage or from mutable current-model state.
	 *
	 * ALL of them are OPTIONAL and carried VERBATIM. A record that
	 * established no authority carries none: nothing here is synthesized,
	 * divided or clamped, and an absent field means "not established on this
	 * route" — never a measured zero.
	 */

	/**
	 * The CMP09 three-valued occupancy authority, verbatim.
	 *   "single"  ONE physical attempt — the aggregate IS the occupancy;
	 *   "known"   the SERVED attempt's own prompt size is the occupancy;
	 *   "unknown" EXPLICIT DENIAL — the aggregate covers an unknown number
	 *             of requests, so it establishes NO request's occupancy.
	 * Absent when no authority was established at all.
	 */
	requestOccupancy?: {
		readonly state: "single" | "known" | "unknown";
		readonly value?: number;
		/** Physical-attempt cardinality the aggregate covers, when known. */
		readonly attemptCount?: number;
		/** Usage-bearing attempt scope, when the producer established it. */
		readonly usageAttemptCount?: number;
	};
	/**
	 * The model identity that actually governed THIS request.
	 */
	modelId?: string;
	/**
	 * The EFFECTIVE INPUT CAPACITY (window/budget) of this request, when the
	 * route establishes one. Never derived from the model window by
	 * assumption, and never defaulted.
	 */
	effectiveCapacity?: number;
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3) — the NOMINAL configured model
	 * context window this request ran against. A WINDOW, never an input
	 * budget, and never substituted for one.
	 */
	modelContextWindow?: number;
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3) — which quantity `effectiveCapacity`
	 * actually IS: the request-bound EFFECTIVE INPUT BUDGET, or the model
	 * context window used as the denominator. Absent when not established.
	 */
	effectiveCapacityScope?: "inputBudget" | "modelWindow";
	/**
	 * The REAL source occurrence identity of this request (the runtime's
	 * preparation/request identity). Never a delivery ordinal, a payload hash
	 * or a timestamp.
	 */
	occurrenceId?: string;
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D01/D02) — the EXECUTION-RUN identity that OWNED
	 * this usage, transported verbatim from the runtime's own snapshot exactly
	 * as `iteration_start` already transports it (OPD-01-C3-C6).
	 *
	 * It is the identity of the ACCEPTED OWNER OCCURRENCE the delivery belongs
	 * to, so the host binds an observation to its REAL owning incarnation
	 * instead of attributing a late delivery to whatever task happens to be
	 * current. ABSENT when the producer established none — never synthesized.
	 */
	runId?: string;
}

export interface AgentNoticeEvent extends AgentEventMetadata {
	type: "notice";
	noticeType: "recovery" | "stop" | "status";
	message: string;
	displayRole?: "system" | "status";
	reason?:
		| "api_error"
		| "invalid_tool_call"
		| "completion_without_submit"
		| "tool_execution_failed"
		| "mistake_limit"
		| "auto_compaction"
		| "manual_compaction"
		| "compaction_budget_emergency";
	metadata?: Record<string, unknown>;
}

export interface AgentDoneEvent extends AgentEventMetadata {
	type: "done";
	/** The reason the agent stopped */
	reason: AgentFinishReason;
	/** Final text output */
	text: string;
	/** Total number of iterations */
	iterations: number;
	/** Aggregated usage information */
	usage?: LegacyAgentUsage;
	/**
	 * ACT-CLINEMM-OPD-01-C3 — THE EXECUTION-RUN IDENTITY of the run whose
	 * terminal disposition this event reports.
	 *
	 * It is the runtime's OWN run identity (`AgentRunResult.runId` /
	 * `this.state.runId`), i.e. the same identity the runtime's terminal
	 * observation (`run_terminated`) carries. It is what lets an ACCEPTED
	 * interruption transition bind to the APPLIED terminal outcome of a
	 * specific execution occurrence instead of a session, a timestamp or a
	 * recency window.
	 *
	 * OPTIONAL and additive: a producer that does not have a run identity
	 * omits it (never synthesizes one), and a consumer that does not receive
	 * it cannot bind any occurrence — it degrades to `unavailable`.
	 */
	runId?: string;
	/**
	 * ACT-CLINEMM-OPD-03-C3 — THE APPLIED-STOP OPERATIONAL FACT carried on the
	 * operational terminal event.
	 *
	 * It is the runtime's OWN committed application fact (built at the
	 * boundary that commits the terminal disposition), so the host can decide
	 * the lifecycle WITHOUT consulting diagnostic retention: the decision is
	 * identical whether diagnostic tracing is OFF or ON (I10).
	 *
	 * ABSENT when no controlled stop was applied. A consumer that does not
	 * receive it must fail closed rather than infer an application.
	 */
	appliedStop?: import("../agent").AgentAppliedStopRecord;
}

export interface AgentErrorEvent extends AgentEventMetadata {
	type: "error";
	/** The error that occurred */
	error: Error;
	/** Classification of the provider error, when known. */
	errorClass?: ProviderErrorClass;
	/** Whether the error is recoverable */
	recoverable: boolean;
	/** Current iteration when error occurred */
	iteration: number;
}

export interface ConsecutiveMistakeLimitContext {
	iteration: number;
	consecutiveMistakes: number;
	maxConsecutiveMistakes: number;
	reason: "api_error" | "invalid_tool_call" | "tool_execution_failed";
	details?: string;
}

export type ConsecutiveMistakeLimitDecision =
	| {
			action: "continue";
			/**
			 * Optional guidance appended as a user message before continuing.
			 */
			guidance?: string;
	  }
	| {
			action: "stop";
			/**
			 * Optional reason surfaced when stopping due to the limit.
			 */
			reason?: string;
	  };

export interface LoopDetectionConfig {
	softThreshold: number;
	hardThreshold: number;
}

export interface AgentExecutionConfig {
	/**
	 * Maximum consecutive internal mistakes before escalation.
	 * Mistakes include API turn failures, invalid/missing tool-call arguments,
	 * and iterations where every executed tool call fails.
	 * @default 6
	 */
	maxConsecutiveMistakes?: number;
	/**
	 * After this many consecutive iterations with tool calls,
	 * inject a reminder text block asking the agent to answer if it has enough info.
	 * Set to `0` or omit to disable.
	 * @default 0
	 */
	reminderAfterIterations?: number;
	/**
	 * Custom reminder text to inject after `reminderAfterIterations`.
	 * @default "REMINDER: If you have gathered enough information to answer the user's question, please provide your final answer now without using any more tools."
	 */
	reminderText?: string;
	/**
	 * Repeated tool call loop detection. When enabled, the agent detects
	 * consecutive identical tool calls and intervenes:
	 * - At `softThreshold`: injects a recovery notice urging a different approach.
	 * - At `hardThreshold`: triggers the consecutive-mistake-limit decision path.
	 *
	 * Set to `false` to explicitly disable. Omit or leave `undefined` for no detection.
	 * The CLI enables this by default with `{ softThreshold: 3, hardThreshold: 5 }`.
	 */
	loopDetection?: false | Partial<LoopDetectionConfig>;
	/**
	 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01).
	 *
	 * Host-supplied AUTHORITATIVE predicate that decides whether a tool call is
	 * an authorized, bounded observation of an already-executing background job
	 * rather than an ordinary repeated attempt to perform an action.
	 *
	 * WHY THIS IS HOST-SUPPLIED
	 * -------------------------
	 * The job lifecycle authority (`CommandJobManager`) lives in the host, not
	 * in this package. The loop detector therefore cannot consult job authority
	 * directly across the package boundary, and it must never invent eligibility
	 * itself (I11).
	 *
	 * THE PREDICATE MUST BE AUTHORITY-DERIVED
	 * ---------------------------------------
	 * It may return `true` ONLY when the runtime can establish, from existing
	 * authorities: recognized observation operation AND authoritative job
	 * identity AND authorized ownership AND legitimate observable lifecycle
	 * state AND applicable deadline/budget validity AND no applicable
	 * cancellation or terminal prohibition.
	 *
	 * Insufficient (and therefore prohibited) bases: tool name alone;
	 * model-generated descriptions; a model-supplied `status: running` field;
	 * arbitrary strings resembling job IDs; words such as `wait`/`poll`/
	 * `observe`; prior successful tool execution; the model's stated intention.
	 *
	 * SEMANTICS WHEN ELIGIBLE
	 * -----------------------
	 * An eligible call is NOT fed to the ordinary loop tracker at all, so
	 * detector state (`lastToolName`, `lastToolSignature`,
	 * `consecutiveIdenticalCount`) is left exactly as it was. It neither
	 * advances nor resets ordinary counters, so inserting a legitimate
	 * observation cannot launder an ordinary repetition (I10).
	 *
	 * This grants loop-treatment ONLY. It never extends a command deadline, an
	 * observation deadline, a maximum execution duration, an existing resource
	 * limit, explicit cancellation, or existing TWL enforcement (I05/I08/I09).
	 * It is consulted at adjudication only and does NOT replace authoritative
	 * execution-time ownership and lifecycle validation, so it introduces no
	 * time-of-check/time-of-use authorization gap.
	 *
	 * Omitted, or returning `false` / throwing, means NOT eligible: behavior is
	 * exactly incumbent (fail closed).
	 *
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01) — the
	 * OPTIONAL DECISION REASON.
	 *
	 * The boolean contract above is UNCHANGED. The reason is reported
	 * through the SEPARATE `describeObservationDecision` companion below, so
	 * every existing caller of this predicate keeps receiving a bare
	 * boolean.
	 *
	 * WHY THE REASON MUST COME FROM THE PREDICATE
	 * -------------------------------------------
	 * The adjudicator can only see a boolean, so it cannot tell a refusal
	 * caused by an unknown target from one caused by an owner mismatch. The
	 * reason lives INSIDE the host predicate (and, behind it, inside the job
	 * lifecycle authority), so the predicate must report it.
	 *
	 * The reason is reported from the SAME evaluation that produced the
	 * boolean — never from a second evaluation. A second evaluation would
	 * observe a LATER lifecycle state and would manufacture evidence that
	 * differs from the decision actually made.
	 *
	 * The reason is used ONLY for read-only observation. It never influences
	 * admission, waiting, abort, cancellation or continuation.
	 */
	isAuthorizedBoundedObservation?: (call: {
		name: string;
		input: unknown;
	}) => boolean;
	/**
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
	 *
	 * The OPTIONAL reason-reporting companion to
	 * {@link isAuthorizedBoundedObservation}.
	 *
	 * When supplied, the adjudicator consults it INSTEAD of the boolean
	 * predicate — never in addition to it — so the reported reason comes from
	 * the SAME evaluation that produced the decision. There is therefore NO
	 * second eligibility evaluation.
	 *
	 * Omitted means the adjudicator observes only the incumbent boolean
	 * predicate, and no decision reason is reported at all.
	 */
	describeObservationDecision?: (call: {
		name: string;
		input: unknown;
	}) => LoopObservationDecision;
}

// =============================================================================
// Hooks
// =============================================================================

/**
 * Hook error handling behavior.
 * - "ignore": swallow hook errors and continue agent execution
 * - "throw": fail agent execution when a hook throws
 */
export type HookErrorMode = "ignore" | "throw";

/**
 * Common controls supported by lifecycle hooks.
 */
export type AgentHookControl = Omit<HookControl, "appendMessages"> & {
	/**
	 * Optional messages appended to history.
	 * Primarily used by before-agent-start hook stages.
	 */
	appendMessages?: Message[];
	/**
	 * Optional replacement message history.
	 * Primarily used by before-agent-start hooks and host-owned context pipelines.
	 */
	replaceMessages?: Message[];
};

export interface AgentHookRunStartContext {
	/**
	 * ID of the agent
	 */
	agentId: string;
	/**
	 * Session ID
	 */
	conversationId: string;
	/**
	 * ID of the agent that spawned the agent that is executing this run
	 */
	parentAgentId: string | null;
	/**
	 * The prompt submitted by user
	 */
	userMessage: string;
}

export interface AgentHookScheduleContext {
	scheduleId: string;
	executionId?: string;
	trigger: "scheduled" | "manual";
	triggeredAt?: string;
}

/**
 * Workspace location fields shared by session-scoped and run-scoped contexts.
 *
 * These fields are always sourced from the host session config — never from
 * `process.cwd()`. Plugins and hooks must use these values when they need to
 * resolve paths relative to the session's working directory or project root,
 * because the `--cwd` CLI flag sets the session cwd without calling
 * `process.chdir()`, so `process.cwd()` may return the wrong path.
 */
export interface SessionWorkspaceEnv {
	/**
	 * The session's active working directory as configured by the host (e.g.
	 * via `--cwd`). Always accurate — never use `process.cwd()` in plugins or
	 * hooks; use this field instead.
	 */
	cwd?: string;
	/**
	 * The workspace / project root when it differs from `cwd`. Global plugins
	 * installed outside the project should use this rather than
	 * `import.meta.url` tricks or `process.cwd()`.
	 */
	workspaceRoot?: string;
	/**
	 * Structured workspace and git metadata for the session.
	 *
	 * Contains the same information as the `{{CLINE_METADATA}}` block in the
	 * system prompt but in structured form: `rootPath`, `hint`,
	 * `associatedRemoteUrls`, `latestGitCommitHash`, `latestGitBranchName`.
	 *
	 * Plugins and hooks can use this for branch-aware logic, commit
	 * attribution, or tooling integrations without running their own `git`
	 * calls. Populated once per session at session-start time.
	 */
	workspaceInfo?: WorkspaceInfo;
}

/**
 * Fired exactly once for the lifetime of an agent conversation, before the
 * first run starts. This is the right place for session-scoped setup.
 */
export interface AgentHookSessionStartContext extends SessionWorkspaceEnv {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	schedule?: AgentHookScheduleContext;
}

/**
 * Fired once per `run()` / `continue()` invocation after user input has been
 * accepted and before the loop enters its first iteration.
 */
export interface AgentHookRunEndContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	result: AgentResult;
}

/**
 * Fired at the top of every loop iteration, before any turn-level prompt or
 * model preparation occurs.
 */
export interface AgentHookIterationStartContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
}

export interface AgentHookIterationEndContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	hadToolCalls: boolean;
	toolCallCount: number;
}

export interface AgentHookTurnStartContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	messages: Message[];
}

/**
 * Fired immediately before the model call for an iteration.
 *
 * Compared with `onIterationStart`, this hook runs later: after turn-start
 * processing and with the exact message list that will be sent to the model.
 * It can still influence the upcoming turn by replacing the system prompt,
 * appending messages, or cancelling the run.
 */
export interface AgentHookBeforeAgentStartContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	systemPrompt: string;
	messages: Message[];
}

export interface AgentHookTurnEndContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	turn: ProcessedTurn;
}

export interface AgentHookToolCallStartContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	call: PendingToolCall;
}

export interface AgentHookToolCallEndContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	record: ToolCallRecord;
}

export interface AgentHookErrorContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	error: Error;
}

export interface AgentHookStopErrorContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	error: Error;
}

export interface AgentHookSessionShutdownContext {
	agentId: string;
	conversationId: string;
	/** Stable core session id for the root session, when provided by the host. */
	sessionId?: string;
	parentAgentId: string | null;
	/**
	 * Optional reason for shutdown (e.g. "ctrl_d", "process_exit")
	 */
	reason?: string;
}

// =============================================================================
// Extensions
// =============================================================================

export interface AgentExtensionRuntimeEventContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	event: AgentEvent;
}

export interface AgentExtensionSessionStartContext extends SessionWorkspaceEnv {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	schedule?: AgentHookScheduleContext;
}

export interface AgentExtensionSessionShutdownContext {
	agentId: string;
	conversationId: string;
	/** Stable core session id for the root session, when provided by the host. */
	sessionId?: string;
	parentAgentId: string | null;
	reason?: string;
}

export interface AgentExtensionContext extends PluginSetupContext {}

export interface AgentExtension
	extends ContributionRegistryExtension<AgentTool, Message[]> {
	name: string;
	manifest: PluginManifest;
	hooks?: AgentExtensionHooks;
	setup?: (
		api: AgentExtensionApi<AgentTool, Message[]>,
		ctx: AgentExtensionContext,
	) => void | Promise<void>;
}

export type AgentLoopExtensionRegistry = AgentExtensionRegistryGeneric<
	AgentTool,
	Message
>;

/**
 * Lifecycle hooks for observing or influencing agent execution.
 */
export type AgentHooks = Partial<AgentRuntimeHooks>;

// =============================================================================
// Agent Finish Reasons
// =============================================================================

/**
 * Reasons why the agent stopped executing
 */
export type AgentFinishReason =
	| "completed" // Normal completion (no more tool calls)
	| "max_iterations" // Hit the maximum iteration limit
	| "aborted" // User or system aborted
	| "mistake_limit" // Stopped after repeated recoverable mistakes
	| "error"; // Unrecoverable error occurred

export const AgentFinishReasonSchema = z.enum([
	"completed",
	"max_iterations",
	"aborted",
	"mistake_limit",
	"error",
]);

// =============================================================================
// Agent Usage
// =============================================================================

/**
 * Aggregated token usage and cost information (legacy, host-facing shape).
 *
 * Renamed from `AgentUsage` to make room for the runtime's stricter
 * `AgentUsage` (see `../agent.ts`). Retained because
 * the host-facing `AgentResult`/`AgentUsageEvent` surface and the
 * `AgentUsageSchema` Zod schema use this more-permissive shape (all
 * cache/cost fields optional). The facade adapter converts between the
 * two shapes at runtime.
 */
export interface LegacyAgentUsage {
	/** Total input tokens across all iterations */
	inputTokens: number;
	/** Total output tokens across all iterations */
	outputTokens: number;
	/** Total tokens read from cache */
	cacheReadTokens?: number;
	/** Total tokens written to cache */
	cacheWriteTokens?: number;
	/** Total cost in dollars */
	totalCost?: number;
}

export const AgentUsageSchema = z.object({
	inputTokens: z.number(),
	outputTokens: z.number(),
	cacheReadTokens: z.number().optional(),
	cacheWriteTokens: z.number().optional(),
	totalCost: z.number().optional(),
});

export interface AgentPrepareTurnContext {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	messages: MessageWithMetadata[];
	apiMessages: MessageWithMetadata[];
	abortSignal: AbortSignal;
	systemPrompt: string;
	tools: AgentTool[];
	model: {
		id: string;
		provider: string;
		info?: ModelInfo;
	};
	/**
	 * Set when the previous model request was rejected as exceeding the
	 * model's context window; asks the prepare-turn pipeline to force a
	 * compaction rather than trust its token estimates.
	 */
	overflowRecovery?: boolean;
	/**
	 * Input tokens the provider actually counted for the previous request this
	 * run, when available. Compaction uses it as a floor on its own char-based
	 * estimate, which under-counts dense content (disassembly, pixel dumps) and
	 * can otherwise let the real context grow past the window without triggering.
	 */
	previousRequestInputTokens?: number;
	emitStatusNotice?: (
		message: string,
		metadata?: Record<string, unknown>,
	) => void;
}

export interface AgentPrepareTurnResult {
	messages?: MessageWithMetadata[];
	systemPrompt?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (thirty-seventh-pass, attempt 2): HOST_WRAPPER_W_FORWARD.
	 *
	 * The producer-side prepareTurn seam
	 * (`createCompactionStateAwarePrepareTurn`) publishes
	 * `currentWorkingContextEstimate` on every successful
	 * prepareTurn. The `AgentRuntime.prepareTurnForModelRequest`
	 * consumer at sdk/packages/agents/src/agent-runtime.ts:2601
	 * reads this field verbatim and surfaces it as
	 * `state.currentWorkingContextEstimate` (W).
	 *
	 * Before this field was added, the host-side wrapper at
	 * `SessionRuntime.createRuntimePrepareTurn` (sdk/packages/
	 * core/src/runtime/orchestration/session-runtime-orchestrator.
	 * ts:1130-1181) declared its return type as
	 * `{ messages?, systemPrompt? }` and STRIPPED
	 * `currentWorkingContextEstimate` from the producer's return
	 * value. That caused the live runtime trace to observe
	 * `prepareTurnW: undefined` on every prepareTurn (see session
	 * `1788440371166_9hf7u`) even though the producer correctly
	 * set W.
	 *
	 * Add this field on `AgentPrepareTurnResult` (the
	 * SDK adapter's narrow type) so the wrapper can forward W
	 * verbatim. ADDITIVE-OPTIONAL — preserves the
	 * `AgentRuntimePrepareTurnResult` shape from
	 * sdk/packages/shared/src/agent.ts:598 (where this field
	 * already exists). No new public API; no schema bump; the
	 * interface is the canonical host-facing contract.
	 */
	currentWorkingContextEstimate?: number;
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the EFFECTIVE
	 * request-input ceiling the host enforces for this turn.
	 *
	 * Forwarded verbatim so the agent runtime can enforce the SAME ceiling
	 * against the FINAL provider request — after the `beforeModel` hooks have
	 * had the chance to replace the messages or the tool inventory. The
	 * runtime never resolves, relaxes, or invents a limit of its own.
	 *
	 * ADDITIVE-OPTIONAL, mirroring
	 * `AgentRuntimePrepareTurnResult.maxRequestTokens` in
	 * sdk/packages/shared/src/agent.ts. A host that publishes no ceiling
	 * leaves the runtime-side check disabled.
	 */
	maxRequestTokens?: number;
}

// =============================================================================
// Agent Result
// =============================================================================

/**
 * Result returned from Agent.run()
 */
export interface AgentResult {
	/** Final text output from the agent */
	text: string;
	/** Aggregated token usage and cost */
	usage: LegacyAgentUsage;
	/** Full conversation history */
	messages: MessageWithMetadata[];
	/** All tool calls made during execution */
	toolCalls: ToolCallRecord[];
	/** Number of loop iterations */
	iterations: number;
	/** Why the agent stopped */
	finishReason: AgentFinishReason;
	/** Model information used */
	model: {
		id: string;
		provider: string;
		info?: ModelInfo;
	};
	/** Start time of the run */
	startedAt: Date;
	/** End time of the run */
	endedAt: Date;
	/** Total duration in milliseconds */
	durationMs: number;
}

export const AgentResultSchema = z.object({
	text: z.string(),
	usage: AgentUsageSchema,
	messages: z.array(z.custom<MessageWithMetadata>()),
	toolCalls: z.array(ToolCallRecordSchema),
	iterations: z.number(),
	finishReason: AgentFinishReasonSchema,
	model: z.object({
		id: z.string(),
		provider: z.string(),
		info: ModelInfoSchema.optional(),
	}),
	startedAt: z.date(),
	endedAt: z.date(),
	durationMs: z.number(),
});

// =============================================================================
// Agent Configuration
// =============================================================================

/**
 * Configuration for creating an Agent
 */
export interface AgentConfig {
	/** Stable end-user identity used for provider and observability metadata. */
	distinctId?: string;
	/**
	 * Core/hub runtime session identifier.
	 *
	 * The host-owned lifecycle id for this task/session. Core uses it for
	 * persistence, event routing, abort/stop operations, and approval delivery.
	 * This is intentionally separate from `conversationId`, which identifies the
	 * model transcript managed by the agent runtime.
	 */
	sessionId?: string;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: optional read-only observation
	 * sink used to report observable model behavior (request boundaries,
	 * tool boundaries, loop-detector verdicts, compaction boundaries).
	 *
	 * The runtime never reads a decision back from the sink, so it cannot
	 * influence execution. When absent the runtime is observationally inert.
	 */
	modelBehaviorTraceSink?: import("../runtime/model-behavior-trace").ModelBehaviorTraceSink;
	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01:
	 * the COMMITTED TOOL-RESULT HANDOFF notification the host configures.
	 *
	 * The host (`vscode-session-host.ts`) configures it to advance the
	 * deferred canonical-observation settlement whose prerequisite is the
	 * committed tool-result handoff (`commitDeferredCanonicalObservations`).
	 * It is forwarded verbatim to `AgentRuntimeConfig`; the runtime neither
	 * decides nor observes an outcome — the host owns the settlement.
	 *
	 * When absent (the default) the runtime pays a single null check per
	 * tool result and behaves bit-identically to a build without it.
	 */
	onToolResultCommitted?: (input: {
		toolCallId: string;
		toolName: string;
		isError: boolean;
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
	compactionShadowSink?: import("../runtime/compaction-shadow").CompactionShadowSink;
	/**
	 * ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01 (AMENDMENT-01):
	 * optional read-only observation sink for the R2 bounded-objective
	 * SELECTION boundary.
	 *
	 * The runtime REPORTS the generated objective text, the parsed proposal,
	 * the exact validation disposition and the failing field or reference.
	 * The runtime never reads a decision back from the sink, so it cannot
	 * influence the selection, the validation, or the completion authority.
	 *
	 * DEFAULT OFF: when absent the runtime is observationally inert.
	 */
	boundedObjectiveSelectionTraceSink?: import("./bounded-objective").BoundedObjectiveSelectionTraceSink;
	/**
	 * HCE-02 CORRECTION-01: operator-authorized resource limits for the TASK
	 * owned by this config (the host-owned session lifetime).
	 *
	 * DEFAULT OFF: when absent, no envelope is ever created and behavior is
	 * identical to before HCE-02. The VSCode/SDK host forwards these limits
	 * from the operator configuration boundary; the task-authority owner
	 * (the runtime host that owns the session) constructs ONE envelope per
	 * session id and passes THAT SAME envelope to every runtime it recreates
	 * for the task. A model or task content can never supply these limits.
	 */
	resourceLimits?: import("../agent").AgentResourceLimits;
	/**
	 * HCE-02 CORRECTION-01 (W0): the TASK-OWNER-supplied envelope. The runtime
	 * host that owns the session lifetime creates it once per task and passes
	 * the SAME instance to every runtime it recreates for that task.
	 */
	resourceBudget?: import("../agent").AgentResourceBudget;
	/**
	 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1) —
	 * THE QUALIFIED CONSTRUCTION PROVENANCE.
	 *
	 * See `AgentRuntimeConfig["taskGlobalInferenceAuthority"]`. Established
	 * ONLY at the qualified host construction boundary; absent (the DEFAULT)
	 * means the incumbent, LEGACY stagnation containment composition.
	 */
	taskGlobalInferenceAuthority?: import("./execution-stagnation").TaskGlobalInferenceAuthority;
	// -------------------------------------------------------------------------
	// Provider Settings
	// -------------------------------------------------------------------------

	/** Provider ID (e.g., "anthropic", "openai", "gemini") */
	providerId: string;
	/** Model ID to use */
	modelId: string;
	/** API key for the provider */
	apiKey?: string;
	/** Custom base URL for the API */
	baseUrl?: string;
	/** Additional headers for API requests */
	headers?: Record<string, string>;
	/**
	 * Called when a run fails with an auth-like provider error (e.g. an OAuth
	 * access token that expired mid-run). Hosts refresh credentials and push
	 * the new key into the runtime via `updateConnection`; returning `true`
	 * makes the runtime retry the failed run once with the refreshed
	 * connection.
	 */
	onAuthError?: () => Promise<boolean>;
	/** Optional provider model catalog overrides */
	knownModels?: Record<string, ModelInfo>;
	/** Optional pre-resolved provider configuration (includes provider-specific fields like aws/gcp). */
	providerConfig?: unknown;
	/**
	 * Optional preloaded conversation history for resume flows.
	 * When provided, start by calling continue() to preserve history.
	 */
	initialMessages?: Message[];

	// -------------------------------------------------------------------------
	// Agent Behavior
	// -------------------------------------------------------------------------

	/** System prompt for the agent */
	systemPrompt: string;
	/** Tools available to the agent */
	tools: AgentTool[];
	/** Provider-executed tools enabled for the selected model. */
	modelTools?: ModelTool[];
	/**
	 * Maximum number of loop iterations
	 * If undefined, no iteration cap is enforced.
	 */
	maxIterations?: number;
	/**
	 * Maximum number of tool calls to execute concurrently in a single iteration.
	 * @default 8
	 */
	maxParallelToolCalls?: number;
	/**
	 * Maximum output tokens per API call
	 */
	maxTokensPerTurn?: number;
	/**
	 * Sampling temperature per API call
	 */
	temperature?: number;
	/**
	 * Timeout for each API call in milliseconds
	 * @default 180000 (3 minutes)
	 */
	apiTimeoutMs?: number;
	/**
	 * Optional runtime file-content loader used when user files are attached.
	 * When omitted, attached files will be represented as loader errors.
	 */
	userFileContentLoader?: (path: string) => Promise<string>;
	/**
	 * Optional metadata merged into every tool execution context.
	 * Hosts can use this to thread runtime-specific identifiers such as session IDs.
	 */
	toolContextMetadata?: Record<string, unknown>;
	/** Execution guardrails and recovery settings. */
	execution?: AgentExecutionConfig;

	// -------------------------------------------------------------------------
	// Reasoning Settings (for capable models)
	// -------------------------------------------------------------------------

	/**
	 * Reasoning effort level
	 */
	reasoningEffort?: ReasoningEffort;
	/**
	 * Maximum tokens for thinking/reasoning
	 */
	thinkingBudgetTokens?: number;
	/**
	 * Enable default thinking/reasoning behavior for supported models.
	 */
	thinking?: boolean;

	// -------------------------------------------------------------------------
	// Callbacks
	// -------------------------------------------------------------------------

	/**
	 * Callback for agent events (streaming, progress, etc.)
	 */
	onEvent?: (event: AgentEvent) => void;
	/**
	 * Lifecycle hooks for observing or influencing agent execution.
	 */
	hooks?: AgentHooks;
	/**
	 * Optional parent agent ID for spawned/delegated runs.
	 * Root agents should leave this undefined.
	 */
	parentAgentId?: string;
	/**
	 * Extension modules that can intercept lifecycle events and register tools/commands.
	 */
	extensions?: AgentExtension[];
	/**
	 * ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01:
	 * operator-owned admission policy for the SINGLE managed extension hook
	 * contribution class (`afterTool` result transformation).
	 *
	 * ABSENT (the default) conserves the incumbent composition route
	 * byte-for-byte and is LEGACY — outside the capability-qualified domain.
	 * When PRESENT the managed route admits an extension's contribution only
	 * when this policy explicitly grants it; a manifest declaration alone
	 * never admits.
	 */
	extensionHookAdmission?: import("../extensions/extension-hook-admission").OperatorExtensionHookAdmissionPolicy;
	/**
	 * How hook errors should be handled.
	 * @default "ignore"
	 */
	hookErrorMode?: HookErrorMode;
	/**
	 * Optional schedule metadata for runs initiated by scheduler services.
	 * Used by session_start lifecycle hooks.
	 */
	schedule?: AgentHookScheduleContext;
	/**
	 * Per-tool execution policy. Tool names not listed here default to enabled + autoApprove.
	 */
	toolPolicies?: Record<string, ToolPolicy>;
	/**
	 * Optional callback to request client approval when a tool policy disables auto-approval.
	 */
	requestToolApproval?: (
		request: ToolApprovalRequest,
	) => Promise<ToolApprovalResult> | ToolApprovalResult;
	/**
	 * Optional callback invoked when consecutive mistakes reach maxConsecutiveMistakes.
	 */
	onConsecutiveMistakeLimitReached?: (
		context: ConsecutiveMistakeLimitContext,
	) =>
		| Promise<ConsecutiveMistakeLimitDecision>
		| ConsecutiveMistakeLimitDecision;
	/**
	 * Optional logger for tracing agent loop lifecycle and recoverable failures.
	 */
	logger?: BasicLogger;
	/**
	 * Optional request projection hook invoked before each model call.
	 *
	 * Returned messages affect only the provider request for the current call.
	 * They do not replace the canonical runtime transcript, are not persisted as
	 * session history, and are not reflected in AgentRunResult.messages.
	 *
	 * Hosts that need durable redaction or normalization must apply it before a
	 * message enters the canonical transcript.
	 */
	prepareTurn?: (
		context: AgentPrepareTurnContext,
	) =>
		| Promise<AgentPrepareTurnResult | undefined>
		| AgentPrepareTurnResult
		| undefined;
	/**
	 * Optional Telemetry service for emitting structured events about agent execution to configured telemetry backends.
	 */
	telemetry?: ITelemetryService;
	/**
	 * Ambient runtime context: user identity, client surface, workspace, logger,
	 * and telemetry. Threaded through to ProviderConfig so handlers can access it.
	 */
	extensionContext?: ExtensionContext;

	// -------------------------------------------------------------------------
	// Completion Guard
	// -------------------------------------------------------------------------

	/**
	 * First-class runtime completion policy. Tool-based completion is resolved
	 * from the final agent tool list, so built-in and plugin tools can opt in
	 * with `lifecycle.completesRun`.
	 *
	 * `completionGuard` runs when the model returns no tool calls.
	 * If it returns a non-empty string, that string is injected as a
	 * system-level nudge and the loop continues instead of completing.
	 * Use this to prevent premature exit when the agent has unfinished
	 * obligations (e.g. in-progress team tasks).
	 */
	completionPolicy?: {
		requireCompletionTool?: boolean;
		completionGuard?: () => string | undefined;
		/**
		 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W3).
		 *
		 * The ASYNCHRONOUS completion constraint, evaluated at the SAME
		 * decision seam as `completionGuard` (the model returned no tool
		 * calls, and the loop is about to declare the run complete).
		 *
		 * A non-empty string HOLDS completion: the text is injected as a
		 * system-level reminder and the loop CONTINUES. `undefined` leaves the
		 * incumbent decision untouched. The gate can therefore only CONSTRAIN
		 * completion — it can never authorize a completion the runtime would
		 * not otherwise perform.
		 *
		 * It is asynchronous because the authority it consults is durable
		 * (a work ledger whose committed state may need to be re-read and
		 * re-evaluated). `completionGuard` stays synchronous for existing
		 * callers.
		 *
		 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) —
		 * A TERMINATING DECISION.
		 *
		 * The gate may also return a TERMINATING decision: `{ terminate: true,
		 * reason }`. The runtime then ends the run as a TRUTHFUL TERMINATION
		 * (`status: "aborted"`), NOT a completion — it never claims success,
		 * never claims a user handoff and never authorizes a resume.
		 *
		 * This seam is the ONLY place where a completion can be REJECTED with
		 * the model's final report already RETAINED in the transcript: the
		 * runtime records the assistant message (`recordAssistantMessage`)
		 * BEFORE it consults this gate. A termination decided at a pre-dispatch
		 * seam would destroy that report, and a termination decided at the
		 * post-model seam would abort before the message was recorded.
		 *
		 * The terminating decision is a REJECTION of the completion attempt,
		 * so it is asked exactly once per completion decision, on the same
		 * paths that ask for a hold.
		 */
		completionGate?: (
			sessionId?: string,
		) =>
			| Promise<string | AgentCompletionGateDecision | undefined>
			| string
			| AgentCompletionGateDecision
			| undefined;
	};
	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (R1).
	 *
	 * The runtime-owned execution-stagnation recovery policy. When enabled,
	 * the agent runtime observes each execution round and, after a
	 * configurable streak of consecutive rounds that produced no productive
	 * step, injects ONE runtime-owned corrective instruction before the next
	 * model request. Execution continues AUTOMATICALLY — no user
	 * confirmation, no new authority, no completion.
	 *
	 * The accounting is RUN-SCOPED and lives on the runtime instance, so it
	 * survives compaction (compaction replaces the PROVIDER REQUEST messages,
	 * never the runtime's canonical transcript or its counters).
	 *
	 * Opt-in: absent means the runtime behaves exactly as before.
	 */
	executionStagnationPolicy?: ExecutionStagnationPolicy;

	/**
	 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-R2-01 (R2).
	 *
	 * The runtime-owned bounded-objective recovery policy.
	 *
	 * R2 is the SECOND recovery stage. It activates ONLY after the R1
	 * corrective-instruction allowance has been exhausted and the trajectory
	 * is STILL unproductive. When it activates, the runtime SELECTS one
	 * bounded, independently verifiable objective derived from the parent
	 * task and makes it the CURRENT EXECUTION TARGET of the next dispatched
	 * model request — materially different from R1's advisory nudge.
	 *
	 * The parent task remains authoritative throughout: the objective is a
	 * child of it, the parent's completion obligations are untouched, and
	 * the parent's terminal completion tool is never invoked on the
	 * objective's behalf.
	 *
	 * The accounting is RUN-SCOPED and lives on the runtime instance, so it
	 * survives compaction (compaction replaces the PROVIDER REQUEST messages,
	 * never the runtime's canonical transcript or its counters).
	 *
	 * Opt-in: absent means the runtime behaves exactly as before.
	 */
	boundedObjectivePolicy?: BoundedObjectivePolicy;

	/**
	 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01.
	 *
	 * The RECOVERY-ONLY GENERATION OVERRIDE policy.
	 *
	 * WHAT IT IS
	 * -----------
	 * A BOUNDED BEHAVIORAL EXPERIMENT, not an established remedy. It
	 * attaches ONE request-local output-budget increase to the next
	 * authorized recovery request, so that a model which repeatedly
	 * exhausts its output allowance gets exactly one attempt with a larger
	 * allowance.
	 *
	 * WHAT IT IS NOT
	 * ---------------
	 * It is NOT a global generation-limit increase, NOT a compaction
	 * threshold change, NOT a provider or model switch, and NOT a new
	 * generation-control architecture. The global default (8192 for
	 * MiniMax-M3.1-Flash at LOW reasoning effort) is untouched.
	 *
	 * SCOPE
	 * -----
	 * The override applies to the ONE logical agent request the runtime
	 * dispatches next. It never leaks into a subsequent normal parent
	 * request, summary generation, PCK inference, R2 objective selection,
	 * another agent, another task, another provider, or persisted model
	 * settings.
	 *
	 * DEFAULT
	 * -------
	 * ABSENT or `enabled: false` means the runtime behaves exactly as
	 * before. This is the DEFAULT_OFF posture: the experiment must be
	 * deliberately enabled for dogfood.
	 */
	recoveryOutputOverridePolicy?: RecoveryOutputOverridePolicy;

	// -------------------------------------------------------------------------
	// Pending User Messages
	// -------------------------------------------------------------------------

	/**
	 * Optional callback invoked at the top of each agent loop iteration
	 * (after the first). If it returns a non-empty string, that string is
	 * injected as a user message into the conversation before the next API
	 * call. This allows the host to feed user input into a running loop
	 * without waiting for the current run to finish.
	 */
	consumePendingUserMessage?: () => string | undefined;

	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
	 *
	 * The OPT-IN adjudication provenance contract.
	 *
	 * When it is absent, the runtime captures no acquisition-time evidence
	 * records and the ordinary path is byte-identical.
	 *
	 * The resolver is an ACQUISITION-TIME instrument: it is called once, when
	 * a tool result is observed, and its answer is stored with the canonical
	 * history. It is never consulted while a candidate is evaluated.
	 */
	adjudication?: {
		readonly revisionResolver?: {
			resolve(input: { sourcePath: string; toolName: string }):
				| Promise<
						| {
								repositoryIdentity: string;
								workspaceRootIdentity: string;
								revision: string;
								contentIdentity: string;
								clean: boolean;
						  }
						| undefined
				  >
				| {
						repositoryIdentity: string;
						workspaceRootIdentity: string;
						revision: string;
						contentIdentity: string;
						clean: boolean;
				  }
				| undefined;
		};
	};

	// -------------------------------------------------------------------------
	// Cancellation
	// -------------------------------------------------------------------------

	/**
	 * Abort signal for cancellation
	 */
	abortSignal?: AbortSignal;
}

export const AgentConfigSchema = z.object({
	distinctId: z.string().optional(),
	sessionId: z.string().optional(),
	// Provider Settings
	providerId: z.string(),
	modelId: z.string(),
	apiKey: z.string().optional(),
	baseUrl: z.string().url().optional(),
	headers: z.record(z.string(), z.string()).optional(),
	knownModels: z.record(z.string(), ModelInfoSchema).optional(),
	providerConfig: z.unknown().optional(),
	initialMessages: z.array(z.custom<Message>()).optional(),

	// Agent Behavior
	systemPrompt: z.string(),
	tools: z.array(z.custom<AgentTool>()),
	modelTools: z.array(z.custom<ModelTool>()).optional(),
	maxIterations: z.number().positive().optional(),
	maxParallelToolCalls: z.number().int().positive().default(8),
	maxTokensPerTurn: z.number().positive().optional(),
	temperature: z.number().nonnegative().optional(),
	apiTimeoutMs: z.number().positive().default(180000),
	userFileContentLoader: z
		.function()
		.input([z.string()])
		.output(z.promise(z.string()))
		.optional(),
	toolContextMetadata: z.record(z.string(), z.unknown()).optional(),
	execution: z
		.object({
			maxConsecutiveMistakes: z.number().int().positive().optional(),
			reminderAfterIterations: z.number().nonnegative().optional(),
			reminderText: z.string().optional(),
			loopDetection: z
				.union([
					z.literal(false),
					z.object({
						softThreshold: z.number().int().positive().optional(),
						hardThreshold: z.number().int().positive().optional(),
					}),
				])
				.optional(),
		})
		.optional(),
	// Reasoning Settings
	reasoningEffort: ReasoningEffortSchema.optional(),
	thinkingBudgetTokens: z.number().positive().optional(),
	thinking: z.boolean().optional(),

	// Callbacks
	onEvent: z
		.function()
		.input([z.custom<AgentEvent>()])
		.output(z.void())
		.optional(),
	hooks: z.custom<AgentHooks>().optional(),
	parentAgentId: z.string().optional(),
	extensions: z.array(z.custom<AgentExtension>()).optional(),
	hookErrorMode: z.enum(["ignore", "throw"]).default("ignore"),
	toolPolicies: z
		.record(
			z.string(),
			z.object({
				enabled: z.boolean().optional(),
				autoApprove: z.boolean().optional(),
			}),
		)
		.optional(),
	requestToolApproval: z
		.function()
		.input([
			z.object({
				sessionId: z.string(),
				agentId: z.string(),
				conversationId: z.string(),
				iteration: z.number(),
				toolCallId: z.string(),
				toolName: z.string(),
				input: z.unknown(),
				policy: z
					.object({
						enabled: z.boolean().optional(),
						autoApprove: z.boolean().optional(),
					})
					.default({}),
			}),
		])
		.output(
			z.union([
				z.object({
					approved: z.boolean(),
					reason: z.string().optional(),
				}),
				z.promise(
					z.object({
						approved: z.boolean(),
						reason: z.string().optional(),
					}),
				),
			]),
		)
		.optional(),
	onConsecutiveMistakeLimitReached: z
		.function()
		.input([
			z.object({
				iteration: z.number().int().positive(),
				consecutiveMistakes: z.number().int().positive(),
				maxConsecutiveMistakes: z.number().int().positive(),
				reason: z.enum([
					"api_error",
					"invalid_tool_call",
					"tool_execution_failed",
				]),
				details: z.string().optional(),
			}),
		])
		.output(
			z.union([
				z.object({
					action: z.literal("continue"),
					guidance: z.string().optional(),
				}),
				z.object({
					action: z.literal("stop"),
					reason: z.string().optional(),
				}),
				z.promise(
					z.union([
						z.object({
							action: z.literal("continue"),
							guidance: z.string().optional(),
						}),
						z.object({
							action: z.literal("stop"),
							reason: z.string().optional(),
						}),
					]),
				),
			]),
		)
		.optional(),
	logger: z.custom<BasicLogger>().optional(),
	extensionContext: z.custom<ExtensionContext>().optional(),

	// Cancellation
	abortSignal: z.custom<AbortSignal>().optional(),
});

// =============================================================================
// Internal Types
// =============================================================================

/**
 * Pending tool call from the model
 */
export interface PendingToolCall {
	id: string;
	name: string;
	input: unknown;
	signature?: string;
	review?: boolean;
}

/**
 * Processed response from one turn of the loop
 */
export interface ProcessedTurn {
	/** Text output from the model */
	text: string;
	/** Reasoning/thinking content */
	reasoning?: string;
	/** Tool calls requested by the model */
	toolCalls: PendingToolCall[];
	/** Model-emitted tool calls that were invalid or missing required fields */
	invalidToolCalls: Array<{
		id: string;
		name?: string;
		input?: unknown;
		reason: "missing_name" | "missing_arguments" | "invalid_arguments";
	}>;
	/** Token usage for this turn */
	usage: {
		inputTokens: number;
		outputTokens: number;
		cacheReadTokens?: number;
		cacheWriteTokens?: number;
		cost?: number;
	};
	/** Whether the response was truncated */
	truncated: boolean;
	/** Response ID from the API */
	responseId?: string;
}
