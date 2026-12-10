/**
 * ACT-CLINEMM-INFERENCE-ADMISSION-COVERAGE-01 (IAC-01).
 *
 * TWO DISCRIMINATORS AT THE REAL PRODUCTION SEAM
 * ----------------------------------------------
 *   W1 — AUXILIARY INFERENCE ADMISSION
 *        The R2 bounded-objective SELECTION inference is an inference
 *        operation of its own: it is a SECOND model request with its own
 *        system prompt, its own message and no tools. It is therefore a
 *        LOGICAL operation, not a retry of the turn that preceded it.
 *
 *        This witness exercises the ACTUAL R2 production seam
 *        (`activateBoundedObjectiveRecovery` -> the selection dispatch)
 *        against a REAL `ResourceAdmissionEnvelope` with a deliberately
 *        small logical budget, and asserts the containment property:
 *        once the task's logical entitlement is consumed, NO governed
 *        inference is dispatched — including the auxiliary one.
 *
 *   W2 — PHYSICAL RETRY CONTAINMENT
 *        A logical operation's physical exposure is bounded by the
 *        EXISTING finite local retry policy (PROVIDER_ERROR_MAX_RETRIES)
 *        even when the operator declared no physical-attempt ceiling.
 *        This witness measures the actual dispatch count rather than
 *        assuming the optional configured limit is the only bound.
 *
 * WHAT IS REAL
 * ------------
 *   AgentRuntime (REAL)               <-- the actual execution loop
 *   ResourceAdmissionEnvelope (REAL)  <-- the task-scoped envelope
 *   ResourceAdmissionError (REAL)     <-- the authoritative refusal
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model). ZERO paid
 *   inference.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime, ResourceAdmissionEnvelope } from "./index";

/**
 * A scripted model that separates the two request kinds the runtime emits
 * through the SAME `stream()` seam.
 *
 * The discriminator is the request's TOOL INVENTORY: the R2 selection
 * inference carries NO tools (it names an objective; it executes nothing),
 * while every execution request carries the runtime's tool set.
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	readonly selectionRequests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			(
				request: AgentModelRequest,
			) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
		private readonly selectionReply: Record<
			string,
			unknown
		> = R2_SELECTION_REPLY,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		if ((request.tools ?? []).length === 0) {
			this.selectionRequests.push(request);
			const reply = JSON.stringify(this.selectionReply);
			return (async function* () {
				yield { type: "text-delta", text: reply } as AgentModelEvent;
				yield { type: "finish", reason: "stop" } as AgentModelEvent;
			})();
		}
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			// An exhausted script must never fabricate a turn: an unexpected
			// dispatch is reported as such.
			throw new Error(
				`UNAUTHORIZED DISPATCH: model request #${this.requests.length}`,
			);
		}
		const events = step(request);
		return (async function* () {
			for await (const event of events) yield event;
		})();
	}
}

/** One round that inspects a file and asks for another round. */
function inspectStep(
	callIndex: number,
): (request: AgentModelRequest) => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `t${callIndex}`,
			toolName: "read_files",
			inputText: JSON.stringify({ files: [{ path: "/tmp/x.ts" }] }),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

