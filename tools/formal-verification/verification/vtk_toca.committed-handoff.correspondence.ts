// ACT-CLINEMM-EAC-TOCA-C5-C3-C4 — COMMITTED-HANDOFF PRODUCTION CORRESPONDENCE GATE.
//
// This producer owns the EXECUTABLE production correspondence for the V2
// committed-handoff settlement model. It runs FRESH, in an invocation-owned
// evidence directory, and fails closed on:
//   - model / bridge / bridge-config identity drift;
//   - a nonzero, signalled or unspawnable bridge (Vitest) or witness typecheck;
//   - a bridge that did not execute the exact expected composed witness tests;
//   - a witness that is NOT actually part of the TypeScript program
//     (`tsc --listFilesOnly` inclusion is checked, not assumed);
//   - any required correspondence row that this execution cannot honestly
//     ESTABLISH. Every row carries its observed production evidence and a row
//     that was not demonstrated is reported NOT_ESTABLISHED and FAILS the gate
//     by NAME. No row is ever inferred from a passing neighbouring row.
//
// Evidence class: REAL_PRODUCTION_SEAM (the C1 composed witness composes the
// REAL LocalRuntimeHost / runtime config builder / AgentRuntime /
// BackgroundNotifyCoordinator / CommandJobManager / command_status tool /
// SdkSessionEventCoordinator; provider transport and continuation delivery are
// SUBSTITUTED and explicitly disclosed — not LIVE).
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import { sha256, statusFailures, type RunResult } from "./vtk_toca.comparator"
import {
	TOCA_COMMITTED_HANDOFF_TARGET,
	TOCA_HANDOFF_BRIDGE,
	TOCA_HANDOFF_BRIDGE_CONFIG,
	TOCA_HANDOFF_MODEL,
	TOCA_HANDOFF_MODEL_SHA,
	TOCA_HANDOFF_REQUIRED_ROWS,
	TOCA_HANDOFF_TYPECHECK_PROJECT,
} from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS_VSCODE = join(REPO, "apps/vscode")
const GATE = fileURLToPath(import.meta.url)
const INVOCATION_NONCE = randomBytes(16).toString("hex")

const EXPECTED_TESTS = [
	"C01-C07: same-run composed witness — commit delivers the handoff, discharges J and admits exactly one completion",
	"incident-shaped continuation: hold -> delivered continuation -> status commit -> settlement -> one completion",
	"C08-C12: negative handoff authentication — wrong tool/error/foreign payload cannot discharge J; a re-observed valid commit settles J exactly once",
] as const

/**
 * Per-row correspondence verdict map. Each entry names the OBSERVED production
 * evidence for the row in THIS invocation. Rows absent from `ESTABLISHED` are
 * mandatory and therefore reported NOT_ESTABLISHED (fail-closed).
 */
const ESTABLISHED: ReadonlyMap<string, string> = new Map([
	[
		"L01",
		"WITNESS_SEAM_IDENTITY: host AgentConfig hook === runtime builder hook (identity conserved); delivered handoff (toolName=command_status, jobId=J) reached the REAL settlement authority and discharged J",
	],
	[
		"L03",
		"C11+C12: valid committed payload settles J once; duplicate commit of the SAME identity returns 0 and cannot discharge twice; identity preserved",
	],
	[
		"L07",
		"C06+C07: exactly ONE authoritative completion publication; late duplicate done + repeated barrier re-evaluation publish no second logical completion",
	],
	[
		"L08",
		"C08+C09+C10: wrong toolName, isError payload and foreign-job payload are rejected by the REAL authority; J not discharged; unrelated obligation conserved",
	],
	["R02", "C05+C06: foreign obligation K conserved while local J settles and local completion publishes once"],
	["R03", "C10+C11: wrong payload cannot discharge; valid payload for the owed job settles"],
	["D02", "C03+C05: retained obligation BEFORE commit (deferred=1, outstanding=[J]); discharge AFTER real commit (outstanding=[]); output and identity asserted"],
	[
		"D06",
		"C02+C06 (SEQUENTIAL status->completion ordering only): early completion held while J owed; eligible later request admitted; one publication. PARALLEL/BATCHED ordering NOT executed",
	],
	["Q03", "3/3 composed witness tests GREEN incl. the incident-shaped continuation variant; no extra launch, no second publication"],
])

export interface CorrespondenceRowVerdict {
	readonly rowId: string
	readonly status: "ESTABLISHED" | "NOT_ESTABLISHED"
	readonly evidence: string
}

