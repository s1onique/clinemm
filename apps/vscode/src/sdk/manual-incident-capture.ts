/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02)
 *
 * The MANUAL incident capture.
 *
 * WHAT THIS FIXES
 * ---------------
 *
 * The predecessor capture (`captureAutomaticIncident`) can only open an
 * incident from a LIFECYCLE boundary: it requires a causal identity
 * carrying a barrier id and it is triggered by a completion hold. An
 * operator who observes a WRONG `Your turn` / `Paused` state therefore
 * has no way to preserve evidence: the reporting path resolved an
 * incident that does not exist and reported `no_incident`.
 *
 * THE SEPARATION
 * --------------
 *
 *   capture  ->  persistence  ->  acknowledgement  ->  later inspection
 *
 * This module owns the FIRST TWO stages. It NEVER opens a dialog and
 * NEVER writes an export artifact: it produces a RETAINED, DURABLE
 * incident that the operator can inspect or export afterwards.
 *
 * HONESTY CONTRACT
 * ----------------
 *
 *   1. A manual report is an OPERATOR OBSERVATION. It is NOT proof
 *      that a lifecycle invariant was violated. No completion hold, no
 *      blocking-job identity and no anomalous outcome is fabricated to
 *      satisfy the automatic incident schema.
 *   2. The manual report NEVER depends on a prior automatic incident.
 *   3. The captured EVIDENCE is frozen at the capture boundary: a
 *      later mutation or eviction of a live recorder cannot change the
 *      sealed incident.
 *   4. The SUBJECT BINDING distinguishes the operator-observed
 *      subject from the host-resolved subject. A mismatch is
 *      PRESERVED, never silently resolved.
 *   5. Durable capture is acknowledged ONLY after persistence
 *      SUCCEEDS. A persistence failure is reported as a failure and
 *      the in-memory evidence is preserved WITHOUT claiming durability.
 */

import {
	type AutomaticIncident,
	type AutomaticIncidentIdentity,
	automaticIncidentPersistedByteLength,
	enforceCombinedRetentionBounds,
	MAX_RETAINED_ANOMALOUS_INCIDENTS,
	nextRetentionSequence,
	recordRetentionSequence,
	registerRetentionPeerStore,
	retentionSequenceOf,
} from "./automatic-incident-capture"
// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
// the CAPTURE-TIME DECISION SNAPSHOT acquisition.
import { captureExecutionStagnationDecisionSnapshot } from "./execution-stagnation-decision-capture"
// ACT-CLINEMM-IEBC-01-C2: the ONE operator-configurable immutable budget
// policy. The incumbent `MAX_INCIDENT_BYTES` becomes the DEFAULT, not the
// alternate active policy.
import { getEffectiveIncidentBudgetPolicy, type IncidentBudgetPolicy, incidentBudgetProvenance } from "./incident-budget-policy"
import {
	DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID,
	EXECUTION_STAGNATION_DECISION_SOURCE_ID,
	HEP_SHADOW_AVAILABILITY_SOURCE_ID,
	HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID,
	OBSERVATION_CAPACITY_SOURCE_ID,
	TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
} from "./incident-evidence-inventory"
import { countSealedSources, sealIncidentEvidence } from "./incident-evidence-seal"
// ACT-CLINEMM-TEL-04 (W4): the ONE authoritative gap projection. The
// acknowledgement and the export read the same interpretation, so the
// count the operator sees cannot disagree with the retained archive.
import { buildIncidentGapAcknowledgement } from "./incident-gap-report"
import { FLIGHT_RECORDER_SOURCE_ID } from "./incident-historical-evidence"
import {
	type AutomaticIncidentSealedEvidence,
	type SealedEvidenceSourceEntry,
	type SealedIdentityProvenance,
} from "./incident-sealed-evidence"
import { captureIncidentTwlAllocation } from "./incident-twl-allocation"
import {
	collectRetainedIdentityCandidates,
	type ManualIncidentIdentityResolution,
	resolveManualIncidentIdentity,
} from "./manual-incident-identity"
// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2): the
// canonical observation-capacity capture, taken at the capture boundary.
import { captureObservationCapacityDiagnostic } from "./observation-capacity-capture"
// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F1): the guarded
// reconciliation sink joined into the manual incident, SESSION-SCOPED.
import { getReconciliationDiagnosticRecords, snapshotReconciliationAcquisition } from "./reconciliation-diagnostic-capture"

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): how the CAPTURED session — the
 * session the evidence is acquired against — was established.
 *
 * The distinction is load-bearing: a session selects WHICH records are
 * SEALED as this incident's evidence, so a weaker provenance may never
 * be presented as the current execution authority.
 */
export type ManualIncidentSessionProvenance =
	/** The validated LIVE execution authority named it. */
	| "CURRENT_EXECUTION"
	/** The operator carried a session at click time. */
	| "OBSERVED"
	/** The host resolved a session when it processed the request. */
	| "HOST_RESOLVED"
	/** The observed and host-resolved sessions CONTRADICTED each other. */
	| "CONFLICTING"
	/**
	 * A HISTORICAL session was established, but the seal contract cannot
	 * represent that provenance, so it is deliberately WITHHELD from
	 * acquisition and reported as classified unavailability.
	 */
	| "HISTORICAL_WITHHELD"
	/** No session could be established at all. */
	| "UNOBSERVED"

/**
 * The subject a manual report is bound to.
 *
 * The identities are DISTINCT on purpose:
 *
 * - `operatorObservedTaskId` — the subject the operator was looking at
 *   when they clicked. It comes from the WEBVIEW and is therefore the
 *   click-time identity.
 * - `hostResolvedTaskId` — the subject the HOST considered active when
 *   the request was processed.
 * - `capturedTaskId` — the subject the SEALED EVIDENCE was scoped
 *   against.
 *
 * When the operator-observed and host-resolved subjects disagree, the
 * MISMATCH is preserved explicitly: the evidence is scoped against the
 * OBSERVED subject and the disagreement is reported.
 */
export interface ManualIncidentSubject {
	readonly operatorObservedTaskId: string | undefined
	readonly operatorObservedSessionId: string | undefined
	readonly hostResolvedTaskId: string | undefined
	readonly hostResolvedSessionId: string | undefined
	readonly capturedTaskId: string | undefined
	readonly capturedSessionId: string | undefined
	/**
	 * MC-01A: the RETAINED HISTORICAL session of the subject task, when
	 * the retained authoritative evidence named EXACTLY ONE execution of
	 * it.
	 *
	 * It is an ATTRIBUTION binding only: it selects the already-retained
	 * evidence that belongs to that execution. It is NEVER the captured
	 * (live) session, so it drives no live acquisition, is never written
	 * into `incident.identity`, and never promotes a task-scoped record
	 * to incident-exact evidence (I02, I04).
	 *
	 * It stays `undefined` whenever the identity resolution is not an
	 * unambiguous historical one, so a genuine ambiguity or an
	 * unavailable identity selects nothing.
	 */
	readonly attributionSessionId: string | undefined
	/** True when the observed and host-resolved subjects disagree. */
	readonly subjectMismatch: boolean
	/** How the captured identity was established. */
	readonly identityProvenance: SealedIdentityProvenance
	/**
	 * ACT-CLINEMM-TEL-04 (W1): the RESOLVED execution identity.
	 *
	 * It is the single authority for the subject's execution scope. The
	 * capture NEVER invents an identity and NEVER binds one by
	 * chronology: the resolution either names an execution or classifies
	 * why none could be named.
	 */
	readonly identityResolution: ManualIncidentIdentityResolution
	/**
	 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): how the CAPTURED (sealed)
	 * session — the one evidence is acquired against — was established.
	 */
	readonly sessionProvenance: ManualIncidentSessionProvenance
	/**
	 * True when the sessions the operator observed, the host resolved and
	 * the live authority validated CONTRADICT one another. The
	 * contradiction is PRESERVED and classified; it is never silently
	 * combined into one value.
	 */
	readonly sessionContradiction: boolean
}

/**
 * The acknowledgement of a manual capture.
 *
 * The stages are DISTINCT so the caller never claims more than
 * happened:
 *
 * - `capture_initiated` — the capture was requested.
 * - `snapshot_acquired` — the evidence was sealed.
 * - `persisted` — the incident is DURABLE on disk.
 * - `partial_capture` — evidence was sealed but some sources were
 *   unavailable; the incident is retained but the gap is real.
 * - `persistence_failed` — the evidence is retained IN MEMORY ONLY.
 */
export type ManualCaptureStage =
	| "capture_initiated"
	| "snapshot_acquired"
	| "persisted"
	| "partial_capture"
	| "persistence_failed"

/**
 * The result of a manual capture.
 */
export interface ManualCaptureResult {
	readonly stage: ManualCaptureStage
	/** The retained incident, when one was produced. */
	readonly incident?: AutomaticIncident
	/** The subject binding that was actually used. */
	readonly subject: ManualIncidentSubject
	/** The number of sources that produced a sealed record. */
	readonly sealedSourceCount: number
	/** The number of sources that produced NO sealed record. */
	readonly unavailableSourceCount: number
	/** The persistence outcome, when persistence was attempted. */
	readonly persistence?: { readonly succeeded: boolean; readonly bytes: number; readonly error?: string }
	/** A truthful, operator-facing description. */
	readonly message: string
}

/**
 * The input of a manual capture.
 */
