/**
 * ACT-CLINEMM-EAC-TOCA-C3-TERMINAL-EVIDENCE-AVAILABILITY-CONSERVATION-01
 * — Branch A′ desired-contract RED witnesses (RED-U / RED-R / RED-X).
 *
 * PURPOSE: reproduce the terminal-evidence-availability defect (Branch A′),
 * where a terminal fact that arrives BEFORE its obligation is registered is
 * refused at the bounded receipt cap, the manager then evicts the heavy
 * snapshot, and the outstanding OWNED obligation returns a plain `unknown_job`
 * — masquerading a known owned blocker as an unknown job — instead of an
 * honest supported outcome (retained terminal evidence OR the existing typed
 * `observation_unavailable` containment/recovery disposition).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM with SYNTHETIC_REAL setup populations
 * (128 setup identities registered through the real production APIs, never by
 * private map padding). The measured job J and the delayed victim V are REAL
 * `CommandJobManager` subprocesses. Delivery uses the real
 * `createCommandStatusTool` with `deferCanonicalObservationSettlement: true`
 * and the real `commitDeferredCanonicalObservations` handoff.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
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

describe("ACT-CLINEMM-EAC-TOCA-C3 — terminal evidence availability (Branch A′ desired contract)", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "c3-avail-"))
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
			const jobId = `cmd_c3_backed_${i}`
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

	/** Fill the secondary (capacity-drop) store with `count` backing facts. */
	function fillSecondaryReceipts(count: number): void {
		for (let i = 0; i < count; i += 1) {
			const jobId = `cmd_c3_secondary_${i}`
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
			// primary full + no reclaimable victim ⇒ secondary capacity_drop
			expect(receipt.kind).toBe("at_capacity")
		}
	}

	async function startRealTerminalJob(tag: string): Promise<{
		jobId: string
		state: string
		exitCode: number | undefined
	}> {
		const started = await manager.start({
			command: `printf 'c3-${tag}\\n'`,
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

	async function observe(
		jobId: string,
		toolCallId: string,
	): Promise<{
		record: Record<string, unknown>
		output: unknown
	}> {
		const tool = buildProductionTool()
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as Array<Record<string, unknown>>
		return { record: output[0] ?? {}, output }
	}

	// ---------------------------------------------------------------------
	// RED-U (mandatory first) — ALL-BACKED EXHAUSTION (A09 desired contract)
	// ---------------------------------------------------------------------
	it("RED-U: all-backed primary exhaustion at fact-before-obligation yields an honest outcome, never plain unknown_job", async () => {
		// Deterministic single-slot terminal registry so a later job evicts J.
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		// PRIMARY FULL of OBLIGATION-BACKED receipts (every slot protected).
		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		const job = await startRealTerminalJob("red-u")
		// Production fact-before-obligation ordering.
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(job.jobId)

		// The manager FIFO evicts J's heavy terminal snapshot.
		await startRealTerminalJob("red-u-evictor")
		const evicted = await manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		const { record, output } = await observe(job.jobId, "inv-c3-red-u")

		// DESIRED CONTRACT: a known owned blocker NEVER returns a plain unknown_job.
		expect(isPlainUnknownJob(record)).toBe(false)
		const isUnavailable = record.observation === "observation_unavailable"
		const isRealEvidence = record.ok === true && record.state === job.state
		expect(isUnavailable || isRealEvidence).toBe(true)

		if (isUnavailable) {
			// Containment, NOT fabricated success.
			expect(record.ok).toBe(false)
			expect(record.state).toBeUndefined()
			expect(record.exitCode).toBeUndefined()
			// The obligation stays held (completion barrier intact; no discharge).
			expect(ownedOutstanding()).toContain(job.jobId)
			const settled = coordinator.commitDeferredCanonicalObservations({
				toolCallId: "inv-c3-red-u",
				toolName: "command_status",
				isError: false,
				output,
			})
			expect(settled).toBe(0)
		} else {
			// Retention path: real terminal evidence with truthful output-availability.
			expect(record.outputRetained).toBe(false)
		}
	})

	// ---------------------------------------------------------------------
	// RED-U forced no-evidence arm — BOTH stores at cap
	// ---------------------------------------------------------------------
	it("RED-U (forced no-evidence): both stores exhausted yields the EXACT typed observation_unavailable outcome", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)
		fillSecondaryReceipts(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		const job = await startRealTerminalJob("red-u-noev")
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		await startRealTerminalJob("red-u-noev-evictor")
		const evicted = await manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		const { record, output } = await observe(job.jobId, "inv-c3-red-u-noev")

		// EXACT typed outcome, not a disjunction.
		expect(record.observation).toBe("observation_unavailable")
		expect(record.ok).toBe(false)
		expect(record.state).toBeUndefined()
		expect(record.exitCode).toBeUndefined()
		expect(String(record.error)).toContain("observation_unavailable")
		// Containment: obligation remains held; no fabricated settlement.
		expect(ownedOutstanding()).toContain(job.jobId)
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: "inv-c3-red-u-noev",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(settled).toBe(0)
	})

	// ---------------------------------------------------------------------
	// RED-R — RECLAIMABLE INVERSE ORDERING (measure J directly)
	// ---------------------------------------------------------------------
	it("RED-R: inverse ordering into an UNBACKED-full store still gives J an honest outcome", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		// 128 UNBACKED retained facts (no obligation held for any of them).
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			const retained = recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId: `cmd_c3_unbacked_${i}`,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			})
			expect(retained.kind).toBe("no_obligation")
		}
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		const job = await startRealTerminalJob("red-r")
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(job.jobId)

		await startRealTerminalJob("red-r-evictor")
		const evicted = await manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		const { record } = await observe(job.jobId, "inv-c3-red-r")
		expect(isPlainUnknownJob(record)).toBe(false)
		expect(record.observation === "observation_unavailable" || record.ok === true).toBe(true)
		if (record.observation === "observation_unavailable") {
			expect(record.ok).toBe(false)
			expect(record.state).toBeUndefined()
			expect(ownedOutstanding()).toContain(job.jobId)
		}
	})

	// ---------------------------------------------------------------------
	// RED-X — DELAYED VICTIM REGISTRATION (conservation adversary)
	// ---------------------------------------------------------------------
	it("RED-X: a pending-handoff fact V reclaimed under pressure is not silently moved into an unknown_job defect", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		// V is a REAL job whose early fact arrives BEFORE its obligation.
		const victim = await startRealTerminalJob("red-x-victim")
		const vLifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: victim.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: victim.state,
			exitCode: victim.exitCode,
		})
		expect(vLifecycle.kind).toBe("no_obligation")
		// V's fact was retained (primary has room), and V holds NO obligation yet.
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)

		// Pressure: fill the rest of the primary with obligation-backed facts.
		fillBackedReceipts(MAX_TERMINAL_RECEIPTS - 1)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		// An admitted obligation needs a slot; the unbacked pending fact V is the
		// oldest reclaimable victim and is reclaimed.
		const newcomer = "cmd_c3_pressure_newcomer"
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

		// Now V's pending handoff materializes: its obligation is registered.
		const vRecorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: victim.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(vRecorded.kind).toBe("recorded")
		expect(ownedOutstanding()).toContain(victim.jobId)

		// V's heavy snapshot is evicted by the bounded FIFO.
		await startRealTerminalJob("red-x-evictor")
		const evicted = await manager.status({ jobId: victim.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		const { record } = await observe(victim.jobId, "inv-c3-red-x")

		// DESIRED CONTRACT: V is not silently moved into a plain unknown_job
		// defect. It gets retained evidence or the explicit typed unavailable.
		expect(isPlainUnknownJob(record)).toBe(false)
		expect(record.observation === "observation_unavailable" || record.ok === true).toBe(true)
		if (record.observation === "observation_unavailable") {
			expect(record.ok).toBe(false)
			expect(record.state).toBeUndefined()
			// V remains an owned blocker (containment, not fabricated completion).
			expect(ownedOutstanding()).toContain(victim.jobId)
		}
	})

	// ---------------------------------------------------------------------
	// Control — below cap, fact-before-obligation retains and discharges.
	// ---------------------------------------------------------------------
	it("control (below cap): fact-before-obligation is retained and the obligation discharges", async () => {
		fillBackedReceipts(MAX_TERMINAL_RECEIPTS - 1)

		const job = await startRealTerminalJob("c3-control")
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toContain(job.jobId)

		const { record, output } = await observe(job.jobId, "inv-c3-control")
		expect(record.ok).toBe(true)
		expect(record.jobId).toBe(job.jobId)
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: "inv-c3-control",
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(settled).toBe(1)
		expect(ownedOutstanding()).not.toContain(job.jobId)
	})

	// ---------------------------------------------------------------------
	// K09/K10-lite — repeated missing-evidence observation is idempotent and
	// owner-isolated; no unbounded re-settlement and no cross-owner disclosure.
	// ---------------------------------------------------------------------
	it("K09/K10-lite: repeated observation_unavailable is idempotent, foreign owner gets safe rejection", async () => {
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillBackedReceipts(MAX_TERMINAL_RECEIPTS)
		const job = await startRealTerminalJob("k10")
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId: job.jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
		await startRealTerminalJob("k10-evictor")

		// FIRST observation.
		const first = await observe(job.jobId, "inv-c3-k10-1")
		expect(first.record.observation).toBe("observation_unavailable")
		// SECOND observation (same logical identity, new invocation) → identical
		// typed outcome (disposition not consumed; obligation not settled).
		const second = await observe(job.jobId, "inv-c3-k10-2")
		expect(second.record.observation).toBe("observation_unavailable")
		expect(ownedOutstanding()).toContain(job.jobId)
		const settled1 = coordinator.commitDeferredCanonicalObservations({
			toolCallId: "inv-c3-k10-1",
			toolName: "command_status",
			isError: false,
			output: first.output,
		})
		const settled2 = coordinator.commitDeferredCanonicalObservations({
			toolCallId: "inv-c3-k10-2",
			toolName: "command_status",
			isError: false,
			output: second.output,
		})
		expect(settled1).toBe(0)
		expect(settled2).toBe(0)
		expect(ownedOutstanding()).toContain(job.jobId)

		// FOREIGN owner control: must NOT receive the owner's
		// observation_unavailable disposition (no cross-owner existence oracle).
		const foreignTool = buildProductionTool({ sessionId: "someone-else", taskId: "someone-else" })
		const foreignOutput = (await foreignTool.execute({ jobId: job.jobId, waitMs: 0 }, {
			toolCallId: "inv-c3-k10-foreign",
		} as never)) as Array<Record<string, unknown>>
		expect(foreignOutput[0]?.observation).not.toBe("observation_unavailable")
		expect(ownedOutstanding()).toContain(job.jobId)
	})
})
