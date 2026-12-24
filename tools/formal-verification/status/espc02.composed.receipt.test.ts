// ACT-CLINEMM-CQ-06-C2-C2-C2-C2 — FOCUSED SYNTHETIC CONTROLS for the typed
// ESPC-02 composed receipt parser/validator (W2).
//
// Every fixture here is SYNTHETIC: it exercises the parser's fail-closed
// refusal discriminators. The only real committed bytes read are the pinned
// flake.lock (to reproduce the pinned toolchain identity in the fixture);
// nothing here is a proof-execution claim and no fixture qualifies the composed
// campaign.
//
// Run with: bun test tools/formal-verification/status/espc02.composed.receipt.test.ts
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_SCHEMA,
	ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ESPC02_COMPOSED_SCOPE,
	ESPC02_COMPOSED_SOURCE_INPUTS,
	ESPC02_COMPOSED_SUBJECT_ID,
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_FINAL_PHASE_ID,
} from "../verification/espc02.composed.campaign.ts";
import {
	ESPC02_COMPOSED_BINDING_KIND,
	ESPC02_PHASE_ARTIFACT_FILES,
	parseEspcComposedReceipt,
	type EspcComposedEvidenceView,
	type EspcComposedProvenance,
} from "./espc02.composed.receipt.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const COMMIT = "a".repeat(40);
const TREE = "b".repeat(40);
const OUT_DIR = ".factory/evidence/ACT-CLINEMM-SYNTHETIC-ESPC/CAMPAIGN";
const FLAKE_LOCK_TEXT = readFileSync(resolve(REPO_ROOT, "tools/formal-verification/flake.lock"), "utf8");
const FLAKE_LOCK_SHA = sha256(FLAKE_LOCK_TEXT);

function artifactTexts(phaseId: string): Record<string, string> {
	const paths: Record<string, string> = {};
	const set = (file: string, text: string) => {
		paths[`${OUT_DIR}/phases/${phaseId}/${file}`] = text;
	};
	for (const file of ESPC02_PHASE_ARTIFACT_FILES[phaseId as keyof typeof ESPC02_PHASE_ARTIFACT_FILES]) {
		if (!file.endsWith(".json")) set(file, `synthetic log for ${phaseId}/${file}\n`);
	}
	switch (phaseId) {
		case "F02_CORRESPONDENCE":
			set(
				"f02-correspondence.json",
				JSON.stringify({
					allMatch: true,
					evidenceLabel: "SYNTHETIC_REAL",
					rows: ["H1", "H2", "H3", "H4", "H5"].map((row) => ({
						row,
						match: true,
						steps: [{ match: true, assertions: [{ pass: true }] }],
					})),
				}),
			);
			break;
		case "PARENT_CORRESPONDENCE":
			set(
				"parent-correspondence.json",
				JSON.stringify({
					ok: true,
					rows: Array.from({ length: 13 }, (_, i) => ({
						row: `Q${String(i + 1).padStart(2, "0")}`,
						result: "MATCH",
					})),
				}),
			);
			break;
		case "F08_CORRESPONDENCE":
			set(
				"t-correspondence.json",
				JSON.stringify({
					allMatch: true,
					evidenceLabel: "SYNTHETIC_REAL",
					rows: ["T1", "T2", "T3", "T4"].map((row) => ({ row, status: "MATCH" })),
				}),
			);
			set("esr01-report.json", JSON.stringify({ success: true, numPassedTests: 12, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0 }));
			set("host-report.json", JSON.stringify({ success: true, numPassedTests: 11, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0 }));
			break;
		case "SHARED_WITNESSES":
			set("shared-witnesses-report.json", JSON.stringify({ success: true, numPassedTests: 16, numFailedTests: 0, numPendingTests: 0 }));
			break;
		case "PARENT_ADVERSE":
			set(
				"parent-mutants.json",
				JSON.stringify({
					allFailedAsIntended: true,
					mutants: [
						"M1-admit-unsupported-evidence",
						"M2-duplicate-buys-credit",
						"M3-unlimited-grace",
						"M4-terminal-below-threshold-or-with-authority",
						"M5-erase-admitted-evidence",
						"M6-empty-history-guard-restored",
					].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4, semanticFailures: ["synthetic"] })),
				}),
			);
			break;
		case "CHILD_ADVERSE":
			set(
				"child-mutants.json",
				JSON.stringify({
					allFailedAsIntended: true,
					version: "4.11.0",
					mutants: [
						"F02-M1-omit-eviction",
						"F08-M-T1-bypass-continuation-guards",
						"F08-M-T2-dispatch-after-applied-terminal",
					].map((id) => ({
						id,
						failedAsIntended: true,
						dafnyExit: 4,
						outputTail: "Dafny program verifier finished with 40 verified, 1 error",
					})),
				}),
			);
			break;
		default:
			break;
	}
	return paths;
}

