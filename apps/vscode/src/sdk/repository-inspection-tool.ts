/**
 * ACT-CLINEMM-AA-05-21-MODEL-CALLABLE-REPOSITORY-INSPECTION-01
 *
 * The two PRODUCTION, MODEL-CALLABLE, READ-ONLY repository inspection tools:
 *
 *   - `list_repository_files` — bounded directory/file inventory of the
 *     EXPLICITLY authorized repository scope.
 *   - `inspect_git` — finite repository-custody facts for the authorized
 *     repository.
 *
 * NAMING: `list_files` is a legacy alias to `run_commands` in the configured
 * agent tool filter (`sdk/packages/core/src/runtime/orchestration/runtime-
 * builder.ts`), so that name is PRESERVED and NOT reused here; the inventory
 * tool is registered as `list_repository_files`.
 *
 * WHAT THE MODEL MAY SUPPLY
 * -------------------------
 * Only bounded inspection inputs with STRICT schemas (no unknown fields): an
 * occurrence id, and for the inventory tool an optional relative `directory`,
 * a plain substring `nameContains` filter, a closed `type` union, and bounded
 * `depth` / `limit`. There is deliberately NO absolute path, NO root, NO
 * authority field, NO Git command and NO argument that could widen scope:
 * `inspect_git` takes NO path and NO Git argument at all — it always inspects
 * the authorized repository root with FIXED internal Git arguments.
 *
 * WHAT THE HOST SUPPLIES
 * ----------------------
 * Every authority fact (authorized root, live read authority, task/owner
 * identity, per-path disclosure boundary) is supplied by the host seam
 * (`./repository-inspection-host.ts`). When any fact cannot be established the
 * host answers `undefined` and the operation REFUSES — it never falls back to a
 * less-protected route.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import { type AgentTool, type AgentToolContext, createTool } from "@cline/shared"
import { z } from "zod"
import {
	DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES,
	type ExactContentSearchAuthority,
	type ExactContentSearchLimits,
	type ExactContentSearchRequest,
	type ExactContentSearchResult,
	type ExactContentSearchRuntime,
	finalizeExactContentSearchResult,
	isValidExactSearchLiteral,
	runExactContentSearch,
	searchDisclosurePermitted,
} from "./exact-content-search"
import {
	DEFAULT_GIT_HISTORY_LIMITS,
	finalizeGitHistoryResult,
	GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES,
	type GitHistoryInspectionAuthority,
	type GitHistoryLimits,
	type GitHistoryRequest,
	type GitHistoryResult,
	type GitHistoryRow,
	type GitHistoryRuntime,
	type GitHistoryStorageObservation,
	gitStoragePerimeterIntact,
	runGitHistoryInspection,
} from "./git-history-inspection"
import {
	DEFAULT_GLOB_WORKSPACE_FILES_LIMITS,
	DEFAULT_LIST_REPOSITORY_FILES_LIMITS,
	finalizeGlobModelResult,
	GLOB_MIN_MODEL_OUTPUT_BYTES,
	type GlobWorkspaceFilesLimits,
	type GlobWorkspaceFilesRequest,
	type GlobWorkspaceFilesResult,
	type GlobWorkspaceFilesRuntime,
	type InspectGitRequest,
	type InspectGitResult,
	type ListRepositoryFilesLimits,
	type ListRepositoryFilesResult,
	type RepositoryInspectionAuthority,
	resolveContainedDirectory,
	runGlobWorkspaceFiles,
	runInspectGit,
	runListRepositoryFiles,
} from "./repository-inspection"
import {
	type CompositionStatus,
	DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS,
	finalizeWorkspaceReadCompositionResult,
	runWorkspaceReadComposition,
	WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES,
	type WorkspaceReadCompositionLimits,
	type WorkspaceReadCompositionRequest,
	type WorkspaceReadCompositionResult,
	type WorkspaceReadCompositionRuntime,
} from "./workspace-read-composition"

export const LIST_REPOSITORY_FILES_TOOL_NAME = "list_repository_files"
export const INSPECT_GIT_TOOL_NAME = "inspect_git"
/**
 * ACT-CLINEMM-SDT-01 — the bounded, model-facing, workspace-relative path-glob
 * discovery tool. A distinct name (no collision with the incumbent
 * `list_repository_files` / `inspect_git`, and NOT the legacy `list_files`
 * alias to `run_commands`).
 */
export const GLOB_WORKSPACE_FILES_TOOL_NAME = "glob_workspace_files"
/**
 * ACT-CLINEMM-SDT-05 — the bounded, model-facing, workspace-relative EXACT-TEXT
 * content search tool. A distinct name (no collision with the incumbent
 * `search_codebase` regex tool, the legacy `search_files` alias, or
 * `glob_workspace_files`).
 */
export const SEARCH_WORKSPACE_TEXT_TOOL_NAME = "search_workspace_text"
/**
 * ACT-CLINEMM-SDT-03 — the ONE narrowly registered bounded, read-only
 * COMPOSITION operation (discovery -> exact search restricted to the admitted
 * candidates -> bounded selected range read). A distinct name: no collision
 * with `glob_workspace_files`, `search_workspace_text`, `list_repository_files`,
 * `inspect_git`, `inspect_git_history` or the legacy aliases.
 */
export const READ_WORKSPACE_MATCHES_TOOL_NAME = "read_workspace_matches"
/**
 * ACT-CLINEMM-SDT-06 — the bounded, model-facing, read-only Git-HISTORY
 * inspection tool. A distinct name: it does NOT collide with the incumbent
 * `inspect_git` (custody-only, operationId-only, behaviour unchanged), nor with
 * the SDT-01/05 path/content tools.
 */
export const INSPECT_GIT_HISTORY_TOOL_NAME = "inspect_git_history"

const GIT_HISTORY_OPERATION_ID = z.string().min(1).max(DEFAULT_GIT_HISTORY_LIMITS.maxOperationIdChars)

/**
 * ACT-CLINEMM-SDT-06 — strict DISCRIMINATED input contract for
 * `inspect_git_history`. There is deliberately NO arbitrary Git command, NO
 * argument array, NO cwd/root selector, NO revision expression, NO branch/tag,
 * NO range, NO pathspec/regex and NO limit-raiser: the host owns every bound
 * and resolves the authorized root from its own boundaries.
 */
export const InspectGitHistoryToolInputSchema = z.discriminatedUnion("mode", [
	z
		.object({
			operationId: GIT_HISTORY_OPERATION_ID,
			mode: z.literal("commit"),
			revision: z.string().optional(),
		})
		.strict(),
	z
		.object({
			operationId: GIT_HISTORY_OPERATION_ID,
			mode: z.literal("history"),
			start: z.string().optional(),
			limit: z.number().int().min(1).max(DEFAULT_GIT_HISTORY_LIMITS.maxHistoryRows).optional(),
		})
		.strict(),
	z
		.object({
			operationId: GIT_HISTORY_OPERATION_ID,
			mode: z.literal("ancestry"),
			ancestor: z.string(),
			descendant: z.string().optional(),
		})
		.strict(),
	z
		.object({
			operationId: GIT_HISTORY_OPERATION_ID,
			mode: z.literal("changes"),
			from: z.string(),
			to: z.string().optional(),
			directory: z.string().max(DEFAULT_GIT_HISTORY_LIMITS.maxDirectoryChars).optional(),
			limit: z.number().int().min(1).max(DEFAULT_GIT_HISTORY_LIMITS.maxChangedPathRows).optional(),
		})
		.strict(),
])

