/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) — W5 / BOUNDED FINAL QUALIFICATION
 *
 * OBLIGATION 1 (this file): exercise the ACTUAL SDK tool-result serialization
 * and the model-visible message boundary at the MAXIMUM supported receipt
 * cardinality, and establish that every SETTLED identity's required terminal
 * disposition remains available to the model — including FAILED and CANCELLED
 * results.
 *
 * Why this is a DIFFERENT witness than `completion-drain-batch-drain01`:
 * that sibling test only inspects the tool's PRE-serialization `results` array.
 * Conservation at the pre-serialization array is NOT conservation at the
 * delivery boundary. This witness therefore:
 *
 *   1. runs the REAL batch `command_status({ allOutstanding: true })` against
 *      the REAL `BackgroundNotifyCoordinator` + `CommandJobManager` at
 *      N = 1/16/64/128/256 (256 == `MAX_OBSERVATION_CAPACITY`, the maximum
 *      supported receipt cardinality);
 *   2. wraps the tool's returned output into the EXACT `tool-result`
 *      `AgentMessage` the runtime builds at `agent-runtime.ts:9995-10003`
 *      (`{ type: "tool-result", output: result.output, isError }`);
 *   3. projects that message through the CANONICAL model-visible boundary
 *      `toProviderVisibleMessages(...)` — the SAME projection `@cline/core`'s
 *      `agentMessagesToMessages()` delegates to — and serializes the result the
 *      way the provider receives it; and
 *   4. asserts, on the PROJECTED output, that every identity AND its terminal
 *      disposition (state / exitCode / signal / observation) survives,
 *      including failed and cancelled outcomes, and that the serialized
 *      model-visible string carries each identity by name.
 *
 * Deterministic fixtures only. ZERO provider inference.
 */
import { toProviderVisibleMessages } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_OBSERVATION_CAPACITY,
	MAX_TERMINAL_RECEIPTS,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool, type CommandStatusOutput } from "../command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => "default", getGlobalStateKey: () => undefined, setGlobalState: vi.fn() }),
	},
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
})

const SESSION = "session-hce01-w5"
const TASK = "task-hce01-w5"

function jobId(i: number): string {
	return `job_hce01w5_${String(i).padStart(4, "0")}_bbbbbbbbbb`
}

interface Disposition {
	terminalState: "exited" | "cancelled"
	exitCode: number | undefined
	reason: string | undefined
}

/**
 * A deterministic three-way disposition cycle so every cardinality slice
 * carries the success, failed and cancelled classes (N >= 3). `i % 3`:
 *   0 -> SUCCESS   (exited, exit 0)
 *   1 -> FAILED    (exited, exit 1)
 *   2 -> CANCELLED (cancelled, reason SIGTERM)
 */
function dispositionFor(i: number): Disposition {
	switch (i % 3) {
		case 0:
			return { terminalState: "exited", exitCode: 0, reason: undefined }
		case 1:
			return { terminalState: "exited", exitCode: 1, reason: undefined }
		default:
			return { terminalState: "cancelled", exitCode: undefined, reason: "SIGTERM" }
	}
}

function makeHarness(): {
	notifyCoordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	statusTool: ReturnType<typeof createCommandStatusTool>
} {
	let now = 0
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const manager = new CommandJobManager({
		spawnFactory: () => {
			throw new Error("no spawn in this witness")
		},
		terminalPostconditionProbe: () => "gone",
	})
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: notifyCoordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
	})
	return { notifyCoordinator, manager, statusTool }
}

interface Seeded {
	jobId: string
	disposition: Disposition
	/** Which receipt store backed this obligation (primary vs capacity-drop). */
	observation: "evicted_receipt" | "capacity_drop"
}

/**
 * Seed `n` genuinely-outstanding owned terminal identities with a mix of
 * success / failed / cancelled outcomes. Each identity records a non-notify
 * terminal observation (the launch-time registration) PLUS a compact terminal
 * receipt carrying its terminal classification. Receipts fill the primary store
 * first; once `MAX_TERMINAL_RECEIPTS` is reached they spill to the secondary
 * capacity-drop store, so at N=256 BOTH settlement observation paths run.
 */
function seed(n: number, coord: BackgroundNotifyCoordinator): Seeded[] {
	const seeded: Seeded[] = []
	for (let i = 0; i < n; i += 1) {
		const jid = jobId(i)
		const disposition = dispositionFor(i)
		coord.recordNonNotifyTerminalObservation({ jobId: jid, sessionId: SESSION, taskId: TASK })
		coord.recordTerminalReceipt({
			jobId: jid,
			sessionId: SESSION,
			taskId: TASK,
			terminalState: disposition.terminalState,
			exitCode: disposition.exitCode,
			reason: disposition.reason,
			isContainmentFailed: false,
		})
		seeded.push({
			jobId: jid,
			disposition,
			observation: i < MAX_TERMINAL_RECEIPTS ? "evicted_receipt" : "capacity_drop",
		})
	}
	return seeded
}

