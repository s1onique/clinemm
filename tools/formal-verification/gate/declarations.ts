/**
 * ACT-CLINEMM-VTK-03-C2 (W1.2) — BOUNDED AST DECLARATION BINDING.
 *
 * The incumbent bound the declaration closure by the SORTED MULTISET of a
 * declaration's identifiers and string literals (`normalizeDecl`). That is not a
 * structural comparison, and it accepted two substitutions it must refuse:
 *
 *   RED02   `{ a: boolean; b: number }` vs `{ a: number; b: boolean }`
 *           — the multisets are identical, so the type swap PASSED.
 *   RED03   `{ a: boolean }` vs `{ a?: boolean }`
 *           — `?` is a token the multiset never recorded, so it PASSED.
 *
 * It also SILENTLY SKIPPED a production declaration the overlay omitted
 * (`if (!ovlNames.has(name)) continue`), so an omitted REQUIRED declaration
 * (RED04) was never bound at all.
 *
 * This module replaces that mechanism with the incumbent TypeScript compiler
 * API. Each selected declaration is parsed and printed through a printer that
 * drops comments, so comments and irrelevant formatting compare EQUAL while
 * member names, associated types, optionality, literal values, union
 * alternatives, modifiers, generic parameters, declaration kind and referenced
 * symbols are all preserved and compared.
 *
 * It is deliberately NOT a general dependency analyser: it binds the exact
 * declaration population the manifest selects for each overlay.
 */
import ts from "typescript"

/** A declaration reduced to its deterministic structural representation. */
export interface ParsedDeclaration {
	readonly name: string
	/** Deterministic canonical form: AST-printed, comments dropped, whitespace normalised. */
	readonly canonical: string
	/** `interface` | `type` — part of the identity, so a kind swap is refused. */
	readonly kind: string
}

export interface DeclarationPopulation {
	/** Declarations in source order (first occurrence wins). */
	readonly declarations: ReadonlyArray<ParsedDeclaration>
	/** Names declared MORE THAN ONCE (a duplicate is never a valid population). */
	readonly duplicates: ReadonlyArray<string>
	/** Count of parser diagnostics; a non-zero count means the text is not a population. */
	readonly parseDiagnostics: number
}

/**
 * Parse a source text and reduce every top-level `interface` / `type` declaration
 * to its deterministic structural representation.
 *
 * Only these two declaration kinds participate: they are what a frozen contract
 * quantifies over, and admitting more kinds would widen the trust boundary
 * without bound. A declaration of another kind with the same name is therefore
 * NOT a satisfying declaration, which is the fail-closed direction.
 */
export function parseDeclarations(text: string): DeclarationPopulation {
	const printer = ts.createPrinter({ removeComments: true })
	const file = ts.createSourceFile("declarations.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
	// `parseDiagnostics` is where the compiler records syntactic errors. Reading it
	// is how a malformed overlay is refused instead of being compared as text.
	const parseDiagnostics = (file as unknown as { parseDiagnostics?: ReadonlyArray<ts.Diagnostic> }).parseDiagnostics ?? []
	const declarations: ParsedDeclaration[] = []
	const seen = new Map<string, number>()
	for (const statement of file.statements) {
		let kind: string | null = null
		let name: string | null = null
		if (ts.isInterfaceDeclaration(statement)) {
			kind = "interface"
			name = statement.name.text
		} else if (ts.isTypeAliasDeclaration(statement)) {
			kind = "type"
			name = statement.name.text
		}
		if (kind === null || name === null) continue
		seen.set(name, (seen.get(name) ?? 0) + 1)
		if ((seen.get(name) ?? 0) > 1) continue
		declarations.push({
			name,
			kind,
			// The printer preserves member order, every syntactic relationship and
			// all modifiers while dropping comments; collapsing whitespace removes
			// the ONLY remaining variance (indentation and line breaks).
			canonical: printer.printNode(ts.EmitHint.Unspecified, statement, file).replace(/\s+/g, " ").trim(),
		})
	}
	const duplicates = [...seen.entries()].filter(([, count]) => count > 1).map(([name]) => name)
	return { declarations, duplicates, parseDiagnostics: parseDiagnostics.length }
}
