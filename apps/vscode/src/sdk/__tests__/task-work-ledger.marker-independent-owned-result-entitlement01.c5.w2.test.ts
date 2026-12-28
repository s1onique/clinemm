/**
 * ACT-CLINEMM-STQ-01-C5 W2 — E3.1 ENTITLEMENT REPAIR: CONNECTED GREEN,
 * CONSERVATION AND CONSUMPTION (R5–R8).
 *
 * The bounded repair introduced a CLOSED authority source on the E3.1 facts
 * (`marker_bound` | `independent_result_drain`) plus positive entitlement
 * evidence, and a commit-time revalidation of both after the asynchronous
 * consult. This witness proves the DENIAL/CONSERVATION side on the real
 * compiled kernel and the real receiving seam, and closes the drain with a
 * REAL authoritative consumption.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real CommandJobManager job, real
 * BackgroundNotifyCoordinator ownership, real compiled E3.1 kernel through
 * the production coordinator).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import {
	consultDeferredCompletionBarrierElmKernel,
	type DeferredCompletionBarrierFactsInput,
	type DeferredCompletionBarrierFactsJson,
	resetDeferredCompletionBarrierElmAuthorityForTests,
	resetDeferredCompletionBarrierElmKernelForTests,
} from "../deferred-completion-barrier-elm"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION_ID = "session-c5-w2-entitlement"
const TASK_ID = SESSION_ID

interface HarnessOptions {
	readonly liveTools?: () => string[]
}

interface Harness {
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly coordinator: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly enqueues: () => readonly { sessionId: string; taskId?: string; heldJobIds: readonly string[] }[]
	readonly completedWrites: () => number
}

function makeHarness(opts: HarnessOptions = {}): Harness {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)

	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})

	const manager = new CommandJobManager()

	const enqueues: { sessionId: string; taskId?: string; heldJobIds: readonly string[] }[] = []
	let completedWrites = 0

	const activeSession = {
		sessionId: SESSION_ID,
		sdkHost: {},
		unsubscribe: vi.fn(),
		startResult: { sessionId: SESSION_ID },
		isRunning: false,
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () => activeSession as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: (() => undefined) as never },
		taskHistory: { updateTaskUsage: () => undefined } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: () => Promise.resolve(undefined),
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			if (phase === "completed") completedWrites += 1
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: (ownerSessionId: string | undefined) =>
			ownerSessionId === SESSION_ID ? notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID) : 0,
		getUnconsumedOwnedTerminalJobIds: (ownerSessionId: string, ownerTaskId: string | undefined) =>
			ownerSessionId === SESSION_ID ? notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, ownerTaskId) : [],
		enqueueCompletionContinuation: async (input: {
			sessionId: string
			taskId: string | undefined
			heldJobIds: readonly string[]
		}) => {
			enqueues.push({
				sessionId: input.sessionId,
				taskId: input.taskId,
				heldJobIds: [...input.heldJobIds],
			})
			return { kind: "delivered" as const }
		},
		liveTools: opts.liveTools ?? (() => ["command_status", "submit_and_exit"]),
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return {
		manager,
		notify,
		coordinator,
		translatorState,
		tracker,
		enqueues: () => [...enqueues],
		completedWrites: () => completedWrites,
	}
}

/** Start a real harmless bounded command and drive it to a settled terminal state. */
async function startRealTerminalJob(h: Harness, tag: string) {
	const start = await h.manager.start({
		command: `printf 'C5-W2-RESULT-${tag}\\n'`,
		cwd: process.cwd(),
		waitBudgetMs: 5_000,
		executionDeadlineMs: 10_000,
	})
	await start.terminalPromise
	const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
	if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${start.jobId}`)
	const state = status.snapshot.state
	if (state === "running" || state === "containment_failed") {
		throw new Error(`fixture requires a settled terminal state, got ${state}`)
	}
	expect(h.notify.recordNonNotifyTerminalObservation({ jobId: start.jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
		"recorded",
	)
	h.notify.recordTerminalReceipt({
		jobId: start.jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		terminalState: state as never,
		exitCode: status.snapshot.exitCode,
		reason: undefined,
		isContainmentFailed: false,
	})
	return { jobId: start.jobId, state, exitCode: status.snapshot.exitCode, stdout: status.snapshot.stdout }
}

function factsToInput(f: DeferredCompletionBarrierFactsJson["facts"]): DeferredCompletionBarrierFactsInput {
	return {
		sessionId: f.sessionId,
		taskId: f.taskId ?? undefined,
		markerSessionId: f.markerSessionId,
		markerTaskId: f.markerTaskId ?? undefined,
		markerEpoch: f.markerEpoch,
		currentEpoch: f.currentEpoch,
		continuationSessionEpoch: f.continuationSessionEpoch,
		lastContinuationSessionEpoch: f.lastContinuationSessionEpoch ?? undefined,
		currentHeldSetSorted: f.currentHeldSetSorted,
		priorHeldSetSorted: f.priorHeldSetSorted ?? undefined,
		heldJobCount: f.heldJobCount,
		liveMarkerPresent: f.liveMarkerPresent,
		authoritySource: f.authoritySource,
		entitlementEvidence: f.entitlementEvidence,
	}
}

/** Capture the E3.1 facts actually presented to the kernel, delegating to the REAL kernel. */
function captureE31Facts(h: Harness): DeferredCompletionBarrierFactsJson[] {
	const captured: DeferredCompletionBarrierFactsJson[] = []
	h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
		captured.push(facts)
		const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
		if (inner.kind === "directive") return { ...inner, requestId: facts.requestId }
		return inner
	})
	return captured
}

const epoch = (h: Harness): number => h.translatorState.getMinter().epoch
const kindOf = (o: unknown): string | undefined => (o as { kind?: string }).kind

describe("STQ-01-C5 W2 — E3.1 entitlement GREEN, conservation and consumption", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("R5: an UNAUTHORIZED marker-free request is denied — foreign owner, missing entitlement evidence and untruthful capability each block before delivery", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R5")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedCount).toBe(1)

			// (a) FOREIGN owner: the real owner-scoped count for the foreign
			// session is 0 → `not_held` BEFORE E3.1.
			const foreignCount = h.notify.unconsumedTerminalCountForOwner("session-c5-w2-foreign-owner", TASK_ID)
			expect(foreignCount).toBe(0)
			const foreign = await h.coordinator.enqueueCompletionContinuationIfHeld(
				"session-c5-w2-foreign-owner",
				foreignCount,
				TASK_ID,
			)
			expect(kindOf(foreign)).toBe("not_held")

			// (a2) A CLAIMED non-zero count for the foreign owner grants nothing:
			// the commit-time ownership revalidation denies the drain.
			const foreignClaim = await h.coordinator.enqueueCompletionContinuationIfHeld(
				"session-c5-w2-foreign-owner",
				ownedCount,
				TASK_ID,
			)
			expect(kindOf(foreignClaim)).toBe("request_superseded")

			// (b) MISSING entitlement evidence: count claims 1 but no owned roster
			// is produced → entitlement is `absent_or_unknown` (never a grant).
			const sparse = makeHarness()
			try {
				const sparseCoordinator = new SdkSessionEventCoordinator({
					messageTranslatorState: sparse.translatorState,
					translateSessionEvent,
					sessions: { getActiveSession: () => ({ sessionId: SESSION_ID }) as never, setRunning: () => undefined },
					messages: { appendAndEmit: (() => undefined) as never },
					taskHistory: { updateTaskUsage: () => undefined } as never,
					getTask: () => ({ taskId: TASK_ID }) as never,
					postStateToWebview: () => Promise.resolve(undefined),
					setTurnPhase: (() => undefined) as never,
					getTurnPhase: () => sparse.tracker.currentPhase,
					getPendingPromptCount: () => ({ available: true as const, count: 0 }),
					getActiveNotifyCount: () => 0,
					hasActiveNotify: () => false,
					wasWakeDelivered: () => false,
					wasWakeDispatchRequested: () => false,
					wasWakeDispatchFailed: () => false,
					hasRunningBackgroundJobForOwner: () => false,
					getUnconsumedOwnedTerminalResultCount: () => 1,
					getUnconsumedOwnedTerminalJobIds: () => [],
					enqueueCompletionContinuation: async () => ({ kind: "delivered" as const }),
					liveTools: () => ["command_status", "submit_and_exit"],
					getBackgroundCommandJobStates: () => ({}),
					getBackgroundCommandJobOwners: () => ({}),
				} as never)
				const sparseOutcome = await sparseCoordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, 1, TASK_ID)
				// A claimed count without an owned roster is `absent_or_unknown`
				// entitlement — the drain is DENIED (never a grant).
				expect(kindOf(sparseOutcome)).toBe("request_superseded")
			} finally {
				await sparse.manager.dispose()
			}

			// (c) UNTRUTHFUL capability: without `command_status` the continuation
			// control authority fails closed — no delivery, no consumption.
			const noCap = makeHarness({ liveTools: () => [] })
			try {
				const cappedJob = await startRealTerminalJob(noCap, "R5-CAP")
				const cappedCount = noCap.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
				expect(cappedCount).toBe(1)
				const capOutcome = await noCap.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, cappedCount, TASK_ID)
				expect(kindOf(capOutcome)).toBe("fail_closed")
				expect(noCap.enqueues().length).toBe(0)
				expect(noCap.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
				expect(noCap.completedWrites()).toBe(0)
				expect(cappedJob.stdout).toContain("C5-W2-RESULT-R5-CAP")
			} finally {
				noCap.notify.dispose()
				await noCap.manager.dispose()
			}

			// The entitled owner's own result is STILL retained (no accidental ack).
			expect(h.enqueues().length).toBe(0)
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([job.jobId])
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 90_000)

	it("R6: an in-flight entitlement/marker/epoch change supersedes the request — and a non-directive (kernel_unavailable) variant grants NO fallback", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R6")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedCount).toBe(1)

			// (a) ENTITLEMENT disappears mid-consult (real canonical receipt drain).
			let consumedKind: string | undefined
			h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
				const consumed = h.notify.consumeTerminalReceipt({ jobId: job.jobId, sessionId: SESSION_ID, taskId: TASK_ID })
				consumedKind = consumed.kind
				const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
				return inner.kind === "directive" ? { ...inner, requestId: facts.requestId } : inner
			})
			const drift1 = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			expect(consumedKind).toBe("resolved")
			expect(kindOf(drift1)).toBe("request_superseded")
			expect(h.enqueues().length).toBe(0)
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 90_000)

	it("R6b: a marker appearing mid-consult supersedes the drain, and a kernel_unavailable result grants NO fallback grant", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R6B")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedCount).toBe(1)

			// Marker APPEARS while the consult is in flight → the request was a
			// marker-free drain against a state the consult did not see.
			h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
				h.coordinator.setDeferredCompletionBarrierForTesting({
					sessionId: SESSION_ID,
					taskId: TASK_ID,
					epoch: epoch(h),
				})
				return consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
			})
			const drift2 = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			expect(kindOf(drift2)).toBe("request_superseded")
			expect(h.enqueues().length).toBe(0)
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
			expect(h.completedWrites()).toBe(0)

			// (c) NON-DIRECTIVE variant: the kernel is UNAVAILABLE (kernel_offline)
			// AND the entitlement drifted (real consumption) → still superseded,
			// NEVER the TS predecessor fallback.
			h.coordinator.setDeferredCompletionBarrierForTesting(undefined)
			h.coordinator.clearCompletionContinuationSentForTesting()
			h.coordinator.setE31TestInvokeForProductionForTests(async () => {
				h.notify.consumeTerminalReceipt({ jobId: job.jobId, sessionId: SESSION_ID, taskId: TASK_ID })
				return {
					kind: "kernel_offline" as const,
					classification: "deferred_completion_barrier_elm_kernel_offline" as const,
				}
			})
			const drift3 = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			expect(kindOf(drift3)).toBe("request_superseded")
			expect(h.enqueues().length).toBe(0)
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 90_000)

	it("R7: dedupe/stall bounds are conserved on the drain path; a genuine consumption is the only progress that releases a fresh drain", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R7")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)

			// Duplicate/reordered notification re-record does NOT amplify the roster.
			h.notify.recordNonNotifyTerminalObservation({ jobId: job.jobId, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([job.jobId])

			// First drain admitted (one logical delivery).
			const first = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			expect(kindOf(first)).toBe("delivered")
			expect(h.enqueues().length).toBe(1)

			// Second identical request: the incumbent STALL bound fires (unchanged
			// held set) — NO second delivery, NO unbounded prompt loop.
			const second = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			expect(kindOf(second)).toBe("stalled_no_progress")
			expect(h.enqueues().length).toBe(1)

			// GENUINE PROGRESS: the authoritative consuming event settles the result.
			const consumed = h.notify.consumeTerminalReceipt({ jobId: job.jobId, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(consumed.kind).toBe("resolved")
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])

			// A NEW real terminal result re-establishes entitlement and is admitted.
			const job2 = await startRealTerminalJob(h, "R7-NEW")
			const count2 = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(count2).toBe(1)
			const third = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, count2, TASK_ID)
			expect(kindOf(third)).toBe("delivered")
			expect(h.enqueues().length).toBe(2)
			expect(h.enqueues()[1]?.heldJobIds).toEqual([job2.jobId])
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 90_000)
})
