/**
 * ACT-CLINEMM-CQ-06-C4-C2-VTK04-VTK06-MANDATORY-CQ-ENROLLMENT-01 — W1 focused
 * discriminators for the SCOPE-LOCAL VTK-04 fresh-supersession admission and the
 * exact ACT-owned evidence destination.
 *
 * The fixtures are ISOLATED from the real accepted-receipt index: the evaluated
 * accepted index is replaced in memory with exactly the audited incumbent VTK-04
 * row (or a controlled mutation of it). Everything else is the REAL committed
 * snapshot (real receipt blob bytes, real registration, real required inputs), so
 * the typed observations (REFUSED selection, legacy-partial input closure,
 * readiness) are produced by the incumbent status authority, not fabricated.
 *
 * No proof/campaign is executed by any test here.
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
	buildRegistrations,
	type GateKernelBinding,
	type Registration,
} from "./registrations.ts";
import {
	SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT,
	buildSelectivePlan,
	evidenceDirectoryReason,
	evidenceRootForDirectory,
	supportedRouteRoster,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";
import { KERNELS, OVERLAYS } from "../gate/kernels.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");

const VTK04_SUBJECT = "vtk-kernel.editor-auto-approval";
const VTK04_SCOPE = "EDITOR_AUTO_APPROVAL_PROOF_RECEIPT";
const SYNTH_REPO_ROOT = "/tmp/cq06c4c2-synthetic-repo";

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

/** The audited incumbent VTK-04 accepted-index tuple. */
const AUDITED_ROW = {
	acceptanceId: "ACC-CQ02C1-EDITOR-AUTO-APPROVAL-001",
	subjectId: VTK04_SUBJECT,
	qualificationScope: VTK04_SCOPE,
	requestedScope: VTK04_SCOPE,
	receiptPath:
		".factory/evidence/ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE/w3/qualify-receipt.json",
	receiptSha256: "b66afb3e1ee0a1d99701f0427df5bcacd8ba372c6bd15d0c60f8b8c7234d43ef",
	requiredScopes: [
		"BASE_PROOF_QUALIFICATION",
		"EXECUTABLE_QUALIFICATION",
		"FINAL_COMPOSED_QUALIFICATION",
	],
	inputFingerprint: "aad2360292ed390ba0aeba0a7b56f0af953b3547360f088b1af2cf092bfa30b0",
	acceptanceState: "ACCEPTED",
	acceptedByAct: "ACT-CLINEMM-VTK-CQ-02-C1-FRESHNESS-AUTHORITY-INTEGRITY-CLOSURE",
	qualifiedSubjectCommit: "56ed97478cfc0a2a56cb1973c44075e720e795a1",
	qualifiedSubjectTree: "6c4c3aa50894448f1a600b86eebb6704207cb3a5",
} as const;

const LEGACY_UNRECORDED = [
	"tools/formal-verification/gate/kernels.ts",
	"tools/formal-verification/gate/vtk-qualify.ts",
	"tools/formal-verification/verification/harness_editor_approval.dfy",
	"tools/formal-verification/verification/vtk04.differential.ts",
].sort();

function vtk04Registrations(): Registration[] {
	return buildRegistrations().filter((r) => r.subjectId === VTK04_SUBJECT);
}

/** Real committed snapshot + IN-MEMORY accepted index containing the given rows. */
function vtk04Fixture(
	opts: {
		readonly rows?: readonly unknown[];
		readonly replace?: Record<string, SnapshotOverride>;
		readonly schema?: string;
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
	const registrations = vtk04Registrations();
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER, registrations });
	const obs = report.subjects.find((s) => s.subjectId === VTK04_SUBJECT) as SubjectObservation;
	return { snapshot, registrations, report, obs, acceptedIndex: loadAcceptedReceiptIndex(snapshot) };
}

function vtk04Entry(
	fx: ReturnType<typeof vtk04Fixture>,
	options: {
		readonly selected?: readonly string[];
		readonly execute?: boolean;
		readonly withIndex?: boolean;
		readonly environment?: EnvironmentPreflight;
		readonly registrations?: readonly Registration[];
	} = {},
) {
	const plan = buildSelectivePlan(fx.report, {
		selected: options.selected ?? [VTK04_SUBJECT],
		execute: options.execute !== false,
		limit: 1,
		environment: options.environment ?? ENV_OK,
		registrations: options.registrations ?? fx.registrations,
		...(options.withIndex === false ? {} : { acceptedIndex: fx.acceptedIndex }),
	});
	return plan.entries.find((e) => e.subjectId === VTK04_SUBJECT) ?? null;
}

