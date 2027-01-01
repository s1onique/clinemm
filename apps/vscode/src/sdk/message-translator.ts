// Replaces classic message streaming from src/core/task/index.ts (see origin/main)
//
// Translates SDK session events into ClineMessage[] for webview consumption.
// The webview expects ClineMessage objects with ask/say types; this module
// maps SDK CoreSessionEvent and AgentEvent types to that format.
//
// Key mappings:
// - SDK "chunk" event (agent stream) → ClineMessage say="text" with partial=true
// - SDK "agent_event" content_start (text) → ClineMessage say="text" with partial=true
// - SDK "agent_event" content_start (reasoning) → ClineMessage say="reasoning" with partial=true
// - SDK "agent_event" content_start (tool) → ClineMessage say="tool" with partial=true
//   IMPORTANT: The webview's ChatRow.tsx parses message.text as JSON when
//   say==="tool", expecting ClineSayTool format: {tool, path, content, ...}.
//   We must convert SDK tool names (read_files, editor, run_commands, etc.)
//   and their inputs to this format.
// - SDK "agent_event" content_start (tool: MCP) → ClineMessage say="use_mcp_server" with partial=true
//   MCP tools use serverName__toolName naming convention. The webview renders
//   MCP tool calls via say/ask="use_mcp_server" with ClineAskUseMcpServer JSON.
// - SDK "agent_event" content_end (tool: MCP) → say="use_mcp_server" + say="mcp_server_response"
// - SDK "agent_event" content_end → ClineMessage with partial=false
// - SDK "agent_event" content_start (tool: attempt_completion) → ClineMessage say="completion_result"
// - SDK "agent_event" content_end (tool: attempt_completion) → ClineMessage say="completion_result" (final)
// - SDK "agent_event" done (reason "completed", turn ended on text) → retags that final
//   say="text" row in place to say="completion_result" (act) / say="plan_completion_result" (plan)
// - SDK "agent_event" error → ClineMessage say="error"
// - SDK "agent_event" usage → ClineMessage say="api_req_started" with ClineApiReqInfo JSON
// - SDK "ended" event → finalizes the session

import type { CoreSessionEvent } from "@cline/core"
import {
	isUserRunMessage,
	PATCH_MARKERS,
	projectSessionMessagesForDisplay,
	readCompletionProvenance,
	readCompletionProvenanceHistory,
	resolveMessageDisplayRole,
	truncateCommandOutput,
} from "@cline/core"
import type { MessageWithMetadata as SdkMessage } from "@cline/llms"
import { type AgentEvent, formatDisplayUserInput, type ProviderErrorClass } from "@cline/shared"
import { COMMAND_OUTPUT_STRING } from "@shared/combineCommandSequences"
import type {
	ClineApiReqInfo,
	ClineAskUseMcpServer,
	ClineAskUseSubagents,
	ClineCompactionInfo,
	ClineMessage,
	ClineSay,
	ClineSaySubagentStatus,
	ClineSayTool,
	ClineSubagentUsageInfo,
	SubagentStatusItem,
} from "@shared/ExtensionMessage"
import { Logger } from "@shared/services/Logger"
import * as path from "path"
import { isClineManagedProvider } from "@/shared/utils/cline"
import { arePathsEqual, getDesktopDir } from "@/utils/path"
import {
	CLINE_FREE_PROMOTION_ENDED_ERROR_CODE,
	isClineFreePromotionEndedMessage,
	MODEL_NOT_FOUND_GUIDANCE,
} from "../services/error/ClineError"
// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the retained
// usage evidence seam that the ordinary incident export reads back.
import { recordRetainedCacheUsage } from "./cache-usage-evidence-source"
import { MessageIdMinter } from "./message-id-minter"
import { describeCredentialRejectedError, describeMissingCredentialError } from "./provider-credential-error"
import { extractPersistedHookContextChips, isSyntheticSdkUserMessage, isSyntheticUserPrompt } from "./sdk-user-message-mapping"
import { isDeniedToolApprovalMistake, isKnownToolApprovalDenial } from "./tool-approval-denial"

// ---------------------------------------------------------------------------
// Translation result
// ---------------------------------------------------------------------------

/**
 * Result of translating a single SDK event into ClineMessages.
 * May produce zero or more messages.
 */
export interface TranslationResult {
	/** Messages produced by this event */
	messages: ClineMessage[]
	/** Whether the session has ended */
	sessionEnded: boolean
	/** Whether the agent turn is complete */
	turnComplete: boolean
	/** Whether a tool call ended with an error (content_end with event.error) */
	toolError?: boolean
	/** Whether a tool call ended successfully (content_end without error) */
	toolSuccess?: boolean
	/** Usage info if available */
	usage?: {
		tokensIn: number
		tokensOut: number
		cacheWrites?: number
		cacheReads?: number
		totalCost?: number
		/**
		 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
		 * provider's INCLUSIVE total input, preserved BEFORE the legacy
		 * disjoint-bucket translation.
		 *
		 * The legacy `tokensIn` bucket is DISJOINT (it excludes the cache
		 * reads and the cache writes), so the inclusive total cannot be
		 * reconstructed from it. Carrying the provider's own total is what
		 * lets a consumer compute the cache-read SHARE against the real
		 * denominator instead of against a bucket sum.
		 */
		totalInputTokens?: number
	}
}

type NormalizedUsage = NonNullable<TranslationResult["usage"]>

/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the ABSENCE of a
 * provider cache counter is UNKNOWN, never zero.
 *
 * The incumbent normalization collapsed an unreported cache counter to `0`,
 * which silently converts "the provider did not report cache reads" into "the
 * provider reported zero cache reads". That collapse is what makes an
 * unavailable accounting indistinguishable from a genuinely measured zero, and
 * it lets a derived total absorb an unknown bucket as zero.
 *
 * The cache counters are therefore carried as OPTIONAL throughout: an absent
 * counter stays absent, and only a provider that actually reported the counter
 * establishes a value (including a genuine zero).
 *
 * The INCLUSIVE input total is preserved as the provider reported it. The
 * uncached remainder is derived ONLY when the cache counters are known,
 * because `input - reads - writes` is only meaningful when every bucket is
 * known.
 */
function normalizeUsageEvent(usageEvent: {
	inputTokens?: number
	outputTokens?: number
	cacheReadTokens?: number
	cacheWriteTokens?: number
	cost?: number
	totalCost?: number
}): NormalizedUsage {
	const inputTokens = usageEvent.inputTokens ?? 0
	const cacheReads = usageEvent.cacheReadTokens
	const cacheWrites = usageEvent.cacheWriteTokens

	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	// INCLUSIVE TOTAL IS PRESERVED BEFORE THE LEGACY DISJOINT TRANSLATION.
	//
	// The SDK provider usage reports `inputTokens` as the FULL request size,
	// with the cache reads and the cache writes ALREADY INCLUDED. The legacy
	// `tokensIn` bucket is DISJOINT, so the inclusive total is NOT
	// reconstructible from it: with the cache-write counter absent, the
	// remainder `total - reads - writes` is unknown, and publishing
	// `tokensIn: 0` in its place FABRICATED a zero uncached bucket that
	// downstream consumers then read as cache evidence.
	//
	// The provider's own total is therefore carried through unchanged. A
	// consumer that needs the uncached remainder derives it under the
	// provider contract — never by assuming an unknown bucket is zero.
	const totalInputTokens = usageEvent.inputTokens

	// The derivation is only valid when BOTH cache counters are known: with an
	// unknown counter the remainder is NOT established, so it stays undefined
	// rather than absorbing the unknown bucket as zero.
	const uncachedInputTokens =
		cacheReads !== undefined && cacheWrites !== undefined ? Math.max(0, inputTokens - cacheReads - cacheWrites) : undefined

	return {
		tokensIn: uncachedInputTokens ?? 0,
		tokensOut: usageEvent.outputTokens ?? 0,
		cacheWrites,
		cacheReads,
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
		// ABSENT PROVIDER COST STAYS ABSENT.
		//
		// The legacy fallback `?? 0` turned "the provider reported no cost"
		// into "the provider reported a cost of zero". Downstream, the cache
		// evidence read that zero as a PROVIDER-REPORTED cost, so an absent
		// cost was published as a measured zero — a fabricated cost figure.
		//
		// The cost is therefore OPTIONAL: it is absent when the provider
		// stated no cost, and it is present — including a genuine zero —
		// only when the provider actually reported one.
		totalCost: usageEvent.cost ?? usageEvent.totalCost,
		totalInputTokens,
	}
}

// ---------------------------------------------------------------------------
// Authoritative identity
// ---------------------------------------------------------------------------

/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): reads the
 * session identity carried by an ENCLOSING session event.
 *
 * The identity is read from the event's OWN payload — the event IS the
 * observation, so its own session identity is the strongest evidence
 * available at this seam. An event that carries no usable identity yields
 * `undefined`, never a synthesized value.
 *
 * The parameter is the enclosing `CoreSessionEvent`, not the inner agent
 * event: the inner agent event carries the usage counters, while the
 * enclosing event carries the session identity.
 */
function readSessionEventId(event: CoreSessionEvent): string | undefined {
	const payload = (event as { payload?: { sessionId?: unknown } }).payload
	const sessionId = payload?.sessionId
	if (typeof sessionId !== "string") {
		return undefined
	}
	const trimmed = sessionId.trim()
	// The sentinel the incumbent uses for an unobserved identity is NOT an
	// identity: it must fail closed rather than join by equality.
	if (trimmed === "" || trimmed === "UNOBSERVED") {
		return undefined
	}
	return trimmed
}

/**
 * ACT-CLINEMM-OPD-03-C3 — STRICT STRUCTURAL DECODE of the runtime's committed
 * applied-stop operational fact carried on the terminal event.
 *
 * The decoder is deliberately strict and CLOSED:
 *   - the schema version must be the known `1`;
 *   - `runId` must be a non-empty string;
 *   - `terminalStatus` must be one of the closed status vocabulary;
 *   - `applicationOutcome` must be `applied` or `not_applied`;
 *   - the optional tokens are admitted only when they are non-empty strings.
 *
 * A malformed record is DISCARDED (returns `undefined`) rather than coerced:
 * a consumer that cannot establish the applied stop from the runtime's own
 * facts must fail closed, never infer one.
 */
function readAppliedStopRecord(value: unknown): import("@cline/shared").AgentAppliedStopRecord | undefined {
	if (value === null || typeof value !== "object" || Array.isArray(value)) {
		return undefined
	}
	const record = value as Record<string, unknown>
	if (record.schemaVersion !== 1) {
		return undefined
	}
	const runId = record.runId
	const terminalStatus = record.terminalStatus
	const applicationOutcome = record.applicationOutcome
	if (typeof runId !== "string" || runId.length === 0) {
		return undefined
	}
	if (terminalStatus !== "completed" && terminalStatus !== "aborted" && terminalStatus !== "failed") {
		return undefined
	}
	if (applicationOutcome !== "applied" && applicationOutcome !== "not_applied") {
		return undefined
	}
	const optionalToken = (raw: unknown): string | undefined => (typeof raw === "string" && raw.length > 0 ? raw : undefined)
	const abortOrigin = optionalToken(record.abortOrigin)
	const stopAuthority = optionalToken(record.stopAuthority)
	const stopReason = optionalToken(record.stopReason)
	return {
		schemaVersion: 1,
		runId,
		terminalStatus,
		applicationOutcome,
		...(abortOrigin !== undefined ? { abortOrigin } : {}),
		...(stopAuthority !== undefined ? { stopAuthority } : {}),
		...(stopReason !== undefined ? { stopReason } : {}),
	}
}

// ---------------------------------------------------------------------------
// State tracking for partial messages
// ---------------------------------------------------------------------------

/**
 * Tracks the state of streaming content to properly handle
 * partial message updates.
 */
export class MessageTranslatorState {
	/** Current streaming text message timestamp (used for dedup) */
	private streamingTextTs: number | undefined
	/**
	 * The streaming text so far — the single running total.
	 *
	 * Two upstream/fork shapes feed this and they are reconciled here:
	 *  - upstream's `(chunk, accumulated)`: the SDK reports the running total
	 *    in `accumulated` for local sessions, and forwards only the chunk for
	 *    Hub-hosted (cloud) sessions, so the total is rebuilt locally.
	 *  - the fork's `(textDelta)`: the caller seeds the running total with the
	 *    absolute accumulated text (the "stranded partial" fallback copy).
	 *
	 * A single field serves both: `accumulated` wins when the source reports
	 * it, otherwise the chunk is appended locally.
	 */
	private streamingText = ""
	/** Current streaming reasoning message timestamp */
	private streamingReasoningTs: number | undefined
	/** Accumulated streaming reasoning text (SDK reasoning events are deltas) */
	private streamingReasoningText = ""
	/** Current streaming tool message timestamp */
	private streamingToolTs: number | undefined
	/** Stored tool input from content_start — used at content_end which doesn't carry input */
	private streamingToolInput: unknown | undefined
	/** Stored tool name from content_start — used at content_end for consistency */
	private streamingToolName: string | undefined
	/** ts of the last finalized (non-partial, non-empty) text message of the current turn */
	private turnFinalTextTs: number | undefined
	/** Text of the message tracked by turnFinalTextTs */
	private turnFinalText = ""

	/** Remember the most recent finalized text as the candidate turn-final response. */
	recordTurnFinalText(ts: number, text: string): void {
		this.turnFinalTextTs = ts
		this.turnFinalText = text
	}

	/** Forget the candidate turn-final text (tool activity means the turn didn't end on it). */
	clearTurnFinalText(): void {
		this.turnFinalTextTs = undefined
		this.turnFinalText = ""
	}

	/** Take (and clear) the candidate turn-final text, if any. */
	takeTurnFinalText(): { ts: number; text: string } | undefined {
		if (this.turnFinalTextTs === undefined) {
			return undefined
		}
		const result = { ts: this.turnFinalTextTs, text: this.turnFinalText }
		this.clearTurnFinalText()
		return result
	}
	/** Output snapshot for the active command tool's partial row. */
	private streamingCommandOutput: { toolCallId: string | undefined; text: string; totalChars: number } | undefined
	/**
	 * ACT-CLINEMM-ALM-05-C8 (R1) — terminal-settlement memory, keyed by the
	 * TRUSTED occurrence identity (`toolCallId`) of a command-tool terminal
	 * that already committed its `say:"command"` row. A re-delivered terminal
	 * for the SAME occurrence must not mint a second row. Bounded and scoped
	 * to this translator state: cleared by the per-iteration `reset()` and by
	 * `clearTurnOutcome()`.
	 */
	private settledCommandTerminalByCallId = new Map<string, number>()
	/** Approved tool-call ids mapped to the approval row that should be updated in place. */
	private approvedToolMessageTsByCallId = new Map<string, number>()
	/**
	 * The in-flight compaction divider's ts, so the "completed"/"skipped" notice
	 * (or a turn error/abort) updates the same row in place. Deliberately NOT
	 * cleared by the per-iteration `reset()`: the started/completed notices both
	 * fire inside prepareTurn, before the next `iteration_start`, but an error
	 * or abort mid-compaction must still be able to finalize the open row.
	 */
	private openCompactionTs: number | undefined
	/** Tool calls rejected by the user; they should not render as red tool failures. */
	private deniedToolApprovalsByCallId = new Map<string, { toolName: string; reason: string }>()
	/**
	 * Process-wide id/seq/epoch authority. Shared with the interaction coordinator and history
	 * rendering so that message ids never collide across generators. See message-id-minter.ts.
	 */
	private readonly minter: MessageIdMinter

	constructor(
		minter: MessageIdMinter = new MessageIdMinter(),
		private readonly getActiveProviderId?: () => string | undefined,
		private readonly getUiMode?: () => "plan" | "act" | "yolo" | undefined,
		private readonly getCwd?: () => string | undefined,
		private readonly getActiveModelId?: () => string | undefined,
		/**
		 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
		 * AUTHORITATIVE session/task identity of the active task.
		 *
		 * The usage observation's identity is bound at the producer seam, so
		 * the incident export can join the usage to its incident by IDENTITY
		 * and fail closed when the identity is insufficient. An absent
		 * identity is reported as absent — never invented.
		 */
		private readonly getActiveTaskIdentity?: () => { sessionId?: string; taskId?: string },
	) {
		this.minter = minter
	}

	/**
	 * The authoritative session/task identity of the active task, when the
	 * host can supply it.
	 */
	activeTaskIdentity(): { sessionId?: string; taskId?: string } {
		return this.getActiveTaskIdentity?.() ?? {}
	}

	/** Provider backing the active turn, if the host can supply it. */
	activeProviderId(): string | undefined {
		return this.getActiveProviderId?.()
	}

	/** Model backing the active turn, if the host can supply it. */
	activeModelId(): string | undefined {
		return this.getActiveModelId?.()
	}

	/**
	 * The task's working directory, used to relativize the absolute filesystem
	 * paths in tool inputs before they reach the webview. Undefined when the
	 * host doesn't supply a cwd source (paths are then displayed as-is).
	 */
	currentCwd(): string | undefined {
		return this.getCwd?.()
	}

	/**
	 * Plan/act mode governing the current turn, used to style the inferred turn-final
	 * response (plan → yellow plan box, act/yolo → green completion box).
	 * Defaults to act when the host doesn't supply a mode source.
	 */
	currentUiMode(): "plan" | "act" {
		return this.getUiMode?.() === "plan" ? "plan" : "act"
	}

	/** The shared minter, exposed so coordinators and history rendering mint from the same source. */
	getMinter(): MessageIdMinter {
		return this.minter
	}

	/** Generate a unique message id (identity). Pure monotonic counter; never reads the clock. */
	nextTs(): number {
		return this.minter.nextId()
	}

	/** Mint and remember the ts of an in-flight compaction divider. */
	beginCompaction(): number {
		this.openCompactionTs = this.nextTs()
		return this.openCompactionTs
	}

	/** Take (and clear) the in-flight compaction divider's ts, if any. */
	takeOpenCompactionTs(): number | undefined {
		const ts = this.openCompactionTs
		this.openCompactionTs = undefined
		return ts
	}

	/** Get and increment for streaming text */
	getStreamingTextTs(): number {
		if (!this.streamingTextTs) {
			this.streamingTextTs = this.nextTs()
		}
		return this.streamingTextTs
	}

	/**
	 * Record a streaming text update and return the running total.
	 *
	 * @param chunk   The text delta from the source.
	 * @param accumulated The source-reported running total, when it has one.
	 *   When present it IS the total (the SDK reports absolute accumulated
	 *   text). When absent the chunk is appended to the local running total.
	 */
	appendStreamingText(chunk: string, accumulated?: string): string {
		this.streamingText = accumulated ?? this.streamingText + chunk
		return this.streamingText
	}

	/** Clear streaming text (content ended) */
	clearStreamingText(): number {
		const ts = this.streamingTextTs ?? this.nextTs()
		this.streamingTextTs = undefined
		this.streamingText = ""
		return ts
	}

	/** Get and increment for streaming reasoning */
	getStreamingReasoningTs(): number {
		if (!this.streamingReasoningTs) {
			this.streamingReasoningTs = this.nextTs()
		}
		return this.streamingReasoningTs
	}

	/** Append a reasoning delta and return the accumulated reasoning text */
	appendStreamingReasoning(reasoningDelta: string): string {
		this.streamingReasoningText += reasoningDelta
		return this.streamingReasoningText
	}

	/** Clear streaming reasoning (content ended) */
	clearStreamingReasoning(): number {
		const ts = this.streamingReasoningTs ?? this.nextTs()
		this.streamingReasoningTs = undefined
		this.streamingReasoningText = ""
		return ts
	}

	/** Get streaming tool ts */
	getStreamingToolTs(): number {
		if (!this.streamingToolTs) {
			this.streamingToolTs = this.nextTs()
		}
		return this.streamingToolTs
	}

	/**
	 * Store tool input from content_start for use at content_end.
	 *
	 * Two call shapes are supported:
	 *  - the fork's authoritative `(toolName, input)` form, and
	 *  - upstream's `(toolName, toolCallId, input)` form.
	 *
	 * The `toolCallId` is only used to seed `streamingCommandOutput`; it is
	 * optional so the fork's two-argument callers (which do not track a
	 * command job id) keep working unchanged.
	 */
	setStreamingToolContext(toolName: string, input: unknown): void
	setStreamingToolContext(toolName: string, toolCallId: string | undefined, input: unknown): void
	setStreamingToolContext(toolName: string, toolCallIdOrInput: string | undefined | unknown, maybeInput?: unknown): void {
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the overload discriminator must
		// be the ARGUMENT COUNT alone.
		//
		// The previous discriminator also required
		// `typeof toolCallIdOrInput === "string"`, which is wrong for the
		// three-argument form when the tool call id is `undefined`
		// (the SDK omits `toolCallId` for tools that are not command jobs).
		// In that case the two-argument branch was taken and the TOOL
		// INPUT was read from `toolCallIdOrInput` (i.e. `undefined`)
		// instead of `maybeInput` — so the stored tool input was silently
		// dropped and every downstream consumer of the completion tool's
		// input (e.g. `submit_and_exit`'s `summary`) saw an empty string.
		//
		// Argument count is the only reliable discriminator between the two
		// overloads: the two-argument form passes the input as the second
		// argument, the three-argument form always supplies the third.
		const hasToolCallId = arguments.length >= 3
		const toolCallId = hasToolCallId ? (toolCallIdOrInput as string | undefined) : undefined
		const input = hasToolCallId ? maybeInput : toolCallIdOrInput
		this.streamingToolName = toolName
		this.streamingToolInput = input
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: only the THREE-argument
		// (upstream) form seeds the command-output tracker. The two-argument
		// (fork) form carries NO command job id, so seeding it with
		// `toolCallId: undefined` made
		// `isMismatchedStreamingCommand(toolName, event.toolCallId)` report
		// a mismatch for EVERY subsequent `content_end` that carried a
		// tool-call id — which silently dropped the `submit_and_exit` /
		// `attempt_completion` completion_result row (the green completion
		// box) and, with it, the C10 completion commit.
		//
		// The command-output tracker exists to detect an interleaved
		// same-named command call (upstream's `run_commands` job-id
		// matching). Without a job id there is nothing to match against,
		// so the tracker must stay absent.
		this.streamingCommandOutput = hasToolCallId ? { toolCallId, text: "", totalChars: 0 } : undefined
	}

