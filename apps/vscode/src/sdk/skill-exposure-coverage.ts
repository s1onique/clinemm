/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the HOST-OWNED ROUTE-COVERAGE AUTHORITY.
 *
 * The terminal cut may publish a COMPLETE skill-exposure window (including a
 * known-empty one) only when the host can prove that EVERY applicable skill
 * route was actually observed for that scope. This module is that proof, and it
 * is the ONLY thing that can make `windowComplete` true.
 *
 * INVARIANTS (all load-bearing):
 *
 *   - Coverage is DERIVED from positive attachment evidence, never assumed. A
 *     scope with no declared route set, or with a required route that carries
 *     no attachment record, is NOT complete.
 *   - An attachment record is only produced by the host code that really
 *     supplied an observer to that route for that scope. Declaring a route
 *     "covered" without an observer would fabricate a known-empty window.
 *   - It NEVER throws, NEVER awaits, performs no I/O, and is bounded in the
 *     number of scopes it remembers. It cannot change any task outcome.
 */
import type { SkillExposureRoute } from "@cline/core"

/** The bounded number of scopes the authority remembers. */
const MAX_COVERAGE_SCOPES = 64
/** The bounded number of routes remembered per scope. */
const MAX_ROUTES_PER_SCOPE = 8

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — the METRICS whose observation coverage is
 * judged PER ROUTE.
 *
 * Attachment of an observer to a route is NOT evidence that every metric of
 * that route was OBSERVED: a route can have a perfectly attached observer and
 * still have no way to measure one of its metrics (the trusted-user route has
 * no user-message handoff provenance, so its SUBMITTED EXPOSURE is
 * unobservable in V1). The metrics are therefore tracked separately.
 */
export type SkillExposureMetric = "discovery" | "invocation" | "load" | "submitted-exposure"

/** The closed metric set, for deterministic iteration. */
export const SKILL_EXPOSURE_METRICS: readonly SkillExposureMetric[] = ["discovery", "invocation", "load", "submitted-exposure"]

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — the discriminated per-(route, metric) coverage
 * vocabulary. `EXACT` is the only state that supports an exact count; an
 * exactly-measured zero requires `EXACT`.
 */
export type SkillExposureMetricCoverageState = "EXACT" | "OBSERVED_LOWER_BOUND" | "UNAVAILABLE" | "DISABLED"

/** Bounded reason codes explaining a non-EXACT metric coverage. */
export type SkillExposureMetricReasonCode =
	| "OBSERVED_COMPLETE"
	| "ROUTE_OBSERVER_NOT_ATTACHED"
	| "ROUTE_OBSERVER_POSITIVELY_DISABLED"
	| "NO_USER_MESSAGE_HANDOFF_PROVENANCE"
	| "SUBMISSION_DIGEST_LOSS"
	| "SUBMISSION_TOOL_RESULT_UNDIGESTED"
	/**
	 * ACT-CLINEMM-MPS-05 (R01): the route's observer is attached but NO positive
	 * discovery snapshot was ever observed for THAT route. Observer attachment
	 * is not evidence the catalogue was observed, so the discovery metric is
	 * UNAVAILABLE (unknown) rather than a fabricated exact zero.
	 */
	| "DISCOVERY_NOT_OBSERVED"
	/**
	 * ACT-CLINEMM-MPS-05-C1 (R02/R03): a positive discovery observation was
	 * accepted for this route, but the producer/collector BOUND omitted some
	 * part of the effective catalogue (capacity truncation, rejected oversized
	 * identity, or an over-budget producer traversal). The retained count is a
	 * valid deduped LOWER BOUND — never exact and never an implied known-empty.
	 */
	| "DISCOVERY_OBSERVATION_OMITTED"
	/**
	 * ACT-CLINEMM-MPS-05-C1-C2 (R04): a discovery observation for this route
	 * was attributable but INVALID/missed — the collector positively rejected a
	 * malformed snapshot for THIS scope. Any retained valid identities are a
	 * LOWER BOUND only: a later valid snapshot can never restore exact union
	 * coverage after a missed attributable observation.
	 */
	| "DISCOVERY_OBSERVATION_LOST"

/** One bounded per-(route, metric) coverage row. */
export interface SkillExposureMetricCoverageRow {
	readonly route: string
	readonly metric: SkillExposureMetric
	readonly coverage: SkillExposureMetricCoverageState
	readonly reason: SkillExposureMetricReasonCode
}

