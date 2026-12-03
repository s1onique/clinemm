/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W4).
 *
 * The SHARED privacy validators for the incident evidence.
 *
 * WHY THIS IS ITS OWN MODULE
 * ---------------------------
 *
 * A phase slot is a VALUE-BEARING field: a caller can put an arbitrary
 * string in it. The phase value must therefore be validated against a
 * CLOSED SET before it becomes durable — not only when the export
 * renders it.
 *
 * The seal (the capture-time copy) and the evidence inventory (the
 * export-time projection) both need that validation. When they each
 * carried their own copy, the two could drift, and a value that the
 * export dropped could still be PERSISTED in the durable snapshot.
 *
 * So the closed set and the validator live HERE, once, and both
 * consumers use it. There is exactly ONE definition of "a legitimate
 * turn phase", and it is applied BEFORE the snapshot is durable.
 */

/**
 * The CLOSED set of legitimate turn phases.
 *
 * A value outside this set is DROPPED, never redacted and never
 * carried: a phase slot can never become a covert channel for
 * free-form text.
 */
export const LEGITIMATE_TURN_PHASES: ReadonlySet<string> = new Set<string>([
	"idle",
	"streaming",
	"awaiting_approval",
	"awaiting_followup",
	"compacting",
	"completed",
	"error",
	"resumable",
])

/**
 * Validate ONE phase value against the closed set.
 *
 * A value outside the closed set is DROPPED (the result is
 * `undefined`), so it never reaches a durable snapshot.
 */
export function safeTurnPhase(value: unknown): string | undefined {
	if (typeof value !== "string") {
		return undefined
	}
	return LEGITIMATE_TURN_PHASES.has(value) ? value : undefined
}

/**
 * Validate a set of phase values against the closed set.
 *
 * The out-of-set values are DROPPED and the surviving ones are
 * reported, so the loss is explicit rather than silent.
 */
export function safeTurnPhases(values: readonly unknown[]): {
	readonly kept: readonly string[]
	readonly droppedCount: number
} {
	const kept: string[] = []
	let droppedCount = 0
	for (const value of values) {
		const safe = safeTurnPhase(value)
		if (safe === undefined) {
			droppedCount++
			continue
		}
		kept.push(safe)
	}
	return { kept, droppedCount }
}
