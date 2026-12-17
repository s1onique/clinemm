/**
 * ACT-CLINEMM-EAC-TOCA-C4-TERMINAL-DISPOSITION-AND-RECOVERY-COMPOSITION-01
 * — W1: D01 / D02 disposition conservation pressure witnesses.
 *
 * PURPOSE: qualify the accepted C3 terminal evidence-loss disposition
 * (`terminal_fact_unretained`) under the ACTUAL bounded disposition store
 * capacity (`MAX_TERMINAL_DISPOSITIONS = 128`), across below/at/above-cap
 * population pressure (more than one full turnover), with REAL measured jobs,
 * REAL production admission seams and REAL observation/commit paths.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM with SYNTHETIC_REAL setup populations
 * (pressure populations are produced by the real production admission seam
 * `recordTerminalReceiptFromLifecycle` at the real primary-receipt cap — never
 * by private map padding). Measured jobs J / V are REAL `CommandJobManager`
 * subprocesses. Observation uses the real `createCommandStatusTool` with
 * `deferCanonicalObservationSettlement: true` and the real production commit
 * handoff `commitDeferredCanonicalObservations`.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_TERMINAL_DISPOSITIONS,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "1797501697529_ayfke"
const TASK_ID = "1797501697529_ayfke"
const FOREIGN_SESSION = "someone-else"
const FOREIGN_TASK = "someone-else"
/** A distinct owner used only for the pressure population identities. */
const PRESSURE_SESSION = "c4-pressure-owner"
const PRESSURE_TASK = "c4-pressure-owner"

