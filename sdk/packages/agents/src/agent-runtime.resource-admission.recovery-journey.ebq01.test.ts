/**
 * ACT-CLINEMM-EXECUTION-BUDGET-QUALIFICATION-01 (EBQ-01) — W2 mandatory journey.
 *
 * THE MANDATORY EXHAUSTION AND RECOVERY JOURNEY
 * ----------------------------------------------
 *   1. Exhaust a deliberately small resource budget while a mandatory
 *      completion obligation remains outstanding.
 *   2. Establish that autonomous inference STOPS.
 *   3. Preserve task identity, ledger state, evidence and cumulative resource
 *      counters.
 *   4. Verify that ordinary continuation, retries, compaction and stagnation
 *      recovery cannot replenish the exhausted budget.
 *   5. Attempt an explicit operator-authorized budget extension through the
 *      EXISTING host mechanisms.
 *   6. If supported, resume the SAME task and demonstrate conservation of
 *      cumulative consumption.
 *   7. Verify that stale or duplicate extension requests cannot grant
 *      resources twice.
 *
 * WHAT IS REAL
 * ------------
 *   AgentRuntime (REAL)                 <-- the actual execution loop
 *   ResourceAdmissionEnvelope (REAL)    <-- the task-scoped envelope
 *   ResourceAdmissionError (REAL)       <-- the authoritative refusal outcome
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model). ZERO paid
 *   inference.
 *
 * EVIDENCE CLASSIFICATION (per-claim)
 * -----------------------------------
 *   Exhaustion + containment ............... EXECUTED
 *   Identity/counter preservation ........... EXECUTED
 *   Same-envelope runtime recreation ........ EXECUTED
 *   Same-envelope extension + resume ........ EXECUTED
 *   Duplicate absolute-ceiling application ... PASS
 *   General stale-authorization protection .. NOT_ESTABLISHED
 *   Actual host-managed same-task recovery .. NOT_EXECUTED
 *
 *   "EXECUTED" means the claim was driven against the REAL production
 *   classes (AgentRuntime + ResourceAdmissionEnvelope) with only the model
 *   transport substituted, and the observed result was asserted.
 *
 *   The EXERCISED journey here is the IN-PROCESS one: exhaustion stops
 *   inference, the obligation state and cumulative counters are preserved,
 *   and ordinary continuation / restore() / runtime recreation / model
 *   switch cannot replenish the exhausted envelope.
 *
 *   ACTUAL HOST-MANAGED SAME-TASK RECOVERY is NOT_EXECUTED. The "resume"
 *   step below re-creates an AgentRuntime IN-PROCESS over the SAME envelope
 *   object. It does NOT exercise the host session-restart path (the host
 *   re-creating the task from persisted state and re-attaching a fresh
 *   envelope), so no host-managed recovery claim is made.
 *
 *   The DUPLICATE ABSOLUTE-CEILING APPLICATION claim is PASS: a duplicate
 *   delivery of the same absolute ceiling is idempotent and mints no
 *   additional headroom.
 *
 *   GENERAL STALE-AUTHORIZATION PROTECTION is NOT_ESTABLISHED. The
 *   stale/lowering assertion covers only the ABSOLUTE-CEILING application
 *   shape; it does NOT establish a general stale-authorization protection
 *   (monotonic/epoch-bound authorization tokens, replay across sessions,
 *   ordering guarantees). No such mechanism is exercised.
 *
 *   ACTUAL COMPACTION, QUANTUM RENEWAL AND DEFERRED CONTINUATION journeys
 *   are NOT claimed as executed here. The `restore()` call below is the
 *   runtime's epoch reset — it is NOT a real compaction journey, a TWL
 *   quantum renewal, or a deferred continuation.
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
		private readonly steps: Array<
			() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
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

/** A TRUTHFUL partial completion: the provider says "stop". */
const partialCompletion = (): AgentModelEvent[] => [
	{
		type: "text-delta",
		text: "partial progress; the obligation is still outstanding",
	},
	{ type: "finish", reason: "stop" },
];

/** A retryable provider failure — the runtime's own retry policy re-issues it. */
const retryableFailure = (): AgentModelEvent[] => [
	{
		type: "finish",
		reason: "error",
		error: "503 upstream unavailable",
		errorClass: "unknown",
		errorRetryable: true,
	},
];

