// ACT-CLINEMM-VTK-RID-C2 — F04 STRICT VERIFICATION-DIAGNOSTIC CLASSIFIER.
//
// Verification-only helper. It decides, from ONE pinned `dafny verify` run and
// the declaration map of the MUTATED source, whether a semantic mutation was
// rejected AT ITS FROZEN EXPECTED OBLIGATION.
//
// The C1 runner admitted a false positive: a generic `Error` line + aggregate
// error count + declaration-membership treated an EXPECTED-DECLARATION TIMEOUT
// as a semantic kill whenever any unrelated semantic error coexisted. This
// module removes that heuristic:
//
//   * every diagnostic is parsed and BOUND to the actual mutated file and to
//     the declaration enclosing its own source line (or, for a timeout, to the
//     declaration Dafny itself names — cross-checked against the line mapping);
//   * primary diagnostics are separated from `Related location` lines;
//   * timeout / out-of-resource / inconclusive diagnostics are separate kinds
//     and NEVER count as a semantic failure, even when the summary counts them
//     as `error`;
//   * syntax / resolution / setup / spawn / signal / platform-timeout / missing
//     or truncated summary are NOT semantic kills;
//   * an unrecognized diagnostic kind, a foreign file identity, a duplicate
//     diagnostic, or an inconsistent exit/summary is INCONCLUSIVE (fail closed).
//
// It is deliberately conservative: an unparseable or ambiguous output can never
// become a green classification.

import { basename } from "node:path"

export interface DeclarationStart {
	readonly name: string
	readonly line: number
}

export type DiagnosticKind =
	| "semantic"
	| "timeout"
	| "resource"
	| "inconclusive"
	| "related"
	| "unrecognized"

export interface Diagnostic {
	readonly kind: DiagnosticKind
	readonly file: string
	readonly line: number
	readonly column: number
	readonly declaration: string | null
	readonly message: string
	readonly raw: string
}

export interface VerifierRun {
	readonly status: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly timedOut: boolean
	readonly out: string
	readonly mutatedFile: string
}

export type Verdict =
	| "EXPECTED_SEMANTIC_REJECTION"
	| "NOT_EXPECTED_REJECTION"
	| "UNEXPECTED_SEMANTIC_REJECTION"
	| "SURVIVED"
	| "NOT_SEMANTIC_KILL"
	| "INCONCLUSIVE"

export interface Summary {
	readonly verified: number
	readonly errors: number
	readonly timeouts: number
}

export interface Classification {
	readonly verdict: Verdict
	readonly reason: string
	readonly expected: string
	readonly expectedSemantic: readonly Diagnostic[]
	readonly otherSemantic: readonly Diagnostic[]
	readonly expectedNonSemantic: readonly Diagnostic[]
	readonly timeouts: readonly Diagnostic[]
	readonly resources: readonly Diagnostic[]
	readonly inconclusives: readonly Diagnostic[]
	readonly related: readonly Diagnostic[]
	readonly unrecognized: readonly Diagnostic[]
	readonly diagnostics: readonly Diagnostic[]
	readonly summary: Summary | null
	readonly mixedDiagnostics: boolean
}

export class InvalidMutationError extends Error {}

export function declarationStarts(source: string): DeclarationStart[] {
	const out: DeclarationStart[] = []
	const lines = source.split("\n")
	for (let i = 0; i < lines.length; i++) {
		const m =
			/^(?:ghost\s+)?(?:function\s+method|function|predicate|method|lemma|datatype|type|const|class)\s+([A-Za-z0-9_]+)/.exec(
				lines[i]!,
			)
		if (m) out.push({ name: m[1]!, line: i + 1 })
	}
	return out
}

export function enclosingDeclaration(decls: readonly DeclarationStart[], line: number): string {
	let name = "(top-level)"
	for (const d of decls) {
		if (d.line <= line) name = d.name
		else break
	}
	return name
}

