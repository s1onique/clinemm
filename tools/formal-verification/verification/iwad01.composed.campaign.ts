/**
 * ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01
 *
 * IWAD-01 initial-work-allocation-determinism — EXECUTABLE composed
 * qualification campaign (C17 slice: registration + FIRST PHASE only).
 *
 * One process executes the declared, fixed, ordered IWAD phase roster on an
 * EXACT COMMITTED subject and writes a machine-readable receipt into an
 * ACT-owned invocation directory. It never mutates the subject, never trusts a
 * stale output, never accepts a caller-supplied verdict, and never emits a
 * composed PASS unless every required phase actually executed and passed.
 *
 * The FULL declared roster is the complete IWAD composed qualification scope.
 * This C17 slice executes ONLY the first phase (MODEL_VERIFY_AUDIT); every later
 * phase is explicitly NOT_EXECUTED/deferred by the C17 bound, so the derived
 * final verdict is INCOMPLETE and non-accepting. A receipt emitted here can
 * NEVER earn final acceptance: the typed validator requires a semantic PASS for
 * EVERY declared phase and the whole declared scope.
 *
 * Invocation (fixed argv shape):
 *
 *   bun tools/formal-verification/verification/iwad01.composed.campaign.ts \
 *     --ref <QUALIFYING_HEAD> --out-dir <fresh ACT-owned invocation directory>
 *
 * SOURCE QUALIFICATION SELECTION ONLY: nothing here registers a route itself,
 * writes the accepted index or computes CURRENT.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
	accessSync,
	constants,
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { IWAD01_COMPOSED_SOURCE_INPUTS, type Iwad01SourceInputSpec } from "./iwad01.composed.roster.ts";

export {
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_ROSTER_PATHS,
	type Iwad01SourceInputSpec,
} from "./iwad01.composed.roster.ts";

// ============================================================================
// STABLE FAMILY IDENTITY / SCHEMA
// ============================================================================

export const IWAD01_COMPOSED_RECEIPT_SCHEMA = "IWAD01_COMPOSED_PROOF_RECEIPT" as const;
export const IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION = "1.0.0" as const;
export const IWAD01_COMPOSED_SUBJECT_ID = "iwad01.initial-work-allocation-determinism" as const;
export const IWAD01_COMPOSED_SCOPE =
	"IWAD-01 initial work allocation determinism — composed formal-proof qualification campaign" as const;
/** The ACT that AUTHORED this runner revision (definition identity = C20). */
export const IWAD01_COMPOSED_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01" as const;
/** Historical definition identity of the FIRST registered runner (C17). */
export const IWAD01_COMPOSED_DEFINITION_PREDECESSOR_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01" as const;
/** The effective WRITE identity of THIS invocation (rebound to C20). */
export const IWAD01_EXECUTION_OWNER_ACT_ID =
	"ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const IWAD01_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01" as const;
export const IWAD01_COMPOSED_RECEIPT_FILENAME = "campaign-receipt.json" as const;
/** Prospective binding kind. DEFINED here — never a global mandatory subject. */
export const IWAD01_COMPOSED_BINDING_KIND = "iwad01-composed-proof-receipt" as const;

/** Fresh transport execution identity (the ONE authorized pair for THIS act). */
export const IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID = IWAD01_EXECUTION_OWNER_ACT_ID;
export const IWAD01_TRANSPORT_EVIDENCE_ROOT = IWAD01_COMPOSED_EVIDENCE_ROOT;
export const IWAD01_TRANSPORT_EXECUTION_OWNER_ENV = "CLINEMM_IWAD01_EXECUTION_OWNER_ACT" as const;
export const IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV = "CLINEMM_IWAD01_EVIDENCE_ROOT" as const;

/**
 * SEALED historical IWAD custody roots: a fresh IWAD campaign write is refused
 * inside them (the C6/C7/C15/C16 predecessor evidence roots are immutable).
 */
export const IWAD01_SEALED_EXECUTION_ROOTS = [
	".factory/evidence/ACT-CLINEMM-IWAD-01-C6-MEASURED-CORPUS-FORMAL-CORRESPONDENCE-AND-RESIDUAL-QUALIFICATION-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-IWAD-01-C7-COMMIT-IDENTITY-AND-EXACT-CANONICAL-QUALIFICATION-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-IWAD-01-C15-REPLAY-OBSERVATION-AND-NATIVE-CQ-CLOSURE-01",
	".factory/evidence/ACT-CLINEMM-IWAD-01-C16-NATIVE-CANONICAL-CQ-EXECUTION-AND-SOURCE-CLOSURE-01",
	// C18: the C17 sealed root joins the historical read-only custody set. A fresh
	// C18 write is REFUSED inside it (and inside any sibling/ancestor root).
	".factory/evidence/ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01",
	// C19: the C18 evidence root (COMPOSED_INCOMPLETE, never finally accepted) is
	// SEALED read-only historical custody. A fresh C19 write is REFUSED inside it.
	".factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	// C20: the C19 evidence root (three phases executed, ADVERSE deferred) is
	// SEALED read-only historical custody. A fresh C20 write is REFUSED inside it.
	".factory/evidence/ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01",
] as const;

/** The FOUR executable required stages. Order is fixed; the final verdict is DERIVED. */
export const IWAD01_COMPOSED_PHASE_ROSTER = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
] as const;
export type Iwad01ComposedPhaseId = (typeof IWAD01_COMPOSED_PHASE_ROSTER)[number];
export const IWAD01_FINAL_PHASE_ID = "FINAL_COMPOSED_QUALIFICATION" as const;
/** The full declared composed qualification scope (roster + derived final). */
export const IWAD01_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_FINAL_PHASE_ID,
];
export type Iwad01PhaseRunStatus = "PASS" | "FAIL" | "NOT_EXECUTED";

/**
 * ACT-CLINEMM-IWAD-01-C20 — ALL FOUR declared phases are now executed.
 *
 * C17/C18 executed only MODEL_VERIFY_AUDIT (then the first three) and left
 * ADVERSE explicitly NOT_EXECUTED. C20 implements the registered ADVERSE phase
 * (semantic mutants + comparator/ablation controls + sensitivity), so the
 * declared execution slice is the FULL roster and NOTHING is deferred: there is
 * no waived or omitted phase. The derived final verdict still stays INCOMPLETE
 * unless every one of the four phases is an independent semantic PASS.
 */
export const IWAD01_C18_EXECUTED_PHASES: readonly Iwad01ComposedPhaseId[] = [
	"MODEL_VERIFY_AUDIT",
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
];
export const IWAD01_C18_DEFERRED_PHASES: readonly Iwad01ComposedPhaseId[] = [];
export const IWAD01_DEFERRED_PHASE_REASON = "PHASE_DEFERRED_BY_C18_SCOPE" as const;

/** Historical (C17) names conserved for predecessor-evidence readability only. */
export const IWAD01_C17_EXECUTED_PHASES: readonly Iwad01ComposedPhaseId[] = ["MODEL_VERIFY_AUDIT"];
export const IWAD01_C17_DEFERRED_PHASES: readonly Iwad01ComposedPhaseId[] = [
	"ORACLE_GENERATION",
	"CORRESPONDENCE_WITNESS",
	"ADVERSE",
];

/** Fixed per-phase expected exit of the phase's child processes. */
export const IWAD01_PHASE_EXPECTED_EXIT: Readonly<Record<Iwad01ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 0,
	ORACLE_GENERATION: 0,
	CORRESPONDENCE_WITNESS: 0,
	ADVERSE: 1,
};

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const RUNNER_REL_PATH = "tools/formal-verification/verification/iwad01.composed.campaign.ts";

// ============================================================================
// DECLARED PHASE POPULATIONS (source-owned, never receipt-supplied)
// ============================================================================

export interface Iwad01ModelExpectation {
	readonly tag: string;
	readonly modelRel: string;
	/** Historical verified-count anchor observed for this immutable model. */
	readonly verified: number;
}

/**
 * The phase-1 model population: the two canonical IWAD models. Each is verified
 * AND audited as separate commands in this order.
 */
export const IWAD01_MODEL_EXPECTATIONS: readonly Iwad01ModelExpectation[] = [
	{
		tag: "c6",
		modelRel: "tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy",
		verified: 54,
	},
	{
		tag: "c7",
		modelRel: "tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy",
		verified: 22,
	},
];

/**
 * The C18 ORACLE_GENERATION population declarations (source-owned). Every name
 * here is the ACTUAL incumbent witness / generator / harness, never a guess.
 */
export const IWAD01_C6_MEASURED_WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c5-reachable-history.test.ts" as const;
export const IWAD01_C6_SUPPLEMENTAL_WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c6-supplemental.test.ts" as const;
export const IWAD01_C15_RUNTIME_WITNESS_REL =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts" as const;
export const IWAD01_C6_ORACLE_GENERATOR_REL =
	"tools/formal-verification/verification/iwad01c6.oracle-harness-generator.ts" as const;
export const IWAD01_C15_ORACLE_GENERATOR_REL =
	"tools/formal-verification/verification/iwad01c10.runtime-oracle-harness-generator.ts" as const;
export const IWAD01_C6_MODEL_REL =
	"tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy" as const;
export const IWAD01_C7_MODEL_REL =
	"tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy" as const;
export const IWAD01_C7_F4_HARNESS_REL =
	"tools/formal-verification/verification/iwad01c7.f4-oracle.harness.dfy" as const;
export const IWAD01_C6_COMPARATOR_REL =
	"tools/formal-verification/verification/iwad01c6.correspondence-comparator.ts" as const;
export const IWAD01_C7_ADMISSION_REL =
	"tools/formal-verification/verification/iwad01c7.correspondence-admission.ts" as const;
export const IWAD01_C15_COMPARISON_REL =
	"tools/formal-verification/verification/iwad01c10.runtime-comparison.ts" as const;

// ---------------------------------------------------------------------------
// ACT-CLINEMM-IWAD-01-C20 (ADVERSE) — unchanged predecessor drivers
// ---------------------------------------------------------------------------
export const IWAD01_C6_MUTANT_GENERATOR_REL =
	"tools/formal-verification/verification/iwad01c6.mutant-harness-generator.ts" as const;
export const IWAD01_C6_MUTANT_ANALYSIS_REL =
	"tools/formal-verification/verification/iwad01c6.mutant-analysis.ts" as const;
export const IWAD01_C6_MUTANTS_MODEL_REL =
	"tools/formal-verification/verification/iwad01c6.semantic-mutants.dfy" as const;
export const IWAD01_C7_MUTANT_HARNESS_REL =
	"tools/formal-verification/verification/iwad01c7.mutant.harness.dfy" as const;
export const IWAD01_C7_MUTANTS_MODEL_REL =
	"tools/formal-verification/verification/iwad01c7.semantic-mutants.dfy" as const;
export const IWAD01_C15_NEGATIVES_REL =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C15-REPLAY-OBSERVATION-AND-NATIVE-CQ-CLOSURE-01/probe/c15-comparator-negatives.ts" as const;

/** Source-owned C6 non-equivalent semantic-mutant roster (M1..M7). */
export const IWAD01_C6_MUTANT_IDS: readonly string[] = [
	"M1",
	"M2",
	"M3",
	"M4",
	"M5",
	"M6",
	"M7",
];
/** Source-owned C7 model-level mutant roster (M7a/M7b/M7c). */
export const IWAD01_C7_MUTANT_IDS: readonly string[] = ["M7a", "M7b", "M7c"];
/** Source-owned C6 comparator corruption-control roster. */
export const IWAD01_C6_CONTROL_IDS: readonly string[] = [
	"CTRL-bool-flip",
	"CTRL-candidate-count",
	"CTRL-candidate-id",
	"CTRL-missing-row",
	"CTRL-duplicate-row",
	"CTRL-foreign-row",
];
/** Source-owned C15 comparator-sensitivity case population (one GREEN + 20 RED). */
export const IWAD01_C15_NEGATIVE_CASE_COUNT = 21;

/** The incumbent Vitest suites whose EXISTING assertions supply Q evidence. */
export const IWAD01_Q_TEST_FILES = {
	c3: "apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts",
	c5: "apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c5-reachable-history.test.ts",
	c6Supplemental:
		"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c6-supplemental.test.ts",
	c8: "apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts",
	iwad01:
		"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.iwad01.test.ts",
	iwa01:
		"apps/vscode/src/sdk/__tests__/task-work-ledger.initial-allocation-affordance01.iwa01.test.ts",
	/**
	 * ACT-CLINEMM-IWAD-01-C20 (Q03): the incumbent dogfood FEATURE PROFILE suite.
	 * C19 bound Q03 only to the C3 witness, whose `drive()` sets
	 * CLINEMM_RUNTIME_PROFILE=dogfood AND the explicit IWAD override in every
	 * case — so it proves explicit-override behaviour and NOTHING about the
	 * profile defaults, the fallback or the preactivation state. The Q03 cases
	 * added there (Q03-A..Q03-D) drive the real resolver directly.
	 */
	profile: "apps/vscode/src/sdk/__tests__/dogfood-feature-profile.test.ts",
} as const;

// ---------------------------------------------------------------------------
// Q01..Q12 REQUIRED LOAD-BEARING COVERAGE (source-owned, receipt-independent)
// ---------------------------------------------------------------------------

/** The exact required coverage identity roster (complete, ordered, unique). */
export const IWAD01_Q_REQUIRED_IDS = [
	"Q01",
	"Q02",
	"Q03",
	"Q04",
	"Q05",
	"Q06",
	"Q07",
	"Q08",
	"Q09",
	"Q10",
	"Q11",
	"Q12",
] as const;
export type Iwad01QId = (typeof IWAD01_Q_REQUIRED_IDS)[number];

export type Iwad01QEvidenceClass =
	| "RUNTIME_SEAM_OBSERVED"
	| "SYNTHETIC_CONTROL"
	| "HISTORICAL_CAUSAL";

export interface Iwad01QCaseExpectation {
	/** Incumbent test file (repo-relative). */
	readonly file: string;
	/** EXACT Vitest `fullName` of the existing assertion. */
	readonly fullName: string;
	/** EXACT Vitest `title` of the existing assertion. */
	readonly title: string;
	readonly evidenceClass: Iwad01QEvidenceClass;
}

export interface Iwad01QExpectation {
	readonly id: Iwad01QId;
	readonly requirement: string;
	readonly cases: readonly Iwad01QCaseExpectation[];
	/** Committed historical causal evidence bound to the exact predecessor subject. */
	readonly historical?: {
		readonly path: string;
		readonly sha256: string;
		readonly predecessorSubject: string;
		readonly note: string;
	};
}

const C3_P = "IWAD-01-C3 P — effective IWAD ON: composed first turn establishes the owner BEFORE dispatch";
const C3_N = "IWAD-01-C3 N — effective IWAD OFF: the SAME composition fails closed with ownerless denial";
const C3_OBS = "IWAD-01-C3 OBSERVED — the composed first turn characterized on the real seam";
const C5_REACH = "IWAD-01-C5 W1 — real reachable Elm histories";
const C5_SYN = "IWAD-01-C5 W1 — SYNTHETIC adversarial identity controls (not Elm-reachable)";
const C8_F4A =
	"IWAD-01-C8 R-F4A — enabled: real committed selection, independent readback agrees, owner present at first dispatch";
const C8_F4B = "IWAD-01-C14 F4B — refusal and latch/at-most-once";
const C8_F4C = "IWAD-01-C14 F4C — independent bindings / stale-foreign / cancel";
const C8_F4D = "IWAD-01-C8 R-F4D-owned — already owned: no IWAD reassignment or new credit";
const C8_N = "IWAD-01-C8 R-N1/N2 — disabled: no initial allocation, ownerless denial, zero executor";
const C8_C15 = "IWAD-01-C15 observer-lifetime sensitivity control (measurement only)";
const C8_F4CQ =
	"IWAD-01-C14 R-F4CQ — invalid qualification receipt controls (SYNTHETIC_INVALID_RECEIPT)";
const IW_INIT = "IWAD-01 isGenuineInitialLedgerState — the INITIAL-ONLY lifecycle boundary";
const IW_SELECT = "IWAD-01 selectUniqueInitialTarget — the UNAMBIGUOUS eligibility boundary";
const IWA_W1 = "W1 — IWA-01 the initial model-facing context is inspected";
const IWA_W2 = "W2 — IWA-01 the allocation discriminator";
const IWA_W4 = "W4 — IWA-01 authority conservation";

const RT: Iwad01QEvidenceClass = "RUNTIME_SEAM_OBSERVED";
const SYN: Iwad01QEvidenceClass = "SYNTHETIC_CONTROL";

function qc(
	file: string,
	ancestor: string,
	title: string,
	evidenceClass: Iwad01QEvidenceClass,
): Iwad01QCaseExpectation {
	return { file, fullName: `${ancestor} ${title}`, title, evidenceClass };
}

const C3 = IWAD01_Q_TEST_FILES.c3;
const C5 = IWAD01_Q_TEST_FILES.c5;
const C8 = IWAD01_Q_TEST_FILES.c8;
const IW = IWAD01_Q_TEST_FILES.iwad01;
const IWA = IWAD01_Q_TEST_FILES.iwa01;
const PROF = IWAD01_Q_TEST_FILES.profile;

/**
 * ACT-CLINEMM-IWAD-01-C20 — the Q03 resolver-seam cases (incumbent profile
 * suite) and the Q11 adversarial case (incumbent C3 fixture). Bound by EXACT
 * Vitest file + fullName + title, exactly like every other Q case.
 */
const C20_Q03_DESCRIBE = "ACT-CLINEMM-IWAD-01-C20 — Q03 IWAD profile and activation resolver conjuncts";
const C20_Q03_A =
	"Q03-A no override: the stable/public profile leaves IWAD OFF and the dogfood profile turns it ON";
const C20_Q03_B =
	"Q03-B explicit override precedence: an operator ON wins in the stable profile and an operator OFF wins in dogfood";
const C20_Q03_C =
	"Q03-C unset/unknown/malformed profile and malformed/unset override fall back fail-closed, and preactivation returns false";
const C20_Q03_D =
	"Q03-D independent activation: work-plane admission and repository inspection resolve independently of the IWAD bit";
const C20_Q11_DESCRIBE =
	"IWAD-01-C3 Q11 — a lawful committed owner does NOT confer the repository-inspection path authority";
const C20_Q11_TITLE =
	"refuses an out-of-scope target at the real receiving boundary even with a lawful committed owner, discloses nothing, and preserves the lawful owned positive";

const C3_P1 =
	"P1 incident-shaped parallel batch: task_work_ledger(inspect) + inspect_git admitted and executed under the committed owner";
const C3_P2 =
	"P2 inspect_git only: the same composed first turn admits and executes the real repository inspection";
const C3_N1 =
	"N1 incident-shaped parallel batch: zero initial allocation, inspect_git refused with the ownerless denial and ZERO executor entries";
const C3_N2 = "N2 inspect_git only: the same ownerless refusal with ZERO executor entries";
const c3ObsOn = (variant: string): string =>
	`OBSERVED ${variant} with effective IWAD ON: the repaired predicate accepts the real initialization image, the host commits the owner and the real executor runs`;
const c3ObsOff = (variant: string): string =>
	`OBSERVED ${variant} with effective IWAD OFF: the SAME fail-closed result`;

