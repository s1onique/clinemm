/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — Q5 WAITING & SAFETY.
 *
 * The delivery repair must not turn waiting into busy inference, and must not
 * launder a containment failure into a successful completion.
 *
 *   Q5-1 RUNNING-JOB WAITING: while a job has NO terminal fact, the delivery
 *        boundary delivers NOTHING and settles NOTHING — the model is not
 *        handed a non-actionable observation, and no inference is wasted.
 *   Q5-2 TERMINALIZATION AROUND WAITER REGISTRATION: a fact that terminalizes
 *        between two boundaries is delivered exactly once at the next one
 *        (no missed wake, no double delivery).
 *   Q5-3 OPERATOR CANCELLATION: a cancelled job's classification is delivered
 *        truthfully (state=cancelled), not as an exit-0 success.
 *   Q5-4 ORIGINAL CONTAINMENT-FAILURE SHAPE: a `containment_failed` job is
 *        delivered with `ContainmentFailed: true` and remains in the
 *        irrecoverable set, so observing it does NOT authorize successful
 *        completion.
 *   Q5-5 INVOCATION ECONOMY: N repeated boundaries over UNCHANGED,
 *        non-actionable observation state produce ZERO deliveries — the
 *        scripted-invocation counter is measured, not asserted by assumption.
 *
 * Real seams only: the production `BackgroundNotifyCoordinator` and the
 * production `composeHostOwnedJobObservationDelivery` composition.
 */
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"

const SESSION = "sess-hojo01-q5"
const TASK = "task-hojo01-q5"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
	})
}

/** An obligation with NO terminal fact yet (the job is still running). */
function observeRunning(coordinator: BackgroundNotifyCoordinator, jobId: string) {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
}

/** A terminal fact with a chosen classification. */
function observeTerminal(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	terminalState: "exited" | "cancelled" | "containment_failed",
	exitCode: number | undefined,
	isContainmentFailed = false,
	outputTail?: string,
) {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId: SESSION, taskId: TASK })
	if (outputTail !== undefined) {
		coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId: SESSION, taskId: TASK, outputTail })
	}
	coordinator.recordTerminalReceipt({
		jobId,
		sessionId: SESSION,
		taskId: TASK,
		terminalState,
		exitCode,
		reason: undefined,
		isContainmentFailed,
	})
}

function makeHooks(coordinator: BackgroundNotifyCoordinator) {
	return composeHostOwnedJobObservationDelivery({} as never, {
		coordinator,
		resolveTaskId: () => TASK,
	}) as {
		beforeModel: (c: unknown) => Promise<{ messages?: readonly unknown[] } | undefined>
		afterModel: (c: unknown) => Promise<unknown>
	}
}

const boundary = () => ({ snapshot: { sessionId: SESSION }, request: { messages: [] as Array<Record<string, unknown>> } })

function textOf(result: { messages?: readonly unknown[] } | undefined): string {
	const appended = (result?.messages ?? []) as Array<{ content: Array<{ text?: string }> }>
	return appended.flatMap((m) => m.content.map((c) => c.text ?? "")).join("\n")
}

/** Counts DELIVERIES (model-facing messages actually produced). */
async function runBoundaries(hooks: ReturnType<typeof makeHooks>, times: number): Promise<number> {
	let deliveries = 0
	for (let i = 0; i < times; i += 1) {
		const before = await hooks.beforeModel(boundary())
		if ((before?.messages ?? []).length > 0) deliveries += 1
		await hooks.afterModel(boundary())
	}
	return deliveries
}

describe("HOJO01-Q5 — waiting & safety", () => {
	it("Q5-1/Q5-5: a still-running job is never delivered, and repeated boundaries over unchanged state deliver nothing", async () => {
		const coordinator = makeCoordinator()
		const runningJob = "job_q5_running"
		observeRunning(coordinator, runningJob)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		const hooks = makeHooks(coordinator)
		// Five boundaries over UNCHANGED, non-actionable observation state.
		const deliveries = await runBoundaries(hooks, 5)
		expect(deliveries, "no delivery for a non-actionable running observation").toBe(0)
		// The obligation is NOT settled by the absence of a fact.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})

	it("Q5-2: a fact terminalizing between boundaries is delivered exactly once at the next boundary", async () => {
		const coordinator = makeCoordinator()
		const jobId = "job_q5_late"
		observeRunning(coordinator, jobId)
		const hooks = makeHooks(coordinator)
		expect(await runBoundaries(hooks, 2)).toBe(0)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// Terminalizes AFTER the waiter was already registered.
		coordinator.recordTerminalReceipt({
			jobId,
			sessionId: SESSION,
			taskId: TASK,
			terminalState: "exited",
			exitCode: 1,
			reason: undefined,
			isContainmentFailed: false,
		})
		coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId: SESSION, taskId: TASK, outputTail: "Q5_LATE_OUT" })

		// Exactly ONE delivery, then nothing further.
		expect(await runBoundaries(hooks, 1)).toBe(1)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		expect(await runBoundaries(hooks, 3)).toBe(0)
	})

	it("Q5-3: operator cancellation is delivered truthfully, not as an exit-0 success", async () => {
		const coordinator = makeCoordinator()
		const jobId = "job_q5_cancelled"
		observeTerminal(coordinator, jobId, "cancelled", undefined, false, "Q5_CANCELLED_OUT")
		const hooks = makeHooks(coordinator)
		const before = await hooks.beforeModel(boundary())
		const text = textOf(before)
		expect(text).toContain(jobId)
		expect(text).toContain("State: cancelled")
		expect(text).toContain("ExitCode: n/a")
		expect(text).not.toContain("ExitCode: 0")
		expect(text).toContain("Q5_CANCELLED_OUT")
	})

	it("Q5-4: the containment-failure shape is delivered as UNPROVEN and stays irrecoverable", async () => {
		const coordinator = makeCoordinator()
		const jobId = "job_q5_containment"
		observeTerminal(coordinator, jobId, "containment_failed", undefined, true)
		// Drive the PRODUCTION containment-failure seam — the one place the
		// per-job verdict is known and retained before the manager's bounded FIFO
		// reclaims the heavy backing.
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION,
			ownerTaskId: TASK,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: 1234,
		})
		const hooks = makeHooks(coordinator)
		const before = await hooks.beforeModel(boundary())
		const text = textOf(before)
		expect(text).toContain(jobId)
		expect(text).toContain("State: containment_failed")
		expect(text).toContain("ContainmentFailed: true")
		// The unproven containment remains explicit and operator-recoverable: the
		// post-dispatch settlement of a DELIVERED classification must not
		// manufacture a successful completion while containment is UNPROVEN.
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK)).toContain(jobId)
	})
})
