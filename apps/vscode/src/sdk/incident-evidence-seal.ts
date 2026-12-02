/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02)
 *
 * The SHARED evidence seal.
 *
 * WHY THIS IS SHARED
 * ------------------
 *
 * A retained incident is only trustworthy if the EVIDENCE it carries is
 * frozen at the capture boundary. That requirement applies to BOTH
 * capture paths:
 *
 *   - the AUTOMATIC incident (opened by a lifecycle boundary), and
 *   - the MANUAL incident (opened by an operator report).
 *
 * Before this module existed, only the MANUAL path sealed its evidence.
 * The AUTOMATIC path therefore exported from the LIVE collector rings:
 * a record written after the incident opened changed the exported
 * artifact, so the incident id was stable while the EVIDENCE was not.
 * That is precisely the defect the W1 R5 counterexample demonstrates,
 * and the W3.5 contract ("export from the sealed retained snapshot")
 * forbids it.
 *
 * So the seal is implemented ONCE, here, and used by both paths.
 *
 * WHY IT IS ITS OWN MODULE
 * -------------------------
 *
 * The seal is referenced by the capture managers (which store it), by
 * the export-sources joiner (which consumes it) and by the evidence
 * inventory (which reports it). Keeping it in a module that depends only
 * on the collector rings keeps the dependency graph acyclic: the capture
 * managers must NOT import the export joiner, and the joiner must not
 * import the capture managers.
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
 * the EXTENSION-HOST realm from the bounded collector rings; it is NOT a
 * cross-realm atomic snapshot and it never claims to be one.
 */

import {
	getBcbObservationUnavailableCaptureRecords,
	isBcbObservationUnavailableCaptureEnabled,
} from "@shared/bcb-observation-unavailable-capture"
import {
	getTurnStateWriterProvenanceRecords,
	isTurnStateWriterProvenanceDiagnosticEnabled,
} from "@shared/turn-state-writer-provenance"
import {
	getContinuationCardinalityAuthorityCaptureRecords,
	isContinuationCardinalityAuthorityCaptureEnabled,
} from "./continuation-cardinality-authority"
import {
	type AutomaticIncidentSealedEvidence,
	SEALED_EVIDENCE_SCHEMA_VERSION,
	type SealedIdentityProvenance,
	type SealedSourceMember,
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
	/** How the captured identity was established. */
	readonly identityProvenance: SealedIdentityProvenance
}

/**
 * Seal the applicable observations for a subject.
 *
 * The seal is a COPY taken from the live bounded rings. It is scoped
 * EXACTLY: a record joins only when its task id matches the captured
 * subject. A record for a foreign task is NEVER copied.
 *
 * The seal is NOT a cross-realm atomic snapshot: each ring is read
 * independently and the acquisition boundary says so.
 */
