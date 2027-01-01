// ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01
//
// FOCUSED CENSUS + VALIDATOR CONTROLS FOR THE CTX COMPOSED FAMILY.
//
// CENSUS controls: the CTX family was added to the incumbent canonical composed
// gate WITHOUT dropping, replacing or requalifying any foreign family.
// VALIDATOR controls: the typed CTX validator refuses malformed
// identity/closure/phase structure rather than trusting a verdict.
import { describe, expect, it } from "bun:test";
import {
	CTX01C2_COMPOSED_BINDING_KIND,
	CTX01C2_PHASE_ARTIFACT_FILES,
	parseCtx01c2ComposedReceipt,
	type Ctx01c2ComposedEvidenceView,
	type Ctx01c2ComposedProvenance,
} from "./ctx01c2.composed.receipt.ts";
import {
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_FINAL_PHASE_ID,
	CTX01C2_ROSTER_PATHS,
} from "../verification/ctx01c2.composed.campaign.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofFamilyFor,
} from "./composed-proof-family.ts";
import { buildRegistrations } from "./registrations.ts";
import {
	SELECTIVE_ALLOWED_EVIDENCE_ROOTS,
	SELECTIVE_CTX01_C2_SEALED_EVIDENCE_ROOT,
	SELECTIVE_CTX01_C4_EVIDENCE_ROOT,
	SELECTIVE_CTX01_C5_EVIDENCE_ROOT,
	SELECTIVE_CTX01_C7_EVIDENCE_ROOT,
} from "./selective-requalify.ts";

const FOREIGN_FAMILIES = [
	"ESPC-02",
	"SDT-05",
	"SDT-02",
	"IWAD-01",
	"TWL-TL01",
	"IEBC-01-C9",
	"TDI-01-C3",
] as const;
const FOREIGN_SUBJECT_IDS = [
	"espc02.epistemic-progress-authority",
	"sdt05.exact-content-search",
	"sdt02.revision-safe-formatter",
	"iwad01.initial-work-allocation-determinism",
	"twl-tl01.terminal-liveness-and-qualification-admission",
	"iebc01.c9.composed",
	"tdi01c3.trusted-toolchain-dependency-injection",
] as const;

// ACT-CLINEMM-CTX-01-C3 — the independently frozen EXPECTED closed union:
// the upstream seven composed families plus the bounded CTX family. Cardinality,
// exact membership, subject uniqueness and discriminator uniqueness are all
// asserted against this roster rather than against the array under test.
const EXPECTED_UNION_KINDS = [
	"espc-composed-proof-receipt",
	"sdt05-composed-proof-receipt",
	"sdt02-composed-proof-receipt",
	"iwad01-composed-proof-receipt",
	"twl-tl01-composed-proof-receipt",
	"iebc01-c9-composed-proof-receipt",
	"tdi01c3-composed-proof-receipt",
	"ctx01c2-composed-proof-receipt",
	"alm05-composed-proof-receipt",
] as const;
const EXPECTED_UNION_SUBJECTS = [
	"espc02.epistemic-progress-authority",
	"sdt05.exact-content-search",
	"sdt02.revision-safe-formatter",
	"iwad01.initial-work-allocation-determinism",
	"twl-tl01.terminal-liveness-and-qualification-admission",
	"iebc01.c9.composed",
	"tdi01c3.trusted-toolchain-dependency-injection",
	"ctx01c2.bounded-context-accounting",
	"alm05.typed-policy-refusal",
] as const;

const emptyEvidence: Ctx01c2ComposedEvidenceView = { readText: () => null, sha256: () => null };
const emptyProvenance: Ctx01c2ComposedProvenance = {
	resolveTree: () => null,
	readBlobSha256: () => null,
	readBlobText: () => null,
};
const parse = (text: string) =>
	parseCtx01c2ComposedReceipt(text, { evidence: emptyEvidence, provenance: emptyProvenance });

