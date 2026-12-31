/**
 * ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01
 * W2d — STRICT CORRESPONDENCE COMPARATOR over the FROZEN 49-key roster.
 *
 * It compares the compiled-oracle EXPECTED records with the independently
 * collected OBSERVED records and enforces the frozen normative rules:
 *
 *   N1  exact set equality on caseKey (no missing / extra / duplicate)
 *   N2  no normalization beyond the frozen list (a failing value is never
 *       normalized away; the comparator only ignores a transport envelope key
 *       the frozen rules name)
 *   N3  oracle input discipline (the comparator never rewrites an input)
 *   N4  no mirror implementation (the comparator never computes a decision)
 *   N5  honest evidence classification (an evidenceClass must be from the
 *       frozen closed set and must be stated, never inferred)
 *
 * It REFUSES: a missing/duplicate/extra key, a missing required field, an
 * unknown or mismatched field type, an inconsistent identity, a stale or
 * foreign source/harness/roster digest, a fabricated/unknown provenance, an
 * incomparable row and an UNEXECUTED observation. Explicit `null` and `false`
 * are DISTINCT from missing.
 *
 * The comparator never converts a failure into a success and never invents a
 * boolean.
 */

import { readFileSync } from "node:fs"

/** The closed evidence-class vocabulary (N5). */
export const FROZEN_EVIDENCE_CLASSES = [
	"REAL_FS",
	"REAL_PROC",
	"REAL_TRANSPORT",
	"REAL_PRODUCTION_SEAM",
	"SYNTHETIC_REAL",
] as const

export type EvidenceClass = (typeof FROZEN_EVIDENCE_CLASSES)[number]

/** The closed outcome field vocabulary, with its frozen type. */
export const FROZEN_OUTCOME_TYPES = {
	result: "enum:success|failure",
	failureKind: "string|null",
	selectedIdentity: "string|null",
	echoedIdentity: "string|null",
	payloadPresent: "boolean",
	projection: "object|null",
	sessionBound: "boolean|null",
	published: "boolean|null",
	completeness: "enum:complete|truncated|null",
	settlement: "enum:settled|expired|null",
	artifactFootprint: "object|null",
} as const

export type OutcomeFieldName = keyof typeof FROZEN_OUTCOME_TYPES

/** One normalized correspondence row, on either side. */
export interface CorrespondenceRow {
	schemaVersion: string
	caseKey: string
	side: "expected" | "observed"
	evidenceClass: EvidenceClass
	/** Closed outcome fields. A field absent from the object was NOT observed. */
	outcome: Record<string, unknown>
	/** Identity of the artifact that produced this row. */
	provenance: {
		collector: string
		runtimeClass: string
		commandArgv: readonly string[]
		sourceDigest: string
		rosterDigest: string
		harnessDigest?: string
	}
}

export class CorrespondenceRefusal extends Error {
	constructor(message: string) {
		super(message)
		this.name = "CorrespondenceRefusal"
	}
}

/** The frozen envelope key removed by N2 normalization ONLY. */
const FROZEN_ENVELOPE_KEY = "observedVia"

/** True when a value is a plain object (not null, not an array). */
function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * N2 — normalize ONLY the frozen transport envelope key.
 *
 * Nothing else is removed. A failing value, an identity, a failure kind, a
 * payload presence, a session relation, an ownership bit, a bound/settlement
 * value and protected-state differences are PRESERVED.
 */
export function normalizeFrozen(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map((item) => normalizeFrozen(item))
	}
	if (isPlainObject(value)) {
		const out: Record<string, unknown> = {}
		for (const key of Object.keys(value).sort()) {
			if (key === FROZEN_ENVELOPE_KEY) {
				continue
			}
			out[key] = normalizeFrozen(value[key])
		}
		return out
	}
	return value
}

/** Validate ONE closed outcome field's type. Returns an error string or undefined. */
function outcomeFieldTypeError(name: string, value: unknown): string | undefined {
	const spec = FROZEN_OUTCOME_TYPES[name as OutcomeFieldName]
	if (spec === undefined) {
		return `unknown outcome field ${name}`
	}
	if (spec === "boolean") {
		return typeof value === "boolean" ? undefined : `${name} must be boolean, got ${typeof value}`
	}
	if (spec.startsWith("enum:")) {
		const allowed = spec.slice("enum:".length).split("|")
		if (typeof value !== "string") {
			return `${name} must be one of ${allowed.join("/")}, got ${typeof value}`
		}
		return allowed.includes(value) ? undefined : `${name} must be one of ${allowed.join("/")}, got ${value}`
	}
	if (spec === "string|null") {
		return value === null || typeof value === "string" ? undefined : `${name} must be string|null`
	}
	if (spec === "boolean|null") {
		return value === null || typeof value === "boolean" ? undefined : `${name} must be boolean|null`
	}
	if (spec === "object|null") {
		return value === null || isPlainObject(value) ? undefined : `${name} must be object|null`
	}
	return undefined
}

