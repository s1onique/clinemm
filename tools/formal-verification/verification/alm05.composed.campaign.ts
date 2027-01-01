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

import { createHash } from "node:crypto";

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

// ============================================================================
// ACT-CLINEMM-ALM-05-C8 — executable campaign/phase COLLECTOR
// ============================================================================
//
// Lawfully CONSUMES exactly-bound executable phase outputs (verify, audit,
// oracle, mutation, correspondence and adverse) through the existing CQ
// architecture and assembles the composed receipt the strict parser validates.
// It NEVER trusts a claimed verdict: phase PASS, exit, execution count and the
// declared artifact population are all re-derived from the collected facts, and
// ANY shortfall is a FAILURE (fail-closed) — never a diagnostic followed by a
// passing echo.
//
// The phase runner that produces the outputs (and the pinned toolchain it
// needs) is an independent prerequisite; this collector is what binds and
// re-checks what actually ran.

function alm05Sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

/** The exact closure fingerprint the parser recomputes (sorted "sha  path"). */
export function alm05ClosureFingerprint(
	entries: readonly { readonly path: string; readonly sha256: string }[],
): string {
	const lines = entries.map((e) => `${e.sha256}  ${e.path}`);
	lines.sort();
	return alm05Sha256(lines.join("\n"));
}

export interface Alm05CollectedArtifact {
	readonly path: string;
	readonly sha256: string;
}

/** One completed phase, as actually observed. */
export interface Alm05CollectedPhase {
	readonly phaseId: Alm05ComposedPhaseId;
	readonly status: Alm05PhaseRunStatus;
	readonly exit: number;
	/** How many required child commands actually executed. */
	readonly executions: number;
	readonly artifacts: readonly Alm05CollectedArtifact[];
}

export interface Alm05CollectedOracleSubkey {
	readonly key: string;
	readonly emitted: boolean;
}

export interface Alm05CollectedMutation {
	readonly id: string;
	readonly intendedObligation: string;
	readonly killed: boolean;
	readonly cause: string;
	readonly restored: boolean;
}

export interface Alm05CollectedAdverseControl {
	readonly id: string;
	readonly refused: boolean;
	readonly cause: string;
}

export interface Alm05CollectionInput {
	readonly executionOwnerAct: string;
	readonly executionCommit: string;
	readonly executionTree: string;
	readonly startedAt: string;
	/** Repo-relative confined invocation root (the `--out-dir`). */
	readonly outDirRelative: string;
	readonly worktreeCleanBefore: boolean;
	readonly worktreeCleanAfter: boolean;
	readonly sourceClosure: readonly { readonly path: string; readonly sha256: string }[];
	readonly phases: readonly Alm05CollectedPhase[];
	readonly oracleSubkeys: readonly Alm05CollectedOracleSubkey[];
	readonly mutations: readonly Alm05CollectedMutation[];
	readonly adverseControls: readonly Alm05CollectedAdverseControl[];
}

export interface Alm05CollectionResult {
	readonly receipt: Record<string, unknown>;
	readonly failures: readonly string[];
	/** True only when the collected facts are complete and consistent. */
	readonly accepted: boolean;
}

const ALM05_SHA256_RE = /^[0-9a-f]{64}$/;
const ALM05_COMMIT_RE = /^[0-9a-f]{40}$/;

/**
 * Collect the ACTUAL phase outcomes into the composed receipt, FAILING CLOSED
 * on any incomplete/inconsistent fact. The returned receipt is then re-validated
 * independently by the strict parser; nothing here is a verdict.
 */
