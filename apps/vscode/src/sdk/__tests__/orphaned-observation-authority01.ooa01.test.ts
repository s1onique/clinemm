/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04) — OOA-01
 *
 * Orphaned observation authority: an outstanding observation obligation
 * whose registry backing has been reclaimed, with NO explicit recovery
 * disposition.
 *
 * HISTORICAL INCIDENT EVIDENCE (not queried again — these ids are the
 * incident record, not live handles):
 *
 *   cmd_mxbx6uu9w2gy5cvh
 *   cmd_mxbyrrr2s55swlk0
 *
 * CAUSAL DISCRIMINATOR (established by source reading before this test):
 *
 * The `CommandJobManager` retains terminal jobs in a bounded FIFO map
 * (`terminal`, capped at `maxTerminalJobs`, default `MAX_TERMINAL_JOBS` =
 * 128). Past the cap, the oldest terminal entry is DELETED
 * (`command-job-manager.ts`: `this.terminal.delete(evictId)` in the
 * `while (this.terminalOrder.length > this.maxTerminalJobs)` loop).
 * A later `manager.status(evictedId)` returns `{ ok: false, code:
 * "unknown_job" }`.
 *
 * The production `command_status` tool then consults the owning
 * `BackgroundNotifyCoordinator`'s compact terminal-receipt store. That
 * store is the RECOVERY backing for an evicted heavy snapshot. If a
 * receipt exists AND the owner triple matches, the obligation is drained
 * truthfully (`observation: "evicted_receipt"`). If a receipt exists in
 * the secondary store, it is drained as `observation: "capacity_drop"`.
 *
 * The DEFECT this witness exposes is the THIRD branch: `not_present` /
 * `owner_mismatch`. In that case:
 *
 *   1. `command_status` returns `{ ok: false, error: "unknown_job: <id>" }`
 *      — a truthful statement about the REGISTRY, but NOT a statement
 *      about the outstanding OBSERVATION AUTHORITY.
 *   2. The outstanding obligation stays in the BCB's held set
 *      (`notificationMarkers` for notify=true, or
 *      `nonNotifyTerminalObservations` for fire-and-forget).
 *   3. The BCB barrier keeps reporting `heldObligationForC10 === true`,
 *      so the task's completion stays held.
 *
 * The obligation therefore references backing that no longer exists, and
 * the agent's ONLY available recovery action (re-issue `command_status`)
 * returns the SAME `unknown_job` forever. This is the "outstanding
 * observation referencing inaccessible backing without an explicit
 * recovery disposition" shape.
 *
 * WHAT IS DELIBERATELY NOT CLAIMED:
 *
 *   - `unknown_job` alone is NOT proof of successful observation.
 *   - `unknown_job` alone is NOT proof of process termination.
 *   - `unknown_job` alone is NOT proof of permanent eviction.
 *   - No fabricated success and no fabricated terminal receipt.
 *   - No claim that a job actually escaped in the historical incident.
 *
 * The witness asserts only the STRUCTURAL fact that is observable: an
 * outstanding obligation survives with no backing and no explicit
 * recovery disposition, and a repeated observation attempt does not
 * advance it.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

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

let supervisorPid = 460000

function fakeSupervisor(): SupervisableShellProcess {
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<number | null>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise as unknown as Promise<never>,
		pid: ++supervisorPid,
		pgid: ++supervisorPid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit(0)
			return { treeTerminated: true, pgidResolved: true, pgid: supervisorPid }
		},
		getCompletionDetails: () => undefined,
		stdoutSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		hasExited: () => false,
		readonly: { on: () => {}, off: () => {} },
		stdin: { write: () => true, end: () => true },
	}) as unknown as SupervisableShellProcess
}

interface MinimalLifecycleEvent {
	event: string
	jobId: string
	ownerSessionId?: string
	ownerTaskId?: string | null
	jobState: string
	exitCode: number | null
	signal: string | null
}

/**
 * Attach the PRODUCTION lifecycle-receipt recorder. This is the exact
 * free function `SdkController.handleCommandJobLifecycle` calls on the
 * `command_job_terminal_committed` branch
 * (`recordTerminalReceiptFromLifecycle`).
 */
function attachLifecycleReceiptRecorder(
	manager: CommandJobManager,
	notifyCoordinator: BackgroundNotifyCoordinator,
	ownerSessionId: string,
	ownerTaskId: string,
): void {
	;(manager as unknown as { onCommandJobLifecycle: (e: MinimalLifecycleEvent) => void }).onCommandJobLifecycle = (
		event: MinimalLifecycleEvent,
	) => {
		recordTerminalReceiptFromLifecycle(notifyCoordinator, {
			...event,
			ownerSessionId: event.ownerSessionId ?? ownerSessionId,
			ownerTaskId: event.ownerTaskId ?? ownerTaskId,
		})
	}
}

interface Harness {
	manager: CommandJobManager
	notifyCoordinator: BackgroundNotifyCoordinator
	sessionId: string
	taskId: string
}

/**
 * Build the real production pair: the REAL `CommandJobManager` (the
 * registry that reclaims terminal backing) and the REAL
 * `BackgroundNotifyCoordinator` (the owner of the outstanding
 * observation authority). No test-local copy of either accounting
 * implementation.
 */
