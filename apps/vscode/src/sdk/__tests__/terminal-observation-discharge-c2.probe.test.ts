/**
 * ACT-CLINEMM-EAC-TOCA-C2-TERMINAL-OBSERVATION-DISCHARGE-REPRODUCTION-01
 * — W1b / A01 single-job terminal-observation-to-discharge witness.
 *
 * PURPOSE: a REAL terminal obligation is registered for a REAL terminal job
 * through the production seams, observed through the REAL `command_status`
 * tool, and discharged through the production deferred-commit handoff. The
 * matched negative control is a foreign observer that must not discharge.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. The witness uses the real
 * `CommandJobManager` (real subprocess), the real `BackgroundNotifyCoordinator`,
 * the real production receipt producer
 * `recordTerminalReceiptFromLifecycle` (the exact callee of
 * `SdkController.handleCommandJobLifecycle`), the real production
 * `createCommandStatusTool` factory, and the production commit handoff
 * `commitDeferredCanonicalObservations`.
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
const FOREIGN_SESSION = "someone-else"
const FOREIGN_TASK = "someone-else"

describe("ACT-CLINEMM-EAC-TOCA-C2 — terminal observation discharge (A01)", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "c2-a01-"))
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

	/**
	 * One REAL owned terminal job: start the real subprocess, await its real
	 * terminal state, then register the EXACT production non-notify obligation
	 * (`recordNonNotifyTerminalObservation`, the `vscode-run-commands-tool`
	 * running-handoff seam) and publish its terminal receipt through the REAL
	 * production producer `recordTerminalReceiptFromLifecycle`.
	 */
	async function ownedTerminalJob(
		tag: string,
		expectedReceiptKind: "recorded" | "at_capacity" = "recorded",
	): Promise<{ jobId: string; state: string; receiptKind: string }> {
		const started = await manager.start({
			command: `printf 'c2-${tag}\\n'`,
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
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		const receipt = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: started.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: state,
			exitCode: status.snapshot.exitCode,
		})
		expect(receipt.kind).toBe(expectedReceiptKind)
		return { jobId: started.jobId, state, receiptKind: receipt.kind }
	}

	function buildProductionTool(owner = { sessionId: SESSION_ID, taskId: TASK_ID }) {
		return createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => owner,
			// The PRODUCTION wiring (vscode-runtime-builder.ts): settlement is
			// deferred to the committed tool-result handoff.
			deferCanonicalObservationSettlement: true,
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	it("A01: an owned terminal job's observation discharges its exact obligation; a foreign observer does not", async () => {
		const job = await ownedTerminalJob("a01")
		// The authoritative outstanding identity BEFORE any observation.
		expect(ownedOutstanding()).toEqual([job.jobId])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// -- NEGATIVE CONTROL: a FOREIGN observer cannot discharge it. --------
		const foreignTool = buildProductionTool({ sessionId: FOREIGN_SESSION, taskId: FOREIGN_TASK })
		const foreignOutput = (await foreignTool.execute({ jobId: job.jobId, waitMs: 0 }, {
			toolCallId: "inv-c2-a01-foreign",
		} as never)) as unknown
		coordinator.commitDeferredCanonicalObservations({
			toolCallId: "inv-c2-a01-foreign",
			toolName: "command_status",
			isError: false,
			output: foreignOutput,
		})
		expect(ownedOutstanding()).toEqual([job.jobId])

		// -- POSITIVE CONTROL: the REAL owner's observation discharges. ------
		const tool = buildProductionTool()
		const invocationId = "inv-c2-a01-owner"
		const output = (await tool.execute({ jobId: job.jobId, waitMs: 0 }, { toolCallId: invocationId } as never)) as unknown

		// A successful tool invocation is a real terminal result...
		const record = (output as Array<Record<string, unknown>>)[0]
		expect(record?.ok).toBe(true)
		expect(record?.jobId).toBe(job.jobId)
		expect(record?.state).toBe(job.state)

		// ...observed (deferred), not yet settled.
		expect(ownedOutstanding()).toEqual([job.jobId])
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// The runtime commits the tool result into the conversation.
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(settled).toBe(1)

		// Exact final set {}.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
	})

	/**
	 * A04 — RECEIPT RETENTION PRESSURE.
	 *
	 * The incident's capacity snapshot has `primaryReceipts = 128`, which is
	 * exactly `MAX_TERMINAL_RECEIPTS`. This arm fills the primary receipt
	 * store to `n` through the LEGITIMATE production lifecycle (one non-notify
	 * observation + its lifecycle terminal receipt per setup identity; no
	 * private map is padded), then measures ONE fresh owned terminal job.
	 */
	function fillReceiptsWithLifecycle(count: number): string[] {
		const ids: string[] = []
		for (let i = 0; i < count; i += 1) {
			const jobId = `cmd_c2_setup_${i}`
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

	async function measureDischarge(job: { jobId: string; state: string }): Promise<{
		settled: number
		outstandingAfter: string[]
	}> {
		const tool = buildProductionTool()
		const invocationId = `inv-c2-${job.jobId}`
		const output = (await tool.execute({ jobId: job.jobId, waitMs: 0 }, { toolCallId: invocationId } as never)) as unknown
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output,
		})
		return { settled, outstandingAfter: ownedOutstanding() }
	}

	it("A04-L-1 (control): with the primary receipt store BELOW cap the measured receipt is primary and discharges", async () => {
		fillReceiptsWithLifecycle(MAX_TERMINAL_RECEIPTS - 1)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS - 1)

		const job = await ownedTerminalJob("a04-below")
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(0)

		const before = ownedOutstanding()
		expect(before).toContain(job.jobId)
		const { settled, outstandingAfter } = await measureDischarge(job)
		expect(settled).toBe(1)
		expect(outstandingAfter).not.toContain(job.jobId)
	})

	it("A04-L (at cap): the measured receipt goes to the SECONDARY store and the obligation still discharges", async () => {
		fillReceiptsWithLifecycle(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		const job = await ownedTerminalJob("a04-at-cap", "at_capacity")
		// The primary store is full, so the receipt lands in the secondary store.
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(1)

		expect(ownedOutstanding()).toContain(job.jobId)
		const { settled, outstandingAfter } = await measureDischarge(job)
		expect(settled).toBe(1)
		expect(outstandingAfter).not.toContain(job.jobId)
	})

	/** Start ONE real owned terminal job WITHOUT registering any obligation. */
	async function startRealTerminalJob(tag: string): Promise<{
		jobId: string
		state: string
		exitCode: number | undefined
	}> {
		const started = await manager.start({
			command: `printf 'c2-${tag}\\n'`,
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
	 * A04-drop / A05 — INVERSE ORDERING: the terminal lifecycle fact is
	 * processed BEFORE the non-notify obligation is registered (the production
	 * ordering VCC-02 repaired). `recordTerminalReceipt` therefore answers
	 * `no_obligation` and falls to `retainTerminalFactForLaterObligation`,
	 * which REFUSES when the primary receipt store is at cap.
	 */
	it("A04-drop (at cap, fact-before-obligation): the fact is refused and the obligation is retained — measure discharge", async () => {
		fillReceiptsWithLifecycle(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		const job = await startRealTerminalJob("a04-drop")
		// Production ordering: the terminal event lands while NO obligation is held.
		const lifecycle = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: job.jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: job.state,
			exitCode: job.exitCode,
		})
		expect(lifecycle.kind).toBe("no_obligation")

		// Now the obligation is registered (the running-handoff seam).
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")

		// The fact was NOT retained: primary at cap, secondary untouched.
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(0)
		expect(ownedOutstanding()).toContain(job.jobId)

		// Delivery (HOJO fallback) is receipt-gated, so nothing is deliverable.
		const deliverable = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)
		expect(deliverable).not.toContain(job.jobId)

		// The host-owned settlement refuses (no receipt, no containment disposition).
		const hostSettlement = coordinator.settleTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			isJobActive: () => false,
		})
		expect(hostSettlement.kind).not.toBe("settled")

		// CAN THE CANONICAL OBSERVATION PATH STILL DISCHARGE IT?
		const { settled, outstandingAfter } = await measureDischarge(job)
		expect({ settled, stillOutstanding: outstandingAfter.includes(job.jobId) }).toEqual({
			settled: 1,
			stillOutstanding: false,
		})
	})

	it("A04-drop-control (below cap, fact-before-obligation): the fact is RETAINED and stays deliverable", async () => {
		fillReceiptsWithLifecycle(MAX_TERMINAL_RECEIPTS - 1)

		const job = await startRealTerminalJob("a04-drop-control")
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

		// Retained in the primary store, therefore deliverable.
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		const deliverable = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)
		expect(deliverable).toContain(job.jobId)

		const { settled, outstandingAfter } = await measureDischarge(job)
		expect(settled).toBe(1)
		expect(outstandingAfter).not.toContain(job.jobId)
	})

	/**
	 * A09 — INCIDENT SHAPE: terminal fact REFUSED at the primary receipt cap
	 * (fact-before-obligation ordering) AND the manager's bounded terminal
	 * registry has since evicted the heavy snapshot. This is the exact shape
	 * the incident capacity snapshot reports (primaryReceipts = 128 at cap,
	 * secondaryReceipts = 0, non-notify obligations still outstanding).
	 */
	it("A09: dropped receipt + evicted registry snapshot leaves the eligible obligation outstanding", async () => {
		// Deterministic eviction: a one-slot terminal registry.
		await manager.dispose()
		manager = new CommandJobManager({ maxTerminalJobs: 1 })

		fillReceiptsWithLifecycle(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)

		const job = await startRealTerminalJob("a09")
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

		// A later terminal job evicts the measured job's registry snapshot.
		await startRealTerminalJob("a09-evictor")
		const evicted = await manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		// (1) no receipt → nothing deliverable through the host transport.
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).not.toContain(job.jobId)
		// (2) host-owned settlement refuses.
		const hostSettlement = coordinator.settleTerminalObservation({
			jobId: job.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			isJobActive: () => false,
		})
		expect(hostSettlement.kind).not.toBe("settled")

		// (3) the canonical `command_status` observation path.
		const tool = buildProductionTool()
		const invocationId = "inv-c2-a09"
		const output = (await tool.execute({ jobId: job.jobId, waitMs: 0 }, { toolCallId: invocationId } as never)) as Array<
			Record<string, unknown>
		>
		// EVOLVED AT ACT-CLINEMM-EAC-TOCA-C3 (Branch A′ bounded repair): the
		// fact-before-obligation capacity refusal now records a job-specific
		// truthful disposition, so the outstanding OWNED obligation yields the
		// EXISTING typed `observation_unavailable` containment outcome instead
		// of masquerading as a plain `unknown_job`. Still NO fabricated terminal
		// result (no state, no exit code) and NO fabricated settlement.
		expect(output[0]?.ok).toBe(false)
		expect(output[0]?.observation).toBe("observation_unavailable")
		expect(output[0]?.state).toBeUndefined()
		expect(output[0]?.exitCode).toBeUndefined()
		expect(String(output[0]?.error)).toContain("observation_unavailable")

		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(settled).toBe(0)
		// The obligation is STILL outstanding — containment, not success.
		expect(ownedOutstanding()).toContain(job.jobId)
	})

	/**
	 * A04-drop-unbacked — IS THE REFUSED SLOT ACTUALLY RECLAIMABLE?
	 *
	 * The incident snapshot holds primaryReceipts = 128 with only 5
	 * obligations, i.e. the store is full of facts that back NO obligation.
	 * This arm fills the primary store with 128 UNBACKED retained facts
	 * (`no_obligation` lifecycle events: each is retained by
	 * `retainTerminalFactForLaterObligation` and owns no obligation), then
	 * measures whether the fact-before-obligation retention path takes the
	 * reclaimable slot that the obligation-backed path (`recordTerminalReceipt`
	 * → `reclaimRetainedUnbackedFact`) DOES take.
	 */
	it("A04-drop-unbacked: the fact-before-obligation path refuses although 128 reclaimable slots exist", async () => {
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			const retained = recordTerminalReceiptFromLifecycle(coordinator, {
				event: "command_job_terminal_committed",
				jobId: `cmd_c2_unbacked_${i}`,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			})
			expect(retained.kind).toBe("no_obligation")
		}
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		// A fresh terminal fact arrives with NO obligation held (the production
		// running-handoff ordering). Refused, although every slot is unbacked.
		const refused = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: "cmd_c2_measured_unbacked",
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		expect(refused.kind).toBe("no_obligation")

		// CONTROL: the OBLIGATION-BACKED path is handed the SAME store and
		// reclaims one unbacked slot instead of refusing.
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: "cmd_c2_backed_control",
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		const backed = recordTerminalReceiptFromLifecycle(coordinator, {
			event: "command_job_terminal_committed",
			jobId: "cmd_c2_backed_control",
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		expect(backed.kind).toBe("recorded")
	})
})
