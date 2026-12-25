/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-02-EXACT-COMPOSED-CORRESPONDENCE-CLOSURE
 *
 * Q3 — ONE test-only raw-stream parse / validate / compare implementation,
 * shared by the positive correspondence gate and EVERY negative control.
 *
 * TEST-ONLY. No production helper, no runtime API, no generic infrastructure.
 *
 * Each RAW RECORD is parsed BEFORE any deduplication, so a repeated identity
 * (IDENTICAL or CONFLICTING), a duplicate roster entry, a malformed in-band
 * record/field, a missing/extra id on EITHER side, a field mismatch, and any
 * unknown non-empty in-band line are ALL individually diagnosed. Mapping happens
 * ONLY after the duplicate check (no last-row-wins masking).
 */

/** Ordered typed field schema for one raw data record. */
export interface RawFieldSpec {
	readonly key: string
	readonly pattern: RegExp
}

export interface RawRowSchema {
	/** Record prefix (the first `|`-separated token), e.g. "SDT03C1". */
	readonly prefix: string
	/** The ordered `key=value` fields AFTER `<prefix>|<id>`. */
	readonly fields: readonly RawFieldSpec[]
}

/** Declared, EXPLICIT framing: only these raw lines may be ignored. */
export interface RawFraming {
	/** A raw line is declared framing when it equals one of these literals. */
	readonly allowedLines: readonly string[]
}

export interface RawParseIssue {
	readonly line: number
	readonly detail: string
	readonly raw: string
}

export interface RawParsedStream {
	/** Data records in raw order — BEFORE any deduplication. */
	readonly records: readonly { readonly id: string; readonly raw: string }[]
	/** Repeated identities: every occurrence beyond the first, identical or not. */
	readonly duplicates: readonly { readonly id: string; readonly raw: string }[]
	/** Malformed prefixed records (present but violating the frozen schema). */
	readonly malformed: readonly RawParseIssue[]
	/** Any non-empty in-band line that is not framing and not a prefixed record. */
	readonly unknown: readonly RawParseIssue[]
	/** Post-parse unique lookup by id (safe ONLY after the duplicate check). */
	readonly byId: ReadonlyMap<string, string>
}

function isFramingLine(line: string, framing: RawFraming): boolean {
	return line === "" || framing.allowedLines.includes(line)
}

export function parseRawStream(rawText: string, schema: RawRowSchema, framing: RawFraming): RawParsedStream {
	const records: { id: string; raw: string }[] = []
	const duplicates: { id: string; raw: string }[] = []
	const malformed: RawParseIssue[] = []
	const unknown: RawParseIssue[] = []
	const seenIds = new Set<string>()
	const lines = rawText.split("\n")
	for (let i = 0; i < lines.length; i += 1) {
		const raw = lines[i]
		if (isFramingLine(raw, framing)) continue
		if (!raw.startsWith(`${schema.prefix}|`)) {
			unknown.push({
				line: i + 1,
				detail: "unknown in-band line (not declared framing, not a prefixed record)",
				raw,
			})
			continue
		}
		const parts = raw.split("|")
		const id = parts[1]
		if (id === undefined || id.length === 0) {
			malformed.push({ line: i + 1, detail: "missing id segment", raw })
			continue
		}
		const fieldParts = parts.slice(2)
		if (fieldParts.length !== schema.fields.length) {
			malformed.push({
				line: i + 1,
				detail: `expected ${schema.fields.length} fields, got ${fieldParts.length}`,
				raw,
			})
			continue
		}
		let bad: string | undefined
		for (let f = 0; f < schema.fields.length; f += 1) {
			const spec = schema.fields[f]
			const seg = fieldParts[f]
			const eq = seg.indexOf("=")
			if (eq < 0 || seg.slice(0, eq) !== spec.key) {
				bad = `field ${f} expected key '${spec.key}', got '${seg}'`
				break
			}
			if (!spec.pattern.test(seg.slice(eq + 1))) {
				bad = `field '${spec.key}' value '${seg.slice(eq + 1)}' fails ${spec.pattern}`
				break
			}
		}
		if (bad !== undefined) {
			malformed.push({ line: i + 1, detail: bad, raw })
			continue
		}
		if (seenIds.has(id)) duplicates.push({ id, raw })
		else seenIds.add(id)
		records.push({ id, raw })
	}
	const byId = new Map<string, string>()
	for (const r of records) if (!byId.has(r.id)) byId.set(r.id, r.raw)
	return { records, duplicates, malformed, unknown, byId }
}

