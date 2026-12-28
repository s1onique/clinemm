/**
 * ACT-CLINEMM-STQ-01-C8 — W2: downstream denial-publication conservation (DP1–DP4)
 *
 * Scope. Closes the bounded evidence gap STQ-01-C7 left open. C7 asserted
 * per-row enqueue cardinality and `completedWrites`; the effect that stayed
 * unobserved is at the REAL consumer of denial outcomes —
 * `SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome`
 * (apps/vscode/src/sdk/sdk-session-event-coordinator.ts:5521) — its marker
 * stamp, its typed blocked-outcome publication, and its ownership binding.
 *
 * This file is TEST-ONLY. PRODUCTION_DELTA = NONE, FORMAL_MODEL_DELTA = NONE.
 * No production source, model, config or authority asset is touched.
 *
 * Receiving call path. It reuses the incumbent pattern (HBOP01 / HBCLO01): the
 * private helper is invoked through the same cast those suites use, on a real
 * `SdkSessionEventCoordinator` holding a real `TurnStateTracker` (setTurnPhase /
 * getTurnPhase / getTurnPhaseWriterId wired to it) and a real
 * `TaskTelemetryTracker` (the production `recordRuntimeError` lifecycle sink).
 * Effects are read from real sinks, never from expected row values: the BCB
 * marker identity triple + typed `reason` (before/after), the production
 * dogfood counters, the tracker's cumulative runtime-error count + the incident
 * payload actually handed to `recordRuntimeError`, the committed phase +
 * writerId, the roster (held job ids / unconsumed count) and the dispatch log.
 *
 * C7 comparator absence. No `stq01c7` test file, no ACT-CLINEMM-STQ-01-C7
 * evidence directory, and the ACT's reported C7 commit cfb4be50740df... is not
 * an object in this repository's object database; recorded in the C8 evidence
 * (§1.1 / §7.3). These witnesses therefore stand on their own observed sink
 * effects.
 *
 * Evidence class: REAL_PRODUCTION_SEAM, NOT LIVE.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	getCompletionContinuationUpstreamCounters,
	resetCompletionContinuationUpstreamForTests,
} from "../completion-continuation-upstream-runtime"
import { applyCompletionContinuationUpstreamDiagnosticProfile } from "../dogfood-diagnostic-profile"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import type { SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TaskTelemetryTracker } from "../task-telemetry-tracker"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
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

const SESSION_ID = "session-c8-w2-denial-conservation"
const TASK_ID = "task-c8-w2-denial-conservation"
const HELD_JOB_IDS: readonly string[] = ["cmd_c8_w2_held_a", "cmd_c8_w2_held_b"]

interface Harness {
	readonly coordinator: SdkSessionEventCoordinator
	readonly taskTelemetry: TaskTelemetryTracker
	readonly tracker: TurnStateTracker
	readonly translatorState: MessageTranslatorState
	readonly runtimeErrorSpy: { mock: { calls: unknown[][] } }
	readonly sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }>
	readonly sessionId: string
	readonly taskId: string
	readonly enqueueEpoch: number
	heldJobIdsRef: string[]
	countRef: number
	liveTaskIdRef: string
}

function makeHarness(
	opts: { sessionId?: string; taskId?: string; heldJobIds?: readonly string[]; seedMarker?: boolean } = {},
): Harness {
	const sessionId = opts.sessionId ?? SESSION_ID
	const taskId = opts.taskId ?? TASK_ID
	const heldJobIds = opts.heldJobIds ?? HELD_JOB_IDS
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const sendLog: Array<{ prompt: string; sessionId: string; taskId?: string }> = []
	const harnessRef: { current: Harness } = { current: undefined as unknown as Harness }
	const taskTelemetry = new TaskTelemetryTracker()
	taskTelemetry.startTask(taskId, 1_700_000_000_000)
	const runtimeErrorSpy = vi.spyOn(taskTelemetry, "recordRuntimeError") as unknown as {
		mock: { calls: unknown[][] }
	}
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: harnessRef.current?.sessionId ?? sessionId,
					sdkHost: {
						send: (input: { sessionId: string; prompt: string }) => {
							const h = harnessRef.current
							sendLog.push({ prompt: input.prompt, sessionId: input.sessionId, taskId: h?.taskId })
							return Promise.resolve()
						},
					},
					unsubscribe: () => undefined,
					startResult: { sessionId },
					isRunning: false,
				}) as never,
			setRunning: () => undefined,
		},
		messages: { appendAndEmit: () => undefined },
		taskHistory: { updateTaskUsage: () => undefined },
		getTask: () => ({ taskId: harnessRef.current?.liveTaskIdRef ?? taskId }) as never,
		postStateToWebview: async () => undefined,
		setTurnPhase: ((phase, anchorTs, writerId) => {
			tracker.setWithWriter(phase, anchorTs, { writerId: writerId as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		getTurnPhaseWriterId: () => tracker.currentWriterId,
		pendingPromptsController: {
			enqueue: () => ({ id: "fake" }),
			getPendingPromptCountRead: () => 0,
			hasPendingPrompts: () => false,
			discardByPredicate: () => true,
		} as never,
		pendingPromptAuthorityAvailable: true,
		getPendingPromptCount: () => ({ available: true as const, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => harnessRef.current?.countRef ?? 0,
		getUnconsumedOwnedTerminalJobIds: () => (harnessRef.current ? [...harnessRef.current.heldJobIdsRef] : []),
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		getLaunchedBackgroundJobIds: () => [],
		enqueueCompletionContinuation: () => Promise.resolve({ kind: "delivered" as const }),
		taskTelemetry,
	} as unknown as SdkSessionEventCoordinatorOptions)
	const enqueueEpoch = translatorState.getMinter().epoch
	if (opts.seedMarker !== false) {
		coordinator.setDeferredCompletionBarrierForTesting({ sessionId, taskId, epoch: enqueueEpoch })
	}
	const h: Harness = {
		coordinator,
		taskTelemetry,
		tracker,
		translatorState,
		runtimeErrorSpy,
		sendLog,
		sessionId,
		taskId,
		enqueueEpoch,
		heldJobIdsRef: [...heldJobIds],
		countRef: heldJobIds.length,
		liveTaskIdRef: taskId,
	}
	harnessRef.current = h
	return h
}

type ConsumerOutcome =
	| { kind: "stalled_no_progress" }
	| { kind: "delivered"; heldJobIds: readonly string[]; continuationSessionEpoch: string }
	| { kind: "rejected"; heldJobIds: readonly string[]; continuationSessionEpoch: string }
	| { kind: "request_superseded" }
	| { kind: "fail_closed"; failureReason: string }

interface CapturedIdentity {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly enqueueEpoch: number
	readonly successorAdmissionGeneration?: number
}

function applyOutcome(h: Harness, captured: CapturedIdentity, outcome: ConsumerOutcome): void {
	const coord = h.coordinator as unknown as {
		applyBlockedCompletionContinuationOutcome: (c: CapturedIdentity, o: ConsumerOutcome) => void
	}
	coord.applyBlockedCompletionContinuationOutcome(captured, outcome)
}

interface SinkSnapshot {
	readonly markerReason: string | undefined
	readonly markerSessionId: string | undefined
	readonly markerTaskId: string | undefined
	readonly markerEpoch: number | undefined
	readonly stalled: number
	readonly deliveryRejected: number
	readonly observationUnavailable: number
	readonly runtimeErrorCount: number
	readonly phase: string
	readonly writerId: string
	readonly dispatches: number
	readonly heldJobIds: readonly string[]
	readonly unconsumedCount: number
}

function snapshot(h: Harness): SinkSnapshot {
	const c = getCompletionContinuationUpstreamCounters()
	const barrier = h.coordinator.getDeferredCompletionBarrierForTesting() as
		| { sessionId: string; taskId: string | undefined; epoch: number; reason?: string }
		| undefined
	return {
		markerReason: barrier?.reason,
		markerSessionId: barrier?.sessionId,
		markerTaskId: barrier?.taskId,
		markerEpoch: barrier?.epoch,
		stalled: c.blockedOutcomeStalledNoProgress ?? 0,
		deliveryRejected: c.blockedOutcomeDeliveryRejected ?? 0,
		observationUnavailable: c.blockedOutcomeObservationUnavailable ?? 0,
		runtimeErrorCount: h.taskTelemetry.currentRuntimeErrorCount,
		phase: h.tracker.currentPhase,
		writerId: h.tracker.currentWriterId,
		dispatches: h.sendLog.length,
		heldJobIds: [...h.heldJobIdsRef],
		unconsumedCount: h.countRef,
	}
}

/**
 * The observed effect projection over the REAL sinks. Every field is read from
 * an actual production surface, never from an expected row value.
 */
