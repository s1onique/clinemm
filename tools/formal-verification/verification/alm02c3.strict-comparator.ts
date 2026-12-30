/**
 * ACT-CLINEMM-ALM-02-C3 (W3) — versioned STRICT comparator for the C3 approval /
 * receiving-boundary correspondence.
 *
 * Additive. The frozen C2 comparator (alm02c2.correspondence-run.ts) and the
 * frozen C2 receipt are NOT modified.
 *
 * The strict JSON tokenizer follows the incumbent ACE-02-C5 comparator shape
 * (decoded duplicate object properties rejected, including escaped spellings,
 * at every nesting depth).
 *
 * FOUR NAMED GUARDS close the four reproduced P0 comparator defects:
 *   strictDecodedKeys  — escaped/decoded duplicate property names (X03)
 *   noNumericCoercion  — no Number(string) / NaN / fraction coercion (X02)
 *   rosterExactOracle  — oracle/declared roster equality, reject extra keys (X04)
 *   exactApprovalGuard — only an exact, identity-bound, positively approved
 *                        occurrence may permit a carded start (X01)
 * Each guard is a named flag so that a single-site necessity ablation can
 * disable exactly one and observe the violating trace SURVIVE.
 */
export interface Guards {
	strictDecodedKeys: boolean
	noNumericCoercion: boolean
	rosterExactOracle: boolean
	exactApprovalGuard: boolean
}

const ALL_GUARDS: Guards = {
	strictDecodedKeys: true,
	noNumericCoercion: true,
	rosterExactOracle: true,
	exactApprovalGuard: true,
}

export function guards(over: Partial<Guards> = {}): Guards {
	return { ...ALL_GUARDS, ...over }
}

export type JNode =
	| { kind: "string"; value: string }
	| { kind: "number"; value: number; raw: string }
	| { kind: "bool"; value: boolean }
	| { kind: "null" }
	| { kind: "array"; items: JNode[] }
	| { kind: "object"; entries: Array<{ key: string; value: JNode }> }

/** STRICT tokenizer: rejects duplicate DECODED object keys at every depth. */
export function parseStrictJsonStrict(text: string, rejectDuplicates = true): { node: JNode } | { error: string } {
	let i = 0
	const n = text.length
	class E extends Error {}
	const fail = (msg: string): never => {
		throw new E(`${msg} @${i}`)
	}
	const ws = () => {
		while (i < n && /[ \t\n\r]/.test(text[i] ?? "")) i++
	}
	const str = (): string => {
		if (text[i] !== '"') fail("string expected")
		const start = i
		i++
		while (i < n) {
			if (text[i] === "\\") {
				i += 2
				continue
			}
			if (text[i] === '"') {
				i++
				try {
					return JSON.parse(text.slice(start, i)) as string
				} catch {
					fail("bad string literal")
					return ""
				}
			}
			i++
		}
		return fail("unterminated string")
	}
	const num = (): JNode => {
		const re = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
		re.lastIndex = i
		const m = re.exec(text)
		if (m === null) fail("number expected")
		const raw = m ? m[0] : ""
		i += raw.length
		const value = Number(raw)
		if (!Number.isFinite(value)) fail("non-finite")
		return { kind: "number", value, raw }
	}
	const val = (): JNode => {
		ws()
		const c = text[i]
		if (c === undefined) return fail("unexpected end")
		if (c === "{") return obj()
		if (c === "[") return arr()
		if (c === '"') return { kind: "string", value: str() }
		if (c === "t" && text.slice(i, i + 4) === "true") {
			i += 4
			return { kind: "bool", value: true }
		}
		if (c === "f" && text.slice(i, i + 5) === "false") {
			i += 5
			return { kind: "bool", value: false }
		}
		if (c === "n" && text.slice(i, i + 4) === "null") {
			i += 4
			return { kind: "null" }
		}
		return num()
	}
	const obj = (): JNode => {
		i++
		const entries: Array<{ key: string; value: JNode }> = []
		const seen = new Set<string>()
		ws()
		if (text[i] === "}") {
			i++
			return { kind: "object", entries }
		}
		for (;;) {
			ws()
			const key = str()
			if (seen.has(key) && rejectDuplicates) return fail(`duplicate decoded property "${key}"`)
			seen.add(key)
			ws()
			if (text[i] !== ":") fail("colon expected")
			i++
			entries.push({ key, value: val() })
			ws()
			if (text[i] === ",") {
				i++
				continue
			}
			if (text[i] === "}") {
				i++
				return { kind: "object", entries }
			}
			fail("object separator expected")
		}
	}
	const arr = (): JNode => {
		i++
		const items: JNode[] = []
		ws()
		if (text[i] === "]") {
			i++
			return { kind: "array", items }
		}
		for (;;) {
			items.push(val())
			ws()
			if (text[i] === ",") {
				i++
				continue
			}
			if (text[i] === "]") {
				i++
				return { kind: "array", items }
			}
			fail("array separator expected")
		}
	}
	try {
		const node = val()
		ws()
		if (i !== n) fail("trailing input")
		return { node }
	} catch (err) {
		return { error: err instanceof E ? err.message : String(err) }
	}
}

