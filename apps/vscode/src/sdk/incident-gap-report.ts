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
	 * True when the source was ARMED, subject-scoped and produced NO
	 * record for the subject: the evidence was NOT acquired.
	 */
	readonly omission: boolean
	/**
	 * True when the source reported ACTUAL record loss (eviction or
	 * truncation). An omission is NOT a loss.
	 */
	readonly recordLoss: boolean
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
		const omission = entry.armed && entry.selectedRecordCount === 0 && SUBJECT_SCOPED.has(entry.identityScope)
		gaps.push({
			sourceId: entry.sourceId,
			availability: entry.availability,
			armed: entry.armed,
			identityScope: entry.identityScope,
			recordCount: entry.recordCount,
			selectedRecordCount: entry.selectedRecordCount,
			reason: entry.reason,
			omission,
			recordLoss: entry.loss,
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
 * Whether the incident reports ACTUAL record loss.
 *
 * It is TRUE only when a source reported eviction or truncation, or
 * when the incident's own snapshot was truncated. An OMISSION alone
 * never establishes a loss.
 */
export function hasActualRecordLoss(incident: AutomaticIncident): boolean {
	if (incident.loss.loss && incident.loss.incidentSnapshotTruncations > 0) {
		return true
	}
	return buildIncidentGapReport(incident).some((gap) => gap.recordLoss)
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
	return `${gap.sourceId}: ${gap.availability}; identity scope ${gap.identityScope}; ${gap.selectedRecordCount} of ${gap.recordCount} retained records; reason: ${reason}; ${loss}.`
}

/**
 * Build the gap acknowledgement of a retained incident.
 */
export function buildIncidentGapAcknowledgement(
	incident: AutomaticIncident,
	options?: { readonly bytes?: number },
): IncidentGapAcknowledgement {
	const report = buildIncidentGapReport(incident)
	const gaps = report.filter((gap) => gap.omission || gap.recordLoss)
	const notGaps = report.filter((gap) => !gap.omission && !gap.recordLoss)
	const gapCount = gaps.filter((gap) => gap.omission).length
	const suffix = options?.bytes !== undefined ? ` Persisted (${options.bytes} bytes).` : ""
	const headline =
		gapCount === 0
			? `Capture retained (${incident.incidentId}).${suffix}`
			: `Capture retained with ${gapCount} gap${gapCount === 1 ? "" : "s"} (${incident.incidentId}).${suffix}`
	const gapLines = gaps.map(renderGapLine)
	const notGapLines = notGaps.map(
		(gap) => `${gap.sourceId}: not a capture gap (${gap.armed ? "armed" : "disabled"}; ${gap.availability}).`,
	)
	const text =
		gapLines.length === 0 && notGapLines.length === 0
			? headline
			: [
					headline,
					...(gapLines.length > 0 ? ["", ...gapLines] : []),
					...(notGapLines.length > 0 ? ["", "Not gaps:", ...notGapLines] : []),
				].join("\n")
	return { gapCount, headline, gapLines, notGapLines, text }
}
