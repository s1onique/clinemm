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
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_FILENAME,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_PHASE_EXPECTED_EXIT,
	ALM05_ROSTER_PATHS,
	alm05ClosureFingerprint,
	collectAlm05ComposedReceipt,
	type Alm05CollectedAdverseControl,
	type Alm05CollectedMutation,
	type Alm05CollectedPhase,
	type Alm05ComposedPhaseId,
} from "./alm05.composed.campaign.ts"
import { ALM05_MODEL_SHA256 } from "./alm05.mutation.roster.ts"
import { validateAlm05ReceiptContent } from "../status/alm05.composed.content.ts"

/** One declared child process of a phase. */
export interface Alm05PhaseChildSpec {
	readonly id: string
	readonly command: string
	readonly args: readonly string[]
	/** Artifact the child's STDOUT is written to (inside the invocation root). */
	readonly stdoutArtifact?: string
	/** Optional artifact the child's STDERR is written to. */
	readonly stderrArtifact?: string
	/**
	 * Artifacts the CHILD process writes itself into the invocation root. Every
	 * declared file must exist and be non-empty after the child exits; absence is
	 * a phase failure, never a silent pass. `{INVOCATION_ROOT}` in `args` is
	 * replaced with the confined absolute invocation root before execution.
	 */
	readonly writesArtifacts?: readonly string[]
}

/** Placeholder substituted in declared child args with the invocation root. */
export const ALM05_INVOCATION_ROOT_PLACEHOLDER = "{INVOCATION_ROOT}" as const

/**
 * Resolve the runtime that executes the bun-runner children. `VTK_BUN_BIN` wins
 * (operator pin); otherwise the binary CURRENTLY executing this driver is used,
 * because `bun` is not necessarily on the child's PATH. A silent `"bun"` that
 * cannot be spawned would be recorded as NOT_EXECUTED — correct, but never the
 * intended route.
 */
export function alm05ResolveBunExecutable(
	hostEnv: Readonly<Record<string, string | undefined>> = process.env,
): string {
	const pinned = hostEnv.VTK_BUN_BIN?.trim()
	if (pinned !== undefined && pinned.length > 0) return pinned
	const runtimeVersions = process.versions as unknown as { bun?: string }
	return runtimeVersions.bun !== undefined ? process.execPath : "bun"
}

