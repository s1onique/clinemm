/**
 * ACT-CLINEMM-ALM-05-C4 (W3b / Q15) — ACTUAL command route.
 *
 * C3's fixture injected `policyRefused` into a synthetic `readFile` row. Q15
 * requires the ACTUAL command path: a command tool result that carries the
 * runtime-written typed `policyRefusal` on its tool-result part, translated by
 * the REAL `translateSessionEvent` (the same translator the extension runs),
 * producing the visible `say:"command"` row the chat renderer consumes.
 *
 * This file is a qualification witness, not a repair: it observes what the
 * production translator emits for a genuinely refused command.
 */
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

const TYPED_REFUSAL = {
	status: "policy_refused",
	reason: "authority_not_established",
	executed: false,
	recovery: "authorized_alternative_or_report_blocker",
} as const

describe("ACT-CLINEMM-ALM-05-C4 / Q15 actual command route", () => {
	it("a refused command content_end carries the trusted marker and truthful no-start", () => {
		const state = new MessageTranslatorState()
		translate(state, {
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-refused",
			input: { commands: ["rm -rf /tmp/x"] },
		})

		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-refused",
			error: "authority_not_established",
			executionDisposition: "rejected_before_execution",
			policyRefusal: TYPED_REFUSAL,
		} as AgentEvent)

		const row = messages.find((m) => m.say === "command")
		expect(row).toBeDefined()
		// The trusted classification must survive onto the command row.
		expect(row?.policyRefused).toBe(true)
		// ...and the row must NOT claim the command completed.
		expect(row?.commandCompleted).not.toBe(true)
	})

	it("diagnostic: prints the actual emitted refused command row", () => {
		const state = new MessageTranslatorState()
		translate(state, {
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-refused-diag",
			input: { commands: ["rm -rf /tmp/x"] },
		})
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-refused-diag",
			error: "authority_not_established",
			executionDisposition: "rejected_before_execution",
			policyRefusal: TYPED_REFUSAL,
		} as AgentEvent)
		console.log("ACTUAL_REFUSED_COMMAND_ROWS=" + JSON.stringify(messages))
	})

	it("control: a genuine operator-denied command carries no trusted policy marker", () => {
		const state = new MessageTranslatorState()
		translate(state, {
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-denied",
			input: { commands: ["echo hi"] },
		})
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-denied",
			error: "The user denied this operation.",
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command")
		expect(row?.policyRefused).toBeUndefined()
	})

	it("control: an ordinary successful command completes with no policy marker", () => {
		const state = new MessageTranslatorState()
		translate(state, {
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-ok",
			input: { commands: ["echo hi"] },
		})
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-ok",
			output: [{ result: "hi", success: true }],
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command")
		expect(row?.policyRefused).toBeUndefined()
		expect(row?.commandCompleted).toBe(true)
	})
})
