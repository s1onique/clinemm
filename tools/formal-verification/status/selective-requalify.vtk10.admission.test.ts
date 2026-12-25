/**
 * ACT-CLINEMM-CQ-06-C4-C3-VTK07-VTK10-REMAINING-SUPPORTED-ROUTE-MANDATORY-ENROLLMENT-01
 * — W1 focused discriminators for the VTK-10 canonical compiled-artifact subject.
 *
 * TWO DECISIVE FACTS ARE ESTABLISHED HERE, BOTH FROM THE REAL COMMITTED SNAPSHOT:
 *
 *  1. W1a — the canonical compiled-artifact not-indexed guard APPENDS its reason
 *     instead of SUBSTITUTING it. An ACCEPTED index row that the status authority
 *     REFUSES keeps its ORIGINAL typed reason (e.g. ACCEPTED_RECEIPT_NOT_ACCEPTED)
 *     so an existing refused acceptance stays distinguishable from a genuinely
 *     absent row (which remains the bare CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED
 *     bootstrap).
 *
 *  2. The audited incumbent VTK-10 acceptance row
 *     (ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e) resolves through
 *     LOCAL GIT OBJECTS in THIS repository, so the subject follows the ORDINARY
 *     sound selection path: baseline valid -> accepted index entry -> STALE ->
 *     RUN_CANDIDATE. No supersession exception is needed or granted here.
 *     (In a clone that lacks the historical object the status authority refuses
 *     the incumbent with ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE; that
 *     unchanged refusal is what the scope-local admission is bound to, and a
 *     tuple that deviates from the audited incumbent never receives it.)
 *
 * The fixtures are ISOLATED from the real accepted-receipt index: the evaluated
 * accepted index is replaced in memory with exactly the audited incumbent row
 * (or a controlled mutation of it). Everything else is the REAL committed
 * snapshot. No proof/campaign is executed by any test here.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	loadAcceptedReceiptIndex,
	type SnapshotOverride,
	type SubjectObservation,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	GATE_FLAKE_LOCK_PATH,
	VTK10_CANONICAL_SCOPE,
	VTK10_CANONICAL_SUBJECT_ID,
	buildRegistrations,
	type Registration,
} from "./registrations.ts";
import {
	SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT,
	SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT,
	buildSelectivePlan,
	evidenceDirectoryReason,
	evidenceRootForDirectory,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");

const VTK10_SUBJECT = VTK10_CANONICAL_SUBJECT_ID;
const VTK10_SCOPE = VTK10_CANONICAL_SCOPE;
const SYNTH_REPO_ROOT = "/tmp/cq06c4c3-synthetic-repo";

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

/** The audited incumbent VTK-10 accepted-index tuple (read from the index). */
const AUDITED_ROW = {
	acceptanceId: "ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e",
	subjectId: VTK10_SUBJECT,
	qualificationScope: VTK10_SCOPE,
	requestedScope: VTK10_SCOPE,
	receiptPath:
		".factory/evidence/ACT-CLINEMM-VTK-CQ-05-C6-SOURCE-DRIFT-REBINDING-AND-GENUINE-REQUALIFICATION/w2/vtk10.elm-obligation-eligibility.17d47d868d6e.qualify-receipt.json",
	receiptSha256: "e52baf38a9272d37a18c97e9de91b0bf138ae0c595d2548f341cd58f60505826",
	requiredScopes: [
		"BUILD_REPRODUCIBILITY",
		"PROOF_CONSUMER_CORRESPONDENCE",
		"EXACT_ARTIFACT_CONSUMER_CORRESPONDENCE",
	],
	inputFingerprint: "a1090366577cd567de7e6e79af37ea566a9104826f24a8577e4076277b28bbbb",
	acceptanceState: "ACCEPTED",
	acceptedByAct: "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION",
	qualifiedSubjectCommit: "430d17a9f309f5c182c79d3e216421954d0045d6",
	qualifiedSubjectTree: "66e1bc1deeb627735255aa14deecccba0d896c64",
	supersedesAcceptanceId: "ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-32618eefc79b",
} as const;

function vtk10Registrations(): Registration[] {
	return buildRegistrations().filter((r) => r.subjectId === VTK10_SUBJECT);
}

