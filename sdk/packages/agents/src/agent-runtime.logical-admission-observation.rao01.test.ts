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
	AgentResourceBudget,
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
	readonly envelope: AgentResourceBudget;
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

// RAO-01-SECTION-8-END

// ---------------------------------------------------------------------------
// 9. EXCEPTION ISOLATION (RAO-01-C1): an observation failure is an OMITTED
//    receipt, never a changed admission.
// ---------------------------------------------------------------------------

/**
 * A budget DOUBLE over the REAL envelope.
 *
 * WHY A DOUBLE AT ALL: the adversarial failures under test belong to the
 * DIAGNOSTIC, not to the accounting authority. The double therefore keeps the
 * authoritative operation REAL (it delegates, unchanged, to the envelope) and
 * makes only the two EVIDENCE surfaces fail — exactly the seam
 * `readLogicalAdmissionAuthority()` reads. It also COUNTS the authoritative
 * admission invocations, which is the cardinality the witnesses conserve.
 *
 * `failsOnRead` receives the 1-based ordinal of a `grantState()` read. For one
 * admission the runtime reads twice: ordinal `2N-1` is the PRE-admission read
 * and ordinal `2N` is the POST-admission read.
 */
class ProbedEnvelope implements AgentResourceBudget {
	readonly envelope: ResourceAdmissionEnvelope;
	admissionInvocations = 0;
	evidenceReads = 0;
	private readonly failsOnRead: (readOrdinal: number) => boolean;

	constructor(
		envelope: ResourceAdmissionEnvelope,
		failsOnRead: (readOrdinal: number) => boolean = () => false,
	) {
		this.envelope = envelope;
		this.failsOnRead = failsOnRead;
	}

	admitLogicalRequest() {
		this.admissionInvocations += 1;
		return this.envelope.admitLogicalRequest();
	}

	admitPhysicalAttempt() {
		return this.envelope.admitPhysicalAttempt();
	}

	markProviderQuotaExhausted(reason?: string) {
		this.envelope.markProviderQuotaExhausted(reason);
	}

	get exhausted(): boolean {
		return this.envelope.exhausted;
	}

	snapshot() {
		return this.envelope.snapshot();
	}

	/** The DIAGNOSTIC evidence surface: the only thing that may fail here. */
	grantState() {
		this.evidenceReads += 1;
		if (this.failsOnRead(this.evidenceReads)) {
			throw new Error("diagnostic authority read failure");
		}
		return this.envelope.grantState();
	}
}

interface IsolationScenario {
	readonly sink?: ModelBehaviorTraceSink;
	readonly failsOnRead?: (readOrdinal: number) => boolean;
}

const LOGICAL_LIMIT = 2;

/**
 * Drive the REAL runtime to its authoritative refusal under ONE adversarial
 * diagnostic condition, and report every fact the witnesses conserve.
 */
async function runIsolationScenario(input: IsolationScenario = {}) {
	const receipts: Receipt[] = [];
	const model = new InspectingModel();
	const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: LOGICAL_LIMIT });
	const probe = new ProbedEnvelope(envelope, input.failsOnRead);
	const result = await buildRuntime({
		model,
		envelope: probe,
		sessionId: "task-rao01-c1",
		sink: input.sink ?? recordingSink(receipts),
	}).run("go");
	const error = result.error as { name?: string; reason?: string } | undefined;
	return {
		receipts,
		dispatches: model.requests.length,
		consumed: envelope.snapshot().logicalRequests,
		denials: envelope.snapshot().denialCount,
		admissionInvocations: probe.admissionInvocations,
		evidenceReads: probe.evidenceReads,
		status: result.status,
		errorName: error?.name,
		refusalReason: error?.reason,
	};
}

type IsolationFacts = Awaited<ReturnType<typeof runIsolationScenario>>;