export function collectAlm05ComposedReceipt(
	input: Alm05CollectionInput,
): Alm05CollectionResult {
	const failures: string[] = [];
	const fail = (code: string) => failures.push(code);

	if (!ALM05_COMMIT_RE.test(input.executionCommit)) fail("ALM05_COLLECT_COMMIT_INVALID");
	if (!ALM05_COMMIT_RE.test(input.executionTree)) fail("ALM05_COLLECT_TREE_INVALID");
	if (input.executionOwnerAct !== ALM05_EXECUTION_OWNER_ACT_ID) {
		fail("ALM05_COLLECT_OWNER_ACT_MISMATCH");
	}
	if (Number.isNaN(Date.parse(input.startedAt))) fail("ALM05_COLLECT_STARTED_AT_INVALID");
	if (
		!input.outDirRelative.startsWith(`${ALM05_COMPOSED_EVIDENCE_ROOT}/`) ||
		input.outDirRelative.split("/").includes("..")
	) {
		fail("ALM05_COLLECT_OUT_DIR_UNCONFINED");
	}
	if (!input.worktreeCleanBefore || !input.worktreeCleanAfter) {
		fail("ALM05_COLLECT_WORKTREE_DIRTY");
	}

	// ---- phases: exact roster, exact executions, exact artifact population ---
	const phaseById = new Map<string, Alm05CollectedPhase>();
	for (const phase of input.phases) {
		if (phaseById.has(phase.phaseId)) fail(`ALM05_COLLECT_PHASE_DUPLICATE:${phase.phaseId}`);
		else phaseById.set(phase.phaseId, phase);
	}
	const collectedPhases: {
		phaseId: Alm05ComposedPhaseId;
		status: Alm05PhaseRunStatus;
		exit: number;
		artifacts: { path: string; sha256: string }[];
	}[] = [];

	for (const phaseId of ALM05_COMPOSED_PHASE_ROSTER) {
		const phase = phaseById.get(phaseId);
		if (phase === undefined) {
			fail(`ALM05_COLLECT_PHASE_MISSING:${phaseId}`);
			continue;
		}
		if (phase.status !== "PASS") fail(`ALM05_COLLECT_PHASE_NOT_PASS:${phaseId}`);
		if (phase.exit !== ALM05_PHASE_EXPECTED_EXIT[phaseId]) {
			fail(`ALM05_COLLECT_PHASE_EXIT:${phaseId}`);
		}
		if (phase.executions !== ALM05_EXPECTED_EXECUTION_COUNTS[phaseId]) {
			fail(`ALM05_COLLECT_PHASE_EXECUTIONS:${phaseId}`);
		}
		const declared = ALM05_PHASE_ARTIFACT_FILES[phaseId];
		const byPath = new Map<string, string>();
		for (const artifact of phase.artifacts) {
			if (!ALM05_SHA256_RE.test(artifact.sha256)) {
				fail(`ALM05_COLLECT_ARTIFACT_SHA_MALFORMED:${phaseId}:${artifact.path}`);
				continue;
			}
			if (byPath.has(artifact.path)) {
				fail(`ALM05_COLLECT_ARTIFACT_DUPLICATE:${phaseId}:${artifact.path}`);
				continue;
			}
			byPath.set(artifact.path, artifact.sha256);
		}
		for (const required of declared) {
			if (!byPath.has(required)) {
				fail(`ALM05_COLLECT_ARTIFACT_MISSING:${phaseId}:${required}`);
			}
		}
		for (const path of byPath.keys()) {
			if (!declared.includes(path)) {
				fail(`ALM05_COLLECT_ARTIFACT_FOREIGN:${phaseId}:${path}`);
			}
		}
		collectedPhases.push({
			phaseId,
			status: phase.status,
			exit: phase.exit,
			artifacts: [...byPath.entries()].map(([path, sha256]) => ({ path, sha256 })),
		});
	}

	// ---- oracle subkeys: 13 exact, each once, emitted -----------------------
	const subkeyKeys = new Set<string>();
	for (const subkey of input.oracleSubkeys) {
		if (subkeyKeys.has(subkey.key)) fail(`ALM05_COLLECT_ORACLE_DUPLICATE:${subkey.key}`);
		subkeyKeys.add(subkey.key);
	}
	for (const required of ALM05_ORACLE_SUBKEYS) {
		if (!subkeyKeys.has(required)) fail(`ALM05_COLLECT_ORACLE_MISSING:${required}`);
	}
	for (const subkey of input.oracleSubkeys) {
		if (!(ALM05_ORACLE_SUBKEYS as readonly string[]).includes(subkey.key)) {
			fail(`ALM05_COLLECT_ORACLE_FOREIGN:${subkey.key}`);
		}
		if (!subkey.emitted) fail(`ALM05_COLLECT_ORACLE_NOT_EMITTED:${subkey.key}`);
	}

	// ---- mutations: 14 exact intended kills --------------------------------
	const mutationIds = new Set<string>();
	for (const mutation of input.mutations) {
		if (mutationIds.has(mutation.id)) fail(`ALM05_COLLECT_MUTATION_DUPLICATE:${mutation.id}`);
		mutationIds.add(mutation.id);
	}
	for (const required of ALM05_MUTATION_IDS) {
		if (!mutationIds.has(required)) fail(`ALM05_COLLECT_MUTATION_MISSING:${required}`);
	}
	for (const mutation of input.mutations) {
		const intended = ALM05_MUTATION_OBLIGATIONS[mutation.id];
		if (intended === undefined) fail(`ALM05_COLLECT_MUTATION_FOREIGN:${mutation.id}`);
		else if (mutation.intendedObligation !== intended) {
			fail(`ALM05_COLLECT_MUTATION_WRONG_CAUSE:${mutation.id}`);
		}
		if (!mutation.killed) fail(`ALM05_COLLECT_MUTATION_NOT_KILLED:${mutation.id}`);
		if (mutation.cause !== "postcondition") {
			fail(`ALM05_COLLECT_MUTATION_CAUSE:${mutation.id}`);
		}
		if (!mutation.restored) fail(`ALM05_COLLECT_MUTATION_NOT_RESTORED:${mutation.id}`);
	}

	// ---- adverse controls: 16 exact, refusing for intended cause -----------
	const adverseIds = new Set<string>();
	for (const control of input.adverseControls) {
		if (adverseIds.has(control.id)) fail(`ALM05_COLLECT_ADVERSE_DUPLICATE:${control.id}`);
		adverseIds.add(control.id);
	}
	for (const required of ALM05_ADVERSE_CONTROL_IDS) {
		if (!adverseIds.has(required)) fail(`ALM05_COLLECT_ADVERSE_MISSING:${required}`);
	}
	for (const control of input.adverseControls) {
		if (!(ALM05_ADVERSE_CONTROL_IDS as readonly string[]).includes(control.id)) {
			fail(`ALM05_COLLECT_ADVERSE_FOREIGN:${control.id}`);
		}
		if (!control.refused) fail(`ALM05_COLLECT_ADVERSE_NOT_REFUSED:${control.id}`);
		if (control.cause !== "intended") fail(`ALM05_COLLECT_ADVERSE_CAUSE:${control.id}`);
	}

	// ---- source closure ----------------------------------------------------
	const closureByPath = new Map<string, string>();
	for (const entry of input.sourceClosure) {
		if (!ALM05_SHA256_RE.test(entry.sha256)) {
			fail(`ALM05_COLLECT_CLOSURE_SHA_MALFORMED:${entry.path}`);
			continue;
		}
		closureByPath.set(entry.path, entry.sha256);
	}
	for (const required of ALM05_ROSTER_PATHS) {
		if (!closureByPath.has(required)) fail(`ALM05_COLLECT_CLOSURE_MISSING:${required}`);
	}
	const closure = [...closureByPath.entries()].map(([path, sha256]) => ({ path, sha256 }));
	const closureFingerprint = alm05ClosureFingerprint(closure);

	const receipt: Record<string, unknown> = {
		schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: ALM05_COMPOSED_ACT_ID,
		executionOwnerAct: input.executionOwnerAct,
		subject: { id: ALM05_COMPOSED_SUBJECT_ID, scope: ALM05_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: ALM05_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/alm05.composed.campaign.ts",
			startedAt: input.startedAt,
			argv: ["--ref", input.executionCommit, "--out-dir", input.outDirRelative],
		},
		qualifyingSubject: {
			requestedRef: input.executionCommit,
			head: input.executionCommit,
			tree: input.executionTree,
			headAfter: input.executionCommit,
			treeAfter: input.executionTree,
			worktreeCleanBefore: input.worktreeCleanBefore,
			worktreeCleanAfter: input.worktreeCleanAfter,
		},
		sourceInputs: {
			closure,
			closureFingerprint,
			closureFingerprintAfter: closureFingerprint,
		},
		phases: collectedPhases,
		oracle: { subkeys: input.oracleSubkeys.map((s) => ({ key: s.key, emitted: s.emitted })) },
		mutations: input.mutations.map((m) => ({
			id: m.id,
			intendedObligation: m.intendedObligation,
			killed: m.killed,
			cause: m.cause,
			restored: m.restored,
		})),
		adverseControls: input.adverseControls.map((c) => ({
			id: c.id,
			refused: c.refused,
			cause: c.cause,
		})),
	};

	return { receipt, failures, accepted: failures.length === 0 };
}



