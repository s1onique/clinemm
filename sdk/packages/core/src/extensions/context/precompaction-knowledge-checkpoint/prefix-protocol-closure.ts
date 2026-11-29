/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01
 *
 * The PROTOCOL-CLOSURE classification of the B' (prefix-preserving) PCK
 * route's parent prefix.
 *
 * ============================================================================
 * THE DEFECT THIS CLOSES
 * ============================================================================
 *
 * The B' route dispatches the PARENT's provider-visible projection
 * (`context.apiMessages`) plus ONE appended extraction suffix. The projection
 * is produced by `MessageBuilder.buildForApi`, whose
 * `shouldMergeUserAfterToolResults` rule MERGES a following user text
 * message INTO the tool-result message:
 *
 *   { role: "user", content: [ tool_result(call_X), text("...") ] }
 *
 * The AI SDK's prompt formatter then SPLITS that message back into a `user`
 * message carrying the text and a `tool` message carrying the result. The
 * user message therefore lands BETWEEN the assistant `tool-call` and its
 * `tool-result`, and the pinned AI SDK's protocol validator
 * (`convertToLanguageModelPrompt`) throws:
 *
 *   AI_MissingToolResultsError: Tool result is missing for tool call call_X.
 *
 * This was observed live on 2026-11-29 (session 1795959531295_trx3y,
 * tool call call_275c678f58f1463fbde26052).
 *
 * The ORDINARY agent request is unaffected: the runtime's own projection
 * (`toProviderVisibleMessages`) keeps tool-results in a tool-result-ONLY
 * message, so no user message is ever interposed.
 *
 * ============================================================================
 * WHAT THIS MODULE DOES
 * ============================================================================
 *
 * It RE-PROJECTS the parent prefix so that the protocol closure the provider
 * requires is preserved:
 *
 *   - a message carrying tool-results keeps ONLY its tool-results, and
 *   - the message's remaining parts (text, reasoning) follow it as their
 *     OWN message, in their ORIGINAL ORDER.
 *
 * Nothing is dropped, nothing is fabricated, no tool result is invented, and
 * no unresolved tool call is completed. The CONTENT of every part is carried
 * through verbatim; only the MESSAGE BOUNDARIES move.
 *
 * When the re-projection still cannot yield a protocol-valid prefix — which
 * happens when the parent prefix itself contains a genuinely unresolved tool
 * call — the condition is CLASSIFIED and the caller applies the EXISTING
 * authorized eligibility/fallback contract (the LEGACY route). No second
 * inference is launched and the AI SDK's protocol validator is NOT weakened.
 */

/**
 * WHY the B' prefix could not legally support the request.
 *
 * Every value is DISTINCT and OBSERVABLE, so the classification is
 * deterministic and a reader can tell a repaired prefix from an
 * unrepairable one.
 */
export type PrefixProtocolClosureClassification =
	/**
	 * The prefix is protocol-valid as it stands. Nothing was changed and
	 * nothing needs to be.
	 */
	| "valid"
	/**
	 * A user message carries BOTH tool-results and other parts. The
	 * provider's prompt formatter splits such a message into a `user`
	 * message and a `tool` message, so the `user` message lands BETWEEN
	 * the assistant `tool-call` and its `tool-result` — which the protocol
	 * forbids.
	 *
	 * The prefix is NOT rewritten: a rewrite would change the serialized
	 * prefix, and the B' route exists to preserve it byte-for-byte.
	 */
	| "interposed_user_message"
	/**
	 * The prefix contains a tool call with NO result anywhere, so the
	 * genuinely unresolved call cannot be closed. It is left UNRESOLVED.
	 */
	| "unresolved_tool_call";

/**
 * The re-projected prefix's shape.
 *
 * A message that carried BOTH tool-results and other parts is split into
 * TWO messages: the tool-results (FIRST) and the remaining parts (SECOND).
 *
 * The split-off message carries NO canonical id.
 *
 * ============================================================================
 * WHY THE SPLIT-OFF MESSAGE CARRIES NO ID
 * ============================================================================
 *
 * The production projection (`MessageBuilder.buildForApi`) already DROPPED
 * the canonical id of the message it merged into the tool-result message —
 * that is precisely why the merged-away reference resolves to `absent` and
 * is NOT citable.
 *
 * The split-off message therefore carries no id for the SAME reason: a
 * message with no canonical id has no citable reference, so it can never
 * acquire publication authority. Giving it an id would create a SECOND
 * position for the tool-result message's id and would make that id
 * AMBIGUOUS, which would silently NARROW the authority that the B' route
 * exists to establish.
 *
 * The narrowed authority is therefore preserved EXACTLY: a reference that
 * was `absent` before the split is still `absent` after it.
 */
