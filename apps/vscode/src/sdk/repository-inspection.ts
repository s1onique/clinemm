/**
 * ACT-CLINEMM-AA-05-21-MODEL-CALLABLE-REPOSITORY-INSPECTION-01
 *
 * Kernel for two READ-ONLY, independently-authorized repository inspection
 * operations that were previously reachable only as internal helpers:
 *
 *   - `list_repository_files` — bounded directory/file inventory of the
 *     EXPLICITLY authorized repository scope (the incumbent `getFileIndex`
 *     helper was never model-callable; `list_files` is a legacy alias to
 *     `run_commands`, so it is NOT reused).
 *   - `inspect_git` — finite repository-custody facts (HEAD/tree identity,
 *     branch, status, stash/worktree summaries and operation-marker presence)
 *     scoped to the authorized repository, reusing the incumbent
 *     `readGitSnapshot` snapshot seam.
 *
 * It grants no authority. Every authority fact (authorized root, task/owner
 * identity, live read authority, path disclosure boundary) is supplied by the
 * host seam (`./repository-inspection-host.ts`). An absent/stale/revoked fact
 * fails closed.
 *
 * It uses `node:fs` (bounded readdir, no symlink following) and the incumbent
 * Git read path only (`execFile("git", …)` with FIXED arguments, never a
 * caller-supplied command; `GIT_OPTIONAL_LOCKS=0` + `core.fsmonitor=false` so
 * ordinary `git status` index refresh is suppressed). It exposes no shell, no
 * arbitrary Git subcommand, no network, no credential/remote/secret read, no
 * package installation and it mutates nothing.
 */

import { execFile } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import { promisify } from "node:util"

const execFileAsync = promisify(execFile)

/** Default bounded-traversal limits for `list_repository_files`. */
export const DEFAULT_LIST_REPOSITORY_FILES_LIMITS = Object.freeze({
	maxDepth: 4,
	maxEntries: 500,
	maxNameFilterChars: 128,
})

export interface ListRepositoryFilesLimits {
	readonly maxDepth: number
	readonly maxEntries: number
	readonly maxNameFilterChars: number
}

/** Stable closed reason vocabulary, shared by both operations. */
export type RepositoryInspectionReason =
	| "request_invalid"
	| "authority_unbound"
	| "authority_unavailable"
	| "out_of_scope"
	| "unsupported_input"
	| "not_found"
	| "cancelled"

export interface RepositoryInspectionAuthority {
	/** Absolute authorized repository root. */
	readonly authorizedRoot: string
	/** Correlated task/owner identity. */
	readonly taskId: string
	readonly ownerId: string
	readonly grantEpoch: number
	readonly decisionEpoch: number
	readonly valid: boolean
	/**
	 * Disclosure boundary for one absolute path: `true` = authorized,
	 * `false` = protected (excluded, never disclosed), `"unavailable"` = read
	 * authority could not be established (whole operation refuses).
	 */
	readonly resolvePathAuthority: (absolutePath: string) => boolean | "unavailable"
}

/** True when `child` is the root itself or strictly inside it (no escape). */
function isInsideRoot(root: string, child: string): boolean {
	const rel = path.relative(root, child)
	if (rel === "") return true
	return !rel.startsWith("..") && !path.isAbsolute(rel)
}

interface NormalizedDirectory {
	readonly abs: string
	readonly rel: string
}

/**
 * Resolve a caller-supplied directory (relative to the authorized root) into a
 * contained absolute path. Returns `undefined` when the path escapes the root
 * (absolute, `..` traversal, or symlink resolution outside the root).
 */
