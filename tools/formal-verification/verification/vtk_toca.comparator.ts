// ACT-CLINEMM-VTK-TOCA-01-C1 — SHARED COMPARATOR / IDENTITY / STATUS PREDICATES (W2/W4).
//
// ONE implementation consumed by BOTH the formal gate and the W4 adversarial
// controls. Extracting it here means M11–M13 exercise the REAL comparator,
// roster checks and evidence admission rather than a re-implemented copy.
import { createHash } from "node:crypto"

export interface RunResult {
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	readonly out: string
}

/** Spawn error / signal / non-zero exit must ALL be reported (never ignored). */
export function statusFailures(name: string, r: RunResult): string[] {
	const f: string[] = []
	if (r.error !== null) f.push(`${name}: spawn error: ${r.error}`)
	if (r.signal !== null) f.push(`${name}: terminated by signal ${r.signal}`)
	if (r.status !== 0) f.push(`${name}: non-zero exit status ${String(r.status)}`)
	return f
}

export function sha256(value: Buffer | string): string {
	return createHash("sha256").update(value).digest("hex")
}

/** Actual pinned Dafny version must EQUAL the pinned expected version. */
export function versionMatches(actual: string, expected: string): boolean {
	return actual === expected
}

/** Semantic payload of a row: everything after the scenario ID ("|"), so IDs
 *  are excluded from input-sensitivity comparison. */
export function semanticPayload(row: string): string {
	const i = row.indexOf("|")
	return i >= 0 ? row.slice(i) : row
}

export function rowId(row: string): string {
	const i = row.indexOf("|")
	return i >= 0 ? row.slice(0, i) : row
}

/** Exact, order-independent-by-ID comparison of the full intermediate row
 *  (phase/writer, identity sets, maps, authority bindings, dispositions,
 *  deferrals) — not merely counts. Duplicate/missing/unexpected/mismatched rows
 *  are all failures. */
export function compareRows(actual: readonly string[], expected: readonly string[]): string[] {
	const failures: string[] = []
	const unique = new Set(actual).size
	if (unique !== actual.length) failures.push(`COMPARE: duplicate harness rows (${actual.length} rows, ${unique} unique)`)
	if (actual.length !== expected.length) {
		failures.push(`COMPARE: row count ${actual.length} != expected ${expected.length}`)
	}
	const expById = new Map<string, string>()
	for (const r of expected) expById.set(rowId(r), r)
	const seen = new Set<string>()
	for (const row of actual) {
		const id = rowId(row)
		seen.add(id)
		const exp = expById.get(id)
		if (exp === undefined) {
			failures.push(`COMPARE: unexpected harness row ${id}`)
			continue
		}
		if (row !== exp) failures.push(`COMPARE: row mismatch ${id}: got [${row}] expected [${exp}]`)
	}
	for (const id of expById.keys()) {
		if (!seen.has(id)) failures.push(`COMPARE: missing expected harness row ${id}`)
	}
	return failures
}

/** Paired inputs must produce DIFFERENT semantic outputs (IDs excluded). */
export function pairFailures(
	rows: readonly string[],
	pairs: readonly (readonly [string, string])[],
): string[] {
	const byId = new Map<string, string>()
	for (const r of rows) {
		const i = r.indexOf("|")
		if (i > 0) byId.set(r.slice(0, i), semanticPayload(r))
	}
	const failures: string[] = []
	for (const [a, b] of pairs) {
		const pa = byId.get(a)
		const pb = byId.get(b)
		if (pa === undefined || pb === undefined) {
			failures.push(`INPUT_SENSITIVITY: pair member missing (${a} / ${b})`)
			continue
		}
		if (pa === pb) failures.push(`INPUT_SENSITIVITY: unchanged semantic output for ${a} vs ${b}`)
	}
	return failures
}

/** Distinct semantic payload count across rows (non-vacuity signal). */
export function distinctSemanticCount(rows: readonly string[]): number {
	return new Set(rows.map((r) => semanticPayload(r))).size
}

