import type {
	AgentMessage,
	AgentMessagePart,
	AgentTextPart,
	ContentBlock,
	FileContent,
	ImageContent,
	MediaContent,
	Message,
	MessageWithMetadata,
	RedactedThinkingContent,
	TextContent,
	ThinkingContent,
	ToolResultAcquisition,
	ToolResultContent,
	ToolUseContent,
} from "@cline/shared";
import {
	EMPTY_CONTENT_TEXT,
	toPersistedToolResultContent,
	toProviderVisibleMessages,
} from "@cline/shared";

export function messageToAgentMessages(
	message: MessageWithMetadata,
): AgentMessage[] {
	// Display-only history must never enter agent state or model requests.
	if (message.metadata?.displayOnly === true) return [];
	const blocks = normalizeContentBlocks(message.content);
	const out: AgentMessage[] = [];
	const baseId = message.id ?? generateMessageId();
	let nonToolSegmentCount = 0;
	let nonToolBlocks: Exclude<ContentBlock, ToolResultContent>[] = [];
	const storedUserRunSpan =
		message.role === "user" &&
		typeof message.metadata?.userRunSpan === "number" &&
		Number.isInteger(message.metadata.userRunSpan) &&
		message.metadata.userRunSpan >= 0
			? message.metadata.userRunSpan
			: undefined;
	let userRunSpanAssigned = false;
	const segmentMetadata = (
		representsUserContent: boolean,
	): MessageWithMetadata["metadata"] => {
		if (storedUserRunSpan === undefined) {
			return message.metadata;
		}
		if (representsUserContent && !userRunSpanAssigned) {
			userRunSpanAssigned = true;
			return message.metadata;
		}
		return { ...message.metadata, userRunSpan: 0 };
	};

	const flushNonToolBlocks = () => {
		if (nonToolBlocks.length === 0) {
			return;
		}
		const id =
			nonToolSegmentCount === 0
				? baseId
				: `${baseId}_part_${nonToolSegmentCount}`;
		nonToolSegmentCount += 1;
		out.push({
			id,
			role: message.role,
			content: nonToolBlocks.map(contentBlockToAgentPart),
			createdAt: message.ts ?? Date.now(),
			metadata: segmentMetadata(true),
			modelInfo: message.modelInfo,
			metrics: metricsToAgentMetrics(message.metrics),
		});
		nonToolBlocks = [];
	};

	if (blocks.length === 0) {
		out.push({
			id: baseId,
			role: message.role,
			content: [{ type: "text", text: EMPTY_CONTENT_TEXT }],
			createdAt: message.ts ?? Date.now(),
			metadata: message.metadata,
			modelInfo: message.modelInfo,
			metrics: metricsToAgentMetrics(message.metrics),
		});
		return out;
	}

	// A message that is already a single tool result needs no id
	// disambiguation — the suffix only distinguishes the parts of a split
	// message. Keeping the id verbatim makes restore/persist round-trips
	// byte-stable; ids feed the compaction source-prefix hash, and a
	// re-suffixed id silently invalidates saved compaction state (and grows
	// without bound across restores).
	const isPureToolResult =
		blocks.length === 1 && blocks[0].type === "tool_result";

	for (const block of blocks) {
		if (block.type !== "tool_result") {
			nonToolBlocks.push(block);
			continue;
		}
		flushNonToolBlocks();
		const toolIdSuffix = `_tool_${block.tool_use_id}`;
		out.push({
			id:
				isPureToolResult || baseId.endsWith(toolIdSuffix)
					? baseId
					: `${baseId}${toolIdSuffix}`,
			role: "tool",
			content: [toolResultContentToAgentPart(block)],
			createdAt: message.ts ?? Date.now(),
			metadata: segmentMetadata(false),
		});
	}
	flushNonToolBlocks();

	return out;
}

export function messagesToAgentMessages(
	messages: readonly MessageWithMetadata[],
): AgentMessage[] {
	return messages.flatMap(messageToAgentMessages);
}

