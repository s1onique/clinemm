/**
 * ACT-CLINEMM-BJCC-06 (W1/W2) — PRODUCER-SEAM WITNESS for the live incident.
 *
 * THE INCIDENT (ACT-CLINEMM-VP-01, 2026-12-16, runtime 4.1.26-b705825a1)
 * ----------------------------------------------------------------------
 * A `run_commands` tool call returned the canonical RUNNING envelope
 *
 *   {"status":"running","jobId":"cmd_...","elapsedMs":15001,
 *    "deadlineRemainingMs":584999,"outputTruncated":false,"stdout":"...",
 *    "await":{"tool":"command_status", ...}}
 *
 * The managed CommandJob stayed alive for a further ~26 s and only then
 * exited 0. The command CARD nevertheless read "Completed".
 *
 * WHAT THIS FILE PINS
 * -------------------
 * The message-translator is the SINGLE producer of the `say: "command"` row.
 * For a running envelope it MUST stamp `commandCompleted: false` and
 * `commandExecutionDisposition: "backgrounded"` — that pair is the ONLY
 * signal the webview card has for "the launched command did not terminate".
 *
 * The fixtures below reproduce the HISTORICAL envelopes verbatim (including
 * the model-facing `await` affordance added by
 * `vscode-run-commands-tool.ts`) wrapped in the EXACT `AgentEvent`
 * `content_end` shape the runtime publishes. Nothing is manufactured: the
 * pre-BJCC-06 regression witness instead hand-wrote
 * `commandExecutionDisposition: "backgrounded"` into its fixture, which is
 * why it passed while the installed product displayed "Completed".
 */
import type { AgentEvent, CoreSessionEvent } from "@cline/core"
import { describe, expect, it } from "vitest"

import { MessageTranslatorState, translateSessionEvent } from "../message-translator"

/** One translated `say: "command"` row (the command card's only input). */
interface ProducedCommandRow {
	commandCompleted?: boolean
	commandExecutionDisposition?: string
	text?: string
}

function event(payload: AgentEvent): CoreSessionEvent {
	return { type: "agent_event", payload: { sessionId: "s-bjcc06", event: payload } }
}

/**
 * Drive the REAL producer: streaming tool start → content_end carrying the
 * supplied tool output. Returns the finalized command row.
 */
function produceCommandRow(input: { toolOutput: unknown; commands?: string[]; error?: string }): ProducedCommandRow {
	const state = new MessageTranslatorState()
	translateSessionEvent(
		event({
			type: "content_start",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-bjcc06",
			input: { commands: input.commands ?? ["sleep 600"] },
		} as AgentEvent),
		state,
	)
	const result = translateSessionEvent(
		event({
			type: "content_end",
			contentType: "tool",
			toolName: "run_commands",
			toolCallId: "call-bjcc06",
			output: input.toolOutput,
			...(input.error !== undefined ? { error: input.error } : {}),
		} as AgentEvent),
		state,
	)
	const row = result.messages.find((message) => message.say === "command")
	expect(row).toBeDefined()
	return row as ProducedCommandRow
}

/**
 * The HISTORICAL incident envelope for job `cmd_mxpickl1uyhujn7h`
 * (session 1797387623344_boh12, tool-return boundary 1797387916240).
 * Captured verbatim from the session store: the command used NO shell-level
 * backgrounding, yet the managed job ran for a further ~26 s.
 */
const HISTORICAL_RUNNING_ENVELOPE = JSON.stringify({
	status: "running",
	jobId: "cmd_mxpickl1uyhujn7h",
	elapsedMs: 15001,
	deadlineRemainingMs: 584999,
	outputTruncated: false,
	stdout: "09f4db35840dbe7742a4c5ee9e2ba519e9d41c9c\n",
	await: {
		tool: "command_status",
		jobId: "cmd_mxpickl1uyhujn7h",
		waitMs: 30000,
		instruction:
			"The command is still running; its terminal outcome is not established yet. " +
			'If you need its result, observe this existing job with command_status. If you are blocked SOLELY on the final result, use {"jobId":"cmd_mxpickl1uyhujn7h","awaitTerminal":true}: ' +
			"the host waits for the authoritative terminal outcome in ONE invocation and charges no further request.",
	},
})

