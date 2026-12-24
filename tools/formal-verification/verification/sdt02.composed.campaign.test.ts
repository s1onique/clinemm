/**
 * ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01
 *
 * FOCUSED tests for the SDT-02 composed campaign runner: family identity, the
 * canonical roster + real value-import closure completeness, the fixed phase
 * roster and derived aggregation, CLI admission, confined output-directory
 * refusal, the Dafny summary parsers, oracle population comparison, adverse
 * control identities and frozen-custody classification.
 *
 * Evidence class: SYNTHETIC (unit controls) + SYNTHETIC_REAL (real repository
 * closure and real frozen manifests). No LIVE claim.
 */
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const REPO_ROOT = resolve(__dirname, "../../..");

import {
	SDT02_ADVERSE_EXPECTATIONS,
	SDT02_COMPOSED_ACT_ID,
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_EVIDENCE_ROOT,
	SDT02_COMPOSED_PHASE_ROSTER,
	SDT02_COMPOSED_RECEIPT_FILENAME,
	SDT02_COMPOSED_RECEIPT_SCHEMA,
	SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT02_COMPOSED_SCOPE,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_COMPOSED_SUBJECT_ID,
	SDT02_EXECUTION_OWNER_ACT_ID,
	SDT02_FINAL_PHASE_ID,
	SDT02_FROZEN_CUSTODY_ROOTS,
	SDT02_MODEL_EXPECTATIONS,
	SDT02_ORACLE_EXPECTATIONS,
	SDT02_PHASE_EXPECTED_EXIT,
	SDT02_WITNESS_FILES,
	SDT02_WITNESS_TOTAL,
	aggregateComposedQualification,
	checkGitSubject,
	compareOraclePopulation,
	computeSdt02ValueImportClosure,
	extractOracleRows,
	normalizedRowsSha256,
	parseCampaignArgs,
	parseDafnyAuditFindings,
	parseDafnyVerifySummary,
	measureSourceInputs,
	resolveConfinedOutputDir,
	sdt02ClosureCompletenessFailures,
	sdt02DescriptorSourceFailures,
	verifyFrozenCustodyRoot,
	type Sdt02PhaseResult,
} from "./sdt02.composed.campaign.ts";
import { SDT02_CLOSURE_ENTRIES, SDT02_WITNESS_FILE_TITLES } from "./sdt02.composed.roster.ts";

function passingPhase(phaseId: string, over: Partial<Sdt02PhaseResult> = {}): Sdt02PhaseResult {
	const expectedExit = SDT02_PHASE_EXPECTED_EXIT[phaseId as keyof typeof SDT02_PHASE_EXPECTED_EXIT] ?? 0;
	return {
		phaseId,
		required: true,
		status: "PASS",
		commands: [
			{
				argv: ["x"],
				cwd: REPO_ROOT,
				exit: expectedExit,
				signal: null,
				timedOut: false,
				spawnFailed: false,
				startedAt: "2026-01-01T00:00:00.000Z",
				finishedAt: "2026-01-01T00:00:00.000Z",
				durationMs: 1,
				stdoutSha256: "0".repeat(64),
				stderrSha256: "0".repeat(64),
			},
		],
		executionCount: 1,
		expected: {},
		actual: {},
		artifacts: [],
		failureReasons: [],
		...over,
	};
}

function allPassingPhases(): Sdt02PhaseResult[] {
	return SDT02_COMPOSED_PHASE_ROSTER.map((id) => passingPhase(id));
}

