/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C10 COMPOSED MULTI-OBLIGATION / MULTI-GENERATION
 * / MULTI-SCOPE TRACE (pressure + containment + recovery + duplicates and
 * reordering at the ACTUAL interacting seams).
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared composed stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted inputs — NOT live): ONE real
 *     `BackgroundNotifyCoordinator` (REAL capacity threshold
 *     `maxObservationCapacity: 3`), the real `MessageIdMinter` admission fence,
 *     the real `@cline/shared` execution-stagnation authority with the REAL
 *     `PRODUCTION_EXECUTION_STAGNATION_POLICY`, and the real lifecycle entry
 *     `recordTerminalReceiptFromLifecycle` for terminal / containment facts.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Admit(1) / Admit(2)         <-> `minter.bumpEpoch()` (the production
 *                                   conversation/replica fence advanced at an
 *                                   admission boundary) and the declared owner
 *                                   scope (1 = (SESSION_A, TASK_A),
 *                                   2 = (SESSION_B, TASK_B)). In this witness
 *                                   the fence is advanced ONLY at admission
 *                                   boundaries, so `gen` = `minter.epoch`.
 *                                   Each admission also starts a run-scoped
 *                                   execution-stagnation accounting
 *                                   (`createExecutionStagnationAccounting`),
 *                                   matching the model's per-admission reset.
 *   Reserve(owner,id,true) +    <-> `tryReserveObservationCapacity({owner,
 *   RegisterObligation(job,p)       permitId})` -> `reserved`,
 *                                   `attachReservationToJob`, then
 *                                   `recordNonNotifyTerminalObservation`
 *                                   ({jobId, owner, permitId}) -> `recorded`
 *                                   (obligation-backed = PROTECTED reservation).
 *   RecordReceipt(job)          <-> `recordTerminalReceiptFromLifecycle`
 *                                   (`command_job_terminal_committed`).
 *   ContainmentFail(job)        <-> `recordTerminalReceiptFromLifecycle`
 *                                   (`command_job_containment_failed`, pgid 5).
 *   Reconcile(job,o,p)          <-> `recordTerminalReceiptFromLifecycle`
 *                                   (`command_job_containment_reconciled`):
 *                                   o=2 -> `owner_mismatch`, p=6 ->
 *                                   `stale_evidence`, (1,5) -> `resolved`.
 *   Observe(owner,job,job)      <-> `consumeTerminalReceipt({jobId, owner})`:
 *                                   `resolved` = settlement (remove held),
 *                                   `not_present` = duplicate, `owner_mismatch`
 *                                   = foreign owner.
 *   ReleaseAuthorized(o,id)     <-> the settlement's own release of the
 *                                   attached permit (`settleObligationCredit`
 *                                   -> `releaseSettledObligationRepresentations`)
 *                                   — production releases the reservation with
 *                                   the obligation, so the model release is
 *                                   emitted in the same composed step.
 *   StagnationDetected(actor) + <-> the REAL execution-stagnation authority:
 *   RecoveryInstruction(actor)      unproductive rounds reach the REAL
 *                                   production threshold, then
 *                                   `decideExecutionStagnation` -> `inject` and
 *                                   `applyExecutionStagnationDecision` charges
 *                                   ONE run-scoped instruction.
 *   [no model event]            <-> a probe admission request at the production
 *                                   threshold -> `at_capacity` (state-identity;
 *                                   the model reservation store has no capacity
 *                                   bound). Asserted as a production outcome.
 *
 * DECLARED ROW:
 *   `step|gen=<n>|owner=<n>|held=<n>|contain=<n>|res=<n>|rec=<n>|sett=<n>`
 *   gen     = model `gen` / production `minter.epoch`;
 *   owner   = model `owner` / production admitted-owner token (0 = none);
 *   held    = model `|held|` / production `unconsumedTerminalCountForOwner`
 *             summed over BOTH admitted owner scopes;
 *   contain = model `|containmentReq|` / production count of retained
 *             `containment_failed` dispositions for the composed jobs;
 *   res     = model `|reservations|` / production pending permits
 *             (attached + unattached from the REAL snapshot);
 *   rec     = model `totalConsumed` / production
 *             `runInstructionsInjected` of the current run accounting;
 *   sett    = model `settlements` / production count of `consumeTerminalReceipt`
 *             results of kind `resolved`.
 * DECLARED OMISSION: the settlement-driven model `epoch` is NOT in this row —
 *   the single production fence `MessageIdMinter.epoch` is used here as `gen`
 *   (admission generation); the settlement epoch is witnessed in C01/C03/C07.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import {
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	decideExecutionStagnation,
	foldExecutionRound,
} from "@cline/shared"
import { describe, expect, it } from "vitest"
import { BackgroundNotifyCoordinator, recordTerminalReceiptFromLifecycle } from "@/sdk/background-notify-coordinator"
import { PRODUCTION_EXECUTION_STAGNATION_POLICY } from "@/sdk/cline-session-factory"
import { MessageIdMinter } from "../message-id-minter"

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
const SCENARIO_COMPOSED = "SCN_C10_COMPOSED_TRACE"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11", "s12", "s13", "s14"] as const

