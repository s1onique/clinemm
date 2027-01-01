/**
 * ACT-CLINEMM-VTK-CQ-03 — deterministic SELECTIVE requalification workflow.
 *
 * DEVELOPMENT-ONLY. Adjacent to the incumbent read-only status authority
 * (`freshness-status.ts`), which remains the SOLE freshness decision-maker: this
 * module only consumes its observations and re-runs its evaluation over an
 * in-memory candidate snapshot to validate an acceptance.
 *
 * Default mode is a READ-ONLY PLAN. Actual execution requires an explicit
 * `--execute` flag AND an explicit `--select` subject. It never schedules, never
 * polls, never retries, never activates CI and never commits on the operator's
 * behalf. The flag authorises eligible runs in the selected bounded batch only.
 *
 * Supported route roster (frozen for this ACT): ONLY the incumbent canonical
 * gate-KERNEL receipt routes (`tools/formal-verification/qualify.sh --kernel
 * <id>`) whose registration declares a COMPLETE required-input closure. Every
 * other class is unsupported and is recorded with its reason (see
 * `unsupportedClassReason`). No generic interpreter or execution framework.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative, resolve, sep } from "node:path";
import { KERNELS } from "../gate/kernels.ts";
import {
	IWAD01_COMPOSED_BINDING_KIND,
	IWAD01_TRANSPORT_EVIDENCE_ROOT,
	IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ENV,
} from "../verification/iwad01.composed.campaign.ts";
import {
	TDI01_C3_COMPOSED_EVIDENCE_ROOT,
	TDI01_C3_COMPOSED_SCOPE,
	TDI01_C3_COMPOSED_SUBJECT_ID,
} from "../verification/tdi01c3.composed.roster.ts";
import {
	TWL_TL01_COMPOSED_SCOPE,
	TWL_TL01_COMPOSED_SUBJECT_ID,
} from "../verification/twl-tl01.composed.campaign.ts";
import {
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_TRANSPORT_EVIDENCE_ROOT,
	SDT02_TRANSPORT_EVIDENCE_ROOT_ENV,
	SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	SDT02_TRANSPORT_EXECUTION_OWNER_ENV,
} from "../verification/sdt02.composed.campaign.ts";
import {
	SDT05_TRANSPORT_EVIDENCE_ROOT,
	SDT05_TRANSPORT_EVIDENCE_ROOT_ENV,
	SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	SDT05_TRANSPORT_EXECUTION_OWNER_ENV,
} from "../verification/sdt05.composed.campaign.ts";
import { ctx01c6IsConfinedRelativePath } from "../verification/ctx01c5.model-segments.ts";
import { CTX01C2_EXECUTION_OWNER_ACT_ID } from "../verification/ctx01c2.composed.campaign.ts";
import { ALM05_EXECUTION_OWNER_ACT_ID } from "../verification/alm05.composed.campaign.ts";
import { buildCanonicalObservation } from "./canonical-artifact-binding.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	type ComposedProofParseOutcome,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import { CTX01C2_COMPOSED_BINDING_KIND } from "./ctx01c2.composed.receipt.ts";
import { ALM05_RECEIPT_BINDING_KIND } from "./alm05.composed.receipt.ts";
import {
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
	parseExternalDependencyCommitment,
	verifyExternalDependencyContents,
	verifyResolverCorrespondence,
} from "./external-dependency-commitment.ts";
import {
	type AcceptedReceiptEntry,
	type AcceptedReceiptIndex,
	composedEvidenceView,
	composedInvocationRootReason,
	composedProvenance,
	evaluateStatus,
	FixtureSnapshot,
	GitSnapshot,
	inputClosureFingerprint,
	loadAcceptedReceiptIndex,
	parseCanonicalArtifactReceipt,
	parseGateKernelReceipt,
	type ReceiptSelection,
	type Snapshot,
	type SnapshotOverride,
	type StatusReport,
	SUPPRESSED_OBSERVER,
	type SubjectObservation,
	sha256Hex,
	type TypedReason,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	buildRegistrations,
	type CanonicalCompiledArtifactBinding,
	ESPC02_CANONICAL_SCOPE,
	ESPC02_COMPOSED_ENTRYPOINT,
	ESPC02_COMPOSED_REQUIRED_INPUTS,
	ESPC02_REQUIRED_PHASE_SCOPES,
	ESPC02_SUBJECT_ID,
	CTX01C2_CANONICAL_SCOPE,
	CTX01C2_SUBJECT_ID,
	type EspcComposedProofReceiptBinding,
	GATE_FLAKE_LOCK_PATH,
	GATE_PINNED_DAFNY_VERSION,
	GATE_PINNED_NODE_MAJOR,
	GATE_PINNED_SOLVER_VERSION,
	GATE_QUALIFY_ENTRY,
	type GateKernelBinding,
	IEBC01_C9_CANONICAL_SCOPE,
	IEBC01_C9_SUBJECT_ID,
	IWAD01_CANONICAL_SCOPE,
	IWAD01_COMPOSED_ENTRYPOINT,
	IWAD01_SUBJECT_ID,
	type Registration,
	SDT02_CANONICAL_SCOPE,
	SDT02_COMPOSED_ENTRYPOINT,
	SDT02_SUBJECT_ID,
	SDT05_CANONICAL_SCOPE,
	SDT05_COMPOSED_ENTRYPOINT,
	SDT05_SUBJECT_ID,
	VTK10_CANONICAL_EVIDENCE_ROOT,
	VTK10_CANONICAL_REPOSITORY_ENTRYPOINT,
	VTK10_CANONICAL_SCOPE,
	VTK10_CANONICAL_SUBJECT_ID,
} from "./registrations.ts";
import { SDT05_COMPOSED_BINDING_KIND } from "./sdt05.composed.receipt.ts";

export const SELECTIVE_SCHEMA = "cq03-selective-requalification-v1";
export const SELECTIVE_POLICY_VERSION = "cq03-selective-policy-v1";
export const SELECTIVE_ACCEPTED_BY_ACT =
	"ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION";

/**
 * F2 — the designated ACT-owned evidence root for successor receipts. Every
 * successor receipt written by this CLI MUST live inside it.
 */
export const SELECTIVE_ACT_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-VTK-CQ-03-C1-SELECTIVE-REQUALIFICATION-PUBLICATION-INTEGRITY";

/**
 * ACT-CLINEMM-VTK-CQ-05-C6 — the C6 ACT-owned evidence root, admitted as a
 * third confined destination so the genuine source-drift-rebinding campaign
 * writes its receipts/raw phase evidence into its OWN newly created ACT root
 * (historical, sealed roots are never written).
 */
export const SELECTIVE_CQ05_C6_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-VTK-CQ-05-C6-SOURCE-DRIFT-REBINDING-AND-GENUINE-REQUALIFICATION";

/**
 * ACT-CLINEMM-CQ-06-C2-C1 — the CQ-06-C2-C1 ACT-owned evidence root, admitted as
 * a fourth exact confined destination so the genuine renewal-budget candidate
 * qualification writes its receipt into its OWN newly created ACT root. Sealed
 * historical roots are never written: admitting this path authorizes writing
 * ONLY inside this root and never inside an older one.
 */
export const SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C1-RENEWAL-BUDGET-ACCEPTED-CURRENT-CLOSURE-01";

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — successor receipts may also be confined to the
 * canonical-artifact ACT evidence root. All roots are ACT-owned and sealed
 * historical roots are never written; the canonical route writes only under the
 * CQ-05-C1 root, and the C6 campaign only under the C6 root.
 */
/**
 * ACT-CLINEMM-ESPC-03-C1-C14-C2 — the ESPC selective-route ACT-owned evidence
 * root for THIS act. Admitted as the exact confined destination so this act's
 * genuine selective composed campaign + accepted-index publication writes into
 * its OWN newly created ACT root. Sealed historical roots are never written.
 */
export const SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01";

/**
 * ACT-CLINEMM-ESPC-03-C1-C14-C2 — the C14 ESPC composed-proof destination.
 *
 * The C14 act executed and accepted the incumbent ESPC-02 baseline in this
 * root. After this act rebinds the fresh ESPC owner/destination the C14 root is
 * conserved verbatim as READ-ONLY historical custody: it is deliberately NOT in
 * `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`, so this act can never write into it, and
 * its receipt is read only under the C14 historical read context. A sibling,
 * arbitrary, traversal or symlinked path remains unconfined.
 */
export const SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01";

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — the PREVIOUS (C1-C1) ESPC composed-proof
 * destination.
 *
 * It is conserved verbatim as READ-ONLY historical custody: it is deliberately
 * NOT in `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`, so no act can write into it.
 */
export const SELECTIVE_ESPC_HISTORICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1-ESPC-SELECTIVE-ROUTE-AND-ACCEPTED-CURRENT-CLOSURE-01";

/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the SDT-05 composed-proof ACT-owned evidence
 * root. Admitted as the exact confined destination for THIS act's genuine
 * selective composed campaign + accepted-index publication. Every sealed
 * historical SDT-05 root (the C3-C1-C1 source closure, the C3-C2 transport
 * acceptance, the C3-C2-C1 post-integration renewal and the C3-C2-C2
 * post-SDT06 renewal) is READ-ONLY custody: this act writes ONLY inside its own
 * root, never inside an older one and never through a wildcard.
 */
export const SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01";

/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2 — the SDT-02 composed-proof ACT-owned evidence root.
 * Admitted as the exact confined destination for THIS act's genuine selective
 * composed campaign + accepted-index publication. The sealed historical SDT-02
 * root (the C3-C3-C1-C1 standalone source closure) is READ-ONLY custody: this
 * act writes ONLY inside its own root, never inside an older one and never
 * through a wildcard.
 */
export const SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01";

/**
 * ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01
 * — the CURRENT IWAD-01 composed-proof ACT-owned evidence root. Admitted as the
 * exact confined destination so the IWAD selective composed route writes ONLY
 * strictly below its own root (never a sibling/ancestor and never a sealed
 * historical root such as the C6/C7/C15/C16/C17/C18/C19 evidence roots).
 */
export const SELECTIVE_IWAD01_TRANSPORT_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01";

/**
 * ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01 —
 * the PREVIOUS IWAD-01 composed-proof destination (three phases executed,
 * ADVERSE deferred, never finally accepted). Conserved verbatim as READ-ONLY
 * historical custody: it is deliberately NOT in
 * `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`, so no act can write into it.
 */
export const SELECTIVE_IWAD01_C19_HISTORICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C19-Q-COVERAGE-AND-NATIVE-RECEIPT-ADMISSION-INTEGRITY-01";

/**
 * ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01 —
 * the PREVIOUS IWAD-01 composed-proof destination (COMPOSED_INCOMPLETE, never
 * finally accepted). Conserved verbatim as READ-ONLY historical custody: it is
 * deliberately NOT in `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`, so no act can write
 * into it.
 */
export const SELECTIVE_IWAD01_C18_HISTORICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01";

/**
 * ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01 —
 * the PREVIOUS IWAD-01 composed-proof destination. Conserved verbatim as
 * READ-ONLY historical custody: it is deliberately NOT in
 * `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`, so no act can write into it.
 */
export const SELECTIVE_IWAD01_C17_HISTORICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C17-NATIVE-CQ-REGISTRATION-ADMISSION-AND-FIRST-PHASE-01";

/**
 * ACT-CLINEMM-CQ-06-C4-C1 — the VTK-03 dual-scope ACT-owned evidence root.
 * Admitted as the FIFTH exact confined composed/gate-kernel destination so this
 * act's genuine selective qualification + accepted-index publication for both
 * VTK-03 scopes writes into its OWN newly created ACT root (classification/,
 * decision/, conditional renewal-budget/). Every sealed historical root is
 * READ-ONLY custody: this act writes ONLY inside its own root, never inside an
 * older one and never through a wildcard.
 */
export const SELECTIVE_CQ06_C4_C1_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C1-VTK03-DUAL-SCOPE-MANDATORY-CQ-ENROLLMENT-01";

/**
 * ACT-CLINEMM-CQ-06-C4-C2 — the VTK-04 supersession + VTK-06 dual first-acceptance
 * ACT-owned evidence root. Admitted as the SIXTH exact confined composed/gate-kernel
 * destination so this act's genuine selective qualification + accepted-index
 * publication writes into its OWN newly created ACT root (editor-auto-approval/,
 * local-receipt-gate/, local-observed-subject/). Every sealed historical root is
 * READ-ONLY custody: this act writes ONLY inside its own root, never inside an
 * older one and never through a wildcard.
 */
export const SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C2-VTK04-VTK06-MANDATORY-CQ-ENROLLMENT-01";

/**
 * ACT-CLINEMM-CQ-06-C4-C3 — the VTK-07 + VTK-10 remaining-supported-route
 * ACT-owned evidence root. Admitted as the next exact confined destination so
 * this act's genuine selective qualification + accepted-index publication writes
 * into its OWN newly created ACT root (vtk07/, vtk10/). Every sealed historical
 * root is READ-ONLY custody: this act writes ONLY inside its own root, never
 * inside an older one and never through a wildcard.
 */
export const SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-VTK07-VTK10-REMAINING-SUPPORTED-ROUTE-MANDATORY-ENROLLMENT-01";

/**
 * ACT-CLINEMM-CQ-06-C4-C3-C2 — the VTK-10 canonical qualification + eleven-subject
 * mandatory-cohort activation ACT-owned evidence root. Admitted as the NEXT exact
 * confined destination so this act's genuine canonical compiled-artifact
 * qualification for VTK-10 writes into its OWN newly created ACT root (vtk10/).
 * Every sealed historical root is READ-ONLY custody: this act writes ONLY inside
 * its own root, never inside an older one and never through a wildcard.
 */
export const SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C2-VTK10-CANONICAL-QUALIFICATION-AND-ELEVEN-SUBJECT-ACTIVATION-01";

/**
 * ACT-CLINEMM-CQ-06-C4-C3-C3 — the SDT-02 + SDT-05 integrated drift renewal and
 * eleven-subject activation ACT-owned evidence root. Admitted as the NEXT exact
 * confined destination so this act's genuine selective composed renewals for
 * SDT-05 and SDT-02 write into their OWN newly created ACT root (sdt05/, sdt02/).
 * Every sealed historical root is READ-ONLY custody: this act writes ONLY inside
 * its own root, never inside an older one and never through a wildcard.
 */
export const SELECTIVE_CQ06_C4_C3_C3_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01";

/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01)
 * — the TL01 ACT-owned evidence root. Admitted as the exact confined composed
 * destination so THIS act's genuine selective composed qualification of the
 * TL01 terminal-liveness-and-qualification-admission subject writes ONLY into
 * its own newly created episodic root. Every sealed historical root remains
 * READ-ONLY custody: this act writes ONLY inside its own root, never inside an
 * older one and never through a wildcard.
 */
export const SELECTIVE_TWL01_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01";

/**
 * ACT-CLINEMM-IEBC-01-C9-C3 — the IEBC composed family ACT-owned evidence root.
 * Admitted as the exact confined composed destination so THIS act's genuine
 * selective composed qualification of the `iebc01.c9.composed` subject writes
 * ONLY into its own newly created episodic root. Every sealed historical root
 * remains READ-ONLY custody: this act writes ONLY inside its own root, never
 * inside an older one and never through a wildcard.
 *
 * ACT-CLINEMM-IEBC-01-C9-C3 — NARROW transition: C9-C2 is now a REAL accepted
 * predecessor, so its root is conserved verbatim as READ-ONLY historical
 * custody and is deliberately NO LONGER an admitted fresh write destination
 * (it is not in the allow-list). Its receipt is read only under the exact
 * historical read context. The admitted root MOVES to this act's own root;
 * nothing else in the allow-list changes.
 */
export const SELECTIVE_IEBC01_C9_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IEBC-01-C9-C3-COLLECTOR-TO-ORACLE-EXECUTION-BINDING-AND-NATIVE-CURRENT-RENEWAL-01";

/**
 * ACT-CLINEMM-IEBC-01-C9-C3 — the PREVIOUS (C9-C2) IEBC composed destination,
 * which accepted the incumbent baseline. Conserved as READ-ONLY historical
 * custody: deliberately NOT admitted as a write destination.
 */
export const SELECTIVE_IEBC01_C9_C2_HISTORICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01";

/**
 * ACT-CLINEMM-TDI-01-C3 — the bounded TDI composed family ACT-owned evidence root.
 * Admitted as the exact confined composed destination so THIS act's selective
 * composed qualification of `tdi01c3.trusted-toolchain-dependency-injection`
 * writes ONLY into its own root.
 */
export const SELECTIVE_TDI01_C3_EVIDENCE_ROOT = TDI01_C3_COMPOSED_EVIDENCE_ROOT;

/**
 * ACT-CLINEMM-CTX-01-C2 — the CTX composed destination: that act's own
 * evidence root. It is the ONLY admitted fresh write destination for the CTX
 * subject and is confined to the CTX campaign's declared structure. No
 * incumbent family root is re-interpreted, moved or removed.
 */
export const SELECTIVE_CTX01_C2_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01";

/**
 * ACT-CLINEMM-CTX-01-C4 (QD02) — the FRESH CTX write destination admitted in
 * the closed selective allowlist. The C4 rebinding replaces ONLY the CTX fresh
 * root; every foreign root is conserved untouched.
 */
export const SELECTIVE_CTX01_C4_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CTX-01-C4-TOOLCHAIN-RECEIPT-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01";

/**
 * ACT-CLINEMM-CTX-01-C5 — the FRESH CTX write destination. The C5 rebinding
 * replaces ONLY the CTX fresh root (the C4 root produced no successful receipt
 * and stays a sealed read-only diagnostic root); every foreign root is
 * conserved untouched.
 */
export const SELECTIVE_CTX01_C5_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-CTX-01-C5-BOUNDED-SEGMENT-QUALIFICATION-AND-NATIVE-CURRENT-CLOSURE-01";

/**
 * ACT-CLINEMM-CTX-01-C7 (Q03) — the SINGLE fresh CTX write destination admitted
 * in the closed selective allowlist. The C7 identity replaces ONLY the CTX
 * fresh root: the C5/C6 roots become sealed historical read-only contexts and
 * every foreign root is conserved untouched.
 */
export const SELECTIVE_CTX01_C7_EVIDENCE_ROOT = `.factory/evidence/${CTX01C2_EXECUTION_OWNER_ACT_ID}`;

/**
 * ACT-CLINEMM-ALM-05-C8 — the SINGLE fresh ALM-05 write destination admitted in
 * the closed selective allowlist. It is confined to THIS act's own evidence
 * root; every foreign root is conserved untouched.
 */
export const SELECTIVE_ALM05_EVIDENCE_ROOT = `.factory/evidence/${ALM05_EXECUTION_OWNER_ACT_ID}`;

/**
 * The SEALED CTX historical root. It is deliberately NOT admitted as a fresh
 * write destination: no C4 execution may write into the previously sealed C2
 * root. It remains readable only through the exact-tuple historical context.
 */
export const SELECTIVE_CTX01_C2_SEALED_EVIDENCE_ROOT = SELECTIVE_CTX01_C2_EVIDENCE_ROOT;

export const SELECTIVE_ALLOWED_EVIDENCE_ROOTS = [
	SELECTIVE_ACT_EVIDENCE_ROOT,
	VTK10_CANONICAL_EVIDENCE_ROOT,
	SELECTIVE_CQ05_C6_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C2_C1_EVIDENCE_ROOT,
	SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
	SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT,
	SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C4_C1_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C4_C3_C3_EVIDENCE_ROOT,
	SELECTIVE_IWAD01_TRANSPORT_EVIDENCE_ROOT,
	SELECTIVE_TWL01_EVIDENCE_ROOT,
	SELECTIVE_IEBC01_C9_EVIDENCE_ROOT,
	SELECTIVE_TDI01_C3_EVIDENCE_ROOT,
	SELECTIVE_CTX01_C7_EVIDENCE_ROOT,
	SELECTIVE_ALM05_EVIDENCE_ROOT,
] as const;

/**
 * F3 — documented, machine-readable CLI exit codes.
 *
 *   0  OK: read-only plan produced (PLAN_ONLY), CURRENT reused (REUSE_CURRENT),
 *      or a valid candidate receipt/index prepared in the working tree
 *      (CANDIDATE_PREPARED — NOT a committed acceptance, NOT a CURRENT claim).
 *   1  QUALIFICATION/PUBLICATION FAILURE: the run failed, the candidate was
 *      invalid, the execution context drifted, or publication conflicted/failed.
 *   2  INVALID ARGUMENTS: malformed request, unsupported batch/multi-selection,
 *      excessive execution limit, unconfined receipt destination.
 *   3  BLOCKED: the selected subject is unsupported, not ready, dependency
 *      blocked, dry-run only or refused before any invocation. Zero invocations.
 */
export const SELECTIVE_EXIT_OK = 0;
export const SELECTIVE_EXIT_QUALIFICATION_FAILURE = 1;
export const SELECTIVE_EXIT_INVALID_ARGUMENTS = 2;
export const SELECTIVE_EXIT_BLOCKED = 3;

/** F3 — the exact stage a CLI invocation reached. */
export type CliStage =
	| "INVALID_ARGUMENTS"
	| "PLAN_ONLY"
	| "REUSE_CURRENT"
	| "CANDIDATE_PREPARED"
	| "BLOCKED"
	| "FAILED";

export type SelectionAction = "REUSE" | "RUN_CANDIDATE" | "DIAGNOSE" | "REPORT";

/** A fixed, repository-owned, allowlisted selector-to-entrypoint mapping. */
export interface SupportedRoute {
	readonly subjectId: string;
	readonly selectorKind: "kernel" | "canonical-artifact" | "composed-proof";
	readonly selectorValue: string;
	readonly entrypoint: string;
	readonly argv: readonly string[];
}

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — ESPC composed-proof argv.
 *
 * The argv is repository-owned and FIXED in shape: the only dynamic tokens are
 * the RESOLVED 40-hex qualifying subject commit and the fresh ACT-owned
 * invocation subdirectory, both computed by this module. Nothing from a receipt,
 * manifest, status, CLI string or filename is ever interpolated into argv.
 */
export const ESPC02_COMPOSED_ARGV_HEAD_TOKEN = "<resolved-qualifying-head>";
export const ESPC02_COMPOSED_ARGV_OUTDIR_TOKEN = "<act-invocation-dir>";

