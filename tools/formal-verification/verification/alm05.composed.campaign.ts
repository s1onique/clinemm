/**
 * ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
 * — typed ALM-05 typed-policy-refusal composed proof campaign DECLARATIONS.
 *
 * A narrow declaration module for the ALM-05 composed family: exact subject
 * identity, exact declared scope, the fixed ordered required phase roster
 * (+ the DERIVED final phase id), the whole-file required source-input closure,
 * the 13 D oracle subkeys and the 14 intended semantic mutation ids. It is the
 * single source of truth that the ALM-05 receipt validator
 * (`status/alm05.composed.receipt.ts`), the composed-family adapter and the
 * canonical registration import, so these identities are never copied.
 *
 * SOURCE QUALIFICATION DECLARATIONS ONLY: this module executes nothing, writes
 * nothing and asserts nothing. The canonical gate remains the sole acceptance
 * authority.
 */

/** Receipt schema identity (a schema, never a scope). */
export const ALM05_COMPOSED_RECEIPT_SCHEMA = "ALM05_COMPOSED_PROOF_RECEIPT" as const;
export const ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;

/** Exact receipt subject identity. */
export const ALM05_COMPOSED_SUBJECT_ID = "alm05.typed-policy-refusal" as const;

/** Exact declared qualification scope. */
export const ALM05_COMPOSED_SCOPE =
	"ALM-05 typed policy refusal — composed formal-proof qualification campaign" as const;

/** The act that DEFINED this family and is the fresh execution owner. */
export const ALM05_COMPOSED_ACT_ID =
	"ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01" as const;

/** The act that must record a FRESH invocation. */
export const ALM05_EXECUTION_OWNER_ACT_ID = ALM05_COMPOSED_ACT_ID;

/** ACT-owned evidence root the recorded invocation root is confined to. */
export const ALM05_COMPOSED_EVIDENCE_ROOT =
	`.factory/evidence/${ALM05_EXECUTION_OWNER_ACT_ID}` as const;

/** Receipt filename inside the invocation root. */
export const ALM05_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;

/** Discriminator for the composed binding kind. */
export const ALM05_COMPOSED_BINDING_KIND = "alm05-composed-proof-receipt" as const;

/**
 * The FIVE required stages. Order is part of the contract; the final verdict is
 * DERIVED from the recorded phases and is never receipt-supplied.
 */
export const ALM05_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"MUTANT_ROSTER",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE_CONTROLS",
] as const;

export type Alm05ComposedPhaseId = (typeof ALM05_COMPOSED_PHASE_ROSTER)[number];

/** Derived final phase id (never supplied by a receipt). */
export const ALM05_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;

export type Alm05PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/** Fixed per-phase expected exit of the phase's child processes. */
export const ALM05_PHASE_EXPECTED_EXIT: Readonly<Record<Alm05ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 0,
	ORACLE_GENERATION: 0,
	MUTANT_ROSTER: 0,
	CORRESPONDENCE_WITNESS: 0,
	ADVERSE_CONTROLS: 0,
};

export interface Alm05SourceInputSpec {
	readonly path: string;
	readonly role: string;
}

/**
 * Whole-file required source-input closure: the frozen semantic model + its
 * executable oracle, the family's campaign declaration, receipt parser,
 * composed-family dispatch, registration and selector; the receiving /
 * settlement / identity owner and its message coordinator and id minter; the
 * registered ALM-05 witnesses; the compiled Learn Elm asset + committed
 * checksum and the four Elm sources; the shared runtime event adapter; the
 * frozen corpus ledger; and the toolchain pin. Digest drift on ANY entry
 * refuses a stale receipt.
 */
