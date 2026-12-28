// ACT-CLINEMM-MPS-04-C5 (W1a) — the FALSE-COMPLETE COVERAGE RED WITNESS.
//
// This file is the executable RED for the defect the C5 route/metric coverage
// contract closes. It drives the REAL receiving seams — the real slash-command
// expansion boundary and the real provider-submission observation intake — and
// asserts the TRUTHFUL V1 contract. On the incumbent source it FAILS, which is
// the point: the current coverage authority treats positive ATTACHMENT of every
// applicable route as a complete window, which cannot be evidence that every
// METRIC was observed, and the submission intake drops the runtime's digest
// loss/undigested accounting entirely when no tool result survived the cap.
//
// Two defects are witnessed here:
//
//   A. TRUSTED-USER EXPANSION looks like full coverage. A user-only skill is
//      really expanded (attempt + load observed on `user-expansion`) and the
//      submitted exposure of that constructed prompt material is NEVER observed
//      — it is unmeasurable in V1. Yet `skillExposureWindowFacts` already says
//      the window is COMPLETE, and the receipt would present that as a
//      complete observed window.
//
//   B. PROVIDER SUBMISSION LOSS is dropped. The runtime reports
//      `toolResultDigestTruncatedCount` / `toolResultUndigestedCount`, but the
//      extension intake returns early on an empty `toolResults` list. A zero
//      result list with nonzero loss is therefore read as "nothing exposed",
//      which is an unwarranted exact zero.

import type { AvailableRuntimeCommand } from "@cline/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { modelBehaviorTraceSink } from "../model-behavior-trace-runtime"
import { releaseSkillExposureCoverage, skillExposureWindowFacts } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	beginUserExpansionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
} from "../skill-exposure-report"
import { expandSlashCommands } from "../slash-command-expansion"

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

const SESSION_ID = "SESSION-MPS04-C5-I1-FALSE-COMPLETE"

/** A real user-only skill: the model channel can never serve it, so the host
 * expands it at the trusted user-command entry. */
function userOnlySkill(name: string, instructions: string): AvailableRuntimeCommand {
	return { id: name, name, instructions, kind: "skill", invocationMode: "user-only" }
}

afterEach(() => {
	releaseSkillExposureScope(SESSION_ID)
	releaseSkillExposureCoverage(SESSION_ID)
})

describe("MPS-04-C5 W1a — false-complete coverage defects", () => {
	it("A — a real trusted-user expansion does NOT establish submitted exposure, yet the window is already COMPLETE", () => {
		// Both applicable routes attached exactly as production attaches them.
		beginSessionSkillExposureObservation(SESSION_ID)
		const userObserver = beginUserExpansionSkillExposureObservation(SESSION_ID)
		expect(userObserver).toBeDefined()

		// Drive the REAL expansion boundary. This is a user-only skill, so it is
		// genuinely substituted and the trusted-user route observes an attempt
		// and a LOAD (material CONSTRUCTED — never submitted exposure).
		const expanded = expandSlashCommands("/alpha-only run the task", [userOnlySkill("alpha-only", "ALPHA-BODY")], {
			skillInvocationObserver: userObserver,
			userExpansionId: `${SESSION_ID}\u0000exp-alpha-1`,
		})
		expect(expanded).toContain("ALPHA-BODY")

		// No provider submission of that expanded prompt material was observed
		// (V1 has no user-message handoff provenance), so the trusted-user
		// SUBMITTED EXPOSURE metric was never measured.
		const facts = skillExposureWindowFacts(SESSION_ID)
		// TRUTHFUL V1: a window cannot be complete when an applicable metric of
		// an applicable route was never observed.
		expect(facts.windowComplete).toBe(false)

		// And a cut receipt must not present the trusted-user exposure as a
		// measured zero: it is unavailable in V1.
		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).not.toBe("complete")
	})

	it("B — provider submission with ZERO retained tool results and NONZERO digest loss is not an exact zero", () => {
		beginSessionSkillExposureObservation(SESSION_ID)
		beginUserExpansionSkillExposureObservation(SESSION_ID)

		const submission = modelBehaviorTraceSink.onProviderSubmission
		expect(typeof submission).toBe("function")
		const observe = submission as unknown as (observation: unknown) => void
		// The runtime reported digest loss and undigested results, but NO tool
		// result survived the cap, so `toolResults` is empty.
		observe({
			sessionId: SESSION_ID,
			modelRequestId: "attempt-loss-1",
			payload: {
				providerMessageCount: 3,
				toolResults: [],
				toolResultDigestTruncatedCount: 2,
				toolResultUndigestedCount: 1,
			},
		})

		// A zero result list with nonzero loss is NOT evidence of no exposure.
		// The affected direct exposure coverage must downgrade, so the window
		// cannot be reported as an exact complete zero.
		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)

		const receipt = cutHostSkillExposureReportForSession(SESSION_ID)
		expect(receipt.coverage).not.toBe("complete")
	})

	it("B2 — provider submission with ONE retained result and NONZERO loss still downgrades coverage", () => {
		beginSessionSkillExposureObservation(SESSION_ID)
		beginUserExpansionSkillExposureObservation(SESSION_ID)

		const observe = modelBehaviorTraceSink.onProviderSubmission as unknown as (observation: unknown) => void
		observe({
			sessionId: SESSION_ID,
			modelRequestId: "attempt-loss-2",
			payload: {
				providerMessageCount: 3,
				toolResults: [{ toolUseId: "call_skill", contentDigest: "d0", contentBytes: 8 }],
				toolResultDigestTruncatedCount: 1,
				toolResultUndigestedCount: 0,
			},
		})

		// Loss occurred on a partially-observed request: exposure coverage is at
		// best an OBSERVED LOWER BOUND, so the window is not complete.
		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
	})

	it("C — a plain direct submission with NO loss and NO user-expansion exposure is still not a complete all-route window", () => {
		// Direct route fully observed through the normal path.
		beginSessionSkillExposureObservation(SESSION_ID)
		recordSkillExposureSubmission(SESSION_ID, "attempt-clean-1", [{ toolUseId: "call_skill", contentDigest: "d1" }])
		// Trusted-user route attached but its submitted exposure NEVER observed.
		beginUserExpansionSkillExposureObservation(SESSION_ID)

		// The direct observation must survive (useful subset), but the GLOBAL
		// window must NOT be claimed complete while the trusted-user submitted
		// exposure metric is unobservable.
		const facts = skillExposureWindowFacts(SESSION_ID)
		expect(facts.windowComplete).toBe(false)
	})
})