/**
 * ACT-CLINEMM-CTX-01-C7 (Q03) — the MINIMAL CTX-only segment-evidence overlay.
 *
 * The CTX receiving parser reads the frozen segment plan, each accepted
 * attempt's manifest and every referenced raw artifact from the CANONICAL C7
 * ACT evidence root (`<ACT_ROOT>/segment-plan.json`,
 * `<ACT_ROOT>/segments/<segmentId>/<attemptId>/...`). Those files are NOT in
 * `phases[].artifacts[]` (that roster is the invocation root), so without this
 * handoff the candidate snapshot cannot observe them.
 *
 * Confinement: the ACT root is the declared canonical C7 root and every
 * relative path comes from a validated confined grammar, so no traversal, no
 * absolute path and no repo-root decoy can enter the overlay. The bytes are
 * the ACTUAL working-tree bytes, never a re-serialisation.
 */
function ctx01c7SegmentOverlayTexts(
	readFileIfExists: ((path: string) => string | null) | undefined,
): Record<string, string> {
	const out: Record<string, string> = {};
	if (readFileIfExists === undefined) return out;
	const actRoot = SELECTIVE_CTX01_C7_EVIDENCE_ROOT;
	const planKey = `${actRoot}/segment-plan.json`;
	const planText = readFileIfExists(planKey);
	if (planText === null) return out;
	out[planKey] = planText;
	let plan: { segments?: { segmentId?: unknown }[] };
	try {
		plan = JSON.parse(planText) as { segments?: { segmentId?: unknown }[] };
	} catch {
		return out;
	}
	for (const seg of plan.segments ?? []) {
		const segId = seg?.segmentId;
		if (typeof segId !== "string" || !ctx01c6IsConfinedRelativePath(segId)) continue;
		for (const attempt of ["attempt-1", "attempt-2", "attempt-3"]) {
			const attemptRel = `segments/${segId}/${attempt}`;
			const manifestKey = `${actRoot}/${attemptRel}/manifest.json`;
			const manifestText = readFileIfExists(manifestKey);
			if (manifestText === null) continue;
			out[manifestKey] = manifestText;
			let manifest: {
				rawStdout?: { relativePath?: unknown };
				rawStderr?: { relativePath?: unknown };
				arms?: { rawStdout?: { relativePath?: unknown }; rawStderr?: { relativePath?: unknown } }[];
				baseline?: {
					rawStdout?: { relativePath?: unknown };
					rawStderr?: { relativePath?: unknown };
				};
			};
			try {
				manifest = JSON.parse(manifestText) as typeof manifest;
			} catch {
				continue;
			}
			const bindings: { relativePath?: unknown }[] = [];
			if (manifest.rawStdout !== undefined) bindings.push(manifest.rawStdout);
			if (manifest.rawStderr !== undefined) bindings.push(manifest.rawStderr);
			// ACT-CLINEMM-CTX-01-C10 (R02): the MANDATORY green executable
			// baseline's retained raw streams are segment evidence too. Without
			// them in the overlay the candidate snapshot cannot observe the
			// baseline, so a differential label would rest on bytes the
			// receiving side never saw.
			if (manifest.baseline?.rawStdout !== undefined) {
				bindings.push(manifest.baseline.rawStdout);
			}
			if (manifest.baseline?.rawStderr !== undefined) {
				bindings.push(manifest.baseline.rawStderr);
			}
			for (const arm of manifest.arms ?? []) {
				if (arm?.rawStdout !== undefined) bindings.push(arm.rawStdout);
				if (arm?.rawStderr !== undefined) bindings.push(arm.rawStderr);
			}
			for (const binding of bindings) {
				const rel = binding?.relativePath;
				if (!ctx01c6IsConfinedRelativePath(rel)) continue;
				const key = `${actRoot}/${rel}`;
				const text = readFileIfExists(key);
				if (text !== null) out[key] = text;
			}
		}
	}
	return out;
}

/** Resolve the fixed composed-proof argv for a real qualifying subject. */
export function resolveComposedProofArgv(
	commit: string | null,
	outDirRel: string | null,
): readonly string[] | null {
	if (commit === null || !/^[0-9a-f]{40}$/.test(commit)) return null;
	const outDir = outDirRel === null ? null : normalizeRelativePath(outDirRel);
	if (outDir === null) return null;
	return ["--ref", commit, "--out-dir", outDir];
}

/**
 * The fresh ACT-owned invocation subdirectory of a composed-proof run: strictly
 * inside the confined ACT evidence root and derived from the resolved subject
 * commit, so a new committed subject yields a new directory and an existing one
 * is never reused.
 */
export function composedProofInvocationOutDir(
	evidenceRoot: string,
	commit: string | null,
): string | null {
	const root = normalizeRelativePath(evidenceRoot);
	if (root === null) return null;
	if (commit === null || !/^[0-9a-f]{40}$/.test(commit)) return null;
	return `${root}/invocation-${commit.slice(0, 12)}`;
}

/**
 * Freeze the supported route roster: ONLY incumbent canonical gate-kernel
 * receipt routes with a COMPLETE registered required-input closure. The argv is
 * BUILT from the repository-owned kernel id — never parsed from, or executed
 * out of, receipt/manifest/status/filename content.
 */
export function supportedRouteRoster(
	registrations: readonly Registration[] = buildRegistrations(),
): readonly SupportedRoute[] {
	const out: SupportedRoute[] = [];
	for (const reg of registrations) {
		if (reg.kind !== "GATE_KERNEL") continue;
		const binding = reg.binding;
		if (binding === null || binding.kind !== "gate-canonical-receipt-json")
			continue;
		if (!hasCompleteRequiredInputClosure(binding)) continue;
		const prefix = "vtk-kernel.";
		if (!reg.subjectId.startsWith(prefix)) continue;
		const kernelId = reg.subjectId.slice(prefix.length);
		if (!KERNELS.some((k) => k.kernelId === kernelId)) continue;
		out.push({
			subjectId: reg.subjectId,
			selectorKind: "kernel",
			selectorValue: kernelId,
			entrypoint: GATE_QUALIFY_ENTRY,
			argv: ["--kernel", kernelId],
		});
	}
	// ACT-CLINEMM-VTK-CQ-05-C1 — ONE allowlisted canonical compiled-artifact route:
	// the VTK-10 subject with a complete typed canonical binding. The argv/entrypoint
	// are repository-owned constants, never derived from receipt/status content.
	const VTK10_SUBJECT_ID = "vtk10.elm-obligation-eligibility";
	for (const reg of registrations) {
		if (reg.subjectId !== VTK10_SUBJECT_ID) continue;
		const binding = reg.binding;
		if (binding === null || binding.kind !== "canonical-compiled-artifact")
			continue;
		if (binding.requiredInputs.length === 0) continue;
		if (binding.qualificationScope !== reg.declaredScope) continue;
		out.push({
			subjectId: reg.subjectId,
			selectorKind: "canonical-artifact",
			selectorValue: reg.subjectId,
			entrypoint: VTK10_CANONICAL_REPOSITORY_ENTRYPOINT,
			argv: ["--emit-descriptor"],
		});
	}
	// ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — ONE allowlisted COMPOSED-PROOF route
	// family: the ESPC-02 subject whose registration carries the typed incumbent
	// binding, the EXACT subject/scope/schema, the complete nine-phase roster and
	// the complete imported whole-file source-input closure. The entrypoint and
	// the argv SHAPE are repository-owned; only the resolved qualifying commit and
	// the fresh ACT-owned invocation subdir are dynamic.
	// ACT-CLINEMM-CQ-06-C3-C2 — the SAME dispatch now also admits the SDT-05
	// composed family, keyed by its own registered binding discriminator. The
	// entrypoint comes from the family adapter (imported constant), never from a
	// receipt.
	for (const reg of registrations) {
		const binding = reg.binding;
		if (binding === null || !isComposedProofBindingKind(binding.kind)) continue;
		if (!hasCompleteComposedClosure(reg, binding)) continue;
		const family = composedProofFamilyFor(binding.kind);
		if (family === null) continue;
		out.push({
			subjectId: reg.subjectId,
			selectorKind: "composed-proof",
			selectorValue: reg.subjectId,
			entrypoint: family.entrypoint,
			argv: [
				"--ref",
				ESPC02_COMPOSED_ARGV_HEAD_TOKEN,
				"--out-dir",
				ESPC02_COMPOSED_ARGV_OUTDIR_TOKEN,
			],
		});
	}
	return out;
}

/**
 * The composed-proof closure must match the family's IMPORTED canonical
 * identities EXACTLY (subject, declared/qualification scope, schema + version,
 * ordered phase roster + derived final, phase-scope set, complete whole-file
 * source-input closure). Dispatched by the registered binding discriminator;
 * both known families are checked by the same shared contract.
 */
function hasCompleteComposedClosure(
	reg: Registration,
	binding: NonNullable<Registration["binding"]>,
): boolean {
	if (!isComposedProofBindingKind(binding.kind)) return false;
	return composedProofClosureMatches(
		reg,
		binding as unknown as Parameters<typeof composedProofClosureMatches>[1],
	);
}

/** The closure must declare the lockfile, both runners and the proof subjects. */
function hasCompleteRequiredInputClosure(binding: GateKernelBinding): boolean {
	if (binding.requiredInputs.length === 0) return false;
	const roles = new Set(binding.requiredInputs.map((i) => i.role));
	return (
		roles.has("overlay") &&
		roles.has("frozen-contract") &&
		roles.has("production-source") &&
		roles.has("lockfile") &&
		roles.has("runner")
	);
}

/**
 * Why every OTHER subject class is unsupported for this ACT. Recorded so the
 * roster is explicit rather than implied.
 */
export function unsupportedClassReason(reg: Registration): TypedReason | null {
	if (reg.kind === "GATE_KERNEL") {
		const b = reg.binding;
		if (b === null || b.kind !== "gate-canonical-receipt-json") {
			return {
				code: "UNSUPPORTED_ROUTE_UNKNOWN_BINDING",
				detail: reg.subjectId,
			};
		}
		if (!hasCompleteRequiredInputClosure(b)) {
			return {
				code: "UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE",
				detail: reg.subjectId,
			};
		}
		return null;
	}
	if (reg.kind === "GATE_TARGET") {
		return {
			code: "UNSUPPORTED_GATE_TARGET_ROUTE",
			detail: `${reg.subjectId}: target receipt text binding is not a gate-kernel receipt route; its receipt never records the load-bearing toolchain identity so the status authority cannot establish completeness (no CURRENT reachable)`,
		};
	}
	if (reg.kind === "ACT_LOCAL_QUALIFICATION") {
		const b = reg.binding;
		if (b !== null && b.kind === "canonical-compiled-artifact") {
			if (
				b.requiredInputs.length === 0 ||
				b.qualificationScope !== reg.declaredScope
			) {
				return {
					code: "UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE",
					detail: reg.subjectId,
				};
			}
			return null;
		}
		if (b !== null && isComposedProofBindingKind(b.kind)) {
			// ACT-CLINEMM-CQ-06-C3-C2 — the SAME closure contract for BOTH known
			// composed families, dispatched by the registered binding discriminator.
			if (!hasCompleteComposedClosure(reg, b)) {
				return {
					code: "UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE",
					detail: reg.subjectId,
				};
			}
			return null;
		}
		return {
			code: "UNSUPPORTED_ACT_LOCAL_COMPILED_ARTIFACT",
			detail: `${reg.subjectId}: legacy ACT-local manifest binding with an uncommitted compiled consumer artifact that is not commit-bound; route is a bespoke adapter, not a gate-kernel receipt route`,
		};
	}
	return {
		code: "UNSUPPORTED_NON_GATE_SUBJECT",
		detail: `${reg.subjectId}: no freshness binding and no registered requalification route`,
	};
}

/** Effective selected-environment preflight result (injectable for controls). */
export interface EnvironmentPreflight {
	readonly ok: boolean;
	readonly selectedEnvironment: string | null;
	readonly reasons: readonly TypedReason[];
}

/** A preflight that was never run cannot authorise execution. */
export const UNRUN_ENVIRONMENT_PREFLIGHT: EnvironmentPreflight = {
	ok: false,
	selectedEnvironment: null,
	reasons: [{ code: "ENVIRONMENT_PREFLIGHT_NOT_RUN" }],
};

export interface SelectivePlanOptions {
	readonly selected?: readonly string[];
	readonly execute?: boolean;
	readonly limit?: number;
	readonly environment?: EnvironmentPreflight;
	/** Injectable roster (W3 controls); defaults to the incumbent registrations. */
	readonly registrations?: readonly Registration[];
	/**
	 * ACT-CLINEMM-CQ-06-C4-C2 — the AUTHORITATIVE evaluated committed accepted-receipt
	 * index (`loadAcceptedReceiptIndex(snapshot)` of the SAME evaluated snapshot).
	 * Required context for the narrow VTK-04 fresh-supersession admission: when it is
	 * absent that admission refuses (no fallback to receipt bytes, environment
	 * overrides, caller JSON or the refusal's redacted tuple fields).
	 */
	readonly acceptedIndex?: AcceptedReceiptIndex;
}

export interface PlanEntry {
	readonly subjectId: string;
	readonly applicability: SubjectObservation["applicability"]["status"];
	readonly scope: string | null;
	readonly supported: boolean;
	readonly route: SupportedRoute | null;
	readonly supportedReason: TypedReason | null;
	readonly dependencies: readonly string[];
	readonly dependencyBlocker: string | null;
	readonly readiness: SubjectObservation["readiness"]["status"];
	readonly selectionAction: SelectionAction;
	readonly willExecute: boolean;
	readonly reasons: readonly TypedReason[];
}

export interface SelectivePlan {
	readonly schema: typeof SELECTIVE_SCHEMA;
	readonly policyVersion: typeof SELECTIVE_POLICY_VERSION;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly execute: boolean;
	readonly limit: number;
	readonly selected: readonly string[];
	readonly environment: EnvironmentPreflight;
	readonly entries: readonly PlanEntry[];
}

/** Reasons that mark an UNKNOWN subject as "the missing baseline is understood". */
const UNDERSTOOD_UNKNOWN_CODES = new Set([
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
]);

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — extra UNKNOWN reason codes that are UNDERSTOOD for a
 * canonical compiled-artifact binding only: the missing baseline IS the canonical
 * artifact descriptor that the supported route is about to acquire. This never
 * widens the understood set for any other registration class.
 */
const CANONICAL_UNDERSTOOD_UNKNOWN_CODES = new Set([
	"CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED",
	"RECEIPT_MISSING",
	"ACCEPTED_RECEIPT_MISSING",
	"ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
	// ACT-CLINEMM-VTK-CQ-05-C6 — a canonical compiled-artifact binding whose
	// historical baseline recorded inputs have genuinely moved (e.g. the
	// BRQ-induced Elm source drift) is STILL an understood UNKNOWN: the
	// registered canonical campaign binds a FRESH v2 descriptor to the ACTUAL
	// committed subject (bounded candidate source rebinding) and the acceptance
	// authority re-validates every recorded input against the committed subject.
	// This never widens any other registration class, and it does not weaken the
	// relevant-input-change REFUSAL: that is enforced on candidate acceptance
	// (recorded input != committed subject) and by the STALE path, not here.
	"INPUT_CHANGED",
]);

/**
 * ACT-CLINEMM-CQ-06-C2-C1 — SCOPE-LOCAL fresh-candidate admission.
 *
 * The single mandatory CQ subject `vtk-kernel.renewal-budget` has a genuinely
 * accepted historical receipt whose qualified subject commit is no longer
 * resolvable in the local Git object store, so the status authority cannot
 * establish CURRENT from it. For THIS EXACT subject AND declared scope ONLY,
 * that missing baseline is understood: the registered gate-kernel route is
 * about to acquire a FRESH accepted receipt for the ACTUAL committed subject,
 * and the unprovable predecessor is never reused or promoted.
 *
 * This is deliberately narrow. Everything else stays a refusal: any OTHER
 * reason code (identity mismatch, conflicting/malformed index, missing receipt,
 * input-not-bound, arbitrary unknown) is not added here and still refuses, and
 * any other subject, scope, registration class or binding kind never receives
 * this admission. The remaining admission gates are unchanged — the subject
 * must be the exact registered supported selector, explicitly selected,
 * REGISTERED-ready, environment-preflighted and explicitly executing.
 */
const RENEWAL_BUDGET_FRESH_CANDIDATE_ADMISSION = {
	subjectId: "vtk-kernel.renewal-budget",
	scope: "RENEWAL_BUDGET_PROOF_RECEIPT",
} as const;

const RENEWAL_BUDGET_FRESH_CANDIDATE_CODES = new Set([
	"ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
]);

function admitsUnavailableHistoricalSubject(
	observation: SubjectObservation,
	reg: Registration | null,
): boolean {
	if (
		observation.subjectId !== RENEWAL_BUDGET_FRESH_CANDIDATE_ADMISSION.subjectId
	)
		return false;
	if (
		observation.applicability.scope !==
		RENEWAL_BUDGET_FRESH_CANDIDATE_ADMISSION.scope
	)
		return false;
	if (reg === null) return false;
	if (reg.subjectId !== RENEWAL_BUDGET_FRESH_CANDIDATE_ADMISSION.subjectId)
		return false;
	if (reg.declaredScope !== RENEWAL_BUDGET_FRESH_CANDIDATE_ADMISSION.scope)
		return false;
	if (
		reg.binding === null ||
		reg.binding.kind !== "gate-canonical-receipt-json"
	)
		return false;
	return true;
}

/**
 * ACT-CLINEMM-CQ-06-C4-C1 — SCOPE-LOCAL supersession admission for the single
 * mandatory CQ subject `vtk-kernel.renewal-budget` whose INCUMBENT accepted
 * receipt is legitimately staled by the W1b gate-kernel binding repair.
 *
 * The W1b repair (1) added the real VTK-03 executable inputs (harness +
 * differential) to the gate-kernel required-input closure and (2) edited the
 * shared gate runner `tools/formal-verification/gate/vtk-qualify.ts`. That
 * stales the established renewal-budget acceptance
 * ACC-CQ03-RENEWAL-BUDGET-7be2bb5113f1: its recorded closure is now incomplete
 * and the repaired shared gate runner has moved, so the status authority reports
 * UNKNOWN with ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE,
 * KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE, INPUT_CHANGED and
 * LEGACY_UNRECORDED_REQUIRED_INPUTS.
 *
 * For THIS EXACT subject AND declared scope AND incumbent acceptance ONLY, that
 * stale baseline is understood: the registered gate-kernel route is about to
 * acquire a FRESH superseding accepted receipt for the ACTUAL committed subject,
 * while the predecessor row/receipt bytes are preserved. Admission is confined:
 *  - the incumbent accepted selection must be REFUSED with the SINGLE
 *    ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE reason naming exactly the
 *    incumbent acceptance id,
 *  - the ONLY changed bound input must be the repaired shared gate runner,
 *  - the unrecorded required inputs must be exactly the harness/differential
 *    added by the repair.
 * Any other subject, scope, registration class, binding kind, missing/absent
 * incumbent row, ambiguous or conflicting index entry, or unrelated changed input
 * is still a refusal (its reasons never enter the allowed set).
 */
const RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION = {
	subjectId: "vtk-kernel.renewal-budget",
	scope: "RENEWAL_BUDGET_PROOF_RECEIPT",
	incumbentAcceptanceId: "ACC-CQ03-RENEWAL-BUDGET-7be2bb5113f1",
	repairedGateRunner: "tools/formal-verification/gate/vtk-qualify.ts",
	unrecordedRequiredInputs: [
		"tools/formal-verification/verification/differential.ts",
		"tools/formal-verification/verification/harness_sweep.dfy",
	],
} as const;

const RENEWAL_BUDGET_BINDING_REPAIR_CODES = new Set([
	"ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"INPUT_CHANGED",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
]);

function admitsBindingRepairSupersession(
	observation: SubjectObservation,
	reg: Registration | null,
): boolean {
	if (
		observation.subjectId !==
		RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.subjectId
	)
		return false;
	if (
		observation.applicability.scope !==
		RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.scope
	) {
		return false;
	}
	if (reg === null) return false;
	if (reg.subjectId !== RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.subjectId)
		return false;
	if (reg.declaredScope !== RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.scope)
		return false;
	if (
		reg.binding === null ||
		reg.binding.kind !== "gate-canonical-receipt-json"
	)
		return false;
	const selection = observation.baseline.selection;
	if (selection.source !== "REFUSED") return false;
	if (
		selection.acceptanceId !==
		RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.incumbentAcceptanceId
	) {
		return false;
	}
	if (selection.reasons.length !== 1) return false;
	if (
		selection.reasons[0]?.code !== "ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE"
	)
		return false;
	const changed = observation.sourceFreshness.changed;
	if (changed.length === 0) return false;
	if (
		!changed.every(
			(p) =>
				p === RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.repairedGateRunner,
		)
	) {
		return false;
	}
	const unrecorded = [...observation.sourceFreshness.unrecordedRequired].sort();
	const expected = [
		...RENEWAL_BUDGET_BINDING_REPAIR_SUPERSESSION.unrecordedRequiredInputs,
	].sort();
	if (unrecorded.length !== expected.length) return false;
	return unrecorded.every((p, i) => p === expected[i]);
}

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — SCOPE-LOCAL first-candidate admission for
 * the ESPC composed-proof subject.
 *
 * The ESPC baseline is deliberately UNKNOWN: the historical predecessor receipt is
 * refused by the typed W2 validator (absent execution-owner identity + a 29-entry
 * historical roster) and the accepted index has ZERO ESPC entries. For THIS EXACT
 * typed subject AND declared scope ONLY, that absent baseline is understood: the
 * registered composed-proof route is about to acquire a FRESH accepted receipt for
 * the ACTUAL committed subject.
 *
 * It is admitted ONLY while no accepted index entry exists for the subject: the
 * baseline selection must be the not-indexed refusal and nothing else. A
 * conflicting, malformed, ambiguous or already-accepted index entry NEVER reaches
 * this admission (its refusal reasons are not in the allowed set), and no other
 * subject, scope, registration class or binding kind ever receives it.
 */
const ESPC_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: ESPC02_SUBJECT_ID,
	scope: ESPC02_CANONICAL_SCOPE,
} as const;

