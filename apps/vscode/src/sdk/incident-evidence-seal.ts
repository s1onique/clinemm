/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) / CORRECTION-01 (W2)
 *
 * The SHARED evidence seal.
 *
 * WHAT "SEALED" MEANS
 * -------------------
 *
 * A sealed payload is a COPY of the applicable observations, taken at
 * the capture boundary. It is NOT a live reference and NOT a pointer:
 *
 *   - a later mutation of the live recorder CANNOT change it, and
 *   - a later eviction of the live recorder CANNOT remove it.
 *
 * The acquisition boundary is recorded honestly. The seal is taken in
 * the EXTENSION-HOST realm from the bounded collector rings; it is NOT
 * a cross-realm atomic snapshot and it never claims to be one.
 *
 * ONE PROJECTION (CORRECTION-01 / W2)
 * -----------------------------------
 *
 * Before this correction the seal carried its OWN hand-written copies
 * of three collectors, while the evidence inventory carried a SECOND,
 * separate projection of the same collectors. Two projections of one
 * source drift apart, and a manual incident therefore acquired only
 * three of the canonical collectors: the rest were read from the LIVE
 * rings at export time, so a record written after the capture changed
 * the exported artifact.
 *
 * Now the seal is DERIVED from the canonical evidence inventory. There
 * is exactly ONE projection implementation, and the manual seal
 * acquires the COMPLETE canonical inventory at the capture boundary.
 *
 * The automatic incident path is UNCHANGED: it still joins the LIVE
 * rings at export time (the predecessor's eight regression witnesses
 * rejected sealing automatic incidents at open time).
 */

import { captureEvidenceInventory } from "./incident-evidence-inventory"
// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the ONE omission rule.
import { isSubjectScopedOmission } from "./incident-gap-report"
import type {
	AutomaticIncidentSealedEvidence,
	SealedEvidenceInventory,
	SealedIdentityProvenance,
	SealedSourceMember,
	SealedSourceStatus,
} from "./incident-sealed-evidence"

/**
 * The subject a seal is scoped against.
 *
 * `taskId` / `sessionId` are the CAPTURED identity. When either is
 * `undefined`, no record can be attributed and the seal reports the
 * absence honestly rather than inventing a scope.
 */
export interface IncidentSealSubject {
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	/**
	 * MC-01A: the RETAINED HISTORICAL session of the subject task, when
	 * retained authoritative evidence named exactly one execution of it.
	 *
	 * It is an ATTRIBUTION binding for ALREADY-RETAINED evidence only. It
	 * is NOT the captured session, so it acquires no live state, and it
	 * never promotes a task-scoped record to an exact scope.
	 */
	readonly historicalAttributionSessionId?: string | undefined
	/** How the captured identity was established. */
	readonly identityProvenance: SealedIdentityProvenance
}

/**
 * The status of one sealed source, derived from its inventory entry.
 *
 * The availability and the counts are the ONES the inventory produced.
 * The seal does not re-classify them.
 */
function statusOf(entry: {
	readonly armed: boolean
	readonly availability: string
	readonly recordCount: number
	readonly selectedRecordCount: number
	readonly excludedRecordCount: number
	readonly reason?: string | undefined
}): SealedSourceStatus {
	const available = entry.availability === "AVAILABLE"
	const reason = available
		? undefined
		: entry.reason === "not_armed"
			? ("not_armed" as const)
			: entry.reason === "no_matching_records"
				? ("no_matching_records" as const)
				: ("unknown" as const)
	return {
		availability: available ? "available" : "unavailable",
		...(reason ? { reason } : {}),
		recordCount: entry.recordCount,
		excludedCount: entry.excludedRecordCount,
		armed: entry.armed,
	}
}

/**
 * Seal the applicable observations for a subject.
 *
 * The seal is a COPY taken from the live bounded rings at the capture
 * boundary. It is scoped by the captured subject: a record joins only
 * when its identity matches, and a record for a foreign task is NEVER
 * copied.
 *
 * The seal is NOT a cross-realm atomic snapshot: each collector is
 * read independently and the acquisition boundary says so.
 */
