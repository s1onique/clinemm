/**
 * ACT-CLINEMM-CQ-06-C3-C3-C1-C1-SDT02-EXECUTABLE-CAMPAIGN-RUNNER-AND-VALIDATOR-01
 *
 * FOCUSED SYNTHETIC CONTROLS for the typed SDT-02 composed receipt validator.
 * The positive fixture is a COHERENT SYNTHETIC receipt + artifact map built from
 * the family's own fixed rosters whose provenance is the REAL committed roster
 * bytes. Each negative control mutates ONE load-bearing field/artifact and
 * requires the validator to REFUSE.
 *
 * Run with: bun test tools/formal-verification/status/sdt02.composed.receipt.test.ts
 */
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	FRESH_FINAL_ORACLE_FILE,
	SDT02_ADVERSE_EXPECTATIONS,
	SDT02_COMPOSED_ACT_ID,
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_EVIDENCE_ROOT,
	SDT02_COMPOSED_PHASE_ROSTER,
	SDT02_COMPOSED_RECEIPT_SCHEMA,
	SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT02_COMPOSED_SCOPE,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_COMPOSED_SUBJECT_ID,
	SDT02_EXECUTION_OWNER_ACT_ID,
	SDT02_FINAL_PHASE_ID,
	SDT02_MODEL_EXPECTATIONS,
	SDT02_ORACLE_EXPECTATIONS,
	SDT02_PHASE_EXPECTED_EXIT,
	SDT02_WITNESS_FILES,
	SDT02_WITNESS_FILE_TITLES,
	SDT02_WITNESS_TOTAL,
	extractOracleRows,
	measureSourceInputs,
} from "../verification/sdt02.composed.campaign.ts";
import {
	SDT02_EXPECTED_EXECUTION_COUNTS,
	SDT02_PHASE_ARTIFACT_FILES,
	parseSdt02ComposedReceipt,
	type Sdt02ComposedEvidenceView,
	type Sdt02ComposedProvenance,
} from "./sdt02.composed.receipt.ts";

const REPO = join(import.meta.dir, "../../..");
const COMMIT = "1".repeat(40);
const TREE = "2".repeat(40);
const ROOT = `${SDT02_COMPOSED_EVIDENCE_ROOT}/campaign`;
const RUNNER = "tools/formal-verification/verification/sdt02.composed.campaign.ts";
const sha = (text: string): string => createHash("sha256").update(text).digest("hex");

const provenance: Sdt02ComposedProvenance = {
	resolveTree: (commit) => (commit === COMMIT ? TREE : null),
	readBlobSha256: (commit, path) => {
		if (commit !== COMMIT) return null;
		const abs = join(REPO, path);
		return existsSync(abs) ? sha(readFileSync(abs, "utf8")) : null;
	},
	readBlobText: (commit, path) => {
		if (commit !== COMMIT) return null;
		const abs = join(REPO, path);
		return existsSync(abs) ? readFileSync(abs, "utf8") : null;
	},
};

interface Fixture {
	receipt: Record<string, unknown>;
	files: Record<string, string>;
}

const evidenceOf = (files: Record<string, string>): Sdt02ComposedEvidenceView => ({
	readText: (rel) => (rel in files ? files[rel]! : null),
	sha256: (rel) => (rel in files ? sha(files[rel]!) : null),
});

function anchorRowsOf(spec: (typeof SDT02_ORACLE_EXPECTATIONS)[number]): string[] {
	return extractOracleRows(readFileSync(join(REPO, spec.anchorRel), "utf8"), spec.rowPrefix);
}

