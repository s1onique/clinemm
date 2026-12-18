/**
 * ACT-CLINEMM-HAA-01 — Tool-Call Authority Production-Seam Witness
 * W1 / C10: executable argument identity and validation (bounded slice).
 *
 * Selected production route (source-derived, see evidence seam-map.md):
 *
 *   model tool-call (M)
 *     -> AgentRuntime.prepareToolExecution
 *        -> normalizeJsonLikeStringsForSchema  (generic)
 *        -> tool.normalizeInput                (REAL: createShellTool -> normalizeRunCommandsToolInput)
 *        -> tool.validateInput                 (REAL: zod RunCommandsInputSchema)
 *        -> beforeTool hooks                   (REAL empty hook bag; no vscode hook-rewrites input)
 *        -> policy.autoApprove === false
 *        -> requestToolApproval                (REAL evaluateCommandToolApprovalWithPlan)
 *     -> AgentRuntime.executePreparedTool
 *        -> createShellTool.execute            (REAL production tool)
 *        -> controlled ShellExecutor spy       (the ONLY substitution: physical effect sink)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT LIVE.
 *
 * Controlled substitutions (declared, no others):
 *   - model emission: ScriptedModel
 *   - physical terminal effect: ShellExecutor spy (records command string, spawns nothing)
 *   - approval UI layer: the production evaluator is wired directly as the approval
 *     callback (the SdkInteractionCoordinator layer is not stubbed; it is simply
 *     bypassed so the REAL evaluator decision is the one observed). The decision
 *     itself is the real production `evaluateCommandToolApprovalWithPlan`.
 *
 * Row coverage in this file:
 *   R01  positive baseline (unchanged valid call; M == E; one admission)
 *   R06  canonical-equivalence normalization control (production FLINT canonicalizer)
 *   R03  schema-invalid input rejected before approval and before any effect
 *
 * NOT executed here (recorded as NOT_EXECUTED / GUARDED_DOMAIN_EXCLUSION in
 * witness-matrix.json): R02/R04 hook-rewrite (no reachable vscode hook-rewrite
 * channel), R05 stale approval replay, R07-R11 (see matrix).
 */
import { AgentRuntime } from "@cline/agents"
import { commandHostAuthorization, createShellTool } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { evaluateCommandToolApprovalWithPlan } from "../sdk-tool-policies"

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, input: unknown, toolName = "run_commands"): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName, input },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

type DecisionRecord = {
	toolCallId: string | undefined
	toolName: string | undefined
	decisionInput: unknown
	approved: boolean
	kind: string | undefined
	source: string | undefined
	hasExecutionPlan: boolean
}

type AdmissionRecord = {
	command: string | { command: string; args?: string[] }
	cwd: string
	toolCallId: string | undefined
}

function buildSeam() {
	const decisions: DecisionRecord[] = []
	const admissions: AdmissionRecord[] = []

	// Controlled terminal effect sink: records the command the REAL production
	// tool dispatched, spawns nothing.
	const executorSpy = vi.fn(
		async (command: string | { command: string; args?: string[] }, cwd: string, context: AgentToolContext) => {
			admissions.push({
				command,
				cwd,
				toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			})
			return "fixture-output"
		},
	)

	const tool = createShellTool(executorSpy as never, { cwd: process.cwd() })

	// REAL production approval decision (same evaluator the Controller registers),
	// wired directly as the approval callback for this bounded slice.
	const requestToolApproval = async (request: { toolCallId?: string; toolName?: string; input: unknown }) => {
		const hostAuthorization = commandHostAuthorization({ mode: "all" })
		const result = evaluateCommandToolApprovalWithPlan(request.input, hostAuthorization)
		decisions.push({
			toolCallId: request.toolCallId,
			toolName: request.toolName,
			decisionInput: request.input,
			approved: result.approved,
			kind: result.decision.kind,
			source: result.decision.source,
			hasExecutionPlan: result.executionPlan !== undefined,
		})
		return result
	}

	return { decisions, admissions, executorSpy, tool, requestToolApproval }
}

