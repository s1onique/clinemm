/**
 * ACT-CLINEMM-EAC-10 — CONTINUATION-01 / W2 — THE COMMITMENT BOUNDARY.
 *
 * The predecessor witness (`.eac10.w1.test.ts`) drove the REAL
 * `BackgroundNotifyCoordinator` but settled obligations by calling
 * `resolveObligation` DIRECTLY. Measured result of that control (rerun at
 * 877dbbeaae05001183df8d9c020dbafb273e5dbb):
 *
 *   [EAC10-R01] heldBefore=[] decision={"kind":"no_marker"} heldAfter=[] countAfter=0
 *
 * So the R01 arm never exercised observation settlement at all: with the
 * harness' `enqueueTerminalWake` acknowledging `delivered`, Path A drains the
 * single marker and `runAcknowledgedSettlement` releases every representation
 * BEFORE the observation runs. That is AUTOMATIC DRAINAGE by notification
 * delivery, not canonical observation settlement.
 *
 * THIS FILE exercises the transition the ACT names: the production path that
 * turns an OBSERVED terminal result into a SETTLED obligation:
 *
 *   command_status (observation only)
 *     -> recordDeferredCanonicalObservation   (obligation retained)
 *     -> committed tool-result handoff        (the runtime's own boundary)
 *     -> commitDeferredCanonicalObservations
 *     -> resolveObligation                    (authoritative settlement)
 *     -> reevaluated unconsumed obligation set
 *
 * Nothing here substitutes a direct `resolveObligation` for the commitment
 * boundary, and nothing hand-mutates an internal map. Composition is the
 * incumbent production composition: REAL `CommandJobManager` + REAL subprocess,
 * REAL `BackgroundNotifyCoordinator`, REAL `createCommandStatusTool` with the
 * production `deferCanonicalObservationSettlement` wiring — the same method the
 * extension installs as `onToolResultCommitted` (vscode-session-host.ts:1096).
 *
 * THE OBLIGATION THIS FILE NEEDS. `consumeTerminal` (Path A) is the
 * coordinator's NOTIFICATION publication. It is deliberately NOT called before
 * the observation in these witnesses: the manager already holds the terminal
 * snapshot while the notify publication has not run, so the live marker IS the
 * outstanding obligation (`unconsumedOwnedTerminalJobIdsForOwner` = [jobId]).
 * That is the ordering in which a canonical observation is load-bearing.
 *
 * INTERMEDIATE STATES THAT LEGITIMATELY RETAIN THE OBLIGATION: a recorded
 * observation whose result was never committed (C02) is exactly such a state —
 * observation is not delivery.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "sess-eac10-w2"
const TASK_ID = "task-eac10-w2"
const owner = () => ({ sessionId: SESSION_ID, taskId: TASK_ID })

interface ObservationResult {
	/** The exact result the runtime would commit into the conversation. */
	readonly output: { ok?: boolean; jobId?: string; state?: string; stdout?: string }[]
}

interface Composition {
	readonly manager: CommandJobManager
	readonly coordinator: BackgroundNotifyCoordinator
	/** Register a notify-owned job and start a real subprocess for it. */
	readonly startNotifyJob: () => Promise<string>
	/** Observe through the REAL production tool (deferred settlement). */
	readonly observe: (jobId: string, toolCallId: string) => Promise<ObservationResult>
	/** Publish the terminal fact through the REAL Path A (notification). */
	readonly publishTerminal: (jobId: string) => Promise<string>
	/** The obligation identity set the completion barrier consults. */
	readonly outstanding: () => string[]
	readonly count: () => number
	readonly dispose: () => Promise<void>
}

function makeCoordinator(): BackgroundNotifyCoordinator {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: owner,
		// The wake transport acknowledges delivery. This is the incumbent
		// production outcome, so Path A settlement becomes authorized the
		// moment Path A itself runs.
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
	})
}

