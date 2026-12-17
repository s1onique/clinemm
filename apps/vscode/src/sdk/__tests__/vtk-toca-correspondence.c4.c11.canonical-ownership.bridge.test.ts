/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C11 CANONICAL OWNERSHIP RESOLVER: POSITIVE AND
 * NEGATIVE, STATE-BACKED AUTHORITY, EXPLICIT RESOLVER TRUST ASSUMPTIONS.
 *
 * Two independent executables produce the SAME ordered rows for the SAME
 * declared stimulus trace:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints a canonical row after each cumulative step.
 *   - REAL_PRODUCTION_SEAM (scripted inputs — NOT live): the D08
 *     `BackgroundNotifyCoordinator` canonical ownership resolution — the
 *     launch-time owner triple recorded with the held obligation
 *     (`recordNonNotifyTerminalObservation`), the state-backed resolution in
 *     `recordTerminalReceipt` (the caller's `sessionId`/`taskId` are FALLBACK
 *     ONLY and are IGNORED when a held obligation exists), the real ownership
 *     list `unconsumedOwnedTerminalJobIdsForOwner`, and the authoritative
 *     consume path `consumeTerminalReceipt`.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   Admit(1) / Admit(2)         <-> the declared owner scope (1 = (SESSION_A,
 *                                   TASK_A), 2 = (SESSION_B, TASK_B)) and the
 *                                   coordinator's `resolveActiveOwner`.
 *   RegisterObligation(job,p)   <-> `recordNonNotifyTerminalObservation`
 *                                   ({jobId, sessionId, taskId}) — the
 *                                   launch-time owner triple that becomes the
 *                                   CANONICAL owner of the obligation
 *                                   (state-backed authority).
 *   RecordReceipt(10)           <-> `recordTerminalReceiptFromLifecycle`
 *                                   (`command_job_terminal_committed`) called
 *                                   with a DELIBERATELY FOREIGN fallback
 *                                   (`ownerSessionId` of scope B for a job owned
 *                                   by scope A). Production must resolve the
 *                                   canonical owner from the held record, so the
 *                                   fallback is ignored (state-backed authority).
 *   Observe(2,10,10) [negative] <-> `consumeTerminalReceipt` by a FOREIGN owner:
 *                                   the real result is `owner_mismatch` — the
 *                                   non-owner cannot use the canonical receipt.
 *   Observe(1,10,10) [positive] <-> `consumeTerminalReceipt` by the CANONICAL
 *                                   owner: the real result is `resolved`.
 *   Observe(2,11,11) [positive] <-> the canonical owner of job 11 (scope B)
 *                                   settles it: `resolved`.
 *   [no model event]            <-> `recordTerminalReceiptFromLifecycle` for a
 *                                   job with NO held obligation: the real
 *                                   result is `no_obligation` (the resolver
 *                                   REFUSES to invent an owner; state-identity).
 *
 * DECLARED ROW: `step|own10=<n>|own11=<n>|held=<n>|sett=<n>` where
 *   ownN  = the canonical owner of the HELD obligation for job N:
 *           model `if job in held && job in obOwner then obOwner[job] else 0`
 *           / production membership in the REAL ownership lists
 *           `unconsumedOwnedTerminalJobIdsForOwner` (1 = scope A, 2 = scope B,
 *           0 = not held);
 *   held  = model `|held|` / production `unconsumedTerminalCountForOwner`
 *           summed over BOTH owner scopes;
 *   sett  = model `settlements` / production count of `consumeTerminalReceipt`
 *           results of kind `resolved`.
 *
 * TRUST ASSUMPTIONS OF THE RESOLVER (explicit):
 *   - the held-obligation record written at registration is the authority; the
 *     caller-supplied fallback triple is UNTRUSTED and is ignored whenever a
 *     held record exists (witnessed by the foreign-fallback `RecordReceipt`);
 *   - the owner identity is a LAUNCH-TIME capture, not the current active
 *     session (scope B registered job 11 while scope A owned job 10);
 *   - the resolver never invents an owner for an unknown job (the
 *     `no_obligation` refusal is witnessed).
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
const SCENARIO_OWNERSHIP = "SCN_C11_CANONICAL_OWNERSHIP"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8"] as const