function resolveContainedDirectory(authorizedRoot: string, directory: string | undefined): NormalizedDirectory | undefined {
	const requested = (directory ?? "").trim()
	const candidate = requested === "" || requested === "." ? "." : requested
	if (path.isAbsolute(candidate)) return undefined
	if (candidate.split(/[\\/]+/).some((segment) => segment === "..")) return undefined
	const abs = path.resolve(authorizedRoot, candidate)
	if (!isInsideRoot(authorizedRoot, abs)) return undefined
	let realRoot: string
	try {
		realRoot = fs.realpathSync(authorizedRoot)
	} catch {
		return undefined
	}
	let real: string
	try {
		real = fs.realpathSync(abs)
		if (!isInsideRoot(realRoot, real)) return undefined
	} catch {
		// Target does not exist (or cannot be resolved): lexical containment
		// already holds, so return the lexical path and let the caller report
		// `not_found` truthfully instead of an escape refusal.
		if (!isInsideRoot(realRoot, abs)) return undefined
		real = abs
	}
	const rel = path.relative(realRoot, real)
	return { abs: real, rel: rel === "" ? "." : rel }
}

// ---------------------------------------------------------------------------
// Bounded filename matching semantics (ACT-CLINEMM-AA-05-22-C1)
//
// Two DECLARATIVE name predicates over entries already inside the authorized
// directory inventory:
//
//   - `nameContains` — the incumbent literal SUBSTRING filter. When
//     `nameCaseInsensitive` is true, matching folds ASCII A-Z to a-z
//     deterministically; otherwise the historical case-sensitive substring
//     behaviour is preserved exactly. Only ASCII letters are folded; non-ASCII
//     code units are compared verbatim (no Unicode or locale-dependent folding).
//   - `namePattern` — an EXACT basename pattern: a literal prefix, an optional
//     single `*` wildcard (zero or more characters WITHIN the basename) and a
//     literal suffix. The whole basename must match (never a substring). The
//     pattern has bounded length (`maxNameFilterChars`) and bounded work.
//     Undefined syntax (more than one `*`, or any of `?` `[` `]` `{` `}` `\` `/`)
//     is rejected as `unsupported_input`. This is NOT a shell, POSIX glob or
//     regular-expression emulation.
//
// Both predicates are pure DATA tests over the already-authorized inventory:
// they never add traversal, authority, execution or discovery roots.
// ---------------------------------------------------------------------------

/** Fold ASCII A-Z to a-z; leave every other code unit untouched (no Unicode folding). */
function foldAsciiLower(value: string): string {
	let out = ""
	for (let i = 0; i < value.length; i += 1) {
		const code = value.charCodeAt(i)
		out += code >= 65 && code <= 90 ? String.fromCharCode(code + 32) : value.charAt(i)
	}
	return out
}

/** A compiled, bounded name predicate over an entry basename. */
interface CompiledNameFilter {
	readonly matches: (name: string) => boolean
}

/** Characters outside the supported bounded pattern grammar. */
const UNSUPPORTED_PATTERN_CHARS = "?[]{}\\/"

interface ParsedNamePattern {
	readonly prefix: string
	readonly suffix: string
	readonly hasWildcard: boolean
}

/**
 * Parse the bounded basename-pattern grammar. Returns `undefined` when the
 * pattern is empty, exceeds the length bound or uses unsupported syntax.
 */
function parseNamePattern(pattern: string, maxChars: number): ParsedNamePattern | undefined {
	if (pattern.length === 0 || pattern.length > maxChars) return undefined
	for (const ch of pattern) {
		if (UNSUPPORTED_PATTERN_CHARS.includes(ch)) return undefined
	}
	const parts = pattern.split("*")
	if (parts.length === 1) return { prefix: pattern, suffix: "", hasWildcard: false }
	if (parts.length === 2) return { prefix: parts[0], suffix: parts[1], hasWildcard: true }
	return undefined
}

/** Entire-basename match for a parsed bounded pattern (never a substring). */
function matchesNamePattern(name: string, parsed: ParsedNamePattern): boolean {
	if (!parsed.hasWildcard) return name === parsed.prefix
	if (name.length < parsed.prefix.length + parsed.suffix.length) return false
	return name.startsWith(parsed.prefix) && name.endsWith(parsed.suffix)
}