interface DenialEffectProjection {
	readonly id: string
	readonly markerReasonBefore: string | undefined
	readonly markerReasonAfter: string | undefined
	readonly markerIdentityPreserved: boolean
	readonly publicationDelta: {
		readonly stalled: number
		readonly deliveryRejected: number
		readonly observationUnavailable: number
	}
	readonly runtimeErrorDelta: number
	readonly incidentSources: readonly string[]
	readonly phaseBefore: string
	readonly phaseAfter: string
	readonly writerBefore: string
	readonly writerAfter: string
	readonly dispatchDelta: number
	readonly rosterPreserved: boolean
}

function projectEffect(h: Harness, before: SinkSnapshot, id: string): DenialEffectProjection {
	const after = snapshot(h)
	const sources = h.runtimeErrorSpy.mock.calls
		.slice(-(after.runtimeErrorCount - before.runtimeErrorCount))
		.map((call) => (call[0] as { source?: string } | undefined)?.source ?? "(none)")
	const markerIdentityPreserved =
		after.markerSessionId === before.markerSessionId &&
		after.markerTaskId === before.markerTaskId &&
		after.markerEpoch === before.markerEpoch
	return {
		id,
		markerReasonBefore: before.markerReason,
		markerReasonAfter: after.markerReason,
		markerIdentityPreserved,
		publicationDelta: {
			stalled: after.stalled - before.stalled,
			deliveryRejected: after.deliveryRejected - before.deliveryRejected,
			observationUnavailable: after.observationUnavailable - before.observationUnavailable,
		},
		runtimeErrorDelta: after.runtimeErrorCount - before.runtimeErrorCount,
		incidentSources: sources,
		phaseBefore: before.phase,
		phaseAfter: after.phase,
		writerBefore: before.writerId,
		writerAfter: after.writerId,
		dispatchDelta: after.dispatches - before.dispatches,
		rosterPreserved:
			JSON.stringify(after.heldJobIds) === JSON.stringify(before.heldJobIds) &&
			after.unconsumedCount === before.unconsumedCount,
	}
}

