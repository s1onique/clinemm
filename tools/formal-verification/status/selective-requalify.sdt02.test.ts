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
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	composedEvidenceView,
	composedProvenance,
	evaluateStatus,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ESPC02_CANONICAL_SCOPE,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	SDT02_CANONICAL_SCOPE,
	SDT02_COMPOSED_ENTRYPOINT,
	SDT02_COMPOSED_REQUIRED_INPUTS,
	SDT02_PREDECESSOR_RECEIPT_PATH,
	SDT02_REQUIRED_PHASE_SCOPES,
	SDT02_SUBJECT_ID,
	SDT05_CANONICAL_SCOPE,
	SDT05_SUBJECT_ID,
	buildRegistrations,
	type Registration,
} from "./registrations.ts";
import { CI_MANDATORY_COHORT_POLICY, CI_MANDATORY_SUBJECT_ID } from "./ci-qualification.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import { deriveRouteAuthority } from "./proof-coverage.ts";
import {
	SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT,
	buildSelectivePlan,
	composedTransportEnvFor,
	supportedRouteRoster,
	unsupportedClassReason,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import { parseSdt02ComposedReceipt } from "./sdt02.composed.receipt.ts";
import { SDT05_COMPOSED_BINDING_KIND } from "./sdt05.composed.receipt.ts";
import {
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_EVIDENCE_ROOT,
	SDT02_EXECUTION_OWNER_ACT_ID,
	SDT02_TRANSPORT_EVIDENCE_ROOT,
	SDT02_TRANSPORT_EVIDENCE_ROOT_ENV,
	SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	SDT02_TRANSPORT_EXECUTION_OWNER_ENV,
	computeSdt02ValueImportClosure,
	resolveSdt02CampaignIdentity,
	sdt02ClosureCompletenessFailures,
} from "../verification/sdt02.composed.campaign.ts";
import { SDT02_COMPOSED_SOURCE_INPUTS } from "../verification/sdt02.composed.roster.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
/** The single evaluated status report over the REAL committed snapshot. */
const report = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

function sdt02Registration(): Registration {
	const reg = buildRegistrations().find((r) => r.subjectId === SDT02_SUBJECT_ID);
	if (reg === undefined) throw new Error("SDT-02 registration absent");
	return reg;
}


test("SDT02-W1-01 the shared composed roster admits precisely the three composed families and conserves kernel/ESPC/SDT-05 routes", () => {
	const roster = supportedRouteRoster();
	const composed = roster.filter((r) => r.selectorKind === "composed-proof");
	expect(composed.map((r) => r.subjectId).sort()).toEqual(
		[ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID, SDT02_SUBJECT_ID].sort(),
	);
	// Observed incumbent 10 + this enrollment = 11 (no other route drift).
	expect(roster.length).toBe(11);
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
	expect(binding.executionOwnerAct).toBe(SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID);
	expect(binding.confinedEvidenceRoot).toBe(SDT02_TRANSPORT_EVIDENCE_ROOT);
	// The family dispatch is keyed by the registered discriminator only.
	expect(composedProofFamilyFor(SDT02_COMPOSED_BINDING_KIND)?.subjectId).toBe(SDT02_SUBJECT_ID);
	expect(composedProofFamilyFor(ESPC02_COMPOSED_BINDING_KIND)?.subjectId).toBe(ESPC02_SUBJECT_ID);
	expect(composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND)?.subjectId).toBe(SDT05_SUBJECT_ID);
	expect(composedProofFamilyFor("not-a-composed-family")).toBeNull();
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(3);
});

test("SDT02-W1-03 the derived route authority projects the SDT-02 family from its imported closure and the closure is complete", () => {
	const authority = deriveRouteAuthority();
	const sdt02 = authority.supported.find((r) => r.subjectId === SDT02_SUBJECT_ID);
	expect(sdt02?.selectorKind).toBe("composed-proof");
	expect(sdt02?.declaredScope).toBe(SDT02_CANONICAL_SCOPE);
	expect([...(sdt02?.requiredPhases ?? [])].sort()).toEqual([...SDT02_REQUIRED_PHASE_SCOPES].sort());
	expect(sdt02?.proofInputs.length).toBe(SDT02_COMPOSED_REQUIRED_INPUTS.length);
	// REAL closure: complete (0 missing) and no duplicate roster path.
	const rosterPaths = SDT02_COMPOSED_SOURCE_INPUTS.map((s) => s.path);
	expect(new Set(rosterPaths).size).toBe(rosterPaths.length);
	expect(rosterPaths.length).toBe(772);
	expect(sdt02ClosureCompletenessFailures(REPO_ROOT)).toEqual([]);
	const closure = computeSdt02ValueImportClosure(REPO_ROOT);
	expect(closure).toContain("apps/vscode/src/sdk/workspace-read-composition-decision.ts");
	expect(closure).toContain("apps/vscode/src/sdk/workspace-read-composition.ts");
	// The two newly-bound inputs are in the roster with a real value-import role.
	for (const p of [
		"apps/vscode/src/sdk/workspace-read-composition-decision.ts",
		"apps/vscode/src/sdk/workspace-read-composition.ts",
	]) {
		const spec = SDT02_COMPOSED_SOURCE_INPUTS.find((s) => s.path === p);
		expect(spec?.role).toBe("value-import:extension-sdk");
	}
});

