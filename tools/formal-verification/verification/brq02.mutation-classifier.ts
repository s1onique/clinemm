// ACT-CLINEMM-VE-BRQ-02 — BLOCK-SCOPED STRICT VERIFICATION-DIAGNOSTIC CLASSIFIER.
//
// Verification-only helper. It reuses the incumbent VTK-RID diagnostic
// vocabulary and helpers (declarationStarts / enclosingDeclaration /
// parseSummary / the Verdict and Diagnostic types) and decides, from ONE pinned
// `dafny verify` run and the declaration map of the MUTATED source, whether a
// semantic mutation was rejected AT ITS FROZEN EXPECTED OBLIGATION.
//
// ONE REFINEMENT over vtk_rid.mutation-classifier.ts, forced by this model's
// observed Dafny 4.11.0 output shape and documented in the ACT evidence:
//
//   Dafny reports one error BLOCK per failing proof obligation:
//       File(line,col): Error: <message>
//       File(line,col): Related location: <message>      (zero or more)
//   Two DIFFERENT failing obligations legitimately cite the SAME related
//   proposition, and a multi-conjunct postcondition legitimately reports the
//   SAME primary site with different related citations. The incumbent's
//   line-level identity therefore flags such output as `duplicate` and returns
//   INCONCLUSIVE, although nothing is inconsistent: the line is a citation of a
//   shared premise, not a duplicated report.
//
//   Here the identity of a diagnostic is its whole BLOCK: the primary
//   (file, line, column, kind, message) PLUS the ORDERED related citations.
//   A block that repeats verbatim is still INCONCLUSIVE (fail closed).
//
// Everything else is at least as strict as the incumbent:
//   * a `Related location` line without a preceding primary is a stray line
//     (INCONCLUSIVE);
//   * primary diagnostics are bound to the actual mutated file and to the
//     declaration enclosing their own source line (timeouts to the declaration
//     Dafny names, cross-checked against the line mapping);
//   * syntax / resolution / setup / spawn / signal / process-timeout / missing
//     or truncated summary are NOT semantic kills;
//   * timeout / out-of-resource / inconclusive diagnostics NEVER count as a
//     semantic failure, even when the summary counts them as `error`;
//   * an unrecognized diagnostic kind, a foreign file identity or an
//     inconsistent exit/summary is INCONCLUSIVE.

import { basename } from "node:path"
import {
	type DeclarationStart,
	type Diagnostic,
	type DiagnosticKind,
	type Summary,
	type Verdict,
	type VerifierRun,
	enclosingDeclaration,
	parseSummary,
} from "./vtk_rid.mutation-classifier"

export interface BrqClassification {
	readonly verdict: Verdict
	readonly reason: string
	readonly expected: string
	readonly expectedSemantic: readonly Diagnostic[]
	readonly otherSemantic: readonly Diagnostic[]
	readonly failedDeclarations: readonly string[]
	readonly related: readonly Diagnostic[]
	readonly unrecognized: readonly Diagnostic[]
	readonly timeouts: readonly Diagnostic[]
	readonly resources: readonly Diagnostic[]
	readonly inconclusives: readonly Diagnostic[]
	readonly summary: Summary | null
	readonly blockCount: number
	readonly mixedDiagnostics: boolean
}

interface Block {
	readonly primary: Diagnostic
	readonly related: Diagnostic[]
}

interface ParsedOutput {
	readonly blocks: Block[]
	readonly related: Diagnostic[]
	readonly unrecognized: Diagnostic[]
	readonly foreignFile: string | null
	readonly duplicateBlock: string | null
	readonly strayLines: string[]
	readonly summary: Summary | null
}

const DIAGNOSTIC_LINE = /^(.*?)\((\d+),(\d+)\):\s*(Error|Related location):\s*(.*)$/

const SEMANTIC_PATTERNS: readonly RegExp[] = [
	/a postcondition could not be proved/i,
	/a precondition could not be proved/i,
	/a postcondition might not hold/i,
	/a precondition might not hold/i,
	/an? assertion might not hold/i,
	/could not be proved/i,
	/might not hold/i,
]

function classifyMessage(marker: string, message: string): DiagnosticKind {
	if (marker === "Related location") return "related"
	if (/timed out/i.test(message)) return "timeout"
	if (/out of resource/i.test(message) || /out of memory/i.test(message)) return "resource"
	if (/verification inconclusive/i.test(message)) return "inconclusive"
	if (SEMANTIC_PATTERNS.some((re) => re.test(message))) return "semantic"
	return "unrecognized"
}

function sameFileIdentity(a: string, b: string): boolean {
	return a === b || basename(a) === basename(b)
}

