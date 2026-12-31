/**
 * ACT-CLINEMM-CTX-01 — REQUEST-BOUND CONTEXT ACCOUNTING AND TERMINAL FOOTER.
 *
 * The host-owned, READ-ONLY context-accounting module for ONE terminal subject.
 * It reuses the incumbent completion-publication seam
 * (`SdkSessionEventCoordinator.promoteCompletionAuthorityMarker`) and produces
 * a bounded, deterministic, host-generated Markdown section attached as an
 * OPTIONAL metadata sibling of the authorized completion row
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
 */

import type { PhysicalRequestOccupancy } from "@cline/llms"
import type { ClineContextAccountingReport, ClineContextAccountingSnapshot } from "@shared/ExtensionMessage"

/** The schema version of the STRUCTURED snapshot. Bumped on any shape change. */
export const CONTEXT_ACCOUNTING_SCHEMA_VERSION = 1

/** The bounded number of scopes the registry remembers (oldest evicted). */
const MAX_SCOPES = 64
/** Bound on admitted occurrence keys a scope deduplicates against. */
const MAX_OCCURRENCE_KEYS = 4096
/** A finite, non-negative, safe integer domain bound for every numeric input. */
const MAX_SAFE = Number.MAX_SAFE_INTEGER

/** One observation of ONE logical request (or one stage of it). */
export interface ContextAccountingObservation {
	/** Correlation key naming ONE admitted occurrence within the subject scope. */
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
	/** The model identity the observation belongs to, when known. */
	readonly modelId?: string
	/** An estimated token footprint of this request's composition. */
	readonly compositionEstimateTokens?: number
}

/** A finite non-negative safe integer, or undefined when out of domain. */
function asBoundedCount(value: unknown): number | undefined {
	if (typeof value !== "number" || !Number.isFinite(value)) return undefined
	if (value < 0) return undefined
	const truncated = Math.trunc(value)
	if (truncated > MAX_SAFE) return undefined
	return truncated
}

type OccupancyReading =
	| { readonly kind: "absent" }
	| { readonly kind: "unknown" }
	| { readonly kind: "known"; readonly value: number }

/**
 * Read the incumbent CMP09 three-valued occupancy authority.
 *   - ABSENT -> no authority established; - `unknown` -> explicit DENIAL;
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

/** The mutable per-scope accumulator. Bounded; frozen once at the terminal cut. */
class ContextAccountingAccumulator {
	private readonly seenKeys = new Set<string>()
	private overflow = 0
	private logicalRequests = 0
	private observedAnything = false

	private reportedInputTotal: number | undefined
	private cacheReadTotal: number | undefined
	private cacheWriteTotal: number | undefined

	private occupancyKnownCount = 0
	private occupancyUnknownCount = 0
	private lastOccupancy: { value: number; modelId?: string; capacity?: number } | undefined
	private peakOccupancy:
		| { value: number; occurrenceKey: string; modelId?: string; capacity?: number }
		| undefined

	private lastCapacity: { value: number; modelId?: string } | undefined
	private compositionEstimate: number | undefined

	private committedCompactions = 0
	private compactionObserved = false

	private frozen = false
	private frozenSnapshot: ClineContextAccountingSnapshot | undefined

