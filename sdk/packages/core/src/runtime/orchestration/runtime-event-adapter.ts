/**
 * Adapter from the new `AgentRuntimeEvent` union (defined
 * in `@cline/shared/src/agent.ts`) to the legacy `AgentEvent` union
 * (9 top-level types, defined in
 * `@cline/shared/src/agents/types.ts`) consumed by today's
 * `Agent.subscribeEvents` callback.
 *
 * @see PLAN.md §3.1  — new file introduced alongside the core runtime port.
 * @see PLAN.md §3.3.2 — variant-by-variant OLD → NEW mapping.
 * @see PLAN.md §3.2.4 — called from `Agent.subscribeEvents` inside the
 *                       legacy-agent facade.
 *
 * --- IMPLEMENTATION NOTE — PLAN §3.3.2 text/reasoning-delta rows ----------
 *
 * PLAN.md §3.3.2 describes `assistant-text-delta` as "first delta →
 * content_start, subsequent → content_update". The **actual** legacy
 * shape forbids this: `AgentContentUpdateEvent.contentType` is
 * hard-typed as `"tool"` in
 * `packages/shared/src/agents/types.ts:87`, and the legacy
 * turn-processor
 * (`packages/agents/src/runtime/turn-processor.ts:82-87,113-118`)
 * emits a `content_start` event for **every** text delta and for
 * **every** reasoning delta — not just the first. This adapter
 * preserves that observable behavior (what every legacy consumer
 * relies on today) over the description in §3.3.2.
 *
 *   text deltas      → content_start { contentType:"text", text,
 *                        accumulated } (per delta)
 *   reasoning deltas → content_start { contentType:"reasoning",
 *                        reasoning, redacted } (per delta)
 *   assistant-media   → content_end { contentType:"media", media }
 *                        at the original stream position
 *   assistant-message → one content_end { contentType:"text", text }
 *                        if any text parts; one
 *                        content_end { contentType:"reasoning", reasoning }
 *                        if any reasoning parts
 *                        (turn-processor.ts:157-170).
 *
 * --- STATEFUL BOOK-KEEPING ------------------------------------------------
 *
 *  1. Rolling usage totals. `usage-updated` carries the already-
 *     accumulated snapshot (agent-runtime.ts:668-683). Legacy
 *     `AgentUsageEvent` wants both per-turn delta and accumulated
 *     totals; the adapter subtracts the previous accumulated value
 *     from the incoming one to produce the delta.
 *  2. Tool timing. `tool-finished` does not carry `durationMs`. The
 *     adapter records `Date.now()` on `tool-started` (keyed by
 *     `toolCallId`) and computes `durationMs` at `tool-finished`.
 *     Matches `tool-orchestrator.ts:112-131`.
 *
 * Both are scoped to a single adapter instance and cleared by
 * `reset()`.
 */

import type {
	AgentEvent,
	AgentFinishReason,
	AgentMessage,
	AgentReasoningPart,
	AgentRuntimeEvent,
	AgentTextPart,
	AgentToolResultPart,
	AgentUsage,
	LegacyAgentUsage,
} from "@cline/shared";
import { decodePolicyRefusal } from "@cline/shared";

// =============================================================================
// Helpers
// =============================================================================

type StatusNoticeReason = Extract<AgentEvent, { type: "notice" }>["reason"];

function resolveStatusNoticeReason(
	reason: unknown,
): StatusNoticeReason | undefined {
	switch (reason) {
		case "auto_compaction":
		case "manual_compaction":
		case "compaction_budget_emergency":
			return reason;
		default:
			return undefined;
	}
}

function extractTextPart(message: AgentMessage): string | undefined {
	const parts = message.content.filter(
		(part): part is AgentTextPart => part.type === "text",
	);
	if (parts.length === 0) {
		return undefined;
	}
	return parts.map((part) => part.text).join("");
}

function extractReasoningPart(
	message: AgentMessage,
): { reasoning: string; redacted: boolean } | undefined {
	const parts = message.content.filter(
		(part): part is AgentReasoningPart => part.type === "reasoning",
	);
	if (parts.length === 0) {
		return undefined;
	}
	return {
		reasoning: parts.map((part) => part.text).join(""),
		redacted: parts.some((part) => part.redacted === true),
	};
}

