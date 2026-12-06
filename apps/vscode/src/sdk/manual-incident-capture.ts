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
	MAX_INCIDENT_BYTES,
	MAX_RETAINED_ANOMALOUS_INCIDENTS,
	nextRetentionSequence,
	recordRetentionSequence,
	registerRetentionPeerStore,
	retentionSequenceOf,
} from "./automatic-incident-capture"
import { countSealedSources, sealIncidentEvidence } from "./incident-evidence-seal"
// ACT-CLINEMM-TEL-04 (W4): the ONE authoritative gap projection. The
// acknowledgement and the export read the same interpretation, so the
// count the operator sees cannot disagree with the retained archive.
import { buildIncidentGapAcknowledgement } from "./incident-gap-report"
import { type AutomaticIncidentSealedEvidence, type SealedIdentityProvenance } from "./incident-sealed-evidence"
import { captureIncidentTwlAllocation } from "./incident-twl-allocation"
import {
	collectRetainedIdentityCandidates,
	type ManualIncidentIdentityResolution,
	resolveManualIncidentIdentity,
} from "./manual-incident-identity"
// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2): the
// canonical observation-capacity capture, taken at the capture boundary.
import { captureObservationCapacityDiagnostic } from "./observation-capacity-capture"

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
 * Enforce the per-incident byte bound on a manual incident.
 *
 * The sealed evidence is part of the incident, so it MUST be accounted
 * for in the 2 MiB per-incident bound. When the bound is exceeded, the
 * OLDEST sealed records are dropped FIRST and the number of dropped
 * records is reported explicitly: an array is NEVER silently truncated.
 */
function enforceManualByteBound(incident: AutomaticIncident): AutomaticIncident {
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5):
	// the bound is enforced over the bytes the PERSISTER measures.
	//
	// The pre-correction code measured the COMPACT JSON form while the
	// durable store measures the INDENTED document it actually writes.
	// A snapshot that passed the bound was therefore REFUSED by the
	// persister: the capture reported a persistence failure even
	// though a bounded snapshot existed that would have fit.
	if (automaticIncidentPersistedByteLength(incident) <= MAX_INCIDENT_BYTES) {
		return incident
	}
	let working = incident
	let truncations = 0
	while (automaticIncidentPersistedByteLength(working) > MAX_INCIDENT_BYTES) {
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
		const trimmed = trimSealedEvidenceOldestFirst(sealed)
		if (!trimmed) {
			// Nothing left to drop: the observation itself is the
			// remainder. The persistence layer refuses an oversized
			// artifact, and the capture is reported as failed.
			break
		}
		working = { ...working, sealedEvidence: trimmed.sealed }
		truncations += trimmed.dropped
	}
	return {
		...working,
		loss: {
			...working.loss,
			incidentSnapshotTruncations: working.loss.incidentSnapshotTruncations + truncations,
			loss: true,
		},
	}
}

/**
 * Drop the OLDEST retained records until the snapshot fits.
 *
 * The trimming walks the sealed evidence in its own order: the
 * phase-writer array first, then each inventory entry's record array.
 * It reports how many records it dropped.
 */
function trimSealedEvidenceOldestFirst(
	sealed: AutomaticIncidentSealedEvidence,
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
		const entries = inventory.entries.map((entry) => {
			if (!entry.records || entry.records.length === 0) {
				return entry
			}
			changed = true
			dropped += 1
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
			const records = entry.records.slice(1)
			const selectedRecordCount = records.length
			return {
				...entry,
				records,
				selectedRecordCount,
				availability: selectedRecordCount > 0 ? entry.availability : "ENABLED_NO_EVENTS",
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
	const sealed = sealManualEvidence(subject, twlCapture, capacityCapture)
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
		reconciliationTimeline: [],
		sealedEvidence: sealed,
		// ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): the OWNED resolution
		// travels WITH the durable incident, so its weaker scope is not
		// lost at the persistence / reopen / export boundaries.
		identityResolution: subject.identityResolution,
	}

	// The sealed evidence is part of the incident, so it is accounted
	// for in the per-incident byte bound BEFORE the incident is
	// retained. Any dropped record is reported explicitly.
	const bounded = enforceManualByteBound(incident)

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