	/** Admit ONE observation. Idempotent by `occurrenceKey`. Never throws. */
	admit(observation: ContextAccountingObservation): void {
		if (this.frozen) return
		if (!observation || typeof observation.occurrenceKey !== "string") return
		const key = observation.occurrenceKey
		if (key.length === 0) return
		if (this.seenKeys.has(key)) return
		if (this.seenKeys.size >= MAX_OCCURRENCE_KEYS) {
			// The bound prevents proving idempotency for future occurrences, so
			// the scope degrades to an honest overflow instead of pretending
			// exactness. The occurrence is NOT counted (it cannot be deduped).
			this.overflow += 1
			return
		}
		this.seenKeys.add(key)
		this.observedAnything = true
		this.logicalRequests += 1

		const reported = asBoundedCount(observation.reportedInputTotal)
		if (reported !== undefined) {
			this.reportedInputTotal =
				this.reportedInputTotal === undefined ? reported : Math.max(this.reportedInputTotal, reported)
		}
		const cacheRead = asBoundedCount(observation.cacheReadTotal)
		if (cacheRead !== undefined) {
			this.cacheReadTotal = this.cacheReadTotal === undefined ? cacheRead : Math.max(this.cacheReadTotal, cacheRead)
		}
		const cacheWrite = asBoundedCount(observation.cacheWriteTotal)
		if (cacheWrite !== undefined) {
			this.cacheWriteTotal =
				this.cacheWriteTotal === undefined ? cacheWrite : Math.max(this.cacheWriteTotal, cacheWrite)
		}

		const capacity = asBoundedCount(observation.effectiveCapacity)
		const usableCapacity = capacity !== undefined && capacity > 0 ? capacity : undefined
		if (usableCapacity !== undefined) {
			this.lastCapacity = {
				value: usableCapacity,
				...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
			}
		}

		const composition = asBoundedCount(observation.compositionEstimateTokens)
		if (composition !== undefined) {
			this.compositionEstimate =
				this.compositionEstimate === undefined ? composition : Math.max(this.compositionEstimate, composition)
		}

		const reading = readOccupancyAuthority(observation.requestOccupancy)
		if (reading.kind === "known") {
			this.occupancyKnownCount += 1
			this.lastOccupancy = {
				value: reading.value,
				...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
				...(usableCapacity !== undefined ? { capacity: usableCapacity } : {}),
			}
			if (this.peakOccupancy === undefined || reading.value > this.peakOccupancy.value) {
				this.peakOccupancy = {
					value: reading.value,
					occurrenceKey: key,
					...(observation.modelId !== undefined ? { modelId: observation.modelId } : {}),
					...(usableCapacity !== undefined ? { capacity: usableCapacity } : {}),
				}
			}
		} else if (reading.kind === "unknown") {
			this.occupancyUnknownCount += 1
		}
	}

	/** Record ONE committed compaction from a real lifecycle event. */
	recordCommittedCompaction(): void {
		if (this.frozen) return
		this.observedAnything = true
		this.compactionObserved = true
		this.committedCompactions += 1
	}

	/** Freeze the projection ONCE. A late event can no longer change it. */
	freeze(): ClineContextAccountingSnapshot {
		if (this.frozenSnapshot === undefined) {
			this.frozen = true
			this.frozenSnapshot = this.project()
		}
		return this.frozenSnapshot
	}

	private project(): ClineContextAccountingSnapshot {
		const hasReportedInput = this.reportedInputTotal !== undefined
		const occupancyCoverage: "available" | "partial" | "unavailable" =
			this.occupancyKnownCount === 0 ? "unavailable" : this.occupancyUnknownCount === 0 ? "available" : "partial"
		const capacityCoverage: "available" | "unavailable" =
			this.lastCapacity !== undefined ? "available" : "unavailable"
		const compositionCoverage: "available" | "unavailable" =
			this.compositionEstimate !== undefined ? "available" : "unavailable"

		// Overall coverage: COMPLETE only when reported-input, occupancy AND
		// capacity planes are all fully available; PARTIAL when something was
		// observed but incompletely; UNAVAILABLE when nothing was observed.
		let coverage: "complete" | "partial" | "unavailable"
		if (!this.observedAnything) {
			coverage = "unavailable"
		} else if (hasReportedInput && occupancyCoverage === "available" && capacityCoverage === "available") {
			coverage = "complete"
		} else {
			coverage = "partial"
		}

		return {
			schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
			scopeId: "",
			coverage,
			overflow: this.overflow,
			logicalRequests: this.logicalRequests,
			reportedInput: {
				coverage: hasReportedInput ? "available" : "unavailable",
				inclusiveTotal: this.reportedInputTotal ?? null,
				cacheReadTotal: this.cacheReadTotal ?? null,
				cacheWriteTotal: this.cacheWriteTotal ?? null,
			},
			occupancy: {
				coverage: occupancyCoverage,
				lastValue: this.lastOccupancy?.value ?? null,
				lastModelId: this.lastOccupancy?.modelId ?? null,
				lastCapacity: this.lastOccupancy?.capacity ?? null,
				peakValue: this.peakOccupancy?.value ?? null,
				peakRequestIdentity: this.peakOccupancy?.occurrenceKey ?? null,
				peakModelId: this.peakOccupancy?.modelId ?? null,
				peakCapacity: this.peakOccupancy?.capacity ?? null,
				knownObservations: this.occupancyKnownCount,
				unknownObservations: this.occupancyUnknownCount,
			},
			capacity: {
				coverage: capacityCoverage,
				value: this.lastCapacity?.value ?? null,
				modelId: this.lastCapacity?.modelId ?? null,
			},
			composition: {
				coverage: compositionCoverage,
				estimateTokens: this.compositionEstimate ?? null,
			},
			compaction: {
				coverage: "available",
				committedCount: this.committedCompactions,
			},
		}
	}
}

