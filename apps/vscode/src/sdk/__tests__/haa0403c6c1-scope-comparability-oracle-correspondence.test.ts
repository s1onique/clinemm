/**
 * ACT-CLINEMM-HAA-04-03-C6-C1 — TRANSLATED DAFNY MODEL <-> ACTUAL TS DECISIONS.
 *
 * The oracle rows come from EXECUTING the verified Dafny scope-comparability
 * model (`tools/formal-verification/verification/haa0403c6c1.harness.dfy`)
 * translated with `dafny translate js --include-runtime` and run under bun by
 * the ACT's runner
 * (`tools/formal-verification/verification/haa0403c6c1.formal-correspondence.ts`),
 * which supplies the rows through `HAA0403C6C1_ORACLE_PATH`. Without that env
 * the suite SKIPS (an honest skip); the runner asserts zero skipped tests.
 *
 * The ACTUAL decisions are taken from the REAL production seams, never
 * re-implemented here:
 *   SCOPE   -> classifyScopeComparability (the C6-L1 explicit roster repair)
 *   GATE    -> classifyGatedRequestSeries (the narrow E3 gate, delegating its
 *              positive branches to classifyRequestSeries)
 *   COMPOSE -> classifyScopeComparability feeding classifyGatedRequestSeries
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (deterministic pure fixtures; no network, no
 * provider call, no paid inference). The finite corpus is exhaustive within its
 * declared domain; the abstract Dafny theorems cover the model domain, not
 * universal TypeScript equivalence.
 */
import { readFileSync } from "node:fs"
import {
	classifyGatedRequestSeries,
	classifyScopeComparability,
	type LogicalIdentityRelation,
	type ObservedScopeFacts,
	type PredecessorPresence,
	type ScopeComparability,
} from "@cline/core"
import { describe, expect, it } from "vitest"

type LocalSurfaceRelation = "equal" | "append" | "replaced" | "unknown"

const ORACLE_PATH = (process.env.HAA0403C6C1_ORACLE_PATH ?? "").trim()
const HAS_ORACLE = ORACLE_PATH.length > 0

const DIMENSIONS = [
	"taskId",
	"modelId",
	"requestedProviderId",
	"servingProviderId",
	"contextEpoch",
	"providerRoute",
	"requestFormat",
	"instructionsDigest",
	"toolSchemaDigest",
] as const

const BASE = "aaaaaaaaa"

/** Decode one frontier token exactly as the Dafny harness does. */
function tokenValue(token: string): string | undefined {
	switch (token) {
		case "-":
			return undefined
		case "a":
			return "a"
		case "b":
			return "b"
		case "c":
			return "c"
		case "e":
			return ""
		case "u":
			return "Ω"
		case "p":
			return "PLACEHOLDER"
		default:
			throw new Error(`unknown corpus token '${token}'`)
	}
}

/** A nine-character code is a PRESENT object; any other code is an ABSENT object. */
function decodeFacts(code: string): ObservedScopeFacts | undefined {
	if (code.length !== 9) return undefined
	const facts: Record<string, string> = {}
	DIMENSIONS.forEach((dimension, index) => {
		const value = tokenValue(code[index] as string)
		if (value !== undefined) facts[dimension] = value
	})
	return facts as ObservedScopeFacts
}

function replaceAt(code: string, index: number, token: string): string {
	return code.slice(0, index) + token + code.slice(index + 1)
}

// ---------------------------------------------------------------------------
// Declared expected corpus roster (cardinality + unique keys)
// ---------------------------------------------------------------------------

const EXPECTED_SCOPE_ROWS = 214
const EXPECTED_GATE_ROWS = 108
const EXPECTED_COMPOSE_ROWS = 108
const EXPECTED_TOTAL_ROWS = 430

const PREDS = ["observed", "none", "unknown"] as const
const IDS = ["same", "distinct", "unknown"] as const
const SCOPES = ["compatible", "changed", "unknown"] as const
const SURFACES = ["equal", "append", "replaced", "unknown"] as const

const COMPOSE_PAIRS: ReadonlyArray<readonly [string, string]> = [
	[BASE, BASE],
	["baaaaaaaa", BASE],
	["aaa------", "aaa------"],
]
function scopeRoster(): string[] {
	const keys: string[] = []
	const add = (left: string, right: string) => keys.push(`SCOPE|${left}|${right}`)
	// Family A — whole objects / empty objects / fully equal / fully differing.
	add("X", "X")
	add("X", BASE)
	add(BASE, "X")
	add("---------", "---------")
	add(BASE, BASE)
	add(BASE, "bbbbbbbbb")
	// Family B — each of the nine dimensions independently.
	for (let i = 0; i < 9; i++) {
		const leftMissing = replaceAt(BASE, i, "-")
		add(leftMissing, BASE)
		add(BASE, leftMissing)
		add(leftMissing, leftMissing)
		const alt = replaceAt(BASE, i, "c")
		add(alt, alt)
		add(BASE, replaceAt(BASE, i, "b"))
	}
	// Family C — ordered pairs i != j: missing (one-sided / both) vs known change.
	for (let i = 0; i < 9; i++) {
		for (let j = 0; j < 9; j++) {
			if (i === j) continue
			const leftMissing = replaceAt(BASE, i, "-")
			const rightChanged = replaceAt(BASE, j, "b")
			add(leftMissing, rightChanged)
			add(leftMissing, replaceAt(rightChanged, i, "-"))
		}
	}
	// Family D — multiple missing / several changed.
	const m2 = replaceAt(replaceAt(BASE, 1, "-"), 2, "-")
	add(m2, m2)
	let m5 = BASE
	for (const k of [1, 2, 3, 4, 5]) m5 = replaceAt(m5, k, "-")
	add(m5, m5)
	add("a--------", "a--------")
	const twoChanged = replaceAt(replaceAt(BASE, 1, "b"), 2, "b")
	add(BASE, twoChanged)
	let threeChanged = BASE
	for (const k of [3, 4, 5]) threeChanged = replaceAt(threeChanged, k, "b")
	add(BASE, threeChanged)
	// Family E — partial producer scope vs complete fixture scope.
	add("aaa------", "aaa------")
	add("aaa------", "aab------")
	add("aab------", "aaa------")
	add("aaa------", BASE)
	add(BASE, "aaa------")
	// Family F — boundary values and the taskId invariant.
	add("eeeeeeeee", "eeeeeeeee")
	add("uuuuuuuuu", "uuuuuuuuu")
	add("ppppppppp", "ppppppppp")
	const eAtModel = replaceAt(BASE, 1, "e")
	add(eAtModel, "a-aaaaaaa")
	add(eAtModel, eAtModel)
	add(eAtModel, BASE)
	add(replaceAt(BASE, 2, "u"), BASE)
	add(replaceAt(BASE, 0, "e"), "-aaaaaaaa")
	add(replaceAt(BASE, 0, "p"), "-aaaaaaaa")
	return keys
}
function gateRoster(): string[] {
	const keys: string[] = []
	for (const pred of PREDS)
		for (const id of IDS)
			for (const scope of SCOPES) for (const surface of SURFACES) keys.push(`GATE|${pred}|${id}|${scope}|${surface}`)
	return keys
}

