/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-SIMPLIFICATION-01 (LQS-01) —
 * THE LOCAL WORKING-COPY QUALIFICATION RECEIPT.
 *
 * WHAT IT IS
 * ----------
 * The routine qualification seam. It runs ONE host-authorized engineering
 * check inside the INCUMBENT working copy, through the INCUMBENT
 * `CommandJobManager`, and composes a receipt out of facts the host itself
 * observed:
 *
 *   authorized check (host-owned definition)
 *     -> `CommandJobManager.start` (a REAL child process)
 *        -> the manager's own terminal snapshot (state / exit code)
 *           -> post-execution source conservation
 *              -> a run-scoped receipt
 *
 * It replaces mandatory isolated committed-subject materialisation on the
 * routine path. It does NOT replace the isolated producer
 * (`committed-subject-qualification.ts`, CSQ-02A/C1), which stays an
 * explicitly experimental stronger-assurance implementation.
 *
 * WHY A NEW MODULE IS JUSTIFIED
 * -----------------------------
 * The incumbent consumer (`executable-qualification-consumer.ts`) is bound to
 * the isolated predicate: one fixed predicate id, fixed oracle/harness
 * fixtures, and a staged dependency snapshot under `node_modules`. The missing
 * thing on the routine path is not execution — that authority already exists
 * — it is the MINIMUM MISSING IDENTITY: which check, whose task/workspace,
 * and which source subject. This module composes exactly that, and reuses
 * `CommandJobManager` for execution and the incumbent producer-capability
 * technique for authenticity.
 *
 * ASSURANCE SCOPE (FROZEN, AND NARROWER THAN THE ISOLATED PRODUCER)
 * -----------------------------------------------------------------
 * `LOCAL_ENGINEERING_CHECK`. The result is host-observed and bound to the
 * source state observed at BOTH endpoints. It is NOT isolated
 * committed-subject execution, and it does NOT claim continuous source
 * immutability, dependency hermeticity or adversarial-workload assurance.
 *
 * THE MODEL CANNOT REACH THIS
 * ---------------------------
 * A check definition is host-owned: it is admitted through
 * `declareAuthorizedLocalCheck`, which mints an in-process capability. The
 * model never supplies an executable, an argv or a working directory. Nothing
 * here is exposed through the model-facing ledger tool.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync } from "node:fs"
import path from "node:path"

import type { AgentToolContext } from "@cline/shared"

import { Logger } from "@/shared/services/Logger"
import type { CommandJobManager } from "../command-job-manager"

/**
 * The receipt scheme. Bumping it invalidates every earlier receipt: a
 * consumer compares it as part of the definition identity.
 */
export const TWL_LOCAL_QUALIFICATION_SCHEME = "lqs01.local-working-copy.v2"

/** The producer identity carried on every receipt this module mints. */
export const TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY = "clinemm.task-work-ledger.local-working-copy.v1"

/**
 * The ORACLE identity a local working-copy authority is stamped with.
 *
 * The incumbent isolated producer stamps the trusted-expectations oracle
 * digest, so this identity distinguishes an authority a LOCAL check
 * established from one the ISOLATED producer established. A consumer of either
 * scope uses it to judge only its own authority.
 */
export const TWL_LOCAL_QUALIFICATION_ORACLE = "local-working-copy"

/**
 * The frozen assurance classification of a local receipt.
 *
 * These are EVIDENCE CLASSIFICATIONS, not public protocol fields: they are
 * carried on the in-process receipt only.
 */
export const TWL_LOCAL_QUALIFICATION_ASSURANCE = Object.freeze({
	scope: "LOCAL_ENGINEERING_CHECK" as const,
	executionWorkspace: "INCUMBENT_WORKING_COPY" as const,
	executionResult: "HOST_OBSERVED" as const,
	sourceBinding: "PRE_POST_ENDPOINT_COMPARISON" as const,
	continuousSourceImmutability: "NOT_CLAIMED" as const,
	dependencyHermeticity: "NOT_CLAIMED" as const,
	adversarialWorkloadAssurance: "NOT_CLAIMED" as const,
})

/** The qualification scope a consumer demands. */
export type TWLLocalAssuranceRequirement = "LOCAL_ENGINEERING_CHECK" | "ISOLATED_COMMITTED_SUBJECT"

/**
 * A host-authorized engineering check.
 *
 * Every field is host data. `relevantPaths` bounds the untracked inputs that
 * can affect the check: an untracked file outside them (a build cache, an
 * unrelated artefact) does not enter the source identity, so cache reuse is
 * not treated as source mutation.
 */
/** The AUTHORIZED oracle identity: the expectation bytes the host trusts. */
export interface TWLAuthorizedOracleIdentity {
	/** Workspace-relative path of the file the invocation executes as its oracle. */
	readonly relativePath: string
	/** The digest of the AUTHORIZED oracle bytes, computed by the HOST. */
	readonly digest: string
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W2) — THE
 * ORACLE IS PART OF THE AUTHORIZED DEFINITION.
 *
 * The predecessor bound the check's DECLARED shape (executable, argv, cwd,
 * deadline, success criterion, relevant subject paths) and nothing about the
 * EXPECTATION those inputs measure. The oracle is an ordinary workspace file, so
 * the agent could rewrite it into an unconditional success, commit it, and the
 * next execution would report a genuine `pass` — a changed expectation silently
 * became a qualification. The declaration was never renewed; only the bytes
 * moved.
 *
 * `authorizedOracle` is supplied by the HOST at authorization time, from the
 * oracle bytes the host itself trusts. It is therefore:
 *
 *   - part of `definitionDigest`, so evidence produced against a different
 *     oracle is evidence for a DIFFERENT predicate;
 *   - re-verified by the producer against the LIVE bytes immediately before the
 *     invocation, so a rewritten oracle is refused (`oracle_not_authorized`)
 *     instead of being measured as a pass;
 *   - never derivable from the workspace at verification time: the agent may
 *     PROPOSE an oracle revision by editing and committing the file, but it
 *     cannot authorize that revision. Only a new host declaration can.
 */
export interface TWLAuthorizedLocalCheck {
	readonly checkId: string
	readonly executable: string
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly successCriterion: "exit_status_zero"
	readonly relevantPaths: readonly string[]
	readonly authorizedOracle?: TWLAuthorizedOracleIdentity
	/**
	 * ACT-CLINEMM-DEV-02C-02 (F94, W2.3) — THE AUTHORIZED VERIFICATION POLICY.
	 *
	 * The oracle alone pins what the INVOCATION MEANS (the dispatch). It does not
	 * pin what the invocation EVALUATES: the canonical typecheck contract is a
	 * COMPOSITION (`bun run check-types` -> `tsc --noEmit` -> the compiler
	 * project), so a change to `apps/vscode/tsconfig.json` removes the diagnostic
	 * from the evaluated set while the pinned dispatch and the erroneous
	 * implementation stay byte-identical. Measured at DEV-02C-02 entry: the
	 * weakened project executed and was recorded as a genuine `pass` under the
	 * PREVIOUS authorization.
	 *
	 * This manifest is the HOST's declaration of every remaining input that
	 * defines what "passing" means. It is:
	 *
	 *   - part of `definitionDigest`, so a receipt can only ever be bound to the
	 *     policy the host authorized;
	 *   - re-hashed against the LIVE bytes immediately before the invocation, so
	 *     an altered policy is `oracle_not_authorized` — never a pass;
	 *   - never derived from the workspace at verification time. An agent may
	 *     PROPOSE a policy revision by editing and committing the file; only a
	 *     fresh host declaration can authorize it.
	 *
	 * ABSENT means "this check declares no policy closure", which is exactly the
	 * incumbent single-file behaviour and keeps every existing digest unchanged.
	 */
	readonly authorizedPolicyFiles?: readonly TWLAuthorizedOracleIdentity[]
	readonly definitionDigest: string
}