function parseBlocks(out: string, mutatedFile: string, decls: readonly DeclarationStart[]): ParsedOutput {
	const blocks: Block[] = []
	const related: Diagnostic[] = []
	const unrecognized: Diagnostic[] = []
	const strayLines: string[] = []
	let duplicateBlock: string | null = null
	let foreignFile: string | null = null
	let current: Block | null = null
	const lines = out.split("\n")
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!.replace(/\r$/, "")
		const m = DIAGNOSTIC_LINE.exec(line)
		if (!m) {
			if (/\bError:/.test(line)) strayLines.push(line.trim().slice(0, 160))
			continue
		}
		const file = m[1]!
		const lineNo = Number(m[2])
		const column = Number(m[3])
		const marker = m[4]!
		const message = m[5]!.trim()
		if (!Number.isFinite(lineNo) || lineNo <= 0) {
			strayLines.push(`invalid source line number: ${line.trim().slice(0, 160)}`)
			continue
		}
		const kind = classifyMessage(marker, message)
		if (!sameFileIdentity(file, mutatedFile) && foreignFile === null) foreignFile = file
		let declaration: string
		if (kind === "timeout" || kind === "resource" || kind === "inconclusive") {
			const named = /Verification of '([^']+)'/.exec(message)
			const byLine = enclosingDeclaration(decls, lineNo)
			if (named) {
				declaration = named[1]!
				if (byLine !== declaration) {
					strayLines.push(
						`structured declaration identity mismatch: named '${declaration}' but line ${lineNo} maps to '${byLine}'`,
					)
				}
			} else {
				declaration = byLine
			}
		} else {
			declaration = enclosingDeclaration(decls, lineNo)
		}
		const diag: Diagnostic = { kind, file, line: lineNo, column, declaration, message, raw: line.trim() }
		if (kind === "related") {
			if (current === null) {
				strayLines.push(`related location without a preceding primary diagnostic: ${line.trim().slice(0, 160)}`)
				continue
			}
			;(current.related as Diagnostic[]).push(diag)
			related.push(diag)
		} else {
			const block: Block = { primary: diag, related: [] }
			current = block
			blocks.push(block)
		}
	}
	// Close-of-block identity: re-derive and re-check every block now that its
	// related citations are complete.
	const finalSeen = new Set<string>()
	for (const block of blocks) {
		const id =
			`${basename(block.primary.file)}:${block.primary.line}:${block.primary.column}:${block.primary.kind}:${block.primary.message}` +
			`|${block.related.map((d) => `${d.line}:${d.column}:${d.message}`).join(";")}`
		if (finalSeen.has(id)) duplicateBlock = id
		finalSeen.add(id)
		if (block.primary.kind === "unrecognized") unrecognized.push(block.primary)
	}
	return { blocks, related, unrecognized, foreignFile, duplicateBlock, strayLines, summary: parseSummary(out) }
}

function buildClassification(
	verdict: Verdict,
	reason: string,
	expected: string,
	parsed: ParsedOutput,
): BrqClassification {
	const primaries = parsed.blocks.map((b) => b.primary)
	const timeouts = primaries.filter((d) => d.kind === "timeout")
	const resources = primaries.filter((d) => d.kind === "resource")
	const inconclusives = primaries.filter((d) => d.kind === "inconclusive")
	const expectedSemantic = primaries.filter((d) => d.kind === "semantic" && d.declaration === expected)
	const otherSemantic = primaries.filter((d) => d.kind === "semantic" && d.declaration !== expected)
	const failedDeclarations = [...new Set(primaries.map((d) => d.declaration ?? "(none)"))]
	return {
		verdict,
		reason,
		expected,
		expectedSemantic,
		otherSemantic,
		failedDeclarations,
		related: parsed.related,
		unrecognized: parsed.unrecognized,
		timeouts,
		resources,
		inconclusives,
		summary: parsed.summary,
		blockCount: parsed.blocks.length,
		mixedDiagnostics: expectedSemantic.length > 0 && timeouts.length + resources.length + inconclusives.length > 0,
	}
}

