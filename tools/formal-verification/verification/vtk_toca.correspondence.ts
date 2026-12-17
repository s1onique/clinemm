// ACT-CLINEMM-VTK-TOCA-01-C3 — EXECUTABLE PRODUCTION CORRESPONDENCE GATE (W0).
//
// The correspondence authority executes the paired actual-production/model
// bridge (apps/vscode/src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts)
// through the local pinned Vitest runner under the DEDICATED bridge config
// (vitest.config.toca-correspondence.ts), then INDEPENDENTLY validates:
//   - the bridge exited 0 with the exact expected passing test count,
//   - the model identity is byte-conserved and the bridge/gate/subject hashes
//     are recorded for this invocation,
//   - EXACTLY the mandatory scenario roster is emitted, each scenario once,
//     with no duplicate/unknown output blocks,
//   - every structured row matches the EXACT grammar (strict field parse,
//     ordered step roster, strictly ascending unique held tokens from the
//     scenario's declared identity map — no shared -1 token),
//   - the model side (FORMAL_MODEL_VERIFIED, compiled corrected model) and the
//     production side (REAL_PRODUCTION_SEAM, scripted transport) emitted the
//     SAME ordered rows, and every settlement is backed by INDEPENDENT_POSITIVE
//     seam evidence (UNOBSERVABLE_AT_SEAM is rejected),
//   - every mandatory executed negative discriminator reported DETECTED.
// It is FAIL-CLOSED: any missing/spawn/signal/nonzero/roster/schema/identity
// issue writes a FAIL receipt and exits nonzero. Expected rows are NEVER
// derived from production — the model side is computed independently by the
// compiled model; the two sides are only COMPARED here.
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import {
	parseScenarioRowStrict,
	sha256,
	statusFailures,
	validateScenarioResultBlock,
	type RunResult,
	type ScenarioResultBlock,
} from "./vtk_toca.comparator"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const BRIDGE = "src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts"
const BRIDGE_CONFIG = "vitest.config.toca-correspondence.ts"
const GATE = fileURLToPath(import.meta.url)
const EXPECTED_MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const MODEL = join(HERE, "vtk_toca.terminal-authority.dfy")
const BUN = process.env.BUN_BIN ?? process.execPath
const INVOCATION_NONCE = randomBytes(16).toString("hex")

const SCENARIOS = [
	"SCN_RECEIPT_PATH",
	"SCN_SNAPSHOT_PATH",
	"SCN_RECEIPT_FOREIGN",
	"SCN_RECEIPT_WRONG_EVIDENCE",
	"SCN_RECEIPT_DUPLICATE",
	"SCN_UNRELATED_DEBT_CONSERVED",
	"SCN_RECEIPT_STALE_RECEIPT",
	"SCN_RECEIPT_EVIDENCE_MISMATCH",
] as const
/** Declared per-scenario ordered step roster. */
const SCENARIO_STEPS: Record<string, readonly string[]> = {
	SCN_RECEIPT_PATH: ["s0", "s1", "s2", "s3"],
	SCN_SNAPSHOT_PATH: ["s0", "s1", "s2", "s3"],
	SCN_RECEIPT_FOREIGN: ["s0", "s1", "s2", "s3"],
	SCN_RECEIPT_WRONG_EVIDENCE: ["s0", "s1", "s2", "s3"],
	SCN_RECEIPT_DUPLICATE: ["s0", "s1", "s2", "s3", "s4"],
	SCN_UNRELATED_DEBT_CONSERVED: ["s0", "s1", "s2", "s3"],
	SCN_RECEIPT_STALE_RECEIPT: ["s0", "s1", "s2", "s3", "s4"],
	SCN_RECEIPT_EVIDENCE_MISMATCH: ["s0", "s1", "s2", "s3", "s4"],
}
/** Declared per-scenario identity map: only these held tokens are known IDs. */
const SCENARIO_TOKENS: Record<string, ReadonlySet<number>> = {
	SCN_RECEIPT_PATH: new Set([10]),
	SCN_SNAPSHOT_PATH: new Set([10]),
	SCN_RECEIPT_FOREIGN: new Set([10]),
	SCN_RECEIPT_WRONG_EVIDENCE: new Set([10]),
	SCN_RECEIPT_DUPLICATE: new Set([10]),
	SCN_UNRELATED_DEBT_CONSERVED: new Set([10, 11]),
	SCN_RECEIPT_STALE_RECEIPT: new Set([10, 11]),
	SCN_RECEIPT_EVIDENCE_MISMATCH: new Set([10, 11]),
}
const EXPECTED_CONTROLS = [
	"WRONG_JOB_DOES_NOT_SETTLE",
	"WRONG_OWNER_DOES_NOT_SETTLE",
	"DUPLICATE_CONSUME_DOES_NOT_DOUBLE_SETTLE",
	"DISAPPEARANCE_WITHOUT_POSITIVE_EVIDENCE_REJECTED",
	"CORRUPTED_SAME_CARDINALITY_WRONG_IDENTITY_REJECTED",
	"WRONG_RESULT_CLASS_NOT_ADMITTED_AS_SETTLEMENT",
	"MISPLACED_HANDOFF_OR_OBSERVATION_FAILS",
] as const
const EXPECTED_TESTS_PASSED = 4
const GATE_HELD_TOKENS: ReadonlySet<number> = new Set([10, 11])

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
note(`INVOCATION_NONCE=${INVOCATION_NONCE}`)
note(`BRIDGE=${BRIDGE}`)
note(`BRIDGE_CONFIG=${BRIDGE_CONFIG}`)
note(`EVIDENCE_DIR=${evidenceDir}`)

