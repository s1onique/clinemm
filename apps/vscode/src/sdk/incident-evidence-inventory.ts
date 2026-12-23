/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W3.
 *
 * The EVIDENCE INVENTORY of the canonical incident export.
 *
 * Every diagnostic collector that exists in this extension gets an
 * EXPLICIT disposition here: `canonical` (its evidence belongs in the
 * canonical incident ZIP) or `excluded` (deliberately not in it, with a
 * stated reason). No collector silently appears, and none silently
 * disappears.
 *
 * AVAILABILITY AND IDENTITY SCOPE ARE INDEPENDENT
 * -----------------------------------------------
 *
 * A source can be AVAILABLE and still be only TASK_SCOPED; it can be
 * DISABLED and still be HOST_SCOPED. The two axes are reported
 * separately and are never collapsed:
 *
 *   availability  : AVAILABLE | ENABLED_NO_EVENTS | DISABLED | EVICTED
 *                   | NOT_APPLICABLE | CAPTURE_FAILED | LIVE_UNOBSERVABLE
 *   identityScope : EXACT_SUBJECT | TASK_SCOPED | SESSION_SCOPED
 *                   | HOST_SCOPED | IDENTITY_UNBOUND
 *
 * A counter-only collector is CONTEXTUAL unless its own source
 * contract establishes a narrower scope. No per-task attribution is
 * MANUFACTURED for a collector that does not carry one.
 *
 * UNKNOWN STAYS UNKNOWN
 * ----------------------
 *
 * The arming state observed at EXPORT time is never retro-fitted onto
 * the incident: a collector that is enabled NOW is not claimed to have
 * been enabled throughout the incident.
 *
 * PRIVACY
 * -------
 *
 * Every record that leaves the extension host is produced by an
 * EXPLICIT field selection. Raw prompts, model responses, private
 * reasoning, provider payloads, tool-call arguments, command bodies,
 * stdout/stderr, environment variables, authentication material,
 * workspace contents and sensitive filesystem paths are NEVER included.
 */

/**
 * The availability of one evidence source.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W2): the
 * vocabulary is DEFINED ONCE, in the SEAL module, and re-exported here.
 * The sealed snapshot and the live inventory therefore cannot drift
 * apart: they are the same shapes.
 */
export type EvidenceAvailability = SealedEvidenceAvailability

/**
 * The identity scope of one evidence source.
 */
export type EvidenceIdentityScope = SealedEvidenceIdentityScope

/**
 * The membership disposition of one inventoried collector.
 */
export type EvidenceMembership = SealedEvidenceMembership

/**
 * The subject the evidence is scoped against.
 */
export interface EvidenceSubject {
	readonly taskId?: string | undefined
	readonly sessionId?: string | undefined
	readonly epoch?: number | undefined
	/**
	 * MC-01A: the RETAINED HISTORICAL session of the subject task.
	 *
	 * It is used by the SESSION-SCOPED, ALREADY-RETAINED selection (the
	 * model-behavior trace) ONLY, and only when the subject has no
	 * captured session of its own. It is never the captured session, so
	 * it acquires no live state and it never promotes a task-scoped
	 * record to an exact scope.
	 */
	readonly historicalAttributionSessionId?: string | undefined
}

/**
 * One inventoried collector's disposition and classification.
 */
export interface EvidenceInventoryEntry {
	/** The stable source id. */
	readonly sourceId: string
	/**
	 * Whether the collector was ARMED at the acquisition boundary.
	 *
	 * This is an INDEPENDENT observation from the availability: a
	 * collector that is disarmed NOW may still hold records it produced
	 * WHILE it was armed, and those records are retained evidence.
	 */
	readonly armed: boolean
	/** Whether the collector belongs in the canonical ZIP. */
	readonly membership: EvidenceMembership
	/** Why the collector is excluded (present only when excluded). */
	readonly exclusionReason?: string
	/** The availability at the observation boundary. */
	readonly availability: EvidenceAvailability
	/** The identity scope of the included evidence. */
	readonly identityScope: EvidenceIdentityScope
	/** The acquisition time of the included evidence. */
	readonly acquiredAt: string
	/** The number of records the collector holds within the subject scope. */
	readonly recordCount: number
	/** The number of records actually included. */
	readonly selectedRecordCount: number
	/** The number of records excluded by the selection boundary. */
	readonly excludedRecordCount: number
	/** Whether the collector reported known loss or eviction. */
	readonly loss: boolean
	/**
	 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
	 * the number of capture CANDIDATES the provider-request acquisition did
	 * NOT observe.
	 *
	 * PRX-01-C1 (terminal micro-amendment): the acquisition's INCOMPLETE
	 * OBSERVATION must SURVIVE into the canonical evidence inventory.
	 *
	 * The acquisition reports several DISTINCT incompleteness facts — a
	 * candidate the scan bound never reached, a record that could not be
	 * parsed, a candidate that could not be read, a matched record the
	 * ARCHIVE bound chose not to carry. The incumbent inventory entry
	 * carried NONE of them: the entry dropped every counter and kept only
	 * `availability` and a free-text `reason`. A consumer reading the
	 * canonical inventory therefore could not tell an INCOMPLETE
	 * observation from a COMPLETE one by any structured field, and the
	 * `reason` string is prose, not a machine-readable fact.
	 *
	 * This count is the total number of provider-request CANDIDATES the
	 * acquisition did not observe. It is ZERO for a complete observation and
	 * POSITIVE whenever the observation was partial — a bounded scan that
	 * did not reach every candidate, a candidate that could not be read, or
	 * a record that could not be described.
	 *
	 * It is the SAME dimension as `evictedRecordCount` below, expressed for
	 * the provider-request family: both answer "could this collector's
	 * observation be complete?", and both are omitted when the answer is
	 * "yes, it was complete".
	 */
	readonly unobservedCandidateCount?: number
	/**
	 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.3):
	 * the number of records this source's BOUNDED RING has evicted.
	 *
	 * The count is GLOBAL to the ring. It is NOT a per-subject loss
	 * counter: an evicted record's identity is gone, so the ring can
	 * never attribute an eviction to a particular task. It is reported
	 * so the operator can distinguish
	 *
	 *   - "the subject produced no record, and nothing was ever
	 *     evicted" (a LEGITIMATE absence), from
	 *   - "the subject produced no record, but the ring HAS evicted
	 *     records, so earlier loss cannot be established" (UNKNOWN).
	 */
	readonly evictedRecordCount?: number
	/** The reason for the availability. */
	readonly reason?: string
	/** The archive member this source's records are written to. */
	readonly memberPath?: string
	/** The privacy-safe records included for this source. */
	readonly records?: readonly unknown[]
}

/**
 * The full inventory: every inventoried collector, with its
 * disposition and classification.
 */
export interface EvidenceInventory {
	readonly schemaVersion: number
	/** The acquisition time of the inventory itself. */
	readonly acquiredAt: string
	/** The subject the inventory was scoped against. */
	readonly subject: EvidenceSubject
	/** Every inventoried collector. */
	readonly entries: readonly EvidenceInventoryEntry[]
}

/**
 * The source id of the HEP compaction shadow AVAILABILITY projection.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the previous
 * incident archive contained ZERO HEP receipts, and nothing in it
 * distinguished a DISABLED HEP from an UNAVAILABLE one or from an
 * UNEXERCISED one.
 *
 * Those are three DIFFERENT facts, so the export carries this
 * classification explicitly.
 */
export const HEP_SHADOW_AVAILABILITY_SOURCE_ID = "hep_compaction_shadow_availability"

/**
 * The source id of the HEP TWL ALLOCATION shadow AVAILABILITY projection.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): this projection was MISSING.
 * The consolidated capture reported the compaction shadow's availability
 * and said NOTHING about the TWL allocation shadow's, so a reader could
 * not distinguish "the TWL shadow was disabled" from "it was unavailable"
 * from "it was never exercised" — the exact ambiguity that made the
 * motivating live run uninterpretable.
 *
 * It is a SEPARATE source id from the compaction shadow's, because the two
 * shadows are two independent features with two independent lifecycles and
 * two independent availability classifications. Merging them would destroy
 * the distinction the ACT requires.
 */
export const HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID = "hep_twl_allocation_shadow_availability"

/**
 * The archive member that carries the TWL allocation shadow availability
 * classification.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): it is a SEPARATE member
 * from the compaction shadow's, because the two shadows are two independent
 * features with two independent availability classifications.
 */
export const HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_MEMBER = "evidence-hep-twl-allocation-shadow-availability.jsonl"

/**
 * The archive member that carries the EFFECTIVE FEATURE CONFIGURATION.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): it records the active
 * profile, every experimental feature's effective state and its
 * configuration source, and the enabled/installed/exercised distinction.
 *
 * It carries NO secret environment value: only override variable NAMES and
 * resolved BOOLEAN states are disclosed.
 */
export const DOGFOOD_FEATURE_CONFIGURATION_MEMBER = "evidence-dogfood-feature-configuration.jsonl"

/**
 * The source id of the EFFECTIVE FEATURE CONFIGURATION disclosure.
 *
 * ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): it records WHICH profile was
 * active, what each experimental feature's EFFECTIVE state is, where that
 * state came from, and whether the feature could actually be activated.
 *
 * It is HOST_SCOPED: the effective configuration is a property of the
 * extension process, not of the subject's task.
 */
export const DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID = "dogfood_feature_configuration"

/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01): the canonical
 * source id of the PROVIDER-REQUEST evidence family.
 *
 * It is the SAME id the pre-PRX-01 static exclusion used, so a reader
 * of the index sees one family with one disposition rather than two
 * competing ids.
 */
export const PROVIDER_REQUEST_CAPTURE_SOURCE_ID = "provider_request_capture"

/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01): the archive member
 * that carries the provider-request METADATA projection.
 *
 * Before PRX-01 the family had NO member: it was excluded outright, so
 * the consolidated ZIP could never carry provider-request evidence even
 * when the writer had produced a correct, task-scoped record.
 */
export const PROVIDER_REQUEST_CAPTURE_MEMBER = "evidence-provider-request-captures.jsonl"

/**
 * The archive member that carries the HEP availability classification.
 */
export const HEP_SHADOW_AVAILABILITY_MEMBER = "evidence-hep-shadow-availability.jsonl"

/**
 * The archive member that carries the inventory itself.
 */
export const EVIDENCE_INDEX_MEMBER = "evidence-index.json"

/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.1): the
 * canonical source id of the observation-capacity diagnostic.
 *
 * The diagnostic existed only in the completion-incident bundle route
 * until this ACT; the canonical incident archive carried no capacity
 * member and no `evidence-index.json` entry for it.
 */
export const OBSERVATION_CAPACITY_SOURCE_ID = "observation_capacity_diagnostic"

/**
 * The archive member that carries the observation-capacity diagnostic.
 *
 * The name is the one the operator already knows from the
 * completion-incident bundle, so the SAME evidence is found under the
 * SAME name in the canonical archive.
 */
export const OBSERVATION_CAPACITY_MEMBER = "evidence-observation-capacity.jsonl"

/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
 * the canonical source id of the CAPTURE-TIME DECISION SNAPSHOT.
 *
 * It carries the incumbent DEC-01 decision history and accounting as they
 * were AT THE CAPTURE BOUNDARY, so a manual incident taken while the task
 * is still EXECUTING carries the same decision evidence the terminal
 * boundary already carries.
 */
export const EXECUTION_STAGNATION_DECISION_SOURCE_ID = "execution_stagnation_decision_snapshot"

/**
 * The archive member that carries the capture-time decision snapshot.
 */
export const EXECUTION_STAGNATION_DECISION_MEMBER = "evidence-execution-stagnation-decision.jsonl"

/**
 * The inventory schema version.
 */
export const EVIDENCE_INVENTORY_SCHEMA_VERSION = 1

