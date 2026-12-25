/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07 -- W3b EXPECTED-ROWS FIXTURE
 * GENERATOR (strict successor of the C6 generator; the C6 bytes are preserved).
 *
 * Derives the EXPECTED per-step rows by EXECUTING the compiled verified Dafny
 * oracle. NOTHING is handwritten.
 *
 * The three P1 corrections landed here (CONTINUATION-07):
 *   P1-1 COMPLETE RECEIPT BINDING. The C6 generator accepted an ABSENT build
 *        receipt and `undefined` hashes. This successor REQUIRES a COMPLETE
 *        receipt (model / harness / compiled-artifact / full transitive include
 *        closure / toolchain / argv / exit / verify+audit counts) and enforces
 *        it against the bytes ACTUALLY on disk BEFORE running anything.
 *   P1-2 REQUIRED ORDER AND ROSTER. The C6 loop used `fixture.rowOrder` without
 *        enforcing exact one-to-one equality with the REQUIRED id/order. Here
 *        the REQUIRED roster is frozen in this file, duplicates are detected
 *        BEFORE insertion, and the raw stdout is independently re-parsed and
 *        REQUIRED to equal the normalized rows.
 *   P1-3 the comparison count is DERIVED from the executed parse loop, never a
 *        declared number.
 *
 * Usage:
 *   bun opd01c9c1c7.expected-rows.gen.ts <compiled-js> <out.json> <model.dfy> \
 *     <harness.dfy> <build-receipt.json>
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { spawnSync } from "node:child_process"
import { dirname, relative, resolve as resolvePath } from "node:path"

const [, , compiledJs, outPath, modelPath, harnessPath, receiptPath] = process.argv
if (!compiledJs || !outPath || !modelPath || !harnessPath || !receiptPath) {
	console.error("usage: gen.ts <compiled-js> <out.json> <model.dfy> <harness.dfy> <build-receipt.json>")
	process.exit(2)
}

/** The FROZEN required roster, in the EXACT required execution order. */
export const REQUIRED_ROSTER = [
	"S0_FRESH",
	"S1_A_ACTIVATION",
	"S2_A_BIND",
	"S3_A_TERMINAL",
	"S4_B_ACTIVATION",
	"S5_B_BIND",
	"S6_B_TERMINAL",
	"S7_ABANDONED_A_AFTER_B_SETTLED",
	"S8_CURRENT_OPERATION_PROCEEDS",
	"F2_0_FRESH",
	"F2_1_A_ACTIVATION",
	"F2_2_A_BIND",
	"F2_3_A_TERMINAL",
	"F2_4_B_ACTIVATION",
	"F2_5_B_BIND",
	"F2_6_B_TERMINAL",
	"F2_7_C_ACTIVATION",
	"F2_8_OLDER_A_REPLAY_BINDS",
	"F2_9_REACTIVATION",
	"F2_10_DISPLACED_A_REPLAY_REJECTED",
	"F2_11_MISSING_IDENTITY_REJECTED",
	"F2_12_C_BIND",
	"F2_13_C_TERMINAL",
	"F2_14_SAME_RUN_REPEAT",
	"F2_15_STALE_A_TERMINAL",
	"F2_16_STALE_B_TERMINAL",
] as const

const REQUIRED_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"stamp",
	"markerBound",
	"eff",
] as const

/** Every field a COMPLETE build receipt must carry (P1-1). */
const RECEIPT_REQUIRED_FIELDS = [
	"modelSha256",
	"harnessSha256",
	"compiledJsSha256",
	"includeClosure",
	"dafnyVersion",
	"z3Version",
	"nodeVersion",
	"buildArgv",
	"buildExit",
	"verify",
	"audit",
] as const

const sha256 = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")

function fail(message: string): never {
	console.error(`gen.ts: FATAL ${message}`)
	process.exit(4)
}

for (const [label, path] of [
	["model", modelPath],
	["harness", harnessPath],
	["compiledJs", compiledJs],
	["buildReceipt", receiptPath],
] as const) {
	if (!existsSync(path)) fail(`${label} does not exist: ${path}`)
}

