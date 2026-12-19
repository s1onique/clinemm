/**
 * ACT-CLINEMM-VE-BRQ-01 — W2 REAL-SEAM FEASIBILITY PROBE.
 *
 * WHAT THIS IS: a bounded, disposable recon witness that drives the incumbent
 * production producer `runCommittedSubjectQualification` (and its parser
 * `parseCommittedSubjectCheckResult` / validator
 * `validateCommittedSubjectQualificationEvidence`) against small disposable
 * git fixtures created in the OS temp directory.
 *
 * WHAT THIS IS NOT: it is not a BRQ classifier, not a production delta, and not
 * live operator qualification. Evidence class: SYNTHETIC_REAL /
 * REAL_PRODUCTION_SEAM. The canonical repository is never modified; every
 * fixture is a temp git repository removed at the end.
 *
 * For each witness the probe records: the producer's outcome/cause, the terminal
 * execution observation, the parsed check counts, and a probe-side RAW
 * observation of the JUnit XML artifact (test-case names and failure message
 * attributes) so that BRQ-01 can determine whether case-level identity and
 * failure signatures are available at the real seam.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { CommandJobManager } from "../../../../apps/vscode/src/sdk/command-job-manager"
import {
	defineCommittedSubjectCheck,
	parseCommittedSubjectCheckResult,
	runCommittedSubjectQualification,
	validateCommittedSubjectQualificationEvidence,
} from "../../../../apps/vscode/src/sdk/task-work-ledger/committed-subject-qualification"

const BUN_EXECUTABLE = process.execPath

/** The committed module under test: correct addition. */
const CORRECT_ADD = "export function add(left: number, right: number): number {\n\treturn left + right\n}\n"

const TEST_HEADER = 'import { expect, test } from "bun:test"\nimport { add } from "../src/calc"\n\n'

/** Three committed tests that PASS against CORRECT_ADD. */
const PASSING_TESTS = [
	'test("adds", () => {\n\texpect(add(2, 3)).toBe(5)\n})\n',
	'test("adds negatives", () => {\n\texpect(add(-2, -3)).toBe(-5)\n})\n',
	'test("adds zero", () => {\n\texpect(add(0, 0)).toBe(0)\n})\n',
].join("\n")

/** One committed test that FAILS against CORRECT_ADD (the "baseline defect"). */
const BASELINE_FAILING_TEST = 'test("legacy defect", () => {\n\texpect(add(2, 2)).toBe(5)\n})\n'

/** Same case identity, DIFFERENT failure signature (different assertion). */
const CHANGED_SIGNATURE_FAILING_TEST = 'test("legacy defect", () => {\n\texpect("alpha").toBe("beta")\n})\n'

/** The same defect FIXED plus a NEW distinct failing case. */
const FIXED_LEGACY_AND_NEW_DEFECT = [
	'test("legacy defect", () => {\n\texpect(add(2, 2)).toBe(4)\n})\n',
	'test("new defect", () => {\n\texpect(add(1, 1)).toBe(3)\n})\n',
].join("\n")

const SKIPPED_FAILING_TEST = 'test.skip("legacy defect", () => {\n\texpect(add(2, 2)).toBe(5)\n})\n'

const SYNTAX_ERROR_TEST = 'import { expect, test } from "bun:test"\nconst = ;\n'

const tempRoots: string[] = []
const managers: CommandJobManager[] = []

function git(cwd: string, args: readonly string[]): string {
	return execFileSync("git", [...args], { cwd, encoding: "utf8" }).trim()
}

function createRepository(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq01-repo-"))
	tempRoots.push(root)
	git(root, ["init", "-q", "-b", "main"])
	git(root, ["config", "user.email", "brq01@example.invalid"])
	git(root, ["config", "user.name", "BRQ-01"])
	git(root, ["config", "commit.gpgsign", "false"])
	return root
}

function commitFiles(root: string, files: Record<string, string>, message: string): string {
	for (const [relative, content] of Object.entries(files)) {
		const absolute = path.join(root, relative)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	git(root, ["add", "-A"])
	git(root, ["commit", "-q", "-m", message])
	return git(root, ["rev-parse", "HEAD"])
}

function evidenceRoot(): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "brq01-evidence-"))
	tempRoots.push(root)
	return root
}

function fixtureCheck(testSelection: readonly string[], minimumDiscoveredTests = 1) {
	const definition = defineCommittedSubjectCheck({
		checkId: "brq01.fixture.bun-test.v1",
		executablePath: BUN_EXECUTABLE,
		testSelection,
		minimumDiscoveredTests,
		maximumExecutionMs: 60_000,
	})
	if (definition.kind !== "defined") throw new Error(`fixture check refused: ${definition.cause}`)
	return definition.check
}

