/**
 * ACT-CLINEMM-ALM-05-C10 — W2b (R:Q06b / R:Q06c) DISCRIMINATING WITNESS.
 *
 * R:Q06c — the runtime's disposition union is CLOSED to
 * `"executed" | "rejected_before_execution"` on the ordinary route, but the
 * receiving translator has a REAL, DISTINCT already-started / non-terminal
 * state: a backgrounded-run envelope `{ status: "running", jobId }` yields
 * `commandExecutionDisposition === "backgrounded"` with `commandCompleted:
 * false`. This witness drives that envelope through the ACTUAL translator and
 * observes the started identity + non-terminal projection. It does NOT reuse
 * the absent-disposition measurement, does NOT fabricate a pre-executor stamp
 * and adds no execute.
 */
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent } from "@cline/shared"
import { describe, expect, it } from "vitest"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { emitAlm05Observation } from "./alm05.observations.emitter"

const STARTED_JOB_ID = "cmd_bg_w2b_started"

const translate = (state: MessageTranslatorState, event: AgentEvent) =>
	translateSessionEvent({ type: "agent_event", payload: { sessionId: "session-1", event } } as CoreSessionEvent, state).messages

describe("ALM-05 C10 W2b — R:Q06c real already-started (backgrounded) occurrence", () => {
	it("a backgrounded envelope yields a started, non-terminal disposition — not absence, not not-executed", () => {
		const state = new MessageTranslatorState()
		translate(state, {
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_w2b_started",
			input: { commands: ["sleep 30"] },
		} as AgentEvent)
		const messages = translate(state, {
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call_w2b_started",
			// The REAL backgrounded-run envelope from the run_commands path.
			output: JSON.stringify({ status: "running", jobId: STARTED_JOB_ID }),
		} as AgentEvent)
		const row = messages.find((m) => m.say === "command") as unknown as
			| {
					text?: string
					commandCompleted?: boolean
					commandExecutionDisposition?: unknown
					policyRefused?: unknown
			  }
			| undefined
		expect(row).toBeDefined()
		// the already-started, non-terminal state — the discriminator
		expect(row?.commandExecutionDisposition).toBe("backgrounded")
		expect(row?.commandCompleted).toBe(false)
		// started/event identity: the still-running job is named in the row
		expect(String(row?.text ?? "")).toContain(STARTED_JOB_ID)
		// no fabricated typed refusal and no synthesized not-executed claim
		expect(row?.policyRefused).toBeUndefined()

		emitAlm05Observation({
			arm: "R",
			key: "Q06c",
			facts: {
				dispatchKnowledge: "started_non_terminal",
				executionDisposition: String(row?.commandExecutionDisposition),
				commandCompleted: String(row?.commandCompleted),
				startedJobIdentity: "observed",
			},
			metadata: {
				witness: "alm05c10.w2b.q06b-c.witness.test.ts",
				toolName: "run_commands",
				jobId: STARTED_JOB_ID,
			},
		})
	})
})
