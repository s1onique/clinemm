/**
 * ACT-CLINEMM-OPD-01-C9-C2-C17-P-MINUS-DENIED-OUTCOME-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 * — STRICT FAIL-CLOSED C17 P- correspondence comparator (schema v3).
 *
 * Reads ONLY the two RAW artefacts (the freshly compiled C17 oracle stdout and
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
 *   bun opd01c9c2c17.p-minus-correspondence-comparator.ts <expected.raw> <observed.raw>
 * Exit 0 = GREEN (every required row executed + every field matched), 1 = RED.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 */
import { readFileSync } from "node:fs"

// =====================================================================
// THE INDEPENDENT ORDERED P- ROSTER (contract-declared, frozen BEFORE the
// qualification execution). The order IS the required chronology.
// =====================================================================
type RowKind = "SNAPSHOT"

const ROSTER: ReadonlyArray<{ id: string; kind: RowKind }> = [
	{ id: "C16_NEG_00_PRE_ACTIVATION", kind: "SNAPSHOT" },
	{ id: "C16_NEG_01_ACTIVATED", kind: "SNAPSHOT" },
	{ id: "C16_NEG_02_BOUND_A_PRE_APPROVAL", kind: "SNAPSHOT" },
	{ id: "C16_NEG_03_LIVE_APPROVAL_MINTED", kind: "SNAPSHOT" },
	{ id: "C16_NEG_04_NO_RESOLVED_CONSUMED", kind: "SNAPSHOT" },
	{ id: "C16_NEG_05_DENIED_OUTCOME", kind: "SNAPSHOT" },
	{ id: "C16_NEG_06_SAME_RUN_CONTINUATION", kind: "SNAPSHOT" },
	{ id: "C16_NEG_07_TERMINAL_ADMITTED", kind: "SNAPSHOT" },
	{ id: "C16_NEG_08_SETTLED", kind: "SNAPSHOT" },
]

// The p- row prefix is the ACTUAL witness identity (the amended C16 witness).
const ROW_PREFIX = "opd01c9c2c16:"
const EXPECT_BEGIN = "OPD01C9C2C17_EXPECTED_ROWS_BEGIN"
const EXPECT_END = "OPD01C9C2C17_EXPECTED_ROWS_END"
const OBS_BEGIN = "OPD01C9C2C16_OBSERVED_ROWS_BEGIN"
const OBS_END = "OPD01C9C2C16_OBSERVED_ROWS_END"
const RAW_OBS_PREFIX = "OPD01C9C2C16_RAW_OBSERVATIONS|"

// =====================================================================
// CLOSED VOCABULARIES
// =====================================================================
const WRITER_VOCAB = new Set([
	"none",
	"unknown-legacy-writer",
	"task-start-init-task",
	"controller-epoch-transition-reseed",
	"interaction-handle-tool-approval",
	"interaction-resolve-tool-approval-yes-no",
	"controller-ask-response",
	"session-event-turn-complete-resumable-straggler-preserve",
])
const PHASE_VOCAB = new Set(["idle", "streaming", "awaiting_approval", "awaiting_followup", "completed", "resumable", "error"])
const APPROVED_VOCAB = new Set(["none", "yes", "no"])
const ADMIT_VOCAB = new Set(["none", "admitted", "rejected"])
const PRESENCE_VOCAB = new Set(["none", "present"])
const DENIED_TOOL_VOCAB = new Set(["none", "run_commands"])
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
const STATUS_VOCAB = new Set(["SNAPSHOT", "NOT_REACHED", "REACHED"])

