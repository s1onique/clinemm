// ACT-CLINEMM-MPS-05-C1-C2 (R04 P0) — SEQUENTIAL DISCOVERY-LOSS CONSERVATION
// at the REAL session observer + host terminal cut. SYNTHETIC_REAL: real
// production observer / accumulator / coverage authority over scripted inputs.
//
// R04 — a valid positive discovery snapshot followed by an ATTRIBUTABLE invalid
//       (malformed) snapshot in the SAME route/window must NOT yield EXACT for
//       that route's discovery metric. The earlier valid identities are kept as
//       an explicit LOWER BOUND; a later valid snapshot can never restore exact
//       union coverage after a missed attributable observation.
//
// S01–S06 are the mandated controls; R01–R03 invariants are conserved alongside.

import { SKILL_EXPOSURE_LIMITS } from "@cline/core"
import { describe, expect, it } from "vitest"
import { disableSkillExposureMetric, releaseSkillExposureCoverage } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	beginUserExpansionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureDiscovery,
	releaseSkillExposureScope,
} from "../skill-exposure-report"

let counter = 0
function freshSession(): string {
	counter += 1
	return `SESSION-MPS05-C1C2-R04-${counter}`
}

function withSession(run: (sessionId: string) => void): void {
	const sessionId = freshSession()
	try {
		run(sessionId)
	} finally {
		releaseSkillExposureScope(sessionId)
		releaseSkillExposureCoverage(sessionId)
	}
}

const MALFORMED = { route: "direct" } as unknown as {
	route: "direct"
	modelAddressable: string[]
	userOnly: string[]
}

function discoveryRow(receipt: ReturnType<typeof cutHostSkillExposureReportForSession>, route: string) {
	return receipt.metricCoverage.find((r) => r.route === route && r.metric === "discovery")
}

describe("MPS-05-C1-C2 R04 / S01 — valid snapshot then attributable invalid snapshot is conserved as loss", () => {
	it("downgrades the affected discovery row to an explicit lower bound and keeps the valid identity", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			expect(observer).toBeDefined()
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
			observer?.observedDiscovery?.(MALFORMED)
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			const row = discoveryRow(receipt, "direct")
			expect(row).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "OBSERVED_LOWER_BOUND",
				reason: "DISCOVERY_OBSERVATION_LOST",
			})
			// The independently valid retained identity survives as a lower bound.
			expect(receipt.available?.modelAddressable).toBe(1)
			expect(receipt.discoveryObserved).toBe(true)
		})
	})
})

describe("MPS-05-C1-C2 / S02 — malformed-only stays UNAVAILABLE (R01 conserved, never a lower-bound zero)", () => {
	it("keeps the route unknown with no positive snapshot", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.(MALFORMED)
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "UNAVAILABLE",
				reason: "DISCOVERY_NOT_OBSERVED",
			})
			expect(receipt.discoveryObserved).toBe(false)
		})
	})
})

describe("MPS-05-C1-C2 / S03 — no false restoration to EXACT after a missed attributable observation", () => {
	it("keeps a later valid snapshot as an observed subset, never re-exact", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.(MALFORMED)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["beta"], userOnly: [] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "OBSERVED_LOWER_BOUND",
				reason: "DISCOVERY_OBSERVATION_LOST",
			})
			// Distinct observed subset conserved; the miss is sticky for the window.
			expect(receipt.available?.modelAddressable).toBe(2)
			expect(receipt.discoveryObserved).toBe(true)
		})
	})
})

describe("MPS-05-C1-C2 / S04 — valid empty / valid nonempty / duplicate snapshots without loss stay exact", () => {
	it("reports a valid empty as a known-empty exact", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: [], userOnly: [] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			expect(receipt.available).toEqual({ modelAddressable: 0, userOnly: 0 })
			expect(receipt.overflow).toBe(0)
		})
	})

	it("dedupes distinct identities across valid snapshots without fabricated loss or inflation", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha", "beta"], userOnly: [] })
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["beta", "gamma"], userOnly: [] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			// Set union, not sum: alpha + beta + gamma = 3.
			expect(receipt.available?.modelAddressable).toBe(3)
			expect(receipt.overflow).toBe(0)
		})
	})
})