export function agentMessageToMessageWithMetadata(
	message: AgentMessage,
): MessageWithMetadata {
	const content = message.content
		.map(agentPartToContentBlock)
		.filter((block): block is ContentBlock => block !== undefined);
	return {
		id: message.id,
		role: message.role === "tool" ? "user" : message.role,
		content,
		ts: message.createdAt,
		metadata: message.metadata,
		modelInfo: message.modelInfo,
		metrics: agentMetricsToMetrics(message.metrics),
	};
}

export function agentMessagesToMessagesWithMetadata(
	messages: readonly AgentMessage[],
): MessageWithMetadata[] {
	return messages.map(agentMessageToMessageWithMetadata);
}

/**
 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
 *
 * Attach the acquisition-time provenance records to the tool results of an
 * agent-message list.
 *
 * The records are captured at the tool boundary and applied here, at the
 * CONVERSION boundary, because that is where the agent's messages become the
 * canonical history that is persisted. A record attached to the persisted
 * tool-result block is part of the DURABLE canonical history, so a session
 * recreated from that file restores the evidence provenance without any
 * in-memory handover.
 *
 * A tool result with no captured record is left untouched: an absent record
 * is `UNBOUND` downstream, which is the fail-closed direction.
 */
export function attachAcquisitionsToAgentMessages(
	messages: readonly AgentMessage[],
	acquisitions: ReadonlyMap<string, ToolResultAcquisition>,
): AgentMessage[] {
	if (acquisitions.size === 0) {
		return [...messages];
	}
	let changed = false;
	const next = messages.map((message) => {
		if (!Array.isArray(message.content)) {
			return message;
		}
		let messageChanged = false;
		const parts = message.content.map((part) => {
			if (part.type !== "tool-result") {
				return part;
			}
			const acquisition = acquisitions.get(part.toolCallId);
			if (!acquisition) {
				return part;
			}
			messageChanged = true;
			return { ...part, acquisition };
		});
		if (!messageChanged) {
			return message;
		}
		changed = true;
		return { ...message, content: parts };
	});
	return changed ? next : [...messages];
}

/**
 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
 *
 * The PERSISTED shape of an acquisition record.
 *
 * The runtime's internal `AcquisitionEvidence` carries a `SourceRevision`
 * object and a `Map`; neither survives a JSON round-trip in the shape the
 * restoration expects. The PERSISTED shape is therefore FLAT — plain
 * strings and a plain object — so the record that is written to disk is
 * exactly the record that is read back.
 */
export function toPersistedAcquisition(
	acquisition: ToolResultAcquisition,
): ToolResultAcquisition {
	return {
		sourcePaths: [...acquisition.sourcePaths],
		contentIdentities: { ...acquisition.contentIdentities },
		repositoryIdentity: acquisition.repositoryIdentity,
		workspaceRootIdentity: acquisition.workspaceRootIdentity,
		revision: acquisition.revision,
		clean: acquisition.clean === true,
	};
}

/**
 * ACT-CLINEMM-RID-02 (W3) — RECOVERY DELIVERY AUTHORITY.
 *
 * `toProviderVisibleMessages` is CONTENT-shaped by contract: it DROPS the
 * agent-message envelope (`id`, `createdAt`, `metadata`, ...) because no
 * provider sees it. That is correct for the WIRE. It is NOT correct for the
 * host's `beforeModel` request preparation, which hands the prepared
 * messages back to the agent runtime as the request's CANONICAL messages.
 * The runtime observes its OWN attribution on that envelope
 * (`metadata.runtimeAuthority` +
 * `metadata.executionStagnationRecoveryAttemptRef`), so a bare round-trip
 * erased its provenance: instruction CONTENT reached the request while the
 * attribution did not, and a delivered instruction was recorded as
 * `prepared_transcript_not_delivered` (incident
 * manual-incident-mxrakgva-1-fjhzt0: content 1, metadata 0, refs 0).
 *
 * This helper performs the SAME canonical content projection and restores
 * ONLY the runtime-owned authority metadata, ONLY where the correspondence
 * is VERIFIED: a non-merged source message maps 1:1 onto the projected
 * entry byte-identical to its isolated projection; a source message may be
 * skipped only when it was merged into the previous entry by the
 * projection's consecutive-tool-result merge (verified by containment).
 * Any other discrepancy FAILS CLOSED (no attribution restored anywhere).
 *
 * WIRE SAFETY: restored metadata is never provider-visible — dispatch
 * re-projects through `toProviderVisibleMessages`.
 */
