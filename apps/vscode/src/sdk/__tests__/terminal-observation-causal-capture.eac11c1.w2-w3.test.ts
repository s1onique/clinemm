/**
 * ACT-CLINEMM-EAC-11-C1 — W2 (PUBLICATION ADAPTER) + W3 (DEFERRED LIFECYCLE).
 *
 * WHY THIS FILE EXISTS. The EAC-11 Q03/Q04 witnesses exercised the two PURE
 * classifiers directly. That establishes their discriminating power but NOT
 * that the publisher's REAL `NotifyDecisionRecord` emissions reach them: a
 * classifier can be perfect while the projection feeding it is wrong. This file
 * drives the ACTUAL publication records produced by the incumbent EAC-10 W3.1a
 * and W3.1b restoration scenarios through the SAME adapter the production
 * closure (`SdkController.recordNotifyDecision`) now calls —
 * `captureTerminalObservationPublication` + `terminalObservationActiveOwnerView`
 * — so no classifier is duplicated in the test.
 *
 * THE INCUMBENT SCENARIOS ARE REUSED, NOT RE-INVENTED:
 *   W3.1a — three notify-owned jobs, the owner LIFECYCLE TRANSITION makes the
 *           active owner absent, then each terminal fact is published through
 *           the REAL `consumeTerminal`, which ATTEMPTS settlement and does NOT
 *           drain (`owner_mismatch`, live marker restored).
 *   W3.1b — the same three jobs with the owner ACTIVE and an INJECTED classified
 *           Elm authority failure at the incumbent test seam
 *           (`consumeTerminalAuthority`), so publication attempts settlement and
 *           the authority cannot answer (`no_marker`, marker restored).
 *
 * HONEST CLASSIFICATION. W3.1b is an INJECTED classification through a
 * documented production seam. It is NOT a spontaneously failing real Elm
 * kernel, and nothing below claims one.
 *
 * W3 exercises deferred lifecycle correlation: registration into an existing
 * invocation, several observations under one invocation, explicit owner discard,
 * owner-change release, bounded eviction and the `no_pending` commitment —
 * every one must stay attributable to its invocation, or be reported as
 * unavailable rather than invented.
 *
 * No model is invoked and no paid inference occurs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	type BackgroundJobLivenessAuthorityRecord,
	captureTerminalObservationPublication,
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityCaptureRecords,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
	terminalObservationActiveOwnerView,
} from "../background-job-liveness-authority"
import type { ConsumeTerminalAuthorityFn } from "../background-notify-authority-elm"
import {
	BackgroundNotifyCoordinator,
	type DeferredCanonicalObservation,
	MAX_DEFERRED_CANONICAL_INVOCATIONS,
} from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

const SESSION_ID = "sess-eac11c1"
const TASK_ID = "task-eac11c1"

const ACT_EVENTS = new Set([
	"terminal_observation_publication",
	"terminal_observation_deferred",
	"terminal_observation_commitment",
])

function actRecords(): BackgroundJobLivenessAuthorityRecord[] {
	return getBackgroundJobLivenessAuthorityCaptureRecords().filter((record) =>
		ACT_EVENTS.has((record as { event: string }).event),
	)
}

function publications(): Record<string, unknown>[] {
	return actRecords().filter((r) => (r as { event: string }).event === "terminal_observation_publication") as unknown as Record<
		string,
		unknown
	>[]
}

function deferredRecords(phase: string): Record<string, unknown>[] {
	return actRecords().filter(
		(r) => (r as { event: string }).event === "terminal_observation_deferred" && (r as { phase: string }).phase === phase,
	) as unknown as Record<string, unknown>[]
}

function commitmentRecords(): Record<string, unknown>[] {
	return actRecords().filter((r) => (r as { event: string }).event === "terminal_observation_commitment") as unknown as Record<
		string,
		unknown
	>[]
}

function observation(jobId: string, overrides: Partial<DeferredCanonicalObservation> = {}): DeferredCanonicalObservation {
	return {
		jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		resolution: "canonical_status_observed",
		toolName: "command_status",
		committedJobState: "exited",
		resolveNotifyObligation: true,
		drainNonNotifyObservation: false,
		...overrides,
	} as DeferredCanonicalObservation
}

function handoff(toolCallId: string, jobId: string, overrides: Partial<{ toolName: string; isError: boolean }> = {}) {
	return {
		toolCallId,
		toolName: overrides.toolName ?? "command_status",
		isError: overrides.isError ?? false,
		output: [{ ok: true, jobId, state: "exited", stdout: "" }],
	} as never
}

/** Drain already-queued fire-and-forget wake dispatch (never manufactures order). */
async function flushDispatch(): Promise<void> {
	for (let i = 0; i < 8; i += 1) {
		await Promise.resolve()
	}
	await new Promise((resolve) => setTimeout(resolve, 50))
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	clearBackgroundJobLivenessAuthorityCaptureRecords()
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
})

afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
	setBackgroundJobLivenessAuthorityCaptureEnabled(false)
	clearBackgroundJobLivenessAuthorityCaptureRecords()
})

/**
 * THE EAC-10 W3 COMPOSITION, with the PRODUCTION publication subscriber.
 *
 * The only addition to the incumbent harness is `recordNotifyDecision`, wired
 * exactly as `SdkController` wires it: the coordinator's own decision record
 * passes through the shared projection, and the active-owner view is derived by
 * the same shared helper.
 */
function compose(options: { consumeTerminalAuthority?: ConsumeTerminalAuthorityFn; sessionAuthorityAvailable?: boolean } = {}) {
	let owner: { sessionId: string; taskId: string | undefined } | undefined = {
		sessionId: SESSION_ID,
		taskId: TASK_ID,
	}
	let now = 0
	const manager = new CommandJobManager()
	const coordinator = new BackgroundNotifyCoordinator({
		// The owner LIFECYCLE seam: `undefined` is the production answer when the
		// owning session/task is no longer active.
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		// THE PRODUCTION SUBSCRIBER (`SdkController.recordNotifyDecision`).
		recordNotifyDecision: (record) => {
			captureTerminalObservationPublication(
				record,
				terminalObservationActiveOwnerView({
					// Availability of the SESSION AUTHORITY, not liveness of a session:
					// an answered "there is no active session" is a KNOWN ABSENCE.
					sessionAuthorityAvailable: options.sessionAuthorityAvailable ?? true,
					activeSessionId: owner?.sessionId ?? null,
					activeTaskId: owner?.taskId ?? null,
				}),
			)
		},
		...(options.consumeTerminalAuthority ? { consumeTerminalAuthority: options.consumeTerminalAuthority } : {}),
	})
	return {
		manager,
		coordinator,
		startNotifyJob: async (): Promise<string> => {
			const started = await manager.start({
				command: `printf 'EAC11C1_OK\\n'`,
				cwd: process.cwd(),
				waitBudgetMs: 50,
				executionDeadlineMs: 120_000,
			})
			expect(coordinator.registerMarker({ jobId: started.jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
				"registered",
			)
			return started.jobId
		},
		publishTerminal: async (jobId: string): Promise<string> => {
			const observed = await manager.status({ jobId, waitMs: 20_000 })
			if (!observed.ok || !observed.snapshot) {
				return "no_snapshot"
			}
			const snapshot = observed.snapshot
			const decision = await coordinator.consumeTerminal({
				jobId,
				terminalState: snapshot.state,
				exitCode: snapshot.exitCode,
				reason: snapshot.signal,
				isContainmentFailed: snapshot.state === "containment_failed",
				outputTail: snapshot.stdout?.slice(-1024),
			})
			return decision.kind
		},
		setOwner: (next: { sessionId: string; taskId: string | undefined } | undefined) => {
			owner = next
		},
		outstanding: () => coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID),
		dispose: async () => {
			await manager.dispose()
			coordinator.dispose()
		},
	}
}

describe("W2 — the ACTUAL publication adapter (incumbent EAC-10 W3.1a/W3.1b)", () => {
	it("W3.1a: an absent-active-owner restoration is identifiable from the real decision record", async () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const c = compose()
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob(), await c.startNotifyJob()]
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			// THE OWNER LIFECYCLE TRANSITION — the production answer when the
			// owning session/task is no longer active.
			c.setOwner(undefined)

			const decisions: string[] = []
			for (const jobId of jobIds) {
				decisions.push(await c.publishTerminal(jobId))
			}
			await flushDispatch()
			// Every publication ATTEMPTED settlement and did NOT drain.
			expect(decisions).toEqual(["owner_mismatch", "owner_mismatch", "owner_mismatch"])
			// PRODUCTION BEHAVIOR IS UNCHANGED: the obligations are still live.
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			const captured = publications()
			expect(captured.map((p) => p.jobId).sort()).toEqual([...jobIds].sort())
			for (const publication of captured) {
				// THE ACTUAL PRODUCER CLASS: a retention produced by the OWNER
				// LIFECYCLE, with the owner KNOWN to be absent.
				expect(publication.decisionClass).toBe("retained")
				expect(publication.ownerRelation).toBe("absent")
				expect(publication.executionEpoch).toBeNull()
				expect(typeof publication.heldCount).toBe("number")
				expect(typeof publication.activeNotifyCount).toBe("number")
			}

			// NO RAW REASON, COMMAND OR PAYLOAD SURVIVES. The owner_mismatch
			// producer reason for this schedule is literally "owner_absent".
			const serialized = JSON.stringify(captured)
			expect(serialized).not.toContain("owner_absent")
			expect(serialized).not.toContain("printf")
			expect(serialized).not.toContain("EAC11C1")
			expect(serialized).not.toContain("reason")
		} finally {
			await c.dispose()
		}
	}, 120_000)

	it("W3.1b: an INJECTED classified authority failure is distinguishable from the owner-lifecycle restoration", async () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		// The INCUMBENT test seam the coordinator documents for exactly this
		// purpose. The failure is delivered through the same hook production
		// uses and interpreted by the coordinator's own classifier. This is NOT a
		// spontaneously failing real Elm kernel.
		const classifiedFailure: ConsumeTerminalAuthorityFn = async () => ({
			kind: "decode_error",
			reason: "eac11c1 classified authority failure",
			classification: "background_notify_authority_elm_decode_error",
			requestId: "eac11c1",
		})
		const c = compose({ consumeTerminalAuthority: classifiedFailure })
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob(), await c.startNotifyJob()]

			const decisions: string[] = []
			for (const jobId of jobIds) {
				decisions.push(await c.publishTerminal(jobId))
			}
			await flushDispatch()
			expect(decisions).toEqual(["no_marker", "no_marker", "no_marker"])
			// The owner is ACTIVE and still holds its own live markers.
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())

			const captured = publications()
			expect(captured.map((p) => p.jobId).sort()).toEqual([...jobIds].sort())
			for (const publication of captured) {
				// The owner stayed ACTIVE for this producer class: the relation is
				// MATCHING, which is what separates it from W3.1a.
				expect(publication.ownerRelation).toBe("matching")
				// The classifier does NOT know this producer class, and it says so
				// instead of guessing: an UNKNOWN classification stays explicitly
				// unknown.
				expect(publication.decisionClass).toBe("unclassified")
			}

			// DISCRIMINATION: the two RESTORATION producers are never conflated —
			// they differ on BOTH captured dimensions.
			const absentOwnerRestoration = { decisionClass: "retained", ownerRelation: "absent" }
			const authorityFailureRestoration = captured[0]
			expect(authorityFailureRestoration?.decisionClass).not.toBe(absentOwnerRestoration.decisionClass)
			expect(authorityFailureRestoration?.ownerRelation).not.toBe(absentOwnerRestoration.ownerRelation)

			// And no raw failure text, command or payload survives.
			const serialized = JSON.stringify(captured)
			expect(serialized).not.toContain("decode_error")
			expect(serialized).not.toContain("eac11c1 classified authority failure")
			expect(serialized).not.toContain("printf")
		} finally {
			await c.dispose()
		}
	}, 120_000)

	it("an UNREADABLE owner is unavailable, which is distinct from a known absence", async () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		// No session authority wired: the host cannot answer at all. Only this is
		// `unavailable`; an answered "no active session" is a known absence.
		const c = compose({ sessionAuthorityAvailable: false })
		try {
			const jobId = await c.startNotifyJob()
			// The OWNER STATE is held FIXED at "absent" so the only varying
			// dimension versus W3.1a is whether the host could ANSWER.
			c.setOwner(undefined)
			const decision = await c.publishTerminal(jobId)
			await flushDispatch()
			expect(decision).toBe("owner_mismatch")

			const captured = publications()
			expect(captured).toHaveLength(1)
			expect(captured[0]?.jobId).toBe(jobId)
			expect(captured[0]?.ownerRelation).toBe("unavailable")
			// DISCRIMINATION: `unavailable` is never the `absent` relation.
			expect(captured[0]?.ownerRelation).not.toBe("absent")
		} finally {
			await c.dispose()
		}
	}, 120_000)

	it("disabled capture stays SEMANTICALLY INERT", async () => {
		// Disabled: the adapter appends nothing and reports that it did nothing.
		expect(
			captureTerminalObservationPublication(
				{
					jobId: "job-disabled",
					sessionId: SESSION_ID,
					taskId: TASK_ID,
					decision: "owner_mismatch",
					reason: "owner_absent",
					heldCount: 0,
					activeNotifyCount: 0,
					capturedAtMs: 1,
				},
				terminalObservationActiveOwnerView({
					sessionAuthorityAvailable: true,
					activeSessionId: null,
					activeTaskId: null,
				}),
			),
		).toBe(false)
		expect(actRecords()).toHaveLength(0)

		// And the production outcome of a real schedule is IDENTICAL.
		const c = compose()
		try {
			const jobIds = [await c.startNotifyJob(), await c.startNotifyJob()]
			c.setOwner(undefined)
			const decisions: string[] = []
			for (const jobId of jobIds) {
				decisions.push(await c.publishTerminal(jobId))
			}
			await flushDispatch()
			expect(decisions).toEqual(["owner_mismatch", "owner_mismatch"])
			expect(c.outstanding().sort()).toEqual([...jobIds].sort())
			expect(actRecords()).toHaveLength(0)
		} finally {
			await c.dispose()
		}
	}, 120_000)
})

