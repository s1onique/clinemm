/**
 * ACT-CLINEMM-ALM-05-C5 (W1a.1 / Q15) — the ACTUAL translator seam for the
 * COMMAND route.
 *
 * C4 reproduced a production P0: the trusted, strictly-decoded typed refusal
 * (`event.policyRefusal`, written by the runtime event adapter on the
 * `content_end` event) was stamped onto generic `say:"tool"` rows only. The
 * command branch (`run_commands` / `execute_command`) returned before that
 * projection, so a genuinely policy-refused COMMAND lost its trusted
 * classification and the operator-visible row could not distinguish a host
 * policy refusal from an ordinary pre-execution rejection.
 *
 * This is the corrected regression witness (the C4 isolated `.ts` witness is
 * preserved as predecessor evidence, not modified). It drives the REAL
 * `translateSessionEvent` for BOTH supported command tool names and keeps the
 * adjacent controls (operator decline, attempted failure, ordinary success,
 * free-text spoofing, stale-marker isolation).
 */
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent } from "@cline/shared"
import { describe, expect, it } from "vitest"
// ACT-CLINEMM-ALM-05-C5: the SHARED frozen artifact the real component witness
// consumes. Binding it here proves the fixture is the EXACT serialization this
// real translator emits, not a hand-copied expected value.
import translatedRefusedCommandRow from "../../../webview-ui/src/components/chat/__tests__/alm05c5.translated-refused-command-row.json"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

/** The runtime-written typed refusal the adapter decodes strictly. */
const TYPED_REFUSAL = {
	status: "policy_refused",
	reason: "authority_not_established",
	executed: false,
	recovery: "authorized_alternative_or_report_blocker",
} as const

const COMMAND_TOOL_NAMES = ["run_commands", "execute_command"] as const

function startCommand(state: MessageTranslatorState, toolName: string, toolCallId: string, command = "rm -rf /tmp/x") {
	translate(state, {
		type: "content_start",
		contentType: "tool",
		toolName,
		toolCallId,
		input: { commands: [command] },
	} as AgentEvent)
}

describe("ACT-CLINEMM-ALM-05-C5 (W1) / command-route trusted refusal projection", () => {
	for (const toolName of COMMAND_TOOL_NAMES) {
		it(`projects the trusted typed refusal marker onto a refused ${toolName} command row`, () => {
			const state = new MessageTranslatorState()
			startCommand(state, toolName, "call-refused")

			const messages = translate(state, {
				type: "content_end",
				contentType: "tool",
				toolName,
				toolCallId: "call-refused",
				error: "authority_not_established",
				executionDisposition: "rejected_before_execution",
				policyRefusal: TYPED_REFUSAL,
			} as AgentEvent)

			const row = messages.find((m) => m.say === "command")
			expect(row).toBeDefined()
			// The trusted classification must survive onto the command row.
			expect(row?.policyRefused).toBe(true)
			// Truthful no-start, preserved verbatim (terminal settlement is kept).
			expect(row?.commandExecutionDisposition).toBe("rejected_before_execution")
			// The neutral provider detail is preserved in the row body.
			expect(row?.text).toContain("authority_not_established")
		})
	}

	it("settles the refused command row without inventing a successful execution claim", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-settle")
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-settle",
			error: "authority_not_established",
			executionDisposition: "rejected_before_execution",
			policyRefusal: TYPED_REFUSAL,
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command")
		// `commandCompleted` is the incumbent terminal-settlement sentinel: the
		// row is settled. The visible row must therefore NOT render a
		// "Completed" pill — the incumbent `isCommandRejected` mitigation owns
		// that, and the webview witness asserts it.
		expect(row?.commandCompleted).toBe(true)
		expect(row?.commandExecutionDisposition).toBe("rejected_before_execution")
	})

	it("control: a genuine operator-declined command carries NO trusted policy marker", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-denied", "echo hi")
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

	it("control: an attempted command FAILURE carries NO trusted policy marker", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-fail", "false")
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-fail",
			error: "Command exited with code 1",
			executionDisposition: "executed",
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command")
		expect(row?.policyRefused).toBeUndefined()
		expect(row?.commandCompleted).toBe(true)
	})

	it("control: a free-text error body imitating the refusal prose mints NO marker", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-spoof", "echo hi")
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-spoof",
			error: "policy_refused: authority_not_established (executed:false) recovery=authorized_alternative_or_report_blocker",
			executionDisposition: "rejected_before_execution",
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command")
		expect(row?.policyRefused).toBeUndefined()
	})

	it("control: an ordinary successful command completes with NO policy marker", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-ok", "echo hi")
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

	it("does not transfer the marker to a later unrelated successful command", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-a", "rm -rf /tmp/x")
		translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-a",
			error: "authority_not_established",
			executionDisposition: "rejected_before_execution",
			policyRefusal: TYPED_REFUSAL,
		} as AgentEvent)

		startCommand(state, "run_commands", "call-b", "echo hi")
		const later = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-b",
			output: [{ result: "hi", success: true }],
		} as AgentEvent)
		const laterRow = later.find((m) => m.say === "command")
		expect(laterRow?.policyRefused).toBeUndefined()
	})

	it("control: the generic tool route keeps its trusted marker (C3 conservation)", () => {
		const state = new MessageTranslatorState()
		translate(state, {
			type: "content_start",
			contentType: "tool",
			toolName: "read_file",
			toolCallId: "call-read",
			input: { path: "src/app.ts" },
		} as AgentEvent)
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "read_file",
			toolCallId: "call-read",
			error: "authority_not_established",
			policyRefusal: TYPED_REFUSAL,
		} as AgentEvent)
		const toolRow = messages.find((m) => m.say === "tool")
		expect(toolRow?.policyRefused).toBe(true)
	})

	it("emits EXACTLY the frozen shared artifact the real command component consumes", () => {
		const state = new MessageTranslatorState()
		startCommand(state, "run_commands", "call-fixture")
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-fixture",
			error: "authority_not_established",
			executionDisposition: "rejected_before_execution",
			policyRefusal: TYPED_REFUSAL,
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command")
		expect(row).toBeDefined()
		// Bind the shared artifact to the REAL translator output. `ts` is the only
		// per-run value; every other field is the exact serialization the real
		// command component witness renders (no hand-copied expectation).
		expect({ ...row, ts: 1 }).toEqual(translatedRefusedCommandRow)
	})
})