export function providerMessagesForModelRequest(
	messages: readonly AgentMessage[],
): MessageWithMetadata[] {
	const projected = toProviderVisibleMessages(messages);
	const plain: MessageWithMetadata[] = projected.map((message) => ({
		...message,
	}));
	if (messages.length === 0) {
		return plain;
	}

	// Isolate each source message's own canonical projection. The single
	// message projection is the message's contribution to the request BEFORE
	// the canonical consecutive-tool-result merge.
	const isolatedMessages: Message[] = [];
	for (const message of messages) {
		const isolated = toProviderVisibleMessages([message])[0];
		if (!isolated) {
			// No projection: fail closed.
			return plain;
		}
		isolatedMessages.push(isolated);
	}

	// Derive the canonical GROUPING from the SAME rule the canonical
	// projection uses: a user-role message whose own content is non-empty and
	// entirely tool_result blocks merges into the preceding projected entry
	// when that entry is a user-role all-tool_result message. `groupIndex[i]`
	// is the projected entry that source message i belongs to. This makes the
	// correspondence cardinality-general: a group of N results is one projected
	// entry that consumes N ordered spans, not a head plus N-1 tail checks.
	const groupIndex: number[] = [];
	let group = -1;
	for (let index = 0; index < messages.length; index += 1) {
		const isolated = isolatedMessages[index];
		const content = Array.isArray(isolated.content) ? isolated.content : [];
		const messageIsToolResultUser =
			isolated.role === "user" &&
			content.length > 0 &&
			content.every(isToolResultBlock);
		const previous = group >= 0 ? projected[group] : undefined;
		const previousIsToolResultUser =
			previous !== undefined &&
			previous.role === "user" &&
			Array.isArray(previous.content) &&
			previous.content.every(isToolResultBlock);
		if (messageIsToolResultUser && previousIsToolResultUser) {
			groupIndex.push(group);
		} else {
			group += 1;
			groupIndex.push(group);
		}
	}

	const attribution = new Map<number, Record<string, unknown>>();
	let cursorGroup = -1;
	let blockCursor = 0;
	let groupHead = -1;
	for (let index = 0; index < messages.length; index += 1) {
		const target = groupIndex[index];
		const isolated = isolatedMessages[index];
		const entry = projected[target];
		const entryContent =
			entry && Array.isArray(entry.content) ? entry.content : undefined;
		const isolatedContent = Array.isArray(isolated.content)
			? isolated.content
			: undefined;
		if (
			!entry ||
			!entryContent ||
			!isolatedContent ||
			entry.role !== isolated.role
		) {
			// Unverified correspondence: fail closed.
			return plain;
		}
		if (target !== cursorGroup) {
			// Close the previous group ONLY when it was exhausted exactly.
			if (cursorGroup >= 0) {
				const previousEntry = projected[cursorGroup];
				if (
					!previousEntry ||
					!Array.isArray(previousEntry.content) ||
					blockCursor !== previousEntry.content.length
				) {
					return plain;
				}
			}
			cursorGroup = target;
			blockCursor = 0;
			groupHead = index;
		}
		// Each source member must consume the NEXT contiguous span of the
		// projected entry, in source order and cardinality.
		const span = entryContent.slice(
			blockCursor,
			blockCursor + isolatedContent.length,
		);
		if (
			span.length !== isolatedContent.length ||
			!sameBlocks(span, isolatedContent)
		) {
			return plain;
		}
		const metadata = runtimeOwnedAttributionMetadata(messages[index]);
		if (metadata !== undefined) {
			if (index !== groupHead) {
				// A NON-HEAD source member of a merged group carrying runtime
				// attribution is an ambiguous origin: the projected entry is a
				// union of several source messages. Do NOT synthesize a union or
				// arbitrarily choose one — fail closed.
				return plain;
			}
			attribution.set(target, metadata);
		}
		blockCursor += isolatedContent.length;
	}
	// The last group must be exhausted exactly and the projection must not
	// contain entries no source message mapped to.
	if (cursorGroup !== projected.length - 1) {
		return plain;
	}
	const lastEntry = projected[cursorGroup];
	if (
		!lastEntry ||
		!Array.isArray(lastEntry.content) ||
		blockCursor !== lastEntry.content.length
	) {
		return plain;
	}
	for (const [index, metadata] of attribution) {
		const entry = plain[index];
		if (entry) {
			plain[index] = { ...entry, metadata };
		}
	}
	return plain;
}

