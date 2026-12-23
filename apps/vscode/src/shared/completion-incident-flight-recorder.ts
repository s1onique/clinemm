/**
 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01
 *
 * Bounded, per-incident causal flight recorder for the completion
 * barrier (BCB) decision chain in
 * `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`.
 *
 * WHY THIS EXISTS
 * ---------------
 * The prior diagnostic layer answers "how many times did X happen?"
 * but NOT "why did THIS task's completion get held, and what
 * happened to the barrier afterwards?".
 *
 * Three specific gaps this module closes:
 *
 *   1. COVERAGE. The existing BCB capture
 *      (`@shared/bcb-observation-unavailable-capture`) only fires in
 *      the ELIGIBLE coalesced-continuation branch. A hold caused by
 *      pending-prompt uncertainty, unconsumed terminal results, or
 *      a running owner is NOT recorded at all.
 *   2. CORRELATION. The upstream counters
 *      (`./completion-continuation-upstream-runtime`) are
 *      PROCESS-WIDE aggregates. After the user switches tasks,
 *      `sessionMismatch=1` cannot be attributed to the task that
 *      actually suffered it.
 *   3. IDENTITY. A boolean mismatch counter cannot say WHICH
 *      identity mismatched. The marker identity and the active
 *      session identity must both be captured.
 *
 * DESIGN
 * ------
 * Per-task CAPSULES, not a global aggregate:
 *   - Every record belongs to a task capsule, keyed by taskId.
 *   - The recorder keeps recent capsules so switching to task B does
 *     NOT evict task A's evidence.
 *   - The last N (default 4) ANOMALOUS capsules are retained even
 *     after newer tasks become active, so the incident that the user
 *     is investigating is still present at dump time.
 *
 * Strictly bounded:
 *   - Per-capsule record cap (ring).
 *   - Global capsule cap (oldest-first eviction, anomalous last).
 *   - Global record cap with EXPLICIT eviction accounting — a
 *     truncated capture is reported, never silently presented as
 *     complete.
 *
 * The `NOT_EVALUATED` distinction is load-bearing: a predicate that
 * was never consulted on a branch MUST NOT be reported as `false`,
 * because "false" would assert a fact production never established.
 *
 * PRIVACY
 * -------
 * Records carry identities, predicate VALUES, counts and phase
 * names. They never carry prompt text, credentials, command output,
 * tool arguments, or raw provider payloads. Held job ids are OPAQUE
 * identifiers (not command text) and are carried as ids only.
 *
 * Trust binding (mirrors TSWPD / BCAPT01 / CCARD):
 *   - Default off: `enabled` starts false. When disabled, every
 *     record call is a complete no-op — production path semantics
 *     are unchanged.
 *   - No new env var. The enablement is owned by the central
 *     dogfood diagnostic profile.
 *   - Read-only: never mutates production state shape. Zero new
 *     wire fields, zero React-side state, zero new public API.
 *   - The `barrierId` is DIAGNOSTIC ONLY. It is minted here and
 *     never fed back into the runtime's identity model, the marker,
 *     the epoch, or any public protocol.
 */

import type { TurnPhase } from "./ExtensionMessage"

/**
 * The envelope carried by every causal record. `schemaVersion` is
 * bumped when the envelope SHAPE changes (not when a stage is
 * added) so an operator can tell the two apart.
 */
export const COMPLETION_INCIDENT_SCHEMA_VERSION = 1

/**
 * The decision boundaries the recorder can observe. FROZEN for this
 * ACT: adding a value is a breaking change for consumers that
 * enumerate the stage set.
 *
 * - `completion_attempt`     — the C10 completion attempt boundary.
 * - `barrier_registration`   — the BCB marker registration.
 * - `barrier_reevaluation`   — the BCB re-evaluation (marker vs active).
 * - `early_return`           — the exact branch/predicate that returned early.
 * - `marker_clearance`       — why the marker was cleared.
 * - `continuation`           — the bounded coalesced continuation.
 * - `completion_authority`   — the final Elm authority decision.
 */
export type CompletionIncidentStage =
	| "completion_attempt"
	| "barrier_registration"
	| "barrier_reevaluation"
	| "early_return"
	| "marker_clearance"
	| "continuation"
	| "completion_authority"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01: the compaction SHADOW receipt.
	 *
	 * It is NOT a barrier stage: it is excluded from the bundle runtime's
	 * explicit barrier-stage set, so a shadow receipt can never be
	 * reported as a barrier outcome, and it can never change a completion
	 * lifecycle's authority.
	 */
	| "compaction_shadow"
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01: the TWL ALLOCATION shadow
	 * receipt.
	 *
	 * It is NOT a barrier stage: it is excluded from the bundle runtime's
	 * explicit barrier-stage set, so a shadow receipt can never be
	 * reported as a barrier outcome, and it can never change a completion
	 * lifecycle's authority.
	 */
	| "twl_allocation_shadow"
	/**
	 * ACT-CLINEMM-OPD-01-C8-C1-TERMINAL-OCCURRENCE-CAPTURE-01: the C8
	 * ACCEPTED-OWNER TERMINAL ADMISSION observation.
	 *
	 * It records, AT the admission decision, the independently accepted
	 * owner occurrence and the incoming terminal occurrence as they
	 * actually were at that instant (each ABSENT when it was absent) and
	 * the admission verdict. It is NOT a barrier stage and it never
	 * participates in any production decision or authority.
	 */
	| "terminal_occurrence_admission"

/**
 * The tri-state used for predicate values. `NOT_EVALUATED` means the
 * production code never consulted the predicate on this branch — it
 * is NOT the same as `false`.
 */
export type CompletionIncidentPredicateValue = boolean | number | string | null | "NOT_EVALUATED"

/**
 * The identity triple the runtime already uses. The marker identity
 * and the active identity are captured SEPARATELY so a mismatch can
 * be attributed precisely.
 */
export interface CompletionIncidentIdentity {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly epoch: number
}

