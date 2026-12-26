/**
 * ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01
 * STRICT FAIL-CLOSED EXECUTABLE COMPARATOR (qualification-only).
 *
 * Compares the FRESH COMPILED Dafny oracle rows (model-derived expected) against
 * the REAL-SEAM witness rows (actually observed) field by field.
 *
 * FAILS CLOSED on: duplicate row id before insertion, duplicate key inside a
 * row, missing/extra row, wrong row ORDER, missing/extra field, type
 * violation, enum violation, numeric below its allowed floor, malformed line,
 * and any differing semantic value. No expected constant is ever copied into an
 * observed field: the comparator only READS both raw sides.
 *
 * Usage: bun opd01c9c2c6.correspondence-comparator.ts <expected.raw> <observed.raw>
 */
import { readFileSync } from "node:fs"

/** The independent, complete, ORDERED required roster (frozen after source
 * mapping, before any final run). Derived from the ACT contract, NOT from the
 * oracle output. */
export const REQUIRED_ROSTER: readonly string[] = [
	"P_PLUS_00_A_BOUND",
	"P_PLUS_01_APPROVAL_PENDING",
	"P_PLUS_02_DECISION_CONSUMED",
	"P_PLUS_03_EXECUTOR_CONTINUATION",
	"P_PLUS_04_TERMINAL_SETTLED",
	"P_MINUS_00_A_BOUND",
	"P_MINUS_01_APPROVAL_PENDING",
	"P_MINUS_02_DECISION_CONSUMED",
	"P_MINUS_03_EXECUTOR_CONTINUATION",
	"P_MINUS_04_TERMINAL_SETTLED",
]

/** Per-trace roster slices (5 rows each). */
export const TRACES: Readonly<Record<string, readonly string[]>> = {
	P_PLUS: REQUIRED_ROSTER.slice(0, 5),
	P_MINUS: REQUIRED_ROSTER.slice(5, 10),
}

export type FieldType = "bool" | "nat" | "enum" | "csv" | "string"

export interface FieldSpec {
	name: string
	type: FieldType
	/** minimum allowed numeric value (a "zero" where non-zero is required) */
	min?: number
	enums?: readonly string[]
	/** closed vocabulary for csv / string columns when applicable */
	vocab?: readonly string[]
}

/** THE TYPED SCHEMA, in the FROZEN field order. */
export const SCHEMA: readonly FieldSpec[] = [
	{ name: "ownerBound", type: "bool" },
	{ name: "ownerOcc", type: "nat", min: 1 },
	{ name: "pending", type: "bool" },
	{ name: "gen", type: "nat" },
	{ name: "dispBound", type: "bool" },
	{ name: "dispOcc", type: "nat" },
	{ name: "aSlot", type: "nat" },
	{ name: "match", type: "bool" },
	{ name: "slotState", type: "enum", enums: ["none", "pending"] },
	{ name: "dec", type: "enum", enums: ["none", "yes", "no"] },
	{ name: "adm", type: "nat" },
	{ name: "phase", type: "string" },
	{ name: "writer", type: "string" },
	{ name: "wb", type: "nat", min: 1 },
	{ name: "wlog", type: "csv" },
	{ name: "eff", type: "nat" },
]

export const FIELD_NAMES: readonly string[] = SCHEMA.map((f) => f.name)

export interface Problem {
	kind: string
	detail: string
}

export type RowMap = Map<string, Map<string, string>>

/**
 * Parse raw `ID|k=v|...` lines into an ordered RowMap, FAILING CLOSED on every
 * structural violation. Duplicate row ids are rejected BEFORE insertion.
 */
