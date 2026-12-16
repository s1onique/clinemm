/**
 * ACT-CLINEMM-BJCC-04 (W7) — executable witnesses for the PURE background-job
 * presentation projection.
 *
 * These are production-seam tests over the actual selector the panel renders
 * from, not snapshot assertions. Each case names the truthfulness property it
 * pins so a mutation of the selector's decision conditions is discriminating.
 */
import type { ClineMessage, QueuedPrompt } from "@shared/ExtensionMessage"
import { describe, expect, it } from "vitest"
import {
	classifyQueuedPrompts,
	formatCompactSummary,
	projectBackgroundJobPanel,
	projectRuntimeActivity,
} from "../backgroundJobPanelProjection"

function commandRow(jobId: string, command = "sleep 600"): ClineMessage {
	return {
		ts: 1,
		type: "say",
		say: "command",
		text: `${command}\nOutput:\n{"status":"running","jobId":"${jobId}","elapsedMs":1,"stdout":""}`,
		commandCompleted: false,
		commandExecutionDisposition: "backgrounded",
	}
}

function wake(jobId: string): QueuedPrompt {
	return { id: `wake-${jobId}`, prompt: "terminal wake", delivery: "queue", attachmentCount: 0, jobId }
}

function operatorMessage(id: string): QueuedPrompt {
	return { id, prompt: "operator text", delivery: "queue", attachmentCount: 0 }
}

describe("BJCC-04 / W1 — summary counting and scope", () => {
	it("counts running and in-task terminal jobs separately", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_a: "running", cmd_b: "exited" },
			taskMessages: [commandRow("cmd_a"), commandRow("cmd_b")],
		})
		expect(projection.summary.runningCount).toBe(1)
		expect(projection.summary.terminalCount).toBe(1)
		expect(projection.runningRows.map((r) => r.jobId)).toEqual(["cmd_a"])
		expect(projection.terminalRows.map((r) => r.jobId)).toEqual(["cmd_b"])
	})

	it("RENDERS RUNNING JOBS FIRST", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_1: "exited", cmd_2: "running" },
			taskMessages: [commandRow("cmd_1"), commandRow("cmd_2")],
		})
		expect(projection.rows.map((r) => r.jobId)[0]).toBe("cmd_2")
	})
})

describe("BJCC-04 / W6 — session/task fencing", () => {
	it("EXCLUDES a terminal job whose identity is absent from this task's transcript", () => {
		const projection = projectBackgroundJobPanel({
			// A foreign session's permanently-retained terminal row.
			backgroundCommandJobStates: { cmd_foreign: "containment_failed" },
			taskMessages: [commandRow("cmd_mine")],
		})
		expect(projection.rows.map((r) => r.jobId)).not.toContain("cmd_foreign")
		expect(projection.summary.terminalCount).toBe(0)
	})

	it("keeps a RUNNING job in scope even without a transcript row (live liveness authority)", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_live: "running" },
			taskMessages: [],
		})
		expect(projection.rows.map((r) => r.jobId)).toEqual(["cmd_live"])
	})
})

