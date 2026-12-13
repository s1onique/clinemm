/**
 * ACT-CLINEMM-ASYNC-OBSERVATION-PRODUCTIVITY-01 — AMENDMENT A2 / W2.
 *
 * OBSERVATION FAILURE ISOLATION at the receipt boundary.
 *
 * THE QUESTION
 * ------------
 * The A2 receipt is read by the runtime immediately after a tool call
 * resolves. That read is an OBSERVATION. Can a FAILING observation affect
 * ordinary tool-result delivery — i.e. can a throw from the producer binding
 * abort the tool result and the run that carries it?
 *
 * WHAT THIS FILE PINS
 * -------------------
 *   1. ordinary tool-result delivery completes even when the observation
 *      callback throws (delivery is not a function of the observation);
 *   2. a failed observation grants NO awaiting authority (`undefined` is
 *      "not established", never a credit);
 *   3. a MISSING binding is the same class: no credit, no effect.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The real `AgentRuntime` dispatch,
 * the real observation boundary and the real registration binding are
 * exercised; the model is a deterministic scripted double and the tool is a
 * scripted double whose producer binding throws on demand.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { withDelegatedWaitObservationProducer } from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			return (async function* () {})();
		}
		const events = step();
		return (async function* () {
			for (const ev of events) yield ev;
		})();
	}
}

function toolCallStep(
	toolCallId: string,
	toolName: string,
	input: unknown,
): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

const POLICY = {
	unproductiveRoundThreshold: 2,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
} as const;

const JOB_ID = "job_w2_observation";

/** The production `command_status` result shape for a still-running job. */
function productionStatusRunning(): unknown {
	return [
		{
			ok: true,
			jobId: JOB_ID,
			state: "running",
			elapsedMs: 30_000,
			deadlineRemainingMs: 570_000,
			stdout: "",
			stderr: "",
			outputTruncated: false,
		},
	];
}

/**
 * A `command_status`-shaped tool whose producer binding THROWS when the
 * runtime asks for the receipt. The executor itself succeeds and returns the
 * truthful production shape, so ONLY the observation fails.
 */
function createThrowingObservationTool(mode: "throws" | "absent"): AgentTool {
	const tool = {
		name: "command_status",
		description: "Inspects the state of a long-running command",
		inputSchema: { type: "object" },
		async execute() {
			return productionStatusRunning();
		},
	} as unknown as AgentTool;
	if (mode === "absent") {
		return tool;
	}
	return withDelegatedWaitObservationProducer(tool, {
		takeDelegatedWaitObservation() {
			throw new Error("observation callback failed");
		},
	}) as AgentTool;
}

function roundObservations(runtime: AgentRuntime) {
	return (runtime.executionStagnationDecisionSnapshot()?.records ?? []).filter(
		(record) => record.kind === "round_observation",
	);
}

/**
 * F79 — MODEL-FACING DELIVERY.
 *
 * Runtime completion alone does not establish that the SUCCESSFUL tool
 * result was actually handed to the model. This projects every tool-result
 * part carried by the supplied requests, so the witnesses can assert the
 * exact delivered identity and output instead of only capturing requests.
 */
function toolResultDeliveries(requests: readonly AgentModelRequest[]) {
	const deliveries: Array<{
		toolCallId: string;
		toolName: string;
		output: unknown;
		isError: boolean | undefined;
	}> = [];
	for (const request of requests) {
		for (const message of request.messages) {
			for (const part of message.content) {
				if (part.type === "tool-result") {
					deliveries.push({
						toolCallId: part.toolCallId,
						toolName: part.toolName,
						output: part.output,
						isError: part.isError,
					});
				}
			}
		}
	}
	return deliveries;
}

/**
 * Assert the SUBSEQUENT model request (the one after the tool turn) carries
 * this invocation's successful tool result verbatim.
 */
function expectExactToolResultDelivery(requests: readonly AgentModelRequest[]) {
	// The first request is the prompt the tool call came from: it cannot
	// already carry the result, so delivery is observed where it happens.
	expect(requests.length).toBeGreaterThanOrEqual(2);
	expect(toolResultDeliveries(requests.slice(0, 1))).toHaveLength(0);
	const delivered = toolResultDeliveries(requests.slice(1));
	expect(delivered).toHaveLength(1);
	expect(delivered[0].toolCallId).toBe("call_w2");
	expect(delivered[0].toolName).toBe("command_status");
	// EXACT OUTPUT: the successful production running snapshot, unmodified.
	expect(delivered[0].output).toEqual(productionStatusRunning());
	expect(delivered[0].isError).not.toBe(true);
}

async function runOneObservation(mode: "throws" | "absent") {
	const model = new ScriptedModel([
		toolCallStep("call_w2", "command_status", { jobId: JOB_ID, waitMs: 300 }),
		() => finishStep(),
	]);
	const runtime = new AgentRuntime({
		model,
		tools: [createThrowingObservationTool(mode)],
		executionStagnationPolicy: { ...POLICY },
	});
	const outcome = await runtime.run("observe a launched job").then(
		(result) => ({
			status: result.status as string,
			error: undefined as string | undefined,
		}),
		(error: unknown) => ({
			status: "threw" as string,
			error: (error as Error)?.message,
		}),
	);
	return {
		outcome,
		rounds: roundObservations(runtime),
		requests: model.requests,
	};
}

describe("A2/W2 — a failing observation cannot affect tool-result delivery", () => {
	it("W2-1: a THROWING observation callback leaves ordinary delivery and grants no awaiting authority", async () => {
		const { outcome, rounds, requests } = await runOneObservation("throws");

		// DELIVERY IS CONSERVED: the run completes despite the failing
		// observation. (A throw from the observation must not become a
		// control-plane failure of the tool call.)
		expect(outcome).toEqual({ status: "completed", error: undefined });
		// F79 — AND THE RESULT IS ACTUALLY DELIVERED: the subsequent model
		// request carries this invocation's exact successful tool result, so
		// continuation is established as delivery, not just as completion.
		expectExactToolResultDelivery(requests);
		// AND NOTHING IS GRANTED: a failed observation is "not established".
		expect(rounds).toHaveLength(1);
		expect(rounds[0].productivity).not.toBe("awaiting");
		expect(rounds[0].progressAccepted).not.toBe(true);
	});

	it("W2-2: a MISSING binding is the same class — no credit, no effect on delivery", async () => {
		const { outcome, rounds, requests } = await runOneObservation("absent");

		expect(outcome).toEqual({ status: "completed", error: undefined });
		// F79 — the same exact delivery assertion for the absent binding.
		expectExactToolResultDelivery(requests);
		expect(rounds).toHaveLength(1);
		expect(rounds[0].productivity).not.toBe("awaiting");
		expect(rounds[0].progressAccepted).not.toBe(true);
	});
});