/**
 * The EXACT conservation every adversarial witness must show.
 *
 * Two admissions are granted, the third is refused, and the refusal ends the
 * run: the same facts the positive control reports, whatever the diagnostic
 * did. `admissionInvocations` proves the authoritative operation ran EXACTLY
 * once per attempt (three attempts) — never zero times, never twice.
 */
function expectConservedAdmission(facts: IsolationFacts): void {
	expect(facts.dispatches).toBe(2);
	expect(facts.consumed).toBe(2);
	expect(facts.denials).toBe(1);
	expect(facts.admissionInvocations).toBe(3);
	expect(facts.status).toBe("failed");
	expect(facts.errorName).toBe("ResourceAdmissionError");
	expect(facts.refusalReason).toBe("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
}

describe("RAO-01-C1 — a failing observation is an OMITTED receipt", () => {
	it("POSITIVE CONTROL: the armed diagnostic observes and conserves", async () => {
		const facts = await runIsolationScenario();
		expectConservedAdmission(facts);
		// The control really did observe (three receipts, including the
		// refusal), so a zero-receipt witness below is an ISOLATION result and
		// not a diagnostic that was never wired.
		expect(facts.receipts).toHaveLength(3);
		expect(facts.evidenceReads).toBe(6);
		expect(payloadOf(facts.receipts[2]).admissionRefusalReason).toBe(
			"LOGICAL_REQUEST_LIMIT_EXHAUSTED",
		);
	});

	it("a THROWING enable predicate omits the receipt and changes nothing", async () => {
		const receipts: Receipt[] = [];
		const facts = await runIsolationScenario({
			sink: {
				isTraceEnabled: () => {
					throw new Error("enable predicate failure");
				},
				onLogicalAdmission: (observation) => {
					receipts.push(observation as Receipt);
				},
			},
		});
		expectConservedAdmission(facts);
		// The predicate failed, so NOTHING was collected and no evidence
		// surface was read.
		expect(receipts).toHaveLength(0);
		expect(facts.evidenceReads).toBe(0);
	});

	it("a THROWING pre-admission authority read omits THAT receipt", async () => {
		// The FIRST read is the first admission's PRE-admission read: it fails
		// before the authoritative call is reached.
		const facts = await runIsolationScenario({
			failsOnRead: (readOrdinal) => readOrdinal === 1,
		});
		expectConservedAdmission(facts);
		// Exactly the affected observation is OMITTED: the first admission
		// (0 -> 1) has no receipt, and the later ones are intact.
		expect(facts.receipts).toHaveLength(2);
		expect(payloadOf(facts.receipts[0]).consumedBefore).toBe(1);
		expect(payloadOf(facts.receipts[0]).consumedAfter).toBe(2);
		// The unreadable pre-state stopped that observation, so its
		// post-admission read never happened: five reads, not six.
		expect(facts.evidenceReads).toBe(5);
	});

	it("a THROWING post-admission authority read omits THAT receipt", async () => {
		// The SECOND read is the first admission's POST-admission read: the
		// admission itself has already been charged and decided by then.
		const facts = await runIsolationScenario({
			failsOnRead: (readOrdinal) => readOrdinal === 2,
		});
		expectConservedAdmission(facts);
		// OMITTED, not fabricated: no receipt is emitted without the
		// authoritative after-state, and the later observations are intact.
		expect(facts.receipts).toHaveLength(2);
		expect(payloadOf(facts.receipts[0]).consumedBefore).toBe(1);
		expect(payloadOf(facts.receipts[0]).consumedAfter).toBe(2);
		// Both bracketing reads were attempted on every admission.
		expect(facts.evidenceReads).toBe(6);
	});

	it("the EXISTING throwing sink callback omits the receipt", async () => {
		const facts = await runIsolationScenario({
			sink: {
				onLogicalAdmission: () => {
					throw new Error("observer failure");
				},
			},
		});
		expectConservedAdmission(facts);
		expect(facts.receipts).toHaveLength(0);
	});
});

// RAO-01-C1-SECTION-9-END

