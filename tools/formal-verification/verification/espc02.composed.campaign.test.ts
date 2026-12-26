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
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

import {
	ESPC02_C14_EXECUTION_OWNER_ACT_ID,
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_FILENAME,
	ESPC02_COMPOSED_SOURCE_INPUTS,
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_FINAL_PHASE_ID,
	ESPC02_FROZEN_CURRENT_DIGEST_ANCHORS,
	ESPC02_FROZEN_CUSTODY_ROOTS,
	ESPC02_HISTORICAL_DIGEST_ANCHORS,
	ESPC02_PREDECESSOR_EVIDENCE_ROOT,
	ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID,
	aggregateComposedQualification,
	checkGitSubject,
	computeWitnessValueImportClosure,
	diffSourceMeasurements,
	isCanonicalManifestRowPath,
	measureSourceInputs,
	parseCampaignArgs,
	parseDafnyVerifySummary,
	resolveConfinedOutputDir,
	validateVitestReport,
	verifyFrozenCustodyManifest,
	witnessClosureCompletenessFailures,
	type CampaignContext,
	type ComposedPhaseResult,
	type VitestWitnessExpectation,
	verifyFrozenCustodyRoot,
} from "./espc02.composed.campaign";
import { classifyVerifierRun, declarationStarts } from "./vtk_rid.mutation-classifier";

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

	it("refuses a multi-command stage when any child command exited nonzero", () => {
		const phases = syntheticAll().map((phase) =>
			phase.phaseId === "F08_CORRESPONDENCE"
				? {
						...phase,
						commands: [
							{ argv: ["a"], cwd: REPO_ROOT, exit: 0, signal: null },
							{ argv: ["b"], cwd: REPO_ROOT, exit: 1, signal: null },
						],
					}
				: phase,
		);
		const aggregation = aggregateComposedQualification(phases);
		expect(aggregation.status).toBe("FAIL");
		expect(aggregation.reasons).toContain("PHASE_COMMAND_NONZERO_EXIT:F08_CORRESPONDENCE:1:1");
	});
});

// A SYNTHETIC vitest report fixture in the pinned vitest 4.1.10 JSON shape.
function syntheticReport(options: {
	startTime: number;
	titles: Array<{ title: string; status: string }>;
	fileName?: string;
}) {
	return {
		numTotalTestSuites: 1,
		numPassedTestSuites: 1,
		numFailedTestSuites: 0,
		numPendingTestSuites: 0,
		numTotalTests: options.titles.length,
		numPassedTests: options.titles.filter((entry) => entry.status === "passed").length,
		numFailedTests: options.titles.filter((entry) => entry.status === "failed").length,
		numPendingTests: options.titles.filter((entry) => entry.status === "skipped").length,
		numTodoTests: 0,
		startTime: options.startTime,
		success: options.titles.every((entry) => entry.status === "passed"),
		testResults: [
			{
				name: options.fileName ?? "/synthetic/src/a.test.ts",
				status: options.titles.every((entry) => entry.status === "passed") ? "passed" : "failed",
				assertionResults: options.titles.map((entry) => ({ title: entry.title, status: entry.status })),
			},
		],
	};
}

