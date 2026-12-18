/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01)
 *
 * The DIAGNOSTIC-ONLY observation surface for the TCRR01 bounded
 * late-reconciliation lifecycle.
 *
 * WHY THIS EXISTS
 * ---------------
 *
 * TCRR01 registers a bounded pending reconciliation, re-probes the
 * ORIGINAL owned PGID on a fixed schedule, and — on a fresh `gone` —
 * publishes `command_job_containment_reconciled`. Everything ELSE is
 * SILENT:
 *
 *   - the registration itself emits nothing,
 *   - each attempt emits nothing,
 *   - the exhaustion of the attempt budget / observation horizon
 *     DROPS the pending entry with no record at all.
 *
 * The 2026-11-05 LIVE incident could therefore not establish whether
 * the two blocking jobs' reconciliations had been REGISTERED, whether
 * they EXECUTED all scheduled attempts, whether they EXHAUSTED the
 * five-second observation window, whether they reached `gone`, whether
 * the reconciled controller state was PUBLISHED, or whether the
 * appropriate C10 RE-EVALUATION followed.
 *
 * THIS MODULE OBSERVES. IT DOES NOT REPAIR.
 *
 * HARD CONSTRAINTS (frozen by the ACT)
 * ------------------------------------
 *
 *   1. NO new `process.kill()`, signal-zero, shell `ps` or any other
 *      process-inspection call may originate here. The sink consumes
 *      ONLY the values TCRR01 already computed from its OWN scheduled
 *      probes.
 *   2. The reconciliation retry COUNT, TIMING and ELIGIBILITY are
 *      untouched. This module never schedules, cancels or reschedules
 *      a probe.
 *   3. Diagnostic recording must never modify `job.state`,
 *      `terminationFailed`, `pendingReconciliations`,
 *      `terminalTransition`, `backgroundCommandJobStates`, the C10
 *      marker or the Elm phase.
 *   4. A failure to record diagnostics must never interrupt process
 *      supervision: every capture entry point is wrapped so a sink
 *      throw is swallowed.
 *   5. The existing terminal lifecycle events are NOT reused for
 *      per-attempt telemetry — doing so would change consumer counts
 *      and terminal receipts. This is a SEPARATE, guarded sink.
 *
 * PRIVACY
 * -------
 *
 * The records carry identities, counters, verdicts, errno strings and
 * policy numbers. They NEVER carry command text, stdout/stderr, prompt
 * content or environment values.
 */

/**
 * The schema version of the reconciliation diagnostic records. Bumped
 * when the RECORD SHAPE changes (not when a stage is added).
 */
export const RECONCILIATION_DIAGNOSTIC_SCHEMA_VERSION = 1

/**
 * The diagnostic lifecycle stages of the bounded reconciliation.
 */
export type ReconciliationDiagnosticStage =
	| "reconciliation_registered"
	| "reconciliation_skipped"
	| "reconciliation_attempt"
	| "reconciliation_resolved"
	| "reconciliation_exhausted"
	| "reconciliation_cancelled"

/**
 * The DIAGNOSTIC CLASSIFICATION of a reconciliation's observed state.
 *
 * These are NOT canonical job states. They are support-facing
 * classifications derived from the observed diagnostic events.
 */
export type ReconciliationDiagnosticClassification =
	| "NOT_ELIGIBLE"
	| "DISABLED"
	| "REGISTERED"
	| "OBSERVING"
	| "RESOLVED_GONE"
	| "EXHAUSTED_NON_GONE"
	| "CAPACITY_EXCEEDED"
	| "DISPOSED"
	| "PUBLICATION_NOT_OBSERVED"
	| "REEVALUATION_NOT_OBSERVED"
	| "UNAVAILABLE_FROM_TRACE"

/**
 * The exact eligibility failures a registration can be skipped for.
 * These mirror the fail-closed rules in
 * `CommandJobManager.registerPendingContainmentReconciliation`.
 */
export type ReconciliationSkipReason =
	| "disabled"
	| "pgid_unset"
	| "job_id_missing"
	| "capacity_exceeded"
	| "not_a_restorable_terminal_class"

/**
 * One reconciliation diagnostic record.
 *
 * Every field is bounded and privacy-safe. `pgid` is the ORIGINAL
 * owned process-group identity — a numeric identity, never a command
 * or a path.
 */
