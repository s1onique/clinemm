/**
 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W2.2) — THE RESERVED MACHINE-CONDITION
 * TOKEN AUTHORITY.
 *
 * The machine-verification grammar is ATOMIC: ONE machine predicate per
 * condition.
 *
 *   exists:<path>
 *   structure:<path>:<marker|marker>
 *
 * Logical composition is expressed through SEPARATE mandatory child
 * obligations, never through a chained predicate inside one condition.
 *
 * This module is the SINGLE place where the reserved token is defined. Both the
 * anchored prefix (which decides whether a condition DECLARED machine intent)
 * and the unanchored token (which decides whether a condition CHAINED a second
 * predicate) are derived from ONE token source, so the classifier and the parser
 * cannot drift apart and there is no second, independently maintained list.
 *
 * TOKEN BOUNDARIES (stated once, exactly as implemented):
 *
 *   - the token is the literal word `exists` or `structure`, case-insensitive,
 *     optionally followed by whitespace, then a COLON;
 *   - the token must NOT be preceded by a word character, `.`, `-` or `_`, so an
 *     ordinary filename such as `myexists:notes.txt` is not read as a token;
 *   - the FIRST occurrence is the condition's own reserved prefix;
 *   - a SECOND occurrence is compound-shaped when it is attached to the first
 *     one by a LOGICAL SEPARATOR (`|` or `&`) or by a COLON (`exists:exists:A`,
 *     `exists:A:exists:B`) — a chained predicate. The ONE exception is the
 *     MARKER region of a `structure:` condition, described below.
 *
 * A token occurrence that is merely PART OF A PATH (`exists:docs/structure:notes.txt`)
 * is NOT compound-shaped: a colon-bearing filename stays a legitimate operand.
 * A marker list (`structure:report.txt:M1|M2`) contains no second token and
 * keeps its existing marker semantics.
 *
 * RESERVED-PREFIX-SHAPED LITERAL STRUCTURE MARKERS — the compatibility contract
 * for a `structure:` condition whose MARKER text itself begins with a reserved
 * token. There are exactly two shapes, and they are treated differently
 * because only one of them carries a LOGICAL SEPARATOR:
 *
 *   1. PRESERVED (unambiguous legitimate operand):
 *      `structure:report.txt:exists:present.txt`
 *      The marker region is the WHOLE remainder after the path, and the token
 *      follows the PATH's colon — the grammar's own path/marker separator —
 *      not the first token's own colon, and no logical separator attaches it.
 *      The marker text is therefore read LITERALLY as the marker
 *      `exists:present.txt`. This is the predecessor parser's meaning and it
 *      is preserved.
 *
 *   2. INTENTIONALLY RESERVED (ambiguous, refused as malformed):
 *      `structure:report.txt:HEAD|exists:present.txt`
 *      A `|`-separated element that begins with a reserved token is
 *      INDISTINGUISHABLE from a chained second predicate — the very shape the
 *      correction refuses (`structure:A:M1|structure:B:M2`). It is therefore
 *      refused as `malformed_machine_condition` rather than guessed at. This
 *      reservation is deliberate: the ambiguous form is not given a meaning.
 *
 * The same rule applies to the `&` separator and to the case/whitespace
 * variants of both shapes.
 *
 * ONE MORE INTENTIONALLY RESERVED AMBIGUOUS FORM (not a structure marker):
 *
 *   `exists:A:exists:B`
 *   The `exists:` grammar has no defined role for a second COLON, so the
 *   operand is INDISTINGUISHABLE from `exists:A` chained with `exists:B`.
 *   It is refused rather than guessed at. The predecessor parser read it as
 *   one literal path; that reading is deliberately NOT restored here, because
 *   it is the same literal-composite-artifact shape the correction closed.
 *
 * WHY THIS IS A SEPARATE MODULE: it is the single seam the necessity witness
 * (W4.3) disables in a CONTROLLED TEST CONTEXT to prove the restriction is
 * load-bearing. There is no production flag, no environment switch and no
 * diagnostic bypass — the module simply owns the rule.
 */

