/**
 * ACT-CLINEMM-OPD-01-C9-C2-C19-PQ-IMPLEMENTATION-FIRST-AND-FORMAL-EXECUTABLE-CLOSURE-01
 * — STRICT FAIL-CLOSED C19 Pq correspondence comparator (schema v1).
 *
 * Reads ONLY the two RAW artefacts (the freshly compiled C19 oracle stdout and
 * the real-witness stdout) and never copies an expected constant into an
 * observed row. It declares its own INDEPENDENT ordered roster, typed field
 * schema, closed enum vocabularies, per-row numeric invariants and the RAW
 * identity predicates, and it FAILS CLOSED on: duplicate row id, duplicate
 * field key (including the same value), missing/extra row, wrong roster order,
 * wrong field order, wrong type, out-of-enum value, undeclared field,
 * malformed line, identity collapse, and any semantic value mismatch.
 *
 * The roster is ORDERED and CHRONOLOGICAL. The comparator NEVER sorts: a
 * reordered raw capture is a REFUSAL, never a repair.
 *
 * Usage (bun):
 *   bun opd01c9c2c19.pq-correspondence-comparator.ts <expected.raw> <observed.raw>
 * Exit 0 = GREEN (every required row executed + every field matched), 1 = RED.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 */
import { readFileSync } from "node:fs"

// =====================================================================
// THE INDEPENDENT ORDERED Pq ROSTER (contract-declared, frozen BEFORE the
// qualification execution). The order IS the required chronology.
// =====================================================================
const ROSTER: readonly string[] = [
	"PQ_00_INITIAL",
	"PQ_01_ACTIVATED",
	"PQ_02_BOUND",
	"PQ_03_QUESTION_PENDING",
	"PQ_04_WAIT",
	"PQ_05_RESPONSE_PRELUDE",
	"PQ_06_QUESTION_CONSUMED",
	"PQ_07_ANSWER_PRODUCED",
	"PQ_08_ANSWER_CONSUMED",
	"PQ_09_TERMINAL_ADMITTED",
	"PQ_10_SETTLED",
]

const ROW_PREFIX = "opd01c9c2c19:"
const EXPECT_BEGIN = "OPD01C9C2C19_EXPECTED_ROWS_BEGIN"
const EXPECT_END = "OPD01C9C2C19_EXPECTED_ROWS_END"
const OBS_BEGIN = "OPD01C9C2C19_OBSERVED_ROWS_BEGIN"
const OBS_END = "OPD01C9C2C19_OBSERVED_ROWS_END"
const RAW_OBS_PREFIX = "OPD01C9C2C19_RAW_OBSERVATIONS|"

// =====================================================================
// CLOSED VOCABULARIES
// =====================================================================
const WRITER_VOCAB = new Set([
	"none",
	"unknown-legacy-writer",
	"controller-epoch-transition-reseed",
	"task-start-init-task",
	"interaction-handle-ask-question",
	"controller-ask-response",
	"interaction-resolve-ask-question",
	"session-event-turn-complete-resumable-straggler-preserve",
])
const PHASE_VOCAB = new Set([
	"idle",
	"streaming",
	"awaiting_approval",
	"awaiting_followup",
	"completed",
	"resumable",
	"error",
])
const ANSWER_CLASS_VOCAB = new Set(["none", "matches-actual-resolved", "mismatch"])
const CONSUMER_MATCH_VOCAB = new Set(["none", "correlated", "mismatch"])
const ADMIT_VOCAB = new Set(["none", "admitted", "rejected"])
const STATUS_VOCAB = new Set(["SNAPSHOT", "NOT_REACHED", "REACHED"])
const SETTLED_BRANCH_VOCAB = new Set([
	"none",
	"ordinary-awaiting-followup",
	"awaiting-followup",
	"completed",
	"interrupted-resumable",
	"containment-failed-resumable",
	"error",
	"mixed",
])

// =====================================================================
// THE FROZEN ORDERED FIELD SCHEMA (37 fields, exact order).
// =====================================================================
type FieldType = "nat" | "bool" | "string" | "enum" | "writers"

interface FieldSpec {
	name: string
	type: FieldType
	vocab?: ReadonlySet<string>
}

const FIELDS: ReadonlyArray<FieldSpec> = [
	{ name: "status", type: "enum", vocab: STATUS_VOCAB },
	{ name: "ownerBound", type: "bool" },
	{ name: "ownerOcc", type: "nat" },
	{ name: "pending", type: "bool" },
	{ name: "gen", type: "nat" },
	{ name: "dispOcc", type: "nat" },
	{ name: "phase", type: "enum", vocab: PHASE_VOCAB },
	{ name: "writer", type: "enum", vocab: WRITER_VOCAB },
	{ name: "normWrites", type: "nat" },
	{ name: "wlog", type: "writers" },
	{ name: "anchorTsPresent", type: "bool" },
	{ name: "askSlot", type: "nat" },
	{ name: "askPublished", type: "nat" },
	{ name: "feedbackPublished", type: "nat" },
	{ name: "askResolutions", type: "nat" },
	{ name: "approvalSlot", type: "nat" },
	{ name: "approvalRequests", type: "nat" },
	{ name: "approvalResolutions", type: "nat" },
	{ name: "executor", type: "nat" },
	{ name: "askToolCalls", type: "nat" },
	{ name: "askToolOutcomes", type: "nat" },
	{ name: "answerClass", type: "enum", vocab: ANSWER_CLASS_VOCAB },
	{ name: "consumerMatch", type: "enum", vocab: CONSUMER_MATCH_VOCAB },
	{ name: "registered", type: "bool" },
	{ name: "listenersTotal", type: "nat" },
	{ name: "authorityListeners", type: "nat" },
	{ name: "emitted", type: "nat" },
	{ name: "fanoutInvocations", type: "nat" },
	{ name: "authorityDeliveries", type: "nat" },
	{ name: "admit", type: "enum", vocab: ADMIT_VOCAB },
	{ name: "settlements", type: "nat" },
	{ name: "settledWriters", type: "writers" },
	{ name: "settledBranch", type: "enum", vocab: SETTLED_BRANCH_VOCAB },
	{ name: "phaseOnlyTerminalWrites", type: "nat" },
	{ name: "iterationsStarted", type: "nat" },
	{ name: "dispatchStart", type: "nat" },
	{ name: "dispatchSend", type: "nat" },
]