export function parseRows(raw: string, problems: Problem[]): { order: string[]; rows: RowMap } {
	const rows: RowMap = new Map()
	const order: string[] = []
	const lines = raw
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 0)
	for (const line of lines) {
		const parts = line.split("|")
		if (parts.length < 2) {
			problems.push({ kind: "malformed_no_fields", detail: line })
			continue
		}
		const id = parts[0]!.trim()
		if (id.length === 0) {
			problems.push({ kind: "malformed_empty_id", detail: line })
			continue
		}
		if (rows.has(id)) {
			// FAIL CLOSED before insertion: a duplicate row id is never merged.
			problems.push({ kind: "duplicate_row_id", detail: id })
			continue
		}
		const fields = new Map<string, string>()
		let bad = false
		for (const part of parts.slice(1)) {
			const eq = part.indexOf("=")
			if (eq < 0) {
				problems.push({ kind: "malformed_field", detail: `${id}:${part}` })
				bad = true
				continue
			}
			const key = part.slice(0, eq).trim()
			const value = part.slice(eq + 1).trim()
			if (fields.has(key)) {
				problems.push({ kind: "duplicate_field_key", detail: `${id}:${key}` })
				bad = true
				continue
			}
			if (!FIELD_NAMES.includes(key)) {
				problems.push({ kind: "unknown_field", detail: `${id}:${key}` })
				bad = true
				continue
			}
			fields.set(key, value)
		}
		if (bad) continue
		rows.set(id, fields)
		order.push(id)
	}
	return { order, rows }
}

/** Validate every field of every parsed row against the typed schema. */
export function validateRows(rows: RowMap, problems: Problem[]): void {
	for (const [id, fields] of rows) {
		for (const spec of SCHEMA) {
			if (!fields.has(spec.name)) {
				problems.push({ kind: "missing_field", detail: `${id}:${spec.name}` })
				continue
			}
			const value = fields.get(spec.name)!
			switch (spec.type) {
				case "bool":
					if (value !== "true" && value !== "false") {
						problems.push({ kind: "type_bool", detail: `${id}:${spec.name}=${value}` })
					}
					break
				case "nat": {
					if (!/^\d+$/.test(value)) {
						problems.push({ kind: "type_nat", detail: `${id}:${spec.name}=${value}` })
						break
					}
					const n = Number(value)
					if (spec.min !== undefined && n < spec.min) {
						problems.push({
							kind: "numeric_below_floor",
							detail: `${id}:${spec.name}=${value} < ${spec.min}`,
						})
					}
					break
				}
				case "enum":
					if (!(spec.enums ?? []).includes(value)) {
						problems.push({ kind: "enum_violation", detail: `${id}:${spec.name}=${value}` })
					}
					break
				case "csv":
					if (value !== "none") {
						for (const item of value.split(",")) {
							if (item.length === 0) {
								problems.push({ kind: "malformed_csv", detail: `${id}:${spec.name}=${value}` })
							}
						}
					}
					break
				case "string":
					if (value.length === 0) {
						problems.push({ kind: "empty_string", detail: `${id}:${spec.name}` })
					}
					break
			}
		}
	}
}

export interface Mismatch {
	row: string
	field: string
	expected: string
	observed: string
}

export interface CompareResult {
	requiredRows: number
	executedRows: number
	comparedFields: number
	passedFields: number
	problems: Problem[]
	mismatches: Mismatch[]
	ok: boolean
}

/**
 * The strict comparison. `expectedRaw` is ONLY ever the compiled-oracle output;
 * `observedRaw` is ONLY ever the real-seam witness output. This function reads
 * both and never writes into either.
 */