describe("ACT-CLINEMM-EAC-TOCA-C4 — terminal disposition pressure (D01/D02)", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "c4-pressure-"))
		manager = new CommandJobManager()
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

	/** Fill the primary receipt store with `count` obligation-backed facts. */
	function fillBackedReceipts(count: number): string[] {
		const ids: string[] = []
		for (let i = 0; i < count; i += 1) {
			const jobId = `cmd_c4_backed_${i}`
			const recorded = coordinator.recordNonNotifyTerminalObservation({
				jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			})
			expect(recorded.kind).toBe("recorded")
			const receipt = recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			})
			expect(receipt.kind).toBe("recorded")
			ids.push(jobId)
		}
		return ids
	}

	async function startRealTerminalJob(tag: string): Promise<{
		jobId: string
		state: string
		exitCode: number | undefined
	}> {
		const started = await manager.start({
			command: `printf 'c4-${tag}\\n'`,
			cwd: workdir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 10_000,
		})
		await started.terminalPromise
		const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
		const state = status.snapshot.state
		if (state === "running" || state === "containment_failed") {
			throw new Error(`fixture requires a settled terminal state, got ${state}`)
		}
		return { jobId: started.jobId, state, exitCode: status.snapshot.exitCode }
	}

	/**
	 * Produce `count` REAL refusal loss dispositions through the production
	 * admission seam: the primary receipt store is already at cap, so each
	 * fact-before-obligation terminal event is REFUSED and records the
	 * job-specific `terminal_fact_unretained` disposition (never a private
	 * map write).
	 */
	function pressureRefusalLoss(prefix: string, count: number): void {
		for (let i = 0; i < count; i += 1) {
			const jobId = `${prefix}_${i}`
			const r = recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId,
				ownerSessionId: PRESSURE_SESSION,
				ownerTaskId: PRESSURE_TASK,
				jobState: "exited",
				exitCode: 0,
			})
			expect(r.kind).toBe("no_obligation")
		}
	}

	function buildProductionTool(owner = { sessionId: SESSION_ID, taskId: TASK_ID }) {
		return createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => owner,
			deferCanonicalObservationSettlement: true,
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/** Plain `unknown_job` = a known owned blocker masquerading as an unknown job. */
	function isPlainUnknownJob(record: Record<string, unknown>): boolean {
		return (
			record.ok === false &&
			typeof record.error === "string" &&
			record.error.includes("unknown_job") &&
			record.observation === undefined
		)
	}

	async function observe(jobId: string, toolCallId: string): Promise<{ record: Record<string, unknown>; output: unknown }> {
		const tool = buildProductionTool()
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as Array<Record<string, unknown>>
		return { record: output[0] ?? {}, output }
	}

	function settle(toolCallId: string, output: unknown): number {
		return coordinator.commitDeferredCanonicalObservations({
			toolCallId,
			toolName: "command_status",
			isError: false,
			output,
		})
	}

	// ---------------------------------------------------------------------
	// D01 — measured identity under disposition pressure below/at/above cap
	// ---------------------------------------------------------------------
	it("D01: known owned J with terminal_fact_unretained stays truthfully unavailable across disposition pressure below/at/above cap", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		const backed = fillBackedReceipts(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		// Real measured job J: terminal fact arrives BEFORE its obligation.
		const job = await startRealTerminalJob("d01-j")
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")

		// Accepted loss marker; NO receipt recorded for J (independent check).
		expect(coordinator.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(1)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		// Snapshot is present at this moment (independent check).
		expect((await manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(true)

		// Delayed obligation registration through the REAL non-notify seam.
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(job.jobId)

		// The manager's bounded FIFO evicts J's heavy terminal snapshot.
		await startRealTerminalJob("d01-evictor")
		expect((await manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(false)
		// Independent receipt absence: J is not deliverable through the
		// host-owned path (no receipt, no capacity drop receipt).
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).not.toContain(job.jobId)
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(0)
		// Independent disposition presence + exact owner.
		const preDisp = coordinator.terminalDispositionFor(job.jobId)
		expect(preDisp?.kind).toBe("terminal_fact_unretained")
		expect(preDisp?.sessionId).toBe(SESSION_ID)
		expect(preDisp?.taskId).toBe(TASK_ID)

		// Pre-pressure observation: truthful typed unavailable, zero settlement.
		const pre = await observe(job.jobId, "inv-c4-d01-pre")
		expect(pre.record.observation).toBe("observation_unavailable")
		expect(pre.record.ok).toBe(false)
		expect(pre.record.state).toBeUndefined()
		expect(pre.record.exitCode).toBeUndefined()
		expect(settle("inv-c4-d01-pre", pre.output)).toBe(0)
		expect(ownedOutstanding()).toContain(job.jobId)

		const expectedOutstanding = new Set([...backed, job.jobId])

		// BELOW CAP — real refusal losses from the production seam.
		pressureRefusalLoss("cmd_c4_d01_p", 10)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(11)
		expect(coordinator.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")

		// AT CAP — pad exactly to the actual store capacity.
		pressureRefusalLoss("cmd_c4_d01_q", MAX_TERMINAL_DISPOSITIONS - 11)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)
		expect(coordinator.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")
		// No eviction yet: the oldest pressure marker is still retained.
		expect(coordinator.terminalDispositionFor("cmd_c4_d01_p_0")?.kind).toBe("terminal_fact_unretained")

		// ABOVE CAP — more than TWO full turnovers of unbacked pressure.
		const turnover = MAX_TERMINAL_DISPOSITIONS * 3
		pressureRefusalLoss("cmd_c4_d01_r", turnover)
		// The actual cap is respected exactly (no unbounded store).
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)
		// Turnover actually happened: the oldest unbacked markers are evicted,
		// the newest are retained.
		expect(coordinator.terminalDispositionFor("cmd_c4_d01_p_0")).toBeUndefined()
		expect(coordinator.terminalDispositionFor("cmd_c4_d01_q_0")).toBeUndefined()
		expect(coordinator.terminalDispositionFor(`cmd_c4_d01_r_${turnover - 1}`)?.kind).toBe("terminal_fact_unretained")
		// J is outstanding-backed ⇒ CONSERVED across every turnover.
		expect(coordinator.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")

		// Post-pressure observation of J is still truthful; no false settlement.
		const post = await observe(job.jobId, "inv-c4-d01-post")
		expect(post.record.observation).toBe("observation_unavailable")
		expect(post.record.ok).toBe(false)
		expect(post.record.state).toBeUndefined()
		expect(post.record.exitCode).toBeUndefined()
		expect(settle("inv-c4-d01-post", post.output)).toBe(0)

		// Exact outstanding set conserved: every backed obligation + J.
		const outstandingAfter = ownedOutstanding()
		expect(outstandingAfter.length).toBe(MAX_TERMINAL_RECEIPTS + 1)
		expect(new Set(outstandingAfter)).toEqual(expectedOutstanding)

		// FOREIGN control: no cross-owner existence oracle.
		const foreignTool = buildProductionTool({ sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK })
		const foreignOutput = (await foreignTool.execute({ jobId: job.jobId, waitMs: 0 }, {
			toolCallId: "inv-c4-d01-foreign",
		} as never)) as Array<Record<string, unknown>>
		expect(foreignOutput[0]?.observation).not.toBe("observation_unavailable")
		expect(isPlainUnknownJob(foreignOutput[0] ?? {})).toBe(true)
		expect(ownedOutstanding()).toContain(job.jobId)

		// TRULY UNKNOWN control: a never-owned id is a plain unknown_job.
		const unknown = await observe("cmd_c4_d01_never_seen", "inv-c4-d01-unknown")
		expect(isPlainUnknownJob(unknown.record)).toBe(true)
		expect(unknown.record.observation).toBeUndefined()
	})

	// ---------------------------------------------------------------------
	// D02-A — refusal loss marker + pressure BEFORE delayed obligation registration
	// ---------------------------------------------------------------------
	it("D02-A: delayed victim V (refusal arm) under disposition pressure before its obligation registration", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		// V is a REAL job whose terminal fact arrives BEFORE its obligation.
		const victim = await startRealTerminalJob("d02a-v")
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: victim.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: victim.state,
			exitCode: victim.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		expect(coordinator.terminalDispositionFor(victim.jobId)?.kind).toBe("terminal_fact_unretained")
		// V holds NO obligation yet (the real pending-handoff delay).
		expect(ownedOutstanding()).not.toContain(victim.jobId)

		// Disposition pressure BEFORE V's obligation registration.
		pressureRefusalLoss("cmd_c4_d02a_p", MAX_TERMINAL_DISPOSITIONS * 2)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)

		// Now V's delayed obligation materializes through the REAL seam.
		const vRecorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: victim.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(vRecorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(victim.jobId)

		// V's heavy snapshot is evicted by the bounded FIFO.
		await startRealTerminalJob("d02a-evictor")
		expect((await manager.status({ jobId: victim.jobId, waitMs: 0 })).ok).toBe(false)

		const { record, output } = await observe(victim.jobId, "inv-c4-d02a")

		// BOUNDARY CHARACTERIZATION (S3 — no bounded representation exists for
		// the legacy NO-PERMIT path). Without a pre-launch reservation there is
		// NO outstanding identity for the pending handoff during the window
		// between the refused terminal fact and the later registration, so the
		// unbacked `terminal_fact_unretained` marker is reclaimable property and
		// 256 refusal losses (2× cap) evict it. The observation then degrades to
		// a plain `unknown_job` while the obligation is still held.
		//
		// This is the precise boundary the ACT requires us to identify rather
		// than fabricate a bounded pin/tombstone: the REAL production admission
		// path (ticket D02-C) protects the pending handoff through the attached
		// reservation, so the pressure sequence cannot evict the marker there.
		expect(coordinator.terminalDispositionFor(victim.jobId)).toBeUndefined()
		expect(isPlainUnknownJob(record)).toBe(true)
		expect(settle("inv-c4-d02a", output)).toBe(0)
		expect(ownedOutstanding()).toContain(victim.jobId)
	})

	// ---------------------------------------------------------------------
	// D02-B — reclaimed pending victim V + pressure BEFORE obligation registration
	// ---------------------------------------------------------------------
	it("D02-B: reclaimed pending-handoff victim V under disposition pressure before its obligation registration", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		// V is a REAL job whose early fact arrives BEFORE its obligation.
		const victim = await startRealTerminalJob("d02b-v")
		const vLifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: victim.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: victim.state,
			exitCode: victim.exitCode,
		})
		expect(vLifecycle.kind).toBe("no_obligation")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)

		// Fill the rest of the primary with obligation-backed facts.
		fillBackedReceipts(MAX_TERMINAL_RECEIPTS - 1)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		// An admitted obligation needs a slot: the oldest reclaimable pending
		// fact V is reclaimed ⇒ terminal_fact_unretained(V).
		const newcomer = "cmd_c4_d02b_newcomer"
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: newcomer,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		const newcomerReceipt = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: newcomer,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		expect(newcomerReceipt.kind).toBe("recorded")
		expect(coordinator.terminalDispositionFor(victim.jobId)?.kind).toBe("terminal_fact_unretained")
		// V still holds NO obligation yet.
		expect(ownedOutstanding()).not.toContain(victim.jobId)

		// Disposition pressure BEFORE V's obligation registration.
		pressureRefusalLoss("cmd_c4_d02b_p", MAX_TERMINAL_DISPOSITIONS * 2)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)

		// V's delayed obligation materializes through the REAL seam.
		const vRecorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: victim.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(vRecorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(victim.jobId)

		// V's heavy snapshot is evicted by the bounded FIFO.
		await startRealTerminalJob("d02b-evictor")
		expect((await manager.status({ jobId: victim.jobId, waitMs: 0 })).ok).toBe(false)

		const { record, output } = await observe(victim.jobId, "inv-c4-d02b")
		// BOUNDARY CHARACTERIZATION (same S3 boundary as D02-A, reclaimed arm):
		// the legacy no-permit path has no outstanding identity for V during the
		// pending window, so the unbacked reclaimed-fact marker is reclaimable
		// property. D02-C proves the REAL permit-admission path conserves it.
		expect(coordinator.terminalDispositionFor(victim.jobId)).toBeUndefined()
		expect(isPlainUnknownJob(record)).toBe(true)
		expect(settle("inv-c4-d02b", output)).toBe(0)
		expect(ownedOutstanding()).toContain(victim.jobId)
	})

	// ---------------------------------------------------------------------
	// D02-C — REAL production permit admission path: the pending handoff is
	// represented by an ATTACHED reservation before the terminal fact arrives.
	// ---------------------------------------------------------------------
	it("D02-C: REAL permit-admitted pending handoff — reservation makes V outstanding before its terminal fact", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)

		// 1. Pre-launch reservation (real HTEC02 admission contract).
		const reserved = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: SESSION_ID, taskId: TASK_ID },
		})
		expect(reserved.kind).toBe("reserved")
		if (reserved.kind !== "reserved") return
		const permitId = reserved.permitId

		// 2. Real job V.
		const victim = await startRealTerminalJob("d02c-v")

		// 3. Running handoff: attach the permit to V, then register the
		// non-notify observation with that permit.
		const attached = coordinator.attachReservationToJob({
			permitId,
			jobId: victim.jobId,
			owner: { sessionId: SESSION_ID, taskId: TASK_ID },
		})
		expect(attached.kind).toBe("attached")

		// 4. Terminal fact for V (primary already at cap ⇒ refusal ⇒ loss
		// disposition). The attached reservation ALREADY makes job:V
		// outstanding.
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: victim.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: victim.state,
			exitCode: victim.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		expect(coordinator.terminalDispositionFor(victim.jobId)?.kind).toBe("terminal_fact_unretained")

		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: victim.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			permitId,
		})
		expect(recorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(victim.jobId)

		// 5. Disposition pressure before snapshot eviction.
		pressureRefusalLoss("cmd_c4_d02c_p", MAX_TERMINAL_DISPOSITIONS * 2)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)
		expect(coordinator.terminalDispositionFor(victim.jobId)?.kind).toBe("terminal_fact_unretained")

		// 6. Evict the manager snapshot.
		await startRealTerminalJob("d02c-evictor")
		expect((await manager.status({ jobId: victim.jobId, waitMs: 0 })).ok).toBe(false)

		const { record, output } = await observe(victim.jobId, "inv-c4-d02c")
		expect(record.observation).toBe("observation_unavailable")
		expect(record.ok).toBe(false)
		expect(settle("inv-c4-d02c", output)).toBe(0)
		expect(ownedOutstanding()).toContain(victim.jobId)
	})

	// ---------------------------------------------------------------------
	// D03 — authority precedence: a loss write must not erase a stronger
	// authoritative disposition; exact owner is preserved.
	// ---------------------------------------------------------------------
	it("D03: a later evidence-loss write must not downgrade a retained containment_failed authority", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)

		// A REAL job whose containment postcondition was UNPROVEN gets the
		// job-specific containment_failed disposition at the terminalization
		// seam (the real `recordTerminalReceiptFromLifecycle` producer).
		const jc = await startRealTerminalJob("d03-jc")
		const containment = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: 4321,
		})
		expect(containment.kind).toBe("ignored")
		expect(coordinator.terminalDispositionFor(jc.jobId)?.kind).toBe("containment_failed")

		// Duplicate / reordered lifecycle: a `command_job_terminal_committed`
		// event for the SAME identity arrives while no obligation is held and
		// the primary receipt store is at cap ⇒ the evidence-loss write path.
		const reordered = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: jc.state,
			exitCode: jc.exitCode,
		})
		expect(reordered.kind).toBe("no_obligation")

		// Register the obligation so the authority becomes observable.
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: jc.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")

		// DESIRED (S2): stronger containment authority + its PGID evidence are
		// preserved; the loss marker never downgrades it and the host still
		// sees the irrecoverable containment obligation.
		const finalDisposition = coordinator.terminalDispositionFor(jc.jobId)
		expect(finalDisposition?.kind).toBe("containment_failed")
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID)).toContain(jc.jobId)
		expect(ownedOutstanding()).toContain(jc.jobId)

		// Reverse order control: a containment_failed verdict arriving AFTER a
		// loss marker is the stronger authority and must be the retained kind.
		const jr = await startRealTerminalJob("d03-jr")
		expect(
			recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId: jr.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: jr.state,
				exitCode: jr.exitCode,
			}).kind,
		).toBe("no_obligation")
		expect(coordinator.terminalDispositionFor(jr.jobId)?.kind).toBe("terminal_fact_unretained")
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: jr.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
			pgid: 4322,
		})
		expect(coordinator.terminalDispositionFor(jr.jobId)?.kind).toBe("containment_failed")
	})

	// ---------------------------------------------------------------------
	// D04 — legitimate recovery: missing evidence then usable evidence
	// ---------------------------------------------------------------------
	it("D04: a loss marker does not override valid evidence that later becomes observable", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 4 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)

		const job = await startRealTerminalJob("d04-j")
		expect(
			recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId: job.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: job.state,
				exitCode: job.exitCode,
			}).kind,
		).toBe("no_obligation")
		expect(coordinator.terminalDispositionFor(job.jobId)?.kind).toBe("terminal_fact_unretained")
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: job.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")

		// The heavy snapshot is still readable: a legitimate observation returns
		// the REAL terminal evidence and settles the exact obligation once.
		expect((await manager.status({ jobId: job.jobId, waitMs: 0 })).ok).toBe(true)
		const observed = await observe(job.jobId, "inv-c4-d04-first")
		expect(observed.record.ok).toBe(true)
		expect(observed.record.jobId).toBe(job.jobId)
		expect(observed.record.state).toBe(job.state)
		expect(settle("inv-c4-d04-first", observed.output)).toBe(1)
		expect(ownedOutstanding()).not.toContain(job.jobId)

		// Repeated observation/commit cannot double-settle or resurrect the
		// obligation. The commit handoff counts a COMMITTED observation (it can
		// authenticate the repeated snapshot), so the load-bearing assertion is
		// the exact obligation state, not the handoff counter.
		const outstandingBeforeRepeat = coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
		const repeat = await observe(job.jobId, "inv-c4-d04-repeat")
		const repeatSettled = settle("inv-c4-d04-repeat", repeat.output)
		expect(repeatSettled).toBeLessThanOrEqual(1)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(outstandingBeforeRepeat)
		expect(ownedOutstanding()).not.toContain(job.jobId)
		// CLEANUP (production `settleObligationCredit`): the non-containment
		// evidence-loss disposition is reclaimed once its obligation settled —
		// it must not linger and pin a bounded slot, and it must not resurrect.
		expect(coordinator.terminalDispositionFor(job.jobId)).toBeUndefined()
	})

	// ---------------------------------------------------------------------
	// D02-C2 / F02 — pending-handoff ordering conservation with disposition
	// pressure BEFORE the observation obligation is registered.
	// ---------------------------------------------------------------------
	it("D02-C2 / F02: reservation-backed pending handoff conserves identity and disposition across pressure before obligation registration; unprotected victim is evicted", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)

		// Negative reservation control: invalid owner.
		expect(coordinator.tryReserveObservationCapacity({ owner: { sessionId: "", taskId: TASK_ID } }).kind).toBe(
			"invalid_owner",
		)

		// 1. Pre-launch reservation (real admission contract).
		const reserved = coordinator.tryReserveObservationCapacity({
			owner: { sessionId: SESSION_ID, taskId: TASK_ID },
		})
		expect(reserved.kind).toBe("reserved")
		if (reserved.kind !== "reserved") return
		const permitId = reserved.permitId
		// Idempotent reuse of the same permitId does not double-charge.
		expect(
			coordinator.tryReserveObservationCapacity({ owner: { sessionId: SESSION_ID, taskId: TASK_ID }, permitId }).kind,
		).toBe("reserved")

		// 2. Real job V.
		const victim = await startRealTerminalJob("f02-v")

		// Negative attachment controls: foreign owner, unknown permit.
		expect(
			coordinator.attachReservationToJob({
				permitId,
				jobId: victim.jobId,
				owner: { sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK },
			}).kind,
		).toBe("owner_mismatch")
		expect(coordinator.attachReservationToJob({ permitId: "permit-does-not-exist", jobId: victim.jobId }).kind).toBe(
			"invalid_permit",
		)

		// 3. Attach the permit, then ingest V's terminal lifecycle fact.
		expect(
			coordinator.attachReservationToJob({
				permitId,
				jobId: victim.jobId,
				owner: { sessionId: SESSION_ID, taskId: TASK_ID },
			}).kind,
		).toBe("attached")
		expect(
			coordinator.attachReservationToJob({
				permitId,
				jobId: victim.jobId,
				owner: { sessionId: SESSION_ID, taskId: TASK_ID },
			}).kind,
		).toBe("already_attached")
		// Single-use permit: cannot be attached to another job.
		expect(
			coordinator.attachReservationToJob({
				permitId,
				jobId: "cmd_f02_other_job",
				owner: { sessionId: SESSION_ID, taskId: TASK_ID },
			}).kind,
		).toBe("invalid_permit")

		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: victim.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: victim.state,
			exitCode: victim.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		const initial = coordinator.terminalDispositionFor(victim.jobId)
		expect(initial?.kind).toBe("terminal_fact_unretained")
		expect(initial?.sessionId).toBe(SESSION_ID)
		expect(initial?.taskId).toBe(TASK_ID)

		// THE PRESSURE WINDOW: V holds NO observation obligation yet.
		expect(ownedOutstanding()).not.toContain(victim.jobId)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(MAX_TERMINAL_RECEIPTS)

		// Pressure BELOW cap.
		pressureRefusalLoss("cmd_f02_p", 10)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(11)
		expect(coordinator.terminalDispositionFor(victim.jobId)?.kind).toBe("terminal_fact_unretained")
		expect(coordinator.terminalDispositionFor(victim.jobId)?.sessionId).toBe(SESSION_ID)
		expect(coordinator.terminalDispositionFor(victim.jobId)?.taskId).toBe(TASK_ID)
		expect(ownedOutstanding()).not.toContain(victim.jobId)

		// Pressure AT cap.
		pressureRefusalLoss("cmd_f02_q", MAX_TERMINAL_DISPOSITIONS - 11)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)
		expect(coordinator.terminalDispositionFor(victim.jobId)?.kind).toBe("terminal_fact_unretained")
		expect(coordinator.terminalDispositionFor("cmd_f02_p_0")?.kind).toBe("terminal_fact_unretained")
		expect(ownedOutstanding()).not.toContain(victim.jobId)

		// Pressure ABOVE cap: more than two full turnovers. An unprotected victim
		// (an unbacked pressure marker) IS evicted; the reservation-backed
		// pending handoff is conserved with exact identity.
		const turnover = MAX_TERMINAL_DISPOSITIONS * 2 + 6
		pressureRefusalLoss("cmd_f02_r", turnover)
		expect(coordinator.diagnosticTerminalDispositionCount()).toBe(MAX_TERMINAL_DISPOSITIONS)
		expect(coordinator.terminalDispositionFor("cmd_f02_p_0")).toBeUndefined()
		expect(coordinator.terminalDispositionFor("cmd_f02_q_0")).toBeUndefined()
		expect(coordinator.terminalDispositionFor(`cmd_f02_r_${turnover - 1}`)?.kind).toBe("terminal_fact_unretained")
		const conserved = coordinator.terminalDispositionFor(victim.jobId)
		expect(conserved?.kind).toBe("terminal_fact_unretained")
		expect(conserved?.sessionId).toBe(SESSION_ID)
		expect(conserved?.taskId).toBe(TASK_ID)
		expect(ownedOutstanding()).not.toContain(victim.jobId)

		// 4. Register the observation obligation with the SAME permit.
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: victim.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			permitId,
		})
		expect(recorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(victim.jobId)
		// Duplicate registration grants no extra credit.
		const duplicateRecord = coordinator.recordNonNotifyTerminalObservation({
			jobId: victim.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			permitId,
		})
		expect(ownedOutstanding().filter((id) => id === victim.jobId)).toHaveLength(1)

		// 5. Evict V's readable snapshot with the bounded FIFO.
		await startRealTerminalJob("f02-evictor")
		expect((await manager.status({ jobId: victim.jobId, waitMs: 0 })).ok).toBe(false)

		// 6. Observe: truthful typed unavailable, zero settlement, obligation held.
		const { record, output } = await observe(victim.jobId, "inv-c4-f02")
		expect(record.ok).toBe(false)
		expect(record.observation).toBe("observation_unavailable")
		expect(record.state).toBeUndefined()
		expect(settle("inv-c4-f02", output)).toBe(0)
		expect(ownedOutstanding()).toContain(victim.jobId)

		// Foreign observer control.
		const foreignTool = buildProductionTool({ sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK })
		const foreignOutput = (await foreignTool.execute({ jobId: victim.jobId, waitMs: 0 }, {
			toolCallId: "inv-c4-f02-foreign",
		} as never)) as Array<Record<string, unknown>>
		expect(foreignOutput[0]?.observation).not.toBe("observation_unavailable")
		expect(isPlainUnknownJob(foreignOutput[0] ?? {})).toBe(true)
		expect(ownedOutstanding()).toContain(victim.jobId)

		console.log(
			`F02_EVIDENCE ${JSON.stringify({
				victimId: victim.jobId,
				permitId,
				duplicateRegistrationKind: duplicateRecord.kind,
				conservedDispositionKind: conserved?.kind ?? null,
				conservedOwner: { sessionId: conserved?.sessionId ?? null, taskId: conserved?.taskId ?? null },
				evictedUnprotected: coordinator.terminalDispositionFor("cmd_f02_p_0") === undefined,
				observation: { ok: record.ok, observation: record.observation ?? null },
				heldAfterObserve: ownedOutstanding().includes(victim.jobId),
			})}`,
		)
	}, 60_000)

	// ---------------------------------------------------------------------
	// D03 / F06 — containment field and reconciliation conservation.
	// ---------------------------------------------------------------------
	it("D03 / F06: containment_failed conserves exact PGID, reason and owner; weaker/repeated/foreign/wrong-PGID facts conserve it; valid reconciliation retires containment but never discharges observation", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)

		// Narrow the disposition union to its containment_failed member.
		const containmentView = (d: ReturnType<BackgroundNotifyCoordinator["terminalDispositionFor"]>) =>
			d?.kind === "containment_failed" ? d : undefined

		// Containment authority with exact fields (strongest kind).
		const jc = await startRealTerminalJob("f06-jc")
		const containment = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: 4321,
		})
		expect(containment.kind).toBe("ignored")
		const initial = containmentView(coordinator.terminalDispositionFor(jc.jobId))
		expect(initial?.kind).toBe("containment_failed")
		expect(initial?.sessionId).toBe(SESSION_ID)
		expect(initial?.taskId).toBe(TASK_ID)
		expect(initial?.containmentFailed).toBe("substrate_alive")
		expect(initial?.pgid).toBe(4321)

		// Weaker-after-stronger: an evidence-loss write must not downgrade it.
		const weaker = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: jc.state,
			exitCode: jc.exitCode,
		})
		expect(weaker.kind).toBe("no_obligation")
		const afterWeaker = containmentView(coordinator.terminalDispositionFor(jc.jobId))
		expect(afterWeaker?.kind).toBe("containment_failed")
		expect(afterWeaker?.containmentFailed).toBe("substrate_alive")
		expect(afterWeaker?.pgid).toBe(4321)
		expect(afterWeaker?.sessionId).toBe(SESSION_ID)
		expect(afterWeaker?.taskId).toBe(TASK_ID)

		// Repeated fact conserves the authority.
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_alive",
			pgid: 4321,
		})
		expect(coordinator.terminalDispositionFor(jc.jobId)?.kind).toBe("containment_failed")

		// Register the observation obligation: irrecoverable, held.
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: jc.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID)).toContain(jc.jobId)
		expect(ownedOutstanding()).toContain(jc.jobId)

		// Foreign / wrong-PGID / missing-PGID reconciliation: validated, non-mutating.
		const foreignReconcile = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_reconciled",
			jobId: jc.jobId,
			ownerSessionId: FOREIGN_SESSION,
			ownerTaskId: FOREIGN_TASK,
			jobState: "exited",
			pgid: 4321,
		})
		expect((foreignReconcile as { containmentResolution?: { kind: string } }).containmentResolution?.kind).toBe(
			"owner_mismatch",
		)
		const wrongPgid = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_reconciled",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			pgid: 9999,
		})
		expect((wrongPgid as { containmentResolution?: { kind: string } }).containmentResolution?.kind).toBe("stale_evidence")
		const missingPgid = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_reconciled",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
		})
		expect((missingPgid as { containmentResolution?: { kind: string } }).containmentResolution?.kind).toBe(
			"insufficient_evidence",
		)
		expect(coordinator.terminalDispositionFor(jc.jobId)?.kind).toBe("containment_failed")
		expect(containmentView(coordinator.terminalDispositionFor(jc.jobId))?.pgid).toBe(4321)
		expect(ownedOutstanding()).toContain(jc.jobId)

		// Stronger-after-weaker: containment_failed arriving after a loss marker wins.
		const jr = await startRealTerminalJob("f06-jr")
		expect(
			recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId: jr.jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: jr.state,
				exitCode: jr.exitCode,
			}).kind,
		).toBe("no_obligation")
		expect(coordinator.terminalDispositionFor(jr.jobId)?.kind).toBe("terminal_fact_unretained")
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: jr.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
			pgid: 4322,
		})
		const jrDisp = containmentView(coordinator.terminalDispositionFor(jr.jobId))
		expect(jrDisp?.kind).toBe("containment_failed")
		expect(jrDisp?.containmentFailed).toBe("substrate_unknown")
		expect(jrDisp?.pgid).toBe(4322)
		expect(jrDisp?.sessionId).toBe(SESSION_ID)
		expect(jrDisp?.taskId).toBe(TASK_ID)

		// Owner identity is resolved from the held obligation, never the caller claim.
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: jr.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_failed",
			jobId: jr.jobId,
			ownerSessionId: FOREIGN_SESSION,
			ownerTaskId: FOREIGN_TASK,
			jobState: "containment_failed",
			containmentFailed: "substrate_eperm",
			pgid: 4323,
		})
		const jrAfterClaim = containmentView(coordinator.terminalDispositionFor(jr.jobId))
		expect(jrAfterClaim?.sessionId).toBe(SESSION_ID)
		expect(jrAfterClaim?.taskId).toBe(TASK_ID)

		// Valid same-owner/original-PGID reconciliation: retires containment ONLY.
		const resolved = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_containment_reconciled",
			jobId: jc.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			pgid: 4321,
		})
		expect((resolved as { containmentResolution?: { kind: string } }).containmentResolution?.kind).toBe("resolved")
		expect(coordinator.terminalDispositionFor(jc.jobId)).toBeUndefined()
		expect(coordinator.irrecoverableObservationJobIdsForOwner(SESSION_ID, TASK_ID)).not.toContain(jc.jobId)
		// The observation obligation is DISTINCT and still held.
		expect(ownedOutstanding()).toContain(jc.jobId)

		// No fabricated settlement after reconciliation.
		const afterReconcile = await observe(jc.jobId, "inv-c4-f06")
		expect(afterReconcile.record.ok).toBe(false)
		expect(settle("inv-c4-f06", afterReconcile.output)).toBe(0)
		expect(ownedOutstanding()).toContain(jc.jobId)

		console.log(
			`F06_EVIDENCE ${JSON.stringify({
				jc: {
					jobId: jc.jobId,
					pgid: 4321,
					reason: "substrate_alive",
					reconciled: (resolved as { containmentResolution?: { kind: string } }).containmentResolution?.kind,
					dispositionAfterReconcile: coordinator.terminalDispositionFor(jc.jobId)?.kind ?? null,
					heldAfterReconcile: ownedOutstanding().includes(jc.jobId),
					observationAfterReconcile: afterReconcile.record.observation ?? null,
				},
				jr: {
					jobId: jr.jobId,
					pgid: jrAfterClaim?.pgid ?? null,
					reason: jrAfterClaim?.containmentFailed ?? null,
					owner: { sessionId: jrAfterClaim?.sessionId ?? null, taskId: jrAfterClaim?.taskId ?? null },
				},
				foreignReconcile: (foreignReconcile as { containmentResolution?: unknown }).containmentResolution,
				wrongPgid: (wrongPgid as { containmentResolution?: unknown }).containmentResolution,
				missingPgid: (missingPgid as { containmentResolution?: unknown }).containmentResolution,
			})}`,
		)
	}, 60_000)
})
