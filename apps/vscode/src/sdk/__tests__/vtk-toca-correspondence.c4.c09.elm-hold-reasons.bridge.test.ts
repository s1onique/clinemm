/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C09 ACTUAL ELM HOLD REASONS.
 *
 * Requirement (C09): the ACTUAL production Elm hold reasons (including
 * simultaneous jobs/prompts, the no-hold positive, and the
 * authorization-to-commit change with no duplicate effective completion) must
 * correspond to the model's `HoldReasons` / `CompletionAuthorized`.
 *
 * Two independent executables produce the SAME ordered rows:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints the canonical hold row after each step.
 *   - REAL_PRODUCTION_SEAM (scripted records — NOT live): the REAL compiled Elm
 *     authority kernel (apps/vscode/elm/completion-authority/vendor/
 *     completion-authority.js) driven through the production CCARD stage
 *     vocabulary (`enqueueElmAuthorityRecord` + `flushElmAuthorityForSession`)
 *     and read through the production authority accessor
 *     (`getElmAuthorityCompletionDecision`). The decision kind and the ACTUAL
 *     Elm `holdReasons` list are the row.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   (session establishment)   <-> `task_started` record (no hold state).
 *   Admit(1)                  <-> `run_turn_started` (runId) — the run is ACTIVE.
 *   PromptEnqueued(1)         <-> `pending_prompt_enqueued` (promptId).
 *   RegisterObligation(10,5)  <-> `terminal_committed` (jobId, ownerId, "owned")
 *                                  — an OWNED, unconsumed terminal obligation.
 *   PromptConsumed(1)         <-> `pending_prompt_removed` (promptId) — the queue
 *                                  entry is retired, so it is no longer pending.
 *   RunEnd(1,1)               <-> `agent_turn_done` (runId) — the run is no
 *                                  longer active.
 *   Observe(1,10,10)          <-> `notify_consume_enter` (jobId) — the terminal
 *                                  observation is consumed (no longer owed).
 *
 * DECLARED HOLD-NAME MAP (model HoldReason -> Elm holdReasonName, in the Elm
 * `computeHoldReasons` order, comma-separated with a trailing comma):
 *   ActiveRun            -> active_run
 *   PendingPrompt        -> pending_prompt
 *   ScheduledContinuation-> scheduled_continuation
 *   TerminalObservation  -> unconsumed_terminal_observation
 *   BackgroundJob        -> running_background_job
 * DECLARED DECISION MAP: no hold reasons -> authorize; otherwise -> hold.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	isElmAuthorityAvailable,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "@/sdk/completion-authority-elm-authority-runtime"
import { setContinuationCardinalityAuthorityCaptureEnabled } from "@/sdk/continuation-cardinality-authority"
import { createProductionPendingPromptCapture } from "@/sdk/continuation-cardinality-authority.session-host-capture"
import { PendingPromptsController } from "../../../../../sdk/packages/core/src/runtime/turn-queue/pending-prompt-service"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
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
const REAL_COMPLETION_KERNEL_PATH = join(
	HERE,
	"..",
	"..",
	"..",
	"elm",
	"completion-authority",
	"vendor",
	"completion-authority.js",
)

const SESSION_ID = "sess-toca-c4-c09"
const TASK_ID = "task-toca-c4-c09"
const OWNER_TOKEN = 1
const JOB_A_TOKEN = 10

/** Canonical hold-name order (the Elm computeHoldReasons order). */
const HOLD_NAME_ORDER = [
	"active_run",
	"pending_prompt",
	"scheduled_continuation",
	"unconsumed_terminal_observation",
	"running_background_job",
] as const

