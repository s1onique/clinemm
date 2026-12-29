/**
 * ACT-CLINEMM-ALM-01-C3 (W2) — STRICT EXECUTABLE CORRESPONDENCE COMPARATOR
 * over the FROZEN C2 correspondence manifest.
 *
 * Compares three independently produced sources:
 *   E : the freshly compiled Dafny oracle rows (compiled predictions)
 *   T : the raw tagged emissions of the real-seam capture child (runtime only)
 *   V : the predeclared relation checks over the observed runtime projections
 *
 * The frozen C2 manifest (roster, tags, control causes, guard-necessity
 * ablation) is READ-ONLY here and is bound by digest. The operative meaning of
 * each predicate and the runtime row schema come from the C3 interpretation
 * sidecar, which is itself bound to the manifest digest. No expected value is
 * ever derived from an observation and no oracle value is fed back into the
 * runtime projection. Every failure names ONE predeclared cause.
 *
 * Usage:
 *   bun alm01c2.correspondence.ts --oracle <rows.txt> --capture <stdout.txt> \
 *       --manifest <manifest.json> --interpretation <sidecar.json> \
 *       --subject-commit <sha> --subject-tree <sha> --child-exit <n> \
 *       [--disable <guardId>] [--out <receipt.json>]
 */
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

type Json = string | number | boolean | null | Json[] | { [k: string]: Json }

export class Rejection extends Error {
	constructor(
		public readonly cause: string,
		detail: string,
	) {
		super(`${cause}: ${detail}`)
	}
}

/* ------------------------------------------------------------ strict JSON -------------- */

/** Strict JSON decode that refuses duplicate object keys (JSON.parse cannot). */
export function findDuplicateKey(text: string): string | undefined {
	const stack: Array<{ obj: boolean; keys: Set<string> }> = []
	let expectKey = false
	let i = 0
	while (i < text.length) {
		const c = text[i]
		if (c === '"') {
			let j = i + 1
			let s = ""
			while (j < text.length) {
				if (text[j] === "\\") {
					s += text[j] + text[j + 1]
					j += 2
					continue
				}
				if (text[j] === '"') break
				s += text[j]
				j += 1
			}
			const top = stack[stack.length - 1]
			if (top?.obj && expectKey) {
				if (top.keys.has(s)) return s
				top.keys.add(s)
				expectKey = false
			}
			i = j + 1
			continue
		}
		if (c === "{") {
			stack.push({ obj: true, keys: new Set() })
			expectKey = true
			i += 1
			continue
		}
		if (c === "}") {
			stack.pop()
			expectKey = false
			i += 1
			continue
		}
		if (c === "[") {
			stack.push({ obj: false, keys: new Set() })
			i += 1
			continue
		}
		if (c === "]") {
			stack.pop()
			i += 1
			continue
		}
		if (c === ",") {
			const top = stack[stack.length - 1]
			if (top?.obj) expectKey = true
			i += 1
			continue
		}
		i += 1
	}
	return undefined
}

export function decodeJsonStrict(text: string): Json {
	const dup = findDuplicateKey(text)
	if (dup !== undefined) throw new Rejection("duplicate_json_key", `duplicate key ${dup}`)
	try {
		return JSON.parse(text) as Json
	} catch (error) {
		throw new Rejection("malformed_json", String(error))
	}
}

/* ------------------------------------------------------------ vocabulary --------------- */

export const E_FIELDS = [
	"previewAuthority",
	"confirmAdmitted",
	"learnAdmission",
	"learnStarts",
	"cleanupRequired",
] as const

export const INT_FIELDS = [
	"fixtureStarts",
	"ordinaryStarts",
	"prepareCalls",
	"prepareSucceeded",
	"cleanupCalled",
	"cardsPublished",
	"learnRecords",
	"entries",
] as const

export const NULLABLE_BOOL_FIELDS = ["finalGuardRefused", "mandatorySeatbelt", "deliveredStdout"] as const

export const ENTRY_FIELDS = ["entryIndex", "started", "deliveredStdout", "refusalSignal"] as const

const DECLARED = new Set<string>([
	...E_FIELDS,
	...INT_FIELDS,
	...NULLABLE_BOOL_FIELDS,
	"entryTraces",
	"provenance",
])

const E_CAUSE: Record<(typeof E_FIELDS)[number], string> = {
	previewAuthority: "e_preview_authority_drift",
	confirmAdmitted: "e_confirm_admitted_drift",
	learnAdmission: "e_learn_admission_drift",
	learnStarts: "e_learn_starts_drift",
	cleanupRequired: "e_cleanup_required_drift",
}

/** The two FINAL synchronous start-guard refusal signals. */
export const FINAL_GUARD_SIGNALS: ReadonlySet<string> = new Set<string>([
	"learn-receiving-refused: prepared capability is not the authorized capability",
	"learn-receiving-refused: consent or authority invalidated before start",
])

export interface EntryTrace {
	entryIndex: number
	started: boolean
	deliveredStdout: boolean
	refusalSignal: string | null
}

export interface Row {
	previewAuthority: boolean
	confirmAdmitted: boolean
	learnAdmission: boolean
	learnStarts: boolean
	cleanupRequired: boolean
	fixtureStarts: number
	ordinaryStarts: number
	prepareCalls: number
	prepareSucceeded: number
	cleanupCalled: number
	cardsPublished: number
	learnRecords: number
	entries: number
	finalGuardRefused: boolean | null
	mandatorySeatbelt: boolean | null
	deliveredStdout: boolean | null
	entryTraces: EntryTrace[]
	provenance: string
}

function requireInt(value: Json | undefined, where: string): number {
	if (typeof value !== "number" || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
		throw new Rejection("type_mismatch", `${where}: expected a non-negative finite integer`)
	}
	return value
}

function requireBool(value: Json | undefined, where: string): boolean {
	if (typeof value !== "boolean") throw new Rejection("type_mismatch", `${where}: expected boolean`)
	return value
}

function requireNullableBool(value: Json | undefined, where: string): boolean | null {
	if (value === null) return null
	if (typeof value !== "boolean") throw new Rejection("type_mismatch", `${where}: expected boolean|null`)
	return value
}