	/** Remember the approval prompt row for a tool call after the user approves it. */
	recordApprovedToolMessageTs(toolCallId: string, messageTs: number): void {
		this.approvedToolMessageTsByCallId.set(toolCallId, messageTs)
	}

	/** Clear approved prompt rows that no longer have a live tool event to consume them. */
	clearApprovedToolMessageTs(): void {
		this.approvedToolMessageTsByCallId.clear()
	}

	recordDeniedToolApproval(toolCallId: string, toolName: string, reason: string): void {
		this.deniedToolApprovalsByCallId.set(toolCallId, { toolName, reason })
	}

	isToolApprovalDenied(toolCallId: string | undefined): boolean {
		return toolCallId !== undefined && this.deniedToolApprovalsByCallId.has(toolCallId)
	}

	/**
	 * Returns true when the given toolCallId was previously denied and its events should be
	 * suppressed. This intentionally does not remove the entry because the denial must persist
	 * past content_end so the follow-on error event can also be suppressed.
	 */
	checkDeniedToolApproval(toolCallId: string | undefined): boolean {
		if (toolCallId === undefined || !this.deniedToolApprovalsByCallId.has(toolCallId)) {
			return false
		}
		return true
	}

	isSuppressedToolApprovalDenial(value: unknown): boolean {
		return isDeniedToolApprovalMistake(value, this.deniedToolApprovalsByCallId.values())
	}

	/** Reuse and remove a previously-approved prompt row for the matching tool event. */
	consumeApprovedToolMessageTs(toolCallId: string | undefined): number | undefined {
		if (!toolCallId) {
			return undefined
		}
		const messageTs = this.approvedToolMessageTsByCallId.get(toolCallId)
		if (messageTs !== undefined) {
			this.approvedToolMessageTsByCallId.delete(toolCallId)
		}
		return messageTs
	}

	/** Force the active tool stream to update a known row instead of minting a new row. */
	setStreamingToolTs(ts: number): void {
		this.streamingToolTs = ts
	}

	/** Get the stored tool input (from content_start) */
	getStreamingToolInput(): unknown | undefined {
		return this.streamingToolInput
	}

	/** Get the stored tool name (from content_start) */
	getStreamingToolName(): string | undefined {
		return this.streamingToolName
	}

	appendStreamingCommandOutput(toolCallId: string | undefined, chunk: string): string | undefined {
		const output = this.streamingCommandOutput
		if (!output || (toolCallId !== undefined && toolCallId !== output.toolCallId)) {
			return undefined
		}
		output.totalChars += chunk.length
		output.text = truncateCommandOutput(output.text + chunk, {
			totalChars: output.totalChars,
		})
		return output.text
	}

	isMismatchedStreamingCommand(toolName: string, toolCallId: string | undefined): boolean {
		const output = this.streamingCommandOutput
		return (
			output !== undefined &&
			(this.streamingToolName !== toolName || (toolCallId !== undefined && toolCallId !== output.toolCallId))
		)
	}

	/** Clear streaming tool */
	clearStreamingTool(): number {
		const ts = this.streamingToolTs ?? this.nextTs()
		this.streamingToolTs = undefined
		this.streamingToolInput = undefined
		this.streamingToolName = undefined
		this.streamingCommandOutput = undefined
		return ts
	}

	/**
	 * ACT-CLINEMM-ALM-05-C8 (R1) — terminal-settlement idempotence for a
	 * command-tool occurrence.
	 *
	 * `markCommandTerminalSettled` records that a `say:"command"` terminal row
	 * was committed for THIS occurrence (`toolCallId`). `isCommandTerminalSettled`
	 * then reports a same-occurrence re-delivery so the caller does not mint a
	 * second row. Keyed ONLY by the trusted occurrence identity, never by command
	 * text or chronology; a genuinely new occurrence has a different id and is
	 * unaffected.
	 */
	markCommandTerminalSettled(toolCallId: string | undefined): void {
		if (typeof toolCallId !== "string" || toolCallId.length === 0) {
			return
		}
		this.settledCommandTerminalByCallId.set(toolCallId, this.nextTs())
	}

	isCommandTerminalSettled(toolCallId: string | undefined): boolean {
		return typeof toolCallId === "string" && this.settledCommandTerminalByCallId.has(toolCallId)
	}

	/** Whether attempt_completion tool was called in this turn */
	private attemptCompletionSeen = false

	/** Mark that attempt_completion was called */
	setAttemptCompletionSeen(): void {
		this.attemptCompletionSeen = true
	}

	/** Check if attempt_completion was called in this turn */
	wasAttemptCompletionSeen(): boolean {
		return this.attemptCompletionSeen
	}

	/**
	 * ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY-LIVE-RECON01:
	 * Whether the translator committed a terminal user-facing response for this turn
	 * (a finalized say:"completion_result" / say:"plan_completion_result" row, or an
	 * ask:"api_req_failed" surface). The session-event coordinator uses this as the
	 * authoritative half of the canonical terminal invariant: a turn may only
	 * transition to a user-owned phase (awaiting_followup / completed) when this
	 * flag is true. Without it, the user would see whatever intermediate
	 * debugging/progress content was last — exactly the LIVE screenshot witness.
	 *
	 * Scoped to the whole turn like `attemptCompletionSeen`, so it survives the
	 * per-iteration `reset()` and is cleared only by `clearTurnOutcome()` at the
	 * next user-turn boundary.
	 */
	private terminalResponseCommittedThisTurn = false

	/**
	 * Mark that the translator has committed a terminal user-facing response for
	 * this turn. Called from every emission point that produces a finalized
	 * say:"completion_result" / say:"plan_completion_result" / ask:"api_req_failed".
	 */
	setTerminalResponseCommittedThisTurn(): void {
		this.terminalResponseCommittedThisTurn = true
	}

	/** Whether the translator committed a terminal user-facing response this turn. */
	wasTerminalResponseCommittedThisTurn(): boolean {
		return this.terminalResponseCommittedThisTurn
	}

	/** Whether a provider/agent error surfaced in this turn (ask:"api_req_failed" emitted) */
	private errorSeen = false

	/**
	 * ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01):
	 * Whether this turn was INTERRUPTED by the runtime rather than YIELDED
	 * to the operator.
	 *
	 * The runtime dispatches `done` with `reason: "aborted"` when a run is
	 * interrupted (`runtime-event-adapter.ts` maps the aborted finish
	 * status to the `"aborted"` reason). The translator's `done` case
	 * handled `reason === "error"` and `reason === "completed"` and had NO
	 * branch for `"aborted"`, so the INTERRUPTION classification was
	 * DROPPED at this boundary: every field the session-event coordinator
	 * consults (`turnComplete`, `sessionEnded`, `wasErrorSeen()`,
	 * `wasAttemptCompletionSeen()`, `wasTerminalResponseCommittedThisTurn()`)
	 * was IDENTICAL for an interrupted run and for a genuine user-owned
	 * yield. The coordinator therefore could not distinguish "the agent
	 * stopped and handed the turn over" from "the runtime abandoned the
	 * run", and committed the USER-OWNED `awaiting_followup` phase ("Your
	 * turn") for the latter -- a false handoff.
	 *
	 * This flag carries the classification to the coordinator, which owns
	 * the phase decision. It is scoped to the whole turn exactly like
	 * `errorSeen` / `attemptCompletionSeen`: it survives the per-iteration
	 * `reset()` and is cleared only by `clearTurnOutcome()` at the next
	 * user-turn boundary.
	 */
	private turnInterrupted = false

	/**
	 * ACT-CLINEMM-OPD-01-C3 — THE EXECUTION-RUN IDENTITY the interrupted `done`
	 * event carried, when it carried one.
	 *
	 * The interruption CLASSIFICATION (`turnInterrupted`) says the run was
	 * abandoned; this says WHICH execution occurrence was abandoned. It is
	 * the runtime's own run identity, captured from the terminal event — it
	 * is NEVER selected from retained diagnostic history and NEVER
	 * synthesized here.
	 */
	private turnInterruptionOccurrence: string | undefined
	/**
	 * ACT-CLINEMM-OPD-03-C3 — THE APPLIED-STOP OPERATIONAL FACT the runtime
	 * committed for THIS terminal event.
	 *
	 * Captured from the terminal `done` event the runtime produced (its own
	 * committed application fact), NOT from diagnostic retention. It is what
	 * lets the coordinator decide the lifecycle from runtime facts alone, so
	 * the decision is identical with diagnostic tracing OFF or ON (I10).
	 */
	private turnAppliedStop: import("@cline/shared").AgentAppliedStopRecord | undefined

	/**
	 * Record whether this turn was interrupted by the runtime
	 * (`done` reason "aborted"). Assigned per `done` event so it always
	 * describes the current termination.
	 *
	 * `occurrence` is the terminal event's own execution-run identity. It is
	 * recorded ONLY together with the interruption classification: a
	 * non-interrupted termination or an absent identity clears it.
	 *
	 * `appliedStop` is the runtime's own committed applied-stop fact carried
	 * on the SAME terminal event. It is recorded only together with the
	 * interruption classification, and cleared with it.
	 */
	setTurnInterrupted(
		interrupted: boolean,
		occurrence?: string,
		appliedStop?: import("@cline/shared").AgentAppliedStopRecord,
	): void {
		this.turnInterrupted = interrupted
		this.turnInterruptionOccurrence =
			interrupted && typeof occurrence === "string" && occurrence.length > 0 ? occurrence : undefined
		this.turnAppliedStop = interrupted ? appliedStop : undefined
	}

	/**
	 * ACT-CLINEMM-OPD-03-C3 — the runtime's OWN committed applied-stop fact for
	 * this termination, when the terminal event carried one. Absent otherwise;
	 * a consumer must fail closed rather than infer an application.
	 */
	turnAppliedStopRecord(): import("@cline/shared").AgentAppliedStopRecord | undefined {
		return this.turnAppliedStop
	}

	/**
	 * Whether this turn was interrupted by the runtime rather than yielded
	 * to the operator. Drives the coordinator's decision to publish the
	 * TRUTHFUL stopped phase (`resumable`) instead of the user-owned
	 * handoff phase (`awaiting_followup`).
	 */
	wasTurnInterrupted(): boolean {
		return this.turnInterrupted
	}

	/**
	 * ACT-CLINEMM-OPD-01-C3 — the execution-run identity of the ACCEPTED
	 * interruption, when the terminal event carried one. `undefined` when the
	 * turn was not interrupted or the event carried no identity: the accepted
	 * transition then supplies no expected occurrence and the runtime cause
	 * degrades to `unavailable` rather than guessing from history.
	 */
	turnInterruptedOccurrence(): string | undefined {
		return this.turnInterruptionOccurrence
	}

	/** Mark that this turn surfaced an error */
	setErrorSeen(): void {
		this.errorSeen = true
	}

	/** Check if this turn surfaced an error — drives the "error" turn phase (Retry / New Task) */
	wasErrorSeen(): boolean {
		return this.errorSeen
	}

	// -----------------------------------------------------------------------
	// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: the prior
	// turn-final-text candidate tracking (and the `done`-handler retag ladder
	// it fed) has been REMOVED entirely. The runtime's `text → done` path
	// without a `completesRun` tool observation is only reachable via the
	// session-termination fallback (`sdk/packages/agents/src/agent-runtime.ts
	// :1313-1327` — `finishRun("completed", finalAssistantMessage)` after the
	// completion-reminder loop is bypassed or the loop runs out), not via
	// canonical completion authority. Promoting that text to
	// `completion_result` would relabel session-termination-without-
	// completion as canonical completion — the same epistemic shape as the
	// original LIVE bug (relabeling debugging content as a terminal answer),
	// just visually relabeled. The only authority source for a terminal
	// response row is now the completion tool `content_end` (which already
	// set `terminalResponseCommittedThisTurn` at the canonical emit point).
	// -----------------------------------------------------------------------

	// -----------------------------------------------------------------------
	// spawn_agent tracking — aggregates parallel spawn_agent tool calls into
	// the rich SubagentStatusRow UI (use_subagents + subagent messages).
	// -----------------------------------------------------------------------

	/** Active spawn_agent entries keyed by toolCallId */
	private spawnAgentEntries = new Map<string, SubagentStatusItem>()
	/** Stable timestamp for the combined say:"use_subagents" prompts message */
	private spawnAgentPromptsTs: number | undefined
	/** Stable timestamp for the combined say:"subagent" status message */
	private spawnAgentStatusTs: number | undefined
	/** Counter for assigning index to new spawn_agent entries */
	private spawnAgentNextIndex = 0

	/** Register a new spawn_agent call. Returns the entry for this call. */
	addSpawnAgent(toolCallId: string, prompt: string): SubagentStatusItem {
		const entry: SubagentStatusItem = {
			index: ++this.spawnAgentNextIndex,
			prompt,
			status: "running",
			toolCalls: 0,
			inputTokens: 0,
			outputTokens: 0,
			totalCost: 0,
			contextTokens: 0,
			contextWindow: 0,
			contextUsagePercentage: 0,
		}
		this.spawnAgentEntries.set(toolCallId, entry)
		return entry
	}

	/** Get a spawn_agent entry by toolCallId */
	getSpawnAgent(toolCallId: string): SubagentStatusItem | undefined {
		return this.spawnAgentEntries.get(toolCallId)
	}

	/** Whether there are any active spawn_agent calls */
	hasSpawnAgents(): boolean {
		return this.spawnAgentEntries.size > 0
	}

	/** Whether any registered spawn_agent call has not finished yet. */
	hasRunningSpawnAgents(): boolean {
		return this.getSpawnAgentItems().some((entry) => entry.status === "running" || entry.status === "pending")
	}

	/** Get all spawn_agent entries as an ordered array */
	getSpawnAgentItems(): SubagentStatusItem[] {
		return Array.from(this.spawnAgentEntries.values()).sort((a, b) => a.index - b.index)
	}

	/** Get or create the stable timestamp for say:"use_subagents" prompts messages */
	getSpawnAgentPromptsTs(): number {
		if (!this.spawnAgentPromptsTs) {
			this.spawnAgentPromptsTs = this.nextTs()
		}
		return this.spawnAgentPromptsTs
	}

	/** Force the aggregated spawn-agent prompt row to update a known approval row. */
	setSpawnAgentPromptsTs(ts: number): void {
		this.spawnAgentPromptsTs = ts
	}

	/** Get or create the stable timestamp for subagent status messages */
	getSpawnAgentStatusTs(): number {
		if (!this.spawnAgentStatusTs) {
			this.spawnAgentStatusTs = this.nextTs()
		}
		return this.spawnAgentStatusTs
	}

	/** Build a ClineSaySubagentStatus from the current entries */
	buildSubagentStatus(overallStatus: ClineSaySubagentStatus["status"]): ClineSaySubagentStatus {
		const items = this.getSpawnAgentItems()
		const completed = items.filter((e) => e.status === "completed" || e.status === "failed").length
		const successes = items.filter((e) => e.status === "completed").length
		const failures = items.filter((e) => e.status === "failed").length
		return {
			status: overallStatus,
			total: items.length,
			completed,
			successes,
			failures,
			toolCalls: items.reduce((acc, e) => acc + (e.toolCalls || 0), 0),
			inputTokens: items.reduce((acc, e) => acc + (e.inputTokens || 0), 0),
			outputTokens: items.reduce((acc, e) => acc + (e.outputTokens || 0), 0),
			contextWindow: items.reduce((acc, e) => Math.max(acc, e.contextWindow || 0), 0),
			maxContextTokens: items.reduce((acc, e) => Math.max(acc, e.contextTokens || 0), 0),
			maxContextUsagePercentage: items.reduce((acc, e) => Math.max(acc, e.contextUsagePercentage || 0), 0),
			items,
		}
	}

	/** Clear all spawn_agent state (called at iteration_start) */
	clearSpawnAgents(): void {
		this.spawnAgentEntries.clear()
		this.spawnAgentPromptsTs = undefined
		this.spawnAgentStatusTs = undefined
		this.spawnAgentNextIndex = 0
	}

	/**
	 * Reset per-iteration STREAMING state: the open text/reasoning/tool stream pointers and the
	 * spawn-agent aggregation. Called on each `iteration_start`, which is mid-turn within the same
	 * conversation, so it deliberately does NOT touch turn-outcome signals such as
	 * `attemptCompletionSeen` — those are scoped to the whole turn and survive its iterations.
	 */
	reset(): void {
		this.streamingTextTs = undefined
		this.streamingText = ""
		this.streamingReasoningTs = undefined
		this.streamingToolTs = undefined
		this.streamingToolInput = undefined
		this.streamingToolName = undefined
		this.streamingCommandOutput = undefined
		this.clearApprovedToolMessageTs()
		this.deniedToolApprovalsByCallId.clear()
		this.settledCommandTerminalByCallId.clear()
		this.clearSpawnAgents()
	}

	/**
	 * ACT-CLINEMM-BACKGROUND-COMMAND-COMPLETION-OWNERSHIP-CORRELATION01:
	 * Turn-local ownership hint — the set of `jobId`s launched by the
	 * current turn's `run_commands(notifyOnCompletion=true)` invocation.
	 * Populated by `recordLaunchedBackgroundJob(jobId)` at the SAME seam
	 * that calls `BackgroundNotifyCoordinator.registerMarker({jobId, ...})`
	 * (`vscode-run-commands-tool.ts:755-816`). Consulted by the C10
	 * completion-result filter in `SdkSessionEventCoordinator` to narrow
	 * the over-broad `activeNotifyCount > 0` predicate to "the completion
	 * belongs to a job THIS turn launched AND that job is still
	 * outstanding".
	 *
	 * Internal-only; cleared by `clearTurnOutcome()` (and therefore by the
	 * `pending_prompt_submitted` boundary at
	 * `sdk-session-event-coordinator.ts:455`). NEVER serialized to the
	 * webview, NEVER persisted, NEVER exposed through the SDK wire or
	 * proto. The lifetime is exactly one turn.
	 */
	private launchedBackgroundJobIds = new Set<string>()

	/**
	 * Record a `jobId` launched by this turn's `run_commands(notify=true)`
	 * backgrounded handoff. Idempotent. Internal-only.
	 */
	recordLaunchedBackgroundJob(jobId: string): void {
		if (!jobId || typeof jobId !== "string") {
			return
		}
		this.launchedBackgroundJobIds.add(jobId)
	}

	/**
	 * Return the (readonly) view of the `jobId`s launched by this turn.
	 * The C10 filter consults this to decide whether a `completion_result`
	 * message is owned by this turn; if the set is empty, the filter
	 * does NOT suppress (the completion belongs to unrelated work —
	 * this is the desired P7b behavior).
	 */
	getLaunchedBackgroundJobIds(): readonly string[] {
		return Array.from(this.launchedBackgroundJobIds)
	}

	/**
	 * Remove a `jobId` from the per-turn ownership hint. Called when a
	 * background job is consumed (e.g. by the wake drain) so subsequent
	 * turns that share the same translator lifetime don't see the
	 * drained job as still owned. Normally the per-turn reset handles
	 * this; this explicit remove is the deterministic escape hatch.
	 */
	consumeLaunchedBackgroundJob(jobId: string): void {
		this.launchedBackgroundJobIds.delete(jobId)
	}

	/**
	 * Clear turn-outcome signals (`attemptCompletionSeen`, the turn-final text candidate).
	 * Called at a new user turn / task boundary so each turn's phase is computed fresh; it is
	 * intentionally separate from the per-iteration `reset()` so the completion signal persists
	 * across the iterations of one turn.
	 */
	clearTurnOutcome(): void {
		this.attemptCompletionSeen = false
		this.errorSeen = false
		this.terminalResponseCommittedThisTurn = false
		this.turnInterrupted = false
		this.launchedBackgroundJobIds.clear()
		this.settledCommandTerminalByCallId.clear()
	}
}

// ---------------------------------------------------------------------------
// Display-path relativization
// ---------------------------------------------------------------------------

/**
 * Tools whose ClineSayTool.path is a filesystem path. webFetch/webSearch/
 * useSkill and MCP tools reuse `path` for URLs, queries, and names, so they
 * are deliberately excluded.
 */
const FILESYSTEM_PATH_TOOLS: ReadonlySet<ClineSayTool["tool"]> = new Set([
	"readFile",
	"listFilesTopLevel",
	"listFilesRecursive",
	"listCodeDefinitionNames",
	"editedExistingFile",
	"newFileCreated",
	"fileDeleted",
	"searchFiles",
])

/**
 * Relativize a ClineSayTool's filesystem paths against the task cwd before it
 * is shown in the chat view, restoring the classic extension's getReadablePath
 * display behavior that was lost in the SDK migration (the SDK works with
 * absolute paths). Display-only — executors receive the raw tool input.
 */