function buildNameFilter(
	nameContains: string | undefined,
	nameCaseInsensitive: boolean | undefined,
	namePattern: string | undefined,
	maxChars: number,
): CompiledNameFilter | undefined | "unsupported" {
	if (nameContains !== undefined && namePattern !== undefined) return "unsupported"
	if (namePattern !== undefined) {
		if (nameCaseInsensitive === true) return "unsupported"
		if (typeof namePattern !== "string") return "unsupported"
		const parsed = parseNamePattern(namePattern, maxChars)
		if (parsed === undefined) return "unsupported"
		return { matches: (name) => matchesNamePattern(name, parsed) }
	}
	if (nameContains !== undefined) {
		if (typeof nameContains !== "string" || nameContains.length > maxChars) return "unsupported"
		if (nameCaseInsensitive === true) {
			const foldedNeedle = foldAsciiLower(nameContains)
			return { matches: (name) => foldAsciiLower(name).includes(foldedNeedle) }
		}
		return { matches: (name) => name.includes(nameContains) }
	}
	return undefined
}

export interface ListRepositoryFilesRequest {
	readonly operationId: string
	/** Directory relative to the authorized root (default: the root itself). */
	readonly directory?: string
	/** Case-sensitive plain substring filter over the entry NAME (never a regex). */
	readonly nameContains?: string
	/** Fold ASCII case for `nameContains` (default false = legacy case-sensitive substring). */
	readonly nameCaseInsensitive?: boolean
	/**
	 * Exact bounded basename pattern: literal prefix, optional single `*` wildcard
	 * and literal suffix, matching the WHOLE basename. Mutually exclusive with
	 * `nameContains`. Never a shell/POSIX glob or regex.
	 */
	readonly namePattern?: string
	readonly type?: "file" | "directory" | "any"
	/** 1..maxDepth; default 1 (immediate children). */
	readonly depth?: number
	/** 1..maxEntries; default maxEntries. */
	readonly limit?: number
}

export interface RepositoryInspectionEntry {
	/** Entry base name (never an absolute path). */
	readonly name: string
	/** Root-relative POSIX path. */
	readonly path: string
	readonly type: "file" | "directory"
}

export type ListRepositoryFilesStatus =
	| "complete"
	| "truncated"
	| "no_matches"
	| "not_found"
	| "unsupported_input"
	| "refused"
	| "cancelled"

export interface ListRepositoryFilesResult {
	readonly operationId: string
	readonly status: ListRepositoryFilesStatus
	readonly reason?: RepositoryInspectionReason
	readonly directory: string
	readonly entries: RepositoryInspectionEntry[]
	readonly entryCount: number
	/** Total entries that matched the filters (before the `limit` cap). */
	readonly matchedCount: number
	readonly truncated: boolean
	/** Entries EXCLUDED because the read boundary marked them protected. */
	readonly filteredProtectedCount: number
	/** Symbolic-link entries that were NOT followed or disclosed. */
	readonly skippedLinkCount: number
	readonly authorityApplied: boolean
	readonly note?: string
}

function emptyListResult(
	operationId: string,
	status: ListRepositoryFilesStatus,
	directory: string,
	extra?: Partial<ListRepositoryFilesResult>,
): ListRepositoryFilesResult {
	return {
		operationId,
		status,
		directory,
		entries: [],
		entryCount: 0,
		matchedCount: 0,
		truncated: false,
		filteredProtectedCount: 0,
		skippedLinkCount: 0,
		authorityApplied: false,
		...extra,
	}
}

/**
 * Bounded directory/file inventory of the authorized repository scope.
 *
 * Authorization is applied PER PATH before any name is disclosed: a path the
 * boundary marks `false` (protected) never appears in the result; a path whose
 * authority is `"unavailable"` aborts the whole operation (fail-closed).
 */