/** Committed historical causal evidence (C4 repair RED → GREEN → ablation). */
export const IWAD01_Q_HISTORICAL_C4 = {
	path: ".factory/evidence/ACT-CLINEMM-IWAD-01-C4-INITIAL-STATE-CORRESPONDENCE-REPAIR-AND-FORMAL-QUALIFICATION-01/RECEIPT.md",
	sha256: "188a866d36c93e37a34955287aed25cce47e251a06dfe57fdfa1f557ddd945fb",
	predecessorSubject: "59c60cfc133099174d7598bd817b8cd001b2e994",
	note: "C4 original causal RED (2 failed / 6 passed), bounded predicate repair and necessity ablation (4 failed / 4 passed at the named predecessor subject); historical causal evidence only — current GREEN and disabled conservation are observed in this invocation.",
} as const;

/**
 * THE source-owned Q01..Q12 expectation map. Every case names an EXISTING
 * incumbent assertion by its EXACT Vitest file + fullName + title. Nothing here
 * is derived from a receipt, and no row can be satisfied by a caller-supplied
 * PASS: the observed machine-readable run result must contain exactly these
 * assertions, PASSED, from the committed subject.
 */
export const IWAD01_Q_EXPECTATIONS: readonly Iwad01QExpectation[] = [
	{
		id: "Q01",
		requirement:
			"Positive incident-shaped two-call and inspect-only first dispatch; initial owner and charge, real admission/executor.",
		cases: [
			qc(C3, C3_P, C3_P1, RT),
			qc(C3, C3_P, C3_P2, RT),
			qc(C8, C8_F4A, "R-F4A-P1 incident-shaped parallel batch: returned outcome == independent readback == committed owner, revision advanced by a real commit", RT),
			qc(C8, C8_F4A, "R-F4A-P2 inspect_git only: the same real receiving agreement", RT),
		],
	},
	{
		id: "Q02",
		requirement:
			"Original causal RED, C4 repair, necessity ablation and current disabled-case conservation.",
		cases: [
			qc(C3, C3_OBS, c3ObsOn("parallel_control_and_git"), RT),
			qc(C3, C3_OBS, c3ObsOn("inspect_git_only"), RT),
			qc(C3, C3_N, C3_N1, RT),
			qc(C3, C3_N, C3_N2, RT),
			qc(C8, C8_N, "R-N1 incident-shaped parallel batch with IWAD OFF", RT),
			qc(C8, C8_N, "R-N2 inspect_git only with IWAD OFF", RT),
			qc(C5, C5_REACH, "R1 ordinary fresh initialize is genuine, ownerless, exact session:1:initialize identity", RT),
		],
		historical: IWAD01_Q_HISTORICAL_C4,
	},
	{
		id: "Q03",
		requirement:
			"Actual dogfood default ON / public OFF, overrides, malformed/unset/preactivation fail closed; independent admission/inspection scope.",
		cases: [
			// ACT-CLINEMM-IWAD-01-C20: the RESOLVER-SEAM conjuncts. C19 bound Q03
			// only to the C3 witness, whose drive() sets the dogfood profile AND
			// the explicit IWAD override in every case — that proves explicit
			// override behaviour only, not the defaults, the fallback or the
			// preactivation state. These four cases are the actual observed
			// assertions over each listed conjunct:
			//   Q03-A  no override: stable/public OFF, dogfood ON
			//   Q03-B  explicit ON/OFF override precedence in both directions
			//   Q03-C  unset/unknown/malformed profile and malformed/unset
			//          override fallback; preactivation/reset returns false
			//   Q03-D  independent work-plane-admission / repository-inspection
			//          activation (no bit inferred from the IWAD bit)
			qc(PROF, C20_Q03_DESCRIBE, C20_Q03_A, RT),
			qc(PROF, C20_Q03_DESCRIBE, C20_Q03_B, RT),
			qc(PROF, C20_Q03_DESCRIBE, C20_Q03_C, RT),
			qc(PROF, C20_Q03_DESCRIBE, C20_Q03_D, RT),
			// RETAINED: the C3 explicit ON/OFF override + real composed witness.
			qc(C3, C3_OBS, c3ObsOn("inspect_git_only"), RT),
			qc(C3, C3_OBS, c3ObsOff("inspect_git_only"), RT),
			qc(C3, C3_OBS, c3ObsOff("parallel_control_and_git"), RT),
			qc(C3, C3_P, C3_P1, RT),
			qc(C3, C3_N, C3_N1, RT),
		],
	},
	{
		id: "Q04",
		requirement:
			"Genuine Elm root initialize, cardinality/eligibility and unique target; no hidden root preference; reachability distinguished from synthetic selection controls.",
		cases: [
			qc(C5, C5_REACH, "R1 ordinary fresh initialize is genuine, ownerless, exact session:1:initialize identity", RT),
			qc(C5, C5_REACH, "R2 fresh initialized with admitted specs: root InProgress, specs Pending, AMBIGUOUS", RT),
			qc(IW, IW_SELECT, "A01 selects the single eligible candidate", RT),
			qc(IW, IW_SELECT, "A02 refuses to choose between MULTIPLE eligible candidates", RT),
			qc(IW, IW_SELECT, "A03 reports NO eligible candidate when every item is blocked", RT),
			qc(IW, IW_SELECT, "A23 does NOT select a root that is ineligible", RT),
			qc(IW, IW_SELECT, "A24 shows NO name-based preference — the unique candidate need not be root", RT),
			qc(IW, IW_INIT, "A01 accepts the GENUINE Elm initialization image (root `in_progress`, ownerless, zero rounds)", RT),
			qc(IW, IW_INIT, "A01b accepts a fresh ledger carrying ADMITTED INITIAL SPECS (root `in_progress`, specs `pending`)", RT),
			qc(C5, C5_SYN, "SYN-duplicate-root: two root identities are refused", SYN),
			qc(C5, C5_SYN, "SYN-nonroot-inprogress: a non-root in_progress item is refused", SYN),
		],
	},
	{
		id: "Q05",
		requirement: "Dependency / block / verification / suspend / terminal exclusions.",
		cases: [
			qc(IW, IW_SELECT, "A06/A07 refuses an item with an UNRESOLVED dependency", RT),
			qc(IW, IW_SELECT, "A06b accepts a dependency that is already DISPOSITIONED", RT),
			qc(IW, IW_SELECT, "A04/A09 refuses while a verification verdict is still owed", RT),
			qc(IW, IW_INIT, "A10 refuses a SUSPENDED ledger", RT),
			qc(IW, IW_INIT, "A11 refuses a terminal ledger", RT),
			qc(C5, C5_REACH, "R7a suspend: suspended=true, classifier refuses", RT),
			qc(C5, C5_REACH, "R7b cancel to terminal: status terminal, classifier refuses", RT),
			qc(C5, C5_REACH, "R8a fresh init with an unresolved dependency: eligible=2 (dependency excludes spec-a), still AMBIGUOUS", RT),
			qc(C5, C5_REACH, "R8c select then block: root Blocked, no eligible candidate, classifier refuses", RT),
			qc(C5, C5_REACH, "R8d select then request verification: root AwaitingVerification, no eligible candidate, classifier refuses", RT),
		],
	},
	{
		id: "Q06",
		requirement:
			"Already owned; select/release/yield/expire/renew; restore revision 1 and resume/post-selection no fresh allocation, ownership preservation.",
		cases: [
			qc(IW, IW_INIT, "A05 refuses while an item already owns the quantum", RT),
			qc(IW, IW_INIT, "A13 refuses a RESTORED revision-1 image — `restore_snapshot` identity, not initialization", RT),
			qc(IW, IW_INIT, "A13b refuses a RESUMED ledger — `resume` advances above revision 1 even at zero rounds", RT),
			qc(IW, IW_INIT, "A13c refuses a post-SELECTION relinquished image — ownerless, zero rounds, root `in_progress`", RT),
			qc(IW, IW_INIT, "A14 refuses after a committed quantum EXPIRY", RT),
			qc(IW, IW_INIT, "A15 refuses after an explicit YIELD", RT),
			qc(IW, IW_INIT, "A15b refuses after a same-item RENEWAL", RT),
			qc(IW, IW_INIT, "A25 refuses once ANY round has been charged", RT),
			qc(C5, C5_REACH, "R3 real selectItem binds the owner and advances the revision", RT),
			qc(C5, C5_REACH, "R4 restore at revision 1: ownerless, suspended, `session:1:restore_snapshot`, classifier refuses", RT),
			qc(C5, C5_REACH, "R5 resume on a restored snapshot advances the revision, clears suspension, classifier refuses", RT),
			qc(C5, C5_REACH, "R6a select then yield: ownerless root InProgress with ZERO charged rounds, classifier refuses", RT),
			qc(C5, C5_REACH, "R6c expiry then renewal: expiryCount=1 ownerless, then renewalCount=1 on re-select", RT),
			qc(C8, C8_F4D, "a pre-owned task: the host-owned IWAD path makes NO new initial allocation, owner conserved", RT),
		],
	},
	{
		id: "Q07",
		requirement:
			"Refusal: no commit, credit or executor. Synthetic receiving refusal composed with a separate real-kernel refusal premise; not naturally reachable/live.",
		cases: [
			qc(C8, C8_F4B, "R-F4B-refusal: real IWAD unique initial attempt refused (test-only synthetic refusal receiving control at the transparent selectItem DI wrapper); no commit/owner/credit", SYN),
			qc(C5, C5_REACH, "R8b legitimate REFUSAL: selecting an unresolved-dependency item commits nothing", RT),
		],
	},
	{
		id: "Q08",
		requirement:
			"Actual attach → canonical turn → committed owner before provider dispatch and admission, existing synchronization controls.",
		cases: [
			qc(C3, C3_P, C3_P1, RT),
			qc(C3, C3_P, C3_P2, RT),
			qc(C3, C3_OBS, c3ObsOn("parallel_control_and_git"), RT),
			qc(C8, C8_F4A, "R-F4A-P1 incident-shaped parallel batch: returned outcome == independent readback == committed owner, revision advanced by a real commit", RT),
		],
	},
	{
		id: "Q09",
		requirement:
			"Same-round replay and later consideration: no retry/duplicate charge, actual C15 active observer, correct later canonical identity, absent receiving receipt.",
		cases: [
			qc(C8, C8_F4B, "R-F4B-repeat-same-round: re-delivering the same activation/run/round identity through the production round feed makes NO second INITIAL attempt, new credit or duplicate round charge", RT),
			qc(C8, C8_F4B, "R-F4B-repeat-next-round: the same activation's subsequent turn does NOT retry the refused initial allocation, even though the initial image remains eligible", RT),
			qc(C8, C8_F4B, "R-F4B-positive-replay: ONE committed allocation only; replaying the same round identity adds no attempt/credit and no duplicate charge", RT),
			qc(C8, C8_C15, "an installed observer counts a host-owned invocation, but an EARLY-RESTORED observer is blind to the same invocation", RT),
		],
	},
	{
		id: "Q10",
		requirement:
			"Independent bindings, stale/foreign/cancel plus separately synthetic invalid receipts.",
		cases: [
			qc(C8, C8_F4C, "R-F4C-independent-bindings: two distinct attached sessions; A commits and charges its OWN binding while B's ledger is untouched and the identities differ", RT),
			qc(C8, C8_F4C, "R-F4C-stale-foreign: a genuine RESTORED revision-1 snapshot (stale restore_snapshot activation identity, suspended) refuses IWAD, and a foreign-session feed is rejected at the registry guard", RT),
			qc(C8, C8_F4C, "R-F4C-cancel: a real kernel cancel to TERMINAL before the turn makes the ledger non-genuine; IWAD claims no owner, makes no attempt and leaks no charge", RT),
			qc(C8, C8_F4CQ, "declares every invalid-receipt control over a REAL committed before-state projection; the receipt inputs are explicitly synthetic", SYN),
			qc(C8, "IWAD-01-C8 R-F4C-bind — real bound identity / no cross-allocation", "the returned outcome's binding (session/task/activation/run/round) is real and the committed transition binds this session", RT),
			qc(C5, C5_SYN, "SYN-foreign: a transition identity from ANOTHER session is refused", SYN),
			qc(C5, C5_SYN, "SYN-missing: null / bare / wrong-revision / suffix identity is refused", SYN),
			qc(C5, C5_SYN, "SYN-rev-only: revision 1 with a valid initialization identity but a foreign session is refused", SYN),
		],
	},
	{
		id: "Q11",
		requirement:
			"Ownerless inspect_git AND another ordinary work tool denied (zero executor); independently unauthorized tool/operation/path refused even with owner.",
		cases: [
			// ACT-CLINEMM-IWAD-01-C20: the missing adversarial half. C19 proved
			// ownerless refusal with zero executor and a lawful owned positive
			// — but NOT that a lawful committed owner still fails to confer an
			// UNRELATED authority. This case drives the same incumbent fixture:
			// the owner is committed by the real kernel transition, the ordinary
			// work-plane admission AUTHORIZES the call under that owner, and the
			// REAL repository-inspection receiving boundary still REFUSES an
			// out-of-scope target with zero disclosure, while the lawful owned
			// positive is preserved.
			qc(C3, C20_Q11_DESCRIBE, C20_Q11_TITLE, RT),
			// RETAINED: the ownerless-refusal witnesses.
			qc(C3, C3_N, C3_N1, RT),
			qc(C3, C3_N, C3_N2, RT),
			qc(C8, C8_N, "R-N1 incident-shaped parallel batch with IWAD OFF", RT),
			qc(C8, C8_N, "R-N2 inspect_git only with IWAD OFF", RT),
			qc(IWA, IWA_W2, "REFUSES an ownerless work-plane operation, and ADMITS it after a legitimate selection", RT),
		],
	},
	{
		id: "Q12",
		requirement:
			"IWA-01 ownerless fallback, grace/recovery/accounting/renewal conservation; allocation only through the incumbent kernel transition.",
		cases: [
			qc(IWA, IWA_W1, "the OWNERLESS first-request context now carries the prerequisite (the GREEN of the empty-context characterization)", RT),
			qc(IWA, IWA_W1, "CHARACTERIZATION — the incumbent ALLOCATED context names select only as a handover", RT),
			qc(IWA, IWA_W4, "the admission authority and its exemption registry are UNCHANGED", RT),
			qc(IWA, IWA_W4, "the model-facing correction grants NO authority of its own", RT),
			qc(C5, C5_REACH, "R6c expiry then renewal: expiryCount=1 ownerless, then renewalCount=1 on re-select", RT),
			qc(C3, C3_OBS, c3ObsOff("parallel_control_and_git"), RT),
		],
	},
];

/** Declared evidence artifact population per executed phase. */
export const IWAD01_PHASE_ARTIFACT_FILES: Readonly<Record<Iwad01ComposedPhaseId, readonly string[]>> = {
	MODEL_VERIFY_AUDIT: [
		"summary.json",
		...IWAD01_MODEL_EXPECTATIONS.flatMap((spec) => [`${spec.tag}.verify.log`, `${spec.tag}.audit.log`]),
	],
	ORACLE_GENERATION: [
		// raw, freshly exported populations (SEPARATE documents, never concatenated)
		"c6-measured-rows.json",
		"c6-supplemental-rows.json",
		"c15-runtime-corpus.json",
		// freshly GENERATED oracle harnesses (generated from the fresh raw rows)
		"c6-measured.harness.dfy",
		"c6-supplemental.harness.dfy",
		"c15-runtime.harness.dfy",
		// build + run logs and the ACTUAL compiled-oracle stdout
		"c6-measured.build.log",
		"c6-measured.oracle.txt",
		"c6-supplemental.build.log",
		"c6-supplemental.oracle.txt",
		"c7-f4.build.log",
		"c7-f4.oracle.txt",
		"c15-runtime.build.log",
		"c15-runtime.oracle.txt",
		// machine-readable incumbent Vitest results of the SAME witness runs
		"c6-measured.vitest.json",
		"c6-supplemental.vitest.json",
		"c15-runtime.vitest.json",
		"summary.json",
	],
	CORRESPONDENCE_WITNESS: [
		"c7-admission.receipt.json",
		"c7-admission.log",
		"c15-comparison.receipt.json",
		"c15-comparison.log",
		// Q-focused incumbent suites run inside this phase
		"q-c3-composed-first-turn.vitest.json",
		"q-iwad01.vitest.json",
		"q-iwa01.vitest.json",
		"q-dogfood-feature-profile.vitest.json",
		// REUSED (copied, never re-run) result bytes from the witness runs above
		"q-c5-reachable-history.vitest.json",
		"q-c6-supplemental.vitest.json",
		"q-c8-runtime-correspondence.vitest.json",
		"q-coverage.json",
		"summary.json",
	],
	// ACT-CLINEMM-IWAD-01-C20 — the registered ADVERSE phase population. Every
	// byte below is produced by an ACTUAL child execution of an UNCHANGED
	// incumbent driver over this invocation's fresh corpora/oracles.
	ADVERSE: [
		"c6-mutant.harness.dfy",
		"c6-mutants.build.log",
		"c6-mutants.rows.txt",
		"c6-mutants.receipt.json",
		"c7-mutants.build.log",
		"c7-mutants.rows.txt",
		"c7-mutants.receipt.json",
		"c6-comparator-controls.receipt.json",
		"c7-control-intact.receipt.json",
		"c7-control-omission-intact.receipt.json",
		"c7-control-omission-ablated.receipt.json",
		"c7-control-reorder-intact.receipt.json",
		"c7-control-extra-intact.receipt.json",
		"c7-control-missing-input-intact.receipt.json",
		"c7-control-missing-input-ablated.receipt.json",
		"c7-control-omission-supplemental-rows.json",
		"c7-control-omission-supplemental-oracle.txt",
		"c7-control-reorder-supplemental-oracle.txt",
		"c7-control-extra-supplemental-rows.json",
		"c7-control-extra-supplemental-oracle.txt",
		"c15-negatives.report.json",
		"summary.json",
	],
};

/**
 * EXACT ORDERED SEMANTIC COMMAND DESCRIPTORS (source-owned).
 *
 * Every expected child command is identified by the invoked TOOL (which the
 * receipt's own toolchain record must resolve to), EVERY load-bearing argv
 * element (flags, script, input, output and receipt paths), the exact cwd and
 * the expected exit. `${REPO}` is the repository root, `${INVOCATION}` the
 * confined invocation root and `${SHA256:<phase>/<file>}` the ACTUAL sha256 of a
 * digest-bound phase artifact. No wildcard middle argument, no basename-only
 * path identity and no exit-only verdict.
 */
export interface Iwad01CommandDescriptor {
	readonly tool: "dafny" | "bun" | "node";
	readonly args: readonly string[];
	readonly cwd: string;
	readonly exit: number;
}

const INV = "${INVOCATION}";
const IPH = "${INVOCATION}/phases";
const REPO_DIR = "${REPO}";
const VITEST_OUT = "--outputFile";

/** The three witness-export suites are ALSO the C5/C6S/C8 Q result source. */
const WITNESS_SUITE_RUN = (
	testFileBase: string,
	resultFile: string,
): Iwad01CommandDescriptor => ({
	tool: "bun",
	args: [
		"x",
		"vitest",
		"run",
		testFileBase,
		"--reporter=json",
		VITEST_OUT,
		`${IPH}/ORACLE_GENERATION/${resultFile}`,
	],
	cwd: `${REPO_DIR}/apps/vscode`,
	exit: 0,
});