describe("named witness report validation refuses stale, foreign, missing and not-passed tests (SYNTHETIC fixtures)", () => {
	const expectation: VitestWitnessExpectation = {
		phaseTag: "WITNESS",
		packageRel: "sdk/packages/shared",
		reportFileName: "report.json",
		logFileName: "log.txt",
		expectedTotal: 2,
		files: [{ rel: "src/a.test.ts", titles: ["t1", "t2"] }],
	};
	const ctx = { invocationStartedAtMs: 2_000_000 } as unknown as CampaignContext;

	it("accepts a fresh, complete, all-passed report", () => {
		const failures: string[] = [];
		validateVitestReport(
			ctx,
			expectation,
			syntheticReport({
				startTime: 2_000_000,
				titles: [
					{ title: "t1", status: "passed" },
					{ title: "t2", status: "passed" },
				],
			}),
			[],
			failures,
		);
		expect(failures).toEqual([]);
	});

	it("refuses a stale report that predates the invocation", () => {
		const failures: string[] = [];
		validateVitestReport(
			ctx,
			expectation,
			syntheticReport({
				startTime: 1_000,
				titles: [
					{ title: "t1", status: "passed" },
					{ title: "t2", status: "passed" },
				],
			}),
			[],
			failures,
		);
		expect(failures).toContain("WITNESS_REPORT_NOT_FRESH:1000");
	});

	it("refuses a foreign report file", () => {
		const failures: string[] = [];
		validateVitestReport(
			ctx,
			expectation,
			syntheticReport({
				startTime: 2_000_000,
				fileName: "/synthetic/src/other.test.ts",
				titles: [
					{ title: "t1", status: "passed" },
					{ title: "t2", status: "passed" },
				],
			}),
			[],
			failures,
		);
		expect(failures.some((line) => line.startsWith("WITNESS_FOREIGN_REPORT_FILE"))).toBe(true);
		expect(failures).toContain("WITNESS_EXPECTED_FILE_ABSENT:src/a.test.ts");
	});

	it("refuses a missing or renamed named test and an unexpected replacement", () => {
		const failures: string[] = [];
		validateVitestReport(
			ctx,
			expectation,
			syntheticReport({
				startTime: 2_000_000,
				titles: [
					{ title: "t1", status: "passed" },
					{ title: "renamed-t2", status: "passed" },
				],
			}),
			[],
			failures,
		);
		expect(failures).toContain("WITNESS_NAMED_TEST_MISSING:t2");
		expect(failures).toContain("WITNESS_NAMED_TEST_UNEXPECTED:renamed-t2");
	});

	it("refuses a skipped or failed named test", () => {
		const failures: string[] = [];
		validateVitestReport(
			ctx,
			expectation,
			syntheticReport({
				startTime: 2_000_000,
				titles: [
					{ title: "t1", status: "passed" },
					{ title: "t2", status: "skipped" },
				],
			}),
			[],
			failures,
		);
		expect(failures).toContain("WITNESS_NAMED_TEST_NOT_PASSED:t2:skipped");
		expect(failures).toContain("WITNESS_SUCCESS_NOT_TRUE");
		expect(failures).toContain("WITNESS_PENDING_TESTS:1");
	});
});

describe("model result and source-drift seams (SYNTHETIC inputs)", () => {
	it("parses the pinned Dafny summary and refuses an absent one", () => {
		expect(parseDafnyVerifySummary("Dafny program verifier finished with 43 verified, 0 errors")).toEqual({
			verified: 43,
			errors: 0,
			timeouts: 0,
		});
		expect(parseDafnyVerifySummary("Dafny program verifier finished with 40 verified, 3 errors")).toEqual({
			verified: 40,
			errors: 3,
			timeouts: 0,
		});
		expect(parseDafnyVerifySummary("Dafny program verifier finished with 41 verified, 1 error, 1 time out")).toEqual({
			verified: 41,
			errors: 1,
			timeouts: 1,
		});
		expect(parseDafnyVerifySummary("error: something else")).toBeNull();
	});

	it("reports source drift when a required input digest changes between before and after", () => {
		const before = [
			{ path: "a.dfy", role: "model", sha256: "aaa" },
			{ path: "b.ts", role: "harness", sha256: "bbb" },
		];
		const after = [
			{ path: "a.dfy", role: "model", sha256: "ccc" },
			{ path: "b.ts", role: "harness", sha256: "bbb" },
		];
		expect(diffSourceMeasurements(before, after)).toEqual(["SOURCE_INPUT_DRIFT:a.dfy"]);
		expect(diffSourceMeasurements(before, before)).toEqual([]);
	});

	it("distinguishes a genuine semantic verification failure from a nonsemantic tool failure", () => {
		const mutated = "lemma F01_AuthoritySafety() ensures false\nfunction Other(): int { 1 }";
		const decls = declarationStarts(mutated);
		const semantic = classifyVerifierRun(
			{
				status: 4,
				signal: null,
				spawnFailed: false,
				timedOut: false,
				out: [
					"/tmp/mut.dfy(1,0): Error: a postcondition could not be proved on this return path",
					"Dafny program verifier finished with 40 verified, 1 error",
				].join("\n"),
				mutatedFile: "/tmp/mut.dfy",
			},
			"F01_AuthoritySafety",
			decls,
		);
		expect(semantic.verdict).toBe("EXPECTED_SEMANTIC_REJECTION");
		const parseError = classifyVerifierRun(
			{
				status: 4,
				signal: null,
				spawnFailed: false,
				timedOut: false,
				out: [
					"/tmp/mut.dfy(1,0): Error: a postcondition could not be proved on this return path",
					"Dafny program verifier finished with 40 verified, 1 error",
					"parse errors detected",
				].join("\n"),
				mutatedFile: "/tmp/mut.dfy",
			},
			"F01_AuthoritySafety",
			decls,
		);
		expect(parseError.verdict).toBe("NOT_SEMANTIC_KILL");
		const timeout = classifyVerifierRun(
			{
				status: 4,
				signal: null,
				spawnFailed: false,
				timedOut: false,
				out: [
					"/tmp/mut.dfy(1,0): Error: Verification of 'F01_AuthoritySafety' timed out after 120 seconds",
					"Dafny program verifier finished with 40 verified, 0 errors, 1 time out",
				].join("\n"),
				mutatedFile: "/tmp/mut.dfy",
			},
			"F01_AuthoritySafety",
			decls,
		);
		expect(timeout.verdict).toBe("NOT_EXPECTED_REJECTION");
	});
});