interface HoldRow {
	readonly step: string
	readonly decision: "authorize" | "hold"
	readonly holds: readonly string[]
}
interface AuthorityBlock {
	readonly scenario: string
	readonly rows: HoldRow[]
}
const SCENARIO_HOLDS = "SCN_C09_ELM_HOLD_REASONS"
const SCENARIO_NO_HOLD = "SCN_C09_NO_HOLD_POSITIVE"
const SCENARIO_RETIREMENT = "SCN_C09_PROMPT_RETIREMENT"
const HOLDS_STEPS = ["s0", "s1", "s2", "s3", "s4", "s5"] as const
const NO_HOLD_STEPS = ["s0", "s1", "s2", "s3", "s4"] as const
const RETIREMENT_STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6"] as const
const ALL_STEPS: Readonly<Record<string, readonly string[]>> = {
	[SCENARIO_HOLDS]: HOLDS_STEPS,
	[SCENARIO_NO_HOLD]: NO_HOLD_STEPS,
	[SCENARIO_RETIREMENT]: RETIREMENT_STEPS,
}
const SESSIONS: Readonly<Record<string, string>> = {
	[SCENARIO_HOLDS]: "sess-toca-c4-c09-a",
	[SCENARIO_NO_HOLD]: "sess-toca-c4-c09-b",
	[SCENARIO_RETIREMENT]: "sess-toca-c4-c09-c",
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")

function canonicalRow(r: HoldRow): string {
	const holds = r.holds.length > 0 ? `${r.holds.join(",")},` : ""
	return `${r.step}|decision=${r.decision}|holds=${holds}`
}

function canonicalHolds(names: readonly string[]): string[] {
	const unknown = names.filter((n) => !(HOLD_NAME_ORDER as readonly string[]).includes(n))
	if (unknown.length > 0) throw new Error(`UNMAPPED_ELM_HOLD_REASON: ${unknown.join(",")}`)
	return [...names].sort(
		(a, b) => (HOLD_NAME_ORDER as readonly string[]).indexOf(a) - (HOLD_NAME_ORDER as readonly string[]).indexOf(b),
	)
}

function modelDriverSource(): string {
	const admit = `Admit(${OWNER_TOKEN})`
	const job = `RegisterObligation(${JOB_A_TOKEN}, 5), BackgroundJobStarted(${OWNER_TOKEN})`
	const a1 = `[${admit}]`
	const a2 = `[${admit}, ${job}]`
	const a3 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN})]`
	const a4 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN}), RunEnd(1, ${OWNER_TOKEN})]`
	const a5 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN}), RunEnd(1, ${OWNER_TOKEN}), RecordReceipt(${JOB_A_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_A_TOKEN}, ${JOB_A_TOKEN}), BackgroundJobEnded(${OWNER_TOKEN})]`
	const b3 = `[${admit}, ${job}, RunEnd(1, ${OWNER_TOKEN})]`
	const b4 = `[${admit}, ${job}, RunEnd(1, ${OWNER_TOKEN}), RecordReceipt(${JOB_A_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_A_TOKEN}, ${JOB_A_TOKEN}), BackgroundJobEnded(${OWNER_TOKEN})]`
	// ACT-CLINEMM-VTK-TOCA-01-C5 W2-resume A2 (prompt retirement): the model
	// side of the REAL queue-retirement producer. PromptConsumed(1) is the
	// model's retirement event (pendingPrompt := false).
	const c1 = `[${admit}]`
	const c2 = `[${admit}, ${job}]`
	const c3 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN})]`
	const c4 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN}), PromptConsumed(${OWNER_TOKEN})]`
	const c5 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN}), PromptConsumed(${OWNER_TOKEN}), RunEnd(1, ${OWNER_TOKEN})]`
	const c6 = `[${admit}, ${job}, PromptEnqueued(${OWNER_TOKEN}), PromptConsumed(${OWNER_TOKEN}), RunEnd(1, ${OWNER_TOKEN}), RecordReceipt(${JOB_A_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_A_TOKEN}, ${JOB_A_TOKEN}), BackgroundJobEnded(${OWNER_TOKEN})]`
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  var hs := HoldReasons(st);`,
		`  var s := "";`,
		`  if ActiveRun in hs { s := s + "active_run,"; }`,
		`  if PendingPrompt in hs { s := s + "pending_prompt,"; }`,
		`  if ScheduledContinuation in hs { s := s + "scheduled_continuation,"; }`,
		`  if TerminalObservation in hs { s := s + "unconsumed_terminal_observation,"; }`,
		`  if BackgroundJob in hs { s := s + "running_background_job,"; }`,
		`  var dec := if CompletionAuthorized(st) then "authorize" else "hold";`,
		`  print sc, "|", id, "|decision=", dec, "|holds=", s, "\\n";`,
		`}`,
		`method Main() {`,
		`  G("${SCENARIO_HOLDS}", "s0", Init());`,
		`  G("${SCENARIO_HOLDS}", "s1", Run(Init(), ${a1}));`,
		`  G("${SCENARIO_HOLDS}", "s2", Run(Init(), ${a2}));`,
		`  G("${SCENARIO_HOLDS}", "s3", Run(Init(), ${a3}));`,
		`  G("${SCENARIO_HOLDS}", "s4", Run(Init(), ${a4}));`,
		`  G("${SCENARIO_HOLDS}", "s5", Run(Init(), ${a5}));`,
		`  G("${SCENARIO_NO_HOLD}", "s0", Init());`,
		`  G("${SCENARIO_NO_HOLD}", "s1", Run(Init(), ${a1}));`,
		`  G("${SCENARIO_NO_HOLD}", "s2", Run(Init(), ${a2}));`,
		`  G("${SCENARIO_NO_HOLD}", "s3", Run(Init(), ${b3}));`,
		`  G("${SCENARIO_NO_HOLD}", "s4", Run(Init(), ${b4}));`,
		`  G("${SCENARIO_RETIREMENT}", "s0", Init());`,
		`  G("${SCENARIO_RETIREMENT}", "s1", Run(Init(), ${c1}));`,
		`  G("${SCENARIO_RETIREMENT}", "s2", Run(Init(), ${c2}));`,
		`  G("${SCENARIO_RETIREMENT}", "s3", Run(Init(), ${c3}));`,
		`  G("${SCENARIO_RETIREMENT}", "s4", Run(Init(), ${c4}));`,
		`  G("${SCENARIO_RETIREMENT}", "s5", Run(Init(), ${c5}));`,
		`  G("${SCENARIO_RETIREMENT}", "s6", Run(Init(), ${c6}));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelBlocks: AuthorityBlock[] | null = null

function runModelDriver(): AuthorityBlock[] {
	if (cachedModelBlocks !== null) return cachedModelBlocks
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c09-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c09-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c09-driver.dfy", "-o", "tocac4c09"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c09.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed rows are REJECTED, never dropped.
		const blocks: Record<string, HoldRow[]> = {}
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 4) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, decisionPart, holdsPart] = parts as [string, string, string, string]
			const steps = ALL_STEPS[scenario]
			if (steps === undefined) throw new Error(`model row has unknown scenario: ${line}`)
			const d = /^decision=(authorize|hold)$/.exec(decisionPart)
			if (!d) throw new Error(`model row decision malformed: ${line}`)
			const h = /^holds=(.*)$/.exec(holdsPart)
			if (!h) throw new Error(`model row holds malformed: ${line}`)
			const rawHolds = h[1] === "" ? [] : h[1]!.replace(/,$/, "").split(",")
			const blockRows = (blocks[scenario] ??= [])
			const expectedStep = steps[blockRows.length]
			if (step !== expectedStep) throw new Error(`model row step out of declared order: ${line}`)
			blockRows.push({ step, decision: d[1] as HoldRow["decision"], holds: canonicalHolds(rawHolds) })
		}
		const result: AuthorityBlock[] = []
		for (const scenario of [SCENARIO_HOLDS, SCENARIO_NO_HOLD, SCENARIO_RETIREMENT]) {
			const rows = blocks[scenario]
			const steps = ALL_STEPS[scenario]!
			if (rows === undefined) throw new Error(`model driver produced no rows for ${scenario}`)
			if (rows.length !== steps.length) {
				throw new Error(`model driver produced ${rows.length} rows for ${scenario}, expected ${steps.length}`)
			}
			result.push({ scenario, rows })
		}
		cachedModelBlocks = result
		return cachedModelBlocks
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