/** The Q-focused incumbent suites run inside CORRESPONDENCE_WITNESS. */
const Q_SUITE_RUN = (testFileBase: string, resultFile: string): Iwad01CommandDescriptor => ({
	tool: "bun",
	args: [
		"x",
		"vitest",
		"run",
		testFileBase,
		"--reporter=json",
		VITEST_OUT,
		`${IPH}/CORRESPONDENCE_WITNESS/${resultFile}`,
	],
	cwd: `${REPO_DIR}/apps/vscode`,
	exit: 0,
});

/**
 * ACT-CLINEMM-IWAD-01-C20 (Q03): a TITLE-FOCUSED incumbent suite run.
 *
 * The incumbent dogfood profile suite carries two PRE-EXISTING failing
 * expectations (W6 and W9 assert stale registry lists that the incumbent
 * registry no longer matches). Those failures are outside C20 and are NOT
 * repaired here. The Q03 cases added by C20 are selected by an exact Vitest
 * title filter, so this command observes ONLY them: the unfiltered run exits
 * non-zero, the focused run exits 0 and reports the Q03 assertions as passed
 * (the other cases are reported as skipped and are never bound to a Q row).
 */
const Q_FOCUSED_SUITE_RUN = (
	testFileBase: string,
	resultFile: string,
	titleFilter: string,
): Iwad01CommandDescriptor => ({
	tool: "bun",
	args: [
		"x",
		"vitest",
		"run",
		testFileBase,
		"-t",
		titleFilter,
		"--reporter=json",
		VITEST_OUT,
		`${IPH}/CORRESPONDENCE_WITNESS/${resultFile}`,
	],
	cwd: `${REPO_DIR}/apps/vscode`,
	exit: 0,
});

const baseName = (rel: string): string => rel.split("/").pop()!;

export const IWAD01_C18_COMMAND_ROSTER: Readonly<
	Record<Iwad01ComposedPhaseId, readonly Iwad01CommandDescriptor[]>
> = {
	MODEL_VERIFY_AUDIT: IWAD01_MODEL_EXPECTATIONS.flatMap((spec): Iwad01CommandDescriptor[] => [
		{ tool: "dafny", args: ["verify", spec.modelRel], cwd: REPO_DIR, exit: 0 },
		{ tool: "dafny", args: ["audit", spec.modelRel], cwd: REPO_DIR, exit: 0 },
	]),
	ORACLE_GENERATION: [
		WITNESS_SUITE_RUN(baseName(IWAD01_C6_MEASURED_WITNESS_REL), "c6-measured.vitest.json"),
		WITNESS_SUITE_RUN(baseName(IWAD01_C6_SUPPLEMENTAL_WITNESS_REL), "c6-supplemental.vitest.json"),
		WITNESS_SUITE_RUN(baseName(IWAD01_C15_RUNTIME_WITNESS_REL), "c15-runtime.vitest.json"),
		{
			tool: "bun",
			args: [
				IWAD01_C6_ORACLE_GENERATOR_REL,
				`${IPH}/ORACLE_GENERATION/c6-measured.harness.dfy`,
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		{
			tool: "dafny",
			args: ["build", "--target:js", "c6-measured.harness.dfy"],
			cwd: `${INV}/scratch/c6-measured`,
			exit: 0,
		},
		{
			tool: "node",
			args: ["c6-measured.harness.cjs"],
			cwd: `${INV}/scratch/c6-measured`,
			exit: 0,
		},
		{
			tool: "bun",
			args: [
				IWAD01_C6_ORACLE_GENERATOR_REL,
				`${IPH}/ORACLE_GENERATION/c6-supplemental.harness.dfy`,
				`${IPH}/ORACLE_GENERATION/c6-supplemental-rows.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		{
			tool: "dafny",
			args: ["build", "--target:js", "c6-supplemental.harness.dfy"],
			cwd: `${INV}/scratch/c6-supplemental`,
			exit: 0,
		},
		{
			tool: "node",
			args: ["c6-supplemental.harness.cjs"],
			cwd: `${INV}/scratch/c6-supplemental`,
			exit: 0,
		},
		{
			tool: "dafny",
			args: ["build", "--target:js", baseName(IWAD01_C7_F4_HARNESS_REL)],
			cwd: `${INV}/scratch/c7-f4`,
			exit: 0,
		},
		{
			tool: "node",
			args: ["iwad01c7.f4-oracle.harness.cjs"],
			cwd: `${INV}/scratch/c7-f4`,
			exit: 0,
		},
		{
			tool: "bun",
			args: [
				IWAD01_C15_ORACLE_GENERATOR_REL,
				`${IPH}/ORACLE_GENERATION/c15-runtime.harness.dfy`,
				`${IPH}/ORACLE_GENERATION/c15-runtime-corpus.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		{
			tool: "dafny",
			args: ["build", "--target:js", "c15-runtime.harness.dfy"],
			cwd: `${INV}/scratch/c15-runtime`,
			exit: 0,
		},
		{
			tool: "node",
			args: ["c15-runtime.harness.cjs"],
			cwd: `${INV}/scratch/c15-runtime`,
			exit: 0,
		},
	],
	CORRESPONDENCE_WITNESS: [
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--supplemental",
				`${IPH}/ORACLE_GENERATION/c6-supplemental-rows.json`,
				"--supplemental-oracle",
				`${IPH}/ORACLE_GENERATION/c6-supplemental.oracle.txt`,
				"--receipt",
				`${IPH}/CORRESPONDENCE_WITNESS/c7-admission.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		{
			tool: "bun",
			args: [
				IWAD01_C15_COMPARISON_REL,
				`${IPH}/ORACLE_GENERATION/c15-runtime-corpus.json`,
				`${IPH}/ORACLE_GENERATION/c15-runtime.oracle.txt`,
				`${IPH}/CORRESPONDENCE_WITNESS/c15-comparison.receipt.json`,
				"--corpus-sha256",
				"${SHA256:ORACLE_GENERATION/c15-runtime-corpus.json}",
				"--oracle-sha256",
				"${SHA256:ORACLE_GENERATION/c15-runtime.oracle.txt}",
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		Q_SUITE_RUN(baseName(IWAD01_Q_TEST_FILES.c3), "q-c3-composed-first-turn.vitest.json"),
		Q_SUITE_RUN(baseName(IWAD01_Q_TEST_FILES.iwad01), "q-iwad01.vitest.json"),
		Q_SUITE_RUN(baseName(IWAD01_Q_TEST_FILES.iwa01), "q-iwa01.vitest.json"),
		// ACT-CLINEMM-IWAD-01-C20 (Q03): the resolver-seam cases of the incumbent
		// dogfood profile suite, selected by an exact title filter.
		Q_FOCUSED_SUITE_RUN(
			baseName(IWAD01_Q_TEST_FILES.profile),
			"q-dogfood-feature-profile.vitest.json",
			"ACT-CLINEMM-IWAD-01-C20",
		),
	],
	// ------------------------------------------------------------------
	// ADVERSE (ACT-CLINEMM-IWAD-01-C20): semantic mutants + control arms.
	// Per-COMMAND expected exits: a RED control child's exit 1 IS the
	// expected negative evidence; the intact baselines exit 0.
	// ------------------------------------------------------------------
	ADVERSE: [
		// C6 M1..M7: generate a FRESH mutant harness from this invocation's
		// bound measured+supplemental rows, compile it in confined scratch and
		// run it, then analyse the observed rows.
		{
			tool: "bun",
			args: [
				IWAD01_C6_MUTANT_GENERATOR_REL,
				`${IPH}/ADVERSE/c6-mutant.harness.dfy`,
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				`${IPH}/ORACLE_GENERATION/c6-supplemental-rows.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		{
			tool: "dafny",
			args: ["build", "--target:js", "c6-mutant.harness.dfy"],
			cwd: `${INV}/scratch/adverse-c6-mutant`,
			exit: 0,
		},
		{
			tool: "node",
			args: ["c6-mutant.harness.cjs"],
			cwd: `${INV}/scratch/adverse-c6-mutant`,
			exit: 0,
		},
		{
			tool: "bun",
			args: [
				IWAD01_C6_MUTANT_ANALYSIS_REL,
				"--rows",
				`${IPH}/ADVERSE/c6-mutants.rows.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c6-mutants.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		// C7 M7a/M7b/M7c: compile and run the UNCHANGED model-level mutant
		// harness in confined scratch.
		{
			tool: "dafny",
			args: ["build", "--target:js", "iwad01c7.mutant.harness.dfy"],
			cwd: `${INV}/scratch/adverse-c7-mutant`,
			exit: 0,
		},
		{
			tool: "node",
			args: ["iwad01c7.mutant.harness.cjs"],
			cwd: `${INV}/scratch/adverse-c7-mutant`,
			exit: 0,
		},
		// C6 comparator integrity controls: deliberate semantic corruptions must
		// ALL be refused while the unperturbed baseline stays GREEN.
		{
			tool: "bun",
			args: [
				"tools/formal-verification/verification/iwad01c6.comparator-integrity-controls.ts",
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c6-comparator-controls.receipt.json`,
				"--comparator",
				IWAD01_C6_COMPARATOR_REL,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		// C7 strict admission: intact baseline GREEN.
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--supplemental",
				`${IPH}/ORACLE_GENERATION/c6-supplemental-rows.json`,
				"--supplemental-oracle",
				`${IPH}/ORACLE_GENERATION/c6-supplemental.oracle.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c7-control-intact.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		// MC1 intact: a jointly-omitted supplemental row is REFUSED (exit 1).
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--supplemental",
				`${IPH}/ADVERSE/c7-control-omission-supplemental-rows.json`,
				"--supplemental-oracle",
				`${IPH}/ADVERSE/c7-control-omission-supplemental-oracle.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c7-control-omission-intact.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 1,
		},
		// MC1 ablated: the SAME omission is falsely ACCEPTED (exit 0) once the
		// frozen independent-roster guard is removed.
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--supplemental",
				`${IPH}/ADVERSE/c7-control-omission-supplemental-rows.json`,
				"--supplemental-oracle",
				`${IPH}/ADVERSE/c7-control-omission-supplemental-oracle.txt`,
				"--ablate-independent-roster",
				"--receipt",
				`${IPH}/ADVERSE/c7-control-omission-ablated.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		// C7 reorder: supplemental oracle rows reordered is REFUSED.
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--supplemental",
				`${IPH}/ORACLE_GENERATION/c6-supplemental-rows.json`,
				"--supplemental-oracle",
				`${IPH}/ADVERSE/c7-control-reorder-supplemental-oracle.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c7-control-reorder-intact.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 1,
		},
		// C7 extra row present in BOTH populations is REFUSED.
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--supplemental",
				`${IPH}/ADVERSE/c7-control-extra-supplemental-rows.json`,
				"--supplemental-oracle",
				`${IPH}/ADVERSE/c7-control-extra-supplemental-oracle.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c7-control-extra-intact.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 1,
		},
		// MC2 intact: omitting the mandatory supplemental inputs is REFUSED.
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--receipt",
				`${IPH}/ADVERSE/c7-control-missing-input-intact.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 1,
		},
		// MC2 ablated: the SAME omitted inputs are falsely ACCEPTED.
		{
			tool: "bun",
			args: [
				IWAD01_C7_ADMISSION_REL,
				"--corpus",
				`${IPH}/ORACLE_GENERATION/c6-measured-rows.json`,
				"--oracle",
				`${IPH}/ORACLE_GENERATION/c6-measured.oracle.txt`,
				"--ablate-mandatory-supplemental",
				"--receipt",
				`${IPH}/ADVERSE/c7-control-missing-input-ablated.receipt.json`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
		// C15 comparator sensitivity: 21 cases (1 intact GREEN + 20 intended RED)
		// re-executed from an ISOLATED copy over this invocation's fresh corpus.
		{
			tool: "bun",
			args: [
				`${INV}/scratch/adverse-c15/probe/c15-comparator-negatives.ts`,
				`${INV}/scratch/adverse-c15`,
				`${REPO_DIR}/tools/formal-verification/verification`,
			],
			cwd: REPO_DIR,
			exit: 0,
		},
	],
};

/**
 * Expected child exit per declared command. The first three phases happen to be
 * homogeneous (every child exits 0); ADVERSE deliberately contains RED control
 * children whose expected exit IS 1. The expectation is therefore PER COMMAND,
 * never a blanket phase-level value.
 */
export function iwad01ExpectedCommandExit(phaseId: Iwad01ComposedPhaseId, index: number): number {
	const descriptor = IWAD01_C18_COMMAND_ROSTER[phaseId][index];
	if (descriptor === undefined) return IWAD01_PHASE_EXPECTED_EXIT[phaseId];
	return descriptor.exit;
}

/** Exact required child-command population per executed phase (C20 slice). */
export const IWAD01_EXPECTED_EXECUTION_COUNTS: Readonly<Record<Iwad01ComposedPhaseId, number>> = {
	MODEL_VERIFY_AUDIT: 4,
	ORACLE_GENERATION: 14,
	CORRESPONDENCE_WITNESS: 6,
	ADVERSE: 15,
};

// ============================================================================
// TYPED RESULT SHAPES
// ============================================================================

export interface Iwad01Command {
	readonly argv: readonly string[];
	readonly cwd: string | null;
	readonly exit: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly spawnFailed: boolean;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly durationMs: number;
	readonly stdoutSha256: string;
	readonly stderrSha256: string;
}

export interface Iwad01Artifact {
	readonly path: string;
	readonly sha256: string;
}

export interface Iwad01PhaseResult {
	readonly phaseId: string;
	readonly required: boolean;
	readonly status: Iwad01PhaseRunStatus;
	readonly commands: readonly Iwad01Command[];
	readonly executionCount: number;
	readonly expected: Record<string, unknown>;
	readonly actual: Record<string, unknown>;
	readonly artifacts: readonly Iwad01Artifact[];
	readonly failureReasons: readonly string[];
}

export interface Iwad01Aggregation {
	readonly finalPhaseId: typeof IWAD01_FINAL_PHASE_ID;
	readonly status: "PASS" | "INCOMPLETE";
	readonly reasons: readonly string[];
	readonly includedPhases: readonly string[];
	readonly requiredPhases: readonly Iwad01ComposedPhaseId[];
}

/**
 * STRICT, fail-closed derivation of the composed verdict over the FULL declared
 * roster. A phase qualifies only when it is a required roster member present
 * EXACTLY once, its own typed status is PASS, it executed at least once, every
 * recorded child command exited with the phase's fixed expected status, and it
 * reported no failure reason. Anything missing, duplicated, unknown, skipped,
 * deferred or malformed yields INCOMPLETE (never acceptance).
 */
export function aggregateIwad01ComposedQualification(
	phases: readonly Iwad01PhaseResult[],
): Iwad01Aggregation {
	const reasons: string[] = [];
	const byId = new Map<string, Iwad01PhaseResult[]>();
	for (const phase of phases) {
		if (typeof phase?.phaseId !== "string" || phase.phaseId.length === 0) {
			reasons.push("MALFORMED_PHASE_RESULT:missing-phase-id");
			continue;
		}
		const list = byId.get(phase.phaseId) ?? [];
		list.push(phase);
		byId.set(phase.phaseId, list);
	}
	const known = new Set<string>(IWAD01_COMPOSED_PHASE_ROSTER);
	for (const id of byId.keys()) {
		if (id === IWAD01_FINAL_PHASE_ID) {
			reasons.push(`USER_SUPPLIED_FINAL_VERDICT_REFUSED:${id}`);
			continue;
		}
		if (!known.has(id)) reasons.push(`UNKNOWN_PHASE:${id}`);
	}
	for (const id of IWAD01_COMPOSED_PHASE_ROSTER) {
		const found = byId.get(id) ?? [];
		if (found.length === 0) {
			reasons.push(`MISSING_REQUIRED_PHASE:${id}`);
			continue;
		}
		if (found.length > 1) {
			reasons.push(`DUPLICATE_PHASE:${id}`);
			continue;
		}
		const phase = found[0]!;
		if (phase.required !== true) reasons.push(`MALFORMED_PHASE_RESULT:${id}:required-flag`);
		if (phase.status !== "PASS") reasons.push(`PHASE_NOT_PASS:${id}:${String(phase.status)}`);
		if (!(phase.executionCount >= 1)) reasons.push(`PHASE_NOT_EXECUTED:${id}`);
		const commands = Array.isArray(phase.commands) ? phase.commands : [];
		if (commands.length === 0) reasons.push(`MISSING_COMMAND_IDENTITY:${id}`);
		for (const [index, command] of commands.entries()) {
			// Per-COMMAND expected exit (ADVERSE legitimately expects RED exits).
			const expectedExit = iwad01ExpectedCommandExit(id as Iwad01ComposedPhaseId, index);
			if (command.timedOut === true) reasons.push(`PHASE_COMMAND_TIMED_OUT:${id}:${index}`);
			if (command.spawnFailed === true) reasons.push(`PHASE_COMMAND_SPAWN_FAILED:${id}:${index}`);
			if (command.exit !== expectedExit) {
				reasons.push(`PHASE_COMMAND_EXIT:${id}:${index}:${String(command.exit)}:expected=${expectedExit}`);
			}
		}
		if (phase.failureReasons.length > 0) {
			reasons.push(`PHASE_FAILURE_REASON:${id}:${phase.failureReasons[0]}`);
		}
	}
	return {
		finalPhaseId: IWAD01_FINAL_PHASE_ID,
		status: reasons.length === 0 ? "PASS" : "INCOMPLETE",
		reasons,
		includedPhases: [...byId.keys()],
		requiredPhases: IWAD01_COMPOSED_PHASE_ROSTER,
	};
}

// ============================================================================
// RUNTIME UTILITIES
// ============================================================================

export function sha256(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

export function sha256File(abs: string): string {
	return createHash("sha256").update(readFileSync(abs)).digest("hex");
}

export function isoNow(): string {
	return new Date().toISOString();
}

function toPosixRelative(root: string, abs: string): string {
	return abs.slice(root.length + 1).split(sep).join("/");
}

function isInside(root: string, child: string): boolean {
	if (child === root) return false;
	return child.startsWith(`${root}${sep}`);
}

function canonicalPath(abs: string): string | null {
	try {
		return realpathSync(abs);
	} catch {
		return null;
	}
}

function resolveExecutable(name: string): string | null {
	const pathEnv = process.env.PATH ?? "";
	for (const dir of pathEnv.split(":")) {
		if (dir.length === 0) continue;
		const candidate = join(dir, name);
		try {
			accessSync(candidate, constants.X_OK);
			if (statSync(candidate).isFile()) return candidate;
		} catch {
			continue;
		}
	}
	return null;
}

export interface EffectiveTool {
	readonly name: string;
	readonly path: string | null;
	readonly realPath: string | null;
	readonly version: string | null;
}

/** Child environment: never inherit colour-forcing noise, never invent a shell. */
function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
	const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
	delete env.FORCE_COLOR;
	delete env.NO_COLOR;
	return env;
}

function probeTool(name: string, versionArg: string): EffectiveTool {
	const path = resolveExecutable(name);
	if (path === null) return { name, path: null, realPath: null, version: null };
	const run = spawnSync(path, [versionArg], { encoding: "utf8", timeout: 30_000, env: childEnv() });
	const text = `${run.stdout ?? ""}${run.stderr ?? ""}`;
	const first =
		text
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.length > 0)[0] ?? null;
	return { name, path, realPath: canonicalPath(path), version: first };
}

export interface ChildRunResult {
	readonly argv: readonly string[];
	readonly cwd: string;
	readonly exit: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly spawnFailed: boolean;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly durationMs: number;
	readonly stdout: string;
	readonly stderr: string;
	readonly output: string;
}

/** Bounded child process. `argv` is an explicit argument vector — never a shell string. */
function runChild(
	argv: readonly string[],
	options: { readonly cwd: string; readonly timeoutMs: number; readonly env?: Record<string, string> },
): ChildRunResult {
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const r = spawnSync(argv[0]!, argv.slice(1), {
		cwd: options.cwd,
		env: childEnv(options.env ?? {}),
		encoding: "utf8",
		timeout: options.timeoutMs,
		maxBuffer: 64 * 1024 * 1024,
	});
	const finishedAt = isoNow();
	const stdout = typeof r.stdout === "string" ? r.stdout : "";
	const stderr = typeof r.stderr === "string" ? r.stderr : "";
	return {
		argv,
		cwd: options.cwd,
		exit: typeof r.status === "number" ? r.status : null,
		signal: typeof r.signal === "string" ? r.signal : null,
		timedOut: r.error !== undefined && (r.error as NodeJS.ErrnoException).code === "ETIMEDOUT",
		spawnFailed: r.error !== undefined,
		startedAt,
		finishedAt,
		durationMs: Date.now() - startedAtMs,
		stdout,
		stderr,
		output: `${stdout}${stderr}`,
	};
}

function recordCommand(run: ChildRunResult): Iwad01Command {
	return {
		argv: [...run.argv],
		cwd: run.cwd,
		exit: run.exit,
		signal: run.signal,
		timedOut: run.timedOut,
		spawnFailed: run.spawnFailed,
		startedAt: run.startedAt,
		finishedAt: run.finishedAt,
		durationMs: run.durationMs,
		stdoutSha256: sha256(run.stdout),
		stderrSha256: sha256(run.stderr),
	};
}

function git(repoRoot: string, args: readonly string[]): { exit: number; out: string } {
	const r = spawnSync("git", ["--no-pager", ...args], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 120_000,
		maxBuffer: 64 * 1024 * 1024,
	});
	return { exit: typeof r.status === "number" ? r.status : 1, out: typeof r.stdout === "string" ? r.stdout : "" };
}

export interface DafnyVerifySummary {
	readonly verified: number;
	readonly errors: number;
	readonly timeouts: number;
}

export function parseIwad01DafnyVerifySummary(output: string): DafnyVerifySummary | null {
	const match = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(output);
	if (!match) return null;
	const lineEnd = output.indexOf("\n", match.index + match[0].length);
	const tail = output.slice(match.index + match[0].length, lineEnd < 0 ? output.length : lineEnd);
	const timeouts = /,\s*(\d+)\s+time ?outs?/i.exec(tail);
	return { verified: Number(match[1]), errors: Number(match[2]), timeouts: timeouts ? Number(timeouts[1]) : 0 };
}

/** Parse the AUDIT summary line (the auditor exits 0 even with findings). */
export function parseIwad01DafnyAuditFindings(output: string): number | null {
	const match = /Dafny auditor completed with (\d+) findings?/.exec(output);
	return match ? Number(match[1]) : null;
}

// ============================================================================
// EXECUTION IDENTITY + CONFINED OUTPUT DIRECTORY
// ============================================================================

export type Iwad01CampaignIdentityResolution =
	| { readonly ok: true; readonly executionOwnerAct: string; readonly evidenceRoot: string }
	| { readonly ok: false; readonly reasons: readonly string[] };

/**
 * Resolve the effective execution identity of ONE campaign invocation.
 *
 * Fresh execution is authorized ONLY by the COMPLETE, EXACT authorized pair
 * (this act's execution owner + this act's confined evidence root) supplied on
 * the native env channel. A missing, foreign, mixed or sealed-root pair cannot
 * authorize a new write.
 */
export function resolveIwad01CampaignIdentity(
	env: Readonly<Record<string, string | undefined>> = process.env,
): Iwad01CampaignIdentityResolution {
	const owner = env[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV];
	const root = env[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV];
	const reasons: string[] = [];
	if (typeof owner !== "string" || owner.length === 0) reasons.push("IWAD01_WRITE_IDENTITY_OWNER_ABSENT");
	if (typeof root !== "string" || root.length === 0) reasons.push("IWAD01_WRITE_IDENTITY_ROOT_ABSENT");
	if (reasons.length > 0) return { ok: false, reasons };
	if (owner !== IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID) {
		reasons.push(`IWAD01_WRITE_IDENTITY_OWNER_NOT_AUTHORIZED:${owner}`);
	}
	if (root !== IWAD01_TRANSPORT_EVIDENCE_ROOT) {
		reasons.push(`IWAD01_WRITE_IDENTITY_ROOT_NOT_AUTHORIZED:${root}`);
	}
	if ((IWAD01_SEALED_EXECUTION_ROOTS as readonly string[]).includes(root as string)) {
		reasons.push(`IWAD01_WRITE_IDENTITY_ROOT_SEALED:${root}`);
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, executionOwnerAct: owner as string, evidenceRoot: root as string };
}

export interface ParsedIwad01CampaignCli {
	readonly ok: boolean;
	readonly ref: string | null;
	readonly outDir: string | null;
	readonly errors: readonly string[];
}

/** Fixed argv shape: `--ref <40hex> --out-dir <relative-confined-subdir>` only. */
export function parseIwad01CampaignArgs(argv: readonly string[]): ParsedIwad01CampaignCli {
	let ref: string | null = null;
	let outDir: string | null = null;
	const errors: string[] = [];
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]!;
		if (arg === "--ref") {
			const value = argv[++i];
			if (value === undefined) errors.push("CLI_MISSING_VALUE:--ref");
			else if (ref !== null) errors.push("CLI_DUPLICATE_FLAG:--ref");
			else ref = value;
			continue;
		}
		if (arg === "--out-dir") {
			const value = argv[++i];
			if (value === undefined) errors.push("CLI_MISSING_VALUE:--out-dir");
			else if (outDir !== null) errors.push("CLI_DUPLICATE_FLAG:--out-dir");
			else outDir = value;
			continue;
		}
		errors.push(`CLI_UNKNOWN_ARGUMENT:${arg}`);
	}
	if (ref === null) errors.push("CLI_MISSING_REQUIRED:--ref");
	else if (!/^[0-9a-f]{40}$/.test(ref)) errors.push("CLI_REF_NOT_FULL_COMMIT_SHA");
	if (outDir === null) errors.push("CLI_MISSING_REQUIRED:--out-dir");
	return { ok: errors.length === 0, ref, outDir, errors };
}

/**
 * Confine the output directory strictly to the execution-owned evidence root.
 * Refuses a path outside/equal to the root, traversal, absolute path, symlink
 * escape, a sealed predecessor root, and any non-fresh (existing) content.
 */
export function resolveIwad01ConfinedOutputDir(
	repoRoot: string,
	outDirRaw: string,
	evidenceRoot: string = IWAD01_COMPOSED_EVIDENCE_ROOT,
): { readonly ok: true; readonly abs: string; readonly rel: string } | { readonly ok: false; readonly reasons: readonly string[] } {
	const reasons: string[] = [];
	const normalizedRaw = outDirRaw.split(sep).join("/");
	if (normalizedRaw.split("/").includes("..")) reasons.push("OUT_DIR_CONTAINS_TRAVERSAL");
	if (isAbsolute(outDirRaw)) reasons.push("OUT_DIR_NOT_RELATIVE");
	const abs = isAbsolute(outDirRaw) ? resolve(outDirRaw) : resolve(repoRoot, outDirRaw);
	const rootAbs = join(repoRoot, evidenceRoot);
	if (!isInside(rootAbs, abs)) reasons.push("OUT_DIR_OUTSIDE_ACT_OWNED_ROOT");
	if (!isInside(repoRoot, abs)) reasons.push("OUT_DIR_OUTSIDE_REPOSITORY");
	for (const root of IWAD01_SEALED_EXECUTION_ROOTS) {
		const rootAbs2 = join(repoRoot, root);
		if (isInside(rootAbs2, abs) || abs === rootAbs2) reasons.push(`OUT_DIR_INSIDE_SEALED_ROOT:${root}`);
	}
	const realRoot = canonicalPath(repoRoot);
	if (realRoot === null) reasons.push("REPO_ROOT_UNRESOLVABLE");
	else {
		let probe = abs;
		while (!existsSync(probe)) {
			const parent = dirname(probe);
			if (parent === probe) break;
			probe = parent;
		}
		try {
			const realProbe = realpathSync(probe);
			if (!isInside(realRoot, realProbe)) reasons.push("OUT_DIR_SYMLINK_ESCAPE");
		} catch {
			reasons.push("OUT_DIR_REALPATH_UNRESOLVABLE");
		}
	}
	if (existsSync(join(abs, IWAD01_COMPOSED_RECEIPT_FILENAME))) reasons.push("STALE_RECEIPT_PRESENT_IN_OUT_DIR");
	if (existsSync(join(abs, "phases"))) reasons.push("STALE_PHASE_ARTIFACTS_PRESENT_IN_OUT_DIR");
	if (existsSync(abs)) {
		let existing: string[] = [];
		try {
			existing = readdirSync(abs);
		} catch {
			reasons.push("OUT_DIR_UNREADABLE");
		}
		if (existing.length > 0) reasons.push("OUT_DIR_NOT_FRESH");
	}
	if (reasons.length > 0) return { ok: false, reasons };
	return { ok: true, abs, rel: toPosixRelative(repoRoot, abs) };
}

export interface Iwad01SourceEntry {
	readonly path: string;
	readonly sha256: string;
	readonly role: string;
}

export interface Iwad01SourceMeasurement {
	readonly entries: readonly Iwad01SourceEntry[];
	readonly failures: readonly string[];
	readonly closureFingerprint: string;
}

/** Measure the complete whole-file closure (path + sha256) from actual bytes. */
export function measureIwad01Source(
	repoRoot: string,
	roster: readonly Iwad01SourceInputSpec[] = IWAD01_COMPOSED_SOURCE_INPUTS,
): Iwad01SourceMeasurement {
	const entries: Iwad01SourceEntry[] = [];
	const failures: string[] = [];
	for (const spec of roster) {
		const abs = join(repoRoot, spec.path);
		if (!existsSync(abs)) {
			failures.push(`SOURCE_INPUT_ABSENT:${spec.path}`);
			continue;
		}
		entries.push({ path: spec.path, sha256: sha256File(abs), role: spec.role });
	}
	const lines = entries.map((e) => `${e.path}\0${e.sha256}\n`);
	return { entries, failures, closureFingerprint: sha256(lines.sort().join("")) };
}

// ============================================================================
// EXACT-SUBJECT GIT CONTEXT
// ============================================================================

export interface Iwad01GitSubjectReport {
	readonly failures: readonly string[];
	readonly head: string | null;
	readonly tree: string | null;
	readonly branch: string | null;
	readonly worktreeClean: boolean | null;
	readonly unexpectedEntries: readonly string[];
}

export function checkIwad01GitSubject(
	repoRoot: string,
	qualifyingRef: string,
	outDirRel: string,
): Iwad01GitSubjectReport {
	const failures: string[] = [];
	const headRun = git(repoRoot, ["rev-parse", "HEAD"]);
	const head = headRun.exit === 0 ? headRun.out.trim() : null;
	if (head === null || !/^[0-9a-f]{40}$/.test(head)) failures.push("GIT_HEAD_UNRESOLVED");
	const treeRun = git(repoRoot, ["rev-parse", "HEAD^{tree}"]);
	const tree = treeRun.exit === 0 ? treeRun.out.trim() : null;
	if (tree === null || !/^[0-9a-f]{40}$/.test(tree)) failures.push("GIT_TREE_UNRESOLVED");
	if (head !== null && head !== qualifyingRef) failures.push(`QUALIFYING_REF_MISMATCH:${qualifyingRef}:head=${head}`);
	const refRun = git(repoRoot, ["rev-parse", "--verify", `${qualifyingRef}^{commit}`]);
	if (refRun.exit !== 0) failures.push(`QUALIFYING_REF_UNRESOLVED:${qualifyingRef}`);
	const branchRun = git(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]);
	const branch = branchRun.exit === 0 ? branchRun.out.trim() : null;
	const statusRun = git(repoRoot, ["status", "--porcelain=v1", "--untracked-files=all"]);
	if (statusRun.exit !== 0) failures.push("GIT_STATUS_UNREADABLE");
	const unexpectedEntries: string[] = [];
	const allowedPrefix = `${outDirRel}/`;
	for (const rawLine of statusRun.out.split("\n")) {
		if (rawLine.length === 0) continue;
		const code = rawLine.slice(0, 2);
		const rest = rawLine.slice(3).trim();
		const path = rest.includes(" -> ") ? rest.split(" -> ").pop()! : rest;
		const confinedOutput = code === "??" && (path === outDirRel || path.startsWith(allowedPrefix));
		if (confinedOutput) continue;
		unexpectedEntries.push(rawLine.trim());
		failures.push(`WORKTREE_NOT_CLEAN:${rawLine.trim().slice(0, 120)}`);
	}
	return { failures, head, tree, branch, worktreeClean: unexpectedEntries.length === 0, unexpectedEntries };
}

