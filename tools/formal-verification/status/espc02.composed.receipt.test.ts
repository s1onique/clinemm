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
	ESPC02_CHILD_MUTANT_IDS,
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_EXPECTED_MODEL_VERIFIED,
	ESPC02_FINAL_PHASE_ID,
	MODEL_PHASES,
	PARENT_MUTANT_IDS,
	PARENT_Q_ROWS,
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1 measured R23 apps/vscode population.
	R23_TELEMETRY_FULL_NAMES,
	R23_TOOL_FULL_NAMES,
	R23_TOTAL_CASES,
} from "../verification/espc02.composed.campaign.ts";
import {
	ESPC02_COMPOSED_BINDING_KIND,
	ESPC02_PHASE_ARTIFACT_FILES,
	parseEspcComposedReceipt,
	type EspcComposedEvidenceView,
	type EspcComposedProvenance,
} from "./espc02.composed.receipt.ts";
// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the independently declared generated
// protobuf output and installed Zod dependency rosters used by the fixture.
import {
	R23_GENERATED_PROTO_PATHS,
	R23_ZOD_DEPENDENCY_PATHS,
} from "../verification/espc02c1.r23-measured-closure.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
const COMMIT = "a".repeat(40);
const TREE = "b".repeat(40);
const OUT_DIR = ".factory/evidence/ACT-CLINEMM-SYNTHETIC-ESPC/CAMPAIGN";
// Matches the pinned dafny executable path declared in the fixture toolchain.
const DAFNY_PATH = "/nix/store/x/bin/dafny";
const FLAKE_LOCK_TEXT = readFileSync(resolve(REPO_ROOT, "tools/formal-verification/flake.lock"), "utf8");
const FLAKE_LOCK_SHA = sha256(FLAKE_LOCK_TEXT);

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1: STRUCTURALLY FAITHFUL synthetic R23
 * apps/vscode report. The identity population is the INDEPENDENTLY DECLARED
 * roster imported from the campaign (55 tool + 22 telemetry = 77), never a
 * claim copied from the receipt under test.
 */
function syntheticR23Report(): Record<string, unknown> {
	const fileEntry = (suffix: string, fullNames: readonly string[]) => ({
		name: `${REPO_ROOT}/${suffix}`,
		status: "passed",
		assertionResults: fullNames.map((fullName) => ({
			fullName,
			title: fullName,
			status: "passed",
		})),
	});
	return {
		success: true,
		numTotalTests: R23_TOTAL_CASES,
		numPassedTests: R23_TOTAL_CASES,
		numFailedTests: 0,
		numPendingTests: 0,
		numTodoTests: 0,
		testResults: [
			fileEntry("apps/vscode/src/sdk/vscode-run-commands-telemetry.test.ts", R23_TELEMETRY_FULL_NAMES),
			fileEntry("apps/vscode/src/sdk/vscode-run-commands-tool.test.ts", R23_TOOL_FULL_NAMES),
		],
	};
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): STRUCTURALLY FAITHFUL synthetic AFV
 * artifact-freshness receipt. Its config digest agrees with the fixture's
 * recorded source input for apps/vscode/vitest.config.ts, and it carries the
 * five consumed SDK dist files with REAL content hashes — the independent
 * expectations the receiver binds, never claims copied from the receipt.
 */
function syntheticAfvReceipt(): Record<string, unknown> {
	const distFilesFor = (pkg: string, rels: readonly string[]) =>
		rels.map((rel) => ({
			path: `sdk/packages/${pkg}/dist/${rel}`,
			sha256: sha256(`synthetic-dist:${pkg}:${rel}`),
		}));
	return {
		outcome: "FRESH_AFTER_REBUILD",
		ok: true,
		correctiveAction: null,
		receipt: {
			schema: "afv-freshness-receipt-v2",
			outcome: "FRESH_AFTER_REBUILD",
			routeProfile: "vscode-vitest-base-sdk-route",
			subjectHead: COMMIT,
			subjectTree: TREE,
			bunVersion: "1.4.4",
			runnerIdentity: { vitest: "4.1.10", vite: "7.0.0" },
			config: "apps/vscode/vitest.config.ts",
			configDigest: sha256("apps/vscode/vitest.config.ts"),
			configAliasCount: 9,
			baseDir: "apps/vscode",
			requestedSpecifiers: ["@cline/shared", "@cline/llms", "@cline/agents"],
			artifacts: [
				{ specifier: "@cline/shared", kind: "compiled-dist", realPath: "/x/shared/dist/index.js", fileSha256: sha256("a") },
				{ specifier: "@cline/llms", kind: "compiled-dist", realPath: "/x/llms/dist/index.js", fileSha256: sha256("b") },
				{ specifier: "@cline/agents", kind: "compiled-dist", realPath: "/x/agents/dist/index.js", fileSha256: sha256("c") },
			],
			runnerObservations: [],
			sourceDirectFiles: [
				{
					path: "apps/vscode/src/test/cline-core-vitest-stub.ts",
					realPath: "/x/apps/vscode/src/test/cline-core-vitest-stub.ts",
					sha256: sha256("core-stub"),
				},
			],
			closureOrder: ["@cline/shared", "@cline/llms", "@cline/agents"],
			packages: [
				{
					name: "@cline/shared",
					dir: "sdk/packages/shared",
					inputDigest: sha256("in:shared"),
					distDigest: sha256("dist:shared"),
					distFiles: distFilesFor("shared", ["index.js", "db/index.js", "storage/index.js"]),
				},
				{
					name: "@cline/llms",
					dir: "sdk/packages/llms",
					inputDigest: sha256("in:llms"),
					distDigest: sha256("dist:llms"),
					distFiles: distFilesFor("llms", ["index.js"]),
				},
				{
					name: "@cline/agents",
					dir: "sdk/packages/agents",
					inputDigest: sha256("in:agents"),
					distDigest: sha256("dist:agents"),
					distFiles: distFilesFor("agents", ["index.js"]),
				},
			],
			generation: [],
			buildLog: [],
			diagnostics: [],
			durationMs: 1,
		},
	};
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): SYNTHETIC generated-proto and
 * installed-Zod dependency provenance fixture. The populations come from the
 * independently declared rosters; the digests are synthetic.
 */
function syntheticGeneratedDependencyProvenance(): Record<string, unknown> {
	return {
		generated: R23_GENERATED_PROTO_PATHS.map((p) => ({ path: p, sha256: sha256(`proto:${p}`) })),
		dependency: R23_ZOD_DEPENDENCY_PATHS.map((p) => ({
			path: p,
			version: /zod@([^/]+)/.exec(p)?.[1] ?? null,
			sha256: sha256(`zod:${p}`),
		})),
	};
}

/** Reads the CURRENT fixture's generated/dependency provenance artifact for mutation. */
function generatedDependency(fixture: any): any {
	return JSON.parse(
		fixture.artifactMap[
			`${OUT_DIR}/phases/SHARED_WITNESSES/r23-generated-dependency-provenance.json`
		],
	);
}

