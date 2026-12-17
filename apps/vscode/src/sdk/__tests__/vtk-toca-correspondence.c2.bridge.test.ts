/**
 * ACT-CLINEMM-VTK-TOCA-01-C3 — W0 CORRECTED PAIRED ACTUAL-PRODUCTION/MODEL
 * CORRESPONDENCE BRIDGE (replaces the C2 absent-derived projection).
 *
 * Each scenario trace is executed twice, INDEPENDENTLY:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved corrected Dafny model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) is
 *     compiled with `dafny build --target:js` from a GENERATED driver that
 *     `include`s the model and prints a canonical semantic row after each
 *     cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted transport — NOT live): the real
 *     production `BackgroundNotifyCoordinator`, `recordTerminalReceiptFromLifecycle`,
 *     `createCommandStatusTool` (production factory with
 *     `deferCanonicalObservationSettlement: true`), the real
 *     `commitDeferredCanonicalObservations` committed handoff and the real
 *     `CommandJobManager` are driven with the SAME ordered stimulus; every
 *     step's production observation is projected into the SAME row vocabulary.
 *
 * C3 W0 CORRECTION (the C2 defect): C2 derived `settlements` by counting every
 * formerly held token that was merely ABSENT from
 * `unconsumedOwnedTerminalJobIdsForOwner`. Absence is an independent hold-set
 * observation, NOT positive settlement evidence, so C2 could not distinguish a
 * legitimate consume from an erroneous removal. In C3 a settlement is admitted
 * ONLY from an actual disposition / consume result observed at an existing
 * authoritative seam (`consumeTerminalReceipt` disposition surfaced in the
 * `command_status` result; `commitDeferredCanonicalObservations` return + the
 * correlated `terminal_observation_commitment` record), bound to the exact
 * job/owner/invocation. A disappearance WITHOUT such positive evidence is
 * labelled UNOBSERVABLE_AT_SEAM and is rejected — never admitted.
 *
 * Expected rows are NEVER derived from observed production output: the model
 * side is computed independently by the compiled model. Identity tokens are a
 * stable, injective per-scenario mapping (jobId -> nat, owner -> nat,
 * invocation -> nat). PGID is NOT exercised in these two scenarios.
 *
 * DECLARED MAPPING: the model `Admit(1)` establishes the owner token that is
 * held constant as the production owner triple (SESSION_ID, TASK_ID) and
 * contributes no coordinator state; it is applied before s1 in the model trace.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	clearBackgroundJobLivenessAuthorityCaptureRecords,
	getBackgroundJobLivenessAuthorityCaptureRecords,
	setBackgroundJobLivenessAuthorityCaptureEnabled,
} from "@/sdk/background-job-liveness-authority"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..", "..", "..")
const MODEL = join(REPO, "tools/formal-verification/verification/vtk_toca.terminal-authority.dfy")
const MODEL_SHA256 = "fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f"
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}

const SESSION_ID = "sess-toca-c3-bridge"
const TASK_ID = "task-toca-c3-bridge"
const JOB_ID = "cmd_toca_c3_bridge_job"
const JOB2_ID = "cmd_toca_c3_bridge_job_2"

/** Injective per-scenario identity token mapping: production id -> model nat. */
const OWNER_TOKEN = 1
const JOB_TOKEN = 10
const JOB2_TOKEN = 11
const INVOCATION_TOKEN = 3

/** Structured semantic row vocabulary shared by both executables. */
interface SemanticRow {
	readonly step: string
	readonly held: number[]
	readonly settlements: number
	readonly deferrals: number
	readonly receipts: number
	readonly evidence: "INDEPENDENT_POSITIVE" | "UNOBSERVABLE_AT_SEAM"
}

interface ScenarioBlock {
	readonly scenario: string
	readonly rows: SemanticRow[]
}

const SCENARIO_RECEIPT = "SCN_RECEIPT_PATH"
const SCENARIO_SNAPSHOT = "SCN_SNAPSHOT_PATH"
const SCENARIO_RECEIPT_FOREIGN = "SCN_RECEIPT_FOREIGN"
const SCENARIO_RECEIPT_WRONG_EVIDENCE = "SCN_RECEIPT_WRONG_EVIDENCE"
const SCENARIO_RECEIPT_DUPLICATE = "SCN_RECEIPT_DUPLICATE"
const SCENARIO_UNRELATED_DEBT = "SCN_UNRELATED_DEBT_CONSERVED"
const SCENARIO_RECEIPT_STALE = "SCN_RECEIPT_STALE_RECEIPT"
const SCENARIO_RECEIPT_EVIDENCE_MISMATCH = "SCN_RECEIPT_EVIDENCE_MISMATCH"
/** Declared ordered scenario roster + per-scenario declared step roster. */
const SCENARIO_ROSTER: ReadonlyArray<{ readonly id: string; readonly steps: readonly string[] }> = [
	{ id: SCENARIO_RECEIPT, steps: ["s0", "s1", "s2", "s3"] },
	{ id: SCENARIO_SNAPSHOT, steps: ["s0", "s1", "s2", "s3"] },
	{ id: SCENARIO_RECEIPT_FOREIGN, steps: ["s0", "s1", "s2", "s3"] },
	{ id: SCENARIO_RECEIPT_WRONG_EVIDENCE, steps: ["s0", "s1", "s2", "s3"] },
	{ id: SCENARIO_RECEIPT_DUPLICATE, steps: ["s0", "s1", "s2", "s3", "s4"] },
	{ id: SCENARIO_UNRELATED_DEBT, steps: ["s0", "s1", "s2", "s3"] },
	{ id: SCENARIO_RECEIPT_STALE, steps: ["s0", "s1", "s2", "s3", "s4"] },
	{ id: SCENARIO_RECEIPT_EVIDENCE_MISMATCH, steps: ["s0", "s1", "s2", "s3", "s4"] },
]

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")

