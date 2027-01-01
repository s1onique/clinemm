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
	computeSdt05ValueImportClosure,
	resolveConfinedOutputDir,
	resolveSdt05CampaignIdentity,
	resolveSdt05HistoricalRequiredInputPaths,
	resolveSdt05HistoricalRosterPaths,
	SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS,
	SDT05_COMPOSED_EVIDENCE_ROOT,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_EXECUTION_OWNER_ACT_ID,
	SDT05_HISTORICAL_SOURCE_INPUTS_154,
	SDT05_SEALED_EXECUTION_ROOTS,
	SDT05_TRANSPORT_EVIDENCE_ROOT,
	SDT05_TRANSPORT_EVIDENCE_ROOT_ENV,
	SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	SDT05_TRANSPORT_EXECUTION_OWNER_ENV,
	sdt05ClosureCompletenessFailures,
} from "../verification/sdt05.composed.campaign.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import {
	composedEvidenceView,
	composedInvocationRootReason,
	composedProvenance,
	evaluateStatus,
	FixtureSnapshot,
	GitSnapshot,
	inputClosureFingerprint,
	SUPPRESSED_OBSERVER,
} from "./freshness-status.ts";
import { deriveRouteAuthority } from "./proof-coverage.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	buildRegistrations,
	ESPC02_REQUIRED_PHASE_SCOPES,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	type Registration,
	SDT05_CANONICAL_SCOPE,
	SDT05_COMPOSED_ENTRYPOINT,
	SDT05_COMPOSED_REQUIRED_INPUTS,
	SDT05_PREDECESSOR_RECEIPT_PATH,
	SDT05_REQUIRED_PHASE_SCOPES,
	SDT05_SUBJECT_ID,
} from "./registrations.ts";
import {
	parseSdt05ComposedReceipt,
	SDT05_COMPOSED_BINDING_KIND,
} from "./sdt05.composed.receipt.ts";
import {
	buildSelectivePlan,
	type EnvironmentPreflight,
	executeSelectivePlan,
	SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT,
	supportedRouteRoster,
	unsupportedClassReason,
} from "./selective-requalify.ts";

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
	const parsed = JSON.parse(text) as {
		schema: string;
		entries: Array<{ subjectId?: unknown }>;
	};
	const kept = parsed.entries.filter(
		(e) => String(e.subjectId) !== SDT05_SUBJECT_ID,
	);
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
	const reg = buildRegistrations().find(
		(r) => r.subjectId === SDT05_SUBJECT_ID,
	);
	if (reg === undefined) throw new Error("SDT-05 registration absent");
	return reg;
}

test("SDT05-W1-01 the shared composed roster admits precisely the SDT-05 subject and conserves ESPC/kernel routes", () => {
	const roster = supportedRouteRoster();
	const composed = roster.filter((r) => r.selectorKind === "composed-proof");
	expect(composed.map((r) => r.subjectId).sort()).toEqual(
		[
			ESPC02_SUBJECT_ID,
			SDT05_SUBJECT_ID,
			"sdt02.revision-safe-formatter",
			"iwad01.initial-work-allocation-determinism",
		].sort(),
	);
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
	const sdt05 = authority.supported.find(
		(r) => r.subjectId === SDT05_SUBJECT_ID,
	);
	expect(sdt05?.selectorKind).toBe("composed-proof");
	expect(sdt05?.declaredScope).toBe(SDT05_CANONICAL_SCOPE);
	expect([...(sdt05?.requiredPhases ?? [])].sort()).toEqual(
		[...SDT05_REQUIRED_PHASE_SCOPES].sort(),
	);
	expect(sdt05?.proofInputs.length).toBe(SDT05_COMPOSED_REQUIRED_INPUTS.length);
	const models = (sdt05?.proofInputs ?? []).filter((i) =>
		i.path.endsWith(".dfy"),
	);
	expect(models.length).toBe(5);
	// The ESPC route keeps its own exact projection (no cross-family drift).
	const espc = authority.supported.find(
		(r) => r.subjectId === ESPC02_SUBJECT_ID,
	);
	expect([...(espc?.requiredPhases ?? [])].sort()).toEqual(
		[...ESPC02_REQUIRED_PHASE_SCOPES].sort(),
	);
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
	expect(composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND)?.subjectId).toBe(
		SDT05_SUBJECT_ID,
	);
	expect(composedProofFamilyFor(ESPC02_COMPOSED_BINDING_KIND)?.subjectId).toBe(
		ESPC02_SUBJECT_ID,
	);
	expect(composedProofFamilyFor("not-a-composed-family")).toBeNull();
	// ACT-CLINEMM-CTX-01-C3 / C8: NINE unique registered composed families now
	// (ESPC-02, SDT-05, SDT-02, IWAD-01, TWL-TL01, IEBC-01-C9, TDI-01-C3,
	// CTX-01-C2, ALM-05).
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(9);
	expect(
		COMPOSED_PROOF_FAMILY_ADAPTERS.filter(
			(a) => a.subjectId === "iebc01.c9.composed",
		).length,
	).toBe(1);
	expect(
		COMPOSED_PROOF_FAMILY_ADAPTERS.filter(
			(a) => a.subjectId === "iwad01.initial-work-allocation-determinism",
		).length,
	).toBe(1);
});

