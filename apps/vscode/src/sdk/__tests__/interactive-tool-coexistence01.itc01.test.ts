/**
 * ACT-CLINEMM-INTERACTIVE-TOOL-COEXISTENCE-01 (W2) — PRODUCTION INTERACTION
 * WITNESS.
 *
 * This is ONE connected runtime. It is NOT two disconnected runtimes labelled
 * as a journey:
 *
 *   real createDefaultTools()  (sdk/packages/core/src/extensions/tools/definitions.ts)
 *        │  produces the REAL model-visible tool set: ask_question AND
 *        │  submit_and_exit, from the effective interactive Factory config
 *        ▼
 *   real AgentRuntime          (@cline/agents — the real production runtime)
 *        │  runs a SCRIPTED MODEL whose first turn calls ask_question
 *        ▼
 *   the ask executor is the REAL host interaction handler:
 *   SdkInteractionCoordinator.handleAskQuestion(question, options, context)
 *        │  (apps/vscode/src/sdk/sdk-interaction-coordinator.ts)
 *        ▼
 *   the operator response arrives through the REAL response handler:
 *   SdkInteractionCoordinator.resolvePendingAskQuestion(prompt)
 *
 * This file lives in `apps/vscode` because that is the only place where the
 * REAL `@cline/agents` runtime and the REAL host interaction coordinator are
 * importable together. The real `createDefaultTools` is imported by DEEP
 * RELATIVE path (the established pattern in this repository — see
 * `apps/vscode/src/test/cline-core-vitest-stub.ts`), because the bare
 * `@cline/core` alias in `apps/vscode/vitest.config.ts` points at a STUB.
 */

import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createDefaultTools } from "../../../../../sdk/packages/core/src/extensions/tools/definitions"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@/integrations/misc/extract-text", () => ({
	processFilesIntoText: vi.fn(async (files: string[]) => `Files attached by the user:\n\n${files.join("\n")}`),
}))

/**
 * A scripted model that records EVERY provider request it receives. The
 * request count is the observable for "no new inference is scheduled while the
 * operator response is outstanding".
 */
class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>

	constructor(steps: ScriptedModel["steps"]) {
		this.steps = steps
	}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("No scripted model step available")
		const events = step(request)
		return (async function* () {
			for await (const ev of events) yield ev
		})()
	}
}

function toolCallEvents(toolName: string, toolCallId: string, input: unknown): AgentModelEvent[] {
	return [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		} as unknown as AgentModelEvent,
		{ type: "finish", reason: "tool-calls", usage: { inputTokens: 1, outputTokens: 1 } } as unknown as AgentModelEvent,
	]
}

/**
 * The tool-result parts carried by ONE model request, flattened to their
 * observable `toolName` / `output` pairs. This is the observable for "the
 * operator answer reached the subsequent model request".
 */
function toolResultsOf(request: AgentModelRequest | undefined): Array<{ toolName: string; output: unknown }> {
	const results: Array<{ toolName: string; output: unknown }> = []
	for (const message of request?.messages ?? []) {
		for (const part of message.content ?? []) {
			if (part.type === "tool-result") {
				results.push({ toolName: part.toolName, output: part.output })
			}
		}
	}
	return results
}

/**
 * The TEXT of every message in ONE model request. This is the observable for
 * "the operator answer reached the subsequent model request" in prose form.
 */
function textOf(request: AgentModelRequest | undefined): string {
	return (request?.messages ?? [])
		.map((message) => (message.content ?? []).map((part) => (part.type === "text" ? part.text : "")).join("\n"))
		.join("\n")
}