const ESPC_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"ESPC_BINDING_ACCEPTANCE_NOT_INDEXED",
	"ESPC_EXECUTION_OWNER_ACT_MISSING",
	"ESPC_SOURCE_ROSTER_ENTRY_MISSING",
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"INPUT_CHANGED",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	// ACT-CLINEMM-ESPC-03-C1-C14 — W2: the HISTORICAL predecessor receipt (the
	// C1-C1 composed campaign) is still refused, but under the expanded W1
	// canonical closure (564 entries) and the enlarged artifact set (27
	// artifacts) that refusal now also reports these diagnostics. They are
	// MEASURED, not inferred: the exact observed set was read from the status
	// authority on the actual committed tree. Adding them to the understood set
	// admits ONLY the fresh first candidate for this exact subject/scope; it
	// never accepts, promotes or softens the refusal of the historical receipt,
	// and a conflicting/accepted index entry still fails the admission because
	// its reasons are not these.
	"ESPC_PHASE_EXECUTION_COUNT",
	"ESPC_MODEL_VERIFIED_COUNT",
	"ESPC_MODEL_VERIFY_LOG_COUNT",
	"ESPC_MODEL_AUDIT_FINDINGS",
	"ESPC_MODEL_AUDIT_EXIT",
	"ESPC_MODEL_COMMANDS_ABSENT",
	"ESPC_MODEL_LEGACY_COMMAND_MISMATCH",
	"ESPC_MODEL_AUDIT_LOG_UNREADABLE",
	"ESPC_MODEL_ACTUAL_AUDIT_EXIT",
	"ESPC_MODEL_ACTUAL_AUDIT_TIMEOUT",
	"ESPC_PARENT_ACTUAL_ROW",
	"ESPC_PARENT_ROW_POPULATION",
	"ESPC_PARENT_MUTANT_POPULATION",
	"ESPC_SHARED_COMMANDS_ABSENT",
	"ESPC_SHARED_R23_ACTUAL_PASSED",
	"ESPC_SHARED_R23_ARTIFACT_MISSING",
	"ESPC_ADVERSE_ACTUAL_POPULATION",
	"ESPC_FROZEN_CUSTODY_ROOT_COUNT",
	"ESPC_FROZEN_CUSTODY_ROOT_MISSING",
	"ESPC_ARTIFACT_MISSING",
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3: the accepted index still carries the
	// HISTORICAL C1-C1 ESPC receipt, which under this act's execution identity and
	// the expanded measured closure is refused for exactly these two reasons
	// (measured from the status authority on the committed tree). Without them
	// the fresh execution admission refuses with
	// SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD, which is what the observed
	// canonical run reported. They are the documented refusal diagnostics of the
	// superseded receipt (the SDT-05 precedent lists the analogous
	// SDT05_EXECUTION_OWNER_ACT_MISMATCH); the receipt is never promoted.
	"ESPC_EXECUTION_OWNER_ACT_MISMATCH",
	"ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	// ACT-CLINEMM-ESPC-03-C1-C14-C2 — the predecessor (C1-C1) row is NOT one of
	// the measured AUTHORIZED HISTORICAL READ CONTEXTS, so under this act's fresh
	// confined root its accepted-read context is UNRESOLVED. That is one MORE
	// documented refusal diagnostic of the superseded receipt (measured from the
	// status authority): it is never promoted, never made CURRENT and never
	// admitted as a read context. Listing it here only keeps the fresh
	// first-candidate admission of THIS exact subject understood.
	"ESPC_ACCEPTED_READ_CONTEXT_UNRESOLVED",
]);

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — SCOPE-LOCAL first-candidate admission for the SDT-05
 * composed-proof subject, the exact analogue of the ESPC admission above.
 *
 * The SDT-05 baseline is deliberately UNKNOWN: the historical source-qualified
 * predecessor receipt is DIAGNOSTIC ONLY (its recorded execution owner / confined
 * root belong to the historical act, so it is refused under THIS act's fresh
 * execution identity) and the accepted index has ZERO SDT-05 entries. For THIS
 * EXACT typed subject AND declared scope ONLY, that absent baseline is understood:
 * the registered composed-proof route is about to acquire a FRESH accepted receipt
 * for the ACTUAL committed subject.
 *
 * It is admitted ONLY while no accepted index entry exists for the subject: the
 * baseline selection must be the bare not-indexed refusal and nothing else. A
 * conflicting, malformed, ambiguous or already-accepted index entry NEVER reaches
 * this admission (its refusal reasons are not in the allowed set), and no other
 * subject, scope, registration class or binding kind ever receives it.
 */
const SDT05_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: SDT05_SUBJECT_ID,
	scope: SDT05_CANONICAL_SCOPE,
} as const;

const SDT05_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"SDT05_BINDING_ACCEPTANCE_NOT_INDEXED",
	// The historical predecessor receipt records the HISTORICAL execution owner
	// and a historical invocation root; under THIS act's fresh execution identity
	// it is refused for exactly those reasons (diagnostic, never accepted).
	"SDT05_EXECUTION_OWNER_ACT_MISMATCH",
	"SDT05_INVOCATION_ROOT_UNCONFINED",
	"SDT05_ARTIFACT_ROOT_UNCONFINED",
	"SDT05_SOURCE_ROSTER_ENTRY_MISSING",
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"INPUT_CHANGED",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
]);

/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2 — SCOPE-LOCAL first-candidate admission for the
 * SDT-02 composed-proof subject, the exact analogue of the ESPC/SDT-05
 * admissions above.
 *
 * The SDT-02 baseline is deliberately UNKNOWN: the historical source-qualified
 * standalone receipt is DIAGNOSTIC ONLY (it records the HISTORICAL definition
 * execution owner, a historical standalone invocation root and the historical
 * 770-file roster, so it is refused under THIS act's fresh execution identity,
 * fresh confined root and the now-complete 772-file canonical roster) and the
 * accepted index has ZERO SDT-02 entries. For THIS EXACT typed subject AND
 * declared scope ONLY, that absent baseline is understood: the registered
 * composed-proof route is about to acquire a FRESH accepted receipt for the
 * ACTUAL committed subject.
 *
 * It is admitted ONLY while no accepted index entry exists for the subject: the
 * baseline selection must be the bare not-indexed refusal and nothing else. A
 * conflicting, malformed, ambiguous or already-accepted index entry NEVER reaches
 * this admission (its refusal reasons are not in the allowed set), and no other
 * subject, scope, registration class or binding kind ever receives it. A corrupt
 * baseline is NOT "unindexed"; only the exact observed narrow diagnostics from
 * the sealed source receipt are tolerated alongside the genuine not-indexed
 * selection.
 */
const SDT02_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: SDT02_SUBJECT_ID,
	scope: SDT02_CANONICAL_SCOPE,
} as const;

const SDT02_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"SDT02_BINDING_ACCEPTANCE_NOT_INDEXED",
	// The sealed historical standalone receipt records the HISTORICAL definition
	// execution owner and a historical standalone invocation root; under THIS
	// act's fresh execution identity it is refused for exactly those reasons
	// (diagnostic, never accepted).
	"RECEIPT_EXECUTION_OWNER_ACT_MISMATCH",
	"RECEIPT_INVOCATION_ROOT_NOT_CONFINED",
	"RECEIPT_INVOCATION_ROOT_UNRESOLVED",
	// The historical 770-file roster predates the two newly-bound value-import
	// close members; the fresh candidate is validated against the full current
	// canonical roster (772).
	"RECEIPT_ROSTER_MISMATCH",
	"RECEIPT_SOURCE_INPUT_POPULATION",
	"RECEIPT_SOURCE_INPUT_MISSING",
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"INPUT_CHANGED",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
]);

/**
 * ACT-CLINEMM-IWAD-01-C17 — SCOPE-LOCAL first-candidate admission for the IWAD-01
 * composed-proof subject (the FOURTH native composed family).
 *
 * The IWAD subject has NO committed predecessor receipt and ZERO accepted index
 * entries: the only genuine diagnostics are its own not-indexed code, the absent
 * predecessor receipt, and the policy-snapshot baseline mismatch. For THIS EXACT
 * typed subject AND declared scope ONLY, that absent baseline is understood: the
 * registered composed-proof route is about to acquire a FRESH (partial) candidate
 * receipt for the ACTUAL committed subject.
 *
 * It is admitted ONLY while no accepted index entry exists for the subject: the
 * selection must be the bare not-indexed refusal and nothing else. A conflicting,
 * malformed, ambiguous or already-accepted index entry NEVER reaches this
 * admission, and no other subject, scope, registration class or binding kind
 * ever receives it.
 */
const IWAD01_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: IWAD01_SUBJECT_ID,
	scope: IWAD01_CANONICAL_SCOPE,
} as const;

const IWAD01_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"IWAD01_BINDING_ACCEPTANCE_NOT_INDEXED",
	"RECEIPT_MISSING",
	"REGISTRATION_POLICY_SNAPSHOT_MISMATCH",
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"INPUT_CHANGED",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
]);

/**
 * ACT-CLINEMM-IEBC-01-C9-C2 — SCOPE-LOCAL first-candidate admission for the IEBC
 * composed-proof subject (the SIXTH native composed family).
 *
 * MEASURED, not inferred: on the committed qualifying subject the status
 * authority reports the IEBC observation UNKNOWN with exactly these applicability
 * codes — its own not-indexed code, the absent predecessor receipt, and the
 * two base understood codes. Without this set the first candidate was refused at
 * selection with SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD (observed on the
 * actual `--execute --select iebc01.c9.composed` run), even though the composed
 * route itself is REGISTERED and the environment preflight resolved.
 *
 * The IEBC subject has ZERO accepted index entries and NO committed predecessor
 * receipt (prior C9-C1 never produced one), so these are the ONLY genuine
 * diagnostics. Admitted ONLY while no accepted index entry exists: the selection
 * must be the bare not-indexed refusal (admitsFirstComposedCandidate already
 * enforces that exact single-reason shape), and no other subject, scope,
 * registration class or binding kind ever receives it. Nothing here accepts,
 * promotes or softens a receipt.
 */
const IEBC01_C9_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: IEBC01_C9_SUBJECT_ID,
	scope: IEBC01_C9_CANONICAL_SCOPE,
} as const;

const IEBC01_C9_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"IEBC01_C9_BINDING_ACCEPTANCE_NOT_INDEXED",
	"RECEIPT_MISSING",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
]);

/**
 * ACT-CLINEMM-TDI-01-C4 — SCOPE-LOCAL first-candidate admission for the TDI
 * composed-proof subject (the SEVENTH native composed family).
 *
 * MEASURED, not inferred: on the committed qualifying subject the status
 * authority reports the TDI observation UNKNOWN with exactly these applicability
 * codes — its own not-indexed code, the absent predecessor receipt, and the two
 * base understood codes. Without this set the first candidate was refused at
 * selection with SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD (observed on the
 * actual `--execute --select tdi01c3.trusted-toolchain-dependency-injection`
 * run), even though the composed route itself is REGISTERED and the environment
 * preflight resolved.
 *
 * The TDI subject has ZERO accepted index entries and NO committed receipt at
 * the registered native receipt path (the C3 campaign receipt lives under its
 * own historical invocation root and is never promoted), so these are the ONLY
 * genuine diagnostics. Admitted ONLY while no accepted index entry exists: the
 * selection must be the bare not-indexed refusal (admitsFirstComposedCandidate
 * already enforces that exact single-reason shape), and no other subject, scope,
 * registration class or binding kind ever receives it. Nothing here accepts,
 * promotes or softens a receipt.
 */
const TDI01_C3_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: TDI01_C3_COMPOSED_SUBJECT_ID,
	scope: TDI01_C3_COMPOSED_SCOPE,
} as const;

const TDI01_C3_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"TDI01_C3_BINDING_ACCEPTANCE_NOT_INDEXED",
	"RECEIPT_MISSING",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
]);

/**
 * ACT-CLINEMM-TWL-TL01-C5-R4 — SCOPE-LOCAL first-candidate admission for the
 * TWL-TL01 composed-proof subject (the FIFTH native composed family).
 *
 * MEASURED, not inferred: on the committed qualifying subject the status
 * authority reports the TL01 observation UNKNOWN with exactly these applicability
 * codes — the family's own not-indexed code, its source-roster entry diagnostics
 * for the three C5-R4 closure additions, the absent predecessor baseline
 * artifact, the unresolvable frozen corpus roster, the input-mismatch baseline
 * unavailability, the observed changed inputs and the legacy unrecorded-input
 * diagnostic. Without this set the first candidate is refused at selection with
 * SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD (observed on the actual
 * `--execute --select twl-tl01.terminal-liveness-and-qualification-admission`
 * run), even though the composed route itself is REGISTERED and the environment
 * preflight resolved.
 *
 * The TL01 subject has ZERO accepted index entries and NO accepted receipt at the
 * registered native receipt path, so these are the ONLY genuine diagnostics.
 * Admitted ONLY while no accepted index entry exists (admitsFirstComposedCandidate
 * already enforces that exact single-reason REFUSED shape), and no other subject,
 * scope, registration class or binding kind ever receives it. Nothing here
 * accepts, promotes or softens a receipt.
 */
const TWL_TL01_COMPOSED_FRESH_CANDIDATE_ADMISSION = {
	subjectId: TWL_TL01_COMPOSED_SUBJECT_ID,
	scope: TWL_TL01_COMPOSED_SCOPE,
} as const;

const TWL_TL01_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"TWL_TL01_BINDING_ACCEPTANCE_NOT_INDEXED",
	"TWL_TL01_SOURCE_ROSTER_ENTRY_MISSING",
	"TWL_TL01_ARTIFACT_MISSING",
	"TWL_TL01_CORPUS_ROSTER_UNRESOLVABLE",
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"INPUT_CHANGED",
	"RECEIPT_MISSING",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
]);

function admitsFirstComposedCandidate(
	observation: SubjectObservation,
	reg: Registration | null,
): boolean {
	if (reg === null) return false;
	const binding = reg.binding;
	if (binding === null || !isComposedProofBindingKind(binding.kind))
		return false;
	const family = composedProofFamilyFor(binding.kind);
	if (family === null) return false;
	if (observation.subjectId !== family.subjectId) return false;
	if (observation.applicability.scope !== family.scope) return false;
	if (reg.subjectId !== family.subjectId) return false;
	if (reg.declaredScope !== family.scope) return false;
	if (!hasCompleteComposedClosure(reg, binding)) return false;
	// NO accepted index entry: the selection must be the bare "not indexed" refusal.
	const selection = observation.baseline.selection;
	if (selection.source !== "REFUSED") return false;
	return (
		selection.reasons.length === 1 &&
		selection.reasons[0]?.code === family.notIndexedReasonCode
	);
}

/**
 * ACT-CLINEMM-CQ-06-C4-C2 — SCOPE-LOCAL fresh-supersession admission for the single
 * candidate `vtk-kernel.editor-auto-approval`.
 *
 * The subject has ONE genuinely committed ACCEPTED index row
 * (ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001) whose recorded qualified subject commit
 * `56ed9747…` is NO LONGER resolvable in the local Git object store. The status
 * authority therefore REFUSES the incumbent acceptance with exactly
 * ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE and redacts the tuple fields on
 * the refusal — it can never become CURRENT. The legacy first-acceptance reason
 * allowlist only admits the unrecorded-input / incomplete-toolchain reasons, so the
 * refusal blocks the supported gate-kernel route from acquiring a FRESH accepted
 * receipt for the ACTUAL committed subject.
 *
 * For THIS EXACT subject AND declared scope AND incumbent acceptance ONLY, while
 * the incumbent row is still exactly the audited tuple below, that unavailable
 * historical provenance is understood: the registered gate-kernel route is about
 * to acquire a FRESH superseding accepted receipt for the ACTUAL committed
 * subject, and the unprovable predecessor is never reused, promoted or edited.
 *
 * The incumbent identity is read ONLY from the AUTHORITATIVE evaluated committed
 * accepted-receipt index. It is never taken from a receipt, from an environment
 * override, from caller-supplied unchecked JSON or from the refusal's redacted
 * (null) tuple fields. When that index context is absent the admission refuses.
 *
 * Everything else stays a refusal: any other reason code (missing/corrupt receipt,
 * scope/provenance mismatch, identity mismatch, an unknown object substituted by
 * HEAD, conflicting/duplicate/rejected/malformed index context, arbitrary absence)
 * is not in the allowed set, and no other subject, scope, registration class or
 * binding kind ever receives this admission.
 */
const EDITOR_AUTO_APPROVAL_SUPERSESSION_ADMISSION = {
	subjectId: "vtk-kernel.editor-auto-approval",
	scope: "EDITOR_AUTO_APPROVAL_PROOF_RECEIPT",
	/** The audited incumbent index tuple (verified against the evaluated index). */
	incumbent: {
		acceptanceId: "ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001",
		subjectId: "vtk-kernel.editor-auto-approval",
		qualificationScope: "EDITOR_AUTO_APPROVAL_PROOF_RECEIPT",
		requestedScope: "EDITOR_AUTO_APPROVAL_PROOF_RECEIPT",
		acceptanceState: "ACCEPTED",
		acceptedByAct:
			"ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/w3/qualify-receipt.json",
		receiptSha256:
			"b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef",
		inputFingerprint:
			"aad2360292ed390ba0aeba0a7b56f0af953b3547360f088b1af2cf092bfa30b0",
		qualifiedSubjectCommit: "56ed97478cfc0a2a56cb1973c44075e720e795a1",
		qualifiedSubjectTree: "6c4c3aa50894448f1a600b86eebb6704207cb3a5",
		requiredScopes: [
			"BASE_PROOF_QUALIFICATION",
			"EXECUTABLE_QUALIFICATION",
			"FINAL_COMPOSED_QUALIFICATION",
		],
	},
	/** The exact legacy unrecorded required inputs observed for this subject. */
	unrecordedRequiredInputs: [
		"tools/formal-verification/gate/kernels.ts",
		"tools/formal-verification/gate/vtk-qualify.ts",
		"tools/formal-verification/verification/harness_editor_approval.dfy",
		"tools/formal-verification/verification/vtk04.differential.ts",
	],
} as const;

const EDITOR_AUTO_APPROVAL_SUPERSESSION_CODES = new Set([
	"ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
]);

/** Scope-set equality (order-independent, duplicate-free). */
function sameRequiredScopeSet(
	a: readonly string[],
	b: readonly string[],
): boolean {
	if (a.length !== b.length) return false;
	const sa = new Set(a);
	if (sa.size !== a.length) return false;
	return b.every((s) => sa.has(s));
}

function admitsEditorAutoApprovalProvenanceSupersession(
	observation: SubjectObservation,
	reg: Registration | null,
	acceptedIndex: AcceptedReceiptIndex | undefined,
): boolean {
	const admission = EDITOR_AUTO_APPROVAL_SUPERSESSION_ADMISSION;
	if (observation.subjectId !== admission.subjectId) return false;
	if (observation.applicability.scope !== admission.scope) return false;
	if (reg === null) return false;
	if (reg.subjectId !== admission.subjectId) return false;
	if (reg.declaredScope !== admission.scope) return false;
	if (
		reg.binding === null ||
		reg.binding.kind !== "gate-canonical-receipt-json"
	)
		return false;
	if (!hasCompleteRequiredInputClosure(reg.binding)) return false;
	// The AUTHORITATIVE evaluated committed index is REQUIRED context.
	if (acceptedIndex === undefined) return false;
	if (!acceptedIndex.present) return false;
	if (acceptedIndex.reasons.length > 0) return false;
	const rows: AcceptedReceiptEntry[] = acceptedIndex.entries.filter(
		(e) => e.subjectId === admission.subjectId,
	);
	if (rows.length !== 1) return false;
	const row = rows[0] as AcceptedReceiptEntry;
	const inc = admission.incumbent;
	if (row.acceptanceId !== inc.acceptanceId) return false;
	if (row.subjectId !== inc.subjectId) return false;
	if (row.acceptanceState !== inc.acceptanceState) return false;
	if (row.qualificationScope !== inc.qualificationScope) return false;
	if (row.requestedScope !== inc.requestedScope) return false;
	if (row.acceptedByAct !== inc.acceptedByAct) return false;
	if (row.receiptPath !== inc.receiptPath) return false;
	if (row.receiptSha256 !== inc.receiptSha256) return false;
	if (row.inputFingerprint !== inc.inputFingerprint) return false;
	if (row.qualifiedSubjectCommit !== inc.qualifiedSubjectCommit) return false;
	if (row.qualifiedSubjectTree !== inc.qualifiedSubjectTree) return false;
	if (!sameRequiredScopeSet(row.requiredScopes, inc.requiredScopes))
		return false;
	// The status authority must still REFUSE this incumbent acceptance, and the
	// ONLY refusal must be the absent historical qualifying object.
	const selection = observation.baseline.selection;
	if (selection.source !== "REFUSED") return false;
	if (selection.reasons.length !== 1) return false;
	const refusal = selection.reasons[0];
	if (refusal?.code !== "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE")
		return false;
	if (refusal.detail !== inc.qualifiedSubjectCommit) return false;
	// The legacy input closure must be the observed legacy partial state exactly:
	// no changed/missing/unobservable required input and exactly the four
	// legacy-unrecorded paths.
	const freshness = observation.sourceFreshness;
	if (freshness.changed.length !== 0) return false;
	if (freshness.missing.length !== 0) return false;
	if (freshness.unobservable.length !== 0) return false;
	const unrecorded = [...freshness.unrecordedRequired].sort();
	const expected = [...admission.unrecordedRequiredInputs].sort();
	if (unrecorded.length !== expected.length) return false;
	return unrecorded.every((p, i) => p === expected[i]);
}

