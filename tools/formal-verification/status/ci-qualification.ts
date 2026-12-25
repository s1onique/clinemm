/**
 * ACT-CLINEMM-VTK-CQ-04 — Fail-Closed Continuous Qualification CI Integration.
 *
 * DEVELOPMENT-ONLY CI decision entrypoint. It introduces NO second freshness
 * authority: `freshness-status.ts` remains the SOLE source of freshness, and the
 * incumbent selective execution seam (`selective-requalify.ts`) remains the sole
 * bounded qualification route. This module only:
 *
 *   1. freezes the minimal CI enforcement policy (one mandatory subject + exact
 *      scope, one conservation/read-only reuse control, the rest report-only);
 *   2. emits a small VERSIONED structured CI outcome consumed by the workflow
 *      (never parsed from human text; exit 0 is never assumed to mean CURRENT);
 *   3. runs the required freshness check read-only and fails closed on anything
 *      other than committed CURRENT for the mandatory subject;
 *   4. (opt-in, trusted context only) drives ONE bounded single-subject
 *      candidate preparation through `executeSelectivePlan` with a CI-owned
 *      acceptance owner and a disposable invocation-scoped staging area — the
 *      candidate is reviewable evidence ONLY and is NEVER committed acceptance.
 *
 * It never commits, pushes, merges, accepts, retries, or writes tracked
 * repository files, and never exposes a generic command runner or a
 * workflow-provided executable selector (argv is built from the repo-owned
 * kernel id inside the incumbent allowlist).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import {
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	sha256Hex,
	type Snapshot,
	type StatusReport,
	type TypedReason,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ESPC02_CANONICAL_SCOPE,
	ESPC02_SUBJECT_ID,
	SDT02_CANONICAL_SCOPE,
	SDT02_SUBJECT_ID,
	SDT05_CANONICAL_SCOPE,
	SDT05_SUBJECT_ID,
	VTK03_CLASSIFICATION_CANONICAL_SCOPE,
	VTK03_CLASSIFICATION_SUBJECT_ID,
	VTK03_DECISION_CANONICAL_SCOPE,
	VTK03_DECISION_SUBJECT_ID,
	VTK04_EDITOR_AUTO_APPROVAL_CANONICAL_SCOPE,
	VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID,
	VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE,
	VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID,
	VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE,
	VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID,
	VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE,
	VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID,
	VTK10_CANONICAL_SCOPE,
	VTK10_CANONICAL_SUBJECT_ID,
	buildRegistrations,
	type Registration,
} from "./registrations.ts";
import {
	evaluateCohortCoverage,
	type CohortCoverageResult,
	type ProofCoverageSnapshot,
} from "./proof-coverage.ts";
import {
	SELECTIVE_EXIT_BLOCKED,
	SELECTIVE_EXIT_INVALID_ARGUMENTS,
	SELECTIVE_EXIT_OK,
	SELECTIVE_EXIT_QUALIFICATION_FAILURE,
	buildSelectivePlan,
	executeSelectivePlan,
	gitAcceptedIndexCustodyProbe,
	gitContextConservationProbe,
	gitDriftProbe,
	preflightCanonicalEnvironment,
	preflightPinnedEnvironment,
	spawnQualificationRunner,
	supportedRouteRoster,
	type DriftProbeResult,
	type EnvironmentPreflight,
	type ExecuteDeps,
	type QualificationRunner,
	type SubjectRunOutcome,
} from "./selective-requalify.ts";
import {
	CI_CANDIDATE_INDEX_FILE,
	CI_CANDIDATE_MANIFEST_FILE,
	CI_CANDIDATE_MANIFEST_SCHEMA,
	CI_PUBLICATION_BRANCH,
	CI_PUBLICATION_OUTCOME_SCHEMA,
	CI_UNATTENDED_POLICY_VERSION,
	ciPublicationRefusal,
	ciRunEvidenceRoot,
	createGitPublicationPort,
	decideUnattendedAction,
	detectEvidenceOnlyCommit,
	enrolledScopeFor,
	parseCiCandidateManifest,
	publishCiCandidate,
	resolveEnrolledScope,
	type CiCandidateEvidenceFile,
	type CiCandidateManifest,
	type CiPublicationGitPort,
	type CiPublicationOutcome,
	type EvidenceOnlyCommitObservation,
	type UnattendedActionDecision,
} from "./ci-unattended-qualification.ts";

export const CI_OUTCOME_SCHEMA = "cq04-ci-qualification-v1";
export const CI_POLICY_VERSION = "cq04-ci-policy-v1";

/** Frozen minimal mandatory CI scope (the demonstrated supported subject). */
export const CI_MANDATORY_SUBJECT_ID = "vtk-kernel.renewal-budget";
export const CI_MANDATORY_QUALIFICATION_SCOPE = "RENEWAL_BUDGET_PROOF_RECEIPT";

/**
 * CQ-06 C2-C2-C3 + CQ-06 C3-C2 — the FROZEN MANDATORY COHORT policy.
 *
 * The single renewal-budget constants above remain the legacy bounded
 * CANDIDATE target (`prepare-candidate` / enrolled authorization) — they are no
 * longer the required-check verdict. The REQUIRED check (`--mode check` with no
 * `--subject`) enforces EXACTLY this immutable cohort: an explicit closed list
 * of subject/scope identities that is resolved UNIQUELY against the incumbent
 * registration authority. The renewal subject/scope are the incumbent singleton
 * identity constants; the ESPC-02 and SDT-05 subject/scope are the incumbent
 * registry identity constants (never a duplicated roster, input list or phase
 * list). No subject is auto-enrolled here: membership is fixed and explicit.
 *
 * ACT-CLINEMM-CQ-06-C3-C2 appended exactly ONE member — SDT-05
 * (`sdt05.exact-content-search`) — ONLY after its committed accepted CURRENT
 * (ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-436e17d5ebc5) existed; the renewal and
 * ESPC-02 memberships are conserved unchanged and the denominator became 3.
 *
 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 appended exactly ONE more member — SDT-02
 * (`sdt02.revision-safe-formatter`, its incumbent registry subject id and
 * declared canonical scope) — ONLY after its committed accepted CURRENT
 * (ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-07411289433e) existed. The three
 * prior memberships are conserved unchanged, nothing is auto-enrolled, and the
 * denominator is now 4.
 */
export interface CiMandatoryCohortMember {
	readonly subjectId: string;
	readonly scope: string;
}

export const CI_MANDATORY_COHORT_POLICY_VERSION = "cq06-eleven-subject-mandatory-cohort-v1";

export const CI_MANDATORY_COHORT_POLICY: readonly CiMandatoryCohortMember[] = [
	{ subjectId: CI_MANDATORY_SUBJECT_ID, scope: CI_MANDATORY_QUALIFICATION_SCOPE },
	{ subjectId: ESPC02_SUBJECT_ID, scope: ESPC02_CANONICAL_SCOPE },
	{ subjectId: SDT05_SUBJECT_ID, scope: SDT05_CANONICAL_SCOPE },
	{ subjectId: SDT02_SUBJECT_ID, scope: SDT02_CANONICAL_SCOPE },
	// ACT-CLINEMM-CQ-06-C4-C1 — the two VTK-03 scopes appended ONLY after both
	// committed accepted CURRENT existed (ACC-CQ03-RENEWAL-CLASSIFICATION-60c2792b97d8,
	// ACC-CQ03-RENEWAL-DECISION-2f6a534d0803). They share one underlying VTK-03
	// family and the shared `harness_vtk03.dfy` support, so the six-subject
	// denominator covers five distinct proof families; the identities are the
	// incumbent KERNELS-derived subject/scope pairs (no duplicated roster).
	{ subjectId: VTK03_CLASSIFICATION_SUBJECT_ID, scope: VTK03_CLASSIFICATION_CANONICAL_SCOPE },
	{ subjectId: VTK03_DECISION_SUBJECT_ID, scope: VTK03_DECISION_CANONICAL_SCOPE },
	// ACT-CLINEMM-CQ-06-C4-C2 — the VTK-04 single scope and the TWO VTK-06
	// scopes appended ONLY after each committed accepted CURRENT existed
	// (ACC-CQ03-EDITOR-AUTO-APPROVAL-2f8a9225546a superseding
	// ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001, ACC-CQ03-LOCAL-RECEIPT-GATE-301b27e8fd26,
	// ACC-CQ03-LOCAL-OBSERVED-SUBJECT-ed89bdf62958). VTK-06 is two DISTINCT scopes
	// over the SAME overlay/harness (`harness_vtk06.dfy`), so the nine-subject
	// denominator covers seven distinct proof families. Every identity is the
	// incumbent KERNELS-derived subject/scope pair (no duplicated roster, no
	// auto-enrollment from the accepted index).
	{ subjectId: VTK04_EDITOR_AUTO_APPROVAL_SUBJECT_ID, scope: VTK04_EDITOR_AUTO_APPROVAL_CANONICAL_SCOPE },
	{ subjectId: VTK06_LOCAL_RECEIPT_GATE_SUBJECT_ID, scope: VTK06_LOCAL_RECEIPT_GATE_CANONICAL_SCOPE },
	{ subjectId: VTK06_LOCAL_OBSERVED_SUBJECT_SUBJECT_ID, scope: VTK06_LOCAL_OBSERVED_SUBJECT_CANONICAL_SCOPE },
	// ACT-CLINEMM-CQ-06-C4-C3-C3 — the VTK-07 multi-target aggregation and the
	// VTK-10 canonical compiled-artifact qualification appended ONLY after each
	// committed accepted CURRENT existed on the integrated HEAD
	// (ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-06bbd97f9596 and the contemporaneous
	// VTK-07 multi-target-aggregation accepted CURRENT). The nine prior memberships
	// are conserved unchanged and in order; nothing is auto-enrolled; the identities
	// are the incumbent registry subject/scope pair constants (no duplicated roster,
	// no second registry). The eleven subjects cover nine distinct proof families
	// (VTK-03 ×2, VTK-06 ×2) and are not eleven separate families.
	{ subjectId: VTK07_MULTI_TARGET_AGGREGATION_SUBJECT_ID, scope: VTK07_MULTI_TARGET_AGGREGATION_CANONICAL_SCOPE },
	{ subjectId: VTK10_CANONICAL_SUBJECT_ID, scope: VTK10_CANONICAL_SCOPE },
];

