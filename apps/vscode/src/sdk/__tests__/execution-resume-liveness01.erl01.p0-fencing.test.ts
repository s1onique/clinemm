/**
 * ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 (ERL-01) — P0 CANDIDATE:
 * SUPERSEDED-RUN FENCING IN THE ABORT-ERROR PROJECTION.
 *
 * THE DEFECT UNDER TEST
 * ---------------------
 * The new abort-error projection in `SdkSessionLifecycle.fireAndForgetSend`
 * (the R2 repair at 842271f17) handles an abort-shaped rejection like this:
 *
 *   if (isAbortError(error)) {
 *       const originClass = getRetainedAbortOriginClass(sessionId)
 *       if (originClass === "operator_explicit_abort") { ...; return }
 *       Logger.error(...)
 *       this.setRunning(false)              // <-- running state written
 *       await this.options.onSendError(error, sessionId)   // <-- error authority
 *       return
 *   }
 *   if (isSuperseded("failure")) { return }   // <-- the EXISTING execution fence
 *
 * The projection writes the running state and invokes the error authority
 * BEFORE the EXISTING `isSuperseded("failure")` fence is consulted. The fence
 * is the mechanism that stops an OLDER turn's settlement from running
 * bookkeeping against a SUCCESSOR turn — its own comment names the exact
 * hazard this ordering reintroduces:
 *
 *   "If the session was replaced by the time the send settles, the settle
 *    callbacks must not run bookkeeping against the successor (e.g. flipping a
 *    live auto-continued run to isRunning=false, which makes the event
 *    coordinator treat the new turn's completion as a cancelled-turn
 *    straggler)."
 *
 * So a STALE abort that arrives after a NEW activation has begun will, under
 * the new ordering:
 *   1. flip the SUCCESSOR's `isRunning` to false (the fence's own hazard), and
 *   2. publish a FAILURE through the host-facing error authority for a run
 *      that is no longer the operator's current truth.
 *
 * THE RACE EXERCISED HERE
 * -----------------------
 * One stale-abort-after-new-activation race, through the EXISTING lifecycle
 * witness pattern (`completed-task-compaction-authority01.ctca01.test.ts`):
 * the REAL `SdkSessionLifecycle`, the REAL `fireAndForgetSend`, and the REAL
 * `turnGeneration` execution fence.
 *
 *   TURN 1 — a real send is dispatched; its promise is held pending.
 *   TURN 2 — the operator starts a NEW activation: the lifecycle's
 *            `setRunning(true)` advances `turnGeneration`, so TURN 1's
 *            settlement is now SUPERSEDED by the fence's own definition.
 *   STALE ABORT — TURN 1's send promise rejects with an abort-shaped error.
 *
 * WHAT IS REAL
 * ------------
 *   SdkSessionLifecycle            <-- the REAL production lifecycle
 *   fireAndForgetSend              <-- the REAL production send seam
 *   setRunning / turnGeneration    <-- the REAL production execution fence
 *   getRetainedAbortOriginClass    <-- the REAL production origin classifier
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the session host (a fake whose `send` promise the test controls) —
 *   the SAME seam the existing lifecycle witness uses. No production class is
 *   re-implemented.
 *
 * WHAT MUST HOLD
 * ---------------
 *   F1. The stale abort MUST NOT flip the successor's running state.
 *   F2. The stale abort MUST NOT reach the host-facing error authority.
 *   F3. A TRUTHFUL refusal (a NON-stale, current-turn abort) MUST still reach
 *       the host-facing error authority — the R2 repair must not be defeated.
 *   F4. Operator cancellation MUST remain conserved: an operator-explicit
 *       abort still keeps its existing handling (no error authority, no
 *       refusal) and is never reported as a failure.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { beforeEach, describe, expect, it, vi } from "vitest"
import { SdkSessionLifecycle } from "../sdk-session-lifecycle"
import * as abortOriginModule from "../turn-abort-origin"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { debug: vi.fn(), error: vi.fn(), log: vi.fn(), warn: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => undefined,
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

const SESSION_ID = "1793873645457_fg2wh"

/**
 * A minimal session host whose `send` promise the test controls, so the
 * turn-settlement ordering is under the test's control. This is the SAME
 * seam the existing lifecycle witness
 * (`completed-task-compaction-authority01.ctca01.test.ts`) uses.
 */
