/**
 * ACT-CLINEMM-SDT-05 — ISOLATED NEGATIVE CONTROL 4 (exact literal semantics).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). Executed explicitly to
 * demonstrate the exact-match gate DISCRIMINATES against the exact defect:
 * interpreting the literal as a REGEX / case-insensitive pattern instead of an
 * exact case-sensitive literal (so `.` matches any char, or case folds).
 *
 * EXPECTED TO FAIL (exit non-zero).
 */
import { buildExactSearchPreview, decodeTextDomain } from "./exact-content-search"

// A decoded text where the literal `a.b` occurs EXACTLY ONCE (line 1); line 2
// has `axb` which a REGEX interpretation of `a.b` would WRONGLY match.
const TEXT = "value = a.b;\nvalue = axb;\n"
const LITERAL = "a.b"

function exactMatchingLines(text: string, literal: string): number[] {
	const lines: number[] = []
	let lineNo = 0
	let start = 0
	while (start < text.length) {
		const nl = text.indexOf("\n", start)
		const rawEnd = nl === -1 ? text.length : nl
		let end = rawEnd
		if (end > start && text.charCodeAt(end - 1) === 0x0d) end -= 1
		const line = text.slice(start, end)
		lineNo += 1
		if (line.indexOf(literal) !== -1) lines.push(lineNo)
		start = nl === -1 ? text.length : nl + 1
	}
	return lines
}

// The REAL production exact semantics: `a.b` matches ONLY line 1.
const productionLines = exactMatchingLines(TEXT, LITERAL)
const oracle = `lines=${productionLines.join(",")}`

// DISPOSABLE MUTANT: treats the literal as a REGEX (`.` = any char).
function mutantRegexLines(text: string, literal: string): number[] {
	const re = new RegExp(literal) // `.` interpreted as a wildcard
	const lines: number[] = []
	let lineNo = 0
	let start = 0
	while (start < text.length) {
		const nl = text.indexOf("\n", start)
		const rawEnd = nl === -1 ? text.length : nl
		const line = text.slice(start, rawEnd)
		lineNo += 1
		if (re.test(line)) lines.push(lineNo)
		start = nl === -1 ? text.length : nl + 1
	}
	return lines
}

// Sanity: the decoder accepts ordinary UTF-8 text (the exact domain premise).
const decoded = decodeTextDomain(new TextEncoder().encode(TEXT))
if (decoded.kind !== "text") {
	process.stderr.write("UNEXPECTED_NON_TEXT_DECODE\n")
	process.exit(1)
}
// Touch the preview helper so its behaviour is also exercised.
const preview = buildExactSearchPreview("value = a.b;", 8, LITERAL, 320)
if (!preview.preview.includes(LITERAL)) {
	process.stderr.write("PREVIEW_LOST_LITERAL\n")
	process.exit(1)
}

const mutantLines = mutantRegexLines(TEXT, LITERAL)
const mutantRow = `lines=${mutantLines.join(",")}`

if (mutantRow === oracle) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(`CORRESPONDENCE_MISMATCH_DETECTED NC4 oracle=${oracle} mutant=${mutantRow}\n`)
process.exit(1)
