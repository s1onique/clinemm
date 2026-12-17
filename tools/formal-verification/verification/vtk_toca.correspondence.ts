// ACT-CLINEMM-VTK-TOCA-01-C2 — EXECUTABLE PRODUCTION CORRESPONDENCE GATE (W1).
//
// The correspondence authority executes the paired actual-production/model
// trace bridge (apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts)
// through the local pinned Vitest runner, then INDEPENDENTLY validates:
//   - the bridge exited 0 and Vitest reported the expected passed tests,
//   - the model side (FORMAL_MODEL_VERIFIED, compiled corrected model) and the
//     production side (REAL_PRODUCTION_SEAM, scripted transport) emitted the
//     SAME ordered canonical semantic rows,
//   - the required scenario/step roster is present and non-empty,
//   - the corrected model identity is byte-conserved.
// It is FAIL-CLOSED: any missing/spawn/signal/nonzero/roster/identity issue
// writes a FAIL receipt and exits nonzero. Expected rows are NEVER derived from
// production — the model side is computed independently by the compiled model;
// the two sides are only COMPARED here.
import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import { sha256, statusFailures, type RunResult } from "./vtk_toca.comparator"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const BRIDGE = "src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts"
const EXPECTED_MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const MODEL = join(HERE, "vtk_toca.terminal-authority.dfy")
const BUN = process.env.BUN_BIN ?? process.execPath
const EXPECTED_STEPS = ["s0", "s1", "s2", "s3"] as const

let evidenceDir: string
try {
	evidenceDir = resolveTocaEvidenceOut(REPO)
} catch (e) {
	console.error(`VTK_TOCA_CORRESPONDENCE=FAIL\nFAILURE=EVIDENCE_DESTINATION: ${e instanceof Error ? e.message : String(e)}`)
	process.exit(1)
}
const RECEIPT = join(evidenceDir, "correspondence-receipt.txt")
const LOG = join(evidenceDir, "correspondence.log")
const log: string[] = []
const failures: string[] = []
const note = (s: string): void => {
	log.push(s)
}

note(`GATE=tools/formal-verification/verification/vtk_toca.correspondence.ts`)
note(`BRIDGE=${BRIDGE}`)
note(`EVIDENCE_DIR=${evidenceDir}`)

