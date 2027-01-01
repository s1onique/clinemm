/**
 * ACT-CLINEMM-OPD-03-C8-W1-FIRST-NATIVE-QUALIFICATION-AND-EVIDENCE-RECONCILIATION-01
 * — typed OPD-03 FULL-NATIVE LIFECYCLE QUALIFICATION composed-family
 * DECLARATIONS.
 *
 * ONE subject, ONE frozen ordered phase roster, ONE independently enumerated
 * whole-file required source-input closure, ONE frozen E01-E26 roster (every
 * frozen semantic subkey), ONE frozen M01-M24 roster and the exact operator-
 * authorized root-lint conservation outcome class.
 *
 * This is the TRUSTED DENOMINATOR. It is deliberately declared here — NOT
 * derived from what a receipt happens to report — so a receipt that omits a
 * required file, invents a role, re-orders a phase or claims an unadmitted lint
 * disposition is refusable by an independent validator that only compares
 * against these frozen declarations.
 *
 * SOURCE QUALIFICATION DECLARATIONS ONLY: this module executes nothing, writes
 * nothing and asserts nothing. Acceptance is decided by the independent receipt
 * validator and, finally, by the status authority over a genuinely executed
 * accepted receipt. Nothing here asserts CURRENT.
 */

/** The act that DEFINED this family and is the fresh execution owner. */
export const OPD03_C8_COMPOSED_ACT_ID =
	"ACT-CLINEMM-OPD-03-C8-W1-FIRST-NATIVE-QUALIFICATION-AND-EVIDENCE-RECONCILIATION-01" as const;

export const OPD03_C8_EXECUTION_OWNER_ACT_ID = OPD03_C8_COMPOSED_ACT_ID;

/** Exact receipt subject identity (the registered C8 subject). */
export const OPD03_C8_COMPOSED_SUBJECT_ID =
	"opd03c8.full-native-lifecycle-qualification" as const;

/** Exact declared qualification scope. */
export const OPD03_C8_COMPOSED_SCOPE =
	"OPD03_C8_FULL_NATIVE_LIFECYCLE_QUALIFICATION" as const;

/** Receipt schema identity (a schema, never a scope). */
export const OPD03_C8_COMPOSED_RECEIPT_SCHEMA =
	"OPD03C8_COMPOSED_PROOF_RECEIPT" as const;
export const OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;

/** Discriminator for the composed binding kind. */
export const OPD03_C8_COMPOSED_BINDING_KIND =
	"opd03c8-composed-proof-receipt" as const;

