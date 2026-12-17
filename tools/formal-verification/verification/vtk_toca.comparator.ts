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
