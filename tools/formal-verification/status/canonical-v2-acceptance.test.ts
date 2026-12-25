/**
 * ACT-CLINEMM-VTK-CQ-05-C3 — executable controls for FAIL-CLOSED canonical
 * acceptance (strict v2 descriptor + frozen phase census + dependency closure).
 *
 * SYNTHETIC fixtures around the incumbent status authority and the external
 * dependency verifier: no repository mutation, no build, no campaign. The real
 * historical C1 v1 receipt is read read-only from the committed snapshot to
 * prove v1 can no longer yield canonical CURRENT.
 */
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	parseCanonicalArtifactReceipt,
	sha256Hex,
	type SnapshotOverride,
	type StatusReport,
	type SubjectObservation,
} from "./freshness-status.ts";
import {
	type CanonicalArtifactObservation,
	deriveElmSourceMembership,
	VTK10_CANONICAL_RAW_EVIDENCE_PHASES,
	VTK10_ELM_PROJECT_ROOT,
} from "./canonical-artifact-binding.ts";
import {
	buildRegistrations,
	VTK10_CANONICAL_BUILD_INPUTS,
	VTK10_CANONICAL_DESCRIPTOR_SCHEMA,
	VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2,
	VTK10_CANONICAL_PROOF_CONSUMER_INPUTS,
	VTK10_UNCOMMITTED_ARTIFACT,
	type CanonicalCompiledArtifactBinding,
	type Registration,
} from "./registrations.ts";
import {
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
	externalDependencySetFingerprint,
	parseExternalDependencyCommitment,
	verifyExternalDependencyContents,
} from "./external-dependency-commitment.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const VTK10 = "vtk10.elm-obligation-eligibility";
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const vtk10Reg = buildRegistrations().find((r) => r.subjectId === VTK10) as Registration;
const binding = vtk10Reg.binding as CanonicalCompiledArtifactBinding;

function h(seed: string): string {
	return sha256Hex(seed);
}
function subject(report: StatusReport, id: string): SubjectObservation {
	return report.subjects.find((s) => s.subjectId === id) as SubjectObservation;
}
function runOver(overrides: Record<string, SnapshotOverride>): StatusReport {
	return evaluateStatus(new FixtureSnapshot(base, overrides), { observer: SUPPRESSED_OBSERVER });
}
function closureFp(recorded: Record<string, string>, paths: readonly string[]): string {
	const lines = [...paths].sort().map((p) => `${p}:${recorded[p]}`);
	return `sha256:${sha256Hex(lines.join("\n"))}`;
}
function rec(): Record<string, string> {
	const out: Record<string, string> = {};
	for (const r of binding.requiredInputs) out[r.path] = h(r.path);
	return out;
}
/**
 * ACT-CLINEMM-VTK-CQ-05-C4 — SYNTHETIC fixture observation. It stands in for the
 * independent observation of a real committed subject: every digest it reports is
 * the fixture's own recorded digest (fixture context only). The GENUINE committed
 * observation is exercised by the real selective qualification run, never here.
 */
function fixtureObservation(desc: Record<string, unknown>): CanonicalArtifactObservation {
	const recorded = (desc.recordedInputs ?? {}) as Record<string, string>;
	const evidence = ((desc.evidence ?? {}) as { rawArtifacts?: { path: string; sha256: string }[] }).rawArtifacts ?? [];
	const evidenceByPath = new Map(evidence.map((e) => [e.path, e.sha256] as const));
	const pkgs = [
		{ name: "elm/core", version: "1.0.5", materialFileCount: 31, contentDigest: `sha256:${h("core")}` },
	];
	const commitmentText = JSON.stringify({
		schema: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
		elmVersion: "0.19.2",
		resolvedFrom: "apps/vscode/elm/task-work-ledger/elm.json",
		digestAlgorithm: "declared",
		packages: pkgs,
		exclusions: [{ pattern: "docs.json", reason: "not read by elm make" }],
	});
	const parsedCommitment = parseExternalDependencyCommitment(commitmentText);
	const elmJsonText = JSON.stringify({ dependencies: { direct: { "elm/core": "1.0.5" }, indirect: {} } });
	return {
		subjectCommit: String(desc.qualifiedSubjectCommit),
		subjectTree: String(desc.qualifiedSubjectTree),
		readCommittedSha256: (p) => recorded[p] ?? null,
		elmSourceMembership: deriveElmSourceMembership({
			elmJsonText: base.readText(`${VTK10_ELM_PROJECT_ROOT}/elm.json`),
			listBlobPaths: (prefix) => base.listBlobPaths(prefix),
		}),
		committedCommitment: {
			text: commitmentText,
			commitment: parsedCommitment.commitment,
			setFingerprint: parsedCommitment.setFingerprint,
			reasons: parsedCommitment.reasons,
		},
		elmJsonText,
		selectedIndexEntry: null,
		readEvidenceSha256: (p) => evidenceByPath.get(p) ?? null,
	};
}

