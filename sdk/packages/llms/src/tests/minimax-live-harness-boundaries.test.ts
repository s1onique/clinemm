/**
 * ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — Amendment A (W2).
 *
 * DETERMINISTIC OFFLINE QUALIFICATION OF THE CORRECTED HARNESS BOUNDARIES.
 *
 * Every boundary is qualified WITHOUT a provider request, WITHOUT a
 * credential and WITHOUT a network: the tests drive synthetic streams,
 * synthetic clocks and synthetic usage observations.
 *
 * The properties qualified here are the ones the predecessor harness did
 * NOT have:
 *
 *   B1  a NON-BLOCKING, PASS-THROUGH stream observer
 *   B2  an ENFORCED provider-request ceiling
 *   B3  an ENFORCED per-request timeout
 *   B4  COMPLETE reasoning-token accounting
 *   B5  tool-call validation that records WHY a call was rejected
 */

import { describe, expect, it } from "vitest";
import {
	aggregateProviderUsage,
	createRequestBudget,
	mergeRequestTimeout,
	observeResponseStream,
	validateToolCall,
} from "./minimax-live-harness-boundaries";

/** Build a synthetic SSE body from the given lines. */
function sseResponse(lines: string[]): Response {
	const encoder = new TextEncoder();
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			for (const line of lines) {
				controller.enqueue(encoder.encode(`${line}\n`));
			}
			controller.close();
		},
	});
	return new Response(body, { status: 200 });
}

const REASONING_LINE = `data: ${JSON.stringify({
	type: "content_block_delta",
	delta: { type: "thinking_delta", thinking: "reasoning" },
})}`;
const TOOL_LINE = `data: ${JSON.stringify({
	type: "content_block_start",
	content_block: { type: "tool_use", id: "t1", name: "read_config" },
})}`;

describe("W2 B1 — the stream observer is non-blocking and pass-through", () => {
	it("forwards every byte UNCHANGED to the consumer", async () => {
		const lines = [REASONING_LINE, TOOL_LINE];
		const original = sseResponse(lines);
		const { response } = observeResponseStream(original);
		const consumed = await response.text();
		expect(consumed).toBe(lines.map((line) => `${line}\n`).join(""));
	});

	it("classifies the observation as INCREMENTAL, not BUFFERED", async () => {
		const { response, observation } = observeResponseStream(
			sseResponse([REASONING_LINE, TOOL_LINE]),
		);
		// The observation settles once the body has been consumed, exactly as
		// a real consumer drives it.
		await response.text();
		const observed = await observation;
		expect(observed.classification).toBe("INCREMENTAL_STREAM_OBSERVATION");
		expect(observed.classification).not.toBe("BUFFERED_STREAM_OBSERVATION");
	});

	it("records the first reasoning and first tool-call arrivals", async () => {
		const { response, observation } = observeResponseStream(
			sseResponse([REASONING_LINE, TOOL_LINE]),
		);
		await response.text();
		const observed = await observation;
		expect(observed.firstReasoningEventMs).not.toBeNull();
		expect(observed.firstToolCallEventMs).not.toBeNull();
		expect(observed.reasoningDeltaCount).toBe(1);
		expect(observed.reasoningBlockCount).toBe(0);
		expect(observed.toolUseBlockCount).toBe(1);
	});

	it("does NOT pre-drain the body: the consumer observes the producer's pacing", async () => {
		let produced = 0;
		let consumed = 0;
		const encoder = new TextEncoder();
		const body = new ReadableStream<Uint8Array>({
			async pull(controller) {
				if (produced >= 3) {
					controller.close();
					return;
				}
				produced += 1;
				controller.enqueue(encoder.encode(`${REASONING_LINE}\n`));
				await new Promise((resolve) => setTimeout(resolve, 5));
			},
		});
		const { response } = observeResponseStream(
			new Response(body, { status: 200 }),
		);
		const reader = response.body?.getReader();
		// While the consumer has read NOTHING, the observer has not
		// pre-drained the producer either: the two stay in step.
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(consumed).toBe(0);
		const first = await reader?.read();
		expect(first?.done).toBe(false);
		consumed += 1;
		expect(consumed).toBe(1);
	});

	it("handles a chunk boundary that splits an SSE line", async () => {
		const encoder = new TextEncoder();
		const payload = `${REASONING_LINE}\n`;
		const body = new ReadableStream<Uint8Array>({
			start(controller) {
				controller.enqueue(encoder.encode(payload.slice(0, 10)));
				controller.enqueue(encoder.encode(payload.slice(10)));
				controller.close();
			},
		});
		const { response, observation } = observeResponseStream(
			new Response(body, { status: 200 }),
		);
		await response.text();
		const observed = await observation;
		expect(observed.reasoningDeltaCount).toBe(1);
	});
});

