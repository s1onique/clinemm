/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3) — REAL CROSS-PROCESS SERIALIZATION
 * AND EXACT AUTHORIZATION NAMESPACE OWNERSHIP (F40/F41).
 *
 * F40: the predecessor's I11 proved only that a SEQUENTIAL same-process sequence
 * of helper calls behaves correctly. It was not cross-process exclusion: two
 * processes sharing one sessions directory could each read the same intent and
 * have the later rename destroy the other's ACKNOWLEDGED authorization. These
 * witnesses run TWO ISOLATED OS PROCESSES against one REAL persistence directory.
 *
 * F41: a session identity may be shaped exactly like another session's obligation
 * scope (`${base}.o<16 hex>`), which makes one pathname simultaneously the base
 * session's plural record and the second session's singular record. This witness
 * derives the ACTUAL path with the incumbent naming mechanism and constructs that
 * collision exactly.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the exported production writer and the
 * real attach seam; the processes are real child processes with real pids.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	decideProductExecutableObligationRestoration,
	productExecutableObligationContractDigest,
	readProductExecutableObligationAuthorizationState,
	readProductExecutableObligationSetIntentState,
	recordProductExecutableObligationAuthorization,
	recordProductExecutableObligationSetIntent,
} from "../task-work-ledger/product-executable-obligation-selection"
import { attachTaskWorkLedgerForStartedSession, disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const SESSION = "c3c3c1-serialization"
const O1 = "c3c3c1-serialization-one"
const O2 = "c3c3c1-serialization-two"
const O3 = "c3c3c1-serialization-three"
const RECORD_SUFFIX = ".executable-obligation-authorization.json"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
})

afterEach(() => {
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED.ledger],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
		[ADMISSION_SWITCH, SAVED.admission],
		["CLINE_DIR", SAVED.clineDir],
	] as const) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function entry(itemId: string, variant = "") {
	return {
		itemId,
		oracleDigest: `oracle-digest:${itemId}${variant}`,
		contractDigest: `contract-digest:${itemId}${variant}`,
	}
}

function durableIntentIds(sessionsDir: string): string[] | undefined {
	const state = readProductExecutableObligationSetIntentState(sessionsDir, SESSION)
	return state.kind === "recorded" ? state.intent.obligations.map((obligation) => obligation.itemId) : undefined
}

/**
 * The exact record scope the incumbent naming mechanism derives for one obligation.
 * DERIVED, not invented: this is `executableObligationRecordScope`'s own material.
 */
function recordScope(sessionId: string, itemId: string): string {
	const digest = createHash("sha256").update(itemId).digest("hex").slice(0, 16)
	return `${sessionId}.o${digest}`
}

/** The real production module the child processes must exercise. */
function productionSelectionModulePath(): string {
	return path.resolve(
		path.dirname(new URL(import.meta.url).pathname),
		"../task-work-ledger/product-executable-obligation-selection.ts",
	)
}

/**
 * Write a REAL worker program that drives the production writer in its own
 * process. It prints one JSON line: either `acknowledged` (the durable set it was
 * told is established) or `refused` (the classified refusal).
 */
function writeWorker(dir: string): string {
	const script = path.join(dir, "cross-process-worker.ts")
	fs.writeFileSync(
		script,
		`import { recordProductExecutableObligationSetIntent } from ${JSON.stringify(productionSelectionModulePath())}\n` +
			`const [sessionsDir, sessionId, ...itemIds] = process.argv.slice(2)\n` +
			`try {\n` +
			`	const recorded = recordProductExecutableObligationSetIntent(sessionsDir, sessionId, {\n` +
			`		sessionId,\n` +
			`		obligations: itemIds.map((itemId) => ({ itemId, oracleDigest: \`oracle-digest:\${itemId}\`, contractDigest: \`contract-digest:\${itemId}\` })),\n` +
			`	})\n` +
			`	console.log(JSON.stringify({ pid: process.pid, acknowledged: recorded.obligations.map((entry) => entry.itemId) }))\n` +
			`} catch (error) {\n` +
			`	console.log(JSON.stringify({ pid: process.pid, refused: error instanceof Error ? error.message : String(error) }))\n` +
			`}\n`,
	)
	return script
}

interface WorkerOutcome {
	readonly pid?: number
	readonly acknowledged?: string[]
	readonly refused?: string
}

function runWorker(script: string, sessionsDir: string, itemIds: readonly string[]): Promise<WorkerOutcome> {
	const { spawn } = require("node:child_process") as typeof import("node:child_process")
	return new Promise((resolvePromise, reject) => {
		const child = spawn(resolveBunExecutable() ?? process.execPath, [script, sessionsDir, SESSION, ...itemIds], {
			stdio: ["ignore", "pipe", "pipe"],
		})
		let stdout = ""
		let stderr = ""
		child.stdout.on("data", (chunk: Buffer) => {
			stdout += chunk.toString("utf8")
		})
		child.stderr.on("data", (chunk: Buffer) => {
			stderr += chunk.toString("utf8")
		})
		child.on("error", reject)
		child.on("close", () => {
			const line = stdout
				.trim()
				.split("\n")
				.filter((entry) => entry.startsWith("{"))[0]
			if (line === undefined) {
				reject(new Error(`worker produced no observation (stderr: ${stderr.slice(0, 400)})`))
				return
			}
			resolvePromise(JSON.parse(line) as WorkerOutcome)
		})
	})
}

