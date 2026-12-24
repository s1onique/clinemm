/**
 * ACT-CLINEMM-SDT-06-NATIVE-BOUNDED-GIT-HISTORY-INSPECTION-01
 *
 * The bounded, READ-ONLY, native Git-history inspection kernel behind the
 * `inspect_git_history` tool.
 *
 * WHAT IT IS: four small related metadata queries (`commit`, `history`,
 * `ancestry`, `changes`) over ONE captured immutable repository pin, executed
 * with FIXED internal Git arguments chosen by the host. The model supplies only
 * a literal `HEAD` token or a FULL hexadecimal object id — never a Git command,
 * an argument array, a cwd, a revision expression, a branch/tag, a range, a
 * pathspec or a regex.
 *
 * WHAT IT IS NOT: not `inspect_git` (that stays operationId-only custody facts),
 * not a shell, not an arbitrary Git service, not a fetch/network path, not a
 * repository write and not a per-commit subprocess fan-out.
 *
 * It grants no authority. Every authority fact (authorized root, task/owner
 * identity, live read authority, per-path disclosure boundary) comes from the
 * host seam; an absent/stale/revoked fact fails closed.
 */

import { spawn } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import {
	classifyAncestry,
	classifyDirectoryOperand,
	classifyGitHistory,
	classifyRevisionOperand,
	classifyRevisionOperandShape,
	type GitHistoryAncestryVerdict,
	type GitHistoryClassification,
	type GitHistoryDecisionCeilings,
	type GitHistoryDecisionState,
	type GitHistoryDiscoveryEvent,
	type GitHistoryMode,
	type GitHistoryStatus,
	type GitHistoryTruncationCause,
	INITIAL_GIT_HISTORY_DECISION_STATE,
	isGitHistoryTerminal,
	membershipAdmitted,
	normalizeRevisionOperand,
	stepGitHistoryDiscovery,
} from "./git-history-inspection-decision"
import type { RepositoryInspectionAuthority, RepositoryInspectionReason } from "./repository-inspection"

export type { GitHistoryAncestryVerdict, GitHistoryMode, GitHistoryStatus, GitHistoryTruncationCause }

/** Default host-owned bounds for `inspect_git_history`. The model cannot raise them. */
export const DEFAULT_GIT_HISTORY_LIMITS = Object.freeze({
	/** Maximum length of the echoed caller operationId (bounded, never authority). */
	maxOperationIdChars: 200,
	/** Maximum length of the root-relative directory selector, in UTF-16 units. */
	maxDirectoryChars: 512,
	/** Hard ceiling on returned first-parent history rows. */
	maxHistoryRows: 50,
	/** Default history row count when the caller omits `limit`. */
	defaultHistoryRows: 20,
	/** Hard ceiling on returned changed-path rows. */
	maxChangedPathRows: 200,
	/** Default changed-path row count when the caller omits `limit`. */
	defaultChangedPathRows: 50,
	/** Maximum parent OIDs emitted per commit row. */
	maxParents: 16,
	/** Maximum change records PARSED across the whole operation. */
	maxExaminedRecords: 20000,
	/** Maximum native Git invocations per operation. */
	maxInvocations: 16,
	/** Total cooperative elapsed budget, in milliseconds. */
	maxElapsedMs: 4000,
	/** Per-child timeout ceiling (never greater than the remaining total). */
	perChildTimeoutMs: 2000,
	/** Aggregate retained stdout byte budget across the operation. */
	maxAggregateBytes: 2 * 1024 * 1024,
	/** Per-child retained stdout byte cap. */
	maxChildOutputBytes: 1024 * 1024,
	/** Ceiling on the serialized model-visible response, in UTF-8 bytes. */
	maxOutputChars: 65536,
	/** Reserved terminal-envelope bytes inside `maxOutputChars`. */
	envelopeReserve: 2048,
})

export interface GitHistoryLimits {
	readonly maxOperationIdChars: number
	readonly maxDirectoryChars: number
	readonly maxHistoryRows: number
	readonly defaultHistoryRows: number
	readonly maxChangedPathRows: number
	readonly defaultChangedPathRows: number
	readonly maxParents: number
	readonly maxExaminedRecords: number
	readonly maxInvocations: number
	readonly maxElapsedMs: number
	readonly perChildTimeoutMs: number
	readonly maxAggregateBytes: number
	readonly maxChildOutputBytes: number
	readonly maxOutputChars: number
	readonly envelopeReserve: number
}

/** The closed request shape for `inspect_git_history`. */
export type GitHistoryRequest =
	| { readonly operationId: string; readonly mode: "commit"; readonly revision?: string }
	| {
			readonly operationId: string
			readonly mode: "history"
			readonly start?: string
			readonly limit?: number
	  }
	| {
			readonly operationId: string
			readonly mode: "ancestry"
			readonly ancestor: string
			readonly descendant?: string
	  }
	| {
			readonly operationId: string
			readonly mode: "changes"
			readonly from: string
			readonly to?: string
			readonly directory?: string
			readonly limit?: number
	  }

/** One first-parent history / commit-metadata row. */
export interface GitHistoryCommitRow {
	readonly kind: "commit"
	/** Full immutable commit object id. */
	readonly commit: string
	/** Full tree object id of that commit. */
	readonly tree: string
	/** Ordered parent object ids (actual commit headers), bounded by `maxParents`. */
	readonly parents: readonly string[]
	/** False when the parent list was truncated by the host parent ceiling. */
	readonly parentsComplete: boolean
}

/** One endpoint-tree changed-path record (no patch, no content). */
export interface GitHistoryChangeRow {
	readonly kind: "change"
	/** Narrow typed native status: added / modified / deleted / type-changed. */
	readonly status: "A" | "M" | "D" | "T"
	/** Root-relative POSIX path. */
	readonly path: string
}

export type GitHistoryRow = GitHistoryCommitRow | GitHistoryChangeRow

/** The bounded, model-visible `inspect_git_history` result. */
export interface GitHistoryResult {
	readonly operationId: string
	readonly mode?: GitHistoryMode
	readonly status: GitHistoryStatus
	readonly reason?: RepositoryInspectionReason
	readonly truncatedBy?: GitHistoryTruncationCause
	/** The immutable pin captured ONCE at admission (never recaptured). */
	readonly capturedHead?: string
	readonly capturedTree?: string
	/** The resolved commit object queried by this operation. */
	readonly revision?: string
	readonly tree?: string
	readonly verdict?: GitHistoryAncestryVerdict
	readonly fromTree?: string
	readonly toTree?: string
	readonly directory?: string
	readonly rows: GitHistoryRow[]
	readonly rowCount: number
	readonly examinedRecordCount: number
	readonly invocationCount: number
	readonly readByteCount: number
	readonly filteredProtectedCount: number
	/** True only when the declared scope was OBSERVED exhausted. */
	readonly scopeComplete: boolean
	readonly authorityApplied: boolean
	readonly note?: string
}

// ---------------------------------------------------------------------------
// TOTAL FINAL-OUTPUT ENVELOPE CONTRACT (F6 — mirrors SDT-01 C2 / SDT-05)
//
// The model-visible result is the JSON serialization of a `GitHistoryResult`.
// `maxOutputChars` (host-owned, default 65536 UTF-8 bytes) bounds THAT
// serialization — identities, paths, escaping, correlation labels, counters,
// notes and the terminal envelope — not just the summed row lengths.
// ---------------------------------------------------------------------------

/** Byte size of the absolute minimal legal model-visible envelope. */
const GIT_HISTORY_MINIMAL_ENVELOPE_TEMPLATE = {
	operationId: "",
	status: "refused" as const,
	reason: "request_invalid" as const,
	rows: [] as GitHistoryRow[],
	rowCount: 0,
	examinedRecordCount: 0,
	invocationCount: 0,
	readByteCount: 0,
	filteredProtectedCount: 0,
	scopeComplete: false,
	authorityApplied: false,
}

/** Minimum ADMISSIBLE output cap, in UTF-8 bytes of the serialized result. */
export const GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES = Buffer.byteLength(JSON.stringify(GIT_HISTORY_MINIMAL_ENVELOPE_TEMPLATE), "utf8")

const GIT_HISTORY_TRUNCATION_NOTE =
	"The result is a BOUNDED PARTIAL observation, not an exhaustive inspection. Narrow the rows, the directory or the scope to see more."
const GIT_HISTORY_INCOMPLETE_NOTE =
	"The result is INCOMPLETE: the declared scope was not observed exhausted. This is not evidence of absence."
