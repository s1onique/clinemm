/**
 * ACT-CLINEMM-VCC-02-C1 — W1: PRODUCTION REACHABILITY DISCRIMINATOR.
 *
 * THE QUESTION THIS ANSWERS. VCC-02 repaired a coordinator-level fact-discard
 * and retained the terminal fact for a LATER obligation. It never established
 * that the normal PRODUCTION registration path can produce the ordering
 * "terminal fact BEFORE registration". This file drives the REAL production
 * caller (`createVscodeRunCommandsTool`), the REAL `CommandJobManager`
 * (real subprocess) and the REAL lifecycle producer
 * (`recordTerminalReceiptFromLifecycle`, the exact body of
 * `SdkController.handleCommandJobLifecycle`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM with an injected stimulus (a real
 * shell command, a real cancel). It is NOT live/installed evidence.
 *
 * Arms:
 *   R1  normal running handoff: registration, then the authoritative terminal
 *       fact, then delivery and exactly one settlement.
 *   R2  can the same caller produce the terminal fact BEFORE registration?
 *       The registration gate requires `start.state === "running"`, so a job
 *       that terminalizes inside `manager.start` registers NO observation at
 *       all — the ordering is excluded by the gate, not merely unlikely.
 *   R3  cancellation: the authoritative reconcile/terminal path settles the
 *       already-registered debt exactly once.
 *   R4  terminal fact genuinely absent, and unresolved containment: no
 *       synthetic success, only a truthful non-success disposition.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
		}),
	},
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const SESSION_ID = "sess-vcc02c1"
const TASK_ID = "task-vcc02c1"

interface MinimalLifecycleEvent {
	event: string
	jobId: string
	ownerSessionId?: string
	ownerTaskId?: string | null
	jobState: string
	exitCode: number | null
	signal: string | null
}

interface Harness {
	coordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	tool: ReturnType<typeof createVscodeRunCommandsTool>
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
})

function newHarness(options?: { backgroundWaitBudgetMs?: number }): Harness {
	const owner = { sessionId: SESSION_ID, taskId: TASK_ID }
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const manager = new CommandJobManager()
	// The EXACT production lifecycle producer that
	// `SdkController.handleCommandJobLifecycle` uses.
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(coordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? SESSION_ID,
			ownerTaskId: event.ownerTaskId ?? TASK_ID,
		})
	}
	const tool = createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("not used in background mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: options?.backgroundWaitBudgetMs ?? 5,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => owner,
	})
	return { coordinator, manager, tool }
}

async function launch(h: Harness, command: string) {
	const results = (await h.tool.execute(
		{ commands: [command] },
		{
			agentId: "agent-vcc02c1",
			conversationId: "conv-vcc02c1",
			iteration: 1,
			metadata: {},
		},
	)) as Array<{ result: string }>
	try {
		return JSON.parse(results[0].result) as { status: string; jobId?: string; output?: string }
	} catch {
		// A synchronously-completed command returns its raw output, not the
		// background-job JSON envelope.
		return { status: "raw", output: results[0].result }
	}
}

describe("ACT-CLINEMM-VCC-02-C1 — W1 production reachability", () => {
	let h: Harness

	beforeEach(() => {
		h = newHarness()
	})

	afterEach(async () => {
		try {
			h.coordinator.dispose()
		} catch {
			// best effort
		}
		try {
			await h.manager.dispose()
		} catch {
			// best effort
		}
	})

	function blockers(): string[] {
		return h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	// -------------------------------------------------------------------
	// R1 — the normal production ordering
	// -------------------------------------------------------------------
	it("R1: the production caller registers the obligation BEFORE the terminal fact, then settles exactly once", async () => {
		const launched = await launch(h, "/bin/sh -c 'sleep 30'")
		expect(launched.status).toBe("running")

		// REGISTRATION has happened at the running handoff ...
		expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(1)
		// ... and NO authoritative terminal fact exists yet.
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
		const held = blockers()
		expect(held).toHaveLength(1)
		const jobId = held[0]

		// The authoritative terminal fact arrives AFTER registration.
		await h.manager.cancel({ jobId })
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
		// Delivery eligibility is not settlement.
		expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toEqual([jobId])
		expect(blockers()).toEqual([jobId])

		// Exactly one logical settlement.
		h.coordinator.settleDeliveredNonNotifyObservations({
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			jobIds: [jobId],
		})
		expect(blockers()).toEqual([])
		expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
	})

	// -------------------------------------------------------------------
	// R2 — the ordering VCC-02 retained a fact for
	// -------------------------------------------------------------------
	it("R2: the same caller cannot produce the terminal fact before registration — the running gate excludes it", async () => {
		// A job that terminalizes INSIDE `manager.start`: the registration gate
		// requires `start.state === "running"`, so it cannot fire afterwards.
		const fast = newHarness({ backgroundWaitBudgetMs: 20_000 })
		try {
			const launched = await launch(fast, "/bin/sh -c 'printf done'")
			expect(launched.status).not.toBe("running")

			// The job genuinely terminalized, yet NO observation was registered:
			// the ordering "fact before registration" is EXCLUDED by the gate, so
			// this caller never produces the stranded debt VCC-02 retained for.
			expect(fast.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(0)
			// No phantom debt reaches the completion barrier either.
			expect(fast.coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
		} finally {
			try {
				fast.coordinator.dispose()
			} catch {
				// best effort
			}
			await fast.manager.dispose()
		}
	})

	// -------------------------------------------------------------------
	// R3 — unresolved containment: no receipt, no synthetic success
	// -------------------------------------------------------------------
	it("R3: an unresolved containment failure mints no receipt and holds the debt until an authoritative disposition", async () => {
		const launched = await launch(h, "/bin/sh -c 'sleep 30'")
		expect(launched.status).toBe("running")
		const jobId = blockers()[0]

		// The REAL production producer for the containment verdict.
		recordTerminalReceiptFromLifecycle(h.coordinator, {
			event: "command_job_containment_failed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "containment_failed",
			containmentFailed: "substrate_unknown",
			pgid: 4242,
		})

		// No positive receipt, so the delivery fallback stays structurally empty.
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
		expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
		// The debt is NOT silently cleared.
		expect(blockers()).toEqual([jobId])

		// The truthful non-success disposition remains available and releases
		// exactly this identity.
		const disposition = h.coordinator.settleTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			isJobActive: () => false,
		})
		expect(disposition.kind).toBe("terminal_with_unavailable_result")
		expect(blockers()).toEqual([])
	})

	// -------------------------------------------------------------------
	// R4 — no terminal fact and no verdict: fail closed
	// -------------------------------------------------------------------
	it("R4: a debt with no terminal fact and no verdict fails closed with no synthetic success", async () => {
		const launched = await launch(h, "/bin/sh -c 'sleep 30'")
		expect(launched.status).toBe("running")
		const jobId = blockers()[0]

		// The registry reclaimed the job, NO verdict explains why, and no
		// authoritative terminal fact was ever produced.
		const disposition = h.coordinator.settleTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			isJobActive: () => false,
		})
		expect(disposition.kind).toBe("unknown_execution_state")
		// Nothing settled: the debt survives, and no receipt was fabricated.
		expect(blockers()).toEqual([jobId])
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)

		await h.manager.cancel({ jobId })
	})
})