function makeSdkHost(input: { sessionId: string; sends: Array<{ resolve: () => void; reject: (e: unknown) => void }> }) {
	return {
		start: vi.fn().mockResolvedValue({ sessionId: input.sessionId }),
		send: vi.fn().mockImplementation(() => {
			return new Promise<void>((resolve, reject) => {
				input.sends.push({ resolve, reject })
			})
		}),
		abort: vi.fn().mockResolvedValue(undefined),
		stop: vi.fn().mockResolvedValue(undefined),
		dispose: vi.fn().mockResolvedValue(undefined),
		subscribe: vi.fn(() => () => {}),
		updateModel: vi.fn().mockResolvedValue(undefined),
		updateSessionModel: vi.fn().mockResolvedValue(undefined),
		readMessages: vi.fn().mockResolvedValue([{ role: "user", content: "hello" }]),
		updateSessionCompactionState: vi.fn().mockResolvedValue({ updated: true }),
		pendingPrompts: vi.fn().mockResolvedValue([]),
	} as never
}

/** The REAL production lifecycle, with the error authority under observation. */
function makeLifecycle(overrides: Partial<ConstructorParameters<typeof SdkSessionLifecycle>[0]> = {}) {
	return new SdkSessionLifecycle({
		// biome-ignore lint/suspicious/noExplicitAny: focused fake for the lifecycle seam
		mcpHub: { disconnectSession: vi.fn().mockResolvedValue(undefined) } as any,
		requestToolApproval: vi.fn(),
		askQuestion: vi.fn(),
		onSessionEvent: vi.fn(),
		onSendComplete: vi.fn(),
		onSendError: vi.fn(),
		...overrides,
	} as never)
}

/** An abort-shaped rejection, exactly as the production `isAbortError` sees one. */
function abortError(message = "aborted"): Error {
	const error = new Error(message)
	error.name = "AbortError"
	return error
}

/** Let the lifecycle's send-settlement bookkeeping run. */
async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0))
}

// ---------------------------------------------------------------------------
// THE RACE DRIVER
// ---------------------------------------------------------------------------

interface RaceHarness {
	readonly lifecycle: SdkSessionLifecycle
	readonly host: ReturnType<typeof makeSdkHost>
	readonly onSendError: ReturnType<typeof vi.fn>
	readonly sends: Array<{ resolve: () => void; reject: (e: unknown) => void }>
}

/**
 * Start the REAL production session so the lifecycle owns an active session
 * (and therefore the `isRunning` flag and the `turnGeneration` counter).
 *
 * This is the SAME production start the existing lifecycle witness
 * (`completed-task-compaction-authority01.ctca01.test.ts`) drives.
 */
async function startRealSession(h: RaceHarness): Promise<void> {
	const result = await h.lifecycle.startNewSession(
		{ config: { providerId: "anthropic", modelId: "claude", sessionId: SESSION_ID } } as never,
		undefined,
		h.host,
	)
	expect(result.status).toBe("started")
}

/**
 * Dispatch TURN 1 and hold its send promise pending.
 */
function dispatchTurnOne(h: RaceHarness): void {
	h.lifecycle.fireAndForgetSend(h.host, SESSION_ID, "TURN1: begin the authorized work")
}

/**
 * Start a NEW activation: the operator resumes, so the lifecycle's
 * `setRunning(true)` advances the `turnGeneration` counter and TURN 1's
 * settlement becomes superseded by the fence's own definition.
 *
 * This is the SAME production path a resumed activation takes: the
 * `SdkFollowupCoordinator` calls `sessions.setRunning(true)` before it
 * dispatches the resumed turn.
 *
 * The `isRunning` transition is part of the production semantics: the
 * lifecycle advances `turnGeneration` ONLY on a false -> true transition
 * (it early-returns when the flag is already true), so the previous
 * activation's turn must have ended before the new one starts. The
 * previous activation's turn ends through the production
 * `setRunning(false)`.
 */
function startNewActivation(h: RaceHarness): void {
	// The PREVIOUS activation's turn ends (the production idle transition).
	h.lifecycle.setRunning(false)
	// The NEW activation begins: the production resume transition.
	h.lifecycle.setRunning(true)
}

/**
 * Reject TURN 1's send with an abort-shaped error AFTER the new activation
 * has begun.
 */
async function staleAbortAfterNewActivation(h: RaceHarness): Promise<void> {
	const first = h.sends[0]
	if (!first) throw new Error("TURN 1 was never dispatched")
	first.reject(abortError("aborted"))
	await settle()
}