const INSPECT_GIT_HISTORY_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: {
			type: "string",
			description: "Caller occurrence identity for this inspection (bounded; never authority).",
		},
		mode: {
			type: "string",
			enum: ["commit", "history", "ancestry", "changes"],
			description:
				"Closed operation discriminant: `commit` (immutable commit/tree/parent identity), `history` (first-parent chain from a pin), `ancestry` (true/false/unknown between two exact commits), `changes` (endpoint-tree changed paths).",
		},
		revision: {
			type: "string",
			description:
				"commit mode: literal `HEAD` (or omitted = HEAD) or a FULL hexadecimal object id of this repository's object format. Abbreviations, ref names, expressions (`HEAD~1`, `^{}`, `@{…}`), ranges and leading dashes are refused.",
		},
		start: {
			type: "string",
			description:
				"history mode: literal `HEAD` (or omitted = HEAD) or a FULL hexadecimal commit id already reachable from the captured HEAD.",
		},
		ancestor: {
			type: "string",
			description:
				"ancestry mode: the candidate ancestor — literal `HEAD` or a FULL hexadecimal commit id reachable from the captured HEAD.",
		},
		descendant: {
			type: "string",
			description: "ancestry mode: the candidate descendant (omitted = captured HEAD).",
		},
		from: {
			type: "string",
			description:
				"changes mode: the from endpoint — literal `HEAD` or a FULL hexadecimal commit id reachable from the captured HEAD.",
		},
		to: {
			type: "string",
			description: "changes mode: the to endpoint (omitted = captured HEAD).",
		},
		directory: {
			type: "string",
			description:
				"changes mode: optional literal root-relative subtree path (segment-aware prefix, no absolute path, no `.`/`..`, no `.git`). Not a Git pathspec or regex.",
		},
		limit: {
			type: "number",
			description: "Optional row cap (history 1..50, changes 1..200); a host ceiling the caller cannot raise.",
		},
	},
	required: ["operationId", "mode"],
	additionalProperties: false,
} as const

/**
 * Authority facts the host resolves from the incumbent trusted production
 * boundaries at USE time. The tool captures the decision epoch at request
 * entry; a changed use-time epoch is a stale decision the kernel refuses.
 */
export interface RepositoryInspectionAuthoritySnapshot {
	readonly authorizedRoot: string
	readonly taskId: string
	readonly ownerId: string
	readonly grantEpoch: number
	readonly decisionEpoch: number
	readonly valid: boolean
	readonly resolvePathAuthority: (absolutePath: string) => boolean | "unavailable"
}

/**
 * The host seam. Production wires this to the incumbent boundaries; tests
 * inject a deterministic double. Nothing here grants authority on its own — an
 * absent/undefined answer fails closed.
 */
export interface RepositoryInspectionHost {
	/** Monotonic authority revision (epoch) observed at request entry. */
	resolveAuthorityRevision(): number | undefined
	/** Authority facts at USE time, for the decision epoch captured at entry. */
	resolveAuthority(decisionEpoch: number): RepositoryInspectionAuthoritySnapshot | undefined
}

export interface RepositoryInspectionToolOptions {
	host: RepositoryInspectionHost
	limits?: ListRepositoryFilesLimits
	/** ACT-CLINEMM-SDT-01: optional host-owned bounds for `glob_workspace_files`. */
	globLimits?: GlobWorkspaceFilesLimits
	/** ACT-CLINEMM-SDT-05: optional host-owned bounds for `search_workspace_text`. */
	searchLimits?: ExactContentSearchLimits
	/** ACT-CLINEMM-SDT-05: optional test-injection seam (clock + iterator + reader). */
	searchRuntime?: ExactContentSearchRuntime
	/** ACT-CLINEMM-SDT-06: optional host-owned bounds for `inspect_git_history`. */
	gitHistoryLimits?: GitHistoryLimits
	/** ACT-CLINEMM-SDT-06: optional bounded-transport injection seam (never authority). */
	gitHistoryRuntime?: GitHistoryRuntime
	/**
	 * ACT-CLINEMM-SDT-01-C1: optional test-injection seam for the monotonic clock
	 * and directory iterator used by `glob_workspace_files`. Production uses the
	 * native async directory iterator. This grants NO authority.
	 */
	globRuntime?: GlobWorkspaceFilesRuntime
	/**
	 * ACT-CLINEMM-SDT-03: optional host-owned bounds for the ONE bounded
	 * composition operation `read_workspace_matches`.
	 */
	compositionLimits?: WorkspaceReadCompositionLimits
	/** ACT-CLINEMM-SDT-03: optional transport/clock injection seam (never authority). */
	compositionRuntime?: WorkspaceReadCompositionRuntime
}

/** Strict input contract for `list_repository_files`. */
export const ListRepositoryFilesToolInputSchema = z
	.object({
		operationId: z.string().min(1),
		directory: z.string().optional(),
		nameContains: z.string().optional(),
		nameCaseInsensitive: z.boolean().optional(),
		namePattern: z.string().min(1).max(DEFAULT_LIST_REPOSITORY_FILES_LIMITS.maxNameFilterChars).optional(),
		type: z.enum(["file", "directory", "any"]).optional(),
		depth: z.number().int().min(1).max(DEFAULT_LIST_REPOSITORY_FILES_LIMITS.maxDepth).optional(),
		limit: z.number().int().min(1).max(DEFAULT_LIST_REPOSITORY_FILES_LIMITS.maxEntries).optional(),
	})
	.strict()

/** Strict input contract for `inspect_git` (operationId only; NO path/command). */
export const InspectGitToolInputSchema = z
	.object({
		operationId: z.string().min(1),
	})
	.strict()

/**
 * ACT-CLINEMM-SDT-01 — strict input contract for `glob_workspace_files`.
 *
 * `glob` is the only required field. There is deliberately NO absolute path,
 * NO root selector, NO authority field and NO limit-raiser: the host owns every
 * bound and resolves the authorized root from its own boundaries.
 */
export const GlobWorkspaceFilesToolInputSchema = z
	.object({
		operationId: z.string().min(1),
		glob: z.string().min(1).max(DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxGlobChars),
		directory: z.string().optional(),
		limit: z.number().int().min(1).max(DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxEntries).optional(),
	})
	.strict()

const LIST_REPOSITORY_FILES_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: { type: "string", description: "Caller occurrence identity for this inspection." },
		directory: {
			type: "string",
			description:
				"Directory RELATIVE to the task-authorized repository root (default: the root). Absolute paths and '..' escapes are refused (out-of-scope).",
		},
		nameContains: {
			type: "string",
			description: "Case-sensitive plain substring filter over entry NAMES (never a regular expression).",
		},
		nameCaseInsensitive: {
			type: "boolean",
			description:
				"Fold ASCII case (A-Z to a-z) for the `nameContains` literal substring filter (default false = legacy case-sensitive substring). Not supported together with `namePattern`.",
		},
		namePattern: {
			type: "string",
			description:
				"Exact bounded basename PATTERN: literal prefix, optional single `*` wildcard (zero or more characters WITHIN the basename) and literal suffix, matching the WHOLE basename (never a substring). Mutually exclusive with `nameContains`. Not a shell/POSIX glob or regex; unsupported syntax is refused as `unsupported_input`.",
		},
		type: {
			type: "string",
			enum: ["file", "directory", "any"],
			description: "Restrict matches to files, directories, or any (default: any).",
		},
		depth: { type: "number", description: "Traversal depth 1..4 (default 1 = immediate children)." },
		limit: { type: "number", description: "Maximum returned entries 1..500 (default 500)." },
	},
	required: ["operationId"],
	additionalProperties: false,
} as const

const INSPECT_GIT_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: { type: "string", description: "Caller occurrence identity for this inspection." },
	},
	required: ["operationId"],
	additionalProperties: false,
} as const

const GLOB_WORKSPACE_FILES_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: { type: "string", description: "Caller occurrence identity for this inspection." },
		glob: {
			type: "string",
			description:
				"Nonempty workspace-RELATIVE path pattern, `/`-separated. `**` as a WHOLE segment matches zero or more path segments (recursive); inside a segment `*` matches zero or more characters and `?` matches exactly one; every other character is literal. `[]{}` and backslash are unsupported, as are absolute paths, `~`, `.`/`..`, empty segments and a trailing `/` (refused as `unsupported_input`).",
		},
		directory: {
			type: "string",
			description:
				"Optional directory RELATIVE to the task-authorized repository root restricting the traversal subtree (default: the root). The pattern is still matched against ROOT-relative paths. Absolute paths and '..' escapes are refused (out-of-scope).",
		},
		limit: {
			type: "number",
			description: "Maximum returned entries 1..200 (default 200); a host ceiling that the caller cannot raise.",
		},
	},
	required: ["operationId", "glob"],
	additionalProperties: false,
} as const

