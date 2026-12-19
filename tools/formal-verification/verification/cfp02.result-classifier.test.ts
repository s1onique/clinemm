// ACT-CLINEMM-VTK-CFP-03 — W1a CLASSIFIER REGRESSION FIXTURES (RED/GREEN).
//
// These tests exercise the ACTUAL corrected classifier the CFP-02/CFP-03 runner
// consumes (cfp02.result-classifier.ts). They prove that a timeout, resource
// exhaustion, parse/type error, invalid mutation or spawn failure can NEVER be
// counted as a successful intended-proof rejection.
//
// The REQUIRED NEGATIVE CONTROL is the historical `mutant-M07.txt` timeout: the
// CFP-02 runner credited it as REJECTED_BY_VERIFIER, which is FALSE. It must
// classify as TIMEOUT_OR_RESOURCE_INCONCLUSIVE.
//
// Fixtures are replayed diagnostic text in the pinned Dafny 4.11.0 shape. The
// declaration map is the REAL kernel source, so the timeout line (574) binds to
// the real declaration `Theorem_K05_ReplayEquivalence`.
//
// Run with: bun test tools/formal-verification/verification/cfp02.result-classifier.test.ts
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "bun:test"
import { classifyBaselineRun, classifyMutantRun } from "./cfp02.result-classifier"
import {
	InvalidMutationError,
	applyUniqueEdit,
	declarationStarts,
	enclosingDeclaration,
	type VerifierRun,
} from "./vtk_rid.mutation-classifier"

const KERNEL = readFileSync(join(import.meta.dir, "cfp02.compaction-fact-conservation.dfy"), "utf8")
const DECLS = declarationStarts(KERNEL)
const EXPECTED = "Theorem_K05_ReplayEquivalence"
const MUT = "/private/var/folders/0g/x/clinemm-sandbox-temp/cfp02-M07-cwokhD/cfp02.M07.dfy"

// Provenance anchor: the exact line the historical M07 timeout reported.
const K05_LINE = KERNEL.split("\n").findIndex((l) => l.startsWith("lemma Theorem_K05_ReplayEquivalence")) + 1

function fixture(out: string, status: number | null = 4, extra: Partial<VerifierRun> = {}): VerifierRun {
	return { status, signal: null, spawnFailed: false, timedOut: false, out: out, mutatedFile: MUT, ...extra }
}

// The EXACT historical mutant-M07.txt diagnostic text (the required negative control).
const OUT_HISTORICAL_M07 = [
	`${MUT}(${K05_LINE},6): Error: Verification of 'Theorem_K05_ReplayEquivalence' timed out after 120 seconds. (the limit can be increased using --verification-time-limit)`,
	"    |",
	`${K05_LINE} | lemma Theorem_K05_ReplayEquivalence(s: State, trace: seq<TraceEntry>)`,
	"    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
	"",
	"",
	"Dafny program verifier finished with 46 verified, 0 errors, 1 time out",
].join("\n")

// A GENUINE intended postcondition failure at the expected declaration.
const OUT_GENUINE_EXPECTED_FAILURE = [
	`${MUT}(${K05_LINE},6): Error: a postcondition could not be proved on this return path`,
	"    |",
	`${K05_LINE} | lemma Theorem_K05_ReplayEquivalence(s: State, trace: seq<TraceEntry>)`,
	"    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
	"",
	"Dafny program verifier finished with 46 verified, 1 error",
].join("\n")

// A MIXED run: genuine expected failure PLUS an unrelated timeout. Only the
// intended semantic failure is credited; the timeout is NOT.
const OUT_MIXED_EXPECTED_PLUS_TIMEOUT = [
	`${MUT}(${K05_LINE},6): Error: a postcondition could not be proved on this return path`,
	"    |",
	`${K05_LINE} | lemma Theorem_K05_ReplayEquivalence(s: State, trace: seq<TraceEntry>)`,
	"    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
	"",
	`${MUT}(531,6): Error: Verification of 'Theorem_K06_CarryForwardAndRepresentation' timed out after 120 seconds. (the limit can be increased using --verification-time-limit)`,
	"    |",
	"531 | lemma Theorem_K06_CarryForwardAndRepresentation(s: State, c: Candidate)",
	"    |       ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^",
	"",
	"Dafny program verifier finished with 46 verified, 1 error, 1 time out",
].join("\n")