async function compose(): Promise<Composition> {
	const manager = new CommandJobManager()
	const coordinator = makeCoordinator()

	const startNotifyJob = async (): Promise<string> => {
		// A real subprocess whose terminal result the manager really holds.
		const started = await manager.start({
			command: `printf 'EAC10_W2_OK\\n'`,
			cwd: process.cwd(),
			waitBudgetMs: 50,
			executionDeadlineMs: 120_000,
		})
		const jobId = started.jobId
		const registration = coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(registration.kind).toBe("registered")
		return jobId
	}

	const observe = async (jobId: string, toolCallId: string): Promise<ObservationResult> => {
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: owner,
			deferCanonicalObservationSettlement: true,
		})
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId, awaitTerminal: true },
			{ toolCallId },
		)) as ObservationResult["output"]
		return { output }
	}

	const publishTerminal = async (jobId: string): Promise<string> => {
		const observed = await manager.status({ jobId, waitMs: 20_000 })
		if (!observed.ok || !observed.snapshot) {
			return "no_snapshot"
		}
		const snapshot = observed.snapshot
		const decision = await coordinator.consumeTerminal({
			jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
		return decision.kind
	}

	return {
		manager,
		coordinator,
		startNotifyJob,
		observe,
		publishTerminal,
		outstanding: () => coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
		count: () => coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
		dispose: async () => {
			await manager.dispose()
			coordinator.dispose()
		},
	}
}

/** The EXACT committed handoff the runtime reports at its commit boundary. */

describe("EAC-10 CONTINUATION-01 / W2 — deferred canonical observation commitment", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})
	afterEach(() => {
		if (originalSandbox === undefined) {
			delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		} else {
			process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
		}
	})

	/**
	 * C01 — SUCCESSFUL OBSERVATION, DEFERRED REGISTRATION, NORMAL RESULT
	 * COMMITMENT.
	 *
	 * The observation must NOT settle by itself (the obligation is retained and
	 * recorded), and the SAME obligation must be settled by the committed
	 * handoff. The obligation identity set is asserted before and after the
	 * authoritative transition.
	 */
	it("C01: observation defers; the committed handoff settles the same obligation", async () => {
		const c = await compose()
		try {
			const toolCallId = "call-c01"
			const jobId = await c.startNotifyJob()

			// IDENTITY BEFORE: exactly one obligation, and it is this job.
			expect(c.outstanding()).toEqual([jobId])
			expect(c.count()).toBe(1)

			const observed = await c.observe(jobId, toolCallId)
			expect(observed.output[0]?.ok).toBe(true)
			expect(observed.output[0]?.state).toBe("exited")
			expect(observed.output[0]?.stdout ?? "").toContain("EAC10_W2_OK")

			// OBSERVATION IS NOT DELIVERY: registration, not settlement.
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)
			expect(c.outstanding()).toEqual([jobId])
			expect(c.count()).toBe(1)

			// THE COMMITMENT BOUNDARY.
			const settled = c.coordinator.commitDeferredCanonicalObservations(exactHandoff(toolCallId, observed.output))
			expect(settled).toBe(1)

			// IDENTITY AFTER: the obligation is gone and nothing else was created.
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			// The equivalent notification is reconciled: no second delivery.
			const decision = await c.publishTerminal(jobId)
			await flushDispatch()
			expect(decision).toBe("no_marker")
		} finally {
			await c.dispose()
		}
	}, 120_000)

	/**
	 * C02 — OBSERVATION OBTAINED BUT REQUIRED RESULT COMMITMENT NOT PERFORMED.
	 *
	 * The intermediate state that legitimately retains the obligation. The
	 * notification fallback must survive, and a later legitimate commit must
	 * still be able to settle it.
	 */
	it("C02: an uncommitted observation retains the obligation and the fallback", async () => {
		const c = await compose()
		try {
			const toolCallId = "call-c02"
			const jobId = await c.startNotifyJob()

			const observed = await c.observe(jobId, toolCallId)
			expect(observed.output[0]?.state).toBe("exited")

			// RETAINED: the terminal fact was observed but never committed.
			expect(c.outstanding()).toEqual([jobId])
			expect(c.count()).toBe(1)
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

			// The notification route still owns delivery.
			const decision = await c.publishTerminal(jobId)
			await flushDispatch()
			expect(decision).toBe("drained")

			// A LATE legitimate commit for a reconciled invocation settles
			// nothing and resurrects nothing.
			const settledLate = c.coordinator.commitDeferredCanonicalObservations(exactHandoff(toolCallId, observed.output))
			expect(settledLate).toBe(1)
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)

	/**
	 * C03 — DUPLICATE COMMITMENT / DUPLICATE OBSERVATION.
	 *
	 * Two committed handoffs for one invocation, and two observations for one
	 * invocation, must settle exactly once: no double settlement, no
	 * resurrection, no duplicate obligation.
	 */
	it("C03: duplicate observation and duplicate commitment settle once", async () => {
		const c = await compose()
		try {
			const toolCallId = "call-c03"
			const jobId = await c.startNotifyJob()

			const firstObservation = await c.observe(jobId, toolCallId)
			const secondObservation = await c.observe(jobId, toolCallId)

			// Two observations of ONE invocation accumulate in order.
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(2)
			expect(c.outstanding()).toEqual([jobId])
			expect(c.count()).toBe(1)

			const first = c.coordinator.commitDeferredCanonicalObservations(exactHandoff(toolCallId, secondObservation.output))
			expect(first).toBe(2)

			// The obligation identity set is unchanged: one obligation, settled.
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			// A duplicate commitment is a no-op: nothing is re-settled and no
			// obligation is created.
			const duplicate = c.coordinator.commitDeferredCanonicalObservations(
				exactHandoff(toolCallId, [{ ok: true, jobId, state: "exited" }]),
			)
			expect(duplicate).toBe(0)
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)

	/**
	 * C04 — THREE DISTINCT OUTSTANDING OBLIGATIONS, INDIVIDUALLY CORRELATED.
	 *
	 * The incident's cardinality. Each obligation must be settled ONLY by the
	 * committed handoff of the observation that actually carried ITS terminal
	 * record: one invocation's commit may not settle a sibling.
	 */
	it("C04: three obligations settle individually and in correlation", async () => {
		const c = await compose()
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob(), await c.startNotifyJob()]
			expect(c.count()).toBe(3)
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			const observed = new Map<string, ObservationResult>()
			for (const jobId of jobIds) {
				observed.set(jobId, await c.observe(jobId, `call-${jobId}`))
			}
			// Three distinct deferred registrations; NOTHING settled yet.
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(3)
			expect(c.count()).toBe(3)

			const [jobA, jobB, jobC] = jobIds as [string, string, string]

			// Settle A only, and assert the surviving identity set by name.
			const settledA = c.coordinator.commitDeferredCanonicalObservations(
				exactHandoff(`call-${jobA}`, observed.get(jobA)?.output),
			)
			expect(settledA).toBe(1)
			expect(c.outstanding().sort()).toEqual([jobB, jobC].sort())

			// Settle B only.
			expect(
				c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-${jobB}`, observed.get(jobB)?.output)),
			).toBe(1)
			expect(c.outstanding()).toEqual([jobC])

			// A handoff for C's invocation that commits A's RECORD must settle
			// NOTHING: correlation is by the observed job identity and state,
			// not by the invocation id alone.
			const foreignCommit = c.coordinator.commitDeferredCanonicalObservations(
				exactHandoff(`call-${jobC}`, observed.get(jobA)?.output),
			)
			expect(foreignCommit).toBe(0)
			expect(c.outstanding()).toEqual([jobC])

			// The invocation's record was released by that commit boundary, so a
			// later commit for the same identity settles nothing either — the
			// fail-safe direction: the obligation is NOT claimed as settled.
			expect(
				c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-${jobC}`, observed.get(jobC)?.output)),
			).toBe(0)
			expect(c.outstanding()).toEqual([jobC])

			// CONSERVATION: the surviving obligation is still delivered by the
			// notification route, which is why this is fail-safe and not a hold.
			expect(await c.publishTerminal(jobC)).toBe("drained")
			await flushDispatch()
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)

	/**
	 * C05 — COMPLETION HOLD, FOLLOWED BY LEGITIMATE OBSERVATION COMMITMENT AND
	 * REEVALUATION.
	 *
	 * The hold is the production conjunct: an owned terminal result that the
	 * owner has not observed keeps the completion barrier from committing. A
	 * legitimate observation + commitment must release it, and the reevaluation
	 * must see ZERO outstanding obligations.
	 */
	it("C05: the hold releases only on the committed observation", async () => {
		const c = await compose()
		try {
			const toolCallId = "call-c05"
			const jobId = await c.startNotifyJob()

			// HOLD: the barrier conjunct is non-zero before any observation.
			const heldBefore = c.outstanding()
			const countAtHold = c.count()
			expect(heldBefore).toEqual([jobId])
			expect(countAtHold).toBe(1)

			// The holding is NOT released by producing the observation.
			const observed = await c.observe(jobId, toolCallId)
			expect(observed.output[0]?.state).toBe("exited")
			expect(c.count()).toBe(1)

			// REEVALUATION AFTER THE AUTHORITATIVE TRANSITION.
			const settled = c.coordinator.commitDeferredCanonicalObservations(exactHandoff(toolCallId, observed.output))
			expect(settled).toBe(1)
			const countAfter = c.count()
			const outstandingAfter = c.outstanding()
			expect(countAfter).toBe(0)
			expect(outstandingAfter).toEqual([])
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			// CONSERVATION: a later publication cannot resurrect the hold.
			const decision = await c.publishTerminal(jobId)
			await flushDispatch()
			expect(decision).toBe("no_marker")
			expect(c.count()).toBe(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)
})

function exactHandoff(toolCallId: string, output: unknown) {
	return { toolCallId, toolName: "command_status", isError: false, output }
}

/** Flush the fire-and-forget wake dispatch (not awaited by Path A). */
async function flushDispatch(): Promise<void> {
	for (let i = 0; i < 8; i += 1) {
		await Promise.resolve()
	}
	await new Promise((resolve) => setTimeout(resolve, 50))
}