export interface ManualCaptureInput {
	/** The subject the operator observed at click time. */
	readonly operatorObservedTaskId?: string
	/** The session the operator observed at click time. */
	readonly operatorObservedSessionId?: string
	/** The subject the host resolved when the request was processed. */
	readonly hostResolvedTaskId?: string
	/** The session the host resolved when the request was processed. */
	readonly hostResolvedSessionId?: string
	/**
	 * ACT-CLINEMM-TEL-04 (W1): the LIVE execution authority.
	 *
	 * It is honoured ONLY when it owns the SUBJECT task. A live
	 * authority that belongs to ANOTHER task is never attributed to
	 * the subject.
	 */
	readonly liveIdentity?: {
		readonly taskId: string | undefined
		readonly sessionId: string | undefined
		readonly epoch: number | undefined
		readonly coordinatorInstanceId?: string | undefined
		readonly barrierId?: string | undefined
		readonly extensionHostInstanceId?: string | undefined
	}
	/**
	 * The persister. When absent the incident is retained in memory
	 * only and the acknowledgement says so.
	 */
	readonly persist?: (
		incident: AutomaticIncident,
	) => Promise<{ readonly succeeded: boolean; readonly bytes: number; readonly error?: string }>
	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
	 * THE READER that reaches the LIVE runtime's DEC-01 decision state at
	 * the capture boundary.
	 *
	 * It is INJECTED, so the capture depends on the host's runtime seam
	 * and not on a global singleton, and so a test can supply the real
	 * runtime directly.
	 *
	 * It is called ONCE, with the CAPTURED session. When it yields no
	 * snapshot, the capture records an EXPLICIT runtime unavailability —
	 * it NEVER substitutes an older snapshot for the current one and
	 * NEVER reports the accounting as zero.
	 */
	readonly readExecutionStagnationDecisionSnapshot?: (
		sessionId: string | undefined,
	) => import("@cline/shared").ExecutionStagnationDecisionSnapshot | undefined
}

/**
 * The manual incidents, retained in memory.
 *
 * A manual incident is stored in its OWN map so it can never be
 * coalesced into (or overwrite) an automatic lifecycle incident: the
 * two have different evidence semantics.
 */
const manualIncidents = new Map<string, AutomaticIncident>()
const manualIncidentOrder: string[] = []

/**
 * The retained manual incidents, oldest first.
 */
export function getManualIncidents(): readonly AutomaticIncident[] {
	return manualIncidentOrder.map((id) => manualIncidents.get(id)).filter((i): i is AutomaticIncident => i !== undefined)
}

/**
 * The manual incident with the given id.
 */
export function getManualIncidentById(incidentId: string): AutomaticIncident | undefined {
	return manualIncidents.get(incidentId)
}

/**
 * The most recent manual incident for a subject.
 */
export function getManualIncidentForTask(taskId: string | undefined): AutomaticIncident | undefined {
	if (taskId === undefined) {
		return undefined
	}
	const matches = getManualIncidents().filter((i) => i.identity.taskId === taskId)
	return matches.length > 0 ? matches[matches.length - 1] : undefined
}

/**
 * Adopt a PERSISTED manual incident into the in-memory manual store.
 *
 * A manual incident is restored into the MANUAL store, never into the
 * automatic lifecycle store: the two have different evidence semantics
 * and must not be coalesced into one another.
 */
export function adoptManualIncident(incident: AutomaticIncident): boolean {
	const existing = manualIncidents.get(incident.incidentId)
	if (existing && existing.revision > incident.revision) {
		return false
	}
	manualIncidents.set(incident.incidentId, incident)
	if (!manualIncidentOrder.includes(incident.incidentId)) {
		manualIncidentOrder.push(incident.incidentId)
	}
	enforceManualRetentionBounds()
	return true
}

/**
 * Clear every retained manual incident (tests only).
 */
export function clearManualIncidents(): void {
	manualIncidents.clear()
	manualIncidentOrder.length = 0
}

/**
 * Enforce the retention bound for manual incidents.
 *
 * The SAME documented bound applies as for the automatic incidents:
 * four retained incidents. The manual and automatic stores are bounded
 * SEPARATELY so a manual report can never evict an automatic incident
 * and vice versa.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
 * the SEPARATE bound is the PER-STORE half of the contract. The
 * COMBINED bound - four incidents across BOTH stores - is enforced by
 * `enforceCombinedRetentionBounds`, which this module invokes after
 * every capture.
 */
function enforceManualRetentionBounds(): void {
	while (manualIncidentOrder.length > MAX_RETAINED_ANOMALOUS_INCIDENTS) {
		const oldest = manualIncidentOrder.shift()
		if (oldest) {
			manualIncidents.delete(oldest)
		}
	}
}

/**
 * Release ONE manual incident by id.
 *
 * It is used by the COMBINED retention enforcement: the shared budget
 * is released oldest-first from EITHER store.
 */
function releaseManualIncident(incidentId: string): void {
	const index = manualIncidentOrder.indexOf(incidentId)
	if (index < 0) {
		return
	}
	manualIncidentOrder.splice(index, 1)
	manualIncidents.delete(incidentId)
}

// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
// the manual store registers itself as the PEER of the automatic
// store, so the ONE combined retention contract can be enforced over
// BOTH stores without either module importing the other.
registerRetentionPeerStore({
	incidents: () => getManualIncidents(),
	release: releaseManualIncident,
	sequenceOf: (incidentId: string) => retentionSequenceOf(incidentId),
})

/**
 * The subject the sealed evidence is scoped against.
 *
 * The OPERATOR-OBSERVED subject wins when it is known: the operator
 * clicked on that subject, and the host's active task may have changed
 * between the click and the processing of the request. The mismatch is
 * reported, never silently resolved.
 */
function resolveSubject(input: ManualCaptureInput): ManualIncidentSubject {
	const observedTaskId = input.operatorObservedTaskId
	const hostTaskId = input.hostResolvedTaskId
	const mismatch = observedTaskId !== undefined && hostTaskId !== undefined && observedTaskId !== hostTaskId
	const capturedTaskId = observedTaskId ?? hostTaskId
	// ACT-CLINEMM-TEL-04 (W1): the EXECUTION IDENTITY of the subject is
	// resolved by the SINGLE authority that owns the decision.
	//
	// The resolution NEVER binds an identity by chronology: the live
	// authority is used only when it owns the SUBJECT task, and the
	// retained historical evidence is used only when it names EXACTLY
	// ONE execution of that task. Otherwise the subject keeps its
	// task-scoped scope and the reason states why.
	const identityResolution = resolveManualIncidentIdentity({
		observedTaskId,
		hostResolvedTaskId: hostTaskId,
		live: input.liveIdentity,
		historicalCandidates: collectRetainedIdentityCandidates(capturedTaskId),
	})
	// ACT-CLINEMM-TEL-04 (W1), CORRECTION-01 (W1): the session the
	// evidence is acquired against is the resolution's own CURRENT
	// EXECUTION when the live authority established one.
	//
	// Before this correction the captured session was `operatorObserved
	// ?? hostResolved` - the validated live session reached
	// `incident.identity` but NEVER the acquisition subject, so every
	// session-only production record (the model-behavior trace) was
	// excluded for an execution the host had just proven.
	const session = resolveCapturedSession(input, identityResolution, capturedTaskId)
	return {
		operatorObservedTaskId: observedTaskId,
		operatorObservedSessionId: input.operatorObservedSessionId,
		hostResolvedTaskId: hostTaskId,
		hostResolvedSessionId: input.hostResolvedSessionId,
		capturedTaskId,
		capturedSessionId: session.sessionId,
		attributionSessionId: session.attributionSessionId,
		subjectMismatch: mismatch,
		// The provenance stays truthful about HOW the SUBJECT was
		// established: the live execution authority is authoritative;
		// a subject derived from the retained rings is derived.
		identityProvenance:
			capturedTaskId === undefined
				? "UNOBSERVED"
				: identityResolution.kind === "live"
					? "authoritative"
					: "derived_from_live_ring",
		identityResolution,
		sessionProvenance: session.provenance,
		sessionContradiction: session.contradiction,
	}
}

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): resolve the CAPTURED session.
 *
 * The order of authority is explicit and none of these steps "combines"
 * two disagreeing values:
 *
 *   1. the validated LIVE execution authority — the only CURRENT
 *      EXECUTION scope, and the only source that may drive
 *      incident-exact acquisition;
 *   2. the operator-observed and host-resolved sessions — used only when
 *      they AGREE with each other (and with the live authority when one
 *      exists);
 *   3. otherwise the session is left UNBOUND and the contradiction is
 *      classified, so a contradictory observation never becomes a
 *      silently chosen scope;
 *   4. a HISTORICAL session is deliberately WITHHELD: it is bound for
 *      historical attribution only, and the existing seal contract has
 *      no provenance value that could carry it truthfully.
 */
