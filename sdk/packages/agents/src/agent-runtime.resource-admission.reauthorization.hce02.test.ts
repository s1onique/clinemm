/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W1).
 *
 * CUMULATIVE REAUTHORIZATION.
 *
 * The defect (preserved as evidence below): an operator who consumed one of an
 * authorized allowance and then "re-authorized" by minting a FRESH envelope for
 * the SAME task received three ADDITIONAL dispatches — a cumulative 4 against
 * an authorized cumulative ceiling of 3.
 *
 * The contract: authorization is CUMULATIVE for the task. Extending a limit or
 * clearing a standing quota blocker must preserve logical requests already
 * consumed, physical attempts already consumed, the elapsed-time origin,
 * unrelated resource limits and unrelated standing blockers. A fresh allowance
 * for the same task is never minted, and the authorization can only come from
 * the operator-owned boundary (the runtime only ever sees
 * `AgentResourceBudget`, which exposes no authorization surface).
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentResourceBudget,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	constructor(private readonly turns: Array<() => AgentModelEvent[]>) {}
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
		return (async function* () {
			yield* turn();
		})();
	}
}

const toolCall = (i: number) => (): AgentModelEvent[] => [
	{
		type: "tool-call-delta",
		toolCallId: `c${i}`,
		toolName: "echo",
		inputText: JSON.stringify({ text: `s${i}` }),
	},
	{ type: "finish", reason: "tool-calls" },
];

function loopingModel(n: number): ScriptedModel {
	return new ScriptedModel(Array.from({ length: n }, (_, i) => toolCall(i)));
}

function runtimeWith(model: AgentModel, budget: ResourceAdmissionEnvelope) {
	return new AgentRuntime({
		model,
		tools: [
			{
				name: "echo",
				description: "Echo",
				inputSchema: { type: "object" },
				async execute(input: { text: string }) {
					return { echoed: input.text };
				},
			},
		],
		resourceBudget: budget,
	} as never);
}

describe("W1 — cumulative reauthorization", () => {
	it("DEFECT EVIDENCE: minting a fresh envelope for the same task over-authorizes (3 additional after 1 consumed)", async () => {
		// Preserved defect shape: consume 1 of 1, then "re-authorize" with a NEW
		// envelope of 3 for the SAME task. The task then dispatches 3 ADDITIONAL
		// requests — cumulative 4 against an authorized cumulative ceiling of 3.
		const first = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const m1 = loopingModel(10);
		await runtimeWith(m1, first).run("go");
		expect(m1.requests).toHaveLength(1);
		expect(first.snapshot().logicalRequests).toBe(1);

		const fresh = new ResourceAdmissionEnvelope({ maxLogicalRequests: 3 });
		const m2 = loopingModel(10);
		await runtimeWith(m2, fresh).run("go");
		expect(m2.requests).toHaveLength(3);
		// THE DEFECT: 1 consumed + 3 additional = 4 > the cumulative ceiling 3.
		expect(m1.requests.length + m2.requests.length).toBe(4);
	});

	it("GREEN: operator extension on the SAME envelope is cumulative (2 additional, 3 total)", async () => {
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const m1 = loopingModel(10);
		await runtimeWith(m1, envelope).run("go");
		expect(m1.requests).toHaveLength(1);

		// Operator-owned boundary: extend the SAME task's ceiling to 3.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 3 });
		expect(envelope.snapshot().logicalRequests).toBe(1);

		const m2 = loopingModel(10);
		await runtimeWith(m2, envelope).run("continue");
		// Only the REMAINING 2 of the cumulative 3 are dispatched.
		expect(m2.requests).toHaveLength(2);
		expect(envelope.snapshot().logicalRequests).toBe(3);
		expect(m1.requests.length + m2.requests.length).toBe(3);
	});

	it("extension preserves consumed physical attempts, elapsed origin, unrelated limits and blockers", async () => {
		let now = 0;
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: 1,
			maxPhysicalAttempts: 1,
			maxElapsedMs: 1_000,
			clock: () => now,
		});
		expect(envelope.admitLogicalRequest().ok).toBe(true);
		expect(envelope.admitPhysicalAttempt().ok).toBe(true);

		// Extend ONLY the logical dimension.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 5 });

		// Unrelated physical limit is preserved (still exhausted at 1).
		expect(envelope.admitPhysicalAttempt()).toEqual({
			ok: false,
			reason: "PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED",
		});
		// Consumed logical count is preserved, and there is room now.
		expect(envelope.snapshot().logicalRequests).toBe(1);
		expect(envelope.admitLogicalRequest().ok).toBe(true);
		expect(envelope.snapshot().logicalRequests).toBe(2);

		// Elapsed accounting is preserved: the deadline still runs from the
		// ORIGINAL envelope creation, so it fires at the original 1000 ms.
		now = 1_000;
		expect(envelope.admitLogicalRequest()).toEqual({
			ok: false,
			reason: "TASK_DEADLINE_EXHAUSTED",
		});
	});

	it("extension preserves an unrelated standing provider-quota blocker until it is explicitly cleared", () => {
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		expect(envelope.admitLogicalRequest().ok).toBe(true);
		envelope.markProviderQuotaExhausted("insufficient_quota");

		envelope.authorizeOperatorLimits({ maxLogicalRequests: 9 });
		// The blocker survives a limit extension.
		expect(envelope.admitLogicalRequest()).toEqual({
			ok: false,
			reason: "PROVIDER_QUOTA_EXHAUSTED",
		});
		// Only an explicit operator clearance lifts it, and consumed counts stay.
		envelope.clearProviderQuotaBlocker();
		expect(envelope.admitLogicalRequest().ok).toBe(true);
		expect(envelope.snapshot().logicalRequests).toBe(2);
	});

	it("the model-facing surface exposes no authorization path", async () => {
		// The runtime only receives `AgentResourceBudget`. Authorization is an
		// operator-owned boundary and is NOT part of that runtime-visible
		// surface, so no runtime/model path can call it.
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		// Compile-time witness: the runtime-facing budget surface is EXACTLY
		// admission + observation. Authorization keys are not part of it.
		const acceptBudgetKey = (_key: keyof AgentResourceBudget): void => {};
		acceptBudgetKey("admitLogicalRequest");
		acceptBudgetKey("admitPhysicalAttempt");
		acceptBudgetKey("markProviderQuotaExhausted");
		acceptBudgetKey("exhausted");
		acceptBudgetKey("snapshot");
		// @ts-expect-error authorization is an operator-owned boundary, not a
		// runtime-facing operation.
		acceptBudgetKey("authorizeOperatorLimits");
		// @ts-expect-error quota clearance is operator-owned, not runtime-facing.
		acceptBudgetKey("clearProviderQuotaBlocker");
		// @ts-expect-error restart re-authorization is operator-owned.
		acceptBudgetKey("authorizeAfterRestartAccountingLoss");

		// After exhaustion the runtime dispatches nothing, unchanged conditions
		// notwithstanding: only the host-side operator call can resume inference.
		// Exhaust the one authorized operation through the runtime itself.
		const firstModel = loopingModel(10);
		await runtimeWith(firstModel, envelope).run("go");
		expect(firstModel.requests).toHaveLength(1);
		expect(envelope.snapshot().logicalRequests).toBe(1);
		// A further construction that receives ONLY the runtime-facing budget
		// cannot replenish or extend it.
		const model = loopingModel(10);
		await runtimeWith(model, envelope).run("continue");
		expect(model.requests).toHaveLength(0);
		expect(envelope.snapshot().logicalRequests).toBe(1);
	});
});