function buildFixture(): Fixture {
	const files: Record<string, string> = {};
	const put = (phaseId: string, file: string, content: string): { path: string; sha256: string } => {
		const p = `${ROOT}/phases/${phaseId}/${file}`;
		files[p] = content;
		return { path: p, sha256: sha(content) };
	};
	const phases: Array<Record<string, unknown>> = [];

	// --- MODEL_VERIFY_AUDIT: ten verify + ten audit artifacts ------------------
	const modelArtifacts: Array<{ path: string; sha256: string }> = [];
	const modelCommands: Array<Record<string, unknown>> = [];
	for (const spec of SDT02_MODEL_EXPECTATIONS) {
		modelArtifacts.push(
			put("MODEL_VERIFY_AUDIT", `${spec.tag}.verify.log`, `Dafny program verifier finished with ${spec.verified} verified, 0 errors\n`),
		);
		modelArtifacts.push(put("MODEL_VERIFY_AUDIT", `${spec.tag}.audit.log`, "Dafny auditor completed with 0 findings\n"));
		modelCommands.push({ argv: ["dafny", "verify", spec.modelRel], exit: 0, timedOut: false, spawnFailed: false });
		modelCommands.push({ argv: ["dafny", "audit", spec.modelRel], exit: 0, timedOut: false, spawnFailed: false });
	}
	modelArtifacts.push(put("MODEL_VERIFY_AUDIT", "summary.json", "{}\n"));
	phases.push({
		phaseId: "MODEL_VERIFY_AUDIT",
		required: true,
		status: "PASS",
		commands: modelCommands,
		executionCount: SDT02_EXPECTED_EXECUTION_COUNTS.MODEL_VERIFY_AUDIT,
		artifacts: modelArtifacts,
		failureReasons: [],
	});

	// --- ORACLE_GENERATION: five fresh populations + fresh final oracle --------
	const oracleArtifacts: Array<{ path: string; sha256: string }> = [];
	const oracleCommands: Array<Record<string, unknown>> = [];
	for (const spec of SDT02_ORACLE_EXPECTATIONS) {
		const rows = anchorRowsOf(spec);
		oracleArtifacts.push(put("ORACLE_GENERATION", `${spec.tag}.log`, "dafny run log\n"));
		oracleArtifacts.push(put("ORACLE_GENERATION", `${spec.tag}.rows.txt`, `${rows.join("\n")}\n`));
		oracleCommands.push({
			argv: ["dafny", "run", "--target:py", spec.mainRel.slice(spec.mainRel.lastIndexOf("/") + 1)],
			exit: 0,
			timedOut: false,
			spawnFailed: false,
		});
	}
	oracleArtifacts.push(put("ORACLE_GENERATION", "summary.json", "{}\n"));
	const finalSpec = SDT02_ORACLE_EXPECTATIONS[SDT02_ORACLE_EXPECTATIONS.length - 1]!;
	oracleArtifacts.push(
		put("ORACLE_GENERATION", FRESH_FINAL_ORACLE_FILE, `${anchorRowsOf(finalSpec).join("\n")}\n`),
	);
	phases.push({
		phaseId: "ORACLE_GENERATION",
		required: true,
		status: "PASS",
		commands: oracleCommands,
		executionCount: SDT02_EXPECTED_EXECUTION_COUNTS.ORACLE_GENERATION,
		artifacts: oracleArtifacts,
		failureReasons: [],
	});
	return finishFixture(files, phases, put);
}

