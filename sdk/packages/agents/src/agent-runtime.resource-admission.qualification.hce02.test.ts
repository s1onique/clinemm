/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02) — W4 qualification.
 *
 * Exercises the REAL production `AgentRuntime` turn loop with deterministic
 * scripted models. ZERO paid provider requests. The invariant under test is
 * "zero unauthorized inference after exhaustion".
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

const toolCall = (i: number): (() => AgentModelEvent[]) => () => [
	{
		type: "tool-call-delta",
		toolCallId: `c${i}`,
		toolName: "echo",
		inputText: JSON.stringify({ text: `s${i}` }),
	},
	{ type: "finish", reason: "tool-calls" },
];

const stop = (): AgentModelEvent[] => [
	{ type: "text-delta", text: "done" },
	{ type: "finish", reason: "stop" },
];

/** A model that issues `n` tool-call turns, then stops. */
function toolLoopModel(n: number): ScriptedModel {
	return new ScriptedModel([
		...Array.from({ length: n }, (_, i) => toolCall(i)),
		stop,
	]);
}

describe("W4.1 — logical admission invariants (real loop)", () => {
	it("limit = 0 admits zero logical operations", async () => {
		const model = toolLoopModel(5);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 0 },
		} as never).run("go");
		expect(model.requests).toHaveLength(0);
		expect(r.status).toBe("failed");
	});

	it("limit = 1 admits exactly one logical operation", async () => {
		const model = toolLoopModel(5);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 1 },
		} as never).run("go");
		expect(model.requests).toHaveLength(1);
		expect(r.status).toBe("failed");
	});

	it("limit = N admits no more than N", async () => {
		for (const n of [1, 16, 64, 256]) {
			const model = toolLoopModel(n + 4);
			const r = await new AgentRuntime({
				model,
				tools: [echoTool()],
				resourceLimits: { maxLogicalRequests: n },
			} as never).run("go");
			expect(model.requests).toHaveLength(n);
			expect(r.status).toBe("failed");
		}
	}, 60_000);

	it("concurrent competing admissions never oversubscribe", async () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 3 });
		const decisions = await Promise.all(
			Array.from({ length: 10 }, () =>
				Promise.resolve().then(() => env.admitLogicalRequest()),
			),
		);
		expect(decisions.filter((d) => d.ok)).toHaveLength(3);
		expect(env.snapshot().logicalRequests).toBe(3);
	});

	it("a denied operation never invokes the provider", async () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const model = toolLoopModel(5);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceBudget: env,
		} as never).run("go");
		// 1 admitted then denied; the denied 2nd turn never dispatched.
		expect(model.requests).toHaveLength(1);
		expect(r.status).toBe("failed");
	});
});

describe("W4.5 — ablation: DEFAULT OFFs conserve incumbent behavior; the repair is necessary", () => {
	it("DEFAULT OFF (no limits) keeps prior unbounded behavior", async () => {
		const model = toolLoopModel(25);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
		}).run("go");
		expect(model.requests).toHaveLength(26);
		expect(r.status).toBe("completed");
	});
});

describe("W4.2 — ownership and lifetime conservation", () => {
	it("same-task runtime recreation does not replenish the budget", async () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });
		const m1 = toolLoopModel(5);
		await new AgentRuntime({
			model: m1,
			tools: [echoTool()],
			resourceBudget: env,
		} as never).run("go");
		expect(m1.requests).toHaveLength(2);
		// A NEW runtime for the SAME task shares the SAME envelope.
		const m2 = toolLoopModel(5);
		const r2 = await new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			resourceBudget: env,
		} as never).run("go");
		expect(m2.requests).toHaveLength(0);
		expect(r2.status).toBe("failed");
	});

	it("same-task restore() (epoch reset) does not replenish the budget", async () => {
		const model = new ScriptedModel([
			toolCall(0),
			toolCall(1),
			toolCall(2),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 1 },
		} as never);
		await runtime.run("go");
		expect(model.requests).toHaveLength(1);
		runtime.restore([]);
		const before = model.requests.length;
		await runtime.run("again");
		expect(model.requests).toHaveLength(before);
	});

	it("a new independent task receives its own fresh envelope", async () => {
		const exhausted = new ResourceAdmissionEnvelope({ maxLogicalRequests: 0 });
		const m1 = toolLoopModel(2);
		await new AgentRuntime({
			model: m1,
			tools: [echoTool()],
			resourceBudget: exhausted,
		} as never).run("go");
		expect(m1.requests).toHaveLength(0);
		// A different task with a different envelope is authorized independently.
		const m2 = toolLoopModel(2);
		const r2 = await new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 5 },
		} as never).run("go");
		expect(m2.requests).toHaveLength(3); // 2 tool turns + stop
		expect(r2.status).toBe("completed");
	});

	it("autonomous continuation (repeated run) shares one task budget", async () => {
		const model = new ScriptedModel([
			toolCall(0),
			toolCall(1),
			toolCall(2),
			toolCall(3),
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 2 },
		} as never);
		await runtime.run("go"); // continuation 1: 2 admitted then denied
		await runtime.run("continue"); // continuation 2: denied immediately
		expect(model.requests).toHaveLength(2);
	});
});

