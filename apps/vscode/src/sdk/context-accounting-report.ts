/**
 * ACT-CLINEMM-CTX-01 / ACT-CLINEMM-CTX-01-C1 — REQUEST-BOUND CONTEXT
 * ACCOUNTING AND TERMINAL FOOTER.
 *
 * The host-owned, READ-ONLY context-accounting module for ONE terminal subject.
 * It reuses the incumbent completion-publication seam
 * (`SdkSessionEventCoordinator.promoteCompletionAuthorityMarker`) and produces
 * a bounded, deterministic, host-generated section attached as an OPTIONAL
 * metadata sibling of the authorized completion row
 * (`contextAccountingReport`), modelled on `skillExposureReport`.
 *
 * INVARIANTS (all load-bearing):
 *   - It NEVER throws: every observer/reducer/projection fault is isolated, so a
 *     broken observer can never change a task's outcome.
 *   - It NEVER awaits, blocks, gates, delays or retries; the registry read is
 *     synchronous and pure and the terminal cut does no network, disk or model
 *     work.
 *   - It does not change prompt assembly, retrieval, model requests, retry
 *     behaviour, context-budget authority, completion authority, TWL or
 *     permissions. It only ADDS an optional field to a completion row.
 *   - Distinct MEASUREMENT PLANES are kept independent and never mixed:
 *       1. composition estimate   2. wire observation (not here; capture OFF)
 *       3. physical occupancy (CMP09 authority ONLY)
 *       4. cumulative reported inclusive input (incumbent usage)
 *       5. effective capacity
 *     No arithmetic crosses planes. Occupancy is NEVER derived from cumulative
 *     expenditure and the aggregate is NEVER substituted for occupancy.
 *   - Missing/unknown is NEVER a measured zero: an unknown occupancy/capacity
 *     renders an explicit `unavailable` and NO invented bar.
 *   - The model-authored report bytes, row identity/cardinality and the
 *     completion authority marker are conserved: the section is never merged
 *     into `text` and never becomes a provider-bound conversation message.
 *
 * C1 REPAIRS (each closing a reproduced preimage defect):
 *   R01 — the FINAL eligible request is tracked on its own: an unknown
 *         occupancy/capacity on it makes the scope `partial`; the last KNOWN
 *         observation is retained only as a labelled HISTORICAL fact.
 *   R02 — a terminal cut RETIRES the subject: late intake and a repeat cut
 *         can never reopen it or emit a different snapshot.
 *   R03 — the preterminal resolver is a PURE snapshot projection: it no
 *         longer freezes the accumulator, so a later occurrence is included
 *         in the terminal cut.
 *   R04 — the SAME occurrence may receive lawful COMPLEMENTARY enrichment
 *         from a later stage without adding a count; a CONFLICTING duplicate
 *         is marked contested and never escalates coverage.
 *   R05 — an unobserved scope renders an explicit `unavailable`, never a
 *         measured zero.
 *   R06 — the occurrence bound / eviction / contested facts / prior loss
 *         INVALIDATE completeness: retained observations become a labelled
 *         lower bound, never silent exactness.
 *   R09 — occurrence identity is the caller's real stable identity: the key
 *         is never minted from delivery order.
 *   R10 — a subject is scoped by session AND incarnation; retirement is
 *         bounded; an evicted or retired subject cannot be silently reset.
 *   R11 — a committed compaction is counted only from a real unique
 *         occurrence identity; without one the metric is `unavailable`.
 */

import type { PhysicalRequestOccupancy } from "@cline/llms"
import type { ClineContextAccountingReport, ClineContextAccountingSnapshot } from "@shared/ExtensionMessage"

/** The schema version of the STRUCTURED snapshot. Bumped on any shape change. */
export const CONTEXT_ACCOUNTING_SCHEMA_VERSION = 2

/** The bounded number of live scopes the registry remembers (oldest evicted). */
const MAX_LIVE_SCOPES = 64
/** Bound on the admitted occurrence keys a scope deduplicates against. */
const MAX_OCCURRENCE_KEYS = 4096
/** Bounded retirement memory: subjects whose incarnation has ENDED. */
const MAX_RETIRED_SCOPES = 1024
/** Bounded store of the frozen snapshots of retired subjects (idempotent cut). */
const MAX_TERMINAL_SNAPSHOTS = 256
/** Bounded memory of scope keys whose accumulator was evicted while live. */
const MAX_LOST_SCOPES = 1024
/** A finite, non-negative, safe integer domain bound for every numeric input. */
const MAX_SAFE = Number.MAX_SAFE_INTEGER

/** One observation of ONE logical request (or one stage of it). */
export interface ContextAccountingObservation {
	/**
	 * The REAL source occurrence identity of this observation: the subject /
	 * incarnation plus the request (or physical attempt) it names. NEVER a
	 * payload hash, an arrival ordinal, a timestamp or an assumed unique
	 * delivery.
	 */
	readonly occurrenceKey: string
	/** Cumulative reported INCLUSIVE input for this request (monotone total). */
	readonly reportedInputTotal?: number
	/** Cumulative reported cache-read tokens, when the provider reported them. */
	readonly cacheReadTotal?: number
	/** Cumulative reported cache-write tokens, when the provider reported them. */
	readonly cacheWriteTotal?: number
	/** The incumbent CMP09 PHYSICAL-REQUEST OCCUPANCY authority. */
	readonly requestOccupancy?: PhysicalRequestOccupancy
	/** The effective request-bound capacity (window/budget), when known. */
	readonly effectiveCapacity?: number
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3) — the NOMINAL configured model
	 * context window, kept DISTINCT from the effective input budget. A window
	 * is never labelled as an input budget and never substituted for one.
	 */
	readonly modelContextWindow?: number
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3) — WHICH quantity `effectiveCapacity`
	 * actually IS: the request-bound effective input budget, or the model
	 * context window used as the denominator.
	 */
	readonly effectiveCapacityScope?: "inputBudget" | "modelWindow"
	/** The model identity the observation belongs to, when known. */
	readonly modelId?: string
	/** An estimated token footprint of this request's composition. */
	readonly compositionEstimateTokens?: number
	/**
	 * Evidence provenance of the delivery (e.g. "usage", "settlement"). A
	 * later stage of the SAME occurrence may lawfully supply complementary
	 * facts. Provenance only — never an identity and never an authority.
	 */
	readonly stage?: string
	/**
	 * Whether this occurrence is the FINAL eligible request of the subject.
	 * Supplied by the producer that knows the request order; when omitted the
	 * most recently admitted distinct occurrence is the final one.
	 */
	readonly final?: boolean
	/**
	 * R09: whether `occurrenceKey` is a REAL source occurrence identity. When
	 * the route cannot establish one the delivery is retained for the
	 * measurement planes ONLY, and the logical-REQUEST count is reported
	 * `unavailable` (never presented as logical requests). Defaults to true.
	 */
	readonly identified?: boolean
}

