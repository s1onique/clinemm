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
 *   - a SECOND occurrence is compound-shaped ONLY when it is attached to the
 *     first one by a logical separator (`|` or `&`) or directly follows the
 *     first token's own COLON (`exists:exists:A`).
 *
 * A token occurrence that is merely PART OF A PATH (`exists:docs/structure:notes.txt`)
 * is NOT compound-shaped: a colon-bearing filename stays a legitimate operand.
 * A marker list (`structure:report.txt:M1|M2`) contains no second token and
 * keeps its existing marker semantics.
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
	for (const candidate of matches.slice(1)) {
		// The text between the end of the first token and the start of this one.
		const between = text.slice(first.index + first[0].length, candidate.index)
		// Directly chained (`exists:exists:A`) — the second token opens the operand.
		if (between.length === 0) return true
		const trimmedBetween = between.trimEnd()
		if (trimmedBetween.length === 0) return true
		const lastChar = trimmedBetween[trimmedBetween.length - 1]
		if (lastChar === "|" || lastChar === "&" || lastChar === ":") return true
	}
	return false
}