function parse(desc: Record<string, unknown>) {
	return parseCanonicalArtifactReceipt(JSON.stringify(desc), binding, VTK10, fixtureObservation(desc));
}

/** A COMPLETE, self-consistent v2 descriptor fixture (fixture context only). */
function v2Descriptor(): Record<string, unknown> {
	const recorded = rec();
	const artifactSha = h("artifact-bytes");
	const pkgs = [
		{ name: "elm/core", version: "1.0.5", materialFileCount: 31, contentDigest: `sha256:${h("core")}` },
	];
	const setFp = externalDependencySetFingerprint({
		schema: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
		elmVersion: "0.19.2",
		resolvedFrom: "apps/vscode/elm/task-work-ledger/elm.json",
		digestAlgorithm: "declared",
		packages: pkgs,
		exclusions: [],
	});
	const buildInputDigest = `sha256:${h("buildinput")}`;
	return {
		schema: VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2,
		subjectId: VTK10,
		qualificationScope: "VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION",
		qualifiedSubjectCommit: "a".repeat(40),
		qualifiedSubjectTree: "b".repeat(40),
		artifactPath: VTK10_UNCOMMITTED_ARTIFACT,
		artifactSha256: artifactSha,
		artifactSizeBytes: 230399,
		buildInputDigest,
		compilerIdentity: `elm 0.19.2 sha256:${h("compiler")}`,
		buildArguments: "elm make src/Main.elm --output=vendor/task-work-ledger.js",
		buildClosureFingerprint: closureFp(
			recorded,
			VTK10_CANONICAL_BUILD_INPUTS.map((r) => r.path),
		),
		proofConsumerClosureFingerprint: closureFp(
			recorded,
			VTK10_CANONICAL_PROOF_CONSUMER_INPUTS.map((r) => r.path),
		),
		externalDependencyCommitment: {
			schema: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
			path: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
			commitmentSha256: recorded[ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH],
			setFingerprint: setFp,
			packages: pkgs,
			exclusions: [],
			verified: true,
		},
		environment: {
			elm: `elm 0.19.2 sha256:${h("compiler")}`,
			dafny: "4.11.0",
			solverKind: "z3",
			solverVersion: "4.16.0",
			solverPath: "/nix/store/x-z3-4.16.0/bin/z3",
			node: "v26.0.0",
			bun: "1.4.4",
			platform: "darwin-arm64",
			boundary: "single-host",
		},
		recordedInputs: recorded,
		evidence: {
			twoIndependentBuilds: {
				build1Exit: 0,
				build2Exit: 0,
				build1SizeBytes: 230399,
				build2SizeBytes: 230399,
				build1Sha256: artifactSha,
				build2Sha256: artifactSha,
				build1InputDigest: buildInputDigest,
				build2InputDigest: buildInputDigest,
				byteEqual: true,
				metadataEqual: true,
			},
			adapter: { exit: 0, byteIdentical: true },
			theorems: {
				expected: 10,
				verified: 10,
				failed: 0,
				notExecuted: 0,
				perTarget: [
					{ file: "model.dfy", verified: 3, errors: 0 },
					{ file: "spec.dfy", verified: 53, errors: 0 },
					{ file: "census.dfy", verified: 5, errors: 0 },
				],
			},
			l1: { expected: 70, observed: 70, problems: 0, mismatches: 0, pass: true },
			l2: { expected: 70, observed: 70, problems: 0, pass: true },
			l3: { tests: 5, passed: 5, failed: 0, pass: true, exactArtifactSha256: artifactSha },
			adverse: { expected: 12, executed: 12, semanticKilled: 12, survived: 0, invalid: 0, pass: true },
			sourceBinding: { expected: 5, executed: 5, rejected: 5, notRejected: 0, invalid: 0, pass: true },
			rawArtifacts: VTK10_CANONICAL_RAW_EVIDENCE_PHASES.map((phase) => ({
				phase,
				path: `.factory/evidence/ACT-CLINEMM-VTK-CQ-05-C4-FIXTURE/w3/${phase.replace(":", "-")}.log`,
				sha256: h(`raw:${phase}`),
				byteSize: 1,
			})),
		},
	};
}

