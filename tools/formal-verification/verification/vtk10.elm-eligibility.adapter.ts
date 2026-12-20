#!/usr/bin/env bun
/**
 * ACT-CLINEMM-VTK-10-02 — BOUNDED Elm→Dafny REPRESENTATION ADAPTER
 * (development-only, ACT-local, NOT a runtime dependency, NOT a general Elm
 * translator).
 *
 * The smallest extraction/representation adapter that turns the EXACT frozen
 * Task Work Ledger eligibility closure — read from the ACTUAL production Elm
 * sources — into the executable Dafny model the incumbent pinned Dafny 4.11.0
 * toolchain verifies. It supports a CLOSED set of Elm forms; any other form,
 * any changed source byte and any changed closure edge fails closed.
 *
 * SOURCE BINDING (three bindings; none of them is by itself a proof of
 * semantic equivalence):
 *   1. whole-file SHA-256 pins for Transition.elm and Domain.elm;
 *   2. per-declaration span SHA-256 recorded in the generated model header;
 *   3. a MECHANICAL closure check: the referenced-name graph computed from the
 *      parsed declarations must equal the declared closure exactly, and the
 *      field-access set computed from the parsed declarations must be a subset
 *      of the declared record projection.
 */
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, "..", "..", "..")
const ELM_SRC = "apps/vscode/elm/task-work-ledger/src"

/** Rule table, rule id → what it does. Printed in the generated header. */
const RULES: ReadonlyArray<readonly [string, string]> = [
	["R-TYPE-NULLARY", "Elm `type X = A | B` ⇒ Dafny `datatype X = A | B`"],
	["R-TYPE-STRING-ARG", "Elm `| C String` ⇒ Dafny `| C(value: string)`"],
	["R-IF-CHAIN", "Elm `if c then a else e` ⇒ Dafny nested if/then/else, branch order preserved"],
	["R-OP-OR-AND-EQ", "Elm `||`, `&&`, `==` ⇒ Dafny `||`, `&&`, `==`"],
	["R-NOT", "Elm `not x` ⇒ Dafny `!(x)`"],
	["R-LIST-EMPTY", "Elm `List.isEmpty xs` ⇒ Dafny `|xs| == 0`"],
	["R-APP", "Elm `f a b` (arity from the sort signature) ⇒ Dafny `f(a, b)`"],
	["R-FIELD", "Elm record access `x.f` ⇒ Dafny datatype destructor `(x).f`"],
	[
		"R-MAYBE-CASE",
		"Elm `case e of Just x -> a  Nothing -> b` ⇒ Dafny `(match e case Just(x) => a case Nothing => b)`",
	],
	["R-JUST-NOTHING", "Elm `Just x` ⇒ `Just(x)`; `Nothing` ⇒ `Nothing`; `True`/`False` ⇒ `true`/`false`"],
	[
		"R-HEAD-OF-FILTER",
		"Elm `List.head (List.filter (\\v -> P) XS)` ⇒ first-match recursion over XS returning Maybe<T> (ordered list, FIRST match wins)",
	],
	[
		"R-LIST-FILTER",
		"Elm `List.filter (\\v -> P) XS` ⇒ `(if P(XS[0]) then [XS[0]] else []) + f(XS[1..])` (ORDER AND MULTIPLICITY PRESERVED)",
	],
	["R-LIST-ALL", "Elm `List.all (\\v -> P) XS` ⇒ `P(XS[0]) && f(XS[1..])`, `true` on `[]`"],
]

/** Whole-file pins from the ACT-CLINEMM-VTK-10-01 frozen subject. */
const PINS: Readonly<Record<string, string>> = {
	"Transition.elm": "bf7685a6a3310973ef3e0bd2ab5b0a913df7f5ed2bb924bfc98b219ddfabd0e1",
	"Domain.elm": "d567d748caf8d76dfc8bac9aa8ae8424927a48d7e6e82cbada6d40d13fd69b6c",
}

/** Record projection: the fields the closure is allowed to observe. */
const PROJECTED_FIELDS: Readonly<Record<string, readonly string[]>> = {
	WorkItem: ["itemId", "state", "dependencies", "blockers", "qualificationApplicability"],
	Model: ["suspended", "items"],
}

/** Dafny member types of the projected records (declared representation). */
const FIELD_TYPES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
	WorkItem: {
		itemId: "string",
		state: "WorkState",
		dependencies: "seq<string>",
		blockers: "seq<string>",
		qualificationApplicability: "EvidenceApplicability",
	},
	Model: { suspended: "bool", items: "seq<WorkItem>" },
}

const CLOSURE_ROOTS = ["eligibilityRefusal", "isEligible"] as const
const EXPECTED_CLOSURE = [
	"eligibilityRefusal",
	"isEligible",
	"isOpen",
	"unresolvedDependencies",
	"findItem",
	"hasTerminalDisposition",
	"applicabilityApplies",
] as const
/** Declarations in the same authority pool that are NOT reachable from the roots. */
const SIBLING_DECLARATIONS = ["dependenciesSatisfied"] as const

const CLOSURE_DECLARATIONS: ReadonlyArray<{ file: "Transition.elm" | "Domain.elm"; name: string }> = [
	{ file: "Transition.elm", name: "isOpen" },
	{ file: "Transition.elm", name: "eligibilityRefusal" },
	{ file: "Transition.elm", name: "isEligible" },
	{ file: "Domain.elm", name: "findItem" },
	{ file: "Domain.elm", name: "hasTerminalDisposition" },
	{ file: "Domain.elm", name: "applicabilityApplies" },
	{ file: "Domain.elm", name: "unresolvedDependencies" },
	{ file: "Domain.elm", name: "dependenciesSatisfied" },
]