/**
 * The bounded per-session registry of accumulators.
 *
 * PER-SCOPE accumulators (bounded in scope count, oldest evicted), NOT a
 * cross-session counter: an event for one scope can never touch another
 * scope's accumulator and an eviction never merges two scopes.
 */
const registry = new Map<string, ContextAccountingAccumulator>()

function accumulatorFor(scopeId: string): ContextAccountingAccumulator {
	let accumulator = registry.get(scopeId)
	if (!accumulator) {
		if (registry.size >= MAX_SCOPES) {
			const oldest = registry.keys().next().value
			if (oldest !== undefined) registry.delete(oldest)
		}
		accumulator = new ContextAccountingAccumulator()
		registry.set(scopeId, accumulator)
	}
	return accumulator
}

/**
 * Record ONE request-bound context observation for a session scope. READ-ONLY:
 * every fault is isolated, a blank scope/malformed observation is ignored
 * (never fabricated) and an already-admitted occurrence is idempotent.
 */
export function recordContextAccountingObservation(
	sessionId: string | undefined,
	observation: ContextAccountingObservation,
): void {
	try {
		if (typeof sessionId !== "string") return
		const scope = sessionId.trim()
		if (scope.length === 0) return
		accumulatorFor(scope).admit(observation)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * Record ONE committed compaction for a session scope from a REAL lifecycle
 * event. Never inferred from a falling estimate.
 */
export function recordContextAccountingCompaction(sessionId: string | undefined): void {
	try {
		if (typeof sessionId !== "string") return
		const scope = sessionId.trim()
		if (scope.length === 0) return
		accumulatorFor(scope).recordCommittedCompaction()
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
 * Deterministic occupancy percentage from a value/capacity pair, without
 * overflow: the integer percentage is floored and NEVER clamped, so an
 * over-window input reports its real overflow (>100) rather than a silent cap.
 */
export function occupancyPercentage(value: number, capacity: number): number {
	if (!Number.isFinite(value) || !Number.isFinite(capacity) || capacity <= 0) return 0
	return Math.floor((value * 100) / capacity)
}

/** Render the fixed-width ASCII bar. Overflow is shown by marker, not clamped. */
export function renderBar(percentage: number, value: number, capacity: number): string {
	const over = value > capacity
	const filled = Math.max(0, Math.min(BAR_WIDTH, Math.round((Math.max(0, Math.min(100, percentage)) / 100) * BAR_WIDTH)))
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
	const lastOccupancy = snapshot.occupancy.lastValue
	const peakOccupancy = snapshot.occupancy.peakValue

	if (snapshot.capacity.coverage === "available" && capacity !== null) {
		lines.push(`- window (effective capacity): ${formatCount(capacity)}`)
	} else {
		lines.push("- window (effective capacity): unavailable")
	}

	if (snapshot.occupancy.coverage !== "unavailable" && lastOccupancy !== null) {
		const lastCapacity = snapshot.occupancy.lastCapacity
		if (lastCapacity !== null && lastCapacity > 0) {
			const pct = occupancyPercentage(lastOccupancy, lastCapacity)
			lines.push(`- last observed occupancy: ${formatCount(lastOccupancy)} (${pct}%) | ${renderBar(pct, lastOccupancy, lastCapacity)}`)
		} else {
			lines.push(`- last observed occupancy: ${formatCount(lastOccupancy)} (capacity unknown; no percentage)`)
		}
	} else {
		lines.push("- last observed occupancy: unavailable")
	}

	if (snapshot.occupancy.coverage !== "unavailable" && peakOccupancy !== null) {
		const peakCapacity = snapshot.occupancy.peakCapacity
		const label = snapshot.occupancy.coverage === "available" ? "complete coverage" : "partial coverage"
		if (peakCapacity !== null && peakCapacity > 0) {
			const pct = occupancyPercentage(peakOccupancy, peakCapacity)
			lines.push(`- peak observed occupancy: ${formatCount(peakOccupancy)} (${pct}%), ${label}`)
		} else {
			lines.push(`- peak observed occupancy: ${formatCount(peakOccupancy)} (capacity unknown), ${label}`)
		}
	} else {
		lines.push("- peak observed occupancy: unavailable")
	}

	lines.push(`- logical requests: ${snapshot.logicalRequests}`)
	if (snapshot.reportedInput.coverage === "available" && snapshot.reportedInput.inclusiveTotal !== null) {
		lines.push(`- reported input total (inclusive): ${formatCount(snapshot.reportedInput.inclusiveTotal)}`)
	} else {
		lines.push("- reported input total (inclusive): unavailable")
	}
	lines.push(`- committed compactions: ${snapshot.compaction.committedCount}`)
	if (snapshot.composition.coverage === "available" && snapshot.composition.estimateTokens !== null) {
		lines.push(`- composition estimate (separate plane): ${formatCount(snapshot.composition.estimateTokens)}`)
	} else {
		lines.push("- composition estimate (separate plane): unavailable")
	}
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
		reportedInput: { coverage: "unavailable", inclusiveTotal: null, cacheReadTotal: null, cacheWriteTotal: null },
		occupancy: {
			coverage: "unavailable",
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
		compaction: { coverage: "unavailable", committedCount: 0 },
	}
	return {
		markdown: renderContextAccountingSection(snapshot),
		schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
		scopeId,
		coverage: "unavailable",
		snapshot,
	}
}

/** Stamp the authoritative scope id into a snapshot copy. */
function withScopeId(snapshot: ClineContextAccountingSnapshot, scopeId: string): ClineContextAccountingSnapshot {
	return { ...snapshot, scopeId }
}

/**
 * Resolve the host-owned context-accounting report for a session scope WITHOUT
 * consuming it. NEVER throws. An absent scope yields the explicit `unavailable`
 * report (never zero); an opened scope yields its current projection.
 */
export function resolveContextAccountingReportForSession(sessionId: string | undefined): ClineContextAccountingReport {
	const scope = typeof sessionId === "string" ? sessionId.trim() : ""
	if (scope.length === 0) return unavailableReport("")
	try {
		const accumulator = registry.get(scope)
		if (!accumulator) return unavailableReport(scope)
		const snapshot = withScopeId(accumulator.freeze(), scope)
		return {
			markdown: renderContextAccountingSection(snapshot),
			schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
			scopeId: scope,
			coverage: snapshot.coverage,
			snapshot,
		}
	} catch {
		return unavailableReport(scope)
	}
}

/**
 * The HOST-OWNED TERMINAL CUT.
 *
 * Called ONCE at the incumbent authorized terminal publication. It freezes the
 * scope's snapshot ONCE (`accumulator.freeze()`): a late event can neither
 * change the emitted receipt nor reopen the scope. The scope is then RELEASED
 * so the bounded registry does not accumulate tombstones. NEVER throws, NEVER
 * awaits, performs no I/O. Returns the same optional carrier the resolver does.
 */
export function cutHostContextAccountingReportForSession(sessionId: string | undefined): ClineContextAccountingReport {
	const scope = typeof sessionId === "string" ? sessionId.trim() : ""
	if (scope.length === 0) return unavailableReport("")
	try {
		const accumulator = registry.get(scope)
		if (!accumulator) return unavailableReport(scope)
		const snapshot = withScopeId(accumulator.freeze(), scope)
		registry.delete(scope)
		return {
			markdown: renderContextAccountingSection(snapshot),
			schemaVersion: CONTEXT_ACCOUNTING_SCHEMA_VERSION,
			scopeId: scope,
			coverage: snapshot.coverage,
			snapshot,
		}
	} catch {
		return unavailableReport(scope)
	}
}

/** Drop a session's accumulator (owner lifecycle cleanup). */
export function releaseContextAccountingScope(sessionId: string | undefined): void {
	try {
		if (typeof sessionId === "string" && sessionId.trim().length > 0) registry.delete(sessionId.trim())
	} catch {
		/* isolated */
	}
}