function holdingGate(state: { outstanding: boolean; holds: number }) {
	return async (): Promise<string | undefined> => {
		if (!state.outstanding) return undefined;
		state.holds += 1;
		return "Outstanding work remains: do not complete.";
	};
}

// ---------------------------------------------------------------------------
// Journey steps 1-3 — exhaustion, containment, preservation of identity/state.
// ---------------------------------------------------------------------------

describe("EBQ-01 journey — exhaustion stops inference and preserves task identity", () => {
	it("the obligation stays outstanding, the counters stay, and nothing is fabricated", async () => {
		const MAX_LOGICAL = 2;
		const gateState = { outstanding: true, holds: 0 };
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => partialCompletion),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: { completionGate: holdingGate(gateState) },
		} as never);

		const result = await runtime.run("go");

		// (1) The budget is exhausted and (2) autonomous inference STOPPED.
		expect(model.requests).toHaveLength(MAX_LOGICAL);
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);

		// (3) The ledger-obligation state is PRESERVED: the obligation is
		// still outstanding, the gate still holds, and NOTHING was verified,
		// attested or withdrawn.
		expect(gateState.outstanding).toBe(true);
		expect(gateState.holds).toBeGreaterThan(0);
		expect(result.status).not.toBe("completed");

		// The cumulative resource counters are preserved exactly.
		const snapshot = envelope.snapshot();
		expect(snapshot.logicalRequests).toBe(MAX_LOGICAL);
		expect(snapshot.denialCount).toBeGreaterThan(0);
		expect(snapshot.providerQuotaExhausted).toBe(false);
	});
});

// ---------------------------------------------------------------------------
// Journey step 4 — no ordinary path replenishes the budget.
// ---------------------------------------------------------------------------

describe("EBQ-01 journey — ordinary paths cannot replenish an exhausted budget", () => {
	it("continuation, restore(), runtime recreation and model switch all conserve", async () => {
		const MAX_LOGICAL = 2;
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => partialCompletion),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never);

		await runtime.run("go");
		expect(model.requests).toHaveLength(MAX_LOGICAL);
		const consumed = envelope.snapshot().logicalRequests;

		// (a) Ordinary continuation.
		for (let i = 0; i < 3; i += 1) {
			const next = await runtime.run("continue");
			expect(next.status).toBe("failed");
			expect((next.error as Error | undefined)?.name).toBe(
				"ResourceAdmissionError",
			);
		}
		expect(model.requests).toHaveLength(MAX_LOGICAL);

		// (b) restore() — the epoch reset (a compaction/restore path).
		runtime.restore([]);
		await runtime.run("after-restore");
		expect(model.requests).toHaveLength(MAX_LOGICAL);

		// (c) Runtime recreation for the SAME task.
		const m2 = new ScriptedModel(
			Array.from({ length: 40 }, () => partialCompletion),
		);
		const r2 = await new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never).run("recreated");
		expect(m2.requests).toHaveLength(0);
		expect(r2.status).toBe("failed");

		// (d) A model switch: a DIFFERENT model on the SAME task shares the
		// SAME envelope, so it cannot buy a fresh allowance.
		const m3 = new ScriptedModel(
			Array.from({ length: 40 }, () => partialCompletion),
		);
		await new AgentRuntime({
			model: m3,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never).run("switched-model");
		expect(m3.requests).toHaveLength(0);

		// The cumulative counter NEVER moved: the budget was never replenished.
		expect(envelope.snapshot().logicalRequests).toBe(consumed);
	});

	it("provider retries inside the exhausted budget cannot exceed the ceiling", async () => {
		const envelope = new ResourceAdmissionEnvelope({ maxPhysicalAttempts: 2 });
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => retryableFailure),
		);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
		} as never);
		const result = await runtime.run("go");
		expect(model.requests).toHaveLength(2);
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
		expect(envelope.snapshot().physicalAttempts).toBe(2);
	});
});

// ---------------------------------------------------------------------------
// Journey steps 5-7 — operator-authorized extension, resume, duplicate safety.
// ---------------------------------------------------------------------------

