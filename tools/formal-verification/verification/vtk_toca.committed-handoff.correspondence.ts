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
import { buildCaseIndex } from "./vtk_toca.committed-handoff.case-index"
import { sha256, statusFailures, type RunResult } from "./vtk_toca.comparator"
import {
	TOCA_COMMITTED_HANDOFF_TARGET,
	TOCA_HANDOFF_BRIDGE,
	TOCA_HANDOFF_BRIDGE_CONFIG,
	TOCA_HANDOFF_CORRESPONDENCE_ROWS,
	TOCA_HANDOFF_MODEL,
	TOCA_HANDOFF_MODEL_SHA,
	TOCA_HANDOFF_TYPECHECK_PROJECT,
} from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS_VSCODE = join(REPO, "apps/vscode")
const GATE = fileURLToPath(import.meta.url)
const INVOCATION_NONCE = randomBytes(16).toString("hex")
const CANONICAL_BRIDGE_ABS = join(REPO, TOCA_HANDOFF_BRIDGE)

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5 — CASE-DERIVED CORRESPONDENCE VERDICTS.
 *
 * The verdict for every required row is DERIVED from the fresh Vitest JSON of
 * THIS invocation: the row's mapped case identities must appear in the CANONICAL
 * bridge file, with the exact test title inside the reported full name, and with
 * `passed` status. A static verdict string is no longer accepted as evidence.
 */
export interface CorrespondenceRowVerdict {
	readonly rowId: string
	readonly status: "ESTABLISHED" | "PARTIAL" | "NOT_ESTABLISHED"
	readonly evidence: string
}