// C3-04a — the complete positive v2 fixture qualifies ONLY in fixture context.
test("C3-04a complete positive v2 fixture is accepted by the strict parser", () => {
	const parsed = parse(v2Descriptor());
	expect(parsed.acceptanceValid).toBe(true);
	expect(parsed.acceptanceReasons).toEqual([]);
});

// C3-04b — the REAL historical v1 receipt is declined for canonical scope.
test("C3-04b the committed C1 v1 receipt is declined (v1 cannot yield CURRENT)", () => {
	const text = base.readText(
		".factory/evidence/ACT-CLINEMM-VTK-CQ-05-C1-CANONICAL-COMPILED-ARTIFACT-FRESHNESS-AND-SELECTIVE-ROUTE-CLOSURE/w3/vtk10.elm-obligation-eligibility.32618eefc79b.qualify-receipt.json",
	);
	expect(text).not.toBeNull();
	const parsed = parseCanonicalArtifactReceipt(text as string, binding, VTK10);
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.acceptanceReasons.map((r) => r.code)).toContain("DESCRIPTOR_V1_DECLINED_FOR_SCOPE");
	expect(parsed.recordedSchemaVersion).toBe(VTK10_CANONICAL_DESCRIPTOR_SCHEMA);
});

// C3-04c — incomplete v2 (a silently missing phase) is declined.
test("C3-04c an incomplete v2 descriptor (missing L2 phase) is declined", () => {
	const d = v2Descriptor() as { evidence: Record<string, unknown> };
	delete d.evidence.l2;
	expect(parse(d as unknown as Record<string, unknown>).acceptanceValid).toBe(false);
});

// C3-04d — frozen formal group census enforced independently of self-declared totals.
test("C3-04d self-declared theorem totals cannot hide a missing formal group", () => {
	const d = v2Descriptor() as { evidence: { theorems: { perTarget: unknown[] } } };
	d.evidence.theorems.perTarget = d.evidence.theorems.perTarget.filter(
		(g) => (g as { file: string }).file !== "spec.dfy",
	);
	const parsed = parse(d as unknown as Record<string, unknown>);
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.acceptanceReasons.map((r) => r.code)).toContain("DESCRIPTOR_V2_THEOREM_GROUP_MISMATCH");
});

// C3-04e — a tampered self-declared closure fingerprint is recomputed and refused.
test("C3-04e a tampered closure fingerprint is caught by independent recomputation", () => {
	const d = v2Descriptor();
	d.buildClosureFingerprint = `sha256:${"0".repeat(64)}`;
	const parsed = parse(d);
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.acceptanceReasons.map((r) => r.code)).toContain(
		"DESCRIPTOR_BUILD_CLOSURE_FINGERPRINT_MISMATCH",
	);
});

// C3-04f — a tampered external dependency set fingerprint is recomputed and refused.
test("C3-04f a tampered external dependency set fingerprint is refused", () => {
	const d = v2Descriptor() as { externalDependencyCommitment: { setFingerprint: string } };
	d.externalDependencyCommitment.setFingerprint = `sha256:${"1".repeat(64)}`;
	const parsed = parse(d as unknown as Record<string, unknown>);
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.acceptanceReasons.map((r) => r.code)).toContain(
		"DESCRIPTOR_EXTERNAL_SET_FINGERPRINT_MISMATCH",
	);
});