const GIT_HISTORY_PROCESS_NOTE =
	"The result is INCOMPLETE: a native read-only Git observation failed, timed out or produced a malformed frame. This is not evidence of absence."

/** The bound-specific diagnostic note for a truncation cause. */
export function gitHistoryTruncationNote(cause: GitHistoryTruncationCause): string {
	if (cause === "incomplete" || cause === "incomplete_graph") return GIT_HISTORY_INCOMPLETE_NOTE
	if (cause === "process_error" || cause === "malformed_frame" || cause === "missing_object") {
		return GIT_HISTORY_PROCESS_NOTE
	}
	return GIT_HISTORY_TRUNCATION_NOTE
}

function historyResultBytes(result: GitHistoryResult): number {
	return Buffer.byteLength(JSON.stringify(result), "utf8")
}

/** The smallest legal bounded envelope: a short typed refusal. */
function minimalHistoryRefusal(): GitHistoryResult {
	return { ...GIT_HISTORY_MINIMAL_ENVELOPE_TEMPLATE, rows: [] }
}

/** Whole-row shortening that preserves status / cause semantics. */
function shortenHistoryResult(
	result: GitHistoryResult,
	rows: GitHistoryRow[],
	cause: GitHistoryTruncationCause,
): GitHistoryResult {
	const demoted = result.status === "complete" || result.status === "no_changes"
	return {
		...result,
		status: demoted ? "truncated" : result.status,
		rows,
		rowCount: rows.length,
		truncatedBy: cause,
		scopeComplete: false,
		note: gitHistoryTruncationNote(cause),
	}
}

function omitHistoryNote(result: GitHistoryResult, cap: number): GitHistoryResult {
	const { note: _omitted, ...rest } = result
	const withoutNote = rest as GitHistoryResult
	return historyResultBytes(withoutNote) <= cap ? withoutNote : minimalHistoryRefusal()
}

/**
 * ACT-CLINEMM-SDT-06 — the SINGLE authoritative finalization boundary for every
 * model-visible `inspect_git_history` outcome.
 *
 * Total: for any `maxOutputChars >= GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES` the
 * returned result serializes to at most `maxOutputChars` UTF-8 bytes, whatever
 * the outcome. Escalation: (1) unchanged when it fits (exact fit included);
 * (2) drop WHOLE rows preserving the terminal cause; (3) elide the optional
 * note; (4) a short typed refusal when the echoed identity cannot fit.
 * Dropping the last row NEVER relabels an empty result `no_changes`:
 * `complete`/`no_changes` are demoted to `truncated`.
 */
export function finalizeGitHistoryResult(result: GitHistoryResult, maxOutputChars: number): GitHistoryResult {
	const cap = Number.isFinite(maxOutputChars) ? Math.floor(maxOutputChars) : 0
	if (cap < GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES) return minimalHistoryRefusal()
	if (historyResultBytes(result) <= cap) return result

	if (result.rows.length > 0) {
		const cause: GitHistoryTruncationCause = result.truncatedBy ?? "output_budget"
		let rows = result.rows
		while (rows.length > 0 && historyResultBytes(shortenHistoryResult(result, rows, cause)) > cap) {
			rows = rows.slice(0, rows.length - 1)
		}
		const shortened = shortenHistoryResult(result, rows, cause)
		if (historyResultBytes(shortened) <= cap) return shortened
		return shortened.note === undefined ? shortened : omitHistoryNote(shortened, cap)
	}

	const unnoticed = result.note === undefined ? result : omitHistoryNote(result, cap)
	if (historyResultBytes(unnoticed) <= cap) return unnoticed
	return minimalHistoryRefusal()
}

// ---------------------------------------------------------------------------
// Host-owned runtime seam (transport only — grants NO authority).
//
// The default runtime spawns the SINGLE trusted `git` executable with a
// host-controlled argument vector, a sanitised environment and no shell. Tests
// may inject a deterministic runtime (logical clock, controlled exit/stdout/
// timeout/overflow) to qualify conservation, cancellation, deadline and
// stop-before-follow-on-dispatch behaviour. Every path is still authorized
// per-path through `authority.resolvePathAuthority`.
// ---------------------------------------------------------------------------

export interface GitHistoryExecRequest {
	/** Fixed host-built Git argument vector (never model-supplied). */
	readonly args: readonly string[]
	readonly cwd: string
	readonly timeoutMs: number
	readonly maxOutputBytes: number
}

export type GitHistoryExecOutcome =
	| {
			readonly kind: "exit"
			readonly exitCode: number
			/** Retained stdout bytes (== `stdout.byteLength`). */
			readonly stdoutBytes: number
			/**
			 * ACT-CLINEMM-SDT-06-C1 (F1/F3): the transport carries the EXACT
			 * retained bytes. Decoding is the parser's strict job — never the
			 * transport's — so an invalid-UTF-8 pathname can never be silently
			 * rewritten into a different (substituted) filename before the
			 * authority check.
			 */
			readonly stdout: Buffer
	  }
	/** The child produced more than the admitted per-child byte allowance. */
	| { readonly kind: "overflow"; readonly retainedBytes: number }
	| { readonly kind: "timeout" }
	| { readonly kind: "error" }

export interface GitHistoryRuntime {
	/** Monotonic clock, in milliseconds. */
	now(): number
	exec(request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome>
}

/**
 * The host-controlled Git environment. Built FROM SCRATCH (never spread from
 * `process.env`), so inherited `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE`,
 * object-dir/alternates redirects, config-injection variables and namespaces
 * simply do not exist for the child. Optional locks, the pager, terminal
 * prompts, lazy fetch, replacement objects and user/system configuration are
 * disabled; no credential helper can run.
 */
function sanitizedGitEnv(): Record<string, string> {
	return {
		PATH: process.env.PATH ?? "/usr/bin:/bin",
		LC_ALL: "C",
		LANG: "C",
		GIT_OPTIONAL_LOCKS: "0",
		GIT_TERMINAL_PROMPT: "0",
		GIT_PAGER: "cat",
		PAGER: "cat",
		GIT_NO_LAZY_FETCH: "1",
		GIT_NO_REPLACE_OBJECTS: "1",
		GIT_CONFIG_NOSYSTEM: "1",
		GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
		GIT_CONFIG_SYSTEM: process.platform === "win32" ? "NUL" : "/dev/null",
		GIT_ATTR_NOSYSTEM: "1",
		GIT_PROTOCOL_FROM_USER: "0",
	}
}

/** The default bounded, shell-free native Git transport. */
export const DEFAULT_GIT_HISTORY_RUNTIME: GitHistoryRuntime = {
	now: () => Date.now(),
	exec: (request: GitHistoryExecRequest): Promise<GitHistoryExecOutcome> =>
		new Promise((resolve) => {
			let settled = false
			const settle = (outcome: GitHistoryExecOutcome): void => {
				if (settled) return
				settled = true
				resolve(outcome)
			}
			let child: ReturnType<typeof spawn>
			try {
				child = spawn("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", ...request.args], {
					cwd: request.cwd,
					env: sanitizedGitEnv(),
					shell: false,
					stdio: ["ignore", "pipe", "ignore"],
					windowsHide: true,
				})
			} catch {
				settle({ kind: "error" })
				return
			}
			const chunks: Buffer[] = []
			let retained = 0
			let overflow = false
			let timedOut = false
			const timer = setTimeout(
				() => {
					timedOut = true
					try {
						child.kill("SIGKILL")
					} catch {
						/* already gone */
					}
				},
				Math.max(1, Math.floor(request.timeoutMs)),
			)
			child.stdout?.on("data", (chunk: Buffer) => {
				if (overflow || timedOut) return
				const remaining = request.maxOutputBytes - retained
				if (chunk.length > remaining) {
					if (remaining > 0) {
						chunks.push(chunk.subarray(0, remaining))
						retained += remaining
					}
					overflow = true
					try {
						child.kill("SIGKILL")
					} catch {
						/* already gone */
					}
					return
				}
				chunks.push(chunk)
				retained += chunk.length
			})
			child.on("error", () => {
				clearTimeout(timer)
				settle({ kind: "error" })
			})
			child.on("close", (code) => {
				clearTimeout(timer)
				if (overflow) {
					settle({ kind: "overflow", retainedBytes: retained })
					return
				}
				if (timedOut) {
					settle({ kind: "timeout" })
					return
				}
				if (code === null) {
					settle({ kind: "error" })
					return
				}
				settle({
					kind: "exit",
					exitCode: code,
					stdoutBytes: retained,
					stdout: Buffer.concat(chunks),
				})
			})
		}),
}