describe("EBQ-01 journey — explicit operator-authorized extension [EXECUTED]", () => {
	// EVIDENCE CLASS: EXECUTED (same-envelope extension + in-process resume).
	// ACTUAL HOST-MANAGED SAME-TASK RECOVERY is NOT_EXECUTED here.
	it("supports extension: the SAME task resumes and cumulative consumption is conserved", async () => {
		const MAX_LOGICAL = 2;
		const gateState = { outstanding: true, holds: 0 };
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		const m1 = new ScriptedModel(
			Array.from({ length: 40 }, () => partialCompletion),
		);
		const runtime = new AgentRuntime({
			model: m1,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: { completionGate: holdingGate(gateState) },
		} as never);

		await runtime.run("go");
		expect(m1.requests).toHaveLength(MAX_LOGICAL);
		expect(envelope.snapshot().logicalRequests).toBe(MAX_LOGICAL);

		// (5) EXPLICIT operator-authorized extension through the EXISTING
		// operator-owned boundary. The consumed count is NOT reset: only the
		// REMAINING headroom of the new cumulative ceiling is authorized.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 5 });
		expect(envelope.snapshot().logicalRequests).toBe(MAX_LOGICAL);

		// (6) Resume the SAME task. The task identity (the same envelope and
		// the same runtime) is preserved and the cumulative count is
		// conserved: exactly 3 further dispatches (5 cumulative - 2 consumed).
		const m2 = new ScriptedModel(
			Array.from({ length: 40 }, () => partialCompletion),
		);
		const resumed = new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: { completionGate: holdingGate(gateState) },
		} as never);
		const result = await resumed.run("resumed");
		expect(m2.requests).toHaveLength(3);
		expect(envelope.snapshot().logicalRequests).toBe(5);
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
		// Cumulative consumption across the whole task never exceeded the
		// authorized cumulative ceiling.
		expect(m1.requests.length + m2.requests.length).toBe(5);
	});

	it("a DUPLICATE or STALE extension request cannot grant resources twice [PASS / NOT_ESTABLISHED]", async () => {
		// EVIDENCE CLASS: PASS for the DUPLICATE ABSOLUTE-CEILING APPLICATION
		// claim only. A duplicate delivery of the same absolute ceiling is
		// idempotent and mints no additional headroom.
		//
		// GENERAL STALE-AUTHORIZATION PROTECTION is NOT_ESTABLISHED: the
		// lowering assertion below covers only the absolute-ceiling
		// application shape, not a general stale-authorization mechanism.
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const m1 = new ScriptedModel(
			Array.from({ length: 20 }, () => partialCompletion),
		);
		await new AgentRuntime({
			model: m1,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
		} as never).run("go");
		expect(m1.requests).toHaveLength(1);

		// The operator extends to a cumulative ceiling of 4.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 4 });
		// A DUPLICATE delivery of the SAME extension request is idempotent:
		// it re-asserts the same ceiling and mints no additional headroom.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 4 });
		expect(envelope.snapshot().logicalRequests).toBe(1);

		const m2 = new ScriptedModel(
			Array.from({ length: 20 }, () => partialCompletion),
		);
		await new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			// The completion gate MUST keep withholding, otherwise the
			// truthful partial completion would end the run after ONE turn
			// and the remaining headroom would never be exercised.
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never).run("continue");
		// Exactly 3 further dispatches (cumulative 4 - 1 consumed). A
		// duplicated grant would have produced 7.
		expect(m2.requests).toHaveLength(3);
		expect(envelope.snapshot().logicalRequests).toBe(4);

		// A STALE extension request — one that lowers the ceiling back below
		// the already-consumed count — cannot grant resources; it can only
		// tighten. The task stays contained.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 1 });
		const m3 = new ScriptedModel(
			Array.from({ length: 20 }, () => partialCompletion),
		);
		const result = await new AgentRuntime({
			model: m3,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
		} as never).run("after-stale");
		expect(m3.requests).toHaveLength(0);
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
	});

	it("the runtime-facing budget surface exposes NO extension path [STRUCTURAL]", async () => {
		// EVIDENCE CLASS: STRUCTURAL (the absence of a runtime-facing
		// extension path is established by the surface shape, not by an
		// observed host behaviour).
		// The model/runtime cannot grant itself resources: extension lives on
		// the operator-owned envelope class, not on the runtime-facing
		// `AgentResourceBudget` surface.
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const model = new ScriptedModel(
			Array.from({ length: 20 }, () => partialCompletion),
		);
		await new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
		} as never).run("go");
		expect(model.requests).toHaveLength(1);
		// Unchanged conditions: the runtime cannot replenish.
		await new AgentRuntime({
			model: new ScriptedModel(
				Array.from({ length: 20 }, () => partialCompletion),
			),
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
		} as never).run("continue");
		expect(envelope.snapshot().logicalRequests).toBe(1);
	});
});
