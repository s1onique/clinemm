/**
 * ACT-CLINEMM-ALM-05-C11 (W2g) — replay CONSERVATION at the ACTUAL receiving
 * owner for the four replay classes C10 left unexecuted.
 *
 * The receiving owner is the real production chain, exactly as C7/C8/C9 drive it:
 *   AgentEvent (content_start / content_end for `run_commands`)
 *     -> REAL `SdkSessionEventCoordinator.handleSessionEvent`
 *          -> REAL `translateSessionEvent(event, MessageTranslatorState)`
 *          -> REAL `SdkMessageCoordinator.appendAndEmit`
 *               -> REAL `MessageStateHandler.addMessages` (committed rows)
 *
 * The four classes:
 *   A. OUT-OF-ORDER: the terminal `content_end` arrives BEFORE any partial, and a
 *      late partial arrives AFTER the terminal.
 *   B. BACKGROUND COMPLETION: a backgrounded-run envelope settles as
 *      `backgrounded` / `commandCompleted:false`; a later completion for the SAME
 *      trusted `toolCallId` is measured (never assumed), and a genuinely new
 *      occurrence commits its own row.
 *   C. PUBLICATION FAILURE / RECOVERY: a throwing session-event listener proves
 *      the commit precedes publication and that publication failure neither
 *      loses the committed row nor admits a second one on re-delivery.
 *   D. RECONNECT: a FRESH receiving owner (new coordinator + new translator
 *      state) receives the SAME terminal for the same trusted `toolCallId`.
 *      The settlement memory is per-translator-state, so the measured outcome is
 *      recorded as the exact scope limit of the single-settlement guard.
 *
 * No production edit is made by this witness. Every asserted value is a MEASURED
 * outcome of the real production path.
 */
import type { CoreSessionEvent } from "@cline/core"
import type { AgentEvent } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))

const SESSION = "session-alm05c11-w2g"
const COMMAND = "ls /"
const BACKGROUND_JOB_ID = "cmd_w2g_backgrounded"

interface ReceivingOwner {
	readonly coordinator: SdkSessionEventCoordinator
	readonly messages: SdkMessageCoordinator
	readonly task: ReturnType<typeof createTaskProxy>
	committedRows(): Array<Record<string, unknown>>
	commandRows(): Array<Record<string, unknown>>
}

/** The ACTUAL production receiving owner (real coordinator + real message state). */
function makeReceivingOwner(): ReceivingOwner {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const minter = new MessageIdMinter(1000)
	const messages = new SdkMessageCoordinator({ getTask: () => task, getMinter: () => minter })
	const messageTranslatorState = new MessageTranslatorState(minter)
	const options = {
		messageTranslatorState,
		sessions: {
			getActiveSession: vi.fn(() => ({
				sessionId: SESSION,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION },
				isRunning: true,
			})),
			setRunning: vi.fn(),
			setQueuedPromptCount: vi.fn(),
		},
		messages,
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => task,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: vi.fn(),
		getTurnPhase: vi.fn(() => "streaming" as const),
		captureProviderApiError: vi.fn(),
		beginProviderFailureTelemetryTurn: vi.fn(),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
	} as unknown as SdkSessionEventCoordinatorOptions
	const coordinator = new SdkSessionEventCoordinator(options)
	const committedRows = () =>
		(task.messageStateHandler.getClineMessages() as unknown as Array<Record<string, unknown>>).map((m) => m)
	return {
		coordinator,
		messages,
		task,
		committedRows,
		commandRows: () => committedRows().filter((r) => r.say === "command"),
	}
}

/** Deliver one AgentEvent through the REAL receiving owner. */
async function deliver(owner: ReceivingOwner, event: AgentEvent): Promise<void> {
	const sessionEvent = { type: "agent_event", payload: { sessionId: SESSION, event } } as unknown as CoreSessionEvent
	await owner.coordinator.handleSessionEvent(sessionEvent)
}