test("SDT05-W1-04 wrong scope/schema/subject/owner and duplicate-or-omitted roster entries refuse the closure", () => {
	const reg = sdt05Registration();
	const binding = reg.binding;
	if (binding === null || binding.kind !== SDT05_COMPOSED_BINDING_KIND) {
		throw new Error("unexpected SDT-05 binding kind");
	}
	const refused = (mutate: (b: typeof binding) => unknown): boolean =>
		!composedProofClosureMatches(reg, mutate(binding) as typeof binding);
	expect(refused((b) => ({ ...b, qualificationScope: "WRONG_SCOPE" }))).toBe(
		true,
	);
	expect(refused((b) => ({ ...b, schema: "WRONG_SCHEMA" }))).toBe(true);
	expect(refused((b) => ({ ...b, schemaVersion: "9.9.9" }))).toBe(true);
	expect(refused((b) => ({ ...b, subjectId: ESPC02_SUBJECT_ID }))).toBe(true);
	expect(
		refused((b) => ({ ...b, executionOwnerAct: SDT05_EXECUTION_OWNER_ACT_ID })),
	).toBe(true);
	expect(
		refused((b) => ({
			...b,
			confinedEvidenceRoot: SDT05_COMPOSED_EVIDENCE_ROOT,
		})),
	).toBe(true);
	// malformed phase roster: reordered / duplicated / shortened
	expect(
		refused((b) => ({ ...b, requiredPhases: [...b.requiredPhases].reverse() })),
	).toBe(true);
	expect(
		refused((b) => ({ ...b, requiredPhases: b.requiredPhases.slice(0, 3) })),
	).toBe(true);
	expect(
		refused((b) => ({
			...b,
			requiredPhases: [
				b.requiredPhases[0]!,
				b.requiredPhases[0]!,
				...b.requiredPhases.slice(1, 3),
			],
		})),
	).toBe(true);
	expect(
		refused((b) => ({ ...b, finalPhaseId: "NOT_THE_DERIVED_FINAL" })),
	).toBe(true);
	// trimmed closure
	expect(
		refused((b) => ({ ...b, requiredInputs: b.requiredInputs.slice(0, 2) })),
	).toBe(true);
	// duplicate path + omission at the SAME count must refuse
	expect(
		refused((b) => ({
			...b,
			requiredInputs: [
				b.requiredInputs[0]!,
				...b.requiredInputs.slice(0, b.requiredInputs.length - 1),
			],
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
	expect(
		composedProofClosureMatches({ ...reg, kind: "GATE_KERNEL" }, binding),
	).toBe(false);
	expect(
		composedProofClosureMatches(
			{ ...reg, declaredScope: "WRONG_SCOPE" },
			binding,
		),
	).toBe(false);
	// A trimmed closure also leaves the executable roster.
	const trimmed: Registration = {
		...reg,
		binding: { ...binding, requiredInputs: binding.requiredInputs.slice(0, 2) },
	};
	expect(unsupportedClassReason(trimmed)?.code).toBe(
		"UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE",
	);
	expect(
		supportedRouteRoster([trimmed]).some(
			(r) => r.subjectId === SDT05_SUBJECT_ID,
		),
	).toBe(false);
});

test("SDT05-W1-05 the incumbent accepted SDT-05 baseline is READ as a valid historical baseline, never an owner/root refusal", () => {
	// The committed baseline comes ONLY through the incumbent ACCEPTED INDEX entry.
	// ACT-CLINEMM-CQ-06-C3-C2-C1: the fresh execution identity is rebound, so the
	// incumbent acceptance is read under its EXACT previously authorized
	// (owner, root) tuple — a valid baseline (CURRENT or STALE), never degraded
	// into an owner/root refusal.
	const committed = report.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	expect(committed?.baseline.valid).toBe(true);
	expect(committed?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	const committedCodes = (committed?.applicability.reasons ?? []).map(
		(r) => r.code,
	);
	expect(committedCodes).not.toContain("SDT05_EXECUTION_OWNER_ACT_MISMATCH");
	expect(committedCodes).not.toContain("SDT05_INVOCATION_ROOT_UNCONFINED");
	expect(committedCodes).not.toContain(
		"SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED",
	);
	expect(["CURRENT", "STALE"]).toContain(committed?.applicability.status ?? "");
	// In-memory pre-acceptance baseline (ONLY the SDT-05 entry removed):
	const sdt05 = notIndexedReport.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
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
	// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the historical read is now a SOURCE-OWNED
	// historical roster read: the predecessor receipt was executed over the
	// conserved 154-path canonical roster, so it stays a valid historical
	// qualification only when that exact roster is supplied by the authorized
	// read context. Without it (the fresh/current roster) the very same bytes
	// refuse, which is the legitimate roster-growth fact — no candidate may use
	// a legacy roster as its required inputs.
	const historicalPaths = resolveSdt05HistoricalRosterPaths(HISTORICAL_READ);
	expect(historicalPaths).not.toBeNull();
	expect(historicalPaths?.length).toBe(
		SDT05_HISTORICAL_SOURCE_INPUTS_154.length,
	);
	const historical = parseSdt05ComposedReceipt(text as string, {
		evidence: composedEvidenceView(base),
		provenance: composedProvenance(base),
		expectedExecutionOwnerAct: SDT05_EXECUTION_OWNER_ACT_ID,
		confinedEvidenceRoot: SDT05_COMPOSED_EVIDENCE_ROOT,
		historicalRequiredInputPaths: historicalPaths ?? undefined,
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
	// A FRESH (current-roster) parse of the same historical bytes refuses on the
	// grown roster too: the old receipt never records the newly required paths.
	const currentRosterParse = parseSdt05ComposedReceipt(text as string, {
		evidence: composedEvidenceView(base),
		provenance: composedProvenance(base),
		expectedExecutionOwnerAct: SDT05_EXECUTION_OWNER_ACT_ID,
		confinedEvidenceRoot: SDT05_COMPOSED_EVIDENCE_ROOT,
	});
	expect(currentRosterParse.acceptanceValid).toBe(false);
	const rosterCodes = currentRosterParse.acceptanceReasons.map((r) => r.code);
	expect(rosterCodes).toContain("SDT05_SOURCE_ROSTER_ENTRY_MISSING");
});

test("SDT05-W1-07 first-candidate admission is explicit and scope-local; a rejected index entry cannot bootstrap", () => {
	// The committed plan follows the committed baseline state: a CURRENT subject is
	// REUSEd without a run, a STALE one is an exact RUN_CANDIDATE; a dry run never
	// executes in either state.
	const committed = report.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	const committedPlan = buildSelectivePlan(report, {
		registrations: buildRegistrations(),
	});
	const committedEntry = committedPlan.entries.find(
		(e) => e.subjectId === SDT05_SUBJECT_ID,
	);
	expect(committedEntry?.supported).toBe(true);
	expect(committedEntry?.selectionAction).toBe(
		committed?.applicability.status === "CURRENT" ? "REUSE" : "RUN_CANDIDATE",
	);
	expect(committedEntry?.willExecute).toBe(false);
	// In-memory pre-acceptance baseline: a dry run never executes.
	const dry = buildSelectivePlan(notIndexedReport, {
		registrations: buildRegistrations(),
	});
	const dryEntry = dry.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(dryEntry?.supported).toBe(true);
	expect(dryEntry?.willExecute).toBe(false);
	expect(dryEntry?.reasons.map((r) => r.code)).toContain(
		"BLOCKED_DRY_RUN_ONLY",
	);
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
					receiptPath:
						".factory/evidence/ACT-CLINEMM-SYNTHETIC-X/campaign/campaign-receipt.json",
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
		new FixtureSnapshot(base, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: indexText },
		}),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const rejectedPlan = buildSelectivePlan(rejectedReport, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const rejectedEntry = rejectedPlan.entries.find(
		(e) => e.subjectId === SDT05_SUBJECT_ID,
	);
	expect(rejectedEntry?.willExecute).toBe(false);
}, 30_000);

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
				receiptText: JSON.stringify({
					schema: "ESPC02_COMPOSED_PROOF_RECEIPT",
					phases: [],
				}),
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
	expect(
		composedInvocationRootReason(
			"SDT05",
			receiptPath,
			`${actRoot}/invocation-abc`,
		),
	).toBeNull();
	// cross-root: the historical predecessor root is NOT inside this ACT's root
	expect(
		composedInvocationRootReason(
			"SDT05",
			receiptPath,
			`${SDT05_COMPOSED_EVIDENCE_ROOT}/campaign`,
		)?.code,
	).toBe("SDT05_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT");
	// the root itself and an escaping path refuse too
	expect(
		composedInvocationRootReason("SDT05", receiptPath, actRoot)?.code,
	).toBe("SDT05_INVOCATION_ROOT_NOT_UNDER_ACT_ROOT");
	expect(
		composedInvocationRootReason("SDT05", receiptPath, `${actRoot}/../escape`)
			?.code,
	).toBe("SDT05_INVOCATION_ROOT_OUTSIDE_ACT_EVIDENCE_ROOT");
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

const HISTORICAL_READ = SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS[0]!;
const HISTORICAL_RECEIPT_PATH = `${HISTORICAL_READ.evidenceRoot}/invocation-4dbbded18877/campaign-receipt.json`;
/** The exact incumbent C3-C2 accepted index entry (historical tuple). */
const HISTORICAL_ACCEPTED_ENTRY = {
	acceptanceId: HISTORICAL_READ.acceptanceId,
	subjectId: SDT05_SUBJECT_ID,
	qualificationScope: SDT05_CANONICAL_SCOPE,
	requestedScope: SDT05_CANONICAL_SCOPE,
	receiptPath: HISTORICAL_RECEIPT_PATH,
	receiptSha256:
		"b1ea2d5e8ae5104cadde4a4a396d7400ac077df77a1f12f0d175594a1fb14574",
	requiredScopes: [...SDT05_REQUIRED_PHASE_SCOPES],
	inputFingerprint:
		"8d2b41a9eb371b10c0f0ef8dc482c9761d8a6837be564616f2c8f396a4469cdd",
	acceptanceState: "ACCEPTED",
	acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
	qualifiedSubjectCommit: HISTORICAL_READ.qualifiedSubjectCommit,
	qualifiedSubjectTree: HISTORICAL_READ.qualifiedSubjectTree,
	supersedesAcceptanceId: null,
};

test("SDT05-W1-11 the historical accepted entry stays a VALID historical baseline and is observed STALE with real changed inputs", () => {
	// SYNTHETIC in-memory index: the committed index with ONLY the SDT-05 row
	// replaced by the exact incumbent C3-C2 acceptance tuple. The receipt bytes and
	// the local Git execution object are REAL and immutable.
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	const parsed = JSON.parse(text as string) as {
		schema: string;
		entries: Record<string, unknown>[];
	};
	const entries = [
		...parsed.entries.filter((e) => e.subjectId !== SDT05_SUBJECT_ID),
		HISTORICAL_ACCEPTED_ENTRY as unknown as Record<string, unknown>,
	];
	const historicalReport = evaluateStatus(
		new FixtureSnapshot(base, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: {
				replaceText: `${JSON.stringify({ schema: parsed.schema, entries }, null, 2)}\n`,
			},
		}),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const sdt05 = historicalReport.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	expect(sdt05?.baseline.valid).toBe(true);
	expect(sdt05?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(sdt05?.baseline.selection.acceptanceId).toBe(
		HISTORICAL_READ.acceptanceId,
	);
	expect(sdt05?.baseline.selectedReceiptPath).toBe(HISTORICAL_RECEIPT_PATH);
	expect(sdt05?.applicability.status).toBe("STALE");
	const codes = (sdt05?.applicability.reasons ?? []).map((r) => r.code);
	// The stale cause is the REAL changed production inputs, never an owner/root refusal.
	expect(codes).toContain("INPUT_CHANGED");
	expect(codes).not.toContain("SDT05_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).not.toContain("SDT05_INVOCATION_ROOT_UNCONFINED");
	expect(codes).not.toContain("SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED");
	// The stale plan for that exact subject is RUN_CANDIDATE, never DIAGNOSE/UNKNOWN/REUSE.
	const plan = buildSelectivePlan(historicalReport, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const entry = plan.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(entry?.supported).toBe(true);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(
		plan.entries.filter((e) => e.willExecute).map((e) => e.subjectId),
	).toEqual([SDT05_SUBJECT_ID]);
});

test("SDT05-W1-12 the accepted-read context resolves the EXACT historical tuple, the fresh tuple, and refuses mismatches", () => {
	const adapter = composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND);
	expect(adapter?.resolveAcceptedReadContext).toBeDefined();
	const resolve = adapter!.resolveAcceptedReadContext!;
	// Historical tuple: exact acceptance + receipt root + execution commit/tree.
	const historical = resolve({
		acceptanceId: HISTORICAL_READ.acceptanceId,
		receiptPath: HISTORICAL_RECEIPT_PATH,
		qualifiedSubjectCommit: HISTORICAL_READ.qualifiedSubjectCommit,
		qualifiedSubjectTree: HISTORICAL_READ.qualifiedSubjectTree,
	});
	expect(historical.ok).toBe(true);
	if (historical.ok) {
		expect(historical.context.executionOwnerAct).toBe(
			HISTORICAL_READ.executionOwnerAct,
		);
		expect(historical.context.confinedEvidenceRoot).toBe(
			HISTORICAL_READ.evidenceRoot,
		);
	}
	// Wrong execution subject (commit or tree) refuses the historical context.
	expect(
		resolve({
			acceptanceId: HISTORICAL_READ.acceptanceId,
			receiptPath: HISTORICAL_RECEIPT_PATH,
			qualifiedSubjectCommit: HEADER,
			qualifiedSubjectTree: HISTORICAL_READ.qualifiedSubjectTree,
		}).ok,
	).toBe(false);
	expect(
		resolve({
			acceptanceId: HISTORICAL_READ.acceptanceId,
			receiptPath: HISTORICAL_RECEIPT_PATH,
			qualifiedSubjectCommit: HISTORICAL_READ.qualifiedSubjectCommit,
			qualifiedSubjectTree: "0".repeat(40),
		}).ok,
	).toBe(false);
	// Tampered / foreign receipt root for the historical acceptance refuses.
	expect(
		resolve({
			acceptanceId: HISTORICAL_READ.acceptanceId,
			receiptPath: `${HISTORICAL_READ.evidenceRoot}-forged/invocation-4dbbded18877/campaign-receipt.json`,
			qualifiedSubjectCommit: HISTORICAL_READ.qualifiedSubjectCommit,
			qualifiedSubjectTree: HISTORICAL_READ.qualifiedSubjectTree,
		}).ok,
	).toBe(false);
	// MIXED context: historical acceptance id with a receipt under THIS act's fresh
	// root never falls back to the fresh identity.
	expect(
		resolve({
			acceptanceId: HISTORICAL_READ.acceptanceId,
			receiptPath: `${SDT05_TRANSPORT_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}/campaign-receipt.json`,
			qualifiedSubjectCommit: HEADER,
			qualifiedSubjectTree: "0".repeat(40),
		}).ok,
	).toBe(false);
	// Fresh acceptance: a NEW acceptance id with the receipt inside THIS act's root
	// is read under the fresh (owner, root) pair.
	const fresh = resolve({
		acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-freshcandidate",
		receiptPath: `${SDT05_TRANSPORT_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}/campaign-receipt.json`,
		qualifiedSubjectCommit: HEADER,
		qualifiedSubjectTree: "0".repeat(40),
	});
	expect(fresh.ok).toBe(true);
	if (fresh.ok) {
		expect(fresh.context.executionOwnerAct).toBe(
			SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		);
		expect(fresh.context.confinedEvidenceRoot).toBe(
			SDT05_TRANSPORT_EVIDENCE_ROOT,
		);
	}
	// A fresh acceptance pointing into a sealed historical root refuses.
	expect(
		resolve({
			acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-freshcandidate",
			receiptPath: HISTORICAL_RECEIPT_PATH,
			qualifiedSubjectCommit: HEADER,
			qualifiedSubjectTree: "0".repeat(40),
		}).ok,
	).toBe(false);
	// The other family keeps its own incumbent read semantics (no custom tuple).
	expect(
		composedProofFamilyFor(ESPC02_COMPOSED_BINDING_KIND)
			?.resolveAcceptedReadContext,
	).toBeUndefined();
});

test("SDT05-W1-13 fresh execution admits ONLY the exact authorized complete (owner, root) pair", () => {
	const authorized = resolveSdt05CampaignIdentity({
		[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]:
			SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
	});
	expect(authorized.ok).toBe(true);
	if (authorized.ok) {
		expect(authorized.executionOwnerAct).toBe(
			SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		);
		expect(authorized.evidenceRoot).toBe(SDT05_TRANSPORT_EVIDENCE_ROOT);
	}
	const refused = (env: Record<string, string>): boolean =>
		!resolveSdt05CampaignIdentity(env).ok;
	// missing / incomplete pair
	expect(refused({})).toBe(true);
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		}),
	).toBe(true);
	expect(
		refused({
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
		}),
	).toBe(true);
	// old (historical) owner / old sealed root / sealed source root
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: HISTORICAL_READ.executionOwnerAct,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: HISTORICAL_READ.evidenceRoot,
		}),
	).toBe(true);
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: SDT05_EXECUTION_OWNER_ACT_ID,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_COMPOSED_EVIDENCE_ROOT,
		}),
	).toBe(true);
	// MIXED: new owner with an old/foreign root, and old owner with the new root
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: HISTORICAL_READ.evidenceRoot,
		}),
	).toBe(true);
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: HISTORICAL_READ.executionOwnerAct,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
		}),
	).toBe(true);
	// FOREIGN owner with the authorized root
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: "ACT-CLINEMM-FOREIGN-01",
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
		}),
	).toBe(true);
});