function codes(entry: { reasons: readonly { code: string }[] } | null): string[] {
	return (entry?.reasons ?? []).map((r) => r.code);
}

test("VTK04-ADM-01 real legacy-partial refusal: only the absent historical object blocks selection", () => {
	const fx = vtk04Fixture();
	expect(fx.obs.applicability.status).toBe("UNKNOWN");
	expect(fx.obs.applicability.status).not.toBe("CURRENT");
	expect(fx.obs.baseline.valid).toBe(false);
	expect(fx.obs.baseline.selection.source).toBe("REFUSED");
	// the refusal redacts the tuple fields; the identity comes from the index only
	expect(fx.obs.baseline.selection.acceptanceId).toBeNull();
	expect(fx.obs.baseline.selection.reasons.map((r) => r.code)).toEqual([
		"ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE",
	]);
	expect(fx.obs.baseline.selection.reasons[0]?.detail).toBe(AUDITED_ROW.qualifiedSubjectCommit);
	expect([...fx.obs.sourceFreshness.unrecordedRequired].sort()).toEqual(LEGACY_UNRECORDED);
	expect(fx.obs.sourceFreshness.changed).toEqual([]);
	expect(fx.obs.sourceFreshness.missing).toEqual([]);
	expect(fx.obs.readiness.status).toBe("REGISTERED");
});

test("VTK04-ADM-02 exact tuple + only missing historical object admits ONE fresh candidate", () => {
	const fx = vtk04Fixture();
	const entry = vtk04Entry(fx);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.willExecute).toBe(true);
	expect(codes(entry)).toContain("SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD");
	// the old baseline stays UNKNOWN/REFUSED: the admission never makes it CURRENT
	expect(fx.obs.applicability.status).toBe("UNKNOWN");

	// ABSENT admission context refuses (no fallback to receipts/env/caller JSON).
	const noIndex = vtk04Entry(fx, { withIndex: false });
	expect(noIndex?.willExecute).toBe(false);
	expect(codes(noIndex)).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");

	// read-only plan: zero execution
	const dry = vtk04Entry(fx, { execute: false });
	expect(dry?.willExecute).toBe(false);
	expect(codes(dry)).toContain("BLOCKED_DRY_RUN_ONLY");

	// not explicitly selected: blocked
	const unselected = vtk04Entry(fx, { selected: [] });
	expect(unselected?.willExecute).toBe(false);
	expect(codes(unselected)).toContain("BLOCKED_NOT_EXPLICITLY_SELECTED");

	// environment preflight not established: blocked
	const noEnv = vtk04Entry(fx, {
		environment: {
			ok: false,
			selectedEnvironment: null,
			reasons: [{ code: "ENVIRONMENT_PREFLIGHT_NOT_RUN" }],
		},
	});
	expect(noEnv?.willExecute).toBe(false);
	expect(codes(noEnv)).toContain("ENVIRONMENT_PREFLIGHT_NOT_RUN");
});

test("VTK04-ADM-03 any audited-tuple deviation refuses (identity/path/hash/fingerprint/scope/commit/tree)", () => {
	const mutations: Array<[string, Record<string, unknown>]> = [
		["acceptanceId", { acceptanceId: "ACC-CQ02C1-EDITOR-AUTO-APPROVAL-002" }],
		["receiptPath", { receiptPath: ".factory/evidence/OTHER/w3/qualify-receipt.json" }],
		["receiptSha256", { receiptSha256: "0".repeat(64) }],
		["inputFingerprint", { inputFingerprint: "0".repeat(64) }],
		["acceptedByAct", { acceptedByAct: "ACT-SOMETHING-ELSE" }],
		["qualifiedSubjectCommit", { qualifiedSubjectCommit: "9".repeat(40) }],
		["qualifiedSubjectTree", { qualifiedSubjectTree: "9".repeat(40) }],
		["qualificationScope", { qualificationScope: "RENEWAL_BUDGET_PROOF_RECEIPT" }],
		["requestedScope", { requestedScope: "RENEWAL_BUDGET_PROOF_RECEIPT" }],
		["acceptanceState", { acceptanceState: "REJECTED" }],
		["requiredScopes-short", { requiredScopes: ["BASE_PROOF_QUALIFICATION"] }],
		[
			"requiredScopes-duplicate",
			{
				requiredScopes: [
					"BASE_PROOF_QUALIFICATION",
					"EXECUTABLE_QUALIFICATION",
					"FINAL_COMPOSED_QUALIFICATION",
					"BASE_PROOF_QUALIFICATION",
				],
			},
		],
	];
	// NOTE (causal): a row whose `subjectId` names ANOTHER subject is not a VTK-04
	// row at all — the VTK-04 subject then has NO accepted index entry and falls
	// back to the incumbent legacy-partial baseline (LEGACY_UNRECORDED_REQUIRED_INPUTS
	// + TOOLCHAIN_IDENTITY_INCOMPLETE are already understood). The provenance
	// admission itself is covered as subject-local by VTK04-ADM-06.

	for (const [label, patch] of mutations) {
		const fx = vtk04Fixture({ rows: [{ ...AUDITED_ROW, ...patch }] });
		const entry = vtk04Entry(fx);
		expect({ label, willExecute: entry?.willExecute }).toEqual({ label, willExecute: false });
		expect({ label, codes: codes(entry) }).toEqual({
			label,
			codes: expect.arrayContaining(["SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD"]),
		});
	}
});

