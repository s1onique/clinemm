/**
 * ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01
 * W2a — EXACT 49-KEY CORRESPONDENCE ROSTER EXTRACTION.
 *
 * The frozen source of truth is `CORRESPONDENCE.md` in the C2 evidence
 * directory, whose SHA-256 is a hard trust anchor. This module does NOT
 * restate or reinterpret the roster from prose: it READS the hash-locked
 * document and extracts the exact closed, typed key space, then proves a
 * BIJECTION over it (49 distinct keys, exact per-family counts, every
 * mutant key M01–M16 covered as a discriminator, no duplicate, omission,
 * rename or extra case).
 *
 * The extraction is QUALIFICATION-ONLY. The frozen document stays
 * authoritative; this module refuses to proceed when the document is not
 * byte-identical to the anchor.
 */

import { readFileSync } from "node:fs"

/** The hard trust anchor — the ONLY admitted CORRESPONDENCE.md. */
export const FROZEN_CORRESPONDENCE_SHA256 =
	"727689301d1506d2bc6b7425e55dde58c4e983178152b16709a75aee8d5cf9b6"

/** Repository-relative path of the frozen roster document. */
export const FROZEN_CORRESPONDENCE_PATH =
	"docs/acts/ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01/CORRESPONDENCE.md"

/** The closed roster schema version frozen in the document. */
export const ROSTER_SCHEMA_VERSION = "lri01.c2.correspondence/1"

/** The seven frozen families and their EXACT expected key counts. */
export const FROZEN_FAMILY_COUNTS = {
	C01: 6,
	C02: 7,
	C03: 7,
	C04: 9,
	C05: 9,
	C06: 6,
	C07: 5,
} as const

export type RosterFamily = keyof typeof FROZEN_FAMILY_COUNTS

/** The exact total frozen by the document. */
export const FROZEN_TOTAL_KEYS = 49

/** One frozen roster row, exactly as extracted from the locked document. */
export interface FrozenRosterRow {
	readonly caseKey: string
	readonly family: RosterFamily
	/** F rows this key exercises, exactly as frozen. */
	readonly fIds: readonly string[]
	/** Mutant ids this key is the discriminator for (may be empty). */
	readonly mutantKeys: readonly string[]
	/** The frozen input facts prose, verbatim. */
	readonly inputFacts: string
	/** The frozen expected outcome field tokens, verbatim. */
	readonly expectedOutcomeFields: readonly string[]
	/** The frozen expected-outcome cell, verbatim (may be prose-only). */
	readonly expectedOutcomeProse: string
}

export interface FrozenRoster {
	readonly schemaVersion: string
	readonly sourcePath: string
	readonly sourceSha256: string
	readonly rows: readonly FrozenRosterRow[]
	readonly countsByFamily: Readonly<Record<RosterFamily, number>>
}

export class RosterIntegrityError extends Error {
	constructor(message: string) {
		super(message)
		this.name = "RosterIntegrityError"
	}
}

/** SHA-256 of the exact bytes of a file. */
export function sha256OfFile(absolutePath: string): string {
	const bytes = readFileSync(absolutePath)
	const hasher = new Bun.CryptoHasher("sha256")
	hasher.update(bytes)
	return hasher.digest("hex")
}

/**
 * Parse one frozen roster table row:
 *   | `caseKey` | F | mutantKeys | input facts | expected outcome fields |
 *
 * The frozen tables are the ONLY admitted row source. A line that is not a
 * table row (header, separator, prose) is not a row.
 */
