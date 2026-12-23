/**
 * ACT-CLINEMM-HAA-05-04-01 — EXECUTED correspondence for the bounded
 * final-request recall-provenance observation model.
 *
 * FOUR-WAY check over ONE finite bounded grid:
 *   1. an INDEPENDENT expected-outcome table (hand-derived here);
 *   2. the VERIFIED Dafny model (`dafny verify` on BOTH the model file and the
 *      harness file — every participating proof file explicitly, not merely
 *      through an `include`);
 *   3. the EXECUTED Dafny oracle (`dafny run --target js` on
 *      `haa0504.correspondence-harness.dfy`);
 *   4. the REAL production observation
 *      (`observeRecallProvenanceAtFinalRequest` in
 *      `sdk/packages/llms/src/providers/recall-provenance-observation.ts`).
 *
 * Scope is FINITE: correspondence for the grid below and nothing about
 * cryptography, provider wire receipt, backend isolation or model behaviour.
 * A textual literal scan is used ONLY for the proof-bypass audit — the oracle
 * comparison uses the EXECUTED harness output.
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	MYC_RECALL_AUTHORIZATION,
	MYC_RECALL_PROVENANCE_METADATA_KEY,
	MYC_RECALL_SOURCE_CLASS,
} from "../../../sdk/packages/shared/src/runtime/myc-recall-provenance-metadata"
import { MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY } from "../../../sdk/packages/shared/src/runtime/model-wire-reasoning"
import { observeRecallProvenanceAtFinalRequest } from "../../../sdk/packages/llms/src/providers/recall-provenance-observation"
import { createHash } from "node:crypto"

const HERE = __dirname
const MODEL = join(HERE, "haa0504.recall-final-request-provenance.dfy")
const HARNESS = join(HERE, "haa0504.correspondence-harness.dfy")
const modelText = readFileSync(MODEL, "utf8")
const harnessText = readFileSync(HARNESS, "utf8")

const SESSION = "session-x"
const TS = 7
const TEXT = "benign-recall-body"

let failures = 0
const rows: string[] = []

function check(label: string, actual: string, expected: string) {
	const ok = actual === expected
	if (!ok) failures += 1
	rows.push(`${ok ? "MATCH" : "MISMATCH"} | ${label} | oracle=${expected} | actual=${actual}`)
}

function checkInDafny(label: string, fileText: string, literal: string) {
	const present = fileText.includes(literal)
	if (!present) failures += 1
	rows.push(`${present ? "DAFNY_LITERAL_PRESENT" : "DAFNY_LITERAL_MISSING"} | ${label} | ${literal}`)
}

// --- 0. Audit: no proof bypass in EITHER participating proof file ----------
for (const [name, text] of [
	["model", modelText],
	["harness", harnessText],
] as const) {
	const codeLines = text
		.split("\n")
		.filter((line) => !line.trimStart().startsWith("//"))
		.join("\n")
	for (const forbidden of ["assume ", "axiom ", "verify false"]) {
		const present = codeLines.includes(forbidden)
		if (present) failures += 1
		rows.push(`${present ? "AUDIT_FAIL" : "AUDIT_OK"} | ${name} no '${forbidden.trim()}'`)
	}
}

// --- 1. EXPLICIT verification of EVERY participating proof file ------------
function verifyFile(path: string, label: string): void {
	try {
		execFileSync("dafny", ["verify", path], { encoding: "utf8", stdio: "pipe" })
		rows.push(`DAFNY_VERIFY_OK | ${label}`)
	} catch (error) {
		failures += 1
		const detail =
			error && typeof error === "object" && "stdout" in error
				? String((error as { stdout?: unknown }).stdout)
				: String(error)
		rows.push(`DAFNY_VERIFY_FAIL | ${label} | ${detail.slice(0, 2000)}`)
	}
}

verifyFile(MODEL, "haa0504.recall-final-request-provenance.dfy")
verifyFile(HARNESS, "haa0504.correspondence-harness.dfy")

// --- 2. Execute the Dafny oracle harness -----------------------------------
interface OracleFields {
	readonly presence: string
	readonly revision: string
	readonly availability: string
	readonly source_class: string
	readonly authorization: string
}

const oracleRows = new Map<string, OracleFields>()
let oracleOutput = ""
try {
	oracleOutput = execFileSync("dafny", ["run", "--target", "js", HARNESS], {
		encoding: "utf8",
		stdio: "pipe",
	})
} catch (error) {
	failures += 1
	const detail =
		error && typeof error === "object" && "stdout" in error
			? String((error as { stdout?: unknown }).stdout)
			: String(error)
	rows.push(`DAFNY_RUN_FAIL | ${detail.slice(0, 2000)}`)
}

for (const line of oracleOutput.split("\n")) {
	if (!line.startsWith("HAA0504_ROW|")) continue
	const parts = line.split("|")
	const key = parts[1]
	if (!key) continue
	const fields: Record<string, string> = {}
	for (const part of parts.slice(2)) {
		const [name, value] = part.split("=")
		if (name && value !== undefined) fields[name] = value
	}
	oracleRows.set(key, {
		presence: fields.presence ?? "",
		revision: fields.revision ?? "",
		availability: fields.availability ?? "",
		source_class: fields.source_class ?? "",
		authorization: fields.authorization ?? "",
	})
}
if (oracleRows.size !== 15) {
	failures += 1
	rows.push(`ORACLE_ROW_COUNT_FAIL | expected=15 | actual=${oracleRows.size}`)
}
if (!oracleOutput.includes("HAA0504_ORACLE_COMPLETE|rows=15")) {
	failures += 1
	rows.push("ORACLE_COMPLETE_MARKER_MISSING")
}

// --- 3. The finite grid (INDEPENDENT expected-outcome table) ---------------
interface RecordSpec {
	readonly sourceClass: "recalled" | "operator_instruction"
	readonly authorization: "none" | "granted"
	readonly availability: "complete" | "partial" | "unavailable"
	readonly binding: "consistent" | "inconsistent" | "unestablished"
	readonly hasDigest: boolean
	readonly scopeKnown: boolean
}

interface RepSpec {
	readonly inspectable: boolean
	/** Supported typed message/content representation (not arbitrary text). */
	readonly supported: boolean
	/** Complete inspection of the qualified domain within the resource bound. */
	readonly completeInspection: boolean
	readonly contains: boolean
	readonly ambiguous: boolean
	readonly revisionMatches: boolean
}

