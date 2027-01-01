/**
 * ALM-05 typed policy refusal — EXECUTABLE CAMPAIGN DRIVER (C9/R4).
 *
 * ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
 *
 * The registered entrypoint `tools/formal-verification/verification/alm05.composed.campaign.ts`
 * used to DECLARE and COLLECT receipt values and exit 0 without executing
 * anything. This driver makes the entrypoint actually EXECUTE the five ordered
 * phases as real child processes on the immutable qualifying subject, capture
 * each child's direct command, exit status, stdout/stderr and artifact bytes,
 * derive the phase outcome from ALL mandatory records, and write
 * `campaign/campaign-receipt.json` ONLY when every lawful condition holds.
 *
 * FAIL-CLOSED: a missing tool, an undefined phase child, a non-zero exit, an
 * empty artifact, a wrong invocation/subject, a missing declared artifact or an
 * unconfined path never yields an accepted receipt. The last exit code is never
 * a way to accept a failed campaign.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import {
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_FILENAME,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_PHASE_EXPECTED_EXIT,
	ALM05_ROSTER_PATHS,
	alm05ClosureFingerprint,
	collectAlm05ComposedReceipt,
	type Alm05CollectedPhase,
	type Alm05ComposedPhaseId,
} from "./alm05.composed.campaign.ts"

/** One declared child process of a phase. */
export interface Alm05PhaseChildSpec {
	readonly id: string
	readonly command: string
	readonly args: readonly string[]
	/** Artifact the child's STDOUT is written to (inside the invocation root). */
	readonly stdoutArtifact: string
	/** Optional artifact the child's STDERR is written to. */
	readonly stderrArtifact?: string
}

/**
 * The declared child roster per phase. `undefined` marks a phase whose real
 * runner is an independent prerequisite not yet defined in source — the driver
 * then FAILS CLOSED (`ALM05_PHASE_CHILD_UNDEFINED:<phase>`), never skipping.
 */
export const ALM05_PHASE_CHILD_ROSTER: Readonly<
	Partial<Record<Alm05ComposedPhaseId, readonly Alm05PhaseChildSpec[]>>
> = {
	MODEL_VERIFY_AUDIT: [
		{
			id: "model-verify",
			command: "dafny",
			args: ["verify", "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"],
			stdoutArtifact: "model.verify.log",
		},
		{
			id: "model-audit",
			command: "dafny",
			args: ["audit", "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"],
			stdoutArtifact: "model.audit.log",
		},
		{
			id: "oracle-verify",
			command: "dafny",
			args: ["verify", "tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"],
			stdoutArtifact: "oracle.verify.log",
		},
		{
			id: "oracle-audit",
			command: "dafny",
			args: ["audit", "tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"],
			stdoutArtifact: "oracle.audit.log",
		},
		{
			id: "restore-verify",
			command: "dafny",
			args: ["verify", "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"],
			stdoutArtifact: "restore.verify.log",
		},
		{
			id: "restore-audit",
			command: "dafny",
			args: ["audit", "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy"],
			stdoutArtifact: "restore.audit.log",
		},
	],
	ORACLE_GENERATION: [
		{
			id: "oracle-run",
			command: "dafny",
			args: ["run", "tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy"],
			stdoutArtifact: "oracle.stdout.log",
			stderrArtifact: "oracle.stderr.log",
		},
	],
}

export interface Alm05ChildRunOptions {
	readonly command: string
	readonly args: readonly string[]
	readonly cwd: string
	readonly env: Readonly<Record<string, string>>
}

export interface Alm05ChildRunResult {
	readonly exit: number | null
	readonly stdout: string
	readonly stderr: string
	readonly error?: string
}

export type Alm05ChildRunner = (options: Alm05ChildRunOptions) => Alm05ChildRunResult