/** Whether a projected content block is a tool result. */
function isToolResultBlock(block: unknown): boolean {
	return (
		!!block &&
		typeof block === "object" &&
		(block as { type?: unknown }).type === "tool_result"
	);
}

/** Deep structural equality for two content-block spans. */
function sameBlocks(
	left: readonly unknown[],
	right: readonly unknown[],
): boolean {
	return JSON.stringify(left) === JSON.stringify(right);
}

/** The ONLY runtime authority whose provenance RID-02 restores. */
const RECOVERY_ATTRIBUTION_AUTHORITY = "execution_stagnation_recovery";

/**
 * The NARROW runtime-owned recovery attribution envelope, if this message
 * carries one.
 *
 * ACT-CLINEMM-RID-02-C1 (F04) — SCOPE NARROWING.
 *
 * The predecessor helper returned the ENTIRE metadata object for any
 * `runtimeAuthority` STRING, so an unrelated message bearing an arbitrary
 * authority string (or arbitrary extra fields) had all of that metadata
 * restored to the provider-bound request. A string marker alone is not proof
 * of trust, and broader preservation is not an established safe contract.
 *
 * The runtime observer (`AgentRuntime.observeExecutionStagnationInjection`)
 * reads EXACTLY two fields on a recovery instruction:
 *   - `metadata.runtimeAuthority === "execution_stagnation_recovery"`
 *   - `metadata.executionStagnationRecoveryAttemptRef === <attempt ref>`
 * (and the observed content digest reads the message TEXT only).
 *
 * So this returns ONLY the validated recovery authority plus a valid,
 * non-empty attempt ref — and ONLY for the exact recovery authority. Every
 * other message, and every unrelated metadata field, is left unrestored.
 * A stale ref is preserved AS IS (never re-stamped); an absent/invalid ref
 * yields undefined (fail closed, never fabricated).
 *
 * TRUST-BOUNDARY LIMITATION: the source representation is an in-memory
 * `AgentMessage.metadata` bag; it cannot cryptographically authenticate the
 * origin. This function validates SHAPE and the exact authority/ref contract
 * only, and never grants authority to unrelated text or metadata.
 */
export function runtimeOwnedAttributionMetadata(
	message: unknown,
): Record<string, unknown> | undefined {
	const metadata = (message as { metadata?: unknown } | null | undefined)
		?.metadata as Record<string, unknown> | undefined;
	if (!metadata) {
		return undefined;
	}
	if (metadata.runtimeAuthority !== RECOVERY_ATTRIBUTION_AUTHORITY) {
		return undefined;
	}
	const attemptRef = metadata.executionStagnationRecoveryAttemptRef;
	if (typeof attemptRef !== "string" || attemptRef.trim().length === 0) {
		return undefined;
	}
	return {
		runtimeAuthority: RECOVERY_ATTRIBUTION_AUTHORITY,
		executionStagnationRecoveryAttemptRef: attemptRef,
	};
}

