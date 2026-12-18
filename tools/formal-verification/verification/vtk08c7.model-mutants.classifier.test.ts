// ACT-CLINEMM-VTK-08-C7 W2.1 — MODEL-MUTATION CLASSIFIER CONTROLS.
//
// The C6 runner computed a kill as `exitCode !== 0 && errorLines.length > 0`:
// ANY non-zero exit that printed an `Error:` line was counted as a kill, so a
// parse error, a resolution error, an infrastructure failure, a timeout or an
// unrelated proof failure would all be admitted as semantic kills. These tests
// exercise the ACTUAL classifier the registered producer uses. The diagnostic
// text fixtures are deterministic replays of the pinned Dafny 4.11.0 shapes
// observed in this session; the malformed-mutant control runs the REAL
// verifier on a genuinely broken copy of the model.
//
// Run with: bun test tools/formal-verification/verification/vtk08c7.model-mutants.classifier.test.ts
import { describe, expect, it } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { baselineAccepted, classifyMutant, type VerifyResult } from "./vtk08c7.model-mutants"
import { VTK08_MODEL } from "../gate/kernels"

const REPO = fileURLToPath(new URL("../../..", import.meta.url))
const MUT = "/tmp/vtk08c7-classifier/work/mut.dfy"

// Controlled declaration layout: designated lemma @1, other lemma @5, function @9.
const SOURCE = [
	"lemma T02_invalid_record_not_qualifying()",
	"  ensures true",
	"{",
	"}",
	"lemma T06_stale_envelope_cannot_borrow_the_candidate()",
	"  ensures true",
	"{",
	"}",
	"function Other(): nat",
	"  ensures true",
	"{",
	"  0",
	"}",
].join("\n")

const SPEC = {
	id: "M02",
	defect: "fixture",
	from: "a",
	to: "b",
	designated: "T02_invalid_record_not_qualifying",
} as const

function result(over: Partial<VerifyResult> = {}): VerifyResult {
	return { exitCode: 4, signal: null, spawnFailed: false, timedOut: false, output: "", ...over }
}

function verdict(out: string, over: Partial<VerifyResult> = {}, spec = SPEC): string {
	return classifyMutant(spec, SOURCE, result({ output: out, ...over })).verdict
}

const DESIGNATED_SEMANTIC = [
	`${MUT}(3,0): Error: a postcondition could not be proved on this return path`,
	"",
	"Dafny program verifier finished with 66 verified, 1 error",
].join("\n")

