/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4) — THE PRESENTATION WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 *   P1  A recoverable output-limit exhaustion is presented as a
 *       NON-TERMINAL status row: "Output limit reached · Retrying 1/3".
 *   P2  After a successful continuation it is presented as
 *       "Recovered · Continuing task" — still non-terminal.
 *   P3  The escalation state is presented as a non-terminal status too.
 *   P4  A TERMINAL error is rendered only when the recovery is exhausted
 *       or genuinely unavailable: the runtime's terminal error reaches the
 *       transcript as the error row, and NO recovery status row is
 *       projected for it.
 *   P5  The recovery CONTEXT never appears as an operator-authored
 *       message, and the task is never moved into a synthetic Working,
 *       Paused or Completed state.
 *
 * THE SEAM
 * --------
 * The REAL `translateSessionEvent` of the VS Code message translator,
 * driven by the REAL session events the runtime emits.
 */

import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { MessageTranslatorState, parseOutputLimitRecoveryMetadata, translateSessionEvent } from "./message-translator"
import { isSyntheticSdkUserMessage } from "./sdk-user-message-mapping"

/**
 * The runtime's recovery status notice, exactly as the runtime emits it.
 *
 * The `message` is the runtime's INTERNAL prose; it must never reach the
 * transcript.
 */
function recoveryNotice(metadata: Record<string, unknown>, message: string): CoreSessionEvent {
	return {
		type: "agent_event",
		payload: {
			sessionId: "session-1",
			event: {
				type: "notice",
				noticeType: "status",
				displayRole: "status",
				message,
				metadata,
			} as AgentEvent,
		},
	}
}

const RETRY_NOTICE = recoveryNotice(
	{
		kind: "max_tokens_recovery",
		reason: "max_tokens_recovery",
		phase: "started",
		iteration: 1,
		attempt: 1,
		maxRetries: 3,
	},
	"output-token limit reached before a tool call — nudging for a more concise response (attempt 1/3)",
)

const RECOVERED_NOTICE = recoveryNotice(
	{
		kind: "max_tokens_recovery",
		reason: "max_tokens_recovery_recovered",
		phase: "recovered",
		iteration: 2,
		attempt: 1,
		maxRetries: 3,
	},
	"recovered from the output-token limit — continuing the task (attempt 1/3)",
)