/** The unchecked shape a host supplies to `declareAuthorizedLocalCheck`. */
export type TWLAuthorizedLocalCheckSpec = Omit<TWLAuthorizedLocalCheck, "definitionDigest">

/**
 * In-process host authority over check definitions.
 *
 * This mirrors the incumbent producer's capability technique: the capability
 * is a fact about OBJECT IDENTITY, so a look-alike literal cannot forge it and
 * it is never serialised. The admission seam is in-process host code — it is
 * never reachable from the model-facing ledger tool.
 */
const AUTHORIZED_CHECKS = new WeakSet<object>()

/** Whether this exact object carries host check authority. */
export function hasAuthorizedLocalCheckCapability(check: object): boolean {
	return AUTHORIZED_CHECKS.has(check)
}

/** Digest over the check's own definition bytes. */
function computeCheckDefinitionDigest(spec: TWLAuthorizedLocalCheckSpec): string {
	const material = JSON.stringify({
		scheme: TWL_LOCAL_QUALIFICATION_SCHEME,
		checkId: spec.checkId,
		executable: spec.executable,
		argv: [...spec.argv],
		cwdRelative: spec.cwdRelative,
		executionDeadlineMs: spec.executionDeadlineMs,
		successCriterion: spec.successCriterion,
		relevantPaths: [...spec.relevantPaths],
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W2):
		// the AUTHORIZED expectation is part of the definition, so evidence
		// produced against a different oracle is evidence for a DIFFERENT
		// predicate. The key is added ONLY when a host declares an oracle, so
		// every check that declares none keeps its incumbent digest exactly.
		...(spec.authorizedOracle === undefined
			? {}
			: { authorizedOracle: { relativePath: spec.authorizedOracle.relativePath, digest: spec.authorizedOracle.digest } }),
		// ACT-CLINEMM-DEV-02C-02 (F94, W2.3): the AUTHORIZED POLICY CLOSURE is part
		// of the definition too. A receipt minted under one policy therefore can
		// never bind a proposition evaluated under another. Added ONLY when the
		// host declares one, so every incumbent digest is conserved exactly.
		...(spec.authorizedPolicyFiles === undefined
			? {}
			: {
					authorizedPolicyFiles: spec.authorizedPolicyFiles.map((file) => ({
						relativePath: file.relativePath,
						digest: file.digest,
					})),
				}),
	})
	return `sha256:${createHash("sha256").update(material).digest("hex")}`
}

/**
 * Admit a check definition and mint its host capability.
 *
 * Host-side only. Callers are host modules (and their tests) that own the
 * trusted definition; the model never supplies one.
 */
export function declareAuthorizedLocalCheck(spec: TWLAuthorizedLocalCheckSpec): TWLAuthorizedLocalCheck {
	const check: TWLAuthorizedLocalCheck = Object.freeze({
		checkId: spec.checkId,
		executable: spec.executable,
		argv: Object.freeze([...spec.argv]),
		cwdRelative: spec.cwdRelative,
		executionDeadlineMs: spec.executionDeadlineMs,
		successCriterion: spec.successCriterion,
		relevantPaths: Object.freeze([...spec.relevantPaths]),
		...(spec.authorizedOracle === undefined ? {} : { authorizedOracle: Object.freeze({ ...spec.authorizedOracle }) }),
		...(spec.authorizedPolicyFiles === undefined
			? {}
			: {
					authorizedPolicyFiles: Object.freeze(
						spec.authorizedPolicyFiles.map((file) =>
							Object.freeze({ relativePath: file.relativePath, digest: file.digest }),
						),
					),
				}),
		definitionDigest: computeCheckDefinitionDigest(spec),
	})
	AUTHORIZED_CHECKS.add(check)
	return check
}

/**
 * The source subject observed at one endpoint.
 *
 * ONE NAMESPACE (F03): every path here is REPOSITORY-relative, resolved from the
 * canonical git top level, never from the supplied workspace root. A workspace
 * that is a subdirectory of the repository therefore keeps observing the same
 * canonical subject, and `workspacePrefix` records the relationship explicitly.
 */
export interface TWLLocalSourceSubject {
	/** The canonical git top level (realpath). */
	readonly repositoryRoot: string
	/** The working copy the check was authorized against. */
	readonly workspaceRoot: string
	/** Repository-relative prefix of `workspaceRoot` (`""` when it IS the root). */
	readonly workspacePrefix: string
	readonly head: string
	readonly headTree: string
	readonly trackedDirtyPaths: readonly string[]
	readonly relevantUntrackedPaths: readonly string[]
	/**
	 * A git index configuration that undermines the clean-source contract
	 * (`assume_unchanged`, `skip_worktree`, `sparse_checkout`). `null` when the
	 * index is ordinary. FRESHNESS MUST NOT BE CLAIMED THROUGH IT (F02).
	 */
	readonly unsupportedIndexState: string | null
	/** Relevant inputs that exist but could not be read (fail closed, never `absent`). */
	readonly unreadableRelevantPaths: readonly string[]
	/**
	 * Relevant inputs whose filesystem identity is a SYMBOLIC LINK (F05).
	 *
	 * A link is not an observable input for this qualification mode: its text
	 * is not the content the check consumes, and following it would let the
	 * observed subject differ from the subject the check actually read. The
	 * mode REFUSES such an input instead of pretending to bind it.
	 */
	readonly unsupportedRelevantPaths: readonly string[]
	readonly subjectDigest: string
}

/** A qualification outcome. `invalidated` is never a pass. */
export type TWLLocalQualificationOutcome = "pass" | "fail" | "timeout" | "cancelled" | "unavailable" | "invalidated"

/** Why a qualification produced no pass. */
export type TWLLocalRefusalReason =
	| "check_not_authorized"
	| "oracle_not_authorized"
	| "source_unavailable"
	| "tracked_source_dirty"
	| "unsupported_index_state"
	| "relevant_source_unreadable"
	| "relevant_source_unsupported"
	| "cwd_outside_workspace"
	| "invocation_start_failed"
	| "terminal_observation_unavailable"
	| "invocation_still_running"
	| "execution_substrate_failed"
	| "source_changed_during_execution"
	| "receipt_unverified"
	| "assurance_downgrade_refused"
	| "task_mismatch"
	| "session_mismatch"
	| "workspace_mismatch"
	| "check_mismatch"
	| "definition_mismatch"
	| "outcome_not_pass"
	| "stale_source"

/**
 * What the producer did to SETTLE an owned job whose terminal result was not
 * directly observable.
 *
 * `cancelRequested` is always true on a settlement record: the obligation is
 * requested through the manager's own cancellation authority, and the drain
 * records what that authority reported afterwards.
 */
export interface TWLLocalJobSettlement {
	readonly cancelRequested: boolean
	readonly cancelSucceeded: boolean
	readonly terminalState: string | null
	readonly exitCode: number | null
}

/** One run-scoped receipt. */
export interface TWLLocalQualificationReceipt {
	readonly scheme: string
	readonly producerIdentity: string
	readonly taskId: string
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly checkId: string
	readonly checkDefinitionDigest: string
	readonly commandJobId: string | null
	readonly terminalState: string | null
	readonly exitCode: number | null
	readonly outcome: TWLLocalQualificationOutcome
	readonly refusalReason?: TWLLocalRefusalReason
	readonly source: TWLLocalSourceSubject | null
	readonly postSource: TWLLocalSourceSubject | null
	/** Present iff the producer had to settle a job it could not observe directly. */
	readonly settlement?: TWLLocalJobSettlement
	readonly assurance: typeof TWL_LOCAL_QUALIFICATION_ASSURANCE
}