function toDisplaySayTool(sayTool: ClineSayTool, cwd: string | undefined): ClineSayTool {
	if (!cwd || !FILESYSTEM_PATH_TOOLS.has(sayTool.tool)) {
		return sayTool
	}
	if (sayTool.tool === "readFile") {
		// The webview's readFile card opens `content` in the editor on click, so it
		// carries the absolute path (classic-extension behavior). Already-absolute
		// paths pass through untouched — path.resolve would rewrite a drive-less
		// absolute path onto the current drive on Windows.
		const openTarget = sayTool.path
			? path.isAbsolute(sayTool.path)
				? sayTool.path
				: path.resolve(cwd, sayTool.path)
			: sayTool.content
		return {
			...sayTool,
			path: toDisplayPath(sayTool.path, cwd),
			content: openTarget,
		}
	}
	return {
		...sayTool,
		path: toDisplayPath(sayTool.path, cwd),
		// apply_patch payloads carry "*** Update File: <path>" markers that
		// DiffEditRow renders as the diff headers, so relativize those too.
		content: relativizePatchPaths(sayTool.content, cwd),
		diff: relativizePatchPaths(sayTool.diff, cwd),
	}
}

/**
 * Mirror the classic getReadablePath: paths inside the cwd render relative,
 * the cwd itself renders as its basename, and anything outside the cwd stays
 * absolute so the user still sees exactly where the operation happened.
 */
function toDisplayPath(rawPath: string | undefined, cwd: string): string | undefined {
	if (!rawPath || !path.isAbsolute(rawPath)) {
		return rawPath
	}
	// User opened VS Code without a workspace, so the cwd fell back to the
	// Desktop. Keep full absolute paths so the user stays aware of where
	// operations occur (classic getReadablePath behavior).
	if (arePathsEqual(cwd, getDesktopDir())) {
		return rawPath.replace(/\\/g, "/")
	}
	const relative = path.relative(cwd, rawPath)
	if (relative === "") {
		return path.basename(rawPath).replace(/\\/g, "/")
	}
	// Outside the cwd (or on another drive on Windows) — keep the absolute path.
	// Match ".." only as a whole segment so an in-cwd entry literally named
	// "..config" is not misclassified as outside.
	if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
		return rawPath.replace(/\\/g, "/")
	}
	return relative.replace(/\\/g, "/")
}

/** Rewrite the "*** Add/Update/Delete File:" and "*** Move to:" markers inside a patch payload. */
function relativizePatchPaths(patch: string | undefined, cwd: string): string | undefined {
	if (!patch) {
		return patch
	}
	const fileMarkers = [PATCH_MARKERS.ADD, PATCH_MARKERS.UPDATE, PATCH_MARKERS.DELETE, PATCH_MARKERS.MOVE]
	return patch
		.split("\n")
		.map((line) => {
			const marker = fileMarkers.find((m) => line.startsWith(m))
			return marker ? marker + (toDisplayPath(line.substring(marker.length).trim(), cwd) ?? "") : line
		})
		.join("\n")
}

// ---------------------------------------------------------------------------
// SDK tool name → classic ClineSayTool mapping
// ---------------------------------------------------------------------------

/**
 * Map an SDK tool name and its input to a ClineSayTool object that the
 * webview's ChatRow.tsx can render.
 *
 * The webview does `JSON.parse(message.text) as ClineSayTool` when
 * `say === "tool"`, so the text MUST be valid ClineSayTool JSON.
 *
 * SDK tool names → classic tool names:
 *   read_files/read_file               → readFile
 *   list_files                         → listFilesTopLevel / listFilesRecursive
 *   list_code_definition_names         → listCodeDefinitionNames
 *   editor/replace_in_file             → editedExistingFile
 *   write_to_file                      → newFileCreated
 *   apply_patch                        → editedExistingFile
 *   delete_file                        → fileDeleted
 *   run_commands/execute_command       → (uses say="command", NOT say="tool")
 *   search_codebase/search_files       → searchFiles
 *   fetch_web_content/web_fetch        → webFetch
 *   web_search                         → webSearch
 *   skills/use_skill                   → useSkill
 *   ask_question/ask_followup_question → (not a visual tool — handled by askQuestion executor in SdkController)
 *   MCP tools (serverName__toolName)   → (handled before reaching sdkToolToClineSayTool — emitted as say="use_mcp_server")
 */
function sdkToolToClineSayTool(toolName: string, input?: unknown): ClineSayTool {
	// Parse input if it's a string (some SDK tools pass stringified JSON)
	const parsedInput = parseToolInput(input)

	switch (toolName) {
		case "read_files":
		case "read_file": {
			const fileRead = extractFileReads(parsedInput)[0]
			return {
				tool: "readFile",
				path: fileRead?.path ?? "",
				...readLineRangeFields(fileRead),
			}
		}

		case "list_files": {
			const dirPath = getStringField(parsedInput, "path") ?? ""
			const recursive = getBooleanField(parsedInput, "recursive") ?? false
			return {
				tool: recursive ? "listFilesRecursive" : "listFilesTopLevel",
				path: dirPath,
			}
		}

		case "list_code_definition_names": {
			const dirPath = getStringField(parsedInput, "path") ?? ""
			return {
				tool: "listCodeDefinitionNames",
				path: dirPath,
			}
		}

		case "editor":
		case "replace_in_file": {
			const filePath = getStringField(parsedInput, "path") ?? ""
			const newText =
				getStringField(parsedInput, "new_text") ??
				getStringField(parsedInput, "new_str") ??
				getStringField(parsedInput, "content")
			const patch = getStringField(parsedInput, "patch") ?? getStringField(parsedInput, "diff")
			const oldText = getStringField(parsedInput, "old_text") ?? getStringField(parsedInput, "old_str")
			// `insert_line` inserts into an existing file (the SDK editor executor requires
			// the file to already exist), so it is an edit — not a new-file creation. Without
			// this the card mislabels a prepend/insert as "Cline wants to create a new file".
			const insertLine = getNumberField(parsedInput, "insert_line")
			const isEdit = toolName === "replace_in_file" || !!oldText || insertLine != null

			// When the SDK provides both old and new text, build a search/replace
			// diff in the format DiffEditRow expects. ChatRow passes `content` to
			// DiffEditRow's `patch` prop, so the formatted diff must go into `content`.
			const diffContent = oldText && newText ? `------- SEARCH\n${oldText}\n=======\n${newText}\n+++++++ REPLACE` : newText

			return {
				tool: isEdit ? "editedExistingFile" : "newFileCreated",
				path: filePath,
				content: diffContent,
				diff: patch,
			}
		}

		case "write_to_file": {
			const filePath = getStringField(parsedInput, "path") ?? ""
			const content = getStringField(parsedInput, "content") ?? getStringField(parsedInput, "new_text")
			return {
				tool: "newFileCreated",
				path: filePath,
				content,
			}
		}

		case "apply_patch": {
			const filePath = getStringField(parsedInput, "path") ?? ""
			const patch = getApplyPatchString(input)
			return {
				tool: "editedExistingFile",
				path: filePath,
				content: patch,
				diff: patch,
			}
		}

		case "delete_file": {
			const filePath = getStringField(parsedInput, "path") ?? ""
			return {
				tool: "fileDeleted",
				path: filePath,
			}
		}

		case "search_codebase":
		case "search_files": {
			// The SDK's SearchCodebaseUnionInputSchema accepts multiple formats:
			//   1. { queries: string[] }  — standard object (parsedInput handles this)
			//   2. { queries: string }    — queries as single string
			//   3. string[]               — bare array (parseToolInput returns undefined for arrays)
			//   4. string                 — bare string (parseToolInput tries JSON.parse, returns undefined if not an object)
			// We must handle all four to avoid showing empty regex in the UI.
			let regex = ""
			if (parsedInput) {
				// Cases 1 & 2: input was an object with a "queries" field
				const queries = getArrayField(parsedInput, "queries")
				regex =
					queries?.join(", ") ?? getStringField(parsedInput, "queries") ?? getStringField(parsedInput, "regex") ?? ""
			} else if (Array.isArray(input)) {
				// Case 3: bare array of query strings
				regex = input.map(String).join(", ")
			} else if (typeof input === "string") {
				// Case 4: bare string query
				regex = input
			}
			const path = getStringField(parsedInput, "path")
			const filePattern = getStringField(parsedInput, "file_pattern") ?? getStringField(parsedInput, "filePattern")
			return {
				tool: "searchFiles",
				regex,
				path,
				filePattern,
			}
		}

		case "fetch_web_content":
		case "web_fetch": {
			// fetch_web_content carries { requests: [{ url, prompt }] };
			// web_fetch carries { url, prompt } directly.
			let url = getStringField(parsedInput, "url") ?? ""
			if (!url && parsedInput) {
				const requests = parsedInput.requests
				if (Array.isArray(requests) && requests.length > 0) {
					const firstRequest = requests[0]
					if (typeof firstRequest === "object" && firstRequest !== null) {
						url = ((firstRequest as Record<string, unknown>).url as string) ?? ""
					}
				}
			}
			return {
				tool: "webFetch",
				path: url,
			}
		}

		case "web_search": {
			const query = getStringField(parsedInput, "query") ?? getStringField(parsedInput, "q") ?? ""
			return {
				tool: "webSearch",
				path: query,
			}
		}

		case "skills":
		case "use_skill": {
			// skills carries { skill: "name", args?: "..." };
			// use_skill carries { skill_name: "name" }.
			const skillName =
				getStringField(parsedInput, "skill_name") ??
				getStringField(parsedInput, "skill") ??
				getStringField(parsedInput, "name") ??
				""
			return {
				tool: "useSkill",
				path: skillName,
			}
		}

		default: {
			// MCP tools and unknown tools — pass through with the raw tool name.
			const filePath =
				getStringField(parsedInput, "path") ??
				getStringField(parsedInput, "url") ??
				getStringField(parsedInput, "command") ??
				""
			return {
				tool: toolName as ClineSayTool["tool"],
				path: filePath,
			}
		}
	}
}

/**
 * Parse tool input into a record if it's a string or object.
 */
function parseToolInput(input: unknown): Record<string, unknown> | undefined {
	if (!input) return undefined
	if (typeof input === "object" && !Array.isArray(input)) {
		return input as Record<string, unknown>
	}
	if (typeof input === "string") {
		try {
			const parsed = JSON.parse(input)
			if (typeof parsed === "object" && !Array.isArray(parsed)) {
				return parsed
			}
		} catch {
			// Not JSON — return undefined
		}
	}
	return undefined
}

/**
 * Whether a tool name is the agent's completion tool — the one that declares the task done and
 * drives the green completion box plus the `completed` turn phase. Two names are accepted:
 * the legacy VSCode extra tool `attempt_completion` (no longer registered for new sessions,
 * but still present in persisted transcripts) and the SDK's built-in `submit_and_exit`
 * (DefaultToolNames.SUBMIT_AND_EXIT, lifecycle.completesRun=true).
 */
function isCompletionTool(toolName: string): boolean {
	return toolName === "submit_and_exit" || toolName === "attempt_completion"
}

/**
 * ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C (EAC-03C) — the historical
 * held-completion continuation vocabulary.
 *
 * The task-work-ledger completion barrier refuses a submission by injecting a
 * runtime-owned continuation prompt that begins with this producer-owned
 * prefix (`apps/vscode/src/sdk/task-work-ledger/session-host.ts`, the
 * `truncateHold(...)` call sites). That barrier is the SAME authority the live
 * path expresses through the metadata brand
 * `{ runtimeAuthority: "host_runtime_control",
 *    kind: "completion_continuation_control" }`.
 *
 * A historical build persisted the refusal WITHOUT that metadata brand: the
 * durable message carries only `metadata: { userRunSpan: 0 }` and a
 * `role: "user"` text block. A reader that recognises the metadata vocabulary
 * alone therefore loses the refusal entirely and restores a held submission as
 * an authoritative success (the DEV-01 incident: seven `submit_and_exit`
 * attempts, six of them explicitly held by this barrier).
 *
 * The prefix is the producer's own stable identity, so matching it is the
 * bounded historical normalisation — exactly the pattern the incumbent
 * `isSyntheticUserPrompt` uses for the producer-owned `[TASK RESUMPTION]` and
 * `BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX` identities.
 *
 * DELIBERATELY NARROW: the sibling refusal
 * `[TASK WORK LEDGER] Completion cannot be authorized: ...` is a DIFFERENT
 * producer form (a ledger evaluation failure, not a held submission) and is
 * NOT part of this vocabulary. Neither is any other runtime control such as
 * `execution_stagnation_recovery`, `bounded_objective_selection` or
 * `max_tokens_recovery`: those are run-continuation instructions, not
 * completion holds, and treating them as negations would suppress legitimate
 * completions.
 *
 * EAC-03C-C1 — the TEXT is not identity on its own. The display reader
 * (`sanitizeSdkUserMessagesForDisplay`) strips the supported
 * `<user_input mode="...">` envelope before this vocabulary is consulted, so a
 * genuine user who quotes the producer's own words would otherwise reach it as
 * producer-shaped text and revoke a legitimate prior completion. Two EXISTING
 * provenance facts survive that normalization and are therefore required:
 *
 *   1. the supported user-input envelope is absent (a sanitized message still
 *      carries the recovered `uiMode`, and a raw one still carries the tag);
 *   2. the runtime's own "no user run span" stamp is present
 *      (`metadata.userRunSpan === 0`, the marker documented by
 *      `isRuntimeSyntheticMessage` in the agent runtime and stamped by every
 *      runtime-injected reminder). A user-authored turn never carries it.
 *
 * Plus the producer's own boundary: every producer form continues the prefix
 * with punctuation (`HELD: ...`, `HELD (<effect>). ...`), never with an
 * identifier character.
 */
const TASK_WORK_LEDGER_HELD_COMPLETION_PREFIX = "[TASK WORK LEDGER] Completion is HELD"

/** The supported user-input envelope that genuine user prompts travel in. */
const SUPPORTED_USER_INPUT_ENVELOPE_PREFIX = "<user_input"

/**
 * Whether the normalized text carries the producer's stable prefix AND stops at
 * a producer-shaped boundary: end-of-text or a non-identifier character. An
 * invalid suffix immediately after `HELD` (e.g. `HELDUP`, `HELDING`) is a
 * near-miss, not a producer form.
 */
function carriesTaskWorkLedgerHeldPrefix(normalizedText: string): boolean {
	if (!normalizedText.startsWith(TASK_WORK_LEDGER_HELD_COMPLETION_PREFIX)) {
		return false
	}
	const next = normalizedText.charAt(TASK_WORK_LEDGER_HELD_COMPLETION_PREFIX.length)
	return next === "" || !/[A-Za-z0-9_]/.test(next)
}

/**
 * Whether the message is carried through the supported user-input envelope.
 * Genuine user input always is; a runtime-injected continuation never is.
 */
function carriesSupportedUserInputEnvelope(message: SdkMessage): boolean {
	// `sdkMessagesToDisplayClineMessages` recovers the mode from the envelope
	// BEFORE display sanitization strips it, so a sanitized message still
	// carries this provenance.
	if (typeof (message as { uiMode?: unknown }).uiMode === "string") {
		return true
	}
	const content = message.content
	if (typeof content === "string") {
		return content.trimStart().startsWith(SUPPORTED_USER_INPUT_ENVELOPE_PREFIX)
	}
	if (Array.isArray(content)) {
		for (const block of content) {
			if (!block || typeof block !== "object" || (block as { type?: unknown }).type !== "text") {
				continue
			}
			const text = (block as { text?: unknown }).text
			if (typeof text === "string" && text.trimStart().startsWith(SUPPORTED_USER_INPUT_ENVELOPE_PREFIX)) {
				return true
			}
		}
	}
	return false
}

/** The runtime's own "no user run span" provenance stamp. */
function carriesRuntimeNoUserRunSpanProvenance(message: SdkMessage): boolean {
	const metadata = (message as { metadata?: { userRunSpan?: unknown } }).metadata
	return metadata?.userRunSpan === 0
}

/**
 * Whether a persisted message is the task-work-ledger completion barrier's
 * held-submission continuation (the historical form of
 * `completion_continuation_control`).
 *
 * Identity is producer-owned text PLUS the provenance that distinguishes a
 * runtime-injected continuation from a user message carrying the same words: a
 * user-role message that is not a tool-result carrier, does not travel in the
 * supported user-input envelope, carries the runtime's `userRunSpan: 0` stamp,
 * and whose text opens with the barrier's stable prefix at a producer boundary.
 * The producer normalises whitespace before truncating, so the prefix is
 * matched after the same normalisation.
 */
function isPersistedHeldCompletionContinuation(message: SdkMessage): boolean {
	if (message.role !== "user") {
		return false
	}
	const content = message.content
	if (Array.isArray(content)) {
		// A tool_result carrier is the transcript's record of a tool call, not a
		// runtime continuation prompt; never re-read it as a completion control.
		for (const block of content) {
			if (block && typeof block === "object" && (block as { type?: unknown }).type === "tool_result") {
				return false
			}
		}
	}
	// Provenance, not text: see the block comment above. Both checks narrow the
	// vocabulary; neither can widen it.
	if (carriesSupportedUserInputEnvelope(message) || !carriesRuntimeNoUserRunSpanProvenance(message)) {
		return false
	}
	return carriesTaskWorkLedgerHeldPrefix(textContentBlocksToText(content).replace(/\s+/g, " "))
}

/**
 * Extract the completion summary text from a completion-tool input. `attempt_completion` carries
 * it in `result`; `submit_and_exit` carries it in `summary`. Either renders the same completion UI.
 */
function getCompletionResultText(input: unknown): string {
	const parsed = parseToolInput(input)
	return getStringField(parsed, "summary") ?? getStringField(parsed, "result") ?? ""
}

/** A single file read request parsed from a read_files/read_file input */
interface FileReadRequest {
	path: string
	startLine?: number
	endLine?: number
}

/** Extract file read requests (path + optional one-based inclusive line range) from a read_files/read_file input */
function extractFileReads(input: Record<string, unknown> | undefined): FileReadRequest[] {
	if (!input) return []
	const files = input.files
	if (Array.isArray(files) && files.length > 0) {
		const reads = files
			.map((f): FileReadRequest => {
				if (typeof f === "string") return { path: f }
				if (typeof f === "object" && f !== null) {
					const entry = f as Record<string, unknown>
					return {
						path: (entry.path as string) ?? "",
						startLine: getNumberField(entry, "start_line"),
						endLine: getNumberField(entry, "end_line"),
					}
				}
				return { path: "" }
			})
			.filter((read) => read.path)
		if (reads.length > 0) {
			return reads
		}
	}
	const singlePath =
		(input.path as string) ?? (input.file_path as string) ?? (input.filePath as string) ?? (input.filename as string) ?? ""
	return singlePath
		? [{ path: singlePath, startLine: getNumberField(input, "start_line"), endLine: getNumberField(input, "end_line") }]
		: []
}

/**
 * Map a read request's line range onto ClineSayTool fields. An omitted start_line with an
 * explicit end_line means the read began at line 1; an omitted end_line stays undefined
 * (open-ended read — the UI renders it as "start+").
 */
function readLineRangeFields(read: FileReadRequest | undefined): Pick<ClineSayTool, "readLineStart" | "readLineEnd"> {
	if (!read || (read.startLine == null && read.endLine == null)) {
		return {}
	}
	return { readLineStart: read.startLine ?? 1, readLineEnd: read.endLine }
}

/** Get a string field from a parsed input object */
function getStringField(input: Record<string, unknown> | undefined, field: string): string | undefined {
	if (!input) return undefined
	const value = input[field]
	if (typeof value === "string") return value
	return undefined
}

/** Get a finite number field from a parsed input object (null/non-number → undefined) */
function getNumberField(input: Record<string, unknown> | undefined, field: string): number | undefined {
	if (!input) return undefined
	const value = input[field]
	if (typeof value === "number" && Number.isFinite(value)) return value
	return undefined
}

function getApplyPatchString(input: unknown): string | undefined {
	const parsed = parseToolInput(input)
	const fromFields = getStringField(parsed, "patch") ?? getStringField(parsed, "diff") ?? getStringField(parsed, "input")
	if (fromFields !== undefined) {
		return fromFields
	}
	return typeof input === "string" ? input : undefined
}

/**
 * Split a multi-file apply_patch string into one ClineSayTool per file so each
 * "Cline wants to edit this file" row renders only that file's diff (cline#9904).
 *
 * Returns [] for single-file (or unparseable) patches so callers keep the existing
 * single-message behavior — only genuinely multi-file patches are split.
 */
function splitApplyPatchByFile(patch: string): ClineSayTool[] {
	const lines = patch.split("\n")
	const blocks: { tool: ClineSayTool["tool"]; path: string; lines: string[] }[] = []
	let current: { tool: ClineSayTool["tool"]; path: string; lines: string[] } | undefined

	for (const line of lines) {
		if (line === PATCH_MARKERS.END) {
			break
		}
		const marker = [PATCH_MARKERS.ADD, PATCH_MARKERS.UPDATE, PATCH_MARKERS.DELETE].find((m) => line.startsWith(m))
		if (marker) {
			if (current) {
				blocks.push(current)
			}
			const tool: ClineSayTool["tool"] =
				marker === PATCH_MARKERS.ADD
					? "newFileCreated"
					: marker === PATCH_MARKERS.DELETE
						? "fileDeleted"
						: "editedExistingFile"
			current = { tool, path: line.substring(marker.length).trim(), lines: [line] }
		} else if (current) {
			current.lines.push(line)
		}
	}
	if (current) {
		blocks.push(current)
	}

	// Only split genuine multi-file patches. Bail out (→ single whole-patch
	// message) if fewer than two files, or if any block has an empty path — a
	// pathless row can't route to the per-file diff view (cline#9904).
	if (blocks.length < 2 || blocks.some((block) => block.path === "")) {
		return []
	}

	return blocks.map((block) => {
		if (block.tool === "fileDeleted") {
			return { tool: block.tool, path: block.path }
		}
		const subPatch = [PATCH_MARKERS.BEGIN, ...block.lines, PATCH_MARKERS.END].join("\n")
		return { tool: block.tool, path: block.path, content: subPatch, diff: subPatch }
	})
}

/** Get an array field from a parsed input object */
function getArrayField(input: Record<string, unknown> | undefined, field: string): string[] | undefined {
	if (!input) return undefined
	const value = input[field]
	if (Array.isArray(value)) return value.map(String)
	return undefined
}

