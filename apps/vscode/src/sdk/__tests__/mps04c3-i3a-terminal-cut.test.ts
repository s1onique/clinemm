// ACT-CLINEMM-MPS-04-C3 (I3a) — the HOST-OWNED TERMINAL CUT witness.
//
// Drives the REAL exported extension seam (skill-exposure-report.ts): the
// observed-load lineage + the provider-submission intake, then the cut.
// The point is that the counts only become observable at an EXPLICIT,
// host-proven-complete terminal cut — never before and never by default.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it } from "vitest"
import {
	cutSkillExposureReportForSession,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
	resolveSkillExposureReportForSession,
	skillExposureObserverForSession,
} from "../skill-exposure-report"

const sha = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex")

const SESSION = "ses-mps04c3-i3a"
const MATERIAL = "SKILL-MATERIAL::alpha::v1"
const VERSION = { id: "alpha", source: "repository", digest: sha(MATERIAL) }

afterEach(() => {
	releaseSkillExposureScope(SESSION)
})

function observeOneExposure(session: string, attemptId = "attempt-1"): void {
	const observer = skillExposureObserverForSession(session)
	observer.observedLoad?.({
		loadId: `${session}\u0000call_skill`,
		version: VERSION,
		materialDigest: sha(MATERIAL),
	})
	recordSkillExposureSubmission(session, attemptId, [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])
}

describe("MPS-04-C3 I3a — host-owned terminal cut", () => {
	it("BEFORE the cut the report is honestly unavailable with NULL totals, never a fabricated zero", () => {
		observeOneExposure(SESSION)
		const before = resolveSkillExposureReportForSession(SESSION)
		expect(before.coverage).toBe("unavailable")
		expect(before.totals).toBeNull()
		expect(before.markdown).toContain("NOT zero")
	})

	it("a PROVEN-COMPLETE cut publishes the populated counts and the version identity", () => {
		observeOneExposure(SESSION)
		const receipt = cutSkillExposureReportForSession(SESSION, {
			windowComplete: true,
		})
		expect(receipt.coverage).toBe("complete")
		expect(receipt.scopeId).toBe(SESSION)
		expect(receipt.totals?.loaded).toBe(1)
		expect(receipt.totals?.distinctExposedVersions).toBe(1)
		expect(receipt.totals?.uniqueRequestsWithSkillMaterial).toBe(1)
		expect(receipt.markdown).toContain("alpha")
		expect(receipt.markdown).toContain(VERSION.digest.slice(0, 12))
	})

	it("an UNPROVEN window is NOT declared complete — the cut stays unavailable", () => {
		observeOneExposure(SESSION)
		const receipt = cutSkillExposureReportForSession(SESSION, {
			windowComplete: false,
		})
		expect(receipt.coverage).toBe("unavailable")
		expect(receipt.totals).toBeNull()
	})

	it("a LATE event after the cut cannot change the emitted receipt or reopen the scope", () => {
		observeOneExposure(SESSION)
		const receipt = cutSkillExposureReportForSession(SESSION, {
			windowComplete: true,
		})
		const frozen = JSON.stringify(receipt)

		// A duplicate of the same attempt and a GENUINE later attempt arrive
		// after the terminal cut.
		recordSkillExposureSubmission(SESSION, "attempt-1", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])
		recordSkillExposureSubmission(SESSION, "attempt-2", [{ toolUseId: "call_skill", contentDigest: sha(MATERIAL) }])

		expect(JSON.stringify(receipt)).toBe(frozen)
		// The released scope cannot be silently reconstructed as complete.
		const afterwards = resolveSkillExposureReportForSession(SESSION)
		expect(afterwards.coverage).toBe("unavailable")
		expect(afterwards.totals).toBeNull()
	})

	it("an unobserved or blank scope yields an explicit unavailable receipt and never throws", () => {
		const unknown = cutSkillExposureReportForSession("ses-never-observed-i3a", {
			windowComplete: true,
		})
		expect(unknown.coverage).toBe("unavailable")
		expect(unknown.totals).toBeNull()

		const blank = cutSkillExposureReportForSession(undefined, {
			windowComplete: true,
		})
		expect(blank.coverage).toBe("unavailable")
		expect(blank.totals).toBeNull()
	})
})
