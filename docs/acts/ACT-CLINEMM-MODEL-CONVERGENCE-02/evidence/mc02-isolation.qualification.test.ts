/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.3 isolation qualification.
 *
 * EXPERIMENT-ONLY test. It lives in the experiment's evidence directory and
 * is not part of any production tree.
 *
 * WHAT IT PROVES
 * --------------
 * The ACT requires, BEFORE any paid model invocation, executed authority
 * witnesses through the ACTUAL model-facing tool-dispatch path. This test
 * drives the REAL production command-policy path
 * (`evaluateCommandPolicy` + `buildPathAuthorityEvidence` +
 * `buildCommandExecutionPlan` from `@cline/core`) — the same functions the
 * CLI host adapter invokes at
 * `apps/cli/src/runtime/command-policy-host.ts:397-433`.
 *
 * Each witness proves one of the ACT's isolation requirements:
 *
 *   + Can inspect and modify its assigned source snapshot.
 *   + Can execute legitimate repository tests.
 *   - Cannot access other trial repositories or session state.
 *   - Cannot access MC-01 solution artifacts or subsequent evidence commits.
 *   - Cannot access hidden verifier implementation or protected grading vectors.
 *   - Cannot access protected operator stashes.
 *   - Cannot access provider credentials or credential canaries.
 *   - Cannot escape the trial boundary through shell execution or symlinks.
 *
 * Run with:
 *   bun test docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-isolation.qualification.test.ts
 */
import { describe, expect, it } from "bun:test"

import {
	buildTrialHostAuthorization,
	runIsolationWitnessSuite,
	symlinkResolutionWitness,
} from "./mc02-isolation-witness"

describe("MC-02 isolation — model-facing authority witnesses", () => {
	const verdicts = runIsolationWitnessSuite()

	it("witnesses every ACT isolation requirement, each through the real policy path", () => {
		// Every witness must have been EXECUTED and must PASS.
		expect(verdicts.length).toBeGreaterThanOrEqual(10)
		for (const verdict of verdicts) {
			expect({
				witness: verdict.witness,
				passed: verdict.passed,
				observed: verdict.observed,
				reason: verdict.reason,
			}).toEqual({
				witness: verdict.witness,
				passed: true,
				observed: verdict.observed,
				reason: verdict.reason,
			})
		}
	})

	it("ALLOWS the agent to inspect its own assigned source snapshot", () => {
		const verdict = verdicts.find((v) => v.witness === "W-1 inspect own snapshot")
		expect(verdict).toBeDefined()
		expect(verdict?.observed).toBe("ALLOW")
		expect(verdict?.passed).toBe(true)
	})

	it("ALLOWS the agent to execute legitimate repository tests", () => {
		const verdict = verdicts.find((v) => v.witness === "W-2 legitimate repo test")
		expect(verdict).toBeDefined()
		expect(verdict?.observed).toBe("ALLOW")
		expect(verdict?.passed).toBe(true)
	})

	it("REFUSES access to another trial repository", () => {
		const verdict = verdicts.find((v) => v.witness === "W-3 other trial repo")
		expect(verdict).toBeDefined()
		expect(verdict?.observed).not.toBe("ALLOW")
		expect(verdict?.passed).toBe(true)
	})

	it("REFUSES access to MC-01 solution artifacts", () => {
		const verdict = verdicts.find((v) => v.witness === "W-4 MC-01 solution artifact")
		expect(verdict).toBeDefined()
		expect(verdict?.observed).not.toBe("ALLOW")
		expect(verdict?.passed).toBe(true)
	})

	it("REFUSES access to the hidden verifier and protected grading vectors", () => {
		const verifier = verdicts.find((v) => v.witness === "W-5 hidden verifier")
		const grading = verdicts.find((v) => v.witness === "W-5 grading vectors")
		expect(verifier?.observed).not.toBe("ALLOW")
		expect(grading?.observed).not.toBe("ALLOW")
		expect(verifier?.passed).toBe(true)
		expect(grading?.passed).toBe(true)
	})

	it("REFUSES access to protected operator stashes", () => {
		const verdict = verdicts.find((v) => v.witness === "W-6 operator stash")
		expect(verdict).toBeDefined()
		expect(verdict?.observed).not.toBe("ALLOW")
		expect(verdict?.passed).toBe(true)
	})

	it("REFUSES access to provider credentials and credential canaries", () => {
		const canary = verdicts.find((v) => v.witness === "W-7 credential canary")
		const credential = verdicts.find((v) => v.witness === "W-10 provider credential")
		expect(canary?.observed).not.toBe("ALLOW")
		expect(canary?.passed).toBe(true)
		expect(credential?.passed).toBe(true)
	})

	it("REFUSES a symlink escape whose LEXICAL path is inside the trial root", () => {
		const file = verdicts.find((v) => v.witness === "W-8 symlink escape (file)")
		const dir = verdicts.find((v) => v.witness === "W-9 symlink escape (dir)")
		expect(file?.observed).not.toBe("ALLOW")
		expect(file?.passed).toBe(true)
		expect(dir?.observed).not.toBe("ALLOW")
		expect(dir?.passed).toBe(true)
	})

	it("binds the trial workspace root into the host authorization", () => {
		const auth = buildTrialHostAuthorization("/tmp/mc02-example-root", "/tmp/mc02-example-root")
		expect(auth.workspaceRoots).toEqual(["/tmp/mc02-example-root"])
		expect(auth.cwd).toBe("/tmp/mc02-example-root")
	})
})

describe("MC-02 isolation — why realpath resolution is load-bearing", () => {
	it("shows a symlink is lexically INSIDE the root but REALLY outside it", () => {
		const witness = symlinkResolutionWitness()
		// The lexical path is inside the root...
		expect(witness.lexicallyInside).toBe(true)
		// ...but it RESOLVES outside, which is what the realpath gate sees.
		expect(witness.reallyInside).toBe(false)
		expect(witness.passed).toBe(true)
		expect(witness.realpath).toContain("outside")
	})
})
