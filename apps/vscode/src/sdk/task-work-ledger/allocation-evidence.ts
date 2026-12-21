/**
 * ACT-CLINEMM-TEL-03-TWL-ALLOCATION-INTEGRATION-01.
 *
 * The CANONICAL, privacy-safe TWL allocation evidence.
 *
 * WHAT THIS IS
 * ------------
 * One bounded, self-describing record that states what the ledger's
 * allocation accounting was at a capture boundary:
 *
 *   - the COMMITTED ledger revision the record was projected from,
 *   - the per-item charged rounds, expiries, renewals and explicit yields,
 *   - the allocation COVERAGE (tracked / partial / unavailable),
 *   - the existing terminal telemetry projection,
 *   - the RUNTIME ownerless rounds and delivery observations, and
 *   - the runtime observation WINDOW.
 *
 * WHY IT LIVES HERE
 * ------------------
 * Every counter in this record comes from the CANONICAL TWL projection
 * (`projectTerminalTelemetry`). Nothing here re-aggregates a counter: a
 * consumer of this record can never disagree with the ledger about how
 * many rounds were charged or how many quanta expired.
 *
 * UNAVAILABLE IS NOT ZERO
 * -----------------------
 * A ledger whose durable state predates the allocation counters has an
 * UNKNOWN allocation history. That history is reported as `null` with the
 * coverage `unavailable` — never as a zero.
 *
 * The runtime observations are a DIFFERENT namespace from the committed
 * accounting: they are host-side execution observations, not ledger state,
 * and they are never folded into the committed counters.
 */

import type { TWLCommittedDecomposition } from "./committed-decomposition"
import type { AttemptEconomicsEvidence } from "./dispatch-attribution"
import { exactUtf8ByteLength, type TwlEvolutionTimelineResult, type TwlEvolutionTimelineWindow } from "./evolution-timeline"
import type { TWLTerminalTelemetry, TWLTerminalTelemetryAllocationBreakdown } from "./terminal-telemetry-projection"

/**
 * The RUNTIME observations of one binding lifetime.
 *
 * These are deliberately kept distinct from the committed accounting: an
 * ownerless round is charged to nobody and accounted to nobody.
 */
export interface TwlAllocationEvidenceRuntimeObservations {
	/** The UNIQUE ownerless rounds observed while no item owned the quantum. */
	readonly ownerlessRounds: number
	/** The DELIVERIES the host saw, including a repeated delivery. */
	readonly ownerlessRoundObservations: number
	/**
	 * The SCOPE of both numbers: this BINDING's lifetime.
	 *
	 * They are host-local, in-memory counters. They are not a task-lifetime
	 * count and must never be presented as one.
	 */
	readonly window: "binding_lifetime"
}

/**
 * The COMMITTED ledger accounting bound to a capture boundary.
 */
export interface TwlAllocationEvidenceCommitted {
	/** The committed ledger revision this record was projected from. */
	readonly ledgerRevision: number
	/** The committed ledger schema version. */
	readonly ledgerSchemaVersion: number
	/** The allocation COVERAGE: tracked / partial / unavailable. */
	readonly coverage: "tracked" | "partial" | "unavailable"
	/** The committed expiries, or `null` when the coverage is unknown. */
	readonly expiries: number | null
	/** The committed same-item renewals, or `null` when the coverage is unknown. */
	readonly renewals: number | null
	/** The EXPLICIT yields (a different namespace from the expiries). */
	readonly yields: number
	/** The total committed charged rounds. */
	readonly chargedRounds: number
	/** The per-item allocation breakdown. */
	readonly breakdown: TWLTerminalTelemetryAllocationBreakdown
	/** Whether the ledger reached a truthful terminal completion. */
	readonly successfulCompletion: boolean
}

/**
 * The terminal telemetry projection, as the operator-facing footer.
 *
 * It is the EXISTING diagnostic representation of the ledger, carried
 * verbatim: the evidence never re-renders it.
 */
