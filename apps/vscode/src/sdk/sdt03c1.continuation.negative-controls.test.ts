/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-02-EXACT-COMPOSED-CORRESPONDENCE-CLOSURE
 *
 * Q3 — FIVE ISOLATED NEGATIVE-CONTROL CLASSES (NC-A .. NC-E), executed against
 * the SAME shared test-only raw-stream comparator (`compareRawStreams`) that
 * the positive correspondence gate uses.
 *
 * Each control mutates the RAW stream text (never a deduplicated map) so that
 * duplicate identities (identical OR conflicting), extra rows on EITHER side,
 * missing rows, malformed records, unknown in-band lines, valid field
 * mismatches and duplicate roster entries are ALL diagnosed by the one
 * comparator path. Positive inputs are restored and re-run GREEN. The
 * production source is NEVER modified.
 */
import * as fs from "node:fs"
import * as path from "node:path"
import { describe, expect, it } from "vitest"
import {
	compareRawStreams,
	type RawStreamVerdict,
	SDT03C1_ROW_FRAMING,
	SDT03C1_ROW_SCHEMA,
} from "./__tests__/fixtures/sdt03c1.raw-stream-comparator"

const ORACLE_FILE = path.join(__dirname, "__tests__", "fixtures", "sdt03c1.oracle-rows.txt")
/** The frozen oracle RAW text — the positive baseline observed stream equals it
 *  row-for-row (asserted in the correspondence gate). */
const ORACLE_RAW = fs.readFileSync(ORACLE_FILE, "utf8")

/** The frozen dynamic roster (26 ids), INDEPENDENT of the parsed streams. */
const ROSTER = ORACLE_RAW.split("\n")
	.filter((l) => l.startsWith("SDT03C1|"))
	.map((l) => l.split("|")[1])

function compare(oracleRaw: string, observedRaw: string, roster: readonly string[] = ROSTER): RawStreamVerdict {
	return compareRawStreams({
		schema: SDT03C1_ROW_SCHEMA,
		framing: SDT03C1_ROW_FRAMING,
		roster,
		oracleRaw,
		observedRaw,
	})
}

/** Replace the row whose id matches, preserving the rest of the RAW text. */
function replaceRow(raw: string, id: string, newRow: string): string {
	return raw
		.split("\n")
		.map((l) => (l.startsWith(`SDT03C1|${id}|`) ? newRow : l))
		.join("\n")
}

function rowOf(raw: string, id: string): string {
	return raw.split("\n").find((l) => l.startsWith(`SDT03C1|${id}|`)) as string
}

/** Replace ONE `key=value` segment of an existing raw row, preserving the rest. */
function setField(row: string, key: string, value: string): string {
	const segs = row.split("|")
	for (let i = 0; i < segs.length; i += 1) {
		if (segs[i].startsWith(`${key}=`)) {
			segs[i] = `${key}=${value}`
			break
		}
	}
	return segs.join("|")
}

function dropRow(raw: string, id: string): string {
	return raw
		.split("\n")
		.filter((l) => !l.startsWith(`SDT03C1|${id}|`))
		.join("\n")
}

function appendRow(raw: string, row: string): string {
	const nl = raw.endsWith("\n") ? "" : "\n"
	return `${raw}${nl}${row}\n`
}

const ZERO = {
	duplicateId: 0,
	duplicateRoster: 0,
	malformed: 0,
	unknownLine: 0,
	missing: 0,
	extra: 0,
	mismatch: 0,
	mismatchIds: [] as string[],
}