function parseRosterRowLine(line: string, family: RosterFamily): FrozenRosterRow | undefined {
	const trimmed = line.trim()
	if (!trimmed.startsWith("|")) {
		return undefined
	}
	const cells = trimmed
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split("|")
		.map((cell) => cell.trim())
	if (cells.length !== 5) {
		return undefined
	}
	// The first cell MUST be a backticked case key; a header/separator row is not.
	const keyMatch = /^`([^`]+)`$/.exec(cells[0] ?? "")
	if (!keyMatch) {
		return undefined
	}
	const caseKey = keyMatch[1] as string
	// A frozen case key always starts with its family token.
	if (!caseKey.startsWith(`${family}.`)) {
		throw new RosterIntegrityError(
			`row key ${JSON.stringify(caseKey)} is qualified as ${family} but does not start with "${family}."`,
		)
	}
	const fIds = (cells[1] ?? "")
		.split(",")
		.map((part) => part.trim())
		.filter((part) => part.length > 0)
	if (fIds.length === 0) {
		throw new RosterIntegrityError(`row ${caseKey} declares no F row`)
	}
	const rawMutants = cells[2] ?? ""
	// The frozen document writes an absent discriminator as an em dash.
	const mutantKeys = rawMutants
		.split(",")
		.map((part) => part.trim())
		.filter((part) => part.length > 0 && part !== "—" && part !== "-")
	// Expected outcome field tokens are the backticked spans of the last cell.
	// Some frozen rows state their expectation ONLY as prose (no backticked
	// token); those are recorded verbatim and NOT turned into invented tokens.
	const fieldCell = cells[4] ?? ""
	const expectedOutcomeFields = Array.from(fieldCell.matchAll(/`([^`]+)`/g)).map((m) => m[1] as string)
	if (fieldCell.trim().length === 0) {
		throw new RosterIntegrityError(`row ${caseKey} declares no expected outcome cell`)
	}
	return {
		caseKey,
		family,
		fIds,
		mutantKeys,
		inputFacts: cells[3] ?? "",
		expectedOutcomeFields,
		expectedOutcomeProse: fieldCell.trim(),
	}
}

/** Section heading family token, e.g. "## Frozen roster — C01 identity (F01)". */
const FAMILY_HEADING = /^##\s+Frozen roster\s+—\s+(C0[1-7])\b/

/**
 * N1 — exact set equality over the frozen key space, plus the mutant
 * coverage the frozen document declares. Throws on ANY divergence.
 */
export function assertExactBijection(rows: readonly FrozenRosterRow[]): void {
	const seen = new Set<string>()
	const duplicates: string[] = []
	for (const row of rows) {
		if (seen.has(row.caseKey)) {
			duplicates.push(row.caseKey)
		}
		seen.add(row.caseKey)
	}
	if (duplicates.length > 0) {
		throw new RosterIntegrityError(`duplicate frozen key(s): ${duplicates.join(", ")}`)
	}
	if (rows.length !== FROZEN_TOTAL_KEYS) {
		throw new RosterIntegrityError(
			`expected exactly ${FROZEN_TOTAL_KEYS} frozen keys, extracted ${rows.length}`,
		)
	}
	for (const family of Object.keys(FROZEN_FAMILY_COUNTS) as RosterFamily[]) {
		const expected = FROZEN_FAMILY_COUNTS[family]
		const actual = rows.filter((row) => row.family === family).length
		if (actual !== expected) {
			throw new RosterIntegrityError(
				`family ${family}: expected exactly ${expected} frozen keys, extracted ${actual}`,
			)
		}
	}
	// Every M01..M16 must be a discriminator of at least one frozen key.
	const discriminated = new Set<string>()
	for (const row of rows) {
		for (const mutantKey of row.mutantKeys) {
			discriminated.add(mutantKey)
		}
	}
	for (let index = 1; index <= 16; index += 1) {
		const mutantKey = `M${String(index).padStart(2, "0")}`
		if (!discriminated.has(mutantKey)) {
			throw new RosterIntegrityError(
				`mutant ${mutantKey} is not the declared discriminator of any frozen key`,
			)
		}
	}
}

/**
 * Extract the exact roster from the hash-locked document.
 *
 * Refuses when the document is not byte-identical to the anchor, and when
 * the extracted key space is not an exact bijection of the frozen roster.
 */