const SEARCH_WORKSPACE_TEXT_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: { type: "string", description: "Caller occurrence identity for this search (bounded, never authority)." },
		literal: {
			type: "string",
			description:
				"Required nonempty single-line EXACT literal (case-sensitive substring; never a regex/glob/word-token; NUL, LF and CR are refused). Matched literally, so `.`, `*`, `$`, `[`, `\\` etc. match themselves.",
		},
		directory: {
			type: "string",
			description:
				"Optional directory RELATIVE to the task-authorized repository root restricting the traversal subtree (default: the root). Absolute paths and '..' escapes are refused (out-of-scope).",
		},
		glob: {
			type: "string",
			description:
				"Optional workspace-relative path PATTERN matched RELATIVE to the selected directory (`**` whole-segment recursive; `*`/`?` within a segment; `[]{}` and backslash, absolute paths, `~`, `.`/`..`, empty segments and a trailing `/` refused as `unsupported_input`). Restricts which files are searched; not a content filter.",
		},
		limit: {
			type: "number",
			description: "Maximum returned matching lines 1..200 (default 200); a host ceiling that the caller cannot raise.",
		},
	},
	required: ["operationId", "literal"],
	additionalProperties: false,
} as const

/**
 * ACT-CLINEMM-SDT-03 — strict JSON schema for the ONE bounded composition
 * operation. There is deliberately NO arbitrary operation list, NO nested
 * composition, NO expression/code field, NO absolute path, NO root selector and
 * NO limit-raiser: every stage input is an explicit typed field and every bound
 * is host-owned.
 */
const READ_WORKSPACE_MATCHES_INPUT_JSON_SCHEMA = {
	type: "object",
	properties: {
		operationId: {
			type: "string",
			description: "Caller occurrence identity for this bounded workflow (bounded, never authority).",
		},
		glob: {
			type: "string",
			description:
				"Stage 1 discovery pattern: workspace-relative path PATTERN (`**` whole-segment recursive; `*`/`?` within a segment; `[]{}`/backslash, absolute paths, `~`, `.`/`..`, empty segments and a trailing `/` are refused as `unsupported_input`).",
		},
		literal: {
			type: "string",
			description:
				"Stage 2 exact literal (nonempty single-line, case-sensitive substring; never a regex/glob; NUL/LF/CR refused). Searched ONLY inside the stage-1 admitted candidate files.",
		},
		directory: {
			type: "string",
			description:
				"Optional directory RELATIVE to the task-authorized repository root restricting BOTH discovery and search. Absolute paths and '..' escapes are refused (out-of-scope).",
		},
		candidateLimit: {
			type: "number",
			description: "Optional NARROWING of the admitted discovery candidate cap (1..50). The host ceiling is never raised.",
		},
		matchLimit: {
			type: "number",
			description: "Optional NARROWING of the admitted match-row cap (1..20). The host ceiling is never raised.",
		},
		selections: {
			type: "array",
			description:
				"Stage 3 bounded range selections, STRICTLY ASCENDING by matchOrdinal. Each entry names an ADMITTED match row by its typed 0-based ordinal and an inclusive span around the matched line: never a caller-supplied path.",
			items: {
				type: "object",
				properties: {
					matchOrdinal: {
						type: "number",
						description: "0-based ordinal into the ADMITTED match rows of this same operation.",
					},
					spanBefore: { type: "number", description: "Lines before the matched line, inclusive (0..11)." },
					spanAfter: { type: "number", description: "Lines after the matched line, inclusive (0..11)." },
				},
				required: ["matchOrdinal"],
				additionalProperties: false,
			},
		},
	},
	required: ["operationId", "glob", "literal", "selections"],
	additionalProperties: false,
} as const

export const LIST_REPOSITORY_FILES_TOOL_DESCRIPTION =
	"Bounded, READ-ONLY directory/file inventory of the task-authorized repository scope. " +
	"Returns a stable-sorted, finite list of entries (name + root-relative path + file/directory type). " +
	"Arguments: operationId; optional relative `directory`; a plain substring `nameContains` filter (optionally ASCII case-insensitive via `nameCaseInsensitive`); an exact whole-basename `namePattern` (literal prefix + optional single `*` wildcard + literal suffix, never a substring, not a shell glob or regex); a closed `type` (file|directory|any); " +
	"bounded `depth` (1..4) and `limit` (1..500). Authorization (the authorized root and the per-path disclosure boundary) is established by the host, never by the caller. " +
	"Never runs a shell, never substitutes arbitrary execution, opens no file CONTENT, and never discloses protected paths, symbolic links or other repositories. " +
	"Report the returned `status` honestly: `complete` is the full bounded set; `truncated` means `limit` was reached; `no_matches` is an empty result distinct from an error; " +
	"`not_found` is a missing directory; `unsupported_input` is an unsupported filter/depth/limit; `refused` covers unavailable authority or an out-of-scope target."

export const GLOB_WORKSPACE_FILES_TOOL_DESCRIPTION =
	"Bounded, READ-ONLY workspace file discovery by a workspace-relative path PATTERN. " +
	"Use this to LOCATE files by path shape (e.g. `**/*.test.ts`, `src/**/*.ts`) instead of a shell command or a full recursive listing. " +
	"Returns a stable-sorted, finite list of matching entries (name + ROOT-relative POSIX path + file/directory type); never file CONTENT and never an absolute machine path. " +
	"Arguments: operationId; required `glob` (nonempty workspace-relative pattern: `**` as a whole segment is recursive, `*`/`?` apply within a segment, everything else literal; `[]{}` and backslash, absolute paths, `~`, `.`/`..`, empty segments and a trailing `/` are refused as `unsupported_input`); " +
	"optional relative `directory` restricting the traversal subtree (the pattern is still matched against root-relative paths); optional `limit` (1..200, a host ceiling the caller cannot raise). " +
	"Authorization (the authorized root and the per-path disclosure boundary) is established by the host, never by the caller; the operation never follows or discloses symbolic links and never mutates anything. " +
	"Report the returned `status` honestly: `complete` is the full bounded match; `truncated` means a bound (`truncatedBy`: limit|scan_budget|time_budget|output_budget) cut the result and it is NOT exhaustive; `no_matches` is an empty match; " +
	"`not_found` is a missing directory; `unsupported_input` is a malformed pattern or an out-of-range limit; `refused` covers unavailable authority or an out-of-scope target; `cancelled` means the caller cancelled."

export const SEARCH_WORKSPACE_TEXT_TOOL_DESCRIPTION =
	"Bounded, READ-ONLY, deterministic EXACT-TEXT content search of the task-authorized repository scope. " +
	"Searches disk-backed UTF-8 text files for a case-sensitive LITERAL (never a regex/glob/word-token) and returns one row per matching physical line: ROOT-relative POSIX path, one-based line number, one-based UTF-16 column of the first literal occurrence, and a bounded preview. " +
	"Use this instead of a shell `grep`/`rg` for exact identifier, symbol, theorem-name and feature-flag searches; it matches literally, so `.`, `*`, `$`, `[`, `\\` etc. match themselves. " +
	"It differs from `glob_workspace_files` (path discovery, no content), from `search_codebase` (regex, case-insensitive) and from semantic/git tools. " +
	"Arguments: operationId; required `literal` (nonempty single-line; NUL/LF/CR refused); optional relative `directory`; optional `glob` (restricts which FILES are searched, matched relative to the selected directory); optional `limit` (1..200, a host ceiling the caller cannot raise). " +
	"DECLARED TEXT DOMAIN: ordinary regular UTF-8 files. Binary (NUL) and non-UTF-8 files are declared non-text exclusions (`skippedNonTextCount`), never silent empties. " +
	"Authorization (the authorized root, live read authority, owner, trust and per-path disclosure boundary) is established by the host, never by the caller; it never follows or discloses symbolic links and never mutates anything. " +
	"REPORT `status` HONESTLY: `complete` means every admitted eligible text file was fully searched and a match was found; `no_matches` means the SAME full exhaustion with ZERO matching lines — a scoped negative over the examined text corpus only, NEVER proof of absence from Git history, other roots, ignored files, unsaved buffers, generated or unsupported content; " +
	"`truncated` (with `truncatedBy`) means an eligible file/directory was NOT fully processed, so an empty `matches` list is NOT an absence; `not_found` is a missing directory; `unsupported_input` is a malformed literal/glob or an out-of-range limit; `refused` covers unavailable authority or an out-of-scope target; `cancelled` means the caller cancelled."