/** Conservation / read-only reuse control reported alongside (does not gate). */
export const CI_CONSERVATION_CONTROL_SUBJECT_ID = "vtk-kernel.editor-auto-approval";

/** CI-owned acceptance-id prefix (never the incumbent CQ-03 prefix). */
export const CI_CANDIDATE_ACCEPTANCE_PREFIX = "ACC-CQ04-CI";

/**
 * Logical repo-relative staging root for candidate evidence. It lives under the
 * designated ephemeral `.factory/tmp/` area (gitignored, untracked) and is NOT a
 * sealed historical ACT evidence root. The physical bytes are written to an
 * invocation-scoped output directory, never to this tracked-relative path.
 */
export const CI_CANDIDATE_STAGING_ROOT = ".factory/tmp/cq04-ci";

/** Outcome stage vocabulary — reuses the incumbent CLI exit semantics. */
export type CiStage =
	| "INVALID_ARGUMENTS"
	| "REUSE_CURRENT"
	| "CANDIDATE_PREPARED"
	| "BLOCKED"
	| "FAILED";

export type CiMode = "check" | "prepare-candidate" | "publish-candidate";

export interface MandatoryPolicyResolution {
	readonly ok: boolean;
	readonly subjectId: string;
	readonly scope: string;
	readonly registration: Registration | null;
	readonly reasons: readonly TypedReason[];
}

/**
 * Resolve the FROZEN mandatory registration. Missing or ambiguous mandatory
 * registration is fail-closed: a registration change can never silently drop
 * the mandatory subject or scope, and a newly discovered subject is never
 * auto-enrolled as mandatory.
 */
export function resolveMandatoryPolicy(
	registrations: readonly Registration[] = buildRegistrations(),
): MandatoryPolicyResolution {
	const matches = registrations.filter((r) => r.subjectId === CI_MANDATORY_SUBJECT_ID);
	if (matches.length === 0) {
		return {
			ok: false,
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			registration: null,
			reasons: [{ code: "CI_MANDATORY_REGISTRATION_MISSING", detail: CI_MANDATORY_SUBJECT_ID }],
		};
	}
	if (matches.length > 1) {
		return {
			ok: false,
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			registration: null,
			reasons: [
				{
					code: "CI_MANDATORY_REGISTRATION_AMBIGUOUS",
					detail: `${CI_MANDATORY_SUBJECT_ID}:${matches.length}`,
				},
			],
		};
	}
	const reg = matches[0] as Registration;
	const reasons: TypedReason[] = [];
	if (reg.declaredScope !== CI_MANDATORY_QUALIFICATION_SCOPE) {
		reasons.push({
			code: "CI_MANDATORY_SCOPE_CHANGED",
			detail: `${String(reg.declaredScope)}!=${CI_MANDATORY_QUALIFICATION_SCOPE}`,
		});
	}
	const route = supportedRouteRoster(registrations).find((r) => r.subjectId === CI_MANDATORY_SUBJECT_ID);
	if (route === undefined) {
		reasons.push({ code: "CI_MANDATORY_ROUTE_UNSUPPORTED", detail: CI_MANDATORY_SUBJECT_ID });
	}
	if (reasons.length > 0) {
		return {
			ok: false,
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			registration: null,
			reasons,
		};
	}
	return {
		ok: true,
		subjectId: CI_MANDATORY_SUBJECT_ID,
		scope: CI_MANDATORY_QUALIFICATION_SCOPE,
		registration: reg,
		reasons: [],
	};
}

/** One mandatory cohort member resolved against the incumbent registration authority. */
export interface MandatoryCohortMemberResolution {
	readonly subjectId: string;
	readonly scope: string;
	readonly ok: boolean;
	readonly registration: Registration | null;
	readonly reasons: readonly TypedReason[];
}

export interface MandatoryCohortPolicyResolution {
	readonly ok: boolean;
	readonly version: typeof CI_MANDATORY_COHORT_POLICY_VERSION;
	readonly members: readonly MandatoryCohortMemberResolution[];
	readonly reasons: readonly TypedReason[];
}

/**
 * Resolve the FROZEN two-member mandatory cohort against the incumbent
 * registration authority. Each member is resolved UNIQUELY by exact
 * subject/scope: a missing, ambiguous or wrong-scope registration, or a member
 * whose incumbent executable route is unsupported, is fail-closed. Membership is
 * exactly the frozen policy — no discovered/CURRENT subject is auto-enrolled.
 */
export function resolveMandatoryCohortPolicy(
	registrations: readonly Registration[] = buildRegistrations(),
): MandatoryCohortPolicyResolution {
	const roster = supportedRouteRoster(registrations);
	const members: MandatoryCohortMemberResolution[] = CI_MANDATORY_COHORT_POLICY.map((member) => {
		const matches = registrations.filter((r) => r.subjectId === member.subjectId);
		if (matches.length === 0) {
			return {
				subjectId: member.subjectId,
				scope: member.scope,
				ok: false,
				registration: null,
				reasons: [{ code: "CI_COHORT_REGISTRATION_MISSING", detail: member.subjectId }],
			};
		}
		if (matches.length > 1) {
			return {
				subjectId: member.subjectId,
				scope: member.scope,
				ok: false,
				registration: null,
				reasons: [{ code: "CI_COHORT_REGISTRATION_AMBIGUOUS", detail: `${member.subjectId}:${matches.length}` }],
			};
		}
		const reg = matches[0] as Registration;
		const reasons: TypedReason[] = [];
		if (reg.declaredScope !== member.scope) {
			reasons.push({
				code: "CI_COHORT_SCOPE_CHANGED",
				detail: `${String(reg.declaredScope)}!=${member.scope}`,
			});
		}
		const route = roster.find((r) => r.subjectId === member.subjectId);
		if (route === undefined) {
			reasons.push({ code: "CI_COHORT_ROUTE_UNSUPPORTED", detail: member.subjectId });
		}
		if (reasons.length > 0) {
			return { subjectId: member.subjectId, scope: member.scope, ok: false, registration: null, reasons };
		}
		return { subjectId: member.subjectId, scope: member.scope, ok: true, registration: reg, reasons: [] };
	});
	const ok = members.every((m) => m.ok);
	const reasons = members.flatMap((m) => m.reasons);
	return { ok, version: CI_MANDATORY_COHORT_POLICY_VERSION, members, reasons };
}

/** Derive the CI-owned run identity from trusted policy + actual run metadata. */
export interface CiRunIdentity {
	/** github-actions | local — where the producing occurrence ran. */
	readonly source: "github-actions" | "local";
	readonly runId: string | null;
	readonly runAttempt: string | null;
	/** Non-colliding token bound to the actual subject + run metadata. */
	readonly token: string;
	/** Acceptance owner recorded for candidate evidence (never a fictional ACT). */
	readonly acceptedByAct: string;
}

export function deriveCiRunIdentity(input: {
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly commit: string;
	readonly tree: string;
}): CiRunIdentity {
	const runId = input.env.GITHUB_RUN_ID ?? null;
	const runAttempt = input.env.GITHUB_RUN_ATTEMPT ?? null;
	const source: "github-actions" | "local" = runId !== null ? "github-actions" : "local";
	const token = sha256Hex(
		[CI_POLICY_VERSION, input.commit, input.tree, runId ?? "local", runAttempt ?? "0"].join("\n"),
	).slice(0, 12);
	const acceptedByAct =
		source === "github-actions"
			? `CI-QUALIFICATION-RUN:github-actions:${runId}:attempt:${runAttempt ?? "1"}`
			: `CI-QUALIFICATION-RUN:local:${token}`;
	return { source, runId, runAttempt, token, acceptedByAct };
}

/** Required-check freshness verdict for the frozen mandatory scope. */
export interface CiFreshnessVerdict {
	readonly verdict: "PASS" | "FAIL";
	readonly applicability: string | null;
	readonly observedScope: string | null;
	readonly reasons: readonly TypedReason[];
}

/** One roster row in the report-only projection (conserved, never gates). */
export interface CiReportOnlyRow {
	readonly subjectId: string;
	readonly applicability: string;
	readonly scope: string | null;
	readonly supported: boolean;
	readonly conservationControl: boolean;
}

/** Bounded candidate-preparation outcome — reviewable evidence ONLY. */
export interface CiCandidateOutcome {
	readonly stage: CiStage;
	readonly invokedCount: number;
	readonly acceptanceId: string | null;
	readonly acceptedByAct: string | null;
	readonly receiptPath: string | null;
	readonly candidateIndexPath: string | null;
	readonly evidenceIdentity: string | null;
	readonly candidateAccepted: boolean;
	readonly reasons: readonly TypedReason[];
	readonly stagedFiles: readonly string[];
	/** CQ-06 — candidate manifest path (only for an enrolled CI candidate). */
	readonly manifestPath?: string | null;
	/** CQ-06 — exact allowed publication change set (new evidence + index). */
	readonly changeSetPaths?: readonly string[];
}

