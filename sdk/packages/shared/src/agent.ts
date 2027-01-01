/**
 * AgentRuntime contract types (ported from clinee `@cline/shared`).
 *
 * These are the canonical type definitions consumed by `AgentRuntime`.
 *
 */

import type { BoundedObjectivePolicy } from "./agents/bounded-objective";
import type {
	ExecutionStagnationPolicy,
	RecoveryOutputOverridePolicy,
} from "./agents/execution-stagnation";
import type {
	AgentRuntimeRecoverySnapshot,
	ToolRuntimeOutcome,
} from "./agents/recovery/types";
import type { GeneratedMedia } from "./llms/media";
import type { ToolResultAcquisition } from "./llms/messages";
import type { ModelInfo } from "./llms/model-info";
import type {
	CommandExecutionPlan,
	InternalExecutionCapability,
	LearnReceivingBinding,
	PolicyRefusal,
	ToolApprovalRequest,
	ToolApprovalResult,
	ToolCallExecutionCapability,
	ToolPolicy,
} from "./llms/tools";
import type { BasicLogger } from "./logging/logger";
import type { InstructionCompositionProvenance } from "./runtime/instruction-provenance";
import type {
	ITelemetryService,
	TelemetryProperties,
} from "./services/telemetry";

// =============================================================================
// Lightweight telemetry surface used by AgentRuntime
// =============================================================================

// =============================================================================
// Message parts
// =============================================================================

export interface AgentTextPart {
	type: "text";
	text: string;
}

export interface AgentReasoningPart {
	type: "reasoning";
	text: string;
	redacted?: boolean;
	metadata?: unknown;
}

export interface AgentImagePart {
	type: "image";
	image: string | Uint8Array | ArrayBuffer | URL;
	mediaType?: string;
}

export interface AgentFilePart {
	type: "file";
	path: string;
	content: string;
}

export interface AgentMediaPart {
	type: "media";
	media: GeneratedMedia;
}

export interface AgentToolCallPart {
	type: "tool-call";
	toolCallId: string;
	toolName: string;
	input: unknown;
	metadata?: unknown;
	/** Absent for ordinary AgentRuntime-executed tools. */
	execution?: ModelToolExecution;
}

export interface AgentToolResultPart {
	type: "tool-result";
	toolCallId: string;
	toolName: string;
	output: unknown;
	isError?: boolean;
	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
	 *
	 * The acquisition-time provenance record of this result.
	 *
	 * It travels with the result so the codec can persist it onto the
	 * canonical tool-result block, which is the durable authority a
	 * recreated session restores from.
	 */
	acquisition?: ToolResultAcquisition;
	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION03.
	 *
	 * The evidence handle the RUNTIME attached to this result.
	 *
	 * It is the TRUSTED ORIGIN of the evidence-handle trailer. The trailer
	 * is a LINE OF TEXT inside the result's output, and text is UNTRUSTED:
	 * a file the agent reads, a command's stdout or a tool's own error
	 * message can all contain a line that LOOKS like a trailer.
	 *
	 * So the trailer is never recognised by its SHAPE. It is recognised by
	 * this field, which only the runtime writes, and which the codec
	 * persists onto the canonical tool-result block so the origin
	 * survives the persistence boundary.
	 *
	 * It is ABSENT for every result the runtime did not annotate, which is
	 * the fail-closed direction.
	 */
	evidenceHandle?: string;
	/** Absent for ordinary AgentRuntime-executed tools. */
	execution?: ModelToolExecution;
	/**
	 * ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01
	 * (W1c): typed, host-established pre-dispatch POLICY REFUSAL for this
	 * scoped occurrence. Written ONLY by the runtime from the host's own
	 * policy decision; the model-facing classification of the incident path
	 * derives from THIS typed value, never from the result text.
	 */
	policyRefusal?: PolicyRefusal;
}

export type ModelToolExecution = "client" | "provider";

/** Observational record for a model tool executed outside AgentRuntime. */
export interface AgentModelToolActivity {
	toolCallId: string;
	toolName: string;
	execution: ModelToolExecution;
	input?: unknown;
	output?: unknown;
	isError?: boolean;
}

export type AgentMessagePart =
	| AgentTextPart
	| AgentReasoningPart
	| AgentImagePart
	| AgentFilePart
	| AgentMediaPart
	| AgentToolCallPart
	| AgentToolResultPart;

// =============================================================================
// Messages and token usage
// =============================================================================

/**
 * Agent-message roles.
 *
 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION02-MODEL-PRIVILEGE:
 * `"system"` is the privileged instruction channel. It is reserved for
 * messages stamped by the host's internal control seams (e.g. the
 * completion-continuation BCB01 turn) and is never user-writable. Adding it
 * to the union is required so the runtime cannot silently coerce a
 * host-stamped continuation back to `"user"` and the model-boundary
 * representation of a host-stamped continuation is role-distinct from any
 * user role, the load-bearing property this ACT establishes.
 */
export type AgentMessageRole = "user" | "assistant" | "tool" | "system";

export interface AgentTokenUsage {
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	cacheWriteTokens: number;
	/** Provider-reported hidden reasoning tokens, when available. */
	reasoningTokenCount?: number;
}

/**
 * Canonical `AgentUsage` shape for the new runtime.
 *
 * This supersedes the legacy `AgentUsage` (now `LegacyAgentUsage` in
 * `./agents/types`). The old, host-facing shape is
 * retained for `AgentResult`/`AgentUsageEvent` consumers via the facade.
 */
export interface AgentUsage extends AgentTokenUsage {
	totalCost?: number;
	/**
	 * ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (ADDENDUM-01 CORRECTION-01).
	 *
	 * The middleware-owned PHYSICAL-REQUEST OCCUPANCY AUTHORITY — the
	 * CONTEXT OCCUPANCY of the ONE request whose prompt occupied the
	 * provider's context window.
	 *
	 * `inputTokens` is the AGGREGATE EXPENDITURE: the production retry
	 * middleware sums the usage of every PHYSICAL ATTEMPT of the turn, because
	 * the provider billed every one of them. That is the correct BILLING
	 * quantity and it is preserved unchanged.
	 *
	 * The authority is THREE-VALUED:
	 *
	 *   "single"  ONE physical attempt — the aggregate IS the occupancy;
	 *   "known"   the SERVED attempt's own prompt size is the occupancy;
	 *   "unknown" the aggregate covers an UNKNOWN number of requests, so it
	 *             establishes NO request's occupancy. The authority is
	 *             DENIED and the consumer must NOT fall back to the
	 *             aggregate.
	 *
	 * It is ABSENT when no authority was established at all. It is NEVER
	 * synthesized from the aggregate and NEVER derived by dividing the
	 * aggregate by an assumed attempt count.
	 */
	requestOccupancy?: {
		readonly state: "single" | "known" | "unknown";
		readonly value?: number;
		/**
		 * ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A1): OPTIONAL.
		 * The cardinality is independent of the occupancy, and an unknown
		 * cardinality stays unknown — it is never synthesized.
		 */
		readonly attemptCount?: number;
	};
	/**
	 * ACT-CLINEMM-CTX-01-C1 (C1-BRIDGE / R08): the request-bound attribution
	 * carried alongside the aggregate expenditure.
	 *
	 * `modelId` is the identity that actually governed the request whose
	 * usage this record reports; `effectiveCapacity` is that request's
	 * EFFECTIVE INPUT CAPACITY (never assumed from the model window and never
	 * defaulted); `occurrenceId` is the REAL source occurrence identity of
	 * the request (the runtime's own preparation/request identity).
	 *
	 * All three are OPTIONAL and carried VERBATIM: absent means "not
	 * established on this route", never a measured zero.
	 */
	modelId?: string;
	effectiveCapacity?: number;
	occurrenceId?: string;
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3) — the DISTINCT quantities a truthful
	 * occupancy view must not conflate:
	 *
	 *   - `modelContextWindow` is the NOMINAL configured model context window
	 *     the request ran against. It is a WINDOW, never an input budget.
	 *   - `effectiveCapacityScope` says WHICH quantity `effectiveCapacity`
	 *     actually IS: the request-bound EFFECTIVE INPUT BUDGET
	 *     (`"inputBudget"`, e.g. an authoritative `maxInputTokens`) or the
	 *     model context window used as the denominator (`"modelWindow"`).
	 *
	 * Both are OPTIONAL and carried VERBATIM. Absent means the producer did
	 * not establish it — the host then labels the denominator as unknown and
	 * renders NO percentage and NO bar. Neither is ever inferred from a model
	 * family, from advertising metadata or by subtracting a guessed output
	 * reserve.
	 */
	modelContextWindow?: number;
	effectiveCapacityScope?: "inputBudget" | "modelWindow";
}

export interface AgentMessage {
	id: string;
	role: AgentMessageRole;
	content: AgentMessagePart[];
	createdAt: number;
	metadata?: Record<string, unknown>;
	modelInfo?: {
		id: string;
		provider: string;
		family?: string;
	};
	metrics?: AgentTokenUsage & {
		cost?: number;
	};
}

// =============================================================================
// Runtime state
// =============================================================================

export type AgentRole = string;

export type AgentRunStatus =
	| "idle"
	| "running"
	| "completed"
	| "aborted"
	| "failed";

