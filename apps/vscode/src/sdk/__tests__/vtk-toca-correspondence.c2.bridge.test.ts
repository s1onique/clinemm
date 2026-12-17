/**
 * ACT-CLINEMM-VTK-TOCA-01-C2 — W0/W1 FIRST PAIRED ACTUAL-PRODUCTION/MODEL TRACE.
 *
 * ONE ordered stimulus trace is executed twice, independently:
 *   - FORMAL_MODEL_VERIFIED: the compiled corrected Dafny model
 *     (vtk_toca.terminal-authority.dfy, sha
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) is
 *     compiled with `dafny build --target:js` from a GENERATED driver that
 *     `include`s the byte-conserved model and prints a canonical semantic row
 *     after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted transport): the real production seam
 *     (`BackgroundNotifyCoordinator` with its DEFAULT Elm consume authority,
 *     `recordTerminalReceiptFromLifecycle`, the production `command_status`
 *     factory with `deferCanonicalObservationSettlement: true`, and the real
 *     `commitDeferredCanonicalObservations` committed-handoff) is driven with
 *     the SAME ordered stimulus; each step's observation is projected into the
 *     SAME canonical semantic row vocabulary.
 *
 * The expected rows are NEVER derived from observed production output: the
 * model side is computed independently by the compiled model. Identity tokens
 * are a stable, injective per-trace mapping (jobId -> nat, owner -> nat).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (scripted transport — NOT live).
 */
import { spawnSync } from "node:child_process"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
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
const NODE_MODULES = join(REPO, "tools/formal-verification/node_modules")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const RUN_ENV: NodeJS.ProcessEnv = {
	...process.env,
	NODE_PATH: process.env.NODE_PATH ? `${NODE_MODULES}:${process.env.NODE_PATH}` : NODE_MODULES,
}

const SESSION_ID = "sess-toca-c2-bridge"
const TASK_ID = "task-toca-c2-bridge"
const JOB_ID = "cmd_toca_c2_bridge_job"

/** Injective per-trace identity token mapping: production id -> model nat. */
const OWNER_TOKEN = 1
const JOB_TOKEN = 10
const JOB_PGID = 5

/** Canonical, ordered semantic row vocabulary shared by both executables. */
interface SemanticRow {
	step: string
	held: number[]
	settlements: number
}

function normalizeHeld(rowText: string): SemanticRow {
	const step = rowText.slice(0, rowText.indexOf("|"))
	const heldRaw = /\|held=\{([^}]*)\}/.exec(rowText)?.[1] ?? ""
	const held = heldRaw
		.split(",")
		.map((s) => s.trim())
		.filter((s) => s.length > 0)
		.map((s) => Number(s))
		.sort((a, b) => a - b)
	const settlements = Number(/\|settlements=(\d+)/.exec(rowText)?.[1] ?? "NaN")
	return { step, held, settlements }
}

function canonicalRow(r: SemanticRow): string {
	return `${r.step}|held=${r.held.join(",")}|settlements=${r.settlements}`
}

const TRACE_STEPS = ["s0", "s1", "s2", "s3"] as const

/**
 * Generate the model driver that includes the UNCHANGED model and applies the
 * SAME ordered stimulus trace (cumulatively), printing a canonical row after
 * each step. Expected rows come from HERE (independent model execution).
 */
