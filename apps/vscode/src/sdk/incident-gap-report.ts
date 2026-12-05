/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W2).
 *
 * The GAP REPORT of a retained incident.
 *
 * WHAT THIS FIXES
 * ---------------
 *
 * The incident reported an acknowledgement that said only:
 *
 *   "Capture retained with gaps"
 *
 * and an export that carried the gap COUNT (`exportOmissions: 3`)
 * without naming the sources, their reasons, their identity scopes or
 * whether any record had actually been LOST.
 *
 * A gap is NOT a loss:
 *
 *   - an ARMED, subject-scoped source that produced NO record is an
 *     OMISSION — the evidence was never acquired;
 *   - a DISABLED, privacy-EXCLUDED or NOT-APPLICABLE source is not a
 *     gap at all: it could not have produced a record;
 *   - a source that reports EVICTED / TRUNCATED records carries
 *     ACTUAL RECORD LOSS, and it is reported as such.
 *
 * The report is derived from the incident's OWN RETAINED canonical
 * inventory. It never consults a live recorder, so the gap report of an
 * already-retained incident can never change.
 */

import type { AutomaticIncident } from "./automatic-incident-capture"

/**
 * One canonical source's gap disposition.
 */
export interface IncidentGap {
	/** The stable source id. */
	readonly sourceId: string
	/** The availability the source reported at the acquisition boundary. */
	readonly availability: string
	/** Whether the collector was ARMED at the acquisition boundary. */
	readonly armed: boolean
	/** The identity scope the source's records were retained under. */
	readonly identityScope: string
	/** How many records the collector held. */
	readonly recordCount: number
	/** How many of them belong to the subject. */
	readonly selectedRecordCount: number
	/** The known reason, when the source named one. */
	readonly reason: string | undefined
	/**
	 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.3):
	 * the number of records the source's bounded ring has evicted.
	 *
	 * The count is GLOBAL to the ring, so it NEVER establishes a
	 * task-specific loss: an evicted record's identity is gone. It is
	 * reported so a reader can tell a LEGITIMATE absence ("the source
	 * produced no record and nothing was evicted") apart from an
	 * UNKNOWN one ("the source retained nothing, but the ring HAS
	 * evicted records, so earlier loss cannot be established").
	 */
	readonly evictedRecordCount: number | undefined
	/**
	 * True when the source was ARMED, subject-scoped and produced NO
	 * record for the subject: the evidence was NOT acquired.
	 */
	readonly omission: boolean
	/**
	 * True when the source reported ACTUAL record loss (eviction or
	 * truncation). An omission is NOT a loss.
	 */
	readonly recordLoss: boolean
	/**
	 * True when the ACQUISITION could not read the source. That is a
	 * real failure, distinct from an omission and from intentional
	 * unavailability.
	 */
	readonly acquisitionFailure: boolean
	/** The archive member the source's records are written to. */
	readonly memberPath: string | undefined
}

/**
 * The identity scopes whose absence of a record IS an omission.
 *
 * A contextual source (session/host scoped) and an identity-unbound
 * source never carry the subject, so their emptiness is not a gap.
 */
const SUBJECT_SCOPED = new Set(["EXACT_SUBJECT", "TASK_SCOPED"])

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the ONE omission rule.
 *
 * A source is an OMISSION when it was ARMED, belongs to the canonical
 * archive, was actually ACQUIRED for this subject (its acquisition
 * produced `ENABLED_NO_EVENTS`), is subject-attributable and produced NO
 * record. The seal, the capture stage and the gap report all consume
 * THIS predicate, so there is exactly one omission rule and no second
 * counter can drift from it.
 *
 * A DISABLED, NOT_APPLICABLE or LIVE_UNOBSERVABLE source is
 * INTENTIONALLY unavailable and is never an omission. A CAPTURE_FAILED
 * source is an ACQUISITION FAILURE, reported on its own axis.
 */
