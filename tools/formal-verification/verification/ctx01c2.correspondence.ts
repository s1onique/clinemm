// ACT-CLINEMM-CTX-01-C2 — NATIVE EXECUTABLE CORRESPONDENCE (C2 bounded model).
//
// The compiled VERIFIED Dafny oracle (`ctx01c2.correspondence-harness.dfy`)
// emits one canonical row per REGISTERED case transfer. This runner
// independently captures the REAL PRODUCTION module's rows for the SAME case
// population — through the production `authorizeContextAccountingScope` /
// `recordContextAccountingObservation` / `cutHostContextAccountingReportForSession`
// / `resolveContextAccountingReportForSession` / `isContextAccountingScopeRetired`
// / `occupancyPercentage` exports themselves — and requires an EXACT match.
//
// ABSTRACTION BOUNDARY (documented):
//  * `EvictCaches` abstracts BOTH the bounded cache eviction (retired markers >
//    MAX_RETIRED_SCOPES 1024, terminal snapshots > MAX_TERMINAL_SNAPSHOTS 256)
//    AND the live-registry eviction (registry > MAX_LIVE_SCOPES 64); the
//    production replay exceeds the ACTUAL bounds through the public API.
//  * Model-internal sizes (authority map, caches) are NOT compared: production
//    does not export them.
//  * `Authorise` is an OWNER action; the replay calls the production owner
//    admission function directly (the real receiving path is covered by the
//    extension seam witnesses).
//
//   bun tools/formal-verification/verification/ctx01c2.correspondence.ts <oracle.js>
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	isContextAccountingScopeRetired,
	occupancyPercentage,
	recordContextAccountingObservation,
	releaseContextAccountingScope,
	resolveContextAccountingReportForSession,
	retireContextAccountingScope,
	type ContextAccountingObservation,
} from "../../../apps/vscode/src/sdk/context-accounting-report.ts"

const oraclePath = process.argv[2]
if (oraclePath === undefined || !existsSync(oraclePath)) {
	console.error("usage: ctx01c2.correspondence.ts <oracle.js>")
	process.exit(2)
}

/** The REGISTERED case roster — frozen before execution. */
type CaseSpec = {
	readonly key: string
	readonly regSteps: readonly number[]
	readonly seq: number
	readonly rdg: number
	readonly chk: readonly string[]
}

const ROSTER: readonly CaseSpec[] = [
	{ key: "C2Q01", regSteps: [1, 2, 3, 4, 5], seq: 0, rdg: 0, chk: ["countConserved", "neverComplete"] },
	{ key: "C2Q02", regSteps: [], seq: 0, rdg: 0, chk: ["authCount", "atBound"] },
	{
		key: "C2Q05",
		regSteps: [1, 2, 3, 4],
		seq: 0,
		rdg: 0,
		chk: ["lossNeverComplete", "lossSurvivesEviction"],
	},
	{
		key: "C2Q06",
		regSteps: [1, 2],
		seq: 0,
		rdg: 0,
		chk: ["freshCount", "foreignPreserved", "freshComplete"],
	},
	{ key: "C2Q07", regSteps: [1, 2], seq: 0, rdg: 0, chk: ["admitIsIdentity", "neverComplete"] },
	{ key: "C2Q09", regSteps: [], seq: 1, rdg: 0, chk: [] },
	{ key: "C2Q10", regSteps: [], seq: 3, rdg: 0, chk: [] },
	{ key: "C2Q11", regSteps: [], seq: 1, rdg: 0, chk: [] },
	{ key: "C2Q12", regSteps: [], seq: 2, rdg: 0, chk: [] },
	{ key: "C2Q13", regSteps: [], seq: 0, rdg: 1, chk: [] },
	{ key: "C2Q14", regSteps: [], seq: 0, rdg: 2, chk: [] },
	{ key: "C2Q15", regSteps: [], seq: 0, rdg: 2, chk: [] },
	{ key: "C2Q16", regSteps: [], seq: 0, rdg: 1, chk: [] },
]

const ROSTER_KEYS = new Set(ROSTER.map((c) => c.key))
const EXPECTED_TOTAL = ROSTER.reduce(
	(sum, c) => sum + c.regSteps.length + c.seq + c.rdg + c.chk.length,
	0,
)