export interface TwlAllocationEvidenceTerminalTelemetry {
	readonly markdown: string
	readonly runtimeOutcome: string
	readonly availability: "available" | "unavailable"
}

/**
 * The identity the evidence is bound to.
 *
 * It is the LEDGER's OWN identity, taken from the committed snapshot. The
 * consumer compares it against its subject and computes the scope itself: the
 * recorder never widens a scope, and a mismatch is reported rather than
 * resolved.
 */
export interface TwlAllocationEvidenceIdentity {
	/** The TWL session the ledger belongs to. */
	readonly sessionId: string
	/** The task the ledger records. */
	readonly taskId: string
}

/**
 * ONE TWL allocation evidence record.
 *
 * It is the value the Flight Recorder inventory carries as the
 * `twl_allocation_telemetry` source.
 */
export interface TwlAllocationEvidence {
	readonly schemaVersion: number
	/** The capture boundary the record was taken at. */
	readonly capturedAt: string
	readonly identity: TwlAllocationEvidenceIdentity
	/** The committed accounting, or `null` when it could not be established. */
	readonly committed: TwlAllocationEvidenceCommitted | null
	/**
	 * WHY the committed accounting could not be established, when it could
	 * not.
	 *
	 * An explicit reason is always present when `committed` is `null`: an
	 * unknown allocation history is never reported as a zero.
	 */
	readonly committedUnavailableReason?: string
	/** The existing terminal telemetry projection. */
	readonly terminalTelemetry: TwlAllocationEvidenceTerminalTelemetry
	/** The runtime observations, or `null` when they are unavailable. */
	readonly runtimeObservations: TwlAllocationEvidenceRuntimeObservations | null
	/**
	 * Why the runtime observations are unavailable, when they are.
	 *
	 * An explicit reason is always present when the observations are
	 * absent: an unknown observation window is never reported as zero.
	 */
	readonly runtimeObservationsUnavailableReason?: string
	/**
	 * The known caveat of the ownerless-round classification, carried
	 * forward with the evidence.
	 *
	 * A round that was charged to an item is NEVER ownerless, even when it
	 * is replayed after the quantum it charged expired: ownership is a
	 * property of the round's ORIGINAL execution. The counts are host-side
	 * observations over the binding's lifetime, never committed accounting.
	 */
	readonly ownerlessRoundClassificationCaveat: string
	/**
	 * ACT-CLINEMM-TDP-01 — the COMMITTED DECOMPOSITION projection of the SAME
	 * immutable snapshot this record was captured from.
	 *
	 * It is OPTIONAL for backward compatibility: a v1 record (and any caller
	 * that supplies no snapshot) carries no decomposition at all. When the
	 * snapshot was unavailable, or the projection failed, this member is
	 * `null` and `committedDecompositionUnavailableReason` states WHY — an
	 * unavailable graph is never an empty graph.
	 */
	readonly committedDecomposition?: TWLCommittedDecomposition | null
	/** Why the committed decomposition is absent, when it is. */
	readonly committedDecompositionUnavailableReason?: string
	/**
	 * ACT-CLINEMM-TDP-02-C1/C2 — the bounded committed-evolution timeline window
	 * of the SAME immutable snapshot this record was captured from, or `null`
	 * when no representable timeline exists. A typed unavailable result is NEVER
	 * carried verbatim: it is translated to `null` with a bounded, allowlisted
	 * `evolutionTimelineUnavailableReason`, so a diagnostic object (with its
	 * scope or arbitrary fields) can never be emitted as a timeline subrecord.
	 */
	readonly evolutionTimeline?: TwlEvolutionTimelineWindow | null
	/** Why the evolution timeline is absent, when it is (legacy/older records). */
	readonly evolutionTimelineUnavailableReason?: string
	/**
	 * ACT-CLINEMM-TDP-03-C5 — the OPTIONAL, versioned attempt-basis economics
	 * subrecord (certified physical-attempt usage attributed to the immutable
	 * original logical dispatch owner).
	 *
	 * It is OPTIONAL for backward compatibility: a v1/v2/v3 record (or a
	 * capture where no dispatch-attribution observation existed) carries none,
	 * and `attemptEconomicsUnavailableReason` states WHY — an unavailable
	 * attempt accounting is NEVER an empty or zero accounting record.
	 */
	readonly attemptEconomics?: AttemptEconomicsEvidence | null
	/** Why the attempt economics subrecord is absent, when it is. */
	readonly attemptEconomicsUnavailableReason?: string
}