interface ScopeCoverage {
	/** Routes the host declared APPLICABLE for this scope. */
	required: Set<SkillExposureRoute>
	/** Routes for which an observer was ACTUALLY attached for this scope. */
	attached: Set<SkillExposureRoute>
	/** `${route}\u0000${metric}` keys positively DISABLED for this scope. */
	disabledMetrics: Set<string>
	/** `${route}\u0000${metric}` → the bounded reason its count is a LOWER BOUND. */
	lossReasons: Map<string, SkillExposureMetricReasonCode>
	/**
	 * ACT-CLINEMM-MPS-05 (R01): routes for which a POSITIVE discovery snapshot
	 * was actually observed. Attachment alone is NOT discovery evidence, so the
	 * discovery metric is EXACT only when its route appears here.
	 */
	discoveryObserved: Set<SkillExposureRoute>
}

const coverage = new Map<string, ScopeCoverage>()

function scopeFor(sessionId: string): ScopeCoverage | undefined {
	return coverage.get(sessionId)
}

function ensureScope(sessionId: string): ScopeCoverage {
	const existing = coverage.get(sessionId)
	if (existing) return existing
	if (coverage.size >= MAX_COVERAGE_SCOPES) {
		const oldest = coverage.keys().next().value
		if (oldest !== undefined) coverage.delete(oldest)
	}
	const created: ScopeCoverage = {
		required: new Set(),
		attached: new Set(),
		disabledMetrics: new Set(),
		lossReasons: new Map(),
		discoveryObserved: new Set(),
	}
	coverage.set(sessionId, created)
	return created
}

/** The closed set of real routes; a malformed route is never credited. */
const SKILL_EXPOSURE_ROUTE_SET: ReadonlySet<string> = new Set(["direct", "hub", "user-expansion"])

/**
 * ACT-CLINEMM-MPS-05-C1 (R01): a route value is only a real route if it is one
 * of the closed route set. A missing/malformed route can never be credited as
 * a positive discovery observation.
 */
export function isSkillExposureRoute(value: unknown): value is SkillExposureRoute {
	return typeof value === "string" && SKILL_EXPOSURE_ROUTE_SET.has(value)
}

