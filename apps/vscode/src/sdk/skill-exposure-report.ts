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
	type SkillExposureSnapshot,
	type SkillInvocationObserver,
} from "@cline/core"
import type { ClineSkillExposureReport } from "@shared/ExtensionMessage"

/**
 * The per-session, bounded registry. It is a registry of PER-SCOPE
 * accumulators (bounded in the number of scopes it remembers), NOT a
 * cross-session counter: an event for one scope can never touch another scope's
 * accumulator and an eviction never merges two scopes.
 */
const registry = new SkillExposureRegistry()

/** Feed a discovery snapshot into a session's accumulator (scope-checked). */
export function recordSkillExposureDiscovery(
	sessionId: string,
	snapshot: { readonly modelAddressable: ReadonlyArray<string>; readonly userOnly: ReadonlyArray<string> },
): void {
	try {
		if (typeof sessionId !== "string" || sessionId.length === 0) return
		registry.accumulatorFor(sessionId).recordDiscovery({
			scopeId: sessionId,
			modelAddressable: snapshot.modelAddressable,
			userOnly: snapshot.userOnly,
		})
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
		observedAttempt: (input) => {
			try {
				registry.accumulatorFor(sessionId).recordAttempt({
					scopeId: sessionId,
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
				registry.accumulatorFor(sessionId).recordLoad({ scopeId: sessionId, version: input.version })
			} catch {
				/* isolated */
			}
		},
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
		const snapshot = accumulator.project()
		return {
			markdown: renderSkillExposureSection(snapshot),
			coverage: snapshot.coverage,
			schemaVersion: snapshot.schemaVersion,
			scopeId: snapshot.scopeId,
			totals:
				snapshot.coverage === "unavailable"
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
		}
	} catch {
		return unavailableReport(scope)
	}
}

/** Drop a session's accumulator once its terminal report has been cut. */
export function releaseSkillExposureScope(sessionId: string): void {
	try {
		if (typeof sessionId === "string" && sessionId.length > 0) registry.release(sessionId)
	} catch {
		/* isolated */
	}
}
