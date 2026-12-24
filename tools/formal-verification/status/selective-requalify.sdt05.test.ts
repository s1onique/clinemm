/**
 * ACT-CLINEMM-CQ-06-C3-C2 — W1 focused discriminators for the SHARED typed
 * composed-proof transport and the SDT-05 enrollment.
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
	composedInvocationRootReason,
	composedProvenance,
	evaluateStatus,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	ESPC02_REQUIRED_PHASE_SCOPES,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	SDT05_CANONICAL_SCOPE,
	SDT05_COMPOSED_ENTRYPOINT,
	SDT05_COMPOSED_REQUIRED_INPUTS,
	SDT05_PREDECESSOR_RECEIPT_PATH,
	SDT05_REQUIRED_PHASE_SCOPES,
	SDT05_SUBJECT_ID,
	buildRegistrations,
	type Registration,
} from "./registrations.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import { deriveRouteAuthority } from "./proof-coverage.ts";
import {
	SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT,
	buildSelectivePlan,
	executeSelectivePlan,
	supportedRouteRoster,
	unsupportedClassReason,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import { SDT05_COMPOSED_BINDING_KIND, parseSdt05ComposedReceipt } from "./sdt05.composed.receipt.ts";
import {
	SDT05_COMPOSED_EVIDENCE_ROOT,
	SDT05_EXECUTION_OWNER_ACT_ID,
	SDT05_TRANSPORT_EVIDENCE_ROOT,
	SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/sdt05.composed.campaign.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const HEADER = base.commit as string;
/** The single evaluated status report over the REAL committed snapshot. */
const report = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

/**
 * In-memory pre-acceptance baseline: the REAL committed snapshot with ONLY the
 * SDT-05 accepted-index entry removed. Used to keep the first-candidate
 * admission/not-indexed diagnostics without touching the committed acceptance.
 */
function snapshotWithoutSdt05Index(): FixtureSnapshot {
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (text === null) throw new Error("accepted index absent at HEAD");
	const parsed = JSON.parse(text) as { schema: string; entries: Array<{ subjectId?: unknown }> };
	const kept = parsed.entries.filter((e) => String(e.subjectId) !== SDT05_SUBJECT_ID);
	return new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: {
			replaceText: `${JSON.stringify({ schema: parsed.schema, entries: kept }, null, 2)}\n`,
		},
	});
}
const notIndexedReport = evaluateStatus(snapshotWithoutSdt05Index(), {
	observer: SUPPRESSED_OBSERVER,
});

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

function sdt05Registration(): Registration {
	const reg = buildRegistrations().find((r) => r.subjectId === SDT05_SUBJECT_ID);
	if (reg === undefined) throw new Error("SDT-05 registration absent");
	return reg;
}

test("SDT05-W1-01 the shared composed roster admits precisely the SDT-05 subject and conserves ESPC/kernel routes", () => {
	const roster = supportedRouteRoster();
	const composed = roster.filter((r) => r.selectorKind === "composed-proof");
	expect(composed.map((r) => r.subjectId).sort()).toEqual([ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID].sort());
	const sdt05 = roster.find((r) => r.subjectId === SDT05_SUBJECT_ID);
	expect(sdt05?.selectorKind).toBe("composed-proof");
	expect(sdt05?.selectorValue).toBe(SDT05_SUBJECT_ID);
	expect(sdt05?.entrypoint).toBe(SDT05_COMPOSED_ENTRYPOINT);
	expect(sdt05?.argv).toEqual([
		"--ref",
		"<resolved-qualifying-head>",
		"--out-dir",
		"<act-invocation-dir>",
	]);
	// Exactly one route per composed subject (no duplicate enrollment).
	expect(roster.filter((r) => r.subjectId === SDT05_SUBJECT_ID).length).toBe(1);
});

test("SDT05-W1-02 the derived route authority projects the SDT-05 family from its imported closure", () => {
	const authority = deriveRouteAuthority();
	const sdt05 = authority.supported.find((r) => r.subjectId === SDT05_SUBJECT_ID);
	expect(sdt05?.selectorKind).toBe("composed-proof");
	expect(sdt05?.declaredScope).toBe(SDT05_CANONICAL_SCOPE);
	expect([...(sdt05?.requiredPhases ?? [])].sort()).toEqual([...SDT05_REQUIRED_PHASE_SCOPES].sort());
	expect(sdt05?.proofInputs.length).toBe(SDT05_COMPOSED_REQUIRED_INPUTS.length);
	const models = (sdt05?.proofInputs ?? []).filter((i) => i.path.endsWith(".dfy"));
	expect(models.length).toBe(5);
	// The ESPC route keeps its own exact projection (no cross-family drift).
	const espc = authority.supported.find((r) => r.subjectId === ESPC02_SUBJECT_ID);
	expect([...(espc?.requiredPhases ?? [])].sort()).toEqual([...ESPC02_REQUIRED_PHASE_SCOPES].sort());
});