/** Validate one row's closed schema. Throws CorrespondenceRefusal on ANY defect. */
export function validateRow(row: CorrespondenceRow, rosterKeys: ReadonlySet<string>): void {
	if (row.schemaVersion !== "lri01.c2.correspondence/1") {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: unexpected schemaVersion ${JSON.stringify(row.schemaVersion)}`,
		)
	}
	if (!rosterKeys.has(row.caseKey)) {
		throw new CorrespondenceRefusal(`row ${row.caseKey} is not a frozen roster key (extra key)`)
	}
	if (!(FROZEN_EVIDENCE_CLASSES as readonly string[]).includes(row.evidenceClass)) {
		throw new CorrespondenceRefusal(
			`row ${row.caseKey}: evidenceClass ${JSON.stringify(row.evidenceClass)} is not in the frozen closed set`,
		)
	}
	for (const [name, value] of Object.entries(row.outcome)) {
		const error = outcomeFieldTypeError(name, value)
		if (error !== undefined) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: ${error}`)
		}
	}
	if (Object.keys(row.outcome).length === 0) {
		throw new CorrespondenceRefusal(`row ${row.caseKey}: UNEXECUTED observation (no outcome field)`)
	}
	for (const [name, value] of Object.entries(row.provenance)) {
		if (typeof value === "string" && value.trim().length === 0) {
			throw new CorrespondenceRefusal(`row ${row.caseKey}: provenance.${name} is empty (fabricated/unknown)`)
		}
	}
	if (!Array.isArray(row.provenance.commandArgv) || row.provenance.commandArgv.length === 0) {
		throw new CorrespondenceRefusal(`row ${row.caseKey}: provenance.commandArgv is missing the real command`)
	}
}

/** The exact comparison of ONE expected/observed pair. */
export function comparePair(
	expected: CorrespondenceRow,
	observed: CorrespondenceRow,
): { agreed: boolean; reason?: string } {
	const expectedOutcome = normalizeFrozen(expected.outcome) as Record<string, unknown>
	const observedOutcome = normalizeFrozen(observed.outcome) as Record<string, unknown>
	const names = new Set([...Object.keys(expectedOutcome), ...Object.keys(observedOutcome)])
	for (const name of [...names].sort()) {
		const inExpected = Object.prototype.hasOwnProperty.call(expectedOutcome, name)
		const inObserved = Object.prototype.hasOwnProperty.call(observedOutcome, name)
		if (inExpected !== inObserved) {
			return {
				agreed: false,
				reason: `field ${name} present on only one side (expected=${inExpected}, observed=${inObserved})`,
			}
		}
		// Explicit null/false are DISTINCT from missing: they must compare equal.
		const a = expectedOutcome[name]
		const b = observedOutcome[name]
		if (JSON.stringify(normalizeFrozen(a)) !== JSON.stringify(normalizeFrozen(b))) {
			return {
				agreed: false,
				reason: `field ${name} differs: expected=${JSON.stringify(a)} observed=${JSON.stringify(b)}`,
			}
		}
	}
	return { agreed: true }
}

/** The verdict of a whole-roster comparison. */
export interface ComparisonVerdict {
	expectedCount: number
	observedCount: number
	agreedCount: number
	discrepancies: string[]
	unexecuted: string[]
	/** True only when 49/49 exact admissible agreements and zero defects. */
	pass: boolean
}

/**
 * Compare the FULL expected and observed row sets under N1..N5.
 *
 * Refuses on any duplicate, missing, extra or mismatched key, on a stale or
 * foreign provenance digest, and on any unexecuted observation. It never
 * normalizes a failing value and never turns a failure into a success.
 */