/** Apply ONE unique semantic edit. A no-op or ambiguous anchor fails closed BEFORE verification. */
export function applyUniqueEdit(source: string, from: string, to: string): string {
	const i = source.indexOf(from)
	if (i < 0) throw new InvalidMutationError(`mutation anchor not found: ${from.slice(0, 80)}`)
	if (source.indexOf(from, i + 1) >= 0) throw new InvalidMutationError(`mutation anchor ambiguous: ${from.slice(0, 80)}`)
	const mutated = source.slice(0, i) + to + source.slice(i + from.length)
	if (mutated === source) throw new InvalidMutationError(`mutation is a no-op: ${from.slice(0, 80)}`)
	return mutated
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

/** Parse the pinned summary line, including the optional `, N time out[s]` segment. */
export function parseSummary(out: string): Summary | null {
	const m = /Dafny program verifier finished with (\d+) verified, (\d+) errors?/.exec(out)
	if (!m) return null
	const lineEnd = out.indexOf("\n", m.index + m[0].length)
	const tail = out.slice(m.index + m[0].length, lineEnd < 0 ? out.length : lineEnd)
	const t = /,\s*(\d+)\s+time ?outs?/i.exec(tail)
	return { verified: Number(m[1]), errors: Number(m[2]), timeouts: t ? Number(t[1]) : 0 }
}

interface ParsedOutput {
	readonly diagnostics: Diagnostic[]
	readonly related: Diagnostic[]
	readonly unrecognized: Diagnostic[]
	readonly foreignFile: string | null
	readonly duplicate: string | null
	readonly strayErrorLines: string[]
	readonly summary: Summary | null
}

function parseOutput(out: string, mutatedFile: string, decls: readonly DeclarationStart[]): ParsedOutput {
	const diagnostics: Diagnostic[] = []
	const related: Diagnostic[] = []
	const unrecognized: Diagnostic[] = []
	const strayErrorLines: string[] = []
	const seen = new Set<string>()
	let foreignFile: string | null = null
	let duplicate: string | null = null
	const lines = out.split("\n")
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]!.replace(/\r$/, "")
		const m = DIAGNOSTIC_LINE.exec(line)
		if (!m) {
			if (/\bError:/.test(line)) strayErrorLines.push(line.trim().slice(0, 160))
			continue
		}
		const file = m[1]!
		const lineNo = Number(m[2])
		const column = Number(m[3])
		const marker = m[4]!
		const message = m[5]!.trim()
		if (!Number.isFinite(lineNo) || lineNo <= 0) {
			strayErrorLines.push(`invalid source line number: ${line.trim().slice(0, 160)}`)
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
					strayErrorLines.push(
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
			// ACT-CLINEMM-ESPC-03-C1-C11 — DRIVER/CLASSIFIER-ONLY repair: a
			// Related location is an INFORMATIONAL attachment to a PRIMARY error.
			// Several DISTINCT primary errors legitimately reference the SAME
			// related proposition (observed live under pinned Dafny 4.11.0: MG02
			// emits 3 distinct primary assertion errors that all point at the same
			// mutated predicate clause `ModeCorrectiveAvailable` line 1550:58).
			// Only a repeated PRIMARY diagnostic identity is an integrity
			// violation, so related locations are NOT entered into the
			// duplicate-identity set. Duplicate primary detection is unchanged.
			related.push(diag)
			continue
		}
		const identity = `${basename(file)}:${lineNo}:${column}:${kind}:${message}`
		if (seen.has(identity)) duplicate = identity
		seen.add(identity)
		diagnostics.push(diag)
		if (kind === "unrecognized") unrecognized.push(diag)
	}
	return { diagnostics, related, unrecognized, foreignFile, duplicate, strayErrorLines, summary: parseSummary(out) }
}