const TYPE_DECLARATIONS: ReadonlyArray<{ file: "Transition.elm" | "Domain.elm"; name: string }> = [
	{ file: "Domain.elm", name: "WorkState" },
	{ file: "Domain.elm", name: "EvidenceApplicability" },
	{ file: "Transition.elm", name: "EligibilityRefusal" },
]

const KNOWN_FUNCTIONS = new Set<string>([
	"isOpen",
	"eligibilityRefusal",
	"isEligible",
	"findItem",
	"hasTerminalDisposition",
	"applicabilityApplies",
	"unresolvedDependencies",
	"dependenciesSatisfied",
])

class AdapterRefusal extends Error {
	constructor(
		readonly code: string,
		message: string,
	) {
		super(`${code}: ${message}`)
	}
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function readPinned(file: "Transition.elm" | "Domain.elm"): string {
	const path = join(ROOT, ELM_SRC, file)
	if (!existsSync(path)) throw new AdapterRefusal("SOURCE_MISSING", `${path} does not exist`)
	const text = readFileSync(path, "utf8")
	const actual = sha256(text)
	const expected = PINS[file]
	if (actual !== expected) {
		throw new AdapterRefusal(
			"SOURCE_PIN_MISMATCH",
			`${file}: pinned ${expected} but the file is ${actual}; the frozen subject changed`,
		)
	}
	return text
}

/**
 * ACT-CLINEMM-VTK-CQ-05-C6 — BOUNDED CANDIDATE SOURCE REBINDING (READ-ONLY).
 *
 * Reads the source file from an IMMUTABLE committed subject (`<commit>:<path>`)
 * through the local Git object store. Nothing is written to the repository, no
 * pin is edited and no accepted proof/spec/expected output is touched.
 *
 * This is NOT "ignore the pins": the candidate policy still requires EVERY
 * mechanical guard below to hold on the OBSERVED source — supported Elm forms,
 * the exact declared reference closure and a field projection contained in the
 * declared record projection — before a representation may be generated. Only
 * the whole-file digest identity is derived from the subject instead of being
 * compared with the frozen constant.
 */
function readCommitted(file: "Transition.elm" | "Domain.elm", commit: string): string {
	if (!/^[0-9a-f]{40}$/.test(commit)) {
		throw new AdapterRefusal("CANDIDATE_SUBJECT_INVALID", `not an immutable commit identity: ${commit}`)
	}
	const rel = `${ELM_SRC}/${file}`
	const r = spawnSync("git", ["cat-file", "blob", `${commit}:${rel}`], {
		cwd: ROOT,
		maxBuffer: 256 * 1024 * 1024,
	})
	if (r.status !== 0 || r.stdout === null || (r.stdout as Buffer).length === 0) {
		throw new AdapterRefusal("SOURCE_UNOBSERVABLE", `${commit}:${rel} is not observable in the committed subject`)
	}
	return (r.stdout as Buffer).toString("utf8")
}

/**
 * Collect the contiguous indented continuation lines starting at `from`.
 * Blank lines are kept ONLY when the next non-blank line is still indented
 * (elm-format puts a blank line before `else`); a non-indented line ends the
 * span. This is exactly the layout rule the real files use.
 */
function collectIndented(lines: string[], from: number): string[] {
	const span: string[] = []
	let i = from
	while (i < lines.length) {
		const line = lines[i]
		if (line.trim() === "") {
			let j = i + 1
			while (j < lines.length && lines[j].trim() === "") j++
			if (j < lines.length && /^\s/.test(lines[j])) {
				span.push(...lines.slice(i, j))
				i = j
				continue
			}
			break
		}
		if (!/^\s/.test(line)) break
		span.push(line)
		i++
	}
	return span
}

/** Extract the exact source span of a top-level `type X` declaration. */
function extractTypeBlock(source: string, name: string): string {
	const lines = source.split("\n")
	const start = lines.findIndex((l) => l.startsWith(`type ${name}`))
	if (start < 0) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `type ${name} not found`)
	const span: string[] = [lines[start], ...collectIndented(lines, start + 1)]
	return span.join("\n")
}

/** Extract the exact source span of a top-level function declaration. */
function extractDeclaration(source: string, name: string): string {
	const lines = source.split("\n")
	const sig = lines.findIndex((l) => l.startsWith(`${name} : `))
	if (sig < 0) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `signature of ${name} not found`)
	let body = -1
	for (let i = sig + 1; i < lines.length; i++) {
		if (new RegExp(`^${name}\\b.*=`).test(lines[i])) {
			body = i
			break
		}
		if (lines[i].startsWith("{-") || lines[i].startsWith("--")) break
	}
	if (body < 0) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `definition of ${name} not found`)
	const span: string[] = [...lines.slice(sig, body + 1), ...collectIndented(lines, body + 1)]
	return span.join("\n")
}

/** Strip `--` line comments and `{- -}` block comments from a captured span. */
function stripComments(text: string): string {
	let out = ""
	let i = 0
	while (i < text.length) {
		if (text.startsWith("{-", i)) {
			let depth = 1
			i += 2
			while (i < text.length && depth > 0) {
				if (text.startsWith("{-", i)) {
					depth++
					i += 2
				} else if (text.startsWith("-}", i)) {
					depth--
					i += 2
				} else i++
			}
			out += " "
		} else if (text.startsWith("--", i)) {
			while (i < text.length && text[i] !== "\n") i++
		} else {
			out += text[i]
			i++
		}
	}
	return out
}

// ---------------------------------------------------------------------------
// Tokenizer + bounded parser for the supported Elm expression subset.
// ---------------------------------------------------------------------------

type Tok = { t: "word" | "sym" | "string" | "num"; v: string }

const KEYWORDS = new Set(["if", "then", "else", "case", "of", "type", "let", "in", "module", "exposing", "import"])
const SYMBOLS = ["->", "==", "||", "&&", "|", "(", ")", "=", "\\", ".", ","]