export const READ_WORKSPACE_MATCHES_TOOL_DESCRIPTION =
	"Bounded, READ-ONLY, deterministic three-stage repository read: discover files by path pattern -> exact literal text search RESTRICTED to the discovered candidates -> read bounded inclusive line ranges of SELECTED matches. " +
	"Use this when the workflow needs the matched TEXT, not just matched line previews. " +
	"One logical request: stage 1 `glob` (incumbent workspace-relative pattern); stage 2 `literal` (case-sensitive single-line literal, never a regex); stage 3 `selections` (bounded list of { matchOrdinal, spanBefore?, spanAfter? } where `matchOrdinal` is a typed 0-based index into the ADMITTED match rows and strictly ascending — never a path substitution). " +
	"Returns the admitted candidate paths, the admitted match rows and the ordered range rows (ROOT-relative POSIX path, inclusive one-based startLine/endLine, text lines), all bounded by host ceilings the caller cannot raise. " +
	"REPORT `status` HONESTLY: `complete` means every requested selection was read; `no_matches` means discovery+search completed with zero matching rows; `partial` (with `truncatedBy`) means a host ceiling (candidate/match/selection/span/dispatch/time/output budget or a read error) or bounded partial prerequisite coverage cut the result and it is NOT exhaustive; `refused` covers unavailable authority or an out-of-scope target; `cancelled` means the caller cancelled; `unsupported_input` is a malformed request."

export const INSPECT_GIT_TOOL_DESCRIPTION =
	"Finite, READ-ONLY repository-custody facts for the task-authorized repository. " +
	"Returns HEAD and tree identity, current branch, a porcelain status summary (dirty/staged/unstaged/untracked booleans), a stash COUNT and a worktree COUNT, " +
	"whether the authorized root is the primary worktree, and operation-marker / lock-file PRESENCE. " +
	"Arguments: operationId only — there is NO path and NO Git command/argument input; the operation always inspects the authorized repository root with fixed internal arguments. " +
	"Read-only: it never refreshes the index (GIT_OPTIONAL_LOCKS=0), never mutates the repository, and exposes no stash contents, remote URL, credential or unauthorized worktree path. " +
	"Any fact that cannot be established — or is absent (for example a detached HEAD has no branch) — is reported truthfully; `status` is `partial` with `unavailableFields` when a required fact is unavailable."

/** Error-result helper for `inspect_git` refusals. */
function refusedInspectGit(
	operationId: string,
	reason: "authority_unbound" | "authority_unavailable" | "request_invalid",
): InspectGitResult {
	return {
		operationId,
		status: "refused",
		reason,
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
	}
}

/**
 * ACT-CLINEMM-SDT-05-C1 (C1-F1): bind the INCUMBENT host authority seam to the
 * ONE admitted operation. `revalidateAuthority` re-asks the host about the SAME
 * captured identity (root / task / owner / grant / decision epoch) — it can
 * answer `true` only while that binding is still live, valid and current; it
 * never recaptures or adopts a different authority. A model-supplied
 * `operationId` is correlation only.
 */
function bindSearchAuthority(
	host: RepositoryInspectionHost,
	authority: RepositoryInspectionAuthority,
): ExactContentSearchAuthority {
	return {
		...authority,
		revalidateAuthority: () => {
			try {
				const revision = host.resolveAuthorityRevision()
				if (revision === undefined || revision !== authority.decisionEpoch) return false
				const current = host.resolveAuthority(authority.decisionEpoch)
				if (current === undefined) return false
				if (current.valid !== true) return false
				if (current.authorizedRoot !== authority.authorizedRoot) return false
				if (current.taskId !== authority.taskId) return false
				if (current.ownerId !== authority.ownerId) return false
				if (current.grantEpoch !== authority.grantEpoch) return false
				if (current.decisionEpoch !== authority.decisionEpoch) return false
				return true
			} catch {
				return false
			}
		},
	}
}

/**
 * ACT-CLINEMM-SDT-05-C2 (C2-FB): FINAL PUBLICATION AUTHORITY DECISION, run
 * synchronously AFTER the awaited kernel result and BEFORE finalization/return.
 *
 * It re-asks the incumbent host seam about the SAME captured binding
 * (`bound.revalidateAuthority()` — never a newer grant) and re-checks the C1
 * canonical path perimeter: the authorized root, the resolved selected subtree
 * and every retained row path. `false` (revocation, thrown check, unavailable
 * answer, changed epoch, or a newly denied root/subtree/row path) is a
 * fail-closed REFUSAL — it never silently drops a row to claim `no_matches`.
 * It does no awaited work; the caller returns the finalized result immediately.
 */
function publicationAuthorized(
	bound: ExactContentSearchAuthority,
	request: ExactContentSearchRequest,
	retainedRowPaths: readonly string[],
): boolean {
	// 1) The ORIGINAL binding (same task/owner/root/grant/decision epoch, live +
	//    valid). Authority loss dominates cancellation, truncation and the
	//    candidate status; it never recaptures a newer grant.
	let bindingCurrent = false
	try {
		bindingCurrent = bound.revalidateAuthority() === true
	} catch {
		bindingCurrent = false
	}
	if (!bindingCurrent) return false
	// 2) The C1 canonical path perimeter (authorized root + resolved subtree +
	//    every retained row path).
	let authorizedRoot: string
	try {
		authorizedRoot = fs.realpathSync(bound.authorizedRoot)
	} catch {
		return false
	}
	const normalized = resolveContainedDirectory(authorizedRoot, request.directory)
	if (normalized === undefined) {
		// The kernel refused this request BEFORE traversal (`out_of_scope`): no
		// rows exist to disclose, so the scope refusal is conserved verbatim. If a
		// row somehow exists without a resolvable perimeter, fail closed.
		return retainedRowPaths.length === 0
	}
	return searchDisclosurePermitted(bound, authorizedRoot, normalized.abs, retainedRowPaths)
}

function resolveAuthorityOrRefuse(
	host: RepositoryInspectionHost,
): { ok: true; authority: RepositoryInspectionAuthority } | { ok: false; reason: "authority_unbound" } {
	const decisionEpoch = host.resolveAuthorityRevision()
	if (decisionEpoch === undefined) return { ok: false, reason: "authority_unbound" }
	const snapshot = host.resolveAuthority(decisionEpoch)
	if (snapshot === undefined) return { ok: false, reason: "authority_unbound" }
	return {
		ok: true,
		authority: {
			authorizedRoot: snapshot.authorizedRoot,
			taskId: snapshot.taskId,
			ownerId: snapshot.ownerId,
			grantEpoch: snapshot.grantEpoch,
			decisionEpoch: snapshot.decisionEpoch,
			valid: snapshot.valid,
			resolvePathAuthority: snapshot.resolvePathAuthority,
		},
	}
}

/** The `list_repository_files` tool entry point. */
export function runListRepositoryFilesToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: RepositoryInspectionHost,
	limits: ListRepositoryFilesLimits = DEFAULT_LIST_REPOSITORY_FILES_LIMITS,
): ListRepositoryFilesResult {
	const parsed = ListRepositoryFilesToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return {
			operationId: "",
			status: "unsupported_input",
			reason: "request_invalid",
			directory: ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		}
	}
	const data = parsed.data
	if (context.signal?.aborted) {
		return {
			operationId: data.operationId,
			status: "cancelled",
			reason: "cancelled",
			directory: data.directory ?? ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		}
	}
	const resolved = resolveAuthorityOrRefuse(host)
	if (!resolved.ok) {
		return {
			operationId: data.operationId,
			status: "refused",
			reason: resolved.reason,
			directory: data.directory ?? ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		}
	}
	return runListRepositoryFiles(
		{
			operationId: data.operationId,
			...(data.directory === undefined ? {} : { directory: data.directory }),
			...(data.nameContains === undefined ? {} : { nameContains: data.nameContains }),
			...(data.nameCaseInsensitive === undefined ? {} : { nameCaseInsensitive: data.nameCaseInsensitive }),
			...(data.namePattern === undefined ? {} : { namePattern: data.namePattern }),
			...(data.type === undefined ? {} : { type: data.type }),
			...(data.depth === undefined ? {} : { depth: data.depth }),
			...(data.limit === undefined ? {} : { limit: data.limit }),
		},
		resolved.authority,
		limits,
		() => context.signal?.aborted === true,
	)
}