function formatStructuredCommand(command: unknown): string {
	if (typeof command === "string") return command
	if (command && typeof command === "object" && !Array.isArray(command)) {
		const record = command as Record<string, unknown>
		if (typeof record.command === "string") {
			const args = Array.isArray(record.args) ? record.args.map(String) : []
			return args.length > 0 ? `${record.command} ${args.join(" ")}` : record.command
		}
	}
	return String(command)
}

function getCommandArrayField(input: Record<string, unknown> | undefined, field: string): string[] | undefined {
	if (!input) return undefined
	const value = input[field]
	if (Array.isArray(value)) return value.map(formatStructuredCommand)
	return undefined
}

/** Get a boolean field from a parsed input object */
function getBooleanField(input: Record<string, unknown> | undefined, field: string): boolean | undefined {
	if (!input) return undefined
	const value = input[field]
	if (typeof value === "boolean") return value
	return undefined
}

/**
 * Extract raw text output from an SDK tool's output.
 *
 * The SDK's run_commands tool returns `ToolOperationResult[]` where each
 * result has `{ query, result, success, error? }`. The `result` field
 * contains the raw terminal output as a string. If the output is already
 * a string, it is returned as-is. If it's an array of ToolOperationResult
 * objects, extract and join the text from each result.
 */
export function extractToolOutputText(output: unknown): string {
	if (output == null) return ""
	if (typeof output === "string") return output

	// Handle ToolOperationResult[] from SDK tools (run_commands, search_codebase, etc.)
	if (Array.isArray(output)) {
		const parts: string[] = []
		let sawEmptyResult = false
		for (const item of output) {
			if (typeof item === "string") {
				parts.push(item)
			} else if (typeof item === "object" && item !== null) {
				const record = item as Record<string, unknown>
				// ToolOperationResult has { query, result, success, error? }
				if ("result" in record && typeof record.result === "string" && record.result) {
					parts.push(record.result)
				} else if ("error" in record && typeof record.error === "string" && record.error) {
					parts.push(record.error)
				} else if (
					typeof record.query === "string" &&
					typeof record.success === "boolean" &&
					typeof record.result === "string"
				) {
					// A command that legitimately printed nothing (`git add -A`,
					// `mkdir`). Recognized as a ToolOperationResult so it must not
					// fall through to the JSON fallback below and leak the envelope
					// into the chat.
					sawEmptyResult = true
				}
			}
		}
		if (parts.length > 0 || sawEmptyResult) {
			return parts.join("\n")
		}
	}

	// Fallback for unknown structured output
	return JSON.stringify(output)
}

// ---------------------------------------------------------------------------
// MCP tool detection
// ---------------------------------------------------------------------------

/**
 * MCP tools created by `createMcpTools()` use `serverName__toolName` format
 * (double underscore separator). This function detects MCP tools and parses
 * the server name and tool name.
 *
 * Returns undefined if the tool name doesn't match the MCP naming convention.
 */
function parseMcpToolName(toolName: string): { serverName: string; toolName: string } | undefined {
	const separatorIndex = toolName.indexOf("__")
	if (separatorIndex <= 0) return undefined
	const serverName = toolName.substring(0, separatorIndex)
	const mcpToolName = toolName.substring(separatorIndex + 2)
	if (!mcpToolName) return undefined
	return { serverName, toolName: mcpToolName }
}

/**
 * Build a ClineAskUseMcpServer JSON payload for MCP tool calls.
 * This is what the webview's ChatRow expects when rendering MCP tool calls
 * (message.ask === "use_mcp_server" or message.say === "use_mcp_server").
 */
function buildMcpToolPayload(mcpInfo: { serverName: string; toolName: string }, input?: unknown): string {
	const parsedInput = parseToolInput(input)
	// Format arguments as a JSON string (matching classic ClineAskUseMcpServer.arguments)
	let argumentsStr: string | undefined
	if (parsedInput && Object.keys(parsedInput).length > 0) {
		argumentsStr = JSON.stringify(parsedInput, null, 2)
	} else if (typeof input === "string" && input.trim()) {
		argumentsStr = input
	}

	return JSON.stringify({
		type: "use_mcp_tool",
		serverName: mcpInfo.serverName,
		toolName: mcpInfo.toolName,
		arguments: argumentsStr,
	} satisfies ClineAskUseMcpServer)
}

function extractCommandText(input: unknown): string {
	if (Array.isArray(input)) {
		return input.map(formatStructuredCommand).join(" && ")
	}
	if (typeof input === "string") {
		return input
	}
	const parsedInput = parseToolInput(input)
	const commands = getCommandArrayField(parsedInput, "commands")
	return (
		commands?.join(" && ") ??
		(typeof parsedInput?.commands === "object" ? formatStructuredCommand(parsedInput.commands) : undefined) ??
		getStringField(parsedInput, "commands") ??
		(typeof parsedInput?.command === "string" ? formatStructuredCommand(parsedInput) : undefined) ??
		""
	)
}

/**
 * ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
 *
 * Detect the structured backgrounded-run envelope produced by the
 * `run_commands` background path (see
 * `vscode-run-commands-tool.ts:685-693`):
 *
 *   {
 *     "status": "running",
 *     "jobId": "cmd_mu8no3phxj5uf53n",
 *     "elapsedMs": <number>,
 *     "deadlineRemainingMs": <number>,
 *     "outputTruncated": <boolean>,
 *     "stdout": "..."
 *   }
 *
 * Returns true only when:
 *   - the output parses as a single JSON object,
 *   - `status === "running"`, and
 *   - `jobId` is a non-empty string.
 *
 * The detection is intentionally cheap and conservative — it
 * never throws and never matches anything that isn't the exact
 * envelope shape produced by the run_commands background
 * executor. Free-form tool output that happens to contain the
 * substring "status" will NOT match.
 *
 * This helper is the single producer-side authority for the
 * "the underlying CommandJob is non-terminal" claim that the
 * webview needs to render "Backgrounded" + keep the Cancel
 * affordance.
 */
/**
 * ACT-CLINEMM-BJCC-06 (W2/W3) — the MULTI-RESULT counterpart of
 * `isBackgroundedCommandOutput`.
 *
 * `run_commands` accepts SEVERAL commands in ONE tool call and the runtime
 * publishes one `ToolOperationResult` per command. `extractToolOutputText`
 * flattens that array into a single newline-joined string, after which the
 * whole-string envelope test can no longer recognise the ONE entry that is
 * still running — the joined text starts with the earlier command's output.
 * The live incident (ACT-CLINEMM-VP-01, ts 1797387848798) is exactly this
 * shape: a terminal `git commit` result followed by the running envelope for
 * `cmd_mxpib4jjdz1jzrpr`, presented as "Completed" while the managed job kept
 * running.
 *
 * The decision is therefore taken on the DATA SHAPE of every individual
 * result — a bare string entry directly, a `ToolOperationResult` entry on its
 * own `result` payload — never on the flattened text and never on provider or
 * tool naming. Conservative and cheap: a malformed entry contributes nothing.
 *
 * Returns the host job identity when one is found, so the caller never
 * re-parses.
 */
export function findBackgroundedCommandJob(output: unknown): string | undefined {
	const fromPayload = (payload: unknown): string | undefined => {
		if (typeof payload !== "string" || !isBackgroundedCommandOutput(payload)) {
			return undefined
		}
		const match = payload.match(/"jobId"\s*:\s*"([^"]+)"/)
		return match?.[1]
	}
	const direct = fromPayload(output)
	if (direct !== undefined) {
		return direct
	}
	if (!Array.isArray(output)) {
		return undefined
	}
	for (const item of output) {
		if (typeof item === "string") {
			const id = fromPayload(item)
			if (id !== undefined) {
				return id
			}
			continue
		}
		if (typeof item === "object" && item !== null) {
			const id = fromPayload((item as Record<string, unknown>).result)
			if (id !== undefined) {
				return id
			}
		}
	}
	return undefined
}

export function isBackgroundedCommandOutput(outputStr: string): boolean {
	if (!outputStr || typeof outputStr !== "string") {
		return false
	}
	const trimmed = outputStr.trim()
	if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) {
		return false
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(trimmed)
	} catch {
		return false
	}
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
		return false
	}
	const record = parsed as Record<string, unknown>
	return (
		record.status === "running" &&
		typeof record.jobId === "string" &&
		record.jobId.length > 0 &&
		record.jobId.startsWith("cmd_")
	)
}

/**
 * Build the Cline approval ask message for an SDK tool approval request.
 * Keeps approval prompts aligned with the SDK event translator so the webview
 * can render specialized rows (MCP, commands, subagents) instead of a generic
 * tool approval with missing context.
 */
export function buildToolApprovalAskMessage(toolName: string, input: unknown, ts: number, cwd?: string): ClineMessage {
	const mcpInfo = parseMcpToolName(toolName)
	if (mcpInfo) {
		return {
			ts,
			type: "ask",
			ask: "use_mcp_server",
			text: buildMcpToolPayload(mcpInfo, input),
			partial: false,
		}
	}

	if (toolName === "run_commands" || toolName === "execute_command") {
		return {
			ts,
			type: "ask",
			ask: "command",
			text: extractCommandText(input),
			partial: false,
		}
	}

	if (toolName === "spawn_agent") {
		const parsedInput = parseToolInput(input)
		const taskPrompt = getStringField(parsedInput, "task") ?? ""
		return {
			ts,
			type: "ask",
			ask: "use_subagents",
			text: JSON.stringify({
				prompts: [taskPrompt],
			} satisfies ClineAskUseSubagents),
			partial: false,
		}
	}

	return {
		ts,
		type: "ask",
		ask: "tool",
		text: JSON.stringify(toDisplaySayTool(sdkToolToClineSayTool(toolName, input), cwd)),
		partial: false,
	}
}

// ---------------------------------------------------------------------------
// Agent event translation
// ---------------------------------------------------------------------------

/**
 * Translate an SDK AgentEvent into ClineMessage(s).
 */
/**
 * Extract a compaction divider payload from a status notice's metadata.
 * Mirrors the CLI's parseCompactionNoticeMetadata
 * (apps/cli/src/tui/utils/compaction-status.ts). Returns undefined for
 * non-compaction status notices.
 */
export function parseCompactionNoticeMetadata(metadata: Record<string, unknown> | undefined): ClineCompactionInfo | undefined {
	if (!metadata || (metadata.phase !== "started" && metadata.phase !== "completed" && metadata.phase !== "skipped")) {
		return undefined
	}
	const kind = metadata.kind ?? metadata.reason
	if (kind !== "auto_compaction" && kind !== "manual_compaction") {
		return undefined
	}
	const mode = kind === "manual_compaction" ? "manual" : "auto"
	if (metadata.phase === "started") {
		return { status: "started", mode }
	}
	if (metadata.phase === "skipped") {
		return { status: "skipped", mode }
	}
	return {
		status: "completed",
		mode,
		tokensBefore: asFiniteNumber(metadata.tokensBefore),
		tokensAfter: asFiniteNumber(metadata.tokensAfter),
		messagesBefore: asFiniteNumber(metadata.messagesBefore),
		messagesAfter: asFiniteNumber(metadata.messagesAfter),
	}
}

function asFiniteNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

/**
 * ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4).
 *
 * The recovery states the runtime reports for an output-limit recovery.
 *
 *   retrying   — the runtime is continuing the task after a cut-off.
 *   recovered  — the recovery made progress and the task continues.
 *   escalating — the ordinary allowance is spent and the bounded
 *                autonomous escalation continues the task.
 *
 * Every state is NON-TERMINAL: the task keeps running, so the projection
 * must never read as a completion or a failure.
 */
export type OutputLimitRecoveryStatus = "retrying" | "recovered" | "escalating"

export interface OutputLimitRecoveryInfo {
	status: OutputLimitRecoveryStatus
	attempt?: number
	maxRetries?: number
}

/**
 * Extract the recovery state from a status notice's metadata.
 *
 * Returns undefined for anything that is not an output-limit recovery, so
 * every other notice keeps its existing projection.
 */
export function parseOutputLimitRecoveryMetadata(
	metadata: Record<string, unknown> | undefined,
): OutputLimitRecoveryInfo | undefined {
	if (!metadata || metadata.kind !== "max_tokens_recovery") {
		return undefined
	}
	const attempt = asFiniteNumber(metadata.attempt)
	const maxRetries = asFiniteNumber(metadata.maxRetries)
	const phase = typeof metadata.phase === "string" ? metadata.phase : undefined
	if (phase === "started") {
		return { status: "retrying", attempt, maxRetries }
	}
	if (phase === "recovered") {
		return { status: "recovered", attempt, maxRetries }
	}
	if (phase === "escalated") {
		return { status: "escalating", attempt, maxRetries }
	}
	return undefined
}

/**
 * Build the NON-TERMINAL status row that presents a recovery.
 *
 * The copy is the user-facing presentation of the recovery state; the
 * runtime's internal prose never reaches the transcript.
 */
function buildOutputLimitRecoveryMessage(recovery: OutputLimitRecoveryInfo, ts: number): ClineMessage {
	const ordinal = recovery.attempt ?? 0
	const limit = recovery.maxRetries ?? 0
	let text: string
	if (recovery.status === "recovered") {
		text = "Recovered · Continuing task"
	} else if (recovery.status === "escalating") {
		text = `Output limit reached · Continuing recovery ${ordinal}/${limit}`
	} else {
		text = `Output limit reached · Retrying ${ordinal}/${limit}`
	}
	return {
		ts,
		type: "say",
		say: "info",
		text,
		partial: false,
	}
}

/**
 * Status notices that are internal diagnostics with no user-facing copy — their
 * `message` is a slug, not prose. Only these are suppressed; an unlisted status
 * notice renders as an info row so it doesn't vanish silently. Keep in sync
 * with the `emitStatusNotice` call sites in
 * sdk/packages/core/src/extensions/context/compaction.ts (the compaction phase
 * slugs are handled above via parseCompactionNoticeMetadata instead).
 */
const INTERNAL_STATUS_NOTICES = new Set(["compaction-budget-adjusted"])

/** Build the say:"compaction" divider message for a compaction status payload. */
export function buildCompactionMessage(info: ClineCompactionInfo, ts: number): ClineMessage {
	return {
		ts,
		type: "say",
		say: "compaction",
		text: JSON.stringify(info),
		partial: false,
	}
}

/**
 * Finalize a dangling "started" compaction divider when the turn ends without
 * the completed/skipped notice (mid-compaction abort or error).
 *
 * This covers auto compaction (driven by turn events). Manual compaction runs
 * outside a turn, so SdkCompactionCoordinator.runCompaction finalizes its own
 * dangling divider in its catch block — if the terminal-state rules change
 * here, change them there too.
 */
function finalizeDanglingCompaction(
	state: MessageTranslatorState,
	messages: ClineMessage[],
	status: "cancelled" | "failed",
): void {
	const ts = state.takeOpenCompactionTs()
	if (ts === undefined) {
		return
	}
	messages.push(buildCompactionMessage({ status, mode: "auto" }, ts))
}

/**
 * Renders a turn failure: an api_req_started carrying the error, so the
 * request row shows it via ErrorRow instead of a spinner, then
 * ask:"api_req_failed" as the last message, so the webview offers recovery
 * (Retry, Buy Credits, Sign In). The error text is reshaped into the
 * ClineError JSON that ErrorRow parses to pick a special card, e.g. the
 * Cline provider's 402 `insufficient_credits` body.
 */
function pushTurnErrorRows(
	messages: ClineMessage[],
	state: MessageTranslatorState,
	error: { message?: string; status?: number; code?: string },
	errorClass?: ProviderErrorClass,
): void {
	const errorPayload = reshapeErrorForWebview(error, state.activeProviderId(), state.activeModelId(), errorClass)
	messages.push(
		{
			ts: state.nextTs(),
			type: "say",
			say: "api_req_started",
			text: JSON.stringify({ streamingFailedMessage: errorPayload } satisfies ClineApiReqInfo),
			partial: false,
		},
		{ ts: state.nextTs(), type: "ask", ask: "api_req_failed", text: errorPayload, partial: false },
	)
}

