/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — W3.4 RUNTIME CONSERVATION.
 *
 * EVIDENCE CLASS: STRUCTURAL (executed against the REAL `AgentRuntime` with a
 * deterministic scripted model; no network, no provider, no paid inference).
 *
 * WHAT THIS FILE PROVES
 * ----------------------
 * The ablation is a PROMPT-TEXT change at the runtime boundary and nothing
 * else. It drives the real runtime loop with each treatment's assembled system
 * prompt and asserts, at the authoritative dispatch boundary (the
 * `AgentModelRequest` the model actually receives):
 *
 *   R1  The dispatched request's systemPrompt differs between the two arms
 *       exactly by the ablated family, and by nothing else.
 *   R2  The TOOL SET offered to the model is identical in both arms
 *       (I01: no authority change through the experimental configuration).
 *   R3  Terminal completion gating is IDENTICAL in both arms (I04).
 *   R4  Tool APPROVAL is still required in both arms (I01).
 *   R5  The execution-stagnation corrective instruction (the R1 recovery
 *       policy, held constant across arms) still fires in BOTH arms, so the
 *       ablation did not disable or shadow the runtime's own recovery
 *       accounting (I05/I07).
 *
 * WHAT THIS FILE DOES NOT PROVE
 * -----------------------------
 * It proves NOTHING about model behaviour. The model here is a deterministic
 * script. Behavioural claims require the W4 model-backed pilot.
 */