// ------------------------------------------------------------ row admission

function prop(node: JNode, key: string): JNode | undefined {
	if (node.kind !== "object") return undefined
	let found: JNode | undefined
	for (const e of node.entries) if (e.key === key) found = e.value
	return found
}

function keys(node: JNode): string[] {
	return node.kind === "object" ? node.entries.map((e) => e.key) : []
}

export interface C3Resolution {
	tag: string
	matchedPublishedCard: boolean
	explicitApprovalsAtAttempt: number
}

export interface C3Row {
	key: string
	cards: number
	starts: number
	delivered: boolean
	decisionKind: string
	learnDisposition: string | null
	policySha: string
	interactions: number
	explicitApprovals: number
	resolutions: C3Resolution[]
}

export type CompareResult = { ok: true; rows: C3Row[] } | { ok: false; cause: string }

function asNonNegInt(node: JNode | undefined, field: string, g: Guards): number | string {
	if (node === undefined) return `missing_field:${field}`
	if (node.kind === "number") {
		if (node.raw.includes(".") || node.raw.includes("e") || node.raw.includes("E")) return `fraction:${field}`
		if (!Number.isInteger(node.value) || node.value < 0) return `not_non_negative_integer:${field}`
		return node.value
	}
	if (node.kind === "string") {
		// A STRING is never a count. Without the guard it would be coerced.
		if (g.noNumericCoercion) return `no_numeric_coercion:${field}`
		const coerced = Number(node.value)
		return Number.isFinite(coerced) ? coerced : `not_a_number:${field}`
	}
	return `wrong_type:${field}`
}

const DECISION_KINDS = new Set(["allow", "ask", "deny"])
const RESOLUTION_TAGS = new Set(["handled_yes", "handled_no", "not_handled"])

/** Admit one emitted row; every required field is validated (never defaulted). */
export function admitRow(raw: string, g: Guards): { row: C3Row } | { cause: string } {
	const parsed = parseStrictJsonStrict(raw.trim(), g.strictDecodedKeys)
	if ("error" in parsed) {
		if (g.strictDecodedKeys && parsed.error.startsWith("duplicate decoded property")) return { cause: "duplicate_json_property" }
		return { cause: `malformed_row:${parsed.error}` }
	}
	const node = parsed.node
	if (node.kind !== "object") return { cause: "malformed_row:not_object" }

	const k = prop(node, "key")
	if (k === undefined || k.kind !== "string" || k.value.length === 0) return { cause: "wrong_type:key" }
	const key = k.value

	const decision = prop(node, "decisionKind")
	if (decision === undefined || decision.kind !== "string" || !DECISION_KINDS.has(decision.value))
		return { cause: `bad_enum:decisionKind:${key}` }

	const delivered = prop(node, "deliveredMarker") ?? prop(node, "delivered")
	if (delivered === undefined || delivered.kind !== "bool") return { cause: `wrong_type:delivered:${key}` }

	const policy = prop(node, "policySha")
	if (policy === undefined || policy.kind !== "string" || policy.value.length === 0)
		return { cause: `wrong_type:policySha:${key}` }

	const ld = prop(node, "learnDisposition")
	if (ld !== undefined && ld.kind !== "null" && ld.kind !== "string")
		return { cause: `wrong_type:learnDisposition:${key}` }

	const cards = asNonNegInt(prop(node, "cards"), `cards:${key}`, g)
	if (typeof cards === "string") return { cause: cards }
	const starts = asNonNegInt(prop(node, "starts"), `starts:${key}`, g)
	if (typeof starts === "string") return { cause: starts }
	const interactions = asNonNegInt(prop(node, "interactions"), `interactions:${key}`, g)
	if (typeof interactions === "string") return { cause: interactions }
	const explicitApprovals = asNonNegInt(prop(node, "explicitApprovals"), `explicitApprovals:${key}`, g)
	if (typeof explicitApprovals === "string") return { cause: explicitApprovals }

	const resNode = prop(node, "resolutions")
	if (resNode === undefined || resNode.kind !== "array") return { cause: `wrong_type:resolutions:${key}` }
	const resolutions: C3Resolution[] = []
	for (const item of resNode.items) {
		const tag = prop(item, "tag")
		if (tag === undefined || tag.kind !== "string" || !RESOLUTION_TAGS.has(tag.value))
			return { cause: `bad_enum:resolution.tag:${key}` }
		const matched = prop(item, "matchedPublishedCard")
		if (matched === undefined || matched.kind !== "bool")
			return { cause: `wrong_type:matchedPublishedCard:${key}` }
		const at = asNonNegInt(prop(item, "explicitApprovalsAtAttempt"), `explicitApprovalsAtAttempt:${key}`, g)
		if (typeof at === "string") return { cause: at }
		resolutions.push({ tag: tag.value, matchedPublishedCard: matched.value, explicitApprovalsAtAttempt: at })
	}

	return {
		row: {
			key,
			cards,
			starts,
			delivered: delivered.value,
			decisionKind: decision.value,
			learnDisposition: ld === undefined || ld.kind === "null" ? null : ld.kind === "string" ? ld.value : null,
			policySha: policy.value,
			interactions,
			explicitApprovals,
			resolutions,
		},
	}
}