export function sealIncidentEvidence(
	subject: IncidentSealSubject,
	twlCapture?: import("./task-work-ledger/allocation-evidence").TwlAllocationCaptureResult | undefined,
	capacityCapture?: import("./observation-capacity-capture").ObservationCapacityCaptureResult | undefined,
	decisionCapture?: import("./execution-stagnation-decision-capture").ExecutionStagnationDecisionCaptureResult | undefined,
): AutomaticIncidentSealedEvidence {
	const capturedAt = new Date().toISOString()
	const inventory = captureEvidenceInventory(
		{
			taskId: subject.taskId,
			sessionId: subject.sessionId,
			// MC-01A: forwarded as its OWN dimension so only the
			// retained session-scoped selection consults it.
			historicalAttributionSessionId: subject.historicalAttributionSessionId,
		},
		twlCapture,
		capacityCapture,
		decisionCapture,
	)
	return sealFromInventory(inventory, subject.identityProvenance, capturedAt)
}

/**
 * Build the seal FROM an acquired canonical inventory.
 *
 * This is the ONE place where the inventory becomes a sealed payload,
 * so the manual path and any future path cannot diverge.
 */
export function sealFromInventory(
	inventory: SealedEvidenceInventory,
	identityProvenance: SealedIdentityProvenance,
	capturedAt: string,
): AutomaticIncidentSealedEvidence {
	const members: SealedSourceMember[] = inventory.entries.map((entry) => ({
		sourceId: entry.sourceId,
		status: statusOf(entry),
	}))
	const phaseWriterEntry = inventory.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
	const phaseWriters = (phaseWriterEntry?.records ?? []) as readonly unknown[]
	const phaseWriterStatus = statusOf(
		phaseWriterEntry ?? {
			armed: false,
			availability: "NOT_APPLICABLE",
			recordCount: 0,
			selectedRecordCount: 0,
			excludedRecordCount: 0,
		},
	)
	const bcaptRecords = (inventory.entries.find((e) => e.sourceId === "bcb_observation_unavailable_capture")?.records ??
		[]) as readonly unknown[]
	const ccardRecords = (inventory.entries.find((e) => e.sourceId === "continuation_cardinality_authority")?.records ??
		[]) as readonly unknown[]
	return {
		schemaVersion: 1,
		sealedAt: capturedAt,
		acquisitionBoundary:
			"extension-host realm: each bounded collector ring was copied independently at the capture boundary; this is NOT a cross-realm atomic snapshot",
		identityProvenance,
		sources: {
			phaseWriters,
			phaseWriterStatus,
			continuationSummary: {
				status: bcaptRecords.length > 0 || ccardRecords.length > 0 ? "available" : "unavailable",
				reason: bcaptRecords.length > 0 || ccardRecords.length > 0 ? undefined : ("no_matching_records" as const),
				bcaptRecords,
				ccardRecords,
			},
			reconciliationAvailability: "unknown",
			reconciliationExportTimeArming: "disarmed",
			members,
			inventory,
		},
	}
}

/**
 * The number of sealed sources that produced a record, and the number
 * that represent a REAL evidence gap.
 *
 * A DISARMED collector is NOT a gap: it could not have produced a
 * record. Only an ARMED collector with no matching record is a gap,
 * and only a gap makes the capture `partial_capture`.
 */
export function countSealedSources(sealed: AutomaticIncidentSealedEvidence): {
	readonly sealed: number
	readonly unavailable: number
} {
	const inventory = sealed.sources.inventory
	if (!inventory) {
		const members = sealed.sources.members
		return {
			sealed: members.filter((m) => m.status.availability === "available").length,
			unavailable: members.filter((m) => m.status.armed && m.status.availability !== "available").length,
		}
	}
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W2):
	// the COMPLETE canonical inventory decides the counts.
	//
	// A REAL gap is an ARMED, SUBJECT-ATTRIBUTABLE source that produced
	// no record for this subject. A CONTEXTUAL counter source carries
	// no subject, so its absence is never a subject gap; and an
	// excluded source is excluded by the privacy contract, so it is
	// never a gap either.
	const sealedCount = inventory.entries.filter((e) => e.membership === "canonical" && e.availability === "AVAILABLE").length
	// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the omission rule is the ONE
	// shared predicate. The seal does not carry a second, drifting
	// definition of what an omission is.
	const gapCount = inventory.entries.filter(isSubjectScopedOmission).length
	return { sealed: sealedCount, unavailable: gapCount }
}
