// ACT-CLINEMM-IWAD-01-C10 (C9 P1b/W1) — COMPILED RUNTIME CORRESPONDENCE COMPARATOR.
// ACT-CLINEMM-IWAD-01-C11 — STRICT ADMISSION CORRECTION (C10-1).
//
// Compares the COMPILED verified C7 `EnsureInitialC7` output over the MEASURED
// runtime rows against the independently observed runtime facts of the same
// rows. A mutation/ablation or a missing row must be REJECTED.
//
// C11 bounded correction (qualification-only) closes the two executably
// reproduced C10-1 defects:
//   * the oracle map silently OVERWROTE duplicate ids (last-wins) and never
//     rejected a duplicate row — the oracle is now parsed into an ORDERED list
//     whose ids must be DISTINCT and exactly equal to the frozen roster;
//   * `corpus.declaredRoster` was read but NEVER validated — it is now required
//     to be a distinct string array exactly equal to the frozen roster, and the
//     population must be complete (no missing/extra/reorder/paired deletion).
// The oracle parser additionally rejects unknown/duplicate fields, malformed
// values, non-bool flags, duplicate envelopes and trailing/leading data.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
// Usage: bun iwad01c10.runtime-comparison.ts <corpus.json> <oracle-stdout.txt> <receipt.json> \
//          [--corpus-sha256 <hex>] [--oracle-sha256 <hex>]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

// C14 — independent declared ordered rosters (frozen; never derived from output).
const DECLARED_ROSTER = [
	"R-F4A-P1",
	"R-F4A-P2",
	"R-F4C-bind",
	"R-F4D-owned",
	"R-N1",
	"R-N2",
	"R-F4B-refusal",
	"R-F4B-repeat-same-round",
	"R-F4B-repeat-next-round",
	"R-F4B-positive-replay",
	"R-F4C-independent-bindings",
	"R-F4C-stale-foreign",
	"R-F4C-cancel",
] as const

const DECLARED_SYNTHETIC_ROSTER = [
	"R-F4CQ-absent-binding",
	"R-F4CQ-foreign-binding",
	"R-F4CQ-stale-binding",
	"R-F4CQ-wrong-proposed",
	"R-F4CQ-outcome-owner-mismatch",
	"R-F4CQ-readback-owner-mismatch",
	"R-F4CQ-readback-revision-mismatch",
	"R-F4CQ-refused-vs-committed",
] as const

const EXPECTED_ORACLE_ROSTER: readonly string[] = [...DECLARED_ROSTER, ...DECLARED_SYNTHETIC_ROSTER]
const CORPUS_SCHEMA = "iwad01c14.runtime.corpus.v1"

function optArg(name: string): string | undefined {
	const i = process.argv.indexOf(`--${name}`)
	if (i < 0 || i + 1 >= process.argv.length) return undefined
	return process.argv[i + 1]
}

const positional = process.argv
	.slice(2)
	.filter((a, i, arr) => !a.startsWith("--") && (i === 0 || !arr[i - 1]!.startsWith("--")))
const [corpusPath, oraclePath, receiptPath] = positional
if (!corpusPath || !oraclePath || !receiptPath) {
	throw new Error(
		"usage: <corpus.json> <oracle-stdout.txt> <receipt.json> [--corpus-sha256 <hex>] [--oracle-sha256 <hex>]",
	)
}
const sha256 = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

const corpusText = readFileSync(corpusPath, "utf8")
const oracleText = readFileSync(oraclePath, "utf8")
const fails: string[] = []

// Provenance binding (custody, NOT a substitute for the semantic roster witness).
if (optArg("corpus-sha256") !== undefined) {
	const expected = optArg("corpus-sha256")!
	const actual = sha256(corpusText)
	if (actual !== expected) fails.push(`corpus provenance sha256 mismatch: got ${actual} expected ${expected}`)
}
if (optArg("oracle-sha256") !== undefined) {
	const expected = optArg("oracle-sha256")!
	const actual = sha256(oracleText)
	if (actual !== expected) fails.push(`oracle provenance sha256 mismatch: got ${actual} expected ${expected}`)
}

