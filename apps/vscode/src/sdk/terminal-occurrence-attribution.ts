/**
 * ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01 —
 * the BOUNDED, OBSERVATION-ONLY terminal-occurrence attribution projection.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The C8 accepted-owner terminal admission observation records the accepted
 * owner occurrence, the incoming terminal occurrence and the verdict. It did
 * NOT record a bounded terminal REASON at that ingress, nor any evidence about
 * WHICH producer emitted the terminal. This module supplies ONLY that bounded
 * projection, as a pure READ.
 *
 * WHAT IT MAY USE AS EVIDENCE
 * ---------------------------
 * Exactly one incumbent, independently held, occurrence-bound observation: the
 * SDK's retained abnormal-terminal snapshot, read through the EXISTING
 * exact-occurrence join (`getRetainedAppliedStopEvidence` ->
 * `uniqueSnapshotForOccurrence`), which admits the retained record ONLY when
 * exactly ONE snapshot carries that session AND that occurrence as its OWN
 * identity. Zero matches and ambiguous matches both fail closed.
 *
 * WHAT IT NEVER DOES
 * ------------------
 *   - It does NOT infer the producer from the terminal reason, from the event
 *     shape, from timing, from the current owner or from a historical session
 *     association. Chronology is not identity.
 *   - It does NOT fabricate, backfill or normalise a missing identity. An
 *     absent occurrence stays absent and yields an explicit `UNBOUND` linkage.
 *   - It records nothing, adds no recorder, no wire field and no authority.
 *     A diagnostic field can never authorize a terminal transition.
 *   - It keeps the RUNTIME controlled-stop cause (`runtimeStopReasonClass`)
 *     strictly distinct from the LEGACY terminal reason
 *     (`terminalReasonClass`). Neither is derived from the other.
 *
 * Every vocabulary here is FINITE. Unsupported or free-form content is
 * classified as `UNKNOWN` (absent / non-string) or `REASON_REDACTED` (a
 * string outside the recognised closed vocabulary) — the raw value is never
 * recorded.
 */
import { getRetainedAppliedStopEvidence } from "./turn-abort-origin"

/** The bounded terminal event kind observed at the C8 ingress. */
export const TERMINAL_EVENT_KIND_CLASSES = ["done", "UNKNOWN"] as const
export type TerminalEventKindClass = (typeof TERMINAL_EVENT_KIND_CLASSES)[number]

/** The recognised LEGACY terminal reason vocabulary (`AgentFinishReason`). */
export const LEGACY_TERMINAL_REASON_CLASSES = ["completed", "max_iterations", "aborted", "mistake_limit", "error"] as const
export type LegacyTerminalReasonClass = (typeof LEGACY_TERMINAL_REASON_CLASSES)[number] | "UNKNOWN" | "REASON_REDACTED"

/** The recognised RUNTIME terminal status vocabulary (abnormal terminals). */
export const RUNTIME_TERMINAL_STATUS_CLASSES = ["aborted", "failed"] as const
export type RuntimeTerminalStatusClass = (typeof RUNTIME_TERMINAL_STATUS_CLASSES)[number] | "UNKNOWN"

/** The recognised RUNTIME controlled-stop reason vocabulary. */
export const RUNTIME_STOP_REASON_CLASSES = [
	"execution_stagnation_recovery_exhausted",
	"execution_stagnation_recovery_undelivered",
	// ACT-CLINEMM-ESPC-03-C1-C2 (F02) — THE INDEPENDENT
	// RECONNAISSANCE-CONTINUATION-EXHAUSTED CAUSE.
	//
	// The exact-occurrence join classifies the runtime's typed stop reason
	// against this closed vocabulary. Without this member the applied
	// independent cause degrades to UNKNOWN at the occurrence-attribution
	// seam even though the runtime recorded it verbatim.
	"execution_stagnation_reconnaissance_continuation_exhausted",
	"bounded_recovery_exhausted",
	"observation_capacity_exhausted",
	"completion_hold_dead_end",
	"twl_control_plane_bound_exhausted",
	"twl_work_plane_admission_denied",
	"operator_cancellation",
	"unclassified",
] as const
export type RuntimeStopReasonClass = (typeof RUNTIME_STOP_REASON_CLASSES)[number] | "UNKNOWN" | "REASON_REDACTED"

/** The recognised RUNTIME stagnation terminal-outcome vocabulary. */
export const RUNTIME_STAGNATION_OUTCOME_CLASSES = ["requested", "applied", "not_applied"] as const
export type RuntimeStagnationOutcomeClass = (typeof RUNTIME_STAGNATION_OUTCOME_CLASSES)[number] | "UNKNOWN" | "REASON_REDACTED"

/**
 * The bounded producer-origin evidence class.
 *
 * `RUNTIME_TERMINAL_RECORD` is recorded ONLY when an independently held
 * RUNTIME terminal record is bound to the EXACT incoming occurrence. It
 * asserts that the runtime committed a terminal for that exact occurrence; it
 * asserts nothing about any other emitter path and is never used as
 * authority. `UNKNOWN` is recorded otherwise — including for every terminal
 * whose occurrence is ABSENT (there is then no trustworthy linkage at all).
 */
export const TERMINAL_PRODUCER_ORIGIN_CLASSES = ["RUNTIME_TERMINAL_RECORD", "UNKNOWN"] as const
export type TerminalProducerOriginClass = (typeof TERMINAL_PRODUCER_ORIGIN_CLASSES)[number]