function artifactTexts(phaseId: string): Record<string, string> {
	const paths: Record<string, string> = {};
	const set = (file: string, text: string) => {
		paths[`${OUT_DIR}/phases/${phaseId}/${file}`] = text;
	};
	// ACT-CLINEMM-ESPC-03-C1-C14 — W1: the SHARED_WITNESSES stage now binds the
	// measured 77-case R23 apps/vscode report beside the original 16 shared cases,
	// plus the incumbent AFV artifact-freshness receipt.
	if (phaseId === "SHARED_WITNESSES") {
		set("r23-vscode-report.json", JSON.stringify(syntheticR23Report()));
		set("r23-artifact-freshness.json", JSON.stringify(syntheticAfvReceipt()));
		set(
			"r23-generated-dependency-provenance.json",
			JSON.stringify(syntheticGeneratedDependencyProvenance()),
		);
	}
	for (const file of ESPC02_PHASE_ARTIFACT_FILES[phaseId as keyof typeof ESPC02_PHASE_ARTIFACT_FILES]) {
		if (!file.endsWith(".json")) set(file, `synthetic log for ${phaseId}/${file}\n`);
	}
	switch (phaseId) {
		case "PARENT_MODEL":
		case "F02_MODEL":
		case "F08_MODEL": {
			// ACT-CLINEMM-ESPC-03-C1-C12 — W1: structurally faithful, PARSEABLE
			// verify + audit log summaries so the receiver independently parses the
			// model evidence instead of trusting the receipt's declared `actual`.
			const verified = ESPC02_EXPECTED_MODEL_VERIFIED[phaseId];
			set(`${phaseId}.log`, `Dafny program verifier finished with ${verified} verified, 0 errors\n`);
			set(`${phaseId}.audit.log`, "Dafny auditor completed with 0 findings\n");
			break;
		}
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
					rows: [...PARENT_Q_ROWS].map((row) => ({ row, result: "MATCH" })),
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
					mutants: [...PARENT_MUTANT_IDS].map((id) => ({
						id,
						failedAsIntended: true,
						dafnyExit: 4,
						semanticFailures: ["synthetic"],
					})),
				}),
			);
			break;
		case "CHILD_ADVERSE":
			set(
				"child-mutants.json",
				JSON.stringify({
					allFailedAsIntended: true,
					version: "4.11.0",
					mutants: [...ESPC02_CHILD_MUTANT_IDS].map((id) => ({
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
			return {
				verified: ESPC02_EXPECTED_MODEL_VERIFIED.PARENT_MODEL,
				errors: 0,
				timeouts: 0,
				exit: 0,
				timedOut: false,
				// ACT-CLINEMM-ESPC-03-C1-C11 — F02: fresh zero-finding audit.
				auditFindings: 0,
				auditExit: 0,
				auditTimedOut: false,
				modelSha256: sha256(MODEL_PHASES.PARENT_MODEL!.modelRel),
			};
		case "F02_MODEL":
			return {
				verified: ESPC02_EXPECTED_MODEL_VERIFIED.F02_MODEL,
				errors: 0,
				timeouts: 0,
				exit: 0,
				timedOut: false,
				auditFindings: 0,
				auditExit: 0,
				auditTimedOut: false,
				modelSha256: sha256(MODEL_PHASES.F02_MODEL!.modelRel),
			};
		case "F08_MODEL":
			return {
				verified: ESPC02_EXPECTED_MODEL_VERIFIED.F08_MODEL,
				errors: 0,
				timeouts: 0,
				exit: 0,
				timedOut: false,
				auditFindings: 0,
				auditExit: 0,
				auditTimedOut: false,
				modelSha256: sha256(MODEL_PHASES.F08_MODEL!.modelRel),
			};
		case "F02_CORRESPONDENCE":
			return { allMatch: true, rows: { H1: "MATCH", H2: "MATCH", H3: "MATCH", H4: "MATCH", H5: "MATCH" } };
		case "PARENT_CORRESPONDENCE":
			return {
				ok: true,
				rows: Object.fromEntries([...PARENT_Q_ROWS].map((row) => [row, "MATCH"])),
			};
		case "SHARED_WITNESSES":
			return {
				passedTests: 16,
				r23: { passedTests: R23_TOTAL_CASES },
				// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the AFV artifact
				// preparation is recorded SEPARATELY (never counted as a witness).
				afv: { outcome: "FRESH_AFTER_REBUILD", ok: true },
			};
		case "F08_CORRESPONDENCE":
			return {
				esr: { passedTests: 12 },
				host: { passedTests: 11 },
				correspondence: { allMatch: true, rows: { T1: "MATCH", T2: "MATCH", T3: "MATCH", T4: "MATCH" } },
			};
		case "PARENT_ADVERSE":
			return {
				allFailedAsIntended: true,
				mutants: [...PARENT_MUTANT_IDS].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4 })),
			};
		case "CHILD_ADVERSE":
			return {
				allFailedAsIntended: true,
				mutants: [...ESPC02_CHILD_MUTANT_IDS].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4 })),
			};
		default:
			return {};
	}
}