function tokenize(text: string): Tok[] {
	const toks: Tok[] = []
	let i = 0
	while (i < text.length) {
		const ch = text[i]
		if (/\s/.test(ch)) {
			i++
			continue
		}
		if (ch === '"') {
			let j = i + 1
			while (j < text.length && text[j] !== '"') j++
			toks.push({ t: "string", v: text.slice(i + 1, j) })
			i = j + 1
			continue
		}
		const sym = SYMBOLS.find((s) => text.startsWith(s, i))
		if (sym) {
			toks.push({ t: "sym", v: sym })
			i += sym.length
			continue
		}
		if (/[0-9]/.test(ch)) {
			let j = i
			while (j < text.length && /[0-9]/.test(text[j])) j++
			toks.push({ t: "num", v: text.slice(i, j) })
			i = j
			continue
		}
		if (/[A-Za-z_]/.test(ch)) {
			let j = i
			while (j < text.length && /[A-Za-z0-9_']/.test(text[j])) j++
			toks.push({ t: "word", v: text.slice(i, j) })
			i = j
			continue
		}
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `unexpected character '${ch}' at offset ${i}`)
	}
	return toks
}

type Arm = { ctor: "Just" | "Nothing"; bind?: string; body: Expr }
type Expr =
	| { k: "if"; c: Expr; t: Expr; e: Expr }
	| { k: "or"; l: Expr; r: Expr }
	| { k: "and"; l: Expr; r: Expr }
	| { k: "eq"; l: Expr; r: Expr }
	| { k: "app"; fn: string; args: Expr[] }
	| { k: "ctor"; name: string; args: Expr[] }
	| { k: "var"; name: string }
	| { k: "field"; base: Expr; field: string }
	| { k: "lambda"; param: string; body: Expr }
	| { k: "case"; scrut: Expr; arms: Arm[] }
	| { k: "bool"; v: boolean }
	| { k: "string"; v: string }
	| { k: "num"; v: number }

class Parser {
	private i = 0
	constructor(private readonly toks: Tok[]) {}

	private peek(off = 0): Tok | undefined {
		return this.toks[this.i + off]
	}
	private at(v: string): boolean {
		return this.peek()?.v === v
	}
	private expect(v: string): void {
		const t = this.peek()
		if (!t || t.v !== v) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `expected '${v}' but found '${t?.v ?? "<end>"}'`)
		}
		this.i++
	}
	private word(): string {
		const t = this.peek()
		if (!t || t.t !== "word") {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `expected an identifier but found '${t?.v ?? "<end>"}'`)
		}
		this.i++
		return t.v
	}
	done(): boolean {
		return this.i >= this.toks.length
	}

	parseExpr(): Expr {
		if (this.at("if")) return this.parseIf()
		return this.parseOr()
	}

	private parseIf(): Expr {
		this.expect("if")
		const c = this.parseExpr()
		this.expect("then")
		const t = this.parseExpr()
		this.expect("else")
		const e = this.parseExpr()
		return { k: "if", c, t, e }
	}

	private parseOr(): Expr {
		let l = this.parseAnd()
		while (this.at("||")) {
			this.i++
			l = { k: "or", l, r: this.parseAnd() }
		}
		return l
	}

	private parseAnd(): Expr {
		let l = this.parseCmp()
		while (this.at("&&")) {
			this.i++
			l = { k: "and", l, r: this.parseCmp() }
		}
		return l
	}

	private parseCmp(): Expr {
		const l = this.parseApp()
		if (this.at("==")) {
			this.i++
			return { k: "eq", l, r: this.parseApp() }
		}
		return l
	}

	private canStartAtom(): boolean {
		const t = this.peek()
		if (!t) return false
		if (t.t === "string" || t.t === "num") return true
		if (t.t === "word") return !KEYWORDS.has(t.v)
		return t.v === "(" || t.v === "\\"
	}

	/** A `case` arm starts here? (`Nothing ->`, `Just x ->`). */
	private isArmStart(): boolean {
		const a = this.peek(0)
		const b = this.peek(1)
		const c = this.peek(2)
		if (!a || a.t !== "word") return false
		if (a.v === "Nothing" && b?.v === "->") return true
		if (a.v === "Just" && b?.t === "word" && c?.v === "->") return true
		return false
	}

	private parseApp(): Expr {
		const head = this.parseAtom()
		const args: Expr[] = []
		while (this.canStartAtom() && !this.isArmStart()) {
			args.push(this.parseAtom())
		}
		if (args.length === 0) return head
		if (head.k === "var") return { k: "app", fn: head.name, args }
		if (head.k === "ctor") return { k: "ctor", name: head.name, args: [...head.args, ...args] }
		if (head.k === "app") return { k: "app", fn: head.fn, args: [...head.args, ...args] }
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "application of a non-name expression is not supported")
	}

	private parseAtom(): Expr {
		const t = this.peek()
		if (!t) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "unexpected end of expression")
		if (t.v === "(") {
			this.i++
			const e = this.parseExpr()
			this.expect(")")
			return e
		}
		if (t.v === "\\") {
			this.i++
			const param = this.word()
			this.expect("->")
			const body = this.parseExpr()
			return { k: "lambda", param, body }
		}
		if (t.v === "case") {
			this.i++
			const scrut = this.parseExpr()
			this.expect("of")
			const arms: Arm[] = []
			while (this.isArmStart()) {
				const w = this.word()
				if (w === "Just") {
					const bind = this.word()
					this.expect("->")
					arms.push({ ctor: "Just", bind, body: this.parseExpr() })
				} else {
					this.expect("->")
					arms.push({ ctor: "Nothing", body: this.parseExpr() })
				}
			}
			if (arms.length === 0) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "a `case` with no arm")
			return { k: "case", scrut, arms }
		}
		if (t.t === "string") {
			this.i++
			return { k: "string", v: t.v }
		}
		if (t.t === "num") {
			this.i++
			return { k: "num", v: Number(t.v) }
		}
		if (t.t === "word") {
			if (KEYWORDS.has(t.v)) {
				throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `keyword '${t.v}' is not a supported atom`)
			}
			this.i++
			let name = t.v
			// qualified name `Module.name` (upper-case head)
			while (this.at(".") && /^[A-Z]/.test(name)) {
				this.i++
				const next = this.word()
				name = `${name}.${next}`
			}
			if (name.includes(".")) {
				if (/^[A-Z]/.test(name) && /^List\./.test(name)) {
					return { k: "var", name }
				}
				throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `qualified name '${name}' is not supported`)
			}
			let expr: Expr
			if (name === "True") return { k: "bool", v: true }
			if (name === "False") return { k: "bool", v: false }
			if (/^[A-Z]/.test(name)) {
				expr = { k: "ctor", name, args: [] }
			} else {
				expr = { k: "var", name }
			}
			// record field access chain on a variable
			while (this.at(".")) {
				if (expr.k !== "var") {
					throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "field access on a non-variable expression")
				}
				this.i++
				const next = this.word()
				expr = { k: "field", base: expr, field: next }
			}
			return expr
		}
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `token '${t.v}' cannot start an expression`)
	}
}

