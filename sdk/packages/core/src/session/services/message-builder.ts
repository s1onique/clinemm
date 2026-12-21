/**
 * API-safe message builder for provider payloads.
 *
 * @see PLAN.md §3.1 — moved from `packages/agents/src/context/message-builder.ts`.
 * @see PLAN.md §3.2.3 — public surface of `MessageBuilder`.
 *
 * Walks the conversation to produce provider-ready messages, handling
 * tool-result truncation and outdated-file-content rewrite for compaction.
 * Per-instance caches make this host state.
 */

import { createHash } from "node:crypto";
import {
	type ContentBlock,
	createMediaBudgetState,
	IMAGE_OMITTED_PLACEHOLDER,
	type ImageContent,
	type MediaBudgetOptions,
	type MediaBudgetState,
	type Message,
	normalizeUserInput,
	type ResolvedMediaBudget,
	resolveMediaBudget,
	type TextContent,
	type ToolResultContent,
	validateAndReserveImageMedia,
} from "@cline/shared";
import { runtimeOwnedAttributionMetadata } from "../../runtime/config/agent-message-codec";
import { prepareToolResultPreview } from "./tool-result-cache";

export const DEFAULT_MAX_TOOL_RESULT_CHARS = 8_000;
export const DEFAULT_MAX_FILE_CONTENT_CHARS = 50_000;
// The aggregate budget intentionally stays far above what the per-result cap
// usually produces: budget truncation rewrites bytes mid-transcript, which
// invalidates provider prefix caches from the first rewritten block onward,
// so it must remain a rare overflow valve rather than the steady state.
export const DEFAULT_MAX_TOTAL_TEXT_BYTES = 6_000_000;
export const DEFAULT_MAX_ASSISTANT_TEXT_CHARS = 200_000;
export const DEFAULT_MAX_ASSISTANT_TOOL_MARKUP_CHARS = 12_000;
// Batch stale-read rewrites to avoid breaking provider prefix caches on every re-read.
// 64KB is roughly 8 provider-capped read results; set to 0 for eager rewriting.
export const DEFAULT_MIN_OUTDATED_REWRITE_BYTES = 65_536;
const MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES = 2_000;
const MIN_TOTAL_BUDGET_ASSISTANT_TEXT_BYTES = 40_000;
const REPEATED_TOOL_CALL_MARKUP_THRESHOLD = 8;
export const MESSAGE_BUILDER_LIMIT_ENV = {
	maxToolResultChars: "CLINE_MESSAGE_BUILDER_MAX_TOOL_RESULT_CHARS",
	maxTotalTextBytes: "CLINE_MESSAGE_BUILDER_MAX_TOTAL_TEXT_BYTES",
	minOutdatedRewriteBytes: "CLINE_MESSAGE_BUILDER_MIN_OUTDATED_REWRITE_BYTES",
} as const;
const READ_TOOL_NAMES = new Set(["read", "read_files"]);
const OUTDATED_FILE_CONTENT = "[outdated - see the latest file content]";
const MISSING_TOOL_RESULT_TEXT =
	"Tool execution was interrupted before a result was produced.";
const TRUNCATE_MARKER_DEFAULT = (n: number) =>
	`\n\n...[truncated ${n} chars]...\n\n`;
const TRUNCATE_MARKER_BUDGET = (n: number) =>
	`\n\n...[truncated ${n} chars to fit provider request budget]...\n\n`;
const TRUNCATE_ASSISTANT_TEXT_MARKER = (n: number) =>
	`\n\n...[assistant text truncated: omitted ${n} chars]...\n\n`;
const TRUNCATE_ASSISTANT_TEXT_BUDGET_MARKER = (n: number) =>
	`\n\n...[assistant text truncated: omitted ${n} chars to fit provider request budget]...\n\n`;
const TRUNCATE_ASSISTANT_TOOL_MARKUP_MARKER = (n: number) =>
	`\n\n...[assistant text truncated: omitted ${n} chars due to repeated tool-call markup]...\n\n`;

interface ReadLocator {
	path: string;
	startLine: number | null;
	endLine: number | null;
}

interface DuplicateReadCandidate {
	toolUseId: string;
	locatorKey: string;
	locator: ReadLocator;
	content: string;
	hash: string;
}

interface DuplicateReadAnchor extends DuplicateReadCandidate {
	contentBytes: number;
}

/**
 * A contiguous run of read observations that saw byte-identical content at one
 * locator without an intervening change. Only the last run of a locator is
 * current; earlier runs hold superseded content.
 */
interface DuplicateReadRun {
	locatorKey: string;
	locator: ReadLocator;
	hash: string;
	content: string;
	resultIds: string[];
}

interface DuplicateReadReference {
	anchorId: string;
	text: string;
}

interface DuplicateReadProjection {
	messages: Message[];
	anchorIds: Set<string>;
	referenceResultIds: Set<string>;
	/**
	 * Results whose content was superseded by a later, different read at the
	 * same locator. These must not be shielded from the stale-read rewrite
	 * policy: once newer content exists, the old bytes are obsolete.
	 */
	obsoleteResultIds: Set<string>;
	references: DuplicateReadReference[];
}

interface TruncationCandidate {
	byteLength: number;
	minBytes: number;
	makeMarker: (removed: number) => string;
	get(): string;
	set(value: string): void;
	/**
	 * ACT-CLINEMM-HAA-04-02-C2: optional ORIGIN-AWARE late-shape decision for a
	 * qualified structured mutable slot. It returns the truthful value to
	 * commit, or `null` to RETAIN the current (already truthful) projection and
	 * let the byte-target shortfall stay honestly recorded in the aggregate
	 * accounting — never a silent erasure and never a blanket refusal for a
	 * merely best-effort byte target.
	 */
	lateShape?(targetBytes: number): string | null;
}

export interface MessageBuilderOptions {
	/** Synchronous Core-owned recovery lookup; undefined leaves the normal result projection unchanged. */
	getToolResultRecovery?: (
		result: ToolResultContent,
	) => { uri?: string } | undefined;
	maxToolResultChars?: number;
	maxFileContentChars?: number;
	maxTotalTextBytes?: number;
	mediaBudget?: MediaBudgetOptions;
	maxAssistantTextChars?: number;
	maxAssistantToolMarkupChars?: number;
	minOutdatedRewriteBytes?: number;
}

/**
 * ACT-CLINEMM-HAA-04-01-C1: one ordinary eligible all-text tool result whose
 * truthful projection was REFUSED (the configured cap cannot hold the omission
 * marker at all). A refused occurrence must NOT be admitted to a provider
 * request: the provider-preparation/admission boundary consumes this record and
 * refuses the containing request before dispatch.
 */
export interface RefusedEligibleToolResult {
	/** Canonical tool_use_id of the refused tool-result occurrence. */
	readonly toolUseId: string;
	/** Effective per-result cap (UTF-16 code units) that could not hold a marker. */
	readonly cap: number;
	/** Logical payload length in UTF-16 code units that was refused. */
	readonly logicalLength: number;
	/**
	 * Which eligible representation was refused.
	 *
	 * ACT-CLINEMM-HAA-04-02 adds `structured`: an eligible ordered array of
	 * `ToolOperationResult`-shaped records whose aggregate truthful
	 * representation cannot fit the configured per-occurrence cap.
	 */
	readonly representation: "string" | "split-array" | "structured";
}

export function getMessageBuilderOptionsFromEnv(
	env: Record<string, string | undefined> = process.env,
): MessageBuilderOptions {
	// Size caps reject zero/negative overrides; stale-read batching accepts 0
	// for eager mode and "disable"/"Infinity" for rollback.
	return {
		maxToolResultChars: parsePositiveIntegerEnv(
			env[MESSAGE_BUILDER_LIMIT_ENV.maxToolResultChars],
		),
		maxTotalTextBytes: parsePositiveIntegerEnv(
			env[MESSAGE_BUILDER_LIMIT_ENV.maxTotalTextBytes],
		),
		minOutdatedRewriteBytes: parseNonNegativeLimitEnv(
			env[MESSAGE_BUILDER_LIMIT_ENV.minOutdatedRewriteBytes],
		),
	};
}

/**
 * Builds an API-safe message copy without mutating original conversation history.
 */
export class MessageBuilder {
	private readonly recoveryNotices = new WeakSet<object>();
	private readonly getToolResultRecovery?: MessageBuilderOptions["getToolResultRecovery"];
	private recoveryNoticeBytes = 0;
	// ACT-CLINEMM-HAA-04-01-C1: per-build eligible all-text refusals. Reset at
	// the start of `buildForApi`; consumed by the provider-preparation/admission
	// boundary so a projection REFUSAL is an admission REFUSAL rather than a
	// disguised unchanged projection.
	private refusedEligibleResults: RefusedEligibleToolResult[] = [];
	private indexedMessageCount = 0;
	private indexedTailRef: Message | undefined;
	private readonly toolNameByIdCache = new Map<string, string>();
	private readonly readLocatorsByToolUseIdCache = new Map<
		string,
		ReadLocator[]
	>();
	private readonly latestReadToolUseByLocatorCache = new Map<string, string>();
	private readonly latestFullContentOwnerByPathCache = new Map<
		string,
		string
	>();
	private readResultLocatorCache = new WeakMap<object, ReadLocator[]>();
	private readonly maxToolResultChars: number;
	private readonly maxFileContentChars: number;
	private readonly maxTotalTextBytes: number;
	private readonly mediaBudget: MediaBudgetOptions;
	private readonly maxAssistantTextChars: number;
	private readonly maxAssistantToolMarkupChars: number;
	private readonly minOutdatedRewriteBytes: number;
	// ACT-CLINEMM-HAA-04-02-C2: ORIGIN provenance for a qualified structured
	// occurrence whose mutable payload slot was shaped by the per-occurrence
	// stage. The late aggregate byte-budget stage must reproject from the TRUE
	// ORIGINAL slot text (one cumulative exact marker), never from the already
	// shaped slot (which would recount a generated stage-1 marker as original
	// payload). Keyed per build by `<tool_use_id>|<recordIndex>|<slotKey>`; the
	// canonical records on the input messages are never mutated.
	private readonly structuredSlotOrigins = new Map<string, string>();
	// Sticky rewrite decisions. Kept across resetIndexes because production
	// rebuilds fresh Message objects; entries are revalidated/pruned per build.
	private readonly committedOutdatedRewrites = new Map<string, Set<string>>();

	constructor(options: MessageBuilderOptions = {}) {
		this.getToolResultRecovery = options.getToolResultRecovery;
		this.maxToolResultChars = normalizePositiveLimit(
			options.maxToolResultChars,
			DEFAULT_MAX_TOOL_RESULT_CHARS,
		);
		this.maxFileContentChars = normalizePositiveLimit(
			options.maxFileContentChars,
			DEFAULT_MAX_FILE_CONTENT_CHARS,
		);
		this.maxTotalTextBytes = normalizePositiveLimit(
			options.maxTotalTextBytes,
			DEFAULT_MAX_TOTAL_TEXT_BYTES,
		);
		this.mediaBudget = options.mediaBudget ?? {};
		this.maxAssistantTextChars = normalizePositiveLimit(
			options.maxAssistantTextChars,
			DEFAULT_MAX_ASSISTANT_TEXT_CHARS,
		);
		this.maxAssistantToolMarkupChars = normalizePositiveLimit(
			options.maxAssistantToolMarkupChars,
			DEFAULT_MAX_ASSISTANT_TOOL_MARKUP_CHARS,
		);
		this.minOutdatedRewriteBytes = normalizeNonNegativeLimit(
			options.minOutdatedRewriteBytes,
			DEFAULT_MIN_OUTDATED_REWRITE_BYTES,
		);
	}

	resetConversationState(): void {
		this.resetIndexes();
		this.committedOutdatedRewrites.clear();
	}