describe("W3 — deferred lifecycle correlation", () => {
	/** A coordinator whose publication sink is the production one. */
	function lifecycleCoordinator(): BackgroundNotifyCoordinator {
		let now = 0
		return new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => ++now,
			recordNotifyDecision: (record) =>
				captureTerminalObservationPublication(
					record,
					terminalObservationActiveOwnerView({
						sessionAuthorityAvailable: true,
						activeSessionId: SESSION_ID,
						activeTaskId: TASK_ID,
					}),
				),
		})
	}

	function holdMarker(coordinator: BackgroundNotifyCoordinator, jobId: string, taskId: string = TASK_ID): void {
		expect(coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId }).kind).toBe("registered")
	}

	it("registration INTO an existing invocation keeps every identity attributable", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		coordinator.recordDeferredCanonicalObservation("call-batch", observation("job-b1"))
		coordinator.recordDeferredCanonicalObservation("call-batch", observation("job-b2"))

		const registered = deferredRecords("registered")
		expect(registered.map((r) => r.jobId).sort()).toEqual(["job-b1", "job-b2"])
		for (const record of registered) {
			expect(record.invocationId).toBe("call-batch")
			expect(record.ownerSessionId).toBe(SESSION_ID)
		}
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(2)
		coordinator.dispose()
	})

	it("multiple observations under ONE invocation settle independently and stay attributable", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		holdMarker(coordinator, "job-b1")
		holdMarker(coordinator, "job-b2")
		coordinator.recordDeferredCanonicalObservation("call-batch", observation("job-b1"))
		coordinator.recordDeferredCanonicalObservation("call-batch", observation("job-b2"))

		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: "call-batch",
			toolName: "command_status",
			isError: false,
			output: [
				{ ok: true, jobId: "job-b1", state: "exited", stdout: "" },
				{ ok: true, jobId: "job-b2", state: "exited", stdout: "" },
			],
		} as never)
		expect(settled).toBe(2)

		const commitments = commitmentRecords()
		expect(commitments.map((r) => r.jobId).sort()).toEqual(["job-b1", "job-b2"])
		for (const record of commitments) {
			expect(record.invocationId).toBe("call-batch")
			expect(record.phase).toBe("settled")
			// Both obligations left the authoritative set at this boundary.
			expect(record.heldAtCommitmentBoundary).toBe(false)
			expect(record.reevaluationMembership).toBe("unavailable")
		}
		coordinator.dispose()
	})

	it("explicit owner discard is captured with its exact identities", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		coordinator.recordDeferredCanonicalObservation("call-discard", observation("job-d1"))
		coordinator.recordDeferredCanonicalObservation("call-discard", observation("job-d2"))

		expect(coordinator.discardDeferredCanonicalObservations("call-discard")).toBe(2)

		const discarded = deferredRecords("released_owner_discard")
		expect(discarded.map((r) => r.jobId).sort()).toEqual(["job-d1", "job-d2"])
		for (const record of discarded) {
			expect(record.invocationId).toBe("call-discard")
			// The transition-level count, never a per-record summand.
			expect(record.affectedCount).toBe(2)
		}
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		// A released observation is NOT a rejection and NOT a settlement.
		expect(commitmentRecords()).toHaveLength(0)
		coordinator.dispose()
	})

	it("owner-change release names every released identity", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		coordinator.recordDeferredCanonicalObservation("call-old", observation("job-o1"))
		coordinator.recordDeferredCanonicalObservation("call-old", observation("job-o2"))
		// A DIFFERENT owner observes: the previous owner's records are abandoned.
		coordinator.recordDeferredCanonicalObservation(
			"call-new",
			observation("job-o3", { sessionId: "sess-other-owner", taskId: "task-other-owner" }),
		)

		const released = deferredRecords("released_owner_change")
		expect(released.map((r) => r.jobId).sort()).toEqual(["job-o1", "job-o2"])
		for (const record of released) {
			expect(record.invocationId).toBe("call-old")
			expect(record.ownerSessionId).toBe(SESSION_ID)
			expect(record.affectedCount).toBe(2)
		}
		// The new owner's observation survives and stays attributable.
		expect(
			deferredRecords("registered")
				.map((r) => r.jobId)
				.sort(),
		).toEqual(["job-o1", "job-o2", "job-o3"])
		coordinator.dispose()
	})

	it("bounded eviction names the evicted identity instead of silently dropping it", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		const invocationIds = Array.from({ length: MAX_DEFERRED_CANONICAL_INVOCATIONS }, (_, i) => `call-bound-${i}`)
		invocationIds.forEach((invocationId, i) => {
			coordinator.recordDeferredCanonicalObservation(invocationId, observation(`job-bound-${i}`))
		})
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)

		// The (MAX+1)th invocation pushes the OLDEST out of the bound.
		coordinator.recordDeferredCanonicalObservation("call-bound-overflow", observation("job-bound-overflow"))

		const evicted = deferredRecords("released_bounded_eviction")
		expect(evicted).toHaveLength(1)
		expect(evicted[0]?.invocationId).toBe("call-bound-0")
		// The identity survives, so eviction can never be read as "never registered".
		expect(evicted[0]?.jobId).toBe("job-bound-0")
		expect(evicted[0]?.affectedCount).toBe(1)
		coordinator.dispose()
	})

	it("a no_pending commitment reports UNAVAILABLE identity rather than inventing one", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-never-registered", "job-x"))).toBe(0)

		const commitments = commitmentRecords()
		expect(commitments).toHaveLength(1)
		expect(commitments[0]?.phase).toBe("no_pending")
		// No job identity can be attributed to this commitment — the capture says
		// so instead of guessing one.
		expect(commitments[0]?.jobId).toBe("")
		expect(commitments[0]?.heldAtCommitmentBoundary).toBeNull()
		expect(commitments[0]?.reevaluationMembership).toBe("unavailable")
		coordinator.dispose()
	})

	it("a HELD-TERMINAL representation counts as membership (not only notification markers)", async () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		let now = 0
		// The policy returns `held` for an ACTIVE owner: the terminal fact is
		// retained as a HELD TERMINAL RESULT — the legitimate representation the
		// predecessor helper did not consult.
		const heldAuthority: ConsumeTerminalAuthorityFn = async () => ({
			kind: "directive",
			value: { kind: "held", jobId: "job-held", heldCount: 1 },
			summary: "held",
			requestId: "eac11c1-held",
		})
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => ++now,
			consumeTerminalAuthority: heldAuthority,
		})
		expect(coordinator.registerMarker({ jobId: "job-held", sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("registered")
		expect(
			(
				await coordinator.consumeTerminal({
					jobId: "job-held",
					terminalState: "exited",
					exitCode: 0,
					reason: undefined,
					isContainmentFailed: false,
				})
			).kind,
		).toBe("held")
		expect(coordinator.diagnosticObservationCapacitySnapshot().representations.heldTerminalResults).toBe(1)
		// The INCUMBENT authoritative projection names the job from the held
		// result alone.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-held")

		coordinator.recordDeferredCanonicalObservation("call-held", observation("job-held"))
		// A REJECTED commitment: no settlement runs, so the parked held terminal
		// is still the only authority-backed representation at the boundary.
		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-held", "another-job"))).toBe(0)

		const atBoundary = coordinator.diagnosticObservationCapacitySnapshot().representations
		// NOT a notification marker: the live marker is gone, and the held
		// terminal result is what carries the obligation.
		expect(atBoundary.notificationMarkers).toBe(0)
		expect(atBoundary.heldTerminalResults).toBe(1)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toContain("job-held")

		const commitments = commitmentRecords()
		expect(commitments).toHaveLength(1)
		expect(commitments[0]?.phase).toBe("rejected_result_mismatch")
		expect(commitments[0]?.jobId).toBe("job-held")
		// MEMBERSHIP IS TRUE from the held-terminal representation, and the
		// reevaluation question is still answered with unavailable.
		expect(commitments[0]?.heldAtCommitmentBoundary).toBe(true)
		expect(commitments[0]?.reevaluationMembership).toBe("unavailable")
		coordinator.dispose()
	})

	it("a FOREIGN owner's marker is not this observation's membership", () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
		const coordinator = lifecycleCoordinator()
		// The SAME job identity is held by a DIFFERENT task.
		expect(coordinator.registerMarker({ jobId: "job-foreign", sessionId: SESSION_ID, taskId: "task-foreign" }).kind).toBe(
			"registered",
		)
		coordinator.recordDeferredCanonicalObservation("call-foreign", observation("job-foreign"))

		expect(coordinator.commitDeferredCanonicalObservations(handoff("call-foreign", "another-job"))).toBe(0)

		const commitments = commitmentRecords()
		expect(commitments).toHaveLength(1)
		expect(commitments[0]?.phase).toBe("rejected_result_mismatch")
		// OWNER-SCOPED: the foreign owner's marker is NOT this obligation's
		// membership, so the boundary reports false — a bare jobId match would
		// have wrongly reported true.
		expect(commitments[0]?.heldAtCommitmentBoundary).toBe(false)
		coordinator.dispose()
	})
})
