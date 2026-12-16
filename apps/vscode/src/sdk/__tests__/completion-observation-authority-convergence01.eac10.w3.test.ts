/**
 * ACT-CLINEMM-EAC-10 — CONTINUATION-02 / W3 — RESTORATION AND LIFECYCLE.
 *
 * The predecessor harnesses established two facts:
 *
 *   `.eac10.w1.test.ts` (R01/R04) — an ordinary notify cohort DRAINS itself
 *   through Path A publication (`consumeTerminal` -> acknowledged wake ->
 *   `runAcknowledgedSettlement`). Both are conserved CONSERVATION witnesses.
 *
 *   `.eac10.w2.test.ts` (C01..C05) — the deferred canonical observation
 *   commitment boundary settles the obligation the observation carried, and
 *   C04 showed a MISMATCHED commitment settles no foreign obligation and
 *   relies on the successful notification fallback for convergence.
 *
 * WHAT NEITHER EXERCISED — the principal untested state:
 *
 *   a legitimate terminal obligation whose notification publication has
 *   ATTEMPTED SETTLEMENT and has NOT successfully drained, and which is
 *   therefore still held as a LIVE obligation the owner must observe.
 *
 * THE HISTORICAL REPRESENTATION SHAPE (retained incident capture):
 *
 *   notificationMarkers > 0
 *   primaryReceipts     > 0
 *   heldTerminalResults = 0
 *   reservedMarkers     = 0
 *
 * With `secondaryReceipts = 0` and `nonNotifyObservations = 0` that is the
 * shape of a Path A RESTORATION: `consumeTerminal` moved the marker into
 * `reservedMarkers`, recorded the compact terminal receipt, and then put the
 * marker BACK into `notificationMarkers` instead of consuming it. The live
 * marker is what `unconsumedOwnedTerminalJobIdsForOwner` counts, which is why
 * the incident's `unconsumedOwnedTerminalJobIdsCount=3` and
 * `activeNotifyCount=3` agree with `heldTerminalResults=0`.
 *
 * THE PRODUCTION RESTORATION CLASSES (read from `consumeTerminal`):
 *
 *   owner_mismatch        (marker owner != active owner, INCLUDING the
 *                          absent-active-owner case a legitimate
 *                          session/task lifecycle transition produces)
 *   containment_no_wake   (rejected by the incident capture:
 *                          unresolvedContainmentFailureCount=0)
 *   classified authority failure (`audit.kind !== "directive"`)
 *
 * This file drives the FIRST and THIRD through the REAL composition. Nothing
 * here hand-mutates an internal map, and nothing substitutes a direct
 * coordinator method for a production boundary: the harness is the incumbent
 * one (REAL `CommandJobManager` + REAL subprocess, REAL
 * `BackgroundNotifyCoordinator` — W3.1a with its DEFAULT Elm consume
 * authority, i.e. the same authority the W2 constructor selected — and REAL
 * `createCommandStatusTool` with the production
 * `deferCanonicalObservationSettlement` wiring).
 *
 * ORDERING IS CONTROLLED, NOT SLEPT. Every asynchronous boundary that matters
 * (owner-presence transition, wake acknowledgement) is a value this file
 * owns: the owner resolver reads a mutable slot. `flushDispatch` only drains
 * already-queued fire-and-forget continuations; it never manufactures an
 * ordering.
 */