	buildForApi(messages: Message[]): Message[] {
		this.recoveryNoticeBytes = 0;
		this.refusedEligibleResults = [];
		this.structuredSlotOrigins.clear();
		this.reindex(messages);
		const projection = this.projectDuplicateReadResults(messages);
		this.commitOutdatedRewrites(messages);
		// The anchor and its compact references are shielded from the stale-read
		// rewrite policy so the provider prefix stays byte-stable. Superseded
		// content is never shielded: once a later, different read established
		// newer content at the same locator, the old bytes are obsolete and the
		// existing stale-read policy must reclaim them. Freshness wins over
		// prefix-cache preservation.
		for (const anchorId of projection.anchorIds) {
			if (projection.obsoleteResultIds.has(anchorId)) {
				continue;
			}
			this.committedOutdatedRewrites.delete(anchorId);
		}
		for (const resultId of projection.referenceResultIds) {
			if (projection.obsoleteResultIds.has(resultId)) {
				continue;
			}
			this.committedOutdatedRewrites.delete(resultId);
		}
		const repairedMessages = this.addMissingToolResults(projection.messages);

		const prepared = repairedMessages.map((message) => {
			if (!Array.isArray(message.content)) {
				if (message.role === "user" && typeof message.content === "string") {
					const normalized = normalizeUserInput(message.content);
					if (normalized !== message.content) {
						return { ...message, content: normalized };
					}
				}
				if (
					message.role === "assistant" &&
					typeof message.content === "string"
				) {
					const truncated = this.truncateAssistantText(message.content);
					if (truncated !== message.content) {
						return { ...message, content: truncated };
					}
				}
				return message;
			}

			let changed = false;
			const content = message.content.map((block) => {
				const next = this.transformBlock(block, message.role);
				if (next !== block) {
					changed = true;
				}
				return next;
			});

			return changed ? { ...message, content } : message;
		});

		const mediaLimited = this.applyMediaBudget(prepared);
		const budgetLimited = this.truncateToTotalTextBudget(mediaLimited);
		return this.removeDanglingDuplicateReadReferences(
			budgetLimited,
			projection.references,
		);
	}

	private transformBlock(
		block: ContentBlock,
		role: Message["role"],
	): ContentBlock {
		if (
			role === "user" &&
			block.type === "text" &&
			typeof block.text === "string"
		) {
			const normalized = normalizeUserInput(block.text);
			if (normalized !== block.text) {
				return { ...block, text: normalized };
			}
			return block;
		}

		if (
			role === "assistant" &&
			block.type === "text" &&
			typeof block.text === "string"
		) {
			const truncated = this.truncateAssistantText(block.text);
			return truncated === block.text ? block : { ...block, text: truncated };
		}

		if (block.type === "file") {
			// Top-level file blocks are user attachments, not tool output; they
			// get their own (looser) cap so the aggressive tool-result limit
			// does not mutilate content the user explicitly supplied.
			const truncated = truncateMiddleByChars(
				block.content,
				this.maxFileContentChars,
				TRUNCATE_MARKER_DEFAULT,
			);
			return truncated === block.content
				? block
				: { ...block, content: truncated };
		}

		if (block.type !== "tool_result") {
			return block;
		}

		const toolName = this.resolveToolName(block);
		const recovery = this.getToolResultRecovery?.({
			...block,
			name: toolName ?? block.name,
		});
		if (recovery) {
			const { text, images } = prepareToolResultPreview(block.content);
			if (typeof text === "string" && text.length > this.maxToolResultChars) {
				const content: ToolResultContent["content"] = [
					{ type: "text", text: this.truncateMiddle(text) },
					...images,
				];
				if (recovery.uri) {
					const notice: TextContent = {
						type: "text",
						text: `Full result is temporarily saved to ${recovery.uri}. Only read_files can access this cache URI. Use read_files with specific line ranges if omitted content is needed.`,
					};
					const bytes = utf8ByteLength(notice.text);
					if (this.recoveryNoticeBytes + bytes <= this.maxTotalTextBytes / 2) {
						this.recoveryNoticeBytes += bytes;
						this.recoveryNotices.add(notice);
						content.push(notice);
					}
				}
				return { ...block, content };
			}
		}
		let nextContent = block.content;

		if (this.isReadTool(toolName) && block.is_error !== true) {
			const committed = this.committedOutdatedRewrites.get(block.tool_use_id);
			if (committed && committed.size > 0) {
				const locators = this.getReadLocators(block);
				const outdated = locators.filter(
					(locator) =>
						committed.has(this.toReadLocatorKey(locator)) &&
						this.isOutdatedReadLocator(locator, block.tool_use_id),
				);
				if (outdated.length > 0) {
					nextContent = this.replaceOutdatedReadContent(nextContent, outdated);
				}
			}
		}

		// Truncation is default-on for every tool result: MCP and custom SDK
		// tools produce payloads just as large as the built-in ones, and any
		// allowlist gate silently exempts them.
		nextContent = this.truncateToolResultContent(
			nextContent,
			block.tool_use_id,
		);

		return nextContent === block.content
			? block
			: { ...block, content: nextContent };
	}

	/**
	 * Projects byte-identical later read observations to compact references to
	 * the first surviving anchor. This is append-only: canonical history is
	 * never mutated, and an anchor is never replaced because a later duplicate
	 * arrived. The projection is deliberately conservative and declines any
	 * result whose locator, completion, or text-only payload is ambiguous.
	 *
	 * Freshness takes precedence over prefix-cache preservation. When a later
	 * read observes different content at the same locator, the earlier content
	 * is superseded: it is neither projected into a reference nor shielded from
	 * the stale-read rewrite policy, so the newest observation stays the single
	 * visible source of truth.
	 */
	private projectDuplicateReadResults(
		messages: Message[],
	): DuplicateReadProjection {
		// Pass 1 — split every eligible read result per locator into contiguous
		// runs of byte-identical content. A run is a maximal stretch of reads
		// that observed the same bytes at the same locator without an
		// intervening change.
		//
		// Only the LAST run of a locator is current. Every earlier run has been
		// superseded by a later, different observation, so its content is
		// obsolete: it must neither be projected into a compact reference nor be
		// shielded from the stale-read rewrite policy. Freshness wins over
		// prefix-cache preservation.
		const runByResultId = new Map<string, number>();
		const runs: DuplicateReadRun[] = [];
		const runIndicesByLocator = new Map<string, number[]>();
		const currentRunByLocator = new Map<string, number>();

		for (const message of messages) {
			if (!Array.isArray(message.content)) {
				continue;
			}
			for (const block of message.content) {
				if (block.type !== "tool_result") {
					continue;
				}
				const candidate = this.toDuplicateReadCandidate(block);
				if (!candidate) {
					continue;
				}
				const currentRunIndex = currentRunByLocator.get(candidate.locatorKey);
				if (
					currentRunIndex !== undefined &&
					runs[currentRunIndex].hash === candidate.hash &&
					runs[currentRunIndex].content === candidate.content
				) {
					// Same bytes as the immediately preceding observation.
					runs[currentRunIndex].resultIds.push(candidate.toolUseId);
					runByResultId.set(candidate.toolUseId, currentRunIndex);
					continue;
				}
				const runIndex = runs.length;
				runs.push({
					locatorKey: candidate.locatorKey,
					locator: candidate.locator,
					hash: candidate.hash,
					content: candidate.content,
					resultIds: [candidate.toolUseId],
				});
				runByResultId.set(candidate.toolUseId, runIndex);
				currentRunByLocator.set(candidate.locatorKey, runIndex);
				let locatorRuns = runIndicesByLocator.get(candidate.locatorKey);
				if (!locatorRuns) {
					locatorRuns = [];
					runIndicesByLocator.set(candidate.locatorKey, locatorRuns);
				}
				locatorRuns.push(runIndex);
			}
		}

		// Results whose content was superseded by a later, different read at the
		// same locator. They must not be shielded from the stale-read rewrite
		// policy: once newer content exists, the old bytes are obsolete.
		const obsoleteResultIds = new Set<string>();
		for (const locatorRuns of runIndicesByLocator.values()) {
			// Every run except the last one for this locator is superseded.
			for (let index = 0; index < locatorRuns.length - 1; index++) {
				for (const resultId of runs[locatorRuns[index]].resultIds) {
					obsoleteResultIds.add(resultId);
				}
			}
		}

		// Cross-locator supersession. The existing full-content-owner rule makes
		// the latest full-file read of a path the owner of that path's content:
		// `isOutdatedReadLocator` already treats every other observation of that
		// path as outdated. An observation taken at a DIFFERENT locator of the
		// same path (a ranged window) therefore holds superseded bytes and must
		// not be shielded from the stale-read rewrite policy either.
		//
		//   read A -> X   (ranged   file.ts:1-100)
		//   read B -> X   (ranged   file.ts:1-100)
		//   read C -> Y   (full-file file.ts, the path owner)
		//
		// Without this pass the ranged run is not superseded by the run logic
		// (different locator key), so A stays the protected anchor and B stays a
		// compact reference to it, and the obsolete X survives in full.
		//
		// The owner is itself a full-file read, so its locator key is the path.
		// An observation at that same locator is the owner or a byte-identical
		// duplicate of it, and is already covered by the run logic above; the
		// unchanged X -> X -> X first-anchor behaviour is therefore untouched.
		for (const run of runs) {
			const owner = this.latestFullContentOwnerByPathCache.get(
				run.locator.path,
			);
			if (!owner) {
				continue;
			}
			for (const resultId of run.resultIds) {
				if (resultId === owner) {
					continue;
				}
				// Same locator as the owner: the run logic already decided
				// whether this observation is current.
				if (run.locatorKey === run.locator.path) {
					continue;
				}
				obsoleteResultIds.add(resultId);
			}
		}

		// Pass 2 — project only the duplicates that belong to the current run of
		// their locator. Everything else is left untouched so the stale-read
		// rewrite policy can reclaim it.
		const anchorsByRun = new Map<number, DuplicateReadAnchor>();
		const duplicateAnchorIds = new Set<string>();
		const referenceResultIds = new Set<string>();
		const references: DuplicateReadReference[] = [];
		let projected = false;

		const nextMessages = messages.map((message) => {
			if (!Array.isArray(message.content)) {
				return message;
			}
			let messageChanged = false;
			const content = message.content.map((block) => {
				if (block.type !== "tool_result") {
					return block;
				}
				const candidate = this.toDuplicateReadCandidate(block);
				if (!candidate) {
					return block;
				}
				const runIndex = runByResultId.get(candidate.toolUseId);
				if (
					runIndex === undefined ||
					obsoleteResultIds.has(candidate.toolUseId)
				) {
					// Superseded content: never project, never protect.
					return block;
				}
				const anchor = anchorsByRun.get(runIndex);
				if (anchor) {
					messageChanged = true;
					duplicateAnchorIds.add(anchor.toolUseId);
					referenceResultIds.add(block.tool_use_id);
					const reference = this.toDuplicateReadReference(block, anchor);
					const referenceText = reference.content[0];
					references.push({
						anchorId: anchor.toolUseId,
						text:
							typeof referenceText === "object" && referenceText.type === "text"
								? referenceText.text
								: "",
					});
					return reference;
				}
				anchorsByRun.set(runIndex, {
					...candidate,
					contentBytes: utf8ByteLength(candidate.content),
				});
				return block;
			});
			if (!messageChanged) {
				return message;
			}
			projected = true;
			return { ...message, content };
		});

		return {
			messages: projected ? nextMessages : messages,
			anchorIds: duplicateAnchorIds,
			referenceResultIds,
			obsoleteResultIds,
			references,
		};
	}

	private toDuplicateReadCandidate(
		block: ToolResultContent,
	): DuplicateReadCandidate | undefined {
		if (
			block.is_error === true ||
			!this.isReadTool(this.resolveToolName(block))
		) {
			return undefined;
		}
		const parsed = this.toDuplicateReadParsedEntry(block.content);
		if (!parsed) {
			return undefined;
		}
		const locator = this.extractLocatorFromResultEntry(parsed.entry);
		if (!locator) {
			return undefined;
		}
		const payload = parsed.payload;
		return {
			toolUseId: block.tool_use_id,
			locatorKey: this.toReadLocatorKey(locator),
			locator,
			content: payload,
			hash: hashDuplicateReadPayload(payload),
		};
	}