/**
 * A finite non-negative SAFE INTEGER, or undefined when out of domain.
 * Fractional, negative, NaN, infinite and out-of-range values are REJECTED
 * rather than silently truncated: the caller's precision is never changed.
 */
function asBoundedCount(value: unknown): number | undefined {
	if (typeof value !== "number" || !Number.isFinite(value)) return undefined
	if (!Number.isInteger(value)) return undefined
	if (value < 0) return undefined
	if (value > MAX_SAFE) return undefined
	return value
}

type OccupancyReading =
	| { readonly kind: "absent" }
	| { readonly kind: "unknown" }
	| { readonly kind: "known"; readonly value: number }

/**
 * Read the incumbent CMP09 three-valued occupancy authority.
 *   - ABSENT  -> no authority established;
 *   - `unknown` -> explicit DENIAL;
 *   - contradictory state/cardinality -> denied; a valid record grants the
 *     occupancy ONLY from its OWN positive finite `value`. The aggregate
 *     expenditure is never read here.
 */
function readOccupancyAuthority(authority: PhysicalRequestOccupancy | undefined): OccupancyReading {
	if (!authority || typeof authority !== "object") return { kind: "absent" }
	const state = (authority as { state?: unknown }).state
	if (state === "unknown") return { kind: "unknown" }
	const attemptCount = (authority as { attemptCount?: unknown }).attemptCount
	const value = asBoundedCount((authority as { value?: unknown }).value)
	if (state === "single") {
		if (attemptCount !== 1) return { kind: "unknown" }
		if (value === undefined || value <= 0) return { kind: "unknown" }
		return { kind: "known", value }
	}
	if (state === "known") {
		if (attemptCount === 1) return { kind: "unknown" }
		if (value === undefined || value <= 0) return { kind: "unknown" }
		return { kind: "known", value }
	}
	return { kind: "unknown" }
}

/** ONE admitted occurrence: the merged facts of every stage that named it. */
interface OccurrenceRecord {
	reportedInputTotal?: number
	cacheReadTotal?: number
	cacheWriteTotal?: number
	occupancy?: number
	/** An EXPLICIT denial of occupancy (a `unknown` CMP09 record). */
	occupancyDenied?: boolean
	capacity?: number
	/**
	 * ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): the NOMINAL model context window and
	 * WHICH quantity `capacity` is. A window is never an input budget.
	 */
	window?: number
	capacityScope?: "inputBudget" | "modelWindow"
	modelId?: string
	compositionEstimateTokens?: number
	/** The provenance stages that contributed to this occurrence. */
	stages: string[]
	/** A conflicting duplicate fact was observed for this occurrence. */
	contested: boolean
	final: boolean
	/**
	 * R09: whether the delivery carried a REAL source occurrence identity. A
	 * delivery the route cannot identify is retained for the measurement
	 * planes, but it can never establish a logical-REQUEST count.
	 */
	identified: boolean
}

const KIND_ABSENT = 0
const KIND_DENIED = 1
const KIND_KNOWN = 2

function occupancyKind(record: OccurrenceRecord): 0 | 1 | 2 {
	if (record.occupancy !== undefined) return KIND_KNOWN
	if (record.occupancyDenied === true) return KIND_DENIED
	return KIND_ABSENT
}

/** The mutable per-scope accumulator. Bounded; frozen once at the terminal cut. */
class ContextAccountingAccumulator {
	private readonly occurrences = new Map<string, OccurrenceRecord>()
	private admissionOrder: string[] = []
	private overflow = 0
	private lostPriorEvidence = false
	/**
	 * C2 (D05): the cumulative reported input was observed to DECREASE in
	 * admission order — a reset / incompatible epoch. The maximum is then a
	 * partial observation, never an exact cumulative total.
	 */
	private cumulativeDecreased = false
	private lastAdmittedKey: string | undefined
	private declaredFinalKey: string | undefined

	private reportedInputTotal: number | undefined
	private cacheReadTotal: number | undefined
	private cacheWriteTotal: number | undefined
	private compositionEstimate: number | undefined

	private readonly compactionIds = new Set<string>()
	private unidentifiedCompactionNotices = 0
	private compactionIdOverflow = 0
	private compactionObserved = false

	private frozen = false
	private frozenSnapshot: ClineContextAccountingSnapshot | undefined