function syntheticActual(phaseId: string): Record<string, unknown> {
	switch (phaseId) {
		case "PARENT_MODEL":
			return { verified: 43, errors: 0, timeouts: 0 };
		case "F02_MODEL":
			return { verified: 55, errors: 0, timeouts: 0 };
		case "F08_MODEL":
			return { verified: 42, errors: 0, timeouts: 0 };
		case "F02_CORRESPONDENCE":
			return { allMatch: true, rows: { H1: "MATCH", H2: "MATCH", H3: "MATCH", H4: "MATCH", H5: "MATCH" } };
		case "PARENT_CORRESPONDENCE":
			return {
				ok: true,
				rows: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`Q${String(i + 1).padStart(2, "0")}`, "MATCH"])),
			};
		case "SHARED_WITNESSES":
			return { passedTests: 16 };
		case "F08_CORRESPONDENCE":
			return {
				esr: { passedTests: 12 },
				host: { passedTests: 11 },
				correspondence: { allMatch: true, rows: { T1: "MATCH", T2: "MATCH", T3: "MATCH", T4: "MATCH" } },
			};
		case "PARENT_ADVERSE":
			return {
				allFailedAsIntended: true,
				mutants: Array.from({ length: 6 }, (_, i) => ({ id: `M${i + 1}`, failedAsIntended: true, dafnyExit: 4 })),
			};
		case "CHILD_ADVERSE":
			return {
				allFailedAsIntended: true,
				mutants: Array.from({ length: 3 }, (_, i) => ({ id: `C${i + 1}`, failedAsIntended: true, dafnyExit: 4 })),
			};
		default:
			return {};
	}
}

const DEFINITION_ACT = "ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01";

interface Fixture {
	receipt: Record<string, unknown>;
	evidence: EspcComposedEvidenceView;
	provenance: EspcComposedProvenance;
	artifactMap: Record<string, string>;
}

