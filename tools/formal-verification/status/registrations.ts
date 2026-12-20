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
	OVERLAYS,
	TOCA_COMMITTED_HANDOFF_TARGET,
	VTK_08_COMPLETION_ADMISSION_TARGET,
	VTK_09_PUBLICATION_FENCING_TARGET,
	VTK_AA_01_TARGET,
	VTK_RID_TARGET,
	VTK_TOCA_TARGET,
} from "../gate/kernels.ts";

export type HistoricalDisposition = "QUALIFIED" | "PARTIAL" | "NOT_QUALIFIED" | "UNKNOWN";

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
	readonly expectedVerify: ReadonlyArray<{ readonly file: string; readonly verified: number; readonly errors: number }>;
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

export interface NoneBinding {
	readonly kind: "none";
}

export type Binding = GateKernelBinding | GateTargetBinding | ManifestBinding | NoneBinding;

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
export const ACCEPTED_RECEIPT_INDEX_SCHEMA = "cq02c1-accepted-receipts-index-v1";

export const GATE_KERNEL_RECEIPT =
	".factory/evidence/ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01/raw/canonical-normal-receipt.json";
export const GATE_KERNEL_PRIMARY_SCOPE = "BASE_PROOF_QUALIFICATION";
export const GATE_KERNEL_REQUIRED_SCOPES = [
	"BASE_PROOF_QUALIFICATION",
	"EXECUTABLE_QUALIFICATION",
	"FINAL_COMPOSED_QUALIFICATION",
] as const;
export const GATE_KERNEL_SUBJECT_MARKER = "ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE";

function dedupeInputs(inputs: readonly RequiredInput[]): RequiredInput[] {
	const seen = new Map<string, RequiredInput>();
	for (const i of inputs) if (!seen.has(i.path)) seen.set(i.path, i);
	return [...seen.values()];
}

