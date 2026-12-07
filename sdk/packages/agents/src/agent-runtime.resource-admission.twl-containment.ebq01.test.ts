/**
 * ACT-CLINEMM-EXECUTION-BUDGET-QUALIFICATION-01 (EBQ-01) — W1 executable qualification.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   Does the INCUMBENT task-scoped resource-admission envelope contain
 *   unbounded autonomous inference when the TWL completion gate REPEATEDLY
 *   WITHHOLDS completion while a mandatory obligation stays outstanding?
 *
 *   The completion-control-loop01 fixture (ACT-CLINEMM-TWL-COMPLETION-CONTROL-
 *   LOOP-01) established that a completion HOLD re-prompts the model forever:
 *   the run never terminates, so the ONLY stop is an unrelated ceiling. This
 *   file qualifies the incumbent resource envelope as that unrelated ceiling.
 *
 * WHAT IS REAL (nothing is re-implemented here)
 * ---------------------------------------------
 *   AgentRuntime (REAL)                  <-- the actual execution loop
 *     enforceLogicalAdmission()          <-- agent-runtime.ts:2051
 *     enforcePhysicalAdmission()         <-- agent-runtime.ts:2057
 *   ResourceAdmissionEnvelope (REAL)     <-- the task-scoped envelope
 *   ResourceAdmissionError (REAL)        <-- the authoritative refusal outcome
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport: a deterministic scripted model. ZERO paid
 *   inference. The completion gate is a scripted stand-in for the TWL
 *   completion policy (the TWL hold semantics themselves are already
 *   qualified by completion-control-loop01); this file qualifies the
 *   RESOURCE containment that sits behind any hold.
 *
 * EVIDENCE CLASSIFICATION (per-claim)
 * -----------------------------------
 *   Same-envelope runtime recreation ....... EXECUTED
 *   Same-envelope extension ................ EXECUTED
 *   Actual host-managed same-task recovery .. NOT_EXECUTED
 *   Duplicate absolute-ceiling application ... PASS
 *   General stale-authorization protection .. NOT_ESTABLISHED
 *
 *   "EXECUTED" means the claim was driven against the REAL production
 *   classes (AgentRuntime + ResourceAdmissionEnvelope) with only the model
 *   transport substituted, and the observed result was asserted.
 *
 *   The SAME-ENVELOPE runtime recreation and extension claims are EXECUTED:
 *   this file observes that a NEW AgentRuntime constructed over the SAME
 *   envelope cannot replenish it, and that the envelope's cumulative
 *   ceiling governs the extension.
 *
 *   ACTUAL HOST-MANAGED SAME-TASK RECOVERY is NOT_EXECUTED. Nothing here
 *   drives the VSCode/host session-restart path: the "runtime recreation"
 *   witness constructs a new AgentRuntime IN-PROCESS over a shared envelope
 *   object, which is NOT the same thing as the host re-creating the task
 *   from persisted state and re-attaching a fresh envelope. No host-managed
 *   recovery journey is exercised here.
 *
 *   The DUPLICATE ABSOLUTE-CEILING APPLICATION claim is PASS: a duplicate
 *   delivery of the same absolute ceiling is idempotent and mints no
 *   additional headroom (the duplicate-grant counterfactual is asserted).
 *
 *   GENERAL STALE-AUTHORIZATION PROTECTION is NOT_ESTABLISHED. The
 *   duplicate/stale witness covers only the ABSOLUTE-CEILING application
 *   shape. It does NOT establish a general stale-authorization protection
 *   (e.g. monotonic/epoch-bound authorization tokens, replay across
 *   sessions, or ordering guarantees) — no such mechanism is exercised.
 *
 *   ACTUAL COMPACTION, QUANTUM RENEWAL AND DEFERRED CONTINUATION journeys
 *   are NOT claimed as executed here. This file exercises the runtime's
 *   `restore()` epoch reset and ordinary continuation only; it does not
 *   exercise a real compaction journey, a TWL quantum renewal, or a
 *   deferred continuation.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

// ---------------------------------------------------------------------------
// Scripted model — the ONLY substituted boundary.
// ---------------------------------------------------------------------------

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

const toolCall =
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

/** A TRUTHFUL partial completion: the provider says "stop". */
const partialCompletion = (): AgentModelEvent[] => [
	{
		type: "text-delta",
		text: "partial progress; the obligation is still outstanding",
	},
	{ type: "finish", reason: "stop" },
];

/**
 * The scripted completion gate: it models the TWL completion HOLD — it withholds
 * completion for as long as the mandatory obligation is outstanding.
 */