const RECEIPTS = new WeakSet<object>()

/** Whether this exact object was produced by this module's producer. */
export function hasLocalQualificationCapability(receipt: object): boolean {
	return RECEIPTS.has(receipt)
}

/** Run git and trim its stdout; `null` on any failure. */
function git(root: string, args: readonly string[]): string | null {
	try {
		return execFileSync("git", [...args], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 16 * 1024 * 1024,
		}).trim()
	} catch {
		return null
	}
}

/** The classified outcome of reading one filesystem entry. */
type TWLFileObservation =
	| { readonly kind: "digest"; readonly digest: string }
	| { readonly kind: "absent" }
	| { readonly kind: "unreadable" }

/**
 * Observe ONE filesystem entry without following a symlink out of the tree.
 *
 * ABSENT AND UNREADABLE ARE DISTINCT. A missing file and a file we are not
 * allowed to read must never collapse into the same identity: the first is a
 * legitimate state, the second is a refusal (F05).
 */
function digestEntry(absolutePath: string): TWLFileObservation {
	let stats: ReturnType<typeof lstatSync>
	try {
		stats = lstatSync(absolutePath)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code
		if (code === "ENOENT" || code === "ENOTDIR") return { kind: "absent" }
		return { kind: "unreadable" }
	}
	if (stats.isSymbolicLink()) {
		try {
			const target = readlinkSync(absolutePath)
			return { kind: "digest", digest: `sha256:${createHash("sha256").update(`symlink:${target}`).digest("hex")}` }
		} catch {
			return { kind: "unreadable" }
		}
	}
	if (stats.isDirectory()) return { kind: "absent" }
	try {
		return { kind: "digest", digest: `sha256:${createHash("sha256").update(readFileSync(absolutePath)).digest("hex")}` }
	} catch {
		return { kind: "unreadable" }
	}
}

/** Whether a repository-relative path is inside the check's relevant set. */
function isRelevantPath(relativePath: string, relevantPaths: readonly string[]): boolean {
	return relevantPaths.some((entry) => {
		const normalized = entry.replace(/\/+$/, "")
		return relativePath === normalized || relativePath.startsWith(`${normalized}/`)
	})
}

/** Bound on the number of relevant filesystem entries one observation may walk. */
const MAX_RELEVANT_ENTRIES = 20_000

/** The canonical git top level of a working copy, or `null` when it has none. */
function canonicalRepositoryRoot(workspaceRoot: string): string | null {
	const topLevel = git(workspaceRoot, ["rev-parse", "--show-toplevel"])
	if (topLevel === null || topLevel.length === 0) return null
	try {
		return realpathSync(topLevel)
	} catch {
		return null
	}
}

/**
 * The repository-relative prefix of a workspace root.
 *
 * `""` means the workspace IS the repository root; `null` means it is outside
 * the repository and the subject cannot be expressed in one namespace (F03).
 */
function workspacePrefixOf(repositoryRoot: string, workspaceRoot: string): string | null {
	let resolved: string
	try {
		resolved = realpathSync(workspaceRoot)
	} catch {
		resolved = path.resolve(workspaceRoot)
	}
	const relative = path.relative(repositoryRoot, resolved)
	if (relative.length === 0) return ""
	if (relative.startsWith("..") || path.isAbsolute(relative)) return null
	return relative.split(path.sep).join("/")
}

/**
 * Resolve the authorized working directory, refusing anything outside the
 * workspace — LEXICALLY and PHYSICALLY. `null` is a refusal, never a fallback.
 *
 * A lexical containment check is not sufficient on its own: a symbolic link
 * INSIDE the working copy can make an in-tree path name an out-of-tree
 * directory, and the check would then execute outside the observed subject
 * (F04). So the actual filesystem target is resolved and the PHYSICAL
 * containment is required as well. An unresolvable path is a refusal.
 */
function resolveAuthorizedCwd(workspaceRoot: string, cwdRelative: string): string | null {
	const normalized = cwdRelative.replace(/\\/g, "/")
	if (path.isAbsolute(normalized)) return null
	const resolvedRoot = path.resolve(workspaceRoot)
	const candidate = path.resolve(resolvedRoot, normalized)
	const relative = path.relative(resolvedRoot, candidate)
	if (relative.startsWith("..") || path.isAbsolute(relative)) return null

	let physicalRoot: string
	let physicalCandidate: string
	try {
		physicalRoot = realpathSync(resolvedRoot)
		physicalCandidate = realpathSync(candidate)
	} catch {
		// The authorized directory cannot be established physically, so no
		// check may be launched there.
		return null
	}
	const physicalRelative = path.relative(physicalRoot, physicalCandidate)
	if (physicalRelative.startsWith("..") || path.isAbsolute(physicalRelative)) return null
	return physicalCandidate
}

/**
 * Detect an index configuration that makes `git status` unable to report the
 * truth: `assume-unchanged` / `skip-worktree` entries (git may skip checking
 * them for modifications) and a sparse checkout (F02).
 *
 * This is a REFUSAL, not a general tree verifier: the local qualification mode
 * declares which repository configurations it can qualify.
 */
function detectUnsupportedIndexState(repositoryRoot: string): string | null {
	const sparse = git(repositoryRoot, ["config", "--bool", "core.sparseCheckout"])
	if (sparse === "true") return "sparse_checkout"

	let listing: string
	try {
		listing = execFileSync("git", ["ls-files", "-v", "-z"], {
			cwd: repositoryRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 64 * 1024 * 1024,
		})
	} catch {
		return "index_unreadable"
	}
	for (const entry of listing.split("\u0000")) {
		if (entry.length < 3) continue
		const tag = entry[0]
		if (tag === "S") return "skip_worktree"
		if (tag >= "a" && tag <= "z") return "assume_unchanged"
	}
	return null
}

/**
 * Digest ONE explicitly authorized relevant input, IGNORE-FREE and recursively.
 *
 * Git's ignore rules are deliberately irrelevant here (F01): an explicitly
 * authorized relevant file is part of the subject whether or not `.gitignore`
 * excludes it. A directory is walked; a SYMBOLIC LINK is REFUSED (F05) —
 * following it would make the observed subject differ from the subject the
 * check actually read, and hashing the link text would let the target's
 * content advance while the subject digest stands still.
 */
/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, P1) —
 * A LINKED ANCESTOR IS NOT AN OBSERVABLE INPUT.
 *
 * `lstat` describes the FINAL path component. A relevant input whose LEAF is a
 * real file but whose ANCESTOR directory is a symbolic link therefore passed the
 * leaf-level symlink refusal and was digested from wherever the link pointed —
 * a location the workspace-relative authorization never named.
 *
 * Every ancestor between the repository root and the leaf must be a REAL
 * directory. An ancestor that cannot be inspected is NOT established as real, so
 * it is refused exactly like a linked one.
 */
function hasLinkedAncestor(repositoryRoot: string, repositoryRelativePath: string): boolean {
	const segments = repositoryRelativePath.split("/").filter((segment) => segment.length > 0 && segment !== ".")
	for (let depth = 1; depth < segments.length; depth += 1) {
		const ancestor = path.join(repositoryRoot, ...segments.slice(0, depth))
		try {
			if (lstatSync(ancestor).isSymbolicLink()) return true
		} catch {
			return true
		}
	}
	return false
}