interface ExpectedOutcome {
	readonly presence: string
	readonly revision: string
	readonly availability: string
	readonly source_class: string
	readonly authorization: string
}

interface GridRow {
	readonly rowId: string
	readonly record: RecordSpec | null
	readonly rep: RepSpec
	readonly expected: ExpectedOutcome
}

const RECALLED = MYC_RECALL_SOURCE_CLASS
const completeRecord: RecordSpec = {
	sourceClass: "recalled",
	authorization: "none",
	availability: "complete",
	binding: "consistent",
	hasDigest: true,
	scopeKnown: true,
}
const partialRecord: RecordSpec = {
	sourceClass: "recalled",
	authorization: "none",
	availability: "partial",
	binding: "consistent",
	hasDigest: true,
	scopeKnown: false,
}
const inconsistentRecord: RecordSpec = { ...completeRecord, binding: "inconsistent" }
const unavailableRecord: RecordSpec = {
	sourceClass: "recalled",
	authorization: "none",
	availability: "unavailable",
	binding: "consistent",
	hasDigest: false,
	scopeKnown: false,
}
const operatorRecord: RecordSpec = { ...completeRecord, sourceClass: "operator_instruction" }
const unauthorizedRecord: RecordSpec = { ...completeRecord, authorization: "granted" }

const observedRep: RepSpec = {
	inspectable: true,
	supported: true,
	completeInspection: true,
	contains: true,
	ambiguous: false,
	revisionMatches: true,
}
const absentRep: RepSpec = {
	inspectable: true,
	supported: true,
	completeInspection: true,
	contains: false,
	ambiguous: false,
	revisionMatches: false,
}
const changedRep: RepSpec = {
	inspectable: true,
	supported: true,
	completeInspection: true,
	contains: true,
	ambiguous: false,
	revisionMatches: false,
}
const ambiguousRep: RepSpec = {
	inspectable: true,
	supported: true,
	completeInspection: true,
	contains: true,
	ambiguous: true,
	revisionMatches: true,
}
const unknownRep: RepSpec = {
	inspectable: false,
	supported: false,
	completeInspection: false,
	contains: false,
	ambiguous: false,
	revisionMatches: false,
}
// C1: an incomplete (truncated) inspection of the supported representation.
const incompleteRep: RepSpec = {
	inspectable: true,
	supported: true,
	completeInspection: false,
	contains: true,
	ambiguous: false,
	revisionMatches: true,
}
const incompleteAbsentRep: RepSpec = {
	inspectable: true,
	supported: true,
	completeInspection: false,
	contains: false,
	ambiguous: false,
	revisionMatches: false,
}
// C1: an unsupported (arbitrary textual) representation, not the typed one.
const unsupportedRep: RepSpec = {
	inspectable: true,
	supported: false,
	completeInspection: true,
	contains: true,
	ambiguous: false,
	revisionMatches: true,
}