	private toDuplicateReadParsedEntry(
		content: ToolResultContent["content"],
	): { entry: Record<string, unknown>; payload: string } | undefined {
		let entry: unknown;
		if (typeof content === "string") {
			let parsed: unknown;
			try {
				parsed = JSON.parse(content);
			} catch {
				return undefined;
			}
			if (!Array.isArray(parsed) || parsed.length !== 1) {
				return undefined;
			}
			entry = parsed[0];
		} else {
			if (content.length !== 1 || !isStructuredToolResultEntry(content[0])) {
				return undefined;
			}
			entry = content[0];
		}
		if (
			entry === null ||
			typeof entry !== "object" ||
			(entry as { success?: unknown }).success !== true ||
			(entry as { error?: unknown }).error !== undefined ||
			typeof (entry as { result?: unknown }).result !== "string"
		) {
			return undefined;
		}
		const payload = (entry as { result: string }).result;
		if (
			payload.length === 0 ||
			payload.includes(OUTDATED_FILE_CONTENT) ||
			payload.includes("...[truncated")
		) {
			return undefined;
		}
		return { entry: entry as Record<string, unknown>, payload };
	}

	private removeDanglingDuplicateReadReferences(
		messages: Message[],
		references: DuplicateReadReference[],
	): Message[] {
		const availableAnchorIds = new Set<string>();
		for (const message of messages) {
			if (!Array.isArray(message.content)) {
				continue;
			}
			for (const block of message.content) {
				if (block.type !== "tool_result" || block.is_error === true) {
					continue;
				}
				if (this.toDuplicateReadParsedEntry(block.content)) {
					availableAnchorIds.add(block.tool_use_id);
				}
			}
		}
		let changed = false;
		const nextMessages = messages.map((message) => {
			if (!Array.isArray(message.content)) {
				return message;
			}
			let messageChanged = false;
			const content = message.content.map((block) => {
				if (block.type !== "tool_result" || !Array.isArray(block.content)) {
					return block;
				}
				const textEntry = block.content.find(
					(entry) =>
						entry.type === "text" &&
						references.some((reference) => reference.text === entry.text),
				);
				if (!textEntry || textEntry.type !== "text") {
					return block;
				}
				const anchorId = references.find(
					(reference) => reference.text === textEntry.text,
				)?.anchorId;
				if (anchorId && availableAnchorIds.has(anchorId)) {
					return block;
				}
				messageChanged = true;
				return {
					...block,
					content: [
						{
							type: "text" as const,
							text: "The read completed successfully, but its referenced duplicate content is unavailable in the final provider projection. This result must not be treated as a source of the missing content.",
						},
					],
				};
			});
			if (!messageChanged) {
				return message;
			}
			changed = true;
			return { ...message, content };
		});
		return changed ? nextMessages : messages;
	}

	private toDuplicateReadReference(
		block: ToolResultContent,
		anchor: DuplicateReadAnchor,
	): ToolResultContent {
		const locator = anchor.locator;
		const windowDescription = this.isFullFileRead(locator)
			? "the same file window"
			: `lines ${locator.startLine ?? 1}-${locator.endLine ?? "EOF"} of the same file`;
		const text = `[same content as earlier read result ${anchor.toolUseId}] The read completed successfully and returned byte-identical content for ${windowDescription}. The referenced result remains the visible source of that content.`;
		return {
			...block,
			content: [
				{
					type: "text",
					text,
				},
			],
		};
	}

	private reindex(messages: Message[]): void {
		const tailUnchanged =
			this.indexedMessageCount === 0 ||
			(messages.length >= this.indexedMessageCount &&
				messages[this.indexedMessageCount - 1] === this.indexedTailRef);
		if (messages.length < this.indexedMessageCount || !tailUnchanged) {
			this.resetIndexes();
		}

		for (let i = this.indexedMessageCount; i < messages.length; i++) {
			const message = messages[i];
			if (!Array.isArray(message.content)) {
				continue;
			}

			for (let j = 0; j < message.content.length; j++) {
				const block = message.content[j];
				if (block.type === "file") {
					this.latestFullContentOwnerByPathCache.set(
						block.path,
						`file:${i}:${j}`,
					);
				} else if (block.type === "tool_use") {
					const normalizedName = block.name.toLowerCase();
					this.toolNameByIdCache.set(block.id, normalizedName);
					if (this.isReadTool(normalizedName)) {
						const locators = this.extractLocatorsFromReadToolInput(block.input);
						if (locators.length > 0) {
							this.readLocatorsByToolUseIdCache.set(block.id, locators);
						}
					}
				} else if (block.type === "tool_result") {
					const toolName = this.resolveToolName(block);
					if (!this.isReadTool(toolName) || block.is_error === true) {
						continue;
					}
					const locators = this.getReadLocators(block);
					for (const locator of locators) {
						this.latestReadToolUseByLocatorCache.set(
							this.toReadLocatorKey(locator),
							block.tool_use_id,
						);
						if (this.isFullFileRead(locator)) {
							this.latestFullContentOwnerByPathCache.set(
								locator.path,
								block.tool_use_id,
							);
						}
					}
				}
			}
		}
		this.indexedMessageCount = messages.length;
		this.indexedTailRef =
			messages.length > 0 ? messages[messages.length - 1] : undefined;
	}

	/** Commits pending stale-read rewrites once reclaimable bytes cross the threshold. */
	private commitOutdatedRewrites(messages: Message[]): void {
		const pending = new Map<string, Set<string>>();
		const seenToolUseIds = new Set<string>();
		let pendingBytes = 0;

		for (const message of messages) {
			if (!Array.isArray(message.content)) {
				continue;
			}
			for (const block of message.content) {
				if (block.type !== "tool_result" || block.is_error === true) {
					continue;
				}
				const toolName = this.resolveToolName(block);
				if (!this.isReadTool(toolName)) {
					continue;
				}
				seenToolUseIds.add(block.tool_use_id);
				const committed = this.committedOutdatedRewrites.get(block.tool_use_id);
				const newKeys = new Set<string>();
				const validKeys = new Set<string>();
				for (const locator of this.getReadLocators(block)) {
					const key = this.toReadLocatorKey(locator);
					if (!this.isOutdatedReadLocator(locator, block.tool_use_id)) {
						continue;
					}
					validKeys.add(key);
					if (!committed?.has(key)) {
						newKeys.add(key);
					}
				}
				// Rollback can make a committed locator current again.
				if (committed) {
					for (const key of committed) {
						if (!validKeys.has(key)) {
							committed.delete(key);
						}
					}
					if (committed.size === 0) {
						this.committedOutdatedRewrites.delete(block.tool_use_id);
					}
				}
				if (newKeys.size === 0) {
					continue;
				}
				let keys = pending.get(block.tool_use_id);
				if (!keys) {
					keys = new Set<string>();
					pending.set(block.tool_use_id, keys);
				}
				for (const key of newKeys) {
					keys.add(key);
				}
				// Attribute provider-bound bytes to the newly-stale locators, not
				// raw history bytes or the whole block.
				pendingBytes += this.estimateOutdatedReclaimBytes(
					block.content,
					newKeys,
				);
			}
		}

		for (const toolUseId of this.committedOutdatedRewrites.keys()) {
			if (!seenToolUseIds.has(toolUseId)) {
				this.committedOutdatedRewrites.delete(toolUseId);
			}
		}

		if (pending.size === 0 || pendingBytes < this.minOutdatedRewriteBytes) {
			return;
		}

		for (const [toolUseId, keys] of pending) {
			let committed = this.committedOutdatedRewrites.get(toolUseId);
			if (!committed) {
				committed = new Set<string>();
				this.committedOutdatedRewrites.set(toolUseId, committed);
			}
			for (const key of keys) {
				committed.add(key);
			}
		}
	}

	/** Estimates reclaimable bytes for stale locators inside one tool-result block. */
	private estimateOutdatedReclaimBytes(
		content: ToolResultContent["content"],
		outdatedKeys: ReadonlySet<string>,
	): number {
		const allLocators = this.extractReadLocatorsFromToolResultContent(content);
		const blockFullyOutdated =
			allLocators.length > 0 &&
			allLocators.every((locator) =>
				outdatedKeys.has(this.toReadLocatorKey(locator)),
			);

		const attributeText = (text: string): number => {
			let parsed: unknown;
			try {
				parsed = JSON.parse(text);
			} catch {
				return blockFullyOutdated || allLocators.length === 0
					? utf8ByteLength(this.truncateMiddle(text))
					: 0;
			}
			const entries = Array.isArray(parsed) ? parsed : [parsed];
			let total = 0;
			for (const entry of entries) {
				const locator = this.extractLocatorFromResultEntry(entry);
				if (locator && outdatedKeys.has(this.toReadLocatorKey(locator))) {
					total += this.providerBoundEntryBytes(entry);
				}
			}
			return total;
		};

		if (typeof content === "string") {
			return attributeText(content);
		}
		// Image siblings are rewritten positionally, so count them positionally too.
		const outdatedKeySet = new Set(outdatedKeys);
		let outdatedImageCount = 0;
		for (const entry of content) {
			if (entry.type === "text") {
				outdatedImageCount += this.countOutdatedImageEntries(
					entry.text,
					outdatedKeySet,
				);
			}
		}
		let total = 0;
		for (const entry of content) {
			if (entry.type === "text") {
				total += attributeText(entry.text);
			} else if (entry.type === "image") {
				if (outdatedImageCount > 0) {
					outdatedImageCount -= 1;
					total += utf8ByteLength(entry.data);
				}
			} else if (isStructuredToolResultEntry(entry)) {
				const locator = this.extractLocatorFromResultEntry(entry);
				if (locator && outdatedKeys.has(this.toReadLocatorKey(locator))) {
					total += this.providerBoundEntryBytes(entry);
				}
			} else if (entry.type === "file") {
				if (
					outdatedKeys.has(
						this.toReadLocatorKey({
							path: entry.path,
							startLine: null,
							endLine: null,
						}),
					)
				) {
					total += utf8ByteLength(this.truncateMiddle(entry.content));
				}
			}
		}
		return total;
	}

	private providerBoundEntryBytes(entry: unknown): number {
		const providerBound = this.truncateNestedStrings(entry);
		return utf8ByteLength(JSON.stringify(providerBound));
	}

	private addMissingToolResults(messages: Message[]): Message[] {
		const existingToolResultIds = this.collectToolResultIds(messages);
		const repaired: Message[] = [];
		const pendingMissingToolCalls = new Map<string, string>();
		let changed = false;

		const flushMissing = () => {
			if (pendingMissingToolCalls.size === 0) {
				return;
			}
			pushRepairedMessage(
				this.createMissingToolResultMessage(pendingMissingToolCalls),
			);
			pendingMissingToolCalls.clear();
			changed = true;
		};

		const pushRepairedMessage = (message: Message) => {
			const previous = repaired.at(-1);
			if (this.shouldMergeUserAfterToolResults(previous, message)) {
				repaired[repaired.length - 1] = {
					...previous,
					content: [
						...previous.content,
						...this.contentBlocksForUserMerge(message.content),
					],
				};
				changed = true;
				return;
			}
			repaired.push(message);
		};

		for (const message of messages) {
			if (this.isToolResultOnlyMessage(message)) {
				pushRepairedMessage(
					this.appendMissingToolResults(message, pendingMissingToolCalls),
				);
				if (pendingMissingToolCalls.size > 0) {
					pendingMissingToolCalls.clear();
					changed = true;
				}
				continue;
			}

			if (Array.isArray(message.content)) {
				const toolResults = message.content.filter(
					(block): block is ToolResultContent => block.type === "tool_result",
				);
				const otherBlocks = message.content.filter(
					(block) => block.type !== "tool_result",
				);

				if (toolResults.length > 0) {
					const toolResultMessage = this.appendMissingToolResults(
						{
							...message,
							role: "user",
							content: toolResults,
						},
						pendingMissingToolCalls,
					);
					pushRepairedMessage(toolResultMessage);
					if (pendingMissingToolCalls.size > 0) {
						pendingMissingToolCalls.clear();
					}
					changed = true;
				}

				if (otherBlocks.length > 0 || toolResults.length === 0) {
					if (toolResults.length === 0) {
						flushMissing();
					}
					const nextMessage =
						toolResults.length > 0
							? {
									...message,
									content: otherBlocks,
								}
							: message;
					pushRepairedMessage(nextMessage);
					if (nextMessage.role === "assistant") {
						this.trackMissingToolCalls(
							nextMessage,
							existingToolResultIds,
							pendingMissingToolCalls,
						);
					}
				}
				continue;
			}

			flushMissing();
			pushRepairedMessage(message);
		}

		flushMissing();
		return changed ? repaired : messages;
	}

