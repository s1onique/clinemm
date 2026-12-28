// ACT-CLINEMM-MPS-04-C3 (I4C) — the HOST-OWNED ROUTE-COVERAGE AUTHORITY witness.
//
// The seam exercised is the REAL host terminal cut
// (cutHostSkillExposureReportForSession) that the three incumbent terminal
// publication sites call. It proves:
//
//   - without coverage evidence the window stays UNDECLARED and the receipt is
//     the honest `unavailable` state with NULL totals;
//   - a route set that the host declared applicable becomes complete ONLY when
//     every one of those routes carries positive observer-attachment evidence;
//   - a complete window may legitimately be KNOWN-EMPTY (populated zero), and
//     it is distinguished from unavailable;
//   - a populated complete window reports the observed attempt/load/exposure;
//   - a late event after the cut cannot alter the already-emitted receipt.

import { afterEach, describe, expect, it } from "vitest"

import {
	declareSkillExposureRoutes,
	recordSkillExposureRouteAttached,
	releaseSkillExposureCoverage,
	SKILL_EXPOSURE_METRICS,
	skillExposureWindowFacts,
} from "./skill-exposure-coverage"
import {
	attachSkillExposureRouteObserver,
	beginSkillExposureWindow,
	cutHostSkillExposureReportForSession,
	recordSkillExposureRequest,
	skillExposureObserverForSession,
} from "./skill-exposure-report"

const SCOPES: string[] = []
function scope(label: string): string {
	const id = `mps04c3-i4c-${label}-${SCOPES.length}`
	SCOPES.push(id)
	return id
}

afterEach(() => {
	for (const id of SCOPES.splice(0)) releaseSkillExposureCoverage(id)
})