/** Parse a captured declaration span into its parameter names and body AST. */
function parseBody(span: string, name: string): { params: string[]; body: Expr } {
	const clean = stripComments(span)
	const lines = clean.split("\n").map((l) => l.trim())
	const defIdx = lines.findIndex((l) => new RegExp(`^${name}\\b.*=`).test(l))
	if (defIdx < 0) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `definition line of ${name} not found`)
	const defLine = lines[defIdx]
	const eq = defLine.indexOf("=")
	const lhs = defLine.slice(0, eq).trim().split(/\s+/)
	if (lhs[0] !== name) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `definition line of ${name} is malformed`)
	const params = lhs.slice(1)
	const bodyText = [defLine.slice(eq + 1), ...lines.slice(defIdx + 1)].join("\n").trim()
	const parser = new Parser(tokenize(bodyText))
	const body = parser.parseExpr()
	if (!parser.done()) {
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `trailing tokens after the body of ${name}`)
	}
	return { params, body }
}

/** Parse `type X = A | B String` into constructor names + optional String payload. */
function parseTypeConstructors(block: string): Array<{ name: string; arg?: "String" }> {
	const clean = stripComments(block).replace(/^type\s+\w+/, "")
	const parts = clean
		.split("|")
		.map((p) => p.trim().replace(/^=/, "").trim())
		.filter((p) => p.length > 0)
	return parts.map((p) => {
		const words = p.split(/\s+/)
		if (words.length === 1) return { name: words[0] }
		if (words.length === 2 && words[1] === "String") return { name: words[0], arg: "String" as const }
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `unsupported constructor form '${p}'`)
	})
}

// ---------------------------------------------------------------------------
// Static analysis: referenced declarations, field accesses, free variables.
// ---------------------------------------------------------------------------

const RECURSIVE_COMBINATORS = new Set(["List.head", "List.filter", "List.all"])

function walk(e: Expr, onApp: (n: string) => void, onField: (f: string) => void): void {
	switch (e.k) {
		case "if":
			walk(e.c, onApp, onField)
			walk(e.t, onApp, onField)
			walk(e.e, onApp, onField)
			break
		case "or":
		case "and":
		case "eq":
			walk(e.l, onApp, onField)
			walk(e.r, onApp, onField)
			break
		case "app":
			onApp(e.fn)
			for (const a of e.args) walk(a, onApp, onField)
			break
		case "ctor":
			for (const a of e.args) walk(a, onApp, onField)
			break
		case "var":
			break
		case "field":
			walk(e.base, onApp, onField)
			onField(e.field)
			break
		case "lambda":
			walk(e.body, onApp, onField)
			break
		case "case":
			walk(e.scrut, onApp, onField)
			for (const arm of e.arms) walk(arm.body, onApp, onField)
			break
		case "bool":
		case "string":
		case "num":
			break
	}
}

function freeVars(e: Expr, bound: ReadonlySet<string>): Set<string> {
	const out = new Set<string>()
	const rec = (x: Expr, inner: ReadonlySet<string>): void => {
		switch (x.k) {
			case "if":
				rec(x.c, inner)
				rec(x.t, inner)
				rec(x.e, inner)
				break
			case "or":
			case "and":
			case "eq":
				rec(x.l, inner)
				rec(x.r, inner)
				break
			case "app":
				for (const a of x.args) rec(a, inner)
				break
			case "ctor":
				for (const a of x.args) rec(a, inner)
				break
			case "var":
				if (!inner.has(x.name)) out.add(x.name)
				break
			case "field":
				rec(x.base, inner)
				break
			case "lambda": {
				const next = new Set(inner)
				next.add(x.param)
				rec(x.body, next)
				break
			}
			case "case": {
				rec(x.scrut, inner)
				for (const arm of x.arms) {
					const next = new Set(inner)
					if (arm.bind) next.add(arm.bind)
					rec(arm.body, next)
				}
				break
			}
			case "bool":
			case "string":
			case "num":
				break
		}
	}
	rec(e, bound)
	return out
}

// ---------------------------------------------------------------------------
// Dafny emission.
// ---------------------------------------------------------------------------

