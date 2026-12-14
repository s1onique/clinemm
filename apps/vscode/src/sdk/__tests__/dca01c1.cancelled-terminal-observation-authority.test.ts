/**
 * ACT-CLINEMM-DEFERRED-COMPLETION-AMPLIFICATION-01-C1 (DCA-01-C1) — W2
 * CANCELLED-TERMINAL OBSERVATION-AUTHORITY DISCRIMINATOR.
 *
 * THE LOAD-BEARING QUESTION (ACT §2.2 / §10, question 2)
 * -----------------------------------------------------
 * The executing DCA-01 agent reported a job `cmd_mxn6kh10a7p25r5t` in state
 * `cancelled` (SIGTERM, empty stdout) that it could not settle. The incident
 * archive cannot answer the question: that jobId appears ZERO times in both the
 * completion flight recorder and the model-behavior trace, and
 * `evidence-background-job-liveness.jsonl` / `evidence-host-ownership.jsonl`
 * are ZERO-BYTE.
 *
 * So the question is answered ON THE CURRENT SUBJECT, at the real seam:
 *
 *   Q: Does a CANCELLED owned terminal result become an OUTSTANDING
 *      observation obligation that (a) holds completion and (b) stays
 *      SETTLEABLE through the canonical receipt-settlement path?
 *
 *   Q': What happens to a terminal fact for an owner the coordinator was
 *      NEVER ASKED TO OBSERVE (no marker / no non-notify observation)?
 *
 * WHAT IS REAL HERE
 * -----------------
 * The REAL `BackgroundNotifyCoordinator` (production class, not subclassed or
 * stubbed): marker registration, the terminal-receipt store, the owner-scoped
 * outstanding set, the canonical consumption authority, and the idempotence
 * and owner-isolation guards. Only the injected host CALLBACKS (wake sink,
 * active-owner resolver, clock) are controlled — the same substitution
 * boundary the incumbent BCB / BCTL01 suites use.
 *
 * WHAT THIS DOES NOT DO
 * ---------------------
 * It does not substitute the authority under test, clear obligations to make a
 * test pass, disable stagnation, grant admission, or force a completion.
 *
 * EVIDENCE CLASS
 * --------------
 *   REAL_PRODUCTION_SEAM: the coordinator's obligation representation and
 *   canonical settlement authority.
 *   SYNTHETIC: the host callback sinks and the clock.
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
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

const SESSION_ID = "session-dca01c1"
const TASK_ID = "task-dca01c1"
const OWNED_CANCELLED_JOB = "cmd_dca01c1_cancelled"
const NEVER_REGISTERED_JOB = "cmd_dca01c1_never_registered"

/** The REAL production coordinator; only host callbacks are controlled. */
function makeCoordinator(wakeOutcome: "delivered" | "rejected" = "delivered") {
	const wakeRequests: string[] = []
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: async ({ jobId }) => {
			// The production wake seam receives an OPTIONAL job id. A request
			// without one is still a request, but it has no dispatch identity
			// to record.
			if (jobId !== undefined) {
				wakeRequests.push(jobId)
			}
			return { kind: wakeOutcome }
		},
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		now: () => 1_000,
		coalesceCommittedCanonicalObservations: false,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	return { coordinator, wakeRequests }
}

/** Terminalize the owned job as CANCELLED — the exact reported state. */
function recordCancelled(coordinator: BackgroundNotifyCoordinator, jobId: string) {
	return coordinator.recordTerminalReceipt({
		jobId,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		terminalState: "cancelled",
		exitCode: undefined,
		reason: "SIGTERM",
		isContainmentFailed: false,
	})
}