test("VTK04-ADM-04 conflicting/duplicate/malformed/rejected index context refuses", () => {
	const dup = vtk04Fixture({
		rows: [AUDITED_ROW, { ...AUDITED_ROW, acceptanceId: "ACC-CQ02C1-EDITOR-AUTO-APPROVAL-DUP" }],
	});
	expect(vtk04Entry(dup)?.willExecute).toBe(false);
	expect(codes(vtk04Entry(dup))).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");

	const badSchema = vtk04Fixture({ schema: "cq02c1-accepted-receipts-index-v0" });
	expect(vtk04Entry(badSchema)?.willExecute).toBe(false);
	expect(codes(vtk04Entry(badSchema))).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");

	const malformed = vtk04Fixture({ rows: [AUDITED_ROW, { acceptanceId: 7 }] });
	expect(vtk04Entry(malformed)?.willExecute).toBe(false);
	expect(codes(vtk04Entry(malformed))).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");
});

test("VTK04-ADM-05 missing/corrupt receipt and unrelated input drift refuse", () => {
	const receiptPath = AUDITED_ROW.receiptPath;

	const missingReceipt = vtk04Fixture({ replace: { [receiptPath]: { delete: true } } });
	expect(missingReceipt.obs.applicability.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_MISSING",
	);
	expect(vtk04Entry(missingReceipt)?.willExecute).toBe(false);
	expect(codes(vtk04Entry(missingReceipt))).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);

	const corruptReceipt = vtk04Fixture({
		replace: { [receiptPath]: { replaceText: "corrupt-receipt-bytes" } },
	});
	expect(corruptReceipt.obs.applicability.reasons.map((r) => r.code)).toContain(
		"ACCEPTED_RECEIPT_IDENTITY_MISMATCH",
	);
	expect(vtk04Entry(corruptReceipt)?.willExecute).toBe(false);

	// unrelated drift of a RECORDED required input (production source) is not the
	// observed legacy-partial state: refusal
	const drifted = vtk04Fixture({
		replace: {
			"apps/vscode/src/sdk/editor-auto-approval-policy.ts": { replaceText: "drifted-source\n" },
		},
	});
	expect(drifted.obs.sourceFreshness.changed).toContain(
		"apps/vscode/src/sdk/editor-auto-approval-policy.ts",
	);
	expect(vtk04Entry(drifted)?.willExecute).toBe(false);
	expect(codes(vtk04Entry(drifted))).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");
});

test("VTK04-ADM-06 the admission is subject/scope-local: a foreign subject with the same shape refuses", () => {
	const foreignSubject = "vtk-kernel.local-receipt-gate";
	const foreignScope = "LOCAL_RECEIPT_GATE_PROOF_RECEIPT";
	const real = vtk04Registrations()[0] as Registration;
	const foreignRegistration: Registration = {
		...real,
		subjectId: foreignSubject,
		declaredScope: foreignScope,
	};
	const rows = [
		{
			...AUDITED_ROW,
			subjectId: foreignSubject,
			qualificationScope: foreignScope,
			requestedScope: foreignScope,
		},
	];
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
	expect(obs.baseline.selection.source).toBe("REFUSED");
	const plan = buildSelectivePlan(report, {
		selected: [foreignSubject],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: [foreignRegistration],
		acceptedIndex: loadAcceptedReceiptIndex(snapshot),
	});
	const entry = plan.entries.find((e) => e.subjectId === foreignSubject) ?? null;
	expect(entry?.willExecute).toBe(false);
	expect(codes(entry)).toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");
});