export function isSubjectScopedOmission(entry: {
	readonly membership: string
	readonly armed: boolean
	readonly availability: string
	readonly selectedRecordCount: number
	readonly identityScope: string
}): boolean {
	return (
		entry.membership === "canonical" &&
		entry.armed &&
		entry.availability === "ENABLED_NO_EVENTS" &&
		entry.selectedRecordCount === 0 &&
		SUBJECT_SCOPED.has(entry.identityScope)
	)
}

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): a source the acquisition could
 * NOT read. It is a real failure, never an omission and never an
 * intentional unavailability.
 */
export function isSubjectScopedAcquisitionFailure(entry: {
	readonly membership: string
	readonly armed: boolean
	readonly availability: string
	readonly identityScope: string
}): boolean {
	return (
		entry.membership === "canonical" &&
		entry.armed &&
		entry.availability === "CAPTURE_FAILED" &&
		SUBJECT_SCOPED.has(entry.identityScope)
	)
}

/** Whether a canonical source reports ACTUAL record loss. */
function isRecordLossGap(entry: { readonly membership: string; readonly loss: boolean; readonly availability: string }): boolean {
	return entry.membership === "canonical" && (entry.loss || entry.availability === "EVICTED")
}

/**
 * Build the gap report of a retained incident.
 *
 * The report is EMPTY when the incident retained no canonical
 * inventory: the absence of an inventory is not a set of gaps.
 */
export function buildIncidentGapReport(incident: AutomaticIncident): readonly IncidentGap[] {
	const inventory = incident.sealedEvidence?.sources.inventory
	if (!inventory) {
		return []
	}
	const gaps: IncidentGap[] = []
	for (const entry of inventory.entries) {
		if (entry.membership !== "canonical") {
			// A privacy-EXCLUDED source is never a gap: it could not
			// have contributed a record in the first place.
			continue
		}
		const omission = isSubjectScopedOmission(entry)
		gaps.push({
			sourceId: entry.sourceId,
			availability: entry.availability,
			armed: entry.armed,
			identityScope: entry.identityScope,
			recordCount: entry.recordCount,
			selectedRecordCount: entry.selectedRecordCount,
			reason: entry.reason,
			evictedRecordCount: entry.evictedRecordCount,
			omission,
			recordLoss: isRecordLossGap(entry),
			acquisitionFailure: isSubjectScopedAcquisitionFailure(entry),
			memberPath: entry.memberPath,
		})
	}
	return gaps
}

/**
 * The gaps of a retained incident: the ARMED, subject-scoped sources
 * that produced no record for the subject.
 */
export function buildIncidentOmissions(incident: AutomaticIncident): readonly IncidentGap[] {
	return buildIncidentGapReport(incident).filter((gap) => gap.omission)
}

/**
 * The loss counters that establish ACTUAL record loss.
 *
 * `persistenceFailures` and `exportOmissions` are deliberately NOT
 * record loss: a persistence failure is a durability failure and an
 * export omission is evidence that was never acquired. Each of them is
 * reported on its own axis.
 */
type LossCounterKey = Exclude<keyof AutomaticIncident["loss"], "loss" | "persistenceFailures" | "exportOmissions">

const LOSS_COUNTERS: readonly { readonly key: LossCounterKey; readonly label: string; readonly countsRecords: boolean }[] = [
	{ key: "cifrEvictedCapsules", label: "CIFR evicted capsules", countsRecords: false },
	{ key: "cifrEvictedRecords", label: "CIFR evicted records", countsRecords: true },
	{ key: "cifrCapsuleDroppedRecords", label: "CIFR records dropped inside a capsule", countsRecords: true },
	{
		key: "cifrCheckpointTruncatedCapsules",
		label: "CIFR capsules dropped by the checkpoint byte bound",
		countsRecords: false,
	},
	{
		key: "cifrCheckpointTruncatedRecords",
		label: "CIFR records dropped by the checkpoint byte bound",
		countsRecords: true,
	},
	{
		key: "bjlaProtectedProvenanceEvictions",
		label: "BJLA protected-provenance evictions",
		countsRecords: true,
	},
	{
		key: "incidentSnapshotTruncations",
		label: "records dropped by this incident's own snapshot byte bound",
		countsRecords: true,
	},
]

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the ACTUAL record-loss
 * accounting of a retained incident.
 *
 * BOUNDED CONTINUATION: the accounting is an EXPLICIT TRI-STATE, because
 * a legacy `loss: true` boolean cannot name what it observed.
 *
 *   established  — a NAMED counter, or a canonical source, reported
 *                  record destruction;
 *   unclassified — loss was REPORTED (the legacy boolean, or a legacy
 *                  `loss: true` with no named counter) but no cause can
 *                  be named, so neither destruction NOR its absence is
 *                  established;
 *   neither      — nothing reported loss, and nothing reported that a
 *                  loss was observed.
 *
 * Collapsing `unclassified` into either of the other two would be a
 * lie in one direction or the other, so it is its own state.
 */