function composeRoster(): string[] {
	const keys: string[] = []
	for (const [left, right] of COMPOSE_PAIRS)
		for (const pred of PREDS)
			for (const id of IDS) for (const surface of SURFACES) keys.push(`COMPOSE|${left}|${right}|${pred}|${id}|${surface}`)
	return keys
}

// The key is every oracle field except the trailing classification value.
function keyOfRow(kind: string, parts: string[]): string {
	if (kind === "SCOPE") return parts.slice(0, 3).join("|")
	if (kind === "GATE") return parts.slice(0, 5).join("|")
	if (kind === "COMPOSE") return parts.slice(0, 6).join("|")
	throw new Error(`unexpected oracle kind '${kind}'`)
}

function loadOracle(): Map<string, string> {
	const text = readFileSync(ORACLE_PATH, "utf8")
	const rows = new Map<string, string>()
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		const parts = line.split("|")
		const kind = parts[0] as string
		const key = keyOfRow(kind, parts)
		const value = parts[parts.length - 1] as string
		expect(rows.has(key), `duplicate oracle row ${key}`).toBe(false)
		rows.set(key, value)
	}
	return rows
}

/** The REAL production decisions for one oracle key. */
function actualFor(key: string): string {
	const parts = key.split("|")
	const kind = parts[0] as string
	if (kind === "SCOPE") {
		return classifyScopeComparability(decodeFacts(parts[1] as string), decodeFacts(parts[2] as string))
	}
	if (kind === "GATE") {
		const [pred, id, scope, surface] = parts.slice(1) as [string, string, string, string]
		return classifyGatedRequestSeries({
			predecessor: pred as PredecessorPresence,
			identity: id as LogicalIdentityRelation,
			scope: scope as ScopeComparability,
			surface: surface as LocalSurfaceRelation,
		}).classification
	}
	if (kind === "COMPOSE") {
		const [left, right, pred, id, surface] = parts.slice(1) as [string, string, string, string, string]
		const scope = classifyScopeComparability(decodeFacts(left), decodeFacts(right))
		return classifyGatedRequestSeries({
			predecessor: pred as PredecessorPresence,
			identity: id as LogicalIdentityRelation,
			scope,
			surface: surface as LocalSurfaceRelation,
		}).classification
	}
	throw new Error(`unexpected oracle kind '${kind}'`)
}
const oracle = HAS_ORACLE ? loadOracle() : new Map<string, string>()

const grid = HAS_ORACLE ? describe : describe.skip

grid("ACT-CLINEMM-HAA-04-03-C6-C1 — translated Dafny oracle vs the actual TS comparability/gate decisions", () => {
	it("ORACLE_ROSTER: the executed model rows are exactly the declared corpus", () => {
		const expected = [...scopeRoster(), ...gateRoster(), ...composeRoster()]
		expect(scopeRoster()).toHaveLength(EXPECTED_SCOPE_ROWS)
		expect(gateRoster()).toHaveLength(EXPECTED_GATE_ROWS)
		expect(composeRoster()).toHaveLength(EXPECTED_COMPOSE_ROWS)
		expect(expected).toHaveLength(EXPECTED_TOTAL_ROWS)
		expect(new Set(expected).size).toBe(expected.length)
		expect([...oracle.keys()].sort()).toEqual([...expected].sort())
		// Typed boundary: an unknown extra key is not a roster dimension and is
		// ignored by the implementation (not modeled in the 9-dimension Dafny map).
		const full = decodeFacts(BASE)
		expect(full).toBeDefined()
		if (full === undefined) throw new Error("BASE corpus code must decode to a present fact object")
		const withExtra = { ...full, unknownExtraKey: "ignored" } as ObservedScopeFacts
		expect(classifyScopeComparability(full, withExtra)).toBe("compatible")
	})

	for (const key of [...scopeRoster(), ...gateRoster(), ...composeRoster()]) {
		it(key, () => {
			const expected = oracle.get(key)
			expect(expected, `missing oracle row ${key}`).toBeDefined()
			expect(actualFor(key), `${key}: model row vs actual TS decision`).toBe(expected)
		})
	}
})