function finishFixture(
	files: Record<string, string>,
	phases: Array<Record<string, unknown>>,
	put: (phaseId: string, file: string, content: string) => { path: string; sha256: string },
): Fixture {
	// --- CORRESPONDENCE_WITNESS: the structured report, six files, 93 titles ----
	const testResults = SDT02_WITNESS_FILES.map((rel) => ({
		name: `${REPO}/apps/vscode/${rel}`,
		status: "passed",
		assertionResults: (SDT02_WITNESS_FILE_TITLES[rel] ?? []).map((title) => ({ title, status: "passed" })),
	}));
	const report = {
		success: true,
		numTotalTests: SDT02_WITNESS_TOTAL,
		numPassedTests: SDT02_WITNESS_TOTAL,
		numFailedTests: 0,
		numPendingTests: 0,
		numTodoTests: 0,
		startTime: Date.now(),
		testResults,
	};
	const witnessArtifacts = [
		put("CORRESPONDENCE_WITNESS", "witness-report.json", `${JSON.stringify(report, null, 2)}\n`),
		put("CORRESPONDENCE_WITNESS", "witness.log", "vitest log\n"),
		put("CORRESPONDENCE_WITNESS", "summary.json", "{}\n"),
	];
	phases.push({
		phaseId: "CORRESPONDENCE_WITNESS",
		required: true,
		status: "PASS",
		commands: [
			{
				argv: [
					"node",
					"/vitest/vitest.mjs",
					"run",
					"--config",
					"vitest.config.ts",
					"--reporter=json",
					"--outputFile=/x/witness-report.json",
					...SDT02_WITNESS_FILES,
				],
				exit: 0,
				timedOut: false,
				spawnFailed: false,
			},
		],
		executionCount: SDT02_EXPECTED_EXECUTION_COUNTS.CORRESPONDENCE_WITNESS,
		artifacts: witnessArtifacts,
		failureReasons: [],
	});

	// --- ADVERSE: twelve precise markers on their declared stream --------------
	const adverseArtifacts = [];
	const adverseCommands = [];
	for (const spec of SDT02_ADVERSE_EXPECTATIONS) {
		const stdout = spec.markerStream === "stdout" ? `${spec.marker}\n` : "";
		const stderr = spec.markerStream === "stderr" ? `${spec.marker}\n` : "";
		adverseArtifacts.push(
			put("ADVERSE", `${spec.id}.log`, `STDOUT:\n${stdout}\nSTDERR:\n${stderr}\n`),
		);
		adverseCommands.push({
			argv: ["bun", join(REPO, spec.scriptRel)],
			exit: 1,
			timedOut: false,
			spawnFailed: false,
		});
	}
	adverseArtifacts.push(put("ADVERSE", "summary.json", "{}\n"));
	phases.push({
		phaseId: "ADVERSE",
		required: true,
		status: "PASS",
		commands: adverseCommands,
		executionCount: SDT02_EXPECTED_EXECUTION_COUNTS.ADVERSE,
		artifacts: adverseArtifacts,
		failureReasons: [],
	});

	// --- source inputs: real committed roster digests --------------------------
	const measured = measureSourceInputs(REPO);
	const entries = measured.entries;
	const receipt: Record<string, unknown> = {
		schema: SDT02_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: SDT02_COMPOSED_ACT_ID,
		campaignDefinitionAct: SDT02_COMPOSED_ACT_ID,
		executionOwnerAct: SDT02_EXECUTION_OWNER_ACT_ID,
		bindingKind: SDT02_COMPOSED_BINDING_KIND,
		subject: { id: SDT02_COMPOSED_SUBJECT_ID, scope: SDT02_COMPOSED_SCOPE },
		invocation: {
			id: "sdt02-composed-fixture",
			runner: RUNNER,
			argv: ["--ref", COMMIT, "--out-dir", ROOT],
			cwd: REPO,
			startedAt: "2026-01-01T00:00:00.000Z",
			finishedAt: "2026-01-01T00:00:01.000Z",
			durationMs: 1,
			executionCount: 38,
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
			dafny: { name: "dafny", path: "/nix/store/x/bin/dafny", realPath: "/nix/store/x/bin/dafny", version: "4.11.0" },
			z3: { name: "z3", path: "/nix/store/y/bin/z3", realPath: "/nix/store/y/bin/z3", version: "Z3 version 4.16.0 - 64 bit" },
			node: { name: "node", path: "/nix/store/z/bin/node", realPath: "/nix/store/z/bin/node", version: "v22.22.3" },
			bun: { name: "bun", path: "/bun/bin/bun", realPath: "/bun/bin/bun", version: "1.4.4" },
			python3: { name: "python3", path: "/usr/bin/python3", realPath: "/usr/bin/python3", version: "Python 3.13.0" },
			bunRuntimeVersion: "1.4.4",
			pinnedExpectations: { dafny: "4.11.0", z3: "4.16.0", node: "v22.22.3", bun: "1.4.4", python3: "Python 3" },
			flakeLockSha256: "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
		},
		frozenCustody: [],
		sourceInputs: {
			before: entries,
			after: entries,
			drift: [],
			failures: [],
			closureFingerprintBefore: measured.closureFingerprint,
			closureFingerprintAfter: measured.closureFingerprint,
			closureRoster: SDT02_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path),
		},
		phases,
		finalComposedQualification: {
			phaseId: SDT02_FINAL_PHASE_ID,
			status: "PASS",
			suppliedByUser: false,
			derivedFrom: [...SDT02_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...SDT02_COMPOSED_PHASE_ROSTER],
			includedPhases: [...SDT02_COMPOSED_PHASE_ROSTER],
			reasons: [],
		},
		preflightFailures: [],
		verdict: "COMPOSED_PASS",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};
	return { receipt, files };
}