const DEFINITION_ACT = "ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01";

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C5 (C03) — SYNTHETIC ACTUAL-SHAPED CUSTODY DATA
// ============================================================================
//
// The positive synthetic fixture now carries an INTERNALLY CONSISTENT and
// INDEPENDENTLY BOUND protected-custody report: one record per protected root,
// with the row population the anchored ORIGINAL manifest actually holds
// (18/17/6/20 — derived from the original manifests committed at the pinned
// anchors). The provenance stub below serves those anchored manifests so the
// parser re-derives the row count itself; nothing is copied from the receipt.
const CUSTODY_MANIFEST_ROWS: Readonly<Record<string, number>> = {
	".factory/evidence/ACT-CLINEMM-ESPC-02-EPISTEMIC-PROGRESS-AUTHORITY-01": 18,
	".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01": 17,
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C1-ESPC-ENROLLMENT-AND-GUARD-CLOSURE-01": 6,
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01": 20,
};
const ANCHOR_COMMITS = [
	"61fcbd07b356af5c4c35aec3c4d62d723c100bf9",
	"f13a3aa8c66dcc63a98a368ec58f0a34d1d2da5d",
	"975e2bc3f6002bc6a56a40b29b3e4911d29759a5",
	"7c9c0ecc25acd467dfbe27a5f618e22b0b74ee1e",
] as const;
function syntheticManifestText(rootPath: string): string {
	const rows = CUSTODY_MANIFEST_ROWS[rootPath] ?? 0;
	return Array.from({ length: rows }, (_, i) => `${"c".repeat(64)}  synthetic-row-${i}\n`).join("");
}
const CUSTODY_MANIFESTS = new Map<string, string>();
for (const rootPath of Object.keys(CUSTODY_MANIFEST_ROWS)) {
	CUSTODY_MANIFESTS.set(`${rootPath}/SHA256SUMS`, syntheticManifestText(rootPath));
}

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
		resolveTree: (c) =>
			c === COMMIT ? TREE : (ANCHOR_COMMITS as readonly string[]).includes(c) ? TREE : null,
		readBlobSha256: (c, p) => {
			if (c === COMMIT && p === "tools/formal-verification/flake.lock") return FLAKE_LOCK_SHA;
			const manifest = CUSTODY_MANIFESTS.get(p);
			if (manifest === undefined) return null;
			if (c === COMMIT) return sha256(manifest);
			return (ANCHOR_COMMITS as readonly string[]).includes(c) ? sha256(manifest) : null;
		},
		readBlobText: (c, p) => {
			if (c === COMMIT && p === "tools/formal-verification/flake.lock") return FLAKE_LOCK_TEXT;
			const manifest = CUSTODY_MANIFESTS.get(p);
			if (manifest === undefined) return null;
			return (ANCHOR_COMMITS as readonly string[]).includes(c) ? manifest : null;
		},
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
		const executionCount =
			phaseId === "F08_CORRESPONDENCE"
				? 3
				: phaseId === "PARENT_MODEL" || phaseId === "F02_MODEL" || phaseId === "F08_MODEL"
					? 2
					: phaseId === "SHARED_WITNESSES"
						? 2
						: 1;
		const isModelPhase = phaseId === "PARENT_MODEL" || phaseId === "F02_MODEL" || phaseId === "F08_MODEL";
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
		if (isModelPhase) {
			// ACT-CLINEMM-ESPC-03-C1-C12 — W1: structurally faithful ordered
			// [verify, audit] command pair bound to the pinned dafny executable,
			// the expected model path and the expected working directory.
			const modelRel = MODEL_PHASES[phaseId]!.modelRel;
			const verifyCmd = { argv: [DAFNY_PATH, "verify", modelRel], cwd: REPO_ROOT, exit: 0, signal: null };
			const auditCmd = { argv: [DAFNY_PATH, "audit", modelRel], cwd: REPO_ROOT, exit: 0, signal: null };
			phase.command = verifyCmd;
			phase.commands = [verifyCmd, auditCmd];
		} else if (phaseId === "SHARED_WITNESSES") {
			// ACT-CLINEMM-ESPC-03-C1-C14 — W1: ordered TWO-INVOCATION witness pair
			// under the PINNED node (16 shared cases + 77 measured R23 cases).
			const nodePath = "/nix/store/n/bin/node";
			const vitestAbs = `${REPO_ROOT}/node_modules/vitest/vitest.mjs`;
			const reportDir = `${REPO_ROOT}/${OUT_DIR}/phases/SHARED_WITNESSES`;
			const sharedCmd = {
				argv: [
					nodePath,
					vitestAbs,
					"run",
					"--config",
					"vitest.config.ts",
					"--reporter=json",
					`--outputFile=${reportDir}/shared-witnesses-report.json`,
					"src/agents/execution-stagnation.sep01c01-novelty-bound.test.ts",
					"src/agents/execution-stagnation.sep01c01-history-bound.test.ts",
				],
				cwd: `${REPO_ROOT}/sdk/packages/shared`,
				exit: 0,
				signal: null,
			};
			const r23Cmd = {
				argv: [
					nodePath,
					vitestAbs,
					"run",
					"--config",
					"vitest.config.ts",
					"--reporter=json",
					`--outputFile=${reportDir}/r23-vscode-report.json`,
					"src/sdk/vscode-run-commands-telemetry.test.ts",
					"src/sdk/vscode-run-commands-tool.test.ts",
				],
				cwd: `${REPO_ROOT}/apps/vscode`,
				exit: 0,
				signal: null,
			};
			phase.command = sharedCmd;
			phase.commands = [sharedCmd, r23Cmd];
			// ACT-CLINEMM-ESPC-03-C1-C14 — W1 (§2.3): the incumbent AFV artifact
			// preparation command, bound SEPARATELY from the two witness runs.
			(phase.actual as Record<string, unknown>).artifactPreparation = {
				argv: [
					"/x/bun",
					"factory/scripts/sdk-artifact-freshness.ts",
					"--config",
					"apps/vscode/vitest.config.ts",
					"--base-dir",
					"apps/vscode",
					"--specifiers",
					"@cline/shared,@cline/llms,@cline/agents",
					"--route-profile",
					"vscode-vitest-base-sdk-route",
				],
				cwd: REPO_ROOT,
				exit: 0,
				signal: null,
			};
		} else if (executionCount > 1) {
			phase.commands = Array.from({ length: executionCount }, () => cmd);
		}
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
		frozenCustody: Object.keys(CUSTODY_MANIFEST_ROWS).map((rootPath) => ({
			root: rootPath,
			entries: CUSTODY_MANIFEST_ROWS[rootPath]!,
			failures: [],
		})),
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
		// ACT-CLINEMM-ESPC-03-C1-C11 — F02: the 19-artifact population gains the
		// three fresh model AUDIT logs (one per model phase), so a complete receipt
		// binds 22 artifacts (verify + audit for each model phase).
		// ACT-CLINEMM-ESPC-03-C1-C14 — W1: SHARED_WITNESSES additionally binds the
		// measured R23 apps/vscode report + log AND the incumbent AFV artifact
		// freshness receipt + preparation log, so the complete population is 26;
		// §2.3 adds the measured generated-proto / installed-Zod provenance
		// artifact, so the complete population is 27.
		expect(result.artifactCount).toBe(27);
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

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C7 — POPULATION-BINDING DISCRIMINATORS (SYNTHETIC)
// ============================================================================
//
// The receiver now binds its ordered row/mutant identities and its expected
// verified-declaration counts to the campaign's SINGLE authoritative definition.
// These controls prove that binding still REFUSES a malformed population:
// omitted, extra, duplicated, reordered, or a wrong expected count.
function replaceArtifact(f: Fixture, phaseId: string, file: string, doc: unknown): void {
	const path = `${OUT_DIR}/phases/${phaseId}/${file}`;
	const text = JSON.stringify(doc);
	f.artifactMap[path] = text;
	phasesOf(f)
		.find((p) => p.phaseId === phaseId)
		.artifacts.find((a: any) => a.path === path).sha256 = sha256(text);
}

