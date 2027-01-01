/**
 * ACT-CLINEMM-CTX-01-C9 (S01) — the reproduced HISTORICAL CTX supersession
 * refusal, and (after the bounded repair) its exact admission.
 *
 * RED FIRST. Everything below is measured on the REAL committed snapshot and the
 * AUTHORITATIVE evaluated accepted-receipt index. Nothing is cloned from a
 * condition and no status predicate is bypassed: the canonical status reader
 * (`evaluateStatus`) produces the observation and the canonical planner
 * (`buildSelectivePlan`) produces the entry.
 *
 * The load-bearing defect S01:
 *
 *  - the incumbent C2 acceptance ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958
 *    recorded a 26-input closure, while the current CTX composed closure requires
 *    28 whole-file inputs, so the status authority correctly reports UNKNOWN and
 *    REFUSES the historical baseline;
 *  - the diagnosis is nevertheless measurable: it names the exact incumbent
 *    acceptance and the exact two newly required segment-authority paths.
 *
 * No execution, no accepted state, no receipt and no invocation is produced here.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	loadAcceptedReceiptIndex,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	CTX01C2_CANONICAL_SCOPE,
	CTX01C2_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	buildRegistrations,
} from "./registrations.ts";
import { buildSelectivePlan, type EnvironmentPreflight } from "./selective-requalify.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");

/** The audited historical incumbent acceptance row. */
const INCUMBENT_ACCEPTANCE_ID =
	"ACC-CTX01C2-BOUNDED-CONTEXT-ACCOUNTING-28d4bfaf1958";

/**
 * The EXACT inputs the historical C2 closure did NOT record: the two segment
 * authorities added to the CTX closure by ACT-CLINEMM-CTX-01-C7 (Q01) plus the
 * authoritative C1 successor comparator bound by ACT-CLINEMM-CTX-01-C10 (R01).
 */
const HISTORICAL_UNRECORDED = [
	"tools/formal-verification/verification/ctx01c5.model-segments.ts",
	"tools/formal-verification/verification/ctx01c6.segment-writer.ts",
	"tools/formal-verification/verification/ctx01c5.correspondence.ts",
] as const;

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

const report = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });
const ctx = report.subjects.find((s) => s.subjectId === CTX01C2_SUBJECT_ID);

test("S01-RED-01 the incumbent C2 baseline is UNKNOWN/REFUSED on the authoritative committed index", () => {
	expect(ctx).toBeDefined();
	expect(ctx?.applicability.status).toBe("UNKNOWN");
	expect(ctx?.applicability.status).not.toBe("CURRENT");
	expect(ctx?.applicability.scope).toBe(CTX01C2_CANONICAL_SCOPE);
	// The historical baseline is NOT usable: the authority refuses it.
	expect(ctx?.baseline.valid).toBe(false);
	expect(ctx?.baseline.selection.source).toBe("REFUSED");
	expect(ctx?.baseline.selection.acceptanceId).toBe(INCUMBENT_ACCEPTANCE_ID);
});

test("S01-RED-02 the exact typed refusal is MEASURED: selection REFUSED with exactly the two historical diagnostics", () => {
	// MEASURED, never assumed from prose. The authoritative refusal projection is
	// `baseline.selection.reasons`; the APPLICABILITY reason set is the one the
	// diagnosis gate consumes. Both are recorded verbatim.
	const selectionReasons = [...(ctx?.baseline.selection.reasons ?? [])]
		.map((r) => `${r.code}:${r.detail ?? ""}`)
		.sort();
	const applicabilityReasons = [...(ctx?.applicability.reasons ?? [])]
		.map((r) => `${r.code}:${r.detail ?? ""}`)
		.sort();
	console.log("S01 measured selection reasons:", JSON.stringify(selectionReasons, null, 1));
	console.log(
		"S01 measured applicability reasons:",
		JSON.stringify(applicabilityReasons, null, 1),
	);
	// EXACT baseline-selection contract (the ESPC precedent shape): a REFUSED
	// selection carries EXACTLY the two historical diagnostics and nothing else.
	expect(selectionReasons).toEqual([
		`ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE:${INCUMBENT_ACCEPTANCE_ID}`,
		`CTX01C2_BINDING_ACCEPTANCE_NOT_INDEXED:${CTX01C2_SUBJECT_ID}`,
	]);
	// The two newly required segment-authority paths are named by the authority.
	expect(
		applicabilityReasons.some(
			(r) =>
				r.includes("ctx01c5.model-segments.ts") && r.includes("ctx01c6.segment-writer.ts"),
		),
	).toBe(true);
	// The measured applicability reason set is exactly the set the bounded
	// admission predicate must understand (recorded for the GREEN control).
	// TWO segment authorities (C7 Q01) + the authoritative C1 successor comparator
	// bound by ACT-CLINEMM-CTX-01-C10 (R01).
	expect(HISTORICAL_UNRECORDED.length).toBe(3);
	// The successor comparator is named by the authority as a THIRD unrecorded
	// required input — never a substituted or broadened allowlist.
	expect(
		applicabilityReasons.some(
			(r) => r.startsWith("LEGACY_UNRECORDED_REQUIRED_INPUTS:") &&
				r.includes("ctx01c5.correspondence.ts") &&
				r.includes("ctx01c5.model-segments.ts") &&
				r.includes("ctx01c6.segment-writer.ts"),
		),
	).toBe(true);
});