function extractToolResultPart(
	message: AgentMessage,
): AgentToolResultPart | undefined {
	return message.content.find(
		(part): part is AgentToolResultPart => part.type === "tool-result",
	);
}

function textFromMessage(message: AgentMessage | undefined): string {
	if (!message) {
		return "";
	}
	return extractTextPart(message) ?? "";
}

function statusToLegacyFinishReason(
	status: "completed" | "aborted" | "failed",
): AgentFinishReason {
	switch (status) {
		case "completed":
			return "completed";
		case "aborted":
			return "aborted";
		case "failed":
			return "error";
	}
}

function deriveToolError(
	result: AgentToolResultPart | undefined,
): string | undefined {
	if (!result || result.isError !== true) {
		return undefined;
	}
	if (typeof result.output === "string") {
		return result.output;
	}
	if (result.output instanceof Error) {
		return result.output.message;
	}
	try {
		return JSON.stringify(result.output);
	} catch {
		return String(result.output);
	}
}

// =============================================================================
// Stateful adapter
// =============================================================================

/**
 * Per-subscriber adapter instance. Constructed once per
 * `Agent.subscribeEvents` registration (or per `SessionRuntime`),
 * used for the lifetime of that subscription, and `reset()` at the
 * start of every new run.
 *
 * `translate(event)` returns zero, one, or two `AgentEvent`s. An
 * array is needed because a single `assistant-message` may yield both
 * a text `content_end` and a reasoning `content_end`. Empty array
 * means the event is intentionally suppressed (§3.3.2 rows
 * `run-started`, `message-added`).
 */
export class RuntimeEventAdapter {
	private lastUsage: AgentUsage = {
		inputTokens: 0,
		outputTokens: 0,
		cacheReadTokens: 0,
		cacheWriteTokens: 0,
		totalCost: 0,
		reasoningTokenCount: 0,
	};

	private toolStartedAt = new Map<string, number>();

	translate(event: AgentRuntimeEvent): AgentEvent[] {
		switch (event.type) {
			case "run-started":
				return [];
			case "message-added":
				return [];
			case "turn-started":
				return [
					{
						type: "iteration_start",
						iteration: event.iteration,
						// ACT-CLINEMM-OPD-01-C3-C6 — transport the run identity
						// (from the turn-started snapshot) onto the legacy
						// iteration_start so the host can bind the accepted
						// current owner BEFORE any terminal `done`.
						...(event.snapshot.runId !== undefined ? { runId: event.snapshot.runId } : {}),
					},
				];
			case "turn-finished":
				return [
					{
						type: "iteration_end",
						iteration: event.iteration,
						hadToolCalls: event.toolCallCount > 0,
						toolCallCount: event.toolCallCount,
					},
				];
			case "assistant-text-delta":
				return [
					{
						type: "content_start",
						contentType: "text",
						text: event.text,
						accumulated: event.accumulatedText,
					},
				];
			case "assistant-reasoning-delta":
				return [
					{
						type: "content_start",
						contentType: "reasoning",
						reasoning: event.text,
						redacted: event.redacted === true,
					},
				];
			case "assistant-media":
				return [
					{
						type: "content_end",
						contentType: "media",
						media: event.media,
					},
				];
			case "assistant-message":
				return this.translateAssistantMessage(event.message);
			case "tool-started":
				return this.translateToolStarted(event);
			case "tool-call-delta":
				return [];
			case "tool-updated":
				return [
					{
						type: "content_update",
						contentType: "tool",
						toolName: event.toolCall.toolName,
						toolCallId: event.toolCall.toolCallId,
						update: event.update,
					},
				];
			case "tool-finished":
				return this.translateToolFinished(event);
			case "usage-updated":
				return this.translateUsage(event.usage, event.snapshot.runId);
			case "status-notice":
				return [
					{
						type: "notice",
						noticeType: "status",
						displayRole: "status",
						message: event.message,
						reason: resolveStatusNoticeReason(event.metadata?.reason),
						metadata: event.metadata,
					},
				];
			case "run-finished":
				return this.translateRunFinished(event.result);
			case "run-failed":
				return [
					{
						type: "error",
						error: event.error,
						errorClass: event.errorClass,
						recoverable: false,
						iteration: event.snapshot.iteration,
					},
				];
			case "recovery-state-changed":
				// C1.5: no legacy `AgentEvent` translation.
				//
				// The legacy event stream is the CHAT/UI projection, and
				// C1.5 explicitly stops before UI. Manufacturing a
				// `notice` here would push recovery prose into the
				// conversation and invite consumers to re-derive state by
				// parsing it — precisely the anti-pattern this stage
				// forbids.
				//
				// Recovery truth remains fully available to core
				// consumers through the canonical runtime surfaces:
				// `AgentRuntimeEvent` (subscribe) and
				// `AgentRuntime.snapshot().recovery`. Note that every
				// legacy-translated event already carries the current
				// projection on `event.snapshot.recovery`, so no
				// information is lost by returning nothing here.
				//
				// This case is explicit rather than folded into a
				// `default`, so the `never` check below keeps mapping
				// future event-union additions.
				return [];
				case "execution-state-changed":
					// RSMT01: no legacy `AgentEvent` translation.
					//
					// Like `recovery-state-changed`, the
					// execution transition is a runtime-state
					// observation. Translating it to prose
					// would invite consumers to re-derive
					// state by parsing it — the very
					// anti-pattern this projection is
					// designed to prevent.
					return [];
				case "working-context-state-changed":
					// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-
					// HEADER-TRANSPORT-REPAIR01
					// (fifteenth-pass): no legacy
					// `AgentEvent` translation. The
					// working-context transition is a
					// runtime-state observation; like
					// recovery-state-changed and
					// execution-state-changed, it is read
					// off the runtime snapshot surface,
					// not the legacy chat projection.
					// Truth lives at
					// `AgentRuntime.snapshot()
					//   .currentWorkingContextEstimate`;
					// the broadcast itself is
					// observation, not prose.
					return [];
				default: {
				const _exhaustive: never = event;
				return _exhaustive;
			}
		}
	}

