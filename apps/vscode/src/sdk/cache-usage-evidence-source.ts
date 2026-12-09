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
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	 * RETENTION ACCOUNTING.
	 *
	 * An archive that contains only the SURVIVING records MUST NOT claim a
	 * complete capture when earlier records were lost. The eviction counters
	 * make the loss explicit, so the archive can report the capture as
	 * PARTIAL rather than complete.
	 */
	readonly retention: RetainedCacheUsageRetention
}

/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the RETENTION
 * ACCOUNTING of the usage evidence.
 *
 * THE CONTRACT
 * ------------
 * Every observation that was recorded is accounted for, whether it survived
 * the retention capacity or was EVICTED. A consumer can therefore tell a
 * complete capture from a truncated one:
 *
 *   - `recordsObserved` — the number of observations the producer recorded;
 *   - `recordsRetained`  — the number that survived;
 *   - `recordsEvicted`   — the number that were lost to the capacity bound.
 *
 * `recordsEvicted > 0` means the capture was TRUNCATED, and an archive must
 * say so rather than presenting the surviving records as a complete capture.
 */
export interface RetainedCacheUsageRetention {
	/** The retention capacity of the source. */
	readonly capacity: number
	/** The number of observations the producer recorded into this scope. */
	readonly recordsObserved: number
	/** The number of observations that survived the capacity bound. */
	readonly recordsRetained: number
	/** The number of observations that were LOST to the capacity bound. */
	readonly recordsEvicted: number
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
	 * ACCOUNTING SCOPE of the counters above.
	 *
	 * The retained usage evidence lives in ONE module-level ring. The
	 * counters are therefore GLOBAL-RING ACCOUNTING: they count every
	 * observation the producer recorded into that ring, across every session
	 * and task, NOT the observations belonging to one incident.
	 *
	 * INCIDENT-SCOPED accounting is NOT established on this substrate: the
	 * ring does not partition its observations by session or task, so a
	 * per-incident observed/retained/evicted count cannot be derived from it.
	 * The scope is stated so a reader never mistakes a global count for an
	 * incident-scoped one.
	 */
	readonly accountingScope: "GLOBAL_RING"
}


/**
 * The module-level bounded ring of retained usage records.
 *
 * It mirrors the incumbent ring semantics (bounded capacity, oldest-first
 * eviction) so the export's retention behaviour matches the other incident
 * evidence sources.
 *
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the ring also
 * accounts for EVICTED records. A ring that silently drops the oldest record
 * makes an incomplete capture look like a complete one, so the loss is
 * counted and disclosed.
 */
const DEFAULT_CAPACITY = 512

interface UsageRing {
	capacity: number
	slot: Array<RetainedCacheUsageRecord | undefined>
	head: number
	count: number
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the number
	 * of observations recorded into this scope, including those later
	 * evicted.
	 */
	observed: number
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the number
	 * of observations LOST to the capacity bound.
	 */
	evicted: number
}

const usageRing: UsageRing = {
	capacity: DEFAULT_CAPACITY,
	slot: [],
	head: 0,
	count: 0,
	observed: 0,
	evicted: 0,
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
 * The RETENTION ACCOUNTING of the retained usage evidence.
 *
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the loss is
 * counted, so a truncated capture can never be reported as a complete one.
 */
export function getRetainedCacheUsageRetention(): RetainedCacheUsageRetention {
	return {
		capacity: usageRing.capacity,
		recordsObserved: usageRing.observed,
		recordsRetained: usageRing.count,
		recordsEvicted: usageRing.evicted,
		accountingScope: "GLOBAL_RING",
	}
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
		// A non-positive capacity drops every observation. The loss is
		// still COUNTED, so the archive discloses that nothing survived.
		usageRing.observed += 1
		usageRing.evicted += 1
		return
	}
	if (usageRing.slot.length < usageRing.capacity) {
		usageRing.slot[usageRing.count] = record
	} else {
		// The oldest record is EVICTED. The loss is accounted for.
		usageRing.slot[usageRing.head] = record
		usageRing.evicted += 1
	}
	if (usageRing.count < usageRing.capacity) {
		usageRing.count += 1
	} else {
		usageRing.head = (usageRing.head + 1) % usageRing.capacity
	}
	usageRing.observed += 1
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
		retention: getRetainedCacheUsageRetention(),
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
	usageRing.observed = 0
	usageRing.evicted = 0
	retainedCaptureArmed = undefined
}
