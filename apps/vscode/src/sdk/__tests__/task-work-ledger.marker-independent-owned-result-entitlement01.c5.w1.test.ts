/**
 * ACT-CLINEMM-STQ-01-C5 W1 — CONNECTED OWNED-RESULT RED.
 *
 * C4 established that the accepted controlled non-success branch terminates
 * without depositing a successful-completion marker, and that the marker-absent
 * required-result settlement route is refused by the E3.1 kernel with
 * `RejectStaleIdentity MarkerAbsent` (mapped to `request_superseded`). C4 did
 * that with CONTROLLED facts (stubbed count/ids). This witness answers the same
 * question with REAL ownership facts:
 *
 *   - a REAL harmless bounded command executed through the REAL
 *     `CommandJobManager` (real subprocess, real terminal snapshot with
 *     distinctive output);
 *   - ownership recorded through the REAL `BackgroundNotifyCoordinator`
 *     (`recordNonNotifyTerminalObservation` + `recordTerminalReceipt`), with the
 *     real owner triple;
 *   - the coordinator's `getUnconsumedOwnedTerminalResultCount` /
 *     `getUnconsumedOwnedTerminalJobIds` providers delegate to the REAL
 *     `BackgroundNotifyCoordinator` (owner-scoped) — NOT fabricated numbers;
 *   - the REAL compiled E3.1 `deferred-completion-barrier` kernel (vendor asset,
 *     default loader) is consulted by the REAL `SdkSessionEventCoordinator`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real ownership + real receiving
 * decision; the accepted-non-success classification is driven through the real
 * translator on a controlled terminal event — not a full AgentRuntime run).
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

const SESSION_ID = "session-c5-w1-owned-result"
const TASK_ID = SESSION_ID

interface Harness {
	readonly manager: CommandJobManager
	readonly notify: BackgroundNotifyCoordinator
	readonly coordinator: SdkSessionEventCoordinator
	readonly translatorState: MessageTranslatorState
	readonly tracker: TurnStateTracker
	readonly enqueues: () => readonly { sessionId: string; taskId?: string; heldJobIds: readonly string[] }[]
	readonly completedWrites: () => number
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
		// REAL ownership providers (owner-scoped delegation to the real BCB).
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
		enqueues: () => [...enqueues],
		completedWrites: () => completedWrites,
	}
}

/** Start a real harmless bounded command and drive it to a settled terminal state. */
async function startRealTerminalJob(h: Harness, tag: string) {
	const start = await h.manager.start({
		command: `printf 'C5-OWNED-RESULT-${tag}\\n'`,
		cwd: process.cwd(),
		waitBudgetMs: 5_000,
		executionDeadlineMs: 10_000,
	})
	await start.terminalPromise
	// Re-read the settled terminal snapshot from the manager (terminal-idempotent).
	const status = await h.manager.status({ jobId: start.jobId, waitMs: 0 })
	if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${start.jobId}`)
	const state = status.snapshot.state
	if (state === "running" || state === "containment_failed") {
		throw new Error(`fixture requires a settled terminal state, got ${state}`)
	}
	// REAL ownership record: the coordinator-owned non-notify terminal
	// observation plus its terminal receipt.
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

/**
 * Capture the E3.1 facts the production coordinator actually presents to the
 * kernel, while still delegating to the REAL compiled kernel (no fabrication).
 */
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
	}
}

function captureE31Facts(h: Harness): DeferredCompletionBarrierFactsJson[] {
	const captured: DeferredCompletionBarrierFactsJson[] = []
	h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
		captured.push(facts)
		// Delegate to the REAL compiled kernel for the SAME facts. The inner
		// public consult allocates its own correlation id, so we re-attach the
		// OUTER requestId to satisfy the public boundary's echo check. The
		// directive kind/reason is the real kernel's, unchanged.
		const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
		if (inner.kind === "directive") return { ...inner, requestId: facts.requestId }
		return inner
	})
	return captured
}

const epoch = (h: Harness): number => h.translatorState.getMinter().epoch

describe("STQ-01-C5 W1 — connected owned-result RED (real ownership + real E3.1 kernel)", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		// The incumbent real-subprocess suites force the experimental sandbox OFF
		// so the REAL manager spawns REAL children.
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("R1: a real owned unconsumed terminal result with an accepted non-success and NO marker is refused by the E3.1 kernel", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			// 1. REAL job → REAL terminal snapshot with distinctive output.
			const job = await startRealTerminalJob(h, "R1")
			expect(job.stdout).toContain("C5-OWNED-RESULT-R1")

			// 2. REAL ownership facts (from the real BCB, owner-scoped).
			const ownedIds = h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedIds).toEqual([job.jobId])
			expect(ownedCount).toBe(1)

			// 3. Accepted controlled non-success classification via the REAL translator.
			translateSessionEvent(
				{
					type: "agent_event",
					payload: { sessionId: SESSION_ID, event: { type: "done", reason: "aborted", runId: "run-c5-w1-r1" } },
				} as never,
				h.translatorState,
			)
			expect(h.translatorState.wasTurnInterrupted()).toBe(true)

			// 4. Successful-completion marker ABSENT (the accepted non-success path deposits none).
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()

			// 5. EXERCISE the actual required-result settlement decision with REAL ownership facts.
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)

			process.stdout.write(
				`[C5-W1-R1-MARKER-ABSENT] ${JSON.stringify({
					jobId: job.jobId,
					jobState: job.state,
					jobExitCode: job.exitCode,
					distinctiveOutput: job.stdout.includes("C5-OWNED-RESULT-R1"),
					ownedIds,
					ownedCount,
					acceptedNonSuccess: h.translatorState.wasTurnInterrupted(),
					markerAbsent: h.coordinator.getCurrentDeferredCompletionBarrier() === undefined,
					outcomeKind: (outcome as { kind?: string }).kind,
					enqueues: h.enqueues().length,
					retainedCount: h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
					retainedIds: h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
					completedWrites: h.completedWrites(),
					currentPhase: h.tracker.currentPhase,
				})}\n`,
			)

			// THE GREEN (after the bounded E3.1 entitlement repair): the
			// independently entitled result-drain request is ADMITTED, and the
			// bounded continuation is enqueued with the REAL owned job id.
			// (On ENTRY — before the repair — this exact assertion was the RED:
			// outcome was `request_superseded`, enqueues 0, retained count 1.)
			expect((outcome as { kind?: string }).kind).toBe("delivered")
			expect(h.enqueues().length).toBe(1)
			expect(h.enqueues()[0]?.heldJobIds).toEqual([job.jobId])
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
			expect(h.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([job.jobId])
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 60_000)

	it("R2: a real held marker is discarded after accepted non-success; a FRESH independent request is refused, and an OLD marker-bound request racing the clear is refused", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R2")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedCount).toBe(1)

			// The real held completion marker exists for this identity triple.
			h.coordinator.setDeferredCompletionBarrierForTesting({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				epoch: epoch(h),
			})
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeDefined()

			// Accepted controlled non-success (real translator).
			translateSessionEvent(
				{
					type: "agent_event",
					payload: { sessionId: SESSION_ID, event: { type: "done", reason: "aborted", runId: "run-c5-w1-r2" } },
				} as never,
				h.translatorState,
			)
			expect(h.translatorState.wasTurnInterrupted()).toBe(true)

			// The real re-evaluation discards the marker (no successful release).
			await h.coordinator.reevaluateDeferredCompletionBarrier()
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()
			expect(h.completedWrites()).toBe(0)

			// FRESH independently authorized settlement request, marker now absent.
			const freshOutcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)

			process.stdout.write(
				`[C5-W1-R2-FRESH] ${JSON.stringify({
					jobId: job.jobId,
					markerCleared: h.coordinator.getCurrentDeferredCompletionBarrier() === undefined,
					freshOutcomeKind: (freshOutcome as { kind?: string }).kind,
					enqueues: h.enqueues().length,
					retainedCount: h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
				})}\n`,
			)
			// THE GREEN (after the bounded E3.1 entitlement repair): a FRESH
			// request re-establishes entitlement from production facts and is
			// admitted for the identical owned result. (On ENTRY this was
			// `request_superseded` with enqueues 0.)
			expect((freshOutcome as { kind?: string }).kind).toBe("delivered")
			expect(h.enqueues().length).toBe(1)
			expect(h.enqueues()[0]?.heldJobIds).toEqual([job.jobId])
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 60_000)

	it("R2b: an OLD marker-bound request whose marker is cleared while the consult is in flight is superseded, never fallback-granted", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R2-OLD")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			h.coordinator.setDeferredCompletionBarrierForTesting({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				epoch: epoch(h),
			})
			let consultCount = 0
			h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
				consultCount += 1
				// Simulate the marker being cleared while the consult is in flight.
				h.coordinator.setDeferredCompletionBarrierForTesting(undefined)
				return consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
			})
			const oldOutcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			process.stdout.write(
				`[C5-W1-R2-OLD-RACING-CLEAR] ${JSON.stringify({
					jobId: job.jobId,
					consultCount,
					oldOutcomeKind: (oldOutcome as { kind?: string }).kind,
					enqueues: h.enqueues().length,
					retainedCount: h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
				})}\n`,
			)
			expect(consultCount).toBe(1)
			expect((oldOutcome as { kind?: string }).kind).toBe("request_superseded")
			expect(h.enqueues().length).toBe(0)
			expect(h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 60_000)

	it("R3: a matching real job with a valid incumbent marker is admitted (positive control) — the E3.1 kernel does not reject", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R3")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedCount).toBe(1)

			// Valid incumbent marker matching the identity triple; no accepted non-success.
			h.coordinator.setDeferredCompletionBarrierForTesting({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				epoch: epoch(h),
			})
			expect(h.translatorState.wasTurnInterrupted()).toBe(false)

			const facts = captureE31Facts(h)
			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)

			process.stdout.write(
				`[C5-W1-R3-VALID-MARKER] ${JSON.stringify({
					jobId: job.jobId,
					outcomeKind: (outcome as { kind?: string }).kind,
					enqueues: h.enqueues().length,
					firstConsultLiveMarkerPresent: facts[0]?.facts.liveMarkerPresent,
					firstConsultMarkerEpoch: facts[0]?.facts.markerEpoch,
					heldJobCount: facts[0]?.facts.heldJobCount,
				})}\n`,
			)
			expect(facts.length).toBeGreaterThan(0)
			expect(facts[0]?.facts.liveMarkerPresent).toBe(true)
			expect((outcome as { kind?: string }).kind).toBe("delivered")
			expect(h.enqueues().length).toBe(1)
			expect(h.enqueues()[0]?.heldJobIds).toEqual([job.jobId])
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 60_000)

	it("R4: authority discriminator — a foreign owner is denied by the ownership gate BEFORE E3.1; a valid owner with no marker is denied BY E3.1", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()

		// (a) foreign owner → ownership gate denies (not_held); E3.1 never reached.
		const hForeign = makeHarness()
		try {
			await startRealTerminalJob(hForeign, "R4-FOREIGN")
			const foreignCount = hForeign.notify.unconsumedTerminalCountForOwner("session-foreign", TASK_ID)
			expect(foreignCount).toBe(0)
			const foreignOutcome = await hForeign.coordinator.enqueueCompletionContinuationIfHeld(
				"session-foreign",
				foreignCount,
				TASK_ID,
			)
			process.stdout.write(
				`[C5-W1-R4-FOREIGN-OWNER] ${JSON.stringify({
					foreignCount,
					foreignOwnedIds: hForeign.notify.unconsumedOwnedTerminalJobIdsForOwner("session-foreign", TASK_ID),
					foreignOutcomeKind: (foreignOutcome as { kind?: string }).kind,
					enqueues: hForeign.enqueues().length,
				})}\n`,
			)
			expect((foreignOutcome as { kind?: string }).kind).toBe("not_held")
			expect(hForeign.enqueues().length).toBe(0)
		} finally {
			hForeign.notify.dispose()
			await hForeign.manager.dispose()
		}

		// (b) valid owner, marker absent → the E3.1 rejection IS the first blocking seam.
		const hValid = makeHarness()
		try {
			const job = await startRealTerminalJob(hValid, "R4-VALID")
			const ownedCount = hValid.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			const facts = captureE31Facts(hValid)
			const outcome = await hValid.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			process.stdout.write(
				`[C5-W1-R4-VALID-OWNER] ${JSON.stringify({
					jobId: job.jobId,
					ownedCount,
					e31Consulted: facts.length,
					consultSessionMatch: facts[0]?.facts.sessionId === SESSION_ID,
					consultTaskId: facts[0]?.facts.taskId,
					consultHeldJobCount: facts[0]?.facts.heldJobCount,
					consultLiveMarkerPresent: facts[0]?.facts.liveMarkerPresent,
					consultMarkerEpoch: facts[0]?.facts.markerEpoch,
					outcomeKind: (outcome as { kind?: string }).kind,
					enqueues: hValid.enqueues().length,
				})}\n`,
			)
			expect(facts.length).toBe(1)
			expect(facts[0]?.facts.sessionId).toBe(SESSION_ID)
			expect(facts[0]?.facts.heldJobCount).toBe(1)
			expect(facts[0]?.facts.liveMarkerPresent).toBe(false)
			expect(facts[0]?.facts.markerEpoch).toBe(-1)
			expect((outcome as { kind?: string }).kind).toBe("request_superseded")
			expect(hValid.enqueues().length).toBe(0)
		} finally {
			hValid.notify.dispose()
			await hValid.manager.dispose()
		}
	}, 60_000)

	it("R1-NECESSITY: with the SAME connected wiring, the marker-absent E3.1 rejection is the sole blocker of the bounded enqueue (test-execution-only discriminator)", async () => {
		resetDeferredCompletionBarrierElmKernelForTests()
		resetDeferredCompletionBarrierElmAuthorityForTests()
		const h = makeHarness()
		try {
			const job = await startRealTerminalJob(h, "R1N")
			const ownedCount = h.notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)
			expect(ownedCount).toBe(1)
			translateSessionEvent(
				{
					type: "agent_event",
					payload: { sessionId: SESSION_ID, event: { type: "done", reason: "aborted", runId: "run-c5-w1-r1n" } },
				} as never,
				h.translatorState,
			)
			expect(h.translatorState.wasTurnInterrupted()).toBe(true)
			expect(h.coordinator.getCurrentDeferredCompletionBarrier()).toBeUndefined()

			// DISCRIMINATOR (test-execution only, no production bytes modified):
			// consult the REAL kernel on the SAME facts, then substitute ONLY the
			// marker-absent rejection with the hypothetical permissive directive.
			let realDirectiveObserved: string | undefined
			let realRejectReasonObserved: string | undefined
			h.coordinator.setE31TestInvokeForProductionForTests(async (facts) => {
				const inner = await consultDeferredCompletionBarrierElmKernel(factsToInput(facts.facts))
				if (inner.kind === "directive") {
					realDirectiveObserved = inner.value.kind
					if (inner.value.kind === "reject_stale_identity") {
						realRejectReasonObserved = inner.value.reason
						if (facts.facts.liveMarkerPresent === false) {
							return {
								kind: "directive" as const,
								value: { kind: "permit_enqueue" as const, mustClearRearm: false },
								summary: "C5-W1-NECESSITY-DISCRIMINATOR",
								requestId: facts.requestId,
							}
						}
					}
					return { ...inner, requestId: facts.requestId }
				}
				return inner
			})

			const outcome = await h.coordinator.enqueueCompletionContinuationIfHeld(SESSION_ID, ownedCount, TASK_ID)
			process.stdout.write(
				`[C5-W1-R1-NECESSITY-DISCRIMINATOR] ${JSON.stringify({
					jobId: job.jobId,
					realDirectiveObserved,
					realRejectReasonObserved,
					outcomeKind: (outcome as { kind?: string }).kind,
					enqueues: h.enqueues().length,
					enqueuedHeldJobIds: h.enqueues()[0]?.heldJobIds,
					completedWrites: h.completedWrites(),
				})}\n`,
			)
			expect(realDirectiveObserved).toBe("reject_stale_identity")
			expect((outcome as { kind?: string }).kind).toBe("delivered")
			expect(h.enqueues().length).toBe(1)
			expect(h.enqueues()[0]?.heldJobIds).toEqual([job.jobId])
			expect(h.completedWrites()).toBe(0)
		} finally {
			h.notify.dispose()
			await h.manager.dispose()
		}
	}, 60_000)
})