// A semantic failure at a DIFFERENT declaration than expected.
const OUT_UNRELATED_SEMANTIC = [
	`${MUT}(531,6): Error: an assertion might not hold`,
	"    |",
	"531 |   assert true",
	"    |          ^",
	"",
	"Dafny program verifier finished with 46 verified, 1 error",
].join("\n")

describe("CFP-03 W1a — corrected classifier: no false success for timeout/invalid/infra", () => {
	it("the declaration map binds the historical M07 timeout line to the expected theorem", () => {
		expect(enclosingDeclaration(DECLS, K05_LINE)).toBe(EXPECTED)
	})

	it("HISTORICAL M07 TIMEOUT (required negative control) is TIMEOUT_OR_RESOURCE_INCONCLUSIVE, NOT a rejection", () => {
		const c = classifyMutantRun(fixture(OUT_HISTORICAL_M07), EXPECTED, DECLS)
		expect(c.verdict).toBe("TIMEOUT_OR_RESOURCE_INCONCLUSIVE")
		expect(c.verdict).not.toBe("EXPECTED_PROPERTY_REJECTED")
		expect(c.onlyTimeoutAtExpected).toBe(true)
		expect(c.timeouts).toBe(1)
		expect(c.errors).toBe(0)
	})

	it("a GENUINE expected postcondition failure is EXPECTED_PROPERTY_REJECTED", () => {
		const c = classifyMutantRun(fixture(OUT_GENUINE_EXPECTED_FAILURE), EXPECTED, DECLS)
		expect(c.verdict).toBe("EXPECTED_PROPERTY_REJECTED")
		expect(c.semanticDeclarations).toContain(EXPECTED)
		expect(c.mixedWithTimeout).toBe(false)
	})

	it("a MIXED run credits ONLY the intended semantic failure, never the timeout", () => {
		const c = classifyMutantRun(fixture(OUT_MIXED_EXPECTED_PLUS_TIMEOUT), EXPECTED, DECLS)
		expect(c.verdict).toBe("EXPECTED_PROPERTY_REJECTED")
		expect(c.semanticDeclarations).toContain(EXPECTED)
		expect(c.mixedWithTimeout).toBe(true)
		expect(c.timeouts).toBe(1)
	})

	it("LEGITIMATE duplicate identical primaries (Dafny multi-obligation, M06 shape) still EXPECTED_PROPERTY_REJECTED", () => {
		// Mirrors M06: the same primary location repeated for distinct failing
		// obligations; the summary error count equals the primary occurrence count.
		const dup = [
			`${MUT}(${K05_LINE},6): Error: a postcondition could not be proved on this return path`,
			`${MUT}(${K05_LINE},6): Error: a postcondition could not be proved on this return path`,
			`${MUT}(${K05_LINE},0): Related location: this is the postcondition that could not be proved`,
			"Dafny program verifier finished with 47 verified, 2 errors",
		].join("\n")
		const c = classifyMutantRun(fixture(dup, 4), EXPECTED, DECLS)
		expect(c.verdict).toBe("EXPECTED_PROPERTY_REJECTED")
		expect(c.semanticDeclarations).toContain(EXPECTED)
		expect(c.errors).toBe(2)
	})

	it("an INCONSISTENT summary (reported errors exceed parsed obligations) is UNRELATED_FAILURE", () => {
		const inconsistent = [
			`${MUT}(${K05_LINE},6): Error: a postcondition could not be proved on this return path`,
			"Dafny program verifier finished with 47 verified, 5 errors",
		].join("\n")
		const c = classifyMutantRun(fixture(inconsistent, 4), EXPECTED, DECLS)
		expect(c.verdict).toBe("UNRELATED_FAILURE")
		expect(c.verdict).not.toBe("EXPECTED_PROPERTY_REJECTED")
	})

	it("an UNRELATED semantic failure at a different declaration is UNRELATED_FAILURE", () => {
		const c = classifyMutantRun(fixture(OUT_UNRELATED_SEMANTIC), EXPECTED, DECLS)
		expect(c.verdict).toBe("UNRELATED_FAILURE")
		expect(c.verdict).not.toBe("EXPECTED_PROPERTY_REJECTED")
	})

	it("a parse error (exit 2) is INVALID_INPUT, never a rejection", () => {
		const out = `1 parse errors detected in cfp02.M07.dfy\n`
		const c = classifyMutantRun(fixture(out, 2), EXPECTED, DECLS)
		expect(c.verdict).toBe("INVALID_INPUT")
	})

	it("a resolution/type error (exit 2) is INVALID_INPUT", () => {
		const out = `1 resolution/type errors detected in cfp02.M07.dfy\n`
		const c = classifyMutantRun(fixture(out, 2), EXPECTED, DECLS)
		expect(c.verdict).toBe("INVALID_INPUT")
	})

	it("a tool spawn failure is INFRASTRUCTURE_ERROR", () => {
		const c = classifyMutantRun(fixture("", null, { spawnFailed: true, status: null }), EXPECTED, DECLS)
		expect(c.verdict).toBe("INFRASTRUCTURE_ERROR")
	})

	it("a process-level timeout is INFRASTRUCTURE_ERROR, not a rejection", () => {
		const c = classifyMutantRun(fixture("", null, { timedOut: true, status: null }), EXPECTED, DECLS)
		expect(c.verdict).toBe("INFRASTRUCTURE_ERROR")
	})

	it("a signalled verifier is INFRASTRUCTURE_ERROR", () => {
		const c = classifyMutantRun(fixture("", null, { signal: "SIGKILL", status: null }), EXPECTED, DECLS)
		expect(c.verdict).toBe("INFRASTRUCTURE_ERROR")
	})

	it("a mutant that SURVIVES (exit 0, 0 errors) is SURVIVED", () => {
		const out = "Dafny program verifier finished with 47 verified, 0 errors\n"
		const c = classifyMutantRun(fixture(out, 0), EXPECTED, DECLS)
		expect(c.verdict).toBe("SURVIVED")
	})

	it("an INVALID mutation (anchor not found / ambiguous / no-op) throws before verification", () => {
		expect(() => applyUniqueEdit("lemma A() {}", "nonexistent anchor", "x")).toThrow(InvalidMutationError)
		expect(() => applyUniqueEdit("lemma A() {}", "lemma A() {}", "lemma A() {}")).toThrow(InvalidMutationError)
		expect(() => applyUniqueEdit("x lemma A() y lemma A()", "lemma A()", "lemma B()")).toThrow(InvalidMutationError)
	})
})

