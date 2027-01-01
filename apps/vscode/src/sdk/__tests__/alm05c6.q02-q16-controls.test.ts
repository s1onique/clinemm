/**
 * ACT-CLINEMM-ALM-05-C6 (W2a) — the ordinary controls that must NOT become a
 * trusted policy refusal: genuine operator decline (Q02), real attempted tool
 * failure (Q03), real cancellation (Q03b), an unknown host-DENY reason (Q14)
 * and a legacy/text-compatible non-host-deny (Q16).
 *
 * Everything is driven through the real `AgentRuntime`; the adapter and the
 * translator consume the runtime's OWN emitted tool-finished event, so the
 * classification is observed at the production seam rather than asserted from
 * a hand-built fixture.
 */
import { resolve as resolveNodePath } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { emitAlm05Observation } from "./alm05.observations.emitter"

/** ACTUAL observed token for the trusted-refusal marker on the translated row. */
function policyRefusedToken(row: Record<string, unknown> | undefined): string {
	return row?.policyRefused === undefined ? "absent" : String(row.policyRefused)
}

/** ACTUAL observed token for the adapter's terminal typed-refusal carrier. */
function policyRefusalToken(end: { policyRefusal?: unknown } | undefined): string {
	return end?.policyRefusal === undefined ? "absent" : "present"
}

const ADAPTER_PATH = resolveNodePath(
	__dirname,
	"../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
)

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

class ScriptedModel implements AgentModel {
	constructor(private readonly steps: Array<(request: AgentModelRequest) => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift()
		const events = step ? step(request) : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

interface Scenario {
	approval?: unknown
	approvalForRuntime?: (runtime: AgentRuntime) => unknown
	execute?: () => Promise<unknown>
	autoApprove?: boolean
}

async function runScenario(scenario: Scenario) {
	const execute = vi.fn(scenario.execute ?? (async () => ({ ok: true })))
	const emitted: Array<Record<string, unknown>> = []
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "call_control",
				toolName: "run_commands",
				inputText: JSON.stringify({ commands: ["echo inert"] }),
			},
			{ type: "finish", reason: "tool-calls" },
		],
		() => [
			{ type: "text-delta", text: "handled" },
			{ type: "finish", reason: "stop" },
		],
	])
	const runtimeHolder: { current?: AgentRuntime } = {}
	const runtime = new AgentRuntime({
		sessionId: "session-alm05c6-controls",
		agentId: "agent-alm05c6-controls",
		conversationId: "conv-alm05c6-controls",
		model,
		tools: [
			{
				name: "run_commands",
				description: "Run commands",
				inputSchema: { type: "object" },
				execute,
			} as unknown as AgentTool,
		],
		toolPolicies: { run_commands: { enabled: true, autoApprove: scenario.autoApprove ?? false } },
		...(scenario.approval !== undefined || scenario.approvalForRuntime !== undefined
			? {
					requestToolApproval: vi.fn(async () =>
						scenario.approvalForRuntime
							? scenario.approvalForRuntime(runtimeHolder.current as AgentRuntime)
							: scenario.approval,
					) as never,
				}
			: {}),
	})
	runtimeHolder.current = runtime
	const unsubscribe = runtime.subscribe((event: unknown) => {
		emitted.push(event as Record<string, unknown>)
	})
	await runtime.run("run the command")
	unsubscribe()

	const finished = emitted.find((e) => e.type === "tool-finished") as
		| { toolCall?: Record<string, unknown>; message?: unknown }
		| undefined
	const disposition = (finished?.toolCall as { metadata?: Record<string, unknown> } | undefined)?.metadata?.executionDisposition

	const adapterModule = (await import(/* @vite-ignore */ ADAPTER_PATH)) as {
		RuntimeEventAdapter: new () => { translate(event: unknown): unknown[] }
	}
	const adapter = new adapterModule.RuntimeEventAdapter()
	const events = adapter.translate(finished) as AgentEvent[]
	const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
		| { policyRefusal?: unknown }
		| undefined

	const state = new MessageTranslatorState()
	let row: Record<string, unknown> | undefined
	for (const event of events) {
		const messages = translate(state, event)
		const found = messages.find((m) => (m as { say?: string }).say === "command")
		if (found !== undefined) row = found as unknown as Record<string, unknown>
	}
	return { execute, disposition, end, row }
}

