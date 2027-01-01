/**
 * ACT-CLINEMM-OPD-03-C3 — E10 (coordinator/host level): explicit operator
 * pause/cancel keeps its OWN owner and action behaviour, and the C3 repair
 * does not revive a terminated OPD-03 occurrence.
 *
 * THE INVARIANT (I05, and E10 "Existing owner and action behavior preserved;
 * do not revive the terminated OPD-03 occurrence")
 *
 * The repair made the completion dead end a terminal non-success and removed
 * diagnostic-derived applied-stop authority. It must NOT thereby remove the
 * operator's own authority: an explicit operator cancellation is its OWN
 * positive typed authority, is genuinely ACTIONABLE (the operator may resume),
 * and must be reachable with diagnostics OFF.
 *
 * WHAT IS REAL
 * ------------
 *   - the REAL `TurnStateTracker` commit seam and the REAL host resolver
 *     `resolvePauseCauseForWriter` (the same wiring `SdkController` uses at
 *     `SdkController.ts:3017`);
 *   - the REAL compiled Elm `pause-authority` kernel through the REAL bridge;
 *   - the REAL durable terminal-disposition restore/admission helpers
 *     (`restoreTerminalDisposition` / `restoredDispositionForbidsResume`).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM. No diagnostic record is
 * captured anywhere in this file — the operator authority must not depend on
 * the diagnostic setting (I10).
 */

import { describe, expect, it } from "vitest"
import { MessageIdMinter } from "../message-id-minter"
import { restoredDispositionForbidsResume, restoreTerminalDisposition } from "../terminal-disposition-restore"
import { resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

const SESSION_ID = "session-opd03-c3-e10"
const TASK_ID = "task-opd03-c3-e10"
const OPERATOR_CANCEL_WRITER = "controller-cancel-task"

function makeTracker() {
	const minter = new MessageIdMinter()
	return new TurnStateTracker(minter, (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, SESSION_ID, expectedOccurrence),
	)
}

describe("ACT-CLINEMM-OPD-03-C3 / E10 — the operator's own cancellation authority is conserved", () => {
	it("E10 — an explicit operator cancellation commits its OWN actionable cause, with diagnostics OFF", () => {
		const tracker = makeTracker()
		tracker.setWithWriter("resumable", undefined, {
			writerId: OPERATOR_CANCEL_WRITER as never,
			taskId: TASK_ID,
			epoch: 1,
		})

		const state = tracker.get()
		// The committed phase and the OWNER are the incumbent ones.
		expect(state.phase).toBe("resumable")
		expect(tracker.currentWriterId).toBe(OPERATOR_CANCEL_WRITER)

		// The cause is the operator's OWN authority — not the completion dead
		// end, and not a diagnosis fault.
		expect(state.pauseReason?.cause).toBe("operator_interruption")
		expect(state.pauseReason?.cause).not.toBe("completion_hold_dead_end")
		expect(state.pauseReason?.diagnosis).toEqual({ kind: "caused", cause: "operator_interruption" })
	})

	it("E10 — the operator cancellation is ACTIONABLE (lawful resume), unlike a terminated OPD-03 occurrence", () => {
		const tracker = makeTracker()
		tracker.setWithWriter("resumable", undefined, {
			writerId: OPERATOR_CANCEL_WRITER as never,
			taskId: TASK_ID,
			epoch: 1,
		})
		expect(tracker.get().pauseReason?.cause).toBe("operator_interruption")

		// A genuinely actionable pause carries NO durable terminal disposition,
		// so the incumbent resume admission still admits it (I07 conserves
		// "a deliberate separately authorized new task/occurrence" and the
		// lawful resume of an actionable pause).
		const actionable = restoreTerminalDisposition(undefined)
		expect(restoredDispositionForbidsResume(actionable)).toBe(false)

		// The terminated OPD-03 occurrence, by contrast, forbids a
		// same-occurrence resume.
		const terminated = restoreTerminalDisposition({
			kind: "terminal_non_success",
			disposition: "blocked",
			cause: "completion_hold_dead_end",
			occurrence: "run-opd03-c3-e10",
			recordedAt: 1,
		})
		expect(terminated).toBeDefined()
		expect(restoredDispositionForbidsResume(terminated)).toBe(true)
	})

	it("E10 — the operator authority is a DISTINCT authority from the runtime interruption route", () => {
		// The operator route decides on its writer identity alone.
		const operator = resolvePauseCauseForWriter(OPERATOR_CANCEL_WRITER, SESSION_ID, undefined)
		expect(operator?.cause).toBe("operator_interruption")

		// The runtime interruption writer WITHOUT any applied evidence fails
		// closed to a diagnosis fault — never inheriting the operator cause.
		const runtime = resolvePauseCauseForWriter(
			"session-event-turn-complete-interrupted-resumable",
			SESSION_ID,
			"run-opd03-c3-e10",
		)
		expect(runtime?.cause).toBe("unavailable")
		expect(runtime?.diagnosis?.kind).toBe("integrity_fault")
	})
})