	/** Admit ONE observation. Idempotent by `occurrenceKey`. Never throws. */
	admit(observation: ContextAccountingObservation): void {
		if (this.frozen) return
		if (!observation || typeof observation.occurrenceKey !== "string") return
		const key = observation.occurrenceKey
		if (key.length === 0) return

		const existing = this.occurrences.get(key)
		if (existing !== undefined) {
			// R04: a LATER stage of the SAME occurrence may lawfully supply
			// COMPLEMENTARY facts. It must NOT add a count. A CONFLICTING
			// duplicate fact marks the occurrence contested and never
			// escalates coverage.
			this.merge(existing, observation)
			return
		}
		if (this.occurrences.size >= MAX_OCCURRENCE_KEYS) {
			// R06: the bound prevents proving idempotency for future
			// occurrences, so the scope degrades to an honest overflow
			// instead of pretending exactness.
			this.overflow += 1
			return
		}
		const record: OccurrenceRecord = {
			stages: [],
			contested: false,
			final: observation.final === true,
			identified: observation.identified !== false,
		}
		this.occurrences.set(key, record)
		this.admissionOrder.push(key)
		this.lastAdmittedKey = key
		if (observation.final === true) this.declaredFinalKey = key
		this.merge(record, observation)
	}

	/** Whether a prior scope with this identity was evicted while still live. */
	noteLostPriorEvidence(): void {
		this.lostPriorEvidence = true
	}

	/** Merge ONE delivery into the occurrence record (lawful enrichment). */
	private merge(record: OccurrenceRecord, observation: ContextAccountingObservation): void {
		if (observation.stage !== undefined && !record.stages.includes(observation.stage)) {
			record.stages.push(observation.stage)
		}
		this.mergeCount(record, "reportedInputTotal", observation.reportedInputTotal)
		this.mergeCount(record, "cacheReadTotal", observation.cacheReadTotal)
		this.mergeCount(record, "cacheWriteTotal", observation.cacheWriteTotal)
		this.mergeCount(record, "compositionEstimateTokens", observation.compositionEstimateTokens)

		const capacity = asBoundedCount(observation.effectiveCapacity)
		if (capacity !== undefined && capacity > 0) {
			if (record.capacity === undefined) record.capacity = capacity
			else if (record.capacity !== capacity) record.contested = true
		}
		// ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): the NOMINAL window and WHICH
		// quantity the denominator is are recorded SEPARATELY. A conflicting
		// declaration contests the occurrence (never silently overwritten).
		const windowValue = asBoundedCount(observation.modelContextWindow)
		if (windowValue !== undefined && windowValue > 0) {
			if (record.window === undefined) record.window = windowValue
			else if (record.window !== windowValue) record.contested = true
		}
		const capacityScope = observation.effectiveCapacityScope
		if (capacityScope === "inputBudget" || capacityScope === "modelWindow") {
			if (record.capacityScope === undefined) record.capacityScope = capacityScope
			else if (record.capacityScope !== capacityScope) record.contested = true
		}
		if (typeof observation.modelId === "string" && observation.modelId.length > 0) {
			if (record.modelId === undefined) record.modelId = observation.modelId
			else if (record.modelId !== observation.modelId) record.contested = true
		}

		const reading = readOccupancyAuthority(observation.requestOccupancy)
		if (reading.kind === "known") {
			if (record.occupancy === undefined && record.occupancyDenied === undefined) {
				record.occupancy = reading.value
			} else if (record.occupancy !== undefined && record.occupancy !== reading.value) {
				// a CONFLICTING occupancy never overwrites and never escalates.
				record.contested = true
			}
		} else if (reading.kind === "unknown") {
			if (record.occupancy === undefined && record.occupancyDenied === undefined) {
				record.occupancyDenied = true
			} else if (record.occupancy !== undefined) {
				// an ESTABLISHED DENIAL must not be overwritten by a weaker
				// later delivery, and a known value contradicted by a denial
				// is contested.
				record.contested = true
			}
		}
		if (observation.final === true && this.declaredFinalKey === undefined) {
			this.declaredFinalKey = observation.occurrenceKey
			record.final = true
		}
		this.refreshReportedInput()
	}

	private mergeCount(
		record: OccurrenceRecord,
		field: "reportedInputTotal" | "cacheReadTotal" | "cacheWriteTotal" | "compositionEstimateTokens",
		value: unknown,
	): void {
		const bounded = asBoundedCount(value)
		if (bounded === undefined) return
		const current = record[field]
		if (current === undefined) record[field] = bounded
		else if (current !== bounded) record.contested = true
	}

	/** The cumulative reported input is the MAXIMUM over admitted occurrences. */
	private refreshReportedInput(): void {
		let reported: number | undefined
		let cacheRead: number | undefined
		let cacheWrite: number | undefined
		let composition: number | undefined
		// C2 (D05): a cumulative counter must be MONOTONE in admission order. A
		// DECREASE is a reset / incompatible epoch (or out-of-order evidence),
		// so the maximum can no longer be presented as an exact cumulative total.
		let previousReported: number | undefined
		let decreased = false
		for (const record of this.occurrences.values()) {
			if (record.reportedInputTotal !== undefined) {
				if (previousReported !== undefined && record.reportedInputTotal < previousReported) decreased = true
				previousReported = record.reportedInputTotal
				reported = reported === undefined ? record.reportedInputTotal : Math.max(reported, record.reportedInputTotal)
			}
			if (record.cacheReadTotal !== undefined) {
				cacheRead = cacheRead === undefined ? record.cacheReadTotal : Math.max(cacheRead, record.cacheReadTotal)
			}
			if (record.cacheWriteTotal !== undefined) {
				cacheWrite = cacheWrite === undefined ? record.cacheWriteTotal : Math.max(cacheWrite, record.cacheWriteTotal)
			}
			if (record.compositionEstimateTokens !== undefined) {
				composition =
					composition === undefined
						? record.compositionEstimateTokens
						: Math.max(composition, record.compositionEstimateTokens)
			}
		}
		this.cumulativeDecreased = decreased
		this.reportedInputTotal = reported
		this.cacheReadTotal = cacheRead
		this.cacheWriteTotal = cacheWrite
		// The composition estimate plane keeps its own maximum (never mixed).
		this.compositionEstimate = composition
	}