/**
 * ACT-CLINEMM-CQ-06-C4-C3 — SCOPE-LOCAL fresh-supersession admission for the
 * supported selective-route candidate `vtk10.elm-obligation-eligibility`
 * (VTK-10 canonical compiled artifact).
 *
 * The subject has ONE genuinely committed ACCEPTED index row
 * (ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e) whose recorded
 * qualified subject commit `430d17a9…` is NO LONGER resolvable in the local Git
 * object store. The status authority therefore REFUSES that incumbent through
 * selectAcceptedReceipt with ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE — it
 * can never become CURRENT, and the unprovable predecessor is never reused,
 * promoted or edited.
 *
 * Before the W1a repair the canonical not-indexed guard SUBSTITUTED the generic
 * CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED reason, discarding that real refusal
 * and making an existing refused acceptance indistinguishable from a missing row.
 * With W1a the reasons are APPENDED: exactly [ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_
 * UNAVAILABLE(commit), CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED(subjectId)].
 *
 * For THIS EXACT subject AND declared scope AND incumbent acceptance ONLY, while
 * the incumbent row is still exactly the audited tuple below, that unavailable
 * historical provenance is understood: the registered canonical route is about to
 * acquire a FRESH superseding v2 acceptance for the ACTUAL committed subject.
 *
 * The incumbent identity is read ONLY from the AUTHORITATIVE evaluated committed
 * accepted-receipt index. It is never taken from a receipt, an environment
 * override, caller-supplied JSON or the refusal's redacted (null) tuple fields.
 * When that index context is absent, the admission refuses.
 *
 * Everything else stays a refusal: any other reason code (missing/corrupt receipt,
 * identity mismatch, scope/phase/tree mismatch, ambiguity, corruption), a
 * zero-row bootstrap (that is the separate, existing CANONICAL understood path),
 * an unknown object substituted by HEAD, or any other subject/scope/registration
 * class/binding kind never receives this admission. A standalone descriptor is
 * never CURRENT.
 */
const VTK10_SUPERSESSION_ADMISSION = {
	subjectId: VTK10_CANONICAL_SUBJECT_ID,
	scope: VTK10_CANONICAL_SCOPE,
	/** The audited incumbent index tuple (verified against the evaluated index). */
	incumbent: {
		acceptanceId: "ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e",
		subjectId: VTK10_CANONICAL_SUBJECT_ID,
		qualificationScope: VTK10_CANONICAL_SCOPE,
		requestedScope: VTK10_CANONICAL_SCOPE,
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-CQ-05-C6-SOURCE-DRIFT-REBINDING-AND-GENUINE-REQUALIFICATION/w2/vtk10.elm-obligation-eligibility.17d47d868d6e.qualify-receipt.json",
		receiptSha256:
			"e52baf38a9272d37a18c97e9de91b0bf138ae0c595d2548f341cd58f60505826",
		inputFingerprint:
			"a1090366577cd567de7e6e79af37ea566a9104826f24a8577e4076277b28bbbb",
		qualifiedSubjectCommit: "430d17a9f309f5c182c79d3e216421954d0045d6",
		qualifiedSubjectTree: "66e1bc1deeb627735255aa14deecccba0d896c64",
		requiredScopes: [
			"BUILD_REPRODUCIBILITY",
			"PROOF_CONSUMER_CORRESPONDENCE",
			"EXACT_ARTIFACT_CONSUMER_CORRESPONDENCE",
		],
	},
} as const;

const VTK10_SUPERSESSION_CODES = new Set([
	"ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
]);

function admitsVtk10ProvenanceSupersession(
	observation: SubjectObservation,
	reg: Registration | null,
	acceptedIndex: AcceptedReceiptIndex | undefined,
): boolean {
	const admission = VTK10_SUPERSESSION_ADMISSION;
	if (observation.subjectId !== admission.subjectId) return false;
	if (observation.applicability.scope !== admission.scope) return false;
	if (reg === null) return false;
	if (reg.subjectId !== admission.subjectId) return false;
	if (reg.declaredScope !== admission.scope) return false;
	if (
		reg.binding === null ||
		reg.binding.kind !== "canonical-compiled-artifact"
	)
		return false;
	if (reg.binding.requiredInputs.length === 0) return false;
	// The AUTHORITATIVE evaluated committed index is REQUIRED context.
	if (acceptedIndex === undefined) return false;
	if (!acceptedIndex.present) return false;
	if (acceptedIndex.reasons.length > 0) return false;
	const rows: AcceptedReceiptEntry[] = acceptedIndex.entries.filter(
		(e) => e.subjectId === admission.subjectId,
	);
	if (rows.length !== 1) return false;
	const row = rows[0] as AcceptedReceiptEntry;
	const inc = admission.incumbent;
	if (row.acceptanceId !== inc.acceptanceId) return false;
	if (row.subjectId !== inc.subjectId) return false;
	if (row.acceptanceState !== inc.acceptanceState) return false;
	if (row.qualificationScope !== inc.qualificationScope) return false;
	if (row.requestedScope !== inc.requestedScope) return false;
	if (row.acceptedByAct !== inc.acceptedByAct) return false;
	if (row.receiptPath !== inc.receiptPath) return false;
	if (row.receiptSha256 !== inc.receiptSha256) return false;
	if (row.inputFingerprint !== inc.inputFingerprint) return false;
	if (row.qualifiedSubjectCommit !== inc.qualifiedSubjectCommit) return false;
	if (row.qualifiedSubjectTree !== inc.qualifiedSubjectTree) return false;
	if (!sameRequiredScopeSet(row.requiredScopes, inc.requiredScopes))
		return false;
	// The status authority must still REFUSE this incumbent acceptance with the
	// ORIGINAL typed provenance refusal (now preserved by W1a) AND the generic
	// not-indexed reason — and NOTHING else.
	const selection = observation.baseline.selection;
	if (selection.source !== "REFUSED") return false;
	if (selection.reasons.length !== 2) return false;
	const provenance = selection.reasons.find(
		(r) => r.code === "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
	);
	const notIndexed = selection.reasons.find(
		(r) => r.code === "CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED",
	);
	if (provenance === undefined || notIndexed === undefined) return false;
	if (provenance.detail !== inc.qualifiedSubjectCommit) return false;
	if (notIndexed.detail !== admission.subjectId) return false;
	return true;
}

/**
 * ACT-CLINEMM-ESPC-03-C1-C14 — SCOPE-LOCAL fresh-supersession admission for the
 * ESPC composed-proof subject.
 *
 * The accepted-receipt index STILL carries the HISTORICAL C1-C1 ESPC row
 * (ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b, committed subject
 * fc57a85f…). Under this act's execution-owner identity and the expanded
 * MEASURED W1 closure that receipt is refused by the status authority with
 * exactly two diagnostics — ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE (the
 * incumbent acceptance id) and ESPC_BINDING_ACCEPTANCE_NOT_INDEXED (the subject
 * id) — so the status is UNKNOWN and the incumbent can never become CURRENT.
 *
 * The bare first-candidate admission deliberately requires the ZERO-ENTRY
 * not-indexed refusal (one reason only), so it cannot admit this subject while
 * the historical row is indexed; the observed canonical run reported exactly
 * SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD for that reason.
 *
 * For THIS EXACT subject, declared scope and audited incumbent row ONLY, that
 * refusal is understood: the registered composed-proof route is about to acquire
 * a FRESH superseding accepted receipt for the ACTUAL committed subject. The
 * predecessor is never reused, promoted or edited.
 *
 * The incumbent identity is read ONLY from the AUTHORITATIVE evaluated committed
 * accepted-receipt index; it is never taken from a receipt, an environment
 * override, caller-supplied JSON or the refusal's own detail strings. When that
 * index context is absent, the admission refuses.
 *
 * Everything else stays a refusal: any altered/absent/extra index row, any other
 * refusal code or count, any other subject, scope, registration class or binding
 * kind never receives this admission.
 */
const ESPC_SUPERSESSION_ADMISSION = {
	subjectId: ESPC02_SUBJECT_ID,
	scope: ESPC02_CANONICAL_SCOPE,
	/** The audited incumbent index tuple (verified against the evaluated index). */
	incumbent: {
		acceptanceId: "ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b",
		subjectId: ESPC02_SUBJECT_ID,
		qualificationScope: ESPC02_CANONICAL_SCOPE,
		requestedScope: ESPC02_CANONICAL_SCOPE,
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1-ESPC-SELECTIVE-ROUTE-AND-ACCEPTED-CURRENT-CLOSURE-01/invocation-fc57a85f61df/campaign-receipt.json",
		receiptSha256:
			"43b88ba844edf2837c5035ec7a3ddc1a2439a1311914200007790d262d6825c3",
		inputFingerprint:
			"5a637fddd67e34bb2e0b6389393062af54552bb806f72f49f7d2fc595522d49c",
		qualifiedSubjectCommit: "fc57a85f61df3d42b9bda6775b36f0f6a1ba1427",
		qualifiedSubjectTree: "d267d628acf69829dd6f21862d95fbbe4bbeb91f",
		requiredScopes: [
			"PARENT_MODEL",
			"F02_MODEL",
			"F08_MODEL",
			"PARENT_CORRESPONDENCE",
			"F02_CORRESPONDENCE",
			"SHARED_WITNESSES",
			"F08_CORRESPONDENCE",
			"PARENT_ADVERSE",
			"CHILD_ADVERSE",
			"FINAL_COMPOSED_QUALIFICATION",
		],
	},
} as const;

const ESPC_SUPERSESSION_CODES = new Set([
	"ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	"ESPC_BINDING_ACCEPTANCE_NOT_INDEXED",
]);