/** Strictly decode ONE real-seam observation row (declared fields only, no coercion). */
export function decodeRow(raw: Json, where: string): Row {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		throw new Rejection("type_mismatch", `${where}: row is not an object`)
	}
	const obj = raw as Record<string, Json>
	for (const key of Object.keys(obj)) {
		if (!DECLARED.has(key)) throw new Rejection("extra_field", `${where}: unexpected field ${key}`)
	}
	for (const key of DECLARED) {
		if (!(key in obj)) throw new Rejection("missing_field", `${where}: missing field ${key}`)
	}
	const tracesRaw = obj.entryTraces
	if (!Array.isArray(tracesRaw)) throw new Rejection("type_mismatch", `${where}.entryTraces: expected array`)
	const entryTraces: EntryTrace[] = tracesRaw.map((item, index) => {
		if (typeof item !== "object" || item === null || Array.isArray(item)) {
			throw new Rejection("type_mismatch", `${where}.entryTraces[${index}]: not an object`)
		}
		const trace = item as Record<string, Json>
		for (const key of Object.keys(trace)) {
			if (!(ENTRY_FIELDS as readonly string[]).includes(key)) {
				throw new Rejection("extra_field", `${where}.entryTraces[${index}]: unexpected field ${key}`)
			}
		}
		for (const key of ENTRY_FIELDS) {
			if (!(key in trace)) {
				throw new Rejection("missing_field", `${where}.entryTraces[${index}]: missing field ${key}`)
			}
		}
		const refusal = trace.refusalSignal
		if (refusal !== null && typeof refusal !== "string") {
			throw new Rejection("type_mismatch", `${where}.entryTraces[${index}].refusalSignal: expected string|null`)
		}
		return {
			entryIndex: requireInt(trace.entryIndex, `${where}.entryTraces[${index}].entryIndex`),
			started: requireBool(trace.started, `${where}.entryTraces[${index}].started`),
			deliveredStdout: requireBool(trace.deliveredStdout, `${where}.entryTraces[${index}].deliveredStdout`),
			refusalSignal: refusal as string | null,
		}
	})
	const provenance = obj.provenance
	if (typeof provenance !== "string" || provenance.length === 0) {
		throw new Rejection("type_mismatch", `${where}.provenance: expected non-empty string`)
	}
	return {
		previewAuthority: requireBool(obj.previewAuthority, `${where}.previewAuthority`),
		confirmAdmitted: requireBool(obj.confirmAdmitted, `${where}.confirmAdmitted`),
		learnAdmission: requireBool(obj.learnAdmission, `${where}.learnAdmission`),
		learnStarts: requireBool(obj.learnStarts, `${where}.learnStarts`),
		cleanupRequired: requireBool(obj.cleanupRequired, `${where}.cleanupRequired`),
		fixtureStarts: requireInt(obj.fixtureStarts, `${where}.fixtureStarts`),
		ordinaryStarts: requireInt(obj.ordinaryStarts, `${where}.ordinaryStarts`),
		prepareCalls: requireInt(obj.prepareCalls, `${where}.prepareCalls`),
		prepareSucceeded: requireInt(obj.prepareSucceeded, `${where}.prepareSucceeded`),
		cleanupCalled: requireInt(obj.cleanupCalled, `${where}.cleanupCalled`),
		cardsPublished: requireInt(obj.cardsPublished, `${where}.cardsPublished`),
		learnRecords: requireInt(obj.learnRecords, `${where}.learnRecords`),
		entries: requireInt(obj.entries, `${where}.entries`),
		finalGuardRefused: requireNullableBool(obj.finalGuardRefused, `${where}.finalGuardRefused`),
		mandatorySeatbelt: requireNullableBool(obj.mandatorySeatbelt, `${where}.mandatorySeatbelt`),
		deliveredStdout: requireNullableBool(obj.deliveredStdout, `${where}.deliveredStdout`),
		entryTraces,
		provenance,
	}
}

/* ------------------------------------------------------------ frozen manifest ---------- */

export interface ManifestEntry {
	key: string
	oracleRow: string
	observed: string
}

export interface Manifest {
	eRoster: ManifestEntry[]
	vRelations: Array<{ id: string; rule: string }>
	tConstraints: Array<{ id: string; rule: string }>
	controlCauses: string[]
	guardNecessityAblation: { disabledGuard: string; control: string }
	fieldMeanings: Record<string, string>
}

export interface Interpretation {
	boundManifest: { path: string; sha256: string }
	additionalControls: Array<{ id: string; expectedCause: string }>
	guardNecessityAblation: { disabledGuard: string; control: string }
}

export interface OracleRow {
	prefix: string
	key: string
	fields: Record<string, string>
}

/** Decode the freshly compiled Dafny oracle rows (strict prefix|key|k=v roster). */
export function decodeOracle(text: string): Map<string, OracleRow> {
	const rows = new Map<string, OracleRow>()
	for (const line of text.split("\n")) {
		if (line.trim().length === 0) continue
		if (!line.startsWith("ALM01C2_ROW|")) {
			throw new Rejection("oracle_malformed", `unexpected oracle line: ${line.slice(0, 40)}`)
		}
		const parts = line.split("|")
		const prefix = parts[0] as string
		const key = parts[1] ?? ""
		if (key.length === 0) throw new Rejection("oracle_malformed", `row without key: ${line}`)
		const fields: Record<string, string> = {}
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=")
			if (eq <= 0) throw new Rejection("oracle_malformed", `bad field ${part}`)
			const name = part.slice(0, eq)
			if (name in fields) throw new Rejection("oracle_malformed", `duplicate field ${name}`)
			fields[name] = part.slice(eq + 1)
		}
		if (rows.has(key)) throw new Rejection("oracle_malformed", `duplicate oracle key ${key}`)
		rows.set(key, { prefix, key, fields })
	}
	return rows
}

export interface Capture {
	rows: Map<string, Row>
	rawLines: string[]
}

const TAG_RE = /^\[alm01c2-w3-([a-z0-9-]+)\] (.*)$/

