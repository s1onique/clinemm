/**
 * ACT-CLINEMM-VTK-CQ-02 — supplementary registration for the qualification
 * freshness status authority.
 *
 * DEVELOPMENT-ONLY, READ-ONLY. No mutation, no scheduler, no runtime dependency.
 * The gate kernel + gate target roster is ENUMERATED from the LIVE incumbent
 * roster (`../gate/kernels.ts`); this module does NOT keep a second hand-written
 * copy. It only attaches the metadata the roster does not carry (acceptance
 * receipt binding, historical assurance, dependency edge direction,
 * requalification entry) plus the narrow supplementary NON-GATE registrations.
 */
import {
	KERNELS,
	OPD_TARGET,
	OVERLAYS,
	TOCA_COMMITTED_HANDOFF_TARGET,
	VTK_08_COMPLETION_ADMISSION_TARGET,
	VTK_09_PUBLICATION_FENCING_TARGET,
	VTK_AA_01_TARGET,
	VTK_RID_TARGET,
	VTK_TOCA_TARGET,
} from "../gate/kernels.ts";
import {
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_SCHEMA,
	ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ESPC02_COMPOSED_SCOPE,
	ESPC02_COMPOSED_SOURCE_INPUTS,
	ESPC02_COMPOSED_SUBJECT_ID,
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_FINAL_PHASE_ID,
	ESPC02_PREDECESSOR_EVIDENCE_ROOT,
} from "../verification/espc02.composed.campaign.ts";
import {
	IWAD01_COMPOSED_EVIDENCE_ROOT,
	IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_COMPOSED_RECEIPT_SCHEMA,
	IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IWAD01_COMPOSED_SCOPE,
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_COMPOSED_SUBJECT_ID,
	IWAD01_FINAL_PHASE_ID,
	IWAD01_TRANSPORT_EVIDENCE_ROOT,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/iwad01.composed.campaign.ts";
import {
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_EVIDENCE_ROOT,
	SDT02_COMPOSED_PHASE_ROSTER,
	SDT02_COMPOSED_RECEIPT_SCHEMA,
	SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT02_COMPOSED_SCOPE,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_COMPOSED_SUBJECT_ID,
	SDT02_FINAL_PHASE_ID,
	SDT02_TRANSPORT_EVIDENCE_ROOT,
	SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/sdt02.composed.campaign.ts";
import {
	SDT05_COMPOSED_EVIDENCE_ROOT,
	SDT05_COMPOSED_PHASE_ROSTER,
	SDT05_COMPOSED_RECEIPT_SCHEMA,
	SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT05_COMPOSED_SCOPE,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_COMPOSED_SUBJECT_ID,
	SDT05_FINAL_PHASE_ID,
	SDT05_TRANSPORT_EVIDENCE_ROOT,
	SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/sdt05.composed.campaign.ts";
import {
	TWL_TL01_COMPOSED_EVIDENCE_ROOT,
	TWL_TL01_COMPOSED_PHASE_ROSTER,
	TWL_TL01_COMPOSED_RECEIPT_SCHEMA,
	TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TWL_TL01_COMPOSED_SCOPE,
	TWL_TL01_COMPOSED_SOURCE_INPUTS,
	TWL_TL01_COMPOSED_SUBJECT_ID,
	TWL_TL01_EXECUTION_OWNER_ACT_ID,
	TWL_TL01_FINAL_PHASE_ID,
} from "../verification/twl-tl01.composed.campaign.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import { IWAD01_RECEIPT_BINDING_KIND as IWAD01_COMPOSED_BINDING_KIND } from "./iwad01.composed.receipt.ts";
import { SDT05_COMPOSED_BINDING_KIND } from "./sdt05.composed.receipt.ts";
import { TWL_TL01_COMPOSED_BINDING_KIND } from "./twl-tl01.composed.receipt.ts";
import { IEBC01_C9_COMPOSED_BINDING_KIND } from "./iebc01c9c1.composed.receipt.ts";
import { TDI01_C3_COMPOSED_BINDING_KIND } from "./tdi01c3.composed.receipt.ts";
import {
	TDI01_C3_COMPOSED_ENTRYPOINT,
	TDI01_C3_COMPOSED_EVIDENCE_ROOT,
	TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
	TDI01_C3_COMPOSED_PHASE_ROSTER,
	TDI01_C3_COMPOSED_RECEIPT_FILENAME,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TDI01_C3_COMPOSED_SCOPE,
	TDI01_C3_COMPOSED_SOURCE_INPUTS,
	TDI01_C3_COMPOSED_SUBJECT_ID,
	TDI01_C3_FINAL_PHASE_ID,
} from "../verification/tdi01c3.composed.roster.ts";
import { OPD02_C10_COMPOSED_BINDING_KIND } from "./opd02c10.composed.receipt.ts";
import {
	OPD02_C10_COMPOSED_ENTRYPOINT,
	OPD02_C10_COMPOSED_EVIDENCE_ROOT,
	OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
	OPD02_C10_COMPOSED_PHASE_ROSTER,
	OPD02_C10_COMPOSED_RECEIPT_FILENAME,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD02_C10_COMPOSED_SCOPE,
	OPD02_C10_COMPOSED_SOURCE_INPUTS,
	OPD02_C10_COMPOSED_SUBJECT_ID,
	OPD02_C10_FINAL_PHASE_ID,
} from "../verification/opd02c10.composed.roster.ts";
import {
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT as IEBC01_C9_COMPOSED_EVIDENCE_ROOT_FOR_STATUS,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SOURCE_INPUTS,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_FINAL_PHASE_ID,
} from "../verification/iebc01c9c1.composed.campaign.ts";
import {
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SOURCE_INPUTS,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	CTX01C2_FINAL_PHASE_ID,
} from "../verification/ctx01c2.composed.campaign.ts";
import { CTX01C2_COMPOSED_BINDING_KIND } from "./ctx01c2.composed.receipt.ts";
import {
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_SCHEMA,
	ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ALM05_COMPOSED_SCOPE,
	ALM05_COMPOSED_SOURCE_INPUTS,
	ALM05_COMPOSED_SUBJECT_ID,
	ALM05_FINAL_PHASE_ID,
	ALM05_EXECUTION_OWNER_ACT_ID,
} from "../verification/alm05.composed.campaign.ts";
import { ALM05_RECEIPT_BINDING_KIND } from "./alm05.composed.receipt.ts";

export type HistoricalDisposition =
	| "QUALIFIED"
	| "PARTIAL"
	| "NOT_QUALIFIED"
	| "UNKNOWN";

export type SubjectKind =
	| "GATE_KERNEL"
	| "GATE_TARGET"
	| "ACT_LOCAL_QUALIFICATION"
	| "UNREGISTERED_FORMAL_ARTIFACT"
	| "RESEARCH_ONLY"
	| "UNREGISTERED_FAMILY_ARTIFACTS"
	| "GATE_REFERENCED_FAMILY_ARTIFACTS";

export interface RequiredInput {
	readonly path: string;
	readonly role: string;
}

export interface GateKernelBinding {
	readonly kind: "gate-canonical-receipt-json";
	readonly receiptPath: string;
	readonly primaryScope: string;
	readonly requiredScopes: readonly string[];
	readonly receiptSubjectMarker: string;
	readonly overlayId: string;
	readonly kernelSymbol: string;
	readonly requiredInputs: readonly RequiredInput[];
}

export interface GateTargetBinding {
	readonly kind: "gate-target-receipt-text";
	readonly receiptPath: string;
	readonly bindPrefix: string;
	readonly targetId: string;
	readonly targetIdKey: string;
	readonly modelShaKey: string;
	readonly expectedModelSha: string;
	readonly verifiedKey: string;
	readonly expectedVerified: number;
	readonly dafnyKey: string | null;
	readonly passKey: string;
	readonly requiredInputs: readonly RequiredInput[];
}

export interface ManifestAcceptance {
	readonly reportPath: string;
	readonly dispositionKey: string;
	readonly requiredDispositionPrefix: string;
	readonly requiredScopeLabel: string;
	readonly verificationLogPath: string;
	readonly expectedVerify: ReadonlyArray<{
		readonly file: string;
		readonly verified: number;
		readonly errors: number;
	}>;
}

export interface ManifestBinding {
	readonly kind: "sha256-manifest";
	readonly receiptPath: string;
	readonly manifestSectionBases: Readonly<Record<string, string>>;
	readonly manifestExcludeSections: readonly string[];
	readonly uncommittedArtifacts: readonly string[];
	readonly recordedToolsFixed: Readonly<Record<string, string>>;
	readonly acceptance: ManifestAcceptance;
	/**
	 * ACT-CLINEMM-VTK-CQ-02-C1 (F2) — the manifest's own EVIDENCE-FILE-HASH
	 * section is the integrity surface that binds the companion acceptance
	 * evidence (terminal report + verification log) to the manifest. A manifest
	 * alone is never a verdict: the accepted evidence bytes must equal their
	 * manifest-recorded digests.
	 */
	readonly evidenceSectionHeader: string;
	readonly evidenceSectionBase: string;
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — typed CANONICAL COMPILED ARTIFACT binding.
 *
 * A canonical compiled artifact is a DETERMINISTIC DERIVATION from the committed
 * execution subject. It is deliberately DISTINCT from:
 *
 *  - an actual local / installed / executing artifact (a gitignored `vendor/*.js`
 *    bundle on some host, which is NEVER commit-bound evidence), and
 *  - the historical pure-source V3 assurance (`VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED`),
 *    which covers the pure eligibility/refusal decision over D-KERNEL and does NOT
 *    claim compiler correctness or a compiler-to-JS refinement.
 *
 * The binding points at a committed ACT-owned DESCRIPTOR produced by the qualified
 * build + proof + consumer campaign. The descriptor binds the exact execution
 * subject, the complete committed build + proof + consumer whole-file input closure,
 * the exact artifact digest + byte size, the material build-input fingerprint
 * (`twl-kernel-build-inputs/v1`), the pinned compiler identity and the effective
 * environment identity. A descriptor/hash alone is NEVER proof: the accepted index
 * entry and the incumbent status authority must both correspond.
 */
export interface CanonicalCompiledArtifactBinding {
	readonly kind: "canonical-compiled-artifact";
	/** Committed ACT-owned descriptor (receipt) path. */
	readonly receiptPath: string;
	/** The narrower canonical scope this binding qualifies (distinct from V3). */
	readonly qualificationScope: string;
	/** Required scope set the accepted index entry must conserve EXACTLY. */
	readonly requiredScopes: readonly string[];
	/** Complete committed whole-file closure (build + proof + consumer inputs). */
	readonly requiredInputs: readonly RequiredInput[];
	/** The canonical artifact (compiled bundle) relative path — NOT a committed input. */
	readonly artifactPath: string;
	/** Descriptor schema identity the authority understands. */
	readonly descriptorSchema: string;
}

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1 — typed ESPC-02 composed proof receipt binding.
 *
 * A DISCRIMINATED binding for the genuinely executed ESPC-02 composed campaign
 * receipt (`ESPC02_COMPOSED_PROOF_RECEIPT`, v1.0.0). It keeps the exact subject,
 * exact declared scope, the nine-phase required scope roster and the complete
 * source-input closure, all IMPORTED from the runner — no second hand-written
 * roster. The schema identity is a schema, never a scope.
 */
export interface EspcComposedProofReceiptBinding {
	readonly kind: typeof ESPC02_COMPOSED_BINDING_KIND;
	/** Committed receipt path (historically the refused predecessor; overridden by
	 * the accepted-index entry for a genuinely executed successor). */
	readonly receiptPath: string;
	/** Exact declared qualification scope the binding qualifies. */
	readonly qualificationScope: string;
	/** Exact required phase-scope set the accepted index entry must conserve. */
	readonly requiredScopes: readonly string[];
	/** Complete committed whole-file source-input closure. */
	readonly requiredInputs: readonly RequiredInput[];
	/** Exact receipt subject identity. */
	readonly subjectId: string;
	/** Receipt schema identity the authority understands. */
	readonly schema: string;
	readonly schemaVersion: string;
	/** Nine fixed required phase ids. */
	readonly requiredPhases: readonly string[];
	/** Derived final phase id (never supplied by a receipt). */
	readonly finalPhaseId: string;
	/** Exact execution-owner ACT the fresh invocation must record. */
	readonly executionOwnerAct: string;
}

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — typed SDT-05 composed proof receipt binding.
 *
 * A SECOND discriminated composed binding, DISTINCT from the incumbent ESPC
 * binding kind. It keeps the exact SDT-05 subject, exact declared scope, the
 * four-phase required scope roster (+ derived final) and the complete imported
 * whole-file source-input closure — all IMPORTED from the working SDT-05 family
 * module. The schema identity is a schema, never a scope.
 *
 * The historical DEFINITION act is conserved verbatim; the FRESH execution
 * owner act and the confined evidence root are rebound to THIS act so a fresh
 * selective invocation / accepted successor binds THIS act's own evidence, never
 * the sealed historical one.
 */
export interface Sdt05ComposedProofReceiptBinding {
	readonly kind: typeof SDT05_COMPOSED_BINDING_KIND;
	/** Committed receipt path (historically the diagnostic predecessor receipt;
	 * overridden by the accepted-index entry for a genuinely executed successor). */
	readonly receiptPath: string;
	/** Exact declared qualification scope the binding qualifies. */
	readonly qualificationScope: string;
	/** Exact required phase-scope set the accepted index entry must conserve. */
	readonly requiredScopes: readonly string[];
	/** Complete committed whole-file source-input closure. */
	readonly requiredInputs: readonly RequiredInput[];
	/** Exact receipt subject identity. */
	readonly subjectId: string;
	/** Receipt schema identity the authority understands. */
	readonly schema: string;
	readonly schemaVersion: string;
	/** Four fixed required phase ids (order is part of the contract). */
	readonly requiredPhases: readonly string[];
	/** Derived final phase id (never supplied by a receipt). */
	readonly finalPhaseId: string;
	/** Exact fresh execution-owner ACT the invocation must record. */
	readonly executionOwnerAct: string;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot: string;
}

export interface NoneBinding {
	readonly kind: "none";
}

/**
 * ACT-CLINEMM-IWAD-01-C17 — typed IWAD-01 composed proof receipt binding.
 *
 * The FOURTH discriminated composed binding, DISTINCT from the three incumbent
 * composed binding kinds. It keeps the exact IWAD subject, exact declared scope,
 * the four-phase required scope roster (+ derived final) and the complete
 * imported whole-file source-input closure — all IMPORTED from the working IWAD
 * family module. The schema identity is a schema, never a scope. Registration
 * raises the composed family census by one; it does NOT activate IWAD as a new
 * global mandatory subject.
 */
export interface Iwad01ComposedProofReceiptBinding {
	readonly kind: typeof IWAD01_COMPOSED_BINDING_KIND;
	/** Committed receipt path (overridden by an accepted-index entry for a
	 * genuinely executed successor; no accepted IWAD row exists in C17). */
	readonly receiptPath: string;
	/** Exact declared qualification scope the binding qualifies. */
	readonly qualificationScope: string;
	/** Exact required phase-scope set the accepted index entry must conserve. */
	readonly requiredScopes: readonly string[];
	/** Complete committed whole-file source-input closure. */
	readonly requiredInputs: readonly RequiredInput[];
	/** Exact receipt subject identity. */
	readonly subjectId: string;
	/** Receipt schema identity the authority understands. */
	readonly schema: string;
	readonly schemaVersion: string;
	/** Four fixed required phase ids (order is part of the contract). */
	readonly requiredPhases: readonly string[];
	/** Derived final phase id (never supplied by a receipt). */
	readonly finalPhaseId: string;
	/** Exact execution-owner ACT the invocation must record. */
	readonly executionOwnerAct: string;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot: string;
}

/**
 * ACT-CLINEMM-TDI-01-C3 — bounded TDI composed proof receipt binding.
 *
 * Subject, scope, ordered phase roster, confined ACT-owned evidence root and the
 * whole-file source-input closure are all IMPORTED from the TDI family roster.
 */
export interface Tdi01C3ComposedProofReceiptBinding {
	readonly kind: typeof TDI01_C3_COMPOSED_BINDING_KIND;
	readonly receiptPath: string;
	readonly qualificationScope: string;
	readonly requiredScopes: readonly string[];
	readonly requiredInputs: readonly RequiredInput[];
	readonly subjectId: string;
	readonly schema: string;
	readonly schemaVersion: string;
	readonly requiredPhases: readonly string[];
	readonly finalPhaseId: string;
	readonly executionOwnerAct: string;
	readonly confinedEvidenceRoot: string;
}

export type Binding =
	| GateKernelBinding
	| GateTargetBinding
	| ManifestBinding
	| CanonicalCompiledArtifactBinding
	| EspcComposedProofReceiptBinding
	| Sdt05ComposedProofReceiptBinding
	| Iwad01ComposedProofReceiptBinding
	| Tdi01C3ComposedProofReceiptBinding
	| Ctx01c2ComposedProofReceiptBinding
	| Alm05ComposedProofReceiptBinding
	| NoneBinding;

/**
 * ACT-CLINEMM-CTX-01-C2 — typed CTX composed proof receipt binding.
 *
 * A distinct discriminated composed binding, DISTINCT from every incumbent
 * composed binding kind. It keeps the exact CTX subject, exact declared scope,
 * the four-phase required scope roster (+ derived final) and the complete
 * imported whole-file source-input closure — all IMPORTED from the CTX family
 * module. The schema identity is a schema, never a scope. Registration raises
 * the composed family census by one; it does NOT activate CTX as a new global
 * mandatory subject and does NOT alter any foreign family's accepted row.
 */
export interface Ctx01c2ComposedProofReceiptBinding {
	readonly kind: typeof CTX01C2_COMPOSED_BINDING_KIND;
	/** Committed receipt path; overridden by the accepted-index entry for a
	 * genuinely executed successor. */
	readonly receiptPath: string;
	/** Exact declared qualification scope the binding qualifies. */
	readonly qualificationScope: string;
	/** Exact required phase-scope set the accepted index entry must conserve. */
	readonly requiredScopes: readonly string[];
	/** Complete committed whole-file source-input closure. */
	readonly requiredInputs: readonly RequiredInput[];
	/** Exact receipt subject identity. */
	readonly subjectId: string;
	/** Receipt schema identity the authority understands. */
	readonly schema: string;
	readonly schemaVersion: string;
	/** Four fixed required phase ids (order is part of the contract). */
	readonly requiredPhases: readonly string[];
	/** Derived final phase id (never supplied by a receipt). */
	readonly finalPhaseId: string;
	/** Exact execution-owner ACT the invocation must record. */
	readonly executionOwnerAct: string;
	/** ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot: string;
}

/**
 * ACT-CLINEMM-ALM-05-C8 — typed ALM-05 typed-policy-refusal composed proof
 * receipt binding.
 *
 * A distinct discriminated composed binding, DISTINCT from every incumbent
 * composed binding kind. It keeps the exact ALM-05 subject, exact declared
 * scope, the ordered phase roster (+ derived final) and the complete imported
 * whole-file source-input closure — all IMPORTED from the ALM-05 family
 * declaration module. Registration raises the composed family census by one; it
 * does NOT activate ALM-05 as a new global mandatory subject and does NOT alter
 * any foreign family's accepted row.
 */
export interface Alm05ComposedProofReceiptBinding {
	readonly kind: typeof ALM05_RECEIPT_BINDING_KIND;
	readonly receiptPath: string;
	readonly qualificationScope: string;
	readonly requiredScopes: readonly string[];
	readonly requiredInputs: readonly RequiredInput[];
	readonly subjectId: string;
	readonly schema: string;
	readonly schemaVersion: string;
	readonly requiredPhases: readonly string[];
	readonly finalPhaseId: string;
	readonly executionOwnerAct: string;
	readonly confinedEvidenceRoot: string;
}

export interface HistoricalAssuranceRegistration {
	readonly disposition: HistoricalDisposition;
	readonly earnedLevel: string | null;
	readonly scope: string | null;
	readonly evidenceRoot: string | null;
}

export interface Registration {
	readonly subjectId: string;
	readonly family: string;
	readonly kind: SubjectKind;
	readonly declaredScope: string | null;
	readonly historical: HistoricalAssuranceRegistration;
	readonly binding: Binding | null;
	readonly dependencies: readonly string[];
	readonly requalificationEntry: string | null;
	/** Pinned/required Dafny version for this subject, if the gate pins one. */
	readonly requiredDafnyVersion: string | null;
	/** Whether the effective SMT solver identity is load-bearing for this subject. */
	readonly requireSolverIdentity: boolean;
	/** Selected qualification environment descriptor (registered metadata only). */
	readonly selectedEnvironment: string | null;
	/** Files that must exist in the evaluated subject for requalification to be READY. */
	readonly readinessPrerequisites: readonly string[];
}

export const GATE_LOCKFILE_PATH = "tools/formal-verification/package-lock.json";
export const GATE_PACKAGE_JSON_PATH = "tools/formal-verification/package.json";
export const GATE_FLAKE_LOCK_PATH = "tools/formal-verification/flake.lock";
export const GATE_FLAKE_NIX_PATH = "tools/formal-verification/flake.nix";
export const GATE_QUALIFY_ENTRY = "tools/formal-verification/qualify.sh";
export const GATE_RUNNER_PATHS = [
	"tools/formal-verification/gate/vtk-qualify.ts",
	"tools/formal-verification/gate/kernels.ts",
] as const;
export const GATE_PINNED_DAFNY_VERSION = "4.11.0";

/**
 * ACT-CLINEMM-VTK-CQ-02-C1 (F1) — the selected qualification environment and
 * its load-bearing identity requirements, declared ONCE here from
 * repository-pinned policy. These are DECLARED PINS, never observations: the
 * status authority compares a receipt's OBSERVED effective identity against
 * them, and a missing/unestablished required identity is INCOMPLETE (never
 * NOT_APPLICABLE, never MATCHED).
 *
 * - Dafny: pinned by the gate itself (GATE_PINNED_DAFNY_VERSION, carried by the
 *   pinned devShell `pkgs.dafny`); independently recorded by the accepted
 *   VTK-10 verification log (`dafny --version` = 4.11.0).
 * - Solver: the pinned devShell provides `pkgs.z3` from the flake.lock nixpkgs
 *   rev 8c91a71d13451abc40eb9dae8910f972f979852f. The accepted VTK-10 manifest
 *   records `solver_version 4.16.0` for that pinned shell, and the CQ-02
 *   provider probe observed `Z3 version 4.16.0 - 64 bit`.
 * - Node: the pinned devShell package is `pkgs.nodejs_22` -> major 22.
 * - Lemmascript: pinned by the committed `package.json` dependency pin (read
 *   from the evaluated snapshot, not duplicated here).
 */
export const GATE_PINNED_SOLVER_KIND = "z3";
export const GATE_PINNED_SOLVER_VERSION = "4.16.0";
export const GATE_PINNED_NODE_MAJOR = "22";

/** Selected qualification environment descriptor (declared metadata only). */
export const GATE_SELECTED_ENVIRONMENT_ID = `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`;

/** Values a receipt may carry when an observation FAILED or was never made. */
export const UNESTABLISHED_TOOL_VALUES: readonly string[] = [
	"",
	"unavailable",
	"unrecorded",
	"unresolved",
	"unknown",
	"none",
	"n/a",
];

/**
 * ACT-CLINEMM-VTK-CQ-02-C1 (F3) — the policy/roster sources whose identity MUST
 * correspond to the evaluated snapshot before any CURRENT/STALE claim is made.
 * A historical `--ref` whose roster/registration/policy sources differ from the
 * code that enumerated them is declined (conservative refusal; no historical
 * source is interpreted or executed).
 */
export const STATUS_POLICY_SOURCE_PATHS = [
	"tools/formal-verification/status/freshness-status.ts",
	"tools/formal-verification/status/registrations.ts",
	"tools/formal-verification/gate/kernels.ts",
] as const;

/**
 * ACT-CLINEMM-VTK-CQ-02-C1 (F5) — the repository-owned deterministic
 * acceptance-receipt selection index. It is read from the EVALUATED SNAPSHOT
 * (immutable at the evaluated commit) and never from a mutable filesystem
 * scan. Selection binds exact subject, required scopes, receipt identity,
 * input fingerprint and acceptance state; there is no timestamp, no
 * lexicographic newest-file rule and no generic PASS-based selection.
 */
export const ACCEPTED_RECEIPT_INDEX_PATH =
	"tools/formal-verification/status/accepted-receipts.index.json";
export const ACCEPTED_RECEIPT_INDEX_SCHEMA =
	"cq02c1-accepted-receipts-index-v1";

export const GATE_KERNEL_RECEIPT =
	".factory/evidence/ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01/raw/canonical-normal-receipt.json";
export const GATE_KERNEL_PRIMARY_SCOPE = "BASE_PROOF_QUALIFICATION";
export const GATE_KERNEL_REQUIRED_SCOPES = [
	"BASE_PROOF_QUALIFICATION",
	"EXECUTABLE_QUALIFICATION",
	"FINAL_COMPOSED_QUALIFICATION",
] as const;
export const GATE_KERNEL_SUBJECT_MARKER =
	"ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE";

/**
 * ACT-CLINEMM-CQ-06-C4-C1 — incumbent-authoritative VTK-03 enrollment identities.
 *
 * The two enrollment subjects (`vtk-kernel.renewal-classification`,
 * `vtk-kernel.renewal-decision`) derive their subject id and declared scope from
 * the LIVE incumbent `KERNELS` roster — the exact derivation
 * `buildGateKernelRegistrations` uses (`vtk-kernel.<kernelId>` + `kernel.scope`).
 * No duplicated roster or hand-copied subject/scope table is introduced here.
 */
function incumbentGateKernelIdentity(kernelId: string): {
	subjectId: string;
	scope: string;
} {
	const kernel = KERNELS.find((k) => k.kernelId === kernelId);
	if (kernel === undefined) {
		throw new Error(`incumbent gate kernel identity missing: ${kernelId}`);
	}
	return { subjectId: `vtk-kernel.${kernel.kernelId}`, scope: kernel.scope };
}

const VTK03_CLASSIFICATION_KERNEL = incumbentGateKernelIdentity(
	"renewal-classification",
);
const VTK03_DECISION_KERNEL = incumbentGateKernelIdentity("renewal-decision");

export const VTK03_CLASSIFICATION_SUBJECT_ID =
	VTK03_CLASSIFICATION_KERNEL.subjectId;
export const VTK03_CLASSIFICATION_CANONICAL_SCOPE =
	VTK03_CLASSIFICATION_KERNEL.scope;
export const VTK03_DECISION_SUBJECT_ID = VTK03_DECISION_KERNEL.subjectId;
export const VTK03_DECISION_CANONICAL_SCOPE = VTK03_DECISION_KERNEL.scope;

/**
 * ACT-CLINEMM-CQ-06-C4-C2 — incumbent-authoritative VTK-04 + VTK-06 enrollment
 * identities, derived EXACTLY as the VTK-03 identities above from the LIVE
 * incumbent `KERNELS` roster (`vtk-kernel.<kernelId>` + `kernel.scope`). No
 * duplicated subject/scope table is introduced: the mandatory-cohort policy
 * consumes these constants.
 *
 * VTK-04 is ONE scope (`editor-auto-approval`); VTK-06 is TWO distinct scopes
 * over the same overlay/harness (`local-receipt-gate`, `local-observed-subject`).
 */
const VTK04_EDITOR_AUTO_APPROVAL_KERNEL = incumbentGateKernelIdentity(
	"editor-auto-approval",
);
const VTK06_LOCAL_RECEIPT_GATE_KERNEL =
	incumbentGateKernelIdentity("local-receipt-gate");
const VTK06_LOCAL_OBSERVED_SUBJECT_KERNEL = incumbentGateKernelIdentity(
	"local-observed-subject",
);

export const VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID =
	VTK04_EDITOR_AUTO_APPROVAL_KERNEL.subjectId;
export const VTK04_EDITOR_AUTO_APPROVAL_CANONICAL_SCOPE =
	VTK04_EDITOR_AUTO_APPROVAL_KERNEL.scope;
export const VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID =
	VTK06_LOCAL_RECEIPT_GATE_KERNEL.subjectId;
export const VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE =
	VTK06_LOCAL_RECEIPT_GATE_KERNEL.scope;
export const VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID =
	VTK06_LOCAL_OBSERVED_SUBJECT_KERNEL.subjectId;
export const VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE =
	VTK06_LOCAL_OBSERVED_SUBJECT_KERNEL.scope;

/**
 * ACT-CLINEMM-CQ-06-C4-C3 — incumbent-authoritative VTK-07 enrollment identity,
 * derived EXACTLY as the VTK-03/VTK-04/VTK-06 identities above from the LIVE
 * incumbent `KERNELS` roster (`vtk-kernel.<kernelId>` + `kernel.scope`). No
 * duplicated subject/scope table is introduced: the mandatory-cohort policy
 * consumes these constants.
 *
 * VTK-07 scope is the AGGREGATION KERNEL ONLY. Its normal scoped gate
 * FINAL_COMPOSED_QUALIFICATION is NOT the full cross-kernel VTK-07 Q04–Q07
 * compositional/adversarial campaign.
 */
const VTK07_MULTI_TARGET_AGGREGATION_KERNEL = incumbentGateKernelIdentity(
	"multi-target-aggregation",
);

export const VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID =
	VTK07_MULTI_TARGET_AGGREGATION_KERNEL.subjectId;
export const VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE =
	VTK07_MULTI_TARGET_AGGREGATION_KERNEL.scope;

function dedupeInputs(inputs: readonly RequiredInput[]): RequiredInput[] {
	const seen = new Map<string, RequiredInput>();
	for (const i of inputs) if (!seen.has(i.path)) seen.set(i.path, i);
	return [...seen.values()];
}

const KERNEL_HISTORICAL_EVIDENCE: Record<
	string,
	{ root: string; family: string }
> = {
	"renewal-budget": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-02-EXECUTABLE-CORRESPONDENCE-AND-RENEWAL-POLICY",
		family: "VTK-02",
	},
	"renewal-classification": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE",
		family: "VTK-03",
	},
	"renewal-decision": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE",
		family: "VTK-03",
	},
	"editor-auto-approval": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-04-HOST-EXECUTION-POLICY-FORMAL-QUALIFICATION-01",
		family: "VTK-04",
	},
	"multi-target-aggregation": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-07-MULTI-TARGET-AUTHORIZATION-COMPOSITION-01",
		family: "VTK-07",
	},
	"local-receipt-gate": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-06-EVIDENCE-LIFECYCLE-FORMAL-QUALIFICATION-01",
		family: "VTK-06",
	},
	"local-observed-subject": {
		root: ".factory/evidence/ACT-CLINEMM-VTK-06-EVIDENCE-LIFECYCLE-FORMAL-QUALIFICATION-01",
		family: "VTK-06",
	},
};

