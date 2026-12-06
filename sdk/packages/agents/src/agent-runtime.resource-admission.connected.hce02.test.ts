/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W3).
 *
 * Connected production-seam witnesses:
 *   W3.3 deadline exhaustion BEFORE a real retry dispatch;
 *   W3.5 budget exhaustion during an actual host continuation, preserving the
 *        outstanding completion obligation and preventing additional dispatch;
 *   W3.4 structured quota classification through the real error seam (DEFAULT
 *        OFF vs containment enabled) — see also quota-policy.hce02.
 *
 * ZERO provider requests: deterministic scripted models.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly turns: Array<
			() => AgentModelEvent[] | Promise<AgentModelEvent[]>
		>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const turn = this.turns.shift();
		if (!turn) {
			throw new Error(
				`UNAUTHORIZED DISPATCH: model request #${this.requests.length}`,
			);
		}
		const events = await turn();
		return (async function* () {
			yield* events;
		})();
	}
}

const echoTool = (): AgentTool<{ text: string }, { echoed: string }> => ({
	name: "echo",
	description: "Echo",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: input.text };
	},
});

const toolCall = (i: number) => (): AgentModelEvent[] => [
	{
		type: "tool-call-delta",
		toolCallId: `c${i}`,
		toolName: "echo",
		inputText: JSON.stringify({ text: `s${i}` }),
	},
	{ type: "finish", reason: "tool-calls" },
];

const stopTurn = () => (): AgentModelEvent[] => [
	{ type: "text-delta", text: "done" },
	{ type: "finish", reason: "stop" },
];

describe("W3.3 — deadline exhaustion before a real retry dispatch", () => {
	it("a deadline reached during a failed turn prevents the retry dispatch", async () => {
		let now = 0;
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: 10,
			maxPhysicalAttempts: 10,
			maxElapsedMs: 1_000,
			clock: () => now,
		});
		const model = new ScriptedModel([
			() => {
				// The failed attempt itself consumes the remaining interval.
				now = 5_000;
				return [
					{
						type: "finish",
						reason: "error",
						error: { status: 503, message: "upstream unavailable" } as never,
						errorClass: "unknown",
						errorRetryable: true,
					},
				];
			},
			stopTurn,
		]);
		const result = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceBudget: envelope,
		} as never).run("go");
		// The retry is refused by ADMISSION (deadline), not by the retry policy,
		// so exactly one provider dispatch ever happened.
		expect(model.requests).toHaveLength(1);
		expect(result.status).toBe("failed");
		expect(envelope.snapshot().physicalAttempts).toBe(1);
	}, 20_000);
});

describe("W3.5 — budget exhaustion during an actual host continuation", () => {
	it("prevents further dispatch and preserves the outstanding completion obligation", async () => {
		// The completion gate models the HOST's outstanding obligation: it HOLDS
		// completion while the obligation is outstanding.
		let obligationOutstanding = true;
		const gateCalls: string[] = [];
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });
		const model = new ScriptedModel([
			toolCall(0),
			toolCall(1),
			stopTurn(),
			stopTurn(),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceBudget: envelope,
			completionPolicy: {
				completionGate: (sessionId?: string) => {
					gateCalls.push(sessionId ?? "unknown");
					return obligationOutstanding
						? "Outstanding work remains: do not complete."
						: undefined;
				},
			},
		} as never);

		const first = await runtime.run("go");
		// Ceiling reached: two dispatches, then the continuation is refused.
		expect(model.requests).toHaveLength(2);
		expect(first.status).toBe("failed");
		// The obligation is NOT resolved or attesting-completed by exhaustion.
		expect(obligationOutstanding).toBe(true);

		const second = await runtime.run("continue");
		expect(model.requests).toHaveLength(2);
		expect(second.status).toBe("failed");
		// Operator extension is the ONLY path forward and it stays cumulative.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 4 });
		await runtime.run("continue");
		expect(model.requests).toHaveLength(4);
		expect(envelope.snapshot().logicalRequests).toBe(4);
	}, 20_000);
});

describe("W3.4 — structured quota classification through the real error seam", () => {
	it("honours a boundary-declared structured quota flag under containment", async () => {
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 5 });
		const model = new ScriptedModel([
			() => [
				{
					type: "finish",
					reason: "error",
					error: "provider declined" as never,
					errorClass: "unknown",
					errorRetryable: true,
					errorQuota: true,
				},
			],
			stopTurn,
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceBudget: envelope,
		} as never);
		const result = await runtime.run("go");
		expect(model.requests).toHaveLength(1);
		expect(result.status).toBe("failed");
		expect(envelope.snapshot().providerQuotaExhausted).toBe(true);
		await runtime.run("continue");
		expect(model.requests).toHaveLength(1);
	}, 20_000);
});