describe("SDT-02 composed family identity", () => {
	it("declares the canonical subject, scope, schema, version, binding kind, ACT and evidence root", () => {
		expect(SDT02_COMPOSED_SUBJECT_ID).toBe("sdt02.revision-safe-formatter");
		expect(SDT02_COMPOSED_SCOPE).toBe(
			"SDT-02 revision-safe formatter — composed formal-proof qualification campaign",
		);
		expect(SDT02_COMPOSED_RECEIPT_SCHEMA).toBe("SDT02_COMPOSED_PROOF_RECEIPT");
		expect(SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION).toBe("1.0.0");
		expect(SDT02_COMPOSED_BINDING_KIND).toBe("sdt02-composed-proof-receipt");
		expect(SDT02_COMPOSED_ACT_ID).toBe(
			"ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01",
		);
		expect(SDT02_EXECUTION_OWNER_ACT_ID).toBe(SDT02_COMPOSED_ACT_ID);
		expect(SDT02_COMPOSED_EVIDENCE_ROOT).toBe(
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01",
		);
		expect(SDT02_COMPOSED_RECEIPT_FILENAME).toBe("campaign-receipt.json");
	});

	it("fixes the four-phase roster order and the derived final phase id", () => {
		expect([...SDT02_COMPOSED_PHASE_ROSTER]).toEqual([
			"MODEL_VERIFY_AUDIT",
			"ORACLE_GENERATION",
			"CORRESPONDENCE_WITNESS",
			"ADVERSE",
		]);
		expect(SDT02_FINAL_PHASE_ID).toBe("FINAL_COMPOSED_QUALIFICATION");
		expect(SDT02_PHASE_EXPECTED_EXIT.ADVERSE).toBe(1);
		expect(SDT02_PHASE_EXPECTED_EXIT.MODEL_VERIFY_AUDIT).toBe(0);
	});

	it("declares ten proof inputs, five oracle anchors and twelve adverse controls", () => {
		expect(SDT02_MODEL_EXPECTATIONS.length).toBe(10);
		expect(SDT02_ORACLE_EXPECTATIONS.length).toBe(5);
		expect(SDT02_ADVERSE_EXPECTATIONS.length).toBe(12);
		expect(SDT02_MODEL_EXPECTATIONS.map((m) => m.verified)).toEqual([43, 3, 75, 3, 40, 1, 34, 1, 44, 1]);
		expect(SDT02_ORACLE_EXPECTATIONS.map((o) => o.rowCount)).toEqual([98, 117, 24, 22, 32]);
		expect(SDT02_FROZEN_CUSTODY_ROOTS.length).toBe(7);
	});
});

describe("SDT-02 canonical roster and real value-import closure", () => {
	it("real roster has zero omissions and the closure is complete over the real repository", () => {
		const closure = computeSdt02ValueImportClosure(REPO_ROOT);
		expect(closure.length).toBeGreaterThan(0);
		expect(sdt02ClosureCompletenessFailures(REPO_ROOT)).toEqual([]);
		expect(sdt02DescriptorSourceFailures(REPO_ROOT)).toEqual([]);
		const measured = measureSourceInputs(REPO_ROOT);
		expect(measured.failures).toEqual([]);
		expect(measured.entries.length).toBe(SDT02_COMPOSED_SOURCE_INPUTS.length);
		// No wildcard/folder binding: each roster path is one individual tracked file.
		for (const spec of SDT02_COMPOSED_SOURCE_INPUTS) {
			expect(spec.path.includes("*")).toBe(false);
			expect(spec.path.endsWith("/")).toBe(false);
		}
		expect(SDT02_CLOSURE_ENTRIES.length).toBe(18);
	});

	it("exact controlled omission is refused", () => {
		const closure = computeSdt02ValueImportClosure(REPO_ROOT);
		const victim = closure[0]!;
		const roster = SDT02_COMPOSED_SOURCE_INPUTS.filter((spec) => spec.path !== victim);
		const failures = sdt02ClosureCompletenessFailures(REPO_ROOT, roster);
		expect(failures).toContain(`SDT02_CLOSURE_ROSTER_INCOMPLETE:${victim}`);
	});

	it("equal-count duplicate substitution is refused", () => {
		const roster = [...SDT02_COMPOSED_SOURCE_INPUTS];
		// A closure member (a real .ts dependency) is the omitted victim, so BOTH
		// the duplicate binding and the closure omission are exercised at once.
		const victim = computeSdt02ValueImportClosure(REPO_ROOT)[0]!;
		const replacement = roster[0]!.path;
		const substituted = roster.map((spec) => (spec.path === victim ? { ...spec, path: replacement } : spec));
		expect(substituted.length).toBe(roster.length);
		// the descriptor guard refuses the duplicate binding ...
		const failures = sdt02DescriptorSourceFailures(REPO_ROOT, substituted);
		expect(failures.some((f) => f.startsWith("SDT02_SOURCE_INPUT_DUPLICATE"))).toBe(true);
		// ... and, because the omitted path left the roster, the closure guard
		// refuses the substitution as an incomplete roster too.
		expect(sdt02ClosureCompletenessFailures(REPO_ROOT, substituted)).toContain(
			`SDT02_CLOSURE_ROSTER_INCOMPLETE:${victim}`,
		);
	});
});