// ---------------------------------------------------------------------------
// Native stdout framing parsers (strict; a malformed frame NEVER becomes data)
// ---------------------------------------------------------------------------

const GIT_HEX_RE = /^[0-9a-f]+$/

/**
 * STRICT UTF-8 decoding (ACT-CLINEMM-SDT-06-C1 F1/F3).
 *
 * `fatal: true` rejects every malformed / truncated / overlong sequence instead
 * of substituting U+FFFD; `ignoreBOM: true` keeps a leading U+FEFF as a real
 * character so a filename is never rewritten by the decoder. A *valid* U+FFFD
 * encoded as UTF-8 therefore remains a distinct, legal name.
 */
const STRICT_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })

function decodeStrictUtf8(bytes: Uint8Array): string | undefined {
	try {
		return STRICT_UTF8_DECODER.decode(bytes)
	} catch {
		return undefined
	}
}

/** The admitted commit headers: immutable tree id and the actual parent list. */
export interface GitCommitHeaders {
	readonly tree: string
	readonly parents: readonly string[]
}

const TREE_PREFIX = Buffer.from("tree ", "ascii")
const PARENT_PREFIX = Buffer.from("parent ", "ascii")

function startsWithBytes(line: Buffer, prefix: Buffer): boolean {
	if (line.length < prefix.length) return false
	for (let i = 0; i < prefix.length; i += 1) {
		if (line[i] !== prefix[i]) return false
	}
	return true
}

/**
 * Parse only the `tree` / `parent` header lines of a `cat-file commit` payload.
 * Author, committer and message are NEVER parsed or disclosed. Malformed or
 * unsupported header data yields `undefined` (a typed refusal), never data.
 *
 * ACT-CLINEMM-SDT-06-C1: byte-oriented so an unrelated non-UTF-8 author name in
 * the same header block can never reject or rewrite the admitted identity.
 */
export function parseGitCommitHeaders(payload: Buffer, oidLength: number): GitCommitHeaders | undefined {
	let tree: string | undefined
	const parents: string[] = []
	let start = 0
	while (start <= payload.length) {
		let end = payload.indexOf(0x0a, start)
		if (end === -1) end = payload.length
		const line = payload.subarray(start, end)
		start = end + 1
		if (line.length === 0) break
		if (startsWithBytes(line, TREE_PREFIX)) {
			const value = line.subarray(TREE_PREFIX.length).toString("latin1").trim()
			if (value.length !== oidLength || !GIT_HEX_RE.test(value)) return undefined
			if (tree !== undefined) return undefined
			tree = value
		} else if (startsWithBytes(line, PARENT_PREFIX)) {
			const value = line.subarray(PARENT_PREFIX.length).toString("latin1").trim()
			if (value.length !== oidLength || !GIT_HEX_RE.test(value)) return undefined
			parents.push(value)
		}
	}
	if (tree === undefined) return undefined
	return { tree, parents }
}

/** One parsed `diff-tree --name-status -z` record. */
export interface GitNameStatusRecord {
	readonly status: string
	readonly path: string
}

const ADMITTED_NAME_STATUS = new Set([0x41, 0x4d, 0x44, 0x54]) // A M D T

/**
 * Parse the NUL-delimited `--name-status -z` record stream over its EXACT bytes.
 *
 * Framing contract (ACT-CLINEMM-SDT-06-C1 F3): an empty stream is zero records
 * ONLY because the caller admits it after a successful native exit; every other
 * stream must be a complete sequence of `status NUL path NUL` frames INCLUDING
 * the terminal NUL. A stream missing its final NUL, an empty path, a status
 * outside A/M/D/T or any trailing token is MALFORMED (`undefined`) — never a
 * shortened-but-successful row list.
 *
 * Path identity contract (F1): each path is decoded with STRICT UTF-8. An
 * invalid sequence yields `undefined` (the whole record stream is refused)
 * rather than a substituted U+FFFD spelling; no replacement, no normalization,
 * no BOM stripping and no separator rewriting ever changes a name.
 */
export function parseGitNameStatusRecords(stdout: Uint8Array): GitNameStatusRecord[] | undefined {
	const bytes = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)
	if (bytes.length === 0) return []
	// Every admitted frame stream ends with a terminal NUL.
	if (bytes[bytes.length - 1] !== 0) return undefined
	const frames: Buffer[] = []
	let start = 0
	for (let i = 0; i < bytes.length; i += 1) {
		if (bytes[i] === 0) {
			frames.push(bytes.subarray(start, i))
			start = i + 1
		}
	}
	if (start !== bytes.length) return undefined
	if (frames.length % 2 !== 0) return undefined
	const records: GitNameStatusRecord[] = []
	for (let i = 0; i < frames.length; i += 2) {
		const statusFrame = frames[i]
		const pathFrame = frames[i + 1]
		if (statusFrame.length !== 1 || !ADMITTED_NAME_STATUS.has(statusFrame[0])) return undefined
		if (pathFrame === undefined || pathFrame.length === 0) return undefined
		const decodedPath = decodeStrictUtf8(pathFrame)
		if (decodedPath === undefined) return undefined
		records.push({ status: String.fromCharCode(statusFrame[0]), path: decodedPath })
	}
	return records
}

/** Parse the bounded `log --format` chain stream into ordered OID/tree/parent triples. */
export function parseGitHistoryChain(
	stdout: Buffer,
	oidLength: number,
): (GitCommitHeaders & { readonly commit: string })[] | undefined {
	const text = decodeStrictUtf8(stdout)
	if (text === undefined) return undefined
	const chain: (GitCommitHeaders & { readonly commit: string })[] = []
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim()
		if (line.length === 0) continue
		const tokens = line.split(/\s+/)
		if (tokens.length < 2) return undefined
		const commit = tokens[0]
		const tree = tokens[1]
		if (commit.length !== oidLength || !GIT_HEX_RE.test(commit)) return undefined
		if (tree.length !== oidLength || !GIT_HEX_RE.test(tree)) return undefined
		const parents: string[] = []
		for (const token of tokens.slice(2)) {
			if (token.length !== oidLength || !GIT_HEX_RE.test(token)) return undefined
			parents.push(token)
		}
		chain.push({ commit, tree, parents })
	}
	return chain
}

// ---------------------------------------------------------------------------
// F2 — bounded metadata perimeter discovery (never an authority oracle)
// ---------------------------------------------------------------------------

/** Filesystem identity of ONE admitted storage component (never model-visible). */
export interface GitStorageComponentIdentity {
	readonly dev: string
	readonly ino: string
	readonly kind: "dir" | "file"
}

/** One identity-bound storage component, addressed relative to the root. */
export interface GitStorageComponent {
	readonly relPath: string
	readonly identity: GitStorageComponentIdentity
}

/**
 * The admitted repository storage perimeter.
 *
 * ACT-CLINEMM-SDT-06-C2 (F2): the perimeter is the EFFECTIVE storage layout,
 * not the enclosing object directory. Every component Git actually reads from
 * (worktree root, `.git` entry, metadata dir, common dir, object store,
 * `objects/info`, `objects/pack` and each loose fan-out directory) is admitted
 * NON-FOLLOWING and bound to its ORIGINAL filesystem identity (`dev`/`ino` and
 * type), so a replacement at an equal canonical pathname is detectable rather
 * than equal.
 */
export interface GitStoragePerimeter {
	readonly gitDir: string
	readonly commonDir: string
	readonly objects: string
	readonly components: readonly GitStorageComponent[]
	/** Finite-observation accounting for the discovery pass that admitted this layout. */
	readonly observation: GitStorageObservationAccounting
}

/**
 * Bound on entries examined in ONE admitted storage directory (ACT-CLINEMM-SDT-06-C2
 * F2). This is a GENUINE observation bound (ACT-CLINEMM-SDT-06-C2-C1 R4): the listing
 * stops at the cap instead of materializing a listing and trimming it afterwards. It
 * is never widened.
 */
const GIT_STORAGE_ENTRY_CAP = 1024

/**
 * Bound on entries EXAMINED across ONE discovery pass over every admitted storage
 * directory together. Host-owned and internal — never caller-configurable. A layout
 * that needs more observation than this is refused (`out_of_scope`) rather than
 * silently accepted.
 */
const GIT_STORAGE_AGGREGATE_ENTRY_BUDGET = 20000

/** Internal finite-observation accounting for ONE discovery pass (never model-visible). */
export interface GitStorageObservationAccounting {
	readonly examinedEntries: number
	readonly entryCap: number
	readonly aggregateBudget: number
}