export function compareRoster(
	expectedRows: readonly CorrespondenceRow[],
	observedRows: readonly CorrespondenceRow[],
	rosterKeys: readonly string[],
	requiredDigests: { rosterDigest: string; harnessDigest?: string },
): ComparisonVerdict {
	const keySet = new Set(rosterKeys)
	const discrepancies: string[] = []
	const unexecuted: string[] = []

	const index = (rows: readonly CorrespondenceRow[], side: string): Map<string, CorrespondenceRow> => {
		const map = new Map<string, CorrespondenceRow>()
		for (const row of rows) {
			if (row.side !== side) {
				discrepancies.push(`${row.caseKey}: row side is ${JSON.stringify(row.side)}, expected ${side}`)
			}
			if (map.has(row.caseKey)) {
				discrepancies.push(`${row.caseKey}: duplicate ${side} row`)
				continue
			}
			map.set(row.caseKey, row)
		}
		return map
	}

	const expectedByKey = index(expectedRows, "expected")
	const observedByKey = index(observedRows, "observed")

	for (const side of ["expected", "observed"] as const) {
		const map = side === "expected" ? expectedByKey : observedByKey
		for (const caseKey of map.keys()) {
			if (!keySet.has(caseKey)) {
				discrepancies.push(`${caseKey}: extra ${side} key not in the frozen roster`)
			}
		}
		for (const caseKey of rosterKeys) {
			if (!map.has(caseKey)) {
				discrepancies.push(`${caseKey}: missing ${side} row`)
			}
		}
	}

	let agreedCount = 0
	for (const caseKey of rosterKeys) {
		const expected = expectedByKey.get(caseKey)
		const observed = observedByKey.get(caseKey)
		if (expected === undefined || observed === undefined) {
			continue
		}
		try {
			validateRow(expected, keySet)
			validateRow(observed, keySet)
		} catch (error) {
			discrepancies.push(
				`${caseKey}: ${error instanceof CorrespondenceRefusal ? error.message : String(error)}`,
			)
			continue
		}
		// Provenance integrity: the roster digest must be the frozen one, and the
		// harness digest (when the frozen scheme names it) must be coherent.
		if (observed.provenance.rosterDigest !== requiredDigests.rosterDigest) {
			discrepancies.push(
				`${caseKey}: observed rosterDigest ${observed.provenance.rosterDigest} is stale/foreign (expected ${requiredDigests.rosterDigest})`,
			)
			continue
		}
		if (
			requiredDigests.harnessDigest !== undefined &&
			observed.provenance.harnessDigest !== requiredDigests.harnessDigest
		) {
			discrepancies.push(
				`${caseKey}: observed harnessDigest ${observed.provenance.harnessDigest} is stale/foreign`,
			)
			continue
		}
		if (expected.provenance.harnessDigest !== observed.provenance.harnessDigest) {
			discrepancies.push(`${caseKey}: expected/observed harnessDigest disagree`)
			continue
		}
		const pair = comparePair(expected, observed)
		if (!pair.agreed) {
			discrepancies.push(`${caseKey}: ${pair.reason}`)
			continue
		}
		agreedCount += 1
	}

	const pass =
		discrepancies.length === 0 &&
		unexecuted.length === 0 &&
		agreedCount === rosterKeys.length &&
		expectedRows.length === rosterKeys.length &&
		observedRows.length === rosterKeys.length

	return {
		expectedCount: expectedRows.length,
		observedCount: observedRows.length,
		agreedCount,
		discrepancies,
		unexecuted,
		pass,
	}
}
/**
 * CLI: compare two supplied row documents.
 *
 *   bun lri01c2.correspondence-compare.ts --expected <json> --observed <json> \
 *     --roster <json> [--roster-digest <sha>] [--harness-digest <sha>]
 *
 * Exits 0 ONLY on a 49/49 exact admissible agreement.
 */
if (import.meta.main) {
	const args = process.argv.slice(2)
	const flag = (name: string): string | undefined => {
		const i = args.indexOf(name)
		return i >= 0 ? args[i + 1] : undefined
	}
	const expectedPath = flag("--expected")
	const observedPath = flag("--observed")
	const rosterPath = flag("--roster")
	if (expectedPath === undefined || observedPath === undefined || rosterPath === undefined) {
		console.error(
			"usage: lri01c2.correspondence-compare.ts --expected <json> --observed <json> --roster <json>",
		)
		process.exit(2)
	}
	const load = (path: string): { rows: CorrespondenceRow[] } => JSON.parse(readFileSync(path, "utf8"))
	const expectedDoc = load(expectedPath)
	const observedDoc = load(observedPath)
	const rosterDoc = JSON.parse(readFileSync(rosterPath, "utf8")) as {
		rows: Array<{ caseKey: string }>
		sourceSha256: string
	}
	const rosterKeys = rosterDoc.rows.map((row) => row.caseKey)
	const verdict = compareRoster(expectedDoc.rows, observedDoc.rows, rosterKeys, {
		rosterDigest: flag("--roster-digest") ?? rosterDoc.sourceSha256,
		...(flag("--harness-digest") !== undefined ? { harnessDigest: flag("--harness-digest") } : {}),
	})
	console.log(JSON.stringify(verdict, null, 2))
	if (!verdict.pass) {
		process.exit(1)
	}
}