	/**
	 * R11: record ONE committed compaction from a REAL lifecycle occurrence.
	 * An identity is REQUIRED to deduplicate: without one the metric is
	 * `unavailable` (never a fabricated count and never a fabricated zero).
	 */
	recordCommittedCompaction(compactionId: string | undefined): void {
		if (this.frozen) return
		this.compactionObserved = true
		if (typeof compactionId !== "string" || compactionId.length === 0) {
			this.unidentifiedCompactionNotices += 1
			return
		}
		if (this.compactionIds.has(compactionId)) return
		if (this.compactionIds.size >= MAX_OCCURRENCE_KEYS) {
			this.compactionIdOverflow += 1
			return
		}
		this.compactionIds.add(compactionId)
	}

	/** Freeze the projection ONCE. A late event can no longer change it. */
	freeze(): ClineContextAccountingSnapshot {
		if (this.frozenSnapshot === undefined) {
			this.frozen = true
			this.frozenSnapshot = this.project()
		}
		return this.frozenSnapshot
	}

	/** A PURE projection of the CURRENT state. Never freezes (R03). */
	projectNow(): ClineContextAccountingSnapshot {
		if (this.frozenSnapshot !== undefined) return this.frozenSnapshot
		return this.project()
	}

	/** Whether ANY observation (request or compaction) was admitted. */
	private observedAnything(): boolean {
		return this.occurrences.size > 0 || this.compactionObserved
	}

	/** The FINAL eligible occurrence: declared final, else the last admitted. */
	private finalKey(): string | undefined {
		return this.declaredFinalKey ?? this.lastAdmittedKey
	}

	private project(): ClineContextAccountingSnapshot {
		const total = this.occurrences.size
		let knownOccupancy = 0
		let deniedOccupancy = 0
		let unknownOccupancy = 0
		let contested = false
		let knownCapacityCount = 0
		// R09: a delivery the route could NOT identity cannot establish a
		// logical-REQUEST count.
		let unidentifiedDeliveries = 0

		let lastKnown: { value: number; modelId?: string; capacity?: number } | undefined
		let peak: { value: number; key: string; modelId?: string; capacity?: number } | undefined
		let lastCapacity: { value: number; modelId?: string; scope?: "inputBudget" | "modelWindow"; window?: number } | undefined

		for (const [key, record] of this.occurrences) {
			if (record.contested) contested = true
			if (!record.identified) unidentifiedDeliveries += 1
			const kind = occupancyKind(record)
			if (kind === KIND_KNOWN) knownOccupancy += 1
			else if (kind === KIND_DENIED) deniedOccupancy += 1
			else unknownOccupancy += 1

			if (record.capacity !== undefined) {
				knownCapacityCount += 1
				lastCapacity = {
					value: record.capacity,
					...(record.modelId !== undefined ? { modelId: record.modelId } : {}),
					...(record.capacityScope !== undefined ? { scope: record.capacityScope } : {}),
					...(record.window !== undefined ? { window: record.window } : {}),
				}
			}
			if (record.occupancy !== undefined) {
				// The LAST KNOWN observation (historical fact) — never claimed
				// to be the final request's own occupancy unless it is.
				lastKnown = {
					value: record.occupancy,
					...(record.modelId !== undefined ? { modelId: record.modelId } : {}),
					...(record.capacity !== undefined ? { capacity: record.capacity } : {}),
				}
				if (peak === undefined || record.occupancy > peak.value) {
					peak = {
						value: record.occupancy,
						key,
						...(record.modelId !== undefined ? { modelId: record.modelId } : {}),
						...(record.capacity !== undefined ? { capacity: record.capacity } : {}),
					}
				}
			}
		}

		// R01: the FINAL eligible request is reported on its own. Its missing
		// occupancy/capacity is UNKNOWN, never back-filled from an older
		// request's value.
		const finalKeyValue = this.finalKey()
		const finalRecord = finalKeyValue === undefined ? undefined : this.occurrences.get(finalKeyValue)
		const finalOccupancyKnown = finalRecord?.occupancy !== undefined
		const finalCapacityKnown = finalRecord?.capacity !== undefined

		// R06/R10: loss of evidence invalidates exactness.
		const lostEvidence = this.overflow > 0 || this.lostPriorEvidence || contested

		// PER-PLANE coverage. `available` means EVERY admitted occurrence of the
		// plane was positively observed and nothing was lost.
		const occupancyCoverage: "available" | "partial" | "unavailable" =
			knownOccupancy === 0
				? "unavailable"
				: knownOccupancy === total && unknownOccupancy === 0 && !lostEvidence
					? "available"
					: "partial"
		const capacityCoverage: "available" | "partial" | "unavailable" =
			knownCapacityCount === 0 ? "unavailable" : knownCapacityCount === total && !lostEvidence ? "available" : "partial"
		const compositionCoverage: "available" | "unavailable" =
			this.compositionEstimate !== undefined ? "available" : "unavailable"
		const hasReportedInput = this.reportedInputTotal !== undefined
		// C2 (D04): the FINAL occurrence's OWN cumulative observation. A missing
		// final observation can never be silently replaced by an older maximum.
		const finalReportedInputKnown = finalRecord?.reportedInputTotal !== undefined
		// C2 (D04/D05): reported-input coverage is `available` ONLY when the final
		// occurrence reported its own cumulative value, the cumulative sequence
		// did not reset/decrease, and nothing was lost. Otherwise the observed
		// value is retained as an explicitly PARTIAL (lower-bound) figure.
		const reportedInputCoverage: "available" | "partial" | "unavailable" = !hasReportedInput
			? "unavailable"
			: this.cumulativeDecreased || !finalReportedInputKnown || lostEvidence
				? "partial"
				: "available"

		// COMPLETENESS: `complete` requires a positive observation of EVERY
		// plane on EVERY occurrence, the final request included, with nothing
		// lost and nothing contested.
		let coverage: "complete" | "partial" | "unavailable"
		if (!this.observedAnything()) {
			coverage = "unavailable"
		} else if (
			hasReportedInput &&
			reportedInputCoverage === "available" &&
			// C2 (D03): overall completeness requires POSITIVE occurrence
			// identity. An unidentified delivery can never establish an exact
			// request scope or an overall-complete result.
			unidentifiedDeliveries === 0 &&
			occupancyCoverage === "available" &&
			capacityCoverage === "available" &&
			finalOccupancyKnown &&
			finalCapacityKnown &&
			!lostEvidence
		) {
			coverage = "complete"
		} else {
			coverage = "partial"
		}

		// R11: the compaction metric is `available` ONLY when every committed
		// occurrence was identified and deduplicated and nothing was lost.
		const compactionCoverage: "available" | "partial" | "unavailable" = !this.compactionObserved
			? "unavailable"
			: this.unidentifiedCompactionNotices > 0 || this.compactionIdOverflow > 0
				? "unavailable"
				: "available"

		return {
			schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
			scopeId: "",
			coverage,
			overflow: this.overflow,
			logicalRequests: total,
			logicalRequestsCoverage:
				total === 0 || unidentifiedDeliveries > 0 ? "unavailable" : lostEvidence ? "partial" : "available",
			reportedInput: {
				coverage: reportedInputCoverage,
				inclusiveTotal: this.reportedInputTotal ?? null,
				cacheReadTotal: this.cacheReadTotal ?? null,
				cacheWriteTotal: this.cacheWriteTotal ?? null,
			},
			occupancy: {
				coverage: occupancyCoverage,
				finalValue: finalRecord?.occupancy ?? null,
				finalModelId: finalRecord?.modelId ?? null,
				finalCapacity: finalRecord?.capacity ?? null,
				lastValue: lastKnown?.value ?? null,
				lastModelId: lastKnown?.modelId ?? null,
				lastCapacity: lastKnown?.capacity ?? null,
				peakValue: peak?.value ?? null,
				peakRequestIdentity: peak?.key ?? null,
				peakModelId: peak?.modelId ?? null,
				peakCapacity: peak?.capacity ?? null,
				knownObservations: knownOccupancy,
				unknownObservations: deniedOccupancy + unknownOccupancy,
			},
			capacity: {
				coverage: capacityCoverage,
				value: lastCapacity?.value ?? null,
				modelId: lastCapacity?.modelId ?? null,
				// ACT-CLINEMM-CTX-01-C2 (D06 / §2.3): WHICH quantity `value` is,
				// and the NOMINAL model window kept distinct from it.
				scope: lastCapacity?.scope ?? null,
				window: lastCapacity?.window ?? null,
			},
			composition: {
				coverage: compositionCoverage,
				estimateTokens: this.compositionEstimate ?? null,
			},
			compaction: {
				coverage: compactionCoverage,
				committedCount: compactionCoverage === "available" ? this.compactionIds.size : null,
			},
		}
	}
}

