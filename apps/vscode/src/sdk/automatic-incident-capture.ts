/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01)
 *
 * The automatic, incident-scoped capture manager.
 *
 * THE DESIGN PRINCIPLE
 * ---------------------
 *
 *   "Capture evidence when the authoritative event occurs, not when
 *    the user eventually requests a dump."
 *
 * At ENTRY_HEAD the ONLY incident artifact was the CIFR in-memory
 * recorder plus its single flat checkpoint, and the checkpoint was
 * written ONLY on task switch / extension-host deactivate. This
 * module opens an INCIDENT at the authoritative completion-hold
 * boundary and keeps it - bounded, deduplicated and persistent - until
 * the user asks for it.
 *
 * WHAT THIS MODULE DOES NOT DO
 * -----------------------------
 *
 *   - It does NOT change any production state machine. It observes.
 *   - It does NOT change the C10 predicate, the Elm authority, the
 *     reconciliation retry policy, the containment semantics or the
 *     phase-writer selection.
 *   - It does NOT merge two incidents on `taskId` alone: the causal
 *     identity is `(sessionId, taskId, epoch, barrierId)`.
 *   - It does NOT fabricate a missing identity: an unobserved session
 *     or epoch stays `UNOBSERVED`.
 *
 * DEDUPLICATION
 * -------------
 *
 * A held C10 barrier can be re-evaluated hundreds of times. Repeated
 * reevaluations of unchanged predicates must not produce hundreds of
 * identical persisted snapshots. The dedup key is:
 *
 *   same causal identity + same stage + same evaluated outcome +
 *   same relevant blocking-set identity
 *
 * and the coalesced observation carries an occurrence COUNT plus the
 * FIRST and LAST timestamps.
 *
 * PRIVACY
 * -------
 *
 * The default public capture is MINIMAL: incident type, timestamps,
 * phase, reason codes, numeric counters, diagnostic coverage and
 * loss, and build/runtime identity. Raw commands, model content,
 * stdout/stderr, environment variables and tool payloads are NEVER
 * captured here.
 */

import type { TurnPhase } from "@shared/ExtensionMessage"
import { getEffectiveIncidentBudgetPolicy, type IncidentBudgetPolicy, incidentBudgetProvenance } from "./incident-budget-policy"
import {
	buildIncidentCaptureCoverage,
	buildIncidentGapReport,
	type IncidentGap,
	type IncidentRecordLoss,
} from "./incident-gap-report"
import { buildHistoricalTaskEvidence, type HistoricalTaskEvidence } from "./incident-historical-evidence"
import { captureIncidentTwlAllocation } from "./incident-twl-allocation"
// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2): the
// canonical observation-capacity capture, taken at the capture boundary.
import { captureObservationCapacityDiagnostic } from "./observation-capacity-capture"
// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 — F1: replay the
// retained guarded reconciliation sink into an incident when it opens or
// updates, so a pre-hold lifecycle is not lost.
import {
	getReconciliationDiagnosticRecords,
	type ReconciliationAcquisitionSnapshot,
	snapshotReconciliationAcquisition,
} from "./reconciliation-diagnostic-capture"

/**
 * The schema version of the persisted incident artifact. Bumped when
 * the on-disk SHAPE changes.
 */
export const AUTOMATIC_INCIDENT_SCHEMA_VERSION = 1

/**
 * The bound on retained ANOMALOUS incidents. The ACT's initial
 * proposed limit.
 */
export const MAX_RETAINED_ANOMALOUS_INCIDENTS = 4

/**
 * ACT-CLINEMM-IEBC-01-C4: COMPATIBILITY / LOW-CAP HISTORICAL WITNESS CONSTANT,
 * NOT a default and NOT an active bound.
 *
 * This is the MINIMUM selectable per-incident bound — the explicit
 * `CLINEMM_INCIDENT_MAX_MIB=2` low-budget mode (`INCIDENT_BUDGET_MIN_MIB`).
 * The active per-incident bound is the resolved policy's `perIncidentBytes`,
 * whose DEFAULT is now 8 MiB. NO default guard consumes this constant: every
 * admission / persistence / retention / export decision reads the resolved
 * policy, never this value.
 */
export const MAX_INCIDENT_BYTES = 2 * 1024 * 1024

/**
 * ACT-CLINEMM-IEBC-01-C4: the aggregate retained primary-document FLOOR —
 * the incumbent `INCIDENT_AGGREGATE_BYTES_FLOOR`. NOT a default and NOT the
 * active aggregate bound: the effective aggregate is
 * `max(this floor, 4 * P)` from the resolved policy (32 MiB at the 8 MiB
 * default, 12 MiB at the explicit 2 MiB low-budget mode). NO guard consumes
 * this constant directly.
 */
export const MAX_TOTAL_INCIDENT_BYTES = 12 * 1024 * 1024

/**
 * The bound on reconciliation JOBS recorded per incident.
 */
export const MAX_RECONCILIATION_JOBS_PER_INCIDENT = 128

/**
 * The bound on reconciliation ATTEMPTS recorded per job record.
 *
 * This is INDEPENDENT of TCRR01's own production retry cap: the
 * diagnostic bound never changes how many probes actually run.
 */
export const MAX_RECONCILIATION_ATTEMPTS_PER_JOB_RECORDED = 32

/**
 * The diagnostic capture stages the incident manager can record.
 */
export type AutomaticIncidentStage =
	| "completion_held"
	| "held_phase_published"
	| "stalled_no_progress"
	| "containment_failure_published"
	| "reconciliation_observed"
	| "controller_reconciliation_published"
	| "c10_reevaluated"
	| "completion_committed"
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02): the
	// OPERATOR-INITIATED manual report. It is an observation, NOT a
	// lifecycle verdict: no completion hold was proven and no blocking
	// job identity is asserted.
	| "manual_operator_report"

/**
 * The causal identity of an incident.
 *
 * `barrierId` is the EXISTING diagnostic barrier id (already minted by
 * the CIFR). It is used for lifecycle correlation ONLY and NEVER
 * enters a production state-machine decision.
 *
 * A missing identity stays `UNOBSERVED` - it is never synthesized
 * from the currently active UI.
 */
export interface AutomaticIncidentIdentity {
	readonly sessionId: string | "UNOBSERVED"
	readonly taskId: string | undefined | "UNOBSERVED"
	readonly epoch: number | "UNOBSERVED"
	readonly barrierId: string | "UNOBSERVED"
	/** The diagnostic-only coordinator instance id. */
	readonly coordinatorInstanceId: string | "UNOBSERVED"
	/** The diagnostic-only extension-host instance id. */
	readonly extensionHostInstanceId: string | "UNOBSERVED"
}

/**
 * One coalesced observation within an incident.
 */
export interface AutomaticIncidentObservation {
	readonly schemaVersion: number
	readonly stage: AutomaticIncidentStage
	readonly outcome: string
	readonly timestamp: string
	/** How many times this EXACT observation was seen. */
	readonly observationCount: number
	/** The first time this observation was seen. */
	readonly firstSeenAt: string
	/** The last time this observation was seen. */
	readonly lastSeenAt: string
	/**
	 * The dedup key that was in effect WHEN THIS OBSERVATION WAS
	 * RECORDED. It is stored (not recomputed) so a later change to the
	 * incident's blocking set cannot shift the key of an already
	 * recorded decision.
	 */
	readonly dedupKey: string
	/** The bounded, privacy-safe detail. */
	readonly detail: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>
}

/**
 * The per-incident coverage of the causal chain.
 *
 * Every field is an EXPLICIT observation state. A field is never
 * inferred from silence: an unobserved link is `NOT_OBSERVED`, not
 * "successful".
 */
export type AutomaticIncidentCoverageState = "OBSERVED" | "NOT_OBSERVED" | "EVIDENCE_LOST" | "NOT_APPLICABLE"

/**
 * The coverage of ONE final C10 blocking job.
 */
export interface AutomaticIncidentJobCoverage {
	readonly jobId: string
	readonly originalFailure: AutomaticIncidentCoverageState
	readonly terminalPublication: AutomaticIncidentCoverageState
	readonly reconciliationRegistration: AutomaticIncidentCoverageState
	readonly reconciliationAttempts: AutomaticIncidentCoverageState
	readonly reconciliationTerminalOutcome: AutomaticIncidentCoverageState
	readonly controllerPublication: AutomaticIncidentCoverageState
	readonly c10Reevaluation: AutomaticIncidentCoverageState
}

/**
 * The explicit loss accounting. Each counter names its SOURCE so two
 * counters that may overlap are never summed into a claim of "N
 * unique lost records".
 */
export interface AutomaticIncidentLoss {
	/** CIFR: capsules evicted by the global capsule cap. */
	readonly cifrEvictedCapsules: number
	/** CIFR: records evicted by the global record cap. */
	readonly cifrEvictedRecords: number
	/** CIFR: records dropped inside a capsule by the per-capsule ring. */
	readonly cifrCapsuleDroppedRecords: number
	/** CIFR: capsules dropped by the checkpoint byte bound. */
	readonly cifrCheckpointTruncatedCapsules: number
	/** CIFR: records dropped by the checkpoint byte bound. */
	readonly cifrCheckpointTruncatedRecords: number
	/** BJLA: protected-provenance eviction. */
	readonly bjlaProtectedProvenanceEvictions: number
	/** AICE01: observations dropped by this incident's own byte bound. */
	readonly incidentSnapshotTruncations: number
	/** AICE01: persistence failures observed while writing this incident. */
	readonly persistenceFailures: number
	/** AICE01: evidence omitted by the export serializer. */
	readonly exportOmissions: number
	/** True when ANY source reported a loss. */
	readonly loss: boolean
}

/**
 * The human-readable incident summary.
 *
 * The summary separates OBSERVATIONS from CONCLUSIONS. It never
 * asserts a root cause the evidence does not establish.
 */