/** Derive kernel-to-kernel dependency edges from the roster's declaration closure. */
function deriveKernelDependencies(
	kernelId: string,
	declarationSources: readonly string[],
): string[] {
	if (declarationSources.length === 0) return [];
	const deps: string[] = [];
	for (const other of KERNELS) {
		if (other.kernelId === kernelId) continue;
		const otherOverlay = OVERLAYS.find((o) => o.id === other.overlay);
		if (
			otherOverlay !== undefined &&
			declarationSources.includes(otherOverlay.productionSource)
		) {
			deps.push(`vtk-kernel.${other.kernelId}`);
		}
	}
	return deps;
}

function buildGateKernelRegistrations(): Registration[] {
	const out: Registration[] = [];
	for (const kernel of KERNELS) {
		const overlay = OVERLAYS.find((o) => o.id === kernel.overlay);
		const subjectId = `vtk-kernel.${kernel.kernelId}`;
		const meta = KERNEL_HISTORICAL_EVIDENCE[kernel.kernelId];
		if (overlay === undefined) {
			// An overlay-less kernel is an unregistered dependency gap; keep it
			// visible rather than dropping it silently.
			out.push({
				subjectId,
				family: meta?.family ?? "VTK",
				kind: "GATE_KERNEL",
				declaredScope: kernel.scope,
				historical: {
					disposition: "UNKNOWN",
					earnedLevel: null,
					scope: kernel.scope,
					evidenceRoot: meta?.root ?? null,
				},
				binding: null,
				dependencies: [],
				requalificationEntry: `${GATE_QUALIFY_ENTRY} --kernel ${kernel.kernelId}`,
				requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
				requireSolverIdentity: true,
				selectedEnvironment: null,
				readinessPrerequisites: [],
			});
			continue;
		}
		const requiredInputs = dedupeInputs([
			{ path: overlay.path, role: "overlay" },
			{ path: overlay.frozenContract, role: "frozen-contract" },
			{ path: overlay.productionSource, role: "production-source" },
			...(overlay.declarationSources ?? []).map((p) => ({
				path: p,
				role: "declaration-source",
			})),
			// ACT-CLINEMM-CQ-06-C4-C1-VTK03-DUAL-SCOPE-MANDATORY-CQ-ENROLLMENT-01 (W1b) —
			// the overlay's EXECUTED harness + production differential driver are
			// whole-file runner-bound inputs (the gate executes both). A guard
			// reference alone did not freshness-bind a harness byte change. Both
			// roles reuse the incumbent `runner` reader (runner_identities).
			{ path: overlay.harness, role: "runner" },
			{ path: overlay.differential, role: "runner" },
			{ path: GATE_LOCKFILE_PATH, role: "lockfile" },
			...GATE_RUNNER_PATHS.map((p) => ({ path: p, role: "runner" })),
		]);
		out.push({
			subjectId,
			family: meta?.family ?? "VTK",
			kind: "GATE_KERNEL",
			declaredScope: kernel.scope,
			historical: {
				disposition: "QUALIFIED",
				earnedLevel: "GATE_PROOF+EXECUTABLE+COMPOSED",
				scope: kernel.scope,
				evidenceRoot: meta?.root ?? null,
			},
			binding: {
				kind: "gate-canonical-receipt-json",
				receiptPath: GATE_KERNEL_RECEIPT,
				primaryScope: GATE_KERNEL_PRIMARY_SCOPE,
				requiredScopes: GATE_KERNEL_REQUIRED_SCOPES,
				receiptSubjectMarker: GATE_KERNEL_SUBJECT_MARKER,
				overlayId: kernel.overlay,
				kernelSymbol: kernel.symbol,
				requiredInputs,
			},
			dependencies: deriveKernelDependencies(
				kernel.kernelId,
				overlay.declarationSources ?? [],
			),
			requalificationEntry: `${GATE_QUALIFY_ENTRY} --kernel ${kernel.kernelId}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				GATE_QUALIFY_ENTRY,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		});
	}
	return out;
}

interface TargetRegistrationMeta {
	readonly family: string;
	readonly evidenceRoot: string | null;
	readonly receiptPath: string;
	readonly bindPrefix: string;
	readonly targetIdKey: string;
	readonly modelShaKey: string;
	readonly verifiedKey: string;
	readonly dafnyKey: string | null;
	readonly passKey: string;
}

const TARGET_META: Record<string, TargetRegistrationMeta> = {
	"vtk-rid-recovery-attribution": {
		family: "VTK-RID",
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-RID-C3",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-RID-C3/runs/green-scoped-rid-positive/canonical-receipt.txt",
		bindPrefix: "RID_BIND ",
		targetIdKey: "VTK_RID_TARGET_ID",
		modelShaKey: "RID_MODEL_SHA256",
		verifiedKey: "RID_VERIFIED",
		dafnyKey: null,
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
	"vtk-toca-terminal-authority": {
		family: "VTK-TOCA",
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C5",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C5/w4-canonical/toca-qualify-receipt.txt",
		bindPrefix: "TOCA_BIND ",
		targetIdKey: "VTK_TOCA_TARGET_ID",
		modelShaKey: "TOCA_MODEL_SHA256",
		verifiedKey: "TOCA_VERIFIED",
		dafnyKey: null,
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
	"toca.committed-handoff-settlement": {
		family: "VTK-TOCA-C5",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01/raw/f07-scoped/toca-handoff-receipt.txt",
		bindPrefix: "TOCA_HANDOFF_BIND ",
		targetIdKey: "VTK_TOCA_HANDOFF_TARGET_ID",
		modelShaKey: "TOCA_HANDOFF_MODEL_SHA256",
		verifiedKey: "TOCA_HANDOFF_VERIFIED",
		dafnyKey: null,
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
	"vtk-08-completion-admission": {
		family: "VTK-08",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-VTK-08-C8-PRODUCTION-MUTATION-PRODUCER-AND-FINAL-CANONICAL-CLOSURE",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-08-C8-PRODUCTION-MUTATION-PRODUCER-AND-FINAL-CANONICAL-CLOSURE/logs/canonical-receipt.txt",
		bindPrefix: "VTK08_BIND ",
		targetIdKey: "VTK08_TARGET_ID",
		modelShaKey: "VTK08_MODEL_SHA256",
		verifiedKey: "VTK08_VERIFIED",
		dafnyKey: "VTK08_DAFNY_VERSION",
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
	"vtk-09-publication-fencing": {
		family: "VTK-09",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01/w5/canonical-qualification-receipt.txt",
		bindPrefix: "VTK09_BIND ",
		targetIdKey: "VTK09_TARGET_ID",
		modelShaKey: "VTK09_MODEL_SHA256",
		verifiedKey: "VTK09_VERIFIED",
		dafnyKey: "VTK09_DAFNY_VERSION",
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
	"vtk-aa-01-auto-approval-authority": {
		family: "VTK-AA",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5",
		receiptPath:
			".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5/w1-canonical-receipt2.txt",
		bindPrefix: "AA01_BIND ",
		targetIdKey: "VTK_AA_TARGET_ID",
		modelShaKey: "AA01_MODEL_SHA256",
		verifiedKey: "AA01_VERIFIED",
		dafnyKey: "AA01_DAFNY_VERSION",
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
};

const TARGET_SPECS = [
	VTK_RID_TARGET,
	VTK_TOCA_TARGET,
	TOCA_COMMITTED_HANDOFF_TARGET,
	VTK_08_COMPLETION_ADMISSION_TARGET,
	VTK_09_PUBLICATION_FENCING_TARGET,
	VTK_AA_01_TARGET,
] as const;

/**
 * ACT-CLINEMM-OPD-01-C5-C2 — BOUNDED CQ DISCOVERY VISIBILITY for the canonical OPD
 * native target, DERIVED once from `OPD_TARGET` (never a second hand-written id).
 *
 * WHY IT IS UNBOUND. The native VTK gate registers `opd01-canonical-adversarial-gate`
 * (C5/C5-C1) and qualifies TWO frozen Dafny models. The incumbent `GateTargetBinding`
 * is SINGLE-model (one `modelShaKey` + `expectedVerified`); forcing the two-model
 * native receipt into it would misrepresent the evidence. OPD is therefore reported
 * VISIBLE but explicitly NOT-CURRENT (`binding: none`, historical NOT_QUALIFIED) —
 * it never yields CURRENT, and a genuinely successful native OPD qualification is not
 * invalidated by this report-only unbound disposition. A typed TWO-model OPD receipt
 * binding is deferred to a successor CQ ACT.
 */
export const OPD_TARGET_SUBJECT_ID = `vtk-target.${OPD_TARGET.targetId}`;

function buildOpdTargetRegistrations(): Registration[] {
	return [
		{
			subjectId: OPD_TARGET_SUBJECT_ID,
			family: "OPD-01",
			kind: "GATE_TARGET",
			declaredScope: OPD_TARGET.targetId,
			historical: {
				disposition: "NOT_QUALIFIED",
				earnedLevel: null,
				scope: OPD_TARGET.targetId,
				evidenceRoot: null,
			},
			// explicitly UNBOUND: the existing single-model status adapter cannot
			// validate OPD's two-model receipt; never reported CURRENT.
			binding: { kind: "none" } as NoneBinding,
			dependencies: [],
			requalificationEntry: `${GATE_QUALIFY_ENTRY} --target ${OPD_TARGET.targetId}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				GATE_QUALIFY_ENTRY,
				OPD_TARGET.manifest,
				...OPD_TARGET.models.map((m) => m.path),
			],
		},
	];
}