describe("output confinement refuses cross-root evidence overwrite", () => {
	it("accepts an ACT-owned directory inside the repository", () => {
		const result = resolveConfinedOutputDir(
			REPO_ROOT,
			".factory/evidence/ACT-CLINEMM-SYNTHETIC-CONTROL/campaign",
		);
		expect(result.ok).toBe(true);
	});

	it("refuses a path outside the repository", () => {
		const result = resolveConfinedOutputDir(REPO_ROOT, "/tmp/not-confined-output");
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.reasons).toContain("OUT_DIR_OUTSIDE_REPOSITORY");
	});

	it("refuses every protected frozen evidence root", () => {
		for (const root of ESPC02_FROZEN_CUSTODY_ROOTS) {
			const result = resolveConfinedOutputDir(REPO_ROOT, `${root}/overwrite-attempt`);
			expect(result.ok).toBe(false);
			if (!result.ok) expect(result.reasons).toContain(`OUT_DIR_INSIDE_PROTECTED_ROOT:${root}`);
		}
	});

	it("refuses an output directory that already holds a receipt (stale output)", () => {
		// Isolated temp repo root so the control never writes into the real
		// checkout (avoids sandbox EPERM on a fixture directory).
		const fakeRepo = mkdtempSync(join(tmpdir(), "espc02-campaign-stale-"));
		try {
			const inside = join(fakeRepo, ".espc02-stale-control");
			mkdirSync(inside, { recursive: true });
			writeFileSync(join(inside, ESPC02_COMPOSED_RECEIPT_FILENAME), "{}");
			const result = resolveConfinedOutputDir(fakeRepo, ".espc02-stale-control");
			expect(result.ok).toBe(false);
			if (!result.ok) expect(result.reasons).toContain("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
		} finally {
			rmSync(fakeRepo, { recursive: true, force: true });
		}
	});

	it("refuses traversal, symlink escape, stale phases, non-fresh dirs and the predecessor root", () => {
		const fakeRepo = mkdtempSync(join(tmpdir(), "espc02-campaign-confine-"));
		try {
			const traversal = resolveConfinedOutputDir(fakeRepo, "a/../b");
			expect(traversal.ok).toBe(false);
			if (!traversal.ok) expect(traversal.reasons).toContain("OUT_DIR_CONTAINS_TRAVERSAL");

			const withPhases = join(fakeRepo, "campaign");
			mkdirSync(join(withPhases, "phases"), { recursive: true });
			const stalePhases = resolveConfinedOutputDir(fakeRepo, "campaign");
			expect(stalePhases.ok).toBe(false);
			if (!stalePhases.ok) {
				expect(stalePhases.reasons).toContain("STALE_PHASE_ARTIFACTS_PRESENT_IN_OUT_DIR");
				expect(stalePhases.reasons).toContain("OUT_DIR_NOT_FRESH");
			}

			const withJunk = join(fakeRepo, "another");
			mkdirSync(withJunk, { recursive: true });
			writeFileSync(join(withJunk, "leftover.txt"), "x");
			const notFresh = resolveConfinedOutputDir(fakeRepo, "another");
			expect(notFresh.ok).toBe(false);
			if (!notFresh.ok) expect(notFresh.reasons).toContain("OUT_DIR_NOT_FRESH");

			const pred = resolveConfinedOutputDir(REPO_ROOT, `${ESPC02_PREDECESSOR_EVIDENCE_ROOT}/campaign`);
			expect(pred.ok).toBe(false);
			if (!pred.ok) {
				expect(pred.reasons).toContain(`OUT_DIR_INSIDE_PROTECTED_ROOT:${ESPC02_PREDECESSOR_EVIDENCE_ROOT}`);
			}
		} finally {
			rmSync(fakeRepo, { recursive: true, force: true });
		}
	});
});

