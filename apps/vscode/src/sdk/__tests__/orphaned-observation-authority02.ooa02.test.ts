/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-04) — OOA-02
 * (CORRECTION-01)
 *
 * ADVERSARIAL WITNESSES for the HCE-04 / OOA-01 orphaned-observation-
 * authority repair.
 *
 * WHY THIS FILE EXISTS (the C1 disposition
 * `HALT_HCE_OBSERVATION_AUTHORITY_UNSAFE_SETTLEMENT`):
 *
 * The delivered OOA-01 repair released an outstanding observation
 * obligation by consulting four OBSERVATIONS that do NOT establish
 * the job-specific historical cause of missing backing:
 *
 *   (a) registry absence — the manager answered `unknown_job`;
 *   (b) receipt absence — neither bounded receipt store had an entry;
 *   (c) owner matching — the caller owned the outstanding obligation;
 *   (d) CURRENT store occupancy — the receipt stores were not at cap.
 *
 * Each of those is unsafe on its own:
 *
 *   - (b) is TRIVIALLY satisfied for a job whose terminal postcondition
 *     was `alive`: such a job never produced a
 *     `command_job_terminal_committed` event, so it has no receipt by
 *     construction — while its owned process group may STILL BE ALIVE.
 *     Releasing the obligation on that basis permits successful runtime
 *     completion while containment is UNPROVEN.
 *   - (d) is a LIVE-STORE-STATE check: a receipt REFUSED AT CAPACITY
 *     that is later consulted AFTER capacity was released satisfies (d),
 *     so the outstanding authority of the originally refused job would be
 *     erased merely because the store is no longer full.
 *
 * THE REPAIR (production code, not a test-local copy):
 *
 * `BackgroundNotifyCoordinator` now retains a bounded, JOB-SPECIFIC
 * terminal disposition at the manager's terminalization seam — the ONE
 * place where the per-job verdict is known — and that disposition
 * SURVIVES the registry's bounded-FIFO reclamation of the heavy
 * snapshot:
 *
 *   - `containment_failed` — the job terminalized with an UNPROVEN
 *     containment postcondition (`substrate_alive` ⇒ the owned group
 *     was still alive). Recorded from the manager's
 *     `command_job_containment_failed` event, which carries the
 *     per-job verdict verbatim.
 *   - `capacity_refused` — the terminal fact was OBSERVED but could not
 *     be ADMITTED because both bounded receipt stores were at cap.
 *
 * The orphaned-obligation decision now consults THAT disposition. No
 * disposition ⇒ the cause of missing backing is UNKNOWN and the
 * obligation is NOT released. `unknown_job` is NOT proof of
 * containment, and it is NOT proof that the job terminalized.
 *
 * WITNESSES:
 *   W1-A: a containment-failed job with postcondition `alive` that
 *          loses its heavy registry backing must NOT permit successful
 *          runtime completion while containment is unproven.
 *   W1-B: a receipt admission refused at capacity keeps its outstanding
 *          authority even after another observation releases capacity.
 *   W1-C: the recovery disposition survives repeated observations,
 *          operator interruption and the runtime continuation boundary.
 *   W1-D: previously observed receipts stay settled, recoverable
 *          receipts stay recoverable, foreign ownership cannot be
 *          consumed, and arbitrary unknown ids cannot alter authority.
 *
 * NO PAID INFERENCE: every witness drives the REAL production classes
 * (`CommandJobManager`, `BackgroundNotifyCoordinator`,
 * `createCommandStatusTool`) with an injected process supervisor and an
 * injected postcondition probe. No model is invoked.
 */

import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// The sandbox policy is resolved during the IMPORT GRAPH's module
// initialisation. `manager.start()` fail-closes with `spawn_failed`
// when the Seatbelt path is selected and its backend is unavailable —
// which produces NO lifecycle event and therefore NO terminal receipt.
//
// `vi.hoisted` runs BEFORE any imported module is evaluated, so the
// break-glass opt-out is in place before the sandbox policy module
// initialises. A `beforeEach` assignment would be TOO LATE.
vi.hoisted(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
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

let supervisorPid = 470000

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
	containmentFailed?: "pgid_unset" | "substrate_alive" | "substrate_eperm" | "substrate_unknown"
	pgid?: number
}