function validate(fixture: Fixture) {
	return parseSdt02ComposedReceipt(JSON.stringify(fixture.receipt), {
		evidence: evidenceOf(fixture.files),
		provenance,
	});
}

function codesOf(fixture: Fixture): string[] {
	return validate(fixture).acceptanceReasons.map((r) => r.code);
}

function clone(fx: Fixture): Fixture {
	return { receipt: JSON.parse(JSON.stringify(fx.receipt)) as Record<string, unknown>, files: { ...fx.files } };
}

/** Replace one artifact's bytes AND re-bind its declared digest consistently. */
function rebindArtifact(fx: Fixture, phaseId: string, file: string, content: string): void {
	const path = `${ROOT}/phases/${phaseId}/${file}`;
	fx.files[path] = content;
	const phases = fx.receipt.phases as Array<Record<string, unknown>>;
	const phase = phases.find((p) => p.phaseId === phaseId)!;
	const artifacts = phase.artifacts as Array<{ path: string; sha256: string }>;
	const entry = artifacts.find((a) => a.path === path)!;
	entry.sha256 = sha(content);
}

describe("SDT-02 typed composed receipt — positive fixture (SYNTHETIC)", () => {
	it("accepts an internally consistent receipt over the real committed roster", () => {
		const fx = buildFixture();
		const result = validate(fx);
		expect(result.parseError).toBeNull();
		expect(result.acceptanceReasons).toEqual([]);
		expect(result.acceptanceValid).toBe(true);
		expect(result.executionCommit).toBe(COMMIT);
		expect(result.executionTree).toBe(TREE);
		expect(result.executionOwnerAct).toBe(SDT02_EXECUTION_OWNER_ACT_ID);
		expect(result.invocationRoot).toBe(ROOT);
		expect(result.artifactCount).toBe(
			Object.values(SDT02_PHASE_ARTIFACT_FILES).reduce((n, files) => n + files.length, 0),
		);
		expect(result.recordedTools.dafny).toBe("4.11.0");
	});

	it("refuses a malformed / non-object receipt", () => {
		expect(parseSdt02ComposedReceipt("{", { evidence: evidenceOf({}), provenance }).parseError).toBe(
			"RECEIPT_MALFORMED_JSON",
		);
		expect(parseSdt02ComposedReceipt("[]", { evidence: evidenceOf({}), provenance }).parseError).toBe(
			"RECEIPT_NOT_OBJECT",
		);
	});
});

