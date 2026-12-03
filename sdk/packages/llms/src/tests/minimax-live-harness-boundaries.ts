/**
 * ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Amendment A (W2).
 *
 * THE CORRECTED MEASUREMENT BOUNDARIES OF THE LIVE HARNESS.
 *
 * The predecessor harness measured its stream observations through a
 * `captureFetch` that consumed `response.clone().text()` BEFORE returning
 * the original response. Consuming the clone drains the underlying body
 * source, so by the time the consumer iterated the response every byte was
 * already buffered. The recorded "first reasoning event" and "first valid
 * tool call" offsets were therefore NOT incremental stream latency: they
 * were the offsets at which a FULLY BUFFERED body was drained.
 *
 * Those observations are classified `BUFFERED_STREAM_OBSERVATION` and are
 * NOT presented as genuine incremental stream latency.
 *
 * This module provides the corrected boundaries, as PURE, DETERMINISTIC,
 * OFFLINE-testable units:
 *
 *  B1  `observeResponseStream` — a NON-BLOCKING, PASS-THROUGH stream
 *      observer. It observes the chunks as they ARRIVE and forwards them
 *      unchanged, so the consumer's own read path is not pre-drained.
 *  B2  `createRequestBudget` — an ENFORCED provider-request ceiling.
 *  B3  `mergeRequestTimeout` — ENFORCED per-request timeout.
 *  B4  `aggregateProviderUsage` — COMPLETE reasoning-token accounting,
 *      distinguishing "not reported" from "reported as zero" and
 *      distinguishing a complete total from a partial reported sum.
 *  B5  `validateToolCall` — tool-call validation that records WHY a call
 *      was rejected instead of silently ignoring it.
 *
 * PRODUCTION BOUNDARY
 * -------------------
 * This module is a TEST/QUALIFICATION artifact. It contains no production
 * instrumentation and changes no production source.
 */

/** The classification of a stream-timing observation. */
export type StreamObservationClass =
	/** The observation was taken from a fully buffered body. */
	| "BUFFERED_STREAM_OBSERVATION"
	/** The observation was taken from a body observed as it arrived. */
	| "INCREMENTAL_STREAM_OBSERVATION";

/** The observations collected while a response body streams. */
export interface StreamObservation {
	/** The classification of the observation. */
	classification: StreamObservationClass;
	/** The offset of the first reasoning (thinking) delta, in ms. */
	firstReasoningEventMs: number | null;
	/** The offset of the first tool-use content block, in ms. */
	firstToolCallEventMs: number | null;
	/** The number of reasoning deltas observed. */
	reasoningDeltaCount: number;
	/** The number of reasoning (thinking) content blocks observed. */
	reasoningBlockCount: number;
	/** The number of tool-use content blocks observed. */
	toolUseBlockCount: number;
	/** The total number of bytes observed. */
	bytesObserved: number;
	/** The complete raw body text, accumulated as the chunks arrived. */
	bodyText: string;
}

/** Options for {@link observeResponseStream}. */
export interface ObserveResponseStreamOptions {
	/** The clock, in ms. Defaults to `Date.now`. Injectable for determinism. */
	now?: () => number;
}

/**
 * B1 — observe a response body as it arrives, WITHOUT pre-draining it.
 *
 * The returned response carries a pass-through body: every chunk the
 * producer emits is forwarded UNCHANGED to the consumer, and the
 * observation is taken at the moment the chunk arrives. The consumer
 * therefore sees the same bytes at the same rate the provider sent them,
 * and the recorded offsets are genuine arrival offsets.
 *
 * The observation promise settles when the body ends.
 */