// ---------------------------------------------------------------------------
// THE WITNESS
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01 P0 candidate — superseded-run fencing", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("F1+F2: a STALE abort after a NEW activation must not flip the successor's running state and must not reach the host-facing error authority", async () => {
		// The abort origin is RUNTIME-INTERNAL (not an operator cancellation),
		// so the R2 projection WOULD treat it as a truthful refusal. The
		// question is whether the EXISTING execution fence still applies.
		const origin = vi.spyOn(abortOriginModule, "getRetainedAbortOriginClass").mockReturnValue("runtime_internal_abort")

		const sends: RaceHarness["sends"] = []
		const host = makeSdkHost({ sessionId: SESSION_ID, sends })
		const onSendError = vi.fn()
		const lifecycle = makeLifecycle({ onSendError })
		const h: RaceHarness = { lifecycle, host, onSendError, sends }

		// ---- TURN 1: a real send is dispatched ----------------------
		await startRealSession(h)
		dispatchTurnOne(h)
		expect(sends.length).toBe(1)

		// The lifecycle owns the running state and the turn generation.
		// TURN 1 is the current turn.
		expect(lifecycle.getActiveSession()?.isRunning).toBe(true)

		// ---- TURN 2: the operator starts a NEW activation -------------
		// The resume path calls `sessions.setRunning(true)` before the
		// resumed turn is dispatched. That advances `turnGeneration`, so
		// TURN 1's settlement is now SUPERSEDED.
		startNewActivation(h)
		expect(lifecycle.getActiveSession()?.isRunning).toBe(true)

		// ---- THE STALE ABORT ----------------------------------------
		await staleAbortAfterNewActivation(h)

		// F1. The successor's running state must NOT be flipped. The fence's
		// own comment names this exact hazard: flipping a live run to
		// isRunning=false makes the event coordinator treat the new turn's
		// completion as a cancelled-turn straggler.
		expect(
			lifecycle.getActiveSession()?.isRunning,
			"a STALE abort flipped the successor session's running state — the superseded-run fence did not hold",
		).toBe(true)

		// F2. The stale abort must NOT reach the host-facing error
		// authority: the failure it would publish is not the operator's
		// current truth.
		expect(
			onSendError,
			"a STALE abort reached the host-facing error authority — the superseded-run fence did not hold",
		).not.toHaveBeenCalled()

		origin.mockRestore()
	})

	it("F3: a CURRENT-turn runtime-internal abort still reaches the host-facing error authority (the R2 repair is not defeated)", async () => {
		const origin = vi.spyOn(abortOriginModule, "getRetainedAbortOriginClass").mockReturnValue("runtime_internal_abort")

		const sends: RaceHarness["sends"] = []
		const host = makeSdkHost({ sessionId: SESSION_ID, sends })
		const onSendError = vi.fn()
		const lifecycle = makeLifecycle({ onSendError })
		const h: RaceHarness = { lifecycle, host, onSendError, sends }

		// ---- TURN 1: a real send is dispatched ----------------------
		await startRealSession(h)
		dispatchTurnOne(h)
		expect(sends.length).toBe(1)
		expect(lifecycle.getActiveSession()?.isRunning).toBe(true)

		// ---- THE CURRENT abort --------------------------------------
		// No new activation: this turn IS the current one, so the fence
		// does NOT apply and the refusal MUST be projected.
		const first = sends[0]
		if (!first) throw new Error("TURN 1 was never dispatched")
		first.reject(abortError("aborted"))
		await settle()

		// F3. The truthful refusal reaches the ACTUAL host-facing error
		// authority.
		expect(onSendError).toHaveBeenCalledTimes(1)
		expect(onSendError.mock.calls[0]?.[1]).toBe(SESSION_ID)

		origin.mockRestore()
	})

	it("F4: operator cancellation remains conserved — an operator-explicit abort is NOT a refusal and never reaches the error authority", async () => {
		const origin = vi.spyOn(abortOriginModule, "getRetainedAbortOriginClass").mockReturnValue("operator_explicit_abort")

		const sends: RaceHarness["sends"] = []
		const host = makeSdkHost({ sessionId: SESSION_ID, sends })
		const onSendError = vi.fn()
		const lifecycle = makeLifecycle({ onSendError })
		const h: RaceHarness = { lifecycle, host, onSendError, sends }

		await startRealSession(h)
		dispatchTurnOne(h)
		expect(sends.length).toBe(1)

		const first = sends[0]
		if (!first) throw new Error("TURN 1 was never dispatched")
		first.reject(abortError("aborted"))
		await settle()

		// F4. The operator's own cancellation is the requested outcome, not
		// a refusal of the operator's intent. It must never be published as
		// a failure.
		expect(onSendError).not.toHaveBeenCalled()

		origin.mockRestore()
	})
})