describe("SDT-03 C1 continuation NC-A..NC-E negative controls (shared raw comparator)", () => {
	it("baseline: the unmutated positive comparator is zero on every counter", () => {
		const v = compare(ORACLE_RAW, ORACLE_RAW)
		expect(v.ok).toBe(true)
		expect(v.rosterCount).toBe(ROSTER.length)
		expect(v.oracleRawCount).toBe(ROSTER.length)
		expect(v.observedRawCount).toBe(ROSTER.length)
		expect(v.discrepancies).toEqual(ZERO)
	})

	it("NC-A: a contradicted/ineligible dependent range falsely admitted is rejected", () => {
		let mutated = setField(rowOf(ORACLE_RAW, "C-red"), "status", "complete")
		mutated = setField(mutated, "ranges", "1")
		mutated = setField(mutated, "span", "1")
		const observed = replaceRow(ORACLE_RAW, "C-red", mutated)
		const v = compare(ORACLE_RAW, observed)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.mismatch).toBe(1)
		expect(v.discrepancies.mismatchIds).toEqual(["C-red"])
		expect(v.discrepancies.duplicateId + v.discrepancies.extra + v.discrepancies.missing + v.discrepancies.malformed).toBe(0)
		expect(compare(ORACLE_RAW, ORACLE_RAW).discrepancies.mismatch).toBe(0)
	})

	it("NC-B: a refusal that nevertheless publishes a protected payload is rejected", () => {
		let mutated = setField(rowOf(ORACLE_RAW, "A-red"), "status", "complete")
		mutated = setField(mutated, "ranges", "2")
		mutated = setField(mutated, "pubRows", "2")
		const observed = replaceRow(ORACLE_RAW, "A-red", mutated)
		const v = compare(ORACLE_RAW, observed)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.mismatch).toBe(1)
		expect(v.discrepancies.mismatchIds).toEqual(["A-red"])
		expect(compare(ORACLE_RAW, ORACLE_RAW).discrepancies.mismatch).toBe(0)
	})

	it("NC-C: a clipped/short range falsely reported complete is rejected (span unchanged)", () => {
		// B-beyond-eof: keep the requested span=5 unchanged, contradict the CLIP
		// flag and the returned ENDPOINT.
		let mutated = setField(rowOf(ORACLE_RAW, "B-beyond-eof"), "clip", "false")
		mutated = setField(mutated, "end", "7")
		const observed = replaceRow(ORACLE_RAW, "B-beyond-eof", mutated)
		const v = compare(ORACLE_RAW, observed)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.mismatch).toBe(1)
		expect(v.discrepancies.mismatchIds).toEqual(["B-beyond-eof"])
		expect(compare(ORACLE_RAW, ORACLE_RAW).discrepancies.mismatch).toBe(0)
	})

	it("NC-C2: an aggregate budget RESET/overspend is rejected", () => {
		let mutated = setField(rowOf(ORACLE_RAW, "F4-c"), "status", "complete")
		mutated = setField(mutated, "cause", "none")
		mutated = setField(mutated, "dispatches", "4")
		mutated = setField(mutated, "ranges", "2")
		mutated = setField(mutated, "span", "3")
		const observed = replaceRow(ORACLE_RAW, "F4-c", mutated)
		const v = compare(ORACLE_RAW, observed)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.mismatch).toBe(1)
		expect(v.discrepancies.mismatchIds).toEqual(["F4-c"])
		expect(compare(ORACLE_RAW, ORACLE_RAW).discrepancies.mismatch).toBe(0)
	})

	it("NC-D: a post-terminal dispatch/publication and inconsistent reported counter is rejected", () => {
		let mutated = setField(rowOf(ORACLE_RAW, "F5-a"), "dispatches", "1")
		mutated = setField(mutated, "ranges", "1")
		mutated = setField(mutated, "pubRows", "1")
		const observed = replaceRow(ORACLE_RAW, "F5-a", mutated)
		const v = compare(ORACLE_RAW, observed)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.mismatch).toBe(1)
		expect(v.discrepancies.mismatchIds).toEqual(["F5-a"])
		expect(compare(ORACLE_RAW, ORACLE_RAW).discrepancies.mismatch).toBe(0)
	})

	it("NC-E: raw-stream structural controls are ALL diagnosed by the same comparator path", () => {
		const f1a = rowOf(ORACLE_RAW, "F1-a")
		const phantom =
			"SDT03C1|phantom-row|status=complete|cause=none|dispatches=0|candidates=0|matches=0|ranges=0|span=0|caller=none|ret=0|start=0|end=0|clip=false|held=na|pubRows=0"

		// (1) IDENTICAL duplicate raw ORACLE row — the independent-review witness 1.
		const oracleDupIdentical = appendRow(ORACLE_RAW, f1a)
		let v = compare(oracleDupIdentical, ORACLE_RAW)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.duplicateId).toBe(1)

		// (2) CONFLICTING duplicate raw ORACLE row.
		const f1aConflict = f1a.replace("status=complete", "status=partial")
		const oracleDupConflict = appendRow(ORACLE_RAW, f1aConflict)
		v = compare(oracleDupConflict, ORACLE_RAW)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.duplicateId).toBe(1)

		// (3) IDENTICAL duplicate raw OBSERVED row.
		v = compare(ORACLE_RAW, oracleDupIdentical)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.duplicateId).toBe(1)

		// (4) CONFLICTING duplicate raw OBSERVED row.
		v = compare(ORACLE_RAW, oracleDupConflict)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.duplicateId).toBe(1)

		// (5) EXTRA raw row on the ORACLE side.
		v = compare(appendRow(ORACLE_RAW, phantom), ORACLE_RAW)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.extra).toBe(1)

		// (6) EXTRA raw row on the OBSERVED side — the independent-review witness 2.
		v = compare(ORACLE_RAW, appendRow(ORACLE_RAW, phantom))
		expect(v.ok).toBe(false)
		expect(v.discrepancies.extra).toBe(1)

		// (7) MISSING raw row on the ORACLE side.
		v = compare(dropRow(ORACLE_RAW, "F1-a"), ORACLE_RAW)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.missing).toBe(1)

		// (8) MISSING raw row on the OBSERVED side.
		v = compare(ORACLE_RAW, dropRow(ORACLE_RAW, "F1-a"))
		expect(v.ok).toBe(false)
		expect(v.discrepancies.missing).toBe(1)

		// (9) MALFORMED raw record on the ORACLE side.
		const malformedRow = "SDT03C1|F1-b|status=no_matches|garbage"
		v = compare(appendRow(ORACLE_RAW, malformedRow), ORACLE_RAW)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.malformed).toBe(1)

		// (10) MALFORMED raw record on the OBSERVED side.
		v = compare(ORACLE_RAW, appendRow(ORACLE_RAW, malformedRow))
		expect(v.ok).toBe(false)
		expect(v.discrepancies.malformed).toBe(1)

		// (11) UNKNOWN in-band line is never silently discarded.
		v = compare(appendRow(ORACLE_RAW, "NOT-A-ROW|whatever"), ORACLE_RAW)
		expect(v.ok).toBe(false)
		expect(v.discrepancies.unknownLine).toBe(1)

		// (12) VALID field mismatch (value change only, schema preserved).
		const cHealthy = rowOf(ORACLE_RAW, "C-healthy")
		const cHealthyMut = cHealthy.replace("span=1", "span=2")
		v = compare(ORACLE_RAW, replaceRow(ORACLE_RAW, "C-healthy", cHealthyMut))
		expect(v.ok).toBe(false)
		expect(v.discrepancies.mismatch).toBe(1)
		expect(v.discrepancies.mismatchIds).toEqual(["C-healthy"])

		// (13) DUPLICATE ROSTER entry (roster integrity, independent of streams).
		v = compare(ORACLE_RAW, ORACLE_RAW, [...ROSTER, "C-red"])
		expect(v.ok).toBe(false)
		expect(v.discrepancies.duplicateRoster).toBe(1)

		// Restore positive input and re-run GREEN.
		expect(compare(ORACLE_RAW, ORACLE_RAW)).toEqual({
			ok: true,
			rosterCount: ROSTER.length,
			oracleRawCount: ROSTER.length,
			observedRawCount: ROSTER.length,
			oracleUniqueCount: ROSTER.length,
			observedUniqueCount: ROSTER.length,
			discrepancies: ZERO,
		})
	})
})