export function runListRepositoryFiles(
	request: ListRepositoryFilesRequest,
	authority: RepositoryInspectionAuthority,
	limits: ListRepositoryFilesLimits = DEFAULT_LIST_REPOSITORY_FILES_LIMITS,
	isCancelled?: () => boolean,
): ListRepositoryFilesResult {
	const dirLabel = request.directory?.trim() || "."
	if (isCancelled?.() === true) {
		return emptyListResult(request.operationId, "cancelled", dirLabel, { reason: "cancelled" })
	}

	// Supported input domain — unsupported values refuse BEFORE any traversal.
	const nameFilter = buildNameFilter(
		request.nameContains,
		request.nameCaseInsensitive,
		request.namePattern,
		limits.maxNameFilterChars,
	)
	if (nameFilter === "unsupported") {
		return emptyListResult(request.operationId, "unsupported_input", dirLabel, { reason: "unsupported_input" })
	}
	if (request.type !== undefined && !["file", "directory", "any"].includes(request.type)) {
		return emptyListResult(request.operationId, "unsupported_input", dirLabel, { reason: "unsupported_input" })
	}
	const depth = request.depth ?? 1
	if (!Number.isInteger(depth) || depth < 1 || depth > limits.maxDepth) {
		return emptyListResult(request.operationId, "unsupported_input", dirLabel, { reason: "unsupported_input" })
	}
	const limit = request.limit ?? limits.maxEntries
	if (!Number.isInteger(limit) || limit < 1 || limit > limits.maxEntries) {
		return emptyListResult(request.operationId, "unsupported_input", dirLabel, { reason: "unsupported_input" })
	}

	let authorizedRoot: string
	try {
		authorizedRoot = fs.realpathSync(authority.authorizedRoot)
	} catch {
		return emptyListResult(request.operationId, "refused", dirLabel, { reason: "authority_unbound" })
	}
	const normalized = resolveContainedDirectory(authorizedRoot, request.directory)
	if (normalized === undefined) {
		return emptyListResult(request.operationId, "refused", dirLabel, { reason: "out_of_scope" })
	}

	// The requested directory itself must be authorized for disclosure.
	const dirAuthority = authority.resolvePathAuthority(normalized.abs)
	if (dirAuthority === "unavailable") {
		return emptyListResult(request.operationId, "refused", dirLabel, { reason: "authority_unavailable" })
	}
	if (dirAuthority === false) {
		return emptyListResult(request.operationId, "refused", normalized.rel, { reason: "out_of_scope" })
	}

	// Missing / non-directory target.
	let stat: fs.Stats
	try {
		stat = fs.statSync(normalized.abs)
	} catch {
		return emptyListResult(request.operationId, "not_found", dirLabel, { reason: "not_found" })
	}
	if (!stat.isDirectory()) {
		return emptyListResult(request.operationId, "unsupported_input", normalized.rel, { reason: "unsupported_input" })
	}

	return listDirectoryBounded(
		request.operationId,
		normalized.abs,
		authorizedRoot,
		nameFilter,
		request.type ?? "any",
		depth,
		limit,
		authority,
	)
}

/**
 * The bounded breadth-first enumeration. Ordinary single-level listings stop at
 * depth 1; a deeper request is capped by the caller's validated `depth`.
 */