describe("SDT-02 typed composed receipt — identity and provenance refusals", () => {
	it("refuses every wrong family identity field", () => {
		for (const [field, value, code] of [
			["schema", "ESPC02_COMPOSED_PROOF_RECEIPT", "RECEIPT_SCHEMA_MISMATCH"],
			["schemaVersion", "2.0.0", "RECEIPT_SCHEMA_VERSION_MISMATCH"],
			["act", "ACT-OTHER", "RECEIPT_DEFINITION_ACT_MISMATCH"],
			["campaignDefinitionAct", "ACT-OTHER", "RECEIPT_CAMPAIGN_DEFINITION_ACT_MISMATCH"],
			["executionOwnerAct", "ACT-OTHER", "RECEIPT_EXECUTION_OWNER_ACT_MISMATCH"],
			["bindingKind", "espc02-composed-proof-receipt", "RECEIPT_BINDING_KIND_MISMATCH"],
			["verdict", "COMPOSED_PASS_MAYBE", "RECEIPT_VERDICT_NOT_COMPOSED_PASS"],
			["productionRuntimeDelta", "SMALL", "RECEIPT_PRODUCTION_RUNTIME_DELTA_NOT_NONE"],
			["acceptedCurrentClaimed", true, "RECEIPT_MUST_NOT_CLAIM_ACCEPTED_CURRENT"],
		] as const) {
			const fx = clone(buildFixture());
			fx.receipt[field] = value;
			expect(codesOf(fx)).toContain(code);
		}
		const wrongSubject = clone(buildFixture());
		(wrongSubject.receipt.subject as Record<string, unknown>).id = "espc02.epistemic-progress-authority";
		expect(codesOf(wrongSubject)).toContain("RECEIPT_SUBJECT_ID_MISMATCH");
		const wrongScope = clone(buildFixture());
		(wrongScope.receipt.subject as Record<string, unknown>).scope = "SDT-05 something else";
		expect(codesOf(wrongScope)).toContain("RECEIPT_SUBJECT_SCOPE_MISMATCH");
	});

	it("refuses a wrong evidence root, unconfined root or sealed predecessor root", () => {
		const wrongRoot = clone(buildFixture());
		(wrongRoot.receipt.invocation as Record<string, unknown>).argv = [
			"--ref",
			COMMIT,
			"--out-dir",
			".factory/evidence/some-other-act/campaign",
		];
		expect(codesOf(wrongRoot)).toContain("RECEIPT_INVOCATION_ROOT_NOT_CONFINED");
		const sealed = clone(buildFixture());
		(sealed.receipt.invocation as Record<string, unknown>).argv = [
			"--ref",
			COMMIT,
			"--out-dir",
			".factory/evidence/ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01/campaign",
		];
		expect(codesOf(sealed)).toContain("RECEIPT_INVOCATION_ROOT_NOT_CONFINED");
	});

	it("refuses an unresolved commit, a wrong tree and a drifted subject", () => {
		const unresolved = clone(buildFixture());
		(unresolved.receipt.qualifyingSubject as Record<string, unknown>).head = "9".repeat(40);
		(unresolved.receipt.qualifyingSubject as Record<string, unknown>).requestedRef = "9".repeat(40);
		(unresolved.receipt.qualifyingSubject as Record<string, unknown>).headAfter = "9".repeat(40);
		expect(codesOf(unresolved)).toContain("RECEIPT_EXECUTION_COMMIT_UNRESOLVED");
		const wrongTree = clone(buildFixture());
		(wrongTree.receipt.qualifyingSubject as Record<string, unknown>).tree = "3".repeat(40);
		(wrongTree.receipt.qualifyingSubject as Record<string, unknown>).treeAfter = "3".repeat(40);
		expect(codesOf(wrongTree)).toContain("RECEIPT_EXECUTION_TREE_MISMATCH");
		const drift = clone(buildFixture());
		(drift.receipt.qualifyingSubject as Record<string, unknown>).headAfter = "4".repeat(40);
		expect(codesOf(drift)).toContain("RECEIPT_SUBJECT_HEAD_DRIFT");
		const dirty = clone(buildFixture());
		(dirty.receipt.qualifyingSubject as Record<string, unknown>).worktreeCleanBefore = false;
		expect(codesOf(dirty)).toContain("RECEIPT_WORKTREE_NOT_CLEAN_BEFORE");
	});

	it("refuses every wrong tool identity and an unpinned solver", () => {
		for (const [tool, field, value] of [
			["dafny", "version", "4.10.0"],
			["z3", "version", "Z3 version 4.15.0"],
			["node", "version", "v20.0.0"],
			["bun", "version", "1.3.0"],
		] as const) {
			const fx = clone(buildFixture());
			const tc = fx.receipt.toolchain as Record<string, Record<string, unknown>>;
			tc[tool]![field] = value;
			expect(codesOf(fx)).toContain("RECEIPT_TOOL_VERSION_MISMATCH");
		}
		const unpinnedSolver = clone(buildFixture());
		const tc = unpinnedSolver.receipt.toolchain as Record<string, Record<string, unknown>>;
		tc.z3!.realPath = "/usr/local/bin/z3";
		expect(codesOf(unpinnedSolver)).toContain("RECEIPT_SOLVER_NOT_PINNED_ENVIRONMENT");
		const wrongLock = clone(buildFixture());
		(wrongLock.receipt.toolchain as Record<string, unknown>).flakeLockSha256 = "0".repeat(64);
		expect(codesOf(wrongLock)).toContain("RECEIPT_FLAKE_LOCK_DIGEST_MISMATCH");
	});
});

