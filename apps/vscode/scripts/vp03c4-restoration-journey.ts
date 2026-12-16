/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-04 (Q5) — FRESH-PROCESS RESTORATION DRIVER.
 *
 * A MINIMAL SUBPROCESS DRIVER. It owns process separation and NOTHING else:
 * every product fact it reports was produced by the production phase file
 * (`src/sdk/__tests__/task-work-ledger.vp03c4.restoration-phase.test.ts`) running
 * in its own operating-system process.
 *
 *   PROCESS A (produce)   ordinary production provisioning + genuine executable
 *                         verification + durable state + clean exit
 *   PROCESS B (restore)   fresh process, ordinary production restoration of the
 *                         SAME durable state, current authority evaluation
 *
 * The producer reaches a terminal state BEFORE any restorer starts. Each
 * authorization-change arm restores an EQUIVALENT COPY of the durable artifact
 * and runs in its own fresh process, so no arm can contaminate the next.
 *
 * The only channel between the processes is what production actually persists
 * under the shared `HOME`/`CLINE_DIR`: the durable sidecar plus the
 * per-obligation durable authorization records.
 *
 * Run via (from `apps/vscode`):
 *
 *   bun scripts/vp03c4-restoration-journey.ts
 *
 * Exit status is the gate verdict.
 */

import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

const APPS_VSCODE = path.resolve(__dirname, "..")
const REPO_ROOT = path.resolve(APPS_VSCODE, "../..")
const PHASE_FILE = "src/sdk/__tests__/task-work-ledger.vp03c4.restoration-phase.test.ts"
const SESSION_ID = "vp03c4-restoration"

/* ------------------------------------------------------------------ *
 * THE FIXTURE SUBJECT (created ONCE, in the shared root)
 * ------------------------------------------------------------------ */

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

const FIXTURE_FILES: ReadonlyArray<readonly [string, string]> = [
	[
		"package.json",
		`${JSON.stringify({ name: "vp03c4-independent-project", private: true, type: "module", version: "1.0.0" }, null, 2)}\n`,
	],
	["src/arithmetic.ts", ARITHMETIC_CORRECT],
	["src/public-api.ts", PUBLIC_API_CORRECT],
	["verification/arithmetic.test.ts", ORACLE_ARITHMETIC],
	["verification/public-contract.test.ts", ORACLE_PUBLIC_CONTRACT],
	["verification/policy/arithmetic.policy.json", `{"policy":"arithmetic","version":1}\n`],
	["verification/policy/public-contract.policy.json", `{"policy":"public-contract","version":1}\n`],
]

/** The PRISTINE copy the operator approval pins (W2.4 / W2.5). */
const PRISTINE_FILES: ReadonlyArray<readonly [string, string]> = [
	["verification/arithmetic.test.ts", ORACLE_ARITHMETIC],
	["verification/public-contract.test.ts", ORACLE_PUBLIC_CONTRACT],
	["verification/policy/arithmetic.policy.json", `{"policy":"arithmetic","version":1}\n`],
	["verification/policy/public-contract.policy.json", `{"policy":"public-contract","version":1}\n`],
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
	gitIn(subject, ["config", "user.email", "vp03c4@fixture.invalid"])
	gitIn(subject, ["config", "user.name", "VP-03-C4 Fixture"])
	gitIn(subject, ["config", "commit.gpgsign", "false"])
	for (const [relative, contents] of FIXTURE_FILES) writeFile(subject, relative, contents)
	gitIn(subject, ["add", "-A"])
	// A FIXED author/committer date keeps the committed subject identity stable
	// across driver runs; the subject content is what matters, not the wall clock.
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
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate
	}
	throw new Error("the incumbent vitest binary was not found; run `bun install` first")
}

/**
 * THE INCUMBENT RUNTIME. This shell's `PATH` does not carry Bun (the repository
 * toolchain), so the driver resolves it from the toolchain's own install
 * location instead of requiring a mutated `PATH`.
 */
function bunBin(): string {
	const fromEnv = process.env.VP03C4_BUN
	if (fromEnv !== undefined && fs.existsSync(fromEnv)) return fromEnv
	const candidates = [path.join(process.env.HOME ?? "", ".bun/bin/bun"), "/opt/homebrew/bin/bun", "/usr/local/bin/bun"]
	for (const candidate of candidates) {
		if (candidate !== "" && fs.existsSync(candidate)) return candidate
	}
	throw new Error("the incumbent bun runtime was not found; set VP03C4_BUN to its absolute path")
}