export interface IncidentRecordLoss {
	/** Record destruction is ESTABLISHED by a named cause. */
	readonly established: boolean
	/** How many lost records the counters actually QUANTIFY. */
	readonly recordCount: number
	/** The established causes, one per distinct named counter/source. */
	readonly reasons: readonly string[]
	/**
	 * Loss was REPORTED but cannot be classified: the incident says a
	 * loss happened without naming what happened.
	 *
	 * It is NOT established destruction and it is NOT established
	 * absence of destruction.
	 */
	readonly unclassified: boolean
	/** Why the reported loss is unclassified, when it is. */
	readonly unclassifiedReason: string | undefined
}

/**
 * Derive the ACTUAL record loss from the sources that OWN it.
 *
 * The authority is the EXISTING serialized accounting: the loss counters
 * (each of which names its own source) plus the RETAINED canonical
 * inventory's per-source loss disposition. This is not a second
 * omission counter — it is the one interpretation of the loss axis.
 *
 * TWO RULES THIS ENFORCES
 * -----------------------
 *
 *   1. The legacy `loss: true` boolean NEVER establishes destruction on
 *      its own. It is a summary flag with no named source: it is
 *      reported as `unclassified`, because reading it as destruction
 *      would invent a cause and reading it as silence would deny a loss
 *      the incident explicitly reported.
 *   2. A canonical source that reports loss establishes loss even when
 *      EVERY aggregate counter is zero, so the structured
 *      interpretation, the summary, the manifest and the acknowledgement
 *      cannot disagree about the same incident.
 *
 * NO DOUBLE COUNTING
 * ------------------
 *
 * `recordCount` sums ONLY the counters that quantify RECORDS
 * (`countsRecords`). Two overlaps are deliberately never summed:
 *
 *   - capsule-level counters (a capsule eviction drops the records
 *     inside it) quantify CAPSULES, and those records are the same
 *     events the record counters name;
 *   - a per-source loss flag names a SOURCE and carries no quantity, so
 *     it contributes a reason but never a record count — adding it would
 *     count the same evicted records twice when the counter for that
 *     source is non-zero.
 */
export function buildIncidentRecordLoss(incident: AutomaticIncident): IncidentRecordLoss {
	const reasons: string[] = []
	let recordCount = 0
	for (const counter of LOSS_COUNTERS) {
		const value = incident.loss[counter.key]
		if (typeof value !== "number" || value <= 0) {
			continue
		}
		reasons.push(`${counter.label}: ${value}`)
		if (counter.countsRecords) {
			recordCount += value
		}
	}
	// A canonical source's own loss disposition. It names the SOURCE, so
	// it never adds a quantity: the counters own the quantities.
	for (const gap of buildIncidentGapReport(incident)) {
		if (gap.recordLoss) {
			reasons.push(`${gap.sourceId} reported record loss (${gap.availability})`)
		}
	}
	const unclassified = reasons.length === 0 && incident.loss.loss
	return {
		established: reasons.length > 0,
		recordCount,
		reasons,
		unclassified,
		unclassifiedReason: unclassified
			? "the incident reported record loss without a named counter or a canonical source, so the cause is unclassified"
			: undefined,
	}
}