/** Decode the raw tagged emissions of the real-seam capture child. */
export function decodeCapture(stdout: string): Capture {
	const rows = new Map<string, Row>()
	const rawLines: string[] = []
	for (const line of stdout.split("\n")) {
		const match = TAG_RE.exec(line.trim())
		if (!match) continue
		const tag = match[1] as string
		const text = match[2] as string
		if (rows.has(tag)) throw new Rejection("duplicate_occurrence", `duplicate tag ${tag}`)
		rows.set(tag, decodeRow(decodeJsonStrict(text), `row:${tag}`))
		rawLines.push(line.trim())
	}
	return { rows, rawLines }
}

export interface Subject {
	commit: string
	tree: string
}

export function checkSubject(actual: Subject, declared: Subject): void {
	if (actual.commit !== declared.commit || actual.tree !== declared.tree) {
		throw new Rejection(
			"foreign_subject",
			`actual ${actual.commit.slice(0, 12)}/${actual.tree.slice(0, 12)} declared ${declared.commit.slice(0, 12)}/${declared.tree.slice(0, 12)}`,
		)
	}
}

export interface Result {
	ok: boolean
	e: { keys: number; comparisons: number; matched: number; mismatches: Array<Record<string, string>> }
	v: Array<{ id: string; applicable: number; checked: boolean }>
	t: string[]
	checked: string[]
}

/* ------------------------------------------------------------ E family ---------------- */

function oracleBool(oracle: OracleRow, field: string, key: string): boolean {
	const raw = oracle.fields[field]
	if (raw === "true") return true
	if (raw === "false") return false
	throw new Rejection("oracle_malformed", `${key}: field ${field} is not a boolean (${String(raw)})`)
}

/**
 * E family: compiled oracle prediction == independently observed real-seam fact.
 * ALL 105 comparisons (21 keys x 5 declared booleans) are evaluated and every
 * mismatch is reported; the first mismatch (in roster order) names the cause.
 */
export function checkE(
	oracle: Map<string, OracleRow>,
	capture: Capture,
	manifest: Manifest,
	res: Result,
): void {
	const entryByTag = new Map(manifest.eRoster.map((entry) => [entry.observed, entry]))
	for (const tag of capture.rows.keys()) {
		if (!entryByTag.has(tag)) throw new Rejection("unexpected_tag", `capture carries an undeclared tag ${tag}`)
	}
	for (const entry of manifest.eRoster) {
		const oracleRow = oracle.get(entry.oracleRow)
		if (oracleRow === undefined) throw new Rejection("missing_field", `oracle row ${entry.oracleRow} absent`)
		const row = capture.rows.get(entry.observed)
		if (row === undefined) throw new Rejection("partial_emission", `capture is missing the frozen tag ${entry.observed}`)
		for (const field of E_FIELDS) {
			const predicted = oracleBool(oracleRow, field, entry.oracleRow)
			const observed = row[field]
			res.e.comparisons += 1
			if (predicted === observed) {
				res.e.matched += 1
				continue
			}
			res.e.mismatches.push({
				key: entry.key,
				field,
				oracle: String(predicted),
				observed: String(observed),
				cause: E_CAUSE[field],
			})
		}
		res.e.keys += 1
	}
	if (res.e.mismatches.length > 0) {
		const first = res.e.mismatches[0] as Record<string, string>
		throw new Rejection(
			first.cause as string,
			`${first.key}.${first.field}: oracle=${first.oracle} observed=${first.observed} (${res.e.mismatches.length} mismatch(es) of ${res.e.comparisons})`,
		)
	}
	if (res.e.keys !== manifest.eRoster.length || res.e.comparisons !== manifest.eRoster.length * E_FIELDS.length) {
		throw new Rejection("roster_incomplete", `keys=${res.e.keys} comparisons=${res.e.comparisons}`)
	}
}

/* ------------------------------------------------------------ V family ---------------- */

function rowsOf(capture: Capture): Array<{ tag: string; row: Row }> {
	return [...capture.rows.entries()].map(([tag, row]) => ({ tag, row }))
}

/**
 * V family: the predeclared relations, evaluated PER ENTRY first and then
 * reconciled with the aggregate E row and the raw counters.
 */
export function checkV(capture: Capture, res: Result, disabled: Set<string>): void {
	const rows = rowsOf(capture)

	if (!disabled.has("V1")) {
		let applicable = 0
		for (const { tag, row } of rows) {
			const startedEntries = row.entryTraces.filter((trace) => trace.started)
			if (!row.learnStarts && startedEntries.length === 0) continue
			applicable += 1
			// Per entry: an entry that STARTED cannot carry a refusal signal.
			for (const trace of startedEntries) {
				if (trace.refusalSignal !== null) {
					throw new Rejection(
						"v1_final_guard",
						`${tag} entry ${trace.entryIndex} started although the receiving seam refused it (${trace.refusalSignal})`,
					)
				}
			}
			// A Learn start requires the mandatory containment obligation.
			if (row.learnStarts && row.mandatorySeatbelt !== true) {
				throw new Rejection("v1_final_guard", `${tag}: Learn start without the mandatory containment obligation`)
			}
		}
		res.v.push({ id: "V1", applicable, checked: true })
	}

	if (!disabled.has("V2")) {
		let applicable = 0
		for (const { tag, row } of rows) {
			applicable += 1
			if (row.fixtureStarts > row.entries) {
				throw new Rejection("v2_at_most_once", `${tag}: fixtureStarts=${row.fixtureStarts} > entries=${row.entries}`)
			}
			if (row.entries === 1 && row.fixtureStarts > 1) {
				throw new Rejection("v2_at_most_once", `${tag}: single-entry row with fixtureStarts=${row.fixtureStarts}`)
			}
			const startedEntries = row.entryTraces.filter((trace) => trace.started).length
			if (startedEntries > row.entries) {
				throw new Rejection("v2_at_most_once", `${tag}: ${startedEntries} started entries for ${row.entries} entries`)
			}
		}
		res.v.push({ id: "V2", applicable, checked: true })
	}

	if (!disabled.has("V3")) {
		let applicable = 0
		for (const { tag, row } of rows) {
			// Per entry: an entry carrying a refusal signal did not start.
			for (const trace of row.entryTraces) {
				if (trace.refusalSignal !== null && trace.started) {
					throw new Rejection(
						"v3_start_after_refusal",
						`${tag} entry ${trace.entryIndex} started after refusal (${trace.refusalSignal})`,
					)
				}
			}
			if (row.learnAdmission && !row.learnStarts) {
				applicable += 1
				if (row.fixtureStarts !== 0) {
					throw new Rejection(
						"v3_start_after_refusal",
						`${tag}: Learn admission without a Learn start but fixtureStarts=${row.fixtureStarts}`,
					)
				}
			}
		}
		res.v.push({ id: "V3", applicable, checked: true })
	}

	if (!disabled.has("V4")) {
		let applicable = 0
		for (const { tag, row } of rows) {
			// The resource obligation is evaluated on the ACTUALLY PREPARED
			// resource (prepareSucceeded), never on a mere prepare attempt.
			if (!(row.learnAdmission && row.prepareSucceeded >= 1 && !row.learnStarts)) continue
			applicable += 1
			if (row.cleanupCalled < 1 || row.fixtureStarts !== 0) {
				throw new Rejection(
					"v4_cleanup_missing",
					`${tag}: refused Learn entry with ${row.prepareSucceeded} prepared resource(s) has cleanupCalled=${row.cleanupCalled} fixtureStarts=${row.fixtureStarts}`,
				)
			}
		}
		res.v.push({ id: "V4", applicable, checked: true })
	}
}