// =====================================================================
// THE FROZEN ORDERED FIELD SCHEMA (schema v3). 35 fields:
// the 29-field C16 snapshot schema + the 6 P1.1/P1.3 fields.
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
	{ name: "registered", type: "bool" },
	{ name: "listenersTotal", type: "nat" },
	{ name: "authorityListeners", type: "nat" },
	{ name: "emitted", type: "nat" },
	{ name: "fanoutInvocations", type: "nat" },
	{ name: "authorityDeliveries", type: "nat" },
	{ name: "approvalSlot", type: "nat" },
	{ name: "approvalWriters", type: "nat" },
	{ name: "executor", type: "nat" },
	{ name: "approved", type: "enum", vocab: APPROVED_VOCAB },
	{ name: "resolutions", type: "nat" },
	{ name: "deniedOutcome", type: "enum", vocab: PRESENCE_VOCAB },
	{ name: "deniedTool", type: "enum", vocab: DENIED_TOOL_VOCAB },
	{ name: "admit", type: "enum", vocab: ADMIT_VOCAB },
	{ name: "settlements", type: "nat" },
	{ name: "settledWriters", type: "writers" },
	{ name: "iterationsStarted", type: "nat" },
	{ name: "dispatchStart", type: "nat" },
	{ name: "dispatchSend", type: "nat" },
	{ name: "deniedConsumer", type: "enum", vocab: PRESENCE_VOCAB },
	{ name: "deniedCorrelated", type: "bool" },
	{ name: "deniedIteration", type: "nat" },
	{ name: "settledBranch", type: "enum", vocab: SETTLED_BRANCH_VOCAB },
	{ name: "settledOcc", type: "nat" },
	{ name: "phaseOnlyTerminalWrites", type: "nat" },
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

function invariantSeries(
	indices: number[],
	field: string,
	check: (v: string | number | boolean) => boolean,
	describe: string,
): RowInvariant[] {
	return indices.map((i) => ({ id: ROSTER[i].id, field, check, describe }))
}