describe("W4.3 — retry and provider-error matrix (real loop)", () => {
	it("temporary throttle is retried within an authorized attempt budget", async () => {
		const model = new ScriptedModel([
			() => [
				{ type: "finish", reason: "error", error: "rate limit exceeded", errorClass: "unknown", errorRetryable: true },
			],
			() => [{ type: "text-delta", text: "ok" }, { type: "finish", reason: "stop" }],
		]);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxPhysicalAttempts: 3 },
		} as never).run("go");
		expect(model.requests).toHaveLength(2);
		expect(r.status).toBe("completed");
	}, 15_000);

	it("physical budget exhaustion stops further dispatch", async () => {
		const model = new ScriptedModel(
			Array.from({ length: 6 }, () => () => [
				{ type: "finish", reason: "error", error: "503 unavailable", errorClass: "unknown", errorRetryable: true },
			]),
		);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxPhysicalAttempts: 1 },
		} as never).run("go");
		expect(model.requests).toHaveLength(1);
		expect(r.status).toBe("failed");
	}, 15_000);

	it("provider quota exhaustion is NOT retried and blocks further admission", async () => {
		const model = new ScriptedModel([
			() => [
				{ type: "finish", reason: "error", error: "insufficient_quota", errorClass: "unknown", errorRetryable: true },
			],
			() => [{ type: "text-delta", text: "ok" }, { type: "finish", reason: "stop" }],
		]);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 10 },
		} as never);
		const r = await runtime.run("go");
		// 1 dispatch only: quota is not retried despite errorRetryable=true.
		expect(model.requests).toHaveLength(1);
		expect(r.status).toBe("failed");
		// Unchanged conditions: a further continuation dispatches nothing.
		await runtime.run("continue");
		expect(model.requests).toHaveLength(1);
	}, 15_000);

	it("operator cancellation semantics are preserved under a limit", async () => {
		// The model streams, then waits on the request abort signal; the test
		// aborts the run mid-stream. A configured limit must not change that the
		// termination is a truthful cancellation (status "aborted"), and the one
		// admitted+dispatched operation stays counted.
		let started: () => void = () => undefined;
		const startedP = new Promise<void>((resolve) => {
			started = resolve;
		});
		const model = new ScriptedModel([
			() => [
				{ type: "text-delta", text: "partial" },
				{ type: "finish", reason: "aborted" },
			],
		]);
		// Replace the single step with an abort-aware generator.
		const runtime = new AgentRuntime({
			model: {
				requests: model.requests,
				async stream(request: AgentModelRequest) {
					model.requests.push(request);
					return (async function* () {
						yield { type: "text-delta", text: "partial" } as AgentModelEvent;
						await new Promise<void>((resolve) => {
							request.signal?.addEventListener("abort", () => resolve(), {
								once: true,
							});
							started();
						});
						yield { type: "finish", reason: "aborted" } as AgentModelEvent;
					})();
				},
			},
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 5 },
		} as never);
		const runP = runtime.run("go");
		await startedP;
		runtime.abort("operator cancel", "operator");
		const r = await runP;
		expect(r.status).toBe("aborted");
		expect(model.requests).toHaveLength(1);
	});
});

describe("W4.4 — exhaustion conservation and explicit recovery authorization", () => {
	it("resource exhaustion fails truthfully without manufacturing completion", async () => {
		const model = toolLoopModel(5);
		const r = await new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 1 },
		} as never).run("go");
		expect(r.status).toBe("failed");
		expect(r.error).toBeDefined();
		// The admitted operation's message is retained (no fabricated success,
		// no discarded evidence), and the run did not report "completed".
		expect(r.status).not.toBe("completed");
		expect(r.messages.length).toBeGreaterThan(0);
	});

	it("explicit operator reauthorization is CUMULATIVE for the same task", async () => {
		const envelope = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		const m1 = toolLoopModel(5);
		await new AgentRuntime({
			model: m1,
			tools: [echoTool()],
			resourceBudget: envelope,
		} as never).run("go");
		expect(m1.requests).toHaveLength(1);
		// The operator extends the SAME task's ceiling to the cumulative 3.
		// Previously consumed counts are NOT reset and no fresh allowance is
		// minted: only the remaining 2 of the cumulative 3 are authorized.
		envelope.authorizeOperatorLimits({ maxLogicalRequests: 3 });
		expect(envelope.snapshot().logicalRequests).toBe(1);
		const m2 = toolLoopModel(5);
		await new AgentRuntime({
			model: m2,
			tools: [echoTool()],
			resourceBudget: envelope,
		} as never).run("go");
		expect(m2.requests).toHaveLength(2);
		expect(envelope.snapshot().logicalRequests).toBe(3);
		expect(m1.requests.length + m2.requests.length).toBe(3);
	});

	it("an ordinary continuation does NOT silently replenish an exhausted budget", async () => {
		const model = toolLoopModel(5);
		const runtime = new AgentRuntime({
			model,
			tools: [echoTool()],
			resourceLimits: { maxLogicalRequests: 1 },
		} as never);
		await runtime.run("go");
		expect(model.requests).toHaveLength(1);
		// Repeated unchanged continuations produce ZERO further dispatches.
		for (let i = 0; i < 3; i += 1) {
			await runtime.run("retry");
		}
		expect(model.requests).toHaveLength(1);
	});
});