/** The versioned structured CI outcome consumed by the workflow. */
export interface CiOutcome {
	readonly schema: typeof CI_OUTCOME_SCHEMA;
	readonly policyVersion: typeof CI_POLICY_VERSION;
	readonly mode: CiMode;
	readonly ref: string;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly shallow: boolean;
	readonly mandatory: {
		readonly subjectId: string;
		readonly scope: string;
		readonly resolved: boolean;
		readonly reasons: readonly TypedReason[];
	};
	readonly freshness: CiFreshnessVerdict;
	readonly reportOnly: readonly CiReportOnlyRow[];
	readonly candidate: CiCandidateOutcome | null;
	readonly stage: CiStage;
	readonly exit: number;
	readonly reasonCodes: readonly string[];
	readonly committedAcceptance: false;
	/**
	 * CQ-06 — enrolled unattended automation observation (additive). `null` for
	 * the incumbent CQ-04 mandatory-subject evaluation; populated when the run
	 * evaluates an ENROLLED scope (initial scope: VTK-10 canonical compiled
	 * artifact). The incumbent CQ-04 verdict fields stay untouched.
	 */
	readonly enrolled?: CiEnrolledOutcome;
	/**
	 * CQ-06 C2-C2-C3 — REQUIRED mandatory-cohort aggregate observation (additive).
	 * Present when `--mode check` runs WITHOUT `--subject` (the actual required
	 * command). It differentiates the two-family aggregate from the legacy
	 * renewal-only singleton projection in `freshness`/`mandatory`, so a consumer
	 * can never mistake renewal CURRENT for a whole-cohort PASS.
	 */
	readonly cohort?: CiCohortOutcome;
}

/** CQ-06 — enrolled-scope observation + deterministic action-table decision. */
export interface CiEnrolledOutcome {
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly resolved: boolean;
	readonly observedApplicability: string | null;
	readonly observedScope: string | null;
	readonly action: UnattendedActionDecision["action"];
	readonly reasons: readonly TypedReason[];
	readonly evidenceOnlyCommit: boolean;
	readonly manifestPath: string | null;
	readonly receiptPath: string | null;
	readonly changeSetPaths: readonly string[];
}

/**
 * Evaluate the REQUIRED freshness check from an incumbent StatusReport. PASS
 * requires an established mandatory registration AND the status authority
 * reporting committed CURRENT with the exact mandatory scope. Every other
 * observation (UNKNOWN / STALE / NOT_QUALIFIED / missing / mismatch / shallow
 * history) is an explicit FAIL — never silently green.
 */
export function evaluateCiFreshness(input: {
	readonly report: StatusReport;
	readonly resolution: MandatoryPolicyResolution;
	readonly shallow: boolean;
}): CiFreshnessVerdict {
	const reasons: TypedReason[] = [...input.resolution.reasons];
	if (!input.resolution.ok) {
		return { verdict: "FAIL", applicability: null, observedScope: null, reasons };
	}
	const obs = input.report.subjects.find((s) => s.subjectId === CI_MANDATORY_SUBJECT_ID);
	if (obs === undefined) {
		reasons.push({ code: "CI_MANDATORY_OBSERVATION_MISSING", detail: CI_MANDATORY_SUBJECT_ID });
		return { verdict: "FAIL", applicability: null, observedScope: null, reasons };
	}
	const status = obs.applicability.status;
	const observedScope = obs.applicability.scope ?? null;
	if (input.shallow) {
		reasons.push({ code: "CI_SHALLOW_HISTORY_INCOMPLETE", detail: "shallow git history cannot establish CURRENT" });
	}
	if (status !== "CURRENT") {
		reasons.push({ code: "CI_MANDATORY_NOT_CURRENT", detail: `${CI_MANDATORY_SUBJECT_ID}:${status}` });
		reasons.push(...obs.applicability.reasons);
	}
	if (observedScope !== CI_MANDATORY_QUALIFICATION_SCOPE) {
		reasons.push({
			code: "CI_MANDATORY_SCOPE_MISMATCH",
			detail: `${String(observedScope)}!=${CI_MANDATORY_QUALIFICATION_SCOPE}`,
		});
	}
	const pass = reasons.length === 0 && status === "CURRENT";
	return { verdict: pass ? "PASS" : "FAIL", applicability: status, observedScope, reasons };
}

/** One ordered member outcome of the REQUIRED two-family mandatory cohort check. */
export interface CiCohortMemberOutcome {
	readonly subjectId: string;
	readonly scope: string;
	readonly resolved: boolean;
	readonly status: string | null;
	readonly observedScope: string | null;
	readonly acceptanceId: string | null;
	readonly receiptIdentity: string | null;
	readonly reasons: readonly TypedReason[];
}

/** Load-bearing bounded-cohort guard observation (fatal vs classified-pending). */
export interface CiCohortGuardObservation {
	readonly ok: boolean;
	readonly gaps: readonly { readonly code: string; readonly detail: string }[];
	readonly fullCensusOk: boolean;
	readonly fullCensusGaps: readonly string[];
	/** Out-of-cohort census codes reported as classified PENDING (never fatal). */
	readonly pendingOutOfCohortTypes: readonly string[];
	readonly members: readonly {
		readonly subjectId: string;
		readonly declaredScope: string;
		readonly supported: boolean;
		readonly requiredPhases: readonly string[];
		readonly requiredInputs: readonly string[];
		readonly missingInputs: readonly string[];
	}[];
}

/** The REQUIRED mandatory cohort aggregate observation (additive). */
export interface CiCohortOutcome {
	readonly policyVersion: typeof CI_MANDATORY_COHORT_POLICY_VERSION;
	readonly kind: "REQUIRED_MANDATORY_COHORT";
	/** Explicit cohort denominator — always the frozen policy size (2). */
	readonly denominator: number;
	readonly resolved: boolean;
	readonly members: readonly CiCohortMemberOutcome[];
	readonly guard: CiCohortGuardObservation;
	/** Check-only never invokes a runner and never publishes. */
	readonly proofInvocations: number;
	readonly publicationCount: number;
}

/** Censused out-of-cohort codes that stay PENDING (never fail the bounded cohort). */
const PENDING_OUT_OF_COHORT_CODES = new Set<string>([
	"CQ_ENROLLMENT_MISSING",
	"PROOF_ROUTE_MISSING",
	"ROUTE_UNSUPPORTED",
	"ROUTE_INPUT_ABSENT",
]);

function projectCohortGuard(guard: CohortCoverageResult): CiCohortGuardObservation {
	return {
		ok: guard.ok,
		gaps: guard.gaps.map((g) => ({ code: g.code, detail: g.detail })),
		fullCensusOk: guard.fullCensusOk,
		fullCensusGaps: guard.fullCensusGaps,
		pendingOutOfCohortTypes: guard.fullCensusGaps.filter((c) => PENDING_OUT_OF_COHORT_CODES.has(c)),
		members: guard.members.map((m) => ({
			subjectId: m.subjectId,
			declaredScope: m.declaredScope,
			supported: m.supported,
			requiredPhases: m.requiredPhases,
			requiredInputs: m.requiredInputs,
			missingInputs: m.missingInputs,
		})),
	};
}

/**
 * Evaluate the REQUIRED two-family mandatory cohort aggregate from an incumbent
 * StatusReport + the resolved cohort policy + the load-bearing bounded-cohort
 * guard. PASS requires: every member resolves uniquely by exact subject/scope; a
 * single exact observation per member reporting committed CURRENT with the EXACT
 * mandatory scope through an accepted-index whole-file-complete binding (verified
 * provenance implicit in CURRENT); the guard PASSES; and a resolved non-shallow
 * history. Any other observation is an explicit FAIL (never silently green).
 * Classified out-of-cohort pending census gaps are reported truthfully without
 * failing the bounded cohort.
 */