export interface ReconciliationDiagnosticRecord {
	readonly schemaVersion: number
	/** Monotonic, process-wide, 1-based sequence. Orders the timeline. */
	readonly eventSeq: number
	/** ISO-8601 UTC timestamp. */
	readonly timestamp: string
	readonly stage: ReconciliationDiagnosticStage
	/** The job the reconciliation belongs to. */
	readonly jobId: string
	/** The launch-time owner session id, when known. */
	readonly ownerSessionId?: string
	/** The ORIGINAL owned PGID. `undefined` when it was never identified. */
	readonly originalPgid?: number
	/** The ORIGINAL containment-failure classification. */
	readonly originalFailure?: "substrate_alive" | "substrate_eperm" | "substrate_unknown" | "pgid_unset"
	/** The ORIGINAL intended terminal class the failure overwrote. */
	readonly restoredTerminalClass?: "exited" | "cancelled" | "deadline_exceeded"
	/** 1-based attempt index. */
	readonly attempt?: number
	/** Milliseconds since the reconciliation was registered. */
	readonly elapsedMs?: number
	/** The postcondition verdict the scheduled probe produced. */
	readonly postcondition?: "gone" | "alive" | "eperm" | "unknown"
	/** The OS errno that produced the verdict, when the probe threw. */
	readonly osErrorCode?: string | null
	/** Why the registration was skipped. */
	readonly skipReason?: ReconciliationSkipReason
	/** Why the reconciliation ended without a release. */
	readonly exhaustionReason?: "attempt_budget_exhausted" | "observation_horizon_exceeded"
	/** The bounded policy in force for this reconciliation. */
	readonly policy?: {
		readonly enabled: boolean
		readonly maxAttempts: number
		readonly horizonMs: number
		readonly intervalMs: number
	}
}

/**
 * The bounded in-memory ring. The events are ALSO persisted by the
 * incident capture manager; this ring exists so a reconciliation that
 * PRECEDES the first C10 hold can be joined to the incident when the
 * hold opens it.
 */
const DEFAULT_RING_CAPACITY = 512

let ringCapacity = DEFAULT_RING_CAPACITY
let ring: ReconciliationDiagnosticRecord[] = []
let seq = 0
let enabled = false

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the number of
 * records the bounded ring has EVICTED.
 *
 * The ring used to discard its oldest record with `ring.shift()` and record
 * NOTHING, so an archive could not tell apart:
 *
 *   - a source that was DISABLED,
 *   - a source that was ARMED and positively observed NO matching event, and
 *   - a source whose matching records were EVICTED before the capture.
 *
 * This is the RING-GLOBAL eviction count. It never attributes an eviction to a
 * subject: an evicted record's identity is gone. It is ACCOUNTING only —
 * `DEFAULT_RING_CAPACITY` is unchanged.
 */
let ringEvictedRecordCount = 0

/**
 * The capture GENERATION — bumped whenever the sink transitions from disarmed
 * to armed. It lets an acquisition distinguish "never armed" from "armed and
 * observed nothing in THIS generation".
 */
let captureGeneration = 0

/**
 * Whether the reconciliation diagnostic sink is armed.
 *
 * The ACT requires the PUBLIC default to preserve a MINIMAL local
 * incident summary. The DETAILED forensic reconciliation timeline is
 * developer-grade and is therefore armed by the central dogfood
 * profile — never by a new env override matrix.
 */
export function isReconciliationDiagnosticCaptureEnabled(): boolean {
	return enabled
}

/**
 * Arm or disarm the reconciliation diagnostic sink. When disarmed,
 * every capture entry point is a complete no-op.
 */
export function setReconciliationDiagnosticCaptureEnabled(next: boolean): void {
	if (next && !enabled) {
		captureGeneration += 1
	}
	enabled = next
}

/**
 * The number of records the bounded ring has evicted (RING-GLOBAL).
 *
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B).
 */
export function getReconciliationDiagnosticRingEvictedRecordCount(): number {
	return ringEvictedRecordCount
}

/**
 * The capture generation — bumped whenever the sink is (re-)armed.
 *
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B).
 */
export function getReconciliationDiagnosticCaptureGeneration(): number {
	return captureGeneration
}

/**
 * Override the ring capacity (tests only).
 *
 * A SHRINK is an eviction and is accounted as one, exactly as the ordinary
 * FIFO path does: a silent truncation would make a legitimate absence
 * indistinguishable from an unknown one.
 */
export function setReconciliationDiagnosticCaptureBufferSize(size: number): void {
	ringCapacity = Math.max(1, size)
	if (ring.length > ringCapacity) {
		ringEvictedRecordCount += ring.length - ringCapacity
		ring.length = ringCapacity
	}
}

/**
 * The retained reconciliation diagnostic records, oldest first.
 */
export function getReconciliationDiagnosticRecords(): readonly ReconciliationDiagnosticRecord[] {
	return ring
}

/**
 * Clear the ring (tests only). Never called by the dump/export path —
 * dump != clear.
 */
export function clearReconciliationDiagnosticRecords(): void {
	ring = []
	seq = 0
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): a test-only
	// CLEAR is not an eviction, and it must leave no eviction residue behind.
	// Mirrors the BJLA clear, which resets its own eviction counter.
	ringEvictedRecordCount = 0
}