describe("ACT-CLINEMM-ESPC-03-C1-C7 — population-binding refusal discriminator (SYNTHETIC)", () => {
	it("refuses an omitted / extra / duplicated / reordered PARENT row population", () => {
		for (const mutate of [
			(rows: string[]) => rows.slice(0, -1),
			(rows: string[]) => [...rows, "Q99"],
			(rows: string[]) => [...rows, rows[0]!],
			(rows: string[]) => [rows[1]!, rows[0]!, ...rows.slice(2)],
		]) {
			const f = buildFixture();
			const rows = mutate([...PARENT_Q_ROWS]);
			replaceArtifact(f, "PARENT_CORRESPONDENCE", "parent-correspondence.json", {
				ok: true,
				rows: rows.map((row) => ({ row, result: "MATCH" })),
			});
			expect(hasReason(parse(f), "ESPC_PARENT_ROW_POPULATION")).toBe(true);
		}
	});

	it("refuses an omitted / extra / duplicated / reordered PARENT mutant population", () => {
		for (const mutate of [
			(ids: string[]) => ids.slice(0, -1),
			(ids: string[]) => [...ids, "MF99-extra"],
			(ids: string[]) => [...ids, ids[0]!],
			(ids: string[]) => [ids[1]!, ids[0]!, ...ids.slice(2)],
		]) {
			const f = buildFixture();
			const ids = mutate([...PARENT_MUTANT_IDS]);
			replaceArtifact(f, "PARENT_ADVERSE", "parent-mutants.json", {
				allFailedAsIntended: true,
				mutants: ids.map((id) => ({ id, failedAsIntended: true, dafnyExit: 4, semanticFailures: ["synthetic"] })),
			});
			expect(hasReason(parse(f), "ESPC_PARENT_MUTANT_POPULATION")).toBe(true);
		}
	});

	it("refuses an omitted / extra / duplicated / reordered CHILD mutant population", () => {
		for (const mutate of [
			(ids: string[]) => ids.slice(0, -1),
			(ids: string[]) => [...ids, "F08-M-T9-extra"],
			(ids: string[]) => [...ids, ids[0]!],
			(ids: string[]) => [ids[1]!, ids[0]!, ...ids.slice(2)],
		]) {
			const f = buildFixture();
			const ids = mutate([...ESPC02_CHILD_MUTANT_IDS]);
			replaceArtifact(f, "CHILD_ADVERSE", "child-mutants.json", {
				allFailedAsIntended: true,
				version: "4.11.0",
				mutants: ids.map((id) => ({
					id,
					failedAsIntended: true,
					dafnyExit: 4,
					outputTail: "Dafny program verifier finished with 40 verified, 1 error",
				})),
			});
			expect(hasReason(parse(f), "ESPC_CHILD_MUTANT_POPULATION")).toBe(true);
		}
	});

	it("refuses a wrong expected verified-declaration count on EACH model phase", () => {
		for (const phaseId of ["PARENT_MODEL", "F02_MODEL", "F08_MODEL"] as const) {
			const f = buildFixture();
			const phase = phasesOf(f).find((p) => p.phaseId === phaseId);
			phase.actual.verified = ESPC02_EXPECTED_MODEL_VERIFIED[phaseId] - 1;
			const r = parse(f);
			expect(r.acceptanceValid).toBe(false);
			expect(hasReason(r, "ESPC_MODEL_VERIFIED_COUNT", phaseId)).toBe(true);
		}
	});

	it("refuses a wrong PARENT_ADVERSE / CHILD_ADVERSE actual-mutant population length", () => {
		const f1 = buildFixture();
		phasesOf(f1).find((p) => p.phaseId === "PARENT_ADVERSE").actual.mutants =
			phasesOf(f1).find((p) => p.phaseId === "PARENT_ADVERSE").actual.mutants.slice(0, -1);
		expect(hasReason(parse(f1), "ESPC_ADVERSE_ACTUAL_POPULATION", "PARENT_ADVERSE")).toBe(true);

		const f2 = buildFixture();
		phasesOf(f2).find((p) => p.phaseId === "CHILD_ADVERSE").actual.mutants =
			phasesOf(f2).find((p) => p.phaseId === "CHILD_ADVERSE").actual.mutants.slice(0, -1);
		expect(hasReason(parse(f2), "ESPC_ADVERSE_ACTUAL_POPULATION", "CHILD_ADVERSE")).toBe(true);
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



describe("ACT-CLINEMM-ESPC-03-C1-C5 — protected-custody admission controls (SYNTHETIC fixtures)", () => {
	it("accepts the complete, independently bound custody report (positive control)", () => {
		const f = buildFixture();
		const r = parse(f);
		expect(r.acceptanceValid).toBe(true);
		expect(r.acceptanceReasons).toEqual([]);
	});

	it("refuses an absent custody report", () => {
		const f = buildFixture();
		delete (f.receipt as any).frozenCustody;
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_REPORT_ABSENT")).toBe(true);
	});

	it("refuses an empty custody report (the C01 admission)", () => {
		const f = buildFixture();
		(f.receipt as any).frozenCustody = [];
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROOT_COUNT", "0")).toBe(true);
		expect(r.acceptanceReasons.filter((x) => x.code === "ESPC_FROZEN_CUSTODY_ROOT_MISSING").length).toBe(4);
	});

	it("refuses a custody report missing one protected root", () => {
		const f = buildFixture();
		(f.receipt as any).frozenCustody = ((f.receipt as any).frozenCustody as any[]).slice(1);
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROOT_MISSING")).toBe(true);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROOT_COUNT", "3")).toBe(true);
	});

	it("refuses a duplicated protected root", () => {
		const f = buildFixture();
		const custody = (f.receipt as any).frozenCustody as any[];
		custody.push({ ...custody[0] });
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROOT_DUPLICATE")).toBe(true);
	});

	it("refuses an extra / foreign protected root", () => {
		const f = buildFixture();
		const custody = (f.receipt as any).frozenCustody as any[];
		custody[0] = { root: ".factory/evidence/ACT-CLINEMM-FOREIGN-ROOT", entries: 18, failures: [] };
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROOT_UNEXPECTED")).toBe(true);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROOT_MISSING")).toBe(true);
	});

	it("refuses a forged row count that disagrees with the anchored manifest", () => {
		const f = buildFixture();
		const custody = (f.receipt as any).frozenCustody as any[];
		custody[0].entries = 17;
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ROW_COUNT", "!=18")).toBe(true);
	});

	it("refuses a non-empty custody failure list", () => {
		const f = buildFixture();
		const custody = (f.receipt as any).frozenCustody as any[];
		custody[1].failures = ["FROZEN_ENTRY_DIGEST_MISMATCH"];
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_FAILURES")).toBe(true);
	});

	it("refuses an unresolvable pinned anchor commit", () => {
		const f = buildFixture();
		const r = parseEspcComposedReceipt(JSON.stringify(f.receipt), {
			evidence: f.evidence,
			provenance: {
				...f.provenance,
				resolveTree: (c) => (c === COMMIT ? TREE : null),
			},
		});
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_ANCHOR_UNRESOLVABLE")).toBe(true);
	});

	it("refuses an unresolvable anchored manifest", () => {
		const f = buildFixture();
		const r = parseEspcComposedReceipt(JSON.stringify(f.receipt), {
			evidence: f.evidence,
			provenance: {
				...f.provenance,
				readBlobText: (c, p) =>
					p === "tools/formal-verification/flake.lock" && c === COMMIT ? FLAKE_LOCK_TEXT : null,
			},
		});
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_MANIFEST_UNRESOLVABLE")).toBe(true);
	});

	it("refuses a current execution commit whose frozen manifest bytes drifted", () => {
		const f = buildFixture();
		const r = parseEspcComposedReceipt(JSON.stringify(f.receipt), {
			evidence: f.evidence,
			provenance: {
				...f.provenance,
				readBlobSha256: (c, p) => {
					if (c === COMMIT && p === "tools/formal-verification/flake.lock") return FLAKE_LOCK_SHA;
					if (p.endsWith("/SHA256SUMS")) {
						return (ANCHOR_COMMITS as readonly string[]).includes(c) ? sha256(CUSTODY_MANIFESTS.get(p)!) : "d".repeat(64);
					}
					return null;
				},
			},
		});
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_FROZEN_CUSTODY_MANIFEST_DRIFT")).toBe(true);
	});

	it("refuses a stale execution subject bound to custody (wrong commit)", () => {
		const f = buildFixture();
		const r = parseEspcComposedReceipt(JSON.stringify(f.receipt), {
			evidence: f.evidence,
			provenance: f.provenance,
			expectedExecutionSubject: { commit: "e".repeat(40), tree: "e".repeat(40) },
		});
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_EXECUTION_SUBJECT_MISMATCH")).toBe(true);
	});
});

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C12 — W1 AUDIT-RECEIVING INTEGRITY CONTROLS
// ============================================================================
//
// Every fixture here is SYNTHETIC_REAL: the actual receiving seam exercised
// with constructed data. The predecessor receiver accepted A1/A2/A3 with
// acceptanceReasons=[] (independently reproduced); these controls now require
// fail-closed refusal with the EXACT intended reason.
function setModelArtifact(f: Fixture, phaseId: string, file: string, text: string): void {
	const p = `${OUT_DIR}/phases/${phaseId}/${file}`;
	f.artifactMap[p] = text;
	const phase = (f.receipt.phases as any[]).find((x) => x.phaseId === phaseId);
	phase.artifacts.find((a: any) => a.path === p).sha256 = sha256(text);
}
function phaseOf(f: Fixture, phaseId: string): any {
	return (f.receipt.phases as any[]).find((x) => x.phaseId === phaseId);
}

