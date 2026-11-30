/**
 * ACT-CLINEMM-R2-TWL-RUNTIME-SCHEDULING-AUTHORITY-01 — W1.A / W1.B.
 *
 * COMPLETION-AUTHORITY COMPOSITION AT THE EXISTING RUNTIME DECISION SEAM.
 *
 *   W1.A — an incumbent completion constraint that already refuses success
 *          HOLDS the turn on its own. The asynchronous `completionGate` is an
 *          EVALUATION WITH SIDE EFFECTS (the task-work ledger durably commits a
 *          terminal disposition when it authorizes), so it must not be consulted
 *          while an incumbent constraint is holding.
 *
 *   W1.B — the terminal completion tool (`lifecycle.completesRun`, e.g.
 *          `submit_and_exit`) is a SUCCESS PATH. The gate must be consulted
 *          there too, and a hold must prevent the terminal disposition while the
 *          already-dispatched tool result stays conserved.
 *
 * The only replaced boundary is model transport (a scripted model). The loop,
 * the tool dispatch and the completion decision are the real runtime's.
 */

import type {
	AgentMessage,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentTool,
} from "@cline/shared"
import { describe, expect, it } from "vitest"
import { AgentRuntime } from "./index"

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []

	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>
		>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event
	}
}

const textOf = (message: AgentMessage | undefined): string =>
	(message?.content ?? []).map((part) => (part.type === "text" ? part.text : "")).join("\n")

const noToolCallStep =
	(text: string) =>
	(): AgentModelEvent[] => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]

const toolCallStep =
	(toolCallId: string, toolName: string, input: unknown) =>
	(): AgentModelEvent[] => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input) },
		{ type: "finish", reason: "tool-calls" },
	]

interface CompletionTool {
	readonly tool: AgentTool<{ summary: string }, string>
	readonly executions: string[]
}

function createCompletionTool(): CompletionTool {
	const executions: string[] = []
	const tool: AgentTool<{ summary: string }, string> = {
		name: "submit",
		description: "Submit the final answer for this run",
		inputSchema: { type: "object" },
		lifecycle: { completesRun: true },
		async execute(input) {
			executions.push(input.summary)
			return `submitted: ${input.summary}`
		},
	}
	return { tool, executions }
}


describe("W1.A incumbent constraint composition", () => {
	it("does NOT consult the side-effecting gate while the required completion tool holds the turn", async () => {
		const { tool, executions } = createCompletionTool()
		const gateCallsAtRequestIndex: number[] = []
		let durableTerminalCommit = false
		const model = new ScriptedModel([
			// 1. text-only completion attempt: the required-completion-tool
			//    reminder holds this turn on its own.
			noToolCallStep("the work is done"),
			// 2. the model satisfies the terminal obligation.
			toolCallStep("call_submit", "submit", { summary: "done" }),
		])
		const runtime = new AgentRuntime({
			model,
			tools: [tool],
			completionPolicy: {
				requireCompletionTool: true,
				completionGate: async () => {
					gateCallsAtRequestIndex.push(model.requests.length)
					// Simulate the durable terminal transition the real ledger
					// performs when it authorizes completion.
					durableTerminalCommit = true
					return undefined
				},
			},
		})

		const result = await runtime.run("Start")

		expect(result.status).toBe("completed")
		expect(executions).toEqual(["done"])
		// The incumbent constraint held request 1, so the gate was NOT consulted
		// there. It is consulted exactly once, at the terminal success path where
		// nothing incumbent refuses.
		expect(gateCallsAtRequestIndex).toEqual([2])
		expect(durableTerminalCommit).toBe(true)
		// The hold that reached the model was the INCUMBENT one.
		expect(textOf(model.requests[1]?.messages.at(-1))).toContain("submit")
	})

	it("does NOT consult the gate while a completionGuard holds, and consults it once the guard stops refusing", async () => {
		const workTool: AgentTool<{ text: string }, string> = {
			name: "work",
			description: "Perform one unit of work",
			inputSchema: { type: "object" },
			async execute(input) {
				return `worked: ${input.text}`
			},
		}
		const gateCallsAtRequestIndex: number[] = []
		let guardCalls = 0
		const model = new ScriptedModel([
			noToolCallStep("first attempt"),
			toolCallStep("call_work", "work", { text: "step" }),
			noToolCallStep("second attempt"),
		])
		const runtime = new AgentRuntime({
			model,
			tools: [workTool],
			completionPolicy: {
				// Refuses on the FIRST no-tool-call turn only. After that the gate
				// is the only authority left to answer.
				completionGuard: () => {
					guardCalls += 1
					return guardCalls === 1
						? "[SYSTEM] This run is not complete until the remaining obligations are closed."
						: undefined
				},
				completionGate: async () => {
					gateCallsAtRequestIndex.push(model.requests.length)
					return undefined
				},
			},
		})

		const result = await runtime.run("Start")

		expect(result.status).toBe("completed")
		// Guard held request 1 → no gate call. The gate answered at request 3,
		// where the guard no longer refuses. (Request 2 is a tool-call turn, not
		// a completion decision.)
		expect(gateCallsAtRequestIndex).toEqual([3])
		expect(textOf(model.requests[1]?.messages.at(-1))).toContain("not complete")
	})
})

describe("W1.B success-path authority", () => {
	it("holds the TERMINAL TOOL success path when the gate refuses, without interrupting the dispatched tool", async () => {
		const { tool, executions } = createCompletionTool()
		let gateCalls = 0
		const model = new ScriptedModel([
			toolCallStep("call_submit_1", "submit", { summary: "premature" }),
			toolCallStep("call_submit_2", "submit", { summary: "authorized" }),
		])
		const runtime = new AgentRuntime({
			model,
			tools: [tool],
			completionPolicy: {
				completionGate: async () => {
					gateCalls += 1
					return gateCalls === 1
						? "[TASK WORK LEDGER] Completion is HELD: the durable ledger still owes work."
						: undefined
				},
			},
		})

		const result = await runtime.run("Start")

		// The first terminal tool call DID execute (no physical operation is
		// interrupted or replayed) but it did NOT terminate the run.
		expect(executions).toEqual(["premature", "authorized"])
		expect(result.status).toBe("completed")
		expect(result.iterations).toBe(2)
		expect(gateCalls).toBe(2)
		// The hold reached the next model request as a runtime reminder.
		expect(textOf(model.requests[1]?.messages.at(-1))).toContain("Completion is HELD")
	})

	it("keeps the incumbent semantics when no gate is configured (TWL disabled)", async () => {
		const { tool, executions } = createCompletionTool()
		const model = new ScriptedModel([toolCallStep("call_submit", "submit", { summary: "done" })])
		const runtime = new AgentRuntime({ model, tools: [tool] })

		const result = await runtime.run("Start")

		expect(result.status).toBe("completed")
		expect(result.iterations).toBe(1)
		expect(executions).toEqual(["done"])
	})
})