describe("SDT-02 witness roster identity", () => {
	it("binds six witness files and exactly 93 named test titles", () => {
		expect(SDT02_WITNESS_FILES.length).toBe(6);
		expect(SDT02_WITNESS_TOTAL).toBe(93);
		expect(SDT02_WITNESS_FILE_TITLES["src/sdk/revision-conditional-editor-mutation.test.ts"]!.length).toBe(41);
		expect(SDT02_WITNESS_FILE_TITLES["src/sdk/native-document-formatter.test.ts"]!.length).toBe(16);
		expect(SDT02_WITNESS_FILE_TITLES["src/sdk/sdt02c2c1c1.final-correspondence.witness.test.ts"]!.length).toBe(2);
		expect(SDT02_WITNESS_FILE_TITLES["src/sdk/sdt02c2c1c1.registered-composition.witness.test.ts"]!.length).toBe(9);
		expect(SDT02_WITNESS_FILE_TITLES["src/sdk/sdt02c2c1.registered-formatter-lifecycle.test.ts"]!.length).toBe(20);
		expect(SDT02_WITNESS_FILE_TITLES["src/sdk/sdt02c2c1c1.final-approval-authority.witness.test.ts"]!.length).toBe(5);
		const all = SDT02_WITNESS_FILES.flatMap((f) => [...(SDT02_WITNESS_FILE_TITLES[f] ?? [])]);
		expect(all).toHaveLength(93);
		expect(new Set(all).size).toBeGreaterThan(1);
	});

	it("retains the corrected SCOPE witness title and its control semantics", () => {
		const titles = SDT02_WITNESS_FILE_TITLES["src/sdk/sdt02c2c1c1.final-approval-authority.witness.test.ts"]!;
		expect(titles).toContain(
			"SCOPE: an out-of-scope (symlink escape) target is refused BEFORE the provider is dispatched",
		);
		expect(titles).toContain(
			"POSITIVE: approved decision through the real wrapper authorizes the registered tool end to end",
		);
	});
});

