/**
 * ACT-CLINEMM-ALM-05-C5 (W3b / Q15) — GENUINE host receiving-gate producer →
 * real RuntimeEventAdapter → real translator → the command row the real
 * component renders.
 *
 * The refusal is produced by the REAL `AgentRuntime` approval gate
 * (`requestToolApproval` returning a host DENY decision with
 * `source: "host_policy"`), not by a hand-built fixture. The executor must
 * never start.
 */

import { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"

const RUNTIME_EVENT_ADAPTER_SOURCE =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts"

interface RuntimeEventAdapterLike {
	translate(event: unknown): unknown[]
}
let adapterCtor: (new () => RuntimeEventAdapterLike) | undefined
async function loadAdapter(): Promise<new () => RuntimeEventAdapterLike> {
	if (adapterCtor === undefined) {
		const module = (await import(/* @vite-ignore */ RUNTIME_EVENT_ADAPTER_SOURCE)) as {
			RuntimeEventAdapter: new () => RuntimeEventAdapterLike
		}
		adapterCtor = module.RuntimeEventAdapter
	}
	return adapterCtor
}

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

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

const COMMAND = "rm -rf /tmp/x"

/** Drive the REAL host approval gate to a pre-dispatch host policy denial. */
async function hostGateDenial() {
	const execute = vi.fn(async () => ({ echoed: true }))
	let observedMessage: { content: unknown[] } | undefined
	const model = new ScriptedModel([
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "call_host_gate",
				toolName: "run_commands",
				inputText: JSON.stringify({ commands: [COMMAND] }),
			},
			{ type: "finish", reason: "tool-calls" },
		],
		(request: AgentModelRequest) => {
			observedMessage = request.messages.at(-1) as unknown as { content: unknown[] }
			return [
				{ type: "text-delta", text: "handled" },
				{ type: "finish", reason: "stop" },
			]
		},
	])
	const runtime = new AgentRuntime({
		sessionId: "session_alm05c5",
		agentId: "agent_alm05c5",
		conversationId: "conversation_alm05c5",
		model,
		tools: [
			{
				name: "run_commands",
				description: "Run commands",
				inputSchema: { type: "object" },
				execute,
			} as unknown as AgentTool,
		],
		toolPolicies: { run_commands: { enabled: true, autoApprove: false } },
		requestToolApproval: vi.fn(async () => ({
			approved: false,
			reason: "authority_not_established",
			decision: { kind: "deny", reason: "authority_not_established", source: "host_policy" },
		})) as never,
	})
	await runtime.run("run the command")
	return { execute, observedMessage }
}

describe("ACT-CLINEMM-ALM-05-C5 (W3b) / genuine host gate -> adapter -> command row", () => {
	it("Q15/Q01: a genuine host predispatch denial reaches the command row as a trusted refusal with no start", async () => {
		const { execute, observedMessage } = await hostGateDenial()
		// The executor never started.
		expect(execute).not.toHaveBeenCalled()
		expect(observedMessage).toBeDefined()

		// Feed the REAL host-produced tool message through the REAL adapter.
		const Adapter = await loadAdapter()
		const adapter = new Adapter()
		const started = adapter.translate({
			type: "tool-started",
			toolCall: { toolName: "run_commands", toolCallId: "call_host_gate", input: { commands: [COMMAND] } },
		})
		const finished = adapter.translate({
			type: "tool-finished",
			toolCall: {
				toolCallId: "call_host_gate",
				toolName: "run_commands",
				metadata: { executionDisposition: "rejected_before_execution" },
			},
			message: observedMessage,
		})
		const events = [...(started as AgentEvent[]), ...(finished as AgentEvent[])]

		const end = events.find((e) => (e as { type: string }).type === "content_end") as unknown as
			| { policyRefusal?: unknown }
			| undefined
		expect(end?.policyRefusal).toBeDefined()

		// The REAL translator consumes the adapter's own events.
		const state = new MessageTranslatorState()
		let row: Record<string, unknown> | undefined
		for (const event of events) {
			const messages = translate(state, event)
			const found = messages.find((m) => (m as { say?: string }).say === "command")
			if (found !== undefined) row = found as unknown as Record<string, unknown>
		}
		expect(row).toBeDefined()
		expect(row?.policyRefused).toBe(true)
		expect(row?.commandExecutionDisposition).toBe("rejected_before_execution")
		expect(String(row?.text)).toContain("authority_not_established")
	})
})