describe("CTX composed family census", () => {
	it("holds exactly the frozen eight-family union and preserves every foreign adapter", () => {
		expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(9);
		const subjects = COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.subjectId);
		expect(subjects).toContain(CTX01C2_COMPOSED_SUBJECT_ID);
		expect(new Set(subjects).size).toBe(subjects.length);
		const kinds = COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.bindingKind);
		expect(kinds).toContain(CTX01C2_COMPOSED_BINDING_KIND);
		expect(new Set(kinds).size).toBe(kinds.length);
		for (const id of FOREIGN_SUBJECT_IDS) expect(subjects).toContain(id);
		// EXACT membership against the independently frozen union (not the array
		// under test): no unknown family, no omitted foreign family, no duplicate.
		expect([...kinds].sort()).toEqual([...EXPECTED_UNION_KINDS].sort());
		expect([...subjects].sort()).toEqual([...EXPECTED_UNION_SUBJECTS].sort());
		expect(new Set(kinds).size).toBe(EXPECTED_UNION_KINDS.length);
		expect(new Set(subjects).size).toBe(EXPECTED_UNION_SUBJECTS.length);
	});

	it("dispatches the CTX binding discriminator and keeps foreign dispatch", () => {
		const ctx = composedProofFamilyFor(CTX01C2_COMPOSED_BINDING_KIND);
		expect(ctx).not.toBeNull();
		expect(ctx?.subjectId).toBe(CTX01C2_COMPOSED_SUBJECT_ID);
		expect(ctx?.scope).toBe(CTX01C2_COMPOSED_SCOPE);
		expect(ctx?.schema).toBe(CTX01C2_COMPOSED_RECEIPT_SCHEMA);
		expect(ctx?.phaseRoster).toEqual([...CTX01C2_COMPOSED_PHASE_ROSTER]);
		expect(ctx?.finalPhaseId).toBe(CTX01C2_FINAL_PHASE_ID);
		expect(ctx?.requiredInputs.map((i) => i.path)).toEqual([...CTX01C2_ROSTER_PATHS]);
		expect(composedProofFamilyFor("unknown-binding-kind")).toBeNull();
	});

	it("registers one CTX row without altering any foreign composed row", () => {
		const rows = buildRegistrations();
		const ctxRows = rows.filter((r) => r.subjectId === CTX01C2_COMPOSED_SUBJECT_ID);
		expect(ctxRows.length).toBe(1);
		const ctx = ctxRows[0]!;
		expect(ctx.family).toBe("CTX-01-C2");
		expect(ctx.declaredScope).toBe(CTX01C2_COMPOSED_SCOPE);
		expect(ctx.binding?.kind).toBe(CTX01C2_COMPOSED_BINDING_KIND);
		// Registration alone never claims accepted CURRENT.
		expect(ctx.historical.disposition).not.toBe("QUALIFIED");
		for (const family of FOREIGN_FAMILIES) {
			expect(rows.filter((r) => r.family === family).length).toBe(1);
		}
	});

	it("admits the CTX evidence root and keeps every foreign root", () => {
		// ACT-CLINEMM-CTX-01-C7 (Q03): the ONLY CTX fresh write destination is
		// the C7 act root. The C5 and C4 roots (no successful receipt) and the
		// C2 root are SEALED read-only diagnostic/historical roots and are NOT
		// admitted as fresh write destinations.
		expect(SELECTIVE_ALLOWED_EVIDENCE_ROOTS).toContain(SELECTIVE_CTX01_C7_EVIDENCE_ROOT);
		expect(
			SELECTIVE_ALLOWED_EVIDENCE_ROOTS.filter((r) => r === SELECTIVE_CTX01_C7_EVIDENCE_ROOT).length,
		).toBe(1);
		expect(SELECTIVE_ALLOWED_EVIDENCE_ROOTS).not.toContain(SELECTIVE_CTX01_C5_EVIDENCE_ROOT);
		expect(SELECTIVE_ALLOWED_EVIDENCE_ROOTS).not.toContain(SELECTIVE_CTX01_C4_EVIDENCE_ROOT);
		expect(SELECTIVE_ALLOWED_EVIDENCE_ROOTS).not.toContain(
			SELECTIVE_CTX01_C2_SEALED_EVIDENCE_ROOT,
		);
	});
});