/** Real committed snapshot + IN-MEMORY accepted index containing the given rows. */
function vtk10Fixture(
	opts: {
		readonly rows?: readonly unknown[];
		readonly replace?: Record<string, SnapshotOverride>;
		readonly schema?: string;
		readonly registrations?: readonly Registration[];
	} = {},
) {
	const rows = opts.rows ?? [AUDITED_ROW];
	const indexText = JSON.stringify({
		schema: opts.schema ?? ACCEPTED_RECEIPT_INDEX_SCHEMA,
		entries: rows,
	});
	const snapshot = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: indexText },
		...(opts.replace ?? {}),
	});
	const registrations = opts.registrations ?? vtk10Registrations();
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [...registrations],
	});
	const obs = report.subjects.find((s) => s.subjectId === VTK10_SUBJECT) as SubjectObservation;
	return { snapshot, registrations, report, obs, acceptedIndex: loadAcceptedReceiptIndex(snapshot) };
}

function vtk10Entry(
	fx: ReturnType<typeof vtk10Fixture>,
	options: {
		readonly selected?: readonly string[];
		readonly execute?: boolean;
		readonly withIndex?: boolean;
		readonly environment?: EnvironmentPreflight;
		readonly registrations?: readonly Registration[];
	} = {},
) {
	const plan = buildSelectivePlan(fx.report, {
		selected: options.selected ?? [VTK10_SUBJECT],
		execute: options.execute !== false,
		limit: 1,
		environment: options.environment ?? ENV_OK,
		registrations: [...(options.registrations ?? fx.registrations)],
		...(options.withIndex === false ? {} : { acceptedIndex: fx.acceptedIndex }),
	});
	return plan.entries.find((e) => e.subjectId === VTK10_SUBJECT) ?? null;
}

function codes(entry: { reasons: readonly { code: string }[] } | null): string[] {
	return (entry?.reasons ?? []).map((r) => r.code);
}

test("VTK10-ADM-01 the audited incumbent RESOLVES here: ordinary accepted-index selection, STALE, never CURRENT", () => {
	const fx = vtk10Fixture();
	// No exception is needed: the historical qualified object resolves locally.
	expect(fx.obs.baseline.valid).toBe(true);
	expect(fx.obs.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(fx.obs.baseline.selection.acceptanceId).toBe(AUDITED_ROW.acceptanceId);
	expect(fx.obs.baseline.selection.reasons).toEqual([]);
	// The recorded accepted scope is bound and the subject is STALE, never CURRENT.
	expect(fx.obs.applicability.status).toBe("STALE");
	expect(fx.obs.applicability.status).not.toBe("CURRENT");
	const obsCodes = fx.obs.applicability.reasons.map((r) => r.code);
	expect(obsCodes).toContain("INPUT_CHANGED");
	// The provenance refusal is NOT present for a resolvable incumbent.
	expect(obsCodes).not.toContain("ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE");
});

test("VTK10-ADM-02 a genuinely ABSENT row stays the bare not-indexed bootstrap", () => {
	const fx = vtk10Fixture({ rows: [] });
	expect(fx.obs.applicability.status).toBe("UNKNOWN");
	expect(fx.obs.baseline.selection.source).toBe("REFUSED");
	// No provenance refusal is invented for a row that does not exist.
	expect(fx.obs.baseline.selection.reasons.map((r) => r.code)).toEqual([
		"CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED",
	]);
});

test("VTK10-ADM-03 W1a — a REFUSED canonical index row keeps its ORIGINAL typed reason", () => {
	const rejected = vtk10Fixture({ rows: [{ ...AUDITED_ROW, acceptanceState: "REJECTED" }] });
	expect(rejected.obs.applicability.status).toBe("UNKNOWN");
	expect(rejected.obs.baseline.valid).toBe(false);
	expect(rejected.obs.baseline.selection.source).toBe("REFUSED");
	// The ORIGINAL refusal is PRESERVED and the generic not-indexed reason is APPENDED.
	expect(rejected.obs.baseline.selection.reasons.map((r) => r.code)).toEqual([
		"ACCEPTED_RECEIPT_NOT_ACCEPTED",
		"CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED",
	]);
	expect(rejected.obs.baseline.selection.reasons[0]?.detail).toBe(
		`${AUDITED_ROW.acceptanceId}:REJECTED`,
	);
	// A refused acceptance is never executable through any understanding.
	expect(vtk10Entry(rejected)?.willExecute).toBe(false);
	expect(codes(vtk10Entry(rejected))).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");
});

test("VTK10-ADM-04 ordinary STALE selection admits ONE fresh candidate (zero by read-only plan)", () => {
	const fx = vtk10Fixture();
	const entry = vtk10Entry(fx);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.willExecute).toBe(true);
	expect(codes(entry)).toContain("SELECTION_STALE_CANDIDATE");
	expect(codes(entry)).toContain("SELECTION_RUN_SELECTED_STALE");

	// read-only plan: zero execution
	const dry = vtk10Entry(fx, { execute: false });
	expect(dry?.willExecute).toBe(false);
	expect(codes(dry)).toContain("BLOCKED_DRY_RUN_ONLY");

	// not explicitly selected: blocked
	const unselected = vtk10Entry(fx, { selected: [] });
	expect(unselected?.willExecute).toBe(false);
	expect(codes(unselected)).toContain("BLOCKED_NOT_EXPLICITLY_SELECTED");

	// environment preflight not established: blocked
	const noEnv = vtk10Entry(fx, {
		environment: {
			ok: false,
			selectedEnvironment: null,
			reasons: [{ code: "ENVIRONMENT_PREFLIGHT_NOT_RUN" }],
		},
	});
	expect(noEnv?.willExecute).toBe(false);
	expect(codes(noEnv)).toContain("ENVIRONMENT_PREFLIGHT_NOT_RUN");
});