/** Shared finite observation budget for ONE discovery pass. */
interface StorageObservationBudget {
	remaining: number
	examined: number
}

/** Outcome of ONE bounded, non-materializing directory observation. */
type StorageDirectoryList =
	| { readonly kind: "ok"; readonly names: readonly string[] }
	| { readonly kind: "overflow" }
	| { readonly kind: "unreadable" }

type EntryProbe =
	| { readonly kind: "present"; readonly identity: GitStorageComponentIdentity }
	| { readonly kind: "absent" }
	| { readonly kind: "unavailable" }

/**
 * Non-following `lstat` observation of ONE storage component. A symlink, socket,
 * fifo or device is `unavailable` (never admitted); an error other than `ENOENT`
 * is `unavailable` too (a failed mandatory observation is a denial).
 */
function probeStorageEntry(abs: string): EntryProbe {
	try {
		const stat = fs.lstatSync(abs, { bigint: true })
		if (stat.isDirectory()) {
			return { kind: "present", identity: { dev: stat.dev.toString(), ino: stat.ino.toString(), kind: "dir" } }
		}
		if (stat.isFile()) {
			return { kind: "present", identity: { dev: stat.dev.toString(), ino: stat.ino.toString(), kind: "file" } }
		}
		return { kind: "unavailable" }
	} catch (error) {
		const code = (error as { code?: string } | undefined)?.code
		return code === "ENOENT" ? { kind: "absent" } : { kind: "unavailable" }
	}
}

/**
 * Bounded directory observation (ACT-CLINEMM-SDT-06-C2-C1 R4).
 *
 * The directory is observed through ONE open handle and the observation STOPS at the
 * cap: at most `cap` names are retained, and at most ONE bounded lookahead read
 * distinguishes an EXACT FIT (`cap` entries then end-of-directory) from an OVERFLOW
 * (`cap` entries followed by another entry). Nothing is materialized first and no
 * listing is produced only to be rejected afterwards. Every examined entry — the
 * lookahead included — is charged to the pass-wide observation budget, and budget
 * exhaustion refuses the layout. The handle is closed deterministically on every
 * path (clean stop, exhaustion, unreadable entry or error). A directory that is
 * unreadable, over-cap or over-budget is a DENIAL, never a partial admission.
 */
function readStorageDirectory(abs: string, budget: StorageObservationBudget): StorageDirectoryList {
	let handle: fs.Dir | undefined
	try {
		handle = fs.opendirSync(abs)
		const names: string[] = []
		for (;;) {
			if (budget.remaining <= 0) return { kind: "overflow" }
			const entry = handle.readSync()
			if (entry === null) return { kind: "ok", names }
			budget.remaining -= 1
			budget.examined += 1
			// One bounded lookahead: `names.length >= cap` means this entry already
			// overflows the cap, so the layout is refused without retaining it.
			if (names.length >= GIT_STORAGE_ENTRY_CAP) return { kind: "overflow" }
			names.push(entry.name)
		}
	} catch {
		return { kind: "unreadable" }
	} finally {
		if (handle !== undefined) {
			try {
				handle.closeSync()
			} catch {
				/* deterministic cleanup: a failed close never admits storage */
			}
		}
	}
}

/**
 * Bounded metadata discovery from the AUTHORIZED root only (ACT-CLINEMM-SDT-06-C1
 * F2). It dispatches NO Git command: `<root>/.git`, `gitdir:`, `commondir` and
 * `objects` are plain filesystem observations of paths inside the authorized
 * root. Any layout that redirects metadata outside the authorized root, or that
 * cannot be proved canonical (symlink, escaping gitfile, object redirect), is
 * refused BEFORE any object read — `rev-parse` is never used to obtain
 * permission after the fact.
 */
export function discoverGitStoragePerimeter(rootAbs: string, maxDirChars: number): GitStoragePerimeter | undefined {
	const withinRoot = (candidate: string): boolean => {
		if (candidate === rootAbs) return true
		const prefix = rootAbs.endsWith(path.sep) ? rootAbs : rootAbs + path.sep
		return candidate.startsWith(prefix)
	}
	const canonical = (raw: string): string | undefined => {
		try {
			return fs.realpathSync(raw)
		} catch {
			return undefined
		}
	}
	const readMarker = (file: string): string | undefined => {
		let stat: fs.Stats
		try {
			stat = fs.lstatSync(file)
		} catch {
			return undefined
		}
		if (!stat.isFile()) return undefined
		let text: string
		try {
			text = fs.readFileSync(file, "utf8")
		} catch {
			return undefined
		}
		return (text.split("\n")[0] ?? "").trim()
	}
	const rootPrefix = rootAbs.endsWith(path.sep) ? rootAbs : `${rootAbs}${path.sep}`
	const components: GitStorageComponent[] = []
	const bound = new Set<string>()
	/** Bind ONE admitted component to its observed filesystem identity. */
	const bind = (abs: string, identity: GitStorageComponentIdentity): boolean => {
		const relPath =
			abs === rootAbs ? "" : abs.startsWith(rootPrefix) ? abs.slice(rootPrefix.length).split(path.sep).join("/") : undefined
		if (relPath === undefined) return false
		if (bound.has(relPath)) return true
		bound.add(relPath)
		components.push({ relPath, identity })
		return true
	}
	/** Admit ONE component that MUST be a real (non-symlink) directory. */
	const admitDirectory = (abs: string): GitStorageComponentIdentity | undefined => {
		const probe = probeStorageEntry(abs)
		return probe.kind === "present" && probe.identity.kind === "dir" ? probe.identity : undefined
	}

	// (1) The authorized root itself must be a real directory.
	const rootIdentity = admitDirectory(rootAbs)
	if (rootIdentity === undefined || !bind(rootAbs, rootIdentity)) return undefined

	// (2) `<root>/.git`: a real directory OR a plain `gitdir:` marker file —
	// NEVER a symlink and never an escaping redirection.
	const dotGit = path.join(rootAbs, ".git")
	const dotGitProbe = probeStorageEntry(dotGit)
	if (dotGitProbe.kind !== "present") return undefined
	let gitDirRaw = dotGit
	if (dotGitProbe.identity.kind === "file") {
		if (!bind(dotGit, dotGitProbe.identity)) return undefined
		const marker = readMarker(dotGit)
		if (marker === undefined || !marker.startsWith("gitdir:")) return undefined
		const target = marker.slice("gitdir:".length).trim()
		if (target.length === 0 || target.length > maxDirChars) return undefined
		gitDirRaw = path.isAbsolute(target) ? target : path.resolve(rootAbs, target)
	}

	// (3) The Git metadata directory: real directory, canonically inside root.
	const gitDirIdentity = admitDirectory(gitDirRaw)
	if (gitDirIdentity === undefined) return undefined
	const gitDir = canonical(gitDirRaw)
	if (gitDir === undefined || !withinRoot(gitDir)) return undefined
	if (!bind(gitDir, gitDirIdentity)) return undefined

	// (4) `commondir` marker + the common metadata directory.
	let commonDirRaw = gitDir
	const commonMarkerAbs = path.join(gitDir, "commondir")
	const commonMarkerProbe = probeStorageEntry(commonMarkerAbs)
	if (commonMarkerProbe.kind === "unavailable") return undefined
	if (commonMarkerProbe.kind === "present") {
		if (commonMarkerProbe.identity.kind !== "file") return undefined
		if (!bind(commonMarkerAbs, commonMarkerProbe.identity)) return undefined
		const relMarker = readMarker(commonMarkerAbs)
		if (relMarker === undefined || relMarker.length === 0 || relMarker.length > maxDirChars) return undefined
		commonDirRaw = path.isAbsolute(relMarker) ? relMarker : path.resolve(gitDir, relMarker)
	}
	const commonDirIdentity = admitDirectory(commonDirRaw)
	if (commonDirIdentity === undefined) return undefined
	const commonDir = canonical(commonDirRaw)
	if (commonDir === undefined || !withinRoot(commonDir)) return undefined
	if (!bind(commonDir, commonDirIdentity)) return undefined

	// (5) Unsafe metadata/redirection surfaces are refused HERE — before any
	// native dispatch, so an unadmitted effective layout needs no Git round-trip.
	for (const markerPath of [
		path.join(commonDir, "objects", "info", "alternates"),
		path.join(commonDir, "objects", "info", "http-alternates"),
		path.join(commonDir, "info", "grafts"),
	]) {
		const markerProbe = probeStorageEntry(markerPath)
		if (markerProbe.kind === "absent") continue
		if (markerProbe.kind !== "present" || markerProbe.identity.kind !== "file") return undefined
		let size: number
		try {
			size = fs.lstatSync(markerPath).size
		} catch {
			return undefined
		}
		if (size > 0) return undefined
	}

	// (6) The object store and EVERY EFFECTIVE nested storage component. Git
	// reads `objects/info`, `objects/pack` and each two-hex loose fan-out
	// directory, so enclosing-directory equality is NOT authority over them.
	const objectsRaw = path.join(commonDir, "objects")
	const objectsIdentity = admitDirectory(objectsRaw)
	if (objectsIdentity === undefined) return undefined
	const objects = canonical(objectsRaw)
	if (objects === undefined || !withinRoot(objects)) return undefined
	if (!bind(objects, objectsIdentity)) return undefined

	const budget: StorageObservationBudget = {
		remaining: GIT_STORAGE_AGGREGATE_ENTRY_BUDGET,
		examined: 0,
	}
	const objectsList = readStorageDirectory(objects, budget)
	if (objectsList.kind !== "ok") return undefined
	const objectsNames = objectsList.names
	for (const name of objectsNames) {
		const child = path.join(objects, name)
		const childProbe = probeStorageEntry(child)
		if (childProbe.kind !== "present") return undefined
		if (name === "pack") {
			if (childProbe.identity.kind !== "dir") return undefined
			if (!bind(child, childProbe.identity)) return undefined
			const packList = readStorageDirectory(child, budget)
			if (packList.kind !== "ok") return undefined
			const packNames = packList.names
			for (const packName of packNames) {
				const packEntry = path.join(child, packName)
				const packEntryProbe = probeStorageEntry(packEntry)
				if (packEntryProbe.kind !== "present" || packEntryProbe.identity.kind !== "file") return undefined
				// A promisor pack would let Git reach the network on demand.
				if (packName.endsWith(".promisor")) return undefined
				if (!bind(packEntry, packEntryProbe.identity)) return undefined
			}
			continue
		}
		if (name === "info") {
			if (childProbe.identity.kind !== "dir") return undefined
			if (!bind(child, childProbe.identity)) return undefined
			const infoList = readStorageDirectory(child, budget)
			if (infoList.kind !== "ok") return undefined
			const infoNames = infoList.names
			for (const infoName of infoNames) {
				const infoEntry = path.join(child, infoName)
				const infoEntryProbe = probeStorageEntry(infoEntry)
				if (infoEntryProbe.kind !== "present") return undefined
				if (!bind(infoEntry, infoEntryProbe.identity)) return undefined
			}
			continue
		}
		if (/^[0-9a-f]{2}$/.test(name)) {
			// A loose-object fan-out directory is admitted storage too, AND so is
			// EVERY loose object inside it (ACT-CLINEMM-SDT-06-C2-C1 R1). Git reads
			// individual loose objects from this directory, so admitting only the
			// enclosing directory would NOT be complete coverage of the loose-object
			// storage class. Each required loose-object component is observed
			// non-following and bound to its ORIGINAL filesystem identity; a
			// non-regular, unavailable, over-cap or over-budget component refuses the
			// layout instead of being silently skipped.
			if (childProbe.identity.kind !== "dir") return undefined
			if (!bind(child, childProbe.identity)) return undefined
			const looseList = readStorageDirectory(child, budget)
			if (looseList.kind !== "ok") return undefined
			for (const looseName of looseList.names) {
				const looseEntry = path.join(child, looseName)
				const looseProbe = probeStorageEntry(looseEntry)
				if (looseProbe.kind !== "present" || looseProbe.identity.kind !== "file") return undefined
				if (!bind(looseEntry, looseProbe.identity)) return undefined
			}
		}
		// Any other entry is not read by Git as object storage; a symlink among
		// them was already reported `unavailable` above and refused.
	}

	components.sort((left, right) => (left.relPath < right.relPath ? -1 : left.relPath > right.relPath ? 1 : 0))
	return {
		gitDir,
		commonDir,
		objects,
		components,
		observation: {
			examinedEntries: budget.examined,
			entryCap: GIT_STORAGE_ENTRY_CAP,
			aggregateBudget: GIT_STORAGE_AGGREGATE_ENTRY_BUDGET,
		},
	}
}