export interface CompletionIncidentRecord {
	readonly schemaVersion: number
	/** Monotonic, process-wide, 1-based sequence. Orders the timeline. */
	readonly eventSeq: number
	/** ISO-8601 UTC timestamp. */
	readonly timestamp: string
	readonly taskId: string | undefined
	readonly sessionId: string
	readonly epoch: number
	/** Diagnostic-only identity of the coordinator instance. */
	readonly coordinatorInstanceId: string
	/** Diagnostic-only barrier correlation id. NEVER enters the runtime identity model. */
	readonly barrierId: string
	readonly stage: CompletionIncidentStage
	/** The bounded outcome vocabulary for this stage. */
	readonly outcome: string
	/** The predicate values production actually evaluated on this branch. */
	readonly predicates: Readonly<Record<string, CompletionIncidentPredicateValue>>
	/** The identity of the marker as registered. Absent when no marker exists. */
	readonly markerIdentity?: CompletionIncidentIdentity
	/** The identity of the currently active session/task/epoch. */
	readonly activeIdentity?: CompletionIncidentIdentity
	/** The phase writer identity, when the boundary wrote or consulted a phase. */
	readonly phaseWriter?: string
	/** The phase value, when the boundary wrote or consulted a phase. */
	readonly phase?: TurnPhase
	/** Extra bounded, privacy-safe detail (counts, opaque ids, capability names). */
	readonly detail?: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>
}

/**
 * A per-task capsule. The capsule is the unit of retention: an
 * anomalous capsule survives the user switching to another task.
 */
export interface CompletionIncidentCapsule {
	readonly taskId: string | undefined
	readonly records: readonly CompletionIncidentRecord[]
	/** True when the capsule contains at least one anomalous record. */
	readonly anomalous: boolean
	/** The highest epoch observed in this capsule. */
	readonly lastEpoch: number
	/** The most recent sessionId observed in this capsule. */
	readonly lastSessionId: string
	/** Records dropped from this capsule by the per-capsule ring bound. */
	readonly droppedRecords: number
}

export interface CompletionIncidentRecorderStats {
	readonly enabled: boolean
	readonly totalRecords: number
	readonly capsuleCount: number
	/** Capsules evicted because the global capsule cap was reached. */
	readonly evictedCapsules: number
	/** Records evicted because the global record cap was reached. */
	readonly evictedRecords: number
	/** Records dropped inside a capsule by the per-capsule ring bound. */
	readonly capsuleDroppedRecords: number
	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	 * Capsules DROPPED BY CHECKPOINT TRUNCATION. The persisted
	 * checkpoint is a bounded artifact; when the serialized form
	 * exceeded the byte bound the oldest capsules were dropped to
	 * fit. That is EVIDENCE LOSS and it is counted here so the
	 * bundle can declare it — a truncated capture is never
	 * presented as complete.
	 */
	readonly checkpointTruncatedCapsules: number
	/** Records dropped by checkpoint truncation (capsule-level count). */
	readonly checkpointTruncatedRecords: number
	/** Number of checkpoints that failed to persist. */
	readonly failedCheckpoints: number
	/** Number of successful checkpoints. */
	readonly successfulCheckpoints: number
}

// ============================================================================
// BOUNDS
// ============================================================================

/**
 * Per-capsule record cap. Generous for one incident reproduction
 * (the causal chain of a single held completion) and small enough
 * that 16 capsules cannot exhaust the extension host.
 */
const DEFAULT_CAPSULE_RECORD_CAP = 256

/**
 * Global capsule cap. The recorder keeps the RECENT capsules so a
 * task switch does not evict the incident under investigation.
 */
const DEFAULT_CAPSULE_CAP = 16

/**
 * How many ANOMALOUS capsules are retained even after newer tasks
 * become active. This is the ACT requirement: "Retain the last four
 * anomalous task capsules even when another task becomes active."
 */
const DEFAULT_ANOMALOUS_CAPSULE_RETENTION = 4

/**
 * Global record cap across all capsules. Exceeding it evicts the
 * OLDEST records and increments `evictedRecords` so the manifest can
 * report the loss explicitly.
 */
const DEFAULT_GLOBAL_RECORD_CAP = 2048

/**
 * A record is ANOMALOUS when it records a hold, a mismatch, a
 * clearance, a rejected continuation, or a withheld completion. The
 * normal-completion path records none of these.
 */
const ANOMALOUS_OUTCOMES = new Set<string>([
	"held",
	"session_mismatch",
	"task_mismatch",
	"epoch_mismatch",
	"session_missing",
	"marker_missing",
	"released",
	"rejected",
	"withheld",
	"failed",
	"blocked",
	"not_delivered",
	"suppressed",
	"observation_unavailable",
	"stalled_no_progress",
	"delivery_rejected",
])

function isAnomalousOutcome(outcome: string): boolean {
	return ANOMALOUS_OUTCOMES.has(outcome)
}

// ============================================================================
// STATE
// ============================================================================

interface RecorderState {
	enabled: boolean
	seq: number
	capsules: Map<string, CompletionIncidentCapsule>
	/** Insertion order of capsule keys, oldest first. */
	capsuleOrder: string[]
	evictedCapsules: number
	evictedRecords: number
	capsuleDroppedRecords: number
	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	 * Capsules dropped by CHECKPOINT TRUNCATION (the persisted
	 * checkpoint exceeded its byte bound). Counted as evidence loss.
	 */
	checkpointTruncatedCapsules: number
	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	 * Records dropped by CHECKPOINT TRUNCATION.
	 */
	checkpointTruncatedRecords: number
	failedCheckpoints: number
	successfulCheckpoints: number
	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	 * The diagnostic barrier-lifecycle map. Keyed by the LIFECYCLE
	 * identity `(coordinatorInstanceId, sessionId, taskId, epoch)`;
	 * the value is the stable diagnostic barrier id for that
	 * lifecycle. A re-registration within the SAME epoch reuses the
	 * SAME id (it is the same obligation); a NEW epoch mints a NEW
	 * id (it is a new lifecycle).
	 *
	 * This map is DIAGNOSTIC ONLY. It never enters the runtime
	 * identity model, the marker, or any protocol.
	 */
	barrierLifecycles: Map<string, string>
	/**
	 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	 * Monotonic counter backing the minted barrier-lifecycle ids.
	 */
	barrierLifecycleSeq: number
}