export function evaluateCiMandatoryCohort(input: {
	readonly report: StatusReport;
	readonly cohort: MandatoryCohortPolicyResolution;
	readonly guard: CohortCoverageResult;
	readonly shallow: boolean;
}): { readonly verdict: CiFreshnessVerdict; readonly cohort: CiCohortOutcome } {
	const reasons: TypedReason[] = [...input.cohort.reasons];
	if (input.shallow) {
		reasons.push({ code: "CI_SHALLOW_HISTORY_INCOMPLETE", detail: "shallow git history cannot establish CURRENT" });
	}
	if (!input.guard.ok) {
		for (const g of input.guard.gaps) {
			reasons.push({ code: "CI_COHORT_GUARD_FAILED", detail: `${g.code}:${g.detail}` });
		}
	}

	const members: CiCohortMemberOutcome[] = CI_MANDATORY_COHORT_POLICY.map((policyMember, index) => {
		const resolved = input.cohort.members[index] as MandatoryCohortMemberResolution | undefined;
		const memberReasons: TypedReason[] = [...(resolved?.reasons ?? [])];
		const obs = input.report.subjects.filter((s) => s.subjectId === policyMember.subjectId);
		if (obs.length === 0) {
			memberReasons.push({ code: "CI_COHORT_OBSERVATION_MISSING", detail: policyMember.subjectId });
			return {
				subjectId: policyMember.subjectId,
				scope: policyMember.scope,
				resolved: resolved?.ok ?? false,
				status: null,
				observedScope: null,
				acceptanceId: null,
				receiptIdentity: null,
				reasons: memberReasons,
			};
		}
		if (obs.length > 1) {
			memberReasons.push({
				code: "CI_COHORT_OBSERVATION_DUPLICATE",
				detail: `${policyMember.subjectId}:${obs.length}`,
			});
		}
		const o = obs[0] as SubjectObservation;
		const status = o.applicability.status;
		const observedScope = o.applicability.scope ?? null;
		const acceptanceId = o.baseline.selection.acceptanceId ?? null;
		const receiptIdentity = o.baseline.receiptIdentity ?? null;
		if (status !== "CURRENT") {
			memberReasons.push({ code: "CI_COHORT_NOT_CURRENT", detail: `${policyMember.subjectId}:${status}` });
			memberReasons.push(...o.applicability.reasons);
		}
		if (observedScope !== policyMember.scope) {
			memberReasons.push({
				code: "CI_COHORT_SCOPE_MISMATCH",
				detail: `${String(observedScope)}!=${policyMember.scope}`,
			});
		}
		if (o.baseline.selection.source !== "ACCEPTED_INDEX_ENTRY" || acceptanceId === null) {
			memberReasons.push({
				code: "CI_COHORT_ACCEPTANCE_NOT_INDEXED",
				detail: `${policyMember.subjectId}:${o.baseline.selection.source}`,
			});
		}
		return {
			subjectId: policyMember.subjectId,
			scope: policyMember.scope,
			resolved: resolved?.ok ?? false,
			status,
			observedScope,
			acceptanceId,
			receiptIdentity,
			reasons: memberReasons,
		};
	});

	for (const m of members) reasons.push(...m.reasons);

	const guard = projectCohortGuard(input.guard);
	const pass = reasons.length === 0 && members.every((m) => m.resolved && m.status === "CURRENT");

	const verdict: CiFreshnessVerdict = {
		verdict: pass ? "PASS" : "FAIL",
		applicability: pass ? "CURRENT" : null,
		observedScope: null,
		reasons: pass ? [] : reasons,
	};
	const cohort: CiCohortOutcome = {
		policyVersion: CI_MANDATORY_COHORT_POLICY_VERSION,
		kind: "REQUIRED_MANDATORY_COHORT",
		denominator: CI_MANDATORY_COHORT_POLICY.length,
		resolved: input.cohort.ok,
		members,
		guard,
		proofInvocations: 0,
		publicationCount: 0,
	};
	return { verdict, cohort };
}

/** Project the whole discovered roster as report-only (never alters the verdict). */
export function buildReportOnlyRoster(
	report: StatusReport,
	registrations: readonly Registration[],
): CiReportOnlyRow[] {
	const supported = new Set(supportedRouteRoster(registrations).map((r) => r.subjectId));
	const mandatory = new Set(CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId));
	return report.subjects.map((s) => ({
		subjectId: s.subjectId,
		applicability: s.applicability.status,
		scope: s.applicability.scope ?? null,
		supported: supported.has(s.subjectId),
		// ACT-CLINEMM-CQ-06-C4-C2 — `vtk-kernel.editor-auto-approval` is now an
		// EXPLICIT MANDATORY cohort member. Its historical non-gating
		// conservation-control label is suppressed for a mandatory member so the
		// report-only row can never read as an exemption from the required check:
		// its absence/refusal fails the cohort exactly like every other member.
		conservationControl: s.subjectId === CI_CONSERVATION_CONTROL_SUBJECT_ID && !mandatory.has(s.subjectId),
	}));
}

/** Detect a shallow (incomplete) git history: it can never promote to CURRENT. */
export function detectShallowHistory(repoRoot: string): boolean {
	const r = spawnSync("git", ["rev-parse", "--is-shallow-repository"], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 15_000,
	});
	return (r.stdout ?? "").trim() === "true";
}

/**
 * A disposable invocation-scoped write sink for candidate evidence. It redirects
 * every candidate write (receipt + accepted-index delta) into a physical
 * staging directory — the TRACKED accepted-receipts.index.json is NEVER written,
 * and no sealed historical ACT evidence root is touched. Only internal
 * basenames are used, and every physical path is confined inside the staging
 * root (no path escapes / no ambiguous destinations).
 */
export interface CiCandidateSink {
	readonly writeFile: (path: string, contents: string) => void;
	readonly readFileIfExists: (path: string) => string | null;
	readonly stagedFiles: () => readonly string[];
	readonly candidateIndexPhysicalPath: string;
}

export function createCiCandidateSink(stagingDir: string): CiCandidateSink {
	const root = resolve(stagingDir);
	const writes: string[] = [];
	const physicalFor = (repoRelative: string): string | null => {
		const name =
			repoRelative === ACCEPTED_RECEIPT_INDEX_PATH
				? "accepted-receipts.index.candidate.json"
				: basename(repoRelative);
		if (name.length === 0) return null;
		const phys = resolve(root, name);
		if (phys !== root && !phys.startsWith(`${root}${sep}`)) return null;
		return phys;
	};
	return {
		candidateIndexPhysicalPath: join(root, "accepted-receipts.index.candidate.json"),
		writeFile: (repoRelative: string, contents: string): void => {
			const phys = physicalFor(repoRelative);
			if (phys === null) throw new Error(`candidate sink refused escaping destination: ${repoRelative}`);
			mkdirSync(dirname(phys), { recursive: true });
			writeFileSync(phys, contents, "utf8");
			if (!writes.includes(phys)) writes.push(phys);
		},
		readFileIfExists: (repoRelative: string): string | null => {
			const phys = physicalFor(repoRelative);
			if (phys === null) return null;
			try {
				return existsSync(phys) ? readFileSync(phys, "utf8") : null;
			} catch {
				return null;
			}
		},
		stagedFiles: () => [...writes],
	};
}

export interface CiCandidatePrepResult {
	readonly candidate: CiCandidateOutcome;
	readonly stage: CiStage;
	readonly exit: number;
}

export interface CiCliIo {
	readonly stdout?: (s: string) => void;
	readonly repoRoot?: string;
	readonly snapshot?: Snapshot;
	readonly registrations?: readonly Registration[];
	readonly runner?: QualificationRunner;
	readonly environment?: EnvironmentPreflight;
	readonly clock?: () => string;
	readonly driftProbe?: () => DriftProbeResult;
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
	readonly candidateOutDir?: string;
	readonly shallow?: boolean;
	/** CQ-06 — injectable evidence-only change observation (controls). */
	readonly evidenceOnly?: EvidenceOnlyCommitObservation;
	/** CQ-06 — injectable publication git port + commit snapshots (controls). */
	readonly gitPort?: CiPublicationGitPort;
	readonly snapshotForCommit?: (commit: string) => Snapshot | null;
	/** CQ-06 — trusted publication environment override (controls). */
	readonly environment_vars?: Readonly<Record<string, string | undefined>>;
	/** CQ-06 — injectable raw phase evidence reader (repo-relative path). */
	readonly rawEvidenceSource?: (path: string) => string | null;
}

interface ParsedCiArgs {
	ref: string;
	mode: CiMode;
	out: string | null;
	human: boolean;
	candidateOut: string | null;
	subject: string | null;
	candidateDir: string | null;
	branch: string;
	error: string | null;
}

function parseCiArgs(argv: readonly string[]): ParsedCiArgs {
	const out: ParsedCiArgs = {
		ref: "HEAD",
		mode: "check",
		out: null,
		human: false,
		candidateOut: null,
		subject: null,
		candidateDir: null,
		branch: CI_PUBLICATION_BRANCH,
		error: null,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--ref") out.ref = argv[++i] ?? "";
		else if (a === "--mode") {
			const v = argv[++i] ?? "";
			if (v !== "check" && v !== "prepare-candidate" && v !== "publish-candidate") {
				return { ...out, error: `--mode must be check|prepare-candidate|publish-candidate (got ${JSON.stringify(v)})` };
			}
			out.mode = v;
		} else if (a === "--out") out.out = argv[++i] ?? null;
		else if (a === "--human") out.human = true;
		else if (a === "--candidate-out") out.candidateOut = argv[++i] ?? null;
		else if (a === "--subject") out.subject = argv[++i] ?? null;
		else if (a === "--candidate-dir") out.candidateDir = argv[++i] ?? null;
		else if (a === "--branch") out.branch = argv[++i] ?? "";
		else return { ...out, error: `unknown argument: ${a}` };
	}
	return out;
}

function reasonCodeList(reasons: readonly TypedReason[]): string[] {
	return [...new Set(reasons.map((r) => r.code))];
}

function emitOutcome(
	outcome: CiOutcome,
	write: (s: string) => void,
	parsed: ParsedCiArgs,
): void {
	const json = `${JSON.stringify(outcome, null, 2)}\n`;
	if (parsed.out !== null) {
		try {
			writeFileSync(parsed.out, json, "utf8");
		} catch {
			/* best-effort artifact; stdout still carries the outcome */
		}
	}
	if (parsed.human) write(`${formatCiHuman(outcome)}\n`);
	else write(json);
}

function invalidOutcome(parsed: ParsedCiArgs): CiOutcome {
	return {
		schema: CI_OUTCOME_SCHEMA,
		policyVersion: CI_POLICY_VERSION,
		mode: parsed.mode,
		ref: parsed.ref,
		evaluatedCommit: null,
		evaluatedTree: null,
		shallow: false,
		mandatory: {
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			resolved: false,
			reasons: [],
		},
		freshness: { verdict: "FAIL", applicability: null, observedScope: null, reasons: [] },
		reportOnly: [],
		candidate: null,
		stage: "INVALID_ARGUMENTS",
		exit: SELECTIVE_EXIT_INVALID_ARGUMENTS,
		reasonCodes: ["CI_INVALID_ARGUMENTS"],
		committedAcceptance: false,
	};
}

/**
 * The CI decision CLI. Read-only `check` is the default; `prepare-candidate`
 * is the opt-in bounded single-subject path (trusted context only, one attempt,
 * no retry). Always emits the versioned structured outcome on stdout (and to
 * `--out` when given). Exit codes reuse the incumbent CLI vocabulary:
 *   0  REUSE_CURRENT / CANDIDATE_PREPARED (preparation success, NOT CURRENT)
 *   1  FAILED (required freshness check FAIL, or candidate run failed)
 *   2  INVALID_ARGUMENTS
 *   3  BLOCKED (unresolved ref / unresolved mandatory policy / not eligible)
 */