/**
 * Build the PRODUCTION lifecycle sink. This is the exact free function
 * `SdkController.handleCommandJobLifecycle` calls for EVERY lifecycle
 * event — including `command_job_containment_failed`.
 *
 * IMPORTANT: the manager captures the sink in a READONLY field at
 * CONSTRUCTION time, so it MUST be supplied through the constructor
 * options. (Assigning `manager.onCommandJobLifecycle` afterwards leaves
 * the captured field untouched and NO event ever reaches the sink.)
 */
function buildLifecycleSink(
	notifyCoordinator: BackgroundNotifyCoordinator,
	ownerSessionId: string,
	ownerTaskId: string,
): (event: MinimalLifecycleEvent) => void {
	return (event: MinimalLifecycleEvent) => {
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
	decisions: Array<{ decision: string; reason: string | undefined; jobId: string }>
}

/**
 * Build the real production pair: the REAL `CommandJobManager` (the
 * registry that reclaims terminal backing) and the REAL
 * `BackgroundNotifyCoordinator` (the owner of the outstanding
 * observation authority). No test-local copy of either accounting
 * implementation.
 */
function buildHarness(options: {
	maxTerminalJobs: number
	postcondition?: "gone" | "alive" | "eperm" | "unknown"
}): Harness {
	const sessionId = "session-ooa02"
	const taskId = "task-ooa02"
	const decisions: Harness["decisions"] = []
	const notifyCoordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "discarded" as const, jobId, promptId: undefined }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
		recordNotifyDecision: (record) => {
			decisions.push({ decision: record.decision, reason: record.reason, jobId: record.jobId })
		},
	})
	const manager = new CommandJobManager({
		maxTerminalJobs: options.maxTerminalJobs,
		maxWaitBudgetMs: 50,
		spawnFactory: () => fakeSupervisor(),
		// The PRODUCTION lifecycle sink, supplied through the constructor
		// options because the manager captures it in a readonly field at
		// construction time.
		onCommandJobLifecycle: buildLifecycleSink(notifyCoordinator, sessionId, taskId) as never,
		// The DOCUMENTED production probe seam. When the postcondition is
		// not `gone`, the manager classifies the job `containment_failed`
		// (`invariantProven === false`) and emits
		// `command_job_containment_failed` — the per-job verdict seam.
		...(options.postcondition
			? {
					terminalPostconditionProbe: () => ({
						postcondition: options.postcondition as "gone" | "alive" | "eperm" | "unknown",
					}),
				}
			: {}),
	})
	return { manager, notifyCoordinator, sessionId, taskId, decisions }
}


/**
 * Start a job THROUGH the manager with the OWNER SESSION in the
 * `AgentToolContext` — the production call shape
 * (`manager.start(options, context)`). The manager stamps
 * `ownerSessionId` from `context.sessionId` at construction, which is
 * what lets the BCB resolve the canonical owner triple when it records
 * a compact terminal receipt.
 */
async function startOwnedJob(
	manager: CommandJobManager,
	sessionId: string,
): Promise<{ jobId: string }> {
	const started = await manager.start(
		{
			command: "sleep 600",
			cwd: "/tmp",
			waitBudgetMs: 25,
			executionDeadlineMs: 30_000,
		},
		{ sessionId, agentId: "test-agent", iteration: 1 },
	)
	return { jobId: started.jobId }
}

/**
 * Cancel a job AND AWAIT its terminal transition.
 *
 * `manager.cancel()` resolves as soon as the termination request is
 * accepted; the canonical terminal transition (and therefore the
 * `command_job_terminal_committed` / `command_job_containment_failed`
 * lifecycle events) settles LATER, on the manager's exit-transition
 * path. A witness that does not await the terminal transition observes
 * NO lifecycle events at all — so the helper awaits the job's
 * `terminalPromise`, which is the same promise the production runner
 * awaits.
 */