test("S01-GREEN the canonical planner admits EXACTLY the fresh CTX acquisition while the baseline stays UNKNOWN/REFUSED", () => {
	const plan = buildSelectivePlan(report, {
		selected: [CTX01C2_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: loadAcceptedReceiptIndex(base),
	});
	const entry = plan.entries.find((e) => e.subjectId === CTX01C2_SUBJECT_ID);
	expect(entry).toBeDefined();
	expect(entry?.supported).toBe(true);
	expect(entry?.readiness).toBe("REGISTERED");
	const codes = (entry?.reasons ?? []).map((r) => r.code);
	console.log("S01 measured plan reason codes:", JSON.stringify(codes, null, 1));
	// GREEN: the historically-incomplete closure refusal is understood, so ONE fresh
	// candidate is admitted for this exact subject/scope.
	expect(entry?.willExecute).toBe(true);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(codes).toContain("SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD");
	expect(codes).not.toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");
	// Admission is acquisition of a NEW candidate only: the historical baseline is
	// still diagnosed UNKNOWN — admission never creates CURRENT.
	expect(codes).toContain("SELECTION_DIAGNOSE_UNKNOWN");
	expect(ctx?.applicability.status).toBe("UNKNOWN");
	expect(ctx?.baseline.selection.source).toBe("REFUSED");
	// PRECISELY the CTX subject is executable (limit=1); nothing else was spawned.
	expect(plan.entries.filter((e) => e.willExecute).map((e) => e.subjectId)).toEqual([
		CTX01C2_SUBJECT_ID,
	]);
});

test("S01-NEG the admission is refused without the authoritative index, and for any modified incumbent or competing row", () => {
	// (1) NO authoritative index context: the SAME refusal is NOT understood.
	const noContext = buildSelectivePlan(report, {
		selected: [CTX01C2_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const noContextEntry = noContext.entries.find((e) => e.subjectId === CTX01C2_SUBJECT_ID);
	expect(noContextEntry?.willExecute).toBe(false);
	expect((noContextEntry?.reasons ?? []).map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);

	// (2) A MODIFIED incumbent tuple must never be admitted.
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	const doc = JSON.parse(indexText) as {
		schema: string;
		entries: Array<Record<string, unknown>>;
	};
	const tampered = {
		schema: doc.schema,
		entries: doc.entries.map((e) =>
			e.subjectId === CTX01C2_SUBJECT_ID
				? { ...e, receiptSha256: "0".repeat(64) }
				: e,
		),
	};
	const tampSnap = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: `${JSON.stringify(tampered, null, 2)}\n` },
	});
	const tamperedEntry = buildSelectivePlan(
		evaluateStatus(tampSnap, { observer: SUPPRESSED_OBSERVER }),
		{
			selected: [CTX01C2_SUBJECT_ID],
			execute: true,
			limit: 1,
			environment: ENV_OK,
			registrations: buildRegistrations(),
			acceptedIndex: loadAcceptedReceiptIndex(tampSnap),
		},
	).entries.find((e) => e.subjectId === CTX01C2_SUBJECT_ID);
	expect(tamperedEntry?.willExecute).toBe(false);

	// (3) A COMPETING duplicate CTX row must never be admitted.
	const duplicated = {
		schema: doc.schema,
		entries: [...doc.entries, { ...(doc.entries.find((e) => e.subjectId === CTX01C2_SUBJECT_ID) as object) }],
	};
	const dupSnap = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: `${JSON.stringify(duplicated, null, 2)}\n` },
	});
	const dupEntry = buildSelectivePlan(
		evaluateStatus(dupSnap, { observer: SUPPRESSED_OBSERVER }),
		{
			selected: [CTX01C2_SUBJECT_ID],
			execute: true,
			limit: 1,
			environment: ENV_OK,
			registrations: buildRegistrations(),
			acceptedIndex: loadAcceptedReceiptIndex(dupSnap),
		},
	).entries.find((e) => e.subjectId === CTX01C2_SUBJECT_ID);
	expect(dupEntry?.willExecute).toBe(false);
});

test("S01-RED-04 the incumbent C2 row is conserved and carries the historical 26-input fingerprint", () => {
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	expect(text).not.toBeNull();
	const doc = JSON.parse(text as string) as {
		entries: Array<Record<string, unknown>>;
	};
	const rows = doc.entries.filter((e) => e.subjectId === CTX01C2_SUBJECT_ID);
	expect(rows.length).toBe(1);
	expect(rows[0]?.acceptanceId).toBe(INCUMBENT_ACCEPTANCE_ID);
	expect(rows[0]?.acceptanceState).toBe("ACCEPTED");
	expect(rows[0]?.supersedesAcceptanceId ?? null).toBeNull();
	// The HISTORICAL recorded fingerprint is preserved verbatim: it is NEVER
	// rewritten to claim 28 inputs.
	expect(rows[0]?.inputFingerprint).toBe(
		"80598c650ba852fdac353df669c4d5336a972515f164865b1ff14ec4992eee26",
	);
});