/**
 * True while `admitted` is still the SAME storage: the canonical paths still
 * match AND every admitted component still has the ORIGINAL filesystem identity
 * (`dev`/`ino`/type) observed at admission. Equal pathname text is NOT identity
 * — a replacement at the same path changes the identity and is therefore
 * reported as no longer intact.
 */
export function gitStoragePerimeterIntact(rootAbs: string, maxDirChars: number, admitted: GitStoragePerimeter): boolean {
	const current = discoverGitStoragePerimeter(rootAbs, maxDirChars)
	if (current === undefined) return false
	if (current.gitDir !== admitted.gitDir || current.commonDir !== admitted.commonDir) return false
	if (current.objects !== admitted.objects) return false
	if (current.components.length !== admitted.components.length) return false
	for (let index = 0; index < admitted.components.length; index += 1) {
		const original = admitted.components[index]
		const observed = current.components[index]
		if (original.relPath !== observed.relPath) return false
		if (original.identity.kind !== observed.identity.kind) return false
		if (original.identity.dev !== observed.identity.dev) return false
		if (original.identity.ino !== observed.identity.ino) return false
	}
	return true
}

// ---------------------------------------------------------------------------
// Host-bound authority for ONE history operation (F5)
// ---------------------------------------------------------------------------

/**
 * The host-bound authority reference for ONE `inspect_git_history` operation.
 * `revalidateAuthority` re-asks the incumbent host seam about the SAME captured
 * binding (root / task / owner / grant / decision epoch, live + valid) and
 * answers `true` only while that identity is still current. It never recaptures
 * or adopts a different authority.
 */
export interface GitHistoryInspectionAuthority extends RepositoryInspectionAuthority {
	readonly revalidateAuthority: () => boolean
}

/**
 * ACT-CLINEMM-SDT-06-C2 (F2-B) — operation-local observation of the ADMITTED
 * storage perimeter. Handed to the registered tool's final publication gate so
 * the SAME original storage identity is re-consumed immediately before the
 * model-visible result is finalized. It is NEVER model-visible: no path, device
 * or inode identity reaches the serialized result.
 */
export interface GitHistoryStorageObservation {
	readonly rootAbs: string
	readonly maxDirectoryChars: number
	readonly perimeter: GitStoragePerimeter
}

function emptyHistoryResult(
	operationId: string,
	mode: GitHistoryMode | undefined,
	status: GitHistoryStatus,
	extra?: Partial<GitHistoryResult>,
): GitHistoryResult {
	return {
		operationId,
		...(mode === undefined ? {} : { mode }),
		status,
		rows: [],
		rowCount: 0,
		examinedRecordCount: 0,
		invocationCount: 0,
		readByteCount: 0,
		filteredProtectedCount: 0,
		scopeComplete: false,
		authorityApplied: false,
		...extra,
	}
}

// ---------------------------------------------------------------------------
// The kernel
// ---------------------------------------------------------------------------

/** Internal: one native invocation observation (raw bytes, never decoded). */
type InvokeOutcome =
	| { readonly kind: "stdout"; readonly exitCode: number; readonly stdout: Buffer }
	| { readonly kind: "stopped" }

/**
 * Bounded, read-only, single-pin Git-history inspection.
 *
 * The operation admits ONE current host binding and ONE captured immutable HEAD
 * pin; every native invocation is preceded by a reservation and a fresh
 * authority/cancellation/deadline/byte check, and followed by a post-await
 * capacity check. A stop latches: no further native dispatch occurs, and a
 * late result never becomes positive evidence.
 */