export function expandAlm05ChildArgs(
	args: readonly string[],
	invocationRootAbs: string,
): readonly string[] {
	return args.map((arg) => arg.split(ALM05_INVOCATION_ROOT_PLACEHOLDER).join(invocationRootAbs))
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
		{
			id: "model-summary",
			command: alm05ResolveBunExecutable(),
			args: [
				"tools/formal-verification/verification/alm05.model.summary.ts",
				"--out-dir",
				ALM05_INVOCATION_ROOT_PLACEHOLDER,
			],
			writesArtifacts: ["summary-model-verify-audit.json"],
		},
	],
	ORACLE_GENERATION: [
		{
			id: "oracle-run",
			command: alm05ResolveBunExecutable(),
			args: [
				"tools/formal-verification/verification/alm05.oracle.runner.ts",
				"--out-dir",
				ALM05_INVOCATION_ROOT_PLACEHOLDER,
			],
			writesArtifacts: ALM05_PHASE_ARTIFACT_FILES.ORACLE_GENERATION,
		},
	],
	MUTANT_ROSTER: [
		{
			id: "mutant-roster",
			command: alm05ResolveBunExecutable(),
			args: [
				"tools/formal-verification/verification/alm05.mutation.roster.ts",
				"--out-dir",
				ALM05_INVOCATION_ROOT_PLACEHOLDER,
			],
			writesArtifacts: ALM05_PHASE_ARTIFACT_FILES.MUTANT_ROSTER,
		},
	],
	ADVERSE_CONTROLS: [
		{
			id: "adverse-controls",
			command: alm05ResolveBunExecutable(),
			args: [
				"tools/formal-verification/verification/alm05.adverse.controls.ts",
				"--out-dir",
				ALM05_INVOCATION_ROOT_PLACEHOLDER,
			],
			writesArtifacts: ALM05_PHASE_ARTIFACT_FILES.ADVERSE_CONTROLS,
		},
	],
	CORRESPONDENCE_WITNESS: [
		// C11/W1a (C10-P0-01): the EXISTING observation producer is the ACTUAL
		// emitter-driven observation source for this phase. It MUST run BEFORE the
		// witness, because the witness refuses on an absent observations.jsonl and
		// never launched the producer itself (the C10 defect). Registering it here
		// is the indispensable integration seam — no manual JSONL prefill is read.
		{
			id: "observation-producer",
			command: alm05ResolveBunExecutable(),
			args: [
				"tools/formal-verification/verification/alm05.observation.producer.ts",
				"--invocation-root",
				ALM05_INVOCATION_ROOT_PLACEHOLDER,
				"--run-id",
				"alm05-c9-witness",
			],
			writesArtifacts: ["observations.jsonl", "summary-observation-production.json"],
		},
		{
			id: "correspondence-witness",
			command: alm05ResolveBunExecutable(),
			args: [
				"tools/formal-verification/verification/alm05.correspondence.witness.ts",
				"--invocation-root",
				ALM05_INVOCATION_ROOT_PLACEHOLDER,
				"--run-id",
				"alm05-c9-witness",
			],
			stdoutArtifact: "correspondence-witness.stdout.log",
			writesArtifacts: ALM05_PHASE_ARTIFACT_FILES.CORRESPONDENCE_WITNESS,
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
			const expandedArgs = expandAlm05ChildArgs(spec.args, options.invocationRootAbs)
			const result = runChild({
				command: spec.command,
				args: expandedArgs,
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
			if (spec.stdoutArtifact !== undefined) {
				const wrote = writeArtifact(options.invocationRootAbs, spec.stdoutArtifact, result.stdout)
				if (!wrote) {
					phaseFailed = true
					failures.push(
						`ALM05_PHASE_ARTIFACT_PATH_UNCONFINED:${phaseId}:${spec.stdoutArtifact}`,
					)
				} else if (result.stdout.trim().length === 0) {
					phaseFailed = true
					failures.push(`ALM05_PHASE_ARTIFACT_EMPTY:${phaseId}:${spec.stdoutArtifact}`)
				} else {
					artifacts.push({ path: spec.stdoutArtifact, sha256: alm05DriverSha256(result.stdout) })
				}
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
			for (const declared of spec.writesArtifacts ?? []) {
				// The child wrote this itself. It MUST exist, stay confined, and be
				// non-empty — absence is a phase failure, never a silent pass.
				if (declared.split("/").includes("..") || declared.startsWith("/")) {
					phaseFailed = true
					failures.push(`ALM05_PHASE_CHILD_ARTIFACT_UNCONFINED:${phaseId}:${declared}`)
					continue
				}
				const abs = join(options.invocationRootAbs, declared)
				if (!abs.startsWith(options.invocationRootAbs)) {
					phaseFailed = true
					failures.push(`ALM05_PHASE_CHILD_ARTIFACT_UNCONFINED:${phaseId}:${declared}`)
					continue
				}
				if (!existsSync(abs)) {
					phaseFailed = true
					failures.push(`ALM05_PHASE_CHILD_ARTIFACT_MISSING:${phaseId}:${declared}`)
					continue
				}
				const text = readFileSync(abs, "utf8")
				// A `.stderr.log` being empty is a legitimate observed fact (a clean
				// child writes nothing to stderr); every other declared artifact must
				// carry content.
				if (text.trim().length === 0 && !declared.endsWith(".stderr.log")) {
					phaseFailed = true
					failures.push(`ALM05_PHASE_CHILD_ARTIFACT_EMPTY:${phaseId}:${declared}`)
					continue
				}
				artifacts.push({ path: declared, sha256: alm05DriverSha256(text) })
			}
			children.push({
				phaseId,
				id: spec.id,
				command: spec.command,
				args: expandedArgs,
				exit: result.exit,
				stdoutArtifact: spec.stdoutArtifact ?? null,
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

/**
 * Choose the environment the phase children run with. Only the pinned native
 * environment variables the repository controls are forwarded; nothing is
 * invented. `observed` records exactly what was present, so the receipt and the
 * diagnostics state the ACTUAL toolchain contract the children saw.
 */
export function selectAlm05PinnedEnvironment(
	hostEnv: Readonly<Record<string, string | undefined>> = process.env,
): { readonly env: Readonly<Record<string, string>>; readonly observed: Readonly<Record<string, string>> } {
	const forwarded: Record<string, string> = {}
	const observed: Record<string, string> = {}
	for (const key of [
		"PATH",
		"VTK_DAFNY_BIN",
		"VTK_DAFNY_VERSION",
		"VTK_Z3_PATH",
		"VTK_Z3_VERSION",
		"VTK_BUN_BIN",
	]) {
		const value = hostEnv[key]
		if (value !== undefined && value.length > 0) {
			forwarded[key] = value
			observed[key] = value
		} else {
			observed[key] = "absent"
		}
	}
	return { env: forwarded, observed }
}

/**
 * Derive the 14 mutation outcomes from the ACTUAL `mutant.<ID>.log` content —
 * never from a printed summary. A mutant is killed only when its log carries a
 * postcondition error and no syntax/type/resolution error; restoration is
 * derived from the ACTUAL frozen model digest at the execution subject.
 */
export function deriveAlm05MutationsFromArtifacts(
	read: (name: string) => string | null,
	modelBlobSha256: string | null,
): Alm05CollectedMutation[] {
	return ALM05_MUTATION_IDS.map((id) => {
		const text = read(`mutant.${id}.log`)
		const intended = ALM05_MUTATION_OBLIGATIONS[id] ?? ""
		const restored = modelBlobSha256 === ALM05_MODEL_SHA256
		if (text === null) {
			return { id, intendedObligation: intended, killed: false, cause: "artifact_absent", restored }
		}
		const lines = text.split(/\r?\n/)
		const errorLines = lines.filter(
			(line) => /\berror\b/i.test(line) && !/\d+\s+verified,\s*\d+\s+errors?/i.test(line),
		)
		if (errorLines.length === 0) {
			return { id, intendedObligation: intended, killed: false, cause: "survived", restored }
		}
		const joined = errorLines.join("\n")
		if (/syntax error|type error|cannot resolve|unresolved import|unresolved identifier/i.test(joined)) {
			return { id, intendedObligation: intended, killed: false, cause: "syntax", restored }
		}
		if (!/postcondition/i.test(joined)) {
			return { id, intendedObligation: intended, killed: false, cause: "unrelated", restored }
		}
		return { id, intendedObligation: intended, killed: true, cause: "postcondition", restored }
	})
}

/** Derive the 16 adverse-control outcomes from the ACTUAL `adverse.<ID>.log`. */
export function deriveAlm05AdverseControlsFromArtifacts(
	read: (name: string) => string | null,
): Alm05CollectedAdverseControl[] {
	return ALM05_ADVERSE_CONTROL_IDS.map((id) => {
		const text = read(`adverse.${id}.log`)
		if (text === null) return { id, refused: false, cause: "artifact_absent" }
		if (!/\bREFUSED\b/.test(text)) return { id, refused: false, cause: "none" }
		if (!/cause\s*=\s*intended/.test(text)) return { id, refused: true, cause: "incidental" }
		return { id, refused: true, cause: "intended" }
	})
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
	// TRACKED-only cleanliness, the incumbent convention: the confined ACT
	// evidence root is legitimately untracked and must not make the subject
	// "dirty" (see ctx01c2.composed.campaign.ts).
	const statusBefore = git(repoRoot, ["status", "--porcelain", "--untracked-files=no"])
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

	const pinned = selectAlm05PinnedEnvironment(process.env)
	const execution = executeAlm05Phases({
		repoRoot,
		invocationRootAbs,
		env: pinned.env,
		...(deps.childRoster !== undefined ? { childRoster: deps.childRoster } : {}),
		...(deps.runChild !== undefined ? { runChild: deps.runChild } : {}),
	})
	failures.push(...execution.failures)

	// content-derived facts from the ACTUAL artifact bytes (never a summary)
	const readInvocationArtifact = (name: string): string | null => {
		const abs = join(invocationRootAbs, name)
		if (!abs.startsWith(invocationRootAbs)) return null
		return existsSync(abs) ? readFileSync(abs, "utf8") : null
	}
	const oracleArtifact = join(invocationRootAbs, "oracle.stdout.log")
	const oracleSubkeys = existsSync(oracleArtifact)
		? deriveAlm05OracleSubkeys(readFileSync(oracleArtifact, "utf8"))
		: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: false }))
	const modelBlob = git(repoRoot, [
		"cat-file",
		"blob",
		`${executionCommit}:tools/formal-verification/verification/alm05.typed-policy-refusal.dfy`,
	])
	const modelBlobSha256 = modelBlob.exit === 0 ? alm05DriverSha256(modelBlob.stdout) : null
	const mutations = deriveAlm05MutationsFromArtifacts(readInvocationArtifact, modelBlobSha256)
	const adverseControls = deriveAlm05AdverseControlsFromArtifacts(readInvocationArtifact)

	const statusAfter = git(repoRoot, ["status", "--porcelain", "--untracked-files=no"])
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
		mutations,
		adverseControls,
	})
	failures.push(...collected.failures)

	// INDEPENDENT content-derived re-validation of the collected receipt: the
	// receipt's own PASS/exit/emitted/refused fields are never trusted.
	const contentVerdict = collected.accepted
		? validateAlm05ReceiptContent({
				receipt: collected.receipt,
				readArtifact: readInvocationArtifact,
				// C11/W1b (C10-P0-02): the immutable MODEL SOURCE must be supplied, or
				// the content validator refuses every receipt with
				// ALM05_CONTENT_MODEL_SOURCE_ABSENT and derives zero mutant kills — the
				// exact C10 driver/content contract mismatch. It is read from the
				// QUALIFYING GIT COMMIT's own blob through the incumbent git reader
				// (never the worktree, never a manifest/constant, never a fake hash).
				// The blob was objects-read above and stays the same immutable subject
				// the closure digests were computed from.
				readModelSource: () => (modelBlob.exit === 0 ? modelBlob.stdout : null),
			})
		: null
	if (contentVerdict !== null && !contentVerdict.accepted) {
		for (const reason of contentVerdict.reasons) {
			failures.push(`ALM05_CONTENT_REFUSED:${reason.code}${reason.detail !== undefined ? `:${reason.detail}` : ""}`)
		}
	}

	const accepted = failures.length === 0 && collected.accepted && contentVerdict?.accepted === true
	if (!accepted) {
		// diagnostics are recorded, never an accepted receipt
		writeArtifact(invocationRootAbs, "campaign/campaign-diagnostics.json", `${JSON.stringify({ accepted: false, failures, closureFingerprint, pinnedEnvironment: pinned.observed }, null, 2)}\n`)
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