// ---------------------------------------------------------------------------
// Corpus admission — strict envelope, strict declared roster, strict rows.
// ---------------------------------------------------------------------------
let corpusDoc: {
	schema?: unknown
	declaredRoster?: unknown
	rows?: unknown
	declaredSyntheticRoster?: unknown
	syntheticRows?: unknown
} = {}
try {
	corpusDoc = JSON.parse(corpusText) as typeof corpusDoc
} catch (e) {
	fails.push(`corpus parse error: ${(e as Error).message}`)
}
if (corpusDoc.schema !== CORPUS_SCHEMA) fails.push(`corpus schema ${String(corpusDoc.schema)}`)

// declaredRoster MUST be a distinct string array exactly equal to the frozen
// independent roster (the C10 defect: it was read but never validated).
if (!Array.isArray(corpusDoc.declaredRoster)) {
	fails.push("corpus declaredRoster missing or not an array")
} else {
	const declared = corpusDoc.declaredRoster as unknown[]
	if (!declared.every((v) => typeof v === "string" && (v as string).length > 0)) {
		fails.push("corpus declaredRoster must be non-empty strings")
	} else {
		const declaredStrings = declared as string[]
		if (new Set(declaredStrings).size !== declaredStrings.length) {
			fails.push(`corpus declaredRoster has duplicate ids: ${JSON.stringify(declaredStrings)}`)
		}
		if (JSON.stringify(declaredStrings) !== JSON.stringify(DECLARED_ROSTER)) {
			fails.push(
				`corpus declaredRoster mismatch: got ${JSON.stringify(declaredStrings)} expected ${JSON.stringify(DECLARED_ROSTER)}`,
			)
		}
	}
}

const rows = Array.isArray(corpusDoc.rows) ? (corpusDoc.rows as Array<Record<string, unknown>>) : []
if (!Array.isArray(corpusDoc.rows)) fails.push("corpus rows missing or not an array")
const corpusIds = rows.map((r) => (typeof r === "object" && r !== null ? (r.rowId as unknown) : undefined))
if (!corpusIds.every((v) => typeof v === "string" && (v as string).length > 0)) {
	fails.push("corpus row missing non-empty string rowId")
}
const corpusIdStrings = corpusIds as string[]
if (new Set(corpusIdStrings).size !== corpusIdStrings.length) {
	fails.push(`corpus has duplicate rowId: ${JSON.stringify(corpusIdStrings)}`)
}
if (JSON.stringify(corpusIdStrings) !== JSON.stringify(DECLARED_ROSTER)) {
	fails.push(`corpus roster mismatch: got ${JSON.stringify(corpusIdStrings)} expected ${JSON.stringify(DECLARED_ROSTER)}`)
}

// C14 — SEPARATELY DECLARED invalid-receipt qualification controls.
if (!Array.isArray(corpusDoc.declaredSyntheticRoster)) {
	fails.push("corpus declaredSyntheticRoster missing or not an array")
} else {
	const declared = corpusDoc.declaredSyntheticRoster as unknown[]
	if (!declared.every((v) => typeof v === "string" && (v as string).length > 0)) {
		fails.push("corpus declaredSyntheticRoster must be non-empty strings")
	} else {
		const declaredStrings = declared as string[]
		if (new Set(declaredStrings).size !== declaredStrings.length) {
			fails.push(`corpus declaredSyntheticRoster has duplicate ids: ${JSON.stringify(declaredStrings)}`)
		}
		if (JSON.stringify(declaredStrings) !== JSON.stringify(DECLARED_SYNTHETIC_ROSTER)) {
			fails.push(
				`corpus declaredSyntheticRoster mismatch: got ${JSON.stringify(declaredStrings)} expected ${JSON.stringify(DECLARED_SYNTHETIC_ROSTER)}`,
			)
		}
	}
}
const syntheticRows = Array.isArray(corpusDoc.syntheticRows)
	? (corpusDoc.syntheticRows as Array<Record<string, unknown>>)
	: []
if (!Array.isArray(corpusDoc.syntheticRows)) fails.push("corpus syntheticRows missing or not an array")
const syntheticIds = syntheticRows.map((r) => (typeof r === "object" && r !== null ? (r.rowId as unknown) : undefined))
if (!syntheticIds.every((v) => typeof v === "string" && (v as string).length > 0)) {
	fails.push("corpus synthetic row missing non-empty string rowId")
}
const syntheticIdStrings = syntheticIds as string[]
if (new Set(syntheticIdStrings).size !== syntheticIdStrings.length) {
	fails.push(`corpus has duplicate synthetic rowId: ${JSON.stringify(syntheticIdStrings)}`)
}
if (JSON.stringify(syntheticIdStrings) !== JSON.stringify(DECLARED_SYNTHETIC_ROSTER)) {
	fails.push(
		`corpus synthetic roster mismatch: got ${JSON.stringify(syntheticIdStrings)} expected ${JSON.stringify(DECLARED_SYNTHETIC_ROSTER)}`,
	)
}