test("SDT02-W1-04 the sealed standalone receipt is diagnostic-only: it never validates as fresh and never awards CURRENT", () => {
	const sdt02 = report.subjects.find((s) => s.subjectId === SDT02_SUBJECT_ID);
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
	// The accepted index carries NO SDT-02 row.
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	const parsed = JSON.parse(text as string) as { entries: Array<{ subjectId?: unknown }> };
	expect(parsed.entries.some((e) => String(e.subjectId) === SDT02_SUBJECT_ID)).toBe(false);
});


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
	expect(r.recordedPinnedEnv.nixpkgs_rev).toBe("8c91a71d13451abc40eb9dae8910f972f979852f");
	expect(r.recordedPinnedEnv.flake_lock_sha256).toBe(
		"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
	);
	// The historical 770-file roster does NOT validate under the current 772-file
	// canonical roster (fresh candidate must use the full closure).
	expect(r.acceptanceValid).toBe(false);
	expect(r.acceptanceReasons.map((x) => x.code)).toContain("RECEIPT_ROSTER_MISMATCH");
});

test("SDT02-W1-06 first-candidate admission is explicit and scope-local; a rejected index entry cannot bootstrap", () => {
	// Dry run never executes; the first unindexed subject is RUN_CANDIDATE when
	// explicitly selected (supported route REGISTERED, not already CURRENT).
	const dry = buildSelectivePlan(report, { registrations: buildRegistrations() });
	const dryEntry = dry.entries.find((e) => e.subjectId === SDT02_SUBJECT_ID);
	expect(dryEntry?.supported).toBe(true);
	expect(dryEntry?.readiness).toBe("REGISTERED");
	expect(dryEntry?.willExecute).toBe(false);
	expect(dryEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_DRY_RUN_ONLY");

	const plan = buildSelectivePlan(report, {
		selected: [SDT02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const executable = plan.entries.filter((e) => e.willExecute);
	expect(executable.map((e) => e.subjectId)).toEqual([SDT02_SUBJECT_ID]);
	expect(executable[0]?.selectionAction).toBe("RUN_CANDIDATE");

	// A present (conflicting/rejected) index entry removes the admission.
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	const parsed = JSON.parse(indexText) as { schema: string; entries: Array<Record<string, unknown>> };
	const conflicting = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: {
			replaceText: `${JSON.stringify(
				{
					schema: parsed.schema,
					entries: [
						...parsed.entries,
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
	const rejectedReport = evaluateStatus(conflicting, { observer: SUPPRESSED_OBSERVER });
	const rejectedPlan = buildSelectivePlan(rejectedReport, {
		selected: [SDT02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const rejectedEntry = rejectedPlan.entries.find((e) => e.subjectId === SDT02_SUBJECT_ID);
	expect(rejectedEntry?.willExecute).toBe(false);
});


test("SDT02-W1-07 mandatory membership stays the original three before acceptance; no auto-enrollment", () => {
	expect(CI_MANDATORY_COHORT_POLICY.length).toBe(3);
	expect(CI_MANDATORY_COHORT_POLICY.map((m) => m.subjectId)).toEqual([
		CI_MANDATORY_SUBJECT_ID,
		ESPC02_SUBJECT_ID,
		SDT05_SUBJECT_ID,
	]);
	expect(CI_MANDATORY_COHORT_POLICY.some((m) => m.subjectId === SDT02_SUBJECT_ID)).toBe(false);
	// ESPC/SDT-05 scopes are conserved unchanged.
	expect(CI_MANDATORY_COHORT_POLICY.find((m) => m.subjectId === ESPC02_SUBJECT_ID)?.scope).toBe(
		ESPC02_CANONICAL_SCOPE,
	);
	expect(CI_MANDATORY_COHORT_POLICY.find((m) => m.subjectId === SDT05_SUBJECT_ID)?.scope).toBe(
		SDT05_CANONICAL_SCOPE,
	);
});

test("SDT02-W1-08 the fresh transport identity refuses missing/foreign/mixed/sealed/historical pairs", () => {
	const good = resolveSdt02CampaignIdentity({
		[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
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
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_COMPOSED_EVIDENCE_ROOT,
		}).ok,
	).toBe(false);
	// Mixed (fresh owner, foreign root) refuses.
	expect(
		resolveSdt02CampaignIdentity({
			[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SELECTIVE_SDT02_TRANSPORT_EVIDENCE_ROOT + "/sub",
		}).ok,
	).toBe(false);
});

test("SDT02-W1-09 the spawn transport env passes exactly the SDT-02 fresh owner/root pair; unknown kinds get none", () => {
	// This guards the composed spawn branch: a binding kind that is a registered
	// composed family must yield its ONE authorized owner/root pair (regression:
	// a missing family constant import used to throw on the spawn path).
	const sdt02 = composedTransportEnvFor(SDT02_COMPOSED_BINDING_KIND);
	expect(sdt02).toEqual({
		[SDT02_TRANSPORT_EXECUTION_OWNER_ENV]: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		[SDT02_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT02_TRANSPORT_EVIDENCE_ROOT,
	});
	const sdt05 = composedTransportEnvFor(SDT05_COMPOSED_BINDING_KIND);
	expect(Object.keys(sdt05).length).toBe(2);
	const espc = composedTransportEnvFor(ESPC02_COMPOSED_BINDING_KIND);
	expect(espc).toEqual({});
	expect(composedTransportEnvFor(undefined)).toEqual({});
	expect(composedTransportEnvFor("gate-canonical-receipt-json")).toEqual({});
});
