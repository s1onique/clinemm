/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C12 NO AUTONOMOUS EVIDENCE RESTORATION PRODUCER:
 * TRUTHFUL UNAVAILABLE / NON-SETTLEMENT UNLESS A REAL CORRELATED PRODUCER IS
 * ESTABLISHED.
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted inputs — NOT live): the D08
 *     `BackgroundNotifyCoordinator` observation/evidence paths: the obligation
 *     registered without terminal backing (`recordNonNotifyTerminalObservation`),
 *     the observation attempt `consumeTerminalReceipt` (which answers truthfully
 *     `not_present` when no terminal fact exists), the REAL correlated producer
 *     `recordTerminalReceiptFromLifecycle` (`command_job_terminal_committed`),
 *     and the real diagnostics `diagnosticTerminalReceiptCount`,
 *     `diagnosticCapacityDroppedReceiptCount`,
 *     `diagnosticTerminalDispositionCount`, `observationCapacityProgressRevision`.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Admit(1)                    <-> the owner scope (SESSION_ID, TASK_ID) and the
 *                                   coordinator's `resolveActiveOwner`.
 *   RegisterObligation(10,5)    <-> `recordNonNotifyTerminalObservation` for a
 *                                   job with NO terminal fact (no backing).
 *   Observe(1,10,10) [no backing]
 *                               <-> `consumeTerminalReceipt` -> `not_present`:
 *                                   production does NOT fabricate a receipt and
 *                                   does NOT settle; the obligation stays held
 *                                   and the capacity progress revision does NOT
 *                                   advance. Model: Observe is blocked (no
 *                                   receipt backing).
 *   RegisterObligation(11,6) +  <-> `recordNonNotifyTerminalObservation` +
 *   RecordReceipt(11)               `recordTerminalReceiptFromLifecycle`
 *                                   (`command_job_terminal_committed`) — the
 *                                   REAL correlated producer.
 *   Observe(1,11,11)            <-> `consumeTerminalReceipt` -> `resolved`.
 *   RecordReceipt(10)           <-> the SAME real correlated producer for the
 *                                   previously unbacked job 10.
 *   Observe(1,10,10)            <-> `consumeTerminalReceipt` -> `resolved`.
 *
 * DECLARED ROW:
 *   `step|held=<n>|receipts=<n>|secondary=<n>|disp=<n>|sett=<n>` where
 *   held      = model `|held|` / production `unconsumedTerminalCountForOwner`;
 *   receipts  = model `|receipts|` / production `diagnosticTerminalReceiptCount`;
 *   secondary = model `|secondary|` / production
 *               `diagnosticCapacityDroppedReceiptCount`;
 *   disp      = model `|dispositions|` / production
 *               `diagnosticTerminalDispositionCount`;
 *   sett      = model `settlements` / production count of `consumeTerminalReceipt`
 *               results of kind `resolved`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "@/sdk/background-notify-coordinator"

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
const SCENARIO_RESTORATION = "SCN_C12_NO_AUTONOMOUS_RESTORATION"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"] as const