	reset(): void {
		this.lastUsage = {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			reasoningTokenCount: 0,
		};
		this.toolStartedAt.clear();
	}

	// ------- per-variant translators ------------------------------------

	private translateAssistantMessage(message: AgentMessage): AgentEvent[] {
		const out: AgentEvent[] = [];
		const text = extractTextPart(message);
		if (text !== undefined) {
			out.push({ type: "content_end", contentType: "text", text });
		}
		const reasoning = extractReasoningPart(message);
		if (reasoning !== undefined) {
			out.push({
				type: "content_end",
				contentType: "reasoning",
				reasoning: reasoning.reasoning,
			});
		}
		return out;
	}

	private translateToolStarted(event: {
		toolCall: {
			toolCallId: string;
			toolName: string;
			input: unknown;
			execution?: "client" | "provider";
		};
	}): AgentEvent[] {
		this.toolStartedAt.set(event.toolCall.toolCallId, Date.now());
		return [
			{
				type: "content_start",
				contentType: "tool",
				toolName: event.toolCall.toolName,
				toolCallId: event.toolCall.toolCallId,
				input: event.toolCall.input,
				execution: event.toolCall.execution,
			},
		];
	}

	private translateToolFinished(event: {
		toolCall: {
			toolCallId: string;
			toolName: string;
			execution?: "client" | "provider";
			metadata?: unknown;
		};
		message: AgentMessage;
	}): AgentEvent[] {
		const startedAt = this.toolStartedAt.get(event.toolCall.toolCallId);
		const durationMs =
			startedAt === undefined ? undefined : Date.now() - startedAt;
		this.toolStartedAt.delete(event.toolCall.toolCallId);
		const result = extractToolResultPart(event.message);
		const output = result?.output;
		const error = deriveToolError(result);
		// ACT-CLINEMM-REJECTED-COMMAND-PRESENTATION-TRUTH01:
		// Propagate the narrow lifecycle disposition the runtime stamps
		// on the toolCall's metadata. The translator must surface this
		// as `executionDisposition` on the legacy content_end so the
		// webview can render "executed" vs "rejected before execution"
		// truthfully. ABSENT for producers that pre-date the field —
		// the translator MUST treat absence as opaque (do not default
		// to either value).
		const dispositionRaw =
			event.toolCall.metadata &&
			typeof event.toolCall.metadata === "object" &&
			!Array.isArray(event.toolCall.metadata)
				? (event.toolCall.metadata as Record<string, unknown>)
						.executionDisposition
				: undefined;
		const executionDisposition =
			dispositionRaw === "executed" || dispositionRaw === "rejected_before_execution"
				? dispositionRaw
				: undefined;
		// ACT-CLINEMM-ALM-05-C1 (R3): the TRUSTED typed policy refusal the
		// runtime stamped on the tool-result part. Decoded STRICTLY here so a
		// shape-valid but untrusted payload cannot become a presentation
		// classification; absence stays absent.
		const policyRefusal = decodePolicyRefusal(result?.policyRefusal);
		return [
			{
				type: "content_end",
				contentType: "tool",
				toolName: event.toolCall.toolName,
				toolCallId: event.toolCall.toolCallId,
				output,
				error,
				durationMs,
				execution: event.toolCall.execution,
				...(executionDisposition !== undefined
					? { executionDisposition }
					: {}),
				...(policyRefusal !== undefined ? { policyRefusal } : {}),
			},
		];
	}