export function runCiCli(argv: readonly string[], io: CiCliIo = {}): number {
	const write = io.stdout ?? ((s: string) => process.stdout.write(s));
	const parsed = parseCiArgs(argv);
	const emit = (outcome: CiOutcome): void => emitOutcome(outcome, write, parsed);

	if (parsed.error !== null) {
		const out = invalidOutcome(parsed);
		emit(out);
		return out.exit;
	}

	const repoRoot = io.repoRoot ?? process.cwd();
	const snapshot = io.snapshot ?? new GitSnapshot(repoRoot, parsed.ref);
	if (snapshot.commit === null || snapshot.tree === null) {
		const out: CiOutcome = {
			...invalidOutcome(parsed),
			evaluatedCommit: snapshot.commit,
			evaluatedTree: snapshot.tree,
			mandatory: {
				subjectId: CI_MANDATORY_SUBJECT_ID,
				scope: CI_MANDATORY_QUALIFICATION_SCOPE,
				resolved: false,
				reasons: [{ code: "CI_REF_UNRESOLVED", detail: parsed.ref }],
			},
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasonCodes: ["CI_REF_UNRESOLVED"],
		};
		emit(out);
		return out.exit;
	}

	const registrations = io.registrations ?? buildRegistrations();
	if (parsed.mode === "publish-candidate") {
		return runPublishCandidate({ parsed, io, repoRoot, registrations, write });
	}
	if (parsed.subject !== null) {
		const report = evaluateStatus(snapshot, {
			observer: SUPPRESSED_OBSERVER,
			registrations: io.registrations,
		});
		return runEnrolledCli({ parsed, io, repoRoot, snapshot, registrations, report, write, emit });
	}
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: io.registrations,
	});
	const resolution = resolveMandatoryPolicy(registrations);
	const shallow = io.shallow ?? detectShallowHistory(repoRoot);
	const reportOnly = buildReportOnlyRoster(report, registrations);

	// The ACTUAL required check (`--mode check`, no selector) enforces the frozen
	// two-family mandatory cohort aggregate (guard is load-bearing). The legacy
	// renewal-only singleton projection below is preserved but is NO LONGER the
	// required-check verdict.
	if (parsed.mode === "check") {
		return runMandatoryCohortCheck({ parsed, snapshot, registrations, report, shallow, reportOnly, emit });
	}

	const freshness = evaluateCiFreshness({ report, resolution, shallow });
	const baseReasonCodes = [...new Set([...resolution.reasons, ...freshness.reasons].map((r) => r.code))];
	if (freshness.verdict === "PASS") {
		const pass = freshness.verdict === "PASS";
		const stage: CiStage = !resolution.ok ? "BLOCKED" : pass ? "REUSE_CURRENT" : "FAILED";
		const exit = !resolution.ok
			? SELECTIVE_EXIT_BLOCKED
			: pass
				? SELECTIVE_EXIT_OK
				: SELECTIVE_EXIT_QUALIFICATION_FAILURE;
		const out: CiOutcome = {
			schema: CI_OUTCOME_SCHEMA,
			policyVersion: CI_POLICY_VERSION,
			mode: parsed.mode,
			ref: parsed.ref,
			evaluatedCommit: snapshot.commit,
			evaluatedTree: snapshot.tree,
			shallow,
			mandatory: {
				subjectId: CI_MANDATORY_SUBJECT_ID,
				scope: CI_MANDATORY_QUALIFICATION_SCOPE,
				resolved: resolution.ok,
				reasons: resolution.reasons,
			},
			freshness,
			reportOnly,
			candidate: null,
			stage,
			exit,
			reasonCodes: baseReasonCodes,
			committedAcceptance: false,
		};
		emit(out);
		return out.exit;
	}
	return runPrepareCandidate({ parsed, io, repoRoot, snapshot, registrations, report, resolution, shallow, freshness, reportOnly, baseReasonCodes, emit });
}

/**
 * CQ-06 C2-C2-C3 — REQUIRED two-family mandatory cohort check (`--mode check`,
 * no `--subject`). Read-only: it never invokes a runner, prepares a candidate,
 * publishes or mutates the accepted index. The bounded-cohort guard is
 * load-bearing (not diagnostic-only); a fatal census / route / required-input /
 * phase condition fails closed, while classified out-of-cohort pending census
 * gaps are reported truthfully without failing the bounded cohort.
 */
function runMandatoryCohortCheck(input: {
	readonly parsed: ParsedCiArgs;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly report: StatusReport;
	readonly shallow: boolean;
	readonly reportOnly: readonly CiReportOnlyRow[];
	readonly emit: (outcome: CiOutcome) => void;
}): number {
	const { parsed, snapshot, registrations, report, shallow, reportOnly, emit } = input;
	const cohortPolicy = resolveMandatoryCohortPolicy(registrations);
	const guard = evaluateCohortCoverage(
		{ snapshot, registrations },
		CI_MANDATORY_COHORT_POLICY.map((m) => ({ subjectId: m.subjectId, declaredScope: m.scope })),
	);
	const { verdict, cohort } = evaluateCiMandatoryCohort({ report, cohort: cohortPolicy, guard, shallow });
	const pass = verdict.verdict === "PASS";
	const stage: CiStage = !cohortPolicy.ok ? "BLOCKED" : pass ? "REUSE_CURRENT" : "FAILED";
	const exit = !cohortPolicy.ok
		? SELECTIVE_EXIT_BLOCKED
		: pass
			? SELECTIVE_EXIT_OK
			: SELECTIVE_EXIT_QUALIFICATION_FAILURE;
	const legacyRenewal = resolveMandatoryPolicy(registrations);
	const out: CiOutcome = {
		schema: CI_OUTCOME_SCHEMA,
		policyVersion: CI_POLICY_VERSION,
		mode: parsed.mode,
		ref: parsed.ref,
		evaluatedCommit: snapshot.commit,
		evaluatedTree: snapshot.tree,
		shallow,
		mandatory: {
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			resolved: legacyRenewal.ok,
			reasons: legacyRenewal.reasons,
		},
		freshness: verdict,
		reportOnly,
		candidate: null,
		stage,
		exit,
		reasonCodes: [...new Set(verdict.reasons.map((r) => r.code))],
		committedAcceptance: false,
		cohort,
	};
	emit(out);
	return out.exit;
}

function runPrepareCandidate(input: {
	readonly parsed: ParsedCiArgs;
	readonly io: CiCliIo;
	readonly repoRoot: string;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly report: StatusReport;
	readonly resolution: MandatoryPolicyResolution;
	readonly shallow: boolean;
	readonly freshness: CiFreshnessVerdict;
	readonly reportOnly: readonly CiReportOnlyRow[];
	readonly baseReasonCodes: readonly string[];
	readonly emit: (outcome: CiOutcome) => void;
}): number {
	const { parsed, io, repoRoot, snapshot, registrations, report, resolution, shallow, freshness, reportOnly, baseReasonCodes, emit } = input;
	const commit = snapshot.commit as string;
	const tree = snapshot.tree as string;
	if (shallow) {
		// A shallow / incomplete history cannot establish provenance: refuse to
		// execute any qualification attempt (fail closed, zero invocations).
		const out: CiOutcome = {
			schema: CI_OUTCOME_SCHEMA,
			policyVersion: CI_POLICY_VERSION,
			mode: parsed.mode,
			ref: parsed.ref,
			evaluatedCommit: commit,
			evaluatedTree: tree,
			shallow,
			mandatory: {
				subjectId: CI_MANDATORY_SUBJECT_ID,
				scope: CI_MANDATORY_QUALIFICATION_SCOPE,
				resolved: resolution.ok,
				reasons: resolution.reasons,
			},
			freshness,
			reportOnly,
			candidate: {
				stage: "BLOCKED",
				invokedCount: 0,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons: [{ code: "CI_SHALLOW_HISTORY_INCOMPLETE", detail: "shallow git history refused" }],
				stagedFiles: [],
			},
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasonCodes: [...new Set([...baseReasonCodes, "CI_SHALLOW_HISTORY_INCOMPLETE"])],
			committedAcceptance: false,
		};
		emit(out);
		return out.exit;
	}
	const runIdentity = deriveCiRunIdentity({ env: process.env, commit, tree });
	const environment = io.environment ?? preflightPinnedEnvironment(repoRoot);
	const runner = io.runner ?? spawnQualificationRunner({ repoRoot });
	const outDir = io.candidateOutDir ?? parsed.candidateOut ?? mkdtempSync(join(tmpdir(), "cq04-ci-"));
	const prep = prepareCiCandidate({
		report,
		snapshot,
		registrations,
		runIdentity,
		candidateOutDir: outDir,
		environment,
		runner,
		clock: io.clock ?? (() => new Date().toISOString()),
		driftProbe: io.driftProbe ?? (() => gitDriftProbe(repoRoot, commit, tree)),
		postRunContextProbe:
			io.postRunContextProbe ??
			((recorded, required) => gitContextConservationProbe(repoRoot, snapshot, required, recorded)),
		indexCustodyProbe: io.indexCustodyProbe ?? (() => gitAcceptedIndexCustodyProbe(repoRoot, snapshot)),
	});
	const out: CiOutcome = {
		schema: CI_OUTCOME_SCHEMA,
		policyVersion: CI_POLICY_VERSION,
		mode: parsed.mode,
		ref: parsed.ref,
		evaluatedCommit: commit,
		evaluatedTree: tree,
		shallow,
		mandatory: {
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			resolved: resolution.ok,
			reasons: resolution.reasons,
		},
		freshness,
		reportOnly,
		candidate: prep.candidate,
		stage: prep.stage,
		exit: prep.exit,
		reasonCodes: [...new Set([...baseReasonCodes, ...prep.candidate.reasons.map((r) => r.code)])],
		committedAcceptance: false,
	};
	emit(out);
	return prep.exit;
}

