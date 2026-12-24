// ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01 (W2)
//
// FOCUSED CONTROLS FOR THE SDT-05 COMPOSED FAMILY DESCRIPTOR (dormant increment).
//
// These are SYNTHETIC structural discriminators: they assert the descriptor's
// identity/scope/schema are distinct from ESPC (so a differently named model can
// never masquerade as an ESPC receipt), that the fixed phase roster carries a
// content-free derived final, and that the whole-file source-input closure is
// complete against the real repository. They are NOT a proof-execution or
// acceptance claim.
//
// Run with: bun test tools/formal-verification/verification/sdt05.composed.campaign.test.ts
import { describe, expect, it } from "bun:test";
import { join } from "node:path";

import {
	SDT05_COMPOSED_ACT_ID,
	SDT05_COMPOSED_EVIDENCE_ROOT,
	SDT05_COMPOSED_PHASE_ROSTER,
	SDT05_COMPOSED_RECEIPT_FILENAME,
	SDT05_COMPOSED_RECEIPT_SCHEMA,
	SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT05_COMPOSED_SCOPE,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_COMPOSED_SUBJECT_ID,
	SDT05_EXECUTION_OWNER_ACT_ID,
	SDT05_FINAL_PHASE_ID,
	computeSdt05ValueImportClosure,
	sdt05ClosureCompletenessFailures,
	sdt05DescriptorSourceFailures,
} from "./sdt05.composed.campaign";
import {
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_SCHEMA,
	ESPC02_COMPOSED_SCOPE,
	ESPC02_COMPOSED_SUBJECT_ID,
} from "./espc02.composed.campaign";

const REPO_ROOT = join(import.meta.dir, "../../..");

describe("SDT-05 composed family descriptor — identity is distinct from ESPC", () => {
	it("has its own subject id, declared scope and receipt schema", () => {
		expect(SDT05_COMPOSED_SUBJECT_ID).toBe("sdt05.exact-content-search");
		expect(SDT05_COMPOSED_SUBJECT_ID).not.toBe(ESPC02_COMPOSED_SUBJECT_ID);
		expect(SDT05_COMPOSED_SCOPE).not.toBe(ESPC02_COMPOSED_SCOPE);
		expect(SDT05_COMPOSED_RECEIPT_SCHEMA).not.toBe(ESPC02_COMPOSED_RECEIPT_SCHEMA);
		expect(SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION).toBe("1.0.0");
		// The schema is a SCHEMA name, never the declared qualification scope.
		expect(SDT05_COMPOSED_RECEIPT_SCHEMA).not.toBe(SDT05_COMPOSED_SCOPE);
		// The DEFINITION act is conserved verbatim; the EXECUTION owner is the
		// fresh C3-C1 act that runs the campaign and owns its confined root.
		expect(SDT05_COMPOSED_EVIDENCE_ROOT).toBe(
			".factory/evidence/ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01",
		);
		expect(SDT05_COMPOSED_RECEIPT_FILENAME).toBe("campaign-receipt.json");
		expect(SDT05_COMPOSED_ACT_ID).toBe("ACT-CLINEMM-CQ-06-C3-BOUNDED-FORMAL-PROOF-FAMILY-ENROLLMENT-01");
		expect(SDT05_EXECUTION_OWNER_ACT_ID).toBe(
			"ACT-CLINEMM-CQ-06-C3-C1-C1-SDT05-SOURCE-CLOSURE-AND-EXECUTABLE-QUALIFICATION-01",
		);
		expect(SDT05_COMPOSED_ACT_ID).not.toBe(SDT05_EXECUTION_OWNER_ACT_ID);
	});

	it("has its own fixed four-phase roster with a content-free derived final", () => {
		expect([...SDT05_COMPOSED_PHASE_ROSTER]).toEqual([
			"MODEL_VERIFY_AUDIT",
			"ORACLE_GENERATION",
			"CORRESPONDENCE_WITNESS",
			"ADVERSE",
		]);
		// Distinct from the ESPC roster (no cross-family phase substitution).
		expect([...SDT05_COMPOSED_PHASE_ROSTER]).not.toEqual([...ESPC02_COMPOSED_PHASE_ROSTER]);
		// The derived final is never a required input phase.
		expect((SDT05_COMPOSED_PHASE_ROSTER as readonly string[]).includes(SDT05_FINAL_PHASE_ID)).toBe(false);
		// No duplicate phase ids.
		expect(new Set(SDT05_COMPOSED_PHASE_ROSTER).size).toBe(SDT05_COMPOSED_PHASE_ROSTER.length);
	});
});