export function agentMessagesToMessages(
	messages: readonly AgentMessage[],
): Message[] {
	// ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the canonical
	// provider-visible projection now lives in `@cline/shared`
	// (`toProviderVisibleMessages`) so that the request-budget authority
	// and the provider codec measure/emit the SAME representation. A
	// divergent copy here would reintroduce exactly the authority-mismatch
	// defect this repair exists to fix.
	return toProviderVisibleMessages(messages);
}

function normalizeContentBlocks(content: Message["content"]): ContentBlock[] {
	if (typeof content === "string") {
		return content.trim().length > 0
			? [{ type: "text", text: content } as TextContent]
			: [];
	}
	return [...content];
}

function contentBlockToAgentPart(block: ContentBlock): AgentMessagePart {
	switch (block.type) {
		case "text":
			return { type: "text", text: block.text };
		case "thinking":
			return {
				type: "reasoning",
				text: block.thinking,
				metadata:
					block.signature || block.originAuthority || block.details
						? {
								...(block.signature ? { signature: block.signature } : {}),
								// ACT-CLINEMM-PROVIDER-REASONING-CONTINUITY-P0-01-CORRECTION02
								// (A4): the origin authority is restored WITH the
								// payload, so the outbound projection can still enforce
								// the route boundary after a session restore.
								...(block.originAuthority
									? { originAuthority: block.originAuthority }
									: {}),
								...(block.details ? { details: block.details } : {}),
							}
						: undefined,
			};
		case "redacted_thinking":
			return {
				type: "reasoning",
				text: "",
				redacted: true,
				// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01,
				// A2/A3).
				//
				// The redacted-thinking payload is an OPAQUE provider-owned
				// payload exactly like the thinking signature, and the OUTBOUND
				// conversion reads it under `metadata.redactedData`
				// (`providers/ai-sdk.ts`). The codec wrote it under
				// `metadata.data` only, so the opaque payload never reached
				// the wire under the key the wire reads: the Anthropic
				// serializer dropped the block ("unsupported reasoning
				// metadata") even for a payload the very issuing endpoint had
				// authorized.
				//
				// It is written under BOTH keys: `data` is the historical
				// key the provider-visible projection reads, and
				// `redactedData` is the key the outbound conversion reads.
				// The ORIGIN AUTHORITY travels WITH the payload, exactly as it
				// does for the thinking signature, so the fail-closed
				// destination-specific replay eligibility can be applied to
				// the redacted payload too.
				metadata: {
					data: block.data,
					redactedData: block.data,
					...(block.originAuthority
						? { originAuthority: block.originAuthority }
						: {}),
				},
			};
		case "image":
			return { type: "image", image: block.data, mediaType: block.mediaType };
		case "media":
			return { type: "media", media: block.media };
		case "file":
			return { type: "file", path: block.path, content: block.content };
		case "tool_use":
			return {
				type: "tool-call",
				toolCallId: block.id,
				toolName: block.name,
				input: block.input,
				metadata: block.signature
					? {
							signature: block.signature,
						}
					: undefined,
			};
		case "tool_result":
			return toolResultContentToAgentPart(block);
	}
}

function toolResultContentToAgentPart(
	block: ToolResultContent,
): AgentMessagePart {
	return {
		type: "tool-result",
		toolCallId: block.tool_use_id,
		toolName: block.name,
		output: block.content,
		isError: block.is_error,
		// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
		// the acquisition-time record rides WITH the result, so it survives
		// the round-trip that persists the canonical history.
		...(block.acquisition ? { acquisition: block.acquisition } : {}),
		// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION03:
		// the trusted ORIGIN of the evidence-handle trailer rides WITH the
		// result too, so the classifier can still tell the runtime's own
		// annotation from a forged line in untrusted output.
		...(block.evidenceHandle ? { evidenceHandle: block.evidenceHandle } : {}),
	};
}