/** The `glob_workspace_files` tool entry point. */
export async function runGlobWorkspaceFilesToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: RepositoryInspectionHost,
	limits: GlobWorkspaceFilesLimits = DEFAULT_GLOB_WORKSPACE_FILES_LIMITS,
	runtime?: GlobWorkspaceFilesRuntime,
): Promise<GlobWorkspaceFilesResult> {
	// THE SINGLE AUTHORITATIVE FINALIZATION BOUNDARY (ACT-CLINEMM-SDT-01-C2).
	// Every model-visible outcome — schema refusal, pre-abort cancellation,
	// authority refusal and every kernel result — passes through exactly one
	// `finalizeGlobModelResult`, so the host-owned output cap bounds the ACTUAL
	// serialized bytes for ALL outcomes.
	const finalize = (result: GlobWorkspaceFilesResult): GlobWorkspaceFilesResult =>
		finalizeGlobModelResult(result, limits.maxOutputChars)

	// Inadmissible host cap: refuse BEFORE any validation or traversal. No
	// structured response can fit below the absolute-minimal envelope, and the
	// cap is never silently raised.
	if (!Number.isFinite(limits.maxOutputChars) || Math.floor(limits.maxOutputChars) < GLOB_MIN_MODEL_OUTPUT_BYTES) {
		return finalize({
			operationId: "",
			status: "refused",
			reason: "request_invalid",
			glob: "",
			directory: ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			visitedDirectoryCount: 0,
			consideredEntryCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		})
	}

	const parsed = GlobWorkspaceFilesToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return finalize({
			operationId: "",
			status: "unsupported_input",
			reason: "request_invalid",
			glob: "",
			directory: ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			visitedDirectoryCount: 0,
			consideredEntryCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		})
	}
	const data = parsed.data
	const globLabel = data.glob
	if (context.signal?.aborted) {
		return finalize({
			operationId: data.operationId,
			status: "cancelled",
			reason: "cancelled",
			glob: globLabel,
			directory: data.directory ?? ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			visitedDirectoryCount: 0,
			consideredEntryCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		})
	}
	const resolved = resolveAuthorityOrRefuse(host)
	if (!resolved.ok) {
		return finalize({
			operationId: data.operationId,
			status: "refused",
			reason: resolved.reason,
			glob: globLabel,
			directory: data.directory ?? ".",
			entries: [],
			entryCount: 0,
			matchedCount: 0,
			truncated: false,
			visitedDirectoryCount: 0,
			consideredEntryCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		})
	}
	const request: GlobWorkspaceFilesRequest = {
		operationId: data.operationId,
		glob: data.glob,
		...(data.directory === undefined ? {} : { directory: data.directory }),
		...(data.limit === undefined ? {} : { limit: data.limit }),
	}
	return finalize(
		await runGlobWorkspaceFiles(request, resolved.authority, limits, () => context.signal?.aborted === true, runtime),
	)
}

/** The `inspect_git` tool entry point. */
export async function runInspectGitToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: RepositoryInspectionHost,
): Promise<InspectGitResult> {
	const parsed = InspectGitToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return refusedInspectGit("", "request_invalid")
	}
	const request: InspectGitRequest = { operationId: parsed.data.operationId }
	if (context.signal?.aborted) {
		return { ...refusedInspectGit(request.operationId, "authority_unbound"), status: "cancelled", reason: "cancelled" }
	}
	const resolved = resolveAuthorityOrRefuse(host)
	if (!resolved.ok) {
		return refusedInspectGit(request.operationId, resolved.reason)
	}
	return runInspectGit(request, resolved.authority, () => context.signal?.aborted === true)
}

/** Build the model-visible `list_repository_files` tool. */
export function createListRepositoryFilesTool(options: RepositoryInspectionToolOptions): AgentTool {
	const limits = options.limits ?? DEFAULT_LIST_REPOSITORY_FILES_LIMITS
	const tool: AgentTool = createTool({
		name: LIST_REPOSITORY_FILES_TOOL_NAME,
		description: LIST_REPOSITORY_FILES_TOOL_DESCRIPTION,
		inputSchema: LIST_REPOSITORY_FILES_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 5_000,
		execute: async (input: unknown, context: AgentToolContext) =>
			runListRepositoryFilesToolRequest(input, context, options.host, limits),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = ListRepositoryFilesToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${LIST_REPOSITORY_FILES_TOOL_NAME}: invalid arguments`
	}
	return tool
}

/** Build the model-visible `glob_workspace_files` tool (ACT-CLINEMM-SDT-01). */
export function createGlobWorkspaceFilesTool(options: RepositoryInspectionToolOptions): AgentTool {
	const globLimits: GlobWorkspaceFilesLimits = options.globLimits ?? DEFAULT_GLOB_WORKSPACE_FILES_LIMITS
	const tool: AgentTool = createTool({
		name: GLOB_WORKSPACE_FILES_TOOL_NAME,
		description: GLOB_WORKSPACE_FILES_TOOL_DESCRIPTION,
		inputSchema: GLOB_WORKSPACE_FILES_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 5_000,
		execute: async (input: unknown, context: AgentToolContext) =>
			runGlobWorkspaceFilesToolRequest(input, context, options.host, globLimits, options.globRuntime),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = GlobWorkspaceFilesToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${GLOB_WORKSPACE_FILES_TOOL_NAME}: invalid arguments`
	}
	return tool
}

/**
 * ACT-CLINEMM-SDT-05 — strict input contract for `search_workspace_text`.
 *
 * `literal` is the only required field beyond `operationId`. There is NO
 * absolute path, NO root selector, NO authority field and NO limit-raiser: the
 * host owns every bound and resolves the authorized root from its own
 * boundaries.
 */
export const SearchWorkspaceTextToolInputSchema = z
	.object({
		operationId: z.string().min(1).max(DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxOperationIdChars),
		literal: z
			.string()
			.min(1)
			.max(DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxLiteralChars)
			.refine((value) => isValidExactSearchLiteral(value, DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxLiteralChars), {
				message: "literal must be single-line (no NUL/LF/CR)",
			}),
		directory: z.string().optional(),
		glob: z.string().min(1).max(DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxGlobChars).optional(),
		limit: z.number().int().min(1).max(DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxMatches).optional(),
	})
	.strict()

/**
 * ACT-CLINEMM-SDT-03 — strict input contract for the ONE bounded composition
 * operation `read_workspace_matches`.
 *
 * Explicit typed stage fields only (incumbent glob, exact literal, bounded
 * range-selection parameters). There is deliberately NO arbitrary operation
 * list, NO nested composition, NO expression/code field, NO absolute path, NO
 * root selector, NO authority field and NO limit-raiser.
 */
export const ReadWorkspaceMatchesToolInputSchema = z
	.object({
		operationId: z.string().min(1).max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxOperationIdChars),
		glob: z.string().min(1).max(DEFAULT_GLOB_WORKSPACE_FILES_LIMITS.maxGlobChars),
		literal: z
			.string()
			.min(1)
			.max(DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxLiteralChars)
			.refine((value) => isValidExactSearchLiteral(value, DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxLiteralChars), {
				message: "literal must be single-line (no NUL/LF/CR)",
			}),
		directory: z.string().optional(),
		candidateLimit: z.number().int().min(1).max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxCandidates).optional(),
		matchLimit: z.number().int().min(1).max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxMatches).optional(),
		selections: z
			.array(
				z
					.object({
						matchOrdinal: z
							.number()
							.int()
							.min(0)
							.max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxMatches - 1),
						spanBefore: z
							.number()
							.int()
							.min(0)
							.max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxSpanLinesPerRange - 1)
							.optional(),
						spanAfter: z
							.number()
							.int()
							.min(0)
							.max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxSpanLinesPerRange - 1)
							.optional(),
					})
					.strict(),
			)
			.max(DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS.maxSelections),
	})
	.strict()