function freshState(): RecorderState {
	return {
		enabled: false,
		seq: 0,
		capsules: new Map(),
		capsuleOrder: [],
		evictedCapsules: 0,
		evictedRecords: 0,
		capsuleDroppedRecords: 0,
		checkpointTruncatedCapsules: 0,
		checkpointTruncatedRecords: 0,
		failedCheckpoints: 0,
		successfulCheckpoints: 0,
		barrierLifecycles: new Map(),
		barrierLifecycleSeq: 0,
	}
}

let state: RecorderState = freshState()

let capsuleRecordCap = DEFAULT_CAPSULE_RECORD_CAP
let capsuleCap = DEFAULT_CAPSULE_CAP
let anomalousCapsuleRetention = DEFAULT_ANOMALOUS_CAPSULE_RETENTION
let globalRecordCap = DEFAULT_GLOBAL_RECORD_CAP

/**
 * The coordinator-instance identity. Diagnostic only — it never
 * participates in the runtime identity model.
 */
let coordinatorInstanceId = "coordinator-unknown"

/**
 * MC-01A — the MISSING-IDENTITY sentinel.
 *
 * Several producers stamp this string into an identity slot when the
 * identity is ABSENT (`sessionId ?? "(none)"` at the completion-authority
 * boundaries, and the literal at `reevaluateDeferredCompletionBarrier()`
 * when the deferred marker is missing). It states "no identity was
 * known" — it is NOT an authoritative identity value.
 *
 * It is DEFINED ONCE here so every producer and every identity consumer
 * agrees on what it means: a record carrying it has an INCOMPLETE
 * identity and can never name a concrete execution.
 */
export const MISSING_IDENTITY_SENTINEL = "(none)"

/**
 * Whether a value is the missing-identity sentinel rather than a real
 * identity.
 */
export function isMissingIdentitySentinel(value: unknown): boolean {
	return typeof value === "string" && value === MISSING_IDENTITY_SENTINEL
}

function capsuleKey(taskId: string | undefined): string {
	return taskId ?? MISSING_IDENTITY_SENTINEL
}

// ============================================================================
// ENABLEMENT
// ============================================================================

export function isCompletionIncidentFlightRecorderEnabled(): boolean {
	return state.enabled
}

export function setCompletionIncidentFlightRecorderEnabled(enabled: boolean): void {
	state.enabled = enabled
}

/**
 * Set the diagnostic-only coordinator instance identity. Called by the
 * coordinator constructor. This id is NEVER used for identity
 * comparison — only for timeline correlation.
 */
export function setCompletionIncidentCoordinatorInstanceId(instanceId: string): void {
	coordinatorInstanceId = instanceId
}

export function getCompletionIncidentCoordinatorInstanceId(): string {
	return coordinatorInstanceId
}

// ============================================================================
// BOUND CONFIGURATION (tests)
// ============================================================================

export function setCompletionIncidentRecorderBounds(options: {
	capsuleRecordCap?: number
	capsuleCap?: number
	anomalousCapsuleRetention?: number
	/**
	 * ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01)
	 * — CORRECTION-01: the RECORD-level anomaly reservation.
	 *
	 * The reservation is the number of load-bearing records a single
	 * capsule protects from routine flooding. It is a bounded
	 * reservation INSIDE the per-capsule cap — never an addition to it.
	 *
	 * It was previously a module constant that no caller could reach, so
	 * the reservation's interaction with the cap could not be bounded,
	 * exercised or qualified. It is now settable through the SAME
	 * production bounds API as the capsule-level counterpart.
	 */
	anomalousRecordRetention?: number
	globalRecordCap?: number
}): void {
	if (options.capsuleRecordCap !== undefined) capsuleRecordCap = Math.max(1, options.capsuleRecordCap)
	if (options.capsuleCap !== undefined) capsuleCap = Math.max(1, options.capsuleCap)
	if (options.anomalousCapsuleRetention !== undefined) {
		anomalousCapsuleRetention = Math.max(0, options.anomalousCapsuleRetention)
	}
	if (options.anomalousRecordRetention !== undefined) {
		anomalousRecordRetention = Math.max(0, options.anomalousRecordRetention)
	}
	if (options.globalRecordCap !== undefined) globalRecordCap = Math.max(1, options.globalRecordCap)
}

export function resetCompletionIncidentRecorderBounds(): void {
	capsuleRecordCap = DEFAULT_CAPSULE_RECORD_CAP
	capsuleCap = DEFAULT_CAPSULE_CAP
	anomalousCapsuleRetention = DEFAULT_ANOMALOUS_CAPSULE_RETENTION
	anomalousRecordRetention = DEFAULT_ANOMALOUS_RECORD_RETENTION
	globalRecordCap = DEFAULT_GLOBAL_RECORD_CAP
}

// ============================================================================
// RECORDING
// ============================================================================

/**
 * The input shape for a causal record. `outcome` is REQUIRED — every
 * causal record states what was decided. `predicates` carries the
 * values production actually evaluated on this branch; a predicate
 * that was not consulted is simply ABSENT (the reader treats an
 * absent predicate as NOT_EVALUATED).
 */
export interface CompletionIncidentRecordInput {
	readonly stage: CompletionIncidentStage
	readonly outcome: string
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly epoch: number
	readonly barrierId?: string
	readonly predicates?: Readonly<Record<string, CompletionIncidentPredicateValue>>
	readonly markerIdentity?: CompletionIncidentIdentity
	readonly activeIdentity?: CompletionIncidentIdentity
	readonly phaseWriter?: string
	readonly phase?: TurnPhase
	readonly detail?: Readonly<Record<string, string | number | boolean | readonly string[] | undefined>>
}

/**
 * Record one causal record.
 *
 * This is a complete no-op when the recorder is disabled — the
 * production path semantics are unchanged (no allocation, no counter
 * mutation, no observable state change).
 *
 * The record is appended to the capsule for `taskId`. The per-capsule
 * ring bound evicts the OLDEST record in that capsule; the global
 * record bound evicts the oldest records globally. Both evictions are
 * COUNTED so the dump can report the loss explicitly.
 */