function buildFixture(): Fixture {
	const artifactMap: Record<string, string> = {};
	for (const phaseId of ESPC02_COMPOSED_PHASE_ROSTER) {
		Object.assign(artifactMap, artifactTexts(phaseId));
	}
	const evidence: EspcComposedEvidenceView = {
		readText: (p) => artifactMap[p] ?? null,
		sha256: (p) => (p in artifactMap ? sha256(artifactMap[p]!) : null),
	};
	const provenance: EspcComposedProvenance = {
		resolveTree: (c) => (c === COMMIT ? TREE : null),
		readBlobSha256: (c, p) =>
			c === COMMIT && p === "tools/formal-verification/flake.lock" ? FLAKE_LOCK_SHA : null,
		readBlobText: (c, p) =>
			c === COMMIT && p === "tools/formal-verification/flake.lock" ? FLAKE_LOCK_TEXT : null,
	};
	const sourceEntries = ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
		sha256: sha256(s.path),
	}));
	const phases = ESPC02_COMPOSED_PHASE_ROSTER.map((phaseId) => {
		const files = ESPC02_PHASE_ARTIFACT_FILES[phaseId];
		const artifacts = files.map((f) => {
			const p = `${OUT_DIR}/phases/${phaseId}/${f}`;
			return { path: p, sha256: sha256(artifactMap[p]!) };
		});
		const executionCount = phaseId === "F08_CORRESPONDENCE" ? 3 : 1;
		const cmd = { argv: ["synthetic", phaseId], cwd: REPO_ROOT, exit: 0, signal: null };
		const phase: Record<string, unknown> = {
			phaseId,
			required: true,
			status: "PASS",
			command: cmd,
			executionCount,
			expected: {},
			actual: syntheticActual(phaseId),
			artifacts,
			failureReasons: [],
		};
		if (executionCount > 1) phase.commands = Array.from({ length: executionCount }, () => cmd);
		return phase;
	});
	const receipt: Record<string, unknown> = {
		schema: ESPC02_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: DEFINITION_ACT,
		campaignDefinitionAct: DEFINITION_ACT,
		executionOwnerAct: ESPC02_EXECUTION_OWNER_ACT_ID,
		subject: { id: ESPC02_COMPOSED_SUBJECT_ID, scope: ESPC02_COMPOSED_SCOPE },
		invocation: {
			id: "synthetic-invocation",
			runner: "tools/formal-verification/verification/espc02.composed.campaign.ts",
			argv: ["--ref", COMMIT, "--out-dir", OUT_DIR],
			cwd: REPO_ROOT,
			executionCount: 11,
		},
		qualifyingSubject: {
			requestedRef: COMMIT,
			head: COMMIT,
			tree: TREE,
			branch: "main",
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
			headAfter: COMMIT,
			treeAfter: TREE,
			unexpectedEntries: [],
		},
		toolchain: {
			dafny: { name: "dafny", path: "/nix/store/x/bin/dafny", version: "4.11.0" },
			z3: { name: "z3", path: "/nix/store/z/bin/z3", version: "Z3 version 4.16.0 - 64 bit" },
			node: { name: "node", path: "/nix/store/n/bin/node", version: "v22.22.3" },
			bun: { name: "bun", path: "/x/bun", version: "1.4.4" },
			bunRuntimeVersion: "1.4.4",
			flakeLockSha256: FLAKE_LOCK_SHA,
		},
		frozenCustody: [],
		sourceInputs: {
			before: sourceEntries,
			after: sourceEntries.map((e) => ({ ...e })),
			drift: [],
			failures: [],
		},
		phases,
		finalComposedQualification: {
			phaseId: ESPC02_FINAL_PHASE_ID,
			status: "PASS",
			suppliedByUser: false,
			derivedFrom: [...ESPC02_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...ESPC02_COMPOSED_PHASE_ROSTER],
			includedPhases: [...ESPC02_COMPOSED_PHASE_ROSTER],
			reasons: [],
		},
		preflightFailures: [],
		verdict: "COMPOSED_PASS",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};
	return { receipt, evidence, provenance, artifactMap };
}

function parse(fixture: Fixture) {
	return parseEspcComposedReceipt(JSON.stringify(fixture.receipt), {
		evidence: fixture.evidence,
		provenance: fixture.provenance,
	});
}

describe("typed ESPC composed receipt parser — good baseline (SYNTHETIC fixture)", () => {
	it("accepts a complete, self-consistent synthetic receipt", () => {
		const fixture = buildFixture();
		const result = parse(fixture);
		expect(result.acceptanceReasons).toEqual([]);
		expect(result.acceptanceValid).toBe(true);
		expect(result.artifactCount).toBe(19);
		expect(result.executionCommit).toBe(COMMIT);
		expect(result.executionTree).toBe(TREE);
		expect(result.executionOwnerAct).toBe(ESPC02_EXECUTION_OWNER_ACT_ID);
		expect(Object.keys(result.recordedInputs).length).toBe(ESPC02_COMPOSED_SOURCE_INPUTS.length);
		expect(result.recordedTools.dafny).toBe("4.11.0");
		expect(result.recordedTools.solver_version).toBe("4.16.0");
		expect(result.recordedPinnedEnv.nixpkgs_rev).toBe("8c91a71d13451abc40eb9dae8910f972f979852f");
		expect(ESPC02_COMPOSED_BINDING_KIND).toBe("espc-composed-proof-receipt");
	});
});