/** An empty typed refusal envelope for `read_workspace_matches`. */
function refusedReadWorkspaceMatches(
	operationId: string,
	status: CompositionStatus,
	reason: "request_invalid" | "authority_unbound" | "authority_unavailable",
	glob: string,
	literal: string,
	directory: string,
	authorityApplied = false,
): WorkspaceReadCompositionResult {
	return {
		operationId,
		status,
		reason,
		glob,
		literal,
		directory,
		candidates: [],
		candidateCount: 0,
		matches: [],
		matchCount: 0,
		ranges: [],
		rangeCount: 0,
		spanLineCount: 0,
		dispatches: 0,
		truncated: false,
		stageNotes: [],
		authorityApplied,
	}
}

/** The `read_workspace_matches` tool entry point (ACT-CLINEMM-SDT-03). */
export async function runReadWorkspaceMatchesToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: RepositoryInspectionHost,
	limits: WorkspaceReadCompositionLimits = DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS,
	runtime?: WorkspaceReadCompositionRuntime,
): Promise<WorkspaceReadCompositionResult> {
	// THE SINGLE AUTHORITATIVE FINALIZATION BOUNDARY (ACT-CLINEMM-SDT-03): every
	// model-visible outcome — schema refusal, pre-abort cancellation, authority
	// refusal and every kernel result — is bounded by the host-owned output cap
	// on the ACTUAL serialized UTF-8 bytes.
	const finalize = (result: WorkspaceReadCompositionResult): WorkspaceReadCompositionResult =>
		finalizeWorkspaceReadCompositionResult(result, limits.maxOutputChars)

	if (
		!Number.isFinite(limits.maxOutputChars) ||
		Math.floor(limits.maxOutputChars) < WORKSPACE_READ_COMPOSITION_MIN_MODEL_OUTPUT_BYTES
	) {
		return finalize(refusedReadWorkspaceMatches("", "unsupported_input", "request_invalid", "", "", "."))
	}
	const parsed = ReadWorkspaceMatchesToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return finalize(refusedReadWorkspaceMatches("", "unsupported_input", "request_invalid", "", "", "."))
	}
	const data = parsed.data
	const globLabel = data.glob
	const literalLabel = data.literal
	const dirLabel = data.directory?.trim() || "."
	if (context.signal?.aborted) {
		return finalize(
			refusedReadWorkspaceMatches(data.operationId, "cancelled", "request_invalid", globLabel, literalLabel, dirLabel),
		)
	}
	const resolved = resolveAuthorityOrRefuse(host)
	if (!resolved.ok) {
		return finalize({
			...refusedReadWorkspaceMatches(data.operationId, "refused", resolved.reason, globLabel, literalLabel, dirLabel),
		})
	}
	// Retain the SAME bound authority (never re-resolved) across the awaited
	// stages so the final publication boundary re-asks about the ORIGINAL
	// task/owner/root/grant/decision binding, not a newer grant.
	const boundAuthority = bindSearchAuthority(host, resolved.authority)
	const request: WorkspaceReadCompositionRequest = {
		operationId: data.operationId,
		glob: data.glob,
		literal: data.literal,
		...(data.directory === undefined ? {} : { directory: data.directory }),
		...(data.candidateLimit === undefined ? {} : { candidateLimit: data.candidateLimit }),
		...(data.matchLimit === undefined ? {} : { matchLimit: data.matchLimit }),
		selections: data.selections.map((selection) => ({
			matchOrdinal: selection.matchOrdinal,
			...(selection.spanBefore === undefined ? {} : { spanBefore: selection.spanBefore }),
			...(selection.spanAfter === undefined ? {} : { spanAfter: selection.spanAfter }),
		})),
	}
	const candidate = await runWorkspaceReadComposition(
		request,
		boundAuthority,
		limits,
		() => context.signal?.aborted === true,
		runtime,
	)
	// ACT-CLINEMM-SDT-03-C1 (A): FINAL SYNCHRONOUS PUBLICATION AUTHORITY DECISION.
	// Re-consume the INCUMBENT final publication authority mechanism
	// (`publicationAuthorized` -> `searchDisclosurePermitted`) AFTER the awaited
	// composition result and BEFORE finalization/return. It re-asks the SAME
	// captured binding (task/owner/root/grant/decision epoch, never a newer
	// grant) AND the incumbent canonical path perimeter for the authorized
	// root, the resolved requested subtree and EVERY retained candidate, match
	// and range path. Identity equality of the binding is NOT a proof of current
	// per-path authority. A withdrawn per-path decision, a throw or an
	// unavailable answer fails closed: a typed refusal with candidates, matches,
	// ranges and protected metadata suppressed — never `complete`, never a
	// silently dropped row manufacturing `no_matches`. No awaited work occurs
	// between the decision and the returned finalized result (no second
	// publication).
	//
	// The discriminant request carries ONLY the resolved subtree the perimeter
	// needs; the retained path set is the DEDUPLICATED union of every disclosed
	// path in the candidate result.
	const retainedPublicationPaths = Array.from(
		new Set<string>([
			...candidate.candidates,
			...candidate.matches.map((match) => match.path),
			...candidate.ranges.map((range) => range.path),
		]),
	)
	const publicationRequest: ExactContentSearchRequest = {
		operationId: data.operationId,
		literal: data.literal,
		...(data.directory === undefined ? {} : { directory: data.directory }),
	}
	if (
		!publicationAuthorized(boundAuthority, publicationRequest, retainedPublicationPaths) &&
		candidate.status !== "refused" &&
		candidate.status !== "cancelled"
	) {
		return finalize(
			refusedReadWorkspaceMatches(
				data.operationId,
				"refused",
				"authority_unavailable",
				globLabel,
				literalLabel,
				dirLabel,
				true,
			),
		)
	}
	return finalize(candidate)
}

/** Error result helper for `search_workspace_text` refusals. */
function refusedSearchWorkspaceText(
	operationId: string,
	reason: "request_invalid" | "authority_unbound" | "authority_unavailable",
	literal: string,
	directory: string,
): ExactContentSearchResult {
	return {
		operationId,
		status: "refused",
		reason,
		literal,
		directory,
		matches: [],
		matchCount: 0,
		matchedLineCount: 0,
		truncated: false,
		visitedDirectoryCount: 0,
		consideredEntryCount: 0,
		openedFileCount: 0,
		completedFileCount: 0,
		readByteCount: 0,
		skippedNonTextCount: 0,
		filteredProtectedCount: 0,
		skippedLinkCount: 0,
		authorityApplied: false,
	}
}

