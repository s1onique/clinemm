/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01) — the RETAINED
 * USAGE EVIDENCE that the ordinary incident export reads.
 *
 * WHY THIS EXISTS
 * ---------------
 * The incumbent incident export writes a MANDATORY cache summary and the
 * per-attempt cache records, but until this correction NO producer ever
 * supplied the usage evidence those members are built from. The export
 * therefore always wrote the members with the `CAPTURE_DISABLED`
 * availability, even for an incident whose task HAD produced usage
 * observations — an archive that systematically under-reports its own
 * evidence.
 *
 * This module is the RETENTION SEAM: the producer that observes a usage
 * event records it here, and the ordinary export path reads it back.
 *
 * THE IDENTITY CONTRACT
 * ---------------------
 * A retained record carries the attempt's OWN identity — the session, the
 * task, the physical attempt and the usage RECEIPT — so the export can bind
 * the usage to the incident by IDENTITY. The export NEVER infers an
 * identity from an unrelated chronological position.
 *
 * THE RECEIPT CONTRACT
 * --------------------
 * The receipt identity is the DUPLICATE-CONSERVATION key: two records with
 * the SAME receipt are the SAME usage and must not be counted twice. A
 * retried attempt that incurred additional usage carries a DISTINCT receipt
 * and therefore remains visible.
 *
 * THE AVAILABILITY CONTRACT
 * -------------------------
 * The capture configuration is a SEPARATE fact from the presence of
 * records. `captureArmed` is `undefined` when the configuration is not
 * known, which the archive reports as unavailable evidence — never as
 * `CAPTURE_DISABLED`, which means capture was never ARMED.
 *
 * THE PRIVACY CONTRACT
 * --------------------
 * A retained record carries COUNTS, IDS and TIMESTAMPS only. It never
 * carries a prompt, a response body, reasoning content, a credential or a
 * tool payload.
 */
import type { CacheAttemptIdentity } from "@cline/shared"

import type { CacheAttemptObservation } from "@shared/cacheTelemetryProjection"

/**
 * ONE retained usage observation, bound to its own identity.
 */
export interface RetainedCacheUsageRecord {
	/** The usage observation's counters. Absent means UNKNOWN, never zero. */
	readonly observation: CacheAttemptObservation
	/** The attempt's OWN identity, bound at the producer seam. */
	readonly identity: CacheAttemptIdentity
}

/**
 * The retained usage evidence for the export.
 */
export interface RetainedCacheUsageEvidence {
	/**
	 * Whether the capture was ARMED for this scope.
	 *
	 * `undefined` means the configuration is NOT KNOWN — which is a
	 * different fact from `false` (never armed) and from an armed-but-empty
	 * capture.
	 */
	readonly captureArmed?: boolean
	/** The retained records, in chronological order. */
	readonly records: readonly RetainedCacheUsageRecord[]
}


/**
 * The module-level bounded ring of retained usage records.
 *
 * It mirrors the incumbent ring semantics (bounded capacity, oldest-first
 * eviction) so the export's retention behaviour matches the other incident
 * evidence sources.
 */
const DEFAULT_CAPACITY = 512

interface UsageRing {
	capacity: number
	slot: Array<RetainedCacheUsageRecord | undefined>
	head: number
	count: number
}

const usageRing: UsageRing = {
	capacity: DEFAULT_CAPACITY,
	slot: [],
	head: 0,
	count: 0,
}

/**
 * The capture configuration for the retained scope.
 *
 * `undefined` means the configuration is NOT KNOWN. It is a SEPARATE fact
 * from the presence of records.
 */
let retainedCaptureArmed: boolean | undefined = undefined

/**
 * The retained usage records, in chronological order.
 *
 * The projection is materialized on demand; the internal ring is never
 * exposed.
 */
export function getRetainedCacheUsageRecords(): readonly RetainedCacheUsageRecord[] {
	const records: RetainedCacheUsageRecord[] = []
	const start = usageRing.count === usageRing.capacity ? usageRing.head : 0
	for (let offset = 0; offset < usageRing.count; offset++) {
		const record = usageRing.slot[(start + offset) % usageRing.capacity]
		if (record) {
			records.push(record)
		}
	}
	return records
}

/**
 * Records ONE usage observation with its own identity.
 *
 * The identity is bound HERE, at the producer seam, so a later export can
 * join the usage to its incident by identity rather than by an unrelated
 * chronological position.
 */
export function recordRetainedCacheUsage(record: RetainedCacheUsageRecord): void {
	if (usageRing.capacity <= 0) {
		return
	}
	if (usageRing.slot.length < usageRing.capacity) {
		usageRing.slot[usageRing.count] = record
	} else {
		usageRing.slot[usageRing.head] = record
	}
	if (usageRing.count < usageRing.capacity) {
		usageRing.count += 1
	} else {
		usageRing.head = (usageRing.head + 1) % usageRing.capacity
	}
}

/**
 * Sets the capture configuration for the retained scope.
 *
 * `undefined` clears the configuration back to "not known".
 */
export function setRetainedCacheUsageCaptureArmed(armed: boolean | undefined): void {
	retainedCaptureArmed = armed
}

/**
 * Reads the retained usage evidence for the export.
 *
 * Returns `undefined` when the producer supplied NO evidence at all — the
 * distinction the archive needs between "the producer did not supply
 * evidence" and "capture was never armed".
 */
export function readRetainedUsageEvidence(): RetainedCacheUsageEvidence | undefined {
	const records = getRetainedCacheUsageRecords()
	if (records.length === 0 && retainedCaptureArmed === undefined) {
		// The producer supplied no evidence AND no capture configuration: the
		// evidence is UNAVAILABLE. It is NOT reported as CAPTURE_DISABLED.
		return undefined
	}
	return {
		captureArmed: retainedCaptureArmed,
		records,
	}
}

/**
 * Clears the retained usage evidence.
 *
 * Used by the session-replacement path so a new task does not inherit the
 * previous task's usage records.
 */
export function clearRetainedCacheUsage(): void {
	usageRing.slot = []
	usageRing.head = 0
	usageRing.count = 0
	retainedCaptureArmed = undefined
}