	private appendMissingToolResults(
		message: Message,
		pendingMissingToolCalls: ReadonlyMap<string, string>,
	): Message {
		if (pendingMissingToolCalls.size === 0 || !Array.isArray(message.content)) {
			return message;
		}
		return {
			...message,
			role: "user",
			content: [
				...message.content,
				...this.createMissingToolResultBlocks(pendingMissingToolCalls),
			],
		};
	}

	private shouldMergeUserAfterToolResults(
		previous: Message | undefined,
		next: Message,
	): previous is Message & { content: ToolResultContent[] } {
		// A runtime-owned recovery instruction carries narrow recovery
		// attribution that must stay with its own message; merging it into the
		// preceding tool-result message would drop that attribution across the
		// installed host preparation path (ACT-CLINEMM-RID-02-C1, F02). The
		// canonical provider-visible projection also keeps it separate.
		if (runtimeOwnedAttributionMetadata(next) !== undefined) {
			return false;
		}
		return (
			previous?.role === "user" &&
			next.role === "user" &&
			this.isToolResultOnlyMessage(previous) &&
			this.contentBlocksForUserMerge(next.content).length > 0
		);
	}

	private contentBlocksForUserMerge(
		content: Message["content"],
	): ContentBlock[] {
		return typeof content === "string"
			? content.length > 0
				? [{ type: "text", text: content } satisfies TextContent]
				: []
			: content;
	}

	private collectToolResultIds(messages: Message[]): Set<string> {
		const ids = new Set<string>();
		for (const message of messages) {
			if (!Array.isArray(message.content)) {
				continue;
			}
			for (const block of message.content) {
				if (block.type === "tool_result") {
					ids.add(block.tool_use_id);
				}
			}
		}
		return ids;
	}

	private isToolResultOnlyMessage(message: Message): boolean {
		return (
			message.role === "user" &&
			Array.isArray(message.content) &&
			message.content.length > 0 &&
			message.content.every((block) => block.type === "tool_result")
		);
	}

	private trackMissingToolCalls(
		message: Message,
		existingToolResultIds: Set<string>,
		pendingMissingToolCalls: Map<string, string>,
	): void {
		if (!Array.isArray(message.content)) {
			return;
		}
		for (const block of message.content) {
			if (block.type !== "tool_use" || existingToolResultIds.has(block.id)) {
				continue;
			}
			pendingMissingToolCalls.set(block.id, block.name);
		}
	}

	private createMissingToolResultMessage(
		toolCalls: ReadonlyMap<string, string>,
	): Message {
		return {
			role: "user",
			content: this.createMissingToolResultBlocks(toolCalls),
		};
	}

	private createMissingToolResultBlocks(
		toolCalls: ReadonlyMap<string, string>,
	): ToolResultContent[] {
		return Array.from(toolCalls, ([toolUseId, toolName]) => ({
			type: "tool_result",
			tool_use_id: toolUseId,
			name: toolName,
			content: [
				{
					type: "text",
					text: this.formatMissingToolResultText(toolName),
				},
			],
			is_error: true,
		}));
	}

	private formatMissingToolResultText(toolName: string): string {
		return toolName
			? `${MISSING_TOOL_RESULT_TEXT} Tool: ${toolName}.`
			: MISSING_TOOL_RESULT_TEXT;
	}

	private resetIndexes(): void {
		this.indexedMessageCount = 0;
		this.indexedTailRef = undefined;
		this.toolNameByIdCache.clear();
		this.readLocatorsByToolUseIdCache.clear();
		this.latestReadToolUseByLocatorCache.clear();
		this.latestFullContentOwnerByPathCache.clear();
		this.readResultLocatorCache = new WeakMap<object, ReadLocator[]>();
	}

	private getReadLocators(block: ToolResultContent): ReadLocator[] {
		const blockRef = block as unknown as object;
		let parsed = this.readResultLocatorCache.get(blockRef);
		if (parsed === undefined) {
			parsed = this.extractReadLocatorsFromToolResultContent(block.content);
			this.readResultLocatorCache.set(blockRef, parsed);
		}
		if (parsed.length > 0) {
			return parsed;
		}
		return this.readLocatorsByToolUseIdCache.get(block.tool_use_id) ?? [];
	}

	private extractLocatorsFromReadToolInput(input: unknown): ReadLocator[] {
		if (!input || typeof input !== "object") {
			return [];
		}

		const record = input as Record<string, unknown>;
		const locators: ReadLocator[] = [];
		const direct = this.extractLocatorFromReadRequest(record);
		if (direct) {
			locators.push(direct);
		}

		if (Array.isArray(record.files)) {
			for (const value of record.files) {
				const locator = this.extractLocatorFromReadRequest(value);
				if (locator) {
					locators.push(locator);
				}
			}
		}

		if (Array.isArray(record.file_paths)) {
			for (const value of record.file_paths) {
				if (typeof value === "string" && value.length > 0) {
					locators.push({ path: value, startLine: null, endLine: null });
				}
			}
		}

		return this.dedupeReadLocators(locators);
	}

	private extractReadLocatorsFromToolResultContent(
		content: ToolResultContent["content"],
	): ReadLocator[] {
		if (typeof content === "string") {
			return this.tryParseReadLocators(content);
		}
		const locators: ReadLocator[] = [];
		for (const entry of content) {
			if (entry.type === "text") {
				locators.push(...this.tryParseReadLocators(entry.text));
				continue;
			}
			if (isStructuredToolResultEntry(entry)) {
				const locator = this.extractLocatorFromResultEntry(entry);
				if (locator) {
					locators.push(locator);
				}
			}
		}
		return this.dedupeReadLocators(locators);
	}

	private tryParseReadLocators(text: string): ReadLocator[] {
		try {
			return this.extractLocatorsFromParsedReadResult(JSON.parse(text));
		} catch {
			return [];
		}
	}

	private extractLocatorsFromParsedReadResult(value: unknown): ReadLocator[] {
		if (Array.isArray(value)) {
			const locators: ReadLocator[] = [];
			for (const item of value) {
				const locator = this.extractLocatorFromResultEntry(item);
				if (locator) {
					locators.push(locator);
				}
			}
			return this.dedupeReadLocators(locators);
		}
		const locator = this.extractLocatorFromResultEntry(value);
		return locator ? [locator] : [];
	}

	private extractLocatorFromReadRequest(
		value: unknown,
	): ReadLocator | undefined {
		if (!value || typeof value !== "object") {
			return undefined;
		}
		const record = value as Record<string, unknown>;
		const path = this.extractPath(record);
		if (!path) {
			return undefined;
		}
		return {
			path,
			startLine: this.extractLineNumber(record.start_line),
			endLine: this.extractLineNumber(record.end_line),
		};
	}

	private extractLocatorFromResultEntry(
		value: unknown,
	): ReadLocator | undefined {
		if (!value || typeof value !== "object") {
			return undefined;
		}
		const record = value as Record<string, unknown>;
		const path = this.extractPath(record);
		if (path) {
			return {
				path,
				startLine: this.extractLineNumber(record.start_line),
				endLine: this.extractLineNumber(record.end_line),
			};
		}
		if (typeof record.query === "string" && record.query.length > 0) {
			return this.parseReadQuery(record.query);
		}
		return undefined;
	}

	private extractPath(record: Record<string, unknown>): string | undefined {
		const candidates = [record.path, record.file_path, record.filePath];
		for (const candidate of candidates) {
			if (typeof candidate === "string" && candidate.length > 0) {
				return candidate;
			}
		}
		return undefined;
	}

	private extractLineNumber(value: unknown): number | null {
		return typeof value === "number" && Number.isInteger(value) ? value : null;
	}

	private parseReadQuery(query: string): ReadLocator {
		const match = /^(.*):(\d+)-(EOF|\d+)$/.exec(query);
		if (!match) {
			return { path: query, startLine: null, endLine: null };
		}
		return {
			path: match[1],
			startLine: Number(match[2]),
			endLine: match[3] === "EOF" ? null : Number(match[3]),
		};
	}

	private dedupeReadLocators(locators: ReadLocator[]): ReadLocator[] {
		const unique = new Map<string, ReadLocator>();
		for (const locator of locators) {
			unique.set(this.toReadLocatorKey(locator), locator);
		}
		return Array.from(unique.values());
	}

	private toReadLocatorKey(locator: ReadLocator): string {
		if (this.isFullFileRead(locator)) {
			return locator.path;
		}
		return `${locator.path}:${locator.startLine ?? 1}-${locator.endLine ?? "EOF"}`;
	}

	private isFullFileRead(locator: ReadLocator): boolean {
		return locator.startLine == null && locator.endLine == null;
	}

	private isOutdatedReadLocator(
		locator: ReadLocator,
		toolUseId: string,
	): boolean {
		const fullOwner = this.latestFullContentOwnerByPathCache.get(locator.path);
		if (fullOwner && fullOwner !== toolUseId) {
			return true;
		}
		return (
			this.latestReadToolUseByLocatorCache.get(
				this.toReadLocatorKey(locator),
			) !== toolUseId
		);
	}

	private replaceOutdatedReadContent(
		content: ToolResultContent["content"],
		outdated: ReadLocator[],
	): ToolResultContent["content"] {
		const outdatedKeys = new Set(outdated.map((l) => this.toReadLocatorKey(l)));
		const outdatedPaths = new Set(outdated.map((l) => l.path));

		if (typeof content === "string") {
			return (
				this.replaceOutdatedInString(content, outdatedKeys) ??
				OUTDATED_FILE_CONTENT
			);
		}

		// Image entries are paired with text result markers, so rewrite them positionally.
		let pendingImageReplacements = 0;
		for (const entry of content) {
			if (entry.type === "text") {
				pendingImageReplacements += this.countOutdatedImageEntries(
					entry.text,
					outdatedKeys,
				);
			}
		}

		return content.map((entry) => {
			if (entry.type === "file") {
				if (!outdatedPaths.has(entry.path)) {
					return entry;
				}
				return { ...entry, content: OUTDATED_FILE_CONTENT };
			}
			if (entry.type === "image") {
				if (pendingImageReplacements === 0) {
					return entry;
				}
				pendingImageReplacements -= 1;
				return {
					type: "text",
					text: OUTDATED_FILE_CONTENT,
				} satisfies TextContent;
			}
			if (isStructuredToolResultEntry(entry)) {
				return this.replaceOutdatedReadEntry(
					entry,
					outdatedKeys,
				) as typeof entry;
			}
			if (entry.type !== "text") {
				return entry;
			}
			const replaced = this.replaceOutdatedInString(entry.text, outdatedKeys);
			if (replaced === null) {
				return { ...entry, text: OUTDATED_FILE_CONTENT };
			}
			return replaced === entry.text ? entry : { ...entry, text: replaced };
		});
	}

	private countOutdatedImageEntries(
		text: string,
		outdatedKeys: Set<string>,
	): number {
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch {
			return 0;
		}
		const entries = Array.isArray(parsed) ? parsed : [parsed];
		let count = 0;
		for (const entry of entries) {
			if (!entry || typeof entry !== "object") {
				continue;
			}
			const record = entry as Record<string, unknown>;
			const locator = this.extractLocatorFromResultEntry(record);
			if (!locator) {
				continue;
			}
			if (!outdatedKeys.has(this.toReadLocatorKey(locator))) {
				continue;
			}
			if (
				record.result === "Successfully read image" ||
				record.content === "Successfully read image"
			) {
				count += 1;
			}
		}
		return count;
	}

