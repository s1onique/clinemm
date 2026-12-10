/**
 * ACT-CLINEMM-RESOURCE-ADMISSION-OBSERVATION-01 (RAO-01) — the EXECUTABLE
 * CONSERVATION WITNESS for the task-global logical-admission receipt.
 *
 * WHY THIS EXISTS
 * ---------------
 * LCAQ-01 terminated CAPTURE_INSUFFICIENT because the authoritative
 * envelope's consumed / allocated / authorized state was not observable in
 * the incident archive, and no live logical refusal had been exercised. This
 * witness establishes, at the REAL decision boundary, that the receipt the
 * ACT adds carries exactly that state and nothing invented.
 *
 * WHAT IS REAL
 * ------------
 *   AgentRuntime (REAL)                <-- the actual execution loop
 *   enforceLogicalAdmission (REAL)     <-- the single production call site of
 *                                          ResourceAdmissionEnvelope.admitLogicalRequest
 *   ResourceAdmissionEnvelope (REAL)   <-- the task-global accounting authority
 *   ResourceAdmissionError (REAL)      <-- the authoritative refusal
 *   the sink contract (REAL)           <-- `ModelBehaviorTraceSink.onLogicalAdmission`
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model) and the sink
 *   IMPLEMENTATION (an array). ZERO paid inference, ZERO network.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
	ModelBehaviorTraceSink,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

/** ONE received admission receipt, as the sink observed it. */
interface Receipt {
	readonly sessionId?: string;
	readonly runId?: string;
	readonly iteration?: number;
	readonly payload: Record<string, unknown>;
}

/**
 * A scripted model that ALWAYS asks to inspect a file.
 *
 * Staying on the tool path is what keeps the runtime iterating, so every
 * iteration performs exactly ONE governed logical admission — the unit this
 * witness charges and counts.
 */
class InspectingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const callIndex = this.requests.length;
		return (async function* () {
			yield {
				type: "tool-call-delta",
				toolCallId: `t${callIndex}`,
				toolName: "read_files",
				inputText: JSON.stringify({ files: [{ path: "/tmp/x.ts" }] }),
			} as AgentModelEvent;
			yield { type: "finish", reason: "tool-calls" } as AgentModelEvent;
		})();
	}
}

/** An inspection-only tool: it reads, and never edits. */
function inspectionTool(): AgentTool {
	return {
		name: "read_files",
		description: "Reads files (inspection only)",
		inputSchema: { type: "object" },
		async execute() {
			return "file contents";
		},
	};
}

/** The sink that receives the receipts. */
function recordingSink(receipts: Receipt[]): ModelBehaviorTraceSink {
	return {
		onLogicalAdmission: (observation) => {
			receipts.push(observation as Receipt);
		},
	};
}

interface RuntimeOptions {
	readonly model: AgentModel;
	readonly envelope: ResourceAdmissionEnvelope;
	readonly maxIterations?: number;
	readonly sessionId?: string;
	readonly agentId?: string;
	readonly parentAgentId?: string;
	readonly sink?: ModelBehaviorTraceSink;
}

function buildRuntime(options: RuntimeOptions): AgentRuntime {
	return new AgentRuntime({
		model: options.model,
		tools: [inspectionTool()],
		maxIterations: options.maxIterations ?? 50,
		resourceBudget: options.envelope,
		...(options.sessionId !== undefined
			? { sessionId: options.sessionId }
			: {}),
		...(options.agentId !== undefined ? { agentId: options.agentId } : {}),
		...(options.parentAgentId !== undefined
			? { parentAgentId: options.parentAgentId }
			: {}),
		...(options.sink !== undefined
			? { modelBehaviorTraceSink: options.sink }
			: {}),
	} as never);
}

function payloadOf(receipt: Receipt | undefined): Record<string, unknown> {
	expect(receipt).toBeDefined();
	return receipt?.payload ?? {};
}

// ---------------------------------------------------------------------------
// 1-2. Positive control: an admitted decision, with EXACT counter advancement.
// ---------------------------------------------------------------------------