describe("MPS-05-C1-C2 / S05 — omissions, overflow, invalid identities and producer bounds retain nonexact", () => {
	it("keeps an over-cap catalogue an explicit lower bound, never exact (R02)", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			const identities = Array.from({ length: SKILL_EXPOSURE_LIMITS.maxAvailable * 16 }, (_v, index) => `skill-${index}`)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: identities, userOnly: [] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "OBSERVED_LOWER_BOUND",
				reason: "DISCOVERY_OBSERVATION_OMITTED",
			})
			expect(receipt.available?.modelAddressable).toBe(SKILL_EXPOSURE_LIMITS.maxAvailable)
		})
	})

	it("treats a rejected invalid identity as an omission while retaining the valid subset", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha", ""], userOnly: [] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "OBSERVED_LOWER_BOUND",
				reason: "DISCOVERY_OBSERVATION_OMITTED",
			})
			expect(receipt.available?.modelAddressable).toBe(1)
		})
	})

	it("propagates a producer-side omission (R03) into the metric", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({
				route: "direct",
				modelAddressable: ["alpha"],
				userOnly: [],
				omitted: true,
			} as unknown as { route: "direct"; modelAddressable: string[]; userOnly: string[] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "OBSERVED_LOWER_BOUND",
				reason: "DISCOVERY_OBSERVATION_OMITTED",
			})
			expect(receipt.available?.modelAddressable).toBe(1)
		})
	})

	it("keeps a positively disabled metric DISABLED even after an invalid observation", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			disableSkillExposureMetric(sessionId, "direct", "discovery")
			observer?.observedDiscovery?.(MALFORMED)
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "DISABLED",
				reason: "ROUTE_OBSERVER_POSITIVELY_DISABLED",
			})
		})
	})
})

describe("MPS-05-C1-C2 / S06 — foreign, retired, late and unowned events do not contaminate or resurrect", () => {
	it("isolates a malformed event in a foreign scope from an exact independent scope", () => {
		const sessionA = freshSession()
		const sessionB = freshSession()
		try {
			const observerA = beginSessionSkillExposureObservation(sessionA)
			observerA?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
			const observerB = beginSessionSkillExposureObservation(sessionB)
			observerB?.observedDiscovery?.(MALFORMED)
			const receiptA = cutHostSkillExposureReportForSession(sessionA)
			expect(discoveryRow(receiptA, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			const receiptB = cutHostSkillExposureReportForSession(sessionB)
			expect(discoveryRow(receiptB, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "UNAVAILABLE",
				reason: "DISCOVERY_NOT_OBSERVED",
			})
		} finally {
			releaseSkillExposureScope(sessionA)
			releaseSkillExposureCoverage(sessionA)
			releaseSkillExposureScope(sessionB)
			releaseSkillExposureCoverage(sessionB)
		}
	})

	it("does not charge a malformed ROUTE to a real route's discovery metric", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
			observer?.observedDiscovery?.({
				route: "not-a-route",
				modelAddressable: ["alpha"],
				userOnly: [],
			} as unknown as { route: "direct"; modelAddressable: string[]; userOnly: string[] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
		})
	})

	it("does not resurrect exact coverage when a late event follows the terminal cut", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
			const first = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(first, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			// A late malformed event after the terminal cut cannot reopen or
			// re-exact the closed window: the terminal receipt is frozen, and the
			// late event opens a fresh window with NO declared routes.
			observer?.observedDiscovery?.(MALFORMED)
			const second = cutHostSkillExposureReportForSession(sessionId)
			expect(second.coverage).not.toBe("complete")
			expect(second.metricCoverage).toEqual([])
			expect(second.discoveryObserved).toBe(false)
			expect(second.metricCoverage.some((r) => r.coverage === "EXACT")).toBe(false)
		})
	})

	it("conserves an unaffected route and independent metrics when another route loses discovery", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			beginUserExpansionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
			observer?.observedDiscovery?.({
				route: "user-expansion",
			} as unknown as { route: "user-expansion"; modelAddressable: string[]; userOnly: string[] })
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			expect(receipt.metricCoverage.find((r) => r.route === "direct" && r.metric === "invocation")).toEqual({
				route: "direct",
				metric: "invocation",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			expect(discoveryRow(receipt, "user-expansion")).toEqual({
				route: "user-expansion",
				metric: "discovery",
				coverage: "UNAVAILABLE",
				reason: "DISCOVERY_NOT_OBSERVED",
			})
		})
	})

	it("keeps an unowned legacy malformed event from turning an unobserved route into a lower bound", () => {
		withSession((sessionId) => {
			beginSessionSkillExposureObservation(sessionId)
			recordSkillExposureDiscovery(
				sessionId,
				{ modelAddressable: undefined as never, userOnly: undefined as never },
				"direct",
			)
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(discoveryRow(receipt, "direct")).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "UNAVAILABLE",
				reason: "DISCOVERY_NOT_OBSERVED",
			})
		})
	})
})