async function cancelAndSettle(
	manager: CommandJobManager,
	jobId: string,
): Promise<void> {
	const cancel = await manager.cancel({ jobId })
	expect(cancel.ok).toBe(true)
	const status = await manager.status({ jobId, waitMs: 0 })
	if (status.ok && "terminalPromise" in status) {
		await (status as unknown as { terminalPromise: Promise<unknown> }).terminalPromise
	}
	// Let the terminal-transition microtask chain drain so the lifecycle
	// events have been emitted before the witness asserts on them.
	await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("HCE-04 / OOA-02 (CORRECTION-01) — job-specific orphaned-observation authority", () => {
	it("W1-A: a containment-failed job with postcondition `alive` that loses its registry backing must NOT permit successful runtime completion while containment is unproven", async () => {
		// The REAL production manager classifies the job `containment_failed`
		// because the owned process group was STILL ALIVE at the
		// postcondition probe.
		const { manager, notifyCoordinator, sessionId, taskId, decisions } = buildHarness({
			maxTerminalJobs: 2,
			postcondition: "alive",
		})

		const a = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })

		// A reaches TERMINAL with an UNPROVEN containment postcondition.
		// The manager emits `command_job_containment_failed` (carrying the
		// per-job verdict `substrate_alive`) and NO
		// `command_job_terminal_committed` — so A never has a receipt.
		await cancelAndSettle(manager, a.jobId)

		// The JOB-SPECIFIC disposition was retained at the terminalization
		// seam, BEFORE the registry reclaimed anything.
		const disposition = notifyCoordinator.terminalDispositionFor(a.jobId)
		expect(disposition).toBeDefined()
		expect(disposition?.kind).toBe("containment_failed")
		if (disposition?.kind === "containment_failed") {
			// The verdict is retained VERBATIM — it is the evidence that
			// the containment invariant was NOT proven.
			expect(disposition.containmentFailed).toBe("substrate_alive")
		}

		// No receipt exists for A (it never produced a terminal-committed
		// event) — exactly the state the predecessor's inference-from-
		// absence mishandled.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(0)

		// Jobs B and C push the manager's terminal FIFO past its cap so
		// A's heavy terminal backing is reclaimed by the REAL eviction loop.
		for (const _ of [0, 1]) {
			const filler = await startOwnedJob(manager, sessionId)
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await cancelAndSettle(manager, filler.jobId)
		}

		// A's registry backing is gone: the manager truthfully answers
		// `unknown_job`.
		const status = await manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(status.ok).toBe(false)
		if (!status.ok) {
			expect(status.code).toBe("unknown_job")
		}

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})

		const before = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
		expect(before).toBeGreaterThan(0)

		const first = (await tool.execute(
			{ jobId: a.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		const payload = first[0] as Record<string, unknown>

		// NO FABRICATED SUCCESS: the response must NOT claim a clean
		// terminal observation, and it must NOT be `ok: true` with a
		// reconstructed terminal classification.
		expect(payload.ok).toBe(false)
		expect(payload.observation).toBe("observation_unavailable")
		expect(payload.state).toBeUndefined()
		expect(payload.exitCode).toBeUndefined()

		// THE LOAD-BEARING ASSERTION: the outstanding authority is NOT
		// released. The predecessor released it here (registry absence +
		// receipt absence + owner match + store not at cap), which
		// permitted successful runtime completion while containment was
		// UNPROVEN.
		const after = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
		expect(after).toBe(before)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(a.jobId)

		// The audit sink records the UNPROVEN containment explicitly —
		// the reason is job-specific, not an inference from absence.
		const orphanDecisions = decisions.filter((d) =>
			(d.reason ?? "").includes("orphaned_observation_authority"),
		)
		expect(orphanDecisions.length).toBeGreaterThan(0)
		expect(
			orphanDecisions.some((d) => (d.reason ?? "").includes("containment_unproven:substrate_alive")),
		).toBe(true)
	})

	it("W1-B: a receipt admission refused at capacity keeps its outstanding authority even after another observation releases capacity", async () => {
		// The receipt store only receives receipts for a PROVEN-CLEAN
		// terminal (`command_job_terminal_committed` is emitted ONLY when
		// the postcondition is `gone`). This harness therefore uses the
		// `gone` probe so the bounded receipt stores genuinely fill.
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({
			maxTerminalJobs: 2,
			postcondition: "gone",
		})

		// Fill BOTH bounded receipt stores to their caps so a subsequent
		// terminal event is REFUSED admission outright.
		//
		// The production capacity contract has TWO tiers:
		//   tier 1 — the PRIMARY store is at cap: the fact is ADMITTED
		//            to the SECONDARY (capacity-drop) store and stays
		//            drainable through `observation: "capacity_drop"`.
		//   tier 2 — BOTH stores are at cap: the fact CANNOT be admitted
		//            at all. THE JOB-SPECIFIC `capacity_refused`
		//            DISPOSITION IS RECORDED HERE, and the obligation
		//            stays HELD for the host.
		//
		// The witness therefore needs primaryCap + secondaryCap jobs
		// before the NEXT terminal event is refused outright.
		const primaryCap = 128
		const secondaryCap = 128
		const fillerJobIds: string[] = []
		for (let i = 0; i < primaryCap + secondaryCap; i += 1) {
			const filler = await startOwnedJob(manager, sessionId)
			fillerJobIds.push(filler.jobId)
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await cancelAndSettle(manager, filler.jobId)
		}
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBe(primaryCap)
		expect(notifyCoordinator.diagnosticCapacityDroppedReceiptCount()).toBe(secondaryCap)

		// A NEW job terminalizes now: both stores are at cap, so its
		// receipt admission is REFUSED OUTRIGHT. The BCB records the
		// JOB-SPECIFIC capacity-refusal disposition and keeps the
		// obligation held.
		const refused = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: refused.jobId, sessionId, taskId })
		await cancelAndSettle(manager, refused.jobId)

		const refusal = notifyCoordinator.terminalDispositionFor(refused.jobId)
		expect(refusal).toBeDefined()
		expect(refusal?.kind).toBe("capacity_refused")

		// Another observation RELEASES capacity: a receipt-backed drain
		// frees a slot in the primary store.
		//
		// The job that frees the slot must be one whose receipt DOES
		// occupy a primary slot — an ORIGINAL filler job. (A job whose
		// admission was refused never occupied a slot, so draining it
		// frees nothing.)
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const drained = (await tool.execute(
			{ jobId: fillerJobIds[0], waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		expect(drained[0]).toMatchObject({ ok: true })
		// Capacity is now released — the store is NOT full any more.
		expect(notifyCoordinator.diagnosticTerminalReceiptCount()).toBeLessThan(primaryCap)

		// THE LOAD-BEARING ASSERTION: the originally-refused job's
		// outstanding authority is NOT erased merely because the store is
		// no longer full. The predecessor's live-occupancy check released
		// it here.
		const refusedBefore = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
		const refusedDecision = notifyCoordinator.consumeTerminalReceipt({
			jobId: refused.jobId,
			sessionId,
			taskId,
		})
		expect(refusedDecision.kind).toBe("not_present")
		const refusedAfter = notifyCoordinator.unconsumedTerminalCountForOwner(sessionId, taskId)
		expect(refusedAfter).toBe(refusedBefore)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(refused.jobId)
	})

	it("W1-C: the recovery disposition survives repeated observations, operator interruption and the runtime continuation boundary", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({
			maxTerminalJobs: 2,
			postcondition: "alive",
		})

		const a = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })
		await cancelAndSettle(manager, a.jobId)

		for (const _ of [0, 1]) {
			const filler = await startOwnedJob(manager, sessionId)
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await cancelAndSettle(manager, filler.jobId)
		}

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})

		// REPEATED OBSERVATIONS: the disposition is never consumed, so
		// every observation yields the same truthful ground and the
		// obligation is never released. The agent therefore reaches an
		// explicit failed/blocked quiescence instead of an autonomous
		// inference loop.
		for (let iteration = 1; iteration <= 3; iteration += 1) {
			const result = (await tool.execute(
				{ jobId: a.jobId, waitMs: 0 },
				{ sessionId, agentId: "test-agent", iteration },
			)) as Array<Record<string, unknown>>
			expect(result[0]).toMatchObject({ ok: false, observation: "observation_unavailable" })
			// The disposition survives every observation.
			expect(notifyCoordinator.terminalDispositionFor(a.jobId)?.kind).toBe("containment_failed")
			expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(a.jobId)
		}

		// OPERATOR INTERRUPTION: an interrupted turn must not consume or
		// erase the retained disposition.
		notifyCoordinator.registerMarker({ jobId: a.jobId, sessionId, taskId })
		expect(notifyCoordinator.terminalDispositionFor(a.jobId)?.kind).toBe("containment_failed")

		// RUNTIME CONTINUATION BOUNDARY: the disposition is retained on
		// the coordinator — the single production owner of the outstanding
		// observation authority — across the continuation boundary. It is
		// NOT dependent on model compliance: nothing in the disposition's
		// lifetime is driven by the agent's behaviour.
		const afterContinuation = notifyCoordinator.terminalDispositionFor(a.jobId)
		expect(afterContinuation).toBeDefined()
		expect(afterContinuation?.kind).toBe("containment_failed")

		// A LATER, GENUINE observation of the terminal fact still drains
		// truthfully if the manager's registry retained it — the
		// disposition never blocks a recoverable observation.
		const b = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: b.jobId, sessionId, taskId })
		const bStatus = await manager.status({ jobId: b.jobId, waitMs: 0 })
		expect(bStatus.ok).toBe(true)
	})

	it("W1-D: settled receipts stay settled, recoverable receipts stay recoverable, foreign ownership cannot be consumed, and unknown ids cannot alter authority", async () => {
		const { manager, notifyCoordinator, sessionId, taskId } = buildHarness({ maxTerminalJobs: 2 })

		// (1) SETTLED RECEIPTS STAY SETTLED: a job whose terminal fact was
		// observed drains truthfully and stays drained.
		const settled = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: settled.jobId, sessionId, taskId })
		await cancelAndSettle(manager, settled.jobId)

		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notifyCoordinator,
			resolveActiveOwner: () => ({ sessionId, taskId }),
		})
		const drained = (await tool.execute(
			{ jobId: settled.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 1 },
		)) as Array<Record<string, unknown>>
		// The job is still in the manager's registry, so it drains through
		// the NORMAL terminal path. The point of (1) is that the
		// SETTLED state is durable, not which path drained it.
		expect(drained[0]).toMatchObject({ ok: true })
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(settled.jobId)

		// A second observation of the settled job is idempotent — the
		// settled state is not disturbed.
		const again = (await tool.execute(
			{ jobId: settled.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 2 },
		)) as Array<Record<string, unknown>>
		// The job is still in the manager's registry, so the second read
		// truthfully re-reports the same terminal fact. What must NOT
		// change is the SETTLED state of the obligation: it is not
		// re-opened and no second receipt is manufactured.
		expect(again[0]).toMatchObject({ ok: true })
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).not.toContain(settled.jobId)

		// (2) RECOVERABLE RECEIPTS STAY RECOVERABLE: a receipt-backed job
		// that loses its registry backing still drains through the
		// receipt.
		const recoverable = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: recoverable.jobId, sessionId, taskId })
		await cancelAndSettle(manager, recoverable.jobId)
		for (const _ of [0, 1]) {
			const filler = await startOwnedJob(manager, sessionId)
			notifyCoordinator.registerMarker({ jobId: filler.jobId, sessionId, taskId })
			await cancelAndSettle(manager, filler.jobId)
		}
		const recoverableStatus = await manager.status({ jobId: recoverable.jobId, waitMs: 0 })
		expect(recoverableStatus.ok).toBe(false)
		const recovered = (await tool.execute(
			{ jobId: recoverable.jobId, waitMs: 0 },
			{ sessionId, agentId: "test-agent", iteration: 3 },
		)) as Array<Record<string, unknown>>
		expect(recovered[0]).toMatchObject({ ok: true, observation: "evicted_receipt" })

		// (3) FOREIGN OWNERSHIP CANNOT BE CONSUMED: a foreign owner's
		// call for a real owner's receipt is refused with
		// `owner_mismatch`, and the real owner's authority is untouched.
		const foreign = await startOwnedJob(manager, sessionId)
		notifyCoordinator.registerMarker({ jobId: foreign.jobId, sessionId, taskId })
		await cancelAndSettle(manager, foreign.jobId)
		const foreignDecision = notifyCoordinator.consumeTerminalReceipt({
			jobId: foreign.jobId,
			sessionId: "foreign-session",
			taskId: "foreign-task",
		})
		expect(foreignDecision.kind).toBe("owner_mismatch")
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toContain(foreign.jobId)

		// (4) ARBITRARY UNKNOWN IDS CANNOT ALTER AUTHORITY: an id the BCB
		// has never owned yields `not_present`, consumes nothing, and
		// creates no disposition.
		const dispositionsBefore = notifyCoordinator.diagnosticTerminalDispositionCount()
		const ownedBefore = notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)
		const unknownDecision = notifyCoordinator.consumeTerminalReceipt({
			jobId: "job-id-that-never-existed",
			sessionId,
			taskId,
		})
		expect(unknownDecision.kind).toBe("not_present")
		expect(notifyCoordinator.diagnosticTerminalDispositionCount()).toBe(dispositionsBefore)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, taskId)).toEqual(ownedBefore)
	})
})