/** Human job summary derived from the SAME observation records (no new decision). */
export function formatCiHuman(outcome: CiOutcome): string {
	const lines: string[] = [];
	lines.push(`CQ-04 CI qualification (${outcome.schema}) policy=${outcome.policyVersion} mode=${outcome.mode}`);
	lines.push(`ref=${outcome.ref} commit=${outcome.evaluatedCommit ?? "unresolved"} tree=${outcome.evaluatedTree ?? "unresolved"}`);
	lines.push(
		`required=${outcome.mandatory.subjectId} scope=${outcome.mandatory.scope} freshness=${outcome.freshness.verdict} stage=${outcome.stage} exit=${outcome.exit}`,
	);
	if (outcome.cohort !== undefined) {
		const c = outcome.cohort;
		lines.push(
			`cohort policy=${c.policyVersion} members=${c.members.length}/${c.denominator} resolved=${c.resolved} guard=${c.guard.ok ? "PASS" : "FAIL"} fullCensus=${c.guard.fullCensusOk ? "GREEN" : "RED"} pending=${c.guard.pendingOutOfCohortTypes.join(",") || "none"}`,
		);
		for (const m of c.members) {
			lines.push(
				`  * ${m.subjectId} scope=${m.scope} resolved=${m.resolved} status=${m.status ?? "MISSING"} acceptance=${m.acceptanceId ?? "none"}${m.reasons.length > 0 ? ` reasons=${m.reasons.map((r) => r.code).join(",")}` : ""}`,
			);
		}
		lines.push(`cohort proofInvocations=${c.proofInvocations} publicationCount=${c.publicationCount}`);
	}
	if (outcome.candidate !== null) {
		lines.push(
			`candidate stage=${outcome.candidate.stage} invoked=${outcome.candidate.invokedCount} accepted=${outcome.candidate.candidateAccepted} committedAcceptance=false`,
		);
	}
	lines.push(`report-only subjects=${outcome.reportOnly.length}`);
	for (const r of outcome.reportOnly) {
		lines.push(
			`  - ${r.subjectId}: ${r.applicability}${r.supported ? "" : " (unsupported)"}${r.conservationControl ? " (conservation-control)" : ""}`,
		);
	}
	return lines.join("\n");
}

if (typeof import.meta !== "undefined" && (import.meta as { main?: boolean }).main === true) {
	process.exit(runCiCli(process.argv.slice(2)));
}

// ---------------------------------------------------------------------------
// CQ-06 — enrolled unattended automation CLI seams
// ---------------------------------------------------------------------------

function emitJson(value: unknown, write: (s: string) => void, outPath: string | null): void {
	const json = `${JSON.stringify(value, null, 2)}\n`;
	if (outPath !== null) {
		try {
			writeFileSync(outPath, json, "utf8");
		} catch {
			/* best-effort artifact; stdout still carries the outcome */
		}
	}
	write(json);
}

/** CQ-06 — observed-vs-action verdict for an ENROLLED subject (check mode). */
function enrolledVerdict(input: {
	readonly resolution: { readonly ok: boolean; readonly scope: string; readonly reasons: readonly TypedReason[] };
	readonly observedApplicability: string | null;
	readonly observedScope: string | null;
	readonly reasons: readonly TypedReason[];
}): CiFreshnessVerdict {
	const reasons: TypedReason[] = [...input.resolution.reasons, ...input.reasons];
	if (!input.resolution.ok) {
		return { verdict: "FAIL", applicability: input.observedApplicability, observedScope: input.observedScope, reasons };
	}
	if (input.observedApplicability !== "CURRENT") {
		reasons.push({
			code: "CI_ENROLLED_NOT_CURRENT",
			detail: `${input.resolution.scope}:${String(input.observedApplicability)}`,
		});
	}
	if (input.observedScope !== input.resolution.scope) {
		reasons.push({
			code: "CI_ENROLLED_SCOPE_MISMATCH",
			detail: `${String(input.observedScope)}!=${input.resolution.scope}`,
		});
	}
	const pass = reasons.length === 0;
	return {
		verdict: pass ? "PASS" : "FAIL",
		applicability: input.observedApplicability,
		observedScope: input.observedScope,
		reasons: pass ? [] : reasons,
	};
}