function digestRelevantInput(
	repositoryRoot: string,
	repositoryRelativePath: string,
	contentDigests: Record<string, string>,
	unreadable: Set<string>,
	unsupported: Set<string>,
	budget: { remaining: number },
): "ok" | "unreadable" | "unsupported" | "overflow" {
	// THE ANCESTORS ARE CHECKED BEFORE THE LEAF IS TRUSTED.
	if (hasLinkedAncestor(repositoryRoot, repositoryRelativePath)) {
		unsupported.add(repositoryRelativePath)
		return "unsupported"
	}
	const absolute = path.join(repositoryRoot, repositoryRelativePath)
	let stats: ReturnType<typeof lstatSync>
	try {
		stats = lstatSync(absolute)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code
		if (code === "ENOENT" || code === "ENOTDIR") {
			contentDigests[repositoryRelativePath] = "absent"
			return "ok"
		}
		unreadable.add(repositoryRelativePath)
		return "unreadable"
	}
	if (stats.isSymbolicLink()) {
		unsupported.add(repositoryRelativePath)
		return "unsupported"
	}

	const observation = digestEntry(absolute)
	if (observation.kind === "unreadable") {
		unreadable.add(repositoryRelativePath)
		return "unreadable"
	}
	if (observation.kind === "digest") {
		contentDigests[repositoryRelativePath] = observation.digest
		return "ok"
	}

	let children: string[]
	try {
		children = readdirSync(absolute)
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code
		if (code === "ENOENT" || code === "ENOTDIR") {
			contentDigests[repositoryRelativePath] = "absent"
			return "ok"
		}
		unreadable.add(repositoryRelativePath)
		return "unreadable"
	}

	let settled: "ok" | "unreadable" | "unsupported" = "ok"
	for (const child of [...children].sort()) {
		if (child === ".git") continue
		budget.remaining -= 1
		if (budget.remaining <= 0) return "overflow"
		const childResult = digestRelevantInput(
			repositoryRoot,
			`${repositoryRelativePath}/${child}`,
			contentDigests,
			unreadable,
			unsupported,
			budget,
		)
		if (childResult === "overflow") return "overflow"
		if (childResult === "unreadable") settled = "unreadable"
		else if (childResult === "unsupported" && settled === "ok") settled = "unsupported"
	}
	return settled
}

/**
 * Observe the source subject at ONE endpoint.
 *
 * The identity is a digest over the commit, its tree, the EXACT bytes of every
 * dirty tracked file and EVERY explicitly authorized relevant input. It
 * deliberately is NOT a digest of `git status` text: two different
 * modifications to one file produce the same porcelain status, so text alone
 * cannot bind content.
 *
 * `null` means the subject is unreadable (not a git repository, no HEAD, a
 * workspace outside the repository, or a relevant input set too large to
 * observe), which is a refusal rather than an empty identity.
 */
export function observeLocalSourceSubject(
	workspaceRoot: string,
	relevantPaths: readonly string[] = [],
): TWLLocalSourceSubject | null {
	const repositoryRoot = canonicalRepositoryRoot(workspaceRoot)
	if (repositoryRoot === null) return null
	const workspacePrefix = workspacePrefixOf(repositoryRoot, workspaceRoot)
	if (workspacePrefix === null) return null

	const head = git(repositoryRoot, ["rev-parse", "HEAD"])
	if (head === null || head.length === 0) return null
	const headTree = git(repositoryRoot, ["rev-parse", "HEAD^{tree}"])
	if (headTree === null || headTree.length === 0) return null

	const unsupportedIndexState = detectUnsupportedIndexState(repositoryRoot)

	let porcelain: string
	try {
		porcelain = execFileSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], {
			cwd: repositoryRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 16 * 1024 * 1024,
		})
	} catch {
		return null
	}

	// ONE NAMESPACE (F03): authorized relevant paths are WORKSPACE-relative and
	// are translated exactly once into the repository-relative namespace.
	const relevantRepositoryPaths: string[] = []
	const unreadable = new Set<string>()
	for (const raw of relevantPaths) {
		const normalized = raw.replace(/\\/g, "/").replace(/\/+$/, "")
		if (normalized.length === 0) continue
		if (path.isAbsolute(normalized) || normalized.split("/").includes("..")) {
			unreadable.add(normalized)
			continue
		}
		relevantRepositoryPaths.push(workspacePrefix.length === 0 ? normalized : `${workspacePrefix}/${normalized}`)
	}
	relevantRepositoryPaths.sort()

	const trackedDirtyPaths: string[] = []
	const relevantUntrackedPaths: string[] = []
	const contentDigests: Record<string, string> = {}

	const entries = porcelain.split("\u0000")
	for (let index = 0; index < entries.length; index += 1) {
		const entry = entries[index]
		if (entry.length < 4) continue
		const status = entry.slice(0, 2)
		const relativePath = entry.slice(3)
		// A rename/copy record carries the ORIGINAL path in the NEXT NUL field.
		if (status.includes("R") || status.includes("C")) index += 1
		if (status === "??") {
			if (isRelevantPath(relativePath, relevantRepositoryPaths)) relevantUntrackedPaths.push(relativePath)
			continue
		}
		trackedDirtyPaths.push(relativePath)
		const observed = digestEntry(path.join(repositoryRoot, relativePath))
		if (observed.kind === "digest") {
			contentDigests[relativePath] = observed.digest
		} else if (observed.kind === "absent") {
			contentDigests[relativePath] = "absent"
		} else {
			contentDigests[relativePath] = "unreadable"
			unreadable.add(relativePath)
		}
	}

	// IGNORE-FREE RELEVANT OBSERVATION (F01): `git status` never reports ignored
	// files, so every explicitly authorized relevant input is digested from the
	// filesystem instead — whatever the ignore rules say.
	const budget = { remaining: MAX_RELEVANT_ENTRIES }
	const unsupported = new Set<string>()
	for (const repositoryRelativePath of relevantRepositoryPaths) {
		const result = digestRelevantInput(
			repositoryRoot,
			repositoryRelativePath,
			contentDigests,
			unreadable,
			unsupported,
			budget,
		)
		if (result === "overflow") return null
	}

	trackedDirtyPaths.sort()
	relevantUntrackedPaths.sort()
	const unreadableRelevantPaths = [...unreadable].sort()
	const unsupportedRelevantPaths = [...unsupported].sort()
	const orderedContentDigests = Object.fromEntries(
		Object.entries(contentDigests).sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
	)

	const subjectDigest = `sha256:${createHash("sha256")
		.update(
			JSON.stringify({
				scheme: TWL_LOCAL_QUALIFICATION_SCHEME,
				repositoryRoot,
				workspacePrefix,
				head,
				headTree,
				trackedDirtyPaths,
				relevantUntrackedPaths,
				unsupportedIndexState,
				unsupportedRelevantPaths,
				contentDigests: orderedContentDigests,
			}),
		)
		.digest("hex")}`

	return Object.freeze({
		repositoryRoot,
		workspaceRoot,
		workspacePrefix,
		head,
		headTree,
		trackedDirtyPaths: Object.freeze(trackedDirtyPaths),
		relevantUntrackedPaths: Object.freeze(relevantUntrackedPaths),
		unsupportedIndexState,
		unreadableRelevantPaths: Object.freeze(unreadableRelevantPaths),
		unsupportedRelevantPaths: Object.freeze(unsupportedRelevantPaths),
		subjectDigest,
	})
}