function elmTypeToDafny(t: string): string {
	const words = t.trim().replace(/\s+/g, " ").split(" ")
	if (words.length === 1) {
		const p = words[0]
		if (p === "String") return "string"
		if (p === "Bool") return "bool"
		if (p === "Int") return "int"
		if (p === "WorkState" || p === "WorkItem" || p === "Model") return p
		if (p === "EvidenceApplicability" || p === "EligibilityRefusal") return p
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `unsupported Elm type '${t}'`)
	}
	if (words[0] === "Maybe") return `Maybe<${elmTypeToDafny(words.slice(1).join(" "))}>`
	if (words[0] === "List") return `seq<${elmTypeToDafny(words.slice(1).join(" "))}>`
	throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `unsupported Elm type constructor in '${t}'`)
}

function parseSignature(sigLine: string, name: string): string[] {
	const clean = stripComments(sigLine)
	if (!clean.startsWith(`${name} : `)) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `malformed signature of ${name}`)
	return clean
		.slice(name.length + 3)
		.split("->")
		.map((t) => t.trim())
		.filter((t) => t.length > 0)
}

type Env = ReadonlyMap<string, string>

function emitExpr(e: Expr, env: Env): string {
	switch (e.k) {
		case "if":
			return `(if ${emitExpr(e.c, env)} then ${emitExpr(e.t, env)} else ${emitExpr(e.e, env)})`
		case "or":
			return `(${emitExpr(e.l, env)} || ${emitExpr(e.r, env)})`
		case "and":
			return `(${emitExpr(e.l, env)} && ${emitExpr(e.r, env)})`
		case "eq":
			return `(${emitExpr(e.l, env)} == ${emitExpr(e.r, env)})`
		case "bool":
			return e.v ? "true" : "false"
		case "string":
			return JSON.stringify(e.v)
		case "num":
			return String(e.v)
		case "var": {
			const bound = env.get(e.name)
			return bound !== undefined ? bound : e.name
		}
		case "field": {
			return `(${emitExpr(e.base, env)}).${e.field}`
		}
		case "ctor": {
			if (e.args.length === 0) return e.name
			return `${e.name}(${e.args.map((a) => emitExpr(a, env)).join(", ")})`
		}
		case "app": {
			if (e.fn === "not") {
				if (e.args.length !== 1) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "`not` must be unary")
				return `!(${emitExpr(e.args[0], env)})`
			}
			if (e.fn === "List.isEmpty") {
				if (e.args.length !== 1) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "`List.isEmpty` must be unary")
				return `(|${emitExpr(e.args[0], env)}| == 0)`
			}
			if (RECURSIVE_COMBINATORS.has(e.fn)) {
				throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `'${e.fn}' is only supported as the top-level shape of a body`)
			}
			if (!KNOWN_FUNCTIONS.has(e.fn)) {
				throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `unknown function '${e.fn}'`)
			}
			return `${e.fn}(${e.args.map((a) => emitExpr(a, env)).join(", ")})`
		}
		case "case": {
			const scrut = emitExpr(e.scrut, env)
			const arms = e.arms.map((arm) =>
				arm.ctor === "Just"
					? `case Just(${arm.bind}) => ${emitExpr(arm.body, env)}`
					: `case Nothing => ${emitExpr(arm.body, env)}`,
			)
			return `(match ${scrut} ${arms.join(" ")})`
		}
		case "lambda":
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "a bare lambda is only supported inside a list combinator")
	}
}

type Decl = {
	name: string
	file: "Transition.elm" | "Domain.elm"
	span: string
	spanSha: string
	params: string[]
	paramTypes: string[]
	retType: string
	body: Expr
}

