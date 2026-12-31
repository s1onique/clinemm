/**
 * ACT-CLINEMM-IEBC-01-C9-C1 — W1 native IEBC composed-family registration and
 * receipt admission discriminators.
 *
 * These are SYNTHETIC admission fixtures over the REAL committed snapshot and
 * the ACTUAL native route/validator. None of them is canonical execution
 * evidence; no accepted index row is created and CURRENT is never claimed.
 */
import { expect, test } from "bun:test";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import {
	aggregateIebc01C9Qualification,
	compareIebc01C9Roster,
	IEBC01_C9_COMPOSED_BINDING_KIND,
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_EXPECTED_EXECUTION_COUNTS,
	IEBC01_C9_FINAL_PHASE_ID,
	IEBC01_C9_MUTANT_VARIANTS,
	IEBC01_C9_X_ROSTER_KEYS,
	parseIebc01C9ComposedReceipt,
} from "./iebc01c9c1.composed.receipt.ts";
import { buildRegistrations } from "./registrations.ts";
import { supportedRouteRoster } from "./selective-requalify.ts";

const EMPTY_EVIDENCE = { readText: () => null, sha256: () => null };
const EMPTY_PROVENANCE = {
	resolveTree: () => null,
	readBlobSha256: () => null,
	readBlobText: () => null,
};

test("IEBC01_C9 — the composed family census is SIX and every incumbent is preserved", () => {
	const kinds = COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.bindingKind);
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(6);
	expect(new Set(kinds).size).toBe(6);
	expect(kinds).toContain(IEBC01_C9_COMPOSED_BINDING_KIND);
	for (const incumbent of [
		"espc-composed-proof-receipt",
		"sdt05-composed-proof-receipt",
		"sdt02-composed-proof-receipt",
		"iwad01-composed-proof-receipt",
		"twl-tl01-composed-proof-receipt",
	]) {
		expect(kinds).toContain(incumbent);
	}
	expect(isComposedProofBindingKind(IEBC01_C9_COMPOSED_BINDING_KIND)).toBe(true);
	const family = composedProofFamilyFor(IEBC01_C9_COMPOSED_BINDING_KIND);
	expect(family).not.toBeNull();
	expect(family!.subjectId).toBe(IEBC01_C9_COMPOSED_SUBJECT_ID);
	expect(family!.scope).toBe(IEBC01_C9_COMPOSED_SCOPE);
	expect(family!.schema).toBe(IEBC01_C9_COMPOSED_RECEIPT_SCHEMA);
	expect(family!.schemaVersion).toBe(IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION);
	expect(family!.phaseRoster).toEqual([...IEBC01_C9_COMPOSED_PHASE_ROSTER]);
	expect(family!.finalPhaseId).toBe(IEBC01_C9_FINAL_PHASE_ID);
	expect(family!.executionOwnerAct).toBe(IEBC01_C9_EXECUTION_OWNER_ACT_ID);
	expect(family!.confinedEvidenceRoot).toBe(IEBC01_C9_COMPOSED_EVIDENCE_ROOT);
});

test("IEBC01_C9 — exactly ONE registered IEBC subject and ONE selectable route", () => {
	const registrations = buildRegistrations();
	const iebc = registrations.filter(
		(r) => r.subjectId === IEBC01_C9_COMPOSED_SUBJECT_ID,
	);
	expect(iebc.length).toBe(1);
	expect(iebc[0]!.kind).toBe("ACT_LOCAL_QUALIFICATION");
	expect(iebc[0]!.declaredScope).toBe(IEBC01_C9_COMPOSED_SCOPE);
	expect(iebc[0]!.historical.disposition).toBe("PARTIAL");
	expect(iebc[0]!.historical.earnedLevel).toBeNull();

	const routes = supportedRouteRoster(registrations).filter(
		(r) => r.subjectId === IEBC01_C9_COMPOSED_SUBJECT_ID,
	);
	expect(routes.length).toBe(1);
	expect(routes[0]!.selectorKind).toBe("composed-proof");
	expect(routes[0]!.argv).toEqual([
		"--ref",
		"<resolved-qualifying-head>",
		"--out-dir",
		"<act-invocation-dir>",
	]);

	const binding = iebc[0]!.binding;
	expect(binding).not.toBeNull();
	expect(
		composedProofClosureMatches(
			{
				subjectId: iebc[0]!.subjectId,
				kind: iebc[0]!.kind,
				declaredScope: iebc[0]!.declaredScope,
			},
			binding as never,
		),
	).toBe(true);
});