export function classifyBrqVerifierRun(
	run: VerifierRun,
	expected: string,
	decls: readonly DeclarationStart[],
): BrqClassification {
	const parsed = parseBlocks(run.out, run.mutatedFile, decls)
	const fail = (verdict: Verdict, reason: string): BrqClassification => buildClassification(verdict, reason, expected, parsed)

	// --- non-semantic run shapes ---
	if (run.spawnFailed) return fail("NOT_SEMANTIC_KILL", "spawn error")
	if (run.signal) return fail("NOT_SEMANTIC_KILL", `signalled (${run.signal})`)
	if (run.timedOut) return fail("NOT_SEMANTIC_KILL", "process timeout")
	const out = run.out
	if (/CLI:\s*Error:/.test(out)) return fail("NOT_SEMANTIC_KILL", "invalid invocation")
	if (/\bparse errors? detected\b/.test(out)) return fail("NOT_SEMANTIC_KILL", "syntax/parse error")
	if (/\bresolution\/type errors? detected\b/.test(out)) return fail("NOT_SEMANTIC_KILL", "resolution/type error")
	const summary = parsed.summary
	if (summary === null) return fail("NOT_SEMANTIC_KILL", "absent/truncated summary")

	// --- fail-closed integrity of the parsed diagnostics ---
	if (parsed.strayLines.length > 0) return fail("INCONCLUSIVE", `stray or inconsistent error line: ${parsed.strayLines[0]}`)
	if (parsed.unrecognized.length > 0) return fail("INCONCLUSIVE", `unrecognized diagnostic kind: ${parsed.unrecognized[0]!.message}`)
	if (parsed.foreignFile !== null) return fail("INCONCLUSIVE", `foreign file identity: ${parsed.foreignFile}`)
	if (parsed.duplicateBlock !== null) return fail("INCONCLUSIVE", `duplicate diagnostic block: ${parsed.duplicateBlock}`)

	const primaries = parsed.blocks.map((b) => b.primary)
	const semantic = primaries.filter((d) => d.kind === "semantic")
	const timeouts = primaries.filter((d) => d.kind === "timeout")
	const resources = primaries.filter((d) => d.kind === "resource")
	const inconclusives = primaries.filter((d) => d.kind === "inconclusive")

	// --- exit / summary consistency ---
	const status = run.status
	if (status === 0) {
		if (summary.errors !== 0 || summary.timeouts !== 0 || primaries.length !== 0) {
			return fail(
				"INCONCLUSIVE",
				`inconsistent exit/summary: exit 0 but errors=${summary.errors} timeouts=${summary.timeouts} diagnostics=${primaries.length}`,
			)
		}
		return fail("SURVIVED", "zero exit, zero errors, no diagnostics")
	}
	if (status !== 4) return fail("INCONCLUSIVE", `unrecognized/inconsistent exit status ${status}`)
	if (summary.errors === 0 && summary.timeouts === 0 && primaries.length === 0) {
		return fail("INCONCLUSIVE", "exit 4 with no errors, no timeouts and no diagnostics")
	}
	if (semantic.length > summary.errors) {
		return fail("INCONCLUSIVE", `inconsistent summary: ${semantic.length} semantic diagnostic(s) exceed reported errors=${summary.errors}`)
	}
	if (summary.errors > semantic.length + resources.length + inconclusives.length) {
		return fail(
			"INCONCLUSIVE",
			`inconsistent summary: reported errors=${summary.errors} exceed parsed diagnostics=${semantic.length + resources.length + inconclusives.length}`,
		)
	}
	if (timeouts.length > summary.timeouts) {
		return fail("INCONCLUSIVE", `inconsistent summary: ${timeouts.length} timeout diagnostic(s) exceed reported timeouts=${summary.timeouts}`)
	}
	if (summary.timeouts > timeouts.length) {
		return fail("INCONCLUSIVE", `inconsistent summary: reported timeouts=${summary.timeouts} exceed parsed timeouts=${timeouts.length}`)
	}

	// --- frozen expected-obligation discrimination ---
	const expectedSemantic = semantic.filter((d) => d.declaration === expected)
	const otherSemantic = semantic.filter((d) => d.declaration !== expected)
	const expectedNonSemantic = primaries.filter(
		(d) => d.declaration === expected && (d.kind === "timeout" || d.kind === "resource" || d.kind === "inconclusive"),
	)
	if (expectedSemantic.length > 0) {
		const collateral = timeouts.length + resources.length + inconclusives.length
		const reason =
			collateral > 0
				? `semantic failure at expected '${expected}' (with ${collateral} collateral timeout/resource/inconclusive diagnostic(s))`
				: `semantic failure at expected '${expected}'`
		return fail("EXPECTED_SEMANTIC_REJECTION", reason)
	}
	if (expectedNonSemantic.length > 0) {
		return fail("NOT_EXPECTED_REJECTION", `only timeout/resource/inconclusive at expected '${expected}'`)
	}
	if (otherSemantic.length > 0) {
		return fail("UNEXPECTED_SEMANTIC_REJECTION", `semantic failure at '${otherSemantic[0]!.declaration}', not expected '${expected}'`)
	}
	if (timeouts.length + resources.length + inconclusives.length > 0) {
		return fail("NOT_SEMANTIC_KILL", "only timeout/resource/inconclusive diagnostics; no semantic failure")
	}
	return fail("NOT_SEMANTIC_KILL", `missing expected diagnostic for '${expected}'`)
}