/** The inputs the producer needs. */
export interface TWLLocalQualificationProducerInput {
	/** The incumbent command execution facility. */
	readonly manager: CommandJobManager
	readonly taskId: string
	readonly sessionId: string
	/** The incumbent working copy. NO copy, clone, archive or worktree is made. */
	readonly workspaceRoot: string
	readonly check: TWLAuthorizedLocalCheck
	/** How long to wait for the terminal result before cancelling. */
	readonly waitBudgetMs?: number
}

const DEFAULT_WAIT_BUDGET_MS = 120_000
const POLL_INTERVAL_MS = 250
const STATUS_WAIT_MS = 5_000
/** Bounded drain window after a cancellation request. */
const SETTLEMENT_DRAIN_MS = 5_000
/** Per-status budget inside the settlement drain. */
const SETTLEMENT_STATUS_WAIT_MS = 500
/** The host agent identity this producer launches checks under. */
const LOCAL_QUALIFICATION_AGENT_ID = "clinemm.task-work-ledger.local-qualification"

/**
 * Map an observed terminal class + exit code onto an outcome.
 *
 * The mapping is faithful to the incumbent manager's own terminal classes, so
 * a non-verdict (spawn failure, unproven containment) can never read as a FAIL
 * of the subject, and a FAIL can never read as a substrate problem.
 */
export function classifyLocalTerminalResult(
	state: string,
	exitCode: number | null,
): { outcome: TWLLocalQualificationOutcome; refusalReason?: TWLLocalRefusalReason } {
	switch (state) {
		case "exited":
			if (exitCode === 0) return { outcome: "pass" }
			return { outcome: "fail" }
		case "deadline_exceeded":
			return { outcome: "timeout" }
		case "cancelled":
			return { outcome: "cancelled" }
		case "spawn_failed":
		case "containment_failed":
			return { outcome: "unavailable", refusalReason: "execution_substrate_failed" }
		default:
			return { outcome: "unavailable", refusalReason: "terminal_observation_unavailable" }
	}
}

/** The observed terminal outcome of one owned job. */
type TWLObservedTerminal =
	| { readonly kind: "terminal"; readonly terminalState: string; readonly exitCode: number | null }
	| { readonly kind: "still_running" }
	| { readonly kind: "unobservable" }

/**
 * Observe a job's terminal result through the manager's OWN status seam.
 *
 * Bounded: the wait never exceeds the authorized deadline plus one status
 * budget, so an unresponsive check cannot hang the qualification.
 */
async function observeTerminalOutcome(input: TWLLocalQualificationProducerInput, jobId: string): Promise<TWLObservedTerminal> {
	const cutoffMs = Date.now() + input.check.executionDeadlineMs + STATUS_WAIT_MS
	let state = "running"
	let exitCode: number | null = null
	try {
		while (state === "running" && Date.now() < cutoffMs) {
			const status = await input.manager.status({ jobId, waitMs: STATUS_WAIT_MS })
			if (!status.ok) return { kind: "unobservable" }
			state = status.snapshot.state
			if (typeof status.snapshot.exitCode === "number") exitCode = status.snapshot.exitCode
			if (state === "running") await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
		}
	} catch {
		return { kind: "unobservable" }
	}
	if (state === "running") return { kind: "still_running" }
	return { kind: "terminal", terminalState: state, exitCode }
}

/**
 * SETTLE an owned job whose terminal result is not (or no longer) observable.
 *
 * ONE bounded path for BOTH the unobservable and the still-running cases (F04):
 * request cancellation through the manager's OWN cancellation authority, then
 * drain the terminal state briefly so the receipt records what actually
 * happened. A still-running child is never left orphaned, and an unobservable
 * one is not silently abandoned.
 */
async function settleOwnedJob(manager: CommandJobManager, jobId: string): Promise<TWLLocalJobSettlement> {
	let cancelSucceeded = false
	try {
		const cancelled = await manager.cancel({ jobId, origin: "other:lqs01-local-qualification" })
		cancelSucceeded = cancelled.ok
		if (!cancelled.ok) {
			Logger.warn(`[TWL] the local qualification job could not be cancelled (${cancelled.code})`)
		}
	} catch (error) {
		Logger.warn(
			`[TWL] the local qualification job could not be cancelled: ${error instanceof Error ? error.message : String(error)}`,
		)
	}

	let terminalState: string | null = null
	let exitCode: number | null = null
	const drainCutoff = Date.now() + SETTLEMENT_DRAIN_MS
	while (Date.now() < drainCutoff) {
		try {
			const status = await manager.status({ jobId, waitMs: SETTLEMENT_STATUS_WAIT_MS })
			if (!status.ok) break
			if (typeof status.snapshot.exitCode === "number") exitCode = status.snapshot.exitCode
			if (status.snapshot.state !== "running") {
				terminalState = status.snapshot.state
				break
			}
		} catch {
			break
		}
	}

	return Object.freeze({ cancelRequested: true, cancelSucceeded, terminalState, exitCode })
}

/**
 * Run one authorized check in the incumbent working copy.
 *
 * Nothing is inferred from stdout: the verdict comes from the manager's own
 * terminal snapshot, and a pass is void if the relevant source changed between
 * the two endpoint observations.
 */
/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W2) — hash a
 * workspace-relative file's LIVE bytes.
 *
 * The host computes this ITSELF. A model-reported digest is never accepted, and
 * an unreadable file yields `null` (fail closed), never an assumed match.
 */
export function digestWorkspaceFile(workspaceRoot: string, relativePath: string): string | null {
	try {
		const absolute = path.isAbsolute(relativePath) ? relativePath : path.join(workspaceRoot.replace(/\/+$/, ""), relativePath)
		return createHash("sha256").update(readFileSync(absolute)).digest("hex")
	} catch {
		return null
	}
}