/** Identity binding: expected hash must equal actual hash. */
export function identityFailures(label: string, expectedSha: string, actualSha: string): string[] {
	return expectedSha === actualSha ? [] : [`IDENTITY: ${label} sha256 ${actualSha} != expected ${expectedSha}`]
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-TOCA-01-C3 — STRICT STRUCTURED CORRESPONDENCE SCHEMA (W0).
//
// The C2 gate compared opaque strings with startsWith() and accepted any
// numeric text. The C3 gate validates an EXACT structured row grammar:
//   step|held=<sorted unique ints>|settlements=<nat>|deferrals=<nat>|receipts=<nat>
// and rejects unknown IDs (no shared -1 token), duplicates, unsorted/duplicate
// held tokens, out-of-order/missing/extra steps, malformed fields (empty
// default, NaN, negative, non-integer), duplicate output blocks, duplicate
// scenarios and extra/missing scenarios.
// ---------------------------------------------------------------------------
export interface ParsedScenarioRow {
	readonly step: string
	readonly held: readonly number[]
	readonly settlements: number
	readonly deferrals: number
	readonly receipts: number
}

const SCENARIO_ROW_RE = /^(s\d+)\|held=([0-9]+(?:,[0-9]+)*)?\|settlements=([0-9]+)\|deferrals=([0-9]+)\|receipts=([0-9]+)$/

export function parseScenarioRowStrict(raw: string): { row: ParsedScenarioRow | null; error: string | null } {
	if (typeof raw !== "string" || raw.length === 0) return { row: null, error: "empty or non-string row" }
	const m = SCENARIO_ROW_RE.exec(raw)
	if (m === null) return { row: null, error: `malformed scenario row [${raw}]` }
	const step = m[1]!
	const heldRaw = m[2]
	const held = heldRaw === undefined || heldRaw === "" ? [] : heldRaw.split(",").map((s) => Number(s))
	for (let i = 0; i < held.length; i += 1) {
		const n = held[i]!
		if (!Number.isInteger(n) || n < 0) return { row: null, error: `non-natural held token in [${raw}]` }
		if (i > 0 && held[i - 1]! >= n) {
			return { row: null, error: `held tokens not strictly ascending/unique in [${raw}]` }
		}
	}
	const settlements = Number(m[3])
	const deferrals = Number(m[4])
	const receipts = Number(m[5])
	for (const n of [settlements, deferrals, receipts]) {
		if (!Number.isInteger(n) || n < 0) return { row: null, error: `non-natural count in [${raw}]` }
	}
	return { row: { step, held, settlements, deferrals, receipts }, error: null }
}

export interface ScenarioResultBlock {
	readonly scenario: string
	readonly model: readonly string[]
	readonly prod: readonly string[]
	readonly prodEvidence: readonly { readonly step: string; readonly evidence: string }[]
}

export function validateScenarioResultBlock(
	block: ScenarioResultBlock,
	expectedSteps: readonly string[],
	allowedTokens: ReadonlySet<number>,
	protocolFailures: string[] = [],
): { failures: string[]; modelRows: ParsedScenarioRow[]; prodRows: ParsedScenarioRow[] } {
	const failures: string[] = []
	const label = block.scenario

	// Exact ordered step roster (reject missing / extra / duplicate / out-of-order).
	for (const side of ["model", "prod"] as const) {
		const rows = side === "model" ? block.model : block.prod
		if (!Array.isArray(rows)) {
			failures.push(`SCHEMA: ${label}/${side} is not an array`)
			continue
		}
		if (rows.length !== expectedSteps.length) {
			failures.push(`ROSTER: ${label}/${side} row count ${rows.length} != expected ${expectedSteps.length}`)
		}
		const seen = new Set<string>()
		for (let i = 0; i < rows.length; i += 1) {
			const parsed = parseScenarioRowStrict(rows[i]!)
			if (parsed.error !== null) {
				failures.push(`SCHEMA: ${label}/${side}[${i}]: ${parsed.error}`)
				continue
			}
			const row = parsed.row!
			if (seen.has(row.step)) failures.push(`ROSTER: ${label}/${side} duplicate step ${row.step}`)
			seen.add(row.step)
			const want = expectedSteps[i]
			if (want === undefined) {
				failures.push(`ROSTER: ${label}/${side} extra row at index ${i} (${row.step})`)
			} else if (row.step !== want) {
				failures.push(`ROSTER: ${label}/${side}[${i}] step ${row.step} != expected ${want}`)
			}
			for (const token of row.held) {
				if (!allowedTokens.has(token)) {
					failures.push(`SCHEMA: ${label}/${side} step ${row.step} unknown held token ${token}`)
				}
			}
		}
		for (const step of expectedSteps) {
			if (!seen.has(step)) failures.push(`ROSTER: ${label}/${side} missing step ${step}`)
		}
	}

	const modelParsed: ParsedScenarioRow[] = []
	const prodParsed: ParsedScenarioRow[] = []
	for (let i = 0; i < block.model.length; i += 1) {
		const p = parseScenarioRowStrict(block.model[i]!)
		if (p.row !== null) modelParsed.push(p.row)
	}
	for (let i = 0; i < block.prod.length; i += 1) {
		const p = parseScenarioRowStrict(block.prod[i]!)
		if (p.row !== null) prodParsed.push(p.row)
	}

	// Exact ordered equality (never count-only; identity/order matters).
	if (block.model.length !== block.prod.length) {
		failures.push(`COMPARE: ${label} model row count ${block.model.length} != prod row count ${block.prod.length}`)
	} else {
		for (let i = 0; i < block.model.length; i += 1) {
			if (block.model[i] !== block.prod[i]) {
				failures.push(`COMPARE: ${label} row ${i} mismatch: model [${block.model[i]}] != prod [${block.prod[i]}]`)
			}
		}
	}

	// Evidence: every prod step must carry an independently positive evidence
	// class bound to the exact step; UNOBSERVABLE_AT_SEAM is rejected.
	const ev = block.prodEvidence
	if (!Array.isArray(ev)) {
		failures.push(`SCHEMA: ${label} prodEvidence is not an array`)
	} else {
		if (ev.length !== expectedSteps.length) {
			failures.push(`SCHEMA: ${label} prodEvidence count ${ev.length} != expected ${expectedSteps.length}`)
		}
		for (let i = 0; i < ev.length; i += 1) {
			const item = ev[i]!
			if (typeof item !== "object" || item === null || typeof item.step !== "string" || typeof item.evidence !== "string") {
				failures.push(`SCHEMA: ${label} prodEvidence[${i}] malformed`)
				continue
			}
			if (item.step !== expectedSteps[i]) {
				failures.push(`ROSTER: ${label} prodEvidence[${i}] step ${item.step} != expected ${expectedSteps[i]}`)
			}
			if (item.evidence !== "INDEPENDENT_POSITIVE") {
				failures.push(`EVIDENCE: ${label} step ${item.step} settlement evidence ${item.evidence} is not independently positive`)
			}
		}
	}

	// A settlement count that increases MUST be backed by positive evidence.
	for (let i = 1; i < prodParsed.length; i += 1) {
		const prev = prodParsed[i - 1]!
		const cur = prodParsed[i]!
		if (cur.settlements > prev.settlements) {
			const evidenceItem = Array.isArray(ev) ? ev.find((e) => e && e.step === cur.step) : undefined
			if (!evidenceItem || evidenceItem.evidence !== "INDEPENDENT_POSITIVE") {
				failures.push(`EVIDENCE: ${label} step ${cur.step} admitted a settlement increase without positive evidence`)
			}
		}
	}

	failures.push(...protocolFailures)
	return { failures, modelRows: modelParsed, prodRows: prodParsed }
}