/**
 * The bounded per-SUBJECT registry of accumulators.
 *
 * A scope key names ONE subject incarnation (`sessionId` plus, when the host
 * has one, the accepted task/run identity). Distinct incarnations in the same
 * session therefore never share an accumulator, and an eviction never merges
 * two subjects.
 */
const registry = new Map<string, ContextAccountingAccumulator>()
/** Bounded retirement memory: subjects whose incarnation has ENDED. */
const retiredScopes = new Set<string>()
/** Bounded store of the frozen snapshot of a retired subject (idempotent cut). */
const terminalSnapshots = new Map<string, ClineContextAccountingSnapshot>()
/**
 * ACT-CLINEMM-CTX-01-C2 (D01/D02) — THE ADMISSION AUTHORITY.
 *
 * An entry exists ONLY while the OWNING accepted subject incarnation is LIVE,
 * and only the owner lifecycle (`authorizeContextAccountingScope`) creates one.
 * The bounded caches above are OPTIMISATIONS; this map is the AUTHORITY:
 *
 *   - D01: a CLOSED incarnation has no entry, so a late delivery can never
 *     re-open it — even after every bounded cache (retirement markers,
 *     terminal snapshots) has evicted the scope entirely.
 *   - D02: the loss of a still-LIVE scope's accounting is carried on the
 *     AUTHORITY entry, not in a bounded cache, so no amount of unrelated
 *     traffic can make it forgot while the subject is live.
 */
const liveScopes = new Map<string, { lostEvidence: boolean }>()
/**
 * Bound on the number of simultaneously LIVE authorised scopes. The bound is
 * applied to NEW authorisations only: an existing live authority is never
 * evicted (its loss would be an unobservable gap). An overflow therefore
 * DENIES authorisation and the subject's accounting reports `unavailable`
 * — fail closed, never a fabricated scope.
 */
const MAX_LIVE_AUTHORISATIONS = 4096

function boundedAddToSet(set: Set<string>, value: string, bound: number): void {
	if (set.has(value)) return
	if (set.size >= bound) {
		const oldest = set.values().next().value
		if (oldest !== undefined) set.delete(oldest)
	}
	set.add(value)
}

function boundedSetMap(
	map: Map<string, ClineContextAccountingSnapshot>,
	key: string,
	value: ClineContextAccountingSnapshot,
	bound: number,
): void {
	map.delete(key)
	if (map.size >= bound) {
		const oldest = map.keys().next().value
		if (oldest !== undefined) map.delete(oldest)
	}
	map.set(key, value)
}

/** Compose the subject scope key from the session and (optional) incarnation. */
export function contextAccountingScopeKey(sessionId: string | undefined, incarnationId?: string): string {
	if (typeof sessionId !== "string") return ""
	const session = sessionId.trim()
	if (session.length === 0) return ""
	const incarnation = typeof incarnationId === "string" ? incarnationId.trim() : ""
	return incarnation.length === 0 ? session : `${session}::${incarnation}`
}

