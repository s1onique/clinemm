// ACT-CLINEMM-TWL-TAC-01-C4 (c4-correspondence) -- THE COMPARATOR AND ADMISSION
// CONTROLS.
//
// Verification-only tooling. It compiles the Dafny correspondence oracle to a
// real artifact, EXECUTES it, runs the independent production collector, and
// compares the two RAW structured streams row-for-row and field-for-field
// against the frozen roster. It then executes the N01..N08 negative admission
// controls by mutating the PRODUCER stream and requiring rejection at the
// intended predicate (a rejection for an unrelated reason is NOT credited).
//
// Run:  bun run tools/formal-verification/verification/twl-tac01.correspondence.ts

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "twl-tac01.task-applicability-and-conversational-completion.dfy")
const HARNESS = join(HERE, "twl-tac01.task-applicability-and-conversational-completion.harness.dfy")
const ORACLE = join(HERE, "twl-tac01.correspondence-oracle.dfy")
const COLLECTOR = join(HERE, "twl-tac01.correspondence-collector.ts")
const COMPARATOR = fileURLToPath(import.meta.url)
const ROSTER = join(HERE, "twl-tac01.correspondence-roster.json")
const EVIDENCE_DIR = join(REPO, ".factory/evidence/twl-tac01-c4/correspondence")

function sha256File(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex")
}