/**
 * Record one reconciliation diagnostic event.
 *
 * NEVER throws: a diagnostic sink failure must not interrupt process
 * supervision.
 */
export function captureReconciliationDiagnostic(
	input: Omit<ReconciliationDiagnosticRecord, "schemaVersion" | "eventSeq" | "timestamp">,
): void {
	if (!enabled) {
		return
	}
	try {
		seq += 1
		const record: ReconciliationDiagnosticRecord = {
			schemaVersion: RECONCILIATION_DIAGNOSTIC_SCHEMA_VERSION,
			eventSeq: seq,
			timestamp: new Date().toISOString(),
			...input,
		}
		ring.push(record)
		while (ring.length > ringCapacity) {
			// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): a
			// FIFO eviction IS an eviction and is accounted as one, exactly
			// as the shrink path is: an unaccounted eviction would make a
			// legitimate absence indistinguishable from an unknown one.
			ring.shift()
			ringEvictedRecordCount += 1
		}
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// forward the observation to the automatic incident manager so
		// the reconciliation lifecycle is preserved in the incident's
		// own timeline. The join is IDENTITY-CHECKED: a record for a
		// different job / owner is never attached to an incident.
		//
		// The import is LAZY so this diagnostic module never creates an
		// import cycle with the incident manager, and a capture failure
		// can never interrupt process supervision.
		void import("./automatic-incident-capture")
			.then((mod) => mod.joinReconciliationRecordsToIncidents([record]))
			.catch(() => {
				// A diagnostic sink failure MUST NOT interrupt supervision.
			})
	} catch {
		// A diagnostic sink failure MUST NOT interrupt supervision.
	}
}

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the ACQUISITION
 * AVAILABILITY of the reconciliation sink at ONE capture boundary.
 *
 * The archive used to be able to say only "available" (records were joined)
 * or "unknown" (they were not). That collapsed SIX DIFFERENT FACTS into one
 * value: a disabled sink, an armed sink that positively observed nothing, a
 * sink whose matching records were EVICTED, a source that held only FOREIGN
 * events, an acquisition that THREW, and a real observation.
 *
 * This classification is taken AT THE ACQUISITION BOUNDARY from the sink's own
 * counters and arming state — never reconstructed at export time.
 */
export type ReconciliationAcquisitionClassification =
	| "DISABLED"
	| "ARMED_NO_MATCHING_EVENTS"
	| "ARMED_MATCHING_EVENTS"
	| "ARMED_UNRELATED_EVENTS_ONLY"
	| "ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN"
	| "ACQUISITION_FAILED"

/**
 * The acquisition snapshot of the reconciliation sink at ONE boundary.
 */
export interface ReconciliationAcquisitionSnapshot {
	readonly schemaVersion: number
	readonly classification: ReconciliationAcquisitionClassification
	/** Whether the sink was armed at the acquisition boundary. */
	readonly armed: boolean
	/** The sink's capture generation at the acquisition boundary. */
	readonly generation: number
	/** The selection boundary the acquisition matched on. */
	readonly selectionBoundary: string
	/** How many records the ring RETAINED at the acquisition boundary. */
	readonly retainedRecordCount: number
	/** How many of them matched the subject. */
	readonly matchingRecordCount: number
	/**
	 * The ring's GLOBAL EVICTION count. It never attributes an eviction to a
	 * subject: an evicted record's identity is gone.
	 */
	readonly ringEvictedRecordCount: number
	/**
	 * Whether SUBJECT-SPECIFIC loss is established. It is `UNKNOWN` when the
	 * ring has evicted records (or when the acquisition failed), and
	 * `NOT_OBSERVED` when the ring has never evicted a record.
	 */
	readonly subjectLoss: "NOT_OBSERVED" | "UNKNOWN"
	/** The reason, when the acquisition failed or was disabled. */
	readonly reason?: string
}

/**
 * Classify ONE acquisition from the sink's own counters and arming state.
 *
 * Precedence (each state is DISTINCT and is never collapsed into another):
 *
 *   1. ACQUISITION_FAILED            the acquisition THREW — never reported as
 *                                    a successful empty capture;
 *   2. DISABLED                      the sink was not armed;
 *   3. ARMED_MATCHING_EVENTS         armed and matching records were retained;
 *   4. ARMED_UNRELATED_EVENTS_ONLY   armed and the ring held records, none of
 *                                    which matched the subject;
 *   5. ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN
 *                                    armed, nothing matched, and the ring HAS
 *                                    evicted records: the subject's earlier
 *                                    records may have been evicted — that loss
 *                                    is UNKNOWN, never invented as exact;
 *   6. ARMED_NO_MATCHING_EVENTS      armed, nothing retained, nothing evicted:
 *                                    a POSITIVE observation of no matching
 *                                    event (the selection boundary is named).
 */
