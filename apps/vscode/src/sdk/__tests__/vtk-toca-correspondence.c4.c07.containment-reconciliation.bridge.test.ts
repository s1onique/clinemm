/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C07 CONTAINMENT RECONCILIATION WITH ORIGINAL
 * OWNER / PGID; STALE AND FOREIGN EVIDENCE REJECTED; OBSERVATION DEBT
 * CONSERVED; LATER LEGITIMATE DISCHARGE.
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted inputs — NOT live): the D08
 *     `BackgroundNotifyCoordinator` containment authority
 *     (`resolveContainmentRequirement`, reached through the production
 *     lifecycle entry `recordTerminalReceiptFromLifecycle` for
 *     `command_job_containment_failed` and `command_job_containment_reconciled`),
 *     its real `unconsumedTerminalCountForOwner` held-set predicate and the real
 *     `consumeTerminalReceipt` observation path are driven through the SAME
 *     ordered microsteps.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Init()                          <-> a fresh coordinator (no obligation, no
 *                                       disposition, no receipt).
 *   Admit(1)                        <-> the owner identity (SESSION_ID, TASK_ID)
 *                                       under which the obligation is registered
 *                                       and resolved (owner token 1).
 *   RegisterObligation(10,5)        <-> `recordNonNotifyTerminalObservation`
 *                                       for the job (owner-bound) — the
 *                                       outstanding observation obligation with
 *                                       original PGID 5.
 *   RecordReceipt(10)               <-> for this class production NEVER produces
 *                                       a compact receipt (`command_job_terminal
 *                                       _committed` is emitted only when the
 *                                       postcondition probe proved `gone`); the
 *                                       retained representation is the job-
 *                                       specific `containment_failed` disposition
 *                                       recorded by `recordTerminalReceiptFrom
 *                                       Lifecycle` (`command_job_containment
 *                                       _failed`, pgid 5), which is the SAME
 *                                       microstep that realizes
 *                                       ContainmentFail(10) (Requirement(1,5)).
 *   Reconcile(10,o,g)               <-> `recordTerminalReceiptFromLifecycle`
 *                                       (`command_job_containment_reconciled`,
 *                                       ownerSessionId token o, pgid g) whose
 *                                       returned `containmentResolution.kind`
 *                                       is the model verdict:
 *                                       o=2 -> owner_mismatch (foreign session),
 *                                       g=0 -> insufficient_evidence (evidence
 *                                       names no PGID), g=6 -> stale_evidence
 *                                       (PGID mismatch), (1,5) -> resolved.
 *                                       The model's `0` evidence PGID is the
 *                                       production ABSENT `pgid`.
 *   Observe(1,10,10) blocked        <-> `consumeTerminalReceipt` while the
 *                                       containment requirement is outstanding:
 *                                       returns the typed `observation_unavailable`
 *                                       ground and leaves the obligation HELD
 *                                       (observation debt conserved).
 *   Observe(1,10,10) settles        <-> after authoritative reconciliation the
 *                                       `gone` probe produces the terminal fact
 *                                       (`command_job_terminal_committed` ->
 *                                       compact receipt) and the same
 *                                       `consumeTerminalReceipt` resolves it:
 *                                       held released, ONE settlement.
 *
 * DECLARED ROW: `step|pending=<0|1>|held=<n>|settlements=<n>` where
 *   pending     = model `containmentReq` non-empty / production retained
 *                 `containment_failed` disposition for the job;
 *   held        = model `|held|` / production `unconsumedTerminalCountForOwner`
 *                 for the owner (the real held-set predicate);
 *   settlements = model `settlements` / production count of `consumeTerminal
 *                 Receipt` results of kind `resolved`.
 * DECLARED OWNER TOKEN: (SESSION_ID, TASK_ID) -> 1; a foreign session -> 2.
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
const SCENARIO_CONTAINMENT = "SCN_C07_CONTAINMENT_RECONCILIATION"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9"] as const