export interface RawStreamDiscrepancies {
	/** Repeated identity within EITHER stream (identical or conflicting). */
	readonly duplicateId: number
	/** Duplicate entries in the frozen roster. */
	readonly duplicateRoster: number
	/** Malformed prefixed records on either stream. */
	readonly malformed: number
	/** Unknown non-empty in-band lines on either stream. */
	readonly unknownLine: number
	/** Roster ids absent from oracle or observed. */
	readonly missing: number
	/** Ids present on either stream but absent from the frozen roster. */
	readonly extra: number
	/** Field/predicate mismatches over the roster. */
	readonly mismatch: number
	readonly mismatchIds: readonly string[]
}

export interface RawStreamVerdict {
	readonly ok: boolean
	readonly rosterCount: number
	readonly oracleRawCount: number
	readonly observedRawCount: number
	readonly oracleUniqueCount: number
	readonly observedUniqueCount: number
	readonly discrepancies: RawStreamDiscrepancies
}

export function compareRawStreams(args: {
	readonly schema: RawRowSchema
	readonly framing: RawFraming
	readonly roster: readonly string[]
	readonly oracleRaw: string
	readonly observedRaw: string
}): RawStreamVerdict {
	const { schema, framing, roster, oracleRaw, observedRaw } = args
	const oracle = parseRawStream(oracleRaw, schema, framing)
	const observed = parseRawStream(observedRaw, schema, framing)

	const rosterUnique = new Set(roster)
	const duplicateRoster = roster.length - rosterUnique.size

	const duplicateId = oracle.duplicates.length + observed.duplicates.length
	const malformed = oracle.malformed.length + observed.malformed.length
	const unknownLine = oracle.unknown.length + observed.unknown.length

	const missingIds: string[] = []
	for (const id of rosterUnique) {
		if (!oracle.byId.has(id) || !observed.byId.has(id)) missingIds.push(id)
	}

	const extraIds = new Set<string>()
	for (const id of oracle.byId.keys()) if (!rosterUnique.has(id)) extraIds.add(id)
	for (const id of observed.byId.keys()) if (!rosterUnique.has(id)) extraIds.add(id)

	const mismatchIds: string[] = []
	for (const id of rosterUnique) {
		const o = oracle.byId.get(id)
		const b = observed.byId.get(id)
		if (o !== undefined && b !== undefined && o !== b) mismatchIds.push(id)
	}

	const discrepancies: RawStreamDiscrepancies = {
		duplicateId,
		duplicateRoster,
		malformed,
		unknownLine,
		missing: missingIds.length,
		extra: extraIds.size,
		mismatch: mismatchIds.length,
		mismatchIds,
	}
	const ok =
		duplicateId === 0 &&
		duplicateRoster === 0 &&
		malformed === 0 &&
		unknownLine === 0 &&
		discrepancies.missing === 0 &&
		discrepancies.extra === 0 &&
		discrepancies.mismatch === 0
	return {
		ok,
		rosterCount: rosterUnique.size,
		oracleRawCount: oracle.records.length,
		observedRawCount: observed.records.length,
		oracleUniqueCount: oracle.byId.size,
		observedUniqueCount: observed.byId.size,
		discrepancies,
	}
}

/**
 * The frozen C1 continuation row schema (14 fields). The baseline 7 fields keep
 * their historical meaning; the 7 added fields carry the COMPOSED observations
 * (caller order / actual returned extent + bounds / clip / continuity /
 * post-publication disclosure). Extended in THIS single place so the positive
 * gate and every negative control validate the SAME frozen schema.
 */
export const SDT03C1_ROW_SCHEMA: RawRowSchema = {
	prefix: "SDT03C1",
	fields: [
		{ key: "status", pattern: /^[a-z_]+$/ },
		{ key: "cause", pattern: /^[a-z_]+$/ },
		{ key: "dispatches", pattern: /^\d+$/ },
		{ key: "candidates", pattern: /^\d+$/ },
		{ key: "matches", pattern: /^\d+$/ },
		{ key: "ranges", pattern: /^\d+$/ },
		{ key: "span", pattern: /^\d+$/ },
		{ key: "caller", pattern: /^(\d+(,\d+)*|none)$/ },
		{ key: "ret", pattern: /^\d+$/ },
		{ key: "start", pattern: /^\d+$/ },
		{ key: "end", pattern: /^\d+$/ },
		{ key: "clip", pattern: /^(true|false)$/ },
		{ key: "held", pattern: /^(yes|no|na)$/ },
		{ key: "pubRows", pattern: /^\d+$/ },
	],
}

/** No non-empty framing lines are declared for the two data streams. */
export const SDT03C1_ROW_FRAMING: RawFraming = { allowedLines: [] }