interface ComposedRow {
	readonly step: string
	readonly gen: number
	readonly owner: number
	readonly held: number
	readonly contain: number
	readonly res: number
	readonly rec: number
	readonly sett: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: ComposedRow): string =>
	`${r.step}|gen=${r.gen}|owner=${r.owner}|held=${r.held}|contain=${r.contain}|res=${r.res}|rec=${r.rec}|sett=${r.sett}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|gen=", st.gen, "|owner=", st.owner, "|held=", |st.held|, "|contain=", |st.containmentReq.Keys|, "|res=", |st.reservations.Keys|, "|rec=", st.totalConsumed, "|sett=", st.settlements, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1)];`,
		`  var e2 := e1 + [Reserve(1, 10, true), RegisterObligation(10, 5)];`,
		`  var e3 := e2 + [Reserve(1, 11, true), RegisterObligation(11, 6), RecordReceipt(11)];`,
		`  var e4 := e3 + [ContainmentFail(10)];`,
		`  var e5 := e4 + [StagnationDetected(1), RecoveryInstruction(1)];`,
		`  var e6 := e5 + [Reconcile(10, 2, 5), Reconcile(10, 1, 6), RecordReceipt(11)];`,
		`  var e7 := e6 + [Admit(2)];`,
		`  var e8 := e7 + [Reserve(2, 12, true), RegisterObligation(12, 7)];`,
		`  var e9 := e8 + [Reconcile(10, 1, 5)];`,
		`  var e10 := e9 + [RecordReceipt(10), Observe(1, 10, 10), ReleaseAuthorized(1, 10)];`,
		`  var e11 := e10 + [Observe(1, 10, 10), Observe(2, 11, 11)];`,
		`  var e12 := e11 + [Observe(1, 11, 11), ReleaseAuthorized(1, 11)];`,
		`  var e13 := e12 + [StagnationDetected(2), RecoveryInstruction(2)];`,
		`  var e14 := e13 + [RecordReceipt(12), Observe(2, 12, 12), ReleaseAuthorized(2, 12)];`,
		`  G("${SCENARIO_COMPOSED}", "s0", Init());`,
		`  G("${SCENARIO_COMPOSED}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO_COMPOSED}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO_COMPOSED}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO_COMPOSED}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO_COMPOSED}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO_COMPOSED}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO_COMPOSED}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO_COMPOSED}", "s8", Run(Init(), e8));`,
		`  G("${SCENARIO_COMPOSED}", "s9", Run(Init(), e9));`,
		`  G("${SCENARIO_COMPOSED}", "s10", Run(Init(), e10));`,
		`  G("${SCENARIO_COMPOSED}", "s11", Run(Init(), e11));`,
		`  G("${SCENARIO_COMPOSED}", "s12", Run(Init(), e12));`,
		`  G("${SCENARIO_COMPOSED}", "s13", Run(Init(), e13));`,
		`  G("${SCENARIO_COMPOSED}", "s14", Run(Init(), e14));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: ComposedRow[] | null = null

function runModelDriver(): ComposedRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c10-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c10-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c10-driver.dfy", "-o", "tocac4c10"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c10.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: ComposedRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 9) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, genPart, ownerPart, heldPart, containPart, resPart, recPart, settPart] = parts as [
				string,
				string,
				string,
				string,
				string,
				string,
				string,
				string,
				string,
			]
			if (scenario !== SCENARIO_COMPOSED) throw new Error(`model row has unknown scenario: ${line}`)
			const g = /^gen=(\d+)$/.exec(genPart)
			const o = /^owner=(\d+)$/.exec(ownerPart)
			const h = /^held=(\d+)$/.exec(heldPart)
			const c = /^contain=(\d+)$/.exec(containPart)
			const r = /^res=(\d+)$/.exec(resPart)
			const rc = /^rec=(\d+)$/.exec(recPart)
			const s = /^sett=(\d+)$/.exec(settPart)
			if (!g || !o || !h || !c || !r || !rc || !s) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({
				step,
				gen: Number(g[1]),
				owner: Number(o[1]),
				held: Number(h[1]),
				contain: Number(c[1]),
				res: Number(r[1]),
				rec: Number(rc[1]),
				sett: Number(s[1]),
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

const CAPACITY_LIMIT = 3
const SESSION_A = "sess-toca-c4-c10-a"
const TASK_A = "task-toca-c4-c10-a"
const SESSION_B = "sess-toca-c4-c10-b"
const TASK_B = "task-toca-c4-c10-b"
const OWNER_A = { sessionId: SESSION_A, taskId: TASK_A }
const OWNER_B = { sessionId: SESSION_B, taskId: TASK_B }
const JOB_10 = "cmd_toca_c4_c10_j10"
const JOB_11 = "cmd_toca_c4_c10_j11"
const JOB_12 = "cmd_toca_c4_c10_j12"
const COMPOSED_JOBS = [JOB_10, JOB_11, JOB_12] as const

type Accounting = ReturnType<typeof createExecutionStagnationAccounting>

function unproductiveRound(acc: Accounting): Accounting {
	return foldExecutionRound(acc, {
		productivity: "inspected",
		toolNames: ["read_file"],
		editAttempts: 0,
		successfulEdits: 0,
	})
}

/** Drive the REAL stagnation authority to threshold, then charge ONE instruction. */
function chargeOneRecoveryInstruction(acc: Accounting): Accounting {
	let a = acc
	const threshold = Math.max(1, Math.floor(PRODUCTION_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold))
	for (let i = 0; i < threshold; i += 1) a = unproductiveRound(a)
	const decision = decideExecutionStagnation(a, PRODUCTION_EXECUTION_STAGNATION_POLICY)
	expect(decision.kind).toBe("inject")
	return applyExecutionStagnationDecision(a, decision)
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C10 — composed multi-obligation/generation/scope trace", () => {
	it("SCN_C10_COMPOSED_TRACE — pressure, containment, recovery, duplicates and reordering at the interacting seams", () => {
		const model = runModelDriver()
		let activeOwner = OWNER_A
		let ownerToken = 0
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => activeOwner,
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			recordNotifyDecision: () => {},
			now: () => Date.now(),
			maxObservationCapacity: CAPACITY_LIMIT,
		})
		const minter = new MessageIdMinter()
		let acc: Accounting = createExecutionStagnationAccounting()
		let settlements = 0
		const rows: ComposedRow[] = []
		const outcomes: Array<{ step: string; outcome: string }> = []
		let lastOutcome = "init"
		const push = (step: string): void => {
			const snap = notify.diagnosticObservationCapacitySnapshot()
			rows.push({
				step,
				gen: minter.epoch,
				owner: ownerToken,
				held:
					notify.unconsumedTerminalCountForOwner(SESSION_A, TASK_A) +
					notify.unconsumedTerminalCountForOwner(SESSION_B, TASK_B),
				contain: COMPOSED_JOBS.filter((j) => notify.terminalDispositionFor(j)?.kind === "containment_failed").length,
				res: snap.reservations.attached + snap.reservations.unattached,
				rec: acc.runInstructionsInjected,
				sett: settlements,
			})
			outcomes.push({ step, outcome: lastOutcome })
		}
		const recordSettlement = (kind: string): void => {
			if (kind === "resolved") settlements += 1
		}

		// s0 — Init: nothing admitted, nothing held, capacity threshold = 3.
		expect(notify.diagnosticObservationCapacitySnapshot().capacity.limit).toBe(CAPACITY_LIMIT)
		expect(minter.epoch).toBe(0)
		lastOutcome = `capacity_limit=${notify.diagnosticObservationCapacitySnapshot().capacity.limit};epoch=${minter.epoch}`
		push("s0")

		// s1 — Admit(1): admission fence advances, owner scope A, fresh run accounting.
		minter.bumpEpoch()
		ownerToken = 1
		activeOwner = OWNER_A
		acc = createExecutionStagnationAccounting()
		lastOutcome = `admit:epoch=${minter.epoch};owner=${ownerToken}`
		push("s1")

		// s2 — Reserve(1,10,true) + RegisterObligation(10,5): protected reservation +
		// owner-bound observation obligation under scope A (1/3 used).
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER_A, permitId: "p10" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 1, total: CAPACITY_LIMIT })
			lastOutcome = `reserve=${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
			expect(notify.attachReservationToJob({ permitId: "p10", jobId: JOB_10, owner: OWNER_A }).kind).toBe("attached")
			expect(
				notify.recordNonNotifyTerminalObservation({
					jobId: JOB_10,
					sessionId: SESSION_A,
					taskId: TASK_A,
					permitId: "p10",
				}).kind,
			).toBe("recorded")
		}
		push("s2")

		// s3 — second obligation (job 11) with terminal receipt (2/3 used).
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER_A, permitId: "p11" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 2, total: CAPACITY_LIMIT })
			lastOutcome = `reserve=${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
			expect(notify.attachReservationToJob({ permitId: "p11", jobId: JOB_11, owner: OWNER_A }).kind).toBe("attached")
			expect(
				notify.recordNonNotifyTerminalObservation({
					jobId: JOB_11,
					sessionId: SESSION_A,
					taskId: TASK_A,
					permitId: "p11",
				}).kind,
			).toBe("recorded")
			expect(
				recordTerminalReceiptFromLifecycle(notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_11,
					ownerSessionId: SESSION_A,
					ownerTaskId: TASK_A,
					jobState: "exited",
					exitCode: 0,
				}).kind,
			).toBe("recorded")
		}
		push("s3")

		// s4 — ContainmentFail(10): job 10 retains the job-specific containment
		// disposition (original owner A, pgid 5).
		expect(
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_failed",
				jobId: JOB_10,
				ownerSessionId: SESSION_A,
				ownerTaskId: TASK_A,
				jobState: "exited",
				containmentFailed: "substrate_alive",
				pgid: 5,
			}).kind,
		).toBe("ignored")
		expect(notify.terminalDispositionFor(JOB_10)?.kind).toBe("containment_failed")
		lastOutcome = `disposition=${notify.terminalDispositionFor(JOB_10)?.kind}`
		push("s4")

		// s5 — StagnationDetected(1) + RecoveryInstruction(1): REAL stagnation authority
		// charges ONE run-scoped instruction (rec 0 -> 1).
		acc = chargeOneRecoveryInstruction(acc)
		expect(acc.runInstructionsInjected).toBe(1)
		lastOutcome = `recovery_charge=${acc.runInstructionsInjected}`
		push("s5")

		// s6 — foreign + stale reconcile rejected; DUPLICATE RecordReceipt(11) is a no-op.
		{
			const foreign = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_10,
				ownerSessionId: SESSION_B,
				ownerTaskId: TASK_B,
				jobState: "exited",
				pgid: 5,
			})
			expect(foreign.kind === "ignored" ? foreign.containmentResolution?.kind : undefined).toBe("owner_mismatch")
			const stale = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_10,
				ownerSessionId: SESSION_A,
				ownerTaskId: TASK_A,
				jobState: "exited",
				pgid: 6,
			})
			expect(stale.kind === "ignored" ? stale.containmentResolution?.kind : undefined).toBe("stale_evidence")
			lastOutcome = `reconcile=${foreign.kind === "ignored" ? foreign.containmentResolution?.kind : "n/a"}/${stale.kind === "ignored" ? stale.containmentResolution?.kind : "n/a"}`
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_terminal_committed",
				jobId: JOB_11,
				ownerSessionId: SESSION_A,
				ownerTaskId: TASK_A,
				jobState: "exited",
				exitCode: 0,
			})
		}
		push("s6")

		// s7 — Admit(2): second generation, scope B, fresh run accounting resets rec.
		minter.bumpEpoch()
		ownerToken = 2
		activeOwner = OWNER_B
		acc = createExecutionStagnationAccounting()
		lastOutcome = `admit:epoch=${minter.epoch};owner=${ownerToken}`
		push("s7")

		// s8 — third obligation under scope B: protected reservation (3/3, at threshold).
		{
			const r = notify.tryReserveObservationCapacity({ owner: OWNER_B, permitId: "p12" })
			expect(r.kind).toBe("reserved")
			if (r.kind === "reserved") expect(r.capacity).toEqual({ used: 3, total: CAPACITY_LIMIT })
			lastOutcome = `reserve=${r.kind}:${r.kind === "reserved" ? `${r.capacity.used}/${r.capacity.total}` : "n/a"}`
			expect(notify.attachReservationToJob({ permitId: "p12", jobId: JOB_12, owner: OWNER_B }).kind).toBe("attached")
			expect(
				notify.recordNonNotifyTerminalObservation({
					jobId: JOB_12,
					sessionId: SESSION_B,
					taskId: TASK_B,
					permitId: "p12",
				}).kind,
			).toBe("recorded")
		}
		push("s8")

		// s9 — [pressure probe: above threshold -> at_capacity] + Reconcile(10,1,5)
		// resolves the containment requirement with the original owner + PGID.
		{
			const probe = notify.tryReserveObservationCapacity({ owner: OWNER_B, permitId: "p13" })
			expect(probe.kind).toBe("at_capacity")
			if (probe.kind === "at_capacity") expect(probe.capacity).toEqual({ used: 3, total: CAPACITY_LIMIT })
			const resolved = recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_containment_reconciled",
				jobId: JOB_10,
				ownerSessionId: SESSION_A,
				ownerTaskId: TASK_A,
				jobState: "exited",
				pgid: 5,
			})
			expect(resolved.kind === "ignored" ? resolved.containmentResolution?.kind : undefined).toBe("resolved")
			expect(notify.terminalDispositionFor(JOB_10)).toBeUndefined()
			lastOutcome = `probe=${probe.kind};reconcile=${resolved.kind === "ignored" ? resolved.containmentResolution?.kind : "n/a"}`
		}
		push("s9")

		// s10 — Observe(1,10,10) + ReleaseAuthorized(1,10): the `gone` terminal fact
		// backs job 10 and its settlement releases the obligation AND its permit.
		{
			expect(
				recordTerminalReceiptFromLifecycle(notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_10,
					ownerSessionId: SESSION_A,
					ownerTaskId: TASK_A,
					jobState: "exited",
					exitCode: 0,
				}).kind,
			).toBe("recorded")
			const consumed = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_A, taskId: TASK_A })
			expect(consumed.kind).toBe("resolved")
			recordSettlement(consumed.kind)
			lastOutcome = `consume=${consumed.kind}`
		}
		push("s10")

		// s11 — DUPLICATE settle of job 10 + FOREIGN-owner settle of job 11: both refused,
		// no settlement, no state change.
		{
			const duplicate = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_A, taskId: TASK_A })
			expect(duplicate.kind).toBe("not_present")
			recordSettlement(duplicate.kind)
			const foreignConsume = notify.consumeTerminalReceipt({
				jobId: JOB_11,
				sessionId: SESSION_B,
				taskId: TASK_B,
			})
			expect(foreignConsume.kind).toBe("owner_mismatch")
			recordSettlement(foreignConsume.kind)
			lastOutcome = `consume=${duplicate.kind}/${foreignConsume.kind}`
		}
		push("s11")

		// s12 — REORDERED settle: job 11 settled by its own owner scope (after job 10).
		{
			const consumed = notify.consumeTerminalReceipt({ jobId: JOB_11, sessionId: SESSION_A, taskId: TASK_A })
			expect(consumed.kind).toBe("resolved")
			recordSettlement(consumed.kind)
			lastOutcome = `consume=${consumed.kind}`
		}
		push("s12")

		// s13 — StagnationDetected(2) + RecoveryInstruction(2): the run-scoped recovery
		// charge under scope B (rec 0 -> 1).
		acc = chargeOneRecoveryInstruction(acc)
		expect(acc.runInstructionsInjected).toBe(1)
		lastOutcome = `recovery_charge=${acc.runInstructionsInjected}`
		push("s13")

		// s14 — Observe(2,12,12) + ReleaseAuthorized(2,12): final settlement under scope B.
		{
			expect(
				recordTerminalReceiptFromLifecycle(notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_12,
					ownerSessionId: SESSION_B,
					ownerTaskId: TASK_B,
					jobState: "exited",
					exitCode: 0,
				}).kind,
			).toBe("recorded")
			const consumed = notify.consumeTerminalReceipt({ jobId: JOB_12, sessionId: SESSION_B, taskId: TASK_B })
			expect(consumed.kind).toBe("resolved")
			recordSettlement(consumed.kind)
			lastOutcome = `consume=${consumed.kind}`
		}
		push("s14")
		expect(settlements).toBe(3)

		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C10_RESULT ${JSON.stringify({
				scenario: SCENARIO_COMPOSED,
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