/** Production child runner: a real direct child process with the given env. */
export const defaultAlm05ChildRunner: Alm05ChildRunner = (options) => {
	const result = spawnSync(options.command, [...options.args], {
		cwd: options.cwd,
		env: { ...process.env, ...options.env },
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	})
	if (result.error !== undefined) {
		return { exit: null, stdout: result.stdout ?? "", stderr: result.stderr ?? "", error: String(result.error) }
	}
	return { exit: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" }
}

export function alm05DriverSha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/** Write one artifact inside the invocation root; refuse traversal/escape. */
function writeArtifact(invocationRootAbs: string, name: string, text: string): boolean {
	if (name.split("/").includes("..") || name.startsWith("/")) return false
	const target = join(invocationRootAbs, name)
	if (!target.startsWith(invocationRootAbs)) return false
	mkdirSync(dirname(target), { recursive: true })
	writeFileSync(target, text, "utf8")
	return true
}

export interface Alm05PhaseExecutionOptions {
	readonly repoRoot: string
	readonly invocationRootAbs: string
	readonly env: Readonly<Record<string, string>>
	/** Defaults to the declared production roster. Tests inject fixture children. */
	readonly childRoster?: Readonly<Partial<Record<Alm05ComposedPhaseId, readonly Alm05PhaseChildSpec[]>>>
	readonly runChild?: Alm05ChildRunner
}

export interface Alm05PhaseExecutionResult {
	readonly phases: readonly Alm05CollectedPhase[]
	readonly failures: readonly string[]
	/** Child records kept for diagnostics (command, exit, artifact hashes). */
	readonly children: readonly {
		readonly phaseId: Alm05ComposedPhaseId
		readonly id: string
		readonly command: string
		readonly args: readonly string[]
		readonly exit: number | null
		readonly stdoutArtifact: string | null
		readonly stdoutSha256: string | null
		readonly stderrSha256: string | null
		readonly error?: string
	}[]
}

/**
 * Execute the FIVE ordered phases as direct child processes. The phase outcome
 * is DERIVED from every mandatory child record: any undefined child roster, any
 * missing/empty artifact, any non-zero or signal exit makes the phase (and the
 * whole campaign) fail closed.
 */
export function executeAlm05Phases(options: Alm05PhaseExecutionOptions): Alm05PhaseExecutionResult {
	const roster = options.childRoster ?? ALM05_PHASE_CHILD_ROSTER
	const runChild = options.runChild ?? defaultAlm05ChildRunner
	const failures: string[] = []
	const phases: Alm05CollectedPhase[] = []
	const children: Alm05PhaseExecutionResult["children"][number][] = []

	for (const phaseId of ALM05_COMPOSED_PHASE_ROSTER) {
		const specs = roster[phaseId]
		if (specs === undefined || specs.length === 0) {
			failures.push(`ALM05_PHASE_CHILD_UNDEFINED:${phaseId}`)
			phases.push({ phaseId, status: "NOT_EXECUTED", exit: -1, executions: 0, artifacts: [] })
			continue
		}
		const artifacts: { path: string; sha256: string }[] = []
		let executions = 0
		let phaseFailed = false
		let lastExit = 0
		for (const spec of specs) {
			const result = runChild({
				command: spec.command,
				args: spec.args,
				cwd: options.repoRoot,
				env: options.env,
			})
			const executed = result.exit !== null
			if (!executed) {
				phaseFailed = true
				lastExit = -1
				failures.push(`ALM05_PHASE_CHILD_NOT_EXECUTED:${phaseId}:${spec.id}`)
				if (result.error !== undefined) {
					failures.push(`ALM05_PHASE_CHILD_ERROR:${phaseId}:${spec.id}:${result.error}`)
				}
				children.push({
					phaseId,
					id: spec.id,
					command: spec.command,
					args: spec.args,
					exit: result.exit,
					stdoutArtifact: null,
					stdoutSha256: null,
					stderrSha256: null,
					...(result.error !== undefined ? { error: result.error } : {}),
				})
				continue
			}
			executions += 1
			lastExit = result.exit ?? -1
			if (result.exit !== ALM05_PHASE_EXPECTED_EXIT[phaseId]) {
				phaseFailed = true
				failures.push(`ALM05_PHASE_CHILD_EXIT:${phaseId}:${spec.id}:${String(result.exit)}`)
			}
			const wrote = writeArtifact(options.invocationRootAbs, spec.stdoutArtifact, result.stdout)
			if (!wrote) {
				phaseFailed = true
				failures.push(`ALM05_PHASE_ARTIFACT_PATH_UNCONFINED:${phaseId}:${spec.stdoutArtifact}`)
			} else if (result.stdout.trim().length === 0) {
				phaseFailed = true
				failures.push(`ALM05_PHASE_ARTIFACT_EMPTY:${phaseId}:${spec.stdoutArtifact}`)
			} else {
				artifacts.push({ path: spec.stdoutArtifact, sha256: alm05DriverSha256(result.stdout) })
			}
			let stderrSha256: string | null = null
			if (spec.stderrArtifact !== undefined) {
				const wroteErr = writeArtifact(options.invocationRootAbs, spec.stderrArtifact, result.stderr)
				if (!wroteErr) {
					phaseFailed = true
					failures.push(`ALM05_PHASE_ARTIFACT_PATH_UNCONFINED:${phaseId}:${spec.stderrArtifact}`)
				} else {
					stderrSha256 = alm05DriverSha256(result.stderr)
					artifacts.push({ path: spec.stderrArtifact, sha256: stderrSha256 })
				}
			}
			children.push({
				phaseId,
				id: spec.id,
				command: spec.command,
				args: spec.args,
				exit: result.exit,
				stdoutArtifact: spec.stdoutArtifact,
				stdoutSha256: alm05DriverSha256(result.stdout),
				stderrSha256,
			})
		}
		if (phaseFailed) {
			phases.push({
				phaseId,
				status: "FAIL",
				exit: lastExit === 0 ? -1 : lastExit,
				executions,
				artifacts,
			})
			continue
		}
		if (executions === 0) {
			failures.push(`ALM05_PHASE_NO_EXECUTION:${phaseId}`)
			phases.push({ phaseId, status: "NOT_EXECUTED", exit: -1, executions: 0, artifacts })
			continue
		}
		phases.push({ phaseId, status: "PASS", exit: 0, executions, artifacts })
	}

	return { phases, failures, children }
}

/** Content-derived oracle subkey evidence from the ACTUAL oracle stdout artifact. */
export function deriveAlm05OracleSubkeys(oracleStdout: string): { key: string; emitted: boolean }[] {
	const lines = oracleStdout.split(/\r?\n/)
	const seen = new Set<string>()
	for (const line of lines) {
		if (line.trim().length === 0) continue
		const name = line.split("\t")[0] ?? ""
		if (line.includes("\t")) seen.add(name)
	}
	return ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: seen.has(key) }))
}