// ---- 1. the FRESH compiled oracle ------------------------------------------
const oracleBytes = readFileSync(oraclePath)
const oracleSha = createHash("sha256").update(oracleBytes).digest("hex")
const run = spawnSync(process.execPath, [oraclePath], {
	encoding: "utf8",
	env: { ...process.env, NODE_PATH: resolve(import.meta.dir, "..", "node_modules") },
})
if (run.status !== 0) {
	console.error(`oracle exited ${run.status}: ${run.stderr ?? ""}`)
	process.exit(1)
}
const oracleRows = (run.stdout ?? "")
	.split("\n")
	.map((line) => line.trim())
	.filter((line) => line.length > 0)

// ---- 2. the REGISTERED-ROSTER EXACTNESS check ------------------------------
const problems: string[] = []
const byCase = new Map<string, string[][]>()
for (const row of oracleRows) {
	const cells = row.split("|")
	if (!["REG", "SEQ", "RDG", "CHK"].includes(cells[0] ?? "")) {
		problems.push(`unknown row prefix: ${row}`)
		continue
	}
	const name = cells[1] ?? ""
	if (!ROSTER_KEYS.has(name)) problems.push(`UNREGISTERED case row: ${row}`)
	const bucket = byCase.get(name) ?? []
	bucket.push(cells)
	byCase.set(name, bucket)
}
if (oracleRows.length !== EXPECTED_TOTAL) {
	problems.push(`row cardinality: expected ${EXPECTED_TOTAL}, oracle emitted ${oracleRows.length}`)
}
for (const spec of ROSTER) {
	const rows = byCase.get(spec.key)
	if (rows === undefined) {
		problems.push(`MISSING registered case: ${spec.key}`)
		continue
	}
	const regSteps = rows.filter((c) => c[0] === "REG").map((c) => Number(c[2]))
	if (JSON.stringify(regSteps) !== JSON.stringify(spec.regSteps)) {
		problems.push(
			`${spec.key}: REG steps ${JSON.stringify(regSteps)} != registered ${JSON.stringify(spec.regSteps)}`,
		)
	}
	const seqCount = rows.filter((c) => c[0] === "SEQ").length
	if (seqCount !== spec.seq) problems.push(`${spec.key}: SEQ rows ${seqCount} != registered ${spec.seq}`)
	const rdgCount = rows.filter((c) => c[0] === "RDG").length
	if (rdgCount !== spec.rdg) problems.push(`${spec.key}: RDG rows ${rdgCount} != registered ${spec.rdg}`)
	const chkTokens = rows.filter((c) => c[0] === "CHK").map((c) => c[2] ?? "")
	if (JSON.stringify(chkTokens) !== JSON.stringify(spec.chk)) {
		problems.push(
			`${spec.key}: CHK tokens ${JSON.stringify(chkTokens)} != registered ${JSON.stringify(spec.chk)}`,
		)
	}
}

// ---- 3. the REAL PRODUCTION replay -----------------------------------------
let nonce = 0
const scopeName = (label: string): string => `ctx01c2-${label}-${process.pid}-${(nonce += 1)}`
const K = { state: "single", attemptCount: 1, value: 90 }
function obs(key: string, input?: number): ContextAccountingObservation {
	return {
		occurrenceKey: key,
		identified: true,
		...(input !== undefined ? { reportedInputTotal: input } : {}),
		requestOccupancy: K as never,
		effectiveCapacity: 500,
		modelContextWindow: 128_000,
		effectiveCapacityScope: "inputBudget",
	}
}
/** Production resolution order: terminal snapshot, else live, else unavailable. */
const reportedCount = (scope: string): number =>
	resolveContextAccountingReportForSession(scope).snapshot.logicalRequests
/** `complete` AND still LIVE (production coverage + retirement marker). */
const liveComplete = (scope: string): boolean =>
	resolveContextAccountingReportForSession(scope).coverage === "complete" &&
	!isContextAccountingScopeRetired(scope)

/**
 * Production EVICTION: exceed the ACTUAL bounds — 80 live observed accumulators
 * (> MAX_LIVE_SCOPES 64, evicting the oldest live accumulator and marking its
 * authority entry lost) and 1030 observed+cuts (> MAX_RETIRED_SCOPES 1024 and >
 * MAX_TERMINAL_SNAPSHOTS 256).
 */
