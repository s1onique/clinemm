/**
 * ACT-CLINEMM-CQ-06-C3-C3-C2 — W1 focused discriminators for the SDT-02
 * composed-proof enrollment (typed adapter, registration, selective route,
 * closure repair, owner/root separation and the receipt tool mapping).
 *
 * These are SYNTHETIC structural controls over the REAL committed snapshot
 * (layered with in-memory fixture overrides) — no proof execution happens here.
 * The genuine selective qualification/accepted CURRENT is W2.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
	computeSdt02ValueImportClosure,
	resolveSdt02CampaignIdentity,
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_EVIDENCE_ROOT,
	SDT02_EXECUTION_OWNER_ACT_ID,
	SDT02_TRANSPORT_EVIDENCE_ROOT,
	SDT02_TRANSPORT_EVIDENCE_ROOT_ENV,
	SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	SDT02_TRANSPORT_EXECUTION_OWNER_ENV,
	sdt02ClosureCompletenessFailures,
} from "../verification/sdt02.composed.campaign.ts";
import {
	resolveSdt02HistoricalRequiredInputPaths,
	resolveSdt02HistoricalRequiredInputSpecs,
	resolveSdt02HistoricalRosterSpecsByExactPaths,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_HISTORICAL_SOURCE_INPUTS_772,
	SDT02_HISTORICAL_SOURCE_INPUTS_773,
} from "../verification/sdt02.composed.roster.ts";
import {
	CI_CONSERVATION_CONTROL_SUBJECT_ID,
	CI_MANDATORY_COHORT_POLICY,
	CI_MANDATORY_COHORT_POLICY_VERSION,
	CI_MANDATORY_QUALIFICATION_SCOPE,
	CI_MANDATORY_SUBJECT_ID,
	resolveMandatoryCohortPolicy,
} from "./ci-qualification.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import {
	composedEvidenceView,
	composedProvenance,
	evaluateStatus,
	FixtureSnapshot,
	GitSnapshot,
	type StatusReport,
	SUPPRESSED_OBSERVER,
} from "./freshness-status.ts";
import { deriveRouteAuthority } from "./proof-coverage.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	buildRegistrations,
	ESPC02_CANONICAL_SCOPE,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	IWAD01_COMPOSED_ENTRYPOINT,
	IWAD01_SUBJECT_ID,
	type Registration,
	SDT02_CANONICAL_SCOPE,
	SDT02_COMPOSED_ENTRYPOINT,
	SDT02_COMPOSED_REQUIRED_INPUTS,
	SDT02_PREDECESSOR_RECEIPT_PATH,
	SDT02_REQUIRED_PHASE_SCOPES,
	SDT02_SUBJECT_ID,
	SDT05_CANONICAL_SCOPE,
	SDT05_SUBJECT_ID,
	VTK03_CLASSIFICATION_CANONICAL_SCOPE,
	VTK03_CLASSIFICATION_SUBJECT_ID,
	VTK03_DECISION_CANONICAL_SCOPE,
	VTK03_DECISION_SUBJECT_ID,
} from "./registrations.ts";
import { parseSdt02ComposedReceipt } from "./sdt02.composed.receipt.ts";
import { SDT05_COMPOSED_BINDING_KIND } from "./sdt05.composed.receipt.ts";
import {
	buildSelectivePlan,
	composedTransportEnvFor,
	type EnvironmentPreflight,
	SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT,
	supportedRouteRoster,
	unsupportedClassReason,
} from "./selective-requalify.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
/** The single evaluated status report over the REAL committed snapshot. */
const report = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

const acceptedIndexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
const acceptedIndexParsed = JSON.parse(acceptedIndexText) as {
	schema: string;
	entries: Array<Record<string, unknown>>;
};

/** The real index with ONLY the named subject rows removed (all others kept). */
function indexTextWithout(remove: readonly string[]): string {
	const kept = acceptedIndexParsed.entries.filter(
		(e) => !remove.includes(String(e.subjectId)),
	);
	return `${JSON.stringify({ schema: acceptedIndexParsed.schema, entries: kept }, null, 2)}\n`;
}

let _unindexedSdt02: StatusReport | null = null;
/**
 * The real committed snapshot with ONLY the SDT-02 acceptance row removed from
 * the test-local index (every other row preserved). This restores the genuine
 * first-candidate / diagnostic-only condition WITHOUT mutating the real index.
 */
function unindexedSdt02Report(): StatusReport {
	if (_unindexedSdt02 === null) {
		_unindexedSdt02 = evaluateStatus(
			new FixtureSnapshot(base, {
				[ACCEPTED_RECEIPT_INDEX_PATH]: {
					replaceText: indexTextWithout([SDT02_SUBJECT_ID]),
				},
			}),
			{ observer: SUPPRESSED_OBSERVER },
		);
	}
	return _unindexedSdt02;
}

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