	private translateUsage(next: AgentUsage, runId?: string): AgentEvent[] {
		const deltaInput = next.inputTokens - this.lastUsage.inputTokens;
		const deltaOutput = next.outputTokens - this.lastUsage.outputTokens;
		const deltaCacheRead =
			next.cacheReadTokens - this.lastUsage.cacheReadTokens;
		const deltaCacheWrite =
			next.cacheWriteTokens - this.lastUsage.cacheWriteTokens;
		const prevCost = this.lastUsage.totalCost ?? 0;
		const nextCost = next.totalCost ?? 0;
		const deltaCost = nextCost - prevCost;
		const prevReasoning = this.lastUsage.reasoningTokenCount ?? 0;
		const nextReasoning = next.reasoningTokenCount ?? 0;
		const deltaReasoning = nextReasoning - prevReasoning;
		this.lastUsage = {
			inputTokens: next.inputTokens,
			outputTokens: next.outputTokens,
			cacheReadTokens: next.cacheReadTokens,
			cacheWriteTokens: next.cacheWriteTokens,
			totalCost: next.totalCost,
			reasoningTokenCount: next.reasoningTokenCount,
		};
		return [
			{
				type: "usage",
				inputTokens: Math.max(0, deltaInput),
				outputTokens: Math.max(0, deltaOutput),
				cacheReadTokens:
					deltaCacheRead === 0 ? undefined : Math.max(0, deltaCacheRead),
				cacheWriteTokens:
					deltaCacheWrite === 0 ? undefined : Math.max(0, deltaCacheWrite),
				cost: deltaCost === 0 ? undefined : deltaCost,
				reasoningTokenCount:
					deltaReasoning === 0 ? undefined : Math.max(0, deltaReasoning),
				totalInputTokens: next.inputTokens,
				totalOutputTokens: next.outputTokens,
				totalCacheReadTokens:
					next.cacheReadTokens === 0 ? undefined : next.cacheReadTokens,
				totalCacheWriteTokens:
					next.cacheWriteTokens === 0 ? undefined : next.cacheWriteTokens,
				totalCost: next.totalCost,
				// ACT-CLINEMM-CTX-01-C1 (C1-BRIDGE / R08): the REQUEST-BOUND
				// attribution is carried VERBATIM beside the delta and
				// cumulative counters. Those counters remain the AGGREGATE
				// EXPENDITURE of the turn and are NEVER substituted for a
				// request's occupancy; an absent authority stays ABSENT, an
				// explicit "unknown" stays an explicit DENIAL, and nothing is
				// synthesized, divided or clamped here.
				...(next.requestOccupancy !== undefined
					? { requestOccupancy: next.requestOccupancy }
					: {}),
				...(next.modelId !== undefined ? { modelId: next.modelId } : {}),
				...(next.effectiveCapacity !== undefined
					? { effectiveCapacity: next.effectiveCapacity }
					: {}),
				// ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): the DISTINCT quantities —
				// the nominal model window and WHICH quantity the denominator
				// is — carried verbatim, never conflated and never synthesized.
				...(next.modelContextWindow !== undefined
					? { modelContextWindow: next.modelContextWindow }
					: {}),
				...(next.effectiveCapacityScope !== undefined
					? { effectiveCapacityScope: next.effectiveCapacityScope }
					: {}),
				...(next.occurrenceId !== undefined
					? { occurrenceId: next.occurrenceId }
					: {}),
				// ACT-CLINEMM-CTX-01-C2 (D01/D02): the ACCEPTED OWNER
				// OCCURRENCE this usage belongs to, transported verbatim from
				// the runtime's own snapshot — exactly as `iteration_start`
				// already does. ABSENT when the producer established none.
				...(runId !== undefined && runId.length > 0 ? { runId } : {}),
			},
		];
	}