function resolveCapturedSession(
	input: ManualCaptureInput,
	identityResolution: ManualIncidentIdentityResolution,
	capturedTaskId: string | undefined,
): {
	readonly sessionId: string | undefined
	readonly provenance: ManualIncidentSessionProvenance
	readonly contradiction: boolean
	/**
	 * MC-01A: the RETAINED HISTORICAL session, bound for ATTRIBUTION of
	 * already-retained evidence only.
	 *
	 * It is deliberately kept OUT of `sessionId`: the captured session
	 * drives LIVE acquisition, and a historical identity must never
	 * acquire live state. It is `undefined` unless the resolution is an
	 * unambiguous historical one that owns the subject task.
	 */
	readonly attributionSessionId: string | undefined
} {
	const nonEmpty = (value: string | undefined): string | undefined =>
		typeof value === "string" && value.length > 0 ? value : undefined
	// ACT-CLINEMM-TEL-04 — bounded continuation (A2).
	//
	// A SESSION IS ATTRIBUTED TO THE TASK THAT OWNED IT.
	//
	// A session observed under ANOTHER task is WITHHELD, never bound: the
	// session scopes WHICH records are sealed, so binding the session of a
	// different task would attribute that execution's records to this
	// incident. The operator-selected subject wins over the host-resolved
	// one, so a host that resolved a DIFFERENT task (the operator's task
	// changed between the click and the request) describes a foreign
	// execution and contributes no session.
	const ownedBySubject = (taskId: string | undefined, session: string | undefined): string | undefined =>
		capturedTaskId !== undefined && taskId === capturedTaskId ? session : undefined
	const liveSession =
		identityResolution.kind === "live" && identityResolution.taskId === capturedTaskId
			? nonEmpty(identityResolution.sessionId)
			: undefined
	const historicalSession =
		identityResolution.kind === "historical" && identityResolution.taskId === capturedTaskId
			? nonEmpty(identityResolution.sessionId)
			: undefined
	const observedSession = ownedBySubject(input.operatorObservedTaskId, nonEmpty(input.operatorObservedSessionId))
	const hostSession = ownedBySubject(input.hostResolvedTaskId, nonEmpty(input.hostResolvedSessionId))

	// A contradiction is ANY pair of established sessions that disagree.
	// It is reported whichever authority then wins, so a real
	// disagreement is never erased by the acquisition choice.
	const established = [liveSession, observedSession, hostSession].filter((s): s is string => s !== undefined)
	const contradiction = new Set(established).size > 1

	if (liveSession !== undefined) {
		// A LIVE execution is the current authority: the historical
		// attribution is not needed, and it is never mixed into a live
		// binding.
		return { sessionId: liveSession, provenance: "CURRENT_EXECUTION", contradiction, attributionSessionId: undefined }
	}
	if (observedSession !== undefined && hostSession !== undefined && observedSession !== hostSession) {
		// Neither observed nor host-resolved session is authoritative over
		// the other: the acquisition binds NO session and the
		// contradiction stays classified.
		return { sessionId: undefined, provenance: "CONFLICTING", contradiction: true, attributionSessionId: undefined }
	}
	if (observedSession !== undefined) {
		return { sessionId: observedSession, provenance: "OBSERVED", contradiction, attributionSessionId: undefined }
	}
	if (hostSession !== undefined) {
		return { sessionId: hostSession, provenance: "HOST_RESOLVED", contradiction, attributionSessionId: undefined }
	}
	if (historicalSession !== undefined) {
		// MC-01A: the historical session is WITHHELD from the captured
		// session (live acquisition) and is bound for ATTRIBUTION only,
		// so the retained evidence of that execution can still be
		// selected without acquiring any live state.
		return {
			sessionId: undefined,
			provenance: "HISTORICAL_WITHHELD",
			contradiction,
			attributionSessionId: historicalSession,
		}
	}
	return { sessionId: undefined, provenance: "UNOBSERVED", contradiction: false, attributionSessionId: undefined }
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
export function sealManualEvidence(
	subject: ManualIncidentSubject,
	twlCapture?: import("./task-work-ledger/allocation-evidence").TwlAllocationCaptureResult | undefined,
	capacityCapture?: import("./observation-capacity-capture").ObservationCapacityCaptureResult | undefined,
	decisionCapture?: import("./execution-stagnation-decision-capture").ExecutionStagnationDecisionCaptureResult | undefined,
): AutomaticIncidentSealedEvidence {
	return sealIncidentEvidence(
		{
			taskId: subject.capturedTaskId,
			sessionId: subject.capturedSessionId,
			// MC-01A: the historical attribution session is a SEPARATE
			// dimension. It selects already-retained evidence and is
			// never the captured (live) session, so it cannot acquire
			// live state or promote a record to an exact scope.
			historicalAttributionSessionId: subject.attributionSessionId,
			identityProvenance: subject.identityProvenance,
		},
		twlCapture,
		capacityCapture,
		decisionCapture,
	)
}

/**
 * The manual incident id counter.
 */
let manualIncidentSeq = 0

/**
 * Mint a manual incident id.
 *
 * The id is internally generated and SAFE: it never embeds raw
 * user-supplied text, so it can be used directly as a directory name.
 */
function mintManualIncidentId(): string {
	manualIncidentSeq += 1
	return `manual-incident-${Date.now().toString(36)}-${manualIncidentSeq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1) —
 * C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED), bounded conservation
 * correction: the SOURCES whose evidence is a CRITICAL MINIMUM.
 *
 * A critical minimum is the smallest diagnostically useful representation
 * of a source: the CURRENT authoritative state snapshot. Two sources carry
 * exactly that shape, and both are SINGLETONS - one record that describes
 * the state of the system at the capture boundary.
 *
 *   - the Task Work Ledger allocation snapshot (`twl_allocation_telemetry`),
 *     which says how much allocation the subject had and how much it
 *     consumed, and
 *   - the observation-capacity diagnostic
 *     (`observation_capacity_diagnostic`), which says how much observation
 *     capacity was in use and how much settled.
 *
 * Neither record is a HISTORY: there is no earlier or later version of it
 * that is equally diagnostic. Dropping it is therefore never the correct
 * way to reclaim budget, because its cost is negligible and no replacement
 * exists.
 *
 * The COMPLETION FLIGHT RECORDER (`completion_incident_flight_recorder`)
 * is added by this C1 correction as the SMALLEST APPLICABLE PROTECTION for
 * already-eligible COMPLETION and LIFECYCLE evidence:
 *
 *   - it is an EXISTING canonical source (no new recorder, no new
 *     correlation identity, no new archive member): it is already in the
 *     canonical source catalogue and already in the inventory;
 *   - it is ALREADY ELIGIBLE: canonical, armed and subject-attributable.
 *     Its real producer scope is the exact scope, which is TASK_SCOPED for
 *     a manual report (whose epoch is UNOBSERVED)
 *     (incident-evidence-inventory.ts:1487, 1520);
 *   - it is the LIFECYCLE evidence of the capture itself: it is the record
 *     of what the completion path did, so emptying it leaves the archive
 *     unable to say whether the subject's completion ever happened; and
 *   - it is a MULTI-RECORD source, so it is protected by the EXISTING
 *     bounded leading slice (`CRITICAL_MINIMUM_RESERVED_RECORDS`), not by
 *     a whole-source reservation. It therefore cannot monopolize the
 *     reservation even if it grows into a history.
 *
 * The SESSION_SCOPED and HOST_SCOPED counter sources (the Elm completion
 * counters, the lifecycle-clear recorder, the cancel-liveness counters)
 * are deliberately NOT promoted: they carry no task identity, so they are
 * not the subject's evidence and must never consume the subject's
 * reserved minimum.
 */
const CRITICAL_MINIMUM_SOURCE_IDS: ReadonlySet<string> = new Set([
	TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
	OBSERVATION_CAPACITY_SOURCE_ID,
	FLIGHT_RECORDER_SOURCE_ID,
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F4): the per-blocker
	// containment provenance (failure classification, terminal publication,
	// blocking-set membership and recovery lifecycle) is the scarce CAUSAL
	// capsule. It is bounded and must be conserved before bulk telemetry.
	"background_job_liveness_authority",
])

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F4): the bounded causal
 * quota per source. The causal capsule is small and bounded; a source that
 * holds it reserves up to this many newest records (never unbounded). Every
 * other critical source keeps the incumbent single-record reservation.
 */
const CAUSAL_MINIMUM_SOURCE_IDS: ReadonlySet<string> = new Set(["background_job_liveness_authority"])
const CAUSAL_MINIMUM_RESERVED_RECORDS = 16

/**
 * ACT-CLINEMM-IEBC-01-C2 (W3) — the SUBORDINATE DIAGNOSTIC MINIMUM.
 *
 * A FIXED, NARROW, ORDERED allowlist of four diagnostically essential
 * singleton snapshots that the 2026-12-28 operator incident proved were
 * being drained by the snapshot byte bound exactly like bulk history:
 *
 *   1. `execution_stagnation_decision_snapshot` — the capture-time /
 *      session decision accounting snapshot (SESSION_SCOPED; NOT
 *      task-authoritative);
 *   2. `dogfood_feature_configuration` — the already-acquired ACTIVE
 *      host/profile configuration (HOST_SCOPED; NOT per-task proof of
 *      activation);
 *   3. `hep_twl_allocation_shadow_availability` — the captured host
 *      classification of the TWL allocation shadow (HOST_SCOPED);
 *   4. `hep_compaction_shadow_availability` — the same scoped contextual
 *      availability distinction for the compaction shadow (HOST_SCOPED).
 *
 * This is intentionally NOT a generic privilege for every session/host
 * counter: a source that is not in this exact set can never be promoted by
 * this mechanism. The reservation is a FLOOR, not a ceiling, and it is
 * SUBORDINATE to the incumbent `CRITICAL_MINIMUM_SOURCE_IDS` tier: an
 * incumbent feasible minimum is secured FIRST, and a diagnostic candidate
 * is admitted only when the whole admitted set (incumbent + diagnostic)
 * still fits. Nothing here grants task attribution to HOST_SCOPED or
 * SESSION_SCOPED evidence: the scope reported in the archive is unchanged.
 */
const DIAGNOSTIC_MINIMUM_SOURCE_IDS: ReadonlySet<string> = new Set([
	EXECUTION_STAGNATION_DECISION_SOURCE_ID,
	DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID,
	HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID,
	HEP_SHADOW_AVAILABILITY_SOURCE_ID,
])

/**
 * ACT-CLINEMM-IEBC-01-C2 (W3): whether a source is a SUBORDINATE
 * diagnostic minimum.
 *
 * The predicate is deliberately a NARROW ALLOWLIST: only the four
 * canonical source ids qualify, so no arbitrary host/session counter is
 * ever admitted by this mechanism. `IDENTITY_UNBOUND` stays excluded (a
 * source with no identity cannot be the authorized snapshot of anything).
 */
function isDiagnosticMinimumSource(entry: { readonly sourceId: string; readonly identityScope: string }): boolean {
	if (!DIAGNOSTIC_MINIMUM_SOURCE_IDS.has(entry.sourceId)) {
		return false
	}
	return entry.identityScope !== "IDENTITY_UNBOUND"
}

function reservedRecordsFor(sourceId: string, length: number): number {
	const quota = CAUSAL_MINIMUM_SOURCE_IDS.has(sourceId) ? CAUSAL_MINIMUM_RESERVED_RECORDS : CRITICAL_MINIMUM_RESERVED_RECORDS
	return Math.min(quota, length)
}

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-C): the CAUSAL
 * CAPSULE selector.
 *
 * WHY THE C1 RESERVATION WAS NOT ENOUGH
 * -------------------------------------
 *
 * C1 reserved the 16 NEWEST `background_job_liveness_authority` records. That
 * is a SOURCE quota, not a CAUSAL selection: 16 newer same-session rows about
 * something else (an activity insert, a prior episode) displace the OLDER
 * record that actually classifies THIS incident's blocker. The reservation
 * protected the source and lost the subject's evidence.
 *
 * THE SELECTION
 * -------------
 *
 * Deterministic, bounded (the incumbent quota is unchanged), priority-ordered
 * and stable:
 *
 *   1. a CAUSAL record bound to a positively attributed blocker
 *      (failure classification, terminal publication, blocking set,
 *      reconciliation outcome);
 *   2. a blocking-set record whose membership names a blocker;
 *   3. any other record bound to a blocker;
 *   4. a session-context causal record (weak scope — the row is not bound to
 *      a blocker identity);
 *   5. any other session-context record;
 *   6. everything else.
 *
 * Within one priority the NEWER record wins (stable: the original index is the
 * tie-break, so the same acquisition always yields the same capsule).
 *
 * When authoritative membership is UNKNOWN (no blocking job id was captured)
 * no record is promoted to "positively bound": the selection degrades to
 * session context and the capsule says so.
 */
const CAUSAL_CAPSULE_EVENTS: ReadonlySet<string> = new Set([
	"containment_failure_classified",
	"containment_terminal_state_published",
	"containment_ledger_blocking_set",
	"command_job_containment_reconciled",
])

interface CausalCapsuleRecordFacts {
	readonly event: string | undefined
	readonly jobId: string | undefined
	readonly ownerSessionId: string | undefined
	readonly activeSessionId: string | undefined
	readonly blockingJobIds: readonly string[] | undefined
}

function causalCapsuleFacts(raw: unknown): CausalCapsuleRecordFacts {
	const record = (raw ?? {}) as Record<string, unknown>
	return {
		event: typeof record.event === "string" ? record.event : undefined,
		jobId: typeof record.jobId === "string" ? record.jobId : undefined,
		ownerSessionId: typeof record.ownerSessionId === "string" ? record.ownerSessionId : undefined,
		activeSessionId: typeof record.activeSessionId === "string" ? record.activeSessionId : undefined,
		blockingJobIds: Array.isArray(record.blockingJobIds)
			? (record.blockingJobIds.filter((id) => typeof id === "string") as readonly string[])
			: undefined,
	}
}

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * whether a source's records are a CRITICAL MINIMUM.
 *
 * A source qualifies when it holds the kind of record the critical
 * minimum is defined over: a bounded, low-volume STATE snapshot. The
 * predicate is deliberately SHAPE-based rather than a hardcoded
 * per-source list alone, so a source that is not part of the canonical
 * set is never silently promoted, and a canonical source that has become
 * a high-volume HISTORY is not mistaken for a snapshot.
 *
 * The critical minimum is expressed as "the source's own records are worth
 * preserving", not as a record count: the allocator keeps the WHOLE
 * source when the source is a singleton, and otherwise keeps a bounded
 * leading slice of it.
 */
function isCriticalMinimumSource(entry: { readonly sourceId: string; readonly identityScope: string }): boolean {
	if (!CRITICAL_MINIMUM_SOURCE_IDS.has(entry.sourceId)) {
		return false
	}
	// DIAGNOSTIC PRIORITY AND IDENTITY ATTRIBUTION ARE INDEPENDENT (P0).
	//
	// The incumbent predicate collapsed two orthogonal questions into one:
	// "is this source a critical minimum?" and "is this source the subject's
	// own evidence?". The second question does not belong here. It made the
	// canonical observation-capacity diagnostic — a HOST_SCOPED producer —
	// ineligible for the reservation, so a source the CANONICAL CATALOGUE
	// already authorizes as part of the critical minimum was silently
	// unprotected, and the capacity snapshot was drained by budget pressure
	// exactly like a high-volume history.
	//
	// The two axes are separated:
	//
	//   - DIAGNOSTIC PRIORITY is decided HERE, by membership of the
	//     canonical `CRITICAL_MINIMUM_SOURCE_IDS` set under the source's
	//     ACTUAL identity scope. Only a CANONICAL source can qualify, so no
	//     arbitrary host-scoped source is ever promoted by this predicate.
	//
	//   - IDENTITY ATTRIBUTION remains exactly where it already was: the
	//     producer records the scope truthfully (`identityScope`), the
	//     archive reports it truthfully, and the omission/loss rules key on
	//     the source's OWN scope. A HOST_SCOPED source is still reported as
	//     host-scoped contextual evidence and is still never claimed to be
	//     the subject's own evidence. Nothing about the scope is changed
	//     here — only whether the source's DIAGNOSTICALLY CRITICAL records
	//     are worth reserving.
	//
	// The observation-capacity diagnostic is HOST_SCOPED BY ITS OWN
	// PRODUCER CONTRACT: it carries the live coordinator's capacity,
	// reservation, representation and recovery counts with no task identity
	// (incident-evidence-inventory.ts:1937-1939). That is precisely why it
	// is worth reserving — it is the only record of how much observation
	// capacity the host had and how much of it settled — and it is
	// precisely why it must not be presented as the subject's own evidence.
	//
	// `IDENTITY_UNBOUND` stays excluded: a source that carries no identity
	// at all cannot be the authorized canonical snapshot of anything.
	return entry.identityScope !== "IDENTITY_UNBOUND"
}

export interface CausalCapsuleSelection {
	/** The protected record indices, ascending. */
	readonly indices: readonly number[]
	/**
	 * The positively attributed blockers for which the capsule holds NO
	 * causal record at all. Empty when every blocker is covered or when the
	 * membership is unknown.
	 */
	readonly omittedBlockerJobIds: readonly string[]
	/** Whether the blocking membership was known when the capsule was built. */
	readonly membershipKnown: boolean
}

export function selectCausalCapsule(
	incident: AutomaticIncident,
	records: readonly unknown[],
	quota: number,
): CausalCapsuleSelection {
	const blockers = new Set(incident.blockingJobIds)
	const membershipKnown = blockers.size > 0
	const sessionId =
		typeof incident.identity.sessionId === "string" && incident.identity.sessionId !== "UNOBSERVED"
			? incident.identity.sessionId
			: undefined
	const ranked: { readonly index: number; readonly priority: number }[] = []
	for (let index = 0; index < records.length; index += 1) {
		const facts = causalCapsuleFacts(records[index])
		const causal = facts.event !== undefined && CAUSAL_CAPSULE_EVENTS.has(facts.event)
		// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-C): a record
		// whose owner session CONTRADICTS the incident's session is CONTEXT —
		// it never outranks the subject's own rows, even when its job id
		// happens to match. The reconciliation join requires BOTH the job id
		// and the owner session, so a foreign-session row is not attributable
		// to this subject's hold.
		const foreignSession = sessionId !== undefined && facts.ownerSessionId !== undefined && facts.ownerSessionId !== sessionId
		const boundToBlocker = !foreignSession && facts.jobId !== undefined && blockers.has(facts.jobId)
		const blockingSetNamesBlocker =
			!foreignSession &&
			facts.event === "containment_ledger_blocking_set" &&
			(facts.blockingJobIds?.some((id) => blockers.has(id)) ?? false)
		const sessionContext =
			(sessionId !== undefined && facts.ownerSessionId === sessionId) ||
			(sessionId !== undefined && facts.activeSessionId === sessionId)
		let priority: number
		if (boundToBlocker && causal) {
			priority = 0
		} else if (blockingSetNamesBlocker) {
			priority = 1
		} else if (boundToBlocker) {
			priority = 2
		} else if (sessionContext && causal) {
			priority = 3
		} else if (sessionContext) {
			priority = 4
		} else {
			priority = 5
		}
		ranked.push({ index, priority })
	}
	// Deterministic: priority ascending, then the NEWER record (higher index)
	// first. The comparator is total, so the same acquisition always yields
	// the same capsule.
	ranked.sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : b.index - a.index))
	const chosen = ranked.slice(0, Math.max(0, quota)).map((r) => r.index)
	chosen.sort((a, b) => a - b)
	const covered = new Set<string>()
	for (const index of chosen) {
		const facts = causalCapsuleFacts(records[index])
		if (facts.jobId !== undefined && blockers.has(facts.jobId)) {
			covered.add(facts.jobId)
		}
		if (facts.event === "containment_ledger_blocking_set") {
			for (const id of facts.blockingJobIds ?? []) {
				if (blockers.has(id)) {
					covered.add(id)
				}
			}
		}
	}
	const omittedBlockerJobIds = membershipKnown ? [...blockers].filter((id) => !covered.has(id)).sort() : []
	return { indices: chosen, omittedBlockerJobIds, membershipKnown }
}

/**
 * The protected record INDICES of one inventory entry.
 *
 * A causal-capsule source protects the capsule the SELECTOR chose; every other
 * critical source protects the incumbent newest-records slice.
 */
function protectedRecordIndices(incident: AutomaticIncident, entry: SealedEvidenceSourceEntry): Set<number> {
	const records = entry.records ?? []
	const indices = new Set<number>()
	if (CAUSAL_MINIMUM_SOURCE_IDS.has(entry.sourceId)) {
		for (const index of selectCausalCapsule(incident, records, CAUSAL_MINIMUM_RESERVED_RECORDS).indices) {
			indices.add(index)
		}
		return indices
	}
	const reserved = reservedRecordsFor(entry.sourceId, records.length)
	for (let index = Math.max(0, records.length - reserved); index < records.length; index += 1) {
		indices.add(index)
	}
	return indices
}

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * the number of records of a critical source that are reserved from the
 * budget.
 *
 * A singleton state snapshot is reserved WHOLE: there is no smaller useful
 * representation of "the allocation at the capture boundary". A
 * multi-record critical source is reserved down to a bounded leading slice,
 * so a source that grows into a history cannot itself monopolize the
 * reservation.
 */
const CRITICAL_MINIMUM_RESERVED_RECORDS = 1

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * the divisor of the PROPORTIONAL history trim.
 *
 * A non-critical source that holds N records gives up
 * `ceil(N / HISTORY_TRIM_DIVISOR)` records per trimming pass. The divisor
 * bounds the number of passes a large history needs to converge: the
 * retained count shrinks geometrically, so reclaiming a megabyte takes a
 * handful of passes rather than a thousand.
 *
 * It is a STRUCTURAL constant, not a percentage of the budget: the
 * applicable byte bound is unchanged, and no record is dropped that the
 * incumbent rule would not also have dropped once the snapshot was over
 * the bound.
 */
const HISTORY_TRIM_DIVISOR = 4

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * whether a CANDIDATE SET of critical reservations fits within the
 * per-incident byte bound.
 *
 * C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED): the incumbent check asked
 * "does this ONE source's records fit on their own?" — and therefore never
 * established whether the COMBINED reserved minimum plus the incident's own
 * metadata fits. Two singleton critical snapshots that each fit
 * INDIVIDUALLY can exceed the bound TOGETHER, and the incumbent rule kept
 * both, so the persister refused the artifact.
 *
 * The repair measures the ACTUAL INCIDENT REPRESENTATION: the candidate
 * reservations are applied to the real sealed inventory, and the resulting
 * incident is measured with the SAME function the persister uses
 * (`automaticIncidentPersistedByteLength`, i.e. the indented JSON document
 * the durable store writes). That measurement therefore INCLUDES:
 *
 *   - every reserved critical source's records,
 *   - every reserved source's ENTRY METADATA (the source id, its
 *     membership, availability, identity scope, counts, loss flag and
 *     reason), and
 *   - the incident's OWN metadata (its identity, observations, coverage,
 *     reconciliation timeline and loss ledger).
 *
 * A reservation that does not fit in that representation is not feasible,
 * no matter how small its records are on their own.
 *
 * The measure is the ACTUAL serialized UTF-8 cost, not a JavaScript string
 * length: a multi-byte character costs more than one byte, and the bound is
 * expressed in bytes.
 */
function criticalReservationsFit(
	incident: AutomaticIncident,
	sealed: AutomaticIncidentSealedEvidence,
	candidates: readonly { readonly entry: SealedEvidenceSourceEntry; readonly reserved: number }[],
	policy: IncidentBudgetPolicy,
): boolean {
	if (candidates.length === 0) {
		return true
	}
	// Build the candidate incident: the SAME incident, with each candidate
	// source reduced to its reservation and every OTHER source's RECORDS
	// removed.
	//
	// The other sources' RECORDS are removed because the HISTORY streams
	// are what YIELD to the reservation: they are the only streams that
	// can, because they hold thousands of interchangeable records. The
	// feasibility question is therefore "does the reservation survive
	// once the history has given way?", and the history's contribution to
	// that answer is exactly zero — it is dropped first, by design.
	//
	// Everything else is KEPT and therefore counted:
	//
	//   - the reserved sources' records and their ENTRY METADATA,
	//   - the other sources' ENTRY METADATA (the source id, membership,
	//     availability, identity scope, counts, loss flag and reason), and
	//   - the incident's OWN metadata (identity, observations, coverage,
	//     reconciliation timeline and loss ledger).
	//
	// The result is measured as the persister would measure it, so the
	// answer is the REAL persisted-byte cost of keeping the reservation.
	const candidateEntries = sealed.sources.inventory?.entries.map((entry) => {
		const candidate = candidates.find((c) => c.entry === entry)
		if (!candidate) {
			return { ...entry, records: [], selectedRecordCount: 0 }
		}
		// IEBC-01 RETENTION-DIRECTION CORRECTION: the reservation measures
		// the records the trim ACTUALLY RETAINS.
		//
		// The producers deliver their records in CHRONOLOGICAL order —
		// the oldest record first, the newest last — so the incident's
		// actual abort, terminal transition and completion decision live
		// at the TAIL of the array, not at its head.
		//
		// The reservation therefore keeps the NEWEST `reserved` records
		// (the array's TAIL), which is exactly the set the corrected trim
		// retains: the feasibility measurement and the retention decision
		// are now made over the SAME records. Measuring the HEAD while the
		// trim keeps the TAIL would let the reservation be admitted on the
		// strength of records the trim would then discard.
		// ACT-...-C1-C1 (P1-C): the CAUSAL capsule source reserves the records
		// its SELECTOR chose — not the newest suffix. Measuring the suffix
		// would admit a reservation over records the trim does not actually
		// keep, and would keep the 16 newest unrelated rows instead of the
		// blocker's causal facts.
		const records = CAUSAL_MINIMUM_SOURCE_IDS.has(entry.sourceId)
			? (() => {
					const all = entry.records ?? []
					const kept = protectedRecordIndices(incident, entry)
					return all.filter((_, i) => kept.has(i))
				})()
			: (entry.records?.slice(-candidate.reserved) ?? [])
		return {
			...entry,
			records,
			selectedRecordCount: records.length,
		}
	})
	const candidateSealed: AutomaticIncidentSealedEvidence = {
		...sealed,
		sources: {
			...sealed.sources,
			inventory: sealed.sources.inventory
				? { ...sealed.sources.inventory, entries: candidateEntries ?? [] }
				: sealed.sources.inventory,
		},
	}
	return automaticIncidentPersistedByteLength({ ...incident, sealedEvidence: candidateSealed }) <= policy.perIncidentBytes
}

/**
 * Enforce the per-incident byte bound on a manual incident.
 *
 * The sealed evidence is part of the incident, so it MUST be accounted
 * for in the 2 MiB per-incident bound. When the bound is exceeded, the
 * OLDEST sealed records are dropped FIRST and the number of dropped
 * records is reported explicitly: an array is NEVER silently truncated.
 *
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * the trimming is now a TWO-STAGE, BOUNDED selection.
 *
 *   STAGE A - CRITICAL MINIMUM. The critical state snapshots are reserved
 *   BEFORE any history is dropped. They are the cheapest and the most
 *   diagnostic evidence in the archive, and no other record can stand in
 *   for them.
 *
 *   STAGE B - REMAINING EVIDENCE. Whatever capacity is left is allocated
 *   to the remaining evidence. The high-volume HISTORY streams absorb the
 *   pressure, because they are the only streams that CAN: they hold
 *   thousands of interchangeable records, so dropping one of them loses
 *   less than dropping the single record that states the system's state.
 *
 * THE DEFECT THIS REPAIRS: the incumbent rule dropped ONE record from
 * EVERY entry per pass. That uniform rule drained a SINGLETON authority
 * stream exactly as fast as it drained a 6,000-record model-behavior
 * stream, so the singleton was always the first casualty - even though it
 * fit within the budget a thousand times over.
 *
 * C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED), NUMERICAL RECONCILIATION: the
 * historical figures this comment previously quoted are NOT carried by any
 * existing execution receipt. The receipt search over
 * `.factory/evidence/` (ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01,
 * ACT-CLINEMM-TEL-03/04/05) finds no record of the incident id
 * `manual-incident-mxbto35r-3-1du3bp`, and no receipt states the
 * "1 acquired / 1 eligible / 0 exported" or "2,138 of 2,205 eligible
 * records (89.2% of the exported bytes)" figures. Those numbers therefore
 * remain UNVERIFIED against any execution receipt, and the attribution
 * they carried is not reproducible from the repository's own evidence.
 *
 * They are RESTATED here as the REPORTED shape of the defect, explicitly
 * marked as unreconciled, and the DEFECT ITSELF is carried by the
 * executable witness instead: the witness reproduces the mechanism
 * directly — a uniform per-entry drop empties a singleton exactly as fast
 * as a high-volume history — and the C1 discriminators establish the two
 * properties the reported figures were meant to illustrate (the bound is
 * respected, and the feasible critical evidence is conserved).
 *
 * The bound itself is UNCHANGED: the same `MAX_INCIDENT_BYTES`, measured
 * the same way, over the same persisted form (I01).
 */
/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * the ENFORCED per-incident byte bound of a manual incident.
 *
 * This is the production allocator. It is exported so a witness can drive
 * the REAL budgeting path with a synthetic sealed inventory: the manual
 * capture seals its own evidence from the LIVE collectors, so a
 * deterministic fixture can only reach the allocator through this seam.
 *
 * The seam is the allocator itself, not a stand-in: the witnesses that use
 * it exercise exactly the code the operator path runs.
 */
export function enforceManualIncidentByteBound(
	incident: AutomaticIncident,
	policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy(),
): AutomaticIncident {
	return enforceManualByteBound(incident, policy)
}

function enforceManualByteBound(incident: AutomaticIncident, policy: IncidentBudgetPolicy): AutomaticIncident {
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5):
	// the bound is enforced over the bytes the PERSISTER measures.
	//
	// The pre-correction code measured the COMPACT JSON form while the
	// durable store measures the INDENTED document it actually writes.
	// A snapshot that passed the bound was therefore REFUSED by the
	// persister: the capture reported a persistence failure even
	// though a bounded snapshot existed that would have fit.
	//
	// ACT-CLINEMM-IEBC-01-C2: the bound is the effective policy's P, and
	// the final loss metadata is INCLUDED in the measurement so the
	// materialized document fits AFTER the loss has been recorded.
	// ACT-CLINEMM-IEBC-01-C3 (R01): THE EXACT FINAL REPRESENTATION GOVERNS.
	//
	// The pre-correction bound measured a CLONE of the candidate with
	// `loss: true` FORCED. `"true"` is one UTF-8 byte shorter than `"false"`,
	// so a document whose ACTUAL representation was exactly one byte OVER the
	// bound measured as fitting — and the ORIGINAL object was then returned
	// UNCHANGED, still carrying `loss: false`. The allocator presented as
	// admitted a document the real persister refuses.
	//
	// Two corrections follow, and both are required:
	//
	//   - the ORIGINAL object is measured with ITS OWN loss metadata, so a
	//     document that fits as-is is returned untouched and a document that
	//     does NOT fit is actually trimmed; and
	//
	//   - once a trim has happened, the ACTUAL final candidate — the trimmed
	//     document WITH the truncation count and the loss disposition that
	//     are about to be recorded — is what is measured, so the admitted
	//     document never overshoots the bound through metadata growth
	//     (including the digit growth of the truncation counter).
	//
	// A document that cannot be trimmed (nothing left to yield) is returned
	// with its HONEST metadata — no loss is invented to make it one byte
	// smaller — and the persistence layer refuses it explicitly.
	const withTruncationLoss = (candidate: AutomaticIncident, truncs: number): AutomaticIncident =>
		truncs === 0
			? candidate
			: {
					...candidate,
					loss: {
						...candidate.loss,
						incidentSnapshotTruncations: candidate.loss.incidentSnapshotTruncations + truncs,
						loss: true,
					},
				}
	if (automaticIncidentPersistedByteLength(incident) <= policy.perIncidentBytes) {
		return incident
	}
	let working = incident
	let truncations = 0
	let admitted = incident
	while (true) {
		const sealed = working.sealedEvidence
		if (!sealed) {
			break
		}
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5):
		// the bound is enforced over the WHOLE snapshot.
		//
		// The seal now carries the complete canonical inventory, so the
		// retained evidence - not only the phase-writer array - is what
		// fills the budget. The OLDEST records are dropped first, from
		// the inventory's own record arrays, and the number of dropped
		// records is reported explicitly: an array is NEVER silently
		// truncated, and the loss is never hidden behind a claim of
		// durable completeness.
		const trimmed = trimSealedEvidenceOldestFirst(working, sealed, policy)
		if (!trimmed || trimmed.dropped <= 0) {
			// Nothing left to drop: the observation itself is the
			// remainder. The persistence layer refuses an oversized
			// artifact, and the capture is reported as failed.
			break
		}
		working = { ...working, sealedEvidence: trimmed.sealed }
		truncations += trimmed.dropped
		// Measure the ACTUAL final candidate the caller would receive: the
		// trimmed document WITH the truncation count and loss disposition.
		admitted = withTruncationLoss(working, truncations)
		if (automaticIncidentPersistedByteLength(admitted) <= policy.perIncidentBytes) {
			break
		}
	}
	return admitted
}

/**
 * Drop the OLDEST retained records until the snapshot fits.
 *
 * The trimming walks the sealed evidence in its own order: the
 * phase-writer array first, then each inventory entry's record array.
 * It reports how many records it dropped.
 *
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01) (W1):
 * the trimming is now RESERVATION-AWARE.
 *
 * A CRITICAL source (the TWL allocation snapshot and the observation
 * capacity snapshot) is not dropped while its reserved minimum still
 * fits. The trimming therefore drains the HISTORY streams - the ones that
 * hold thousands of interchangeable records - before it touches a
 * singleton state snapshot.
 *
 * This is the repair for the starvation the incumbent uniform rule
 * caused: dropping ONE record from EVERY entry per pass emptied the
 * singletons on the first pass, while the high-volume stream kept
 * thousands of records.
 *
 * DETERMINISM (I07): the reservation is derived from the entry's own
 * shape and the inventory's order, never from map iteration order or from
 * the order in which the sources happened to be registered. The same
 * captured input always yields the same selection.
 */
function trimSealedEvidenceOldestFirst(
	incident: AutomaticIncident,
	sealed: AutomaticIncidentSealedEvidence,
	policy: IncidentBudgetPolicy,
): { readonly sealed: AutomaticIncidentSealedEvidence; readonly dropped: number } | undefined {
	let dropped = 0
	const phaseWriters = sealed.sources.phaseWriters as readonly unknown[]
	let nextPhaseWriters = phaseWriters
	if (phaseWriters.length > 0) {
		nextPhaseWriters = phaseWriters.slice(1)
		dropped += 1
	}
	const inventory = sealed.sources.inventory
	if (inventory) {
		let changed = false
		// ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01)
		// (W1) — C1 (HALT_CRITICAL_MINIMUM_NOT_CONSERVED):
		// the CRITICAL MINIMUM RESERVATION SET is decided COLLECTIVELY.
		//
		// The incumbent code decided each critical source INDEPENDENTLY,
		// asking only "do THIS source's own records fit on their own?".
		// That established nothing about whether the COMBINED reservation
		// plus the incident's own metadata fits, and it coupled the sources
		// through a shared `criticalYielded` flag: an oversized EARLIER
		// source disabled the protection of a FEASIBLE LATER source.
		//
		// The repair removes both defects:
		//
		//   - feasibility is measured on the ACTUAL INCIDENT
		//     REPRESENTATION (records + entry metadata + incident
		//     metadata), so two singletons that each fit individually but
		//     exceed the bound TOGETHER are correctly detected; and
		//   - the reservation set is computed as a whole, so one source's
		//     infeasibility can never silently disable another source's
		//     feasible reservation.
		//
		// The set is computed by a DETERMINISTIC procedure: the candidates
		// are considered in the INVENTORY's own order, and a candidate is
		// admitted only when the whole set admitted SO FAR fits in the
		// actual incident representation. An oversized source is infeasible
		// on its own terms and is dropped, while a feasible source is
		// admitted whenever the set that contains it fits — so an
		// oversized source never silently disables a feasible one.
		//
		// A source that is dropped because its reservation does not fit is
		// disclosed as a RECORD LOSS (EVICTED + an explicit byte-bound
		// reason), never as an identity mismatch.
		const criticalCandidates = inventory.entries
			.map((entry, index) => ({ entry, index }))
			.filter(({ entry }) => isCriticalMinimumSource(entry) && (entry.records?.length ?? 0) > 0)
			.map(({ entry, index }) => ({
				entry,
				index,
				reserved: reservedRecordsFor(entry.sourceId, entry.records?.length ?? 0),
			}))
		// The ADMITTED reservation set. A candidate is admitted only when
		// the set containing it fits within the bound.
		const admitted = new Set<number>()
		let admittedCandidates: { readonly entry: SealedEvidenceSourceEntry; readonly reserved: number }[] = []
		for (const candidate of criticalCandidates) {
			const trial = [...admittedCandidates, { entry: candidate.entry, reserved: candidate.reserved }]
			if (criticalReservationsFit(incident, sealed, trial, policy)) {
				admittedCandidates = trial
				admitted.add(candidate.index)
			}
		}
		// ACT-CLINEMM-IEBC-01-C2 (W3): the SUBORDINATE DIAGNOSTIC tier.
		//
		// The four diagnostically essential singleton snapshots (the
		// execution-stagnation decision snapshot, the dogfood feature
		// configuration, and the two HEP shadow availability
		// classifications) are reserved AFTER the incumbent critical
		// minimum above is secured. A diagnostic candidate is admitted
		// only when the WHOLE set admitted so far — incumbent minima
		// PLUS the diagnostic candidates admitted so far — still fits.
		//
		// This is a fixed, narrow, ordered allowlist (NOT a generic
		// privilege for session/host counters). A diagnostic candidate
		// that cannot fit is omitted with an individually correct reason
		// and does NOT disable a later, smaller, feasible candidate:
		// an oversized context record can never grandfather a too-large
		// aggregate.
		// ACT-CLINEMM-IEBC-01-C3 (R04): the diagnostic tier is iterated in its
		// DECLARED PRIORITY ORDER, not in inventory entry order.
		//
		// The subordinate allowlist is an ORDERED set (stagnation snapshot,
		// dogfood configuration, TWL shadow, HEP compaction shadow) and the
		// reservation is a whole-set feasibility decision: under tight
		// collective feasibility an earlier candidate can exclude a later one.
		// Iterating the candidates in inventory order therefore made the
		// retained diagnostic depend on the physical order the producers
		// happened to seal — the motivating incident placed the TWL shadow
		// BEFORE the dogfood configuration, so the lower-priority source was
		// admitted first and the higher-priority one became infeasible.
		//
		// The declared priority is now authoritative; the inventory index is
		// only the deterministic tie-break (two entries of the same source
		// keep their relative acquisition order). Emitted source/record order
		// is unchanged: `inventory.entries` is still read in its own order
		// when the entries are materialized.
		const diagnosticPriorityOrder = [...DIAGNOSTIC_MINIMUM_SOURCE_IDS]
		const diagnosticCandidates = inventory.entries
			.map((entry, index) => ({ entry, index }))
			.filter(({ entry }) => isDiagnosticMinimumSource(entry) && (entry.records?.length ?? 0) > 0)
			.map(({ entry, index }) => ({
				entry,
				index,
				reserved: reservedRecordsFor(entry.sourceId, entry.records?.length ?? 0),
			}))
			.sort((a, b) => {
				const rankA = diagnosticPriorityOrder.indexOf(a.entry.sourceId)
				const rankB = diagnosticPriorityOrder.indexOf(b.entry.sourceId)
				return rankA !== rankB ? rankA - rankB : a.index - b.index
			})
		for (const candidate of diagnosticCandidates) {
			const trial = [...admittedCandidates, { entry: candidate.entry, reserved: candidate.reserved }]
			if (criticalReservationsFit(incident, sealed, trial, policy)) {
				admittedCandidates = trial
				admitted.add(candidate.index)
			}
		}
		// The INFEASIBLE candidates: those whose reservation does not fit
		// in the actual incident representation. They are degraded
		// deterministically — dropped with an explicit record-loss reason.
		const infeasible = new Set<number>(
			[...criticalCandidates, ...diagnosticCandidates].filter((c) => !admitted.has(c.index)).map((c) => c.index),
		)
		const entries = inventory.entries.map((entry, index) => {
			if (!entry.records || entry.records.length === 0) {
				return entry
			}
			// ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01)
			// (W1): the CRITICAL MINIMUM RESERVATION.
			//
			// A critical source keeps its reserved minimum WHEN THE
			// RESERVATION IS FEASIBLE — that is, when the whole reserved
			// set fits within the bound in the actual incident
			// representation. A singleton state snapshot reserves its
			// WHOLE record set, because there is no smaller useful
			// representation of "the state at the capture boundary"; a
			// multi-record critical source reserves a bounded leading
			// slice.
			//
			// When the reservation is INFEASIBLE (Case B), the source is
			// degraded deterministically: its reservation is dropped and
			// the loss is disclosed, so the hard bound is never violated
			// and the reader learns why the critical evidence is absent.
			if (infeasible.has(index)) {
				changed = true
				dropped += entry.records.length
				return {
					...entry,
					records: [],
					selectedRecordCount: 0,
					availability: "EVICTED" as const,
					loss: true,
					reason: "this source's critical record did not fit within this incident's own snapshot byte bound, so it was dropped; this is a record loss and not an identity mismatch",
				}
			}
			if (admitted.has(index)) {
				const reserved = reservedRecordsFor(entry.sourceId, entry.records.length)
				const excess = entry.records.length - reserved
				if (excess === 0) {
					// The whole source IS the reserved minimum, and the
					// reservation is FEASIBLE: it is kept. The loss flag
					// still records that this capture's bound consumed
					// the rest of the budget.
					return entry
				}
				// The reservation is a MINIMUM, not a maximum.
				//
				// The bounded slice is the FLOOR the reservation
				// guarantees; it is not a ceiling on what the source may keep.
				// Truncating the source to exactly that slice here dropped the
				// remaining records WITHOUT letting them compete for the
				// budget that is left, so a source that was eligible, and whose
				// records still fit, was reduced to an arbitrary single record.
				//
				// The records beyond the slice are therefore RETAINED here and
				// left to the proportional trim below, which measures the
				// ACTUAL persisted incident and yields records only while the
				// bound demands it. The source keeps its diagnostically
				// meaningful minimum even when the budget is tight, and keeps
				// MORE when the budget allows it — the difference between a
				// reservation and a cap.
				//
				// The slice is what guarantees the minimum, so it is
				// never dropped here: the trim yields records only from AHEAD
				// of it (the OLDEST end).
				//
				// The `dropped` count is NOT incremented here: the records
				// beyond the slice are still held, and the trim reports what it
				// actually yields.
				//
				// The source therefore FALLS THROUGH to the trim below, which
				// measures the ACTUAL persisted incident and yields records
				// only while the bound demands it. Returning early here would
				// keep the source's whole record set for ever: the trimming
				// loop would never observe the source shrink, so it could never
				// converge, and the capture would never terminate.
				//
				// The trim keeps the reserved slice and yields only the
				// records AHEAD of it, so the minimum the reservation
				// guarantees survives every pass.
				changed = true
			}
			// ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01)
			// (W1): CASE B — a critical source whose reservation was not
			// admitted, or a non-critical source.
			//
			// The hard bound is absolute: an archive that exceeds it is
			// refused by the persister, so a snapshot that cannot fit must
			// give up its critical evidence rather than become undurable.
			// The loss is disclosed, so the reader learns that the critical
			// evidence was omitted and why.
			changed = true
			// ACT-CLINEMM-INCIDENT-EVIDENCE-BUDGET-CONSERVATION-01 (IEBC-01)
			// (W1): the HISTORY stream absorbs the pressure.
			//
			// The incumbent rule dropped exactly ONE record per entry per
			// pass. That is correct for a singleton and pathological for a
			// stream that holds thousands of records: reclaiming a
			// megabyte required a thousand passes, and every pass
			// re-measured the WHOLE document.
			//
			// The drop is therefore PROPORTIONAL to the source's size: a
			// source that holds N records gives up a share proportional to
			// N, so the large history converges in a bounded number of
			// passes while a small source still sheds its records first.
			//
			// The share is computed from the source's OWN record count, so
			// the selection is deterministic and independent of the order
			// the sources were registered in (I07).
			// An ADMITTED critical source keeps its RESERVED MINIMUM: the
			// bounded slice is the floor the reservation guarantees.
			// The trim therefore yields records only from BEYOND that slice,
			// never from the slice itself.
			//
			// IEBC-01 RETENTION-DIRECTION CORRECTION: the reserved slice is
			// the NEWEST record, not the oldest.
			//
			// The producers deliver their records in CHRONOLOGICAL order
			// (oldest first, newest last), so the incident's actual abort,
			// terminal transition and completion decision are the LAST
			// records of the array. The reserved slice must therefore be
			// taken from the TAIL: reserving the HEAD protected the
			// source's oldest facts and left the decision that the
			// incident exists to explain unprotected.
			//
			// This is also why the trim yields from the OLDEST end: the
			// oldest records are the ones the incident's own budget can
			// afford to lose, and the newest — the endpoint — are the ones
			// it cannot.
			const reservedFloor = admitted.has(index) ? reservedRecordsFor(entry.sourceId, entry.records.length) : 0
			const yieldable = entry.records.length - reservedFloor
			if (yieldable === 0) {
				// Nothing is left to yield: the source holds only its reserved
				// minimum, or it is already empty. There is nothing to drop,
				// so the entry is left UNCHANGED.
				//
				// Reporting a change here without dropping anything would make
				// the trimming loop spin forever: the incident would never
				// shrink, the loop would never observe progress, and the
				// capture would never terminate.
				return entry
			}
			const share = Math.max(1, Math.ceil(yieldable / HISTORY_TRIM_DIVISOR))
			const dropCount = Math.min(share, yieldable)
			dropped += dropCount
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
			// the PROJECTIONS are conserved when a record is dropped.
			//
			// The pre-correction code dropped the record and left every
			// projection untouched: the entry still claimed the OLD
			// selected count, still claimed AVAILABLE, and still
			// claimed no loss. The exported `evidence-index.json`
			// therefore asserted a completeness the snapshot no longer
			// had.
			//
			// The counts, the availability, the loss flag and the
			// reason are now DERIVED from the records that remain, so a
			// trimmed snapshot never overstates what it holds.
			//
			// IEBC-01 RETENTION-DIRECTION CORRECTION: the trim keeps the
			// TAIL of the acquisition and yields the OLDEST records.
			//
			// The producers deliver their records in CHRONOLOGICAL order
			// (oldest first, newest last), so the incident's actual abort,
			// terminal transition and completion decision are the LAST
			// records of the array. The pre-correction implementation
			// dropped the OLDEST records (`entry.records.slice(dropCount)`)
			// and therefore kept that endpoint; the regressed implementation
			// kept a PREFIX and therefore discarded the endpoint itself —
			// destroying precisely the record the incident exists to carry.
			//
			// The drop is taken from the OLDEST end, and the reserved floor
			// is the NEWEST record, so the two constraints are consistent:
			// the reservation protects the endpoint, and the trim yields
			// everything ahead of it.
			//
			// The retained records are therefore a SUFFIX of the
			// acquisition: the source's own most recent causal facts
			// survive, in order, and nothing is invented or reordered.
			// ACT-...-C1-C1 (P1-C): the CAUSAL capsule source yields the OLDEST
			// records that are NOT in its protected capsule, so the per-blocker
			// causal facts survive regardless of how many newer unrelated rows
			// compete for the quota. Every other source keeps the suffix rule.
			let records: readonly unknown[]
			if (admitted.has(index) && CAUSAL_MINIMUM_SOURCE_IDS.has(entry.sourceId)) {
				const protectedSet = protectedRecordIndices(incident, entry)
				const yieldableIndices: number[] = []
				for (let i = 0; i < entry.records.length; i += 1) {
					if (!protectedSet.has(i)) {
						yieldableIndices.push(i)
					}
				}
				const drop = new Set(yieldableIndices.slice(0, dropCount))
				records = entry.records.filter((_, i) => !drop.has(i))
			} else {
				records = entry.records.slice(dropCount)
			}
			const selectedRecordCount = records.length
			return {
				...entry,
				records,
				selectedRecordCount,
				// IEBC-01 (W1): the availability of an EMPTIED source is
				// `EVICTED`, not `ENABLED_NO_EVENTS`.
				//
				// `ENABLED_NO_EVENTS` is the classification the inventory
				// uses for a source that genuinely produced NO record.
				// Reusing it here made the archive unable to distinguish
				// "the source produced nothing" from "the source produced
				// records that THIS export discarded" (I04). `EVICTED` is
				// the existing canonical token for a source whose records
				// were destroyed, and the gap report already treats it as
				// a RECORD LOSS rather than as an omission.
				availability: selectedRecordCount > 0 ? entry.availability : "EVICTED",
				loss: true,
				// C1 — THE BYTE BOUND IS A RECORD LOSS, NOT AN IDENTITY
				// MISMATCH.
				//
				// The pre-correction code relabelled an emptied source as
				// `no_matching_records`. That label is a claim about the
				// SUBJECT's identity: it says the subject's records were
				// never in the ring. When THIS capture's own byte bound
				// removed them, that claim is FALSE, and the archive
				// reader cannot tell a snapshot loss from an identity
				// mismatch.
				//
				// The live incident `manual-incident-mxbnb4le-3-cmc67u`
				// is exactly that failure: six armed sources reported
				// `no_matching_records` while the incident's OWN snapshot
				// byte bound had dropped 649 records, and every one of
				// those sources' archive members was EMPTY.
				//
				// The reason now NAMES the byte bound, so the reader can
				// discriminate:
				//
				//   - `no_matching_records` — the subject's identity never
				//     matched (a genuine identity mismatch), and
				//   - the byte-bound reason  — the subject's records were
				//     present and were dropped by this capture's bound.
				//
				// The subject's OWN record was retained at the capture
				// boundary and then dropped by the bound, so the source's
				// records were NOT absent for identity reasons. The
				// selection boundary is unchanged: no record is
				// re-admitted, no foreign record is admitted, and task
				// isolation is untouched.
				...(selectedRecordCount > 0
					? {}
					: {
							reason: "the subject's records were retained at this capture's boundary and were dropped by this incident's own snapshot byte bound, so this is a record loss and not an identity mismatch",
						}),
			}
		})
		if (changed) {
			const nextSealed: AutomaticIncidentSealedEvidence = {
				...sealed,
				sources: {
					...sealed.sources,
					phaseWriters: nextPhaseWriters,
					inventory: { ...inventory, entries },
				},
			}
			return { sealed: nextSealed, dropped }
		}
	}
	if (dropped === 0) {
		return undefined
	}
	return {
		sealed: { ...sealed, sources: { ...sealed.sources, phaseWriters: nextPhaseWriters } },
		dropped,
	}
}

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F1): the SESSION-SCOPED
 * reconciliation lifecycle retained for a manual report.
 *
 * A manual report has no barrier and no blocking membership, so a sink
 * record can never be joined `EXACT_BOUNDARY`. It is retained at the scope
 * it was actually produced under: `ownerSessionId === sessionId` is
 * SESSION_SCOPED, never incident-exact. A foreign session is never joined,
 * and when the session is `UNOBSERVED` nothing is joined.
 *
 * The retained timeline is bounded by the sink's own ring (512 records).
 */
function sessionScopedReconciliationTimeline(sessionId: string | undefined): readonly unknown[] {
	if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId === "UNOBSERVED") {
		return []
	}
	try {
		return getReconciliationDiagnosticRecords()
			.filter((record) => record.ownerSessionId === sessionId)
			.map((record) => ({ ...record, scope: "SESSION_SCOPED" as const }))
	} catch {
		return []
	}
}

/**
 * Capture a MANUAL incident.
 *
 * The capture:
 *
 *   1. resolves the subject binding (observed vs host-resolved),
 *   2. SEALS the applicable evidence (a copy, taken NOW),
 *   3. retains the incident in memory, and
 *   4. persists it when a persister is supplied.
 *
 * The acknowledgement states exactly which of those happened.
 */
export async function captureManualIncident(input: ManualCaptureInput): Promise<ManualCaptureResult> {
	const subject = resolveSubject(input)
	// ACT-CLINEMM-TEL-03: the TWL allocation telemetry is captured HERE, at
	// the manual capture boundary, and SEALED with the rest of the evidence.
	//
	// It is a COPY, so a later export carries the evidence that was
	// CAPTURED and never the ledger's state at export time.
	const twlCapture = captureIncidentTwlAllocation({
		taskId: subject.capturedTaskId,
		sessionId: subject.capturedSessionId,
	})
	// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2):
	// the observation-capacity diagnostic is captured HERE, at the
	// manual capture boundary, and SEALED with the rest of the evidence.
	//
	// It is a COPY, so a later export carries the state that was
	// CAPTURED and never the coordinator's state at export time.
	const capacityCapture = captureObservationCapacityDiagnostic()
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
	// the CAPTURE-TIME DECISION SNAPSHOT is captured HERE, at the manual
	// capture boundary, and SEALED with the rest of the evidence.
	//
	// It is a COPY of the ACTUAL CURRENTLY RETAINED DEC-01 decision
	// history and accounting, so a later export carries the evidence that
	// was CAPTURED and never the runtime's state at export time.
	//
	// It is acquired through the READER the caller supplies. When no live
	// runtime can be reached, the result is an EXPLICIT unavailability —
	// an OLD snapshot is NEVER substituted for the current one.
	const decisionCapture = captureExecutionStagnationDecisionSnapshot(
		input.readExecutionStagnationDecisionSnapshot ?? (() => undefined),
		subject.capturedSessionId,
	)
	const sealed = sealManualEvidence(subject, twlCapture, capacityCapture, decisionCapture)
	const { sealed: sealedCount, unavailable: unavailableCount } = countSealedSources(sealed)

	// ACT-CLINEMM-TEL-04 (W1): the incident identity carries the
	// execution identity THIS CAPTURE established — and nothing more.
	//
	// A HISTORICAL binding is deliberately NOT written into
	// `incident.identity`. That structure carries NO scope qualifier,
	// so an epoch written from a historical reconstruction would be
	// read downstream (export manifest, evidence joins) as the
	// incident's OWN execution and would promote weaker evidence to
	// incident-exact (I02, I04).
	//
	// The historical binding stays on `subject.identityResolution`,
	// where it is EXPLICITLY labelled `historical` /
	// `HISTORICAL_EXECUTION`, and it is used only for historical
	// attribution — never as the current execution authority.
	const live = subject.identityResolution.kind === "live" ? subject.identityResolution : undefined
	const identity: AutomaticIncidentIdentity = {
		sessionId: subject.capturedSessionId ?? live?.sessionId ?? "UNOBSERVED",
		taskId: subject.capturedTaskId,
		epoch: live?.epoch ?? "UNOBSERVED",
		// A manual report has NO barrier: a barrier id is minted by the
		// completion barrier and MUST NOT be fabricated here.
		barrierId: live?.barrierId ?? "UNOBSERVED",
		coordinatorInstanceId: live?.coordinatorInstanceId ?? "UNOBSERVED",
		extensionHostInstanceId: live?.extensionHostInstanceId ?? "UNOBSERVED",
	}

	const now = new Date().toISOString()
	const incident: AutomaticIncident = {
		schemaVersion: 1,
		incidentId: mintManualIncidentId(),
		identity,
		openedAt: now,
		updatedAt: now,
		trigger: "manual_operator_report",
		revision: 1,
		observations: [
			{
				schemaVersion: 1,
				stage: "manual_operator_report",
				outcome: "operator_observed",
				timestamp: now,
				observationCount: 1,
				firstSeenAt: now,
				lastSeenAt: now,
				dedupKey: `manual|${identity.taskId ?? "(none)"}|${sealed.sealedAt}`,
				detail: {
					holdReason: "operator_reported",
					subjectMismatch: subject.subjectMismatch,
					operatorObservedTaskId: subject.operatorObservedTaskId,
					hostResolvedTaskId: subject.hostResolvedTaskId,
				},
			},
		],
		// No blocking job is fabricated: a manual report does not
		// assert that a background job blocked the completion.
		blockingJobIds: [],
		coverage: [],
		loss: {
			cifrEvictedCapsules: 0,
			cifrEvictedRecords: 0,
			cifrCapsuleDroppedRecords: 0,
			cifrCheckpointTruncatedCapsules: 0,
			cifrCheckpointTruncatedRecords: 0,
			bjlaProtectedProvenanceEvictions: 0,
			incidentSnapshotTruncations: 0,
			persistenceFailures: 0,
			exportOmissions: unavailableCount,
			// ACT-CLINEMM-TEL-04 (W2): an OMISSION is not a LOSS.
			//
			// The pre-correction code set `loss: true` whenever a
			// source produced no record for the subject. That
			// CONFLATED two different facts: the evidence was not
			// ACQUIRED (an omission), and a record was DESTROYED
			// (a loss). The incident's own archive showed the
			// consequence: `exportOmissions: 3` with `loss: true`
			// while EVERY eviction, truncation and persistence-
			// failure counter was ZERO.
			//
			// The loss flag now states ACTUAL record loss only. The
			// omission count is preserved in `exportOmissions`, and
			// the capture stage still reports `partial_capture`, so
			// an incomplete capture is still visible — it is simply
			// no longer reported as destroyed evidence.
			loss: false,
		},
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: sessionScopedReconciliationTimeline(identity.sessionId),
		// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the
		// reconciliation sink's ACQUISITION availability at THIS manual capture
		// boundary. It is taken from the sink's own arming/eviction counters so
		// the archive can distinguish a disabled sink, an armed sink that
		// positively observed nothing, an evicted subject record and a failed
		// acquisition — none of which "available"/"unknown" could tell apart.
		reconciliationAcquisition: snapshotReconciliationAcquisition({
			selectionBoundary: "ownerSessionId === incident.identity.sessionId (SESSION_SCOPED)",
			match: (record) =>
				typeof identity.sessionId === "string" &&
				identity.sessionId.length > 0 &&
				identity.sessionId !== "UNOBSERVED" &&
				record.ownerSessionId === identity.sessionId,
		}),
		sealedEvidence: sealed,
		// ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): the OWNED resolution
		// travels WITH the durable incident, so its weaker scope is not
		// lost at the persistence / reopen / export boundaries.
		identityResolution: subject.identityResolution,
	}

	// ACT-CLINEMM-IEBC-01-C3 (W2.1): the budget that ADMITS this capture is
	// resolved ONCE here and recorded as SAFE, NARROW provenance inside the
	// document BEFORE the bound is applied, so the measured document accounts
	// for it and the admission, the retention and the export manifest all
	// observe the SAME immutable policy.
	const captureBudgetPolicy = getEffectiveIncidentBudgetPolicy()
	const incidentWithBudget: AutomaticIncident = {
		...incident,
		budgetProvenance: incidentBudgetProvenance(captureBudgetPolicy),
	}

	// The sealed evidence is part of the incident, so it is accounted
	// for in the per-incident byte bound BEFORE the incident is
	// retained. Any dropped record is reported explicitly.
	const bounded = enforceManualByteBound(incidentWithBudget, captureBudgetPolicy)

	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5):
	// ONE bounded object.
	//
	// The retention, the persistence, the acknowledgement, the
	// returned result and every later export must use the SAME
	// snapshot. The pre-correction code retained the bounded copy but
	// persisted and RETURNED the unbounded original: the artifact on
	// disk could therefore exceed the documented budget (and be
	// refused outright), and the object the operator was told about
	// was not the object that was kept.
	manualIncidents.set(bounded.incidentId, bounded)
	manualIncidentOrder.push(bounded.incidentId)
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// the capture sequence records the ACTUAL capture order, so the
	// oldest-first eviction is deterministic even when two captures
	// land in the same millisecond.
	recordRetentionSequence(bounded.incidentId, nextRetentionSequence())
	enforceManualRetentionBounds()
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// the ONE COMBINED retention contract.
	//
	// The pre-correction code bounded the two memory stores SEPARATELY,
	// so the operator could be offered EIGHT retained incidents while
	// the documented contract states FOUR. The combined contract is
	// enforced here, over the manual and the automatic incidents
	// together, oldest first.
	enforceCombinedRetentionBounds()

	if (!input.persist) {
		return {
			stage: "snapshot_acquired",
			incident: bounded,
			subject,
			sealedSourceCount: sealedCount,
			unavailableSourceCount: unavailableCount,
			message: `Incident ${bounded.incidentId} sealed in memory. It is NOT durable yet: no persister was supplied, so a host restart would lose it.`,
		}
	}
	let persistence: ManualCaptureResult["persistence"]
	try {
		const result = await input.persist(bounded)
		persistence = result
		if (!result.succeeded) {
			return {
				stage: "persistence_failed",
				incident: bounded,
				subject,
				sealedSourceCount: sealedCount,
				unavailableSourceCount: unavailableCount,
				persistence: result,
				message: `Incident ${bounded.incidentId} was sealed and retained in memory, but persisting it FAILED: ${result.error ?? "unknown error"}. The capture is NOT durable.`,
			}
		}
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		return {
			stage: "persistence_failed",
			incident: bounded,
			subject,
			sealedSourceCount: sealedCount,
			unavailableSourceCount: unavailableCount,
			persistence: { succeeded: false, bytes: 0, error: message },
			message: `Incident ${bounded.incidentId} was sealed and retained in memory, but persisting it FAILED: ${message}. The capture is NOT durable.`,
		}
	}

	// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the capture STATUS consumes
	// the ONE coverage interpretation.
	//
	// The pre-correction stage was derived from the OMISSION count alone,
	// so a capture with ESTABLISHED record loss (an evicted source, a
	// truncated snapshot) and zero omissions was announced as
	// `persisted` — a successful-looking retention of a lossy capture.
	const acknowledgement = buildIncidentGapAcknowledgement(bounded, { bytes: persistence.bytes })
	return {
		stage: acknowledgement.complete ? "persisted" : "partial_capture",
		incident: bounded,
		subject,
		sealedSourceCount: sealedCount,
		unavailableSourceCount: unavailableCount,
		persistence,
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6):
		// the acknowledgement names the CAPTURED incident.
		//
		// The message is what the operator sees. It must identify WHICH
		// incident it describes, so it can never be read as the
		// outcome of some other (older) capture.
		// ACT-CLINEMM-TEL-04 (W4): the acknowledgement NAMES the gaps.
		// CORRECTION-01 (W2): it also names RECORD LOSS and reports an
		// UNAVAILABLE inventory as unavailable coverage, never as zero
		// established gaps.
		message: acknowledgement.complete
			? `Incident ${bounded.incidentId} captured and persisted (${persistence.bytes} bytes).`
			: acknowledgement.text,
	}
}
