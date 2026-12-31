/**
 * ACT-CLINEMM-CTX-01-C1 (C1-BRIDGE / R08) — THE REQUEST-BOUND ATTRIBUTION
 * CARRIER on the production SDK event seam.
 *
 * THE DEFECT (R08): `AgentUsageEvent` was FLAT. `RuntimeEventAdapter.
 * translateUsage` transported aggregate/delta usage only, so the incumbent
 * CMP09 PHYSICAL-REQUEST OCCUPANCY AUTHORITY (the SERVED attempt's own prompt
 * size), the request-bound model identity and the real source occurrence
 * identity were LOST at the SDK-to-host boundary. The host could only see the
 * AGGREGATE EXPENDITURE of the turn — 170 for a turn whose served request
 * occupied 90 — and a consumer that wanted occupancy would have had to guess
 * from the aggregate, which CMP09 forbids.
 *
 * THE CONTRACT: the attribution travels VERBATIM beside the delta and
 * cumulative counters. The counters remain the AGGREGATE EXPENDITURE and are
 * never substituted for occupancy; an ABSENT authority stays absent and an
 * explicit "unknown" stays an explicit DENIAL.
 */
import type {
	AgentRuntimeStateSnapshot,
	AgentUsage,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { RuntimeEventAdapter } from "./runtime-event-adapter";

function makeSnapshot(
	overrides: Partial<AgentRuntimeStateSnapshot> = {},
): AgentRuntimeStateSnapshot {
	return {
		agentId: "agent_test",
		runId: "run_test",
		status: "running",
		iteration: 1,
		messages: [],
		pendingToolCalls: [],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
		...overrides,
	} as AgentRuntimeStateSnapshot;
}

type LegacyUsageEvent = {
	type: "usage";
	inputTokens: number;
	totalInputTokens: number;
	requestOccupancy?: {
		readonly state: "single" | "known" | "unknown";
		readonly value?: number;
		readonly attemptCount?: number;
	};
	modelId?: string;
	effectiveCapacity?: number;
	occurrenceId?: string;
};

function translateUsage(usage: AgentUsage): LegacyUsageEvent {
	const adapter = new RuntimeEventAdapter();
	const events = adapter.translate({
		type: "usage-updated",
		snapshot: makeSnapshot(),
		usage,
	} as never);
	expect(events).toHaveLength(1);
	const event = events[0] as unknown as LegacyUsageEvent;
	expect(event.type).toBe("usage");
	return event;
}

describe("ACT-CLINEMM-CTX-01-C1 (R08) — request-bound usage attribution carrier", () => {
	it("R08: a retried turn's SERVED occupancy (90) survives the adapter, not the aggregate (170)", () => {
		// The real production shape of a retried turn: TWO physical attempts,
		// the first discarded as empty. The provider billed both (aggregate
		// expenditure 170), and the SERVED attempt's own prompt occupied 90.
		const event = translateUsage({
			inputTokens: 170,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "known", value: 90, attemptCount: 2 },
			modelId: "MiniMax-M3.1-Flash",
			occurrenceId: "req-occ-1",
		});

		// THE EXPENDITURE is conserved exactly as before.
		expect(event.totalInputTokens).toBe(170);
		expect(event.inputTokens).toBe(170);

		// THE OCCUPANCY is the SERVED attempt's own count, verbatim.
		expect(event.requestOccupancy).toEqual({
			state: "known",
			value: 90,
			attemptCount: 2,
		});
		// It is NOT the aggregate and NOT the aggregate divided by attempts.
		expect(event.requestOccupancy?.value).not.toBe(170);
		expect(event.requestOccupancy?.value).not.toBe(85);

		// The request-bound identity travels with it.
		expect(event.modelId).toBe("MiniMax-M3.1-Flash");
		expect(event.occurrenceId).toBe("req-occ-1");
	});

	it("R08: an ABSENT authority stays absent (never synthesized from the aggregate)", () => {
		const event = translateUsage({
			inputTokens: 170,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		});

		expect(event.totalInputTokens).toBe(170);
		expect(event.requestOccupancy).toBeUndefined();
		expect("requestOccupancy" in event).toBe(false);
		expect(event.effectiveCapacity).toBeUndefined();
		expect(event.modelId).toBeUndefined();
		expect(event.occurrenceId).toBeUndefined();
	});

	it("R08: an EXPLICIT 'unknown' stays an explicit denial through the adapter", () => {
		const event = translateUsage({
			inputTokens: 510,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "unknown", attemptCount: 3 },
		});

		expect(event.requestOccupancy).toEqual({ state: "unknown", attemptCount: 3 });
		// A denial grants NO occupancy value.
		expect(event.requestOccupancy?.value).toBeUndefined();
	});

	it("R08: the single-attempt legacy shape and the effective capacity travel verbatim", () => {
		const event = translateUsage({
			inputTokens: 90,
			outputTokens: 8,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
			requestOccupancy: { state: "single", value: 90, attemptCount: 1 },
			modelId: "MiniMax-M3.1-Flash",
			effectiveCapacity: 128_000,
			occurrenceId: "req-occ-2",
		});

		expect(event.requestOccupancy).toEqual({
			state: "single",
			value: 90,
			attemptCount: 1,
		});
		expect(event.effectiveCapacity).toBe(128_000);
	});
});

describe("ACT-CLINEMM-CTX-01-C1 (R08) — the runtime carries the attribution at its own boundary", () => {
	it("R08: AgentRuntime.updateUsage carries requestOccupancy verbatim and stamps modelId + occurrenceId", async () => {
		// Imported lazily so the adapter suite stays cheap; this is the REAL
		// runtime.
		const { AgentRuntime } = await import("@cline/agents");
		const runtime = new AgentRuntime({
			model: {
				stream: async function* () {
					yield {
						type: "usage",
						usage: {
							inputTokens: 170,
							outputTokens: 8,
							cacheReadTokens: 0,
							cacheWriteTokens: 0,
							requestOccupancy: {
								state: "known",
								value: 90,
								attemptCount: 2,
							},
						},
					} as never;
					yield { type: "text-delta", text: "ok" } as never;
					yield { type: "finish", reason: "stop" } as never;
				},
			},
			messageModelInfo: { id: "MiniMax-M3.1-Flash", provider: "minimax" },
		} as never);

		await runtime.run("A".repeat(10));
		const usage = runtime.snapshot().usage as unknown as Record<string, unknown>;

		// The aggregate expenditure is conserved as the cumulative counter.
		expect(usage.inputTokens).toBe(170);
		// The request-bound occupancy is carried VERBATIM (not 170, not 85).
		expect(usage.requestOccupancy).toEqual({
			state: "known",
			value: 90,
			attemptCount: 2,
		});
		// The request-bound identity is stamped by the runtime itself.
		expect(usage.modelId).toBe("MiniMax-M3.1-Flash");
		expect(typeof usage.occurrenceId).toBe("string");
		// Effective capacity is NOT established at this boundary: never assumed.
		expect(usage.effectiveCapacity).toBeUndefined();
	});
});