describe("ACT-CLINEMM-ESPC-03-C1-C12 — W1 audit-receiving integrity (SYNTHETIC_REAL)", () => {
	it("accepts the complete, structurally faithful positive fixture", () => {
		const r = parse(buildFixture());
		expect(r.acceptanceValid).toBe(true);
		expect(r.acceptanceReasons).toEqual([]);
	});

	it("A1 — refuses an audit log reporting findings despite a recomputed digest and claimed zero", () => {
		const f = buildFixture();
		setModelArtifact(f, "PARENT_MODEL", "PARENT_MODEL.audit.log", "Dafny auditor completed with 3 findings\n");
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_MODEL_AUDIT_LOG_FINDINGS", "PARENT_MODEL")).toBe(true);
	});

	it("refuses a missing audit summary", () => {
		const f = buildFixture();
		setModelArtifact(f, "F02_MODEL", "F02_MODEL.audit.log", "no recognisable audit summary here\n");
		expect(hasReason(parse(f), "ESPC_MODEL_AUDIT_LOG_SUMMARY_ABSENT", "F02_MODEL")).toBe(true);
	});

	it("refuses a conflicting / duplicated audit summary", () => {
		const f = buildFixture();
		setModelArtifact(
			f,
			"F08_MODEL",
			"F08_MODEL.audit.log",
			"Dafny auditor completed with 0 findings\nDafny auditor completed with 5 findings\n",
		);
		expect(hasReason(parse(f), "ESPC_MODEL_AUDIT_LOG_SUMMARY_AMBIGUOUS", "F08_MODEL")).toBe(true);
	});

	it("refuses an audit findings mismatch between the parsed log and the declared actual", () => {
		const f = buildFixture();
		phaseOf(f, "PARENT_MODEL").actual.auditFindings = 2;
		expect(hasReason(parse(f), "ESPC_MODEL_ACTUAL_AUDIT_MISMATCH", "PARENT_MODEL")).toBe(true);
	});

	it("A2 — refuses a phase with the ordered commands array deleted (executionCount retained)", () => {
		const f = buildFixture();
		delete phaseOf(f, "PARENT_MODEL").commands;
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_MODEL_COMMANDS_ABSENT", "PARENT_MODEL")).toBe(true);
	});

	it("A2 — refuses a short or extra command list", () => {
		const f1 = buildFixture();
		phaseOf(f1, "F02_MODEL").commands = [phaseOf(f1, "F02_MODEL").commands[0]];
		expect(hasReason(parse(f1), "ESPC_MODEL_COMMANDS_COUNT", "F02_MODEL:1")).toBe(true);

		const f2 = buildFixture();
		const cmds = phaseOf(f2, "F08_MODEL").commands;
		phaseOf(f2, "F08_MODEL").commands = [cmds[0], cmds[1], cmds[0]];
		expect(hasReason(parse(f2), "ESPC_MODEL_COMMANDS_COUNT", "F08_MODEL:3")).toBe(true);
	});

	it("A3 — refuses unrelated synthetic non-audit commands", () => {
		const f = buildFixture();
		phaseOf(f, "PARENT_MODEL").commands = [
			{ argv: ["echo", "one"], cwd: REPO_ROOT, exit: 0, signal: null },
			{ argv: ["echo", "two"], cwd: REPO_ROOT, exit: 0, signal: null },
		];
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_MODEL_VERIFY_COMMAND_ARGV", "PARENT_MODEL")).toBe(true);
	});

	it("A3 — refuses a reversed [audit, verify] command order", () => {
		const f = buildFixture();
		const p = phaseOf(f, "PARENT_MODEL");
		p.commands = [p.commands[1], p.commands[0]];
		expect(hasReason(parse(f), "ESPC_MODEL_VERIFY_COMMAND_ARGV", "PARENT_MODEL")).toBe(true);
	});

	it("A3 — refuses a duplicated verify command (audit slot wrong)", () => {
		const f = buildFixture();
		const p = phaseOf(f, "F02_MODEL");
		p.commands = [p.commands[0], p.commands[0]];
		expect(hasReason(parse(f), "ESPC_MODEL_AUDIT_COMMAND_ARGV", "F02_MODEL")).toBe(true);
	});

	it("A3 — refuses a wrong model path argument", () => {
		const f = buildFixture();
		const p = phaseOf(f, "F08_MODEL");
		const bad = "tools/formal-verification/verification/some.other.model.dfy";
		p.commands = [
			{ argv: [DAFNY_PATH, "verify", bad], cwd: REPO_ROOT, exit: 0, signal: null },
			{ argv: [DAFNY_PATH, "audit", bad], cwd: REPO_ROOT, exit: 0, signal: null },
		];
		expect(hasReason(parse(f), "ESPC_MODEL_VERIFY_COMMAND_ARGV", "F08_MODEL")).toBe(true);
	});

	it("A3 — refuses a wrong pinned executable and wrong working directory", () => {
		const f1 = buildFixture();
		const p1 = phaseOf(f1, "PARENT_MODEL");
		const modelRel = MODEL_PHASES.PARENT_MODEL!.modelRel;
		p1.commands = [
			{ argv: ["/usr/bin/dafny", "verify", modelRel], cwd: REPO_ROOT, exit: 0, signal: null },
			{ argv: ["/usr/bin/dafny", "audit", modelRel], cwd: REPO_ROOT, exit: 0, signal: null },
		];
		expect(hasReason(parse(f1), "ESPC_MODEL_VERIFY_COMMAND_ARGV", "PARENT_MODEL")).toBe(true);

		const f2 = buildFixture();
		const p2 = phaseOf(f2, "PARENT_MODEL");
		p2.commands = [
			{ argv: [DAFNY_PATH, "verify", modelRel], cwd: "/tmp", exit: 0, signal: null },
			{ argv: [DAFNY_PATH, "audit", modelRel], cwd: "/tmp", exit: 0, signal: null },
		];
		expect(hasReason(parse(f2), "ESPC_MODEL_COMMAND_CWD", "PARENT_MODEL")).toBe(true);
	});

	it("A3 — refuses a nonzero audit exit / signal and a verify-command alias disagreement", () => {
		const f1 = buildFixture();
		phaseOf(f1, "PARENT_MODEL").commands[1].exit = 1;
		expect(hasReason(parse(f1), "ESPC_MODEL_COMMAND_EXIT", "PARENT_MODEL:audit:1")).toBe(true);

		const f2 = buildFixture();
		phaseOf(f2, "PARENT_MODEL").commands[1].signal = "SIGKILL";
		expect(hasReason(parse(f2), "ESPC_MODEL_COMMAND_SIGNAL", "PARENT_MODEL:audit:SIGKILL")).toBe(true);

		const f3 = buildFixture();
		const p3 = phaseOf(f3, "F08_MODEL");
		p3.command = { argv: ["synthetic", "stale"], cwd: REPO_ROOT, exit: 0, signal: null };
		expect(hasReason(parse(f3), "ESPC_MODEL_LEGACY_COMMAND_MISMATCH", "F08_MODEL")).toBe(true);
	});

	it("refuses a verify-log count/error contradiction against the declared PASS", () => {
		const f1 = buildFixture();
		setModelArtifact(f1, "PARENT_MODEL", "PARENT_MODEL.log", "Dafny program verifier finished with 5 verified, 0 errors\n");
		expect(hasReason(parse(f1), "ESPC_MODEL_VERIFY_LOG_COUNT", "PARENT_MODEL:5!=113")).toBe(true);

		const f2 = buildFixture();
		setModelArtifact(f2, "F02_MODEL", "F02_MODEL.log", "Dafny program verifier finished with 58 verified, 2 errors\n");
		const r2 = parse(f2);
		expect(hasReason(r2, "ESPC_MODEL_VERIFY_LOG_ERRORS", "F02_MODEL:2")).toBe(true);

		const f3 = buildFixture();
		setModelArtifact(f3, "F08_MODEL", "F08_MODEL.log", "no summary at all\n");
		expect(hasReason(parse(f3), "ESPC_MODEL_VERIFY_LOG_SUMMARY_ABSENT", "F08_MODEL")).toBe(true);
	});
});