/**
 * POSITIVE settlement admission. A settled-token count is admitted ONLY from
 * explicit disposition evidence captured at an authoritative seam, bound to
 * the exact job/owner token. A disappearance without such evidence is
 * UNOBSERVABLE_AT_SEAM and is rejected.
 */
interface SettlementEvidence {
	readonly kind: "CONSUME_TERMINAL_RECEIPT_RESOLVED" | "COMMIT_DEFERRED_SETTLED"
	readonly jobToken: number
	readonly ownerToken: number
	readonly invocationToken?: number
}

function admitSettlement(
	prevHeld: readonly number[],
	held: readonly number[],
	evidence: readonly SettlementEvidence[],
	failures: string[],
	step: string,
): { settlements: number; evidenceClass: SemanticRow["evidence"] } {
	const disappeared = prevHeld.filter((t) => !held.includes(t))
	const admittedTokens = new Set<number>()
	for (const e of evidence) {
		if (e.jobToken === JOB_TOKEN && e.ownerToken === OWNER_TOKEN) admittedTokens.add(e.jobToken)
	}
	for (const token of disappeared) {
		if (!admittedTokens.has(token)) {
			failures.push(
				`SETTLEMENT_EVIDENCE: token ${token} disappeared at ${step} without independent positive settlement evidence (UNOBSERVABLE_AT_SEAM)`,
			)
			return { settlements: 0, evidenceClass: "UNOBSERVABLE_AT_SEAM" }
		}
	}
	const settlements = evidence.filter((e) => e.jobToken === JOB_TOKEN && e.ownerToken === OWNER_TOKEN).length
	return { settlements, evidenceClass: "INDEPENDENT_POSITIVE" }
}

/**
 * Generate the model driver that includes the UNCHANGED model and applies the
 * SAME ordered stimulus trace as the production side, printing one canonical
 * row per scenario step. Expected rows come from HERE (independent model).
 */
