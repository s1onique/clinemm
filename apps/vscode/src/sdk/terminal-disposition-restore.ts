/**
 * ACT-CLINEMM-OPD-03-C3 — W2c: STRICT RESTORE of the durable terminal
 * disposition (I08, E13/E14).
 *
 * WHY THIS EXISTS
 * ---------------
 * The committed turn phase is process-local, so a host Resume / history reopen
 * after a restart must reconstruct the task's terminal disposition from the
 * PERSISTED record. That record is UNTRUSTED input: it comes off disk, may have
 * been written by an older build, and may be corrupted.
 *
 * The incumbent guard tests `terminalDisposition.kind === "terminal_non_success"`
 * — a LOOSE check. A corrupted record whose `kind` is intact but whose
 * `disposition` is an unknown value (or whose `cause` is missing) would pass
 * that check and let the host LAUNCH a new execution quantum for an occurrence
 * whose lifecycle is already terminal. That is an I07 hole.
 *
 * So the restore path decodes STRICTLY and FAILS CLOSED:
 *
 *  - a well-formed record restores the SAME typed non-success it was written
 *    with (same disposition, cause and occurrence) — never a resumable
 *    reclassification, never a fabricated success;
 *  - a record that is PRESENT but malformed / insufficient restores to the
 *    conservative `unknown_non_success` representation: it is still NOT
 *    resumable, it does NOT fabricate a cause, and it does NOT become success;
 *  - an ABSENT record restores to `undefined` — meaning "no OPD-03 terminal
 *    non-success was ever recorded", which is the lawful case for success, a
 *    genuinely actionable pause and a legacy record. Those keep their incumbent
 *    resume semantics UNCHANGED.
 *
 * NOTHING here grants action: the restore only classifies. It never launches,
 * never resumes and never asserts success.
 */

import type { PersistedTerminalDisposition } from "@shared/HistoryItem"

/** The closed set of dispositions a restored terminal record may carry. */
export const RESTORED_TERMINAL_DISPOSITIONS = ["blocked", "internal_execution_error"] as const

export type RestoredTerminalDispositionKind = (typeof RESTORED_TERMINAL_DISPOSITIONS)[number]

/**
 * The restore result. `undefined` (the absent case) is NOT represented here —
 * it is the plain `undefined` return of `restoreTerminalDisposition`.
 */
export type RestoredTerminalDisposition =
	| {
			/**
			 * A positively sufficient durable record: the same typed non-success
			 * that was committed, restored without loss.
			 */
			kind: "terminal_non_success"
			disposition: RestoredTerminalDispositionKind
			cause: string
			occurrence?: string
			recordedAt: number
	  }
	| {
			/**
			 * A durable record EXISTS but its evidence is insufficient or
			 * malformed. Per I08 this MUST NOT become success, MUST NOT be
			 * resumable and MUST NOT fabricate a terminal cause — it is an
			 * honest "non-success, unknown detail" restore.
			 */
			kind: "unknown_non_success"
			/** What was wrong with the persisted record (diagnostic only). */
			reason: "malformed_disposition" | "missing_cause" | "malformed_recorded_at"
	  }

/** True when the restored disposition forbids a same-occurrence resume. */
export function restoredDispositionForbidsResume(restored: RestoredTerminalDisposition | undefined): boolean {
	return restored !== undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null
}

/**
 * Strictly decode a persisted `terminalDisposition`.
 *
 * Returns `undefined` when there is NO durable record at all (the lawful
 * "nothing terminal was recorded" case). Any present-but-broken record returns
 * the conservative `unknown_non_success` representation rather than
 * `undefined` — dropping it would silently restore incumbent resumability.
 */
export function restoreTerminalDisposition(raw: unknown): RestoredTerminalDisposition | undefined {
	if (raw === undefined || raw === null) {
		return undefined
	}
	if (!isRecord(raw)) {
		return { kind: "unknown_non_success", reason: "malformed_disposition" }
	}
	// The discriminator itself must be the one closed value we persist.
	if (raw.kind !== "terminal_non_success") {
		return { kind: "unknown_non_success", reason: "malformed_disposition" }
	}
	const disposition = raw.disposition
	if (typeof disposition !== "string" || !RESTORED_TERMINAL_DISPOSITIONS.includes(disposition as never)) {
		return { kind: "unknown_non_success", reason: "malformed_disposition" }
	}
	const cause = raw.cause
	if (typeof cause !== "string" || cause.trim() === "") {
		return { kind: "unknown_non_success", reason: "missing_cause" }
	}
	const recordedAt = raw.recordedAt
	if (typeof recordedAt !== "number" || !Number.isFinite(recordedAt)) {
		return { kind: "unknown_non_success", reason: "malformed_recorded_at" }
	}
	const occurrence = raw.occurrence
	if (occurrence !== undefined && (typeof occurrence !== "string" || occurrence.trim() === "")) {
		return { kind: "unknown_non_success", reason: "malformed_disposition" }
	}
	return {
		kind: "terminal_non_success",
		disposition: disposition as RestoredTerminalDispositionKind,
		cause,
		...(occurrence !== undefined ? { occurrence } : {}),
		recordedAt,
	}
}

/**
 * The exact durable record a live terminal commit would have written, restored
 * back into the persisted shape. Used to prove the round trip is lossless.
 */
export function toPersistedTerminalDisposition(restored: RestoredTerminalDisposition): PersistedTerminalDisposition | undefined {
	if (restored.kind !== "terminal_non_success") {
		return undefined
	}
	return {
		kind: "terminal_non_success",
		disposition: restored.disposition,
		cause: restored.cause,
		...(restored.occurrence !== undefined ? { occurrence: restored.occurrence } : {}),
		recordedAt: restored.recordedAt,
	}
}