test("SDT05-W1-14 a fresh SDT-05 write is refused inside every sealed historical root and admitted only in THIS act's root", () => {
	for (const sealed of SDT05_SEALED_EXECUTION_ROOTS) {
		const r = resolveConfinedOutputDir(
			REPO_ROOT,
			`${sealed}/invocation-${HEADER.slice(0, 12)}`,
			SDT05_TRANSPORT_EVIDENCE_ROOT,
		);
		expect(r.ok).toBe(false);
		if (!r.ok) {
			const joined = r.reasons.join(",");
			expect(
				/OUT_DIR_INSIDE_SEALED_ROOT|OUT_DIR_OUTSIDE_ACT_OWNED_ROOT/.test(
					joined,
				),
			).toBe(true);
		}
	}
	// The frozen predecessor custody roots stay refused too.
	const frozen = resolveConfinedOutputDir(
		REPO_ROOT,
		".factory/evidence/ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01/campaign",
		SDT05_TRANSPORT_EVIDENCE_ROOT,
	);
	expect(frozen.ok).toBe(false);
	// THIS act's own fresh invocation subdir IS admitted (unique probe; no writes).
	const probe = `${SDT05_TRANSPORT_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}-control-probe`;
	const ok = resolveConfinedOutputDir(
		REPO_ROOT,
		probe,
		SDT05_TRANSPORT_EVIDENCE_ROOT,
	);
	expect(ok.ok).toBe(true);
	// An escape / the root itself refuse.
	expect(
		resolveConfinedOutputDir(
			REPO_ROOT,
			SDT05_TRANSPORT_EVIDENCE_ROOT,
			SDT05_TRANSPORT_EVIDENCE_ROOT,
		).ok,
	).toBe(false);
	expect(
		resolveConfinedOutputDir(
			REPO_ROOT,
			`${SDT05_TRANSPORT_EVIDENCE_ROOT}/../escape`,
			SDT05_TRANSPORT_EVIDENCE_ROOT,
		).ok,
	).toBe(false);
});