export function classifyReconciliationAcquisition(input: {
	readonly armed: boolean
	readonly generation: number
	readonly selectionBoundary: string
	readonly retainedRecordCount: number
	readonly matchingRecordCount: number
	readonly ringEvictedRecordCount: number
	readonly acquisitionFailed?: boolean
	readonly failureReason?: string
}): ReconciliationAcquisitionSnapshot {
	const evicted = input.ringEvictedRecordCount
	let classification: ReconciliationAcquisitionClassification
	let reason: string | undefined
	if (input.acquisitionFailed) {
		classification = "ACQUISITION_FAILED"
		reason = input.failureReason ?? "the acquisition failed"
	} else if (!input.armed) {
		classification = "DISABLED"
		reason = "the reconciliation diagnostic sink was not armed at the acquisition boundary"
	} else if (input.matchingRecordCount > 0) {
		classification = "ARMED_MATCHING_EVENTS"
	} else if (evicted > 0) {
		// An eviction makes the subject's ABSENCE unattributable: the ring
		// cannot say whether an evicted record belonged to this subject.
		// It is reported as UNKNOWN, never invented as exact loss, and takes
		// precedence over "unrelated events only" (that is about the RETAINED
		// records, and says nothing about what was evicted).
		classification = "ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN"
		reason = `the sink retained no matching record and its bounded ring has evicted ${evicted} record(s); whether any evicted record belonged to this subject is UNKNOWN`
	} else if (input.retainedRecordCount > 0) {
		classification = "ARMED_UNRELATED_EVENTS_ONLY"
		reason = "the sink retained records at the acquisition boundary but none matched this subject's selection boundary"
	} else {
		classification = "ARMED_NO_MATCHING_EVENTS"
	}
	const subjectLoss: "NOT_OBSERVED" | "UNKNOWN" = input.acquisitionFailed || evicted > 0 ? "UNKNOWN" : "NOT_OBSERVED"
	return {
		schemaVersion: RECONCILIATION_DIAGNOSTIC_SCHEMA_VERSION,
		classification,
		armed: input.armed,
		generation: input.generation,
		selectionBoundary: input.selectionBoundary,
		retainedRecordCount: input.retainedRecordCount,
		matchingRecordCount: input.matchingRecordCount,
		ringEvictedRecordCount: evicted,
		subjectLoss,
		...(reason !== undefined ? { reason } : {}),
	}
}

/**
 * Snapshot the sink's own counters and classify ONE acquisition.
 */
export function snapshotReconciliationAcquisition(input: {
	readonly selectionBoundary: string
	readonly match: (record: ReconciliationDiagnosticRecord) => boolean
}): ReconciliationAcquisitionSnapshot {
	try {
		const retained = ring
		let matching = 0
		for (const record of retained) {
			if (input.match(record)) {
				matching += 1
			}
		}
		return classifyReconciliationAcquisition({
			armed: enabled,
			generation: captureGeneration,
			selectionBoundary: input.selectionBoundary,
			retainedRecordCount: retained.length,
			matchingRecordCount: matching,
			ringEvictedRecordCount: ringEvictedRecordCount,
		})
	} catch (error) {
		return classifyReconciliationAcquisition({
			armed: enabled,
			generation: captureGeneration,
			selectionBoundary: input.selectionBoundary,
			retainedRecordCount: 0,
			matchingRecordCount: 0,
			ringEvictedRecordCount: ringEvictedRecordCount,
			acquisitionFailed: true,
			failureReason: error instanceof Error ? error.message : String(error),
		})
	}
}

/**
 * The diagnostic classification of a reconciliation, derived ONLY from
 * the observed records.
 *
 * The classification NEVER asserts current process liveness: an
 * exhausted observation horizon proves that the budget ran out, NOT
 * that the group is still alive.
 */
export function classifyReconciliation(
	records: readonly ReconciliationDiagnosticRecord[],
): ReconciliationDiagnosticClassification {
	if (records.length === 0) {
		return "UNAVAILABLE_FROM_TRACE"
	}
	const last = records[records.length - 1]
	switch (last.stage) {
		case "reconciliation_registered":
			return "REGISTERED"
		case "reconciliation_skipped":
			return last.skipReason === "disabled" ? "DISABLED" : "NOT_ELIGIBLE"
		case "reconciliation_attempt":
			return "OBSERVING"
		case "reconciliation_resolved":
			return "RESOLVED_GONE"
		case "reconciliation_exhausted":
			return "EXHAUSTED_NON_GONE"
		case "reconciliation_cancelled":
			return "DISPOSED"
		default:
			return "UNAVAILABLE_FROM_TRACE"
	}
}