function admitsEspcProvenanceSupersession(
	observation: SubjectObservation,
	reg: Registration | null,
	acceptedIndex: AcceptedReceiptIndex | undefined,
): boolean {
	const admission = ESPC_SUPERSESSION_ADMISSION;
	if (observation.subjectId !== admission.subjectId) return false;
	if (observation.applicability.scope !== admission.scope) return false;
	if (reg === null) return false;
	if (reg.subjectId !== admission.subjectId) return false;
	if (reg.declaredScope !== admission.scope) return false;
	if (reg.binding === null || !isComposedProofBindingKind(reg.binding.kind))
		return false;
	const family = composedProofFamilyFor(reg.binding.kind);
	if (family === null) return false;
	if (family.subjectId !== admission.subjectId) return false;
	if (!hasCompleteComposedClosure(reg, reg.binding)) return false;
	// The AUTHORITATIVE evaluated committed index is REQUIRED context.
	if (acceptedIndex === undefined) return false;
	if (!acceptedIndex.present) return false;
	if (acceptedIndex.reasons.length > 0) return false;
	const rows: AcceptedReceiptEntry[] = acceptedIndex.entries.filter(
		(e) => e.subjectId === admission.subjectId,
	);
	if (rows.length !== 1) return false;
	const row = rows[0] as AcceptedReceiptEntry;
	const inc = admission.incumbent;
	if (row.acceptanceId !== inc.acceptanceId) return false;
	if (row.subjectId !== inc.subjectId) return false;
	if (row.acceptanceState !== inc.acceptanceState) return false;
	if (row.qualificationScope !== inc.qualificationScope) return false;
	if (row.requestedScope !== inc.requestedScope) return false;
	if (row.acceptedByAct !== inc.acceptedByAct) return false;
	if (row.receiptPath !== inc.receiptPath) return false;
	if (row.receiptSha256 !== inc.receiptSha256) return false;
	if (row.inputFingerprint !== inc.inputFingerprint) return false;
	if (row.qualifiedSubjectCommit !== inc.qualifiedSubjectCommit) return false;
	if (row.qualifiedSubjectTree !== inc.qualifiedSubjectTree) return false;
	if (!sameRequiredScopeSet(row.requiredScopes, inc.requiredScopes))
		return false;
	// MEASURED: the evaluated index entry carries NO `supersedesAcceptanceId` key
	// at all (the field is absent, not null), so the supersedes slot is read as
	// null-ish. A row that DOES supersede another acceptance never qualifies.
	if ((row.supersedesAcceptanceId ?? null) !== null) return false;
	// The status authority must still REFUSE this incumbent acceptance, and with
	// EXACTLY the two measured diagnostics of the superseded receipt.
	const selection = observation.baseline.selection;
	if (selection.source !== "REFUSED") return false;
	if (selection.reasons.length !== ESPC_SUPERSESSION_CODES.size) return false;
	const closure = selection.reasons.find(
		(r) => r.code === "ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	);
	const notIndexed = selection.reasons.find(
		(r) => r.code === "ESPC_BINDING_ACCEPTANCE_NOT_INDEXED",
	);
	if (closure === undefined || notIndexed === undefined) return false;
	if (closure.detail !== inc.acceptanceId) return false;
	if (notIndexed.detail !== admission.subjectId) return false;
	return true;
}

/**
 * ACT-CLINEMM-CTX-01-C4 (QD02) — SCOPE-LOCAL fresh-supersession admission for
 * the CTX composed-proof subject.
 *
 * The incumbent ACCEPTED C2 baseline is deliberately UNKNOWN under the C4
 * execution-owner rebinding: its receipt is refused by the typed CTX validator
 * (it records NO toolchain identity at all and none of the newly required
 * phase artifacts) and its recorded closure has genuinely moved. For THIS EXACT
 * typed subject AND declared scope ONLY, that missing baseline is understood:
 * the registered composed-proof route is about to acquire a FRESH accepted
 * receipt for the ACTUAL committed subject.
 *
 * READ-side admission only, and deliberately narrow — see the predicate
 * `admitsCtx01C2ProvenanceSupersession` below for the exact conditions. It
 * authorizes a new acquisition ONLY: it never accepts, promotes or reinterprets
 * the historical receipt, and it manufactures no provenance.
 */
const CTX01C2_SUPERSESSION_ADMISSION = {
	subjectId: CTX01C2_SUBJECT_ID,
	scope: CTX01C2_CANONICAL_SCOPE,
	/** The audited incumbent index tuple (verified against the evaluated index). */
	incumbent: {
		acceptanceId: "ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958",
		subjectId: CTX01C2_SUBJECT_ID,
		qualificationScope: CTX01C2_CANONICAL_SCOPE,
		requestedScope: CTX01C2_CANONICAL_SCOPE,
		acceptanceState: "ACCEPTED",
		acceptedByAct:
			"ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01/C2-FORMAL/campaign3/campaign-receipt.json",
		receiptSha256:
			"28d4bfaf19585f0df5127847ab6fa0afe6b57d6ea2280d7777a6e8612d4399a6",
		inputFingerprint:
			"80598c650ba852fdac353df669c4d5336a972515f164865b1ff14ec4992eee26",
		qualifiedSubjectCommit: "5da8c6a0c379d4f4ae860e6fd6ab463d039c4120",
		qualifiedSubjectTree: "ef763a242dce22ae4d80fea33bef68559d715b3c",
		requiredScopes: [
			"MODEL_VERIFY_AUDIT",
			"ORACLE_GENERATION",
			"CORRESPONDENCE_WITNESS",
			"MUTANT_ROSTER",
			"FINAL_COMPOSED_QUALIFICATION",
		],
	},
} as const;

/**
 * The exact MEASURED diagnostics of the incumbent CTX baseline under the C4
 * rebinding — read from the canonical status authority, never inferred.
 */
const CTX01C2_COMPOSED_FRESH_CANDIDATE_CODES = new Set([
	"INPUT_CHANGED",
	// MEASURED, not inferred: on the committed C4 source the incumbent C2
	// receipt's recorded closure has genuinely moved (`ctx01c2.composed.campaign.ts`),
	// so the status authority reports that no usable historical baseline exists.
	// Without this exact diagnostic the gate refused the fresh acquisition with
	// SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD and ZERO invocations (observed).
	// Adding it admits ONLY the fresh first candidate for this exact subject and
	// scope: it never accepts, promotes or softens the refusal of the historical
	// receipt, and a conflicting or already-accepted index entry still fails the
	// admission because its reason set is not this one.
	"KNOWN_INPUT_MISMATCH_BASELINE_UNAVAILABLE",
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
	"CTX01C2_PHASE_ARTIFACT_REQUIRED_MISSING",
	"CTX01C2_RECEIPT_TOOLCHAIN_TOOLS_MISSING",
	"CTX01C2_RECEIPT_TOOLCHAIN_PINNED_ENV_MISSING",
	"CTX01C2_RECEIPT_TOOLCHAIN_BLOCK_MISSING",
	"CTX01C2_RECEIPT_TOOLCHAIN_PROBE_UNREADABLE",
	// ACT-CLINEMM-CTX-01-C9 (S01) — the THREE measured diagnostics of the
	// HISTORICAL incomplete-closure refusal. MEASURED on the admitted committed
	// subject, never inferred: the authoritative applicability reason set names the
	// recorded closure as incomplete with the EXACT incumbent acceptance id, the
	// accepted binding as not indexed for this EXACT subject, and the two newly
	// required segment authorities as SOURCE_INPUT_REQUIRED_MISSING.
	//
	// They are admitted ONLY inside the narrow `admitsCtx01C2ProvenanceSupersession`
	// contract below: the closure-incomplete and not-indexed pair must be the EXACT
	// two baseline selection diagnostics, and the SOURCE_INPUT_REQUIRED_MISSING
	// paths must be the EXACT measured two-path unrecorded set. No generic
	// understood-unknown allowance is extended here.
	"ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	"CTX01C2_BINDING_ACCEPTANCE_NOT_INDEXED",
	"CTX01C2_SOURCE_INPUT_REQUIRED_MISSING",
]);

/**
 * ACT-CLINEMM-CTX-01-C9 (S01) — the EXACT whole-file inputs the historical C2
 * closure did NOT record and the current CTX closure requires.
 *
 * MEASURED, never guessed: on the admitted committed subject the authoritative
 * applicability diagnostics name precisely this set, both as the
 * `CTX01C2_SOURCE_INPUT_REQUIRED_MISSING` details and as the single
 * `LEGACY_UNRECORDED_REQUIRED_INPUTS` detail. The first two are the segment
 * authorities added to the CTX closure by ACT-CLINEMM-CTX-01-C7 (Q01); the third
 * is the AUTHORITATIVE C1 successor comparator bound by ACT-CLINEMM-CTX-01-C10
 * (R01) so the native witness route and the C1 model mutation campaign share ONE
 * canonical comparator.
 *
 * Any OTHER unrecorded input, or any missing/changed required input, is NOT
 * admissible and is refused below. This is an exact measured SET, never a
 * global allowlist: the historical recorded fingerprint is never rewritten.
 */
const CTX01C2_HISTORICAL_UNRECORDED_REQUIRED: readonly string[] = [
	"tools/formal-verification/verification/ctx01c5.correspondence.ts",
	"tools/formal-verification/verification/ctx01c5.model-segments.ts",
	"tools/formal-verification/verification/ctx01c6.segment-writer.ts",
];

function admitsCtx01C2ProvenanceSupersession(
	observation: SubjectObservation,
	reg: Registration | null,
	acceptedIndex: AcceptedReceiptIndex | undefined,
): boolean {
	const admission = CTX01C2_SUPERSESSION_ADMISSION;
	if (observation.subjectId !== admission.subjectId) return false;
	if (observation.applicability.scope !== admission.scope) return false;
	if (reg === null) return false;
	if (reg.subjectId !== admission.subjectId) return false;
	if (reg.declaredScope !== admission.scope) return false;
	if (reg.binding === null || !isComposedProofBindingKind(reg.binding.kind)) return false;
	const family = composedProofFamilyFor(reg.binding.kind);
	if (family === null) return false;
	if (family.subjectId !== admission.subjectId) return false;
	// The registered binding must already name the FRESH C7 confined root: a
	// binding still pointing at a sealed historical root never qualifies.
	if (family.confinedEvidenceRoot !== SELECTIVE_CTX01_C7_EVIDENCE_ROOT) return false;
	if (!hasCompleteComposedClosure(reg, reg.binding)) return false;
	// The AUTHORITATIVE evaluated committed index is REQUIRED context.
	if (acceptedIndex === undefined) return false;
	if (!acceptedIndex.present) return false;
	if (acceptedIndex.reasons.length > 0) return false;
	const rows: AcceptedReceiptEntry[] = acceptedIndex.entries.filter(
		(e) => e.subjectId === admission.subjectId,
	);
	if (rows.length !== 1) return false;
	const row = rows[0] as AcceptedReceiptEntry;
	const inc = admission.incumbent;
	if (row.acceptanceId !== inc.acceptanceId) return false;
	if (row.subjectId !== inc.subjectId) return false;
	if (row.acceptanceState !== inc.acceptanceState) return false;
	if (row.qualificationScope !== inc.qualificationScope) return false;
	if (row.requestedScope !== inc.requestedScope) return false;
	if (row.acceptedByAct !== inc.acceptedByAct) return false;
	if (row.receiptPath !== inc.receiptPath) return false;
	if (row.receiptSha256 !== inc.receiptSha256) return false;
	if (row.inputFingerprint !== inc.inputFingerprint) return false;
	if (row.qualifiedSubjectCommit !== inc.qualifiedSubjectCommit) return false;
	if (row.qualifiedSubjectTree !== inc.qualifiedSubjectTree) return false;
	if (!sameRequiredScopeSet(row.requiredScopes, inc.requiredScopes)) return false;
	if ((row.supersedesAcceptanceId ?? null) !== null) return false;
	// The status authority must still REFUSE this incumbent: the accepted index
	// entry is not a usable CURRENT baseline. A valid incumbent baseline never
	// reaches this admission.
	if (observation.baseline.valid !== false) return false;
	const selection = observation.baseline.selection;
	if (selection.acceptanceId !== inc.acceptanceId) return false;
	// Every observed drift must be confined to the CTX closure itself, and no
	// REQUIRED input may be absent from the ACTUAL committed source.
	const ctxRoster = new Set(family.requiredInputs.map((i) => i.path));
	const changed = observation.sourceFreshness.changed;
	if (!changed.every((p) => ctxRoster.has(p))) return false;
	if (observation.sourceFreshness.missing.length > 0) return false;
	// (a) SELECTED BUT INVALID — the pre-C9 shape, preserved unchanged: the index
	// entry is selected, its receipt is invalid, and nothing is unrecorded.
	if (selection.source === "ACCEPTED_INDEX_ENTRY") {
		if (selection.receiptPath !== inc.receiptPath) return false;
		if (selection.qualifiedSubjectCommit !== inc.qualifiedSubjectCommit) return false;
		if (selection.qualifiedSubjectTree !== inc.qualifiedSubjectTree) return false;
		if (observation.sourceFreshness.unrecordedRequired.length > 0) return false;
		return true;
	}
	// (b) ACT-CLINEMM-CTX-01-C9 (S01) — the HISTORICAL INCOMPLETE-CLOSURE refusal.
	//
	// The incumbent C2 acceptance recorded a 26-input closure while the current CTX
	// closure requires 28 whole-file inputs, so the authority REFUSES the baseline
	// outright (source REFUSED) instead of selecting an invalid receipt. That
	// refusal is UNDERSTOOD — but ONLY for this exact audited incumbent tuple, this
	// exact subject/scope, this exact fresh confined root and this exact measured
	// closure delta. Acquisition only: nothing is accepted, promoted or
	// reinterpreted, and the historical receipt stays refused.
	if (selection.source !== "REFUSED") return false;
	// EXACTLY the two measured baseline-selection diagnostics, nothing else.
	if (selection.reasons.length !== 2) return false;
	const closure = selection.reasons.find(
		(r) => r.code === "ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
	);
	const notIndexed = selection.reasons.find(
		(r) => r.code === "CTX01C2_BINDING_ACCEPTANCE_NOT_INDEXED",
	);
	if (closure === undefined || notIndexed === undefined) return false;
	// The closure-incomplete diagnostic must name the EXACT incumbent acceptance,
	// and the not-indexed diagnostic the EXACT CTX subject. No partial match, no
	// reason-string spoofing.
	if (closure.detail !== inc.acceptanceId) return false;
	if (notIndexed.detail !== admission.subjectId) return false;
	// The ONLY unrecorded required inputs are the EXACT measured two segment
	// authorities (exact multiplicity, no third path, no substitution).
	const unrecorded = [...observation.sourceFreshness.unrecordedRequired].sort();
	if (unrecorded.length !== CTX01C2_HISTORICAL_UNRECORDED_REQUIRED.length) return false;
	if (!unrecorded.every((p, i) => p === CTX01C2_HISTORICAL_UNRECORDED_REQUIRED[i]))
		return false;
	return true;
}

function diagnosisUnderstood(
	observation: SubjectObservation,
	reg: Registration | null,
	acceptedIndex?: AcceptedReceiptIndex,
): boolean {
	const reasons = observation.applicability.reasons;
	if (reasons.length === 0) return false;
	const allowed = new Set(UNDERSTOOD_UNKNOWN_CODES);
	if (reg?.binding?.kind === "canonical-compiled-artifact") {
		for (const c of CANONICAL_UNDERSTOOD_UNKNOWN_CODES) allowed.add(c);
	}
	if (admitsUnavailableHistoricalSubject(observation, reg)) {
		for (const c of RENEWAL_BUDGET_FRESH_CANDIDATE_CODES) allowed.add(c);
	}
	if (admitsBindingRepairSupersession(observation, reg)) {
		for (const c of RENEWAL_BUDGET_BINDING_REPAIR_CODES) allowed.add(c);
	}
	if (
		admitsEditorAutoApprovalProvenanceSupersession(
			observation,
			reg,
			acceptedIndex,
		)
	) {
		for (const c of EDITOR_AUTO_APPROVAL_SUPERSESSION_CODES) allowed.add(c);
	}
	if (admitsVtk10ProvenanceSupersession(observation, reg, acceptedIndex)) {
		for (const c of VTK10_SUPERSESSION_CODES) allowed.add(c);
	}
	if (admitsEspcProvenanceSupersession(observation, reg, acceptedIndex)) {
		for (const c of ESPC_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
	}
	// ACT-CLINEMM-CTX-01-C4 (QD02) — the bounded CTX-only fresh-supersession
	// admission. Scope-local: only the exact CTX subject/scope with the exact
	// audited incumbent tuple in the authoritative committed index.
	if (admitsCtx01C2ProvenanceSupersession(observation, reg, acceptedIndex)) {
		for (const c of CTX01C2_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
	}
	if (admitsFirstComposedCandidate(observation, reg)) {
		for (const c of ESPC_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		if (
			observation.subjectId ===
			SDT05_COMPOSED_FRESH_CANDIDATE_ADMISSION.subjectId
		) {
			for (const c of SDT05_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		}
		if (
			observation.subjectId ===
			SDT02_COMPOSED_FRESH_CANDIDATE_ADMISSION.subjectId
		) {
			for (const c of SDT02_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		}
		// ACT-CLINEMM-IWAD-01-C17 — the IWAD first-candidate diagnostics. The
		// IWAD subject has NO committed predecessor receipt at all, so the exact
		// observed diagnostics are its own not-indexed code, the absent receipt,
		// and the policy-snapshot baseline mismatch. Scope-local: only the one
		// registered IWAD subject, only while genuinely unindexed.
		if (
			observation.subjectId ===
			IWAD01_COMPOSED_FRESH_CANDIDATE_ADMISSION.subjectId
		) {
			for (const c of IWAD01_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		}
		// ACT-CLINEMM-IEBC-01-C9-C2 — the IEBC first-candidate diagnostics. The
		// IEBC subject has NO committed predecessor receipt and ZERO accepted index
		// entries, so the measured diagnostics are its own not-indexed code, the
		// absent receipt and the two base understood codes. Scope-local: only the
		// one registered IEBC subject, only while genuinely unindexed.
		if (
			observation.subjectId ===
				IEBC01_C9_COMPOSED_FRESH_CANDIDATE_ADMISSION.subjectId &&
			observation.applicability.scope ===
				IEBC01_C9_COMPOSED_FRESH_CANDIDATE_ADMISSION.scope
		) {
			for (const c of IEBC01_C9_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		}
		// ACT-CLINEMM-TDI-01-C4 — the TDI first-candidate diagnostics. The TDI
		// subject has ZERO accepted index entries and NO receipt at the
		// registered native receipt path, so the measured diagnostics are its own
		// not-indexed code, the absent receipt and the two base understood codes.
		// Scope-local: only the one registered TDI subject, only while genuinely
		// unindexed.
		if (
			observation.subjectId ===
				TDI01_C3_COMPOSED_FRESH_CANDIDATE_ADMISSION.subjectId &&
			observation.applicability.scope ===
				TDI01_C3_COMPOSED_FRESH_CANDIDATE_ADMISSION.scope
		) {
			for (const c of TDI01_C3_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		}
		// ACT-CLINEMM-TWL-TL01-C5-R4 — the TL01 first-candidate diagnostics.
		// Scope-local: only the one registered TL01 subject, only its declared
		// composed scope, and only while genuinely unindexed.
		if (
			observation.subjectId ===
				TWL_TL01_COMPOSED_FRESH_CANDIDATE_ADMISSION.subjectId &&
			observation.applicability.scope ===
				TWL_TL01_COMPOSED_FRESH_CANDIDATE_ADMISSION.scope
		) {
			for (const c of TWL_TL01_COMPOSED_FRESH_CANDIDATE_CODES) allowed.add(c);
		}
	}
	return reasons.every((r) => allowed.has(r.code));
}

function explainBlock(input: {
	supported: boolean;
	supportedReason: TypedReason | null;
	dependencyBlocker: string | null;
	readiness: SubjectObservation["readiness"]["status"];
	explicitlySelected: boolean;
	execute: boolean;
	environment: EnvironmentPreflight;
	executionHold?: TypedReason | null;
}): TypedReason[] {
	const out: TypedReason[] = [];
	if (!input.supported) {
		out.push(
			input.supportedReason ?? { code: "UNSUPPORTED_SCOPE_NOT_IN_ROSTER" },
		);
	}
	if (input.executionHold) out.push(input.executionHold);
	if (input.dependencyBlocker !== null) {
		out.push({
			code: "BLOCKED_DEPENDENCY_NOT_CURRENT",
			detail: input.dependencyBlocker,
		});
	}
	if (input.readiness !== "REGISTERED") {
		out.push({ code: "BLOCKED_ROUTE_NOT_READY", detail: input.readiness });
	}
	if (!input.explicitlySelected)
		out.push({ code: "BLOCKED_NOT_EXPLICITLY_SELECTED" });
	if (!input.execute) out.push({ code: "BLOCKED_DRY_RUN_ONLY" });
	if (!input.environment.ok) out.push(...input.environment.reasons);
	return out;
}

/**
 * Build the deterministic selection decision for every observed subject by
 * combining status, scope support, dependency completeness, execution readiness,
 * explicit request and the environment preflight.
 *
 * - CURRENT        -> REUSE (zero invocations, no receipt churn)
 * - STALE          -> RUN only when explicitly selected, supported, ready and preflighted
 * - UNKNOWN        -> DIAGNOSE; bounded qualification only when the missing baseline is understood
 * - NOT_QUALIFIED  -> REPORT (never silently create qualification beyond registered authority)
 */
export function buildSelectivePlan(
	report: StatusReport,
	options: SelectivePlanOptions = {},
): SelectivePlan {
	const registrations = options.registrations ?? buildRegistrations();
	const roster = supportedRouteRoster(registrations);
	const routeBySubject = new Map(roster.map((r) => [r.subjectId, r] as const));
	const regBySubject = new Map(
		registrations.map((r) => [r.subjectId, r] as const),
	);
	const selected = [...(options.selected ?? [])];
	const selectedSet = new Set(selected);
	const execute = options.execute === true;
	const limit = Math.max(1, Math.floor(options.limit ?? 1));
	const environment = options.environment ?? UNRUN_ENVIRONMENT_PREFLIGHT;

	const statusBySubject = new Map(
		report.subjects.map((o) => [o.subjectId, o.applicability.status] as const),
	);

	const entries: PlanEntry[] = [];
	let budget = limit;

	for (const observation of report.subjects) {
		const subjectId = observation.subjectId;
		const status = observation.applicability.status;
		const scope = observation.applicability.scope ?? null;
		const reg = regBySubject.get(subjectId) ?? null;
		const route = routeBySubject.get(subjectId) ?? null;
		const supported = route !== null;
		const supportedReason =
			supported || reg === null ? null : unsupportedClassReason(reg);
		const dependencies = reg ? reg.dependencies : [];
		const unresolved = dependencies.filter(
			(d) => statusBySubject.get(d) !== "CURRENT",
		);
		const dependencyBlocker =
			unresolved.length > 0 ? unresolved.join(",") : null;
		const readiness = observation.readiness.status;
		const reasons: TypedReason[] = [];
		const explicitlySelected = selectedSet.has(subjectId);

		// ACT-CLINEMM-VTK-CQ-05-C3 — SCOPED EXECUTION HOLD.
		//
		// ACT-CLINEMM-VTK-CQ-05-C6: the hold is RELEASED. Its two admissions are
		// now established by executed evidence: CQ-05-C4/C5 disposable consumer
		// containment (the campaign writes nothing into the canonical checkout) and
		// CQ-05-C6 bounded candidate source rebinding (the canonical campaign binds
		// the frozen theorem contract to the ACTUAL committed source without a
		// manual pin refresh). No route is held here any more; every other
		// admission gate is unchanged.
		const executionHold: TypedReason | null = null;

		const canRun =
			supported &&
			executionHold === null &&
			dependencyBlocker === null &&
			readiness === "REGISTERED" &&
			explicitlySelected &&
			execute &&
			environment.ok;

		let action: SelectionAction;
		let willExecute = false;

		if (status === "CURRENT") {
			action = "REUSE";
			reasons.push({ code: "SELECTION_REUSE_CURRENT", detail: subjectId });
		} else if (status === "NOT_QUALIFIED") {
			action = "REPORT";
			reasons.push({
				code: "SELECTION_REPORT_NOT_QUALIFIED",
				detail: subjectId,
			});
		} else if (status === "UNKNOWN") {
			action = "DIAGNOSE";
			reasons.push({ code: "SELECTION_DIAGNOSE_UNKNOWN", detail: subjectId });
			if (!canRun) {
				reasons.push(
					...explainBlock({
						supported,
						supportedReason,
						dependencyBlocker,
						readiness,
						explicitlySelected,
						execute,
						environment,
						executionHold,
					}),
				);
			} else if (
				!diagnosisUnderstood(observation, reg, options.acceptedIndex)
			) {
				reasons.push({
					code: "SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
					detail: subjectId,
				});
			} else if (budget > 0) {
				action = "RUN_CANDIDATE";
				willExecute = true;
				budget -= 1;
				reasons.push({
					code: "SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD",
					detail: subjectId,
				});
			} else {
				reasons.push({
					code: "SELECTION_BATCH_LIMIT_REACHED",
					detail: subjectId,
				});
			}
		} else if (status === "STALE") {
			action = "RUN_CANDIDATE";
			reasons.push({ code: "SELECTION_STALE_CANDIDATE", detail: subjectId });
			if (!canRun) {
				reasons.push(
					...explainBlock({
						supported,
						supportedReason,
						dependencyBlocker,
						readiness,
						explicitlySelected,
						execute,
						environment,
						executionHold,
					}),
				);
			} else if (budget > 0) {
				willExecute = true;
				budget -= 1;
				reasons.push({
					code: "SELECTION_RUN_SELECTED_STALE",
					detail: subjectId,
				});
			} else {
				reasons.push({
					code: "SELECTION_BATCH_LIMIT_REACHED",
					detail: subjectId,
				});
			}
		} else {
			action = "REPORT";
			reasons.push({
				code: "SELECTION_REPORT_OTHER_STATUS",
				detail: `${subjectId}:${status}`,
			});
		}

		entries.push({
			subjectId,
			applicability: status,
			scope,
			supported,
			route,
			supportedReason,
			dependencies,
			dependencyBlocker,
			readiness,
			selectionAction: action,
			willExecute,
			reasons,
		});
	}

	return {
		schema: SELECTIVE_SCHEMA,
		policyVersion: SELECTIVE_POLICY_VERSION,
		evaluatedCommit: report.evaluatedCommit,
		evaluatedTree: report.evaluatedTree,
		execute,
		limit,
		selected,
		environment,
		entries,
	};
}

// ---------------------------------------------------------------------------
// Execution seam (injectable so W3 controls never call a live gate)
// ---------------------------------------------------------------------------

export interface QualificationInvocation {
	readonly subjectId: string;
	readonly entrypoint: string;
	readonly argv: readonly string[];
}

/** Raw runner result — preserved verbatim. Independent of acceptance. */
export interface QualificationRunResult {
	readonly exitStatus: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly stdout: string;
	readonly stderr: string;
	readonly receiptText: string | null;
}

export type QualificationRunner = (
	invocation: QualificationInvocation,
) => QualificationRunResult;

/** Drift probe: proves the executed subject is the exact committed subject, clean tree. */
export interface DriftProbeResult {
	readonly ok: boolean;
	readonly reasons: readonly TypedReason[];
}

export interface SuccessorAcceptance {
	readonly acceptanceId: string;
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly requestedScope: string;
	readonly receiptPath: string;
	readonly receiptSha256: string;
	readonly requiredScopes: readonly string[];
	readonly inputFingerprint: string;
	readonly acceptanceState: "ACCEPTED";
	readonly acceptedByAct: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
	readonly supersedesAcceptanceId: string | null;
}

export type AcceptanceOutcome = "ACCEPTED" | "REFUSED" | "NOT_ATTEMPTED";

/**
 * F2 — the four publication levels are kept DISTINCT. A working-tree write is
 * not a committed acceptance and never a CURRENT status: CURRENT is a separate
 * re-evaluation of the COMMITTED snapshot by the incumbent status authority.
 */
export type AcceptanceStage =
	| "NONE"
	| "CANDIDATE_VALIDATED"
	| "CANDIDATE_FILES_PREPARED"
	| "INDEX_PUBLISHED";

export interface SubjectRunOutcome {
	readonly subjectId: string;
	readonly invoked: boolean;
	readonly invocation: QualificationInvocation | null;
	readonly run: QualificationRunResult | null;
	/** ACCEPTED only when the candidate was valid AND the index was published. */
	readonly acceptance: AcceptanceOutcome;
	readonly acceptanceReasons: readonly TypedReason[];
	readonly successor: SuccessorAcceptance | null;
	readonly candidateValidated: boolean;
	/** Successor receipt bytes are in place at the ACT-owned destination. */
	readonly candidateFilesPrepared: boolean;
	/** Accepted-index published in the working tree — NOT a committed acceptance. */
	readonly published: boolean;
	readonly acceptanceStage: AcceptanceStage;
	/** F1 — post-run conservation of the execution context observed pre-publication. */
	readonly postRunConservation: DriftProbeResult | null;
}

export interface SelectiveReport {
	readonly schema: typeof SELECTIVE_SCHEMA;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly invocationCount: number;
	readonly outcomes: readonly SubjectRunOutcome[];
}

export interface ExecuteDeps {
	/** Pinned immutable snapshot (the committed subject to be measured). */
	readonly snapshot: Snapshot;
	/** Registration roster used to re-evaluate the candidate (sole authority). */
	readonly registrations: readonly Registration[];
	readonly runner: QualificationRunner;
	readonly clock: () => string;
	/**
	 * F2 — the designated ACT-owned evidence root. Successor receipt writes MUST
	 * stay inside it; an unestablished or outside destination is refused before
	 * any byte is written.
	 */
	readonly evidenceRoot: string;
	/**
	 * CQ-04 — acceptance ownership recorded in a successor entry. Defaults to the
	 * incumbent CQ-03 ACT identity; a CI invocation supplies its OWN producing
	 * occurrence (never a fictional ACT) so candidate ownership is independently
	 * verifiable.
	 */
	readonly acceptedByAct?: string;
	/** CQ-04 — acceptance-id prefix for a successor entry (default "ACC-CQ03"). */
	readonly acceptanceIdPrefix?: string;
	/**
	 * F2 — non-colliding receipt destination derived from the ACTUAL evidence
	 * identity (`subjectId`, `evidenceToken`), never a fixed per-kernel filename.
	 */
	readonly receiptPathFor: (subjectId: string, evidenceToken: string) => string;
	/** Pre-run clean-tree / exact-commit probe. Defaults to an always-ok probe. */
	readonly driftProbe?: () => DriftProbeResult;
	/**
	 * F1 — post-run conservation probe. Runs AFTER the gate completed and BEFORE
	 * acceptance becomes observable: it revalidates subject HEAD/tree, the
	 * effective required-input closure against the receipt's recorded hashes and
	 * the relevant execution context (clean tracked tree). Defaults to always-ok.
	 */
	readonly postRunContextProbe?: (
		recordedInputs: Readonly<Record<string, string>>,
		requiredPaths: readonly string[],
	) => DriftProbeResult;
	/**
	 * F2 — incumbent accepted-index custody probe run immediately before
	 * publication. A changed index identity is a conflict: nothing is published.
	 */
	readonly indexCustodyProbe?: () => DriftProbeResult;
	/** Existing-destination reader for the no-clobber decision. Absent => nothing exists. */
	readonly readFileIfExists?: (path: string) => string | null;
	/** Writes an ACT-owned file (receipt, then index). Absent => no publication. */
	readonly writeFile?: (path: string, contents: string) => void;
}

const OK_DRIFT: DriftProbeResult = { ok: true, reasons: [] };

/**
 * F2 — successor evidence identity is derived from the ACTUAL evidence and the
 * qualified execution subject (subject + commit + tree + receipt bytes), never
 * from a per-kernel counter and never from a predicted commit SHA. Identical
 * accepted evidence re-derives the identical identity (reuse without churn);
 * two distinguishable successions derive distinguishable identities.
 */
export function successorEvidenceIdentity(input: {
	readonly subjectId: string;
	readonly commit: string;
	readonly tree: string;
	readonly receiptSha256: string;
}): string {
	return sha256Hex(
		`${input.subjectId}\n${input.commit}\n${input.tree}\n${input.receiptSha256}`,
	).slice(0, 12);
}

function successorAcceptanceId(
	subjectId: string,
	evidenceToken: string,
	prefix = "ACC-CQ03",
): string {
	const kernel = subjectId.startsWith("vtk-kernel.")
		? subjectId.slice("vtk-kernel.".length)
		: subjectId;
	return `${prefix}-${kernel.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}-${evidenceToken}`;
}

/**
 * F2 — normalized relative path, or null when the path is absolute, escapes its
 * root (`..`) or is empty. Used to confine successor evidence writes.
 */
function normalizeRelativePath(p: string): string | null {
	if (p.length === 0) return null;
	if (p.startsWith("/") || /^[A-Za-z]:[\\/]/.test(p)) return null;
	const parts: string[] = [];
	for (const seg of p.split("/")) {
		if (seg === "" || seg === ".") continue;
		if (seg === "..") return null;
		parts.push(seg);
	}
	return parts.length === 0 ? null : parts.join("/");
}

/**
 * F2 — the successor receipt destination must be a normalized path strictly
 * INSIDE the designated ACT-owned evidence root. Anything else (absolute,
 * escaping, unestablished root, the root itself) is a typed refusal.
 */
export function receiptDestinationReason(
	receiptPath: string,
	evidenceRoot: string,
): TypedReason | null {
	const root = normalizeRelativePath(evidenceRoot);
	if (root === null) {
		return {
			code: "PUBLICATION_EVIDENCE_ROOT_UNESTABLISHED",
			detail: evidenceRoot,
		};
	}
	const dest = normalizeRelativePath(receiptPath);
	if (dest === null)
		return { code: "PUBLICATION_DESTINATION_INVALID", detail: receiptPath };
	if (dest === root)
		return { code: "PUBLICATION_DESTINATION_INVALID", detail: receiptPath };
	if (!dest.startsWith(`${root}/`)) {
		return {
			code: "PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
			detail: receiptPath,
		};
	}
	return null;
}

interface CandidateInput {
	readonly subjectId: string;
	readonly receiptText: string;
	readonly receiptPath: string;
	/** F2 — evidence identity derived from the actual receipt/subject pairing. */
	readonly evidenceToken: string;
	readonly binding:
		| GateKernelBinding
		| CanonicalCompiledArtifactBinding
		| EspcComposedProofReceiptBinding;
	readonly registration: Registration;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	/** CQ-04 — acceptance ownership recorded in the successor entry. */
	readonly acceptedByAct: string;
	/** CQ-04 — acceptance-id prefix for the successor entry. */
	readonly acceptanceIdPrefix: string;
	/**
	 * ACT-CLINEMM-VTK-CQ-05-C4 — raw phase evidence bytes produced by the candidate
	 * run (path -> text), read from the working tree and overlaid on the candidate
	 * snapshot so the status authority observes them exactly as they will be committed.
	 */
	readonly evidenceTexts?: Readonly<Record<string, string>>;
}

interface CandidateResult {
	readonly validated: boolean;
	readonly reasons: readonly TypedReason[];
	readonly successor: SuccessorAcceptance | null;
	readonly indexText: string | null;
}

/**
 * Build the successor acceptance + candidate index, then attach both as
 * in-memory overrides on a candidate snapshot and re-run the STATUS AUTHORITY.
 * Publication is permitted ONLY when the authority itself reports the exact
 * declared scope CURRENT from that coherent candidate pair.
 */
function validateCandidate(input: CandidateInput): CandidateResult {
	const reasons: TypedReason[] = [];
	const sha = sha256Hex(input.receiptText);
	const binding:
		| GateKernelBinding
		| CanonicalCompiledArtifactBinding
		| EspcComposedProofReceiptBinding = {
		...input.binding,
		receiptPath: input.receiptPath,
	};
	const evidenceOverrides: Record<string, SnapshotOverride> = {};
	for (const [path, text] of Object.entries(input.evidenceTexts ?? {})) {
		evidenceOverrides[path] = { replaceText: text };
	}
	const evidenceObservedSnapshot = new FixtureSnapshot(
		input.snapshot,
		evidenceOverrides,
	);
	const canonicalObservation =
		input.binding.kind === "canonical-compiled-artifact"
			? buildCanonicalObservation(evidenceObservedSnapshot, {
					selectedIndexEntry: {
						qualifiedSubjectCommit: input.snapshot.commit,
						qualifiedSubjectTree: input.snapshot.tree,
					},
				})
			: null;
	const composedFamily = composedProofFamilyFor(input.binding.kind);
	const parsed =
		input.binding.kind === "canonical-compiled-artifact"
			? parseCanonicalArtifactReceipt(
					input.receiptText,
					binding as CanonicalCompiledArtifactBinding,
					input.subjectId,
					canonicalObservation,
				)
			: composedFamily !== null
				? composedFamily.parseReceipt(input.receiptText, {
						evidence: composedEvidenceView(evidenceObservedSnapshot),
						provenance: composedProvenance(input.snapshot),
						expectedExecutionOwnerAct: (
							binding as unknown as { executionOwnerAct: string }
						).executionOwnerAct,
						expectedExecutionSubject:
							input.snapshot.commit === null || input.snapshot.tree === null
								? null
								: {
										commit: input.snapshot.commit,
										tree: input.snapshot.tree,
									},
						confinedEvidenceRoot:
							(binding as unknown as { confinedEvidenceRoot?: string })
								.confinedEvidenceRoot ?? ".factory/evidence",
					})
				: parseGateKernelReceipt(
						input.receiptText,
						binding as GateKernelBinding,
					);
	if (!parsed.acceptanceValid) {
		return {
			validated: false,
			reasons: parsed.acceptanceReasons,
			successor: null,
			indexText: null,
		};
	}
	// ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — composed-proof invocation-root CUSTODY.
	// The committed receipt is only accepted when its recorded invocation root is
	// strictly INSIDE the ACT-owned evidence root that owns the receipt path.
	// ACT-CLINEMM-CQ-06-C3-C2 — the same custody guard now applies to BOTH known
	// composed families, dispatched by the registered binding discriminator.
	if (composedFamily !== null) {
		const rootReason = composedInvocationRootReason(
			composedFamily.custodyCodePrefix,
			input.receiptPath,
			(parsed as ComposedProofParseOutcome).invocationRoot,
		);
		if (rootReason !== null) {
			return {
				validated: false,
				reasons: [rootReason],
				successor: null,
				indexText: null,
			};
		}
	}
	const requiredPaths = input.binding.requiredInputs.map((r) => r.path);
	const fingerprint = inputClosureFingerprint(
		parsed.recordedInputs,
		requiredPaths,
	);
	if (fingerprint === null) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
			detail: input.subjectId,
		});
		return { validated: false, reasons, successor: null, indexText: null };
	}
	const commit = input.snapshot.commit;
	const tree = input.snapshot.tree;
	if (commit === null || tree === null) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
			detail: input.subjectId,
		});
		return { validated: false, reasons, successor: null, indexText: null };
	}
	const declaredScope = input.registration.declaredScope;
	if (declaredScope === null) {
		reasons.push({
			code: "ACCEPTED_RECEIPT_SCOPE_NOT_DECLARED",
			detail: input.subjectId,
		});
		return { validated: false, reasons, successor: null, indexText: null };
	}

	const priorText = input.snapshot.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	let priorEntries: AcceptedReceiptEntry[] = [];
	let schema: string = ACCEPTED_RECEIPT_INDEX_SCHEMA;
	if (priorText !== null) {
		try {
			const parsedIdx = JSON.parse(priorText) as {
				schema?: unknown;
				entries?: unknown;
			};
			if (typeof parsedIdx.schema === "string") schema = parsedIdx.schema;
			if (Array.isArray(parsedIdx.entries))
				priorEntries = parsedIdx.entries as AcceptedReceiptEntry[];
		} catch {
			reasons.push({
				code: "ACCEPTED_INDEX_PARSE_ERROR",
				detail: ACCEPTED_RECEIPT_INDEX_PATH,
			});
			return { validated: false, reasons, successor: null, indexText: null };
		}
	}

	const newId = successorAcceptanceId(
		input.subjectId,
		input.evidenceToken,
		input.acceptanceIdPrefix,
	);
	const superseded = priorEntries.find(
		(e) => e.subjectId === input.subjectId && e.acceptanceState === "ACCEPTED",
	);
	const successor: SuccessorAcceptance = {
		acceptanceId: newId,
		subjectId: input.subjectId,
		qualificationScope: declaredScope,
		requestedScope: declaredScope,
		receiptPath: input.receiptPath,
		receiptSha256: sha,
		requiredScopes: binding.requiredScopes,
		inputFingerprint: fingerprint,
		acceptanceState: "ACCEPTED",
		acceptedByAct: input.acceptedByAct,
		qualifiedSubjectCommit: commit,
		qualifiedSubjectTree: tree,
		supersedesAcceptanceId: superseded?.acceptanceId ?? null,
	};
	// One deterministic ACTIVE acceptance per subject/scope: drop the superseded
	// ACCEPTED entry for THIS subject only, keep everything else untouched.
	const kept = priorEntries.filter(
		(e) =>
			!(e.subjectId === input.subjectId && e.acceptanceState === "ACCEPTED"),
	);
	const nextEntries = [...kept, successor];
	const indexText = `${JSON.stringify({ schema, entries: nextEntries }, null, 2)}\n`;

	const overrides: Record<string, SnapshotOverride> = {
		...evidenceOverrides,
		[input.receiptPath]: { replaceText: input.receiptText },
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: indexText },
	};
	const candidate = new FixtureSnapshot(input.snapshot, overrides);
	const candidateReport = evaluateStatus(candidate, {
		observer: SUPPRESSED_OBSERVER,
		registrations: input.registrations,
	});
	const obs = candidateReport.subjects.find(
		(s) => s.subjectId === input.subjectId,
	);
	if (obs === undefined) {
		reasons.push({
			code: "CANDIDATE_SUBJECT_OBSERVATION_MISSING",
			detail: input.subjectId,
		});
		return { validated: false, reasons, successor: null, indexText: null };
	}
	if (
		obs.applicability.status !== "CURRENT" ||
		obs.applicability.scope !== declaredScope
	) {
		// ACT-CLINEMM-IEBC-01-C9-C2 — a status-only refusal is not diagnosable: the
		// OBSERVED applicability reason codes are part of the refusal so the exact
		// cause of a non-CURRENT candidate is observable instead of inferred. The
		// refusal itself, its code and its acceptance semantics are unchanged.
		const observedCodes = obs.applicability.reasons
			.map((r) => r.code)
			.join(",");
		reasons.push({
			code: "CANDIDATE_NOT_CURRENT",
			detail: `${input.subjectId}:${obs.applicability.status}:${obs.applicability.scope ?? "none"}:${observedCodes}`,
		});
		return { validated: false, reasons, successor, indexText };
	}
	return { validated: true, reasons: [], successor, indexText };
}

interface PublicationResult {
	readonly receiptPrepared: boolean;
	readonly indexPublished: boolean;
	readonly stage: AcceptanceStage;
	readonly reasons: readonly TypedReason[];
}

/** F2 — write ONE destination with no-clobber semantics. */
function writeDestination(
	path: string,
	contents: string,
	writeFile: (p: string, c: string) => void,
	readExisting: (p: string) => string | null,
	reasons: TypedReason[],
): boolean {
	const existing = readExisting(path);
	if (existing !== null) {
		// Identical accepted evidence is reused WITHOUT churn; different bytes at
		// the same destination are a collision and are never overwritten.
		if (existing === contents) return true;
		reasons.push({ code: "PUBLICATION_DESTINATION_CONFLICT", detail: path });
		return false;
	}
	try {
		writeFile(path, contents);
	} catch (error) {
		reasons.push({
			code: "PUBLICATION_WRITE_FAILED",
			detail: `${path}:${(error as Error).message}`,
		});
		return false;
	}
	return true;
}

/**
 * F2 — the smallest safe publication path: incumbent index custody is rechecked
 * immediately before publication, the successor receipt is written with
 * no-clobber semantics FIRST (so the index never points at absent evidence) and
 * the index is published last. A failed or conflicting publication leaves the
 * last valid acceptance intact and never claims success.
 */
function publishCandidate(input: {
	readonly receiptPath: string;
	readonly receiptText: string;
	readonly indexText: string;
	readonly deps: ExecuteDeps;
}): PublicationResult {
	const reasons: TypedReason[] = [];
	const writeFile = input.deps.writeFile;
	if (writeFile === undefined) {
		return {
			receiptPrepared: false,
			indexPublished: false,
			stage: "CANDIDATE_VALIDATED",
			reasons: [
				{ code: "PUBLICATION_SINK_UNAVAILABLE", detail: input.receiptPath },
			],
		};
	}
	const custody = (input.deps.indexCustodyProbe ?? (() => OK_DRIFT))();
	if (!custody.ok) {
		return {
			receiptPrepared: false,
			indexPublished: false,
			stage: "CANDIDATE_VALIDATED",
			reasons: [
				{ code: "INDEX_CUSTODY_CHANGED", detail: ACCEPTED_RECEIPT_INDEX_PATH },
				...custody.reasons,
			],
		};
	}
	const readExisting = input.deps.readFileIfExists ?? (() => null);
	const receiptPrepared = writeDestination(
		input.receiptPath,
		input.receiptText,
		writeFile,
		readExisting,
		reasons,
	);
	if (!receiptPrepared) {
		return {
			receiptPrepared: false,
			indexPublished: false,
			stage: "CANDIDATE_VALIDATED",
			reasons,
		};
	}
	try {
		writeFile(ACCEPTED_RECEIPT_INDEX_PATH, input.indexText);
	} catch (error) {
		reasons.push({
			code: "PUBLICATION_WRITE_FAILED",
			detail: `${ACCEPTED_RECEIPT_INDEX_PATH}:${(error as Error).message}`,
		});
		return {
			receiptPrepared: true,
			indexPublished: false,
			stage: "CANDIDATE_FILES_PREPARED",
			reasons,
		};
	}
	return {
		receiptPrepared: true,
		indexPublished: true,
		stage: "INDEX_PUBLISHED",
		reasons: [],
	};
}

/** F2 — refusal outcome carrying the raw run result and the exact stage reached. */
function refusedOutcome(input: {
	readonly subjectId: string;
	readonly invocation: QualificationInvocation | null;
	readonly run: QualificationRunResult | null;
	readonly reasons: readonly TypedReason[];
	readonly candidateValidated: boolean;
	readonly successor: SuccessorAcceptance | null;
	readonly stage: AcceptanceStage;
	readonly receiptPrepared: boolean;
	readonly postRunConservation: DriftProbeResult | null;
}): SubjectRunOutcome {
	return {
		subjectId: input.subjectId,
		invoked: input.run !== null,
		invocation: input.invocation,
		run: input.run,
		acceptance: "REFUSED",
		acceptanceReasons: input.reasons,
		successor: input.successor,
		candidateValidated: input.candidateValidated,
		candidateFilesPrepared: input.receiptPrepared,
		published: false,
		acceptanceStage: input.stage,
		postRunConservation: input.postRunConservation,
	};
}

/**
 * Execute the bounded, serial selection. ONE attempt per selected subject, no
 * retry, no fallback. The runner result is kept SEPARATE from acceptance:
 *
 *   pre-run subject probe -> runner -> POST-RUN conservation probe ->
 *   destination confinement -> candidate validation by the status authority ->
 *   index custody recheck -> no-clobber receipt write -> index publication
 *
 * Only a complete genuine successful run whose candidate pair the status
 * authority reports CURRENT AND whose execution context was conserved after the
 * run AND whose evidence could be published without clobbering anything is
 * ACCEPTED. Everything else is a typed refusal that conserves the raw result.
 */
export function executeSelectivePlan(
	plan: SelectivePlan,
	deps: ExecuteDeps,
): SelectiveReport {
	const startedAt = deps.clock();
	const toRun = plan.entries.filter((e) => e.willExecute).slice(0, plan.limit);
	const regBySubject = new Map(
		deps.registrations.map((r) => [r.subjectId, r] as const),
	);
	const outcomes: SubjectRunOutcome[] = [];
	let invocationCount = 0;

	for (const entry of toRun) {
		const route = entry.route;
		const reg = regBySubject.get(entry.subjectId) ?? null;
		const resolvedArgv =
			route === null
				? null
				: route.selectorKind === "composed-proof"
					? resolveComposedProofArgv(
							deps.snapshot.commit,
							composedProofInvocationOutDir(
								deps.evidenceRoot,
								deps.snapshot.commit,
							),
						)
					: route.argv;
		const invocation: QualificationInvocation | null =
			route === null || resolvedArgv === null
				? null
				: {
						subjectId: entry.subjectId,
						entrypoint: route.entrypoint,
						argv: resolvedArgv,
					};

		const drift = (deps.driftProbe ?? (() => OK_DRIFT))();
		if (
			!drift.ok ||
			invocation === null ||
			reg === null ||
			reg.binding === null
		) {
			outcomes.push({
				subjectId: entry.subjectId,
				invoked: false,
				invocation,
				run: null,
				acceptance: "NOT_ATTEMPTED",
				acceptanceReasons: drift.ok
					? [
							{
								code: "ROUTE_OR_REGISTRATION_UNAVAILABLE",
								detail: entry.subjectId,
							},
						]
					: drift.reasons,
				successor: null,
				candidateValidated: false,
				candidateFilesPrepared: false,
				published: false,
				acceptanceStage: "NONE",
				postRunConservation: null,
			});
			continue;
		}

		const run = deps.runner(invocation);
		invocationCount += 1;

		if (
			run.timedOut ||
			run.signal !== null ||
			run.exitStatus !== 0 ||
			run.receiptText === null
		) {
			const reasons: TypedReason[] = [];
			if (run.timedOut)
				reasons.push({ code: "RUNNER_TIMEOUT", detail: entry.subjectId });
			if (run.signal !== null) {
				reasons.push({ code: "RUNNER_INTERRUPTED", detail: run.signal });
			}
			if (run.exitStatus !== 0 && !run.timedOut && run.signal === null) {
				reasons.push({
					code: "RUNNER_NONZERO_EXIT",
					detail: String(run.exitStatus),
				});
			}
			if (run.receiptText === null)
				reasons.push({ code: "RUNNER_NO_RECEIPT_BYTES" });
			outcomes.push(
				refusedOutcome({
					subjectId: entry.subjectId,
					invocation,
					run,
					reasons,
					candidateValidated: false,
					successor: null,
					stage: "NONE",
					receiptPrepared: false,
					postRunConservation: null,
				}),
			);
			continue;
		}

		if (
			reg.binding.kind !== "gate-canonical-receipt-json" &&
			reg.binding.kind !== "canonical-compiled-artifact" &&
			!isComposedProofBindingKind(reg.binding.kind)
		) {
			outcomes.push(
				refusedOutcome({
					subjectId: entry.subjectId,
					invocation,
					run,
					reasons: [
						{
							code: "UNSUPPORTED_ROUTE_UNKNOWN_BINDING",
							detail: entry.subjectId,
						},
					],
					candidateValidated: false,
					successor: null,
					stage: "NONE",
					receiptPrepared: false,
					postRunConservation: null,
				}),
			);
			continue;
		}

		// F1 — the run is complete; the execution subject and its required-input
		// closure must STILL correspond to the committed subject before anything
		// observable is produced. Two endpoint probes do NOT establish continuous
		// isolation: the custody assumption is a clean tracked tree at the
		// committed HEAD/tree, measured before AND after the gate completed.
		const commit = deps.snapshot.commit;
		const tree = deps.snapshot.tree;
		const receiptSha256 = sha256Hex(run.receiptText);
		const evidenceToken =
			commit === null || tree === null
				? null
				: successorEvidenceIdentity({
						subjectId: entry.subjectId,
						commit,
						tree,
						receiptSha256,
					});
		const probeReceiptPath =
			evidenceToken === null
				? reg.binding.receiptPath
				: deps.receiptPathFor(entry.subjectId, evidenceToken);
		const probeFamily = composedProofFamilyFor(reg.binding.kind);
		const probeRecordedInputs: Readonly<Record<string, string>> =
			reg.binding.kind === "gate-canonical-receipt-json"
				? parseGateKernelReceipt(run.receiptText, {
						...(reg.binding as GateKernelBinding),
						receiptPath: probeReceiptPath,
					}).recordedInputs
				: probeFamily !== null
					? probeFamily.parseReceipt(run.receiptText, {
							// The post-run conservation probe only needs the candidate's
							// RECORDED inputs; the artifact/provenance verdict is the status
							// authority's, evaluated below from committed bytes.
							evidence: composedEvidenceView(deps.snapshot),
							provenance: composedProvenance(deps.snapshot),
							expectedExecutionOwnerAct: (
								reg.binding as unknown as { executionOwnerAct: string }
							).executionOwnerAct,
							expectedExecutionSubject: null,
							confinedEvidenceRoot:
								(reg.binding as unknown as { confinedEvidenceRoot?: string })
									.confinedEvidenceRoot ?? ".factory/evidence",
						}).recordedInputs
					: parseCanonicalArtifactReceipt(
							run.receiptText,
							{
								...(reg.binding as CanonicalCompiledArtifactBinding),
								receiptPath: probeReceiptPath,
							},
							entry.subjectId,
						).recordedInputs;
		const requiredPaths = reg.binding.requiredInputs.map((r) => r.path);
		const postRun = (deps.postRunContextProbe ?? (() => OK_DRIFT))(
			probeRecordedInputs,
			requiredPaths,
		);
		if (
			!postRun.ok ||
			evidenceToken === null ||
			commit === null ||
			tree === null
		) {
			const reasons: TypedReason[] = [
				{ code: "POST_RUN_CONTEXT_DRIFT", detail: entry.subjectId },
				...postRun.reasons,
			];
			if (evidenceToken === null || commit === null || tree === null) {
				reasons.push({
					code: "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
					detail: entry.subjectId,
				});
			}
			outcomes.push(
				refusedOutcome({
					subjectId: entry.subjectId,
					invocation,
					run,
					reasons,
					candidateValidated: false,
					successor: null,
					stage: "NONE",
					receiptPrepared: false,
					postRunConservation: postRun,
				}),
			);
			continue;
		}

		const receiptPath = deps.receiptPathFor(entry.subjectId, evidenceToken);
		const destinationReason = receiptDestinationReason(
			receiptPath,
			deps.evidenceRoot,
		);
		if (destinationReason !== null) {
			outcomes.push(
				refusedOutcome({
					subjectId: entry.subjectId,
					invocation,
					run,
					reasons: [destinationReason],
					candidateValidated: false,
					successor: null,
					stage: "NONE",
					receiptPrepared: false,
					postRunConservation: postRun,
				}),
			);
			continue;
		}

		// ACT-CLINEMM-VTK-CQ-05-C4 — read the candidate run's raw phase evidence
		// from the working tree so the candidate snapshot observes exactly the bytes
		// that the commit handoff will publish.
		const evidenceTexts: Record<string, string> = {};
		if (reg.binding.kind === "canonical-compiled-artifact") {
			try {
				const parsedReceipt = JSON.parse(run.receiptText) as {
					evidence?: { rawArtifacts?: { path?: unknown }[] };
				};
				const rawArtifacts = parsedReceipt.evidence?.rawArtifacts ?? [];
				for (const raw of rawArtifacts) {
					if (typeof raw?.path !== "string") continue;
					const text = deps.readFileIfExists
						? deps.readFileIfExists(raw.path)
						: null;
					if (text !== null) evidenceTexts[raw.path] = text;
				}
			} catch {
				// unparseable candidate receipt is refused by the status authority below
			}
		}
		if (isComposedProofBindingKind(reg.binding.kind)) {
			// ACT-CLINEMM-CQ-06-C3-C2 — BOTH composed families record their phase
			// artifacts in the same `phases[].artifacts[].path` shape; the paths are
			// normalized and confined by each family's own typed parser below.
			//
			// ACT-CLINEMM-CTX-01-C5 (B04) — the CTX composed runner records each
			// phase artifact by its BARE filename (`writeArtifact(outRoot, name,
			// text)` returns `{ path: name }`), while its typed parser re-reads the
			// ACTUAL bytes at `${invocationRoot}/${requiredFile}`. The overlay must
			// therefore key the CTX bytes by the CONFINED INVOCATION-ROOT path,
			// derived from the AUTHORITATIVE canonical invocation output location
			// (evidence root + resolved subject commit) — never from a
			// receipt-supplied path. Every foreign composed family already records
			// repo-relative paths and is untouched.
			const isCtx = reg.binding.kind === CTX01C2_COMPOSED_BINDING_KIND;
			// ACT-CLINEMM-ALM-05-C8 — the ALM-05 campaign records each phase
			// artifact by its BARE filename relative to its confined invocation
			// root (like CTX); its strict parser re-reads the actual bytes at
			// `${invocationRoot}/${rel}`. Key the overlay by the AUTHORITATIVE
			// confined invocation-root path, never by a receipt-supplied path.
			const isAlm05 = reg.binding.kind === ALM05_RECEIPT_BINDING_KIND;
			const invocationRootScoped = isCtx || isAlm05;
			const ctxPrefix = invocationRootScoped
				? composedProofInvocationOutDir(deps.evidenceRoot, deps.snapshot.commit)
				: null;
			// An invocation-root prefix that cannot be established refuses to
			// fabricate an overlay: the parser then observes no bytes and fails
			// closed.
			if (!invocationRootScoped || ctxPrefix !== null) {
				try {
					const parsedReceipt = JSON.parse(run.receiptText) as {
						phases?: { artifacts?: { path?: unknown }[] }[];
					};
					for (const phase of parsedReceipt.phases ?? []) {
						for (const artifact of phase?.artifacts ?? []) {
							if (typeof artifact?.path !== "string") continue;
							const path = normalizeRelativePath(artifact.path);
							if (path === null) continue;
							const key = ctxPrefix === null ? path : `${ctxPrefix}/${path}`;
							const text = deps.readFileIfExists
								? deps.readFileIfExists(key)
								: null;
							if (text !== null) evidenceTexts[key] = text;
						}
					}
				} catch {
					// unparseable candidate receipt is refused by the status authority below
				}
			}
			// ACT-CLINEMM-CTX-01-C7 (Q03): the CTX segment evidence lives at the
			// CANONICAL C7 ACT root (outside the invocation root) and is NOT part
			// of `phases[].artifacts[]`. Bring the exact plan / manifest / raw
			// bytes into this candidate evidence view so the committed receiver
			// and the candidate receiver observe the SAME bytes.
			if (isCtx && ctxPrefix !== null) {
				for (const [key, text] of Object.entries(
					ctx01c7SegmentOverlayTexts(deps.readFileIfExists),
				)) {
					evidenceTexts[key] = text;
				}
			}
		}
		const candidate = validateCandidate({
			subjectId: entry.subjectId,
			receiptText: run.receiptText,
			receiptPath,
			evidenceToken,
			binding: reg.binding,
			registration: reg,
			snapshot: deps.snapshot,
			registrations: deps.registrations,
			acceptedByAct: deps.acceptedByAct ?? SELECTIVE_ACCEPTED_BY_ACT,
			acceptanceIdPrefix: deps.acceptanceIdPrefix ?? "ACC-CQ03",
			evidenceTexts,
		});

		if (!candidate.validated || candidate.indexText === null) {
			outcomes.push(
				refusedOutcome({
					subjectId: entry.subjectId,
					invocation,
					run,
					reasons: candidate.reasons,
					candidateValidated: false,
					successor: null,
					stage: "NONE",
					receiptPrepared: false,
					postRunConservation: postRun,
				}),
			);
			continue;
		}

		const publication = publishCandidate({
			receiptPath,
			receiptText: run.receiptText,
			indexText: candidate.indexText,
			deps,
		});
		if (!publication.indexPublished) {
			outcomes.push(
				refusedOutcome({
					subjectId: entry.subjectId,
					invocation,
					run,
					reasons: publication.reasons,
					candidateValidated: true,
					successor: null,
					stage: publication.stage,
					receiptPrepared: publication.receiptPrepared,
					postRunConservation: postRun,
				}),
			);
			continue;
		}

		outcomes.push({
			subjectId: entry.subjectId,
			invoked: true,
			invocation,
			run,
			acceptance: "ACCEPTED",
			acceptanceReasons: [],
			successor: candidate.successor,
			candidateValidated: true,
			candidateFilesPrepared: true,
			published: true,
			acceptanceStage: "INDEX_PUBLISHED",
			postRunConservation: postRun,
		});
	}

	return {
		schema: SELECTIVE_SCHEMA,
		evaluatedCommit: plan.evaluatedCommit,
		evaluatedTree: plan.evaluatedTree,
		startedAt,
		finishedAt: deps.clock(),
		invocationCount,
		outcomes,
	};
}

// ---------------------------------------------------------------------------
// Human rendering of the same records
// ---------------------------------------------------------------------------

export function formatPlanHuman(plan: SelectivePlan): string {
	const lines: string[] = [];
	lines.push(`selective-requalification plan (${plan.schema})`);
	lines.push(`  commit/candidate: ${plan.evaluatedCommit ?? "unresolved"}`);
	lines.push(
		`  execute: ${plan.execute}   limit: ${plan.limit}   selected: [${plan.selected.join(",")}]`,
	);
	lines.push(
		`  environment: ${plan.environment.ok ? "OK" : "NOT-READY"} (${plan.environment.selectedEnvironment ?? "unset"})`,
	);
	lines.push("");
	for (const e of plan.entries) {
		const willRun = e.willExecute ? " RUN" : "";
		lines.push(
			`${e.subjectId}  ${e.applicability}  action=${e.selectionAction}${willRun}  supported=${e.supported}  ready=${e.readiness}`,
		);
		for (const r of e.reasons) {
			lines.push(`    - ${r.code}${r.detail ? `: ${r.detail}` : ""}`);
		}
	}
	return lines.join("\n");
}

export function formatReportHuman(report: SelectiveReport): string {
	const lines: string[] = [];
	lines.push(`selective-requalification report (${report.schema})`);
	lines.push(`  commit/candidate: ${report.evaluatedCommit ?? "unresolved"}`);
	lines.push(`  invocations: ${report.invocationCount}`);
	lines.push(`  window: ${report.startedAt} .. ${report.finishedAt}`);
	lines.push("");
	for (const o of report.outcomes) {
		lines.push(
			`${o.subjectId}  invoked=${o.invoked}  acceptance=${o.acceptance}  published=${o.published}`,
		);
		if (o.invocation !== null)
			lines.push(
				`    - cmd: ${o.invocation.entrypoint} ${o.invocation.argv.join(" ")}`,
			);
		if (o.run !== null) {
			lines.push(
				`    - exit=${o.run.exitStatus} signal=${o.run.signal} timedOut=${o.run.timedOut}`,
			);
		}
		for (const r of o.acceptanceReasons) {
			lines.push(`    - ${r.code}${r.detail ? `: ${r.detail}` : ""}`);
		}
	}
	return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Real execution seams — pinned environment preflight, git drift probe, spawn
// runner. ALL of them use FIXED repository-owned arguments; nothing from a
// receipt, manifest, status, filename or other untrusted content is executed.
// ---------------------------------------------------------------------------

function firstLine(text: string): string | null {
	const line = text
		.split(/\r?\n/)
		.map((l) => l.trim())
		.find((l) => l.length > 0);
	return line ?? null;
}

/**
 * Preflight the SELECTED qualification environment (the registered pinned nix
 * devShell). Reports the OBSERVED effective tool identities; a mismatch with a
 * declared pin is a typed NOT-READY reason, never a silent downgrade.
 */
export function preflightPinnedEnvironment(
	repoRoot: string,
	timeoutMs = 120_000,
): EnvironmentPreflight {
	const reasons: TypedReason[] = [];
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3 (a DEMONSTRATED in-scope preflight defect).
	//
	// The pinned devShell provides dafny, z3 and node, but NOT bun: bun is the
	// authorized HOST runner, invoked by ABSOLUTE path. Requiring `bun --version`
	// from inside the devShell therefore made every canonical run fail closed with
	// PINNED_ENVIRONMENT_NOT_RESOLVED: 127 even though dafny 4.11.0, z3 4.16.0 and
	// node v22.22.3 resolved correctly (observed). The bun identity is instead
	// probed from the ABSOLUTE path of the running bun binary (process.execPath);
	// the pinned dafny/z3/node probes, every declared version pin and the
	// fail-closed behaviour for a genuinely missing tool are unchanged. The
	// offline lock is additionally not rewritten, per the admitted invocation.
	const bunBin = process.execPath;
	const shell = spawnSync(
		"nix",
		[
			"develop",
			"--offline",
			"--no-write-lock-file",
			"path:./tools/formal-verification",
			"--command",
			"bash",
			"-c",
			`dafny --version; z3 --version; node --version; "${bunBin}" --version`,
		],
		{
			cwd: repoRoot,
			encoding: "utf8",
			timeout: timeoutMs,
			maxBuffer: 8 * 1024 * 1024,
		},
	);
	if (shell.error !== undefined || shell.status !== 0) {
		reasons.push({
			code: "PINNED_ENVIRONMENT_NOT_RESOLVED",
			detail: String(shell.status ?? shell.error?.message ?? "unknown"),
		});
		return { ok: false, selectedEnvironment: null, reasons };
	}
	const lines = (shell.stdout ?? "")
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const dafny = lines.find((l) => /^\d+\.\d+\.\d+$/.test(l)) ?? null;
	const z3Line = lines.find((l) => l.startsWith("Z3 version")) ?? null;
	const z3Match =
		z3Line !== null ? /Z3 version (\d+\.\d+\.\d+)/.exec(z3Line) : null;
	const z3 = z3Match !== null ? z3Match[1] : null;
	const nodeLine = lines.find((l) => l.startsWith("v")) ?? null;
	const nodeMajor =
		nodeLine !== null ? (/^v(\d+)\./.exec(nodeLine)?.[1] ?? null) : null;
	const bunLine =
		lines.find((l) => /^\d+\.\d+\.\d+$/.test(l) && l !== dafny) ?? null;
	if (dafny === null || dafny !== GATE_PINNED_DAFNY_VERSION) {
		reasons.push({
			code: "PINNED_DAFNY_MISMATCH",
			detail: `${dafny ?? "absent"}!=${GATE_PINNED_DAFNY_VERSION}`,
		});
	}
	if (z3 === null || z3 !== GATE_PINNED_SOLVER_VERSION) {
		reasons.push({
			code: "PINNED_SOLVER_MISMATCH",
			detail: `${z3 ?? "absent"}!=${GATE_PINNED_SOLVER_VERSION}`,
		});
	}
	if (nodeMajor === null || nodeMajor !== GATE_PINNED_NODE_MAJOR) {
		reasons.push({
			code: "PINNED_NODE_MISMATCH",
			detail: `${nodeMajor ?? "absent"}!=major ${GATE_PINNED_NODE_MAJOR}`,
		});
	}
	if (bunLine === null) reasons.push({ code: "BUN_UNAVAILABLE" });
	return {
		ok: reasons.length === 0,
		selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
		reasons,
	};
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — effective-environment preflight for the canonical
 * compiled-artifact route. It observes the ACTUAL pinned toolchain that the
 * canonical campaign uses (not a nix devShell): the repository-tracked Elm
 * 0.19.2 compiler, Dafny 4.11.0, the pinned Z3 4.16.0 exposed by the pinned Dafny
 * wrapper, plus node and bun. A missing or drifted effective tool is a typed
 * refusal (never a silent rename), so an unready route cannot run.
 */
export function preflightCanonicalEnvironment(
	repoRoot: string,
	timeoutMs = 120_000,
): EnvironmentPreflight {
	const reasons: TypedReason[] = [];
	const sh = (cmd: string, args: readonly string[]) =>
		spawnSync(cmd, [...args], {
			cwd: repoRoot,
			encoding: "utf8",
			timeout: timeoutMs,
			maxBuffer: 8 * 1024 * 1024,
		});
	const elmBin = join(
		repoRoot,
		"apps/vscode/elm/completion-authority/vendor/elm",
	);
	let elmVersion: string | null = null;
	if (existsSync(elmBin)) {
		const r = sh(elmBin, ["--version"]);
		if (r.status === 0) elmVersion = (r.stdout ?? "").trim();
	}
	if (elmVersion !== "0.19.2") {
		reasons.push({
			code: "CANONICAL_ELM_COMPILER_MISMATCH",
			detail: `${elmVersion ?? "absent"}!=0.19.2`,
		});
	}
	const dafnyWhich = (sh("which", ["dafny"]).stdout ?? "").trim();
	let dafnyVersion: string | null = null;
	let solverVersion: string | null = null;
	if (dafnyWhich.length > 0) {
		const r = sh(dafnyWhich, ["--version"]);
		if (r.status === 0) dafnyVersion = (r.stdout ?? "").trim();
		const dafnyPath =
			(sh("readlink", ["-f", dafnyWhich]).stdout ?? "").trim() || dafnyWhich;
		if (existsSync(dafnyPath)) {
			const wrapper = readFileSync(dafnyPath, "utf8");
			const m = /\/nix\/store\/[A-Za-z0-9._+-]*z3[A-Za-z0-9._+-]*\/bin/.exec(
				wrapper,
			);
			if (m !== null) {
				const z3 = join(m[0], "z3");
				if (existsSync(z3)) {
					const z = sh(z3, ["--version"]);
					const mm = /Z3 version (\d+\.\d+\.\d+)/.exec(z.stdout ?? "");
					if (mm !== null) solverVersion = mm[1];
				}
			}
		}
	}
	if (dafnyVersion !== GATE_PINNED_DAFNY_VERSION) {
		reasons.push({
			code: "CANONICAL_DAFNY_MISMATCH",
			detail: `${dafnyVersion ?? "absent"}!=${GATE_PINNED_DAFNY_VERSION}`,
		});
	}
	if (solverVersion !== GATE_PINNED_SOLVER_VERSION) {
		reasons.push({
			code: "CANONICAL_SOLVER_MISMATCH",
			detail: `${solverVersion ?? "absent"}!=${GATE_PINNED_SOLVER_VERSION}`,
		});
	}
	if (sh("node", ["--version"]).status !== 0)
		reasons.push({ code: "CANONICAL_NODE_UNAVAILABLE" });
	if (sh("bun", ["--version"]).status !== 0)
		reasons.push({ code: "CANONICAL_BUN_UNAVAILABLE" });
	// ACT-CLINEMM-VTK-CQ-05-C3 — EFFECTIVE DEPENDENCY PREFLIGHT. Before any
	// qualification starts, the committed external dependency commitment must parse,
	// correspond exactly to elm.json, and the effective ELM_HOME package content must
	// match the committed material digests. A missing/differing/unobservable
	// dependency is a typed refusal (no implicit repin, no silent coverage shrink).
	{
		const commitmentText = existsSync(
			join(repoRoot, ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH),
		)
			? readFileSync(
					join(repoRoot, ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH),
					"utf8",
				)
			: null;
		if (commitmentText === null) {
			reasons.push({
				code: "CANONICAL_EXTERNAL_COMMITMENT_UNOBSERVABLE",
				detail: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
			});
		} else {
			const parsed = parseExternalDependencyCommitment(commitmentText);
			if (parsed.commitment === null) {
				reasons.push({
					code: "CANONICAL_EXTERNAL_COMMITMENT_INVALID",
					detail: parsed.reasons.map((r) => r.code).join(","),
				});
			} else {
				const elmJsonPath = join(
					repoRoot,
					"apps/vscode/elm/task-work-ledger/elm.json",
				);
				const elmJsonText = existsSync(elmJsonPath)
					? readFileSync(elmJsonPath, "utf8")
					: null;
				if (elmJsonText === null) {
					reasons.push({ code: "CANONICAL_RESOLVER_ELM_JSON_UNOBSERVABLE" });
				} else {
					const resolveCheck = verifyResolverCorrespondence(
						elmJsonText,
						parsed.commitment,
					);
					if (!resolveCheck.ok) {
						reasons.push({
							code: "CANONICAL_RESOLVER_DRIFT",
							detail: resolveCheck.reasons.map((r) => r.code).join(","),
						});
					}
				}
				const candidates = [
					"/tmp/elm-home",
					join(process.env.HOME ?? "", ".elm"),
				];
				const home =
					candidates.find((c) => existsSync(join(c, "0.19.2", "packages"))) ??
					null;
				if (home === null) {
					reasons.push({ code: "CANONICAL_EXTERNAL_CONTENT_UNOBSERVABLE" });
				} else {
					const content = verifyExternalDependencyContents(
						join(home, "0.19.2", "packages"),
						parsed.commitment,
					);
					if (!content.ok) {
						reasons.push({
							code: "CANONICAL_EXTERNAL_CONTENT_MISMATCH",
							detail: content.reasons.map((r) => r.code).join(","),
						});
					}
				}
			}
		}
	}
	return {
		ok: reasons.length === 0,
		selectedEnvironment: "single-host-effective-toolchain",
		reasons,
	};
}

/**
 * Drift probe: proves the executed subject is the exact committed subject with
 * a clean TRACKED tree. Untracked foreign residue may remain (it is reported by
 * the status authority separately, never promoted into proof).
 */
export function gitDriftProbe(
	repoRoot: string,
	expectedCommit: string,
	expectedTree: string,
): DriftProbeResult {
	const rev = spawnSync("git", ["rev-parse", "HEAD"], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 15_000,
	});
	const tree = spawnSync("git", ["rev-parse", "HEAD^{tree}"], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 15_000,
	});
	const porcelain = spawnSync(
		"git",
		["status", "--porcelain", "--untracked-files=no"],
		{
			cwd: repoRoot,
			encoding: "utf8",
			timeout: 15_000,
		},
	);
	const reasons: TypedReason[] = [];
	const head = (rev.stdout ?? "").trim();
	const treeId = (tree.stdout ?? "").trim();
	if (rev.status !== 0 || head !== expectedCommit) {
		reasons.push({
			code: "SUBJECT_COMMIT_DRIFT",
			detail: `${head || "unresolved"}!=${expectedCommit}`,
		});
	}
	if (tree.status !== 0 || treeId !== expectedTree) {
		reasons.push({
			code: "SUBJECT_TREE_DRIFT",
			detail: `${treeId || "unresolved"}!=${expectedTree}`,
		});
	}
	if (porcelain.status !== 0 || (porcelain.stdout ?? "").trim().length > 0) {
		reasons.push({
			code: "TRACKED_WORKTREE_DIRTY",
			detail: firstLine(porcelain.stdout ?? "") ?? "status-unavailable",
		});
	}
	return { ok: reasons.length === 0, reasons };
}

/**
 * F1 — post-run conservation probe used by the real CLI. It revalidates, AFTER
 * the gate completed and BEFORE acceptance becomes observable:
 *
 *  - the committed subject HEAD/tree still resolves to the expected identity and
 *    the tracked worktree is clean (the pre-run probe is repeated, not trusted),
 *  - every required input of the registration was RECORDED by the receipt,
 *  - the receipt's recorded hash for each required input equals the blob stored
 *    in the committed execution subject (so the gate measured THAT subject).
 *
 * The custody assumption (stated, not implied): a clean tracked worktree plus
 * two endpoint observations bound the interval; they do NOT prove continuous
 * isolation against an out-of-band mutator. Unobservable or changed inputs are
 * refusals.
 */
export function gitContextConservationProbe(
	repoRoot: string,
	snapshot: Snapshot,
	requiredPaths: readonly string[],
	recordedInputs: Readonly<Record<string, string>>,
): DriftProbeResult {
	const expectedCommit = snapshot.commit;
	const expectedTree = snapshot.tree;
	if (expectedCommit === null || expectedTree === null) {
		return { ok: false, reasons: [{ code: "EXECUTION_SUBJECT_UNRESOLVED" }] };
	}
	const drift = gitDriftProbe(repoRoot, expectedCommit, expectedTree);
	const reasons: TypedReason[] = [...drift.reasons];
	// Fresh git object reader: no cached reads from the pre-run observation.
	const subject = new GitSnapshot(repoRoot, expectedCommit);
	for (const p of requiredPaths) {
		const recorded = recordedInputs[p];
		if (recorded === undefined) {
			reasons.push({ code: "POST_RUN_INPUT_CLOSURE_UNRECORDED", detail: p });
			continue;
		}
		const entry = subject.read(p);
		if (entry.objectType !== "blob" || entry.sha256 === null) {
			reasons.push({ code: "POST_RUN_INPUT_UNOBSERVABLE", detail: p });
			continue;
		}
		if (entry.sha256 !== recorded) {
			reasons.push({ code: "POST_RUN_INPUT_DRIFT", detail: p });
		}
	}
	return { ok: reasons.length === 0, reasons };
}

/**
 * F2 — incumbent accepted-index custody probe: immediately before publication
 * the live index bytes must equal the index the candidate was validated against
 * (the evaluated snapshot). A divergent, missing or newly created index is a
 * conflict and nothing is published.
 */
export function gitAcceptedIndexCustodyProbe(
	repoRoot: string,
	snapshot: Snapshot,
): DriftProbeResult {
	const expected = snapshot.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	const abs = resolve(repoRoot, ACCEPTED_RECEIPT_INDEX_PATH);
	let live: string | null = null;
	try {
		if (existsSync(abs)) live = readFileSync(abs, "utf8");
	} catch {
		live = null;
	}
	if (expected === null && live === null) return { ok: true, reasons: [] };
	if (expected === null || live === null || live !== expected) {
		return {
			ok: false,
			reasons: [
				{ code: "INDEX_CUSTODY_CHANGED", detail: ACCEPTED_RECEIPT_INDEX_PATH },
			],
		};
	}
	return { ok: true, reasons: [] };
}

/**
 * F3/F4 — the execution receipt directory must resolve INSIDE the designated
 * ACT-owned evidence root. Returns the typed reason, or null when confined.
 */
export function evidenceDirectoryReason(
	repoRoot: string,
	receiptDir: string,
): TypedReason | null {
	const rel = relative(resolve(repoRoot), resolve(receiptDir))
		.split(sep)
		.join("/");
	if (rel.length === 0) {
		return { code: "PUBLICATION_DESTINATION_INVALID", detail: receiptDir };
	}
	for (const root of SELECTIVE_ALLOWED_EVIDENCE_ROOTS) {
		if (receiptDestinationReason(`${rel}/receipt.json`, root) === null)
			return null;
	}
	return receiptDestinationReason(
		`${rel}/receipt.json`,
		SELECTIVE_ACT_EVIDENCE_ROOT,
	);
}

/** The ACT-owned evidence root that confines a receipt directory, if any. */
export function evidenceRootForDirectory(
	repoRoot: string,
	receiptDir: string,
): string | null {
	const rel = relative(resolve(repoRoot), resolve(receiptDir))
		.split(sep)
		.join("/");
	if (rel.length === 0) return null;
	for (const root of SELECTIVE_ALLOWED_EVIDENCE_ROOTS) {
		if (receiptDestinationReason(`${rel}/receipt.json`, root) === null)
			return root;
	}
	return null;
}

export interface SpawnRunnerOptions {
	readonly repoRoot: string;
	readonly timeoutMs?: number;
	readonly env?: Readonly<Record<string, string>>;
}

/** The exact composed-proof entrypoints (one per known family, never more). */
const COMPOSED_PROOF_ENTRYPOINTS: readonly string[] =
	COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.entrypoint);

/** Reject anything that is not an allowlisted kernel/canonical invocation. */
function assertAllowlistedInvocation(
	invocation: QualificationInvocation,
): void {
	if (COMPOSED_PROOF_ENTRYPOINTS.includes(invocation.entrypoint)) {
		// Fixed shape: --ref <40-hex> --out-dir <normalized ACT-owned subdir>.
		if (
			invocation.argv.length !== 4 ||
			invocation.argv[0] !== "--ref" ||
			invocation.argv[2] !== "--out-dir"
		) {
			throw new Error(`unlisted argv: ${JSON.stringify(invocation.argv)}`);
		}
		const ref = invocation.argv[1] as string;
		if (!/^[0-9a-f]{40}$/.test(ref))
			throw new Error(`unlisted composed-proof ref: ${ref}`);
		const outDir = invocation.argv[3] as string;
		const normalized = normalizeRelativePath(outDir);
		if (normalized === null || normalized !== outDir) {
			throw new Error(`unlisted composed-proof out-dir: ${outDir}`);
		}
		// The invocation root must be STRICTLY INSIDE one of the exact ACT-owned
		// evidence roots (never the root itself, never another ACT's root).
		const confined = SELECTIVE_ALLOWED_EVIDENCE_ROOTS.some(
			(root) =>
				receiptDestinationReason(`${normalized}/receipt.json`, root) === null,
		);
		if (!confined) {
			throw new Error(
				`composed-proof out-dir is not confined to an ACT evidence root: ${outDir}`,
			);
		}
		// ACT-CLINEMM-CQ-06-C3-C2-C1 — the SDT-05 route writes ONLY inside THIS
		// act's own authorized root. A sealed historical SDT-05 root (the C3-C2
		// transport acceptance, the C3-C1-C1 source closure) is read-only custody
		// and never a fresh write destination, even though it is an ACT root.
		if (
			invocation.entrypoint === SDT05_COMPOSED_ENTRYPOINT &&
			receiptDestinationReason(
				`${normalized}/receipt.json`,
				SDT05_TRANSPORT_EVIDENCE_ROOT,
			) !== null
		) {
			throw new Error(
				`SDT-05 composed-proof out-dir is not confined to the authorized ACT root: ${outDir}`,
			);
		}
		// ACT-CLINEMM-IWAD-01-C17 — the IWAD route writes ONLY strictly inside THIS
		// act's own authorized root. A sibling/ancestor root (including the sealed
		// C6/C7/C15/C16 evidence roots) is never a fresh write destination.
		if (
			invocation.entrypoint === IWAD01_COMPOSED_ENTRYPOINT &&
			receiptDestinationReason(
				`${normalized}/receipt.json`,
				IWAD01_TRANSPORT_EVIDENCE_ROOT,
			) !== null
		) {
			throw new Error(
				`IWAD-01 composed-proof out-dir is not confined to the authorized ACT root: ${outDir}`,
			);
		}
		return;
	}
	if (invocation.entrypoint === VTK10_CANONICAL_REPOSITORY_ENTRYPOINT) {
		if (
			invocation.argv.length !== 1 ||
			invocation.argv[0] !== "--emit-descriptor"
		) {
			throw new Error(`unlisted argv: ${JSON.stringify(invocation.argv)}`);
		}
		return;
	}
	if (invocation.entrypoint !== GATE_QUALIFY_ENTRY) {
		throw new Error(`unlisted entrypoint: ${invocation.entrypoint}`);
	}
	if (invocation.argv.length !== 2 || invocation.argv[0] !== "--kernel") {
		throw new Error(`unlisted argv: ${JSON.stringify(invocation.argv)}`);
	}
	const kernelId = invocation.argv[1] as string;
	if (!KERNELS.some((k) => k.kernelId === kernelId)) {
		throw new Error(`unlisted kernel selector: ${kernelId}`);
	}
}

/**
 * The exact fresh TRANSPORT env pair a composed-proof family's campaign needs
 * to authorize its write identity, keyed by the registered binding discriminator.
 *
 * Hand the fresh execution identity to the family campaign so the receipt records
 * THIS act as execution owner and confines its output root to THIS act's own
 * evidence root. The pair is the ONE authorized complete pair (owner + root)
 * bound to the already-confined argv out-dir; a missing, foreign, mixed, sealed
 * or historical pair is refused by the runner itself. An unknown / non-composed
 * kind yields no env (never a wildcard).
 */
export function composedTransportEnvFor(
	bindingKind: string | undefined,
): Record<string, string> {
	if (bindingKind === SDT05_COMPOSED_BINDING_KIND) {
		return {
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
		};
	}
	if (bindingKind === SDT02_COMPOSED_BINDING_KIND) {
		return {
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
		};
	}
	if (bindingKind === IWAD01_COMPOSED_BINDING_KIND) {
		return {
			[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]:
				IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]: IWAD01_TRANSPORT_EVIDENCE_ROOT,
		};
	}
	return {};
}