describe("ACT-CLINEMM-DEFERRED-COMPLETION-AMPLIFICATION-01-C1", () => {
	let coordinator: BackgroundNotifyCoordinator

	beforeEach(() => {
		coordinator = makeCoordinator().coordinator
	})

	/**
	 * A07 (primary) — a CANCELLED owned terminal result is CONSERVED as an
	 * outstanding observation obligation.
	 *
	 * If this failed, the barrier's held-obligation conjunct would be blind to a
	 * cancelled result and completion could commit with the result unobserved:
	 * the REQUIRED_OBSERVATION_LOSS shape.
	 */
	it("A07: a cancelled owned terminal receipt is an OUTSTANDING obligation", () => {
		coordinator.registerMarker({ jobId: OWNED_CANCELLED_JOB, sessionId: SESSION_ID, taskId: TASK_ID })

		// The obligation exists as soon as the marker is live.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		expect(recordCancelled(coordinator, OWNED_CANCELLED_JOB).kind).toBe("recorded")

		// CONSERVATION: the obligation is STILL outstanding. The receipt is
		// evidence to be OBSERVED, never a silent settlement.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([OWNED_CANCELLED_JOB])

		// The receipt preserves the cancelled terminal-state distinction.
		const consumed = coordinator.consumeTerminalReceipt({
			jobId: OWNED_CANCELLED_JOB,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(consumed.kind).toBe("resolved")
		if (consumed.kind === "resolved") {
			expect(consumed.receipt.terminalState).toBe("cancelled")
			expect(consumed.receipt.reason).toBe("SIGTERM")
			// The heavy payload was NOT retained, reported truthfully.
			expect(consumed.receipt.outputRetained).toBe(false)
		}
	})

	/**
	 * A05 / A08 — the REQUIRED OBSERVATION stays SETTLEABLE, and settlement is
	 * IDEMPOTENT. This is the "authorized settlement remains reachable"
	 * invariant: canonical receipt consumption is the reachable settlement path
	 * and it drains the obligation exactly once.
	 */
	it("A05/A08: the cancelled obligation is settleable once, through the canonical receipt path", () => {
		coordinator.registerMarker({ jobId: OWNED_CANCELLED_JOB, sessionId: SESSION_ID, taskId: TASK_ID })
		recordCancelled(coordinator, OWNED_CANCELLED_JOB)
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		// THE REACHABLE SETTLEMENT: the canonical observation of the receipt.
		const first = coordinator.consumeTerminalReceipt({
			jobId: OWNED_CANCELLED_JOB,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(first.kind).toBe("resolved")

		// BARRIER PREDICATE OBSERVABLE: it drains to zero, so the incumbent
		// completion barrier's held-obligation conjunct can be satisfied.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])

		// IDEMPOTENCE: a repeated observation does not re-open or double-count.
		const second = coordinator.consumeTerminalReceipt({
			jobId: OWNED_CANCELLED_JOB,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(second.kind).toBe("not_present")
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
	})

	/**
	 * A09 — OWNER ISOLATION. A foreign owner can neither see nor settle this
	 * owner's obligation, and its drain attempt is refused.
	 */
	it("A09: a foreign owner can neither observe nor settle the obligation", () => {
		coordinator.registerMarker({ jobId: OWNED_CANCELLED_JOB, sessionId: SESSION_ID, taskId: TASK_ID })
		recordCancelled(coordinator, OWNED_CANCELLED_JOB)

		expect(coordinator.unconsumedTerminalCountForOwner("session-foreign", "task-foreign")).toBe(0)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner("session-foreign", "task-foreign")).toEqual([])

		const foreign = coordinator.consumeTerminalReceipt({
			jobId: OWNED_CANCELLED_JOB,
			sessionId: "session-foreign",
			taskId: "task-foreign",
		})
		expect(foreign.kind).toBe("owner_mismatch")
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
	})

	/**
	 * Q' — THE "NEVER REPRESENTED" BOUNDARY.
	 *
	 * A terminal fact for a job the coordinator was NEVER ASKED to observe is
	 * NOT manufactured into an obligation and produces NO receipt. Observation
	 * is REGISTERED at launch, never inferred at terminalization. This is the
	 * candidate explanation for a reported jobId that is absent from the
	 * incident trace: an obligation exists only where the host ADMITTED one.
	 */
	it("A09b: a terminal fact for a never-registered owner is not manufactured into an obligation", () => {
		expect(recordCancelled(coordinator, NEVER_REGISTERED_JOB).kind).toBe("no_obligation")

		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])

		const consumed = coordinator.consumeTerminalReceipt({
			jobId: NEVER_REGISTERED_JOB,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(consumed.kind).toBe("not_present")
	})
})