// ============================================================================
// ACT-CLINEMM-ESPC-03-C1-C14 — W1 MEASURED R23 WITNESS REGISTRATION
// ============================================================================
//
// FOCUSED RED DISCRIMINATOR at the ACTUAL receiving completeness seam.
//
// The measured R23 witness population is 77 real Vitest cases in TWO apps/vscode
// files (55 tool + 22 telemetry, of which 12 are the frozen R23-tagged
// discriminators). The predecessor SHARED_WITNESSES phase bound ONLY the 16
// shared cases, and this typed receiver accepted a shared-only SHARED_WITNESSES
// population with acceptanceReasons=[] — a qualification could therefore be
// accepted while the R23 witness command, report, title population and input
// closure were entirely absent.
//
// These controls assert that the receiver REFUSES that omission.
const SHARED_PHASE_DIR = `${OUT_DIR}/phases/SHARED_WITNESSES`;
const R23_WITNESS_ARTIFACTS = ["r23-vscode-report.json", "r23-vscode.log"] as const;

/** Remove the whole R23 apps/vscode witness from an otherwise complete fixture. */
function omitR23Witness(fixture: Fixture): Fixture {
	const shared = phasesOf(fixture).find((p) => p.phaseId === "SHARED_WITNESSES");
	shared.artifacts = (shared.artifacts as Array<Record<string, unknown>>).filter(
		(a) => !R23_WITNESS_ARTIFACTS.some((file) => String(a.path).endsWith(`/${file}`)),
	);
	if (Array.isArray(shared.commands)) {
		shared.commands = (shared.commands as Array<Record<string, unknown>>).filter(
			(c) => !JSON.stringify(c.argv ?? []).includes("vscode-run-commands-tool.test.ts"),
		);
		if (shared.commands.length === 1) delete shared.commands;
	}
	if (shared.executionCount === 2) shared.executionCount = 1;
	for (const file of R23_WITNESS_ARTIFACTS) delete fixture.artifactMap[`${SHARED_PHASE_DIR}/${file}`];
	return fixture;
}

/** Rewrite one SHARED_WITNESSES artifact in place, keeping its digest honest. */
function setSharedArtifact(f: Fixture, file: string, text: string): void {
	const p = `${OUT_DIR}/phases/SHARED_WITNESSES/${file}`;
	f.artifactMap[p] = text;
	const phase = (f.receipt.phases as any[]).find((x) => x.phaseId === "SHARED_WITNESSES");
	phase.artifacts.find((a: any) => a.path === p).sha256 = sha256(text);
}
function r23Report(f: Fixture): any {
	return JSON.parse(f.artifactMap[`${OUT_DIR}/phases/SHARED_WITNESSES/r23-vscode-report.json`]!);
}
function afvReceipt(f: Fixture): any {
	return JSON.parse(f.artifactMap[`${OUT_DIR}/phases/SHARED_WITNESSES/r23-artifact-freshness.json`]!);
}

describe("ACT-CLINEMM-ESPC-03-C1-C14 — W1 R23 shared-only receiving omission", () => {
	it("refuses a shared-only SHARED_WITNESSES population with the R23 apps/vscode witness omitted", () => {
		const f = omitR23Witness(buildFixture());
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_SHARED_R23_ARTIFACT_MISSING")).toBe(true);
	});
});