/**
 * The real qualification runner: spawns the pinned devShell and the incumbent
 * gate entrypoint for ONE allowlisted kernel selection, capturing the receipt
 * to an isolated temp file. No retry, no shell string interpolation.
 */
export function spawnQualificationRunner(
	options: SpawnRunnerOptions,
): QualificationRunner {
	const timeoutMs = options.timeoutMs ?? 1_800_000;
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3 (a DEMONSTRATED in-scope runner defect).
	//
	// The pinned devShell provides dafny, z3 and node, but NOT bun: bun is the
	// authorized HOST runner and is invoked by ABSOLUTE path. Passing the bare
	// name `bun` to `nix develop --command` made the ACTUAL canonical invocation
	// fail with `exec: bun: not found` (observed: exitStatus 127,
	// RUNNER_NONZERO_EXIT + RUNNER_NO_RECEIPT_BYTES) even though the environment
	// preflight had resolved. The bun identity is now the ABSOLUTE path of the
	// running bun binary (process.execPath), exactly as the accepted preflight
	// fix does; every pinned dafny/z3/node identity and the fail-closed behaviour
	// for a genuinely missing tool are unchanged.
	const bunExecutable = process.execPath;
	return (invocation: QualificationInvocation): QualificationRunResult => {
		assertAllowlistedInvocation(invocation);
		const composedFamily = COMPOSED_PROOF_FAMILY_ADAPTERS.find(
			(a) => a.entrypoint === invocation.entrypoint,
		);
		const composed = composedFamily !== undefined;
		const receiptPath = join(
			tmpdir(),
			`cq03-qualify-${process.pid}-${Date.now()}.receipt.json`,
		);
		const composedEnv: Record<string, string> = composedTransportEnvFor(
			composedFamily?.bindingKind,
		);
		const childEnv = composed
			? { ...process.env, ...composedEnv, ...(options.env ?? {}) }
			: { ...process.env, ...(options.env ?? {}), RECEIPT_OUT: receiptPath };
		// ACT-CLINEMM-ESPC-03-C1-C14 — W3 (a DEMONSTRATED in-scope runner defect).
		//
		// The composed campaign probes the authorized host runner BY NAME
		// (probeTool("bun", "--version")) and records that probe as the effective
		// toolchain identity. Inside the pinned devShell bun is NOT on PATH, so the
		// real canonical invocation refused with EFFECTIVE_TOOL_MISSING:bun
		// (observed at 2db1c21b5b4020597dca481efc972bf5c74601b1: toolchain.bun.path
		// null while bunRuntimeVersion was 1.4.4, 37 refusal reasons).
		//
		// Measured: nix develop APPENDS the incoming PATH, and only the ABSOLUTE
		// directory of the running bun binary resolves (`bun --version` -> 1.4.4
		// inside the devShell with it prepended). The bun directory is therefore
		// prepended to the child PATH, exactly as the incumbent SDK freshness script
		// does, so the campaign resolves the SAME authorized host binary the runner
		// already invokes by absolute path. No version pin is relaxed, no other tool
		// identity changes, and nothing else in the child environment is altered.
		const bunDir = dirname(bunExecutable);
		childEnv.PATH =
			childEnv.PATH === undefined
				? bunDir
				: `${bunDir}${delimiter}${childEnv.PATH}`;
		const canonical =
			invocation.entrypoint === VTK10_CANONICAL_REPOSITORY_ENTRYPOINT;
		const r = canonical
			? spawnSync(bunExecutable, [invocation.entrypoint, ...invocation.argv], {
					cwd: options.repoRoot,
					env: childEnv,
					encoding: "utf8",
					timeout: timeoutMs,
					maxBuffer: 128 * 1024 * 1024,
				})
			: composed
				? spawnSync(
						"nix",
						[
							"develop",
							"--offline",
							"path:./tools/formal-verification",
							"--command",
							bunExecutable,
							invocation.entrypoint,
							...invocation.argv,
						],
						{
							cwd: options.repoRoot,
							env: childEnv,
							encoding: "utf8",
							timeout: timeoutMs,
							maxBuffer: 128 * 1024 * 1024,
						},
					)
				: spawnSync(
						"nix",
						[
							"develop",
							"--offline",
							"path:./tools/formal-verification",
							"--command",
							"bash",
							invocation.entrypoint,
							...invocation.argv,
						],
						{
							cwd: options.repoRoot,
							env: childEnv,
							encoding: "utf8",
							timeout: timeoutMs,
							maxBuffer: 128 * 1024 * 1024,
						},
					);
		// The composed-proof campaign writes its OWN receipt inside its recorded
		// invocation root; the kernel/canonical routes keep the isolated temp file.
		const receiptReadPath = composed
			? resolve(
					options.repoRoot,
					invocation.argv[3] as string,
					(composedFamily as (typeof COMPOSED_PROOF_FAMILY_ADAPTERS)[number])
						.receiptFilename,
				)
			: receiptPath;
		let receiptText: string | null = null;
		try {
			if (existsSync(receiptReadPath))
				receiptText = readFileSync(receiptReadPath, "utf8");
		} catch {
			receiptText = null;
		}
		const errCode = (r.error as NodeJS.ErrnoException | undefined)?.code;
		return {
			exitStatus: r.status ?? null,
			signal: r.signal ?? null,
			timedOut: errCode === "ETIMEDOUT",
			stdout: r.stdout ?? "",
			stderr: r.stderr ?? "",
			receiptText,
		};
	};
}