test("VTK04-ADM-07 exact destination: only the new ACT root is admitted for writes", () => {
	const root = SYNTH_REPO_ROOT;
	for (const sub of ["editor-auto-approval", "local-receipt-gate", "local-observed-subject"]) {
		const permitted = `${root}/${SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT}/${sub}`;
		expect(evidenceDirectoryReason(root, permitted)).toBeNull();
		expect(evidenceRootForDirectory(root, permitted)).toBe(SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT);
	}
	const sibling = `${root}/.factory/evidence/ACT-CLINEMM-CQ-06-C4-C9-GENUINELY-UNLISTED-SIBLING-ACT/x`;
	expect(evidenceDirectoryReason(root, sibling)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceRootForDirectory(root, sibling)).toBeNull();
	const escape = `${root}/${SELECTIVE_CQ06_C4_C2_EVIDENCE_ROOT}/../../../tmp/elsewhere`;
	expect(evidenceDirectoryReason(root, escape)?.code).toBe(
		"PUBLICATION_DESTINATION_OUTSIDE_EVIDENCE_ROOT",
	);
	expect(evidenceDirectoryReason(root, root)?.code).toBe("PUBLICATION_DESTINATION_INVALID");
});

test("VTK04-ADM-08 the supported roster stays 11 and all three new subjects bind the 8-path closure", () => {
	const registrations = buildRegistrations();
	const roster = supportedRouteRoster(registrations);
	// ACT-CLINEMM-IWAD-01-C17: 11 -> 12 with the IWAD-01 composed family.
	expect(roster.length).toBe(12);
	for (const [kernelId, overlayId, symbol] of [
		["editor-auto-approval", "vtk04.editor-auto-approval", "evaluateEditAutoApproval"],
		["local-receipt-gate", "vtk06.local-receipt-consumption", "classifyLocalReceiptGate"],
		["local-observed-subject", "vtk06.local-receipt-consumption", "classifyObservedLocalSubject"],
	] as const) {
		const route = roster.find((r) => r.subjectId === `vtk-kernel.${kernelId}`);
		expect(route?.argv).toEqual(["--kernel", kernelId]);
		const kernel = KERNELS.find((k) => k.kernelId === kernelId);
		expect(kernel?.overlay).toBe(overlayId);
		expect(kernel?.symbol).toBe(symbol);
		const overlay = OVERLAYS.find((o) => o.id === overlayId);
		const binding = registrations.find((r) => r.subjectId === `vtk-kernel.${kernelId}`)
			?.binding as GateKernelBinding;
		const paths = binding.requiredInputs.map((i) => i.path);
		expect(paths.length).toBe(8);
		expect(new Set(paths).size).toBe(8);
		const byPath = new Map(binding.requiredInputs.map((i) => [i.path, i.role]));
		expect(byPath.get(overlay?.harness as string)).toBe("runner");
		expect(byPath.get(overlay?.differential as string)).toBe("runner");
		expect(byPath.get(overlay?.path as string)).toBe("overlay");
		expect(byPath.get(overlay?.frozenContract as string)).toBe("frozen-contract");
		expect(byPath.get(overlay?.productionSource as string)).toBe("production-source");
	}
	// both VTK-06 scopes share the SAME harness/differential without false ownership
	const vtk06 = OVERLAYS.find((o) => o.id === "vtk06.local-receipt-consumption");
	for (const kernelId of ["local-receipt-gate", "local-observed-subject"]) {
		const b = registrations.find((r) => r.subjectId === `vtk-kernel.${kernelId}`)
			?.binding as GateKernelBinding;
		expect(b.requiredInputs.filter((i) => i.path === vtk06?.harness).length).toBe(1);
		expect(b.requiredInputs.filter((i) => i.path === vtk06?.differential).length).toBe(1);
	}
});

test("VTK04-ADM-09 a changed shared VTK-06 harness is surfaced for BOTH scopes (never CURRENT)", () => {
	const vtk06Regs = buildRegistrations().filter(
		(r) =>
			r.subjectId === "vtk-kernel.local-receipt-gate" ||
			r.subjectId === "vtk-kernel.local-observed-subject",
	);
	const harness = "tools/formal-verification/verification/harness_vtk06.dfy";
	const changed = new FixtureSnapshot(base, { [harness]: { replaceText: "harness-bytes-DRIFT\n" } });
	const report = evaluateStatus(changed, {
		observer: SUPPRESSED_OBSERVER,
		registrations: vtk06Regs,
	});
	for (const reg of vtk06Regs) {
		const obs = report.subjects.find((s) => s.subjectId === reg.subjectId) as SubjectObservation;
		// the harness is required input OR (legacy-unrecorded) still blocks CURRENT
		expect(obs.applicability.status).not.toBe("CURRENT");
	}
});
