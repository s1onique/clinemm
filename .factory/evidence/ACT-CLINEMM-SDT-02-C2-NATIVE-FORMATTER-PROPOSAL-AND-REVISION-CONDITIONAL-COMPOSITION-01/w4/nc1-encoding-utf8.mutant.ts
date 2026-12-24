// ACT-CLINEMM-SDT-02-C2 — ISOLATED NEGATIVE CONTROL 1 (F1 identity encoding).
//
// A DISPOSABLE MUTANT COPY of the pre-fix `planIdentityKey` (UTF-8 hashing of
// the length-framed canonical string) — NOT the live production function. It
// demonstrates that the old lossy encoding collapses distinct unpaired
// surrogates (encoding non-injectivity), so the ENC oracle row
// `surrogate-800-801` FLIPS to equal=true and the correspondence FAILS.
//
// This is an isolated failing control: it mutates a copy, never live
// authorization, and MUST exit non-zero to witness the defect.

import { createHash } from "node:crypto"

interface Edit { startLine: number; startCharacter: number; endLine: number; endCharacter: number; newText: string }
const base: Edit = { startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "" }

function signed(n: number): string { return Number.isFinite(n) ? String(n) : "nan" }

// MUTANT: the predecessor's UTF-8 encoding (lossy for unpaired surrogates).
function planIdentityKeyMutant(edits: readonly Edit[]): string {
	const parts: string[] = [`sdt02c2.plan.v2`, `n${edits.length}`]
	for (const edit of edits) {
		const text = edit.newText
		parts.push(`e${signed(edit.startLine)}:${signed(edit.startCharacter)}:${signed(edit.endLine)}:${signed(edit.endCharacter)}:t${text.length}:${text}`)
	}
	return createHash("sha256").update(parts.join(";"), "utf8").digest("hex")
}

const eq = planIdentityKeyMutant([{ ...base, newText: "\uD800" }]) === planIdentityKeyMutant([{ ...base, newText: "\uD801" }])
console.log(`SDT02C2_ENC|surrogate-800-801|equal=${eq ? "true" : "false"}  (MUTANT utf8)`)

// The VERIFIED oracle expects equal=false. The mutant produces equal=true => the
// encoding non-injectivity defect is reproduced; the control FAILS on purpose.
if (eq) {
	console.log("NC1_DEFECT_REPRODUCED: old UTF-8 encoding collapses U+D800 and U+D801 to the same digest")
	console.error("NEGATIVE_CONTROL_1_FAILED_AS_EXPECTED (mutation detected)")
	process.exit(1)
}
console.log("NC1_UNEXPECTED: mutant did not reproduce the defect")
process.exit(0)