/** ACT-owned evidence root the recorded invocation root is confined to. */
export const OPD03_C8_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${OPD03_C8_EXECUTION_OWNER_ACT_ID}` as const;

/** Receipt filename inside the invocation root. */
export const OPD03_C8_COMPOSED_RECEIPT_FILENAME =
	"campaign-receipt.json" as const;

/** The fixed repository-owned entrypoint the selector may admit. */
export const OPD03_C8_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/opd03c8.composed.campaign.ts" as const;

/**
 * The SEVEN required stages. Order is part of the contract; the final verdict
 * is DERIVED from the recorded phases and is never receipt-supplied.
 */
export const OPD03_C8_COMPOSED_PHASE_ROSTER = [
	"CUSTODY_INPUT_ARTIFACT",
	"E01_E26",
	"DAFNY_VERIFY_AUDIT",
	"MUTANT_ROSTER",
	"COMPILED_ORACLE_CORRESPONDENCE",
	"GATES_BASELINE_LINT",
	"ADVERSE_CONTROLS",
] as const;

export type Opd03C8ComposedPhaseId =
	(typeof OPD03_C8_COMPOSED_PHASE_ROSTER)[number];

/** Derived final phase id (never supplied by a receipt). */
export const OPD03_C8_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

export type Opd03C8PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/**
 * Fixed per-phase expected exit of the phase's child processes. Every phase
 * must exit 0 on a fresh native campaign; the operator-authorized root-lint
 * conservation outcome (exit 1 with the exact frozen pre-existing error set) is
 * a typed phase RESULT inside GATES_BASELINE_LINT, never a nonzero exit
 * smuggled through the generic success of any other phase.
 */
export const OPD03_C8_PHASE_EXPECTED_EXIT: Readonly<
	Record<Opd03C8ComposedPhaseId, number>
> = {
	CUSTODY_INPUT_ARTIFACT: 0,
	E01_E26: 0,
	DAFNY_VERIFY_AUDIT: 0,
	MUTANT_ROSTER: 0,
	COMPILED_ORACLE_CORRESPONDENCE: 0,
	GATES_BASELINE_LINT: 0,
	ADVERSE_CONTROLS: 0,
};

/** Exact required child-command population per phase (a phase cannot report
 *  PASS while any required child did not actually execute). */
export const OPD03_C8_EXPECTED_EXECUTION_COUNTS: Readonly<
	Record<Opd03C8ComposedPhaseId, number>
> = {
	CUSTODY_INPUT_ARTIFACT: 2,
	E01_E26: 26,
	DAFNY_VERIFY_AUDIT: 4,
	MUTANT_ROSTER: 1 + 24,
	COMPILED_ORACLE_CORRESPONDENCE: 3,
	GATES_BASELINE_LINT: 6,
	ADVERSE_CONTROLS: 1,
};

/** Exact pinned toolchain identity (the effective pins the closure was over). */
export const OPD03_C8_PINNED_DAFNY_VERSION = "4.11.0" as const;
export const OPD03_C8_PINNED_Z3_VERSION = "4.16.0" as const;
export const OPD03_C8_PINNED_Z3_KIND = "z3" as const;
export const OPD03_C8_PINNED_ELM_VERSION = "0.19.2" as const;
export const OPD03_C8_PINNED_BUN_VERSION = "1.4.4" as const;
export const OPD03_C8_PINNED_NODE_MAJOR = 22 as const;

/** The committed/known pause-authority compiled asset identity (lineage, not a
 *  substitute for the independently regenerated and actually loaded bytes). */
export const OPD03_C8_PAUSE_AUTHORITY_LOADED_DIGEST =
	"ee174424871667b31d777bb4a49182353945ead5156c176a0e69a91a1d045921" as const;

export interface Opd03C8SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * FROZEN WHOLE-FILE REQUIRED SOURCE-INPUT CLOSURE.
 *
 * Independently enumerated from the real reachable producers, receivers,
 * authority sources, witnesses, fixtures, proof inputs and toolchain config.
 * This is the DENOMINATOR: every entry is REQUIRED, the exact role is part of
 * the contract, and digest drift on ANY entry refuses a stale receipt. A
 * narrower legacy subject (e.g. the 15-input C6 ACT_LOCAL manifest that omitted
 * `apps/vscode/src/sdk/message-translator.ts`) is NOT this closure and cannot
 * satisfy it.
 */
export const OPD03_C8_COMPOSED_SOURCE_INPUTS: readonly Opd03C8SourceInputSpec[] =
	[
		// ---- load-bearing production authorities -------------------------
		{
			path: "apps/vscode/src/sdk/message-translator.ts",
			role: "production:receiving-settlement-owner",
		},
		{
			path: "apps/vscode/src/sdk/SdkController.ts",
			role: "production:controller-composition",
		},
		{
			path: "apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
			role: "production:event-coordinator",
		},
		{
			path: "apps/vscode/src/sdk/sdk-session-lifecycle.ts",
			role: "production:session-lifecycle",
		},
		{
			path: "apps/vscode/src/sdk/pause-authority-elm.ts",
			role: "production:elm-authority-bridge",
		},
		{
			path: "apps/vscode/src/sdk/turn-phase-contract.ts",
			role: "production:turn-phase-contract",
		},
		{
			path: "sdk/packages/agents/src/agent-runtime.ts",
			role: "production:agent-runtime",
		},
		{
			path: "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts",
			role: "production:runtime-event-adapter",
		},

		// ---- compiled Elm authority: sources, sidecars, build, artifact ---
		{
			path: "apps/vscode/elm/pause-authority/elm.json",
			role: "elm:project-manifest",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Domain.elm",
			role: "elm-source:domain",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Domain.elm.sha256",
			role: "elm-sidecar:domain",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Policy.elm",
			role: "elm-source:policy",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Policy.elm.sha256",
			role: "elm-sidecar:policy",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Codec.elm",
			role: "elm-source:codec",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Codec.elm.sha256",
			role: "elm-sidecar:codec",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Main.elm",
			role: "elm-source:main",
		},
		{
			path: "apps/vscode/elm/pause-authority/src/Main.elm.sha256",
			role: "elm-sidecar:main",
		},
		{
			path: "apps/vscode/elm/pause-authority/vendor/pause-authority.js",
			role: "elm-compiled-artifact-tracked",
		},
		{
			path: "apps/vscode/elm/pause-authority/vendor/pause-authority.js.sha256",
			role: "elm-compiled-artifact-checksum",
		},
		{
			path: "apps/vscode/elm/pause-authority/scripts/build-elm.sh",
			role: "elm-build-script",
		},

		// ---- formal model, oracle, mutants, correspondence ----------------
		{
			path: "tools/formal-verification/verification/opd03c6.lifecycle-authority.dfy",
			role: "dafny-model:lifecycle-authority",
		},
		{
			path: "tools/formal-verification/verification/opd03c6.compiled-oracle.harness.dfy",
			role: "dafny-harness:compiled-oracle",
		},
		{
			path: "tools/formal-verification/verification/opd03c6.oracle-rows.txt",
			role: "frozen-oracle-rows",
		},
		{
			path: "tools/formal-verification/verification/opd03c6.mutants.ts",
			role: "proof-mutant-campaign",
		},
		{
			path: "tools/formal-verification/verification/opd03c6.executable-mutants.ts",
			role: "executable-mutant-campaign",
		},
		{
			path: "tools/formal-verification/verification/opd03c6.mutant-impact.ts",
			role: "mutant-impact-map",
		},

		// ---- toolchain pins and repository manifests ----------------------
		{
			path: "tools/formal-verification/flake.lock",
			role: "toolchain-pin:flake-lock",
		},
		{
			path: "tools/formal-verification/flake.nix",
			role: "toolchain-pin:flake",
		},
		{
			path: "tools/formal-verification/package.json",
			role: "toolchain-pin:formal-package",
		},
		{ path: "bun.lock", role: "repository-lock" },
		{ path: "package.json", role: "repository-package" },
	] as const;

/**
 * The E01-E26 witness / harness / family-self / gate input tail of the frozen
 * closure. Kept as a second declared population so the whole-file closure stays
 * one required denominator while remaining readable and reviewable.
 */
export const OPD03_C8_COMPOSED_E_AND_GATE_INPUTS: readonly Opd03C8SourceInputSpec[] =
	[
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e04e05e17.occurrence-and-failclosed.test.ts",
			role: "witness:e04-e05-e17",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e06e16.conservation-of-other-authorities.test.ts",
			role: "witness:e06-e16",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e09.not-applicable-completion.test.ts",
			role: "witness:e09",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e10.operator-cancel-actionability.test.ts",
			role: "witness:e10",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e13e14.terminal-disposition-restore.test.ts",
			role: "witness:e13-e14",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e20.integrity-fault-admission.test.ts",
			role: "witness:e20",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-e26.pause-admission-census.test.ts",
			role: "witness:e26",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c3-w2c.host-resume-guard.test.ts",
			role: "witness:e12",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-correspondence.strict.test.ts",
			role: "correspondence:strict",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e01.trace-off-on-terminal.test.ts",
			role: "witness:e01",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e02.no-report-terminal-envelope.test.ts",
			role: "witness:e02",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e03-e15.fail-closed-and-races.test.ts",
			role: "witness:e03-e15",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e07.pending-drain-then-release.test.ts",
			role: "witness:e07",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e08.ordinary-success.test.ts",
			role: "witness:e08",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e18-e22.effects-and-fencing.test.ts",
			role: "witness:e18-e22",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e19.retained-receipt-path-c.test.ts",
			role: "witness:e19",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e21.transient-availability.test.ts",
			role: "witness:e21-transient",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e23.retained-vs-unavailable.test.ts",
			role: "witness:e23",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-e24.duplicate-recovery-event.test.ts",
			role: "witness:e24",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-r2-lifecycle-authority.test.ts",
			role: "witness:lifecycle-authority",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c4-r3-durable-monotone-budget.test.ts",
			role: "witness:durable-monotone-budget",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c5-e21-atomicity-discriminator.test.ts",
			role: "witness:e21-atomicity",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-correspondence.common-roster.strict.test.ts",
			role: "correspondence:common-roster",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e-roster.strict.test.ts",
			role: "e-roster:strict",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e-roster.ts",
			role: "historical-e-roster-source",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e-row-acceptance.strict.test.ts",
			role: "e-row-acceptance:strict",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e-row-acceptance.ts",
			role: "historical-e-row-acceptance-source",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e21-deferred-marker-conservation.test.ts",
			role: "witness:e21-deferred-marker",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e21-producer-adapter-translator.test.ts",
			role: "witness:e21-producer-adapter-translator",
		},
		{
			path: "apps/vscode/src/sdk/__tests__/opd03-c6-e21-real-producer-applied-stop.test.ts",
			role: "witness:e21-real-producer",
		},
		{
			path: "apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd03-c3-e11.terminal-surface.test.tsx",
			role: "witness:e11-rendered-surface",
		},
		{
			path: "apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd03-c3-e25.activity-status.test.tsx",
			role: "witness:e25-rendered-activity",
		},
		{
			path: "apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd03-c6-e11.rendered-report.test.tsx",
			role: "witness:e11-rendered-report",
		},
		{
			path: "tools/formal-verification/verification/opd03c8.composed.roster.ts",
			role: "family-declaration",
		},
		{
			path: "tools/formal-verification/status/opd03c8.composed.receipt.ts",
			role: "receipt-parser",
		},
		{
			path: "tools/formal-verification/status/composed-proof-family.ts",
			role: "composed-family-dispatch",
		},
		{
			path: "tools/formal-verification/status/registrations.ts",
			role: "canonical-registration",
		},
		{
			path: "tools/formal-verification/status/selective-requalify.ts",
			role: "native-selector",
		},
		{
			path: "apps/vscode/scripts/check-dogfood-feature-conservation.ts",
			role: "gate:dogfood-feature-conservation",
		},
	] as const;

/** The COMPLETE required denominator: both declared populations, once each. */
export const OPD03_C8_REQUIRED_INPUTS: readonly Opd03C8SourceInputSpec[] = [
	...OPD03_C8_COMPOSED_SOURCE_INPUTS,
	...OPD03_C8_COMPOSED_E_AND_GATE_INPUTS,
] as const;

export const OPD03_C8_ROSTER_PATHS: readonly string[] =
	OPD03_C8_REQUIRED_INPUTS.map((s) => s.path);

/**
 * FROZEN E01-E26 DENOMINATOR: every frozen semantic ID and every frozen subkey.
 *
 * This is an INDEPENDENT expected denominator — it is NOT derived from any
 * receipt, any C6 roster file or any executed output. A receipt must record
 * each ID with each subkey exactly once, in a row that carries an actual
 * observed result; a missing, duplicate, extra or unexecuted subkey refuses.
 */
export const OPD03_C8_E_SUBKEYS: Readonly<Record<string, readonly string[]>> = {
	E01: ["off", "on", "report-retained", "no-resume", "root-not-attested"],
	E02: ["no-report-envelope-once", "no-model-reentry"],
	E03: ["requested-only-no-credit", "no-invented-resume"],
	E04: ["foreign-occurrence", "no-terminal-credit"],
	E05: ["prior-epoch", "superseded-run", "ambiguous"],
	E06: ["productive-hold-not-terminal"],
	E07: ["pending-drain-no-premature-terminal", "legitimate-release"],
	E08: ["ordinary-success-once"],
	E09: ["not-applicable-lawful-completion"],
	E10: ["operator-pause-cancel", "legitimate-resume-preserved"],
	E11: [
		"rendered-header",
		"rendered-report",
		"rendered-action-panel",
		"no-resume-cancel-your-turn",
	],
	E12: ["stale-direct-resume-rejected-before-launch"],
	E13: ["history-reopen-same-typed-outcome"],
	E14: ["legacy-sufficient", "legacy-insufficient", "legacy-actionable"],
	E15: ["duplicate-terminal", "late-stale-terminal", "new-occurrence-works"],
	E16: [
		"provider-error",
		"stagnation",
		"stale-qualification-veto",
		"bcb-hold",
	],
	E17: ["malformed-decode", "unavailable-kernel", "unknown-variant"],
	E18: [
		"no-success-notification",
		"no-auto-continuation",
		"residual-unchanged",
	],
	E19: [
		"retained-owner-receipt",
		"nonterminal-finalization",
		"path-c-consumption-order",
		"no-false-success",
	],
	E20: ["six-integrity-faults", "no-pause-from-fault", "technical-detail-only"],
	E21: [
		"s1-same-event-off",
		"s1a-real-producer-committed-fact",
		"s2-on-identical",
		"s3-deferred-marker-fact",
		"s4-superseded-foreign-owner",
		"s5-adverse-no-credit",
		"s6-zero-unsupported-retries",
	],
	E22: ["persistent-fault", "exhausted-budget", "unknown-job-liveness"],
	E23: [
		"retained-result",
		"unavailable-result",
		"foreign-job",
		"pending-independent-drain",
	],
	E24: [
		"duplicate-event",
		"restart-restore",
		"late-result",
		"cancel-between",
		"old-restorable-vs-fresh-owner",
		"storage-failure",
		"expiry-clock-rollback",
	],
	E25: ["host-resume-guard", "rendered-activity-status"],
	E26: [
		"pause-admission-census",
		"elm-admission-before-effect",
		"unsupported-recovery-eliminated",
	],
} as const;

/** The frozen E ID set, in contract order. */
export const OPD03_C8_E_IDS: readonly string[] = Object.keys(
	OPD03_C8_E_SUBKEYS,
);

/** Total frozen subkey count (the denominator a receipt must satisfy exactly). */
export const OPD03_C8_E_SUBKEY_TOTAL = OPD03_C8_E_IDS.reduce(
	(n, id) => n + (OPD03_C8_E_SUBKEYS[id] ?? []).length,
	0,
);

/**
 * FROZEN M01-M24 semantic mutant roster and the obligation each mutant targets.
 * 14 proof mutants, 10 executable mutants. A receipt must record the INTENDED
 * semantic rejection for every id; a parse/compiler/infrastructure-only failure
 * or a surviving mutant is never a kill.
 */
export const OPD03_C8_MUTATION_OBLIGATIONS: Readonly<Record<string, string>> = {
	M01: "proof:applied-dead-end-yields-terminal-not-pause",
	M02: "proof:terminal-non-success-never-authorizes-success",
	M03: "proof:requested-only-stop-not-applied-terminal",
	M04: "proof:foreign-run-occurrence-rejected",
	M05: "proof:stale-task-epoch-rejected",
	M06: "proof:hold-or-pending-drain-not-dead-end",
	M07: "proof:partial-delivery-requires-evidence",
	M08: "proof:same-occurrence-terminal-resume-rejected",
	M09: "proof:duplicate-or-straggler-cannot-overwrite-terminal",
	M10: "proof:operator-actionable-pause-preserved",
	M11: "executable:coordinator-no-legacy-resumable-writer",
	M12: "executable:restored-terminal-outcome-conserved",
	M13: "executable:no-resume-for-terminal-blocked",
	M14: "executable:host-rejects-direct-stale-resume",
	M15: "executable:terminal-non-success-no-success-effect",
	M16: "executable:no-second-report-no-resurrection",
	M17: "proof:diagnosis-fault-alone-never-admits-pause-or-resume",
	M18: "proof:missing-or-ambiguous-not-applied-no-foreign-failure",
	M19: "proof:budget-not-reset-on-duplicate-restore-eviction",
	M20: "proof:unknown-liveness-unread-receipt-not-consumed",
	M21: "executable:coordinator-honours-admitted-recovery-and-drain",
	M22: "executable:no-loop-no-resume-no-rerun-of-original-command",
	M23: "executable:no-recovery-on-stale-foreign-owner-duplicate-effect",
	M24: "executable:no-integrity-fault-leak-as-pause-reason",
} as const;

export const OPD03_C8_MUTATION_IDS: readonly string[] = Object.keys(
	OPD03_C8_MUTATION_OBLIGATIONS,
);

/** Frozen proof-mutant and executable-mutant populations (14 + 10 = 24). */
export const OPD03_C8_PROOF_MUTANT_IDS: readonly string[] =
	OPD03_C8_MUTATION_IDS.filter((id) => {
		const proof = ["M01", "M02", "M03", "M04", "M05", "M06", "M07", "M08", "M09", "M10", "M17", "M18", "M19", "M20"];
		return proof.includes(id);
	});
export const OPD03_C8_EXECUTABLE_MUTANT_IDS: readonly string[] =
	OPD03_C8_MUTATION_IDS.filter(
		(id) => !OPD03_C8_PROOF_MUTANT_IDS.includes(id),
	);