describe("VTK-08-C7 W2.1 — the hardened model-mutation classifier admits ONLY designated semantic kills", () => {
	it("an intended SEMANTIC rejection at the DESIGNATED lemma is KILLED", () => {
		const c = classifyMutant(SPEC, SOURCE, result({ output: DESIGNATED_SEMANTIC }))
		expect(c.verdict).toBe("KILLED")
		expect(c.reason).toContain("T02_invalid_record_not_qualifying")
	})

	it("NO FALSE KILL: a PARSE/SYNTAX error on a non-zero exit is INVALID_MUTANT", () => {
		const out = `${MUT}(3,0): Error: Syntax Error: rbrace expected`
		expect(verdict(out)).toBe("INVALID_MUTANT")
		expect(verdict(out, { exitCode: 2 })).toBe("INVALID_MUTANT")
	})

	it("NO FALSE KILL: a RESOLUTION/TYPE error on a non-zero exit is INVALID_MUTANT", () => {
		expect(verdict(`${MUT}(3,0): Error: unresolved identifier: LedgerFrozen`)).toBe("INVALID_MUTANT")
		expect(verdict(`${MUT}(3,0): Error: Duplicate declaration of name TwlGate`)).toBe("INVALID_MUTANT")
	})

	it("a semantic failure at a NON-designated lemma is NOT a kill (UNEXPECTED_FAILURE)", () => {
		const out = `${MUT}(6,0): Error: a postcondition could not be proved on this return path`
		expect(verdict(out)).toBe("UNEXPECTED_FAILURE")
	})

	it("a SURVIVING mutant (verifier exit 0) is SURVIVED, never killed", () => {
		const out = "Dafny program verifier finished with 67 verified, 0 errors"
		expect(verdict(out, { exitCode: 0 })).toBe("SURVIVED")
	})

	it("nonzero exit with EMPTY output is UNEXPECTED_FAILURE, never killed", () => {
		expect(verdict("")).toBe("UNEXPECTED_FAILURE")
	})

	it("nonzero exit with output but ZERO diagnostics is UNEXPECTED_FAILURE, never killed", () => {
		expect(verdict("something went wrong but not a dafny diagnostic")).toBe("UNEXPECTED_FAILURE")
	})

	it("a TIMEOUT is INFRA_ERROR, never killed", () => {
		expect(verdict(DESIGNATED_SEMANTIC, { timedOut: true })).toBe("INFRA_ERROR")
	})

	it("a SIGNALLED child is INFRA_ERROR, never killed", () => {
		expect(verdict(DESIGNATED_SEMANTIC, { signal: "SIGTERM", exitCode: -1 })).toBe("INFRA_ERROR")
	})

	it("a SPAWN failure is INFRA_ERROR, never killed", () => {
		expect(verdict("", { spawnFailed: true, exitCode: -1 })).toBe("INFRA_ERROR")
	})

	it("an UNEXPECTED EXIT code with a designated semantic diagnostic is UNEXPECTED_FAILURE", () => {
		expect(verdict(DESIGNATED_SEMANTIC, { exitCode: 3 })).toBe("UNEXPECTED_FAILURE")
	})

	it("baseline acceptance requires the exact frozen verified/error summary", () => {
		expect(baselineAccepted(result({ exitCode: 0, output: "Dafny program verifier finished with 67 verified, 0 errors" }))).toBe(true)
		expect(baselineAccepted(result({ exitCode: 0, output: "Dafny program verifier finished with 66 verified, 0 errors" }))).toBe(false)
		expect(baselineAccepted(result({ exitCode: 0, output: "Dafny program verifier finished with 67 verified, 1 error" }))).toBe(false)
		expect(baselineAccepted(result({ exitCode: 4, output: "Dafny program verifier finished with 67 verified, 0 errors" }))).toBe(false)
		expect(baselineAccepted(result({ exitCode: 0, output: "" }))).toBe(false)
		expect(baselineAccepted(result({ exitCode: 0, timedOut: true, output: "Dafny program verifier finished with 67 verified, 0 errors" }))).toBe(false)
	})
})

// A REAL malformed mutant control: a genuinely syntax-broken copy of the frozen
// C5 model is verified by the REAL Dafny binary and classified by the ACTUAL
// classifier. The C6 classifier would have counted this as a KILL because it
// exits non-zero and prints `Error:` lines. It must NOT be a kill.
describe("VTK-08-C7 W2.1 — a REAL malformed mutant is rejected as INVALID_MUTANT (no false kill)", () => {
	const dafnyAvailable = spawnSync("dafny", ["--version"], { cwd: REPO, encoding: "utf8" }).status === 0

	it.skipIf(!dafnyAvailable)("a syntax-broken copy of the frozen model is INVALID_MUTANT, never KILLED", () => {
		const baseline = readFileSync(join(REPO, VTK08_MODEL), "utf8")
		const anchor = "function LedgerFrozen(l: Ledger): bool { l.terminal }"
		expect(baseline.split(anchor).length - 1).toBe(1)
		const malformed = baseline.replace(anchor, "function LedgerFrozen(l: Ledger): bool { l.terminal ")
		expect(malformed).not.toBe(baseline)
		const dir = mkdtempSync(join(tmpdir(), "vtk08c7-malformed-"))
		const path = join(dir, "model.dfy")
		writeFileSync(path, malformed, "utf8")
		const res = spawnSync(
			"dafny",
			["verify", "--warn-contradictory-assumptions", "--warn-redundant-assumptions", path],
			{ cwd: REPO, encoding: "utf8", timeout: 600_000 },
		)
		const out = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim()
		expect(res.status).not.toBe(0)
		const c = classifyMutant(
			{
				id: "MALFORMED",
				defect: "syntax-broken copy of the frozen model",
				from: anchor,
				to: "function LedgerFrozen(l: Ledger): bool { l.terminal ",
				designated: "T02_invalid_record_not_qualifying",
			},
			malformed,
			{
				exitCode: typeof res.status === "number" ? res.status : -1,
				signal: res.signal ?? null,
				spawnFailed: false,
				timedOut: false,
				output: out,
			},
		)
		expect(c.verdict).not.toBe("KILLED")
		expect(c.verdict).toBe("INVALID_MUTANT")
		expect(c.reason).toContain("NON_SEMANTIC_DIAGNOSTIC")
	})
})