	private translateRunFinished(result: {
		status: "completed" | "aborted" | "failed";
		outputText: string;
		iterations: number;
		usage: AgentUsage;
		/**
		 * ACT-CLINEMM-OPD-01-C3 — the runtime's OWN execution-run identity.
		 * Carried through to the terminal `done` event so an ACCEPTED
		 * interruption transition can bind the APPLIED terminal outcome of a
		 * specific execution occurrence. Absent when the producer has none.
		 */
		runId?: string;
		/**
		 * ACT-CLINEMM-OPD-03-C3 — THE APPLIED-STOP OPERATIONAL FACT the runtime
		 * committed at its terminal boundary. Carried through to the terminal
		 * `done` event so the host decides the lifecycle from RUNTIME FACTS and
		 * never from diagnostic retention (I10).
		 */
		appliedStop?: import("@cline/shared").AgentAppliedStopRecord;
	}): AgentEvent[] {
		const usage: LegacyAgentUsage = {
			inputTokens: result.usage.inputTokens,
			outputTokens: result.usage.outputTokens,
			cacheReadTokens:
				result.usage.cacheReadTokens === 0
					? undefined
					: result.usage.cacheReadTokens,
			cacheWriteTokens:
				result.usage.cacheWriteTokens === 0
					? undefined
					: result.usage.cacheWriteTokens,
			totalCost: result.usage.totalCost,
		};
		return [
			{
				type: "done",
				reason: statusToLegacyFinishReason(result.status),
				text: result.outputText,
				iterations: result.iterations,
				usage,
				...(typeof result.runId === "string" && result.runId.length > 0
					? { runId: result.runId }
					: {}),
				...(result.appliedStop !== undefined
					? { appliedStop: result.appliedStop }
					: {}),
			},
		];
	}
}

// =============================================================================
// Stateless convenience export
// =============================================================================

/**
 * Stateless translator. Works correctly for every variant except
 * those that require bookkeeping:
 *
 *  - `usage-updated` — deltas cannot be computed without a prior
 *    snapshot; this function treats the prior snapshot as zero (so
 *    delta == accumulated). Adequate for a single event, incorrect
 *    across multiple.
 *  - `tool-finished` — `durationMs` is reported as `undefined`
 *    because the corresponding `tool-started` was never observed by
 *    this one-shot adapter.
 *
 * Production code must use `RuntimeEventAdapter` for multi-event
 * runs; this function exists for ad-hoc unit tests and one-shot
 * translations where bookkeeping does not matter.
 *
 * Returns `undefined` when the event maps to zero legacy events
 * (`run-started`, `message-added`, or an `assistant-message` that
 * carries no text/reasoning parts). When an event produces multiple
 * legacy events (e.g. `assistant-message` with both text and
 * reasoning parts), only the first is returned; callers needing the
 * full array must use `RuntimeEventAdapter.translate()`.
 */
export function toLegacyAgentEvent(
	event: AgentRuntimeEvent,
): AgentEvent | undefined {
	const adapter = new RuntimeEventAdapter();
	const translated = adapter.translate(event);
	return translated[0];
}

export { textFromMessage };