interface RestorationRow {
	readonly step: string
	readonly held: number
	readonly receipts: number
	readonly secondary: number
	readonly disp: number
	readonly sett: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: RestorationRow): string =>
	`${r.step}|held=${r.held}|receipts=${r.receipts}|secondary=${r.secondary}|disp=${r.disp}|sett=${r.sett}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|held=", |st.held|, "|receipts=", |st.receipts|, "|secondary=", |st.secondary|, "|disp=", |st.dispositions.Keys|, "|sett=", st.settlements, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1)];`,
		`  var e2 := e1 + [RegisterObligation(10, 5)];`,
		`  var e3 := e2 + [Observe(1, 10, 10)];`,
		`  var e4 := e3 + [Observe(1, 10, 10)];`,
		`  var e5 := e4 + [RegisterObligation(11, 6), RecordReceipt(11)];`,
		`  var e6 := e5 + [Observe(1, 11, 11)];`,
		`  var e7 := e6 + [RecordReceipt(10)];`,
		`  var e8 := e7 + [Observe(1, 10, 10)];`,
		`  G("${SCENARIO_RESTORATION}", "s0", Init());`,
		`  G("${SCENARIO_RESTORATION}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO_RESTORATION}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO_RESTORATION}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO_RESTORATION}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO_RESTORATION}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO_RESTORATION}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO_RESTORATION}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO_RESTORATION}", "s8", Run(Init(), e8));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: RestorationRow[] | null = null

function runModelDriver(): RestorationRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c12-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c12-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c12-driver.dfy", "-o", "tocac4c12"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c12.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: RestorationRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 7) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, heldPart, recPart, secPart, dispPart, settPart] = parts as [
				string,
				string,
				string,
				string,
				string,
				string,
				string,
			]
			if (scenario !== SCENARIO_RESTORATION) throw new Error(`model row has unknown scenario: ${line}`)
			const h = /^held=(\d+)$/.exec(heldPart)
			const r = /^receipts=(\d+)$/.exec(recPart)
			const s = /^secondary=(\d+)$/.exec(secPart)
			const d = /^disp=(\d+)$/.exec(dispPart)
			const st = /^sett=(\d+)$/.exec(settPart)
			if (!h || !r || !s || !d || !st) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({
				step,
				held: Number(h[1]),
				receipts: Number(r[1]),
				secondary: Number(s[1]),
				disp: Number(d[1]),
				sett: Number(st[1]),
			})
		}
		if (rows.length !== STEPS.length) {
			throw new Error(`model driver produced ${rows.length} rows, expected ${STEPS.length}`)
		}
		cachedModelRows = rows
		return rows
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

const SESSION_ID = "sess-toca-c4-c12-owner"
const TASK_ID = "task-toca-c4-c12"
const OWNER = { sessionId: SESSION_ID, taskId: TASK_ID }
const JOB_10 = "cmd_toca_c4_c12_j10"
const JOB_11 = "cmd_toca_c4_c12_j11"

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C12 — no autonomous evidence restoration producer", () => {
	it("SCN_C12_NO_AUTONOMOUS_RESTORATION — unbacked obligation never settles autonomously; only the real correlated producer enables settlement", () => {
		const model = runModelDriver()
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => OWNER,
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			recordNotifyDecision: () => {},
			now: () => Date.now(),
		})
		let settlements = 0
		const rows: RestorationRow[] = []
		const outcomes: Array<{ step: string; outcome: string }> = []
		let lastOutcome = "init"
		const push = (step: string): void => {
			rows.push({
				step,
				held: notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
				receipts: notify.diagnosticTerminalReceiptCount(),
				secondary: notify.diagnosticCapacityDroppedReceiptCount(),
				disp: notify.diagnosticTerminalDispositionCount(),
				sett: settlements,
			})
			outcomes.push({ step, outcome: lastOutcome })
		}
		const recordSettlement = (kind: string): void => {
			if (kind === "resolved") settlements += 1
		}

		// s0 — Init: nothing held, no receipt, no disposition.
		lastOutcome = `receipts=${notify.diagnosticTerminalReceiptCount()};dispositions=${notify.diagnosticTerminalDispositionCount()}`
		push("s0")

		// s1 — Admit(1): owner scope established.
		lastOutcome = `admit=1`
		push("s1")

		// s2 — RegisterObligation(10,5): obligation registered with NO terminal fact.
		lastOutcome = `obligation=${notify.recordNonNotifyTerminalObservation({ jobId: JOB_10, sessionId: SESSION_ID, taskId: TASK_ID }).kind}`
		push("s2")

		// s3 — Observe(1,10,10) with NO backing: truthful `not_present`; the obligation
		// stays held, no receipt is fabricated, NO settlement.
		{
			const revisionBefore = notify.observationCapacityProgressRevision
			const attempt = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(attempt.kind).toBe("not_present")
			recordSettlement(attempt.kind)
			expect(notify.observationCapacityProgressRevision).toBe(revisionBefore)
			lastOutcome = `consume=${attempt.kind};revision_unchanged=${notify.observationCapacityProgressRevision === revisionBefore}`
		}
		push("s3")

		// s4 — a REPEATED observation attempt is equally truthful: still no receipt
		// fabricated, no settlement, no progress revision advance.
		{
			const revisionBefore = notify.observationCapacityProgressRevision
			const attempt = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(attempt.kind).toBe("not_present")
			recordSettlement(attempt.kind)
			expect(notify.observationCapacityProgressRevision).toBe(revisionBefore)
			lastOutcome = `consume=${attempt.kind};revision_unchanged=${notify.observationCapacityProgressRevision === revisionBefore}`
		}
		push("s4")

		// s5 — job 11: obligation + REAL correlated producer (terminal_committed).
		expect(notify.recordNonNotifyTerminalObservation({ jobId: JOB_11, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
			"recorded",
		)
		lastOutcome = `producer=${
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_terminal_committed",
				jobId: JOB_11,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			}).kind
		}`
		push("s5")

		// s6 — Observe(1,11,11): the backed obligation settles (one settlement).
		{
			const attempt = notify.consumeTerminalReceipt({ jobId: JOB_11, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(attempt.kind).toBe("resolved")
			recordSettlement(attempt.kind)
			lastOutcome = `consume=${attempt.kind}`
		}
		push("s6")

		// s7 — the REAL correlated producer for the previously unbacked job 10.
		lastOutcome = `producer=${
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_terminal_committed",
				jobId: JOB_10,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			}).kind
		}`
		push("s7")

		// s8 — Observe(1,10,10): now backed by the real producer, job 10 settles.
		{
			const attempt = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(attempt.kind).toBe("resolved")
			recordSettlement(attempt.kind)
			lastOutcome = `consume=${attempt.kind}`
		}
		push("s8")
		expect(settlements).toBe(2)

		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C12_RESULT ${JSON.stringify({
				scenario: SCENARIO_RESTORATION,
				model: model.map(canonicalRow),
				prod: rows.map(canonicalRow),
				outcomes,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	})
})