interface ContainmentRow {
	readonly step: string
	readonly pending: number
	readonly held: number
	readonly settlements: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: ContainmentRow): string => `${r.step}|pending=${r.pending}|held=${r.held}|settlements=${r.settlements}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  var pend: nat := if |st.containmentReq.Keys| == 0 then 0 else 1;`,
		`  print sc, "|", id, "|pending=", pend, "|held=", |st.held|, "|settlements=", st.settlements, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1), RegisterObligation(10, 5)];`,
		`  var e2 := e1 + [RecordReceipt(10), ContainmentFail(10)];`,
		`  var e3 := e2 + [Reconcile(10, 2, 5)];`,
		`  var e4 := e3 + [Reconcile(10, 1, 0)];`,
		`  var e5 := e4 + [Reconcile(10, 1, 6)];`,
		`  var e6 := e5 + [Observe(1, 10, 10)];`,
		`  var e7 := e6 + [Reconcile(10, 1, 5)];`,
		`  var e8 := e7 + [Observe(1, 10, 10)];`,
		`  var e9 := e8 + [Reconcile(10, 1, 5)];`,
		`  G("${SCENARIO_CONTAINMENT}", "s0", Init());`,
		`  G("${SCENARIO_CONTAINMENT}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO_CONTAINMENT}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO_CONTAINMENT}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO_CONTAINMENT}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO_CONTAINMENT}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO_CONTAINMENT}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO_CONTAINMENT}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO_CONTAINMENT}", "s8", Run(Init(), e8));`,
		`  G("${SCENARIO_CONTAINMENT}", "s9", Run(Init(), e9));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: ContainmentRow[] | null = null

function runModelDriver(): ContainmentRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c07-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c07-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c07-driver.dfy", "-o", "tocac4c07"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c07.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: ContainmentRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 5) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, pendingPart, heldPart, settlePart] = parts as [string, string, string, string, string]
			if (scenario !== SCENARIO_CONTAINMENT) throw new Error(`model row has unknown scenario: ${line}`)
			const p = /^pending=(\d+)$/.exec(pendingPart)
			const h = /^held=(\d+)$/.exec(heldPart)
			const s = /^settlements=(\d+)$/.exec(settlePart)
			if (!p || !h || !s) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({ step, pending: Number(p[1]), held: Number(h[1]), settlements: Number(s[1]) })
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

const SESSION_ID = "sess-toca-c4-c07-owner"
const TASK_ID = "task-toca-c4-c07"
const FOREIGN_SESSION_ID = "sess-toca-c4-c07-foreign"
const JOB_ID = "cmd_toca_c4_c07_contained"
const PGID = 5

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		recordNotifyDecision: () => {},
		now: () => Date.now(),
	})
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C07 — containment reconciliation", () => {
	it("SCN_C07_CONTAINMENT_RECONCILIATION — foreign/stale/insufficient rejected, debt conserved, legitimate discharge", () => {
		const model = runModelDriver()
		const notify = makeCoordinator()
		let settlements = 0

		const row = (step: string): ContainmentRow => ({
			step,
			pending: notify.terminalDispositionFor(JOB_ID)?.kind === "containment_failed" ? 1 : 0,
			held: notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID),
			settlements,
		})
		const rows: ContainmentRow[] = []
		const outcomes: Array<{ step: string; outcome: string }> = []
		let lastOutcome = "init"
		const push = (step: string): void => {
			rows.push(row(step))
			outcomes.push({ step, outcome: lastOutcome })
		}

		// s0 — Init(): no obligation, no disposition, no receipt.
		lastOutcome = `disposition=${notify.terminalDispositionFor(JOB_ID)?.kind ?? "none"}`
		push("s0")

		// s1 — Admit(1) + RegisterObligation(10,5): owner-bound observation obligation.
		lastOutcome = `obligation=${notify.recordNonNotifyTerminalObservation({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID }).kind}`
		expect(notify.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		push("s1")

		// s2 — RecordReceipt(10) + ContainmentFail(10): the retained, job-specific
		// containment_failed disposition carrying the ORIGINAL owned PGID.
		const failed = recordTerminalReceiptFromLifecycle(notify, {
			event: "command_job_containment_failed",
			jobId: JOB_ID,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			containmentFailed: "substrate_alive",
			pgid: PGID,
		})
		expect(failed.kind).toBe("ignored")
		const disposition = notify.terminalDispositionFor(JOB_ID)
		expect(disposition?.kind).toBe("containment_failed")
		expect(disposition?.sessionId).toBe(SESSION_ID)
		expect(disposition?.kind === "containment_failed" ? disposition.pgid : undefined).toBe(PGID)
		lastOutcome = `disposition=${disposition?.kind}`
		push("s2")

		// s3 — Reconcile(10, 2, 5): FOREIGN owner session cannot release.
		{
			const r = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_ID,
				ownerSessionId: FOREIGN_SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				pgid: PGID,
			})
			expect(r.kind).toBe("ignored")
			expect(r.kind === "ignored" ? r.containmentResolution?.kind : undefined).toBe("owner_mismatch")
			lastOutcome = `resolution=${r.kind === "ignored" ? r.containmentResolution?.kind : "n/a"}`
		}
		push("s3")

		// s4 — Reconcile(10, 1, 0): evidence naming NO pgid is not proof.
		{
			const r = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_ID,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
			})
			expect(r.kind === "ignored" ? r.containmentResolution?.kind : undefined).toBe("insufficient_evidence")
			lastOutcome = `resolution=${r.kind === "ignored" ? r.containmentResolution?.kind : "n/a"}`
		}
		push("s4")

		// s5 — Reconcile(10, 1, 6): STALE evidence (different PGID) rejected.
		{
			const r = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_ID,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				pgid: PGID + 1,
			})
			expect(r.kind === "ignored" ? r.containmentResolution?.kind : undefined).toBe("stale_evidence")
			lastOutcome = `resolution=${r.kind === "ignored" ? r.containmentResolution?.kind : "n/a"}`
		}
		push("s5")

		// s6 — Observe(1,10,10) blocked: the observation attempt answers with the
		// typed unavailable ground and the observation debt is CONSERVED.
		{
			const consumed = notify.consumeTerminalReceipt({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(consumed.kind).toBe("observation_unavailable")
			expect(consumed.kind === "observation_unavailable" ? consumed.ownerSessionId : undefined).toBe(SESSION_ID)
			lastOutcome = `consume=${consumed.kind}`
		}
		push("s6")

		// s7 — Reconcile(10, 1, 5): ORIGINAL owner + ORIGINAL PGID -> resolved.
		// The observation obligation is NOT touched by recovery.
		{
			const r = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_ID,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				pgid: PGID,
			})
			expect(r.kind === "ignored" ? r.containmentResolution?.kind : undefined).toBe("resolved")
			expect(notify.terminalDispositionFor(JOB_ID)).toBeUndefined()
			lastOutcome = `resolution=${r.kind === "ignored" ? r.containmentResolution?.kind : "n/a"}`
		}
		push("s7")

		// s8 — Observe(1,10,10): after the authoritative reconciliation the `gone`
		// terminal fact backs the SAME obligation and the observation settles it.
		expect(
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_terminal_committed",
				jobId: JOB_ID,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				exitCode: 0,
			}).kind,
		).toBe("recorded")
		{
			const consumed = notify.consumeTerminalReceipt({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(consumed.kind).toBe("resolved")
			if (consumed.kind === "resolved") settlements += 1
			lastOutcome = `consume=${consumed.kind}`
		}
		push("s8")

		// s9 — Reconcile(10, 1, 5) again: idempotent — no requirement remains.
		{
			const r = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_ID,
				ownerSessionId: SESSION_ID,
				ownerTaskId: TASK_ID,
				jobState: "exited",
				pgid: PGID,
			})
			expect(r.kind === "ignored" ? r.containmentResolution?.kind : undefined).toBe("no_matching_requirement")
			lastOutcome = `resolution=${r.kind === "ignored" ? r.containmentResolution?.kind : "n/a"}`
		}
		push("s9")

		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C07_RESULT ${JSON.stringify({
				scenario: SCENARIO_CONTAINMENT,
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