// ============================================================================
// ACT-CLINEMM-CQ-06-C3-C2-C2 — POST-SDT06 INTEGRATION REBINDING DISCRIMINATORS.
// The prior renewal (C3-C2-C1) is now a HISTORICAL READ context and a SEALED
// custody root; the fresh execution identity is rebound to THIS act.
// ============================================================================

/** The exact incumbent C3-C2-C1 tuple appended as the new historical read. */
const INCUMBENT_READ = SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS.find(
	(ctx) =>
		ctx.acceptanceId === "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-ef133c87c4c1",
)!;
const PRIOR_RENEWAL_ROOT =
	".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C1-SDT05-POST-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01";

test("SDT05-W1-15 the incumbent C3-C2-C1 tuple is the appended historical read context with exact bound values", () => {
	expect(INCUMBENT_READ.executionOwnerAct).toBe(
		"ACT-CLINEMM-CQ-06-C3-C2-C1-SDT05-POST-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
	);
	expect(INCUMBENT_READ.evidenceRoot).toBe(PRIOR_RENEWAL_ROOT);
	expect(INCUMBENT_READ.qualifiedSubjectCommit).toBe(
		"9fd173b2510f746b57b3b80ca026e02c24dc6556",
	);
	expect(INCUMBENT_READ.qualifiedSubjectTree).toBe(
		"b3d12f3cfed8f82e88e6ace22a2b9bd3f0d9b581",
	);
	// The older historical 436e17d5ebc5 tuple is retained, untouched.
	const older = SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS.find(
		(ctx) =>
			ctx.acceptanceId === "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-436e17d5ebc5",
	);
	expect(older?.qualifiedSubjectCommit).toBe(
		"4dbbded18877b9bec7736694914fa7491f24d2ae",
	);
	// The prior renewal root is SEALED custody, never a fresh write destination.
	expect(
		(SDT05_SEALED_EXECUTION_ROOTS as readonly string[]).includes(
			PRIOR_RENEWAL_ROOT,
		),
	).toBe(true);
	// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the C3-C2-C2 renewal root is now ALSO sealed
	// custody and the fresh execution identity is rebound to the C3-C2-C3
	// dependency act only (no obsolete authority).
	expect(
		(SDT05_SEALED_EXECUTION_ROOTS as readonly string[]).includes(
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C2-SDT05-POST-SDT06-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		),
	).toBe(true);
	expect(SDT05_TRANSPORT_EVIDENCE_ROOT).not.toBe(PRIOR_RENEWAL_ROOT);
	expect(SDT05_TRANSPORT_EVIDENCE_ROOT).toBe(
		SELECTIVE_SDT05_TRANSPORT_EVIDENCE_ROOT,
	);
	// ACT-CLINEMM-CQ-06-C4-C3-C3 — the C3-C2-C3 acceptance root is now ALSO sealed
	// custody and the fresh execution identity is rebound to THIS act only.
	expect(
		(SDT05_SEALED_EXECUTION_ROOTS as readonly string[]).includes(
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C2-C3-SDT05-POST-SDT03-INTEGRATION-REQUALIFICATION-AND-SUPERSESSION-01",
		),
	).toBe(true);
	expect(SDT05_TRANSPORT_EVIDENCE_ROOT).toBe(
		".factory/evidence/ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01",
	);
	expect(SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID).toBe(
		"ACT-CLINEMM-CQ-06-C4-C3-C3-SDT02-SDT05-INTEGRATED-DRIFT-RENEWAL-AND-ELEVEN-SUBJECT-ACTIVATION-01",
	);
});

