/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03) —
 * THE AUTHORIZED INVOCATION of the first trusted executable predicate.
 *
 * This is the file the frozen predicate's argv runs. It is NOT the oracle: it
 * wires the subject to the oracle and asserts the result, and it exits
 * non-zero when the oracle is not satisfied.
 *
 * It contains NO inline expectation of its own — the expectation lives in
 * `eqi03.oracle.v1.ts` and is applied through
 * `oracleExpectsQualifiedCount`. That is what makes the negative control
 * meaningful: the SAME harness fails against a wrong subject.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { oracleExpectsQualifiedCount } from "./eqi03.oracle.v1"
import { deliberatelyWrongSubject, subject } from "./eqi03.subject.v1"

let workspace = ""
let qualifiedDirectory = ""

beforeEach(() => {
	workspace = mkdtempSync(join(tmpdir(), "eqi03-subject-"))
	qualifiedDirectory = join(workspace, "qualified")
	writeFileSync(join(workspace, "a.qualified"), "a")
	writeFileSync(join(workspace, "b.qualified"), "b")
	writeFileSync(join(workspace, "c.txt"), "c")
})

afterEach(() => {
	rmSync(workspace, { recursive: true, force: true })
})

describe("the authorized executable predicate", () => {
	test("the CORRECT subject satisfies the independent oracle", () => {
		// THE DISCRIMINATING ASSERTION.
		//
		// This is the ONE assertion that decides whether the AUTHORIZED
		// predicate holds for the subject under evaluation. It is evaluated
		// against the INDEPENDENT oracle, so a subject with a deliberately
		// wrong implementation FAILS HERE — and the whole authorized test
		// invocation then exits non-zero, which is what the host observes.
		//
		// The second test below is the fixture's own internal control: it
		// proves the oracle rejects a wrong implementation. It does NOT
		// decide the predicate, because the deliberately wrong subject is a
		// fixed part of the fixture rather than the subject under evaluation.
		expect(oracleExpectsQualifiedCount(subject, workspace, 2)).toBe(true)
	})

	test("the DELIBERATELY WRONG subject does NOT satisfy the same oracle", () => {
		// The fixture's own control: the same oracle rejects a wrong
		// implementation. This proves the oracle is not a tautology.
		expect(oracleExpectsQualifiedCount(deliberatelyWrongSubject, workspace, 2)).toBe(false)
	})
})