import {
	getBcbObservationUnavailableCaptureRecords,
	isBcbObservationUnavailableCaptureEnabled,
} from "@shared/bcb-observation-unavailable-capture"
import {
	getCompletionIncidentRecords,
	isCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { getHostOwnershipDiagnostic, isHostOwnershipDiagnosticEnabled } from "@shared/host-ownership-diagnostic"
import {
	getPostTerminalAuthorityDiagnosticRecords,
	isPostTerminalAuthorityDiagnosticEnabled,
} from "@shared/post-terminal-authority-diagnostic"
import {
	getTurnStateWriterProvenanceRecords,
	isTurnStateWriterProvenanceDiagnosticEnabled,
} from "@shared/turn-state-writer-provenance"
import {
	getBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityRingEvictedRecordCount,
	isBackgroundJobLivenessAuthorityCaptureEnabled,
} from "./background-job-liveness-authority"
import {
	getBackgroundOwnerCorrelationCaptureRecords,
	getBackgroundOwnerCorrelationRingEvictedRecordCount,
	isBackgroundOwnerCorrelationCaptureEnabled,
} from "./background-owner-correlation"
import { getCancelLivenessDiagnosticSnapshot, isCancelLivenessDiagnosticEnabled } from "./cancel-liveness-diagnostic"
import { getElmAuthorityCounters } from "./completion-authority-elm-authority-runtime"
import { getCompletionContinuationDeliveryCounters } from "./completion-continuation-delivery-runtime"
import { getCompletionContinuationUpstreamCounters } from "./completion-continuation-upstream-runtime"
import {
	getContinuationCardinalityAuthorityCaptureRecords,
	getContinuationCardinalityAuthorityCounters,
	isContinuationCardinalityAuthorityCaptureEnabled,
} from "./continuation-cardinality-authority"
import { getDogfoodFeatureActivationState } from "./dogfood-feature-activation"
// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the EFFECTIVE feature
// configuration disclosure.
import { type ResolvedDogfoodFeatureState, resolveDogfoodFeatureStates, toFeatureProfile } from "./dogfood-feature-profile"
import { resolveClineMmRuntimeProfile } from "./dogfood-runtime-profile"
// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
// the CAPTURE-TIME DECISION SNAPSHOT acquisition.
//
// It is acquired ONCE, at the manual capture boundary, so a manual
// incident taken while the task is still EXECUTING carries the ACTUAL
// CURRENTLY RETAINED DEC-01 decision history and accounting — without
// waiting for a controlled stop and without continuously publishing the
// whole history.
import {
	EXECUTION_STAGNATION_DECISION_NOT_CAPTURED_REASON,
	EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON,
	type ExecutionStagnationDecisionCaptureResult,
} from "./execution-stagnation-decision-capture"
import {
	getExtensionHostHotloopDiagnosticSnapshot,
	isExtensionHostHotloopDiagnosticEnabled,
} from "./extension-host-hotloop-diagnostic"
import { getHepCompactionShadowAvailability } from "./hep-compaction-shadow"
import { getHepTwlAllocationShadowAvailability } from "./hep-twl-allocation-shadow"
import { projectMbtRecord, projectStagnationDecisionSnapshot } from "./incident-evidence-mbt-facts"
import { LEGITIMATE_TURN_PHASES, safeTurnPhase } from "./incident-evidence-privacy"
import type {
	AutomaticIncidentSealedEvidence,
	SealedEvidenceAvailability,
	SealedEvidenceIdentityScope,
	SealedEvidenceInventory,
	SealedEvidenceMembership,
} from "./incident-sealed-evidence"
import { getLifecycleClearSnapshot } from "./lifecycle-clear-recorder"
import { getModelBehaviorTraceRecords, isModelBehaviorTraceEnabled } from "./model-behavior-trace-runtime"
// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2): the
// canonical observation-capacity CAPTURE.
//
// The diagnostic existed only in the completion-incident bundle route
// until this ACT, so the canonical archive carried no capacity member
// and no `evidence-index.json` entry for it.
//
// The acquisition is made ONCE, at the capture boundary, and is passed
// IN. The inventory NEVER queries the live coordinator itself, so an
// export can never attach a newer coordinator state to an older
// incident. A capture that carries no capacity evidence yields an
// EXPLICIT unavailability, never a silent absence.
import {
	OBSERVATION_CAPACITY_NOT_CAPTURED_REASON,
	OBSERVATION_CAPACITY_UNAVAILABLE_REASON,
	type ObservationCapacityCaptureResult,
} from "./observation-capacity-capture"
// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01): the
// PROVIDER-REQUEST METADATA acquisition.
//
// It is a bounded READER/PROJECTION over the records the incumbent
// writer already persisted. It creates no recorder and no new store.
import { acquireProviderRequestCaptureEvidence } from "./provider-request-capture-export"
import { getRoundcLatencyTraceSnapshot, isRoundcLatencyTraceEnabled } from "./roundc-latency-trace-runtime"
import { getTaskHeaderSelectorInputRecords, isTaskHeaderSelectorInputCaptureEnabled } from "./task-header-selector-input-capture"
import type { TwlAllocationCaptureResult } from "./task-work-ledger/allocation-evidence"
// ACT-CLINEMM-OPD-01-C8-C1-C1-C1-TERMINAL-CAPTURE-EXPORT-FIDELITY-01: the
// FINITE C8 terminal-attribution vocabularies are DEFINED ONCE, in the
// attribution module itself, and IMPORTED here — the export projection
// declares the same classes its producer stamps and re-declares nothing.
import {
	LEGACY_TERMINAL_REASON_CLASSES,
	RUNTIME_STAGNATION_OUTCOME_CLASSES,
	RUNTIME_STOP_REASON_CLASSES,
	RUNTIME_TERMINAL_STATUS_CLASSES,
	TERMINAL_EVENT_KIND_CLASSES,
	TERMINAL_PRODUCER_INGRESS_LINKAGES,
	TERMINAL_PRODUCER_ORIGIN_CLASSES,
} from "./terminal-occurrence-attribution"

/**
 * ACT-CLINEMM-TEL-03 — the canonical source id of the TWL allocation
 * telemetry evidence.
 */
export const TWL_ALLOCATION_TEVIDENCE_SOURCE_ID = "twl_allocation_telemetry"

/**
 * The archive member the TWL allocation telemetry evidence is written to.
 */
export const TWL_ALLOCATION_TEVIDENCE_MEMBER = "evidence-twl-allocation.jsonl"

/**
 * ACT-CLINEMM-TEL-03 — build the inventory entry for the TWL allocation
 * telemetry evidence.
 *
 * THE EVIDENCE IS NEVER RE-ACQUIRED AT EXPORT TIME. The record handed in
 * here is the one captured at the incident's capture boundary, so a later
 * export of a historical incident carries the evidence that was CAPTURED,
 * never the ledger's state at export time.
 *
 * IDENTITY CONSERVATION. The record carries the LEDGER's own identity. It is
 * selected only when that identity MATCHES the subject: an evidence record
 * for a foreign task is never presented as this subject's evidence. The
 * mismatch is reported as an explicit absence, not resolved.
 *
 * The ledger carries no execution epoch, so the scope is never widened to
 * `EXACT_SUBJECT`.
 */
function twlAllocationEntry(
	subject: EvidenceSubject,
	capture: TwlAllocationCaptureResult | undefined,
	acquiredAt: string,
): EvidenceInventoryEntry {
	const captured = capture?.evidence
	if (captured === undefined) {
		// ACT-CLINEMM-TEL-03 (F1) — AN ABSENCE IS NOT A DISABLEMENT.
		//
		// The pre-correction code reported `DISABLED` for EVERY absent
		// capture, so a ledger that was never attached, or whose retained
		// snapshot was evicted, was reported as if the Task Work Ledger had
		// been switched off. The availability is now derived from the
		// CLASSIFIED absence:
		//
		//   - a POSITIVELY established disablement stays `DISABLED`,
		//   - an established enablement with nothing observed is
		//     `ENABLED_NO_EVENTS`,
		//   - an unobserved ledger is `LIVE_UNOBSERVABLE`.
		const absence = capture?.absence
		if (absence?.kind === "POSITIVELY_DISABLED") {
			return {
				sourceId: TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
				armed: false,
				membership: "canonical",
				availability: "DISABLED",
				identityScope: "IDENTITY_UNBOUND",
				acquiredAt,
				recordCount: 0,
				selectedRecordCount: 0,
				excludedRecordCount: 0,
				loss: false,
				reason: absence.reason,
				memberPath: TWL_ALLOCATION_TEVIDENCE_MEMBER,
			}
		}
		if (absence?.kind === "ENABLED_NO_EVENTS") {
			return {
				sourceId: TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
				armed: true,
				membership: "canonical",
				availability: "ENABLED_NO_EVENTS",
				identityScope: "IDENTITY_UNBOUND",
				acquiredAt,
				recordCount: 0,
				selectedRecordCount: 0,
				excludedRecordCount: 0,
				loss: false,
				reason: absence.reason,
				memberPath: TWL_ALLOCATION_TEVIDENCE_MEMBER,
			}
		}
		// The ledger's state was NOT OBSERVED. That is an unavailability, and
		// it never establishes that the ledger was disabled.
		return {
			sourceId: TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
			armed: false,
			membership: "canonical",
			availability: "LIVE_UNOBSERVABLE",
			identityScope: "IDENTITY_UNBOUND",
			acquiredAt,
			recordCount: 0,
			selectedRecordCount: 0,
			excludedRecordCount: 0,
			loss: false,
			reason:
				absence?.reason ??
				"the Task Work Ledger allocation telemetry was not captured at this incident's capture boundary, so its state could not be observed",
			memberPath: TWL_ALLOCATION_TEVIDENCE_MEMBER,
		}
	}
	const taskMatches = subject.taskId === undefined || captured.identity.taskId === subject.taskId
	const sessionMatches = subject.sessionId === undefined || captured.identity.sessionId === subject.sessionId
	if (!taskMatches || !sessionMatches) {
		return {
			sourceId: TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
			armed: true,
			membership: "canonical",
			availability: "ENABLED_NO_EVENTS",
			identityScope: "IDENTITY_UNBOUND",
			acquiredAt,
			recordCount: 1,
			selectedRecordCount: 0,
			excludedRecordCount: 1,
			loss: false,
			reason: "the captured allocation telemetry belongs to a different task or session than the incident subject, so it is not presented as this subject's evidence",
			memberPath: TWL_ALLOCATION_TEVIDENCE_MEMBER,
		}
	}
	return {
		sourceId: TWL_ALLOCATION_TEVIDENCE_SOURCE_ID,
		armed: true,
		membership: "canonical",
		availability: "AVAILABLE",
		// The ledger carries no execution epoch, so the evidence is never
		// attributed to one.
		identityScope: "TASK_SCOPED",
		acquiredAt: captured.capturedAt,
		recordCount: 1,
		selectedRecordCount: 1,
		excludedRecordCount: 0,
		loss: false,
		memberPath: TWL_ALLOCATION_TEVIDENCE_MEMBER,
		records: [captured],
	}
}

/**
 * The privacy-safe projection of one record-bearing source.
 *
 * The projection is an EXPLICIT field selection: a key that is not
 * listed here never reaches the archive.
 */
/**
 * The availability of a source given its arming state and its record
 * count.
 *
 * A DISARMED collector is `DISABLED` — it could not have produced a
 * record, and that is NOT an evidence gap. An ARMED collector with no
 * record is `ENABLED_NO_EVENTS`.
 */
function availabilityFor(armed: boolean, selectedCount: number, retainedCount: number): EvidenceAvailability {
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W4):
	// the availability is the EVIDENCE axis, not the arming axis.
	//
	// The pre-correction code derived it from the collector's GLOBAL
	// ring size, so a collector that held records for OTHER subjects
	// reported AVAILABLE for a subject it had no record of at all. A
	// nonempty global ring is NOT evidence about this subject.
	//
	// The three facts are now independent and each is reported:
	//
	//   armed     - was the collector armed at the acquisition
	//                boundary (the `armed` field),
	//   retained  - how many records the collector holds (recordCount),
	//   selected  - how many of them belong to THIS subject
	//                (selectedRecordCount), which drives the
	//                availability.
	if (selectedCount > 0) {
		return "AVAILABLE"
	}
	if (retainedCount > 0) {
		// The collector DOES hold evidence, but none of it belongs to
		// this subject. That is an ABSENCE OF MATCHING EVIDENCE, and
		// it is reported as such.
		return "ENABLED_NO_EVENTS"
	}
	return armed ? "ENABLED_NO_EVENTS" : "DISABLED"
}

/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.1): the
 * owner SESSION a background-job record was filed under.
 *
 * The background-job record shapes carry their identity in DIFFERENT
 * fields: the launch-time owner is `ownerSessionId`, and the
 * cancellation request carries `sessionId`. Both name the SAME owner
 * identity — the session that launched the job.
 */
function ownerSessionOf(record: Record<string, unknown>): string | undefined {
	for (const key of ["ownerSessionId", "sessionId"]) {
		const value = record[key]
		if (typeof value === "string" && value.length > 0) {
			return value
		}
	}
	return undefined
}

/**
 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.1): match a
 * background-job record against the capture subject.
 *
 * WHY THIS EXISTS
 * ---------------
 *
 * The pre-correction selector for the background-job liveness source
 * was:
 *
 *   `typeof record.taskId === "string" && record.taskId === subject.taskId`
 *
 * but NO production producer of that source ever stamps a task id:
 * `command-job-manager.ts` stamps `taskId: null` at every call site
 * (the manager does not own the task identity), and the remaining
 * record shapes carry no `taskId` field at all. The selector therefore
 * excluded EVERY production record of EVERY task, and a capture could
 * report "256 retained records, 0 selected" for a subject whose own
 * records were present in the ring.
 *
 * The producer's actual identity is the OWNER SESSION, so the session
 * is the binding the selection must use. The rules are explicit:
 *
 *   - a record that NAMES a task must name the SUBJECT's task, and a
 *     differing owner session is a different execution of it;
 *   - a record that names NO task is bound by its owner session, and it
 *     is selected only when the SUBJECT has a proven session;
 *   - a record with NO task and NO owner session carries no identity
 *     and is never selected (it is not this subject's evidence).
 */
function matchesSubjectByOwnerSession(record: Record<string, unknown>, subject: EvidenceSubject): boolean {
	const recordTaskId = record.taskId
	const subjectTaskId = typeof subject.taskId === "string" && subject.taskId.length > 0 ? subject.taskId : undefined
	const subjectSessionId = typeof subject.sessionId === "string" && subject.sessionId.length > 0 ? subject.sessionId : undefined
	const ownerSessionId = ownerSessionOf(record)

	if (typeof recordTaskId === "string" && recordTaskId.length > 0) {
		if (subjectTaskId === undefined || recordTaskId !== subjectTaskId) {
			return false
		}
		// A known-but-different owner session is a DIFFERENT execution
		// of that task and is never this subject's own observation.
		if (ownerSessionId !== undefined && subjectSessionId !== undefined && ownerSessionId !== subjectSessionId) {
			return false
		}
		return true
	}

	// The record names NO task: the owner session is the only binding.
	return ownerSessionId !== undefined && subjectSessionId !== undefined && ownerSessionId === subjectSessionId
}

/**
 * Build one inventory entry.
 */
function entry(input: {
	readonly sourceId: string
	readonly membership: EvidenceMembership
	readonly armed: boolean
	readonly recordCount: number
	readonly selected: readonly unknown[]
	readonly excludedCount: number
	readonly identityScope: EvidenceIdentityScope
	readonly acquiredAt: string
	readonly loss?: boolean
	readonly evictedRecordCount?: number
	readonly unobservedCandidateCount?: number
	readonly reason?: string
	readonly exclusionReason?: string
	readonly memberPath?: string
}): EvidenceInventoryEntry {
	const availability = availabilityFor(input.armed, input.selected.length, input.recordCount)
	// The reason states WHY the subject has no evidence. It is never
	// left undefined, so the gap is always explicit:
	//
	//   not_armed           - the collector held nothing at all and
	//                         was disarmed at the acquisition
	//                         boundary,
	//   no_matching_records - the collector holds records, but none
	//                         of them belongs to this subject,
	//   no_records          - the collector holds nothing.
	const reason =
		input.reason ??
		(availability === "DISABLED"
			? "not_armed"
			: availability === "ENABLED_NO_EVENTS"
				? input.recordCount > 0
					? "no_matching_records"
					: "no_records"
				: undefined)
	return {
		sourceId: input.sourceId,
		armed: input.armed,
		membership: input.membership,
		...(input.exclusionReason ? { exclusionReason: input.exclusionReason } : {}),
		availability,
		identityScope: input.identityScope,
		acquiredAt: input.acquiredAt,
		recordCount: input.recordCount,
		selectedRecordCount: input.selected.length,
		excludedRecordCount: input.excludedCount,
		loss: input.loss ?? false,
		...(input.evictedRecordCount !== undefined ? { evictedRecordCount: input.evictedRecordCount } : {}),
		...(input.unobservedCandidateCount !== undefined ? { unobservedCandidateCount: input.unobservedCandidateCount } : {}),
		...(reason ? { reason } : {}),
		...(input.memberPath ? { memberPath: input.memberPath } : {}),
		...(input.selected.length > 0 ? { records: input.selected } : {}),
	}
}

/**
 * Select ONLY the listed keys from a record.
 *
 * This is the field-selection privacy gate: a key that is not listed
 * for a source never reaches the archive, whatever the record holds.
 */
function pick(record: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
	const out: Record<string, unknown> = {}
	for (const key of keys) {
		const value = record[key]
		if (value === undefined || value === null) {
			continue
		}
		if (typeof value === "string") {
			if (value.length > 512) {
				continue
			}
			out[key] = value
			continue
		}
		if (typeof value === "number" || typeof value === "boolean") {
			out[key] = value
		}
	}
	return out
}

/**
 * The numeric and boolean facts of a payload map.
 *
 * A STRING value is excluded: it is the only payload shape that could
 * carry free-form content, so it is never forwarded.
 */
function numericFacts(payload: unknown, allowedKeys?: ReadonlySet<string>): Record<string, unknown> {
	if (!payload || typeof payload !== "object") {
		return {}
	}
	const out: Record<string, unknown> = {}
	for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
		if (typeof value !== "number" && typeof value !== "boolean") {
			continue
		}
		if (allowedKeys !== undefined && !allowedKeys.has(key)) {
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01
			// (W4): a property NAME is not a harmless carrier.
			//
			// The pre-correction code copied every numeric or boolean
			// property of an arbitrary payload, under its own name. A
			// name is free-form text: it can carry anything the value
			// slot cannot. The source-specific allowlist keeps the
			// numeric FACTS and drops the names that are not facts.
			continue
		}
		out[key] = value
	}
	return out
}

/**
 * The identity keys every source is matched against.
 *
 * A source that carries NO identity is `IDENTITY_UNBOUND`: it cannot
 * satisfy exact-subject coverage and it is never attributed to the
 * subject.
 */
/**
 * The identity keys every source is matched against.
 *
 * A source that carries NO identity is `IDENTITY_UNBOUND`: it cannot
 * satisfy exact-subject coverage and it is never attributed to the
 * subject.
 */
/**
 * The sealed status of one source, when the seal carries one.
 */
function sealedMemberStatus(sealed: AutomaticIncidentSealedEvidence, sourceId: string) {
	return sealed.sources.members?.find((m) => m.sourceId === sourceId)?.status
}

/**
 * The armed state of a sealed source.
 */
function sealedMemberArmed(sealed: AutomaticIncidentSealedEvidence, sourceId: string): boolean | undefined {
	return sealedMemberStatus(sealed, sourceId)?.armed
}

/**
 * The record count of a sealed source.
 */
function sealedMemberRecordCount(sealed: AutomaticIncidentSealedEvidence, sourceId: string): number | undefined {
	return sealedMemberStatus(sealed, sourceId)?.recordCount
}

/**
 * The excluded-record count of a sealed source.
 */
