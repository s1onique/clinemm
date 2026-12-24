/**
 * ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01 (W2)
 *
 * SDT-05 exact-content-search — composed formal-proof qualification family.
 *
 * DORMANT INCREMENT 1 (stable family descriptor surface ONLY):
 *   - family identity (subject id, declared scope distinct from the schema),
 *   - exact allowlisted runner schema/version,
 *   - the fixed family phase roster (verify/audit, oracle generation,
 *     correspondence/witness, adverse) with a DERIVED final phase id,
 *   - the canonical whole-file source-input roster (proof models + executable
 *     harnesses, named test/oracle/adverse sources, load-bearing production
 *     seams/config, and toolchain/lock files),
 *   - the explicit execution-owner act and the confined evidence root.
 *
 * This increment is deliberately DORMANT: it declares NO route, computes NO
 * CURRENT, executes NO proof and emits NO receipt. The family campaign runner
 * and the typed semantic receipt validator are the following increments, and a
 * route is advertised only once both genuinely function. Nothing here touches
 * the incumbent ESPC composed-proof path, and the identity/scope/schema are
 * distinct from ESPC so a differently named model can never masquerade as an
 * ESPC receipt.
 */
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

// ============================================================================
// STABLE FAMILY IDENTITY / SCHEMA (importable by the future CQ adapter)
// ============================================================================

/** Runner receipt schema — a SCHEMA name, never a declared qualification scope. */
export const SDT05_COMPOSED_RECEIPT_SCHEMA = "SDT05_COMPOSED_PROOF_RECEIPT" as const;
export const SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
/** Canonical subject id of the SDT-05 composed family (distinct from ESPC). */
export const SDT05_COMPOSED_SUBJECT_ID = "sdt05.exact-content-search" as const;
/** Declared family scope — distinct from the schema above. */
export const SDT05_COMPOSED_SCOPE =
	"SDT-05 exact content search — composed formal-proof qualification campaign" as const;
/** Definition act (historical receipt-authoring authority). */
export const SDT05_COMPOSED_ACT_ID =
	"ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01" as const;
/** Execution-owner act that executes a fresh invocation and owns the evidence. */
export const SDT05_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01" as const;
/** Confined evidence root for SDT-05 invocations (exact ACT-owned subdirs). */
export const SDT05_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01" as const;
export const SDT05_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;

/**
 * The FOUR required stages. Order is fixed and part of the contract; the final
 * composed verdict is DERIVED from these and is never supplied by a caller.
 */
export const SDT05_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
] as const;
export type Sdt05ComposedPhaseId = (typeof SDT05_COMPOSED_PHASE_ROSTER)[number];

export const SDT05_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

// ============================================================================
// CANONICAL WHOLE-FILE SOURCE-INPUT ROSTER
// ============================================================================

export interface Sdt05SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * Whole-file required source-input roster: every positive proof model and
 * executable correspondence harness, every named correspondence/witness test,
 * every isolated adverse (negative-control) runner, every oracle fixture, the
 * load-bearing production seams/config, and the pinned toolchain/lock files
 * this family executes. Digest drift on any of these refuses a stale receipt.
 *
 * This is the SDT-05 family closure — deliberately NOT ESPC's ~270-file roster.
 */