const INVARIANTS: ReadonlyArray<RowInvariant> = [
	...invariantSeries([0, 1, 2, 3, 4, 5, 6, 7, 8], "executor", (v) => v === 0, "executor == 0 (a matched NO never admits an executor)"),
	...invariantSeries([1, 2, 3, 4, 5, 6, 7, 8], "dispatchStart", (v) => v === 1, "dispatchStart == 1 (host dispatch conserved)"),
	...invariantSeries([1, 2, 3, 4, 5, 6, 7, 8], "dispatchSend", (v) => v === 1, "dispatchSend == 1 (host dispatch conserved)"),
	...invariantSeries([0, 1, 2, 3, 4], "deniedOutcome", (v) => v === "none", "deniedOutcome == none (no producer outcome before row 05)"),
	...invariantSeries([5, 6, 7, 8], "deniedOutcome", (v) => v === "present", "deniedOutcome == present (genuine producer outcome at row 05 onward)"),
	...invariantSeries([5, 6, 7, 8], "deniedCorrelated", (v) => v === true, "deniedCorrelated == true (tool/run/iteration correlated)"),
	...invariantSeries([5, 6, 7, 8], "deniedIteration", (v) => v === 1, "deniedIteration == 1 (the real iteration of the denied call)"),
	...invariantSeries([0, 1, 2, 3, 4, 5, 6], "deniedConsumer", (v) => v === "none", "deniedConsumer == none (the second request boundary is AFTER row 06)"),
	...invariantSeries([7, 8], "deniedConsumer", (v) => v === "present", "deniedConsumer == present (the denied result reached the next request)"),
	...invariantSeries([0, 1, 2, 3], "resolutions", (v) => v === 0, "resolutions == 0 (no resolution before the matched NO)"),
	...invariantSeries([4, 5, 6, 7, 8], "resolutions", (v) => v === 1, "resolutions == 1 (EXACTLY ONE matched resolution)"),
	...invariantSeries([0, 1, 2, 3, 4, 5, 6, 7], "settlements", (v) => v === 0, "settlements == 0 (no settlement before row 08)"),
	{
		id: "C16_NEG_03_LIVE_APPROVAL_MINTED",
		field: "approvalSlot",
		check: (v) => v === 1001,
		describe: "approvalSlot == 1001 (the real live minted slot)",
	},
	{
		id: "C16_NEG_04_NO_RESOLVED_CONSUMED",
		field: "approvalSlot",
		check: (v) => v === 0,
		describe: "approvalSlot == 0 (the live slot was consumed exactly once)",
	},
	{
		id: "C16_NEG_08_SETTLED",
		field: "settlements",
		check: (v) => v === 1,
		describe: "settlements == 1 (EXACTLY ONE effective settlement)",
	},
	{
		id: "C16_NEG_08_SETTLED",
		field: "settledBranch",
		check: (v) => v === "ordinary-awaiting-followup",
		describe: "settledBranch == ordinary-awaiting-followup (source-mapped branch)",
	},
	{
		id: "C16_NEG_08_SETTLED",
		field: "settledOcc",
		check: (v) => v === 11,
		describe: "settledOcc == 11 (the accepted owner occurrence)",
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
	if (!line.startsWith(ROW_PREFIX)) return { ok: false, problem: `row does not carry the p- prefix: ${line.slice(0, 60)}` }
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
		if (!/^(0|[1-9][0-9]*)$/.test(raw)) return { ok: false, problem: `field '${spec.name}' in ${id} is not a nat: '${raw}'` }
		return { ok: true, value: Number(raw) }
	}
	if (spec.type === "bool") {
		if (raw !== "true" && raw !== "false") return { ok: false, problem: `field '${spec.name}' in ${id} is not a bool: '${raw}'` }
		return { ok: true, value: raw === "true" }
	}
	if (spec.type === "writers") {
		if (raw === "") return { ok: true, value: "" }
		const parts = raw.split(",")
		for (const p of parts) {
			if (!WRITER_VOCAB.has(p)) return { ok: false, problem: `writer '${p}' in '${spec.name}' of ${id} is out of vocabulary` }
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
		if (!ROSTER.some((r) => r.id === row.id)) return { ok: false, problem: `${label}: unknown row id ${row.id}` }
		const c = (seen.get(row.id) ?? 0) + 1
		seen.set(row.id, c)
		if (c > 1) return { ok: false, problem: `${label}: duplicate row id ${row.id}` }
	}
	const missing = ROSTER.filter((r) => !seen.has(r.id)).map((r) => r.id)
	if (missing.length > 0) return { ok: false, problem: `${label}: missing rows ${missing.join(",")}` }
	if (rows.length !== ROSTER.length) return { ok: false, problem: `${label}: extra rows (${rows.length})` }
	for (let i = 0; i < ROSTER.length; i++) {
		if (rows[i].id !== ROSTER[i].id) {
			return { ok: false, problem: `${label}: chronology violated at ${i}: raw ${rows[i].id}, required ${ROSTER[i].id}` }
		}
	}
	return { ok: true }
}

// =====================================================================
// THE RAW-IDENTITY PREDICATES. These are validated from the OBSERVED raw JSON
// BEFORE any row comparison. Zero rows/fields are consumed for an identity
// refusal.
// =====================================================================
interface RawIdentity {
	ok: boolean
	problem?: string
	facts: Record<string, string | number | boolean>
}

function asRecord(v: unknown): Record<string, unknown> | undefined {
	return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
}

function validateRawIdentity(rawJson: string): RawIdentity {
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
	const approvalRequestId = raw.approvalRequestId
	const toolCallId = raw.toolCallId
	if (typeof runId !== "string" || runId.length === 0) return { ok: false, problem: "raw runId absent", facts: {} }
	if (typeof activeSessionId !== "string" || activeSessionId.length === 0) {
		return { ok: false, problem: "raw activeSessionId absent", facts: {} }
	}
	if (typeof approvalRequestId !== "string" || approvalRequestId.length === 0) {
		return { ok: false, problem: "raw approvalRequestId absent", facts: {} }
	}
	if (typeof toolCallId !== "string" || toolCallId.length === 0) {
		return { ok: false, problem: "raw toolCallId absent", facts: {} }
	}
	// IDENTITY COLLAPSE: the run, the approval and the tool identity are DISTINCT.
	if (runId === approvalRequestId || runId === toolCallId || approvalRequestId === toolCallId) {
		return { ok: false, problem: "identity collapse: runId/approvalRequestId/toolCallId are not distinct", facts: {} }
	}
	if (runId === activeSessionId) return { ok: false, problem: "identity collapse: runId == activeSessionId", facts: {} }

	const facts: Record<string, string | number | boolean> = { runId, activeSessionId, approvalRequestId, toolCallId }

	// ---- P1.1 PRODUCER: exactly one genuine correlated producer outcome ----
	const producer = raw.producerOutcomes
	if (!Array.isArray(producer) || producer.length !== 1) {
		const n = Array.isArray(producer) ? producer.length : "non-array"
		return { ok: false, problem: `raw producerOutcomes must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const p0 = asRecord(producer[0])
	if (p0 === undefined) return { ok: false, problem: "raw producerOutcomes[0] is not an object", facts }
	if (p0.toolCallId !== toolCallId) return { ok: false, problem: "producer toolCallId does not correlate", facts }
	if (p0.toolName !== "run_commands") return { ok: false, problem: "producer toolName does not correlate", facts }
	if (p0.isError !== true) return { ok: false, problem: "producer isError is not true", facts }
	if (p0.runId !== runId) return { ok: false, problem: "producer runId does not correlate", facts }
	if (p0.messageRole !== "tool") return { ok: false, problem: "producer message.role is not tool", facts }
	if (p0.toolResultParts !== 1) return { ok: false, problem: "producer tool-result part count is not 1", facts }
	if (p0.iteration !== 1) return { ok: false, problem: "producer iteration is not 1", facts }
	if (p0.rejectionSuffixPresent !== true) {
		return { ok: false, problem: "producer reason lacks the production rejection suffix", facts }
	}
	if (typeof p0.outputError !== "string" || p0.outputError.length === 0) {
		return { ok: false, problem: "producer output.error absent", facts }
	}
	if (typeof p0.messageId !== "string" || p0.messageId.length === 0) {
		return { ok: false, problem: "producer message id absent", facts }
	}
	const producerSeq = p0.captureSeq
	if (typeof producerSeq !== "number") return { ok: false, problem: "producer captureSeq absent", facts }

	// ---- P1.1 CONSUMER: exactly one independent consumer observation ----
	const consumer = raw.consumerObservations
	if (!Array.isArray(consumer) || consumer.length !== 1) {
		const n = Array.isArray(consumer) ? consumer.length : "non-array"
		return { ok: false, problem: `raw consumerObservations must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const c0 = asRecord(consumer[0])
	if (c0 === undefined) return { ok: false, problem: "raw consumerObservations[0] is not an object", facts }
	if (c0.toolCallId !== toolCallId) return { ok: false, problem: "consumer toolCallId does not correlate", facts }
	if (c0.toolName !== "run_commands") return { ok: false, problem: "consumer toolName does not correlate", facts }
	if (c0.isError !== true) return { ok: false, problem: "consumer isError is not true", facts }
	if (c0.messageRole !== "tool") return { ok: false, problem: "consumer message.role is not tool", facts }
	if (c0.messageId !== p0.messageId) {
		return { ok: false, problem: "consumer message id does not match the producer message id", facts }
	}
	if (c0.matchingParts !== 1) return { ok: false, problem: "consumer matching tool-result part count is not 1", facts }
	if (c0.outputError !== p0.outputError) {
		return { ok: false, problem: "consumer output.error differs from the producer reason", facts }
	}
	if (typeof c0.captureSeq !== "number") return { ok: false, problem: "consumer captureSeq absent", facts }
	if (!(c0.captureSeq > producerSeq)) {
		return { ok: false, problem: "the consumer observation does not follow the producer observation", facts }
	}
	return validateRawIdentityPart2(raw, facts, runId, approvalRequestId, toolCallId, p0)
}

/** The second half of the RAW-IDENTITY predicates. */
function validateRawIdentityPart2(
	raw: Record<string, unknown>,
	facts: Record<string, string | number | boolean>,
	runId: string,
	approvalRequestId: string,
	toolCallId: string,
	p0: Record<string, unknown>,
): RawIdentity {
	// ---- P1.2 EXPLICIT TYPED RESOLUTION (false, exactly one, no malformed) ----
	const malformed = raw.malformedApprovals
	if (!Array.isArray(malformed) || malformed.length !== 0) {
		return {
			ok: false,
			problem: "raw malformedApprovals must be empty (a missing boolean may never map to NO)",
			facts,
		}
	}
	const approvals = raw.approvalResults
	if (!Array.isArray(approvals) || approvals.length !== 1) {
		const n = Array.isArray(approvals) ? approvals.length : "non-array"
		return { ok: false, problem: `raw approvalResults must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const a0 = asRecord(approvals[0])
	if (a0 === undefined) return { ok: false, problem: "raw approvalResults[0] is not an object", facts }
	if (a0.approved !== false) return { ok: false, problem: "the resolved approval is not an EXPLICIT false", facts }
	if (a0.approvedType !== "boolean") {
		return { ok: false, problem: "the resolved approved value is not an actual boolean", facts }
	}
	if (a0.resolutionCount !== 1) return { ok: false, problem: "resolutionCount is not 1", facts }
	if (a0.approvalRequestId !== approvalRequestId) {
		return { ok: false, problem: "the resolution does not correlate to the minted approval identity", facts }
	}
	if (a0.toolCallId !== toolCallId) {
		return { ok: false, problem: "the resolution does not correlate to the tool identity", facts }
	}
	if (typeof a0.reason !== "string" || a0.reason.length === 0) {
		return { ok: false, problem: "the resolution reason is absent", facts }
	}
	const producerError = p0.outputError
	if (typeof producerError !== "string" || !producerError.includes(a0.reason)) {
		return { ok: false, problem: "the producer reason does not derive from the resolved denial reason", facts }
	}

	// ---- ZERO EXECUTION through the final measured boundary ----
	const admissions = raw.executorAdmissions
	if (!Array.isArray(admissions) || admissions.length !== 0) {
		return { ok: false, problem: "raw executorAdmissions must be empty", facts }
	}

	// ---- ONE AUTHENTIC TERMINAL ADMISSION for the accepted owner occurrence ----
	const verdicts = raw.terminalAdmissionVerdicts
	if (!Array.isArray(verdicts) || verdicts.length !== 1) {
		return { ok: false, problem: "raw terminalAdmissionVerdicts must have EXACTLY ONE entry", facts }
	}
	const v0 = asRecord(verdicts[0])
	if (v0 === undefined) return { ok: false, problem: "raw terminalAdmissionVerdicts[0] is not an object", facts }
	if (v0.authorized !== true) return { ok: false, problem: "the terminal admission verdict is not authorized", facts }
	if (v0.incomingOccurrence !== runId) {
		return { ok: false, problem: "the admitted terminal occurrence is not the accepted owner occurrence", facts }
	}
	if (raw.admittedTerminalOccurrence !== runId) {
		return { ok: false, problem: "the admitted occurrence binding is absent or foreign", facts }
	}

	// ---- EXACTLY ONE SOURCE-MAPPED EFFECTIVE SETTLEMENT ----
	const effective = raw.effectiveSettlements
	if (!Array.isArray(effective) || effective.length !== 1) {
		const n = Array.isArray(effective) ? effective.length : "non-array"
		return { ok: false, problem: `raw effectiveSettlements must have EXACTLY ONE entry (got ${n})`, facts }
	}
	const e0 = asRecord(effective[0])
	if (e0 === undefined) return { ok: false, problem: "raw effectiveSettlements[0] is not an object", facts }
	if (e0.writer !== "session-event-turn-complete-resumable-straggler-preserve") {
		return { ok: false, problem: "the effective settlement writer is not the source-mapped writer", facts }
	}
	if (e0.phase !== "awaiting_followup") {
		return { ok: false, problem: "the effective settlement phase is not awaiting_followup", facts }
	}
	if (e0.branch !== "ordinary-awaiting-followup") {
		return { ok: false, problem: "the effective settlement branch is not the ordinary branch", facts }
	}
	if (e0.pauseReasonAbsent !== true) {
		return { ok: false, problem: "the ordinary publication must retain an EXPLICITLY absent pause reason", facts }
	}
	if (e0.occurrenceClass !== 11) {
		return { ok: false, problem: "the effective settlement is not bound to the accepted owner occurrence", facts }
	}

	// ---- the run genuinely COMPLETED and no required wait timed out ----
	if (raw.runStatus !== "completed") {
		return { ok: false, problem: `the run did not complete (runStatus=${String(raw.runStatus)})`, facts }
	}
	const timeouts = raw.timeouts
	if (!Array.isArray(timeouts) || timeouts.length !== 0) {
		return { ok: false, problem: "a REQUIRED WAIT timed out (raw timeouts non-empty)", facts }
	}

	// ---- dispatch / authority conservation ----
	const initial = asRecord(raw.initialSessionDispatch)
	const final = asRecord(raw.finalSessionDispatch)
	if (initial === undefined || final === undefined) return { ok: false, problem: "raw dispatch receipts absent", facts }
	if (initial.start !== final.start || initial.send !== final.send) {
		return { ok: false, problem: "host dispatch was not conserved from the matched NO to closure", facts }
	}
	if (raw.conservedOwnerRunId !== runId) {
		return { ok: false, problem: "the accepted owner occurrence was not conserved", facts }
	}
	facts.initialSessionDispatch = JSON.stringify(initial)
	facts.finalSessionDispatch = JSON.stringify(final)
	return { ok: true, facts }
}

/** EXACT prefix + declared-field completeness + frozen field ORDER check. */
function validateRowShape(row: ParsedRow, label: string): RosterCheck {
	const prefix = row.order.slice(0, FIELD_NAMES.length)
	if (row.order.length !== FIELD_NAMES.length) {
		return { ok: false, problem: `${label} ${row.id}: field count ${row.order.length}, required ${FIELD_NAMES.length}` }
	}
	for (let i = 0; i < FIELD_NAMES.length; i++) {
		if (prefix[i] !== FIELD_NAMES[i]) {
			return { ok: false, problem: `${label} ${row.id}: field order violated at ${i}: ${prefix[i]}, required ${FIELD_NAMES[i]}` }
		}
	}
	return { ok: true }
}

interface Verdict {
	ok: boolean
	problems: string[]
	requiredRows: number
	executedRows: number
	comparedRows: number
	passedRows: number
	requiredFields: number
	comparedFields: number
	passedFields: number
	perRowMismatches: Record<string, string[]>
	identityFacts: Record<string, string | number | boolean>
}

function emptyVerdict(): Verdict {
	return {
		ok: false,
		problems: [],
		requiredRows: ROSTER.length,
		executedRows: 0,
		comparedRows: 0,
		passedRows: 0,
		requiredFields: ROSTER.length * FIELD_NAMES.length,
		comparedFields: 0,
		passedFields: 0,
		perRowMismatches: {},
		identityFacts: {},
	}
}

/**
 * THE STRICT COMPARISON.
 *   1. identity predicates from the RAW observation JSON (ZERO rows consumed /
 *      ZERO fields compared on refusal);
 *   2. both raw blocks parsed; exact ordered duplicate-aware roster validated;
 *      exact per-row field shape validated;
 *   3. typed field validation (nat/bool/enum/writers vocab) on BOTH sides;
 *   4. per-row contract invariants;
 *   5. field-by-field EQUALITY of the executed model row against the real row.
 * Never sorts, never repairs, never fabricates a missing row.
 */
function compare(expectedLog: string, observedLog: string): Verdict {
	const verdict = emptyVerdict()

	const rawLine = observedLog
		.split(/\r?\n/)
		.map((l) => l.trim())
		.find((l) => l.startsWith(RAW_OBS_PREFIX))
	if (rawLine === undefined) {
		verdict.problems.push("observed log carries no raw observations payload")
		return verdict
	}
	const identity = validateRawIdentity(rawLine.slice(RAW_OBS_PREFIX.length))
	verdict.identityFacts = identity.facts
	if (!identity.ok) {
		verdict.problems.push(`RAW IDENTITY REFUSAL (zero rows consumed, zero fields compared): ${identity.problem}`)
		return verdict
	}

	const expectedBlock = parseBlock(expectedLog, EXPECT_BEGIN, EXPECT_END)
	if (!expectedBlock.ok) {
		verdict.problems.push(`expected block: ${expectedBlock.problem}`)
		return verdict
	}
	const observedBlock = parseBlock(observedLog, OBS_BEGIN, OBS_END)
	if (!observedBlock.ok) {
		verdict.problems.push(`observed block: ${observedBlock.problem}`)
		return verdict
	}
	verdict.executedRows = observedBlock.rows.length

	if (expectedBlock.rows.length === 0) {
		verdict.problems.push("expected model emitted ZERO rows (refusal)")
		verdict.requiredFields = 0
		return verdict
	}

	const expectedRoster = validateRoster(expectedBlock.rows, "expected")
	if (!expectedRoster.ok) {
		verdict.problems.push(`expected roster: ${expectedRoster.problem}`)
		return verdict
	}
	const observedRoster = validateRoster(observedBlock.rows, "observed")
	if (!observedRoster.ok) {
		verdict.problems.push(`observed roster: ${observedRoster.problem}`)
		return verdict
	}

	for (const row of expectedBlock.rows) {
		const shape = validateRowShape(row, "expected")
		if (!shape.ok) {
			verdict.problems.push(shape.problem as string)
			return verdict
		}
	}
	for (const row of observedBlock.rows) {
		const shape = validateRowShape(row, "observed")
		if (!shape.ok) {
			verdict.problems.push(shape.problem as string)
			return verdict
		}
	}

	verdict.comparedRows = ROSTER.length
	const invariantById = new Map<string, RowInvariant[]>()
	for (const inv of INVARIANTS) {
		const list = invariantById.get(inv.id) ?? []
		list.push(inv)
		invariantById.set(inv.id, list)
	}
	return compareRows(verdict, expectedBlock.rows, observedBlock.rows, invariantById)
}

function compareRows(
	verdict: Verdict,
	expectedRows: ParsedRow[],
	observedRows: ParsedRow[],
	invariantById: Map<string, RowInvariant[]>,
): Verdict {
	for (let i = 0; i < ROSTER.length; i++) {
		const id = ROSTER[i].id
		const exp = expectedRows[i]
		const obs = observedRows[i]
		const mismatches: string[] = []
		for (let f = 0; f < FIELDS.length; f++) {
			const spec = FIELDS[f]
			const expRaw = exp.values[spec.name]
			const obsRaw = obs.values[spec.name]
			verdict.comparedFields += 1
			const expCheck = checkField(spec, expRaw, `expected/${id}`)
			if (!expCheck.ok) {
				mismatches.push(`TYPED:${spec.name}:expected:${expCheck.problem}`)
				continue
			}
			const obsCheck = checkField(spec, obsRaw, `observed/${id}`)
			if (!obsCheck.ok) {
				mismatches.push(`TYPED:${spec.name}:observed:${obsCheck.problem}`)
				continue
			}
			if (expCheck.value !== obsCheck.value) {
				mismatches.push(`MISMATCH:${spec.name}:model=${String(expCheck.value)}:real=${String(obsCheck.value)}`)
				continue
			}
			const invariants = (invariantById.get(id) ?? []).filter((inv) => inv.field === spec.name)
			let invariantFailed = false
			for (const inv of invariants) {
				if (!inv.check(obsCheck.value)) {
					mismatches.push(`INVARIANT:${spec.name}:${inv.describe}:real=${String(obsCheck.value)}`)
					invariantFailed = true
				}
			}
			if (invariantFailed) continue
			verdict.passedFields += 1
		}
		verdict.perRowMismatches[id] = mismatches
		if (mismatches.length === 0) verdict.passedRows += 1
	}
	verdict.ok = verdict.passedRows === ROSTER.length && verdict.passedFields === verdict.requiredFields
	return verdict
}

// =====================================================================
// ENTRY POINT. Exit 0 = GREEN, 1 = RED. The verdict JSON is ALWAYS printed.
// =====================================================================
function main(): number {
	const [, , expectedPath, observedPath] = process.argv
	if (expectedPath === undefined || observedPath === undefined) {
		console.log(
			JSON.stringify({
				ok: false,
				problems: ["usage: bun opd01c9c2c17.p-minus-correspondence-comparator.ts <expected.raw> <observed.raw>"],
			}),
		)
		return 1
	}
	let expectedLog: string
	let observedLog: string
	try {
		expectedLog = readFileSync(expectedPath, "utf8")
		observedLog = readFileSync(observedPath, "utf8")
	} catch (error) {
		console.log(JSON.stringify({ ok: false, problems: [`cannot read raw artefact: ${String(error)}`] }))
		return 1
	}
	const verdict = compare(expectedLog, observedLog)
	const summary = {
		ok: verdict.ok,
		schema: "opd01c9c2c17.p-minus.schema.v3",
		requiredRows: verdict.requiredRows,
		executedRows: verdict.executedRows,
		comparedRows: verdict.comparedRows,
		passedRows: verdict.passedRows,
		requiredFields: verdict.requiredFields,
		comparedFields: verdict.comparedFields,
		passedFields: verdict.passedFields,
		mismatchFields: verdict.comparedFields - verdict.passedFields,
		problems: verdict.problems,
		perRowMismatches: verdict.perRowMismatches,
		identityFacts: verdict.identityFacts,
	}
	console.log("OPD01C9C2C17_COMPARATOR_VERDICT|" + JSON.stringify(summary))
	if (!verdict.ok) return 1
	if (verdict.problems.length > 0) return 1
	if (verdict.comparedRows !== verdict.requiredRows) return 1
	if (verdict.comparedFields !== verdict.requiredFields) return 1
	return 0
}

process.exitCode = main()