function sealedMemberExcludedCount(sealed: AutomaticIncidentSealedEvidence, sourceId: string): number | undefined {
	return sealedMemberStatus(sealed, sourceId)?.excludedCount
}

/**
 * Whether a record belongs to the subject.
 *
 * The rule is EXACT and per-source: a source that carries an epoch
 * must match the epoch; a source that carries only a task id matches
 * on the task id; a source that carries NO identity NEVER matches.
 */
function matchesSubject(record: Record<string, unknown>, subject: EvidenceSubject, requireEpoch: boolean): boolean {
	const taskId = record.taskId
	if (typeof taskId !== "string" || taskId !== subject.taskId) {
		return false
	}
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W4):
	// the SESSION is an applicable identity field when the SOURCE
	// carries one and the subject knows one.
	//
	// A record from a DIFFERENT session of the same task belongs to a
	// different execution. It is not this subject's evidence, so it is
	// excluded rather than presented as the subject's own observation.
	const sessionId = record.sessionId
	if (typeof sessionId === "string" && subject.sessionId !== undefined) {
		if (sessionId !== subject.sessionId) {
			return false
		}
	}
	if (requireEpoch) {
		const epoch = record.epoch
		return typeof epoch === "number" && epoch === subject.epoch
	}
	return true
}

/**
 * ACT-CLINEMM-TEL-04 (W3): match a record that carries a SESSION identity
 * but NEVER a task identity.
 *
 * WHY THIS EXISTS
 * ---------------
 *
 * The model-behavior trace is produced by the SDK agent runtime. Its
 * `modelBehaviorTraceIdentity()` stamps `sessionId`, `runId`,
 * `iteration`, `modelRequestId`, `preparationRequestId`, `providerId`
 * and `modelId` - and never `taskId`; the string does not occur in the
 * producer at all.
 *
 * `matchesSubject` requires `record.taskId === subject.taskId`, so it
 * excluded EVERY production model-behavior record, for EVERY task. The
 * triggering incident is exactly that shape: `recordCount: 2077`,
 * `selectedRecordCount: 0`, `excludedRecordCount: 2077`.
 *
 * THE BINDING
 * -----------
 *
 * A record is selected ONLY when the SUBJECT carries a proven session
 * identity AND the record names that same session. Session equality is
 * a real execution binding: two sessions are different executions.
 *
 *   - subject without a session identity      -> nothing is selected.
 *     The evidence is not attributed on a guess; the entry reports an
 *     identity limitation instead (I03, I04).
 *   - record with a session identity          -> it must equal the
 *     subject's session, otherwise it belongs to another execution.
 *   - record that ALSO carries a task id      -> both must agree, so a
 *     cross-task record can never be promoted by a session collision.
 *   - record with only a task id              -> the task must agree.
 *
 * The scope stays TASK_SCOPED: the trace carries no epoch, so it can
 * never be incident-exact.
 */
function matchesSubjectBySession(record: Record<string, unknown>, subject: EvidenceSubject): boolean {
	const capturedSessionId =
		typeof subject.sessionId === "string" && subject.sessionId.length > 0 ? subject.sessionId : undefined
	// MC-01A: WHEN THE CAPTURE HAS NO LIVE SESSION of its own, the
	// RETAINED HISTORICAL session of the subject task is the ATTRIBUTION
	// binding for this ALREADY-RETAINED selection.
	//
	// The precedence is deliberately strict: a captured session, when
	// one exists, always wins and the historical binding is never
	// mixed into it. The historical binding therefore cannot acquire
	// live state, cannot reach a live collector, and cannot promote the
	// records it selects out of their TASK_SCOPED classification.
	const subjectSessionId =
		capturedSessionId ??
		(typeof subject.historicalAttributionSessionId === "string" && subject.historicalAttributionSessionId.length > 0
			? subject.historicalAttributionSessionId
			: undefined)
	const subjectTaskId = typeof subject.taskId === "string" && subject.taskId.length > 0 ? subject.taskId : undefined
	const recordSessionId = typeof record.sessionId === "string" && record.sessionId.length > 0 ? record.sessionId : undefined
	const recordTaskId = typeof record.taskId === "string" && record.taskId.length > 0 ? record.taskId : undefined

	// --- 1. The record NAMES A TASK --------------------------------
	//
	// Then the task identity is the record's own assertion and it must
	// be the SUBJECT task. A known-but-different session is a DIFFERENT
	// execution of that task, so it is excluded too - it must never be
	// presented as this subject's own observation.
	if (recordTaskId !== undefined) {
		if (subjectTaskId === undefined || recordTaskId !== subjectTaskId) {
			return false
		}
		if (recordSessionId !== undefined && subjectSessionId !== undefined && recordSessionId !== subjectSessionId) {
			return false
		}
		return true
	}

	// --- 2. The PRODUCTION shape: the record names NO task ---------
	//
	// The SDK producer stamps only the SESSION, so the session is the
	// only binding available. It is used ONLY when the SUBJECT carries a
	// proven session identity: otherwise nothing is selected and the
	// entry reports an identity limitation rather than guessing.
	return recordSessionId !== undefined && subjectSessionId !== undefined && recordSessionId === subjectSessionId
}

/**
 * The CLOSED set of legitimate turn phases.
 *
 * A phase slot is a VALUE-bearing field: a caller can put an arbitrary
 * string in it. The legacy export validated the value against this
 * closed set at runtime and DROPPED anything outside it. The evidence
 * inventory applies the SAME validation, so no phase slot can become a
 * covert channel for free-form text.
 */
/**
 * Export a phase value ONLY when it is a legitimate turn phase.
 *
 * The CLOSED set of legitimate turn phases lives in the SHARED privacy
 * module, so the capture-time seal, the inventory projection and the
 * export joiner cannot drift apart.
 *
 * A value outside the closed set is DROPPED.
 */
function safePhase(value: unknown): string | undefined {
	return safeTurnPhase(value)
}

/**
 * The privacy-safe projection of one turn-state-writer record.
 *
 * The projection is FLAT: the nested phase triples are flattened to
 * their scalar facts, so no nested object ever reaches the archive.
 */
function projectTswpd(record: Record<string, unknown>): Record<string, unknown> {
	const previous = record.previous as Record<string, unknown> | undefined
	const requested = record.requested as Record<string, unknown> | undefined
	const committed = record.committed as Record<string, unknown> | undefined
	return {
		writerId: record.writerId,
		taskId: record.taskId,
		epoch: record.epoch,
		previousPhase: safePhase(previous?.phase),
		requestedPhase: safePhase(requested?.phase),
		committedPhase: safePhase(committed?.phase),
		previousSeq: previous?.seq,
		committedSeq: committed?.seq,
		capturedAt: record.capturedAt,
	}
}

/**
 * The privacy-safe projection of one CIFR record.
 */
const CIFR_KEYS = [
	"eventSeq",
	"timestamp",
	"stage",
	"outcome",
	"taskId",
	"sessionId",
	"epoch",
	"barrierId",
	"coordinatorInstanceId",
	"phaseWriter",
	"phase",
] as const

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01 (IEEF-01): the SAFE
 * completion-decision PREDICATE allowlist.
 *
 * WHY THIS EXISTS
 * ---------------
 * The flight recorder RECORDS the completion-authority predicates and the
 * marker identity on every causal record, but the archive projection above
 * carries the ENVELOPE only. A real operator archive therefore held 107
 * completion records and NONE of them could answer "why was completion
 * withheld": `predicates` (which is where `elmReason` lives), `detail` and
 * `markerIdentity` were all dropped at the projection boundary.
 *
 * The loss is repaired by projecting a REVIEWED allowlist BY NAME — never by
 * forwarding an arbitrary predicate map. These keys are the bounded decision
 * vocabulary the production coordinator stamps at the completion boundary:
 * decision kind, reason code, classification and named boolean/count
 * predicates. No key here can carry prompt text, provider payloads, command
 * output, tool arguments, environment variables or credentials.
 */
/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01-C1 (W1): the VALUE DOMAIN
 * of one allowlisted CIFR scalar.
 *
 * WHY A DOMAIN IS NEEDED
 * ----------------------
 * IEEF-01 repaired the MISSING decision evidence by projecting a reviewed
 * allowlist of KEY NAMES. A name allowlist closes the NAME surface, but it says
 * NOTHING about the VALUE that arrives under an allowed name: the pre-C1
 * projection forwarded ANY string of up to 512 characters under an allowed key.
 *
 * `elmReason` is exactly such a slot. The production coordinator stamps the Elm
 * hold/authorize reason there, but the FAILURE path stamps an arbitrary ERROR
 * MESSAGE (`reason: err instanceof Error ? err.message : String(err)`), and an
 * error message can carry a provider response body, a workspace path or a
 * credential fragment. A name allowlist alone therefore did not make the export
 * privacy-safe: sensitive text under an ALLOWED key escaped the exporter.
 *
 * Each allowlisted key now declares the DOMAIN its value must belong to. A value
 * outside its domain is OMITTED — never coerced, never truncated into a
 * different fact, never re-typed.
 */
type CifrScalarDomain = "boolean" | "count" | "decision" | "classification" | "reason" | "identity"

/**
 * The INCUMBENT bounded decision vocabulary.
 *
 * `sdk-session-event-coordinator.ts` stamps exactly `authorize`, `hold` and
 * `failure` at the `completion_authority` boundary, and `commit` at the
 * `completion_attempt` boundary. A value outside this set is not a decision the
 * production recorder can produce, so it is omitted.
 */
const CIFR_ELM_DECISION_VOCABULARY: ReadonlySet<string> = new Set<string>(["authorize", "hold", "failure", "commit"])

/**
 * The INCUMBENT bounded failure-classification vocabulary.
 *
 * This is exactly the closed union the authority runtime declares on
 * `ElmCompletionAuthorityDecision` (`kind: "failure"`), so nothing outside it
 * can be produced by the incumbent.
 */
const CIFR_ELM_CLASSIFICATION_VOCABULARY: ReadonlySet<string> = new Set<string>([
	"elm_authority_no_session",
	"elm_authority_decode_error",
	"elm_authority_kernel_error",
	"elm_authority_invalid_transition",
	"elm_authority_unavailable",
])

/**
 * The CLOSED safe REASON vocabularies.
 *
 * WHY IDENTIFIER SYNTAX IS NOT ENOUGH
 * -----------------------------------
 * The first C1 repair bounded a reason to an IDENTIFIER grammar
 * (`/^[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*$/`). That grammar says nothing
 * about MEANING. A synthetic alphanumeric password
 * (`correcthorsebatterystaple`), a GitHub-style token
 * (`ghp_SYNTHETICTOKENVALUE`) and an AWS-style access key
 * (`AKIAIOSFODNN7EXAMPLE`) are all well-formed identifiers, so an
 * underscore-prefixed credential and an arbitrary password both satisfied the
 * grammar and could leave the extension host under an ALLOWED reason key.
 *
 * SYNTAX IS NOT SEMANTIC SAFETY. Each reason field is therefore projected
 * against the CLOSED vocabulary its own incumbent producer stamps, and a value
 * that the incumbent cannot produce is OMITTED.
 *
 * `CIFR_COMPLETION_AUTHORITY_REASON_VOCABULARY` is the Elm completion-authority
 * reason contract: the `hold` reason is one of the Elm `holdReasons` codes, the
 * `authorize` reason is `no_hold_reasons`, and the coordinator's own
 * continuation / hold-path codes are `deferred_continuation`,
 * `observation_unavailable`, `unresolved_containment_failure` and `none`.
 *
 * The runtime's FAILURE reasons (`err.message`, `String(err)`, a provider
 * response body, a decode error detail) are deliberately NOT members: a
 * failure is represented by its bounded `elmClassification`, never by free-form
 * failure text, so nothing an error message can carry is projected as a reason.
 */
const CIFR_COMPLETION_AUTHORITY_REASON_VOCABULARY: ReadonlySet<string> = new Set<string>([
	// The Elm `holdReasons` vocabulary, exactly as `Authority.holdReasonName`
	// encodes it (`apps/vscode/elm/completion-authority/src/Authority.elm`).
	"active_run",
	"pending_prompt",
	"running_background_job",
	"scheduled_continuation",
	"unconsumed_terminal_observation",
	// The Elm `authorize` reason.
	"no_hold_reasons",
	// The coordinator's own hold / continuation reason codes.
	"deferred_continuation",
	"none",
	"observation_unavailable",
	"unresolved_containment_failure",
])

/**
 * The CLOSED vocabulary of the C10 completion-attempt hold reasons.
 *
 * Every value is stamped literally by `sdk-session-event-coordinator.ts`
 * (`c10HoldReason`, the containment holds) or by the manual capture path
 * (`operator_reported`).
 */
const CIFR_COMPLETION_HOLD_REASON_VOCABULARY: ReadonlySet<string> = new Set<string>([
	"held_obligation",
	"none",
	"operator_reported",
	"outstanding_autonomous_work",
	"owner_still_running",
	"suppress_originating_completion",
	"unrecoverable_settled_observation",
	"unresolved_containment_failure",
])

/**
 * The CLOSED vocabulary of the completion COMMIT origins.
 *
 * The deferred path stamps `deferred_continuation`; the phase-boundary export
 * source stamps a turn phase it has ALREADY validated against the incumbent
 * closed `LEGITIMATE_TURN_PHASES` set, which this vocabulary REUSES rather than
 * re-declaring.
 */
const CIFR_COMPLETION_COMMIT_ORIGIN_VOCABULARY: ReadonlySet<string> = new Set<string>([
	"deferred_continuation",
	...LEGITIMATE_TURN_PHASES,
])

/**
 * The CLOSED vocabulary of a PRESERVED PREVIOUS hold reason.
 *
 * The coordinator stamps `preservedPreviousReason: preservedReason ?? "none"`,
 * where `preservedReason` is the previous barrier marker's own closed
 * `DeferredCompletionBarrierReason`.
 */
const CIFR_COMPLETION_PRESERVED_PREVIOUS_REASON_VOCABULARY: ReadonlySet<string> = new Set<string>([
	"delivery_rejected",
	"none",
	"observation_unavailable",
	"stalled_no_progress",
])

/**
 * ACT-CLINEMM-OPD-01-C8-C1-C1-C1-TERMINAL-CAPTURE-EXPORT-FIDELITY-01 — the
 * FINITE C8 terminal-attribution vocabularies.
 *
 * WHY THEY ARE IMPORTED, NOT RESTATED
 * -----------------------------------
 * The producer (`terminal-occurrence-attribution.ts`) classifies each field
 * against its OWN closed vocabulary and stamps the resulting CLASS, never the
 * raw value. The export projection must accept EXACTLY the classes that
 * producer can stamp: a value that is not one of them is not a terminal fact,
 * so it is OMITTED. Restating the lists here would let the two drift apart, so
 * the constants are imported from the producer module and nothing is
 * re-declared.
 *
 * The two bounded SENTINELS are part of the class union each producer function
 * can ACTUALLY return — `UNKNOWN` for an absent / unclassifiable value and
 * `REASON_REDACTED` for a value outside the recognised vocabulary — so they
 * are accepted for exactly the fields that can produce them, and for no other
 * field.
 */
const CIFR_TERMINAL_UNKNOWN_SENTINEL = "UNKNOWN" as const
const CIFR_TERMINAL_REASON_REDACTED_SENTINEL = "REASON_REDACTED" as const

const CIFR_TERMINAL_EVENT_KIND_VOCABULARY: ReadonlySet<string> = new Set<string>(TERMINAL_EVENT_KIND_CLASSES)

const CIFR_TERMINAL_REASON_CLASS_VOCABULARY: ReadonlySet<string> = new Set<string>([
	...LEGACY_TERMINAL_REASON_CLASSES,
	CIFR_TERMINAL_UNKNOWN_SENTINEL,
	CIFR_TERMINAL_REASON_REDACTED_SENTINEL,
])

const CIFR_TERMINAL_PRODUCER_ORIGIN_VOCABULARY: ReadonlySet<string> = new Set<string>(TERMINAL_PRODUCER_ORIGIN_CLASSES)