const KERNEL_HISTORICAL_EVIDENCE: Record<string, { root: string; family: string }> = {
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
function deriveKernelDependencies(kernelId: string, declarationSources: readonly string[]): string[] {
	if (declarationSources.length === 0) return [];
	const deps: string[] = [];
	for (const other of KERNELS) {
		if (other.kernelId === kernelId) continue;
		const otherOverlay = OVERLAYS.find((o) => o.id === other.overlay);
		if (otherOverlay !== undefined && declarationSources.includes(otherOverlay.productionSource)) {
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
			...(overlay.declarationSources ?? []).map((p) => ({ path: p, role: "declaration-source" })),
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
			dependencies: deriveKernelDependencies(kernel.kernelId, overlay.declarationSources ?? []),
			requalificationEntry: `${GATE_QUALIFY_ENTRY} --kernel ${kernel.kernelId}`,
			requiredDafnyVersion: GATE_PINNED_DAFNY_VERSION,
			requireSolverIdentity: true,
			selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
			readinessPrerequisites: [GATE_QUALIFY_ENTRY, GATE_FLAKE_NIX_PATH, GATE_FLAKE_LOCK_PATH, GATE_PACKAGE_JSON_PATH],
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
		receiptPath: ".factory/evidence/ACT-CLINEMM-VTK-RID-C3/runs/green-scoped-rid-positive/canonical-receipt.txt",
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
		receiptPath: ".factory/evidence/ACT-CLINEMM-VTK-TOCA-01-C5/w4-canonical/toca-qualify-receipt.txt",
		bindPrefix: "TOCA_BIND ",
		targetIdKey: "VTK_TOCA_TARGET_ID",
		modelShaKey: "TOCA_MODEL_SHA256",
		verifiedKey: "TOCA_VERIFIED",
		dafnyKey: null,
		passKey: "VTK_CANONICAL_QUALIFICATION",
	},
	"toca.committed-handoff-settlement": {
		family: "VTK-TOCA-C5",
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01",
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
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-08-C8-PRODUCTION-MUTATION-PRODUCER-AND-FINAL-CANONICAL-CLOSURE",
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
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01",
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
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5",
		receiptPath: ".factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C5/w1-canonical-receipt2.txt",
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

function buildGateTargetRegistrations(): Registration[] {
	const out: Registration[] = [];
	for (const target of TARGET_SPECS) {
		const meta = TARGET_META[target.targetId];
		const subjectId = `vtk-target.${target.targetId}`;
		if (meta === undefined) {
			out.push({
				subjectId,
				family: "VTK",
				kind: "GATE_TARGET",
				declaredScope: target.targetId,
				historical: { disposition: "UNKNOWN", earnedLevel: null, scope: target.targetId, evidenceRoot: null },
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
		const dafnyVersion = (target as { dafnyVersion?: string }).dafnyVersion ?? GATE_PINNED_DAFNY_VERSION;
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
			readinessPrerequisites: [GATE_QUALIFY_ENTRY, GATE_FLAKE_NIX_PATH, GATE_FLAKE_LOCK_PATH, GATE_PACKAGE_JSON_PATH],
		});
	}
	return out;
}

export const VTK10_EVIDENCE_ROOT =
	".factory/evidence/ACT-CLINEMM-VTK-10-02-ELM-OBLIGATION-ELIGIBILITY-FORMAL-QUALIFICATION";
export const VTK10_MANIFEST_PATH = `${VTK10_EVIDENCE_ROOT}/w5/MANIFEST.txt`;
export const VTK10_TERMINAL_REPORT_PATH = `${VTK10_EVIDENCE_ROOT}/w5/terminal-report.md`;
export const VTK10_VERIFICATION_LOG_PATH = `${VTK10_EVIDENCE_ROOT}/w2/verification.log`;
export const VTK10_UNCOMMITTED_ARTIFACT = "apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js";

function buildActLocalRegistrations(): Registration[] {
	return [
		{
			subjectId: "vtk10.elm-obligation-eligibility",
			family: "VTK-10",
			kind: "ACT_LOCAL_QUALIFICATION",
			declaredScope: "ACT_CLINEMM_VTK_10_02_ELM_OBLIGATION_ELIGIBILITY_QUALIFICATION",
			historical: {
				disposition: "QUALIFIED",
				earnedLevel: "V3",
				scope: "VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED",
				evidenceRoot: VTK10_EVIDENCE_ROOT,
			},
			binding: {
				kind: "sha256-manifest",
				receiptPath: VTK10_MANIFEST_PATH,
				manifestSectionBases: {
					"# Production subject blob hashes (Elm closure + compiled kernel):":
						"apps/vscode/elm/task-work-ledger",
					"# ACT-local development-only artifacts:": "",
					"# ACT-local production-seam test:": "",
				},
				manifestExcludeSections: ["# Evidence file hashes (this directory, excluding MANIFEST.txt):"],
				uncommittedArtifacts: [VTK10_UNCOMMITTED_ARTIFACT],
				recordedToolsFixed: { dafny: "4.11.0", solver_version: "4.16.0" },
				evidenceSectionHeader: "# Evidence file hashes (this directory, excluding MANIFEST.txt):",
				evidenceSectionBase: VTK10_EVIDENCE_ROOT,
				acceptance: {
					reportPath: VTK10_TERMINAL_REPORT_PATH,
					dispositionKey: "TERMINAL_DISPOSITION",
					requiredDispositionPrefix: "D1 ",
					requiredScopeLabel: "VTK10_ELM_OBLIGATION_ELIGIBILITY_V3_QUALIFIED",
					verificationLogPath: VTK10_VERIFICATION_LOG_PATH,
					expectedVerify: [
						{ file: "vtk10.elm-obligation-eligibility.model.dfy", verified: 3, errors: 0 },
						{ file: "vtk10.elm-obligation-eligibility.spec.dfy", verified: 53, errors: 0 },
						{ file: "vtk10.elm-obligation-eligibility.census.dfy", verified: 5, errors: 0 },
					],
				},
			},
			dependencies: [],
			requalificationEntry:
				"bun tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts --check && dafny verify tools/formal-verification/verification/vtk10.elm-obligation-eligibility.model.dfy tools/formal-verification/verification/vtk10.elm-obligation-eligibility.spec.dfy tools/formal-verification/verification/vtk10.elm-obligation-eligibility.census.dfy",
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
		evidenceRoot: ".factory/evidence/ACT-CLINEMM-VTK-01-TYPESCRIPT-FORMAL-VERIFICATION-FEASIBILITY",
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
export function buildRegistrations(): Registration[] {
	return [
		...buildGateKernelRegistrations(),
		...buildGateTargetRegistrations(),
		...buildActLocalRegistrations(),
		...buildNonGateRegistrations(),
	];
}

/** CQ-01 reconciliation baseline is read from the committed census, never fixed. */
export const CQ01_CENSUS_PATH =
	".factory/evidence/ACT-CLINEMM-VTK-CQ-01-CONTINUOUS-QUALIFICATION-FRESHNESS-RECON/w1/qualification-subjects.census.json";