function sdt02Registration(): Registration {
	const reg = buildRegistrations().find(
		(r) => r.subjectId === SDT02_SUBJECT_ID,
	);
	if (reg === undefined) throw new Error("SDT-02 registration absent");
	return reg;
}

test("SDT02-W1-01 the shared composed roster admits precisely the three composed families and conserves kernel/ESPC/SDT-05 routes", () => {
	const roster = supportedRouteRoster();
	const composed = roster.filter((r) => r.selectorKind === "composed-proof");
	expect(composed.map((r) => r.subjectId).sort()).toEqual(
		[
			ESPC02_SUBJECT_ID,
			SDT05_SUBJECT_ID,
			SDT02_SUBJECT_ID,
			IWAD01_SUBJECT_ID,
		].sort(),
	);
	// Observed incumbent 11 + the IWAD-01 composed family = 12 (no other route drift).
	expect(roster.length).toBe(12);
	// ACT-CLINEMM-IWAD-01-C17: the fourth composed family is registered and routable.
	const iwad = roster.find((r) => r.subjectId === IWAD01_SUBJECT_ID);
	expect(iwad?.selectorKind).toBe("composed-proof");
	expect(iwad?.entrypoint).toBe(IWAD01_COMPOSED_ENTRYPOINT);
	const sdt02 = roster.find((r) => r.subjectId === SDT02_SUBJECT_ID);
	expect(sdt02?.selectorKind).toBe("composed-proof");
	expect(sdt02?.selectorValue).toBe(SDT02_SUBJECT_ID);
	expect(sdt02?.entrypoint).toBe(SDT02_COMPOSED_ENTRYPOINT);
	expect(sdt02?.argv).toEqual([
		"--ref",
		"<resolved-qualifying-head>",
		"--out-dir",
		"<act-invocation-dir>",
	]);
	// Exactly one route per composed subject (no duplicate enrollment).
	expect(roster.filter((r) => r.subjectId === SDT02_SUBJECT_ID).length).toBe(1);
});

test("SDT02-W1-02 the SDT-02 registration is a supported route with a closed typed binding", () => {
	const reg = sdt02Registration();
	expect(unsupportedClassReason(reg)).toBeNull();
	expect(reg.declaredScope).toBe(SDT02_CANONICAL_SCOPE);
	const binding = reg.binding;
	if (binding === null || binding.kind !== SDT02_COMPOSED_BINDING_KIND) {
		throw new Error("unexpected SDT-02 binding kind");
	}
	expect(isComposedProofBindingKind(binding.kind)).toBe(true);
	expect(composedProofClosureMatches(reg, binding)).toBe(true);
	expect(binding.executionOwnerAct).toBe(
		SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	);
	expect(binding.confinedEvidenceRoot).toBe(SDT02_TRANSPORT_EVIDENCE_ROOT);
	// The family dispatch is keyed by the registered discriminator only.
	expect(composedProofFamilyFor(SDT02_COMPOSED_BINDING_KIND)?.subjectId).toBe(
		SDT02_SUBJECT_ID,
	);
	expect(composedProofFamilyFor(ESPC02_COMPOSED_BINDING_KIND)?.subjectId).toBe(
		ESPC02_SUBJECT_ID,
	);
	expect(composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND)?.subjectId).toBe(
		SDT05_SUBJECT_ID,
	);
	expect(composedProofFamilyFor("not-a-composed-family")).toBeNull();
	// ACT-CLINEMM-CTX-01-C3 / C8: the closed set now holds NINE unique registered
	// composed families (ESPC-02, SDT-05, SDT-02, IWAD-01, TWL-TL01, IEBC-01-C9,
	// TDI-01-C3, CTX-01-C2, ALM-05); an unknown kind stays null.
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(9);
	expect(
		COMPOSED_PROOF_FAMILY_ADAPTERS.filter(
			(a) => a.subjectId === "iebc01.c9.composed",
		).length,
	).toBe(1);
	expect(
		COMPOSED_PROOF_FAMILY_ADAPTERS.filter(
			(a) => a.subjectId === IWAD01_SUBJECT_ID,
		).length,
	).toBe(1);
	expect(
		composedProofFamilyFor("iwad01-composed-proof-receipt")?.subjectId,
	).toBe(IWAD01_SUBJECT_ID);
});