function evictProductionCaches(): void {
	const held: string[] = []
	for (let i = 0; i < 80; i += 1) {
		const x = scopeName("pressure")
		authorizeContextAccountingScope(x)
		recordContextAccountingObservation(x, obs(`pressure-${i}`, 10))
		held.push(x)
	}
	for (let i = 0; i < 1030; i += 1) {
		const x = scopeName("evict")
		authorizeContextAccountingScope(x)
		recordContextAccountingObservation(x, obs(`evict-${i}`, 10))
		cutHostContextAccountingReportForSession(x)
	}
	for (const x of held) retireContextAccountingScope(x)
}

function replayC2Q01(): string[] {
	const s = scopeName("q01")
	const rows: string[] = []
	authorizeContextAccountingScope(s)
	rows.push(`REG|C2Q01|1|${reportedCount(s)}|${liveComplete(s)}`)
	recordContextAccountingObservation(s, obs("q01-a", 100))
	rows.push(`REG|C2Q01|2|${reportedCount(s)}|${liveComplete(s)}`)
	cutHostContextAccountingReportForSession(s)
	rows.push(`REG|C2Q01|3|${reportedCount(s)}|${liveComplete(s)}`)
	evictProductionCaches()
	rows.push(`REG|C2Q01|4|${reportedCount(s)}|${liveComplete(s)}`)
	const before = reportedCount(s)
	recordContextAccountingObservation(s, obs("q01-b", 999))
	rows.push(`REG|C2Q01|5|${reportedCount(s)}|${liveComplete(s)}`)
	rows.push(`CHK|C2Q01|countConserved|${reportedCount(s) === before}`)
	rows.push(`CHK|C2Q01|neverComplete|${!liveComplete(s)}`)
	retireContextAccountingScope(s)
	return rows
}

function replayC2Q02(): string[] {
	const rows: string[] = []
	const created: string[] = []
	for (let i = 0; i < 5000; i += 1) {
		const x = scopeName("q02")
		if (authorizeContextAccountingScope(x)) created.push(x)
		else break
	}
	rows.push(`CHK|C2Q02|authCount|${created.length}`)
	const refused = authorizeContextAccountingScope(scopeName("q02-over")) === false
	rows.push(`CHK|C2Q02|atBound|${created.length === 4096 && refused}`)
	for (const x of created) retireContextAccountingScope(x)
	return rows
}

function replayC2Q05(): string[] {
	const s = scopeName("q05")
	const rows: string[] = []
	authorizeContextAccountingScope(s)
	recordContextAccountingObservation(s, obs("q05-a", 100))
	// The owner releases the live accounting: the accumulator is dropped and the
	// LOSS is carried on the authority entry (production `releaseContextAccountingScope`).
	releaseContextAccountingScope(s)
	rows.push(`REG|C2Q05|1|${reportedCount(s)}|${liveComplete(s)}`)
	recordContextAccountingObservation(s, obs("q05-b", 100))
	rows.push(`REG|C2Q05|2|${reportedCount(s)}|${liveComplete(s)}`)
	evictProductionCaches()
	rows.push(`REG|C2Q05|3|${reportedCount(s)}|${liveComplete(s)}`)
	recordContextAccountingObservation(s, obs("q05-c", 200))
	rows.push(`REG|C2Q05|4|${reportedCount(s)}|${liveComplete(s)}`)
	rows.push(`CHK|C2Q05|lossNeverComplete|${!liveComplete(s)}`)
	rows.push(
		`CHK|C2Q05|lossSurvivesEviction|${resolveContextAccountingReportForSession(s).coverage !== "complete"}`,
	)
	retireContextAccountingScope(s)
	return rows
}

function replayC2Q06(): string[] {
	const s = scopeName("q06")
	const fresh = scopeName("q06-fresh")
	const rows: string[] = []
	authorizeContextAccountingScope(s)
	recordContextAccountingObservation(s, obs("q06-a", 100))
	recordContextAccountingObservation(s, obs("q06-b", 250))
	rows.push(`REG|C2Q06|1|${reportedCount(s)}|${liveComplete(s)}`)
	authorizeContextAccountingScope(fresh)
	recordContextAccountingObservation(fresh, obs("q06-c", 20))
	rows.push(`REG|C2Q06|2|${reportedCount(fresh)}|${liveComplete(fresh)}`)
	rows.push(`CHK|C2Q06|freshCount|${reportedCount(fresh)}`)
	rows.push(`CHK|C2Q06|foreignPreserved|${reportedCount(s) === 2}`)
	rows.push(`CHK|C2Q06|freshComplete|${liveComplete(fresh)}`)
	retireContextAccountingScope(s)
	retireContextAccountingScope(fresh)
	return rows
}