describe("RAO-01 — successful logical admission is observed exactly", () => {
	it("reports the admitted decision with the envelope's own before/after counters", async () => {
		const receipts: Receipt[] = [];
		const model = new InspectingModel();
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 3 });
		const runtime = buildRuntime({
			model,
			envelope,
			sessionId: "task-rao01",
			agentId: "agent-parent",
			sink: recordingSink(receipts),
		});

		await runtime.run("go");

		// The first THREE admissions are the positive control: each is
		// admitted and the counter advances by exactly ONE.
		expect(receipts).toHaveLength(4);
		for (let index = 0; index < 3; index += 1) {
			const payload = payloadOf(receipts[index]);
			expect(payload.admissionSite).toBe("iteration");
			expect(payload.admissionOutcome).toBe("admitted");
			expect(payload.consumedBefore).toBe(index);
			expect(payload.consumedAfter).toBe(index + 1);
			expect(payload.allocationBefore).toBe(3);
			expect(payload.allocationAfter).toBe(3);
			expect(payload.logicalAuthorization).toBe(3);
		}

		// The AUTHORITATIVE counter agrees with the received receipts: the
		// observation did not fabricate or double-count anything.
		expect(envelope.snapshot().logicalRequests).toBe(3);

		// Task identity and the applicable execution (run) identity.
		expect(receipts[0]?.sessionId).toBe("task-rao01");
		expect(typeof receipts[0]?.runId).toBe("string");
	});

	it("forms ONE monotone chain: each consumedBefore is the previous consumedAfter", async () => {
		const receipts: Receipt[] = [];
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });

		await buildRuntime({
			model: new InspectingModel(),
			envelope,
			sessionId: "task-rao01-chain",
			sink: recordingSink(receipts),
		}).run("go");

		expect(receipts.length).toBeGreaterThanOrEqual(3);
		for (let index = 1; index < receipts.length; index += 1) {
			expect(payloadOf(receipts[index]).consumedBefore).toBe(
				payloadOf(receipts[index - 1]).consumedAfter,
			);
		}
	});
});

// ---------------------------------------------------------------------------
// 3-5. Negative control: the exhaustion refusal, and the conservation that
//      follows it.
// ---------------------------------------------------------------------------

describe("RAO-01 — the exhaustion refusal is observed without advancing", () => {
	it("reports the refusal reason, keeps the counter, and dispatches nothing further", async () => {
		const receipts: Receipt[] = [];
		const model = new InspectingModel();
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });
		const runtime = buildRuntime({
			model,
			envelope,
			sessionId: "task-rao01-exhaust",
			sink: recordingSink(receipts),
		});

		const result = await runtime.run("go");

		// The refusal is the LAST receipt, and it reports the envelope's own
		// closed refusal vocabulary.
		expect(receipts).toHaveLength(3);
		const refusal = payloadOf(receipts[2]);
		expect(refusal.admissionSite).toBe("iteration");
		expect(refusal.admissionOutcome).toBe("denied");
		expect(refusal.admissionRefusalReason).toBe(
			"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
		);

		// NO COUNTER ADVANCEMENT ON REFUSAL.
		expect(refusal.consumedBefore).toBe(2);
		expect(refusal.consumedAfter).toBe(2);
		expect(envelope.snapshot().logicalRequests).toBe(2);

		// NO GOVERNED DISPATCH FOLLOWING THE REFUSAL: two admissions were
		// granted, and exactly two provider requests were issued.
		expect(model.requests).toHaveLength(2);

		// The refusal is truthful: it never claims completion.
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
	});
});

// RAO-01-SECTION-3-END

// ---------------------------------------------------------------------------
// 6. Shared parent/child authority correlation.
// ---------------------------------------------------------------------------

describe("RAO-01 — parent and child charge ONE task-global authority", () => {
	it("advances the SAME envelope from two runtimes and keeps them distinguishable", async () => {
		const receipts: Receipt[] = [];
		// ONE envelope, TWO runtimes: exactly the production ownership of
		// `TaskResourceBudgetAuthority` (one envelope per host-owned session),
		// with the same instance propagated to a delegated child (IAC-01-C1).
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 4 });
		const sink = recordingSink(receipts);

		await buildRuntime({
			model: new InspectingModel(),
			envelope,
			maxIterations: 1,
			sessionId: "task-rao01-shared",
			agentId: "agent-parent",
			sink,
		}).run("parent");

		await buildRuntime({
			model: new InspectingModel(),
			envelope,
			maxIterations: 1,
			sessionId: "task-rao01-shared",
			agentId: "agent-child",
			parentAgentId: "agent-parent",
			sink,
		}).run("child");

		expect(receipts).toHaveLength(2);
		const parent = payloadOf(receipts[0]);
		const child = payloadOf(receipts[1]);

		// SHARED AUTHORITY: the child's before-counter is the parent's
		// after-counter on ONE envelope.
		expect(parent.consumedBefore).toBe(0);
		expect(parent.consumedAfter).toBe(1);
		expect(child.consumedBefore).toBe(1);
		expect(child.consumedAfter).toBe(2);
		expect(envelope.snapshot().logicalRequests).toBe(2);

		// DISTINGUISHABLE: the emitting runtime is named in the receipt.
		expect(parent.agentId).toBe("agent-parent");
		expect(child.agentId).toBe("agent-child");
		expect(child.parentAgentId).toBe("agent-parent");
		expect(receipts[0]?.sessionId).toBe("task-rao01-shared");
		expect(receipts[1]?.sessionId).toBe("task-rao01-shared");
	});
});

// RAO-01-SECTION-6-END

// ---------------------------------------------------------------------------
// 7. DEFAULT OFF: zero admission-semantic delta when nothing observes.
// ---------------------------------------------------------------------------