function buildGateTargetRegistrations(): Registration[] {
	const out: Registration[] = [];
	out.push(...buildOpdTargetRegistrations());
	for (const target of TARGET_SPECS) {
		const meta = TARGET_META[target.targetId];
		const subjectId = `vtk-target.${target.targetId}`;
		if (meta === undefined) {
			out.push({
				subjectId,
				family: "VTK",
				kind: "GATE_TARGET",
				declaredScope: target.targetId,
				historical: {
					disposition: "UNKNOWN",
					earnedLevel: null,
					scope: target.targetId,
					evidenceRoot: null,
				},
				binding: null,
				dependencies: [],
				requalificationEntry: `${GATE_QUALIFY_ENTRY} --target ${target.targetId}`,
				requiredDafnyVersion: null,
				requireSolverIdentity: true,
				selectedEnvironment: null,
				readinessPrerequisites: [],
			});
			continue;
		}
		const requiredInputs = dedupeInputs([
			{ path: target.model, role: "proof-model" },
			...target.bindingFiles.map((p) => ({ path: p, role: "binding-file" })),
			...GATE_RUNNER_PATHS.map((p) => ({ path: p, role: "runner" })),
			{ path: GATE_LOCKFILE_PATH, role: "lockfile" },
		]);
		const dafnyVersion =
			(target as { dafnyVersion?: string }).dafnyVersion ??
			GATE_PINNED_DAFNY_VERSION;
		out.push({
			subjectId,
			family: meta.family,
			kind: "GATE_TARGET",
			declaredScope: target.targetId,
			historical: {
				disposition: "QUALIFIED",
				earnedLevel: "GATE_TARGET_CANONICAL",
				scope: target.targetId,
				evidenceRoot: meta.evidenceRoot,
			},
			binding: {
				kind: "gate-target-receipt-text",
				receiptPath: meta.receiptPath,
				bindPrefix: meta.bindPrefix,
				targetId: target.targetId,
				targetIdKey: meta.targetIdKey,
				modelShaKey: meta.modelShaKey,
				expectedModelSha: target.modelSha256,
				verifiedKey: meta.verifiedKey,
				expectedVerified: target.expectedVerified,
				dafnyKey: meta.dafnyKey,
				passKey: meta.passKey,
				requiredInputs,
			},
			dependencies: [],
			requalificationEntry: `${GATE_QUALIFY_ENTRY} --target ${target.targetId}`,
			requiredDafnyVersion: dafnyVersion,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				GATE_QUALIFY_ENTRY,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		});
	}
	return out;
}