test("SDT02-W1-03 the derived route authority projects the SDT-02 family from its imported closure and the closure is complete", () => {
	const authority = deriveRouteAuthority();
	const sdt02 = authority.supported.find(
		(r) => r.subjectId === SDT02_SUBJECT_ID,
	);
	expect(sdt02?.selectorKind).toBe("composed-proof");
	expect(sdt02?.declaredScope).toBe(SDT02_CANONICAL_SCOPE);
	expect([...(sdt02?.requiredPhases ?? [])].sort()).toEqual(
		[...SDT02_REQUIRED_PHASE_SCOPES].sort(),
	);
	expect(sdt02?.proofInputs.length).toBe(SDT02_COMPOSED_REQUIRED_INPUTS.length);
	// REAL closure: complete (0 missing) and no duplicate roster path.
	const rosterPaths = SDT02_COMPOSED_SOURCE_INPUTS.map((s) => s.path);
	expect(new Set(rosterPaths).size).toBe(rosterPaths.length);
	// ACT-CLINEMM-CQ-06-C4-C3-C3 — the conserved historical 772-path roster is
	// the immutable prefix; the current roster is the derived 773 (one genuine
	// transitive value-import closure addition), so the old 772 baseline stays
	// readable while the fresh candidate covers all 773.
	const historicalPaths = SDT02_HISTORICAL_SOURCE_INPUTS_772.map((s) => s.path);
	expect(historicalPaths.length).toBe(772);
	// ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C6 — the current roster grew
	// to 774 with the one genuine task-timing closure member, while the genuinely
	// accepted 773 baseline stays readable under its own conserved derivation.
	const historical773 = SDT02_HISTORICAL_SOURCE_INPUTS_773.map((s) => s.path);
	expect(historical773.length).toBe(773);
	expect(historical773.slice(0, 772)).toEqual(historicalPaths);
	expect(rosterPaths.length).toBe(774);
	expect(rosterPaths.slice(0, 772)).toEqual(historicalPaths);
	expect(rosterPaths.slice(0, 773)).toEqual(historical773);
	expect(rosterPaths.slice(772)).toEqual([
		"apps/vscode/src/sdk/repository-custody-publication.ts",
		"apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts",
	]);
	expect(
		resolveSdt02HistoricalRequiredInputPaths(
			"SDT02_HISTORICAL_SOURCE_INPUTS_772",
		)?.length,
	).toBe(772);
	expect(
		resolveSdt02HistoricalRequiredInputPaths(
			"SDT02_HISTORICAL_SOURCE_INPUTS_773",
		)?.length,
	).toBe(773);
	expect(
		resolveSdt02HistoricalRequiredInputSpecs(
			"SDT02_HISTORICAL_SOURCE_INPUTS_773",
		)?.length,
	).toBe(773);
	expect(resolveSdt02HistoricalRequiredInputPaths("UNKNOWN_ROSTER")).toBeNull();
	// EXACT-match resolution: only the conserved ordered lists resolve. A short,
	// reordered or merely-similar list still refuses closed.
	expect(
		resolveSdt02HistoricalRosterSpecsByExactPaths(historical773)?.length,
	).toBe(773);
	expect(
		resolveSdt02HistoricalRosterSpecsByExactPaths(historicalPaths)?.length,
	).toBe(772);
	expect(
		resolveSdt02HistoricalRosterSpecsByExactPaths(historical773.slice(0, 772))
			?.length,
	).toBe(772);
	expect(
		resolveSdt02HistoricalRosterSpecsByExactPaths([...historical773].reverse()),
	).toBeNull();
	expect(
		resolveSdt02HistoricalRosterSpecsByExactPaths(
			historical773.slice(0, 773).concat("x.ts"),
		),
	).toBeNull();
	expect(resolveSdt02HistoricalRosterSpecsByExactPaths([])).toBeNull();
	expect(sdt02ClosureCompletenessFailures(REPO_ROOT)).toEqual([]);
	const closure = computeSdt02ValueImportClosure(REPO_ROOT);
	expect(closure).toContain(
		"apps/vscode/src/sdk/workspace-read-composition-decision.ts",
	);
	expect(closure).toContain(
		"apps/vscode/src/sdk/workspace-read-composition.ts",
	);
	expect(closure).toContain(
		"apps/vscode/src/sdk/repository-custody-publication.ts",
	);
	// The newly-bound inputs are in the roster with a real value-import role.
	for (const p of [
		"apps/vscode/src/sdk/workspace-read-composition-decision.ts",
		"apps/vscode/src/sdk/workspace-read-composition.ts",
		"apps/vscode/src/sdk/repository-custody-publication.ts",
	]) {
		const spec = SDT02_COMPOSED_SOURCE_INPUTS.find((s) => s.path === p);
		expect(spec?.role).toBe("value-import:extension-sdk");
	}
});