function translateAgentEvent(
	event: AgentEvent,
	state: MessageTranslatorState,
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	 * ENCLOSING session event's session identity.
	 *
	 * The inner agent event carries the usage counters; the enclosing
	 * session event carries the session identity. The identity is threaded
	 * in so the producer seam can bind the observation to the session that
	 * produced it.
	 */
	sessionEvent?: CoreSessionEvent,
): ClineMessage[] {
	const messages: ClineMessage[] = []

	switch (event.type) {
		case "content_start": {
			switch (event.contentType) {
				case "text": {
					// The SDK emits MULTIPLE content_start events for streaming text,
					// each carrying a chunk. The row must show the full text so far so
					// the webview updates it in place; showing only the chunk gives a
					// "flip book" effect where each update replaces the previous one.
					const ts = state.getStreamingTextTs()
					// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY-LIVE-RECON01: keep the
					// running total on the state so the done-handler fallback can
					// promote a still-partial streaming text row into a terminal
					// completion_result if content_end never arrives (the "stranded
					// partial" case).
					//
					// Upstream's `appendStreamingText(chunk, accumulated)` already
					// stores the running total (the source-reported `accumulated`
					// when present, otherwise the locally-appended chunk), so the
					// fork's separate seeding call is folded into it here.
					messages.push({
						ts,
						type: "say",
						say: "text",
						text: state.appendStreamingText(event.text ?? "", event.accumulated),
						partial: true,
					})
					break
				}
				case "reasoning": {
					// SDK reasoning content_start events are deltas. The webview renders
					// reasoning from `text`, so keep `text` and `reasoning` populated with
					// the accumulated content for smooth in-place streaming.
					const ts = state.getStreamingReasoningTs()
					const reasoning = state.appendStreamingReasoning(event.reasoning ?? "")
					messages.push({
						ts,
						type: "say",
						say: "reasoning",
						text: reasoning,
						reasoning,
						partial: true,
					})
					break
				}
				case "tool": {
					const toolName = event.toolName ?? "unknown"
					const input = event.input

					// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: no
					// candidate-clearing is needed — the `done` handler does not
					// synthesize a completion_result from prior text.

					if (state.isToolApprovalDenied(event.toolCallId)) {
						break
					}

					// Store tool context so content_end can use it
					// (content_end doesn't carry the input)
					state.setStreamingToolContext(toolName, event.toolCallId, input)
					const approvedToolMessageTs = state.consumeApprovedToolMessageTs(event.toolCallId)
					if (approvedToolMessageTs !== undefined) {
						state.setStreamingToolTs(approvedToolMessageTs)
					}

					// ask_question (and ask_followup_question) is NOT a visual tool row: the
					// SdkInteractionCoordinator services it and emits the proper ask:"followup"
					// message. Emitting a generic say:"tool" here would leave an orphan partial
					// row that never finalizes. Suppress it (the CLI does the same).
					if (toolName === "ask_question" || toolName === "ask_followup_question") {
						break
					}

					// The completion tool (attempt_completion / submit_and_exit) is handled specially:
					// it drives the green completion box. We emit say:"completion_result"
					// here (partial) and finalize it at content_end. Recording attemptCompletionSeen
					// makes the turn end in the "completed" phase ("Start New Task") rather than
					// "awaiting_followup".
					if (isCompletionTool(toolName)) {
						state.setAttemptCompletionSeen()
						const resultText = getCompletionResultText(input)
						messages.push({
							ts: state.getStreamingToolTs(),
							type: "say",
							say: "completion_result",
							text: resultText,
							partial: true,
						})
						break
					}

					// command tools use say="command" (not say="tool")
					// because the webview renders commands differently
					if (toolName === "run_commands" || toolName === "execute_command") {
						const commandText = extractCommandText(input)
						// ChatRow treats a command row as "executing" while the COMMAND_OUTPUT_STRING
						// marker is present in the text (and the row isn't yet completed). Include the
						// marker on the running row so it reflects the executing state. content_end
						// rebuilds the full text (command + marker + output) and sets commandCompleted.
						messages.push({
							ts: state.getStreamingToolTs(),
							type: "say",
							say: "command",
							text: `${commandText}\n${COMMAND_OUTPUT_STRING}`,
							partial: true,
						})
						break
					}
					// spawn_agent → rich subagent UI (SubagentStatusRow)
					// Emit say:"use_subagents" with prompts list, then say:"subagent"
					// with running status. Multiple parallel spawn_agent calls in the
					// same iteration are aggregated into a single status message.
					if (toolName === "spawn_agent") {
						const parsedInput = parseToolInput(input)
						const taskPrompt = getStringField(parsedInput, "task") ?? ""
						const callId = event.toolCallId ?? `spawn-${state.nextTs()}`
						state.addSpawnAgent(callId, taskPrompt)
						if (approvedToolMessageTs !== undefined) {
							state.setSpawnAgentPromptsTs(approvedToolMessageTs)
						}

						// Emit the combined prompts list (replaces itself on each new spawn_agent)
						const allPrompts = state.getSpawnAgentItems().map((e) => e.prompt)
						const approvalPayload: ClineAskUseSubagents = {
							prompts: allPrompts,
						}
						messages.push({
							ts: state.getSpawnAgentPromptsTs(),
							type: "say",
							say: "use_subagents" as ClineSay,
							text: JSON.stringify(approvalPayload),
							partial: true,
						})

						// Clear the generic streaming tool so it doesn't also emit say:"tool"
						state.clearStreamingTool()
						break
					}

					// MCP tools use serverName__toolName naming convention.
					// The webview renders MCP tool calls via say/ask="use_mcp_server"
					// with ClineAskUseMcpServer JSON, not generic say="tool".
					const mcpInfo = parseMcpToolName(toolName)
					if (mcpInfo) {
						const mcpPayload = buildMcpToolPayload(mcpInfo, input)
						messages.push({
							ts: state.getStreamingToolTs(),
							type: "say",
							say: "use_mcp_server" as ClineSay,
							text: mcpPayload,
							partial: true,
						})
						break
					}

					// All other tools → say="tool" with ClineSayTool JSON
					// apply_patch is intentionally NOT split per-file here: the streaming
					// (partial) row shows the whole patch, and the per-file split happens
					// only at content_end (see below), mirroring read_files. Splitting at
					// content_start would mint streaming ids that content_end cannot
					// reproduce for files ≥2, orphaning those partial rows (cline#9904).
					const sayTool = toDisplaySayTool(sdkToolToClineSayTool(toolName, input), state.currentCwd())
					messages.push({
						ts: state.getStreamingToolTs(),
						type: "say",
						say: "tool",
						text: JSON.stringify(sayTool),
						partial: true,
					})
					break
				}
			}
			break
		}

		case "content_update": {
			const updateToolName = event.toolName ?? state.getStreamingToolName()
			if (updateToolName === "run_commands" || updateToolName === "execute_command") {
				const update = event.update
				if (
					state.getStreamingToolName() !== updateToolName ||
					!update ||
					typeof update !== "object" ||
					Array.isArray(update) ||
					!("chunk" in update) ||
					typeof update.chunk !== "string" ||
					!update.chunk
				) {
					break
				}
				const output = state.appendStreamingCommandOutput(event.toolCallId, update.chunk)
				if (output === undefined) {
					break
				}
				messages.push({
					ts: state.getStreamingToolTs(),
					type: "say",
					say: "command",
					text: `${extractCommandText(state.getStreamingToolInput())}\n${COMMAND_OUTPUT_STRING}\n${output}`,
					partial: true,
				})
				break
			}

			// spawn_agent progress updates → emit say:"subagent" with live stats.
			// The SDK's spawn_agent tool may emit content_update events with
			// sub-agent progress (iterations, tool calls, usage). We translate
			// these into the ClineSaySubagentStatus format for the rich UI.
			if (updateToolName === "spawn_agent" && state.hasSpawnAgents()) {
				const callId = event.toolCallId ?? ""
				const entry = callId ? state.getSpawnAgent(callId) : undefined
				if (entry) {
					// Apply progress from the update payload if available
					const updateData = event.update as Record<string, unknown> | undefined
					if (updateData) {
						if (typeof updateData.toolCalls === "number") entry.toolCalls = updateData.toolCalls
						if (typeof updateData.inputTokens === "number") entry.inputTokens = updateData.inputTokens
						if (typeof updateData.outputTokens === "number") entry.outputTokens = updateData.outputTokens
						if (typeof updateData.totalCost === "number") entry.totalCost = updateData.totalCost
						if (typeof updateData.contextTokens === "number") entry.contextTokens = updateData.contextTokens
						if (typeof updateData.contextWindow === "number") entry.contextWindow = updateData.contextWindow
						if (typeof updateData.contextUsagePercentage === "number")
							entry.contextUsagePercentage = updateData.contextUsagePercentage
						if (typeof updateData.latestToolCall === "string") entry.latestToolCall = updateData.latestToolCall
					}
				}
				// Emit a running status update
				const status = state.buildSubagentStatus("running")
				messages.push({
					ts: state.getSpawnAgentStatusTs(),
					type: "say",
					say: "subagent" as ClineSay,
					text: JSON.stringify(status),
					partial: true,
				})
				break
			}

			// For all other tools, content_update is ignored — the
			// content_start message with partial=true is sufficient until
			// content_end finalizes it.
			break
		}

		case "content_end": {
			switch (event.contentType) {
				case "text": {
					const ts = state.clearStreamingText()
					const finalText = event.text ?? ""
					messages.push({
						ts,
						type: "say",
						say: "text",
						text: finalText,
						partial: false,
					})
					// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: no
					// candidate-tracking is needed any more — the `done` handler does
					// not synthesize a completion_result from prior text. The text row
					// remains in conversation history as a normal assistant row.
					break
				}
				case "reasoning": {
					const ts = state.clearStreamingReasoning()
					const reasoning = event.reasoning ?? ""
					messages.push({
						ts,
						type: "say",
						say: "reasoning",
						text: reasoning,
						reasoning,
						partial: false,
					})
					// Reasoning is presentation-only — it is NEVER promoted into a terminal
					// completion row. The only authority source for terminal-response
					// authority is the completion tool `content_end`; reasoning content
					// (whatever its audible intent) does not satisfy that. See
					// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01 for the
					// reasoning/text distinction and why reasoning must not be relabeled
					// as the user-facing terminal answer.
					break
				}
				case "media": {
					const media = event.media
					if (!media) {
						break
					}
					messages.push({
						ts: state.nextTs(),
						type: "say",
						say: "text",
						text: "",
						media: [media],
						partial: false,
					})
					break
				}
				case "tool": {
					const toolName = event.toolName ?? state.getStreamingToolName() ?? "unknown"
					if (state.isMismatchedStreamingCommand(toolName, event.toolCallId)) {
						break
					}

					// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: no
					// candidate-clearing needed — the `done` handler does not
					// synthesize a completion_result from prior text.

					if (state.checkDeniedToolApproval(event.toolCallId) || isKnownToolApprovalDenial(event.error)) {
						state.clearStreamingTool()
						break
					}

					// ask_question is serviced by the interaction coordinator (see content_start);
					// it produces no transcript row of its own, so its content_end is a no-op.
					if (toolName === "ask_question" || toolName === "ask_followup_question") {
						break
					}

					// spawn_agent → finalize the subagent entry and emit
					// say:"subagent" (completed/failed) + say:"subagent_usage".
					// When all spawn_agent calls in this iteration finish, the
					// final say:"subagent" has partial=false.
					if (toolName === "spawn_agent") {
						const callId = event.toolCallId ?? ""
						const entry = callId ? state.getSpawnAgent(callId) : undefined
						if (entry) {
							// Extract output stats from SpawnAgentOutput
							const output = event.output as Record<string, unknown> | undefined
							if (output) {
								entry.result = typeof output.text === "string" ? output.text : undefined
								const usage = output.usage as Record<string, unknown> | undefined
								if (usage) {
									if (typeof usage.inputTokens === "number") entry.inputTokens = usage.inputTokens
									if (typeof usage.outputTokens === "number") entry.outputTokens = usage.outputTokens
								}
							}
							if (event.error) {
								entry.status = "failed"
								entry.error = event.error
							} else {
								entry.status = "completed"
							}
						}

						// Determine overall status — all done when every entry is completed/failed
						const items = state.getSpawnAgentItems()
						const allDone = items.every((e) => e.status === "completed" || e.status === "failed")
						const hasFailed = items.some((e) => e.status === "failed")
						const overallStatus: ClineSaySubagentStatus["status"] = allDone
							? hasFailed
								? "failed"
								: "completed"
							: "running"

						const status = state.buildSubagentStatus(overallStatus)
						messages.push({
							ts: state.getSpawnAgentStatusTs(),
							type: "say",
							say: "subagent" as ClineSay,
							text: JSON.stringify(status),
							partial: !allDone,
						})

						// When all done, emit subagent_usage for cost accounting
						if (allDone) {
							const usagePayload: ClineSubagentUsageInfo = {
								source: "subagents",
								tokensIn: items.reduce((acc, e) => acc + (e.inputTokens || 0), 0),
								tokensOut: items.reduce((acc, e) => acc + (e.outputTokens || 0), 0),
								cacheWrites: 0,
								cacheReads: 0,
								cost: items.reduce((acc, e) => acc + (e.totalCost || 0), 0),
							}
							messages.push({
								ts: state.nextTs(),
								type: "say",
								say: "subagent_usage" as ClineSay,
								text: JSON.stringify(usagePayload),
								partial: false,
							})
						}

						// Don't clear the generic streaming tool — spawn_agent
						// didn't use it (we cleared it at content_start)
						break
					}

					// Completion tool (attempt_completion / submit_and_exit) → finalize the green
					// completion box. The partial say:"completion_result" was emitted at
					// content_start; here we emit the non-partial version.
					if (isCompletionTool(toolName)) {
						const storedInput = state.getStreamingToolInput()
						const ts = state.clearStreamingTool()
						const resultText = getCompletionResultText(storedInput)
						// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
						// (C9C10CDAP01) — COMMIT-DRIVEN authority publication.
						//
						// The `isAuthoritativelyCompletedResult` marker is the
						// webview's PRIMARY authority for "this row IS a terminal
						// completion" (see
						// `webview-ui/src/components/chat/terminalReportFraming.ts`).
						//
						// It used to be stamped HERE — at publication time — and
						// C9C10SCR01 retracted it later when the Elm authority
						// rejected the completion. That was retrospective: the
						// marker was PUBLISHED before the turn-end C10
						// completion-commit barrier decided whether the task may
						// actually commit. The invariant is TEMPORAL — an
						// authoritative completion must never be PUBLISHED before
						// its C10 commit — and a later corrective update cannot
						// establish it, because the webview receives the
						// publication and the retraction as separate messages
						// over an event-based channel and can render the first
						// one before the second arrives.
						//
						// So the LIVE path no longer stamps the marker. The
						// marker is published by the C10 COMMIT itself (the
						// coordinator's `promoteCompletionAuthorityMarker` seam),
						// which re-publishes THIS row with the same `ts` and the
						// marker ADDED. Both C10 paths (immediate and deferred)
						// promote the row.
						//
						// The RESTORATION path is unchanged: it passes an
						// explicit `isAuthoritativeCompletion` bit, so a persisted
						// COMMITTED completion keeps its marker (reopening a
						// finished task still shows the "Completed" badge) and a
						// persisted HELD attempt still omits it. That distinction
						// is read from the persisted runtime-control marker, not
						// from message ordering.
						const eventAuthority = (event as AgentEvent & { isAuthoritativeCompletion?: boolean })
							.isAuthoritativeCompletion
						// LIVE (no explicit bit): no marker — the C10 commit
						// publishes it. RESTORATION (explicit bit): the persisted
						// held-vs-committed distinction is honoured as before.
						const isAuthoritativeCompletion = eventAuthority === true
						// Finalize the say:"completion_result" (non-partial)
						// This renders the green completion box.
						messages.push({
							ts,
							type: "say",
							say: "completion_result",
							text: resultText,
							partial: false,
							// ACT-CLINEMM-TERMINAL-REPORT-COMPLETION-FRAMING01-CORRECTION01:
							// immutable per-message identity for "this row WAS a
							// terminal completion". Stamped at the single canonical
							// completion publication seam (the attempt_completion /
							// submit_and_exit content_end). Survives phase flips
							// (resume / retry / follow-up / compaction) so the
							// webview can key on a stable marker rather than the
							// mutable task-level TurnState.phase.
							//
							// ACT-CLINEMM-TERMINAL-REPORT-CARDINALITY-REPAIR01 (TRCR01):
							// HELD completion attempts (those followed by a
							// runtime-control completion_continuation_control user
							// message in the persisted transcript) omit this marker
							// so the per-row terminalReportFraming primary-marker
							// path renders the held summary without the "Completed"
							// badge. The summary text is still preserved (historical
							// activity, ACT §1.4). The held-vs-committed distinction
							// is read from the persisted runtime-control marker, not
							// from message ordering.
							//
							// ACT-CLINEMM-P0-C9-C10-STATECHART-CAUSAL-REPAIR01-CORRECTION01
							// (C9C10CDAP01): on the LIVE path this is always
							// omitted — the C10 commit publishes the authority.
							...(isAuthoritativeCompletion ? { isAuthoritativelyCompletedResult: true } : {}),
						})
						// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY-LIVE-RECON01: a
						// finalized completion_result is the canonical terminal-response
						// surface — record it so the session-event coordinator can promote
						// the turn to "completed" (it checks this flag in addition to
						// wasAttemptCompletionSeen). HELD attempts also set this
						// (the live translator's in-memory TurnState.phase tracker
						// still reflects the held attempt's local completion for
						// the live session — the TRCR01 repair only affects the
						// persisted-row marker that drives reopen rendering).
						state.setTerminalResponseCommittedThisTurn()
						// Only the say:"completion_result" is emitted (the green box). No
						// ask:"completion_result" is produced — the webview's footer/buttons read
						// the authoritative TurnState (phase "completed") rather than the message
						// tail, so the completion UI is immune to trailing bookkeeping events such as
						// the usage say:"api_req_started" that arrives between content_end and done.
						break
					}

					// command tools finalize as say="command" with commandCompleted=true.
					// We keep the same timestamp to replace the streaming partial command row
					// in-place, so it doesn't disappear (command_output rows are filtered out
					// by combineCommandSequences in the chat pipeline).
					if (toolName === "run_commands" || toolName === "execute_command") {
						// ACT-CLINEMM-ALM-05-C8 (R1) — terminal replays must not mint a
						// second `say:"command"` row. Keyed by the trusted occurrence
						// identity (`toolCallId`), scoped to this translator state and
						// cleared by the per-iteration/turn lifecycle. A genuinely NEW
						// occurrence carries a different id and is unaffected.
						if (state.isCommandTerminalSettled(event.toolCallId)) {
							break
						}
						const storedInput = state.getStreamingToolInput()
						const commandText = extractCommandText(storedInput)
						const outputStr = event.error ? `Error: ${event.error}` : extractToolOutputText(event.output)
						const ts = state.clearStreamingTool()
						// ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
						// Detect the backgrounded-run envelope
						//   { status: "running", jobId: "cmd_..." }
						// produced by the run_commands background path
						// (vscode-run-commands-tool.ts:685-693). When the
						// envelope is present, the underlying CommandJob
						// remains alive — commandCompleted MUST be false and
						// commandExecutionDisposition MUST be "backgrounded"
						// so the webview can render "Backgrounded" + keep the
						// Cancel affordance. Without this distinction the
						// card would falsely claim "Completed" and the user
						// would lose Cancel control over a still-running
						// process.
						// ACT-CLINEMM-BJCC-06 (W2/W3): the envelope is detected on
						// the DATA SHAPE of every individual operation result, not
						// only on the flattened text. A multi-command tool call
						// whose LAST command is still running published a joined
						// string that the whole-string test could not recognise,
						// so the row was stamped terminal ("Completed") while the
						// managed job was still alive.
						const isBackgroundedEnvelope =
							isBackgroundedCommandOutput(outputStr) || findBackgroundedCommandJob(event.output) !== undefined
						// ACT-CLINEMM-REJECTED-COMMAND-PRESENTATION-TRUTH01:
						// Preserve the runtime's lifecycle disposition verbatim.
						// The webview (ChatRow / CommandOutputRow) reads this
						// field to choose between approval-pending wording,
						// executed-completed wording, and rejected-not-executed
						// wording. ABSENT for producers that pre-date the field;
						// we MUST NOT default to either value (per the §18
						// "no synthesis" rule).
						let commandExecutionDisposition: "executed" | "rejected_before_execution" | "backgrounded" | undefined
						if (isBackgroundedEnvelope) {
							// Backgrounded wins over the runtime-stamped
							// disposition — the tool DID execute but did
							// NOT terminate, so "backgrounded" is the
							// truthful label for the lifecycle.
							commandExecutionDisposition = "backgrounded"
						} else if (
							event.executionDisposition === "executed" ||
							event.executionDisposition === "rejected_before_execution"
						) {
							commandExecutionDisposition = event.executionDisposition
						} else {
							commandExecutionDisposition = undefined
						}
						// ACT-CLINEMM-ALM-05-C5 (W1): the TRUSTED policy-refusal
						// classification is the SAME existing carrier the
						// generic tool route consumes — the runtime-written
						// typed value the adapter already decoded strictly
						// (`event.policyRefusal`). It is projected here so a
						// GENUINELY policy-refused command keeps its class
						// instead of collapsing into an ordinary pre-execution
						// rejection. It is never inferred from the free-text
						// `error` body, the command text or the output; absent
						// for a genuine operator decline, a tool failure, a
						// cancellation and a success, which therefore keep
						// their existing presentation.
						const trustedPolicyRefused = event.policyRefusal !== undefined
						messages.push({
							ts,
							type: "say",
							say: "command",
							text: outputStr ? `${commandText}\n${COMMAND_OUTPUT_STRING}\n${outputStr}` : commandText,
							partial: false,
							...(trustedPolicyRefused ? { policyRefused: true } : {}),
							// ACT-CLINEMM-BACKGROUND-COMMAND-LIFECYCLE-OWNERSHIP01:
							// Backgrounded tool results are NON-terminal
							// from the underlying-CommandJob perspective.
							// Setting commandCompleted:false here is the
							// single producer-side repair that lets the
							// webview render the truthful "Backgrounded"
							// pill and keep the Cancel affordance.
							commandCompleted: !isBackgroundedEnvelope,
							...(commandExecutionDisposition !== undefined ? { commandExecutionDisposition } : {}),
						})
						// ACT-CLINEMM-ALM-05-C8 (R1) — this occurrence's terminal
						// row is now committed; record settlement so a same-occurrence
						// re-delivery cannot mint a second one.
						state.markCommandTerminalSettled(event.toolCallId)
						break
					}

					// MCP tools → finalize as say="use_mcp_server" + say="mcp_server_response"
					// The classic extension emits:
					//   1. say/ask: "use_mcp_server" (tool call display with args)
					//   2. say: "mcp_server_request_started" (spinner)
					//   3. say: "mcp_server_response" (tool output)
					// In the SDK path, by content_end the tool has already executed,
					// so we emit the finalized tool call + response together.
					const mcpInfoEnd = parseMcpToolName(toolName)
					if (mcpInfoEnd) {
						const storedMcpInput = state.getStreamingToolInput()
						const mcpTs = state.clearStreamingTool()
						const mcpPayload = buildMcpToolPayload(mcpInfoEnd, storedMcpInput)

						// Finalize the use_mcp_server message (non-partial)
						messages.push({
							ts: mcpTs,
							type: "say",
							say: "use_mcp_server" as ClineSay,
							text: mcpPayload,
							partial: false,
						})

						// Emit the MCP server response with the tool output
						const mcpOutputStr = event.error ? `Error: ${event.error}` : extractToolOutputText(event.output)
						if (mcpOutputStr) {
							messages.push({
								ts: state.nextTs(),
								type: "say",
								say: "mcp_server_response" as ClineSay,
								text: mcpOutputStr,
								partial: false,
							})
						}
						break
					}

					// All other tools → finalize the say="tool" message
					// Use the stored input from content_start since content_end
					// doesn't carry the input (S6-24 fix)
					const storedInput = state.getStreamingToolInput()
					const ts = state.clearStreamingTool()

					// Special handling: read_files may read multiple files in one tool call.
					// Emit one readFile UI message per file so the tool group summary and
					// list reflect what was actually read.
					if (toolName === "read_files" || toolName === "read_file") {
						const parsedInput = parseToolInput(storedInput)
						const fileReads = extractFileReads(parsedInput)
						if (fileReads.length > 1) {
							const cwd = state.currentCwd()
							fileReads.forEach((fileRead, index) => {
								const sayTool: ClineSayTool = {
									tool: "readFile",
									path: fileRead.path,
									...readLineRangeFields(fileRead),
								}
								messages.push({
									ts: index === 0 ? ts : state.nextTs(),
									type: "say",
									say: "tool",
									text: JSON.stringify(toDisplaySayTool(sayTool, cwd)),
									partial: false,
								})
							})
							break
						}
					}

					// apply_patch may edit multiple files in one call. Emit one tool
					// message per file so each diff row shows only that file's changes
					// instead of the whole multi-file patch (cline#9904). Single-file
					// patches fall through to the single-message path below.
					if (toolName === "apply_patch" && !event.error) {
						const patch = getApplyPatchString(storedInput)
						const perFileTools = patch ? splitApplyPatchByFile(patch) : []
						if (perFileTools.length > 1) {
							const cwd = state.currentCwd()
							perFileTools.forEach((sayTool, index) => {
								messages.push({
									ts: index === 0 ? ts : state.nextTs(),
									type: "say",
									say: "tool",
									text: JSON.stringify(toDisplaySayTool(sayTool, cwd)),
									partial: false,
								})
							})
							break
						}
					}

					const sayTool = toDisplaySayTool(sdkToolToClineSayTool(toolName, storedInput), state.currentCwd())
					// ACT-CLINEMM-ALM-05-C1 (R3): a TRUSTED policy refusal is its own
					// presentation class. The classification comes ONLY from the
					// runtime-written typed value the adapter already decoded
					// strictly (`event.policyRefusal`); it is never inferred from the
					// free-text `error` string. Absent for a genuine operator
					// decline, a tool failure and a cancellation, which therefore
					// keep their existing presentation.
					const trustedPolicyRefused = event.policyRefusal !== undefined
					if (event.error) {
						messages.push({
							ts,
							type: "say",
							say: "tool",
							text: JSON.stringify(sayTool),
							partial: false,
							...(trustedPolicyRefused ? { policyRefused: true } : {}),
						})
						// Also push an error message
						messages.push({
							ts: state.nextTs(),
							type: "say",
							say: "error",
							text: event.error,
							partial: false,
						})
					} else {
						messages.push({
							ts,
							type: "say",
							say: "tool",
							text: JSON.stringify(sayTool),
							partial: false,
						})
					}
					break
				}
			}
			break
		}

		case "iteration_start": {
			// New iteration — reset streaming state for the new turn
			state.reset()

			// Emit an api_req_started message before each API request so the
			// webview shows its request spinner and cost display.
			messages.push({
				ts: state.nextTs(),
				type: "say",
				say: "api_req_started",
				text: JSON.stringify({
					request: undefined, // Will be filled in by usage event
				} satisfies ClineApiReqInfo),
				partial: false,
			})
			break
		}

		case "iteration_end": {
			// Iteration ended — no specific message needed
			break
		}

		case "notice": {
			// Status notices carry structured runtime progress. Compaction ones
			// become a live divider row that is updated in place from "started" to
			// its terminal state; the known-internal ones are diagnostics with no
			// user-facing copy, so drop them explicitly. Any other status notice
			// falls through to the info row below so a future one surfaces (as its
			// raw slug) instead of silently vanishing.
			if (event.noticeType === "status") {
				const compaction = parseCompactionNoticeMetadata(event.metadata)
				if (compaction) {
					const ts =
						compaction.status === "started"
							? state.beginCompaction()
							: (state.takeOpenCompactionTs() ?? state.nextTs())
					messages.push(buildCompactionMessage(compaction, ts))
					break
				}
				// ACT-CLINEMM-OUTPUT-LIMIT-RECOVERY-01 (W4).
				//
				// A recoverable output-limit exhaustion is a NON-TERMINAL
				// status: the task keeps running. It is projected as its
				// own status row, so the runtime's internal prose never
				// reaches the transcript.
				//
				// A recovery that is EXHAUSTED or otherwise unavailable is
				// NOT projected here: it reaches the transcript as the
				// runtime's terminal error, which is the only terminal
				// presentation.
				const recovery = parseOutputLimitRecoveryMetadata(event.metadata)
				if (recovery) {
					messages.push(buildOutputLimitRecoveryMessage(recovery, state.nextTs()))
					break
				}
				if (INTERNAL_STATUS_NOTICES.has(event.message ?? "")) {
					break
				}
			}

			// Non-status agent notices (and unrecognized status notices) are informational
			messages.push({
				ts: state.nextTs(),
				type: "say",
				say: "info",
				text: event.message ?? "",
				partial: false,
			})
			break
		}

		case "usage": {
			// Usage events carry token counts. The webview reads them from an
			// api_req_started message's ClineApiReqInfo, so emit a follow-up
			// api_req_started update carrying the usage data for cost display.
			const usageEvent = normalizeUsageEvent(event)
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// AUTHORITATIVE session/task identity of the usage observation.
			//
			// The identity is bound at the producer seam from the host's
			// authoritative task identity, and the session event's own
			// sessionId is preferred when it is present — the event IS the
			// observation, so its own identity is the strongest evidence.
			//
			// When the identity cannot be established the observation is
			// recorded with NO identity rather than with an invented one, so
			// the export's join fails closed and the usage is never
			// attributed to an arbitrary incident.
			const eventSessionId = sessionEvent ? readSessionEventId(sessionEvent) : undefined
			const taskIdentity = state.activeTaskIdentity()
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): THE
			// ACTIVE TASK IDENTITY IS NEVER ATTACHED TO A CONFLICTING
			// OBSERVATION.
			//
			// The event's OWN session identity is the strongest evidence about
			// the observation's session. When it CONFLICTS with the active
			// session identity, the observation belongs to a DIFFERENT
			// session: attaching the active task identity to it would label a
			// foreign session's usage with the active task's identity, and the
			// export's identity join would then attribute it to the active
			// task's incident.
			//
			// The producer therefore FAILS CLOSED on a conflict: it binds
			// NEITHER identity, so the observation carries no session/task
			// identity and the export's join admits it to no incident. The
			// observation is still recorded — losing the observation would hide
			// real usage — but it is recorded UNBOUND.
			const sessionIdentityConflicts =
				eventSessionId !== undefined && taskIdentity.sessionId !== undefined && eventSessionId !== taskIdentity.sessionId
			const usageSessionId = sessionIdentityConflicts ? undefined : (eventSessionId ?? taskIdentity.sessionId)
			const usageTaskId = sessionIdentityConflicts ? undefined : taskIdentity.taskId
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
			// RETAINED USAGE EVIDENCE seam.
			//
			// The ordinary incident export reads the usage evidence from the
			// retained source, so it must be recorded HERE — at the producer
			// that observes the usage event — and NOT reconstructed later from
			// a downstream representation that has already discarded it.
			//
			// The attempt's OWN identity is bound here, at the producer, so
			// the export can join the usage to its incident by IDENTITY rather
			// than by an unrelated chronological position.
			recordRetainedCacheUsage({
				observation: {
					tokensIn: usageEvent.tokensIn,
					tokensOut: usageEvent.tokensOut,
					cacheWrites: usageEvent.cacheWrites,
					cacheReads: usageEvent.cacheReads,
					cost: usageEvent.totalCost,
					// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02):
					// the provider's INCLUSIVE total, carried so the consumer
					// never has to reconstruct it from the disjoint buckets.
					totalInputTokens: usageEvent.totalInputTokens,
				},
				identity: {
					// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02):
					// the AUTHORITATIVE session/task identity, bound at the
					// producer that observes the usage event.
					//
					// The export's join MUST fail closed on insufficient
					// identity: a record with no session/task identity is
					// never attributed to an arbitrary incident. The identity
					// comes from the session event that carried the usage,
					// not from a chronological position in the ring.
					sessionId: usageSessionId,
					taskId: usageTaskId,
					// The receipt identity is the DUPLICATE-CONSERVATION key.
					// It is bound at the producer that observes the usage
					// event, so a retried attempt with a distinct receipt
					// stays visible and the same usage recorded twice is
					// counted once.
					//
					// The usage event carries NO provider request identity of
					// its own, so the receipt is minted HERE, at the
					// producer, from the message timestamp that is unique
					// within the translator's monotonic sequence. An
					// identity is never invented from an unrelated
					// chronological position, and an absent receipt is
					// never invented at all.
					//
					// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02):
					// a minted observation id is NOT a provider usage receipt.
					//
					// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03):
					// the DEDUPLICATION QUALIFICATION IS STATED HONESTLY.
					//
					// This id is an OBSERVATION id: it identifies one recorded
					// usage observation inside this translator's monotonic
					// sequence. It is NOT:
					//
					//   - a PHYSICAL-ATTEMPT identity — the runtime does not
					//     expose the physical attempt that produced the usage
					//     here, so two physical attempts that produced
					//     identical usage are indistinguishable; and
					//   - a REPLAY-STABLE provider receipt — a provider that
					//     replays the same usage would mint a DIFFERENT id, so
					//     a replayed usage is NOT deduplicated by this key.
					//
					// The key therefore deduplicates only RE-RECORDING of the
					// same observation within this producer. Both unavailable
					// identities are DISCLOSED rather than papered over.
					receiptId: `usage-${state.nextTs()}`,
					timestamp: Date.now(),
				},
			})
			const apiReqInfo: ClineApiReqInfo = {
				tokensIn: usageEvent.tokensIn,
				tokensOut: usageEvent.tokensOut,
				cacheWrites: usageEvent.cacheWrites,
				cacheReads: usageEvent.cacheReads,
				cost: usageEvent.totalCost,
				// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
				// provider's INCLUSIVE total travels to the header projection,
				// so the share is computed against the real denominator.
				...(usageEvent.totalInputTokens !== undefined ? { totalInputTokens: usageEvent.totalInputTokens } : {}),
			}
			messages.push({
				ts: state.nextTs(),
				type: "say",
				say: "api_req_started",
				text: JSON.stringify(apiReqInfo),
				partial: false,
			})
			break
		}

		case "done": {
			// Agent turn is complete. Footer/buttons come from the authoritative TurnState the
			// session-event coordinator sets on turn end (completed when the completion tool was
			// used this turn, otherwise awaiting_followup) — never from the message tail.
			// A compaction divider still open here means the turn was aborted mid-compaction.
			finalizeDanglingCompaction(state, messages, "cancelled")

			// ACT-CLINEMM-TURN-OWNERSHIP-CLOSURE-01 (TOC01): PRESERVE the
			// INTERRUPTION classification.
			//
			// The runtime dispatches `done` with `reason: "aborted"` when a
			// run is interrupted (the adapter maps the aborted finish status
			// to that reason). The `done` case below handled `reason ===
			// "error"` and `reason === "completed"` and had NO branch for
			// `"aborted"`, so the interruption was DROPPED here: the
			// coordinator could not tell "the agent yielded to the
			// operator" from "the runtime abandoned the run", and committed
			// the USER-OWNED `awaiting_followup` phase ("Your turn") for
			// the latter -- the false handoff.
			//
			// Recording it here is the minimal change that restores the
			// classification at the authority that owns the phase decision.
			// It is scoped to the turn exactly like `errorSeen`.
			// The flag is ASSIGNED (not merely set) so it always describes
			// THIS `done` event exactly: an interrupted turn is `true`, every
			// other termination reason is `false`. A stale `true` left over
			// from an earlier turn could otherwise mis-classify a genuine
			// user-owned yield.
			// ACT-CLINEMM-OPD-01-C3: the terminal event's OWN execution-run
			// identity travels with the interruption classification. The
			// coordinator binds it to the accepted transition; a `done` event
			// that carries no identity supplies none (never a guess).
			const interruptionRunId = (event as { runId?: unknown }).runId
			// ACT-CLINEMM-OPD-03-C3 — the runtime's OWN committed applied-stop
			// fact travels on the SAME terminal event. It is captured here
			// (validated structurally, never inferred) so the coordinator can
			// decide the lifecycle from runtime facts with diagnostics OFF.
			const interruptionAppliedStop = readAppliedStopRecord((event as { appliedStop?: unknown }).appliedStop)
			state.setTurnInterrupted(
				event.reason === "aborted",
				typeof interruptionRunId === "string" ? interruptionRunId : undefined,
				interruptionAppliedStop,
			)

			// A turn can terminate with done(reason:"error") without a separate
			// "error" event: a Hub-hosted (cloud) session forwards only the run's
			// terminal result, whose text is the failure message. Record the
			// error outcome so turn end resolves to the "error" phase (Retry /
			// Start New Task), and render the failure unless an "error" event
			// already did.
			if (event.reason === "error" && !state.wasErrorSeen() && !state.isSuppressedToolApprovalDenial(event.text)) {
				state.clearTurnFinalText()
				state.setErrorSeen()
				pushTurnErrorRows(messages, state, { message: event.text || undefined })
			} else if (event.reason === "error") {
				state.setErrorSeen()
			}

			// Terminal-response authority is set ONLY at the completion tool
			// `content_end` (canonical `say:"completion_result"` /
			// `plan_completion_result` row). The `done` handler does NOT synthesize
			// a `completion_result` from prior assistant text — that pathway was the
			// bug class the LIVE screenshot witness identified (relabeling debugging
			// content as a terminal answer).
			//
			// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: recon of
			// `sdk/packages/agents/src/agent-runtime.ts:1313-1327` shows the
			// `text → done, no tool` path is only reachable when the agent runtime
			// has no `completesRun` tool registered (i.e. `requireCompletionTool
			// === false`) OR the team `completionGuard` returns undefined. In both
			// cases the loop ends because the runtime's session-termination fallback
			// fires, NOT because the agent declared completion. The runtime echoes
			// the last assistant text into `done.text` regardless of canonical
			// completion (per `sdk/packages/agents/src/agent-runtime.ts:3334-3336`
			// and `local-runtime-host.ts:2010-2014` which describes this exact
			// fallback). Promoting that text to `completion_result` would relabel
			// session-termination-without-completion as canonical completion — the
			// same epistemic shape as the original bug, just visually relabeled.
			//
			// The factory reviewer's HALT_NONTOOL_TERMINAL_AUTHORITY_NOT_PROVEN
			// verdict applies here. The only authority source is the completion
			// tool `content_end`; the `done` handler does NOT synthesize a
			// terminal row. `attemptCompletionSeen === false` at `done` means
			// either:
			//   (1) the session/run terminated without an explicit terminal
			//       declaration (runtime-owned, runtime keeps turn ownership); or
			//   (2) the completion tool was registered but not invoked yet (the
			//       agent decided to stop without calling it).
			// Both are runtime-owned terminal states: the prior intermediate
			// content stays in conversation history as a normal assistant row;
			// no green completion box is synthesized; `terminalResponseCommitted
			// ThisTurn` stays false; the coordinator refuses the awaiting_followup
			// promotion. The user CAN still send a follow-up
			// (`turnState.phase === "streaming"` is preserved by NOT calling
			// `setTurnPhase`, so `turnAllowsFollowup()` returns true and
			// `allowsQueuedSubmit()` is true — the message is routed via
			// `sendToActiveSession(..., shouldQueue=true)` and the
			// `pendingPromptsController` drains on the next non-error finish).
			if (event.reason === "completed" && !state.wasAttemptCompletionSeen()) {
				// No canonical authority source. Do NOT synthesize a completion
				// row from `done.text` or from prior assistant text. The prior
				// text (if any) remains in conversation history. The flag stays
				// false. The coordinator's `wasTerminalResponseCommittedThisTurn`
				// gate refuses the awaiting_followup / completed promotion.
			} else {
				// CRA03 (attempt_completion seen): the terminal completion_result was
				// already committed at the completion tool's content_end. If we got here
				// without one, that means content_end never arrived for the completion
				// tool — record the incomplete terminal response so the coordinator
				// refuses to promote to "completed" (which would render a bogus green
				// box). The flag is left false; the CRA03-coord test pins the
				// coordinator-side refusal.
			}
			break
		}

		case "error": {
			// Recoverable errors are in-run notices, not turn outcomes: the
			// MistakeTracker emits one for every recorded mistake (e.g.
			// "1 tool call(s) failed: [run_commands] ..." when a plan-mode
			// guard-blocked command was the turn's only tool call) and the run
			// keeps going. Treating them as terminal put turns that afterwards
			// completed cleanly into the "error" phase (Retry / Start New Task)
			// and cleared the pending completion retag — which broke the
			// plan→act toggle's auto-continue on a presented plan. The turn's
			// outcome is decided by how it actually ends (done/error), so keep
			// these out of the chat: any tool failure involved is already shown
			// inline on its tool row, and provider-failure telemetry already
			// ignores recoverable events for the same reason.
			if (event.recoverable) {
				Logger.warn(`[MessageTranslator] Recoverable agent error (run continues): ${event.error?.message ?? event.error}`)
				break
			}

			finalizeDanglingCompaction(state, messages, "failed")
			// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: no
			// candidate to clear — the `done` handler does not synthesize a
			// completion_result from prior text.
			if (state.isSuppressedToolApprovalDenial(event.error)) {
				break
			}

			// Record the error outcome so turn end resolves to the "error" phase
			// (footer shows Retry / Start New Task) instead of awaiting_followup.
			state.setErrorSeen()

			// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork emitted the
			// `api_req_started` (with `streamingFailedMessage`) and the
			// `ask:"api_req_failed"` rows INLINE here; upstream factored that
			// exact pair into `pushTurnErrorRows()` (which also forwards the
			// provider-error CLASS so the reshaping stays in one authority).
			//
			// Keeping BOTH forms emitted the same two rows TWICE — the webview
			// rendered a duplicated error card and the "api_req_failed is the
			// LAST message" invariant was broken (a duplicate `api_req_started`
			// followed the recovery ask). The single authority is
			// `pushTurnErrorRows`; the inline pushes are removed.
			//
			// The error object from the SDK is a standard JS Error. Its
			// `message` may contain JSON from the API (e.g. Cline provider's
			// 402 response with `code: "insufficient_credits"`).
			// `pushTurnErrorRows` reshapes it into the ClineError-serialized
			// format the webview expects so ErrorRow can render the correct
			// UI (Buy Credits button, etc.).
			//
			// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY-LIVE-RECON01: api_req_failed is the
			// canonical ABNORMAL terminal response surface. Record it so the
			// session-event coordinator can promote the turn to "error" with terminal
			// authority (it already keys off wasErrorSeen(); the flag is the
			// second half of the invariant for symmetry with the success path).
			state.setTerminalResponseCommittedThisTurn()
			pushTurnErrorRows(messages, state, event.error, event.errorClass)
			break
		}

		default: {
			// Log unhandled event types for debugging
			Logger.warn(`[MessageTranslator] Unhandled agent event type: ${(event as AgentEvent).type}`)
			break
		}
	}

	return messages
}