export function recordCompletionIncident(input: CompletionIncidentRecordInput): void {
	if (!state.enabled) {
		return
	}
	state.seq += 1
	const record: CompletionIncidentRecord = {
		schemaVersion: COMPLETION_INCIDENT_SCHEMA_VERSION,
		eventSeq: state.seq,
		timestamp: new Date().toISOString(),
		taskId: input.taskId,
		sessionId: input.sessionId,
		epoch: input.epoch,
		coordinatorInstanceId,
		barrierId: input.barrierId ?? mintBarrierId(input),
		stage: input.stage,
		outcome: input.outcome,
		predicates: input.predicates ?? {},
		...(input.markerIdentity ? { markerIdentity: input.markerIdentity } : {}),
		...(input.activeIdentity ? { activeIdentity: input.activeIdentity } : {}),
		...(input.phaseWriter ? { phaseWriter: input.phaseWriter } : {}),
		...(input.phase ? { phase: input.phase } : {}),
		...(input.detail ? { detail: input.detail } : {}),
	}
	appendToCapsule(record)
	enforceGlobalRecordCap()
}

/**
 * Mint a diagnostic-only barrier id. It correlates the records of ONE
 * barrier lifecycle. It is derived from the diagnostic coordinator
 * instance and the LIFECYCLE identity — NEVER from the runtime
 * identity model, and it is never written back into the marker.
 *
 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
 * The id MUST be STABLE across the whole lifecycle. The previous
 * implementation embedded `state.seq` — the process-wide event
 * counter — in the id, so EVERY record of one lifecycle got a
 * DIFFERENT id and the causal chain could not be followed through
 * the timeline. The coordinator never supplied an explicit id, so
 * the broken fallback was always taken.
 *
 * The id is now keyed by the LIFECYCLE identity
 * `(coordinatorInstanceId, sessionId, taskId, epoch)`:
 *
 *   - registration → re-evaluation → clearance → completion in the
 *     SAME epoch share ONE id (it is the same obligation);
 *   - a re-registration WITHIN the same epoch reuses the SAME id;
 *   - a NEW epoch mints a NEW id (it is a new lifecycle).
 */
function mintBarrierId(input: CompletionIncidentRecordInput): string {
	const lifecycleKey = [coordinatorInstanceId, input.sessionId, input.taskId ?? "none", String(input.epoch)].join("|")
	const existing = state.barrierLifecycles.get(lifecycleKey)
	if (existing) {
		return existing
	}
	state.barrierLifecycleSeq += 1
	const minted = `barrier-${coordinatorInstanceId}-${input.sessionId}-${input.taskId ?? "none"}-${input.epoch}-${state.barrierLifecycleSeq}`
	state.barrierLifecycles.set(lifecycleKey, minted)
	return minted
}

/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
 * Read (or mint) the diagnostic barrier id for ONE lifecycle.
 *
 * The automatic incident capture uses the SAME lifecycle id the
 * recorder uses, so the incident timeline and the causal flight
 * recorder timeline correlate without minting a competing identity.
 *
 * The id is DIAGNOSTIC ONLY. It never enters the runtime identity
 * model, the marker, the epoch or any protocol.
 */
export function getCompletionIncidentBarrierId(input: {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly epoch: number
}): string {
	return mintBarrierId({
		stage: "completion_attempt",
		outcome: "barrier_id_probe",
		sessionId: input.sessionId,
		taskId: input.taskId,
		epoch: input.epoch,
	})
}

/**
 * Append a record to its task capsule, applying the per-capsule ring
 * bound.
 */
function appendToCapsule(record: CompletionIncidentRecord): void {
	const key = capsuleKey(record.taskId)
	const existing = state.capsules.get(key)
	const anomalous = isAnomalousOutcome(record.outcome)
	if (!existing) {
		state.capsules.set(key, {
			taskId: record.taskId,
			records: [record],
			anomalous: anomalous,
			lastEpoch: record.epoch,
			lastSessionId: record.sessionId,
			droppedRecords: 0,
		})
		state.capsuleOrder.push(key)
		enforceCapsuleCap()
		return
	}
	// Append, then trim to the per-capsule cap.
	//
	// ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01):
	// the trim CONSERVES the load-bearing records. The routine records are
	// dropped first; a load-bearing record is dropped only when the
	// bounded anomaly tier is itself full. The loss is still counted and
	// reported exactly as before.
	const records = existing.records.concat(record)
	const trimmed = trimCapsuleConservatively(records)
	const dropped = existing.droppedRecords + trimmed.dropped
	if (trimmed.dropped > 0) {
		state.capsuleDroppedRecords += trimmed.dropped
	}
	state.capsules.set(key, {
		taskId: existing.taskId,
		records: trimmed.records,
		anomalous: existing.anomalous || anomalous,
		lastEpoch: Math.max(existing.lastEpoch, record.epoch),
		lastSessionId: record.sessionId,
		droppedRecords: dropped,
	})
}

/**
 * Enforce the global capsule cap.
 *
 * The eviction order preserves the ACT requirement: ANOMALOUS
 * capsules are the LAST to be evicted. A capsule is evicted only
 * when it is neither anomalous nor among the most recent
 * `anomalousCapsuleRetention` anomalous capsules.
 */
function enforceCapsuleCap(): void {
	while (state.capsuleOrder.length > capsuleCap) {
		const victimKey = selectCapsuleToEvict()
		if (victimKey === undefined) {
			// Every capsule is protected (all anomalous within the
			// retention window). Evict the oldest anyway rather than
			// growing without bound; the loss is reported.
			const oldest = state.capsuleOrder[0]
			if (oldest === undefined) return
			state.capsuleOrder.shift()
			state.capsules.delete(oldest)
			state.evictedCapsules += 1
			continue
		}
		const idx = state.capsuleOrder.indexOf(victimKey)
		if (idx >= 0) state.capsuleOrder.splice(idx, 1)
		state.capsules.delete(victimKey)
		state.evictedCapsules += 1
	}
}

