// ============================================================================
// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C — EAC-03C
//
// Redacted regression fixture derived from the ACTUAL DEV-01 historical
// transcript (session `1797229987108_h429k`, run `run_lnBFZWdF`, epoch 2,
// incident `manual-incident-mxmwrwrr-1-mrav04`, installed source `b983f271a`).
//
// PROVENANCE / DERIVATION
//   original transcript : 697469 bytes
//                         sha256 215e46b1caf48c82c2f89b591cbc7000fd94ad2854690834053ef33c4f063c5d
//   retained locally, never committed, never rewritten on disk.
//
// WHAT IS PRESERVED (the causally necessary structure only):
//   - the completion tool_use ids of the seven `submit_and_exit` attempts
//     (their real historical identities, so attempt classification stays
//     traceable to the incident);
//   - the tool_use -> tool_result pairing for each attempt;
//   - the exact runtime-control metadata of the two
//     `execution_stagnation_recovery` messages (including `kind` ABSENT and
//     the run-scoped `executionStagnationRecoveryAttemptRef`);
//   - the six `[TASK WORK LEDGER] Completion is HELD` continuation messages
//     with their real `{ userRunSpan: 0 }` metadata and the producer's exact
//     text (job id redacted to a stable placeholder);
//   - the source ORDER of every one of those messages relative to the seven
//     attempts;
//   - the session status (`cancelled`), which is what
//     `SdkTaskHistory.getClineMessages` turns into `finalTurnCompleted:false`.
//
// WHAT IS DELIBERATELY EXCLUDED: all conversation text, all assistant
// thinking, all tool_result bodies other than the completion payloads, all
// command output, every private filesystem path, and every unrelated
// tool_use. Summaries are replaced by stable placeholders.
// ============================================================================

import type { MessageWithMetadata } from "@cline/shared"

export type FixtureMessage = MessageWithMetadata & { metadata?: Record<string, unknown> }

/** The seven historical completion attempt identities, in transcript order. */
export const DEV01_COMPLETION_TOOL_USE_IDS = [
	"chatcmpl-tool-bac346dfd5948df2", // attempt #1  msgIdx 183
	"chatcmpl-tool-907050fa419d0082", // attempt #2  msgIdx 188
	"chatcmpl-tool-a0597850ee852503", // attempt #3  msgIdx 194
	"chatcmpl-tool-bbe4bf8eb10adc40", // attempt #4  msgIdx 201
	"chatcmpl-tool-9e073fad82ca51dd", // attempt #5  msgIdx 209
	"chatcmpl-tool-b5c13104b41df0c8", // attempt #6  msgIdx 214
	"chatcmpl-tool-932caec621fd080f", // attempt #7  msgIdx 217
] as const

/** Redaction-stable placeholders standing in for the historical summaries. */
const SUMMARY_BY_ATTEMPT: Record<string, string> = {
	"chatcmpl-tool-bac346dfd5948df2": "summary-attempt-1",
	"chatcmpl-tool-907050fa419d0082": "summary-attempt-2",
	"chatcmpl-tool-a0597850ee852503": "summary-attempt-3",
	"chatcmpl-tool-bbe4bf8eb10adc40": "summary-attempt-4",
	"chatcmpl-tool-9e073fad82ca51dd": "summary-attempt-5",
	"chatcmpl-tool-b5c13104b41df0c8": "summary-attempt-6",
	"chatcmpl-tool-932caec621fd080f": "summary-attempt-7",
}

/** The historical distinct summary LENGTHS, in transcript order. */
export const DEV01_SUMMARY_LENGTHS = [3319, 3916, 3093, 3417, 4889, 3617, 3731] as const

/** The producer-owned held-completion text (job id redacted). */
export const TWL_HELD_COMPLETION_TEXT =
	"[TASK WORK LEDGER] Completion is HELD: the work ledger is complete, but 1 background terminal " +
	"result has not been observed yet (job=cmd_REDACTED). Observe it with command_status " +
	'(its jobId, or { "allOutstanding": true }) before claiming completion.'

/** The `execution_stagnation_recovery` producer's text shape (redacted). */
export const STAGNATION_RECOVERY_TEXT =
	"[SYSTEM] Execution has stalled: the last 5 consecutive execution round(s) produced no productive step. " +
	"State the single smallest useful experiment or edit that would move this task forward, then perform it now."

