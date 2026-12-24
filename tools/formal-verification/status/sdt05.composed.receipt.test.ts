// ACT-CLINEMM-CQ-06-C3-C1-SDT05-EXECUTABLE-COMPOSED-CAMPAIGN-01
//
// FOCUSED CONTROLS FOR THE SDT-05 TYPED COMPOSED RECEIPT VALIDATOR.
//
// The positive fixture is a COHERENT SYNTHETIC receipt + artifact map (clearly
// labeled, built from the campaign's own fixed rosters) whose provenance is the
// real committed roster bytes. The negative controls mutate one load-bearing
// field/artifact at a time and require the validator to REFUSE.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	SDT05_ADVERSE_EXPECTATIONS,
	SDT05_COMPOSED_ACT_ID,
	SDT05_COMPOSED_EVIDENCE_ROOT,
	SDT05_COMPOSED_PHASE_ROSTER,
	SDT05_COMPOSED_RECEIPT_SCHEMA,
	SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT05_COMPOSED_SCOPE,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_COMPOSED_SUBJECT_ID,
	SDT05_EXECUTION_OWNER_ACT_ID,
	SDT05_FINAL_PHASE_ID,
	SDT05_MODEL_EXPECTATIONS,
	SDT05_ORACLE_EXPECTATIONS,
	SDT05_PHASE_EXPECTED_EXIT,
	SDT05_WITNESS_FILES,
	SDT05_WITNESS_FILE_TITLES,
	SDT05_WITNESS_TOTAL,
} from "../verification/sdt05.composed.campaign.ts";
import {
	SDT05_EXPECTED_EXECUTION_COUNTS,
	SDT05_PHASE_ARTIFACT_FILES,
	parseSdt05ComposedReceipt,
	type Sdt05ComposedEvidenceView,
	type Sdt05ComposedProvenance,
} from "./sdt05.composed.receipt.ts";

const REPO = join(import.meta.dir, "../../..");
const COMMIT = "1111111111111111111111111111111111111111";
const TREE = "2222222222222222222222222222222222222222";
const INVOCATION_ROOT = `${SDT05_COMPOSED_EVIDENCE_ROOT}/campaign`;

const sha = (text: string): string => createHash("sha256").update(text).digest("hex");

const provenance: Sdt05ComposedProvenance = {
	resolveTree: (commit) => (commit === COMMIT ? TREE : null),
	readBlobSha256: (commit, path) => {
		if (commit !== COMMIT) return null;
		const abs = join(REPO, path);
		if (!existsSync(abs)) return null;
		return sha(readFileSync(abs, "utf8"));
	},
	readBlobText: (commit, path) => {
		if (commit !== COMMIT) return null;
		const abs = join(REPO, path);
		if (!existsSync(abs)) return null;
		return readFileSync(abs, "utf8");
	},
};

interface Fixture {
	receipt: Record<string, unknown>;
	files: Record<string, string>;
}

