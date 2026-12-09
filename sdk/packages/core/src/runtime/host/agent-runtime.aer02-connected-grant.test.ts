/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RESOURCE-02 (AER-02) — CORRECTION-03.
 *
 * THE CONNECTED RUNTIME WITNESS.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   AgentRuntime (REAL)          <-- the actual execution loop
 *     enforceLogicalAdmission()  <-- the seam the runtime calls BEFORE
 *                                     every provider dispatch
 *   ResourceAdmissionEnvelope (REAL)
 *   AdditiveGrantAuthority (REAL) <-- the delegated-grant decision
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. ZERO paid
 *   inference. The transport RECORDS every invocation, so an actual
 *   provider invocation after the grant is directly observable.
 *
 * THE GAP THIS FILE CLOSES
 * -----------------------
 * The CORRECTION-02 production binding substituted the AGENT and manually
 * called the admission seam: it observed `admitLogicalRequest()` returning
 * `ok`, but it never dispatched through `AgentRuntime`, so it never showed
 * that a grant actually enables a provider dispatch.
 *
 * This file drives ONE REAL AgentRuntime journey end to end:
 *
 *   1. the runtime exhausts its logical allocation through the REAL seam;
 *   2. the next turn's admission consults the REAL grant evaluator, which
 *      grants from the REAL committed evidence;
 *   3. the runtime then performs an ACTUAL transport invocation, which the
 *      scripted transport records.
 *
 * The assertion is on the TRANSPORT's recorded invocations, not on the
 * seam's return value: the grant is only real if a provider dispatch
 * actually happened afterwards.
 */

import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents";
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AdditiveGrantAuthority } from "./task-resource-additive-grant-authority";

// ---------------------------------------------------------------------------
// THE SMALL TEST LIMITS.
// ---------------------------------------------------------------------------

const TEST_INITIAL = 2;
const TEST_TRANCHE = 2;
const TEST_ABSOLUTE = 16;

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

/**
 * A deterministic provider transport.
 *
 * It RECORDS every invocation, so the witness can assert that an ACTUAL
 * transport invocation occurred after the grant. It throws on an invocation
 * beyond the scripted steps, so an over-dispatch cannot pass unnoticed.
 */
class RecordingModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	/**
	 * The ALLOCATION in force at each transport invocation, in order.
	 *
	 * It is what makes "an actual transport invocation occurred AFTER the
	 * grant" directly observable: an invocation recorded with an allocation
	 * ABOVE the original one can only have happened after the grant moved
	 * the allocation.
	 */
	public readonly allocationAtDispatch: number[] = [];
	constructor(
		private readonly steps: Array<
			() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
		private readonly readAllocation?: () => number | undefined,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const allocation = this.readAllocation?.();
		if (allocation !== undefined) {
			this.allocationAtDispatch.push(allocation);
		}
		const step = this.steps.shift();
		if (!step) {
			throw new Error(
				`UNAUTHORIZED DISPATCH: model request #${this.requests.length}`,
			);
		}
		return toAsyncIterable(step());
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) yield event;
}

const echoTool = (): AgentTool<{ text: string }, { echoed: string }> => ({
	name: "echo",
	description: "Echo",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: input.text };
	},
});

/** A turn that calls the tool and then finishes. */
const toolCallTurn =
	(i: number): (() => AgentModelEvent[]) =>
	() => [
		{
			type: "tool-call-delta",
			toolCallId: `c${i}`,
			toolName: "echo",
			inputText: JSON.stringify({ text: `s${i}` }),
		},
		{ type: "finish", reason: "tool-calls" },
	];

// ---------------------------------------------------------------------------
// THE COMMITTED EVIDENCE (the host-owned boundary).
// ---------------------------------------------------------------------------

/**
 * The COMMITTED item the grant is decided against.
 *
 * It is the SAME committed projection the production host reader consumes:
 * a committed owner, a committed INDEPENDENTLY VERIFIED receipt (so the
 * grant is justified), the committed declaration, and the COMMITTED LEDGER
 * REVISION that is the decision-time watermark.
 */
