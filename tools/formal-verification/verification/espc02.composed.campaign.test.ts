// ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01 — FOCUSED
// CAMPAIGN RUNNER / AGGREGATOR CONTROLS.
//
// Every phase result constructed here is a SYNTHETIC fixture: it exercises the
// runner's fail-closed aggregation, CLI confinement and custody seams. None of
// it is a proof-execution claim, and no fixture in this file qualifies the
// composed campaign — a composed PASS only exists from an actual invocation
// whose nine stages really executed.
//
// Run with: bun test tools/formal-verification/verification/espc02.composed.campaign.test.ts
import { describe, expect, it } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

import {
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_FILENAME,
	ESPC02_FINAL_PHASE_ID,
	ESPC02_FROZEN_CUSTODY_ROOTS,
	aggregateComposedQualification,
	checkGitSubject,
	parseCampaignArgs,
	resolveConfinedOutputDir,
	type ComposedPhaseResult,
	verifyFrozenCustodyRoot,
} from "./espc02.composed.campaign";

const REPO_ROOT = join(import.meta.dir, "../../..");

/** A SYNTHETIC PASS stage fixture — never a proof-execution claim. */
function syntheticPass(phaseId: string): ComposedPhaseResult {
	return {
		phaseId,
		required: true,
		status: "PASS",
		command: { argv: ["synthetic-fixture", phaseId], cwd: REPO_ROOT, exit: 0, signal: null },
		executionCount: 1,
		expected: { fixture: "SYNTHETIC" },
		actual: { fixture: "SYNTHETIC" },
		artifacts: [],
		failureReasons: [],
	};
}

function syntheticAll(): ComposedPhaseResult[] {
	return ESPC02_COMPOSED_PHASE_ROSTER.map((id) => syntheticPass(id));
}

describe("composed verdict aggregation is strict and fail-closed", () => {
	it("accepts exactly the nine required stages, all executed and passing (SYNTHETIC fixture)", () => {
		const aggregation = aggregateComposedQualification(syntheticAll());
		expect(aggregation.status).toBe("PASS");
		expect(aggregation.reasons).toEqual([]);
		expect(aggregation.requiredPhases).toEqual([...ESPC02_COMPOSED_PHASE_ROSTER]);
		expect(aggregation.finalPhaseId).toBe(ESPC02_FINAL_PHASE_ID);
	});

	it("refuses a missing required stage", () => {
		const phases = syntheticAll().filter((phase) => phase.phaseId !== "F08_ADVERSE_MISSING" && phase.phaseId !== "CHILD_ADVERSE");
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain("MISSING_REQUIRED_PHASE:CHILD_ADVERSE");
	});

	it("refuses a duplicated stage", () => {
		const phases = [...syntheticAll(), syntheticPass("PARENT_MODEL")];
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain("DUPLICATE_PHASE:PARENT_MODEL");
	});

	it("refuses a NOT_EXECUTED / skipped stage", () => {
		const phases = syntheticAll().map((phase) =>
			phase.phaseId === "SHARED_WITNESSES"
				? {
						...phase,
						status: "NOT_EXECUTED" as const,
						command: null,
						executionCount: 0,
						failureReasons: ["ADAPTER_NOT_IMPLEMENTED_IN_THIS_INCREMENT"],
					}
				: phase,
		);
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain("PHASE_NOT_PASS:SHARED_WITNESSES:NOT_EXECUTED");
		expect(aggregation.reasons).toContain("PHASE_NOT_EXECUTED:SHARED_WITNESSES");
		expect(aggregation.reasons).toContain("MISSING_COMMAND_IDENTITY:SHARED_WITNESSES");
	});

	it("refuses a stage that passed its own status but reported a failure reason or nonzero exit", () => {
		const phases = syntheticAll().map((phase) =>
			phase.phaseId === "PARENT_MODEL"
				? { ...phase, failureReasons: ["SYNTHETIC_FAILURE_REASON"] }
				: phase.phaseId === "F02_MODEL"
					? { ...phase, command: { argv: ["x"], cwd: REPO_ROOT, exit: 4, signal: null } }
					: phase,
		);
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain("PHASE_FAILURE_REASON:PARENT_MODEL:SYNTHETIC_FAILURE_REASON");
		expect(aggregation.reasons).toContain("PHASE_NONZERO_EXIT:F02_MODEL:4");
	});

	it("refuses a caller-supplied FINAL_COMPOSED_QUALIFICATION", () => {
		const phases = [...syntheticAll(), syntheticPass(ESPC02_FINAL_PHASE_ID)];
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${ESPC02_FINAL_PHASE_ID}`);
	});

	it("refuses an unknown stage and a malformed result", () => {
		const phases = [
			...syntheticAll(),
			syntheticPass("NOT_A_ROSTER_PHASE"),
			{ ...syntheticPass("SHARED_WITNESSES"), phaseId: "", required: true },
		];
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain("UNKNOWN_PHASE:NOT_A_ROSTER_PHASE");
		expect(aggregation.reasons).toContain("MALFORMED_PHASE_RESULT:missing-phase-id");
	});
});