describe("SDT-02 typed composed receipt — roster, phase and artifact refusals", () => {
	it("refuses an omitted roster member, a duplicate and recorded drift", () => {
		const omit = clone(buildFixture());
		const si = omit.receipt.sourceInputs as Record<string, unknown>;
		si.before = (si.before as Array<Record<string, unknown>>).slice(1);
		si.after = (si.after as Array<Record<string, unknown>>).slice(1);
		si.closureRoster = (si.closureRoster as string[]).slice(1);
		expect(codesOf(omit)).toContain("RECEIPT_ROSTER_MISMATCH");
		const dup = clone(buildFixture());
		const si2 = dup.receipt.sourceInputs as Record<string, unknown>;
		const before = si2.before as Array<Record<string, unknown>>;
		before[1] = { ...before[0]! };
		expect(codesOf(dup)).toContain("RECEIPT_SOURCE_INPUT_DUPLICATE");
		const drift = clone(buildFixture());
		const si3 = drift.receipt.sourceInputs as Record<string, unknown>;
		(si3.drift as unknown[]).push("SOURCE_INPUT_DRIFT:apps/vscode/src/sdk/native-document-formatter.ts");
		expect(codesOf(drift)).toContain("RECEIPT_SOURCE_INPUT_DRIFT_RECORDED");
	});

	it("refuses a digest that does not match the immutable subject or a wrong fingerprint", () => {
		const tampered = clone(buildFixture());
		const si = tampered.receipt.sourceInputs as Record<string, unknown>;
		const before = si.before as Array<Record<string, unknown>>;
		before[0]!.sha256 = "f".repeat(64);
		const after = si.after as Array<Record<string, unknown>>;
		after[0]!.sha256 = "f".repeat(64);
		const codes = codesOf(tampered);
		expect(codes).toContain("RECEIPT_SOURCE_FINGERPRINT_BEFORE_MISMATCH");
		expect(codes).toContain("RECEIPT_ROSTER_DIGEST_VS_SUBJECT_MISMATCH");
	});

	it("refuses a caller-supplied final verdict, an injected final phase and missing/duplicate phases", () => {
		const supplied = clone(buildFixture());
		(supplied.receipt.finalComposedQualification as Record<string, unknown>).suppliedByUser = true;
		expect(codesOf(supplied)).toContain("FINAL_VERDICT_CALLER_SUPPLIED");
		const injected = clone(buildFixture());
		(injected.receipt.phases as unknown[]).push({ phaseId: SDT02_FINAL_PHASE_ID, required: true, status: "PASS" });
		expect(codesOf(injected)).toContain("USER_SUPPLIED_FINAL_VERDICT_REFUSED");
		const missing = clone(buildFixture());
		missing.receipt.phases = (missing.receipt.phases as unknown[]).filter(
			(p) => (p as Record<string, unknown>).phaseId !== "ADVERSE",
		);
		expect(codesOf(missing)).toContain("PHASE_MISSING");
		const duplicate = clone(buildFixture());
		const phases = duplicate.receipt.phases as Array<Record<string, unknown>>;
		phases.push({ ...phases[0]! });
		expect(codesOf(duplicate)).toContain("PHASE_DUPLICATE");
	});

	it("refuses an unexpected command exit, a short command population and an extra/missing artifact", () => {
		const wrongExit = clone(buildFixture());
		const phases = wrongExit.receipt.phases as Array<Record<string, unknown>>;
		const adverse = phases.find((p) => p.phaseId === "ADVERSE")!;
		(adverse.commands as Array<Record<string, unknown>>)[0]!.exit = 0;
		expect(codesOf(wrongExit)).toContain("PHASE_COMMAND_EXIT");
		const shortCommands = clone(buildFixture());
		const p2 = (shortCommands.receipt.phases as Array<Record<string, unknown>>).find(
			(p) => p.phaseId === "ADVERSE",
		)!;
		(p2.commands as unknown[]).pop();
		expect(codesOf(shortCommands)).toContain("PHASE_COMMAND_POPULATION");
		const prunedArtifact = clone(buildFixture());
		const p3 = (prunedArtifact.receipt.phases as Array<Record<string, unknown>>).find(
			(p) => p.phaseId === "ADVERSE",
		)!;
		(p3.artifacts as unknown[]).pop();
		expect(codesOf(prunedArtifact)).toContain("ARTIFACT_DECLARED_FILE_ABSENT");
		const tamperedDigest = clone(buildFixture());
		const p4 = (tamperedDigest.receipt.phases as Array<Record<string, unknown>>).find(
			(p) => p.phaseId === "ADVERSE",
		)!;
		(p4.artifacts as Array<Record<string, unknown>>)[0]!.sha256 = "e".repeat(64);
		expect(codesOf(tamperedDigest)).toContain("ARTIFACT_DIGEST_MISMATCH");
	});
});