describe("CFP-03 W1a — baseline classifier never reports false BASELINE_VERIFIED", () => {
	const model = KERNEL
	it("a clean baseline verify is BASELINE_VERIFIED", () => {
		const out = "Dafny program verifier finished with 47 verified, 0 errors\n"
		const c = classifyBaselineRun({ status: 0, signal: null, spawnFailed: false, out }, model)
		expect(c.verdict).toBe("BASELINE_VERIFIED")
		expect(c.verified).toBe(47)
	})

	it("a baseline timeout is TIMEOUT_OR_RESOURCE_INCONCLUSIVE", () => {
		const out = `x.dfy(574,6): Error: Verification of 'Theorem_K05_ReplayEquivalence' timed out after 120 seconds.\nDafny program verifier finished with 46 verified, 0 errors, 1 time out\n`
		const c = classifyBaselineRun({ status: 0, signal: null, spawnFailed: false, out }, model)
		expect(c.verdict).toBe("TIMEOUT_OR_RESOURCE_INCONCLUSIVE")
	})

	it("exit 0 with a non-zero error count is NOT BASELINE_VERIFIED", () => {
		const out = "Dafny program verifier finished with 46 verified, 1 error\n"
		const c = classifyBaselineRun({ status: 0, signal: null, spawnFailed: false, out }, model)
		expect(c.verdict).not.toBe("BASELINE_VERIFIED")
	})
})