// C3-01 — the dependency commitment is a REQUIRED input and a changed commitment
// can never be matched/reused. (The historical v1 baseline never recorded the
// commitment path, so it surfaces as an unrecorded required input — the required
// closure still contains it and the subject is never CURRENT.)
test("C3-01 a changed dependency commitment can never be matched or CURRENT", () => {
	const report = runOver({
		[ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH]: {
			transformText: (t) => t.replace("1.0.5", "1.0.6"),
		},
	});
	const s = subject(report, VTK10);
	const requiredButUnmatched = [
		...s.sourceFreshness.changed,
		...s.sourceFreshness.unrecordedRequired,
	];
	expect(requiredButUnmatched).toContain(ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH);
	expect(s.sourceFreshness.matched).not.toContain(ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH);
	expect(s.applicability.status).not.toBe("CURRENT");
}, 60_000);

// C3-02 — a changed proof input invalidates the canonical binding.
test("C3-02 a changed proof input invalidates the canonical binding (never CURRENT)", () => {
	const proofPath = VTK10_CANONICAL_PROOF_CONSUMER_INPUTS[0].path;
	const report = runOver({ [proofPath]: { replaceText: "mutated-proof\n" } });
	const s = subject(report, VTK10);
	// ACT-CLINEMM-VTK-CQ-05-C4 — the historical v1 baseline records no complete
	// closure, so a changed proof input surfaces as changed OR as an unrecorded
	// required input. Either way it is NEVER matched and NEVER CURRENT.
	const affected = [...s.sourceFreshness.changed, ...s.sourceFreshness.unrecordedRequired];
	expect(affected).toContain(proofPath);
	expect(s.sourceFreshness.matched).not.toContain(proofPath);
	expect(s.applicability.status).not.toBe("CURRENT");
});

// C3-03 — material-file-count verification in the external dependency verifier.
test("C3-03 material-file count mismatch is detected", () => {
	const root = mkdtempSync(join(tmpdir(), "cq05c3-c3-03-"));
	try {
		const dir = join(root, "elm", "core", "1.0.5");
		mkdirSync(join(dir, "src"), { recursive: true });
		writeFileSync(join(dir, "elm.json"), JSON.stringify({ name: "elm/core", version: "1.0.5" }), "utf8");
		writeFileSync(join(dir, "src", "Main.elm"), "module Main exposing (x)\nx = 1\n", "utf8");
		const parsed = parseExternalDependencyCommitment(
			JSON.stringify({
				schema: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
				elmVersion: "0.19.2",
				resolvedFrom: "x",
				digestAlgorithm: "y",
				packages: [
					{
						name: "elm/core",
						version: "1.0.5",
						materialFileCount: 3,
						contentDigest: `sha256:${"c".repeat(64)}`,
					},
				],
				exclusions: [{ pattern: "docs.json", reason: "not read by elm make" }],
			}),
		);
		const result = verifyExternalDependencyContents(root, parsed.commitment as never);
		expect(result.ok).toBe(false);
		expect(result.reasons.map((r) => r.code)).toContain("EXTERNAL_PACKAGE_FILE_COUNT_MISMATCH");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

// C3-05 — unrelated input change conserves status; canonical scope makes no
// local/installed/executing runtime artifact identity claim.
test("C3-05 unrelated input change conserves the canonical subject status", () => {
	const before = subject(evaluateStatus(base, { observer: SUPPRESSED_OBSERVER }), VTK10).applicability.status;
	const report = runOver({ "docs/unrelated-cq05-c3-fixture.txt": { replaceText: "changed\n" } });
	const s = subject(report, VTK10);
	expect(s.applicability.status).toBe(before);
	const canon = s.artifactBinding.find((a) => a.scope === "CANONICAL_COMPILED_ARTIFACT_DERIVATION");
	expect(canon).toBeDefined();
	expect(canon?.commitBound).toBe(false);
	expect(canon?.workingTreeObservation).toBe("not-observed");
});