// ---------------------------------------------------------------------------
// Core session event translation
// ---------------------------------------------------------------------------

/**
 * Translate an SDK CoreSessionEvent into a TranslationResult.
 *
 * This is the primary entry point for event translation. It handles
 * both top-level session events (chunk, ended, status) and nested
 * agent events.
 */
export function translateSessionEvent(event: CoreSessionEvent, state: MessageTranslatorState): TranslationResult {
	const result: TranslationResult = {
		messages: [],
		sessionEnded: false,
		turnComplete: false,
	}

	switch (event.type) {
		case "chunk": {
			// Raw chunk events from the session stream.
			// IMPORTANT: We do NOT emit these as text messages. The SDK sends
			// raw model output (which may contain JSON, tool call fragments, etc.)
			// as chunk events. The structured agent_event system (content_start,
			// content_update, content_end) is the proper way to get displayable
			// content. Emitting raw chunks would show JSON like
			// {"type":"iteration_start",...} in the webview.
			//
			// The chunk events are useful for logging but should not be
			// displayed to the user.
			break
		}

		case "agent_event": {
			// Sub-agent events should NOT produce ClineMessages in the main chat.
			// The sub-agent's work is represented by the parent's spawn_agent tool
			// events (content_start/update/end), which we translate into the rich
			// SubagentStatusRow UI. Without this filter, every sub-agent tool call,
			// text output, iteration, and usage event floods the main chat.
			const agentEvent = event.payload.event
			const isToolLifecycleEvent =
				agentEvent.type === "content_start" || agentEvent.type === "content_update" || agentEvent.type === "content_end"
			const isSpawnAgentToolEvent =
				isToolLifecycleEvent && agentEvent.contentType === "tool" && agentEvent.toolName === "spawn_agent"

			// Newer SDK events carry parentAgentId on sub-agent events. Older/local
			// RuntimeEventAdapter output does not, so while spawn_agent calls are in
			// flight we also suppress every non-spawn_agent event. This preserves the
			// parent spawn_agent status updates while hiding sub-agent internals.
			if (agentEvent.parentAgentId || (state.hasRunningSpawnAgents() && !isSpawnAgentToolEvent)) {
				break
			}

			// Agent events contain structured content (text, reasoning, tools)
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// enclosing session event is threaded in so the usage producer
			// seam can bind the observation to its session identity.
			const agentMessages = translateAgentEvent(agentEvent, state, event)
			result.messages.push(...agentMessages)

			// Check for done/error events
			if (agentEvent.type === "done") {
				result.turnComplete = true
			}
			// Recoverable errors don't end the turn — the run continues (see the
			// translator's "error" case), so they must not resolve the turn phase.
			if (
				agentEvent.type === "error" &&
				!agentEvent.recoverable &&
				!state.isSuppressedToolApprovalDenial(agentEvent.error)
			) {
				result.turnComplete = true
			}

			// Track tool success/error for consecutive mistake counting.
			// A content_end event with contentType "tool" signals a completed
			// tool call — if event.error is set, the tool failed.
			if (agentEvent.type === "content_end" && agentEvent.contentType === "tool") {
				if (
					agentEvent.error &&
					!isKnownToolApprovalDenial(agentEvent.error) &&
					!state.isToolApprovalDenied(agentEvent.toolCallId)
				) {
					result.toolError = true
				} else if (!agentEvent.error) {
					result.toolSuccess = true
				}
			}

			// Extract usage from usage events
			if (agentEvent.type === "usage") {
				result.usage = normalizeUsageEvent(agentEvent)
			}
			break
		}

		case "ended": {
			result.sessionEnded = true
			result.turnComplete = true
			state.reset()
			break
		}

		case "hook": {
			// Sub-agent hook events are internal progress and should not pollute the
			// main chat. Their aggregate progress is shown by SubagentStatusRow.
			if (event.payload.parentAgentId) {
				break
			}

			// Tool hook events — translate to hook_status messages
			const payload = event.payload
			const hookName = payload.hookEventName
			const toolName = payload.toolName

			if (hookName === "tool_call") {
				result.messages.push({
					ts: state.nextTs(),
					type: "say",
					say: "hook_status" as ClineSay,
					text: toolName ? `Running ${toolName}...` : "Running tool...",
					partial: false,
				})
			} else if (hookName === "tool_result") {
				result.messages.push({
					ts: state.nextTs(),
					type: "say",
					say: "hook_status" as ClineSay,
					text: toolName ? `${toolName} completed` : "Tool completed",
					partial: false,
				})
			}
			break
		}

		case "status": {
			// Status updates — informational
			Logger.log(`[MessageTranslator] Session status: ${event.payload.status}`)
			break
		}

		case "pending_prompt_submitted": {
			const { prompt, userImages, userFiles } = event.payload
			// Synthetic prompts (task resumption, plan -> act auto-continue) are
			// hidden from every other transcript surface, and this echo must
			// hide them too: a send that races a settling abort is auto-queued
			// by the runtime, so a bare Resume can arrive here carrying the
			// synthetic resumption prompt. Echoing it would leak model-facing
			// text as a user bubble and shift the visible-user-message ordinals
			// that edit/regenerate mapping relies on. Attachments the user
			// supplied alongside a synthetic prompt still render (matching
			// isSyntheticSdkUserMessage, which counts those as visible).
			// Display boundary: formatDisplayUserInput strips runtime-generated
			// notice elements (e.g. mode_notice) that normalizeUserInput must
			// preserve, since the latter also sanitizes model-bound prompts.
			const displayPrompt = isSyntheticUserPrompt(prompt) ? "" : formatDisplayUserInput(prompt)
			const hasPrompt = displayPrompt.trim().length > 0
			const hasImages = (userImages?.length ?? 0) > 0
			const hasFiles = (userFiles?.length ?? 0) > 0
			if (hasPrompt || hasImages || hasFiles) {
				result.messages.push({
					ts: state.nextTs(),
					type: "say",
					say: "user_feedback",
					text: displayPrompt,
					images: userImages,
					files: userFiles,
					partial: false,
				})
			}
			break
		}

		case "team_progress":
		case "pending_prompts": {
			// These are handled by the team/subagent system, not translated
			// to ClineMessages at this layer
			break
		}

		default: {
			Logger.warn(`[MessageTranslator] Unhandled session event type: ${(event as CoreSessionEvent).type}`)
			break
		}
	}

	return result
}