export const SDT05_COMPOSED_SOURCE_INPUTS: readonly Sdt05SourceInputSpec[] = [
	// Positive proof models + executable correspondence harnesses (Dafny).
	{ path: "tools/formal-verification/verification/sdt05.exact-content-search.dfy", role: "dafny-model:parent" },
	{
		path: "tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy",
		role: "dafny-model:c1",
	},
	{
		path: "tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy",
		role: "correspondence-harness:c1",
	},
	{
		path: "tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy",
		role: "dafny-model:c2",
	},
	{
		path: "tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy",
		role: "correspondence-harness:c2",
	},
	// Named correspondence + witness tests (production <-> model equality).
	{ path: "apps/vscode/src/sdk/sdt05.exact-content-search.correspondence.test.ts", role: "correspondence-test:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.exact-content-search.witness.test.ts", role: "witness-test:parent" },
	{
		path: "apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.correspondence.test.ts",
		role: "correspondence-test:c1",
	},
	{
		path: "apps/vscode/src/sdk/sdt05c1.authority-read-budget-exact-content.witness.test.ts",
		role: "witness-test:c1",
	},
	{
		path: "apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.correspondence.test.ts",
		role: "correspondence-test:c2",
	},
	{
		path: "apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.witness.test.ts",
		role: "witness-test:c2",
	},
	// Executable oracle-harness drivers (dafny run --target:py row emitters).
	{ path: "apps/vscode/src/sdk/sdt05c1.correspondence-harness.ts", role: "oracle-harness:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c2.correspondence-harness.ts", role: "oracle-harness:c2" },
	// Isolated adverse (negative-control) runners — nine semantic discriminators.
	{ path: "apps/vscode/src/sdk/sdt05.nc1.exhausted-fabrication.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.nc2.authority-loss.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.nc3.utf8-bytes-finalizer.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05.nc4.literal-vs-regex.mutation.ts", role: "adverse-runner:parent" },
	{ path: "apps/vscode/src/sdk/sdt05c1.nc1.publication-authority.mutation.ts", role: "adverse-runner:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c1.nc2.read-budget-admission.mutation.ts", role: "adverse-runner:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c1.nc3.single-bom.mutation.ts", role: "adverse-runner:c1" },
	{ path: "apps/vscode/src/sdk/sdt05c2.ncA.read-admission.mutation.ts", role: "adverse-runner:c2" },
	{ path: "apps/vscode/src/sdk/sdt05c2.ncB.publication-gate.mutation.ts", role: "adverse-runner:c2" },
	// Frozen oracle-row fixtures (row bytes bound to the correspondence tests).
	{ path: "apps/vscode/src/sdk/__tests__/fixtures/sdt05.oracle-rows.txt", role: "oracle-fixture:parent" },
	{ path: "apps/vscode/src/sdk/__tests__/fixtures/sdt05c1.oracle-rows.txt", role: "oracle-fixture:c1" },
	{ path: "apps/vscode/src/sdk/__tests__/fixtures/sdt05c2.oracle-rows.txt", role: "oracle-fixture:c2" },
	// Load-bearing production seams executed by the tests.
	{ path: "apps/vscode/src/sdk/exact-content-search.ts", role: "production-seam:exact-content-search" },
	{
		path: "apps/vscode/src/sdk/exact-content-search-decision.ts",
		role: "production-seam:exact-content-search-decision",
	},
	{ path: "apps/vscode/src/sdk/repository-inspection.ts", role: "production-seam:repository-inspection" },
	{
		path: "apps/vscode/src/sdk/repository-inspection-tool.ts",
		role: "production-seam:repository-inspection-tool",
	},
	// Production registration/policy config under incumbent aliases.
	{ path: "apps/vscode/src/sdk/vscode-runtime-builder.ts", role: "production-config:runtime-builder" },
	{ path: "apps/vscode/src/sdk/sdk-tool-policies.ts", role: "production-config:tool-policies" },
	// Pinned toolchain + locks (the admitted formal-verification environment).
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-lock" },
	{ path: "tools/formal-verification/flake.nix", role: "toolchain-pin" },
	{ path: "tools/formal-verification/package.json", role: "toolchain-manifest" },
	{ path: "tools/formal-verification/package-lock.json", role: "toolchain-dependency-lock" },
	{ path: "bun.lock", role: "workspace-dependency-lock" },
	{ path: "package.json", role: "workspace-manifest" },
];

/**
 * Completeness discriminator: every roster path must resolve to an existing
 * regular file and be unique. Used by tests and (later) by the campaign and
 * the typed semantic validator before a receipt may be trusted. Returns
 * human-readable failure codes; empty = complete.
 */
export function sdt05DescriptorSourceFailures(repoRoot: string): string[] {
	const failures: string[] = [];
	const seen = new Set<string>();
	for (const input of SDT05_COMPOSED_SOURCE_INPUTS) {
		if (seen.has(input.path)) failures.push(`SDT05_SOURCE_INPUT_DUPLICATE:${input.path}`);
		seen.add(input.path);
		const abs = join(repoRoot, input.path);
		if (!existsSync(abs)) {
			failures.push(`SDT05_SOURCE_INPUT_MISSING:${input.path}`);
			continue;
		}
		if (!statSync(abs).isFile()) failures.push(`SDT05_SOURCE_INPUT_NOT_FILE:${input.path}`);
	}
	return failures;
}