/** A retryable provider failure — the runtime's own retry policy re-issues it. */
function retryableFailure(): AgentModelEvent[] {
	return [
		{
			type: "finish",
			reason: "error",
			error: "503 upstream unavailable",
			errorClass: "unknown",
			errorRetryable: true,
		},
	];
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

/**
 * The R2 SELECTION REPLY.
 *
 * It cites the runtime-owned parent-obligation reference id exactly as the
 * validator requires. The containment question does NOT depend on this reply
 * being ACCEPTED: the witness counts DISPATCHES, and the selection dispatch
 * happens before any validation.
 */
const R2_SELECTION_REPLY: Record<string, unknown> = {
	objective: "Repair the disposable target so its VALUE constant is 2",
	firstStep: "Edit the disposable target module to set VALUE = 2",
	mutationScope: "the disposable workspace directory",
	verificationCondition: "the regression check for VALUE reports PASS",
	obligationReferences: ["parent-task:original"],
	evidenceReferences: [
		"The last 3 consecutive execution round(s) produced no productive step",
	],
	successCondition: "the executable check for VALUE reports PASS",
	failureCondition:
		"the editable file cannot be changed or the check cannot pass",
};

/** A completion gate that always holds: the obligation never completes. */
function holdingGate(): () => Promise<string | undefined> {
	return async () => "Outstanding work remains: do not complete.";
}

/** The runtime configuration shared by the witnesses below. */
function buildRuntime(options: {
	model: ScriptedModel;
	envelope: ResourceAdmissionEnvelope;
	auxiliaryInference: boolean;
}): AgentRuntime {
	return new AgentRuntime({
		model: options.model,
		tools: [inspectionTool()],
		maxIterations: 500,
		resourceBudget: options.envelope,
		completionPolicy: { completionGate: holdingGate() },
		// The EXISTING execution-stagnation policy, configured exactly as the
		// R2 principal witness configures it: R1 spends its two corrective
		// instructions over six unproductive rounds and the ninth round reaches
		// the `allowance_exhausted` branch R2 activates at.
		executionStagnationPolicy: {
			enabled: true,
			unproductiveRoundThreshold: 3,
			maxRecoveryInstructions: 2,
		},
		...(options.auxiliaryInference
			? {
					boundedObjectivePolicy: {
						enabled: true,
						maxActivations: 2,
						maxObjectiveRounds: 8,
						maxSelectionInferences: 1,
					},
				}
			: {}),
	} as never);
}

// ---------------------------------------------------------------------------
// W1 — the auxiliary (selection) inference consumes the task-global entitlement.
// ---------------------------------------------------------------------------

describe("IAC-01 W1 — auxiliary inference admission coverage", () => {
	/**
	 * The R1 corrective-instruction allowance is spent after NINE unproductive
	 * rounds (streak 1-3 -> instruction 1, 4-6 -> instruction 2, 7-9 -> the
	 * `allowance_exhausted` branch R2 activates at). The logical budget here is
	 * EXACTLY that many operations, so the selection inference would be
	 * dispatched with ZERO logical entitlement remaining.
	 */
	const MAX_LOGICAL = 9;

	it("dispatches NO auxiliary inference once the logical entitlement is consumed", async () => {
		const model = new ScriptedModel(
			Array.from({ length: 40 }, (_unused, index) => inspectStep(index)),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		const runtime = buildRuntime({
			model,
			envelope,
			auxiliaryInference: true,
		});

		const result = await runtime.run("go");

		// The logical entitlement is consumed EXACTLY, never exceeded.
		const snapshot = envelope.snapshot();
		expect(snapshot.logicalRequests).toBe(MAX_LOGICAL);

		// THE CONTAINMENT PROPERTY: no governed inference — ordinary or
		// auxiliary — is dispatched after the entitlement is consumed.
		expect(model.selectionRequests).toHaveLength(0);
		expect(model.requests).toHaveLength(MAX_LOGICAL);

		// The refusal is truthful and does not claim completion.
		expect(result.status).toBe("failed");
		expect((result.error as Error | undefined)?.name).toBe(
			"ResourceAdmissionError",
		);
	});

	it("charges an auxiliary inference as a LOGICAL operation when capacity remains", async () => {
		// One extra logical request of headroom: the selection inference is
		// admitted, and it must therefore be CHARGED — one inference, one
		// logical charge, no silent multiplication.
		const model = new ScriptedModel(
			Array.from({ length: 40 }, (_unused, index) => inspectStep(index)),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL + 1,
		});
		const runtime = buildRuntime({
			model,
			envelope,
			auxiliaryInference: true,
		});

		await runtime.run("go");

		const snapshot = envelope.snapshot();
		// Nine ordinary turns + the auxiliary selection inference.
		expect(model.selectionRequests).toHaveLength(1);
		expect(snapshot.logicalRequests).toBe(MAX_LOGICAL + 1);
	});
});

// ---------------------------------------------------------------------------
// W2 — physical retry containment without a configured physical ceiling.
// ---------------------------------------------------------------------------

describe("IAC-01 W2 — physical retry exposure is bounded by the local policy", {
	timeout: 30000,
}, () => {
	it("spends at most one dispatch plus the finite local retry allowance per logical operation", async () => {
		// The operator declared NO physical-attempt ceiling: this IS the default
		// production path. The only bound is the runtime's own finite retry
		// policy.
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => retryableFailure),
		);
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const runtime = buildRuntime({
			model,
			envelope,
			auxiliaryInference: false,
		});

		await runtime.run("go");

		const snapshot = envelope.snapshot();
		// ONE logical operation was charged.
		expect(snapshot.logicalRequests).toBe(1);
		// Its physical exposure is the initial attempt plus the finite local
		// retry allowance — MEASURED, not assumed.
		expect(model.requests).toHaveLength(4);
		expect(snapshot.physicalAttempts).toBe(4);
		// No auxiliary inference ran with no logical headroom.
		expect(model.selectionRequests).toHaveLength(0);
	});

	it("denies a retry once the operator-declared physical ceiling is reached", async () => {
		const model = new ScriptedModel(
			Array.from({ length: 40 }, () => retryableFailure),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: 10,
			maxPhysicalAttempts: 2,
		});
		const runtime = buildRuntime({
			model,
			envelope,
			auxiliaryInference: false,
		});

		await runtime.run("go");

		const snapshot = envelope.snapshot();
		expect(snapshot.physicalAttempts).toBe(2);
		expect(model.requests).toHaveLength(2);
		// The logical operation stays charged exactly once.
		expect(snapshot.logicalRequests).toBe(1);
	});
});