function countOccurrences(haystack: string, needle: string): number {
	return haystack.split(needle).length - 1
}

const CARDINALITIES = [1, 16, 64, 128, MAX_OBSERVATION_CAPACITY] as const


describe("HCE-01 W5 — model-visible boundary preserves every settled identity (incl. failed/cancelled)", () => {
	it(`uses the true maximum supported receipt cardinality (${MAX_OBSERVATION_CAPACITY})`, () => {
		// Guards the "maximum supported cardinality" claim against drift.
		expect(MAX_OBSERVATION_CAPACITY).toBe(256)
	})

	for (const N of CARDINALITIES) {
		it(`N=${N}: batch drain output survives the SDK tool-result + provider-visible boundary with every disposition`, async () => {
			const { notifyCoordinator, manager, statusTool } = makeHarness()
			try {
				const seeded = seed(N, notifyCoordinator)
				expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(N)

				// ONE model-facing observation operation — the real tool.
				const toolOutput = (await statusTool.execute(
					{ allOutstanding: true },
					{ sessionId: SESSION, agentId: "test-agent", iteration: 1 },
				)) as CommandStatusOutput[]

				// The runtime stores `result.output` verbatim on the tool-result
				// AgentMessage part (agent-runtime.ts:9995-10003). Reproduce that
				// exact envelope, then cross the CANONICAL model-visible boundary.
				const toolResultMessage = {
					role: "tool" as const,
					content: [
						{
							type: "tool-result" as const,
							toolCallId: "call-hce01-w5",
							toolName: "command_status",
							output: toolOutput,
							isError: false,
						},
					],
				}
				const projected = toProviderVisibleMessages([
					toolResultMessage,
				] as unknown as Parameters<typeof toProviderVisibleMessages>[0])
				// What the provider receives — the serialized model-visible form.
				const modelVisible = JSON.stringify(projected)

				// Extract the PROJECTED tool_result content (NOT the pre-serialization
				// `toolOutput` local): this is the content the model can actually see.
				const blocks = projected.flatMap((m) => (Array.isArray(m.content) ? m.content : []))
				const toolResultBlock = blocks.find((b) => b.type === "tool_result") as
					| { type: "tool_result"; content: unknown }
					| undefined
				expect(toolResultBlock).toBeDefined()

				const projectedOutput = toolResultBlock?.content as CommandStatusOutput[]
				expect(Array.isArray(projectedOutput)).toBe(true)
				const envelope = projectedOutput[0]
				// Aggregate acknowledgement is truthful…
				expect(envelope?.ok).toBe(true)
				expect(envelope?.allOutstanding).toBe(true)
				const results = envelope?.results ?? []
				// …and there is one entry PER identity (no count-only ack).
				expect(results.length).toBe(N)

				// Every settled identity's terminal disposition remains available to
				// the model, INCLUDING failed and cancelled results.
				for (const entry of seeded) {
					const result = results.find((r) => r.jobId === entry.jobId)
					expect(result, `identity ${entry.jobId} must be present in the model-visible result`).toBeDefined()
					expect(result?.ok).toBe(true)
					expect(result?.state).toBe(entry.disposition.terminalState)
					if (entry.disposition.exitCode !== undefined) {
						expect(result?.exitCode).toBe(entry.disposition.exitCode)
					} else {
						expect(result?.exitCode).toBeUndefined()
					}
					if (entry.disposition.reason !== undefined) {
						expect(result?.signal).toBe(entry.disposition.reason)
					}
					// The settlement observation distinction survives too.
					expect(result?.observation).toBe(entry.observation)
					// The serialized model-visible string names this identity.
					expect(modelVisible).toContain(entry.jobId)
				}

				// The whole outstanding set is genuinely drained (no stranded tail).
				expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
				expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([])

				// Disposition coverage: the serialized boundary carries EXACTLY the
				// seeded counts of each terminal class — failed and cancelled are
				// not collapsed or dropped.
				const expectedExited = seeded.filter((s) => s.disposition.terminalState === "exited").length
				const expectedCancelled = seeded.filter((s) => s.disposition.terminalState === "cancelled").length
				const expectedFailed = seeded.filter(
					(s) => s.disposition.terminalState === "exited" && s.disposition.exitCode === 1,
				).length
				expect(countOccurrences(modelVisible, '"state":"exited"')).toBe(expectedExited)
				expect(countOccurrences(modelVisible, '"state":"cancelled"')).toBe(expectedCancelled)
				expect(countOccurrences(modelVisible, '"exitCode":1')).toBe(expectedFailed)
				if (expectedCancelled > 0) {
					expect(modelVisible).toContain('"signal":"SIGTERM"')
				}
			} finally {
				notifyCoordinator.dispose()
				await manager.dispose()
			}
		})
	}
})