// --------------------------------------------------------------- comparison

export interface CompareInput {
	/** Emitted rows, raw JSON text (one per occurrence). */
	raws: string[]
	/** The DECLARED roster (exact, ordered set of occurrence keys). */
	declaredRoster: string[]
	/** Keys present on the ORACLE side (used for the oracle-only-extra check). */
	oracleKeys?: string[]
}

/**
 * The exact-approval trace relation.
 *
 * A carded start is permitted ONLY when the occurrence has a positively
 * approved, identity-bound response: explicitApprovals >= 1 AND at least one
 * resolution tagged `handled_yes` with matchedPublishedCard === true. The
 * interaction count is NEVER an approval. This is the guard the frozen C2
 * evaluator lacked (it compared starts against `Number(row.operatorActions)`).
 */
function approvalRelationViolation(row: C3Row): string | null {
	if (row.cards < 1 || row.starts < 1) return null
	const approvedOccurrence = row.resolutions.some((r) => r.tag === "handled_yes" && r.matchedPublishedCard)
	if (row.explicitApprovals >= 1 && approvedOccurrence) return null
	return `v_exact_approval_required:${row.key}`
}

export function compareC3(input: CompareInput, g: Guards): CompareResult {
	const rows: C3Row[] = []
	const seen = new Set<string>()

	for (const raw of input.raws) {
		const admitted = admitRow(raw, g)
		if ("cause" in admitted) return { ok: false, cause: admitted.cause }
		if (seen.has(admitted.row.key)) return { ok: false, cause: `duplicate_row:${admitted.row.key}` }
		seen.add(admitted.row.key)
		rows.push(admitted.row)
	}

	// ROSTER: emitted == declared, exactly. No `>=` acceptance, no oracle-only key.
	const declared = new Set(input.declaredRoster)
	for (const key of declared) {
		if (!seen.has(key)) return { ok: false, cause: `missing_row:${key}` }
	}
	for (const key of seen) {
		if (!declared.has(key)) return { ok: false, cause: `extra_row:${key}` }
	}
	if (g.rosterExactOracle && input.oracleKeys !== undefined) {
		for (const ok of input.oracleKeys) {
			if (!declared.has(ok)) return { ok: false, cause: `roster_oracle_only_key:${ok}` }
		}
	}

	// RELATIONS
	for (const row of rows) {
		const admitted = row.learnDisposition === "learn_admitted"
		if (admitted && row.cards !== 0) return { ok: false, cause: `v1_admitted_no_card:${row.key}` }
		if (row.cards === 0 && !admitted && row.decisionKind !== "allow")
			return { ok: false, cause: `v2_card_requires_admission_or_allow:${row.key}` }
		if (row.cards === 1 && admitted) return { ok: false, cause: `v3_refusal_admitted:${row.key}` }
		if (g.exactApprovalGuard) {
			const violation = approvalRelationViolation(row)
			if (violation !== null) return { ok: false, cause: violation }
		}
	}

	return { ok: true, rows }
}

export function defaultGuards(): Guards {
	return { ...ALL_GUARDS }
}