	private replaceOutdatedInString(
		text: string,
		outdatedKeys: Set<string>,
	): string | null {
		let parsed: unknown;
		try {
			parsed = JSON.parse(text);
		} catch {
			return null;
		}
		const replaced = Array.isArray(parsed)
			? parsed.map((entry) =>
					this.replaceOutdatedReadEntry(entry, outdatedKeys),
				)
			: this.replaceOutdatedReadEntry(parsed, outdatedKeys);
		return JSON.stringify(replaced);
	}

	private replaceOutdatedReadEntry(
		entry: unknown,
		outdatedKeys: Set<string>,
	): unknown {
		if (!entry || typeof entry !== "object") {
			return entry;
		}
		const locator = this.extractLocatorFromResultEntry(entry);
		if (!locator || !outdatedKeys.has(this.toReadLocatorKey(locator))) {
			return entry;
		}
		const record = { ...(entry as Record<string, unknown>) };
		if (typeof record.result === "string") {
			record.result = OUTDATED_FILE_CONTENT;
		} else if (typeof record.content === "string") {
			record.content = OUTDATED_FILE_CONTENT;
		} else {
			record.result = OUTDATED_FILE_CONTENT;
		}
		// ACT-CLINEMM-HAA-03-04 (F2): the observation this assertion was minted
		// for is no longer delivered — its content was replaced by the
		// stale-read marker — so the assertion is dropped with the content it
		// qualified instead of being advertised through the shaped result.
		delete record.sourceRevision;
		return record;
	}

	private isReadTool(toolName: string | undefined): boolean {
		return !!toolName && READ_TOOL_NAMES.has(toolName);
	}

	/**
	 * Tool results can outlive their paired tool_use block (compacted or
	 * imported histories), so fall back to the name carried on the result
	 * itself when the id lookup misses.
	 */
	private resolveToolName(block: ToolResultContent): string | undefined {
		const cached = this.toolNameByIdCache.get(block.tool_use_id);
		if (cached !== undefined) {
			return cached;
		}
		return typeof block.name === "string" && block.name.length > 0
			? block.name.toLowerCase()
			: undefined;
	}

	private truncateToolResultContent(
		content: ToolResultContent["content"],
		toolUseId: string,
	): ToolResultContent["content"] {
		// ACT-CLINEMM-HAA-04-01: one ordinary all-text tool result (a string or
		// an ordered array of plain text entries with no special semantic
		// metadata) is bounded once, as a whole, by `maxToolResultChars`.
		// Segmentation must not multiply the per-result budget. Structured,
		// file/sourceRevision-bearing, mixed-media and recovery-notice entries
		// keep their incumbent per-entry behavior (out of scope for HAA-04-01).
		if (typeof content === "string") {
			const projection = projectEligibleAllText(
				content,
				this.maxToolResultChars,
				TRUNCATE_MARKER_DEFAULT,
			);
			if (projection.kind === "refused") {
				this.recordRefusedEligibleResult(
					toolUseId,
					content.length,
					"string",
				);
				return content;
			}
			return projection.kind === "truncated" ? projection.text : content;
		}
		if (
			content.every(
				(entry) =>
					isPlainTextResultEntry(entry) && !this.recoveryNotices.has(entry),
			)
		) {
			const logicalText = content
				.map((entry) => (entry as TextContent).text)
				.join("");
			const projection = projectEligibleAllText(
				logicalText,
				this.maxToolResultChars,
				TRUNCATE_MARKER_DEFAULT,
			);
			if (projection.kind === "refused") {
				this.recordRefusedEligibleResult(
					toolUseId,
					logicalText.length,
					"split-array",
				);
				return content;
			}
			if (projection.kind === "truncated") {
				// The logical payload is retained as one ordered plain-text
				// entry. The provider formatter emits ONE tool-result
				// occurrence for this block; head/tail order is preserved.
				return [{ type: "text", text: projection.text }];
			}
			// unchanged: preserve the original entries.
			return content;
		}
		// ACT-CLINEMM-HAA-04-02: an eligible ordered array of
		// `ToolOperationResult`-shaped records is bounded ONCE, as a whole
		// occurrence, by the SAME `maxToolResultChars`. Mixed-media, unknown-key
		// and otherwise unsupported shapes stay ineligible and keep the
		// incumbent per-entry path below.
		const structuredProjection = projectEligibleStructuredOperations(
			content,
			this.maxToolResultChars,
			TRUNCATE_MARKER_DEFAULT,
		);
		if (structuredProjection.kind === "refused") {
			this.recordRefusedEligibleResult(
				toolUseId,
				structuredProjection.logicalLength,
				"structured",
			);
			return content;
		}
		if (structuredProjection.kind === "unchanged") {
			// Every in-scope value is already within the aggregate cap: exact
			// original records, same order, no generated omissions.
			return content;
		}
		if (structuredProjection.kind === "projected") {
			// ACT-CLINEMM-HAA-04-02-C2: remember the TRUE ORIGIN of every shaped
			// mutable slot so the late aggregate byte-budget stage can reproject
			// from the original with ONE cumulative exact marker (never from the
			// already shaped slot, whose generated stage-1 marker would otherwise
			// be recounted as original payload).
			for (const omission of structuredProjection.omissions) {
				const originRecord = content[omission.recordIndex] as unknown as
					| Record<string, unknown>
					| undefined;
				const originText = originRecord?.[omission.key];
				if (typeof originText === "string") {
					this.structuredSlotOrigins.set(
						structuredSlotOriginKey(
							toolUseId,
							omission.recordIndex,
							omission.key,
						),
						originText,
					);
				}
			}
			return structuredProjection.records as unknown as ToolResultContent["content"];
		}
		return content.map((entry) => {
			if (this.recoveryNotices.has(entry)) return entry;
			if (entry.type === "file") {
				const next = this.truncateMiddle(entry.content);
				return next === entry.content ? entry : { ...entry, content: next };
			}
			if (entry.type === "text") {
				const next = this.truncateMiddle(entry.text);
				return next === entry.text ? entry : { ...entry, text: next };
			}
			if (isStructuredToolResultEntry(entry)) {
				return this.truncateNestedStrings(entry) as typeof entry;
			}
			return entry;
		});
	}

	/**
	 * ACT-CLINEMM-HAA-04-01-C1: record one eligible all-text projection REFUSAL
	 * for the current build. The caller keeps the original content (canonical
	 * bytes preserved) but the containing request must NOT be admitted; the
	 * provider-preparation/admission boundary consumes this record.
	 */
	private recordRefusedEligibleResult(
		toolUseId: string,
		logicalLength: number,
		representation: RefusedEligibleToolResult["representation"],
	): void {
		this.refusedEligibleResults.push({
			toolUseId,
			cap: this.maxToolResultChars,
			logicalLength,
			representation,
		});
	}

	/**
	 * ACT-CLINEMM-HAA-04-01-C1: the eligible all-text tool-result refusals
	 * recorded by the most recent `buildForApi` call. Read-only snapshot; the
	 * production admission boundary consumes it before provider dispatch.
	 */
	getRefusedEligibleToolResults(): readonly RefusedEligibleToolResult[] {
		return this.refusedEligibleResults;
	}

	/**
	 * Deep-truncates string values inside structured tool outputs (e.g.
	 * `ToolOperationResult[]` from run_commands/read_files), which carry the
	 * payload in untyped `{query, result, ...}` fields rather than text
	 * blocks. Image blocks are left intact so base64 payloads survive.
	 */
	private truncateNestedStrings(value: unknown): unknown {
		if (typeof value === "string") {
			return this.truncateMiddle(value);
		}
		if (Array.isArray(value)) {
			let changed = false;
			const next = value.map((item) => {
				const out = this.truncateNestedStrings(item);
				if (out !== item) {
					changed = true;
				}
				return out;
			});
			return changed ? next : value;
		}
		if (value !== null && typeof value === "object") {
			if (isBinaryContentLike(value)) {
				return value;
			}
			let changed = false;
			const next: Record<string, unknown> = {};
			for (const [key, item] of Object.entries(value)) {
				const out = this.truncateNestedStrings(item);
				if (out !== item) {
					changed = true;
				}
				next[key] = out;
			}
			if (changed) {
				// ACT-CLINEMM-HAA-03-04 (F2): the budget shaping removed source
				// content from this structured tool result, so the
				// `sourceRevision` assertion minted for the COMPLETE observation
				// is no longer a qualified view of what the consumer receives.
				// It is dropped rather than advertised through a shaped result.
				delete next.sourceRevision;
			}
			return changed ? next : value;
		}
		return value;
	}

	private truncateMiddle(text: string): string {
		return truncateMiddleByChars(
			text,
			this.maxToolResultChars,
			TRUNCATE_MARKER_DEFAULT,
		);
	}

	private truncateAssistantText(text: string): string {
		if (this.hasRepeatedToolCallMarkup(text)) {
			return truncateMiddleByChars(
				text,
				this.maxAssistantToolMarkupChars,
				TRUNCATE_ASSISTANT_TOOL_MARKUP_MARKER,
			);
		}
		return truncateMiddleByChars(
			text,
			this.maxAssistantTextChars,
			TRUNCATE_ASSISTANT_TEXT_MARKER,
		);
	}

	private hasRepeatedToolCallMarkup(text: string): boolean {
		if (text.length <= this.maxAssistantToolMarkupChars) {
			return false;
		}
		let count = 0;
		for (const _match of text.matchAll(TOOL_CALL_MARKUP_PATTERN)) {
			count += 1;
			if (count >= REPEATED_TOOL_CALL_MARKUP_THRESHOLD) {
				return true;
			}
		}
		return false;
	}

	private truncateToTotalTextBudget(messages: Message[]): Message[] {
		let totalBytes = this.countMessageTextBytes(messages);
		if (totalBytes <= this.maxTotalTextBytes) {
			return messages;
		}

		const next = messages.map((message) => {
			if (!Array.isArray(message.content)) {
				return { ...message };
			}
			return {
				...message,
				content: message.content.map((block) => {
					const cloned = cloneContentBlockForMutation(block);
					if (
						block.type === "tool_result" &&
						cloned.type === "tool_result" &&
						Array.isArray(block.content) &&
						Array.isArray(cloned.content)
					) {
						block.content.forEach((entry, index) => {
							if (this.recoveryNotices.has(entry))
								this.recoveryNotices.add(cloned.content[index] as object);
						});
					}
					return cloned;
				}),
			};
		});

		const candidates = this.collectTruncationCandidates(next);
		const retentionFloor = Math.floor(
			this.maxTotalTextBytes / (2 * Math.max(1, candidates.length)),
		);
		for (const candidate of candidates) {
			if (totalBytes <= this.maxTotalTextBytes) {
				break;
			}
			const currentBytes = candidate.byteLength;
			const minBytes = Math.min(candidate.minBytes, retentionFloor);
			if (currentBytes <= minBytes) {
				continue;
			}
			const overflow = totalBytes - this.maxTotalTextBytes;
			const targetBytes = Math.max(minBytes, currentBytes - overflow);
			// ACT-CLINEMM-HAA-04-02-C2: a qualified structured mutable slot
			// carries an explicit ORIGIN-AWARE late-shape decision. It returns
			// the truthful value to commit, or `null` when the byte target
			// cannot hold a truthful smaller projection — in which case the
			// previously valid projection is RETAINED, the aggregate shortfall
			// stays recorded honestly in `totalBytes`, and the supporting
			// `sourceRevision` is NOT dropped. Never an ambiguous empty string.
			let truncated: string | null;
			if (candidate.lateShape) {
				truncated = candidate.lateShape(targetBytes);
			} else {
				truncated = truncateMiddleToBytes(
					candidate.get(),
					targetBytes,
					candidate.makeMarker,
				);
			}
			if (truncated === null) {
				continue;
			}
			candidate.set(truncated);
			totalBytes -= currentBytes - utf8ByteLength(truncated);
		}

		return next;
	}