/**
 * RSMT01 RUN-LIFECYCLE EXECUTION STATE.
 *
 * The orthogonal activity/interaction projection that lives
 * alongside `status: AgentRunStatus`. Lifecycle is the run
 * phase (`idle` / `running` / `completed` / `aborted` /
 * `failed`); this object captures the CURRENT progress markers
 * a host or UI needs to render truthful task state:
 *
 *   - `modelStreaming` is true while the runtime is
 *     inside `model.stream(...)` actively consuming
 *     chunks. False during preparation, after the stream
 *     settles, or between turns.
 *   - `tooling` follows the BROAD (Option A) semantics:
 *     it is true whenever the runtime currently owns one
 *     or more unresolved tool calls, regardless of
 *     which sub-phase those calls are in. This includes
 *     tool calls that are:
 *       - parsed and pending approval,
 *       - queued in a parallel batch (waiting for
 *         siblings),
 *       - denied before execution (skipReason set), or
 *       - actively inside `tool.execute(...)`.
 *     Source: `state.pendingToolCalls.length > 0`. It is
 *     intentionally NOT a "is the executor currently
 *     running" signal — the latter would require
 *     additional per-batch executor-count state that
 *     this ACT does not introduce.
 *     Therefore during a host DENY or while waiting for
 *     an approval decision, `tooling` may be true
 *     together with `awaitingApproval` — this is the
 *     intentionally documented overlap, pinned by
 *     RSM-CORRECTION02.
 *   - `awaitingApproval` is true ONLY while
 *     `requestToolApproval(...)` is in flight. Cleared
 *     the moment the decision (approved / denied /
 *     rejected) is observed. Host DENY is a completed
 *     control decision, NOT an "awaiting user" state.
 *
 * INVARIANTS (frozen by RSMT01 and pinned by
 * `agent-runtime.execution-state.test.ts`):
 *
 *   I1: terminal lifecycle => modelStreaming=false,
 *       tooling=false, awaitingApproval=false.
 *   I2: awaitingApproval=true => status === "running".
 *   I3: no active run => all three boolean flags false.
 *   I4: every emitted event payload carries
 *       `event.snapshot.execution` BY CONSTRUCTION —
 *       the snapshot is built once per event by
 *       `AgentRuntime.snapshot()`.
 *   I5: `restore()` (or `run()` re-entry) => all three
 *       flags cleared. Prior activity cannot leak.
 *   I6: `recovery` is a separate orthogonal projection;
 *       this object does NOT add a `recovering` field.
 *       (See `C1.5 / snapshot.recovery` for the recovery
 *       surface.)
 *
 * CONSUMER RULE: UI and host layers MUST read from
 * `snapshot.execution` and `snapshot.status`. They MUST
 * NOT derive task state from message prose
 * (`lastMessage.partial === true`,
 * `lastMessage.say === "api_req_started"`,
 * conversation history parsing, button visibility, or
 * pending prompt state). The previous
 * prose-derived inference is the upstream bug class
 * this projection is designed to prevent.
 */
export interface AgentRuntimeExecutionState {
	modelStreaming: boolean;
	tooling: boolean;
	awaitingApproval: boolean;
}

/**
 * C1.5 LIVE-RUNTIME REFINEMENT.
 *
 * `AgentRuntimeStateSnapshot` keeps `recovery?` so pre-C1.5 hand-built
 * fixtures stay valid without rewriting unrelated literals. But every
 * snapshot a live runtime produces — including every event payload it
 * emits — is structurally required to carry the canonical projection.
 * Consumers reading from a real runtime can therefore treat the field
 * as non-optional without an `undefined` check.
 *
 * P1 EXPRESSION: intersect the base types with a non-optional
 * `recovery` wherever the guarantee actually holds. `AgentRuntime`
 * exposes both refinements through its public subscribe/snapshot
 * surface (see `agent-runtime.ts`); hand-built test stubs that
 * construct bare events retain the base types so legacy fixtures do
 * not have to migrate.
 */
export type LiveAgentRuntimeStateSnapshot = AgentRuntimeStateSnapshot & {
	recovery: AgentRuntimeRecoverySnapshot;
	execution: AgentRuntimeExecutionState;
};

/**
 * Every variant of the runtime event union with its `snapshot` field
 * narrowed to `LiveAgentRuntimeStateSnapshot`. A real
 * `AgentRuntime.subscribe()` callback receives this shape, so
 * `event.snapshot.recovery` is non-optional at the consumer's call
 * site — without requiring hand-built test fixtures to add the field.
 */
export type LiveAgentRuntimeEvent = {
	[K in AgentRuntimeEvent["type"]]: Extract<
		AgentRuntimeEvent,
		{ type: K }
	> extends infer Variant
		? Variant extends { snapshot: AgentRuntimeStateSnapshot }
			? Omit<Variant, "snapshot"> & {
					snapshot: LiveAgentRuntimeStateSnapshot;
				}
			: Variant
		: never;
}[AgentRuntimeEvent["type"]];

export interface AgentRuntimeStateSnapshot {
	agentId: string;
	agentRole?: AgentRole;
	parentAgentId?: string | null;
	conversationId?: string;
	runId?: string;
	/**
	 * ACT-MYC-CLINEMM02-C-CORRECTION02 — HOST SESSION IDENTITY.
	 *
	 * The host-owned session id from `AgentRuntimeConfig.sessionId`
	 * (sourced from `CoreSessionConfig.sessionId` in production).
	 *
	 * Distinct from `conversationId`:
	 *   - `sessionId`     = host-owned lifecycle id (stable across
	 *                       mode/MCP rebuilds and follow-up resumes;
	 *                       routed for hub subscriptions, persistence,
	 *                       abort/stop commands, and approval delivery).
	 *   - `conversationId` = agent transcript id (auto-generated by
	 *                        `ConversationStore` as `conv_<ts>_<rand>`,
	 *                        used for transcript correlation, tools,
	 *                        and model history).
	 *
	 * Both ids exist on the runtime, but they are NOT the same id and
	 * MUST NOT be conflated. Hooks that need to look up host-owned
	 * records (e.g. session-start prime packets keyed by the host
	 * sessionId) MUST use `snapshot.sessionId`, never
	 * `snapshot.conversationId`.
	 *
	 * ADDITIVE-OPTIONAL: hand-built partial snapshots that predate
	 * CORRECTION02 remain valid. Treat a missing value as
	 * "this snapshot did not carry the host id" (i.e. unknown).
	 * Production: every snapshot a live runtime produces carries this
	 * field (populated verbatim from `AgentRuntimeConfig.sessionId`).
	 */
	sessionId?: string;
	status: AgentRunStatus;
	iteration: number;
	messages: readonly AgentMessage[];
	pendingToolCalls: readonly string[];
	usage: AgentUsage;
	lastError?: string;
	/** Classification of `lastError` when it came from a provider stream. */
	lastErrorClass?: ProviderErrorClass;
	/**
	 * C1.5 CANONICAL RECOVERY TRUTH.
	 *
	 * The bounded-recovery projection that governs the runtime's NEXT
	 * control decision. Because every `AgentRuntimeEvent` variant embeds
	 * this same `AgentRuntimeStateSnapshot` — produced by the one
	 * `AgentRuntime.snapshot()` call — the event payload and
	 * `runtime.snapshot().recovery` are the SAME value by construction.
	 * There is no second authority that could drift.
	 *
	 * Consumers MUST read recovery state from here, never by parsing
	 * conversation history, tool-result prose, or approval UI state.
	 *
	 * OPTIONALITY: `AgentRuntime.snapshot()` ALWAYS populates this field,
	 * so every snapshot and every event emitted by a real runtime carries
	 * it (pinned by `C15_EVENT_EQUALS_SNAPSHOT`). The field is optional
	 * only so that hand-built partial snapshots — test fixtures and
	 * synthetic host stubs that predate C1.5 — remain valid without
	 * rewriting dozens of unrelated literals. Treat a missing value as
	 * "this snapshot did not come from a runtime", never as "recovery is
	 * idle".
	 */
	recovery?: AgentRuntimeRecoverySnapshot;
	/**
	 * RSMT01 CANONICAL EXECUTION TRUTH.
	 *
	 * The activity/interaction projection. Mirrors the
	 * `recovery?` optionality contract: every snapshot a live
	 * runtime produces carries this field (pinned by
	 * `RSMT01_EVENT_EQUALS_SNAPSHOT`). A missing value
	 * means the snapshot did not come from a runtime —
	 * never "execution is idle".
	 *
	 * See `AgentRuntimeExecutionState` for the invariant
	 * contract and the consumer rule.
	 */
	execution?: AgentRuntimeExecutionState;
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (fourteenth/fifteenth-pass): STATE_BIND + LIFETIME
	 * FAIL-CLOSED.
	 *
	 * The exact working-context estimate the agent runtime
	 * captured from the most recent `prepareTurnForModelRequest`
	 * return value. The producer-side `prepareTurn` callback
	 * publishes this verbatim (see
	 * `sdk/packages/core/src/extensions/context/compaction.ts:
	 *   publishWorkingContextEstimateMetadataOnly`); the agent
	 * runtime does NOT recompute it. This field is the durable
	 * state identity for W — the snapshot exposes it so the
	 * host/projection layer can drive the TaskHeader's
	 * compaction working-context bar.
	 *
	 * Lifetime: FAIL-CLOSED "current W" semantics
	 * (pinned by
	 * `agent-runtime.current-working-context-state-bind.test.ts`):
	 *   - prepareTurn returns W
	 *         → snapshot.W = W
	 *   - prepareTurn returns no W (undefined result OR result
	 *     without `currentWorkingContextEstimate` field)
	 *         → snapshot.W = undefined
	 *   - reset to `undefined` on new `run()`, on `restore()`,
	 *     and before any prepareTurn has fired
	 *
	 * Why fail-closed (not last-known-W): a producer that
	 * unexpectedly stops publishing W on a later prepareTurn
	 * would otherwise leave a stale plausible-looking UI value.
	 * That is exactly the missing-authority failure class
	 * this field is designed to surface. The current
	 * authoritative value is `undefined` until the next
	 * prepareTurn publishes a fresh W.
	 *
	 * ADDITIVE-OPTIONAL API delta on a documented SDK type
	 * (`agent.snapshot()`). Source-compatible.
	 */
	currentWorkingContextEstimate?: number;
}