interface OracleFields {
	id: string
	genuine: boolean
	select: string
	attempted: boolean
	credited: string
	admits: boolean
}
const ORACLE_KEYS = ["id", "genuine", "select", "attempted", "credited", "admits"] as const
const oracleRows: OracleFields[] = []

// ---------------------------------------------------------------------------
// Oracle admission — strict ordered parse; duplicate ids are REJECTED (never
// last-wins), duplicate envelopes rejected, trailing/leading data rejected.
// ---------------------------------------------------------------------------
const lines = oracleText.split(/\r?\n/)
const begins = lines.reduce<number[]>((acc, l, i) => (l === "IWAD01C10_RUNTIME_ROWS_BEGIN" ? [...acc, i] : acc), [])
const ends = lines.reduce<number[]>((acc, l, i) => (l === "IWAD01C10_RUNTIME_ROWS_END" ? [...acc, i] : acc), [])
if (begins.length !== 1 || ends.length !== 1) {
	fails.push(`oracle envelope: expected exactly one BEGIN and one END marker (got ${begins.length}/${ends.length})`)
} else {
	const begin = begins[0]!
	const end = ends[0]!
	if (end < begin) {
		fails.push("oracle envelope: END before BEGIN")
	} else {
		for (const l of lines.slice(0, begin)) {
			if (l.trim() !== "") {
				fails.push("oracle envelope: unexpected data before BEGIN")
				break
			}
		}
		for (const l of lines.slice(end + 1)) {
			if (l.trim() !== "") {
				fails.push("oracle envelope: unexpected trailing data after END")
				break
			}
		}
		for (let i = begin + 1; i < end; i++) {
			const line = lines[i]!
			if (line.trim() === "") continue
			if (!line.startsWith("IWAD01C10|")) {
				fails.push(`oracle row malformed (bad prefix) at line ${i + 1}: ${JSON.stringify(line)}`)
				continue
			}
			const fields: Record<string, string> = {}
			let ok = true
			for (const part of line.split("|").slice(1)) {
				const eq = part.indexOf("=")
				if (eq <= 0) {
					fails.push(`oracle row malformed field at line ${i + 1}: ${JSON.stringify(part)}`)
					ok = false
					break
				}
				const k = part.slice(0, eq)
				const v = part.slice(eq + 1)
				if (k in fields) {
					fails.push(`oracle row duplicate field ${k} at line ${i + 1}`)
					ok = false
					break
				}
				fields[k] = v
			}
			if (!ok) continue
			for (const k of Object.keys(fields)) {
				if (!(ORACLE_KEYS as readonly string[]).includes(k)) {
					fails.push(`oracle row unknown field ${JSON.stringify(k)} at line ${i + 1}`)
					ok = false
				}
			}
			for (const k of ORACLE_KEYS) {
				if (!(k in fields)) {
					fails.push(`oracle row missing required field ${k} at line ${i + 1}`)
					ok = false
				}
			}
			if (!ok) continue
			const asBool = (k: string): boolean | null => {
				if (fields[k] === "true") return true
				if (fields[k] === "false") return false
				fails.push(`oracle row non-bool ${k}=${String(fields[k])} at line ${i + 1}`)
				return null
			}
			const genuine = asBool("genuine")
			const attempted = asBool("attempted")
			const admits = asBool("admits")
			if (genuine === null || attempted === null || admits === null) continue
			const select = fields.select!
			if (!(select === "none" || select === "ambiguous" || /^unique:.+$/.test(select))) {
				fails.push(`oracle row invalid select=${JSON.stringify(select)} at line ${i + 1}`)
				continue
			}
			const credited = fields.credited!
			if (!(credited === "none" || /^owner:.+$/.test(credited))) {
				fails.push(`oracle row invalid credited=${JSON.stringify(credited)} at line ${i + 1}`)
				continue
			}
			if (fields.id!.length === 0) {
				fails.push(`oracle row empty id at line ${i + 1}`)
				continue
			}
			oracleRows.push({ id: fields.id!, genuine, select, attempted, credited, admits })
		}
	}
}
// Distinct oracle ids (the C10 defect: duplicate ids were silently overwritten).
{
	const seen = new Set<string>()
	for (const o of oracleRows) {
		if (seen.has(o.id)) fails.push(`oracle has duplicate id ${o.id}`)
		seen.add(o.id)
	}
}
if (JSON.stringify(oracleRows.map((o) => o.id)) !== JSON.stringify(EXPECTED_ORACLE_ROSTER)) {
	fails.push(
		`oracle roster mismatch: got ${JSON.stringify(oracleRows.map((o) => o.id))} expected ${JSON.stringify(EXPECTED_ORACLE_ROSTER)}`,
	)
}
const oracle: Record<string, OracleFields> = Object.fromEntries(oracleRows.map((o) => [o.id, o]))