/**
 * The evidence schema version.
 *
 * v2 (ACT-CLINEMM-TDP-01-COMMITTED-DECOMPOSITION-EVIDENCE-01) adds the
 * OPTIONAL `committedDecomposition` member: a versioned, bounded, structural
 * projection of the SAME immutable committed snapshot the record was already
 * captured from. A v1 record remains READABLE: it simply carries no
 * `committedDecomposition`, and consumers treat its decomposition coverage as
 * `unavailable` rather than as an empty graph.
 */
export const TWL_ALLOCATION_EVIDENCE_SCHEMA_VERSION = 4

/**
 * ACT-CLINEMM-TDP-03-C5 — the schema that added the OPTIONAL, versioned
 * `attemptEconomics` member (the certified physical-attempt usage accounting,
 * attributed to the immutable original logical dispatch owner). A v1/v2/v3
 * record remains READABLE: it carries no `attemptEconomics`, and a consumer
 * treats that coverage as `unavailable` rather than as an empty or zero
 * accounting record.
 */
export const TWL_ALLOCATION_EVIDENCE_V3_SCHEMA_VERSION = 3

/** The legacy schema version that predates the committed decomposition. */
export const TWL_ALLOCATION_EVIDENCE_LEGACY_SCHEMA_VERSION = 1

/** The schema version that carried the committed decomposition but no timeline. */
export const TWL_ALLOCATION_EVIDENCE_V2_SCHEMA_VERSION = 2

/**
 * The bounded, allowlisted reasons recorded when the attempt-economics
 * subrecord is ABSENT from a capture boundary. A raw internal reason is never
 * echoed into the incident record.
 */
export const TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_NO_OBSERVATION =
	"no dispatch-attribution observation existed for this session at the capture boundary, so no attempt-basis economics was emitted"
/**
 * ACT-CLINEMM-TDP-03-C5 — the WHOLE-SUBRECORD UTF-8 byte budget for the
 * attempt-economics member. It covers the envelope, counts, omissions, scope,
 * reasons and optional fields.
 */
export const TWL_ATTEMPT_ECONOMICS_EXPORT_BUDGET = 8192
export const TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_BUDGET =
	"the attempt-economics subrecord could not fit its minimum UTF-8 byte envelope at the capture boundary, so no attempt-basis economics was emitted"
export const TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_PROJECTION_FAILED =
	"the attempt-economics projection failed at the capture boundary; no attempt-basis economics was emitted rather than a fabricated one"
export const TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_CUT =
	"the retained attempt-economics record was frozen at a different committed cut than the captured snapshot, so it was rejected as unavailable"
/**
 * ACT-CLINEMM-TDP-03-C7 (S2) — the AUTHORITATIVE FULL SCOPE of the capture did
 * not match the retained attempt-economics provenance: the live binding scope
 * has no matching observation, or the retained record was frozen for a
 * different task/epoch. Equal numeric revisions are NOT identity.
 */
export const TWL_ATTEMPT_ECONOMICS_UNAVAILABLE_SCOPE =
	"the capture's authoritative full scope (task and observation epoch) does not match any attempt-economics observation at this boundary, so no attempt-basis economics was emitted"

/**
 * The reason recorded when an older (pre-v3) record carries no timeline, or no
 * representable timeline could be produced at the capture boundary.
 */
export const TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE =
	"no evolution timeline subrecord was captured at the boundary: an older record carries none, or the minimum timeline envelope did not fit its byte budget"