/**
 * The C7 observation quotient, as an executable conservation check.
 *
 * C7 scoped denial equivalence to the independently justified EFFECTS:
 * admission parity plus separately conserved effectful denial families. Three
 * families cover every effect distinction the C7 equivalence actually uses:
 *
 *   stalled_no_progress_stamp      — marker stamped "stalled_no_progress",
 *                                    one typed incident, lifecycle settlement
 *                                    to the blocked `error` phase under the
 *                                    incumbent writer.
 *   observation_unavailable_stamp  — marker stamped "observation_unavailable",
 *                                    one typed incident, NO phase write here
 *                                    (its own BCB writer site settles it).
 *   no_effect                      — no marker stamp, no publication, no
 *                                    incident, no phase write, no dispatch,
 *                                    roster conserved.
 *
 * Distinct diagnostic strings alone are NOT asserted equal.
 */
type DenialEffectFamily = "stalled_no_progress_stamp" | "observation_unavailable_stamp" | "no_effect"

function conservationMismatches(p: DenialEffectProjection, family: DenialEffectFamily): string[] {
	const m: string[] = []
	if (p.dispatchDelta !== 0) m.push(`dispatchDelta=${p.dispatchDelta} (expected 0: no extra execution)`)
	if (p.phaseAfter === "completed") m.push("phase advanced to completed (no successful commit is authorized)")
	if (!p.rosterPreserved) m.push("roster/unconsumed-count mutated (result discard is not authorized)")
	if (family === "no_effect") {
		if (p.markerReasonAfter !== p.markerReasonBefore) {
			m.push(`marker reason changed ${String(p.markerReasonBefore)} → ${String(p.markerReasonAfter)} (expected unchanged)`)
		}
		if (!p.markerIdentityPreserved) m.push("marker identity triple mutated")
		if (p.publicationDelta.stalled !== 0) m.push(`stalled publications=${p.publicationDelta.stalled} (expected 0)`)
		if (p.publicationDelta.deliveryRejected !== 0) {
			m.push(`delivery_rejected publications=${p.publicationDelta.deliveryRejected} (expected 0)`)
		}
		if (p.publicationDelta.observationUnavailable !== 0) {
			m.push(`observation_unavailable publications=${p.publicationDelta.observationUnavailable} (expected 0)`)
		}
		if (p.runtimeErrorDelta !== 0) m.push(`typed incidents=${p.runtimeErrorDelta} (expected 0)`)
		if (p.phaseAfter !== p.phaseBefore) m.push(`phase changed ${p.phaseBefore} → ${p.phaseAfter} (expected unchanged)`)
		if (p.writerAfter !== p.writerBefore) m.push(`writer changed ${p.writerBefore} → ${p.writerAfter} (expected unchanged)`)
		return m
	}
	if (!p.markerIdentityPreserved) m.push("marker identity triple mutated")
	if (family === "stalled_no_progress_stamp") {
		if (p.markerReasonAfter !== "stalled_no_progress") {
			m.push(`marker reason=${String(p.markerReasonAfter)} (expected "stalled_no_progress")`)
		}
		if (p.publicationDelta.stalled !== 1) m.push(`stalled publications=${p.publicationDelta.stalled} (expected 1)`)
		if (p.publicationDelta.deliveryRejected !== 0 || p.publicationDelta.observationUnavailable !== 0) {
			m.push("a foreign publication family also incremented")
		}
		if (p.runtimeErrorDelta !== 1) m.push(`typed incidents=${p.runtimeErrorDelta} (expected 1)`)
		if (p.incidentSources[0] !== "completion-continuation-stalled") {
			m.push(`incident source=${String(p.incidentSources[0])} (expected "completion-continuation-stalled")`)
		}
		if (p.phaseAfter !== "error") m.push(`phase after=${p.phaseAfter} (expected "error")`)
		if (p.writerAfter !== "session-event-bcb-blocked-stalled-no-progress") {
			m.push(`writer after=${p.writerAfter} (expected the incumbent blocked writer)`)
		}
		return m
	}
	// observation_unavailable_stamp
	if (p.markerReasonAfter !== "observation_unavailable") {
		m.push(`marker reason=${String(p.markerReasonAfter)} (expected "observation_unavailable")`)
	}
	if (p.publicationDelta.observationUnavailable !== 1) {
		m.push(`observation_unavailable publications=${p.publicationDelta.observationUnavailable} (expected 1)`)
	}
	if (p.publicationDelta.stalled !== 0 || p.publicationDelta.deliveryRejected !== 0) {
		m.push("a foreign publication family also incremented")
	}
	if (p.runtimeErrorDelta !== 1) m.push(`typed incidents=${p.runtimeErrorDelta} (expected 1)`)
	if (p.incidentSources[0] !== "completion-continuation-observation-unavailable") {
		m.push(`incident source=${String(p.incidentSources[0])} (expected "completion-continuation-observation-unavailable")`)
	}
	if (p.phaseAfter !== p.phaseBefore) m.push(`phase changed ${p.phaseBefore} → ${p.phaseAfter} (this helper writes no phase)`)
	if (p.writerAfter !== p.writerBefore)
		m.push(`writer changed ${p.writerBefore} → ${p.writerAfter} (this helper writes no writer)`)
	return m
}