describe("MPS-04-C3 I4C — coverage authority gates the terminal cut", () => {
	it("publishes the honest unavailable receipt with no coverage evidence", () => {
		const id = scope("absent")
		const receipt = cutHostSkillExposureReportForSession(id)
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.totals).toBeNull()
	})

	it("never completes a window whose declared route has no attachment evidence", () => {
		const id = scope("partial")
		declareSkillExposureRoutes(id, ["direct", "hub", "user-expansion"])
		recordSkillExposureRouteAttached(id, "direct")
		recordSkillExposureRouteAttached(id, "hub")

		const facts = skillExposureWindowFacts(id)
		expect(facts.windowComplete).toBe(false)
		expect(facts.missingRoutes).toEqual(["user-expansion"])

		// ACT-CLINEMM-MPS-04-C6 (W1/R01): no accumulator was ever OPENED for this
		// scope (only the coverage authority was driven), so NO observation was
		// recorded at all — there is genuinely nothing to conserve and the
		// honest `unavailable` (no counts, never zero) is correct.
		const receipt = cutHostSkillExposureReportForSession(id)
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.totals).toBeNull()
	})

	it("does not complete a window when no route set was ever declared", () => {
		const id = scope("undeclared")
		recordSkillExposureRouteAttached(id, "direct")
		expect(skillExposureWindowFacts(id).windowComplete).toBe(false)
		expect(cutHostSkillExposureReportForSession(id).coverage).toBe("unavailable")
	})

	it("publishes a KNOWN-EMPTY observed SUBSET once every declared route is attached and positively observed (never a false complete)", () => {
		const id = scope("known-empty")
		// A real discovery snapshot: metadata only, no attempt at all.
		beginSkillExposureWindow(id)
		attachSkillExposureRouteObserver(id, "direct")
		attachSkillExposureRouteObserver(id, "hub")
		attachSkillExposureRouteObserver(id, "user-expansion")

		// ACT-CLINEMM-MPS-05 (R01) / ACT-CLINEMM-MPS-05-C1-C3 (W1): attachment is
		// NOT discovery evidence. Each DECLARED applicable route must carry a
		// POSITIVE, VALIDATED discovery snapshot — here an explicit KNOWN-EMPTY
		// effective catalogue (`[]` is an observed empty, never an absent
		// bucket) — fed through the same route-aware observer seam production
		// uses. Without it the discovery metric stays UNAVAILABLE and the
		// receipt degrades to an honest `observed-partial`.
		const discoveryObserver = skillExposureObserverForSession(id)
		discoveryObserver.observedDiscovery?.({ route: "direct", modelAddressable: [], userOnly: [] })
		discoveryObserver.observedDiscovery?.({ route: "user-expansion", modelAddressable: [], userOnly: [] })

		// ACT-CLINEMM-MPS-04-C5 (W1a): attachment is NOT completeness. The
		// trusted-user route's submitted-exposure metric is structurally
		// unobservable in V1, so the window is NOT complete — but the
		// observable window WAS fully covered, so a usable known-empty subset
		// is still published.
		const facts = skillExposureWindowFacts(id)
		expect(facts.windowComplete).toBe(false)
		expect(facts.observedWindowExact).toBe(true)
		// Discovery is positively observed (and known-empty) for BOTH declared
		// applicable routes — never inferred from attachment.
		expect(
			facts.metricCoverage.filter((row) => row.metric === "discovery").map((row) => [row.route, row.coverage, row.reason]),
		).toEqual([
			["direct", "EXACT", "OBSERVED_COMPLETE"],
			["user-expansion", "EXACT", "OBSERVED_COMPLETE"],
		])

		const receipt = cutHostSkillExposureReportForSession(id)
		expect(receipt.coverage).toBe("observed-subset")
		expect(receipt.discoveryObserved).toBe(true)
		expect(receipt.totals).not.toBeNull()
		expect(receipt.totals!.attempts).toBe(0)
		expect(receipt.totals!.loaded).toBe(0)
		expect(receipt.totals!.distinctExposedVersions).toBe(0)
		expect(receipt.totals!.uniqueRequestsWithSkillMaterial).toBe(0)
	})

	it("is still COMPLETE when every applicable route/metric is measurable and observed", () => {
		// A scope whose ONLY applicable route is the direct route (fully
		// measurable) can legitimately be complete: no route/metric is
		// unobservable, nothing was lost.
		const id = scope("direct-only-complete")
		declareSkillExposureRoutes(id, ["direct"])
		// The real attach helper opens the scope accumulator as well as proving
		// the attachment, so the cut has something to project.
		attachSkillExposureRouteObserver(id, "direct")
		// ACT-CLINEMM-MPS-05 (R01) / ACT-CLINEMM-MPS-05-C1-C3 (W1): completeness
		// also requires the route's discovery metric to have been POSITIVELY
		// observed. The sole applicable route supplies an explicit, valid,
		// KNOWN-EMPTY catalogue snapshot through the route-aware observer seam.
		skillExposureObserverForSession(id).observedDiscovery?.({
			route: "direct",
			modelAddressable: [],
			userOnly: [],
		})

		const facts = skillExposureWindowFacts(id)
		expect(facts.windowComplete).toBe(true)
		expect(facts.applicableRoutes).toEqual(["direct"])
		expect(facts.attachedRoutes).toEqual(["direct"])
		// EVERY relevant (route, metric) pair of the applicable route is
		// present and EXACT — the completeness claim is over all four metrics.
		expect(facts.metricCoverage.map((row) => row.route)).toEqual(SKILL_EXPOSURE_METRICS.map(() => "direct"))
		expect(facts.metricCoverage.map((row) => row.metric).sort()).toEqual([...SKILL_EXPOSURE_METRICS].sort())
		expect(facts.metricCoverage.every((row) => row.coverage === "EXACT")).toBe(true)

		const receipt = cutHostSkillExposureReportForSession(id)
		expect(receipt.coverage).toBe("complete")
		expect(receipt.discoveryObserved).toBe(true)
		expect(receipt.totals).not.toBeNull()
		expect(receipt.totals!.attempts).toBe(0)

		// NEGATIVE CONTROL (W1): the SAME direct-only window with attachment
		// evidence but NO discovery snapshot must NOT complete — the direct
		// discovery metric stays explicitly UNAVAILABLE (unknown), never a
		// fabricated known-empty zero.
		const controlId = scope("direct-only-attach-only")
		declareSkillExposureRoutes(controlId, ["direct"])
		attachSkillExposureRouteObserver(controlId, "direct")
		const controlFacts = skillExposureWindowFacts(controlId)
		expect(controlFacts.windowComplete).toBe(false)
		expect(controlFacts.metricCoverage.find((row) => row.route === "direct" && row.metric === "discovery")).toEqual({
			route: "direct",
			metric: "discovery",
			coverage: "UNAVAILABLE",
			reason: "DISCOVERY_NOT_OBSERVED",
		})
		const controlReceipt = cutHostSkillExposureReportForSession(controlId)
		expect(controlReceipt.coverage).not.toBe("complete")
	})

	it("publishes the observed attempt, load and exposure of the observed SUBSET", () => {
		const id = scope("populated")
		beginSkillExposureWindow(id)
		attachSkillExposureRouteObserver(id, "direct")
		attachSkillExposureRouteObserver(id, "hub")
		attachSkillExposureRouteObserver(id, "user-expansion")

		const observer = skillExposureObserverForSession(id)
		// ACT-CLINEMM-MPS-05 (R01) / ACT-CLINEMM-MPS-05-C1-C3 (W1): an observed
		// SUBSET claim requires a POSITIVE, VALIDATED discovery snapshot for
		// EVERY declared applicable route. Each route supplies its own explicit
		// effective catalogue: the direct route serves the model-addressable
		// `alpha`, the trusted user-expansion route serves the user-only
		// `alpha-trusted`. Attachment alone is NOT discovery evidence.
		observer.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
		observer.observedDiscovery?.({ route: "user-expansion", modelAddressable: [], userOnly: ["alpha-trusted"] })
		const version = { id: "alpha", source: "native", digest: "a".repeat(64) }
		observer.observedAttempt({
			attemptId: `${id}\u0000call-1`,
			origin: "model",
			route: "direct",
			outcome: "selected",
			version,
		})
		observer.observedLoad({
			version,
			loadId: `${id}\u0000call-1`,
			materialDigest: "b".repeat(64),
		})
		recordSkillExposureRequest(id, "attempt-1", [version])

		expect(skillExposureWindowFacts(id).observedWindowExact).toBe(true)
		const receipt = cutHostSkillExposureReportForSession(id)
		// ACT-CLINEMM-MPS-04-C5 (W1a): the aggregate exposure is NOT claimed
		// exact while the trusted-user submitted-exposure metric is unobservable.
		expect(receipt.coverage).toBe("observed-subset")
		expect(receipt.discoveryObserved).toBe(true)
		expect(receipt.totals).toEqual({
			attempts: 1,
			selected: 1,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		})
		expect(
			receipt.versions.map((row) => [row.id, row.source, row.digest, row.calls, row.loads, row.requestsExposed]),
		).toEqual([["alpha", "native", "a".repeat(64), 1, 1, 1]])
		expect(receipt.markdown).toContain("alpha")
	})

	it("conserves the same trustworthy counts but not the observed-exact claim when one declared route's discovery was never observed", () => {
		// COMPANION to the observed-SUBSET case (W1): identical attempt, load and
		// exposure, but ONLY the direct route's catalogue was observed. The
		// trustworthy counts are CONSERVED exactly; the observed-exact claim is
		// NOT — the user-expansion discovery row stays explicitly UNAVAILABLE and
		// the receipt is an honest `observed-partial`, never observed-subset and
		// never complete.
		const id = scope("populated-partial-discovery")
		beginSkillExposureWindow(id)
		attachSkillExposureRouteObserver(id, "direct")
		attachSkillExposureRouteObserver(id, "hub")
		attachSkillExposureRouteObserver(id, "user-expansion")

		const observer = skillExposureObserverForSession(id)
		observer.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
		const version = { id: "alpha", source: "native", digest: "a".repeat(64) }
		observer.observedAttempt({
			attemptId: `${id}\u0000call-1`,
			origin: "model",
			route: "direct",
			outcome: "selected",
			version,
		})
		observer.observedLoad({
			version,
			loadId: `${id}\u0000call-1`,
			materialDigest: "b".repeat(64),
		})
		recordSkillExposureRequest(id, "attempt-1", [version])

		const facts = skillExposureWindowFacts(id)
		expect(facts.observedWindowExact).toBe(false)
		expect(facts.windowComplete).toBe(false)
		expect(facts.metricCoverage.find((row) => row.route === "user-expansion" && row.metric === "discovery")).toEqual({
			route: "user-expansion",
			metric: "discovery",
			coverage: "UNAVAILABLE",
			reason: "DISCOVERY_NOT_OBSERVED",
		})

		const receipt = cutHostSkillExposureReportForSession(id)
		expect(receipt.coverage).toBe("observed-partial")
		expect(receipt.totals).toEqual({
			attempts: 1,
			selected: 1,
			loaded: 1,
			distinctExposedVersions: 1,
			uniqueRequestsWithSkillMaterial: 1,
		})
		expect(
			receipt.versions.map((row) => [row.id, row.source, row.digest, row.calls, row.loads, row.requestsExposed]),
		).toEqual([["alpha", "native", "a".repeat(64), 1, 1, 1]])
		expect(receipt.markdown).toContain("alpha")
	})

	it("keeps the emitted receipt immutable against a LATE event", () => {
		const id = scope("late")
		recordSkillExposureRouteAttached(id, "direct")
		declareSkillExposureRoutes(id, ["direct"])
		const receipt = cutHostSkillExposureReportForSession(id)
		const before = JSON.stringify(receipt)

		// A late event after the cut: the scope was released with the receipt.
		skillExposureObserverForSession(id).observedAttempt({
			attemptId: `${id}\u0000late`,
			origin: "model",
			route: "direct",
			outcome: "not-found",
		})
		recordSkillExposureRequest(id, "late-request", [{ id: "alpha", source: "native", digest: "c".repeat(64) }])

		expect(JSON.stringify(receipt)).toBe(before)
	})
})