/** Probe-side RAW extraction (NOT a production parser): case names + failure messages. */
function rawJunitObservation(xml: string): {
	testcaseNames: string[]
	failureMessages: string[]
} {
	const testcaseNames = [...xml.matchAll(/<testcase\b[^>]*\bname="([^"]*)"/g)].map((m) => m[1])
	const failureMessages = [...xml.matchAll(/<failure\b[^>]*\bmessage="([^"]*)"/g)].map((m) => m[1])
	return { testcaseNames, failureMessages }
}

function sha256File(file: string): string | null {
	try {
		return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
	} catch {
		return null
	}
}

interface WitnessOutcome {
	readonly witness: string
	readonly committedFiles: readonly string[]
	readonly producerOutcome: string
	readonly producerCause: string | null
	readonly exitCode: number | null
	readonly terminalState: string | null
	readonly checkCounts: {
		readonly tests: number
		readonly failures: number
		readonly errors: number
		readonly skipped: number
		readonly testCaseElements: number
		readonly failureElements: number
		readonly skippedElements: number
		readonly suites: readonly { readonly file: string | null; readonly tests: number | null }[]
	} | null
	readonly rawJunit: { readonly testcaseNames: readonly string[]; readonly failureMessages: readonly string[] } | null
	readonly rawJunitSha256: string | null
	readonly executionLogSha256: string | null
	readonly manifestSha256: string | null
	readonly validatorCause: string | null
	readonly validatorAuthority: string | null
	readonly runtimeVersion: string | null
	readonly subjectContentDigest: string | null
	readonly checkDefinitionDigest: string
}

async function runWitness(input: {
	witness: string
	files: Record<string, string>
	testSelection?: readonly string[]
	minimumDiscoveredTests?: number
}): Promise<WitnessOutcome> {
	const repository = createRepository()
	commitFiles(repository, input.files, input.witness)
	const selection = input.testSelection ?? ["test/calc.test.ts"]
	const check = fixtureCheck(selection, input.minimumDiscoveredTests ?? 1)
	const destination = evidenceRoot()
	const invocationId = `brq01-${input.witness}`
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
	managers.push(manager)
	const result = await runCommittedSubjectQualification({
		invocationId,
		taskId: `task-${input.witness}`,
		repositoryRoot: repository,
		revision: git(repository, ["rev-parse", "HEAD"]),
		check,
		manager,
		evidenceDestination: destination,
		waitBudgetMs: 60_000,
	})
	const artifact = result.evidence?.artifacts.find((a) => a.kind === "structured_result") ?? null
	const logArtifact = result.evidence?.artifacts.find((a) => a.kind === "execution_log") ?? null
	let rawJunit: WitnessOutcome["rawJunit"] = null
	if (artifact !== null) {
		try {
			rawJunit = rawJunitObservation(fs.readFileSync(artifact.path, "utf8"))
		} catch {
			rawJunit = null
		}
	}
	let validatorCause: string | null = null
	let validatorAuthority: string | null = null
	let manifestSha256: string | null = null
	if (result.evidence !== null) {
		manifestSha256 = result.evidence.manifestSha256
		const validation = validateCommittedSubjectQualificationEvidence({
			manifestPath: result.evidence.manifestPath,
			expectation: {
				invocationId,
				taskId: `task-${input.witness}`,
				repositoryRoot: repository,
				checkId: check.checkId,
				checkDefinitionDigest: check.definitionDigest,
				manifestSha256: result.evidence.manifestSha256,
			},
		})
		validatorCause = validation.cause
		validatorAuthority = validation.authority
	}
	return {
		witness: input.witness,
		committedFiles: Object.keys(input.files).sort(),
		producerOutcome: result.outcome,
		producerCause: result.cause,
		exitCode: result.execution?.exitCode ?? null,
		terminalState: result.execution?.terminalState ?? null,
		checkCounts:
			result.checkResult === null
				? null
				: {
						tests: result.checkResult.tests,
						failures: result.checkResult.failures,
						errors: result.checkResult.errors,
						skipped: result.checkResult.skipped,
						testCaseElements: result.checkResult.testCaseElements,
						failureElements: result.checkResult.failureElements,
						skippedElements: result.checkResult.skippedElements,
						suites: result.checkResult.suites,
					},
		rawJunit,
		rawJunitSha256: artifact === null ? null : artifact.sha256,
		executionLogSha256: logArtifact === null ? null : logArtifact.sha256,
		manifestSha256,
		validatorCause,
		validatorAuthority,
		runtimeVersion: result.dependency?.runtimeVersion ?? null,
		subjectContentDigest: result.subject?.contentDigest ?? null,
		checkDefinitionDigest: check.definitionDigest,
	}
}

