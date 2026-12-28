/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R02) — ACCEPTED-ANSWER OCCURRENCE EVIDENCE.
 *
 * THE DEFECT THIS EXPOSES (RED at C4 entry, HEAD 001711662)
 * -------------------------------------------------------
 * An authorized ROOT-ONLY ANSWER-DELIVERY task (no file artifact, no command
 * job, by construction) has NO lawful evidence reference it can cite, so its
 * semantic root cannot be settled before C10.
 *
 * The real `resolveEvidenceRef` admits exactly two disjoint kinds:
 *   - `command-job:<jobId>` against the runtime observation authority; or
 *   - a filesystem artifact inside the authorized root.
 * An accepted nonempty FINAL ANSWER is neither. This witness drives the REAL
 * resolver predicate and the REAL evidence-reference scheme, and shows the
 * answer cannot be represented.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (NOT a live installed-extension trace).
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import {
	isRuntimeEvidenceReference,
	resolveRuntimeEvidenceReference,
	TWL_RUNTIME_EVIDENCE_REFERENCE_FORMATS,
	TWL_RUNTIME_EVIDENCE_SCHEME,
} from "../task-work-ledger/runtime-evidence-reference"

let root = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-tac01-c4-r02-answer-"))
	mkdirSync(root, { recursive: true })
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})

describe("R02 RED — an accepted answer has NO admissible evidence reference", () => {
	it("the ONLY runtime reference scheme is command-job (there is no answer-occurrence form)", () => {
		expect(TWL_RUNTIME_EVIDENCE_SCHEME).toBe("command-job:")
		expect(TWL_RUNTIME_EVIDENCE_REFERENCE_FORMATS).toHaveLength(1)
		expect(TWL_RUNTIME_EVIDENCE_REFERENCE_FORMATS[0]).toContain("command-job:")
		// No answer/transcript occurrence form is registered anywhere.
		for (const candidate of ["answer-occurrence:", "accepted-answer:", "answer:"]) {
			expect(isRuntimeEvidenceReference(candidate)).toBe(false)
		}
	})

	it("the REAL resolver refuses every answer-shaped reference (no artifact, no job)", () => {
		const deps = defaultVerificationDeps([root])
		// A root-only answer-delivery task has run NO command and produced NO
		// artifact. Every candidate form the model could try resolves to NOTHING.
		const candidates = [
			"answer-occurrence:root-1",
			"accepted-answer:root-1",
			"command-job:no-such-job",
			join(root, "no-such-artifact.md"),
			"",
		]
		for (const ref of candidates) {
			expect(deps.resolveEvidenceRef(ref), `ref should not resolve: ${ref}`).toBe(false)
		}
	})

	it("a runtime reference resolves to nothing when no observation authority is supplied", () => {
		// The incumbent filesystem-only behaviour is preserved: with no runtime
		// authority a command-job reference resolves to nothing.
		const deps = defaultVerificationDeps([root])
		expect(deps.resolveEvidenceRef("command-job:any-job")).toBe(false)
		expect(resolveRuntimeEvidenceReference("command-job:any-job", undefined, "session-1")).toBeNull()
	})

	it("the accepted answer cannot discharge an ARTIFACT-bearing condition either", () => {
		// The answer is not a substitute for a required artifact: a real
		// condition whose evidence must be an artifact still resolves nothing
		// while the artifact does not exist.
		const deps = defaultVerificationDeps([root])
		expect(deps.exists(join(root, "required-artifact.txt"))).toBe(false)
	})
})