test("SDT05-W1-03 the SDT-05 registration is a supported route with a closed typed binding", () => {
	const reg = sdt05Registration();
	expect(unsupportedClassReason(reg)).toBeNull();
	expect(reg.declaredScope).toBe(SDT05_CANONICAL_SCOPE);
	const binding = reg.binding;
	if (binding === null || binding.kind !== SDT05_COMPOSED_BINDING_KIND) {
		throw new Error("unexpected SDT-05 binding kind");
	}
	expect(isComposedProofBindingKind(binding.kind)).toBe(true);
	expect(composedProofClosureMatches(reg, binding)).toBe(true);
	// The family dispatch is keyed by the registered discriminator only.
	expect(composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND)?.subjectId).toBe(SDT05_SUBJECT_ID);
	expect(composedProofFamilyFor(ESPC02_COMPOSED_BINDING_KIND)?.subjectId).toBe(ESPC02_SUBJECT_ID);
	expect(composedProofFamilyFor("not-a-composed-family")).toBeNull();
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(2);
});

test("SDT05-W1-04 wrong scope/schema/subject/owner and duplicate-or-omitted roster entries refuse the closure", () => {
	const reg = sdt05Registration();
	const binding = reg.binding;
	if (binding === null || binding.kind !== SDT05_COMPOSED_BINDING_KIND) {
		throw new Error("unexpected SDT-05 binding kind");
	}
	const refused = (mutate: (b: typeof binding) => unknown): boolean =>
		!composedProofClosureMatches(reg, mutate(binding) as typeof binding);
	expect(refused((b) => ({ ...b, qualificationScope: "WRONG_SCOPE" }))).toBe(true);
	expect(refused((b) => ({ ...b, schema: "WRONG_SCHEMA" }))).toBe(true);
	expect(refused((b) => ({ ...b, schemaVersion: "9.9.9" }))).toBe(true);
	expect(refused((b) => ({ ...b, subjectId: ESPC02_SUBJECT_ID }))).toBe(true);
	expect(refused((b) => ({ ...b, executionOwnerAct: SDT05_EXECUTION_OWNER_ACT_ID }))).toBe(true);
	expect(refused((b) => ({ ...b, confinedEvidenceRoot: SDT05_COMPOSED_EVIDENCE_ROOT }))).toBe(true);
	// malformed phase roster: reordered / duplicated / shortened
	expect(refused((b) => ({ ...b, requiredPhases: [...b.requiredPhases].reverse() }))).toBe(true);
	expect(refused((b) => ({ ...b, requiredPhases: b.requiredPhases.slice(0, 3) }))).toBe(true);
	expect(
		refused((b) => ({
			...b,
			requiredPhases: [b.requiredPhases[0]!, b.requiredPhases[0]!, ...b.requiredPhases.slice(1, 3)],
		})),
	).toBe(true);
	expect(refused((b) => ({ ...b, finalPhaseId: "NOT_THE_DERIVED_FINAL" }))).toBe(true);
	// trimmed closure
	expect(refused((b) => ({ ...b, requiredInputs: b.requiredInputs.slice(0, 2) }))).toBe(true);
	// duplicate path + omission at the SAME count must refuse
	expect(
		refused((b) => ({
			...b,
			requiredInputs: [b.requiredInputs[0]!, ...b.requiredInputs.slice(0, b.requiredInputs.length - 1)],
		})),
	).toBe(true);
	// wrong role at the same path
	expect(
		refused((b) => ({
			...b,
			requiredInputs: b.requiredInputs.map((i, idx) =>
				idx === 0 ? { ...i, role: "not-the-role" } : i,
			),
		})),
	).toBe(true);
	// A registration with the wrong kind/scope never closes.
	expect(composedProofClosureMatches({ ...reg, kind: "GATE_KERNEL" }, binding)).toBe(false);
	expect(composedProofClosureMatches({ ...reg, declaredScope: "WRONG_SCOPE" }, binding)).toBe(false);
	// A trimmed closure also leaves the executable roster.
	const trimmed: Registration = {
		...reg,
		binding: { ...binding, requiredInputs: binding.requiredInputs.slice(0, 2) },
	};
	expect(unsupportedClassReason(trimmed)?.code).toBe("UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE");
	expect(supportedRouteRoster([trimmed]).some((r) => r.subjectId === SDT05_SUBJECT_ID)).toBe(false);
});