test("IEBC01_C9 — frozen rosters are exact and never output-derived", () => {
	expect(IEBC01_C9_COMPOSED_PHASE_ROSTER).toEqual([
		"Q",
		"F",
		"M",
		"X",
		"ADVERSE",
	]);
	expect(IEBC01_C9_MUTANT_VARIANTS.length).toBe(19);
	expect(new Set(IEBC01_C9_MUTANT_VARIANTS).size).toBe(19);
	expect(IEBC01_C9_X_ROSTER_KEYS.length).toBe(27);
	expect(new Set(IEBC01_C9_X_ROSTER_KEYS).size).toBe(27);
	expect(IEBC01_C9_EXPECTED_EXECUTION_COUNTS.X).toBe(28);
});

test("IEBC01_C9 — the strict comparator rejects missing, extra, malformed and wrong rows", () => {
	const full = new Map<string, string>(
		IEBC01_C9_X_ROSTER_KEYS.map((k) => [k, `row:${k}`] as const),
	);
	expect(compareIebc01C9Roster(full, full).ok).toBe(true);
	expect(compareIebc01C9Roster(new Map([...full].slice(1)), full).ok).toBe(false);
	expect(
		compareIebc01C9Roster(new Map([...full, ["F99-extra", "x"]]), full).ok,
	).toBe(false);
	expect(
		compareIebc01C9Roster(
			new Map([...full].map(([k, v]) => [k, k === "F01-absent" ? "x" : v])),
			full,
		).ok,
	).toBe(false);
	expect(
		compareIebc01C9Roster(
			new Map([...full].map(([k, v]) => [k, k === "F01-absent" ? "  " : v])),
			full,
		).ok,
	).toBe(false);
});

test("IEBC01_C9 — the receipt validator refuses an arbitrary JSON with passed:true", () => {
	const parsed = parseIebc01C9ComposedReceipt(
		JSON.stringify({ passed: true, verdict: "COMPOSED_PASS", phases: [] }),
		{
			evidence: EMPTY_EVIDENCE,
			provenance: EMPTY_PROVENANCE,
			expectedExecutionOwnerAct: IEBC01_C9_EXECUTION_OWNER_ACT_ID,
		},
	);
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.acceptanceReasons.length).toBeGreaterThan(0);
	expect(parsed.parseError).toBeNull();
});

test("IEBC01_C9 — a malformed receipt is refused and never accepted", () => {
	const parsed = parseIebc01C9ComposedReceipt("not json at all", {
		evidence: EMPTY_EVIDENCE,
		provenance: EMPTY_PROVENANCE,
	});
	expect(parsed.acceptanceValid).toBe(false);
	expect(parsed.parseError).toBe("IEBC01_C9_RECEIPT_PARSE_ERROR");
});

test("IEBC01_C9 — a wrong subject or wrong owner is refused", () => {
	const base = {
		schema: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
		subject: { id: "some.other.subject", scope: IEBC01_C9_COMPOSED_SCOPE },
		executionOwnerAct: "ACT-SOME-OTHER",
		phases: [],
	};
	const parsed = parseIebc01C9ComposedReceipt(JSON.stringify(base), {
		evidence: EMPTY_EVIDENCE,
		provenance: EMPTY_PROVENANCE,
	});
	expect(parsed.acceptanceValid).toBe(false);
	const codes = parsed.acceptanceReasons.map((r) => r.code);
	expect(codes).toContain("IEBC01_C9_SUBJECT_ID_MISMATCH");
	expect(codes).toContain("IEBC01_C9_EXECUTION_OWNER_ACT_MISMATCH");
});

test("IEBC01_C9 — the derived aggregation refuses missing, duplicate and user-supplied finals", () => {
	expect(aggregateIebc01C9Qualification([]).status).toBe("FAIL");
	expect(
		aggregateIebc01C9Qualification([
			{
				phaseId: IEBC01_C9_FINAL_PHASE_ID,
				required: true,
				status: "PASS",
				commands: [],
				executionCount: 1,
				expected: {},
				actual: {},
				artifacts: [],
				failureReasons: [],
			},
		]).reasons.join(","),
	).toContain("USER_SUPPLIED_FINAL_VERDICT_REFUSED");
});
