// ACT-CLINEMM-VTK-RID-C2 — F04 CONTROL-MATRIX RED/GREEN TESTS.
//
// These tests exercise the ACTUAL shared classifier used by the mutation
// runner (vtk_rid.mutation-classifier.ts). The fixtures are reproducers built
// from the PINNED Dafny 4.11.0 diagnostic shapes observed in this session
// (e.g. `... (980,12): Error: a postcondition could not be proved on this
// return path`, `... (976,29): Related location: ...`, `... Error: Verification
// of 'X' timed out after 30 seconds...`, and the summary `..., 1 error, 1 time
// out`). They are FIXTURES (replayed diagnostic text), not live verifier output;
// the live capture of the same shape is stored at
// .factory/evidence/ACT-CLINEMM-VTK-RID-C2/fixtures/live-m01-verify.out.
//
// Run with: bun test tools/formal-verification/verification/vtk_rid.mutation-classifier.test.ts
import { describe, expect, it } from "bun:test"
import {
	InvalidMutationError,
	applyUniqueEdit,
	classifyVerifierRun,
	declarationStarts,
	type VerifierRun,
} from "./vtk_rid.mutation-classifier"

const MUT = "/tmp/vtk-rid-test/work/mut.dfy"
// Controlled declaration layout: Target @1, Other @5, F @9.
const SOURCE = [
	"lemma Target()",
	"  ensures true",
	"{",
	"}",
	"lemma Other()",
	"  ensures true",
	"{",
	"}",
	"function F(): nat",
	"  decreases 0",
	"{",
	"  0",
	"}",
].join("\n")
const DECLS = declarationStarts(SOURCE)

function fixture(out: string, status: number | null = 4, extra: Partial<VerifierRun> = {}): VerifierRun {
	return { status, signal: null, spawnFailed: false, timedOut: false, out, mutatedFile: MUT, ...extra }
}

function classify(out: string, expected: string, status: number | null = 4, extra: Partial<VerifierRun> = {}) {
	return classifyVerifierRun(fixture(out, status, extra), expected, DECLS)
}

const OUT_SEMANTIC_AT_EXPECTED = [
	`${MUT}(3,10): Error: an assertion might not hold`,
	"    |",
	"3 |   assert true",
	"    |          ^",
	"",
	"Dafny program verifier finished with 9 verified, 1 error",
].join("\n")

// C1 M01 shape: an expected postcondition failure PLUS an unrelated timeout.
const OUT_M01_MIXED = [
	`${MUT}(3,10): Error: a postcondition could not be proved on this return path`,
	"    |",
	"3 |   if k == 0 {",
	"    |             ^",
	"",
	`${MUT}(2,12): Related location: this is the postcondition that could not be proved`,
	"    |",
	"2 |   ensures true",
	"    |            ^^",
	"",
	`${MUT}(6,6): Error: Verification of 'Other' timed out after 30 seconds. (the limit can be increased using --verification-time-limit)`,
	"     |",
	"6 |   ensures true",
	"     |       ^^^^",
	"",
	"Dafny program verifier finished with 228 verified, 1 error, 1 time out",
].join("\n")

// THE F04 FALSE POSITIVE: expected-declaration TIMEOUT + unrelated semantic error.
const OUT_EXPECTED_TIMEOUT_PLUS_OTHER_SEMANTIC = [
	`${MUT}(2,6): Error: Verification of 'Target' timed out after 30 seconds. (the limit can be increased using --verification-time-limit)`,
	`${MUT}(6,10): Error: a postcondition could not be proved on this return path`,
	"Dafny program verifier finished with 8 verified, 1 error, 1 time out",
].join("\n")

const OUT_EXPECTED_RESOURCE_ONLY = [
	`${MUT}(2,6): Error: Verification of 'Target' out of resource (rlimit reached)`,
	"Dafny program verifier finished with 8 verified, 1 error",
].join("\n")

const OUT_EXPECTED_INCONCLUSIVE_ONLY = [
	`${MUT}(2,6): Error: Verification of 'Target' resulted in verification inconclusive`,
	"Dafny program verifier finished with 8 verified, 1 error",
].join("\n")

const OUT_OTHER_SEMANTIC_ONLY = [
	`${MUT}(6,10): Error: a postcondition could not be proved on this return path`,
	"Dafny program verifier finished with 9 verified, 1 error",
].join("\n")