export interface Alm05CampaignDeps {
	/** Inject fixture phase children (tests only; marked synthetic by the caller). */
	readonly childRoster?: Readonly<Partial<Record<Alm05ComposedPhaseId, readonly Alm05PhaseChildSpec[]>>>
	readonly runChild?: Alm05ChildRunner
}

export interface Alm05CampaignOutcome {
	readonly exitCode: number
	readonly accepted: boolean
	readonly failures: readonly string[]
	readonly receiptPath: string | null
}

function git(repoRoot: string, args: readonly string[]): { exit: number | null; stdout: string } {
	const result = spawnSync("git", [...args], { cwd: repoRoot, encoding: "utf8" })
	return { exit: result.status, stdout: result.stdout ?? "" }
}

/**
 * The ACTUAL campaign entrypoint body: bind the immutable qualifying subject,
 * execute the five ordered phases as child processes, collect the receipt from
 * observed facts and write it ONLY when every lawful condition holds.
 */
export function runAlm05ComposedCampaign(
	argv: readonly string[],
	repoRoot: string,
	deps: Alm05CampaignDeps = {},
): Alm05CampaignOutcome {
	const failures: string[] = []
	const refIndex = argv.indexOf("--ref")
	const outIndex = argv.indexOf("--out-dir")
	const ref = refIndex >= 0 ? argv[refIndex + 1] : undefined
	const outDirRelative = outIndex >= 0 ? argv[outIndex + 1] : undefined
	if (ref === undefined || outDirRelative === undefined) {
		return {
			exitCode: 2,
			accepted: false,
			failures: ["ALM05_CLI_ARGV_INVALID"],
			receiptPath: null,
		}
	}
	if (
		outDirRelative.split("/").includes("..") ||
		!outDirRelative.startsWith(`${ALM05_COMPOSED_EVIDENCE_ROOT}/`)
	) {
		return { exitCode: 2, accepted: false, failures: ["ALM05_CLI_OUT_DIR_UNCONFINED"], receiptPath: null }
	}

	const commit = git(repoRoot, ["rev-parse", `${ref}^{commit}`])
	const tree = git(repoRoot, ["rev-parse", `${ref}^{tree}`])
	const statusBefore = git(repoRoot, ["status", "--porcelain"])
	const executionCommit = commit.stdout.trim()
	const executionTree = tree.stdout.trim()
	const worktreeCleanBefore = statusBefore.exit === 0 && statusBefore.stdout.trim().length === 0
	if (commit.exit !== 0 || tree.exit !== 0) failures.push("ALM05_CLI_SUBJECT_UNRESOLVABLE")
	if (!worktreeCleanBefore) failures.push("ALM05_CLI_WORKTREE_DIRTY_BEFORE")

	// closure digests from the ACTUAL committed blobs of the qualifying subject
	const sourceClosure: { path: string; sha256: string }[] = []
	for (const path of ALM05_ROSTER_PATHS) {
		const blob = git(repoRoot, ["cat-file", "blob", `${executionCommit}:${path}`])
		if (blob.exit !== 0) {
			failures.push(`ALM05_CLI_CLOSURE_BLOB_UNRESOLVABLE:${path}`)
			continue
		}
		sourceClosure.push({ path, sha256: alm05DriverSha256(blob.stdout) })
	}
	const closureFingerprint = alm05ClosureFingerprint(sourceClosure)

	const invocationRootAbs = join(repoRoot, outDirRelative)
	mkdirSync(invocationRootAbs, { recursive: true })
	const startedAt = new Date().toISOString()

	const execution = executeAlm05Phases({
		repoRoot,
		invocationRootAbs,
		env: {},
		...(deps.childRoster !== undefined ? { childRoster: deps.childRoster } : {}),
		...(deps.runChild !== undefined ? { runChild: deps.runChild } : {}),
	})
	failures.push(...execution.failures)

	// content-derived oracle subkeys from the ACTUAL artifact bytes
	const oracleArtifact = join(invocationRootAbs, "oracle.stdout.log")
	const oracleSubkeys = existsSync(oracleArtifact)
		? deriveAlm05OracleSubkeys(readFileSync(oracleArtifact, "utf8"))
		: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: false }))

	const statusAfter = git(repoRoot, ["status", "--porcelain"])
	const worktreeCleanAfter = statusAfter.exit === 0 && statusAfter.stdout.trim().length === 0
	if (!worktreeCleanAfter) failures.push("ALM05_CLI_WORKTREE_DIRTY_AFTER")

	const collected = collectAlm05ComposedReceipt({
		executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
		executionCommit,
		executionTree,
		startedAt,
		outDirRelative,
		worktreeCleanBefore,
		worktreeCleanAfter,
		sourceClosure,
		phases: execution.phases,
		oracleSubkeys,
		mutations: [],
		adverseControls: [],
	})
	failures.push(...collected.failures)

	const accepted = failures.length === 0 && collected.accepted
	if (!accepted) {
		// diagnostics are recorded, never an accepted receipt
		writeArtifact(invocationRootAbs, "campaign/campaign-diagnostics.json", `${JSON.stringify({ accepted: false, failures, closureFingerprint }, null, 2)}\n`)
		return { exitCode: 1, accepted: false, failures, receiptPath: null }
	}
	const receiptPath = join(invocationRootAbs, "campaign", ALM05_COMPOSED_RECEIPT_FILENAME)
	writeArtifact(invocationRootAbs, `campaign/${ALM05_COMPOSED_RECEIPT_FILENAME}`, `${JSON.stringify(collected.receipt, null, 2)}\n`)
	return { exitCode: 0, accepted: true, failures: [], receiptPath }
}

/** The registered CLI: `bun tools/formal-verification/verification/alm05.composed.campaign.ts --ref <commit> --out-dir <confined path>`. */
export function runAlm05ComposedCampaignCli(argv: readonly string[], repoRoot: string): number {
	const outcome = runAlm05ComposedCampaign(argv, repoRoot)
	process.stdout.write(`${JSON.stringify({ accepted: outcome.accepted, failures: outcome.failures, receiptPath: outcome.receiptPath }, null, 2)}\n`)
	return outcome.exitCode
}