const FIELD_NAMES = FIELDS.map((f) => f.name)

// =====================================================================
// PER-ROW NUMERIC / SEMANTIC INVARIANTS (production-observable floors).
// Every one is derived from the qualified contract, never from a golden row.
// =====================================================================
interface RowInvariant {
	id: string
	field: string
	check: (v: string | number | boolean) => boolean
	describe: string
}

function series(
	indices: number[],
	field: string,
	check: (v: string | number | boolean) => boolean,
	describe: string,
): RowInvariant[] {
	return indices.map((i) => ({ id: ROSTER[i], field, check, describe }))
}

const ALL_ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

const INVARIANTS: ReadonlyArray<RowInvariant> = [
	// NO command approval and NO command executor authority anywhere in Pq.
	...series(ALL_ROWS, "approvalSlot", (v) => v === 0, "approvalSlot == 0 (no command approval slot)"),
	...series(ALL_ROWS, "approvalRequests", (v) => v === 0, "approvalRequests == 0 (no approval gate reached)"),
	...series(ALL_ROWS, "approvalResolutions", (v) => v === 0, "approvalResolutions == 0 (none resolved)"),
	...series(ALL_ROWS, "executor", (v) => v === 0, "executor == 0 (no command executor admitted)"),
	// Host dispatch is conserved: none before activation, exactly one after.
	{ id: ROSTER[0], field: "dispatchStart", check: (v) => v === 0, describe: "dispatchStart == 0 before activation" },
	{ id: ROSTER[0], field: "dispatchSend", check: (v) => v === 0, describe: "dispatchSend == 0 before activation" },
	...series([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "dispatchStart", (v) => v === 1, "dispatchStart == 1 (conserved)"),
	...series([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "dispatchSend", (v) => v === 1, "dispatchSend == 1 (conserved)"),
	// The live question slot: installed before publication, cleared once.
	...series([0, 1, 2], "askSlot", (v) => v === 0, "askSlot == 0 before the question"),
	...series([3, 4, 5], "askSlot", (v) => v === 1, "askSlot == 1 while the question is live"),
	...series([6, 7, 8, 9, 10], "askSlot", (v) => v === 0, "askSlot == 0 after the single consumption"),
	...series([0, 1, 2], "askPublished", (v) => v === 0, "askPublished == 0 before publication"),
	...series([3, 4, 5, 6, 7, 8, 9, 10], "askPublished", (v) => v === 1, "askPublished == 1 (one publication)"),
	...series([0, 1, 2], "askToolCalls", (v) => v === 0, "askToolCalls == 0 before the tool call"),
	...series([3, 4, 5, 6, 7, 8, 9, 10], "askToolCalls", (v) => v === 1, "askToolCalls == 1 (one call)"),
	...series([0, 1, 2, 3, 4, 5], "feedbackPublished", (v) => v === 0, "feedbackPublished == 0 before the answer"),
	...series([6, 7, 8, 9, 10], "feedbackPublished", (v) => v === 1, "feedbackPublished == 1 (one user_feedback)"),
	...series([0, 1, 2, 3, 4, 5, 6], "askResolutions", (v) => v === 0, "askResolutions == 0 before delivery"),
	...series([7, 8, 9, 10], "askResolutions", (v) => v === 1, "askResolutions == 1 (one resolution)"),
	...series([0, 1, 2, 3, 4, 5, 6], "askToolOutcomes", (v) => v === 0, "askToolOutcomes == 0 before the outcome"),
	...series([7, 8, 9, 10], "askToolOutcomes", (v) => v === 1, "askToolOutcomes == 1 (one genuine outcome)"),
	...series([0, 1, 2, 3, 4, 5, 6], "answerClass", (v) => v === "none", "answerClass == none before delivery"),
	...series(
		[7, 8, 9, 10],
		"answerClass",
		(v) => v === "matches-actual-resolved",
		"answerClass == matches-actual-resolved (real resolved answer)",
	),
	...series(
		[0, 1, 2, 3, 4, 5, 6, 7],
		"consumerMatch",
		(v) => v === "none",
		"consumerMatch == none before the next request",
	),
	...series(
		[8, 9, 10],
		"consumerMatch",
		(v) => v === "correlated",
		"consumerMatch == correlated (independent consumption)",
	),
	// The interactive question wait is EXECUTED but is NOT a settlement.
	...series([0, 1, 2], "settlements", (v) => v === 0, "settlements == 0 before the terminal"),
	...series([3, 4, 5, 6, 7, 8, 9], "settlements", (v) => v === 0, "settlements == 0 (wait is not a settlement)"),
	{ id: ROSTER[10], field: "settlements", check: (v) => v === 1, describe: "settlements == 1 (ONE effective settlement)" },
	...series([0, 1, 2, 3, 4, 5, 6, 7, 8], "admit", (v) => v === "none", "admit == none before the admission"),
	...series([9, 10], "admit", (v) => v === "admitted", "admit == admitted (accepted owner occurrence)"),
	...series([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "settledBranch", (v) => v === "none", "settledBranch == none"),
	{
		id: ROSTER[10],
		field: "settledBranch",
		check: (v) => v === "ordinary-awaiting-followup",
		describe: "settledBranch == ordinary-awaiting-followup (source-mapped branch)",
	},
	// Owner / generation chord.
	...series([0, 1], "ownerBound", (v) => v === false, "ownerBound == false before the bind"),
	...series([2, 3, 4, 5, 6, 7, 8, 9, 10], "ownerBound", (v) => v === true, "ownerBound == true after the bind"),
	...series([0, 1], "ownerOcc", (v) => v === 0, "ownerOcc == 0 before the bind"),
	...series([2, 3, 4, 5, 6, 7, 8, 9, 10], "ownerOcc", (v) => v === 11, "ownerOcc == 11 (the accepted owner A)"),
	{ id: ROSTER[0], field: "gen", check: (v) => v === 0, describe: "gen == 0 before activation" },
	{ id: ROSTER[1], field: "gen", check: (v) => v === 1, describe: "gen == 1 at activation" },
	...series([2, 3, 4, 5, 6, 7, 8, 9, 10], "gen", (v) => v === 2, "gen == 2 (conserved across the answer)"),
	...series([0, 2, 3, 4, 5, 6, 7, 8, 9, 10], "pending", (v) => v === false, "pending == false"),
	{ id: ROSTER[1], field: "pending", check: (v) => v === true, describe: "pending == true at activation" },
	// The committed-write chord.
	{ id: ROSTER[0], field: "normWrites", check: (v) => v === 0, describe: "normWrites == 0" },
	{ id: ROSTER[1], field: "normWrites", check: (v) => v === 2, describe: "normWrites == 2 at activation" },
	{ id: ROSTER[2], field: "normWrites", check: (v) => v === 2, describe: "normWrites == 2 at bind" },
	{ id: ROSTER[3], field: "normWrites", check: (v) => v === 3, describe: "normWrites == 3 at the ask publication" },
	{ id: ROSTER[4], field: "normWrites", check: (v) => v === 3, describe: "normWrites == 3 at the deterministic wait" },
	{ id: ROSTER[5], field: "normWrites", check: (v) => v === 4, describe: "normWrites == 4 at the canonical prelude" },
	{ id: ROSTER[6], field: "normWrites", check: (v) => v === 5, describe: "normWrites == 5 at the consumption" },
	...series([7, 8, 9], "normWrites", (v) => v === 5, "normWrites == 5 (no new write)"),
	{ id: ROSTER[10], field: "normWrites", check: (v) => v === 6, describe: "normWrites == 6 at the settlement" },
	...series([0, 1, 2], "phaseOnlyTerminalWrites", (v) => v === 0, "phaseOnlyTerminalWrites == 0 before publication"),
	...series(
		[3, 4, 5, 6, 7, 8, 9],
		"phaseOnlyTerminalWrites",
		(v) => v === 1,
		"phaseOnlyTerminalWrites == 1 (the ask publication write only)",
	),
	{ id: ROSTER[10], field: "phaseOnlyTerminalWrites", check: (v) => v === 2, describe: "phaseOnlyTerminalWrites == 2" },
	...series([0, 1], "emitted", (v) => v === 0, "emitted == 0 before the bind"),
	...series([2, 3, 4, 5, 6, 7], "emitted", (v) => v === 1, "emitted == 1 (the first iteration)"),
	...series([8, 9, 10], "emitted", (v) => v === 2, "emitted == 2 (the same-run continuation)"),
	...series([0, 1], "authorityListeners", (v) => v === 0, "authorityListeners == 0 before the bind"),
	...series([2, 3, 4, 5, 6, 7, 8, 9, 10], "authorityListeners", (v) => v === 1, "authorityListeners == 1"),
	...series([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "settledWriters", (v) => v === "", "settledWriters == '' before settlement"),
	{
		id: ROSTER[10],
		field: "settledWriters",
		check: (v) => v === "session-event-turn-complete-resumable-straggler-preserve",
		describe: "settledWriters == the source-mapped yield writer",
	},
]

// =====================================================================
// PARSE + VALIDATE ONE RAW ROW LINE. Fails closed on anything unexpected.
// =====================================================================
interface ParsedRow {
	id: string
	values: Record<string, string>
	order: string[]
}

type ParseResult = { ok: true; row: ParsedRow } | { ok: false; problem: string }

function parseRowLine(line: string): ParseResult {
	if (!line.startsWith(ROW_PREFIX)) {
		return { ok: false, problem: `row does not carry the Pq prefix: ${line.slice(0, 60)}` }
	}
	const body = line.slice(ROW_PREFIX.length)
	const segments = body.split("|")
	if (segments.length === 0) return { ok: false, problem: "malformed row: no segments" }
	const id = segments[0]
	if (id.length === 0) return { ok: false, problem: "malformed row: empty id" }
	const values: Record<string, string> = {}
	const order: string[] = []
	for (let i = 1; i < segments.length; i++) {
		const seg = segments[i]
		const eq = seg.indexOf("=")
		if (eq <= 0) return { ok: false, problem: `malformed field segment '${seg}' in ${id}` }
		const key = seg.slice(0, eq)
		const value = seg.slice(eq + 1)
		if (Object.prototype.hasOwnProperty.call(values, key)) {
			// DUPLICATE FIELD KEY — including the SAME value. Always a refusal.
			return { ok: false, problem: `duplicate field key '${key}' in ${id}` }
		}
		if (!FIELD_NAMES.includes(key)) return { ok: false, problem: `undeclared field '${key}' in ${id}` }
		values[key] = value
		order.push(key)
	}
	return { ok: true, row: { id, values, order } }
}

type FieldCheck = { ok: true; value: string | number | boolean } | { ok: false; problem: string }

function checkField(spec: FieldSpec, raw: string, id: string): FieldCheck {
	if (spec.type === "nat") {
		if (!/^(0|[1-9][0-9]*)$/.test(raw)) {
			return { ok: false, problem: `field '${spec.name}' in ${id} is not a nat: '${raw}'` }
		}
		return { ok: true, value: Number(raw) }
	}
	if (spec.type === "bool") {
		if (raw !== "true" && raw !== "false") {
			return { ok: false, problem: `field '${spec.name}' in ${id} is not a bool: '${raw}'` }
		}
		return { ok: true, value: raw === "true" }
	}
	if (spec.type === "writers") {
		if (raw === "") return { ok: true, value: "" }
		const parts = raw.split(",")
		for (const p of parts) {
			if (!WRITER_VOCAB.has(p)) {
				return { ok: false, problem: `writer '${p}' in '${spec.name}' of ${id} is out of vocabulary` }
			}
		}
		return { ok: true, value: raw }
	}
	if (spec.type === "enum") {
		if (spec.vocab === undefined || !spec.vocab.has(raw)) {
			return { ok: false, problem: `field '${spec.name}' in ${id} is out of vocabulary: '${raw}'` }
		}
		return { ok: true, value: raw }
	}
	return { ok: true, value: raw }
}

// =====================================================================
// PARSE A DELIMITED ROW BLOCK FROM A RAW LOG. Never sorts, never repairs.
// =====================================================================
interface BlockParse {
	ok: boolean
	problem?: string
	rows: ParsedRow[]
	rawRowLines: number
}

function parseBlock(log: string, begin: string, end: string): BlockParse {
	const lines = log.split(/\r?\n/)
	let inBlock = false
	let sawBegin = false
	let sawEnd = false
	const rows: ParsedRow[] = []
	let rawRowLines = 0
	for (const rawLine of lines) {
		const line = rawLine.trim()
		if (line === begin) {
			if (sawBegin) return { ok: false, problem: `duplicate ${begin}`, rows, rawRowLines }
			sawBegin = true
			inBlock = true
			continue
		}
		if (line === end) {
			inBlock = false
			sawEnd = true
			continue
		}
		if (!inBlock) continue
		if (line.length === 0) continue
		rawRowLines += 1
		const parsed = parseRowLine(line)
		if (!parsed.ok) return { ok: false, problem: parsed.problem, rows, rawRowLines }
		rows.push(parsed.row)
	}
	if (!sawBegin) return { ok: false, problem: `missing ${begin}`, rows: [], rawRowLines: 0 }
	if (!sawEnd) return { ok: false, problem: `missing ${end}`, rows, rawRowLines }
	return { ok: true, rows, rawRowLines }
}

interface RosterCheck {
	ok: boolean
	problem?: string
}

/**
 * EXACT, ORDERED, DUPLICATE-AWARE roster validation. The raw capture order IS
 * the required chronology: it is validated, never sorted.
 */
function validateRoster(rows: ParsedRow[], label: string): RosterCheck {
	if (rows.length === 0) return { ok: false, problem: `${label}: zero rows` }
	const seen = new Map<string, number>()
	for (const row of rows) {
		if (!ROSTER.includes(row.id)) return { ok: false, problem: `${label}: unknown row id ${row.id}` }
		const c = (seen.get(row.id) ?? 0) + 1
		seen.set(row.id, c)
		if (c > 1) return { ok: false, problem: `${label}: duplicate row id ${row.id}` }
	}
	const missing = ROSTER.filter((r) => !seen.has(r))
	if (missing.length > 0) return { ok: false, problem: `${label}: missing rows ${missing.join(",")}` }
	if (rows.length !== ROSTER.length) return { ok: false, problem: `${label}: extra rows (${rows.length})` }
	for (let i = 0; i < ROSTER.length; i++) {
		if (rows[i].id !== ROSTER[i]) {
			return { ok: false, problem: `${label}: chronology violated at ${i}: raw ${rows[i].id}, required ${ROSTER[i]}` }
		}
	}
	return { ok: true }
}

// =====================================================================
// THE RAW-IDENTITY PREDICATES. Validated from the OBSERVED raw JSON BEFORE any
// row comparison. Zero rows/fields are consumed for an identity refusal.
// =====================================================================
interface RawIdentity {
	ok: boolean
	problem?: string
	facts: Record<string, string | number | boolean>
}

function asRecord(v: unknown): Record<string, unknown> | undefined {
	return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
}

function nonEmptyString(v: unknown): v is string {
	return typeof v === "string" && v.length > 0
}

/**
 * DUPLICATE-AWARE raw JSON key scan. `JSON.parse` is last-write-wins, so a
 * duplicated key in the RAW_OBSERVATIONS record would silently overwrite the
 * first value. This minimal scanner walks the object structure and reports the
 * FIRST duplicated key (same OR different value) so the comparator can refuse
 * BEFORE any row/field is consumed.
 */
function findDuplicateJsonKey(text: string): string | undefined {
	let i = 0
	const n = text.length
	const stack: Array<{ kind: "object"; keys: Set<string> } | { kind: "array" }> = []
	const skipWs = (): void => {
		while (i < n && /\s/.test(text[i] as string)) i++
	}
	const readString = (): string => {
		i++ // opening quote
		let out = ""
		while (i < n) {
			const ch = text[i] as string
			if (ch === "\\") {
				out += ch + (text[i + 1] ?? "")
				i += 2
				continue
			}
			if (ch === '"') {
				i++
				return out
			}
			out += ch
			i++
		}
		return out
	}
	while (i < n) {
		const ch = text[i] as string
		if (ch === '"') {
			const s = readString()
			let j = i
			while (j < n && /\s/.test(text[j] as string)) j++
			const top = stack[stack.length - 1]
			if (top !== undefined && top.kind === "object" && text[j] === ":") {
				if (top.keys.has(s)) return s
				top.keys.add(s)
			}
			continue
		}
		if (ch === "{") {
			stack.push({ kind: "object", keys: new Set<string>() })
			i++
			continue
		}
		if (ch === "[") {
			stack.push({ kind: "array" })
			i++
			continue
		}
		if (ch === "}" || ch === "]") {
			stack.pop()
			i++
			continue
		}
		skipWs()
		if (i < n && text[i] === ch) i++
	}
	return undefined
}

function validateRawIdentity(rawJson: string): RawIdentity {
	const duplicateKey = findDuplicateJsonKey(rawJson)
	if (duplicateKey !== undefined) {
		return { ok: false, problem: `duplicate raw JSON key '${duplicateKey}' in the raw observations`, facts: {} }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(rawJson)
	} catch (error) {
		return { ok: false, problem: `raw observations are not valid JSON: ${String(error)}`, facts: {} }
	}
	const raw = asRecord(parsed)
	if (raw === undefined) return { ok: false, problem: "raw observations are not an object", facts: {} }

	const runId = raw.runId
	const activeSessionId = raw.activeSessionId
	const toolCallId = raw.toolCallId
	const submittedAnswerText = raw.submittedAnswerText
	if (!nonEmptyString(runId)) return { ok: false, problem: "raw runId absent", facts: {} }
	if (!nonEmptyString(activeSessionId)) return { ok: false, problem: "raw activeSessionId absent", facts: {} }
	if (!nonEmptyString(toolCallId)) return { ok: false, problem: "raw toolCallId absent", facts: {} }
	if (!nonEmptyString(submittedAnswerText)) return { ok: false, problem: "raw submittedAnswerText absent", facts: {} }
	// IDENTITY COLLAPSE: run / session / tool identities are DISTINCT.
	if (runId === activeSessionId || runId === toolCallId || activeSessionId === toolCallId) {
		return { ok: false, problem: "identity collapse: runId/activeSessionId/toolCallId are not distinct", facts: {} }
	}
	const facts: Record<string, string | number | boolean> = { runId, activeSessionId, toolCallId, submittedAnswerText }

	// ---- the genuine pending question -----------------------------------
	const qi = raw.questionInvocations
	if (!Array.isArray(qi) || qi.length !== 1) {
		const n = Array.isArray(qi) ? qi.length : "non-array"
		return { ok: false, problem: `raw questionInvocations must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const q0 = asRecord(qi[0])
	if (q0 === undefined) return { ok: false, problem: "raw questionInvocations[0] is not an object", facts }
	if (!nonEmptyString(q0.question)) return { ok: false, problem: "raw question text absent", facts }
	const qOpts = q0.options
	if (!Array.isArray(qOpts) || qOpts.length < 2 || qOpts.length > 5) {
		return { ok: false, problem: "raw question options are not a 2..5 option array", facts }
	}
	if (q0.question !== raw.questionText) return { ok: false, problem: "raw question text differs from the stimulus", facts }
	if (JSON.stringify(qOpts) !== JSON.stringify(raw.questionOptions)) {
		return { ok: false, problem: "raw question options differ from the stimulus", facts }
	}

	// ---- the ACTUAL resolved answer (independently observed) ------------
	const qr = raw.questionResolutions
	if (!Array.isArray(qr) || qr.length !== 1) {
		const n = Array.isArray(qr) ? qr.length : "non-array"
		return { ok: false, problem: `raw questionResolutions must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const a0 = asRecord(qr[0])
	if (a0 === undefined) return { ok: false, problem: "raw questionResolutions[0] is not an object", facts }
	if (a0.answerType !== "string") return { ok: false, problem: "the resolved answer is not a string", facts }
	if (a0.answer !== submittedAnswerText) {
		return { ok: false, problem: "the ACTUAL resolved answer differs from the submitted text", facts }
	}
	if (a0.nonEmptyText !== true) return { ok: false, problem: "the resolved answer is not a nonempty text", facts }
	if (a0.slotClearedAtReturn !== true) {
		return { ok: false, problem: "the question slot was not cleared at the resolver return", facts }
	}

	// ---- the ask / feedback publications --------------------------------
	const askPub = asRecord(raw.askMessagePublication)
	if (askPub === undefined) return { ok: false, problem: "raw askMessagePublication absent", facts }
	if (askPub.count !== 1) return { ok: false, problem: "askMessagePublication.count is not 1", facts }
	const fbPub = asRecord(raw.feedbackPublication)
	if (fbPub === undefined) return { ok: false, problem: "raw feedbackPublication absent", facts }
	if (fbPub.count !== 1) return { ok: false, problem: "feedbackPublication.count is not 1", facts }
	if (!Array.isArray(fbPub.texts) || fbPub.texts.length !== 1 || fbPub.texts[0] !== submittedAnswerText) {
		return { ok: false, problem: "feedbackPublication text does not carry the resolved answer", facts }
	}
	return validateRawIdentityPart2(raw, facts, runId, activeSessionId, toolCallId, submittedAnswerText, askPub, fbPub)
}

/** The second half of the C19 RAW-IDENTITY predicates. */
function validateRawIdentityPart2(
	raw: Record<string, unknown>,
	facts: Record<string, string | number | boolean>,
	runId: string,
	activeSessionId: string,
	toolCallId: string,
	submittedAnswerText: string,
	askPub: Record<string, unknown>,
	fbPub: Record<string, unknown>,
): RawIdentity {
	// ---- the ask_question tool invocation and its genuine outcome --------
	const calls = raw.askToolCalls
	if (!Array.isArray(calls) || calls.length !== 1) {
		const n = Array.isArray(calls) ? calls.length : "non-array"
		return { ok: false, problem: `raw askToolCalls must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const c0 = asRecord(calls[0])
	if (c0 === undefined) return { ok: false, problem: "raw askToolCalls[0] is not an object", facts }
	if (c0.runId !== runId) return { ok: false, problem: "ask_question tool call runId does not correlate", facts }
	if (c0.sessionId !== activeSessionId) {
		return { ok: false, problem: "ask_question tool call sessionId does not correlate", facts }
	}
	if (c0.iteration !== 1) return { ok: false, problem: "ask_question tool call iteration is not 1", facts }
	const callInput = asRecord(c0.input)
	if (callInput === undefined) return { ok: false, problem: "ask_question tool call input absent", facts }
	if (callInput.question !== raw.questionText) return { ok: false, problem: "tool call question differs", facts }

	const outcomes = raw.askToolOutcomes
	if (!Array.isArray(outcomes) || outcomes.length !== 1) {
		const n = Array.isArray(outcomes) ? outcomes.length : "non-array"
		return { ok: false, problem: `raw askToolOutcomes must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const o0 = asRecord(outcomes[0])
	if (o0 === undefined) return { ok: false, problem: "raw askToolOutcomes[0] is not an object", facts }
	if (o0.toolCallId !== toolCallId) return { ok: false, problem: "outcome toolCallId does not correlate", facts }
	if (o0.toolName !== "ask_question") return { ok: false, problem: "outcome toolName is not ask_question", facts }
	if (o0.isError !== false) return { ok: false, problem: "the question tool-finished outcome is an error", facts }
	if (o0.runId !== runId) return { ok: false, problem: "outcome runId does not correlate", facts }
	if (o0.iteration !== 1) return { ok: false, problem: "outcome iteration is not 1", facts }
	if (o0.messageRole !== "tool") return { ok: false, problem: "outcome message.role is not tool", facts }
	if (o0.toolResultParts !== 1) return { ok: false, problem: "outcome tool-result part count is not 1", facts }
	if (o0.correlated !== true) return { ok: false, problem: "the outcome is not correlated to the resolved answer", facts }
	if (o0.outputText !== submittedAnswerText) {
		return { ok: false, problem: "outcome payload does not carry the actual resolved answer", facts }
	}
	if (!nonEmptyString(o0.messageId)) return { ok: false, problem: "outcome message id absent", facts }

	// ---- the INDEPENDENT next-request consumer --------------------------
	const consumers = raw.consumerObservations
	if (!Array.isArray(consumers) || consumers.length !== 1) {
		const n = Array.isArray(consumers) ? consumers.length : "non-array"
		return { ok: false, problem: `raw consumerObservations must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const k0 = asRecord(consumers[0])
	if (k0 === undefined) return { ok: false, problem: "raw consumerObservations[0] is not an object", facts }
	if (k0.toolCallId !== toolCallId) return { ok: false, problem: "consumer toolCallId does not correlate", facts }
	if (k0.toolName !== "ask_question") return { ok: false, problem: "consumer toolName does not correlate", facts }
	if (k0.outputText !== o0.outputText) {
		return { ok: false, problem: "consumer payload differs from the produced outcome", facts }
	}
	if (k0.messageId !== o0.messageId) {
		return { ok: false, problem: "consumer message id does not match the producer message id", facts }
	}
	if (k0.messageRole !== "tool") return { ok: false, problem: "consumer message.role is not tool", facts }
	if (k0.matchingParts !== 1) return { ok: false, problem: "consumer matching tool-result part count is not 1", facts }
	if (k0.requestIndex !== 1) return { ok: false, problem: "consumer requestIndex is not the second request", facts }
	if (k0.correlation !== "correlated") return { ok: false, problem: "consumer correlation is not correlated", facts }
	if (typeof o0.seq !== "number" || typeof k0.seq !== "number" || !(k0.seq > o0.seq)) {
		return { ok: false, problem: "the consumer observation does not follow the produced outcome", facts }
	}
	// keep the ask/feedback publication facts referenced (never dropped silently)
	facts.askMessages = typeof askPub.count === "number" ? askPub.count : -1
	facts.feedbackMessages = typeof fbPub.count === "number" ? fbPub.count : -1
	return validateRawIdentityConserved(raw, facts, runId, activeSessionId, toolCallId, submittedAnswerText)
}

/** The conserved-authority half of the C19 RAW-IDENTITY predicates. */
function validateRawIdentityConserved(
	raw: Record<string, unknown>,
	facts: Record<string, string | number | boolean>,
	runId: string,
	_activeSessionId: string,
	_toolCallId: string,
	_submittedAnswerText: string,
): RawIdentity {
	// ---- conserved host dispatch ----------------------------------------
	const before = asRecord(raw.hostDispatchBeforeAnswer)
	const final = asRecord(raw.finalSessionDispatch)
	if (before === undefined || final === undefined) {
		return { ok: false, problem: "raw dispatch observations absent", facts }
	}
	if (before.start !== 1 || before.send !== 1) {
		return { ok: false, problem: "host dispatch before the answer is not (1,1)", facts }
	}
	if (final.start !== before.start || final.send !== before.send) {
		return { ok: false, problem: "host dispatch changed across the answer (extra send/start)", facts }
	}
	// ---- the accepted-owner authority and terminal admission ------------
	if (raw.runStatus !== "completed") return { ok: false, problem: "runStatus is not completed", facts }
	if (raw.conservedOwnerRunId !== runId) return { ok: false, problem: "the accepted owner run was not conserved", facts }
	if (raw.conservedPendingStart !== false) {
		return { ok: false, problem: "conservedPendingStart is not false", facts }
	}
	if (raw.admittedTerminalOccurrence !== runId) {
		return { ok: false, problem: "the admitted terminal occurrence is not the accepted owner", facts }
	}
	if (raw.approvalRequests !== 0 || raw.approvalResolutions !== 0 || raw.executorAdmissions !== 0) {
		return { ok: false, problem: "an approval request/resolution or executor admission occurred", facts }
	}
	if (!Array.isArray(raw.timeouts) || raw.timeouts.length !== 0) {
		return { ok: false, problem: "raw timeouts must be empty", facts }
	}
	if (raw.modelRequestCount !== 2) {
		return { ok: false, problem: "modelRequestCount is not 2 (question turn + continuation)", facts }
	}
	if (raw.postSettlementCaptured !== true) {
		return { ok: false, problem: "postSettlementCaptured is not true", facts }
	}
	const verdicts = raw.terminalAdmissionVerdicts
	if (!Array.isArray(verdicts) || verdicts.length !== 1) {
		const n = Array.isArray(verdicts) ? verdicts.length : "non-array"
		return { ok: false, problem: `raw terminalAdmissionVerdicts must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const v0 = asRecord(verdicts[0])
	if (v0 === undefined) return { ok: false, problem: "raw terminalAdmissionVerdicts[0] is not an object", facts }
	if (v0.authorized !== true || v0.incomingOccurrence !== runId) {
		return { ok: false, problem: "the terminal admission verdict is not the accepted owner", facts }
	}
	const eff = raw.effectiveSettlements
	if (!Array.isArray(eff) || eff.length !== 1) {
		const n = Array.isArray(eff) ? eff.length : "non-array"
		return { ok: false, problem: `raw effectiveSettlements must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const e0 = asRecord(eff[0])
	if (e0 === undefined) return { ok: false, problem: "raw effectiveSettlements[0] is not an object", facts }
	if (e0.writer !== "session-event-turn-complete-resumable-straggler-preserve") {
		return { ok: false, problem: "the effective settlement writer is not the source-mapped yield writer", facts }
	}
	if (e0.phase !== "awaiting_followup") return { ok: false, problem: "settlement phase is not awaiting_followup", facts }
	if (e0.branch !== "ordinary-awaiting-followup") {
		return { ok: false, problem: "settlement branch is not ordinary-awaiting-followup", facts }
	}
	if (e0.occurrenceClass !== 11) {
		return { ok: false, problem: "settlement occurrence class is not the accepted owner", facts }
	}
	if (e0.pauseReasonAbsent !== true) {
		return { ok: false, problem: "settlement unexpectedly carries a pause reason", facts }
	}
	return validateRawIdentityWrites(raw, facts)
}

/** The committed-write-sequence and boundary-order half of the identity predicates. */
function validateRawIdentityWrites(
	raw: Record<string, unknown>,
	facts: Record<string, string | number | boolean>,
): RawIdentity {
	const writes = raw.committedWrites
	if (!Array.isArray(writes) || writes.length !== 6) {
		const n = Array.isArray(writes) ? writes.length : "non-array"
		return { ok: false, problem: `raw committedWrites must have EXACTLY SIX entries (got ${n})`, facts }
	}
	const expectedWriters = [
		"controller-epoch-transition-reseed",
		"task-start-init-task",
		"interaction-handle-ask-question",
		"controller-ask-response",
		"interaction-resolve-ask-question",
		"session-event-turn-complete-resumable-straggler-preserve",
	]
	const expectedPhases = ["idle", "streaming", "awaiting_followup", "streaming", "streaming", "awaiting_followup"]
	for (let i = 0; i < expectedWriters.length; i++) {
		const w = asRecord(writes[i])
		if (w === undefined) return { ok: false, problem: `raw committedWrites[${i}] is not an object`, facts }
		if (w.writer !== expectedWriters[i]) {
			return {
				ok: false,
				problem: `committed write ${i} writer is '${String(w.writer)}', not '${expectedWriters[i]}'`,
				facts,
			}
		}
		if (w.phase !== expectedPhases[i]) {
			return {
				ok: false,
				problem: `committed write ${i} phase is '${String(w.phase)}', not '${expectedPhases[i]}'`,
				facts,
			}
		}
	}
	// the ask publication carries an anchor ts; the resolver/prelude writes do not
	const w2 = asRecord(writes[2])
	const w4 = asRecord(writes[4])
	if (w2 === undefined || w4 === undefined) {
		return { ok: false, problem: "raw committedWrites[2]/[4] are not objects", facts }
	}
	if (typeof w2.rawSeq !== "number" || typeof w4.rawSeq !== "number" || !(w4.rawSeq > w2.rawSeq)) {
		return { ok: false, problem: "the resolver write does not follow the ask publication write", facts }
	}
	const ids = raw.boundaryIdsCaptured
	if (!Array.isArray(ids) || JSON.stringify(ids) !== JSON.stringify(ROSTER)) {
		return { ok: false, problem: "raw boundaryIdsCaptured does not equal the frozen roster order", facts }
	}
	// the question was genuinely live BEFORE the tool outcome (installation precedes
	// publication precedes resolution precedes outcome): the emitted ordinals must be
	// strictly increasing across the question lifecycle.
	const inv = asRecord((raw.questionInvocations as unknown[])[0])
	const res = asRecord((raw.questionResolutions as unknown[])[0])
	const out = asRecord((raw.askToolOutcomes as unknown[])[0])
	if (inv === undefined || res === undefined || out === undefined) {
		return { ok: false, problem: "raw question lifecycle observations absent", facts }
	}
	if (
		typeof inv.seq !== "number" ||
		typeof res.seq !== "number" ||
		typeof out.seq !== "number" ||
		!(inv.seq < res.seq) ||
		!(res.seq < out.seq)
	) {
		return { ok: false, problem: "the question invocation/resolution/outcome ordinals are not strictly ordered", facts }
	}
	return { ok: true, facts }
}

// =====================================================================
// CANONICALISE + COMPARE. Every field of every row is checked for presence,
// DECLARED ORDER, type, vocabulary, invariant then exact equality.
// =====================================================================
interface RowOutcome {
	id: string
	comparedFields: number
	passedFields: number
	problems: string[]
}

interface ComparisonReport {
	ok: boolean
	problems: string[]
	requiredRows: number
	executedRows: number
	comparedRows: number
	passedRows: number
	requiredFields: number
	comparedFields: number
	passedFields: number
	rows: RowOutcome[]
}

function canonicaliseRow(row: ParsedRow): { ok: true; values: Map<string, string> } | { ok: false; problem: string } {
	// DECLARED ORDER: the raw field order must be the frozen schema order.
	if (row.order.length !== FIELD_NAMES.length) {
		return { ok: false, problem: `${row.id}: field count ${row.order.length} != ${FIELD_NAMES.length}` }
	}
	for (let i = 0; i < FIELD_NAMES.length; i++) {
		if (row.order[i] !== FIELD_NAMES[i]) {
			return { ok: false, problem: `${row.id}: field order violated at ${i}: ${row.order[i]}, required ${FIELD_NAMES[i]}` }
		}
	}
	const values = new Map<string, string>()
	for (const spec of FIELDS) {
		const raw = row.values[spec.name]
		if (raw === undefined) return { ok: false, problem: `${row.id}: missing field '${spec.name}'` }
		const checked = checkField(spec, raw, row.id)
		if (!checked.ok) return { ok: false, problem: checked.problem }
		values.set(spec.name, raw)
		// per-row semantic invariant
		for (const inv of INVARIANTS) {
			if (inv.id !== row.id || inv.field !== spec.name) continue
			if (!inv.check(checked.value)) {
				return { ok: false, problem: `${row.id}: invariant violated for '${spec.name}': ${inv.describe} (observed '${raw}')` }
			}
		}
	}
	return { ok: true, values }
}

function compare(
	expectedRows: ParsedRow[],
	observedRows: ParsedRow[],
): ComparisonReport {
	const problems: string[] = []
	const requiredRows = ROSTER.length
	const requiredFields = requiredRows * FIELD_NAMES.length
	const rows: RowOutcome[] = []
	let executedRows = 0
	let comparedRows = 0
	let passedRows = 0
	let comparedFields = 0
	let passedFields = 0

	for (let i = 0; i < ROSTER.length; i++) {
		const id = ROSTER[i]
		const e = expectedRows[i]
		const o = observedRows[i]
		executedRows += 1
		comparedRows += 1
		const outcome: RowOutcome = { id, comparedFields: 0, passedFields: 0, problems: [] }

		const ce = canonicaliseRow(e)
		const co = canonicaliseRow(o)
		if (!ce.ok) {
			outcome.problems.push(`EXPECTED oracle row invalid: ${ce.problem}`)
			problems.push(`${id}: EXPECTED oracle row invalid: ${ce.problem}`)
			rows.push(outcome)
			continue
		}
		if (!co.ok) {
			outcome.problems.push(`OBSERVED production row invalid: ${co.problem}`)
			problems.push(`${id}: OBSERVED production row invalid: ${co.problem}`)
			rows.push(outcome)
			continue
		}
		for (const spec of FIELDS) {
			comparedFields += 1
			outcome.comparedFields += 1
			const ev = ce.values.get(spec.name)
			const ov = co.values.get(spec.name)
			if (ev !== ov) {
				const p = `${id}: field '${spec.name}' expected '${String(ev)}', observed '${String(ov)}'`
				outcome.problems.push(p)
				problems.push(p)
				continue
			}
			passedFields += 1
			outcome.passedFields += 1
		}
		if (outcome.problems.length === 0) passedRows += 1
		rows.push(outcome)
	}
	return {
		ok: problems.length === 0 && passedRows === requiredRows && passedFields === requiredFields,
		problems,
		requiredRows,
		executedRows,
		comparedRows,
		passedRows,
		requiredFields,
		comparedFields,
		passedFields,
		rows,
	}
}

// =====================================================================
// REFUSAL ACCOUNTING. Every refusal returns the exact predicate and the
// number of rows/fields CONSUMED (which must be zero for a pre-comparison
// refusal).
// =====================================================================
interface Verdict {
	ok: boolean
	reason: string
	reference: "PRECOMPARISON_REFUSAL" | "COMPARED"
	consumedRows: number
	consumedFields: number
	report?: ComparisonReport
	rawFacts?: Record<string, string | number | boolean>
}

function refuse(reason: string): Verdict {
	return { ok: false, reason, reference: "PRECOMPARISON_REFUSAL", consumedRows: 0, consumedFields: 0 }
}

function parseRawObservations(stdout: string): { ok: true; json: string } | { ok: false; problem: string } {
	const lines = stdout.split(/\r?\n/)
	const hits = lines.filter((l) => l.trim().startsWith(RAW_OBS_PREFIX))
	if (hits.length === 0) return { ok: false, problem: "no RAW_OBSERVATIONS record in the observed log" }
	if (hits.length > 1) return { ok: false, problem: `duplicate RAW_OBSERVATIONS record (${hits.length})` }
	const line = hits[0].trim()
	return { ok: true, json: line.slice(RAW_OBS_PREFIX.length) }
}

// =====================================================================
// THE CLI MAIN. Reads exactly two raw artefacts.
// =====================================================================
function main(argv: string[]): number {
	if (argv.length !== 2) {
		process.stderr.write(
			"OPD01C9C2C19_COMPARATOR_VERDICT|ok=false|reason=usage|reference=PRECOMPARISON_REFUSAL|consumedRows=0|consumedFields=0\n",
		)
		return 1
	}
	const [expectedPath, observedPath] = argv
	let expectedRaw: string
	let observedRaw: string
	try {
		expectedRaw = readFileSync(expectedPath, "utf8")
	} catch (error) {
		const v = refuse(`cannot read the expected oracle artefact: ${String(error)}`)
		return emit(v)
	}
	try {
		observedRaw = readFileSync(observedPath, "utf8")
	} catch (error) {
		const v = refuse(`cannot read the observed witness artefact: ${String(error)}`)
		return emit(v)
	}
	return run(expectedRaw, observedRaw)
}

function emit(v: Verdict): number {
	const lines: string[] = []
	lines.push(
		`OPD01C9C2C19_COMPARATOR_VERDICT|ok=${v.ok}|reason=${v.reason}|reference=${v.reference}|consumedRows=${v.consumedRows}|consumedFields=${v.consumedFields}`,
	)
	if (v.rawFacts !== undefined) {
		for (const [k, val] of Object.entries(v.rawFacts)) lines.push(`RAW_FACT|${k}=${String(val)}`)
	}
	if (v.report !== undefined) {
		const r = v.report
		lines.push(
			`OPD01C9C2C19_COMPARATOR_COUNTS|requiredRows=${r.requiredRows}|executedRows=${r.executedRows}|comparedRows=${r.comparedRows}|passedRows=${r.passedRows}|requiredFields=${r.requiredFields}|comparedFields=${r.comparedFields}|passedFields=${r.passedFields}`,
		)
		for (const row of r.rows) {
			lines.push(
				`OPD01C9C2C19_COMPARATOR_ROW|id=${row.id}|comparedFields=${row.comparedFields}|passedFields=${row.passedFields}|problems=${row.problems.length}`,
			)
		}
		const mismatchCount = r.problems.length
		lines.push(`OPD01C9C2C19_COMPARATOR_MISMATCHES|count=${mismatchCount}`)
		for (const p of r.problems) lines.push(`OPD01C9C2C19_COMPARATOR_MISMATCH|${p}`)
	}
	process.stdout.write(`${lines.join("\n")}\n`)
	return v.ok ? 0 : 1
}

function run(expectedRaw: string, observedRaw: string): number {
	// 1) the RAW IDENTITY PREDICATES — evaluated BEFORE any row comparison.
	const obsRawLine = parseRawObservations(observedRaw)
	if (!obsRawLine.ok) return emit(refuse(`observed raw observations unavailable: ${obsRawLine.problem}`))
	const identity = validateRawIdentity(obsRawLine.json)
	if (!identity.ok) {
		const v = refuse(`raw identity predicate failed: ${identity.problem}`)
		v.rawFacts = identity.facts
		return emit(v)
	}
	// 2) the roster blocks. No sorting. No repair.
	const expBlock = parseBlock(expectedRaw, EXPECT_BEGIN, EXPECT_END)
	if (!expBlock.ok) return emit(refuse(`expected oracle block invalid: ${expBlock.problem}`))
	const obsBlock = parseBlock(observedRaw, OBS_BEGIN, OBS_END)
	if (!obsBlock.ok) return emit(refuse(`observed witness block invalid: ${obsBlock.problem}`))
	const expRoster = validateRoster(expBlock.rows, "expected oracle")
	if (!expRoster.ok) return emit(refuse(`expected oracle roster invalid: ${expRoster.problem}`))
	const obsRoster = validateRoster(obsBlock.rows, "observed witness")
	if (!obsRoster.ok) return emit(refuse(`observed witness roster invalid: ${obsRoster.problem}`))
	if (expBlock.rawRowLines !== ROSTER.length || obsBlock.rawRowLines !== ROSTER.length) {
		return emit(
			refuse(
				`raw row line count mismatch (expected ${expBlock.rawRowLines}, observed ${obsBlock.rawRowLines}, required ${ROSTER.length})`,
			),
		)
	}
	// 3) the strict comparison.
	const report = compare(expBlock.rows, obsBlock.rows)
	const verdict: Verdict = {
		ok: report.ok,
		reason: report.ok ? "all_rows_and_fields_equal" : "semantic_mismatch",
		reference: "COMPARED",
		consumedRows: report.comparedRows,
		consumedFields: report.comparedFields,
		report,
		rawFacts: identity.facts,
	}
	return emit(verdict)
}

// Entry guard: run the CLI only when THIS file is the invoked entry point.
// (Works under both bun and node; importing the module never dispatches.)
const invokedEntry = process.argv[1] ?? ""
if (invokedEntry.endsWith("opd01c9c2c19.pq-correspondence-comparator.ts")) {
	process.exitCode = main(process.argv.slice(2))
}

export { compare, parseBlock, parseRowLine, validateRoster, validateRawIdentity }