// ---- 1. model / bridge / gate identity (recorded, never hash-only proof) ---
let modelSha = ""
if (!existsSync(MODEL)) {
	failures.push(`MODEL_IDENTITY: model missing at ${MODEL}`)
} else {
	modelSha = sha256(readFileSync(MODEL))
	note(`MODEL_SHA256=${modelSha}`)
	if (modelSha !== EXPECTED_MODEL_SHA256) {
		failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != expected ${EXPECTED_MODEL_SHA256}`)
	}
}
const bridgePath = join(APPS, BRIDGE)
let bridgeSha = ""
if (!existsSync(bridgePath)) {
	failures.push(`BRIDGE_IDENTITY: bridge missing at ${bridgePath}`)
} else {
	bridgeSha = sha256(readFileSync(bridgePath))
	note(`BRIDGE_SHA256=${bridgeSha}`)
}
const gateSha = sha256(readFileSync(GATE))
note(`GATE_SHA256=${gateSha}`)
if (!existsSync(join(APPS, BRIDGE_CONFIG))) {
	failures.push(`BRIDGE_CONFIG: dedicated bridge config missing at ${BRIDGE_CONFIG}`)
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

const res = run([BUN, "x", "vitest", "run", BRIDGE, "--config", BRIDGE_CONFIG], APPS)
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
	if (testsPassed !== testsTotal) failures.push(`VITEST: skipped/failing tests (${testsPassed}/${testsTotal})`)
	if (testsPassed !== EXPECTED_TESTS_PASSED) {
		failures.push(`VITEST: passed test count ${testsPassed} != expected ${EXPECTED_TESTS_PASSED}`)
	}
}

// ---- 3. strict protocol-block extraction --------------------------------
const outLines = res.out.split(/\r?\n/)
const blockLines = (prefix: string): string[] =>
	outLines.filter((l) => l.startsWith(`${prefix} `)).map((l) => l.slice(prefix.length + 1).trim())

const KNOWN_PREFIXES = [
	"TOCA_C3_BRIDGE_RESULT",
	"TOCA_C3_BRIDGE_CONTROLS",
	"TOCA_C3_BRIDGE_META",
] as const
// Reject ANY unknown TOCA_C3_BRIDGE_* output block (extra blocks are failures).
for (const line of outLines) {
	if (line.includes("TOCA_C3_BRIDGE_") && !KNOWN_PREFIXES.some((p) => line.includes(`${p} `))) {
		failures.push(`PROTOCOL: unknown output block line [${line.slice(0, 120)}]`)
	}
}

function parseJsonBlock(prefix: string): unknown[] | null {
	const raw = blockLines(prefix)
	if (raw.length === 0) {
		failures.push(`PROTOCOL: ${prefix} block missing`)
		return null
	}
	const parsed: unknown[] = []
	for (const text of raw) {
		try {
			parsed.push(JSON.parse(text))
		} catch {
			failures.push(`PROTOCOL: ${prefix} block unparseable`)
			return null
		}
	}
	return parsed
}

// ---- 4. scenario blocks: strict roster + schema + exact comparison --------
const expectedScenarioSet = new Set<string>(SCENARIOS)
const resultBlocksRaw = parseJsonBlock("TOCA_C3_BRIDGE_RESULT")
const blocks: ScenarioResultBlock[] = []
if (resultBlocksRaw !== null) {
	if (resultBlocksRaw.length !== SCENARIOS.length) {
		failures.push(`ROSTER: expected ${SCENARIOS.length} scenario result blocks, got ${resultBlocksRaw.length}`)
	}
	const seen = new Set<string>()
	for (const raw of resultBlocksRaw) {
		if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
			failures.push("SCHEMA: scenario result block is not an object")
			continue
		}
		const rec = raw as Record<string, unknown>
		const scenario = rec.scenario
		if (typeof scenario !== "string" || !expectedScenarioSet.has(scenario)) {
			failures.push(`ROSTER: unexpected scenario id [${String(scenario)}]`)
			continue
		}
		if (seen.has(scenario)) {
			failures.push(`PROTOCOL: duplicate scenario block ${scenario}`)
			continue
		}
		seen.add(scenario)
		const allowedKeys = new Set(["scenario", "model", "prod", "prodEvidence", "resultClass", "deferredSettlementReturn"])
		for (const key of Object.keys(rec)) {
			if (!allowedKeys.has(key)) failures.push(`SCHEMA: ${scenario} unexpected field [${key}]`)
		}
		if (!Array.isArray(rec.model) || !Array.isArray(rec.prod) || !Array.isArray(rec.prodEvidence)) {
			failures.push(`SCHEMA: ${scenario} model/prod/prodEvidence must be arrays`)
			continue
		}
		blocks.push({
			scenario,
			model: rec.model.map((x) => String(x)),
			prod: rec.prod.map((x) => String(x)),
			prodEvidence: (rec.prodEvidence as unknown[]).map((x) => {
				const item = (x ?? {}) as Record<string, unknown>
				return { step: String(item.step), evidence: String(item.evidence) }
			}),
		})
	}
	for (const scenario of SCENARIOS) {
		if (!seen.has(scenario)) failures.push(`ROSTER: missing scenario block ${scenario}`)
	}
	for (const scenario of SCENARIOS) {
		const block = blocks.find((b) => b.scenario === scenario)
		if (!block) continue
		const steps = SCENARIO_STEPS[scenario]
		const tokens = SCENARIO_TOKENS[scenario]
		if (!steps || !tokens) {
			failures.push(`ROSTER: no declared steps/identity map for ${scenario}`)
			continue
		}
		const validation = validateScenarioResultBlock(block, steps, tokens)
		failures.push(...validation.failures)
		note(`SCENARIO=${scenario} MODEL_ROWS=${JSON.stringify(block.model)}`)
		note(`SCENARIO=${scenario} PROD_ROWS=${JSON.stringify(block.prod)}`)
		note(`SCENARIO=${scenario} PROD_EVIDENCE=${JSON.stringify(block.prodEvidence)}`)
	}
}
const exactEqual = blocks.length === SCENARIOS.length && failures.filter((f) => f.startsWith("COMPARE:")).length === 0
note(`EXACT_ORDERED_EQUALITY=${exactEqual ? "EXACT" : "MISMATCH"}`)

// ---- 5. executed negative discriminator roster ----------------------------
const controlsRaw = parseJsonBlock("TOCA_C3_BRIDGE_CONTROLS")
let controlsDetected = 0
if (controlsRaw !== null) {
	if (controlsRaw.length !== 1) {
		failures.push(`PROTOCOL: expected exactly one CONTROLS block, got ${controlsRaw.length}`)
	} else {
		const arr = controlsRaw[0]
		if (!Array.isArray(arr)) {
			failures.push("PROTOCOL: CONTROLS block is not an array")
		} else {
			const byName = new Map<string, boolean>()
			for (const item of arr) {
				const rec = (item ?? {}) as Record<string, unknown>
				if (typeof rec.name !== "string" || typeof rec.detected !== "boolean") {
					failures.push("SCHEMA: control entry malformed")
					continue
				}
				if (byName.has(rec.name)) failures.push(`PROTOCOL: duplicate control ${rec.name}`)
				byName.set(rec.name, rec.detected)
			}
			for (const name of EXPECTED_CONTROLS) {
				const detected = byName.get(name)
				if (detected === undefined) failures.push(`CONTROLS: mandatory control ${name} missing`)
				else if (detected !== true) failures.push(`CONTROLS: control ${name} not detected`)
				else controlsDetected += 1
			}
			for (const extra of byName.keys()) {
				if (!(EXPECTED_CONTROLS as readonly string[]).includes(extra)) {
					failures.push(`CONTROLS: unexpected control ${extra}`)
				}
			}
		}
	}
}

// ---- 6. meta block: actual hashes + declared evidence class --------------
const metaRaw = parseJsonBlock("TOCA_C3_BRIDGE_META")
if (metaRaw !== null) {
	if (metaRaw.length !== 1) {
		failures.push(`PROTOCOL: expected exactly one META block, got ${metaRaw.length}`)
	} else {
		const meta = (metaRaw[0] ?? {}) as Record<string, unknown>
		if (meta.evidenceClass !== "REAL_PRODUCTION_SEAM") {
			failures.push(`META: evidenceClass ${String(meta.evidenceClass)} != REAL_PRODUCTION_SEAM`)
		}
		if (meta.bridgeSha256 !== bridgeSha) {
			failures.push(`META: bridge sha256 ${String(meta.bridgeSha256)} != actual ${bridgeSha}`)
		}
		if (meta.modelSha256 !== modelSha) {
			failures.push(`META: model sha256 ${String(meta.modelSha256)} != actual ${modelSha}`)
		}
		if (JSON.stringify(meta.scenarios) !== JSON.stringify(SCENARIOS)) {
			failures.push(`META: scenario roster ${JSON.stringify(meta.scenarios)} != expected ${JSON.stringify(SCENARIOS)}`)
		}
		const expectedStepsMap: Record<string, number> = Object.fromEntries(
			SCENARIOS.map((s) => [s, SCENARIO_STEPS[s]!.length]),
		)
		if (JSON.stringify(meta.scenarioSteps) !== JSON.stringify(expectedStepsMap)) {
			failures.push(`META: scenarioSteps ${JSON.stringify(meta.scenarioSteps)} != ${JSON.stringify(expectedStepsMap)}`)
		}
		if (meta.controls !== EXPECTED_CONTROLS.length) {
			failures.push(`META: controls ${String(meta.controls)} != ${EXPECTED_CONTROLS.length}`)
		}
	}
}

// ---- 7. gate-level negative controls on the REAL comparator ---------------
const badSyntheticBlock = (mutate: (rows: string[]) => void): boolean => {
	const rows = ["s0|held=|settlements=0|deferrals=0|receipts=0", "s1|held=10|settlements=0|deferrals=0|receipts=0"]
	mutate(rows)
	const block: ScenarioResultBlock = {
		scenario: SCENARIOS[0],
		model: ["s0|held=|settlements=0|deferrals=0|receipts=0", "s1|held=10|settlements=0|deferrals=0|receipts=0"],
		prod: rows,
		prodEvidence: [
			{ step: "s0", evidence: "INDEPENDENT_POSITIVE" },
			{ step: "s1", evidence: "INDEPENDENT_POSITIVE" },
		],
	}
	return validateScenarioResultBlock(block, ["s0", "s1"], GATE_HELD_TOKENS).failures.length > 0
}
const gateControls: readonly { name: string; ok: boolean }[] = [
	{
		name: "COUNT_PRESERVING_WRONG_IDENTITY_REJECTED",
		ok: badSyntheticBlock((rows) => {
			rows[1] = "s1|held=11|settlements=0|deferrals=0|receipts=0"
		}),
	},
	{
		name: "UNKNOWN_NEGATIVE_ID_TOKEN_REJECTED",
		ok: badSyntheticBlock((rows) => {
			rows[1] = "s1|held=-1|settlements=0|deferrals=0|receipts=0"
		}),
	},
	{
		name: "MALFORMED_EMPTY_FIELD_REJECTED",
		ok: badSyntheticBlock((rows) => {
			rows[1] = "s1|held=10|settlements=|deferrals=0|receipts=0"
		}),
	},
	{
		name: "NAN_FIELD_REJECTED",
		ok: badSyntheticBlock((rows) => {
			rows[1] = "s1|held=10|settlements=NaN|deferrals=0|receipts=0"
		}),
	},
	{
		name: "OUT_OF_ORDER_STEP_REJECTED",
		ok: badSyntheticBlock((rows) => {
			rows[1] = "s2|held=10|settlements=0|deferrals=0|receipts=0"
		}),
	},
	{
		name: "DUPLICATE_HELD_TOKEN_REJECTED",
		ok: badSyntheticBlock((rows) => {
			rows[1] = "s1|held=10,10|settlements=0|deferrals=0|receipts=0"
		}),
	},
	{
		name: "SETTLEMENT_INCREASE_WITHOUT_POSITIVE_EVIDENCE_REJECTED",
		ok: (() => {
			const block: ScenarioResultBlock = {
				scenario: SCENARIOS[0],
				model: ["s0|held=|settlements=0|deferrals=0|receipts=0", "s1|held=|settlements=1|deferrals=0|receipts=0"],
				prod: ["s0|held=|settlements=0|deferrals=0|receipts=0", "s1|held=|settlements=1|deferrals=0|receipts=0"],
				prodEvidence: [
					{ step: "s0", evidence: "INDEPENDENT_POSITIVE" },
					{ step: "s1", evidence: "UNOBSERVABLE_AT_SEAM" },
				],
			}
			return validateScenarioResultBlock(block, ["s0", "s1"], GATE_HELD_TOKENS).failures.length > 0
		})(),
	},
	{
		name: "MISSING_SCENARIO_OR_ROW_REJECTED",
		ok: (() => {
			const block: ScenarioResultBlock = {
				scenario: SCENARIOS[0],
				model: ["s0|held=|settlements=0|deferrals=0|receipts=0"],
				prod: ["s0|held=|settlements=0|deferrals=0|receipts=0"],
				prodEvidence: [{ step: "s0", evidence: "INDEPENDENT_POSITIVE" }],
			}
			return validateScenarioResultBlock(block, ["s0", "s1"], GATE_HELD_TOKENS).failures.length > 0
		})(),
	},
]
for (const c of gateControls) {
	note(`GATE_CONTROL ${c.name}=${c.ok ? "DETECTED" : "FAILED"}`)
	if (!c.ok) failures.push(`GATE_CONTROL: ${c.name} did not reject the corrupted input`)
}

// ---- 8. consume-or-fail receipt (FAIL overwrites any earlier receipt) -----
const pass = failures.length === 0
const gateControlsDetected = gateControls.filter((c) => c.ok).length
const receiptLines = pass
	? [
			"VTK_TOCA_CORRESPONDENCE=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`BRIDGE_SHA256=${bridgeSha}`,
			`GATE_SHA256=${gateSha}`,
			`BRIDGE=${BRIDGE}`,
			`BRIDGE_CONFIG=${BRIDGE_CONFIG}`,
			`SCENARIO_COUNT=${SCENARIOS.length}`,
			`SCENARIO_IDS=${SCENARIOS.join(",")}`,
			`STEP_COUNT=${SCENARIOS.reduce((n, s) => n + (SCENARIO_STEPS[s]?.length ?? 0), 0)}`,
			"EXACT_ORDERED_EQUALITY=EXACT",
			`SCENARIOS_VERIFIED=${blocks.length}`,
			`CONTROLS_DETECTED=${controlsDetected}/${EXPECTED_CONTROLS.length}`,
			`GATE_CONTROLS_DETECTED=${gateControlsDetected}/${gateControls.length}`,
			`VITEST_EXIT=${String(res.status)}`,
			`TESTS_PASSED=${String(testsPassed)}`,
			"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
			"GATE=tools/formal-verification/verification/vtk_toca.correspondence.ts",
		]
	: [
			"VTK_TOCA_CORRESPONDENCE=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`BRIDGE_SHA256=${bridgeSha}`,
			`GATE_SHA256=${gateSha}`,
			`VITEST_EXIT=${String(res.status)}`,
			...failures.map((f) => `FAILURE=${f}`),
		]
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`, "utf8")
writeFileSync(LOG, `${log.join("\n")}\n`, "utf8")
if (pass) {
	console.log(`VTK_TOCA_CORRESPONDENCE=PASS exact=${exactEqual} scenarios=${blocks.length}`)
	process.exit(0)
} else {
	console.error(`VTK_TOCA_CORRESPONDENCE=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}





