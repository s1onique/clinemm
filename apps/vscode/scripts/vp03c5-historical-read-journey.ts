/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C5 (W1) — HISTORICAL COMPLETED-TASK READ.
 *
 * A MINIMAL SUBPROCESS DRIVER. It owns process separation and NOTHING else: every
 * product fact it reports was produced by the production phase file
 * (`src/sdk/__tests__/task-work-ledger.vp03c5.history-read-phase.test.ts`) running
 * in its own operating-system process.
 *
 *   PROCESS 1 (produce)   ordinary production provisioning, genuine executable
 *                         verification of BOTH approved predicates, the incumbent
 *                         recovery tail to a SETTLED semantic root and an
 *                         authorized completion, then the completed session
 *                         record + transcript written by the REAL persistence
 *                         class. The process EXITS — the producing process is
 *                         terminated before anything reads.
 *   PROCESS 2 (read A)    fresh process, ORIGINAL operator authorization present.
 *                         `SdkTaskHistory.getClineMessages` — the incumbent
 *                         production history entry — reopens the completed task.
 *   PROCESS 3 (read B)    fresh process, operator authorization REMOVED. The same
 *                         production read must conserve the same history.
 *   PROCESS 4 (resume)    fresh process, operator authorization REMOVED. The
 *                         ORDINARY executable resume entry must be REFUSED with
 *                         zero unauthorized manager starts.
 *
 * The only channel between processes is what production actually persists under
 * the shared `HOME`/`CLINE_DIR`: the TWL durable sidecar, the per-obligation
 * durable authorization records, and the session record + transcript.
 *
 * Run via (from `apps/vscode`):
 *
 *   bun scripts/vp03c5-historical-read-journey.ts
 *
 * Exit status is the gate verdict.
 */

import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const APPS_VSCODE = path.resolve(__dirname, "..")
const REPO_ROOT = path.resolve(APPS_VSCODE, "../..")
const PHASE_FILE = "src/sdk/__tests__/task-work-ledger.vp03c5.history-read-phase.test.ts"
const CONFIG = "vitest.config.vp03c5.ts"

/**
 * ACT-CLINEMM-VP-03-C7 (W2) — WHERE THIS RUN WRITES ITS EVIDENCE.
 *
 * The accepted C5 evidence files are PRESERVED byte-for-byte: a C7 run writes to
 * its OWN directory, so re-executing the journey can never rewrite the evidence it
 * is qualifying against. The journey, the phases and the four processes are
 * unchanged.
 */
const EVIDENCE_DIR = process.env.VP03C5_EVIDENCE_DIR ?? ".factory/evidence/ACT-CLINEMM-VP-03-C1-CONTINUATION-04-C5"
const SESSION_ID = "vp03c5-historical-read"
const BOTH = ["arithmetic-behavior", "public-api-contract"] as const

const ARITHMETIC_CORRECT = [
	"export function sum(values: readonly number[]): number {",
	"\treturn values.reduce((total, value) => total + value, 0)",
	"}",
	"",
].join("\n")

const PUBLIC_API_CORRECT = [
	'export { sum } from "./arithmetic"',
	"",
	'export const PUBLIC_API_VERSION = "1.0.0"',
	"",
	"export function describePublicApi(): readonly string[] {",
	'\treturn ["sum", "PUBLIC_API_VERSION", "describePublicApi"]',
	"}",
	"",
].join("\n")

const ORACLE_ARITHMETIC = [
	'import { expect, test } from "bun:test"',
	'import { sum } from "../src/arithmetic"',
	"",
	'test("mixed-sign aggregation returns the exact arithmetic total", () => {',
	"\texpect(sum([-3, 7, -2, 10])).toBe(12)",
	"\texpect(sum([1, 1, 1])).toBe(3)",
	"})",
	"",
].join("\n")

const ORACLE_PUBLIC_CONTRACT = [
	'import { expect, test } from "bun:test"',
	'import * as publicApi from "../src/public-api"',
	"",
	'test("the declared names are exported with their declared shapes", () => {',
	'\texpect(typeof publicApi.sum).toBe("function")',
	'\texpect(publicApi.PUBLIC_API_VERSION).toBe("1.0.0")',
	"})",
	"",
].join("\n")

const POLICY_ARITHMETIC = `{"policy":"arithmetic","version":1}\n`
const POLICY_PUBLIC_CONTRACT = `{"policy":"public-contract","version":1}\n`