/**
 * The HISTORICAL incident envelope for job `cmd_mxpib4jjdz1jzrpr`, whose
 * command DID use shell-level asynchronous execution (`(...) & echo started`).
 */
const HISTORICAL_SHELL_BACKGROUNDED_ENVELOPE = JSON.stringify({
	status: "running",
	jobId: "cmd_mxpib4jjdz1jzrpr",
	elapsedMs: 15001,
	deadlineRemainingMs: 584999,
	outputTruncated: false,
	stdout: "started\n",
	await: {
		tool: "command_status",
		jobId: "cmd_mxpib4jjdz1jzrpr",
		waitMs: 30000,
		instruction: "The command is still running; its terminal outcome is not established yet.",
	},
})

describe("ACT-CLINEMM-BJCC-06 / W1 — producer stamps the non-terminal execution state", () => {
	it("W1-01 the HISTORICAL running envelope is non-terminal and backgrounded", () => {
		const row = produceCommandRow({ toolOutput: HISTORICAL_RUNNING_ENVELOPE })
		// A successful LAUNCH is not a completed EXECUTION.
		expect(row.commandCompleted).toBe(false)
		expect(row.commandExecutionDisposition).toBe("backgrounded")
	})

	it("W1-02 the same envelope delivered as ToolOperationResult[] is equally non-terminal", () => {
		const row = produceCommandRow({
			toolOutput: [
				{
					query: "git rev-parse HEAD",
					result: HISTORICAL_RUNNING_ENVELOPE,
					success: true,
				},
			],
		})
		expect(row.commandCompleted).toBe(false)
		expect(row.commandExecutionDisposition).toBe("backgrounded")
	})

	it("W1-03 shell-level backgrounding produces the same non-terminal projection", () => {
		const row = produceCommandRow({
			toolOutput: [{ query: "(sleep 600) & echo started", result: HISTORICAL_SHELL_BACKGROUNDED_ENVELOPE, success: true }],
		})
		expect(row.commandCompleted).toBe(false)
		expect(row.commandExecutionDisposition).toBe("backgrounded")
	})

	it("W1-04 the produced row carries the exact job identity for the card and the panel", () => {
		const row = produceCommandRow({ toolOutput: HISTORICAL_RUNNING_ENVELOPE })
		expect(row.text).toContain('"jobId":"cmd_mxpickl1uyhujn7h"')
	})

	it("W1-05 a terminal result IS completed (the distinction is not a blanket suppression)", () => {
		const row = produceCommandRow({ toolOutput: [{ query: "true", result: "", success: true }] })
		expect(row.commandCompleted).toBe(true)
	})

	/**
	 * THE HISTORICAL INCIDENT CALL (session 1797387623344_boh12, message
	 * ts 1797387848798): ONE `run_commands` call carrying TWO commands. The
	 * FIRST finished (its result is ordinary terminal text carrying the
	 * engine's trailing `[command-job-id]` line); the SECOND returned the
	 * RUNNING envelope for `cmd_mxpib4jjdz1jzrpr`, which stayed alive for a
	 * further ~25 s. The card read "Completed".
	 */
	it("W2-01 THE INCIDENT: a multi-command call whose LAST command is still running must not read completed", () => {
		const row = produceCommandRow({
			commands: ["git commit -q -m x && git rev-parse HEAD", "(sleep 600) & echo started"],
			toolOutput: [
				{
					query: "git commit -q -m x && git rev-parse HEAD",
					result: "ea9c6f51503d9f59a8a4da8399668728620a3223\n[command-job-id] cmd_mxpib4jjzotfdfta",
					success: true,
				},
				{
					query: "(sleep 600) & echo started",
					result: HISTORICAL_SHELL_BACKGROUNDED_ENVELOPE,
					success: true,
				},
			],
		})
		expect(row.commandCompleted).toBe(false)
		expect(row.commandExecutionDisposition).toBe("backgrounded")
	})
})