export function compare(expectedRaw: string, observedRaw: string): CompareResult {
	const problems: Problem[] = []
	const exp = parseRows(expectedRaw, problems)
	const obs = parseRows(observedRaw, problems)
	validateRows(exp.rows, problems)
	validateRows(obs.rows, problems)

	// Roster completeness.
	for (const id of REQUIRED_ROSTER) {
		if (!exp.rows.has(id)) problems.push({ kind: "missing_expected_row", detail: id })
		if (!obs.rows.has(id)) problems.push({ kind: "missing_observed_row", detail: id })
	}
	// No extra rows on either side.
	for (const id of exp.order) {
		if (!REQUIRED_ROSTER.includes(id)) problems.push({ kind: "extra_expected_row", detail: id })
	}
	for (const id of obs.order) {
		if (!REQUIRED_ROSTER.includes(id)) problems.push({ kind: "extra_observed_row", detail: id })
	}
	// Exact ORDER (each side's roster-restricted order must equal the roster).
	const expOrder = exp.order.filter((id) => REQUIRED_ROSTER.includes(id))
	const obsOrder = obs.order.filter((id) => REQUIRED_ROSTER.includes(id))
	if (expOrder.join(",") !== REQUIRED_ROSTER.join(",")) {
		problems.push({ kind: "expected_row_order", detail: expOrder.join(",") })
	}
	if (obsOrder.join(",") !== REQUIRED_ROSTER.join(",")) {
		problems.push({ kind: "observed_row_order", detail: obsOrder.join(",") })
	}

	// Field-by-field semantic comparison over the full roster.
	const mismatches: Mismatch[] = []
	let comparedFields = 0
	let passedFields = 0
	let executedRows = 0
	const perTrace: Record<
		string,
		{ requiredRows: number; executedRows: number; comparedFields: number; passedFields: number; mismatches: number }
	> = {}
	for (const trace of Object.keys(TRACES)) {
		perTrace[trace] = {
			requiredRows: TRACES[trace]!.length,
			executedRows: 0,
			comparedFields: 0,
			passedFields: 0,
			mismatches: 0,
		}
	}
	const traceOf = (id: string): string => (TRACES.P_PLUS!.includes(id) ? "P_PLUS" : "P_MINUS")
	for (const id of REQUIRED_ROSTER) {
		const e = exp.rows.get(id)
		const o = obs.rows.get(id)
		if (!e || !o) continue
		executedRows += 1
		perTrace[traceOf(id)]!.executedRows += 1
		for (const spec of SCHEMA) {
			const ev = e.get(spec.name)
			const ov = o.get(spec.name)
			if (ev === undefined || ov === undefined) continue
			comparedFields += 1
			perTrace[traceOf(id)]!.comparedFields += 1
			if (ev === ov) {
				passedFields += 1
				perTrace[traceOf(id)]!.passedFields += 1
			} else {
				perTrace[traceOf(id)]!.mismatches += 1
				mismatches.push({ row: id, field: spec.name, expected: ev, observed: ov })
			}
		}
	}

	const ok = problems.length === 0 && mismatches.length === 0
	return {
		requiredRows: REQUIRED_ROSTER.length,
		executedRows,
		comparedFields,
		passedFields,
		problems,
		mismatches,
		perTrace,
		ok,
	}
}

/** Extract the raw `ID|k=v|...` rows from a witness stdout transcript. */
export function extractObservedRows(transcript: string): string {
	const lines = transcript.split(/\r?\n/)
	const out: string[] = []
	let inside = false
	for (const line of lines) {
		const t = line.trim()
		if (t === "OPD01C9C2C6_OBSERVED_ROWS_BEGIN") {
			inside = true
			continue
		}
		if (t === "OPD01C9C2C6_OBSERVED_ROWS_END") {
			inside = false
			continue
		}
		if (inside && t.length > 0) out.push(t)
	}
	return out.join("\n")
}

// ---------------------------------------------------------------------------
// FAIL-CLOSED MAIN
// ---------------------------------------------------------------------------
if (process.argv[1]?.endsWith("opd01c9c2c6.correspondence-comparator.ts")) {
	const [, , expectedPath, observedPath] = process.argv
	if (!expectedPath || !observedPath) {
		console.log("C6_COMPARATOR|status=REFUSED|reason=missing_arguments")
		process.exit(2)
	}
	const expectedRaw = readFileSync(expectedPath, "utf8")
	const observedRaw = extractObservedRows(readFileSync(observedPath, "utf8"))
	const r = compare(expectedRaw, observedRaw)
	console.log(`C6_COMPARATOR|requiredRows=${r.requiredRows}|executedRows=${r.executedRows}`)
	console.log(`C6_COMPARATOR|comparedFields=${r.comparedFields}|passedFields=${r.passedFields}`)
	console.log(`C6_COMPARATOR|perTrace=${JSON.stringify(r.perTrace)}`)
	console.log(`C6_COMPARATOR|problems=${JSON.stringify(r.problems)}`)
	console.log(`C6_COMPARATOR|mismatches=${JSON.stringify(r.mismatches)}`)
	console.log(`C6_COMPARATOR|status=${r.ok ? "GREEN" : "RED"}`)
	process.exit(r.ok ? 0 : 1)
}
