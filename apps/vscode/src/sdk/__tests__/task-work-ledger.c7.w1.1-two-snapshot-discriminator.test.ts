/**
 * ACT-CLINEMM-STQ-01-C7 W1.1 — TWO-SNAPSHOT CAUSAL DISCRIMINATOR for the
 * E3.1 entitlement/conservation correspondence projection.
 *
 * QUALIFICATION-ONLY. PRODUCTION_DELTA = NONE.
 *
 * WHY THIS WITNESS EXISTS
 * The C5/C6 oracle harness (`stq01c5.e31-entitlement-conservation.oracle-harness.dfy`)
 * builds its CAPTURE snapshot as
 *
 *     Snapshot(src, ent, markerPresent, 7, 1, {1,2}, dup, capOk)
 *
 * — markerId is ALWAYS 7, `cap.held` is ALWAYS `{1,2}` (never empty) and
 * `cap.ent` is assigned from the SAME `ents[ei]` slot as `now.ent`, so the
 * model's own capture→commit entitlement transition is never realized. The
 * `heldNonEmpty` toggle applies to `now.held` (commit time) only.
 *
 * The production comparator (`task-work-ledger.c5.w3.3-correspondence.test.ts`)
 * then used the SAME `heldNonEmpty` flag to initialize the CAPTURE-time
 * `ownedRoster` and filtered its compared denominator with
 *
 *     (entCap === "positive") === heldNonEmpty
 *
 * i.e. it read a COMMIT-time oracle fact as the CAPTURE-time entitlement and
 * dropped 256 of 512 abstract keys as "structurally impossible".
 *
 * One of the two dropped classes is REACHABLE: an owned result can be
 * positively entitled at CAPTURE and consumed before the asynchronous
 * authority returns, leaving an EMPTY commit-time roster. C5 R6 already
 * observes that transition.
 *
 * This witness MEASURES both snapshots from the same real stage the
 * coordinator uses (the real compiled E3.1 Elm kernel consulted by the real
 * `SdkSessionEventCoordinator`, over a real owned terminal result carried by
 * the real `BackgroundNotifyCoordinator`).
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

const SESSION_ID = "session-c7-w1-1-two-snapshot"
const TASK_ID = SESSION_ID

interface Harness {
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly coordinator: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly enqueues: () => number
	readonly completedWrites: () => number
	readonly barrierPresent: () => boolean
}

function makeHarness(): Harness {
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
	let enqueues = 0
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
		enqueueCompletionContinuation: async () => {
			enqueues += 1
			return { kind: "delivered" as const }
		},
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)

	return {
		manager,
		notify,
		coordinator,
		translatorState,
		tracker,
		enqueues: () => enqueues,
		completedWrites: () => completedWrites,
		barrierPresent: () => coordinator.getDeferredCompletionBarrierForTesting() !== undefined,
	}
}

/** Start a real harmless bounded command and drive it to a settled terminal state. */
async function startRealTerminalJob(h: Harness, tag: string) {
	const start = await h.manager.start({
		command: `printf 'C7-W1-1-RESULT-${tag}\\n'`,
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
	expect(
		h.notify.recordNonNotifyTerminalObservation({ jobId: start.jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind,
	).toBe("recorded")
	h.notify.recordTerminalReceipt({
		jobId: start.jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		terminalState: state as never,
		exitCode: status.snapshot.exitCode,
		reason: undefined,
		isContainmentFailed: false,
	})
	return { jobId: start.jobId }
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

const kindOf = (o: unknown): string | undefined => (o as { kind?: string }).kind

/**
 * The two-snapshot observation record. Every field is MEASURED: the CAPTURE
 * half comes from the facts object the production coordinator itself built
 * (`enqueueCompletionContinuationIfHeld`), and the COMMIT half is a re-read of
 * the SAME owner-scoped accessors the coordinator re-reads after the await in
 * `consultE31BarrierForFacts`.
 */
interface TwoSnapshot {
	readonly authoritySource: string
	readonly capture: {
		readonly entitlement: string
		readonly heldJobCount: number
		readonly heldSetSorted: readonly string[]
		readonly liveMarkerPresent: boolean
		readonly markerEpoch: number
	}
	readonly kernel: { readonly kind: string; readonly reason?: string }
	readonly commit: {
		readonly entitlement: string
		readonly ownedCount: number
		readonly ownedJobIds: readonly string[]
		readonly liveMarkerPresent: boolean
	}
	readonly derived: {
		readonly heldSetEqual: boolean
		readonly commitHeldNonEmpty: boolean
		readonly captureEntitlementPositive: boolean
	}
	readonly outcome: string | undefined
	readonly enqueues: number
	readonly completedWrites: number
}

describe("STQ-01-C7 W1.1 — two-snapshot causal discriminator (capture vs commit)", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	/** Drive one case through the REAL coordinator and record BOTH snapshots. */
	async function drive(
		setup: (h: Harness) => Promise<{ jobId?: string }>,
		midConsult?: (h: Harness, jobId: string | undefined) => void,
	): Promise<TwoSnapshot> {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const { jobId } = await setup(h)
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			let snap: TwoSnapshot | undefined
			h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
				// The asynchronous window: mid-consult mutation happens here.
				midConsult?.(h, jobId)
				const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
				// COMMIT-TIME re-read of the SAME owner-scoped accessors the host
				// revalidates after the await.
				const ownedJobIds = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
				const ownedNow = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
				const commitEntitled = ownedNow > 0 && ownedJobIds.length > 0
				const capturedSorted = [...facts.facts.currentHeldSetSorted].sort()
				const heldSetEqual =
					ownedJobIds.length === capturedSorted.length && ownedJobIds.every((id, i) => id === capturedSorted[i])
				snap = {
					authoritySource: facts.facts.authoritySource,
					capture: {
						entitlement: facts.facts.entitlementEvidence,
						heldJobCount: facts.facts.heldJobCount,
						heldSetSorted: [...facts.facts.currentHeldSetSorted],
						liveMarkerPresent: facts.facts.liveMarkerPresent,
						markerEpoch: facts.facts.markerEpoch,
					},
					kernel:
						inner.kind === "directive"
							? {
									kind: inner.value.kind,
									...(inner.value.kind === "reject_stale_identity" ? { reason: inner.value.reason } : {}),
								}
							: { kind: inner.kind, ...("reason" in inner ? { reason: String(inner.reason) } : {}) },
					commit: {
						entitlement: commitEntitled ? "positive" : "absent_or_unknown",
						ownedCount: ownedNow,
						ownedJobIds: [...ownedJobIds],
						liveMarkerPresent: h.barrierPresent(),
					},
					derived: {
						heldSetEqual,
						commitHeldNonEmpty: ownedJobIds.length > 0,
						captureEntitlementPositive: facts.facts.entitlementEvidence === "positive",
					},
					outcome: undefined,
					enqueues: 0,
					completedWrites: 0,
				}
				return inner.kind === "directive" ? { ...inner, requestId: facts.requestId } : inner
			})
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			return {
				...(snap as TwoSnapshot),
				outcome: kindOf(outcome),
				enqueues: h.enqueues(),
				completedWrites: h.completedWrites(),
			}
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}

	it("measures the R6 capture-entitled / commit-consumed transition and both controls", async () => {
		// (1) STABLE ENTITLED CONTROL — a real owned pending terminal result that
		//     is NOT consumed during the consult.
		const stable = await drive(async (h) => startRealTerminalJob(h, "STABLE"))

		// (2) R6 — ENTITLEMENT DISAPPEARS MID-CONSULT: the owned terminal result
		//     is consumed through the REAL canonical receipt drain while the
		//     asynchronous authority is in flight (the existing C5 R6 transition).
		const consumed: string[] = []
		const r6 = await drive(
			async (h) => startRealTerminalJob(h, "R6"),
			(h, jobId) => {
				consumed.push(h.notify.consumeTerminalReceipt({ jobId: jobId!, sessionId: SESSION_ID, taskId: TASK_ID }).kind)
			},
		)

		// (3) EMPTY / NO-ENTITLEMENT PRECHECK CONTROL — no owned terminal result
		//     at all: the incumbent precheck denies before the E3.1 consult.
		const empty = await drive(async () => ({ jobId: undefined }))

		process.stdout.write(`[C7-W1.1-TWO-SNAPSHOT] ${JSON.stringify({ stable, r6, consumed, empty })}\n`)

		// ---- measured two-snapshot facts -------------------------------------
		// (1) stable: BOTH snapshots entitled, held sets equal, admitted once.
		expect(stable.authoritySource).toBe("independent_result_drain")
		expect(stable.capture.entitlement).toBe("positive")
		expect(stable.capture.heldJobCount).toBe(1)
		expect(stable.commit.entitlement).toBe("positive")
		expect(stable.derived.heldSetEqual).toBe(true)
		expect(stable.derived.commitHeldNonEmpty).toBe(true)
		expect(stable.outcome).toBe("delivered")
		expect(stable.enqueues).toBe(1)

		// (2) R6: CAPTURE positively entitled with a NON-EMPTY held set, COMMIT
		//     roster EMPTY — exactly the class the old comparator dropped as
		//     "structurally impossible" (entCap=positive, heldNonEmpty=false).
		expect(consumed).toEqual(["resolved"])
		expect(r6.authoritySource).toBe("independent_result_drain")
		expect(r6.capture.entitlement).toBe("positive")
		expect(r6.capture.heldJobCount).toBe(1)
		expect(r6.derived.captureEntitlementPositive).toBe(true)
		expect(r6.commit.ownedCount).toBe(0)
		expect(r6.commit.ownedJobIds).toEqual([])
		expect(r6.derived.commitHeldNonEmpty).toBe(false)
		expect(r6.derived.heldSetEqual).toBe(false)
		// the kernel was consulted on the CAPTURE snapshot and PERMITTED; the
		// HOST commit-time revalidation is what denies.
		expect(r6.kernel.kind).toBe("permit_enqueue")
		expect(r6.outcome).toBe("request_superseded")
		expect(r6.enqueues).toBe(0)
		expect(r6.completedWrites).toBe(0)

		// (3) empty precheck control: E3.1 not reached, nothing admitted.
		expect(empty.outcome).toBe("not_held")
		expect(empty.enqueues).toBe(0)
		expect(empty.completedWrites).toBe(0)
	}, 180_000)
})
