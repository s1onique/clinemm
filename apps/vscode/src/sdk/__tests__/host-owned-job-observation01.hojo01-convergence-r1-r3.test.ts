/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 — IMPLEMENTATION CONVERGENCE.
 *
 * THREE CONNECTED REGRESSIONS over the CONVERGED delivery contract: the RED
 * discriminators for the convergence correction. Each pins a property the two
 * independent implementations disagreed about, using the PRODUCTION seams (the
 * real `BackgroundNotifyCoordinator`, the real
 * `composeHostOwnedJobObservationDelivery` composition and — for R3 — the real
 * host completion barrier).
 *
 *   R1  ABANDONED DELIVERY. A delivery prepared for a request that then fails,
 *       is stopped or is abandoned BEFORE its authoritative acknowledgement
 *       must not permanently suppress its pending facts and must not release
 *       credit. A mismatched (later, unrelated) acknowledgement must not settle
 *       an earlier abandoned delivery.
 *
 *   R2  BOUNDED BATCH CONSERVATION. Only COMPLETELY represented identities may
 *       become acknowledged and settled. Under the REAL delivery budget the
 *       message must bound the FACTS, not merely truncate a string while still
 *       settling every identity it can no longer represent.
 *
 *   R3  SINGLE CONTAINMENT FAILURE. Delivering and acknowledging a
 *       `containment_failed` terminal fact must NOT erase the unresolved
 *       containment protection, so the completion barrier keeps refusing
 *       successful completion.
 *
 * No new fixtures: the coordinator construction, the non-notify seeding and the
 * boundary shape mirror the existing HOJO-01 Q2/Q3/Q4 witnesses, and R3 reuses
 * the incumbent DJO completion-barrier harness.
 */
import { describe, expect, it } from "vitest"
import { admitDeliveredTerminalFacts, BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"
import { buildSdkControllerEnqueueCompletionContinuation } from "../SdkController"
import { buildCompletionHostHarness } from "./durable-job-observation01.djo01-completion-harness"

const SESSION = "sess-hojo01-conv"
const TASK = "task-hojo01-conv"
const FOREIGN_SESSION = "sess-hojo01-conv-foreign"
const FOREIGN_TASK = "task-hojo01-conv-foreign"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
	})
}

interface SeedOptions {
	exitCode?: number
	terminalState?: string
	isContainmentFailed?: boolean
	outputTail?: string
	sessionId?: string
	taskId?: string | undefined
}

/** Establish the obligation + terminal classification the way production does. */
function seed(coordinator: BackgroundNotifyCoordinator, jobId: string, options: SeedOptions = {}): string {
	const sessionId = options.sessionId ?? SESSION
	const taskId = options.taskId ?? TASK
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId, taskId })
	if (options.outputTail !== undefined) {
		coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId, taskId, outputTail: options.outputTail })
	}
	coordinator.recordTerminalReceipt({
		jobId,
		sessionId,
		taskId,
		terminalState: (options.terminalState ?? "exited") as never,
		exitCode: options.exitCode ?? 0,
		reason: undefined,
		isContainmentFailed: options.isContainmentFailed === true,
	})
	return jobId
}

interface ComposedHooks {
	beforeModel: (context: unknown) => Promise<{ messages?: readonly unknown[] } | undefined>
	afterModel: (context: unknown) => Promise<unknown>
}

function makeHooks(coordinator: BackgroundNotifyCoordinator, taskId: string | undefined = TASK): ComposedHooks {
	return composeHostOwnedJobObservationDelivery({} as never, {
		coordinator,
		resolveTaskId: () => taskId,
	}) as ComposedHooks
}

/**
 * The runtime's own REQUEST-ATTEMPT identity.
 *
 * Production snapshots always carry `iteration` (and normally `runId`); the
 * delivery's acknowledgement is bound to it, so the fixture must model it
 * rather than collapsing every attempt onto a bare session.
 */
const RUN_ID = "run-hojo01-conv"
const attemptIterations = new Map<string, number>()

function attemptIteration(attemptId: string): number {
	const existing = attemptIterations.get(attemptId)
	if (existing !== undefined) return existing
	const next = attemptIterations.size + 1
	attemptIterations.set(attemptId, next)
	return next
}