describe("SDT-05 composed family descriptor — whole-file source-input closure", () => {
	it("resolves every roster path to an existing regular file with no duplicates", () => {
		expect(sdt05DescriptorSourceFailures(REPO_ROOT)).toEqual([]);
	});

	// Load-bearing regression for the measured source-closure defect: the real
	// repository value-import closure must be fully covered by the canonical
	// roster, and the guard must actually REFUSE an incomplete or duplicated
	// roster (a check that can never fail is not a check).
	it("covers the real value-import closure completely and refuses omissions/duplicates", () => {
		const closure = computeSdt05ValueImportClosure(REPO_ROOT);
		// The closure is genuinely non-trivial, so the zero below is not vacuous.
		expect(closure.length).toBeGreaterThan(0);
		expect(sdt05DescriptorSourceFailures(REPO_ROOT)).toEqual([]);
		expect(sdt05ClosureCompletenessFailures(REPO_ROOT)).toEqual([]);

		// Canonical roster: unique paths, every closure member present.
		const rosterPaths = SDT05_COMPOSED_SOURCE_INPUTS.map((spec) => spec.path);
		expect(new Set(rosterPaths).size).toBe(rosterPaths.length);
		for (const member of closure) expect(rosterPaths).toContain(member);

		// OMISSION discriminator: dropping an actually-discovered material import
		// from a controlled roster must be refused.
		const victim = closure[0]!;
		const omitted = SDT05_COMPOSED_SOURCE_INPUTS.filter((spec) => spec.path !== victim);
		expect(sdt05ClosureCompletenessFailures(REPO_ROOT, omitted)).toContain(
			`SDT05_CLOSURE_ROSTER_INCOMPLETE:${victim}`,
		);

		// DUPLICATE discriminator: a controlled roster repeating a real entry must
		// be refused (no double-counted coverage).
		const duplicated = [...SDT05_COMPOSED_SOURCE_INPUTS, SDT05_COMPOSED_SOURCE_INPUTS[0]!];
		expect(sdt05DescriptorSourceFailures(REPO_ROOT, duplicated)).toContain(
			`SDT05_SOURCE_INPUT_DUPLICATE:${SDT05_COMPOSED_SOURCE_INPUTS[0]!.path}`,
		);
	});

	it("declares the five tracked SDT-05 proof/harness files by ownership role", () => {
		const byPath = new Map(SDT05_COMPOSED_SOURCE_INPUTS.map((s) => [s.path, s.role] as const));
		const expected: Record<string, string> = {
			"tools/formal-verification/verification/sdt05.exact-content-search.dfy": "dafny-model:parent",
			"tools/formal-verification/verification/sdt05c1.authority-read-budget-exact-content.dfy": "dafny-model:c1",
			"tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy": "correspondence-harness:c1",
			"tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy": "dafny-model:c2",
			"tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy": "correspondence-harness:c2",
		};
		for (const [path, role] of Object.entries(expected)) {
			expect(byPath.get(path)).toBe(role);
		}
	});

	it("includes named witnesses, adverse runners, oracle fixtures, seams and toolchain", () => {
		const roles = new Set(SDT05_COMPOSED_SOURCE_INPUTS.map((s) => s.role));
		for (const required of [
			"correspondence-test:parent",
			"witness-test:parent",
			"adverse-runner:parent",
			"adverse-runner:c1",
			"adverse-runner:c2",
			"oracle-fixture:parent",
			"oracle-harness:c1",
			"oracle-harness:c2",
			"production-seam:exact-content-search",
			"production-config:tool-policies",
			"toolchain-lock",
			"workspace-dependency-lock",
		]) {
			expect(roles.has(required)).toBe(true);
		}
	});
});