export function sealIncidentEvidence(subject: IncidentSealSubject): AutomaticIncidentSealedEvidence {
	const capturedAt = new Date().toISOString()
	const taskId = subject.taskId
	const sessionId = subject.sessionId

	const phaseWriters =
		taskId === undefined
			? []
			: getTurnStateWriterProvenanceRecords()
					.filter((r) => r.taskId === taskId)
					.map((r) => ({
						writerId: r.writerId,
						taskId: r.taskId,
						epoch: r.epoch,
						previousPhase: r.previous.phase,
						requestedPhase: r.requested.phase,
						committedPhase: r.committed.phase,
						previousSeq: r.previous.seq,
						committedSeq: r.committed.seq,
						capturedAt: r.capturedAt,
					}))

	const bcapt =
		taskId === undefined
			? []
			: getBcbObservationUnavailableCaptureRecords()
					.filter((r) => r.taskId === taskId && (sessionId === undefined || r.sessionId === sessionId))
					.map((r) => ({
						writerId: r.writerId,
						// The session id is part of the sealed copy: the
						// export join scopes a BCAPT record by session +
						// task + epoch, so a sealed copy that dropped the
						// session could not be joined back.
						sessionId: r.sessionId,
						taskId: r.taskId,
						epoch: r.epoch,
						committedPhase: r.committedPhase,
						requestedPhase: r.requestedPhase,
						eligibleForCoalescedContinuation: r.eligibleForCoalescedContinuation,
						capturedAt: r.capturedAt,
					}))

	const ccard =
		taskId === undefined
			? []
			: getContinuationCardinalityAuthorityCaptureRecords()
					.filter((r) => r.taskId === taskId && (sessionId === undefined || r.sessionId === sessionId))
					.map((r) => ({
						stage: r.stage,
						origin: r.origin,
						taskId: r.taskId,
						sessionId: r.sessionId,
						at: r.at,
						seq: r.seq,
					}))

	const tswpdArmed = isTurnStateWriterProvenanceDiagnosticEnabled()
	const bcaptArmed = isBcbObservationUnavailableCaptureEnabled()
	const ccardArmed = isContinuationCardinalityAuthorityCaptureEnabled()

	const tswpdAll = getTurnStateWriterProvenanceRecords()
	const bcaptAll = getBcbObservationUnavailableCaptureRecords()
	const ccardAll = getContinuationCardinalityAuthorityCaptureRecords()

	const phaseWriterStatus = {
		availability: phaseWriters.length > 0 ? ("available" as const) : ("unavailable" as const),
		reason:
			phaseWriters.length > 0
				? undefined
				: taskId === undefined
					? ("no_identity" as const)
					: tswpdArmed
						? ("no_matching_records" as const)
						: ("not_armed" as const),
		recordCount: tswpdAll.length,
		excludedCount: tswpdAll.length - phaseWriters.length,
		armed: tswpdArmed,
	}

	const continuationAvailable = bcapt.length > 0 || ccard.length > 0
	const continuationReason = continuationAvailable
		? undefined
		: taskId === undefined
			? ("no_identity" as const)
			: bcaptArmed || ccardArmed
				? ("no_matching_records" as const)
				: ("not_armed" as const)

	const members: SealedSourceMember[] = [
		{ sourceId: "turn_state_writer_provenance", status: phaseWriterStatus },
		{
			sourceId: "bcb_observation_unavailable_capture",
			status: {
				availability: bcapt.length > 0 ? ("available" as const) : ("unavailable" as const),
				reason:
					bcapt.length > 0
						? undefined
						: taskId === undefined
							? ("no_identity" as const)
							: bcaptArmed
								? ("no_matching_records" as const)
								: ("not_armed" as const),
				recordCount: bcaptAll.length,
				excludedCount: bcaptAll.length - bcapt.length,
				armed: bcaptArmed,
			},
		},
		{
			sourceId: "continuation_cardinality_authority",
			status: {
				availability: ccard.length > 0 ? ("available" as const) : ("unavailable" as const),
				reason:
					ccard.length > 0
						? undefined
						: taskId === undefined
							? ("no_identity" as const)
							: ccardArmed
								? ("no_matching_records" as const)
								: ("not_armed" as const),
				recordCount: ccardAll.length,
				excludedCount: ccardAll.length - ccard.length,
				armed: ccardArmed,
			},
		},
	]

	return {
		schemaVersion: SEALED_EVIDENCE_SCHEMA_VERSION,
		sealedAt: capturedAt,
		acquisitionBoundary:
			"extension-host realm: each bounded collector ring was copied independently at the capture boundary; this is NOT a cross-realm atomic snapshot",
		identityProvenance: subject.identityProvenance,
		sources: {
			phaseWriters,
			phaseWriterStatus,
			continuationSummary: {
				status: continuationAvailable ? "available" : "unavailable",
				reason: continuationReason,
				bcaptRecords: bcapt,
				ccardRecords: ccard,
			},
			reconciliationAvailability: "unknown",
			reconciliationExportTimeArming: "disarmed",
			members,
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
	const members = sealed.sources.members
	const sealedCount = members.filter((m) => m.status.availability === "available").length
	const gapCount = members.filter((m) => m.status.armed && m.status.availability !== "available").length
	return { sealed: sealedCount, unavailable: gapCount }
}