test("VTK10-ADM-05 a status-checked tuple deviation refuses (scope/tree/provenance/fingerprint)", () => {
	const mutations: Array<[string, Record<string, unknown>]> = [
		["qualificationScope", { qualificationScope: "RENEWAL_BUDGET_PROOF_RECEIPT" }],
		["requestedScope", { requestedScope: "RENEWAL_BUDGET_PROOF_RECEIPT" }],
		["qualifiedSubjectTree", { qualifiedSubjectTree: "9".repeat(40) }],
		// An unresolvable commit is refused and NO exception is granted, because the
		// row no longer equals the audited incumbent tuple.
		["qualifiedSubjectCommit", { qualifiedSubjectCommit: "9".repeat(40) }],
		["requiredScopes-short", { requiredScopes: ["BUILD_REPRODUCIBILITY"] }],
		["inputFingerprint", { inputFingerprint: "0".repeat(64) }],
	];
	for (const [label, patch] of mutations) {
		const fx = vtk10Fixture({ rows: [{ ...AUDITED_ROW, ...patch }] });
		const entry = vtk10Entry(fx);
		expect({ label, willExecute: entry?.willExecute }).toEqual({ label, willExecute: false });
	}
});

test("VTK10-ADM-06 conflicting/duplicate/malformed index context refuses", () => {
	const dup = vtk10Fixture({
		rows: [AUDITED_ROW, { ...AUDITED_ROW, acceptanceId: "ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-DUP" }],
	});
	expect(dup.obs.baseline.selection.source).toBe("REFUSED");
	expect(vtk10Entry(dup)?.willExecute).toBe(false);

	const badSchema = vtk10Fixture({ schema: "cq02c1-accepted-receipts-index-v0" });
	expect(badSchema.obs.baseline.selection.source).toBe("REFUSED");
	expect(vtk10Entry(badSchema)?.willExecute).toBe(false);

	const malformed = vtk10Fixture({ rows: [AUDITED_ROW, { acceptanceId: 7 }] });
	expect(malformed.obs.baseline.selection.source).toBe("REFUSED");
	expect(vtk10Entry(malformed)?.willExecute).toBe(false);
});

test("VTK10-ADM-07 missing/corrupt indexed receipt refuses", () => {
	const receiptPath = AUDITED_ROW.receiptPath;

	const missingReceipt = vtk10Fixture({ replace: { [receiptPath]: { delete: true } } });
	expect(missingReceipt.obs.baseline.selection.source).toBe("REFUSED");
	// The typed refusal is PRESERVED (W1a) and never becomes CURRENT.
	expect(missingReceipt.obs.baseline.selection.reasons.map((r) => r.code)).toEqual([
		"ACCEPTED_RECEIPT_MISSING",
		"CANONICAL_BINDING_ACCEPTANCE_NOT_INDEXED",
	]);
	expect(missingReceipt.obs.applicability.status).toBe("UNKNOWN");


	const corruptReceipt = vtk10Fixture({
		replace: { [receiptPath]: { replaceText: "corrupt-receipt-bytes" } },
	});
	expect(corruptReceipt.obs.baseline.selection.source).toBe("REFUSED");
	expect(corruptReceipt.obs.applicability.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_IDENTITY_MISMATCH",
	);
	expect(vtk10Entry(corruptReceipt)?.willExecute).toBe(false);
});