// =============================================================================
// Tools
// =============================================================================

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W1/W2).
 *
 * A DELEGATED-WAIT OBSERVATION: what the host's job lifecycle authority
 * ACTUALLY did during ONE tool invocation.
 *
 * WHY THIS EXISTS
 * ---------------
 * The runtime used to infer "the round waited" from the SHAPE of a tool
 * call: the requested `waitMs`, the echoed `jobId`, a `state: "running"`
 * marker and two numeric timing fields. Every one of those is data a
 * generic tool — an MCP server's tool, a host extension tool, anything
 * registered dynamically — can return verbatim while answering
 * immediately and delegating nothing. Matching public fields therefore
 * manufactured authoritative waiting credit, and with it an accepted
 * progress credit and a recovery-episode discharge.
 *
 * The only carrier that is NOT part of the model-visible payload is the
 * PRODUCER's own statement about its own execution. This record is that
 * statement, and it is produced by the host code that actually calls the
 * job lifecycle authority, from measurements that code itself took:
 *
 *   - `requestedWaitMs` — the budget it asked the authority for;
 *   - `waitedMs`        — how long the authority call ACTUALLY blocked;
 *   - `stillRunning`    — what the authority reported on return;
 *   - `jobId`           — the identity the authority observed.
 *
 * It is never serialised into the tool result, so it cannot be copied,
 * replayed or edited through the transcript, and the runtime reads it from
 * a per-invocation key so it cannot be reused across invocations,
 * sessions or execution contexts.
 */
export interface DelegatedWaitObservation {
	/** The job identity the lifecycle authority observed. */
	readonly jobId: string;
	/** The budget the authority was asked for (ms). 0 is an immediate snapshot. */
	readonly requestedWaitMs: number;
	/** Milliseconds the authority call ACTUALLY blocked before returning. */
	readonly waitedMs: number;
	/** Whether the authority reported the job STILL RUNNING on return. */
	readonly stillRunning: boolean;
}

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
 *
 * The registration-time binding carried by the ONE native tool whose
 * executor consults the job lifecycle authority.
 *
 * The binding lives on the REGISTERED TOOL OBJECT, not in a request, a
 * result or a metadata bag, so no tool payload can express it. The runtime
 * asks the tool it actually dispatched, keyed by the invocation identity
 * the runtime itself generated (`toolCallId`), and accepts the answer only
 * for that invocation.
 */
export interface DelegatedWaitObservationProducer {
	/**
	 * One-shot read of the observation made by ONE invocation. A read must
	 * not outlive its invocation; a missing or already-consumed observation
	 * is reported as `undefined` (absence is "not established").
	 */
	takeDelegatedWaitObservation(
		toolCallId: string | undefined,
	): DelegatedWaitObservation | undefined;
}

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
 *
 * The runtime-owned symbol under which a tool registers its delegated-wait
 * observation binding. `Symbol.for` keeps ONE identity when the host and
 * the SDK resolve the same module more than once; the key is a symbol, not
 * a JSON field, so no tool input, output or metadata can carry it.
 */
export const DELEGATED_WAIT_OBSERVATION_PRODUCER: unique symbol = Symbol.for(
	"cline.delegated-wait-observation-producer",
);

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
 *
 * Attach the delegated-wait observation binding to a REGISTERED tool
 * object. Non-enumerable and read-only: the binding is not part of any
 * advertised tool surface and cannot be replaced after registration.
 */
export function withDelegatedWaitObservationProducer<
	T extends AgentToolDefinition,
>(tool: T, producer: DelegatedWaitObservationProducer): T {
	Object.defineProperty(tool, DELEGATED_WAIT_OBSERVATION_PRODUCER, {
		value: producer,
		enumerable: false,
		configurable: false,
		writable: false,
	});
	return tool;
}

/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
 *
 * Read the delegated-wait observation binding of a REGISTERED tool object.
 * A tool that was not registered with one returns `undefined`, and the
 * runtime then declines to grant any awaiting credit.
 */
export function readDelegatedWaitObservationProducer(
	tool: AgentToolDefinition | undefined,
): DelegatedWaitObservationProducer | undefined {
	if (!tool || typeof tool !== "object") {
		return undefined;
	}
	const candidate = (
		tool as unknown as Record<PropertyKey, unknown>
	)[DELEGATED_WAIT_OBSERVATION_PRODUCER];
	if (!candidate || typeof candidate !== "object") {
		return undefined;
	}
	const take = (candidate as DelegatedWaitObservationProducer)
		.takeDelegatedWaitObservation;
	return typeof take === "function"
		? (candidate as DelegatedWaitObservationProducer)
		: undefined;
}

export interface AgentToolDefinition {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
	/**
	 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 (W2).
	 *
	 * The registration-time delegated-wait observation binding of the ONE
	 * native tool that consults the job lifecycle authority. Absent on every
	 * other tool, which is why absence grants no awaiting credit.
	 */
	readonly [DELEGATED_WAIT_OBSERVATION_PRODUCER]?: DelegatedWaitObservationProducer;
	/** Core may cache oversized output for bounded model recovery. Original output is retained. */
	resultPolicy?: "cache-oversized";
	lifecycle?: {
		/**
		 * Whether a successful call to this tool completes the current run.
		 */
		completesRun?: boolean;
	};
}

export interface AgentToolResult<TOutput = unknown> {
	output: TOutput;
	isError?: boolean;
	metadata?: Record<string, unknown>;
	/**
	 * ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01 (W1a):
	 *
	 * A HOST-ESTABLISHED, pre-dispatch POLICY REFUSAL for this scoped
	 * occurrence. Stamped ONLY by the runtime from the host's own policy
	 * decision (`ToolApprovalResult.decision.kind === "deny"`). Untrusted
	 * sources (model-stream metadata, MCP payloads, webview, tool stderr) can
	 * never populate it, and a candidate object is only ever admitted through
	 * the strict `decodePolicyRefusal` decoder.
	 *
	 * It is distinct from an operator denial (`USER_REJECTED_TOOL_REASON`), a
	 * tool failure (`isError` with a genuine error output) and cancellation.
	 */
	policyRefusal?: PolicyRefusal;
}

export interface AgentToolContext {
	sessionId?: string;
	agentId: string;
	conversationId?: string;
	runId?: string;
	iteration: number;
	toolCallId?: string;
	signal?: AbortSignal;
	metadata?: Record<string, unknown>;
	/**
	 * ACT-CLINEMM-COMMAND-AUTHORITY-EXECUTION-CAPABILITY-BINDING01
	 * C2 plumbing (CORRECTION01 of C1):
	 *
	 * CLOSED runtime-owned authority slot. Populated by the runtime
	 * from the host's policy callback result
	 * (`ToolApprovalResult.executionCapability`), NEVER from
	 * `toolCall.metadata`. Untrusted sources cannot reach this slot.
	 *
	 * Provenance (frozen in metadata-provenance.md):
	 *   Source 1 (model-stream metadata): NOT used.
	 *   Source 2 (runtime-owned keys):   NOT used.
	 *   Source 3 (host-attached; trusted IF typed slot): IS used,
	 *     via ToolApprovalResult.executionCapability -> this slot.
	 *
	 * Type-level narrowing: `InternalExecutionCapability` is a closed
	 * union with literal `kind` discriminator; widening it requires
	 * editing this file (not metadata). Tools MUST switch on `kind`
	 * to consume the slot.
	 *
	 * ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2 GUARD:
	 * This field is typed as `ToolCallExecutionCapability` (a leaf
	 * of `InternalExecutionCapability` containing only
	 * `factory-binding-probe`). Real authority-bearing variants are
	 * NOT reachable through this field at compile time. Real
	 * authority flows via the per-command channel
	 * (`commandExecutionPlan` slot below).
	 */
	executionCapability?: ToolCallExecutionCapability;
	/**
	 * ACT-CLINEMM-SEATBELT-ALL-R5-AUTHORITY-IMPLEMENTATION01:
	 *
	 * CLOSED runtime-owned conditional-authority flag. When `true`,
	 * the executor (`CommandJobManager.start`) MUST refuse any
	 * host-shell fallback: it MUST require the Seatbelt path
	 * (sandbox resolver + `backend.prepare()`) to succeed; if the
	 * Seatbelt substrate is unavailable OR `prepare()` throws a
	 * `SandboxError`, the executor returns a `spawn_failed` result
	 * rather than falling through to `spawnSupervisableShellCommand`.
	 *
	 * Provenance (same family as `executionCapability` /
	 * `commandExecutionPlan`):
	 *   Source 1 (model-stream metadata): NOT used.
	 *   Source 2 (runtime-owned keys):   NOT used.
	 *   Source 3 (host-attached; trusted IF typed slot): IS used,
	 *     via `ToolApprovalResult.mandatorySeatbeltExecution` ->
	 *     this slot. The host computes the flag from
	 *     `CommandHostAuthorization.mandatorySeatbelt` set during
	 *     `evaluateCommandPolicy`.
	 *
	 * This field is the executor-side enforcement hook for the
	 * `host_mode_all_seatbelt_required` decision source. The two
	 * MUST stay in lockstep: if the policy emitted
	 * `host_mode_all_seatbelt_required`, the host MUST attach this
	 * flag to the resulting ToolApprovalResult; if this flag is
	 * `true`, the executor MUST treat it as a Seatbelt obligation.
	 *
	 * Default: `undefined` (no obligation; existing behavior).
	 */
	mandatorySeatbeltExecution?: boolean;
	/**
	 * ACT-CLINEMM-ALM-01-C2 (W1b):
	 *
	 * CLOSED runtime-owned exact Learn admission binding. Stamped ONLY from
	 * `ToolApprovalResult.learnReceivingBinding`, only on the positively-bound
	 * Learn path. Absent for every ordinary mandatory-Seatbelt path, so the
	 * ordinary receiver behaviour is byte-identical.
	 *
	 * The receiver (`CommandJobManager.start`) MUST, when this slot is
	 * present: verify the capability it actually builds projects to
	 * `authorizedCapabilityDigest`, and re-run `revalidate()` at the final
	 * synchronous start boundary after every await (including
	 * `backend.prepare`). False ⇒ fail closed: no prepare, no spawn, no
	 * unsandboxed fallback.
	 */
	learnReceivingBinding?: LearnReceivingBinding;
	/**
	 * ACT-CLINEMM-RUN-COMMAND-PER-COMMAND-AUTHORITY-BINDING01:
	 *
	 * CLOSED runtime-owned per-command plan slot. Populated by the
	 * runtime from `ToolApprovalResult.executionPlan` (the host's
	 * authorization envelope). The plan carries per-entry authority
	 * (`CommandExecutionPlanEntry.executionCapability`) that travels
	 * with the decision that granted it.
	 *
	 * Provenance (frozen in metadata-provenance.md):
	 *   Source 1 (model-stream metadata):    NOT used (typed slot).
	 *   Source 2 (runtime-owned keys):       NOT used (typed slot).
	 *   Source 3 (host-attached; trusted):   IS used, via
	 *     `ToolApprovalResult.executionPlan` -> this slot.
	 *
	 * NEVER copied from `toolCall.metadata`. NEVER a parallel
	 * `perCommandExecutionCapabilities[]` array. The plan is the
	 * authority-bearing structure; the executor must consume it by
	 * `commandIndex` (positional) and FAIL CLOSED if correlation
	 * cannot be proven exactly (cardinality drift, reorder,
	 * invalid indices, unsupported shapes).
	 *
	 * When this slot is present, the executor MUST use
	 * `entry.executionCapability` (or undefined) and MUST NOT fall
	 * back to the tool-call `AgentToolContext.executionCapability`.
	 * When this slot is absent, the legacy tool-call capability
	 * path is allowed (synthetic transport compatibility only).
	 */
	commandExecutionPlan?: CommandExecutionPlan;
	/**
	 * ACT-CLINEMM-MACOS-SEATBELT-DARWIN-MKTEMP-CAPABILITY01-C2-CORRECTION01:
	 *
	 * Typed per-command authority channel -- the ONLY field that may
	 * carry a real authority-bearing capability
	 * (`filesystem-create-only`, ...) through the executor boundary
	 * WITHOUT an assertion cast.
	 *
	 * Why a separate field? The reviewer of the prior GUARD commit
	 * observed that putting the full `InternalExecutionCapability`
	 * union into `AgentToolContext.executionCapability` (which is
	 * narrowed to `ToolCallExecutionCapability`) would force an
	 * `as AgentToolContext` cast at the executor boundary --
	 * defeating the compile-time type split at the exact authority-
	 * bearing seam.
	 *
	 * This field is the type-safe counterpart:
	 *   `executionCapability`              -> factory-binding-probe only
	 *   `perCommandExecutionCapability`   -> full InternalExecutionCapability
	 *
	 * Stamped by the executor ONLY when a per-command plan exists
	 * and the plan entry carries a capability. NEVER stamped by the
	 * runtime or by the host; this is the executor's typed output.
	 *
	 * Channel separation at the type system:
	 *   no plan + factory probe      -> executionCapability = probe,
	 *                                    perCommandExecutionCapability = undefined
	 *   valid plan [fs, none]        -> executionCapability = undefined,
	 *                                    perCommandExecutionCapability[0] = fs,
	 *                                    perCommandExecutionCapability[1] = undefined
	 *
	 * Downstream consumers (`CommandJobManager.start`,
	 * `CommandJob.executionCapability`, Seatbelt profile generator)
	 * MUST read `context.perCommandExecutionCapability` and MUST NOT
	 * widen `executionCapability` at the call site. The legacy
	 * `executionCapability` field remains for synthetic transport
	 * compatibility (factory-binding-probe only).
	 *
	 * The runtime guard at the executor boundary
	 * (`real_execution_capability_requires_per_command_plan`) remains
	 * unchanged: TypeScript alone is not a runtime security boundary.
	 */
	perCommandExecutionCapability?: InternalExecutionCapability;
	snapshot?: AgentRuntimeStateSnapshot;
	emitUpdate?: (update: unknown) => void;
	/** Session working directory. Set by the host for plugin tools. */
	cwd?: string;
	/** Sends a plugin event to the calling session. Set by the host for plugin tools. */
	emitEvent?: (name: string, payload?: unknown) => void;
}