function buildHarness(options: { maxTerminalJobs: number }): Harness {
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
	})
	const sessionId = "session-ooa01"
	const taskId = "task-ooa01"
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
	})
	attachLifecycleReceiptRecorder(manager, notifyCoordinator, sessionId, taskId)
	return { manager, notifyCoordinator, sessionId, taskId }
}

describe("HCE-04 / OOA-01 — orphaned observation authority", () => {
	it("RED-01: an evicted job with NO receipt leaves the obligation outstanding with no explicit recovery disposition", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({ maxTerminalJobs: 2 })

		// Job A: the one whose backing will be reclaimed. It is
		// notify=true, so the outstanding obligation lives in the
		// BCB's `notificationMarkers` map.
		const a = await manager.start({
			command: "sleep 600",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })

		// A must REACH TERMINAL before it can be evicted: the
		// manager's bounded FIFO only reclaims TERMINAL entries.
		// We deliberately never call `consumeTerminal`, so the
		// obligation stays live while its backing is reclaimed —
		// the live stuck-incident shape.
		const cancelA = await manager.cancel({ jobId: a.jobId })
		expect(cancelA.ok).toBe(true)

		// Jobs B and C push the manager's terminal FIFO past its cap
		// so A's terminal backing is reclaimed by the REAL eviction
		// loop.
		for (const _ of [0, 1]) {
			const filler = await manager.start({
				command: "sleep 600",
				cwd: "/tmp",
				waitBudgetMs: 25,
				executionDeadlineMs: 30_000,
			})
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await manager.cancel({ jobId: filler.jobId })
		}

		// A is now evicted from the manager's terminal map. The
		// manager's own status read is truthful: the job is unknown.
		const status = await manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(status.ok).toBe(false)
		if (!status.ok) {
			expect(status.code).toBe("unknown_job")
		}

		// The outstanding observation authority SURVIVES the loss of
		// its registry backing. This is the observable defect: the
		// obligation is still counted as held.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(a.jobId)
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBeGreaterThan(0)
	})

	it("RED-02: the receipt-backed eviction path drains truthfully — this REFUTES the premature-receipt-eviction hypothesis", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({ maxTerminalJobs: 2 })

		const a = await manager.start({
			command: "sleep 600",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })
		const cancelA = await manager.cancel({ jobId: a.jobId })
		expect(cancelA.ok).toBe(true)

		for (const _ of [0, 1]) {
			const filler = await manager.start({
				command: "sleep 600",
				cwd: "/tmp",
				waitBudgetMs: 25,
				executionDeadlineMs: 30_000,
			})
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await manager.cancel({ jobId: filler.jobId })
		}

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})

		const before = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
		expect(before).toBeGreaterThan(0)

		// The job was evicted from the manager's registry, BUT its
		// compact receipt survives and the observation drains
		// TRUTHFULLY: the terminal classification is preserved and the
		// response says so explicitly.
		const first = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = first[0] as Record<string, unknown>

		expect(payload.ok).toBe(true)
		expect(payload.state).toBe("cancelled")
		expect(payload.outputRetained).toBe(false)
		expect(payload.observation).toBe("evicted_receipt")

		// The obligation is drained — so the receipt-backed path does
		// NOT orphan. This REFUTES "premature receipt eviction" and
		// "observed-state resurrection" as the cause.
		const after = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
		expect(after).toBe(before - 1)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(a.jobId)

		// A second observation is idempotent — no fabricated second
		// terminal receipt, no duplicate settlement.
		const second = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 2 },
		)) as Array<Record<string, unknown>>
		expect(second[0]).toMatchObject({ ok: false })
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)).toBe(before - 1)
	})

	it("RED-03: no fabricated success — the receipt path reports outputRetained=false and never invents stdout/stderr", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({ maxTerminalJobs: 2 })

		const a = await manager.start({
			command: "sleep 600",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })
		const cancelA = await manager.cancel({ jobId: a.jobId })
		expect(cancelA.ok).toBe(true)

		for (const _ of [0, 1]) {
			const filler = await manager.start({
				command: "sleep 600",
				cwd: "/tmp",
				waitBudgetMs: 25,
				executionDeadlineMs: 30_000,
			})
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await manager.cancel({ jobId: filler.jobId })
		}

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const result = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = result[0] as Record<string, unknown>

		// The heavy output was evicted. The response must say so and
		// must NOT fabricate the evicted stdout/stderr.
		expect(payload.outputRetained).toBe(false)
		expect(payload.stdout).toBe("")
		expect(payload.stderr).toBe("")
		// The load-bearing distinction is present.
		expect(payload.observation).toBe("evicted_receipt")
		// No fabricated success marker.
		expect(payload.outputTruncated).toBe(false)
	})

	/**
	 * THE DISCRIMINATOR.
	 *
	 * The `command_job_terminal_committed` lifecycle event — the ONLY
	 * producer of the compact terminal receipt that backs an evicted
	 * observation — is emitted ONLY when the terminal postcondition
	 * probe returned `"gone"` (`command-job-manager.ts`: the
	 * `if (invariantProven)` gate in `finalize()`).
	 *
	 * A job that finalizes with any OTHER postcondition
	 * (`"alive"` | `"eperm"` | `"unknown"`, or no PGID at all) is
	 * classified `containment_failed`, and NO receipt is ever
	 * recorded. Such a job is TERMINAL in the manager and therefore
	 * eligible for the bounded FIFO eviction — so it can lose its
	 * registry backing while its observation obligation remains
	 * outstanding, with NO receipt to recover it.
	 *
	 * This is the discriminator between the two candidate causes:
	 *
	 *   - "premature receipt eviction" — REFUTED: the receipt store is
	 *     append-only and the receipt-backed path drains truthfully
	 *     with `observation: "evicted_receipt"` (RED-02's observed
	 *     payload).
	 *   - "no receipt was ever produced for this obligation" —
	 *     CONFIRMED by this witness: the containment-failed path
	 *     produces no `command_job_terminal_committed` event, so no
	 *     receipt exists to back the obligation.
	 */
	it("RED-04: a containment_failed job produces NO terminal receipt, so its obligation is orphaned with no backing", async () => {
		// The terminal postcondition probe reports the process group
		// is STILL ALIVE. That is the `alive` verdict: the bounded
		// invariant `CLEAN_TERMINAL ⇒ PRIMARY OWNED PGID GONE` is
		// refuted, so the job is classified `containment_failed` and
		// `command_job_terminal_committed` is NOT emitted.
		const manager = new CommandJobManager({
			maxTerminalJobs: 2,
			maxWaitBudgetMs: 50,
			spawnFactory: () => fakeSupervisor(),
			terminalPostconditionProbe: () => ({ postcondition: "alive" }),
		})
		const sessionId = "session-ooa01"
		const taskId = "task-ooa01"
		const notifyCoordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId, taskId }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
			now: () => Date.now(),
		})
		attachLifecycleReceiptRecorder(manager, notifyCoordinator, sessionId, taskId)

		const a = await manager.start({
			command: "sleep 600",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		})
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })

		// Terminalize A. It becomes `containment_failed` (not `gone`),
		// so NO receipt is recorded.
		const cancelA = await manager.cancel({ jobId: a.jobId })
		expect(cancelA.ok).toBe(true)
		if (cancelA.ok) {
			expect(cancelA.state).toBe("containment_failed")
		}

		// PROVEN: no receipt exists for A.
		const receiptIds = [
			...(notifyCoordinator as unknown as { terminalReceipts: Map<string, unknown> }).terminalReceipts.keys(),
		]
		expect(receiptIds).not.toContain(a.jobId)

		// Push the manager's terminal FIFO past its cap so A's
		// registry backing is reclaimed.
		for (const _ of [0, 1]) {
			const filler = await manager.start({
				command: "sleep 600",
				cwd: "/tmp",
				waitBudgetMs: 25,
				executionDeadlineMs: 30_000,
			})
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await manager.cancel({ jobId: filler.jobId })
		}

		// A is evicted from the registry.
		const status = await manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(status.ok).toBe(false)
		if (!status.ok) {
			expect(status.code).toBe("unknown_job")
		}

		// The observation attempt yields the EXPLICIT RECOVERY
		// DISPOSITION — not a bare `unknown_job`. The agent is told
		// the outcome is `observation_unavailable`, a truthful ground on
		// which to stop retrying.
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const result = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = result[0] as Record<string, unknown>
		expect(payload.ok).toBe(false)
		expect(payload.observation).toBe("observation_unavailable")
		expect(payload.error).toContain("observation_unavailable")

		// NO FABRICATED SUCCESS: the terminal classification is NOT
		// reconstructed. The BCB never received the terminal fact, so it
		// does not know it.
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()
		expect(payload.stdout).toBe("")
		expect(payload.stderr).toBe("")

		// ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04) —
		// CORRECTION-01: the outstanding AUTHORITY IS CONSERVED.
		//
		// The predecessor released the obligation here on the strength
		// of four OBSERVATIONS that do NOT establish the job-specific
		// historical cause of missing backing: registry absence
		// (`unknown_job`), receipt absence, owner match, and CURRENT
		// store occupancy. That release permitted successful runtime
		// completion while the job's containment was UNPROVEN — this
		// job terminalized as `containment_failed`, which for a
		// `substrate_alive` postcondition means the owned process group
		// may STILL BE ALIVE.
		//
		// The BCB now consults the JOB-SPECIFIC terminal disposition
		// retained at the manager's terminalization seam. The
		// obligation therefore STAYS OUTSTANDING: the agent is told
		// the outcome is `observation_unavailable` (a truthful ground
		// for explicit failed/blocked quiescence) and the completion
		// barrier keeps holding against an unproven containment.
		//
		// See `orphaned-observation-authority02.ooa02.test.ts` for the
		// adversarial witnesses (W1-A..W1-D) that exercise the
		// corrected contract through the production lifecycle.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(a.jobId)
		expect(
			notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId).filter((id) => id === a.jobId),
		).toEqual([a.jobId])
	})
})
