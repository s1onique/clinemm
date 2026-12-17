/**
 * ACT-CLINEMM-VTK-TOCA-01-C4 — C08/C02 RECOVERY ALLOWANCE (episode 2 / total 4).
 *
 * Requirement (C08/C02): genuine progress following exhaustion renews the
 * APPROPRIATE allowance (the replenishable per-episode allowance, NOT the
 * absolute run ceiling); stale, unchanged and presentation-only progress do
 * not; the actual 2/4 bounds and exhaustion hold; repeated attempts on an
 * unchanged state neither charge nor renew.
 *
 * Two independent executables produce the SAME ordered rows:
 *   - FORMAL_MODEL_VERIFIED: the byte-conserved model
 *     (vtk_toca.terminal-authority.dfy, sha256
 *     fab72cc5eeb1a21fac1c310cc5d62ed06370f54867cedf1597bce9787896cc1f) compiled
 *     with `dafny build --target:js` from a generated driver that `include`s the
 *     unchanged model and prints the canonical allowance row after each step.
 *   - REAL_PRODUCTION_SEAM (scripted rounds — NOT live): the REAL production
 *     execution-stagnation authority (`@cline/shared`: `foldExecutionRound`,
 *     `decideExecutionStagnation`, `applyExecutionStagnationDecision`) driven
 *     with the REAL production policy (`PRODUCTION_EXECUTION_STAGNATION_POLICY`
 *     from `@/sdk/cline-session-factory`: threshold 5, episode 2, total 4). The
 *     row is the ACTUAL accounting counters
 *     (`instructionsInjected` = episode, `runInstructionsInjected` = total)
 *     returned by the production functions.
 *
 * DECLARED ABSTRACT-EVENT -> PRODUCTION-MICROSTEP MAPPING:
 *   (init)                    <-> `createExecutionStagnationAccounting()`.
 *   Admit(1)                  <-> the admitted active run (owner context for
 *                                  detection/instruction); no expenditure.
 *   StagnationDetected(1)     <-> the unproductive streak REACHES the production
 *                                  policy threshold (`foldExecutionRound` over
 *                                  `threshold` unproductive `inspected` rounds).
 *                                  Detection only — no charge.
 *   RecoveryInstruction(1)    <-> at a reached threshold: `decideExecutionStagnation`
 *                                  then, when the decision is `inject`,
 *                                  `applyExecutionStagnationDecision` (charges
 *                                  episode+total, resets the streak). When the
 *                                  allowance is exhausted the decision is
 *                                  `allowance_exhausted` and NOTHING is charged.
 *   (stale/unchanged rounds)  <-> additional unproductive/unchanged rounds
 *                                  (`inspected`/`idle`/`failed`); the model
 *                                  represents them as a repeated
 *                                  RecoveryInstruction attempt that does not
 *                                  charge.
 *   RegisterObligation+RecordReceipt+Observe(1,j,j)
 *                            <-> a GENUINE productive round (`edited`):
 *                                  `foldExecutionRound` RESOLVES the recovery
 *                                  episode (episode counter -> 0) while
 *                                  CONSERVING the run-scoped ceiling.
 *
 * DECLARED ROW: `step|episode=<n>|total=<n>` where model episode =
 * `episodeConsumed` / production episode = `instructionsInjected`, and model
 * total = `totalConsumed` / production total = `runInstructionsInjected`.
 * DECLARED OWNER TOKEN: 1.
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
import { PRODUCTION_EXECUTION_STAGNATION_POLICY } from "@/sdk/cline-session-factory"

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
const SCENARIO_ALLOWANCE = "SCN_C08_RECOVERY_ALLOWANCE"
const STEPS = ["s0", "s1", "s2", "s3", "s4", "s5", "s6", "s7", "s8", "s9", "s10", "s11"] as const

interface AllowanceRow {
	readonly step: string
	readonly episode: number
	readonly total: number
}

const hexOf = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const canonicalRow = (r: AllowanceRow): string => `${r.step}|episode=${r.episode}|total=${r.total}`

function modelDriverSource(): string {
	return [
		`include "vtk_toca.terminal-authority.dfy"`,
		`method G(sc: string, id: string, st: State) {`,
		`  print sc, "|", id, "|episode=", st.episodeConsumed, "|total=", st.totalConsumed, "\\n";`,
		`}`,
		`method Main() {`,
		`  var e1 := [Admit(1)];`,
		`  var e2 := e1 + [StagnationDetected(1)];`,
		`  var e3 := e2 + [RecoveryInstruction(1)];`,
		`  var e4 := e3 + [RecoveryInstruction(1)];`,
		`  var e5 := e4 + [RecoveryInstruction(1)];`,
		`  var e6 := e5 + [RecoveryInstruction(1)];`,
		`  var e7 := e6 + [RegisterObligation(10, 5), RecordReceipt(10), Observe(1, 10, 10)];`,
		`  var e8 := e7 + [StagnationDetected(1), RecoveryInstruction(1)];`,
		`  var e9 := e8 + [RecoveryInstruction(1)];`,
		`  var e10 := e9 + [RegisterObligation(11, 6), RecordReceipt(11), Observe(1, 11, 11)];`,
		`  var e11 := e10 + [StagnationDetected(1), RecoveryInstruction(1)];`,
		`  G("${SCENARIO_ALLOWANCE}", "s0", Init());`,
		`  G("${SCENARIO_ALLOWANCE}", "s1", Run(Init(), e1));`,
		`  G("${SCENARIO_ALLOWANCE}", "s2", Run(Init(), e2));`,
		`  G("${SCENARIO_ALLOWANCE}", "s3", Run(Init(), e3));`,
		`  G("${SCENARIO_ALLOWANCE}", "s4", Run(Init(), e4));`,
		`  G("${SCENARIO_ALLOWANCE}", "s5", Run(Init(), e5));`,
		`  G("${SCENARIO_ALLOWANCE}", "s6", Run(Init(), e6));`,
		`  G("${SCENARIO_ALLOWANCE}", "s7", Run(Init(), e7));`,
		`  G("${SCENARIO_ALLOWANCE}", "s8", Run(Init(), e8));`,
		`  G("${SCENARIO_ALLOWANCE}", "s9", Run(Init(), e9));`,
		`  G("${SCENARIO_ALLOWANCE}", "s10", Run(Init(), e10));`,
		`  G("${SCENARIO_ALLOWANCE}", "s11", Run(Init(), e11));`,
		`}`,
		``,
	].join("\n")
}

let cachedModelRows: AllowanceRow[] | null = null

function runModelDriver(): AllowanceRow[] {
	if (cachedModelRows !== null) return cachedModelRows
	const actualModelSha = hexOf(readFileSync(MODEL))
	expect(actualModelSha).toBe(MODEL_SHA256)
	const work = mkdtempSync(join(tmpdir(), "toca-c4-c08-model-"))
	try {
		copyFileSync(MODEL, join(work, "vtk_toca.terminal-authority.dfy"))
		expect(readFileSync(join(work, "vtk_toca.terminal-authority.dfy"))).toEqual(readFileSync(MODEL))
		writeFileSync(join(work, "toca-c4-c08-driver.dfy"), modelDriverSource())
		const build = spawnSync(DAFNY, ["build", "--target:js", "toca-c4-c08-driver.dfy", "-o", "tocac4c08"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (build.status !== 0) {
			throw new Error(`model driver build failed: ${build.stdout ?? ""}${build.stderr ?? ""}`)
		}
		const exec = spawnSync(process.execPath, ["tocac4c08.js"], {
			cwd: work,
			encoding: "utf8",
			env: RUN_ENV,
			maxBuffer: 64 * 1024 * 1024,
		})
		if (exec.status !== 0) {
			throw new Error(`model driver execution failed: ${exec.stdout ?? ""}${exec.stderr ?? ""}`)
		}
		// STRICT row parse: unknown/malformed/out-of-order rows are REJECTED.
		const rows: AllowanceRow[] = []
		for (const rawLine of (exec.stdout ?? "").split(/\r?\n/)) {
			const line = rawLine.trim()
			if (line === "") continue
			const parts = line.split("|")
			if (parts.length !== 4) throw new Error(`model row malformed: ${line}`)
			const [scenario, step, episodePart, totalPart] = parts as [string, string, string, string]
			if (scenario !== SCENARIO_ALLOWANCE) throw new Error(`model row has unknown scenario: ${line}`)
			const e = /^episode=(\d+)$/.exec(episodePart)
			const t = /^total=(\d+)$/.exec(totalPart)
			if (!e || !t) throw new Error(`model row malformed: ${line}`)
			if (step !== STEPS[rows.length]) throw new Error(`model row step out of declared order: ${line}`)
			rows.push({ step, episode: Number(e[1]), total: Number(t[1]) })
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

type Accounting = ReturnType<typeof createExecutionStagnationAccounting>

function unproductiveRound(acc: Accounting): Accounting {
	return foldExecutionRound(acc, {
		productivity: "inspected",
		toolNames: ["read_file"],
		editAttempts: 0,
		successfulEdits: 0,
	})
}

function idleRound(acc: Accounting): Accounting {
	return foldExecutionRound(acc, {
		productivity: "idle",
		toolNames: [],
		editAttempts: 0,
		successfulEdits: 0,
	})
}

function productiveRound(acc: Accounting): Accounting {
	return foldExecutionRound(acc, {
		productivity: "edited",
		toolNames: ["edit_file"],
		editAttempts: 1,
		successfulEdits: 1,
	})
}

/** Drive the unproductive streak up to the REAL production threshold. */
function driveStreak(acc: Accounting): Accounting {
	let a = acc
	const threshold = Math.max(1, Math.floor(PRODUCTION_EXECUTION_STAGNATION_POLICY.unproductiveRoundThreshold))
	for (let i = 0; i < threshold; i += 1) a = unproductiveRound(a)
	return a
}