describe("SDT-02 fixed-phase aggregation (derived, fail-closed)", () => {
	it("derives PASS only when all four required phases executed and passed", () => {
		const agg = aggregateComposedQualification(allPassingPhases());
		expect(agg.status).toBe("PASS");
		expect(agg.reasons).toEqual([]);
		expect(agg.finalPhaseId).toBe(SDT02_FINAL_PHASE_ID);
	});

	it("refuses a caller-supplied FINAL_COMPOSED_QUALIFICATION result", () => {
		const phases = [...allPassingPhases(), passingPhase(SDT02_FINAL_PHASE_ID)];
		const agg = aggregateComposedQualification(phases);
		expect(agg.status).toBe("FAIL");
		expect(agg.reasons).toContain(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${SDT02_FINAL_PHASE_ID}`);
	});

	it("refuses a missing, duplicated or unknown phase", () => {
		const missing = allPassingPhases().filter((p) => p.phaseId !== "ADVERSE");
		expect(aggregateComposedQualification(missing).reasons).toContain("MISSING_REQUIRED_PHASE:ADVERSE");
		const duplicated = [...allPassingPhases(), passingPhase("ADVERSE")];
		expect(aggregateComposedQualification(duplicated).reasons).toContain("DUPLICATE_PHASE:ADVERSE");
		const unknown = [...allPassingPhases(), passingPhase("SELECTIVE_ENROLLMENT")];
		expect(aggregateComposedQualification(unknown).reasons).toContain("UNKNOWN_PHASE:SELECTIVE_ENROLLMENT");
	});

	it("refuses a NOT_EXECUTED phase, a non-PASS phase and an unexpected child exit", () => {
		const notExecuted = allPassingPhases().map((p) =>
			p.phaseId === "ORACLE_GENERATION" ? { ...p, status: "NOT_EXECUTED" as const, executionCount: 0 } : p,
		);
		const r1 = aggregateComposedQualification(notExecuted).reasons;
		expect(r1).toContain("PHASE_NOT_PASS:ORACLE_GENERATION:NOT_EXECUTED");
		expect(r1).toContain("PHASE_NOT_EXECUTED:ORACLE_GENERATION");
		const wrongExit = allPassingPhases().map((p) =>
			p.phaseId === "ADVERSE"
				? { ...p, commands: [{ ...p.commands[0]!, exit: 0 }] }
				: p,
		);
		expect(aggregateComposedQualification(wrongExit).reasons.some((r) => r.startsWith("PHASE_COMMAND_EXIT:ADVERSE"))).toBe(
			true,
		);
		const withReason = allPassingPhases().map((p) =>
			p.phaseId === "ADVERSE" ? { ...p, failureReasons: ["ADVERSE_MARKER_ABSENT:r3-replay"] } : p,
		);
		expect(aggregateComposedQualification(withReason).reasons).toContain(
			"PHASE_FAILURE_REASON:ADVERSE:ADVERSE_MARKER_ABSENT:r3-replay",
		);
	});
});

describe("SDT-02 CLI admission and confined output directory", () => {
	it("admits only --ref <40-hex> --out-dir <dir> and refuses anything else", () => {
		const good = parseCampaignArgs(["--ref", "a".repeat(40), "--out-dir", ".factory/evidence/x/campaign"]);
		expect(good.ok).toBe(true);
		expect(parseCampaignArgs(["--ref", "HEAD", "--out-dir", "x"]).errors).toContain("CLI_REF_NOT_FULL_COMMIT_SHA");
		expect(parseCampaignArgs(["--out-dir", "x"]).errors).toContain("CLI_MISSING_REQUIRED:--ref");
		expect(parseCampaignArgs(["--ref", "a".repeat(40)]).errors).toContain("CLI_MISSING_REQUIRED:--out-dir");
		expect(parseCampaignArgs(["--ref", "a".repeat(40), "--out-dir", "x", "--command", "rm -rf /"]).errors).toContain(
			"CLI_UNKNOWN_ARGUMENT:--command",
		);
		expect(parseCampaignArgs(["--ref", "a".repeat(40), "--ref", "b".repeat(40), "--out-dir", "x"]).errors).toContain(
			"CLI_DUPLICATE_FLAG:--ref",
		);
	});

	it("refuses traversal, escape, the evidence root itself, a sealed predecessor root and a non-fresh directory", () => {
		const within = ".factory/evidence/ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01/fresh-run";
		expect(resolveConfinedOutputDir(REPO_ROOT, within).ok).toBe(true);
		const traversal = resolveConfinedOutputDir(REPO_ROOT, `${within}/../escape`);
		expect(traversal.ok).toBe(false);
		expect(resolveConfinedOutputDir(REPO_ROOT, ".factory/evidence/other-act/run").ok).toBe(false);
		expect(
			resolveConfinedOutputDir(REPO_ROOT, SDT02_COMPOSED_EVIDENCE_ROOT).ok,
		).toBe(false);
		expect(
			resolveConfinedOutputDir(
				REPO_ROOT,
				`${SDT02_FROZEN_CUSTODY_ROOTS[6]}/campaign`,
			).ok,
		).toBe(false);
		const stale = mkdtempSync(join(tmpdir(), "sdt02-confine-"));
		try {
			const actRoot = join(stale, SDT02_COMPOSED_EVIDENCE_ROOT);
			mkdirSync(join(actRoot, "occupied"), { recursive: true });
			writeFileSync(join(actRoot, "occupied", "stale.txt"), "stale");
			const nonFresh = resolveConfinedOutputDir(stale, `${SDT02_COMPOSED_EVIDENCE_ROOT}/occupied`);
			expect(nonFresh.ok).toBe(false);
			if (!nonFresh.ok) expect(nonFresh.reasons).toContain("OUT_DIR_NOT_FRESH");
		} finally {
			rmSync(stale, { recursive: true, force: true });
		}
	});
});

describe("SDT-02 Dafny summary parsers", () => {
	it("parses the verify summary line and refuses an absent summary", () => {
		const ok = parseDafnyVerifySummary("Dafny program verifier finished with 43 verified, 0 errors\n");
		expect(ok).toEqual({ verified: 43, errors: 0, timeouts: 0 });
		expect(parseDafnyVerifySummary("Dafny program verifier did not attempt verification")).toBeNull();
		const withErrors = parseDafnyVerifySummary("Dafny program verifier finished with 40 verified, 2 errors");
		expect(withErrors?.errors).toBe(2);
	});

	it("parses the audit findings count independently of exit status", () => {
		expect(parseDafnyAuditFindings("Dafny auditor completed with 0 findings")).toBe(0);
		expect(parseDafnyAuditFindings("Dafny auditor completed with 3 findings")).toBe(3);
		expect(parseDafnyAuditFindings("no auditor output")).toBeNull();
	});
});

describe("SDT-02 oracle population comparison", () => {
	const anchor = ["SDT02X|a|v=1", "SDT02X|b|v=2", "SDT02X|c|v=3"];

	it("extracts only lines beginning with the row family prefix, preserving order", () => {
		const text = "noise\nSDT02X|a|v=1\n  SDT02X|b|v=2  \nother\nSDT02X|c|v=3\n";
		expect(extractOracleRows(text, "SDT02")).toEqual(anchor);
		expect(normalizedRowsSha256(anchor)).toBe(
			// deterministic: UTF-8, LF joined rows plus final LF
			createHash("sha256").update(`${anchor.join("\n")}\n`).digest("hex"),
		);
	});

	it("detects a missing row, an extra row, a duplicate row and a mismatch", () => {
		expect(compareOraclePopulation(anchor.slice(0, 2), anchor).missing).toBe(1);
		expect(compareOraclePopulation([...anchor, "SDT02X|d|v=4"], anchor).extra).toBe(1);
		expect(compareOraclePopulation([anchor[0]!, anchor[0]!, anchor[1]!, anchor[2]!], anchor).duplicate).toBe(1);
		const mutated = [anchor[0]!, "SDT02X|b|v=9", anchor[2]!];
		const cmp = compareOraclePopulation(mutated, anchor);
		expect(cmp.missing).toBe(1);
		expect(cmp.extra).toBe(1);
		expect(cmp.mismatches).toBe(1);
		// Ordered comparison: a pure reordering is a mismatch even with equal sets.
		expect(compareOraclePopulation([anchor[1]!, anchor[0]!, anchor[2]!], anchor).mismatches).toBe(2);
	});
});

describe("SDT-02 twelve adverse control identities", () => {
	it("binds twelve unique controls with their required semantic markers and lineage", () => {
		expect(SDT02_ADVERSE_EXPECTATIONS).toHaveLength(12);
		expect(new Set(SDT02_ADVERSE_EXPECTATIONS.map((c) => c.id)).size).toBe(12);
		expect(new Set(SDT02_ADVERSE_EXPECTATIONS.map((c) => c.scriptRel)).size).toBe(12);
		const markers = SDT02_ADVERSE_EXPECTATIONS.map((c) => c.marker);
		expect(markers.some((m) => m.includes("CORRESPONDENCE_MISMATCH_DETECTED"))).toBe(true);
		expect(markers.some((m) => m.includes("TEMPORAL_BOUNDARY_MISMATCH_DETECTED"))).toBe(true);
		expect(markers.some((m) => m.includes("LIFECYCLE_CARDINALITY_MISMATCH_DETECTED"))).toBe(true);
		expect(markers.some((m) => m.includes("AUTHORITY_BINDING_MISMATCH_DETECTED"))).toBe(true);
		expect(markers.some((m) => m.includes("DEFAULT_REGISTRY_DISCONNECT_MISMATCH_DETECTED"))).toBe(true);
		expect(markers.some((m) => m.includes("REPLAY_RECAPTURE_MISMATCH_DETECTED"))).toBe(true);
		expect(markers.some((m) => m.includes("NEGATIVE_CONTROL_DISCRIMINATED"))).toBe(true);
		expect(markers.some((m) => m.includes("FAILED_AS_EXPECTED (mutation detected)"))).toBe(true);
		// Lineage is preserved separately for frozen historical copies.
		const frozen = SDT02_ADVERSE_EXPECTATIONS.filter((c) => c.lineage.startsWith("FROZEN_HISTORICAL_COPY"));
		expect(frozen).toHaveLength(6);
	});
});

describe("SDT-02 frozen custody classification", () => {
	it("seals the seven predecessor roots with zero evidence-owned digest failures", () => {
		let totalEvidence = 0;
		for (const root of SDT02_FROZEN_CUSTODY_ROOTS) {
			const report = verifyFrozenCustodyRoot(REPO_ROOT, root);
			expect(report.failures).toEqual([]);
			expect(report.manifestSha256).not.toBeNull();
			totalEvidence += report.evidenceEntries;
		}
		expect(totalEvidence).toBeGreaterThan(0);
	});

	it("types superseded historical PRODUCTION manifest entries without refusing", () => {
		const c1 = verifyFrozenCustodyRoot(REPO_ROOT, SDT02_FROZEN_CUSTODY_ROOTS[0]);
		expect(c1.failures).toEqual([]);
		expect(c1.historicalProductionSuperseded).toContain(
			"apps/vscode/src/sdk/revision-conditional-editor-mutation.ts",
		);
	});

	it("refuses an unreadable manifest rather than passing silently", () => {
		const report = verifyFrozenCustodyRoot(tmpdir(), "no-such-root");
		expect(report.failures[0]).toContain("FROZEN_MANIFEST_UNREADABLE");
	});
});

describe("SDT-02 exact-subject Git admission", () => {
	it("refuses an unresolved qualifying ref and reports the real HEAD", () => {
		const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim();
		const report = checkGitSubject(REPO_ROOT, head, ".factory/evidence/none/run");
		expect(report.head).toBe(head);
		expect(report.failures.some((f) => f.startsWith("QUALIFYING_REF_MISMATCH"))).toBe(false);
		const wrong = checkGitSubject(REPO_ROOT, "0".repeat(40), ".factory/evidence/none/run");
		expect(wrong.failures.some((f) => f.startsWith("QUALIFYING_REF_MISMATCH"))).toBe(true);
	});
});