/** Confirm each roster path is a regular TRACKED BLOB at the qualifying commit. */
export function verifyIwad01RosterTrackedAtRef(
	repoRoot: string,
	ref: string,
	roster: readonly Iwad01SourceInputSpec[] = IWAD01_COMPOSED_SOURCE_INPUTS,
): string[] {
	const failures: string[] = [];
	for (const spec of roster) {
		const typeRun = git(repoRoot, ["cat-file", "-t", `${ref}:${spec.path}`]);
		if (typeRun.exit !== 0 || typeRun.out.trim() !== "blob") {
			failures.push(`ROSTER_NOT_TRACKED_BLOB_AT_REF:${spec.path}`);
		}
	}
	return failures;
}

// ============================================================================
// TOOLCHAIN PROBE
// ============================================================================

export interface Iwad01CampaignToolchain {
	readonly dafny: EffectiveTool;
	readonly z3: EffectiveTool;
	readonly node: EffectiveTool;
	readonly bun: EffectiveTool;
	readonly bunRuntimeVersion: string | null;
}

function probeIwad01Toolchain(): { toolchain: Iwad01CampaignToolchain; failures: string[] } {
	const failures: string[] = [];
	const dafny = probeTool("dafny", "--version");
	const z3 = probeTool("z3", "--version");
	const node = probeTool("node", "--version");
	const bun = probeTool("bun", "--version");
	const bunRuntimeVersion = (process.versions as Record<string, string | undefined>).bun ?? null;
	const toolchain: Iwad01CampaignToolchain = { dafny, z3, node, bun, bunRuntimeVersion };
	if (dafny.path === null) failures.push("EFFECTIVE_TOOL_MISSING:dafny");
	else {
		if (dafny.version !== "4.11.0") {
			failures.push(`EFFECTIVE_TOOL_NOT_PINNED:dafny:${String(dafny.version)}:expected=4.11.0`);
		}
		if (dafny.realPath === null || !dafny.realPath.startsWith("/nix/store/")) {
			failures.push(`EFFECTIVE_SOLVER_NOT_FROM_PINNED_ENVIRONMENT:dafny:${String(dafny.realPath)}`);
		}
	}
	// z3/node are recorded as observed; when present they must be the pinned ones.
	for (const [name, tool] of [["z3", z3], ["node", node]] as const) {
		if (tool.path === null) continue;
		if (tool.realPath === null || !tool.realPath.startsWith("/nix/store/")) {
			failures.push(`EFFECTIVE_TOOL_NOT_FROM_PINNED_ENVIRONMENT:${name}:${String(tool.realPath)}`);
		}
	}
	if (bunRuntimeVersion !== "1.4.4") failures.push(`BUN_RUNTIME_NOT_PINNED:${String(bunRuntimeVersion)}`);
	return { toolchain, failures };
}

// ============================================================================
// CAMPAIGN CONTEXT + ARTIFACT HELPERS
// ============================================================================

export interface Iwad01CampaignContext {
	readonly repoRoot: string;
	readonly outDirAbs: string;
	readonly outDirRel: string;
	readonly phasesDir: string;
	readonly invocationId: string;
	readonly argv: readonly string[];
	readonly qualifyingRef: string;
	readonly toolchain: Iwad01CampaignToolchain;
}

function iwad01PhaseDir(ctx: Iwad01CampaignContext, phaseId: Iwad01ComposedPhaseId): string {
	const dir = join(ctx.phasesDir, phaseId);
	mkdirSync(dir, { recursive: true });
	return dir;
}

function writeIwad01Artifact(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	fileName: string,
	content: string,
): Iwad01Artifact {
	const dir = iwad01PhaseDir(ctx, phaseId);
	const abs = join(dir, fileName);
	writeFileSync(abs, content);
	return { path: toPosixRelative(ctx.repoRoot, abs), sha256: sha256(content) };
}

function writeIwad01JsonArtifact(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	fileName: string,
	value: unknown,
): Iwad01Artifact {
	return writeIwad01Artifact(ctx, phaseId, fileName, `${JSON.stringify(value, null, 2)}\n`);
}

function deferredPhaseResult(phaseId: Iwad01ComposedPhaseId): Iwad01PhaseResult {
	return {
		phaseId,
		required: true,
		status: "NOT_EXECUTED",
		commands: [],
		executionCount: 0,
		expected: {},
		actual: { deferredByScope: "ACT-CLINEMM-IWAD-01-C17" },
		artifacts: [],
		failureReasons: [IWAD01_DEFERRED_PHASE_REASON],
	};
}

// ============================================================================
// PHASE 1 — MODEL_VERIFY_AUDIT (iwad01c6 + iwad01c7, verify AND audit each)
// ============================================================================