	private countMessageTextBytes(messages: Message[]): number {
		let total = 0;
		for (const message of messages) {
			if (typeof message.content === "string") {
				total += utf8ByteLength(message.content);
				continue;
			}
			for (const block of message.content) {
				if (block.type === "text") {
					total += utf8ByteLength(block.text);
				} else if (block.type === "thinking") {
					total += utf8ByteLength(block.thinking);
				} else if (block.type === "file") {
					total += utf8ByteLength(block.content);
				} else if (block.type === "tool_use") {
					// Model-generated tool arguments ship on the wire too. Counting
					// them keeps the budget honest; if tool results alone cannot
					// absorb the overflow, oversized argument strings are truncated
					// as a last resort (see collectTruncationCandidates).
					total += countNestedStringBytes(block.input);
				} else if (block.type === "tool_result") {
					if (typeof block.content === "string") {
						total += utf8ByteLength(block.content);
					} else {
						for (const entry of block.content) {
							if (entry.type === "text") {
								total += utf8ByteLength(entry.text);
							} else if (entry.type === "file") {
								total += utf8ByteLength(entry.content);
							} else if (isStructuredToolResultEntry(entry)) {
								total += countNestedStringBytes(entry);
							}
						}
					}
				}
			}
		}
		return total;
	}

	private collectTruncationCandidates(
		messages: Message[],
	): TruncationCandidate[] {
		const resultCandidates: TruncationCandidate[] = [];
		const inputCandidates: TruncationCandidate[] = [];
		for (const message of messages) {
			if (message.role === "assistant" && typeof message.content === "string") {
				resultCandidates.push({
					byteLength: utf8ByteLength(message.content),
					minBytes: MIN_TOTAL_BUDGET_ASSISTANT_TEXT_BYTES,
					makeMarker: TRUNCATE_ASSISTANT_TEXT_BUDGET_MARKER,
					get: () => message.content as string,
					set: (value) => {
						message.content = value;
					},
				});
				continue;
			}
			if (!Array.isArray(message.content)) {
				continue;
			}
			for (const block of message.content) {
				if (block.type === "tool_use") {
					collectNestedStringCandidates(block.input, inputCandidates);
					continue;
				}
				if (message.role === "assistant" && block.type === "text") {
					resultCandidates.push({
						byteLength: utf8ByteLength(block.text),
						minBytes: MIN_TOTAL_BUDGET_ASSISTANT_TEXT_BYTES,
						makeMarker: TRUNCATE_ASSISTANT_TEXT_BUDGET_MARKER,
						get: () => block.text,
						set: (value) => {
							block.text = value;
						},
					});
					continue;
				}
				if (block.type !== "tool_result") {
					continue;
				}
				if (typeof block.content === "string") {
					resultCandidates.push({
						byteLength: utf8ByteLength(block.content),
						minBytes: MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES,
						makeMarker: TRUNCATE_MARKER_BUDGET,
						get: () => block.content as string,
						set: (value) => {
							block.content = value;
						},
					});
					continue;
				}
				// ACT-CLINEMM-HAA-04-02-C1: when the whole tool_result content is
				// a QUALIFIED structured occurrence (every entry is an eligible
				// ToolOperationResult-shaped record), the aggregate byte budget
				// may rewrite ONLY the mutable payload slots (result/error).
				// Protected operation identity — query, status, recognized facts,
				// retained sourceRevision — is never a rewriting candidate.
				const qualifiedStructured =
					block.content.length > 0 &&
					block.content.every((entry) => isEligibleOperationRecord(entry));
				for (
					let entryIndex = 0;
					entryIndex < block.content.length;
					entryIndex += 1
				) {
					const entry = block.content[entryIndex] as (typeof block.content)[number];
					if (this.recoveryNotices.has(entry)) continue;
					if (qualifiedStructured && isEligibleOperationRecord(entry)) {
						collectStructuredMutableCandidates(
							entry,
							resultCandidates,
							block.tool_use_id,
							entryIndex,
							this.structuredSlotOrigins,
						);
						continue;
					}
					if (entry.type === "text") {
						resultCandidates.push({
							byteLength: utf8ByteLength(entry.text),
							minBytes: MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES,
							makeMarker: TRUNCATE_MARKER_BUDGET,
							get: () => entry.text,
							set: (value) => {
								entry.text = value;
							},
						});
					} else if (entry.type === "file") {
						resultCandidates.push({
							byteLength: utf8ByteLength(entry.content),
							minBytes: MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES,
							makeMarker: TRUNCATE_MARKER_BUDGET,
							get: () => entry.content,
							set: (value) => {
								entry.content = value;
							},
						});
					} else if (isStructuredToolResultEntry(entry)) {
						collectNestedStringCandidates(entry, resultCandidates);
					}
				}
			}
		}
		// Tool results and assistant text truncate first; model-generated
		// tool_use arguments are a last resort because some providers
		// revalidate or replay them. All three being candidates keeps the
		// budget reclaimable no matter which side carries the overflow.
		resultCandidates.sort((l, r) => r.byteLength - l.byteLength);
		inputCandidates.sort((l, r) => r.byteLength - l.byteLength);
		return [...resultCandidates, ...inputCandidates];
	}

	private applyMediaBudget(messages: Message[]): Message[] {
		const budget = this.resolveMediaBudget();
		if (
			budget.maxImageEncodedBytes === Number.POSITIVE_INFINITY &&
			budget.maxImageDecodedBytes === Number.POSITIVE_INFINITY &&
			budget.maxTotalMediaBytes === Number.POSITIVE_INFINITY
		) {
			return messages;
		}

		const state = createMediaBudgetState();
		let changed = false;
		const next = messages.map((message) => {
			if (!Array.isArray(message.content)) {
				return message;
			}
			let contentChanged = false;
			const content = message.content.map((block) => {
				const out = this.applyMediaBudgetToBlock(block, budget, state);
				if (out !== block) {
					contentChanged = true;
				}
				return out;
			});
			if (!contentChanged) {
				return message;
			}
			changed = true;
			return { ...message, content };
		});

		return changed ? next : messages;
	}

	private resolveMediaBudget(): ResolvedMediaBudget {
		return resolveMediaBudget(this.mediaBudget);
	}

	private applyMediaBudgetToBlock(
		block: ContentBlock,
		budget: ResolvedMediaBudget,
		state: MediaBudgetState,
	): ContentBlock {
		if (isImageContentLike(block)) {
			return this.limitImageContent(block, budget, state);
		}

		if (block.type !== "tool_result" || typeof block.content === "string") {
			return block;
		}

		let changed = false;
		const content = block.content.map((entry) => {
			const out = this.applyMediaBudgetToToolResultEntry(entry, budget, state);
			if (out !== entry) {
				changed = true;
			}
			return out as (typeof block.content)[number];
		});

		return changed
			? { ...block, content: content as ToolResultContent["content"] }
			: block;
	}

	private applyMediaBudgetToToolResultEntry(
		entry: unknown,
		budget: ResolvedMediaBudget,
		state: MediaBudgetState,
	): unknown {
		if (isImageContentLike(entry)) {
			return this.limitImageContent(entry, budget, state);
		}
		if (isStructuredToolResultEntry(entry)) {
			return this.limitNestedMedia(entry, budget, state);
		}
		return entry;
	}

	private limitNestedMedia(
		value: unknown,
		budget: ResolvedMediaBudget,
		state: MediaBudgetState,
	): unknown {
		if (isImageContentLike(value)) {
			const limited = this.limitImageContent(value, budget, state);
			return limited.type === "text" ? limited.text : limited;
		}

		if (Array.isArray(value)) {
			let changed = false;
			const next = value.map((item) => {
				const out = this.limitNestedMedia(item, budget, state);
				if (out !== item) {
					changed = true;
				}
				return out;
			});
			return changed ? next : value;
		}

		if (value !== null && typeof value === "object") {
			let changed = false;
			const next: Record<string, unknown> = {};
			for (const [key, item] of Object.entries(value)) {
				const out = this.limitNestedMedia(item, budget, state);
				if (out !== item) {
					changed = true;
				}
				next[key] = out;
			}
			return changed ? next : value;
		}

		return value;
	}

	private limitImageContent(
		image: unknown,
		budget: ResolvedMediaBudget,
		state: MediaBudgetState,
	): ImageContent | TextContent {
		if (!isImageContentWithData(image)) {
			return { type: "text", text: IMAGE_OMITTED_PLACEHOLDER };
		}

		const validation = validateAndReserveImageMedia(
			image.mediaType,
			image.data,
			{
				maxImageEncodedBytes: budget.maxImageEncodedBytes,
				maxImageDecodedBytes: budget.maxImageDecodedBytes,
				maxTotalMediaBytes: budget.maxTotalMediaBytes,
			},
			state,
		);
		if (!validation.ok) {
			return { type: "text", text: IMAGE_OMITTED_PLACEHOLDER };
		}

		return {
			...image,
			data: validation.base64,
			mediaType: validation.mediaType,
		};
	}
}

const DSML_BAR = String.raw`[\|\uFF5C]`;
// Compiled once at module load; String.prototype.matchAll clones the regex
// per call, so sharing the global-flagged instance is safe.
const TOOL_CALL_MARKUP_PATTERN = new RegExp(
	String.raw`<\s*(?:${DSML_BAR}\s*)?DSML\s*(?:${DSML_BAR}\s*)?(?:tool_calls|invoke)\b[^>]*>|<\s*/?\s*(?:tool_calls?|tool_call|function_calls?|function_call|invoke)\b[^>]*>`,
	"gi",
);

function utf8ByteLength(text: string): number {
	return Buffer.byteLength(text, "utf8");
}