// ---------------------------------------------------------------------------
// Persisted SDK message history translation
// ---------------------------------------------------------------------------

type SdkContentBlock = Exclude<SdkMessage["content"], string>[number]
type SdkToolUseBlock = Extract<SdkContentBlock, { type: "tool_use" }>
type SdkMessageWithMetrics = SdkMessage & {
	/**
	 * Plan/act mode recovered from the persisted <user_input mode="..."> wrapper before display
	 * sanitization strips it (see sanitizeSdkUserMessagesForDisplay in sdk-task-history.ts).
	 * Only meaningful on user messages; governs the turn that follows.
	 */
	uiMode?: "plan" | "act" | "yolo"
}

function textContentBlocksToText(content: SdkMessage["content"]): string {
	if (typeof content === "string") {
		return content.trim()
	}

	const text: string[] = []
	for (const block of content) {
		if (block.type === "text" && block.text.trim()) {
			text.push(block.text.trim())
		} else if (block.type === "file" && block.content.trim()) {
			text.push(block.content.trim())
		}
	}
	return text.join("\n").trim()
}

function agentEventToMessages(event: AgentEvent, state: MessageTranslatorState): ClineMessage[] {
	return translateSessionEvent(
		{
			type: "agent_event",
			payload: {
				sessionId: "history",
				event,
			},
		},
		state,
	).messages
}

function appendPersistedMetricsMessage(
	clineMessages: ClineMessage[],
	message: SdkMessageWithMetrics,
	state: MessageTranslatorState,
): void {
	if (!message.metrics) {
		return
	}

	const usage = normalizeUsageEvent({
		inputTokens: message.metrics.inputTokens,
		outputTokens: message.metrics.outputTokens,
		cacheReadTokens: message.metrics.cacheReadTokens,
		cacheWriteTokens: message.metrics.cacheWriteTokens,
		cost: message.metrics.cost,
	})

	if (
		usage.tokensIn === 0 &&
		usage.tokensOut === 0 &&
		(usage.cacheWrites ?? 0) === 0 &&
		(usage.cacheReads ?? 0) === 0 &&
		usage.totalCost === undefined
	) {
		return
	}

	clineMessages.push({
		ts: state.nextTs(),
		type: "say",
		say: "api_req_started",
		text: JSON.stringify({
			tokensIn: usage.tokensIn,
			tokensOut: usage.tokensOut,
			cacheWrites: usage.cacheWrites,
			cacheReads: usage.cacheReads,
			cost: usage.totalCost,
		} satisfies ClineApiReqInfo),
		partial: false,
	})
}

function finalizePersistedToolUse(
	toolUse: SdkToolUseBlock,
	state: MessageTranslatorState,
	output?: unknown,
	isError?: boolean,
	// ACT-CLINEMM-TERMINAL-REPORT-CARDINALITY-REPAIR01 (TRCR01): when
	// `false`, the completion-tool content_end MUST NOT stamp the
	// `isAuthoritativelyCompletedResult:true` marker. This is the
	// minimal seam used to distinguish a HELD completion attempt from a
	// COMMITTED one at restoration time, without inventing a new marker
	// or breaking the existing live-streaming seam. The caller (in
	// `sdkMessagesToClineMessages`) computes the bit by scanning forward
	// in the persisted transcript for a runtime-control
	// completion_continuation_control user message after this tool's
	// tool_result. Defaults to `true` so the LIVE streaming path is
	// unchanged (the live translator's `content_end` always passes
	// through this helper with the default — see
	// `agentEventToMessages` for completion tools).
	isAuthoritativeCompletion: boolean = true,
): ClineMessage[] {
	// Reuse the same content_start → content_end path as live SDK events. The
	// start event seeds MessageTranslatorState with the tool input; the end event
	// produces the final non-partial ClineMessage shape the webview expects.
	agentEventToMessages(
		{
			type: "content_start",
			contentType: "tool",
			toolName: toolUse.name,
			toolCallId: toolUse.id,
			input: toolUse.input,
		} as AgentEvent,
		state,
	)

	return agentEventToMessages(
		{
			type: "content_end",
			contentType: "tool",
			toolName: toolUse.name,
			toolCallId: toolUse.id,
			output,
			error: isError ? extractToolOutputText(output) : undefined,
			// ACT-CLINEMM-TERMINAL-REPORT-CARDINALITY-REPAIR01 (TRCR01):
			// thread the held-vs-committed bit into the completion-tool
			// content_end so the per-row `isAuthoritativelyCompletedResult`
			// marker is omitted on HELD attempts. The agentEventToMessages
			// completion branch reads this on the synchronous path; ignored
			// by every other tool type.
			...(isCompletionTool(toolUse.name) ? { isAuthoritativeCompletion } : {}),
		} as AgentEvent,
		state,
	)
}

export interface SdkMessagesToClineMessagesOptions {
	/**
	 * Whether the transcript's LAST agent turn ended cleanly (per the session record's status).
	 * Only that final turn is ever retagged into the inferred completion row — persisted
	 * transcripts carry no per-turn outcome, so earlier turns always render as plain text —
	 * and the terminal text of a session that failed, was cancelled, or died mid-run must not
	 * be retagged either, or a reopened broken task would render its dangling response as a
	 * green/plan "done" box. Defaults to true.
	 */
	finalTurnCompleted?: boolean
	/**
	 * The task's working directory (as recorded on the session record), used to
	 * relativize the absolute filesystem paths in persisted tool inputs for
	 * display, matching the live streaming path.
	 */
	cwd?: string
}

/**
 * Convert SDK-persisted LLM messages back into the ClineMessage format used by
 * the webview. Keep this in the live message translator so history rendering
 * and streaming rendering share the same SDK tool → Cline UI mapping.
 */
export function sdkMessagesToClineMessages(
	messages: SdkMessageWithMetrics[],
	minter?: MessageIdMinter,
	options?: SdkMessagesToClineMessagesOptions,
): ClineMessage[] {
	const clineMessages: ClineMessage[] = []
	// Plan/act mode of the turn currently being replayed, recovered from each user message's
	// persisted <user_input mode="..."> wrapper (stamped as `uiMode` before sanitization).
	let currentMode: "plan" | "act" | "yolo" | undefined
	// Use the process-wide minter when provided so regenerated history ids are globally unique
	// and never overlap live-session ids. Falls back to a private minter for standalone tests.
	const state = new MessageTranslatorState(
		minter,
		undefined,
		() => currentMode,
		() => options?.cwd,
	)
	const pendingToolUses = new Map<string, SdkToolUseBlock>()

	// ACT-CLINEMM-HAA-02-05-C1 (P1-A): the projection's single display corpus.
	// The same projection output that the replay loop below walks is pre-scanned
	// here so an occurrence's presence/absence of a recorded result is decided
	// against the COMPLETE available transcript, not only against the pending
	// window it happened to be flushed from. Attribution is by the real
	// occurrence identity (`tool_result.tool_use_id`), never by text, order,
	// timestamp or status.
	const displayMessages = projectSessionMessagesForDisplay(messages)
	const recordedResultIds = new Set<string>()
	for (const { message } of displayMessages) {
		if (!Array.isArray(message.content)) continue
		for (const block of message.content) {
			if (block && block.type === "tool_result" && typeof block.tool_use_id === "string") {
				recordedResultIds.add(block.tool_use_id)
			}
		}
	}

	// ACT-CLINEMM-HAA-02-05: a persisted tool occurrence that reaches the end of
	// its pending window with NO matching `tool_result` (the `tool_use_id`
	// linkage is the positive evidence, established at the matched branch
	// below) is projected by this flush. The PRESENTATION-ONLY
	// `resultNotRecorded` marker is stamped on the projected command row so the
	// operator-visible row can state the fact-limited distinction
	// "No recorded result — outcome unknown" instead of reusing the ordinary
	// completed status. It records an EVIDENCE fact only: it is not an effect
	// verdict, it never invents output or an error, and no action may derive
	// from it. The row's `text` (copyable command / serialized result) is
	// untouched; the marker is not persisted and does not change the trailing
	// `ask:"completion_result"` row, the status read, or any control.
	//
	// ACT-CLINEMM-HAA-02-05-C1 (P1-A): the flush boundary is NOT the extent of
	// the available evidence. This loop flushes at several message boundaries
	// (error-role message, start of each assistant message, end of transcript),
	// so an occurrence can be flushed BEFORE a later record of this same
	// transcript. A result absent from the current pending window is therefore
	// not necessarily absent from the complete available transcript: the
	// marker is stamped only when the available transcript holds NO `tool_result`
	// attributable to this exact occurrence identity (`tool_use_id`). The check
	// suppresses the annotation only; it never attaches a late result to this
	// row, never reorders rows, and leaves the flush/correlation semantics of
	// the projection unchanged.
	const flushUnmatchedToolUses = () => {
		for (const toolUse of pendingToolUses.values()) {
			const emittedRows = finalizePersistedToolUse(toolUse, state)
			for (const row of emittedRows) {
				if (row.say === "command" && !recordedResultIds.has(toolUse.id)) {
					row.resultNotRecorded = true
				}
			}
			clineMessages.push(...emittedRows)
		}
		pendingToolUses.clear()
	}

	// ACT-CLINEMM-TERMINAL-REPORT-CARDINALITY-REPAIR01 (TRCR01) +
	// CORR01: pre-scan the transcript for the durable runtime-control
	// held-submission marker. The marker is a user message whose
	// metadata carries
	//   { runtimeAuthority: "host_runtime_control",
	//     kind: "completion_continuation_control" }
	//
	// The CORR01 ACT tightened the attribution: a runtime-control
	// observes a SPECIFIC completion attempt — the one whose tool_result
	// is the most recent completion-tool tool_result in the source
	// transcript BEFORE the runtime-control. The correction is the
	// "nearest eligible prior completion" test, expressed in the
	// `isCompletionToolHeld` helper as: there exists a runtime-control
	// in the interval `(trIdx, nextCompletionToolUseIdx)`, where
	// `nextCompletionToolUseIdx` is the source-transcript index of the
	// next completion tool_use (or `messages.length` if there is none).
	// This is the multiple-completion-episodes contract: a runtime-control
	// defers one specific submission, not every earlier submission in
	// the transcript.
	const runtimeControlIndices: number[] = []
	for (let i = 0; i < messages.length; i++) {
		const m = messages[i]
		if (m.role !== "user") continue
		const metadata = (m as { metadata?: { runtimeAuthority?: unknown; kind?: unknown } }).metadata
		if (metadata?.runtimeAuthority === "host_runtime_control" && metadata?.kind === "completion_continuation_control") {
			runtimeControlIndices.push(i)
			continue
		}
		// ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C (EAC-03C): the SAME
		// held-submission authority as the branch above, in the historical form
		// a pre-brand build persisted — the task-work-ledger completion
		// barrier's continuation prompt carrying only `{userRunSpan: 0}`. It is
		// collected into the SAME index list so the CORR01 nearest-eligible-
		// prior-completion correlation below applies to it unchanged: one hold
		// defers exactly one submission, and a later episode's hold never
		// revokes an earlier episode's committed completion.
		if (isPersistedHeldCompletionContinuation(m)) {
			runtimeControlIndices.push(i)
		}
	}
	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-01 (F01 + F04): MODERN, IDENTITY-BOUND
	// provenance. The host writer persists
	//   { runtimeAuthority: "host_runtime_control",
	//     kind: "completion_authority_provenance",
	//     completionAuthorityProvenance: { completionId, episodeEpoch, state } }
	// where `completionId` IS the completion tool-call id. Attribution therefore
	// consults the proposal's OWN identity instead of inferring it from message
	// position, so a provenance record that arrives AFTER a later proposal (a
	// delayed write) can never revoke or promote the wrong proposal.
	//
	// `state` conserves the real HOLD → COMMIT lifecycle: a proposal observed
	// `held` and later `committed` is authoritative; `held` alone is not. That is
	// why a hold record is not a permanent tombstone.
	const modernProvenanceByIdentity = new Map<
		string,
		{ held: boolean; committed: boolean; heldEpisodes: Set<number>; committedEpisodes: Set<number> }
	>()
	// A modern record whose payload does not decode cannot name a proposal. It
	// must never manufacture POSITIVE authority; it is retained so it can only
	// WITHHOLD authority from the nearest eligible prior completion.
	const malformedModernProvenanceIndices: number[] = []
	for (let i = 0; i < messages.length; i++) {
		const m = messages[i]
		if (m.role !== "user") continue
		const metadata = (m as { metadata?: { runtimeAuthority?: unknown; kind?: unknown } }).metadata
		if (metadata?.runtimeAuthority !== "host_runtime_control" || metadata?.kind !== "completion_authority_provenance") {
			continue
		}
		const known = readCompletionProvenance(m)
		if (!known) {
			malformedModernProvenanceIndices.push(i)
			continue
		}
		const entry = modernProvenanceByIdentity.get(known.completionId) ?? {
			held: false,
			committed: false,
			heldEpisodes: new Set<number>(),
			committedEpisodes: new Set<number>(),
		}
		if (known.state === "held") {
			entry.held = true
			entry.heldEpisodes.add(known.episodeEpoch)
		} else {
			entry.committed = true
			entry.committedEpisodes.add(known.episodeEpoch)
		}
		modernProvenanceByIdentity.set(known.completionId, entry)
	}
	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (Q04): the SESSION-LEVEL modern-history
	// discriminator. The host writes it in its OWN persistence pass, BEFORE the
	// per-proposal record, so it survives a failure of that individual write.
	//
	// A MODERN history whose proposal carries no provenance is INCOMPLETE: the
	// host decided the completion, the durable record of WHAT it decided is
	// missing, and the only honest classification is "unknown" — never positive
	// authority. That is why the discriminator is not the record itself.
	//
	// ACT-CLINEMM-EAC-07-C1-CONTINUATION-04 (C01 / F14): the discriminator is an
	// ACTIVATION BOUNDARY, not a session-wide flag.
	//
	// Reading it as a single `boolean` withheld EVERY proposal in the transcript
	// that carried no per-proposal record — including a LEGITIMATE LEGACY
	// completion that predates the modern host entirely. That history is
	// reachable: a session is durable and resumed across builds, so a completion
	// persisted by a pre-provenance build stays in the transcript and the marker
	// is written later, at the start of the modern era.
	//
	// The marker's OWN position is that boundary. The host establishes it at the
	// START of the modern era (`LocalRuntimeHost.startResolvedSession`), so its
	// index precedes every proposal the modern host can decide. A proposal whose
	// result was published BEFORE the boundary is pre-activation and keeps the
	// existing qualified historical behaviour; a proposal published AFTER it is
	// modern, and MISSING_MODERN_PROVENANCE is then never positive authority.
	const modernActivationIndex = (() => {
		for (let i = 0; i < messages.length; i++) {
			if (readCompletionProvenanceHistory(messages[i]) !== undefined) return i
		}
		return undefined
	})()
	// The index in the SOURCE transcript at which a given `tool_result`
	// was found, used to compare against `runtimeControlIndices` for the
	// held-vs-committed decision. The tool_result for tool_use T is the
	// earliest user-message index whose content includes a
	// `tool_result` block with `tool_use_id === T.id`.
	const toolResultSourceIndex = new Map<string, number>()
	for (let i = 0; i < messages.length; i++) {
		const m = messages[i]
		if (m.role !== "user") continue
		const content = m.content
		if (!Array.isArray(content)) continue
		for (const block of content) {
			if (block && typeof block === "object" && (block as { type?: unknown }).type === "tool_result") {
				const toolUseId = (block as { tool_use_id?: unknown }).tool_use_id
				if (typeof toolUseId === "string" && !toolResultSourceIndex.has(toolUseId)) {
					toolResultSourceIndex.set(toolUseId, i)
				}
			}
		}
	}
	// CORR01: also record the source-transcript index of every
	// completion tool_use block. The next-completion tool_use after a
	// given tool_result is the upper bound of the held-vs-committed
	// search interval. The list is sorted by source index because the
	// scan is in source order.
	const completionToolUseSourceIndices: number[] = []
	// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01: the completion
	// PROPOSAL ids in source order. This is the identity set the supersession
	// classifier enumerates — never report text.
	const completionProposalIds: string[] = []
	for (let i = 0; i < messages.length; i++) {
		const m = messages[i]
		if (m.role !== "assistant") continue
		const content = m.content
		if (!Array.isArray(content)) continue
		for (const block of content) {
			if (
				block &&
				typeof block === "object" &&
				(block as { type?: unknown }).type === "tool_use" &&
				isCompletionTool((block as { name?: unknown }).name as string)
			) {
				completionToolUseSourceIndices.push(i)
				const completionProposalId = (block as { id?: unknown }).id
				if (typeof completionProposalId === "string" && completionProposalId.length > 0) {
					completionProposalIds.push(completionProposalId)
				}
				break // one completion tool_use per assistant message is enough
			}
		}
	}
	// CORR01: held-vs-committed test, per the nearest-eligible-prior
	// correlation. A completion is HELD iff a runtime-control
	// completion_continuation_control user message exists in the
	// source-transcript interval `(trIdx, nextCompletionToolUseIdx)`,
	// where `nextCompletionToolUseIdx` is the index of the next
	// completion tool_use (or `messages.length` if there is none). This
	// is the host's "observe before re-issuing" prompt, and the
	// completion that immediately precedes it (by tool_result
	// adjacency) is the one the control defers. Earlier completions
	// in earlier episodes are NOT revoked by a later episode's
	// runtime-control.
	// EAC-03C-C1: the source indices of GENUINE user turns, using the incumbent
	// production classifier (`isUserRunMessage`): a user-authored message has a
	// positive run span, while tool results, runtime reminders and system
	// injections do not. A genuine user turn opens a new episode.
	const genuineUserTurnSourceIndices: number[] = []
	for (let i = 0; i < messages.length; i++) {
		const m = messages[i]
		if (m.role !== "user") continue
		if (isUserRunMessage({ role: m.role, content: m.content, metadata: m.metadata })) {
			genuineUserTurnSourceIndices.push(i)
		}
	}
	// A malformed modern record cannot name a proposal, so it may only WITHHOLD
	// authority from the nearest eligible prior completion — never grant it. It
	// is folded into the same nearest-eligible-prior correlation the legacy
	// vocabulary uses.
	const withholdingProvenanceIndices = [...runtimeControlIndices, ...malformedModernProvenanceIndices]
	/** Membership form of the same collection, used by the exclusion below. */
	const withholdingProvenanceIndexSet = new Set<number>(withholdingProvenanceIndices)
	const isCompletionToolHeld = (toolUseId: string): boolean => {
		// F01 + F04: IDENTITY governs when durable modern provenance names this
		// proposal. A `committed` record makes it authoritative; a `held` record
		// with no later commit withholds it. Position is not consulted.
		const modern = modernProvenanceByIdentity.get(toolUseId)
		if (modern) return !modern.committed
		// Q04 / Q03.4, scoped by the C01 activation boundary: a proposal whose
		// durable result was published AT OR AFTER the modern activation boundary
		// is MODERN, so carrying NO record for it is INCOMPLETE, not
		// authoritative. MISSING_MODERN_PROVENANCE is never positive authority — a
		// failed provenance write must not resurrect a withheld proposal as a
		// success card.
		//
		// A proposal whose result was published BEFORE the boundary predates the
		// modern host: it keeps the incumbent qualified historical behaviour below
		// instead of being retroactively withheld (C01 / F14).
		if (modernActivationIndex !== undefined) {
			const modernResultIndex = toolResultSourceIndex.get(toolUseId)
			if (modernResultIndex !== undefined && modernResultIndex > modernActivationIndex) return true
		}
		const trIdx = toolResultSourceIndex.get(toolUseId)
		if (trIdx === undefined) return false
		// Upper bound: source index of the next completion tool_use
		// strictly after this completion's tool_result. If none, the
		// upper bound is end-of-transcript.
		let upper = messages.length
		for (const cuIdx of completionToolUseSourceIndices) {
			if (cuIdx > trIdx) {
				upper = cuIdx
				break
			}
		}
		// Held iff a runtime-control index sits in (trIdx, upper) AND stays in
		// the SAME episode as the attempt it defers. A genuine user turn between
		// the attempt's tool_result and the runtime-control opens a new episode;
		// the control then defers nothing here, and an earlier authoritative
		// outcome is never revoked across that boundary (EAC-03C-C1).
		for (const rcIdx of withholdingProvenanceIndices) {
			if (rcIdx <= trIdx || rcIdx >= upper) continue
			let newEpisode = false
			for (const userIdx of genuineUserTurnSourceIndices) {
				if (userIdx > trIdx && userIdx < rcIdx) {
					newEpisode = true
					break
				}
			}
			if (!newEpisode) return true
		}
		return false
	}

	// ACT-CLINEMM-EAC-08-C1-EPISODE-SCOPED-PRESENTATION-01 (F26 / F27).
	//
	// SUPERSESSION AT RESTORATION, from AUTHORITY LIFECYCLE **WITHIN ONE
	// QUALIFIED COMPLETION EPISODE**.
	//
	// Non-authoritative does not mean superseded. A held proposal may be labelled
	// superseded only when trusted evidence establishes that a DIFFERENT proposal
	// committed INSIDE THE SAME completion episode:
	//
	//   KNOWN_HELD(A) AND COMMITTED(B) AND A != B AND SAME_EPISODE(A, B).
	//
	// The predecessor implementation searched the WHOLE transcript for any other
	// committed proposal, so an episode-1 commit relabelled an episode-2 hold (and
	// the reverse) as "superseded" — a presentation claim the lifecycle never
	// made. It also relabelled a proposal whose modern authority record is MISSING
	// (generic withholding, not a decision) whenever some other proposal committed
	// elsewhere.
	//
	// EPISODE IDENTITY comes from the incumbent qualified sources, never from
	// chronology, text or adjacency:
	//   - MODERN: `episodeEpoch`, the authority's own completion-episode boundary
	//     written into the durable provenance record beside the proposal identity.
	//   - LEGACY: the incumbent genuine-user-turn episode partition that
	//     `isCompletionToolHeld` already uses. It is only comparable WITHIN a pure
	//     legacy history (no modern record anywhere): a modern epoch and a legacy
	//     episode are different identity vocabularies, so a mixed history reports
	//     supersession as NOT_ESTABLISHED instead of inventing a relationship.
	//
	// Where supersession cannot be established the proposal keeps its ORIGINAL
	// report body and its truthful non-authoritative presentation.
	const legacyEpisodeOf = (sourceIndex: number): number => {
		// A host runtime-control record is a SYNTHETIC prompt the host injected to
		// defer one submission, not a user turn that opens an episode. It is
		// excluded from the boundary set (it never widens authority: the hold
		// correlation in `isCompletionToolHeld` is untouched).
		let episode = 0
		for (const userIdx of genuineUserTurnSourceIndices) {
			if (userIdx >= sourceIndex) break
			if (withholdingProvenanceIndexSet.has(userIdx)) continue
			episode += 1
		}
		return episode
	}

	const committedCompletionProposalInSameEpisode = (excludeId: string): boolean => {
		const own = modernProvenanceByIdentity.get(excludeId)
		if (own) {
			// MODERN scope: the proposal's own episode(s), from its own record.
			const ownEpisodes = own.heldEpisodes.size > 0 ? own.heldEpisodes : own.committedEpisodes
			if (ownEpisodes.size === 0) return false
			for (const [id, lifecycle] of modernProvenanceByIdentity) {
				if (id === excludeId) continue
				if (!lifecycle.committed) continue
				for (const epoch of lifecycle.committedEpisodes) {
					if (ownEpisodes.has(epoch)) return true
				}
			}
			return false
		}
		// LEGACY scope: only a history that carries NO modern authority evidence at
		// all has a qualified legacy episode identity to compare against.
		if (modernProvenanceByIdentity.size > 0) return false
		// ACT-CLINEMM-EAC-09 (§W0) — the residual legacy fallback.
		//
		// An EMPTY map of DECODED per-proposal records does NOT establish a purely
		// legacy transcript (this is the pre-repair guard's assumption). The same
		// empty map also describes:
		//   - a modern activation boundary whose proposal records are MISSING
		//     (an individual persistence write failed);
		//   - a history carrying only UNDECODABLE modern records;
		//   - an interrupted modern persistence pass.
		// In each case the host OWNS completion authority for this session, so a
		// recordless proposal's authority is UNKNOWN — and unknown carries no
		// lifecycle relationship. It must keep its original report and its truthful
		// non-authoritative presentation instead of inheriting a legacy
		// "superseded" stamp from positional (different-vocabulary) inference.
		//
		// Both markers below are durable, host-written evidence of the modern era;
		// neither can widen authority (this function only ever WITHHOLDS the
		// supersession claim), and the incumbent execution-authority
		// classification in `isCompletionToolHeld` is untouched.
		if (modernActivationIndex !== undefined || malformedModernProvenanceIndices.length > 0) return false
		const ownIndex = toolResultSourceIndex.get(excludeId)
		if (ownIndex === undefined) return false
		const ownEpisode = legacyEpisodeOf(ownIndex)
		for (const id of completionProposalIds) {
			if (id === excludeId) continue
			// A withheld proposal never supersedes anything (clause 2).
			if (isCompletionToolHeld(id)) continue
			const idx = toolResultSourceIndex.get(id)
			if (idx === undefined) continue
			if (legacyEpisodeOf(idx) !== ownEpisode) continue
			return true
		}
		return false
	}

	// Add or update by ts — the synthesized turn-end `done` below retags an already-emitted
	// text row in place (same ts), mirroring the live path's upsert-by-ts message store.
	const upsertClineMessages = (updates: ClineMessage[]) => {
		for (const update of updates) {
			const existingIndex = clineMessages.findIndex((m) => m.ts === update.ts)
			if (existingIndex !== -1) {
				clineMessages[existingIndex] = update
			} else {
				clineMessages.push(update)
			}
		}
	}

	// Close out the transcript's FINAL agent turn by replaying the same `done` translation as
	// the live path, so a final turn that ended on a text response gets the inferred completion
	// retag (green box in act mode, yellow plan box in plan mode) when rehydrated from SDK
	// history. Only the final turn is eligible: persisted transcripts carry no per-turn
	// outcome, so an earlier turn that the user cancelled mid-response and then followed up on
	// is indistinguishable from one that ended cleanly — retagging it would present an
	// interrupted response as a deliberate turn end. The final turn's outcome IS known (the
	// caller gates it on the session record's status via `finalTurnCompleted`).
	const endFinalTurn = () => {
		upsertClineMessages(
			agentEventToMessages({ type: "done", reason: "completed", text: "", iterations: 0 } as AgentEvent, state),
		)
		state.clearTurnOutcome()
	}

	for (const { message, sourceIndex } of displayMessages) {
		const sourceMessage = messages[sourceIndex]
		if (resolveMessageDisplayRole(message) === "error") {
			flushUnmatchedToolUses()
			const text = typeof message.content === "string" ? message.content : textContentBlocksToText(message.content)
			clineMessages.push(
				...agentEventToMessages(
					{ type: "error", error: new Error(text), recoverable: false, iteration: 0 } as AgentEvent,
					state,
				),
			)
			continue
		}
		if (message.role === "assistant") {
			flushUnmatchedToolUses()

			if (typeof message.content === "string") {
				const text = message.content.trim()
				if (text) {
					clineMessages.push(
						...agentEventToMessages({ type: "content_end", contentType: "text", text } as AgentEvent, state),
					)
				}
				appendPersistedMetricsMessage(clineMessages, message, state)
				continue
			}

			for (const [blockIndex, block] of message.content.entries()) {
				switch (block.type) {
					case "text":
						if (block.text.trim()) {
							clineMessages.push(
								...agentEventToMessages(
									{
										type: "content_end",
										contentType: "text",
										text: block.text.trim(),
									} as AgentEvent,
									state,
								),
							)
						}
						break
					case "thinking":
						if (block.thinking.trim()) {
							clineMessages.push(
								...agentEventToMessages(
									{
										type: "content_end",
										contentType: "reasoning",
										reasoning: block.thinking.trim(),
									} as AgentEvent,
									state,
								),
							)
						}
						break
					case "image":
						if (block.data && block.mediaType.startsWith("image/")) {
							clineMessages.push(
								...agentEventToMessages(
									{
										type: "content_end",
										contentType: "media",
										media: {
											id: `${message.id ?? `history-${sourceIndex}`}:media:${blockIndex}`,
											modality: "image",
											mediaType: block.mediaType,
											source: { type: "base64", data: block.data },
										},
									} as AgentEvent,
									state,
								),
							)
						}
						break
					case "media":
						clineMessages.push(
							...agentEventToMessages(
								{
									type: "content_end",
									contentType: "media",
									media: block.media,
								} as AgentEvent,
								state,
							),
						)
						break
					case "tool_use":
						// ACT-CLINEMM-COMPLETION-RESPONSE-AUTHORITY01-CORRECTION01: no
						// candidate-clearing needed — the `done` handler does not
						// synthesize a completion_result from prior text in persisted
						// transcript replay either.
						pendingToolUses.set(block.id, block)
						break
				}
			}
			appendPersistedMetricsMessage(clineMessages, message, state)
			continue
		}

		// Runtime-injected hook context is not a user turn: reconstruct the hook
		// status rows shown live and leave turn/mode state untouched, so the
		// final turn's completion retag survives the injection.
		const hookChips = extractPersistedHookContextChips(message)
		if (hookChips.length > 0) {
			for (const chip of hookChips) {
				clineMessages.push({
					ts: state.nextTs(),
					type: "say",
					say: "hook_status",
					text: JSON.stringify(chip),
					partial: false,
				})
			}
			continue
		}

		if (typeof message.content === "string") {
			const text = message.content.trim()
			if (text) {
				// User text marks a turn boundary: drop the preceding turn's outcome
				// signals (its text is NOT retagged — see endFinalTurn) and pick up the mode
				// of the NEW turn from this message's wrapper. Synthetic runtime prompts
				// (task resumption, plan -> act auto-continue) still advance the turn/mode
				// state but never had a visible bubble live, so don't emit one here either.
				state.clearTurnOutcome()
				currentMode = sourceMessage.uiMode ?? currentMode
				if (!isSyntheticSdkUserMessage(message)) {
					clineMessages.push({
						ts: state.nextTs(),
						type: "say",
						say: clineMessages.length === 0 ? "task" : "user_feedback",
						text,
						partial: false,
					})
				}
			}
			continue
		}

		const userText = textContentBlocksToText(message.content)
		if (userText) {
			state.clearTurnOutcome()
			currentMode = sourceMessage.uiMode ?? currentMode
			if (!isSyntheticSdkUserMessage(message)) {
				clineMessages.push({
					ts: state.nextTs(),
					type: "say",
					say: clineMessages.length === 0 ? "task" : "user_feedback",
					text: userText,
					partial: false,
				})
			}
		}

		for (const block of message.content) {
			if (block.type !== "tool_result") {
				continue
			}

			const toolUse = pendingToolUses.get(block.tool_use_id)
			if (!toolUse) {
				continue
			}

			pendingToolUses.delete(block.tool_use_id)
			// ACT-CLINEMM-TERMINAL-REPORT-CARDINALITY-REPAIR01 (TRCR01):
			// for completion tools only, compute the held-vs-committed bit
			// by scanning forward for a runtime-control
			// completion_continuation_control user message in the source
			// transcript. Non-completion tools always pass `true` (the
			// default). The held bit causes the restoration emit to OMIT
			// the `isAuthoritativelyCompletedResult:true` marker on this
			// row, so the per-row terminalReportFraming primary-marker path
			// renders the held summary without the "Completed" badge.
			const isCompletionProposal = isCompletionTool(toolUse.name)
			const isHeld = isCompletionProposal && isCompletionToolHeld(block.tool_use_id)
			const emittedRows = finalizePersistedToolUse(
				toolUse,
				state,
				block.content,
				block.is_error,
				!isCompletionProposal || !isHeld,
			)
			// ACT-CLINEMM-EAC-08-SUPERSEDED-COMPLETION-PRESENTATION-01, corrected by
			// ACT-CLINEMM-EAC-08-C1-EPISODE-SCOPED-PRESENTATION-01: a HELD proposal
			// whose SAME completion episode committed a DIFFERENT proposal id is
			// SUPERSEDED: it keeps its complete report body and its position, and
			// gains a PRESENTATION-ONLY classification the webview renders as a
			// collapsed disclosure. Both conditions are authority-lifecycle facts
			// keyed on proposal identity and qualified episode — never text,
			// adjacency or a transcript-wide search.
			if (isHeld && committedCompletionProposalInSameEpisode(toolUse.id)) {
				for (const emitted of emittedRows) {
					if (emitted.say === "completion_result" && emitted.partial !== true) {
						emitted.supersededCompletionReport = true
					}
				}
			}
			clineMessages.push(...emittedRows)
		}
	}

	// Close out the transcript's final agent turn so its terminal text (if the turn ended on
	// text) gets the inferred completion retag. Skipped when the session record says the last
	// run failed, was cancelled, or died mid-turn: its terminal text is a dangling partial
	// response, not a completion, and must stay a plain text row.
	if (options?.finalTurnCompleted !== false && !state.wasErrorSeen()) {
		endFinalTurn()
	}

	// For non-error turns, emit ask:"completion_result"
	// as the LAST message so it comes after the usage event's
	// say:"api_req_started". This is critical: the webview uses
	// the last raw message to determine UI state. If the usage
	// event is last, the webview shows "Thinking..." instead of
	// the completion UI
	if (!state.wasErrorSeen())
		clineMessages.push({
			ts: state.nextTs(),
			type: "ask",
			ask: "completion_result",
			text: "",
			partial: false,
		})

	flushUnmatchedToolUses()
	return clineMessages
}

