/**
 * ACT-CLINEMM-SDT-05 — ISOLATED NEGATIVE CONTROL 3 (UTF-8 byte bound).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts`). Executed explicitly to
 * demonstrate the finalizer gate DISCRIMINATES against the exact defect:
 * substituting a UTF-16 code-unit LENGTH check for the real UTF-8 BYTE check, so
 * a multibyte (escaped-JSON) result overshoots the host byte cap while a
 * code-unit length still looks like it fits.
 *
 * EXPECTED TO FAIL (exit non-zero).
 */
import {
	EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES,
	type ExactContentSearchMatch,
	type ExactContentSearchResult,
	finalizeExactContentSearchResult,
} from "./exact-content-search"

/** Build a result whose UTF-8 byte length exceeds its UTF-16 length. */
function multibyteResult(): ExactContentSearchResult {
	const preview = "é".repeat(200) // each 'é' is 1 UTF-16 unit but 2 UTF-8 bytes
	const matches: ExactContentSearchMatch[] = [0, 1, 2].map((i) => ({
		path: `src/file${i}.txt`,
		line: i + 1,
		column: 1,
		preview,
		previewClipped: true,
	}))
	return {
		operationId: "nc3",
		status: "complete",
		literal: "é",
		directory: ".",
		matches,
		matchCount: matches.length,
		matchedLineCount: matches.length,
		truncated: false,
		visitedDirectoryCount: 1,
		consideredEntryCount: 3,
		openedFileCount: 3,
		completedFileCount: 3,
		readByteCount: 600,
		skippedNonTextCount: 0,
		filteredProtectedCount: 0,
		skippedLinkCount: 0,
		authorityApplied: true,
	}
}

const result = multibyteResult()
const json = JSON.stringify(result)
const byteLen = Buffer.byteLength(json, "utf8")
const codeUnitLen = json.length
// Pick a cap strictly BETWEEN the code-unit length and the byte length, and
// above the feasible floor.
const cap = Math.max(
	EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES,
	Math.min(byteLen - 1, codeUnitLen + Math.floor((byteLen - codeUnitLen) / 2)),
)

// The REAL production finalizer enforces the UTF-8 byte bound.
const finalized = finalizeExactContentSearchResult(result, cap)
const productionBytes = Buffer.byteLength(JSON.stringify(finalized), "utf8")
const oracle = `bytesLeCap=${productionBytes <= cap}|rows=${finalized.matches.length}`

// DISPOSABLE MUTANT: uses the UTF-16 code-unit length instead of UTF-8 bytes.
function mutantFitsByCodeUnits(r: ExactContentSearchResult, c: number): ExactContentSearchResult {
	return JSON.stringify(r).length <= c ? r : { ...r, matches: [], matchCount: 0 }
}
const mutated = mutantFitsByCodeUnits(result, cap)
const mutantBytes = Buffer.byteLength(JSON.stringify(mutated), "utf8")
const mutantRow = `bytesLeCap=${mutantBytes <= cap}|rows=${mutated.matches.length}`

if (mutantRow === oracle) {
	process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
	process.exit(0)
}
process.stderr.write(
	`CORRESPONDENCE_MISMATCH_DETECTED NC3 oracle=${oracle} mutant=${mutantRow} cap=${cap} byteLen=${byteLen} codeUnitLen=${codeUnitLen} productionBytes=${productionBytes} mutantBytes=${mutantBytes}\n`,
)
process.exit(1)