describe("P01 — real cross-process competing extensions (F40)", () => {
	test("P01: two isolated processes extending the same session never lose an acknowledged authorization", async () => {
		const dir = tempDir("dev02a-c3c3c1-p01-")
		// Initial set O1, established by the real production writer.
		recordProductExecutableObligationSetIntent(dir, SESSION, { sessionId: SESSION, obligations: [entry(O1)] })
		const script = writeWorker(dir)
		// COMPETING EXTENSIONS in SEPARATE OS PROCESSES, started together.
		const [a, b] = await Promise.all([runWorker(script, dir, [O1, O2]), runWorker(script, dir, [O1, O3])])
		const finalIntent = durableIntentIds(dir)
		const lockPath = path.join(dir, `${SESSION}.executable-obligation-set.lock`)
		console.log(
			`[P01] A=${JSON.stringify(a)} B=${JSON.stringify(b)} FINAL_INTENT=${JSON.stringify(finalIntent)} lock_present=${fs.existsSync(lockPath)}`,
		)
		// The two processes are genuinely distinct.
		expect(a.pid).not.toBe(b.pid)
		expect(typeof a.pid).toBe("number")
		// The claim is released: no orphan lock is left by either process.
		expect(fs.existsSync(lockPath)).toBe(false)
		const acknowledged = [a, b].filter((outcome) => outcome.acknowledged !== undefined)
		// At least one extension established an acknowledged set ...
		expect(acknowledged.length).toBeGreaterThanOrEqual(1)
		// ... and EVERY acknowledged obligation survives in the authoritative state.
		for (const outcome of acknowledged) {
			for (const itemId of outcome.acknowledged as string[]) {
				expect(finalIntent).toContain(itemId)
			}
		}
		// The competitor's authorization is EXPLICITLY refused (its request now omits
		// the winner's obligation) — a refusal is an acceptable outcome, silent loss is not.
		const refused = [a, b].filter((outcome) => outcome.refused !== undefined)
		for (const outcome of refused) {
			expect(outcome.refused).toContain("WEAKER or DIFFERENT")
		}
		expect(finalIntent).toContain(O1)
		expect(finalIntent).toHaveLength(2)
	}, 180_000)

	test("P02: a conflicting contract for the same identity is refused, never last-writer-wins", () => {
		const dir = tempDir("dev02a-c3c3c1-p02-")
		recordProductExecutableObligationSetIntent(dir, SESSION, { sessionId: SESSION, obligations: [entry(O1)] })
		let thrown: unknown
		try {
			recordProductExecutableObligationSetIntent(dir, SESSION, {
				sessionId: SESSION,
				obligations: [entry(O1, "-substituted")],
			})
		} catch (error) {
			thrown = error
		}
		console.log(`[P02] conflicting contract=${thrown instanceof Error ? thrown.message : "ACKNOWLEDGED"}`)
		expect(thrown).toBeInstanceOf(Error)
		expect((thrown as Error).message).toContain("WEAKER or DIFFERENT")
		// The ORIGINAL pinned oracle and predicate survive the refusal.
		const state = readProductExecutableObligationSetIntentState(dir, SESSION)
		expect(state.kind).toBe("recorded")
		if (state.kind === "recorded") expect(state.intent.obligations).toEqual([entry(O1)])
	})
})