function replayC2Q07(): string[] {
	const s = scopeName("q07")
	const rows: string[] = []
	rows.push(`REG|C2Q07|1|${reportedCount(s)}|${liveComplete(s)}`)
	recordContextAccountingObservation(s, obs("q07-a", 100))
	rows.push(`REG|C2Q07|2|${reportedCount(s)}|${liveComplete(s)}`)
	rows.push(`CHK|C2Q07|admitIsIdentity|${reportedCount(s) === 0}`)
	rows.push(`CHK|C2Q07|neverComplete|${!liveComplete(s)}`)
	return rows
}

function replaySequence(caseKey: string, values: readonly number[], finalKnown: boolean): string[] {
	const s = scopeName(caseKey.toLowerCase())
	authorizeContextAccountingScope(s)
	values.forEach((v, i) => recordContextAccountingObservation(s, obs(`${caseKey}-v${i}`, v)))
	// A FINAL observation that reports NO cumulative input (finalKnown = false).
	if (!finalKnown) recordContextAccountingObservation(s, obs(`${caseKey}-final`))
	const available =
		resolveContextAccountingReportForSession(s).snapshot.reportedInput.coverage === "available"
	retireContextAccountingScope(s)
	return [`SEQ|${caseKey}|${values.length}|${available}`]
}

function rdgRow(caseKey: string, value: number | null, capacity: number): string {
	const has = value !== null && capacity > 0
	const pct = has ? occupancyPercentage(value as number, capacity) : 0
	return `RDG|${caseKey}|${has}|${pct}`
}

// ---- 4. run the SAME registered population through PRODUCTION --------------
const productionRows: string[] = [
	...replayC2Q02(), // run FIRST: the authorisation bound needs an empty live map
	...replayC2Q01(),
	...replayC2Q05(),
	...replayC2Q06(),
	...replayC2Q07(),
	...replaySequence("C2Q09", [100], false),
	...replaySequence("C2Q10", [0], true),
	...replaySequence("C2Q10", [100, 250], true),
	...replaySequence("C2Q10", [100, 250], false),
	...replaySequence("C2Q11", [5000, 10], true),
	...replaySequence("C2Q12", [100, 100, 250], true),
	...replaySequence("C2Q12", [100, 250, 100], true),
	rdgRow("C2Q13", 90, 500),
	rdgRow("C2Q14", 90, 500),
	rdgRow("C2Q14", 90, 1000),
	rdgRow("C2Q15", 90, 0),
	rdgRow("C2Q15", null, 500),
	rdgRow("C2Q16", 600, 500),
]

// ---- 5. EXACT comparison ---------------------------------------------------
const sortedOracle = [...oracleRows].sort()
const sortedProduction = [...productionRows].sort()
if (sortedOracle.length !== sortedProduction.length) {
	problems.push(
		`row count mismatch: oracle ${sortedOracle.length} vs production ${sortedProduction.length}`,
	)
}
const oracleCounts = new Map<string, number>()
for (const row of sortedOracle) oracleCounts.set(row, (oracleCounts.get(row) ?? 0) + 1)
const productionCounts = new Map<string, number>()
for (const row of sortedProduction) productionCounts.set(row, (productionCounts.get(row) ?? 0) + 1)
for (const [row, count] of oracleCounts) {
	const prod = productionCounts.get(row) ?? 0
	if (prod !== count) problems.push(`ROW MISMATCH (oracle x${count}, production x${prod}): ${row}`)
}
for (const [row, count] of productionCounts) {
	if (!oracleCounts.has(row)) problems.push(`PRODUCTION-ONLY row (x${count}): ${row}`)
}

// ---- 6. report -------------------------------------------------------------
console.log(`oracle: ${oraclePath}`)
console.log(`oracleSha256: ${oracleSha}`)
console.log(`registeredCases: ${ROSTER.length}`)
console.log(`registeredRows: ${EXPECTED_TOTAL}`)
console.log(`oracleRows: ${oracleRows.length}`)
console.log(`productionRows: ${productionRows.length}`)
console.log(`exactMatches: ${sortedOracle.filter((r) => oracleCounts.get(r) === productionCounts.get(r)).length}`)
if (problems.length > 0) {
	for (const problem of problems) console.error(`PROBLEM: ${problem}`)
	console.error("CORRESPONDENCE: FAIL")
	process.exit(1)
}
console.log("CORRESPONDENCE: PASS")