function listDirectoryBounded(
	operationId: string,
	startAbs: string,
	authorizedRoot: string,
	nameFilter: CompiledNameFilter | undefined,
	typeFilter: "file" | "directory" | "any",
	depth: number,
	limit: number,
	authority: RepositoryInspectionAuthority,
): ListRepositoryFilesResult {
	const matched: RepositoryInspectionEntry[] = []
	let filteredProtected = 0
	let skippedLinks = 0
	let truncatedByEntries = false
	let authorityLost = false
	const queue: Array<{ abs: string; level: number }> = [{ abs: startAbs, level: 1 }]

	while (queue.length > 0 && !truncatedByEntries && !authorityLost) {
		const current = queue.shift() as { abs: string; level: number }
		let dirents: fs.Dirent[]
		try {
			dirents = fs.readdirSync(current.abs, { withFileTypes: true })
		} catch {
			continue
		}
		// Stable ordering: byte-order over names, independent of FS enumeration.
		dirents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
		for (const dirent of dirents) {
			const childAbs = path.join(current.abs, dirent.name)
			// Never follow or disclose symbolic links.
			if (dirent.isSymbolicLink()) {
				skippedLinks += 1
				continue
			}
			const isDirectory = dirent.isDirectory()
			const isFile = dirent.isFile()
			if (!isDirectory && !isFile) continue

			const childAuthority = authority.resolvePathAuthority(childAbs)
			if (childAuthority === "unavailable") {
				authorityLost = true
				break
			}
			if (childAuthority === false) {
				// Protected: excluded and never disclosed. Never recursed into.
				filteredProtected += 1
				continue
			}

			const childRel = path.relative(authorizedRoot, childAbs).split(path.sep).join("/")
			const entryType = isDirectory ? "directory" : "file"
			const typeMatches = typeFilter === "any" || typeFilter === entryType
			const nameMatches = nameFilter === undefined || nameFilter.matches(dirent.name)
			if (typeMatches && nameMatches) {
				matched.push({ name: dirent.name, path: childRel, type: entryType })
			}
			if (isDirectory && current.level < depth) {
				queue.push({ abs: childAbs, level: current.level + 1 })
			}
			if (matched.length > limit) {
				truncatedByEntries = true
				break
			}
		}
	}

	if (authorityLost) {
		return emptyListResult(operationId, "refused", path.relative(authorizedRoot, startAbs) || ".", {
			reason: "authority_unavailable",
		})
	}

	const truncated = truncatedByEntries || matched.length > limit
	const entries = matched.slice(0, limit)
	const status: ListRepositoryFilesStatus = entries.length === 0 ? "no_matches" : truncated ? "truncated" : "complete"

	return {
		operationId,
		status,
		directory: path.relative(authorizedRoot, startAbs).split(path.sep).join("/") || ".",
		entries,
		entryCount: entries.length,
		matchedCount: matched.length,
		truncated,
		filteredProtectedCount: filteredProtected,
		skippedLinkCount: skippedLinks,
		authorityApplied: true,
		...(skippedLinks > 0
			? { note: "Symbolic-link entries were not followed or disclosed; they are excluded from the inventory." }
			: {}),
	}
}

// ---------------------------------------------------------------------------
// inspect_git — finite repository-custody facts (O01)
// ---------------------------------------------------------------------------

/**
 * The bounded fact domain for `inspect_git`. There is NO caller-supplied path
 * and NO arbitrary Git command: the operation always inspects the AUTHORIZED
 * repository root only, with FIXED internal Git arguments.
 */
export interface InspectGitRequest {
	readonly operationId: string
}

/** A custody fact that could not be established is `unavailable`, never a guess. */
export type CustodyFactState = "present" | "absent" | "unavailable"

export interface InspectGitResult {
	readonly operationId: string
	readonly status: "complete" | "partial" | "not_found" | "refused" | "cancelled"
	readonly reason?: RepositoryInspectionReason
	readonly headSha?: string
	readonly treeSha?: string
	readonly branch?: string
	/** Porcelain status summary (booleans only — no file paths). */
	readonly dirty?: boolean
	readonly staged?: boolean
	readonly unstaged?: boolean
	readonly untracked?: boolean
	/** Count of stash entries (never the stash contents). */
	readonly stashCount: number | "unavailable"
	/** Count of worktrees (never other worktree paths). */
	readonly worktreeCount: number | "unavailable"
	/** True only when the current authorized root is the primary worktree. */
	readonly isPrimaryWorktree: boolean | "unavailable"
	readonly markers: {
		readonly indexLock: CustodyFactState
		readonly mergeHead: CustodyFactState
		readonly cherryPickHead: CustodyFactState
		readonly rebaseInProgress: CustodyFactState
	}
	/** Names of custody facts that could not be established. */
	readonly unavailableFields: string[]
	readonly authorityApplied: boolean
	readonly note?: string
}