/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F2): the membership
 * classification of the blocking set.
 *
 *   KNOWN_COMPLETE  - a positive count AND a complete, cardinality-consistent
 *                     identity set at the same boundary.
 *   PARTIAL         - a positive count AND an incomplete identity set.
 *   UNKNOWN         - a positive (or unobserved) count with NO identity set;
 *                     this is NOT a known-empty membership.
 *   KNOWN_EMPTY     - a positively observed ZERO count with an empty set.
 */
export type AutomaticIncidentBlockingMembership = "KNOWN_COMPLETE" | "PARTIAL" | "UNKNOWN" | "KNOWN_EMPTY"

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A): the SAME-BOUNDARY
 * provenance of the blocking identity set.
 *
 * A count and an identity set are only COMPARABLE when they were produced by
 * the SAME authority evaluation. The summary used to compare the count that
 * the HOLD observation recorded with the identity set that some LATER update
 * replaced: two observations, two boundaries, and an equality of cardinality
 * was asserted between them as if it were a correspondence.
 *
 * This record is written by the capture boundary that actually supplied the
 * identity set, and it carries the count that SAME evaluation supplied (or
 * `UNOBSERVED` when that evaluation supplied none). It is additive diagnostic
 * metadata: no authority decision reads it.
 */
export interface AutomaticIncidentBlockingSetBoundary {
	/** The observation stage that supplied this identity set. */
	readonly stage: AutomaticIncidentStage
	/** The observation outcome that supplied this identity set. */
	readonly outcome: string
	/** When that observation was recorded. */
	readonly observedAt: string
	/**
	 * The blocking count the SAME evaluation supplied, or `UNOBSERVED` when
	 * that evaluation supplied no count.
	 */
	readonly blockingJobCount: number | "UNOBSERVED"
	/** The exact identity set that SAME evaluation supplied. */
	readonly blockingJobIds: readonly string[]
}

/**
 * The blocking count a capture boundary's detail carries, if any.
 *
 * Only the two existing authority count keys are recognised: the deferred-C10
 * hold count and the re-evaluation's remaining count. An absent key is
 * `UNOBSERVED` — never inferred from the identity set's own cardinality.
 */
function blockingCountFromDetail(
	detail: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>> | undefined,
): number | "UNOBSERVED" {
	if (!detail) {
		return "UNOBSERVED"
	}
	const hold = detail.unresolvedContainmentFailureCount
	if (typeof hold === "number") {
		return hold
	}
	const remaining = detail.remainingBlockingJobCount
	if (typeof remaining === "number") {
		return remaining
	}
	return "UNOBSERVED"
}

/**
 * Classify the blocking membership from the count and the identity set
 * observed at the SAME boundary.
 *
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A):
 * `sameEvaluationBoundary` states whether the count and the identity set were
 * produced by ONE authority evaluation. When they were NOT, an equality of
 * cardinality is NOT a correspondence: the classification degrades to
 * `PARTIAL` (identities present) or `UNKNOWN` (no identities), and it never
 * asserts `KNOWN_COMPLETE`.
 */
export function classifyBlockingMembership(
	blockingJobCount: number | "UNOBSERVED",
	blockingJobIdsCount: number,
	sameEvaluationBoundary: boolean = true,
): AutomaticIncidentBlockingMembership {
	if (!sameEvaluationBoundary) {
		// Separate evaluation boundaries: an exact equality on cardinality is
		// NOT a correspondence between the count and the identity set.
		return blockingJobIdsCount > 0 ? "PARTIAL" : "UNKNOWN"
	}
	if (typeof blockingJobCount !== "number") {
		return blockingJobIdsCount > 0 ? "PARTIAL" : "UNKNOWN"
	}
	if (blockingJobCount === 0) {
		return blockingJobIdsCount === 0 ? "KNOWN_EMPTY" : "PARTIAL"
	}
	if (blockingJobIdsCount === 0) {
		return "UNKNOWN"
	}
	return blockingJobIdsCount === blockingJobCount ? "KNOWN_COMPLETE" : "PARTIAL"
}

export interface AutomaticIncidentSummary {
	readonly schemaVersion: number
	readonly incidentId: string
	readonly trigger: AutomaticIncidentStage
	readonly observedPhase: TurnPhase | "UNOBSERVED"
	readonly completionCommitted: "OBSERVED" | "UNOBSERVED"
	readonly hold: {
		readonly reason: string | "UNOBSERVED"
		readonly blockingJobCount: number | "UNOBSERVED"
		readonly unconsumedTerminalCount: number | "UNOBSERVED"
		/**
		 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F2): the
		 * membership classification of the blocking set at the hold
		 * boundary. It is SEPARATE from the count: a positive count with
		 * no captured identity set is UNKNOWN, never a known-empty set.
		 */
		readonly blockingMembership: AutomaticIncidentBlockingMembership
	}
	readonly reconciliation: {
		readonly registered: number
		readonly resolved: number
		readonly exhausted: number
		readonly unknown: number
	}
	readonly evidence: {
		readonly classification: "CAPTURE_SUFFICIENT" | "CAPTURE_INSUFFICIENT"
		readonly loss: boolean
		/**
		 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the ONE capture-coverage
		 * interpretation. Completeness is established ONLY from the
		 * retained canonical inventory.
		 */
		readonly captureCoverage: {
			readonly complete: boolean
			readonly inventoryAvailable: boolean
			readonly omissionCount: number
			readonly recordLoss: IncidentRecordLoss
		}
	}
	/**
	 * ACT-CLINEMM-TEL-04 (W2): the HISTORICAL TASK-SCOPED evidence.
	 *
	 * It is present only when the incident RETAINED a canonical
	 * inventory. Its facts are TASK-LEVEL observations: they are never
	 * the incident's own outcome and they are never promoted to
	 * incident-exact.
	 */
	readonly historicalTaskEvidence?: HistoricalTaskEvidence
	/**
	 * ACT-CLINEMM-TEL-04 (W2): the GAP REPORT.
	 *
	 * It names every canonical source's disposition: whether it was
	 * ARMED, whether it produced a record for the subject, the IDENTITY
	 * SCOPE its records were retained under, the KNOWN reason when it
	 * produced none, and whether ACTUAL RECORD LOSS is established.
	 *
	 * An omission is never reported as a loss.
	 */
	readonly gaps: readonly IncidentGap[]
	/** The OBSERVED facts, stated as observations. */
	readonly observed: readonly string[]
	/** The facts the evidence does NOT establish. */
	readonly notEstablished: readonly string[]
}

/**
 * The in-memory incident record.
 */
export interface AutomaticIncident {
	readonly schemaVersion: number
	/** The diagnostic-only incident id. Minted ONCE per incident. */
	readonly incidentId: string
	readonly identity: AutomaticIncidentIdentity
	readonly openedAt: string
	readonly updatedAt: string
	/** The stage that OPENED the incident. */
	readonly trigger: AutomaticIncidentStage
	/** The monotonic revision. A later write with a lower revision is rejected. */
	readonly revision: number
	readonly observations: readonly AutomaticIncidentObservation[]
	/** The exact final blocking set, positionally stable. */
	readonly blockingJobIds: readonly string[]
	/**
	 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A): the
	 * SAME-BOUNDARY provenance of `blockingJobIds`: the observation that
	 * supplied the set and the count THAT SAME evaluation supplied.
	 *
	 * It is additive diagnostic metadata (no authority decision reads it).
	 * Absent for an incident persisted before this correction; absence is
	 * never read as "same boundary".
	 */
	readonly blockingSetBoundary?: AutomaticIncidentBlockingSetBoundary
	/** The per-blocking-job coverage. */
	readonly coverage: readonly AutomaticIncidentJobCoverage[]
	/**
	 * ACT-CLINEMM-IEBC-01-C3 (W2.1): the SAFE, NARROW provenance of the budget
	 * that ADMITTED this capture (P/A/E, retained count, unit and how the value
	 * was decided). It never carries the raw operator environment value and it
	 * never grants capacity: the effective policy is resolved from the
	 * environment only. A document persisted before this field existed carries
	 * NO provenance, and absence is reported as UNKNOWN — there is no
	 * historical retrofit.
	 */
	readonly budgetProvenance?: import("./incident-budget-policy").IncidentBudgetProvenance
	readonly loss: AutomaticIncidentLoss
	/** The observed phase, when a phase was published. */
	readonly observedPhase: TurnPhase | "UNOBSERVED"
	/** True once the completion committed. */
	readonly completionCommitted: boolean
	/** The retained reconciliation timeline (bounded). */
	readonly reconciliationTimeline: readonly unknown[]
	/**
	 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the
	 * reconciliation sink's ACQUISITION availability taken at THIS capture
	 * boundary (armed, generation, retained/matching/evicted counts and the
	 * classified state). It is additive diagnostic metadata.
	 */
	readonly reconciliationAcquisition?: ReconciliationAcquisitionSnapshot
	/**
	 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02): the SEALED
	 * evidence copy taken at the capture boundary.
	 *
	 * When present, it is a COPY of the applicable observations: a
	 * later mutation or eviction of a live recorder cannot change the
	 * retained incident. It is absent for the legacy automatic
	 * incidents, which joined their sources at EXPORT time.
	 */
	readonly sealedEvidence?: import("./incident-sealed-evidence").AutomaticIncidentSealedEvidence
	/**
	 * ACT-CLINEMM-TEL-03 — the TWL allocation telemetry captured for this
	 * incident, AT THE CAPTURE BOUNDARY.
	 *
	 * It is a COPY taken when the incident was captured, so a later export
	 * carries the evidence that was CAPTURED and never the ledger's state
	 * at export time. It is part of the durable incident, so it survives an
	 * extension-host restart.
	 */
	readonly twlAllocation?: import("./task-work-ledger/allocation-evidence").TwlAllocationEvidence
	/**
	 * ACT-CLINEMM-TEL-03 (F1) — WHY no allocation telemetry was captured.
	 *
	 * It is present when NO ledger was observed at the capture boundary, and
	 * it states the classified absence. The absence is what keeps an
	 * unobserved ledger from being reported as a DISABLED one.
	 */
	readonly twlAllocationAbsence?: import("./task-work-ledger/allocation-evidence").TwlAllocationAbsence
	/**
	 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2) — the
	 * observation-capacity diagnostic captured for this incident, AT THE
	 * CAPTURE BOUNDARY.
	 *
	 * It is a COPY taken when the incident was captured, so a later
	 * export carries the state that was CAPTURED and never the
	 * coordinator's state at export time.
	 *
	 * It is carried WITH the incident so the automatic route and the
	 * manual route share ONE diagnostic inventory: the manual route
	 * carries it inside its SEAL, and the automatic route carries it
	 * here (the automatic incident is deliberately not sealed).
	 */
	readonly observationCapacity?: import("./observation-capacity-capture").ObservationCapacityEvidence
	/**
	 * ACT-CLINEMM-TEL-05 (W5.2) — WHY no observation-capacity
	 * diagnostic was captured.
	 *
	 * It is present when NO live coordinator existed at the capture
	 * boundary, and it states the classified absence. The absence is
	 * what keeps an unobserved capacity from being reported as a
	 * ZERO capacity or as a disabled recorder.
	 */
	readonly observationCapacityAbsence?: import("./observation-capacity-capture").ObservationCapacityAbsence
	/**
	 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): the OWNED execution-identity
	 * resolution of the captured subject.
	 *
	 * It is carried WITH the incident — not only on the in-memory capture
	 * result — so its explicitly WEAKER scope (`HISTORICAL_EXECUTION`,
	 * `TASK_SCOPED`, `UNBOUND`) survives persistence, reopen and export.
	 * It is additive: an incident persisted before this correction simply
	 * has no resolution, and absence is never read as "current".
	 */
	readonly identityResolution?: AutomaticIncidentIdentityResolution
}