/**
 * ACT-CLINEMM-CTX-01-C2 (D01/D02) — the OWNER-SIDE ADMISSION AUTHORITY.
 *
 * Called by the OWNING accepted-turn lifecycle (never by an observation) to
 * declare that an observational scope exists for an actually ACCEPTED, LIVE
 * subject incarnation. Returns whether the scope is now authorised.
 *
 *   - An UNKNOWN scope is authorised only while the authorisation bound has
 *     room; overflow FAILS CLOSED (returns false) and the subject reports
 *     `unavailable` — never a fabricated scope.
 *   - Re-authorising a scope that still carries retirement/loss evidence
 *     (a closed incarnation, or one whose accounting was released) is NOT a
 *     rewind: it is authorised only INCOMPLETELY, so a new sample can never
 *     present itself as a fresh, exact subject.
 */
export function authorizeContextAccountingScope(sessionId: string | undefined, incarnationId?: string): boolean {
	try {
		const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
		if (scopeKey.length === 0) return false
		const existing = liveScopes.get(scopeKey)
		if (existing !== undefined) {
			// Already live: an idempotent re-affirmation of liveness. Any loss
			// recorded on the authority entry SURVIVES (never cleared here).
			return true
		}
		if (liveScopes.size >= MAX_LIVE_AUTHORISATIONS) return false
		const residualLoss = retiredScopes.has(scopeKey) || terminalSnapshots.has(scopeKey) || registry.has(scopeKey)
		liveScopes.set(scopeKey, { lostEvidence: residualLoss })
		return true
	} catch {
		return false
	}
}

/**
 * ACT-CLINEMM-CTX-01-C2 (D01) — close an incarnation's observational intake at
 * its real lifecycle boundary. The AUTHORITY entry is REMOVED, so no late
 * delivery can re-open the scope regardless of any bounded cache eviction.
 */
export function retireContextAccountingScope(sessionId: string | undefined, incarnationId?: string): void {
	try {
		const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
		if (scopeKey.length === 0) return
		liveScopes.delete(scopeKey)
	} catch {
		/* isolated */
	}
}

function accumulatorForScope(scopeKey: string): ContextAccountingAccumulator | undefined {
	// R02: a RETIRED incarnation can never be reopened by a late delivery.
	if (retiredScopes.has(scopeKey)) return undefined
	let accumulator = registry.get(scopeKey)
	if (!accumulator) {
		// C2 (D01/D02): ADMISSION IS AUTHORISED, NEVER INFERRED. An arbitrary
		// telemetry delivery is not permission to create a scope: a scope may
		// exist only for an incarnation the OWNER established as LIVE. The
		// bounded retirement/cache memory is NOT the authority, so its
		// eviction can no longer mint admission (D01) and its bounded loss
		// memory can no longer be outgrown while the subject is live (D02).
		const live = liveScopes.get(scopeKey)
		if (live === undefined) return undefined
		if (registry.size >= MAX_LIVE_SCOPES) {
			const oldest = registry.keys().next().value
			if (oldest !== undefined) {
				registry.delete(oldest)
				// R10: an EVICTED live subject is REMEMBERED on its AUTHORITY
				// entry — not in a bounded cache — so a later re-admission can
				// never present itself as a fresh, apparently-complete subject.
				const evicted = liveScopes.get(oldest)
				if (evicted !== undefined) evicted.lostEvidence = true
			}
		}
		accumulator = new ContextAccountingAccumulator()
		if (live.lostEvidence) accumulator.noteLostPriorEvidence()
		registry.set(scopeKey, accumulator)
	}
	return accumulator
}

/**
 * Record ONE request-bound context observation for a subject scope. READ-ONLY:
 * every fault is isolated, a blank scope/malformed observation is ignored
 * (never fabricated) and an already-admitted occurrence is idempotent.
 */