export async function runGitHistoryInspection(
	request: GitHistoryRequest,
	authority: GitHistoryInspectionAuthority,
	limits: GitHistoryLimits,
	isCancelled: () => boolean = () => false,
	runtime: GitHistoryRuntime = DEFAULT_GIT_HISTORY_RUNTIME,
	onStorageAdmitted?: (observation: GitHistoryStorageObservation) => void,
): Promise<GitHistoryResult> {
	const mode = request.mode
	const ceilings: GitHistoryDecisionCeilings = {
		rowLimit:
			mode === "commit"
				? 1
				: mode === "history"
					? Math.min(request.limit ?? limits.defaultHistoryRows, limits.maxHistoryRows)
					: mode === "changes"
						? Math.min(request.limit ?? limits.defaultChangedPathRows, limits.maxChangedPathRows)
						: 0,
		maxInvocations: limits.maxInvocations,
		maxExaminedRecords: limits.maxExaminedRecords,
		maxAggregateBytes: limits.maxAggregateBytes,
		maxOutputChars: limits.maxOutputChars,
		envelopeReserve: limits.envelopeReserve,
	}

	let state: GitHistoryDecisionState = INITIAL_GIT_HISTORY_DECISION_STATE
	const step = (event: GitHistoryDiscoveryEvent): boolean => {
		const result = stepGitHistoryDiscovery(state, event, ceilings)
		state = result.state
		return result.admitted
	}

	const startedAt = runtime.now()
	let capturedHead: string | undefined
	let capturedTree: string | undefined

	let rootAbs: string
	try {
		rootAbs = fs.realpathSync(authority.authorizedRoot)
	} catch {
		return emptyHistoryResult(request.operationId, mode, "refused", { reason: "authority_unbound" })
	}
	const rootAuthority = authority.resolvePathAuthority(rootAbs)
	if (rootAuthority === "unavailable") {
		return emptyHistoryResult(request.operationId, mode, "refused", { reason: "authority_unavailable" })
	}
	if (rootAuthority === false) {
		return emptyHistoryResult(request.operationId, mode, "refused", { reason: "out_of_scope" })
	}

	const revalidate = (): boolean => {
		try {
			return authority.revalidateAuthority() === true
		} catch {
			return false
		}
	}

	/** Consult every stop condition; latch the FIRST observable one. */
	const consultStop = (): boolean => {
		if (isGitHistoryTerminal(state)) return true
		// F2 (pre-dispatch AND post-await re-consumption): the ORIGINAL host
		// binding and the ORIGINAL admitted storage identity must still be
		// current. Observed retargeting/replacement at an equal path is an
		// authority loss, and a loss latches permanently.
		if (settleAuthority()) return true
		if (isCancelled()) {
			step({ kind: "cancelled" })
			return true
		}
		if (runtime.now() - startedAt > limits.maxElapsedMs) {
			step({ kind: "time_budget_cut" })
			return true
		}
		return false
	}

	/** One bounded native invocation (fixed args; never model-supplied). */
	const invoke = async (args: readonly string[]): Promise<InvokeOutcome> => {
		if (consultStop()) return { kind: "stopped" }
		if (!step({ kind: "invocation_reserved" })) return { kind: "stopped" }
		const elapsed = runtime.now() - startedAt
		const remainingMs = Math.max(1, Math.min(limits.perChildTimeoutMs, limits.maxElapsedMs - elapsed))
		const remainingBytes = Math.max(0, limits.maxAggregateBytes - state.readBytes)
		const perChild = Math.min(limits.maxChildOutputBytes, remainingBytes)
		const outcome = await runtime.exec({ args, cwd: rootAbs, timeoutMs: remainingMs, maxOutputBytes: perChild })
		// Conserve physical bytes FIRST, then re-check every stop condition.
		if (outcome.kind === "exit") {
			if (outcome.stdoutBytes > 0 && !step({ kind: "bytes_charged", cost: outcome.stdoutBytes })) {
				return { kind: "stopped" }
			}
		} else if (outcome.kind === "overflow") {
			if (outcome.retainedBytes > 0) step({ kind: "bytes_charged", cost: outcome.retainedBytes })
			step({ kind: "byte_budget" })
			return { kind: "stopped" }
		} else if (outcome.kind === "timeout") {
			step({ kind: "time_budget_cut" })
			return { kind: "stopped" }
		} else {
			step({ kind: "process_error" })
			return { kind: "stopped" }
		}
		if (consultStop()) return { kind: "stopped" }
		if (outcome.exitCode !== 0) return { kind: "stdout", exitCode: outcome.exitCode, stdout: outcome.stdout }
		return { kind: "stdout", exitCode: 0, stdout: outcome.stdout }
	}

	/** Build the finalized result from the accumulated decision state. */
	const buildResult = (extra: Partial<GitHistoryResult>): GitHistoryResult => {
		// FINAL SETTLEMENT RECONSUMPTION (ACT-CLINEMM-SDT-06-C2 F2-B / F5):
		// immediately BEFORE the result is classified — on EVERY outcome,
		// including one already classified as complete, partial or cancelled —
		// re-ask the ORIGINAL host binding and the ORIGINAL admitted storage
		// identity. No await follows this check, and the registered tool's outer
		// publication gate re-consumes the SAME observation once more. An
		// observed loss DOMINATES every retained outcome.
		settleAuthority()
		const cls: GitHistoryClassification = state.authorityLost
			? { status: "refused", reason: "authority_unavailable" }
			: classifyGitHistory(state, mode)
		const truncatedBy = state.truncatedBy ?? cls.truncatedBy
		// F5: an authority loss (including observed storage retargeting)
		// SUPPRESSES every retained identity, row and counter — never a
		// silently shortened complete/no_changes and never a late disclosure.
		const suppressed = state.authorityLost
		const safeExtra: Partial<GitHistoryResult> = suppressed ? { rows: [], rowCount: 0, scopeComplete: false } : extra
		return {
			operationId: request.operationId,
			mode,
			status: cls.status,
			...(cls.reason === undefined ? {} : { reason: cls.reason }),
			...(truncatedBy === undefined ? {} : { truncatedBy }),
			...(suppressed || capturedHead === undefined ? {} : { capturedHead }),
			...(suppressed || capturedTree === undefined ? {} : { capturedTree }),
			rows: [],
			rowCount: 0,
			examinedRecordCount: suppressed ? 0 : state.examinedRecords,
			invocationCount: suppressed ? 0 : state.invocations,
			readByteCount: suppressed ? 0 : state.readBytes,
			filteredProtectedCount: suppressed ? 0 : state.filteredProtected,
			scopeComplete: suppressed ? false : state.exhausted,
			authorityApplied: true,
			...(truncatedBy === undefined ? {} : { note: gitHistoryTruncationNote(truncatedBy) }),
			...safeExtra,
		}
	}

	const stoppedRefusal = (extra: Partial<GitHistoryResult> = {}): GitHistoryResult =>
		buildResult({ ...extra, rows: [], rowCount: 0, scopeComplete: false })

	// -----------------------------------------------------------------------
	// Pre-dispatch operand preflight (ZERO native dispatch on a rejected shape)
	// -----------------------------------------------------------------------
	const preflightReject = (): GitHistoryResult =>
		emptyHistoryResult(request.operationId, mode, "unsupported_input", {
			reason: "request_invalid",
			authorityApplied: false,
		})
	if (mode === "commit" || mode === "history" || mode === "ancestry" || mode === "changes") {
		const revisionOperands: (string | undefined)[] =
			mode === "commit"
				? [request.revision]
				: mode === "history"
					? [request.start]
					: mode === "ancestry"
						? [request.ancestor, request.descendant]
						: [request.from, request.to]
		for (const operand of revisionOperands) {
			if (classifyRevisionOperandShape(operand) === "rejected") return preflightReject()
		}
		if (mode === "changes" && classifyDirectoryOperand(request.directory, limits.maxDirectoryChars) === "rejected") {
			return preflightReject()
		}
		if (
			(mode === "history" || mode === "changes") &&
			request.limit !== undefined &&
			(!Number.isInteger(request.limit) ||
				request.limit < 1 ||
				request.limit > (mode === "history" ? limits.maxHistoryRows : limits.maxChangedPathRows))
		) {
			return preflightReject()
		}
	}

	// -----------------------------------------------------------------------
	// F2 — metadata storage perimeter, discovered from the AUTHORIZED root only
	//
	// The preflight is plain filesystem observation INSIDE the authorized root
	// and dispatches NOTHING. A layout whose metadata cannot be proved canonical
	// and in-root (separate git dir, external commondir, object redirect,
	// symlink) is refused BEFORE any object read: `rev-parse` is never used to
	// discover — and thereby obtain — permission for an unadmitted store.
	// -----------------------------------------------------------------------
	const admittedPerimeter = discoverGitStoragePerimeter(rootAbs, limits.maxDirectoryChars)
	if (admittedPerimeter === undefined) {
		return emptyHistoryResult(request.operationId, mode, "refused", {
			reason: "out_of_scope",
			authorityApplied: true,
		})
	}
	// The OUTER publication gate re-consumes this SAME observation after the
	// awaited kernel result, so storage identity is checked at the real final
	// boundary too — never only inside the kernel.
	onStorageAdmitted?.({
		rootAbs,
		maxDirectoryChars: limits.maxDirectoryChars,
		perimeter: admittedPerimeter,
	})
	/**
	 * Re-consume the SAME admitted storage IDENTITY (never adopts a new one).
	 * ACT-CLINEMM-SDT-06-C2 (F2-B): equal canonical pathname text is NOT
	 * identity — the original `dev`/`ino`/type of every admitted storage
	 * component must still be the SAME filesystem object.
	 */
	const perimeterIntact = (): boolean => gitStoragePerimeterIntact(rootAbs, limits.maxDirectoryChars, admittedPerimeter)
	/**
	 * ACT-CLINEMM-SDT-06-C2 (F2-B / F5) — re-ask the ORIGINAL host binding and
	 * the ORIGINAL admitted storage identity. Observed loss LATCHES permanently
	 * for this operation: a later apparently-healthy observation can never
	 * revive authority, dispatch more Git work or recapture the HEAD pin.
	 */
	const settleAuthority = (): boolean => {
		if (state.authorityLost) return true
		let intact = false
		try {
			intact = revalidate() && perimeterIntact()
		} catch {
			intact = false
		}
		if (intact) return false
		step({ kind: "authority_loss" })
		return true
	}

	// -----------------------------------------------------------------------
	// Repository admission (host-fixed argv; canonical worktree-root equality)
	// -----------------------------------------------------------------------
	const admission = await invoke([
		"rev-parse",
		"--show-toplevel",
		"--show-object-format",
		"--is-shallow-repository",
		"--is-bare-repository",
		"--git-dir",
		"--git-common-dir",
	])
	if (admission.kind === "stopped") return stoppedRefusal()
	if (admission.exitCode !== 0) {
		return emptyHistoryResult(request.operationId, mode, "not_found", { reason: "not_found" })
	}
	const admissionText = decodeStrictUtf8(admission.stdout)
	if (admissionText === undefined) {
		return emptyHistoryResult(request.operationId, mode, "truncated", {
			reason: "enumeration_error",
			truncatedBy: "malformed_frame",
			authorityApplied: true,
		})
	}
	const admissionLines = admissionText.split("\n").map((l) => l.trim())
	if (admissionLines.length < 6) {
		return emptyHistoryResult(request.operationId, mode, "truncated", { reason: "enumeration_error", authorityApplied: true })
	}
	const [toplevel, objectFormat, shallowText, bareText] = admissionLines
	// Canonical worktree-root equality: the authorized root MUST be the actual
	// worktree root (never an ancestor/enclosing repository, never a nested one).
	let toplevelReal: string
	try {
		toplevelReal = fs.realpathSync(toplevel)
	} catch {
		return emptyHistoryResult(request.operationId, mode, "refused", { reason: "out_of_scope" })
	}
	if (toplevelReal !== rootAbs) {
		return emptyHistoryResult(request.operationId, mode, "refused", { reason: "out_of_scope", authorityApplied: true })
	}
	if (bareText === "true") {
		return emptyHistoryResult(request.operationId, mode, "unsupported_input", {
			reason: "unsupported_input",
			authorityApplied: true,
		})
	}
	let oidLength: number
	if (objectFormat === "sha1") oidLength = 40
	else if (objectFormat === "sha256") oidLength = 64
	else {
		return emptyHistoryResult(request.operationId, mode, "unsupported_input", {
			reason: "unsupported_input",
			authorityApplied: true,
		})
	}
	const graphComplete = shallowText !== "true"

	// Unsafe object-store redirects / grafts / promisor packs are ALREADY
	// refused by the pre-dispatch effective-perimeter discovery above, so no
	// native dispatch can reach an unadmitted layout. Here the OBSERVED
	// metadata identity must still be exactly the admitted perimeter (worktree
	// root equality alone is not authority over the object store).
	const gitDirText = admissionLines[4]
	const commonDirText = admissionLines[5]
	const resolveMeta = (raw: string): string | undefined => {
		if (raw.length === 0) return undefined
		try {
			return fs.realpathSync(path.isAbsolute(raw) ? raw : path.resolve(rootAbs, raw))
		} catch {
			return undefined
		}
	}
	const gitDirAbs = resolveMeta(gitDirText)
	const commonDirAbs = resolveMeta(commonDirText)
	if (gitDirAbs === undefined || commonDirAbs === undefined) {
		return emptyHistoryResult(request.operationId, mode, "refused", {
			reason: "authority_unavailable",
			authorityApplied: true,
		})
	}
	if (gitDirAbs !== admittedPerimeter.gitDir || commonDirAbs !== admittedPerimeter.commonDir) {
		return emptyHistoryResult(request.operationId, mode, "refused", {
			reason: "out_of_scope",
			authorityApplied: true,
		})
	}

	// -----------------------------------------------------------------------
	// Immutable pin capture (ONCE; never recaptured)
	// -----------------------------------------------------------------------
	const headResolution = await invoke(["rev-parse", "--verify", "--quiet", "HEAD"])
	if (headResolution.kind === "stopped") return stoppedRefusal()
	if (headResolution.exitCode !== 0) {
		// Unborn/missing HEAD is typed unavailable, NEVER an empty history.
		return emptyHistoryResult(request.operationId, mode, "not_found", { reason: "not_found", authorityApplied: true })
	}
	const headOidText = decodeStrictUtf8(headResolution.stdout)
	if (headOidText === undefined) {
		return emptyHistoryResult(request.operationId, mode, "truncated", {
			reason: "enumeration_error",
			truncatedBy: "malformed_frame",
			authorityApplied: true,
		})
	}
	const headOid = headOidText.trim()
	if (headOid.length !== oidLength || !GIT_HEX_RE.test(headOid)) {
		return emptyHistoryResult(request.operationId, mode, "truncated", {
			reason: "enumeration_error",
			truncatedBy: "malformed_frame",
			authorityApplied: true,
		})
	}
	capturedHead = headOid
	const headHeaders = await invoke(["cat-file", "commit", headOid])
	if (headHeaders.kind === "stopped") return stoppedRefusal()
	if (headHeaders.exitCode !== 0) {
		return emptyHistoryResult(request.operationId, mode, "truncated", {
			reason: "enumeration_error",
			truncatedBy: "missing_object",
			authorityApplied: true,
		})
	}
	const parsedHead = parseGitCommitHeaders(headHeaders.stdout, oidLength)
	if (parsedHead === undefined) {
		return emptyHistoryResult(request.operationId, mode, "truncated", {
			reason: "enumeration_error",
			truncatedBy: "malformed_frame",
			authorityApplied: true,
		})
	}
	capturedTree = parsedHead.tree

	// -----------------------------------------------------------------------
	// Revision operand admission
	// -----------------------------------------------------------------------
	type ResolvedRevision =
		| { readonly ok: true; readonly oid: string; readonly tree: string; readonly parents: readonly string[] }
		| { readonly ok: false; readonly result: GitHistoryResult }

	const resolveRevision = async (raw: string | undefined): Promise<ResolvedRevision> => {
		const form = classifyRevisionOperand(raw, oidLength)
		if (form === "rejected") {
			return {
				ok: false,
				result: emptyHistoryResult(request.operationId, mode, "unsupported_input", {
					reason: "request_invalid",
					authorityApplied: true,
				}),
			}
		}
		if (form === "omitted" || form === "head" || normalizeRevisionOperand(raw as string) === headOid) {
			return { ok: true, oid: headOid, tree: parsedHead.tree, parents: parsedHead.parents }
		}
		const candidate = normalizeRevisionOperand(raw as string)
		const typeProbe = await invoke(["cat-file", "-t", candidate])
		if (typeProbe.kind === "stopped") {
			return { ok: false, result: stoppedRefusal() }
		}
		const typeProbeText = decodeStrictUtf8(typeProbe.stdout)
		if (typeProbe.exitCode !== 0 || typeProbeText === undefined || typeProbeText.trim() !== "commit") {
			return {
				ok: false,
				result: emptyHistoryResult(request.operationId, mode, "refused", {
					reason: "out_of_scope",
					authorityApplied: true,
				}),
			}
		}
		const reach = await invoke(["merge-base", "--is-ancestor", candidate, headOid])
		if (reach.kind === "stopped") {
			return { ok: false, result: stoppedRefusal() }
		}
		if (reach.exitCode !== 0 && reach.exitCode !== 1) {
			return { ok: false, result: stoppedRefusal() }
		}
		if (!membershipAdmitted(reach.exitCode === 0 ? "yes" : "no")) {
			// Coarse unadmitted-object refusal: NO existence oracle.
			return {
				ok: false,
				result: emptyHistoryResult(request.operationId, mode, "refused", {
					reason: "out_of_scope",
					authorityApplied: true,
				}),
			}
		}
		const headers = await invoke(["cat-file", "commit", candidate])
		if (headers.kind === "stopped") {
			return { ok: false, result: stoppedRefusal() }
		}
		const parsed = headers.exitCode === 0 ? parseGitCommitHeaders(headers.stdout, oidLength) : undefined
		if (parsed === undefined) {
			return {
				ok: false,
				result: emptyHistoryResult(request.operationId, mode, "truncated", {
					reason: "enumeration_error",
					truncatedBy: "malformed_frame",
					authorityApplied: true,
				}),
			}
		}
		return { ok: true, oid: candidate, tree: parsed.tree, parents: parsed.parents }
	}

	const rows: GitHistoryRow[] = []
	/** Admit ONE row through the frozen decision relation (host byte cost). */
	const emitRow = (row: GitHistoryRow): boolean => {
		const cost = Buffer.byteLength(JSON.stringify(row), "utf8")
		if (!step({ kind: "row_admitted", cost })) return false
		rows.push(row)
		return true
	}

	const boundedParents = (parents: readonly string[]): { list: string[]; complete: boolean } => ({
		list: parents.slice(0, limits.maxParents),
		complete: parents.length <= limits.maxParents,
	})

	// -----------------------------------------------------------------------
	// commit — immutable commit / tree / ordered parent identity
	// -----------------------------------------------------------------------
	if (mode === "commit") {
		const resolved = await resolveRevision(request.revision)
		if (!resolved.ok) return resolved.result
		const { list, complete } = boundedParents(resolved.parents)
		emitRow({ kind: "commit", commit: resolved.oid, tree: resolved.tree, parents: list, parentsComplete: complete })
		if (!complete) step({ kind: "parent_budget_cut" })
		if (!isGitHistoryTerminal(state)) step({ kind: "exhausted" })
		return buildResult({ revision: resolved.oid, tree: resolved.tree, rows, rowCount: rows.length })
	}

	// -----------------------------------------------------------------------
	// history — deterministic newest-first FIRST-PARENT chain from one pin
	// -----------------------------------------------------------------------
	if (mode === "history") {
		const resolved = await resolveRevision(request.start)
		if (!resolved.ok) return resolved.result
		const limit = ceilings.rowLimit
		const logResult = await invoke([
			"log",
			"--first-parent",
			"--no-show-signature",
			"--no-notes",
			"--format=%H %T %P",
			`--max-count=${limit + 1}`,
			resolved.oid,
		])
		if (logResult.kind === "stopped") return stoppedRefusal({ revision: resolved.oid, tree: resolved.tree })
		if (logResult.exitCode !== 0) {
			step({ kind: "process_error" })
			return stoppedRefusal({ revision: resolved.oid, tree: resolved.tree })
		}
		const chain = parseGitHistoryChain(logResult.stdout, oidLength)
		if (chain === undefined) {
			step({ kind: "malformed_frame" })
			return stoppedRefusal({ revision: resolved.oid, tree: resolved.tree })
		}
		for (const entry of chain) {
			const { list, complete } = boundedParents(entry.parents)
			// ACT-CLINEMM-SDT-06-C1 (F4): `%P` is a DISPLAY-rewritten parent list.
			// In a shallow / incomplete traversal it can omit a parent that the
			// admitted commit object still carries, so a real root can be
			// asserted ONLY on exact evidence. When the observed graph is not
			// complete the parent observation of every row is reported
			// incomplete (never a manufactured `parentsComplete: true` root).
			const parentsComplete = complete && graphComplete
			const admitted = emitRow({
				kind: "commit",
				commit: entry.commit,
				tree: entry.tree,
				parents: list,
				parentsComplete,
			})
			if (!admitted) break
			if (!complete) {
				step({ kind: "parent_budget_cut" })
				break
			}
		}
		// Exhaustion is an OBSERVED fact: only a chain that ended without a limit
		// cut, in a complete graph, may be called complete.
		if (!isGitHistoryTerminal(state)) {
			if (!graphComplete) step({ kind: "incomplete_graph" })
			else step({ kind: "exhausted" })
		}
		return buildResult({ revision: resolved.oid, tree: resolved.tree, rows, rowCount: rows.length })
	}

	// -----------------------------------------------------------------------
	// ancestry — three-valued (true / false / unknown), never false-on-unknown
	// -----------------------------------------------------------------------
	if (mode === "ancestry") {
		const ancestor = await resolveRevision(request.ancestor)
		if (!ancestor.ok) return ancestor.result
		const descendant = await resolveRevision(request.descendant)
		if (!descendant.ok) return descendant.result
		if (ancestor.oid === descendant.oid) {
			if (!isGitHistoryTerminal(state)) step({ kind: "exhausted" })
			return buildResult({ revision: descendant.oid, verdict: "true" as GitHistoryAncestryVerdict, rows: [], rowCount: 0 })
		}
		const query = await invoke(["merge-base", "--is-ancestor", ancestor.oid, descendant.oid])
		if (query.kind === "stopped") return stoppedRefusal({ revision: descendant.oid })
		const exitClass = query.exitCode === 0 ? "zero" : query.exitCode === 1 ? "one" : "other"
		const verdict = classifyAncestry(exitClass, graphComplete)
		if (exitClass === "other") step({ kind: "process_error" })
		else if (verdict === "unknown") step({ kind: "incomplete_graph" })
		else step({ kind: "exhausted" })
		return buildResult({ revision: descendant.oid, verdict, rows: [], rowCount: 0 })
	}

	// -----------------------------------------------------------------------
	// changes — finite endpoint-tree comparison (no patch, no content)
	// -----------------------------------------------------------------------
	const dirForm = classifyDirectoryOperand(request.directory, limits.maxDirectoryChars)
	const directoryRel = dirForm === "relative_literal" ? (request.directory as string) : undefined
	if (directoryRel !== undefined) {
		const directoryAbs = path.join(rootAbs, ...directoryRel.split("/"))
		const directoryAuthority = authority.resolvePathAuthority(directoryAbs)
		if (directoryAuthority === "unavailable") {
			return emptyHistoryResult(request.operationId, mode, "refused", {
				reason: "authority_unavailable",
				authorityApplied: true,
			})
		}
		if (directoryAuthority === false) {
			return emptyHistoryResult(request.operationId, mode, "refused", {
				reason: "out_of_scope",
				authorityApplied: true,
			})
		}
	}
	const fromResolved = await resolveRevision(request.from)
	if (!fromResolved.ok) return fromResolved.result
	const toResolved = await resolveRevision(request.to)
	if (!toResolved.ok) return toResolved.result
	const diffResult = await invoke([
		"diff-tree",
		"-r",
		"--no-commit-id",
		"--name-status",
		"-z",
		"--no-renames",
		"--no-ext-diff",
		"--no-textconv",
		fromResolved.tree,
		toResolved.tree,
	])
	const changesBase = {
		fromTree: fromResolved.tree,
		toTree: toResolved.tree,
		...(directoryRel === undefined ? {} : { directory: directoryRel }),
	}
	if (diffResult.kind === "stopped") return stoppedRefusal(changesBase)
	if (diffResult.exitCode !== 0) {
		step({ kind: "process_error" })
		return stoppedRefusal(changesBase)
	}
	const records = parseGitNameStatusRecords(diffResult.stdout)
	if (records === undefined) {
		step({ kind: "malformed_frame" })
		return stoppedRefusal(changesBase)
	}
	for (const record of records) {
		if (!step({ kind: "record_examined" })) break
		// Segment-aware literal directory prefix (`src` never matches `src2`).
		if (directoryRel !== undefined && record.path !== directoryRel && !record.path.startsWith(`${directoryRel}/`)) {
			continue
		}
		const recordAbs = path.join(rootAbs, ...record.path.split("/"))
		const recordAuthority = authority.resolvePathAuthority(recordAbs)
		if (recordAuthority === "unavailable") {
			step({ kind: "authority_loss" })
			break
		}
		if (recordAuthority === false) {
			step({ kind: "protected_excluded" })
			continue
		}
		const admitted = emitRow({
			kind: "change",
			status: record.status as "A" | "M" | "D" | "T",
			path: record.path,
		})
		if (!admitted) break
	}
	if (!isGitHistoryTerminal(state)) step({ kind: "exhausted" })
	return buildResult({ ...changesBase, rows, rowCount: rows.length })
}