// ---- 1. model identity -----------------------------------------------------
if (!existsSync(MODEL)) {
	failures.push(`MODEL_IDENTITY: model missing at ${MODEL}`)
} else {
	const modelSha = sha256(readFileSync(MODEL))
	note(`MODEL_SHA256=${modelSha}`)
	if (modelSha !== EXPECTED_MODEL_SHA256) {
		failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != expected ${EXPECTED_MODEL_SHA256}`)
	}
}

// ---- 2. execute the paired bridge through Vitest ---------------------------
function run(argv: readonly string[], cwd: string): RunResult {
	const r = spawnSync(argv[0], argv.slice(1), {
		cwd,
		encoding: "utf8",
		env: { ...process.env },
		maxBuffer: 64 * 1024 * 1024,
	})
	return {
		status: r.status,
		signal: r.signal,
		error: r.error ? r.error.message : null,
		out: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

const res = run([BUN, "x", "vitest", "run", BRIDGE, "--config", "vitest.config.ts"], APPS)
note(`[VITEST exit=${String(res.status)} signal=${String(res.signal)} error=${String(res.error)}]`)
note(res.out)
failures.push(...statusFailures("VITEST", res))

const summary = /Tests\s+(\d+)\s+passed\s+\((\d+)\)/.exec(res.out)
const testsPassed = summary ? Number(summary[1]) : null
const testsTotal = summary ? Number(summary[2]) : null
note(`TESTS_PASSED=${String(testsPassed)} TESTS_TOTAL=${String(testsTotal)}`)
if (testsPassed === null || testsTotal === null) {
	failures.push("VITEST: test summary line missing")
} else {
	if (testsPassed < 1) failures.push(`VITEST: zero passing tests (${testsPassed})`)
	if (testsPassed !== testsTotal) failures.push(`VITEST: skipped/failing tests (${testsPassed}/${testsTotal})`)
}

// ---- 3. parse the two independently-produced row sequences -----------------
function parseRows(prefix: string): string[] | null {
	const m = new RegExp(`${prefix} (\\[[^\\n]*\\])`).exec(res.out)
	if (m === null) return null
	try {
		const parsed = JSON.parse(m[1]!) as unknown
		if (!Array.isArray(parsed)) return null
		return parsed.map((x) => String(x))
	} catch {
		return null
	}
}
const modelRows = parseRows("TOCA_C2_BRIDGE_MODEL")
const prodRows = parseRows("TOCA_C2_BRIDGE_PROD")
if (modelRows === null) failures.push("ROSTER: model row sequence missing/unparseable")
if (prodRows === null) failures.push("ROSTER: production row sequence missing/unparseable")
if (modelRows !== null) note(`MODEL_ROWS=${JSON.stringify(modelRows)}`)
if (prodRows !== null) note(`PROD_ROWS=${JSON.stringify(prodRows)}`)

let exactEqual = false
if (modelRows !== null && prodRows !== null) {
	if (modelRows.length === 0 || prodRows.length === 0) {
		failures.push("ROSTER: empty row sequence")
	}
	if (modelRows.length !== EXPECTED_STEPS.length) {
		failures.push(`ROSTER: model row count ${modelRows.length} != expected ${EXPECTED_STEPS.length}`)
	}
	for (let i = 0; i < EXPECTED_STEPS.length; i += 1) {
		const want = `${EXPECTED_STEPS[i]}|`
		if (!modelRows[i]?.startsWith(want)) failures.push(`ROSTER: model row ${i} does not start with ${want}`)
		if (!prodRows[i]?.startsWith(want)) failures.push(`ROSTER: prod row ${i} does not start with ${want}`)
	}
	if (modelRows.length !== prodRows.length) {
		failures.push(`COMPARE: model row count ${modelRows.length} != prod row count ${prodRows.length}`)
	} else {
		for (let i = 0; i < modelRows.length; i += 1) {
			if (modelRows[i] !== prodRows[i]) {
				failures.push(`COMPARE: row ${i} mismatch: model [${modelRows[i]}] != prod [${prodRows[i]}]`)
			}
		}
	}
	exactEqual = failures.filter((f) => f.startsWith("COMPARE:") || f.startsWith("ROSTER:")).length === 0
}
note(`EXACT_ORDERED_EQUALITY=${exactEqual ? "EXACT" : "MISMATCH"}`)

// ---- 4. write the receipt (fail-closed) ------------------------------------
const passed = failures.length === 0
const lines = [
	`VTK_TOCA_CORRESPONDENCE=${passed ? "PASS" : "FAIL"}`,
	`MODEL_SHA256=${sha256(readFileSync(MODEL))}`,
	`BRIDGE=${BRIDGE}`,
	`SCENARIO_COUNT=1`,
	`STEP_COUNT=${EXPECTED_STEPS.length}`,
	`EXACT_ORDERED_EQUALITY=${exactEqual ? "EXACT" : "MISMATCH"}`,
	`VITEST_EXIT=${String(res.status)}`,
	`CORRESPONDENCE_TEST_ROOT=receipt-backed-discharge`,
]
if (!passed) {
	for (const f of failures) lines.push(`FAILURE=${f}`)
}
writeFileSync(RECEIPT, `${lines.join("\n")}\n`, "utf8")
writeFileSync(LOG, `${log.join("\n")}\n`, "utf8")
if (passed) {
	console.log(`VTK_TOCA_CORRESPONDENCE=PASS exact=${exactEqual}`)
	process.exit(0)
} else {
	console.error(`VTK_TOCA_CORRESPONDENCE=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