describe("F04 classifier control matrix — semantic rejection", () => {
	it("expected assertion/postcondition failure + error exit + completed parse => EXPECTED_SEMANTIC_REJECTION", () => {
		const c = classify(OUT_SEMANTIC_AT_EXPECTED, "Target")
		expect(c.verdict).toBe("EXPECTED_SEMANTIC_REJECTION")
		expect(c.expectedSemantic).toHaveLength(1)
		expect(c.mixedDiagnostics).toBe(false)
	})

	it("C1 M01 (expected semantic failure + unrelated timeout) => expected semantic rejection, timeout retained separately", () => {
		const c = classify(OUT_M01_MIXED, "Target")
		expect(c.verdict).toBe("EXPECTED_SEMANTIC_REJECTION")
		expect(c.expectedSemantic).toHaveLength(1)
		expect(c.timeouts).toHaveLength(1)
		expect(c.timeouts[0]!.declaration).toBe("Other")
		expect(c.mixedDiagnostics).toBe(true)
		expect(c.related).toHaveLength(1)
	})

	it("expected-declaration timeout + unrelated semantic error => NOT_EXPECTED_REJECTION (no timeout kill)", () => {
		const c = classify(OUT_EXPECTED_TIMEOUT_PLUS_OTHER_SEMANTIC, "Target")
		expect(c.verdict).toBe("NOT_EXPECTED_REJECTION")
		expect(c.expectedNonSemantic).toHaveLength(1)
		expect(c.otherSemantic).toHaveLength(1)
	})

	it("expected-declaration out-of-resource only => NOT_EXPECTED_REJECTION", () => {
		const c = classify(OUT_EXPECTED_RESOURCE_ONLY, "Target")
		expect(c.verdict).toBe("NOT_EXPECTED_REJECTION")
		expect(c.resources).toHaveLength(1)
	})

	it("expected-declaration inconclusive only => NOT_EXPECTED_REJECTION", () => {
		const c = classify(OUT_EXPECTED_INCONCLUSIVE_ONLY, "Target")
		expect(c.verdict).toBe("NOT_EXPECTED_REJECTION")
		expect(c.inconclusives).toHaveLength(1)
	})

	it("semantic failure at another declaration only => UNEXPECTED_SEMANTIC_REJECTION", () => {
		const c = classify(OUT_OTHER_SEMANTIC_ONLY, "Target")
		expect(c.verdict).toBe("UNEXPECTED_SEMANTIC_REJECTION")
		expect(c.otherSemantic).toHaveLength(1)
	})
})

describe("F04 classifier control matrix — not semantic kills, survived, fail closed", () => {
	it("syntax/parse error => NOT_SEMANTIC_KILL", () => {
		const out = [`${MUT}(2,5): Error: invalid syntax here`, "1 parse errors detected in " + MUT].join("\n")
		expect(classify(out, "Target", 2).verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("resolution/type error => NOT_SEMANTIC_KILL", () => {
		const out = [`${MUT}(2,5): Error: unresolved identifier x`, `1 resolution/type errors detected in ${MUT}`].join("\n")
		expect(classify(out, "Target", 2).verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("spawn error => NOT_SEMANTIC_KILL", () => {
		expect(classify("", "Target", null, { spawnFailed: true }).verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("signalled termination => NOT_SEMANTIC_KILL", () => {
		expect(classify("", "Target", null, { signal: "SIGKILL" }).verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("platform process timeout => NOT_SEMANTIC_KILL", () => {
		expect(classify("", "Target", null, { timedOut: true }).verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("absent/truncated summary => NOT_SEMANTIC_KILL", () => {
		const out = `${MUT}(3,10): Error: an assertion might not hold`
		expect(classify(out, "Target").verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("timeout elsewhere only (missing expected diagnostic) => NOT_SEMANTIC_KILL", () => {
		// The pinned summary counts timeouts separately from errors, so a
		// timeout-only run reports `0 errors, 1 time out`.
		const out = [
			`${MUT}(6,6): Error: Verification of 'Other' timed out after 30 seconds. (the limit can be increased using --verification-time-limit)`,
			"Dafny program verifier finished with 8 verified, 0 errors, 1 time out",
		].join("\n")
		expect(classify(out, "Target").verdict).toBe("NOT_SEMANTIC_KILL")
	})

	it("zero exit, no errors, no diagnostics => SURVIVED", () => {
		const out = "Dafny program verifier finished with 230 verified, 0 errors"
		expect(classify(out, "Target", 0).verdict).toBe("SURVIVED")
	})

	it("unrecognized diagnostic kind => INCONCLUSIVE (fail closed)", () => {
		const out = [
			`${MUT}(3,10): Error: this is a brand new diagnostic kind`,
			"Dafny program verifier finished with 9 verified, 1 error",
		].join("\n")
		expect(classify(out, "Target").verdict).toBe("INCONCLUSIVE")
	})

	it("inconsistent exit/summary (exit 0 with an error) => INCONCLUSIVE", () => {
		expect(classify(OUT_SEMANTIC_AT_EXPECTED, "Target", 0).verdict).toBe("INCONCLUSIVE")
	})

	it("inconsistent exit/summary (exit 4 with zero errors) => INCONCLUSIVE", () => {
		const out = "Dafny program verifier finished with 230 verified, 0 errors"
		expect(classify(out, "Target", 4).verdict).toBe("INCONCLUSIVE")
	})

	it("duplicate diagnostic identity => INCONCLUSIVE", () => {
		const out = [
			`${MUT}(3,10): Error: an assertion might not hold`,
			`${MUT}(3,10): Error: an assertion might not hold`,
			"Dafny program verifier finished with 8 verified, 2 errors",
		].join("\n")
		expect(classify(out, "Target").verdict).toBe("INCONCLUSIVE")
	})

	it("foreign file identity => INCONCLUSIVE", () => {
		const out = [
			`${MUT}(3,10): Error: an assertion might not hold`,
			`/tmp/vtk-rid-test/work/other.dfy(4,10): Error: an assertion might not hold`,
			"Dafny program verifier finished with 8 verified, 2 errors",
		].join("\n")
		expect(classify(out, "Target").verdict).toBe("INCONCLUSIVE")
	})

	it("no-op or ambiguous mutation anchor => InvalidMutation, fail closed before verification", () => {
		expect(() => applyUniqueEdit("abc", "abc", "abc")).toThrow(InvalidMutationError)
		expect(() => applyUniqueEdit("aaa", "a", "b")).toThrow(InvalidMutationError)
		expect(() => applyUniqueEdit("abc", "z", "y")).toThrow(InvalidMutationError)
		expect(applyUniqueEdit("x-by", "by", "BY")).toBe("x-BY")
	})
})