describe("BJCC-04 / W1 — terminal presentation vocabulary", () => {
	const cases: Array<[string, string]> = [
		["running", "Running"],
		["exited", "Exited — exit code unavailable"],
		["cancelled", "Cancelled"],
		["deadline_exceeded", "Deadline exceeded"],
		["spawn_failed", "Failed to start"],
		["containment_failed", "Containment failed — execution shutdown unconfirmed"],
		["terminal", "Terminated — outcome unavailable"],
	]

	for (const [state, label] of cases) {
		it(`renders the canonical label for "${state}"`, () => {
			const projection = projectBackgroundJobPanel({
				backgroundCommandJobStates: { cmd_x: state },
				taskMessages: [commandRow("cmd_x")],
			})
			expect(projection.rows[0]?.stateLabel).toBe(label)
		})
	}

	it("MIXED TERMINAL STATES keep their EXACT outcomes (no collapse to Completed)", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: {
				cmd_ok: "exited",
				cmd_stop: "cancelled",
				cmd_dead: "deadline_exceeded",
			},
			taskMessages: [commandRow("cmd_ok"), commandRow("cmd_stop"), commandRow("cmd_dead")],
		})
		const labels = Object.fromEntries(projection.rows.map((r) => [r.jobId, r.stateLabel]))
		expect(labels.cmd_ok).toBe("Exited — exit code unavailable")
		expect(labels.cmd_stop).toBe("Cancelled")
		expect(labels.cmd_dead).toBe("Deadline exceeded")
	})

	it("CONTAINMENT FAILURE is flagged as a failure and never reads as success", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_cf: "containment_failed" },
			taskMessages: [commandRow("cmd_cf")],
		})
		expect(projection.rows[0]?.isFailure).toBe(true)
		expect(projection.rows[0]?.stateLabel).toContain("Containment failed")
		expect(projection.rows[0]?.stateLabel).not.toBe("Completed")
	})

	it("an UNRECOGNISED host state remains VISIBLY UNKNOWN (never silently success)", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_new: "some_future_state" },
			taskMessages: [commandRow("cmd_new")],
		})
		expect(projection.rows[0]?.executionState).toBe("unknown")
		expect(projection.rows[0]?.stateLabel).toBe("Unknown state")
	})

	it("MISSING EXIT CODE is reported honestly, never guessed as 0", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_e: "exited" },
			taskMessages: [commandRow("cmd_e")],
		})
		expect(projection.rows[0]?.exitCodeLabel).toBe("Exit code unavailable")
	})

	it("EXIT CODE is projected EXACTLY when the host published one, and ELAPSED is absent when it did not", () => {
		// The host's own command envelope is the only exit-code authority. Here it
		// published no `exitCode` and no `elapsedMs`.
		const bare: ClineMessage = {
			ts: 1,
			type: "say",
			say: "command",
			text: `sleep 1\nOutput:\n{"status":"exited","jobId":"cmd_bare","stdout":""}`,
			commandCompleted: true,
		}
		const noHostFacts = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_bare: "exited" },
			taskMessages: [bare],
		})
		expect(noHostFacts.rows[0]?.exitCodeLabel).toBe("Exit code unavailable")
		// No host-reported elapsed value ⇒ NOTHING is rendered (never fabricated).
		expect(noHostFacts.rows[0]?.elapsedLabel).toBeUndefined()

		const rich: ClineMessage = {
			ts: 2,
			type: "say",
			say: "command",
			text: `sleep 1\nOutput:\n{"status":"exited","jobId":"cmd_rich","exitCode":7,"elapsedMs":2500,"stdout":""}`,
			commandCompleted: true,
		}
		const withHostFacts = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_rich: "exited" },
			taskMessages: [rich],
		})
		expect(withHostFacts.rows[0]?.exitCodeLabel).toBe("Exit code 7")
		expect(withHostFacts.rows[0]?.elapsedLabel).toContain("2.5s")
		// BJCC-05 (W3.6): the host-reported value is explicitly NOT a final
		// execution duration.
		expect(withHostFacts.rows[0]?.elapsedLabel).toContain("measured at publication")
		expect(withHostFacts.rows[0]?.elapsedLabel).toContain("not a final duration")
	})

	it("a RUNNING job never renders a live elapsed value (no polling, no fabricated clock)", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_r: "running" },
			taskMessages: [commandRow("cmd_r")],
		})
		expect(projection.rows[0]?.isRunning).toBe(true)
		expect(projection.rows[0]?.elapsedLabel).toBeUndefined()
	})
})

describe("BJCC-04 / W5 — queued message grouping", () => {
	it("NINE TERMINAL WAKES yield the truthful grouped count, not a job count", () => {
		const prompts = Array.from({ length: 9 }, (_, i) => wake(`cmd_w${i}`))
		const summary = classifyQueuedPrompts(prompts)
		expect(summary.pendingTerminalWakeCount).toBe(9)
		// Queue-entry cardinality is NOT unique-job cardinality and is NOT a
		// prediction of future provider dispatches.
		expect(summary.queuedOperatorMessageCount).toBe(0)
		expect(summary.runtimeContinuationCount).toBe(0)
	})

	it("distinguishes operator messages, terminal wakes and runtime continuations", () => {
		const summary = classifyQueuedPrompts([
			operatorMessage("op-1"),
			operatorMessage("op-2"),
			wake("cmd_1"),
			{
				id: "cc-1",
				prompt: "continuation",
				delivery: "queue",
				attachmentCount: 0,
				runtimeControlKind: "completion_continuation_control",
			},
		])
		expect(summary.queuedOperatorMessageCount).toBe(2)
		expect(summary.pendingTerminalWakeCount).toBe(1)
		expect(summary.runtimeContinuationCount).toBe(1)
	})

	it("an OPERATOR message is never counted as a terminal wake", () => {
		const summary = classifyQueuedPrompts([operatorMessage("op-1")])
		expect(summary.pendingTerminalWakeCount).toBe(0)
	})

	it("a queued wake is projected onto its job row as pending delivery", () => {
		const projection = projectBackgroundJobPanel({
			backgroundCommandJobStates: { cmd_w: "exited" },
			taskMessages: [commandRow("cmd_w")],
			queuedPrompts: [wake("cmd_w")],
		})
		expect(projection.rows[0]?.hasPendingTerminalWake).toBe(true)
	})
})