export const ALM05_COMPOSED_SOURCE_INPUTS: readonly Alm05SourceInputSpec[] = [
	{ path: "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy", role: "dafny-model:typed-policy-refusal" },
	{ path: "tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy", role: "dafny-oracle:typed-policy-refusal" },
	{ path: "tools/formal-verification/verification/alm05.composed.campaign.ts", role: "campaign-declaration" },
	{ path: "tools/formal-verification/status/alm05.composed.receipt.ts", role: "receipt-parser" },
	{ path: "tools/formal-verification/status/composed-proof-family.ts", role: "composed-family-dispatch" },
	{ path: "tools/formal-verification/status/registrations.ts", role: "canonical-registration" },
	{ path: "tools/formal-verification/status/selective-requalify.ts", role: "native-selector" },
	{ path: "tools/formal-verification/flake.lock", role: "toolchain-pin" },
	{ path: "apps/vscode/src/sdk/message-translator.ts", role: "receiving-settlement-owner" },
	{ path: "apps/vscode/src/sdk/sdk-session-event-coordinator.ts", role: "receiving-coordinator" },
	{ path: "apps/vscode/src/sdk/sdk-message-coordinator.ts", role: "message-coordinator" },
	{ path: "apps/vscode/src/sdk/message-id-minter.ts", role: "identity-minter" },
	{ path: "apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js", role: "elm-compiled-asset" },
	{ path: "apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js.sha256", role: "elm-asset-checksum" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Domain.elm", role: "elm-source:domain" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Policy.elm", role: "elm-source:policy" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Codec.elm", role: "elm-source:codec" },
	{ path: "apps/vscode/elm/learn-decision-authority/src/Main.elm", role: "elm-source:main" },
	{ path: "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts", role: "shared-runtime-event-adapter" },
	{ path: ".factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json", role: "frozen-corpus" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c8.q08-replay-idempotence.test.ts", role: "receiving-witness:c8-q08" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts", role: "receiving-witness:c7-q08" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts", role: "receiving-witness:c7-q06" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c7.q07-q11-recovery-controlplane.test.ts", role: "receiving-witness:c7-q07-q11" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q01-real-host-decision.test.ts", role: "receiving-witness:c6-q01" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q02-q16-controls.test.ts", role: "receiving-witness:c6-q02-q16" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q04-executed-untrusted-envelope.test.ts", role: "receiving-witness:c6-q04" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q05-q13-authority-freshness.test.ts", role: "receiving-witness:c6-q05-q13" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q13-admission-guard-aba.test.ts", role: "receiving-witness:c6-q13-aba" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q13-held-learn-off.test.ts", role: "receiving-witness:c6-q13-held" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c6.q13-stale-receiving.test.ts", role: "receiving-witness:c6-q13-stale" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.authority-vocabulary.test.ts", role: "receiving-witness:c5-vocabulary" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.command-refusal-presentation.test.ts", role: "receiving-witness:c5-presentation" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.q15-full-composition.test.ts", role: "receiving-witness:c5-q15-full" },
	{ path: "apps/vscode/src/sdk/__tests__/alm05c5.q15-host-gate-composition.test.ts", role: "receiving-witness:c5-q15-host-gate" },
] as const;

export const ALM05_ROSTER_PATHS: readonly string[] = ALM05_COMPOSED_SOURCE_INPUTS.map(
	(s) => s.path,
);

/**
 * The 13 D oracle subkeys — the EXACT frozen D subkey denominator. A receipt
 * must record each exactly once; no relabelling, no drop.
 */
export const ALM05_ORACLE_SUBKEYS = [
	"Q01_host_pre_dispatch_refusal",
	"Q02_operator_decline",
	"Q03_tool_failure",
	"Q03b_canceled",
	"Q04_forged_untrusted_payload",
	"Q05_unknown_reason",
	"Q05b_stale_occurrence",
	"Q05c_stale_generation",
	"Q06_unknown_dispatch",
	"Q06b_partial_dispatch",
	"Q06c_started_dispatch",
	"Q14_admitted_unknown_exec",
	"Q16_not_host_deny_decision",
] as const;

export type Alm05OracleSubkey = (typeof ALM05_ORACLE_SUBKEYS)[number];

/**
 * The 14 intended semantic mutation ids and the obligation each targets. A
 * receipt must record a kill for every id with the intended postcondition cause;
 * a syntax/type/import error, unrelated lemma-only failure, timeout or missing
 * output is NOT a kill.
 */
export const ALM05_MUTATION_OBLIGATIONS: Readonly<Record<string, string>> = {
	M01: "TrustedRefusalProvenance",
	M02: "OccurrenceIsolation",
	M03: "ClosedRefusalDecode",
	M04: "ResultClassDistinct",
	M05: "NoStartClaimSound",
	M06: "OccurrenceExecutionConserved",
	M07: "RefusalNoAutomaticRetry",
	M08: "NoApprovalEscalation",
	M09: "RecoveryCannotAuthorize",
	M10: "FreshAuthorityConserved",
	M11: "EquivalenceRequiresWitness",
	M12: "ObjectiveDeliveryAndContinuation",
	M13: "RefusalProjectionConserved",
	M14: "PresentationClassConserved",
} as const;

export const ALM05_MUTATION_IDS: readonly string[] = Object.keys(ALM05_MUTATION_OBLIGATIONS);

/** Required independent adverse-control ids, each refusing for its intended cause. */
export const ALM05_ADVERSE_CONTROL_IDS = [
	"absent-phase",
	"duplicate-phase",
	"foreign-phase",
	"stale-phase",
	"swapped-phase",
	"malformed-phase",
	"wrong-target",
	"wrong-source-fingerprint",
	"changed-load-bearing-file",
	"invalid-receipt-digest",
	"invalid-output-digest",
	"wrong-intended-mutant-cause",
	"missing-required-positive-control",
	"missing-required-adverse-control",
	"false-verified-metadata",
	"false-accepted-metadata",
] as const;

export const ALM05_PINNED_DAFNY_VERSION = "4.11.0" as const;
export const ALM05_PINNED_NODE_MAJOR = 22 as const;
export const ALM05_PINNED_Z3_VERSION = "4.16.0" as const;

/**
 * SOURCE-OWNED declared evidence artifact population per phase. Declared BEFORE
 * execution by the phase contracts — never inferred from a receipt.
 */
export const ALM05_PHASE_ARTIFACT_FILES: Readonly<
	Record<Alm05ComposedPhaseId, readonly string[]>
> = {
	MODEL_VERIFY_AUDIT: [
		"summary-model-verify-audit.json",
		"model.verify.log",
		"model.audit.log",
		"oracle.verify.log",
		"oracle.audit.log",
		"restore.verify.log",
		"restore.audit.log",
	],
	ORACLE_GENERATION: ["summary-oracle-generation.json", "oracle.stdout.log", "oracle.stderr.log"],
	MUTANT_ROSTER: [
		"summary-mutant-roster.json",
		...ALM05_MUTATION_IDS.map((id) => `mutant.${id}.log`),
	],
	CORRESPONDENCE_WITNESS: ["summary-correspondence-witness.json", "correspondence-comparator.json"],
	ADVERSE_CONTROLS: [
		"summary-adverse-controls.json",
		...ALM05_ADVERSE_CONTROL_IDS.map((id) => `adverse.${id}.log`),
	],
};

/** Exact required child-command population per phase (a phase cannot report PASS
 *  while any required child did not actually execute). */
export const ALM05_EXPECTED_EXECUTION_COUNTS: Readonly<Record<Alm05ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 7,
	ORACLE_GENERATION: 3,
	MUTANT_ROSTER: 1 + ALM05_MUTATION_IDS.length,
	CORRESPONDENCE_WITNESS: 2,
	ADVERSE_CONTROLS: 1 + ALM05_ADVERSE_CONTROL_IDS.length,
};

