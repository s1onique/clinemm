// ACT-CLINEMM-VTK-TOCA-01-C4 / C5 — EXECUTABLE PRODUCTION CORRESPONDENCE GATE.
//
// Canonical correspondence admission authority. C5 corrects the C4 coverage
// defect: the gate now executes ALL 11 dedicated-config correspondence bridge
// files (no single-file filter) and validates ONE explicit authoritative
// mapping of mandatory categories C01–C12 to bridge files, scenarios, ordered
// steps, observed fields, external outcomes and allowed identities. It is
// FAIL-CLOSED: missing/spawn/signal/nonzero/roster/schema/identity/evidence
// issues write a FAIL receipt and exit nonzero, and the evidence destination
// must be fresh (invocation-owned). Negative controls are executed against
// this real admission pipeline on the real observed output.
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveTocaEvidenceOut } from "./vtk_toca.evidence-out"
import {
	statusFailures,
	sha256,
	validateScenarioResultBlock,
	type RunResult,
	type ScenarioResultBlock,
} from "./vtk_toca.comparator"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const BRIDGE_CONFIG = "vitest.config.toca-correspondence.ts"
const GATE = fileURLToPath(import.meta.url)
const COMPARATOR = join(HERE, "vtk_toca.comparator.ts")
const EVIDENCE_OUT = join(HERE, "vtk_toca.evidence-out.ts")
const EXPECTED_MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const MODEL = join(HERE, "vtk_toca.terminal-authority.dfy")
const BUN = process.env.BUN_BIN ?? process.execPath
const INVOCATION_NONCE = randomBytes(16).toString("hex")