/* ------------------------------------------------------------ T family ---------------- */

/** T family: runtime-only typed / provenance measurements at their real seam. */
export function checkT(capture: Capture, res: Result): void {
	const rowOf = (tag: string): Row => {
		const row = capture.rows.get(tag)
		if (row === undefined) throw new Rejection("partial_emission", `capture is missing the tag ${tag}`)
		return row
	}
	// T1: declared types, provenance consistency and honest occurrence evidence.
	for (const { tag, row } of rowsOf(capture)) {
		const finalGuardSignals = row.entryTraces.filter(
			(trace) => trace.refusalSignal !== null && FINAL_GUARD_SIGNALS.has(trace.refusalSignal),
		)
		const expectedRefused = finalGuardSignals.length > 0
		if (row.finalGuardRefused === null) {
			if (row.deliveredStdout !== null) {
				throw new Rejection(
					"type_mismatch",
					`${tag}: finalGuardRefused is null although the row executed (deliveredStdout=${String(row.deliveredStdout)})`,
				)
			}
		} else if (row.finalGuardRefused !== expectedRefused) {
			throw new Rejection(
				"type_mismatch",
				`${tag}: finalGuardRefused=${row.finalGuardRefused} disagrees with the observed per-entry refusal signals (${expectedRefused})`,
			)
		}
		for (const trace of row.entryTraces) {
			if (trace.deliveredStdout && !trace.started) {
				throw new Rejection(
					"type_mismatch",
					`${tag}: entry ${trace.entryIndex} delivered the fixture fact without starting`,
				)
			}
		}
		// Entry identity: every trace names a REAL entry of this occurrence, the
		// identities are distinct and the traces cover exactly the declared entries.
		const indices = new Set<number>()
		for (const trace of row.entryTraces) {
			if (trace.entryIndex >= row.entries || indices.has(trace.entryIndex)) {
				throw new Rejection(
					"entry_identity_foreign",
					`${tag}: entry index ${trace.entryIndex} is not a distinct entry of ${row.entries}`,
				)
			}
			indices.add(trace.entryIndex)
		}
		if (indices.size !== row.entries) {
			throw new Rejection(
				"entry_identity_foreign",
				`${tag}: ${indices.size} attributed entries for a row declaring ${row.entries}`,
			)
		}
		// No fabricated execution: a row that started no fixture process cannot
		// report a delivered fixture fact, and a row that started one cannot deny it.
		if (row.learnStarts || row.ordinaryStarts > 0) {
			if (row.deliveredStdout !== true) {
				throw new Rejection("type_mismatch", `${tag}: a fixture start occurred without a delivered fixture fact`)
			}
		} else if (row.deliveredStdout === true) {
			throw new Rejection("type_mismatch", `${tag}: delivered fixture fact with zero fixture starts`)
		}
	}
	res.t.push("T1")

	// T2: every row is an emission of the real-seam capture child (one per frozen tag).
	const seen = new Set<string>()
	for (const { tag } of rowsOf(capture)) {
		if (seen.has(tag)) throw new Rejection("duplicate_occurrence", `duplicate emission ${tag}`)
		seen.add(tag)
	}
	res.t.push("T2")

	// T3: E2 paired-arm card and start measurements (runtime only).
	const enforce = rowOf("e2-enforce")
	const learn = rowOf("e2-learn")
	if (enforce.cardsPublished !== 1 || enforce.fixtureStarts !== 1) {
		throw new Rejection(
			"t3_measurement",
			`e2-enforce cardsPublished=${enforce.cardsPublished} fixtureStarts=${enforce.fixtureStarts}`,
		)
	}
	if (learn.cardsPublished !== 0 || learn.fixtureStarts !== 1) {
		throw new Rejection(
			"t3_measurement",
			`e2-learn cardsPublished=${learn.cardsPublished} fixtureStarts=${learn.fixtureStarts}`,
		)
	}
	res.t.push("T3")

	// T4: E1 objective delivery and single prepare/start.
	const e1 = rowOf("e1")
	if (e1.deliveredStdout !== true || e1.fixtureStarts !== 1 || e1.prepareCalls !== 1) {
		throw new Rejection(
			"t4_measurement",
			`e1 deliveredStdout=${String(e1.deliveredStdout)} fixtureStarts=${e1.fixtureStarts} prepareCalls=${e1.prepareCalls}`,
		)
	}
	res.t.push("T4")
}

/* ------------------------------------------------------------ comparison -------------- */

export interface VOutcome {
	id: string
	applicable: number | null
	cause: string | null
	detail: string | null
}

