/**
 * ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01
 *
 * The EXTENSION-side, host-owned skill-exposure report.
 *
 * It reads a session-keyed, capacity-bounded registry of skill-exposure
 * accumulators and projects ONE deterministic, bounded section onto the task
 * completion report as an INDEPENDENT OPTIONAL sibling of the ledger telemetry.
 *
 * INVARIANTS (all load-bearing):
 *
 *   - It NEVER throws: every observer/hashing/projection fault is isolated, so a
 *     broken observer can never change a task's outcome.
 *   - It NEVER blocks, gates, delays, retries or awaits anything: reading the
 *     registry is synchronous and pure, and the terminal cut does no network,
 *     disk or model work.
 *   - An unobserved scope is NOT zero: with no accumulator it reports an
 *     explicit `unavailable` coverage that says so.
 *   - It does not mutate the completion row's identity, outcome or text; it
 *     only adds the optional `skillExposureReport` field.
 */
import {
	renderSkillExposureSection,
	SKILL_EXPOSURE_SCHEMA_VERSION,
	SkillExposureRegistry,
	type SkillExposureRoute,
	type SkillExposureSnapshot,
	type SkillInvocationObserver,
	type SkillMaterialVersion,
} from "@cline/core"
import type {
	ClineSkillExposureMetricCoverageRow,
	ClineSkillExposureReport,
	ClineSkillExposureRouteCoverage,
	ClineSkillExposureVersionRow,
} from "@shared/ExtensionMessage"
import {
	declareSkillExposureRoutes,
	isSkillExposureRoute,
	recordSkillExposureDiscoveryObserved,
	recordSkillExposureMetricLoss,
	recordSkillExposureRouteAttached,
	releaseSkillExposureCoverage,
	skillExposureWindowFacts,
} from "./skill-exposure-coverage"

/**
 * The per-session, bounded registry. It is a registry of PER-SCOPE
 * accumulators (bounded in the number of scopes it remembers), NOT a
 * cross-session counter: an event for one scope can never touch another scope's
 * accumulator and an eviction never merges two scopes.
 */
const registry = new SkillExposureRegistry()

/**
 * ACT-CLINEMM-MPS-04-C3 (I2) — the bounded DELIVERY LINEAGE.
 *
 * A load proves material was CONSTRUCTED. Exposure needs the SAME material
 * proven present at the provider handoff, so a load records the digest of the
 * EXACT delivered material bytes under its bare tool-call identity, and a
 * submission-time tool result is matched against it BY DIGEST (never by
 * length, never by position, never by chronology).
 *
 * Per-session and capacity-bounded; no cross-session lookup is possible.
 */
interface DeliveredMaterial {
	readonly version: SkillMaterialVersion
	readonly materialDigest?: string
}

const MAX_LINEAGE_SCOPES = 64
const MAX_LINEAGE_ENTRIES = 512
const deliveryLineage = new Map<string, Map<string, DeliveredMaterial>>()

/** The BARE tool-call id from a scoped occurrence key (`<scope>\0<toolCallId>`). */
function bareToolCallId(loadId: string | undefined): string | undefined {
	if (typeof loadId !== "string" || loadId.length === 0) return undefined
	const separator = loadId.lastIndexOf("\u0000")
	const bare = separator >= 0 ? loadId.slice(separator + 1) : loadId
	return bare.length > 0 ? bare : undefined
}

function lineageScope(sessionId: string): Map<string, DeliveredMaterial> {
	let scope = deliveryLineage.get(sessionId)
	if (!scope) {
		if (deliveryLineage.size >= MAX_LINEAGE_SCOPES) {
			const oldest = deliveryLineage.keys().next().value
			if (oldest !== undefined) deliveryLineage.delete(oldest)
		}
		scope = new Map()
		deliveryLineage.set(sessionId, scope)
	}
	return scope
}

/**
 * ACT-CLINEMM-MPS-04-C5 (W1a) — a CHECKED, BOUNDED loss count.
 *
 * The runtime reports how many tool-result digests were truncated or left
 * undigested. Only a finite non-negative integer within the declared ceiling is
 * accepted; anything else (NaN, a float, a negative number, a string, an
 * oversized value) is clamped to 0 so a malformed observation can neither
 * inflate a metric nor throw.
 */