test("SDT02-W1-04 the historical standalone receipt is diagnostic-only while unindexed; the accepted CURRENT is explicitly indexed", () => {
	// Fixture: the real committed snapshot with ONLY the SDT-02 acceptance row
	// removed (every other row preserved). While unindexed, the historical
	// standalone receipt never validates as fresh and never awards CURRENT.
	const unindexed = unindexedSdt02Report();
	const sdt02 = unindexed.subjects.find(
		(s) => s.subjectId === SDT02_SUBJECT_ID,
	);
	expect(sdt02?.applicability.status).not.toBe("CURRENT");
	expect(sdt02?.baseline.selection.source).toBe("REFUSED");
	expect(sdt02?.baseline.selection.reasons.map((r) => r.code)).toEqual([
		"SDT02_BINDING_ACCEPTANCE_NOT_INDEXED",
	]);
	const codes = (sdt02?.applicability.reasons ?? []).map((r) => r.code);
	// The historical standalone receipt is parsed under the fresh identity and
	// refused for the narrow historical owner/root/roster diagnostics only.
	expect(codes).toContain("RECEIPT_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).toContain("RECEIPT_INVOCATION_ROOT_NOT_CONFINED");
	expect(codes).toContain("RECEIPT_ROSTER_MISMATCH");

	// Separately: against the ACTUAL committed index the SDT-02 row IS present,
	// so the accepted-index selection is REAL. Its applicability is decided by
	// the honest current axis: while the bound inputs have genuinely drifted it
	// is STALE and the plan is an honest RUN_CANDIDATE; once a fresh acceptance
	// clears the drift it must be CURRENT and REUSEd with zero invocation. This
	// discriminates against the live state, never a blind hard-coded status.
	const accepted = report.subjects.find(
		(s) => s.subjectId === SDT02_SUBJECT_ID,
	);
	expect(accepted?.baseline.valid).toBe(true);
	expect(accepted?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	const sdt02Rows = acceptedIndexParsed.entries.filter(
		(e) => String(e.subjectId) === SDT02_SUBJECT_ID,
	);
	// Exactly ONE accepted row for the SDT-02 subject (no duplicate enrollment).
	expect(sdt02Rows.length).toBe(1);
	expect(accepted?.baseline.selection.acceptanceId).toBe(
		String(sdt02Rows[0]?.acceptanceId),
	);
	expect(accepted?.baseline.selection.receiptPath).toBe(
		String(sdt02Rows[0]?.receiptPath),
	);
	const reusePlan = buildSelectivePlan(report, {
		selected: [SDT02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const reuseEntry = reusePlan.entries.find(
		(e) => e.subjectId === SDT02_SUBJECT_ID,
	);
	if (accepted?.applicability.status === "CURRENT") {
		expect(reuseEntry?.selectionAction).toBe("REUSE");
		expect(reuseEntry?.willExecute).toBe(false);
	} else {
		// Genuine drift: STALE with real changed/required inputs and RUN_CANDIDATE.
		expect(accepted?.applicability.status).toBe("STALE");
		expect(reuseEntry?.selectionAction).toBe("RUN_CANDIDATE");
	}
}, 120_000);

test("SDT02-W1-05 the receipt tool mapping exposes the solver/lock identity in the incumbent shape from real validated bytes", () => {
	// The historical receipt records the original qualifying commit; resolve it
	// through independent Git objects so the lock/tool identity is real.
	const text = base.readText(SDT02_PREDECESSOR_RECEIPT_PATH);
	expect(text).not.toBeNull();
	const parsed = JSON.parse(text as string) as {
		qualifyingSubject: { head: string; tree: string };
		executionOwnerAct: string;
	};
	const r = parseSdt02ComposedReceipt(text as string, {
		evidence: composedEvidenceView(base),
		provenance: composedProvenance(base),
		expectedExecutionOwnerAct: parsed.executionOwnerAct,
		expectedExecutionSubject: {
			commit: parsed.qualifyingSubject.head,
			tree: parsed.qualifyingSubject.tree,
		},
		confinedEvidenceRoot: SDT02_COMPOSED_EVIDENCE_ROOT,
	});
	// Positive mapping: real solver identity + pinned environment identity.
	expect(r.recordedTools.solver_version).toBe("4.16.0");
	expect(r.recordedTools.solver_kind).toBe("z3");
	expect(r.recordedTools.dafny).toBe("4.11.0");
	expect(r.recordedPinnedEnv.nixpkgs_rev).toBe(
		"8c91a71d13451abc40eb9dae8910f972f979852f",
	);
	expect(r.recordedPinnedEnv.flake_lock_sha256).toBe(
		"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
	);
	// The historical 770-file roster does NOT validate under the current 772-file
	// canonical roster (fresh candidate must use the full closure).
	expect(r.acceptanceValid).toBe(false);
	expect(r.acceptanceReasons.map((x) => x.code)).toContain(
		"RECEIPT_ROSTER_MISMATCH",
	);
}, 120_000); // measured real-Git provenance parse ~12s; bounded, not a semantic retry

test("SDT02-W1-06 first-candidate admission is explicit and scope-local; a rejected index entry cannot bootstrap", () => {
	// Fixture: the real snapshot with ONLY the SDT-02 row removed — the genuine
	// understood-absence condition. The registration stays supported and an
	// explicit selection is admitted as RUN_CANDIDATE; a dry run never executes.
	const unindexed = unindexedSdt02Report();
	const dry = buildSelectivePlan(unindexed, {
		registrations: buildRegistrations(),
	});
	const dryEntry = dry.entries.find((e) => e.subjectId === SDT02_SUBJECT_ID);
	expect(dryEntry?.supported).toBe(true);
	expect(dryEntry?.readiness).toBe("REGISTERED");
	expect(dryEntry?.willExecute).toBe(false);
	expect(dryEntry?.reasons.map((r) => r.code)).toContain(
		"BLOCKED_DRY_RUN_ONLY",
	);

	const plan = buildSelectivePlan(unindexed, {
		selected: [SDT02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const executable = plan.entries.filter((e) => e.willExecute);
	expect(executable.map((e) => e.subjectId)).toEqual([SDT02_SUBJECT_ID]);
	expect(executable[0]?.selectionAction).toBe("RUN_CANDIDATE");

	// A present (conflicting/rejected) index entry removes the admission. The
	// conflicting row is inserted against the unindexed fixture (SDT-02 row
	// removed) so exactly one bogus SDT-02 row exists and no valid acceptance
	// can bootstrap the admission.
	const kept = acceptedIndexParsed.entries.filter(
		(e) => String(e.subjectId) !== SDT02_SUBJECT_ID,
	);
	const conflicting = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: {
			replaceText: `${JSON.stringify(
				{
					schema: acceptedIndexParsed.schema,
					entries: [
						...kept,
						{
							acceptanceId: "ACC-CQ03-SDT02-CONFLICT",
							subjectId: SDT02_SUBJECT_ID,
							qualificationScope: SDT02_CANONICAL_SCOPE,
							requestedScope: SDT02_CANONICAL_SCOPE,
							receiptPath: `${SDT02_TRANSPORT_EVIDENCE_ROOT}/invocation-conflict/campaign-receipt.json`,
							receiptSha256: "0".repeat(64),
							requiredScopes: SDT02_REQUIRED_PHASE_SCOPES,
							inputFingerprint: "0".repeat(64),
							acceptanceState: "ACCEPTED",
							acceptedByAct: "ACT-CQ03",
							qualifiedSubjectCommit: "0".repeat(40),
							qualifiedSubjectTree: "0".repeat(40),
							supersedesAcceptanceId: null,
						},
					],
				},
				null,
				2,
			)}\n`,
		},
	});
	const rejectedReport = evaluateStatus(conflicting, {
		observer: SUPPRESSED_OBSERVER,
	});
	const rejectedPlan = buildSelectivePlan(rejectedReport, {
		selected: [SDT02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const rejectedEntry = rejectedPlan.entries.find(
		(e) => e.subjectId === SDT02_SUBJECT_ID,
	);
	expect(rejectedEntry?.willExecute).toBe(false);
}, 120_000);

test("SDT02-W1-07 mandatory membership is the explicit frozen policy (nine subjects); no auto-enrollment; duplicate/unknown/unaccepted members fail", () => {
	// 1. The explicit, frozen authorized member set (an independent membership
	// contract, never a list compared only with itself). CQ-06 C4-C2 appended the
	// three VTK-04/VTK-06 members; the prior six are conserved in place.
	expect(CI_MANDATORY_COHORT_POLICY.length).toBe(9);
	expect(CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId)).toEqual([
		CI_MANDATORY_SUBJECT_ID,
		ESPC02_SUBJECT_ID,
		SDT05_SUBJECT_ID,
		SDT02_SUBJECT_ID,
		VTK03_CLASSIFICATION_SUBJECT_ID,
		VTK03_DECISION_SUBJECT_ID,
		"vtk-kernel.editor-auto-approval",
		"vtk-kernel.local-receipt-gate",
		"vtk-kernel.local-observed-subject",
	]);
	// Exact prior scopes retained; SDT-02 uses the imported registry identity.
	expect(
		CI_MANDATORY_COHORT_POLICY.find(
			(m) => m.subjectId === CI_MANDATORY_SUBJECT_ID,
		)?.scope,
	).toBe(CI_MANDATORY_QUALIFICATION_SCOPE);
	expect(
		CI_MANDATORY_COHORT_POLICY.find((m) => m.subjectId === ESPC02_SUBJECT_ID)
			?.scope,
	).toBe(ESPC02_CANONICAL_SCOPE);
	expect(
		CI_MANDATORY_COHORT_POLICY.find((m) => m.subjectId === SDT05_SUBJECT_ID)
			?.scope,
	).toBe(SDT05_CANONICAL_SCOPE);
	expect(
		CI_MANDATORY_COHORT_POLICY.find((m) => m.subjectId === SDT02_SUBJECT_ID)
			?.scope,
	).toBe(SDT02_CANONICAL_SCOPE);
	// The two VTK-03 members carry the incumbent KERNELS-derived scopes (distinct
	// scopes on one shared overlay/family; never one relabelled row for two scopes).
	expect(
		CI_MANDATORY_COHORT_POLICY.find(
			(m) => m.subjectId === VTK03_CLASSIFICATION_SUBJECT_ID,
		)?.scope,
	).toBe(VTK03_CLASSIFICATION_CANONICAL_SCOPE);
	expect(
		CI_MANDATORY_COHORT_POLICY.find(
			(m) => m.subjectId === VTK03_DECISION_SUBJECT_ID,
		)?.scope,
	).toBe(VTK03_DECISION_CANONICAL_SCOPE);
	// No duplicate member identity.
	const ids = CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId);
	expect(new Set(ids).size).toBe(ids.length);

	// 2. No auto-enrollment: resolving the policy against the FULL incumbent
	// roster (which contains other supported, accepted CURRENT subjects such as
	// the conservation control) yields EXACTLY the frozen members — a discovered
	// or CURRENT subject is never auto-enrolled into the mandatory cohort.
	const regs = buildRegistrations();
	const resolution = resolveMandatoryCohortPolicy(regs);
	expect(resolution.ok).toBe(true);
	expect(resolution.version).toBe(CI_MANDATORY_COHORT_POLICY_VERSION);
	expect(resolution.members.map((m) => m.subjectId)).toEqual(
		CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId),
	);
	expect(resolution.members.length).toBe(CI_MANDATORY_COHORT_POLICY.length);
	// CQ-06 C4-C2 — the historical conservation-control id IS now the mandatory
	// VTK-04 member, so it can no longer serve as the "supported but NOT enrolled"
	// exemplar. Use the VTK-10 canonical subject instead: it is a supported,
	// accepted CURRENT subject in the FULL incumbent roster yet is NOT a mandatory
	// member — proof that resolution never auto-enrolls discovered subjects.
	expect(
		regs.some((r) => r.subjectId === CI_CONSERVATION_CONTROL_SUBJECT_ID),
	).toBe(true);
	expect(
		resolution.members.some(
			(m) => m.subjectId === CI_CONSERVATION_CONTROL_SUBJECT_ID,
		),
	).toBe(true);
	const vtk10Subject = "vtk10.elm-obligation-eligibility";
	expect(regs.some((r) => r.subjectId === vtk10Subject)).toBe(true);
	expect(resolution.members.some((m) => m.subjectId === vtk10Subject)).toBe(
		false,
	);

	// 3. Duplicate / unknown / unaccepted members fail closed.
	const sdt02Reg = regs.find(
		(r) => r.subjectId === SDT02_SUBJECT_ID,
	) as Registration;
	expect(sdt02Reg).toBeDefined();
	// Unknown (missing) member registration.
	expect(
		resolveMandatoryCohortPolicy(
			regs.filter((r) => r.subjectId !== SDT02_SUBJECT_ID),
		).reasons.map((r) => r.code),
	).toContain("CI_COHORT_REGISTRATION_MISSING");
	// Duplicate (ambiguous) member registration.
	expect(
		resolveMandatoryCohortPolicy([...regs, sdt02Reg]).reasons.map(
			(r) => r.code,
		),
	).toContain("CI_COHORT_REGISTRATION_AMBIGUOUS");
	// Unaccepted scope (registration declares a wrong scope).
	expect(
		resolveMandatoryCohortPolicy(
			regs.map((r) =>
				r.subjectId === SDT02_SUBJECT_ID
					? { ...r, declaredScope: "WRONG_SCOPE" }
					: r,
			),
		).reasons.map((r) => r.code),
	).toContain("CI_COHORT_SCOPE_CHANGED");
	// Unaccepted route (supported route unavailable).
	expect(
		resolveMandatoryCohortPolicy(
			regs.map((r) =>
				r.subjectId === SDT02_SUBJECT_ID ? { ...r, binding: null } : r,
			),
		).reasons.map((r) => r.code),
	).toContain("CI_COHORT_ROUTE_UNSUPPORTED");
});

test("SDT02-W1-08 the fresh transport identity refuses missing/foreign/mixed/sealed/historical pairs", () => {
	const good = resolveSdt02CampaignIdentity({
		[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
			SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
	});
	expect(good.ok).toBe(true);
	// Missing.
	expect(resolveSdt02CampaignIdentity({}).ok).toBe(false);
	// Foreign owner.
	expect(
		resolveSdt02CampaignIdentity({
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]: SDT02_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
		}).ok,
	).toBe(false);
	// Historical / sealed standalone root (with the fresh owner) refuses.
	expect(
		resolveSdt02CampaignIdentity({
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_COMPOSED_EVIDENCE_ROOT,
		}).ok,
	).toBe(false);
	// Mixed (fresh owner, foreign root) refuses.
	expect(
		resolveSdt02CampaignIdentity({
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]:
				SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT + "/sub",
		}).ok,
	).toBe(false);
});

test("SDT02-W1-09 the spawn transport env passes exactly the SDT-02 fresh owner/root pair; unknown kinds get none", () => {
	// This guards the composed spawn branch: a binding kind that is a registered
	// composed family must yield its ONE authorized owner/root pair (regression:
	// a missing family constant import used to throw on the spawn path).
	const sdt02 = composedTransportEnvFor(SDT02_COMPOSED_BINDING_KIND);
	expect(sdt02).toEqual({
		[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
			SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
	});
	const sdt05 = composedTransportEnvFor(SDT05_COMPOSED_BINDING_KIND);
	expect(Object.keys(sdt05).length).toBe(2);
	const espc = composedTransportEnvFor(ESPC02_COMPOSED_BINDING_KIND);
	expect(espc).toEqual({});
	expect(composedTransportEnvFor(undefined)).toEqual({});
	expect(composedTransportEnvFor("gate-canonical-receipt-json")).toEqual({});
});

/** The exact predecessor (C3-C3-C2 enrollment) accepted tuple, as data. */
const SDT02_PREDECESSOR_ACCEPTANCE_ID =
	"ACC-CQ03-SDT02-REVISION-SAFE-FORMATTER-07411289433e";
const SDT02_PREDECESSOR_OWNER_ACT =
	"ACT-CLINEMM-CQ-06-C3-C3-C2-SDT02-CQ-ENROLLMENT-AND-MANDATORY-ACTIVATION-01";
const SDT02_PREDECESSOR_ROOT = `.factory/evidence/${SDT02_PREDECESSOR_OWNER_ACT}`;
const SDT02_PREDECESSOR_RECEIPT = `${SDT02_PREDECESSOR_ROOT}/invocation-b8db5d3668de/campaign-receipt.json`;
const SDT02_PREDECESSOR_COMMIT = "b8db5d3668ded65e1179a8f5d66d306dc5946cd5";
const SDT02_PREDECESSOR_TREE = "f085cf23e0efe5a1fdb1d0ddc8d9df7bc5318427";

test("SDT02-W1-10 a re-bound write identity still reads the predecessor acceptance ONLY under its exact historical tuple", () => {
	const adapter = composedProofFamilyFor(SDT02_COMPOSED_BINDING_KIND);
	if (adapter === null) throw new Error("SDT-02 adapter absent");
	const resolve = adapter.resolveAcceptedReadContext;
	if (resolve === undefined)
		throw new Error("SDT-02 accepted-read-context resolver absent");
	const exactSelection = {
		acceptanceId: SDT02_PREDECESSOR_ACCEPTANCE_ID,
		receiptPath: SDT02_PREDECESSOR_RECEIPT,
		qualifiedSubjectCommit: SDT02_PREDECESSOR_COMMIT,
		qualifiedSubjectTree: SDT02_PREDECESSOR_TREE,
	};

	// 1. The EXACT predecessor tuple resolves to the HISTORICAL owner/root — never
	// the re-bound fresh identity. That is what keeps the genuine STALE baseline
	// a valid STALE instead of an owner/root refusal.
	const exact = resolve(exactSelection);
	expect(exact.ok).toBe(true);
	if (!exact.ok) throw new Error("exact predecessor tuple must resolve");
	expect(exact.context.executionOwnerAct).toBe(SDT02_PREDECESSOR_OWNER_ACT);
	expect(exact.context.confinedEvidenceRoot).toBe(SDT02_PREDECESSOR_ROOT);
	// The fresh write identity is a DIFFERENT, later act: the historical read is
	// never attributed to it, and the historical root is never a write target.
	expect(exact.context.executionOwnerAct).not.toBe(
		SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	);
	expect(exact.context.confinedEvidenceRoot).not.toBe(
		SDT02_TRANSPORT_EVIDENCE_ROOT,
	);
	expect(SDT02_PREDECESSOR_ROOT).not.toBe(
		SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT,
	);

	// 2. Any altered or refused tuple refuses closed (never falls back).
	const refused = [
		{ ...exactSelection, qualifiedSubjectCommit: "0".repeat(40) },
		{ ...exactSelection, qualifiedSubjectTree: "0".repeat(40) },
		{
			...exactSelection,
			receiptPath: `${SDT02_TRANSPORT_EVIDENCE_ROOT}/invocation-x/campaign-receipt.json`,
		},
		{
			...exactSelection,
			receiptPath: `${SDT02_PREDECESSOR_ROOT}/../${SDT02_PREDECESSOR_OWNER_ACT}/x.json`,
		},
		{ ...exactSelection, receiptPath: SDT02_PREDECESSOR_ROOT },
		// A sibling root that merely shares the prefix (no `/` separator) is NOT
		// inside the authorized root: confinement is segment-aware.
		{
			...exactSelection,
			receiptPath: `${SDT02_PREDECESSOR_ROOT}-other/x.json`,
		},
		{ ...exactSelection, acceptanceId: null },
		{ ...exactSelection, receiptPath: null },
		{ ...exactSelection, acceptanceId: "ACC-CQ03-SDT02-UNKNOWN" },
		{
			...exactSelection,
			acceptanceId: "ACC-CQ03-SDT02-UNKNOWN",
			receiptPath: SDT02_PREDECESSOR_RECEIPT,
		},
	];
	for (const selection of refused) {
		const outcome = resolve(selection);
		expect(outcome.ok).toBe(false);
		if (!outcome.ok)
			expect(
				outcome.reason.code.startsWith("SDT02_ACCEPTED_READ_CONTEXT_"),
			).toBe(true);
	}

	// 3. A FRESH acceptance is admitted only inside THIS act's own root and is
	// then read under the fresh identity — the historical exception is never
	// reusable by a fresh candidate, and an older/foreign root never qualifies.
	const freshSelection = {
		acceptanceId: "ACC-CQ03-SDT02-FRESH",
		receiptPath: `${SDT02_TRANSPORT_EVIDENCE_ROOT}/sdt02/invocation-fresh/campaign-receipt.json`,
		qualifiedSubjectCommit: SDT02_PREDECESSOR_COMMIT,
		qualifiedSubjectTree: SDT02_PREDECESSOR_TREE,
	};
	const fresh = resolve(freshSelection);
	expect(fresh.ok).toBe(true);
	if (fresh.ok) {
		expect(fresh.context.executionOwnerAct).toBe(
			SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		);
		expect(fresh.context.confinedEvidenceRoot).toBe(
			SDT02_TRANSPORT_EVIDENCE_ROOT,
		);
	}
	// A foreign ACT root (another family's evidence root) never qualifies either.
	for (const root of [
		SDT02_PREDECESSOR_ROOT,
		".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
	]) {
		expect(
			resolve({
				...freshSelection,
				receiptPath: `${root}/sdt02/invocation-fresh/campaign-receipt.json`,
			}).ok,
		).toBe(false);
	}
});

test("SDT02-W1-11 the predecessor enrollment root is sealed custody and the fresh write pair is this act's exact pair", () => {
	// Fresh writes: the re-bound exact pair is the ONLY admitted identity.
	expect(
		resolveSdt02CampaignIdentity({
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
		}),
	).toEqual({
		ok: true,
		executionOwnerAct: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		evidenceRoot: SDT02_TRANSPORT_EVIDENCE_ROOT,
	});
	// The predecessor enrollment root (and the standalone definition root) are
	// SEALED: the historical identity can never authorize a new write.
	for (const root of [SDT02_PREDECESSOR_ROOT, SDT02_COMPOSED_EVIDENCE_ROOT]) {
		expect(root).not.toBe(SDT02_TRANSPORT_EVIDENCE_ROOT);
		expect(
			resolveSdt02CampaignIdentity({
				[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]: SDT02_PREDECESSOR_OWNER_ACT,
				[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: root,
			}).ok,
		).toBe(false);
		// Even paired with the fresh owner, a sealed root refuses.
		expect(
			resolveSdt02CampaignIdentity({
				[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
					SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
				[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: root,
			}).ok,
		).toBe(false);
	}
	// The selective transport hands exactly the fresh pair on the spawn path.
	expect(composedTransportEnvFor(SDT02_COMPOSED_BINDING_KIND)).toEqual({
		[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]:
			SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
	});
});
