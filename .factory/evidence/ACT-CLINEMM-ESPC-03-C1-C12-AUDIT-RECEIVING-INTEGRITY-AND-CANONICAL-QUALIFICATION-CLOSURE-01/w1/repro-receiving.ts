/**
 * W1 RED reproduction for ACT-CLINEMM-ESPC-03-C1-C12.
 *
 * Exercises the ACTUAL incumbent parseEspcComposedReceipt against a temporary
 * copy of the incumbent synthetic positive fixture and applies the three
 * adverse mutations A1/A2/A3. SYNTHETIC_REAL (real receiving seam, constructed
 * data). No proof claim.
 */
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
	PARENT_MUTANT_IDS,
	PARENT_Q_ROWS,
} from "../../../../tools/formal-verification/verification/espc02.composed.campaign.ts";
import {
	ESPC02_PHASE_ARTIFACT_FILES,
	parseEspcComposedReceipt,
	type EspcComposedEvidenceView,
	type EspcComposedProvenance,
} from "../../../../tools/formal-verification/status/espc02.composed.receipt.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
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
			set("f02-correspondence.json", JSON.stringify({
				allMatch: true, evidenceLabel: "SYNTHETIC_REAL",
				rows: ["H1", "H2", "H3", "H4", "H5"].map((row) => ({ row, match: true, steps: [{ match: true, assertions: [{ pass: true }] }] })),
			}));
			break;
		case "PARENT_CORRESPONDENCE":
			set("parent-correspondence.json", JSON.stringify({ ok: true, rows: [...PARENT_Q_ROWS].map((row) => ({ row, result: "MATCH" })) }));
			break;
		case "F08_CORRESPONDENCE":
			set("t-correspondence.json", JSON.stringify({ allMatch: true, evidenceLabel: "SYNTHETIC_REAL", rows: ["T1", "T2", "T3", "T4"].map((row) => ({ row, status: "MATCH" })) }));
			set("esr01-report.json", JSON.stringify({ success: true, numPassedTests: 12, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0 }));
			set("host-report.json", JSON.stringify({ success: true, numPassedTests: 11, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0 }));
			break;
		case "SHARED_WITNESSES":
			set("shared-witnesses-report.json", JSON.stringify({ success: true, numPassedTests: 16, numFailedTests: 0, numPendingTests: 0 }));
			break;
		case "PARENT_ADVERSE":
			set("parent-mutants.json", JSON.stringify({ allFailedAsIntended: true, mutants: [...PARENT_MUTANT_IDS].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4, semanticFailures: ["synthetic"] })) }));
			break;
		case "CHILD_ADVERSE":
			set("child-mutants.json", JSON.stringify({ allFailedAsIntended: true, version: "4.11.0", mutants: [...ESPC02_CHILD_MUTANT_IDS].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4, outputTail: "Dafny program verifier finished with 40 verified, 1 error" })) }));
			break;
	}
	return paths;
}

function syntheticActual(phaseId: string): Record<string, unknown> {
	switch (phaseId) {
		case "PARENT_MODEL":
			return { verified: ESPC02_EXPECTED_MODEL_VERIFIED.PARENT_MODEL, errors: 0, timeouts: 0, auditFindings: 0, auditExit: 0 };
		case "F02_MODEL":
			return { verified: ESPC02_EXPECTED_MODEL_VERIFIED.F02_MODEL, errors: 0, timeouts: 0, auditFindings: 0, auditExit: 0 };
		case "F08_MODEL":
			return { verified: ESPC02_EXPECTED_MODEL_VERIFIED.F08_MODEL, errors: 0, timeouts: 0, auditFindings: 0, auditExit: 0 };
		case "F02_CORRESPONDENCE":
			return { allMatch: true, rows: { H1: "MATCH", H2: "MATCH", H3: "MATCH", H4: "MATCH", H5: "MATCH" } };
		case "PARENT_CORRESPONDENCE":
			return { ok: true, rows: Object.fromEntries([...PARENT_Q_ROWS].map((row) => [row, "MATCH"])) };
		case "SHARED_WITNESSES":
			return { passedTests: 16 };
		case "F08_CORRESPONDENCE":
			return { esr: { passedTests: 12 }, host: { passedTests: 11 }, correspondence: { allMatch: true, rows: { T1: "MATCH", T2: "MATCH", T3: "MATCH", T4: "MATCH" } } };
		case "PARENT_ADVERSE":
			return { allFailedAsIntended: true, mutants: [...PARENT_MUTANT_IDS].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4 })) };
		case "CHILD_ADVERSE":
			return { allFailedAsIntended: true, mutants: [...ESPC02_CHILD_MUTANT_IDS].map((id) => ({ id, failedAsIntended: true, dafnyExit: 4 })) };
		default:
			return {};
	}
}