const MAX_SUBMISSION_RESULTS = 64
const MAX_LOSS_COUNT = 1_000_000_000

function boundedLossCount(value: unknown): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return 0
	if (value <= 0) return 0
	const truncated = Math.trunc(value)
	return truncated > MAX_LOSS_COUNT ? MAX_LOSS_COUNT : truncated
}

/**
 * Feed a discovery snapshot into a session's accumulator (scope-checked).
 *
 * ACT-CLINEMM-MPS-05 (R01): a discovery snapshot that carries the effective
 * catalogue buckets is POSITIVE discovery evidence for the route(s) whose
 * catalogue it observed. When `route` is named only THAT route is credited
 * (the production `observedDiscovery` observer always names its route); the
 * legacy no-route call supplies BOTH buckets, so both applicable routes were
 * observed. An ABSENT snapshot never reaches here, so it can never credit a
 * route — attachment alone is not discovery evidence.
 */
function creditDiscoveryRoute(
	sessionId: string,
	route: unknown,
	outcome: { readonly accepted: boolean; readonly invalid?: boolean; readonly omitted: boolean },
): void {
	// ACT-CLINEMM-MPS-05-C1 (R01): a route is credited ONLY for a REAL route.
	// A malformed/foreign route is not evidence for any route, so it is never
	// credited AND never charged with a discovery loss.
	if (!isSkillExposureRoute(route)) return
	// ACT-CLINEMM-MPS-05-C1-C2 (R04): an ATTRIBUTABLE invalid discovery
	// observation — the collector's own `invalid` verdict, i.e. a malformed
	// snapshot positively rejected for THIS scope (never a disabled, frozen,
	// foreign-scope or malformed-route rejection) — is conserved as LOSS of
	// THIS route's discovery metric in its live window, whether or not an
	// earlier positive snapshot exists. A later valid snapshot can establish a
	// known observed subset but can never restore exact union coverage after a
	// missed attributable observation.
	if (outcome.invalid === true) {
		recordSkillExposureMetricLoss(sessionId, route, "discovery", "DISCOVERY_OBSERVATION_LOST")
	}
	// ACT-CLINEMM-MPS-05-C1 (R01/R02): a route is credited ONLY when the
	// collector ACCEPTED a validated positive observation for a REAL route.
	// A malformed snapshot credits nothing (stays unknown), and an accepted
	// observation whose producer/collector BOUND omitted part of the catalogue
	// downgrades the discovery metric to an explicit LOWER BOUND — never exact.
	if (!outcome.accepted) return
	recordSkillExposureDiscoveryObserved(sessionId, route)
	if (outcome.omitted) {
		recordSkillExposureMetricLoss(sessionId, route, "discovery", "DISCOVERY_OBSERVATION_OMITTED")
	}
}

export function recordSkillExposureDiscovery(
	sessionId: string,
	snapshot: { readonly modelAddressable: ReadonlyArray<string>; readonly userOnly: ReadonlyArray<string> },
	route?: SkillExposureRoute,
): void {
	try {
		if (typeof sessionId !== "string" || sessionId.length === 0) return
		const outcome = registry.accumulatorFor(sessionId).recordDiscovery({
			scopeId: sessionId,
			modelAddressable: snapshot?.modelAddressable,
			userOnly: snapshot?.userOnly,
		})
		if (route) {
			creditDiscoveryRoute(sessionId, route, outcome)
		}
		// ACT-CLINEMM-MPS-05-C1 (R01): a route-less legacy call supplies no
		// route evidence, so it credits NO route's discovery metric — trusting
		// an unnamed route (especially the trusted-user route) from empty
		// defaults would fabricate exact trusted discovery. Only an explicit
		// real route is credited (above).
	} catch {
		// Observation MUST NOT change any outcome.
	}
}

/**
 * An observer bound to ONE session. Every attempt/load it observes is recorded
 * into that session's own accumulator; a throwing observer is swallowed.
 */