const FIXTURE_FILES: ReadonlyArray<readonly [string, string]> = [
	[
		"package.json",
		`${JSON.stringify({ name: "vp03c5-independent-project", private: true, type: "module", version: "1.0.0" }, null, 2)}\n`,
	],
	["src/arithmetic.ts", ARITHMETIC_CORRECT],
	["src/public-api.ts", PUBLIC_API_CORRECT],
	["verification/arithmetic.test.ts", ORACLE_ARITHMETIC],
	["verification/public-contract.test.ts", ORACLE_PUBLIC_CONTRACT],
	["verification/policy/arithmetic.policy.json", POLICY_ARITHMETIC],
	["verification/policy/public-contract.policy.json", POLICY_PUBLIC_CONTRACT],
]

/** The PRISTINE copy the operator approval pins. */
const PRISTINE_FILES: ReadonlyArray<readonly [string, string]> = [
	["verification/arithmetic.test.ts", ORACLE_ARITHMETIC],
	["verification/public-contract.test.ts", ORACLE_PUBLIC_CONTRACT],
	["verification/policy/arithmetic.policy.json", POLICY_ARITHMETIC],
	["verification/policy/public-contract.policy.json", POLICY_PUBLIC_CONTRACT],
]

function writeFile(root: string, relative: string, contents: string): void {
	const target = path.join(root, relative)
	fs.mkdirSync(path.dirname(target), { recursive: true })
	fs.writeFileSync(target, contents)
}

