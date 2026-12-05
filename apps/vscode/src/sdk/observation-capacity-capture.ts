/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.1/W5.2):
 * the canonical observation-capacity CAPTURE.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 *
 * The observation-capacity diagnostic existed ONLY in the
 * completion-incident bundle route
 * (`completion-incident-bundle-runtime.ts`), which is a DIFFERENT
 * collector family and a DIFFERENT export. The canonical incident
 * archive therefore carried NO capacity member and NO
 * `evidence-index.json` entry for it — the coverage gap the historical
 * incident observed.
 *
 * This module is the canonical capture of that diagnostic. It:
 *
 *   - REUSES the established acquisition authority
 *     (`getLiveObservationCapacityDiagnosticSnapshot`) — no snapshot
 *     logic is duplicated, no new recorder and no new dump command is
 *     introduced;
 *   - observes the LIVE coordinator ONLY: it never falls back to the
 *     last PUBLISHED snapshot and never substitutes a foreign
 *     coordinator's state, so a disposed coordinator yields an EXPLICIT
 *     unavailability rather than a stale value;
 *   - captures ONCE, at the capture boundary, so the incident carries
 *     the state that was observed AT THE CAPTURE and the later export
 *     serializes that captured evidence instead of querying the live
 *     coordinator again.
 *
 * The collector does NOT mutate command execution or observation state:
 * it only READS the coordinator's counters and revisions.
 */
import {
	getLiveObservationCapacityDiagnosticSnapshot,
	type ObservationCapacityDiagnosticSnapshot,
} from "./background-notify-coordinator"

export type { ObservationCapacityDiagnosticSnapshot }

/**
 * The captured capacity diagnostic.
 */
export interface ObservationCapacityEvidence {
	readonly snapshot: ObservationCapacityDiagnosticSnapshot
}

/**
 * The captured ABSENCE of the capacity diagnostic.
 *
 * It states UNOBSERVABILITY. It never claims the capacity was zero.
 */
export interface ObservationCapacityAbsence {
	readonly reason: string
}

/**
 * The result of one capture of the observation-capacity diagnostic.
 */
export type ObservationCapacityCaptureResult =
	| { readonly evidence: ObservationCapacityEvidence; readonly absence?: undefined }
	| { readonly absence: ObservationCapacityAbsence; readonly evidence?: undefined }

/**
 * The truthful reason published when no live observation-capacity
 * coordinator exists at the capture boundary.
 */
export const OBSERVATION_CAPACITY_UNAVAILABLE_REASON =
	"no live observation-capacity coordinator was available at the capture boundary, so the capacity and recovery state was not observed"

/**
 * Capture the observation-capacity diagnostic ONCE, at the capture
 * boundary.
 *
 * The result is a COPY: a later mutation of the coordinator's state
 * cannot change what the incident retained.
 */
export function captureObservationCapacityDiagnostic(): ObservationCapacityCaptureResult {
	const snapshot = getLiveObservationCapacityDiagnosticSnapshot()
	if (snapshot === undefined) {
		return { absence: { reason: OBSERVATION_CAPACITY_UNAVAILABLE_REASON } }
	}
	return { evidence: { snapshot } }
}