const noObservation: ExpectedOutcome = {
	presence: "no_observation",
	revision: "false",
	availability: "none",
	source_class: "none",
	authorization: "false",
}

function expected(
	presence: string,
	revision: boolean,
	availability: string,
): ExpectedOutcome {
	return {
		presence,
		revision: String(revision),
		availability,
		source_class: RECALLED,
		authorization: "true",
	}
}

const GRID: readonly GridRow[] = [
	{ rowId: "k01-complete-observed", record: completeRecord, rep: observedRep, expected: expected("observed", true, "complete") },
	{ rowId: "k02-complete-absent", record: completeRecord, rep: absentRep, expected: expected("absent", false, "unavailable") },
	{ rowId: "k03-complete-changed", record: completeRecord, rep: changedRep, expected: expected("changed", false, "unavailable") },
	{ rowId: "k04-complete-ambiguous", record: completeRecord, rep: ambiguousRep, expected: expected("ambiguous", false, "unavailable") },
	{ rowId: "k05-complete-unknown", record: completeRecord, rep: unknownRep, expected: expected("unknown", false, "unavailable") },
	{ rowId: "k06-partial-observed", record: partialRecord, rep: observedRep, expected: expected("observed", true, "partial") },
	{ rowId: "k07-partial-absent", record: partialRecord, rep: absentRep, expected: expected("absent", false, "unavailable") },
	{ rowId: "k08-inconsistent-binding-observed", record: inconsistentRecord, rep: observedRep, expected: expected("observed", true, "unavailable") },
	{ rowId: "k09-unavailable-record-observed", record: unavailableRecord, rep: observedRep, expected: expected("observed", false, "unavailable") },
	{ rowId: "k10-no-metadata", record: null, rep: observedRep, expected: noObservation },
	{ rowId: "k11-operator-instruction-rejected", record: operatorRecord, rep: observedRep, expected: expected("unknown", false, "unavailable") },
	{ rowId: "k12-authorization-granted-rejected", record: unauthorizedRecord, rep: observedRep, expected: expected("unknown", false, "unavailable") },
	// C1 — INSPECTION COMPLETENESS / REPRESENTATION FIDELITY.
	{ rowId: "k13-complete-incomplete-inspection", record: completeRecord, rep: incompleteRep, expected: expected("unknown", false, "unavailable") },
	{ rowId: "k14-complete-incomplete-absent-inspection", record: completeRecord, rep: incompleteAbsentRep, expected: expected("unknown", false, "unavailable") },
	{ rowId: "k15-complete-unsupported-representation", record: completeRecord, rep: unsupportedRep, expected: expected("unknown", false, "unavailable") },
]


// --- 4. Production inputs and the REAL production observation --------------
function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function packetText(consumed: string): string {
	return (
		`<prime_packet source="myc" session="${SESSION}" ts="${TS}" ` +
		`source_class="${MYC_RECALL_SOURCE_CLASS}" authorization="${MYC_RECALL_AUTHORIZATION}">\n` +
		`${consumed}\n</prime_packet>`
	)
}

function buildRecord(spec: RecordSpec): Record<string, unknown> {
	return {
		sourceClass: spec.sourceClass === "recalled" ? MYC_RECALL_SOURCE_CLASS : "operator_instruction",
		authorization: spec.authorization === "none" ? MYC_RECALL_AUTHORIZATION : "granted",
		representationClass: "synthetic_user_message_envelope",
		recallId: `myc-recall-${SESSION}-${TS}`,
		sessionId: SESSION,
		occurrenceTs: TS,
		sourceKind: "mcp_tool_result",
		sourceIdentity: "myc:myc_prime",
		...(spec.hasDigest ? { consumedContentSha256: sha256(TEXT) } : {}),
		requestedScope: spec.scopeKnown
			? { kind: "workspace", scopeSha256: "a".repeat(64) }
			: { kind: "unspecified" },
		availability: spec.availability,
		binding: spec.binding,
	}
}