export async function runLocalWorkingCopyQualification(
	input: TWLLocalQualificationProducerInput,
): Promise<TWLLocalQualificationReceipt> {
	const mint = (fields: Omit<TWLLocalQualificationReceipt, "scheme" | "producerIdentity" | "assurance">) => {
		const receipt: TWLLocalQualificationReceipt = Object.freeze({
			scheme: TWL_LOCAL_QUALIFICATION_SCHEME,
			producerIdentity: TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
			assurance: TWL_LOCAL_QUALIFICATION_ASSURANCE,
			...fields,
		})
		RECEIPTS.add(receipt)
		return receipt
	}

	const base = {
		taskId: input.taskId,
		sessionId: input.sessionId,
		workspaceRoot: input.workspaceRoot,
		checkId: input.check.checkId,
		checkDefinitionDigest: input.check.definitionDigest,
	} as const

	// THE CHECK MUST CARRY HOST AUTHORITY. A model-authored definition has no
	// capability, so it can never become a qualification, whatever it claims.
	if (!hasAuthorizedLocalCheckCapability(input.check)) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "check_not_authorized",
			source: null,
			postSource: null,
		})
	}

	// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W2) — THE
	// LIVE EXPECTATION MUST STILL BE THE AUTHORIZED ONE.
	//
	// The oracle is an ordinary workspace file the agent can rewrite. Comparing
	// only the DECLARED definition would measure the next pass against whatever
	// the agent most recently committed: a substitution from "assert the
	// expected behaviour" to "always succeed" would be recorded as a genuine
	// pass. So the host re-hashes the LIVE bytes of the file the invocation
	// executes, against the digest the HOST authorized, immediately before the
	// invocation. A mismatch is `unavailable` — never a failure of the subject,
	// and never a pass: the expectation, not the implementation, is what moved.
	if (input.check.authorizedOracle !== undefined) {
		const liveOracleDigest = digestWorkspaceFile(input.workspaceRoot, input.check.authorizedOracle.relativePath)
		if (liveOracleDigest === null || liveOracleDigest !== input.check.authorizedOracle.digest) {
			return mint({
				...base,
				commandJobId: null,
				terminalState: null,
				exitCode: null,
				outcome: "unavailable",
				refusalReason: "oracle_not_authorized",
				source: null,
				postSource: null,
			})
		}
	}

	// ACT-CLINEMM-DEV-02C-02 (F94, W2.3) — THE AUTHORIZED VERIFICATION POLICY MUST
	// STILL BE THE AUTHORIZED ONE.
	//
	// The oracle recheck above pins what the invocation MEANS (the dispatch). It
	// does not pin what the invocation EVALUATES: the canonical typecheck
	// contract is a COMPOSITION, so a change to the compiler project takes the
	// diagnostic out of the evaluated set while the pinned dispatch stays
	// byte-identical. Measured at DEV-02C-02 entry, exactly that mutation settled
	// as a genuine `pass` under the previous authorization.
	//
	// Every declared policy input is therefore re-hashed against its LIVE bytes
	// here. A mismatch is `unavailable` — never a pass and never a failure of the
	// SUBJECT, because the POLICY, not the implementation, is what moved. Only a
	// fresh host declaration can authorize the new policy.
	for (const policyFile of input.check.authorizedPolicyFiles ?? []) {
		const livePolicyDigest = digestWorkspaceFile(input.workspaceRoot, policyFile.relativePath)
		if (livePolicyDigest === null || livePolicyDigest !== policyFile.digest) {
			return mint({
				...base,
				commandJobId: null,
				terminalState: null,
				exitCode: null,
				outcome: "unavailable",
				refusalReason: "oracle_not_authorized",
				source: null,
				postSource: null,
			})
		}
	}

	const preSource = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	if (preSource === null) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "source_unavailable",
			source: null,
			postSource: null,
		})
	}

	// A GIT INDEX CONFIGURATION THAT CAN HIDE MODIFICATIONS CANNOT SUPPORT A
	// CLEAN-SOURCE CLAIM (F02): the configuration is REFUSED rather than
	// verified through, and nothing is executed.
	if (preSource.unsupportedIndexState !== null) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "unsupported_index_state",
			source: preSource,
			postSource: null,
		})
	}

	// AN UNREADABLE RELEVANT INPUT FAILS CLOSED. It is never folded into the
	// same identity as a missing file.
	if (preSource.unreadableRelevantPaths.length > 0) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "relevant_source_unreadable",
			source: preSource,
			postSource: null,
		})
	}

	// A RELEVANT INPUT WHOSE IDENTITY IS A SYMBOLIC LINK CANNOT BE OBSERVED
	// (F05). Following the link would observe something the check may not have
	// read, and hashing the link text would let the target advance unnoticed —
	// so the mode REFUSES the input and nothing is executed.
	if (preSource.unsupportedRelevantPaths.length > 0) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "relevant_source_unsupported",
			source: preSource,
			postSource: null,
		})
	}

	// UNEXPLAINED TRACKED DIRT IS REFUSED, NEVER DISCARDED. A dirty working
	// copy cannot support a committed-source claim, and the producer must not
	// silently normalise the operator's changes away.
	if (preSource.trackedDirtyPaths.length > 0) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "tracked_source_dirty",
			source: preSource,
			postSource: null,
		})
	}

	// THE AUTHORIZED WORKING DIRECTORY MUST STAY INSIDE THE WORKSPACE. An
	// escaping `cwdRelative` would execute the check outside the observed
	// subject, so it is refused before anything is spawned.
	const cwd = resolveAuthorizedCwd(input.workspaceRoot, input.check.cwdRelative)
	if (cwd === null) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "cwd_outside_workspace",
			source: preSource,
			postSource: null,
		})
	}

	let jobId: string
	/**
	 * The manager's OWN launch verdict, when the launch did not reach a running
	 * child. `CommandJobManager.start` fail-closes BEFORE any spawn (no sandbox
	 * backend for the secure default, a `prepare()` refusal, a mandatory-Seatbelt
	 * conflict) and returns a TERMINAL `spawn_failed` result for a job that never
	 * entered the manager's job map. Such an identity can be neither polled nor
	 * cancelled, so its state must be classified from THIS result.
	 */
	let launchTerminalState: string | null = null
	let launchExitCode: number | null = null
	try {
		const started = await input.manager.start(
			{
				// A STRUCTURED command: executable and argv are passed directly, so
				// no shell parsing or expansion can reinterpret the check.
				command: { command: input.check.executable, args: [...input.check.argv] },
				cwd,
				waitBudgetMs: input.waitBudgetMs ?? DEFAULT_WAIT_BUDGET_MS,
				executionDeadlineMs: input.check.executionDeadlineMs,
			},
			{
				// THE INCUMBENT TYPED OWNER CONTRACT. The manager derives its
				// launch-time owner session from this context, so the job is
				// owned by the same session the receipt names — no cast.
				agentId: LOCAL_QUALIFICATION_AGENT_ID,
				sessionId: input.sessionId,
				iteration: 0,
			} satisfies AgentToolContext,
		)
		jobId = started.jobId
		// A LAUNCH THAT NEVER RAN HAS NO TERMINAL RESULT TO OBSERVE. Only a
		// running child can be polled or cancelled, so the verdict is taken from
		// the launch result itself below.
		if (started.state !== "running") {
			launchTerminalState = started.state
			launchExitCode = typeof started.exitCode === "number" ? started.exitCode : null
		}
	} catch (error) {
		Logger.warn(`[TWL] the authorized local check could not start: ${error instanceof Error ? error.message : String(error)}`)
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "invocation_start_failed",
			source: preSource,
			postSource: null,
		})
	}

	// A LAUNCH THAT IS ALREADY TERMINAL IS ITS OWN OBSERVATION.
	// `start()` returns a TERMINAL result when the launch fail-closes BEFORE any
	// spawn (the secure-default sandbox mode is selected but no backend resolves,
	// a `prepare()` refusal, a mandatory-Seatbelt conflict) — such a job never
	// entered the manager's job map, so `status()` reports it unknown and
	// `cancel()` cannot find it. It can also return a terminal result when a very
	// fast child already exited. Either way the launch result IS the terminal
	// observation, and it must flow through the SAME classification and source
	// conservation as a polled one: only the polling is skipped.
	const observation: TWLObservedTerminal =
		launchTerminalState === null
			? await observeTerminalOutcome(input, jobId)
			: { kind: "terminal", terminalState: launchTerminalState, exitCode: launchExitCode }

	// NO UNOBSERVABLE OR STILL-RUNNING JOB IS LEFT UNSETTLED (F04). Both cases
	// take ONE bounded path: request cancellation through the manager's own
	// authority, then drain the terminal state, so a still-running check is not
	// orphaned and an unobservable one is not silently abandoned.
	if (observation.kind === "unobservable" || observation.kind === "still_running") {
		const observationWasAvailable = observation.kind === "still_running"
		const settlement = await settleOwnedJob(input.manager, jobId)
		return mint({
			...base,
			commandJobId: jobId,
			terminalState: settlement.terminalState ?? (observationWasAvailable ? "running" : null),
			exitCode: settlement.exitCode,
			outcome: "unavailable",
			refusalReason: observationWasAvailable ? "invocation_still_running" : "terminal_observation_unavailable",
			source: preSource,
			postSource: observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths),
			settlement,
		})
	}

	const { terminalState, exitCode } = observation
	const classified = classifyLocalTerminalResult(terminalState, exitCode)

	// SOURCE CONSERVATION AT THE CLOSING ENDPOINT. A relevant change spanning
	// the execution interval invalidates whatever the check said — including a
	// PASS.
	const postSource = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	if (postSource === null) {
		return mint({
			...base,
			commandJobId: jobId,
			terminalState,
			exitCode,
			outcome: "unavailable",
			refusalReason: "source_unavailable",
			source: preSource,
			postSource: null,
		})
	}
	if (postSource.subjectDigest !== preSource.subjectDigest) {
		return mint({
			...base,
			commandJobId: jobId,
			terminalState,
			exitCode,
			outcome: "invalidated",
			refusalReason: "source_changed_during_execution",
			source: preSource,
			postSource,
		})
	}

	return mint({
		...base,
		commandJobId: jobId,
		terminalState,
		exitCode,
		outcome: classified.outcome,
		...(classified.refusalReason === undefined ? {} : { refusalReason: classified.refusalReason }),
		source: preSource,
		postSource,
	})
}