const ESCALATED_NOTICE = recoveryNotice(
	{
		kind: "max_tokens_recovery",
		reason: "max_tokens_recovery_escalation",
		phase: "escalated",
		iteration: 4,
		attempt: 3,
		maxRetries: 32,
	},
	"ordinary output-limit recovery allowance exhausted — continuing the bounded autonomous recovery escalation (3/32)",
)

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4) — P1/P2/P3: the recovery is a NON-TERMINAL status", () => {
	it("P1: presents a recoverable exhaustion as 'Output limit reached · Retrying 1/3'", () => {
		const state = new MessageTranslatorState()

		const result = translateSessionEvent(RETRY_NOTICE, state)

		expect(result.messages).toHaveLength(1)
		const row = result.messages[0]
		expect(row.type).toBe("say")
		expect(row.say).toBe("info")
		expect(row.text).toBe("Output limit reached · Retrying 1/3")
		// The runtime's internal prose never reaches the transcript.
		expect(row.text).not.toContain("nudging for a more concise response")
		// The recovery is NOT a terminal outcome: the turn is still open
		// and the session is still live.
		expect(result.turnComplete).toBe(false)
		expect(result.sessionEnded).toBe(false)
	})

	it("P2: presents the successful continuation as 'Recovered · Continuing task'", () => {
		const state = new MessageTranslatorState()

		const result = translateSessionEvent(RECOVERED_NOTICE, state)

		expect(result.messages).toHaveLength(1)
		const row = result.messages[0]
		expect(row.say).toBe("info")
		expect(row.text).toBe("Recovered · Continuing task")
		// It is still NON-TERMINAL: it never claims a completion.
		expect(result.turnComplete).toBe(false)
		expect(result.sessionEnded).toBe(false)
	})

	it("P3: presents the escalation as a non-terminal status too", () => {
		const state = new MessageTranslatorState()

		const result = translateSessionEvent(ESCALATED_NOTICE, state)

		expect(result.messages).toHaveLength(1)
		const row = result.messages[0]
		expect(row.say).toBe("info")
		expect(row.text).toContain("Output limit reached")
		expect(row.text).not.toContain("allowance exhausted — continuing the bounded")
		expect(result.turnComplete).toBe(false)
		expect(result.sessionEnded).toBe(false)
	})
})

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4) — P4: a terminal error is rendered only when the recovery is unavailable", () => {
	it("P4: renders the runtime's terminal error as the error row, with no recovery status row", () => {
		const state = new MessageTranslatorState()

		const result = translateSessionEvent(
			{
				type: "agent_event",
				payload: {
					sessionId: "session-1",
					event: {
						type: "error",
						error: new Error("Model reached the maximum output token limit before completing the turn"),
						recoverable: false,
					} as unknown as AgentEvent,
				},
			},
			state,
		)

		// The terminal error reaches the transcript through the EXISTING
		// terminal response surface: the api_req_started row carrying the
		// failure and the api_req_failed ask.
		const failures = result.messages.filter((message) => message.ask === "api_req_failed")
		expect(failures).toHaveLength(1)
		expect(failures[0]?.text).toContain("maximum output token limit")
		expect(result.messages.filter((message) => message.say === "api_req_started")).toHaveLength(1)
		// And NO recovery status row was projected for it: a terminal
		// failure is never dressed as a recoverable status.
		expect(result.messages.filter((message) => message.say === "info")).toHaveLength(0)
	})
})

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4) — P5: the recovery context is not an operator-authored message", () => {
	it("P5: classifies the runtime's recovery context as runtime-owned, never as a user turn", () => {
		// The runtime's recovery context, exactly as it enters the
		// transcript: a `user`-ROLE message (the provider transport accepts
		// only that role) carrying the runtime's OWN provenance stamp.
		const recoveryContext = {
			role: "user",
			content: [
				{
					type: "text",
					text: "Your previous response was cut off because it reached the model's output-token limit before finishing.",
				},
			],
			metadata: {
				userRunSpan: 0,
				displayRole: "system",
				runtimeAuthority: "max_tokens_recovery",
				kind: "recovery_notice",
			},
		}

		// It is NOT an operator-authored message: the host classifies it as
		// runtime-synthetic, so it never renders as a user bubble.
		expect(isSyntheticSdkUserMessage(recoveryContext)).toBe(true)
	})

	it("P5: a recovery status row never moves the task into a synthetic state", () => {
		const state = new MessageTranslatorState()

		const result = translateSessionEvent(RETRY_NOTICE, state)

		// The row is an informational row and nothing else: no completion,
		// no error, no synthetic task state.
		expect(result.messages).toHaveLength(1)
		expect(result.messages[0]?.say).toBe("info")
		expect(result.turnComplete).toBe(false)
		expect(result.sessionEnded).toBe(false)
	})
})

describe("ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4) — the recovery metadata parser", () => {
	it("recognises only the runtime's own recovery notices", () => {
		expect(
			parseOutputLimitRecoveryMetadata({
				kind: "max_tokens_recovery",
				phase: "started",
				attempt: 1,
				maxRetries: 3,
			}),
		).toEqual({ status: "retrying", attempt: 1, maxRetries: 3 })
		expect(
			parseOutputLimitRecoveryMetadata({
				kind: "max_tokens_recovery",
				phase: "recovered",
				attempt: 2,
				maxRetries: 3,
			}),
		).toEqual({ status: "recovered", attempt: 2, maxRetries: 3 })
		expect(
			parseOutputLimitRecoveryMetadata({
				kind: "max_tokens_recovery",
				phase: "escalated",
				attempt: 3,
				maxRetries: 32,
			}),
		).toEqual({ status: "escalating", attempt: 3, maxRetries: 32 })
		// A DIFFERENT notice is not a recovery.
		expect(parseOutputLimitRecoveryMetadata({ kind: "max_tokens_compaction" })).toBeUndefined()
		expect(parseOutputLimitRecoveryMetadata(undefined)).toBeUndefined()
	})
})