const CIFR_TERMINAL_PRODUCER_INGRESS_LINKAGE_VOCABULARY: ReadonlySet<string> = new Set<string>(TERMINAL_PRODUCER_INGRESS_LINKAGES)

const CIFR_RUNTIME_TERMINAL_STATUS_VOCABULARY: ReadonlySet<string> = new Set<string>([
	...RUNTIME_TERMINAL_STATUS_CLASSES,
	CIFR_TERMINAL_UNKNOWN_SENTINEL,
])

const CIFR_RUNTIME_STOP_REASON_VOCABULARY: ReadonlySet<string> = new Set<string>([
	...RUNTIME_STOP_REASON_CLASSES,
	CIFR_TERMINAL_UNKNOWN_SENTINEL,
	CIFR_TERMINAL_REASON_REDACTED_SENTINEL,
])

const CIFR_RUNTIME_STAGNATION_OUTCOME_VOCABULARY: ReadonlySet<string> = new Set<string>([
	...RUNTIME_STAGNATION_OUTCOME_CLASSES,
	CIFR_TERMINAL_UNKNOWN_SENTINEL,
	CIFR_TERMINAL_REASON_REDACTED_SENTINEL,
])

/**
 * The vocabulary each reason field is projected against.
 *
 * A field with no entry is NEVER projected: a reason slot is not a free-text
 * slot, so an unknown reason field cannot smuggle content by omission.
 */
const CIFR_REASON_VOCABULARIES: ReadonlyMap<string, ReadonlySet<string>> = new Map<string, ReadonlySet<string>>([
	["elmReason", CIFR_COMPLETION_AUTHORITY_REASON_VOCABULARY],
	["holdReason", CIFR_COMPLETION_HOLD_REASON_VOCABULARY],
	["preservedPreviousReason", CIFR_COMPLETION_PRESERVED_PREVIOUS_REASON_VOCABULARY],
	["commitOrigin", CIFR_COMPLETION_COMMIT_ORIGIN_VOCABULARY],
	// ACT-CLINEMM-OPD-01-C8-C1-C1-C1-TERMINAL-CAPTURE-EXPORT-FIDELITY-01: the
	// SEVEN bounded C8 terminal-attribution classes. Each is projected against
	// its OWN finite vocabulary — the one its producer classifies against — so
	// a value that belongs to a DIFFERENT field's vocabulary is still omitted.
	["terminalEventKind", CIFR_TERMINAL_EVENT_KIND_VOCABULARY],
	["terminalReasonClass", CIFR_TERMINAL_REASON_CLASS_VOCABULARY],
	["terminalProducerOrigin", CIFR_TERMINAL_PRODUCER_ORIGIN_VOCABULARY],
	["terminalProducerIngressLinkage", CIFR_TERMINAL_PRODUCER_INGRESS_LINKAGE_VOCABULARY],
	["runtimeTerminalStatusClass", CIFR_RUNTIME_TERMINAL_STATUS_VOCABULARY],
	["runtimeStopReasonClass", CIFR_RUNTIME_STOP_REASON_VOCABULARY],
	["runtimeStagnationOutcomeClass", CIFR_RUNTIME_STAGNATION_OUTCOME_VOCABULARY],
])

/**
 * A bounded OPAQUE IDENTITY token (an epoch label, not free text).
 *
 * Identity values are produced by the runtime (`epoch-1`); they are allowed the
 * identifier punctuation an opaque id legitimately uses, and nothing else.
 */
const CIFR_IDENTITY_TOKEN_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/
const CIFR_IDENTITY_TOKEN_MAX_LENGTH = 128

/**
 * Whether a value is a member of its field's CLOSED safe reason vocabulary.
 *
 * Membership — not grammar — is the safety property: an arbitrary alphanumeric
 * password or a credential-shaped identifier is not a reason code the
 * incumbent producer can emit, so it is never forwarded.
 */
function cifrValueFitsReasonVocabulary(key: string, value: unknown): value is string {
	if (typeof value !== "string") {
		return false
	}
	return CIFR_REASON_VOCABULARIES.get(key)?.has(value) === true
}

/** Whether a value is a bounded opaque identity token. */
function isCifrIdentityToken(value: unknown): value is string {
	if (typeof value !== "string" || value.length === 0 || value.length > CIFR_IDENTITY_TOKEN_MAX_LENGTH) {
		return false
	}
	return CIFR_IDENTITY_TOKEN_PATTERN.test(value)
}

/**
 * Whether a value belongs to the declared domain.
 *
 * The predicate is a TYPE GUARD: a value it accepts is forwarded with its own
 * type, so `false` and `0` survive as themselves while a coerced string or a
 * structured value never does.
 */
function cifrValueFitsDomain(key: string, domain: CifrScalarDomain, value: unknown): value is string | number | boolean {
	switch (domain) {
		case "boolean":
			return typeof value === "boolean"
		case "count":
			// A count is a FINITE, NON-NEGATIVE INTEGER. `NaN`, `Infinity`, a
			// fraction and a negative value are not counts, so they are omitted
			// rather than exported as a corrupt cardinality. `0` IS a count.
			return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value >= 0
		case "decision":
			return typeof value === "string" && CIFR_ELM_DECISION_VOCABULARY.has(value)
		case "classification":
			return typeof value === "string" && CIFR_ELM_CLASSIFICATION_VOCABULARY.has(value)
		case "reason":
			return cifrValueFitsReasonVocabulary(key, value)
		case "identity":
			return isCifrIdentityToken(value)
	}
}

/**
 * The completion-decision PREDICATE allowlist, with the VALUE DOMAIN of each
 * key.
 *
 * The names are the bounded decision vocabulary the production coordinator
 * stamps at the completion boundary: decision kind, classification, reason
 * codes and named boolean/count predicates. No key here can carry prompt text,
 * provider payloads, command output, tool arguments, environment variables or
 * credentials — and the declared domain now enforces that on the VALUE, not
 * only on the NAME.
 */
const CIFR_PREDICATE_DOMAINS: ReadonlyMap<string, CifrScalarDomain> = new Map<string, CifrScalarDomain>([
	// The decision identity and type (closed vocabularies).
	["elmDecision", "decision"],
	["elmClassification", "classification"],
	// The reason codes. `elmReason` is the ONLY representation of the Elm
	// hold/authorize reason; it is a bounded reason token, never free text.
	["elmReason", "reason"],
	["holdReason", "reason"],
	["preservedPreviousReason", "reason"],
	// The safe completion predicates (booleans).
	["sessionMatched", "boolean"],
	["sameIdentityAsPreviousMarker", "boolean"],
	["hasBarrierMarker", "boolean"],
	["heldObligation", "boolean"],
	["outstandingAutonomousWork", "boolean"],
	["ownerStillRunning", "boolean"],
	["pendingPromptsKnown", "boolean"],
	["pendingPromptAuthorityUnknown", "boolean"],
	["dedupeSuppressed", "boolean"],
	["perJobOutstandingNotifyWork", "boolean"],
	// The safe completion counts (finite, non-negative integers).
	["unconsumedOwnedTerminalResultCount", "count"],
	["unconsumedOwnedTerminalJobIdsCount", "count"],
	["unresolvedContainmentFailureCount", "count"],
	["heldJobIdsCount", "count"],
	["activeNotifyCount", "count"],
	// The bounded continuation epoch label (opaque identity, not a count).
	["continuationSessionEpoch", "identity"],
	// ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01: the C8
	// ACCEPTED-OWNER TERMINAL ADMISSION predicates. Each is a boolean the
	// admission ALREADY evaluated — never a fabricated association.
	["acceptedOwnerBound", "boolean"],
	["incomingOccurrencePresent", "boolean"],
	["occurrenceMatchesAcceptedOwner", "boolean"],
	["acceptedOwnerPendingStart", "boolean"],
	["admissionAuthorized", "boolean"],
])

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01 (IEEF-01): the SAFE
 * completion-decision DETAIL allowlist, with the VALUE DOMAIN of each key.
 *
 * The recorder's bounded `detail` map carries reason codes and counters that
 * are diagnostic but are NOT in the predicate map. They are projected BY
 * NAME, in the SAME closed-list discipline as the shadow receipts above, so
 * an unexpected key can never leave the extension host — and each key now
 * carries the domain its VALUE must belong to (C1/W1).
 */
const CIFR_DECISION_DETAIL_DOMAINS: ReadonlyMap<string, CifrScalarDomain> = new Map<string, CifrScalarDomain>([
	["holdReason", "reason"],
	["commitOrigin", "reason"],
	["preservedPreviousReason", "reason"],
	["unconsumedTerminalCount", "count"],
	["unconsumedOwnedTerminalJobIdsCount", "count"],
	["unresolvedContainmentFailureCount", "count"],
	["heldJobIdsCount", "count"],
	["remainingBlockingJobCount", "count"],
	["continuationSessionEpoch", "identity"],
	// ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01: the C8
	// ACCEPTED-OWNER TERMINAL ADMISSION correlation values. The two
	// occurrence values are OPAQUE IDENTITY tokens (the source-held run
	// identity, used ONLY for correlation); the generation is a bounded
	// count. Each key is omitted by the producer when its value is absent,
	// so a missing identity never renders as a value.
	["acceptedOwnerGeneration", "count"],
	["acceptedOwnerOccurrence", "identity"],
	["incomingTerminalOccurrence", "identity"],
	// ACT-CLINEMM-OPD-01-C8-C1-C1-C1-TERMINAL-CAPTURE-EXPORT-FIDELITY-01: the
	// SEVEN bounded C8 terminal-attribution classes the coordinator stamps on a
	// `terminal_occurrence_admission` record.
	//
	// They are projected through the CLOSED reason-vocabulary dispatch, each
	// against its OWN finite class vocabulary, so ONLY the classified strings
	// the producer can actually stamp leave the host. A value that belongs to
	// another field's vocabulary is still omitted, and ABSENCE stays absent:
	// the export never manufactures a bound association, a runtime status class
	// or a controlled-stop reason. `RUNTIME_TERMINAL_RECORD` keeps its meaning —
	// an occurrence-bound retained runtime observation, not proof of an emitter.
	["terminalEventKind", "reason"],
	["terminalReasonClass", "reason"],
	["terminalProducerOrigin", "reason"],
	["terminalProducerIngressLinkage", "reason"],
	["runtimeTerminalStatusClass", "reason"],
	["runtimeStopReasonClass", "reason"],
	["runtimeStagnationOutcomeClass", "reason"],
])

/**
 * Project a bounded scalar map against a CLOSED key allowlist that declares
 * each key's VALUE DOMAIN.
 *
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01 (A05): `false`, `0` and an
 * ABSENT key are three DIFFERENT facts and stay distinguishable. A key that
 * the recorder did not stamp is NEVER manufactured as `false` or `0`: only a
 * key that is actually PRESENT is forwarded, and its value keeps its own
 * type.
 *
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01-C1 (W1): PRESENCE IS NOT
 * SUFFICIENCY. A present value that does not belong to its declared domain is
 * OMITTED, so an allowed key can no longer smuggle free-form text (or a
 * corrupt count) into the archive.
 */
function pickCifrBoundedScalars(
	source: unknown,
	domains: ReadonlyMap<string, CifrScalarDomain>,
): Record<string, string | number | boolean> {
	if (!source || typeof source !== "object" || Array.isArray(source)) {
		return {}
	}
	const record = source as Record<string, unknown>
	const out: Record<string, string | number | boolean> = {}
	for (const [key, domain] of domains) {
		// ABSENT stays absent — `Object.hasOwn` is the presence test, so a
		// present `false` / `0` is never confused with a missing key.
		if (!Object.hasOwn(record, key)) {
			continue
		}
		const value = record[key]
		// `null`, `undefined`, a structured value and a value outside the
		// key's declared domain are all NOT forwarded: the projection never
		// carries free-form content and never carries a corrupt cardinality.
		if (cifrValueFitsDomain(key, domain, value)) {
			out[key] = value
		}
	}
	return out
}

/**
 * Project one completion IDENTITY triple.
 *
 * ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01 (A04): the marker identity
 * is what makes a hold attributable to the session/task/epoch that held the
 * obligation, and it is correlatable with the record's OWN lifecycle identity
 * because both travel on the same record.
 */
function pickCifrIdentity(source: unknown): Record<string, string | number> | undefined {
	if (!source || typeof source !== "object" || Array.isArray(source)) {
		return undefined
	}
	const identity = source as Record<string, unknown>
	const out: Record<string, string | number> = {}
	if (typeof identity.sessionId === "string" && identity.sessionId.length > 0 && identity.sessionId.length <= 512) {
		out.sessionId = identity.sessionId
	}
	if (typeof identity.taskId === "string" && identity.taskId.length > 0 && identity.taskId.length <= 512) {
		out.taskId = identity.taskId
	}
	if (typeof identity.epoch === "number" && Number.isFinite(identity.epoch)) {
		out.epoch = identity.epoch
	}
	return Object.keys(out).length > 0 ? out : undefined
}

/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the SHADOW receipt's
 * correlated fields.
 *
 * The shadow receipt carries its correlated facts (the policy and
 * evaluator identities, the dispositions, the incumbent and the candidate,
 * the latencies, the input provenance) in the recorder's bounded `detail`
 * map. The general CIFR projection carries only the envelope fields, so
 * the shadow's fields are projected EXPLICITLY and BY NAME.
 *
 * The projection is a CLOSED list: no free-form property name is
 * forwarded, so a shadow receipt cannot smuggle content into the export.
 */
const CIFR_SHADOW_DETAIL_KEYS = [
	"hook",
	"invocationRevision",
	"decisionId",
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W1): the
	// attribution class of the observation the record describes.
	//
	// It is projected by NAME, like every other shadow field: the class
	// is what makes an epoch-unresolved observation distinguishable from
	// a fully attributed one, instead of both being absent.
	"attribution",
	"policySourceSha256",
	"evaluatorClosureDigest",
	"contractDigest",
	"verificationDomain",
	"invariantContract",
	"admissionDisposition",
	"guardDisposition",
	"queueDisposition",
	"executionMode",
	"evidenceClassification",
	"incumbent",
	"candidate",
	"effectiveDecision",
	"evaluatorMs",
	"hostVisibleShadowMs",
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W2): the
	// EFFECTIVE evaluator budget the recorded latency was measured
	// under. The production default and the widened packaged witness
	// budget are DIFFERENT facts, so the budget travels with the
	// latency.
	"budgetCompileMs",
	"budgetEvaluateMs",
	"inputProvenance",
	"observedRequestInputTokens",
	"observedRequestTriggerTokens",
	"observedMaxInputTokens",
	"observedUnderestimateFactor",
	"observedEffectiveMode",
	"observedShouldCompact",
	"observedCompactionInitiated",
	"reason",
	// ACT-CLINEMM-HEP-TWL-LIVE-REJECTION-01 (W1): the TWL ALLOCATION
	// shadow's correlated fields.
	//
	// The TWL allocation shadow publishes a RICH receipt into the SAME
	// consolidated recorder, but its fields are DISJOINT from the
	// compaction shadow's: it carries the work-item identity, the
	// proposal-time action, the AUTHORITATIVE allocation disposition, the
	// advisory's agreement and recommendation, the EIGHT transport limits
	// and the allocation-side input provenance.
	//
	// They are projected BY NAME here, in the same closed-list discipline
	// as the compaction shadow's fields, so the TWL receipt survives the
	// archive with its policy-specific detail intact instead of being
	// exported as a bare envelope.
	"itemId",
	"proposalTimeAction",
	"authoritativeDisposition",
	"advisoryAgreement",
	"advisoryRecommendation",
	"budgetSourceBytes",
	"budgetInputBytes",
	"budgetOutputBytes",
	"budgetIpcBytes",
	"budgetConcurrentEvaluators",
	"budgetCollectionCardinality",
	"observedIsSameItemRenewal",
	"observedIncumbentBlockers",
	"observedIncumbentOwnedWait",
	"observedIncumbentDistinctReceiptIds",
	"observedIncumbentNegativeReceiptIds",
	"observedIncumbentObservationCovered",
	"observedIncumbentDeclaredProgress",
	"observedIndependentAlternativeCount",
	"observedIncumbentChildCount",
	"observedIncumbentRenewalCount",
	"observedIncumbentExpiryCount",
	"eligibilityProxyLimitations",
] as const