export interface AgentTool<TInput = unknown, TOutput = unknown>
	extends AgentToolDefinition {
	/**
	 * Model-only context appended after successful tool results and after-tool
	 * hooks. Hidden from client transcripts via displayRole: "system".
	 * Omitted for errors, skipped calls, and hooks that stop the run.
	 */
	successContext?: string;
	/** Override the runtime execution mode. Adjacent parallel calls may overlap; sequential calls form ordering boundaries. */
	executionMode?: "sequential" | "parallel";
	timeoutMs?: number;
	retryable?: boolean;
	maxRetries?: number;
	execute: (
		input: TInput,
		context: AgentToolContext,
	) => Promise<TOutput> | TOutput;
	/**
	 * Optional runtime input validator. Invoked by AgentRuntime
	 * BEFORE `requestToolApproval`. If it throws or returns a non-empty
	 * string, the runtime routes the call through the input-parse-error
	 * path (no approval, no executor, classifier Priority 3 =
	 * `failure / tool_input_invalid`).
	 *
	 * ACT-CLINEMM-INVALID-TOOL-INPUT-PREAPPROVAL01 contract: malformed
	 * model tool calls must NEVER reach approval or execution.
	 *
	 * Authoring tools via `createTool({ inputSchema: zodSchema })`
	 * auto-generates this from the Zod schema; tools that supply a raw
	 * JSON schema may set it explicitly.
	 */
	validateInput?: (input: unknown) => void | string | Promise<void | string>;
	/**
	 * Optional tool-scoped input canonicalizer. Invoked by AgentRuntime
	 * BEFORE `validateInput`, `beforeTool` hooks, approval, execution-plan
	 * construction, and the executor. The returned value REPLACES the
	 * runtime's `input`, so every downstream consumer (schema validation,
	 * approval card, per-command authorization binding, executor) observes
	 * exactly the same canonical input.
	 *
	 * ACT-CLINEMM-FLINT-TOOLCALL-RED-01: this seam exists because a
	 * schema-level transform alone is NOT sufficient — `validateInput`
	 * only reports acceptance/rejection and never rewrites the input the
	 * runtime forwards. A compatibility repair that must keep the approval
	 * preview and the per-command authorization binding aligned with the
	 * executed command therefore has to canonicalize BEFORE validation.
	 *
	 * Authoring tools via `createTool({ inputSchema: zodSchema })` can
	 * auto-generate this; tools that need a bounded compatibility shape
	 * supply it explicitly.
	 *
	 * Contract: return the canonical input, or the input UNCHANGED when
	 * the shape is not one this tool accepts. Throwing is treated as a
	 * validation failure (no approval, no executor).
	 */
	normalizeInput?: (input: unknown) => unknown;
}

// =============================================================================
// Model adapter contract
// =============================================================================

export interface AgentModelRequest {
	systemPrompt?: string;
	messages: readonly AgentMessage[];
	tools: readonly AgentToolDefinition[];
	/** Provider-executed tools enabled for this model request. */
	modelTools?: readonly import("./llms/model-tools").ModelTool[];
	signal?: AbortSignal;
	options?: Record<string, unknown>;
}