/** The inputs the consumer needs. */
export interface TWLLocalQualificationConsumptionInput {
	readonly receipt: TWLLocalQualificationReceipt
	readonly taskId: string
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly check: TWLAuthorizedLocalCheck
	/**
	 * The assurance the consuming contract demands. Defaults to the local
	 * scope; a contract that demands isolated committed-subject execution is
	 * REFUSED rather than silently downgraded.
	 */
	readonly requiredAssurance?: TWLLocalAssuranceRequirement
}

/** The outcome of consuming one receipt. */
export type TWLLocalQualificationConsumption =
	| { readonly accepted: true; readonly scope: "LOCAL_ENGINEERING_CHECK"; readonly qualificationStatus: "satisfied" }
	| { readonly accepted: false; readonly reason: TWLLocalRefusalReason; readonly detail?: string }

/**
 * VTK-06 C2 — THE PURE PRE-OBSERVATION GATE of local receipt consumption.
 *
 * This is the pure, consequential decision EXTRACTED from the incumbent
 * `consumeLocalWorkingCopyQualification` body. It receives ONLY facts the host
 * has already observed (the two capability facts are host WeakSet lookups) and
 * performs no IO: it decides whether the receipt is refused BEFORE the live
 * source is observed, with the exact incumbent precedence and the exact detail
 * payload each branch carries.
 *
 * `observe` is NOT an acceptance: it means every pre-observation condition
 * held, so the caller must perform the live source observation and then ask
 * `classifyObservedLocalSubject`. The live observation and the capability
 * checks stay in their original owner.
 */
export interface TWLLocalReceiptGateFacts {
	readonly requiredAssurance: string
	readonly receiptCapable: boolean
	readonly receiptScheme: string
	readonly expectedScheme: string
	readonly receiptProducerIdentity: string
	readonly expectedProducerIdentity: string
	readonly receiptTaskId: string
	readonly taskId: string
	readonly receiptSessionId: string
	readonly sessionId: string
	readonly receiptWorkspaceRoot: string
	readonly workspaceRoot: string
	readonly receiptCheckId: string
	readonly checkId: string
	readonly receiptCheckDefinitionDigest: string
	readonly checkDefinitionDigest: string
	readonly checkCapable: boolean
	readonly receiptOutcome: string
	readonly receiptRefusalReason: string
	readonly receiptSourcePresent: boolean
	readonly receiptPostSourcePresent: boolean
}

/** The exact decision of the pre-observation gate. */
export type TWLLocalReceiptGateDecision =
	| { readonly kind: "assurance_downgrade_refused"; readonly detail: string }
	| { readonly kind: "receipt_capability_unverified" }
	| { readonly kind: "receipt_scheme_unverified"; readonly detail: string }
	| { readonly kind: "receipt_producer_unverified"; readonly detail: string }
	| { readonly kind: "task_mismatch"; readonly detail: string }
	| { readonly kind: "session_mismatch"; readonly detail: string }
	| { readonly kind: "workspace_mismatch"; readonly detail: string }
	| { readonly kind: "check_mismatch"; readonly detail: string }
	| { readonly kind: "definition_mismatch" }
	| { readonly kind: "outcome_not_pass"; readonly reason: string; readonly detail: string }
	| { readonly kind: "stale_source" }
	| { readonly kind: "observe" }

export function classifyLocalReceiptGate(facts: TWLLocalReceiptGateFacts): TWLLocalReceiptGateDecision {
	if (facts.requiredAssurance !== "LOCAL_ENGINEERING_CHECK") {
		return { kind: "assurance_downgrade_refused", detail: facts.requiredAssurance }
	}
	if (!facts.receiptCapable) {
		return { kind: "receipt_capability_unverified" }
	}
	if (facts.receiptScheme !== facts.expectedScheme) {
		return { kind: "receipt_scheme_unverified", detail: facts.receiptScheme }
	}
	if (facts.receiptProducerIdentity !== facts.expectedProducerIdentity) {
		return { kind: "receipt_producer_unverified", detail: facts.receiptProducerIdentity }
	}
	if (facts.receiptTaskId !== facts.taskId) {
		return { kind: "task_mismatch", detail: facts.receiptTaskId }
	}
	if (facts.receiptSessionId !== facts.sessionId) {
		return { kind: "session_mismatch", detail: facts.receiptSessionId }
	}
	if (facts.receiptWorkspaceRoot !== facts.workspaceRoot) {
		return { kind: "workspace_mismatch", detail: facts.receiptWorkspaceRoot }
	}
	if (facts.receiptCheckId !== facts.checkId) {
		return { kind: "check_mismatch", detail: facts.receiptCheckId }
	}
	if (facts.receiptCheckDefinitionDigest !== facts.checkDefinitionDigest || !facts.checkCapable) {
		return { kind: "definition_mismatch" }
	}
	if (facts.receiptOutcome !== "pass") {
		return { kind: "outcome_not_pass", reason: facts.receiptRefusalReason, detail: facts.receiptOutcome }
	}
	if (!facts.receiptSourcePresent || !facts.receiptPostSourcePresent) {
		return { kind: "stale_source" }
	}
	return { kind: "observe" }
}

/**
 * VTK-06 C2 — THE PURE POST-OBSERVATION GATE of local receipt consumption.
 *
 * `sourceAvailable`, the index state, relevant-path readability and the subject
 * digest identity are the facts the live observation produced. This decision
 * owns steps 12-16 of the incumbent relation plus the positive acceptance:
 * `stale_source` carries `current.head` as its detail, and freshness is exact
 * `subjectDigest` equality (never Git HEAD equality).
 */
export interface TWLLocalObservedSubjectFacts {
	readonly sourceAvailable: boolean
	readonly unsupportedIndexStatePresent: boolean
	readonly unsupportedIndexState: string
	readonly unreadableRelevantPathsPresent: boolean
	readonly unsupportedRelevantPathsPresent: boolean
	readonly currentSubjectDigest: string
	readonly postSourceSubjectDigest: string
	readonly currentHead: string
}

/** The exact decision of the post-observation gate. */
export type TWLLocalObservedSubjectDecision =
	| { readonly kind: "source_unavailable" }
	| { readonly kind: "unsupported_index_state"; readonly detail: string }
	| { readonly kind: "relevant_source_unreadable" }
	| { readonly kind: "relevant_source_unsupported" }
	| { readonly kind: "stale_source"; readonly detail: string }
	| { readonly kind: "accepted" }