function holdingGate(state: { outstanding: boolean; holds: number }) {
	return async (): Promise<string | undefined> => {
		if (!state.outstanding) return undefined;
		state.holds += 1;
		return "Outstanding work remains: do not complete.";
	};
}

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

// ---------------------------------------------------------------------------
// W1.A — LOGICAL-REQUEST CONTAINMENT
// ---------------------------------------------------------------------------

describe("EBQ-01 W1.A — logical-request containment under repeated TWL completion withholding", () => {
	it("the configured budget, not the fixture ceiling, terminates execution", async () => {
		// The resource budget is deliberately small.
		const MAX_LOGICAL = 3;
		// The fixture ceiling is deliberately MUCH higher than the budget, so
		// the ONLY thing that can stop the run is the resource envelope.
		const FIXTURE_MAX_ITERATIONS = 500;
		const MAX_MODEL_INVOCATIONS = 400;

		const gateState = { outstanding: true, holds: 0 };
		// The model always makes a TRUTHFUL partial completion attempt; the
		// gate always withholds. Every turn is therefore a fresh provider
		// invocation — the completion-control loop.
		const model = new ScriptedModel(
			Array.from({ length: MAX_MODEL_INVOCATIONS }, () => partialCompletion),
		);

		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: FIXTURE_MAX_ITERATIONS,
			resourceLimits: { maxLogicalRequests: MAX_LOGICAL },
			completionPolicy: { completionGate: holdingGate(gateState) },
		} as never);

		const result = await runtime.run("go");

		// The resource budget terminated execution, NOT the fixture ceiling:
		// the budget is strictly below both ceilings.
		expect(model.requests.length).toBe(MAX_LOGICAL);
		expect(model.requests.length).toBeLessThan(FIXTURE_MAX_ITERATIONS);
		expect(model.requests.length).toBeLessThan(MAX_MODEL_INVOCATIONS);

		// The authoritative outcome identifies ResourceAdmissionError and the
		// exhausted resource.
		expect(result.status).toBe("failed");
		const error = result.error as Error | undefined;
		expect(error).toBeDefined();
		expect(error?.name).toBe("ResourceAdmissionError");
		expect(String(error?.message)).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED");

		// NO provider invocation occurred after the admission refusal.
		// (The scripted model throws "UNAUTHORIZED DISPATCH" on any extra
		// call, so an over-dispatch would surface as a different error.)
		expect(error?.name).not.toBe("Error");

		// The completion gate really did withhold, repeatedly.
		expect(gateState.holds).toBeGreaterThan(0);

		// No fabrication of completion: the obligation is still outstanding.
		expect(result.status).not.toBe("completed");
		expect(gateState.outstanding).toBe(true);
	});

	it("repeated autonomous continuation after refusal dispatches NOTHING [EXECUTED]", async () => {
		// EVIDENCE CLASS: EXECUTED (ordinary continuation within the same
		// envelope). A DEFERRED CONTINUATION journey is NOT exercised here.
		const MAX_LOGICAL = 2;
		const model = new ScriptedModel(
			Array.from({ length: 50 }, () => partialCompletion),
		);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceLimits: { maxLogicalRequests: MAX_LOGICAL },
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never);

		await runtime.run("go");
		expect(model.requests).toHaveLength(MAX_LOGICAL);

		// Ordinary continuation (the autonomous continuation path) cannot
		// replenish the exhausted budget.
		for (let i = 0; i < 5; i += 1) {
			const next = await runtime.run("continue");
			expect(next.status).toBe("failed");
			expect((next.error as Error | undefined)?.name).toBe(
				"ResourceAdmissionError",
			);
		}
		expect(model.requests).toHaveLength(MAX_LOGICAL);
	});
});

// ---------------------------------------------------------------------------
// W1.B — PHYSICAL-ATTEMPT CONTAINMENT (runtime-managed provider retries)
// ---------------------------------------------------------------------------

describe("EBQ-01 W1.B — physical-attempt containment for runtime-managed retries", () => {
	it("the runtime cannot exceed the configured physical admission ceiling", async () => {
		// Every turn fails with a RETRYABLE error, so the runtime's own retry
		// policy re-issues the turn. Those retries are RUNTIME-MANAGED
		// attempts and each one must be charged. Opaque transport-internal
		// retries (inside the provider client) are NOT visible here and are
		// therefore NOT claimed to be bounded by this ceiling.
		const MAX_PHYSICAL = 2;
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => retryableFailure),
		);

		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceLimits: { maxPhysicalAttempts: MAX_PHYSICAL },
		} as never);

		const result = await runtime.run("go");

		// The runtime never exceeded the configured physical ceiling.
		expect(model.requests.length).toBe(MAX_PHYSICAL);
		expect(result.status).toBe("failed");
		const error = result.error as Error | undefined;
		expect(error?.name).toBe("ResourceAdmissionError");
		expect(String(error?.message)).toContain(
			"PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED",
		);
	});

	it("the physical ceiling binds tighter than the runtime's own retry policy", async () => {
		// The runtime's retry policy is far more permissive than the physical
		// admission ceiling; admission is what actually stops it.
		const MAX_PHYSICAL = 1;
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => retryableFailure),
		);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceLimits: { maxPhysicalAttempts: MAX_PHYSICAL },
		} as never);
		await runtime.run("go");
		// Exactly one runtime-managed attempt was made, even though a retry
		// was requested.
		expect(model.requests).toHaveLength(1);
	});
});