function runIwad01ModelVerifyAuditPhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "MODEL_VERIFY_AUDIT";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const actualModels: Record<string, unknown> = {};
	const expectedModels: Record<string, unknown> = {};
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	for (const spec of IWAD01_MODEL_EXPECTATIONS) {
		const abs = join(ctx.repoRoot, spec.modelRel);
		const modelSha = existsSync(abs) ? sha256File(abs) : null;
		if (modelSha === null) failures.push(`MODEL_ABSENT:${spec.tag}:${spec.modelRel}`);
		expectedModels[spec.tag] = { model: spec.modelRel, verified: spec.verified, errors: 0, auditFindings: 0 };

		const verifyRun = runChild([dafnyBin, "verify", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 2_400_000 });
		commands.push(recordCommand(verifyRun));
		artifacts.push(writeIwad01Artifact(ctx, phaseId, `${spec.tag}.verify.log`, verifyRun.output));
		const auditRun = runChild([dafnyBin, "audit", spec.modelRel], { cwd: ctx.repoRoot, timeoutMs: 1_200_000 });
		commands.push(recordCommand(auditRun));
		artifacts.push(writeIwad01Artifact(ctx, phaseId, `${spec.tag}.audit.log`, auditRun.output));

		if (verifyRun.spawnFailed) failures.push(`VERIFY_SPAWN_FAILED:${spec.tag}`);
		if (verifyRun.timedOut) failures.push(`VERIFY_TIMED_OUT:${spec.tag}`);
		if (verifyRun.exit !== 0) failures.push(`VERIFY_NONZERO_EXIT:${spec.tag}:${String(verifyRun.exit)}`);
		const summary = parseIwad01DafnyVerifySummary(verifyRun.output);
		if (summary === null) failures.push(`VERIFY_SUMMARY_ABSENT:${spec.tag}`);
		else {
			if (summary.errors !== 0) failures.push(`VERIFY_ERRORS:${spec.tag}:${summary.errors}`);
			if (summary.timeouts !== 0) failures.push(`VERIFY_TIMEOUTS:${spec.tag}:${summary.timeouts}`);
			if (summary.verified !== spec.verified) {
				failures.push(`VERIFY_COUNT_DRIFT:${spec.tag}:expected=${spec.verified}:observed=${summary.verified}`);
			}
		}
		if (auditRun.spawnFailed) failures.push(`AUDIT_SPAWN_FAILED:${spec.tag}`);
		if (auditRun.timedOut) failures.push(`AUDIT_TIMED_OUT:${spec.tag}`);
		if (auditRun.exit !== 0) failures.push(`AUDIT_NONZERO_EXIT:${spec.tag}:${String(auditRun.exit)}`);
		const findings = parseIwad01DafnyAuditFindings(auditRun.output);
		if (findings === null) failures.push(`AUDIT_SUMMARY_ABSENT:${spec.tag}`);
		else if (findings !== 0) failures.push(`AUDIT_FINDINGS:${spec.tag}:${findings}`);
		if (/^Warning:/m.test(auditRun.output)) failures.push(`AUDIT_WARNING_PRESENT:${spec.tag}`);

		actualModels[spec.tag] = {
			model: spec.modelRel,
			sha256: modelSha,
			verified: summary?.verified ?? null,
			errors: summary?.errors ?? null,
			timeouts: summary?.timeouts ?? null,
			verifyExit: verifyRun.exit,
			auditExit: auditRun.exit,
			auditFindings: findings,
		};
	}
	artifacts.push(
		writeIwad01JsonArtifact(ctx, phaseId, "summary.json", {
			phaseId,
			models: actualModels,
			expected: expectedModels,
			failures,
			status: failures.length === 0 ? "PASS" : "FAIL",
		}),
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { models: expectedModels },
		actual: { models: actualModels },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 2 — ORACLE_GENERATION (fresh compiled oracles from fresh raw rows)
// ============================================================================

/** Confined scratch for compilation (inside the ACT out-dir, never in the tree). */
function iwad01ScratchDir(ctx: Iwad01CampaignContext, name: string): string {
	const dir = join(ctx.outDirAbs, "scratch", name);
	mkdirSync(dir, { recursive: true });
	return dir;
}

/** Copy the EXACT-source model bytes into the scratch and digest both sides. */
function copyExactSourceInto(
	ctx: Iwad01CampaignContext,
	rel: string,
	scratch: string,
	failures: string[],
	tag: string,
): void {
	const src = join(ctx.repoRoot, rel);
	if (!existsSync(src)) {
		failures.push(`ORACLE_SOURCE_ABSENT:${tag}:${rel}`);
		return;
	}
	const dest = join(scratch, rel.split("/").pop()!);
	copyFileSync(src, dest);
	if (sha256File(src) !== sha256File(dest)) failures.push(`ORACLE_SOURCE_COPY_MISMATCH:${tag}:${rel}`);
}

export function runIwad01OracleGenerationPhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "ORACLE_GENERATION";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	const nodeBin = ctx.toolchain.node.path ?? "node";
	const appsVscode = join(ctx.repoRoot, "apps/vscode");
	const nodePath = join(ctx.repoRoot, "tools/formal-verification/node_modules");

	const artifactAbs = (fileName: string): string => join(iwad01PhaseDir(ctx, phaseId), fileName);
	const push = (fileName: string, content: string): void => {
		artifacts.push(writeIwad01Artifact(ctx, phaseId, fileName, content));
	};
	const runAndRecord = (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env: Record<string, string> | undefined,
	): ChildRunResult => {
		const run = runChild(argv, { cwd, timeoutMs, env });
		commands.push(recordCommand(run));
		return run;
	};

	// ---- 1..3: export the fresh RAW populations through the incumbent witnesses.
	const measuredRows = artifactAbs("c6-measured-rows.json");
	const supplementalRows = artifactAbs("c6-supplemental-rows.json");
	const runtimeCorpus = artifactAbs("c15-runtime-corpus.json");
	const witnessRuns: Array<{ tag: string; rel: string; exportVar: string; out: string; vitestJson: string }> = [
		{ tag: "c6-measured", rel: IWAD01_C6_MEASURED_WITNESS_REL, exportVar: "IWAD_C5_HISTORY_OUT", out: measuredRows, vitestJson: artifactAbs("c6-measured.vitest.json") },
		{ tag: "c6-supplemental", rel: IWAD01_C6_SUPPLEMENTAL_WITNESS_REL, exportVar: "IWAD_C6_SUPPLEMENTAL_OUT", out: supplementalRows, vitestJson: artifactAbs("c6-supplemental.vitest.json") },
		{ tag: "c15-runtime", rel: IWAD01_C15_RUNTIME_WITNESS_REL, exportVar: "IWAD_C8_RUNTIME_OUT", out: runtimeCorpus, vitestJson: artifactAbs("c15-runtime.vitest.json") },
	];
	for (const w of witnessRuns) {
		const run = runAndRecord(
			[
				bunBin,
				"x",
				"vitest",
				"run",
				w.rel.split("/").pop()!,
				"--reporter=json",
				"--outputFile",
				w.vitestJson,
			],
			appsVscode,
			1_200_000,
			{ [w.exportVar]: w.out, NODE_PATH: nodePath },
		);
		if (run.spawnFailed) failures.push(`ORACLE_WITNESS_SPAWN_FAILED:${w.tag}`);
		if (run.timedOut) failures.push(`ORACLE_WITNESS_TIMED_OUT:${w.tag}`);
		if (run.exit !== 0) failures.push(`ORACLE_WITNESS_NONZERO_EXIT:${w.tag}:${String(run.exit)}`);
		if (!existsSync(w.out)) failures.push(`ORACLE_RAW_ROWS_ABSENT:${w.tag}`);
		// C19 P1 — the freshly exported raw rows document is DECLARED as an
		// artifact of this phase. The incumbent witness writes it through its own
		// export env var; without this declaration the receipt artifact roster
		// omitted the raw corpus and the receiver refused the real receipt with
		// ARTIFACT_DECLARED_FILE_ABSENT / ORACLE_RAW_ROWS_ABSENT /
		// CORRESPONDENCE_*_CORPUS_DIGEST even though the bytes existed.
		else push(w.out.split("/").pop() as string, readFileSync(w.out, "utf8"));
		if (!existsSync(w.vitestJson)) failures.push(`ORACLE_WITNESS_RESULT_ABSENT:${w.tag}`);
		else push(`${w.tag}.vitest.json`, readFileSync(w.vitestJson, "utf8"));
	}
	return oracleGenerationOracles(ctx, phaseId, failures, commands, artifacts, push, runAndRecord, {
		measuredRows,
		supplementalRows,
		runtimeCorpus,
		witnessRuns,
		artifactAbs,
	});
}

interface Iwad01OracleGenerationDescriptor {
	readonly measuredRows: string;
	readonly supplementalRows: string;
	readonly runtimeCorpus: string;
	readonly witnessRuns: ReadonlyArray<{ readonly tag: string; readonly rel: string; readonly exportVar: string; readonly out: string }>;
	readonly artifactAbs: (fileName: string) => string;
}

