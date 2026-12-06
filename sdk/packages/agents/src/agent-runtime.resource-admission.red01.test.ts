/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02) — W1/W2 RED witness.
 *
 * These are the EXACT failing witnesses preserved for the "resource admission
 * containment" defect. They exercise the REAL production `AgentRuntime` turn
 * loop against a deterministic scripted model (ZERO paid provider requests).
 *
 * THE DEFECT (RED, pre-repair):
 *   There is no task-scoped, operator-authorizable resource-admission envelope.
 *   - A model that keeps issuing tool calls is admitted once per iteration with
 *     no cap: the production config carries `maxIterations: undefined`, so the
 *     only existing bound is "unbounded".
 *   - A transient provider error re-issues the whole turn up to
 *     PROVIDER_ERROR_MAX_RETRIES with no attempt budget.
 *   An operator who authorizes `maxLogicalRequests: N` / `maxPhysicalAttempts: N`
 *   cannot stop the runtime: the field is ignored and the runtime over-admits.
 *
 * WHY THIS FILE EXPECTS THE REPAIRED BEHAVIOR (so it FAILS before the repair):
 *   Each test configures a `resourceLimits` envelope on the runtime config. On
 *   UNREPAIRED code that field is ignored, so admission proceeds without bound
 *   and the bounded assertions fail — the executable counterexample. After the
 *   W3 repair, the same assertions hold (GREEN). This is the ablation witness for
 *   W4.5.
 */

import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { AgentRuntime } from "./index";

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];

	constructor(
		private readonly steps: Array<
			(
				request: AgentModelRequest,
			) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			// Never reached once admission is bounded correctly: the runtime must
			// stop requesting before the script is exhausted.
			throw new Error(
				`UNCONTROLLED ADMISSION: scripted model received request #${this.requests.length}`,
			);
		}
		return toAsyncIterable(step(request));
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event;
	}
}

const createEchoTool = (): AgentTool<{ text: string }, { echoed: string }> => ({
	name: "echo",
	description: "Echo input text",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: input.text };
	},
});

/** A never-completing tool-call turn: the model keeps asking for another step. */
function toolCallStep(index: number): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: `call_${index}`,
			toolName: "echo",
			inputText: JSON.stringify({ text: `step ${index}` }),
		},
		{ type: "finish", reason: "tool-calls" },
	];
}

function finalStopStep(): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	];
}

describe("HCE-02 W1 — uncontrolled logical-request admission (RED)", () => {
	it("bounds logical model requests to an operator-authorized ceiling", async () => {
		// 25 tool-call turns then a stop: on unrepaired code every one of the 26
		// logical requests is admitted (no ceiling). With a ceiling of 3 the
		// runtime may admit at most 3 and must then fail closed without invoking
		// the provider again.
		const steps = [
			...Array.from({ length: 25 }, (_, i) => toolCallStep(i)),
			finalStopStep(),
		];
		const model = new ScriptedModel(steps);
		const runtime = new AgentRuntime({
			model,
			tools: [createEchoTool()],
			// Test-only admission policy witness. Ignored on unrepaired code.
			resourceLimits: { maxLogicalRequests: 3 },
		} as unknown as ConstructorParameters<typeof AgentRuntime>[0]);

		const result = await runtime.run("Start");

		// THE RED: an operator-authorized ceiling of 3 must cap logical admission.
		expect(model.requests.length).toBeLessThanOrEqual(3);
		expect(model.requests.length).toBe(3);
		// The over-budget run must NOT report success.
		expect(result.status).toBe("failed");
	});
});

describe("HCE-02 W1 — uncontrolled physical-attempt (retry) amplification (RED)", () => {
	it("bounds provider-facing retry dispatch attempts to an authorized ceiling", async () => {
		// A turn that always fails with a retryable provider error: on unrepaired
		// code the agent-level retry re-issues the turn PROVIDER_ERROR_MAX_RETRIES
		// (3) times beyond the first, i.e. 4 physical dispatches, with no attempt
		// budget. With maxPhysicalAttempts = 1 the runtime may dispatch exactly
		// once and must surface a truthful failure instead of retrying.
		// Each step is a turn that fails with a retryable provider error via the
		// real finish-event path the loop's `withProviderErrorRetry` consults.
		const model = new ScriptedModel(
			Array.from({ length: 8 }, () => () => [
				{
					type: "finish",
					reason: "error",
					error: "upstream temporarily unavailable",
					errorClass: "unknown",
					errorRetryable: true,
				},
			]),
		);
		const runtime = new AgentRuntime({
			model,
			tools: [createEchoTool()],
			resourceLimits: { maxPhysicalAttempts: 1 },
		} as unknown as ConstructorParameters<typeof AgentRuntime>[0]);

		const result = await runtime.run("Start");

		// THE RED: one authorized physical attempt means one dispatch, not four.
		expect(model.requests.length).toBe(1);
		expect(result.status).toBe("failed");
		// Pre-repair, the retry backoff (1s + 2s + 4s) must be allowed to elapse
		// so the over-admission is observed as 4 dispatches, not a bare timeout.
	}, 15_000);
});

/**
 * A structured, transient provider error, shaped like the AI SDK's `APICallError`
 * (status + isRetryable). The runtime's `isRetryableProviderErrorTurn` treats it
 * as retryable; the repair must still bound the dispatch count.
 */
function retryableProviderError(): Error {
	const error = new Error("upstream temporarily unavailable") as Error & {
		status: number;
		statusCode: number;
		isRetryable: boolean;
	};
	error.status = 503;
	error.statusCode = 503;
	error.isRetryable = true;
	return error;
}

// Keep the imported types referenced for lint/typecheck clarity.
export type _Hce02RedTypes = [AgentMessage, AgentTool];