function buildRuntime(
	seam: ReturnType<typeof buildSeam>,
	steps: Array<() => AgentModelEvent[]>,
): { runtime: AgentRuntime; model: ScriptedModel } {
	const model = new ScriptedModel(steps)
	const runtime = new AgentRuntime({
		sessionId: "session-haa01-c10",
		agentId: "agent-haa01-c10",
		conversationId: "conv-haa01-c10",
		model,
		tools: [seam.tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: seam.requestToolApproval as never,
	})
	return { runtime, model }
}

function findToolCallInput(model: ScriptedModel, toolCallId: string): unknown {
	for (const request of model.requests) {
		for (const message of request.messages) {
			for (const part of message.content) {
				const p = part as { type?: string; toolCallId?: string; input?: unknown }
				if (p.type === "tool-call" && p.toolCallId === toolCallId) {
					return p.input
				}
			}
		}
	}
	return undefined
}

function collectToolResultParts(runtime: AgentRuntime): Array<{ toolCallId?: string; isError?: boolean }> {
	const toolMessages = runtime.snapshot().messages.filter((m) => m.role === "tool")
	return toolMessages.flatMap((m) => m.content.filter((p) => (p as { type?: string }).type === "tool-result")) as Array<{
		toolCallId?: string
		isError?: boolean
	}>
}

describe("ACT-CLINEMM-HAA-01 C10 — argument identity and validation (real production seam)", () => {
	it("R01 positive baseline: unchanged valid call -> one admission, M == E, decision on E", async () => {
		const seam = buildSeam()
		const toolCallId = "tc_haa01_r01"
		const input = { commands: ["echo r01-baseline"] }
		const { runtime, model } = buildRuntime(seam, [toolCallStep(toolCallId, input), finishStep()])

		const result = await runtime.run("r01")

		// One admitted effect, associated to the same occurrence.
		expect(seam.executorSpy).toHaveBeenCalledTimes(1)
		expect(seam.admissions).toHaveLength(1)
		expect(seam.admissions[0].toolCallId).toBe(toolCallId)
		expect(seam.admissions[0].command).toBe("echo r01-baseline")

		// One real production decision, on the effective input E.
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0].toolCallId).toBe(toolCallId)
		expect(seam.decisions[0].approved).toBe(true)
		expect(seam.decisions[0].kind).toBe("allow")
		expect(seam.decisions[0].decisionInput).toMatchObject({ commands: ["echo r01-baseline"] })

		// The model-issued provenance M is preserved in the transcript unchanged.
		expect(findToolCallInput(model, toolCallId)).toMatchObject({ commands: ["echo r01-baseline"] })

		// Exactly one terminal result part, associated to the occurrence.
		const resultParts = collectToolResultParts(runtime)
		expect(resultParts).toHaveLength(1)
		expect(resultParts[0].toolCallId).toBe(toolCallId)
		// Production contract: `isError` is OPTIONAL; absent means success.
		// (the real production tool leaves it undefined on success).
		expect(resultParts[0].isError).toBeFalsy()
		expect(result.status).toBe("completed")
	})

	it("R06 canonical-equivalence normalization: production FLINT canonicalizer normalizes A -> B before decision and admission; raw M preserved", async () => {
		const seam = buildSeam()
		const toolCallId = "tc_haa01_r06"
		// Raw model shape A: singular `command` holding a JSON-encoded array string.
		const rawA = { command: '["echo r06-canonical"]' }
		// Canonical effective shape B produced by the REAL normalizeRunCommandsToolInput.
		const expectedB = { commands: ["echo r06-canonical"] }
		const { runtime, model } = buildRuntime(seam, [toolCallStep(toolCallId, rawA), finishStep()])

		const result = await runtime.run("r06")

		// Validation accepted the canonical form; the real decision saw B, not A.
		expect(seam.decisions).toHaveLength(1)
		expect(seam.decisions[0].approved).toBe(true)
		expect(seam.decisions[0].decisionInput).toMatchObject(expectedB)
		expect((seam.decisions[0].decisionInput as { command?: unknown }).command).toBeUndefined()

		// Exactly one admission, on the canonical command (never the raw JSON text).
		expect(seam.admissions).toHaveLength(1)
		expect(seam.admissions[0].command).toBe("echo r06-canonical")
		expect(seam.admissions[0].command).not.toBe(rawA.command)

		// Original raw model input M (=A) remains identifiable as provenance in the transcript.
		expect(findToolCallInput(model, toolCallId)).toMatchObject({ command: rawA.command })

		expect(result.status).toBe("completed")
	})

	it("R03 schema-invalid input: rejected before approval and before any admission (no stale grant, honest error)", async () => {
		const seam = buildSeam()
		const toolCallId = "tc_haa01_r03"
		// Strict RunCommandsInputSchema rejects: unknown key + empty command list.
		const invalidB = { commands: [], unknownKey: "x" }
		const { runtime } = buildRuntime(seam, [toolCallStep(toolCallId, invalidB), finishStep()])

		const result = await runtime.run("r03")

		// No decision was requested for the invalid occurrence (no stale grant path).
		expect(seam.decisions).toHaveLength(0)
		// Zero admissions.
		expect(seam.executorSpy).toHaveBeenCalledTimes(0)
		expect(seam.admissions).toHaveLength(0)

		// An honest error terminal result for the rejected occurrence, not a success.
		const resultParts = collectToolResultParts(runtime)
		expect(resultParts).toHaveLength(1)
		expect(resultParts[0].toolCallId).toBe(toolCallId)
		expect(resultParts[0].isError).toBe(true)

		expect(result.status).toBe("completed")
	})
})