// ---------------------------------------------------------------------------
// HistoryItem ↔ SessionRecord mapping
// ---------------------------------------------------------------------------

/**
 * Map a HistoryItem (classic format) to a partial SessionRecord-like object.
 * Used when loading tasks from legacy storage.
 */
export function historyItemToSessionFields(item: {
	id: string
	task: string
	ts: number
	tokensIn: number
	tokensOut: number
	totalCost: number
	modelId?: string
}): {
	sessionId: string
	prompt: string
	startedAt: string
	usage: { tokensIn: number; tokensOut: number; totalCost: number }
	modelId?: string
} {
	return {
		sessionId: item.id,
		prompt: item.task,
		startedAt: new Date(item.ts).toISOString(),
		usage: {
			tokensIn: item.tokensIn,
			tokensOut: item.tokensOut,
			totalCost: item.totalCost,
		},
		modelId: item.modelId,
	}
}

const VERTEX_GLOBAL_REGION_GUIDANCE =
	'This model does not support the Vertex AI global endpoint. Switch Google Cloud Region from "global" to a specific region (e.g. "us-east5") in API Configuration settings, or choose a different model, then retry.'

/**
 * Rewrite a model-not-found error into actionable guidance, or undefined if the
 * message is not one. The provider's HTTP status is stripped upstream, so this
 * matches on text rather than a status code.
 */
function describeModelNotFoundError(rawMessage: string): string | undefined {
	// Anthropic's 404 body collapses to a bare "model: <id>" label.
	const bareModelLabel = rawMessage.match(/^\s*model:\s*(\S+)\s*$/i)
	if (bareModelLabel) {
		return `Model "${bareModelLabel[1]}" was not found. ${MODEL_NOT_FOUND_GUIDANCE}`
	}

	// Keep the not-found signal in the same clause as "model" so errors that
	// merely mention one (plan gating, deprecated features) are left untouched.
	const modelNotFound = /\bmodel\b[^.,;:]*\b(not[ _]?found|does not exist|no such model|unknown model)\b/i
	if (modelNotFound.test(rawMessage)) {
		return `${rawMessage} ${MODEL_NOT_FOUND_GUIDANCE}`
	}

	return undefined
}

/**
 * Rewrite a Vertex "model not available on the global endpoint" rejection into
 * recovery guidance, or undefined for anything else. The picker intentionally
 * no longer filters the catalog by endpoint capability — endpoint support
 * changes faster than any host-maintained allowlist — so an unsupported pick
 * under `vertexRegion: "global"` surfaces here, loud and actionable, instead
 * of hiding models from the picker.
 *
 * Observed shapes: AnthropicVertex's bare `model not available in region:
 * global`, and Google's `Publisher Model `projects/.../locations/global/...`
 * was not found / no access` body. The HTTP status is stripped upstream, so
 * this matches on text.
 */
function describeVertexGlobalRegionError(rawMessage: string, providerId?: string): string | undefined {
	if (providerId !== "vertex") {
		return undefined
	}
	const rejectedFromGlobalRegion =
		/not (?:available|supported|found) in (?:region|location)\b[^.\n]*\bglobal\b/i.test(rawMessage) ||
		/\bregion:\s*global\b/i.test(rawMessage) ||
		(/\blocations\/global\b/.test(rawMessage) && /not found|does not have access|permission denied/i.test(rawMessage))
	if (!rejectedFromGlobalRegion) {
		return undefined
	}
	return `${rawMessage} ${VERTEX_GLOBAL_REGION_GUIDANCE}`
}

/**
 * Reshape an SDK error into the serialized ClineError JSON the webview's
 * ErrorRow expects (`code`, `providerId`, `details`), extracting structured
 * info from the error message when present and falling back to raw text.
 */
export function reshapeErrorForWebview(
	error: { message?: string; status?: number; code?: string },
	providerId?: string,
	modelId?: string,
	errorClass?: ProviderErrorClass,
): string {
	// The ClineError-JSON branches below are cline-provider flows (balance,
	// spend limit), so "cline" stays their fallback id. The missing-credential
	// message instead gets the raw value: defaulting there would name the wrong
	// provider when the active provider id is unknown.
	const clineErrorProviderId = providerId ?? "cline"
	const rawMessage = error.message ?? "Unknown error"

	// A retired cline-free/ model answers "model not found" once its free
	// promotion ends and the id is removed from the catalog. Stamp the payload
	// with a dedicated code so the webview renders the promotion-ended card
	// instead of the generic model-not-found guidance below.
	if (isClineFreePromotionEndedMessage(rawMessage, modelId)) {
		return JSON.stringify({
			message: rawMessage,
			code: CLINE_FREE_PROMOTION_ENDED_ERROR_CODE,
			providerId: clineErrorProviderId,
			modelId,
			details: {
				code: CLINE_FREE_PROMOTION_ENDED_ERROR_CODE,
				message: rawMessage,
			},
		})
	}

	// Vertex global-endpoint rejections get recovery guidance before the
	// generic model-not-found rewrite can claim them (Google's Publisher
	// Model "was not found" body also matches the not-found pattern).
	const vertexGlobalRegionMessage = describeVertexGlobalRegionError(rawMessage, providerId)
	if (vertexGlobalRegionMessage) {
		return vertexGlobalRegionMessage
	}

	// A BYOK provider rejected the configured credentials (llms classified the
	// HTTP 401/403 while the typed error was still available). Raw provider
	// bodies here are dead ends — e.g. Mistral's `{"detail":"Invalid API Key"}`
	// is identical for a wrong, empty, or wrong-scope key — so point the user
	// at the key configuration instead. Cline-account providers keep the JSON
	// path below (the webview renders their auth failures as a sign-in card),
	// and so does an *unknown* provider id: rewriting without knowing the
	// provider could suppress that sign-in card for a cline-account failure.
	if (errorClass === "auth" && providerId !== undefined && !isClineManagedProvider(providerId)) {
		return describeCredentialRejectedError(rawMessage, providerId)
	}

	// Try to extract structured error info from the error message.
	// The SDK often wraps API error JSON in the Error.message field.
	let parsed: Record<string, unknown> | undefined
	try {
		parsed = JSON.parse(rawMessage)
	} catch {
		// Not JSON — try to find JSON embedded in the message
		// (e.g. "Error: {\"code\":\"insufficient_credits\",...}")
		const jsonMatch = rawMessage.match(/\{[\s\S]*"code"[\s\S]*\}/)
		if (jsonMatch) {
			try {
				parsed = JSON.parse(jsonMatch[0])
			} catch {
				// ignore
			}
		}
	}

	if (!parsed) {
		// Plain-text error — the SDK sometimes strips structured API error JSON
		// and delivers only a human-readable string such as
		// "Not enough credits available" or "Your daily spend limit of $20.00
		// has been reached." Detect these by keyword and synthesize the
		// ClineError-compatible JSON the webview expects.
		const lower = rawMessage.toLowerCase()
		if (
			lower.includes("insufficient_credits") ||
			lower.includes("insufficient credits") ||
			lower.includes("insufficient balance") ||
			lower.includes("not enough credits") ||
			lower.includes("run out of credits") ||
			lower.includes("out of credits")
		) {
			// Extract balance from text like "balance is $-0.14" if present
			const balanceMatch = rawMessage.match(/\$(-?\d+(?:\.\d+)?)/)
			const balance = balanceMatch ? Number.parseFloat(balanceMatch[1]) : 0
			return JSON.stringify({
				message: rawMessage,
				code: "insufficient_credits",
				providerId: clineErrorProviderId,
				details: {
					current_balance: balance,
					message: rawMessage,
				},
			})
		}
		if (lower.includes("spend_limit_exceeded") || lower.includes("spend limit")) {
			return JSON.stringify({
				message: rawMessage,
				code: "SPEND_LIMIT_EXCEEDED",
				providerId: clineErrorProviderId,
				details: {
					code: "SPEND_LIMIT_EXCEEDED",
					message: rawMessage,
				},
			})
		}
		const credentialMessage = describeMissingCredentialError(rawMessage, providerId)
		if (credentialMessage) {
			return credentialMessage
		}
		const notFoundMessage = describeModelNotFoundError(rawMessage)
		if (notFoundMessage) {
			return notFoundMessage
		}
		return rawMessage
	}

	// Detect insufficient credits (402) — needs code + current_balance for
	// ClineError.getErrorType() to return ClineErrorType.Balance
	const code = (parsed.code as string) ?? error.code
	if (code === "insufficient_credits" && typeof parsed.current_balance === "number") {
		return JSON.stringify({
			message: (parsed.message as string) ?? rawMessage,
			code: "insufficient_credits",
			providerId: clineErrorProviderId,
			details: {
				current_balance: parsed.current_balance,
				total_spent: parsed.total_spent,
				total_promotions: parsed.total_promotions,
				message: (parsed.message as string) ?? "You have run out of credits.",
				buy_credits_url: parsed.buy_credits_url,
			},
		})
	}

	// Detect spend limit exceeded (429)
	if (code === "SPEND_LIMIT_EXCEEDED") {
		return JSON.stringify({
			message: (parsed.message as string) ?? rawMessage,
			code: "SPEND_LIMIT_EXCEEDED",
			providerId: clineErrorProviderId,
			details: {
				code: "SPEND_LIMIT_EXCEEDED",
				limit_scope: parsed.limit_scope,
				budget_period: parsed.budget_period,
				limit_usd: parsed.limit_usd,
				spent_usd: parsed.spent_usd,
				resets_at: parsed.resets_at,
				message: parsed.message,
			},
		})
	}

	// For other structured errors, pass through the parsed JSON so
	// ClineError.parse() can still extract what it can.
	return JSON.stringify(parsed)
}
