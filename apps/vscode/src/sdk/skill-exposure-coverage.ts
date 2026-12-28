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

interface ScopeCoverage {
	/** Routes the host declared APPLICABLE for this scope. */
	required: Set<SkillExposureRoute>
	/** Routes for which an observer was ACTUALLY attached for this scope. */
	attached: Set<SkillExposureRoute>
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
	const created: ScopeCoverage = { required: new Set(), attached: new Set() }
	coverage.set(sessionId, created)
	return created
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
 * `windowComplete` is true ONLY when the host declared at least one applicable
 * route AND every applicable route carries attachment evidence. Otherwise the
 * missing routes are named so the cut stays honestly `unavailable`.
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
} {
	try {
		const scope = boundedKey(sessionId)
		if (!scope) return { windowComplete: false, missingRoutes: [], applicableRoutes: [], attachedRoutes: [] }
		const record = scopeFor(scope)
		if (!record || record.required.size === 0) {
			return { windowComplete: false, missingRoutes: [], applicableRoutes: [], attachedRoutes: [] }
		}
		const missing: string[] = []
		for (const route of record.required) {
			if (!record.attached.has(route)) missing.push(route)
		}
		const sortRoutes = (routes: Iterable<SkillExposureRoute>): string[] =>
			[...routes].map((route) => String(route)).sort((left, right) => left.localeCompare(right))
		return {
			windowComplete: missing.length === 0,
			missingRoutes: missing.sort((left, right) => left.localeCompare(right)),
			applicableRoutes: sortRoutes(record.required),
			attachedRoutes: sortRoutes(record.attached),
		}
	} catch {
		return { windowComplete: false, missingRoutes: [], applicableRoutes: [], attachedRoutes: [] }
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