function buildClassification(
	verdict: Verdict,
	reason: string,
	expected: string,
	parsed: ParsedOutput,
): Classification {
	const diagnostics = parsed.diagnostics
	const timeouts = diagnostics.filter((d) => d.kind === "timeout")
	const resources = diagnostics.filter((d) => d.kind === "resource")
	const inconclusives = diagnostics.filter((d) => d.kind === "inconclusive")
	const expectedSemantic = diagnostics.filter((d) => d.kind === "semantic" && d.declaration === expected)
	const otherSemantic = diagnostics.filter((d) => d.kind === "semantic" && d.declaration !== expected)
	const expectedNonSemantic = diagnostics.filter(
		(d) => d.declaration === expected && (d.kind === "timeout" || d.kind === "resource" || d.kind === "inconclusive"),
	)
	return {
		verdict,
		reason,
		expected,
		expectedSemantic,
		otherSemantic,
		expectedNonSemantic,
		timeouts,
		resources,
		inconclusives,
		related: parsed.related,
		unrecognized: parsed.unrecognized,
		diagnostics,
		summary: parsed.summary,
		mixedDiagnostics: expectedSemantic.length > 0 && timeouts.length + resources.length + inconclusives.length > 0,
	}
}

// ==== CORRECTED FAIL-CLOSED CLASSIFICATION (F04) ====
//
// A mutation is EXPECTED_SEMANTIC_REJECTION only when a genuine semantic
// proof-obligation diagnostic is bound to the actual mutated file AND to the
// FROZEN expected declaration, on a consistent verifier run. Timeout, resource
// exhaustion and inconclusive results NEVER count as a semantic kill, even when
// the summary counts them as an error. Everything unparseable or contradictory
// is INCONCLUSIVE (fail closed).
export function classifyVerifierRun(
	run: VerifierRun,
	expected: string,
	decls: readonly DeclarationStart[],
): Classification {
	const parsed = parseOutput(run.out, run.mutatedFile, decls)
	const fail = (verdict: Verdict, reason: string): Classification => buildClassification(verdict, reason, expected, parsed)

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
	if (parsed.strayErrorLines.length > 0) {
		return fail("INCONCLUSIVE", `stray or inconsistent error line: ${parsed.strayErrorLines[0]}`)
	}
	if (parsed.unrecognized.length > 0) {
		return fail("INCONCLUSIVE", `unrecognized diagnostic kind: ${parsed.unrecognized[0]!.message}`)
	}
	if (parsed.foreignFile !== null) return fail("INCONCLUSIVE", `foreign file identity: ${parsed.foreignFile}`)
	if (parsed.duplicate !== null) return fail("INCONCLUSIVE", `duplicate diagnostic identity: ${parsed.duplicate}`)

	const diagnostics = parsed.diagnostics
	const semantic = diagnostics.filter((d) => d.kind === "semantic")
	const timeouts = diagnostics.filter((d) => d.kind === "timeout")
	const resources = diagnostics.filter((d) => d.kind === "resource")
	const inconclusives = diagnostics.filter((d) => d.kind === "inconclusive")

	// --- exit / summary consistency ---
	const status = run.status
	if (status === 0) {
		if (summary.errors !== 0 || summary.timeouts !== 0 || diagnostics.length !== 0) {
			return fail(
				"INCONCLUSIVE",
				`inconsistent exit/summary: exit 0 but errors=${summary.errors} timeouts=${summary.timeouts} diagnostics=${diagnostics.length}`,
			)
		}
		return fail("SURVIVED", "zero exit, zero errors, no diagnostics")
	}
	if (status !== 4) return fail("INCONCLUSIVE", `unrecognized/inconsistent exit status ${status}`)
	if (summary.errors === 0 && summary.timeouts === 0 && diagnostics.length === 0) {
		return fail("INCONCLUSIVE", "exit 4 with no errors, no timeouts and no diagnostics")
	}
	if (semantic.length > summary.errors) {
		return fail("INCONCLUSIVE", `inconsistent summary: ${semantic.length} semantic diagnostic(s) exceed reported errors=${summary.errors}`)
	}
	if (summary.errors > semantic.length + resources.length + inconclusives.length) {
		return fail("INCONCLUSIVE", `inconsistent summary: reported errors=${summary.errors} exceed parsed diagnostics=${semantic.length + resources.length + inconclusives.length}`)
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
	const expectedNonSemantic = diagnostics.filter(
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