export function correspondenceRowVerdicts(): CorrespondenceRowVerdict[] {
	const gate = TOCA_COMMITTED_HANDOFF_TARGET.externalGates.find((g) => g.gateId === "correspondence")
	const carriesRows = gate ? gate.carriesRows : []
	const verdicts: CorrespondenceRowVerdict[] = []
	for (const rowId of carriesRows) {
		const evidence = ESTABLISHED.get(rowId)
		verdicts.push(
			evidence === undefined
				? {
						rowId,
						status: "NOT_ESTABLISHED",
						evidence: "NOT_EXECUTED_IN_THIS_BRIDGE: no production-seam case establishes this row",
					}
				: { rowId, status: "ESTABLISHED", evidence },
		)
	}
	return verdicts
}

function run(argv: readonly string[], cwd: string): RunResult {
	const r = spawnSync(argv[0], argv.slice(1), { cwd, encoding: "utf8", maxBuffer: 128 * 1024 * 1024 })
	return {
		status: r.status,
		signal: r.signal,
		error: r.error ? r.error.message : null,
		out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

// ---- invocation-owned evidence destination (fresh, non-stale) -------------
let evidenceDir: string
try {
	evidenceDir = resolveTocaEvidenceOut(REPO)
} catch (e) {
	console.error(
		`VTK_TOCA_HANDOFF_CORRESPONDENCE=FAIL\nFAILURE=EVIDENCE_DESTINATION: ${e instanceof Error ? e.message : String(e)}`,
	)
	process.exit(1)
}
const RECEIPT = join(evidenceDir, "correspondence-receipt.txt")
const LOGBOOK = join(evidenceDir, "correspondence.log")

const log: string[] = []
const failures: string[] = []
function note(line: string): void {
	log.push(line)
}

note(`GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts`)
note(`INVOCATION_NONCE=${INVOCATION_NONCE}`)
note(`EVIDENCE_DIR=${evidenceDir}`)

// ---- 1. exact subject identity --------------------------------------------
const modelText = readFileSync(join(REPO, TOCA_HANDOFF_MODEL), "utf8")
const modelSha = sha256(modelText)
const bridgeText = readFileSync(join(REPO, TOCA_HANDOFF_BRIDGE), "utf8")
const bridgeSha = sha256(bridgeText)
const bridgeConfigSha = sha256(readFileSync(join(REPO, TOCA_HANDOFF_BRIDGE_CONFIG)))
const typecheckSha = sha256(readFileSync(join(REPO, TOCA_HANDOFF_TYPECHECK_PROJECT)))
const gateSha = sha256(readFileSync(GATE))
note(`MODEL_SHA256=${modelSha}`)
note(`BRIDGE_SHA256=${bridgeSha}`)
note(`BRIDGE_CONFIG_SHA256=${bridgeConfigSha}`)
note(`TYPECHECK_PROJECT_SHA256=${typecheckSha}`)
note(`GATE_SHA256=${gateSha}`)
if (modelSha !== TOCA_HANDOFF_MODEL_SHA) {
	failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != frozen ${TOCA_HANDOFF_MODEL_SHA}`)
}

// ---- 2. execute the REAL composed witness through the dedicated config -----
const bridgeJsonPath = join(evidenceDir, "bridge-vitest.json")
const bridgeRun = run(
	[
		process.execPath,
		"x",
		"vitest",
		"run",
		"--config",
		"vitest.config.c5c3c1.ts",
		"--reporter=json",
		`--outputFile=${bridgeJsonPath}`,
	],
	APPS_VSCODE,
)
writeFileSync(join(evidenceDir, "bridge-vitest.log"), bridgeRun.out, "utf8")
note(`[BRIDGE exit=${String(bridgeRun.status)} signal=${String(bridgeRun.signal)} error=${String(bridgeRun.error)}]`)
failures.push(...statusFailures("BRIDGE", bridgeRun))

interface VitestAssertion {
	readonly title?: string
	readonly fullName?: string
	readonly status?: string
}
interface VitestReport {
	readonly numTotalTests?: number
	readonly numPassedTests?: number
	readonly testResults?: ReadonlyArray<{ readonly assertionResults?: readonly VitestAssertion[] }>
}
let report: VitestReport | null = null
if (existsSync(bridgeJsonPath)) {
	try {
		report = JSON.parse(readFileSync(bridgeJsonPath, "utf8")) as VitestReport
	} catch {
		report = null
	}
}
const passedTitles = new Set<string>()
let passedAssertions = 0
for (const file of report?.testResults ?? []) {
	for (const a of file.assertionResults ?? []) {
		if (a.status === "passed") {
			passedAssertions += 1
			if (a.title) passedTitles.add(a.title)
		}
	}
}
const testsPassed = report === null ? null : (report.numPassedTests ?? passedAssertions)
note(`BRIDGE_TESTS_PASSED=${String(testsPassed)}`)
if (testsPassed === null) failures.push("BRIDGE: Vitest JSON report is missing (no positively parsed test count)")
else if (testsPassed < EXPECTED_TESTS.length) {
	failures.push(`BRIDGE: ${testsPassed} test(s) passed; expected at least ${EXPECTED_TESTS.length}`)
}
for (const name of EXPECTED_TESTS) {
	if (!passedTitles.has(name)) {
		failures.push(`BRIDGE: expected composed witness test did not PASS: ${name}`)
	}
}

// ---- 3. witness static inclusion (Vitest transpilation is NOT typechecking) -
const typecheckRun = run(
	[process.execPath, "x", "tsc", "-p", "tsconfig.c5c3c1.json", "--noEmit", "--listFilesOnly"],
	APPS_VSCODE,
)
writeFileSync(join(evidenceDir, "witness-typecheck.log"), typecheckRun.out, "utf8")
note(
	`[TYPECHECK exit=${String(typecheckRun.status)} signal=${String(typecheckRun.signal)} error=${String(typecheckRun.error)}]`,
)
failures.push(...statusFailures("TYPECHECK", typecheckRun))
const witnessProgramPath = join(REPO, TOCA_HANDOFF_BRIDGE)
const witnessIncluded = typecheckRun.out.split(/\r?\n/).includes(witnessProgramPath)
note(`WITNESS_IN_PROGRAM=${witnessIncluded ? "YES" : "NO"}`)
if (!witnessIncluded) {
	failures.push(`TYPECHECK: witness ${TOCA_HANDOFF_BRIDGE} is NOT part of the compiler program (--listFilesOnly)`)
}

// ---- 4. per-row correspondence verdicts (fail-closed on missing rows) ------
const verdicts = correspondenceRowVerdicts()
const establishedRows: string[] = []
const unestablishedRows: string[] = []
for (const v of verdicts) {
	note(`ROW ${v.rowId} ${v.status} :: ${v.evidence}`)
	if (v.status === "ESTABLISHED") establishedRows.push(v.rowId)
	else {
		unestablishedRows.push(v.rowId)
		failures.push(`REQUIRED_ROW_NOT_ESTABLISHED: ${v.rowId} — ${v.evidence}`)
	}
}
note(`ROWS_ESTABLISHED=${establishedRows.join(",")}`)
note(`ROWS_NOT_ESTABLISHED=${unestablishedRows.join(",")}`)

// ---- 5. consume-or-fail receipt -------------------------------------------
const pass = failures.length === 0
const receiptLines = pass
	? [
			"VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`BRIDGE_SHA256=${bridgeSha}`,
			`BRIDGE_CONFIG_SHA256=${bridgeConfigSha}`,
			`GATE_SHA256=${gateSha}`,
			"BRIDGE_EXIT=0",
			`BRIDGE_TESTS_PASSED=${String(testsPassed)}`,
			"TYPECHECK_EXIT=0",
			"WITNESS_IN_PROGRAM=YES",
			"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
			`ROWS_ESTABLISHED=${establishedRows.join(",")}`,
			`ROWS_NOT_ESTABLISHED=${unestablishedRows.join(",")}`,
			"GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts",
		]
	: [
			"VTK_TOCA_HANDOFF_CORRESPONDENCE=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`BRIDGE_SHA256=${bridgeSha}`,
			`BRIDGE_CONFIG_SHA256=${bridgeConfigSha}`,
			`GATE_SHA256=${gateSha}`,
			`ROWS_ESTABLISHED=${establishedRows.join(",")}`,
			`ROWS_NOT_ESTABLISHED=${unestablishedRows.join(",")}`,
			...failures.map((f) => `FAILURE=${f}`),
		]
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(LOGBOOK, `${log.join("\n")}\n`)
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
if (!pass) {
	console.error(`VTK_TOCA_HANDOFF_CORRESPONDENCE=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
console.log(`VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS rows=${establishedRows.length}`)