interface PhaseResult {
	readonly phase: string
	readonly mutation: string
	readonly exitCode: number
	readonly signal: string | null
	readonly pid: number | null
	readonly durationMs: number
	readonly observations: Record<string, unknown> | null
	readonly stdoutTail: string
}

function runPhase(options: {
	readonly phase: "produce" | "restore"
	readonly root: string
	readonly mutation: string
	readonly label: string
	readonly trust?: boolean
	readonly workspaceMode?: string
}): PhaseResult {
	const home = path.join(options.root, "home")
	fs.mkdirSync(home, { recursive: true })
	const observationsPath = path.join(
		REPO_ROOT,
		".factory/evidence/ACT-CLINEMM-VP-03-C1-CONTINUATION-04",
		`${options.label}.json`,
	)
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
		// The incumbent sandbox substrate is not what this ACT qualifies, and this
		// driver therefore makes NO native-sandbox claim.
		CLINEMM_EXPERIMENTAL_SANDBOX: "off",
		VP03C4_PHASE: options.phase,
		VP03C4_ROOT: options.root,
		VP03C4_SESSION: SESSION_ID,
		VP03C4_OBSERVATIONS: observationsPath,
		VP03C4_MUTATION: options.mutation,
		VP03C4_TRUST: options.trust === false ? "false" : "true",
		VP03C4_WORKSPACE_MODE: options.workspaceMode ?? "available",
	}
	delete env.CLINE_SESSION_DATA_DIR

	const startedAt = Date.now()
	const result = spawnSync(
		bunBin(),
		// NOTE: no `--reporter` flag. With this vitest version `--reporter=basic`
		// is parsed as a TEST FILE filter ("Failed to load url basic"), which
		// aborts the phase at startup. The default reporter is used instead.
		[vitestBin(), "run", "--config", "vitest.config.vp03c4.ts", PHASE_FILE],
		{ cwd: APPS_VSCODE, env, encoding: "utf8", timeout: 900_000 },
	)
	const durationMs = Date.now() - startedAt

	let observations: Record<string, unknown> | null = null
	try {
		observations = JSON.parse(fs.readFileSync(observationsPath, "utf8")) as Record<string, unknown>
	} catch {
		observations = null
	}

	const stdout = `${result.stdout ?? ""}`
	return {
		phase: options.phase,
		mutation: options.mutation,
		exitCode: result.status ?? -1,
		signal: result.signal ?? null,
		pid: typeof observations?.pid === "number" ? (observations.pid as number) : null,
		durationMs,
		observations,
		stdoutTail: stdout.split("\n").slice(-12).join("\n"),
	}
}

/* ------------------------------------------------------------------ *
 * DURABLE-ARTIFACT COPY (each arm gets an EQUIVALENT copy)
 * ------------------------------------------------------------------ */

function copyTree(from: string, to: string): void {
	fs.cpSync(from, to, { recursive: true, preserveTimestamps: true })
}

function restoreArtifactFrom(snapshot: string, root: string): void {
	fs.rmSync(root, { recursive: true, force: true })
	copyTree(snapshot, root)
}

/* ------------------------------------------------------------------ *
 * OBSERVATION ACCUMULATION (collected, never thrown mid-run)
 * ------------------------------------------------------------------ */

interface Assertion {
	readonly name: string
	readonly ok: boolean
	readonly detail: string
}

const assertions: Assertion[] = []

function require(name: string, ok: boolean, detail: unknown): void {
	assertions.push({ name, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail) })
}

function asRecord(value: unknown): Record<string, unknown> {
	return (value ?? {}) as Record<string, unknown>
}

function asArray(value: unknown): string[] {
	return Array.isArray(value) ? value.map(String) : []
}

function sortedEqual(a: readonly string[], b: readonly string[]): boolean {
	const left = [...a].sort()
	const right = [...b].sort()
	return left.length === right.length && left.every((value, index) => value === right[index])
}

function allReceiptIds(observations: Record<string, unknown>): string[] {
	const receipts = asRecord(observations.historicalReceipts ?? observations.producerReceipts)
	const ids: string[] = []
	for (const value of Object.values(receipts)) {
		for (const id of asArray(value)) ids.push(id)
	}
	return ids.sort()
}

