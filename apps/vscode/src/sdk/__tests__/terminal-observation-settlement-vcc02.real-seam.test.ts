/**
 * ACT-CLINEMM-VCC-02 — TERMINAL OBSERVATION SETTLEMENT REPAIR.
 *
 * THE REPAIRED CONDITION. A required non-notify terminal observation that is
 * registered for a job whose terminal lifecycle event was already processed
 * (so `recordTerminalReceipt` answered `{ kind: "no_obligation" }` and the
 * fact was DISCARDED) had NO authorized settlement transport:
 *
 *   - the committed `command_status` handoff is gone with an aborted run, and
 *   - the HOJO-01 host-owned delivery fallback is receipt-gated
 *     (`pendingNonNotifyDeliveriesForOwner` begins `if (!receipt) continue`),
 *   - and `settleTerminalObservation` refuses (no receipt AND no
 *     `containment_failed` disposition).
 *
 * The completion barrier therefore held on an obligation nothing could settle.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The witness drives the REAL
 * `CommandJobManager` (real subprocess), the REAL production receipt producer
 * `recordTerminalReceiptFromLifecycle` (the exact function
 * `SdkController.handleCommandJobLifecycle` calls), and the REAL consumers
 * (`pendingNonNotifyDeliveriesForOwner`, `settleDeliveredNonNotifyObservations`,
 * `unconsumedOwnedTerminalJobIdsForOwner`). It is NOT live incident evidence.
 *
 * HISTORICAL ATTRIBUTION IS BOUNDED: the mechanism established here is the
 * general coordinator-level fact-discard, not a proven reconstruction of the
 * incident's exact cancellation-to-completion chain.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "1797441046122_iq9lx"
const TASK_ID = "1797441046122_iq9lx"
const FOREIGN_SESSION = "someone-else"
const FOREIGN_TASK = "someone-else"

describe("ACT-CLINEMM-VCC-02 — terminal observation settlement at the real seam", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "vcc02-"))
		manager = new CommandJobManager()
		// The PRODUCTION constructor shape (SdkController.ts:2282): the durable
		// lifecycle store is deliberately UNBOUND in production (DJO-01
		// production isolation), so the repair must not depend on it.
		coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
	})

	afterEach(async () => {
		try {
			coordinator.dispose()
		} catch {
			// disposing an already-disposed coordinator must not mask assertions
		}
		try {
			await manager.dispose()
		} catch {
			// best effort
		}
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	async function terminalJob(tag: string): Promise<string> {
		const started = await manager.start({
			command: `/bin/sh -c 'sleep 0.02; printf "vcc02-${tag}\\n"'`,
			cwd: workdir,
			waitBudgetMs: 0,
			executionDeadlineMs: 600_000,
		})
		await started.terminalPromise
		return started.jobId
	}

	/** The REAL production receipt producer, exactly as SdkController invokes it. */
	function publishCommittedTerminal(jobId: string) {
		return recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
	}

	/** The REAL production non-notify debt registration (running-handoff shape). */
	function registerDebt(jobId: string): void {
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
	}

	/** The REAL completion-barrier membership projection. */
	function blockers(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	function settle(jobId: string, sessionId = SESSION_ID, taskId = TASK_ID): void {
		coordinator.settleDeliveredNonNotifyObservations({ sessionId, taskId, jobIds: [jobId] })
	}

	// ---------------------------------------------------------------------
	// V01 — A01: the RED becomes GREEN, one logical settlement
	// ---------------------------------------------------------------------
	it("V01/A01: a debt whose terminal fact arrived before registration is discharged by the host transport", async () => {
		const jobId = await terminalJob("late")
		// The terminal event is processed BEFORE any obligation is held — the
		// production `no_obligation` transition that used to DISCARD the fact.
		expect(publishCommittedTerminal(jobId).kind).toBe("no_obligation")

		registerDebt(jobId)
		// The obligation is discoverable under its real owner/job identity.
		expect(blockers()).toEqual([jobId])
		// PRE-REPAIR this was [] — the fallback was structurally unreachable.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toEqual([jobId])
		// Being retained is NOT being settled.
		expect(blockers()).toEqual([jobId])

		settle(jobId)
		expect(blockers()).toEqual([])

		// Exactly ONE logical settlement: a repeated settlement is a no-op.
		settle(jobId)
		expect(blockers()).toEqual([])
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
	})

	// ---------------------------------------------------------------------
	// V02 — A04: receipt -> pending fact -> delivery evidence -> settlement
	// ---------------------------------------------------------------------
	it("V02/A04: the delivered fact carries the retained evidence and a receipt alone never consumes", async () => {
		const jobId = await terminalJob("evidence")
		publishCommittedTerminal(jobId)
		// The evidence tail is retained only for a LIVE observation (the
		// incumbent `retainNonNotifyTerminalOutput` contract), so the debt is
		// registered first and the tail attached at the terminalization seam.
		registerDebt(jobId)
		coordinator.retainNonNotifyTerminalOutput({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			outputTail: "vcc02-evidence",
			outputTruncated: false,
		})

		const pending = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)
		expect(pending).toHaveLength(1)
		expect(pending[0].jobId).toBe(jobId)
		expect(pending[0].terminalState).toBe("exited")
		expect(pending[0].exitCode).toBe(0)
		expect(pending[0].outputTail).toBe("vcc02-evidence")
		expect(pending[0].isContainmentFailed).toBe(false)

		// Eligibility is not settlement.
		expect(blockers()).toEqual([jobId])
		settle(jobId)
		expect(blockers()).toEqual([])
	})

	// ---------------------------------------------------------------------
	// V03 — A03/A05: the containment guard is untouched
	// ---------------------------------------------------------------------
	it("V03/A03+A05: an unproven containment mints no positive receipt and keeps blocking", async () => {
		const jobId = await terminalJob("containment")
		registerDebt(jobId)
		const failed = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
			pgid: 4242,
		})
		expect(failed.kind).toBe("ignored")

		// No positive receipt: the delivery fallback stays empty.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
		// The obligation still blocks the barrier.
		expect(blockers()).toEqual([jobId])
		// The truthful non-success settlement remains available.
		const settleOutcome = coordinator.settleTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			isJobActive: () => false,
		})
		expect(settleOutcome.kind).toBe("terminal_with_unavailable_result")
	})

	// ---------------------------------------------------------------------
	// V04 — A09: foreign owner / unattributed fact are refused
	// ---------------------------------------------------------------------
	it("V04/A09: a foreign owner cannot settle the target, and an unattributed fact is not retained", async () => {
		const jobId = await terminalJob("foreign")
		publishCommittedTerminal(jobId)
		registerDebt(jobId)
		expect(blockers()).toEqual([jobId])

		// A foreign owner sees nothing and cannot settle.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(FOREIGN_SESSION, FOREIGN_TASK)).toEqual([])
		settle(jobId, FOREIGN_SESSION, FOREIGN_TASK)
		expect(blockers()).toEqual([jobId])

		// An UNATTRIBUTED fact (no authoritative owner session) is never retained.
		const orphan = await terminalJob("orphan")
		const unattributed = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: orphan,
			jobState: "exited",
			exitCode: 0,
		})
		expect(unattributed.kind).toBe("no_obligation")
		registerDebt(orphan)
		// The ORPHAN has no retained fact (its event carried no authoritative
		// owner identity), while the GENUINE identity's fact stays deliverable.
		const afterOrphan = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)
		expect(afterOrphan).not.toContain(orphan)
		expect(afterOrphan).toEqual([jobId])
		expect(blockers()).toEqual([jobId, orphan])

		// The genuine obligation is still settleable on its own identity only.
		settle(jobId)
		expect(blockers()).toEqual([orphan])
	})

	// ---------------------------------------------------------------------
	// V05 — A07/A08: repeated publication conserves ONE debt and ONE outcome
	// ---------------------------------------------------------------------
	it("V05/A07+A08: repeated terminal publication does not duplicate the debt or its settlement", async () => {
		const jobId = await terminalJob("repeat")
		expect(publishCommittedTerminal(jobId).kind).toBe("no_obligation")
		expect(publishCommittedTerminal(jobId).kind).toBe("no_obligation")
		registerDebt(jobId)
		publishCommittedTerminal(jobId)

		expect(blockers()).toEqual([jobId])
		const pending = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)
		expect(pending).toHaveLength(1)
		expect(pending[0].terminalState).toBe("exited")
		expect(pending[0].exitCode).toBe(0)

		settle(jobId)
		expect(blockers()).toEqual([])
		// A LATE duplicate publication after settlement must not revive the debt.
		publishCommittedTerminal(jobId)
		expect(blockers()).toEqual([])
		settle(jobId)
		expect(blockers()).toEqual([])
	})

	// ---------------------------------------------------------------------
	// V06 — A10: settle one exact identity, retain genuine other blockers
	// ---------------------------------------------------------------------
	it("V06/A10: one settlement discharges only its own identity", async () => {
		const first = await terminalJob("multi-a")
		const second = await terminalJob("multi-b")
		publishCommittedTerminal(first)
		publishCommittedTerminal(second)
		registerDebt(first)
		registerDebt(second)
		expect(blockers()).toEqual([first, second])

		settle(first)
		expect(blockers()).toEqual([second])
		// The other job's fact is still deliverable and independently settleable.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toEqual([second])
		settle(second)
		expect(blockers()).toEqual([])
	})

	// ---------------------------------------------------------------------
	// V07 — NECESSITY: without a published terminal fact the path stays dead
	// ---------------------------------------------------------------------
	it("V07/necessity: an obligation with NO published terminal fact gets no receipt, no delivery, no settlement", async () => {
		const jobId = await terminalJob("no-fact")
		// No terminal lifecycle event is ever published for this identity, so
		// there is no authoritative fact to retain. This is the matched control
		// for V01: ONLY the published fact differs.
		registerDebt(jobId)
		expect(blockers()).toEqual([jobId])
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
		settle(jobId)
		// Nothing was settled: no synthetic success.
		expect(blockers()).toEqual([jobId])
	})
})
