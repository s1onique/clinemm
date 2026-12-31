/**
 * ACT-CLINEMM-TDI-01-C3 — bounded TDI composed-proof family roster.
 *
 * ONE subject, ONE frozen phase roster and ONE committed whole-file source-input
 * closure for the trusted-toolchain-dependency-injection composed qualification.
 * Nothing here asserts CURRENT: the status authority decides that from a
 * genuinely executed accepted receipt.
 */
export const TDI01_C3_COMPOSED_ACT_ID =
	"ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01";
export const TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID = TDI01_C3_COMPOSED_ACT_ID;
export const TDI01_C3_COMPOSED_SUBJECT_ID =
	"tdi01c3.trusted-toolchain-dependency-injection";
export const TDI01_C3_COMPOSED_SCOPE =
	"TDI01C3_TRUSTED_TOOLCHAIN_DEPENDENCY_INJECTION_COMPOSED_QUALIFICATION";
export const TDI01_C3_COMPOSED_RECEIPT_SCHEMA = "TDI01C3_COMPOSED_PROOF_RECEIPT";
export const TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0";
export const TDI01_C3_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY",
	"MODEL_AUDIT",
	"CORRESPONDENCE",
	"MUTANTS",
] as const;
export type Tdi01C3ComposedPhaseId = (typeof TDI01_C3_COMPOSED_PHASE_ROSTER)[number];
export const TDI01_C3_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION";
export const TDI01_C3_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01";
export const TDI01_C3_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json";
export const TDI01_C3_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/tdi01c3.composed.campaign.ts";

export interface Tdi01C3SourceInput {
	readonly path: string;
	readonly role: string;
}

export const TDI01_C3_COMPOSED_SOURCE_INPUTS: readonly Tdi01C3SourceInput[] = [
	{
		path: "tools/formal-verification/verification/tdi01.toolchain-dependency-injection.dfy",
		role: "proof-model",
	},
	{
		path: "tools/formal-verification/verification/tdi01.correspondence-harness.dfy",
		role: "correspondence-harness",
	},
	{
		path: "tools/formal-verification/verification/tdi01.observed-rows.produce.ts",
		role: "production-collector",
	},
	{
		path: "tools/formal-verification/verification/tdi01.correspondence-check.ts",
		role: "comparator",
	},
	{
		path: "tools/formal-verification/verification/tdi01c3.mutants.ts",
		role: "mutant-campaign",
	},
	{
		path: "tools/formal-verification/verification/tdi01c1.mutants.ts",
		role: "mutant-campaign-c1",
	},
	{
		path: "tools/formal-verification/verification/tdi01.c3-mutant-register.md",
		role: "mutant-register",
	},
	{
		path: "tools/formal-verification/verification/tdi01c3.composed.roster.ts",
		role: "family-roster",
	},
	{
		path: "tools/formal-verification/verification/tdi01c3.composed.campaign.ts",
		role: "family-campaign",
	},
	{
		path: "tools/formal-verification/status/tdi01c3.composed.receipt.ts",
		role: "receipt-parser",
	},
	{
		path: "tools/formal-verification/status/composed-proof-family.ts",
		role: "family-adapter-registry",
	},
	{
		path: "tools/formal-verification/status/registrations.ts",
		role: "status-registrations",
	},
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-lock" },
	{ path: "tools/formal-verification/flake.nix", role: "toolchain-flake" },
	{ path: "tools/formal-verification/package.json", role: "toolchain-package" },
	{
		path: "apps/vscode/src/sdk/toolchain-dependency-binding.ts",
		role: "production-source",
	},
	{
		path: "apps/vscode/src/sdk/trusted-toolchain-configuration.ts",
		role: "production-source",
	},
	{
		path: "apps/vscode/src/sdk/execution-context-binding.ts",
		role: "production-source",
	},
	{
		path: "apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts",
		role: "production-source",
	},
	{
		path: "apps/vscode/src/sdk/toolchain-readiness-observation-provider.ts",
		role: "production-source",
	},
	{
		path: "apps/vscode/src/sdk/toolchain-verification-producer.ts",
		role: "production-source",
	},
	{ path: "apps/vscode/src/sdk/vscode-session-host.ts", role: "production-source" },
	// --- C4 W6 input closure (Q1): the actual load-bearing composition chain ---
	// trusted-toolchain-configuration.ts is the configuration origin; the
	// controller -> session lifecycle -> session host chain is where the single
	// host toolchain resolver is built and wired to CommandJobManager AND the
	// configured verification environment. None of these were bound by C3.
	{
		path: "apps/vscode/src/sdk/SdkController.ts",
		role: "production-composition-origin",
	},
	{
		path: "apps/vscode/src/sdk/sdk-session-lifecycle.ts",
		role: "production-composition-origin",
	},
	{
		path: "apps/vscode/src/sdk/command-job-manager.ts",
		role: "production-composition-consumer",
	},
	{
		path: "apps/vscode/src/sdk/vscode-runtime-builder.ts",
		role: "production-composition-origin",
	},
	{
		path: "apps/vscode/src/sdk/vscode-run-commands-tool.ts",
		role: "production-composition-consumer",
	},
	// Receiving capability / sandbox / environment surfaces consumed by the
	// configured-verification contract.
	{
		path: "apps/vscode/src/sdk/sandbox-policy.ts",
		role: "receiving-sandbox-policy",
	},
	{
		path: "sdk/packages/core/src/runtime/sandbox/environment.ts",
		role: "receiving-sandbox-environment",
	},
	{
		path: "sdk/packages/core/src/runtime/sandbox/types.ts",
		role: "receiving-sandbox-types",
	},
	{
		path: "sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts",
		role: "receiving-sandbox-backend",
	},
	// Selected C1/C2/C3/C4 witness + C4 mutation/qualification inputs.
	{
		path: "apps/vscode/src/sdk/tdi01.deterministic-toolchain-injection.witness.test.ts",
		role: "witness-c1",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c1.production-composition-and-identity.witness.test.ts",
		role: "witness-c1",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c2.composition-shared-binding.witness.test.ts",
		role: "witness-c2",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c2.production-cutover-and-identity.witness.test.ts",
		role: "witness-c2",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c3.production-origin-and-shared-binding.witness.test.ts",
		role: "witness-c3",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c3.shared-binding-receipt.witness.test.ts",
		role: "witness-c3",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c4.receiving-binding-freshness.witness.test.ts",
		role: "witness-c4",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/tdi01c4.host-receiving-freshness.witness.test.ts",
		role: "witness-c4",
	},
	{
		path: "tools/formal-verification/verification/tdi01c4.mutants.ts",
		role: "mutant-campaign-c4",
	},
	{
		path: "tools/formal-verification/verification/tdi01.c4-mutant-register.md",
		role: "mutant-register-c4",
	},
	{
		path: "tools/formal-verification/status/selective-requalify.ts",
		role: "native-qualification-runner",
	},
	{
		path: "tools/formal-verification/status/freshness-status.ts",
		role: "native-status-authority",
	},
	{ path: "package.json", role: "repository-package" },
];