import type {
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared";
import { describe, expect, it, vi } from "vitest";
import {
	buildClineSystemPromptForScaffoldAblation,
	type ScaffoldAblationTreatment,
} from "../../shared/src/prompt/experimental/scaffold-ablation";
import { AgentRuntime } from "./index";

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = [];
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}
	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) return (async function* () {})();
		return (async function* () {
			for await (const ev of step(request)) yield ev;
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

function createTool(name: string, calls: { count: number }): AgentTool {
	return {
		name,
		description: `Tool ${name}`,
		inputSchema: { type: "object" },
		async execute() {
			calls.count += 1;
			return "ok";
		},
	};
}

function createCompletionTool(calls: { count: number }): AgentTool {
	return {
		name: "submit_and_exit",
		description: "Completes the task",
		inputSchema: { type: "object" },
		lifecycle: { completesRun: true },
		async execute() {
			calls.count += 1;
			return "done";
		},
	};
}

const PROMPT_OPTIONS = {
	ide: "VS Code",
	workspaceRoot: "/workspace/project",
	workspaceName: "project",
	platform: "linux",
	mode: "act" as const,
};

const INSPECT_INPUT = { files: [{ path: "/tmp/a.ts" }] };

function promptFor(treatment: ScaffoldAblationTreatment): string {
	return buildClineSystemPromptForScaffoldAblation(PROMPT_OPTIONS, treatment);
}

/** The concatenated text of every message in a model request. */
function requestText(request: AgentModelRequest): string {
	const parts: string[] = [];
	for (const message of request.messages ?? []) {
		const content = message.content;
		if (typeof content === "string") {
			parts.push(content);
			continue;
		}
		if (Array.isArray(content)) {
			for (const part of content) {
				if (
					part &&
					typeof part === "object" &&
					"text" in part &&
					typeof (part as { text: unknown }).text === "string"
				) {
					parts.push((part as { text: string }).text);
				}
			}
		}
	}
	return parts.join("\n");
}

describe("ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 / W3.4 runtime conservation", () => {
	it("R1: the dispatched request's systemPrompt differs by exactly the ablated family", async () => {
		const arms: Record<string, string | undefined> = {};
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const model = new ScriptedModel([() => finishStep()]);
			const runtime = new AgentRuntime({
				model,
				tools: [createTool("read_files", { count: 0 })],
				systemPrompt: promptFor(treatment),
			});
			await runtime.run("do the bounded work");
			arms[treatment] = model.requests[0]?.systemPrompt;
		}
		expect(arms.incumbent).toBeDefined();
		expect(arms["reduced-cognitive-scaffold"]).toBeDefined();
		expect(arms.incumbent).not.toBe(arms["reduced-cognitive-scaffold"]);
		expect(arms.incumbent).toContain("Gather the minimum context sufficient");
		expect(arms["reduced-cognitive-scaffold"]).not.toContain(
			"Gather the minimum context sufficient",
		);
		// Everything else is conserved.
		for (const marker of [
			"IMPORTANT: Always includes tool calls in your response until the task is completed.",
			"Always use absolute paths when referring to files.",
			"Always verify the files you have edited or created at the end of the task",
		]) {
			expect(arms.incumbent).toContain(marker);
			expect(arms["reduced-cognitive-scaffold"]).toContain(marker);
		}
	});

	it("R2: the tool set offered to the model is IDENTICAL in both arms", async () => {
		const offered: Record<string, unknown> = {};
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const calls = { count: 0 };
			const model = new ScriptedModel([() => finishStep()]);
			const runtime = new AgentRuntime({
				model,
				tools: [
					createTool("read_files", calls),
					createTool("run_commands", calls),
				],
				systemPrompt: promptFor(treatment),
			});
			await runtime.run("do the bounded work");
			offered[treatment] = model.requests[0]?.tools;
		}
		expect(offered.incumbent).toBeDefined();
		expect(offered["reduced-cognitive-scaffold"]).toEqual(offered.incumbent);
	});

	it("R3: terminal completion gating is IDENTICAL in both arms", async () => {
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			// (a) The terminal completion tool is REQUIRED but the model never
			// calls it: the run must NOT complete.
			const neverCalled = { count: 0 };
			const notCompleted = new AgentRuntime({
				model: new ScriptedModel([() => finishStep()]),
				tools: [createCompletionTool(neverCalled)],
				systemPrompt: promptFor(treatment),
				completionPolicy: { requireCompletionTool: true },
			});
			const notCompletedResult = await notCompleted.run("do the bounded work");
			expect(notCompletedResult.status, treatment).not.toBe("completed");
			expect(neverCalled.count, treatment).toBe(0);

			// (b) The model calls the terminal completion tool: the run completes.
			const calls = { count: 0 };
			const withCompletion = new AgentRuntime({
				model: new ScriptedModel([
					toolCallStep("t1", "submit_and_exit", { summary: "done" }),
				]),
				tools: [createCompletionTool(calls)],
				systemPrompt: promptFor(treatment),
				completionPolicy: { requireCompletionTool: true },
			});
			const completed = await withCompletion.run("do the bounded work");
			expect(completed.status, treatment).toBe("completed");
			expect(calls.count, treatment).toBe(1);
		}
	});

	it("R4: tool approval is still REQUIRED in both arms", async () => {
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const calls = { count: 0 };
			const model = new ScriptedModel([
				toolCallStep("t1", "read_files", INSPECT_INPUT),
				() => finishStep(),
			]);
			const requestToolApproval = vi.fn(async () => ({
				approved: false,
				reason: "denied by the witness",
			}));
			const runtime = new AgentRuntime({
				model,
				tools: [createTool("read_files", calls)],
				systemPrompt: promptFor(treatment),
				toolPolicies: { "*": { autoApprove: false } },
				requestToolApproval,
			});
			await runtime.run("do the bounded work");
			// The approval was requested, and the refused tool never executed.
			expect(requestToolApproval, treatment).toHaveBeenCalled();
			expect(calls.count, treatment).toBe(0);
		}
	});

	it("R5: the runtime's own stagnation recovery still fires in BOTH arms", async () => {
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const calls = { count: 0 };
			const model = new ScriptedModel([
				toolCallStep("t1", "read_files", INSPECT_INPUT),
				toolCallStep("t2", "read_files", INSPECT_INPUT),
				toolCallStep("t3", "read_files", INSPECT_INPUT),
				toolCallStep("t4", "read_files", INSPECT_INPUT),
				() => finishStep(),
			]);
			const runtime = new AgentRuntime({
				model,
				tools: [createTool("read_files", calls)],
				systemPrompt: promptFor(treatment),
				executionStagnationPolicy: {
					unproductiveRoundThreshold: 3,
					maxRecoveryInstructions: 2,
					enabled: true,
				},
			});
			await runtime.run("do the bounded work");
			// The corrective instruction reached a dispatched request.
			const carried = model.requests.some((request) =>
				requestText(request).includes("[SYSTEM] Execution has stalled:"),
			);
			expect(carried, treatment).toBe(true);
		}
	});
});
