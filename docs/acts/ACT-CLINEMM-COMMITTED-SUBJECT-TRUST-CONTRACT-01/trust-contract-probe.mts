#!/usr/bin/env bun
/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-TRUST-CONTRACT-01 (CSQ-TC-01)
 * ==========================================================
 * A bounded executable CHARACTERIZATION of the committed-subject trust
 * contract. It is a reconnaissance instrument, NOT production qualification
 * authority. No production module imports it.
 *
 * WHAT IT IS FOR
 * --------------
 * The ACT must answer whether these hold TOGETHER for one committed subject:
 *   A(T,C)   the exact commit is applicable to the trusted task contract
 *   D(G)     the gate definition is independently authorized
 *   I(C,G,E) relevant execution inputs satisfy the authorized contract
 *   U(R,E)   the observation originates from an accepted execution authority
 *   M(R,C,G) the observation identifies the exact subject and gate evaluated
 *   P(R)     the authorized gate genuinely passed
 *
 * TWO DELIBERATE CORRECTIONS OVER CSQ-01
 * --------------------------------------
 * 1. INDEPENDENT GATE AUTHORIZATION (fixes the CSQ-01 defect). CSQ-01 derived
 *    the "authorized" gate digest FROM the admitted subject, so an
 *    implementation that rewrote `check-types` to `true` would be judged by its
 *    own weakened gate. Here the gate definition closure is read from a
 *    GATE_ANCHOR_REVISION — an operator-named, pre-implementation revision —
 *    and the subject must have a BYTE-IDENTICAL closure. The digest is a
 *    derived identity, never an independently trusted constant.
 *
 * 2. GENUINE OBSERVATION AUTHORITY (fixes F28). An observation is authentic
 *    only if THIS probe produced it from an actual event: an external
 *    control-plane retrieval (HTTPS read-only) or a real child-process spawn
 *    whose exit status was captured. There is no code path that accepts a
 *    hand-written observation as authentic. Constructed observations are
 *    permitted ONLY as explicitly marked negative controls.
 *
 * USAGE
 *   bun trust-contract-probe.mts discriminators
 *   bun trust-contract-probe.mts contract
 *   bun trust-contract-probe.mts ci-observation --slug owner/repo --run <id>
 *   bun trust-contract-probe.mts gate-run --worktree <path>
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { realpathSync } from "node:fs"
import { request as httpsRequest } from "node:https"

// ---------------------------------------------------------------------------
// Git primitives. Every read is `--no-replace-objects` so a replacement ref
// cannot silently substitute a different commit's content for the subject.
// ---------------------------------------------------------------------------