function capturedFor(h: Harness): CapturedIdentity {
	return { sessionId: h.sessionId, taskId: h.taskId, enqueueEpoch: h.enqueueEpoch }
}

describe("ACT-CLINEMM-STQ-01-C8 W2 — downstream denial-publication conservation (DP1–DP4)", () => {
	beforeEach(() => {
		// ORDER MATTERS: `resetCompletionContinuationUpstreamForTests()` restores
		// the default-off enablement flag (`_state = { enabled: false, ... }`), so
		// the profile must be enabled AFTER the reset or the counters stay gated.
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(true)
	})

	afterEach(() => {
		resetCompletionContinuationUpstreamForTests()
		applyCompletionContinuationUpstreamDiagnosticProfile(false)
	})

	// ---------------------------------------------------------------------
	// DP1 — stalled_no_progress on a valid matching marker produces ONLY the
	// incumbent owned typed blocked-publication/stamp when authorized, with
	// dedupe/idempotence. No successful commit, result discard or extra
	// execution.
	// ---------------------------------------------------------------------
	it("DP1.1 — stalled_no_progress on a matching marker stamps the owned typed reason once and publishes one typed incident", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "stalled_no_progress" })
		const projected = projectEffect(h, before, "DP1.1")

		expect(conservationMismatches(projected, "stalled_no_progress_stamp")).toEqual([])
		// The concrete observed effects, spelled out for the receipt.
		expect(projected.markerReasonBefore).toBeUndefined()
		expect(projected.markerReasonAfter).toBe("stalled_no_progress")
		expect(projected.publicationDelta).toEqual({ stalled: 1, deliveryRejected: 0, observationUnavailable: 0 })
		expect(projected.runtimeErrorDelta).toBe(1)
		expect(projected.incidentSources).toEqual(["completion-continuation-stalled"])
		expect(projected.phaseAfter).toBe("error")
		expect(projected.writerAfter).toBe("session-event-bcb-blocked-stalled-no-progress")
		expect(projected.dispatchDelta).toBe(0)
		expect(projected.rosterPreserved).toBe(true)
		expect(projected.phaseAfter).not.toBe("completed")
	})

	it("DP1.2 — a duplicate identical resolution is idempotent: no re-stamp, no second publication, no second incident", () => {
		const h = makeHarness()
		applyOutcome(h, capturedFor(h), { kind: "stalled_no_progress" })
		const mid = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "stalled_no_progress" })
		const second = projectEffect(h, mid, "DP1.2-duplicate")

		expect(conservationMismatches(second, "no_effect")).toEqual([])
		expect(second.markerReasonAfter).toBe("stalled_no_progress")
		expect(getCompletionContinuationUpstreamCounters().blockedOutcomeStalledNoProgress).toBe(1)
		expect(h.taskTelemetry.currentRuntimeErrorCount).toBe(1)
		expect(h.tracker.currentPhase).toBe("error")
	})

	// ---------------------------------------------------------------------
	// DP2 — request_superseded, or a wrong owner/epoch/occurrence, causes NO
	// marker stamp, NO blocked publication, NO successful commit and NO extra
	// execution against the current owner. The prior marker state and the
	// roster are preserved; no marker is fabricated.
	// ---------------------------------------------------------------------
	it("DP2.1 — request_superseded on a matching marker is a pure no-op (prior marker state preserved)", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "request_superseded" })
		const projected = projectEffect(h, before, "DP2.1")

		expect(conservationMismatches(projected, "no_effect")).toEqual([])
		expect(projected.markerReasonBefore).toBeUndefined()
		expect(projected.markerReasonAfter).toBeUndefined()
		expect(projected.runtimeErrorDelta).toBe(0)
		expect(projected.dispatchDelta).toBe(0)
		expect(projected.rosterPreserved).toBe(true)
		expect(h.coordinator.getDeferredCompletionBarrierForTesting()).toBeDefined()
	})

	it("DP2.2 — a cross-epoch resolution (marker epoch advanced past the captured epoch) is refused", () => {
		const h = makeHarness()
		const before = snapshot(h)
		// K fired at epoch E; the marker has since advanced to E+1.
		applyOutcome(
			h,
			{ sessionId: h.sessionId, taskId: h.taskId, enqueueEpoch: h.enqueueEpoch + 1 },
			{ kind: "stalled_no_progress" },
		)
		const projected = projectEffect(h, before, "DP2.2")

		expect(conservationMismatches(projected, "no_effect")).toEqual([])
		expect(projected.markerReasonAfter).toBeUndefined()
		expect(projected.runtimeErrorDelta).toBe(0)
		expect(projected.dispatchDelta).toBe(0)
	})

	it("DP2.3 — a withdrawn marker (no registered obligation) is refused and NOT fabricated", () => {
		const h = makeHarness({ seedMarker: false })
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "stalled_no_progress" })
		const projected = projectEffect(h, before, "DP2.3")

		expect(conservationMismatches(projected, "no_effect")).toEqual([])
		expect(projected.markerReasonAfter).toBeUndefined()
		expect(h.coordinator.getDeferredCompletionBarrierForTesting()).toBeUndefined()
		expect(projected.runtimeErrorDelta).toBe(0)
		expect(projected.dispatchDelta).toBe(0)
		expect(projected.rosterPreserved).toBe(true)
	})

	it("DP2.4 — a wrong owner (captured taskId differs from the live task) is refused", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(
			h,
			{ sessionId: h.sessionId, taskId: "task-c8-w2-foreign-owner", enqueueEpoch: h.enqueueEpoch },
			{ kind: "stalled_no_progress" },
		)
		const projected = projectEffect(h, before, "DP2.4")

		expect(conservationMismatches(projected, "no_effect")).toEqual([])
		expect(projected.markerReasonAfter).toBeUndefined()
		expect(projected.runtimeErrorDelta).toBe(0)
		expect(projected.dispatchDelta).toBe(0)
	})

	// ---------------------------------------------------------------------
	// DP3 — the applicable fail_closed / observation_unavailable typed
	// publication versus the other fail-closed no-stamp / log-only cases, as
	// defined by the existing authority. Correct receiving ownership and no
	// unauthorized mutation or consumption.
	// ---------------------------------------------------------------------
	it("DP3.1 — fail_closed(observation_unavailable) publishes the owned typed reason and one incident, and writes no phase here", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "fail_closed", failureReason: "observation_unavailable" })
		const projected = projectEffect(h, before, "DP3.1")

		expect(conservationMismatches(projected, "observation_unavailable_stamp")).toEqual([])
		expect(projected.markerReasonAfter).toBe("observation_unavailable")
		expect(projected.publicationDelta).toEqual({ stalled: 0, deliveryRejected: 0, observationUnavailable: 1 })
		expect(projected.runtimeErrorDelta).toBe(1)
		expect(projected.incidentSources).toEqual(["completion-continuation-observation-unavailable"])
		// This helper is NOT the settlement owner for observation_unavailable.
		expect(projected.phaseAfter).toBe(projected.phaseBefore)
		expect(projected.dispatchDelta).toBe(0)
		expect(projected.rosterPreserved).toBe(true)
	})

	it("DP3.2 — a non-stall fail_closed reason (malformed_facts) is log-only: no stamp, no publication, no incident", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "fail_closed", failureReason: "malformed_facts" })
		const projected = projectEffect(h, before, "DP3.2")

		expect(conservationMismatches(projected, "no_effect")).toEqual([])
		expect(projected.markerReasonAfter).toBeUndefined()
		expect(projected.runtimeErrorDelta).toBe(0)
		expect(projected.publicationDelta).toEqual({ stalled: 0, deliveryRejected: 0, observationUnavailable: 0 })
		expect(projected.dispatchDelta).toBe(0)
	})

	// ---------------------------------------------------------------------
	// DP4 — DETECTED evidence negative control. A stale denied outcome that
	// carried a proposed unauthorized marker/publication change — i.e. a
	// perturbation of the observed effect projection — MUST fail the
	// conservation check. The perturbation is applied to the PROJECTION only:
	// no production state is mutated and no public diagnostic is emitted.
	// ---------------------------------------------------------------------
	it("DP4.1 — a perturbed no-effect projection claiming an unauthorized marker stamp/publication FAILS conservation", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "request_superseded" })
		const genuine = projectEffect(h, before, "DP4.1")

		// The genuine observation conserves the quotient.
		expect(conservationMismatches(genuine, "no_effect")).toEqual([])

		// Perturbation A: claim the stale denied outcome stamped the marker.
		const stampPerturbed: DenialEffectProjection = { ...genuine, markerReasonAfter: "stalled_no_progress" }
		expect(conservationMismatches(stampPerturbed, "no_effect").length).toBeGreaterThan(0)

		// Perturbation B: claim a typed blocked publication was emitted.
		const publishPerturbed: DenialEffectProjection = {
			...genuine,
			publicationDelta: { stalled: 1, deliveryRejected: 0, observationUnavailable: 0 },
			runtimeErrorDelta: 1,
			incidentSources: ["completion-continuation-stalled"],
		}
		expect(conservationMismatches(publishPerturbed, "no_effect").length).toBeGreaterThan(0)

		// Perturbation C: claim the stale denied outcome advanced the phase.
		const phasePerturbed: DenialEffectProjection = { ...genuine, phaseAfter: "error" }
		expect(conservationMismatches(phasePerturbed, "no_effect").length).toBeGreaterThan(0)
	})

	it("DP4.2 — a perturbed stalled projection that DENIES the genuine owned publication FAILS conservation", () => {
		const h = makeHarness()
		const before = snapshot(h)
		applyOutcome(h, capturedFor(h), { kind: "stalled_no_progress" })
		const genuine = projectEffect(h, before, "DP4.2")

		expect(conservationMismatches(genuine, "stalled_no_progress_stamp")).toEqual([])

		// Perturbation: an observed projection that omits the owned stamp.
		const stampedDenied: DenialEffectProjection = { ...genuine, markerReasonAfter: undefined }
		expect(conservationMismatches(stampedDenied, "stalled_no_progress_stamp").length).toBeGreaterThan(0)

		// Perturbation: a projection whose publication count disagrees.
		const publicationWrong: DenialEffectProjection = {
			...genuine,
			publicationDelta: { stalled: 2, deliveryRejected: 0, observationUnavailable: 0 },
		}
		expect(conservationMismatches(publicationWrong, "stalled_no_progress_stamp").length).toBeGreaterThan(0)

		// Perturbation: a projection claiming the roster was consumed.
		const rosterWrong: DenialEffectProjection = { ...genuine, rosterPreserved: false }
		expect(conservationMismatches(rosterWrong, "stalled_no_progress_stamp").length).toBeGreaterThan(0)
	})
})