export interface AgentRuntimePrepareTurnContext {
	agentId: string;
	conversationId?: string;
	parentAgentId?: string | null;
	iteration: number;
	messages: readonly AgentMessage[];
	systemPrompt?: string;
	tools: readonly AgentToolDefinition[];
	model: {
		id?: string;
		provider?: string;
		info?: ModelInfo;
	};
	signal?: AbortSignal;
	/**
	 * Set when the previous model request was rejected as exceeding the
	 * model's context window; asks the prepare-turn pipeline to force a
	 * compaction rather than trust its token estimates.
	 */
	overflowRecovery?: boolean;
	/**
	 * Input tokens the provider actually counted for the previous request this
	 * run, when available. Compaction uses it as a floor on its char-based
	 * estimate, which under-counts dense content (disassembly, image dumps) and
	 * can otherwise let the real context grow past the window without triggering.
	 */
	previousRequestInputTokens?: number;
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01 — the EFFECTIVE
	 * request-input ceiling the host applies to this turn.
	 *
	 * The host (which owns the model limit and the user's operating ceiling)
	 * resolves the effective ceiling and publishes it here so the runtime can
	 * enforce it against the FINAL provider request — the one that includes
	 * any `beforeModel` hook mutations.
	 *
	 * `undefined` means "no host ceiling" and disables the runtime-side
	 * enforcement. It never EXPANDS a limit.
	 */
	maxRequestTokens?: number;
	/**
	 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
	 *
	 * The PREPARATION REQUEST IDENTITY — the id the agent runtime minted
	 * ONCE, EARLY, in `prepareModelRequest()` (before the compaction
	 * pipeline runs) for the model request being prepared.
	 *
	 * It is forwarded here so the compaction DECISION can be joined to the
	 * request that the decision actually measured, and that request can in
	 * turn be joined to the provider DISPATCH and the provider USAGE.
	 *
	 * Before this, the decision seam minted its OWN identity
	 * (`sessionId#iteration#decisionOrdinal`) because the preparation id
	 * was not available to it. That made the decision -> dispatch -> usage
	 * join inferential (chronological pairing) rather than authoritative.
	 *
	 * The id is forwarded VERBATIM. It is never re-minted per decision and
	 * never re-minted per provider attempt: a provider RETRY against the
	 * same prepared request keeps the SAME preparation id and receives a
	 * different provider ATTEMPT id.
	 *
	 * ABSENT (never synthesized) when the host did not supply one.
	 */
	preparationRequestId?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
	 *
	 * The formatting-relevant REQUEST OPTIONS of the request being
	 * prepared.
	 *
	 * They are forwarded so a private candidate capture can record the
	 * options that affect how the provider renders the candidate (thinking
	 * mode, reasoning effort, tool-choice, output limits). Without them the
	 * captured candidate could not be replayed equivalently.
	 *
	 * The host MUST NOT place a credential in this bag. The private capture
	 * filters it again before anything is written.
	 */
	requestOptions?: Readonly<Record<string, unknown>>;
	/**
	 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01.
	 *
	 * The channel through which the host reports the PROVIDER-REPORTED USAGE
	 * of an auxiliary inference it performed OUTSIDE the main model request —
	 * today, the summarization request the compaction seam dispatches.
	 *
	 * The runtime ACCOUNTS for the reported usage through the SAME mechanism
	 * it uses for the main model's usage: the reported delta is added to the
	 * runtime's usage state and the resulting `usage-updated` event flows
	 * through the ordinary production consumer. There is no second ledger.
	 *
	 * The usage is reported WHATEVER became of the inference's result. A
	 * rejected, cancelled or refused summarization request was still paid
	 * for, and its usage is not free.
	 *
	 * The reported usage is a DELTA for the inference it describes. An
	 * absent report means the provider reported no usage, and it is never
	 * turned into a zero-cost inference.
	 */
	reportAuxiliaryUsage?: (usage: AuxiliaryInferenceUsage) => void;
	emitStatusNotice?: (
		message: string,
		metadata?: Record<string, unknown>,
	) => void;
}

export interface AgentRuntimePrepareTurnResult {
	messages?: readonly AgentMessage[];
	systemPrompt?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (fourteenth-pass): STATE_BIND.
	 *
	 * The exact working-context estimate the producer-side
	 * prepareTurn seam published for the FINAL prepared
	 * request shape (post-compaction if any). The agent
	 * runtime captures this verbatim into runtime state at
	 * `prepareTurnForModelRequest` return (see
	 * `agent-runtime.ts:prepareTurnForModelRequest`) and
	 * surfaces it on `AgentRuntimeStateSnapshot
	 *   .currentWorkingContextEstimate`. The host/projection
	 * layer reads the snapshot to drive the compaction
	 * working-context header (TaskHeader etc.).
	 *
	 * ADDITIVE-OPTIONAL. Hosts that do not yet publish W may
	 * omit this field (it remains `undefined` on the
	 * snapshot, matching pre-fix behavior). Producers that
	 * publish W MUST set it to the exact estimator output,
	 * not a recomputation.
	 *
	 * Independent of the runtime-side publication trigger
	 * (PUBLICATION_BIND) which lives one layer up in
	 * `LocalRuntimeHost` and is handled in a separate
	 * bounded repair.
	 */
	currentWorkingContextEstimate?: number;
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01 — the EFFECTIVE
	 * request-input ceiling the host enforced for this turn.
	 *
	 * The runtime uses this value to re-check the FINAL provider request
	 * AFTER the `beforeModel` hooks have run. Hooks may replace the request
	 * messages or the tool inventory, so the request the host measured during
	 * `prepareTurn` is not necessarily the request that is dispatched.
	 *
	 * Publishing the ceiling here keeps the ceiling's authority in the host
	 * (which owns the model limit and the user's operating ceiling) while
	 * letting the runtime enforce it on the request it is about to send.
	 *
	 * ADDITIVE-OPTIONAL. A host that omits it leaves the runtime-side check
	 * disabled, which is the pre-repair behavior.
	 */
	maxRequestTokens?: number;
}

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01.
 *
 * The provider-reported usage of ONE auxiliary inference (a provider request
 * the host dispatched outside the main model request).
 *
 * The counters are the provider's own numbers for that request. They are
 * never estimated and never derived from a character count.
 *
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-02 §4):
 * the `inferenceId` is the PHYSICAL provider request identity, as reported
 * by the transport itself. It distinguishes two summarization requests
 * within the same logical turn, so the second one is independently
 * attributed instead of being merged into the first.
 */
export interface AuxiliaryInferenceUsage {
	/**
	 * The PHYSICAL provider request this usage belongs to.
	 *
	 * It is the transport's own per-request identity, so two
	 * summarization requests that share one logical iteration are
	 * distinguishable.
	 */
	inferenceId: string;
	/** What the inference was for. */
	kind: "summarization";
	/** The provider's reported input tokens for this request. */
	inputTokens: number;
	/** The provider's reported output tokens for this request. */
	outputTokens: number;
	/** The provider's reported cache-read tokens for this request. */
	cacheReadTokens?: number;
	/** The provider's reported cache-write tokens for this request. */
	cacheWriteTokens?: number;
	/** The provider's reported cost for this request. */
	totalCost?: number;
	/** The provider's reported reasoning tokens for this request. */
	reasoningTokenCount?: number;
}

/**
 * Why a model turn stopped producing output.
 *
 * `content-filter` is distinct from `stop` because the two need opposite
 * handling when the turn produced nothing: a `stop` with no content is a
 * transient upstream flake worth retrying, while a filtered turn will
 * reproduce on every attempt. Collapsing them (as this union did before)
 * left both surfacing as "Model returned empty response", which tells a
 * user to retry something that cannot succeed.
 *
 * Missing or unrecognized provider finish reasons normalize to `unknown`: the
 * response may be cut off and must not be treated as successful completion.
 */
export type AgentModelFinishReason =
	| "unknown"
	| "stop"
	| "tool-calls"
	| "max-tokens"
	| "content-filter"
	| "aborted"
	| "error";

/**
 * Coarse classification of a provider error, derived from the raw provider
 * error object before it is flattened into a display string. Shared by the
 * runtime's recovery policy and telemetry (`error_class`). Extend with new
 * classes (rate_limit, billing, ...) as consumers need them.
 *
 * `auth`: the provider rejected the request's credentials (HTTP 401/403) —
 * hosts should point the user at their API key configuration.
 */
export type ProviderErrorClass = "context_window_exceeded" | "auth" | "unknown";

export type AgentModelEvent =
	| { type: "text-delta"; text: string }
	| { type: "media"; media: GeneratedMedia }
	| {
			type: "reasoning-delta";
			text: string;
			redacted?: boolean;
			metadata?: unknown;
			/**
			 * ACT-CLINEMM-PROVIDER-REASONING-CONTINUITY-P0-01-CORRECTION01.
			 *
			 * The identity of the PROVIDER'S reasoning block this delta
			 * belongs to.
			 *
			 * A provider response may contain SEVERAL independently signed
			 * reasoning blocks (the Anthropic Messages contract allows
			 * multiple `thinking` blocks in one assistant turn). Each block
			 * has its own text and its own opaque signature, and they must
			 * NOT be merged: a merged block cannot carry two signatures, so
			 * one of them would be silently lost.
			 *
			 * The value is the provider's own content-block identifier (the
			 * AI SDK's reasoning part id, which is the Anthropic content
			 * block index). It is a TRANSIENT stream-event field: it is not
			 * persisted and it is not part of the message schema. When it is
			 * absent the runtime keeps its previous behaviour and merges
			 * adjacent reasoning deltas into one part.
			 */
			blockId?: string;
	  }
	| {
			type: "tool-call-delta";
			index?: number;
			toolCallId?: string;
			toolName?: string;
			inputText?: string;
			input?: unknown;
			metadata?: unknown;
			/** Set when execution is owned by AI SDK or the model provider. */
			execution?: ModelToolExecution;
	  }
	| {
			type: "tool-result";
			toolCallId: string;
			/**
			 * Declared model tools carry a ModelToolName; provider-executed tools
			 * (e.g. the Claude Code CLI's own tools) carry arbitrary names.
			 */
			toolName: string;
			input?: unknown;
			output: unknown;
			isError?: boolean;
			execution: ModelToolExecution;
	  }
	| {
			type: "usage";
			usage: Partial<AgentUsage>;
	  }
	| {
			type: "finish";
			reason: AgentModelFinishReason;
			/** HTTP X-Request-ID of the surfaced response, not the provider's generation ID. */
			requestId?: string;
			error?: string;
			errorClass?: ProviderErrorClass;
			/**
			 * Whether the underlying provider error was transient and worth
			 * retrying, decided at the model boundary from the AI SDK's typed
			 * `isRetryable` flag while the structured error is still in hand
			 * (`error` is a flattened string, so the agent loop cannot re-derive
			 * this). When absent, the agent loop classifies from the message.
			 */
			errorRetryable?: boolean;
			/**
			 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02): set at a
			 * model boundary that recognises a provider-DECLARED quota/credit/plan
			 * exhaustion from structured facts. When absent the runtime classifies
			 * from the flattened `error` string. Never set for a bare rate limit.
			 */
			errorQuota?: boolean;
			/**
			 * The model layer already recorded `sdk.error` telemetry for this
			 * failure at its own error boundary. `error` is a flattened string,
			 * so this bit carries reporting ownership across the boundary: the
			 * agent loop skips re-reporting when it is set, and still reports
			 * failures from model implementations that do not record their own
			 * telemetry.
			 */
			errorReported?: boolean;
	  };

export interface AgentModel {
	stream: (
		request: AgentModelRequest,
	) => AsyncIterable<AgentModelEvent> | Promise<AsyncIterable<AgentModelEvent>>;
}

// =============================================================================
// Hook contexts
// =============================================================================

export interface AgentBeforeModelContext {
	snapshot: AgentRuntimeStateSnapshot;
	request: AgentModelRequest;
	/**
	 * ACT-CLINEMM-HAA-04-03-C4: the runtime-minted PREPARATION identity of the
	 * model request being prepared.
	 *
	 * It is the EXACT id the runtime minted when it created this model request
	 * (`prepareModelRequest`) and the SAME id it forwards to turn preparation
	 * (`preparationRequestId`) and that every provider submission/completion
	 * observation of any physical attempt against this preparation carries.
	 *
	 * It is a READ-ONLY internal evaluation context property: it is never
	 * placed in the provider-visible request, never serialized to the wire,
	 * never persisted, and no new id is minted for it. A consumer that ignores
	 * it sees the unchanged hook contract; a hook that REPLACES the request
	 * messages does not change the identity of the preparation it is part of.
	 *
	 * ABSENT (never synthesized) when the runtime has no preparation identity
	 * for this evaluation.
	 */
	preparationRequestId?: string;
}

export interface AgentStopControl {
	stop?: boolean;
	reason?: string;
}

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1).
 *
 * A TERMINATING completion-gate decision.
 *
 * `terminate: true` ends the run as a truthful termination
 * (`status: "aborted"`). It is NOT a completion, NOT a user handoff and
 * NOT an authorization to resume.
 *
 * It lives HERE — next to `AgentStopControl` — because the completion gate is
 * part of `AgentRuntimeConfig` in this module, and `agents/types.ts` imports
 * FROM this module. Defining it here keeps the dependency one-directional.
 */