// ---------------------------------------------------------------------------
// W4 — COMPOSED CONTAINMENT: recovery cannot escape or renew the entitlement.
// ---------------------------------------------------------------------------

describe("IAC-01 W4 — composed containment of recovery-related inference", () => {
	const MAX_LOGICAL = 9;

	it("a CONTINUATION on the same runtime neither renews nor multiplies the entitlement", async () => {
		const model = new ScriptedModel(
			Array.from({ length: 40 }, (_unused, index) => inspectStep(index)),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		const runtime = buildRuntime({
			model,
			envelope,
			auxiliaryInference: true,
		});

		const first = await runtime.run("go");
		const afterFirst = envelope.snapshot().logicalRequests;

		// The continuation is an ORDINARY governed entry point: it must be
		// refused without a single further dispatch.
		const second = await runtime.run("go");
		const afterSecond = envelope.snapshot();

		expect(first.status).toBe("failed");
		expect(second.status).toBe("failed");
		expect(afterFirst).toBe(MAX_LOGICAL);
		expect(afterSecond.logicalRequests).toBe(MAX_LOGICAL);
		// No silent multiplication: the dispatch count never grew.
		expect(model.requests).toHaveLength(MAX_LOGICAL);
		expect(model.selectionRequests).toHaveLength(0);
		// The refusal is recorded, so it is not an accidental no-op.
		expect(afterSecond.denialCount).toBeGreaterThan(0);
	});

	it("a RECREATED runtime over the same envelope inherits the consumed entitlement", async () => {
		const firstModel = new ScriptedModel(
			Array.from({ length: 40 }, (_unused, index) => inspectStep(index)),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		await buildRuntime({
			model: firstModel,
			envelope,
			auxiliaryInference: true,
		}).run("go");

		// Runtime recreation is the incumbent same-task path: it receives the
		// SAME envelope, so it starts from the preserved consumption.
		const secondModel = new ScriptedModel(
			Array.from({ length: 40 }, (_unused, index) => inspectStep(index)),
		);
		const recreated = buildRuntime({
			model: secondModel,
			envelope,
			auxiliaryInference: true,
		});
		const result = await recreated.run("go");

		expect(result.status).toBe("failed");
		expect(secondModel.requests).toHaveLength(0);
		expect(secondModel.selectionRequests).toHaveLength(0);
		expect(envelope.snapshot().logicalRequests).toBe(MAX_LOGICAL);
	});

	it("an operator extension raises ONLY the ceiling and never the consumed count", async () => {
		const model = new ScriptedModel(
			Array.from({ length: 40 }, (_unused, index) => inspectStep(index)),
		);
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: MAX_LOGICAL,
		});
		await buildRuntime({
			model,
			envelope,
			auxiliaryInference: true,
		}).run("go");

		const consumedBefore = envelope.snapshot().logicalRequests;
		envelope.authorizeOperatorLimits({ maxLogicalRequests: MAX_LOGICAL + 2 });

		expect(consumedBefore).toBe(MAX_LOGICAL);
		expect(envelope.snapshot().logicalRequests).toBe(consumedBefore);
		expect(envelope.grantState().allocated).toBe(MAX_LOGICAL + 2);
		expect(envelope.grantState().authorized).toBe(MAX_LOGICAL + 2);
		// The inherited invariant still holds after the extension.
		expect(envelope.grantState().consumed).toBeLessThanOrEqual(
			envelope.grantState().allocated ?? 0,
		);
	});
});