function emptyInspectGitResult(
	operationId: string,
	status: InspectGitResult["status"],
	extra?: Partial<InspectGitResult>,
): InspectGitResult {
	return {
		operationId,
		status,
		stashCount: "unavailable",
		worktreeCount: "unavailable",
		isPrimaryWorktree: "unavailable",
		markers: {
			indexLock: "unavailable",
			mergeHead: "unavailable",
			cherryPickHead: "unavailable",
			rebaseInProgress: "unavailable",
		},
		unavailableFields: [],
		authorityApplied: false,
		...extra,
	}
}

type GitRead = { ok: true; stdout: string } | { ok: false }

/**
 * One bounded, READ-ONLY Git invocation with FIXED internal arguments.
 * `GIT_OPTIONAL_LOCKS=0` + `core.fsmonitor=false` suppress ordinary `git status`
 * index refresh so the operation leaves the repository and its metadata
 * unchanged. Never exposes stderr (it can contain local paths/remotes).
 */
async function runGitReadOnly(cwd: string, args: readonly string[]): Promise<GitRead> {
	try {
		const { stdout } = await execFileAsync("git", ["-c", "core.fsmonitor=false", ...args], {
			cwd,
			timeout: 2000,
			maxBuffer: 1024 * 1024,
			windowsHide: true,
			env: { ...process.env, LC_ALL: "C", GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
		})
		return { ok: true, stdout }
	} catch {
		return { ok: false }
	}
}

function markersPresence(gitDir: string): InspectGitResult["markers"] {
	const exists = (rel: string): CustodyFactState => {
		try {
			return fs.existsSync(path.join(gitDir, rel)) ? "present" : "absent"
		} catch {
			return "unavailable"
		}
	}
	const rebaseMerge = exists("rebase-merge")
	const rebaseApply = exists("rebase-apply")
	let rebaseInProgress: CustodyFactState
	if (rebaseMerge === "unavailable" && rebaseApply === "unavailable") {
		rebaseInProgress = "unavailable"
	} else if (rebaseMerge === "present" || rebaseApply === "present") {
		rebaseInProgress = "present"
	} else {
		rebaseInProgress = "absent"
	}
	return {
		indexLock: exists("index.lock"),
		mergeHead: exists("MERGE_HEAD"),
		cherryPickHead: exists("CHERRY_PICK_HEAD"),
		rebaseInProgress,
	}
}

/**
 * Finite, read-only repository-custody facts for the authorized repository.
 *
 * Only the AUTHORIZED repository root is inspected — there is no caller-supplied
 * path. Stash/worktree facts are COUNTS only; no stash content, no remote URL,
 * no credential, no other worktree path and no unauthorized metadata is
 * disclosed. Every fact that cannot be established is reported truthfully as
 * `unavailable` (never guessed).
 */
export async function runInspectGit(
	request: InspectGitRequest,
	authority: RepositoryInspectionAuthority,
	isCancelled?: () => boolean,
): Promise<InspectGitResult> {
	if (isCancelled?.() === true) {
		return emptyInspectGitResult(request.operationId, "cancelled", { reason: "cancelled" })
	}

	let root: string
	try {
		root = fs.realpathSync(authority.authorizedRoot)
	} catch {
		return emptyInspectGitResult(request.operationId, "refused", { reason: "authority_unbound" })
	}

	// The authorized root itself must pass the disclosure boundary.
	const rootAuthority = authority.resolvePathAuthority(root)
	if (rootAuthority === "unavailable") {
		return emptyInspectGitResult(request.operationId, "refused", { reason: "authority_unavailable" })
	}
	if (rootAuthority === false) {
		return emptyInspectGitResult(request.operationId, "refused", { reason: "out_of_scope" })
	}

	// Resolve the absolute git dir (bounded, fixed arguments).
	const gitDirRead = await runGitReadOnly(root, ["rev-parse", "--absolute-git-dir"])
	if (!gitDirRead.ok) {
		// Distinguish "not a git repository" from other unavailability.
		const insideRead = await runGitReadOnly(root, ["rev-parse", "--is-inside-work-tree"])
		if (insideRead.ok && insideRead.stdout.trim() !== "true") {
			return emptyInspectGitResult(request.operationId, "not_found", { reason: "not_found", authorityApplied: true })
		}
		return emptyInspectGitResult(request.operationId, "refused", { reason: "authority_unavailable" })
	}
	const gitDir = gitDirRead.stdout.trim()

	const unavailableFields: string[] = []

	const headRead = await runGitReadOnly(root, ["rev-parse", "--verify", "HEAD"])
	const headSha = headRead.ok ? headRead.stdout.trim() : undefined

	let treeSha: string | undefined
	const treeRead = await runGitReadOnly(root, ["rev-parse", "--verify", "HEAD^{tree}"])
	if (treeRead.ok) {
		treeSha = treeRead.stdout.trim()
	} else {
		unavailableFields.push("treeSha")
	}

	// Branch (absent on detached HEAD — truthful, not unavailable).
	const branchRead = await runGitReadOnly(root, ["symbolic-ref", "--quiet", "--short", "HEAD"])
	const branch = branchRead.ok ? branchRead.stdout.trim() : undefined

	let dirty: boolean | undefined
	let staged: boolean | undefined
	let unstaged: boolean | undefined
	let untracked: boolean | undefined
	const statusRead = await runGitReadOnly(root, ["status", "--porcelain=v2", "--branch", "--untracked-files=normal"])
	if (statusRead.ok) {
		const lines = statusRead.stdout.split("\n")
		dirty = lines.some((line) => /^[12u?] /.test(line))
		staged = lines.some((line) => /^[12u] [^.]/.test(line))
		unstaged = lines.some((line) => /^[12u] .[^.]/.test(line))
		untracked = lines.some((line) => line.startsWith("? "))
	} else {
		unavailableFields.push("status")
	}

	// Stash count only (never contents).
	let stashCount: number | "unavailable"
	const stashRead = await runGitReadOnly(root, ["stash", "list"])
	if (stashRead.ok) {
		stashCount = stashRead.stdout.split("\n").filter((line) => line.trim().length > 0).length
	} else {
		stashCount = "unavailable"
		unavailableFields.push("stashCount")
	}

	// Worktree count + primary-worktree membership only (never other paths).
	let worktreeCount: number | "unavailable"
	let isPrimaryWorktree: boolean | "unavailable"
	const worktreeRead = await runGitReadOnly(root, ["worktree", "list", "--porcelain"])
	if (worktreeRead.ok) {
		const worktreePaths = worktreeRead.stdout
			.split("\n")
			.filter((line) => line.startsWith("worktree "))
			.map((line) => line.slice("worktree ".length).trim())
		worktreeCount = worktreePaths.length
		isPrimaryWorktree = worktreePaths.length > 0 ? worktreePaths[0] === root : "unavailable"
	} else {
		worktreeCount = "unavailable"
		isPrimaryWorktree = "unavailable"
		unavailableFields.push("worktreeCount")
	}

	// Operation markers / lock presence (presence only, never contents).
	const markers = markersPresence(gitDir)
	for (const [name, state] of Object.entries(markers)) {
		if (state === "unavailable") unavailableFields.push(`markers.${name}`)
	}

	const status: InspectGitResult["status"] = unavailableFields.length === 0 ? "complete" : "partial"

	return {
		operationId: request.operationId,
		status,
		...(headSha ? { headSha } : {}),
		...(treeSha ? { treeSha } : {}),
		...(branch ? { branch } : {}),
		...(dirty === undefined ? {} : { dirty }),
		...(staged === undefined ? {} : { staged }),
		...(unstaged === undefined ? {} : { unstaged }),
		...(untracked === undefined ? {} : { untracked }),
		stashCount,
		worktreeCount,
		isPrimaryWorktree,
		markers,
		unavailableFields,
		authorityApplied: true,
	}
}