describe("SDT-02 typed composed receipt — semantic artifact refusals", () => {
	it("refuses a verify count drift, verify errors and an audit finding", () => {
		const verifyDrift = clone(buildFixture());
		rebindArtifact(
			verifyDrift,
			"MODEL_VERIFY_AUDIT",
			"c1.verify.log",
			"Dafny program verifier finished with 42 verified, 0 errors\n",
		);
		expect(codesOf(verifyDrift)).toContain("VERIFY_COUNT_MISMATCH");
		const auditFinding = clone(buildFixture());
		rebindArtifact(auditFinding, "MODEL_VERIFY_AUDIT", "c1.audit.log", "Dafny auditor completed with 2 findings\n");
		expect(codesOf(auditFinding)).toContain("AUDIT_FINDINGS");
		const verifyErrors = clone(buildFixture());
		rebindArtifact(
			verifyErrors,
			"MODEL_VERIFY_AUDIT",
			"c1c1.verify.log",
			"Dafny program verifier finished with 75 verified, 1 error\n",
		);
		expect(codesOf(verifyErrors)).toContain("VERIFY_ERRORS");
	});

	it("refuses a semantic oracle discrepancy even with a self-consistent re-bound digest", () => {
		const fx = clone(buildFixture());
		const spec = SDT02_ORACLE_EXPECTATIONS[0]!;
		const rows = anchorRowsOf(spec);
		const mutated = [`${rows[0]!}|mutated`, ...rows.slice(1)];
		rebindArtifact(fx, "ORACLE_GENERATION", `${spec.tag}.rows.txt`, `${mutated.join("\n")}\n`);
		expect(codesOf(fx)).toContain("ORACLE_NORMALIZED_DIGEST");
	});

	it("refuses a failed, foreign or renamed witness row (self-consistent re-bound digest)", () => {
		const fx = clone(buildFixture());
		const reportPath = `${ROOT}/phases/CORRESPONDENCE_WITNESS/witness-report.json`;
		const report = JSON.parse(fx.files[reportPath]!) as {
			testResults: Array<{ name: string; assertionResults: Array<{ title: string; status: string }> }>;
		};
		report.testResults[0]!.assertionResults[0]!.status = "failed";
		rebindArtifact(fx, "CORRESPONDENCE_WITNESS", "witness-report.json", `${JSON.stringify(report, null, 2)}\n`);
		expect(codesOf(fx)).toContain("WITNESS_TEST_NOT_PASSED");

		const foreign = clone(buildFixture());
		const report2 = JSON.parse(foreign.files[reportPath]!) as { testResults: Array<Record<string, unknown>> };
		report2.testResults.push({ name: `${REPO}/apps/vscode/src/sdk/some-other.test.ts` });
		rebindArtifact(foreign, "CORRESPONDENCE_WITNESS", "witness-report.json", `${JSON.stringify(report2, null, 2)}\n`);
		expect(codesOf(foreign)).toContain("WITNESS_FOREIGN_REPORT_FILE");

		const renamed = clone(buildFixture());
		const report3 = JSON.parse(renamed.files[reportPath]!) as {
			testResults: Array<{ assertionResults: Array<{ title: string }> }>;
		};
		report3.testResults[0]!.assertionResults[0]!.title = "a renamed witness title";
		rebindArtifact(renamed, "CORRESPONDENCE_WITNESS", "witness-report.json", `${JSON.stringify(report3, null, 2)}\n`);
		const renamedCodes = codesOf(renamed);
		expect(renamedCodes).toContain("WITNESS_NAMED_TEST_MISSING");
		expect(renamedCodes).toContain("WITNESS_NAMED_TEST_UNEXPECTED");
	});

	it("refuses a generic non-discriminating adverse control", () => {
		const fx = clone(buildFixture());
		const spec = SDT02_ADVERSE_EXPECTATIONS[0]!;
		rebindArtifact(fx, "ADVERSE", `${spec.id}.log`, "STDOUT:\nNEGATIVE_CONTROL_NOT_DISCRIMINATING\n\nSTDERR:\n\n");
		const codes = codesOf(fx);
		expect(codes).toContain("ADVERSE_MARKER_ABSENT");
		expect(codes).toContain("ADVERSE_NOT_DISCRIMINATING");
	});
});