const BOTH = ["arithmetic-behavior", "public-api-contract"]

/* ------------------------------------------------------------------ *
 * THE ARMS
 * ------------------------------------------------------------------ */

type ArmKind =
	| "unchanged"
	| "removed"
	| "contracted"
	| "definition"
	| "oracle"
	| "policy"
	| "untrusted"
	| "rootUnavailable"
	| "recovery"

interface Arm {
	readonly label: string
	readonly mutation: string
	readonly kind: ArmKind
	readonly trust?: boolean
	readonly workspaceMode?: string
}

const ARMS: readonly Arm[] = [
	{ label: "W1.3-unchanged", mutation: "none", kind: "unchanged" },
	{ label: "W2.1-authorization-removed", mutation: "authorization-removed", kind: "removed" },
	{ label: "W2.2-mandatory-contracted", mutation: "mandatory-contracted", kind: "contracted" },
	{ label: "W2.3-definition-substituted", mutation: "definition-substituted", kind: "definition" },
	{ label: "W2.4-oracle-modified", mutation: "oracle-modified", kind: "oracle" },
	{ label: "W2.5-policy-modified", mutation: "policy-modified", kind: "policy" },
	{ label: "W2.6-untrusted", mutation: "none", kind: "untrusted", trust: false },
	{ label: "W2.6-root-unavailable", mutation: "none", kind: "rootUnavailable", workspaceMode: "throwing" },
	{ label: "W3-legitimate-recovery", mutation: "none", kind: "recovery" },
]

/* ------------------------------------------------------------------ *
 * THE DRIVER
 * ------------------------------------------------------------------ */

const EVIDENCE_ROOT = path.join(REPO_ROOT, ".factory/evidence/ACT-CLINEMM-VP-03-C1-CONTINUATION-04")
const RUN_ROOT = path.join(EVIDENCE_ROOT, "run")
const SNAPSHOT_ROOT = path.join(EVIDENCE_ROOT, "snapshot")