describe("ACT-CLINEMM-ALM-05-C6 (W2a) / ordinary controls are never a trusted policy refusal", () => {
	it("Q02: a genuine OPERATOR decline runs nothing and mints no policy marker", async () => {
		const { execute, disposition, end, row } = await runScenario({
			approval: {
				approved: false,
				reason: "The user rejected this action.",
				decision: { kind: "deny", reason: "user_rejected", source: "operator" },
			},
		})
		expect(execute).not.toHaveBeenCalled()
		expect(disposition).toBe("rejected_before_execution")
		// The operator's refusal is NOT a host policy refusal.
		expect(end?.policyRefusal).toBeUndefined()
		expect(row?.policyRefused).not.toBe(true)

		emitAlm05Observation({
			arm: "R",
			key: "Q02",
			facts: {
				executorStarts: String(execute.mock.calls.length),
				policyRefused: policyRefusedToken(row),
				disposition: String(disposition),
			},
			metadata: { witness: "alm05c6.q02-q16-controls.test.ts" },
		})
	})

	it("Q03: a real attempted transient failure executed and carries no policy marker", async () => {
		const { execute, disposition, end, row } = await runScenario({
			autoApprove: true,
			execute: async () => {
				throw new Error("transient tool failure")
			},
		})
		expect(execute).toHaveBeenCalledTimes(1)
		expect(disposition).toBe("executed")
		expect(end?.policyRefusal).toBeUndefined()
		expect(row?.policyRefused).not.toBe(true)

		emitAlm05Observation({
			arm: "R",
			key: "Q03",
			facts: {
				executorStarts: String(execute.mock.calls.length),
				policyRefused: policyRefusedToken(row),
				disposition: String(disposition),
			},
			metadata: { witness: "alm05c6.q02-q16-controls.test.ts" },
		})
	})

	it("Q03b: a real cancellation during the approval await is not reclassified as a policy refusal", async () => {
		const { execute, end, row } = await runScenario({
			approvalForRuntime: (runtime: AgentRuntime) => {
				runtime.abort("cancelled by operator")
				return { approved: false, reason: "cancelled" }
			},
		})
		expect(execute).not.toHaveBeenCalled()
		expect(end?.policyRefusal).toBeUndefined()
		expect(row?.policyRefused).not.toBe(true)

		emitAlm05Observation({
			arm: "R",
			key: "Q03b",
			facts: {
				executorStarts: String(execute.mock.calls.length),
				policyRefused: policyRefusedToken(row),
			},
			metadata: { witness: "alm05c6.q02-q16-controls.test.ts" },
		})
	})

	it("Q14: an unknown host-DENY reason mints no typed carrier while denial text stays neutral", async () => {
		const { execute, disposition, end, row } = await runScenario({
			approval: {
				approved: false,
				reason: "something_else_entirely",
				decision: { kind: "deny", reason: "something_else_entirely", source: "host_policy" },
			},
		})
		expect(execute).not.toHaveBeenCalled()
		expect(disposition).toBe("rejected_before_execution")
		expect(end?.policyRefusal).toBeUndefined()
		expect(row?.policyRefused).not.toBe(true)

		// ACT-CLINEMM-ALM-05-C10 (W2e): this unknown-reason rejection is the
		// SEPARATE NEGATIVE — it is NOT the admitted typed refusal carrying
		// unknown execution knowledge the R:Q14 cell requires. The cell is now
		// observed by the real envelope/receiving witness
		// (alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts), which also
		// re-asserts this negative; the superseded emission that recorded only
		// { policyRefusal: "absent", disposition } is removed so one cell has
		// exactly one producer. The assertions above are unchanged.
	})

	it("Q16: a legacy text-compatible non-host-deny cannot mint a refusal", async () => {
		const { execute, end, row } = await runScenario({
			approval: { approved: false, reason: "not now" },
		})
		expect(execute).not.toHaveBeenCalled()
		expect(end?.policyRefusal).toBeUndefined()
		expect(row?.policyRefused).not.toBe(true)

		emitAlm05Observation({
			arm: "R",
			key: "Q16",
			facts: { policyRefusal: policyRefusalToken(end) },
			metadata: { witness: "alm05c6.q02-q16-controls.test.ts" },
		})
	})
})
