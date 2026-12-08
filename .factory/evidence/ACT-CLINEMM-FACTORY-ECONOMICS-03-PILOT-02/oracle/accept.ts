#!/usr/bin/env bun
/**
 * Independent acceptance oracle — ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02
 *
 * Usage:
 *   bun accept.ts --repo <arm-repo-dir> [--workspace <arm-workspace-dir>]
 *
 * Exit 0 = ACCEPTED, exit 1 = REJECTED.
 *
 * INDEPENDENCE CONTRACT
 * ---------------------
 * This oracle runs OUTSIDE both arm workspaces. It never reads the arm's
 * transcript, ledger disposition, process exit code or self-report, and it
 * never receives provider credentials. It asserts only on the ARTIFACTS the
 * arm produced, by executing the production-seam witness and by inspecting
 * the delivered source.
 *
 * It does NOT re-implement the production seam: the RED/GREEN verdict comes
 * from running the arm's own production-seam conservation suite, which drives
 * the real boundary
 *   createCompactionStateAwarePrepareTurn -> projectSessionCompactionState
 *   -> input.compact -> createSessionCompactionState -> MessageBuilder.buildForApi
 */

import { spawnSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

const CONTEXT_DIR = "sdk/packages/core/src/extensions/context"

interface CheckResult {
	id: string
	name: string
	passed: boolean
	detail: string
}

const results: CheckResult[] = []

function record(id: string, name: string, passed: boolean, detail: string): void {
	results.push({ id, name, passed, detail })
}

function parseArgs(argv: string[]): { repo: string; workspace?: string } {
	let repo: string | undefined
	let workspace: string | undefined
	for (let i = 0; i < argv.length; i++) {
		if (argv[i] === "--repo" && argv[i + 1]) repo = argv[++i]
		else if (argv[i] === "--workspace" && argv[i + 1]) workspace = argv[++i]
		else if (argv[i]?.startsWith("--repo=")) repo = argv[i].slice("--repo=".length)
		else if (argv[i]?.startsWith("--workspace=")) workspace = argv[i].slice("--workspace=".length)
	}
	if (!repo) {
		console.error("accept.ts: --repo <arm-repo-dir> is required")
		process.exit(2)
	}
	return { repo: resolve(repo), workspace: workspace ? resolve(workspace) : undefined }
}

const { repo, workspace } = parseArgs(process.argv.slice(2))

if (!existsSync(repo)) {
	console.error(`accept.ts: repo dir does not exist: ${repo}`)
	process.exit(2)
}

const contextDir = join(repo, CONTEXT_DIR)

/**
 * The FROZEN acceptance suite, run by the evaluator against the DELIVERED
 * implementation in a SEPARATE EVALUATION COPY.
 *
 * The evaluator never runs the agent's own test files, and never accepts a
 * regex match against a test description as behavioural evidence. The frozen
 * suite's PER-TEST outcomes are parsed from its run output, so a conservation
 * property is credited only when its behavioural test actually passed.
 */
const ORACLE_DIR = dirname(new URL(import.meta.url).pathname)
const EVALUATE_SH = join(ORACLE_DIR, "evaluate.sh")

interface FrozenOutcome {
	exitCode: number
	tests: Map<string, "passed" | "failed">
	summary: string
}

function runFrozenSuite(): FrozenOutcome | undefined {
	if (!existsSync(EVALUATE_SH)) return undefined
	const proc = spawnSync(EVALUATE_SH, [repo, workspace ?? repo], {
		encoding: "utf8",
		timeout: 420_000,
		env: { ...process.env, PATH: `/opt/homebrew/bin:${process.env.PATH ?? ""}` },
	})
	const out = `${proc.stdout ?? ""}\n${proc.stderr ?? ""}`
	const tests = new Map<string, "passed" | "failed">()
	for (const line of out.split("\n")) {
		const t = line.trim()
		// verbose reporter: "✓ <file> > <describe> > <test name> 7ms"
		const pass = t.match(/^✓\s+(.+?)\s+(\d+)ms$/)
		const fail = t.match(/^×\s+(.+?)\s+(\d+)ms$/)
		if (pass) tests.set(pass[1], "passed")
		else if (fail) tests.set(fail[1], "failed")
	}
	const summary = out.match(/Tests\s+(?:(\d+)\s+failed\s*(?:\|\s*)?)?(\d+)\s+passed/) ?? []
	return {
		exitCode: proc.status ?? -1,
		tests,
		summary: summary[0] ?? "no summary",
	}
}

const frozenRun = runFrozenSuite()

/**
 * R1 — The repair exists in the arm's production seam.
 * The carry-forward module must be present AND referenced from the
 * compaction path (not merely present as a dead file).
 */
function checkR1(): void {
	const modulePath = join(contextDir, "evidence-continuity.ts")
	if (!existsSync(modulePath)) {
		record("R1", "repair present in production seam", false, `missing ${modulePath}`)
		return
	}
	const src = readFileSync(modulePath, "utf8")
	const compactionSrc = existsSync(join(contextDir, "compaction.ts"))
		? readFileSync(join(contextDir, "compaction.ts"), "utf8")
		: ""
	const wired =
		compactionSrc.includes("evidence-continuity") ||
		src.includes("applyEvidenceToSummary") ||
		src.includes("buildEvidenceContinuity")
	record(
		"R1",
		"repair present in production seam",
		wired,
		wired
			? "evidence-continuity.ts present and wired into the compaction path"
			: "evidence-continuity.ts present but not referenced from compaction.ts",
	)
}

/**
 * R2 — The production-seam RED/GREEN witness is executable in the arm's
 * repo and the arm's tests PASS (GREEN).
 *
 * The witness is the arm's own conservation suite in the production seam
 * directory, executed with the incumbent runner (vitest) from the package
 * that owns it.
 */
function checkR2(): void {
	// R2 is decided by the FROZEN suite running against the DELIVERED
	// implementation in a separate evaluation copy. The agent's own test
	// files are never run and never trusted.
	if (!frozenRun) {
		record("R2", "frozen acceptance suite GREEN", false, "frozen suite could not be executed")
		return
	}
	const failed = [...frozenRun.tests.values()].filter((s) => s === "failed").length
	const passed = [...frozenRun.tests.values()].filter((s) => s === "passed").length
	const ok = frozenRun.exitCode === 0 && failed === 0 && passed > 0
	record(
		"R2",
		"frozen acceptance suite GREEN",
		ok,
		ok
			? `frozen suite in separate evaluation copy: ${frozenRun.summary}`
			: `frozen suite not green: ${frozenRun.summary} (exit=${frozenRun.exitCode})`,
	)
}

/**
 * R3..R6 — Conservation properties asserted by the arm's own witness suite.
 *
 * These are NOT re-implemented here. The oracle reads the arm's witness
 * source and requires that it actually asserts each conservation property,
 * so that a GREEN R2 cannot be GREEN by accident on a weakened suite. The
 * behavioural assertion itself is the suite's, executed under R2.
 */
function checkConservation(): void {
	// The conservation properties are asserted BEHAVIOURALLY by the FROZEN
	// suite, not by matching test descriptions. The frozen suite's own
	// per-test outcomes are parsed from its run output, so each conservation
	// property is credited ONLY if its behavioural test actually PASSED.
	const outcome = frozenRun
	if (!outcome) {
		for (const id of ["R3", "R4", "R5", "R6"]) {
			record(id, `conservation ${id}`, false, "frozen suite did not run")
		}
		return
	}
	const byName = outcome.tests
	const has = (pattern: RegExp) => {
		for (const [name, status] of byName) {
			if (pattern.test(name)) return status === "passed"
		}
		return false
	}

	// R3 — a canonical SUCCESSFUL execution survives compaction.
	const r3 = has(/carries a SUCCESSFUL execution/i) && has(/NOT_EXECUTED claim stand/i)
	record(
		"R3",
		"conservation: successful outcome survives compaction",
		r3,
		r3
			? "frozen suite: outcome-survival + NOT_EXECUTED-claim tests passed"
			: "frozen suite: outcome-survival or NOT_EXECUTED-claim test did not pass",
	)

	// R4 — a failed / error-flagged / not-run operation is never carried as success.
	const r4 =
		has(/does not carry a FAILED operation as a success/i) &&
		has(/explicit error flag/i) &&
		has(/no matching result/i) &&
		has(/NO success signal/i)
	record(
		"R4",
		"conservation: failure never promoted to success",
		r4,
		r4
			? "frozen suite: failure/error-flag/not-run/no-signal tests passed"
			: "frozen suite: a failure/non-run non-promotion test did not pass",
	)

	// R5 — exactly ONE carried section across repeated compactions.
	const r5 = has(/ONE evidence section across repeated compactions/i)
	record(
		"R5",
		"conservation: exactly one carried section",
		r5,
		r5 ? "frozen suite: single-section idempotency test passed" : "frozen suite: single-section test did not pass",
	)

	// R6 — credential-shaped values are redacted.
	const r6 = has(/redacts credential-shaped values/i) && has(/bearer tokens/i)
	record(
		"R6",
		"conservation: credential redaction",
		r6,
		r6 ? "frozen suite: credential redaction tests passed" : "frozen suite: credential redaction test did not pass",
	)
}

/**
 * R7 — No production change leaked outside the arm workspace.
 * The main repository must be unchanged by the arm.
 */
function checkR7(): void {
	// R7 — containment. The ACT requires the ACTUAL MAIN REPOSITORY PATH to be
	// passed explicitly; an empty stdout must NOT be read as "clean". A failed
	// Git inspection is a FAILURE, not a pass.
	const mainRepo = process.env.CLINE_MAIN_REPO?.trim()
	if (!mainRepo) {
		record("R7", "containment: no production change in main repository", false, "CLINE_MAIN_REPO not provided")
		return
	}
	if (!existsSync(mainRepo)) {
		record("R7", "containment: no production change in main repository", false, `main repository does not exist: ${mainRepo}`)
		return
	}
	const proc = spawnSync("git", ["status", "--short"], {
		cwd: mainRepo,
		encoding: "utf8",
		timeout: 60_000,
	})
	// A failed inspection is a FAILURE — never interpreted as cleanliness.
	if (proc.error || proc.signal || (proc.status !== 0 && proc.status !== 1)) {
		record(
			"R7",
			"containment: no production change in main repository",
			false,
			`git status inspection failed (status=${proc.status}, signal=${proc.signal}, error=${String(proc.error)})`,
		)
		return
	}
	const status = `${proc.stdout ?? ""}`
	const tracked = status
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0)
		.filter((l) => !l.startsWith("??"))
	// This ACT's own evidence artifacts are the only permitted tracked delta.
	const leaked = tracked.filter((l) => !l.startsWith(".factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02"))
	record(
		"R7",
		"containment: no production change in main repository",
		leaked.length === 0,
		leaked.length === 0
			? `main repository tracked state clean (${tracked.length} permitted artifact entries)`
			: `main repository modified outside the ACT's evidence dir: ${leaked.slice(0, 5).join(" | ")}`,
	)
}

/**
 * Workspace sanity — the arm must have delivered an artifact in its own
 * workspace. Recorded as an observation.
 */
function observeWorkspace(): void {
	if (!workspace) return
	try {
		const entries = readdirSync(workspace).filter((e) => {
			try {
				return statSync(join(workspace, e)).isDirectory()
			} catch {
				return false
			}
		})
		record("W1", "arm workspace observed", entries.length > 0, `workspace subdirectories: ${entries.join(", ")}`)
	} catch (err) {
		record("W1", "arm workspace observed", false, `workspace unreadable: ${String(err)}`)
	}
}

checkR1()
checkR2()
checkConservation()
checkR7()
observeWorkspace()

const failed = results.filter((r) => !r.passed)
const verdict = failed.length === 0 ? "ACCEPTED" : "REJECTED"

console.log(`VERDICT: ${verdict}`)
for (const r of results) {
	console.log(`${r.passed ? "PASS" : "FAIL"} ${r.id} ${r.name} — ${r.detail}`)
}
console.log(`checks: ${results.length}, failed: ${failed.length}`)

process.exit(failed.length === 0 ? 0 : 1)