function runExe(exe: string, argv: readonly string[], cwd: string): { status: number; stdout: string; stderr: string } {
	const r = spawnSync(exe, argv, { cwd, encoding: "utf8" })
	return { status: r.status ?? -1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" }
}

// ---------------------------------------------------------------------------
// ROSTER
// ---------------------------------------------------------------------------
interface RosterCase {
	readonly id: string
	readonly class: string
	readonly covers?: readonly string[]
}
interface Roster {
	readonly classes: Record<string, readonly string[]>
	readonly cases: readonly RosterCase[]
}

const roster = JSON.parse(readFileSync(ROSTER, "utf8")) as Roster

function rosterIdSet(): string[] {
	return roster.cases.map((c) => c.id)
}

// ---------------------------------------------------------------------------
// STREAM PARSING
// ---------------------------------------------------------------------------
interface ParsedStream {
	readonly rows: Map<string, Map<string, string>>
	readonly duplicates: string[]
	readonly malformed: string[]
	readonly order: string[]
}

function parseStream(text: string): ParsedStream {
	const rows = new Map<string, Map<string, string>>()
	const duplicates: string[] = []
	const malformed: string[] = []
	const order: string[] = []
	const lines = text.split("\n").filter((l) => l.trim().length > 0)
	for (const line of lines) {
		const parts = line.split("|")
		if (parts.length < 2) {
			malformed.push(line)
			continue
		}
		const id = parts[0].trim()
		const fields = new Map<string, string>()
		let bad = false
		for (const raw of parts.slice(1)) {
			const eq = raw.indexOf("=")
			if (eq <= 0) {
				bad = true
				break
			}
			fields.set(raw.slice(0, eq), raw.slice(eq + 1))
		}
		if (bad) {
			malformed.push(line)
			continue
		}
		if (rows.has(id)) {
			duplicates.push(id)
			continue
		}
		rows.set(id, fields)
		order.push(id)
	}
	return { rows, duplicates, malformed, order }
}

// ---------------------------------------------------------------------------
// THE ADMISSION PREDICATE
// ---------------------------------------------------------------------------
type ViolationCode =
	| "ORACLE_FAILED"
	| "PRODUCER_FAILED"
	| "EMPTY_PRODUCER"
	| "MALFORMED_ROW"
	| "DUPLICATE_CASE"
	| "MISSING_CASE"
	| "EXTRA_CASE"
	| "FIELD_SET_MISMATCH"
	| "VALUE_MISMATCH"
	| "IDENTITY_MISMATCH"

interface Violation {
	readonly code: ViolationCode
	readonly caseId?: string
	readonly detail?: string
}
interface Verdict {
	readonly ok: boolean
	readonly violations: readonly Violation[]
}

interface RunResult {
	readonly exitCode: number
	readonly stdout: string
}

function admit(oracleRun: RunResult, producerRun: RunResult): Verdict {
	const violations: Violation[] = []
	if (oracleRun.exitCode !== 0) violations.push({ code: "ORACLE_FAILED", detail: String(oracleRun.exitCode) })
	if (producerRun.exitCode !== 0) violations.push({ code: "PRODUCER_FAILED", detail: String(producerRun.exitCode) })
	if (producerRun.stdout.trim().length === 0) violations.push({ code: "EMPTY_PRODUCER" })

	const oracle = parseStream(oracleRun.stdout)
	const producer = parseStream(producerRun.stdout)

	for (const bad of oracle.malformed) violations.push({ code: "MALFORMED_ROW", detail: `oracle:${bad}` })
	for (const bad of producer.malformed) violations.push({ code: "MALFORMED_ROW", detail: `producer:${bad}` })
	for (const dup of oracle.duplicates) violations.push({ code: "DUPLICATE_CASE", caseId: dup, detail: "oracle" })
	for (const dup of producer.duplicates) violations.push({ code: "DUPLICATE_CASE", caseId: dup, detail: "producer" })

	const rosterIds = new Set(rosterIdSet())
	for (const id of rosterIds) {
		if (!oracle.rows.has(id)) violations.push({ code: "MISSING_CASE", caseId: id, detail: "oracle" })
		if (!producer.rows.has(id)) violations.push({ code: "MISSING_CASE", caseId: id, detail: "producer" })
	}
	for (const id of oracle.rows.keys()) if (!rosterIds.has(id)) violations.push({ code: "EXTRA_CASE", caseId: id, detail: "oracle" })
	for (const id of producer.rows.keys()) {
		if (!rosterIds.has(id)) violations.push({ code: "EXTRA_CASE", caseId: id, detail: "producer" })
	}

	const classOf = new Map<string, readonly string[]>()
	for (const c of roster.cases) classOf.set(c.id, roster.classes[c.class] ?? [])

	for (const [id, expectedFields] of classOf) {
		const oRow = oracle.rows.get(id)
		const pRow = producer.rows.get(id)
		if (oRow === undefined || pRow === undefined) continue
		for (const [label, row] of [
			["oracle", oRow],
			["producer", pRow],
		] as const) {
			const got = [...row.keys()].sort().join(",")
			const want = [...expectedFields].sort().join(",")
			if (got !== want) violations.push({ code: "FIELD_SET_MISMATCH", caseId: id, detail: `${label}:${got}!=${want}` })
		}
		for (const field of expectedFields) {
			const ov = oRow.get(field)
			const pv = pRow.get(field)
			if (ov === pv) continue
			violations.push({ code: "VALUE_MISMATCH", caseId: id, detail: `${field}:${String(ov)}!=${String(pv)}` })
		}
	}
	return { ok: violations.length === 0, violations }
}

// ---------------------------------------------------------------------------
// IDENTITY
// ---------------------------------------------------------------------------
interface Identity {
	readonly model: string
	readonly harness: string
	readonly oracle: string
	readonly collector: string
	readonly comparator: string
	readonly roster: string
	readonly head: string
	readonly tree: string
}
type IdentityField = keyof Identity
const IDENTITY_FIELDS: readonly IdentityField[] = [
	"model",
	"harness",
	"oracle",
	"collector",
	"comparator",
	"roster",
	"head",
	"tree",
]

/** Recompute the identity from the CURRENT bytes and reject any stale digest. */
function verifyIdentity(claim: Identity, actual: Identity): Verdict {
	const violations: Violation[] = []
	for (const f of IDENTITY_FIELDS) {
		if (claim[f] !== actual[f]) {
			violations.push({ code: "IDENTITY_MISMATCH", detail: `${f}:${claim[f]}!=${actual[f]}` })
		}
	}
	return { ok: violations.length === 0, violations }
}

// ---------------------------------------------------------------------------
// STREAM MUTATIONS (raw text in, raw text out -- exactly what a consumer sees)
// ---------------------------------------------------------------------------
function lines(text: string): string[] {
	return text.split("\n").filter((l) => l.length > 0)
}
function withoutRow(text: string, id: string): string {
	return `${lines(text)
		.filter((l) => !l.startsWith(`${id}|`))
		.join("\n")}\n`
}
function withRow(text: string, row: string): string {
	return `${[...lines(text), row].join("\n")}\n`
}
function withValue(text: string, id: string, field: string, value: string): string {
	return `${lines(text)
		.map((l) => {
			if (!l.startsWith(`${id}|`)) return l
			const parts = l.split("|")
			for (let i = 1; i < parts.length; i++) {
				if (parts[i].startsWith(`${field}=`)) parts[i] = `${field}=${value}`
			}
			return parts.join("|")
		})
		.join("\n")}\n`
}

// ---------------------------------------------------------------------------
// ACTUAL EXECUTION
// ---------------------------------------------------------------------------
function git(cmd: readonly string[]): string {
	const r = spawnSync("git", ["-C", REPO, ...cmd], { encoding: "utf8" })
	return (r.stdout ?? "").trim()
}

const buildDir = join(tmpdir(), `twl-tac01-correspondence-oracle-${process.pid}`)
const build = spawnSync("dafny", ["build", "--target:py", "--output", buildDir, ORACLE], {
	cwd: HERE,
	encoding: "utf8",
})
const dafnyBuildOk = build.status === 0 && existsSync(`${buildDir}-py`)

const oracleExec = dafnyBuildOk
	? spawnSync("python3", [`${buildDir}-py`], { cwd: HERE, encoding: "utf8" })
	: { status: -1, stdout: "" }
const oracleRun: RunResult = { exitCode: oracleExec.status ?? -1, stdout: oracleExec.stdout ?? "" }

const collectorExec = spawnSync(process.execPath, ["run", COLLECTOR], { cwd: REPO, encoding: "utf8" })
const producerRun: RunResult = { exitCode: collectorExec.status ?? -1, stdout: collectorExec.stdout ?? "" }

const verdict = admit(oracleRun, producerRun)

// ---------------------------------------------------------------------------
// IDENTITY
// ---------------------------------------------------------------------------
const identity: Identity = {
	model: sha256File(MODEL),
	harness: sha256File(HARNESS),
	oracle: sha256File(ORACLE),
	collector: sha256File(COLLECTOR),
	comparator: sha256File(COMPARATOR),
	roster: sha256File(ROSTER),
	head: git(["rev-parse", "HEAD"]),
	tree: git(["rev-parse", "HEAD^{tree}"]),
}

// ---------------------------------------------------------------------------
// N01..N08 NEGATIVE ADMISSION CONTROLS
// ---------------------------------------------------------------------------
interface ControlResult {
	readonly id: string
	readonly intent: string
	readonly mutation: string
	readonly expectedCode: ViolationCode
	readonly expectedCaseId?: string
	readonly rejected: boolean
	readonly matchedIntendedPredicate: boolean
	readonly violations: readonly { code: string; caseId?: string; detail?: string }[]
}
const controls: ControlResult[] = []

function control(
	id: string,
	intent: string,
	mutation: string,
	producerMutation: RunResult,
	expectedCode: ViolationCode,
	expectedCaseId?: string,
): void {
	const v = admit(oracleRun, producerMutation)
	const matched = v.violations.some(
		(x) => x.code === expectedCode && (expectedCaseId === undefined || x.caseId === expectedCaseId),
	)
	controls.push({
		id,
		intent,
		mutation,
		expectedCode,
		...(expectedCaseId === undefined ? {} : { expectedCaseId }),
		rejected: !v.ok,
		matchedIntendedPredicate: matched,
		violations: v.violations.map((x) => ({ code: x.code, caseId: x.caseId, detail: x.detail })),
	})
}

// N01 — missing and extra case
control(
	"N01a",
	"missing case is rejected at the roster-set predicate",
	"remove C4_01_ORDINARY_NO_COMMAND from the producer stream",
	{ exitCode: 0, stdout: withoutRow(producerRun.stdout, "C4_01_ORDINARY_NO_COMMAND") },
	"MISSING_CASE",
	"C4_01_ORDINARY_NO_COMMAND",
)
control(
	"N01b",
	"extra unknown case is rejected",
	"append C4_99_FORGED to the producer stream",
	{
		exitCode: 0,
		stdout: withRow(
			producerRun.stdout,
			"C4_99_FORGED|applicability=ENGINEERING|source=operator_task_scope|checks=2",
		),
	},
	"EXTRA_CASE",
	"C4_99_FORGED",
)

// N02 — duplicate case / identity
control(
	"N02",
	"duplicate case identity is rejected",
	"duplicate the C4_01 row",
	{
		exitCode: 0,
		stdout: withRow(
			producerRun.stdout,
			"C4_01_ORDINARY_NO_COMMAND|applicability=UNESTABLISHED|source=unestablished_default|checks=0",
		),
	},
	"DUPLICATE_CASE",
	"C4_01_ORDINARY_NO_COMMAND",
)

// N03 — same-length wrong value
control(
	"N03",
	"same-length wrong value is rejected at the value predicate",
	"checks 0 -> 2 on C4_01 (identical length)",
	{ exitCode: 0, stdout: withValue(producerRun.stdout, "C4_01_ORDINARY_NO_COMMAND", "checks", "2") },
	"VALUE_MISMATCH",
	"C4_01_ORDINARY_NO_COMMAND",
)

// N04 — wrong owner / epoch / condition / accepted occurrence
control(
	"N04a",
	"wrong owner admitted (foreign owner reported resolved)",
	"C4_21_FOREIGN_OWNER answerResolved -> true",
	{ exitCode: 0, stdout: withValue(producerRun.stdout, "C4_21_FOREIGN_OWNER", "answerResolved", "true") },
	"VALUE_MISMATCH",
	"C4_21_FOREIGN_OWNER",
)
control(
	"N04b",
	"wrong epoch admitted",
	"C4_19_WRONG_EPOCH answerResolved -> true",
	{ exitCode: 0, stdout: withValue(producerRun.stdout, "C4_19_WRONG_EPOCH", "answerResolved", "true") },
	"VALUE_MISMATCH",
	"C4_19_WRONG_EPOCH",
)
control(
	"N04c",
	"wrong condition admitted (transcript discharging an artifact condition)",
	"C4_23_TRANSCRIPT_NOT_ARTIFACT_EVIDENCE conditionAuthorized -> true",
	{
		exitCode: 0,
		stdout: withValue(producerRun.stdout, "C4_23_TRANSCRIPT_NOT_ARTIFACT_EVIDENCE", "conditionAuthorized", "true"),
	},
	"VALUE_MISMATCH",
	"C4_23_TRANSCRIPT_NOT_ARTIFACT_EVIDENCE",
)

// N05 — empty / failed producer with a stale green comparator
control("N05a", "empty producer is rejected", "empty producer stream, exit 0", { exitCode: 0, stdout: "" }, "EMPTY_PRODUCER")
control(
	"N05b",
	"failed producer exit is rejected",
	"producer exit 1 with the good stream",
	{ exitCode: 1, stdout: producerRun.stdout },
	"PRODUCER_FAILED",
)

// N06 — stale/swapped digest
const swappedIdentity: Identity = { ...identity, model: identity.harness, harness: identity.model }
const swappedIdentityVerdict = verifyIdentity(swappedIdentity, identity)
const staleIdentityVerdict = verifyIdentity({ ...identity, oracle: "0".repeat(64) }, identity)

// N07 — forged evidence / authority / stop / success / false grant / early badge
control(
	"N07a",
	"forged engineering grant is rejected",
	"C4_01_ORDINARY_NO_COMMAND applicability -> ENGINEERING",
	{ exitCode: 0, stdout: withValue(producerRun.stdout, "C4_01_ORDINARY_NO_COMMAND", "applicability", "ENGINEERING") },
	"VALUE_MISMATCH",
	"C4_01_ORDINARY_NO_COMMAND",
)
control(
	"N07b",
	"forged applied stop (wrong-authority evidence reported as the dead-end cause)",
	"C4_31_WRONG_STOP_AUTHORITY cause -> completion_hold_dead_end",
	{
		exitCode: 0,
		stdout: withValue(producerRun.stdout, "C4_31_WRONG_STOP_AUTHORITY", "cause", "completion_hold_dead_end"),
	},
	"VALUE_MISMATCH",
	"C4_31_WRONG_STOP_AUTHORITY",
)
control(
	"N07c",
	"forged accepted answer with no candidate",
	"C4_22_NO_CANDIDATE answerResolved -> true",
	{ exitCode: 0, stdout: withValue(producerRun.stdout, "C4_22_NO_CANDIDATE", "answerResolved", "true") },
	"VALUE_MISMATCH",
	"C4_22_NO_CANDIDATE",
)
control(
	"N07d",
	"early qualification badge (automatic check on an answer-only conflict case)",
	"C4_26_CONFLICT_ANSWER_ONLY_WITH_HOST_MANDATE checks 0 -> 2",
	{
		exitCode: 0,
		stdout: withValue(producerRun.stdout, "C4_26_CONFLICT_ANSWER_ONLY_WITH_HOST_MANDATE", "checks", "2"),
	},
	"VALUE_MISMATCH",
	"C4_26_CONFLICT_ANSWER_ONLY_WITH_HOST_MANDATE",
)

// N08 — stale restored binding admitted
control(
	"N08a",
	"stale restored binding admitted (impossible kind/source record restoring a grant)",
	"C4_13_RESTORE_IMPOSSIBLE_KIND_SOURCE applicability -> ENGINEERING",
	{
		exitCode: 0,
		stdout: withValue(producerRun.stdout, "C4_13_RESTORE_IMPOSSIBLE_KIND_SOURCE", "applicability", "ENGINEERING"),
	},
	"VALUE_MISMATCH",
	"C4_13_RESTORE_IMPOSSIBLE_KIND_SOURCE",
)
control(
	"N08b",
	"failed restore minting a fresh grant",
	"C4_12_RESTORE_MISSING_FAILS_CLOSED applicability -> ENGINEERING",
	{
		exitCode: 0,
		stdout: withValue(producerRun.stdout, "C4_12_RESTORE_MISSING_FAILS_CLOSED", "applicability", "ENGINEERING"),
	},
	"VALUE_MISMATCH",
	"C4_12_RESTORE_MISSING_FAILS_CLOSED",
)
control(
	"N08c",
	"owned release reported as still live (stale binding admitted)",
	"C4_10_VALID_OWNED_RELEASE bindingLive -> true",
	{ exitCode: 0, stdout: withValue(producerRun.stdout, "C4_10_VALID_OWNED_RELEASE", "bindingLive", "true") },
	"VALUE_MISMATCH",
	"C4_10_VALID_OWNED_RELEASE",
)

// ---------------------------------------------------------------------------
// EVIDENCE + VERDICT
// ---------------------------------------------------------------------------
mkdirSync(EVIDENCE_DIR, { recursive: true })
writeFileSync(join(EVIDENCE_DIR, "oracle-rows.txt"), oracleRun.stdout, "utf8")
writeFileSync(join(EVIDENCE_DIR, "producer-rows.txt"), producerRun.stdout, "utf8")

const controlsAllPass = controls.every((c) => c.rejected && c.matchedIntendedPredicate)
const identityControlsPass = !swappedIdentityVerdict.ok && !staleIdentityVerdict.ok
const ok = verdict.ok && controlsAllPass && identityControlsPass

const receipt = {
	schema: "twl-tac01-correspondence-receipt/1",
	act: "ACT-CLINEMM-TWL-TAC-01-C4",
	child: "c4-correspondence",
	ok,
	identity,
	identityControls: {
		N06_swapped: { ok: swappedIdentityVerdict.ok, violations: swappedIdentityVerdict.violations },
		N06_stale: { ok: staleIdentityVerdict.ok, violations: staleIdentityVerdict.violations },
	},
	counts: {
		roster: roster.cases.length,
		oracleRows: parseStream(oracleRun.stdout).rows.size,
		producerRows: parseStream(producerRun.stdout).rows.size,
		controls: controls.length,
	},
	exitCodes: { oracle: oracleRun.exitCode, producer: producerRun.exitCode },
	verdict: {
		ok: verdict.ok,
		violations: verdict.violations,
	},
	controls,
	sha256: {
		oracleStream: createHash("sha256").update(oracleRun.stdout).digest("hex"),
		producerStream: createHash("sha256").update(producerRun.stdout).digest("hex"),
	},
}
writeFileSync(join(EVIDENCE_DIR, "correspondence-receipt.json"), `${JSON.stringify(receipt, null, 2)}\n`, "utf8")

process.stdout.write(`correspondence ok=${ok}\n`)
process.stdout.write(`  roster=${roster.cases.length} oracleRows=${receipt.counts.oracleRows} producerRows=${receipt.counts.producerRows}\n`)
process.stdout.write(`  oracleExit=${oracleRun.exitCode} producerExit=${producerRun.exitCode}\n`)
process.stdout.write(`  verdictViolations=${verdict.violations.length} controlsPass=${controlsAllPass} identityControls=${identityControlsPass}\n`)
for (const c of controls) {
	process.stdout.write(`  ${c.id} rejected=${c.rejected} intended=${c.matchedIntendedPredicate} code=${c.expectedCode}\n`)
}
process.exitCode = ok ? 0 : 1