// ---------------------------------------------------------------------------
// CLI — development-only, read-only by default
// ---------------------------------------------------------------------------

export interface CliIo {
	readonly stdout?: (s: string) => void;
	readonly repoRoot?: string;
	readonly snapshot?: Snapshot;
	readonly registrations?: readonly Registration[];
	readonly runner?: QualificationRunner;
	readonly clock?: () => string;
	readonly driftProbe?: () => DriftProbeResult;
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
	readonly readFileIfExists?: ExecuteDeps["readFileIfExists"];
	readonly writeFile?: (path: string, contents: string) => void;
	readonly environment?: EnvironmentPreflight;
}

interface ParsedArgs {
	ref: string;
	selected: string[];
	execute: boolean;
	limit: number;
	out: string | null;
	human: boolean;
	receiptDir: string | null;
	error: string | null;
}

function parseCliArgs(argv: readonly string[]): ParsedArgs {
	const out: ParsedArgs = {
		ref: "HEAD",
		selected: [],
		execute: false,
		limit: 1,
		out: null,
		human: false,
		receiptDir: null,
		error: null,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--ref") out.ref = argv[++i] ?? "";
		else if (a === "--execute") out.execute = true;
		else if (a === "--human") out.human = true;
		else if (a === "--select") {
			const v = argv[++i] ?? "";
			out.selected.push(
				...v
					.split(",")
					.map((s) => s.trim())
					.filter((s) => s.length > 0),
			);
		} else if (a === "--limit") {
			const n = Number(argv[++i]);
			if (!Number.isFinite(n) || n < 1)
				return { ...out, error: "--limit must be a positive integer" };
			out.limit = Math.floor(n);
		} else if (a === "--out") out.out = argv[++i] ?? null;
		else if (a === "--receipt-dir") out.receiptDir = argv[++i] ?? null;
		else return { ...out, error: `unknown argument: ${a}` };
	}
	if (out.execute && out.selected.length === 0) {
		return {
			...out,
			error:
				"--execute requires an explicit --select <subjectId>; an empty selection is not success",
		};
	}
	if (out.execute && out.selected.length > 1) {
		return {
			...out,
			error: `--execute supports EXACTLY ONE selected subject; batch execution is NOT supported (got ${out.selected.length}: ${out.selected.join(",")}). Run the read-only plan (without --execute) to inspect the whole roster.`,
		};
	}
	if (out.execute && out.limit !== 1) {
		return {
			...out,
			error: `--execute only permits --limit 1; batch execution is NOT supported (got ${out.limit})`,
		};
	}
	if (out.execute && out.receiptDir === null) {
		return {
			...out,
			error:
				"--execute requires --receipt-dir <act-owned-evidence-dir> for successor receipts",
		};
	}
	return out;
}