function parsePositiveIntegerEnv(
	value: string | undefined,
): number | undefined {
	if (value === undefined) {
		return undefined;
	}
	const parsed = Number.parseInt(value, 10);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function parseNonNegativeLimitEnv(
	value: string | undefined,
): number | undefined {
	if (value === undefined) {
		return undefined;
	}
	const normalized = value.trim().toLowerCase();
	if (normalized === "infinity" || normalized === "disable") {
		return Number.POSITIVE_INFINITY;
	}
	const parsed = Number.parseInt(value, 10);
	return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function normalizePositiveLimit(
	value: number | undefined,
	fallback: number,
): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0
		? Math.floor(value)
		: fallback;
}

function normalizeNonNegativeLimit(
	value: number | undefined,
	fallback: number,
): number {
	if (typeof value !== "number" || Number.isNaN(value) || value < 0) {
		return fallback;
	}
	return Number.isFinite(value) ? Math.floor(value) : value;
}

function truncateMiddleByChars(
	text: string,
	maxChars: number,
	makeMarker: (removed: number) => string,
): string {
	if (text.length <= maxChars) {
		return text;
	}
	// Two-pass: marker length depends on the removed-char count, which depends
	// on the marker length. Compute a tentative marker, derive the final
	// removed count, then build the real marker.
	const tentativeMarker = makeMarker(text.length - maxChars);
	const tentativeKeep = Math.max(
		0,
		Math.floor((maxChars - tentativeMarker.length) / 2),
	);
	const removed = Math.max(0, text.length - tentativeKeep * 2);
	const marker = makeMarker(removed);
	const keep = Math.max(0, Math.floor((maxChars - marker.length) / 2));
	const start = text.slice(0, keep);
	const end = keep > 0 ? text.slice(-keep) : "";
	return `${start}${marker}${end}`;
}

type EligibleAllTextProjection =
	| { kind: "unchanged"; text: string }
	| { kind: "truncated"; text: string; omitted: number }
	| { kind: "refused" };

/**
 * ACT-CLINEMM-HAA-04-01: an ordinary text entry carries ONLY its `type` and
 * `text`; any additional key is special semantic metadata and stays on the
 * incumbent per-entry path.
 */
function isPlainTextResultEntry(entry: unknown): entry is TextContent {
	if (entry === null || typeof entry !== "object") {
		return false;
	}
	const record = entry as Record<string, unknown>;
	if (record.type !== "text" || typeof record.text !== "string") {
		return false;
	}
	for (const key of Object.keys(record)) {
		if (key !== "type" && key !== "text") {
			return false;
		}
	}
	return true;
}

function isHighSurrogateCodeUnit(code: number): boolean {
	return code >= 0xd800 && code <= 0xdbff;
}

function isLowSurrogateCodeUnit(code: number): boolean {
	return code >= 0xdc00 && code <= 0xdfff;
}

/**
 * Deterministic head length that never splits a surrogate pair. A pair is
 * only ever kept intact or dropped from the head boundary.
 */
function safePrefixLength(text: string, keep: number): number {
	const bounded = Math.max(0, Math.min(keep, text.length));
	if (
		bounded > 0 &&
		bounded < text.length &&
		isHighSurrogateCodeUnit(text.charCodeAt(bounded - 1)) &&
		isLowSurrogateCodeUnit(text.charCodeAt(bounded))
	) {
		return bounded - 1;
	}
	return bounded;
}

/**
 * Deterministic tail start index that never splits a surrogate pair and never
 * overlaps the retained prefix.
 */
function safeSuffixStart(text: string, keep: number, prefixLength: number): number {
	let start = text.length - Math.max(0, Math.min(keep, text.length));
	if (start < prefixLength) {
		start = prefixLength;
	}
	if (
		start > 0 &&
		start < text.length &&
		isLowSurrogateCodeUnit(text.charCodeAt(start)) &&
		isHighSurrogateCodeUnit(text.charCodeAt(start - 1))
	) {
		return start + 1;
	}
	return start;
}

/**
 * ACT-CLINEMM-HAA-04-01: the ONE bounded eligible all-text projection.
 *
 * Character unit is the JavaScript UTF-16 code unit (`string.length`), not a
 * token estimate. The returned `text` is at most `maxChars` code units
 * INCLUDING the omission marker. Deterministic retained head and tail come
 * from the original logical payload (ordered, disjoint, surrogate-safe);
 * `omitted` is the exact count of original payload code units not retained.
 *
 * Outcomes:
 *   - unchanged: input length <= cap; exact input, no marker.
 *   - truncated: marker fits inside cap; bound and omission are exact.
 *   - refused:   the configured cap cannot hold a truthful marker at all
 *                (tiny cap below the marker floor). No false bound is
 *                claimed; the caller keeps the original content and the
 *                incumbent aggregate/token guards remain in force.
 *
 * The two-pass starting arithmetic matches the incumbent
 * `truncateMiddleByChars` for ordinary caps, so single-string behavior is
 * preserved while segmentation can no longer multiply the budget.
 */
function projectEligibleAllText(
	text: string,
	maxChars: number,
	makeMarker: (omitted: number) => string,
): EligibleAllTextProjection {
	if (text.length <= maxChars) {
		return { kind: "unchanged", text };
	}
	const tentativeMarker = makeMarker(text.length - maxChars);
	let keep = Math.max(
		0,
		Math.floor((maxChars - tentativeMarker.length) / 2),
	);
	// `keep` strictly decreases; the loop terminates. In practice the
	// decrement is bounded by the marker-digit growth (a handful of units).
	while (true) {
		const prefixLength = safePrefixLength(text, keep);
		const suffixStart = safeSuffixStart(text, keep, prefixLength);
		const suffixLength = text.length - suffixStart;
		const omitted = text.length - prefixLength - suffixLength;
		const marker = makeMarker(omitted);
		const total = prefixLength + marker.length + suffixLength;
		if (marker.length <= maxChars && total <= maxChars) {
			const prefix = text.slice(0, prefixLength);
			const suffix = suffixStart < text.length ? text.slice(suffixStart) : "";
			return {
				kind: "truncated",
				text: `${prefix}${marker}${suffix}`,
				omitted,
			};
		}
		if (keep === 0) {
			return { kind: "refused" };
		}
		keep -= 1;
	}
}

// ===========================================================================
// ACT-CLINEMM-HAA-04-02 — structured operation-result AGGREGATE projection.
//
// W0 frozen eligible domain: ONE tool_result occurrence whose content is an
// ordered array of `ToolOperationResult`-shaped records (the shape the
// built-in `run_commands` / text `read_files` producers emit). Accounting is
// in UTF-16 code units over EVERY in-scope model-facing string value of the
// occurrence, and the ONE `maxToolResultChars` cap applies to their AGGREGATE
// — never to each record and never to each leaf.
//
//   protected (immutable, always retained, counted): query, sourceRevision,
//              and the string scalars of the recognized mutation/observation
//              facts
//   mutable   (shaped under the aggregate cap, counted): result, error
//
// Anything else (mixed media, nested image/file blocks, unknown keys, non-string
// payloads) is NOT eligible and keeps the incumbent per-entry path — it is not
// presented as covered by the aggregate guarantee.
// ===========================================================================

const ELIGIBLE_OPERATION_KEYS = new Set([
	"query",
	"result",
	"success",
	"error",
	"duration",
	"mutation",
	"observation",
	"sourceRevision",
]);

/** Recognized evidence facts are flat maps of opaque string/boolean scalars. */
function isRecognizedFactObject(
	value: unknown,
): value is Record<string, string | boolean> {
	if (value === null || typeof value !== "object" || Array.isArray(value)) {
		return false;
	}
	for (const item of Object.values(value as Record<string, unknown>)) {
		if (typeof item !== "string" && typeof item !== "boolean") {
			return false;
		}
	}
	return true;
}

function isEligibleOperationRecord(
	entry: unknown,
): entry is Record<string, unknown> {
	if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
		return false;
	}
	const record = entry as Record<string, unknown>;
	if (typeof record.query !== "string") return false;
	if (typeof record.result !== "string") return false;
	if (typeof record.success !== "boolean") return false;
	for (const key of Object.keys(record)) {
		if (!ELIGIBLE_OPERATION_KEYS.has(key)) return false;
	}
	if (record.error !== undefined && typeof record.error !== "string") {
		return false;
	}
	if (
		record.sourceRevision !== undefined &&
		typeof record.sourceRevision !== "string"
	) {
		return false;
	}
	if (record.duration !== undefined && typeof record.duration !== "number") {
		return false;
	}
	if (record.mutation !== undefined && !isRecognizedFactObject(record.mutation)) {
		return false;
	}
	if (
		record.observation !== undefined &&
		!isRecognizedFactObject(record.observation)
	) {
		return false;
	}
	return true;
}

/** Exact protected text cost of one recognized evidence fact object. */
function recognizedFactTextLength(
	fact: Record<string, string | boolean> | undefined,
): number {
	if (!fact) return 0;
	let total = 0;
	for (const value of Object.values(fact)) {
		if (typeof value === "string") total += value.length;
	}
	return total;
}

interface MutableOperationSlot {
	recordIndex: number;
	key: "result" | "error";
	text: string;
}

/**
 * ACT-CLINEMM-HAA-04-02-C1: the smallest truthful cost a mutable slot of
 * `text.length` UTF-16 code units can occupy in the supported deterministic
 * representation (unchanged or omission-marked).
 *
 *   - empty slot: 0 (unchanged, no marker).
 *   - `L <= |makeMarker(L)|`: the slot is kept UNCHANGED for `L` units — a
 *     truthful omission marker would only be larger, so `L` is achievable and
 *     is the minimum.
 *   - otherwise: the slot is shaped with `keep = 0`, whose truthful omission
 *     marker (`makeMarker(L)`) costs `|makeMarker(L)|` units. Any truthful
 *     representation of the slot must carry either the original text or an
 *     omission marker, so this is also a lower bound.
 */
function minimumStructuredSlotCost(
	text: string,
	makeMarker: (omitted: number) => string,
): number {
	if (text.length === 0) {
		return 0;
	}
	const markerFloor = makeMarker(text.length).length;
	return Math.min(text.length, markerFloor);
}

interface StructuredOmission {
	recordIndex: number;
	key: "result" | "error";
	omitted: number;
}

type EligibleStructuredProjection =
	| { kind: "ineligible" }
	| { kind: "unchanged" }
	| {
			kind: "projected";
			records: Record<string, unknown>[];
			protectedChars: number;
			mutableBudget: number;
			omissions: StructuredOmission[];
	  }
	| { kind: "refused"; logicalLength: number };

/**
 * ACT-CLINEMM-HAA-04-02: the ONE bounded AGGREGATE projection of an eligible
 * structured operation-result occurrence.
 *
 * ONE cap covers the aggregate of every in-scope model-facing string value:
 * the protected text (query, retained sourceRevision, recognized fact string
 * scalars) plus the mutable payload slots (result, error) plus the generated
 * omission markers. `result` and `error` are the ONLY shaped slots; query,
 * success, duration, mutation, observation and record order/cardinality are
 * conserved verbatim.
 *
 * Allocation is a single deterministic pass: the mutable budget
 * `maxChars - protectedChars` is split evenly across the ordered mutable
 * slots (remainder to the earliest slots). A slot shorter than its share is
 * kept intact and its unused share is NOT redistributed, so the projection
 * never over-allocates.
 *
 * Conservative `sourceRevision` invalidation: when a record's mutable slot is
 * shaped, the record's `sourceRevision` assertion is dropped exactly like the
 * incumbent rule (the supporting observation is no longer delivered whole).
 * The freed budget is deliberately NOT reused — the pass is single-shot, so
 * the outcome is deterministic and cannot oscillate.
 */
function projectEligibleStructuredOperations(
	content: unknown,
	maxChars: number,
	makeMarker: (omitted: number) => string,
): EligibleStructuredProjection {
	if (!Array.isArray(content) || content.length === 0) {
		return { kind: "ineligible" };
	}
	if (!content.every(isEligibleOperationRecord)) {
		return { kind: "ineligible" };
	}
	const records = content as Record<string, unknown>[];

	let protectedChars = 0;
	const slots: MutableOperationSlot[] = [];
	let totalMutable = 0;
	records.forEach((record, recordIndex) => {
		protectedChars += (record.query as string).length;
		protectedChars += recognizedFactTextLength(
			record.mutation as Record<string, string | boolean> | undefined,
		);
		protectedChars += recognizedFactTextLength(
			record.observation as Record<string, string | boolean> | undefined,
		);
		if (typeof record.sourceRevision === "string") {
			// Counted conservatively even though it may be dropped below.
			protectedChars += record.sourceRevision.length;
		}
		for (const key of ["result", "error"] as const) {
			const value = record[key];
			if (typeof value === "string") {
				slots.push({ recordIndex, key, text: value });
				totalMutable += value.length;
			}
		}
	});

	if (protectedChars + totalMutable <= maxChars) {
		return { kind: "unchanged" };
	}
	if (protectedChars > maxChars) {
		return { kind: "refused", logicalLength: protectedChars + totalMutable };
	}
	const budget = maxChars - protectedChars;
	if (budget <= 0 || slots.length === 0) {
		return { kind: "refused", logicalLength: protectedChars + totalMutable };
	}

	// ACT-CLINEMM-HAA-04-02-C1 (feasibility): reserve each mutable slot's
	// realizable MINIMUM representation before allocating any remainder. The
	// equal-share partition this replaces could refuse a feasible occurrence
	// merely because an empty/short slot was handed a quota it never used.
	//
	// minimumSlotCost(L) is the smallest truthful cost a slot of L code units
	// can occupy in the supported deterministic representation:
	//   - L <= |makeMarker(L)| : the slot can be kept UNCHANGED for L units
	//                            (a marker could only be larger), or
	//   - otherwise            : the slot is shaped with keep=0, whose truthful
	//                            omission marker costs |makeMarker(L)| units.
	// It is therefore both achievable and a lower bound on any truthful
	// representation of the slot.
	const minimums = slots.map((slot) =>
		minimumStructuredSlotCost(slot.text, makeMarker),
	);
	let minimumTotal = 0;
	for (const minimum of minimums) {
		minimumTotal += minimum;
	}
	if (minimumTotal > budget) {
		// No truthful bounded representation exists under the frozen protected
		// reservation: this is a genuine (not avoidable) refusal.
		return { kind: "refused", logicalLength: protectedChars + totalMutable };
	}
	// Deterministic remainder allocation: every slot starts at its feasible
	// minimum, then the remaining budget is handed out in record/slot order to
	// slots that can still absorb more, never exceeding the original length
	// and never exceeding the ceiling.
	const allocation = minimums.slice();
	let remaining = budget - minimumTotal;
	for (let index = 0; index < slots.length && remaining > 0; index += 1) {
		const slot = slots[index] as MutableOperationSlot;
		const capacity = slot.text.length - (allocation[index] as number);
		if (capacity <= 0) {
			continue;
		}
		const add = Math.min(remaining, capacity);
		allocation[index] = (allocation[index] as number) + add;
		remaining -= add;
	}

	const projectedSlots = new Map<string, string>();
	const shapedRecords = new Set<number>();
	const omissions: StructuredOmission[] = [];

	for (let index = 0; index < slots.length; index += 1) {
		const slot = slots[index] as MutableOperationSlot;
		const share = allocation[index] as number;
		if (slot.text.length <= share) {
			// Unchanged slot: exact original text, no marker.
			continue;
		}
		const projection = projectEligibleAllText(slot.text, share, makeMarker);
		if (projection.kind === "refused") {
			// Unreachable by construction (share >= the marker floor), kept as
			// a conservative safety net so the aggregate never silently lies.
			return {
				kind: "refused",
				logicalLength: protectedChars + totalMutable,
			};
		}
		if (projection.kind === "truncated") {
			projectedSlots.set(`${slot.recordIndex}:${slot.key}`, projection.text);
			shapedRecords.add(slot.recordIndex);
			omissions.push({
				recordIndex: slot.recordIndex,
				key: slot.key,
				omitted: projection.omitted,
			});
		}
	}

	// One-pass materialization: record identity, order, cardinality, status and
	// recognized facts are conserved; only the shaped slots change.
	const nextRecords = records.map((record, recordIndex) => {
		if (!shapedRecords.has(recordIndex)) {
			return record;
		}
		const next: Record<string, unknown> = { ...record };
		for (const key of ["result", "error"] as const) {
			const replacement = projectedSlots.get(`${recordIndex}:${key}`);
			if (replacement !== undefined) {
				next[key] = replacement;
			}
		}
		// ACT-CLINEMM-HAA-03-04 (F2): the observation this assertion was
		// minted for is no longer delivered whole, so the assertion is
		// dropped instead of being advertised through a shaped result.
		delete next.sourceRevision;
		return next;
	});

	return {
		kind: "projected",
		records: nextRecords,
		protectedChars,
		mutableBudget: budget,
		omissions,
	};
}