describe("ACT-CLINEMM-INTERACTIVE-TOOL-COEXISTENCE-01 — production interaction witness", () => {
	let task: ReturnType<typeof createTaskProxy>
	let coordinator: SdkInteractionCoordinator

	beforeEach(() => {
		task = createTaskProxy("session-itc01", vi.fn(), vi.fn())
		coordinator = new SdkInteractionCoordinator({
			messages: new SdkMessageCoordinator({ getTask: () => task }),
			getSessionId: () => "session-itc01",
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
		})
	})

	it("carries one connected journey: model asks, host handler receives, operator resolves, same runtime continues, submit_and_exit stays available", async () => {
		// (1) The REAL model-visible tool set, from the effective interactive
		// Factory configuration: ask enabled, submit enabled, both executors
		// available. The ask executor IS the real host interaction handler.
		const tools: AgentTool[] = createDefaultTools({
			enableReadFiles: false,
			enableSearch: false,
			enableBash: false,
			enableWebFetch: false,
			enableEditor: false,
			enableSkills: false,
			enableAskQuestion: true,
			enableSubmitAndExit: true,
			executors: {
				askQuestion: (question, options) => coordinator.handleAskQuestion(question, options ?? [], undefined),
				submit: async () => "submitted",
			},
		})
		const toolNames = tools.map((tool) => tool.name)
		expect(toolNames).toContain("ask_question")
		expect(toolNames).toContain("submit_and_exit")

		// The scripted model: turn 1 calls ask_question; turn 2 calls
		// submit_and_exit (the terminal completion tool); turn 3 is the
		// ordinary final text turn the runtime performs after the completion
		// tool resolves. A FOURTH request would mean the runtime kept
		// inferring past completion.
		const model = new ScriptedModel([
			() => toolCallEvents("ask_question", "tc-ask-1", { question: "Which option?", options: ["A", "B"] }),
			// The submit summary MUST satisfy `SubmitInputSchema`
			// (`sdk/packages/core/src/extensions/tools/schemas.ts:328-340`):
			// `summary` is `z.string().min(10)`. A shorter summary makes the
			// terminal tool FAIL VALIDATION, and a failed terminal tool is NOT
			// a completion (`findCompletingToolMessage` requires a
			// non-error tool result) — the run would then be re-prompted and
			// the provider-request cardinality would be wrong.
			() =>
				toolCallEvents("submit_and_exit", "tc-submit-1", {
					summary: "Investigation complete and the interactive tool coexistence is fixed.",
					verified: true,
				}),
		])

		const dispatched: Array<{ toolCallId: string; toolName: string }> = []
		// `onToolRuntimeOutcome` fires when the tool COMPLETES. The ask tool
		// completes only when the operator answers, so it cannot observe the
		// in-flight dispatch. `started` records the dispatch itself.
		const started: Array<{ toolCallId: string; toolName: string }> = []
		const runtime = new AgentRuntime({
			agentId: "itc01-agent",
			sessionId: "session-itc01",
			conversationId: "conversation-itc01",
			systemPrompt: "test",
			tools,
			model,
			// ACT-CLINEMM-INTERACTIVE-TOOL-COEXISTENCE-01: the INCUMBENT
			// MANDATORY COMPLETION CONFIGURATION is applied to the runtime,
			// exactly as the production runtime builder derives it for a
			// session whose tool set contains a `completesRun` completion tool
			// (`sdk/packages/core/src/runtime/orchestration/runtime-builder.ts:883-944`).
			//
			// This is what makes the witness a COMPLETION-AUTHORITY witness
			// rather than a bare tool-registration witness: with
			// `requireCompletionTool: true`, the runtime REFUSES a plain stop
			// and re-prompts the model with the terminal-tool reminder until
			// the terminal completion tool has actually been used.
			//
			// NO `completionGate` is supplied. The gate is the task-work
			// ledger's own authorization seam, and this witness deliberately
			// does NOT claim to qualify it: the SUBMIT EXECUTOR here is a
			// STUB, so it exercises the TOOL LIFECYCLE (the ask tool resolves
			// the operator answer; the submit tool terminates the run) and not
			// TWL completion authorization. See the scope note below.
			completionPolicy: {
				requireCompletionTool: true,
			},
			hooks: {
				onToolRuntimeOutcome: (ctx) => {
					dispatched.push({ toolCallId: ctx.toolCall.toolCallId, toolName: ctx.toolCall.toolName })
				},
				beforeTool: async (ctx) => {
					started.push({ toolCallId: ctx.toolCall?.toolCallId ?? "", toolName: ctx.toolCall?.toolName ?? "" })
					return undefined
				},
			},
		})

		const runPromise = runtime.run("please ask me a question")

		// (2) The REAL host interaction handler receives the ask: the real
		// ask message is emitted through the production message seam.
		await vi.waitFor(() => {
			expect(task.messageStateHandler.getClineMessages().some((m) => m.type === "ask" && m.ask === "followup")).toBe(true)
		})
		const askMessage = task.messageStateHandler.getClineMessages().find((m) => m.type === "ask" && m.ask === "followup")
		expect(JSON.parse(askMessage?.text || "{}")).toMatchObject({ question: "Which option?", options: ["A", "B"] })

		// (3) NO NEW INFERENCE is scheduled while the response is outstanding:
		// the runtime is suspended on the unresolved ask, so the provider has
		// seen exactly ONE request, and the ask tool is IN FLIGHT (dispatched
		// but not completed).
		expect(model.requests).toHaveLength(1)
		expect(started.map((d) => d.toolName)).toEqual(["ask_question"])
		// The ask tool has NOT completed: the operator has not answered yet.
		expect(dispatched).toHaveLength(0)

		// (4) The ACTUAL operator-response handler resolves the question.
		expect(coordinator.resolvePendingAskQuestion("A")).toBe(true)

		// (5) THE SAME RUNTIME continues: the answer becomes a tool result and
		// the runtime issues the NEXT provider request in the same run.
		await vi.waitFor(() => expect(model.requests.length).toBeGreaterThanOrEqual(2))
		expect(model.requests.length).toBeGreaterThanOrEqual(2)
		expect(dispatched.map((d) => d.toolName)).toEqual(["ask_question", "submit_and_exit"])

		// (5a) THE OPERATOR ANSWER REACHED THE SUBSEQUENT MODEL REQUEST.
		// The second provider request must carry the ask tool's result, and
		// that result must BE the operator's answer ("A") — the runtime must
		// not have dropped it, swallowed it, or re-asked.
		//
		// The answer travels in the `tool-result` PART, not in the request's
		// prose: the runtime renders the ask tool's `successContext` wrapper
		// ("The user has answered the question…") as a text part, and keeps
		// the answer itself in the tool-result part it sends to the provider.
		// Asserting on the part is therefore the precise observable.
		const secondRequest = model.requests[1]
		const askResults = toolResultsOf(secondRequest).filter((r) => r.toolName === "ask_question")
		expect(askResults).toHaveLength(1)
		expect(askResults[0].output).toBe("A")
		// The runtime also tells the model, in prose, that the question was
		// answered and the run continues — i.e. the answer is what unblocked
		// the suspended turn.
		expect(textOf(secondRequest)).toContain("The user has answered the question")

		// (6) submit_and_exit remained available AFTER the ask was answered,
		// and its completion authority terminated the run.
		expect(toolNames).toContain("submit_and_exit")
		const result = await runPromise

		// (7) THE ACTUAL TERMINAL RESULT. The run COMPLETED (not aborted, not
		// failed) and it completed THROUGH the terminal completion tool.
		expect(result.status).toBe("completed")
		expect(dispatched.some((d) => d.toolName === "submit_and_exit")).toBe(true)

		// (8) EXACT EXPECTED FINAL PROVIDER-REQUEST CARDINALITY. The provider
		// must have been asked exactly TWICE:
		//
		//   request 1 — the model asks the operator (ask_question);
		//   request 2 — the model calls the terminal completion tool.
		//
		// The terminal tool's `completesRun` lifecycle ENDS the run at that
		// boundary (`sdk/packages/agents/src/agent-runtime.ts:5190-5244`), so
		// the runtime must NOT issue a third request. A third request would
		// mean the runtime kept inferring past completion; and it would also
		// mean the mandatory completion policy had to RE-PROMPT the model,
		// which it must not do because the terminal tool WAS used and
		// succeeded.
		//
		// This is also the assertion that makes the terminal RESULT
		// meaningful: the run can only end here if the terminal tool's result
		// was non-error (`findCompletingToolMessage` ignores errored terminal
		// calls, which would re-prompt and produce a THIRD request).
		expect(model.requests).toHaveLength(2)

		// The ask produced a real, rendered user-feedback answer in the
		// production transcript.
		expect(task.messageStateHandler.getClineMessages()).toMatchObject([
			{ type: "ask", ask: "followup" },
			{ type: "say", say: "user_feedback", text: "A" },
		])
	})

	/**
	 * SCOPE (deliberate, and narrower than "the run completed"):
	 *
	 * The submit executor in this witness is a STUB (`async () => "submitted"`).
	 * It therefore qualifies the TOOL LIFECYCLE — the ask tool suspends the
	 * runtime, the operator answer resolves it, the answer reaches the next
	 * provider request, and the terminal tool terminates the run — and it
	 * does NOT qualify TASK-WORK-LEDGER completion authorization. The TWL
	 * completion authority lives behind the `completionGate` seam, which is
	 * deliberately NOT wired here: a stub submit executor is not a ledger,
	 * and asserting a ledger decision from a stub would be a false claim.
	 *
	 * The mandatory completion configuration IS exercised here (the runtime
	 * refuses a plain stop and requires the terminal tool), which is the
	 * incumbent constraint — not the ledger's asynchronous authorization.
	 */
})