/** CQ-06 — read a repo-relative file only when confined inside the run root. */
function readConfinedRepoFile(repoRoot: string, repoRelative: string, runRoot: string): string | null {
	const normalized = repoRelative.replace(/^\.\//, "");
	if (!normalized.startsWith(`${runRoot}/`)) return null;
	const abs = join(repoRoot, normalized);
	try {
		return existsSync(abs) ? readFileSync(abs, "utf8") : null;
	} catch {
		return null;
	}
}

/**
 * CQ-06 — ENROLLED-subject CLI (`--subject <enrolled-id>`). `--mode check` is a
 * read-only freshness observation; `--mode prepare-candidate` drives the ONE
 * bounded registered selective invocation when the deterministic action table
 * says RUN_SELECTIVE_CANDIDATE. Everything else is a typed non-success.
 */
function runEnrolledCli(input: {
	readonly parsed: ParsedCiArgs;
	readonly io: CiCliIo;
	readonly repoRoot: string;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly report: StatusReport;
	readonly write: (s: string) => void;
	readonly emit: (outcome: CiOutcome) => void;
}): number {
	const { parsed, io, repoRoot, snapshot, registrations, report, emit } = input;
	const subjectId = parsed.subject as string;
	const enrolled = enrolledScopeFor(subjectId);
	const resolution = resolveEnrolledScope(subjectId, registrations, supportedRouteRoster(registrations));
	const commit = snapshot.commit as string;
	const tree = snapshot.tree as string;
	const shallow = io.shallow ?? detectShallowHistory(repoRoot);
	const evidenceOnly = io.evidenceOnly ?? detectEvidenceOnlyCommit(repoRoot, commit);
	const reportOnly = buildReportOnlyRoster(report, registrations);
	const bindingKind = resolution.registration?.binding?.kind ?? null;
	const environment: EnvironmentPreflight =
		io.environment ??
		(bindingKind === "canonical-compiled-artifact"
			? preflightCanonicalEnvironment(repoRoot)
			: preflightPinnedEnvironment(repoRoot));
	const plan = buildSelectivePlan(report, {
		selected: [subjectId],
		execute: true,
		limit: 1,
		environment,
		registrations,
	});
	const entry = plan.entries.find((e) => e.subjectId === subjectId) ?? null;
	const decision = decideUnattendedAction(entry);
	const reasons: TypedReason[] = [...resolution.reasons, ...decision.reasons];
	let action = decision.action;
	if (!resolution.ok) {
		action = "TYPED_NON_SUCCESS";
	}
	if (shallow && action === "RUN_SELECTIVE_CANDIDATE") {
		action = "TYPED_NON_SUCCESS";
		reasons.push({ code: "CI_SHALLOW_HISTORY_INCOMPLETE", detail: "shallow git history refused" });
	}
	if (evidenceOnly.evidenceOnly && action === "RUN_SELECTIVE_CANDIDATE") {
		// Loop prevention: a receipt-only publication commit never launches a new
		// qualification attempt; it is reported truthfully instead.
		action = "TYPED_NON_SUCCESS";
		reasons.push({ code: "CI_EVIDENCE_ONLY_COMMIT_SKIPPED", detail: subjectId });
	}
	const observed = report.subjects.find((s) => s.subjectId === subjectId);
	const observedApplicability = observed?.applicability.status ?? null;
	const observedScope = observed?.applicability.scope ?? null;
	const enrolledOutcome: CiEnrolledOutcome = {
		subjectId,
		qualificationScope: enrolled?.qualificationScope ?? resolution.scope,
		resolved: resolution.ok,
		observedApplicability,
		observedScope,
		action,
		reasons,
		evidenceOnlyCommit: evidenceOnly.evidenceOnly,
		manifestPath: null,
		receiptPath: null,
		changeSetPaths: [],
	};
	const reasonCodes = [...new Set(reasons.map((r) => r.code))];
	const mandatoryPolicy = resolveMandatoryPolicy(registrations);
	const mandatory = {
		subjectId: CI_MANDATORY_SUBJECT_ID,
		scope: CI_MANDATORY_QUALIFICATION_SCOPE,
		resolved: mandatoryPolicy.ok,
		reasons: mandatoryPolicy.reasons,
	};

	if (parsed.mode === "check") {
		const verdict = enrolledVerdict({
			resolution,
			observedApplicability,
			observedScope,
			reasons,
		});
		const pass = verdict.verdict === "PASS";
		const stage: CiStage = !resolution.ok ? "BLOCKED" : pass ? "REUSE_CURRENT" : "FAILED";
		const exit = !resolution.ok
			? SELECTIVE_EXIT_BLOCKED
			: pass
				? SELECTIVE_EXIT_OK
				: SELECTIVE_EXIT_QUALIFICATION_FAILURE;
		emit({
			schema: CI_OUTCOME_SCHEMA,
			policyVersion: CI_POLICY_VERSION,
			mode: parsed.mode,
			ref: parsed.ref,
			evaluatedCommit: commit,
			evaluatedTree: tree,
			shallow,
			mandatory,
			freshness: verdict,
			reportOnly,
			candidate: null,
			stage,
			exit,
			reasonCodes: [...new Set([...reasonCodes, ...verdict.reasons.map((r) => r.code)])],
			committedAcceptance: false,
			enrolled: enrolledOutcome,
		});
		return exit;
	}
	return runEnrolledPrepare({ parsed, io, repoRoot, snapshot, registrations, report, environment, runIdentityInput: { env: io.environment_vars ?? process.env, commit, tree }, subjectId, enrolledOutcome, observedApplicability, observedScope, reasons, reasonCodes, mandatory, reportOnly, action, emit });
}

/** CQ-06 — prepare-candidate branch for an ENROLLED subject (one invocation max). */
function runEnrolledPrepare(input: {
	readonly parsed: ParsedCiArgs;
	readonly io: CiCliIo;
	readonly repoRoot: string;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly report: StatusReport;
	readonly environment: EnvironmentPreflight;
	readonly runIdentityInput: { readonly env: Readonly<Record<string, string | undefined>>; readonly commit: string; readonly tree: string };
	readonly subjectId: string;
	readonly enrolledOutcome: CiEnrolledOutcome;
	readonly observedApplicability: string | null;
	readonly observedScope: string | null;
	readonly reasons: readonly TypedReason[];
	readonly reasonCodes: readonly string[];
	readonly mandatory: CiOutcome["mandatory"];
	readonly reportOnly: readonly CiReportOnlyRow[];
	readonly action: CiEnrolledOutcome["action"];
	readonly emit: (outcome: CiOutcome) => void;
}): number {
	const { parsed, io, repoRoot, snapshot, registrations, report, subjectId, enrolledOutcome, emit } = input;
	const base = {
		schema: CI_OUTCOME_SCHEMA,
		policyVersion: CI_POLICY_VERSION,
		mode: parsed.mode,
		ref: parsed.ref,
		evaluatedCommit: input.runIdentityInput.commit,
		evaluatedTree: input.runIdentityInput.tree,
		shallow: false,
		mandatory: input.mandatory,
		freshness: {
			verdict: "FAIL" as const,
			applicability: input.observedApplicability,
			observedScope: input.observedScope,
			reasons: input.reasons,
		},
		reportOnly: input.reportOnly,
		committedAcceptance: false as const,
	};
	if (input.action !== "RUN_SELECTIVE_CANDIDATE") {
		const isReuse = input.action === "REUSE_CURRENT";
		emit({
			...base,
			candidate: null,
			stage: isReuse ? "REUSE_CURRENT" : "BLOCKED",
			exit: isReuse ? SELECTIVE_EXIT_OK : SELECTIVE_EXIT_BLOCKED,
			reasonCodes: input.reasonCodes,
			enrolled: enrolledOutcome,
		});
		return isReuse ? SELECTIVE_EXIT_OK : SELECTIVE_EXIT_BLOCKED;
	}
	const runIdentity = deriveCiRunIdentity(input.runIdentityInput);
	const runRoot = ciRunEvidenceRoot(runIdentity);
	if (runRoot === null) {
		emit({
			...base,
			candidate: null,
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasonCodes: [...new Set([...input.reasonCodes, "CI_RUN_IDENTITY_INVALID"])],
			enrolled: {
				...enrolledOutcome,
				action: "TYPED_NON_SUCCESS",
				reasons: [...input.reasons, { code: "CI_RUN_IDENTITY_INVALID" }],
			},
		});
		return SELECTIVE_EXIT_BLOCKED;
	}
	const outDir = io.candidateOutDir ?? parsed.candidateOut ?? mkdtempSync(join(tmpdir(), "cq06-ci-"));
	const runner = io.runner ?? spawnQualificationRunner({ repoRoot, env: { CANONICAL_EVIDENCE_DIR: runRoot } });
	const prep = prepareCiCandidate({
		report,
		snapshot,
		registrations,
		runIdentity,
		candidateOutDir: outDir,
		environment: input.environment,
		runner,
		clock: io.clock ?? (() => new Date().toISOString()),
		driftProbe: io.driftProbe ?? (() => gitDriftProbe(repoRoot, input.runIdentityInput.commit, input.runIdentityInput.tree)),
		postRunContextProbe:
			io.postRunContextProbe ??
			((recorded, required) => gitContextConservationProbe(repoRoot, snapshot, required, recorded)),
		indexCustodyProbe: io.indexCustodyProbe ?? (() => gitAcceptedIndexCustodyProbe(repoRoot, snapshot)),
		subjectId,
		evidenceRoot: runRoot,
		rawEvidenceSource: io.rawEvidenceSource ?? ((p) => readConfinedRepoFile(repoRoot, p, runRoot)),
	});
	const finalReasons = [...input.reasons, ...prep.candidate.reasons];
	emit({
		...base,
		freshness: {
			verdict: "FAIL",
			applicability: input.observedApplicability,
			observedScope: input.observedScope,
			reasons: finalReasons,
		},
		candidate: prep.candidate,
		stage: prep.stage,
		exit: prep.exit,
		reasonCodes: [...new Set(finalReasons.map((r) => r.code))],
		enrolled: {
			...enrolledOutcome,
			action: prep.stage === "CANDIDATE_PREPARED" ? "PUBLICATION_FOLLOWS" : "TYPED_NON_SUCCESS",
			manifestPath: prep.candidate.manifestPath ?? null,
			receiptPath: prep.candidate.receiptPath ?? null,
			changeSetPaths: prep.candidate.changeSetPaths ?? [],
		},
	});
	return prep.exit;
}




/** CQ-06 — trusted publication CLI (`--mode publish-candidate --candidate-dir`). */
function runPublishCandidate(input: {
	readonly parsed: ParsedCiArgs;
	readonly io: CiCliIo;
	readonly repoRoot: string;
	readonly registrations: readonly Registration[];
	readonly write: (s: string) => void;
}): number {
	const { parsed, io, repoRoot, registrations, write } = input;
	const emitPub = (o: CiPublicationOutcome): number => {
		emitJson(o, write, parsed.out);
		return o.exit;
	};
	if (parsed.candidateDir === null) {
		return emitPub(
			ciPublicationRefusal({
				stage: "INVALID_ARGUMENTS",
				exit: SELECTIVE_EXIT_INVALID_ARGUMENTS,
				reasons: [{ code: "CI_PUBLICATION_CANDIDATE_DIR_REQUIRED" }],
			}),
		);
	}
	const manifestPath = join(parsed.candidateDir, CI_CANDIDATE_MANIFEST_FILE);
	if (!existsSync(manifestPath)) {
		return emitPub(
			ciPublicationRefusal({
				stage: "CANDIDATE_REFUSED",
				reasons: [{ code: "CI_MANIFEST_MISSING", detail: manifestPath }],
			}),
		);
	}
	const manifestText = readFileSync(manifestPath, "utf8");
	const parsedManifest = parseCiCandidateManifest(manifestText);
	if (!parsedManifest.ok || parsedManifest.manifest === null) {
		return emitPub(ciPublicationRefusal({ stage: "CANDIDATE_REFUSED", reasons: parsedManifest.reasons }));
	}
	const m = parsedManifest.manifest;
	const readCandidateFile = (repoRelative: string): string | null => {
		const phys = join(parsed.candidateDir as string, basename(repoRelative));
		try {
			return existsSync(phys) ? readFileSync(phys, "utf8") : null;
		} catch {
			return null;
		}
	};
	const receiptText = readCandidateFile(m.receiptPath);
	if (receiptText === null) {
		return emitPub(
			ciPublicationRefusal({
				subjectId: m.subjectId,
				stage: "CANDIDATE_REFUSED",
				reasons: [{ code: "CI_PUBLICATION_RECEIPT_MISSING", detail: m.receiptPath }],
			}),
		);
	}
	const candidateIndexText = readCandidateFile(CI_CANDIDATE_INDEX_FILE);
	if (candidateIndexText === null) {
		return emitPub(
			ciPublicationRefusal({
				subjectId: m.subjectId,
				stage: "CANDIDATE_REFUSED",
				reasons: [{ code: "CI_PUBLICATION_INDEX_MISSING", detail: CI_CANDIDATE_INDEX_FILE }],
			}),
		);
	}
	const evidenceTexts: Record<string, string> = {};
	for (const e of m.evidenceFiles) {
		const text = readCandidateFile(e.path);
		if (text !== null) evidenceTexts[e.path] = text;
	}
	const git = io.gitPort ?? createGitPublicationPort(repoRoot);
	const snapshotFor =
		io.snapshotForCommit ?? ((commit: string): Snapshot | null => new GitSnapshot(repoRoot, commit));
	const outcome = publishCiCandidate({
		manifestText,
		receiptText,
		candidateIndexText,
		evidenceTexts,
		environment: io.environment_vars ?? process.env,
		registrations,
		git,
		snapshotFor,
		branch: parsed.branch,
	});
	return emitPub(outcome);
}

/** Classify a completed candidate run into the CI candidate stage vocabulary. */
/**
 * CQ-06 — build the candidate manifest from the ACTUAL prepared candidate bytes.
 * Returns null when the manifest cannot be established (no successor, no run,
 * candidate index absent, or an evidence file that the manifest cannot bind):
 * a candidate without a complete manifest can never be published.
 */
function buildCandidateManifest(input: {
	readonly subjectId: string;
	readonly snapshot: Snapshot;
	readonly registration: Registration | null;
	readonly runIdentity: CiRunIdentity;
	readonly outcome: SubjectRunOutcome;
	readonly sink: CiCandidateSink;
}): CiCandidateManifest | null {
	const { outcome, sink, runIdentity, subjectId } = input;
	const commit = input.snapshot.commit;
	const tree = input.snapshot.tree;
	if (commit === null || tree === null) return null;
	if (outcome.successor === null || outcome.run === null || outcome.run.receiptText === null) return null;
	const receiptText = outcome.run.receiptText;
	const candidateIndexText = sink.readFileIfExists(ACCEPTED_RECEIPT_INDEX_PATH);
	if (candidateIndexText === null) return null;
	const evidenceFiles: CiCandidateEvidenceFile[] = [];
	if (input.registration?.binding?.kind === "canonical-compiled-artifact") {
		let rawArtifacts: unknown;
		try {
			const parsedReceipt = JSON.parse(receiptText) as {
				evidence?: { rawArtifacts?: unknown };
			};
			rawArtifacts = parsedReceipt.evidence?.rawArtifacts;
		} catch {
			return null;
		}
		if (Array.isArray(rawArtifacts)) {
			for (const raw of rawArtifacts) {
				const p = (raw as { path?: unknown } | null)?.path;
				if (typeof p !== "string") return null;
				const text = sink.readFileIfExists(p);
				if (text === null) return null;
				evidenceFiles.push({
					path: p,
					sha256: sha256Hex(text),
					byteSize: Buffer.byteLength(text, "utf8"),
				});
			}
		}
	}
	return {
		schema: CI_CANDIDATE_MANIFEST_SCHEMA,
		policyVersion: CI_UNATTENDED_POLICY_VERSION,
		subjectId,
		qualificationScope: outcome.successor.qualificationScope,
		executionCommit: commit,
		executionTree: tree,
		runSource: runIdentity.source,
		runId: runIdentity.runId,
		runAttempt: runIdentity.runAttempt,
		acceptanceId: outcome.successor.acceptanceId,
		acceptedByAct: outcome.successor.acceptedByAct,
		receiptPath: outcome.successor.receiptPath,
		receiptSha256: outcome.successor.receiptSha256,
		receiptByteSize: Buffer.byteLength(receiptText, "utf8"),
		candidateIndexSha256: sha256Hex(candidateIndexText),
		evidenceFiles,
	};
}

function classifyCandidate(input: {
	readonly outcome: SubjectRunOutcome | null;
	readonly invoked: number;
	readonly sink: CiCandidateSink;
	readonly runIdentity: CiRunIdentity;
	readonly staged: readonly string[];
	readonly subjectId?: string;
	readonly manifestPath?: string | null;
	readonly changeSetPaths?: readonly string[];
}): CiCandidatePrepResult {
	const { outcome, sink, runIdentity, staged } = input;
	const subjectId = input.subjectId ?? CI_MANDATORY_SUBJECT_ID;
	if (outcome !== null && outcome.acceptance === "ACCEPTED" && outcome.published) {
		return {
			stage: "CANDIDATE_PREPARED",
			exit: SELECTIVE_EXIT_OK,
			candidate: {
				stage: "CANDIDATE_PREPARED",
				invokedCount: input.invoked,
				acceptanceId: outcome.successor?.acceptanceId ?? null,
				acceptedByAct: outcome.successor?.acceptedByAct ?? runIdentity.acceptedByAct,
				receiptPath: outcome.successor?.receiptPath ?? null,
				candidateIndexPath: sink.candidateIndexPhysicalPath,
				evidenceIdentity: outcome.successor?.receiptSha256 ?? null,
				candidateAccepted: true,
				reasons: [{ code: "CI_CANDIDATE_PREPARED_NOT_COMMITTED", detail: subjectId }],
				stagedFiles: staged,
				manifestPath: input.manifestPath ?? null,
				changeSetPaths: input.changeSetPaths ?? [],
			},
		};
	}
	if (outcome === null || !outcome.invoked) {
		return {
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			candidate: {
				stage: "BLOCKED",
				invokedCount: input.invoked,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons: outcome?.acceptanceReasons ?? [{ code: "CI_MANDATORY_OUTCOME_MISSING" }],
				stagedFiles: staged,
			},
		};
	}
	return {
		stage: "FAILED",
		exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
		candidate: {
			stage: "FAILED",
			invokedCount: input.invoked,
			acceptanceId: outcome.successor?.acceptanceId ?? null,
			acceptedByAct: outcome.successor?.acceptedByAct ?? null,
			receiptPath: outcome.successor?.receiptPath ?? null,
			candidateIndexPath: null,
			evidenceIdentity: null,
			candidateAccepted: false,
			reasons: outcome.acceptanceReasons,
			stagedFiles: staged,
		},
	};
}

/**
 * Drive ONE bounded single-subject candidate preparation for the frozen
 * mandatory subject. It reuses the incumbent selective execution seam whole
 * (plan -> one gate invocation -> post-run conservation -> candidate validation
 * by the status authority -> index custody recheck), with CI-owned acceptance
 * ownership and a disposable staging sink. The candidate is NEVER committed
 * acceptance: the tracked repository is untouched and the top-level outcome
 * preserves committedAcceptance=false.
 */
export function prepareCiCandidate(input: {
	readonly report: StatusReport;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly runIdentity: CiRunIdentity;
	readonly candidateOutDir: string;
	readonly environment: EnvironmentPreflight;
	readonly runner: QualificationRunner;
	readonly clock: () => string;
	readonly driftProbe?: () => DriftProbeResult;
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
	/** CQ-06 — the selected subject (defaults to the frozen CQ-04 mandatory one). */
	readonly subjectId?: string;
	/** CQ-06 — invocation-owned evidence root (defaults to the CQ-04 staging root). */
	readonly evidenceRoot?: string;
	/** CQ-06 — read raw phase evidence written by the trusted candidate run. */
	readonly rawEvidenceSource?: (path: string) => string | null;
}): CiCandidatePrepResult {
	const subjectId = input.subjectId ?? CI_MANDATORY_SUBJECT_ID;
	const plan = buildSelectivePlan(input.report, {
		selected: [subjectId],
		execute: true,
		limit: 1,
		environment: input.environment,
		registrations: input.registrations,
	});
	const entry = plan.entries.find((e) => e.subjectId === subjectId) ?? null;

	if (entry !== null && entry.selectionAction === "REUSE") {
		return {
			stage: "REUSE_CURRENT",
			exit: SELECTIVE_EXIT_OK,
			candidate: {
				stage: "REUSE_CURRENT",
				invokedCount: 0,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons: [{ code: "CI_CANDIDATE_REUSE_CURRENT", detail: subjectId }],
				stagedFiles: [],
				manifestPath: null,
				changeSetPaths: [],
			},
		};
	}
	if (entry === null || !entry.willExecute) {
		return {
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			candidate: {
				stage: "BLOCKED",
				invokedCount: 0,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons:
					entry === null
						? [{ code: "CI_MANDATORY_NOT_IN_PLAN", detail: subjectId }]
						: entry.reasons,
				stagedFiles: [],
				manifestPath: null,
				changeSetPaths: [],
			},
		};
	}

	const candidateRoot = input.evidenceRoot ?? `${CI_CANDIDATE_STAGING_ROOT}/${input.runIdentity.token}`;
	const sink = createCiCandidateSink(input.candidateOutDir);
	// Raw phase evidence: read from the run-owned evidence root, mirror the
	// bytes into the disposable candidate directory so the artifact carries them.
	const readRaw = (path: string): string | null => {
		const staged = sink.readFileIfExists(path);
		if (staged !== null) return staged;
		const live = input.rawEvidenceSource ? input.rawEvidenceSource(path) : null;
		if (live !== null) {
			try {
				sink.writeFile(path, live);
			} catch {
				/* mirror failure leaves the candidate invalid, never authoritative */
			}
		}
		return live;
	};
	const deps: ExecuteDeps = {
		snapshot: input.snapshot,
		registrations: input.registrations,
		runner: input.runner,
		clock: input.clock,
		evidenceRoot: candidateRoot,
		acceptedByAct: input.runIdentity.acceptedByAct,
		acceptanceIdPrefix: CI_CANDIDATE_ACCEPTANCE_PREFIX,
		receiptPathFor: (subject: string, evidenceToken: string): string =>
			`${candidateRoot}/${subject}.${evidenceToken}.qualify-receipt.json`,
		driftProbe: input.driftProbe,
		postRunContextProbe: input.postRunContextProbe,
		indexCustodyProbe: input.indexCustodyProbe,
		readFileIfExists: readRaw,
		writeFile: sink.writeFile,
	};
	const result = executeSelectivePlan(plan, deps);
	const outcome = result.outcomes.find((o) => o.subjectId === subjectId) ?? null;
	const registration = input.registrations.find((r) => r.subjectId === subjectId) ?? null;
	let manifestPath: string | null = null;
	let changeSetPaths: readonly string[] = [];
	if (outcome !== null && outcome.successor !== null && outcome.run !== null) {
		const manifest = buildCandidateManifest({
			subjectId,
			snapshot: input.snapshot,
			registration,
			runIdentity: input.runIdentity,
			outcome,
			sink,
		});
		if (manifest !== null) {
			sink.writeFile(CI_CANDIDATE_MANIFEST_FILE, `${JSON.stringify(manifest, null, 2)}\n`);
			manifestPath = join(input.candidateOutDir, CI_CANDIDATE_MANIFEST_FILE);
			changeSetPaths = [
				manifest.receiptPath,
				...manifest.evidenceFiles.map((e) => e.path),
				ACCEPTED_RECEIPT_INDEX_PATH,
			];
		}
	}
	const staged = sink.stagedFiles();
	return classifyCandidate({
		outcome,
		invoked: result.invocationCount,
		sink,
		runIdentity: input.runIdentity,
		staged,
		subjectId,
		manifestPath,
		changeSetPaths,
	});
}