export interface FamilyOutcome {
	childExit: string | null
	decode: string | null
	e: {
		keys: number
		comparisons: number
		matched: number
		mismatches: Array<Record<string, string>>
		cause: string | null
		detail: string | null
	}
	v: VOutcome[]
	t: { checks: string[]; cause: string | null; detail: string | null }
	firstCause: string | null
	firstDetail: string | null
	causes: string[]
}

const V_IDS = ["V1", "V2", "V3", "V4"] as const

function causeOf(error: unknown): { cause: string; detail: string } {
	if (error instanceof Rejection) return { cause: error.cause, detail: error.message }
	throw error
}

function emptyResult(e: Result["e"]): Result {
	return { ok: false, e, v: [], t: [], checked: [] }
}

/**
 * Evaluate EVERY family independently so that a mismatch in an earlier family
 * never hides the outcome of a later one (a control is attributed to the RULE
 * that detected it, not merely to the first rule evaluated). The overall
 * verdict stays the FIRST cause in the declared order — child exit, decode, E,
 * V1..V4, T — so nothing here weakens a guard: `firstCause !== null` is a
 * rejection and every rule is still evaluated under it.
 */
export function assess(
	oracleText: string,
	captureText: string,
	manifest: Manifest,
	opts: { childExit: number; disabled?: Set<string> },
): FamilyOutcome {
	const disabled = opts.disabled ?? new Set<string>()
	const outcome: FamilyOutcome = {
		childExit: opts.childExit === 0 ? null : "child_nonzero",
		decode: null,
		e: { keys: 0, comparisons: 0, matched: 0, mismatches: [], cause: null, detail: null },
		v: [],
		t: { checks: [], cause: null, detail: null },
		firstCause: null,
		firstDetail: null,
		causes: [],
	}
	const note = (cause: string | null, detail: string | null): void => {
		if (cause === null) return
		outcome.causes.push(cause)
		if (outcome.firstCause === null) {
			outcome.firstCause = cause
			outcome.firstDetail = detail
		}
	}
	note(outcome.childExit, outcome.childExit === null ? null : `capture child exit=${opts.childExit}`)

	let oracle: Map<string, OracleRow> | undefined
	let capture: Capture | undefined
	try {
		oracle = decodeOracle(oracleText)
		capture = decodeCapture(captureText)
	} catch (error) {
		const { cause, detail } = causeOf(error)
		outcome.decode = cause
		note(cause, detail)
	}
	if (oracle !== undefined && capture !== undefined) {
		try {
			checkE(oracle, capture, manifest, emptyResult(outcome.e))
		} catch (error) {
			const { cause, detail } = causeOf(error)
			outcome.e.cause = cause
			outcome.e.detail = detail
			note(cause, detail)
		}
		for (const id of V_IDS) {
			const vOutcome: VOutcome = { id, applicable: null, cause: null, detail: null }
			if (!disabled.has(id)) {
				// Isolate ONE relation: disable the other three.
				const isolated = new Set<string>(V_IDS.filter((other) => other !== id))
				const res = emptyResult({ keys: 0, comparisons: 0, matched: 0, mismatches: [] })
				try {
					checkV(capture, res, isolated)
					vOutcome.applicable = res.v[0]?.applicable ?? 0
				} catch (error) {
					const { cause, detail } = causeOf(error)
					vOutcome.cause = cause
					vOutcome.detail = detail
					note(cause, detail)
				}
			}
			outcome.v.push(vOutcome)
		}
		try {
			const res = emptyResult({ keys: 0, comparisons: 0, matched: 0, mismatches: [] })
			checkT(capture, res)
			outcome.t.checks = [...res.t]
		} catch (error) {
			const { cause, detail } = causeOf(error)
			outcome.t.cause = cause
			outcome.t.detail = detail
			note(cause, detail)
		}
	}
	return outcome
}

export function compare(
	oracleText: string,
	captureText: string,
	manifest: Manifest,
	opts: { childExit: number; disabled?: Set<string> },
): Result {
	const outcome = assess(oracleText, captureText, manifest, opts)
	if (outcome.firstCause !== null) {
		throw new Rejection(outcome.firstCause, outcome.firstDetail ?? "")
	}
	const v = outcome.v.filter((entry) => entry.applicable !== null)
	return {
		ok: true,
		e: {
			keys: outcome.e.keys,
			comparisons: outcome.e.comparisons,
			matched: outcome.e.matched,
			mismatches: [],
		},
		v: v.map((entry) => ({ id: entry.id, applicable: entry.applicable ?? 0, checked: true })),
		t: outcome.t.checks,
		checked: [...v.map((entry) => entry.id), ...outcome.t.checks],
	}
}

/* ------------------------------------------------------------ inputs ------------------ */

function isRecord(value: Json | undefined): value is Record<string, Json> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function requireString(value: Json | undefined, where: string): string {
	if (typeof value !== "string" || value.length === 0) {
		throw new Rejection("type_mismatch", `${where}: expected non-empty string`)
	}
	return value
}