/**
 * The bounded producer <-> C8-ingress linkage verdict.
 *
 * `BOUND_EXACT_OCCURRENCE` — exactly one retained runtime terminal record
 * carries this session AND this exact occurrence as its own identity.
 * `UNBOUND` — no such record exists, or the incoming occurrence was absent.
 * An unbound identity is NEVER represented as correlated.
 */
export const TERMINAL_PRODUCER_INGRESS_LINKAGES = ["BOUND_EXACT_OCCURRENCE", "UNBOUND"] as const
export type TerminalProducerIngressLinkage = (typeof TERMINAL_PRODUCER_INGRESS_LINKAGES)[number]

/** The complete bounded attribution projection for ONE admission. */
export interface TerminalOccurrenceAttributionObservation {
	readonly terminalEventKind: TerminalEventKindClass
	readonly terminalReasonClass: LegacyTerminalReasonClass
	readonly terminalProducerOrigin: TerminalProducerOriginClass
	readonly terminalProducerIngressLinkage: TerminalProducerIngressLinkage
	readonly runtimeTerminalStatusClass?: RuntimeTerminalStatusClass
	readonly runtimeStopReasonClass?: RuntimeStopReasonClass
	readonly runtimeStagnationOutcomeClass?: RuntimeStagnationOutcomeClass
}

/** Classify an arbitrary value into the FINITE legacy terminal reason class. */
export function classifyLegacyTerminalReasonClass(reason: unknown): LegacyTerminalReasonClass {
	if (typeof reason !== "string") {
		// Absent / non-string: bounded UNKNOWN. Never coerced, never defaulted.
		return "UNKNOWN"
	}
	if ((LEGACY_TERMINAL_REASON_CLASSES as readonly string[]).includes(reason)) {
		return reason as LegacyTerminalReasonClass
	}
	// A recognised-shape but unrecognised (free-form) value is REDACTED: the
	// raw content is never recorded into the bounded capture.
	return "REASON_REDACTED"
}

/** Classify the ACTUAL terminal event kind observed at the C8 ingress. */
export function classifyTerminalEventKind(event: unknown): TerminalEventKindClass {
	const type = (event as { type?: unknown } | undefined)?.type
	return type === "done" ? "done" : "UNKNOWN"
}

/** Classify one retained token against a FINITE vocabulary; undefined = absent. */
function classifyAgainst(value: unknown, vocabulary: readonly string[]): string | undefined {
	if (value === undefined) {
		return undefined
	}
	if (typeof value !== "string" || value.length === 0) {
		return "UNKNOWN"
	}
	return vocabulary.includes(value) ? value : "REASON_REDACTED"
}

/**
 * Read the BOUNDED terminal-occurrence attribution for ONE C8 admission.
 *
 * PURE READ, failure-isolated: any diagnostic failure degrades to the
 * unattributed/UNBOUND projection and can never affect the runtime.
 */
export function readTerminalOccurrenceAttribution(
	sessionId: string,
	incomingOccurrence: string | undefined,
	terminalEvent: unknown,
): TerminalOccurrenceAttributionObservation {
	const terminalEventKind = classifyTerminalEventKind(terminalEvent)
	const terminalReasonClass = classifyLegacyTerminalReasonClass((terminalEvent as { reason?: unknown } | undefined)?.reason)
	const unbound: TerminalOccurrenceAttributionObservation = {
		terminalEventKind,
		terminalReasonClass,
		terminalProducerOrigin: "UNKNOWN",
		terminalProducerIngressLinkage: "UNBOUND",
	}
	// Conserved absence: no occurrence -> there is NO trustworthy linkage.
	if (incomingOccurrence === undefined || incomingOccurrence.length === 0) {
		return unbound
	}
	try {
		// The EXISTING exact-occurrence join (fail-closed on zero/ambiguous).
		const evidence = getRetainedAppliedStopEvidence(sessionId, incomingOccurrence)
		if (evidence === undefined) {
			return unbound
		}
		const statusClass = classifyAgainst(evidence.terminalStatus, RUNTIME_TERMINAL_STATUS_CLASSES)
		const stopReasonClass = classifyAgainst(evidence.stopReason, RUNTIME_STOP_REASON_CLASSES)
		const stagnationOutcomeClass = classifyAgainst(evidence.stagnationTerminalOutcome, RUNTIME_STAGNATION_OUTCOME_CLASSES)
		return {
			terminalEventKind,
			terminalReasonClass,
			terminalProducerOrigin: "RUNTIME_TERMINAL_RECORD",
			terminalProducerIngressLinkage: "BOUND_EXACT_OCCURRENCE",
			...(statusClass !== undefined ? { runtimeTerminalStatusClass: statusClass as RuntimeTerminalStatusClass } : {}),
			...(stopReasonClass !== undefined ? { runtimeStopReasonClass: stopReasonClass as RuntimeStopReasonClass } : {}),
			...(stagnationOutcomeClass !== undefined
				? { runtimeStagnationOutcomeClass: stagnationOutcomeClass as RuntimeStagnationOutcomeClass }
				: {}),
		}
	} catch {
		// Failure isolation: a diagnostic read must never affect the runtime.
		return unbound
	}
}
