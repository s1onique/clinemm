/**
 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W1.1/W4.1) — CORRECTED-CONTRACT
 * REGRESSION WITNESS.
 *
 * This file WAS the reconnaissance characterization of the defect. It recorded
 * what the production parser/evaluator actually did with a condition that
 * LOOKS compound:
 *
 *   - `exists:A|exists:B|exists:C` was accepted as ONE literal path;
 *   - A, B and C could all be absent while the literal composite artifact
 *     existed, and the host still certified the obligation `verified`;
 *   - the obligation could settle as Verified and the parent could then
 *     complete.
 *
 * That historical behaviour is preserved in Git history (the reconnaissance
 * commits). It is NOT asserted here any more: a test that permanently requires
 * the defect is a test that blocks the repair. This file is now the REGRESSION
 * witness for the CORRECTED contract — the same inputs must now be refused,
 * and every legitimate operand the former permissive parser accepted must keep
 * working.
 *
 * Subject under test (read-only):
 *   apps/vscode/src/sdk/task-work-ledger/host-verification.ts
 *     classifyVerificationCondition / parseMachineCheckableCondition /
 *     verifyItemContract / defaultVerificationDeps
 *
 * The END-TO-END production-boundary witness (admission, verification,
 * receipt, completion and restored-session authority) lives in
 *   task-work-ledger.verification-authority01.test.ts
 *
 * Corrected grammar (ATOMIC — one machine predicate per condition):
 *
 *   exists:<path>
 *   structure:<path>:<marker|marker>
 *
 * Logical composition is expressed through SEPARATE mandatory child
 * obligations, never through a chained predicate inside one condition.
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
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "twl-compound-regression-"))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

describe("TWL verification condition grammar — corrected contract", () => {
	test("V06/V07: the accepted grammar is unchanged — exists: and structure: only", () => {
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

	test("V01/V04: the historical compound-shaped forms are MALFORMED, not one literal path", () => {
		// The three reproduced forms.
		for (const condition of ["exists:A|exists:B|exists:C", "exists:A&exists:B", "exists:exists:A"]) {
			expect(parseMachineCheckableCondition(condition), condition).toBeNull()
			expect(classifyVerificationCondition(condition).kind, condition).toBe("malformed_machine_condition")
		}
		// Mixed reserved prefixes, case variants and whitespace forms.
		for (const condition of [
			"exists:A|structure:B:M1",
			"structure:A:M1|exists:B",
			"EXISTS:A|EXISTS:B",
			"Exists:A | Exists:B",
			"exists : A | exists : B",
			"structure:A:M1|structure:B:M2",
		]) {
			expect(parseMachineCheckableCondition(condition), condition).toBeNull()
			expect(classifyVerificationCondition(condition).kind, condition).toBe("malformed_machine_condition")
		}
	})

	test("V02: a LITERAL COMPOSITE ARTIFACT no longer certifies the compound condition", () => {
		const root = tempRoot()
		const a = path.join(root, "A")
		const b = path.join(root, "B")
		const c = path.join(root, "C")
		// The literal composite operand the former permissive parser used.
		const literal = path.join(root, "A|exists:B|exists:C")
		const deps = defaultVerificationDeps([root])
		const condition = "exists:A|exists:B|exists:C"

		// The DECISIVE discriminator: all intended artifacts absent, only the
		// literal composite file present. Under the corrected contract the
		// condition is NOT machine-checkable, so it can never be evaluated —
		// and therefore can never yield a `verified` verdict.
		fs.writeFileSync(literal, "literal composite witness")
		expect(fs.existsSync(a) || fs.existsSync(b) || fs.existsSync(c)).toBe(false)

		const contract = parseMachineCheckableCondition(condition)
		expect(contract).toBeNull()
		expect(classifyVerificationCondition(condition).kind).toBe("malformed_machine_condition")

		// The production evaluator agrees: a malformed contract has no
		// `artifact_exists` arm that could observe the composite artifact.
		const verdict = verifyItemContract("compound", { kind: "malformed_machine_condition", condition }, deps)
		expect(verdict.verdict).not.toBe("verified")
	})

	test("V05: an ordinary pipe-bearing filename is STILL a legitimate operand", () => {
		const root = tempRoot()
		const pipeName = path.join(root, "literal|pipe.txt")
		fs.writeFileSync(pipeName, "x")
		const deps = defaultVerificationDeps([root])
		const contract = parseMachineCheckableCondition(`exists:${pipeName}`)
		expect(contract).toEqual({ kind: "artifact_exists", path: pipeName })
		expect(verifyItemContract("pipe", contract!, deps).verdict).toBe("verified")
	})

	test("V05: a colon-bearing path segment is STILL a legitimate operand", () => {
		const root = tempRoot()
		// A second reserved token that is PART OF A PATH (not chained onto the
		// first one) is not compound-shaped: only `|`, `&` and a directly
		// chained `:` make a condition compound.
		const colonName = path.join(root, "docs", "structure:notes.txt")
		fs.mkdirSync(path.dirname(colonName), { recursive: true })
		fs.writeFileSync(colonName, "x")
		const deps = defaultVerificationDeps([root])
		const condition = `exists:${colonName}`
		const contract = parseMachineCheckableCondition(condition)
		expect(contract).toEqual({ kind: "artifact_exists", path: colonName })
		expect(verifyItemContract("colon", contract!, deps).verdict).toBe("verified")
	})

	test("V07: structure marker semantics are preserved, including multiple markers", () => {
		const root = tempRoot()
		const report = path.join(root, "report.txt")
		fs.writeFileSync(report, "M1\nbody\nM2\n")
		const deps = defaultVerificationDeps([root])
		const contract = parseMachineCheckableCondition(`structure:${report}:M1|M2`)
		expect(contract).toEqual({ kind: "artifact_structure", path: report, requiredMarkers: ["M1", "M2"] })
		expect(verifyItemContract("structure", contract!, deps).verdict).toBe("verified")
		// A missing marker still fails.
		const missing = parseMachineCheckableCondition(`structure:${report}:M1|M3`)
		expect(verifyItemContract("structure-missing", missing!, deps).verdict).toBe("unverified")
	})

	test("V05: a reserved-prefix-shaped LITERAL structure marker is preserved", () => {
		const root = tempRoot()
		const report = path.join(root, "report.txt")
		// The marker text itself begins with a reserved token.
		fs.writeFileSync(report, "exists:present.txt\nbody\n")
		const deps = defaultVerificationDeps([root])
		// The condition is a SINGLE structure predicate: the marker region is
		// the whole remainder after the path, and the marker is read LITERALLY.
		const contract = parseMachineCheckableCondition(`structure:${report}:exists:present.txt`)
		expect(contract).toEqual({
			kind: "artifact_structure",
			path: report,
			requiredMarkers: ["exists:present.txt"],
		})
		expect(verifyItemContract("marker", contract!, deps).verdict).toBe("verified")
		expect(classifyVerificationCondition(`structure:${report}:exists:present.txt`).kind).toBe("machine_checkable")
	})

	test("V05: a reserved-prefix-shaped marker ATTACHED BY A SEPARATOR is refused", () => {
		const root = tempRoot()
		const report = path.join(root, "report.txt")
		fs.writeFileSync(report, "HEAD\n")
		// `|`-separated: the second element is INDISTINGUISHABLE from a chained
		// second predicate, so the form is INTENTIONALLY RESERVED (refused).
		const reserved = `structure:${report}:HEAD|exists:present.txt`
		expect(parseMachineCheckableCondition(reserved)).toBeNull()
		expect(classifyVerificationCondition(reserved).kind).toBe("malformed_machine_condition")
		// The `&` separator is reserved in the same way.
		const reservedAmp = `structure:${report}:HEAD&exists:present.txt`
		expect(parseMachineCheckableCondition(reservedAmp)).toBeNull()
		expect(classifyVerificationCondition(reservedAmp).kind).toBe("malformed_machine_condition")
	})

	test("V06: a normal exists predicate keeps its positive and negative outcomes", () => {
		const root = tempRoot()
		const deps = defaultVerificationDeps([root])
		const missing = parseMachineCheckableCondition("exists:absent.txt")
		expect(missing).toEqual({ kind: "artifact_exists", path: "absent.txt" })
		expect(verifyItemContract("missing", missing!, deps).verdict).toBe("unverified")
		fs.writeFileSync(path.join(root, "present.txt"), "x")
		const present = parseMachineCheckableCondition("exists:present.txt")
		expect(verifyItemContract("present", present!, deps).verdict).toBe("verified")
	})
})