export interface AgentCompletionGateDecision {
	readonly terminate: true;
	/** The operator-visible reason for the termination. */
	readonly reason: string;
}

export interface AgentRunStartResult {
	stop?: boolean;
	reason?: string;
	/**
	 * Text to inject into the conversation as hook context (e.g. a hook's
	 * `contextModification`). Collected across hooks and appended after the
	 * run's input messages as a `<hook_context>` user message, so the model
	 * sees it on the run's first request.
	 */
	appendContext?: string;
}

export interface AgentBeforeModelResult {
	stop?: boolean;
	reason?: string;
	messages?: readonly AgentMessage[];
	tools?: readonly AgentToolDefinition[];
	options?: Record<string, unknown>;
}

export interface AgentAfterModelContext {
	snapshot: AgentRuntimeStateSnapshot;
	assistantMessage: AgentMessage;
	finishReason: AgentModelFinishReason;
	/** HTTP X-Request-ID when exposed by the model adapter; hidden retry IDs are not included. */
	requestId?: string;
}

export interface AgentBeforeToolContext {
	snapshot: AgentRuntimeStateSnapshot;
	tool: AgentTool;
	toolCall: AgentToolCallPart;
	input: unknown;
}

export interface AgentBeforeToolResult {
	skip?: boolean;
	stop?: boolean;
	reason?: string;
	input?: unknown;
	policy?: ToolPolicy;
	/**
	 * Text to inject into the conversation as hook context (e.g. a hook's
	 * `contextModification`). Collected across hooks and appended after this
	 * iteration's tool results as a `<hook_context>` user message, so the
	 * model sees it on the next request.
	 */
	appendContext?: string;
}

export interface AgentAfterToolContext {
	snapshot: AgentRuntimeStateSnapshot;
	tool: AgentTool;
	toolCall: AgentToolCallPart;
	input: unknown;
	result: AgentToolResult;
	startedAt: Date;
	endedAt: Date;
	durationMs: number;
}

export interface AgentAfterToolResult {
	stop?: boolean;
	reason?: string;
	result?: AgentToolResult;
	/**
	 * Text to inject into the conversation as hook context (e.g. a hook's
	 * `contextModification`). Collected across hooks and appended after this
	 * iteration's tool results as a `<hook_context>` user message, so the
	 * model sees it on the next request.
	 */
	appendContext?: string;
}

/**
 * C1.2 observable seam: the production `ToolRuntimeOutcome` that
 * `AgentRuntime.executePreparedTool` produced for a single tool call.
 *
 * This is the hook that proves the runtime wiring closed. The integration
 * tests assert against the captured value here — NOT by replaying the
 * classifier themselves.
 *
 * Intentionally narrow:
 *   - Read-only observation. The hook does NOT take a return value,
 *     does NOT mutate `outcome`, and does NOT route to RecoveryTracker.
 *   - Per-call local. C1.2 deliberately does not aggregate across calls.
 *   - No telemetry, no UI, no persistence surface introduced here.
 *
 * Future ACTs may route this outcome through RecoveryTracker / telemetry
 * by adding a NEW hook or by consuming this hook from a higher layer —
 * not by changing the signature of this observation hook.
 */
export interface AgentToolRuntimeOutcomeHookContext {
	toolCall: AgentToolCallPart;
	outcome: ToolRuntimeOutcome;
}

export interface AgentRunLifecycleContext {
	snapshot: AgentRuntimeStateSnapshot;
}

// =============================================================================
// Runtime hook bag
// =============================================================================

/**
 * 8-callback hook bag consumed by `AgentRuntime`.
 */
export interface AgentRuntimeHooks {
	beforeRun?: (
		context: AgentRunLifecycleContext,
	) =>
		| AgentRunStartResult
		| undefined
		| Promise<AgentRunStartResult | undefined>;
	afterRun?: (
		context: AgentRunLifecycleContext & { result: AgentRunResult },
	) => void | Promise<void>;
	beforeModel?: (
		context: AgentBeforeModelContext,
	) =>
		| AgentBeforeModelResult
		| undefined
		| Promise<AgentBeforeModelResult | undefined>;
	afterModel?: (
		context: AgentAfterModelContext,
	) => AgentStopControl | undefined | Promise<AgentStopControl | undefined>;
	beforeTool?: (
		context: AgentBeforeToolContext,
	) =>
		| AgentBeforeToolResult
		| undefined
		| Promise<AgentBeforeToolResult | undefined>;
	afterTool?: (
		context: AgentAfterToolContext,
	) =>
		| AgentAfterToolResult
		| undefined
		| Promise<AgentAfterToolResult | undefined>;
	/**
	 * C1.2 observable seam. Fires once per tool call after the runtime
	 * has produced a `ToolRuntimeOutcome` for that call. Read-only
	 * observation; not a control plane. See
	 * `AgentToolRuntimeOutcomeHookContext`.
	 */
	onToolRuntimeOutcome?: (
		context: AgentToolRuntimeOutcomeHookContext,
	) => void | Promise<void>;
	onEvent?: (event: AgentRuntimeEvent) => void | Promise<void>;
}

// =============================================================================
// Plugins
// =============================================================================

export interface AgentRuntimePluginContext {
	agentId: string;
	agentRole?: AgentRole;
	systemPrompt?: string;
}

export interface AgentRuntimePluginSetup {
	// biome-ignore lint/suspicious/noExplicitAny: tool input/output types vary per tool
	tools?: readonly AgentTool<any, any>[];
	hooks?: Partial<AgentRuntimeHooks>;
}

export interface AgentRuntimePlugin {
	name: string;
	setup?: (
		context: AgentRuntimePluginContext,
	) =>
		| AgentRuntimePluginSetup
		| undefined
		| Promise<AgentRuntimePluginSetup | undefined>;
}

// =============================================================================
// Runtime config
// =============================================================================

/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02).
 *
 * Optional, operator-authorized resource envelope for a task's inference.
 *
 * DEFAULT OFF: when a field is absent its dimension is disabled. When the whole
 * object is absent the runtime behaves exactly as before (unbounded). A present
 * `0` means "no admission authorized" for that dimension. An invalid value
 * (negative / non-integer) is an explicit configuration rejection.
 *
 * The envelope is TASK-scoped, not request/run/epoch-scoped: the same counters
 * persist across TWL yield, same-item renewal, compaction, autonomous
 * continuation, provider retry, model switch, runtime recreation and same-task
 * resumption, so long as the task authority passes the SAME `resourceBudget`
 * object to each runtime instance it creates.
 */
export interface AgentResourceLimits {
	/** Hard ceiling on admitted LOGICAL inference operations for the task. */
	maxLogicalRequests?: number;
	/**
	 * Hard ceiling on provider-facing dispatch ATTEMPTS (including retries) on
	 * routes the runtime can observe. SDK-internal transport retries remain
	 * opaque unless a caller supplies an explicit `requestPolicy`; this ceiling
	 * binds the dispatches the runtime issues, not an opaque loop inside the SDK.
	 */
	maxPhysicalAttempts?: number;
	/**
	 * Hard admission deadline, measured as task-scoped elapsed wall time in ms
	 * from envelope creation. Uses a monotonic clock internally.
	 */
	maxElapsedMs?: number;
	/**
	 * Injectable monotonic clock (ms) used for `maxElapsedMs`. Tests supply a
	 * deterministic clock. Defaults to `performance.now`. Never a wall clock.
	 */
	clock?: () => number;
	/**
	 * HCE-02 CORRECTION-01: EXPLICIT operator authorization to re-authorize a
	 * task whose in-process accounting did not survive a restart.
	 *
	 * When false/absent, the task-authority owner constructs an envelope that
	 * DENIES inference with `RESOURCE_ACCOUNTING_UNAVAILABLE` until the
	 * operator explicitly authorizes. It is read only from the operator
	 * configuration boundary (never from the model or the task content).
	 */
	authorizeRestartAccountingLoss?: boolean;
}

/**
 * Operator-actionable reason a resource admission was denied. These reuse a
 * small fixed vocabulary; they do not imply a new public protocol.
 */
export type AgentResourceDenialReason =
	| "LOGICAL_REQUEST_LIMIT_EXHAUSTED"
	| "PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED"
	| "TASK_DEADLINE_EXHAUSTED"
	| "PROVIDER_QUOTA_EXHAUSTED"
	| "RESOURCE_ACCOUNTING_UNAVAILABLE";

export type AgentResourceAdmissionDecision =
	| { ok: true }
	| { ok: false; reason: AgentResourceDenialReason };

/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02).
 *
 * The task-authority-owned resource budget, as consumed by the runtime. The
 * implementation lives in `@cline/agents`; this structural interface lets the
 * shared config reference it without a shared→agents dependency. A host owns
 * ONE instance per task and passes it across runtime recreation so the task's
 * authorization is conserved.
 */