interface OwnershipRow {
	readonly step: string
	readonly own10: number
	readonly own11: number
	readonly held: number
	readonly sett: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: OwnershipRow): string => `${r.step}|own10=${r.own10}|own11=${r.own11}|held=${r.held}|sett=${r.sett}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`function OwnerOf(st: State, job: nat): nat {`,
		`  if job in st.held && job in st.obOwner then st.obOwner[job] else 0`,
		`}`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|own10=", OwnerOf(st, 10), "|own11=", OwnerOf(st, 11), "|held=", |st.held|, "|sett=", st.settlements, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1)];`,
		`  var e2 := e1 + [RegisterObligation(10, 5)];`,
		`  var e3 := e2 + [Admit(2), RegisterObligation(11, 6)];`,
		`  var e4 := e3 + [RecordReceipt(10)];`,
		`  var e5 := e4 + [Observe(2, 10, 10)];`,
		`  var e6 := e5 + [Observe(1, 10, 10)];`,
		`  var e7 := e6;`,
		`  var e8 := e7 + [RecordReceipt(11), Observe(2, 11, 11)];`,
		`  G("${SCENARIO_OWNERSHIP}", "s0", Init());`,
		`  G("${SCENARIO_OWNERSHIP}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO_OWNERSHIP}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO_OWNERSHIP}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO_OWNERSHIP}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO_OWNERSHIP}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO_OWNERSHIP}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO_OWNERSHIP}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO_OWNERSHIP}", "s8", Run(Init(), e8));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: OwnershipRow[] | null = null

function runModelDriver(): OwnershipRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c11-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c11-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c11-driver.dfy", "-o", "tocac4c11"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c11.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: OwnershipRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 6) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, o10Part, o11Part, heldPart, settPart] = parts as [
				string,
				string,
				string,
				string,
				string,
				string,
			]
			if (scenario !== SCENARIO_OWNERSHIP) throw new Error(`model row has unknown scenario: ${line}`)
			const a = /^own10=(\d+)$/.exec(o10Part)
			const b = /^own11=(\d+)$/.exec(o11Part)
			const h = /^held=(\d+)$/.exec(heldPart)
			const s = /^sett=(\d+)$/.exec(settPart)
			if (!a || !b || !h || !s) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({ step, own10: Number(a[1]), own11: Number(b[1]), held: Number(h[1]), sett: Number(s[1]) })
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

const SESSION_A = "sess-toca-c4-c11-a"
const TASK_A = "task-toca-c4-c11-a"
const SESSION_B = "sess-toca-c4-c11-b"
const TASK_B = "task-toca-c4-c11-b"
const JOB_10 = "cmd_toca_c4_c11_j10"
const JOB_11 = "cmd_toca_c4_c11_j11"
const JOB_99 = "cmd_toca_c4_c11_j99"

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C11 — canonical ownership resolver (state-backed authority)", () => {
	it("SCN_C11_CANONICAL_OWNERSHIP — foreign fallback ignored, foreign consume refused, canonical owner settles", () => {
		const model = runModelDriver()
		let activeOwner = { sessionId: SESSION_A, taskId: TASK_A }
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => activeOwner,
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			recordNotifyDecision: () => {},
			now: () => Date.now(),
		})
		let settlements = 0
		const rows: OwnershipRow[] = []
		const outcomes: Array<{ step: string; outcome: string }> = []
		let lastOutcome = "init"
		const ownerOf = (jobId: string): number =>
			notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_A, TASK_A).includes(jobId)
				? 1
				: notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_B, TASK_B).includes(jobId)
					? 2
					: 0
		const push = (step: string): void => {
			rows.push({
				step,
				own10: ownerOf(JOB_10),
				own11: ownerOf(JOB_11),
				held:
					notify.unconsumedTerminalCountForOwner(SESSION_A, TASK_A) +
					notify.unconsumedTerminalCountForOwner(SESSION_B, TASK_B),
				sett: settlements,
			})
			outcomes.push({ step, outcome: lastOutcome })
		}
		const recordSettlement = (kind: string): void => {
			if (kind === "resolved") settlements += 1
		}

		// s0 — Init: no obligation, no canonical owner.
		lastOutcome = `owner10=${ownerOf(JOB_10)};owner11=${ownerOf(JOB_11)}`
		push("s0")

		// s1 — Admit(1): owner scope A is admitted.
		activeOwner = { sessionId: SESSION_A, taskId: TASK_A }
		lastOutcome = `admit=${SESSION_A}`
		push("s1")

		// s2 — RegisterObligation(10,5): launch-time owner A becomes the CANONICAL
		// owner of job 10 (state-backed authority).
		lastOutcome = `obligation=${notify.recordNonNotifyTerminalObservation({ jobId: JOB_10, sessionId: SESSION_A, taskId: TASK_A }).kind}`
		expect(ownerOf(JOB_10)).toBe(1)
		push("s2")

		// s3 — Admit(2) + RegisterObligation(11,6): owner scope B registers job 11
		// while job 10 remains owned by A.
		activeOwner = { sessionId: SESSION_B, taskId: TASK_B }
		lastOutcome = `obligation=${notify.recordNonNotifyTerminalObservation({ jobId: JOB_11, sessionId: SESSION_B, taskId: TASK_B }).kind}`
		push("s3")
		expect(rows[rows.length - 1]?.own10).toBe(1)
		expect(rows[rows.length - 1]?.own11).toBe(2)

		// s4 — RecordReceipt(10) with a DELIBERATELY FOREIGN fallback triple: the
		// state-backed resolver ignores the untrusted fallback and keeps owner A.
		expect(
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_terminal_committed",
				jobId: JOB_10,
				ownerSessionId: SESSION_B,
				ownerTaskId: TASK_B,
				jobState: "exited",
				exitCode: 0,
			}).kind,
		).toBe("recorded")
		expect(ownerOf(JOB_10)).toBe(1)
		lastOutcome = `record_receipt=recorded;owner10=${ownerOf(JOB_10)}`
		push("s4")

		// s5 — NEGATIVE: the foreign owner cannot consume job 10's canonical receipt.
		{
			const foreign = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_B, taskId: TASK_B })
			expect(foreign.kind).toBe("owner_mismatch")
			recordSettlement(foreign.kind)
			lastOutcome = `consume=${foreign.kind}`
		}
		push("s5")

		// s6 — POSITIVE: the CANONICAL owner settles job 10.
		{
			const canonical = notify.consumeTerminalReceipt({ jobId: JOB_10, sessionId: SESSION_A, taskId: TASK_A })
			expect(canonical.kind).toBe("resolved")
			recordSettlement(canonical.kind)
			lastOutcome = `consume=${canonical.kind}`
		}
		push("s6")

		// s7 — the resolver REFUSES to invent an owner for a job with no held
		// obligation (`no_obligation`, state-identity).
		lastOutcome = `record_receipt=${
			recordTerminalReceiptFromLifecycle(notify, {
				event: "command_job_terminal_committed",
				jobId: JOB_99,
				ownerSessionId: SESSION_A,
				ownerTaskId: TASK_A,
				jobState: "exited",
				exitCode: 0,
			}).kind
		}`
		expect(ownerOf(JOB_99)).toBe(0)
		push("s7")

		// s8 — POSITIVE: the canonical owner of job 11 (scope B) settles it.
		{
			expect(
				recordTerminalReceiptFromLifecycle(notify, {
					event: "command_job_terminal_committed",
					jobId: JOB_11,
					ownerSessionId: SESSION_B,
					ownerTaskId: TASK_B,
					jobState: "exited",
					exitCode: 0,
				}).kind,
			).toBe("recorded")
			const canonical = notify.consumeTerminalReceipt({ jobId: JOB_11, sessionId: SESSION_B, taskId: TASK_B })
			expect(canonical.kind).toBe("resolved")
			recordSettlement(canonical.kind)
			lastOutcome = `consume=${canonical.kind}`
		}
		push("s8")
		expect(settlements).toBe(2)

		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C11_RESULT ${JSON.stringify({
				scenario: SCENARIO_OWNERSHIP,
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