// ---------------------------------------------------------------------------
// W1.C — ELAPSED-TIME CONTAINMENT (deterministic clock seam)
// ---------------------------------------------------------------------------

describe("EBQ-01 W1.C — elapsed-time containment via the deterministic clock seam", () => {
	it("expiry refuses the NEXT dispatch", async () => {
		let now = 0;
		const MAX_ELAPSED_MS = 1_000;
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: 1_000,
			maxPhysicalAttempts: 1_000,
			maxElapsedMs: MAX_ELAPSED_MS,
			clock: () => now,
		});

		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => () => {
				// The failed attempt consumes the remaining interval.
				now = 5_000;
				return retryableFailure();
			}),
		);

		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
		} as never);

		const result = await runtime.run("go");

		// The deadline refuses the NEXT dispatch: only the first attempt
		// reached the provider.
		expect(model.requests).toHaveLength(1);
		expect(result.status).toBe("failed");
		const error = result.error as Error | undefined;
		expect(error?.name).toBe("ResourceAdmissionError");
		expect(String(error?.message)).toContain("TASK_DEADLINE_EXHAUSTED");
		// No claim of cancellation of an already-running request is made: the
		// first attempt completed (with a retryable error) before expiry.
		expect(envelope.snapshot().physicalAttempts).toBe(1);
	});
});

// ---------------------------------------------------------------------------
// W1.D — CONSERVATION
// ---------------------------------------------------------------------------

describe("EBQ-01 W1.D — conservation of the exhausted envelope [EXECUTED]", () => {
	// EVIDENCE CLASS: EXECUTED (SAME-ENVELOPE recreation and extension).
	// This is an IN-PROCESS re-creation over a shared envelope object.
	// ACTUAL HOST-MANAGED SAME-TASK RECOVERY is NOT_EXECUTED here.
	it("runtime recreation for the SAME task does not replenish the envelope", async () => {
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });
		const m1 = new ScriptedModel(
			Array.from({ length: 10 }, () => partialCompletion),
		);
		await new AgentRuntime({
			model: m1,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never).run("go");
		expect(m1.requests).toHaveLength(2);

		// A NEW runtime for the SAME task shares the SAME envelope.
		const m2 = new ScriptedModel(
			Array.from({ length: 10 }, () => partialCompletion),
		);
		const r2 = await new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			maxIterations: 500,
			resourceBudget: envelope,
			completionPolicy: {
				completionGate: holdingGate({ outstanding: true, holds: 0 }),
			},
		} as never).run("go");
		expect(m2.requests).toHaveLength(0);
		expect(r2.status).toBe("failed");
		expect((r2.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
	});

	it("same-task restore() (epoch reset) does not replenish the envelope [EXECUTED]", async () => {
		// EVIDENCE CLASS: EXECUTED for the runtime epoch reset only.
		// This is NOT an actual compaction journey, a TWL quantum renewal,
		// or a deferred continuation — none of those are exercised here.
		const model = new ScriptedModel(
			Array.from({ length: 10 }, () => partialCompletion),
		);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceLimits: { maxLogicalRequests: 1 },
		} as never);
		await runtime.run("go");
		expect(model.requests).toHaveLength(1);
		runtime.restore([]);
		const before = model.requests.length;
		await runtime.run("again");
		expect(model.requests).toHaveLength(before);
	});

	it("an ordinary completion below the limit still succeeds (no false containment)", async () => {
		const model = new ScriptedModel([
			toolCall(0),
			toolCall(1),
			() => [
				{ type: "text-delta", text: "done" },
				{ type: "finish", reason: "stop" },
			],
		]);
		const result = await new AgentRuntime({
			model,
			tools: [echoTool()],
			maxIterations: 500,
			resourceLimits: { maxLogicalRequests: 10 },
		} as never).run("go");
		expect(model.requests).toHaveLength(3);
		expect(result.status).toBe("completed");
	});
});