/**
 * Whether the incident reports ACTUAL record loss.
 *
 * It is TRUE only when a source reported eviction or truncation, or
 * when the incident's own snapshot was truncated. An OMISSION alone
 * never establishes a loss.
 */
export function hasActualRecordLoss(incident: AutomaticIncident): boolean {
	if (buildIncidentRecordLoss(incident).established) {
		return true
	}
	return buildIncidentGapReport(incident).some((gap) => gap.recordLoss)
}

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the ONE authoritative
 * capture-coverage interpretation.
 *
 * The omission axis, the record-loss axis and the inventory
 * availability are reconciled here, ONCE, so the capture status, the
 * summary, the manifest and the acknowledgement cannot disagree:
 *
 *   complete   — the canonical inventory was acquired, NO armed
 *                subject-scoped source was omitted, and NO actual
 *                record loss was established;
 *   omissions  — armed, subject-scoped sources that produced no record;
 *   recordLoss — the existing loss counters and per-source loss flags;
 *   inventoryAvailable — false when the incident retained no canonical
 *                inventory at all, in which case the coverage DETAILS
 *                are unavailable and completeness is NOT established.
 */
export interface IncidentCaptureCoverage {
	readonly inventoryAvailable: boolean
	readonly omissions: readonly IncidentGap[]
	readonly acquisitionFailures: readonly IncidentGap[]
	readonly recordLossGaps: readonly IncidentGap[]
	readonly notGaps: readonly IncidentGap[]
	readonly recordLoss: IncidentRecordLoss
	readonly complete: boolean
}

/**
 * Reconcile the omission, acquisition-failure, loss and availability
 * axes of a retained incident.
 */
export function buildIncidentCaptureCoverage(incident: AutomaticIncident): IncidentCaptureCoverage {
	const report = buildIncidentGapReport(incident)
	const omissions = report.filter((gap) => gap.omission)
	const acquisitionFailures = report.filter((gap) => gap.acquisitionFailure)
	const recordLossGaps = report.filter((gap) => gap.recordLoss)
	const notGaps = report.filter((gap) => !gap.omission && !gap.acquisitionFailure && !gap.recordLoss)
	const recordLoss = buildIncidentRecordLoss(incident)
	const inventoryAvailable = incident.sealedEvidence?.sources.inventory !== undefined
	return {
		inventoryAvailable,
		omissions,
		acquisitionFailures,
		recordLossGaps,
		notGaps,
		recordLoss,
		// Missing inventory means the coverage details are UNAVAILABLE.
		// It never establishes that there were zero gaps.
		//
		// BOUNDED CONTINUATION: an UNCLASSIFIED loss report is not an
		// established loss AND not an established clean capture, so it also
		// keeps completeness unestablished.
		complete:
			inventoryAvailable &&
			omissions.length === 0 &&
			acquisitionFailures.length === 0 &&
			recordLossGaps.length === 0 &&
			!recordLoss.established &&
			!recordLoss.unclassified,
	}
}

/**
 * ACT-CLINEMM-TEL-04 (W4): the operator-facing GAP ACKNOWLEDGEMENT.
 *
 * THE PROBLEM
 * -----------
 *
 * The acknowledgement said only:
 *
 *   "Capture retained with gaps (manual-incident-...)"
 *
 * It never named the missing sources and never explained their
 * absence, so an operator could not tell a disabled collector from an
 * evicted record.
 *
 * THE ONE AUTHORITATIVE INTERPRETATION
 * ------------------------------------
 *
 * The projection is derived from the incident's OWN RETAINED canonical
 * inventory through `buildIncidentGapReport`, so the UI never
 * recalculates a competing loss classification and the count it shows
 * cannot drift from the archive.
 *
 * Three dispositions stay DISTINCT (I06):
 *
 *   gap     — ARMED, subject-scoped, produced no record: an OMISSION,
 *   notGap  — disabled / privacy-excluded / out of scope: could not
 *             have produced a record, so it is not a failure,
 *   loss    — a source reported EVICTION or TRUNCATION: actual record
 *             loss, reported as such and never as an omission.
 *
 * An unknown reason is reported as unknown. Nothing here is
 * embellished in either direction.
 */