test("SDT05-W1-16 the incumbent C3-C2-C1 accepted receipt stays a VALID historical STALE baseline (not UNKNOWN) after the rebind", () => {
	// SYNTHETIC in-memory index: the committed index with ONLY the SDT-05 row
	// replaced by the exact incumbent C3-C2-C1 acceptance tuple (now a historical
	// read context). Its receipt bytes and local Git execution object are REAL.
	// Read under ITS OWN exact tuple it is a valid historical baseline observed
	// STALE on real input drift — never UNKNOWN due to the owner change and never
	// an owner/root refusal.
	const incumbentEntry = {
		acceptanceId: INCUMBENT_READ.acceptanceId,
		subjectId: SDT05_SUBJECT_ID,
		qualificationScope: SDT05_CANONICAL_SCOPE,
		requestedScope: SDT05_CANONICAL_SCOPE,
		receiptPath: `${INCUMBENT_READ.evidenceRoot}/invocation-9fd173b2510f/campaign-receipt.json`,
		receiptSha256:
			"5df9cc8e94d9007c760d2ee21487824bd09259ce4f647c03d7a2e3cbcdb73cb7",
		requiredScopes: [...SDT05_REQUIRED_PHASE_SCOPES],
		inputFingerprint:
			"502a371cc5651e30f51cfc1615c806b0ff6b8eb5de36cca2a4afa971b3b89dcf",
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
		qualifiedSubjectCommit: INCUMBENT_READ.qualifiedSubjectCommit,
		qualifiedSubjectTree: INCUMBENT_READ.qualifiedSubjectTree,
		supersedesAcceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-436e17d5ebc5",
	};
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	const parsed = JSON.parse(text as string) as {
		schema: string;
		entries: Record<string, unknown>[];
	};
	const entries = [
		...parsed.entries.filter((e) => e.subjectId !== SDT05_SUBJECT_ID),
		incumbentEntry as unknown as Record<string, unknown>,
	];
	const incumbentReport = evaluateStatus(
		new FixtureSnapshot(base, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: {
				replaceText: `${JSON.stringify({ schema: parsed.schema, entries }, null, 2)}\n`,
			},
		}),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const incumbent = incumbentReport.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	expect(incumbent?.baseline.valid).toBe(true);
	expect(incumbent?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(incumbent?.baseline.selection.acceptanceId).toBe(
		INCUMBENT_READ.acceptanceId,
	);
	expect(incumbent?.applicability.status).toBe("STALE");
	const codes = (incumbent?.applicability.reasons ?? []).map((r) => r.code);
	expect(codes).toContain("INPUT_CHANGED");
	expect(codes).not.toContain("SDT05_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).not.toContain("SDT05_INVOCATION_ROOT_UNCONFINED");
	expect(codes).not.toContain("SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED");
	// The stale plan for the incumbent subject is RUN_CANDIDATE, never DIAGNOSE/UNKNOWN.
	const plan = buildSelectivePlan(incumbentReport, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const entry = plan.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(entry?.supported).toBe(true);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(
		plan.entries.filter((e) => e.willExecute).map((e) => e.subjectId),
	).toEqual([SDT05_SUBJECT_ID]);
	// The committed index selects the SUPERSEDING successor once it exists. The
	// disciminator is deterministic against the live state, never a blind number:
	// while the committed row is still the incumbent read context the grown roster
	// keeps it STALE (never CURRENT); once a genuine successor is accepted the
	// same subject must be CURRENT and REUSEd.
	const committed = report.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	expect(committed?.baseline.valid).toBe(true);
	expect(committed?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	const committedCodes = (committed?.applicability.reasons ?? []).map(
		(r) => r.code,
	);
	const committedId = committed?.baseline.selection.acceptanceId ?? "";
	const isHistoricalRead = SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS.some(
		(ctx) => ctx.acceptanceId === committedId,
	);
	if (isHistoricalRead) {
		// Not yet superseded by a fresh acceptance of THIS act: the previously
		// accepted receipt is an honest STALE baseline over the grown current
		// roster, and the stale cause is real input drift — never a roster refusal.
		expect(committed?.applicability.status).toBe("STALE");
		expect(committedCodes).toContain("INPUT_CHANGED");
		expect(committedCodes).not.toContain("SDT05_SOURCE_ROSTER_ENTRY_MISSING");
		expect(committedCodes).not.toContain(
			"ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE",
		);
	} else {
		// A genuine fresh successor is accepted: the subject must be CURRENT and
		// REUSEd without any new execution.
		expect(committed?.applicability.status).toBe("CURRENT");
		const reuse = buildSelectivePlan(report, {
			registrations: buildRegistrations(),
		});
		const reused = reuse.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
		expect(reused?.selectionAction).toBe("REUSE");
	}
});

test("SDT05-W1-17 the incumbent historical read tuple refuses on wrong root/commit/tree/acceptance and never falls back to the fresh identity", () => {
	const adapter = composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND);
	expect(adapter?.resolveAcceptedReadContext).toBeDefined();
	const resolve = adapter!.resolveAcceptedReadContext!;
	const receiptPath = `${INCUMBENT_READ.evidenceRoot}/invocation-9fd173b2510f/campaign-receipt.json`;
	// Exact tuple resolves to the incumbent historical (owner, root).
	const exact = resolve({
		acceptanceId: INCUMBENT_READ.acceptanceId,
		receiptPath,
		qualifiedSubjectCommit: INCUMBENT_READ.qualifiedSubjectCommit,
		qualifiedSubjectTree: INCUMBENT_READ.qualifiedSubjectTree,
	});
	expect(exact.ok).toBe(true);
	if (exact.ok) {
		expect(exact.context.executionOwnerAct).toBe(
			INCUMBENT_READ.executionOwnerAct,
		);
		expect(exact.context.confinedEvidenceRoot).toBe(
			INCUMBENT_READ.evidenceRoot,
		);
	}
	// wrong commit / wrong tree refuse.
	expect(
		resolve({
			acceptanceId: INCUMBENT_READ.acceptanceId,
			receiptPath,
			qualifiedSubjectCommit: HEADER,
			qualifiedSubjectTree: INCUMBENT_READ.qualifiedSubjectTree,
		}).ok,
	).toBe(false);
	expect(
		resolve({
			acceptanceId: INCUMBENT_READ.acceptanceId,
			receiptPath,
			qualifiedSubjectCommit: INCUMBENT_READ.qualifiedSubjectCommit,
			qualifiedSubjectTree: "0".repeat(40),
		}).ok,
	).toBe(false);
	// forged root refuses.
	expect(
		resolve({
			acceptanceId: INCUMBENT_READ.acceptanceId,
			receiptPath: `${INCUMBENT_READ.evidenceRoot}-forged/invocation-9fd173b2510f/campaign-receipt.json`,
			qualifiedSubjectCommit: INCUMBENT_READ.qualifiedSubjectCommit,
			qualifiedSubjectTree: INCUMBENT_READ.qualifiedSubjectTree,
		}).ok,
	).toBe(false);
	// MIXED: incumbent acceptance id with a receipt under the fresh root never
	// falls back to the fresh identity.
	expect(
		resolve({
			acceptanceId: INCUMBENT_READ.acceptanceId,
			receiptPath: `${SDT05_TRANSPORT_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}/campaign-receipt.json`,
			qualifiedSubjectCommit: INCUMBENT_READ.qualifiedSubjectCommit,
			qualifiedSubjectTree: INCUMBENT_READ.qualifiedSubjectTree,
		}).ok,
	).toBe(false);
	// A fresh acceptance id pointing into the sealed prior renewal root refuses.
	expect(
		resolve({
			acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-freshsuccessor",
			receiptPath,
			qualifiedSubjectCommit: HEADER,
			qualifiedSubjectTree: "0".repeat(40),
		}).ok,
	).toBe(false);
});

test("SDT05-W1-18 the rebound fresh owner/root pair is admitted, and old/mixed/foreign/sealed pairs are refused", () => {
	// The exact NEW fresh pair passes.
	const authorized = resolveSdt05CampaignIdentity({
		[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]:
			SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
		[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
	});
	expect(authorized.ok).toBe(true);
	const refused = (env: Record<string, string>): boolean =>
		!resolveSdt05CampaignIdentity(env).ok;
	// OLD (now historical) pair — the previous renewal's owner/root — is refused.
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: INCUMBENT_READ.executionOwnerAct,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: INCUMBENT_READ.evidenceRoot,
		}),
	).toBe(true);
	// MIXED: new owner with the OLD root, and old owner with the NEW root.
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]:
				SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: INCUMBENT_READ.evidenceRoot,
		}),
	).toBe(true);
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: INCUMBENT_READ.executionOwnerAct,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
		}),
	).toBe(true);
	// FOREIGN owner with the authorized root.
	expect(
		refused({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: "ACT-CLINEMM-FOREIGN-01",
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: SDT05_TRANSPORT_EVIDENCE_ROOT,
		}),
	).toBe(true);
	// A fresh write inside the sealed prior renewal root refuses at the confined-dir guard.
	const sealedWrite = resolveConfinedOutputDir(
		REPO_ROOT,
		`${PRIOR_RENEWAL_ROOT}/invocation-${HEADER.slice(0, 12)}`,
		SDT05_TRANSPORT_EVIDENCE_ROOT,
	);
	expect(sealedWrite.ok).toBe(false);
	if (!sealedWrite.ok) {
		const joined = sealedWrite.reasons.join(",");
		expect(
			/OUT_DIR_INSIDE_SEALED_ROOT|OUT_DIR_OUTSIDE_ACT_OWNED_ROOT/.test(joined),
		).toBe(true);
	}
});

