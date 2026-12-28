// ACT-CLINEMM-MPS-04-C5 (W2/E03) — the trusted user-only expansion OCCURRENCE
// identity, minted at the actual expansion decision.
//
// E03 requires: a trusted explicit user-only expansion is measured in the actual
// host path with a STABLE expansion occurrence, while its submitted exposure is
// explicitly UNAVAILABLE. Production previously supplied the observer but no
// occurrence id, so a repeat/retry could inflate a count that could then not be
// claimed exact.
//
// This witness drives the REAL production expansion function
// (`expandSlashCommands`) with the REAL session-bound observer
// (`beginUserExpansionSkillExposureObservation`) and the REAL occurrence
// allocator the host now calls at the expansion decision
// (`nextUserExpansionOccurrenceId`).

import type { AvailableRuntimeCommand } from "@cline/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { releaseSkillExposureCoverage, skillExposureWindowFacts } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	beginUserExpansionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	releaseSkillExposureScope,
} from "../skill-exposure-report"
import { expandSlashCommands, MAX_USER_EXPANSION_OCCURRENCE, nextUserExpansionOccurrenceId } from "../slash-command-expansion"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const SESSION_ID = "SESSION-MPS04-C5-W2-E03-OCCURRENCE"

function userOnlySkill(name: string, instructions: string): AvailableRuntimeCommand {
	return { id: name, name, instructions, kind: "skill", invocationMode: "user-only" }
}

afterEach(() => {
	releaseSkillExposureScope(SESSION_ID)
	releaseSkillExposureCoverage(SESSION_ID)
})

describe("MPS-04-C5 W2/E03 — trusted-user expansion occurrence identity", () => {
	it("the bounded allocator omits an unverifiable identity instead of inventing one", () => {
		expect(nextUserExpansionOccurrenceId(SESSION_ID, 1)).toBe(`${SESSION_ID}\u0000user-expansion-1`)
		expect(nextUserExpansionOccurrenceId("   ", 1)).toBeUndefined()
		expect(nextUserExpansionOccurrenceId(undefined, 1)).toBeUndefined()
		expect(nextUserExpansionOccurrenceId(SESSION_ID, 0)).toBeUndefined()
		expect(nextUserExpansionOccurrenceId(SESSION_ID, -1)).toBeUndefined()
		expect(nextUserExpansionOccurrenceId(SESSION_ID, 1.5)).toBeUndefined()
		expect(nextUserExpansionOccurrenceId(SESSION_ID, MAX_USER_EXPANSION_OCCURRENCE + 1)).toBeUndefined()
	})

	it("a real user-only expansion records ONE attempt and ONE load under the minted occurrence; a repeat is deduplicated", () => {
		expect(beginSessionSkillExposureObservation(SESSION_ID)).toBeDefined()
		const observer = beginUserExpansionSkillExposureObservation(SESSION_ID)
		expect(observer).toBeDefined()
		// ACT-CLINEMM-MPS-05 (R01): positive per-route discovery observation for
		// the routes this witness attaches — the C5 source credited discovery
		// merely because the observer was attached.
		beginSessionSkillExposureObservation(SESSION_ID)?.observedDiscovery?.({
			route: "direct",
			modelAddressable: [],
			userOnly: [],
		})
		observer?.observedDiscovery?.({ route: "user-expansion", modelAddressable: [], userOnly: ["alpha-only"] })
		const commands = [userOnlySkill("alpha-only", "ALPHA-BODY")]
		const occurrence = nextUserExpansionOccurrenceId(SESSION_ID, 1)
		expect(occurrence).toBeDefined()

		const first = expandSlashCommands("/alpha-only do it", commands, {
			skillInvocationObserver: observer,
			userExpansionId: occurrence,
		})
		expect(first).toBe("ALPHA-BODY do it")

		// A REPEATED notification of the SAME occurrence (same id) must not inflate.
		expandSlashCommands("/alpha-only do it", commands, {
			skillInvocationObserver: observer,
			userExpansionId: occurrence,
		})

		const facts = skillExposureWindowFacts(SESSION_ID)
		// The trusted-user submitted exposure is structurally UNAVAILABLE in V1,
		// so the aggregate window is never claimed complete.
		expect(facts.windowComplete).toBe(false)

		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).toBe("observed-subset")
		expect(receipt.totals?.attempts).toBe(1)
		expect(receipt.totals?.selected).toBe(1)
		expect(receipt.totals?.loaded).toBe(1)
		// A genuine expansion is NOT submitted exposure.
		expect(receipt.totals?.uniqueRequestsWithSkillMaterial).toBe(0)
		const at = (route: string, metric: string) =>
			receipt.metricCoverage.find((row) => row.route === route && row.metric === metric)
		expect(at("user-expansion", "submitted-exposure")).toEqual({
			route: "user-expansion",
			metric: "submitted-exposure",
			coverage: "UNAVAILABLE",
			reason: "NO_USER_MESSAGE_HANDOFF_PROVENANCE",
		})
	})

	it("a GENUINE second expansion with a fresh occurrence counts as its own occurrence", () => {
		expect(beginSessionSkillExposureObservation(SESSION_ID)).toBeDefined()
		const observer = beginUserExpansionSkillExposureObservation(SESSION_ID)
		expect(observer).toBeDefined()
		const commands = [userOnlySkill("alpha-only", "ALPHA-BODY")]
		expandSlashCommands("/alpha-only one", commands, {
			skillInvocationObserver: observer,
			userExpansionId: nextUserExpansionOccurrenceId(SESSION_ID, 1),
		})
		expandSlashCommands("/alpha-only two", commands, {
			skillInvocationObserver: observer,
			userExpansionId: nextUserExpansionOccurrenceId(SESSION_ID, 2),
		})
		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.totals?.attempts).toBe(2)
		expect(receipt.totals?.loaded).toBe(2)
	})
})