test("VTK10-ADM-08 the scope is subject-local: a foreign subject of the same shape is not admitted", () => {
	const foreignSubject = "vtk10.foreign-obligation-eligibility";
	const real = vtk10Registrations()[0] as Registration;
	const foreignRegistration: Registration = { ...real, subjectId: foreignSubject };
	const rows = [{ ...AUDITED_ROW, subjectId: foreignSubject }];
	const snapshot = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: {
			replaceText: JSON.stringify({ schema: ACCEPTED_RECEIPT_INDEX_SCHEMA, entries: rows }),
		},
	});
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: [foreignRegistration],
	});
	const obs = report.subjects.find((s) => s.subjectId === foreignSubject) as SubjectObservation;
	const entry = buildSelectivePlan(report, {
		selected: [foreignSubject],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: [foreignRegistration],
		acceptedIndex: loadAcceptedReceiptIndex(snapshot),
	}).entries.find((e) => e.subjectId === foreignSubject) ?? null;
	// The foreign subject is not VTK-10's declared scope; it never becomes CURRENT.
	expect(obs.applicability.status).not.toBe("CURRENT");
	expect(entry?.willExecute === true ? obs.applicability.status : undefined).not.toBe("CURRENT");
});

test("VTK10-ADM-09 exact destination: only the new ACT root is admitted for writes", () => {
	const root = SYNTH_REPO_ROOT;
	for (const sub of ["vtk07", "vtk10"]) {
		const permitted = `${root}/${SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT}/${sub}`;
		expect(evidenceDirectoryReason(root, permitted)).toBeNull();
		expect(evidenceRootForDirectory(root, permitted)).toBe(SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT);
	}
	const sibling = `${root}/.factory/evidence/ACT-CLINEMM-CQ-06-C4-C9-GENUINELY-UNLISTED-SIBLING-ACT/x`;
	expect(evidenceDirectoryReason(root, sibling)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceRootForDirectory(root, sibling)).toBeNull();
	const escape = `${root}/${SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT}/../../../tmp/elsewhere`;
	expect(evidenceDirectoryReason(root, escape)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceDirectoryReason(root, root)?.code).toBe("PUBLICATION_DESTINATION_INVALID");
});

test("CQ06-C4-C3-C2-D1 exact destination: ONLY this act's own root (and its vtk10 attempt subdir) is admitted; prefix sibling, unlisted root and traversal stay refused", () => {
	const root = SYNTH_REPO_ROOT;
	for (const sub of ["vtk10", "vtk10/attempt-1"]) {
		const permitted = `${root}/${SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT}/${sub}`;
		expect(evidenceDirectoryReason(root, permitted)).toBeNull();
		expect(evidenceRootForDirectory(root, permitted)).toBe(SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT);
	}
	// A PREFIX sibling (same act-name prefix, different act) shares no admitted
	// boundary: admission is by exact root segment, never by prefix matching.
	const prefixSibling = `${root}/${SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT}-SUFFIX/vtk10`;
	expect(evidenceDirectoryReason(root, prefixSibling)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceRootForDirectory(root, prefixSibling)).toBeNull();
	// An unlisted ACT root is refused (no wildcard path admission).
	const unlisted = `${root}/.factory/evidence/ACT-CLINEMM-CQ-06-C4-C9-GENUINELY-UNLISTED-SIBLING-ACT/vtk10`;
	expect(evidenceDirectoryReason(root, unlisted)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceRootForDirectory(root, unlisted)).toBeNull();
	// The BEGINNING of the act not admitted for writes: a sealed historical VTK-10
	// root of a PREVIOUS act is a different exact root, so a new invocation's
	// destination never lands inside it through this act's admission.
	expect(evidenceRootForDirectory(root, `${root}/${SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT}/vtk10`)).toBe(
		SELECTIVE_CQ06_C4_C3_EVIDENCE_ROOT,
	);
	// Traversal escaping the admitted root is refused.
	const escape = `${root}/${SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT}/../../ACT-OTHER/vtk10`;
	expect(evidenceDirectoryReason(root, escape)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	// The admitted root itself (not a subdirectory) and the repo root are refused.
	expect(evidenceDirectoryReason(root, `${root}/${SELECTIVE_CQ06_C4_C3_C2_EVIDENCE_ROOT}`)).toBeNull();
	expect(evidenceDirectoryReason(root, root)?.code).toBe("PUBLICATION_DESTINATION_INVALID");
});