export interface IncidentGapAcknowledgement {
	/** How many ARMED subject-scoped sources produced no record. */
	readonly gapCount: number
	/** The one-line statement, e.g. "Capture retained with 3 gaps (id)". */
	readonly headline: string
	/** One line per gap, naming the source, its reason and its scope. */
	readonly gapLines: readonly string[]
	/** Sources that are deliberately not a gap, stated separately. */
	readonly notGapLines: readonly string[]
	/**
	 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): whether the canonical
	 * inventory was acquired at the capture boundary. When false, the
	 * coverage DETAILS are unavailable and completeness is not
	 * established.
	 */
	readonly inventoryAvailable: boolean
	/** The ACTUAL record loss the incident established, if any. */
	readonly recordLoss: IncidentRecordLoss
	/** One line per established record-loss cause. */
	readonly lossLines: readonly string[]
	/** Statements about coverage that can NOT be derived from sources. */
	readonly coverageLines: readonly string[]
	/**
	 * True only when the inventory was acquired, no armed subject-scoped
	 * source was omitted and no actual record loss was established.
	 */
	readonly complete: boolean
	/** The complete report, privacy-safe: identifiers and counts only. */
	readonly text: string
}

/**
 * Render one gap line.
 *
 * Only ALLOWLISTED identity, availability and count metadata is
 * emitted: no record content, no payload, no path outside the archive
 * member name.
 */
function renderGapLine(gap: IncidentGap): string {
	const reason = gap.reason && gap.reason.length > 0 ? gap.reason : "unknown"
	const loss = gap.recordLoss ? "record loss established" : "no record loss established"
	// ACT-CLINEMM-TEL-05-CORRECTION-01 (P1): THE RING-GLOBAL EVICTION IS
	// EXPOSED IN THE OPERATOR'S OWN EXPLANATION.
	//
	// The four retention states are now DISTINGUISHABLE in the text the
	// operator reads:
	//
	//   - no records were RETAINED          -> "no_records";
	//   - records were retained, none of them
	//     belongs to this subject           -> "no_matching_records";
	//   - the recorder HAS evicted records   -> the eviction clause; and
	//   - the SUBJECT-SPECIFIC loss          -> explicitly UNKNOWN,
	//     because an evicted record's identity is gone.
	//
	// The eviction count is RING-GLOBAL. It never establishes that this
	// subject lost a record, and it never claims that the subject
	// produced none.
	const eviction =
		gap.evictedRecordCount !== undefined && gap.evictedRecordCount > 0
			? ` the recorder has evicted ${gap.evictedRecordCount} record(s) (ring-global; whether any belonged to this subject is unknown, so no subject-specific loss is established);`
			: ""
	// ZERO RETAINED RECORDS NEVER CLAIMS ZERO EMITTED EVENTS.
	//
	// The retained count describes what the ring still holds. It says
	// nothing about what the subject ever produced, so the line states
	// that explicitly instead of letting a reader infer it.
	const zeroRetained =
		gap.recordCount === 0 && gap.selectedRecordCount === 0
			? " zero retained records does not establish that no record was emitted;"
			: ""
	return `${gap.sourceId}: ${gap.availability}; identity scope ${gap.identityScope}; ${gap.selectedRecordCount} of ${gap.recordCount} retained records; reason: ${reason};${eviction}${zeroRetained} ${loss}.`
}

/**
 * Build the gap acknowledgement of a retained incident.
 *
 * The projection consumes the ONE coverage interpretation, so the
 * headline can never claim completeness an incident did not establish:
 * an omission, ACTUAL record loss and an unavailable inventory each
 * change the headline, and each is explained in the body.
 */