/**
 * ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): the durable, structurally
 * typed identity resolution.
 *
 * It mirrors `ManualIncidentIdentityResolution` structurally so this
 * module does not depend on the manual capture, and so an older reader
 * that does not know the field keeps working.
 */
export interface AutomaticIncidentIdentityResolution {
	readonly kind: string
	readonly scope: string
	readonly taskId: string | undefined
	readonly sessionId: string | undefined
	readonly epoch: number | undefined
	readonly coordinatorInstanceId: string | undefined
	readonly barrierId: string | undefined
	readonly extensionHostInstanceId: string | undefined
	readonly reason: string
	readonly contradictions: readonly string[]
	readonly candidateEpochs: readonly number[]
}

/**
 * The number of UTF-8 bytes a string occupies. The ACT requires the
 * bounds to be enforced on ACTUAL BYTES, not JavaScript string
 * lengths (which count UTF-16 code units).
 */
export function utf8ByteLength(value: string): number {
	return Buffer.byteLength(value, "utf8")
}

/**
 * The diagnostic-only extension-host instance id. A fresh extension
 * host mints a fresh id; continuity between two hosts is NEVER
 * fabricated.
 */
let extensionHostInstanceId = "extension-host-unknown"

/**
 * Mint the extension-host instance id. Called once at activation.
 */
export function setAutomaticIncidentExtensionHostInstanceId(id: string): void {
	extensionHostInstanceId = id
}

/**
 * The current extension-host instance id.
 */
export function getAutomaticIncidentExtensionHostInstanceId(): string {
	return extensionHostInstanceId
}

/**
 * The diagnostic-only incident id counter.
 */
let incidentSeq = 0

/**
 * Mint a diagnostic-only incident id.
 *
 * The id is internally generated and SAFE: it never embeds raw
 * user-supplied text, so it can be used directly as a directory name.
 */