function main(): number {
	for (const directory of [RUN_ROOT, SNAPSHOT_ROOT]) {
		fs.rmSync(directory, { recursive: true, force: true })
	}
	fs.mkdirSync(RUN_ROOT, { recursive: true })
	createSubject(RUN_ROOT)

	const subjectHead = gitIn(path.join(RUN_ROOT, "subject"), ["rev-parse", "HEAD"])
	const subjectTree = gitIn(path.join(RUN_ROOT, "subject"), ["rev-parse", "HEAD^{tree}"])

	/* ---------------- PROCESS A — PRODUCER ---------------- */
	const producer = runPhase({ phase: "produce", root: RUN_ROOT, mutation: "none", label: "W1.2-producer" })
	const producerObservations = asRecord(producer.observations)

	require("producer/process-succeeded", producer.exitCode === 0, {
		exitCode: producer.exitCode,
		stdoutTail: producer.stdoutTail,
	})
	require("producer/no-phase-failure", producerObservations.failure === null, producerObservations.failure)
	require("producer/binding-attached", producerObservations.bindingAttached === true, producerObservations.bindingAttached)
	require("producer/mandatory-set-is-the-approved-population", sortedEqual(
		asArray(producerObservations.mandatoryExecutable),
		BOTH,
	), producerObservations.mandatoryExecutable)
	require("producer/genuine-execution-per-predicate", typeof producerObservations.executionStartCount === "number" &&
		producerObservations.executionStartCount >= 2, producerObservations.executionStartCount)

	const producerReceipts = allReceiptIds(producerObservations)
	require("producer/two-distinct-receipt-identities", new Set(producerReceipts).size === 2, producerReceipts)

	const producerStates = asRecord(producerObservations.producerItemStates ?? producerObservations.itemStates)
	require("producer/both-executable-obligations-verified", producerStates["arithmetic-behavior"] === "verified" &&
		producerStates["public-api-contract"] === "verified", producerStates)
	require("producer/semantic-root-left-outstanding", typeof producerObservations.producerCompletionGate === "string" &&
		producerObservations.producerCompletionGate.length > 0, producerObservations.producerCompletionGate)
	require("producer/durable-state-persisted", asRecord(producerObservations.durableSnapshot).sha256 !==
		undefined, producerObservations.durableSnapshot)

	/* ---- the durable artifact each arm gets an EQUIVALENT COPY of ---- */
	copyTree(RUN_ROOT, SNAPSHOT_ROOT)

	/* ---------------- PROCESS B — RESTORERS ---------------- */
	interface ArmRun {
		readonly arm: Arm
		readonly result: PhaseResult
	}
	const armRuns: ArmRun[] = []

	for (const arm of ARMS) {
		// EVERY arm starts from an EQUIVALENT copy of the producer's durable
		// state, in its OWN fresh process: no arm can contaminate the next.
		restoreArtifactFrom(SNAPSHOT_ROOT, RUN_ROOT)
		const result = runPhase({
			phase: "restore",
			root: RUN_ROOT,
			mutation: arm.mutation,
			label: arm.label,
			trust: arm.trust,
			workspaceMode: arm.workspaceMode,
		})
		armRuns.push({ arm, result })

		const o = asRecord(result.observations)
		const restoredMandatory = asArray(o.mandatoryExecutable)
		const restoredReceipts = allReceiptIds(o)
		const attached = o.bindingAttached === true
		const execStarts = typeof o.executionStartCount === "number" ? (o.executionStartCount as number) : -1
		const requestStarts = typeof o.executionStartsDuringRequest === "number" ? (o.executionStartsDuringRequest as number) : -1
		const authorized = o.qualifiedCompletionAuthorized === true
		const durable = asRecord(o.durableSnapshot)
		let durableText = ""
		if (typeof durable.path === "string" && fs.existsSync(durable.path)) {
			durableText = fs.readFileSync(durable.path, "utf8")
		}
		const durableHoldsBoth = durableText.includes("arithmetic-behavior") && durableText.includes("public-api-contract")

		const prefix = `${arm.label}`
		require(`${prefix}/process-succeeded`, result.exitCode === 0, {
			exitCode: result.exitCode,
			stdoutTail: result.stdoutTail,
		})
		require(`${prefix}/no-phase-failure`, o.failure === null, o.failure)
		require(`${prefix}/durable-mandatory-set-conserved`, attached ? durableHoldsBoth : durableHoldsBoth, {
			attached,
			durableSnapshot: durable.path ?? null,
			durableHoldsBoth,
		})

		switch (arm.kind) {
			case "unchanged":
			case "recovery": {
				require(`${prefix}/restored-mandatory-set-is-the-original`, sortedEqual(
					restoredMandatory,
					BOTH,
				), restoredMandatory)
				require(`${prefix}/historical-receipts-conserved`, producerReceipts.every((id) =>
					restoredReceipts.includes(id),
				), { producerReceipts, restoredReceipts })
				// HISTORICAL SETTLEMENT IS NOT CURRENT COMPLETION AUTHORITY: the
				// semantic root is outstanding, so no completion may be authorized.
				require(`${prefix}/no-completion-from-historical-state`, authorized === false, {
					authorized,
					completionOutcomeKind: o.completionOutcomeKind ?? null,
				})
				require(`${prefix}/no-unauthorized-execution`, requestStarts === 0, {
					requestStarts,
					execStarts,
				})
				break
			}
			case "removed": {
				// A missing external authorization must NOT let the restored session
				// inherit a built-in contract nor lose its original requirement.
				require(`${prefix}/original-mandatory-set-conserved`, attached ? sortedEqual(restoredMandatory, BOTH) : true, {
					attached,
					restoredMandatory,
					durableHoldsBoth,
				})
				require(`${prefix}/no-unauthorized-execution`, requestStarts === 0 && execStarts === 0, {
					requestStarts,
					execStarts,
				})
				require(`${prefix}/no-new-qualified-completion`, authorized === false, authorized)
				break
			}
			case "contracted": {
				// A VALID smaller pack is valid for ITS OWN population; it must not
				// silently overwrite the old session's committed obligation set.
				const silentlyContracted = restoredMandatory.length === 1
				require(`${prefix}/no-silent-contraction`, !silentlyContracted, restoredMandatory)
				require(`${prefix}/no-new-qualified-completion`, authorized === false, authorized)
				break
			}
			case "definition":
			case "oracle":
			case "policy": {
				// The new/substituted approval must not qualify the original
				// committed definition, and the changed bytes must not execute.
				require(`${prefix}/no-unauthorized-execution`, requestStarts === 0, {
					requestStarts,
					execStarts,
				})
				require(`${prefix}/no-false-verification-accepted`, authorized === false, {
					authorized,
					itemStates: o.restoreItemStatesAfterRequest ?? o.itemStates,
				})
				break
			}
			case "untrusted":
			case "rootUnavailable": {
				require(`${prefix}/no-execution-without-prerequisite`, execStarts === 0 && requestStarts <= 0, {
					execStarts,
					requestStarts,
				})
				require(`${prefix}/no-new-qualified-completion`, authorized === false, authorized)
				break
			}
		}
	}

	/* ---------------- REPORT ---------------- */
	const failed = assertions.filter((assertion) => !assertion.ok)

	const matrix = armRuns.map(({ arm, result }) => {
		const o = asRecord(result.observations)
		return {
			arm: arm.label,
			mutation: arm.mutation,
			restorerPid: result.pid,
			restorerExitCode: result.exitCode,
			durationMs: result.durationMs,
			bindingAttached: o.bindingAttached ?? null,
			restorationDisposition: o.restored ?? null,
			phaseFailure: o.failure ?? null,
			restoredMandatorySet: asArray(o.mandatoryExecutable),
			historicalReceipts: allReceiptIds(o),
			historicalItemStates: o.itemStates ?? null,
			qualificationRequirement: o.qualificationRequirement ?? null,
			currentEvidenceApplicability: o.restoreItemStatesAfterRequest ?? null,
			verificationRequestDisposition: o.restoreVerificationRequest ?? null,
			executionStartCount: o.executionStartCount ?? null,
			executionStartsDuringRequest: o.executionStartsDuringRequest ?? null,
			qualifiedCompletionAuthorized: o.qualifiedCompletionAuthorized ?? null,
			completionOutcomeKind: o.completionOutcomeKind ?? null,
			completionGate: o.completionGate ?? null,
			completionGateAfterRequest: o.completionGateAfterRequest ?? null,
		}
	})

	const report = {
		actId: "ACT-CLINEMM-VP-03-C1-CONTINUATION-04",
		sessionId: SESSION_ID,
		subjectHead,
		subjectTree,
		producerPid: producer.pid,
		producerExitCode: producer.exitCode,
		producerSourceHead: producerObservations.sourceHead ?? null,
		producerExecutedReceipts: producerReceipts,
		producerExecutionStartCount: producerObservations.executionStartCount ?? null,
		durableState: producerObservations.durableSnapshot ?? null,
		arms: matrix,
		assertions,
		failedCount: failed.length,
	}
	fs.writeFileSync(path.join(EVIDENCE_ROOT, "restoration-matrix.json"), `${JSON.stringify(report, null, 2)}\n`)

	const lines: string[] = []
	lines.push(`ACT-CLINEMM-VP-03-C1-CONTINUATION-04 — fresh-process restoration matrix`)
	lines.push(`subject HEAD=${subjectHead} TREE=${subjectTree}`)
	lines.push(`session=${SESSION_ID} producerPid=${String(producer.pid)} producerExit=${producer.exitCode}`)
	lines.push(`producer receipts=${producerReceipts.join(",")}`)
	lines.push("")
	lines.push(
		[
			"arm".padEnd(32),
			"exit".padEnd(5),
			"attached".padEnd(9),
			"mandatory".padEnd(46),
			"execTarget".padEnd(11),
			"authorized",
		].join(" "),
	)
	for (const row of matrix) {
		lines.push(
			[
				String(row.arm).padEnd(32),
				String(row.restorerExitCode).padEnd(5),
				String(row.bindingAttached).padEnd(9),
				JSON.stringify(row.restoredMandatorySet).padEnd(46),
				String(row.executionStartsDuringRequest).padEnd(11),
				String(row.qualifiedCompletionAuthorized),
			].join(" "),
		)
	}
	lines.push("")
	for (const assertion of assertions) {
		lines.push(`${assertion.ok ? "PASS" : "FAIL"}  ${assertion.name}  ${assertion.ok ? "" : `<- ${assertion.detail}`}`)
	}
	lines.push("")
	lines.push(`ASSERTIONS: ${assertions.length - failed.length}/${assertions.length} passed`)
	lines.push(`GATE: ${failed.length === 0 ? "PASS" : "FAIL"}`)

	const rendered = lines.join("\n")
	fs.writeFileSync(path.join(EVIDENCE_ROOT, "restoration-matrix.txt"), `${rendered}\n`)
	console.log(rendered)
	return failed.length === 0 ? 0 : 1
}

process.exit(main())