function hasReason(result: { acceptanceReasons: readonly { code: string; detail?: string }[] }, code: string, detailPart?: string) {
	return result.acceptanceReasons.some(
		(r) => r.code === code && (detailPart === undefined || (r.detail ?? "").includes(detailPart)),
	);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function phasesOf(fixture: Fixture): any[] {
	return fixture.receipt.phases as any[];
}
function sourceOf(fixture: Fixture): any {
	return fixture.receipt.sourceInputs as any;
}

describe("typed ESPC composed receipt parser — refusal discriminators (SYNTHETIC fixtures)", () => {
	it("refuses a missing required phase", () => {
		const f = buildFixture();
		f.receipt.phases = phasesOf(f).filter((p) => p.phaseId !== "CHILD_ADVERSE");
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_AGGREGATION", "MISSING_REQUIRED_PHASE:CHILD_ADVERSE")).toBe(true);
	});

	it("refuses a duplicated phase", () => {
		const f = buildFixture();
		phasesOf(f).push(JSON.parse(JSON.stringify(phasesOf(f).find((p) => p.phaseId === "PARENT_MODEL"))));
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_AGGREGATION", "DUPLICATE_PHASE:PARENT_MODEL")).toBe(true);
	});

	it("refuses a forged derived PASS (a FAIL phase under a claimed COMPOSED_PASS)", () => {
		const f = buildFixture();
		phasesOf(f).find((p) => p.phaseId === "SHARED_WITNESSES").status = "FAIL";
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_DERIVED_AGGREGATION_NOT_PASS")).toBe(true);
	});

	it("refuses a user-supplied FINAL_COMPOSED_QUALIFICATION phase", () => {
		const f = buildFixture();
		const fake = JSON.parse(JSON.stringify(phasesOf(f)[0]));
		fake.phaseId = ESPC02_FINAL_PHASE_ID;
		phasesOf(f).push(fake);
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_AGGREGATION", "USER_SUPPLIED_FINAL_VERDICT_REFUSED")).toBe(true);
	});

	it("refuses an altered artifact digest and an absent artifact", () => {
		const f1 = buildFixture();
		phasesOf(f1)[0].artifacts[0].sha256 = "c".repeat(64);
		expect(hasReason(parse(f1), "ESPC_ARTIFACT_DIGEST_MISMATCH")).toBe(true);
		const f2 = buildFixture();
		delete f2.artifactMap[`${OUT_DIR}/phases/PARENT_MODEL/PARENT_MODEL.log`];
		expect(hasReason(parse(f2), "ESPC_ARTIFACT_UNREADABLE")).toBe(true);
	});

	it("refuses wrong subject, scope, schema version and acceptedCurrentClaimed=true", () => {
		const f = buildFixture();
		(f.receipt.subject as any).id = "someone.else";
		(f.receipt.subject as any).scope = "SOME OTHER SCOPE";
		f.receipt.schemaVersion = "9.9.9";
		f.receipt.acceptedCurrentClaimed = true;
		const r = parse(f);
		expect(hasReason(r, "ESPC_SUBJECT_ID_MISMATCH")).toBe(true);
		expect(hasReason(r, "ESPC_SUBJECT_SCOPE_MISMATCH")).toBe(true);
		expect(hasReason(r, "ESPC_SCHEMA_VERSION_UNSUPPORTED")).toBe(true);
		expect(hasReason(r, "ESPC_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE")).toBe(true);
	});

	it("refuses a receipt without an execution-owner act (historical receipt is not promoted)", () => {
		const f = buildFixture();
		delete f.receipt.executionOwnerAct;
		expect(hasReason(parse(f), "ESPC_EXECUTION_OWNER_ACT_MISSING")).toBe(true);
	});

	it("refuses a missing changed source seam on EACH of the three direct production seams", () => {
		for (const seam of [
			"sdk/packages/agents/src/agent-runtime.ts",
			"sdk/packages/agents/src/resource-admission.ts",
			"sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts",
		]) {
			const f = buildFixture();
			const src = sourceOf(f);
			src.before = src.before.filter((e: any) => e.path !== seam);
			src.after = src.after.filter((e: any) => e.path !== seam);
			expect(hasReason(parse(f), "ESPC_SOURCE_ROSTER_ENTRY_MISSING", seam)).toBe(true);
		}
	});

	it("refuses source drift, before/after divergence and duplicate source paths", () => {
		const f1 = buildFixture();
		sourceOf(f1).drift = ["SOURCE_INPUT_DRIFT:x"];
		expect(hasReason(parse(f1), "ESPC_SOURCE_DRIFT_NONEMPTY")).toBe(true);

		const f2 = buildFixture();
		sourceOf(f2).after[0].sha256 = "d".repeat(64);
		expect(hasReason(parse(f2), "ESPC_SOURCE_BEFORE_AFTER_DIVERGENCE")).toBe(true);

		const f3 = buildFixture();
		sourceOf(f3).before.push({ ...sourceOf(f3).before[0] });
		expect(hasReason(parse(f3), "ESPC_SOURCE_INPUT_DUPLICATE")).toBe(true);
	});

	it("refuses unavailable execution provenance and a wrong execution tree", () => {
		const f1 = buildFixture();
		const r1 = parseEspcComposedReceipt(JSON.stringify(f1.receipt), {
			evidence: f1.evidence,
			provenance: { ...f1.provenance, resolveTree: () => null },
		});
		expect(hasReason(r1, "ESPC_EXECUTION_SUBJECT_UNRESOLVABLE")).toBe(true);

		const f2 = buildFixture();
		const r2 = parseEspcComposedReceipt(JSON.stringify(f2.receipt), {
			evidence: f2.evidence,
			provenance: { ...f2.provenance, resolveTree: () => "e".repeat(40) },
		});
		expect(hasReason(r2, "ESPC_EXECUTION_TREE_MISMATCH")).toBe(true);
	});

	it("refuses a wrong solver / dafny / lock identity", () => {
		const f = buildFixture();
		const tc = f.receipt.toolchain as any;
		tc.dafny.version = "4.5.0";
		tc.z3.version = "Z3 version 4.8.0";
		tc.flakeLockSha256 = "f".repeat(64);
		const r = parse(f);
		expect(hasReason(r, "ESPC_TOOLCHAIN_DAFNY")).toBe(true);
		expect(hasReason(r, "ESPC_TOOLCHAIN_SOLVER")).toBe(true);
		expect(hasReason(r, "ESPC_TOOLCHAIN_FLAKE_LOCK_MISMATCH")).toBe(true);
	});

	it("refuses wrong artifact SEMANTICS even when the digest matches", () => {
		const f = buildFixture();
		const reportPath = `${OUT_DIR}/phases/SHARED_WITNESSES/shared-witnesses-report.json`;
		const weakened = JSON.stringify({ success: true, numPassedTests: 15, numFailedTests: 0, numPendingTests: 0 });
		f.artifactMap[reportPath] = weakened;
		phasesOf(f)
			.find((p) => p.phaseId === "SHARED_WITNESSES")
			.artifacts.find((a: any) => a.path === reportPath).sha256 = sha256(weakened);
		expect(hasReason(parse(f), "ESPC_SHARED_PASSED_COUNT")).toBe(true);
	});
});

describe("historical predecessor receipt is a diagnostic shape only, never promoted", () => {
	it("the real predecessor receipt is refused under the expanded closure and new execution-owner identity", () => {
		const path = resolve(
			REPO_ROOT,
			".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01/campaign/campaign-receipt.json",
		);
		const text = readFileSync(path, "utf8");
		const emptyEvidence: EspcComposedEvidenceView = { readText: () => null, sha256: () => null };
		const emptyProvenance: EspcComposedProvenance = {
			resolveTree: () => null,
			readBlobSha256: () => null,
			readBlobText: () => null,
		};
		const r = parseEspcComposedReceipt(text, { evidence: emptyEvidence, provenance: emptyProvenance });
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_EXECUTION_OWNER_ACT_MISSING")).toBe(true);
		expect(hasReason(r, "ESPC_SOURCE_ROSTER_ENTRY_MISSING")).toBe(true);
	});
});