export interface AgentResourceBudget {
	/** Charge a new logical inference operation, or deny it. Synchronous/atomic. */
	admitLogicalRequest(): AgentResourceAdmissionDecision;
	/** Charge a provider dispatch attempt, or deny it. Synchronous/atomic. */
	admitPhysicalAttempt(): AgentResourceAdmissionDecision;
	/** Record a provider-declared quota/credit exhaustion as a standing blocker. */
	markProviderQuotaExhausted(reason?: string): void;
	/** True when at least one dimension is currently exhausted. */
	readonly exhausted: boolean;
	/** A read-only accounting snapshot for evidence/telemetry. */
	snapshot(): {
		logicalRequests: number;
		physicalAttempts: number;
		providerQuotaExhausted: boolean;
		denialCount: number;
		/**
		 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02)
		 * — CORRECTION-01: the LAST delegated-grant decision, carried
		 * through the EXISTING accounting surface.
		 *
		 * It names the decision, the refusal reason, the evidence identity
		 * that justified (or failed to justify) the grant, and the allocation
		 * delta the grant moved. It is absent when no grant decision has been
		 * taken yet, which is an ABSENCE of a decision and never a fabricated
		 * one.
		 */
		lastGrantDecision?: {
			readonly granted: boolean;
			readonly reason?: string;
			readonly evidenceId?: string;
			readonly allocationDelta?: number;
		};
	};
}