export function mintAutomaticIncidentId(): string {
	incidentSeq += 1
	return `incident-${Date.now().toString(36)}-${incidentSeq.toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * The causal identity key. Two observations with the same key belong
 * to the SAME incident.
 *
 * `taskId` alone is NEVER sufficient - the session, the epoch and the
 * barrier id are all part of the key.
 */
export function automaticIncidentIdentityKey(identity: AutomaticIncidentIdentity): string {
	return [
		identity.sessionId,
		identity.taskId === undefined ? "(undefined)" : identity.taskId,
		identity.epoch,
		identity.barrierId,
	].join("|")
}

/**
 * The dedup key for an observation.
 *
 * The same causal identity + the same stage + the same evaluated
 * outcome + the same relevant blocking-set identity.
 */
function observationDedupKey(
	identityKey: string,
	stage: AutomaticIncidentStage,
	outcome: string,
	detail: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>,
	blockingJobIds: readonly string[],
): string {
	// The relevant blocking-set identity comes from BOTH the detail
	// map and the authoritative `blockingJobIds` field. The boundary
	// may supply the set in either place; the dedup key must reflect
	// the SET, not the field it happened to arrive in.
	const fromDetail = Array.isArray(detail.blockingJobIds) ? [...(detail.blockingJobIds as string[])].sort().join(",") : ""
	const fromField = [...blockingJobIds].sort().join(",")
	const blocking = fromDetail || fromField
	const owner = typeof detail.ownerSessionId === "string" ? detail.ownerSessionId : ""
	const unconsumed = typeof detail.unconsumedTerminalCount === "number" ? String(detail.unconsumedTerminalCount) : ""
	return `${identityKey}|${stage}|${outcome}|${blocking}|${owner}|${unconsumed}`
}

/**
 * The live incidents, keyed by their causal identity.
 */
const incidentsByIdentity = new Map<string, AutomaticIncident>()

/**
 * The incident id -> causal identity index.
 */
const incidentIdToIdentity = new Map<string, string>()

/**
 * The retained incident ids, oldest first.
 */
const incidentOrder: string[] = []

/**
 * The capture DEPTH.
 *
 * `minimal`  — the PUBLIC default. An incident is ALWAYS opened and
 *              durably persisted, but only the minimal, privacy-safe
 *              summary fields are retained: the causal identity, the
 *              stage/outcome verdicts, the blocking-set identity and
 *              the counters. This satisfies the ACT's requirement that
 *              the public build "automatically preserve a minimal local
 *              incident summary".
 *
 * `detailed` — the DEVELOPER depth, armed by the central dogfood
 *              profile or by the user's explicit opt-in to detailed
 *              local diagnostics. It additionally retains the per-key
 *              detail map and the reconciliation timeline.
 */
export type AutomaticIncidentCaptureMode = "minimal" | "detailed"

/**
 * Whether the capture is armed. When disarmed, every entry point is a
 * complete no-op and NO allocation happens.
 *
 * The capture is armed in EVERY build: the ACT requires the public
 * build to automatically preserve a minimal local incident summary.
 * The DEPTH, not the arming, is what the dogfood profile changes.
 */
let captureEnabled = false

/**
 * The current capture depth. The public default is `minimal`.
 */
let captureMode: AutomaticIncidentCaptureMode = "minimal"

/**
 * Whether the capture is armed.
 */
export function isAutomaticIncidentCaptureEnabled(): boolean {
	return captureEnabled
}

/**
 * The current capture depth.
 */
export function getAutomaticIncidentCaptureMode(): AutomaticIncidentCaptureMode {
	return captureMode
}

/**
 * Arm or disarm the capture.
 *
 * Disarming is a DIAGNOSTIC ABLATION seam only: the ACT requires the
 * capture to be armed in every build. The ablation suites use it to
 * prove the capture has ZERO state-semantic delta when disarmed.
 */
export function setAutomaticIncidentCaptureEnabled(enabled: boolean): void {
	captureEnabled = enabled
}

/**
 * Set the capture DEPTH.
 *
 * `minimal` is the public default; `detailed` is the developer depth.
 */
export function setAutomaticIncidentCaptureMode(mode: AutomaticIncidentCaptureMode): void {
	captureMode = mode
}

/**
 * Clear every retained incident (tests only). The export path NEVER
 * calls this - dump != clear.
 */
export function clearAutomaticIncidents(): void {
	incidentsByIdentity.clear()
	incidentIdToIdentity.clear()
	incidentOrder.length = 0
	incidentSeq = 0
}

/**
 * The input for one capture call.
 */
export interface AutomaticIncidentCaptureInput {
	readonly identity: AutomaticIncidentIdentity
	readonly stage: AutomaticIncidentStage
	readonly outcome: string
	/** The bounded, privacy-safe detail. */
	readonly detail?: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>
	/** The phase, when a phase was published. */
	readonly phase?: TurnPhase
	/** The exact blocking set, when the boundary computed one. */
	readonly blockingJobIds?: readonly string[]
	/** The reconciliation timeline record to append, when the boundary produced one. */
	readonly reconciliation?: unknown
}

/**
 * Open a NEW incident, or update the existing one for this causal
 * identity.
 *
 * The function returns the affected incident, or `undefined` when the
 * capture is disarmed.
 */
export function captureAutomaticIncident(input: AutomaticIncidentCaptureInput): AutomaticIncident | undefined {
	if (!captureEnabled) {
		return undefined
	}
	try {
		const identityKey = automaticIncidentIdentityKey(input.identity)
		const existing = incidentsByIdentity.get(identityKey)
		const incident = existing ? applyObservation(existing, input) : openIncident(identityKey, input)
		// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F1): REPLAY the
		// retained guarded reconciliation sink into the incident at the
		// boundary where the incident now carries a blocking set. The
		// reconciliation lifecycle is emitted at classification time (~47 s
		// before the hold in the live incident), so joining only at record
		// time loses every pre-hold record. The replay is the SAME
		// identity-checked join (`jobId` ∈ blocking set AND owner session
		// match) — no foreign record can attach.
		try {
			const retained = getReconciliationDiagnosticRecords()
			if (retained.length > 0) {
				joinReconciliationRecordsToIncidents(retained)
			}
		} catch {
			// A diagnostic replay failure MUST NOT interrupt execution.
		}
		return incidentsByIdentity.get(identityKey) ?? incident
	} catch {
		// A diagnostic capture failure MUST NOT interrupt task
		// execution.
		return undefined
	}
}

/**
 * Open a new incident for the given causal identity.
 */
function openIncident(identityKey: string, input: AutomaticIncidentCaptureInput): AutomaticIncident {
	const incidentId = mintAutomaticIncidentId()
	const now = new Date().toISOString()
	const blocking = input.blockingJobIds ? [...input.blockingJobIds] : []
	// ACT-CLINEMM-TEL-03: the TWL allocation telemetry is captured HERE, at
	// the incident's capture boundary.
	//
	// It is a COPY of the ledger's committed state, so the export carries
	// the evidence that was CAPTURED and never the ledger's state at export
	// time. It is stored on the incident, so it is part of the DURABLE
	// incident and survives an extension-host restart.
	const twlCapture = captureIncidentTwlAllocation({
		taskId: input.identity.taskId === "UNOBSERVED" ? undefined : input.identity.taskId,
		sessionId: input.identity.sessionId === "UNOBSERVED" ? undefined : input.identity.sessionId,
		capturedAt: now,
	})
	const twlAllocation = twlCapture.evidence
	const twlAllocationAbsence = twlCapture.absence
	// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2):
	// the observation-capacity diagnostic is captured HERE, at the
	// automatic capture boundary.
	//
	// The AUTOMATIC incident is deliberately not SEALED (its causal
	// continuation evidence is captured after the incident opens), so
	// the captured capacity travels WITH the incident instead — the
	// same way the TWL allocation telemetry does. The export therefore
	// serializes the state that was CAPTURED and never the
	// coordinator's state at export time.
	const capacityCapture = captureObservationCapacityDiagnostic()
	const observationCapacity = capacityCapture.evidence
	const observationCapacityAbsence = capacityCapture.absence
	const incident: AutomaticIncident = {
		schemaVersion: AUTOMATIC_INCIDENT_SCHEMA_VERSION,
		incidentId,
		identity: input.identity,
		openedAt: now,
		updatedAt: now,
		trigger: input.stage,
		revision: 1,
		observations: [],
		blockingJobIds: blocking,
		coverage: blocking.map((jobId) => emptyJobCoverage(jobId)),
		// ACT-CLINEMM-IEBC-01-C3 (W2.1): the budget that ADMITS this capture is
		// recorded as SAFE, NARROW provenance at the capture boundary. It is
		// inside the document BEFORE admission, so the measured document
		// accounts for it. The effective policy is the process-start one, so
		// this is the same immutable authority the bound uses.
		budgetProvenance: incidentBudgetProvenance(getEffectiveIncidentBudgetPolicy()),
		loss: emptyLoss(),
		observedPhase: input.phase ?? "UNOBSERVED",
		completionCommitted: input.stage === "completion_committed",
		reconciliationTimeline: [],
		...(twlAllocation ? { twlAllocation } : {}),
		...(twlAllocationAbsence ? { twlAllocationAbsence } : {}),
		...(observationCapacity ? { observationCapacity } : {}),
		...(observationCapacityAbsence ? { observationCapacityAbsence } : {}),
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W2.2,
		// W3.5): the OPERATOR (manual) incident is SEALED at its
		// capture boundary, and its export reads that seal.
		//
		// The AUTOMATIC incident is deliberately NOT sealed here. Its
		// causal continuation evidence is captured AFTER the incident
		// opens (the completion/hold happens later), and the AICE01
		// contract requires that a REAL owner-matched record reaches the
		// export path. Sealing the automatic incident at its open would
		// discard exactly the continuation evidence that repair was
		// built to capture, so the automatic path keeps its LIVE join
		// and its established semantics.
	}
	incidentsByIdentity.set(identityKey, incident)
	incidentIdToIdentity.set(incidentId, identityKey)
	incidentOrder.push(incidentId)
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// the capture sequence records the ACTUAL capture order, so the
	// oldest-first eviction is deterministic even when two captures
	// land in the same millisecond.
	recordRetentionSequence(incidentId, nextRetentionSequence())
	enforceRetentionBounds()
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// the ONE COMBINED retention contract (the manual and the automatic
	// incidents together), oldest first.
	enforceCombinedRetentionBounds()
	// The opening observation itself is recorded through the SAME
	// dedup path as every later observation.
	return applyObservation(incident, input)
}

/**
 * The MINIMAL detail allowlist — the PUBLIC capture depth.
 *
 * These are the counters and reason codes that make a minimal local
 * incident summary actionable, and NOTHING that could carry user
 * content. Every other key is DROPPED in the public build.
 */
const MINIMAL_DETAIL_KEYS = new Set([
	"holdReason",
	"unresolvedContainmentFailureCount",
	"unconsumedTerminalCount",
	"ownerStillRunning",
	"heldObligation",
	"remainingBlockingJobCount",
])

/**
 * Restrict an observation's detail to the CURRENT capture depth.
 *
 * In `detailed` mode the full (already privacy-safe) detail map is
 * retained. In `minimal` mode only the MINIMAL allowlist survives —
 * every other key is DROPPED, not redacted.
 */
function restrictDetailToCaptureMode(
	detail: AutomaticIncidentCaptureInput["detail"],
): Readonly<Record<string, string | number | boolean | readonly string[] | undefined>> {
	if (!detail) {
		return {}
	}
	if (captureMode === "detailed") {
		return detail
	}
	const out: Record<string, string | number | boolean | readonly string[] | undefined> = {}
	for (const [key, value] of Object.entries(detail)) {
		if (MINIMAL_DETAIL_KEYS.has(key)) {
			out[key] = value
		}
	}
	return out
}

/**
 * Apply one observation to an incident, coalescing an unchanged
 * decision into an occurrence count.
 */
function applyObservation(incident: AutomaticIncident, input: AutomaticIncidentCaptureInput): AutomaticIncident {
	const now = new Date().toISOString()
	const detail = restrictDetailToCaptureMode(input.detail)
	const identityKey = automaticIncidentIdentityKey(incident.identity)
	const blockingJobIds = input.blockingJobIds ? [...input.blockingJobIds] : incident.blockingJobIds
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A): when THIS
	// authority evaluation supplied an identity set, record the SAME-BOUNDARY
	// provenance: the set and the count that THIS evaluation supplied.
	//
	// An evaluation that supplies no identity set (a reconciliation join, a
	// controller publication, a phase publication) does NOT rewrite the
	// provenance: it did not evaluate the blocking membership.
	const blockingSetBoundary: AutomaticIncidentBlockingSetBoundary | undefined =
		input.blockingJobIds !== undefined
			? {
					stage: input.stage,
					outcome: input.outcome,
					observedAt: now,
					blockingJobCount: blockingCountFromDetail(input.detail),
					blockingJobIds: [...blockingJobIds],
				}
			: incident.blockingSetBoundary
	const dedupKey = observationDedupKey(identityKey, input.stage, input.outcome, detail, blockingJobIds)

	// The stored observation carries the dedup key that was in effect
	// WHEN IT WAS RECORDED. Recomputing it later from the incident's
	// CURRENT blocking set would shift the key whenever the set
	// changes, which would break the coalescing of the unchanged
	// decision that preceded the change.
	const existingIndex = incident.observations.findIndex((o) => o.dedupKey === dedupKey)

	const observations = [...incident.observations]
	if (existingIndex >= 0) {
		const previous = observations[existingIndex]
		observations[existingIndex] = {
			...previous,
			observationCount: previous.observationCount + 1,
			lastSeenAt: now,
		}
	} else {
		observations.push({
			schemaVersion: AUTOMATIC_INCIDENT_SCHEMA_VERSION,
			stage: input.stage,
			outcome: input.outcome,
			timestamp: now,
			observationCount: 1,
			firstSeenAt: now,
			lastSeenAt: now,
			dedupKey,
			detail,
		})
	}

	// The blocking set is REPLACED when the boundary supplies one -
	// the latest computed set is the authoritative one.
	const merged = mergeCoverage(incident.coverage, blockingJobIds)
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
	// advance the per-job coverage from the OBSERVED boundary. A
	// coverage field is never inferred from silence: an unobserved
	// link stays `NOT_OBSERVED`.
	//
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P0-2 — EVIDENCE SEMANTICS): the coverage is advanced from the
	// ORIGINAL boundary detail, NOT from the depth-restricted copy.
	//
	// The detail restriction is a PRIVACY control: it limits what is
	// RETAINED in the exported observation. The coverage verdict is a
	// load-bearing PUBLIC field — the per-job coverage is retained in
	// BOTH the minimal and the detailed depth — so the semantic flags
	// that decide it must be readable at every depth. Restricting them
	// would make the coverage depend on the capture depth, which is
	// exactly the kind of depth-dependent evidence drift the
	// correction forbids.
	const coverage = advanceCoverage(merged, input.stage, input.detail ?? {})
	// The reconciliation timeline is DETAILED forensic evidence: it is
	// retained only in the `detailed` capture depth. The PUBLIC
	// (`minimal`) depth keeps the per-job coverage verdicts, which
	// carry the same reconciliation outcome without the per-attempt
	// forensic detail.
	const reconciliationTimeline =
		input.reconciliation === undefined || captureMode !== "detailed"
			? incident.reconciliationTimeline
			: [...incident.reconciliationTimeline, input.reconciliation]

	const updated: AutomaticIncident = {
		...incident,
		updatedAt: now,
		revision: incident.revision + 1,
		observations,
		blockingJobIds,
		...(blockingSetBoundary !== undefined ? { blockingSetBoundary } : {}),
		// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the
		// reconciliation acquisition availability at THIS capture boundary.
		reconciliationAcquisition: snapshotReconciliationAcquisition({
			selectionBoundary: "jobId in incident.blockingJobIds && ownerSessionId === incident.identity.sessionId",
			match: (record) => {
				if (!record.jobId || !blockingJobIds.includes(record.jobId)) {
					return false
				}
				if (
					typeof record.ownerSessionId === "string" &&
					typeof incident.identity.sessionId === "string" &&
					record.ownerSessionId !== incident.identity.sessionId
				) {
					return false
				}
				return true
			},
		}),
		coverage,
		observedPhase: input.phase ?? incident.observedPhase,
		completionCommitted: incident.completionCommitted || input.stage === "completion_committed",
		reconciliationTimeline,
	}
	incidentsByIdentity.set(automaticIncidentIdentityKey(incident.identity), updated)
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P0-4 — DURABILITY): the updated incident is made DURABLE at the
	// same boundary that observed it, so the persisted artifact can
	// never lag behind the in-memory snapshot.
	notifyDurability(updated)
	return updated
}

/**
 * An empty coverage entry for a blocking job.
 */
function emptyJobCoverage(jobId: string): AutomaticIncidentJobCoverage {
	return {
		jobId,
		originalFailure: "NOT_OBSERVED",
		terminalPublication: "NOT_OBSERVED",
		reconciliationRegistration: "NOT_OBSERVED",
		reconciliationAttempts: "NOT_OBSERVED",
		reconciliationTerminalOutcome: "NOT_OBSERVED",
		controllerPublication: "NOT_OBSERVED",
		c10Reevaluation: "NOT_OBSERVED",
	}
}

/**
 * An empty loss accounting.
 */
export function emptyLoss(): AutomaticIncidentLoss {
	return {
		cifrEvictedCapsules: 0,
		cifrEvictedRecords: 0,
		cifrCapsuleDroppedRecords: 0,
		cifrCheckpointTruncatedCapsules: 0,
		cifrCheckpointTruncatedRecords: 0,
		bjlaProtectedProvenanceEvictions: 0,
		incidentSnapshotTruncations: 0,
		persistenceFailures: 0,
		exportOmissions: 0,
		loss: false,
	}
}

/**
 * The COVERAGE FIELD each observation stage advances.
 *
 * A coverage field is an EXPLICIT observation state. It is advanced
 * ONLY when the corresponding authoritative boundary was actually
 * observed — never inferred from silence. An unobserved link stays
 * `NOT_OBSERVED`, which is exactly the honest answer.
 *
 * The job id is taken from the observation's `detail.jobId` when the
 * boundary reported one; otherwise the stage advances the coverage of
 * EVERY job in the current blocking set, because the stage is a
 * whole-incident boundary (the C10 hold, the C10 re-evaluation, the
 * completion commit).
 *
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
 * (P0-2 — EVIDENCE SEMANTICS): `reconciliation_observed` is DELIBERATELY
 * ABSENT from this map. The pre-correction map routed it to
 * `reconciliationRegistration`, which advanced the registration field
 * for EVERY reconciliation observation — including a bare probe
 * attempt, which proves the reconciliation was already registered by
 * someone else, not that THIS boundary observed a registration. The
 * reconciliation stages now advance their fields explicitly, from the
 * observed `stage`.
 */
const STAGE_COVERAGE_FIELD: Readonly<Partial<Record<AutomaticIncidentStage, keyof AutomaticIncidentJobCoverage>>> = {
	containment_failure_published: "originalFailure",
	controller_reconciliation_published: "controllerPublication",
	c10_reevaluated: "c10Reevaluation",
}

/**
 * The stages that advance the TERMINAL PUBLICATION coverage.
 *
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
 * (P0-2 — EVIDENCE SEMANTICS):
 *
 * The terminal publication is the JOB's own terminal state being
 * published. It is observed at exactly ONE stage: the production
 * boundary that publishes the job's terminal state.
 *
 * The PRE-CORRECTION set advanced `terminalPublication` to `OBSERVED`
 * on `completion_held`, `held_phase_published`, `stalled_no_progress`
 * and `completion_committed`. NONE of those observe the job's own
 * terminal-state publication: they are whole-incident / phase /
 * completion boundaries. Advancing the field on them was a
 * SYNTHETIC-TO-PROVEN promotion — the report could assert that a
 * blocking job's terminal state was published when the publication
 * was never observed.
 *
 * The ONLY stage that observes the job's terminal publication is
 * `containment_failure_published`.
 */
const TERMINAL_PUBLICATION_COVERAGE_STAGES: ReadonlySet<AutomaticIncidentStage> = new Set<AutomaticIncidentStage>([
	"containment_failure_published",
])

/**
 * Advance the coverage for ONE observation.
 *
 * The coverage is a MONOTONIC record of what was OBSERVED. A field
 * that was already `OBSERVED` stays `OBSERVED`; a field that was
 * `EVIDENCE_LOST` is not resurrected by a later observation, because
 * the loss is itself a permanent fact about the evidence.
 */
function advanceCoverage(
	coverage: readonly AutomaticIncidentJobCoverage[],
	stage: AutomaticIncidentStage,
	detail: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>,
): AutomaticIncidentJobCoverage[] {
	const field = STAGE_COVERAGE_FIELD[stage]
	const scopedJobId = typeof detail.jobId === "string" ? detail.jobId : undefined
	// The RECONCILIATION ATTEMPTS and the RECONCILIATION TERMINAL
	// OUTCOME are advanced by the reconciliation observation's own
	// outcome, which the boundary records in `detail`.
	//
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P0-2 — EVIDENCE SEMANTICS): the terminal outcome advances ONLY
	// when the boundary explicitly marked the observation as a
	// TERMINAL reconciliation stage. The PRE-CORRECTION code accepted
	// ANY non-empty `reconciliationTerminalOutcome` string — and the
	// join's fallback supplied the literal `"OBSERVED"` for every
	// record, including a registration or an ordinary probe attempt.
	// That turned "a reconciliation was registered" into "the
	// reconciliation reached a terminal outcome", which is exactly the
	// synthetic-to-proven promotion the evidence rules prohibit.
	const reconciliationTerminalObserved = detail.reconciliationTerminalObserved === true

	return coverage.map((entry) => {
		const inScope = scopedJobId === undefined ? true : entry.jobId === scopedJobId
		if (!inScope) {
			return entry
		}
		const next = { ...entry }
		const set = (key: keyof AutomaticIncidentJobCoverage, value: AutomaticIncidentCoverageState) => {
			if (next[key] === "EVIDENCE_LOST") {
				// A loss is permanent evidence.
				return
			}
			if (next[key] !== "OBSERVED") {
				next[key] = value
			}
		}
		if (field) {
			// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
			// (P0-1 — PUBLICATION ORDERING): the controller publication
			// field advances ONLY when the publication SUCCEEDED. A
			// recorded publication FAILURE is an observation of a
			// failure, not an observation of a publication, so the
			// field stays `NOT_OBSERVED`.
			if (field !== "controllerPublication" || detail.publicationOutcome === "controller_reconciliation_published") {
				set(field, "OBSERVED")
			}
		}
		if (TERMINAL_PUBLICATION_COVERAGE_STAGES.has(stage)) {
			set("terminalPublication", "OBSERVED")
		}
		if (stage === "reconciliation_observed") {
			// The attempts are observed only when the reconciliation
			// diagnostic actually reported an ATTEMPT. A registration
			// or a skip is NOT an attempt.
			if (detail.reconciliationAttemptObserved === true) {
				set("reconciliationAttempts", "OBSERVED")
			}
			// The terminal outcome is observed only when the
			// reconciliation actually reached a TERMINAL stage. A
			// registration or an ordinary probe attempt is NOT a
			// terminal outcome.
			if (reconciliationTerminalObserved) {
				set("reconciliationTerminalOutcome", "OBSERVED")
			}
			if (detail.reconciliationRegistrationObserved === true) {
				set("reconciliationRegistration", "OBSERVED")
			}
		}
		return next
	})
}

/**
 * Merge the coverage entries for the current blocking set.
 *
 * A job that is NO LONGER in the blocking set keeps its prior coverage
 * (it is still evidence), but the returned list is ordered by the
 * CURRENT blocking set so the exported coverage reads in the same
 * order as the blocking set.
 */
function mergeCoverage(
	prior: readonly AutomaticIncidentJobCoverage[],
	blockingJobIds: readonly string[],
): AutomaticIncidentJobCoverage[] {
	const byJob = new Map(prior.map((c) => [c.jobId, c]))
	const merged: AutomaticIncidentJobCoverage[] = []
	for (const jobId of blockingJobIds) {
		merged.push(byJob.get(jobId) ?? emptyJobCoverage(jobId))
	}
	// Retain the prior entries for jobs that left the blocking set.
	for (const entry of prior) {
		if (!blockingJobIds.includes(entry.jobId)) {
			merged.push(entry)
		}
	}
	return merged
}

/**
 * Enforce the retention bounds: at most
 * `MAX_RETAINED_ANOMALOUS_INCIDENTS` incidents are retained, and the
 * OLDEST incident is evicted first.
 */
function enforceRetentionBounds(): void {
	while (incidentOrder.length > MAX_RETAINED_ANOMALOUS_INCIDENTS) {
		const oldest = incidentOrder.shift()
		if (!oldest) break
		const identityKey = incidentIdToIdentity.get(oldest)
		if (identityKey !== undefined) {
			incidentsByIdentity.delete(identityKey)
			incidentIdToIdentity.delete(oldest)
		}
	}
}

// ===========================================================================
// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1)
// The COMBINED manual/automatic retention contract
// ===========================================================================

/**
 * A PEER retention store.
 *
 * The manual store is a peer of the automatic store. It registers
 * itself here so the ONE combined retention contract can be enforced
 * over BOTH stores without either module importing the other.
 */
export interface RetentionPeerStore {
	/** The peer's retained incidents, oldest first. */
	readonly incidents: () => readonly AutomaticIncident[]
	/** Release ONE incident from the peer store. */
	readonly release: (incidentId: string) => void
	/**
	 * The CAPTURE SEQUENCE of one incident.
	 *
	 * The sequence is the capture-order tie-break. The incident's
	 * `openedAt` has MILLISECOND resolution, so two incidents captured
	 * inside the same millisecond compare EQUAL: the oldest-first
	 * eviction would then be decided by the incident id, which is
	 * random. The sequence makes the order the ACTUAL capture order.
	 */
	readonly sequenceOf: (incidentId: string) => number | undefined
}

let retentionPeer: RetentionPeerStore | undefined

/**
 * The monotonic CAPTURE SEQUENCE.
 *
 * It is drawn from ONE counter shared by both stores, so the
 * sequence is globally ordered. It is a MODULE-LOCAL fact: it is
 * NOT a protocol field and it never reaches the persisted artifact.
 */
let retentionSequence = 0
const retentionSequenceByIncident = new Map<string, number>()

/**
 * Draw the next capture sequence.
 */
export function nextRetentionSequence(): number {
	retentionSequence += 1
	return retentionSequence
}

/**
 * Record the capture sequence of ONE incident.
 */
export function recordRetentionSequence(incidentId: string, sequence: number): void {
	retentionSequenceByIncident.set(incidentId, sequence)
}

/**
 * The capture sequence of ONE incident, when it is known.
 */
export function retentionSequenceOf(incidentId: string): number | undefined {
	return retentionSequenceByIncident.get(incidentId)
}

/**
 * Register the peer retention store.
 *
 * The manual store registers itself here. The dependency is ONE
 * DIRECTIONAL: this module never imports the manual module.
 */
export function registerRetentionPeerStore(peer: RetentionPeerStore): void {
	retentionPeer = peer
}

/**
 * The COMBINED retained set: the automatic incidents and the peer's,
 * oldest first.
 */
function combinedRetainedIncidents(): AutomaticIncident[] {
	const own = getAutomaticIncidents()
	const peer = retentionPeer?.incidents() ?? []
	const sequenceOf = (incident: AutomaticIncident): number =>
		retentionSequenceByIncident.get(incident.incidentId) ??
		retentionPeer?.sequenceOf(incident.incidentId) ??
		Number.MAX_SAFE_INTEGER
	return [...own, ...peer].sort((a, b) => {
		const opened = a.openedAt.localeCompare(b.openedAt)
		if (opened !== 0) {
			return opened
		}
		// Same millisecond: the CAPTURE SEQUENCE decides, so the
		// oldest-first eviction follows the ACTUAL capture order.
		const aSequence = sequenceOf(a)
		const bSequence = sequenceOf(b)
		if (aSequence !== bSequence) {
			return aSequence - bSequence
		}
		return a.incidentId.localeCompare(b.incidentId)
	})
}

/**
 * Release ONE automatic incident by id.
 */
function releaseAutomaticIncident(incidentId: string): void {
	const index = incidentOrder.indexOf(incidentId)
	if (index < 0) {
		return
	}
	incidentOrder.splice(index, 1)
	const identityKey = incidentIdToIdentity.get(incidentId)
	if (identityKey !== undefined) {
		incidentsByIdentity.delete(identityKey)
		incidentIdToIdentity.delete(incidentId)
	}
}

/**
 * Enforce the ONE COMBINED retention contract.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
 * the contract is COMBINED, not per-store.
 *
 * The pre-correction code bounded the two memory stores SEPARATELY:
 * each kept four incidents, so the operator could be offered EIGHT
 * retained incidents while the documented contract states FOUR. The
 * documented bound was therefore not the bound the operator saw.
 *
 * The contract is now enforced over the COMBINED retained set - the
 * manual and the automatic incidents together - and the oldest
 * incident of EITHER store is released first. The two stores stay
 * DISTINCT (a manual incident is never coalesced into an automatic
 * one); only the shared BUDGET is now shared.
 *
 * The same contract bounds the COMBINED bytes, so the retained set
 * also honours the documented total byte bound.
 */
export function enforceCombinedRetentionBounds(policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy()): void {
	// The COUNT bound, oldest first, over the combined set.
	for (;;) {
		const combined = combinedRetainedIncidents()
		if (combined.length <= policy.retainedIncidentCount) {
			break
		}
		const oldest = combined[0]
		if (retentionPeer?.incidents().some((incident) => incident.incidentId === oldest.incidentId)) {
			retentionPeer.release(oldest.incidentId)
			continue
		}
		releaseAutomaticIncident(oldest.incidentId)
	}
	// The BYTE bound, oldest first, over the combined set.
	// ACT-CLINEMM-IEBC-01-C2: the aggregate bound is the effective policy's
	// A, measured over the PERSISTED primary-document representation.
	for (;;) {
		const combined = combinedRetainedIncidents()
		const total = combined.reduce((sum, incident) => sum + automaticIncidentPersistedByteLength(incident), 0)
		if (total <= policy.aggregateRetainedBytes || combined.length <= 1) {
			break
		}
		const oldest = combined[0]
		if (retentionPeer?.incidents().some((incident) => incident.incidentId === oldest.incidentId)) {
			retentionPeer.release(oldest.incidentId)
			continue
		}
		releaseAutomaticIncident(oldest.incidentId)
	}
}

/**
 * The retained incidents, oldest first.
 */
export function getAutomaticIncidents(): readonly AutomaticIncident[] {
	return incidentOrder
		.map((id) => {
			const key = incidentIdToIdentity.get(id)
			return key === undefined ? undefined : incidentsByIdentity.get(key)
		})
		.filter((i): i is AutomaticIncident => i !== undefined)
}

/**
 * The incident for a task, if one is retained.
 *
 * The host resolves the ACTIVE task's incident through this API; the
 * webview NEVER supplies an incident identity.
 */
export function getAutomaticIncidentForTask(taskId: string | undefined): AutomaticIncident | undefined {
	if (taskId === undefined) {
		return undefined
	}
	const matches = getAutomaticIncidents().filter((i) => i.identity.taskId === taskId)
	// The MOST RECENT incident for the task wins; the older ones stay
	// retained for the picker.
	return matches.length > 0 ? matches[matches.length - 1] : undefined
}

/**
 * The incident with the given id, if it is retained.
 */
export function getAutomaticIncidentById(incidentId: string): AutomaticIncident | undefined {
	const key = incidentIdToIdentity.get(incidentId)
	return key === undefined ? undefined : incidentsByIdentity.get(key)
}

/**
 * The incident that owns a SPECIFIC job under a SPECIFIC owner session.
 *
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
 * (P0-1 — PUBLICATION IDENTITY):
 *
 * The pre-correction controller capture resolved the incident with
 * `getAutomaticIncidentForTask(this.task?.taskId)` — the ACTIVE task.
 * A reconciliation for task A that arrived while task B was active
 * was therefore attributed to task B's incident. That is a
 * CROSS-TASK ISOLATION violation, and it silently corrupted the
 * evidence of whichever task happened to be in the foreground.
 *
 * This resolver binds on the ORIGINAL identity the production event
 * carried: the owner session id and the job id. The job must be in the
 * incident's blocking set AND the incident's session must match the
 * event's owner session. Nothing about the ACTIVE task is consulted.
 */
export function getAutomaticIncidentForOwnerJob(input: {
	readonly ownerSessionId: string | undefined
	readonly jobId: string
}): AutomaticIncident | undefined {
	const { ownerSessionId, jobId } = input
	if (!jobId) {
		return undefined
	}
	const candidates = getAutomaticIncidents().filter((incident) => {
		// The job must be a member of the incident's blocking set.
		if (!incident.blockingJobIds.includes(jobId)) {
			return false
		}
		// The owner session must match when BOTH are known. An
		// incident with an UNOBSERVED session cannot claim ownership
		// of an event that names one.
		if (
			typeof ownerSessionId === "string" &&
			typeof incident.identity.sessionId === "string" &&
			ownerSessionId !== incident.identity.sessionId
		) {
			return false
		}
		return true
	})
	if (candidates.length === 0) {
		return undefined
	}
	// The MOST RECENT matching incident wins; the older ones stay
	// retained for the picker.
	return candidates[candidates.length - 1]
}

/**
 * Replace a retained incident with a persisted one (used by the
 * restore path). A persisted incident with a LOWER revision than the
 * in-memory one is rejected so a concurrent older write can never
 * overwrite newer evidence.
 */
export function adoptPersistedIncident(incident: AutomaticIncident): boolean {
	const identityKey = automaticIncidentIdentityKey(incident.identity)
	const existing = incidentsByIdentity.get(identityKey)
	if (existing && existing.revision > incident.revision) {
		return false
	}
	incidentsByIdentity.set(identityKey, incident)
	incidentIdToIdentity.set(incident.incidentId, identityKey)
	if (!incidentOrder.includes(incident.incidentId)) {
		incidentOrder.push(incident.incidentId)
	}
	enforceRetentionBounds()
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// the ONE COMBINED retention contract.
	enforceCombinedRetentionBounds()
	return true
}

/**
 * The number of reconciliation records already retained by an
 * incident. Used to keep the join idempotent.
 */
export function automaticIncidentReconciliationRecordCount(incident: AutomaticIncident): number {
	return incident.reconciliationTimeline.length
}

/**
 * The DURABILITY HOOK for the incident manager.
 *
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
 * (P0-4 — DURABILITY):
 *
 * The reconciliation sink forwards observations into this manager
 * ASYNCHRONOUSLY. The pre-correction join updated the in-memory
 * incident but never persisted it, so a reconciliation exhaustion that
 * was the LAST relevant event before an extension-host crash left the
 * persisted incident WITHOUT that exhaustion outcome — the durable
 * artifact and the in-memory snapshot disagreed, and the durable one
 * (the export source) was the weaker.
 *
 * The manager therefore calls this hook after every state-changing
 * mutation. The hook is injected by the host (which owns the storage
 * context) so this module never imports the persistence layer and
 * never creates an import cycle.
 *
 * The hook is invoked with the UPDATED incident. It must never throw;
 * the manager swallows any error it raises.
 */
export type AutomaticIncidentDurabilityHook = (incident: AutomaticIncident) => void

let durabilityHook: AutomaticIncidentDurabilityHook | undefined

/**
 * Install the durability hook. Passing `undefined` removes it.
 */
export function setAutomaticIncidentDurabilityHook(hook: AutomaticIncidentDurabilityHook | undefined): void {
	durabilityHook = hook
}

/**
 * Invoke the durability hook for an updated incident.
 *
 * NEVER throws: a durability failure must not interrupt the caller.
 */
function notifyDurability(incident: AutomaticIncident): void {
	if (!durabilityHook) {
		return
	}
	try {
		durabilityHook(incident)
	} catch {
		// A durability failure MUST NOT interrupt the caller.
	}
}

/**
 * The reconciliation diagnostic stages that are TERMINAL.
 *
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
 * (P0-2 — EVIDENCE SEMANTICS):
 *
 * Only these stages establish that the reconciliation REACHED a
 * terminal outcome. A registration, a skip and an ordinary probe
 * attempt are NOT terminal: the reconciliation was still in flight
 * (or never became eligible) when the attempt was recorded.
 */
const TERMINAL_RECONCILIATION_STAGES: ReadonlySet<string> = new Set<string>([
	"reconciliation_resolved",
	"reconciliation_exhausted",
	"reconciliation_cancelled",
])

/**
 * The reconciliation diagnostic stages that establish that an ATTEMPT
 * was actually made.
 */
const ATTEMPT_RECONCILIATION_STAGES: ReadonlySet<string> = new Set<string>(["reconciliation_attempt"])

/**
 * The reconciliation diagnostic stages that establish that a
 * RECONCILIATION WAS REGISTERED.
 */
const REGISTRATION_RECONCILIATION_STAGES: ReadonlySet<string> = new Set<string>(["reconciliation_registered"])

/**
 * Join reconciliation diagnostic records to the incidents they belong
 * to.
 *
 * A reconciliation record belongs to an incident when BOTH:
 *
 *   - the record's `jobId` is in the incident's blocking set, and
 *   - the record's `ownerSessionId` matches the incident's session
 *     (when both are known).
 *
 * A record for a DIFFERENT job, a DIFFERENT manager, or a DIFFERENT
 * owner is NEVER joined. This is the ACT's adversarial requirement A3
 * ("Reconciliation identity mismatch").
 *
 * Reconciliation observations can PRECEDE the first C10 hold. When
 * that happens, the record is retained in the reconciliation ring and
 * is joined to the incident when the hold opens it.
 *
 * The join is IDEMPOTENT: a record already present in the incident's
 * timeline is not appended again.
 *
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
 * (P0-2 — EVIDENCE SEMANTICS):
 *
 * The recorder emits a `stage` field (see
 * `reconciliation-diagnostic-capture.ts`). The PRE-CORRECTION join
 * read `event` / `outcome` instead, so BOTH of its lookups fell
 * through to their fallbacks:
 *
 *   - `outcome` became the literal `"reconciliation_observed"`, and
 *   - `reconciliationTerminalOutcome` became the literal
 *     `"OBSERVED"`.
 *
 * The second fallback is the defect: it asserted a TERMINAL
 * reconciliation outcome for EVERY record, including a registration
 * or an ordinary probe attempt. The join now reads the `stage` field
 * and derives the observation semantics from it.
 */
export function joinReconciliationRecordsToIncidents(
	records: readonly {
		readonly eventSeq?: number
		readonly jobId?: string
		readonly ownerSessionId?: string
		readonly stage?: string
		readonly event?: string
		readonly attempt?: number
		readonly outcome?: string
		readonly reconciliationTerminalOutcome?: string
	}[],
): number {
	if (!captureEnabled) {
		return 0
	}
	let joined = 0
	for (const retainedIncident of getAutomaticIncidents()) {
		let incident = retainedIncident
		const sessionId = incident.identity.sessionId
		const blocking = new Set(incident.blockingJobIds)
		const alreadySeen = new Set(
			incident.reconciliationTimeline.map((raw) => {
				const record = raw as { eventSeq?: number; jobId?: string }
				return `${record.eventSeq ?? ""}|${record.jobId ?? ""}`
			}),
		)
		const additions: unknown[] = []
		const observedJobIds: string[] = []
		for (const record of records) {
			if (!record.jobId || !blocking.has(record.jobId)) {
				// A3: the record belongs to a DIFFERENT job. It is
				// NOT joined to this incident.
				continue
			}
			if (
				typeof record.ownerSessionId === "string" &&
				typeof sessionId === "string" &&
				record.ownerSessionId !== sessionId
			) {
				// A3/A4: the record belongs to a DIFFERENT owner.
				// It is NOT joined to this incident.
				continue
			}
			const key = `${record.eventSeq ?? ""}|${record.jobId}`
			if (alreadySeen.has(key)) {
				continue
			}
			alreadySeen.add(key)
			additions.push(record)
			if (!observedJobIds.includes(record.jobId)) {
				observedJobIds.push(record.jobId)
			}
		}
		if (additions.length === 0) {
			continue
		}
		joined += additions.length
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// record the reconciliation lifecycle as a REAL OBSERVATION, so
		// the per-job coverage advances from the observed boundary
		// instead of staying `NOT_OBSERVED`.
		//
		// The observation is emitted PER OBSERVED JOB, because the
		// coverage fields are per-job. A job that was not observed is
		// never advanced.
		//
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
		// (P0-2): the per-job observation aggregates EVERY record for
		// that job, so a terminal record is not hidden by the first
		// (non-terminal) record for the same job. The PRE-CORRECTION
		// code used `additions.find(...)`, which took the FIRST record
		// for the job and therefore DISCARDED the later exhaustion /
		// resolution evidence entirely.
		for (const jobId of observedJobIds) {
			const jobRecords = additions.filter((raw) => (raw as { jobId?: string }).jobId === jobId) as readonly {
				readonly eventSeq?: number
				readonly jobId?: string
				readonly stage?: string
				readonly event?: string
				readonly attempt?: number
				readonly outcome?: string
				readonly reconciliationTerminalOutcome?: string
			}[]
			const stages = jobRecords.map((r) => r.stage).filter((s): s is string => typeof s === "string")
			const terminalRecord = jobRecords.find(
				(r) => typeof r.stage === "string" && TERMINAL_RECONCILIATION_STAGES.has(r.stage),
			)
			const attemptObserved = jobRecords.some(
				(r) => typeof r.stage === "string" && ATTEMPT_RECONCILIATION_STAGES.has(r.stage),
			)
			const registrationObserved = jobRecords.some(
				(r) => typeof r.stage === "string" && REGISTRATION_RECONCILIATION_STAGES.has(r.stage),
			)
			const terminalOutcome =
				terminalRecord?.reconciliationTerminalOutcome ??
				terminalRecord?.outcome ??
				(terminalRecord?.stage ? terminalRecord.stage : undefined)
			const updated = applyObservation(incident, {
				identity: incident.identity,
				stage: "reconciliation_observed",
				// The outcome is the OBSERVED STAGE set — never a
				// synthesized "OBSERVED" verdict.
				outcome: stages.length > 0 ? stages.join(",") : "reconciliation_observed",
				detail: {
					jobId,
					attempt: Math.max(0, ...jobRecords.map((r) => (typeof r.attempt === "number" ? r.attempt : 0))),
					originalFailure: jobRecords[0]?.event ?? "UNKNOWN",
					// The terminal outcome is carried ONLY when a terminal
					// stage was actually observed. It is NEVER defaulted.
					...(terminalOutcome !== undefined ? { reconciliationTerminalOutcome: terminalOutcome } : {}),
					reconciliationTerminalObserved: terminalRecord !== undefined,
					reconciliationAttemptObserved: attemptObserved,
					reconciliationRegistrationObserved: registrationObserved,
				},
				blockingJobIds: incident.blockingJobIds,
			})
			incidentsByIdentity.set(automaticIncidentIdentityKey(incident.identity), updated)
			incident = updated
		}
		// The reconciliation timeline is appended EXACTLY ONCE per join,
		// carrying the raw records forward so the per-attempt forensic
		// detail is preserved.
		//
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
		// (P0-2 — PREVENT DUPLICATION OF JOINED RECORDS): the
		// PRE-CORRECTION code appended the FULL `additions` array once
		// PER OBSERVED JOB, so a two-job incident received every record
		// twice. The timeline is now appended once, after the
		// per-job observation loop.
		incident = {
			...incident,
			reconciliationTimeline: [...incident.reconciliationTimeline, ...additions],
		}
		incidentsByIdentity.set(automaticIncidentIdentityKey(incident.identity), incident)
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
		// (P0-4 — DURABILITY): the joined reconciliation evidence is made
		// DURABLE here. The pre-correction join left the persisted
		// artifact behind the in-memory snapshot, so a reconciliation
		// exhaustion that was the last relevant event before an
		// extension-host crash was LOST.
		notifyDurability(incident)
	}
	return joined
}

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A): the membership
 * hint the export path supplies to the protected-provenance reader, so the
 * SUMMARY, the COVERAGE and the PROVENANCE view all classify the blocking
 * membership from the SAME same-boundary provenance.
 */
export function automaticIncidentBlockingMembershipHint(incident: AutomaticIncident): {
	readonly holdCount: number | "UNOBSERVED"
	readonly sameEvaluationBoundary: boolean
} {
	const boundary = incident.blockingSetBoundary
	if (boundary) {
		return { holdCount: boundary.blockingJobCount, sameEvaluationBoundary: true }
	}
	const holdObservation = incident.observations.find((o) => o.stage === "completion_held")
	const holdCount =
		typeof holdObservation?.detail?.unresolvedContainmentFailureCount === "number"
			? holdObservation.detail.unresolvedContainmentFailureCount
			: incident.blockingJobIds.length > 0
				? incident.blockingJobIds.length
				: "UNOBSERVED"
	return { holdCount, sameEvaluationBoundary: false }
}

/**
 * Build the human-readable incident summary from the incident record.
 *
 * The summary states OBSERVATIONS and explicitly states what is NOT
 * established. It never asserts a root cause the evidence does not
 * support.
 */
export function buildAutomaticIncidentSummary(incident: AutomaticIncident): AutomaticIncidentSummary {
	const holdObservation = incident.observations.find((o) => o.stage === "completion_held")
	const blockingJobCount =
		typeof holdObservation?.detail?.unresolvedContainmentFailureCount === "number"
			? holdObservation.detail.unresolvedContainmentFailureCount
			: incident.blockingJobIds.length > 0
				? incident.blockingJobIds.length
				: "UNOBSERVED"
	const unconsumedTerminalCount =
		typeof holdObservation?.detail?.unconsumedTerminalCount === "number"
			? holdObservation.detail.unconsumedTerminalCount
			: "UNOBSERVED"
	const reason = typeof holdObservation?.outcome === "string" ? holdObservation.outcome : "UNOBSERVED"
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F2): the membership
	// classification. A positive count with no captured identity set is
	// UNKNOWN, never a known-empty set.
	//
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A): the count and
	// the identity set are only comparable when ONE authority evaluation
	// produced BOTH. The summary used to compare the HOLD observation's count
	// with the incident's CURRENT (later-replaced) identity set — two
	// different evaluation boundaries — and asserted KNOWN_COMPLETE on the
	// strength of a cardinality equality. The classification is now made over
	// the SAME-BOUNDARY provenance the capture boundary recorded:
	//
	//   - when the boundary recorded BOTH the count and the identity set, the
	//     classification is over that one evaluation;
	//   - when it recorded an identity set but NO count, the classification
	//     cannot assert completeness (`PARTIAL`, or `UNKNOWN` when empty);
	//   - when no boundary provenance exists (legacy incident), the count and
	//     the identity set are NOT established to share a boundary, so the
	//     classification is computed with `sameEvaluationBoundary = false`.
	const blockingSetBoundary = incident.blockingSetBoundary
	const blockingMembership = blockingSetBoundary
		? classifyBlockingMembership(blockingSetBoundary.blockingJobCount, blockingSetBoundary.blockingJobIds.length, true)
		: classifyBlockingMembership(blockingJobCount, incident.blockingJobIds.length, false)

	// The reconciliation counts are derived ONLY from the retained
	// reconciliation timeline. A job whose reconciliation was never
	// observed is COUNTED as unknown, never as "not exhausted".
	let registered = 0
	let resolved = 0
	let exhausted = 0
	let unknown = 0
	const seenJobs = new Set<string>()
	for (const raw of incident.reconciliationTimeline) {
		const record = raw as {
			stage?: string
			jobId?: string
			skipReason?: string
		}
		if (!record || typeof record.stage !== "string") {
			unknown += 1
			continue
		}
		if (record.stage === "reconciliation_registered") {
			registered += 1
			if (record.jobId) seenJobs.add(record.jobId)
		} else if (record.stage === "reconciliation_resolved") {
			resolved += 1
			if (record.jobId) seenJobs.add(record.jobId)
		} else if (record.stage === "reconciliation_exhausted") {
			exhausted += 1
			if (record.jobId) seenJobs.add(record.jobId)
		} else if (record.stage === "reconciliation_attempt") {
			// An attempt alone is not a terminal outcome.
			if (record.jobId) seenJobs.add(record.jobId)
		} else {
			unknown += 1
		}
	}
	for (const jobId of incident.blockingJobIds) {
		if (!seenJobs.has(jobId)) {
			unknown += 1
		}
	}

	const observed: string[] = []
	const notEstablished: string[] = []

	// ACT-CLINEMM-TEL-04 (W2): the HISTORICAL TASK-SCOPED evidence.
	//
	// It is derived from the incident's OWN retained canonical
	// inventory, so it can never change after the capture. Its facts
	// are TASK-LEVEL: they are never promoted to the incident's own
	// outcome, and the incident-exact statements below keep saying
	// what THIS incident did not establish.
	const historical = buildHistoricalTaskEvidence(incident)

	if (holdObservation) {
		observed.push(`A completion hold was observed (${reason}).`)
	} else {
		notEstablished.push("No completion hold observation was captured for this incident.")
	}
	if (incident.blockingJobIds.length > 0) {
		observed.push(`${incident.blockingJobIds.length} background job(s) were observed blocking completion.`)
	}
	observed.push(`The last observed host phase was ${incident.observedPhase}.`)
	if (incident.completionCommitted) {
		observed.push("The completion was observed committed.")
	} else {
		notEstablished.push("Whether the completion eventually committed was not observed.")
	}
	// ACT-CLINEMM-TEL-04 (W2): the HISTORICAL TASK-SCOPED facts.
	//
	// They are stated with their SCOPE so the reader never mistakes a
	// task-level observation for this incident's own outcome — and
	// never reads the incident-exact "not observed" above as a global
	// claim that nothing happened.
	if (historical) {
		if (historical.completionHoldObserved) {
			observed.push(
				`Historical task-scoped evidence: a completion hold was observed for this task (source: ${historical.completionHoldSourceId}).`,
			)
		}
		if (historical.continuationObserved) {
			observed.push(
				`Historical task-scoped evidence: a continuation was observed for this task (source: ${historical.continuationSourceId}).`,
			)
		}
		if (historical.completionCommitmentObserved) {
			observed.push(
				`Historical task-scoped evidence: a completion commitment was observed for this task (source: ${historical.completionCommitmentSourceId}).`,
			)
		}
		if (!historical.completionCommitmentObserved && !historical.completionHoldObserved) {
			notEstablished.push(
				"The retained task-scoped evidence established neither a completion hold nor a completion commitment for this task.",
			)
		}
	}
	if (resolved > 0) {
		observed.push(`${resolved} reconciliation(s) were observed resolved on a fresh 'gone' observation.`)
	}
	if (exhausted > 0) {
		observed.push(`${exhausted} reconciliation(s) exhausted their observation budget without a fresh 'gone'.`)
	}
	if (unknown > 0) {
		notEstablished.push(`${unknown} blocking job(s) have no observed reconciliation terminal outcome.`)
	}
	notEstablished.push("Whether the original process groups are alive now was not established by this report.")

	// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the summary consumes the ONE
	// capture-coverage interpretation.
	//
	// Completeness is an ADDITIONAL requirement for sufficiency, never a
	// substitute for it: a missing inventory, an omission or established
	// record loss keeps the capture INSUFFICIENT.
	const captureCoverage = buildIncidentCaptureCoverage(incident)
	const evidenceSufficient =
		incident.loss.loss === false && unknown === 0 && incident.coverage.length > 0 && captureCoverage.complete
	return {
		schemaVersion: AUTOMATIC_INCIDENT_SCHEMA_VERSION,
		incidentId: incident.incidentId,
		trigger: incident.trigger,
		observedPhase: incident.observedPhase,
		completionCommitted: incident.completionCommitted ? "OBSERVED" : "UNOBSERVED",
		hold: {
			reason,
			blockingJobCount,
			unconsumedTerminalCount,
			blockingMembership,
		},
		reconciliation: { registered, resolved, exhausted, unknown },
		evidence: {
			classification: evidenceSufficient ? "CAPTURE_SUFFICIENT" : "CAPTURE_INSUFFICIENT",
			loss: incident.loss.loss,
			captureCoverage: {
				complete: captureCoverage.complete,
				inventoryAvailable: captureCoverage.inventoryAvailable,
				omissionCount: captureCoverage.omissions.length,
				recordLoss: captureCoverage.recordLoss,
			},
		},
		...(historical ? { historicalTaskEvidence: historical } : {}),
		gaps: buildIncidentGapReport(incident),
		observed,
		notEstablished,
	}
}

/**
 * The incident's serialized size in ACTUAL UTF-8 BYTES.
 */
export function automaticIncidentByteLength(incident: AutomaticIncident): number {
	return utf8ByteLength(JSON.stringify(incident))
}

/**
 * The bytes an incident OCCUPIES in the durable store.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5):
 * the bound must be enforced over the bytes that are actually
 * WRITTEN.
 *
 * The persistence layer writes the incident as an indented JSON
 * document and measures THAT document. The pre-correction bound
 * measured the COMPACT form instead, which is smaller: a snapshot
 * that passed the bound was then REFUSED by the persister, so the
 * capture silently lost its durability.
 *
 * Both measures are now available and the bound uses the one the
 * persister uses.
 */
export function automaticIncidentPersistedByteLength(incident: AutomaticIncident): number {
	return utf8ByteLength(JSON.stringify(incident, null, 2))
}

/**
 * Enforce the per-incident byte bound, dropping the OLDEST
 * INTERMEDIATE observations first and preserving the original and
 * terminal causal facts.
 *
 * The dropped count is recorded explicitly - an array is NEVER
 * silently truncated.
 */
export function enforceAutomaticIncidentByteBound(
	incident: AutomaticIncident,
	policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy(),
): AutomaticIncident {
	// ACT-CLINEMM-IEBC-01-C2: the bound is enforced over the EXACT PERSISTED
	// (indented) UTF-8 document the durable store writes — not the smaller
	// compact form. The predecessor measured the compact form here, so a
	// snapshot that passed this bound could still be REFUSED by the
	// persister. The measurement and the admission now use one authority.
	//
	// ACT-CLINEMM-IEBC-01-C3 (R01): the measured candidate must be the ACTUAL
	// candidate. The pre-correction check measured a CLONE with `loss: true`
	// FORCED — one UTF-8 byte shorter than the original `loss: false` — and
	// then returned the ORIGINAL object unchanged, so a document exactly one
	// byte over the bound was presented as admitted while the real persister
	// refuses it. The ORIGINAL is therefore measured with its OWN loss
	// metadata, and every trimmed candidate is measured WITH the truncation
	// count and loss disposition it will actually carry. A document that
	// cannot be trimmed keeps its honest metadata (no loss is invented to
	// make it one byte smaller) and the persistence layer refuses it
	// explicitly.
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
	while (working.observations.length > 2) {
		// Drop the oldest INTERMEDIATE observation: index 0 is the
		// opening (original) fact and the LAST is the terminal fact.
		working = {
			...working,
			observations: working.observations.filter((_, index) => index !== 1),
		}
		truncations += 1
		admitted = withTruncationLoss(working, truncations)
		if (automaticIncidentPersistedByteLength(admitted) <= policy.perIncidentBytes) {
			break
		}
	}
	return admitted
}