export function observeResponseStream(
	response: Response,
	options: ObserveResponseStreamOptions = {},
): { response: Response; observation: Promise<StreamObservation> } {
	const now = options.now ?? (() => Date.now());
	const startedAt = now();

	const observation: StreamObservation = {
		classification: "INCREMENTAL_STREAM_OBSERVATION",
		firstReasoningEventMs: null,
		firstToolCallEventMs: null,
		reasoningDeltaCount: 0,
		reasoningBlockCount: 0,
		toolUseBlockCount: 0,
		bytesObserved: 0,
		bodyText: "",
	};

	// The SSE framing is line-delimited; a chunk boundary can split a line,
	// so the scanner keeps a residual tail between chunks.
	let residual = "";

	const scan = (text: string): void => {
		for (const line of text.split("\n")) {
			if (!line.startsWith("data:")) {
				continue;
			}
			const payload = line.slice(5).trim();
			if (!payload || payload === "[DONE]") {
				continue;
			}
			let event: Record<string, unknown>;
			try {
				event = JSON.parse(payload) as Record<string, unknown>;
			} catch {
				continue;
			}
			const type = event.type;
			if (type === "content_block_start") {
				const block = event.content_block as
					| Record<string, unknown>
					| undefined;
				if (block?.type === "thinking") {
					observation.reasoningBlockCount += 1;
					if (observation.firstReasoningEventMs === null) {
						observation.firstReasoningEventMs = now() - startedAt;
					}
				}
				if (block?.type === "tool_use") {
					observation.toolUseBlockCount += 1;
					if (observation.firstToolCallEventMs === null) {
						observation.firstToolCallEventMs = now() - startedAt;
					}
				}
				continue;
			}
			if (type === "content_block_delta") {
				const delta = event.delta as Record<string, unknown> | undefined;
				if (delta?.type === "thinking_delta") {
					observation.reasoningDeltaCount += 1;
					if (observation.firstReasoningEventMs === null) {
						observation.firstReasoningEventMs = now() - startedAt;
					}
				}
			}
		}
	};

	const body = response.body;
	if (!body) {
		return {
			response,
			observation: Promise.resolve(observation),
		};
	}

	let settle: (value: StreamObservation) => void = () => {};
	const observed = new Promise<StreamObservation>((resolvePromise) => {
		settle = resolvePromise;
	});

	const reader = body.getReader();

	/**
	 * A PULL-BASED single-pass body.
	 *
	 * The source is read EXACTLY ONCE PER CONSUMER PULL, so the observer
	 * never pre-drains the provider's body: the consumer's read path stays
	 * in step with the provider's send path, and the recorded offsets are
	 * genuine arrival offsets rather than buffer-drain offsets.
	 */
	const observedBody = new ReadableStream<Uint8Array>({
		async pull(controller) {
			const { done, value } = await reader.read();
			if (done) {
				if (residual.length > 0) {
					scan(residual);
					residual = "";
				}
				settle(observation);
				controller.close();
				return;
			}
			if (value) {
				observation.bytesObserved += value.byteLength;
				const text = new TextDecoder().decode(value, { stream: true });
				observation.bodyText += text;
				const combined = residual + text;
				const lastNewline = combined.lastIndexOf("\n");
				scan(lastNewline >= 0 ? combined.slice(0, lastNewline + 1) : "");
				residual =
					lastNewline >= 0 ? combined.slice(lastNewline + 1) : combined;
				// PASS THROUGH: the consumer receives the very same bytes.
				controller.enqueue(value);
			}
		},
		cancel(reason) {
			settle(observation);
			void reader.cancel(reason);
		},
	});

	const observedResponse = new Response(observedBody, {
		status: response.status,
		statusText: response.statusText,
		headers: response.headers,
	});

	return {
		response: observedResponse,
		observation: observed,
	};
}

/**
 * B2 — an ENFORCED provider-request ceiling.
 *
 * The predecessor harness had NO enforced ceiling: the 96-request budget
 * was a documented intention, not a mechanism, so a run could exceed it.
 * This budget refuses the request that would cross the ceiling.
 */
export interface RequestBudget {
	/** The number of requests already admitted. */
	readonly used: number;
	/** The ceiling. */
	readonly limit: number;
	/**
	 * Admit ONE request. Throws when admitting it would exceed the
	 * ceiling.
	 */
	admit(): number;
}

/** Create an enforced provider-request ceiling. */
export function createRequestBudget(limit: number): RequestBudget {
	let used = 0;
	return {
		get used() {
			return used;
		},
		limit,
		admit(): number {
			if (used + 1 > limit) {
				throw new Error(
					`provider-request ceiling exceeded: ${used} used, limit ${limit}`,
				);
			}
			used += 1;
			return used;
		},
	};
}

/**
 * B3 — an ENFORCED per-request timeout.
 *
 * The predecessor harness declared `REQUEST_TIMEOUT_MS` but never applied
 * it to a request: the constant was only used as the vitest test timeout,
 * so a hung provider request was not bounded by the harness itself.
 *
 * The returned signal aborts after `timeoutMs`, and is composed with any
 * caller-supplied signal.
 */
export function mergeRequestTimeout(
	timeoutMs: number,
	callerSignal?: AbortSignal | null,
): AbortSignal {
	const controller = new AbortController();
	const timer = setTimeout(() => {
		controller.abort(
			new Error(`provider request exceeded the ${timeoutMs} ms ceiling`),
		);
	}, timeoutMs);
	// Do not hold the event loop open for the timer.
	(timer as unknown as { unref?: () => void }).unref?.();
	const abortFromCaller = () => {
		controller.abort(callerSignal?.reason);
	};
	if (callerSignal) {
		if (callerSignal.aborted) {
			abortFromCaller();
		} else {
			callerSignal.addEventListener("abort", abortFromCaller, { once: true });
		}
	}
	return controller.signal;
}