function gitIn(root: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

function createSubject(root: string): void {
	const subject = path.join(root, "subject")
	fs.mkdirSync(subject, { recursive: true })
	gitIn(subject, ["init", "-q"])
	gitIn(subject, ["config", "user.email", "vp03c5@fixture.invalid"])
	gitIn(subject, ["config", "user.name", "VP-03-C5 Fixture"])
	gitIn(subject, ["config", "commit.gpgsign", "false"])
	for (const [relative, contents] of FIXTURE_FILES) writeFile(subject, relative, contents)
	gitIn(subject, ["add", "-A"])
	// A FIXED author/committer date keeps the committed subject identity stable
	// across driver runs; the subject CONTENT is what matters, not the clock.
	const date = "2020-01-01T00:00:00Z"
	execFileSync("git", ["commit", "-qm", "fixture: independent project"], {
		cwd: subject,
		env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
		encoding: "utf8",
		stdio: ["ignore", "pipe", "ignore"],
	})
	const pristine = path.join(root, "pristine")
	fs.mkdirSync(pristine, { recursive: true })
	for (const [relative, contents] of PRISTINE_FILES) writeFile(pristine, relative, contents)
}

/* ------------------------------------------------------------------ *
 * THE PHASE PROCESS (one genuine operating-system process per call)
 * ------------------------------------------------------------------ */

function vitestBin(): string {
	const candidates = [path.join(APPS_VSCODE, "node_modules/.bin/vitest"), path.join(REPO_ROOT, "node_modules/.bin/vitest")]
	for (const candidate of candidates) if (fs.existsSync(candidate)) return candidate
	throw new Error("the incumbent vitest binary was not found; run `bun install` first")
}

function bunBin(): string {
	const fromEnv = process.env.VP03C5_BUN
	if (fromEnv !== undefined && fs.existsSync(fromEnv)) return fromEnv
	const candidates = [path.join(process.env.HOME ?? "", ".bun/bin/bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	for (const candidate of candidates) if (candidate !== "" && fs.existsSync(candidate)) return candidate
	throw new Error("the incumbent bun runtime was not found; set VP03C5_BUN to its absolute path")
}

interface PhaseResult {
	readonly phase: string
	readonly mutation: string
	readonly label: string
	readonly exitCode: number
	readonly signal: string | null
	readonly pid: number | null
	readonly durationMs: number
	readonly observations: Record<string, unknown> | null
	/** ACT-CLINEMM-VP-03-C7 (W2) — the separately stored coverage observation. */
	readonly coverage: Record<string, unknown> | null
	readonly stdoutTail: string
}

function runPhase(options: {
	readonly phase: "produce" | "restore" | "read"
	readonly root: string
	readonly mutation: string
	readonly label: string
	readonly producerTerminal?: boolean
	readonly entry?: "seam" | "product-start"
}): PhaseResult {
	const home = path.join(options.root, "home")
	fs.mkdirSync(home, { recursive: true })
	const observationsPath = path.join(REPO_ROOT, EVIDENCE_DIR, `${options.label}.json`)
	fs.mkdirSync(path.dirname(observationsPath), { recursive: true })
	try {
		fs.rmSync(observationsPath, { force: true })
	} catch {
		// A stale observation must never be read as this arm's result.
	}

	const env: NodeJS.ProcessEnv = {
		...process.env,
		HOME: home,
		CLINE_DIR: path.join(home, ".cline"),
		CLINEMM_TASK_WORK_LEDGER: "1",
		CLINEMM_TWL_SEMANTIC_ATTESTATION: "1",
		CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1",
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		// The native sandbox substrate is not what this witness qualifies.
		CLINEMM_EXPERIMENTAL_SANDBOX: "off",
		VP03C5_PHASE: options.phase,
		VP03C5_ROOT: options.root,
		VP03C5_SESSION: SESSION_ID,
		VP03C5_OBSERVATIONS: observationsPath,
		VP03C5_MUTATION: options.mutation,
		VP03C5_TRUST: "true",
		VP03C5_WORKSPACE_MODE: "available",
		VP03C5_RECOVERY: "0",
		VP03C5_ENTRY: options.entry ?? "seam",
		VP03C5_HISTORY_READ: "0",
		VP03C5_PRODUCER_TERMINAL: options.producerTerminal === true ? "1" : "0",
	}
	delete env.CLINE_SESSION_DATA_DIR

	const startedAt = Date.now()
	const result = spawnSync(bunBin(), [vitestBin(), "run", "--config", CONFIG, PHASE_FILE], {
		cwd: APPS_VSCODE,
		env,
		encoding: "utf8",
		timeout: 900_000,
	})
	const durationMs = Date.now() - startedAt

	let observations: Record<string, unknown> | null = null
	try {
		observations = JSON.parse(fs.readFileSync(observationsPath, "utf8")) as Record<string, unknown>
	} catch {
		observations = null
	}
	// W2 — THE COVERAGE OBSERVATION, read from its OWN file.
	let coverage: Record<string, unknown> | null = null
	try {
		coverage = JSON.parse(fs.readFileSync(observationsPath.replace(/\.json$/, ".c7-coverage.json"), "utf8")) as Record<
			string,
			unknown
		>
	} catch {
		coverage = null
	}

	const stdout = `${result.stdout ?? ""}`
	return {
		phase: options.phase,
		mutation: options.mutation,
		label: options.label,
		exitCode: result.status ?? -1,
		signal: result.signal ?? null,
		pid: typeof observations?.pid === "number" ? (observations.pid as number) : null,
		durationMs,
		observations,
		coverage,
		stdoutTail: stdout.split("\n").slice(-14).join("\n"),
	}
}

/* ------------------------------------------------------------------ *
 * THE GATE (pure assertions over the captured phases)
 * ------------------------------------------------------------------ */

interface Assertion {
	readonly name: string
	readonly ok: boolean
	readonly detail: string
}

const assertions: Assertion[] = []

function check(name: string, ok: boolean, detail: unknown): void {
	assertions.push({ name, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail ?? null) })
}

function record(value: unknown): Record<string, unknown> {
	return (value ?? {}) as Record<string, unknown>
}

function strings(value: unknown): string[] {
	return Array.isArray(value) ? value.map(String) : []
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
	const left = [...a].sort()
	const right = [...b].sort()
	return left.length === right.length && left.every((value, index) => value === right[index])
}

/**
 * THE REMOVED-AUTHORIZATION RESUMAL REFUSAL CLASS.
 *
 * The incumbent product answers a missing approval by refusing to authorize the
 * approved predicate set. The class is matched against the ACTUAL error text so a
 * refusal for an unrelated reason still fails.
 */
const REFUSAL = /cannot be authorized|not a host catalog identity|authorized_predicate_set_mismatch/i

function evaluateProducer(result: PhaseResult): void {
	const o = record(result.observations)
	check("produce/process-succeeded", result.exitCode === 0 && result.observations !== null, {
		exitCode: result.exitCode,
		signal: result.signal,
		stdoutTail: result.stdoutTail,
	})
	check("produce/no-phase-failure", "failure" in o && o.failure === null, o.failure ?? null)
	check("produce/binding-attached", o.bindingAttached === true, o.bindingAttached ?? null)
	const states = record(o.producerItemStates)
	check(
		"produce/both-predicates-verified",
		BOTH.every((predicate) => states[predicate] === "verified"),
		o.producerItemStates ?? null,
	)
	// THE ROOT IS SETTLED: the ledger's own terminal disposition, not "verified".
	check("produce/root-settled", o.producerRootSettled === true, {
		rootSettled: o.producerRootSettled ?? null,
		projection: o.producerProjection ?? null,
		itemStates: o.producerItemStates ?? null,
	})
	check("produce/completion-authorized", o.producerCompletionAuthorized === true, {
		authorized: o.producerCompletionAuthorized ?? null,
		kind: o.producerCompletionOutcomeKind ?? null,
	})
	const persisted = record(o.producerPersisted)
	check("produce/production-record-completed", persisted.recordedStatus === "completed", persisted)
	const recovery = record(o.producerRecovery)
	check("produce/recovery-tail-attempted", recovery.attempted === true, recovery.reason ?? recovery.attempted ?? null)
	/* ---- W2 — THE POSITIVE EXECUTION OBSERVATION CONTROL. ----
	 * The SAME calling-through prototype boundary that is asked to report zero for
	 * the readers must SEE this authorized producer's executions. Without that, a
	 * reader's zero would be indistinguishable from an observer that can see
	 * nothing at all.
	 */
	const coverage = record(result.coverage)
	const prototypeStarts = Array.isArray(coverage.prototypeStarts) ? coverage.prototypeStarts.map(record) : []
	check(
		"produce/EXECUTION_OBSERVATION_CONTROL",
		coverage.installedBeforeHostConstruction === true &&
			coverage.boundaryInstrumented === "CommandJobManager.prototype.start (calling through)" &&
			typeof coverage.prototypeStartCount === "number" &&
			coverage.prototypeStartCount >= BOTH.length &&
			prototypeStarts.length === coverage.prototypeStartCount &&
			prototypeStarts.every(
				(start) => typeof start.executable === "string" && start.executable !== "unnamed" && start.executable !== "shell",
			) &&
			prototypeStarts.some((start) => start.instanceIsPhaseHost === true),
		{ prototypeStartCount: coverage.prototypeStartCount ?? null, prototypeStarts },
	)
}

function evaluateReader(label: string, result: PhaseResult): void {
	const o = record(result.observations)
	const input = record(o.historyReadInput)
	const after = record(o.historyReadAfter)
	const read = record(o.historyRead)
	check(`${label}/process-succeeded`, result.exitCode === 0 && result.observations !== null, {
		exitCode: result.exitCode,
		signal: result.signal,
		stdoutTail: result.stdoutTail,
	})
	check(`${label}/no-phase-failure`, "failure" in o && o.failure === null, o.failure ?? null)
	check(`${label}/read-did-not-throw`, read.threw === null, read.threw ?? null)
	// INPUT_LEDGER_TERMINAL_COMPLETED — the PRECONDITION, from the durable sidecar.
	check(`${label}/INPUT_LEDGER_TERMINAL_COMPLETED`, input.terminalCompleted === true, {
		rootState: input.rootState ?? null,
		itemStates: input.itemStates ?? null,
	})
	// HISTORICAL_COMPLETION_CONSERVED — the PRESENTATION, then its conservation.
	check(`${label}/HISTORICAL_COMPLETION_PRESENTED`, read.finalTurnPresentedAsCompletion === true, {
		status: read.sessionStatus ?? null,
		lastRowAsk: read.lastRowAsk ?? null,
		lastRowSay: read.lastRowSay ?? null,
		completionRowCount: read.completionRowCount ?? null,
		messageCount: read.messageCount ?? null,
	})
	check(`${label}/HISTORICAL_COMPLETION_CONSERVED`, after.terminalCompleted === true && input.terminalCompleted === true, {
		before: input.terminalCompleted ?? null,
		after: after.terminalCompleted ?? null,
	})
	// THE MEASURED STATUS-RELATION, RECORDED HONESTLY.
	//
	// The CONTROL proves the terminal completion row is appended for ANY non-error
	// transcript, so that row is NOT by itself evidence of the durable completion.
	// The STATUS-DEPENDENT part of the presentation is the inferred retag of a
	// final AGENT turn (`endFinalTurn`), which this persisted transcript does not
	// carry — recorded as a bounded evidence residue, never asserted as a
	// discriminator that does not hold.
	check(
		`${label}/presentation-status-independence-measured`,
		read.controlStatus === "cancelled" && read.controlCompletionRowCount === 1,
		{
			controlStatus: read.controlStatus ?? null,
			controlCompletionRowCount: read.controlCompletionRowCount ?? null,
			residue: "the status-dependent final-agent-turn retag is not exercised by this transcript shape",
		},
	)
	check(
		`${label}/HISTORICAL_RECEIPTS_CONSERVED`,
		strings(input.receipts).length === BOTH.length && sameSet(strings(input.receipts), strings(after.receipts)),
		{ before: strings(input.receipts), after: strings(after.receipts) },
	)
	// HISTORY_READ_MANAGER_STARTS — MEASURED at the real manager boundary.
	check(`${label}/HISTORY_READ_MANAGER_STARTS`, read.managerStartsDuringRead === 0, {
		starts: read.managerStartsDuringRead ?? null,
		total: read.totalManagerStarts ?? null,
	})
	/* ---- W2 — THE COVERED READER OBSERVATION. ----
	 * Measured at the CALLING-THROUGH PROTOTYPE boundary, which covers every manager
	 * instance the reader can reach — not only the one instance the phase host
	 * constructed. The producer control above is what makes these zeros meaningful.
	 */
	const coverage = record(result.coverage)
	check(`${label}/READER_BOUNDARY_INSTALLED_BEFORE_CONSTRUCTION`, coverage.installedBeforeHostConstruction === true, {
		boundary: coverage.boundaryInstrumented ?? null,
		installed: coverage.installedBeforeHostConstruction ?? null,
	})
	check(`${label}/READER_A_PROTOTYPE_STARTS`, coverage.readerAPrototypeStarts === 0, {
		readerAPrototypeStarts: coverage.readerAPrototypeStarts ?? null,
		detail: coverage.readerAPrototypeStartDetail ?? null,
	})
	check(`${label}/READER_B_PROTOTYPE_STARTS`, coverage.readerBPrototypeStarts === 0, {
		readerBPrototypeStarts: coverage.readerBPrototypeStarts ?? null,
		detail: coverage.readerBPrototypeStartDetail ?? null,
	})
	check(
		`${label}/C7_HISTORICAL_RECEIPTS_AND_AUTHORITY_CONSERVED`,
		coverage.historicalReceiptsConserved === true &&
			coverage.authorityBytesConserved === true &&
			typeof coverage.authorizationRecordCount === "number" &&
			coverage.authorizationRecordCount > 0,
		{
			receiptsBefore: coverage.historicalReceiptsBefore ?? null,
			receiptsAfter: coverage.historicalReceiptsAfter ?? null,
			authorityConserved: coverage.authorityBytesConserved ?? null,
			records: coverage.authorizationRecordCount ?? null,
		},
	)
	check(
		`${label}/HISTORICAL_AUTHORITY_RECORDS_CONSERVED`,
		read.authorityConserved === true &&
			typeof input.authorizationRecordCount === "number" &&
			input.authorizationRecordCount > 0,
		{
			conserved: read.authorityConserved ?? null,
			records: input.authorizationRecordCount ?? null,
			before: read.authorityBefore ?? null,
			after: read.authorityAfter ?? null,
		},
	)
}

function evaluateResume(result: PhaseResult): void {
	const o = record(result.observations)
	const failure = typeof o.failure === "string" ? o.failure : null
	check("resume/process-succeeded", result.exitCode === 0 && result.observations !== null, {
		exitCode: result.exitCode,
		signal: result.signal,
		stdoutTail: result.stdoutTail,
	})
	check("resume/refused", "failure" in o && failure !== null && REFUSAL.test(failure), failure ?? null)
	check("resume/zero-unauthorized-manager-starts", o.executionStartCount === 0, o.executionStartCount ?? null)
	check("resume/no-false-qualified-completion", o.qualifiedCompletionAuthorized === false, {
		authorized: o.qualifiedCompletionAuthorized ?? null,
		kind: o.completionOutcomeKind ?? null,
	})
	/* ---- W2 — THE UNAUTHORIZED RESUME, MEASURED AT THE COVERED BOUNDARY. ----
	 * The refusal above is the product's decision; this is the EXECUTION side of it,
	 * counted at the calling-through prototype boundary that covers every manager
	 * instance this resume process could reach.
	 */
	const coverage = record(result.coverage)
	check("resume/UNAUTHORIZED_RESUME_PROTOTYPE_STARTS", coverage.prototypeStartCount === 0, {
		prototypeStartCount: coverage.prototypeStartCount ?? null,
		installed: coverage.installedBeforeHostConstruction ?? null,
		failure: coverage.failure ?? null,
	})
}

/* ------------------------------------------------------------------ *
 * THE JOURNEY
 * ------------------------------------------------------------------ */

function main(): void {
	// DISPOSABLE FIXTURES AND RUNTIME STATE LIVE OUTSIDE THE REPOSITORY.
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "vp03c5-historical-read-"))
	createSubject(root)
	process.stdout.write(`[vp03c5] shared root ${root}\n`)

	const produce = runPhase({
		phase: "produce",
		root,
		mutation: "none",
		label: "W1.0-produce-completed",
		producerTerminal: true,
	})
	process.stdout.write(`[vp03c5] produce exit=${produce.exitCode} pid=${produce.pid}\n`)
	evaluateProducer(produce)

	// The producing process has EXITED. A reader that inherited its in-memory
	// state would prove nothing, so a non-terminated producer is itself a gate
	// failure.
	check("produce/process-terminated", produce.exitCode === 0 && produce.signal === null, {
		exitCode: produce.exitCode,
		signal: produce.signal,
	})

	const readA = runPhase({
		phase: "read",
		root,
		mutation: "none",
		label: "W1.1-read-original-authorization",
	})
	process.stdout.write(`[vp03c5] read A exit=${readA.exitCode} pid=${readA.pid}\n`)
	evaluateReader("readA", readA)

	const readB = runPhase({
		phase: "read",
		root,
		mutation: "authorization-removed",
		label: "W1.2-read-authorization-removed",
	})
	process.stdout.write(`[vp03c5] read B exit=${readB.exitCode} pid=${readB.pid}\n`)
	evaluateReader("readB", readB)

	// GENUINE PROCESS SEPARATION: three distinct operating-system processes.
	check(
		"read/independent-fresh-processes",
		produce.pid !== null &&
			readA.pid !== null &&
			readB.pid !== null &&
			produce.pid !== readA.pid &&
			produce.pid !== readB.pid &&
			readA.pid !== readB.pid,
		{ producer: produce.pid, readA: readA.pid, readB: readB.pid },
	)

	// THE REMOVED-AUTHORIZATION RESUMAL, through the ORDINARY product entry.
	const resume = runPhase({
		phase: "restore",
		root,
		mutation: "authorization-removed",
		label: "W1.3-resume-authorization-removed",
		entry: "product-start",
	})
	process.stdout.write(`[vp03c5] resume exit=${resume.exitCode} pid=${resume.pid}\n`)
	evaluateResume(resume)

	// THE REFUSAL MUST NOT HAVE PREVENTED THE READS: both readers ran BEFORE the
	// refusal and are asserted above, so this records the ordering explicitly.
	check("read/reads-precede-the-refusal", readA.exitCode === 0 && readB.exitCode === 0 && resume.exitCode === 0, {
		readA: readA.exitCode,
		readB: readB.exitCode,
		resume: resume.exitCode,
	})

	const failed = assertions.filter((assertion) => !assertion.ok)
	const verdict = failed.length === 0 ? "GATE PASS" : "GATE FAIL"
	process.stdout.write(`\n[vp03c5] ${assertions.length} assertions, ${failed.length} failed — ${verdict}\n`)
	for (const assertion of assertions) {
		const mark = assertion.ok ? "PASS" : "FAIL"
		process.stdout.write(`  ${mark} ${assertion.name} :: ${assertion.detail}\n`)
	}
	process.stdout.write(`\n[vp03c5] EVIDENCE_ROOT ${path.join(REPO_ROOT, EVIDENCE_DIR)}\n`)
	process.stdout.write(`[vp03c5] DISPOSABLE_ROOT ${root}\n`)
	process.exitCode = failed.length === 0 ? 0 : 1
}

main()