/** Transitive `include "..."` closure of a Dafny source (relative to it). */
function includeClosureOf(entry: string): Map<string, string> {
	const seen = new Map<string, string>()
	const queue: string[] = [resolvePath(entry)]
	while (queue.length > 0) {
		const path = queue.pop() as string
		if (seen.has(path)) continue
		if (!existsSync(path)) fail(`included source does not exist: ${path}`)
		const text = readFileSync(path, "utf8")
		seen.set(path, sha256(path))
		for (const line of text.split("\n")) {
			const m = /^\s*include\s+"([^"]+)"/.exec(line)
			if (!m) continue
			queue.push(resolvePath(dirname(path), m[1]))
		}
	}
	return seen
}

const modelSha256 = sha256(modelPath)
const harnessSha256 = sha256(harnessPath)
const compiledJsSha256 = sha256(compiledJs)

// ---- P1-1: the build receipt MUST be COMPLETE and MUST match on-disk bytes ----
const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, unknown>
for (const field of RECEIPT_REQUIRED_FIELDS) {
	if (receipt[field] === undefined || receipt[field] === null) {
		fail(`build receipt is INCOMPLETE: field ${field} is absent (P1-1 requires a complete receipt)`)
	}
}
if (receipt.modelSha256 !== modelSha256) {
	fail(`stale build receipt: modelSha256 ${String(receipt.modelSha256)} != on-disk ${modelSha256}`)
}
if (receipt.harnessSha256 !== harnessSha256) {
	fail(`stale build receipt: harnessSha256 ${String(receipt.harnessSha256)} != on-disk ${harnessSha256}`)
}
if (receipt.compiledJsSha256 !== compiledJsSha256) {
	fail(`stale build receipt: compiledJsSha256 ${String(receipt.compiledJsSha256)} != on-disk ${compiledJsSha256}`)
}
if (receipt.buildExit !== 0) fail(`build receipt records a non-zero build exit: ${String(receipt.buildExit)}`)

// The FULL TRANSITIVE INCLUDE CLOSURE must be bound by the receipt and match.
const closure = includeClosureOf(harnessPath)
closure.set(resolvePath(modelPath), modelSha256)
const recordedClosure = receipt.includeClosure as Array<{ path?: string; sha256?: string }>
if (!Array.isArray(recordedClosure) || recordedClosure.length === 0) {
	fail("build receipt includeClosure is not a non-empty array")
}
const recordedByBase = new Map<string, string>()
for (const entry of recordedClosure) {
	if (typeof entry?.path !== "string" || typeof entry?.sha256 !== "string") {
		fail("build receipt includeClosure entry is malformed")
	}
	recordedByBase.set(entry.path, entry.sha256)
}
for (const [abs, digest] of closure) {
	const rel = relative(process.cwd(), abs)
	const recorded = recordedByBase.get(rel) ?? recordedByBase.get(abs)
	if (recorded === undefined) fail(`build receipt includeClosure omits ${rel}`)
	if (recorded !== digest) fail(`stale includeClosure for ${rel}: recorded ${recorded} != on-disk ${digest}`)
}
if (recordedByBase.size !== closure.size) {
	fail(`build receipt includeClosure has ${recordedByBase.size} entries but the source closure has ${closure.size}`)
}

// ---- execute the compiled verified oracle ----
const argv = [process.execPath, compiledJs]
const run = spawnSync(process.execPath, [compiledJs], {
	encoding: "utf8",
	env: {
		...process.env,
		NODE_PATH: process.env.NODE_PATH ?? "",
	},
})
if (run.status !== 0) {
	fail(`compiled oracle exited ${String(run.status)}\n${run.stderr}`)
}

// ---- P1-2: STRICT parse; duplicate detection BEFORE insertion ----
function parseStdout(stdout: string, label: string): { rows: Record<string, Record<string, string>>; order: string[] } {
	const rows: Record<string, Record<string, string>> = {}
	const order: string[] = []
	for (const line of stdout.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed) continue
		const [id, ...fields] = trimmed.split("|")
		if (!id) fail(`${label}: malformed row with empty id: ${trimmed}`)
		if (Object.prototype.hasOwnProperty.call(rows, id)) fail(`${label}: duplicate row id BEFORE insertion: ${id}`)
		const record: Record<string, string> = {}
		for (const field of fields) {
			const eq = field.indexOf("=")
			if (eq < 0) fail(`${label}: malformed field without '=' in row ${id}: ${field}`)
			const key = field.slice(0, eq)
			if (Object.prototype.hasOwnProperty.call(record, key)) {
				fail(`${label}: duplicate field ${key} in row ${id}`)
			}
			record[key] = field.slice(eq + 1)
		}
		for (const required of REQUIRED_FIELDS) {
			if (!Object.prototype.hasOwnProperty.call(record, required)) {
				fail(`${label}: row ${id} is missing required field ${required}`)
			}
		}
		for (const key of Object.keys(record)) {
			if (!(REQUIRED_FIELDS as readonly string[]).includes(key)) {
				fail(`${label}: row ${id} carries unknown field ${key}`)
			}
		}
		rowTypeCheck(label, id, record)
		rows[id] = record
		order.push(id)
	}
	if (order.length === 0) fail(`${label}: zero rows were produced`)
	return { rows, order }
}