describe("RAO-01 — the diagnostic is inert unless an observer listens", () => {
	async function runScenario(
		input: { sink?: ModelBehaviorTraceSink; receipts?: Receipt[] } = {},
	) {
		const receipts: Receipt[] = input.receipts ?? [];
		const model = new InspectingModel();
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });
		const result = await buildRuntime({
			model,
			envelope,
			sessionId: "task-rao01-inert",
			sink: input.sink,
		}).run("go");
		return {
			receipts,
			dispatches: model.requests.length,
			consumed: envelope.snapshot().logicalRequests,
			denials: envelope.snapshot().denialCount,
			status: result.status,
			errorName: (result.error as Error | undefined)?.name,
		};
	}

	it("produces identical admission semantics with NO sink at all", async () => {
		const observedReceipts: Receipt[] = [];
		const observed = await runScenario({
			sink: recordingSink(observedReceipts),
			receipts: observedReceipts,
		});
		const inert = await runScenario({});

		// POSITIVE CONTROL: the observing run really did observe.
		expect(observed.receipts.length).toBeGreaterThan(0);

		// ZERO DELTA: outcome, entitlement consumption, refusal count and
		// provider dispatch cardinality are identical.
		expect(inert.receipts).toHaveLength(0);
		expect(inert.dispatches).toBe(observed.dispatches);
		expect(inert.consumed).toBe(observed.consumed);
		expect(inert.denials).toBe(observed.denials);
		expect(inert.status).toBe(observed.status);
		expect(inert.errorName).toBe(observed.errorName);
	});

	it("produces identical admission semantics for a sink WITHOUT the channel", async () => {
		const observedReceipts: Receipt[] = [];
		const observed = await runScenario({
			sink: recordingSink(observedReceipts),
			receipts: observedReceipts,
		});
		const channelLess = await runScenario({
			sink: {
				onModelRequestStart: () => {
					// An unrelated incumbent channel: this sink observes model
					// requests but NOT admissions.
				},
			},
		});

		expect(observed.receipts.length).toBeGreaterThan(0);
		expect(channelLess.receipts).toHaveLength(0);
		expect(channelLess.dispatches).toBe(observed.dispatches);
		expect(channelLess.consumed).toBe(observed.consumed);
		expect(channelLess.denials).toBe(observed.denials);
		expect(channelLess.status).toBe(observed.status);
	});

	it("never lets a throwing observer change an admission outcome", async () => {
		const observedReceipts: Receipt[] = [];
		const observed = await runScenario({
			sink: recordingSink(observedReceipts),
			receipts: observedReceipts,
		});
		const throwing = await runScenario({
			sink: {
				onLogicalAdmission: () => {
					throw new Error("observer failure");
				},
			},
		});

		expect(throwing.dispatches).toBe(observed.dispatches);
		expect(throwing.consumed).toBe(observed.consumed);
		expect(throwing.denials).toBe(observed.denials);
		expect(throwing.status).toBe(observed.status);
		expect(throwing.errorName).toBe(observed.errorName);
	});
});

// RAO-01-SECTION-7-END

// ---------------------------------------------------------------------------
// 8. The grant transition, when the admission itself produced one.
// ---------------------------------------------------------------------------

describe("RAO-01 — a delegated grant decided during admission is carried", () => {
	it("reports the grant outcome and the entitlement that resulted", async () => {
		const receipts: Receipt[] = [];
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		envelope.setGrantEvaluator(() => {
			const outcome = envelope.applyDelegatedAdditiveGrant("evidence-rao01");
			return outcome.granted
				? { granted: true }
				: { granted: false, reason: outcome.reason };
		});
		envelope.delegateAdditiveGrantAuthority({
			authorizedLogicalRequests: 3,
			trancheSize: 2,
		});

		await buildRuntime({
			model: new InspectingModel(),
			envelope,
			maxIterations: 3,
			sessionId: "task-rao01-grant",
			sink: recordingSink(receipts),
		}).run("go");

		// The second admission is the one the grant admitted: the allocation
		// rose DURING the decision, and the receipt states both sides.
		expect(receipts).toHaveLength(3);
		const grantedAdmission = payloadOf(receipts[1]);
		expect(grantedAdmission.admissionOutcome).toBe("admitted");
		expect(grantedAdmission.consumedBefore).toBe(1);
		expect(grantedAdmission.consumedAfter).toBe(2);
		expect(grantedAdmission.allocationBefore).toBe(1);
		expect(grantedAdmission.allocationAfter).toBe(3);
		expect(grantedAdmission.logicalAuthorization).toBe(3);
		expect(grantedAdmission.logicalTrancheSize).toBe(2);
		expect(grantedAdmission.grantOutcome).toBe("granted");
		expect(grantedAdmission.grantAllocationDelta).toBe(2);
	});
});