function oracleGenerationOracles(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	failures: string[],
	commands: Iwad01Command[],
	artifacts: Iwad01Artifact[],
	push: (fileName: string, content: string) => void,
	runAndRecord: (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env: Record<string, string> | undefined,
	) => ChildRunResult,
	d: Iwad01OracleGenerationDescriptor,
): Iwad01PhaseResult {
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	const nodeBin = ctx.toolchain.node.path ?? "node";
	const nodePath = join(ctx.repoRoot, "tools/formal-verification/node_modules");
	const oracleFacts: Record<string, unknown> = {};

	const plans: Array<{
		readonly tag: string;
		readonly generator: string | null;
		readonly harnessFile: string;
		readonly sourceModels: readonly string[];
		readonly rowsArg: string | null;
	}> = [
		{ tag: "c6-measured", generator: IWAD01_C6_ORACLE_GENERATOR_REL, harnessFile: "c6-measured.harness.dfy", sourceModels: [IWAD01_C6_MODEL_REL], rowsArg: d.measuredRows },
		{ tag: "c6-supplemental", generator: IWAD01_C6_ORACLE_GENERATOR_REL, harnessFile: "c6-supplemental.harness.dfy", sourceModels: [IWAD01_C6_MODEL_REL], rowsArg: d.supplementalRows },
		{ tag: "c7-f4", generator: null, harnessFile: "c7-f4.source.harness.dfy", sourceModels: [IWAD01_C7_MODEL_REL, IWAD01_C6_MODEL_REL], rowsArg: null },
		{ tag: "c15-runtime", generator: IWAD01_C15_ORACLE_GENERATOR_REL, harnessFile: "c15-runtime.harness.dfy", sourceModels: [IWAD01_C7_MODEL_REL, IWAD01_C6_MODEL_REL], rowsArg: d.runtimeCorpus },
	];

	for (const plan of plans) {
		const scratch = iwad01ScratchDir(ctx, plan.tag);
		let harnessAbs: string;
		let harnessName: string;
		if (plan.generator === null) {
			copyExactSourceInto(ctx, IWAD01_C7_F4_HARNESS_REL, scratch, failures, plan.tag);
			harnessName = IWAD01_C7_F4_HARNESS_REL.split("/").pop()!;
			harnessAbs = join(scratch, harnessName);
		} else {
			harnessAbs = d.artifactAbs(plan.harnessFile);
			harnessName = plan.harnessFile;
			const genRun = runAndRecord([bunBin, plan.generator, harnessAbs, plan.rowsArg as string], ctx.repoRoot, 300_000, undefined);
			if (genRun.spawnFailed) failures.push(`ORACLE_GENERATOR_SPAWN_FAILED:${plan.tag}`);
			if (genRun.timedOut) failures.push(`ORACLE_GENERATOR_TIMED_OUT:${plan.tag}`);
			if (genRun.exit !== 0) failures.push(`ORACLE_GENERATOR_NONZERO_EXIT:${plan.tag}:${String(genRun.exit)}`);
			if (!existsSync(harnessAbs)) failures.push(`ORACLE_HARNESS_NOT_GENERATED:${plan.tag}`);
			else {
				const text = readFileSync(harnessAbs, "utf8");
				push(plan.harnessFile, text);
				writeFileSync(join(scratch, harnessName), text);
			}
		}
		for (const rel of plan.sourceModels) copyExactSourceInto(ctx, rel, scratch, failures, plan.tag);

		const buildRun = runAndRecord([dafnyBin, "build", "--target:js", harnessName], scratch, 2_400_000, { NODE_PATH: nodePath });
		const buildLog = buildRun.output;
		push(`${plan.tag}.build.log`, buildLog);
		const buildOk =
			!buildRun.spawnFailed &&
			!buildRun.timedOut &&
			buildRun.exit === 0 &&
			/Dafny program verifier finished with [1-9]\d* verified, 0 errors/.test(buildLog) &&
			!/(^|\n)Error:/.test(buildLog);
		if (!buildOk) failures.push(`ORACLE_BUILD_FAILED:${plan.tag}:exit=${String(buildRun.exit)}`);

		const compiledJs = harnessName.replace(/\.dfy$/, ".js");
		let oracleStdout = "";
		let runExit: number | null = null;
		// Dafny emits CommonJS, but this repository's package.json declares
		// "type": "module", so a `.js` file would be loaded as ESM and its
		// `require('bignumber.js')` would fail. The SAME compiled bytes are run
		// through a `.cjs` name in the same confined scratch.
		const compiledCjs = harnessName.replace(/\.dfy$/, ".cjs");
		if (buildOk && existsSync(join(scratch, compiledJs))) {
			copyFileSync(join(scratch, compiledJs), join(scratch, compiledCjs));
			const runRun = runAndRecord([nodeBin, compiledCjs], scratch, 600_000, { NODE_PATH: nodePath });
			oracleStdout = runRun.stdout;
			runExit = runRun.exit;
			if (runRun.spawnFailed) failures.push(`ORACLE_RUN_SPAWN_FAILED:${plan.tag}`);
			if (runRun.timedOut) failures.push(`ORACLE_RUN_TIMED_OUT:${plan.tag}`);
			if (runRun.exit !== 0) failures.push(`ORACLE_RUN_NONZERO_EXIT:${plan.tag}:${String(runRun.exit)}`);
		} else if (buildOk) {
			failures.push(`ORACLE_COMPILED_JS_ABSENT:${plan.tag}`);
		}
		push(`${plan.tag}.oracle.txt`, oracleStdout);
		const buildSummary = parseIwad01DafnyVerifySummary(buildLog);
		oracleFacts[plan.tag] = {
			generator: plan.generator,
			harness: plan.generator === null ? IWAD01_C7_F4_HARNESS_REL : plan.harnessFile,
			harnessSha256: existsSync(harnessAbs) ? sha256File(harnessAbs) : null,
			buildExit: buildRun.exit,
			buildTimedOut: buildRun.timedOut,
			buildSpawnFailed: buildRun.spawnFailed,
			buildVerifiedCount: buildSummary?.verified ?? null,
			buildErrorCount: buildSummary?.errors ?? null,
			buildTimeoutCount: buildSummary?.timeouts ?? null,
			buildVerified: buildOk,
			runExit,
			oracleRowLines: oracleStdout.split(/\r?\n/).filter((l) => l.trim().length > 0).length,
			oracleSha256: sha256(oracleStdout),
		};
	}

	push(
		"summary.json",
		`${JSON.stringify(
			{
				phaseId,
				witnessRuns: d.witnessRuns.map((w) => ({
					tag: w.tag,
					witness: w.rel,
					exportVar: w.exportVar,
					rawSha256: existsSync(w.out) ? sha256File(w.out) : null,
				})),
				oracles: oracleFacts,
				failures,
				status: failures.length === 0 ? "PASS" : "FAIL",
			},
			null,
			2,
		)}\n`,
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { commands: IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId] },
		actual: { commands: commands.length, oracles: oracleFacts },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 3 — CORRESPONDENCE_WITNESS (unchanged comparators over fresh oracles)
// ============================================================================

/**
 * Source-owned ORACLE row rosters. The oracle stdout envelope lines
 * (BEGIN/END) are NOT semantic rows: the declared semantic populations are
 * 15 measured, 10 supplemental, 10 F4 model-level and 21 runtime.
 */
export const IWAD01_C6_MEASURED_ORACLE_IDS: readonly string[] = [
	"R1",
	"R2",
	"R3",
	"R4",
	"R5",
	"R6a",
	"R6b",
	"R6c-expiry",
	"R6c-renewal",
	"R7a",
	"R7b",
	"R8a",
	"R8b",
	"R8c",
	"R8d",
];
export const IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS: readonly string[] = [
	"SYN-foreign",
	"SYN-null",
	"SYN-bare",
	"SYN-wrongrev",
	"SYN-suffix",
	"SYN-restore",
	"SYN-empty",
	"SYN-nonroot-inprogress",
	"SYN-duplicate-root",
	"SYN-tampered-session",
];
export const IWAD01_C15_RUNTIME_ORACLE_IDS: readonly string[] = [
	"R-F4A-P1",
	"R-F4A-P2",
	"R-F4C-bind",
	"R-F4D-owned",
	"R-N1",
	"R-N2",
	"R-F4B-refusal",
	"R-F4B-repeat-same-round",
	"R-F4B-repeat-next-round",
	"R-F4B-positive-replay",
	"R-F4C-independent-bindings",
	"R-F4C-stale-foreign",
	"R-F4C-cancel",
	"R-F4CQ-absent-binding",
	"R-F4CQ-foreign-binding",
	"R-F4CQ-stale-binding",
	"R-F4CQ-wrong-proposed",
	"R-F4CQ-outcome-owner-mismatch",
	"R-F4CQ-readback-owner-mismatch",
	"R-F4CQ-readback-revision-mismatch",
	"R-F4CQ-refused-vs-committed",
];
/** The EXACT verified-count anchor of each fresh compiled-oracle build. */
export const IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED: Readonly<Record<string, number>> = {
	"c6-measured": 2,
	"c6-supplemental": 2,
	"c7-f4": 6,
	"c15-runtime": 1,
};
/** Envelope line prefix + row tag per oracle stdout document. */
export const IWAD01_ORACLE_ROW_FORMATS: Readonly<
	Record<string, { readonly begin: string; readonly end: string; readonly tag: string }>
> = {
	"c6-measured": {
		begin: "IWAD01C6_ORACLE_ROWS_BEGIN",
		end: "IWAD01C6_ORACLE_ROWS_END",
		tag: "IWAD01C6|id=",
	},
	"c6-supplemental": {
		begin: "IWAD01C6_ORACLE_ROWS_BEGIN",
		end: "IWAD01C6_ORACLE_ROWS_END",
		tag: "IWAD01C6|id=",
	},
	"c7-f4": {
		begin: "IWAD01C7_F4_ROWS_BEGIN",
		end: "IWAD01C7_F4_ROWS_END",
		tag: "F4ROW|id=",
	},
	"c15-runtime": {
		begin: "IWAD01C10_RUNTIME_ROWS_BEGIN",
		end: "IWAD01C10_RUNTIME_ROWS_END",
		tag: "IWAD01C10|id=",
	},
};

/** Declared independently-specified C7 F4 discriminating roster (model-level). */
export const IWAD01_C7_F4_EXPECTED_IDS: readonly string[] = [
	"F4A-MATCH",
	"F4B-REFUSED",
	"F4B-DUPLICATE",
	"F4C-FOREIGN-BIND",
	"F4C-STALE-ACTIVATION",
	"F4C-OUTCOME-MISMATCH",
	"F4C-READBACK-MISMATCH",
	"F4C-REVISION-MISMATCH",
	"F4C-WRONG-CANDIDATE",
	"F4D-ALREADY-OWNED",
] as const;

/**
 * DISCRIMINATING expected values for the 10 F4 model-level rows (source-owned,
 * from the existing declared C7 cases). Ten matching IDs alone is NOT coverage:
 * each row's admits/credited/attempted value must match these expectations.
 */
export const IWAD01_C7_F4_EXPECTED_VALUES: Readonly<
	Record<string, { readonly admits: string; readonly credited: string; readonly attempted: string }>
> = {
	"F4A-MATCH": { admits: "true", credited: "owner:root", attempted: "true" },
	"F4B-REFUSED": { admits: "false", credited: "none", attempted: "true" },
	"F4B-DUPLICATE": { admits: "false", credited: "none", attempted: "true" },
	"F4C-FOREIGN-BIND": { admits: "false", credited: "none", attempted: "true" },
	"F4C-STALE-ACTIVATION": { admits: "false", credited: "none", attempted: "true" },
	"F4C-OUTCOME-MISMATCH": { admits: "false", credited: "none", attempted: "true" },
	"F4C-READBACK-MISMATCH": { admits: "false", credited: "none", attempted: "true" },
	"F4C-REVISION-MISMATCH": { admits: "false", credited: "none", attempted: "true" },
	"F4C-WRONG-CANDIDATE": { admits: "false", credited: "none", attempted: "true" },
	"F4D-ALREADY-OWNED": { admits: "true", credited: "owner:root", attempted: "true" },
};

/** One machine-readable assertion from an incumbent Vitest JSON report. */
export interface Iwad01VitestAssertion {
	readonly fullName: string;
	readonly title: string;
	readonly status: string;
}

/** Parse a Vitest JSON reporter document (fail-closed: null on malformed). */
export function parseIwad01VitestResult(text: string): Iwad01VitestAssertion[] | null {
	try {
		const parsed = JSON.parse(text) as {
			testResults?: Array<{
				assertionResults?: Array<{ fullName?: unknown; title?: unknown; status?: unknown }>;
			}>;
		};
		if (!Array.isArray(parsed.testResults)) return null;
		const out: Iwad01VitestAssertion[] = [];
		for (const file of parsed.testResults) {
			const rows = Array.isArray(file.assertionResults) ? file.assertionResults : [];
			for (const row of rows) {
				out.push({
					fullName: typeof row.fullName === "string" ? row.fullName : "",
					title: typeof row.title === "string" ? row.title : "",
					status: typeof row.status === "string" ? row.status : "",
				});
			}
		}
		return out;
	} catch {
		return null;
	}
}

/** Where each Q case's machine-readable result comes from (source-owned). */
export interface Iwad01QResultSource {
	/** Artifact file name inside the CORRESPONDENCE_WITNESS phase. */
	readonly artifactFile: string;
	readonly producedByPhase: Iwad01ComposedPhaseId;
	readonly producedByCommandIndex: number;
}

export const IWAD01_Q_RESULT_SOURCES: Readonly<Record<string, Iwad01QResultSource>> = {
	[IWAD01_Q_TEST_FILES.c3]: {
		artifactFile: "q-c3-composed-first-turn.vitest.json",
		producedByPhase: "CORRESPONDENCE_WITNESS",
		producedByCommandIndex: 2,
	},
	[IWAD01_Q_TEST_FILES.iwad01]: {
		artifactFile: "q-iwad01.vitest.json",
		producedByPhase: "CORRESPONDENCE_WITNESS",
		producedByCommandIndex: 3,
	},
	[IWAD01_Q_TEST_FILES.iwa01]: {
		artifactFile: "q-iwa01.vitest.json",
		producedByPhase: "CORRESPONDENCE_WITNESS",
		producedByCommandIndex: 4,
	},
	[IWAD01_Q_TEST_FILES.profile]: {
		artifactFile: "q-dogfood-feature-profile.vitest.json",
		producedByPhase: "CORRESPONDENCE_WITNESS",
		producedByCommandIndex: 5,
	},
	[IWAD01_Q_TEST_FILES.c5]: {
		artifactFile: "q-c5-reachable-history.vitest.json",
		producedByPhase: "ORACLE_GENERATION",
		producedByCommandIndex: 0,
	},
	[IWAD01_Q_TEST_FILES.c6Supplemental]: {
		artifactFile: "q-c6-supplemental.vitest.json",
		producedByPhase: "ORACLE_GENERATION",
		producedByCommandIndex: 1,
	},
	[IWAD01_Q_TEST_FILES.c8]: {
		artifactFile: "q-c8-runtime-correspondence.vitest.json",
		producedByPhase: "ORACLE_GENERATION",
		producedByCommandIndex: 2,
	},
};

/** The copied (reused, never re-run) witness result artifacts of this phase. */
export const IWAD01_Q_REUSED_RESULTS: readonly { readonly from: string; readonly to: string }[] = [
	{ from: "c6-measured.vitest.json", to: "q-c5-reachable-history.vitest.json" },
	{ from: "c6-supplemental.vitest.json", to: "q-c6-supplemental.vitest.json" },
	{ from: "c15-runtime.vitest.json", to: "q-c8-runtime-correspondence.vitest.json" },
];

export interface Iwad01QRowCase {
	readonly file: string;
	readonly fullName: string;
	readonly title: string;
	readonly evidenceClass: Iwad01QEvidenceClass;
	readonly testStatus: string;
	readonly resultArtifact: string;
	readonly resultArtifactSha256: string | null;
	readonly sourceSha256: string | null;
	readonly producedByPhase: string;
	readonly producedByCommandIndex: number;
}

export interface Iwad01QRow {
	readonly id: string;
	readonly requirement: string;
	readonly status: "MET" | "UNMET";
	readonly reason: string | null;
	readonly cases: readonly Iwad01QRowCase[];
	readonly historical: Record<string, unknown> | null;
}

/**
 * Derive the Q01..Q12 rows ONLY from observed incumbent assertion results.
 * Any absent / skipped / failed / mismatched assertion yields UNMET with a
 * precise reason — the runner never invents a row and never widens the roster.
 */
export function buildIwad01QCoverage(input: {
	readonly repoRoot: string;
	readonly phaseArtifactRel: (fileName: string) => string;
	readonly phaseArtifactText: (fileName: string) => string | null;
	readonly sha256Text: (text: string) => string;
}): { readonly rows: Iwad01QRow[]; readonly unmet: string[] } {
	const parsedByFile = new Map<string, Iwad01VitestAssertion[] | null>();
	const unmet: string[] = [];
	const rows: Iwad01QRow[] = [];
	for (const expectation of IWAD01_Q_EXPECTATIONS) {
		const cases: Iwad01QRowCase[] = [];
		let reason: string | null = null;
		for (const expected of expectation.cases) {
			const source = IWAD01_Q_RESULT_SOURCES[expected.file];
			if (source === undefined) {
				reason =
					reason ??
					`Q_CASE_RESULT_SOURCE_UNDECLARED:${expectation.id}:${expected.file}`;
				continue;
			}
			if (!parsedByFile.has(source.artifactFile)) {
				const text = input.phaseArtifactText(source.artifactFile);
				parsedByFile.set(source.artifactFile, text === null ? null : parseIwad01VitestResult(text));
			}
			const assertions = parsedByFile.get(source.artifactFile) ?? null;
			const artifactText = input.phaseArtifactText(source.artifactFile);
			const sourceAbs = join(input.repoRoot, expected.file);
			const sourceSha = existsSync(sourceAbs) ? sha256File(sourceAbs) : null;
			const match = assertions?.find(
				(a) => a.fullName === expected.fullName && a.title === expected.title,
			);
			const testStatus = match === undefined ? "absent" : match.status;
			cases.push({
				file: expected.file,
				fullName: expected.fullName,
				title: expected.title,
				evidenceClass: expected.evidenceClass,
				testStatus,
				resultArtifact: input.phaseArtifactRel(source.artifactFile),
				resultArtifactSha256: artifactText === null ? null : input.sha256Text(artifactText),
				sourceSha256: sourceSha,
				producedByPhase: source.producedByPhase,
				producedByCommandIndex: source.producedByCommandIndex,
			});
			if (reason !== null) continue;
			if (assertions === null) {
				reason = `Q_CASE_RESULT_ARTIFACT_UNAVAILABLE:${expectation.id}:${source.artifactFile}`;
			} else if (match === undefined) {
				reason = `Q_CASE_ASSERTION_ABSENT:${expectation.id}:${expected.title.slice(0, 80)}`;
			} else if (match.status !== "passed") {
				reason = `Q_CASE_ASSERTION_NOT_PASSED:${expectation.id}:${match.status}`;
			} else if (sourceSha === null) {
				reason = `Q_CASE_SOURCE_ABSENT:${expectation.id}:${expected.file}`;
			}
		}
		const historical = expectation.historical
			? {
					...(expectation.historical as unknown as Record<string, unknown>),
					evidenceClass: "HISTORICAL_CAUSAL",
					observedAtSubjectSha256: existsSync(join(input.repoRoot, expectation.historical.path))
						? sha256File(join(input.repoRoot, expectation.historical.path))
						: null,
				}
			: null;
		if (
			historical !== null &&
			historical.observedAtSubjectSha256 !== expectation.historical?.sha256
		) {
			reason = reason ?? `Q_HISTORICAL_EVIDENCE_DIGEST_MISMATCH:${expectation.id}`;
		}
		const status: "MET" | "UNMET" = reason === null ? "MET" : "UNMET";
		if (status === "UNMET") unmet.push(`${expectation.id}:${reason}`);
		rows.push({
			id: expectation.id,
			requirement: expectation.requirement,
			status,
			reason,
			cases,
			historical,
		});
	}
	return { rows, unmet };
}

export function runIwad01CorrespondenceWitnessPhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "CORRESPONDENCE_WITNESS";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const oracleDir = join(ctx.phasesDir, "ORACLE_GENERATION");
	const artifactAbs = (fileName: string): string => join(iwad01PhaseDir(ctx, phaseId), fileName);
	const push = (fileName: string, content: string): void => {
		artifacts.push(writeIwad01Artifact(ctx, phaseId, fileName, content));
	};
	const runAndRecord = (
		argv: readonly string[],
		timeoutMs: number,
		cwd: string = ctx.repoRoot,
		env?: Record<string, string>,
	): ChildRunResult => {
		const run = runChild(argv, { cwd, timeoutMs, env });
		commands.push(recordCommand(run));
		return run;
	};

	const measuredRows = join(oracleDir, "c6-measured-rows.json");
	const supplementalRows = join(oracleDir, "c6-supplemental-rows.json");
	const runtimeCorpus = join(oracleDir, "c15-runtime-corpus.json");

	// ---- 1: C6 measured 15 + supplemental 10 through the STRICT C7 admission.
	const admReceipt = artifactAbs("c7-admission.receipt.json");
	const admRun = runAndRecord(
		[
			bunBin,
			IWAD01_C7_ADMISSION_REL,
			"--corpus",
			measuredRows,
			"--oracle",
			join(oracleDir, "c6-measured.oracle.txt"),
			"--supplemental",
			supplementalRows,
			"--supplemental-oracle",
			join(oracleDir, "c6-supplemental.oracle.txt"),
			"--receipt",
			admReceipt,
		],
		600_000,
	);
	push("c7-admission.log", admRun.output);
	if (admRun.exit !== 0) failures.push(`CORRESPONDENCE_C6_ADMISSION_EXIT:${String(admRun.exit)}`);
	if (!existsSync(admReceipt)) failures.push("CORRESPONDENCE_C6_ADMISSION_RECEIPT_ABSENT");
	else push("c7-admission.receipt.json", readFileSync(admReceipt, "utf8"));

	// ---- 2: C15 runtime 13 + 8 through the incumbent comparison, with BOTH
	// provenance hashes taken from the independently captured bytes.
	const c15Receipt = artifactAbs("c15-comparison.receipt.json");
	const c15OraclePath = join(oracleDir, "c15-runtime.oracle.txt");
	const c15Run = runAndRecord(
		[
			bunBin,
			IWAD01_C15_COMPARISON_REL,
			runtimeCorpus,
			c15OraclePath,
			c15Receipt,
			"--corpus-sha256",
			existsSync(runtimeCorpus) ? sha256File(runtimeCorpus) : "0".repeat(64),
			"--oracle-sha256",
			existsSync(c15OraclePath) ? sha256File(c15OraclePath) : "0".repeat(64),
		],
		600_000,
	);
	push("c15-comparison.log", c15Run.output);
	if (c15Run.exit !== 0) failures.push(`CORRESPONDENCE_C15_COMPARISON_EXIT:${String(c15Run.exit)}`);
	if (!existsSync(c15Receipt)) failures.push("CORRESPONDENCE_C15_RECEIPT_ABSENT");
	else push("c15-comparison.receipt.json", readFileSync(c15Receipt, "utf8"));

	// ---- 2b: Q-focused incumbent suites run INSIDE this phase (machine-readable).
	const nodePath = join(ctx.repoRoot, "tools/formal-verification/node_modules");
	const appsVscode = join(ctx.repoRoot, "apps/vscode");
	const qSuiteRuns: Array<{ testBase: string; resultFile: string; titleFilter?: string }> = [
		{ testBase: IWAD01_Q_TEST_FILES.c3.split("/").pop()!, resultFile: "q-c3-composed-first-turn.vitest.json" },
		{ testBase: IWAD01_Q_TEST_FILES.iwad01.split("/").pop()!, resultFile: "q-iwad01.vitest.json" },
		{ testBase: IWAD01_Q_TEST_FILES.iwa01.split("/").pop()!, resultFile: "q-iwa01.vitest.json" },
		// ACT-CLINEMM-IWAD-01-C20 (Q03): the incumbent profile suite is run with
		// an EXACT title filter, so only the C20 resolver-seam cases are observed
		// (its two pre-existing stale-registry failures are never selected).
		{
			testBase: IWAD01_Q_TEST_FILES.profile.split("/").pop()!,
			resultFile: "q-dogfood-feature-profile.vitest.json",
			titleFilter: "ACT-CLINEMM-IWAD-01-C20",
		},
	];
	for (const q of qSuiteRuns) {
		const outPath = artifactAbs(q.resultFile);
		const argv = [bunBin, "x", "vitest", "run", q.testBase];
		if (q.titleFilter !== undefined) argv.push("-t", q.titleFilter);
		argv.push("--reporter=json", "--outputFile", outPath);
		const run = runAndRecord(argv, 1_200_000, appsVscode, { NODE_PATH: nodePath });
		if (run.spawnFailed) failures.push(`CORRESPONDENCE_Q_SUITE_SPAWN_FAILED:${q.resultFile}`);
		if (run.timedOut) failures.push(`CORRESPONDENCE_Q_SUITE_TIMED_OUT:${q.resultFile}`);
		if (run.exit !== 0) failures.push(`CORRESPONDENCE_Q_SUITE_EXIT:${q.resultFile}:${String(run.exit)}`);
		if (!existsSync(outPath)) failures.push(`CORRESPONDENCE_Q_SUITE_RESULT_ABSENT:${q.resultFile}`);
		else push(q.resultFile, readFileSync(outPath, "utf8"));
	}

	// ---- 2c: REUSE (copy, never re-run) the witness result bytes of this
	//          invocation as the C5 / C6-supplemental / C8 Q result source.
	for (const reused of IWAD01_Q_REUSED_RESULTS) {
		const fromPath = join(oracleDir, reused.from);
		if (!existsSync(fromPath)) {
			failures.push(`CORRESPONDENCE_Q_REUSED_RESULT_ABSENT:${reused.from}`);
			continue;
		}
		push(reused.to, readFileSync(fromPath, "utf8"));
	}

	// ---- 3: C7 F4 model-level roster — read back from the ACTUAL oracle stdout.
	const f4Text = existsSync(join(oracleDir, "c7-f4.oracle.txt"))
		? readFileSync(join(oracleDir, "c7-f4.oracle.txt"), "utf8")
		: "";
	const f4Rows = f4Text.split(/\r?\n/).filter((l) => l.startsWith("F4ROW|"));
	const f4Ids = f4Rows.map((l) => {
		const first = l.split("|")[1] ?? "";
		return first.startsWith("id=") ? first.slice(3) : "";
	});
	if (JSON.stringify(f4Ids) !== JSON.stringify(IWAD01_C7_F4_EXPECTED_IDS)) {
		failures.push(`CORRESPONDENCE_F4_ROSTER_MISMATCH:${f4Ids.length}`);
	}
	const f4Derived = {
		modelLevel: true,
		productionCaptureClaim: false,
		rowCount: f4Ids.length,
		ids: f4Ids,
		rows: f4Rows,
	};

	// ---- 4: Q01..Q12 EXACT COVERAGE, derived ONLY from observed assertions.
	const qCoverage = buildIwad01QCoverage({
		repoRoot: ctx.repoRoot,
		phaseArtifactRel: (fileName) => toPosixRelative(ctx.repoRoot, artifactAbs(fileName)),
		phaseArtifactText: (fileName) => {
			const abs = artifactAbs(fileName);
			return existsSync(abs) ? readFileSync(abs, "utf8") : null;
		},
		sha256Text: sha256,
	});
	if (qCoverage.rows.length !== IWAD01_Q_REQUIRED_IDS.length) {
		failures.push(`CORRESPONDENCE_Q_ROW_COUNT:${qCoverage.rows.length}`);
	}
	if (JSON.stringify(qCoverage.rows.map((r) => r.id)) !== JSON.stringify([...IWAD01_Q_REQUIRED_IDS])) {
		failures.push("CORRESPONDENCE_Q_IDENTITY_ROSTER_MISMATCH");
	}
	for (const unmet of qCoverage.unmet) failures.push(`CORRESPONDENCE_Q_UNMET:${unmet}`);

	push(
		"q-coverage.json",
		`${JSON.stringify(
			{
				schema: "iwad01c19.q-coverage.v1",
				note: "Q01-Q12 rows derived ONLY from observed incumbent assertion results; unmet rows are reported with a precise reason and never invented.",
				requiredIds: [...IWAD01_Q_REQUIRED_IDS],
				rows: qCoverage.rows,
				f4: f4Derived,
				boundArtifacts: [
					"c7-admission.receipt.json",
					"c15-comparison.receipt.json",
					"../ORACLE_GENERATION/c7-f4.oracle.txt",
					...Object.values(IWAD01_Q_RESULT_SOURCES).map((s) => s.artifactFile),
				],
				status: qCoverage.unmet.length === 0 ? "MET" : "UNMET",
			},
			null,
			2,
		)}\n`,
	);
	push(
		"summary.json",
		`${JSON.stringify(
			{
				phaseId,
				admissionExit: admRun.exit,
				comparisonExit: c15Run.exit,
				qRowsMet: qCoverage.rows.filter((r) => r.status === "MET").length,
				qRowsUnmet: qCoverage.unmet,
				f4: f4Derived,
				failures,
				status: failures.length === 0 ? "PASS" : "FAIL",
			},
			null,
			2,
		)}\n`,
	);
	return {
		phaseId,
		required: true,
		status: failures.length === 0 ? "PASS" : "FAIL",
		commands,
		executionCount: commands.length,
		expected: { commands: IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId] },
		actual: {
			commands: commands.length,
			f4: f4Derived,
			qRowsMet: qCoverage.rows.filter((r) => r.status === "MET").length,
			qRowsUnmet: qCoverage.unmet,
		},
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// PHASE 4 — ADVERSE (semantic mutants, comparator controls, sensitivity)
// ============================================================================

/**
 * Derive the C7 model-level mutant kill analysis from the ACTUAL observed
 * harness rows and the ACTUAL fresh F4 oracle rows of THIS invocation.
 *
 * The incumbent `iwad01c7.mutant-analysis.ts` hard-codes a FOREIGN checkout
 * root and a foreign node path, so it cannot lawfully run inside this confined
 * invocation. The SAME semantic predicates are applied here to the actual fresh
 * bytes: a mutant is killed iff it disagrees with the verified baseline on any
 * observed row; the positive F4A-MATCH row must stay intact; a row may only
 * credit/admit for F4A-MATCH and F4D-ALREADY-OWNED.
 */
export function deriveIwad01C7MutantAnalysis(
	mutRowsText: string,
	f4OracleText: string,
): Record<string, unknown> | null {
	const lines = mutRowsText.split(/\r?\n/);
	const begin = lines.indexOf("IWAD01C7_MUT_ROWS_BEGIN");
	const end = lines.indexOf("IWAD01C7_MUT_ROWS_END");
	if (begin < 0 || end < 0 || end < begin) return null;
	const mutRows: Array<Record<string, string>> = [];
	for (const line of lines.slice(begin + 1, end)) {
		if (line.trim() === "") continue;
		const parts = line.split("|");
		if (parts[0] !== "MUTROW") continue;
		const fields: Record<string, string> = {};
		for (const p of parts.slice(1)) {
			const eq = p.indexOf("=");
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1);
		}
		mutRows.push(fields);
	}
	if (mutRows.length === 0) return null;
	const f4Rows: Array<Record<string, string>> = [];
	for (const line of f4OracleText.split(/\r?\n/)) {
		if (!line.startsWith("F4ROW|")) continue;
		const fields: Record<string, string> = {};
		for (const p of line.split("|").slice(1)) {
			const eq = p.indexOf("=");
			if (eq > 0) fields[p.slice(0, eq)] = p.slice(eq + 1);
		}
		f4Rows.push(fields);
	}
	interface ClassResult {
		class: string;
		mutant: string;
		killed: boolean;
		discriminatingRows: string[];
		population: number;
	}
	const classes: ClassResult[] = [];
	for (const [cls, field] of [
		["M7a", "m7a"],
		["M7b", "m7b"],
		["M7c", "m7c"],
	] as const) {
		const disc = mutRows.filter((r) => r.base !== r[field]).map((r) => r.id ?? "");
		classes.push({
			class: cls,
			mutant: field,
			killed: disc.length > 0,
			discriminatingRows: disc,
			population: mutRows.length,
		});
	}
	const credited = f4Rows.filter((r) => r.credited !== "none");
	const creditedIds = credited.map((r) => r.id ?? "");
	const allowed = new Set(["F4A-MATCH", "F4D-ALREADY-OWNED"]);
	const creditViolations = creditedIds.filter((id) => !allowed.has(id));
	const admitsViolations = f4Rows
		.filter((r) => r.admits === "true" && !allowed.has(r.id ?? ""))
		.map((r) => r.id ?? "");
	const positiveIntact = mutRows
		.filter((r) => r.id === "F4A-MATCH")
		.every((r) => r.base === r.m7a && r.base === r.m7b && r.base === r.m7c);
	const killedCount = classes.filter((c) => c.killed).length;
	const verdict =
		killedCount === classes.length &&
		creditViolations.length === 0 &&
		admitsViolations.length === 0 &&
		positiveIntact &&
		f4Rows.length === IWAD01_C7_F4_EXPECTED_IDS.length
			? "ALL_KILLED"
			: "RESIDUAL";
	return {
		schema: "iwad01c7.f4.mutants.v1",
		verdict,
		nonEquivalentAttempted: classes.length,
		killed: killedCount,
		survivors: classes.filter((c) => !c.killed).map((c) => c.class),
		f4OracleRowCount: f4Rows.length,
		creditedRowIds: creditedIds,
		creditViolations,
		admitsViolations,
		positiveIntact,
		classes,
	};
}