/**
 * The stages whose receipts carry a SHADOW detail projection.
 *
 * ACT-CLINEMM-HEP-TWL-LIVE-REJECTION-01 (W1): the TWL ALLOCATION shadow
 * stage is named here, so its receipt is projected with its detail map
 * exactly as the compaction shadow's receipt already was.
 *
 * Before this, the projection applied ONLY to `compaction_shadow`, so a
 * `twl_allocation_shadow` record was exported as a bare envelope with no
 * detail at all — which is precisely why the live archive could not tell
 * an admission rejection from an input-contract rejection from an
 * evaluator failure.
 */
const CIFR_SHADOW_DETAIL_STAGES = new Set<string>(["compaction_shadow", "twl_allocation_shadow"])

/**
 * Project a shadow receipt's correlated detail.
 *
 * The values are bounded scalars and a CLOSED set of names, so the
 * projection cannot carry free-form content.
 */
function pickCifrShadowDetail(detail: unknown): Record<string, unknown> {
	if (!detail || typeof detail !== "object" || Array.isArray(detail)) {
		return {}
	}
	const source = detail as Record<string, unknown>
	const out: Record<string, unknown> = {}
	for (const key of CIFR_SHADOW_DETAIL_KEYS) {
		const value = source[key]
		if (value === undefined || value === null) {
			continue
		}
		if (typeof value === "string") {
			if (value.length > 512) {
				continue
			}
			out[key] = value
			continue
		}
		if (typeof value === "number" || typeof value === "boolean") {
			out[key] = value
		}
	}
	return out
}

/**
 * The privacy-safe projection of one BCAPT record.
 */
const BCAPT_KEYS = [
	"capturedAt",
	"sessionId",
	"taskId",
	"epoch",
	"writerId",
	"requestedPhase",
	"committedPhase",
	"eligibleForCoalescedContinuation",
	"unconsumedOwnedTerminalResultsForC10",
	"ownerStillRunningForC10",
	"heldObligationForC10",
	"outstandingAutonomousWork",
	"liveToolsAvailable",
	"liveToolsCount",
	"canObserveHeldResults",
] as const

/**
 * The privacy-safe projection of one CCARD record.
 */
const CCARD_KEYS = ["seq", "at", "stage", "origin", "sessionId", "taskId", "jobId"] as const

/**
 * The privacy-safe projection of one task-header selector record.
 */
const THSI_KEYS = [
	"capturedAt",
	"stateVersion",
	"publicationShadowBinding",
	"canonicalShadowPhase",
	"localShadowTurnSeq",
	"currentLegacyPhase",
	"seq",
	"selectedPhase",
	"selectedSource",
] as const

/**
 * The privacy-safe projection of one host-ownership record.
 *
 * The `sessionStatus` and `lastInteractiveTurnFinishReason` slots are
 * VALUE-bearing: a caller could put an arbitrary string in them. They
 * are validated against their CLOSED sets and an out-of-set value is
 * DROPPED, exactly as the phase slots are.
 */
const HOST_OWNERSHIP_KEYS = [
	"stateVersion",
	"_ptadPushId",
	"sessionId",
	"taskId",
	"epoch",
	"observationAvailable",
	"lastInteractiveTurnFinishReason",
	"sessionStatus",
	"sessionIsRunning",
] as const

/**
 * The closed set of legitimate session statuses.
 */
const LEGITIMATE_SESSION_STATUSES: ReadonlySet<string> = new Set<string>([
	"idle",
	"running",
	"pending",
	"completed",
	"failed",
	"cancelled",
])

/**
 * The closed set of legitimate agent finish reasons.
 */
const LEGITIMATE_FINISH_REASONS: ReadonlySet<string> = new Set<string>([
	"completed",
	"max_iterations",
	"aborted",
	"mistake_limit",
	"error",
])

/**
 * The closed set of legitimate post-terminal-authority capture kinds.
 */
const LEGITIMATE_CAPTURE_KINDS: ReadonlySet<string> = new Set<string>(["extension-push", "webview-raw-incoming"])

/**
 * The privacy-safe projection of one post-terminal-authority record.
 *
 * The `captureKind` and `origin` slots are VALUE-bearing and are
 * validated against their CLOSED sets.
 */
const PTAD_KEYS = ["stateVersion", "_ptadPushId", "captureKind", "capturedAt", "origin", "sessionId", "taskId", "epoch"] as const

/**
 * Project one host-ownership record with its value-bearing slots
 * validated.
 */
function projectHostOwnership(record: Record<string, unknown>): Record<string, unknown> {
	const projected = pick(record, HOST_OWNERSHIP_KEYS)
	const status = projected.sessionStatus
	if (typeof status === "string" && !LEGITIMATE_SESSION_STATUSES.has(status)) {
		delete projected.sessionStatus
	}
	const reason = projected.lastInteractiveTurnFinishReason
	if (typeof reason === "string" && !LEGITIMATE_FINISH_REASONS.has(reason)) {
		delete projected.lastInteractiveTurnFinishReason
	}
	return projected
}

/**
 * Project one post-terminal-authority record with its value-bearing
 * slots validated.
 */
function projectPtad(record: Record<string, unknown>): Record<string, unknown> {
	const projected = pick(record, PTAD_KEYS)
	const kind = projected.captureKind
	if (typeof kind === "string" && !LEGITIMATE_CAPTURE_KINDS.has(kind)) {
		delete projected.captureKind
	}
	const origin = projected.origin
	if (typeof origin === "string" && origin !== "extension" && origin !== "webview") {
		delete projected.origin
	}
	return projected
}

/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-01A (W1): the model-behavior-trace record
 * projection lives in the SHARED module
 * (`incident-evidence-mbt-facts.ts`), which owns the envelope, the
 * record-level identity and the payload rules.
 */

/**
 * The privacy-safe projection of one background-owner-correlation record.
 */
const BOCOR_KEYS = [
	"event",
	"capturedAt",
	"taskId",
	"sessionEventSessionId",
	"activeSessionId",
	"currentPhase",
	"candidatePhase",
	"guardAvailable",
] as const

/**
 * The privacy-safe projection of one background-job-liveness record.
 */
const BJLA_KEYS = [
	"event",
	"capturedAt",
	"jobId",
	"managerInstance",
	"hostInstance",
	// ACT-CLINEMM-EAC-11 (W3/Q09) — TERMINAL OBSERVATION CAUSAL CAPTURE.
	//
	// The projection previously retained ONLY `event`, `capturedAt` and
	// `jobId`. That was sufficient for the incumbent containment/liveness
	// records, but it SILENTLY DROPPED the identities and outcomes the EAC-11
	// capture exists to carry: an exported `terminal_observation_commitment`
	// record would have lost its `invocationId`, its `phase` and its
	// `settlementOutcome`, so the chain
	//   PUBLICATION -> HELD_OBLIGATION -> OBSERVATION -> COMMITMENT
	//   -> SETTLEMENT -> REEVALUATION
	// could NOT be joined from the artifact even though it was joinable in
	// memory. The Q09 export gate is what establishes this, and extending this
	// allowlist is the SMALLEST correction to the retention boundary.
	//
	// Every added key is a bounded semantic scalar or an opaque identity.
	// `reason` is deliberately ABSENT and must never be added: the ACT forbids
	// exporting free-form reason strings, and the capture drops them before the
	// record is constructed.
	"ownerSessionId",
	"ownerTaskId",
	"invocationId",
	"phase",
	"decisionClass",
	"ownerRelation",
	"executionEpoch",
	"resolution",
	"settlementOutcome",
	// ACT-CLINEMM-EAC-11-C1 (W1): the field is named for the boundary it is
	// ACTUALLY read at. `stillHeldAtReevaluation` is gone — it is never
	// re-exported under a name that claims an observation the capture did not
	// make.
	"heldAtCommitmentBoundary",
	// The explicit reevaluation classification, carried so a reader can never
	// read "not held at commitment" as "released at reevaluation".
	"reevaluationMembership",
	"affectedCount",
	"heldCount",
	"activeNotifyCount",
] as const

/**
 * Collect the EVIDENCE INVENTORY for a subject.
 *
 * Every inventoried collector is read, classified and given an explicit
 * disposition. The records included are the privacy-safe projections
 * selected against the subject's exact identity.
 *
 * The counter-only collectors are CONTEXTUAL: their own source
 * contract does not establish a per-task scope, so they are reported
 * as SESSION_SCOPED / HOST_SCOPED and no per-task attribution is
 * manufactured for them.
 */
/**
 * Convert a LIVE inventory into the sealed snapshot shape.
 *
 * The sealed snapshot is the SAME information as the live inventory:
 * the privacy-safe records, the acquisition time, the activation
 * observation, the selected and excluded counts, the known loss, the
 * explicit exclusion and the availability of every source.
 *
 * There is exactly ONE projection implementation: the live collection
 * below. The seal does not re-project anything; it COPIES what the
 * canonical inventory already produced.
 */
export function toSealedEvidenceInventory(inventory: EvidenceInventory): SealedEvidenceInventory {
	return {
		schemaVersion: inventory.schemaVersion,
		acquiredAt: inventory.acquiredAt,
		subject: inventory.subject,
		entries: inventory.entries.map((entry) => ({
			sourceId: entry.sourceId,
			membership: entry.membership,
			...(entry.exclusionReason ? { exclusionReason: entry.exclusionReason } : {}),
			armed: entry.armed,
			availability: entry.availability,
			identityScope: entry.identityScope,
			acquiredAt: entry.acquiredAt,
			recordCount: entry.recordCount,
			selectedRecordCount: entry.selectedRecordCount,
			excludedRecordCount: entry.excludedRecordCount,
			loss: entry.loss,
			...(entry.evictedRecordCount !== undefined ? { evictedRecordCount: entry.evictedRecordCount } : {}),
			...(entry.unobservedCandidateCount !== undefined ? { unobservedCandidateCount: entry.unobservedCandidateCount } : {}),
			...(entry.reason ? { reason: entry.reason } : {}),
			...(entry.memberPath ? { memberPath: entry.memberPath } : {}),
			...(entry.records ? { records: entry.records } : {}),
		})),
	}
}

/**
 * ACQUIRE the complete canonical evidence inventory at the capture
 * boundary.
 *
 * This is the acquisition the manual seal performs: every canonical
 * collector is read NOW, projected privacy-safely NOW, and frozen.
 *
 * A source that holds no record for the subject is present with an
 * EXPLICIT unavailability, so it can never be silently reconstructed
 * from a live recorder at export time.
 */
export function captureEvidenceInventory(
	subject: EvidenceSubject,
	twlCapture?: TwlAllocationCaptureResult | undefined,
	capacityCapture?: ObservationCapacityCaptureResult | undefined,
	decisionCapture?: ExecutionStagnationDecisionCaptureResult | undefined,
): SealedEvidenceInventory {
	return toSealedEvidenceInventory(collectEvidenceInventory(subject, undefined, twlCapture, capacityCapture, decisionCapture))
}

/**
 * Rebuild the inventory from a RETAINED sealed snapshot.
 *
 * No live recorder is consulted: the returned inventory is exactly what
 * was acquired at the capture boundary.
 */
export function inventoryFromSealedEvidence(sealed: SealedEvidenceInventory): EvidenceInventory {
	return {
		schemaVersion: sealed.schemaVersion,
		acquiredAt: sealed.acquiredAt,
		subject: sealed.subject,
		entries: sealed.entries.map((entry) => ({
			sourceId: entry.sourceId,
			armed: entry.armed,
			membership: entry.membership,
			...(entry.exclusionReason ? { exclusionReason: entry.exclusionReason } : {}),
			availability: entry.availability,
			identityScope: entry.identityScope,
			acquiredAt: entry.acquiredAt,
			recordCount: entry.recordCount,
			selectedRecordCount: entry.selectedRecordCount,
			excludedRecordCount: entry.excludedRecordCount,
			loss: entry.loss,
			...(entry.evictedRecordCount !== undefined ? { evictedRecordCount: entry.evictedRecordCount } : {}),
			...(entry.unobservedCandidateCount !== undefined ? { unobservedCandidateCount: entry.unobservedCandidateCount } : {}),
			...(entry.reason ? { reason: entry.reason } : {}),
			...(entry.memberPath ? { memberPath: entry.memberPath } : {}),
			...(entry.records ? { records: entry.records } : {}),
		})),
	}
}

/**
 * The CANONICAL source catalogue.
 *
 * It names every collector the canonical incident ZIP inventories,
 * with the archive member its records are written to.
 *
 * It exists so the LEGACY PARTIAL SEAL path can name the sources it
 * never acquired. Without it, a source missing from a legacy seal
 * could only be discovered by consulting a live recorder - which is
 * exactly what the legacy path must never do.
 */
const CANONICAL_SOURCE_CATALOGUE: readonly {
	readonly sourceId: string
	readonly memberPath: string
}[] = [
	{ sourceId: "completion_incident_flight_recorder", memberPath: "evidence-completion-flight-recorder.jsonl" },
	{ sourceId: "turn_state_writer_provenance", memberPath: "evidence-turn-state-writers.jsonl" },
	{ sourceId: "bcb_observation_unavailable_capture", memberPath: "evidence-bcb-observation-unavailable.jsonl" },
	{ sourceId: "host_ownership_diagnostic", memberPath: "evidence-host-ownership.jsonl" },
	{ sourceId: "post_terminal_authority_diagnostic", memberPath: "evidence-post-terminal-authority.jsonl" },
	{ sourceId: "continuation_cardinality_authority", memberPath: "evidence-continuation-cardinality.jsonl" },
	{ sourceId: "model_behavior_trace", memberPath: "evidence-model-behavior-trace.jsonl" },
	{ sourceId: "background_owner_correlation", memberPath: "evidence-background-owner-correlation.jsonl" },
	{ sourceId: "background_job_liveness_authority", memberPath: "evidence-background-job-liveness.jsonl" },
	{ sourceId: "task_header_selector_input", memberPath: "evidence-task-header-selector-input.jsonl" },
	{ sourceId: "completion_authority_elm_counters", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "completion_continuation_delivery_counters", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "completion_continuation_upstream_counters", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "continuation_cardinality_counters", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "lifecycle_clear_recorder", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "cancel_liveness_diagnostic", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "extension_host_hotloop_diagnostic", memberPath: "evidence-contextual-counters.jsonl" },
	{ sourceId: "roundc_latency_trace", memberPath: "evidence-contextual-counters.jsonl" },
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the HEP
	// compaction shadow's AVAILABILITY classification. A legacy partial
	// seal never acquired it, so its HEP state REMAINS UNAVAILABLE and is
	// never reconstructed from the live process.
	{ sourceId: HEP_SHADOW_AVAILABILITY_SOURCE_ID, memberPath: HEP_SHADOW_AVAILABILITY_MEMBER },
	// ACT-CLINEMM-TEL-03: the TWL allocation telemetry evidence. A legacy
	// partial seal never acquired it, so its historical evidence REMAINS
	// UNAVAILABLE and is never reconstructed from a live ledger.
	{ sourceId: TWL_ALLOCATION_TEVIDENCE_SOURCE_ID, memberPath: TWL_ALLOCATION_TEVIDENCE_MEMBER },
	// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): the observation-capacity
	// diagnostic. A legacy partial seal never acquired it, so its
	// historical capacity state REMAINS UNAVAILABLE and is never
	// reconstructed from a live coordinator.
	//
	// The catalogue entry matters for CONSERVATION: without it the
	// legacy path would name NO capacity source at all, so the archive's
	// `evidence-index.json` would silently omit a source whose member
	// the archive still writes. The source is named with an explicit
	// unavailability instead.
	{ sourceId: OBSERVATION_CAPACITY_SOURCE_ID, memberPath: OBSERVATION_CAPACITY_MEMBER },
]