function agentPartToContentBlock(
	part: AgentMessagePart,
): ContentBlock | undefined {
	switch (part.type) {
		case "text":
			return { type: "text", text: (part as AgentTextPart).text };
		case "reasoning": {
			if (part.redacted === true) {
				const data =
					(part.metadata as { data?: string } | undefined)?.data ?? "";
				return {
					type: "redacted_thinking",
					data,
				} satisfies RedactedThinkingContent;
			}
			const metadata = part.metadata as
				| {
						signature?: string;
						details?: unknown[];
						/**
						 * ACT-CLINEMM-PROVIDER-REASONING-CONTINUITY-P0-01-CORRECTION02.
						 *
						 * The ORIGIN AUTHORITY of the route that issued the opaque
						 * signature. It is preserved through persistence and
						 * restoration so the outbound projection can enforce the
						 * route boundary.
						 */
						originAuthority?: string;
				  }
				| undefined;
			return {
				type: "thinking",
				thinking: part.text,
				signature: metadata?.signature,
				// ACT-CLINEMM-PROVIDER-REASONING-CONTINUITY-P0-01-CORRECTION02 (A4):
				// the origin authority travels WITH the payload. It is
				// backward-compatible: a record written before this field
				// existed simply has none.
				...(typeof metadata?.originAuthority === "string"
					? { originAuthority: metadata.originAuthority }
					: {}),
				details: metadata?.details,
			} satisfies ThinkingContent;
		}
		case "image":
			return typeof part.image === "string"
				? ({
						type: "image",
						data: part.image,
						mediaType: part.mediaType ?? "image/png",
					} satisfies ImageContent)
				: undefined;
		case "file":
			return {
				type: "file",
				path: part.path,
				content: part.content,
			} satisfies FileContent;
		case "media":
			return {
				type: "media",
				media: part.media,
			} satisfies MediaContent;
		case "tool-call": {
			const metadata = part.metadata as
				| {
						signature?: string;
						thoughtSignature?: string;
				  }
				| undefined;
			return {
				type: "tool_use",
				id: part.toolCallId,
				name: part.toolName,
				input: (part.input as Record<string, unknown>) ?? {},
				signature: metadata?.thoughtSignature ?? metadata?.signature,
			} satisfies ToolUseContent;
		}
		case "tool-result": {
			return {
				type: "tool_result",
				tool_use_id: part.toolCallId,
				name: part.toolName,
				content: toPersistedToolResultContent(part.output),
				is_error: part.isError,
				// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
				// the acquisition-time record is PERSISTED onto the canonical
				// tool-result block, which is the durable authority a
				// recreated session restores the evidence provenance from.
				//
				// It is written in the FLAT persisted shape, so the record that
				// goes to disk is exactly the record that comes back.
				...(part.acquisition
					? { acquisition: toPersistedAcquisition(part.acquisition) }
					: {}),
				// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION03:
				// the trusted ORIGIN of the evidence-handle trailer is
				// PERSISTED onto the canonical tool-result block, so the
				// origin survives the persistence boundary and a restored
				// session still recognises the runtime's own annotation
				// (and only that one) as a trailer.
				...(part.evidenceHandle ? { evidenceHandle: part.evidenceHandle } : {}),
			} satisfies ToolResultContent;
		}
	}
}

function metricsToAgentMetrics(
	metrics: MessageWithMetadata["metrics"],
): AgentMessage["metrics"] {
	if (!metrics) return undefined;
	return {
		inputTokens: metrics.inputTokens ?? 0,
		outputTokens: metrics.outputTokens ?? 0,
		cacheReadTokens: metrics.cacheReadTokens ?? 0,
		cacheWriteTokens: metrics.cacheWriteTokens ?? 0,
		cost: metrics.cost,
	};
}

function agentMetricsToMetrics(
	metrics: AgentMessage["metrics"],
): MessageWithMetadata["metrics"] {
	if (!metrics) return undefined;
	return {
		inputTokens: metrics.inputTokens,
		outputTokens: metrics.outputTokens,
		cacheReadTokens: metrics.cacheReadTokens,
		cacheWriteTokens: metrics.cacheWriteTokens,
		cost: metrics.cost,
	};
}

let msgSeq = 0;
function generateMessageId(): string {
	msgSeq += 1;
	return `msg_${Date.now().toString(36)}_${msgSeq.toString(36)}`;
}