// ============================================================================
// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — HISTORICAL ROSTER RENEWAL DISCRIMINATORS.
// The current roster GREW by two real closure paths; the incumbent accepted
// baseline must stay a VALID historical qualification under its own conserved
// 154-path closure while its CURRENT applicability is decided over all 156.
// ============================================================================

/** The exact incumbent C3-C2-C2 tuple now appended as a historical read. */
const C2C2_READ = SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS.find(
	(ctx) =>
		ctx.acceptanceId === "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-7ef732059c02",
)!;
const C2C2_RECEIPT_PATH = `${C2C2_READ.evidenceRoot}/invocation-5adf4dfc2244/campaign-receipt.json`;
/** The two genuinely new current closure paths (roster growth, not a reversal). */
const NEW_CLOSURE_PATHS = [
	"apps/vscode/src/sdk/workspace-read-composition-decision.ts",
	"apps/vscode/src/sdk/workspace-read-composition.ts",
] as const;

test("SDT05-W1-19 the current roster is the conserved 154-path historical prefix PLUS the two real new closure paths", () => {
	// ONE source-owned roster authority: the current roster is DERIVED, never a copy.
	expect(SDT05_HISTORICAL_SOURCE_INPUTS_154.length).toBe(154);
	expect(SDT05_COMPOSED_SOURCE_INPUTS.length).toBe(156);
	expect(SDT05_COMPOSED_SOURCE_INPUTS.slice(0, 154)).toEqual([
		...SDT05_HISTORICAL_SOURCE_INPUTS_154,
	]);
	const added = SDT05_COMPOSED_SOURCE_INPUTS.slice(154);
	expect(added.map((s) => s.path)).toEqual([...NEW_CLOSURE_PATHS]);
	for (const spec of added)
		expect(spec.role).toBe("value-import:extension-sdk");
	// No duplicate path, no omitted historical path.
	const paths = SDT05_COMPOSED_SOURCE_INPUTS.map((s) => s.path);
	expect(new Set(paths).size).toBe(paths.length);
	for (const spec of SDT05_HISTORICAL_SOURCE_INPUTS_154)
		expect(paths).toContain(spec.path);
	// The conserved historical roster is resolved ONLY from source-owned metadata.
	expect(
		resolveSdt05HistoricalRequiredInputPaths(
			"SDT05_HISTORICAL_SOURCE_INPUTS_154",
		)?.length,
	).toBe(154);
	expect(resolveSdt05HistoricalRequiredInputPaths("UNKNOWN_ROSTER")).toBeNull();
	expect(resolveSdt05HistoricalRosterPaths(C2C2_READ)?.length).toBe(154);
	// The ACTUAL current value-import closure has zero missing members.
	const discovered = computeSdt05ValueImportClosure(REPO_ROOT);
	expect(discovered.length).toBe(132);
	expect(sdt05ClosureCompletenessFailures(REPO_ROOT)).toEqual([]);
	for (const rel of NEW_CLOSURE_PATHS) expect(discovered).toContain(rel);
});