/** The bounded `${route}${metric}` key used by the loss/disabled sets. */
function metricKey(route: string, metric: SkillExposureMetric): string {
	return `${route}\u0000${metric}`
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — record that ONE (route, metric) count is no
 * longer EXACT because observation was LOST (a capped submission, an undigested
 * tool result or an evicted lineage). The metric becomes an OBSERVED LOWER
 * BOUND with the bounded reason; a later exact observation can never restore
 * exactness for that scope.
 *
 * Failure-isolated and bounded: it never throws and never grows an unbounded
 * collection.
 */
export function recordSkillExposureMetricLoss(
	sessionId: string | undefined,
	route: SkillExposureRoute,
	metric: SkillExposureMetric,
	reason: SkillExposureMetricReasonCode,
): void {
	try {
		const scope = boundedKey(sessionId)
		if (!scope || typeof route !== "string") return
		const record = ensureScope(scope)
		// A bounded map: the key space is route × metric (already bounded).
		if (record.lossReasons.size >= MAX_ROUTES_PER_SCOPE * SKILL_EXPOSURE_METRICS.length) {
			const key = metricKey(route, metric)
			if (!record.lossReasons.has(key)) return
		}
		record.lossReasons.set(metricKey(route, metric), reason)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * ACT-CLINEMM-MPS-05 (R01) — record that a POSITIVE discovery snapshot for one
 * route was actually observed. Only the caller that really observed the
 * effective catalogue for that route calls this; attachment alone is never
 * discovery evidence.
 */
export function recordSkillExposureDiscoveryObserved(sessionId: string | undefined, route: SkillExposureRoute): void {
	try {
		const scope = boundedKey(sessionId)
		if (!scope || !isSkillExposureRoute(route)) return
		const record = ensureScope(scope)
		record.discoveryObserved.add(route)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — positively DISABLE one (route, metric) for a
 * scope. Distinct from UNAVAILABLE: a disabled metric was switched off on
 * purpose, an unavailable one simply cannot be observed.
 */
export function disableSkillExposureMetric(
	sessionId: string | undefined,
	route: SkillExposureRoute,
	metric: SkillExposureMetric,
): void {
	try {
		const scope = boundedKey(sessionId)
		if (!scope || typeof route !== "string") return
		const record = ensureScope(scope)
		if (record.disabledMetrics.size >= MAX_ROUTES_PER_SCOPE * SKILL_EXPOSURE_METRICS.length) {
			const key = metricKey(route, metric)
			if (!record.disabledMetrics.has(key)) return
		}
		record.disabledMetrics.add(metricKey(route, metric))
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — the trusted-user route has NO user-message
 * handoff provenance, so its SUBMITTED EXPOSURE metric can never be observed in
 * V1. This is a structural fact about the route, never an inference.
 */
function isMetricStructurallyUnobservable(route: string, metric: SkillExposureMetric): boolean {
	return route === "user-expansion" && metric === "submitted-exposure"
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — the per-(route, metric) observation coverage of
 * one scope, deterministic and bounded.
 *
 * A route that was never attached contributes UNAVAILABLE rows (never EXACT),
 * and a structurally unobservable metric is UNAVAILABLE with its explicit
 * reason even when the route is perfectly attached.
 */
function metricCoverageRows(record: ScopeCoverage): SkillExposureMetricCoverageRow[] {
	const rows: SkillExposureMetricCoverageRow[] = []
	const routes = [...record.required].map((route) => String(route)).sort((left, right) => left.localeCompare(right))
	for (const route of routes) {
		const attached = record.attached.has(route as SkillExposureRoute)
		for (const metric of SKILL_EXPOSURE_METRICS) {
			const key = metricKey(route, metric)
			if (record.disabledMetrics.has(key)) {
				rows.push({
					route,
					metric,
					coverage: "DISABLED",
					reason: "ROUTE_OBSERVER_POSITIVELY_DISABLED",
				})
				continue
			}
			if (!attached) {
				rows.push({ route, metric, coverage: "UNAVAILABLE", reason: "ROUTE_OBSERVER_NOT_ATTACHED" })
				continue
			}
			if (isMetricStructurallyUnobservable(route, metric)) {
				rows.push({ route, metric, coverage: "UNAVAILABLE", reason: "NO_USER_MESSAGE_HANDOFF_PROVENANCE" })
				continue
			}
			// ACT-CLINEMM-MPS-05 (R01): discovery EXACT requires a POSITIVE
			// discovery snapshot for THIS route. Attachment (or a snapshot of
			// another route) is not evidence the route's catalogue was observed,
			// so an unobserved discovery route stays explicitly UNAVAILABLE.
			if (metric === "discovery" && !record.discoveryObserved.has(route as SkillExposureRoute)) {
				rows.push({ route, metric, coverage: "UNAVAILABLE", reason: "DISCOVERY_NOT_OBSERVED" })
				continue
			}
			const loss = record.lossReasons.get(key)
			if (loss) {
				rows.push({ route, metric, coverage: "OBSERVED_LOWER_BOUND", reason: loss })
				continue
			}
			rows.push({ route, metric, coverage: "EXACT", reason: "OBSERVED_COMPLETE" })
		}
	}
	return rows
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — the per-(route, metric) coverage of one scope,
 * as a bounded deterministic list. Never throws.
 */
export function skillExposureMetricCoverage(sessionId: string | undefined): ReadonlyArray<SkillExposureMetricCoverageRow> {
	try {
		const scope = boundedKey(sessionId)
		if (!scope) return []
		const record = scopeFor(scope)
		if (!record || record.required.size === 0) return []
		return metricCoverageRows(record)
	} catch {
		return []
	}
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — whether ANY (route, metric) of this scope was
 * OBSERVED well enough to publish an observed SUBSET (EXACT or a valid lower
 * bound). This is what lets a useful direct measurement survive when another
 * applicable metric is structurally unavailable.
 */
export function skillExposureObservedSubsetAvailable(sessionId: string | undefined): boolean {
	try {
		const rows = skillExposureMetricCoverage(sessionId)
		return rows.some((row) => row.coverage === "EXACT" || row.coverage === "OBSERVED_LOWER_BOUND")
	} catch {
		return false
	}
}

function boundedKey(sessionId: unknown): string | undefined {
	if (typeof sessionId !== "string") return undefined
	const trimmed = sessionId.trim()
	return trimmed.length > 0 ? trimmed : undefined
}

/**
 * The host declares the routes that are APPLICABLE to one scope.
 *
 * This is a declaration of scope, not of coverage: declaring a route never
 * makes the window complete.
 */
export function declareSkillExposureRoutes(sessionId: string, routes: ReadonlyArray<SkillExposureRoute>): void {
	try {
		const scope = boundedKey(sessionId)
		if (!scope) return
		const record = ensureScope(scope)
		for (const route of routes ?? []) {
			if (typeof route !== "string") continue
			if (record.required.size >= MAX_ROUTES_PER_SCOPE) break
			record.required.add(route)
		}
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * The host records POSITIVE evidence that an observer was attached to one route
 * for one scope. Called ONLY by the composition that really attaches it.
 */
export function recordSkillExposureRouteAttached(sessionId: string, route: SkillExposureRoute): void {
	try {
		const scope = boundedKey(sessionId)
		if (!scope || typeof route !== "string") return
		const record = ensureScope(scope)
		if (record.attached.size >= MAX_ROUTES_PER_SCOPE && !record.attached.has(route)) return
		record.attached.add(route)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * The window-completeness fact for the terminal cut.
 *
 * ACT-CLINEMM-MPS-04-C5 (W1a) — COMPLETENESS IS NO LONGER DERIVED FROM
 * ATTACHMENT ALONE. `windowComplete` is true ONLY when the host declared at
 * least one applicable route AND EVERY applicable (route, metric) pair is
 * `EXACT`. A perfectly attached route whose `submitted-exposure` metric is
 * structurally unobservable (the trusted-user route in V1) therefore keeps the
 * window from ever claiming a complete all-route exposure.
 *
 * `observedWindowExact` is the narrower, honest fact the cut may use to decide
 * whether the scope's OBSERVABLE window was fully covered (every applicable
 * route attached, and no observable metric lost). It never claims the aggregate
 * exposure is exact — it only says the observable window was observed. The
 * report labels the resulting subset accordingly.
 */
export function skillExposureWindowFacts(sessionId: string | undefined): {
	readonly windowComplete: boolean
	readonly missingRoutes: ReadonlyArray<string>
	/**
	 * ACT-CLINEMM-MPS-04-C4 (R2): the routes the host DECLARED applicable for
	 * this scope, so the receipt can record its own route coverage instead of
	 * leaving a consumer to infer it. Empty when no scope/route set exists.
	 */
	readonly applicableRoutes: ReadonlyArray<string>
	/** ACT-CLINEMM-MPS-04-C4 (R2): the routes with positive attachment evidence. */
	readonly attachedRoutes: ReadonlyArray<string>
	/** ACT-CLINEMM-MPS-04-C5 (W1a): the per-(route, metric) coverage rows. */
	readonly metricCoverage: ReadonlyArray<SkillExposureMetricCoverageRow>
	/** ACT-CLINEMM-MPS-04-C5 (W1a): some route/metric was actually observed. */
	readonly observedSubsetAvailable: boolean
	/** ACT-CLINEMM-MPS-04-C5 (W1a): the OBSERVABLE window was fully covered. */
	readonly observedWindowExact: boolean
} {
	const empty = {
		windowComplete: false,
		missingRoutes: [] as ReadonlyArray<string>,
		applicableRoutes: [] as ReadonlyArray<string>,
		attachedRoutes: [] as ReadonlyArray<string>,
		metricCoverage: [] as ReadonlyArray<SkillExposureMetricCoverageRow>,
		observedSubsetAvailable: false,
		observedWindowExact: false,
	}
	try {
		const scope = boundedKey(sessionId)
		if (!scope) return empty
		const record = scopeFor(scope)
		if (!record || record.required.size === 0) return empty
		const missing: string[] = []
		for (const route of record.required) {
			if (!record.attached.has(route)) missing.push(route)
		}
		const sortRoutes = (routes: Iterable<SkillExposureRoute>): string[] =>
			[...routes].map((route) => String(route)).sort((left, right) => left.localeCompare(right))
		const metricCoverage = metricCoverageRows(record)
		// GLOBAL EXACT: every applicable (route, metric) is EXACT.
		const windowComplete = metricCoverage.length > 0 && metricCoverage.every((row) => row.coverage === "EXACT")
		// OBSERVABLE WINDOW: every applicable route attached, and no observable
		// metric was lost or disabled (a structurally unobservable metric does
		// not, by itself, degrade the observed window).
		const observedWindowExact =
			missing.length === 0 &&
			metricCoverage.every(
				(row) =>
					row.coverage === "EXACT" ||
					(row.coverage === "UNAVAILABLE" && row.reason === "NO_USER_MESSAGE_HANDOFF_PROVENANCE"),
			)
		const observedSubsetAvailable = metricCoverage.some(
			(row) => row.coverage === "EXACT" || row.coverage === "OBSERVED_LOWER_BOUND",
		)
		return {
			windowComplete,
			missingRoutes: missing.sort((left, right) => left.localeCompare(right)),
			applicableRoutes: sortRoutes(record.required),
			attachedRoutes: sortRoutes(record.attached),
			metricCoverage,
			observedSubsetAvailable,
			observedWindowExact,
		}
	} catch {
		return empty
	}
}

/** Release one scope's coverage facts (called with the accumulator release). */
export function releaseSkillExposureCoverage(sessionId: string | undefined): void {
	try {
		const scope = boundedKey(sessionId)
		if (scope) coverage.delete(scope)
	} catch {
		/* isolated */
	}
}