describe("ACT-CLINEMM-ESPC-03-C1-C14 — W1 R23 receiving negative controls (SYNTHETIC_REAL)", () => {
	it("refuses a missing R23 named identity", () => {
		const f = buildFixture();
		const r = r23Report(f);
		const tool = r.testResults.find((x: any) => x.name.endsWith("vscode-run-commands-tool.test.ts"));
		tool.assertionResults.pop();
		setSharedArtifact(f, "r23-vscode-report.json", JSON.stringify(r));
		expect(hasReason(parse(f), "ESPC_SHARED_R23_MISSING_IDENTITY")).toBe(true);
	});

	it("refuses a duplicate, a renamed and a scalar-substituted R23 population", () => {
		const f1 = buildFixture();
		const r1 = r23Report(f1);
		const tool1 = r1.testResults.find((x: any) => x.name.endsWith("vscode-run-commands-tool.test.ts"));
		tool1.assertionResults.push({ ...tool1.assertionResults[0] });
		setSharedArtifact(f1, "r23-vscode-report.json", JSON.stringify(r1));
		expect(hasReason(parse(f1), "ESPC_SHARED_R23_DUPLICATE_IDENTITY")).toBe(true);

		const f2 = buildFixture();
		const r2 = r23Report(f2);
		const tool2 = r2.testResults.find((x: any) => x.name.endsWith("vscode-run-commands-tool.test.ts"));
		tool2.assertionResults[0].fullName = "a renamed synthetic R23 case";
		setSharedArtifact(f2, "r23-vscode-report.json", JSON.stringify(r2));
		const p2 = parse(f2);
		expect(hasReason(p2, "ESPC_SHARED_R23_UNEXPECTED_IDENTITY")).toBe(true);
		expect(hasReason(p2, "ESPC_SHARED_R23_MISSING_IDENTITY")).toBe(true);

		// A scalar count claiming 77 with NO structured identity population.
		const f3 = buildFixture();
		setSharedArtifact(
			f3,
			"r23-vscode-report.json",
			JSON.stringify({
				success: true,
				numTotalTests: R23_TOTAL_CASES,
				numPassedTests: R23_TOTAL_CASES,
				numFailedTests: 0,
				numPendingTests: 0,
				numTodoTests: 0,
			}),
		);
		expect(hasReason(parse(f3), "ESPC_SHARED_R23_TEST_RESULTS_ABSENT")).toBe(true);
	});

	it("refuses an omitted, reordered or foreign R23 witness invocation", () => {
		const f1 = buildFixture();
		const phase1 = phaseOf(f1, "SHARED_WITNESSES");
		phase1.commands = [phase1.commands[1], phase1.commands[0]];
		const p1 = parse(f1);
		expect(hasReason(p1, "ESPC_SHARED_COMMAND_ARGV")).toBe(true);
		expect(hasReason(p1, "ESPC_SHARED_COMMAND_CWD")).toBe(true);

		const f2 = buildFixture();
		const phase2 = phaseOf(f2, "SHARED_WITNESSES");
		phase2.commands[1].argv[0] = "/usr/bin/node";
		phase2.commands[1].cwd = REPO_ROOT;
		const p2 = parse(f2);
		expect(hasReason(p2, "ESPC_SHARED_COMMAND_ARGV", "r23")).toBe(true);
		expect(hasReason(p2, "ESPC_SHARED_COMMAND_CWD", "r23")).toBe(true);

		const f3 = buildFixture();
		const phase3 = phaseOf(f3, "SHARED_WITNESSES");
		phase3.commands = [phase3.commands[0]];
		expect(hasReason(parse(f3), "ESPC_SHARED_COMMANDS_COUNT", "1")).toBe(true);
	});

	it("refuses a foreign R23 report file, a wrong passed count and a disagreeing actual", () => {
		const f1 = buildFixture();
		const r1 = r23Report(f1);
		r1.testResults[0].name = "synthetic/foreign/not-r23.test.ts";
		setSharedArtifact(f1, "r23-vscode-report.json", JSON.stringify(r1));
		const p1 = parse(f1);
		expect(hasReason(p1, "ESPC_SHARED_R23_FOREIGN_REPORT_FILE")).toBe(true);
		expect(hasReason(p1, "ESPC_SHARED_R23_EXPECTED_FILE_ABSENT")).toBe(true);

		const f2 = buildFixture();
		const r2 = r23Report(f2);
		r2.numPassedTests = 16;
		setSharedArtifact(f2, "r23-vscode-report.json", JSON.stringify(r2));
		expect(hasReason(parse(f2), "ESPC_SHARED_R23_PASSED", "16")).toBe(true);

		const f3 = buildFixture();
		phaseOf(f3, "SHARED_WITNESSES").actual.r23 = { passedTests: 16 };
		expect(hasReason(parse(f3), "ESPC_SHARED_R23_ACTUAL_PASSED", "16")).toBe(true);
	});

	it("refuses an omitted measured R23 closure path from the recorded source inputs", () => {
		const f = buildFixture();
		const target = "apps/vscode/src/sdk/task-work-ledger/contracts.ts";
		const src = sourceOf(f);
		src.before = src.before.filter((e: any) => e.path !== target);
		src.after = src.after.filter((e: any) => e.path !== target);
		const r = parse(f);
		expect(r.acceptanceValid).toBe(false);
		expect(hasReason(r, "ESPC_SOURCE_ROSTER_ENTRY_MISSING", target)).toBe(true);
	});
});