export function classifyObservedLocalSubject(facts: TWLLocalObservedSubjectFacts): TWLLocalObservedSubjectDecision {
	if (!facts.sourceAvailable) {
		return { kind: "source_unavailable" }
	}
	if (facts.unsupportedIndexStatePresent) {
		return { kind: "unsupported_index_state", detail: facts.unsupportedIndexState }
	}
	if (facts.unreadableRelevantPathsPresent) {
		return { kind: "relevant_source_unreadable" }
	}
	if (facts.unsupportedRelevantPathsPresent) {
		return { kind: "relevant_source_unsupported" }
	}
	if (facts.currentSubjectDigest !== facts.postSourceSubjectDigest) {
		return { kind: "stale_source", detail: facts.currentHead }
	}
	return { kind: "accepted" }
}

/**
 * Consume one local receipt.
 *
 * Every check can only REMOVE authority. The order is load bearing: the
 * assurance ceiling first (no downgrade), then authenticity, then identity,
 * then outcome, then freshness against the LIVE source.
 *
 * The DECISION is the extracted pure relation (`classifyLocalReceiptGate` /
 * `classifyObservedLocalSubject`); this function is the ADAPTER that obtains
 * the host capability facts, performs the live source observation at its
 * original boundary and projects the exact decision into the incumbent result
 * shape.
 *
 * The accepted result is deliberately RUN-SCOPED. It does not write the Elm
 * kernel's qualification requirement, and it grants no authoritative credit:
 * the bounded handoff to the incumbent qualification authority is a separate,
 * explicitly authorized integration (successor work). A local receipt can
 * therefore never weaken a mandatory qualification obligation.
 */
export function consumeLocalWorkingCopyQualification(
	input: TWLLocalQualificationConsumptionInput,
): TWLLocalQualificationConsumption {
	const required = input.requiredAssurance ?? "LOCAL_ENGINEERING_CHECK"

	// NO ASSURANCE DOWNGRADE, AUTHENTICITY, IDENTITY, AUTHORIZED DEFINITION,
	// OUTCOME AND SOURCE PRESENCE are decided by the pure extracted gate. The
	// host capability lookups stay here, in their original owner.
	//
	// ACT-CLINEMM-VTK-06-C3 — THE FACTS ARE SUPPLIED LAZILY. The gate's own
	// access order (which is the incumbent ordered-guard order) decides what is
	// read and when: an assurance refusal or an unauthenticated receipt is
	// decided BEFORE any receipt field is read, the authorized-check capability
	// is probed ONLY once the definition-digest identity comparison matched, and
	// `postSource` is consulted ONLY when `source` is present. Eagerly building
	// the facts object inverted that suppression; the `get` accessors restore
	// it without changing the pure kernel or its contract.
	let resolvedReceipt: TWLLocalQualificationReceipt | null = null
	const receiptOf = (): TWLLocalQualificationReceipt => {
		resolvedReceipt ??= input.receipt
		return resolvedReceipt
	}
	const gate = classifyLocalReceiptGate({
		get requiredAssurance() {
			return required
		},
		get receiptCapable() {
			return hasLocalQualificationCapability(receiptOf())
		},
		get receiptScheme() {
			return receiptOf().scheme
		},
		expectedScheme: TWL_LOCAL_QUALIFICATION_SCHEME,
		get receiptProducerIdentity() {
			return receiptOf().producerIdentity
		},
		expectedProducerIdentity: TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
		get receiptTaskId() {
			return receiptOf().taskId
		},
		taskId: input.taskId,
		get receiptSessionId() {
			return receiptOf().sessionId
		},
		sessionId: input.sessionId,
		get receiptWorkspaceRoot() {
			return receiptOf().workspaceRoot
		},
		workspaceRoot: input.workspaceRoot,
		get receiptCheckId() {
			return receiptOf().checkId
		},
		get checkId() {
			return input.check.checkId
		},
		get receiptCheckDefinitionDigest() {
			return receiptOf().checkDefinitionDigest
		},
		get checkDefinitionDigest() {
			return input.check.definitionDigest
		},
		get checkCapable() {
			return hasAuthorizedLocalCheckCapability(input.check)
		},
		get receiptOutcome() {
			return receiptOf().outcome
		},
		get receiptRefusalReason() {
			return receiptOf().refusalReason ?? "outcome_not_pass"
		},
		get receiptSourcePresent() {
			return receiptOf().source !== null
		},
		get receiptPostSourcePresent() {
			return receiptOf().postSource !== null
		},
	})
	if (gate.kind === "assurance_downgrade_refused") {
		return { accepted: false, reason: "assurance_downgrade_refused", detail: gate.detail }
	}
	if (gate.kind === "receipt_capability_unverified") {
		return { accepted: false, reason: "receipt_unverified" }
	}
	if (gate.kind === "receipt_scheme_unverified") {
		return { accepted: false, reason: "receipt_unverified", detail: gate.detail }
	}
	if (gate.kind === "receipt_producer_unverified") {
		return { accepted: false, reason: "receipt_unverified", detail: gate.detail }
	}
	if (gate.kind === "task_mismatch") {
		return { accepted: false, reason: "task_mismatch", detail: gate.detail }
	}
	if (gate.kind === "session_mismatch") {
		return { accepted: false, reason: "session_mismatch", detail: gate.detail }
	}
	if (gate.kind === "workspace_mismatch") {
		return { accepted: false, reason: "workspace_mismatch", detail: gate.detail }
	}
	if (gate.kind === "check_mismatch") {
		return { accepted: false, reason: "check_mismatch", detail: gate.detail }
	}
	if (gate.kind === "definition_mismatch") {
		return { accepted: false, reason: "definition_mismatch" }
	}
	if (gate.kind === "outcome_not_pass") {
		return { accepted: false, reason: gate.reason as TWLLocalRefusalReason, detail: gate.detail }
	}
	if (gate.kind === "stale_source") {
		return { accepted: false, reason: "stale_source" }
	}

	// FRESHNESS: the subject under qualification NOW must be the subject the
	// pass applied to. A later edit or commit invalidates the evidence. This is
	// the ONLY live observation in the consumption path, and it happens only
	// after every pre-observation condition held.
	const current = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	// The observed facts are ALSO supplied lazily, so the post-observation gate's
	// own order is the incumbent one: `current.head` is read only on a digest
	// mismatch, and no field of a null observation is dereferenced.
	const observed = classifyObservedLocalSubject({
		get sourceAvailable() {
			return current !== null
		},
		get unsupportedIndexStatePresent() {
			return current !== null && current.unsupportedIndexState !== null
		},
		get unsupportedIndexState() {
			return current !== null ? (current.unsupportedIndexState ?? "") : ""
		},
		get unreadableRelevantPathsPresent() {
			return current !== null && current.unreadableRelevantPaths.length > 0
		},
		get unsupportedRelevantPathsPresent() {
			return current !== null && current.unsupportedRelevantPaths.length > 0
		},
		get currentSubjectDigest() {
			return current !== null ? current.subjectDigest : ""
		},
		get postSourceSubjectDigest() {
			const postSource = receiptOf().postSource
			return postSource !== null ? postSource.subjectDigest : ""
		},
		get currentHead() {
			return current !== null ? current.head : ""
		},
	})
	if (observed.kind === "source_unavailable") {
		return { accepted: false, reason: "source_unavailable" }
	}
	if (observed.kind === "unsupported_index_state") {
		return { accepted: false, reason: "unsupported_index_state", detail: observed.detail }
	}
	if (observed.kind === "relevant_source_unreadable") {
		return { accepted: false, reason: "relevant_source_unreadable" }
	}
	if (observed.kind === "relevant_source_unsupported") {
		return { accepted: false, reason: "relevant_source_unsupported" }
	}
	if (observed.kind === "stale_source") {
		return { accepted: false, reason: "stale_source", detail: observed.detail }
	}

	return { accepted: true, scope: "LOCAL_ENGINEERING_CHECK", qualificationStatus: "satisfied" }
}