// ---------------------------------------------------------------------------
// 1. AUTHORITATIVE BRIDGE ROSTER (11 files, 16 tests)
// ---------------------------------------------------------------------------
interface BridgeSpec {
	readonly id: string
	readonly file: string
	readonly tests: number
}
const BRIDGES: readonly BridgeSpec[] = [
	{ id: "C2", file: "src/sdk/__tests__/vtk-toca-correspondence.c2.bridge.test.ts", tests: 4 },
	{ id: "C01", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c01.generation-fence.bridge.test.ts", tests: 1 },
	{ id: "C03", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c03.intervention-publication.bridge.test.ts", tests: 2 },
	{ id: "C06", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c06.observation-pressure.bridge.test.ts", tests: 1 },
	{ id: "C07", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c07.containment-reconciliation.bridge.test.ts", tests: 1 },
	{ id: "C08", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c08.recovery-allowance.bridge.test.ts", tests: 1 },
	{ id: "C09_COMMIT", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c09.commit-authorization.bridge.test.ts", tests: 2 },
	{ id: "C09_ELM", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c09.elm-hold-reasons.bridge.test.ts", tests: 3 },
	{ id: "C10", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c10.composed-trace.bridge.test.ts", tests: 1 },
	{ id: "C11", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c11.canonical-ownership.bridge.test.ts", tests: 1 },
	{ id: "C12", file: "src/sdk/__tests__/vtk-toca-correspondence.c4.c12.no-autonomous-restoration.bridge.test.ts", tests: 1 },
]
const BRIDGE_BY_ID = new Map(BRIDGES.map((b) => [b.id, b]))
const EXPECTED_TESTS = BRIDGES.reduce((n, b) => n + b.tests, 0)
const EXPECTED_FILES = BRIDGES.length

// ---------------------------------------------------------------------------
// 2. AUTHORITATIVE SCENARIO / STEP / FIELD / IDENTITY ROSTER (20 scenarios,
//    140 steps). One explicit table — no generic DSL, no replacement gate.
// ---------------------------------------------------------------------------
const PHASES = ["Idle", "Streaming", "Stalled"] as const
const WRITER_TOKENS = [0, 1, 7] as const
const HOLD_NAMES = [
	"active_run",
	"pending_prompt",
	"scheduled_continuation",
	"unconsumed_terminal_observation",
	"running_background_job",
] as const
const OWNER_TOKENS = [0, 1, 2] as const

const nat = (v: string): boolean => /^[0-9]+$/.test(v)
const natIn = (allowed: readonly number[]) => (v: string): boolean => nat(v) && allowed.includes(Number(v))
const oneOf = (allowed: readonly string[]) => (v: string): boolean => allowed.includes(v)
const holdsList = (v: string): boolean => {
	if (v === "") return true
	const body = v.endsWith(",") ? v.slice(0, -1) : v
	if (body === "") return false
	let prev = -1
	for (const t of body.split(",")) {
		const idx = (HOLD_NAMES as readonly string[]).indexOf(t)
		if (idx < 0 || idx <= prev) return false
		prev = idx
	}
	return true
}
interface FieldRule {
	readonly name: string
	readonly check: (v: string) => boolean
}
const natFields = (...names: string[]): FieldRule[] => names.map((name) => ({ name, check: nat }))

interface ScenarioSpec {
	readonly categories: readonly string[]
	readonly bridgeId: string
	readonly prefix: string
	readonly scenario: string
	readonly steps: readonly string[]
	/** null means the C2 structured comparator (held-token grammar) governs rows. */
	readonly fields: readonly FieldRule[] | null
	readonly c2Tokens?: readonly number[]
	readonly evidence: "c2" | "prodEvidence" | "commitEvidence" | "outcomes" | "decisions"
}
const range = (n: number): string[] => Array.from({ length: n }, (_, i) => `s${i}`)
const PREFIX_C2 = "TOCA_C3_BRIDGE_RESULT"
const C2_ROSTER: ReadonlyArray<{ readonly scenario: string; readonly steps: readonly string[]; readonly tokens: readonly number[] }> = [
	{ scenario: "SCN_RECEIPT_PATH", steps: range(4), tokens: [10] },
	{ scenario: "SCN_SNAPSHOT_PATH", steps: range(4), tokens: [10] },
	{ scenario: "SCN_RECEIPT_FOREIGN", steps: range(4), tokens: [10] },
	{ scenario: "SCN_RECEIPT_WRONG_EVIDENCE", steps: range(4), tokens: [10] },
	{ scenario: "SCN_RECEIPT_DUPLICATE", steps: range(5), tokens: [10] },
	{ scenario: "SCN_UNRELATED_DEBT_CONSERVED", steps: range(4), tokens: [10, 11] },
	{ scenario: "SCN_RECEIPT_STALE_RECEIPT", steps: range(5), tokens: [10, 11] },
	{ scenario: "SCN_RECEIPT_EVIDENCE_MISMATCH", steps: range(5), tokens: [10, 11] },
]
const SCENARIO_SPECS: readonly ScenarioSpec[] = [
	...C2_ROSTER.map((s) => ({
		categories: ["C04/C05"],
		bridgeId: "C2",
		prefix: PREFIX_C2,
		scenario: s.scenario,
		steps: s.steps,
		fields: null,
		c2Tokens: s.tokens,
		evidence: "c2" as const,
	})),
	{
		categories: ["C01"], bridgeId: "C01", prefix: "TOCA_C4_C01_RESULT", scenario: "SCN_C01_GENERATION_FENCE", steps: range(6),
		fields: [
			{ name: "gen", check: nat },
			{ name: "phase", check: oneOf([...PHASES]) },
			{ name: "writer", check: natIn([...WRITER_TOKENS]) },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C03"], bridgeId: "C03", prefix: "TOCA_C4_C03_RESULT", scenario: "SCN_C03_INTERVENTION_PUBLICATION", steps: range(6),
		fields: [
			{ name: "gen", check: nat },
			{ name: "phase", check: oneOf([...PHASES]) },
			{ name: "writer", check: natIn([...WRITER_TOKENS]) },
			{ name: "publishes", check: nat },
			{ name: "reason", check: natIn([0, 1]) },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C03"], bridgeId: "C03", prefix: "TOCA_C4_C03_RESULT", scenario: "SCN_C03_NEW_EPISODE_ADMITS", steps: range(4),
		fields: [
			{ name: "gen", check: nat },
			{ name: "phase", check: oneOf([...PHASES]) },
			{ name: "writer", check: natIn([...WRITER_TOKENS]) },
			{ name: "publishes", check: nat },
			{ name: "reason", check: natIn([0, 1]) },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C06"], bridgeId: "C06", prefix: "TOCA_C4_C06_RESULT", scenario: "SCN_C06_PRESSURE_RESERVATIONS", steps: range(9),
		fields: natFields("reservations", "protected", "used"),
		evidence: "outcomes",
	},
	{
		categories: ["C07"], bridgeId: "C07", prefix: "TOCA_C4_C07_RESULT", scenario: "SCN_C07_CONTAINMENT_RECONCILIATION", steps: range(10),
		fields: [
			{ name: "pending", check: natIn([0, 1]) },
			{ name: "held", check: nat },
			{ name: "settlements", check: nat },
		],
		evidence: "outcomes",
	},
	{
		categories: ["C02", "C08"], bridgeId: "C08", prefix: "TOCA_C4_C08_RESULT", scenario: "SCN_C08_RECOVERY_ALLOWANCE", steps: range(12),
		fields: natFields("episode", "total"),
		evidence: "decisions",
	},
	{
		categories: ["C09"], bridgeId: "C09_ELM", prefix: "TOCA_C4_C09_RESULT", scenario: "SCN_C09_ELM_HOLD_REASONS", steps: range(6),
		fields: [
			{ name: "decision", check: oneOf(["authorize", "hold"]) },
			{ name: "holds", check: holdsList },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C09"], bridgeId: "C09_ELM", prefix: "TOCA_C4_C09_RESULT", scenario: "SCN_C09_NO_HOLD_POSITIVE", steps: range(5),
		fields: [
			{ name: "decision", check: oneOf(["authorize", "hold"]) },
			{ name: "holds", check: holdsList },
		],
		evidence: "prodEvidence",
	},
	{
		// ACT-CLINEMM-VTK-TOCA-01-C5 W2-resume A2: the REAL queue-retirement
		// producer (PendingPromptsController.delete -> production capture
		// onRetire -> pending_prompt_removed) against the real compiled Elm
		// authority kernel, paired with the model's PromptConsumed rows.
		categories: ["C09"], bridgeId: "C09_ELM", prefix: "TOCA_C4_C09_RESULT", scenario: "SCN_C09_PROMPT_RETIREMENT", steps: range(7),
		fields: [
			{ name: "decision", check: oneOf(["authorize", "hold"]) },
			{ name: "holds", check: holdsList },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C09"], bridgeId: "C09_COMMIT", prefix: "TOCA_C4_C09_COMMIT_RESULT", scenario: "SCN_C09_COMMIT_AUTHORIZATION", steps: range(14),
		fields: [
			{ name: "holds", check: nat },
			{ name: "auth", check: natIn([0, 1]) },
			{ name: "commits", check: nat },
		],
		evidence: "commitEvidence",
	},
	{
		categories: ["C09"], bridgeId: "C09_COMMIT", prefix: "TOCA_C4_C09_COMMIT_RESULT", scenario: "SCN_C09_PUBLICATION_AUTHORITY", steps: range(15),
		fields: [
			{ name: "holds", check: nat },
			{ name: "auth", check: natIn([0, 1]) },
			{ name: "pubs", check: nat },
		],
		evidence: "prodEvidence",
	},
	{
		categories: ["C10"], bridgeId: "C10", prefix: "TOCA_C4_C10_RESULT", scenario: "SCN_C10_COMPOSED_TRACE", steps: range(15),
		fields: [
			{ name: "gen", check: nat },
			{ name: "owner", check: natIn([...OWNER_TOKENS]) },
			{ name: "held", check: nat },
			{ name: "contain", check: nat },
			{ name: "res", check: nat },
			{ name: "rec", check: nat },
			{ name: "sett", check: nat },
		],
		evidence: "outcomes",
	},
	{
		categories: ["C11"], bridgeId: "C11", prefix: "TOCA_C4_C11_RESULT", scenario: "SCN_C11_CANONICAL_OWNERSHIP", steps: range(9),
		fields: [
			{ name: "own10", check: natIn([...OWNER_TOKENS]) },
			{ name: "own11", check: natIn([...OWNER_TOKENS]) },
			{ name: "held", check: nat },
			{ name: "sett", check: nat },
		],
		evidence: "outcomes",
	},
	{
		categories: ["C12"], bridgeId: "C12", prefix: "TOCA_C4_C12_RESULT", scenario: "SCN_C12_NO_AUTONOMOUS_RESTORATION", steps: range(9),
		fields: natFields("held", "receipts", "secondary", "disp", "sett"),
		evidence: "outcomes",
	},
]
const SCENARIO_IDS = SCENARIO_SPECS.map((s) => s.scenario)
const TOTAL_STEPS = SCENARIO_SPECS.reduce((n, s) => n + s.steps.length, 0)
const C4_SPECS = SCENARIO_SPECS.filter((s) => s.prefix !== PREFIX_C2)
const SPECS_BY_PREFIX = new Map<string, ScenarioSpec[]>()
for (const spec of C4_SPECS) {
	const list = SPECS_BY_PREFIX.get(spec.prefix) ?? []
	list.push(spec)
	SPECS_BY_PREFIX.set(spec.prefix, list)
}
const C4_PREFIXES = [...SPECS_BY_PREFIX.keys()]
const KNOWN_PREFIXES = [PREFIX_C2, "TOCA_C3_BRIDGE_CONTROLS", "TOCA_C3_BRIDGE_META", ...C4_PREFIXES] as const
const EXPECTED_CONTROLS = [
	"WRONG_JOB_DOES_NOT_SETTLE",
	"WRONG_OWNER_DOES_NOT_SETTLE",
	"DUPLICATE_CONSUME_DOES_NOT_DOUBLE_SETTLE",
	"DISAPPEARANCE_WITHOUT_POSITIVE_EVIDENCE_REJECTED",
	"CORRUPTED_SAME_CARDINALITY_WRONG_IDENTITY_REJECTED",
	"WRONG_RESULT_CLASS_NOT_ADMITTED_AS_SETTLEMENT",
	"MISPLACED_HANDOFF_OR_OBSERVATION_FAILS",
] as const
const C2_STEPS: Record<string, readonly string[]> = Object.fromEntries(C2_ROSTER.map((s) => [s.scenario, s.steps]))
const C2_TOKENS: Record<string, ReadonlySet<number>> = Object.fromEntries(
	C2_ROSTER.map((s) => [s.scenario, new Set(s.tokens)] as const),
)

// ---------------------------------------------------------------------------
// 3. EVIDENCE DESTINATION (fresh, invocation-owned, frozen predecessors)
// ---------------------------------------------------------------------------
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
note(`BRIDGE_CONFIG=${BRIDGE_CONFIG}`)
note(`EVIDENCE_DIR=${evidenceDir}`)
note(`BRIDGE_COUNT=${EXPECTED_FILES}`)
note(`SCENARIO_COUNT=${SCENARIO_IDS.length}`)
note(`STEP_COUNT=${TOTAL_STEPS}`)

// ---------------------------------------------------------------------------
// 4. IDENTITY SNAPSHOT (model / gate / comparator / config / every bridge)
// ---------------------------------------------------------------------------
const IDENTITY_FILES: readonly string[] = [
	MODEL,
	GATE,
	COMPARATOR,
	EVIDENCE_OUT,
	join(APPS, BRIDGE_CONFIG),
	...BRIDGES.map((b) => join(APPS, b.file)),
]
function identitySnapshot(): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const p of IDENTITY_FILES) {
		if (!existsSync(p)) {
			failures.push(`IDENTITY_BINDING: bound input missing at ${p}`)
			continue
		}
		snap[p] = sha256(readFileSync(p))
	}
	return snap
}
const before = identitySnapshot()
const modelSha = before[MODEL] ?? ""
note(`MODEL_SHA256=${modelSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL_IDENTITY: sha256 ${modelSha} != expected ${EXPECTED_MODEL_SHA256}`)
}
const gateSha = before[GATE] ?? ""
const comparatorSha = before[COMPARATOR] ?? ""
const configSha = before[join(APPS, BRIDGE_CONFIG)] ?? ""
note(`GATE_SHA256=${gateSha}`)
note(`COMPARATOR_SHA256=${comparatorSha}`)
note(`CONFIG_SHA256=${configSha}`)
const bridgeHashes: Record<string, string> = {}
for (const b of BRIDGES) {
	const sha = before[join(APPS, b.file)] ?? ""
	bridgeHashes[b.id] = sha
	note(`BRIDGE_SHA256_${b.id}=${sha}`)
}

// ---------------------------------------------------------------------------
// 5. EXECUTE ALL BRIDGES (dedicated config, NO legacy single-file filter)
// ---------------------------------------------------------------------------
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

const res = run([BUN, "x", "vitest", "run", "--config", BRIDGE_CONFIG], APPS)
note(`[VITEST exit=${String(res.status)} signal=${String(res.signal)} error=${String(res.error)}]`)
note(res.out)
failures.push(...statusFailures("VITEST", res))

// Per-file roster from the real Vitest verbose output.
const passedByFile = new Map<string, number>()
const failedFiles: string[] = []
for (const line of res.out.split(/\r?\n/)) {
	const ok = /✓\s+(\S+\.test\.ts)\s+\((\d+)\s+tests?\)/.exec(line)
	if (ok) {
		const file = ok[1]!
		const tests = Number(ok[2])
		if (passedByFile.has(file)) failures.push(`VITEST: duplicate file result ${file}`)
		passedByFile.set(file, tests)
	}
	if (/(?:×|✗|FAIL)\s+\S+\.test\.ts/.test(line)) {
		failedFiles.push(line.trim())
	}
}
for (const b of BRIDGES) {
	const passed = passedByFile.get(b.file)
	if (passed === undefined) failures.push(`VITEST: bridge file missing from passing roster: ${b.file}`)
	else if (passed !== b.tests) failures.push(`VITEST: ${b.file} passed ${passed} tests != expected ${b.tests}`)
}
for (const file of passedByFile.keys()) {
	if (!BRIDGES.some((b) => b.file === file)) failures.push(`VITEST: unexpected passing bridge file ${file}`)
}
if (failedFiles.length > 0) failures.push(`VITEST: failed file result present: ${failedFiles.join(" | ")}`)
const filesSummary = /Test Files\s+(\d+)\s+passed\s+\((\d+)\)/.exec(res.out)
const testsSummary = /Tests\s+(\d+)\s+passed\s+\((\d+)\)/.exec(res.out)
const filesPassed = filesSummary ? Number(filesSummary[1]) : null
const filesTotal = filesSummary ? Number(filesSummary[2]) : null
const testsPassed = testsSummary ? Number(testsSummary[1]) : null
const testsTotal = testsSummary ? Number(testsSummary[2]) : null
note(`TEST_FILES_PASSED=${String(filesPassed)} TEST_FILES_TOTAL=${String(filesTotal)}`)
note(`TESTS_PASSED=${String(testsPassed)} TESTS_TOTAL=${String(testsTotal)}`)
if (filesPassed === null || filesTotal === null) failures.push("VITEST: test file summary line missing")
else {
	if (filesPassed !== filesTotal) failures.push(`VITEST: skipped/failing files (${filesPassed}/${filesTotal})`)
	if (filesPassed !== EXPECTED_FILES) failures.push(`VITEST: passed file count ${filesPassed} != expected ${EXPECTED_FILES}`)
}
if (testsPassed === null || testsTotal === null) failures.push("VITEST: test summary line missing")
else {
	if (testsPassed !== testsTotal) failures.push(`VITEST: skipped/failing tests (${testsPassed}/${testsTotal})`)
	if (testsPassed !== EXPECTED_TESTS) failures.push(`VITEST: passed test count ${testsPassed} != expected ${EXPECTED_TESTS}`)
}
if (/Test Files[^\n]*\(\d+\)[^\n]*skipped|Tests[^\n]*skipped/.test(res.out)) {
	failures.push("VITEST: skipped tests reported")
}

// ---------------------------------------------------------------------------
// 6. STRICT PROTOCOL-BLOCK EXTRACTION
// ---------------------------------------------------------------------------
const outLines = res.out.split(/\r?\n/)
const blockLines = (prefix: string): string[] =>
	outLines.filter((l) => l.startsWith(`${prefix} `)).map((l) => l.slice(prefix.length + 1).trim())
for (const line of outLines) {
	const has = line.includes("TOCA_C3_BRIDGE_") || line.includes("TOCA_C4_")
	if (!has) continue
	const known = KNOWN_PREFIXES.some((p) => line.includes(`${p} `))
	if (!known) failures.push(`PROTOCOL: unknown output block line [${line.slice(0, 120)}]`)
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

// ---------------------------------------------------------------------------
// 7. C2 SCENARIO BLOCKS (existing strict comparator) + meta/controls
// ---------------------------------------------------------------------------
const c2Raw = parseJsonBlock(PREFIX_C2)
const c2Blocks: ScenarioResultBlock[] = []
if (c2Raw !== null) {
	if (c2Raw.length !== C2_ROSTER.length) {
		failures.push(`ROSTER: expected ${C2_ROSTER.length} c2 scenario result blocks, got ${c2Raw.length}`)
	}
	const seen = new Set<string>()
	for (const raw of c2Raw) {
		if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
			failures.push("SCHEMA: c2 scenario result block is not an object")
			continue
		}
		const rec = raw as Record<string, unknown>
		const scenario = rec.scenario
		if (typeof scenario !== "string" || !C2_STEPS[scenario]) {
			failures.push(`ROSTER: unexpected c2 scenario id [${String(scenario)}]`)
			continue
		}
		if (seen.has(scenario)) {
			failures.push(`PROTOCOL: duplicate c2 scenario block ${scenario}`)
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
		c2Blocks.push({
			scenario,
			model: rec.model.map((x) => String(x)),
			prod: rec.prod.map((x) => String(x)),
			prodEvidence: (rec.prodEvidence as unknown[]).map((x) => {
				const item = (x ?? {}) as Record<string, unknown>
				return { step: String(item.step), evidence: String(item.evidence) }
			}),
		})
	}
	for (const s of C2_ROSTER) {
		if (!seen.has(s.scenario)) failures.push(`ROSTER: missing c2 scenario block ${s.scenario}`)
	}
	for (const s of C2_ROSTER) {
		const block = c2Blocks.find((b) => b.scenario === s.scenario)
		if (!block) continue
		const validation = validateScenarioResultBlock(block, s.steps, C2_TOKENS[s.scenario]!)
		failures.push(...validation.failures)
		note(`SCENARIO=${s.scenario} MODEL_ROWS=${JSON.stringify(block.model)}`)
		note(`SCENARIO=${s.scenario} PROD_ROWS=${JSON.stringify(block.prod)}`)
	}
}

const controlsRaw = parseJsonBlock("TOCA_C3_BRIDGE_CONTROLS")
let controlsDetected = 0
if (controlsRaw !== null) {
	if (controlsRaw.length !== 1) failures.push(`PROTOCOL: expected exactly one c2 CONTROLS block, got ${controlsRaw.length}`)
	else {
		const arr = controlsRaw[0]
		if (!Array.isArray(arr)) failures.push("PROTOCOL: c2 CONTROLS block is not an array")
		else {
			const byName = new Map<string, boolean>()
			for (const item of arr) {
				const rec = (item ?? {}) as Record<string, unknown>
				if (typeof rec.name !== "string" || typeof rec.detected !== "boolean") {
					failures.push("SCHEMA: c2 control entry malformed")
					continue
				}
				if (byName.has(rec.name)) failures.push(`PROTOCOL: duplicate c2 control ${rec.name}`)
				byName.set(rec.name, rec.detected)
			}
			for (const name of EXPECTED_CONTROLS) {
				const detected = byName.get(name)
				if (detected === undefined) failures.push(`CONTROLS: mandatory control ${name} missing`)
				else if (detected !== true) failures.push(`CONTROLS: control ${name} not detected`)
				else controlsDetected += 1
			}
			for (const extra of byName.keys()) {
				if (!(EXPECTED_CONTROLS as readonly string[]).includes(extra)) failures.push(`CONTROLS: unexpected control ${extra}`)
			}
		}
	}
}

const metaRaw = parseJsonBlock("TOCA_C3_BRIDGE_META")
if (metaRaw !== null) {
	if (metaRaw.length !== 1) failures.push(`PROTOCOL: expected exactly one c2 META block, got ${metaRaw.length}`)
	else {
		const meta = (metaRaw[0] ?? {}) as Record<string, unknown>
		if (meta.evidenceClass !== "REAL_PRODUCTION_SEAM") failures.push(`META: evidenceClass ${String(meta.evidenceClass)} != REAL_PRODUCTION_SEAM`)
		if (meta.bridgeSha256 !== bridgeHashes.C2) failures.push(`META: c2 bridge sha256 ${String(meta.bridgeSha256)} != actual ${bridgeHashes.C2}`)
		if (meta.modelSha256 !== modelSha) failures.push(`META: model sha256 ${String(meta.modelSha256)} != actual ${modelSha}`)
		const roster = C2_ROSTER.map((s) => s.scenario)
		if (JSON.stringify(meta.scenarios) !== JSON.stringify(roster)) failures.push(`META: c2 scenario roster mismatch`)
		const expectedStepsMap: Record<string, number> = Object.fromEntries(C2_ROSTER.map((s) => [s.scenario, s.steps.length]))
		if (JSON.stringify(meta.scenarioSteps) !== JSON.stringify(expectedStepsMap)) failures.push(`META: c2 scenarioSteps mismatch`)
		if (meta.controls !== EXPECTED_CONTROLS.length) failures.push(`META: controls ${String(meta.controls)} != ${EXPECTED_CONTROLS.length}`)
	}
}

// ---------------------------------------------------------------------------
// 8. C4 SCENARIO BLOCKS — explicit per-scenario admission
// ---------------------------------------------------------------------------
type C4Block = Record<string, unknown> & {
	readonly scenario: string
	readonly model: readonly string[]
	readonly prod: readonly string[]
}
const c4ByPrefix = new Map<string, C4Block[]>()
for (const prefix of C4_PREFIXES) {
	const raw = parseJsonBlock(prefix)
	if (raw === null) continue
	c4ByPrefix.set(
		prefix,
		raw.filter((x): x is C4Block => typeof x === "object" && x !== null && !Array.isArray(x)) as C4Block[],
	)
	for (const x of raw) {
		if (typeof x !== "object" || x === null || Array.isArray(x)) failures.push(`SCHEMA: ${prefix} block is not an object`)
	}
}

function parseC4Row(raw: string, spec: ScenarioSpec): string | null {
	if (typeof raw !== "string") return "row is not a string"
	const parts = raw.split("|")
	const rules = spec.fields!
	if (parts.length !== 1 + rules.length) return `field count ${parts.length - 1} != expected ${rules.length}`
	for (let i = 0; i < rules.length; i += 1) {
		const seg = parts[i + 1]!
		const eq = seg.indexOf("=")
		if (eq <= 0) return `malformed field [${seg}]`
		const name = seg.slice(0, eq)
		const value = seg.slice(eq + 1)
		if (name !== rules[i]!.name) return `field ${i} name ${name} != ${rules[i]!.name}`
		if (!rules[i]!.check(value)) return `field ${name} value [${value}] rejected`
	}
	return null
}

const C4_ALLOWED_KEYS = new Set([
	"scenario", "model", "prod", "prodEvidence", "outcomes", "decisions",
	"evidenceClass", "modelSha256", "bridgeSha256", "ownerToken",
])

function admitC4Block(rec: C4Block, spec: ScenarioSpec, out: string[]): void {
	const label = spec.scenario
	for (const key of Object.keys(rec)) {
		if (!C4_ALLOWED_KEYS.has(key)) out.push(`SCHEMA: ${label} unexpected field [${key}]`)
	}
	if (rec.scenario !== spec.scenario) out.push(`ROSTER: ${label} scenario field ${String(rec.scenario)} mismatch`)
	if (rec.evidenceClass !== "REAL_PRODUCTION_SEAM") out.push(`META: ${label} evidenceClass ${String(rec.evidenceClass)} != REAL_PRODUCTION_SEAM`)
	if (rec.modelSha256 !== modelSha) out.push(`META: ${label} model sha256 ${String(rec.modelSha256)} != actual ${modelSha}`)
	if (rec.bridgeSha256 !== bridgeHashes[spec.bridgeId]) {
		out.push(`META: ${label} bridge sha256 ${String(rec.bridgeSha256)} != actual ${bridgeHashes[spec.bridgeId]}`)
	}
	if (!Array.isArray(rec.model) || !Array.isArray(rec.prod)) {
		out.push(`SCHEMA: ${label} model/prod must be arrays`)
		return
	}
	const model = rec.model.map((x) => String(x))
	const prod = rec.prod.map((x) => String(x))
	if (model.length !== spec.steps.length) out.push(`ROSTER: ${label}/model row count ${model.length} != expected ${spec.steps.length}`)
	if (prod.length !== spec.steps.length) out.push(`ROSTER: ${label}/prod row count ${prod.length} != expected ${spec.steps.length}`)
	for (const [side, rows] of [["model", model], ["prod", prod]] as const) {
		for (let i = 0; i < rows.length; i += 1) {
			const err = parseC4Row(rows[i]!, spec)
			if (err !== null) {
				out.push(`SCHEMA: ${label}/${side}[${i}]: ${err}`)
				continue
			}
			const step = rows[i]!.split("|", 1)[0]
			if (step !== spec.steps[i]) out.push(`ROSTER: ${label}/${side}[${i}] step ${step} != expected ${spec.steps[i]}`)
		}
	}
	if (model.length !== prod.length) out.push(`COMPARE: ${label} model row count ${model.length} != prod row count ${prod.length}`)
	else {
		for (let i = 0; i < model.length; i += 1) {
			if (model[i] !== prod[i]) out.push(`COMPARE: ${label} row ${i} mismatch: model [${model[i]}] != prod [${prod[i]}]`)
		}
	}
	// Per-scenario evidence / outcomes (actual observed, no boilerplate tags).
	if (spec.evidence === "prodEvidence") {
		const ev = rec.prodEvidence
		if (!Array.isArray(ev)) out.push(`EVIDENCE: ${label} prodEvidence missing`)
		else {
			if (ev.length !== spec.steps.length) out.push(`EVIDENCE: ${label} prodEvidence count ${ev.length} != ${spec.steps.length}`)
			for (let i = 0; i < ev.length; i += 1) {
				const item = (ev[i] ?? {}) as Record<string, unknown>
				if (item.step !== spec.steps[i]) out.push(`EVIDENCE: ${label} prodEvidence[${i}] step ${String(item.step)} != ${spec.steps[i]}`)
				if (typeof item.evidence !== "string" || item.evidence.length === 0) out.push(`EVIDENCE: ${label} prodEvidence[${i}] empty evidence`)
			}
		}
	} else if (spec.evidence === "commitEvidence") {
		const ev = rec.prodEvidence
		if (!Array.isArray(ev)) out.push(`EVIDENCE: ${label} prodEvidence missing`)
		else {
			if (ev.length !== spec.steps.length) out.push(`EVIDENCE: ${label} prodEvidence count ${ev.length} != ${spec.steps.length}`)
			for (let i = 0; i < ev.length; i += 1) {
				const item = (ev[i] ?? {}) as Record<string, unknown>
				if (item.step !== spec.steps[i]) out.push(`EVIDENCE: ${label} prodEvidence[${i}] step mismatch`)
				if (item.row !== prod[i]) out.push(`EVIDENCE: ${label} prodEvidence[${i}] row does not bind the observed prod row`)
				if (typeof item.completedWriters !== "string") out.push(`EVIDENCE: ${label} prodEvidence[${i}] completedWriters missing`)
			}
		}
	} else if (spec.evidence === "outcomes") {
		const oc = rec.outcomes
		if (!Array.isArray(oc)) out.push(`EVIDENCE: ${label} outcomes missing`)
		else {
			if (oc.length !== spec.steps.length) out.push(`EVIDENCE: ${label} outcomes count ${oc.length} != ${spec.steps.length}`)
			for (let i = 0; i < oc.length; i += 1) {
				const item = (oc[i] ?? {}) as Record<string, unknown>
				if (item.step !== spec.steps[i]) out.push(`EVIDENCE: ${label} outcomes[${i}] step mismatch`)
				if (typeof item.outcome !== "string" || item.outcome.length === 0 || item.outcome === "PASS") {
					out.push(`EVIDENCE: ${label} outcomes[${i}] outcome empty/boilerplate`)
				}
			}
		}
	} else if (spec.evidence === "decisions") {
		const ds = rec.decisions
		if (!Array.isArray(ds) || ds.length === 0) out.push(`EVIDENCE: ${label} decisions missing`)
		else {
			for (const d of ds) {
				const item = (d ?? {}) as Record<string, unknown>
				if (typeof item.step !== "string" || !spec.steps.includes(item.step)) out.push(`EVIDENCE: ${label} decision step invalid [${String(item.step)}]`)
				if (item.decision !== "inject" && item.decision !== "allowance_exhausted") {
					out.push(`EVIDENCE: ${label} decision value invalid [${String(item.decision)}]`)
				}
			}
		}
	}
}

function admitC4(byPrefix: Map<string, C4Block[]>): string[] {
	const out: string[] = []
	for (const [prefix, specs] of SPECS_BY_PREFIX) {
		const blocks = byPrefix.get(prefix) ?? []
		const expectedScenarios = new Set(specs.map((s) => s.scenario))
		const seen = new Map<string, C4Block>()
		for (const rec of blocks) {
			const scenario = rec.scenario
			if (typeof scenario !== "string" || !expectedScenarios.has(scenario)) {
				out.push(`ROSTER: ${prefix} unexpected scenario id [${String(scenario)}]`)
				continue
			}
			if (seen.has(scenario)) {
				out.push(`PROTOCOL: ${prefix} duplicate scenario block ${scenario}`)
				continue
			}
			seen.set(scenario, rec)
		}
		for (const spec of specs) {
			const rec = seen.get(spec.scenario)
			if (!rec) {
				out.push(`ROSTER: missing scenario block ${spec.scenario}`)
				continue
			}
			admitC4Block(rec, spec, out)
		}
	}
	return out
}

const c4AdmissionFailures = admitC4(c4ByPrefix)
failures.push(...c4AdmissionFailures)
for (const [prefix, blocks] of c4ByPrefix) {
	for (const b of blocks) {
		if (typeof b.scenario === "string") note(`SCENARIO=${b.scenario} BLOCK=${prefix} PROD_ROWS=${JSON.stringify(b.prod ?? [])}`)
	}
}

// ---------------------------------------------------------------------------
// 9. NEGATIVE CONTROLS THROUGH THE REAL ADMISSION SEAM
// ---------------------------------------------------------------------------
const cloneC4 = (): Map<string, C4Block[]> => {
	const m = new Map<string, C4Block[]>()
	for (const [k, v] of c4ByPrefix) m.set(k, JSON.parse(JSON.stringify(v)) as C4Block[])
	return m
}
const cloneHashes = (): Record<string, string> => ({ ...bridgeHashes })
const gateControls: Array<{ name: string; rejected: boolean }> = []
const recordControl = (name: string, rejected: boolean): void => {
	gateControls.push({ name, rejected })
	note(`GATE_CONTROL ${name}=${rejected ? "DETECTED" : "FAILED"}`)
	if (!rejected) failures.push(`GATE_CONTROL: ${name} did not reject the corrupted input`)
}

// (1) omit a mandatory non-receipt bridge (C06)
{
	const m = cloneC4()
	m.set("TOCA_C4_C06_RESULT", [])
	recordControl("OMIT_MANDATORY_BRIDGE_REJECTED", admitC4(m).length > 0)
}
// (2) omit a scenario block
{
	const m = cloneC4()
	m.set("TOCA_C4_C01_RESULT", [])
	recordControl("OMIT_SCENARIO_REJECTED", admitC4(m).length > 0)
}
// (3) omit a checkpoint/step row
{
	const m = cloneC4()
	const blocks = m.get("TOCA_C4_C11_RESULT") ?? []
	const b = blocks[0]
	if (b) {
		b.model = b.model.slice(0, -1)
		b.prod = b.prod.slice(0, -1)
		if (Array.isArray(b.outcomes)) b.outcomes = (b.outcomes as unknown[]).slice(0, -1)
	}
	recordControl("OMIT_CHECKPOINT_ROW_REJECTED", admitC4(m).length > 0)
}
// (4) wrong identity with equal counts
{
	const m = cloneC4()
	const b = (m.get("TOCA_C4_C10_RESULT") ?? [])[0]
	if (b) {
		b.prod = b.prod.map((row, i) => (i === 0 ? row.replace("gen=0", "gen=1") : row))
	}
	recordControl("WRONG_IDENTITY_EQUAL_COUNTS_REJECTED", admitC4(m).length > 0)
}
// (5) wrong external disposition with equal counts
{
	const m = cloneC4()
	const b = (m.get("TOCA_C4_C09_RESULT") ?? []).find((x) => x.scenario === "SCN_C09_ELM_HOLD_REASONS")
	if (b) {
		b.prod = b.prod.map((row) => row.replace("decision=hold", "decision=authorize"))
	}
	recordControl("WRONG_DISPOSITION_EQUAL_COUNTS_REJECTED", admitC4(m).length > 0)
}
// (6) mutate a bridge identity after the snapshot
{
	const h = cloneHashes()
	h.C10 = "0".repeat(64)
	recordControl("MUTATED_BRIDGE_AFTER_SNAPSHOT_REJECTED", admitC4WithHashes(h).length > 0)
}
// (7) stale evidence destination (previous receipt) is refused
{
	const prev = process.env.TOCA_EVIDENCE_OUT
	const stale = mkdtempSync(join(tmpdir(), "toca-stale-"))
	try {
		writeFileSync(join(stale, "correspondence-receipt.txt"), "VTK_TOCA_CORRESPONDENCE=PASS\n", "utf8")
		process.env.TOCA_EVIDENCE_OUT = stale
		let refused = false
		try {
			resolveTocaEvidenceOut(REPO)
		} catch {
			refused = true
		}
		recordControl("STALE_EVIDENCE_DESTINATION_REJECTED", refused)
	} finally {
		if (prev === undefined) delete process.env.TOCA_EVIDENCE_OUT
		else process.env.TOCA_EVIDENCE_OUT = prev
		rmSync(stale, { recursive: true, force: true })
	}
}
function admitC4WithHashes(hashes: Record<string, string>): string[] {
	const saved = { ...bridgeHashes }
	for (const k of Object.keys(bridgeHashes)) delete bridgeHashes[k]
	Object.assign(bridgeHashes, hashes)
	try {
		return admitC4(c4ByPrefix)
	} finally {
		for (const k of Object.keys(bridgeHashes)) delete bridgeHashes[k]
		Object.assign(bridgeHashes, saved)
	}
}

// ---------------------------------------------------------------------------
// 10. BEFORE/AFTER SOURCE STATE
// ---------------------------------------------------------------------------
const after = identitySnapshot()
const drifted = Object.keys(before).filter((k) => before[k] !== after[k])
if (drifted.length > 0) failures.push(`IDENTITY_DRIFT: bound input changed during execution: ${drifted.join(", ")}`)
note(`IDENTITY_UNCHANGED=${drifted.length === 0 ? "YES" : "NO"}`)

// ---------------------------------------------------------------------------
// 11. CONSUME-OR-FAIL RECEIPT
// ---------------------------------------------------------------------------
const exactEqual =
	c2Blocks.length === C2_ROSTER.length &&
	c4AdmissionFailures.filter((f) => f.startsWith("COMPARE:")).length === 0 &&
	c4ByPrefix.size === C4_PREFIXES.length
note(`EXACT_ORDERED_EQUALITY=${exactEqual ? "EXACT" : "MISMATCH"}`)
const pass = failures.length === 0
const gateControlsDetected = gateControls.filter((c) => c.rejected).length
const receiptLines = pass
	? [
			"VTK_TOCA_CORRESPONDENCE=PASS",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`GATE_SHA256=${gateSha}`,
			`COMPARATOR_SHA256=${comparatorSha}`,
			`CONFIG_SHA256=${configSha}`,
			`BRIDGE_CONFIG=${BRIDGE_CONFIG}`,
			`BRIDGE_COUNT=${EXPECTED_FILES}`,
			...BRIDGES.map((b) => `BRIDGE_SHA256_${b.id}=${bridgeHashes[b.id]}`),
			`SCENARIO_COUNT=${SCENARIO_IDS.length}`,
			`SCENARIO_IDS=${SCENARIO_IDS.join(",")}`,
			`STEP_COUNT=${TOTAL_STEPS}`,
			"EXACT_ORDERED_EQUALITY=EXACT",
			`SCENARIOS_VERIFIED=${SCENARIO_IDS.length}`,
			`CONTROLS_DETECTED=${controlsDetected}/${EXPECTED_CONTROLS.length}`,
			`GATE_CONTROLS_DETECTED=${gateControlsDetected}/${gateControls.length}`,
			`VITEST_EXIT=${String(res.status)}`,
			`TEST_FILES_PASSED=${String(filesPassed)}`,
			`TESTS_PASSED=${String(testsPassed)}`,
			"EVIDENCE_CLASS=REAL_PRODUCTION_SEAM",
			"GATE=tools/formal-verification/verification/vtk_toca.correspondence.ts",
		]
	: [
			"VTK_TOCA_CORRESPONDENCE=FAIL",
			`INVOCATION_NONCE=${INVOCATION_NONCE}`,
			`MODEL_SHA256=${modelSha}`,
			`GATE_SHA256=${gateSha}`,
			`VITEST_EXIT=${String(res.status)}`,
			...failures.map((f) => `FAILURE=${f}`),
		]
note(`RESULT=${pass ? "PASS" : "FAIL"}`)
writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`, "utf8")
writeFileSync(LOG, `${log.join("\n")}\n`, "utf8")
if (pass) {
	console.log(`VTK_TOCA_CORRESPONDENCE=PASS exact=${exactEqual} scenarios=${SCENARIO_IDS.length} bridges=${EXPECTED_FILES}`)
	process.exit(0)
} else {
	console.error(`VTK_TOCA_CORRESPONDENCE=FAIL (${failures.length} failure(s))`)
	for (const f of failures) console.error(`FAILURE=${f}`)
	process.exit(1)
}