test("SDT05-W1-20 the incumbent C3-C2-C2 baseline is a VALID historical qualification over its 154-path closure, observed STALE on the grown current roster", () => {
	// SYNTHETIC in-memory index: the committed index with ONLY the SDT-05 row
	// replaced by the exact C3-C2-C2 acceptance tuple (now a historical read
	// context over the conserved 154-path roster). Its receipt bytes and local
	// Git execution object are REAL. The honest current applicability axis runs
	// over ALL 156 current required inputs: it must be STALE with the real drift
	// and the explicit newly-required-but-unrecorded paths — never UNKNOWN, never
	// CURRENT.
	const c2c2Entry = {
		acceptanceId: C2C2_READ.acceptanceId,
		subjectId: SDT05_SUBJECT_ID,
		qualificationScope: SDT05_CANONICAL_SCOPE,
		requestedScope: SDT05_CANONICAL_SCOPE,
		receiptPath: C2C2_RECEIPT_PATH,
		receiptSha256:
			"dbaafeb8cede0e5c8f4afad3bc0416cdb6a9f684cea2e7a0a1ceedce772b9040",
		requiredScopes: [...SDT05_REQUIRED_PHASE_SCOPES],
		inputFingerprint:
			"99dd61d2387eb8978f695893e3024e6188507aef8ac0f2f5343ca395ee02a63e",
		acceptanceState: "ACCEPTED",
		acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
		qualifiedSubjectCommit: C2C2_READ.qualifiedSubjectCommit,
		qualifiedSubjectTree: C2C2_READ.qualifiedSubjectTree,
		supersedesAcceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-ef133c87c4c1",
	};
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	const parsedIndex = JSON.parse(indexText) as {
		schema: string;
		entries: Record<string, unknown>[];
	};
	const entries = [
		...parsedIndex.entries.filter((e) => e.subjectId !== SDT05_SUBJECT_ID),
		c2c2Entry as unknown as Record<string, unknown>,
	];
	const c2c2Report = evaluateStatus(
		new FixtureSnapshot(base, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: {
				replaceText: `${JSON.stringify({ schema: parsedIndex.schema, entries }, null, 2)}\n`,
			},
		}),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const committed = c2c2Report.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	expect(committed?.baseline.valid).toBe(true);
	expect(committed?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(committed?.baseline.selection.acceptanceId).toBe(
		C2C2_READ.acceptanceId,
	);
	expect(committed?.baseline.selectedReceiptPath).toBe(C2C2_RECEIPT_PATH);
	expect(committed?.applicability.status).toBe("STALE");
	const codes = (committed?.applicability.reasons ?? []).map((r) => r.code);
	expect(codes).toContain("INPUT_CHANGED");
	// The roster growth itself is an explicit current-required axis.
	expect(codes).toContain("LEGACY_UNRECORDED_REQUIRED_INPUTS");
	const unrecorded = (committed?.applicability.reasons ?? []).find(
		(r) => r.code === "LEGACY_UNRECORDED_REQUIRED_INPUTS",
	);
	for (const rel of NEW_CLOSURE_PATHS)
		expect(unrecorded?.detail ?? "").toContain(rel);
	// No UNKNOWN / refusal cause from the historical roster read.
	expect(codes).not.toContain("SDT05_SOURCE_ROSTER_ENTRY_MISSING");
	expect(codes).not.toContain("SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED");
	expect(codes).not.toContain("ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE");
	expect(codes).not.toContain("ACCEPTED_RECEIPT_INPUT_FINGERPRINT_MISMATCH");
	expect(codes).not.toContain("SDT05_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).not.toContain("SDT05_INVOCATION_ROOT_UNCONFINED");
	// The STALE plan is an honest RUN_CANDIDATE on the registered composed route.
	const plan = buildSelectivePlan(c2c2Report, {
		selected: [SDT05_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const entry = plan.entries.find((e) => e.subjectId === SDT05_SUBJECT_ID);
	expect(entry?.supported).toBe(true);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	// The registered composed route is unchanged by the roster growth.
	const route = supportedRouteRoster().find(
		(r) => r.subjectId === SDT05_SUBJECT_ID,
	);
	expect(route?.selectorKind).toBe("composed-proof");
});

test("SDT05-W1-21 the original CQ index fingerprint is reproducible ONLY over the authorized historical roster", () => {
	const text = base.readText(C2C2_RECEIPT_PATH);
	expect(text).not.toBeNull();
	const historicalPaths = resolveSdt05HistoricalRosterPaths(C2C2_READ) ?? [];
	const historical = parseSdt05ComposedReceipt(text as string, {
		evidence: composedEvidenceView(base),
		provenance: composedProvenance(base),
		expectedExecutionOwnerAct: C2C2_READ.executionOwnerAct,
		expectedExecutionSubject: {
			commit: C2C2_READ.qualifiedSubjectCommit,
			tree: C2C2_READ.qualifiedSubjectTree,
		},
		confinedEvidenceRoot: C2C2_READ.evidenceRoot,
		historicalRequiredInputPaths: historicalPaths,
	});
	expect(historical.acceptanceReasons).toEqual([]);
	expect(historical.acceptanceValid).toBe(true);
	// The repository's OWN exported fingerprint function reproduces the accepted
	// index value over EXACTLY the historical 154-path roster.
	const fingerprint = inputClosureFingerprint(
		historical.recordedInputs,
		historicalPaths,
	);
	expect(fingerprint).toBe(
		"99dd61d2387eb8978f695893e3024e6188507aef8ac0f2f5343ca395ee02a63e",
	);
	// Over the CURRENT roster the same receipt yields NO fingerprint (unrecorded
	// required paths), so a fresh candidate can never reuse it.
	expect(
		inputClosureFingerprint(
			historical.recordedInputs,
			SDT05_COMPOSED_REQUIRED_INPUTS.map((i) => i.path),
		),
	).toBeNull();
});

test("SDT05-W1-22 the historical read refuses a wrong tuple, digest, roster or fabricated currentness and never degrades a STALE baseline into CURRENT", () => {
	const adapter = composedProofFamilyFor(SDT05_COMPOSED_BINDING_KIND);
	const resolve = adapter!.resolveAcceptedReadContext!;
	const okSelection = {
		acceptanceId: C2C2_READ.acceptanceId,
		receiptPath: C2C2_RECEIPT_PATH,
		qualifiedSubjectCommit: C2C2_READ.qualifiedSubjectCommit,
		qualifiedSubjectTree: C2C2_READ.qualifiedSubjectTree,
	};
	const resolved = resolve(okSelection);
	expect(resolved.ok).toBe(true);
	if (resolved.ok) {
		expect(resolved.context.executionOwnerAct).toBe(
			C2C2_READ.executionOwnerAct,
		);
		expect(resolved.context.confinedEvidenceRoot).toBe(C2C2_READ.evidenceRoot);
		// The trusted path set is the conserved historical roster, never the current one.
		expect(resolved.context.historicalRequiredInputPaths?.length).toBe(154);
	}
	// Wrong commit / tree / root / unknown acceptance all refuse.
	expect(resolve({ ...okSelection, qualifiedSubjectCommit: HEADER }).ok).toBe(
		false,
	);
	expect(
		resolve({ ...okSelection, qualifiedSubjectTree: "0".repeat(40) }).ok,
	).toBe(false);
	expect(
		resolve({
			...okSelection,
			receiptPath: `${C2C2_READ.evidenceRoot}-forged/invocation-5adf4dfc2244/campaign-receipt.json`,
		}).ok,
	).toBe(false);
	expect(
		resolve({
			...okSelection,
			acceptanceId: "ACC-CQ03-SDT05-EXACT-CONTENT-SEARCH-unknown00",
		}).ok,
	).toBe(false);
	// An unknown historical roster identity refuses CLOSED (no arbitrary fallback).
	expect(
		resolveSdt05HistoricalRequiredInputPaths(
			"SDT05_HISTORICAL_SOURCE_INPUTS_999",
		),
	).toBeNull();
	// Fabricated currentness: an index entry that claims the grown roster while
	// carrying the old receipt digest refuses — it never becomes CURRENT.
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	const parsedIndex = JSON.parse(indexText) as {
		schema: string;
		entries: Record<string, unknown>[];
	};
	const tampered = parsedIndex.entries.map((e) =>
		e.subjectId === SDT05_SUBJECT_ID
			? { ...e, receiptSha256: "a".repeat(64) }
			: e,
	);
	const tamperedReport = evaluateStatus(
		new FixtureSnapshot(base, {
			[ACCEPTED_RECEIPT_INDEX_PATH]: {
				replaceText: `${JSON.stringify({ schema: parsedIndex.schema, entries: tampered }, null, 2)}\n`,
			},
		}),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const tamperedSdt05 = tamperedReport.subjects.find(
		(s) => s.subjectId === SDT05_SUBJECT_ID,
	);
	expect(tamperedSdt05?.applicability.status).not.toBe("CURRENT");
	// A DECLARED roster that omits / duplicates a required path refuses the closure.
	const reg = sdt05Registration();
	const binding = reg.binding;
	if (binding === null || binding.kind !== SDT05_COMPOSED_BINDING_KIND) {
		throw new Error("unexpected SDT-05 binding kind");
	}
	const omitted = composedProofClosureMatches(reg, {
		...binding,
		requiredInputs: binding.requiredInputs.filter(
			(i) => i.path !== NEW_CLOSURE_PATHS[0],
		),
	});
	expect(omitted).toBe(false);
	const duplicated = composedProofClosureMatches(reg, {
		...binding,
		requiredInputs: [
			...binding.requiredInputs,
			binding.requiredInputs[binding.requiredInputs.length - 1]!,
		],
	});
	expect(duplicated).toBe(false);
	// The old (now sealed) write pair never authorizes a fresh write.
	expect(
		resolveSdt05CampaignIdentity({
			[SDT05_TRANSPORT_EXECUTION_OWNER_ENV]: C2C2_READ.executionOwnerAct,
			[SDT05_TRANSPORT_EVIDENCE_ROOT_ENV]: C2C2_READ.evidenceRoot,
		}).ok,
	).toBe(false);
});