export interface PrefixProtocolMessage {
	readonly role: string;
	readonly content: unknown;
	/**
	 * The canonical message id, when the message carries one.
	 *
	 * It is ABSENT for a split-off message, for the reason documented
	 * above.
	 */
	readonly id?: string;
}

/**
 * The result of the classification.
 */
export interface PrefixProtocolClosureResult {
	readonly classification: PrefixProtocolClosureClassification;
	/**
	 * The classified prefix.
	 *
	 * It is the INPUT array itself — the same object references, in the
	 * same order. The classification NEVER rewrites the prefix, so a
	 * caller that carries it carries the parent's prefix EXACTLY.
	 */
	readonly messages: readonly PrefixProtocolMessage[];
	/**
	 * The tool-call ids that have NO result in the prefix.
	 *
	 * It is EMPTY for a valid or re-projected prefix. It is the exact,
	 * observable list of the genuinely unresolved calls otherwise.
	 */
	readonly unresolvedToolCallIds: readonly string[];
}

/**
 * Whether a content block is a TOOL RESULT.
 */
function isToolResultBlock(block: unknown): boolean {
	return (
		typeof block === "object" &&
		block !== null &&
		(block as { type?: unknown }).type === "tool_result"
	);
}

/**
 * Whether a content block is a TOOL CALL.
 */
function isToolCallBlock(block: unknown): boolean {
	return (
		typeof block === "object" &&
		block !== null &&
		(block as { type?: unknown }).type === "tool_use"
	);
}

/**
 * The tool-call id a TOOL CALL block declares.
 */
function toolCallIdOf(block: unknown): string | undefined {
	const id = (block as { id?: unknown }).id;
	return typeof id === "string" && id.length > 0 ? id : undefined;
}

/**
 * The tool-call id a TOOL RESULT block answers.
 */
function toolResultIdOf(block: unknown): string | undefined {
	const id = (block as { tool_use_id?: unknown }).tool_use_id;
	return typeof id === "string" && id.length > 0 ? id : undefined;
}

/**
 * Whether a message carries BOTH tool-results and other parts.
 *
 * Only such a message can be split by the AI SDK's formatter into a `user`
 * message followed by a `tool` message — which is what breaks the closure.
 */
function isSplittableToolResultMessage(
	message: PrefixProtocolMessage,
): boolean {
	if (!Array.isArray(message.content)) {
		return false;
	}
	const parts = message.content;
	const hasToolResult = parts.some((part) => isToolResultBlock(part));
	const hasOther = parts.some((part) => !isToolResultBlock(part));
	return hasToolResult && hasOther;
}

/**
 * Split ONE message so its tool-results and its other parts live in
 * SEPARATE messages, with the tool-results FIRST.
 *
 * The tool-results-first order is the order the provider protocol requires:
 * the assistant `tool-call` must be immediately followed by the `tool-result`
 * that answers it. The provider's prompt formatter produces the opposite
 * order for a mixed message (its non-tool-result parts are pushed first and
 * its tool message second), which is exactly the inversion that breaks the
 * closure.
 *
 * The split-off message carries NO canonical id: the production projection
 * already dropped the id of the message it merged into the tool-result
 * message, so the reference that message denoted stays `absent` and cannot
 * acquire publication authority.
 *
 * The CONTENT of every part is carried through verbatim. Nothing is added,
 * nothing is removed, and no tool result is synthesized.
 */
function splitToolResultMessage(
	message: PrefixProtocolMessage,
): readonly PrefixProtocolMessage[] {
	const parts = message.content as readonly unknown[];
	const toolResults = parts.filter((part) => isToolResultBlock(part));
	const otherParts = parts.filter((part) => !isToolResultBlock(part));
	const result: PrefixProtocolMessage[] = [];
	if (toolResults.length > 0) {
		result.push({ ...message, content: toolResults });
	}
	if (otherParts.length > 0) {
		const { id: _droppedId, ...rest } = message;
		result.push({ ...rest, content: otherParts });
	}
	return result;
}