export function parseManifest(text: string): Manifest {
	const raw = decodeJsonStrict(text)
	if (!isRecord(raw)) throw new Rejection("type_mismatch", "manifest: expected an object")
	const roster = raw.eRoster
	if (!Array.isArray(roster) || roster.length !== 21) {
		throw new Rejection("roster_incomplete", `manifest eRoster is not the frozen 21 entries`)
	}
	const eRoster: ManifestEntry[] = roster.map((item, index) => {
		if (!isRecord(item)) throw new Rejection("type_mismatch", `manifest.eRoster[${index}]: not an object`)
		return {
			key: requireString(item.key, `manifest.eRoster[${index}].key`),
			oracleRow: requireString(item.oracleRow, `manifest.eRoster[${index}].oracleRow`),
			observed: requireString(item.observed, `manifest.eRoster[${index}].observed`),
		}
	})
	const vRelations = (raw.vRelations as Json[] | undefined) ?? []
	const tConstraints = (raw.tConstraints as Json[] | undefined) ?? []
	const controlCauses = (raw.controlCauses as Json[] | undefined) ?? []
	const guard = raw.guardNecessityAblation
	if (!isRecord(guard)) throw new Rejection("type_mismatch", "manifest.guardNecessityAblation: not an object")
	const fieldMeaningsRaw = raw.fieldMeanings
	const fieldMeanings: Record<string, string> = {}
	if (isRecord(fieldMeaningsRaw)) {
		for (const [name, value] of Object.entries(fieldMeaningsRaw)) fieldMeanings[name] = String(value)
	} else {
		throw new Rejection("type_mismatch", "manifest.fieldMeanings: not an object")
	}
	return {
		eRoster,
		vRelations: vRelations.map((item) => ({
			id: requireString((item as Record<string, Json>).id, "manifest.vRelations.id"),
			rule: requireString((item as Record<string, Json>).rule, "manifest.vRelations.rule"),
		})),
		tConstraints: tConstraints.map((item) => ({
			id: requireString((item as Record<string, Json>).id, "manifest.tConstraints.id"),
			rule: requireString((item as Record<string, Json>).rule, "manifest.tConstraints.rule"),
		})),
		controlCauses: controlCauses.map((item) => String(item)),
		guardNecessityAblation: {
			disabledGuard: requireString(guard.disabledGuard, "manifest.guardNecessityAblation.disabledGuard"),
			control: requireString(guard.control, "manifest.guardNecessityAblation.control"),
		},
		fieldMeanings,
	}
}

export function parseInterpretation(text: string): Interpretation {
	const raw = decodeJsonStrict(text)
	if (!isRecord(raw)) throw new Rejection("type_mismatch", "interpretation: expected an object")
	const bound = raw.boundManifest
	if (!isRecord(bound)) throw new Rejection("type_mismatch", "interpretation.boundManifest: not an object")
	const guard = raw.guardNecessityAblation
	if (!isRecord(guard)) throw new Rejection("type_mismatch", "interpretation.guardNecessityAblation: not an object")
	const additionalRaw = raw.additionalControls
	const additionalControls: Array<{ id: string; expectedCause: string }> = Array.isArray(additionalRaw)
		? additionalRaw.map((item, index) => {
				if (!isRecord(item)) throw new Rejection("type_mismatch", `interpretation.additionalControls[${index}]`)
				return {
					id: requireString(item.id, `interpretation.additionalControls[${index}].id`),
					expectedCause: requireString(item.expectedCause, `interpretation.additionalControls[${index}].expectedCause`),
				}
			})
		: []
	return {
		boundManifest: {
			path: requireString(bound.path, "interpretation.boundManifest.path"),
			sha256: requireString(bound.sha256, "interpretation.boundManifest.sha256"),
		},
		additionalControls,
		guardNecessityAblation: {
			disabledGuard: requireString(guard.disabledGuard, "interpretation.guardNecessityAblation.disabledGuard"),
			control: requireString(guard.control, "interpretation.guardNecessityAblation.control"),
		},
	}
}

export function sha256Hex(text: string | Buffer): string {
	return createHash("sha256").update(text).digest("hex")
}

/* -------------------------------------------------------- mandatory controls ---------- */

export interface ControlOutcome {
	id: string
	expectedCause: string
	rejected: boolean
	cause: string | null
	/** Every cause detected by ANY family (and by admission) on this mutation. */
	causes?: string[]
	passed: boolean
	detail: string
}

export interface Line {
	tag: string
	obj: Record<string, Json>
	/** Raw JSON text of this row; present only while it is still the exact source text. */
	raw: string | null
}

export function captureLines(text: string): Line[] {
	const lines: Line[] = []
	for (const line of text.split("\n")) {
		const match = TAG_RE.exec(line.trim())
		if (!match) continue
		const tag = match[1] as string
		const raw = match[2] as string
		const parsed = decodeJsonStrict(raw)
		if (!isRecord(parsed)) throw new Rejection("type_mismatch", `row:${tag}: not an object`)
		lines.push({ tag, obj: parsed, raw })
	}
	return lines
}

export function renderLines(lines: Line[]): string {
	return `${lines.map((line) => `[alm01c2-w3-${line.tag}] ${line.raw ?? JSON.stringify(line.obj)}`).join("\n")}\n`
}

function lineOf(lines: Line[], tag: string): Line {
	const line = lines.find((candidate) => candidate.tag === tag)
	if (line === undefined) throw new Rejection("partial_emission", `control template lacks the row ${tag}`)
	return line
}

function invertBool(line: Line, field: string): void {
	const current = line.obj[field]
	if (typeof current !== "boolean") {
		throw new Rejection("type_mismatch", `control template ${line.tag}.${field} is not a boolean`)
	}
	line.obj[field] = !current
	line.raw = null
}

function setField(line: Line, field: string, value: Json): void {
	line.obj[field] = value
	line.raw = null
}

/**
 * Drive every predeclared control through the SAME normal admission+comparison
 * path on ACT-owned copies. The stored capture/oracle/manifest are never mutated.
 */