function buildPayload(rep: RepSpec): unknown {
	if (!rep.inspectable) return { body: "not-json" }
	// An UNSUPPORTED representation: arbitrary textual material, not the
	// supported typed message/content representation.
	if (!rep.supported) return { prompt: packetText(TEXT) }
	const messages: unknown[] = []
	if (!rep.completeInspection) {
		// Exceed the bounded inspection limit so the qualified domain was NOT
		// fully inspected; place any claimed contribution BEYOND the bound.
		const many: unknown[] = []
		for (let i = 0; i < 5000; i += 1) {
			many.push({ type: "text", text: `filler-${i}` })
		}
		if (rep.contains) {
			many.push({ type: "text", text: packetText(TEXT) })
		}
		messages.push({ role: "user", content: many })
		return { messages }
	}
	if (rep.contains) {
		if (rep.ambiguous) {
			messages.push(
				{ role: "user", content: [{ type: "text", text: packetText(TEXT) }] },
				{ role: "user", content: [{ type: "text", text: packetText(TEXT) }] },
			)
		} else {
			const consumed = rep.revisionMatches ? TEXT : "different-consumed-content"
			messages.push({ role: "user", content: [{ type: "text", text: packetText(consumed) }] })
		}
	}
	messages.push({ role: "user", content: [{ type: "text", text: "hello" }] })
	return { messages }
}

function productionOutcome(row: GridRow): ExpectedOutcome {
	const metadata: Record<string, unknown> = {
		sessionId: SESSION,
		[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY]: "req_corr_1",
	}
	if (row.record) metadata[MYC_RECALL_PROVENANCE_METADATA_KEY] = buildRecord(row.record)
	const observed = observeRecallProvenanceAtFinalRequest({
		request: {
			providerId: "test-provider",
			modelId: "test-model",
			messages: [],
			metadata,
		} as never,
		stage: "ai_sdk_prompt",
		payload: buildPayload(row.rep),
	})
	if (!observed) return noObservation
	return {
		presence: observed.presence,
		revision: String(observed.revisionVerified),
		availability: observed.availability,
		source_class: observed.sourceClass,
		authorization: String(observed.authorization === MYC_RECALL_AUTHORIZATION),
	}
}

// --- 5. Three-way comparison over the grid ---------------------------------
for (const row of GRID) {
	const production = productionOutcome(row)
	const oracle = oracleRows.get(row.rowId)
	check(`${row.rowId}.presence(expected=prod)`, production.presence, row.expected.presence)
	check(`${row.rowId}.revision(expected=prod)`, production.revision, row.expected.revision)
	check(`${row.rowId}.availability(expected=prod)`, production.availability, row.expected.availability)
	check(`${row.rowId}.source_class(expected=prod)`, production.source_class, row.expected.source_class)
	check(`${row.rowId}.authorization(expected=prod)`, production.authorization, row.expected.authorization)
	if (!oracle) {
		failures += 1
		rows.push(`ORACLE_ROW_MISSING | ${row.rowId}`)
		continue
	}
	check(`${row.rowId}.oracle.presence`, oracle.presence, row.expected.presence)
	check(`${row.rowId}.oracle.revision`, oracle.revision, row.expected.revision)
	check(`${row.rowId}.oracle.availability`, oracle.availability, row.expected.availability)
	check(`${row.rowId}.oracle.source_class`, oracle.source_class, row.expected.source_class)
	check(`${row.rowId}.oracle.authorization`, oracle.authorization, row.expected.authorization)
}

// The verified model's own oracle literals (the assertions Dafny checked).
checkInDafny("k01", modelText, "Observe(Present(completeRec), observedRep).availability == Complete")
checkInDafny("k02", modelText, "Observe(Present(completeRec), absentRep).presence == Absent")
checkInDafny("k03", modelText, "Observe(Present(completeRec), changedRep).presence == Changed")
checkInDafny("k04", modelText, "Observe(Present(completeRec), ambiguousRep).presence == Ambiguous")
checkInDafny("k05", modelText, "Observe(Present(completeRec), unknownRep).presence == Unknown")
checkInDafny("k06", modelText, "Observe(Present(partialRec), observedRep).availability == Partial")
checkInDafny("k09", modelText, "Observe(Present(unavailableRec), observedRep).availability == Unavailable")
checkInDafny("k10", modelText, "Observe(NoMetadata, observedRep) == NoObservation")
checkInDafny("k13", modelText, "Observe(Present(completeRec), incompleteRep).presence == Unknown")
checkInDafny("k14", modelText, "Observe(Present(completeRec), incompleteAbsentRep).presence != Absent")
checkInDafny("k15", modelText, "Observe(Present(completeRec), unsupportedRep).presence == Unknown")

for (const row of rows) console.log(row)
console.log(`CORRESPONDENCE_FAILURES=${failures}`)
process.exit(failures === 0 ? 0 : 1)