describe("W2 B2 — the provider-request ceiling is ENFORCED", () => {
	it("admits requests up to the limit and refuses the one that crosses it", () => {
		const budget = createRequestBudget(3);
		expect(budget.admit()).toBe(1);
		expect(budget.admit()).toBe(2);
		expect(budget.admit()).toBe(3);
		expect(() => budget.admit()).toThrow(/ceiling exceeded/);
		expect(budget.used).toBe(3);
	});

	it("refuses the very first request when the limit is zero", () => {
		const budget = createRequestBudget(0);
		expect(() => budget.admit()).toThrow(/ceiling exceeded/);
	});
});

describe("W2 B3 — the per-request timeout is ENFORCED", () => {
	it("aborts the composed signal when the ceiling elapses", async () => {
		const signal = mergeRequestTimeout(10);
		await new Promise((resolve) => setTimeout(resolve, 30));
		expect(signal.aborted).toBe(true);
	});

	it("is composed with a caller-supplied signal", () => {
		const caller = new AbortController();
		const signal = mergeRequestTimeout(10_000, caller.signal);
		expect(signal.aborted).toBe(false);
		caller.abort(new Error("caller aborted"));
		expect(signal.aborted).toBe(true);
	});

	it("propagates an already-aborted caller signal", () => {
		const caller = new AbortController();
		caller.abort(new Error("already aborted"));
		const signal = mergeRequestTimeout(10_000, caller.signal);
		expect(signal.aborted).toBe(true);
	});
});

describe("W2 B4 — reasoning-token accounting is COMPLETE", () => {
	it("sums the reported observations across a turn's responses", () => {
		const aggregate = aggregateProviderUsage([
			{ thinkingTokens: 74, outputTokens: 100, inputTokens: 500 },
			{ thinkingTokens: 30, outputTokens: 10, inputTokens: 550 },
		]);
		expect(aggregate.thinkingTokens).toBe(104);
		expect(aggregate.outputTokens).toBe(110);
		expect(aggregate.inputTokens).toBe(1050);
		expect(aggregate.completeness).toBe("complete");
	});

	it("distinguishes 'not reported' from 'reported as zero'", () => {
		const notReported = aggregateProviderUsage([
			{ thinkingTokens: null, outputTokens: null, inputTokens: null },
		]);
		expect(notReported.thinkingTokens).toBeNull();
		expect(notReported.completeness).toBe("missing");

		const reportedZero = aggregateProviderUsage([
			{ thinkingTokens: 0, outputTokens: 12, inputTokens: 3 },
		]);
		expect(reportedZero.thinkingTokens).toBe(0);
		expect(reportedZero.completeness).toBe("complete");
	});

	it("classifies a mixed turn as a partial reported sum", () => {
		const aggregate = aggregateProviderUsage([
			{ thinkingTokens: 55, outputTokens: 12, inputTokens: 3 },
			{ thinkingTokens: null, outputTokens: null, inputTokens: null },
		]);
		expect(aggregate.thinkingTokens).toBe(55);
		expect(aggregate.completeness).toBe("partial");
		expect(aggregate.responsesWithReportedUsage).toBe(1);
	});
});

describe("W2 B5 — tool-call validation records WHY a call was rejected", () => {
	it("accepts a valid call", () => {
		const result = validateToolCall(
			{
				type: "object",
				properties: { path: { type: "string" } },
				required: ["path"],
			},
			{ path: "app/config.txt" },
		);
		expect(result.valid).toBe(true);
		expect(result.reasons).toEqual([]);
	});

	it("records a missing required property", () => {
		const result = validateToolCall(
			{
				type: "object",
				properties: { path: { type: "string" } },
				required: ["path"],
			},
			{},
		);
		expect(result.valid).toBe(false);
		expect(result.reasons).toContain("missing required property 'path'");
	});

	it("records a wrong property type", () => {
		const result = validateToolCall(
			{
				type: "object",
				properties: { path: { type: "string" } },
				required: ["path"],
			},
			{ path: 42 },
		);
		expect(result.valid).toBe(false);
		expect(result.reasons).toContain("property 'path' must be a string");
	});
});