describe("P03 — exact authorization pathname collision (F41)", () => {
	test("P03: a session identity shaped exactly like another session's obligation scope cannot adopt or overwrite its authority", async () => {
		const workspace = tempDir("dev02a-c3c3c1-p03-workspace-")
		execFileSync("git", ["init", "-q"], { cwd: workspace })
		execFileSync("git", ["config", "user.email", "c3c3c1@example.invalid"], { cwd: workspace })
		execFileSync("git", ["config", "user.name", "C3C3C1"], { cwd: workspace })
		execFileSync("git", ["config", "commit.gpgsign", "false"], { cwd: workspace })
		fs.writeFileSync(path.join(workspace, "impl.js"), "exports.total = (v) => v.reduce((a, b) => a + b, 0)\n")
		fs.writeFileSync(
			path.join(workspace, "oracle.js"),
			'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n',
		)
		execFileSync("git", ["add", "-A"], { cwd: workspace })
		execFileSync("git", ["commit", "-qm", "fixture"], { cwd: workspace })
		const spec = {
			itemId: O1,
			title: `The implementation satisfies ${O1}`,
			verificationCondition: `the authorized oracle for ${O1} passes on the committed implementation`,
			executable: resolveBunExecutable() ?? process.execPath,
			argv: ["oracle.js"],
			executionDeadlineMs: 30_000,
			relevantPaths: ["oracle.js", "impl.js"],
			oracleRelativePath: "oracle.js",
		}
		const admission = admitProductExecutableObligation({ spec, workspaceRoot: workspace })
		expect(admission).not.toBeNull()
		if (admission === null) return
		const dir = tempDir("dev02a-c3c3c1-p03-")
		const BASE_SESSION_ID = "c3c3c1-collision-base"
		const BASE_OBLIGATION_ID = admission.itemId
		const scope = recordScope(BASE_SESSION_ID, BASE_OBLIGATION_ID)
		const SECOND_SESSION_ID = scope
		const BASE_AUTHORIZATION_PATH = path.join(dir, `${scope}${RECORD_SUFFIX}`)
		const SECOND_AUTHORIZATION_PATH = path.join(dir, `${SECOND_SESSION_ID}${RECORD_SUFFIX}`)
		console.log(
			`[P03] BASE_SESSION_ID=${BASE_SESSION_ID} BASE_OBLIGATION_ID=${BASE_OBLIGATION_ID} BASE_AUTHORIZATION_PATH=${path.basename(BASE_AUTHORIZATION_PATH)} SECOND_SESSION_ID=${SECOND_SESSION_ID} SECOND_AUTHORIZATION_PATH=${path.basename(SECOND_AUTHORIZATION_PATH)} PATH_COLLISION=${BASE_AUTHORIZATION_PATH === SECOND_AUTHORIZATION_PATH}`,
		)
		// The collision is EXACT, derived from the incumbent naming mechanism.
		expect(BASE_AUTHORIZATION_PATH).toBe(SECOND_AUTHORIZATION_PATH)
		// The base session establishes its record through the production writer.
		recordProductExecutableObligationAuthorization(dir, scope, {
			itemId: admission.itemId,
			oracleDigest: admission.oracleDigest,
			contractDigest: productExecutableObligationContractDigest(admission),
			recordSessionId: BASE_SESSION_ID,
		})
		const before = fs.readFileSync(BASE_AUTHORIZATION_PATH, "utf8")
		const atSecondScope = readProductExecutableObligationAuthorizationState(dir, SECOND_SESSION_ID)
		console.log(`[P03] RECORD_OWNERSHIP=${JSON.stringify(atSecondScope)}`)
		expect(atSecondScope.kind).toBe("recorded")
		if (atSecondScope.kind !== "recorded") return
		// The record names its OWNING session: it is the base session's authority.
		expect(atSecondScope.authorization.recordSessionId).toBe(BASE_SESSION_ID)
		// The base session may legitimately use it ...
		expect(
			decideProductExecutableObligationRestoration({
				state: atSecondScope,
				admitted: admission,
				restored: true,
				expectedSessionId: BASE_SESSION_ID,
			}),
		).toBeNull()
		// ... and the second session may NOT, even with an identical identity,
		// oracle and predicate contract.
		const foreignRefusal = decideProductExecutableObligationRestoration({
			state: atSecondScope,
			admitted: admission,
			restored: true,
			expectedSessionId: SECOND_SESSION_ID,
		})
		console.log(`[P03] foreign-session refusal=${JSON.stringify(foreignRefusal)}`)
		expect(foreignRefusal).toContain("DIFFERENT session")
		// The second session cannot overwrite the colliding path either.
		let overwrite: unknown
		try {
			recordProductExecutableObligationAuthorization(dir, SECOND_SESSION_ID, {
				itemId: admission.itemId,
				oracleDigest: admission.oracleDigest,
				contractDigest: productExecutableObligationContractDigest(admission),
				recordSessionId: SECOND_SESSION_ID,
			})
		} catch (error) {
			overwrite = error
		}
		console.log(`[P03] second-session write=${overwrite instanceof Error ? overwrite.message : "ADOPTED/OVERWRITTEN"}`)
		expect(overwrite).toBeInstanceOf(Error)
		// The base session's bytes are untouched.
		expect(fs.readFileSync(BASE_AUTHORIZATION_PATH, "utf8")).toBe(before)
		// ACTIVATION_OUTCOME through the REAL attach seam: the second session's
		// activation is REFUSED and adopts no foreign authority.
		let activation: string
		try {
			const bound = await attachTaskWorkLedgerForStartedSession({
				sessionId: SECOND_SESSION_ID,
				objective: "Carry out the authorized engineering obligations and report what was observed.",
				mode: "act",
				sessionsDir: dir,
				workspaceRoots: [workspace],
				qualificationExecutor: manager(),
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				executableObligation: spec,
			} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
			activation = bound === null ? "refused" : "admitted"
			if (bound !== null) disposeTaskWorkLedgerBinding(SECOND_SESSION_ID)
		} catch (error) {
			activation = `refused: ${error instanceof Error ? error.message : String(error)}`
		}
		console.log(`[P03] ACTIVATION_OUTCOME=${activation}`)
		expect(activation.startsWith("refused")).toBe(true)
	}, 240_000)
})