test("SDT05-W1-05 without an accepted index entry the baseline is UNKNOWN with the not-indexed + historical owner/root diagnostics", () => {
	// The committed baseline is CURRENT only through the incumbent ACCEPTED INDEX
	// entry (the W2 committed acceptance is conserved, never re-derived here).
	const committed = report.subjects.find((s) => s.subjectId === SDT05_SUBJECT_ID);
	expect(committed?.applicability.status).toBe("CURRENT");
	expect(committed?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	// In-memory pre-acceptance baseline (ONLY the SDT-05 entry removed):
	const sdt05 = notIndexedReport.subjects.find((s) => s.subjectId === SDT05_SUBJECT_ID);
	expect(sdt05?.applicability.status).toBe("UNKNOWN");
	expect(sdt05?.applicability.scope).toBe(SDT05_CANONICAL_SCOPE);
	expect(sdt05?.baseline.selection.source).toBe("REFUSED");
	expect(sdt05?.baseline.selection.reasons.map((r) => r.code)).toEqual([
		"SDT05_BINDING_ACCEPTANCE_NOT_INDEXED",
	]);
	const codes = (sdt05?.applicability.reasons ?? []).map((r) => r.code);
	expect(codes).toContain("SDT05_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).toContain("SDT05_INVOCATION_ROOT_UNCONFINED");
	// No false CURRENT from the historical source-qualified receipt alone.
	expect(sdt05?.applicability.status).not.toBe("CURRENT");
});

test("SDT05-W1-06 the historical receipt still verifies under its HISTORICAL semantics but never under this ACT's identity", () => {
	// SYNTHETIC/DIAGNOSTIC control: the predecessor receipt bytes are unchanged.
	const text = base.readText(SDT05_PREDECESSOR_RECEIPT_PATH);
	expect(text).not.toBeNull();
	const historical = parseSdt05ComposedReceipt(text as string, {
		evidence: composedEvidenceView(base),
		provenance: composedProvenance(base),
		expectedExecutionOwnerAct: SDT05_EXECUTION_OWNER_ACT_ID,
		confinedEvidenceRoot: SDT05_COMPOSED_EVIDENCE_ROOT,
	});
	expect(historical.acceptanceReasons).toEqual([]);
	expect(historical.acceptanceValid).toBe(true);
	// Under THIS act's fresh identity the same bytes are refused for the exact
	// historical owner/root reasons — the new identity is never substituted.
	const fresh = parseSdt05ComposedReceipt(text as string, {
		evidence: composedEvidenceView(base),
		provenance: composedProvenance(base),
		expectedExecutionOwnerAct: SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		confinedEvidenceRoot: SDT05_TRANSPORT_EVIDENCE_ROOT,
	});
	expect(fresh.acceptanceValid).toBe(false);
	const codes = fresh.acceptanceReasons.map((r) => r.code);
	expect(codes).toContain("SDT05_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).toContain("SDT05_INVOCATION_ROOT_UNCONFINED");
});

test("SDT05-W1-07 first-candidate admission is explicit and scope-local; a rejected index entry cannot bootstrap", () => {
	// The committed baseline is CURRENT: the plan REUSEs it (never a new run).
	const committedPlan = buildSelectivePlan(report, { registrations: buildRegistrations() });
	const committedEntry = committedPlan.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(committedEntry?.supported).toBe(true);
	expect(committedEntry?.selectionAction).toBe("REUSE");
	expect(committedEntry?.willExecute).toBe(false);
	// In-memory pre-acceptance baseline: a dry run never executes.
	const dry = buildSelectivePlan(notIndexedReport, { registrations: buildRegistrations() });
	const dryEntry = dry.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(dryEntry?.supported).toBe(true);
	expect(dryEntry?.willExecute).toBe(false);
	expect(dryEntry?.reasons.map((r) => r.code)).toContain("BLOCKED_DRY_RUN_ONLY");
	// Explicit selection admits ONLY the exact subject/scope.
	const plan = buildSelectivePlan(notIndexedReport, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const executable = plan.entries.filter((e) => e.willExecute);
	expect(executable.map((e) => e.subjectId)).toEqual([SDT05_SUBJECT_ID]);
	expect(executable[0]?.selectionAction).toBe("RUN_CANDIDATE");
	// An already-present (rejected/conflicting) index entry removes the admission.
	const indexText = `${JSON.stringify(
		{
			schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
			entries: [
				{
					acceptanceId: "ACC-SDT05-CONFLICT",
					subjectId: SDT05_SUBJECT_ID,
					qualificationScope: SDT05_CANONICAL_SCOPE,
					requestedScope: SDT05_CANONICAL_SCOPE,
					receiptPath: ".factory/evidence/ACT-CLINEMM-SYNTHETIC-X/campaign/campaign-receipt.json",
					receiptSha256: "f".repeat(64),
					requiredScopes: [...SDT05_REQUIRED_PHASE_SCOPES],
					inputFingerprint: "0".repeat(64),
					acceptanceState: "ACCEPTED",
					acceptedByAct: "ACT-CLINEMM-SYNTHETIC",
					qualifiedSubjectCommit: HEADER,
					qualifiedSubjectTree: "0".repeat(40),
				},
			],
		},
		null,
		2,
	)}\n`;
	const rejectedReport = evaluateStatus(
		new FixtureSnapshot(base, { [ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: indexText } }),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const rejectedPlan = buildSelectivePlan(rejectedReport, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const rejectedEntry = rejectedPlan.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(rejectedEntry?.willExecute).toBe(false);
});

test("SDT05-W1-08 a foreign-family candidate receipt is refused and never published", () => {
	const plan = buildSelectivePlan(notIndexedReport, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const writes: string[] = [];
	const executed: string[] = [];
	const result = executeSelectivePlan(plan, {
		snapshot: base,
		registrations: buildRegistrations(),
		clock: () => "2026-12-24T00:00:00.000Z",
		evidenceRoot: SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT,
		receiptPathFor: (_subjectId, token) =>
			`${SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}/${token}.json`,
		runner: (invocation) => {
			executed.push(JSON.stringify(invocation.argv));
			// A FOREIGN family receipt (ESPC schema) presented as the SDT-05 candidate.
			return {
				exitStatus: 0,
				signal: null,
				timedOut: false,
				stdout: "",
				stderr: "",
				receiptText: JSON.stringify({ schema: "ESPC02_COMPOSED_PROOF_RECEIPT", phases: [] }),
			};
		},
		writeFile: (p) => writes.push(p),
		readFileIfExists: () => null,
	});
	expect(executed.length).toBe(1);
	const outcome = result.outcomes.find((o) => o.subjectId === SDT05_SUBJECT_ID);
	expect(outcome?.invocation?.entrypoint).toBe(SDT05_COMPOSED_ENTRYPOINT);
	expect(outcome?.invocation?.argv).toEqual([
		"--ref",
		HEADER,
		"--out-dir",
		`${SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}`,
	]);
	expect(outcome?.acceptance).toBe("REFUSED");
	expect(outcome?.published).toBe(false);
	expect(writes).toEqual([]);
});

test("SDT05-W1-09 the SDT-05 custody guard confines the invocation root to the owning ACT root only", () => {
	const actRoot = SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT;
	const receiptPath = `${actRoot}/invocation-abc/campaign-receipt.json`;
	expect(composedInvocationRootReason("SDT05", receiptPath, `${actRoot}/invocation-abc`)).toBeNull();
	// cross-root: the historical predecessor root is NOT inside this ACT's root
	expect(
		composedInvocationRootReason("SDT05", receiptPath, `${SDT05_COMPOSED_EVIDENCE_ROOT}/campaign`)?.code,
	).toBe("SDT05_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT");
	// the root itself and an escaping path refuse too
	expect(composedInvocationRootReason("SDT05", receiptPath, actRoot)?.code).toBe(
		"SDT05_INVOCATION_ROOT_NOT_UNDER_ACT_ROOT",
	);
	expect(composedInvocationRootReason("SDT05", receiptPath, `${actRoot}/../escape`)?.code).toBe(
		"SDT05_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT",
	);
	expect(composedInvocationRootReason("SDT05", receiptPath, null)?.code).toBe(
		"SDT05_INVOCATION_ROOT_UNCONFINED",
	);
});

test("SDT05-W1-10 the incumbent accepted index acceptances and their CURRENT are conserved", () => {
	for (const id of [ESPC02_SUBJECT_ID, "vtk-kernel.renewal-budget"]) {
		const s = report.subjects.find((x) => x.subjectId === id);
		expect(s?.applicability.status).toBe("CURRENT");
		expect(s?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	}
});