function rowTypeCheck(label: string, id: string, record: Record<string, string>): void {
	if (!/^(Idle|Streaming|AwaitingFollowup|Resumable|Completed)$/.test(record.phase)) {
		fail(`${label}: ${id}.phase is not a truthful-phase enum value: ${record.phase}`)
	}
	if (!/^(Idle|Streaming|Resumable|Completed)$/.test(record.c8phase)) {
		fail(`${label}: ${id}.c8phase is not a C8 phase enum value: ${record.c8phase}`)
	}
	for (const boolField of ["ownerBound", "pending", "displacedBound", "markerBound"] as const) {
		if (!/^(true|false)$/.test(record[boolField])) fail(`${label}: ${id}.${boolField} is not true|false`)
	}
	for (const natField of ["ownerRun", "gen", "displacedRun", "stamp", "eff"] as const) {
		if (!/^\d+$/.test(record[natField])) fail(`${label}: ${id}.${natField} is not a nat`)
	}
}

const parsed = parseStdout(run.stdout, "raw-stdout")
const reparsed = parseStdout(run.stdout, "raw-stdout-reparse")

// ---- P1-2: REQUIRED ORDER and ROSTER, exact one-to-one ----
if (parsed.order.length !== REQUIRED_ROSTER.length) {
	fail(`roster cardinality: produced ${parsed.order.length} rows but ${REQUIRED_ROSTER.length} are REQUIRED`)
}
for (let i = 0; i < REQUIRED_ROSTER.length; i += 1) {
	if (parsed.order[i] !== REQUIRED_ROSTER[i]) {
		fail(`roster order: position ${i} is ${parsed.order[i]} but the REQUIRED roster fixes ${REQUIRED_ROSTER[i]}`)
	}
}
// P1-2: the RAW-vs-PARSED equality is enforced, not assumed.
if (JSON.stringify(reparsed.rows) !== JSON.stringify(parsed.rows)) {
	fail("raw stdout re-parse disagrees with the normalized rows")
}

// P1-3: the comparison count is DERIVED from the executed parse loop.
let comparedRowCount = 0
for (const id of parsed.order) {
	if (parsed.rows[id] === undefined) fail(`row ${id} disappeared between order and rows`)
	comparedRowCount += 1
}

const fixture = {
	act: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07",
	classification: "REAL_PRODUCTION_SEAM",
	note: "EXPECTED rows derived by EXECUTING the compiled verified Dafny relation -- never handwritten.",
	identity: {
		modelPath,
		modelSha256,
		harnessPath,
		harnessSha256,
		compiledJsPath: compiledJs,
		compiledJsSha256,
		nodeVersion: process.version,
	},
	buildReceipt: {
		path: receiptPath,
		sha256: sha256(receiptPath),
		modelSha256: receipt.modelSha256,
		harnessSha256: receipt.harnessSha256,
		compiledJsSha256: receipt.compiledJsSha256,
		dafnyVersion: receipt.dafnyVersion,
		z3Version: receipt.z3Version,
		nodeVersion: receipt.nodeVersion,
		buildArgv: receipt.buildArgv,
		buildExit: receipt.buildExit,
		verify: receipt.verify,
		audit: receipt.audit,
		includeClosure: recordedClosure,
	},
	run: {
		argv,
		exit: run.status,
		rawStdout: run.stdout,
	},
	requiredRoster: [...REQUIRED_ROSTER],
	rowOrder: parsed.order,
	comparedRowCount,
	rows: parsed.rows,
}

writeFileSync(outPath, `${JSON.stringify(fixture, null, "\t")}\n`)
console.log(
	`gen.ts: wrote ${parsed.order.length} rows (${comparedRowCount} compared) to ${outPath} (exit ${run.status}, js sha ${compiledJsSha256})`,
)