/**
 * Choose the capsule to evict: the OLDEST capsule that is not
 * protected. A capsule is protected when it is anomalous AND is among
 * the last `anomalousCapsuleRetention` anomalous capsules.
 */
function selectCapsuleToEvict(): string | undefined {
	const anomalousKeys = state.capsuleOrder.filter((key) => state.capsules.get(key)?.anomalous === true)
	const protectedAnomalous = new Set(anomalousKeys.slice(Math.max(0, anomalousKeys.length - anomalousCapsuleRetention)))
	for (const key of state.capsuleOrder) {
		const capsule = state.capsules.get(key)
		if (capsule?.anomalous === true && protectedAnomalous.has(key)) {
			continue
		}
		return key
	}
	return undefined
}

/**
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01) —
 * THE LOAD-BEARING RETENTION TIER.
 *
 * THE DEFECT
 * ----------
 *
 * The recorder's per-capsule ring bound (`capsuleRecordCap`, default 256)
 * and its global record cap (`globalRecordCap`, default 2048) evict the
 * OLDEST records unconditionally. A record that records a HOLD, a
 * WITHHELD completion, a REJECTED continuation or an IDENTITY MISMATCH
 * is the load-bearing evidence for a completion dispute — but it is
 * evicted by the same oldest-first rule as a routine progress record.
 *
 * The consequence is the observed incident shape: the high-volume model
 * behavior trace (a DIFFERENT recorder, bounded at 8192 records / 4 MiB)
 * survives, while the completion and post-terminal authority evidence —
 * the load-bearing evidence — has already been reclaimed by this
 * recorder's own bounded FIFO.
 *
 * THE REPAIR
 * ----------
 *
 * A load-bearing (ANOMALOUS) record is RETAINED ahead of a routine one
 * when the per-capsule ring bound trims the capsule. The retention is:
 *
 *   - BOUNDED: the anomaly tier is itself capped, so the recorder's
 *     memory bound is unchanged in shape. The routine tier shrinks to
 *     make room; the anomaly tier is what is conserved.
 *   - SOURCE-AWARE: the classification is per RECORD and per SOURCE
 *     (this recorder's own stage/outcome vocabulary), not a global
 *     budget split. Nothing else is changed.
 *   - WITHIN THE EXISTING RECORDER: no second recorder is introduced and
 *     no archive budget is raised.
 *
 * The eviction order within a capsule becomes:
 *
 *   1. drop the oldest ROUTINE record, while an anomaly tier slot is
 *      available or the anomaly tier is not yet full;
 *   2. only then drop the oldest ANOMALOUS record.
 *
 * A capsule whose records are ALL anomalous still loses its oldest
 * anomalous record when the anomaly tier itself is full: the anomaly tier
 * is bounded, and the loss is still counted and reported exactly as
 * before. The repair conserves the load-bearing evidence, it does not
 * make loss impossible.
 */

/**
 * How many ANOMALOUS records a single capsule retains ahead of the
 * routine records.
 *
 * It is bounded so the recorder's memory shape is unchanged: the
 * anomaly tier is a fixed-size reservation INSIDE the existing
 * per-capsule cap, not an addition to it.
 */
export const DEFAULT_ANOMALOUS_RECORD_RETENTION = 32

let anomalousRecordRetention = DEFAULT_ANOMALOUS_RECORD_RETENTION

/**
 * Whether a record is LOAD-BEARING for a completion dispute.
 *
 * The classification is the recorder's OWN bounded outcome vocabulary -
 * the same `ANOMALOUS_OUTCOMES` set that already drives capsule-level
 * protection. It is not a new taxonomy and not a new source.
 */
export function isLoadBearingRecord(record: CompletionIncidentRecord): boolean {
	return isAnomalousOutcome(record.outcome)
}

/**
 * Trim a capsule's records to the per-capsule cap, CONSERVING the
 * load-bearing records.
 *
 * The routine records are dropped first. The load-bearing records are
 * dropped only when the bounded anomaly tier is itself full, and the
 * loss is counted exactly as before.
 */