describe("ACT-CLINEMM-ESPC-03-C1-C14 — W1 AFV artifact provenance controls (SYNTHETIC_REAL)", () => {
	it("refuses an absent or non-fresh AFV provenance receipt", () => {
		const f1 = buildFixture();
		const phase1 = phaseOf(f1, "SHARED_WITNESSES");
		phase1.artifacts = (phase1.artifacts as any[]).filter(
			(a) => !String(a.path).endsWith("/r23-artifact-freshness.json"),
		);
		delete f1.artifactMap[`${OUT_DIR}/phases/SHARED_WITNESSES/r23-artifact-freshness.json`];
		expect(hasReason(parse(f1), "ESPC_SHARED_AFV_ARTIFACT_MISSING")).toBe(true);

		const f2 = buildFixture();
		const doc = afvReceipt(f2);
		doc.outcome = "STALE";
		doc.ok = false;
		setSharedArtifact(f2, "r23-artifact-freshness.json", JSON.stringify(doc));
		const p2 = parse(f2);
		expect(hasReason(p2, "ESPC_SHARED_AFV_NOT_OK")).toBe(true);
		expect(hasReason(p2, "ESPC_SHARED_AFV_OUTCOME", "STALE")).toBe(true);
	});

	it("refuses AFV provenance for a different subject or a disagreeing config digest", () => {
		const f1 = buildFixture();
		const doc1 = afvReceipt(f1);
		doc1.receipt.subjectHead = "f".repeat(40);
		setSharedArtifact(f1, "r23-artifact-freshness.json", JSON.stringify(doc1));
		expect(hasReason(parse(f1), "ESPC_SHARED_AFV_SUBJECT_HEAD")).toBe(true);

		const f2 = buildFixture();
		const doc2 = afvReceipt(f2);
		doc2.receipt.configDigest = sha256("some-other-config");
		setSharedArtifact(f2, "r23-artifact-freshness.json", JSON.stringify(doc2));
		expect(hasReason(parse(f2), "ESPC_SHARED_AFV_CONFIG_DIGEST_MISMATCH")).toBe(true);
	});

	it("refuses a missing consumed dist identity, a missing core stub and a missing preparation", () => {
		const f1 = buildFixture();
		const doc1 = afvReceipt(f1);
		doc1.receipt.packages[0].distFiles = doc1.receipt.packages[0].distFiles.filter(
			(x: any) => !x.path.endsWith("db/index.js"),
		);
		setSharedArtifact(f1, "r23-artifact-freshness.json", JSON.stringify(doc1));
		expect(
			hasReason(parse(f1), "ESPC_SHARED_AFV_CONSUMED_DIST_MISSING", "sdk/packages/shared/dist/db/index.js"),
		).toBe(true);

		const f2 = buildFixture();
		const doc2 = afvReceipt(f2);
		doc2.receipt.sourceDirectFiles = [];
		setSharedArtifact(f2, "r23-artifact-freshness.json", JSON.stringify(doc2));
		expect(hasReason(parse(f2), "ESPC_SHARED_AFV_SOURCE_DIRECT_CORE_STUB_ABSENT")).toBe(true);

		const f3 = buildFixture();
		delete phaseOf(f3, "SHARED_WITNESSES").actual.artifactPreparation;
		expect(hasReason(parse(f3), "ESPC_SHARED_AFV_PREPARATION_ABSENT")).toBe(true);

		const f4 = buildFixture();
		phaseOf(f4, "SHARED_WITNESSES").actual.artifactPreparation.argv[1] = "factory/scripts/other.ts";
		expect(hasReason(parse(f4), "ESPC_SHARED_AFV_PREPARATION_ARGV")).toBe(true);
	});

	it("refuses an AFV receipt that never bound the gate-owned route profile", () => {
		// MEASURED DEFECT (ACT-CLINEMM-ESPC-03-C1-C14, canonical campaign at
		// b0b1ddbc): the preparation recorded routeProfile=null. Artifacts were
		// PREPARED, but the gate-owned route profile was never bound, so the route
		// config/base identity, compiled specifier closure, actual runner
		// resolution and SOURCE-DIRECT @cline/core stub were never qualified.
		const f1 = buildFixture();
		const doc1 = afvReceipt(f1);
		doc1.receipt.routeProfile = null;
		setSharedArtifact(f1, "r23-artifact-freshness.json", JSON.stringify(doc1));
		expect(hasReason(parse(f1), "ESPC_SHARED_AFV_ROUTE_PROFILE", "null")).toBe(true);

		const f2 = buildFixture();
		const doc2 = afvReceipt(f2);
		doc2.receipt.routeProfile = "some-other-route";
		setSharedArtifact(f2, "r23-artifact-freshness.json", JSON.stringify(doc2));
		expect(hasReason(parse(f2), "ESPC_SHARED_AFV_ROUTE_PROFILE", "some-other-route")).toBe(true);

		// A preparation argv that does not request the gate-owned profile is refused.
		const f3 = buildFixture();
		const prep3 = phaseOf(f3, "SHARED_WITNESSES").actual.artifactPreparation;
		prep3.argv = prep3.argv.slice(0, prep3.argv.length - 2);
		expect(hasReason(parse(f3), "ESPC_SHARED_AFV_PREPARATION_ARGV")).toBe(true);

		// The absolute config identity the CLI records when it does NOT persist a
		// route-bound receipt is refused as well.
		const f4b = buildFixture();
		const doc4 = afvReceipt(f4b);
		doc4.receipt.config = "/x/apps/vscode/vitest.config.ts";
		setSharedArtifact(f4b, "r23-artifact-freshness.json", JSON.stringify(doc4));
		expect(
			hasReason(parse(f4b), "ESPC_SHARED_AFV_CONFIG", "/x/apps/vscode/vitest.config.ts"),
		).toBe(true);
	});
});

describe("ACT-CLINEMM-ESPC-03-C1-C14 — W1 generated-proto / installed-Zod provenance controls (SYNTHETIC_REAL)", () => {
	it("refuses an absent generated/dependency provenance artifact", () => {
		const f = buildFixture();
		const phase = phaseOf(f, "SHARED_WITNESSES");
		phase.artifacts = (phase.artifacts as any[]).filter(
			(a) => !String(a.path).endsWith("/r23-generated-dependency-provenance.json"),
		);
		delete f.artifactMap[`${OUT_DIR}/phases/SHARED_WITNESSES/r23-generated-dependency-provenance.json`];
		expect(hasReason(parse(f), "ESPC_SHARED_GENERATED_DEPENDENCY_MISSING")).toBe(true);
	});

	it("refuses a substituted, missing, duplicated or digestless generated/dependency entry", () => {
		// A proto output replaced by a different path: that path is unexpected AND
		// the declared one is missing, so the population can never be silently
		// shrunk or swapped.
		const f1 = buildFixture();
		const doc1 = generatedDependency(f1);
		doc1.generated[0].path = "apps/vscode/src/shared/proto/not-a-declared-output.ts";
		setSharedArtifact(f1, "r23-generated-dependency-provenance.json", JSON.stringify(doc1));
		const p1 = parse(f1);
		expect(hasReason(p1, "ESPC_SHARED_GEN_PROTO_UNEXPECTED")).toBe(true);
		expect(hasReason(p1, "ESPC_SHARED_GEN_PROTO_MISSING", R23_GENERATED_PROTO_PATHS[0])).toBe(true);

		// A digestless proto entry is refused.
		const f2 = buildFixture();
		const doc2 = generatedDependency(f2);
		doc2.generated[0].sha256 = null;
		setSharedArtifact(f2, "r23-generated-dependency-provenance.json", JSON.stringify(doc2));
		expect(
			hasReason(parse(f2), "ESPC_SHARED_GEN_PROTO_DIGEST", R23_GENERATED_PROTO_PATHS[0]),
		).toBe(true);

		// A duplicated Zod entry is refused and the population count cannot hide it.
		const f3 = buildFixture();
		const doc3 = generatedDependency(f3);
		doc3.dependency.push({ ...doc3.dependency[0] });
		setSharedArtifact(f3, "r23-generated-dependency-provenance.json", JSON.stringify(doc3));
		expect(
			hasReason(parse(f3), "ESPC_SHARED_ZOD_DUPLICATE", R23_ZOD_DEPENDENCY_PATHS[0]),
		).toBe(true);

		// A versionless Zod entry is refused (version identity is part of the claim).
		const f4 = buildFixture();
		const doc4 = generatedDependency(f4);
		doc4.dependency[0].version = null;
		setSharedArtifact(f4, "r23-generated-dependency-provenance.json", JSON.stringify(doc4));
		expect(
			hasReason(parse(f4), "ESPC_SHARED_ZOD_VERSION", R23_ZOD_DEPENDENCY_PATHS[0]),
		).toBe(true);
	});
});