export const VTK10_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-VTK-10-02-ELM-OBLIGATION-ELIGIBILITY-FORMAL-QUALIFICATION";
export const VTK10_MANIFEST_PATH = `${VTK10_EVIDENCE_ROOT}/w5/MANIFEST.txt`;
export const VTK10_TERMINAL_REPORT_PATH = `${VTK10_EVIDENCE_ROOT}/w5/terminal-report.md`;
export const VTK10_VERIFICATION_LOG_PATH = `${VTK10_EVIDENCE_ROOT}/w2/verification.log`;
export const VTK10_UNCOMMITTED_ARTIFACT =
	"apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js";

/**
 * ACT-CLINEMM-VTK-CQ-05-C1 — the NARROWER canonical compiled artifact scope.
 *
 * It is deliberately NOT the historical V3 scope
 * (`VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED`, conserved verbatim in
 * `historical.scope`) and NOT the legacy ACT-local manifest scope. It covers ONLY
 * the exact-digest canonical derivation correspondence: the committed
 * build/proof/consumer closure and the deterministic compiled artifact derived
 * from it. It does NOT widen V3 and does NOT claim compiler correctness.
 */
export const VTK10_CANONICAL_SCOPE =
	"VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION";
/**
 * ACT-CLINEMM-CQ-06-C4-C3 — ONE canonical VTK-10 subject id, consumed by the
 * act-local registration below AND the selective route/supersession admission.
 * No second hand-copied literal.
 */
export const VTK10_CANONICAL_SUBJECT_ID = "vtk10.elm-obligation-eligibility";
/** Historical v1 descriptor schema (preserved read-only, never emitted again). */
export const VTK10_CANONICAL_DESCRIPTOR_SCHEMA =
	"cq05c1-canonical-compiled-artifact-descriptor-v1";
/**
 * ACT-CLINEMM-VTK-CQ-05-C3 — frozen v2 canonical descriptor schema. This is the
 * ONLY schema the status authority may award canonical CURRENT on. v1 descriptors
 * are declined for this scope (fail closed); historical v1 receipts/index records
 * are preserved byte-for-byte.
 */
export const VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2 =
	"cq05c3-canonical-compiled-artifact-descriptor-v2";

/**
 * ACT-CLINEMM-VTK-CQ-05-C3 — MANDATORY phase roster + FIXED counts, frozen from the
 * historical VTK-10-02 qualification evidence and INDEPENDENT of any candidate
 * receipt's own self-declared expected totals. A descriptor must report exactly
 * these phase results; a generic success flag or a self-consistent but incomplete
 * phase set never qualifies.
 */
export const VTK10_CANONICAL_FROZEN_PHASES = {
	adapter: { exit: 0, byteIdentical: true },
	theorems: {
		expected: 10,
		verified: 10,
		failed: 0,
		notExecuted: 0,
		groups: [
			{ file: "model.dfy", verified: 3, errors: 0 },
			{ file: "spec.dfy", verified: 53, errors: 0 },
			{ file: "census.dfy", verified: 5, errors: 0 },
		],
	},
	l1: { expected: 70, observed: 70, problems: 0, mismatches: 0 },
	l2: { expected: 70, observed: 70, problems: 0 },
	l3: { tests: 5, passed: 5, failed: 0 },
	adverse: {
		expected: 12,
		executed: 12,
		semanticKilled: 12,
		survived: 0,
		invalid: 0,
		notExecuted: 0,
	},
	sourceBinding: {
		expected: 5,
		executed: 5,
		rejected: 5,
		notRejected: 0,
		invalid: 0,
	},
	twoIndependentBuilds: {
		build1Exit: 0,
		build2Exit: 0,
		byteEqual: true,
		metadataEqual: true,
	},
} as const;

/**
 * ACT-CLINEMM-VTK-CQ-05-C3 — the verifier/producer implementation that must be part
 * of the committed required-input closure (a change to it forces the incumbent
 * freshness authority to invalidate the binding).
 */