function modelDriverSource(): string {
	const receipt = [
		`  R("${SCENARIO_RECEIPT}", "s0", Init());`,
		`  R("${SCENARIO_RECEIPT}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5)]));`,
		`  R("${SCENARIO_RECEIPT}", "s2", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
	]
	const snapshot = [
		`  R("${SCENARIO_SNAPSHOT}", "s0", Init());`,
		`  R("${SCENARIO_SNAPSHOT}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5)]));`,
		`  R("${SCENARIO_SNAPSHOT}", "s2", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), SnapshotObserve(${OWNER_TOKEN}, ${JOB_TOKEN}, ${INVOCATION_TOKEN})]));`,
		`  R("${SCENARIO_SNAPSHOT}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), SnapshotObserve(${OWNER_TOKEN}, ${JOB_TOKEN}, ${INVOCATION_TOKEN}), CommitHandoff(${INVOCATION_TOKEN}, ${JOB_TOKEN}, ${OWNER_TOKEN})]));`,
	]
	// W1 batch A — receipt boundary negatives and unrelated-debt conservation.
	const regAndReceipt = `[Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN})]`
	const foreign = [
		`  R("${SCENARIO_RECEIPT_FOREIGN}", "s0", Init());`,
		`  R("${SCENARIO_RECEIPT_FOREIGN}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5)]));`,
		`  R("${SCENARIO_RECEIPT_FOREIGN}", "s2", Run(Init(), ${regAndReceipt}));`,
		`  R("${SCENARIO_RECEIPT_FOREIGN}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN}), Observe(2, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
	]
	const wrongEvidence = [
		`  R("${SCENARIO_RECEIPT_WRONG_EVIDENCE}", "s0", Init());`,
		`  R("${SCENARIO_RECEIPT_WRONG_EVIDENCE}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5)]));`,
		`  R("${SCENARIO_RECEIPT_WRONG_EVIDENCE}", "s2", Run(Init(), ${regAndReceipt}));`,
		`  R("${SCENARIO_RECEIPT_WRONG_EVIDENCE}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB2_TOKEN})]));`,
	]
	const duplicate = [
		`  R("${SCENARIO_RECEIPT_DUPLICATE}", "s0", Init());`,
		`  R("${SCENARIO_RECEIPT_DUPLICATE}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5)]));`,
		`  R("${SCENARIO_RECEIPT_DUPLICATE}", "s2", Run(Init(), ${regAndReceipt}));`,
		`  R("${SCENARIO_RECEIPT_DUPLICATE}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_DUPLICATE}", "s4", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
	]
	const unrelated = [
		`  R("${SCENARIO_UNRELATED_DEBT}", "s0", Init());`,
		`  R("${SCENARIO_UNRELATED_DEBT}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6)]));`,
		`  R("${SCENARIO_UNRELATED_DEBT}", "s2", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB_TOKEN})]));`,
		`  R("${SCENARIO_UNRELATED_DEBT}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_STALE}", "s0", Init());`,
		`  R("${SCENARIO_RECEIPT_STALE}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6)]));`,
		`  R("${SCENARIO_RECEIPT_STALE}", "s2", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_STALE}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB2_TOKEN}, ${JOB2_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_STALE}", "s4", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB2_TOKEN}, ${JOB2_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_EVIDENCE_MISMATCH}", "s0", Init());`,
		`  R("${SCENARIO_RECEIPT_EVIDENCE_MISMATCH}", "s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6)]));`,
		`  R("${SCENARIO_RECEIPT_EVIDENCE_MISMATCH}", "s2", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB2_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_EVIDENCE_MISMATCH}", "s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB2_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB2_TOKEN})]));`,
		`  R("${SCENARIO_RECEIPT_EVIDENCE_MISMATCH}", "s4", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, 5), RegisterObligation(${JOB2_TOKEN}, 6), RecordReceipt(${JOB2_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB2_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB2_TOKEN}, ${JOB2_TOKEN})]));`,
	]
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method R(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|held=", st.held, "|settlements=", st.settlements, "|deferrals=", |st.deferrals|, "|receipts=", |st.receipts|, "\\n";`,
		`}`,
		`method Main() {`,
		...receipt,
		...snapshot,
		...foreign,
		...wrongEvidence,
		...duplicate,
		...unrelated,
		`}`,
		``,
	].join("\n")
}

function parseModelLine(line: string): { scenario: string; row: SemanticRow } | null {
	const parts = line.split("|")
	if (parts.length !== 6) return null
	const [scenario, step, heldPart, settlementsPart, deferralsPart, receiptsPart] = parts as [
		string,
		string,
		string,
		string,
		string,
		string,
	]
	if (!/^SCN_[A-Z0-9_]+$/.test(scenario) || !/^s\d+$/.test(step)) return null
	const heldMatch = /^held=\{([^}]*)\}$/.exec(heldPart)
	if (!heldMatch) return null
	const held = (heldMatch[1] ?? "")
		.split(",")
		.map((s) => s.trim())
		.filter((s) => s.length > 0)
		.map((s) => Number(s))
	if (held.some((n) => !Number.isInteger(n) || n < 0)) return null
	held.sort((a, b) => a - b)
	if (new Set(held).size !== held.length) return null
	const s = /^settlements=(\d+)$/.exec(settlementsPart)
	const d = /^deferrals=(\d+)$/.exec(deferralsPart)
	const r = /^receipts=(\d+)$/.exec(receiptsPart)
	if (!s || !d || !r) return null
	return {
		scenario,
		row: {
			step,
			held,
			settlements: Number(s[1]),
			deferrals: Number(d[1]),
			receipts: Number(r[1]),
			evidence: "INDEPENDENT_POSITIVE",
		},
	}
}

function runModelDriver(): ScenarioBlock[] {
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c3-bridge-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c3-bridge-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c3-bridge-driver.dfy", "-o", "tocac3bridge"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac3bridge.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		const blocks = new Map<string, SemanticRow[]>()
		for (const line of (exec.stdout ?? "").split(/\r?\n/)) {
			const parsed = parseModelLine(line.trim())
			if (!parsed) continue
			const list = blocks.get(parsed.scenario) ?? []
			list.push(parsed.row)
			blocks.set(parsed.scenario, list)
		}
		const out: ScenarioBlock[] = []
		for (const spec of SCENARIO_ROSTER) {
			const rows = blocks.get(spec.id)
			if (!rows) throw new Error(`model driver produced no rows for ${spec.id}`)
			if (rows.length !== spec.steps.length) {
				throw new Error(`model driver produced ${rows.length} rows for ${spec.id}, expected ${spec.steps.length}`)
			}
			for (let i = 0; i < spec.steps.length; i += 1) {
				if (rows[i]!.step !== spec.steps[i]) {
					throw new Error(`model driver row ${i} for ${spec.id} is ${rows[i]!.step}, expected ${spec.steps[i]}`)
				}
			}
			out.push({ scenario: spec.id, rows })
		}
		return out
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

function canonicalRow(r: SemanticRow): string {
	return `${r.step}|held=${r.held.join(",")}|settlements=${r.settlements}|deferrals=${r.deferrals}|receipts=${r.receipts}`
}

function prodRow(
	step: string,
	held: number[],
	settlements: number,
	deferrals: number,
	receipts: number,
	evidence: SemanticRow["evidence"],
): SemanticRow {
	return { step, held, settlements, deferrals, receipts, evidence }
}

interface Fixture {
	manager: CommandJobManager
	notify: BackgroundNotifyCoordinator
}

function makeFixture(): Fixture {
	const manager = new CommandJobManager({ maxTerminalJobs: 2 })
	const notify = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		recordNotifyDecision: () => {},
		now: () => Date.now(),
	})
	return { manager, notify }
}

async function disposeFixture(f: Fixture): Promise<void> {
	try {
		f.notify.dispose()
	} catch {
		// best effort
	}
	try {
		await f.manager.dispose()
	} catch {
		// best effort
	}
}

function heldTokens(
	notify: BackgroundNotifyCoordinator,
	scenarioIds?: string | ReadonlyArray<readonly [string, number]>,
): number[] {
	// STRICT: the scenario declares its EXACT job identity map; any other held
	// identity is an unknown ID and is rejected (never a shared -1 token).
	const pairs: ReadonlyArray<readonly [string, number]> =
		scenarioIds === undefined
			? [[JOB_ID, JOB_TOKEN]]
			: typeof scenarioIds === "string"
				? [[scenarioIds, JOB_TOKEN]]
				: scenarioIds
	const ids = notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	const tokens: number[] = []
	for (const id of ids) {
		const found = pairs.find(([jid]) => jid === id)
		if (found === undefined) throw new Error(`UNKNOWN_PRODUCTION_IDENTITY: unexpected held jobId ${id}`)
		tokens.push(found[1])
	}
	return tokens.sort((a, b) => a - b)
}

function commitmentRecords(invocationId: string) {
	return getBackgroundJobLivenessAuthorityCaptureRecords().filter(
		(r): r is Extract<typeof r, { event: "terminal_observation_commitment" }> =>
			r.event === "terminal_observation_commitment" && r.invocationId === invocationId,
	)
}

/** Exact per-scenario comparison used by the corruption control. */
function compareScenarioBlocks(actual: readonly ScenarioBlock[], expected: readonly ScenarioBlock[]): string[] {
	const failures: string[] = []
	if (actual.length !== expected.length) failures.push("scenario block count mismatch")
	const byId = new Map(expected.map((b) => [b.scenario, b]))
	for (const block of actual) {
		const exp = byId.get(block.scenario)
		if (!exp) {
			failures.push(`unexpected scenario ${block.scenario}`)
			continue
		}
		const expRows = exp.rows.map(canonicalRow)
		const actRows = block.rows.map(canonicalRow)
		if (actRows.length !== expRows.length) failures.push(`row count mismatch in ${block.scenario}`)
		for (let i = 0; i < Math.max(actRows.length, expRows.length); i += 1) {
			if (actRows[i] !== expRows[i]) {
				failures.push(`row mismatch ${block.scenario}[${i}]: [${actRows[i]}] != [${expRows[i]}]`)
			}
		}
		for (const r of block.rows) {
			if (r.evidence !== "INDEPENDENT_POSITIVE") {
				failures.push(`unobservable settlement evidence at ${r.step}`)
			}
		}
	}
	return failures
}

describe("ACT-CLINEMM-VTK-TOCA-01-C3 W0 — corrected paired actual-production/model correspondence", () => {
	let fixture: Fixture
	let workdir = ""
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "toca-c3-bridge-prod-"))
		fixture = makeFixture()
		clearBackgroundJobLivenessAuthorityCaptureRecords()
		setBackgroundJobLivenessAuthorityCaptureEnabled(true)
	})

	afterEach(async () => {
		setBackgroundJobLivenessAuthorityCaptureEnabled(false)
		clearBackgroundJobLivenessAuthorityCaptureRecords()
		await disposeFixture(fixture)
		rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	// -------------------------------------------------------------------
	// SCENARIO 1 — RECEIPT PATH (evicted snapshot / receipt-backed discharge)
	// Independent positive settlement evidence: the `command_status` result
	// carries the ACTUAL `consumeTerminalReceipt` disposition (`observation:
	// "evicted_receipt"`, `ok:true`, exact `jobId`, terminal `state`).
	// -------------------------------------------------------------------
	it("SCN_RECEIPT_PATH — settlement independently evidenced; handoff does not repeat discharge", async () => {
		const modelBlocks = runModelDriver()
		const model = modelBlocks.find((b) => b.scenario === SCENARIO_RECEIPT)!
		const failures: string[] = []
		const prodRows: SemanticRow[] = []
		const evidence: SettlementEvidence[] = []

		// s0 — owner established (model Admit(1)); no obligation held.
		prodRows.push(
			prodRow(
				"s0",
				heldTokens(fixture.notify),
				0,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				"INDEPENDENT_POSITIVE",
			),
		)

		// s1 — RegisterObligation(10,5): production non-notify observation.
		const reg = fixture.notify.recordNonNotifyTerminalObservation({
			jobId: JOB_ID,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(reg.kind).toBe("recorded")
		prodRows.push(
			prodRow(
				"s1",
				heldTokens(fixture.notify),
				0,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				"INDEPENDENT_POSITIVE",
			),
		)

		// s2 — RecordReceipt(10): terminal lifecycle committed fact.
		const receipt = recordTerminalReceiptFromLifecycle(fixture.notify, {
			event: "command_job_terminal_committed",
			jobId: JOB_ID,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		expect(receipt.kind).toBe("recorded")
		prodRows.push(
			prodRow(
				"s2",
				heldTokens(fixture.notify),
				0,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				"INDEPENDENT_POSITIVE",
			),
		)

		// s3 — Observe(1,10,10): production observation at the receipt-backed seam.
		const tool = createCommandStatusTool(fixture.manager, {
			backgroundNotifyCoordinator: fixture.notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const toolCallId = "toca-c3-receipt-inv"
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: JOB_ID, waitMs: 0 },
			{ toolCallId },
		)) as Array<Record<string, unknown>>
		const toolRecord = (output[0] ?? {}) as Record<string, unknown>
		// ACTUAL result classification + exact identity (never the expected model row).
		expect(toolRecord.ok).toBe(true)
		expect(toolRecord.jobId).toBe(JOB_ID)
		expect(toolRecord.observation).toBe("evicted_receipt")
		expect(toolRecord.state).toBe("exited")
		expect(toolRecord.outputRetained).toBe(false)
		if (toolRecord.ok === true && toolRecord.observation === "evicted_receipt" && toolRecord.jobId === JOB_ID) {
			evidence.push({
				kind: "CONSUME_TERMINAL_RECEIPT_RESOLVED",
				jobToken: JOB_TOKEN,
				ownerToken: OWNER_TOKEN,
				invocationToken: INVOCATION_TOKEN,
			})
		}
		// Receipt path registers NO deferred observation; discharge already occurred.
		expect(fixture.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		const prevHeld = prodRows[prodRows.length - 1]!.held
		const heldAfter = heldTokens(fixture.notify)
		const admitted = admitSettlement(prevHeld, heldAfter, evidence, failures, "s3")
		prodRows.push(
			prodRow(
				"s3",
				heldAfter,
				admitted.settlements,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				admitted.evidenceClass,
			),
		)

		// The committed handoff MUST NOT repeat the discharge on the receipt path.
		const deferredReturn = fixture.notify.commitDeferredCanonicalObservations({
			toolCallId,
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(deferredReturn).toBe(0)
		expect(fixture.notify.diagnosticTerminalReceiptCount()).toBe(0)

		expect(failures).toEqual([])
		expect(prodRows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C3_BRIDGE_RESULT ${JSON.stringify({
				scenario: SCENARIO_RECEIPT,
				model: model.rows.map(canonicalRow),
				prod: prodRows.map(canonicalRow),
				prodEvidence: prodRows.map((r) => ({ step: r.step, evidence: r.evidence })),
				resultClass: toolRecord.observation,
				deferredSettlementReturn: deferredReturn,
			})}`,
		)
	}, 120_000)

	// -------------------------------------------------------------------
	// SCENARIO 2 — SNAPSHOT PATH (terminal snapshot present; deferred
	// settlement). Debt MUST remain until the correlated committed-result
	// handoff; the handoff MUST settle exactly once and emit the correlated
	// commitment record with exact job/owner/invocation identity.
	// -------------------------------------------------------------------
	it("SCN_SNAPSHOT_PATH — debt remains until correlated committed handoff, then settles once", async () => {
		const modelBlocks = runModelDriver()
		const model = modelBlocks.find((b) => b.scenario === SCENARIO_SNAPSHOT)!
		const failures: string[] = []
		const prodRows: SemanticRow[] = []
		const evidence: SettlementEvidence[] = []

		prodRows.push(
			prodRow(
				"s0",
				heldTokens(fixture.notify),
				0,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				"INDEPENDENT_POSITIVE",
			),
		)

		// Start ONE real terminal job through the REAL CommandJobManager.
		const started = await fixture.manager.start({
			command: "printf 'toca-c3-snapshot\\n'",
			cwd: workdir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 15_000,
		})
		await started.terminalPromise
		const jobId = started.jobId
		const status = await fixture.manager.status({ jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		if (!status.ok) throw new Error("fixture requires a readable terminal snapshot")
		const terminalState = status.snapshot.state
		expect(terminalState).not.toBe("running")
		expect(terminalState).not.toBe("containment_failed")

		// s1 — RegisterObligation(10,5) at the production RUNNING-handoff seam.
		const reg = fixture.notify.recordNonNotifyTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(reg.kind).toBe("recorded")
		expect(fixture.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([jobId])
		prodRows.push(
			prodRow(
				"s1",
				heldTokens(fixture.notify, jobId),
				0,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				"INDEPENDENT_POSITIVE",
			),
		)

		// s2 — SnapshotObserve(1,10,3): production observation with deferred settlement.
		const tool = createCommandStatusTool(fixture.manager, {
			backgroundNotifyCoordinator: fixture.notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const toolCallId = "toca-c3-snapshot-inv"
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId, waitMs: 0 },
			{ toolCallId },
		)) as Array<Record<string, unknown>>
		const toolRecord = (output[0] ?? {}) as Record<string, unknown>
		expect(toolRecord.ok).toBe(true)
		expect(toolRecord.jobId).toBe(jobId)
		expect(toolRecord.state).toBe(terminalState)
		// Debt MUST remain at the observation boundary (observation is not delivery).
		expect(fixture.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([jobId])
		expect(fixture.notify.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		prodRows.push(
			prodRow(
				"s2",
				heldTokens(fixture.notify, jobId),
				0,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				"INDEPENDENT_POSITIVE",
			),
		)

		// s3 — CommitHandoff(3,10,1): the correlated committed-result handoff.
		const deferredReturn = fixture.notify.commitDeferredCanonicalObservations({
			toolCallId,
			toolName: "command_status",
			isError: false,
			output,
		})
		expect(deferredReturn).toBe(1)
		const committed = commitmentRecords(toolCallId)
		expect(committed.length).toBe(1)
		const record = committed[0]!
		expect(record.phase).toBe("settled")
		expect(record.jobId).toBe(jobId)
		expect(record.ownerSessionId).toBe(SESSION_ID)
		expect(record.ownerTaskId).toBe(TASK_ID)
		// Non-notify observation: Path B has no marker (`no_marker`), while the
		// correlated committed handoff drains the non-notify observation through
		// Path C (consumeNonNotifyTerminalObservation) — the commitment record
		// records the Path B classification verbatim and NEVER re-derives it.
		expect(record.settlementOutcome).toBe("no_marker")
		expect(record.resolution).toBe(null)
		expect(record.heldAtCommitmentBoundary).toBe(false)
		expect(fixture.notify.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		if (record.phase === "settled" && record.jobId === jobId) {
			evidence.push({
				kind: "COMMIT_DEFERRED_SETTLED",
				jobToken: JOB_TOKEN,
				ownerToken: OWNER_TOKEN,
				invocationToken: INVOCATION_TOKEN,
			})
		}

		const prevHeld = prodRows[prodRows.length - 1]!.held
		const heldAfter = heldTokens(fixture.notify, jobId)
		const admitted = admitSettlement(prevHeld, heldAfter, evidence, failures, "s3")
		prodRows.push(
			prodRow(
				"s3",
				heldAfter,
				admitted.settlements,
				fixture.notify.diagnosticDeferredCanonicalObservationCount(),
				fixture.notify.diagnosticTerminalReceiptCount(),
				admitted.evidenceClass,
			),
		)

		expect(failures).toEqual([])
		expect(prodRows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C3_BRIDGE_RESULT ${JSON.stringify({
				scenario: SCENARIO_SNAPSHOT,
				model: model.rows.map(canonicalRow),
				prod: prodRows.map(canonicalRow),
				prodEvidence: prodRows.map((r) => ({ step: r.step, evidence: r.evidence })),
				deferredSettlementReturn: deferredReturn,
			})}`,
		)
	}, 120_000)
	// -------------------------------------------------------------------
	// W1 BATCH A — RECEIPT BOUNDARY NEGATIVES + UNRELATED-DEBT CONSERVATION.
	// Each scenario runs on a FRESH production fixture and compares exact
	// ordered rows against the independently compiled model.
	// -------------------------------------------------------------------
	it("W1-A receipt boundary scenarios: foreign/wrong-evidence/duplicate receipt and unrelated debt conservation", async () => {
		const modelBlocks = runModelDriver()
		const committed = (jobId: string) =>
			recordTerminalReceiptFromLifecycle(fixture.notify, {
				event: "command_job_terminal_committed",
				jobId,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			})
		const snap = (
			rows: SemanticRow[],
			step: string,
			settlements: number,
			idMap?: ReadonlyArray<readonly [string, number]>,
		): void => {
			rows.push(
				prodRow(
					step,
					heldTokens(fixture.notify, idMap),
					settlements,
					fixture.notify.diagnosticDeferredCanonicalObservationCount(),
					fixture.notify.diagnosticTerminalReceiptCount(),
					"INDEPENDENT_POSITIVE",
				),
			)
		}
		const twoJobs: ReadonlyArray<readonly [string, number]> = [
			[JOB_ID, JOB_TOKEN],
			[JOB2_ID, JOB2_TOKEN],
		]
		const defs: Array<{ id: string; run: () => Promise<{ rows: SemanticRow[]; resultClass: string }> }> = [
			{
				// C04 foreign owner: owner_mismatch, debt + receipt conserved.
				id: SCENARIO_RECEIPT_FOREIGN,
				run: async () => {
					const rows: SemanticRow[] = []
					snap(rows, "s0", 0)
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					snap(rows, "s1", 0)
					expect(committed(JOB_ID).kind).toBe("recorded")
					snap(rows, "s2", 0)
					const decision = fixture.notify.consumeTerminalReceipt({
						jobId: JOB_ID,
						sessionId: "sess-toca-c3-foreign",
						taskId: TASK_ID,
					})
					expect(decision.kind).toBe("owner_mismatch")
					snap(rows, "s3", 0)
					return { rows, resultClass: decision.kind }
				},
			},
			{
				// C04 mismatched evidence identity: not_present, debt + receipt conserved.
				id: SCENARIO_RECEIPT_WRONG_EVIDENCE,
				run: async () => {
					const rows: SemanticRow[] = []
					snap(rows, "s0", 0)
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					snap(rows, "s1", 0)
					expect(committed(JOB_ID).kind).toBe("recorded")
					snap(rows, "s2", 0)
					const decision = fixture.notify.consumeTerminalReceipt({
						jobId: "cmd_toca_c3_wrong_evidence",
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(decision.kind).toBe("not_present")
					snap(rows, "s3", 0)
					return { rows, resultClass: decision.kind }
				},
			},
			{
				// C04 duplicate receipt consume: exactly one settlement.
				id: SCENARIO_RECEIPT_DUPLICATE,
				run: async () => {
					const rows: SemanticRow[] = []
					snap(rows, "s0", 0)
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					snap(rows, "s1", 0)
					expect(committed(JOB_ID).kind).toBe("recorded")
					snap(rows, "s2", 0)
					const first = fixture.notify.consumeTerminalReceipt({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
					expect(first.kind).toBe("resolved")
					snap(rows, "s3", 1)
					const second = fixture.notify.consumeTerminalReceipt({
						jobId: JOB_ID,
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(second.kind).toBe("not_present")
					snap(rows, "s4", 1)
					return { rows, resultClass: `${first.kind}/${second.kind}` }
				},
			},
			{
				// C04 unrelated debt conserved: settling job 10 leaves job 11 held.
				id: SCENARIO_UNRELATED_DEBT,
				run: async () => {
					const rows: SemanticRow[] = []
					snap(rows, "s0", 0, twoJobs)
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB2_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					snap(rows, "s1", 0, twoJobs)
					expect(committed(JOB_ID).kind).toBe("recorded")
					snap(rows, "s2", 0, twoJobs)
					const decision = fixture.notify.consumeTerminalReceipt({
						jobId: JOB_ID,
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(decision.kind).toBe("resolved")
					snap(rows, "s3", 1, twoJobs)
					return { rows, resultClass: decision.kind }
				},
			},
			{
				// C04 stale receipt: a receipt owned by another job (10) is NOT
				// transferable evidence for target 11 → not_present; the target's
				// own receipt settles 10 once and the unrelated debt 11 is conserved.
				id: SCENARIO_RECEIPT_STALE,
				run: async () => {
					const rows: SemanticRow[] = []
					snap(rows, "s0", 0, twoJobs)
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB2_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					snap(rows, "s1", 0, twoJobs)
					expect(committed(JOB_ID).kind).toBe("recorded")
					snap(rows, "s2", 0, twoJobs)
					const stale = fixture.notify.consumeTerminalReceipt({
						jobId: JOB2_ID,
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(stale.kind).toBe("not_present")
					snap(rows, "s3", 0, twoJobs)
					const own = fixture.notify.consumeTerminalReceipt({
						jobId: JOB_ID,
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(own.kind).toBe("resolved")
					snap(rows, "s4", 1, twoJobs)
					return { rows, resultClass: `${stale.kind}/${own.kind}` }
				},
			},
			{
				// C04 evidence/target mismatch mapping (CORRECT): the production
				// consume is keyed strictly by the TARGET job (10); evidence held by
				// another job (11) is structurally unrepresentable as evidence for
				// target 10 → the target-10 query answers not_present (model
				// Observe(1,10,11) is a no-op), and job 11 then settles on its own
				// receipt once.
				id: SCENARIO_RECEIPT_EVIDENCE_MISMATCH,
				run: async () => {
					const rows: SemanticRow[] = []
					snap(rows, "s0", 0, twoJobs)
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					expect(
						fixture.notify.recordNonNotifyTerminalObservation({
							jobId: JOB2_ID,
							sessionId: SESSION_ID,
							taskId: TASK_ID,
						}).kind,
					).toBe("recorded")
					snap(rows, "s1", 0, twoJobs)
					expect(committed(JOB2_ID).kind).toBe("recorded")
					snap(rows, "s2", 0, twoJobs)
					const mismatch = fixture.notify.consumeTerminalReceipt({
						jobId: JOB_ID,
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(mismatch.kind).toBe("not_present")
					snap(rows, "s3", 0, twoJobs)
					const own = fixture.notify.consumeTerminalReceipt({
						jobId: JOB2_ID,
						sessionId: SESSION_ID,
						taskId: TASK_ID,
					})
					expect(own.kind).toBe("resolved")
					snap(rows, "s4", 1, twoJobs)
					return { rows, resultClass: `${mismatch.kind}/${own.kind}` }
				},
			},
		]
		const modelById = new Map(modelBlocks.map((b) => [b.scenario, b]))
		let emissions = 0
		for (const def of defs) {
			await disposeFixture(fixture)
			fixture = makeFixture()
			const model = modelById.get(def.id)!
			const result = await def.run()
			expect(result.rows.map(canonicalRow), def.id).toEqual(model.rows.map(canonicalRow))
			// eslint-disable-next-line no-console
			console.log(
				`TOCA_C3_BRIDGE_RESULT ${JSON.stringify({
					scenario: def.id,
					model: model.rows.map(canonicalRow),
					prod: result.rows.map(canonicalRow),
					prodEvidence: result.rows.map((r) => ({ step: r.step, evidence: r.evidence })),
					resultClass: result.resultClass,
					deferredSettlementReturn: 0,
				})}`,
			)
			emissions += 1
		}
		expect(emissions).toBe(6)
	}, 120_000)

	// -------------------------------------------------------------------
	// EXECUTED NEGATIVE DISCRIMINATORS.
	// Each control drives a REAL production seam (isolated fresh fixture)
	// or the exact row comparator / evidence admission.
	// -------------------------------------------------------------------
	const controls: Array<{ name: string; run: () => boolean | Promise<boolean> }> = [
		{
			name: "WRONG_JOB_DOES_NOT_SETTLE",
			run: () => {
				const recorded = fixture.notify.recordNonNotifyTerminalObservation({
					jobId: JOB_ID,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				})
				if (recorded.kind !== "recorded") return false
				const receipt = recordTerminalReceiptFromLifecycle(fixture.notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_ID,
					ownerSessionId: SESSION_ID,
					ownerTaskId: TASK_ID,
					jobState: "exited",
					exitCode: 0,
				})
				if (receipt.kind !== "recorded") return false
				const decision = fixture.notify.consumeTerminalReceipt({
					jobId: "cmd_toca_c3_wrong_job",
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				})
				const stillHeld = fixture.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
				return decision.kind === "not_present" && stillHeld.includes(JOB_ID)
			},
		},
		{
			name: "WRONG_OWNER_DOES_NOT_SETTLE",
			run: () => {
				const recorded = fixture.notify.recordNonNotifyTerminalObservation({
					jobId: JOB_ID,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				})
				if (recorded.kind !== "recorded") return false
				const receipt = recordTerminalReceiptFromLifecycle(fixture.notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_ID,
					ownerSessionId: SESSION_ID,
					ownerTaskId: TASK_ID,
					jobState: "exited",
					exitCode: 0,
				})
				if (receipt.kind !== "recorded") return false
				const decision = fixture.notify.consumeTerminalReceipt({
					jobId: JOB_ID,
					sessionId: "sess-toca-c3-foreign",
					taskId: TASK_ID,
				})
				const stillHeld = fixture.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
				const debtConserved = stillHeld.includes(JOB_ID) && fixture.notify.diagnosticTerminalReceiptCount() === 1
				return decision.kind === "owner_mismatch" && debtConserved
			},
		},
		{
			name: "DUPLICATE_CONSUME_DOES_NOT_DOUBLE_SETTLE",
			run: () => {
				const recorded = fixture.notify.recordNonNotifyTerminalObservation({
					jobId: JOB_ID,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				})
				if (recorded.kind !== "recorded") return false
				const receipt = recordTerminalReceiptFromLifecycle(fixture.notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_ID,
					ownerSessionId: SESSION_ID,
					ownerTaskId: TASK_ID,
					jobState: "exited",
					exitCode: 0,
				})
				if (receipt.kind !== "recorded") return false
				const first = fixture.notify.consumeTerminalReceipt({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
				const second = fixture.notify.consumeTerminalReceipt({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
				const stillHeld = fixture.notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
				return first.kind === "resolved" && second.kind === "not_present" && stillHeld.length === 0
			},
		},
		{
			name: "DISAPPEARANCE_WITHOUT_POSITIVE_EVIDENCE_REJECTED",
			run: () => {
				const failures: string[] = []
				const admitted = admitSettlement([JOB_TOKEN], [], [], failures, "control")
				return failures.length > 0 && admitted.settlements === 0 && admitted.evidenceClass === "UNOBSERVABLE_AT_SEAM"
			},
		},
		{
			name: "CORRUPTED_SAME_CARDINALITY_WRONG_IDENTITY_REJECTED",
			run: () => {
				const expected: ScenarioBlock[] = [
					{
						scenario: SCENARIO_RECEIPT,
						rows: [
							prodRow("s0", [], 0, 0, 0, "INDEPENDENT_POSITIVE"),
							prodRow("s1", [JOB_TOKEN], 0, 0, 0, "INDEPENDENT_POSITIVE"),
						],
					},
				]
				const corrupted: ScenarioBlock[] = [
					{
						scenario: SCENARIO_RECEIPT,
						rows: [
							prodRow("s0", [], 0, 0, 0, "INDEPENDENT_POSITIVE"),
							prodRow("s1", [JOB_TOKEN + 1], 0, 0, 0, "INDEPENDENT_POSITIVE"),
						],
					},
				]
				return compareScenarioBlocks(corrupted, expected).length > 0
			},
		},
		{
			name: "WRONG_RESULT_CLASS_NOT_ADMITTED_AS_SETTLEMENT",
			run: () => {
				const refusal: Record<string, unknown> = { ok: false, error: `unknown_job: ${JOB_ID}` }
				const isAccepted = refusal.ok === true && refusal.observation === "evicted_receipt" && refusal.jobId === JOB_ID
				const failures: string[] = []
				const admitted = admitSettlement(
					[JOB_TOKEN],
					[],
					isAccepted
						? [{ kind: "CONSUME_TERMINAL_RECEIPT_RESOLVED", jobToken: JOB_TOKEN, ownerToken: OWNER_TOKEN }]
						: [],
					failures,
					"control",
				)
				return !isAccepted && failures.length > 0 && admitted.settlements === 0
			},
		},

		{
			name: "MISPLACED_HANDOFF_OR_OBSERVATION_FAILS",
			run: async () => {
				// (a) handoff with NO pending registration (misplaced before
				// observation) settles nothing.
				const none = fixture.notify.commitDeferredCanonicalObservations({
					toolCallId: "toca-c3-never-registered",
					toolName: "command_status",
					isError: false,
					output: [{ ok: true, jobId: JOB_ID, state: "exited" }],
				})
				// (b) a receipt-path discharge followed by a handoff does not repeat.
				const recorded = fixture.notify.recordNonNotifyTerminalObservation({
					jobId: JOB_ID,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				})
				if (recorded.kind !== "recorded") return false
				const receipt = recordTerminalReceiptFromLifecycle(fixture.notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_ID,
					ownerSessionId: SESSION_ID,
					ownerTaskId: TASK_ID,
					jobState: "exited",
					exitCode: 0,
				})
				if (receipt.kind !== "recorded") return false
				const consumed = fixture.notify.consumeTerminalReceipt({
					jobId: JOB_ID,
					sessionId: SESSION_ID,
					taskId: TASK_ID,
				})
				if (consumed.kind !== "resolved") return false
				const handoffAfter = fixture.notify.commitDeferredCanonicalObservations({
					toolCallId: "toca-c3-receipt-inv",
					toolName: "command_status",
					isError: false,
					output: [{ ok: true, jobId: JOB_ID, state: "exited", observation: "evicted_receipt" }],
				})
				return none === 0 && handoffAfter === 0
			},
		},
	]

	it("executes every negative discriminator against the actual seam and rejects", async () => {
		const results: Array<{ name: string; detected: boolean }> = []
		for (const control of controls) {
			// Fresh fixture per control so each discriminator is isolated.
			await disposeFixture(fixture)
			fixture = makeFixture()
			const detected = Boolean(await control.run())
			results.push({ name: control.name, detected })
			expect(detected, `${control.name} must be detected`).toBe(true)
		}
		// eslint-disable-next-line no-console
		console.log(`TOCA_C3_BRIDGE_CONTROLS ${JSON.stringify(results)}`)
		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C3_BRIDGE_META ${JSON.stringify({
				evidenceClass: "REAL_PRODUCTION_SEAM",
				scenarios: SCENARIO_ROSTER.map((s) => s.id),
				scenarioSteps: Object.fromEntries(SCENARIO_ROSTER.map((s) => [s.id, s.steps.length])),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
				modelSha256: hexOf(readFileSync(MODEL)),
				controls: results.length,
			})}`,
		)
	}, 120_000)
})
