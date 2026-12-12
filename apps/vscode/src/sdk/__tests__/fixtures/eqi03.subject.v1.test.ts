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
		expect(oracleExpectsQualifiedCount(subject, workspace, 2)).toBe(true)
	})

	test("the DELIBERATELY WRONG subject does NOT satisfy the same oracle", () => {
		// The negative control: the same oracle, the same harness, a wrong
		// implementation. It must fail — otherwise the predicate would be
		// observing something other than behaviour.
		expect(oracleExpectsQualifiedCount(deliberatelyWrongSubject, workspace, 2)).toBe(false)
	})
})