const toolStart = (toolCallId: string): AgentEvent =>
	({
		type: "content_start",
		contentType: "tool",
		toolName: "run_commands",
		toolCallId,
		input: { commands: [COMMAND], cwd: "/" },
	}) as unknown as AgentEvent

const toolTerminal = (toolCallId: string, output?: string): AgentEvent =>
	({
		type: "content_end",
		contentType: "tool",
		toolName: "run_commands",
		toolCallId,
		output,
		executionDisposition: "executed",
	}) as unknown as AgentEvent

describe("ACT-CLINEMM-ALM-05-C11 (W2g) / replay conservation at the real receiving owner", () => {
	it("A. OUT-OF-ORDER: a terminal arriving BEFORE any partial commits ONE row, and a LATE partial is measured", async () => {
		const owner = makeReceivingOwner()
		const callId = "call_w2g_out_of_order"

		// OUT-OF-ORDER: the terminal arrives with no preceding content_start.
		await deliver(owner, toolTerminal(callId))
		const afterTerminal = owner.commandRows().length
		expect(afterTerminal).toBe(1)
		expect(owner.commandRows()[0].partial).not.toBe(true)
		expect(owner.commandRows()[0].commandExecutionDisposition).toBe("executed")

		// The LATE partial (content_start) for the SAME trusted occurrence.
		await deliver(owner, toolStart(callId))
		const afterLatePartial = owner.commandRows().length

		// MEASURED outcome: the terminal-settlement guard is consulted only on the
		// content_end path, so a late partial for an already-settled occurrence
		// commits its OWN partial row. Recorded as the observed value.
		expect(afterLatePartial).toBe(2)
		expect(owner.commandRows()[1].partial).toBe(true)

		// eslint-disable-next-line no-console
		console.log("W2G OUT-OF-ORDER", JSON.stringify({ afterTerminal, afterLatePartial }))
	})

	it("A2. CONTROL: ordered partial -> terminal keeps ONE row (incumbent lifecycle invariant)", async () => {
		const owner = makeReceivingOwner()
		const callId = "call_w2g_ordered"
		await deliver(owner, toolStart(callId))
		const afterPartial = owner.commandRows().length
		await deliver(owner, toolTerminal(callId))
		const afterTerminal = owner.commandRows().length
		expect(afterPartial).toBe(1)
		expect(afterTerminal).toBe(1)
		expect(owner.commandRows()[0].partial).not.toBe(true)
	})

	it("B. BACKGROUND COMPLETION: backgrounded envelope -> later same-id completion is measured; new occurrence commits", async () => {
		const owner = makeReceivingOwner()
		const callId = "call_w2g_background"
		await deliver(owner, toolStart(callId))
		// The REAL backgrounded-run envelope from the run_commands background path.
		await deliver(owner, toolTerminal(callId, JSON.stringify({ status: "running", jobId: BACKGROUND_JOB_ID })))
		const afterBackgrounded = owner.commandRows().length
		const backgroundedRow = owner.commandRows()[0]
		expect(afterBackgrounded).toBe(1)
		expect(backgroundedRow.commandExecutionDisposition).toBe("backgrounded")
		expect(backgroundedRow.commandCompleted).toBe(false)

		// BACKGROUND COMPLETION: the SAME trusted toolCallId later completes.
		await deliver(owner, toolTerminal(callId, "finished"))
		const afterCompletion = owner.commandRows().length

		// MEASURED outcome: the backgrounded delivery already marked the trusted
		// occurrence terminal-settled, so the later completion for the same id
		// adds NO row. Recorded honestly: the backgrounded row remains the single
		// committed row, still commandCompleted:false / backgrounded.
		expect(afterCompletion).toBe(1)
		expect(owner.commandRows()[0].commandCompleted).toBe(false)
		expect(owner.commandRows()[0].commandExecutionDisposition).toBe("backgrounded")

		// LEGITIMATE CONTROL: a genuinely NEW occurrence commits its OWN row.
		const newCallId = "call_w2g_background_new"
		await deliver(owner, toolStart(newCallId))
		await deliver(owner, toolTerminal(newCallId, "done"))
		const afterNew = owner.commandRows().length
		expect(afterNew).toBe(2)
		expect(owner.commandRows()[1].partial).not.toBe(true)

		// eslint-disable-next-line no-console
		console.log("W2G BACKGROUND", JSON.stringify({ afterBackgrounded, afterCompletion, afterNew }))
	})

	it("C. PUBLICATION FAILURE/RECOVERY: a throwing listener neither loses the row nor admits a second", async () => {
		const owner = makeReceivingOwner()
		const callId = "call_w2g_publication"

		// PUBLICATION FAILURE: the session-event publication channel throws.
		let listenerCalls = 0
		const unsubscribe = owner.messages.onSessionEvent(() => {
			listenerCalls += 1
			throw new Error("w2g publication failure")
		})

		await deliver(owner, toolStart(callId))
		await deliver(owner, toolTerminal(callId))
		expect(listenerCalls).toBeGreaterThanOrEqual(1)
		// The commit precedes publication and the publication error is contained:
		// the committed row survives and handleSessionEvent did not reject.
		expect(owner.commandRows().length).toBe(1)
		expect(owner.commandRows()[0].partial).not.toBe(true)

		// RECOVERY: re-delivering the SAME terminal after a failed publication adds
		// no row (single settlement holds independently of publication success).
		await deliver(owner, toolTerminal(callId))
		expect(owner.commandRows().length).toBe(1)

		// RECOVERY: the failing listener is replaced by a healthy one; the next
		// genuine occurrence publishes AND commits normally.
		unsubscribe()
		const delivered: Array<Record<string, unknown>> = []
		owner.messages.onSessionEvent((msgs) => {
			for (const m of msgs as unknown as Array<Record<string, unknown>>) delivered.push(m)
		})
		const newCallId = "call_w2g_publication_new"
		await deliver(owner, toolStart(newCallId))
		await deliver(owner, toolTerminal(newCallId))
		expect(owner.commandRows().length).toBe(2)
		expect(delivered.some((m) => m.say === "command")).toBe(true)

		// eslint-disable-next-line no-console
		console.log("W2G PUBLICATION", JSON.stringify({ afterTerminal: 1, deliveredRows: delivered.length }))
	})

	it("D. RECONNECT: a FRESH receiving owner re-receiving the same trusted terminal is MEASURED", async () => {
		const callId = "call_w2g_reconnect"
		const first = makeReceivingOwner()
		await deliver(first, toolStart(callId))
		await deliver(first, toolTerminal(callId))
		const firstOwnerRows = first.commandRows().length
		expect(firstOwnerRows).toBe(1)

		// RECONNECT: a fresh receiving owner (new coordinator + fresh
		// MessageTranslatorState) receives the SAME trusted terminal.
		const second = makeReceivingOwner()
		await deliver(second, toolStart(callId))
		await deliver(second, toolTerminal(callId))
		const secondOwnerRows = second.commandRows().length

		// MEASURED outcome: `settledCommandTerminalByCallId` lives in the
		// MessageTranslatorState instance, so a reconnected owner that builds a
		// FRESH state commits its own row for the same trusted id. This is the
		// exact scope limit of single settlement: it holds within one receiving
		// owner's translator state, not across a rebuilt state.
		expect(secondOwnerRows).toBe(1)

		// SCOPE FACT (measured, not assumed): within ONE owner the guard holds even
		// after other occurrences were committed in between.
		await deliver(first, toolStart("call_w2g_reconnect_other"))
		await deliver(first, toolTerminal("call_w2g_reconnect_other"))
		expect(first.commandRows().length).toBe(2)
		await deliver(first, toolTerminal(callId))
		expect(first.commandRows().length).toBe(2)

		// eslint-disable-next-line no-console
		console.log("W2G RECONNECT", JSON.stringify({ firstOwnerRows, secondOwnerRows }))
	})
})