export function buildIncidentGapAcknowledgement(
	incident: AutomaticIncident,
	options?: { readonly bytes?: number },
): IncidentGapAcknowledgement {
	const coverage = buildIncidentCaptureCoverage(incident)
	const gapCount = coverage.omissions.length
	// ONE interpretation: `buildIncidentRecordLoss` already consumes the
	// per-source loss disposition of the retained inventory, so the
	// acknowledgement cannot disagree with the summary or the manifest.
	const lost = coverage.recordLoss.established
	const suffix = options?.bytes !== undefined ? ` Persisted (${options.bytes} bytes).` : ""
	const conditions: string[] = []
	if (gapCount > 0) {
		conditions.push(`${gapCount} gap${gapCount === 1 ? "" : "s"}`)
	}
	if (lost) {
		conditions.push("record loss")
	}
	// BOUNDED CONTINUATION: a REPORTED but UNCLASSIFIED loss is announced
	// in the headline. It is neither established destruction nor a clean
	// capture, so it can never be read as either.
	if (coverage.recordLoss.unclassified) {
		conditions.push("an unclassified reported record loss")
	}
	if (coverage.acquisitionFailures.length > 0) {
		conditions.push(
			`${coverage.acquisitionFailures.length} acquisition failure${coverage.acquisitionFailures.length === 1 ? "" : "s"}`,
		)
	}
	const base =
		conditions.length > 0
			? `Capture retained with ${conditions.join(" and ")} (${incident.incidentId}).${suffix}`
			: `Capture retained (${incident.incidentId}).${suffix}`
	// And missing inventory is stated in the HEADLINE, so it can never be
	// read as a clean capture whose coverage was simply complete.
	const headline = coverage.inventoryAvailable
		? base
		: `${base} Evidence coverage unavailable: no canonical inventory was retained.`

	const gapLines = coverage.omissions.map(renderGapLine)
	const lossLines = [
		...coverage.recordLoss.reasons.map((reason) => `Record loss: ${reason}.`),
		...coverage.recordLossGaps.map(renderGapLine),
	]
	const failureLines = coverage.acquisitionFailures.map(
		(gap) =>
			`${gap.sourceId}: the acquisition FAILED (${gap.availability}); identity scope ${gap.identityScope}; reason: ${gap.reason && gap.reason.length > 0 ? gap.reason : "unknown"}.`,
	)
	const coverageLines: string[] = []
	if (!coverage.inventoryAvailable) {
		coverageLines.push(
			"Evidence coverage details are unavailable: the incident retained no canonical inventory, so completeness is NOT established.",
		)
		if (incident.loss.exportOmissions > 0) {
			coverageLines.push(
				`The legacy export recorded ${incident.loss.exportOmissions} omission(s); without a canonical inventory the omitted sources cannot be named.`,
			)
		}
	}
	// BOUNDED CONTINUATION: ambiguity is stated EXPLICITLY, in both
	// directions — a legacy `loss: true` with no named cause neither
	// proves destruction nor proves its absence.
	if (coverage.recordLoss.unclassified) {
		coverageLines.push(
			`Record loss was REPORTED but is UNCLASSIFIED: ${coverage.recordLoss.unclassifiedReason ?? "no cause could be named"}. Record destruction is neither established nor excluded.`,
		)
	}
	const notGapLines = coverage.notGaps.map(
		(gap) => `${gap.sourceId}: not a capture gap (${gap.armed ? "armed" : "disabled"}; ${gap.availability}).`,
	)
	const body = [
		...(gapLines.length > 0 ? ["", ...gapLines] : []),
		...(lossLines.length > 0 ? ["", "Record loss:", ...lossLines] : []),
		...(failureLines.length > 0 ? ["", "Acquisition failures:", ...failureLines] : []),
		...(coverageLines.length > 0 ? ["", ...coverageLines] : []),
		...(notGapLines.length > 0 ? ["", "Not gaps:", ...notGapLines] : []),
	]
	const text = body.length === 0 ? headline : [headline, ...body].join("\n")
	return {
		gapCount,
		headline,
		gapLines,
		notGapLines,
		inventoryAvailable: coverage.inventoryAvailable,
		recordLoss: coverage.recordLoss,
		lossLines,
		coverageLines,
		complete: coverage.complete,
		text,
	}
}