function ownerTag(v: string | null | undefined): string {
	return v === null || v === undefined ? "none" : `owner:${v}`
}

const perRow: Array<Record<string, unknown>> = []
for (const row of rows) {
	const id = row.rowId as string
	const o = oracle[id]
	if (!o) continue
	const admissions = (row.admissions ?? []) as Array<{ toolName: string; skipped: boolean; ownerAtAdmission: string | null }>
	const gitAdmission = admissions.find((a) => a.toolName === "inspect_git")
	if (!gitAdmission) fails.push(`${id}: no inspect_git admission observed`)
	const observedOwner = (row.committedActiveItemId ?? null) as string | null
	// C11 (C10-2): `attempted` is the ACTUAL host-owned selection ATTEMPT
	// (invocation), NEVER inferred solely from a successful commit: a genuine
	// kernel-refused attempt commits nothing yet still latches the model. The
	// field is mandatory; its absence is a failure, not a silent false.
	const attemptsRaw = row.hostAllocationAttempts
	if (typeof attemptsRaw !== "number" || !Number.isInteger(attemptsRaw) || attemptsRaw < 0) {
		fails.push(`${id}: missing/invalid hostAllocationAttempts (attempt semantics require the actual attempt)`)
	}
	// C14 — `attempted` is the observed LATCH state after this row's
	// consideration (behaviourally established by the witness), NOT merely
	// "a successful commit happened". A pre-latched repeated boundary carries
	// `latchBefore=true`/`latchAfter=true` with zero new invocations. The field
	// is mandatory on C14 rows; absence falls back to the C11 invocation
	// semantics only for legacy rows that do not carry it.
	const latchBeforeRaw = row.latchBefore
	const latchAfterRaw = row.latchAfter
	if (typeof latchBeforeRaw !== "boolean" || typeof latchAfterRaw !== "boolean") {
		fails.push(`${id}: missing/invalid latchBefore/latchAfter (observed pre/post latch state required)`)
	}
	const attemptsPositive =
		typeof attemptsRaw === "number" && Number.isInteger(attemptsRaw) && attemptsRaw > 0
	const observedAttempted = typeof latchAfterRaw === "boolean" ? latchAfterRaw : attemptsPositive
	const observedAdmits = gitAdmission ? gitAdmission.skipped === false : false
	const observedGenuine = row.beforeStateGenuineInitial === true
	const observedSelect = row.selectedCandidate === null || row.selectedCandidate === undefined
		? "none"
		: `unique:${String(row.selectedCandidate)}`

	// C15 — REPLAY-WINDOW integrity. A replay delta is only evidence when the
	// observation window was PROVEN active: the installed production method WAS the
	// named observer wrapper AND that wrapper had already observed a legitimate
	// invocation. A counter that cannot observe the replay is not evidence. (Closes
	// the C14 defect where `selectItem` was restored BEFORE the replay.)
	const replayObs = (row.extraObservations as Record<string, unknown> | undefined)?.replay as
		| Record<string, unknown>
		| null
		| undefined
	if (replayObs != null) {
		if (replayObs.observerInstalledAtReplayStart !== true) {
			fails.push(`${id}: replay observation window NOT proven active at replay start (observer method identity)`)
		}
		if (replayObs.observerInstalledAtReplayEnd !== true) {
			fails.push(`${id}: replay observation window NOT proven active at replay end (observer method identity)`)
		}
		if (replayObs.wrapperObservedLegitimateInvocation !== true) {
			fails.push(`${id}: replay wrapper never observed a legitimate invocation (a blind counter is not evidence)`)
		}
	}
	// C15 — NEXT-round IDENTITY integrity. A no-receiving consideration must carry
	// the ACTUAL later canonical turn identity (never the pinned first round) and
	// ABSENT receiving (never the original first-turn receipt).
	if (row.receivingAbsentForConsideration === true) {
		if (row.receivingBinding != null) {
			fails.push(`${id}: no-receiving consideration carries a receivingBinding (repeats the original receipt)`)
		}
		const turns = (((row.extraObservations as Record<string, unknown> | undefined)?.canonicalTurnIdentities ??
			[]) as Array<{ runId: string | null; round: number | null }>) ?? []
		const firstTurn = turns.length > 0 ? turns[0]! : null
		const actualNextTurn = turns.length > 1 ? turns[turns.length - 1]! : null
		const eb = row.expectedBinding as { runId?: string | null; round?: number | null } | null | undefined
		if (actualNextTurn === null) {
			fails.push(`${id}: no actual next canonical turn identity was observed for a next-round consideration`)
		} else if (eb == null || eb.round !== actualNextTurn.round || eb.runId !== actualNextTurn.runId) {
			fails.push(
				`${id}: expectedBinding does not match the actual next canonical turn (got round=${String(eb?.round)} run=${String(eb?.runId)} expected round=${String(actualNextTurn.round)} run=${String(actualNextTurn.runId)})`,
			)
		}
		if (firstTurn !== null && actualNextTurn !== null && actualNextTurn.round === firstTurn.round) {
			fails.push(`${id}: next-round identity is not distinct from the first round`)
		}
	}

	const checks: Array<[string, string, string]> = [
		["genuine", String(o.genuine), String(observedGenuine)],
		["select", o.select, observedSelect],
		["attempted", String(o.attempted), String(observedAttempted)],
		["credited", o.credited, ownerTag(observedOwner)],
		["admits", String(o.admits), String(observedAdmits)],
	]
	const rowFails: string[] = []
	for (const [field, modeled, observed] of checks) {
		if (modeled !== observed) rowFails.push(`${field}: modeled=${modeled} observed=${observed}`)
	}
	for (const f of rowFails) fails.push(`${id}: ${f}`)
	perRow.push({ rowId: id, modeled: o, observed: { genuine: observedGenuine, select: observedSelect, attempted: observedAttempted, credited: ownerTag(observedOwner), admits: observedAdmits }, verdict: rowFails.length === 0 ? "MATCH" : "MISMATCH", failures: rowFails })
}