/**
 * Build the inventory of a LEGACY MANUAL PARTIAL SEAL.
 *
 * A legacy partial seal is a seal taken before the complete canonical
 * inventory existed: it covers a SUBSET of the collectors. It is NOT
 * an automatic incident, so it must NOT take the live-join path.
 *
 * The projection is built EXCLUSIVELY from the seal:
 *
 *   - a source the seal ACQUIRED is reported with the seal's own
 *     arming observation, counts and availability, and
 *   - a source the seal never acquired is reported as explicitly
 *     unavailable, with the reason stating that the historical
 *     evidence was not acquired at the capture boundary.
 *
 * NO live recorder is consulted. The missing historical evidence
 * REMAINS UNAVAILABLE instead of being silently reconstructed.
 */
function inventoryFromLegacyPartialSeal(sealed: AutomaticIncidentSealedEvidence, subject: EvidenceSubject): EvidenceInventory {
	const acquiredAt = sealed.sealedAt
	const members = sealed.sources.members ?? []
	const acquired = new Map(members.map((member) => [member.sourceId, member.status]))
	const phaseWriters = (sealed.sources.phaseWriters ?? []) as readonly unknown[]
	const continuation = sealed.sources.continuationSummary as
		| { readonly bcaptRecords?: readonly unknown[]; readonly ccardRecords?: readonly unknown[] }
		| undefined
	const recordsFor = (sourceId: string): readonly unknown[] | undefined => {
		if (sourceId === "turn_state_writer_provenance") {
			return phaseWriters.length > 0 ? phaseWriters : undefined
		}
		if (sourceId === "bcb_observation_unavailable_capture") {
			const records = continuation?.bcaptRecords ?? []
			return records.length > 0 ? records : undefined
		}
		if (sourceId === "continuation_cardinality_authority") {
			const records = continuation?.ccardRecords ?? []
			return records.length > 0 ? records : undefined
		}
		return undefined
	}
	const entries: EvidenceInventoryEntry[] = CANONICAL_SOURCE_CATALOGUE.map((source) => {
		const status = acquired.get(source.sourceId)
		if (!status) {
			// The seal NEVER acquired this source. Its historical
			// evidence is unavailable, and it is never reconstructed
			// from a live recorder.
			return {
				sourceId: source.sourceId,
				armed: false,
				membership: "canonical" as const,
				availability: "LIVE_UNOBSERVABLE" as const,
				identityScope: "IDENTITY_UNBOUND" as const,
				acquiredAt,
				recordCount: 0,
				selectedRecordCount: 0,
				excludedRecordCount: 0,
				loss: false,
				reason: "the legacy partial seal did not acquire this source at the capture boundary",
				memberPath: source.memberPath,
			}
		}
		const records = recordsFor(source.sourceId)
		const selectedRecordCount = records?.length ?? status.recordCount
		return {
			sourceId: source.sourceId,
			armed: status.armed,
			membership: "canonical" as const,
			availability: selectedRecordCount > 0 ? ("AVAILABLE" as const) : ("ENABLED_NO_EVENTS" as const),
			identityScope: "TASK_SCOPED" as const,
			acquiredAt,
			recordCount: status.recordCount,
			selectedRecordCount,
			excludedRecordCount: status.excludedCount,
			loss: false,
			...(status.reason !== undefined ? { reason: status.reason } : {}),
			memberPath: source.memberPath,
			...(records !== undefined ? { records } : {}),
		}
	})
	// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01): the
	// PROVIDER-REQUEST METADATA acquisition, for the LEGACY PARTIAL SEAL
	// path as well.
	//
	// The legacy seal never acquired this family, so its HISTORICAL
	// evidence is not reconstructed from the seal. The capture root is
	// however a DURABLE, READ-ONLY store the operator's own runtime
	// wrote — the same store the live path reads. Reading it here is a
	// read of retained evidence, not a reconstruction of the sealed
	// rings, and it is reported with the acquisition's own truthful
	// availability so a reader can never mistake an absent capture for
	// a complete one.
	const providerRequestAcquisition = acquireProviderRequestCaptureEvidence({
		subject: {
			sessionId: subject.sessionId,
			taskId: subject.taskId,
		},
	})
	entries.push({
		sourceId: PROVIDER_REQUEST_CAPTURE_SOURCE_ID,
		armed: providerRequestAcquisition.armed,
		membership: "canonical",
		availability: providerRequestAcquisition.availability,
		identityScope: providerRequestAcquisition.identityScope,
		acquiredAt,
		recordCount: providerRequestAcquisition.matchedRecordCount,
		selectedRecordCount: providerRequestAcquisition.includedRecordCount,
		excludedRecordCount: providerRequestAcquisition.excludedByScopeCount,
		loss: false,
		// PRX-01-C1: the acquisition's INCOMPLETE OBSERVATION survives
		// into the canonical inventory as a structured fact, not only as
		// prose in the reason. It is present only when the observation
		// was actually partial.
		...(providerRequestAcquisition.unobservedCandidateCount > 0
			? { unobservedCandidateCount: providerRequestAcquisition.unobservedCandidateCount }
			: {}),
		reason: providerRequestAcquisition.reason,
		memberPath: PROVIDER_REQUEST_CAPTURE_MEMBER,
		records: providerRequestAcquisition.records,
	})
	return {
		schemaVersion: EVIDENCE_INVENTORY_SCHEMA_VERSION,
		acquiredAt,
		subject,
		entries,
	}
}

export function collectEvidenceInventory(
	subject: EvidenceSubject,
	sealed?: AutomaticIncidentSealedEvidence,
	twlCapture?: TwlAllocationCaptureResult | undefined,
	capacityCapture?: ObservationCapacityCaptureResult | undefined,
	decisionCapture?: ExecutionStagnationDecisionCaptureResult | undefined,
): EvidenceInventory {
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W2):
	// the RETAINED SNAPSHOT is authoritative.
	//
	// A manual incident carries the COMPLETE canonical inventory it
	// acquired at the capture boundary. When it is present, the
	// inventory is REBUILT from that snapshot and NO live recorder is
	// consulted: a source that was not acquired stays explicitly
	// unavailable instead of being silently reconstructed at export
	// time, and a record written after the capture cannot change the
	// exported artifact.
	//
	// An automatic incident carries NO seal: it keeps its live-join
	// path, exactly as the predecessor's eight regression witnesses
	// require.
	if (sealed?.sources?.inventory) {
		return inventoryFromSealedEvidence(sealed.sources.inventory)
	}
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// a LEGACY MANUAL PARTIAL SEAL is NOT an automatic live join.
	//
	// The pre-correction code fell through to the live-join path
	// whenever the seal carried no complete inventory, which is
	// exactly the shape of a LEGACY manual partial seal: a seal taken
	// by the predecessor, which covered only three of the canonical
	// collectors. The export therefore SILENTLY RECONSTRUCTED the
	// missing historical evidence from the LIVE rings: the artifact
	// claimed to be a captured snapshot while a record written after
	// the capture could change it, and the historical evidence the
	// legacy seal never acquired was presented as if it had been.
	//
	// The legacy manual partial seal is now kept SEPARATE from the
	// automatic live join. Its missing historical evidence REMAINS
	// UNAVAILABLE, and it is never reconstructed from a live recorder.
	// Only an incident that carries NO seal at all - the automatic
	// incident - keeps the live-join path.
	if (sealed) {
		return inventoryFromLegacyPartialSeal(sealed, subject)
	}
	return collectLiveEvidenceInventory(subject, sealed, twlCapture, capacityCapture, decisionCapture)
}

/**
 * The LIVE-JOIN inventory.
 *
 * It is the path of the AUTOMATIC incident: the incident carries no
 * seal, so the evidence is joined from the LIVE collector rings at
 * export time. Its established semantics are unchanged.
 */