function parseDeclaration(file: "Transition.elm" | "Domain.elm", source: string, name: string): Decl {
	const span = extractDeclaration(source, name)
	const clean = stripComments(span)
	const sigLine = clean.split("\n").find((l) => l.startsWith(`${name} : `)) ?? ""
	const sorts = parseSignature(sigLine, name)
	const paramTypes = sorts.slice(0, sorts.length - 1).map(elmTypeToDafny)
	const retType = elmTypeToDafny(sorts[sorts.length - 1])
	const { params, body } = parseBody(span, name)
	if (params.length !== paramTypes.length) {
		throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${name}: arity ${params.length} does not match its signature`)
	}
	return { name, file, span, spanSha: sha256(span), params, paramTypes, retType, body }
}

/** Type of a simple expression (Var or Var.field only — enough for the closure). */
function typeOf(e: Expr, paramTypes: ReadonlyMap<string, string>): string {
	if (e.k === "var") {
		const t = paramTypes.get(e.name)
		if (!t) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `unknown identifier '${e.name}'`)
		return t
	}
	if (e.k === "field") {
		const baseT = typeOf(e.base, paramTypes)
		const f = FIELD_TYPES[baseT]?.[e.field]
		if (!f) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `field '${e.field}' of '${baseT}' is not in the declared projection`)
		}
		return f
	}
	throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", "type inference is only defined for `x` and `x.f` here")
}

function lambdaOf(e: Expr, combinator: string): { param: string; body: Expr } {
	if (e.k === "lambda") return { param: e.param, body: e.body }
	throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `'${combinator}' requires a literal lambda as its first argument`)
}

/** Emit one top-level declaration (plus its recursive helper for combinators). */
function emitDeclaration(d: Decl): string[] {
	const out: string[] = []
	const paramTypes = new Map<string, string>()
	d.params.forEach((p, idx) => paramTypes.set(p, d.paramTypes[idx]))

	const sig = (): string => d.params.map((p, idx) => `${p}: ${d.paramTypes[idx]}`).join(", ")
	const callAll = (xsParam: string | null, xsTail: string): string =>
		d.params.map((p) => (p === xsParam ? xsTail : p)).join(", ")

	// Shape (i): List.filter (\v -> P) XS
	if (d.body.k === "app" && d.body.fn === "List.filter") {
		if (d.body.args.length !== 2) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.filter arity`)
		const { param: v, body: P } = lambdaOf(d.body.args[0], "List.filter")
		const xs = d.body.args[1]
		if (xs.k !== "var" || !paramTypes.has(xs.name)) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.filter over a non-parameter is unsupported`)
		}
		if (!paramTypes.get(xs.name)!.startsWith("seq<")) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.filter over a non-sequence`)
		}
		const env = new Map<string, string>([[v, `${xs.name}[0]`]])
		const pred = emitExpr(P, env)
		const helper = `${d.name}_filter`
		out.push(
			`function ${helper}(${sig()}): ${d.retType}`,
			`  decreases |${xs.name}|`,
			"{",
			`  if |${xs.name}| == 0 then []`,
			`  else (if ${pred} then [${xs.name}[0]] else []) + ${helper}(${callAll(xs.name, `${xs.name}[1..]`)})`,
			"}",
			"",
			"// correspondence: R-LIST-FILTER (order and multiplicity preserved)",
			`function ${d.name}(${sig()}): ${d.retType} { ${helper}(${d.params.join(", ")}) }`,
			"",
		)
		return out
	}

	// Shape (ii): List.all (\v -> P) XS
	if (d.body.k === "app" && d.body.fn === "List.all") {
		if (d.body.args.length !== 2) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.all arity`)
		const { param: v, body: P } = lambdaOf(d.body.args[0], "List.all")
		const xs = d.body.args[1]
		if (xs.k !== "var" || !paramTypes.has(xs.name)) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.all over a non-parameter is unsupported`)
		}
		if (!paramTypes.get(xs.name)!.startsWith("seq<")) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.all over a non-sequence`)
		}
		const env = new Map<string, string>([[v, `${xs.name}[0]`]])
		const pred = emitExpr(P, env)
		const helper = `${d.name}_all`
		out.push(
			`function ${helper}(${sig()}): ${d.retType}`,
			`  decreases |${xs.name}|`,
			"{",
			`  if |${xs.name}| == 0 then true`,
			`  else ${pred} && ${helper}(${callAll(xs.name, `${xs.name}[1..]`)})`,
			"}",
			"",
			"// correspondence: R-LIST-ALL (recursive conjunction, true on [])",
			`function ${d.name}(${sig()}): ${d.retType} { ${helper}(${d.params.join(", ")}) }`,
			"",
		)
		return out
	}

	// Shape (iii): List.head (List.filter (\v -> P) XS)
	if (d.body.k === "app" && d.body.fn === "List.head") {
		if (d.body.args.length !== 1) throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.head arity`)
		const inner = d.body.args[0]
		if (inner.k !== "app" || inner.fn !== "List.filter" || inner.args.length !== 2) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.head is only supported over List.filter`)
		}
		const { param: v, body: P } = lambdaOf(inner.args[0], "List.filter")
		const xs = inner.args[1]
		const xsType = typeOf(xs, paramTypes)
		if (!xsType.startsWith("seq<")) {
			throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: List.head over a non-sequence`)
		}
		const free = freeVars(P, new Set([v]))
		for (const f of free) {
			if (!paramTypes.has(f)) {
				throw new AdapterRefusal("UNSUPPORTED_ELM_FORM", `${d.name}: predicate references unknown '${f}'`)
			}
		}
		const helperParams: string[] = d.params.filter((p) => free.has(p))
		const helperSig = [...helperParams.map((p) => `${p}: ${paramTypes.get(p)!}`), `xs: ${xsType}`].join(", ")
		const helper = `${d.name}_headFilter`
		const env = new Map<string, string>([[v, "xs[0]"]])
		const pred = emitExpr(P, env)
		out.push(
			`function ${helper}(${helperSig}): ${d.retType}`,
			"  decreases |xs|",
			"{",
			"  if |xs| == 0 then Nothing",
			`  else if ${pred} then Just(xs[0])`,
			`  else ${helper}(${[...helperParams, "xs[1..]"].join(", ")})`,
			"}",
			"",
			"// correspondence: R-HEAD-OF-FILTER (ordered list, FIRST match wins)",
			`function ${d.name}(${sig()}): ${d.retType} { ${helper}(${[...helperParams, emitExpr(xs, new Map())].join(", ")}) }`,
			"",
		)
		return out
	}

	// Shape (iv): plain expression body.
	out.push(`function ${d.name}(${sig()}): ${d.retType} {`, `  ${emitExpr(d.body, new Map())}`, "}", "")
	return out
}

// ---------------------------------------------------------------------------
// Closure analysis (mechanical, fail-closed).
// ---------------------------------------------------------------------------

function analyseClosure(decls: Decl[]): { closure: string[]; referenced: Record<string, string[]>; fields: string[] } {
	const referenced: Record<string, string[]> = {}
	const fields = new Set<string>()
	for (const d of decls) {
		const apps = new Set<string>()
		walk(
			d.body,
			(fn) => {
				if (KNOWN_FUNCTIONS.has(fn)) apps.add(fn)
			},
			(f) => fields.add(f),
		)
		referenced[d.name] = [...apps].sort()
	}
	const declNames = new Set(decls.map((d) => d.name))
	const reachable = new Set<string>()
	const stack: string[] = [...CLOSURE_ROOTS]
	while (stack.length > 0) {
		const cur = stack.pop()!
		if (reachable.has(cur)) continue
		reachable.add(cur)
		for (const next of referenced[cur] ?? []) {
			if (declNames.has(next)) stack.push(next)
		}
	}
	return { closure: [...reachable].sort(), referenced, fields: [...fields].sort() }
}

// ---------------------------------------------------------------------------
// Main.
// ---------------------------------------------------------------------------

function argValue(argv: readonly string[], flag: string): string {
	const eq = argv.find((a) => a.startsWith(`${flag}=`))
	if (eq !== undefined) return eq.slice(flag.length + 1)
	const idx = argv.indexOf(flag)
	if (idx >= 0 && idx + 1 < argv.length && !argv[idx + 1].startsWith("--")) return argv[idx + 1]
	return ""
}