function truncateMiddleToBytes(
	text: string,
	maxBytes: number,
	makeMarker: (removed: number) => string,
): string {
	if (utf8ByteLength(text) <= maxBytes) {
		return text;
	}
	// Binary search the largest char-length whose UTF-8 byte length fits.
	let low = 0;
	let high = text.length;
	// Even the truncation marker may exceed the remaining byte budget.
	let best = "";
	while (low <= high) {
		const mid = (low + high) >>> 1;
		const candidate = truncateMiddleByChars(text, mid, makeMarker);
		if (utf8ByteLength(candidate) <= maxBytes) {
			best = candidate;
			low = mid + 1;
		} else {
			high = mid - 1;
		}
	}
	return best;
}

function cloneContentBlockForMutation(block: ContentBlock): ContentBlock {
	if (block.type === "tool_use") {
		// Inputs are budget-truncation candidates of last resort, so they need
		// the same deep-clone treatment as structured results: a shallow copy
		// would leak truncation mutations back into conversation history.
		return {
			...block,
			input: deepCloneJsonLike(block.input) as typeof block.input,
		};
	}
	if (block.type !== "tool_result" || typeof block.content === "string") {
		return { ...block };
	}
	return {
		...block,
		// Structured entries can nest the payload strings arbitrarily deep, so
		// a shallow copy would leak budget-truncation mutations back into the
		// original conversation history.
		content: block.content.map((entry) =>
			isStructuredToolResultEntry(entry)
				? (deepCloneJsonLike(entry) as typeof entry)
				: { ...entry },
		),
	};
}

/**
 * True for tool_result content entries that are not the typed text/image/file
 * blocks — i.e. structured tool outputs such as `ToolOperationResult[]`
 * entries that the runtime stores directly in the content array.
 */
function isStructuredToolResultEntry(entry: unknown): boolean {
	if (entry === null || typeof entry !== "object") {
		return false;
	}
	const type = (entry as { type?: unknown }).type;
	return type !== "text" && type !== "image" && type !== "file";
}

function isImageContentLike(value: unknown): boolean {
	return (
		value !== null &&
		typeof value === "object" &&
		(value as { type?: unknown }).type === "image"
	);
}

function isImageContentWithData(value: unknown): value is ImageContent {
	return (
		value !== null &&
		typeof value === "object" &&
		(value as { type?: unknown }).type === "image" &&
		typeof (value as { data?: unknown }).data === "string" &&
		typeof (value as { mediaType?: unknown }).mediaType === "string"
	);
}

function isBinaryContentLike(value: unknown): boolean {
	return isImageContentWithData(value);
}

function countNestedStringBytes(value: unknown): number {
	if (typeof value === "string") {
		return utf8ByteLength(value);
	}
	if (Array.isArray(value)) {
		let total = 0;
		for (const item of value) {
			total += countNestedStringBytes(item);
		}
		return total;
	}
	if (value !== null && typeof value === "object") {
		if (isBinaryContentLike(value)) {
			return 0;
		}
		let total = 0;
		for (const item of Object.values(value)) {
			total += countNestedStringBytes(item);
		}
		return total;
	}
	return 0;
}

function collectNestedStringCandidates(
	container: unknown,
	candidates: TruncationCandidate[],
): void {
	if (Array.isArray(container)) {
		container.forEach((item, index) => {
			if (typeof item === "string") {
				candidates.push({
					byteLength: utf8ByteLength(item),
					minBytes: MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES,
					makeMarker: TRUNCATE_MARKER_BUDGET,
					get: () => container[index] as string,
					set: (value) => {
						container[index] = value;
					},
				});
			} else {
				collectNestedStringCandidates(item, candidates);
			}
		});
		return;
	}
	if (container !== null && typeof container === "object") {
		if (isBinaryContentLike(container)) {
			return;
		}
		const record = container as Record<string, unknown>;
		for (const key of Object.keys(record)) {
			const item = record[key];
			if (typeof item === "string") {
				candidates.push({
					byteLength: utf8ByteLength(item),
					minBytes: MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES,
					makeMarker: TRUNCATE_MARKER_BUDGET,
					get: () => record[key] as string,
					set: (value) => {
						record[key] = value;
					},
				});
			} else {
				collectNestedStringCandidates(item, candidates);
			}
		}
	}
}

/**
 * ACT-CLINEMM-HAA-04-02-C1: aggregate byte-budget candidates for ONE qualified
 * structured operation record. Only the mutable payload slots (`result`,
 * `error`) are eligible for rewriting; `query`, `success`, `duration`,
 * recognized facts and a retained `sourceRevision` are PROTECTED identity and
 * are never offered as candidates.
 *
 * Composed revision invalidation (S5/C1-F3): when the aggregate shaping
 * ACTUALLY changes a mutable slot, the supporting observation is no longer
 * delivered whole, so the record's `sourceRevision` assertion is dropped.
 * Rewriting a slot that was already validated unchanged must not drop it.
 */
function structuredSlotOriginKey(
	toolUseId: string,
	recordIndex: number,
	key: "result" | "error",
): string {
	return `${toolUseId}|${recordIndex}|${key}`;
}

type StructuredSlotByteProjection =
	| { kind: "unchanged"; text: string }
	| { kind: "truncated"; text: string; omitted: number }
	| { kind: "infeasible" };

/**
 * ACT-CLINEMM-HAA-04-02-C2: ORIGIN-AWARE late byte-budget projection of ONE
 * qualified structured mutable slot.
 *
 * Reproduces a truthful projection of the TRUE ORIGIN (not of an already
 * shaped slot, which would recount a generated stage-1 marker as payload)
 * with ONE cumulative omission marker that is exact for the original units
 * omitted. The retained head/tail are ordered and disjoint slices of the
 * origin, surrogate-safe, and the generated marker is never counted as
 * retained original units.
 *
 * The result must fit BOTH the applicable character ceiling (`maxChars`, the
 * non-enlargement ceiling of the previously valid projection) and the byte
 * target (`maxBytes`). `infeasible` means no truthful smaller projection can
 * fit the byte target — the caller then RETAINS the previously valid
 * projection instead of silently erasing it.
 */
function projectOriginStructuredSlotForByteBudget(
	origin: string,
	maxChars: number,
	maxBytes: number,
	makeMarker: (omitted: number) => string,
): StructuredSlotByteProjection {
	if (origin.length <= maxChars && utf8ByteLength(origin) <= maxBytes) {
		return { kind: "unchanged", text: origin };
	}
	// Each UTF-16 code unit contributes at least one UTF-8 byte, so the
	// per-side retained keep cannot exceed half the byte target and half the
	// character ceiling.
	const upper = Math.max(
		0,
		Math.min(origin.length, Math.floor(Math.min(maxChars, maxBytes) / 2)),
	);
	const evaluate = (keep: number) => {
		const prefixLength = safePrefixLength(origin, keep);
		const suffixStart = safeSuffixStart(origin, keep, prefixLength);
		const suffixLength = origin.length - suffixStart;
		const omitted = origin.length - prefixLength - suffixLength;
		const marker = makeMarker(omitted);
		const totalChars = prefixLength + marker.length + suffixLength;
		const prefix = origin.slice(0, prefixLength);
		const suffix = suffixStart < origin.length ? origin.slice(suffixStart) : "";
		const text = `${prefix}${marker}${suffix}`;
		const fits =
			marker.length <= maxChars &&
			totalChars <= maxChars &&
			utf8ByteLength(text) <= maxBytes;
		return { keep, fits, text, omitted, marker };
	};
	let low = 0;
	let high = upper;
	let best: ReturnType<typeof evaluate> | undefined;
	while (low <= high) {
		const mid = (low + high) >>> 1;
		const probe = evaluate(mid);
		if (probe.fits) {
			best = probe;
			low = mid + 1;
		} else {
			high = mid - 1;
		}
	}
	if (!best) {
		return { kind: "infeasible" };
	}
	// Rare digit/surrogate boundary non-monotonicity: confirm no slightly
	// larger keep is feasible (bounded, deterministic upward scan).
	for (let probe = best.keep + 1; probe <= upper; probe += 1) {
		const candidate = evaluate(probe);
		if (candidate.fits) {
			best = candidate;
		} else {
			break;
		}
	}
	return { kind: "truncated", text: best.text, omitted: best.omitted };
}

function collectStructuredMutableCandidates(
	record: Record<string, unknown>,
	candidates: TruncationCandidate[],
	toolUseId: string,
	recordIndex: number,
	origins: ReadonlyMap<string, string>,
): void {
	for (const key of ["result", "error"] as const) {
		const value = record[key];
		if (typeof value !== "string") {
			continue;
		}
		const originKey = structuredSlotOriginKey(toolUseId, recordIndex, key);
		candidates.push({
			byteLength: utf8ByteLength(value),
			minBytes: MIN_TOTAL_BUDGET_TOOL_RESULT_BYTES,
			makeMarker: TRUNCATE_MARKER_BUDGET,
			get: () => record[key] as string,
			set: (next: string) => {
				if ((record[key] as string) === next) {
					return;
				}
				record[key] = next;
				// Composed revision invalidation: a late-reshaped supporting
				// observation can no longer support the assertion minted for
				// the complete read.
				delete record.sourceRevision;
			},
			// Origin-aware late shaping: reproject from the true original
			// (falling back to the current value when the slot was never
			// shaped at stage-1, where current === original) and retain the
			// valid prior projection when no truthful smaller form fits.
			lateShape: (targetBytes: number): string | null => {
				const current = record[key] as string;
				const origin = origins.get(originKey) ?? current;
				const projection = projectOriginStructuredSlotForByteBudget(
					origin,
					current.length,
					targetBytes,
					TRUNCATE_MARKER_BUDGET,
				);
				return projection.kind === "infeasible" ? null : projection.text;
			},
		});
	}
}

function hashDuplicateReadPayload(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

function deepCloneJsonLike(value: unknown): unknown {
	if (Array.isArray(value)) {
		return value.map(deepCloneJsonLike);
	}
	if (value !== null && typeof value === "object") {
		const out: Record<string, unknown> = {};
		for (const [key, item] of Object.entries(value)) {
			out[key] = deepCloneJsonLike(item);
		}
		return out;
	}
	return value;
}