function collectLiveEvidenceInventory(
	subject: EvidenceSubject,
	sealed?: AutomaticIncidentSealedEvidence,
	twlCapture?: TwlAllocationCaptureResult | undefined,
	capacityCapture?: ObservationCapacityCaptureResult | undefined,
	decisionCapture?: ExecutionStagnationDecisionCaptureResult | undefined,
): EvidenceInventory {
	const acquiredAt = new Date().toISOString()
	const entries: EvidenceInventoryEntry[] = []

	// ACT-CLINEMM-TEL-03: the TWL allocation telemetry.
	//
	// It is placed FIRST so the index reads the allocation evidence before
	// the contextual counters. The record is the one CAPTURED at the
	// incident's capture boundary: it is never re-acquired here.
	entries.push(twlAllocationEntry(subject, twlCapture, acquiredAt))

	const hepAvailability = getHepCompactionShadowAvailability()
	// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the TWL ALLOCATION
	// shadow's AVAILABILITY — the projection that was MISSING.
	//
	// The consolidated capture previously reported the compaction shadow's
	// availability and said NOTHING about the TWL allocation shadow's, so a
	// reader could not distinguish "disabled" from "unavailable" from
	// "never exercised". Those are three DIFFERENT facts, and the export
	// now states which one it is.
	//
	// It is HOST_SCOPED, exactly like the compaction shadow's projection:
	// the shadow's availability is a property of the extension process, not
	// of the subject's task. The attribution classes are exported
	// INDIVIDUALLY, conserving the compaction shadow's attribution scope.
	const twlHepAvailability = getHepTwlAllocationShadowAvailability()
	const twlHepAvailabilityRecord = {
		sourceId: HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID,
		availability: twlHepAvailability.availability,
		armed: twlHepAvailability.armed,
		installed: twlHepAvailability.installed,
		receiptCount: twlHepAvailability.receiptCount,
		attributionCounts: twlHepAvailability.attributionCounts,
		reason: twlHepAvailability.reason,
	}
	entries.push({
		sourceId: HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_SOURCE_ID,
		armed: twlHepAvailability.armed,
		membership: "canonical",
		// The availability vocabulary is the SEALED one, so the
		// classification cannot drift between the sealed snapshot and the
		// live inventory.
		availability:
			twlHepAvailability.availability === "AVAILABLE"
				? "AVAILABLE"
				: twlHepAvailability.availability === "ARMED_NO_EVENTS"
					? "ENABLED_NO_EVENTS"
					: twlHepAvailability.availability === "UNAVAILABLE"
						? "CAPTURE_FAILED"
						: "DISABLED",
		identityScope: "HOST_SCOPED",
		acquiredAt,
		recordCount: 1,
		selectedRecordCount: 1,
		excludedRecordCount: 0,
		loss: false,
		reason: twlHepAvailability.reason,
		memberPath: HEP_TWL_ALLOCATION_SHADOW_AVAILABILITY_MEMBER,
		records: [twlHepAvailabilityRecord],
	})

	// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the EFFECTIVE FEATURE
	// CONFIGURATION disclosure.
	//
	// It records: the active profile, every experimental feature's
	// EFFECTIVE state, the CONFIGURATION SOURCE that decided it, and the
	// activation availability of the two shadow features.
	//
	// The three levels are kept DISTINCT, because collapsing them is what
	// made the motivating run uninterpretable:
	//
	//   - ENABLED   the feature is effectively switched on.
	//   - INSTALLED the feature's runtime was actually constructed.
	//   - EXERCISED the feature actually observed something.
	//
	// A feature can be ENABLED without being INSTALLED (packaged assets
	// absent) and INSTALLED without being EXERCISED (no decision observed),
	// so the disclosure carries all three separately.
	//
	// It is HOST_SCOPED: the effective configuration is a property of the
	// extension process, not of the subject's task.
	//
	// NO SECRET ENVIRONMENT VALUE IS EXPORTED. Only the override variable
	// NAMES and the resolved BOOLEAN states are disclosed.
	const featureActivation = getDogfoodFeatureActivationState()
	// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the disclosure must
	// report the profile that was ACTUALLY IN FORCE when the extension
	// activated, not a re-read of the ambient environment.
	//
	// Re-reading `process.env` here would be wrong twice over: the ambient
	// environment may differ from the environment the activation seam
	// resolved, and a re-read could report a profile that was never in
	// force. So the seam's resolved profile is the authority, and the
	// registry is resolved AGAINST THAT PROFILE.
	const disclosureProfile = featureActivation?.profile ?? toFeatureProfile(resolveClineMmRuntimeProfile(process.env))
	const featureStates = Array.from(resolveDogfoodFeatureStates(process.env, disclosureProfile).values())
	const featureConfigurationRecord = {
		sourceId: DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID,
		activeProfile: featureStates[0]?.profile ?? featureActivation?.profile ?? "stable",
		features: featureStates.map((state: ResolvedDogfoodFeatureState) => ({
			id: state.id,
			label: state.label,
			classification: state.classification,
			behaviour: state.behaviour,
			authorityImpact: state.authorityImpact,
			enabled: state.enabled,
			source: state.source,
			// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01): the
			// EFFECTIVE MODE of a mode-shaped feature. It is part of the
			// activation state, so it MUST be disclosed: an operator
			// reading the export has to be able to tell a "summary"
			// capture from a "full" one, and "full" retains the RAW
			// provider payload. `null` for every bit-shaped feature.
			mode: state.mode,
			// The variable NAME only; the VALUE is never exported.
			overrideEnvVar: state.overrideEnvVar,
			malformedOverrideReason: state.malformedOverrideReason,
			dogfoodOnly: state.dogfoodOnly,
		})),
		// The ACTIVATION AVAILABILITY of the two shadow features, carried
		// from the EXISTING availability sources so the disclosure cannot
		// drift from what actually happened.
		availability: {
			"hep-compaction-shadow": {
				enabled:
					featureStates.find((s: ResolvedDogfoodFeatureState) => s.id === "hep-compaction-shadow")?.enabled ?? false,
				installed: hepAvailability.installed,
				exercised: hepAvailability.receiptCount > 0,
				availability: hepAvailability.availability,
				reason: hepAvailability.reason,
			},
			"hep-twl-allocation-shadow": {
				enabled:
					featureStates.find((s: ResolvedDogfoodFeatureState) => s.id === "hep-twl-allocation-shadow")?.enabled ??
					false,
				installed: twlHepAvailability.installed,
				exercised: twlHepAvailability.receiptCount > 0,
				availability: twlHepAvailability.availability,
				reason: twlHepAvailability.reason,
			},
		},
	}
	entries.push({
		sourceId: DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID,
		armed: featureStates.some((state: ResolvedDogfoodFeatureState) => state.enabled),
		membership: "canonical",
		availability: "AVAILABLE",
		identityScope: "HOST_SCOPED",
		acquiredAt,
		recordCount: 1,
		selectedRecordCount: 1,
		excludedRecordCount: 0,
		loss: false,
		reason: `the effective feature configuration was captured for the ${featureConfigurationRecord.activeProfile} profile`,
		memberPath: DOGFOOD_FEATURE_CONFIGURATION_MEMBER,
		records: [featureConfigurationRecord],
	})

	//
	// The previous incident archive contained ZERO HEP receipts, and
	// nothing in it distinguished a DISABLED HEP from an UNAVAILABLE one
	// or from an UNEXERCISED one. Those are three DIFFERENT facts, and
	// the export now states which one it is.
	//
	// It is HOST_SCOPED: the shadow's availability is a property of the
	// extension process, not of the subject's task.
	const hepAvailabilityRecord = {
		sourceId: HEP_SHADOW_AVAILABILITY_SOURCE_ID,
		availability: hepAvailability.availability,
		armed: hepAvailability.armed,
		installed: hepAvailability.installed,
		receiptCount: hepAvailability.receiptCount,
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the
		// classes are exported INDIVIDUALLY. The aggregate alone cannot
		// distinguish a fully attributed observation from an epoch-
		// unresolved one, nor either from one that belonged to another
		// task, so a reader of the archive could not tell whether the
		// shadow had actually been exercised on THIS subject.
		attributionCounts: hepAvailability.attributionCounts,
		reason: hepAvailability.reason,
	}
	entries.push({
		sourceId: HEP_SHADOW_AVAILABILITY_SOURCE_ID,
		armed: hepAvailability.armed,
		membership: "canonical",
		// The availability vocabulary is the SEALED one, so the
		// classification cannot drift between the sealed snapshot and
		// the live inventory.
		availability:
			hepAvailability.availability === "AVAILABLE"
				? "AVAILABLE"
				: hepAvailability.availability === "ARMED_NO_EVENTS"
					? "ENABLED_NO_EVENTS"
					: hepAvailability.availability === "UNAVAILABLE"
						? "CAPTURE_FAILED"
						: "DISABLED",
		identityScope: "HOST_SCOPED",
		acquiredAt,
		recordCount: 1,
		selectedRecordCount: 1,
		excludedRecordCount: 0,
		loss: false,
		reason: hepAvailability.reason,
		memberPath: HEP_SHADOW_AVAILABILITY_MEMBER,
		records: [hepAvailabilityRecord],
	})

	// Whether the subject's EPOCH is known.
	//
	// An incident whose epoch is UNOBSERVED (the MANUAL operator report
	// has no authoritative execution epoch) can only be scoped by its
	// TASK. Its evidence is then TASK_SCOPED, never EXACT_SUBJECT: the
	// export must not claim an epoch attribution it does not have.
	const epochRequired = typeof subject.epoch === "number"
	const exactScope: EvidenceIdentityScope = epochRequired ? "EXACT_SUBJECT" : "TASK_SCOPED"

	// --- EXACT-SUBJECT, RECORD-BEARING SOURCES ------------------------
	const cifrAll = getCompletionIncidentRecords() as unknown as readonly Record<string, unknown>[]
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W4):
	// the epoch is required ONLY when the subject KNOWS it.
	//
	// A manual report has no authoritative execution epoch. The
	// pre-correction code demanded an epoch match anyway, so the
	// task-scoped CIFR, Host Ownership and PTAD evidence of the
	// subject's OWN task was discarded outright. The evidence is
	// retained under its weaker truthful scope (TASK_SCOPED) instead.
	const cifrSelected = cifrAll
		.filter((r) => matchesSubject(r, subject, epochRequired))
		.map((r) => {
			const envelope = pick(r, CIFR_KEYS)
			// ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01 (IEEF-01):
			// the completion-decision EVIDENCE of a non-shadow record.
			//
			// The recorder stamps the completion predicates (which is where
			// `elmReason` lives), the marker/active identity triples and a
			// bounded detail map on every causal record, but the archive
			// envelope above carried NONE of them. An operator archive with
			// 107 completion records therefore could not answer "why was
			// completion withheld".
			//
			// Each map is projected through a REVIEWED, CLOSED allowlist by
			// NAME — never forwarded wholesale — so the privacy gate is
			// unchanged: an unexpected predicate or detail key is DROPPED, and
			// only bounded scalars and one identity triple can leave the host.
			//
			// A05: a key the recorder actually stamped as `false` / `0` is
			// forwarded with its own value; a key it never stamped stays
			// ABSENT. The three are never collapsed.
			const predicates = pickCifrBoundedScalars(r.predicates, CIFR_PREDICATE_DOMAINS)
			// ACT-CLINEMM-INCIDENT-EVIDENCE-EXPORT-FIDELITY-01-C1 (P0):
			// The runtime's FAILURE branch carries an ARBITRARY ERROR MESSAGE
			// in `reason` (`err instanceof Error ? err.message : String(err)`) —
			// a provider response body, a workspace path or a credential
			// fragment. The PRODUCER CONTRACT, not the value's shape, is what
			// decides: a `hold` / `authorize` reason is a bounded decision code,
			// a `failure` reason is error text. So a failure contributes its
			// bounded `elmClassification` and NEVER its free-form message.
			if (predicates.elmDecision === "failure") {
				delete predicates.elmReason
			}
			if (Object.keys(predicates).length > 0) {
				envelope.predicates = predicates
			}
			const markerIdentity = pickCifrIdentity(r.markerIdentity)
			if (markerIdentity) {
				envelope.markerIdentity = markerIdentity
			}
			const activeIdentity = pickCifrIdentity(r.activeIdentity)
			if (activeIdentity) {
				envelope.activeIdentity = activeIdentity
			}
			const decisionDetail = pickCifrBoundedScalars(r.detail, CIFR_DECISION_DETAIL_DOMAINS)
			if (Object.keys(decisionDetail).length > 0) {
				envelope.detail = decisionDetail
			}
			// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W4): the shadow
			// receipt's correlated fields ride in the SAME member, under
			// their own names.
			//
			// ACT-CLINEMM-HEP-TWL-LIVE-REJECTION-01 (W1): the TWL
			// ALLOCATION shadow's receipt is projected here too. It was
			// published into the SAME consolidated recorder with a RICH
			// detail map, but the projection applied ONLY to
			// `compaction_shadow`, so the TWL receipt was exported as a
			// bare envelope and every policy-specific detail was lost.
			if (typeof r.stage === "string" && CIFR_SHADOW_DETAIL_STAGES.has(r.stage)) {
				const shadow = pickCifrShadowDetail(r.detail)
				Object.assign(envelope, shadow)
			}
			return envelope
		})
	entries.push(
		entry({
			sourceId: "completion_incident_flight_recorder",
			membership: "canonical",
			armed: isCompletionIncidentFlightRecorderEnabled(),
			recordCount: cifrAll.length,
			selected: cifrSelected,
			excludedCount: cifrAll.length - cifrSelected.length,
			identityScope: exactScope,
			acquiredAt,
			memberPath: "evidence-completion-flight-recorder.jsonl",
		}),
	)

	const tswpdAll = getTurnStateWriterProvenanceRecords() as unknown as readonly Record<string, unknown>[]
	const sealedTswpd = sealed?.sources.phaseWriters as unknown as readonly Record<string, unknown>[] | undefined
	// The seal is scoped by TASK, not by epoch: the seal is taken at the
	// capture boundary, when the epoch may not be authoritative yet. The
	// EXACT-subject selection is applied HERE, on the sealed copy, so a
	// record from a DIFFERENT epoch of the same task is excluded from the
	// exact-subject evidence even though it survived the seal.
	const tswpdSelected = (sealedTswpd ?? tswpdAll.filter((r) => matchesSubject(r, subject, epochRequired)))
		.filter((r) => matchesSubject(r, subject, epochRequired))
		.map((r) => projectTswpd(r))
	entries.push(
		entry({
			sourceId: "turn_state_writer_provenance",
			membership: "canonical",
			armed: sealed ? (sealed.sources.phaseWriterStatus.armed ?? true) : isTurnStateWriterProvenanceDiagnosticEnabled(),
			recordCount: sealed ? (sealed.sources.phaseWriterStatus.recordCount ?? tswpdSelected.length) : tswpdAll.length,
			selected: tswpdSelected,
			// The EXCLUDED count is always derived from the SAME
			// selection that produced the included records, so the
			// accounting stays honest for a SEALED incident too: a
			// record that the seal copied but the exact-subject
			// selection rejected is EXCLUDED, not silently dropped.
			excludedCount: Math.max(
				0,
				(sealed ? (sealed.sources.phaseWriterStatus.recordCount ?? tswpdSelected.length) : tswpdAll.length) -
					tswpdSelected.length,
			),
			identityScope: exactScope,
			acquiredAt,
			memberPath: "evidence-turn-state-writers.jsonl",
		}),
	)

	const bcaptAll = getBcbObservationUnavailableCaptureRecords() as unknown as readonly Record<string, unknown>[]
	const sealedContinuation = sealed?.sources.continuationSummary as
		| { bcaptRecords?: readonly Record<string, unknown>[]; ccardRecords?: readonly Record<string, unknown>[] }
		| undefined
	const sealedBcapt = sealedContinuation?.bcaptRecords
	const bcaptSelected = (sealedBcapt ?? bcaptAll.filter((r) => matchesSubject(r, subject, epochRequired)))
		.filter((r) => matchesSubject(r, subject, epochRequired))
		.map((r) => pick(r, BCAPT_KEYS))
	entries.push(
		entry({
			sourceId: "bcb_observation_unavailable_capture",
			membership: "canonical",
			armed: sealed
				? (sealedMemberArmed(sealed, "bcb_observation_unavailable_capture") ?? true)
				: isBcbObservationUnavailableCaptureEnabled(),
			recordCount: sealed
				? (sealedMemberRecordCount(sealed, "bcb_observation_unavailable_capture") ?? bcaptSelected.length)
				: bcaptAll.length,
			selected: bcaptSelected,
			excludedCount: sealed
				? (sealedMemberExcludedCount(sealed, "bcb_observation_unavailable_capture") ?? 0)
				: bcaptAll.length - bcaptSelected.length,
			identityScope: exactScope,
			acquiredAt,
			memberPath: "evidence-bcb-observation-unavailable.jsonl",
		}),
	)

	const hostOwnershipAll = getHostOwnershipDiagnostic() as unknown as readonly Record<string, unknown>[]
	const hostOwnershipSelected = hostOwnershipAll
		.filter((r) => matchesSubject(r, subject, epochRequired))
		.map((r) => projectHostOwnership(r))
	entries.push(
		entry({
			sourceId: "host_ownership_diagnostic",
			membership: "canonical",
			armed: isHostOwnershipDiagnosticEnabled(),
			recordCount: hostOwnershipAll.length,
			selected: hostOwnershipSelected,
			excludedCount: hostOwnershipAll.length - hostOwnershipSelected.length,
			identityScope: exactScope,
			acquiredAt,
			memberPath: "evidence-host-ownership.jsonl",
		}),
	)

	const ptadAll = getPostTerminalAuthorityDiagnosticRecords("extension") as unknown as readonly Record<string, unknown>[]
	const ptadSelected = ptadAll.filter((r) => matchesSubject(r, subject, epochRequired)).map((r) => projectPtad(r))
	entries.push(
		entry({
			sourceId: "post_terminal_authority_diagnostic",
			membership: "canonical",
			armed: isPostTerminalAuthorityDiagnosticEnabled("extension"),
			recordCount: ptadAll.length,
			selected: ptadSelected,
			excludedCount: ptadAll.length - ptadSelected.length,
			identityScope: exactScope,
			acquiredAt,
			memberPath: "evidence-post-terminal-authority.jsonl",
		}),
	)

	// --- TASK-SCOPED, RECORD-BEARING SOURCES --------------------------
	// CCARD carries NO epoch, so a joined record is a TASK-LEVEL
	// observation: it is never reported as incident-exact.
	const ccardAll = getContinuationCardinalityAuthorityCaptureRecords() as unknown as readonly Record<string, unknown>[]
	const sealedCcard = sealedContinuation?.ccardRecords
	const ccardSelected = (sealedCcard ?? ccardAll.filter((r) => matchesSubject(r, subject, false)))
		.filter((r) => matchesSubject(r, subject, false))
		.map((r) => pick(r, CCARD_KEYS))
	entries.push(
		entry({
			sourceId: "continuation_cardinality_authority",
			membership: "canonical",
			armed: sealed
				? (sealedMemberArmed(sealed, "continuation_cardinality_authority") ?? true)
				: isContinuationCardinalityAuthorityCaptureEnabled(),
			recordCount: sealed
				? (sealedMemberRecordCount(sealed, "continuation_cardinality_authority") ?? ccardSelected.length)
				: ccardAll.length,
			selected: ccardSelected,
			excludedCount: sealed
				? (sealedMemberExcludedCount(sealed, "continuation_cardinality_authority") ?? 0)
				: ccardAll.length - ccardSelected.length,
			identityScope: "TASK_SCOPED",
			acquiredAt,
			reason: "CCARD carries no epoch, so its records are task-level observations and are never incident-exact",
			memberPath: "evidence-continuation-cardinality.jsonl",
		}),
	)

	const mbtAll = getModelBehaviorTraceRecords() as unknown as readonly Record<string, unknown>[]
	// ACT-CLINEMM-TEL-04 (W3): the trace is selected by SESSION identity.
	//
	// The producer stamps no task id, so the previous task-id join
	// excluded every production record of every task.
	const mbtSelected = mbtAll
		.filter((r) => matchesSubjectBySession(r, subject))
		// ACT-CLINEMM-MODEL-CONVERGENCE-01A (W1/W3): the whole record is
		// projected through the SHARED projection, so the operational
		// metadata the recorder actually held (sizes, counts, durations,
		// token accounting, the closed classification facts and the opaque
		// correlation identities) AND the producer-stamped RECORD-LEVEL
		// IDENTITY survive the export boundary.
		//
		// The identity (modelRequestId, providerId, modelId, iteration,
		// traceId) is read ONLY from the record's own top-level slots —
		// the ones the recorder stamps from the producer's observation —
		// so a payload can never forge an invocation identity, and an
		// inherited property can never supply one.
		.map((r) => projectMbtRecord(r))
	// MC-01A: the subject carries a session binding when EITHER a
	// captured session or a historical ATTRIBUTION session is present; a
	// subject with neither selects nothing and reports the identity
	// limitation instead of guessing.
	const mbtSubjectSession =
		(typeof subject.sessionId === "string" && subject.sessionId.length > 0) ||
		(typeof subject.historicalAttributionSessionId === "string" && subject.historicalAttributionSessionId.length > 0)
	entries.push(
		entry({
			sourceId: "model_behavior_trace",
			membership: "canonical",
			armed: isModelBehaviorTraceEnabled(),
			recordCount: mbtAll.length,
			selected: mbtSelected,
			excludedCount: mbtAll.length - mbtSelected.length,
			identityScope: "TASK_SCOPED",
			acquiredAt,
			// ACT-CLINEMM-TEL-04 (W3): the reason must explain the
			// SELECTION, not only the scope.
			//
			// The scope sentence is stated only when records were
			// actually selected. When none were, the reason must say
			// WHY - and the two causes are genuinely distinguishable:
			// the subject has no proven session identity (an identity
			// limitation, not an absence of evidence), or the collector
			// holds records that belong to other sessions (no matching
			// records). Leaving `reason` undefined lets `entry()` derive
			// `no_matching_records` / `no_records` truthfully.
			reason:
				mbtSelected.length > 0
					? "the trace carries no epoch, so its records are selected by session identity and are task-level observations, never incident-exact"
					: mbtSubjectSession
						? undefined
						: "no_session_identity",
			memberPath: "evidence-model-behavior-trace.jsonl",
		}),
	)

	const bocorAll = getBackgroundOwnerCorrelationCaptureRecords() as unknown as readonly Record<string, unknown>[]
	const bocorSelected = bocorAll.filter((r) => matchesSubject(r, subject, false)).map((r) => pick(r, BOCOR_KEYS))
	const bocorEvicted = getBackgroundOwnerCorrelationRingEvictedRecordCount()
	entries.push(
		entry({
			sourceId: "background_owner_correlation",
			membership: "canonical",
			armed: isBackgroundOwnerCorrelationCaptureEnabled(),
			recordCount: bocorAll.length,
			selected: bocorSelected,
			excludedCount: bocorAll.length - bocorSelected.length,
			identityScope: "TASK_SCOPED",
			acquiredAt,
			// ACT-CLINEMM-TEL-05 (W4.2): the reason states WHAT THE
			// CAPTURE AUTHORITY KNOWS about the absence of selected
			// evidence, not the identity scope.
			//
			// The scope is already reported by `identityScope`; stating
			// it AS THE REASON is what made the historical report
			// unexplainable ("the reasons describe task-level identity
			// scope and the absence of epoch identity" — which explains
			// nothing about why zero records were selected).
			//
			// `entry()` derives the canonical reason from the counts:
			// `no_matching_records` when the source retained records
			// that belong to other subjects, `no_records` when it
			// retained nothing, and `not_armed` when it was disarmed.
			evictedRecordCount: bocorEvicted,
			memberPath: "evidence-background-owner-correlation.jsonl",
		}),
	)

	const bjlaAll = getBackgroundJobLivenessAuthorityCaptureRecords() as unknown as readonly Record<string, unknown>[]
	// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.1): the
	// selection uses the producer's ACTUAL identity.
	//
	// The pre-correction predicate required a string `taskId` equal to
	// the subject's, but no production producer of this source ever
	// stamps a task id — every `command-job-manager.ts` call site
	// stamps `taskId: null` and the remaining record shapes carry no
	// `taskId` field at all. The predicate therefore excluded EVERY
	// production record of EVERY task.
	const bjlaSelected = bjlaAll.filter((r) => matchesSubjectByOwnerSession(r, subject)).map((r) => pick(r, BJLA_KEYS))
	const bjlaEvicted = getBackgroundJobLivenessAuthorityRingEvictedRecordCount()
	entries.push(
		entry({
			sourceId: "background_job_liveness_authority",
			membership: "canonical",
			armed: isBackgroundJobLivenessAuthorityCaptureEnabled(),
			recordCount: bjlaAll.length,
			selected: bjlaSelected,
			excludedCount: bjlaAll.length - bjlaSelected.length,
			identityScope: "TASK_SCOPED",
			acquiredAt,
			// ACT-CLINEMM-TEL-05 (W4.2): the reason explains WHAT THE
			// CAPTURE AUTHORITY KNOWS about the absence, not the
			// identity scope. The scope is already reported by
			// `identityScope`; repeating it here as the REASON is what
			// made the historical "256 retained, 0 selected" report
			// unexplainable.
			//
			// The reason itself is the canonical vocabulary the seal
			// and the gap report already understand (`entry()`
			// derives it): `no_matching_records` when the source
			// retained records that belong to other subjects, and
			// `no_records` when it retained nothing.
			//
			// Whether EARLIER matching records may have been EVICTED is
			// a SEPARATE dimension, carried by `evictedRecordCount`:
			// the ring knows how many records it dropped, but an
			// evicted record's identity is gone, so it can never
			// attribute an eviction to this subject.
			evictedRecordCount: bjlaEvicted,
			memberPath: "evidence-background-job-liveness.jsonl",
		}),
	)

	// --- IDENTITY-UNBOUND SOURCE -------------------------------------
	// The task-header selector input carries NO task identity at all.
	// Its records therefore CANNOT satisfy exact-subject coverage and
	// they are never attributed to the subject. They are included as
	// contextual presentation evidence with an explicit scope.
	const thsiAll = getTaskHeaderSelectorInputRecords() as unknown as readonly Record<string, unknown>[]
	const thsiSelected = thsiAll.map((r) => pick(r, THSI_KEYS))
	entries.push(
		entry({
			sourceId: "task_header_selector_input",
			membership: "canonical",
			armed: isTaskHeaderSelectorInputCaptureEnabled(),
			recordCount: thsiAll.length,
			selected: thsiSelected,
			excludedCount: 0,
			identityScope: "IDENTITY_UNBOUND",
			acquiredAt,
			reason: "the selector input carries no task identity, so its records are contextual presentation evidence and cannot satisfy exact-subject coverage",
			memberPath: "evidence-task-header-selector-input.jsonl",
		}),
	)

	// --- CONTEXTUAL, COUNTER-ONLY SOURCES -----------------------------
	// These collectors carry counters only. Their own source contract
	// does NOT establish a per-task scope, so they stay CONTEXTUAL and
	// no per-task attribution is manufactured for them.
	const counterSources: Array<{
		readonly sourceId: string
		readonly armed: boolean
		readonly snapshot: unknown
		readonly scope: EvidenceIdentityScope
		readonly reason: string
	}> = [
		{
			sourceId: "completion_authority_elm_counters",
			armed: true,
			snapshot: getElmAuthorityCounters(),
			scope: "SESSION_SCOPED",
			reason: "the Elm counters carry no task identity, so they are session-scoped contextual evidence",
		},
		{
			sourceId: "completion_continuation_delivery_counters",
			armed: true,
			snapshot: getCompletionContinuationDeliveryCounters(),
			scope: "SESSION_SCOPED",
			reason: "the delivery counters carry no task identity, so they are session-scoped contextual evidence",
		},
		{
			sourceId: "completion_continuation_upstream_counters",
			armed: true,
			snapshot: getCompletionContinuationUpstreamCounters(),
			scope: "SESSION_SCOPED",
			reason: "the upstream counters carry no task identity, so they are session-scoped contextual evidence",
		},
		{
			sourceId: "continuation_cardinality_counters",
			armed: isContinuationCardinalityAuthorityCaptureEnabled(),
			snapshot: getContinuationCardinalityAuthorityCounters(),
			scope: "SESSION_SCOPED",
			reason: "the CCARD counters carry no task identity, so they are session-scoped contextual evidence",
		},
		{
			sourceId: "lifecycle_clear_recorder",
			armed: true,
			snapshot: getLifecycleClearSnapshot(),
			scope: "HOST_SCOPED",
			reason: "the lifecycle-clear recorder is host-scoped and carries no task identity",
		},
		{
			sourceId: "cancel_liveness_diagnostic",
			armed: isCancelLivenessDiagnosticEnabled(),
			snapshot: getCancelLivenessDiagnosticSnapshot(),
			scope: "SESSION_SCOPED",
			reason: "the cancel-liveness counters carry no task identity, so they are session-scoped contextual evidence",
		},
		{
			sourceId: "extension_host_hotloop_diagnostic",
			armed: isExtensionHostHotloopDiagnosticEnabled(),
			snapshot: getExtensionHostHotloopDiagnosticSnapshot(),
			scope: "HOST_SCOPED",
			reason: "the hotloop counters are host-scoped and carry no task identity",
		},
		{
			sourceId: "roundc_latency_trace",
			armed: isRoundcLatencyTraceEnabled(),
			snapshot: getRoundcLatencyTraceSnapshot(),
			scope: "SESSION_SCOPED",
			reason: "the RoundC latency trace carries a session id but no task identity",
		},
	]

	for (const source of counterSources) {
		const snapshot = source.snapshot
		const hasSnapshot = snapshot !== undefined && snapshot !== null
		entries.push(
			entry({
				sourceId: source.sourceId,
				membership: "canonical",
				armed: source.armed,
				recordCount: hasSnapshot ? 1 : 0,
				selected: hasSnapshot ? [{ sourceId: source.sourceId, ...numericFacts(snapshot) }] : [],
				excludedCount: 0,
				identityScope: source.scope,
				acquiredAt,
				reason: source.reason,
				memberPath: "evidence-contextual-counters.jsonl",
			}),
		)
	}

	// --- OBSERVATION-CAPACITY DIAGNOSTIC ------------------------------
	// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.1):
	//
	// THE FIRST DIVERGENCE. The canonical incident inventory never
	// acquired this diagnostic AT ALL: the observation-capacity
	// exporter existed only in the completion-incident bundle route
	// (`completion-incident-bundle-runtime.ts`), which is a DIFFERENT
	// collector family and a DIFFERENT export. The canonical route
	// therefore produced an archive with NO capacity member and NO
	// `evidence-index.json` entry for it — the gap the historical
	// incident observed.
	//
	// The acquisition is made HERE, at the collection boundary, from
	// the EXISTING authority (`getLiveObservationCapacityDiagnosticSnapshot`).
	// No snapshot logic is duplicated and no new recorder is introduced.
	//
	// The exported value is the SEALED copy: the manual route seals the
	// inventory at the capture boundary, and the export rebuilds the
	// inventory from that seal, so the archive carries the state that
	// was observed AT THE CAPTURE and never the coordinator's later
	// state.
	//
	// SCOPE (W5.3): the snapshot carries capacity, reservation,
	// representation and recovery COUNTS and revisions. It carries NO
	// task identity and NO command content, so it is HOST-scoped
	// contextual evidence — relevant to a task without being exclusive
	// to it. It is therefore never a subject-scoped omission, and it
	// never changes the capture-gap count.
	// The acquisition is made ONCE, at the capture boundary, and is
	// passed IN. The inventory NEVER queries the live coordinator
	// itself, so an export can never attach a newer coordinator state
	// to an older incident.
	const capacitySnapshot = capacityCapture?.evidence?.snapshot
	if (capacitySnapshot !== undefined) {
		entries.push(
			entry({
				sourceId: OBSERVATION_CAPACITY_SOURCE_ID,
				membership: "canonical",
				armed: true,
				recordCount: 1,
				selected: [capacitySnapshot],
				excludedCount: 0,
				identityScope: "HOST_SCOPED",
				acquiredAt,
				reason: "the observation-capacity diagnostic carries the live observation-capacity coordinator's own capacity, reservation, representation and recovery counts with no task identity, so it is host-scoped contextual evidence and is never subject-attributable",
				memberPath: OBSERVATION_CAPACITY_MEMBER,
			}),
		)
	} else {
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): THE TWO ABSENCES ARE
		// DISTINCT.
		//
		//   - an explicit CAPTURED ABSENCE means the acquisition was
		//     attempted at the capture boundary and it observed no live
		//     coordinator; and
		//   - NO CAPTURE AT ALL means the acquisition never happened for
		//     this incident (a HISTORICAL incident predating the
		//     canonical capacity acquisition).
		//
		// The pre-correction code reported the SECOND class with the
		// FIRST class's reason, which claimed that the coordinator was
		// ABSENT when the historical incident was captured — a claim
		// nothing observed. The two are now stated separately, and
		// neither ever claims the capacity was ZERO.
		//
		// There is NO historical latest-snapshot fallback and NO foreign
		// coordinator substitution: when no live coordinator existed at
		// the capture boundary, the state is EXPLICITLY unavailable,
		// never a stale value.
		entries.push({
			sourceId: OBSERVATION_CAPACITY_SOURCE_ID,
			armed: false,
			membership: "canonical",
			availability: "LIVE_UNOBSERVABLE",
			identityScope: "HOST_SCOPED",
			acquiredAt,
			recordCount: 0,
			selectedRecordCount: 0,
			excludedRecordCount: 0,
			loss: false,
			reason:
				capacityCapture?.absence?.reason ??
				(capacityCapture === undefined
					? OBSERVATION_CAPACITY_NOT_CAPTURED_REASON
					: OBSERVATION_CAPACITY_UNAVAILABLE_REASON),
			memberPath: OBSERVATION_CAPACITY_MEMBER,
		})
	}

	// --- THE CAPTURE-TIME DECISION SNAPSHOT ---------------------------
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
	//
	// It carries the incumbent DEC-01 decision history and accounting as
	// they were AT THE CAPTURE BOUNDARY, so a manual incident taken while
	// the task is still EXECUTING carries the ACTUAL CURRENTLY RETAINED
	// decision evidence — without waiting for a controlled stop and
	// without continuously publishing the whole history.
	//
	// It is acquired ONCE, at the capture boundary, and is passed IN. The
	// inventory NEVER queries the live runtime itself, so an export can
	// never attach a newer runtime state to an older incident.
	//
	// There is NO historical latest-snapshot fallback and NO foreign
	// runtime substitution: when no live runtime existed at the capture
	// boundary, the state is EXPLICITLY unavailable, never a stale value.
	const decisionSnapshot = decisionCapture?.evidence?.snapshot
	if (decisionSnapshot !== undefined) {
		// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03
		// (DEC-01-C3): the record is projected through the INCUMBENT
		// privacy projection, so the snapshot — and the retained decision
		// history inside it — is reduced to closed-vocabulary verdicts,
		// numeric counters, boolean predicates and opaque identities.
		//
		// It can therefore never carry a prompt, a tool payload, a file
		// path, a message body or a credential. The projection is the SAME
		// one the terminal decision evidence already uses, so the two
		// boundaries cannot drift apart.
		const projected = projectStagnationDecisionSnapshot(decisionSnapshot)
		entries.push(
			entry({
				sourceId: EXECUTION_STAGNATION_DECISION_SOURCE_ID,
				membership: "canonical",
				armed: true,
				recordCount: 1,
				selected: projected !== undefined ? [projected] : [],
				excludedCount: 0,
				identityScope: "SESSION_SCOPED",
				acquiredAt,
				reason: "the capture-time decision snapshot carries the live runtime's own execution-stagnation decision history and accounting for the captured session, so it is session-scoped evidence of that session's decision state",
				memberPath: EXECUTION_STAGNATION_DECISION_MEMBER,
			}),
		)
	} else {
		// THE TWO ABSENCES ARE DISTINCT.
		//
		//   - an explicit CAPTURED ABSENCE means the acquisition was
		//     attempted at the capture boundary and it observed no live
		//     runtime; and
		//   - NO CAPTURE AT ALL means the acquisition never happened for
		//     this incident (a HISTORICAL incident predating the
		//     canonical decision acquisition).
		//
		// Neither ever claims the accounting was ZERO, and neither ever
		// substitutes an older snapshot for the current one.
		entries.push({
			sourceId: EXECUTION_STAGNATION_DECISION_SOURCE_ID,
			armed: false,
			membership: "canonical",
			availability: "LIVE_UNOBSERVABLE",
			identityScope: "SESSION_SCOPED",
			acquiredAt,
			recordCount: 0,
			selectedRecordCount: 0,
			excludedRecordCount: 0,
			loss: false,
			reason:
				decisionCapture?.absence?.reason ??
				(decisionCapture === undefined
					? EXECUTION_STAGNATION_DECISION_NOT_CAPTURED_REASON
					: EXECUTION_STAGNATION_DECISION_UNAVAILABLE_REASON),
			memberPath: EXECUTION_STAGNATION_DECISION_MEMBER,
		})
	}

	// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01): the
	// PROVIDER-REQUEST METADATA acquisition.
	//
	// Before PRX-01 this family was a STATIC EXCLUSION: it had no
	// member, so the consolidated ZIP could never carry a provider-request
	// record even when the writer had produced a correct, task-scoped
	// one. The exclusion cited RAW PAYLOADS, which is still true of the
	// RAW record — but it was applied to the whole FAMILY, discarding
	// the metadata a downstream offline evaluator needs.
	//
	// The acquisition now reads the REAL capture root and exports a
	// VALIDATED, ALLOWLISTED METADATA PROJECTION of the subject's
	// records. The raw provider payload is still NEVER copied into the
	// ordinary consolidated ZIP: the projection reads allowlisted fields
	// by NAME and never spreads the source object.
	//
	// The availability is TRUTHFUL: a disabled capture, a missing
	// capture root, an empty subject and a bound-truncated set are four
	// distinguishable states, and none of them is presented as a
	// complete capture.
	const providerRequestAcquisition = acquireProviderRequestCaptureEvidence({
		subject: {
			sessionId: subject.sessionId,
			taskId: subject.taskId,
		},
	})
	entries.push({
		sourceId: PROVIDER_REQUEST_CAPTURE_SOURCE_ID,
		armed: providerRequestAcquisition.armed,
		membership: "canonical",
		availability: providerRequestAcquisition.availability,
		identityScope: providerRequestAcquisition.identityScope,
		acquiredAt,
		recordCount: providerRequestAcquisition.matchedRecordCount,
		selectedRecordCount: providerRequestAcquisition.includedRecordCount,
		excludedRecordCount: providerRequestAcquisition.excludedByScopeCount,
		loss: false,
		// PRX-01-C1: the acquisition's INCOMPLETE OBSERVATION survives
		// into the canonical inventory as a structured fact, not only as
		// prose in the reason. It is present only when the observation
		// was actually partial.
		...(providerRequestAcquisition.unobservedCandidateCount > 0
			? { unobservedCandidateCount: providerRequestAcquisition.unobservedCandidateCount }
			: {}),
		reason: providerRequestAcquisition.reason,
		memberPath: PROVIDER_REQUEST_CAPTURE_MEMBER,
		records: providerRequestAcquisition.records,
	})

	return {
		schemaVersion: EVIDENCE_INVENTORY_SCHEMA_VERSION,
		acquiredAt,
		subject,
		entries,
	}
}