export const VTK10_CANONICAL_EXTERNAL_VERIFIER_PATH =
	"tools/formal-verification/status/external-dependency-commitment.ts";
/**
 * ACT-CLINEMM-VTK-CQ-05-C4 — the independent binding module (dynamic Elm source
 * membership derivation, observation builder). Part of the committed closure so
 * a change to it invalidates the canonical binding.
 */
export const VTK10_CANONICAL_INDEPENDENT_BINDING_PATH =
	"tools/formal-verification/status/canonical-artifact-binding.ts";
export const VTK10_CANONICAL_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-VTK-CQ-05-C1-CANONICAL-COMPILED-ARTIFACT-FRESHNESS-AND-SELECTIVE-ROUTE-CLOSURE";
export const VTK10_CANONICAL_DESCRIPTOR_PATH = `${VTK10_CANONICAL_EVIDENCE_ROOT}/w3/canonical-compiled-artifact.descriptor.json`;
export const VTK10_CANONICAL_REQUIRED_SCOPES = [
	"BUILD_REPRODUCIBILITY",
	"PROOF_CONSUMER_CORRESPONDENCE",
	"EXACT_ARTIFACT_CONSUMER_CORRESPONDENCE",
] as const;

export const VTK10_CANONICAL_REPOSITORY_ENTRYPOINT =
	"tools/formal-verification/verification/vtk10.canonical-artifact.campaign.ts";

/**
 * The complete COMMITTED load-bearing closure of the canonical compiled artifact.
 * Every entry is a Git-tracked whole-file input; the gitignored compiled bundle
 * itself is NOT a committed input and is deliberately excluded.
 *
 * External Elm package content identities are NOT committed files — they are
 * recorded in the descriptor and their canonical content digests are recomputed
 * by the qualified campaign at build time (see the campaign entrypoint).
 */
export const VTK10_CANONICAL_BUILD_INPUTS: readonly RequiredInput[] = [
	{
		path: "apps/vscode/elm/task-work-ledger/elm.json",
		role: "build-declaration",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/elm-external-packages.commitment.json",
		role: "external-dependency-commitment",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/kernel-protocol.txt",
		role: "build-declaration",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/scripts/build-elm.sh",
		role: "build-contract",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/scripts/kernel-build-inputs.mjs",
		role: "build-contract",
	},
	{ path: "scripts/elm_toolchain.sh", role: "toolchain-resolver" },
	{
		path: VTK10_CANONICAL_EXTERNAL_VERIFIER_PATH,
		role: "external-dependency-verifier",
	},
	{
		path: VTK10_CANONICAL_INDEPENDENT_BINDING_PATH,
		role: "independent-binding-recipe",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/src/Codec.elm",
		role: "elm-source",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/src/Domain.elm",
		role: "elm-source",
	},
	{ path: "apps/vscode/elm/task-work-ledger/src/Main.elm", role: "elm-source" },
	{
		path: "apps/vscode/elm/task-work-ledger/src/Transition.elm",
		role: "elm-source",
	},
	{
		path: "apps/vscode/elm/task-work-ledger/vendor/elm.version",
		role: "compiler-pin",
	},
	{
		path: "apps/vscode/elm/completion-authority/vendor/elm.version",
		role: "compiler-pin",
	},
	{
		path: "apps/vscode/elm/completion-authority/vendor/elm.sha256",
		role: "compiler-pin",
	},
	{
		path: "apps/vscode/elm/completion-authority/vendor/elm",
		role: "compiler-binary",
	},
];

/**
 * The proof + consumer closure: the source-bound VTK-10 adapter, model/spec/census,
 * expected table, census-check/L2 witness/adverse scripts, the incumbent
 * integrity/loader/coordinator closure and the production-seam tests.
 */
export const VTK10_CANONICAL_PROOF_CONSUMER_INPUTS: readonly RequiredInput[] = [
	{
		path: "tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts",
		role: "proof-adapter",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-obligation-eligibility.model.dfy",
		role: "proof-model",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-obligation-eligibility.spec.dfy",
		role: "proof-spec",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.dfy",
		role: "proof-census",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.expected.tsv",
		role: "proof-expected",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census-check.ts",
		role: "proof-check",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-eligibility.l2-witness.ts",
		role: "proof-witness",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-witness.L2Witness.elm",
		role: "proof-witness",
	},
	{
		path: "tools/formal-verification/verification/vtk10.elm-eligibility.adverse.ts",
		role: "proof-adverse",
	},
	{
		path: "tools/formal-verification/verification/vtk10.canonical-artifact.campaign.ts",
		role: "proof-runner",
	},
	{ path: "tools/formal-verification/package.json", role: "proof-dependency" },
	{
		path: "tools/formal-verification/package-lock.json",
		role: "proof-dependency",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-10-01.obligation-eligibility.production-seam.test.ts",
		role: "consumer-test",
	},
	{
		path: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-10-02.elm-eligibility-correspondence.production-seam.test.ts",
		role: "consumer-test",
	},
	{
		path: "apps/vscode/src/sdk/task-work-ledger/kernel-integrity.ts",
		role: "consumer-integrity",
	},
	{
		path: "apps/vscode/src/sdk/task-work-ledger/elm-bridge.ts",
		role: "consumer-loader",
	},
	{
		path: "apps/vscode/src/sdk/task-work-ledger/kernel-path.ts",
		role: "consumer-path",
	},
	{
		path: "apps/vscode/src/sdk/task-work-ledger/coordinator.ts",
		role: "consumer-coordinator",
	},
];

/** Historical V3 acceptance evidence — conserved, byte-checked, never mutated. */
export const VTK10_CANONICAL_HISTORICAL_EVIDENCE_INPUTS: readonly RequiredInput[] =
	[
		{ path: VTK10_MANIFEST_PATH, role: "historical-evidence" },
		{ path: VTK10_TERMINAL_REPORT_PATH, role: "historical-evidence" },
		{ path: VTK10_VERIFICATION_LOG_PATH, role: "historical-evidence" },
	];

export const VTK10_CANONICAL_REQUIRED_INPUTS: readonly RequiredInput[] = [
	...VTK10_CANONICAL_BUILD_INPUTS,
	...VTK10_CANONICAL_PROOF_CONSUMER_INPUTS,
	...VTK10_CANONICAL_HISTORICAL_EVIDENCE_INPUTS,
];

function buildActLocalRegistrations(): Registration[] {
	return [
		{
			subjectId: VTK10_CANONICAL_SUBJECT_ID,
			family: "VTK-10",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: VTK10_CANONICAL_SCOPE,
			historical: {
				disposition: "QUALIFIED",
				earnedLevel: "V3",
				scope: "VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED",
				evidenceRoot: VTK10_EVIDENCE_ROOT,
			},
			binding: {
				kind: "canonical-compiled-artifact",
				receiptPath: VTK10_CANONICAL_DESCRIPTOR_PATH,
				qualificationScope: VTK10_CANONICAL_SCOPE,
				requiredScopes: VTK10_CANONICAL_REQUIRED_SCOPES,
				requiredInputs: VTK10_CANONICAL_REQUIRED_INPUTS,
				artifactPath: VTK10_UNCOMMITTED_ARTIFACT,
				descriptorSchema: VTK10_CANONICAL_DESCRIPTOR_SCHEMA_V2,
			},
			dependencies: [],
			requalificationEntry: `bun ${VTK10_CANONICAL_REPOSITORY_ENTRYPOINT}`,
			requiredDafnyVersion: "4.11.0",
			requireSolverIdentity: true,
			selectedEnvironment: null,
			readinessPrerequisites: [
				"tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts",
				"tools/formal-verification/verification/vtk10.elm-obligation-eligibility.model.dfy",
				"tools/formal-verification/verification/vtk10.elm-obligation-eligibility.spec.dfy",
				"tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.dfy",
			],
		},
	];
}

/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1 — ONE canonical ESPC-02 composed-proof subject.
 *
 * The identity constants, nine-phase required roster, final phase id and the
 * complete source-input closure are IMPORTED from the runner — there is no
 * second hand-written roster. The scope is the campaign's declared scope; the
 * schema (`ESPC02_COMPOSED_PROOF_RECEIPT`, v1.0.0) is a SCHEMA, not a scope.
 */