function buildFixture(): Fixture {
	const files: Record<string, string> = {};
	const artifactsByPhase: Record<string, Array<{ path: string; sha256: string }>> = {};
	const put = (phaseId: string, fileName: string, content: string) => {
		const p = `${INVOCATION_ROOT}/phases/${phaseId}/${fileName}`;
		files[p] = content;
		const list = artifactsByPhase[phaseId] ?? [];
		list.push({ path: p, sha256: sha(content) });
		artifactsByPhase[phaseId] = list;
	};

	// MODEL_VERIFY_AUDIT artifacts
	for (const spec of SDT05_MODEL_EXPECTATIONS) {
		put(
			"MODEL_VERIFY_AUDIT",
			`${spec.tag}.verify.log`,
			`\nDafny program verifier finished with ${spec.verified} verified, 0 errors\n`,
		);
		put("MODEL_VERIFY_AUDIT", `${spec.tag}.audit.log`, "Dafny auditor completed with 0 findings\n");
	}
	put("MODEL_VERIFY_AUDIT", "summary.json", "{}\n");

	// ORACLE_GENERATION artifacts (rows come from the committed fixtures)
	for (const spec of SDT05_ORACLE_EXPECTATIONS) {
		const fixtureText = readFileSync(join(REPO, spec.fixtureRel), "utf8");
		const rows = fixtureText
			.split("\n")
			.map((l) => l.trim())
			.filter((l) => l.startsWith(spec.rowPrefix));
		put("ORACLE_GENERATION", `${spec.tag}.rows.txt`, `${rows.join("\n")}\n`);
		put("ORACLE_GENERATION", `${spec.tag}.log`, `\nDafny program verifier finished with 1 verified, 0 errors\n${rows.join("\n")}\n`);
	}
	put("ORACLE_GENERATION", "summary.json", "{}\n");

	// CORRESPONDENCE_WITNESS artifacts
	const report = {
		success: true,
		numTotalTests: SDT05_WITNESS_TOTAL,
		numPassedTests: SDT05_WITNESS_TOTAL,
		numFailedTests: 0,
		numPendingTests: 0,
		numTodoTests: 0,
		startTime: Date.now(),
		testResults: SDT05_WITNESS_FILES.map((rel) => ({
			name: `/repo/apps/vscode/${rel}`,
			status: "passed",
			assertionResults: (SDT05_WITNESS_FILE_TITLES[rel] ?? []).map((title) => ({ title, status: "passed" })),
		})),
	};
	put("CORRESPONDENCE_WITNESS", "witness-report.json", `${JSON.stringify(report, null, 2)}\n`);
	put("CORRESPONDENCE_WITNESS", "witness.log", "");
	put("CORRESPONDENCE_WITNESS", "summary.json", "{}\n");

	// ADVERSE artifacts
	for (const spec of SDT05_ADVERSE_EXPECTATIONS) {
		put(
			"ADVERSE",
			`${spec.id}.log`,
			`STDOUT:\nSTDERR:\nCORRESPONDENCE_MISMATCH_DETECTED ${spec.tag} ${spec.oracleMarker} ${spec.mutantMarker}\n`,
		);
	}
	put("ADVERSE", "summary.json", "{}\n");

	// source inputs (real committed bytes)
	const entries = SDT05_COMPOSED_SOURCE_INPUTS.map((spec) => ({
		path: spec.path,
		role: spec.role,
		sha256: sha(readFileSync(join(REPO, spec.path), "utf8")),
	}));
	const closureFingerprint = sha(
		entries
			.map((e) => `${e.path}\0${e.sha256}\n`)
			.sort()
			.join(""),
	);

	const phases = SDT05_COMPOSED_PHASE_ROSTER.map((phaseId) => {
		const count = SDT05_EXPECTED_EXECUTION_COUNTS[phaseId];
		const exit = SDT05_PHASE_EXPECTED_EXIT[phaseId];
		return {
			phaseId,
			required: true,
			status: "PASS",
			commands: Array.from({ length: count }, () => ({
				argv: ["x"],
				cwd: "/repo",
				exit,
				signal: null,
				timedOut: false,
				spawnFailed: false,
				startedAt: new Date().toISOString(),
				finishedAt: new Date().toISOString(),
				durationMs: 1,
				stdoutSha256: "0".repeat(64),
				stderrSha256: "0".repeat(64),
			})),
			executionCount: count,
			expected: {},
			actual: {},
			artifacts: artifactsByPhase[phaseId] ?? [],
			failureReasons: [],
		};
	});

	const receipt: Record<string, unknown> = {
		schema: SDT05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: SDT05_COMPOSED_ACT_ID,
		campaignDefinitionAct: SDT05_COMPOSED_ACT_ID,
		executionOwnerAct: SDT05_EXECUTION_OWNER_ACT_ID,
		subject: { id: SDT05_COMPOSED_SUBJECT_ID, scope: SDT05_COMPOSED_SCOPE },
		invocation: {
			id: "synthetic",
			runner: "tools/formal-verification/verification/sdt05.composed.campaign.ts",
			argv: ["--ref", COMMIT, "--out-dir", INVOCATION_ROOT],
			cwd: REPO,
			startedAt: new Date().toISOString(),
			finishedAt: new Date().toISOString(),
			durationMs: 1,
			executionCount: Object.values(SDT05_EXPECTED_EXECUTION_COUNTS).reduce((a, b) => a + b, 0),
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
			bun: { name: "bun", path: "/home/bun/bin/bun", realPath: "/home/bun/bin/bun", version: "1.4.4" },
			python3: { name: "python3", path: "/usr/bin/python3", realPath: "/usr/bin/python3", version: "Python 3.12.14" },
			bunRuntimeVersion: "1.4.4",
			pinnedExpectations: {},
			flakeLockSha256: "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
		},
		frozenCustody: [{ root: ".factory/evidence/X", entries: 1, manifestSha256: "0".repeat(64), failures: [] }],
		sourceInputs: {
			before: entries.map((e) => ({ ...e })),
			after: entries.map((e) => ({ ...e })),
			drift: [],
			failures: [],
			closureFingerprintBefore: closureFingerprint,
			closureFingerprintAfter: closureFingerprint,
			closureRoster: entries.map((e) => e.path),
		},
		phases,
		finalComposedQualification: {
			phaseId: SDT05_FINAL_PHASE_ID,
			status: "PASS",
			suppliedByUser: false,
			derivedFrom: [...SDT05_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...SDT05_COMPOSED_PHASE_ROSTER],
			includedPhases: [...SDT05_COMPOSED_PHASE_ROSTER],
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

function validate(fixture: Fixture, root: Record<string, unknown> = fixture.receipt) {
	const evidence: Sdt05ComposedEvidenceView = {
		readText: (p) => fixture.files[p] ?? null,
		sha256: (p) => (p in fixture.files ? sha(fixture.files[p]!) : null),
	};
	// delivery: a fresh structuredClone so mutations never leak between controls
	return parseSdt05ComposedReceipt(JSON.stringify(root), { evidence, provenance });
}

function codes(result: ReturnType<typeof parseSdt05ComposedReceipt>): string[] {
	return result.acceptanceReasons.map((r) => r.code);
}

describe("SDT-05 typed composed receipt validator — coherent synthetic positive", () => {
	it("accepts a coherent synthetic receipt derived from real roster bytes", () => {
		const fixture = buildFixture();
		const result = validate(fixture);
		expect(result.acceptanceReasons).toEqual([]);
		expect(result.acceptanceValid).toBe(true);
		expect(result.executionCommit).toBe(COMMIT);
		expect(result.executionTree).toBe(TREE);
		expect(result.invocationRoot).toBe(INVOCATION_ROOT);
		expect(Object.keys(recordedOf(result)).length).toBeGreaterThan(0);
	});
});

function recordedOf(result: ReturnType<typeof parseSdt05ComposedReceipt>) {
	return result.recordedInputs;
}

describe("SDT-05 typed composed receipt validator — recorded toolchain identity", () => {
	it("records the effective solver identity and derives the pinned-environment rev from the execution subject flake.lock", () => {
		const result = validate(buildFixture());
		expect(result.acceptanceValid).toBe(true);
		expect(result.recordedTools.solver_version).toBe("4.16.0");
		expect(result.recordedTools.solver_kind).toBe("z3");
		expect(result.recordedTools.z3_path).toBe("/nix/store/y/bin/z3");
		expect(result.recordedPinnedEnv.nixpkgs_rev).toBe("8c91a71d13451abc40eb9dae8910f972f979852f");
	});

	it("refuses when the execution subject flake.lock resolves no nixpkgs rev", () => {
		const fixture = buildFixture();
		const evidence: Sdt05ComposedEvidenceView = {
			readText: (p) => fixture.files[p] ?? null,
			sha256: (p) => (p in fixture.files ? sha(fixture.files[p]!) : null),
		};
		const noRev: Sdt05ComposedProvenance = {
			...provenance,
			readBlobText: (commit, path) =>
				path === "tools/formal-verification/flake.lock"
					? JSON.stringify({ nodes: {} })
					: provenance.readBlobText(commit, path),
		};
		const result = parseSdt05ComposedReceipt(JSON.stringify(fixture.receipt), {
			evidence,
			provenance: noRev,
		});
		expect(result.acceptanceValid).toBe(false);
		expect(result.acceptanceReasons.map((r) => r.code)).toContain(
			"SDT05_EXECUTION_NIXPKGS_REV_ABSENT",
		);
	});
});

describe("SDT-05 typed composed receipt validator — refusal discriminators", () => {
	const refusalCases: Array<[string, (f: Fixture) => Record<string, unknown>, string]> = [
		[
			"wrong schema",
			(f) => {
				f.receipt.schema = "ESPC02_COMPOSED_PROOF_RECEIPT";
				return f.receipt;
			},
			"SDT05_SCHEMA_UNSUPPORTED",
		],
		[
			"wrong declared scope",
			(f) => {
				(f.receipt.subject as Record<string, unknown>).scope = "something else";
				return f.receipt;
			},
			"SDT05_SUBJECT_SCOPE_MISMATCH",
		],
		[
			"wrong execution owner act",
			(f) => {
				f.receipt.executionOwnerAct = SDT05_COMPOSED_ACT_ID;
				return f.receipt;
			},
			"SDT05_EXECUTION_OWNER_ACT_MISMATCH",
		],
		[
			"caller-supplied final PASS on a missing phase",
			(f) => {
				(f.receipt.phases as Array<Record<string, unknown>>).pop();
				return f.receipt;
			},
			"SDT05_DERIVED_AGGREGATION_NOT_PASS",
		],
		[
			"duplicated phase",
			(f) => {
				const phases = f.receipt.phases as Array<Record<string, unknown>>;
				phases.push({ ...phases[0] });
				return f.receipt;
			},
			"SDT05_DERIVED_AGGREGATION_NOT_PASS",
		],
		[
			"absent qualifying git object",
			(f) => {
				(f.receipt.qualifyingSubject as Record<string, unknown>).head = "9".repeat(40);
				(f.receipt.qualifyingSubject as Record<string, unknown>).requestedRef = "9".repeat(40);
				return f.receipt;
			},
			"SDT05_EXECUTION_SUBJECT_UNRESOLVABLE",
		],
		[
			"artifact digest mismatch",
			(f) => {
				const phase = (f.receipt.phases as Array<Record<string, unknown>>).find(
					(p) => p.phaseId === "MODEL_VERIFY_AUDIT",
				) as Record<string, unknown>;
				((phase.artifacts as Array<Record<string, unknown>>)[0] as Record<string, unknown>).sha256 = "f".repeat(64);
				return f.receipt;
			},
			"SDT05_ARTIFACT_DIGEST_MISMATCH",
		],
		[
			"path escape in out-dir",
			(f) => {
				((f.receipt.invocation as Record<string, unknown>).argv as string[])[3] = ".factory/evidence/../evil";
				return f.receipt;
			},
			"SDT05_INVOCATION_ROOT_UNCONFINED",
		],
		[
			"source input drift between before and after",
			(f) => {
				const src = f.receipt.sourceInputs as Record<string, unknown>;
				const after = src.after as Array<Record<string, unknown>>;
				after[0]!.sha256 = "a".repeat(64);
				return f.receipt;
			},
			"SDT05_SOURCE_BEFORE_AFTER_DIVERGENCE",
		],
		[
			"unlisted source path",
			(f) => {
				const src = f.receipt.sourceInputs as Record<string, unknown>;
				(src.before as Array<Record<string, unknown>>).push({
					path: "tools/not-in-roster.txt",
					role: "extra",
					sha256: "b".repeat(64),
				});
				return f.receipt;
			},
			"SDT05_SOURCE_UNRECORDED_EXTRA",
		],
	[
			"substituted oracle row",
			(f) => {
				const p = `${INVOCATION_ROOT}/phases/ORACLE_GENERATION/parent.rows.txt`;
				f.files[p] = f.files[p]!.replace("status=complete", "status=refused");
				const phase = (f.receipt.phases as Array<Record<string, unknown>>).find(
					(x) => x.phaseId === "ORACLE_GENERATION",
				) as Record<string, unknown>;
				const artifact = (phase.artifacts as Array<Record<string, unknown>>).find(
					(a) => a.path === p,
				) as Record<string, unknown>;
				artifact.sha256 = sha(f.files[p]!);
				return f.receipt;
			},
			"SDT05_ORACLE_ROW_MISMATCH",
		],
		[
			"skipped witness test",
			(f) => {
				const p = `${INVOCATION_ROOT}/phases/CORRESPONDENCE_WITNESS/witness-report.json`;
				const report = JSON.parse(f.files[p]!) as Record<string, unknown>;
				(report.testResults as Array<Record<string, unknown>>)[0]!.assertionResults = (
					(report.testResults as Array<Record<string, unknown>>)[0]!.assertionResults as Array<Record<string, unknown>>
				).map((a, i) => (i === 0 ? { ...a, status: "skipped" } : a));
				f.files[p] = `${JSON.stringify(report)}\n`;
				const phase = (f.receipt.phases as Array<Record<string, unknown>>).find(
					(x) => x.phaseId === "CORRESPONDENCE_WITNESS",
				) as Record<string, unknown>;
				const artifact = (phase.artifacts as Array<Record<string, unknown>>).find((a) => a.path === p) as Record<
					string,
					unknown
				>;
				artifact.sha256 = sha(f.files[p]!);
				return f.receipt;
			},
			"SDT05_WITNESS_TEST_NOT_PASSED",
		],
		[
			"audit finding present",
			(f) => {
				const p = `${INVOCATION_ROOT}/phases/MODEL_VERIFY_AUDIT/parent.audit.log`;
				f.files[p] = "Dafny auditor completed with 1 findings\n";
				const phase = (f.receipt.phases as Array<Record<string, unknown>>).find(
					(x) => x.phaseId === "MODEL_VERIFY_AUDIT",
				) as Record<string, unknown>;
				const artifact = (phase.artifacts as Array<Record<string, unknown>>).find((a) => a.path === p) as Record<
					string,
					unknown
				>;
				artifact.sha256 = sha(f.files[p]!);
				return f.receipt;
			},
			"SDT05_AUDIT_FINDINGS_PRESENT",
		],
		[
			"adverse control non-semantic exit",
			(f) => {
				const phase = (f.receipt.phases as Array<Record<string, unknown>>).find(
					(x) => x.phaseId === "ADVERSE",
				) as Record<string, unknown>;
				((phase.commands as Array<Record<string, unknown>>)[0] as Record<string, unknown>).exit = 0;
				return f.receipt;
			},
			"SDT05_PHASE_COMMAND_EXIT",
		],
	];
	for (const [name, mutate, expectedCode] of refusalCases) {
		it(`refuses: ${name}`, () => {
			const fixture = buildFixture();
			const root = mutate(fixture);
			const result = validate(fixture, root);
			expect(result.acceptanceValid).toBe(false);
			expect(codes(result)).toContain(expectedCode);
		});
	}
});