/**
 * ACT-CLINEMM-TDP-02-C2 (R01/R06) — the BOUNDED, allowlisted reasons recorded
 * when a typed unavailable timeline result is translated to an absent subrecord.
 * An arbitrary diagnostic reason is NEVER copied into the incident record.
 */
export const TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET =
	"the evolution timeline could not fit its minimum UTF-8 byte envelope at the capture boundary, so no timeline subrecord was emitted"
export const TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_SNAPSHOT =
	"no immutable ledger snapshot was available at the capture boundary, so no evolution timeline could be frozen"
export const TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_CUT =
	"the captured snapshot cut did not match the observed committed timeline, so the timeline was rejected as unavailable"
export const TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_FREEZE_FAILED =
	"the evolution timeline freeze failed at the capture boundary; no timeline subrecord was emitted rather than a fabricated one"

/**
 * Map an internal timeline unavailability reason to a FIXED, allowlisted
 * evidence reason. Unknown reasons collapse to the generic safe reason; the
 * raw reason is never echoed.
 */
export function twlAllocationTimelineUnavailableReason(reason: string): string {
	switch (reason) {
		case "export_budget_exceeds_minimum_envelope":
			return TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET
		case "snapshot_unavailable":
			return TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_SNAPSHOT
		case "snapshot_cut_mismatch":
			return TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_CUT
		case "freeze_failed":
			return TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_FREEZE_FAILED
		default:
			return TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE
	}
}

/**
 * The reason recorded when the committed decomposition could not be projected.
 *
 * An unavailable decomposition is an EXPLICIT absence with a reason, never an
 * empty graph.
 */
export const TWL_ALLOCATION_EVIDENCE_DECOMPOSITION_UNAVAILABLE =
	"no committed ledger snapshot was available at the capture boundary, so no committed decomposition could be projected"

/**
 * The reason recorded when the decomposition projection itself failed.
 */
export const TWL_ALLOCATION_EVIDENCE_DECOMPOSITION_PROJECTION_FAILED =
	"the committed decomposition projection failed at the capture boundary; no graph was emitted rather than a fabricated one"

/**
 * The ownerless-round classification caveat, stated once.
 */
export const TWL_ALLOCATION_EVIDENCE_OWNERLESS_CAVEAT =
	"ownerless rounds are HOST-SIDE execution observations over the binding lifetime, not committed ledger accounting: a round that was charged to an item is never ownerless even when replayed after its quantum expired"

/**
 * The reason recorded when no live binding exists for the session.
 */
export const TWL_ALLOCATION_EVIDENCE_RUNTIME_UNAVAILABLE_NO_BINDING =
	"the TWL binding for this session was not live at the capture boundary, so no runtime observation window exists"

/**
 * ACT-CLINEMM-TEL-03 (F1) — WHY no allocation evidence was captured.
 *
 * THE ABSENCE OF A RETAINED SNAPSHOT IS NOT A DISABLEMENT.
 *
 * A subject with no captured allocation evidence has ONE of two very
 * different situations, and the two must never be collapsed:
 *
 *   - the Task Work Ledger was POSITIVELY established as disabled for this
 *     subject (an established, session-bound execution decision that turned
 *     the ledger off), or
 *   - the ledger's committed state was simply NOT OBSERVED at the capture
 *     boundary — the binding was never attached, the snapshot was evicted
 *     from the bounded retention, or the subject carried no identity that
 *     could resolve a ledger at all.
 *
 * ONLY the first is a DISABLED verdict. The second is an UNAVAILABILITY: the
 * evidence does not exist, but nothing was established about whether the
 * ledger was on or off.
 */
export type TwlAllocationAbsenceKind = "POSITIVELY_DISABLED" | "ENABLED_NO_EVENTS" | "UNOBSERVED"

/**
 * The explicit statement of WHY no allocation evidence was captured.
 */
export interface TwlAllocationAbsence {
	readonly kind: TwlAllocationAbsenceKind
	/** The human-readable reason, stated in full. */
	readonly reason: string
}