async function main(): Promise<void> {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	const witnesses: WitnessOutcome[] = []

	// W-CLEAN — clean invocation.
	witnesses.push(
		await runWitness({
			witness: "clean",
			files: {
				"src/calc.ts": CORRECT_ADD,
				"test/calc.test.ts": TEST_HEADER + PASSING_TESTS,
			},
		}),
	)

	// W-BASELINE — stable failure (the defect present), plus a repeat observation.
	const baselineFiles = {
		"src/calc.ts": CORRECT_ADD,
		"test/calc.test.ts": TEST_HEADER + PASSING_TESTS + "\n" + BASELINE_FAILING_TEST,
	}
	witnesses.push(await runWitness({ witness: "baseline-failing", files: baselineFiles }))
	witnesses.push(await runWitness({ witness: "baseline-failing-repeat", files: baselineFiles }))

	// W-REPLACED — old failure fixed, NEW distinct failure, same failure count.
	witnesses.push(
		await runWitness({
			witness: "replaced-failure",
			files: {
				"src/calc.ts": CORRECT_ADD,
				"test/calc.test.ts": TEST_HEADER + PASSING_TESTS + "\n" + FIXED_LEGACY_AND_NEW_DEFECT,
			},
		}),
	)

	// W-REMOVED — the failing test is REMOVED (looks like repair to counts).
	witnesses.push(
		await runWitness({
			witness: "removed-failing",
			files: {
				"src/calc.ts": CORRECT_ADD,
				"test/calc.test.ts": TEST_HEADER + PASSING_TESTS,
			},
		}),
	)

	// W-SKIPPED — the failing test is SKIPPED.
	witnesses.push(
		await runWitness({
			witness: "skipped-failing",
			files: {
				"src/calc.ts": CORRECT_ADD,
				"test/calc.test.ts": TEST_HEADER + PASSING_TESTS + "\n" + SKIPPED_FAILING_TEST,
			},
		}),
	)

	// W-CHANGED-SIGNATURE — same case identity, different failure signature.
	witnesses.push(
		await runWitness({
			witness: "changed-failure-signature",
			files: {
				"src/calc.ts": CORRECT_ADD,
				"test/calc.test.ts": TEST_HEADER + PASSING_TESTS + "\n" + CHANGED_SIGNATURE_FAILING_TEST,
			},
		}),
	)

	// W-ABSENT-SELECTION — the authorized selection is absent from the subject.
	witnesses.push(
		await runWitness({
			witness: "absent-selection",
			files: { "src/calc.ts": CORRECT_ADD },
			testSelection: ["test/calc.test.ts"],
		}),
	)

	// W-SYNTAX-ERROR — the runner fails before producing a structured report.
	witnesses.push(
		await runWitness({
			witness: "syntax-error-report-gap",
			files: {
				"src/calc.ts": CORRECT_ADD,
				"test/calc.test.ts": SYNTAX_ERROR_TEST,
			},
		}),
	)

	// Production PARSER controls (pure functions, not seam execution).
	const parserControls = {
		emptyString: parseCommittedSubjectCheckResult(""),
		truncated: parseCommittedSubjectCheckResult('<?xml version="1.0"?><testsuites tests="3"><testsuite name="x"'),
		wellFormedZeroTests: parseCommittedSubjectCheckResult(
			'<?xml version="1.0"?><testsuites tests="0" failures="0" errors="0" skipped="0"></testsuites>',
		),
		passShapedNoCases: parseCommittedSubjectCheckResult(
			'<?xml version="1.0"?><testsuites tests="2" failures="0" errors="0" skipped="0"><testsuite name="a"></testsuite></testsuites>',
		),
	}

	const summary = {
		act: "ACT-CLINEMM-VE-BRQ-01",
		evidenceClass: "SYNTHETIC_REAL / REAL_PRODUCTION_SEAM",
		probeSourceSha256: sha256File(path.join(import.meta.dir, "brq01.w2.real-seam-probe.ts")),
		runtimeVersion: process.versions.bun ?? null,
		witnesses,
		parserControls,
	}
	const outputPath = process.argv[2] ?? path.join(import.meta.dir, "brq01.w2-probe-results.json")
	fs.writeFileSync(outputPath, `${JSON.stringify(summary, null, 2)}\n`)
	process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
}

main()
	.catch((error) => {
		process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`)
		process.exitCode = 1
	})
	.finally(async () => {
		for (const manager of managers) await manager.dispose().catch(() => undefined)
		for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
	})
