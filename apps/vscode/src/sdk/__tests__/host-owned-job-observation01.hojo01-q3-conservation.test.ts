/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — Q3 CONSERVATION.
 *
 * The host-owned delivery/settlement repair must conserve every incumbent
 * invariant while it replaces mandatory polling:
 *
 *   Q3-1  MULTIPLE CONCURRENT JOBS: one delivery carries EVERY available
 *         identity (batched), and settlement drains all of them.
 *   Q3-2  BOUNDED RECEIPT RETENTION: the new evidence store is capped; an
 *         overflow never displaces a live obligation's backing.
 *   Q3-3  DUPLICATE EVENTS: re-registering the same observation, or recording
 *         the same terminal fact twice, is idempotent and settles ONCE.
 *   Q3-4  EXPLICIT command_status RACING AUTOMATIC SETTLEMENT: whichever
 *         settles first wins; the second is a no-op and never double-releases.
 *   Q3-5  OWNER ISOLATION: a foreign owner can neither claim nor settle
 *         another owner's facts, and its own facts stay outstanding.
 *   Q3-6  CAPACITY PRESSURE + AUTHORIZED CREDIT RECLAMATION: at capacity the
 *         reservation is refused truthfully; settling a fact advances the
 *         capacity progress revision exactly once, which is the authorized
 *         reclamation signal.
 *
 * Real seams only: the production `BackgroundNotifyCoordinator`, the production
 * `createCommandStatusTool`, and the production delivery composition.
 */
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, MAX_TERMINAL_RECEIPTS } from "../background-notify-coordinator"
import { composeHostOwnedJobObservationDelivery } from "../host-owned-job-observation-delivery"
import { createCommandStatusTool } from "../command-status-tool"
import { CommandJobManager } from "../command-job-manager"

const SESSION = "sess-hojo01-q3"
const TASK = "task-hojo01-q3"
const FOREIGN_SESSION = "sess-hojo01-q3-foreign"
const FOREIGN_TASK = "task-hojo01-q3-foreign"

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
	})
}