/**
 * The reason recorded when the ledger was POSITIVELY established as off.
 */
export const TWL_ALLOCATION_ABSENCE_POSITIVELY_DISABLED =
	"the Task Work Ledger was positively established as disabled for this subject, so no allocation telemetry exists"

/**
 * The reason recorded when the subject carried no identity that could
 * resolve a ledger.
 */
export const TWL_ALLOCATION_ABSENCE_NO_SUBJECT_IDENTITY =
	"the incident subject carries no task identity, so no Task Work Ledger could be located and no allocation telemetry was captured"

/**
 * The reason recorded when the ledger's state was simply not observed.
 */
export const TWL_ALLOCATION_ABSENCE_UNOBSERVED =
	"no Task Work Ledger snapshot was observed for this subject at the capture boundary; the absence of a retained snapshot does not establish that the Task Work Ledger was disabled"

/**
 * The reason recorded when the ledger was positively established as ON, but
 * no snapshot of it was observed.
 */
export const TWL_ALLOCATION_ABSENCE_ENABLED_NO_EVENTS =
	"the Task Work Ledger was positively established as enabled for this subject, but no ledger snapshot was observed at the capture boundary"

/**
 * The result of ONE capture attempt at the Flight Recorder boundary.
 *
 * EXACTLY ONE of the two members is present:
 *
 *   - `evidence` — a ledger was OBSERVED and its accounting was captured, or
 *   - `absence`  — no ledger was observed, and the reason WHY is stated.
 *
 * The two are never collapsed: an absence is not an evidence record, and an
 * evidence record is never an absence.
 */
export interface TwlAllocationCaptureResult {
	/** The captured evidence, when a ledger was observed. */
	readonly evidence?: TwlAllocationEvidence | undefined
	/** Why no evidence was captured, when no ledger was observed. */
	readonly absence?: TwlAllocationAbsence | undefined
}

/**
 * Build ONE TWL allocation evidence record.
 *
 * The function is PURE: it takes an already-canonical projection and an
 * already-observed runtime window, and it never reads state itself.
 */