describe("invocation arguments are bounded and explicit", () => {
	it("requires --ref (full commit sha) and --out-dir and rejects unknown arguments", () => {
		expect(parseCampaignArgs([]).ok).toBe(false);
		expect(parseCampaignArgs(["--ref", "abc"]).errors).toContain("CLI_REF_NOT_FULL_COMMIT_SHA");
		const ok = parseCampaignArgs(["--ref", "a".repeat(40), "--out-dir", ".factory/x"]);
		expect(ok.ok).toBe(true);
		expect(ok.ref).toBe("a".repeat(40));
		const unknown = parseCampaignArgs(["--ref", "a".repeat(40), "--out-dir", ".factory/x", "--exec", "rm -rf /"]);
		expect(unknown.ok).toBe(false);
		expect(unknown.errors).toContain("CLI_UNKNOWN_ARGUMENT:--exec");
	});
});

describe("expanded source-input closure (W1)", () => {
	it("records the three directly exercised production seams and the four witness tests with roles", () => {
		const byPath = new Map(ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => [s.path, s.role] as const));
		expect(byPath.get("sdk/packages/agents/src/agent-runtime.ts")).toBe("production-seam:agent-runtime");
		expect(byPath.get("sdk/packages/agents/src/resource-admission.ts")).toBe("production-seam:resource-admission");
		expect(byPath.get("sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts")).toBe(
			"production-seam:session-runtime-orchestrator",
		);
		expect(byPath.get("sdk/packages/shared/src/agents/execution-stagnation.ts")).toBe(
			"production-seam:execution-stagnation",
		);
		expect(ESPC02_COMPOSED_SOURCE_INPUTS.length).toBeGreaterThanOrEqual(29);
		expect(new Set(ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => s.path)).size).toBe(
			ESPC02_COMPOSED_SOURCE_INPUTS.length,
		);
	});

	it("the witness value-import closure is fully covered by the canonical roster (no silent omission)", () => {
		expect(witnessClosureCompletenessFailures(REPO_ROOT)).toEqual([]);
		const closure = computeWitnessValueImportClosure(REPO_ROOT);
		expect(closure).toContain("sdk/packages/agents/src/agent-runtime.ts");
		expect(closure).toContain("sdk/packages/agents/src/resource-admission.ts");
		expect(closure).toContain("sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts");
		const roster = new Set(ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => s.path));
		for (const member of closure) expect(roster.has(member)).toBe(true);
	});

	it("material drift on EACH directly exercised production seam is reported (old omission would have missed it)", () => {
		for (const seam of [
			"sdk/packages/agents/src/agent-runtime.ts",
			"sdk/packages/agents/src/resource-admission.ts",
			"sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts",
		]) {
			const before = ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role, sha256: "aaa" }));
			const after = before.map((e) => (e.path === seam ? { ...e, sha256: "bbb" } : e));
			expect(diffSourceMeasurements(before, after)).toEqual([`SOURCE_INPUT_DRIFT:${seam}`]);
		}
	});

	it("distinguishes the campaign definition act from the new execution owner act", () => {
		// ACT-CLINEMM-ESPC-03-C1-C14-C2 — W2: the execution owner is rebound to THIS
		// act, while the campaign DEFINITION act is conserved verbatim and the
		// incumbent C14 owner is conserved as a HISTORICAL read identity.
		expect(ESPC02_EXECUTION_OWNER_ACT_ID).toBe(
			"ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01",
		);
		expect(ESPC02_C14_EXECUTION_OWNER_ACT_ID).toBe(
			"ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01",
		);
		expect(ESPC02_C14_EXECUTION_OWNER_ACT_ID).not.toBe(ESPC02_EXECUTION_OWNER_ACT_ID);
		expect(ESPC02_EXECUTION_OWNER_ACT_ID).not.toBe(
			"ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01",
		);
		// The PREVIOUS execution owner is conserved as a distinct historical
		// identity: it is never the executing act.
		expect(ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID).toBe(
			"ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1-ESPC-SELECTIVE-ROUTE-AND-ACCEPTED-CURRENT-CLOSURE-01",
		);
		expect(ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID).not.toBe(
			ESPC02_EXECUTION_OWNER_ACT_ID,
		);
	});
});

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C4 — W1 HISTORICAL CUSTODY / CURRENT SUBJECT SEPARATION
// A01 RED: old validator hashed CURRENT bytes for repo-relative historical rows.
// A02 GREEN: separated validator checks the HISTORICAL digest of the original
// Git blob at the pinned anchor commit; CURRENT-byte conservation stays only for
// frozen evidence. A03: tampering / ambiguity / missing anchor fail closed.
// Every fixture uses REAL committed Git objects (throwaway `git init` repo or
// the real checkout), never a stub.
// ============================================================================