export interface AgentRuntimeConfig {
	/**
	 * Stable end-user distinct ID used for provider and observability metadata.
	 * This is intentionally separate from the host-owned session id.
	 */
	distinctId?: string;
	/** Calling client surface, for example `cline-vscode` or `cline-sdk`. */
	clientName?: string;
	/** Calling client version, such as the VS Code extension version. */
	clientVersion?: string;
	/** Version of the Cline Core SDK executing the runtime. */
	clineCoreVersion?: string;
	/**
	 * Core/hub runtime session identifier.
	 *
	 * The host-owned lifecycle id for the task/session containing this runtime.
	 * It is stable for hub subscriptions, session persistence, abort/stop
	 * commands, and approval routing. It can differ from `conversationId`, which
	 * tracks the agent transcript.
	 */
	sessionId?: string;
	agentId?: string;
	/**
	 * Agent conversation/transcript identifier.
	 *
	 * Used by the stateless agent loop, tools, hooks, telemetry, and model
	 * history correlation. This id follows the current conversation store and
	 * should not be used as the hub/session routing key.
	 */
	conversationId?: string;
	parentAgentId?: string | null;
	agentRole?: AgentRole;
	systemPrompt?: string;
	/**
	 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the provenance of the
	 * effective instruction composition this runtime's system prompt was
	 * composed from.
	 *
	 * It is the ordered list of contributing instruction documents and the
	 * deterministic digest of the content ACTUALLY consumed by the
	 * composition. The runtime carries it into the request's transport
	 * metadata so an OBSERVED provider request can be joined to the
	 * instruction composition it was composed with.
	 *
	 * It carries identities and digests only — never raw instruction text.
	 * When the composition could not be observed it is ABSENT rather than
	 * reconstructed from a later filesystem state.
	 */
	instructionProvenance?: InstructionCompositionProvenance;
	messageModelInfo?: AgentMessage["modelInfo"];
	model: AgentModel;
	modelOptions?: Record<string, unknown>;
	/** Provider-executed tools, separate from locally executed AgentTools. */
	modelTools?: readonly import("./llms/model-tools").ModelTool[];
	// biome-ignore lint/suspicious/noExplicitAny: tool input/output types vary per tool
	tools?: readonly AgentTool<any, any>[];
	hooks?: Partial<AgentRuntimeHooks>;
	plugins?: readonly AgentRuntimePlugin[];
	logger?: BasicLogger;
	telemetry?: ITelemetryService;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: optional read-only observation sink.
	 *
	 * The runtime REPORTS observable facts (model request boundaries, tool
	 * boundaries, loop-detector verdicts) through this sink. The runtime never
	 * reads a decision back, so the sink can never influence execution.
	 *
	 * When absent (the default), the runtime pays a single null check per
	 * boundary and behaves bit-identically to a build without this feature.
	 */
	modelBehaviorTraceSink?: import("./runtime/model-behavior-trace").ModelBehaviorTraceSink;
	/**
	 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01-C1 (AMENDMENT A1)
	 * — TANC-01-C1-AD01: the COMMITTED TOOL-RESULT HANDOFF notification.
	 *
	 * Invoked at the real conversation-commit seam — the moment a tool result
	 * has been pushed into the conversation transcript and its `message-added`
	 * event is about to be emitted — with the runtime's own invocation
	 * identity (`toolCallId`) and the tool's `toolName`.
	 *
	 * This is NOT the model-behavior trace sink. That sink is strictly
	 * diagnostic, and the runtime never reads a decision back from it. This
	 * hook is deliberately SEPARATE and EXPLICITLY TYPED because a host uses
	 * it to advance an EXISTING settlement authority whose prerequisite (an
	 * acknowledged delivery to the conversation) has just become true. It is
	 * not a new completion authority: the host owns what it does with the
	 * notification, and the runtime neither decides nor observes an outcome.
	 *
	 * TANC-01-C1-A2 (W1): the hook carries the committed part's OWN
	 * authenticating facts — its `isError` classification and its `output`
	 * exactly as it entered the conversation — because an invocation
	 * identity alone does not establish that the delivered result is the
	 * successful terminal observation the host is waiting to settle.
	 *
	 * Failure-isolated: a throwing hook cannot affect tool execution, the
	 * transcript, or the run. When absent (the default) the runtime pays a
	 * single null check per tool result.
	 */
	onToolResultCommitted?: (input: {
		toolCallId: string;
		toolName: string;
		/** The runtime's own error classification of the committed part. */
		isError: boolean;
		/** The committed part's output, exactly as committed. */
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
	compactionShadowSink?: import("./runtime/compaction-shadow").CompactionShadowSink;
	/**
	 * ACT-CLINEMM-R2-SELECTION-CONTRACT-CORRECTION-01: optional read-only
	 * observation sink for the R2 bounded-objective SELECTION boundary.
	 *
	 * The runtime REPORTS the generated objective text, the parsed
	 * proposal and the exact validation disposition. The runtime never
	 * reads a decision back, so the sink can never influence the selection,
	 * the validation, or the completion authority.
	 *
	 * DEFAULT OFF: when absent, the runtime pays a single null check at
	 * the boundary and behaves bit-identically to a build without this
	 * feature.
	 */
	boundedObjectiveSelectionTraceSink?: import("./agents/bounded-objective").BoundedObjectiveSelectionTraceSink;
	/**
	 * Extra properties for the `agent.run-finished` / `agent.run-failed`
	 * telemetry mirror, read once when the run ends. Lets the host attach
	 * diagnostics it derives from runtime events without the loop owning them.
	 */
	runEndTelemetryProperties?: () => TelemetryProperties;
	initialMessages?: readonly AgentMessage[];
	maxIterations?: number;
	/**
	 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02).
	 *
	 * When present, the runtime creates a task-scoped resource-admission
	 * envelope from these limits. DEFAULT OFF: absent means all dimensions
	 * disabled and behavior is identical to before this ACT.
	 */
	resourceLimits?: AgentResourceLimits;
	/**
	 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02).
	 *
	 * The task-authority-owned resource envelope. When supplied it TAKES
	 * PRECEDENCE over `resourceLimits` (which would mint a fresh one). A host
	 * that recreates the runtime for the SAME task passes the SAME envelope so
	 * resource authorization is conserved across runtime recreation (W3.2).
	 */
	resourceBudget?: AgentResourceBudget;
	/**
	 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1) —
	 * THE QUALIFIED CONSTRUCTION PROVENANCE.
	 *
	 * Set ONLY by the task owner that actually owns this task's ONE envelope
	 * (`LocalRuntimeHost`, resolving it through `TaskResourceBudgetAuthority`).
	 * It is ABSENT by default, and absent means LEGACY.
	 *
	 * The runtime refuses to retire its independent run-wide stagnation
	 * recovery authority unless this capability BINDS, BY IDENTITY, to the
	 * envelope the runtime actually enforces. Merely supplying a finite
	 * envelope — or a structurally compatible custom budget — is therefore
	 * insufficient, and a caller-provided or stale envelope can never
	 * establish eligibility.
	 */
	taskGlobalInferenceAuthority?: import("./agents/execution-stagnation").TaskGlobalInferenceAuthority;
	completionPolicy?: {
		requireCompletionTool?: boolean;
		completionGuard?: () => string | undefined;
		/**
		 * ACT-CLINEMM-R2-TWL-RUNTIME-COMPLETION-AUTHORITY-01 (W3): see
		 * `AgentRuntimeConfig["completionPolicy"]` in ./agents/types.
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
	 * The runtime-owned execution-stagnation recovery policy.
	 *
	 * When enabled, the agent runtime observes each execution round and, if
	 * a configurable streak of consecutive rounds produced no productive
	 * step, injects ONE runtime-owned corrective instruction before the next
	 * model request. The instruction describes observable execution facts and
	 * asks for the next smallest useful experiment or edit; execution then
	 * continues AUTOMATICALLY without user confirmation.
	 *
	 * The policy is OPT-IN: when it is absent the runtime behaves exactly as
	 * before (no observation cost, no injected message, no accounting).
	 *
	 * The accounting is RUN-SCOPED and lives on the runtime instance, so it
	 * survives compaction (compaction replaces the PROVIDER REQUEST messages,
	 * never the runtime's canonical transcript or its counters).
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
	 * model request.
	 *
	 * The parent task remains authoritative throughout: the objective is a
	 * child of it, the parent's completion obligations are untouched, and
	 * the parent's terminal completion tool is never invoked on the
	 * objective's behalf.
	 *
	 * The policy is OPT-IN: when it is absent the runtime behaves exactly as
	 * before (no selection inference, no dispatch, no accounting).
	 *
	 * The accounting is RUN-SCOPED and lives on the runtime instance, so it
	 * survives compaction (compaction replaces the PROVIDER REQUEST messages,
	 * never the runtime's canonical transcript or its counters).
	 */
	boundedObjectivePolicy?: BoundedObjectivePolicy;
	/**
	 * ACT-CLINEMM-OUTPUT-EXHAUSTION-RECOVERY-LIFECYCLE-01.
	 *
	 * The RECOVERY-ONLY GENERATION OVERRIDE policy.
	 *
	 * A BOUNDED BEHAVIORAL EXPERIMENT: it attaches ONE request-local
	 * output-budget increase to the next authorized recovery request. It is
	 * NOT a global generation-limit increase, NOT a compaction-threshold
	 * change and NOT a provider or model switch — the global default (8192
	 * for MiniMax-M3.1-Flash at LOW reasoning effort) is untouched and every
	 * other model, provider and reasoning effort retains its existing
	 * configuration.
	 *
	 * The policy is OPT-IN and DEFAULT_OFF: when it is absent, or explicitly
	 * disabled, the runtime behaves exactly as before. There is no persisted
	 * setting and no installed models.json modification.
	 */
	recoveryOutputOverridePolicy?: RecoveryOutputOverridePolicy;
	toolExecution?: "sequential" | "parallel";
	toolPolicies?: Record<string, ToolPolicy>;
	toolContextMetadata?: Record<string, unknown>;
	requestToolApproval?: (
		request: ToolApprovalRequest,
	) => Promise<ToolApprovalResult> | ToolApprovalResult;
	/**
	 * Optional host-owned request projection hook invoked before each model call.
	 *
	 * Returned messages affect only the provider request for the current call.
	 * They do not replace the canonical runtime transcript, are not persisted as
	 * session history, and are not reflected in AgentRunResult.messages.
	 */
	prepareTurn?: (
		context: AgentRuntimePrepareTurnContext,
	) =>
		| Promise<AgentRuntimePrepareTurnResult | undefined>
		| AgentRuntimePrepareTurnResult
		| undefined;
	// Optional host callback used by interactive sessions to inject a queued
	// user steering message between agent loop iterations, before the next
	// model request.
	consumePendingUserMessage?: () =>
		| string
		| undefined
		| Promise<string | undefined>;
}

// =============================================================================
// Runtime event union
// =============================================================================

export type AgentRuntimeEvent =
	| {
			type: "run-started";
			snapshot: AgentRuntimeStateSnapshot;
	  }
	| {
			type: "message-added";
			snapshot: AgentRuntimeStateSnapshot;
			message: AgentMessage;
	  }
	| {
			type: "turn-started";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
	  }
	| {
			type: "assistant-text-delta";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			text: string;
			accumulatedText: string;
	  }
	| {
			type: "assistant-reasoning-delta";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			text: string;
			accumulatedText: string;
			redacted?: boolean;
			metadata?: unknown;
	  }
	| {
			type: "assistant-media";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			media: GeneratedMedia;
	  }
	| {
			type: "assistant-message";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			message: AgentMessage;
			finishReason: AgentModelFinishReason;
	  }
	| {
			/**
			 * Progress while the model streams a tool call's arguments. Carries
			 * no arguments: consumers use it only to tell a slow stream from a
			 * silent one.
			 */
			type: "tool-call-delta";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
	  }
	| {
			type: "tool-started";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			toolCall: AgentToolCallPart;
	  }
	| {
			type: "tool-updated";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			toolCall: AgentToolCallPart;
			update: unknown;
	  }
	| {
			type: "tool-finished";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			toolCall: AgentToolCallPart;
			message: AgentMessage;
	  }
	| {
			type: "usage-updated";
			snapshot: AgentRuntimeStateSnapshot;
			usage: AgentUsage;
	  }
	| {
			type: "turn-finished";
			snapshot: AgentRuntimeStateSnapshot;
			iteration: number;
			toolCallCount: number;
	  }
	| {
			type: "status-notice";
			snapshot: AgentRuntimeStateSnapshot;
			message: string;
			metadata?: Record<string, unknown>;
	  }
	| {
			type: "run-finished";
			snapshot: AgentRuntimeStateSnapshot;
			result: AgentRunResult;
	  }
	| {
			type: "run-failed";
			snapshot: AgentRuntimeStateSnapshot;
			error: Error;
			/** Classification of the provider error that failed the run. */
			errorClass?: ProviderErrorClass;
	  }
	/**
	 * C1.5 canonical recovery state change.
	 *
	 * Emitted when the externally-observable recovery projection changes.
	 * The authoritative payload is `snapshot.recovery` (identical to
	 * `runtime.snapshot().recovery` at emission time, by construction —
	 * both come from the same `snapshot()` call). `previousRecovery` is
	 * supplied for convenience so a consumer can render a transition
	 * without retaining its own copy of prior state; it is NEVER the
	 * source of truth.
	 *
	 * Ordering guarantees:
	 *   - Emitted AFTER the authoritative recovery mutation, so the
	 *     payload always describes the state that governs the next
	 *     control decision.
	 *   - For the terminal latch, emitted BEFORE the run's terminal
	 *     event, so a consumer never sees "aborted" before learning why.
	 *   - For parallel tool batches, emitted at the BATCH BOUNDARY only;
	 *     scheduler-dependent per-tool intermediates are suppressed.
	 */
	/**
	 * RSMT01 execution transition.
	 *
	 * Emitted when the externally-observable execution
	 * projection changes (any of `modelStreaming`,
	 * `tooling`, `awaitingApproval` flips).
	 * Authoritative payload is `snapshot.execution`.
	 * Mirrors the C1.5 `recovery-state-changed` design.
	 */
	| {
			type: "execution-state-changed";
			snapshot: AgentRuntimeStateSnapshot;
			/** Projection immediately before the authoritative mutation. */
			previousExecution: AgentRuntimeExecutionState;
	  }
	| {
			type: "recovery-state-changed";
			snapshot: AgentRuntimeStateSnapshot;
			/** Projection immediately before the authoritative mutation. */
			previousRecovery: AgentRuntimeRecoverySnapshot;
	  }
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (fifteenth-pass): PUBLICATION_BIND.
	 *
	 * Emitted when the externally-observable working-context
	 * (`snapshot.currentWorkingContextEstimate`) changes.
	 * The authoritative payload is the SAME snapshot
	 * pulled by every other `*-state-changed` family, so
	 * `runtime.snapshot().currentWorkingContextEstimate`
	 * remains the single source of truth.
	 *
	 * `previousWorkingContextEstimate` is a convenience
	 * for transition rendering; it is NEVER the source of
	 * truth (mirrors the C1.5 `previousRecovery` /
	 * RSMT01 `previousExecution` convention).
	 *
	 * Observation event: must NOT throw if a listener
	 * throws; must NOT block later subscribers. The event
	 * is registered in `emit()`'s `isObservationEvent`
	 * set so the same per-listener try/catch swallow
	 * applies (mirrors `recovery-state-changed` /
	 * `execution-state-changed`).
	 *
	 * Ordering guarantees:
	 *   - Emitted AFTER the authoritative capture (the
	 *     snapshot at emission carries the same W the
	 *     capture stored in `state`).
	 *   - Emitted BEFORE the corresponding
	 *     `model.stream()` invocation resumes, so a
	 *     host/projection consumer observes the new W
	 *     before any provider-derived event can land
	 *     (pinned by
	 *     `agent-runtime.working-context-publication.test.ts`).
	 */
	| {
			type: "working-context-state-changed";
			snapshot: AgentRuntimeStateSnapshot;
			previousWorkingContextEstimate?: number;
	  };

// =============================================================================
// Run result
// =============================================================================

export interface AgentRunResult {
	agentId: string;
	agentRole?: AgentRole;
	runId: string;
	status: Exclude<AgentRunStatus, "idle" | "running">;
	iterations: number;
	outputText: string;
	messages: readonly AgentMessage[];
	usage: AgentUsage;
	error?: Error;
	/**
	 * ACT-CLINEMM-OPD-03-C3 — THE APPLIED-STOP OPERATIONAL FACT.
	 *
	 * THE REAL COMMITTED APPLICATION BOUNDARY, ON THE OPERATIONAL CARRIER.
	 *
	 * The runtime decides a controlled stop at its request boundary
	 * (`applyStopControl`), and the run's terminal disposition is committed
	 * LATER, at the terminal commit boundary of the run loop. This record is
	 * built there — at the boundary that actually commits the disposition —
	 * from the REQUEST identity the authority recorded and the status that was
	 * committed. It is therefore an APPLICATION fact, never a request.
	 *
	 * WHY IT IS ON THE RESULT
	 * -----------------------
	 * The result is the operational carrier every consumer already receives
	 * (`run-finished` -> `done`). Carrying the fact HERE means the host can
	 * decide the lifecycle from the runtime's OWN committed facts WITHOUT
	 * consulting any diagnostic retention: the decision is identical whether
	 * diagnostic tracing is OFF or ON (I10).
	 *
	 * ABSENT when no controlled stop was applied (a normal completion, a
	 * provider failure, an operator cancellation that no stop authority
	 * requested). Absence is honest: it is never a fabricated `applied`.
	 */
	appliedStop?: AgentAppliedStopRecord;
}

/**
 * ACT-CLINEMM-OPD-03-C3 — the closed, typed APPLIED-STOP operational fact.
 *
 * Every field is either a closed-vocabulary token recorded by the authority
 * that actually decided the stop, or absent. There is no free-form reason and
 * no derived/guessed value: a consumer that cannot establish the application
 * from these facts must fail closed rather than infer one.
 */
export interface AgentAppliedStopRecord {
	/** Schema version of this operational fact. */
	schemaVersion: 1;
	/**
	 * The execution-run identity the application is bound to. It is the SAME
	 * identity the terminal event carries, so an accepted transition binds to
	 * THIS occurrence and never to a session or a recency window.
	 */
	runId: string;
	/** The terminal status the runtime ACTUALLY committed. */
	terminalStatus: "completed" | "aborted" | "failed";
	/**
	 * Whether the requested stop was APPLIED by the committed disposition.
	 * `not_applied` is a truthful outcome: the run ended for another reason.
	 */
	applicationOutcome: "applied" | "not_applied";
	/**
	 * The abort origin recorded at the REQUEST boundary (e.g.
	 * `runtime_controlled_stop`). Captured there, not reconstructed here.
	 */
	abortOrigin?: string;
	/** The closed stop authority that requested the stop. */
	stopAuthority?: string;
	/** The closed stop reason the authority recorded. */
	stopReason?: string;
}