/** The session record status of the historical incident. */
export const DEV01_SESSION_STATUS: string = "cancelled"

/** `SdkTaskHistory.getClineMessages` derives this from the session status. */
export const DEV01_FINAL_TURN_COMPLETED = DEV01_SESSION_STATUS === "completed"

export interface BuildDev01Options {
	/**
	 * Drop the six `[TASK WORK LEDGER] Completion is HELD` continuations while
	 * keeping everything else. This is the single-variable discriminator that
	 * isolates the historical held-completion vocabulary as the cause of the
	 * misclassification.
	 */
	omitTwlHeldContinuations?: boolean
}

/**
 * Builds the reduced DEV-01 message sequence in HISTORICAL SOURCE ORDER.
 *
 * The ordering is the load-bearing part of the fixture: each of attempts
 * #1..#6 is immediately followed by the TWL held continuation, and the two
 * `execution_stagnation_recovery` controls sit between attempt #2 and #3 and
 * between attempt #4 and #5 respectively. Attempt #7 is the transcript's last
 * message and has NO held continuation after it.
 */
export function buildDev01RedactedTranscript(options: BuildDev01Options = {}): FixtureMessage[] {
	const messages: FixtureMessage[] = []
	let clock = 1

	const pushTwlHeld = () => {
		if (options.omitTwlHeldContinuations) return
		messages.push({
			role: "user",
			id: `twl-held-${clock}`,
			ts: clock++,
			metadata: { userRunSpan: 0 },
			content: [{ type: "text", text: TWL_HELD_COMPLETION_TEXT }],
		} as FixtureMessage)
	}

	const submitAttempt = (index: number) => {
		const toolUseId = DEV01_COMPLETION_TOOL_USE_IDS[index]
		messages.push({
			role: "assistant",
			id: `assistant-completion-${index + 1}`,
			ts: clock++,
			content: [
				{
					type: "tool_use",
					id: toolUseId,
					name: "submit_and_exit",
					input: { summary: SUMMARY_BY_ATTEMPT[toolUseId], verified: true },
				},
			],
		} as FixtureMessage)
		messages.push({
			role: "user",
			id: `tool-result-completion-${index + 1}`,
			ts: clock++,
			content: [
				{
					type: "tool_result",
					tool_use_id: toolUseId,
					name: "submit_and_exit",
					content: "submitted (verified=true)",
				},
			],
		} as FixtureMessage)
	}

	const stagnationRecovery = (attemptOrdinal: number) => {
		messages.push({
			role: "user",
			id: `runtime-control-recovery-${attemptOrdinal}`,
			ts: clock++,
			metadata: {
				displayRole: "system",
				runtimeAuthority: "execution_stagnation_recovery",
				executionStagnationRecoveryAttemptRef: `recovery_attempt_run_lnBFZWdF_${attemptOrdinal}`,
				userRunSpan: 0,
			},
			content: [{ type: "text", text: STAGNATION_RECOVERY_TEXT }],
		} as FixtureMessage)
	}

	messages.push({
		role: "user",
		id: "task-prompt",
		ts: clock++,
		metadata: { userRunSpan: 0 },
		content: [{ type: "text", text: '<user_input mode="act"># ACT task (redacted)</user_input>' }],
	} as FixtureMessage)

	// attempt #1 (msgIdx 183/184) -> TWL held (185)
	submitAttempt(0)
	pushTwlHeld()

	// attempt #2 (msgIdx 188/189) -> TWL held (190) -> stagnation recovery 1 (193)
	submitAttempt(1)
	pushTwlHeld()
	stagnationRecovery(1)

	// attempt #3 (msgIdx 194/195) -> TWL held (196)
	submitAttempt(2)
	pushTwlHeld()

	// attempt #4 (msgIdx 201/202) -> TWL held (203) -> stagnation recovery 2 (206)
	submitAttempt(3)
	pushTwlHeld()
	stagnationRecovery(2)

	// attempt #5 (msgIdx 209/210) -> TWL held (211)
	submitAttempt(4)
	pushTwlHeld()

	// attempt #6 (msgIdx 214/215) -> TWL held (216)
	submitAttempt(5)
	pushTwlHeld()

	// attempt #7 (msgIdx 217/218) -> transcript ends; NO held continuation
	submitAttempt(6)

	return messages
}