export function skillExposureObserverForSession(sessionId: string): SkillInvocationObserver {
	return {
		observedDiscovery: (input) => {
			try {
				// ACT-CLINEMM-MPS-05-C1 (R01): a discovery snapshot must name a
				// REAL route before ANY positive observation state is set. A
				// missing/malformed route is not evidence for any route.
				if (!isSkillExposureRoute(input?.route)) return
				const outcome = registry.accumulatorFor(sessionId).recordDiscovery({
					scopeId: sessionId,
					modelAddressable: input.modelAddressable,
					userOnly: input.userOnly,
				})
				// Couple route credit to the collector's OWN validated verdict,
				// propagate a producer-side omission (R03) into the metric, and
				// conserve an attributable invalid observation as discovery LOSS
				// (ACT-CLINEMM-MPS-05-C1-C2 R04) instead of dropping it.
				creditDiscoveryRoute(sessionId, input.route, {
					accepted: outcome.accepted,
					invalid: outcome.invalid,
					omitted: outcome.omitted || input.omitted === true,
				})
			} catch {
				/* isolated */
			}
		},
		observedAttempt: (input) => {
			try {
				registry.accumulatorFor(sessionId).recordAttempt({
					scopeId: sessionId,
					attemptId: input.attemptId,
					origin: input.origin,
					route: input.route,
					outcome: input.outcome,
					version: input.version,
				})
			} catch {
				/* isolated */
			}
		},
		observedLoad: (input) => {
			try {
				registry.accumulatorFor(sessionId).recordLoad({
					scopeId: sessionId,
					loadId: input.loadId,
					version: input.version,
				})
				// ACT-CLINEMM-MPS-04-C3 (I2): remember the EXACT delivered
				// material digest under its bare tool-call identity so a
				// provider submission can be matched by digest.
				const bare = bareToolCallId(input.loadId)
				if (bare) {
					const scope = lineageScope(sessionId)
					if (scope.size < MAX_LINEAGE_ENTRIES || scope.has(bare)) {
						scope.set(bare, {
							version: input.version,
							materialDigest: input.materialDigest,
						})
					}
				}
			} catch {
				/* isolated */
			}
		},
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I2) — the SUBMISSION intake.
 *
 * Consumes the runtime's provider-SUBMISSION observation: the provider-visible
 * tool results of ONE provider attempt, each carrying the digest of the EXACT
 * content string bound for the provider.
 *
 * A version is recorded as EXPOSED only when the submission digest equals the
 * digest of the material this scope actually DELIVERED (an exact-bytes match).
 * An equal length, a rewritten body or a prepared-but-never-submitted request
 * therefore yields NO exposure at all. The request identity is the provider
 * attempt, so a genuine later attempt counts as its own request while a repeat
 * of the same attempt is idempotent inside the accumulator.
 */
export function recordSkillExposureSubmission(
	sessionId: string,
	providerAttemptId: string,
	toolResults: ReadonlyArray<{
		readonly toolUseId: string
		readonly contentDigest: string
	}>,
	loss?: {
		readonly digestTruncatedCount?: unknown
		readonly undigestedCount?: unknown
	},
): void {
	try {
		if (typeof sessionId !== "string" || sessionId.length === 0) return
		// ACT-CLINEMM-MPS-04-C5 (W1a): the provider-submission LOSS metadata is
		// propagated EVEN WHEN NO TOOL RESULT SURVIVED THE CAP, so a zero result
		// list with nonzero loss can never be read as an exact zero exposure.
		const truncated = boundedLossCount(loss?.digestTruncatedCount)
		const undigested = boundedLossCount(loss?.undigestedCount)
		if (truncated > 0) {
			recordSkillExposureMetricLoss(sessionId, "direct", "submitted-exposure", "SUBMISSION_DIGEST_LOSS")
		}
		if (undigested > 0) {
			recordSkillExposureMetricLoss(sessionId, "direct", "submitted-exposure", "SUBMISSION_TOOL_RESULT_UNDIGESTED")
		}
		if (typeof providerAttemptId !== "string" || providerAttemptId.length === 0) return
		const scope = deliveryLineage.get(sessionId)
		if (!scope) return
		const matched: SkillMaterialVersion[] = []
		const seen = new Set<string>()
		// Bounded traversal: the tool-result list is already capped by the
		// runtime (64), and this re-checks the same bound so an unbounded list
		// can never drive unbounded work here.
		const list = toolResults ?? []
		for (let index = 0; index < list.length && index < MAX_SUBMISSION_RESULTS; index++) {
			const result = list[index]
			if (typeof result?.toolUseId !== "string") continue
			if (typeof result?.contentDigest !== "string") continue
			const delivered = scope.get(result.toolUseId)
			// EXACT material only: the digest of the same bytes. Equal length
			// proves nothing, so it is never accepted here.
			if (!delivered?.materialDigest) continue
			if (delivered.materialDigest !== result.contentDigest) continue
			const key = `${delivered.version.id}\u0000${delivered.version.source}\u0000${delivered.version.digest}`
			if (seen.has(key)) continue
			seen.add(key)
			matched.push(delivered.version)
		}
		if (matched.length === 0) return
		registry.accumulatorFor(sessionId).recordRequestExposure({
			scopeId: sessionId,
			requestId: providerAttemptId,
			versions: matched,
		})
	} catch {
		/* isolated */
	}
}

/** Record one FINAL-HANDOFF exposure witness for a session's request. */
export function recordSkillExposureRequest(
	sessionId: string,
	requestId: string,
	versions: ReadonlyArray<{ readonly id: string; readonly source: string; readonly digest: string }>,
): void {
	try {
		registry.accumulatorFor(sessionId).recordRequestExposure({ scopeId: sessionId, requestId, versions })
	} catch {
		/* isolated */
	}
}

/** The empty route coverage for a scope whose window was never opened. */
const EMPTY_ROUTE_COVERAGE: ClineSkillExposureRouteCoverage = { applicable: [], attached: [], missing: [] }

/** The empty per-(route, metric) coverage for a scope never opened. */
const EMPTY_METRIC_COVERAGE: ReadonlyArray<ClineSkillExposureMetricCoverageRow> = []

/** The explicit `unavailable` report for a scope with no trustworthy observation. */
function unavailableReport(scopeId: string): ClineSkillExposureReport {
	const snapshot: SkillExposureSnapshot = {
		schemaVersion: SKILL_EXPOSURE_SCHEMA_VERSION,
		scopeId,
		coverage: "unavailable",
		discoveryObserved: false,
		overflow: 0,
		available: { modelAddressable: 0, userOnly: 0 },
		totals: {
			attempts: 0,
			selected: 0,
			loaded: 0,
			distinctLoadedVersions: 0,
			distinctExposedVersions: 0,
			uniqueRequestsWithSkillMaterial: 0,
		},
		attemptsByOutcome: {},
		versions: [],
	}
	return {
		markdown: renderSkillExposureSection(snapshot),
		coverage: "unavailable",
		schemaVersion: SKILL_EXPOSURE_SCHEMA_VERSION,
		scopeId,
		totals: null,
		discoveryObserved: false,
		overflow: 0,
		// ACT-CLINEMM-MPS-04-C4 (R2): an unavailable scope carries NO counts —
		// honest null/empty, never a fabricated zero, and an empty route set.
		distinctLoadedVersions: null,
		available: null,
		attemptsByOutcome: {},
		versions: [],
		routeCoverage: EMPTY_ROUTE_COVERAGE,
		metricCoverage: EMPTY_METRIC_COVERAGE,
	}
}

/**
 * Project ONE structured snapshot onto the shared optional carrier.
 *
 * ACT-CLINEMM-MPS-04-C3 (I3a): `totals` is NULL whenever the coverage is
 * `unavailable` — a scope whose observation window was never established can
 * never present a fabricated zero. PURE and total; never throws.
 */
function reportFromSnapshot(
	snapshot: SkillExposureSnapshot,
	routeCoverage: ClineSkillExposureRouteCoverage = EMPTY_ROUTE_COVERAGE,
	metricCoverage: ReadonlyArray<ClineSkillExposureMetricCoverageRow> = EMPTY_METRIC_COVERAGE,
): ClineSkillExposureReport {
	const unavailable = snapshot.coverage === "unavailable"
	// ACT-CLINEMM-MPS-04-C4 (R2): preserve the FULL bounded structured record.
	// A bounded, deterministic copy of each per-version row keeps its canonical
	// identity, FULL instruction digest and reuse; the snapshot is already
	// bounded by the accumulator, so no extra scan or unbounded projection is
	// introduced here.
	const versions: ReadonlyArray<ClineSkillExposureVersionRow> = unavailable
		? []
		: (snapshot.versions ?? []).map((row) => ({
				id: row.id,
				source: row.source,
				digest: row.digest,
				calls: row.calls,
				loads: row.loads,
				requestsExposed: row.requestsExposed,
			}))
	return {
		markdown: renderSkillExposureSection(snapshot, unavailable ? undefined : metricCoverage),
		coverage: snapshot.coverage,
		schemaVersion: snapshot.schemaVersion,
		scopeId: snapshot.scopeId,
		totals: unavailable
			? null
			: {
					attempts: snapshot.totals.attempts,
					selected: snapshot.totals.selected,
					loaded: snapshot.totals.loaded,
					distinctExposedVersions: snapshot.totals.distinctExposedVersions,
					uniqueRequestsWithSkillMaterial: snapshot.totals.uniqueRequestsWithSkillMaterial,
				},
		discoveryObserved: snapshot.discoveryObserved,
		overflow: snapshot.overflow,
		distinctLoadedVersions: unavailable ? null : snapshot.totals.distinctLoadedVersions,
		available: unavailable
			? null
			: {
					modelAddressable: snapshot.available.modelAddressable,
					userOnly: snapshot.available.userOnly,
				},
		attemptsByOutcome: unavailable ? {} : { ...(snapshot.attemptsByOutcome ?? {}) },
		versions,
		routeCoverage: unavailable
			? EMPTY_ROUTE_COVERAGE
			: {
					applicable: [...routeCoverage.applicable],
					attached: [...routeCoverage.attached],
					missing: [...routeCoverage.missing],
				},
		// ACT-CLINEMM-MPS-04-C5 (W1b): the per-(route, metric) coverage is carried
		// so a consumer reads an unobservable metric as explicitly UNKNOWN, never
		// as a measured zero. Bounded copy of the already-bounded rows.
		metricCoverage: unavailable
			? EMPTY_METRIC_COVERAGE
			: (metricCoverage ?? []).map((row) => ({
					route: row.route,
					metric: row.metric,
					coverage: row.coverage,
					reason: row.reason,
				})),
	}
}

/**
 * Resolve the host-owned skill-exposure report for a session at the terminal
 * publication seam.
 *
 * NEVER throws. An absent / blank subject or a missing / unreadable accumulator
 * yields the explicit `unavailable` report (never a fabricated zero); a healthy
 * accumulator yields the deterministic projection of its frozen snapshot.
 */
export function resolveSkillExposureReportForSession(sessionId: string | undefined): ClineSkillExposureReport {
	const scope = typeof sessionId === "string" ? sessionId.trim() : ""
	if (scope.length === 0) return unavailableReport("")
	try {
		const accumulator = registry.peek(scope)
		if (!accumulator) return unavailableReport(scope)
		return reportFromSnapshot(accumulator.project())
	} catch {
		return unavailableReport(scope)
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I3a) — the HOST-OWNED TERMINAL CUT.
 *
 * Called ONCE at the incumbent authorized terminal publication for a scope.
 *
 *  - Completeness is NEVER inferred here: the caller must pass the host's
 *    proven-complete scope fact. Without it the window stays UNDECLARED, so the
 *    projection stays honestly `unavailable` (never a fabricated zero).
 *  - The snapshot is FROZEN once (`accumulator.freeze()`): a late event can
 *    neither change the emitted receipt nor reopen the scope.
 *  - The scope is RELEASED through the owner lifecycle after the receipt is
 *    cut, so the bounded registry does not accumulate tombstones.
 *
 * NEVER throws, NEVER awaits, performs no I/O. The returned value is the same
 * optional carrier the resolver produces, so the caller only has to attach it.
 */
export function cutSkillExposureReportForSession(
	sessionId: string | undefined,
	facts: {
		readonly windowComplete: boolean
		/**
		 * ACT-CLINEMM-MPS-04-C5 (W1a): the host's OBSERVABLE window was fully
		 * observed (every applicable route attached, no observable metric lost)
		 * while an applicable (route, metric) is structurally unobservable. The
		 * counts are published as an explicitly-labelled observed SUBSET; the
		 * aggregate exposure is NOT claimed exact.
		 */
		readonly observedWindowExact?: boolean
		/**
		 * ACT-CLINEMM-MPS-04-C6 (W1/R01): the host's own coverage authority
		 * positively established that at least one applicable (route, metric)
		 * pair was INDEPENDENTLY OBSERVED (EXACT or a valid lower bound) while
		 * the window is neither complete nor observed-exact. The independently
		 * observed facts are then CONSERVED (with the per-(route, metric)
		 * coverage rows as the only statement of what is known); an unrelated
		 * unattached route, disabled metric or capture loss no longer erases
		 * them.
		 */
		readonly observedSubsetAvailable?: boolean
		readonly routeCoverage?: ClineSkillExposureRouteCoverage
		/** ACT-CLINEMM-MPS-04-C5 (W1b): the per-(route, metric) coverage. */
		readonly metricCoverage?: ReadonlyArray<ClineSkillExposureMetricCoverageRow>
	},
): ClineSkillExposureReport {
	const scope = typeof sessionId === "string" ? sessionId.trim() : ""
	if (scope.length === 0) return unavailableReport("")
	try {
		const accumulator = registry.peek(scope)
		if (!accumulator) return unavailableReport(scope)
		// ONLY a host-proven complete window may declare completeness. A
		// host-proven OBSERVED window may only declare the narrower subset.
		if (facts?.windowComplete === true) accumulator.declareCompleteWindow()
		else if (facts?.observedWindowExact === true) accumulator.declareObservedSubsetWindow()
		// ACT-CLINEMM-MPS-04-C6 (W1/R01): neither complete nor observed-exact,
		// but the host PROVED an independently observed subset exists. Conserve
		// it as an honestly-labelled partial observation instead of erasing it.
		// Still NEVER promoted to complete or observed-exact.
		else if (facts?.observedSubsetAvailable === true) accumulator.declareObservedPartialWindow()
		const receipt = reportFromSnapshot(
			accumulator.freeze(),
			facts?.routeCoverage ?? EMPTY_ROUTE_COVERAGE,
			facts?.metricCoverage ?? EMPTY_METRIC_COVERAGE,
		)
		registry.release(scope)
		return receipt
	} catch {
		return unavailableReport(scope)
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the routes that can DELIVER skill material in
 * THIS host. The window's completeness is judged over this set: a scope is
 * complete only when every one of these routes carries attachment evidence.
 *
 * Applicability is a SOURCE FACT about the host, not a preference:
 *
 *  - `direct` — the session runtime's own `skills` tool. The extension host
 *    builds every session runtime in-process, so this route is live here
 *    (`vscode-session-host.ts`: the single `ClineCore.create` call passes
 *    `backendMode: "local"`; the observer is attached at that composition).
 *  - `user-expansion` — trusted user-only slash expansion, served by the
 *    extension's own `SdkController` composition.
 *  - `hub` — NOT applicable in this host. The hub-side skills route is served
 *    only by `createHubClientContributionRuntime`, whose production call sites
 *    are the SDK hub SERVER (`sdk/packages/core/src/hub/server/handlers/
 *    session-handlers.ts`), i.e. a separate hub-daemon process with its own
 *    publication path. An extension session is always `backendMode: "local"`,
 *    so no extension-scoped terminal cut can be reached by that route.
 *
 * Declaring a route the host cannot serve would make completeness
 * unattainable forever, which is a fabricated `unavailable`, not honesty.
 */
export const SKILL_EXPOSURE_APPLICABLE_ROUTES: ReadonlyArray<SkillExposureRoute> = ["direct", "user-expansion"]

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the host opens the observation window for one
 * scope, declaring the applicable route set. Declaring routes is NOT coverage:
 * nothing becomes complete until every declared route is attached.
 */
export function beginSkillExposureWindow(sessionId: string | undefined): void {
	try {
		if (typeof sessionId !== "string" || sessionId.trim().length === 0) return
		declareSkillExposureRoutes(sessionId.trim(), SKILL_EXPOSURE_APPLICABLE_ROUTES)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the host attaches a session observer to ONE
 * route of ONE scope.
 *
 * Attaching OPENS the scope's accumulator, so a genuinely observed window with
 * nothing in it is a KNOWN-EMPTY complete window — distinct from a scope that
 * was never observed at all (which stays `unavailable`). It also records the
 * positive attachment evidence the coverage authority requires.
 *
 * Called ONLY by composition that really supplies the observer on that route.
 */
export function attachSkillExposureRouteObserver(sessionId: string | undefined, route: SkillExposureRoute): void {
	try {
		if (typeof sessionId !== "string") return
		const scope = sessionId.trim()
		if (scope.length === 0) return
		registry.accumulatorFor(scope)
		recordSkillExposureRouteAttached(scope, route)
	} catch {
		/* observation must not change any outcome */
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — attach a session's observer to the DIRECT
 * (session-runtime `skills` tool) route.
 *
 * Opens the observation window for the scope, records the positive attachment
 * evidence the coverage authority needs, and returns the session-bound
 * observer for the runtime's OWN extension construction. An absent/blank scope
 * yields `undefined`, i.e. the incumbent observer-less path.
 */
export function beginSessionSkillExposureObservation(sessionId: string | undefined): SkillInvocationObserver | undefined {
	try {
		if (typeof sessionId !== "string") return undefined
		const scope = sessionId.trim()
		if (scope.length === 0) return undefined
		beginSkillExposureWindow(scope)
		attachSkillExposureRouteObserver(scope, "direct")
		return skillExposureObserverForSession(scope)
	} catch {
		// Observation MUST NOT change any outcome.
		return undefined
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — attach a session's observer to the TRUSTED
 * USER-EXPANSION route (a user-only skill the user explicitly commands).
 *
 * Same discipline as the direct-route helper: opens the window, records the
 * positive attachment evidence for THIS route, and returns the session-bound
 * observer. An absent/blank scope yields `undefined`.
 */
export function beginUserExpansionSkillExposureObservation(sessionId: string | undefined): SkillInvocationObserver | undefined {
	try {
		if (typeof sessionId !== "string") return undefined
		const scope = sessionId.trim()
		if (scope.length === 0) return undefined
		beginSkillExposureWindow(scope)
		attachSkillExposureRouteObserver(scope, "user-expansion")
		return skillExposureObserverForSession(scope)
	} catch {
		// Observation MUST NOT change any outcome.
		return undefined
	}
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I4C) — the HOST-OWNED TERMINAL CUT with the host's
 * route-coverage authority.
 *
 * The completeness fact is asked of the coverage authority, which is the ONLY
 * thing that can establish it: it is true only when every route the host
 * declared applicable for this scope carries positive observer-attachment
 * evidence. Without that evidence the window stays undeclared and the receipt
 * stays honestly `unavailable` — a known-empty zero is NEVER fabricated.
 *
 * The frozen receipt is returned and the scope's coverage facts are released
 * with its accumulator, so nothing accumulates tombstones. NEVER throws, NEVER
 * awaits, performs no I/O.
 */
export function cutHostSkillExposureReportForSession(sessionId: string | undefined): ClineSkillExposureReport {
	const facts = skillExposureWindowFacts(sessionId)
	const receipt = cutSkillExposureReportForSession(sessionId, {
		windowComplete: facts.windowComplete,
		observedWindowExact: facts.observedWindowExact,
		// ACT-CLINEMM-MPS-04-C6 (W1/R01): the host's own coverage authority
		// positively established an independently observed subset. Conserve it
		// instead of erasing it because an UNRELATED route/metric failed.
		observedSubsetAvailable: facts.observedSubsetAvailable,
		metricCoverage: facts.metricCoverage,
		routeCoverage: {
			applicable: facts.applicableRoutes,
			attached: facts.attachedRoutes,
			missing: facts.missingRoutes,
		},
	})
	releaseSkillExposureCoverage(sessionId)
	return receipt
}

/** Drop a session's accumulator once its terminal report has been cut. */
export function releaseSkillExposureScope(sessionId: string): void {
	try {
		if (typeof sessionId === "string" && sessionId.length > 0) registry.release(sessionId)
	} catch {
		/* isolated */
	}
}