async function emitAuthorityRecord(sessionId: string, record: Record<string, unknown>): Promise<void> {
	enqueueElmAuthorityRecord(record)
	await flushElmAuthorityForSession(sessionId)
}

/** Project the ACTUAL production Elm decision (kind + holdReasons) into a row. */
function actualHoldRow(sessionId: string, step: string): HoldRow {
	const decision = getElmAuthorityCompletionDecision(sessionId)
	if (decision.kind === "failure") {
		throw new Error(
			`UNEXPECTED_ELM_DECISION_FAILURE at ${sessionId}/${step}: ${String((decision as { reason?: string }).reason)}`,
		)
	}
	return {
		step,
		decision: decision.kind === "authorize" ? "authorize" : "hold",
		holds: decision.kind === "hold" ? canonicalHolds(decision.holdReasons) : [],
	}
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C09 — actual Elm hold reasons paired witness", () => {
	beforeEach(() => {
		resetElmAuthorityForTests()
		setElmAuthorityProvider(REAL_COMPLETION_KERNEL_PATH)
		expect(isElmAuthorityAvailable()).toBe(true)
	})

	afterEach(() => {
		resetElmAuthorityForTests()
		setContinuationCardinalityAuthorityCaptureEnabled(false)
	})

	it("SCN_C09_ELM_HOLD_REASONS — simultaneous jobs/prompts: actual Elm holdReasons match model HoldReasons", async () => {
		const model = runModelDriver()[0]!
		const sessionId = SESSIONS[SCENARIO_HOLDS]!
		const rows: HoldRow[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string): void => {
			rows.push(actualHoldRow(sessionId, step))
			evidence.push({ step, evidence: "INDEPENDENT_POSITIVE" })
		}

		await emitAuthorityRecord(sessionId, { stage: "task_started", sessionId, taskId: TASK_ID })
		expect(actualHoldRow(sessionId, "s0").decision).toBe("authorize")
		push("s0")

		await emitAuthorityRecord(sessionId, {
			stage: "run_turn_started",
			sessionId,
			runId: "run-toca-c4-c09-a1",
			origin: "explicit_user",
		})
		expect(actualHoldRow(sessionId, "s1").holds).toEqual(["active_run"])
		push("s1")

		await emitAuthorityRecord(sessionId, {
			stage: "terminal_committed",
			sessionId,
			jobId: "job-toca-c4-c09-a10",
			ownerId: "owner-toca-c4-c09-a",
			terminalKind: "owned",
		})
		expect(actualHoldRow(sessionId, "s2").holds).toEqual([
			"active_run",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s2")

		await emitAuthorityRecord(sessionId, {
			stage: "pending_prompt_enqueued",
			sessionId,
			promptId: "prompt-toca-c4-c09-a1",
			origin: "explicit_user",
		})
		expect(actualHoldRow(sessionId, "s3").holds).toEqual([
			"active_run",
			"pending_prompt",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s3")

		await emitAuthorityRecord(sessionId, {
			stage: "agent_turn_done",
			sessionId,
			runId: "run-toca-c4-c09-a1",
		})
		expect(actualHoldRow(sessionId, "s4").holds).toEqual([
			"pending_prompt",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s4")

		await emitAuthorityRecord(sessionId, {
			stage: "notify_consume_enter",
			sessionId,
			jobId: "job-toca-c4-c09-a10",
		})
		expect(actualHoldRow(sessionId, "s5").holds).toEqual(["pending_prompt"])
		push("s5")

		expect(rows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C09_RESULT ${JSON.stringify({
				scenario: SCENARIO_HOLDS,
				model: model.rows.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)

	it("SCN_C09_NO_HOLD_POSITIVE — holds cleared: actual Elm authorize matches model CompletionAuthorized", async () => {
		const model = runModelDriver()[1]!
		const sessionId = SESSIONS[SCENARIO_NO_HOLD]!
		const rows: HoldRow[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string): void => {
			const r = actualHoldRow(sessionId, step)
			rows.push(r)
			evidence.push({ step, evidence: `decision=${r.decision};holds=${r.holds.join(",")}` })
		}

		await emitAuthorityRecord(sessionId, { stage: "task_started", sessionId, taskId: TASK_ID })
		expect(actualHoldRow(sessionId, "s0").decision).toBe("authorize")
		push("s0")

		await emitAuthorityRecord(sessionId, {
			stage: "run_turn_started",
			sessionId,
			runId: "run-toca-c4-c09-b1",
			origin: "explicit_user",
		})
		expect(actualHoldRow(sessionId, "s1").holds).toEqual(["active_run"])
		push("s1")

		await emitAuthorityRecord(sessionId, {
			stage: "terminal_committed",
			sessionId,
			jobId: "job-toca-c4-c09-b10",
			ownerId: "owner-toca-c4-c09-b",
			terminalKind: "owned",
		})
		expect(actualHoldRow(sessionId, "s2").holds).toEqual([
			"active_run",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s2")

		await emitAuthorityRecord(sessionId, { stage: "agent_turn_done", sessionId, runId: "run-toca-c4-c09-b1" })
		expect(actualHoldRow(sessionId, "s3").holds).toEqual(["unconsumed_terminal_observation", "running_background_job"])
		push("s3")

		await emitAuthorityRecord(sessionId, {
			stage: "notify_consume_enter",
			sessionId,
			jobId: "job-toca-c4-c09-b10",
		})
		expect(actualHoldRow(sessionId, "s4").decision).toBe("authorize")
		expect(actualHoldRow(sessionId, "s4").holds).toEqual([])
		push("s4")

		expect(rows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C09_RESULT ${JSON.stringify({
				scenario: SCENARIO_NO_HOLD,
				model: model.rows.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)

	it("SCN_C09_PROMPT_RETIREMENT — real queue retirement producer clears pending_prompt (model == prod)", async () => {
		const model = runModelDriver()[2]!
		const sessionId = SESSIONS[SCENARIO_RETIREMENT]!
		const rows: HoldRow[] = []
		const evidence: Array<{ step: string; evidence: string }> = []
		const push = (step: string, note: string): void => {
			const r = actualHoldRow(sessionId, step)
			rows.push(r)
			evidence.push({ step, evidence: `${note};decision=${r.decision};holds=${r.holds.join(",")}` })
		}

		await emitAuthorityRecord(sessionId, { stage: "task_started", sessionId, taskId: TASK_ID })
		expect(actualHoldRow(sessionId, "s0").decision).toBe("authorize")
		push("s0", "producer=task_started")

		await emitAuthorityRecord(sessionId, {
			stage: "run_turn_started",
			sessionId,
			runId: "run-toca-c4-c09-c1",
			origin: "explicit_user",
		})
		expect(actualHoldRow(sessionId, "s1").holds).toEqual(["active_run"])
		push("s1", "producer=run_turn_started")

		await emitAuthorityRecord(sessionId, {
			stage: "terminal_committed",
			sessionId,
			jobId: "job-toca-c4-c09-c10",
			ownerId: "owner-toca-c4-c09-c",
			terminalKind: "owned",
		})
		expect(actualHoldRow(sessionId, "s2").holds).toEqual([
			"active_run",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s2", "producer=terminal_committed")

		// THE REAL REACHABLE RETIREMENT PRODUCER (no synthetic record):
		//   PendingPromptsController.enqueue -> production capture onEnqueue
		//   PendingPromptsController.delete  -> production capture onRetire
		//   -> captureContinuationCardinalityAuthorityRecord(pending_prompt_removed)
		//   -> enqueueElmAuthorityRecord -> REAL compiled Elm authority kernel.
		// The production capture gate is OFF by default (the dogfood diagnostic
		// profile flips it at extension activation); enable it here exactly as
		// that profile does so the capture callbacks are live.
		setContinuationCardinalityAuthorityCaptureEnabled(true)
		const capture = createProductionPendingPromptCapture()
		const queue = {
			sessionId,
			pendingPrompts: [] as unknown[],
			aborting: false,
			drainingPendingPrompts: false,
			replayingQueuedPrompt: false,
			status: "running",
			agent: { canStartRun: () => false, notifyPendingUserMessage: () => {} },
		}
		const controller = new PendingPromptsController({
			getSession: (id: string) => (id === sessionId ? (queue as never) : undefined),
			emit: () => {},
			send: () => Promise.resolve({ finishReason: "stop" }),
			onEnqueue: capture.onEnqueue,
			onBeforeDrain: capture.onBeforeDrain,
			onBeforeDispatch: capture.onBeforeDispatch,
			onRetire: capture.onRetire,
		} as never)

		controller.enqueue(sessionId, { prompt: "queued prompt to retire", delivery: "queue" })
		const queued = controller.list(sessionId)
		expect(queued).toHaveLength(1)
		const promptId = queued[0]!.id
		await flushElmAuthorityForSession(sessionId)
		expect(actualHoldRow(sessionId, "s3").holds).toEqual([
			"active_run",
			"pending_prompt",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s3", `producer=pending_prompt_enqueued;promptId=${promptId}`)

		const deleted = controller.delete({ sessionId, promptId })
		expect(deleted.removed).toBe(true)
		await flushElmAuthorityForSession(sessionId)
		expect(actualHoldRow(sessionId, "s4").holds).toEqual([
			"active_run",
			"unconsumed_terminal_observation",
			"running_background_job",
		])
		push("s4", `producer=pending_prompt_removed;promptId=${promptId}`)

		await emitAuthorityRecord(sessionId, { stage: "agent_turn_done", sessionId, runId: "run-toca-c4-c09-c1" })
		expect(actualHoldRow(sessionId, "s5").holds).toEqual(["unconsumed_terminal_observation", "running_background_job"])
		push("s5", "producer=agent_turn_done")

		await emitAuthorityRecord(sessionId, {
			stage: "notify_consume_enter",
			sessionId,
			jobId: "job-toca-c4-c09-c10",
		})
		expect(actualHoldRow(sessionId, "s6").decision).toBe("authorize")
		expect(actualHoldRow(sessionId, "s6").holds).toEqual([])
		push("s6", "producer=notify_consume_enter")

		expect(rows.map(canonicalRow)).toEqual(model.rows.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C09_RESULT ${JSON.stringify({
				scenario: SCENARIO_RETIREMENT,
				model: model.rows.map(canonicalRow),
				prod: rows.map(canonicalRow),
				prodEvidence: evidence,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)
})