describe("CTX typed composed receipt validator controls", () => {
	it("refuses non-JSON and non-object receipts", () => {
		expect(parse("not json").parseError).toBe("CTX01C2_RECEIPT_PARSE_ERROR");
		expect(parse("[]").parseError).toBe("CTX01C2_RECEIPT_NOT_OBJECT");
	});

	it("derives acceptance from structure and never trusts an empty receipt", () => {
		const empty = parse("{}");
		expect(empty.acceptanceValid).toBe(false);
		const codes = empty.acceptanceReasons.map((r) => r.code);
		expect(codes).toContain("CTX01C2_SCHEMA_UNSUPPORTED");
		expect(codes).toContain("CTX01C2_SUBJECT_ID_MISMATCH");
		expect(codes).toContain("CTX01C2_PHASES_ABSENT");
		expect(codes).toContain("CTX01C2_SOURCE_INPUTS_ABSENT");
		expect(codes).toContain("CTX01C2_INVOCATION_MISSING");
	});

	it("rejects a receipt that claims CURRENT and an unconfined invocation root", () => {
		const claimed = parse(
			JSON.stringify({
				schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
				acceptedCurrentClaimed: true,
				invocation: {
					runner: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
					startedAt: "2027-01-01T00:00:00.000Z",
					argv: ["--ref", "0".repeat(40), "--out-dir", "tools/../elsewhere"],
				},
			}),
		);
		expect(claimed.acceptanceValid).toBe(false);
		const codes = claimed.acceptanceReasons.map((r) => r.code);
		expect(codes).toContain("CTX01C2_ACCEPTED_CURRENT_CLAIMED_NOT_FALSE");
		expect(codes).toContain("CTX01C2_INVOCATION_ROOT_UNCONFINED");
	});

	it("refuses an execution subject that is not conservatively equal before/after", () => {
		const drifted = parse(
			JSON.stringify({
				qualifyingSubject: {
					requestedRef: "1".repeat(40),
					head: "1".repeat(40),
					tree: "2".repeat(40),
					headAfter: "3".repeat(40),
					treeAfter: "2".repeat(40),
					worktreeCleanBefore: true,
					worktreeCleanAfter: true,
				},
			}),
		);
		expect(drifted.acceptanceValid).toBe(false);
		expect(drifted.acceptanceReasons.map((r) => r.code)).toContain(
			"CTX01C2_EXECUTION_SUBJECT_INVALID",
		);
	});

	it("refuses a closure that does not carry the complete required roster", () => {
		const missing = parse(
			JSON.stringify({
				sourceInputs: {
					before: [],
					after: [],
					drift: [],
					failures: [],
					closureFingerprintBefore: "0".repeat(64),
					closureFingerprintAfter: "0".repeat(64),
				},
			}),
		);
		expect(missing.acceptanceValid).toBe(false);
		const codes = missing.acceptanceReasons.map((r) => r.code);
		expect(codes).toContain("CTX01C2_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED");
		expect(codes).toContain("CTX01C2_SOURCE_INPUT_REQUIRED_MISSING");
	});

	it("declares a complete required-artifact set for each registered phase", () => {
		const seen = new Set<string>();
		for (const phaseId of CTX01C2_COMPOSED_PHASE_ROSTER) {
			const files = CTX01C2_PHASE_ARTIFACT_FILES[phaseId];
			expect(files.length).toBeGreaterThan(0);
			// Each phase owns its OWN summary artifact: the invocation root is a
			// flat directory, so a shared summary.json would let one phase
			// silently overwrite another phase's recorded digest.
			expect(files.some((f) => f.startsWith("summary"))).toBe(true);
			for (const f of files) {
				expect(seen.has(f)).toBe(false);
				seen.add(f);
			}
		}
	});
});