function trimCapsuleConservatively(records: readonly CompletionIncidentRecord[]): {
	records: CompletionIncidentRecord[]
	dropped: number
} {
	if (records.length <= capsuleRecordCap) {
		return { records: records.slice(), dropped: 0 }
	}
	// Partition the records into the two tiers, preserving order.
	const loadBearing: CompletionIncidentRecord[] = []
	const routine: CompletionIncidentRecord[] = []
	for (const record of records) {
		if (isLoadBearingRecord(record)) {
			loadBearing.push(record)
		} else {
			routine.push(record)
		}
	}
	// The anomaly tier is bounded: the most RECENT load-bearing records
	// are the ones retained.
	//
	// ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01)
	// — CORRECTION-01: THE ANOMALY TIER IS A RESERVATION FLOOR, NOT A
	// FIXED CHARGE.
	//
	// The predecessor charged the whole `anomalousRecordRetention`
	// reservation against the per-capsule cap REGARDLESS of how many
	// anomaly records actually exist. When a capsule held fewer anomaly
	// records than the reservation, the UNSPENT reservation slots were
	// thrown away together with the routine evidence they should have
	// funded — a destructive over-trim that discarded otherwise usable
	// capacity inside the existing cap.
	//
	// The reservation is now a FLOOR: the anomaly tier retains up to
	// `anomalousRecordRetention` records, but it consumes ONLY the slots
	// it actually uses. The routine tier is funded with everything the
	// anomaly tier did not take, so no usable capacity is discarded.
	// The anomaly tier retains the most RECENT load-bearing records, up
	// to the bounded reservation.
	//
	// ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01)
	// — CORRECTION-01: THE RESERVATION IS A FLOOR, NOT A CHARGE.
	//
	// The predecessor retained AT MOST `anomalousRecordRetention`
	// load-bearing records and then funded the routine tier with
	// `capsuleRecordCap - retainedLoadBearing.length`. That is already
	// a floor in FORM — but it was NOT a floor in EFFECT, because the
	// retained load-bearing records could themselves EXCEED the cap
	// when a capsule held nothing but anomaly records. The capsule then
	// grew past its own bound, and no record was reclaimed for an
	// overflow of one.
	//
	// Two corrections:
	//
	//   1. The anomaly tier can never push the capsule past the cap:
	//      `retainedLoadBearing` is capped at `capsuleRecordCap`.
	//   2. The routine tier is funded with everything the anomaly tier
	//      did not take — the unspent reservation returns to the routine
	//      tier, so otherwise usable capacity is never discarded.
	//
	// The anomaly tier retains AT MOST `anomalousRecordRetention`
	// records — the most RECENT ones. It is a RESERVATION of exactly
	// that many slots INSIDE the cap, and it never consumes more.
	//
	// The predecessor's arithmetic was inverted: it retained the
	// load-bearing records EXCEPT the `anomalousRecordRetention` most
	// recent ones (`slice(loadBearing.length - retention)`), so a
	// capsule with MORE anomalies than the reservation kept ALL of
	// them. The anomaly tier then consumed the whole cap and the
	// routine tier was funded with nothing — a destructive over-trim
	// that discarded otherwise usable capacity.
	//
	// With the reservation applied as a CEILING, the anomaly tier takes
	// at most `anomalousRecordRetention` slots and EVERY remaining slot
	// returns to the routine tier, so no usable capacity is discarded.
	//
	// The anomaly tier's RESERVATION is a bounded slot count INSIDE the
	// cap. It is the number of anomaly records that are PROTECTED from
	// routine flooding — never more.
	//
	// The reservation must itself be bounded by the cap, so a small cap
	// cannot reserve more slots than the capsule has. When the anomaly
	// count EXCEEDS the reservation, the surplus anomalies are NOT
	// privileged over the routine records: they compete on the same
	// newest-first footing, so the anomaly tier can never consume the
	// whole cap and starve the routine tier of usable capacity.
	//
	// The reservation is bounded by the per-capsule cap. It is ALSO
	// bounded so that the routine tier keeps at least one slot
	// whenever routine records exist: a protected anomaly set that
	// consumes the WHOLE cap starves the routine tier of otherwise
	// usable capacity, which is the destructive over-trim the
	// correction removes.
	//
	// Without that bound, `capsuleRecordCap = 4` with the default
	// `anomalousRecordRetention = 32` clamped the reservation to 4,
	// protected every anomaly, and evicted every routine record.
	//
	// THE RESERVATION IS A FLOOR FOR ANOMALY PROTECTION, AND A CEILING
	// FOR ANOMALY CONSUMPTION.
	//
	// The anomaly tier PROTECTS the most recent `reservation`
	// load-bearing records from routine flooding. It never consumes more
	// than that: any anomaly beyond the reservation competes with the
	// routine records on the SAME newest-first footing, so the anomaly
	// tier can never starve the routine tier of otherwise usable
	// capacity.
	//
	// The reservation is bounded by the per-capsule cap, so a small cap
	// cannot reserve more slots than the capsule has.
	//
	// The reservation is bounded by the per-capsule cap AND by the
	// capacity the routine tier can actually use. A reservation that
	// equals the whole cap would let the anomaly tier consume every
	// slot — the destructive over-trim, because the routine evidence
	// would then be evicted while the anomaly tier held slots it did
	// not need.
	//
	// The reservation is a FLOOR for anomaly protection, so it is never
	// smaller than one slot when a routine record exists; and it is a
	// CEILING on anomaly consumption, so it never exceeds the cap.
	//
	// The reservation is the number of anomaly records PROTECTED from
	// routine flooding. It is bounded by the per-capsule cap.
	//
	// The reservation is a FLOOR for anomaly protection, not a charge
	// against the cap: the anomaly tier retains AT MOST the reservation
	// records, and every slot it does not use is returned to the
	// routine tier. That is what keeps otherwise usable capacity from
	// being discarded.
	//
	// When routine records exist, the reservation is additionally
	// bounded so that the routine tier keeps AT LEAST ONE funded slot;
	// without that bound the anomaly tier could take every slot and the
	// routine evidence would be evicted while the anomaly tier held
	// slots it did not need.
	const anomalyReservation = Math.min(
		anomalousRecordRetention,
		capsuleRecordCap,
		routine.length > 0 ? Math.max(1, capsuleRecordCap - 1) : capsuleRecordCap,
	)
	//
	// The anomaly tier retains AT MOST `anomalyReservation` records.
	// The most RECENT anomalies are protected; anything older is
	// surplus and competes with the routine records newest-first.
	const protectedCount = Math.min(anomalyReservation, loadBearing.length)
	// The PROTECTED anomalies: the most recent `anomalyReservation`
	// load-bearing records. These are retained regardless of the
	// routine pressure.
	const protectedLoadBearing = loadBearing.slice(Math.max(0, loadBearing.length - protectedCount))
	// Everything else — the surplus anomalies AND the routine records —
	// competes for the remaining slots, newest-first.
	const surplusLoadBearing = loadBearing.slice(0, Math.max(0, loadBearing.length - protectedCount))
	const remainingBudget = Math.max(0, capsuleRecordCap - protectedLoadBearing.length)
	const contested = [...surplusLoadBearing, ...routine].sort((a, b) => b.eventSeq - a.eventSeq).slice(0, remainingBudget)
	const retainedContestedKeys = new Set(contested)
	const retainedLoadBearingKeys = new Set(protectedLoadBearing)
	// Rebuild in the ORIGINAL order so the timeline is not reordered.
	const retained = new Set<number>()
	const merged: CompletionIncidentRecord[] = []
	for (const record of records) {
		if (retainedLoadBearingKeys.has(record)) {
			merged.push(record)
			continue
		}
		if (retainedContestedKeys.has(record)) {
			merged.push(record)
		}
	}
	void retained
	return {
		records: merged,
		dropped: records.length - merged.length,
	}
}

/**
 * Enforce the global record cap by evicting the oldest records
 * globally. Loss is counted and reported.
 *
 * ACT-CLINEMM-INCIDENT-EVIDENCE-BOUNDED-CONSERVATION-01 (IEBC-01):
 * the global eviction is also LOAD-BEARING-AWARE. It drops the oldest
 * ROUTINE record first and only drops a load-bearing record when every
 * routine record has already been reclaimed. The global cap itself is
 * UNCHANGED: the recorder's total memory bound is the same, and the loss
 * is still counted and reported exactly as before. What changes is WHICH
 * evidence is reclaimed first.
 */