function committedItem() {
	return {
		itemId: "item-root",
		state: "in_progress",
		blockers: [],
		receipts: [
			{
				receiptId: "receipt-1",
				conditionId: "condition-a",
				verdict: "verified",
				revision: 3,
			},
		],
		verificationCondition: "condition-a",
		allocationHistoryComplete: true,
		observationCovered: true,
		declaredProgress: true,
		committedRevision: 7,
		renewalCount: 1,
		expiryCount: 1,
		recoveryAllowanceExhausted: false,
	};
}

describe("AER-02 CORRECTION-03 — the CONNECTED runtime witness", () => {
	it("a granted task performs an ACTUAL transport invocation after the grant", async () => {
		// The REAL delegated-grant authority.
		const grantAuthority = new AdditiveGrantAuthority();
		// The REAL envelope, handed to the runtime so the runtime's
		// admission seam and the grant share ONE envelope.
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: TEST_INITIAL,
		});
		// The operator's delegated authority, installed exactly as the
		// production task owner installs it: on the AUTHORITY (which owns
		// the per-task delegation) and on the ENVELOPE (which owns the
		// absolute ceiling and the tranche size).
		grantAuthority.delegate("task-connected", {
			authorizedLogicalRequests: TEST_ABSOLUTE,
			trancheSize: TEST_TRANCHE,
		});
		envelope.delegateAdditiveGrantAuthority({
			authorizedLogicalRequests: TEST_ABSOLUTE,
			trancheSize: TEST_TRANCHE,
		});
		// The REAL admission-seam evaluator, reading the COMMITTED state
		// through the host-owned reader.
		grantAuthority.installCommittedStateAdmissionSeamEvaluator(
			"task-connected",
			envelope,
			() => committedItem(),
		);

		// The deterministic transport: it records every invocation TOGETHER
		// WITH the allocation in force at that moment.
		const model = new RecordingModel(
			Array.from({ length: 8 }, (_, index) => toolCallTurn(index)),
			() => envelope.grantState().allocated,
		);

		// The REAL AgentRuntime, over the SAME envelope the grant governs.
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 50,
			resourceBudget: envelope,
		} as never);

		const result = await runtime.run("go");

		// The run ended at the exhausted allocation, which is the
		// incumbent behaviour: the run continues as far as the resources
		// allow and no further.
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);

		// THE ASSERTION THAT MATTERS: an ACTUAL transport invocation
		// occurred AFTER the grant.
		//
		// The transport recorded the allocation in force at every
		// invocation. An invocation whose allocation is ABOVE the original
		// one can only have happened after the grant moved the allocation,
		// so the count of those invocations is a direct observation that a
		// provider dispatch really happened after the grant — not merely
		// that the seam returned "ok".
		const dispatchesAfterGrant = model.allocationAtDispatch.filter(
			(allocation) => allocation !== undefined && allocation > TEST_INITIAL,
		).length;
		expect(dispatchesAfterGrant).toBeGreaterThan(0);
		// The grant landed and moved the allocation by the tranche.
		expect(envelope.grantState().allocated).toBe(TEST_INITIAL + TEST_TRANCHE);
		// The CONSUMPTION is preserved: every dispatched turn was charged,
		// and the run stopped exactly at the granted allocation.
		expect(envelope.grantState().consumed).toBe(model.requests.length);
		expect(model.requests.length).toBe(TEST_INITIAL + TEST_TRANCHE);
	});

	it("without a grant the run stops at the exhausted allocation and dispatches nothing more", async () => {
		// The CONTROL: the same real runtime and the same deterministic
		// transport, with NO delegated authority. The incumbent
		// fixed-budget behaviour must be preserved exactly: the run stops
		// at the exhausted allocation and the transport records exactly
		// the original allowance.
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: TEST_INITIAL,
		});
		const model = new RecordingModel(
			Array.from({ length: 8 }, (_, index) => toolCallTurn(index)),
		);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 50,
			resourceBudget: envelope,
		} as never);

		const result = await runtime.run("go");

		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
		// NO invocation beyond the original allowance happened.
		expect(model.requests.length).toBe(TEST_INITIAL);
		expect(envelope.grantState().allocated).toBe(TEST_INITIAL);
	});
});