/** The `search_workspace_text` tool entry point. */
export async function runSearchWorkspaceTextToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: RepositoryInspectionHost,
	limits: ExactContentSearchLimits = DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	runtime?: ExactContentSearchRuntime,
): Promise<ExactContentSearchResult> {
	// THE SINGLE AUTHORITATIVE FINALIZATION BOUNDARY (ACT-CLINEMM-SDT-05). Every
	// model-visible outcome — schema refusal, pre-abort cancellation, authority
	// refusal and every kernel result — passes through exactly one
	// `finalizeExactContentSearchResult`, so the host-owned output cap bounds the
	// ACTUAL serialized bytes for ALL outcomes.
	const finalize = (result: ExactContentSearchResult): ExactContentSearchResult =>
		finalizeExactContentSearchResult(result, limits.maxOutputChars)

	// Inadmissible host cap: refuse BEFORE any validation or traversal.
	if (
		!Number.isFinite(limits.maxOutputChars) ||
		Math.floor(limits.maxOutputChars) < EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES
	) {
		return finalize(refusedSearchWorkspaceText("", "request_invalid", "", "."))
	}

	const parsed = SearchWorkspaceTextToolInputSchema.safeParse(rawInput)
	if (!parsed.success) {
		return finalize(refusedSearchWorkspaceText("", "request_invalid", "", "."))
	}
	const data = parsed.data
	const literalLabel = data.literal
	const dirLabel = data.directory?.trim() || "."
	if (context.signal?.aborted) {
		return finalize({
			...refusedSearchWorkspaceText(data.operationId, "request_invalid", literalLabel, dirLabel),
			status: "cancelled",
			reason: "cancelled",
			...(data.glob === undefined ? {} : { glob: data.glob }),
		})
	}
	const resolved = resolveAuthorityOrRefuse(host)
	if (!resolved.ok) {
		return finalize({
			...refusedSearchWorkspaceText(data.operationId, resolved.reason, literalLabel, dirLabel),
			...(data.glob === undefined ? {} : { glob: data.glob }),
		})
	}
	const request: ExactContentSearchRequest = {
		operationId: data.operationId,
		literal: data.literal,
		...(data.directory === undefined ? {} : { directory: data.directory }),
		...(data.glob === undefined ? {} : { glob: data.glob }),
		...(data.limit === undefined ? {} : { limit: data.limit }),
	}
	// C2-FB: retain the SAME bound authority (never re-resolved) across the
	// awaited kernel call so the final publication boundary re-asks about the
	// original task/owner/root/grant/decision binding, not a newer grant.
	const boundAuthority = bindSearchAuthority(host, resolved.authority)
	const candidate = await runExactContentSearch(
		request,
		boundAuthority,
		limits,
		() => context.signal?.aborted === true,
		runtime,
	)
	// C2-FB: FINAL SYNCHRONOUS PUBLICATION AUTHORITY DECISION. Revalidate the
	// SAME binding and the C1 canonical path perimeter AFTER the awaited kernel
	// result and BEFORE finalization/return (no awaited work between the
	// decision and the returned finalized result). Authority revocation/thrown
	// check/changed epoch or a newly denied root/subtree/retained-row path yields
	// a typed fail-closed refusal with NO retained rows, previews, paths or
	// counts — never a silently shortened `complete`/`no_matches`.
	if (
		!publicationAuthorized(
			boundAuthority,
			request,
			candidate.matches.map((match) => match.path),
		)
	) {
		return finalize({
			...refusedSearchWorkspaceText(data.operationId, "authority_unavailable", literalLabel, dirLabel),
			...(data.glob === undefined ? {} : { glob: data.glob }),
		})
	}
	return finalize(candidate)
}