function enforceGlobalRecordCap(): void {
	let total = 0
	for (const key of state.capsuleOrder) {
		total += state.capsules.get(key)?.records.length ?? 0
	}
	if (total <= globalRecordCap) {
		return
	}
	let overflow = total - globalRecordCap
	while (overflow > 0) {
		// Find the oldest capsule that still has a ROUTINE record. The
		// routine records are reclaimed first, so the load-bearing
		// evidence survives longest.
		let victimKey: string | undefined
		let victimIndex = -1
		for (const key of state.capsuleOrder) {
			const capsule = state.capsules.get(key)
			if (!capsule) continue
			const index = capsule.records.findIndex((record) => !isLoadBearingRecord(record))
			if (index >= 0) {
				victimKey = key
				victimIndex = index
				break
			}
		}
		if (victimKey === undefined) {
			// Every retained record is LOAD-BEARING. Fall back to the
			// oldest record of the oldest capsule, exactly as the
			// predecessor did, so the global bound is still enforced.
			for (const key of state.capsuleOrder) {
				const capsule = state.capsules.get(key)
				if (capsule && capsule.records.length > 0) {
					victimKey = key
					victimIndex = 0
					break
				}
			}
		}
		if (victimKey === undefined || victimIndex < 0) break
		const capsule = state.capsules.get(victimKey)
		if (!capsule) break
		const records = capsule.records.slice()
		records.splice(victimIndex, 1)
		state.capsules.set(victimKey, {
			taskId: capsule.taskId,
			records,
			anomalous: capsule.anomalous,
			lastEpoch: capsule.lastEpoch,
			lastSessionId: capsule.lastSessionId,
			droppedRecords: capsule.droppedRecords + 1,
		})
		state.capsuleDroppedRecords += 1
		state.evictedRecords += 1
		overflow -= 1
	}
}

// ============================================================================
// READING
// ============================================================================

/**
 * All capsules in insertion order, oldest first.
 */
export function getCompletionIncidentCapsules(): readonly CompletionIncidentCapsule[] {
	return state.capsuleOrder.map((key) => state.capsules.get(key)).filter((c): c is CompletionIncidentCapsule => c !== undefined)
}

/**
 * All records across all capsules, ordered by their global event
 * sequence. This is the timeline the bundle's `barrier-timeline.jsonl`
 * is built from.
 */
export function getCompletionIncidentRecords(): readonly CompletionIncidentRecord[] {
	const all: CompletionIncidentRecord[] = []
	for (const capsule of getCompletionIncidentCapsules()) {
		all.push(...capsule.records)
	}
	all.sort((a, b) => a.eventSeq - b.eventSeq)
	return all
}

/**
 * The records of a single task capsule, if present.
 */
export function getCompletionIncidentCapsuleForTask(taskId: string | undefined): CompletionIncidentCapsule | undefined {
	return state.capsules.get(capsuleKey(taskId))
}

/**
 * The task ids of every retained capsule.
 */
export function getCompletionIncidentRetainedTaskIds(): readonly (string | undefined)[] {
	return getCompletionIncidentCapsules().map((c) => c.taskId)
}

export function getCompletionIncidentRecorderStats(): CompletionIncidentRecorderStats {
	let totalRecords = 0
	for (const capsule of getCompletionIncidentCapsules()) {
		totalRecords += capsule.records.length
	}
	return {
		enabled: state.enabled,
		totalRecords,
		capsuleCount: state.capsules.size,
		evictedCapsules: state.evictedCapsules,
		evictedRecords: state.evictedRecords,
		capsuleDroppedRecords: state.capsuleDroppedRecords,
		checkpointTruncatedCapsules: state.checkpointTruncatedCapsules,
		checkpointTruncatedRecords: state.checkpointTruncatedRecords,
		failedCheckpoints: state.failedCheckpoints,
		successfulCheckpoints: state.successfulCheckpoints,
	}
}

/**
 * True when the recorder dropped evidence. The bundle manifest MUST
 * report this so a truncated capture is never presented as complete.
 *
 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
 * CHECKPOINT TRUNCATION is evidence loss too. The previous
 * implementation ignored it, so after a restart the bundle could
 * report `evidenceLoss: false` even though records had been dropped
 * while shrinking the persisted checkpoint to fit its byte bound.
 */
export function hasCompletionIncidentEvidenceLoss(): boolean {
	const stats = getCompletionIncidentRecorderStats()
	return (
		stats.evictedCapsules > 0 ||
		stats.evictedRecords > 0 ||
		stats.capsuleDroppedRecords > 0 ||
		stats.checkpointTruncatedCapsules > 0 ||
		stats.checkpointTruncatedRecords > 0
	)
}

// ============================================================================
// CHECKPOINTING
// ============================================================================

/**
 * A serializable checkpoint of the recorder's capsules. The
 * checkpoint is what lets an anomalous capsule survive an
 * extension-host restart or a task switch.
 */
export interface CompletionIncidentCheckpoint {
	readonly schemaVersion: number
	readonly savedAt: string
	readonly capsules: readonly {
		readonly taskId: string | undefined
		readonly records: readonly CompletionIncidentRecord[]
		readonly anomalous: boolean
		readonly lastEpoch: number
		readonly lastSessionId: string
		readonly droppedRecords: number
	}[]
	readonly stats: CompletionIncidentRecorderStats
}

/**
 * Serialize the current recorder state for persistence. Pure — no
 * I/O, no mutation. The caller owns the write and MUST NOT block
 * production execution on it.
 */
export function buildCompletionIncidentCheckpoint(): CompletionIncidentCheckpoint {
	return {
		schemaVersion: COMPLETION_INCIDENT_SCHEMA_VERSION,
		savedAt: new Date().toISOString(),
		capsules: getCompletionIncidentCapsules().map((c) => ({
			taskId: c.taskId,
			records: c.records,
			anomalous: c.anomalous,
			lastEpoch: c.lastEpoch,
			lastSessionId: c.lastSessionId,
			droppedRecords: c.droppedRecords,
		})),
		stats: getCompletionIncidentRecorderStats(),
	}
}