import { type CoreSessionEvent } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ConsumeTerminalAuthorityFn } from "../background-notify-authority-elm"
import {
	BackgroundNotifyCoordinator,
	completeContinuationControlFromSession,
	resolveCompletionContinuationTools,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"
import { legacyHarnessElmProvider } from "./completion-authority-elm-test-provider.h03"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const SESSION_ID = "sess-eac10-w3"
const TASK_ID = "task-eac10-w3"

type Owner = { sessionId: string; taskId: string | undefined }

interface ObservationResult {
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
	/** Drive the legitimate owner-lifecycle transition. */
	readonly setOwner: (owner: Owner | undefined) => void
	/** The obligation identity set the completion barrier consults. */
	readonly outstanding: () => string[]
	readonly count: () => number
	readonly snapshot: () => ReturnType<BackgroundNotifyCoordinator["diagnosticObservationCapacitySnapshot"]>
	readonly dispose: () => Promise<void>
}

function compose(options: { consumeTerminalAuthority?: ConsumeTerminalAuthorityFn } = {}): Composition {
	let owner: Owner | undefined = { sessionId: SESSION_ID, taskId: TASK_ID }
	let now = 0
	const manager = new CommandJobManager()
	const coordinator = new BackgroundNotifyCoordinator({
		// THE OWNER LIFECYCLE. This is the production seam a session/task
		// transition drives: while it answers `undefined` there is NO active
		// owner, and Path A must not consume an owner's obligation.
		resolveActiveOwner: () => owner,
		// The wake transport acknowledges delivery: the incumbent production
		// outcome, so an acknowledged publication authorizes settlement.
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		...(options.consumeTerminalAuthority ? { consumeTerminalAuthority: options.consumeTerminalAuthority } : {}),
	})

	const startNotifyJob = async (): Promise<string> => {
		const started = await manager.start({
			command: `printf 'EAC10_W3_OK\\n'`,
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
			resolveActiveOwner: () => owner,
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
		setOwner: (next) => {
			owner = next
		},
		outstanding: () => coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
		count: () => coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
		snapshot: () => coordinator.diagnosticObservationCapacitySnapshot(),
		dispose: async () => {
			await manager.dispose()
			coordinator.dispose()
		},
	}
}

function exactHandoff(toolCallId: string, output: unknown) {
	return { toolCallId, toolName: "command_status", isError: false, output }
}

describe("EAC-10 CONTINUATION-02 / W3 — restoration and lifecycle", () => {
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
	 * W3.1a — PATH A RESTORATION THROUGH THE OWNER LIFECYCLE.
	 *
	 * THE SCHEDULE (every step is a valid production schedule):
	 *
	 *   1. three notify-owned jobs are launched and their markers registered
	 *      under owner (SESSION_ID, TASK_ID);
	 *   2. the owner LIFECYCLE TRANSITION happens — the session/task is no
	 *      longer active (`resolveActiveOwner` answers `undefined`), which is
	 *      the production answer when the owning session is gone or the task
	 *      is being replaced;
	 *   3. each terminal fact is published through the REAL Path A while the
	 *      owner is absent. Settlement is ATTEMPTED and does NOT drain: the
	 *      marker is RESTORED and the compact receipt is retained.
	 *
	 * The identity reported for each schedule is the obligation's own, the
	 * active owner (absent), the REGISTERED owner (the marker's launch-time
	 * triple) and the actual consume decision the production authority
	 * selected.
	 */
	it("W3.1a: an absent-active-owner publication restores the live obligation (historical shape)", async () => {
		const c = compose()
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob(), await c.startNotifyJob()]
			const registeredOwner = { sessionId: SESSION_ID, taskId: TASK_ID }
			expect(c.count()).toBe(3)
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			// (2) THE OWNER LIFECYCLE TRANSITION, before any publication.
			c.setOwner(undefined)

			// (3) Publish every terminal fact through the REAL Path A.
			const decisions: string[] = []
			for (const jobId of jobIds) {
				decisions.push(await c.publishTerminal(jobId))
			}
			await flushDispatch()

			// Every publication ATTEMPTED settlement and did NOT drain.
			expect(decisions).toEqual(["owner_mismatch", "owner_mismatch", "owner_mismatch"])

			const shape = c.snapshot().representations
			// eslint-disable-next-line no-console
			console.log(
				`[EAC10-W3.1a] decisions=${JSON.stringify(decisions)} activeOwner=absent registeredOwner=${JSON.stringify(registeredOwner)} shape=${JSON.stringify(shape)} outstanding=${JSON.stringify(c.outstanding())} count=${c.count()} activeNotify=${c.coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)}`,
			)

			// THE HISTORICAL REPRESENTATION SHAPE.
			expect(shape.notificationMarkers).toBe(3)
			expect(shape.primaryReceipts).toBe(3)
			expect(shape.heldTerminalResults).toBe(0)
			expect(shape.reservedMarkers).toBe(0)
			expect(shape.secondaryReceipts).toBe(0)
			expect(shape.nonNotifyObservations).toBe(0)

			// AUTHORITATIVE OUTSTANDING MEMBERSHIP: the restored LIVE markers,
			// which is what the completion barrier's BCB/C10 conjunct counts.
			expect(c.coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(3)
			expect(c.count()).toBe(3)
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			// (4) THE OWNER RETURNS — the same legitimate owner triple.
			c.setOwner({ sessionId: SESSION_ID, taskId: TASK_ID })

			// A FRESH canonical observation with a NEW invocation identity.
			const [jobA, jobB, jobC] = jobIds as [string, string, string]
			const observed = await c.observe(jobA, "call-w31a-recovery")
			expect(observed.output[0]?.ok).toBe(true)
			expect(observed.output[0]?.state).toBe("exited")

			// Observation is NOT delivery: the obligation is retained.
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)
			expect(c.count()).toBe(3)

			// THE COMMITMENT BOUNDARY settles exactly the observed obligation.
			const settled = c.coordinator.commitDeferredCanonicalObservations(exactHandoff("call-w31a-recovery", observed.output))
			expect(settled).toBe(1)
			expect(c.outstanding().sort()).toEqual([jobB, jobC].sort())

			// The remaining restored obligations are equally recoverable.
			for (const jobId of [jobB, jobC]) {
				const again = await c.observe(jobId, `call-w31a-${jobId}`)
				expect(c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-w31a-${jobId}`, again.output))).toBe(
					1,
				)
			}
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
			expect(c.snapshot().representations.notificationMarkers).toBe(0)
			expect(c.snapshot().representations.primaryReceipts).toBe(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)
	/**
	 * W3.1b — PATH A RESTORATION THROUGH A CLASSIFIED AUTHORITY FAILURE.
	 *
	 * This is the restoration class most compatible with the retained incident
	 * capture, because the owner stays ACTIVE throughout: the publication
	 * attempts settlement, the authority returns a classified infrastructure
	 * failure (the production `audit.kind !== "directive"` branch), and
	 * `consumeTerminal` restores the live marker while RETAINING the compact
	 * terminal receipt it recorded before the decision. The owner therefore
	 * sees `unconsumedOwnedTerminalJobIdsCount = activeNotifyCount = N` with
	 * `heldTerminalResults = 0`, `reservedMarkers = 0` and NO containment
	 * failure — the incident's exact representation shape.
	 *
	 * The authority seam is the INCUMBENT test seam the coordinator documents
	 * for exactly this purpose ("Tests may override this to inject a
	 * deterministic policy"). It is not a hand-mutation of coordinator state:
	 * the failure is delivered through the same hook production uses, and the
	 * coordinator's own classifier interprets it.
	 */
	it("W3.1b: a classified authority failure restores the live obligation (owner active)", async () => {
		const classifiedFailure: ConsumeTerminalAuthorityFn = async () => ({
			kind: "decode_error",
			reason: "eac10-w3 classified authority failure",
			classification: "background_notify_authority_elm_decode_error",
			requestId: "eac10-w3",
		})
		const c = compose({ consumeTerminalAuthority: classifiedFailure })
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob(), await c.startNotifyJob()]

			const decisions: string[] = []
			for (const jobId of jobIds) {
				decisions.push(await c.publishTerminal(jobId))
			}
			await flushDispatch()

			// The production classifier converted every failure to no_marker and
			// RESTORED the obligation.
			expect(decisions).toEqual(["no_marker", "no_marker", "no_marker"])

			const shape = c.snapshot().representations
			// eslint-disable-next-line no-console
			console.log(
				`[EAC10-W3.1b] decisions=${JSON.stringify(decisions)} activeOwner=${SESSION_ID}/${TASK_ID} shape=${JSON.stringify(shape)} count=${c.count()} activeNotify=${c.coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)} outstanding=${JSON.stringify(c.outstanding())}`,
			)

			expect(shape.notificationMarkers).toBe(3)
			expect(shape.primaryReceipts).toBe(3)
			expect(shape.heldTerminalResults).toBe(0)
			expect(shape.reservedMarkers).toBe(0)
			expect(shape.secondaryReceipts).toBe(0)
			expect(shape.nonNotifyObservations).toBe(0)

			// The owner is ACTIVE and held by ITS OWN live markers.
			expect(c.coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)).toBe(3)
			expect(c.count()).toBe(3)
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			// A fresh canonical observation with a NEW invocation identity (the
			// authority hook only governs Path A, so Path B/C go through the
			// real settle path) must still be able to settle it.
			const [jobA, jobB, jobC] = jobIds as [string, string, string]
			const observed = await c.observe(jobA, "call-w31b-recovery")
			expect(observed.output[0]?.state).toBe("exited")
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

			expect(c.coordinator.commitDeferredCanonicalObservations(exactHandoff("call-w31b-recovery", observed.output))).toBe(1)
			expect(c.outstanding().sort()).toEqual([jobB, jobC].sort())

			for (const jobId of [jobB, jobC]) {
				const again = await c.observe(jobId, `call-w31b-${jobId}`)
				expect(c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-w31b-${jobId}`, again.output))).toBe(
					1,
				)
			}
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)
	/**
	 * W3.2 — C04 SUCCESSOR: THE MISMATCHED COMMITMENT UNDER A NON-DRAINED
	 * NOTIFICATION OUTCOME.
	 *
	 * The W2 C04 witness proved the FAIL-SAFE direction of a mismatched
	 * commitment and then RELIED ON THE SUCCESSFUL NOTIFICATION FALLBACK for
	 * convergence (`publishTerminal` returned `drained`). That fallback is
	 * exactly what the incident did not have: its notification publication had
	 * attempted settlement and never drained.
	 *
	 * This witness removes the fallback. The obligation that survives the
	 * mismatched commitment is then published through Path A while the owner
	 * is legitimately absent, so the publication RESTORES the live marker
	 * instead of draining it. The question the ACT asks is then decided by
	 * execution: can a FRESH canonical observation with a NEW invocation
	 * identity, followed by legitimate commitment, still reach and settle the
	 * remaining obligation?
	 */
	it("W3.2: a mismatched commitment followed by a non-drained publication is settled by a fresh observation", async () => {
		const c = compose()
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob(), await c.startNotifyJob()]
			const [jobA, jobB, jobC] = jobIds as [string, string, string]

			// One deferred observation per invocation, all outstanding.
			const observed = new Map<string, ObservationResult>()
			for (const jobId of jobIds) {
				observed.set(jobId, await c.observe(jobId, `call-${jobId}`))
			}
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(3)
			expect(c.count()).toBe(3)

			// Settle A and B legitimately.
			expect(
				c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-${jobA}`, observed.get(jobA)?.output)),
			).toBe(1)
			expect(
				c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-${jobB}`, observed.get(jobB)?.output)),
			).toBe(1)
			expect(c.outstanding()).toEqual([jobC])

			// THE MISMATCHED COMMITMENT: C's invocation commits A's RECORD.
			// It must settle NOTHING and must not be treated as consumption.
			expect(
				c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-${jobC}`, observed.get(jobA)?.output)),
			).toBe(0)
			expect(c.outstanding()).toEqual([jobC])
			expect(c.count()).toBe(1)
			expect(c.snapshot().representations.notificationMarkers).toBe(1)
			// The invocation's record was released by that boundary (its own
			// terminal lifecycle event), so a later commit for the same identity
			// settles nothing either — the fail-safe direction.
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)
			expect(
				c.coordinator.commitDeferredCanonicalObservations(exactHandoff(`call-${jobC}`, observed.get(jobC)?.output)),
			).toBe(0)
			expect(c.outstanding()).toEqual([jobC])

			// THE NON-DRAINED NOTIFICATION OUTCOME for the surviving obligation.
			c.setOwner(undefined)
			const publication = await c.publishTerminal(jobC)
			await flushDispatch()
			expect(publication).toBe("owner_mismatch")

			const heldShape = c.snapshot().representations
			// eslint-disable-next-line no-console
			console.log(
				`[EAC10-W3.2] afterMismatchedCommit=${JSON.stringify(c.outstanding())} publication=${publication} shape=${JSON.stringify(heldShape)} count=${c.count()} activeNotify=${c.coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID)}`,
			)
			// Still outstanding, still recoverable: the notification path did NOT
			// converge, so only a fresh canonical observation can.
			expect(c.outstanding()).toEqual([jobC])
			expect(heldShape.notificationMarkers).toBe(1)
			expect(heldShape.primaryReceipts).toBe(1)
			expect(heldShape.heldTerminalResults).toBe(0)
			expect(heldShape.reservedMarkers).toBe(0)

			// THE FRESH OBSERVATION: a NEW invocation identity, legitimate
			// commitment. This is the transition the ACT requires to decide.
			c.setOwner({ sessionId: SESSION_ID, taskId: TASK_ID })
			const fresh = await c.observe(jobC, "call-w32-fresh")
			expect(fresh.output[0]?.ok).toBe(true)
			expect(fresh.output[0]?.state).toBe("exited")
			expect(c.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)
			// Observation is deliberately NOT treated as settlement.
			expect(c.outstanding()).toEqual([jobC])

			const settledFresh = c.coordinator.commitDeferredCanonicalObservations(exactHandoff("call-w32-fresh", fresh.output))
			expect(settledFresh).toBe(1)
			expect(c.outstanding()).toEqual([])
			expect(c.count()).toBe(0)
			expect(c.snapshot().representations.notificationMarkers).toBe(0)
			expect(c.snapshot().representations.primaryReceipts).toBe(0)

			// Conservation: the reconciled publication cannot resurrect it.
			const late = await c.publishTerminal(jobC)
			await flushDispatch()
			expect(late).toBe("no_marker")
			expect(c.outstanding()).toEqual([])
		} finally {
			await c.dispose()
		}
	}, 120_000)

	/**
	 * W3.3 — ORDERING AND OWNERSHIP, ENDING IN REAL COMPLETION ADMISSION.
	 *
	 * The original C05 is a COORDINATOR-CONJUNCT witness: it reads the
	 * coordinator's outstanding count and nothing else. This witness closes the
	 * gap the ACT names — it exercises the ACTUAL completion admission and
	 * reevaluation on the SAME obligation, through the real session-event
	 * coordinator, so the assertion is about whether a completion is
	 * AUTHORIZED, not about a counter.
	 *
	 * THE ORDERING (no sleeps manufacture it; each boundary is driven):
	 *
	 *   1. an owned notify job is launched and its marker registered;
	 *   2. the owner lifecycle transition happens and the terminal fact is
	 *      published through Path A, which RESTORES the live obligation
	 *      (attempted settlement, not drained);
	 *   3. a completion is requested (the real `submit_and_exit` / `done`
	 *      event) while that obligation is outstanding;
	 *   4. the terminal-idle/reevaluation transition runs — the completion
	 *      must still be REFUSED, because the blocker is legitimate;
	 *   5. a fresh canonical observation is COMMITTED, which is the only
	 *      authority that settles the obligation;
	 *   6. the same reevaluation runs again — the completion is now ADMITTED.
	 */
	it("W3.3: the completion is admitted only after the restored obligation is settled", async () => {
		const h = composeCompletion()
		try {
			const jobId = await h.startOwnedJob()

			// (2) Owner lifecycle transition, then Path A publication.
			h.setOwner(undefined)
			expect(await h.publishTerminal(jobId)).toBe("owner_mismatch")
			await flushDispatch()
			expect(h.outstanding()).toEqual([jobId])
			expect(h.notify.activeNotifyCountForOwner(COMPLETION_SESSION, COMPLETION_TASK)).toBe(1)

			// (3)/(4) Completion requested and reevaluated while the obligation
			// is outstanding.
			h.setOwner({ sessionId: COMPLETION_SESSION, taskId: COMPLETION_TASK })
			await h.emitSubmitAndExit()
			await flushDispatch()
			await h.reevaluate()
			const commitsAtHold = h.completionCommits()
			// eslint-disable-next-line no-console
			console.log(
				`[EAC10-W3.3] held outstanding=${JSON.stringify(h.outstanding())} completionCommits=${commitsAtHold} shape=${JSON.stringify(h.notify.diagnosticObservationCapacitySnapshot().representations)}`,
			)
			expect(h.outstanding()).toEqual([jobId])
			expect(commitsAtHold).toBe(0)

			// (5) THE ONLY SETTLING AUTHORITY: a committed canonical observation.
			const observed = await h.observe(jobId, "call-w33-completion")
			expect(observed.output[0]?.state).toBe("exited")
			expect(h.outstanding()).toEqual([jobId])
			expect(h.notify.commitDeferredCanonicalObservations(exactHandoff("call-w33-completion", observed.output))).toBe(1)
			expect(h.outstanding()).toEqual([])

			// (6) Reevaluation admits the completion.
			await h.reevaluate()
			const commitsAfterSettlement = h.completionCommits()
			// eslint-disable-next-line no-console
			console.log(
				`[EAC10-W3.3] settled outstanding=${JSON.stringify(h.outstanding())} completionCommits=${commitsAfterSettlement}`,
			)
			expect(commitsAfterSettlement).toBe(1)
		} finally {
			await h.dispose()
		}
	}, 120_000)

	/**
	 * W4 — THE FULL SUPPORTED RECONCILIATION OPERATION.
	 *
	 * W3 established that the mechanism is sound once the operation is driven.
	 * W4 exercises the operation the way the RUNTIME actually offers it, and
	 * keeps the six verdicts distinct:
	 *
	 *   TOOL REGISTRY PRESENCE      — `command_status` is in the session's
	 *                                 capability projection;
	 *   EFFECTIVE ADMISSION         — the host's own control state machine
	 *                                 converts that presence into a permitted
	 *                                 action (`HELD` / `observe_then_submit`)
	 *                                 and REFUSES (`CANNOT_CONTINUE`) when the
	 *                                 observation mechanism is absent;
	 *   SUCCESSFUL OBSERVATION      — the real tool returned the real
	 *                                 terminal record for the obligation;
	 *   COMMITTED OBSERVATION       — the host commitment callback ran; the
	 *                                 obligation is still outstanding here;
	 *   AUTHORITATIVE SETTLEMENT    — the incumbent settlement released it;
	 *   ACTUAL COMPLETION           — the completion commit was written.
	 *
	 * The conditions this item is stated under are the incident's: the
	 * engineering obligations are SETTLED (nothing else is owed and no job is
	 * still running) and LEGITIMATE TERMINAL RECONCILIATION IS REQUIRED (one
	 * owned terminal obligation was published, attempted settlement and did
	 * not drain). Admission and result delivery are NOT replaced by direct
	 * coordinator-method invocation: the tool executes through the production
	 * tool object and the handoff goes through the production commitment
	 * callback.
	 */
	it("W4: the advertised reconciliation operation is admitted, committed, settled and completed", async () => {
		const h = composeCompletion()
		try {
			const jobId = await h.startOwnedJob()

			// The legitimate non-drained terminal obligation.
			h.setOwner(undefined)
			expect(await h.publishTerminal(jobId)).toBe("owner_mismatch")
			await flushDispatch()
			h.setOwner({ sessionId: COMPLETION_SESSION, taskId: COMPLETION_TASK })
			expect(h.outstanding()).toEqual([jobId])

			const unconsumedJobIds = h.notify.unconsumedOwnedTerminalJobIdsForOwner(COMPLETION_SESSION, COMPLETION_TASK)
			const unconsumedCount = h.notify.unconsumedTerminalCountForOwner(COMPLETION_SESSION, COMPLETION_TASK)

			// (1) ADVERTISEMENT — the host's own typed control for THIS owner.
			const control = completeContinuationControlFromSession({
				sessionId: COMPLETION_SESSION,
				taskId: COMPLETION_TASK,
				unconsumedCount,
				unconsumedJobIds,
				availableObservationMechanisms: ["command_status"],
				availableCompletionMechanisms: ["submit_and_exit"],
				previousSubmitWasCommitted: false,
			})
			expect(control.completionStatus).toBe("HELD")
			expect(control.requiredAction).toBe("observe_then_submit")
			// IDENTITY CONTINUITY: the advertised control names exactly the
			// obligation the coordinator holds.
			expect(control.heldJobIds).toEqual([jobId])
			expect(control.heldObservationCount).toBe(1)

			// (2) EFFECTIVE ADMISSION is NOT registry presence: with the
			// observation mechanism absent from the capability projection the
			// same state machine refuses to continue.
			const unadmitted = completeContinuationControlFromSession({
				sessionId: COMPLETION_SESSION,
				taskId: COMPLETION_TASK,
				unconsumedCount,
				unconsumedJobIds,
				availableObservationMechanisms: [],
				availableCompletionMechanisms: ["submit_and_exit"],
				previousSubmitWasCommitted: false,
			})
			expect(unadmitted.completionStatus).toBe("CANNOT_CONTINUE")
			expect(unadmitted.requiredAction).toBe("fail_closed")
			expect(resolveCompletionContinuationTools(control).observationTools).toEqual(["command_status"])

			// A completion is requested and reevaluated while HELD.
			await h.emitSubmitAndExit()
			await flushDispatch()
			await h.reevaluate()
			expect(h.completionCommits()).toBe(0)

			// (3)/(4) EXECUTION + RESULT DELIVERY through the admitted tool.
			const observed = await h.observe(jobId, "call-w4-reconcile")
			expect(observed.output[0]?.jobId).toBe(jobId)
			expect(observed.output[0]?.ok).toBe(true)
			expect(observed.output[0]?.state).toBe("exited")
			// A successful observation is NOT settlement.
			expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
			expect(h.outstanding()).toEqual([jobId])

			// (5) HOST COMMITMENT CALLBACK -> AUTHORITATIVE SETTLEMENT.
			expect(h.notify.commitDeferredCanonicalObservations(exactHandoff("call-w4-reconcile", observed.output))).toBe(1)
			expect(h.outstanding()).toEqual([])
			expect(h.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			// (6) C10/BCB REEVALUATION -> COMPLETION AUTHORIZATION.
			await h.reevaluate()
			const commits = h.completionCommits()
			// eslint-disable-next-line no-console
			console.log(
				`[EAC10-W4] control=${control.completionStatus}/${control.requiredAction} heldJobIds=${JSON.stringify(control.heldJobIds)} unadmitted=${unadmitted.completionStatus} settledOutstanding=${JSON.stringify(h.outstanding())} completionCommits=${commits}`,
			)
			expect(commits).toBe(1)
		} finally {
			await h.dispose()
		}
	}, 120_000)
})
/**
 * Flush the fire-and-forget wake dispatch (not awaited by Path A). This only
 * drains already-queued microtasks and already-scheduled timers; it never
 * manufactures an ordering the schedule did not create.
 */
async function flushDispatch(): Promise<void> {
	for (let i = 0; i < 8; i += 1) {
		await Promise.resolve()
	}
	await new Promise((resolve) => setTimeout(resolve, 50))
}

/**
 * W3.3 — THE SAME PRODUCTION COORDINATOR UNDER REAL COMPLETION ADMISSION.
 *
 * This harness adds the INCUMBENT host boundaries the completion decision
 * actually consults (the wiring `SdkController` installs, mirrored by
 * `background-completion-barrier01-correction04.bcb01-c4.test.ts`):
 *
 *   - `getUnconsumedOwnedTerminalResultCount` / ...`JobIds` -> the SAME
 *     `BackgroundNotifyCoordinator` accessors the BCB/C10 conjunct counts;
 *   - the MANDATORY Elm completion-authority provider and the truthful
 *     `liveTools` projection, without which the gate fail-closes for reasons
 *     unrelated to this ACT;
 *   - `setTurnPhase`, whose `completed` write is the observable COMPLETION
 *     COMMIT (the thing the barrier is allowed or refused to do).
 *
 * Nothing here replaces admission with a direct coordinator call: the
 * completion is admitted (or held) by driving the real
 * `submit_and_exit`/`done` event and the real
 * `reevaluateDeferredCompletionBarrier()` transition.
 */
interface CompletionHarness {
	readonly notify: BackgroundNotifyCoordinator
	readonly sessions: SdkSessionEventCoordinator
	readonly startOwnedJob: () => Promise<string>
	readonly publishTerminal: (jobId: string) => Promise<string>
	readonly observe: (jobId: string, toolCallId: string) => Promise<ObservationResult>
	readonly setOwner: (owner: Owner | undefined) => void
	readonly emitSubmitAndExit: () => Promise<void>
	readonly reevaluate: () => Promise<void>
	readonly completionCommits: () => number
	readonly outstanding: () => string[]
	readonly dispose: () => Promise<void>
}

const COMPLETION_SESSION = "sess-eac10-w3-completion"
const COMPLETION_TASK = "task-eac10-w3-completion"

function composeCompletion(): CompletionHarness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	let owner: Owner | undefined = { sessionId: COMPLETION_SESSION, taskId: COMPLETION_TASK }
	let now = 0
	const manager = new CommandJobManager()
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
	})
	let completionCommitCount = 0
	const sessions = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: COMPLETION_SESSION,
				sdkHost: { send: () => Promise.resolve() },
				unsubscribe: vi.fn(),
				startResult: { sessionId: COMPLETION_SESSION },
				isRunning: false,
			}),
			setRunning: vi.fn(),
		},
		messages: { appendAndEmit: vi.fn() },
		taskHistory: { updateTaskUsage: vi.fn() },
		getTask: () => ({ taskId: COMPLETION_TASK }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: string, anchorTs: number, writerId?: string) => {
			if (phase === "completed") {
				completionCommitCount += 1
			}
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		},
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => notify.activeNotifyCountForOwner(COMPLETION_SESSION, COMPLETION_TASK),
		// NO job is still running: the ONLY legitimate blocker under test is the
		// owned but unobserved terminal obligation.
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: (sid: string | undefined) =>
			sid !== COMPLETION_SESSION ? 0 : notify.unconsumedTerminalCountForOwner(COMPLETION_SESSION, COMPLETION_TASK),
		getUnconsumedOwnedTerminalJobIds: (sid: string | undefined, tid: string | undefined) =>
			sid !== COMPLETION_SESSION ? [] : notify.unconsumedOwnedTerminalJobIdsForOwner(COMPLETION_SESSION, tid),
		hasActiveNotify: (jobId: string) => notify.hasActiveNotify(jobId),
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getElmCompletionAuthorityDecision: legacyHarnessElmProvider(),
		liveTools: () => ["command_status", "submit_and_exit"],
		getLaunchedBackgroundJobIds: () => [],
	} as unknown as SdkSessionEventCoordinatorOptions)
	return {
		notify,
		sessions,
		startOwnedJob: async () => {
			const started = await manager.start({
				command: `printf 'EAC10_W3_COMPLETION\\n'`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 120_000,
			})
			expect(
				notify.registerMarker({ jobId: started.jobId, sessionId: COMPLETION_SESSION, taskId: COMPLETION_TASK }).kind,
			).toBe("registered")
			return started.jobId
		},
		publishTerminal: async (jobId: string) => {
			const observed = await manager.status({ jobId, waitMs: 20_000 })
			if (!observed.ok || !observed.snapshot) {
				return "no_snapshot"
			}
			const snapshot = observed.snapshot
			const decision = await notify.consumeTerminal({
				jobId,
				terminalState: snapshot.state,
				exitCode: snapshot.exitCode,
				reason: snapshot.signal,
				isContainmentFailed: snapshot.state === "containment_failed",
				outputTail: snapshot.stdout?.slice(-1024),
			})
			return decision.kind
		},
		observe: async (jobId: string, toolCallId: string) => {
			const tool = createCommandStatusTool(manager, {
				backgroundNotifyCoordinator: notify,
				resolveActiveOwner: () => owner,
				deferCanonicalObservationSettlement: true,
			})
			const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
				{ jobId, awaitTerminal: true },
				{ toolCallId },
			)) as ObservationResult["output"]
			return { output }
		},
		setOwner: (next) => {
			owner = next
		},
		emitSubmitAndExit: async () => {
			translatorState.setAttemptCompletionSeen()
			translatorState.setTerminalResponseCommittedThisTurn()
			await sessions.handleSessionEvent({
				type: "agent_event",
				payload: {
					sessionId: COMPLETION_SESSION,
					event: { type: "done", reason: "completed", text: "Task completed.", iterations: 1 } as never,
				},
			} as CoreSessionEvent)
		},
		reevaluate: async () => {
			await sessions.reevaluateDeferredCompletionBarrier()
			await flushDispatch()
		},
		completionCommits: () => completionCommitCount,
		outstanding: () => notify.unconsumedOwnedTerminalJobIdsForOwner(COMPLETION_SESSION, COMPLETION_TASK),
		dispose: async () => {
			await manager.dispose()
			notify.dispose()
		},
	}
}