/** Build the model-visible `search_workspace_text` tool (ACT-CLINEMM-SDT-05). */
export function createSearchWorkspaceTextTool(options: RepositoryInspectionToolOptions): AgentTool {
	const searchLimits: ExactContentSearchLimits = options.searchLimits ?? DEFAULT_EXACT_CONTENT_SEARCH_LIMITS
	const tool: AgentTool = createTool({
		name: SEARCH_WORKSPACE_TEXT_TOOL_NAME,
		description: SEARCH_WORKSPACE_TEXT_TOOL_DESCRIPTION,
		inputSchema: SEARCH_WORKSPACE_TEXT_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 5_000,
		execute: async (input: unknown, context: AgentToolContext) =>
			runSearchWorkspaceTextToolRequest(input, context, options.host, searchLimits, options.searchRuntime),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = SearchWorkspaceTextToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${SEARCH_WORKSPACE_TEXT_TOOL_NAME}: invalid arguments`
	}
	return tool
}

/** Build the model-visible `read_workspace_matches` tool (ACT-CLINEMM-SDT-03). */
export function createReadWorkspaceMatchesTool(options: RepositoryInspectionToolOptions): AgentTool {
	// A partial host override LOWERS the ceiling; absent fields keep the frozen
	// host default, so no caller can leave a bound unset.
	const compositionLimits: WorkspaceReadCompositionLimits = {
		...DEFAULT_WORKSPACE_READ_COMPOSITION_LIMITS,
		...(options.compositionLimits ?? {}),
	}
	const tool: AgentTool = createTool({
		name: READ_WORKSPACE_MATCHES_TOOL_NAME,
		description: READ_WORKSPACE_MATCHES_TOOL_DESCRIPTION,
		inputSchema: READ_WORKSPACE_MATCHES_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 10_000,
		execute: async (input: unknown, context: AgentToolContext) =>
			runReadWorkspaceMatchesToolRequest(input, context, options.host, compositionLimits, options.compositionRuntime),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = ReadWorkspaceMatchesToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${READ_WORKSPACE_MATCHES_TOOL_NAME}: invalid arguments`
	}
	return tool
}

/** Build the model-visible `inspect_git` tool. */
export function createInspectGitTool(options: RepositoryInspectionToolOptions): AgentTool {
	const tool: AgentTool = createTool({
		name: INSPECT_GIT_TOOL_NAME,
		description: INSPECT_GIT_TOOL_DESCRIPTION,
		inputSchema: INSPECT_GIT_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 5_000,
		execute: async (input: unknown, context: AgentToolContext) => runInspectGitToolRequest(input, context, options.host),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = InspectGitToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${INSPECT_GIT_TOOL_NAME}: invalid arguments`
	}
	return tool
}

export const INSPECT_GIT_HISTORY_TOOL_DESCRIPTION =
	"Finite, READ-ONLY, native Git-HISTORY inspection of the task-authorized repository at ONE immutable captured HEAD pin. " +
	"Four related metadata queries under one strict schema: `commit` (immutable commit/tree/ordered-parent identity), " +
	"`history` (deterministic newest-first FIRST-PARENT chain from the pin, bounded rows), `ancestry` (three-valued true/false/unknown between two exact commits), " +
	"`changes` (endpoint-tree changed paths with narrow A/M/D/T status — no patch, no content). " +
	"Operands are ONLY the literal token `HEAD` or a FULL hexadecimal object id of the repository's actual object format; abbreviations, ref names, expressions (`HEAD~1`, `^{}`, `@{…}`), ranges, pathspecs, regexes, shell text and Git flags are refused. " +
	"There is NO Git command, argument array, cwd/root selector, branch/tag, or limit-raiser: the host owns the executable, argv, environment and every bound. " +
	"It never fetches, never refreshes the index, never runs hooks, and never discloses author/committer/email/message/notes/remote URL, branch or worktree names, raw object payload or historical file content. " +
	"REPORT `status` HONESTLY: `complete` means the declared scope was OBSERVED exhausted; `no_changes` is the same full exhaustion of the requested authorized path domain with zero changed paths (protected exclusions are outside scope and never proof of absence); " +
	"`truncated` (with `truncatedBy`) means a limit/output/byte/time/process/record cap, a malformed/missing object, or an incomplete (shallow/partial) graph cut the observation — an empty `rows` list is then NOT an absence; " +
	"for `ancestry`, `unknown` is distinct from `false` (false requires a successful negative query over an established complete graph); " +
	"`refused` covers unavailable authority or an out-of-scope/unadmitted object (coarse, no existence oracle); `not_found` is an unborn/missing HEAD; `unsupported_input` is a malformed operand."

/** Error-result helper for `inspect_git_history` refusals. */
function refusedGitHistory(
	operationId: string,
	reason: "request_invalid" | "authority_unbound" | "authority_unavailable",
): GitHistoryResult {
	return {
		operationId,
		status: "refused",
		reason,
		rows: [],
		rowCount: 0,
		examinedRecordCount: 0,
		invocationCount: 0,
		readByteCount: 0,
		filteredProtectedCount: 0,
		scopeComplete: false,
		authorityApplied: false,
	}
}

/**
 * ACT-CLINEMM-SDT-06 — bind the INCUMBENT host authority seam to the ONE
 * admitted history operation. `revalidateAuthority` re-asks the host about the
 * SAME captured identity (root / task / owner / grant / decision epoch) and can
 * answer `true` only while that binding is still live, valid and current. A
 * model-supplied `operationId` is correlation only.
 */
function bindGitHistoryAuthority(
	host: RepositoryInspectionHost,
	authority: RepositoryInspectionAuthority,
): GitHistoryInspectionAuthority {
	return {
		...authority,
		revalidateAuthority: () => {
			try {
				const revision = host.resolveAuthorityRevision()
				if (revision === undefined || revision !== authority.decisionEpoch) return false
				const current = host.resolveAuthority(authority.decisionEpoch)
				if (current === undefined) return false
				if (current.valid !== true) return false
				if (current.authorizedRoot !== authority.authorizedRoot) return false
				if (current.taskId !== authority.taskId) return false
				if (current.ownerId !== authority.ownerId) return false
				if (current.grantEpoch !== authority.grantEpoch) return false
				if (current.decisionEpoch !== authority.decisionEpoch) return false
				return true
			} catch {
				return false
			}
		},
	}
}

/**
 * ACT-CLINEMM-SDT-06 (F5) — FINAL PUBLICATION AUTHORITY DECISION, run
 * synchronously AFTER the awaited kernel result and BEFORE finalization/return.
 *
 * It re-asks the incumbent host seam about the SAME captured binding and
 * re-checks the canonical path perimeter (authorized root, requested subtree
 * and every retained row path). `false` (revocation, thrown check, unavailable
 * answer, changed epoch, or a newly denied root/subtree/row path) is a
 * fail-closed REFUSAL that suppresses ALL retained rows, identities and counts.
 * It performs no awaited work.
 */
function gitHistoryPublicationAuthorized(
	bound: GitHistoryInspectionAuthority,
	directoryRel: string | undefined,
	retainedRowPaths: readonly string[],
): boolean {
	let bindingCurrent = false
	try {
		bindingCurrent = bound.revalidateAuthority() === true
	} catch {
		bindingCurrent = false
	}
	if (!bindingCurrent) return false
	let authorizedRoot: string
	try {
		authorizedRoot = fs.realpathSync(bound.authorizedRoot)
	} catch {
		return false
	}
	const usable = (abs: string): boolean => {
		try {
			return bound.resolvePathAuthority(abs) === true
		} catch {
			return false
		}
	}
	if (!usable(authorizedRoot)) return false
	if (directoryRel !== undefined && !usable(path.join(authorizedRoot, ...directoryRel.split("/")))) return false
	for (const relPath of retainedRowPaths) {
		if (!usable(path.join(authorizedRoot, ...relPath.split("/")))) return false
	}
	return true
}

/**
 * ACT-CLINEMM-SDT-06-C2 (F2-B) — the OUTER publication gate re-consumes the
 * SAME admitted storage observation the kernel admitted, immediately before
 * finalization/return (no awaited work). A storage identity that is no longer
 * the ORIGINAL storage object at the same canonical pathname, or that is no
 * longer an admitted effective layout, is an authority loss.
 */
function gitHistoryStorageObservationIntact(observation: GitHistoryStorageObservation | undefined): boolean {
	if (observation === undefined) return true
	try {
		return gitStoragePerimeterIntact(observation.rootAbs, observation.maxDirectoryChars, observation.perimeter)
	} catch {
		return false
	}
}

/** Build the mode-specific kernel request from parsed tool input. */
function buildGitHistoryRequest(data: z.infer<typeof InspectGitHistoryToolInputSchema>): GitHistoryRequest {
	if (data.mode === "commit") {
		return {
			operationId: data.operationId,
			mode: "commit",
			...(data.revision === undefined ? {} : { revision: data.revision }),
		}
	}
	if (data.mode === "history") {
		return {
			operationId: data.operationId,
			mode: "history",
			...(data.start === undefined ? {} : { start: data.start }),
			...(data.limit === undefined ? {} : { limit: data.limit }),
		}
	}
	if (data.mode === "ancestry") {
		return {
			operationId: data.operationId,
			mode: "ancestry",
			ancestor: data.ancestor,
			...(data.descendant === undefined ? {} : { descendant: data.descendant }),
		}
	}
	return {
		operationId: data.operationId,
		mode: "changes",
		from: data.from,
		...(data.to === undefined ? {} : { to: data.to }),
		...(data.directory === undefined ? {} : { directory: data.directory }),
		...(data.limit === undefined ? {} : { limit: data.limit }),
	}
}

/** The `inspect_git_history` tool entry point (ACT-CLINEMM-SDT-06). */
export async function runInspectGitHistoryToolRequest(
	rawInput: unknown,
	context: AgentToolContext,
	host: RepositoryInspectionHost,
	limits: GitHistoryLimits = DEFAULT_GIT_HISTORY_LIMITS,
	runtime?: GitHistoryRuntime,
): Promise<GitHistoryResult> {
	// THE SINGLE AUTHORITATIVE FINALIZATION BOUNDARY. Every model-visible
	// outcome — schema refusal, pre-abort cancellation, authority refusal, the
	// kernel result and the post-await publication refusal — passes through
	// exactly one `finalizeGitHistoryResult`, so the host-owned output cap
	// bounds the ACTUAL serialized UTF-8 bytes for ALL outcomes.
	const finalize = (result: GitHistoryResult): GitHistoryResult => finalizeGitHistoryResult(result, limits.maxOutputChars)

	// Inadmissible host cap: refuse BEFORE any validation or native dispatch.
	if (!Number.isFinite(limits.maxOutputChars) || Math.floor(limits.maxOutputChars) < GIT_HISTORY_MIN_MODEL_OUTPUT_BYTES) {
		return finalize(refusedGitHistory("", "request_invalid"))
	}
	const parsed = InspectGitHistoryToolInputSchema.safeParse(rawInput)
	if (!parsed.success) return finalize(refusedGitHistory("", "request_invalid"))
	const data = parsed.data
	if (context.signal?.aborted) {
		return finalize({ ...refusedGitHistory(data.operationId, "request_invalid"), status: "cancelled", reason: "cancelled" })
	}
	const resolved = resolveAuthorityOrRefuse(host)
	if (!resolved.ok) return finalize(refusedGitHistory(data.operationId, resolved.reason))

	const request = buildGitHistoryRequest(data)
	// Retain the SAME bound authority (never re-resolved) across the awaited
	// kernel call so the final publication boundary re-asks about the original
	// task/owner/root/grant/decision binding, not a newer grant.
	const boundAuthority = bindGitHistoryAuthority(host, resolved.authority)
	let admittedStorage: GitHistoryStorageObservation | undefined
	const candidate = await runGitHistoryInspection(
		request,
		boundAuthority,
		limits,
		() => context.signal?.aborted === true,
		runtime,
		(observation) => {
			admittedStorage = observation
		},
	)
	// FINAL SYNCHRONOUS PUBLICATION AUTHORITY DECISION. Revalidate the SAME
	// binding and the canonical path perimeter AFTER the awaited kernel result
	// and BEFORE finalization/return (no awaited work between decision and
	// returned result). Authority loss suppresses EVERY retained row, identity
	// and count — never a silently shortened complete/no_changes.
	const retainedPaths: string[] = candidate.rows
		.filter((row): row is GitHistoryRow & { kind: "change" } => row.kind === "change")
		.map((row) => row.path)
	if (
		!gitHistoryPublicationAuthorized(boundAuthority, candidate.directory, retainedPaths) ||
		!gitHistoryStorageObservationIntact(admittedStorage)
	) {
		return finalize({
			operationId: data.operationId,
			mode: candidate.mode,
			status: "refused",
			reason: "authority_unavailable",
			rows: [],
			rowCount: 0,
			examinedRecordCount: 0,
			invocationCount: 0,
			readByteCount: 0,
			filteredProtectedCount: 0,
			scopeComplete: false,
			authorityApplied: false,
		})
	}
	return finalize(candidate)
}

/** Build the model-visible `inspect_git_history` tool (ACT-CLINEMM-SDT-06). */
export function createInspectGitHistoryTool(options: RepositoryInspectionToolOptions): AgentTool {
	const historyLimits: GitHistoryLimits = options.gitHistoryLimits ?? DEFAULT_GIT_HISTORY_LIMITS
	const tool: AgentTool = createTool({
		name: INSPECT_GIT_HISTORY_TOOL_NAME,
		description: INSPECT_GIT_HISTORY_TOOL_DESCRIPTION,
		inputSchema: INSPECT_GIT_HISTORY_INPUT_JSON_SCHEMA,
		retryable: false,
		maxRetries: 0,
		timeoutMs: 6_000,
		execute: async (input: unknown, context: AgentToolContext) =>
			runInspectGitHistoryToolRequest(input, context, options.host, historyLimits, options.gitHistoryRuntime),
	})
	tool.validateInput = (input: unknown) => {
		const parsed = InspectGitHistoryToolInputSchema.safeParse(input)
		return parsed.success ? undefined : `Invalid input for tool ${INSPECT_GIT_HISTORY_TOOL_NAME}: invalid arguments`
	}
	return tool
}
