/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W0).
 *
 * Production-seam witness for TASK RESOURCE OWNERSHIP.
 *
 * The envelope is NOT constructed by this test. It is obtained from the real
 * task-authority owner (`TaskResourceBudgetAuthority`, the class
 * `LocalRuntimeHost` uses to own one budget per session id) and reaches the
 * runtime through the real production config builder
 * (`createAgentRuntimeConfig`) and the real `createAgentRuntime` factory.
 *
 * ZERO provider requests: every model is a deterministic script.
 */

import { createAgentRuntime } from "@cline/agents";
import type {
	AgentConfig,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import { createAgentRuntimeConfig } from "../config/agent-runtime-config-builder";
import { TaskResourceBudgetAuthority } from "./task-resource-budget-authority";

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly turns: Array<() => Iterable<AgentModelEvent>>,
	) {}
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

const echoTool = (): AgentTool<unknown, unknown> => ({
	name: "echo",
	description: "Echo",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: (input as { text: string }).text };
	},
});

/** A complete AgentConfig carrying the operator limits and the owner envelope. */
function taskConfig(overrides: Partial<AgentConfig>): AgentConfig {
	return {
		providerId: "test",
		modelId: "test",
		systemPrompt: "test",
		tools: [],
		...overrides,
	};
}

const toolCall = (i: number) => () => [
	{
		type: "tool-call-delta" as const,
		toolCallId: `c${i}`,
		toolName: "echo",
		inputText: JSON.stringify({ text: `s${i}` }),
	},
	{ type: "finish" as const, reason: "tool-calls" as const },
];

/** A model that keeps asking for another turn (`n` tool-call turns). */
function loopingModel(n: number): ScriptedModel {
	return new ScriptedModel(Array.from({ length: n }, (_, i) => toolCall(i)));
}

/**
 * Build a runtime the SAME way the host does: a task-owned `AgentConfig`
 * carrying the owner-issued envelope, through the real config builder and the
 * real runtime factory.
 */
function buildHostRuntime(
	model: AgentModel,
	agentConfig: AgentConfig,
	sessionId: string,
) {
	const config = createAgentRuntimeConfig({
		agentConfig,
		sessionId,
		agentId: `agent-${sessionId}`,
		model,
		tools: [echoTool()],
	});
	return createAgentRuntime(config);
}

describe("W0 — task-owner budget conservation through the real construction path", () => {
	it("a NEW task receives an independent envelope; a recreated task keeps its own", async () => {
		const owner = new TaskResourceBudgetAuthority();
		const limits = { maxLogicalRequests: 2 };

		// Task A: first construction creates the task's envelope.
		const taskAConfig: AgentConfig = taskConfig({
			resourceLimits: limits,
			resourceBudget: owner.acquire("task-A", limits),
		});
		expect(taskAConfig.resourceBudget).toBeDefined();
		const modelA = loopingModel(10);
		const resultA = await buildHostRuntime(modelA, taskAConfig, "task-A").run(
			"go",
		);
		expect(modelA.requests).toHaveLength(2);
		expect(resultA.status).toBe("failed");

		// SAME task, recreated runtime: the owner hands back the SAME envelope,
		// so consumed authorization is conserved (0 new dispatches).
		const recreation = owner.acquire("task-A", limits);
		expect(recreation).toBe(taskAConfig.resourceBudget);
		expect(recreation?.snapshot().logicalRequests).toBe(2);
		const modelA2 = loopingModel(10);
		const resultA2 = await buildHostRuntime(
			modelA2,
			{ ...taskAConfig, resourceBudget: recreation },
			"task-A",
		).run("continue");
		expect(modelA2.requests).toHaveLength(0);
		expect(resultA2.status).toBe("failed");

		// A DIFFERENT task is independent of task A's exhausted envelope.
		const taskBConfig: AgentConfig = taskConfig({
			resourceLimits: limits,
			resourceBudget: owner.acquire("task-B", limits),
		});
		expect(taskBConfig.resourceBudget).not.toBe(taskAConfig.resourceBudget);
		const modelB = loopingModel(10);
		const resultB = await buildHostRuntime(modelB, taskBConfig, "task-B").run(
			"go",
		);
		expect(modelB.requests).toHaveLength(2);
		expect(resultB.status).toBe("failed");
	});

	it("a restart with unavailable accounting requires EXPLICIT operator authorization", async () => {
		const limits = { maxLogicalRequests: 3 };
		// A fresh owner models a restarted process: no in-process accounting
		// exists for the resumed, previously budgeted task.
		const restartedOwner = new TaskResourceBudgetAuthority();
		const budget = restartedOwner.acquire("task-A", limits, {
			restored: true,
		});
		expect(budget?.requiresOperatorAuthorization).toBe(true);
		const agentConfig: AgentConfig = taskConfig({
			resourceLimits: limits,
			resourceBudget: budget,
		});

		// No inference is authorized before the operator authorizes.
		const model = loopingModel(10);
		const denied = await buildHostRuntime(model, agentConfig, "task-A").run(
			"resume",
		);
		expect(model.requests).toHaveLength(0);
		expect(denied.status).toBe("failed");

		// The OPERATOR (not the model) authorizes a bounded allowance.
		budget?.authorizeAfterRestartAccountingLoss(limits);
		expect(budget?.requiresOperatorAuthorization).toBe(false);
		const model2 = loopingModel(10);
		await buildHostRuntime(model2, agentConfig, "task-A").run("resume");
		expect(model2.requests).toHaveLength(3);
	});

	it("DEFAULT OFF: with no operator limits the owner issues no envelope", async () => {
		const owner = new TaskResourceBudgetAuthority();
		expect(owner.acquire("task-A", undefined)).toBeUndefined();
		const agentConfig: AgentConfig = taskConfig({
			resourceBudget: owner.acquire("task-A", undefined),
		});
		const model = new ScriptedModel([
			...Array.from({ length: 3 }, (_, i) => toolCall(i)),
			() => [
				{ type: "text-delta" as const, text: "done" },
				{ type: "finish" as const, reason: "stop" as const },
			],
		]);
		const result = await buildHostRuntime(model, agentConfig, "task-A").run("go");
		expect(model.requests).toHaveLength(4);
		expect(result.status).toBe("completed");
	});
});