function rowOf(acc: Accounting, step: string): AllowanceRow {
	return { step, episode: acc.instructionsInjected, total: acc.runInstructionsInjected }
}

describe("ACT-CLINEMM-VTK-TOCA-01-C4 C08/C02 — recovery allowance (episode 2 / total 4)", () => {
	it("SCN_C08_RECOVERY_ALLOWANCE — 2/4 bounds, exhaustion, genuine progress renews episode only, non-qualifying progress does not", async () => {
		const model = runModelDriver()
		const rows: AllowanceRow[] = []
		const decisions: Array<{ step: string; decision: string }> = []
		const policy = PRODUCTION_EXECUTION_STAGNATION_POLICY
		expect(policy.maxRecoveryInstructions).toBe(2)
		expect(policy.maxTotalRecoveryInstructions).toBe(4)

		let acc: Accounting = createExecutionStagnationAccounting()
		const push = (step: string): void => {
			rows.push(rowOf(acc, step))
		}

		// s0 — accounting initial (Init): 0/0.
		expect(acc.instructionsInjected).toBe(0)
		expect(acc.runInstructionsInjected).toBe(0)
		push("s0")

		// s1 — Admit(1): the admitted active run (owner context); no expenditure.
		push("s1")

		// s2 — StagnationDetected(1): the streak REACHES the production threshold.
		acc = driveStreak(acc)
		const d2 = decideExecutionStagnation(acc, policy)
		decisions.push({ step: "s2", decision: d2.kind })
		expect(d2.kind).toBe("inject")
		push("s2")

		// s3 — RecoveryInstruction(1): inject → episode 1, total 1.
		{
			const d = decideExecutionStagnation(acc, policy)
			expect(d.kind).toBe("inject")
			acc = applyExecutionStagnationDecision(acc, d)
		}
		expect(acc.instructionsInjected).toBe(1)
		expect(acc.runInstructionsInjected).toBe(1)
		push("s3")

		// s4 — RecoveryInstruction(1): second charge → episode 2 (episode bound).
		acc = driveStreak(acc)
		{
			const d = decideExecutionStagnation(acc, policy)
			decisions.push({ step: "s4", decision: d.kind })
			expect(d.kind).toBe("inject")
			acc = applyExecutionStagnationDecision(acc, d)
		}
		expect(acc.instructionsInjected).toBe(2)
		expect(acc.runInstructionsInjected).toBe(2)
		push("s4")

		// s5 — third attempt: episode allowance EXHAUSTED → allowance_exhausted,
		// nothing charged (2/2).
		acc = driveStreak(acc)
		{
			const d = decideExecutionStagnation(acc, policy)
			decisions.push({ step: "s5", decision: d.kind })
			expect(d.kind).toBe("allowance_exhausted")
			acc = applyExecutionStagnationDecision(acc, d)
		}
		expect(acc.instructionsInjected).toBe(2)
		expect(acc.runInstructionsInjected).toBe(2)
		push("s5")

		// s6 — STALE / UNCHANGED / PRESENTATION-ONLY rounds do NOT renew: the
		// episode debt survives and the decision stays exhausted.
		acc = unproductiveRound(acc)
		acc = idleRound(acc)
		acc = unproductiveRound(acc)
		{
			const d = decideExecutionStagnation(acc, policy)
			decisions.push({ step: "s6", decision: d.kind })
			expect(d.kind).toBe("allowance_exhausted")
		}
		expect(acc.instructionsInjected).toBe(2)
		expect(acc.runInstructionsInjected).toBe(2)
		push("s6")

		// s7 — GENUINE progress (edited round) RESOLVES the episode: episode → 0,
		// run ceiling CONSERVED (total stays 2).
		acc = productiveRound(acc)
		expect(acc.instructionsInjected).toBe(0)
		expect(acc.runInstructionsInjected).toBe(2)
		push("s7")

		// s8 — fresh episode after renewal: inject → episode 1, total 3.
		acc = driveStreak(acc)
		{
			const d = decideExecutionStagnation(acc, policy)
			decisions.push({ step: "s8", decision: d.kind })
			expect(d.kind).toBe("inject")
			acc = applyExecutionStagnationDecision(acc, d)
		}
		expect(acc.instructionsInjected).toBe(1)
		expect(acc.runInstructionsInjected).toBe(3)
		push("s8")

		// s9 — second charge of the renewed episode → episode 2, total 4
		// (absolute ceiling reached).
		acc = driveStreak(acc)
		{
			const d = decideExecutionStagnation(acc, policy)
			decisions.push({ step: "s9", decision: d.kind })
			expect(d.kind).toBe("inject")
			acc = applyExecutionStagnationDecision(acc, d)
		}
		expect(acc.instructionsInjected).toBe(2)
		expect(acc.runInstructionsInjected).toBe(4)
		push("s9")

		// s10 — genuine progress again: episode → 0, run ceiling conserved at 4.
		acc = productiveRound(acc)
		expect(acc.instructionsInjected).toBe(0)
		expect(acc.runInstructionsInjected).toBe(4)
		push("s10")

		// s11 — attempt after renewal: the ABSOLUTE run ceiling (4) blocks the
		// injection → allowance_exhausted, nothing charged (0/4).
		acc = driveStreak(acc)
		{
			const d = decideExecutionStagnation(acc, policy)
			decisions.push({ step: "s11", decision: d.kind })
			expect(d.kind).toBe("allowance_exhausted")
			acc = applyExecutionStagnationDecision(acc, d)
		}
		expect(acc.instructionsInjected).toBe(0)
		expect(acc.runInstructionsInjected).toBe(4)
		push("s11")

		expect(rows.map(canonicalRow)).toEqual(model.map(canonicalRow))
		expect([...new Set(rows.map(canonicalRow))].length).toBe(rows.length)

		// eslint-disable-next-line no-console
		console.log(
			`TOCA_C4_C08_RESULT ${JSON.stringify({
				scenario: SCENARIO_ALLOWANCE,
				model: model.map(canonicalRow),
				prod: rows.map(canonicalRow),
				decisions,
				evidenceClass: "REAL_PRODUCTION_SEAM",
				modelSha256: hexOf(readFileSync(MODEL)),
				bridgeSha256: hexOf(readFileSync(fileURLToPath(import.meta.url))),
			})}`,
		)
	}, 120_000)
})
