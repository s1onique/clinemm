/**
 * ACT-CLINEMM-OPD-03-C3 — E13 and E14: STRICT RESTORE of the durable terminal
 * disposition (I08).
 *
 * E13 (history reopen / restart of a new terminal record): the SAME typed
 * non-success is restored — same disposition, cause and occurrence — never a
 * resumable reclassification and never a fabricated success.
 *
 * E14 (legacy records): an ABSENT record keeps incumbent resume semantics; a
 * PRESENT-but-insufficient or malformed record restores to the conservative
 * `unknown_non_success` — not resumable, no fabricated cause, never success.
 *
 * WHAT IS REAL: the REAL production restore codec
 * `src/sdk/terminal-disposition-restore.ts` (the module the host resume/history
 * reopen path consumes at sdk-task-start-coordinator.ts:765). No mocked codec.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { describe, expect, it } from "vitest"
import {
	RESTORED_TERMINAL_DISPOSITIONS,
	restoredDispositionForbidsResume,
	restoreTerminalDisposition,
	toPersistedTerminalDisposition,
} from "../terminal-disposition-restore"

const RECORD = {
	kind: "terminal_non_success",
	disposition: "blocked",
	cause: "completion_hold_dead_end",
	occurrence: "run-opd03-c3-e13",
	recordedAt: 1_700_000_000_000,
}

describe("ACT-CLINEMM-OPD-03-C3 / E13, E14 — strict restore of the durable terminal disposition", () => {
	it("E13 — a well-formed terminal record restores the SAME typed non-success (no resumable reclassification)", () => {
		const restored = restoreTerminalDisposition(RECORD)
		expect(restored).toBeDefined()
		expect(restored?.kind).toBe("terminal_non_success")
		expect(restored?.kind === "terminal_non_success" ? restored.disposition : null).toBe("blocked")
		expect(restored?.kind === "terminal_non_success" ? restored.cause : null).toBe("completion_hold_dead_end")
		expect(restored?.kind === "terminal_non_success" ? restored.occurrence : null).toBe("run-opd03-c3-e13")

		// The restored record STILL forbids a same-occurrence resume (I07).
		expect(restoredDispositionForbidsResume(restored)).toBe(true)

		// The round trip is LOSSLESS: the restored record re-persists identically.
		expect(toPersistedTerminalDisposition(restored as never)).toEqual(RECORD)
	})

	it("E13 — every closed disposition restores (blocked AND internal_execution_error)", () => {
		for (const disposition of RESTORED_TERMINAL_DISPOSITIONS) {
			const restored = restoreTerminalDisposition({ ...RECORD, disposition })
			expect(restored?.kind, `disposition ${disposition} must restore`).toBe("terminal_non_success")
			expect(restored?.kind === "terminal_non_success" ? restored.disposition : null).toBe(disposition)
			expect(restoredDispositionForbidsResume(restored)).toBe(true)
		}
	})

	it("E14 — an ABSENT durable record keeps incumbent resume semantics (undefined, not resumable-forbidding)", () => {
		// No OPD-03 terminal non-success was ever recorded: success, a genuinely
		// actionable pause and a legacy record keep their incumbent semantics.
		expect(restoreTerminalDisposition(undefined)).toBeUndefined()
		expect(restoreTerminalDisposition(null)).toBeUndefined()
		expect(restoredDispositionForbidsResume(undefined)).toBe(false)
	})

	it("E14 — a PRESENT-but-insufficient/malformed record restores conservatively: NOT resumable, no fabricated cause, never success", () => {
		const broken: unknown[] = [
			42,
			"terminal_non_success",
			{},
			{ ...RECORD, kind: "something_else" },
			{ ...RECORD, disposition: "completed" },
			{ ...RECORD, disposition: "unknown_disposition_from_an_older_build" },
			{ ...RECORD, cause: "" },
			{ ...RECORD, cause: "   " },
			{ ...RECORD, cause: undefined },
			{ ...RECORD, recordedAt: "not-a-number" },
			{ ...RECORD, recordedAt: Number.NaN },
			{ ...RECORD, occurrence: "" },
		]

		for (const raw of broken) {
			const restored = restoreTerminalDisposition(raw)
			// A present-but-broken record is NEVER dropped to `undefined`: dropping
			// it would silently restore incumbent resumability.
			expect(restored, `record ${JSON.stringify(raw)} must not restore to undefined`).toBeDefined()
			expect(restored?.kind).toBe("unknown_non_success")
			// It still forbids the same-occurrence resume …
			expect(restoredDispositionForbidsResume(restored)).toBe(true)
			// … it fabricates NO cause …
			expect(restored?.kind === "unknown_non_success" ? "cause" in restored : true).toBe(false)
			// … and it is NEVER success.
			expect(restored?.kind).not.toBe("terminal_non_success")
		}
	})

	it("E14 — an unknown_non_success record re-persists to NOTHING (a fabricated durable cause is impossible)", () => {
		const restored = restoreTerminalDisposition({ ...RECORD, disposition: "nonsense" })
		expect(restored?.kind).toBe("unknown_non_success")
		expect(toPersistedTerminalDisposition(restored as never)).toBeUndefined()
	})
})
