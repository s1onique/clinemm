// ACT-CLINEMM-MPS-05-C1-C1 — R01 P0 / R02 P0 discovery integrity at the REAL
// session observer + host terminal cut. SYNTHETIC_REAL: real production
// observer / accumulator / coverage authority over scripted inputs.
//
//   R01 — a malformed/absent discovery snapshot must NOT become a positively
//         observed exact known-empty discovery.
//   R02 — an over-cap direct catalogue must NOT present the retained 256 as an
//         EXACT count: the affected discovery row must be an explicit LOWER
//         BOUND and the omission must be stated.

import { SKILL_EXPOSURE_LIMITS } from "@cline/core"
import { describe, expect, it } from "vitest"
import { releaseSkillExposureCoverage } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureDiscovery,
	releaseSkillExposureScope,
} from "../skill-exposure-report"

let counter = 0
function freshSession(): string {
	counter += 1
	return `SESSION-MPS05-C1C1-DISCOVERY-${counter}`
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

describe("MPS-05-C1-C1 R01 — malformed discovery snapshot is not a known-empty exact", () => {
	it("does not credit direct discovery or imply an exact empty when arrays are missing", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			expect(observer).toBeDefined()
			// Malformed: route present, buckets absent.
			observer?.observedDiscovery?.({ route: "direct" } as unknown as {
				route: "direct"
				modelAddressable: string[]
				userOnly: string[]
			})
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			const row = receipt.metricCoverage.find((r) => r.route === "direct" && r.metric === "discovery")
			expect(row).toBeDefined()
			// NOT exact / observed-complete.
			expect(row!.coverage).not.toBe("EXACT")
			expect(row!.reason).not.toBe("OBSERVED_COMPLETE")
			expect(row).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "UNAVAILABLE",
				reason: "DISCOVERY_NOT_OBSERVED",
			})
			expect(receipt.discoveryObserved).toBe(false)
			expect(receipt.markdown).toContain("discovery: unavailable")
		})
	})

	it("still reports a VALID explicit empty as a known-empty exact", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			observer?.observedDiscovery?.({
				route: "direct",
				modelAddressable: [],
				userOnly: [],
			})
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			const row = receipt.metricCoverage.find((r) => r.route === "direct" && r.metric === "discovery")
			expect(row).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "EXACT",
				reason: "OBSERVED_COMPLETE",
			})
			expect(receipt.discoveryObserved).toBe(true)
			expect(receipt.available).toEqual({ modelAddressable: 0, userOnly: 0 })
		})
	})

	it("does not credit a route from a route-less legacy record (no route evidence)", () => {
		withSession((sessionId) => {
			beginSessionSkillExposureObservation(sessionId)
			// route-less legacy helper with valid buckets but NO route evidence
			recordSkillExposureDiscovery(sessionId, {
				modelAddressable: ["alpha"],
				userOnly: [],
			})
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			const row = receipt.metricCoverage.find((r) => r.route === "direct" && r.metric === "discovery")
			expect(row).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "UNAVAILABLE",
				reason: "DISCOVERY_NOT_OBSERVED",
			})
		})
	})
})

describe("MPS-05-C1-C1 R02 — over-cap direct catalogue is an explicit lower bound, never exact 256", () => {
	it("marks the direct discovery row non-exact with an explicit omission after a 4096-identity catalogue", () => {
		withSession((sessionId) => {
			const observer = beginSessionSkillExposureObservation(sessionId)
			const identities = Array.from({ length: SKILL_EXPOSURE_LIMITS.maxAvailable * 16 }, (_v, index) => `skill-${index}`)
			observer?.observedDiscovery?.({
				route: "direct",
				modelAddressable: identities,
				userOnly: [],
			})
			const receipt = cutHostSkillExposureReportForSession(sessionId)
			expect(receipt.coverage).toBe("partial")
			expect(receipt.overflow).toBeGreaterThan(0)
			const row = receipt.metricCoverage.find((r) => r.route === "direct" && r.metric === "discovery")
			expect(row).toEqual({
				route: "direct",
				metric: "discovery",
				coverage: "OBSERVED_LOWER_BOUND",
				reason: "DISCOVERY_OBSERVATION_OMITTED",
			})
			// Retained valid deduped lower bound survives; no false exact claim.
			expect(receipt.available?.modelAddressable).toBe(SKILL_EXPOSURE_LIMITS.maxAvailable)
			expect(receipt.markdown).not.toContain("observation: complete observed window")
		})
	})
})