const DEFINITION_ACT = "ACT-CLINEMM-CQ-06-C2-C2-C2-C1-ESPC-EXECUTABLE-COMPOSED-CAMPAIGN-01";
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
const CUSTODY_MANIFESTS = new Map<string, string>();
for (const rootPath of Object.keys(CUSTODY_MANIFEST_ROWS)) {
	CUSTODY_MANIFESTS.set(
		`${rootPath}/SHA256SUMS`,
		Array.from({ length: CUSTODY_MANIFEST_ROWS[rootPath]! }, (_, i) => `${"c".repeat(64)}  synthetic-row-${i}\n`).join(""),
	);
}

interface Fixture {
	receipt: Record<string, unknown>;
	evidence: EspcComposedEvidenceView;
	provenance: EspcComposedProvenance;
	artifactMap: Record<string, string>;
}


function buildFixture(): Fixture {
	const artifactMap: Record<string, string> = {};
	for (const phaseId of ESPC02_COMPOSED_PHASE_ROSTER) Object.assign(artifactMap, artifactTexts(phaseId));
	const evidence: EspcComposedEvidenceView = {
		readText: (p) => artifactMap[p] ?? null,
		sha256: (p) => (p in artifactMap ? sha256(artifactMap[p]!) : null),
	};
	const provenance: EspcComposedProvenance = {
		resolveTree: (c) => (c === COMMIT ? TREE : (ANCHOR_COMMITS as readonly string[]).includes(c) ? TREE : null),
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
	const sourceEntries = ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role, sha256: sha256(s.path) }));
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
					: 1;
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


function parse(f: Fixture) {
	return parseEspcComposedReceipt(JSON.stringify(f.receipt), { evidence: f.evidence, provenance: f.provenance });
}

function recomputeArtifactDigest(f: Fixture, phaseId: string, file: string) {
	const p = `${OUT_DIR}/phases/${phaseId}/${file}`;
	const phase = (f.receipt.phases as any[]).find((x) => x.phaseId === phaseId);
	const art = phase.artifacts.find((a: any) => a.path === p);
	art.sha256 = sha256(f.artifactMap[p]!);
}

const out: Record<string, unknown> = {};

{
	const f = buildFixture();
	const r = parse(f);
	out.positive = { accepted: r.acceptanceValid, reasons: r.acceptanceReasons.map((x) => x.code) };
}
{
	const f = buildFixture();
	const p = `${OUT_DIR}/phases/PARENT_MODEL/PARENT_MODEL.audit.log`;
	f.artifactMap[p] = "Dafny auditor completed with 3 findings\n";
	recomputeArtifactDigest(f, "PARENT_MODEL", "PARENT_MODEL.audit.log");
	const r = parse(f);
	out.A1 = { accepted: r.acceptanceValid, reasons: r.acceptanceReasons.map((x) => x.code) };
}
{
	const f = buildFixture();
	const phase = (f.receipt.phases as any[]).find((x) => x.phaseId === "PARENT_MODEL");
	delete phase.commands;
	const r = parse(f);
	out.A2 = { accepted: r.acceptanceValid, reasons: r.acceptanceReasons.map((x) => x.code) };
}
{
	const f = buildFixture();
	const phase = (f.receipt.phases as any[]).find((x) => x.phaseId === "PARENT_MODEL");
	phase.commands = [
		{ argv: ["echo", "one"], cwd: REPO_ROOT, exit: 0, signal: null },
		{ argv: ["echo", "two"], cwd: REPO_ROOT, exit: 0, signal: null },
	];
	const r = parse(f);
	out.A3 = { accepted: r.acceptanceValid, reasons: r.acceptanceReasons.map((x) => x.code) };
}

console.log(JSON.stringify(out, null, 2));