function main(): void {
	const argv = process.argv.slice(2)
	const check = argv.includes("--check")
	const manifest = argv.includes("--manifest")
	const candidateRebind = argv.includes("--candidate-rebind")
	const candidateCommit = candidateRebind ? argValue(argv, "--commit") : ""
	const candidateOut = candidateRebind ? argValue(argv, "--out") : ""
	const committedOutPath = join(HERE, "vtk10.elm-obligation-eligibility.model.dfy")

	if (candidateRebind) {
		// A candidate rebinding NEVER writes the committed representation: the
		// generated model goes to ACT-owned disposable space and the accepted
		// proofs / independent spec / expected outputs stay byte-unchanged.
		if (!/^[0-9a-f]{40}$/.test(candidateCommit)) {
			throw new AdapterRefusal(
				"CANDIDATE_SUBJECT_INVALID",
				`--candidate-rebind requires --commit <40-hex immutable commit>; got '${candidateCommit}'`,
			)
		}
		if (candidateOut.length === 0) {
			throw new AdapterRefusal("CANDIDATE_OUT_MISSING", "--candidate-rebind requires --out <disposable path>")
		}
		if (candidateOut === committedOutPath) {
			throw new AdapterRefusal(
				"CANDIDATE_OUT_COMMITTED",
				"candidate rebinding must not overwrite the committed generated model",
			)
		}
	}

	const outPath = candidateRebind ? candidateOut : committedOutPath

	const sources = candidateRebind
		? {
				"Transition.elm": readCommitted("Transition.elm", candidateCommit),
				"Domain.elm": readCommitted("Domain.elm", candidateCommit),
			}
		: {
				"Transition.elm": readPinned("Transition.elm"),
				"Domain.elm": readPinned("Domain.elm"),
			}

	// Observed whole-file identity. In legacy pinned mode this equals PINS; in
	// candidate mode it is DERIVED from the immutable execution subject.
	const observedPins: Readonly<Record<string, string>> = {
		"Transition.elm": sha256(sources["Transition.elm"]),
		"Domain.elm": sha256(sources["Domain.elm"]),
	}

	// ---- type declarations (from the actual source) ----
	const typesOut: string[] = []
	const typeBlocks: Record<string, string> = {}
	for (const td of TYPE_DECLARATIONS) {
		const block = extractTypeBlock(sources[td.file], td.name)
		typeBlocks[td.name] = block
		const ctors = parseTypeConstructors(block)
		const rendered = ctors.map((c) => (c.arg ? `${c.name}(value: string)` : c.name)).join(" | ")
		typesOut.push(`datatype ${td.name} = ${rendered}`, "")
	}

	// ---- closure declarations (parsed from the actual source) ----
	const decls = CLOSURE_DECLARATIONS.map((cd) => {
		try {
			return parseDeclaration(cd.file, sources[cd.file], cd.name)
		} catch (error) {
			if (error instanceof AdapterRefusal) throw new AdapterRefusal(error.code, `${cd.name}: ${error.message}`)
			throw error
		}
	})
	const declByName = new Map(decls.map((d) => [d.name, d]))

	// mechanical closure check — fail closed if the real reference graph differs
	const analysis = analyseClosure(decls)
	const siblingSet = new Set<string>(SIBLING_DECLARATIONS)
	const expected = [...EXPECTED_CLOSURE].sort()
	const actual = analysis.closure.filter((n) => !siblingSet.has(n))
	if (JSON.stringify(expected) !== JSON.stringify(actual)) {
		throw new AdapterRefusal(
			"CLOSURE_DRIFT",
			`the referenced-declaration closure of ${CLOSURE_ROOTS.join(", ")} is [${actual.join(", ")}], expected [${expected.join(", ")}]`,
		)
	}
	for (const sib of SIBLING_DECLARATIONS) {
		if (analysis.closure.includes(sib)) {
			throw new AdapterRefusal("CLOSURE_DRIFT", `sibling '${sib}' unexpectedly became reachable from the roots`)
		}
	}

	// mechanical projection check — fail closed if the closure observes a new field
	const allowedFields = new Set<string>([...PROJECTED_FIELDS.WorkItem, ...PROJECTED_FIELDS.Model])
	for (const f of analysis.fields) {
		if (!allowedFields.has(f)) {
			throw new AdapterRefusal("PROJECTION_DRIFT", `the closure observes field '${f}', which is not in the declared projection`)
		}
	}

	// ---- emit the generated model ----
	const header: string[] = [
		"// ACT-CLINEMM-VTK-10-02 — GENERATED Elm→Dafny REPRESENTATION MODEL. DO NOT EDIT.",
		"//",
		"// Regenerated deterministically by tools/formal-verification/verification/vtk10.elm-eligibility.adapter.ts",
		candidateRebind
			? `// from the IMMUTABLE COMMITTED subject ${candidateCommit} under ${ELM_SRC}/ (candidate rebinding).`
			: `// from the pinned production sources under ${ELM_SRC}/.`,
		"//",
		candidateRebind ? "// OBSERVED WHOLE-FILE IDENTITY (SHA-256, derived from the execution subject):" : "// WHOLE-FILE PINS (SHA-256):",
		...Object.entries(observedPins).map(([f, s]) => `//   ${f} ${s}`),
		"//",
		"// DECLARATION SPANS (SHA-256 of the exact captured source span):",
		...decls.map((d) => `//   ${d.file} ${d.name} ${d.spanSha}`),
		...TYPE_DECLARATIONS.map((t) => `//   ${t.file} type ${t.name} ${sha256(typeBlocks[t.name])}`),
		"//",
		`// CLOSURE (measured from the parsed declarations): [${actual.join(", ")}]`,
		`// SIBLINGS (in the authority pool, not reachable from the roots): [${SIBLING_DECLARATIONS.join(", ")}]`,
		`// REFERENCE EDGES: ${JSON.stringify(analysis.referenced)}`,
		`// OBSERVED FIELDS: [${analysis.fields.join(", ")}]`,
		"// PROJECTED RECORD FIELDS:",
		...Object.entries(PROJECTED_FIELDS).map(([r, fs]) => `//   ${r}: [${fs.join(", ")}]`),
		"//",
		"// CORRESPONDENCE RULES EXERCISED:",
		...RULES.map(([id, text]) => `//   ${id}: ${text}`),
		"//",
		"// The record projection is the DECLARED representation: the closure is",
		"// mechanically checked to observe ONLY these fields, and Elm is a pure",
		"// language with no reflection, so a field never read cannot influence the",
		"// decision. Fields outside the projection are irrelevant by construction.",
		"",
	]

	const model: string[] = [...header, ...typesOut]
	model.push(
		"datatype WorkItem = WorkItem(itemId: string, state: WorkState, dependencies: seq<string>, blockers: seq<string>, qualificationApplicability: EvidenceApplicability)",
		"",
		"datatype Model = Model(suspended: bool, items: seq<WorkItem>)",
		"",
		"// Elm `Maybe a` correspondence: NULLARY Nothing + Just with a payload.",
		"datatype Maybe<T> = Nothing | Just(value: T)",
		"",
	)
	for (const name of [...EXPECTED_CLOSURE, ...SIBLING_DECLARATIONS]) {
		const d = declByName.get(name)
		if (!d) throw new AdapterRefusal("CLOSURE_DRIFT", `declaration '${name}' was not parsed`)
		model.push(...emitDeclaration(d))
	}

	const rendered = model.join("\n")
	if (check) {
		const current = existsSync(outPath) ? readFileSync(outPath, "utf8") : ""
		if (current !== rendered) {
			throw new AdapterRefusal("MODEL_DRIFT", `${outPath} is not byte-identical to the regenerated model`)
		}
		console.log(`model regenerates byte-identically (${rendered.length} bytes, sha256 ${sha256(rendered)})`)
		if (candidateRebind) {
			console.log(
				`CANDIDATE_BINDING commit=${candidateCommit} modelSha256=${sha256(rendered)} closure=[${actual.join(",")}] observedFields=[${analysis.fields.join(",")}]`,
			)
		}
		return
	}
	writeFileSync(outPath, rendered, "utf8")
	console.log(`wrote ${outPath} (${rendered.length} bytes, sha256 ${sha256(rendered)})`)
	if (candidateRebind) {
		// Declared vs observed declaration identity: a mechanical, byte-level
		// classification of the genuine source drift. `declarationsUnchanged`
		// compares each OBSERVED declaration span with the span recorded in the
		// committed generated representation (which is derived from the pins).
		const committedModelPath = committedOutPath
		const committedHeader = existsSync(committedModelPath) ? readFileSync(committedModelPath, "utf8") : ""
		const recordedSpan = (file: string, name: string, kind: "fn" | "type"): string | null => {
			const needle = kind === "type" ? `//   ${file} type ${name} ` : `//   ${file} ${name} `
			const line = committedHeader.split("\n").find((l) => l.startsWith(needle))
			return line === undefined ? null : line.slice(needle.length).trim()
		}
		const spanDelta = [
			...decls.map((d) => ({ file: d.file, name: d.name, kind: "fn" as const, actual: d.spanSha })),
			...TYPE_DECLARATIONS.map((t) => ({
				file: t.file,
				name: t.name,
				kind: "type" as const,
				actual: sha256(typeBlocks[t.name]),
			})),
		].map((s) => {
			const recorded = recordedSpan(s.file, s.name, s.kind)
			return { ...s, recorded, unchanged: recorded !== null && recorded === s.actual }
		})
		const driftClass =
			spanDelta.every((s) => s.unchanged)
				? "WHOLE_FILE_DRIFT_OUTSIDE_MEASURED_CLOSURE_STABLE_DECLARATIONS"
				: "IN_CLOSURE_DECLARATION_CHANGE_REGENERATED_FROM_ACTUAL_SOURCE"
		console.log(
			`CANDIDATE_BINDING commit=${candidateCommit} modelSha256=${sha256(rendered)} closure=[${actual.join(",")}] observedFields=[${analysis.fields.join(",")}]`,
		)
		console.log(
			JSON.stringify(
				{
					candidateRebind: true,
					commit: candidateCommit,
					observedWholeFile: observedPins,
					frozenPins: PINS,
					driftClass,
					declarationSpansUnchanged: spanDelta.every((s) => s.unchanged),
					spanDelta,
					closure: actual,
					siblings: [...SIBLING_DECLARATIONS],
					referenced: analysis.referenced,
					observedFields: analysis.fields,
					rules: RULES.map(([id]) => id),
					generatedModelSha256: sha256(rendered),
					generatedModelBytes: rendered.length,
				},
				null,
				2,
			),
		)
	}
	if (manifest) {
		const payload = {
			pins: candidateRebind ? observedPins : PINS,
			closure: actual,
			siblings: [...SIBLING_DECLARATIONS],
			referenced: analysis.referenced,
			observedFields: analysis.fields,
			declarations: decls.map((d) => ({ file: d.file, name: d.name, spanSha256: d.spanSha })),
			types: TYPE_DECLARATIONS.map((t) => ({ file: t.file, name: t.name, spanSha256: sha256(typeBlocks[t.name]) })),
			rules: RULES.map(([id]) => id),
			modelSha256: sha256(rendered),
		}
		console.log(JSON.stringify(payload, null, 2))
	}
}

try {
	main()
} catch (error) {
	if (error instanceof AdapterRefusal) {
		console.error(error.message)
		process.exit(1)
	}
	throw error
}


