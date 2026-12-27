/**
 * Types for Default Tools
 *
 * Type definitions for executors, configuration, and results.
 */

import type {
	AgentToolContext,
	ImageContent,
	ITelemetryService,
	TextContent,
} from "@cline/shared";
import type { SkillInvocationMode } from "../config/skill-invocation-mode";
import type {
	ApplyPatchInput,
	EditFileInput,
	ReadFileRequest,
	StructuredCommandInput,
} from "./schemas";

// =============================================================================
// Tool Result Types
// =============================================================================

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 — CORRECTION-01 (C1).
 *
 * THE VERIFIED WORKSPACE-CHANGE FACT.
 *
 * A mutation tool that WRITES to the workspace can report, from the write it
 * actually performed, whether the WORKSPACE ADVANCED.
 *
 * WHY THIS IS NOT A CONTENT-EQUALITY FACT
 * ---------------------------------------
 * The predecessor conflated "the bytes are the same" with "the workspace is
 * the same". A workspace mutation advances the workspace when the
 * destination's EXISTENCE or PATH transitioned, even when the bytes are
 * identical:
 *
 *   - creating an EMPTY file (the destination came into existence),
 *   - deleting an EMPTY file (the destination ceased to exist),
 *   - renaming/moving a file (the destination's path transitioned).
 *
 * None of those is observable from content equality alone, so a
 * content-only fact necessarily mis-classified them as non-advancing.
 *
 * THE THREE OUTCOMES
 * ------------------
 * The fact distinguishes exactly three outcomes:
 *
 *   - `changed`   — the writer VERIFIED that the workspace advanced.
 *   - `unchanged` — the writer VERIFIED that the workspace did NOT advance.
 *   - `not established` — the writer did not establish either. The fact is
 *     then ABSENT, and absence is never read as "unchanged".
 *
 * THE FACTS ARE DATA-SHAPE FACTS
 * -------------------------------
 * `contentVersionPre` and `contentVersionPost` are the content versions the
 * writer measured BEFORE and AFTER the write. They are opaque identifiers,
 * never file content, never a path, never prose.
 *
 * `workspaceChanged` is the writer's OWN VERIFIED conclusion about the
 * workspace, derived from the destination's existence/path transition AND the
 * content comparison — never from the content comparison alone.
 */
export interface ToolMutationFact {
	/** The content version measured BEFORE the write, when it was measured. */
	readonly contentVersionPre?: string;
	/** The content version measured AFTER the write, when it was measured. */
	readonly contentVersionPost?: string;
	/**
	 * Whether the write VERIFIEDLY ADVANCED THE WORKSPACE.
	 *
	 * `true` when the destination's existence or path transitioned, OR when
	 * both content versions were measured and they DIFFER.
	 *
	 * `false` only when the writer VERIFIED that the workspace did not
	 * advance. A writer that did not establish the outcome reports NO fact
	 * at all, so "not established" is never confused with "unchanged".
	 */
	readonly workspaceChanged: boolean;
	/**
	 * Whether the destination's EXISTENCE or PATH transitioned.
	 *
	 * `true` for a creation (including an EMPTY file), a deletion (including
	 * an EMPTY file), and a rename/move — regardless of content equality.
	 *
	 * `false` for an in-place write to an existing path.
	 */
	readonly destinationTransitioned?: boolean;
}

/**
 * Result from a single tool operation
 */
export interface ToolOperationResult {
	/** The query/input that was executed */
	query: string;
	/** The result content (if successful) */
	result: unknown;
	/** Error message (if failed) */
	error?: string;
	/** Whether the operation succeeded */
	success: boolean;
	/** Duration in MS */
	duration?: number;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
	 *
	 * The VERIFIED mutation fact, when the operation was a workspace write
	 * that measured the destination's content before and after the write.
	 *
	 * It is ABSENT for every operation that did not write to the workspace,
	 * and for every write whose measurement was skipped. Its absence means
	 * "not established" — never "unchanged".
	 */
	mutation?: ToolMutationFact;
	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
	 *
	 * The VERIFIED observation-advance fact, when the operation was a
	 * read-only inspection that measured the identity of the observation it
	 * actually produced.
	 *
	 * It is ABSENT for every operation that did not measure an observation,
	 * and for every measurement that was skipped. Its absence means "not
	 * established" - never "unchanged".
	 */
	observation?: ToolObservationFact;
	/**
	 * ACT-CLINEMM-HAA-03-03.
	 *
	 * The SOURCE-REVISION ASSERTION the read tool established from a COMPLETE,
	 * ordinary observation of one regular text file.
	 *
	 * It is an opaque, versioned assertion that binds the resolved source
	 * subject and the exact raw bytes the returned text was decoded from. It is
	 * NOT a credential, NOT an approval, NOT proof of model attention, and NOT
	 * a concurrency guarantee.
	 *
	 * It is ATTACHED only when the observation was qualified: a partial,
	 * truncated, capped, cached (`cline://`), image or otherwise unqualified
	 * observation produces NO assertion. Its absence means "not established" —
	 * never "unchanged".
	 */
	sourceRevision?: string;
}

/**
 * ACT-CLINEMM-HAA-03-03.
 *
 * THE SOURCE-REVISION FACT.
 *
 * The assertion a read executor established from the observation it actually
 * produced. It travels on an ADDITIVE tool-context channel so the read
 * executor owns the assertion and the tool envelope owns the result.
 */
export interface ToolSourceRevisionFact {
	/** The opaque, versioned source-revision assertion. */
	readonly sourceRevision: string;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE VERIFIED OBSERVATION-ADVANCE FACT.
 *
 * An INSPECTION tool that actually performed a read or a search can report,
 * from the observation it actually produced, an OPAQUE IDENTITY of what it
 * returned.
 *
 * WHY THIS EXISTS
 * ---------------
 * The runtime's round classification has no verdict for "an inspection that
 * ADVANCED the objective". `inspected` is the fallback for "the round had
 * tool calls but produced no successful edit, no successful execution, no
 * failure and no wait", so a reconnaissance round that established a NEW
 * production boundary was charged to the stagnation streak exactly like a
 * round that re-read the same content. The recovery episode allowance was
 * then spent on the reconnaissance and the run was terminated with
 * `execution_stagnation_recovery_exhausted` while it was still gathering
 * evidence.
 *
 * WHAT THE FACT IS
 * ----------------
 * `observationId` is an OPAQUE DIGEST of the observation the tool actually
 * produced. It is NEVER the observation itself: not the file content, not the
 * search result text, not a path, not prose. Two rounds that returned the
 * SAME observation carry the SAME digest; two rounds that returned DIFFERENT
 * observations carry DIFFERENT digests.
 *
 * THE TRUST BOUNDARY
 * ------------------
 * The fact is CONTROL-PLANE EVIDENCE. Only the production read/search tools'
 * own envelope may assert it, because only they own the observation they
 * actually produced. An UNTRUSTED producer leaves the fact NOT ESTABLISHED,
 * so the incumbent fallback applies unchanged.
 *
 * ABSENCE IS "NOT ESTABLISHED"
 * ----------------------------
 * The fact is ABSENT for every tool that did not measure an observation, and
 * for every measurement that was skipped. Its absence means "not established"
 * - never "unchanged" and never "unchanged, therefore unproductive".
 */
export interface ToolObservationFact {
	/**
	 * The OPAQUE identity of the observation the tool actually produced.
	 *
	 * It is a digest, never the observation content.
	 */
	readonly observationId: string;
}

export type FileReadResultContent = string | Array<TextContent | ImageContent>;

// =============================================================================
// Executor Interfaces
// =============================================================================

/**
 * Executor for reading files
 *
 * @param request - File path and optional inclusive line range to read
 * @param context - Tool execution context
 * @returns The file content as a string
 */
export type FileReadExecutor = (
	request: ReadFileRequest,
	context: AgentToolContext,
) => Promise<FileReadResultContent>;

/**
 * Executor for searching the codebase
 *
 * @param query - Regex pattern to search for
 * @param cwd - Current working directory for the search
 * @param context - Tool execution context
 * @returns Search results as a formatted string
 */
export type SearchExecutor = (
	query: string,
	cwd: string,
	context: AgentToolContext,
) => Promise<string>;

/**
 * Executor for running shell commands
 *
 * @param command - Shell command to execute
 * @param cwd - Current working directory for execution
 * @param context - Tool execution context
 * @returns Command output (stdout)
 */
export type ShellExecutor = (
	command: string | StructuredCommandInput,
	cwd: string,
	context: AgentToolContext,
) => Promise<string>;

/**
 * Executor for fetching web content
 *
 * @param url - URL to fetch
 * @param prompt - Analysis prompt for the content
 * @param context - Tool execution context
 * @returns Analyzed/extracted content
 */
export type WebFetchExecutor = (
	url: string,
	prompt: string,
	context: AgentToolContext,
) => Promise<string>;

/**
 * Executor for editing files
 *
 * @param input - Editor command input
 * @param cwd - Current working directory for filesystem operations
 * @param context - Tool execution context
 * @returns A formatted operation result string
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the executor's
 * STRING contract is UNCHANGED. Its direct callers — the diff-edit
 * coordinator and the incumbent executor suites — depend on it.
 *
 * The VERIFIED mutation fact travels on an ADDITIVE, SEPARATE channel: the
 * executor REPORTS the fact through {@link EditorExecutorOptions}'s
 * `onMutation` callback, and the tool envelope carries it to the progress
 * classifier. A host executor that does not report the fact is still valid:
 * the fact's ABSENCE means "not established", never "unchanged".
 */
export type EditorExecutor = (
	input: EditFileInput,
	cwd: string,
	context: AgentToolContext,
) => Promise<string>;

/**
 * Executor for apply_patch operations
 *
 * @param input - apply_patch command payload
 * @param cwd - Current working directory for filesystem operations
 * @param context - Tool execution context
 * @returns A formatted operation result string
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02: the executor's
 * STRING contract is UNCHANGED. The VERIFIED mutation fact travels on the
 * ADDITIVE `onMutation` channel, exactly as for the editor executor.
 */
export type ApplyPatchExecutor = (
	input: ApplyPatchInput,
	cwd: string,
	context: AgentToolContext,
) => Promise<string>;

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
 *
 * THE ADDITIVE MUTATION-FACT CHANNEL.
 *
 * A mutation executor REPORTS the verified fact it established to the tool
 * envelope through this callback. The callback is ADDITIVE: it never changes
 * what the executor returns, and an executor that does not call it simply
 * reports no fact.
 */
export type MutationFactReporter = (mutation: ToolMutationFact) => void;

/**
 * Executor for invoking configured skills
 *
 * @param skill - Skill name to invoke
 * @param args - Optional arguments for the skill
 * @param context - Tool execution context
 * @returns Skill loading/invocation result
 */
export type SkillsExecutor = (
	skill: string,
	args: string | undefined,
	context: AgentToolContext,
) => Promise<string>;

/**
 * Executor for asking a single follow-up question with selectable options
 *
 * @param question - Single clarifying question for the user
 * @param options - 2-5 selectable answer options
 * @param context - Tool execution context
 * @returns The user's answer, as text or as text and image blocks when the
 * user attached images or files to it
 */
export type AskQuestionExecutor = (
	question: string,
	options: string[],
	context: AgentToolContext,
) => Promise<string | Array<TextContent | ImageContent>>;

/**
 * Skill metadata exposed by SkillsExecutor for clients/UI
 */
export interface SkillsExecutorSkillMetadata {
	/** Normalized skill id (usually lowercased name) */
	id: string;
	/** Display name for the skill */
	name: string;
	/** Optional short description */
	description?: string;
	/** True when configured but intentionally disabled */
	disabled: boolean;
	/**
	 * ACT-CLINEMM-MPS-02: normalized portable invocation mode. Absent means
	 * `ordinary`; `user-only` records are withheld from the model-facing
	 * metadata projection by the executor that produces it.
	 */
	invocationMode?: SkillInvocationMode;
}

/**
 * A callable executor that can also expose configured skill metadata.
 */
export interface SkillsExecutorWithMetadata {
	(
		skill: string,
		args: string | undefined,
		context: AgentToolContext,
	): Promise<string>;
	/**
	 * The MODEL-facing discovery projection. Excludes every record that is not
	 * model-admissible (a `user-only` record is withheld), so it is the ONLY
	 * catalogue/suggestion source. Never an internal resolution input.
	 */
	configuredSkills?: SkillsExecutorSkillMetadata[];
	/**
	 * ACT-CLINEMM-MPS-02-C1: the INTERNAL resolution candidate view.
	 *
	 * It is the complete configured set — including records the model-facing
	 * `configuredSkills` projection withholds (a `user-only` identity) — and
	 * exists ONLY so a COMPOSING executor can resolve the canonical identity
	 * and ambiguity over the full candidate set BEFORE admission is evaluated.
	 * A denied exact identity therefore stays resolvable and terminal instead
	 * of disappearing before precedence.
	 *
	 * It is never a catalogue, never a suggestion list, never rendered into a
	 * tool description and never a body: only `configuredSkills` feeds
	 * `formatSkillsCatalogue`.
	 */
	resolutionSkills?: SkillsExecutorSkillMetadata[];
}

/**
 * Executor for verifying a user's response to a question
 *
 * @param summary - Summary of the solution ans steps taken
 * @param verified - Boolean indicating if the solution has been verified
 * @param context - Tool execution context
 * @returns Executor-specific result payload
 */
export type VerifySubmitExecutor = (
	summary: string,
	verified: boolean,
	context: AgentToolContext,
) => Promise<string>;

/**
 * Collection of all tool executors
 */
export interface ToolExecutors {
	/** File reading implementation */
	readFile?: FileReadExecutor;
	/** Codebase search implementation */
	search?: SearchExecutor;
	/** Shell command execution implementation */
	bash?: ShellExecutor;
	/** Web content fetching implementation */
	webFetch?: WebFetchExecutor;
	/** Filesystem editor implementation */
	editor?: EditorExecutor;
	/** Apply patch implementation */
	applyPatch?: ApplyPatchExecutor;
	/** Skill invocation implementation */
	skills?: SkillsExecutorWithMetadata;
	/** Follow-up question implementation */
	askQuestion?: AskQuestionExecutor;
	/** Final submission implementation */
	submit?: VerifySubmitExecutor;
}

// =============================================================================
// Tool Configuration
// =============================================================================

/**
 * Names of available default tools
 */
export type DefaultToolName =
	| "read_files"
	| "search_codebase"
	| "run_commands"
	| "fetch_web_content"
	| "apply_patch"
	| "editor"
	| "skills"
	| "ask_question"
	| "submit_and_exit";

/**
 * Configuration for enabling/disabling default tools
 */
export interface DefaultToolsConfig {
	/**
	 * Host telemetry service, injected at tool construction time. Tools that
	 * emit operational telemetry (e.g. run_commands timeouts) close over this
	 * service. It is a live host object and must never travel on the per-call
	 * AgentToolContext, which crosses process boundaries over JSON IPC.
	 */
	telemetry?: ITelemetryService;

	/**
	 * Enable the read_files tool
	 * @default true
	 */
	enableReadFiles?: boolean;

	/**
	 * Enable the search_codebase tool
	 * @default true
	 */
	enableSearch?: boolean;

	/**
	 * Enable the run_commands tool
	 * @default true
	 */
	enableBash?: boolean;

	/**
	 * Enable the fetch_web_content tool
	 * @default true
	 */
	enableWebFetch?: boolean;

	/**
	 * Enable the apply_patch tool
	 * @default true
	 */
	enableApplyPatch?: boolean;

	/**
	 * Enable the editor tool
	 * @default true
	 */
	enableEditor?: boolean;

	/**
	 * Enable the skills tool
	 * @default true
	 */
	enableSkills?: boolean;

	/**
	 * Enable the ask_followup_question tool
	 * @default true
	 */
	enableAskQuestion?: boolean;

	/**
	 * Enable the submit_and_exit tool
	 * @default false
	 */
	enableSubmitAndExit?: boolean;

	/**
	 * Current working directory for tools that need it
	 */
	cwd?: string;

	/**
	 * Shell executable (name or full path) the run_commands executor will use.
	 * The tool description tells the model which shell syntax to write, so this
	 * must match the shell configured on the executor.
	 * @default getDefaultShell(process.platform) — "/bin/bash" on Unix, "powershell" on Windows
	 */
	shell?: string;

	/**
	 * Timeout for file read operations in milliseconds
	 * @default 10000
	 */
	fileReadTimeoutMs?: number;

	/**
	 * Timeout for bash command execution in milliseconds
	 * @default 30000
	 */
	bashTimeoutMs?: number;

	/**
	 * Timeout for web fetch operations in milliseconds
	 * @default 30000
	 */
	webFetchTimeoutMs?: number;

	/**
	 * Timeout for search operations in milliseconds
	 * @default 30000
	 */
	searchTimeoutMs?: number;

	/**
	 * Timeout for apply_patch operations in milliseconds
	 * @default 30000
	 */
	applyPatchTimeoutMs?: number;

	/**
	 * Timeout for editor operations in milliseconds
	 * @default 30000
	 */
	editorTimeoutMs?: number;

	/**
	 * Timeout for skills operations in milliseconds
	 * @default 15000
	 */
	skillsTimeoutMs?: number;

	/**
	 * Timeout for submit_and_exit operations in milliseconds
	 * @default 15000
	 */
	submitTimeoutMs?: number;
}

/**
 * Options for creating default tools
 */
export interface CreateDefaultToolsOptions extends DefaultToolsConfig {
	/**
	 * Executor implementations for the tools
	 * Only tools with provided executors will be available
	 */
	executors: ToolExecutors;
}