function observe(
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	exitCode: number,
	sessionId = SESSION,
	taskId: string | undefined = TASK,
	outputTail?: string,
) {
	coordinator.recordNonNotifyTerminalObservation({ jobId, sessionId, taskId })
	if (outputTail !== undefined) {
		coordinator.retainNonNotifyTerminalOutput({ jobId, sessionId, taskId, outputTail })
	}
	coordinator.recordTerminalReceipt({
		jobId,
		sessionId,
		taskId,
		terminalState: "exited",
		exitCode,
		reason: undefined,
		isContainmentFailed: false,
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

function boundary(sessionId = SESSION) {
	return {
		snapshot: { sessionId },
		request: { messages: [] as Array<Record<string, unknown>> },
	}
}

function textOf(result: { messages?: readonly unknown[] } | undefined): string {
	const appended = (result?.messages ?? []) as Array<{ content: Array<{ text?: string }> }>
	return appended.flatMap((m) => m.content.map((c) => c.text ?? "")).join("\n")
}

describe("HOJO01-Q3 — conservation", () => {
	it("Q3-1: multiple concurrent jobs are delivered in ONE message and all settle", async () => {
		const coordinator = makeCoordinator()
		const jobs = ["job_q3_a", "job_q3_b", "job_q3_c"]
		observe(coordinator, jobs[0], 0, SESSION, TASK, "Q3_A_OUT")
		observe(coordinator, jobs[1], 5, SESSION, TASK, "Q3_B_OUT")
		observe(coordinator, jobs[2], 9, SESSION, TASK, "Q3_C_OUT")
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(3)

		const hooks = makeHooks(coordinator)
		const before = await hooks.beforeModel(boundary())
		const text = textOf(before)
		for (const jobId of jobs) expect(text).toContain(jobId)
		expect(text).toContain("Finished jobs: 3")
		expect(text).toContain("ExitCode: 5")
		expect(text).toContain("ExitCode: 9")
		// Bounded: exactly ONE appended message.
		expect((before?.messages ?? []).length).toBe(1)

		await hooks.afterModel(boundary())
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("Q3-2: the evidence store is bounded and never displaces a live obligation's backing", () => {
		const coordinator = makeCoordinator()
		// Fill the EVIDENCE store to its cap: every job retains an output tail.
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			observe(coordinator, `job_q3_cap_${i}`, 0, SESSION, TASK, `Q3_CAP_OUT_${i}`)
		}
		// The overflow job keeps its OBLIGATION and its terminal classification,
		// but cannot displace another obligation's retained output.
		observe(coordinator, "job_q3_overflow", 4, SESSION, TASK, "Q3_OVERFLOW_OUT")
		const claimed = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)
		const overflow = claimed.find((fact) => fact.jobId === "job_q3_overflow")
		expect(overflow).toBeDefined()
		expect(overflow?.exitCode).toBe(4)
		expect(overflow?.outputTail).toBeUndefined()
		// Every obligation is still conserved.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(MAX_TERMINAL_RECEIPTS + 1)
	})

	it("Q3-3: duplicate observation and duplicate terminal receipts settle exactly once", () => {
		const coordinator = makeCoordinator()
		const jobId = "job_q3_dup"
		observe(coordinator, jobId, 0, SESSION, TASK, "Q3_DUP_OUT")
		observe(coordinator, jobId, 0, SESSION, TASK, "Q3_DUP_OUT")
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// The pending read is NON-DESTRUCTIVE and idempotent: before an
		// acknowledgement it returns the same fact every time, so a request that
		// is abandoned cannot suppress it.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)).toHaveLength(1)
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)).toHaveLength(1)

		coordinator.settleDeliveredNonNotifyObservations({ sessionId: SESSION, taskId: TASK, jobIds: [jobId] })
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
		// After the acknowledgement nothing remains pending.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)).toHaveLength(0)
		// Duplicate settlement is a no-op and never double-releases.
		coordinator.settleDeliveredNonNotifyObservations({ sessionId: SESSION, taskId: TASK, jobIds: [jobId] })
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("Q3-4: explicit command_status wins the race without double-release; a later delivery claim is a no-op", async () => {
		const coordinator = makeCoordinator()
		const manager = new CommandJobManager({
			spawnFactory: () => {
				throw new Error("no spawn in this witness")
			},
		})
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		})
		const jobId = "job_q3_race"
		observe(coordinator, jobId, 0, SESSION, TASK, "Q3_RACE_OUT")
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)

		// The model's EXPLICIT inspection settles the obligation first.
		await statusTool.execute({ allOutstanding: true } as never, {
			sessionId: SESSION,
			agentId: "hojo01-q3",
			iteration: 1,
		} as never)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)

		// The automatic delivery path now finds nothing to claim.
		const hooks = makeHooks(coordinator)
		const before = await hooks.beforeModel(boundary())
		expect(before?.messages ?? []).toHaveLength(0)
		await manager.dispose()
	})

	it("Q3-5: owner isolation — a foreign owner cannot claim or settle", () => {
		const coordinator = makeCoordinator()
		observe(coordinator, "job_q3_mine", 0, SESSION, TASK, "Q3_MINE_OUT")
		observe(coordinator, "job_q3_theirs", 1, FOREIGN_SESSION, FOREIGN_TASK, "Q3_THEIRS_OUT")

		// The owner's claim sees ONLY its own fact.
		const mine = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION, TASK)
		expect(mine.map((f) => f.jobId)).toStrictEqual(["job_q3_mine"])

		// A foreign settlement cannot drain the owner's obligation.
		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: FOREIGN_SESSION,
			taskId: FOREIGN_TASK,
			jobIds: ["job_q3_mine"],
		})
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(1)
		expect(coordinator.unconsumedTerminalCountForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toBe(1)

		// The owner's own settlement works.
		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION,
			taskId: TASK,
			jobIds: ["job_q3_mine"],
		})
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
	})

	it("Q3-6: capacity pressure is refused truthfully and settlement reclaims credit exactly once", () => {
		const coordinator = makeCoordinator()
		let refused = false
		let firstJobId: string | undefined
		for (let i = 0; i < 400; i += 1) {
			const reservation = coordinator.tryReserveObservationCapacity({
				owner: { sessionId: SESSION, taskId: TASK },
			})
			if (reservation.kind === "at_capacity") {
				refused = true
				break
			}
			if (reservation.kind !== "reserved") continue
			const jobId = `job_q3_pressure_${i}`
			coordinator.attachReservationToJob({
				permitId: reservation.permitId,
				jobId,
				owner: { sessionId: SESSION, taskId: TASK },
			})
			coordinator.recordNonNotifyTerminalObservation({
				jobId,
				sessionId: SESSION,
				taskId: TASK,
				permitId: reservation.permitId,
			})
			// The job is genuinely TERMINAL: settlement of a job with no recorded
			// terminal fact is refused (a running job must never be settled to
			// simulate capacity release), so the witness records the real
			// terminal classification before settling.
			coordinator.recordTerminalReceipt({
				jobId,
				sessionId: SESSION,
				taskId: TASK,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
			firstJobId ??= jobId
		}
		expect(refused, "observation capacity is enforced").toBe(true)
		expect(firstJobId).toBeDefined()

		// Settling a fact reclaims exactly one credit and advances the progress
		// revision exactly once — the authorized reclamation signal.
		const revisionBefore = coordinator.observationCapacityProgressRevision
		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION,
			taskId: TASK,
			jobIds: [firstJobId as string],
		})
		expect(coordinator.observationCapacityProgressRevision).toBeGreaterThan(revisionBefore)
		const revisionAfter = coordinator.observationCapacityProgressRevision
		// A duplicate settlement must NOT advance it again.
		coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION,
			taskId: TASK,
			jobIds: [firstJobId as string],
		})
		expect(coordinator.observationCapacityProgressRevision).toBe(revisionAfter)

		// The reclaimed credit is usable again.
		const afterRelease = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: SESSION, taskId: TASK },
		})
		expect(afterRelease.kind).toBe("reserved")
	})
})