describe("BJCC-04 / W3 — truthful runtime activity", () => {
	it("GENERATING requires an actual modelStreaming authority signal", () => {
		const withSignal = projectRuntimeActivity({
			thinkingPresentation: { modelStreaming: true, source: "shadow", seq: 1 },
			turnState: { phase: "streaming", seq: 1 },
			runningCount: 0,
			pendingTerminalWakeCount: 0,
		})
		expect(withSignal.primaryLabel).toBe("Generating")

		// Phase alone is NOT sufficient authority for "Generating"...
		const withoutSignal = projectRuntimeActivity({
			turnState: { phase: "streaming", seq: 1 },
			runningCount: 0,
			pendingTerminalWakeCount: 0,
		})
		// ...and BJCC-04-C1 (W2): the ABSENCE of model-output evidence is not
		// evidence of tool execution either. The delivered selector manufactured
		// "Executing tool" from a missing signal.
		expect(withoutSignal.kind).toBe("working")
		expect(withoutSignal.primaryLabel).toBe("Working — model output not observed")
		expect(withoutSignal.primaryLabel).not.toBe("Executing tool")
		expect(withoutSignal.primaryLabel).not.toContain("Executing")
		// The provider-request lifetime is not asserted from model-output evidence.
		expect(withSignal.primaryLabel).not.toContain("request")
	})

	it("ACTIVE PROVIDER REQUEST PLUS RUNNING JOBS keeps both facts distinct", () => {
		const activity = projectRuntimeActivity({
			thinkingPresentation: { modelStreaming: true, source: "shadow", seq: 1 },
			turnState: { phase: "streaming", seq: 1 },
			runningCount: 2,
			pendingTerminalWakeCount: 0,
		})
		expect(activity.primaryLabel).toBe("Generating")
		expect(activity.secondaryBackgroundLabels).toContain("2 background commands running")
	})

	it("NINE PENDING WAKES alongside Generating produce the secondary background line", () => {
		const activity = projectRuntimeActivity({
			thinkingPresentation: { modelStreaming: true, source: "shadow", seq: 1 },
			turnState: { phase: "streaming", seq: 1 },
			runningCount: 0,
			pendingTerminalWakeCount: 9,
		})
		expect(activity.primaryLabel).toBe("Generating")
		expect(activity.secondaryBackgroundLabels).toContain("9 background results pending delivery")
	})

	it("COMPLETION HOLD: a completed phase with pending delivery is NOT shown as Completed", () => {
		const activity = projectRuntimeActivity({
			turnState: { phase: "completed", seq: 4 },
			runningCount: 0,
			pendingTerminalWakeCount: 1,
		})
		expect(activity.kind).toBe("background_results_pending")
		expect(activity.primaryLabel).not.toBe("Completed")
	})

	it("a completed phase with nothing pending still reads Completed", () => {
		const activity = projectRuntimeActivity({
			turnState: { phase: "completed", seq: 4 },
			runningCount: 0,
			pendingTerminalWakeCount: 0,
		})
		expect(activity.primaryLabel).toBe("Completed")
	})

	it("IDLE is never equivalent to COMPLETED", () => {
		const idle = projectRuntimeActivity({
			turnState: { phase: "idle", seq: 2 },
			runningCount: 0,
			pendingTerminalWakeCount: 0,
		})
		expect(idle.primaryLabel).toBe("Idle")
		expect(idle.primaryLabel).not.toBe("Completed")
	})

	it("HOST-OWNED WAIT is never inferred: no activity is manufactured without an authority", () => {
		const activity = projectRuntimeActivity({
			turnState: undefined,
			runningCount: 1,
			pendingTerminalWakeCount: 0,
		})
		expect(activity.primaryLabel).toBe("Activity unavailable")
		expect(activity.primaryLabel).not.toContain("Waiting")
	})

	it("preserves the incumbent waiting-for-user semantics", () => {
		const activity = projectRuntimeActivity({
			turnState: { phase: "awaiting_followup", seq: 3 },
			runningCount: 0,
			pendingTerminalWakeCount: 0,
		})
		expect(activity.primaryLabel).toBe("Waiting for user")
	})
})

describe("BJCC-04 / W1 — compact summary and missing-field fallback", () => {
	it("states the task scope of the terminal count", () => {
		const text = formatCompactSummary({
			runningCount: 2,
			terminalCount: 3,
			pendingTerminalWakeCount: 9,
			queuedOperatorMessageCount: 0,
			runtimeContinuationCount: 0,
		})
		expect(text).toContain("2 running")
		expect(text).toContain("3 finished commands in this task")
		expect(text).toContain("9 pending delivery")
	})

	it("HONEST FALLBACK: an entirely absent projection yields no content", () => {
		const projection = projectBackgroundJobPanel({})
		expect(projection.hasContent).toBe(false)
		expect(projection.rows).toEqual([])
		expect(projection.activity.primaryLabel).toBe("Activity unavailable")
	})

	it("HONEST FALLBACK: a wake without a job row still surfaces as content", () => {
		const projection = projectBackgroundJobPanel({ queuedPrompts: [wake("cmd_orphan")] })
		expect(projection.hasContent).toBe(true)
		expect(projection.summary.pendingTerminalWakeCount).toBe(1)
	})

	it("is deterministic for the same host snapshot (no hidden state)", () => {
		const input = {
			backgroundCommandJobStates: { cmd_a: "running" },
			taskMessages: [commandRow("cmd_a")],
			queuedPrompts: [wake("cmd_a")],
		}
		expect(projectBackgroundJobPanel(input)).toEqual(projectBackgroundJobPanel(input))
	})
})