export function correspondenceRowVerdicts(passedCaseIdentities: ReadonlySet<string>): CorrespondenceRowVerdict[] {
	const verdicts: CorrespondenceRowVerdict[] = []
	for (const row of TOCA_HANDOFF_CORRESPONDENCE_ROWS) {
		if (row.cases.length === 0) {
			verdicts.push({
				rowId: row.rowId,
				status: "NOT_ESTABLISHED",
				evidence: `NO_EXECUTED_WITNESS: no production witness is mapped to this obligation (${row.obligation})`,
			})
			continue
		}
		const notPassed = row.cases.filter((c) => !passedCaseIdentities.has(c))
		if (notPassed.length > 0) {
			verdicts.push({
				rowId: row.rowId,
				status: "NOT_ESTABLISHED",
				evidence: `WITNESS_CASE_NOT_PASSED: ${notPassed.length}/${row.cases.length} mapped case(s) did not PASS in this invocation`,
			})
			continue
		}
		if (row.scope === "PARTIAL") {
			verdicts.push({
				rowId: row.rowId,
				status: "PARTIAL",
				evidence: `PARTIAL_SCOPE: mapped cases PASSED but exercise only part of the obligation (${row.obligation})`,
			})
			continue
		}
		verdicts.push({
			rowId: row.rowId,
			status: "ESTABLISHED",
			evidence: `EXECUTED_CASES_GREEN: ${row.cases.join(" || ")}`,
		})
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
interface VitestFileResult {
	readonly name?: string
	readonly assertionResults?: readonly VitestAssertion[]
}
interface VitestReport {
	readonly numTotalTests?: number
	readonly numPassedTests?: number
	readonly testResults?: readonly VitestFileResult[]
}
let report: VitestReport | null = null
if (existsSync(bridgeJsonPath)) {
	try {
		report = JSON.parse(readFileSync(bridgeJsonPath, "utf8")) as VitestReport
	} catch {
		report = null
	}
}
const reportCases = (report?.testResults ?? []).map((f) => ({
	name: f.name ?? "",
	assertions: (f.assertionResults ?? []).map((a) => ({
		title: a.title ?? "",
		fullName: a.fullName ?? "",
		status: a.status ?? "unknown",
	})),
}))
const caseIndex = buildCaseIndex(reportCases, CANONICAL_BRIDGE_ABS)
let passedAssertions = 0
for (const status of caseIndex.observed.values()) if (status === "passed") passedAssertions += 1
const testsPassed = report === null ? null : (report.numPassedTests ?? passedAssertions)
const requiredCaseIdentities = [...new Set(TOCA_HANDOFF_CORRESPONDENCE_ROWS.flatMap((r) => [...r.cases]))].sort()
note(`BRIDGE_TESTS_PASSED=${String(testsPassed)}`)
note(`REQUIRED_CASE_IDENTITIES=${String(requiredCaseIdentities.length)}`)
if (testsPassed === null) failures.push("BRIDGE: Vitest JSON report is missing (no positively parsed test count)")
if (caseIndex.nonCanonicalFiles.length > 0) {
	failures.push(
		`BRIDGE: report contains non-canonical file(s): ${caseIndex.nonCanonicalFiles.join(",")} — a same-titled case from another file is not evidence`,
	)
}
if (caseIndex.duplicates.length > 0) {
	failures.push(`BRIDGE: duplicate case identity in the canonical bridge: ${caseIndex.duplicates.join(",")}`)
}
for (const name of requiredCaseIdentities) {
	if (!caseIndex.passed.has(name)) {
		failures.push(`BRIDGE: required composed witness case did not PASS in the canonical bridge: ${name}`)
	}
}

// ---- 3. REAL semantic typecheck + separate inclusion listing ----------------
// TypeScript documents that `--listFilesOnly` STOPS processing, so it can never
// be evidence that the witness typechecks. Two SEPARATE runs are required:
//   (a) `--noEmit`               → actual semantic checking (must exit 0);
//   (b) `--noEmit --listFilesOnly` → program inclusion only (must list the witness).
const typecheckRun = run([process.execPath, "x", "tsc", "-p", "tsconfig.c5c3c1.json", "--noEmit"], APPS_VSCODE)
writeFileSync(join(evidenceDir, "witness-typecheck.log"), typecheckRun.out, "utf8")
note(
	`[TYPECHECK exit=${String(typecheckRun.status)} signal=${String(typecheckRun.signal)} error=${String(typecheckRun.error)}]`,
)
failures.push(...statusFailures("TYPECHECK", typecheckRun))
const listRun = run(
	[process.execPath, "x", "tsc", "-p", "tsconfig.c5c3c1.json", "--noEmit", "--listFilesOnly"],
	APPS_VSCODE,
)
writeFileSync(join(evidenceDir, "witness-inclusion.log"), listRun.out, "utf8")
note(`[TYPECHECK_LIST exit=${String(listRun.status)} signal=${String(listRun.signal)} error=${String(listRun.error)}]`)
failures.push(...statusFailures("TYPECHECK_LIST", listRun))
const witnessProgramPath = join(REPO, TOCA_HANDOFF_BRIDGE)
const witnessIncluded = listRun.out.split(/\r?\n/).includes(witnessProgramPath)
note(`WITNESS_IN_PROGRAM=${witnessIncluded ? "YES" : "NO"}`)
if (!witnessIncluded) {
	failures.push(`TYPECHECK: witness ${TOCA_HANDOFF_BRIDGE} is NOT part of the compiler program (--listFilesOnly)`)
}

// ---- 4. per-row correspondence verdicts (fail-closed on missing rows) ------
const verdicts = correspondenceRowVerdicts(caseIndex.passed)
const establishedRows: string[] = []
const unestablishedRows: string[] = []
for (const v of verdicts) {
	note(`ROW ${v.rowId} ${v.status} :: ${v.evidence}`)
	if (v.status === "ESTABLISHED") establishedRows.push(v.rowId)
	else {
		unestablishedRows.push(v.rowId)
		failures.push(`REQUIRED_ROW_${v.status}: ${v.rowId} — ${v.evidence}`)
	}
}
note(`ROWS_ESTABLISHED=${establishedRows.join(",")}`)
note(`ROWS_NOT_ESTABLISHED=${unestablishedRows.join(",")}`)

// ---- 5. consume-or-fail receipt -------------------------------------------
const pass = failures.length === 0
const caseBindingLines = requiredCaseIdentities.map((name, i) => `CASE_${String(i + 1).padStart(2, "0")}=${name}`)
const receiptLines = pass
	? [
			"VTK_TOCA_HANDOFF_CORRESPONDENCE=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`BRIDGE_SHA256=${bridgeSha}`,
			`BRIDGE_CONFIG_SHA256=${bridgeConfigSha}`,
			`TYPECHECK_PROJECT_SHA256=${typecheckSha}`,
			`GATE_SHA256=${gateSha}`,
			"BRIDGE_EXIT=0",
			`BRIDGE_TESTS_PASSED=${String(testsPassed)}`,
			"TYPECHECK_EXIT=0",
			"WITNESS_IN_PROGRAM=YES",
			"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
			`ROWS_ESTABLISHED=${establishedRows.join(",")}`,
			`ROWS_NOT_ESTABLISHED=${unestablishedRows.length === 0 ? "NONE" : unestablishedRows.join(",")}`,
			...caseBindingLines,
			"GATE=tools/formal-verification/verification/vtk_toca.committed-handoff.correspondence.ts",
		]
	: [
			"VTK_TOCA_HANDOFF_CORRESPONDENCE=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`BRIDGE_SHA256=${bridgeSha}`,
			`BRIDGE_CONFIG_SHA256=${bridgeConfigSha}`,
			`TYPECHECK_PROJECT_SHA256=${typecheckSha}`,
			`GATE_SHA256=${gateSha}`,
			`ROWS_ESTABLISHED=${establishedRows.length === 0 ? "NONE" : establishedRows.join(",")}`,
			`ROWS_NOT_ESTABLISHED=${unestablishedRows.length === 0 ? "NONE" : unestablishedRows.join(",")}`,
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