/**
 * Restore capsules from a checkpoint. Used on extension-host startup
 * so a capsule checkpointed on task switch (or on shutdown) survives
 * the restart.
 *
 * The restore is bounded by the SAME caps: the per-capsule ring and
 * the global capsule cap are re-applied, so a hostile or corrupt
 * checkpoint cannot grow the recorder without bound.
 *
 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
 * The checkpoint's LOSS STATISTICS are restored too. The previous
 * implementation restored the capsules but NOT the eviction/failure
 * statistics, so after a restart the bundle could report
 * `evidenceLoss: false` even though records had been lost (for
 * example while the checkpoint was truncated to fit its byte bound).
 * The restored counters are ADDED to the live counters — the restore
 * never erases loss that already happened in this process.
 */
export function restoreCompletionIncidentCheckpoint(checkpoint: CompletionIncidentCheckpoint | undefined): void {
	if (!checkpoint || checkpoint.schemaVersion !== COMPLETION_INCIDENT_SCHEMA_VERSION) {
		return
	}
	for (const capsule of checkpoint.capsules) {
		const key = capsuleKey(capsule.taskId)
		if (state.capsules.has(key)) {
			continue
		}
		const records = capsule.records.slice(-capsuleRecordCap)
		const dropped = capsule.droppedRecords + (capsule.records.length - records.length)
		if (dropped > 0) state.capsuleDroppedRecords += dropped
		state.capsules.set(key, {
			taskId: capsule.taskId,
			records,
			anomalous: capsule.anomalous,
			lastEpoch: capsule.lastEpoch,
			lastSessionId: capsule.lastSessionId,
			droppedRecords: dropped,
		})
		state.capsuleOrder.push(key)
	}
	enforceCapsuleCap()
	// Continue the sequence past anything restored so the timeline
	// stays strictly ordered.
	for (const capsule of checkpoint.capsules) {
		for (const record of capsule.records) {
			if (record.eventSeq > state.seq) {
				state.seq = record.eventSeq
			}
		}
	}
	// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	// Restore the PREVIOUS eviction / failure / truncation
	// statistics. Without this, a restart silently resets the loss
	// accounting and the bundle reports `evidenceLoss: false` for a
	// capture that DID lose records.
	//
	// The TRUNCATION counters are restored as a HIGH-WATER MARK
	// (the maximum), because the checkpoint carries the CUMULATIVE
	// truncation count — adding it would double-count the same
	// truncation that the live process already recorded.
	const restored = checkpoint.stats
	if (restored) {
		state.evictedCapsules += restored.evictedCapsules ?? 0
		state.evictedRecords += restored.evictedRecords ?? 0
		state.capsuleDroppedRecords += restored.capsuleDroppedRecords ?? 0
		state.checkpointTruncatedCapsules = Math.max(state.checkpointTruncatedCapsules, restored.checkpointTruncatedCapsules ?? 0)
		state.checkpointTruncatedRecords = Math.max(state.checkpointTruncatedRecords, restored.checkpointTruncatedRecords ?? 0)
		state.failedCheckpoints += restored.failedCheckpoints ?? 0
		state.successfulCheckpoints += restored.successfulCheckpoints ?? 0
	}
}

/**
 * ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
 * Record the evidence LOST while the persisted checkpoint was
 * truncated to fit its byte bound.
 *
 * The caller (`completion-incident-checkpoint-runtime.ts`) computes
 * how many capsules the bounded builder had to drop and reports them
 * here. The previous implementation DISCARDED that count, so the
 * truncation silently lost evidence with no trace in the loss
 * accounting.
 *
 * The counts are ABSOLUTE (cumulative), not deltas: the recorder
 * keeps the HIGHEST value it has been told. A repeated checkpoint
 * therefore never double-counts the same truncation, and the value
 * still survives a restart (the checkpoint carries the cumulative
 * count in its own `stats` block, which the restore adds).
 */
export function recordCompletionIncidentCheckpointTruncation(droppedCapsules: number, droppedRecords: number): void {
	if (droppedCapsules > state.checkpointTruncatedCapsules) {
		state.checkpointTruncatedCapsules = droppedCapsules
	}
	if (droppedRecords > state.checkpointTruncatedRecords) {
		state.checkpointTruncatedRecords = droppedRecords
	}
}

/**
 * Record the outcome of a checkpoint write so the bundle can report
 * failed checkpoints explicitly.
 */
export function recordCompletionIncidentCheckpointOutcome(succeeded: boolean): void {
	if (succeeded) {
		state.successfulCheckpoints += 1
	} else {
		state.failedCheckpoints += 1
	}
}

// ============================================================================
// TEST CONTROL
// ============================================================================

/**
 * Clear every recorded capsule AND reset the counters. Test-only.
 * The dump command NEVER calls this (dump != clear).
 */
export function clearCompletionIncidentRecorder(): void {
	state.capsules.clear()
	state.capsuleOrder = []
	state.seq = 0
	state.evictedCapsules = 0
	state.evictedRecords = 0
	state.capsuleDroppedRecords = 0
	state.checkpointTruncatedCapsules = 0
	state.checkpointTruncatedRecords = 0
	state.failedCheckpoints = 0
	state.successfulCheckpoints = 0
	// ACT-CLINEMM-BCB-CAUSAL-FLIGHT-RECORDER01-CORRECTION01:
	// The barrier-lifecycle map is CLEARED too — a fresh process
	// starts a fresh lifecycle map, so the same identity in the new
	// process gets a NEW barrier id (it is a new coordinator
	// instance and therefore a new lifecycle).
	state.barrierLifecycles.clear()
	state.barrierLifecycleSeq = 0
}

/**
 * Reset the module to its exact default state (disabled + empty).
 * Test-only.
 */
export function resetCompletionIncidentRecorderForTests(): void {
	state = freshState()
	resetCompletionIncidentRecorderBounds()
	coordinatorInstanceId = "coordinator-unknown"
}