export const ESPC02_SUBJECT_ID = ESPC02_COMPOSED_SUBJECT_ID;
export const ESPC02_CANONICAL_SCOPE = ESPC02_COMPOSED_SCOPE;
/** Historical refused predecessor receipt (never accepted CURRENT on its own). */
export const ESPC02_PREDECESSOR_RECEIPT_PATH = `${ESPC02_PREDECESSOR_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the nine fixed stage ids + the derived final. */
export const ESPC02_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from runner). */
export const ESPC02_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const ESPC02_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/espc02.composed.campaign.ts";

function buildEspcRegistrations(): Registration[] {
	return [
		{
			subjectId: ESPC02_SUBJECT_ID,
			family: "ESPC-02",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: ESPC02_CANONICAL_SCOPE,
			historical: {
				// Genuine predecessor execution exists, but it is NOT accepted CURRENT and
				// its receipt is deliberately refused by the typed parser (diagnostic only).
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: ESPC02_CANONICAL_SCOPE,
				evidenceRoot: ESPC02_PREDECESSOR_EVIDENCE_ROOT,
			},
			binding: {
				kind: ESPC02_COMPOSED_BINDING_KIND,
				receiptPath: ESPC02_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: ESPC02_CANONICAL_SCOPE,
				requiredScopes: ESPC02_REQUIRED_PHASE_SCOPES,
				requiredInputs: ESPC02_COMPOSED_REQUIRED_INPUTS,
				subjectId: ESPC02_COMPOSED_SUBJECT_ID,
				schema: ESPC02_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...ESPC02_COMPOSED_PHASE_ROSTER],
				finalPhaseId: ESPC02_FINAL_PHASE_ID,
				executionOwnerAct: ESPC02_EXECUTION_OWNER_ACT_ID,
			},
			dependencies: [],
			requalificationEntry: `bun ${ESPC02_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				ESPC02_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

/**
 * ACT-CLINEMM-CQ-06-C3-C2 — ONE canonical SDT-05 composed-proof subject.
 *
 * The identity constants, four-phase required roster, final phase id and the
 * complete source-input closure are IMPORTED from the working SDT-05 family
 * module — there is no second hand-written roster. The scope is the campaign's
 * declared scope; the schema (`SDT05_COMPOSED_PROOF_RECEIPT`, v1.0.0) is a
 * SCHEMA, not a scope. The historical DEFINITION act is conserved; the FRESH
 * execution owner and confined evidence root are rebound to THIS act.
 */
export const SDT05_SUBJECT_ID = SDT05_COMPOSED_SUBJECT_ID;
export const SDT05_CANONICAL_SCOPE = SDT05_COMPOSED_SCOPE;
/**
 * Historical source-qualified predecessor receipt path — DIAGNOSTIC ONLY. It is
 * never accepted CURRENT on its own: the accepted index must select a valid
 * fresh successor whose invocation root is confined to THIS act's own root.
 */
export const SDT05_PREDECESSOR_RECEIPT_PATH = `${SDT05_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the four fixed stage ids + the derived final. */
export const SDT05_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...SDT05_COMPOSED_PHASE_ROSTER,
	SDT05_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const SDT05_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	SDT05_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const SDT05_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/sdt05.composed.campaign.ts";
/** The fresh execution owner act and confined evidence root for THIS act. */
export const SDT05_COMPOSED_EXECUTION_OWNER_ACT =
	SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID;
export const SDT05_COMPOSED_CONFINED_ROOT = SDT05_TRANSPORT_EVIDENCE_ROOT;

function buildSdt05Registrations(): Registration[] {
	return [
		{
			subjectId: SDT05_SUBJECT_ID,
			family: "SDT-05",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: SDT05_CANONICAL_SCOPE,
			historical: {
				// Real source-qualified predecessor execution exists, but it is NOT
				// accepted CURRENT: only an accepted index entry for a fresh successor
				// can award CURRENT.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: SDT05_CANONICAL_SCOPE,
				evidenceRoot: SDT05_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: SDT05_COMPOSED_BINDING_KIND,
				receiptPath: SDT05_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: SDT05_CANONICAL_SCOPE,
				requiredScopes: SDT05_REQUIRED_PHASE_SCOPES,
				requiredInputs: SDT05_COMPOSED_REQUIRED_INPUTS,
				subjectId: SDT05_COMPOSED_SUBJECT_ID,
				schema: SDT05_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...SDT05_COMPOSED_PHASE_ROSTER],
				finalPhaseId: SDT05_FINAL_PHASE_ID,
				executionOwnerAct: SDT05_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: SDT05_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${SDT05_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				SDT05_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2 — register the already source-qualified SDT-02
 * revision-safe formatter composed family.
 *
 * The identity constants, four-phase required roster, final phase id and the
 * complete source-input closure are IMPORTED from the working SDT-02 family
 * module — there is no second hand-written roster. The scope is the campaign's
 * declared scope; the schema (`SDT02_COMPOSED_PROOF_RECEIPT`, v1.0.0) is a
 * SCHEMA, not a scope. The historical DEFINITION act and the standalone source
 * receipt are conserved; the FRESH execution owner and confined evidence root
 * are rebound to THIS act.
 */
export const SDT02_SUBJECT_ID = SDT02_COMPOSED_SUBJECT_ID;
export const SDT02_CANONICAL_SCOPE = SDT02_COMPOSED_SCOPE;
/**
 * Historical source-qualified standalone receipt path — DIAGNOSTIC ONLY. It is
 * never accepted CURRENT on its own: the accepted index must select a valid
 * fresh successor whose invocation root is confined to THIS act's own root.
 */
export const SDT02_PREDECESSOR_RECEIPT_PATH = `${SDT02_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the four fixed stage ids + the derived final. */
export const SDT02_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...SDT02_COMPOSED_PHASE_ROSTER,
	SDT02_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const SDT02_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	SDT02_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const SDT02_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/sdt02.composed.campaign.ts";
/** The fresh execution owner act and confined evidence root for THIS act. */
export const SDT02_COMPOSED_EXECUTION_OWNER_ACT =
	SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID;
export const SDT02_COMPOSED_CONFINED_ROOT = SDT02_TRANSPORT_EVIDENCE_ROOT;

function buildSdt02Registrations(): Registration[] {
	return [
		{
			subjectId: SDT02_SUBJECT_ID,
			family: "SDT-02",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: SDT02_CANONICAL_SCOPE,
			historical: {
				// Real source-qualified standalone execution exists, but it is NOT
				// accepted CURRENT: only an accepted index entry for a fresh successor
				// can award CURRENT.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: SDT02_CANONICAL_SCOPE,
				evidenceRoot: SDT02_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: SDT02_COMPOSED_BINDING_KIND,
				receiptPath: SDT02_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: SDT02_CANONICAL_SCOPE,
				requiredScopes: SDT02_REQUIRED_PHASE_SCOPES,
				requiredInputs: SDT02_COMPOSED_REQUIRED_INPUTS,
				subjectId: SDT02_COMPOSED_SUBJECT_ID,
				schema: SDT02_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...SDT02_COMPOSED_PHASE_ROSTER],
				finalPhaseId: SDT02_FINAL_PHASE_ID,
				executionOwnerAct: SDT02_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: SDT02_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${SDT02_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				SDT02_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

/**
 * ACT-CLINEMM-IWAD-01-C17 — register the IWAD-01 initial-work-allocation-
 * determinism composed family (the FOURTH native composed family).
 *
 * Identity constants, the ordered phase roster, the derived final phase id and
 * the complete whole-file source-input closure are IMPORTED from the working
 * IWAD family module — no second hand-written roster. Registration increases the
 * composed family census by ONE and does NOT activate IWAD as a new global
 * mandatory subject: no accepted index row is created and CURRENT is never
 * claimed.
 */
export const IWAD01_SUBJECT_ID = IWAD01_COMPOSED_SUBJECT_ID;
export const IWAD01_CANONICAL_SCOPE = IWAD01_COMPOSED_SCOPE;
/** No accepted IWAD baseline exists yet: this is the fresh-candidate path only. */
export const IWAD01_PREDECESSOR_RECEIPT_PATH = `${IWAD01_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the four fixed stage ids + the derived final. */
export const IWAD01_REQUIRED_PHASE_SCOPES_REGISTERED: readonly string[] = [
	...IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const IWAD01_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	IWAD01_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const IWAD01_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/iwad01.composed.campaign.ts";
/** The fresh execution owner act and confined evidence root for THIS act. */
export const IWAD01_COMPOSED_EXECUTION_OWNER_ACT =
	IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID;
export const IWAD01_COMPOSED_CONFINED_ROOT = IWAD01_TRANSPORT_EVIDENCE_ROOT;

function buildIwad01Registrations(): Registration[] {
	return [
		{
			subjectId: IWAD01_SUBJECT_ID,
			family: "IWAD-01",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: IWAD01_CANONICAL_SCOPE,
			historical: {
				// Standalone C6/C7/C15 manual executions exist, but they are NOT a
				// native composed acceptance and NOT accepted CURRENT.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: IWAD01_CANONICAL_SCOPE,
				evidenceRoot: IWAD01_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: IWAD01_COMPOSED_BINDING_KIND,
				receiptPath: IWAD01_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: IWAD01_CANONICAL_SCOPE,
				requiredScopes: IWAD01_REQUIRED_PHASE_SCOPES_REGISTERED,
				requiredInputs: IWAD01_COMPOSED_REQUIRED_INPUTS,
				subjectId: IWAD01_COMPOSED_SUBJECT_ID,
				schema: IWAD01_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
				finalPhaseId: IWAD01_FINAL_PHASE_ID,
				executionOwnerAct: IWAD01_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: IWAD01_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${IWAD01_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: false,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				IWAD01_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01)
 * — register the executable qualification composed family for the repaired
 * settled-but-nonterminal terminal-liveness decision.
 *
 * The identity constants, four-phase required roster, final phase id and the
 * complete source-input closure are IMPORTED from the working TL01 family
 * module — there is no second hand-written roster. Registration increases the
 * composed family census by ONE and does NOT enroll TL01 in the global
 * mandatory CQ policy: no accepted index row is created and CURRENT is never
 * claimed before independent native acceptance.
 */
export const TWL_TL01_SUBJECT_ID = TWL_TL01_COMPOSED_SUBJECT_ID;
export const TWL_TL01_CANONICAL_SCOPE = TWL_TL01_COMPOSED_SCOPE;
/** No accepted TL01 baseline exists yet: this is the fresh-candidate path only. */
export const TWL_TL01_PREDECESSOR_RECEIPT_PATH = `${TWL_TL01_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the four fixed stage ids + the derived final. */
export const TWL_TL01_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...TWL_TL01_COMPOSED_PHASE_ROSTER,
	TWL_TL01_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const TWL_TL01_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	TWL_TL01_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const TWL_TL01_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/twl-tl01.composed.campaign.ts";
/** The fresh execution owner act and confined evidence root for THIS act. */
export const TWL_TL01_COMPOSED_EXECUTION_OWNER_ACT =
	TWL_TL01_EXECUTION_OWNER_ACT_ID;
export const TWL_TL01_COMPOSED_CONFINED_ROOT = TWL_TL01_COMPOSED_EVIDENCE_ROOT;

function buildTwlTl01Registrations(): Registration[] {
	return [
		{
			subjectId: TWL_TL01_SUBJECT_ID,
			family: "TWL-TL01",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: TWL_TL01_CANONICAL_SCOPE,
			historical: {
				// The TL01 repair, formal model, mutation campaign and compiled-oracle
				// correspondence are committed, but no native composed acceptance
				// exists yet and CURRENT is NOT claimed.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: TWL_TL01_CANONICAL_SCOPE,
				evidenceRoot: TWL_TL01_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: TWL_TL01_COMPOSED_BINDING_KIND,
				receiptPath: TWL_TL01_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: TWL_TL01_CANONICAL_SCOPE,
				requiredScopes: TWL_TL01_REQUIRED_PHASE_SCOPES,
				requiredInputs: TWL_TL01_COMPOSED_REQUIRED_INPUTS,
				subjectId: TWL_TL01_COMPOSED_SUBJECT_ID,
				schema: TWL_TL01_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...TWL_TL01_COMPOSED_PHASE_ROSTER],
				finalPhaseId: TWL_TL01_FINAL_PHASE_ID,
				executionOwnerAct: TWL_TL01_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: TWL_TL01_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${TWL_TL01_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				TWL_TL01_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

/**
 * ACT-CLINEMM-IEBC-01-C9-C1 — register the SIXTH executable composed family:
 * the incident evidence bounded-conservation (IEBC) composed qualification.
 *
 * The identity constants, five-phase required roster, final phase id and the
 * complete source-input closure are IMPORTED from the working IEBC family
 * module — there is no second hand-written roster. Registration increases the
 * composed family census by ONE and does NOT enroll IEBC in the global
 * mandatory CQ policy: no accepted index row is created and CURRENT is never
 * claimed before independent native acceptance.
 */
export const IEBC01_C9_SUBJECT_ID = IEBC01_C9_COMPOSED_SUBJECT_ID;
export const IEBC01_C9_CANONICAL_SCOPE = IEBC01_C9_COMPOSED_SCOPE;
/** No accepted IEBC baseline exists yet: this is the fresh-candidate path only. */
export const IEBC01_C9_PREDECESSOR_RECEIPT_PATH = `${IEBC01_C9_COMPOSED_EVIDENCE_ROOT_FOR_STATUS}/invocation/campaign-receipt.json`;
/** Exact required phase-scope set: the five fixed stage ids + the derived final. */
export const IEBC01_C9_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const IEBC01_C9_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	IEBC01_C9_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const IEBC01_C9_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/iebc01c9c1.composed.campaign.ts";
/** The fresh execution owner act and confined evidence root for THIS act. */
export const IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT =
	IEBC01_C9_EXECUTION_OWNER_ACT_ID;
export const IEBC01_C9_COMPOSED_CONFINED_ROOT =
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT_FOR_STATUS;

function buildIebc01C9Registrations(): Registration[] {
	return [
		{
			subjectId: IEBC01_C9_SUBJECT_ID,
			family: "IEBC-01-C9",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: IEBC01_C9_CANONICAL_SCOPE,
			historical: {
				// The IEBC repair, formal model, mutation campaign and oracle
				// correspondence are committed, but no native composed acceptance
				// exists yet and CURRENT is NOT claimed.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: IEBC01_C9_CANONICAL_SCOPE,
				evidenceRoot: IEBC01_C9_COMPOSED_EVIDENCE_ROOT_FOR_STATUS,
			},
			binding: {
				kind: IEBC01_C9_COMPOSED_BINDING_KIND,
				receiptPath: IEBC01_C9_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: IEBC01_C9_CANONICAL_SCOPE,
				requiredScopes: IEBC01_C9_REQUIRED_PHASE_SCOPES,
				requiredInputs: IEBC01_C9_COMPOSED_REQUIRED_INPUTS,
				subjectId: IEBC01_C9_COMPOSED_SUBJECT_ID,
				schema: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...IEBC01_C9_COMPOSED_PHASE_ROSTER],
				finalPhaseId: IEBC01_C9_FINAL_PHASE_ID,
				executionOwnerAct: IEBC01_C9_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: IEBC01_C9_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${IEBC01_C9_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				IEBC01_C9_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

interface NonGateMeta {
	readonly kind: SubjectKind;
	readonly family: string;
	readonly disposition: HistoricalDisposition;
	readonly evidenceRoot: string | null;
	readonly scope: string | null;
}

const NON_GATE_META: Record<string, NonGateMeta> = {
	"vtk05.background-delivery-authority": {
		kind: "UNREGISTERED_FORMAL_ARTIFACT",
		family: "VTK-05",
		disposition: "NOT_QUALIFIED",
		evidenceRoot: null,
		scope: "NO_DECLARED_QUALIFICATION_SCOPE",
	},
	"vtk01.feasibility-closure": {
		kind: "RESEARCH_ONLY",
		family: "VTK-01",
		disposition: "PARTIAL",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-VTK-01-TYPESCRIPT-FORMAL-VERIFICATION-FEASIBILITY",
		scope: null,
	},
	"vtk-family.cfp": {
		kind: "UNREGISTERED_FAMILY_ARTIFACTS",
		family: "VTK-CFP",
		disposition: "UNKNOWN",
		evidenceRoot: null,
		scope: null,
	},
	"vtk-family.ca-token-accounting": {
		kind: "UNREGISTERED_FAMILY_ARTIFACTS",
		family: "VTK-CA",
		disposition: "UNKNOWN",
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-CA-01",
		scope: null,
	},
	"vtk-family.bwa-structured-join": {
		kind: "GATE_REFERENCED_FAMILY_ARTIFACTS",
		family: "VTK-BWA",
		disposition: "PARTIAL",
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-BWA-02",
		scope: null,
	},
	"vtk-family.vcc04a-reclamation-kernel": {
		kind: "UNREGISTERED_FAMILY_ARTIFACTS",
		family: "VTK-VCC04A",
		disposition: "UNKNOWN",
		evidenceRoot: null,
		scope: null,
	},
	"vtk-family.vcc04b-completion-intent-lifecycle": {
		kind: "UNREGISTERED_FAMILY_ARTIFACTS",
		family: "VTK-VCC04B",
		disposition: "UNKNOWN",
		evidenceRoot:
			".factory/evidence/ACT-CLINEMM-VCC-04B-COMPLETION-INTENT-LIFECYCLE-FORMAL-QUALIFICATION-01.md",
		scope: null,
	},
};

// ============================================================================
// ACT-CLINEMM-CTX-01-C2 — bounded context-accounting composed family
// ============================================================================

export const CTX01C2_SUBJECT_ID = CTX01C2_COMPOSED_SUBJECT_ID;
export const CTX01C2_CANONICAL_SCOPE = CTX01C2_COMPOSED_SCOPE;
/**
 * Historical source-qualified standalone receipt path — DIAGNOSTIC ONLY. It is
 * never accepted CURRENT on its own: the accepted index must select a valid
 * fresh successor whose invocation root is confined to THIS act's own root.
 */
export const CTX01C2_PREDECESSOR_RECEIPT_PATH = `${CTX01C2_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the four fixed stage ids + the derived final. */
export const CTX01C2_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const CTX01C2_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	CTX01C2_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const CTX01C2_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/ctx01c2.composed.campaign.ts";
export const CTX01C2_COMPOSED_EXECUTION_OWNER_ACT = CTX01C2_EXECUTION_OWNER_ACT_ID;
export const CTX01C2_COMPOSED_CONFINED_ROOT = CTX01C2_COMPOSED_EVIDENCE_ROOT;

function buildCtx01c2Registrations(): Registration[] {
	return [
		{
			subjectId: CTX01C2_SUBJECT_ID,
			family: "CTX-01-C2",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: CTX01C2_CANONICAL_SCOPE,
			historical: {
				// The bounded repairs are source-qualified, but that is NOT accepted
				// CURRENT: only an accepted index entry for a genuinely executed
				// fresh successor can award CURRENT.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: CTX01C2_CANONICAL_SCOPE,
				evidenceRoot: CTX01C2_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: CTX01C2_COMPOSED_BINDING_KIND,
				receiptPath: CTX01C2_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: CTX01C2_CANONICAL_SCOPE,
				requiredScopes: CTX01C2_REQUIRED_PHASE_SCOPES,
				requiredInputs: CTX01C2_COMPOSED_REQUIRED_INPUTS,
				subjectId: CTX01C2_COMPOSED_SUBJECT_ID,
				schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...CTX01C2_COMPOSED_PHASE_ROSTER],
				finalPhaseId: CTX01C2_FINAL_PHASE_ID,
				executionOwnerAct: CTX01C2_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: CTX01C2_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${CTX01C2_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				CTX01C2_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

// ============================================================================
// ACT-CLINEMM-ALM-05-C8 — typed-policy-refusal composed family
// ============================================================================

export const ALM05_SUBJECT_ID = ALM05_COMPOSED_SUBJECT_ID;
export const ALM05_CANONICAL_SCOPE = ALM05_COMPOSED_SCOPE;
/**
 * Historical source-qualified standalone receipt path — DIAGNOSTIC ONLY. It is
 * never accepted CURRENT on its own: the accepted index must select a valid
 * fresh successor whose invocation root is confined to THIS act's own root.
 */
export const ALM05_PREDECESSOR_RECEIPT_PATH = `${ALM05_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`;
/** Exact required phase-scope set: the fixed stage ids + the derived final. */
export const ALM05_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_FINAL_PHASE_ID,
];
/** Complete committed whole-file source-input closure (imported from family). */
export const ALM05_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	ALM05_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const ALM05_COMPOSED_ENTRYPOINT =
	"tools/formal-verification/verification/alm05.composed.campaign.ts";
export const ALM05_COMPOSED_EXECUTION_OWNER_ACT = ALM05_EXECUTION_OWNER_ACT_ID;
export const ALM05_COMPOSED_CONFINED_ROOT = ALM05_COMPOSED_EVIDENCE_ROOT;

function buildAlm05Registrations(): Registration[] {
	return [
		{
			subjectId: ALM05_SUBJECT_ID,
			family: "ALM-05",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: ALM05_CANONICAL_SCOPE,
			historical: {
				// The family is registered, but registration is NOT accepted CURRENT:
				// only an accepted index entry for a genuinely executed fresh
				// successor can award CURRENT.
				disposition: "PARTIAL",
				earnedLevel: null,
				scope: ALM05_CANONICAL_SCOPE,
				evidenceRoot: ALM05_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: ALM05_RECEIPT_BINDING_KIND,
				receiptPath: ALM05_PREDECESSOR_RECEIPT_PATH,
				qualificationScope: ALM05_CANONICAL_SCOPE,
				requiredScopes: ALM05_REQUIRED_PHASE_SCOPES,
				requiredInputs: ALM05_COMPOSED_REQUIRED_INPUTS,
				subjectId: ALM05_COMPOSED_SUBJECT_ID,
				schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...ALM05_COMPOSED_PHASE_ROSTER],
				finalPhaseId: ALM05_FINAL_PHASE_ID,
				executionOwnerAct: ALM05_COMPOSED_EXECUTION_OWNER_ACT,
				confinedEvidenceRoot: ALM05_COMPOSED_CONFINED_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${ALM05_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				ALM05_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

function buildNonGateRegistrations(): Registration[] {
	return Object.entries(NON_GATE_META).map(([subjectId, meta]) => ({
		subjectId,
		family: meta.family,
		kind: meta.kind,
		declaredScope: meta.scope,
		historical: {
			disposition: meta.disposition,
			earnedLevel: null,
			scope: meta.scope,
			evidenceRoot: meta.evidenceRoot,
		},
		binding: { kind: "none" } as NoneBinding,
		dependencies: [],
		requalificationEntry: null,
		requiredDafnyVersion: null,
		requireSolverIdentity: false,
		selectedEnvironment: null,
		readinessPrerequisites: [],
	}));
}

/**
 * Build the single logical inventory the status authority enumerates. Subject
 * order is deterministic: gate kernels, gate targets, ACT-local, then the
 * non-gate research/unregistered entries.
 */
export const TDI01_C3_SUBJECT_ID = TDI01_C3_COMPOSED_SUBJECT_ID;
export const TDI01_C3_CANONICAL_SCOPE = TDI01_C3_COMPOSED_SCOPE;
export const TDI01_C3_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	TDI01_C3_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const TDI01_C3_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...TDI01_C3_COMPOSED_PHASE_ROSTER,
	TDI01_C3_FINAL_PHASE_ID,
];

/**
 * ACT-CLINEMM-OPD-02-C10 — ONE bounded native OPD02 composed qualification
 * subject (`opd02c10.canonical-adversarial-gate`).
 *
 * Enrollment only. It declares the typed subject, the ORDERED phase roster, the
 * committed whole-file input closure and the confined ACT-owned evidence root;
 * the recorded historical disposition is NOT_QUALIFIED because no independent
 * acceptance exists yet. CURRENT is never claimed by a registration.
 */
export const OPD02_C10_SUBJECT_ID = OPD02_C10_COMPOSED_SUBJECT_ID;
export const OPD02_C10_CANONICAL_SCOPE = OPD02_C10_COMPOSED_SCOPE;
export const OPD02_C10_COMPOSED_REQUIRED_INPUTS: readonly RequiredInput[] =
	OPD02_C10_COMPOSED_SOURCE_INPUTS.map((s) => ({ path: s.path, role: s.role }));
export const OPD02_C10_REQUIRED_PHASE_SCOPES: readonly string[] = [
	...OPD02_C10_COMPOSED_PHASE_ROSTER,
	OPD02_C10_FINAL_PHASE_ID,
];

function buildOpd02c10Registrations(): Registration[] {
	return [
		{
			subjectId: OPD02_C10_SUBJECT_ID,
			family: "OPD-02-C10",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: OPD02_C10_CANONICAL_SCOPE,
			historical: {
				// No native composed acceptance exists yet and CURRENT is NOT claimed.
				disposition: "NOT_QUALIFIED",
				earnedLevel: null,
				scope: OPD02_C10_CANONICAL_SCOPE,
				evidenceRoot: OPD02_C10_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: OPD02_C10_COMPOSED_BINDING_KIND,
				receiptPath: `${OPD02_C10_COMPOSED_EVIDENCE_ROOT}/native/${OPD02_C10_COMPOSED_RECEIPT_FILENAME}`,
				qualificationScope: OPD02_C10_CANONICAL_SCOPE,
				requiredScopes: OPD02_C10_REQUIRED_PHASE_SCOPES,
				requiredInputs: OPD02_C10_COMPOSED_REQUIRED_INPUTS,
				subjectId: OPD02_C10_COMPOSED_SUBJECT_ID,
				schema: OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...OPD02_C10_COMPOSED_PHASE_ROSTER],
				finalPhaseId: OPD02_C10_FINAL_PHASE_ID,
				executionOwnerAct: OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: OPD02_C10_COMPOSED_EVIDENCE_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${OPD02_C10_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				OPD02_C10_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

function buildTdi01C3Registrations(): Registration[] {
	return [
		{
			subjectId: TDI01_C3_SUBJECT_ID,
			family: "TDI-01-C3",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: TDI01_C3_CANONICAL_SCOPE,
			historical: {
				// No native composed acceptance exists yet and CURRENT is NOT claimed.
				disposition: "NOT_QUALIFIED",
				earnedLevel: null,
				scope: TDI01_C3_CANONICAL_SCOPE,
				evidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
			},
			binding: {
				kind: TDI01_C3_COMPOSED_BINDING_KIND,
				receiptPath: `${TDI01_C3_COMPOSED_EVIDENCE_ROOT}/native/${TDI01_C3_COMPOSED_RECEIPT_FILENAME}`,
				qualificationScope: TDI01_C3_CANONICAL_SCOPE,
				requiredScopes: TDI01_C3_REQUIRED_PHASE_SCOPES,
				requiredInputs: TDI01_C3_COMPOSED_REQUIRED_INPUTS,
				subjectId: TDI01_C3_COMPOSED_SUBJECT_ID,
				schema: TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
				schemaVersion: TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
				requiredPhases: [...TDI01_C3_COMPOSED_PHASE_ROSTER],
				finalPhaseId: TDI01_C3_FINAL_PHASE_ID,
				executionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
			},
			dependencies: [],
			requalificationEntry: `bun ${TDI01_C3_COMPOSED_ENTRYPOINT}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [
				TDI01_C3_COMPOSED_ENTRYPOINT,
				GATE_FLAKE_NIX_PATH,
				GATE_FLAKE_LOCK_PATH,
				GATE_PACKAGE_JSON_PATH,
			],
		},
	];
}

/**
 * ACT-CLINEMM-OPD-03-C4-E21-ELM-LIFECYCLE-AND-DURABLE-RECOVERY-NATIVE-CURRENT-CLOSURE-01
 * — ONE scoped OPD-03 C4 native qualification subject.
 *
 * SCOPE (deliberately NARROW, and honest about it): this subject qualifies the
 * COMPOSED FORMAL + EXECUTABLE CLOSURE of ACT-CLINEMM-OPD-03-C4 on the committed
 * source subject — the versioned Dafny lifecycle-authority model (47 verified),
 * the compiled-oracle harness (4 verified), the frozen 78-row oracle roster, the
 * strict compiled-Elm correspondence comparator, the 24-mutant campaign and the
 * pinned Elm regeneration. It does NOT widen the historical OPD-01 target and
 * does NOT assert an ACT-level D1 disposition (which additionally requires
 * independent acceptance and root attestation).
 *
 * BINDING: the incumbent `sha256-manifest` class, used here for its documented
 * contract — the manifest records ONLY COMMITTED inputs, so `unrecordedRequired`
 * and `unobservable` are both empty and the closure reaches COMPLETE_WHOLE_FILE.
 * The gitignored `vendor/pause-authority.js` build artifact is deliberately NOT
 * recorded (as an `uncommittedArtifacts` entry it would be `unobservable` and
 * would force INCOMPLETE); the committed hash sidecar is the artifact binding.
 *
 * SOLVER IDENTITY IS EXPLICITLY EXCLUDED: no independent z3 executable is on
 * PATH in the qualification environment, so no solver version is asserted. The
 * incumbent authority reports this as a typed NOT_APPLICABLE exclusion.
 */
export const OPD03C4_NATIVE_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-OPD-03-C4-E21-ELM-LIFECYCLE-AND-DURABLE-RECOVERY-NATIVE-CURRENT-CLOSURE-01/native";
export const OPD03C4_NATIVE_MANIFEST_PATH = `${OPD03C4_NATIVE_EVIDENCE_ROOT}/MANIFEST.txt`;
export const OPD03C4_NATIVE_REPORT_PATH = `${OPD03C4_NATIVE_EVIDENCE_ROOT}/terminal-report.md`;
export const OPD03C4_NATIVE_VERIFICATION_LOG_PATH = `${OPD03C4_NATIVE_EVIDENCE_ROOT}/verification.log`;
export const OPD03C4_NATIVE_SUBJECT_ID =
	"opd03c4.native-formal-executable-subject";
export const OPD03C4_NATIVE_SCOPE =
	"OPD03_C4_NATIVE_FORMAL_EXECUTABLE_SUBJECT";

function buildOpd03c4NativeRegistrations(): Registration[] {
	return [
		{
			subjectId: OPD03C4_NATIVE_SUBJECT_ID,
			family: "OPD-03",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: OPD03C4_NATIVE_SCOPE,
			historical: {
				disposition: "NOT_QUALIFIED",
				earnedLevel: null,
				scope: OPD03C4_NATIVE_SCOPE,
				evidenceRoot: OPD03C4_NATIVE_EVIDENCE_ROOT,
			},
			binding: {
				kind: "sha256-manifest",
				receiptPath: OPD03C4_NATIVE_MANIFEST_PATH,
				manifestSectionBases: {
					"# OPD-03 C4 native subject - committed whole-file closure:": "",
				},
				manifestExcludeSections: [
					"# Evidence file hashes (this directory, excluding MANIFEST.txt):",
				],
				// Deliberately EMPTY: the gitignored build artifact is never
				// recorded, so nothing is `unobservable` and the closure can
				// reach COMPLETE_WHOLE_FILE.
				uncommittedArtifacts: [],
				recordedToolsFixed: { dafny: "4.11.0" },
				evidenceSectionHeader:
					"# Evidence file hashes (this directory, excluding MANIFEST.txt):",
				evidenceSectionBase: OPD03C4_NATIVE_EVIDENCE_ROOT,
				acceptance: {
					reportPath: OPD03C4_NATIVE_REPORT_PATH,
					dispositionKey: "TERMINAL_DISPOSITION",
					requiredDispositionPrefix: "SUBJECT_QUALIFIED ",
					requiredScopeLabel: OPD03C4_NATIVE_SCOPE,
					verificationLogPath: OPD03C4_NATIVE_VERIFICATION_LOG_PATH,
					expectedVerify: [
						{
							file: "opd03c4.lifecycle-authority.dfy",
							verified: 47,
							errors: 0,
						},
						{
							file: "opd03c4.compiled-oracle.harness.dfy",
							verified: 4,
							errors: 0,
						},
					],
				},
			},
			dependencies: [],
			requalificationEntry: `bun tools/formal-verification/status/freshness-status.ts --strict --require ${OPD03C4_NATIVE_SUBJECT_ID}`,
			requiredDafnyVersion: "4.11.0",
			requireSolverIdentity: false,
			selectedEnvironment: null,
			readinessPrerequisites: [
				OPD03C4_NATIVE_MANIFEST_PATH,
				OPD03C4_NATIVE_REPORT_PATH,
				OPD03C4_NATIVE_VERIFICATION_LOG_PATH,
			],
		},
	];
}

/* ====================================================================
 * ACT-CLINEMM-OPD-03-C6 — VERSIONED FULL SUCCESSOR NATIVE SUBJECT.
 *
 * SUCCESSOR OF the C4 scoped subject `opd03c4.native-formal-executable-subject`
 * (preserved unchanged, byte-exact, never overwritten or downgraded). It is a
 * distinct subject with its own evidence root, its own scope label and its own
 * expected verification counts, because the C6 closure differs from C4:
 *   - the CAUSE-SENSITIVE successor model (59 verified) and its successor
 *     cause-axis oracle harness (4 verified), instead of 47 / 4;
 *   - the frozen 102-row cause-axis successor roster, not the 78-row roster;
 *   - the successor-anchored 24-ID mutant impact accounting.
 *
 * SOLVER IDENTITY IS ASSERTED HERE, NOT EXCLUDED (the deliberate C6 difference
 * from C4): the pinned Z3 4.16.0 solver is supplied EXPLICITLY by path to the
 * verifier, so the effective solver version and kind are declared and
 * `requireSolverIdentity` is TRUE. C4 declared false only because no
 * independent z3 was on PATH.
 * ==================================================================== */
export const OPD03C6_NATIVE_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-OPD-03-C6-AMENDED-E21-INDEPENDENT-REPAIR-AND-DURABLE-ELM-NATIVE-CURRENT-CLOSURE-01/native";
export const OPD03C6_NATIVE_MANIFEST_PATH = `${OPD03C6_NATIVE_EVIDENCE_ROOT}/MANIFEST.txt`;
export const OPD03C6_NATIVE_REPORT_PATH = `${OPD03C6_NATIVE_EVIDENCE_ROOT}/terminal-report.md`;
export const OPD03C6_NATIVE_VERIFICATION_LOG_PATH = `${OPD03C6_NATIVE_EVIDENCE_ROOT}/verification.log`;
export const OPD03C6_NATIVE_SUBJECT_ID = "opd03c6.native-formal-executable-subject";
export const OPD03C6_NATIVE_SCOPE = "OPD03_C6_NATIVE_FORMAL_EXECUTABLE_SUBJECT";

function buildOpd03c6NativeRegistrations(): Registration[] {
	return [
		{
			subjectId: OPD03C6_NATIVE_SUBJECT_ID,
			family: "OPD-03",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: OPD03C6_NATIVE_SCOPE,
			historical: {
				disposition: "NOT_QUALIFIED",
				earnedLevel: null,
				scope: OPD03C6_NATIVE_SCOPE,
				evidenceRoot: OPD03C6_NATIVE_EVIDENCE_ROOT,
			},
			binding: {
				kind: "sha256-manifest",
				receiptPath: OPD03C6_NATIVE_MANIFEST_PATH,
				manifestSectionBases: {
					"# OPD-03 C6 native subject - committed whole-file closure:": "",
				},
				manifestExcludeSections: [
					"# Evidence file hashes (this directory, excluding MANIFEST.txt):",
				],
				// Deliberately EMPTY, exactly as C4: the gitignored build artifact
				// is never recorded here, so nothing is `unobservable` and the
				// closure can reach COMPLETE_WHOLE_FILE. The LOADED artifact is
				// bound separately by digest in the correspondence comparator.
				uncommittedArtifacts: [],
				recordedToolsFixed: {
					dafny: "4.11.0",
					solver_version: "4.16.0",
					solver_kind: "z3",
				},
				evidenceSectionHeader:
					"# Evidence file hashes (this directory, excluding MANIFEST.txt):",
				evidenceSectionBase: OPD03C6_NATIVE_EVIDENCE_ROOT,
				acceptance: {
					reportPath: OPD03C6_NATIVE_REPORT_PATH,
					dispositionKey: "TERMINAL_DISPOSITION",
					requiredDispositionPrefix: "SUBJECT_QUALIFIED ",
					requiredScopeLabel: OPD03C6_NATIVE_SCOPE,
					verificationLogPath: OPD03C6_NATIVE_VERIFICATION_LOG_PATH,
					expectedVerify: [
						{
							file: "opd03c6.lifecycle-authority.dfy",
							verified: 59,
							errors: 0,
						},
						{
							file: "opd03c6.compiled-oracle.harness.dfy",
							verified: 4,
							errors: 0,
						},
					],
				},
			},
			dependencies: [],
			requalificationEntry: `bun tools/formal-verification/status/freshness-status.ts --strict --require ${OPD03C6_NATIVE_SUBJECT_ID}`,
			requiredDafnyVersion: "4.11.0",
			requireSolverIdentity: true,
			selectedEnvironment: null,
			readinessPrerequisites: [
				OPD03C6_NATIVE_MANIFEST_PATH,
				OPD03C6_NATIVE_REPORT_PATH,
				OPD03C6_NATIVE_VERIFICATION_LOG_PATH,
			],
		},
	];
}

export function buildRegistrations(): Registration[] {
	return [
		...buildGateKernelRegistrations(),
		...buildGateTargetRegistrations(),
		...buildActLocalRegistrations(),
		...buildOpd03c4NativeRegistrations(),
		...buildOpd03c6NativeRegistrations(),
		...buildEspcRegistrations(),
		...buildSdt05Registrations(),
		...buildSdt02Registrations(),
		...buildIwad01Registrations(),
		...buildTwlTl01Registrations(),
		...buildIebc01C9Registrations(),
		...buildTdi01C3Registrations(),
		...buildCtx01c2Registrations(),
		...buildAlm05Registrations(),
		...buildOpd02c10Registrations(),
		...buildNonGateRegistrations(),
	];
}

/** CQ-01 reconciliation baseline is read from the committed census, never fixed. */
export const CQ01_CENSUS_PATH =
	".factory/evidence/ACT-CLINEMM-VTK-CQ-01-CONTINUOUS-QUALIFICATION-FRESHNESS-RECON/w1/qualification-subjects.census.json";