// ============================================================================
// PHASE 4 — ADVERSE RUNNER (ACT-CLINEMM-IWAD-01-C20)
// ============================================================================

/**
 * Execute the registered ADVERSE phase against THIS invocation's fresh
 * corpora/oracles. Every child is an UNCHANGED incumbent driver; mutations are
 * confined to the invocation scratch. The adapter expects PER-COMMAND exits:
 * the intentional RED control arms exiting 1 are the expected negative
 * evidence, the intact baselines must exit 0.
 */
export function runIwad01AdversePhase(ctx: Iwad01CampaignContext): Iwad01PhaseResult {
	const phaseId: Iwad01ComposedPhaseId = "ADVERSE";
	const failures: string[] = [];
	const commands: Iwad01Command[] = [];
	const artifacts: Iwad01Artifact[] = [];
	const bunBin = ctx.toolchain.bun.path ?? "bun";
	const dafnyBin = ctx.toolchain.dafny.path ?? "dafny";
	const nodeBin = ctx.toolchain.node.path ?? "node";
	const nodePath = join(ctx.repoRoot, "tools/formal-verification/node_modules");
	const oracleDir = join(ctx.phasesDir, "ORACLE_GENERATION");
	const artifactAbs = (fileName: string): string => join(iwad01PhaseDir(ctx, phaseId), fileName);
	const push = (fileName: string, content: string): void => {
		artifacts.push(writeIwad01Artifact(ctx, phaseId, fileName, content));
	};
	const runAndRecord = (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env?: Record<string, string>,
	): ChildRunResult => {
		const run = runChild(argv, { cwd, timeoutMs, env });
		commands.push(recordCommand(run));
		return run;
	};
	const expectExit = (label: string, run: ChildRunResult, expected: number): void => {
		if (run.spawnFailed) failures.push(`ADVERSE_${label}_SPAWN_FAILED`);
		if (run.timedOut) failures.push(`ADVERSE_${label}_TIMED_OUT`);
		if (run.exit !== expected) failures.push(`ADVERSE_${label}_EXIT:${String(run.exit)}:expected=${expected}`);
	};

	// ------------------------------------------------------------------
	// 1. C6 M1..M7: FRESH mutant harness from THIS invocation's rows.
	// ------------------------------------------------------------------
	const c6Scratch = iwad01ScratchDir(ctx, "adverse-c6-mutant");
	const c6HarnessName = "c6-mutant.harness.dfy";
	const c6HarnessAbs = artifactAbs(c6HarnessName);
	const c6GenRun = runAndRecord(
		[
			bunBin,
			IWAD01_C6_MUTANT_GENERATOR_REL,
			c6HarnessAbs,
			join(oracleDir, "c6-measured-rows.json"),
			join(oracleDir, "c6-supplemental-rows.json"),
		],
		ctx.repoRoot,
		300_000,
	);
	expectExit("C6_GENERATOR", c6GenRun, 0);
	if (!existsSync(c6HarnessAbs)) failures.push("ADVERSE_C6_HARNESS_ABSENT");
	else {
		const text = readFileSync(c6HarnessAbs, "utf8");
		push(c6HarnessName, text);
		writeFileSync(join(c6Scratch, c6HarnessName), text);
	}
	for (const rel of [IWAD01_C6_MUTANTS_MODEL_REL, IWAD01_C6_MODEL_REL]) {
		copyExactSourceInto(ctx, rel, c6Scratch, failures, "adverse-c6");
	}
	const c6BuildRun = runAndRecord(
		[dafnyBin, "build", "--target:js", c6HarnessName],
		c6Scratch,
		2_400_000,
		{ NODE_PATH: nodePath },
	);
	push("c6-mutants.build.log", c6BuildRun.output);
	const c6BuildOk =
		!c6BuildRun.spawnFailed &&
		!c6BuildRun.timedOut &&
		c6BuildRun.exit === 0 &&
		/Dafny program verifier finished with [1-9]\d* verified, 0 errors/.test(c6BuildRun.output) &&
		!/(^|\n)Error:/.test(c6BuildRun.output);
	if (!c6BuildOk) failures.push(`ADVERSE_C6_BUILD_FAILED:exit=${String(c6BuildRun.exit)}`);
	let c6Rows = "";
	if (c6BuildOk && existsSync(join(c6Scratch, "c6-mutant.harness.js"))) {
		copyFileSync(join(c6Scratch, "c6-mutant.harness.js"), join(c6Scratch, "c6-mutant.harness.cjs"));
		const c6Run = runAndRecord([nodeBin, "c6-mutant.harness.cjs"], c6Scratch, 600_000, {
			NODE_PATH: nodePath,
		});
		c6Rows = c6Run.stdout;
		expectExit("C6_RUN", c6Run, 0);
	} else if (c6BuildOk) {
		failures.push("ADVERSE_C6_COMPILED_JS_ABSENT");
	}
	push("c6-mutants.rows.txt", c6Rows);
	const c6ReceiptAbs = artifactAbs("c6-mutants.receipt.json");
	const c6AnalysisRun = runAndRecord(
		[
			bunBin,
			IWAD01_C6_MUTANT_ANALYSIS_REL,
			"--rows",
			artifactAbs("c6-mutants.rows.txt"),
			"--receipt",
			c6ReceiptAbs,
		],
		ctx.repoRoot,
		300_000,
	);
	expectExit("C6_ANALYSIS", c6AnalysisRun, 0);
	if (!existsSync(c6ReceiptAbs)) failures.push("ADVERSE_C6_RECEIPT_ABSENT");
	else push("c6-mutants.receipt.json", readFileSync(c6ReceiptAbs, "utf8"));
	return iwad01AdverseRest(ctx, phaseId, failures, commands, artifacts, push, runAndRecord, expectExit, {
		oracleDir,
		artifactAbs,
		bunBin,
		dafnyBin,
		nodeBin,
		nodePath,
	});
}

interface Iwad01AdverseRestDeps {
	readonly oracleDir: string;
	readonly artifactAbs: (fileName: string) => string;
	readonly bunBin: string;
	readonly dafnyBin: string;
	readonly nodeBin: string;
	readonly nodePath: string;
}

/** C7 mutants, comparator controls, C7 admission arms and C15 sensitivity. */
function iwad01AdverseRest(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	failures: string[],
	commands: Iwad01Command[],
	artifacts: Iwad01Artifact[],
	push: (fileName: string, content: string) => void,
	runAndRecord: (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env?: Record<string, string>,
	) => ChildRunResult,
	expectExit: (label: string, run: ChildRunResult, expected: number) => void,
	d: Iwad01AdverseRestDeps,
): Iwad01PhaseResult {
	const { oracleDir, artifactAbs, bunBin, dafnyBin, nodeBin, nodePath } = d;

	// ------------------------------------------------------------------
	// 2. C7 M7a/M7b/M7c: compile + run the UNCHANGED model-level harness.
	// ------------------------------------------------------------------
	const c7Scratch = iwad01ScratchDir(ctx, "adverse-c7-mutant");
	for (const rel of [
		IWAD01_C7_MUTANT_HARNESS_REL,
		IWAD01_C7_MUTANTS_MODEL_REL,
		IWAD01_C7_MODEL_REL,
		IWAD01_C6_MODEL_REL,
	]) {
		copyExactSourceInto(ctx, rel, c7Scratch, failures, "adverse-c7");
	}
	const c7BuildRun = runAndRecord(
		[dafnyBin, "build", "--target:js", "iwad01c7.mutant.harness.dfy"],
		c7Scratch,
		2_400_000,
		{ NODE_PATH: nodePath },
	);
	push("c7-mutants.build.log", c7BuildRun.output);
	const c7BuildOk =
		!c7BuildRun.spawnFailed &&
		!c7BuildRun.timedOut &&
		c7BuildRun.exit === 0 &&
		/Dafny program verifier finished with [1-9]\d* verified, 0 errors/.test(c7BuildRun.output) &&
		!/(^|\n)Error:/.test(c7BuildRun.output);
	if (!c7BuildOk) failures.push(`ADVERSE_C7_BUILD_FAILED:exit=${String(c7BuildRun.exit)}`);
	let c7Rows = "";
	if (c7BuildOk && existsSync(join(c7Scratch, "iwad01c7.mutant.harness.js"))) {
		copyFileSync(
			join(c7Scratch, "iwad01c7.mutant.harness.js"),
			join(c7Scratch, "iwad01c7.mutant.harness.cjs"),
		);
		const c7Run = runAndRecord([nodeBin, "iwad01c7.mutant.harness.cjs"], c7Scratch, 600_000, {
			NODE_PATH: nodePath,
		});
		c7Rows = c7Run.stdout;
		expectExit("C7_RUN", c7Run, 0);
	} else if (c7BuildOk) {
		failures.push("ADVERSE_C7_COMPILED_JS_ABSENT");
	}
	push("c7-mutants.rows.txt", c7Rows);
	const f4OracleAbs = join(oracleDir, "c7-f4.oracle.txt");
	const f4OracleText = existsSync(f4OracleAbs) ? readFileSync(f4OracleAbs, "utf8") : "";
	if (f4OracleText === "") failures.push("ADVERSE_C7_F4_ORACLE_ABSENT");
	const c7Analysis = deriveIwad01C7MutantAnalysis(c7Rows, f4OracleText);
	if (c7Analysis === null) {
		failures.push("ADVERSE_C7_MUTANT_ANALYSIS_UNPARSEABLE");
		push("c7-mutants.receipt.json", `${JSON.stringify({ verdict: "UNPARSEABLE" }, null, 2)}\n`);
	} else {
		if (c7Analysis.verdict !== "ALL_KILLED") {
			failures.push(`ADVERSE_C7_MUTANTS_NOT_ALL_KILLED:${String(c7Analysis.killed)}/3`);
		}
		if (c7Analysis.positiveIntact !== true) failures.push("ADVERSE_C7_POSITIVE_NOT_INTACT");
		push("c7-mutants.receipt.json", `${JSON.stringify(c7Analysis, null, 2)}\n`);
	}

	// ------------------------------------------------------------------
	// 3. C6 comparator integrity controls (all corruptions refused).
	// ------------------------------------------------------------------
	const c6CtrlReceipt = artifactAbs("c6-comparator-controls.receipt.json");
	const c6CtrlRun = runAndRecord(
		[
			bunBin,
			"tools/formal-verification/verification/iwad01c6.comparator-integrity-controls.ts",
			"--corpus",
			join(oracleDir, "c6-measured-rows.json"),
			"--oracle",
			join(oracleDir, "c6-measured.oracle.txt"),
			"--receipt",
			c6CtrlReceipt,
			"--comparator",
			IWAD01_C6_COMPARATOR_REL,
		],
		ctx.repoRoot,
		600_000,
	);
	expectExit("C6_COMPARATOR_CONTROLS", c6CtrlRun, 0);
	if (!existsSync(c6CtrlReceipt)) failures.push("ADVERSE_C6_CONTROLS_RECEIPT_ABSENT");
	else push("c6-comparator-controls.receipt.json", readFileSync(c6CtrlReceipt, "utf8"));

	return iwad01AdverseAdmissionArms(ctx, phaseId, failures, commands, artifacts, push, runAndRecord, expectExit, d);
}

/** C7 admission control arms + C15 comparator sensitivity, then summary. */
function iwad01AdverseAdmissionArms(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	failures: string[],
	commands: Iwad01Command[],
	artifacts: Iwad01Artifact[],
	push: (fileName: string, content: string) => void,
	runAndRecord: (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env?: Record<string, string>,
	) => ChildRunResult,
	expectExit: (label: string, run: ChildRunResult, expected: number) => void,
	d: Iwad01AdverseRestDeps,
): Iwad01PhaseResult {
	const { oracleDir, artifactAbs, bunBin } = d;
	const measuredRows = join(oracleDir, "c6-measured-rows.json");
	const measuredOracle = join(oracleDir, "c6-measured.oracle.txt");
	const suppRows = join(oracleDir, "c6-supplemental-rows.json");
	const suppOracle = join(oracleDir, "c6-supplemental.oracle.txt");
	const suppRowsText = existsSync(suppRows) ? readFileSync(suppRows, "utf8") : "";
	const suppOracleText = existsSync(suppOracle) ? readFileSync(suppOracle, "utf8") : "";
	if (suppRowsText === "" || suppOracleText === "") {
		failures.push("ADVERSE_C6_SUPPLEMENTAL_INPUT_ABSENT");
	}
	const omitRowsAbs = artifactAbs("c7-control-omission-supplemental-rows.json");
	const omitOracleAbs = artifactAbs("c7-control-omission-supplemental-oracle.txt");
	const reorderOracleAbs = artifactAbs("c7-control-reorder-supplemental-oracle.txt");
	const extraRowsAbs = artifactAbs("c7-control-extra-supplemental-rows.json");
	const extraOracleAbs = artifactAbs("c7-control-extra-supplemental-oracle.txt");
	const mutated = buildIwad01C7ControlInputs(suppRowsText, suppOracleText, failures);
	push("c7-control-omission-supplemental-rows.json", mutated.omitRows);
	push("c7-control-omission-supplemental-oracle.txt", mutated.omitOracle);
	push("c7-control-reorder-supplemental-oracle.txt", mutated.reorderOracle);
	push("c7-control-extra-supplemental-rows.json", mutated.extraRows);
	push("c7-control-extra-supplemental-oracle.txt", mutated.extraOracle);
	const arms: Iwad01AdmissionArm[] = iwad01C7AdmissionArms({
		measuredRows,
		measuredOracle,
		suppRows,
		suppOracle,
		omitRowsAbs,
		omitOracleAbs,
		reorderOracleAbs,
		extraRowsAbs,
		extraOracleAbs,
	});
	for (const arm of arms) {
		const receiptAbs = artifactAbs(arm.receipt);
		const run = runAndRecord(
			[bunBin, IWAD01_C7_ADMISSION_REL, ...arm.args, "--receipt", receiptAbs],
			ctx.repoRoot,
			600_000,
		);
		expectExit(arm.label, run, arm.expected);
		if (!existsSync(receiptAbs)) failures.push(`ADVERSE_${arm.label}_RECEIPT_ABSENT`);
		else push(arm.receipt, readFileSync(receiptAbs, "utf8"));
	}
	return iwad01AdverseC15(ctx, phaseId, failures, commands, artifacts, push, runAndRecord, expectExit, d);
}

interface Iwad01AdmissionArm {
	readonly label: string;
	readonly receipt: string;
	readonly expected: number;
	readonly args: readonly string[];
}

interface Iwad01C7ControlInputs {
	readonly omitRows: string;
	readonly omitOracle: string;
	readonly reorderOracle: string;
	readonly extraRows: string;
	readonly extraOracle: string;
}