/**
 * Classify the parent prefix's protocol closure.
 *
 * The classification is PURE: it reads the input and returns a verdict. It
 * never mutates the parent's messages and it never persists anything.
 *
 * ============================================================================
 * THE RE-PROJECTION
 * ============================================================================
 *
 * A message that carries BOTH tool-results and other parts is split into
 * TWO messages: the tool-results (FIRST) and the remaining parts (SECOND,
 * with NO canonical id).
 *
 * The CONTENT of every part is carried through verbatim. Nothing is added,
 * nothing is removed, and no tool result is fabricated.
 *
 * The split-off message carries NO canonical id, because the production
 * projection already DROPPED the id of the message it merged into the
 * tool-result message. The narrowed authority is therefore preserved
 * EXACTLY: a reference that was `absent` before the split is still
 * `absent` after it, and no reference becomes ambiguous.
 *
 * ============================================================================
 * WHY THE LEGACY FALLBACK IS NOT USED FOR THE INTERPOSED SHAPE
 * ============================================================================
 *
 * The LEGACY route's citation authority is the CANONICAL authority, which is
 * WIDER than the B' route's narrowed authority. Falling back to it for an
 * interposed prefix would RESTORE the publication-authority bypass the B'
 * route exists to close: a reference the projection merged away — and
 * therefore cannot cite — would acquire authority again.
 *
 * So the interposed shape is RE-PROJECTED, not routed to the legacy route.
 * Only a genuinely UNRESOLVED tool call selects the legacy route, and only
 * because no re-projection can close it.
 */
export function classifyPrefixProtocolClosure(
	messages: readonly PrefixProtocolMessage[],
): PrefixProtocolClosureResult {
	// The RE-PROJECTED prefix. It starts as the input and is only rebuilt
	// when a splittable message is actually found.
	let reprojected: PrefixProtocolMessage[] | undefined;
	for (const message of messages) {
		if (!isSplittableToolResultMessage(message)) {
			reprojected?.push(message);
			continue;
		}
		if (reprojected === undefined) {
			reprojected = [];
			for (const earlier of messages) {
				if (earlier === message) {
					break;
				}
				reprojected.push(earlier);
			}
		}
		reprojected.push(...splitToolResultMessage(message));
	}
	const effective = reprojected ?? [...messages];
	// A message that carries BOTH tool-results and other parts is the shape
	// the AI SDK's formatter splits into a `user` message and a `tool`
	// message. The `user` message then lands BETWEEN the assistant
	// `tool-call` and its `tool-result`, which the protocol forbids.
	const hasSplittableMessage = messages.some((message) =>
		isSplittableToolResultMessage(message),
	);

	// The tool-call / tool-result closure over the EFFECTIVE prefix.
	//
	// A tool call is CLOSED when a result for its id appears AFTER it. This
	// mirrors the AI SDK validator's own rule WITHOUT weakening it: the
	// validator remains the authority that decides whether the request is
	// dispatchable, and this classification only reports the condition.
	const openCalls: string[] = [];
	const unresolved: string[] = [];
	for (const message of effective) {
		if (!Array.isArray(message.content)) {
			continue;
		}
		for (const part of message.content) {
			if (isToolCallBlock(part)) {
				const id = toolCallIdOf(part);
				if (id !== undefined) {
					openCalls.push(id);
				}
				continue;
			}
			if (isToolResultBlock(part)) {
				const id = toolResultIdOf(part);
				if (id === undefined) {
					continue;
				}
				const index = openCalls.indexOf(id);
				if (index >= 0) {
					openCalls.splice(index, 1);
				}
			}
		}
	}
	for (const id of openCalls) {
		if (!unresolved.includes(id)) {
			unresolved.push(id);
		}
	}
	if (unresolved.length > 0) {
		return {
			classification: "unresolved_tool_call",
			messages: effective,
			unresolvedToolCallIds: unresolved,
		};
	}
	if (hasSplittableMessage) {
		return {
			classification: "interposed_user_message",
			messages: effective,
			unresolvedToolCallIds: [],
		};
	}
	return {
		classification: "valid",
		messages: effective,
		unresolvedToolCallIds: [],
	};
}