function sha256Hex(buf: Buffer): string {
	return createHash("sha256").update(buf).digest("hex");
}

function gitRun(repo: string, args: string[]): string {
	const res = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
	if (res.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${res.stderr}`);
	return res.stdout;
}

function makeGitFixtureRepo(): { repo: string; commit: string; manifestDir: string; childPath: string; childDigest: string } {
	const repo = mkdtempSync(join(tmpdir(), "espc02-hist-custody-"));
	const childPath = "sdk/example/source.ts";
	const childDigest = sha256Hex(Buffer.from("export const value = 1;\n"));
	const manifestDir = ".factory/evidence/ACT-FIXTURE-HISTORICAL-ROOT";
	mkdirSync(join(repo, "sdk/example"), { recursive: true });
	mkdirSync(join(repo, manifestDir), { recursive: true });
	writeFileSync(join(repo, childPath), "export const value = 1;\n");
	writeFileSync(join(repo, manifestDir, "SHA256SUMS"), `${childDigest}  ${childPath}\n`);
	gitRun(repo, ["init", "-q"]);
	gitRun(repo, ["config", "user.email", "fixture@example.invalid"]);
	gitRun(repo, ["config", "user.name", "Fixture"]);
	gitRun(repo, ["add", "-A"]);
	gitRun(repo, ["commit", "-q", "-m", "fixture"]);
	const commit = gitRun(repo, ["rev-parse", "HEAD"]).trim();
	return { repo, commit, manifestDir, childPath, childDigest };
}

describe("W1 historical-custody / current-subject separation (REAL committed Git objects)", () => {
	it("legitimate successor passes: each protected root verifies at its original blob (A02 GREEN)", () => {
		for (const root of ESPC02_FROZEN_CUSTODY_ROOTS) {
			const report = verifyFrozenCustodyRoot(REPO_ROOT, root);
			expect(report.failures).toEqual([]);
			expect(report.entries).toBeGreaterThan(0);
		}
	});

	it("A01 RED discriminator: historical digest of execution-stagnation.ts != its current digest, yet the changed successor is accepted", () => {
		const root = ".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01";
		const historicalDigest = ESPC02_HISTORICAL_DIGEST_ANCHORS["sdk/packages/shared/src/agents/execution-stagnation.ts"]!;
		const currentDigest = sha256Hex(
			Buffer.from(readFileSync(join(REPO_ROOT, "sdk/packages/shared/src/agents/execution-stagnation.ts"))),
		);
		// The old current-byte binding (A01) would refuse because these differ.
		expect(currentDigest).not.toBe(historicalDigest);
		// The separated validator checks the historical object and accepts the successor.
		expect(verifyFrozenCustodyRoot(REPO_ROOT, root).failures).toEqual([]);
	});

	it("tampered historical manifest refused; unpinned root and wrong anchor commit fail closed", () => {
		const { repo, commit, manifestDir, childDigest, childPath } = makeGitFixtureRepo();
		try {
			const tampered = `${"0".repeat(64)}  ${childPath}\n`;
			expect(verifyFrozenCustodyManifest(repo, manifestDir, commit, tampered).failures).toContain(
				`FROZEN_MANIFEST_HISTORICAL_DRIFT:${manifestDir}`,
			);
			expect(verifyFrozenCustodyRoot(repo, ".factory/evidence/ACT-UNKNOWN-ROOT").failures[0]).toBe(
				"FROZEN_MANIFEST_UNREADABLE:.factory/evidence/ACT-UNKNOWN-ROOT/SHA256SUMS",
			);
			const manifest = `${childDigest}  ${childPath}\n`;
			const wrong = verifyFrozenCustodyManifest(repo, manifestDir, "f".repeat(40), manifest);
			expect(wrong.failures).toContain(`FROZEN_HISTORICAL_MANIFEST_ABSENT:${manifestDir}@${"f".repeat(40)}`);
		} finally {
			rmSync(repo, { recursive: true, force: true });
		}
	});
});