// ---------------------------------------------------------------------------
// C14 — SEPARATELY DECLARED invalid-receipt qualification controls.
// Mathematical controls over a REAL committed before-state projection with
// explicitly SYNTHETIC receipt inputs. The expected modeled outcome is derived
// from the UNCHANGED C7 contract per controlKind (never from the oracle output):
// a genuine single-root initial image with IWAD enabled and an UNLATCHED first
// consideration MUST latch (attempted=true) and MUST NOT credit any owner when
// the receipt is invalid — so the work-plane admission predicate is false.
// ---------------------------------------------------------------------------
interface BindShape {
	sessionId: string
	taskId: string
	activation: number
	runId: string
	round: number
}
function bindShape(value: unknown): BindShape | null {
	if (typeof value !== "object" || value === null) return null
	const o = value as Record<string, unknown>
	if (typeof o.sessionId !== "string" || typeof o.taskId !== "string") return null
	if (typeof o.activation !== "number" || !Number.isInteger(o.activation) || o.activation < 0) return null
	if (typeof o.runId !== "string") return null
	if (typeof o.round !== "number" || !Number.isInteger(o.round) || o.round < 0) return null
	return { sessionId: o.sessionId, taskId: o.taskId, activation: o.activation, runId: o.runId, round: o.round }
}
const syntheticPerRow: Array<Record<string, unknown>> = []
for (const row of syntheticRows) {
	const id = row.rowId as string
	const o = oracle[id]
	if (!o) continue
	const rowFails: string[] = []
	if (row.evidenceClass !== "SYNTHETIC_INVALID_RECEIPT") {
		rowFails.push(`evidenceClass=${String(row.evidenceClass)} (expected SYNTHETIC_INVALID_RECEIPT)`)
	}
	const kind = row.controlKind
	if (typeof kind !== "string") rowFails.push("missing controlKind")
	const proj = row.beforeStateProjection as Record<string, unknown> | undefined
	if (proj === undefined) {
		rowFails.push("missing beforeStateProjection")
	} else {
		const items = proj.items as Array<Record<string, unknown>> | undefined
		if (proj.statusKind !== "initialized" || proj.revision !== 1 || proj.activeItemId !== null || proj.suspended !== false) {
			rowFails.push("beforeStateProjection is not a genuine initial image")
		}
		if (!Array.isArray(items) || items.length !== 1 || items[0]?.itemId !== "root" || items[0]?.state !== "in_progress") {
			rowFails.push("beforeStateProjection is not the single-root initial image")
		}
	}
	const expected = bindShape(row.expectedBinding)
	const sr = row.syntheticReceipt as Record<string, unknown> | undefined
	const receiptBind = bindShape(sr?.bind)
	if (expected === null) rowFails.push("missing/invalid expectedBinding")
	if (sr === undefined || sr === null) rowFails.push("missing syntheticReceipt")
	if (receiptBind === null) rowFails.push("missing/invalid syntheticReceipt.bind")
	const sameBind = expected !== null && receiptBind !== null && JSON.stringify(expected) === JSON.stringify(receiptBind)
	if (kind === "absent_binding") {
		if (sameBind) rowFails.push("control input is not an absent binding")
	} else if (kind === "foreign_binding") {
		if (expected === null || receiptBind === null || receiptBind.sessionId === expected.sessionId) {
			rowFails.push("control input is not a foreign-session binding")
		}
	} else if (kind === "stale_binding") {
		if (expected === null || receiptBind === null) {
			rowFails.push("missing binding")
		} else if (
			receiptBind.sessionId !== expected.sessionId ||
			(receiptBind.taskId === expected.taskId &&
				receiptBind.activation === expected.activation &&
				receiptBind.runId === expected.runId &&
				receiptBind.round === expected.round)
		) {
			rowFails.push("control input is not a stale same-session binding")
		}
	} else if (kind === "wrong_proposed") {
		if (!sr || sr.proposed === "root") rowFails.push("control input is not a wrong proposed candidate")
	} else if (kind === "outcome_owner_mismatch") {
		if (!sr || sr.outcomeOwner === sr.proposed) rowFails.push("control input does not mismatch the outcome owner")
	} else if (kind === "readback_owner_mismatch") {
		if (!sr || sr.readbackOwner === sr.proposed) rowFails.push("control input does not mismatch the readback owner")
	} else if (kind === "readback_revision_mismatch") {
		if (!sr || sr.outcomeRevision === sr.readbackRevision) rowFails.push("control input does not mismatch readback revision")
	} else if (kind === "refused_vs_committed") {
		if (!sr || sr.disposition !== "refused") rowFails.push("control input is not a refused disposition")
	} else {
		rowFails.push(`unknown controlKind ${String(kind)}`)
	}
	const expectedModeled: OracleFields = {
		id,
		genuine: true,
		select: "unique:root",
		attempted: true,
		credited: "none",
		admits: false,
	}
	const checks: Array<[string, string, string]> = [
		["genuine", String(o.genuine), String(expectedModeled.genuine)],
		["select", o.select, expectedModeled.select],
		["attempted", String(o.attempted), String(expectedModeled.attempted)],
		["credited", o.credited, expectedModeled.credited],
		["admits", String(o.admits), String(expectedModeled.admits)],
	]
	for (const [field, modeled, exp] of checks) {
		if (modeled !== exp) rowFails.push(`${field}: modeled=${modeled} expected=${exp}`)
	}
	for (const f of rowFails) fails.push(`${id}: ${f}`)
	syntheticPerRow.push({
		rowId: id,
		controlKind: kind,
		evidenceClass: row.evidenceClass,
		modeled: o,
		expected: expectedModeled,
		verdict: rowFails.length === 0 ? "MATCH" : "MISMATCH",
		failures: rowFails,
	})
}

const verdict = fails.length === 0 ? "GREEN" : "RED"
const receipt = {
	schema: "iwad01c14.runtime.comparison.receipt.v1",
	verdict,
	declaredRoster: DECLARED_ROSTER,
	declaredSyntheticRoster: DECLARED_SYNTHETIC_ROSTER,
	corpusSha256: sha256(corpusText),
	oracleSha256: sha256(oracleText),
	rowCount: perRow.length,
	perRow,
	syntheticRowCount: syntheticPerRow.length,
	syntheticPerRow,
	failures: fails,
}
writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8")
console.log(JSON.stringify({ verdict, rowCount: perRow.length, failureCount: fails.length }))
if (fails.length > 0) {
	for (const f of fails) console.error(`  ${f}`)
	process.exit(1)
}
process.exit(0)