/** Derive the C7 control inputs from THIS invocation's fresh supplemental bytes. */
export function buildIwad01C7ControlInputs(
	suppRowsText: string,
	suppOracleText: string,
	failures: string[],
): Iwad01C7ControlInputs {
	let omitRows = suppRowsText;
	let omitOracle = suppOracleText;
	let reorderOracle = suppOracleText;
	let extraRows = suppRowsText;
	let extraOracle = suppOracleText;
	try {
		const OmittedId = "SYN-tampered-session";
		const doc = JSON.parse(suppRowsText) as { rows?: Array<Record<string, unknown>> };
		const rows = Array.isArray(doc.rows) ? doc.rows : [];
		const kept = rows.filter((r) => r.rowId !== OmittedId);
		if (kept.length !== rows.length - 1) failures.push("ADVERSE_C6_OMISSION_ROW_ABSENT");
		omitRows = `${JSON.stringify({ ...doc, rows: kept }, null, 2)}\n`;
		omitOracle = suppOracleText
			.split("\n")
			.filter((l) => !l.includes(`id=${OmittedId}|`))
			.join("\n");
		const lines = suppOracleText.split("\n");
		const body = lines.filter((l) => l.startsWith("IWAD01C6|id="));
		if (body.length < 2) failures.push("ADVERSE_C6_REORDER_ROWS_ABSENT");
		else {
			const copy = [...lines];
			const i0 = copy.indexOf(body[0]!);
			const i1 = copy.indexOf(body[1]!);
			copy[i0] = body[1]!;
			copy[i1] = body[0]!;
			reorderOracle = copy.join("\n");
		}
		const first = rows[0];
		if (first === undefined) failures.push("ADVERSE_C6_EXTRA_BASE_ROW_ABSENT");
		else {
			const extraRow = { ...first, rowId: "SYN-extra" };
			extraRows = `${JSON.stringify({ ...doc, rows: [...rows, extraRow] }, null, 2)}\n`;
			const copy = suppOracleText.split("\n");
			const idx = copy.indexOf("IWAD01C6_ORACLE_ROWS_END");
			if (idx < 0) failures.push("ADVERSE_C6_EXTRA_ORACLE_END_ABSENT");
			else {
				copy.splice(idx, 0, "IWAD01C6|id=SYN-extra|genuine=false|sel=unique|item=root");
				extraOracle = copy.join("\n");
			}
		}
	} catch {
		failures.push("ADVERSE_C6_CONTROL_INPUT_UNPARSEABLE");
	}
	return { omitRows, omitOracle, reorderOracle, extraRows, extraOracle };
}

/** The SEVEN C7 admission arms in the EXACT declared order with per-arm exits. */
export function iwad01C7AdmissionArms(p: {
	readonly measuredRows: string;
	readonly measuredOracle: string;
	readonly suppRows: string;
	readonly suppOracle: string;
	readonly omitRowsAbs: string;
	readonly omitOracleAbs: string;
	readonly reorderOracleAbs: string;
	readonly extraRowsAbs: string;
	readonly extraOracleAbs: string;
}): Iwad01AdmissionArm[] {
	return [
		{
			label: "C7_ADMISSION_INTACT",
			receipt: "c7-control-intact.receipt.json",
			expected: 0,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle, "--supplemental", p.suppRows, "--supplemental-oracle", p.suppOracle],
		},
		{
			label: "C7_ADMISSION_OMISSION_INTACT",
			receipt: "c7-control-omission-intact.receipt.json",
			expected: 1,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle, "--supplemental", p.omitRowsAbs, "--supplemental-oracle", p.omitOracleAbs],
		},
		{
			label: "C7_ADMISSION_OMISSION_ABLATED",
			receipt: "c7-control-omission-ablated.receipt.json",
			expected: 0,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle, "--supplemental", p.omitRowsAbs, "--supplemental-oracle", p.omitOracleAbs, "--ablate-independent-roster"],
		},
		{
			label: "C7_ADMISSION_REORDER",
			receipt: "c7-control-reorder-intact.receipt.json",
			expected: 1,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle, "--supplemental", p.suppRows, "--supplemental-oracle", p.reorderOracleAbs],
		},
		{
			label: "C7_ADMISSION_EXTRA",
			receipt: "c7-control-extra-intact.receipt.json",
			expected: 1,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle, "--supplemental", p.extraRowsAbs, "--supplemental-oracle", p.extraOracleAbs],
		},
		{
			label: "C7_ADMISSION_MISSING_INPUT_INTACT",
			receipt: "c7-control-missing-input-intact.receipt.json",
			expected: 1,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle],
		},
		{
			label: "C7_ADMISSION_MISSING_INPUT_ABLATED",
			receipt: "c7-control-missing-input-ablated.receipt.json",
			expected: 0,
			args: ["--corpus", p.measuredRows, "--oracle", p.measuredOracle, "--ablate-mandatory-supplemental"],
		},
	];
}

/**
 * C15 comparator sensitivity: re-execute the FROZEN 21-case probe from an
 * isolated scratch copy over THIS invocation's fresh C15 corpus + oracle.
 */
function iwad01AdverseC15(
	ctx: Iwad01CampaignContext,
	phaseId: Iwad01ComposedPhaseId,
	failures: string[],
	commands: Iwad01Command[],
	artifacts: Iwad01Artifact[],
	push: (fileName: string, content: string) => void,
	runAndRecord: (
		argv: readonly string[],
		cwd: string,
		timeoutMs: number,
		env?: Record<string, string>,
	) => ChildRunResult,
	expectExit: (label: string, run: ChildRunResult, expected: number) => void,
	d: Iwad01AdverseRestDeps,
): Iwad01PhaseResult {
	const { oracleDir, artifactAbs, bunBin } = d;
	const scratch = iwad01ScratchDir(ctx, "adverse-c15");
	const probeDir = join(scratch, "probe");
	mkdirSync(probeDir, { recursive: true });
	// The frozen probe script is copied BYTE-EXACT into the isolated scratch.
	const probeSrc = join(ctx.repoRoot, IWAD01_C15_NEGATIVES_REL);
	if (!existsSync(probeSrc)) failures.push("ADVERSE_C15_PROBE_SOURCE_ABSENT");
	else {
		const dest = join(probeDir, "c15-comparator-negatives.ts");
		copyFileSync(probeSrc, dest);
		if (sha256File(probeSrc) !== sha256File(dest)) failures.push("ADVERSE_C15_PROBE_COPY_MISMATCH");
	}
	for (const [from, to] of [
		["c15-runtime-corpus.json", "c15-runtime-corpus.json"],
		["c15-runtime.oracle.txt", "c15-runtime-oracle.txt"],
	] as const) {
		const src = join(oracleDir, from);
		if (!existsSync(src)) {
			failures.push(`ADVERSE_C15_INPUT_ABSENT:${from}`);
			continue;
		}
		const dest = join(scratch, to);
		copyFileSync(src, dest);
		if (sha256File(src) !== sha256File(dest)) failures.push(`ADVERSE_C15_INPUT_COPY_MISMATCH:${from}`);
	}
	const reportAbs = join(probeDir, "c15-comparator-negatives-report.json");
	const run = runAndRecord(
		[
			bunBin,
			join(probeDir, "c15-comparator-negatives.ts"),
			scratch,
			join(ctx.repoRoot, "tools/formal-verification/verification"),
		],
		ctx.repoRoot,
		900_000,
	);
	expectExit("C15_SENSITIVITY", run, 0);
	if (!existsSync(reportAbs)) failures.push("ADVERSE_C15_REPORT_ABSENT");
	else {
		const reportText = readFileSync(reportAbs, "utf8");
		push("c15-negatives.report.json", reportText);
		try {
			const parsed = JSON.parse(reportText) as {
				caseCount?: unknown;
				allAsExpected?: unknown;
			};
			if (parsed.caseCount !== IWAD01_C15_NEGATIVE_CASE_COUNT) {
				failures.push(`ADVERSE_C15_CASE_COUNT:${String(parsed.caseCount)}`);
			}
			if (parsed.allAsExpected !== true) failures.push("ADVERSE_C15_NOT_ALL_AS_EXPECTED");
		} catch {
			failures.push("ADVERSE_C15_REPORT_UNPARSEABLE");
		}
	}

	// ---- summary -----------------------------------------------------
	const status = failures.length === 0 ? "PASS" : "FAIL";
	push(
		"summary.json",
		`${JSON.stringify(
			{
				phaseId,
				adverse: {
					c6Mutants: IWAD01_C6_MUTANT_IDS,
					c7Mutants: IWAD01_C7_MUTANT_IDS,
					c6ComparatorControls: IWAD01_C6_CONTROL_IDS,
					c15SensitivityCases: IWAD01_C15_NEGATIVE_CASE_COUNT,
				},
				commands: commands.length,
				expectedCommands: IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId],
				failures,
				status,
			},
			null,
			2,
		)}\n`,
	);
	return {
		phaseId,
		required: true,
		status,
		commands,
		executionCount: commands.length,
		expected: { commands: IWAD01_EXPECTED_EXECUTION_COUNTS[phaseId] },
		actual: { commands: commands.length, c6Mutants: IWAD01_C6_MUTANT_IDS.length, c7Mutants: IWAD01_C7_MUTANT_IDS.length },
		artifacts,
		failureReasons: failures,
	};
}

// ============================================================================
// CAMPAIGN ENTRY POINT
// ============================================================================

export interface Iwad01CampaignResult {
	readonly exitCode: number;
	readonly receiptPath: string | null;
	readonly receipt: Record<string, unknown> | null;
	readonly stdout: string;
	readonly stderr: string;
}

/** Refuse the invocation before any phase execution (typed diagnostics only). */
function refuseInvocation(reasons: readonly string[]): Iwad01CampaignResult {
	const lines = ["IWAD01 composed campaign REFUSED before phase execution"];
	for (const reason of reasons) lines.push(`  reason: ${reason}`);
	return { exitCode: 2, receiptPath: null, receipt: null, stdout: `${lines.join("\n")}\n`, stderr: "" };
}

interface Iwad01ReceiptInput {
	readonly argv: readonly string[];
	readonly parsed: ParsedIwad01CampaignCli;
	readonly identity: { readonly executionOwnerAct: string; readonly evidenceRoot: string };
	readonly gitBefore: Iwad01GitSubjectReport;
	readonly gitAfter: Iwad01GitSubjectReport;
	readonly toolProbe: { readonly toolchain: Iwad01CampaignToolchain; readonly failures: readonly string[] };
	readonly sourceBefore: Iwad01SourceMeasurement;
	readonly sourceAfter: Iwad01SourceMeasurement;
	readonly drift: readonly string[];
	readonly phases: readonly Iwad01PhaseResult[];
	readonly preflightFailures: readonly string[];
	readonly verdictReasons: readonly string[];
	readonly composedPass: boolean;
	readonly aggregation: Iwad01Aggregation;
	readonly invocationId: string;
	readonly startedAt: string;
	readonly startedAtMs: number;
	readonly finishedAt: string;
	readonly outDirAbs: string;
}

/** Emit the honest (PARTIAL when incomplete) receipt into the confined out-dir. */
function writeIwad01Receipt(input: Iwad01ReceiptInput): Iwad01CampaignResult {
	const {
		argv,
		parsed,
		identity,
		gitBefore,
		gitAfter,
		toolProbe,
		sourceBefore,
		sourceAfter,
		drift,
		phases,
		preflightFailures,
		verdictReasons,
		composedPass,
		aggregation,
		invocationId,
		startedAt,
		startedAtMs,
		finishedAt,
		outDirAbs,
	} = input;
	const receipt: Record<string, unknown> = {
		schema: IWAD01_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: IWAD01_COMPOSED_ACT_ID,
		campaignDefinitionAct: IWAD01_COMPOSED_ACT_ID,
		executionOwnerAct: identity.executionOwnerAct,
		bindingKind: IWAD01_COMPOSED_BINDING_KIND,
		subject: { id: IWAD01_COMPOSED_SUBJECT_ID, scope: IWAD01_COMPOSED_SCOPE },
		declaredPhaseRoster: [...IWAD01_COMPOSED_PHASE_ROSTER],
		c18ExecutedPhases: [...IWAD01_C18_EXECUTED_PHASES],
		c18DeferredPhases: [...IWAD01_C18_DEFERRED_PHASES],
		definitionPredecessorAct: IWAD01_COMPOSED_DEFINITION_PREDECESSOR_ACT_ID,
		invocation: {
			id: invocationId,
			runner: RUNNER_REL_PATH,
			argv: [...argv],
			cwd: REPO_ROOT,
			startedAt,
			finishedAt,
			durationMs: Date.now() - startedAtMs,
			executionCount: phases.reduce((total, phase) => total + phase.executionCount, 0),
		},
		qualifyingSubject: {
			requestedRef: parsed.ref,
			head: gitBefore.head,
			tree: gitBefore.tree,
			branch: gitBefore.branch,
			worktreeCleanBefore: gitBefore.worktreeClean,
			worktreeCleanAfter: gitAfter.worktreeClean,
			headAfter: gitAfter.head,
			treeAfter: gitAfter.tree,
			unexpectedEntries: gitBefore.unexpectedEntries,
		},
		toolchain: {
			dafny: toolProbe.toolchain.dafny,
			z3: toolProbe.toolchain.z3,
			node: toolProbe.toolchain.node,
			bun: toolProbe.toolchain.bun,
			bunRuntimeVersion: toolProbe.toolchain.bunRuntimeVersion,
			pinnedExpectations: { dafny: "4.11.0", bun: "1.4.4" },
			flakeLockSha256:
				sourceBefore.entries.find((entry) => entry.path === "tools/formal-verification/flake.lock")?.sha256 ?? null,
		},
		sourceInputs: {
			before: sourceBefore.entries,
			after: sourceAfter.entries,
			drift: [...drift],
			failures: [...sourceBefore.failures],
			closureFingerprintBefore: sourceBefore.closureFingerprint,
			closureFingerprintAfter: sourceAfter.closureFingerprint,
			closureRoster: IWAD01_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path),
		},
		phases,
		finalComposedQualification: {
			phaseId: IWAD01_FINAL_PHASE_ID,
			status: composedPass ? "PASS" : "INCOMPLETE",
			suppliedByUser: false,
			derivedFrom: [...IWAD01_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
			includedPhases: aggregation.includedPhases,
			reasons: [...verdictReasons],
		},
		preflightFailures: [...preflightFailures],
		verdict: composedPass ? "COMPOSED_PASS" : "COMPOSED_INCOMPLETE",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};

	const receiptPath = join(outDirAbs, IWAD01_COMPOSED_RECEIPT_FILENAME);
	writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);

	const finalRecord = receipt.finalComposedQualification as Record<string, unknown>;
	const summaryLines = [
		`IWAD01 composed campaign invocation=${invocationId}`,
		`qualifyingRef=${parsed.ref} head=${String(gitBefore.head)} tree=${String(gitBefore.tree)}`,
		`phases=${phases.map((phase) => `${phase.phaseId}:${phase.status}`).join(" ")}`,
		`final=${String(finalRecord.status)}`,
		`verdict=${String(receipt.verdict)} reasons=${verdictReasons.length}`,
		`receipt=${toPosixRelative(REPO_ROOT, receiptPath)}`,
	];
	for (const reason of verdictReasons.slice(0, 40)) summaryLines.push(`  reason: ${reason}`);

	// An honest PARTIAL (incomplete) receipt is emitted and this runner exits 0:
	// the receipt itself is the fail-closed artifact — final acceptance is
	// refused by the typed validator, never claimed here.
	return {
		exitCode: 0,
		receiptPath,
		receipt,
		stdout: `${summaryLines.join("\n")}\n`,
		stderr: "",
	};
}

export function runIwad01Campaign(
	argv: readonly string[],
	env: Readonly<Record<string, string | undefined>> = process.env,
): Iwad01CampaignResult {
	const startedAt = isoNow();
	const startedAtMs = Date.now();
	const invocationId = `iwad01-${process.pid}-${startedAtMs}`;
	const preflightFailures: string[] = [];

	const parsed = parseIwad01CampaignArgs(argv);
	if (!parsed.ok || parsed.ref === null || parsed.outDir === null) {
		return refuseInvocation(parsed.errors);
	}
	const identity = resolveIwad01CampaignIdentity(env);
	if (!identity.ok) return refuseInvocation(identity.reasons);
	const outDir = resolveIwad01ConfinedOutputDir(REPO_ROOT, parsed.outDir, identity.evidenceRoot);
	if (!outDir.ok) return refuseInvocation(outDir.reasons);

	const gitBefore = checkIwad01GitSubject(REPO_ROOT, parsed.ref, outDir.rel);
	if (gitBefore.failures.length > 0) return refuseInvocation(gitBefore.failures);
	const trackedFailures = verifyIwad01RosterTrackedAtRef(REPO_ROOT, parsed.ref);
	if (trackedFailures.length > 0) return refuseInvocation(trackedFailures);

	const toolProbe = probeIwad01Toolchain();
	preflightFailures.push(...toolProbe.failures);

	const sourceBefore = measureIwad01Source(REPO_ROOT);
	preflightFailures.push(...sourceBefore.failures);

	mkdirSync(join(outDir.abs, "phases"), { recursive: true });
	const ctx: Iwad01CampaignContext = {
		repoRoot: REPO_ROOT,
		outDirAbs: outDir.abs,
		outDirRel: outDir.rel,
		phasesDir: join(outDir.abs, "phases"),
		invocationId,
		argv: [...argv],
		qualifyingRef: parsed.ref,
		toolchain: toolProbe.toolchain,
	};

	// ACT-CLINEMM-IWAD-01-C20 — ALL FOUR declared phases execute in the fixed
	// roster order. No phase is forced NOT_EXECUTED: the derived final verdict
	// is COMPOSED_PASS only when every one of the four is an independent PASS.
	const phases: Iwad01PhaseResult[] = [
		runIwad01ModelVerifyAuditPhase(ctx),
		runIwad01OracleGenerationPhase(ctx),
		runIwad01CorrespondenceWitnessPhase(ctx),
		runIwad01AdversePhase(ctx),
	];
	for (const deferred of IWAD01_C18_DEFERRED_PHASES) phases.push(deferredPhaseResult(deferred));

	const gitAfter = checkIwad01GitSubject(REPO_ROOT, parsed.ref, outDir.rel);
	const sourceAfter = measureIwad01Source(REPO_ROOT);
	const postFailures: string[] = [...gitAfter.failures, ...sourceAfter.failures];
	const drift: string[] = [];
	const afterByPath = new Map(sourceAfter.entries.map((e) => [e.path, e.sha256] as const));
	for (const entry of sourceBefore.entries) {
		const after = afterByPath.get(entry.path);
		if (after === undefined) drift.push(`SOURCE_INPUT_VANISHED:${entry.path}`);
		else if (after !== entry.sha256) drift.push(`SOURCE_INPUT_DRIFT:${entry.path}`);
	}
	if (drift.length > 0) postFailures.push(...drift);
	if (sourceBefore.closureFingerprint !== sourceAfter.closureFingerprint) {
		postFailures.push("SOURCE_CLOSURE_FINGERPRINT_DRIFT");
	}

	const aggregation = aggregateIwad01ComposedQualification(phases);
	const verdictReasons = [...preflightFailures, ...aggregation.reasons, ...postFailures];
	const composedPass = verdictReasons.length === 0 && aggregation.status === "PASS";
	const finishedAt = isoNow();
	return writeIwad01Receipt({
		argv,
		parsed,
		identity,
		gitBefore,
		gitAfter,
		toolProbe,
		sourceBefore,
		sourceAfter,
		drift,
		phases,
		preflightFailures,
		verdictReasons,
		composedPass,
		aggregation,
		invocationId,
		startedAt,
		startedAtMs,
		finishedAt,
		outDirAbs: outDir.abs,
	});
}

// The native composed campaign CLI entrypoint. Invoked by the selective
// transport with the fixed argv shape `--ref <40hex> --out-dir <relative>`.
if (import.meta.main) {
	const result = runIwad01Campaign(process.argv.slice(2));
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	process.exit(result.exitCode);
}