function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method Row(id: string, st: State) {`,
		`  print id, "|held=", st.held, "|settlements=", st.settlements, "\\n";`,
		`}`,
		`method Main() {`,
		`  Row("s0", Run(Init(), [Admit(${OWNER_TOKEN})]));`,
		`  Row("s1", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, ${JOB_PGID})]));`,
		`  Row("s2", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, ${JOB_PGID}), RecordReceipt(${JOB_TOKEN})]));`,
		`  Row("s3", Run(Init(), [Admit(${OWNER_TOKEN}), RegisterObligation(${JOB_TOKEN}, ${JOB_PGID}), RecordReceipt(${JOB_TOKEN}), Observe(${OWNER_TOKEN}, ${JOB_TOKEN}, ${JOB_TOKEN})]));`,
		`}`,
		``,
	].join("\n")
}

function runModelDriver(): Map<string, SemanticRow> {
	const work = mkdtempSync(join(tmpdir(), "toca-bridge-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		// Assert the byte-conserved model identity the trace runs against.
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-bridge-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-bridge-driver.dfy", "-o", "tocabridge"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocabridge.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		const rows = new Map<string, SemanticRow>()
		for (const line of (exec.stdout ?? "").split(/\r?\n/)) {
			const t = line.trim()
			if (!t.startsWith("s")) continue
			const r = normalizeHeld(t)
			rows.set(r.step, r)
		}
		return rows
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

describe("ACT-CLINEMM-VTK-TOCA-01-C2 W0 — paired actual-production/model trace (receipt discharge)", () => {
	let workdir = ""
	let manager: CommandJobManager
	let notify: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "toca-c2-bridge-prod-"))
		manager = new CommandJobManager({ maxTerminalJobs: 2 })
		// DEFAULT Elm consume authority (no consumeTerminalAuthority override).
		notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			recordNotifyDecision: () => {},
			now: () => Date.now(),
		})
	})

	afterEach(async () => {
		try {
			notify.dispose()
		} catch {
			// best effort
		}
		try {
			await manager.dispose()
		} catch {
			// best effort
		}
		rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	function heldTokens(): number[] {
		// Real production held-obligation projection, mapped to model tokens.
		const ids = notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
		return ids.map((id) => (id === JOB_ID ? JOB_TOKEN : -1)).sort((a, b) => a - b)
	}

	it("same ordered trace produces identical canonical semantic rows (model vs production seam)", async () => {
		// ---- INDEPENDENT MODEL EXECUTION -----------------------------------
		const modelRows = runModelDriver()
		expect(modelRows.size).toBe(TRACE_STEPS.length)

		// ---- REAL PRODUCTION EXECUTION -------------------------------------
		// The model's `settlements` semantics == |observed| (identities that
		// positively LEFT the held set). We project the production observation
		// from the held-obligation boundary: a token seen held at an earlier
		// step and ABSENT now is an observed (settled) identity. This is
		// independent of WHICH production path performs the settlement (the
		// receipt-backed observation-time path `consumeTerminalReceipt`, or the
		// deferred committed handoff) — the settlement boundary is the same.
		const heldSeen = new Set<number>()
		const observed = new Set<number>()
		const prodRows: SemanticRow[] = []
		const externalResultClass: Array<{ step: string; resultClass: string }> = []
		const project = (step: string): SemanticRow => {
			const held = heldTokens()
			for (const t of held) heldSeen.add(t)
			for (const t of heldSeen) if (!held.includes(t)) observed.add(t)
			const row: SemanticRow = { step, held, settlements: observed.size }
			prodRows.push(row)
			return row
		}
		// s0 — owner established (Admit(1)); no held obligation yet.
		project("s0")
		// s1 — RegisterObligation(10,5): non-notify terminal observation.
		const reg = notify.recordNonNotifyTerminalObservation({
			jobId: JOB_ID,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(reg.kind).toBe("recorded")
		project("s1")
		// s2 — RecordReceipt(10): terminal lifecycle committed fact.
		const receipt = recordTerminalReceiptFromLifecycle(notify, {
			event: "command_job_terminal_committed",
			jobId: JOB_ID,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		expect(receipt.kind).toBe("recorded")
		project("s2")
		// s3 — Observe(1,10,10): production observation + committed handoff.
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: notify,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const toolCallId = "toca-c2-bridge-inv"
		const output = (await (tool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId: JOB_ID, waitMs: 0 },
			{ toolCallId },
		)) as Array<Record<string, unknown>>
		const toolRecord = (output[0] ?? {}) as Record<string, unknown>
		externalResultClass.push({
			step: "s3",
			resultClass: String(toolRecord.observation ?? (toolRecord.ok === true ? "ok" : "error")),
		})
		// The committed handoff (deferred canonical settlement) is invoked; on
		// the receipt-backed path settlement already occurred at observation
		// time, so the returned count is a PATH-dependent quantity, not the
		// settlement semantic.
		const deferred = notify.commitDeferredCanonicalObservations({
			toolCallId,
			toolName: "command_status",
			isError: false,
			output,
		})
		const heldAfterS3 = heldTokens()
		project("s3")

		// ---- EXACT ORDERED SEMANTIC ROW COMPARISON -------------------------
		const modelCanon = TRACE_STEPS.map((s) => canonicalRow(modelRows.get(s)!))
		const prodCanon = prodRows.map(canonicalRow)
		expect(prodCanon).toEqual(modelCanon)

		// Observed production settlement boundary: the identity LEFT held.
		expect(heldAfterS3).toEqual([])
		expect(observed.has(JOB_TOKEN)).toBe(true)
		console.log(`TOCA_C2_BRIDGE_MODEL ${JSON.stringify(modelCanon)}`)
		console.log(`TOCA_C2_BRIDGE_PROD ${JSON.stringify(prodCanon)}`)
		console.log(
			`TOCA_C2_BRIDGE_RESULT ${JSON.stringify({ resultClass: externalResultClass, deferredSettlementReturn: deferred })}`,
		)
	}, 120_000)
})