/**
 * The selective workflow CLI.
 *
 *   plan (default, READ-ONLY):   bun tools/formal-verification/status/selective-requalify.ts [--ref <c>] [--human]
 *   bounded execution (opt-in):  ... --execute --select <subjectId> --receipt-dir <dir> [--limit N]
 *
 * Unknown arguments fail closed. Nothing from a receipt, manifest, status or
 * filename is ever executed: argv is built from the repository-owned kernel id.
 */
export function runCli(argv: readonly string[], io: CliIo = {}): number {
	const write = io.stdout ?? ((s: string) => process.stdout.write(s));
	const emit = (stage: CliStage, payload: Record<string, unknown>): void => {
		write(`${JSON.stringify({ stage, ...payload }, null, 2)}\n`);
	};

	const parsed = parseCliArgs(argv);
	if (parsed.error !== null) {
		emit("INVALID_ARGUMENTS", { error: parsed.error });
		return SELECTIVE_EXIT_INVALID_ARGUMENTS;
	}
	const repoRoot = io.repoRoot ?? process.cwd();
	const snapshot = io.snapshot ?? new GitSnapshot(repoRoot, parsed.ref);
	if (snapshot.commit === null) {
		emit("INVALID_ARGUMENTS", {
			error: `cannot resolve ref ${JSON.stringify(parsed.ref)} to a commit`,
		});
		return SELECTIVE_EXIT_INVALID_ARGUMENTS;
	}
	const registrations = io.registrations ?? buildRegistrations();
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: io.registrations,
	});
	const selectedRoute =
		parsed.execute && parsed.selected.length > 0
			? (supportedRouteRoster(registrations).find(
					(r) => r.subjectId === parsed.selected[0],
				) ?? null)
			: null;
	const environment =
		io.environment ??
		(parsed.execute
			? selectedRoute?.selectorKind === "canonical-artifact"
				? preflightCanonicalEnvironment(repoRoot)
				: preflightPinnedEnvironment(repoRoot)
			: UNRUN_ENVIRONMENT_PREFLIGHT);
	const plan = buildSelectivePlan(report, {
		selected: parsed.selected,
		execute: parsed.execute,
		limit: parsed.limit,
		environment,
		registrations: io.registrations,
		// ACT-CLINEMM-CQ-06-C4-C2 — the AUTHORITATIVE evaluated committed index of the
		// SAME evaluated snapshot, as the only incumbent-identity context the narrow
		// VTK-04 fresh-supersession admission accepts.
		acceptedIndex: loadAcceptedReceiptIndex(snapshot),
	});
	const planJson = `${JSON.stringify(plan, null, 2)}\n`;
	if (parsed.out !== null) writeFileSync(parsed.out, planJson, "utf8");
	if (parsed.human) write(`${formatPlanHuman(plan)}\n`);
	else write(planJson);

	if (!parsed.execute) {
		// A read-only plan reports ONLY that a plan was produced. It never implies
		// a successful qualification or a CURRENT subject.
		emit("PLAN_ONLY", {
			executed: false,
			invocations: 0,
			note: "read-only plan; nothing was qualified and no subject status changed",
		});
		return SELECTIVE_EXIT_OK;
	}

	const receiptDir = parsed.receiptDir as string;
	const dirReason = evidenceDirectoryReason(repoRoot, receiptDir);
	if (dirReason !== null) {
		emit("INVALID_ARGUMENTS", {
			reason: dirReason,
			receiptDir,
			evidenceRoot: SELECTIVE_ACT_EVIDENCE_ROOT,
		});
		return SELECTIVE_EXIT_INVALID_ARGUMENTS;
	}
	const evidenceRoot =
		evidenceRootForDirectory(repoRoot, receiptDir) ??
		SELECTIVE_ACT_EVIDENCE_ROOT;
	const selectedId = parsed.selected[0] as string;
	const selectedEntry =
		plan.entries.find((e) => e.subjectId === selectedId) ?? null;

	// CURRENT reuse: zero invocations, zero writes, success for THIS stage only.
	if (selectedEntry !== null && selectedEntry.selectionAction === "REUSE") {
		emit("REUSE_CURRENT", {
			executed: false,
			subjectId: selectedId,
			invocations: 0,
			changes: 0,
			note: "selected subject is CURRENT and was reused without any invocation or evidence churn",
		});
		return SELECTIVE_EXIT_OK;
	}
	if (selectedEntry === null || !selectedEntry.willExecute) {
		emit("BLOCKED", {
			executed: false,
			subjectId: selectedId,
			invocations: 0,
			reasons:
				selectedEntry === null
					? [{ code: "SELECTED_SUBJECT_NOT_IN_ROSTER", detail: selectedId }]
					: selectedEntry.reasons,
		});
		return SELECTIVE_EXIT_BLOCKED;
	}

	const runner =
		io.runner ??
		spawnQualificationRunner({
			repoRoot,
			// ACT-CLINEMM-VTK-CQ-05-C4 — raw phase evidence is written INSIDE the
			// confined ACT-owned receipt directory, never in the canonical outputs.
			env: {
				CANONICAL_EVIDENCE_DIR: relative(resolve(repoRoot), resolve(receiptDir))
					.split(sep)
					.join("/"),
			},
		});
	// Repo-relative destination INSIDE the confined ACT-owned evidence root; a
	// non-colliding filename derived from the actual evidence identity.
	const receiptDirRel = relative(resolve(repoRoot), resolve(receiptDir))
		.split(sep)
		.join("/");
	const composedOutDir =
		selectedRoute?.selectorKind === "composed-proof"
			? composedProofInvocationOutDir(evidenceRoot, snapshot.commit)
			: null;
	const composedFamilyForRoute =
		selectedRoute?.selectorKind === "composed-proof"
			? (COMPOSED_PROOF_FAMILY_ADAPTERS.find(
					(a) => a.entrypoint === selectedRoute.entrypoint,
				) ?? null)
			: null;
	const receiptPathFor = (subjectId: string, evidenceToken: string): string =>
		composedOutDir !== null
			? // ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — the composed-proof campaign writes
				// its OWN receipt inside its recorded ACT-owned invocation root; that exact
				// committed file IS the accepted receipt (no duplicate receipt bytes).
				// ACT-CLINEMM-CQ-06-C3-C2 — the receipt FILENAME comes from the selected
				// family's own adapter (imported constant), never from a caller.
				`${composedOutDir}/${(composedFamilyForRoute ?? (COMPOSED_PROOF_FAMILY_ADAPTERS[0] as (typeof COMPOSED_PROOF_FAMILY_ADAPTERS)[number])).receiptFilename}`
			: `${receiptDirRel}/${subjectId}.${evidenceToken}.qualify-receipt.json`;
	const driftProbe =
		io.driftProbe ??
		(() =>
			gitDriftProbe(repoRoot, snapshot.commit as string, snapshot.tree ?? ""));
	const postRunContextProbe =
		io.postRunContextProbe ??
		((recordedInputs, requiredPaths) =>
			gitContextConservationProbe(
				repoRoot,
				snapshot,
				requiredPaths,
				recordedInputs,
			));
	const indexCustodyProbe =
		io.indexCustodyProbe ??
		(() => gitAcceptedIndexCustodyProbe(repoRoot, snapshot));
	const readFileIfExists =
		io.readFileIfExists ??
		((p: string): string | null => {
			const abs = resolve(repoRoot, p);
			try {
				return existsSync(abs) ? readFileSync(abs, "utf8") : null;
			} catch {
				return null;
			}
		});
	const writeFile =
		io.writeFile ??
		((p: string, c: string) => {
			const abs = resolve(repoRoot, p);
			mkdirSync(dirname(abs), { recursive: true });
			writeFileSync(abs, c, "utf8");
		});
	const result = executeSelectivePlan(plan, {
		snapshot,
		registrations,
		runner,
		clock: io.clock ?? (() => new Date().toISOString()),
		evidenceRoot,
		receiptPathFor,
		driftProbe,
		postRunContextProbe,
		indexCustodyProbe,
		readFileIfExists,
		writeFile,
	});
	write(`${JSON.stringify(result, null, 2)}\n`);

	const outcome =
		result.outcomes.find((o) => o.subjectId === selectedId) ?? null;
	if (outcome === null) {
		emit("BLOCKED", {
			executed: false,
			subjectId: selectedId,
			invocations: result.invocationCount,
			reasons: [{ code: "SELECTED_SUBJECT_NOT_IN_ROSTER", detail: selectedId }],
		});
		return SELECTIVE_EXIT_BLOCKED;
	}
	if (outcome.acceptance === "ACCEPTED" && outcome.published) {
		emit("CANDIDATE_PREPARED", {
			executed: true,
			subjectId: selectedId,
			invocations: result.invocationCount,
			acceptanceId: outcome.successor?.acceptanceId ?? null,
			receiptPath: outcome.successor?.receiptPath ?? null,
			committedAcceptance: false,
			note: "candidate receipt and accepted index prepared in the working tree; CURRENT requires a re-evaluation of the COMMITTED snapshot",
		});
		return SELECTIVE_EXIT_OK;
	}
	if (!outcome.invoked) {
		emit("BLOCKED", {
			executed: false,
			subjectId: selectedId,
			invocations: result.invocationCount,
			reasons: outcome.acceptanceReasons,
		});
		return SELECTIVE_EXIT_BLOCKED;
	}
	emit("FAILED", {
		executed: true,
		subjectId: selectedId,
		invocations: result.invocationCount,
		acceptance: outcome.acceptance,
		acceptanceStage: outcome.acceptanceStage,
		reasons: outcome.acceptanceReasons,
	});
	return SELECTIVE_EXIT_QUALIFICATION_FAILURE;
}

if (
	typeof import.meta !== "undefined" &&
	(import.meta as { main?: boolean }).main === true
) {
	process.exit(runCli(process.argv.slice(2)));
}