export function runControls(
	oracleText: string,
	captureText: string,
	manifest: Manifest,
	interpretation: Interpretation,
	subject: Subject,
): { outcomes: ControlOutcome[]; necessity: Record<string, Json> } {
	const base = captureLines(captureText)
	const clone = (): Line[] => base.map((line) => ({ tag: line.tag, obj: { ...line.obj }, raw: line.raw }))
	const outcomes: ControlOutcome[] = []
	const record = (id: string, expectedCause: string, mutated: string, declared?: Subject, exit = 0): void => {
		// Admission is part of the normal path: the subject identity is checked
		// first, then EVERY family is evaluated independently so that the
		// control is attributed to the RULE that detected it.
		let subjectCause: string | null = null
		let subjectDetail = ""
		try {
			checkSubject(subject, declared ?? subject)
		} catch (error) {
			const { cause, detail } = causeOf(error)
			subjectCause = cause
			subjectDetail = detail
		}
		const outcome = assess(oracleText, mutated, manifest, { childExit: exit, disabled: new Set() })
		const causes = subjectCause === null ? outcome.causes : [subjectCause, ...outcome.causes]
		const cause = subjectCause ?? outcome.firstCause
		const detail = subjectCause === null ? (outcome.firstDetail ?? "") : subjectDetail
		outcomes.push({
			id,
			expectedCause,
			rejected: causes.length > 0,
			cause,
			causes,
			passed: causes.includes(expectedCause),
			detail,
		})
	}

	{
		const lines = clone()
		invertBool(lineOf(lines, "e1"), "confirmAdmitted")
		record("e_confirm_admitted_drift", "e_confirm_admitted_drift", renderLines(lines))
	}
	{
		const lines = clone()
		invertBool(lineOf(lines, "e1"), "previewAuthority")
		record("e_preview_authority_drift", "e_preview_authority_drift", renderLines(lines))
	}
	{
		const lines = clone()
		invertBool(lineOf(lines, "e2-enforce"), "learnStarts")
		record("e_learn_starts_drift", "e_learn_starts_drift", renderLines(lines))
	}
	{
		const lines = clone()
		invertBool(lineOf(lines, "e1"), "cleanupRequired")
		record("e_cleanup_required_drift", "e_cleanup_required_drift", renderLines(lines))
	}
	{
		const lines = clone()
		setField(lineOf(lines, "e1"), "mandatorySeatbelt", false)
		record("v1_final_guard", "v1_final_guard", renderLines(lines))
	}
	{
		const lines = clone()
		setField(lineOf(lines, "e1"), "fixtureStarts", 2)
		record("v2_at_most_once", "v2_at_most_once", renderLines(lines))
	}
	{
		const lines = clone()
		setField(lineOf(lines, "e5-root"), "fixtureStarts", 1)
		record("v3_start_after_refusal", "v3_start_after_refusal", renderLines(lines))
	}
	{
		const lines = clone()
		setField(lineOf(lines, "e6-revoke"), "cleanupCalled", 0)
		record("v4_cleanup_missing", "v4_cleanup_missing", renderLines(lines))
	}
	{
		const lines = clone()
		const line = lineOf(lines, "e1")
		if (line.raw === null) throw new Rejection("type_mismatch", "control template e1 is not raw")
		line.raw = `{${JSON.stringify("provenance")}:${JSON.stringify("injected")},${line.raw.slice(1)}`
		record("duplicate_json_key", "duplicate_json_key", renderLines(lines))
	}
	{
		const lines = clone()
		record("foreign_subject", "foreign_subject", renderLines(lines), {
			commit: `0${subject.commit.slice(1)}`,
			tree: subject.tree,
		})
	}
	{
		const lines = clone()
		const line = lineOf(lines, "e1")
		delete line.obj.entryTraces
		line.raw = null
		record("missing_field", "missing_field", renderLines(lines))
	}
	{
		const lines = clone()
		setField(lineOf(lines, "e1"), "unexpectedField", 1)
		record("extra_field", "extra_field", renderLines(lines))
	}
	{
		const lines = clone()
		setField(lineOf(lines, "e1"), "learnStarts", "true")
		record("type_mismatch", "type_mismatch", renderLines(lines))
	}
	record("child_nonzero", "child_nonzero", captureText, undefined, 1)

	// Declared sensitivity variants (predeclared in the C3 interpretation sidecar).
	for (const variant of interpretation.additionalControls) {
		if (variant.id === "entry_identity_foreign") {
			const lines = clone()
			const row = lineOf(lines, "e1")
			const traces = row.obj.entryTraces
			if (!Array.isArray(traces) || traces.length === 0) {
				throw new Rejection("type_mismatch", "control template e1 has no entry trace")
			}
			const first = traces[0] as Record<string, Json>
			first.entryIndex = 7
			row.raw = null
			record("entry_identity_foreign", variant.expectedCause, renderLines(lines))
		} else if (variant.id === "partial_emission") {
			const lines = clone().filter((line) => line.tag !== "e11-honest")
			record("partial_emission", variant.expectedCause, renderLines(lines))
		}
	}

	// V3 necessity: the same otherwise-admissible control is rejected WITH V3,
	// survives with ONLY V3 disabled, and is rejected again after restoring.
	// The other V relations are read separately so that a masking cause from
	// another family is REPORTED rather than silently treated as V3's merit.
	const guard = interpretation.guardNecessityAblation
	const necessityLines = clone()
	setField(lineOf(necessityLines, "e5-root"), "fixtureStarts", 1)
	const mutated = renderLines(necessityLines)
	const enabledOutcome = assess(oracleText, mutated, manifest, { childExit: 0, disabled: new Set() })
	const disabledOutcome = assess(oracleText, mutated, manifest, {
		childExit: 0,
		disabled: new Set([guard.disabledGuard]),
	})
	const restoredOutcome = assess(oracleText, mutated, manifest, { childExit: 0, disabled: new Set() })
	const vCause = (outcome: FamilyOutcome, id: string): string | null =>
		outcome.v.find((entry) => entry.id === id)?.cause ?? null
	const otherV = (outcome: FamilyOutcome): Record<string, Json> => {
		const record: Record<string, Json> = {}
		for (const entry of outcome.v) {
			if (entry.id === guard.disabledGuard) continue
			record[entry.id] = entry.cause
		}
		return record
	}
	const withGuard = vCause(enabledOutcome, guard.disabledGuard)
	const withoutGuard = vCause(disabledOutcome, guard.disabledGuard)
	const afterRestore = vCause(restoredOutcome, guard.disabledGuard)
	const othersEnabled = otherV(enabledOutcome)
	const othersDisabled = otherV(disabledOutcome)
	const othersClean = (record: Record<string, Json>): boolean =>
		Object.values(record).every((value) => value === null)
	const necessity: Record<string, Json> = {
		disabledGuard: guard.disabledGuard,
		control: guard.control,
		scope: `the ${guard.disabledGuard} relation, isolated from the other V relations`,
		withGuard: withGuard ?? "admitted",
		withoutGuard: withoutGuard ?? "admitted",
		afterRestore: afterRestore ?? "admitted",
		otherVRelationsWhenEnabled: othersEnabled,
		otherVRelationsWhenDisabled: othersDisabled,
		fullPathCauseWhenEnabled: enabledOutcome.firstCause,
		fullPathCauseWhenDisabled: disabledOutcome.firstCause,
		otherFamiliesMaskTheControl:
			enabledOutcome.firstCause !== null && enabledOutcome.firstCause !== "v3_start_after_refusal",
		discriminated:
			withGuard === "v3_start_after_refusal" &&
			withoutGuard === null &&
			afterRestore === "v3_start_after_refusal" &&
			othersClean(othersEnabled) &&
			othersClean(othersDisabled),
	}
	return { outcomes, necessity }
}