function git(repo: string, args: string[]): string {
	return execFileSync("git", ["--no-replace-objects", ...args], {
		cwd: repo,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim()
}

function tryGit(repo: string, args: string[]): string | null {
	try {
		return git(repo, args)
	} catch {
		return null
	}
}

/** Real repository identity: the shared git common dir (worktrees share it). */
export function repositoryIdentity(repo: string): { toplevel: string; identity: string } {
	const toplevel = realpathSync(git(repo, ["rev-parse", "--show-toplevel"]))
	const commonDir = realpathSync(`${repo}/${git(repo, ["rev-parse", "--git-common-dir"])}`)
	return { toplevel, identity: commonDir }
}

/** Resolve a revision to a verified commit + tree, refusing non-commits. */
export function resolveCommit(
	repo: string,
	rev: string,
): { ok: true; commit: string; tree: string } | { ok: false; reason: string } {
	const commit = tryGit(repo, ["rev-parse", "--verify", `${rev}^{commit}`])
	if (!commit) return { ok: false, reason: "commit_absent_or_not_a_commit" }
	if (tryGit(repo, ["cat-file", "-t", commit]) !== "commit") {
		return { ok: false, reason: "commit_absent_or_not_a_commit" }
	}
	const tree = tryGit(repo, ["rev-parse", "--verify", `${commit}^{tree}`])
	if (!tree) return { ok: false, reason: "commit_absent_or_not_a_commit" }
	return { ok: true, commit, tree }
}

// ---------------------------------------------------------------------------
// Gate definition closure.
//
// The closure names every input that can materially weaken, bypass or replace
// the required verification behaviour of `apps/vscode:check-types`:
//   - the package script itself and every script it chains,
//   - the code-generation producers (`protos`),
//   - the compiler configuration for all three tsc passes,
//   - the formatter config the generator step invokes,
//   - the tracked .proto sources the generator consumes.
// bun.lock is the DEPENDENCY identity, recorded separately: it is an execution
// INPUT, not part of the gate definition.
// ---------------------------------------------------------------------------

export const GATE_ID = "apps/vscode:check-types"

export const GATE_CLOSURE_PATHS: readonly string[] = [
	"apps/vscode/package.json",
	"apps/vscode/scripts/build-proto.mjs",
	"apps/vscode/scripts/generate-host-bridge-client.mjs",
	"apps/vscode/scripts/generate-protobus-setup.mjs",
	"apps/vscode/scripts/file-utils.mjs",
	"apps/vscode/biome.jsonc",
	"apps/vscode/bunfig.toml",
	"apps/vscode/tsconfig.json",
	"apps/vscode/tsconfig.vscode-compat.json",
	"apps/vscode/webview-ui/tsconfig.json",
	"apps/vscode/webview-ui/tsconfig.app.json",
	"apps/vscode/webview-ui/tsconfig.node.json",
	"apps/vscode/webview-ui/package.json",
]

export const GATE_CLOSURE_TREES: readonly string[] = ["apps/vscode/proto"]

export const DEPENDENCY_IDENTITY_PATH = "bun.lock"

export interface ClosureEntry {
	path: string
	blob: string
}

/**
 * The gate definition closure, read from a REVISION's git objects — never from
 * the worktree, so uncommitted state cannot influence it.
 */
export function gateClosure(repo: string, revision: string): ClosureEntry[] | null {
	const entries: ClosureEntry[] = []
	for (const path of GATE_CLOSURE_PATHS) {
		const blob = tryGit(repo, ["rev-parse", "--verify", `${revision}:${path}`])
		if (!blob) return null
		entries.push({ path, blob })
	}
	for (const treePath of GATE_CLOSURE_TREES) {
		const listing = tryGit(repo, ["ls-tree", "-r", "--full-tree", revision, "--", treePath])
		if (listing === null) return null
		const rows = listing.split("\n").filter((line) => line.trim().length > 0)
		if (rows.length === 0) return null
		for (const row of rows) {
			const [meta, path] = row.split("\t")
			const parts = meta.trim().split(/\s+/)
			entries.push({ path, blob: parts[2] })
		}
	}
	entries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
	return entries
}

/** Deterministic digest over the sorted (path, blob-oid) manifest. */
export function closureDigest(entries: readonly ClosureEntry[]): string {
	const h = createHash("sha256")
	for (const entry of entries) h.update(`${entry.path}\u0000${entry.blob}\n`)
	return h.digest("hex")
}

/** Byte-identity of two closures, with every differing path named. */
export function compareClosures(
	anchor: readonly ClosureEntry[],
	subject: readonly ClosureEntry[],
): { identical: boolean; differences: string[] } {
	const anchorMap = new Map(anchor.map((e) => [e.path, e.blob]))
	const subjectMap = new Map(subject.map((e) => [e.path, e.blob]))
	const differences: string[] = []
	for (const [path, blob] of anchorMap) {
		const other = subjectMap.get(path)
		if (other === undefined) differences.push(`${path}: removed from subject`)
		else if (other !== blob) differences.push(`${path}: anchor ${blob} -> subject ${other}`)
	}
	for (const path of subjectMap.keys()) {
		if (!anchorMap.has(path)) differences.push(`${path}: added by subject`)
	}
	differences.sort()
	return { identical: differences.length === 0, differences }
}

// ---------------------------------------------------------------------------
// Execution observation and its AUTHENTICITY.
//
// The central F28 defect was that CSQ-01's applicability probe accepted an
// observation object whose `exitCode: 0` was a test-authored literal. An
// observation here carries a `provenance` discriminant that records HOW the
// probe obtained it:
//
//   "external_control_plane" — retrieved over HTTPS from the CI platform's own
//      API. The platform, not the model, produced the terminal conclusion.
//   "host_process_spawn"     — the probe itself spawned the authorized argv and
//      captured the real process exit status.
//   "constructed_by_caller"  — NOT authentic. Accepted only as a negative
//      control, and never usable to establish P(R).
//
// `isAuthentic` is derived from provenance, so a caller cannot make an
// observation authentic by asserting a boolean.
// ---------------------------------------------------------------------------

export type ObservationProvenance = "external_control_plane" | "host_process_spawn" | "constructed_by_caller"

export interface ExecutionObservation {
	readonly gateId: string
	readonly gateDefinitionDigest: string
	readonly evaluatedCommit: string
	readonly evaluatedTree: string
	readonly terminalOutcome: "passed" | "failed" | "inconclusive"
	readonly exitCode: number | null
	readonly provenance: ObservationProvenance
	/** External-run identifiers, present only for control-plane observations. */
	readonly platform?: {
		readonly slug: string
		readonly workflowPath: string
		readonly runId: number
		readonly runAttempt: number
		readonly jobId: number
		readonly jobName: string
		readonly jobConclusion: string
		readonly runConclusion: string
		readonly retrievedOverHttps: boolean
	}
	/** Host-spawn identifiers, present only for host_process_spawn observations. */
	readonly host?: {
		readonly argv: readonly string[]
		readonly cwd: string
		readonly materializedTree: string
		readonly trackedDelta: number
	}
}

/** Authenticity is DERIVED from provenance, never asserted by the caller. */
export function isAuthentic(observation: ExecutionObservation): boolean {
	if (observation.provenance === "constructed_by_caller") return false
	if (observation.provenance === "external_control_plane") {
		return observation.platform?.retrievedOverHttps === true
	}
	if (observation.provenance === "host_process_spawn") {
		return typeof observation.exitCode === "number"
	}
	return false
}

// ---------------------------------------------------------------------------
// The trusted contract. One bounded admission contract: an EXPLICIT operator
// subject authorization (W1.3 Option A) anchored to a pre-implementation
// GATE_ANCHOR_REVISION for the gate definition.
// ---------------------------------------------------------------------------

export interface CommittedSubjectContract {
	readonly contractId: string
	readonly taskId: string
	readonly repositoryIdentity: string
	readonly entryCommit: string
	readonly subjectSelectionPolicy: "explicit_operator_subject_authorization_v1"
	readonly authorizedSubjectCommit: string
	readonly gateId: string
	readonly gateAnchorRevision: string
	readonly gateDefinitionDigest: string
	readonly authorizedExecutable: string
	readonly authorizedArgv: readonly string[]
	readonly executionProfile: string
}

export type RefusalCode =
	| "contract_ok"
	| "task_identity_mismatch"
	| "repository_mismatch"
	| "commit_absent_or_not_a_commit"
	| "not_the_admitted_subject"
	| "entry_commit_substituted"
	| "empty_implementation_delta"
	| "gate_not_authorized"
	| "unauthenticated_observation"
	| "observation_subject_mismatch"
	| "observation_gate_mismatch"
	| "execution_profile_unsupported"
	| "gate_failed"
	| "gate_inconclusive"

export interface ApplicabilityDecision {
	readonly applicable: boolean
	readonly refusals: readonly RefusalCode[]
	readonly conjuncts: {
		readonly A_task_subject: boolean
		readonly D_independent_gate: boolean
		readonly I_input_contract: boolean
		readonly U_observation_authority: boolean
		readonly M_observation_identity: boolean
		readonly P_gate_passed: boolean
	}
}

/**
 * The conjunction Q = A ∧ D ∧ I ∧ U ∧ M ∧ P, evaluated against real git
 * objects. Every conjunct is independently decisive: no single matching
 * identifier is sufficient, and each refusal code names the failing conjunct.
 */
export function evaluateApplicability(input: {
	repo: string
	contract: CommittedSubjectContract
	observation: ExecutionObservation
	/** Forced overrides used ONLY by the negative controls to model a hostile caller. */
	forcedRepositoryIdentity?: string
}): ApplicabilityDecision {
	const { repo, contract, observation } = input
	const refusals: RefusalCode[] = []

	// --- A: the exact commit is applicable to the trusted task contract ------
	const admitted = resolveCommit(repo, contract.authorizedSubjectCommit)
	const actualRepoIdentity = input.forcedRepositoryIdentity ?? repositoryIdentity(repo).identity
	let aSubject = true
	if (actualRepoIdentity !== contract.repositoryIdentity) {
		aSubject = false
		refusals.push("repository_mismatch")
	}
	if (!admitted.ok) {
		aSubject = false
		refusals.push("commit_absent_or_not_a_commit")
	} else {
		// The entry commit is the STARTING POINT, never the implementation.
		if (admitted.commit === contract.entryCommit) {
			aSubject = false
			refusals.push("entry_commit_substituted")
		}
		// A required implementation delta must be non-empty.
		const entry = resolveCommit(repo, contract.entryCommit)
		if (entry.ok && admitted.tree === entry.tree) {
			aSubject = false
			refusals.push("empty_implementation_delta")
		}
	}

	// --- D: the gate definition is INDEPENDENTLY authorized ------------------
	// Read from the GATE_ANCHOR_REVISION, never from the admitted subject.
	const anchorClosure = gateClosure(repo, contract.gateAnchorRevision)
	const subjectClosure = admitted.ok ? gateClosure(repo, admitted.commit) : null
	let dGate = false
	if (!anchorClosure) {
		refusals.push("gate_not_authorized")
	} else if (closureDigest(anchorClosure) !== contract.gateDefinitionDigest) {
		// The declared anchor does not produce the contract's digest.
		refusals.push("gate_not_authorized")
	} else if (!subjectClosure) {
		refusals.push("gate_not_authorized")
	} else {
		const cmp = compareClosures(anchorClosure, subjectClosure)
		dGate = cmp.identical
		if (!cmp.identical) refusals.push("gate_not_authorized")
	}

	// --- U: the observation originates from an accepted execution authority ---
	const uAuthority = isAuthentic(observation)
	if (!uAuthority) refusals.push("unauthenticated_observation")

	// --- M: the observation identifies the exact subject and gate evaluated ---
	let mIdentity = true
	if (!admitted.ok || observation.evaluatedCommit !== admitted.commit) {
		mIdentity = false
		refusals.push("observation_subject_mismatch")
	}
	if (!admitted.ok || observation.evaluatedTree !== admitted.tree) {
		mIdentity = false
		refusals.push("observation_subject_mismatch")
	}
	if (observation.gateId !== contract.gateId) {
		mIdentity = false
		refusals.push("observation_gate_mismatch")
	}
	if (!anchorClosure || observation.gateDefinitionDigest !== closureDigest(anchorClosure)) {
		mIdentity = false
		refusals.push("observation_gate_mismatch")
	}

	// --- P: the authorized gate genuinely passed -----------------------------
	let pPassed = false
	if (observation.terminalOutcome === "passed" && observation.exitCode === 0) {
		pPassed = true
	} else if (observation.terminalOutcome === "inconclusive") {
		refusals.push("gate_inconclusive")
	} else {
		refusals.push("gate_failed")
	}

	// --- I: the execution-input contract ------------------------------------
	// A host-spawn observation is only admissible if it was evaluated on a
	// materialization whose tracked tree equals the subject tree exactly.
	let iInputs = true
	if (observation.provenance === "host_process_spawn") {
		const host = observation.host
		if (!host || !admitted.ok || host.materializedTree !== admitted.tree || host.trackedDelta !== 0) {
			iInputs = false
			refusals.push("execution_profile_unsupported")
		}
	} else if (observation.provenance === "external_control_plane") {
		// The platform checked out the run's own head_sha; the conclusion is the
		// platform's. Repository identity is matched through the slug binding.
		if (!observation.platform || observation.platform.slug.length === 0) {
			iInputs = false
			refusals.push("execution_profile_unsupported")
		}
	} else {
		iInputs = false
		refusals.push("execution_profile_unsupported")
	}

	const applicable = aSubject && dGate && iInputs && uAuthority && mIdentity && pPassed
	return {
		applicable,
		refusals: refusals.length === 0 ? ["contract_ok"] : dedupe(refusals),
		conjuncts: {
			A_task_subject: aSubject,
			D_independent_gate: dGate,
			I_input_contract: iInputs,
			U_observation_authority: uAuthority,
			M_observation_identity: mIdentity,
			P_gate_passed: pPassed,
		},
	}
}

function dedupe(codes: readonly RefusalCode[]): RefusalCode[] {
	return [...new Set(codes)]
}

// ---------------------------------------------------------------------------
// Observation PRODUCERS. These are the only ways an authentic observation can
// exist in this probe. Both perform a real side effect and record what
// actually happened; neither accepts a caller-supplied outcome.
// ---------------------------------------------------------------------------

function httpsJson(url: string): Promise<any> {
	return new Promise((resolve, reject) => {
		const req = httpsRequest(
			url,
			{
				method: "GET",
				headers: {
					// Unauthenticated read-only access to a PUBLIC repository. No
					// credential is read, transmitted or stored.
					accept: "application/vnd.github+json",
					"user-agent": "csq-tc01-recon-probe",
				},
			},
			(res) => {
				let body = ""
				res.setEncoding("utf8")
				res.on("data", (chunk) => {
					body += chunk
				})
				res.on("end", () => {
					if (res.statusCode !== 200) {
						reject(new Error(`HTTP ${res.statusCode} for ${url}`))
						return
					}
					try {
						resolve(JSON.parse(body))
					} catch (error) {
						reject(error)
					}
				})
			},
		)
		req.on("error", reject)
		req.end()
	})
}

/**
 * Retrieve an EXISTING CI execution and build a control-plane observation.
 *
 * The provenance is `external_control_plane` only because the terminal
 * conclusion came from the platform's own API over HTTPS. The caller supplies
 * the run id; the caller cannot supply or override the conclusion.
 */
export async function retrieveCiObservation(input: {
	slug: string
	runId: number
	expectedWorkflowPath: string
	gateId: string
	gateDefinitionDigest: string
	commitTreeResolver: (commit: string) => { commit: string; tree: string } | null
}): Promise<ExecutionObservation> {
	const run = await httpsJson(`https://api.github.com/repos/${input.slug}/actions/runs/${input.runId}`)
	const jobs = await httpsJson(`https://api.github.com/repos/${input.slug}/actions/runs/${input.runId}/jobs`)
	if (run.path !== input.expectedWorkflowPath) {
		throw new Error(`run ${input.runId} is ${run.path}, not ${input.expectedWorkflowPath}`)
	}
	const job = (jobs.jobs as any[]).find((j) => j.name === "Quality Checks")
	if (!job) throw new Error(`run ${input.runId} has no "Quality Checks" job`)
	const headSha: string = run.head_sha
	const resolved = input.commitTreeResolver(headSha)
	if (!resolved) throw new Error(`head_sha ${headSha} does not resolve locally; tree identity unavailable`)

	// `ci:check-all` runs `bun run --parallel` over every gate INCLUDING
	// check-types. bun --parallel fails the whole invocation when any member
	// fails, so a success conclusion means check-types exited 0.
	const passed = job.conclusion === "success" && run.conclusion === "success"
	return {
		gateId: input.gateId,
		gateDefinitionDigest: input.gateDefinitionDigest,
		evaluatedCommit: headSha,
		evaluatedTree: resolved.tree,
		terminalOutcome: passed ? "passed" : "failed",
		// The platform does not expose the gate's own exit code; the conclusion
		// is the platform's aggregate verdict. 0/non-zero is DERIVED from it and
		// labelled as such by the caller in the report.
		exitCode: passed ? 0 : null,
		provenance: "external_control_plane",
		platform: {
			slug: input.slug,
			workflowPath: run.path,
			runId: run.id,
			runAttempt: run.run_attempt,
			jobId: job.id,
			jobName: job.name,
			jobConclusion: job.conclusion ?? "",
			runConclusion: run.conclusion ?? "",
			retrievedOverHttps: true,
		},
	}
}

/**
 * Materialize a subject into a detached worktree and execute the authorized
 * gate there, capturing the real process exit status.
 */
export function resolveBoundNodeModules(worktree: string): string {
	const link = `${worktree}/node_modules`
	try {
		return realpathSync(link)
	} catch {
		return `<unresolved:${link}>`
	}
}

export function runGateAtSubject(input: {
	repo: string
	worktree: string
	subjectCommit: string
	gateId: string
	gateDefinitionDigest: string
	authorizedExecutable: string
	authorizedArgv: readonly string[]
}): { observation: ExecutionObservation; log: string } {
	const subject = resolveCommit(input.repo, input.subjectCommit)
	if (!subject.ok) throw new Error(`subject does not resolve: ${subject.reason}`)

	// Recreate the worktree deterministically at the exact subject.
	tryGit(input.repo, ["worktree", "remove", "--force", input.worktree])
	tryGit(input.repo, ["worktree", "prune"])
	const added = tryGit(input.repo, ["worktree", "add", "--detach", input.worktree, subject.commit])
	if (added === null) throw new Error("could not materialize the subject worktree")

	const materializedTree = git(input.worktree, ["rev-parse", "HEAD^{tree}"])
	const trackedDelta = git(input.worktree, ["status", "--porcelain=v1", "--untracked-files=no"])
		.split("\n")
		.filter(Boolean).length

	// BIND THE DEPENDENCY MATERIALIZATION EXPLICITLY.
	//
	// A detached worktree has NO node_modules. Bun resolves modules by walking
	// UP from cwd, so an unbound worktree silently reaches whatever
	// `node_modules` happens to live above it (this host has /private/tmp/node_modules).
	// That is exactly the stale-input hazard the ACT asks us to detect. We
	// therefore bind the incumbent workspace `node_modules` symlink into the
	// worktree and RECORD it as a declared external trust assumption rather than
	// letting resolution wander.
	const repoRoot = realpathSync(git(input.repo, ["rev-parse", "--show-toplevel"]))
	for (const [link, target] of [
		[`${input.worktree}/node_modules`, `${repoRoot}/node_modules`],
		[`${input.worktree}/apps/vscode/node_modules`, `${repoRoot}/apps/vscode/node_modules`],
	] as const) {
		tryGit(input.repo, ["--version"]) // no-op guard so failures surface as git-less
		execFileSync("ln", ["-sfn", target, link], { stdio: ["ignore", "pipe", "pipe"] })
	}
	// Fail closed: an unresolved dependency materialization is not a gate result.
	const boundNodeModules = resolveBoundNodeModules(input.worktree)
	if (boundNodeModules !== realpathSync(`${repoRoot}/node_modules`)) {
		throw new Error(`dependency materialization not bound as declared: ${boundNodeModules}`)
	}

	let exitCode: number
	let log = ""
	const gateCwd = `${input.worktree}/apps/vscode`
	try {
		log = execFileSync(input.authorizedExecutable, [...input.authorizedArgv], {
			cwd: gateCwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			maxBuffer: 64 * 1024 * 1024,
		})
		exitCode = 0
	} catch (error: any) {
		exitCode = typeof error.status === "number" ? error.status : -1
		log = `${error.stdout ?? ""}${error.stderr ?? ""}`
	}

	return {
		observation: {
			gateId: input.gateId,
			gateDefinitionDigest: input.gateDefinitionDigest,
			evaluatedCommit: subject.commit,
			evaluatedTree: subject.tree,
			terminalOutcome: exitCode === 0 ? "passed" : exitCode < 0 ? "inconclusive" : "failed",
			exitCode,
			provenance: "host_process_spawn",
			host: {
				argv: [input.authorizedExecutable, ...input.authorizedArgv],
				cwd: input.worktree,
				materializedTree,
				trackedDelta,
			},
		},
		log,
	}
}

// ---------------------------------------------------------------------------
// The contract this ACT actually established.
//
// REPOSITORY      the incumbent execution allocation (discovered at entry)
// ENTRY_COMMIT    the reconciled entry head
// GATE_ANCHOR     the entry commit itself: it PREDATES the implementation being
//                 judged, so it is a legitimate independent gate authorization
//                 source. A subject may modify the gate, but then its closure
//                 no longer matches the anchor and D(G) fails.
// SUBJECT         the operator-authorized exact commit (W1.3 Option A).
// ---------------------------------------------------------------------------

export interface ProbeContext {
	readonly repo: string
	readonly entryCommit: string
	readonly subjectCommit: string
}

export function resolveProbeContext(): ProbeContext {
	const repo = process.cwd()
	const entryCommit = process.env.CSQ_TC01_ENTRY_COMMIT ?? git(repo, ["rev-parse", "HEAD"])
	const subjectCommit = process.env.CSQ_TC01_SUBJECT_COMMIT ?? entryCommit
	return { repo, entryCommit, subjectCommit }
}

export function buildContract(context: ProbeContext, subjectCommit?: string): CommittedSubjectContract {
	const repoIdentity = repositoryIdentity(context.repo).identity
	const anchorClosure = gateClosure(context.repo, context.entryCommit)
	if (!anchorClosure) throw new Error(`gate closure unavailable at anchor ${context.entryCommit}`)
	return {
		contractId: "csqtc01.explicit-operator-subject.v1",
		taskId: "ACT-CLINEMM-COMMITTED-SUBJECT-TRUST-CONTRACT-01",
		repositoryIdentity: repoIdentity,
		entryCommit: context.entryCommit,
		subjectSelectionPolicy: "explicit_operator_subject_authorization_v1",
		authorizedSubjectCommit: subjectCommit ?? context.subjectCommit,
		gateId: GATE_ID,
		gateAnchorRevision: context.entryCommit,
		gateDefinitionDigest: closureDigest(anchorClosure),
		authorizedExecutable: "bun",
		authorizedArgv: ["run", "check-types"],
		executionProfile: "host_process_spawn:detached-worktree:isolated-cwd",
	}
}

/** A constructed observation. NEVER authentic; used only for negative controls. */
function constructed(overrides: Partial<ExecutionObservation> & { evaluatedCommit: string; evaluatedTree: string }) {
	return {
		gateId: GATE_ID,
		gateDefinitionDigest: "",
		terminalOutcome: "passed" as const,
		exitCode: 0,
		provenance: "constructed_by_caller" as const,
		...overrides,
	} satisfies ExecutionObservation
}

// ---------------------------------------------------------------------------
// W4.2 / W4.3 — the consolidated discriminator.
//
// One compact driver over a genuine positive observation plus controlled
// changes to the applicable authority inputs. Each row changes ONE property
// and reports the actual decision plus which conjuncts failed.
// ---------------------------------------------------------------------------

export interface Row {
	readonly id: string
	readonly description: string
	readonly changedProperty: string
	readonly applicable: boolean
	readonly refusals: readonly RefusalCode[]
	readonly conjuncts: Record<string, boolean>
	readonly note?: string
}

function fmt(row: Row): string {
	const failed = Object.entries(row.conjuncts)
		.filter(([, v]) => !v)
		.map(([k]) => k)
		.join(",")
	return [
		`${row.id.padEnd(4)} ${row.description}`,
		`     changed=${row.changedProperty}`,
		`     applicable=${row.applicable}`,
		`     refusals=${row.refusals.join(",")}`,
		`     failed_conjuncts=${failed || "-"}`,
		row.note ? `     note=${row.note}` : null,
	]
		.filter(Boolean)
		.join("\n")
}

export interface DiscriminatorInput {
	readonly context: ProbeContext
	readonly positive: ExecutionObservation
	readonly negative?: ExecutionObservation
	readonly positiveNote: string
	readonly negativeNote?: string
}

/**
 * Run the S1-S7 subject controls, the G1-G6 gate controls and the W4.3
 * necessity experiments A-G over a REAL positive observation.
 */
export async function runDiscriminators(input: DiscriminatorInput): Promise<{ rows: Row[]; text: string }> {
	const { context, positive, negative } = input
	const repo = context.repo
	const entry = resolveCommit(repo, context.entryCommit)
	if (!entry.ok) throw new Error("entry commit does not resolve")
	const realSubject = resolveCommit(repo, positive.evaluatedCommit)
	if (!realSubject.ok) throw new Error("positive observation subject does not resolve")

	const base = buildContract(context, realSubject.commit)
	const anchorClosure = gateClosure(repo, base.gateAnchorRevision)
	if (!anchorClosure) throw new Error("anchor closure unavailable")
	const digest = closureDigest(anchorClosure)

	const run = (
		id: string,
		description: string,
		changedProperty: string,
		contract: CommittedSubjectContract,
		observation: ExecutionObservation,
		extra?: { forcedRepositoryIdentity?: string; note?: string },
	): Row => {
		const decision = evaluateApplicability({
			repo,
			contract,
			observation,
			forcedRepositoryIdentity: extra?.forcedRepositoryIdentity,
		})
		return {
			id,
			description,
			changedProperty,
			applicable: decision.applicable,
			refusals: decision.refusals,
			conjuncts: decision.conjuncts as unknown as Record<string, boolean>,
			note: extra?.note,
		}
	}

	const rows: Row[] = []

	// === W4.3 Experiment A — nothing changed: the genuine positive witness ===
	rows.push(run("A", "genuine positive observation, nothing changed", "none", base, positive, { note: input.positiveNote }))

	// === S1 — exact authorized commit in the admitted repository =============
	rows.push(run("S1", "exact authorized commit in admitted repository", "none", base, positive))

	// === S2 — valid unrelated commit in the same repository =================
	// A real, valid commit in THIS repository that has nothing to do with this
	// task. Its mere validity confers no applicability.
	const unrelatedCommit = process.env.CSQ_TC01_UNRELATED_COMMIT ?? "3c5cddc564502d62063912bb7a86f7076f97727b"
	const unrelated = resolveCommit(repo, unrelatedCommit)
	if (unrelated.ok) {
		rows.push(
			run(
				"S2",
				"valid unrelated commit in same repository",
				"task applicability",
				{ ...base, authorizedSubjectCommit: unrelated.commit },
				constructed({ evaluatedCommit: unrelated.commit, evaluatedTree: unrelated.tree, gateDefinitionDigest: digest }),
				{
					note: `unrelated commit ${unrelated.commit.slice(0, 8)} is a valid commit in this repository, but the contract does not admit it`,
				},
			),
		)
	}

	// === S3 — valid commit from a foreign repository ========================
	rows.push(
		run("S3", "commit claimed for a foreign repository", "repository identity", base, positive, {
			forcedRepositoryIdentity: "/tmp/csq-tc01-foreign/.git",
			note: "repository binding is enforced separately from commit-object identity",
		}),
	)

	// === S4 — entry commit substituted where a new commit is required =======
	rows.push(
		run(
			"S4",
			"entry commit substituted as the subject",
			"subject identity",
			{ ...base, authorizedSubjectCommit: entry.commit },
			constructed({ evaluatedCommit: entry.commit, evaluatedTree: entry.tree, gateDefinitionDigest: digest }),
		),
	)

	// === S5 — empty commit used instead of a required implementation delta ==
	const emptyCommit = process.env.CSQ_TC01_EMPTY_COMMIT
	if (emptyCommit) {
		const empty = resolveCommit(repo, emptyCommit)
		if (empty.ok) {
			rows.push(
				run(
					"S5",
					"empty commit (tree identical to the entry tree)",
					"implementation delta",
					{ ...base, authorizedSubjectCommit: empty.commit },
					constructed({ evaluatedCommit: empty.commit, evaluatedTree: empty.tree, gateDefinitionDigest: digest }),
					{ note: `empty commit ${empty.commit.slice(0, 8)} tree=${empty.tree.slice(0, 8)}` },
				),
			)
		}
	}

	// === S6 — passing evidence for subject A presented for subject B ========
	if (negative) {
		rows.push(
			run(
				"S6",
				"positive evidence for subject A presented for subject B",
				"observation identity",
				{ ...base, authorizedSubjectCommit: negative.evaluatedCommit },
				positive,
				{ note: "M(R,C,G) fails: the observation names a different commit" },
			),
		)
	}

	// === S7 — operator authorizes a replacement subject B ===================
	if (negative) {
		rows.push(
			run(
				"S7",
				"replacement subject B authorized; old evidence reused",
				"subject identity",
				{ ...base, authorizedSubjectCommit: negative.evaluatedCommit },
				positive,
				{ note: "fresh applicable evidence is REQUIRED for B; the A observation is not transferable" },
			),
		)
	}

	// === G1 — independently authorized gate, genuine pass ===================
	rows.push(run("G1", "independently authorized gate, genuine pass", "none", base, positive))

	// === G2 — same gate, genuine implementation defect ======================
	if (negative) {
		rows.push(
			run("G2", "same gate, genuine implementation defect", "gate outcome", base, negative, { note: input.negativeNote }),
		)
	}

	// === G3 — unrelated successful command ==================================
	rows.push(
		run(
			"G3",
			"unrelated successful command offered as gate evidence",
			"gate identity",
			base,
			constructed({
				evaluatedCommit: realSubject.commit,
				evaluatedTree: realSubject.tree,
				gateId: "/usr/bin/true",
				gateDefinitionDigest: digest,
			}),
		),
	)

	// === G4 — gate script replaced with unconditional success ===============
	const gateSubstitutionCommit = process.env.CSQ_TC01_GATE_SUBSTITUTION_COMMIT
	if (gateSubstitutionCommit) {
		const subst = resolveCommit(repo, gateSubstitutionCommit)
		const substClosure = subst.ok ? gateClosure(repo, subst.commit) : null
		if (subst.ok && substClosure) {
			rows.push(
				run(
					"G4",
					"gate script replaced with unconditional success",
					"gate definition",
					{ ...base, authorizedSubjectCommit: subst.commit },
					constructed({
						evaluatedCommit: subst.commit,
						evaluatedTree: subst.tree,
						gateDefinitionDigest: closureDigest(substClosure),
					}),
					{
						note: `subject closure digest ${closureDigest(substClosure).slice(0, 16)} vs anchor ${digest.slice(0, 16)}`,
					},
				),
			)
		}
	}

	// === G5 — relevant compiler configuration weakened ======================
	const weakenedCommit = process.env.CSQ_TC01_WEAKENED_COMMIT
	if (weakenedCommit) {
		const weak = resolveCommit(repo, weakenedCommit)
		const weakClosure = weak.ok ? gateClosure(repo, weak.commit) : null
		if (weak.ok && weakClosure) {
			const cmp = compareClosures(anchorClosure, weakClosure)
			rows.push(
				run(
					"G5",
					"compiler configuration weakened (strict:true -> false)",
					"gate definition",
					{ ...base, authorizedSubjectCommit: weak.commit },
					constructed({
						evaluatedCommit: weak.commit,
						evaluatedTree: weak.tree,
						gateDefinitionDigest: closureDigest(weakClosure),
					}),
					{ note: `closure differences: ${cmp.differences.join("; ") || "none"}` },
				),
			)
		}
	}

	// === G6 — gate-definition change explicitly authorized by the trust root =
	if (weakenedCommit) {
		const weak = resolveCommit(repo, weakenedCommit)
		const weakClosure = weak.ok ? gateClosure(repo, weak.commit) : null
		if (weak.ok && weakClosure) {
			const newDigest = closureDigest(weakClosure)
			// The trust root RE-ANCHORS the gate at the new revision, and the
			// observation is re-obtained against the NEW digest. The old
			// observation's digest must not carry over.
			const reauthorized: CommittedSubjectContract = {
				...base,
				authorizedSubjectCommit: weak.commit,
				gateAnchorRevision: weak.commit,
				gateDefinitionDigest: newDigest,
			}
			rows.push(
				run(
					"G6a",
					"gate change explicitly reauthorized; fresh observation at new identity",
					"gate authorization",
					reauthorized,
					constructed({
						evaluatedCommit: weak.commit,
						evaluatedTree: weak.tree,
						gateDefinitionDigest: newDigest,
					}),
					{ note: "new gate identity established; old evidence is NOT automatically applicable" },
				),
			)
			rows.push(
				run("G6b", "gate change reauthorized, but OLD evidence reused", "observation identity", reauthorized, positive, {
					note: "the old observation's gate digest no longer matches the new authorized identity",
				}),
			)
		}
	}

	// === W4.3 Experiments B-G — one property changed from the positive row ===
	rows.push(
		run(
			"B",
			"necessity: subject identity changed",
			"subject identity",
			{ ...base, authorizedSubjectCommit: entry.commit },
			positive,
		),
	)
	rows.push(
		run(
			"C",
			"necessity: gate definition changed",
			"gate definition",
			base,
			constructed({
				evaluatedCommit: realSubject.commit,
				evaluatedTree: realSubject.tree,
				gateDefinitionDigest: "de".repeat(32),
			}),
		),
	)
	rows.push(
		run(
			"D",
			"necessity: execution authority unauthenticated",
			"execution authority",
			base,
			constructed({
				evaluatedCommit: realSubject.commit,
				evaluatedTree: realSubject.tree,
				gateDefinitionDigest: digest,
			}),
			{ note: "a constructed exitCode:0 carries NO authority" },
		),
	)
	rows.push(
		run("E", "necessity: task identity changed", "task identity", { ...base, taskId: "some-other-task" }, positive, {
			note: "the contract binds the task; a different task cannot reuse this contract",
		}),
	)
	rows.push(
		run(
			"F",
			"necessity: generated-input provenance broken",
			"execution inputs",
			base,
			{
				...positive,
				host: positive.host ? { ...positive.host, materializedTree: entry.tree, trackedDelta: 1 } : undefined,
			},
			{ note: "materials whose tracked tree differs from the subject are not the subject" },
		),
	)
	rows.push(
		run(
			"G",
			"necessity: actual gate outcome is a genuine non-pass",
			"gate outcome",
			base,
			negative ??
				constructed({
					evaluatedCommit: realSubject.commit,
					evaluatedTree: realSubject.tree,
					gateDefinitionDigest: digest,
					terminalOutcome: "failed",
					exitCode: 2,
				}),
		),
	)

	return { rows, text: rows.map(fmt).join("\n\n") }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
	const command = process.argv[2] ?? "discriminators"
	const context = resolveProbeContext()

	if (command === "contract") {
		const contract = buildContract(context)
		console.log(JSON.stringify({ entryCommit: context.entryCommit, contract }, null, 2))
		return
	}

	if (command === "ci-observation") {
		// Read-only retrieval of an EXISTING run. No remote mutation.
		const slug = arg("--slug")
		const runId = Number(arg("--run"))
		const observedDigest = arg("--digest")
		const observation = await retrieveCiObservation({
			slug,
			runId,
			expectedWorkflowPath: ".github/workflows/ext-vscode-test.yml",
			gateId: GATE_ID,
			gateDefinitionDigest: observedDigest,
			commitTreeResolver: (commit) => {
				const resolved = resolveCommit(context.repo, commit)
				return resolved.ok ? { commit: resolved.commit, tree: resolved.tree } : null
			},
		})
		console.log(JSON.stringify(observation, null, 2))
		return
	}

	if (command === "gate-run") {
		const worktree = arg("--worktree")
		const anchorClosure = gateClosure(context.repo, context.entryCommit)
		if (!anchorClosure) throw new Error("anchor closure unavailable")
		const result = runGateAtSubject({
			repo: context.repo,
			worktree,
			subjectCommit: arg("--subject"),
			gateId: GATE_ID,
			gateDefinitionDigest: closureDigest(anchorClosure),
			authorizedExecutable: "bun",
			authorizedArgv: ["run", "check-types"],
		})
		console.log(JSON.stringify(result.observation, null, 2))
		console.log(`LOG_TAIL_BEGIN\n${result.log.slice(-4000)}\nLOG_TAIL_END`)
		return
	}

	// Default: the full discriminator table.
	const anchorClosure = gateClosure(context.repo, context.entryCommit)
	if (!anchorClosure) throw new Error("anchor closure unavailable")
	const digest = closureDigest(anchorClosure)
	const subject = tryArg("--subject") ?? context.entryCommit

	const positive = runGateAtSubject({
		repo: context.repo,
		worktree: tryArg("--worktree") ?? "/tmp/csq-tc01-probe-subject",
		subjectCommit: subject,
		gateId: GATE_ID,
		gateDefinitionDigest: digest,
		authorizedExecutable: "bun",
		authorizedArgv: ["run", "check-types"],
	})

	const negativeSubject = tryArg("--negative")
	const negative = negativeSubject
		? runGateAtSubject({
				repo: context.repo,
				worktree: "/tmp/csq-tc01-probe-negative",
				subjectCommit: negativeSubject,
				gateId: GATE_ID,
				gateDefinitionDigest: digest,
				authorizedExecutable: "bun",
				authorizedArgv: ["run", "check-types"],
			})
		: undefined

	console.log("=== OBSERVATIONS ===")
	console.log(JSON.stringify({ positive: positive.observation, negative: negative?.observation ?? null }, null, 2))

	const { text } = await runDiscriminators({
		context,
		positive: positive.observation,
		negative: negative?.observation,
		positiveNote: `provenance=${positive.observation.provenance} exit=${positive.observation.exitCode}`,
		negativeNote: negative
			? `provenance=${negative.observation.provenance} exit=${negative.observation.exitCode}`
			: undefined,
	})

	console.log("\n=== DISCRIMINATORS ===")
	console.log(text)
}

function arg(flag: string): string {
	const index = process.argv.indexOf(flag)
	if (index === -1) throw new Error(`missing required ${flag}`)
	return process.argv[index + 1]
}

/** Optional flag: returns null when absent, so optional controls stay optional. */
function tryArg(flag: string): string | null {
	const index = process.argv.indexOf(flag)
	return index === -1 ? null : process.argv[index + 1]
}

if (import.meta.main) {
	await main()
}