export function extractFrozenRoster(absolutePath: string): FrozenRoster {
	const actualSha = sha256OfFile(absolutePath)
	if (actualSha !== FROZEN_CORRESPONDENCE_SHA256) {
		throw new RosterIntegrityError(
			`CORRESPONDENCE.md is not the frozen document: expected sha256 ${FROZEN_CORRESPONDENCE_SHA256}, observed ${actualSha}`,
		)
	}
	const text = readFileSync(absolutePath, "utf8")

	const rows: FrozenRosterRow[] = []
	let currentFamily: RosterFamily | undefined
	for (const line of text.split("\n")) {
		const heading = FAMILY_HEADING.exec(line)
		if (heading) {
			currentFamily = heading[1] as RosterFamily
			continue
		}
		// Any other level-2 heading closes the current roster section.
		if (/^##\s+/.test(line)) {
			currentFamily = undefined
			continue
		}
		if (currentFamily === undefined) {
			continue
		}
		const row = parseRosterRowLine(line, currentFamily)
		if (row) {
			rows.push(row)
		}
	}

	assertExactBijection(rows)

	const countsByFamily = {} as Record<RosterFamily, number>
	for (const family of Object.keys(FROZEN_FAMILY_COUNTS) as RosterFamily[]) {
		countsByFamily[family] = rows.filter((row) => row.family === family).length
	}

	return {
		schemaVersion: ROSTER_SCHEMA_VERSION,
		sourcePath: FROZEN_CORRESPONDENCE_PATH,
		sourceSha256: actualSha,
		rows,
		countsByFamily,
	}
}

/** The frozen keys in document order — the ONLY admitted key space. */
export function frozenCaseKeys(roster: FrozenRoster): readonly string[] {
	return roster.rows.map((row) => row.caseKey)
}

/** The frozen discriminator key for a mutant id, or undefined. */
export function discriminatorKeyForMutant(
	roster: FrozenRoster,
	mutantKey: string,
): string | undefined {
	return roster.rows.find((row) => row.mutantKeys.includes(mutantKey))?.caseKey
}

/**
 * CLI: extract the exact roster and emit the machine-readable document.
 *
 *   bun <this file> [--out <path>] [--root <repoRoot>]
 *
 * The extraction PROVES the bijection; it never repairs it. A divergence
 * exits non-zero with the integrity reason.
 */
if (import.meta.main) {
	const args = process.argv.slice(2)
	const flag = (name: string): string | undefined => {
		const index = args.indexOf(name)
		return index >= 0 ? args[index + 1] : undefined
	}
	const root = flag("--root") ?? process.cwd()
	const sourcePath = `${root}/${FROZEN_CORRESPONDENCE_PATH}`
	try {
		const roster = extractFrozenRoster(sourcePath)
		const document = {
			schemaVersion: roster.schemaVersion,
			sourcePath: roster.sourcePath,
			sourceSha256: roster.sourceSha256,
			bijection: {
				expectedTotal: FROZEN_TOTAL_KEYS,
				extractedTotal: roster.rows.length,
				countsByFamily: roster.countsByFamily,
				expectedFamilyCounts: FROZEN_FAMILY_COUNTS,
				distinctKeys: new Set(roster.rows.map((row) => row.caseKey)).size,
			},
			rows: roster.rows,
		}
		const serialized = `${JSON.stringify(document, null, 2)}\n`
		const out = flag("--out")
		if (out !== undefined) {
			await Bun.write(out, serialized)
			console.log(
				`[lri01c2-roster] OK — ${roster.rows.length}/${FROZEN_TOTAL_KEYS} frozen keys extracted, bijection proven, sha256 ${roster.sourceSha256} -> ${out}`,
			)
		} else {
			console.log(serialized)
		}
	} catch (error) {
		if (error instanceof RosterIntegrityError) {
			console.error(`[lri01c2-roster] INTEGRITY FAILURE: ${error.message}`)
			process.exit(1)
		}
		throw error
	}
}