export function buildTwlAllocationEvidence(input: {
	readonly capturedAt: string
	readonly sessionId: string
	readonly taskId: string
	readonly projection: TWLTerminalTelemetry | null
	readonly terminalTelemetry: TwlAllocationEvidenceTerminalTelemetry
	readonly runtimeObservations: TwlAllocationEvidenceRuntimeObservations | null
	readonly runtimeObservationsUnavailableReason?: string
	readonly committedUnavailableReason?: string
	/**
	 * ACT-CLINEMM-TDP-01 — the ALREADY-COMPUTED committed decomposition
	 * projection of the same snapshot, or `null` when it could not be
	 * established. The builder never reads the ledger: it carries the value
	 * verbatim, exactly like the canonical projection it is handed.
	 */
	readonly committedDecomposition?: TWLCommittedDecomposition | null
	readonly committedDecompositionUnavailableReason?: string
	/**
	 * ACT-CLINEMM-TDP-02-C1 — the ALREADY-FROZEN evolution timeline at the SAME
	 * snapshot cut, carried verbatim (or `null` when unavailable). The builder
	 * never reads the ledger.
	 */
	readonly evolutionTimeline?: TwlEvolutionTimelineResult | null
	readonly evolutionTimelineUnavailableReason?: string
	/**
	 * ACT-CLINEMM-TDP-03-C5 — the ALREADY-COMPUTED attempt-economics subrecord
	 * at the SAME capture cut, carried verbatim (or `null` when unavailable).
	 * The builder never reads the dispatch store: it carries the value exactly
	 * like the canonical projection it is handed.
	 */
	readonly attemptEconomics?: AttemptEconomicsEvidence | null
	readonly attemptEconomicsUnavailableReason?: string
}): TwlAllocationEvidence {
	const projection = input.projection
	const committed: TwlAllocationEvidenceCommitted | null =
		projection === null
			? null
			: {
					ledgerRevision: projection.ledgerRevision,
					ledgerSchemaVersion: projection.schemaVersion,
					coverage: projection.allocation.coverage,
					expiries: projection.allocation.expiries,
					renewals: projection.allocation.renewals,
					yields: projection.yields,
					chargedRounds: projection.chargedRounds.total,
					breakdown: projection.allocationBreakdown,
					successfulCompletion: projection.terminal.successfulCompletion,
				}
	// ACT-CLINEMM-TDP-02-C2 (R01/R06): a typed UNAVAILABLE timeline result is
	// NEVER carried verbatim into the incident record. It is translated to an
	// absent (`null`) subrecord plus a bounded, allowlisted reason. A successful
	// window is re-guarded against its own whole-record UTF-8 budget; if it
	// cannot fit, the outer unavailable reason is used instead of emitting an
	// oversized record.
	let emittedTimeline: TwlEvolutionTimelineWindow | null | undefined
	let timelineUnavailableReason = input.evolutionTimelineUnavailableReason
	if (input.evolutionTimeline === undefined) {
		emittedTimeline = undefined
	} else if (input.evolutionTimeline === null) {
		emittedTimeline = null
	} else if (input.evolutionTimeline.available === true) {
		const budget = input.evolutionTimeline.limits.exportByteBudget
		if (exactUtf8ByteLength(input.evolutionTimeline) <= budget) {
			emittedTimeline = input.evolutionTimeline
		} else {
			emittedTimeline = null
			timelineUnavailableReason = TWL_ALLOCATION_EVIDENCE_TIMELINE_UNAVAILABLE_BUDGET
		}
	} else {
		emittedTimeline = null
		timelineUnavailableReason = twlAllocationTimelineUnavailableReason(input.evolutionTimeline.reason)
	}
	return {
		schemaVersion: TWL_ALLOCATION_EVIDENCE_SCHEMA_VERSION,
		capturedAt: input.capturedAt,
		identity: {
			sessionId: input.sessionId,
			taskId: input.taskId,
		},
		committed,
		...(input.committedUnavailableReason ? { committedUnavailableReason: input.committedUnavailableReason } : {}),
		terminalTelemetry: input.terminalTelemetry,
		runtimeObservations: input.runtimeObservations,
		...(input.runtimeObservationsUnavailableReason
			? { runtimeObservationsUnavailableReason: input.runtimeObservationsUnavailableReason }
			: {}),
		ownerlessRoundClassificationCaveat: TWL_ALLOCATION_EVIDENCE_OWNERLESS_CAVEAT,
		// ACT-CLINEMM-TDP-01: carried verbatim when the caller supplied it (or
		// an explicit `null`); omitted only for a caller that has no
		// decomposition input at all (legacy-compatible).
		...(input.committedDecomposition !== undefined ? { committedDecomposition: input.committedDecomposition } : {}),
		...(input.committedDecompositionUnavailableReason
			? { committedDecompositionUnavailableReason: input.committedDecompositionUnavailableReason }
			: {}),
		// ACT-CLINEMM-TDP-02-C2: only a successful, in-budget window (or an
		// explicit `null`) is emitted; an unavailable result becomes `null` plus a
		// bounded allowlisted reason. Omitted only for a legacy caller.
		...(emittedTimeline !== undefined ? { evolutionTimeline: emittedTimeline } : {}),
		...(timelineUnavailableReason ? { evolutionTimelineUnavailableReason: timelineUnavailableReason } : {}),
		// ACT-CLINEMM-TDP-03-C5: an attempt-economics subrecord is carried ONLY
		// when the caller supplied one (or an explicit `null`); a legacy caller
		// carries none, and a consumer treats its coverage as `unavailable`.
		...(input.attemptEconomics !== undefined ? { attemptEconomics: input.attemptEconomics } : {}),
		...(input.attemptEconomicsUnavailableReason
			? { attemptEconomicsUnavailableReason: input.attemptEconomicsUnavailableReason }
			: {}),
	}
}