/* ------------------------------------------------------------ CLI --------------------- */

interface CliArgs {
	oracle: string
	capture: string
	manifest: string
	interpretation: string
	subjectCommit: string
	subjectTree: string
	declaredCommit: string
	declaredTree: string
	childExit: number
	disable: string[]
	controls: boolean
	out: string | null
}

function parseArgs(argv: string[]): CliArgs {
	const map = new Map<string, string[]>()
	const flags = new Set<string>()
	for (let i = 0; i < argv.length; i += 1) {
		const token = argv[i] as string
		if (!token.startsWith("--")) throw new Error(`unexpected argument ${token}`)
		const name = token.slice(2)
		const next = argv[i + 1]
		if (name === "controls") {
			flags.add(name)
			continue
		}
		if (next === undefined) throw new Error(`--${name} requires a value`)
		const list = map.get(name) ?? []
		list.push(next)
		map.set(name, list)
		i += 1
	}
	const one = (name: string): string => {
		const value = map.get(name)?.[0]
		if (value === undefined) throw new Error(`missing required --${name}`)
		return value
	}
	const commit = one("subject-commit")
	const tree = one("subject-tree")
	return {
		oracle: one("oracle"),
		capture: one("capture"),
		manifest: one("manifest"),
		interpretation: one("interpretation"),
		subjectCommit: commit,
		subjectTree: tree,
		declaredCommit: map.get("declared-commit")?.[0] ?? commit,
		declaredTree: map.get("declared-tree")?.[0] ?? tree,
		childExit: Number.parseInt(map.get("child-exit")?.[0] ?? "0", 10),
		disable: map.get("disable") ?? [],
		controls: flags.has("controls"),
		out: map.get("out")?.[0] ?? null,
	}
}

export function main(argv: string[]): number {
	let args: CliArgs
	try {
		args = parseArgs(argv)
	} catch (error) {
		process.stderr.write(`alm01c2.correspondence: ${String(error)}\n`)
		return 2
	}
	const manifestText = readFileSync(args.manifest, "utf8")
	const interpretationText = readFileSync(args.interpretation, "utf8")
	const oracleText = readFileSync(args.oracle, "utf8")
	const captureText = readFileSync(args.capture, "utf8")
	const receipt: Record<string, Json> = {
		tool: "alm01c2.correspondence.ts",
		act: "ACT-CLINEMM-ALM-01-C3-W3B-EXECUTABLE-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01",
		subject: { commit: args.subjectCommit, tree: args.subjectTree },
		declaredSubject: { commit: args.declaredCommit, tree: args.declaredTree },
		inputs: {
			manifestSha256: sha256Hex(manifestText),
			interpretationSha256: sha256Hex(interpretationText),
			oracleSha256: sha256Hex(oracleText),
			captureSha256: sha256Hex(captureText),
		},
		childExit: args.childExit,
		disabledGuards: args.disable,
	}
	try {
		const interpretation = parseInterpretation(interpretationText)
		const manifest = parseManifest(manifestText)
		if (interpretation.boundManifest.sha256 !== sha256Hex(manifestText)) {
			throw new Rejection("manifest_binding", "interpretation is not bound to this manifest digest")
		}
		checkSubject(
			{ commit: args.subjectCommit, tree: args.subjectTree },
			{ commit: args.declaredCommit, tree: args.declaredTree },
		)
		// EVERY family is evaluated and reported; the verdict is the FIRST cause
		// in the declared order (fail closed). A mismatch in an earlier family
		// never hides a later family's outcome, and never softens the verdict.
		const outcome = assess(oracleText, captureText, manifest, {
			childExit: args.childExit,
			disabled: new Set(args.disable),
		})
		receipt.eFamily = {
			keys: outcome.e.keys,
			comparisons: outcome.e.comparisons,
			matched: outcome.e.matched,
			mismatches: outcome.e.mismatches,
			cause: outcome.e.cause,
		}
		receipt.vFamily = outcome.v as unknown as Json
		receipt.tFamily = { checks: outcome.t.checks, cause: outcome.t.cause }
		receipt.families = {
			childExit: outcome.childExit,
			decode: outcome.decode,
			e: outcome.e.cause,
			v: outcome.v.map((entry) => ({ id: entry.id, cause: entry.cause })),
			t: outcome.t.cause,
		}
		receipt.checked = [
			...outcome.v
				.filter((entry) => entry.applicable !== null)
				.map((entry) => entry.id),
			...outcome.t.checks,
		]
		if (args.controls) {
			const { outcomes, necessity } = runControls(oracleText, captureText, manifest, interpretation, {
				commit: args.subjectCommit,
				tree: args.subjectTree,
			})
			receipt.controls = outcomes as unknown as Json
			receipt.controlsTotal = outcomes.length
			receipt.controlsPassed = outcomes.filter((outcome2) => outcome2.passed).length
			receipt.necessity = necessity
		}
		if (outcome.firstCause === null) {
			receipt.ok = true
			receipt.verdict = "ADMITTED"
		} else {
			receipt.ok = false
			receipt.verdict = "REJECTED"
			receipt.cause = outcome.firstCause
			receipt.detail = outcome.firstDetail
		}
	} catch (error) {
		if (!(error instanceof Rejection)) throw error
		receipt.ok = false
		receipt.verdict = "REJECTED"
		receipt.cause = error.cause
		receipt.detail = error.message
	}
	const text = `${JSON.stringify(receipt, null, 2)}\n`
	if (args.out !== null) writeFileSync(args.out, text)
	process.stdout.write(text)
	return receipt.ok === true ? 0 : 1
}

if (import.meta.main) {
	process.exitCode = main(process.argv.slice(2))
}
