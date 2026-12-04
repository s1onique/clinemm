/**
 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01 (W2/W3) — CHARACTERIZATION.
 *
 * This file records the OBSERVED behaviour of the production verification
 * seam for a verification condition that LOOKS compound. It is a
 * characterization witness, not a repair and not a RED test: it asserts what
 * the production parser/evaluator actually do today, so the historical
 * incident stays reproducible and reviewable.
 *
 * Subject under test (read-only):
 *   apps/vscode/src/sdk/task-work-ledger/host-verification.ts
 *     classifyVerificationCondition / parseMachineCheckableCondition /
 *     verifyItemContract / defaultVerificationDeps
 *
 * Established facts encoded here:
 *
 *  - The machine-checkable grammar is CLOSED: `exists:<path>` and
 *    `structure:<path>:<marker|marker>`. There is no conjunction, no
 *    disjunction, no parentheses and no escaping.
 *  - `|` is a MARKER separator ONLY inside `structure:`. Inside `exists:` it
 *    is an ordinary path character, so `exists:A|exists:B|exists:C` is one
 *    `artifact_exists` contract whose operand is the whole string.
 *  - A condition that opens with a reserved prefix but fails the grammar is
 *    MALFORMED, and is answered `unavailable` — never `verified`.
 *  - A condition with no reserved prefix is a semantic claim, answered
 *    `unavailable` — never `verified`.
 *  - A legitimate file whose NAME contains `|` verifies, so the compound
 *    expression cannot be told apart from an intentionally literal operand
 *    without changing the operand syntax.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	classifyVerificationCondition,
	defaultVerificationDeps,
	parseMachineCheckableCondition,
	verifyItemContract,
} from "../task-work-ledger/host-verification"

const tempRoots: string[] = []

function tempRoot(): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-compound-characterization-"))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

describe("TWL verification condition grammar — characterization", () => {
	test("the accepted grammar is closed: exists: and structure: only", () => {
		expect(classifyVerificationCondition("exists:reports/phase0.txt")).toMatchObject({
			kind: "machine_checkable",
			contract: { kind: "artifact_exists", path: "reports/phase0.txt" },
		})
		expect(classifyVerificationCondition("structure:/tmp/x.txt:M1|M2")).toMatchObject({
			kind: "machine_checkable",
			contract: { kind: "artifact_structure", path: "/tmp/x.txt", requiredMarkers: ["M1", "M2"] },
		})
		// No reserved prefix -> a semantic claim, never machine-verifiable.
		expect(classifyVerificationCondition("unknown:A").kind).toBe("semantic_claim")
		// Reserved prefix that fails the grammar -> malformed, never prose.
		expect(classifyVerificationCondition("exists:").kind).toBe("malformed_machine_condition")
		expect(classifyVerificationCondition("exists : A").kind).toBe("malformed_machine_condition")
	})

	test("a compound-looking exists: condition is ONE literal artifact operand", () => {
		const contract = parseMachineCheckableCondition("exists:A|exists:B|exists:C")
		expect(contract).toEqual({ kind: "artifact_exists", path: "A|exists:B|exists:C" })
		// Repeated prefixes are not composition either.
		expect(parseMachineCheckableCondition("exists:exists:A")).toEqual({ kind: "artifact_exists", path: "exists:A" })
		expect(parseMachineCheckableCondition("exists:A&exists:B")).toEqual({ kind: "artifact_exists", path: "A&exists:B" })
	})

	test("H01-H04: the compound condition verifies only when the LITERAL composite artifact exists", () => {
		const root = tempRoot()
		// The operands are the RELATIVE names the production resolver resolves
		// against the authorized root, so the literal composite operand is the
		// single file name "A|exists:B|exists:C" inside that root.
		const a = path.join(root, "A")
		const b = path.join(root, "B")
		const c = path.join(root, "C")
		const literal = path.join(root, "A|exists:B|exists:C")
		const deps = defaultVerificationDeps([root])
		const condition = "exists:A|exists:B|exists:C"
		const contract = parseMachineCheckableCondition(condition)
		expect(contract).not.toBeNull()

		const verdict = () => verifyItemContract("compound", contract!, deps)

		// H01/H02/H03: the intended operands never satisfy the contract.
		fs.writeFileSync(a, "a")
		fs.writeFileSync(b, "b")
		fs.writeFileSync(c, "c")
		expect(verdict().verdict).toBe("unverified")
		fs.rmSync(c)
		expect(verdict().verdict).toBe("unverified")
		fs.rmSync(a)
		fs.rmSync(b)

		// H04: the DECISIVE discriminator — all intended artifacts absent, only
		// the literal composite file present -> the host certifies existence.
		expect(fs.existsSync(a) || fs.existsSync(b) || fs.existsSync(c)).toBe(false)
		fs.writeFileSync(literal, "literal composite witness")
		const hostVerdict = verdict()
		expect(hostVerdict.verdict).toBe("verified")
		expect(hostVerdict.cause).toBe("artifact present: A|exists:B|exists:C")
	})

	test("literal-path ambiguity: a legitimate file whose NAME contains a pipe verifies", () => {
		const root = tempRoot()
		const pipeName = path.join(root, "literal|pipe.txt")
		fs.writeFileSync(pipeName, "x")
		const deps = defaultVerificationDeps([root])
		const contract = parseMachineCheckableCondition(`exists:${pipeName}`)
		expect(contract).toEqual({ kind: "artifact_exists", path: pipeName })
		expect(verifyItemContract("pipe", contract!, deps).verdict).toBe("verified")
	})
})