export function recordContextAccountingObservation(
	sessionId: string | undefined,
	observation: ContextAccountingObservation,
	incarnationId?: string,
): void {
	try {
		const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
		if (scopeKey.length === 0) return
		accumulatorForScope(scopeKey)?.admit(observation)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * Record ONE committed compaction for a subject scope from a REAL lifecycle
 * event. Never inferred from a falling estimate. An identity is REQUIRED to
 * deduplicate an occurrence; without one the metric stays `unavailable`.
 */
export function recordContextAccountingCompaction(
	sessionId: string | undefined,
	compactionId?: string,
	incarnationId?: string,
): void {
	try {
		const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
		if (scopeKey.length === 0) return
		accumulatorForScope(scopeKey)?.recordCommittedCompaction(compactionId)
	} catch {
		/* observation must not change any outcome */
	}
}

/** Fixed-width occupancy bar (ASCII only). */
const BAR_WIDTH = 20

/** Deterministic integer formatting with thousands separators (no locale). */
export function formatCount(value: number): string {
	if (!Number.isFinite(value)) return "unknown"
	const negative = value < 0
	const digits = String(Math.abs(Math.trunc(value)))
	let grouped = ""
	for (let index = 0; index < digits.length; index += 1) {
		if (index > 0 && (digits.length - index) % 3 === 0) grouped += ","
		grouped += digits[index]
	}
	return negative ? `-${grouped}` : grouped
}

/**
 * Deterministic occupancy percentage from a value/capacity pair, computed
 * OVERFLOW-SAFELY. The integer percentage is FLOORED and NEVER clamped, so an
 * over-window input reports its real overflow (>100) rather than a silent cap.
 * A non-positive or non-finite denominator yields 0 — the renderer checks the
 * denominator domain itself before printing a percentage.
 */
export function occupancyPercentage(value: number, capacity: number): number {
	if (!Number.isFinite(value) || !Number.isFinite(capacity) || capacity <= 0) return 0
	const boundedValue = Math.max(0, Math.trunc(value))
	const boundedCapacity = Math.trunc(capacity)
	// floor(value * 100 / capacity) without multiplying value by 100:
	//   floor(value / capacity) * 100 + floor((value % capacity) * 100 / capacity)
	// `remainder * 100 < capacity * 100` stays inside the safe-integer domain
	// for any admitted capacity, so this never overflows.
	const whole = Math.floor(boundedValue / boundedCapacity)
	const remainder = boundedValue % boundedCapacity
	return whole * 100 + Math.floor((remainder * 100) / boundedCapacity)
}

/** Render the fixed-width ASCII bar. Overflow is shown by marker, not clamped. */
export function renderBar(percentage: number, value: number, capacity: number): string {
	const over = value > capacity
	const clamped = Math.max(0, Math.min(100, percentage))
	const filled = Math.max(0, Math.min(BAR_WIDTH, Math.round((clamped / 100) * BAR_WIDTH)))
	const bar = `${"#".repeat(filled)}${".".repeat(BAR_WIDTH - filled)}`
	return `[${bar}]${over ? ` over window (+${formatCount(value - capacity)})` : ""}`
}

/**
 * Render the deterministic host-generated section from a structured snapshot.
 * PURE and total: reads ONLY the snapshot; no locale/time/environment/randomness;
 * ASCII-only diagram glyphs; never throws.
 */
export function renderContextAccountingSection(snapshot: ClineContextAccountingSnapshot): string {
	const lines: string[] = []
	lines.push("---")
	lines.push("**Context telemetry** (host-generated — not part of the model's report)")
	lines.push(`- coverage: ${snapshot.coverage}`)

	const capacity = snapshot.capacity.value
	const capacityScope = snapshot.capacity.scope ?? null
	const capacityWindow = snapshot.capacity.window ?? null
	if (snapshot.capacity.coverage === "available" && capacity !== null) {
		if (capacityScope === "inputBudget") {
			// The denominator IS the request-bound effective input budget.
			lines.push(`- effective input budget: ${formatCount(capacity)}`)
			if (capacityWindow !== null) {
				// The nominal window is reported SEPARATELY, never as the budget.
				lines.push(`- model context window (nominal): ${formatCount(capacityWindow)}`)
			}
		} else if (capacityScope === "modelWindow") {
			lines.push(`- model context window (nominal): ${formatCount(capacity)} (no separate input budget declared)`)
		} else {
			// A report that did not establish WHICH quantity the denominator
			// is keeps a neutral label: it is never claimed as an input budget.
			lines.push(`- effective capacity (denominator scope unknown): ${formatCount(capacity)}`)
		}
	} else if (snapshot.capacity.coverage === "partial") {
		lines.push("- effective capacity: partial coverage")
	} else {
		lines.push("- effective capacity: unavailable")
	}

	// R01: the FINAL request is reported on its own; its unknown occupancy is
	// `unknown` and is NEVER back-filled from an older request.
	const finalValue = snapshot.occupancy.finalValue
	const finalCapacity = snapshot.occupancy.finalCapacity
	if (snapshot.occupancy.coverage !== "unavailable" && finalValue !== null) {
		if (finalCapacity !== null && finalCapacity > 0) {
			const pct = occupancyPercentage(finalValue, finalCapacity)
			lines.push(
				`- final request occupancy: ${formatCount(finalValue)} (${pct}%) | ${renderBar(pct, finalValue, finalCapacity)}`,
			)
		} else {
			lines.push(`- final request occupancy: ${formatCount(finalValue)} (capacity unknown; no percentage)`)
		}
	} else if (snapshot.occupancy.coverage !== "unavailable") {
		lines.push("- final request occupancy: unknown")
	} else {
		lines.push("- final request occupancy: unavailable")
	}

	// The last KNOWN observation is retained as a labelled HISTORICAL fact.
	const lastValue = snapshot.occupancy.lastValue
	const lastCapacity = snapshot.occupancy.lastCapacity
	if (lastValue !== null) {
		if (lastCapacity !== null && lastCapacity > 0) {
			const pct = occupancyPercentage(lastValue, lastCapacity)
			lines.push(`- last known occupancy (historical): ${formatCount(lastValue)} (${pct}%)`)
		} else {
			lines.push(`- last known occupancy (historical): ${formatCount(lastValue)} (capacity unknown; no percentage)`)
		}
	}

	const peakValue = snapshot.occupancy.peakValue
	const peakCapacity = snapshot.occupancy.peakCapacity
	if (peakValue !== null) {
		const label = snapshot.occupancy.coverage === "available" ? "complete coverage" : "partial coverage"
		if (peakCapacity !== null && peakCapacity > 0) {
			const pct = occupancyPercentage(peakValue, peakCapacity)
			lines.push(`- peak observed occupancy: ${formatCount(peakValue)} (${pct}%), ${label}`)
		} else {
			lines.push(`- peak observed occupancy: ${formatCount(peakValue)} (capacity unknown), ${label}`)
		}
	} else {
		lines.push("- peak observed occupancy: unavailable")
	}

	// R05: an unobserved count renders UNAVAILABLE, never a measured zero.
	lines.push(
		snapshot.logicalRequestsCoverage === "unavailable"
			? "- logical requests: unavailable"
			: `- logical requests: ${snapshot.logicalRequests}${snapshot.logicalRequestsCoverage === "partial" ? " (partial coverage)" : ""}`,
	)
	lines.push(
		snapshot.reportedInput.coverage === "available" && snapshot.reportedInput.inclusiveTotal !== null
			? `- reported input total (inclusive): ${formatCount(snapshot.reportedInput.inclusiveTotal)}`
			: "- reported input total (inclusive): unavailable",
	)
	lines.push(
		snapshot.compaction.coverage === "available" && snapshot.compaction.committedCount !== null
			? `- committed compactions: ${snapshot.compaction.committedCount}`
			: "- committed compactions: unavailable",
	)
	lines.push(
		snapshot.composition.coverage === "available" && snapshot.composition.estimateTokens !== null
			? `- composition estimate (separate plane): ${formatCount(snapshot.composition.estimateTokens)}`
			: "- composition estimate (separate plane): unavailable",
	)
	if (snapshot.overflow > 0) {
		lines.push(`- overflow: ${snapshot.overflow} observation(s) could not be deduplicated (partial)`)
	}
	return lines.join("\n")
}

/** The explicit `unavailable` report for a scope with no trustworthy observation. */
function unavailableReport(scopeId: string): ClineContextAccountingReport {
	const snapshot: ClineContextAccountingSnapshot = {
		schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
		scopeId,
		coverage: "unavailable",
		overflow: 0,
		logicalRequests: 0,
		logicalRequestsCoverage: "unavailable",
		reportedInput: { coverage: "unavailable", inclusiveTotal: null, cacheReadTotal: null, cacheWriteTotal: null },
		occupancy: {
			coverage: "unavailable",
			finalValue: null,
			finalModelId: null,
			finalCapacity: null,
			lastValue: null,
			lastModelId: null,
			lastCapacity: null,
			peakValue: null,
			peakRequestIdentity: null,
			peakModelId: null,
			peakCapacity: null,
			knownObservations: 0,
			unknownObservations: 0,
		},
		capacity: { coverage: "unavailable", value: null, modelId: null },
		composition: { coverage: "unavailable", estimateTokens: null },
		compaction: { coverage: "unavailable", committedCount: null },
	}
	return reportFromSnapshot(snapshot, scopeId)
}

/** Build the report carrier from a snapshot, stamping the authoritative scope. */
function reportFromSnapshot(snapshot: ClineContextAccountingSnapshot, scopeId: string): ClineContextAccountingReport {
	const stamped: ClineContextAccountingSnapshot = { ...snapshot, scopeId }
	return {
		markdown: renderContextAccountingSection(stamped),
		schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
		scopeId,
		coverage: stamped.coverage,
		snapshot: stamped,
	}
}

/**
 * Resolve the host-owned context-accounting report for a subject scope WITHOUT
 * consuming or freezing it (R03). NEVER throws. An absent or retired scope
 * yields the explicit `unavailable` report (never zero).
 */
export function resolveContextAccountingReportForSession(
	sessionId: string | undefined,
	incarnationId?: string,
): ClineContextAccountingReport {
	const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
	if (scopeKey.length === 0) return unavailableReport("")
	try {
		const terminal = terminalSnapshots.get(scopeKey)
		if (terminal !== undefined) return reportFromSnapshot(terminal, scopeKey)
		const accumulator = registry.get(scopeKey)
		if (!accumulator) return unavailableReport(scopeKey)
		return reportFromSnapshot(accumulator.projectNow(), scopeKey)
	} catch {
		return unavailableReport(scopeKey)
	}
}

/**
 * The HOST-OWNED TERMINAL CUT.
 *
 * Called ONCE at the incumbent authorized terminal publication. It freezes the
 * scope's snapshot ONCE and RETIRES the subject (R02): a late delivery can
 * neither change the emitted receipt nor reopen the incarnation, and a repeat
 * cut returns the SAME frozen snapshot rather than a new one. The subject keys
 * are kept in BOUNDED retirement memory so the registry does not grow without
 * bound. NEVER throws, NEVER awaits, performs no I/O.
 */
export function cutHostContextAccountingReportForSession(
	sessionId: string | undefined,
	incarnationId?: string,
): ClineContextAccountingReport {
	const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
	if (scopeKey.length === 0) return unavailableReport("")
	try {
		const alreadyTerminal = terminalSnapshots.get(scopeKey)
		if (alreadyTerminal !== undefined) return reportFromSnapshot(alreadyTerminal, scopeKey)
		const accumulator = registry.get(scopeKey)
		if (!accumulator) {
			// Retire the identity so a late delivery cannot create a scope.
			boundedAddToSet(retiredScopes, scopeKey, MAX_RETIRED_SCOPES)
			// C2 (D01): the AUTHORITY entry — not the bounded marker — is what
			// CLOSES the incarnation. Its removal is what makes a late delivery
			// unable to re-open the scope after every bounded cache evicted it.
			liveScopes.delete(scopeKey)
			return unavailableReport(scopeKey)
		}
		const snapshot = accumulator.freeze()
		registry.delete(scopeKey)
		boundedSetMap(terminalSnapshots, scopeKey, snapshot, MAX_TERMINAL_SNAPSHOTS)
		boundedAddToSet(retiredScopes, scopeKey, MAX_RETIRED_SCOPES)
		liveScopes.delete(scopeKey)
		return reportFromSnapshot(snapshot, scopeKey)
	} catch {
		return unavailableReport(scopeKey)
	}
}

/**
 * Drop a subject's accumulator (owner lifecycle cleanup). The accumulator is
 * DROPPED, and a subject that had observations is REMEMBERED as lost evidence
 * so a later re-admission can never present itself as a fresh, apparently
 * complete subject (R10). This is NOT the terminal retirement — a CLOSED
 * incarnation is retired by the terminal cut (R02).
 */
export function releaseContextAccountingScope(sessionId: string | undefined, incarnationId?: string): void {
	try {
		const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
		if (scopeKey.length === 0) return
		const existed = registry.delete(scopeKey)
		terminalSnapshots.delete(scopeKey)
		if (existed) {
			// C2 (D02): the loss is carried on the AUTHORITY entry, so it
			// cannot be forgotten by any bounded cache while the subject lives.
			const live = liveScopes.get(scopeKey)
			if (live !== undefined) live.lostEvidence = true
			else liveScopes.set(scopeKey, { lostEvidence: true })
		}
	} catch {
		/* isolated */
	}
}

/**
 * Whether an incarnation has ENDED (retired). Observation-only helper: a
 * retired subject is observationally closed and reports `unavailable`.
 */
export function isContextAccountingScopeRetired(sessionId: string | undefined, incarnationId?: string): boolean {
	const scopeKey = contextAccountingScopeKey(sessionId, incarnationId)
	return scopeKey.length > 0 && retiredScopes.has(scopeKey)
}