/** A request boundary; `attemptId` identifies the REQUEST ATTEMPT. */
function boundary(sessionId = SESSION, attemptId = "attempt-1") {
	return {
		snapshot: { sessionId, runId: RUN_ID, iteration: attemptIteration(attemptId) },
		request: { messages: [] as Array<Record<string, unknown>>, attemptId },
	}
}

function deliveredText(result: { messages?: readonly unknown[] } | undefined): string {
	const messages = (result?.messages ?? []) as Array<{ content: Array<{ text?: string }> }>
	return messages.flatMap((message) => message.content.map((block) => block.text ?? "")).join("\n")
}


describe("HOJO01-CONV — R1 abandoned delivery", () => {
	it("R1-a: a delivery abandoned before acknowledgement keeps its fact pending and releases no credit", async () => {
		const coordinator = makeCoordinator()
		const jobId = seed(coordinator, "job_r1_abandoned", { exitCode: 7, outputTail: "R1_OUTPUT" })
		const hooks = makeHooks(coordinator)

		// The request is PREPARED (delivery claimed and rendered) ...
		const prepared = await hooks.beforeModel(boundary(SESSION, "attempt-A"))
		expect(deliveredText(prepared)).toContain(jobId)
		// ... and then ABANDONED: it never reaches its authoritative
		// acknowledgement, so `afterModel` never runs for attempt A.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// The next legitimate request must still receive the fact.
		const next = await hooks.beforeModel(boundary(SESSION, "attempt-B"))
		expect(deliveredText(next), "an abandoned delivery must not permanently suppress its fact").toContain(jobId)
		// No premature credit release happened while the request was in flight.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})

	it("R1-b: a mismatched request acknowledgement cannot settle an earlier abandoned delivery", async () => {
		const coordinator = makeCoordinator()
		const jobId = seed(coordinator, "job_r1_mismatch", { exitCode: 3, outputTail: "R1_MISMATCH_OUTPUT" })
		const hooks = makeHooks(coordinator)

		// Attempt A prepares the delivery and is abandoned.
		expect(deliveredText(await hooks.beforeModel(boundary(SESSION, "attempt-A")))).toContain(jobId)

		// An UNRELATED later request acknowledges. It never carried the facts,
		// so acknowledging it must not settle attempt A's abandoned delivery.
		await hooks.afterModel(boundary(SESSION, "attempt-C"))
		expect(
			coordinator.unconsumedTerminalCountForOwner(SESSION, TASK),
			"a later unrelated acknowledgement must not release credit for an abandoned delivery",
		).toBe(1)

		// The fact is still deliverable, and settlement happens only at the
		// acknowledgement of the request that actually carries it.
		expect(deliveredText(await hooks.beforeModel(boundary(SESSION, "attempt-D")))).toContain(jobId)
		await hooks.afterModel(boundary(SESSION, "attempt-D"))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("R1-c: a foreign owner can neither deliver nor settle the fact", async () => {
		const coordinator = makeCoordinator()
		const jobId = seed(coordinator, "job_r1_foreign_guard", { exitCode: 1, outputTail: "R1_GUARD_OUTPUT" })
		const foreignHooks = makeHooks(coordinator, FOREIGN_TASK)

		const foreignDelivery = await foreignHooks.beforeModel(boundary(FOREIGN_SESSION))
		expect(foreignDelivery?.messages ?? []).toHaveLength(0)
		await foreignHooks.afterModel(boundary(FOREIGN_SESSION))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		expect(deliveredText(await makeHooks(coordinator).beforeModel(boundary()))).toContain(jobId)
	})
})

describe("HOJO01-CONV — R2 bounded batch conservation", () => {
	/** Long enough that a batch of these exceeds the real delivery budget. */
	const BIG_TAIL = "R2_OUTPUT_".padEnd(1_000, "x")

	function seedBatch(coordinator: BackgroundNotifyCoordinator, count: number): string[] {
		const jobIds: string[] = []
		for (let index = 0; index < count; index += 1) {
			const jobId = `job_r2_${String(index).padStart(2, "0")}`
			jobIds.push(seed(coordinator, jobId, { exitCode: index, outputTail: BIG_TAIL }))
		}
		return jobIds
	}

	it("R2-a: only completely represented identities are acknowledged; the remainder stays pending", async () => {
		const coordinator = makeCoordinator()
		const jobIds = seedBatch(coordinator, 12)
		const hooks = makeHooks(coordinator)

		const text = deliveredText(await hooks.beforeModel(boundary()))
		const represented = jobIds.filter((jobId) => text.includes(jobId))

		// The REAL budget bites: the whole batch does not fit.
		expect(represented.length, "the delivery budget must be exercised").toBeGreaterThan(0)
		expect(represented.length, "the delivery budget must be exercised").toBeLessThan(jobIds.length)

		await hooks.afterModel(boundary())
		expect(
			coordinator.unconsumedTerminalCountForOwner(SESSION, TASK),
			"identities the message could not represent must remain pending",
		).toBe(jobIds.length - represented.length)

		// ... and the omitted identities are subsequently delivered.
		const remainder = jobIds.filter((jobId) => !represented.includes(jobId))
		const nextText = deliveredText(await hooks.beforeModel(boundary(SESSION, "attempt-2")))
		for (const jobId of remainder) {
			expect(nextText, `omitted identity ${jobId} must be delivered later`).toContain(jobId)
		}
		await hooks.afterModel(boundary(SESSION, "attempt-2"))
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("R2-b: a delivered fact keeps its identity, terminal classification and exit status", async () => {
		const coordinator = makeCoordinator()
		seed(coordinator, "job_r2_evidence", { exitCode: 42, terminalState: "exited", outputTail: "R2_EVIDENCE" })
		const hooks = makeHooks(coordinator)

		const text = deliveredText(await hooks.beforeModel(boundary()))
		expect(text).toContain("job_r2_evidence")
		expect(text).toContain("exited")
		expect(text).toContain("42")
	})

	it("R2-c: a running obligation is neither delivered nor settled to free capacity", async () => {
		const coordinator = makeCoordinator()
		coordinator.recordNonNotifyTerminalObservation({ jobId: "job_r2_running", sessionId: SESSION, taskId: TASK })
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		const hooks = makeHooks(coordinator)
		const prepared = await hooks.beforeModel(boundary())
		expect(prepared?.messages ?? []).toHaveLength(0)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
	})
})

describe("HOJO01-CONV — R3 single containment failure", () => {
	function seedContainmentFailure(coordinator: BackgroundNotifyCoordinator): string {
		const jobId = seed(coordinator, "job_r3_containment", {
			terminalState: "containment_failed",
			isContainmentFailed: true,
			outputTail: "R3_PARTIAL_OUTPUT",
		})
		coordinator.recordTerminalDisposition({
			kind: "containment_failed",
			jobId,
			sessionId: SESSION,
			taskId: TASK,
			containmentFailed: "substrate_alive",
			pgid: 4242,
			recordedAtMs: Date.now(),
		})
		return jobId
	}

	it("R3-a: the delivery carries the containment verdict as data", async () => {
		const coordinator = makeCoordinator()
		const jobId = seedContainmentFailure(coordinator)
		const hooks = makeHooks(coordinator)

		const text = deliveredText(await hooks.beforeModel(boundary()))
		expect(text).toContain(jobId)
		expect(text).toContain("containment_failed")
		expect(text.toLowerCase()).toContain("containmentfailed: true")
	})

	it("R3-b: acknowledgement does not erase the enforced containment identity", async () => {
		const coordinator = makeCoordinator()
		const jobId = seedContainmentFailure(coordinator)
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK)).toContain(jobId)

		const hooks = makeHooks(coordinator)
		await hooks.beforeModel(boundary())
		await hooks.afterModel(boundary())

		// The authoritative settlement must REFUSE to erase unresolved
		// containment protection.
		expect(
			coordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK),
			"the containment guard must survive the delivery acknowledgement",
		).toContain(jobId)
		// The verdict itself is retained as truthful evidence.
		expect(coordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
	})

	it("R3-c: the host completion barrier keeps refusing successful completion", async () => {
		const coordinator = makeCoordinator()
		const jobId = seedContainmentFailure(coordinator)

		const hooks = makeHooks(coordinator)
		await hooks.beforeModel(boundary())
		await hooks.afterModel(boundary())

		// The REAL host completion barrier, wired to the REAL containment guard
		// (exactly the production composition).
		const harness = buildCompletionHostHarness(coordinator, SESSION, TASK)
		await harness.coordinator.reevaluateDeferredCompletionBarrier()

		// Successful completion stays refused while containment is unresolved:
		// the enforced containment identity survives, and the BCB §0.1 conjunct
		// is still non-zero, so the barrier cannot commit a success.
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION, TASK)).toContain(jobId)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toContain(jobId)
	})
})

describe("HOJO01-CONV — R2-d completion-first conservation", () => {
	const BIG_TAIL = "R2D_OUTPUT_".padEnd(1_000, "y")

	it("the completion continuation carries only represented identities and reconciles the remainder", async () => {
		const coordinator = makeCoordinator()
		const jobIds: string[] = []
		for (let index = 0; index < 12; index += 1) {
			jobIds.push(seed(coordinator, `job_r2d_${String(index).padStart(2, "0")}`, { exitCode: index, outputTail: BIG_TAIL }))
		}
		// Every seeded job is HELD by the completion barrier.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(jobIds.length)

		const sent: Array<{ sessionId?: string; prompt?: string }> = []
		const enqueue = buildSdkControllerEnqueueCompletionContinuation({
			getActiveSession: () =>
				({
					sessionId: SESSION,
					sdkHost: {
						send: async (input: unknown) => {
							sent.push(input as { sessionId?: string; prompt?: string })
						},
					},
				}) as never,
			liveTools: () => ["command_status", "submit_and_exit"],
			claimDeliveredTerminalFacts: (sessionId, taskId, heldJobIds) => {
				const held = new Set(heldJobIds)
				const pending = coordinator
					.pendingNonNotifyDeliveriesForOwner(sessionId, taskId)
					.filter((fact) => held.has(fact.jobId))
				// The SAME admission as the ordinary delivery path.
				return admitDeliveredTerminalFacts(pending).admitted
			},
			settleDeliveredTerminalFacts: (sessionId, taskId, deliveredJobIds) => {
				coordinator.settleDeliveredNonNotifyObservations({ sessionId, taskId, jobIds: deliveredJobIds })
			},
			logger: { warn: () => undefined },
		})

		const result = await enqueue({ sessionId: SESSION, taskId: TASK, heldJobIds: jobIds })
		expect(result.kind).toBe("delivered")
		expect(sent).toHaveLength(1)
		const prompt = sent[0]?.prompt ?? ""

		// The continuation CARRIES the facts it represents and does NOT tell the
		// model to poll for them again.
		const represented = jobIds.filter((jobId) => prompt.includes(jobId))
		expect(represented.length, "the real continuation budget must be exercised").toBeGreaterThan(0)
		expect(represented.length).toBeLessThan(jobIds.length)
		expect(prompt).not.toContain("command_status for each held jobId")

		// CONSERVATION: only the represented identities were acknowledged; the
		// rest are still held and are reconciled by subsequent requests.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(jobIds.length - represented.length)

		const remainder = jobIds.filter((jobId) => !represented.includes(jobId))
		// Reconciled over more requests (each ordinary delivery has its own
		// budget): every remaining identity must eventually arrive, and no
		// identity may be credited without being delivered.
		const reconciled: string[] = []
		let pendingBefore = coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)
		for (let attempt = 0; attempt < 10 && pendingBefore > 0; attempt += 1) {
			const hooks = makeHooks(coordinator)
			const context = boundary(SESSION, `drain-${attempt}`)
			const text = deliveredText(await hooks.beforeModel(context))
			const deliveredNow = remainder.filter((jobId) => !reconciled.includes(jobId) && text.includes(jobId))
			expect(deliveredNow.length, `drain attempt ${attempt} must make progress`).toBeGreaterThan(0)
			await hooks.afterModel(context)
			reconciled.push(...deliveredNow)
			pendingBefore = coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)
		}
		expect(reconciled.sort()).toStrictEqual([...remainder].sort())
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})
})