/** One response's provider-reported usage. */
export interface ProviderUsageObservation {
	/** The provider-reported reasoning tokens, or null when NOT reported. */
	thinkingTokens: number | null;
	/** The provider-reported output tokens, or null when NOT reported. */
	outputTokens: number | null;
	/** The provider-reported input tokens, or null when NOT reported. */
	inputTokens: number | null;
}

/** The aggregated provider usage over a set of responses. */
export interface ProviderUsageAggregate {
	/** The number of responses observed. */
	responses: number;
	/** The number of responses that reported usage. */
	responsesWithReportedUsage: number;
	/**
	 * The SUM of the reported reasoning tokens, or null when NO response
	 * reported usage. A response that reported ZERO is distinguishable
	 * from a response that did not report at all.
	 */
	thinkingTokens: number | null;
	/** The SUM of the reported output tokens, or null when none reported. */
	outputTokens: number | null;
	/** The SUM of the reported input tokens, or null when none reported. */
	inputTokens: number | null;
	/**
	 * `complete` when EVERY response reported usage, `partial` when SOME
	 * reported usage, `missing` when NONE did.
	 */
	completeness: "complete" | "partial" | "missing";
}

/**
 * B4 — COMPLETE reasoning-token accounting.
 *
 * The predecessor harness took the LAST raw response of a turn and used
 * only that response's accounting, so a turn's reported reasoning tokens
 * were dropped whenever the final response carried no usage block.
 *
 * This aggregation sums the reported observations across every response of
 * the turn and classifies the completeness.
 */
export function aggregateProviderUsage(
	observations: readonly ProviderUsageObservation[],
): ProviderUsageAggregate {
	let withUsage = 0;
	let thinking = 0;
	let output = 0;
	let input = 0;
	let anyOutput = false;
	let anyInput = false;

	for (const observation of observations) {
		const reported =
			typeof observation.thinkingTokens === "number" ||
			typeof observation.outputTokens === "number" ||
			typeof observation.inputTokens === "number";
		if (!reported) {
			continue;
		}
		withUsage += 1;
		if (typeof observation.thinkingTokens === "number") {
			thinking += observation.thinkingTokens;
		}
		if (typeof observation.outputTokens === "number") {
			output += observation.outputTokens;
			anyOutput = true;
		}
		if (typeof observation.inputTokens === "number") {
			input += observation.inputTokens;
			anyInput = true;
		}
	}

	return {
		responses: observations.length,
		responsesWithReportedUsage: withUsage,
		thinkingTokens: withUsage === 0 ? null : thinking,
		outputTokens: anyOutput ? output : null,
		inputTokens: anyInput ? input : null,
		completeness:
			withUsage === 0
				? "missing"
				: withUsage === observations.length
					? "complete"
					: "partial",
	};
}

/**
 * B5 — tool-call validation that RECORDS WHY a call was rejected.
 *
 * The predecessor harness silently ignored a tool call whose arguments
 * did not validate, so an invalid call was indistinguishable from an
 * absent one.
 */
export interface ToolCallValidation {
	/** Whether the call is valid. */
	valid: boolean;
	/** The reasons the call was rejected (empty when valid). */
	reasons: string[];
}

/** A minimal JSON-Schema check for a tool call. */
export function validateToolCall(
	schema: Record<string, unknown>,
	input: Record<string, unknown>,
): ToolCallValidation {
	const reasons: string[] = [];
	const required = (schema.required as string[] | undefined) ?? [];
	for (const key of required) {
		if (!(key in input)) {
			reasons.push(`missing required property '${key}'`);
		}
	}
	const properties =
		(schema.properties as Record<string, { type?: string }> | undefined) ?? {};
	for (const [key, definition] of Object.entries(properties)) {
		if (!(key in input)) {
			continue;
		}
		if (definition.type === "string" && typeof input[key] !== "string") {
			reasons.push(`property '${key}' must be a string`);
		}
		if (definition.type === "number" && typeof input[key] !== "number") {
			reasons.push(`property '${key}' must be a number`);
		}
		if (definition.type === "boolean" && typeof input[key] !== "boolean") {
			reasons.push(`property '${key}' must be a boolean`);
		}
	}
	return { valid: reasons.length === 0, reasons };
}