/** The ONE reserved token source. Both regexes are derived from it. */
const RESERVED_MACHINE_CONDITION_TOKEN_SOURCE = "(?:exists|structure)\\s*:"

/**
 * The reserved PREFIX: anchored at the start of the condition.
 *
 * A condition that OPENS with a reserved prefix has declared MACHINE intent,
 * so a string that opens with one and fails the grammar is MALFORMED RESERVED
 * SYNTAX — never prose. Whitespace between the token and its separator is
 * tolerated here because it still reads as reserved syntax (`exists : x`) while
 * the parser rejects it — which is exactly the malformed case.
 */
export const TWL_RESERVED_MACHINE_CONDITION_PREFIX = new RegExp(`^${RESERVED_MACHINE_CONDITION_TOKEN_SOURCE}`, "i")

/**
 * The SAME reserved token, recognized anywhere in the condition.
 *
 * `lastIndex` is stateful, so every consumer resets it before and after use.
 */
export const TWL_RESERVED_MACHINE_CONDITION_TOKEN = new RegExp(`(?<![\\w.-])${RESERVED_MACHINE_CONDITION_TOKEN_SOURCE}`, "gi")

/**
 * True when the condition carries the reserved token as a CHAINED PREDICATE.
 *
 * The unsupported forms this refuses are exactly the ones the former
 * permissive parser read as ONE literal path:
 *
 *   exists:A|exists:B|exists:C
 *   exists:A&exists:B
 *   exists:exists:A
 */
export function isCompoundMachineCondition(condition: string): boolean {
	const text = condition
	const matches: RegExpExecArray[] = []
	TWL_RESERVED_MACHINE_CONDITION_TOKEN.lastIndex = 0
	let match = TWL_RESERVED_MACHINE_CONDITION_TOKEN.exec(text)
	while (match !== null) {
		matches.push(match)
		match = TWL_RESERVED_MACHINE_CONDITION_TOKEN.exec(text)
	}
	TWL_RESERVED_MACHINE_CONDITION_TOKEN.lastIndex = 0
	if (matches.length < 2) return false
	const first = matches[0]
	// The reserved PREFIX is the condition's own first token. A `structure:`
	// condition is the only form with a MARKER region: the grammar's own
	// path/marker separator is the FIRST colon after the prefix, so every later
	// colon belongs to the marker list.
	const isStructurePrefix = /^structure\s*:/i.test(first[0].trim())
	let markerRegionStart = Number.POSITIVE_INFINITY
	if (isStructurePrefix) {
		const separator = text.indexOf(":", first.index + first[0].length)
		if (separator !== -1) markerRegionStart = separator + 1
	}
	for (const candidate of matches.slice(1)) {
		// The text between the end of the first token and the start of this one.
		const between = text.slice(first.index + first[0].length, candidate.index)
		// Directly chained (`exists:exists:A`) — the second token opens the operand.
		if (between.length === 0) return true
		const trimmedBetween = between.trimEnd()
		if (trimmedBetween.length === 0) return true
		const lastChar = trimmedBetween[trimmedBetween.length - 1]
		// Attached by a LOGICAL SEPARATOR (`exists:A|exists:B`,
		// `structure:A:M1|exists:B`): the second token starts a SEPARATE
		// predicate and the condition is compound-shaped.
		if (lastChar === "|" || lastChar === "&") return true
		// Attached by a COLON: the second token opens the operand of the first
		// (`exists:exists:A`, `exists:A:exists:B`) — a chained predicate. The
		// ONE exception is the MARKER region of a `structure:` condition
		// (`structure:report.txt:exists:present.txt`), where the colon is the
		// grammar's own path/marker separator and the marker text is literal.
		if (lastChar === ":") {
			if (candidate.index >= markerRegionStart) continue
			return true
		}
		// Anything else means the token is merely PART OF A PATH
		// (`exists:docs/structure:notes.txt`): a colon-bearing filename stays
		// a legitimate operand.
	}
	return false
}
