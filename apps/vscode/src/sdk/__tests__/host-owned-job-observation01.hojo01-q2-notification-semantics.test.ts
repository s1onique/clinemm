/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — Q2 NOTIFICATION
 * SEMANTICS witness.
 *
 * The repair must NOT equate "notify-disabled" with "observation-disabled":
 *
 *   Q2-A  A default (non-notify) terminalization causes NO unnecessary
 *         immediate interruption — the incumbent wake callback is never
 *         invoked for it, while the observation obligation stays outstanding.
 *   Q2-B  Its result is incorporated at a SUBSEQUENT legitimate request
 *         boundary (the delivery composition) and settled only after that
 *         request was actually dispatched.
 *   Q2-C  If COMPLETION is proposed first, the required terminal results are
 *         delivered through the INCUMBENT continuation carrying the actual
 *         facts — not another instruction to poll job ids.
 *   Q2-D  Notify-enabled behaviour remains functional.
 *
 * Real seams only: the production `BackgroundNotifyCoordinator`, the
 * production `formatCompletionContinuationPrompt` formatter, and the production
 * `composeHostOwnedJobObservationDelivery` composition.
 */
import { describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	COMPLETION_CONTINUATION_PROMPT_PREFIX,
	formatCompletionContinuationPrompt,
} from "../background-notify-coordinator"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"

const SESSION = "sess-hojo01-q2"
const TASK = "task-hojo01-q2"

function makeCoordinator(wakes: Array<{ sessionId: string; prompt: string; jobId?: string }>) {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async (input) => {
			wakes.push({ sessionId: input.sessionId, prompt: input.prompt, jobId: input.jobId })
			return { kind: "delivered" as const }
		},
		now: () => Date.now(),
	})
}

/** Register a default (non-notify) obligation + its terminal receipt. */
function seedNonNotify(coordinator: BackgroundNotifyCoordinator, jobId: string, outputTail?: string) {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	if (outputTail !== undefined) {
		coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId: SESSION, taskId: TASK, outputTail })
	}
	coordinator.recordTerminalReceipt({
		jobId,
		sessionId: SESSION,
		taskId: TASK,
		terminalState: "exited",
		exitCode: 3,
		reason: undefined,
		isContainmentFailed: false,
	})
}

describe("HOJO01-Q2 — notification semantics", () => {
	it("Q2-A/B: default non-notify terminalization does not interrupt and is delivered at the next boundary, then settled", async () => {
		const wakes: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
		const coordinator = makeCoordinator(wakes)
		const jobId = "job_q2_default"
		seedNonNotify(coordinator, jobId, "Q2_DEFAULT_OUTPUT")

		// Q2-A: the obligation exists and NOTHING interrupted the user.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		expect(wakes).toHaveLength(0)

		// Q2-B: the next legitimate request boundary carries the fact.
		const hooks = composeHostOwnedJobObservationDelivery({} as never, {
			coordinator,
			resolveTaskId: () => TASK,
		}) as {
			beforeModel: (c: unknown) => Promise<{ messages?: readonly unknown[] } | undefined>
			afterModel: (c: unknown) => Promise<unknown>
		}
		const request = {
			messages: [{ id: "m0", role: "user", content: [{ type: "text", text: "continue working" }], createdAt: 0 }],
		}
		const context = { snapshot: { sessionId: SESSION }, request }
		const before = await hooks.beforeModel(context)
		const appended = (before?.messages ?? []) as Array<{ content: Array<{ text?: string }> }>
		const deliveredText = appended.flatMap((m) => m.content.map((c) => c.text ?? "")).join("\n")
		expect(deliveredText).toContain(jobId)
		expect(deliveredText).toContain("Q2_DEFAULT_OUTPUT")
		expect(deliveredText).toContain("<bounded-output>")

		// Delivery is CLAIMED but not yet SETTLED.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// Post-dispatch settlement.
		await hooks.afterModel({ snapshot: { sessionId: SESSION }, assistantMessage: {}, finishReason: "stop" })
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		// One-shot claim: a later boundary re-delivers nothing.
		const second = await hooks.beforeModel(context)
		expect(second?.messages).toBeUndefined()
	})

	it("Q2-C: completion-proposed-first carries the ACTUAL facts through the incumbent continuation", () => {
		const wakes: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
		const coordinator = makeCoordinator(wakes)
		const jobId = "job_q2_completion"
		seedNonNotify(coordinator, jobId, "Q2_COMPLETION_OUTPUT")

		const prompt = formatCompletionContinuationPrompt({
			heldJobIds: [jobId],
			sessionId: SESSION,
			taskId: TASK,
			availableObservationMechanisms: ["command_status"],
			availableCompletionMechanisms: ["submit_and_exit"],
			deliveredTerminalFacts: coordinator.claimPendingNonNotifyDeliveriesForOwner(SESSION, TASK),
		})

		// It IS the incumbent continuation...
		expect(prompt.startsWith(COMPLETION_CONTINUATION_PROMPT_PREFIX)).toBe(true)
		// ...carrying the ACTUAL evidence...
		expect(prompt).toContain(jobId)
		expect(prompt).toContain("ExitCode: 3")
		expect(prompt).toContain("Q2_COMPLETION_OUTPUT")
		// ...and NOT an instruction to poll for it again.
		expect(prompt).toContain("do NOT call any observation tool to obtain them again")
		expect(prompt).not.toContain("issue ONE `command_status` tool call")

		// Settlement through the incumbent reconciliation.
		coordinator.settleDeliveredNonNotifyObservations({ sessionId: SESSION, taskId: TASK, jobIds: [jobId] })
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("Q2-C conservation: with no host-collected facts the continuation keeps its pre-ACT poll shape", () => {
		const prompt = formatCompletionContinuationPrompt({
			heldJobIds: ["job_without_receipt"],
			sessionId: SESSION,
			taskId: TASK,
			availableObservationMechanisms: ["command_status"],
			availableCompletionMechanisms: ["submit_and_exit"],
			deliveredTerminalFacts: [],
		})
		expect(prompt.startsWith(COMPLETION_CONTINUATION_PROMPT_PREFIX)).toBe(true)
		expect(prompt).toContain("command_status")
		expect(prompt).not.toContain("Host-collected terminal facts:")
	})

	it("Q2-D: notify-enabled behaviour remains functional — the incumbent wake still fires", async () => {
		const wakes: Array<{ sessionId: string; prompt: string; jobId?: string }> = []
		const coordinator = makeCoordinator(wakes)
		const jobId = "job_q2_notify"
		coordinator.registerMarker({ jobId, sessionId: SESSION, taskId: TASK, notifyOnCompletion: true } as never)
		await coordinator.consumeTerminal({
			jobId,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
			outputTail: "Q2_NOTIFY_OUTPUT",
		})
		expect(wakes.length).toBeGreaterThan(0)
		expect(wakes[0]?.jobId).toBe(jobId)
		expect(wakes[0]?.prompt).toContain(jobId)
	})
})
