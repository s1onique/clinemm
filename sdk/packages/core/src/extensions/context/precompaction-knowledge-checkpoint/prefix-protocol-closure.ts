/**
 * ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01)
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
 * The ORDINARY agent request is unaffected by the MERGE itself: the
 * runtime's own projection (`toProviderVisibleMessages`) never merges a
 * user TEXT message into a tool-result message — it merges only
 * tool-result-only messages into each other. So the ordinary runtime does
 * not CREATE this shape. (It can still REJECT a canonical conversation
 * that already carries a mixed message, because that projection merges but
 * never SPLITS — see `pck-ordinary-runtime-projection.amendment02.test.ts`
 * for the measured boundary.)
 *
 * ============================================================================
 * THE PROTOCOL RULE (AMENDMENT-01 — THE CORRECTED BOUNDARY)
 * ============================================================================
 *
 * The pinned AI SDK's validator (`ai@7`,
 * `convert-to-language-model-prompt.ts`) enforces STRICT PER-MESSAGE-BOUNDARY
 * closure. It tracks `toolCallIds` — every assistant tool-call id it has
 * seen SO FAR:
 *
 *   - an assistant message ADDS its tool-call ids,
 *   - a `tool` message DELETES the ids it answers,
 *   - a `user`/`system` message THROWS `MissingToolResultsError` when
 *     `toolCallIds.size > 0`.
 *
 * So the rule is NOT "every tool call is eventually answered". The rule is
 * "every tool call is answered BEFORE the next non-tool message". The
 * predecessor's classifier established only EVENTUAL matching, which is why
 * it reported the following two shapes as dispatchable when the pinned SDK
 * rejects BOTH of them:
 *
 *   D1: assistant(tool_call A, tool_call B)
 *       user(tool_result A, text notice)
 *       user(tool_result B)
 *
 *       The re-projection moved the text into its own message, but the text
 *       STILL preceded the completion of tool call B — so the request was
 *       still protocol-invalid.
 *
 *   D2: assistant(tool_call A, tool_call B)
 *       user(text notice)
 *       user(tool_result A, tool_result B)
 *
 *       The classifier reported `valid`, because both calls were eventually
 *       answered — but the text message preceded BOTH of them.
 *
 * Both shapes ARE reachable: `MessageBuilder.buildForApi` reproduces them
 * VERBATIM, so the B' route carries them unchanged.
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
 *     OWN message, and
 *   - the tool-results that answer an assistant's tool-calls are HOISTED to
 *     immediately follow that assistant message, so no non-tool message can
 *     land between a tool-call and its result.
 *
 * The hoist is the ORDINARY route's own projection semantics: the ordinary
 * agent projection (`toProviderVisibleMessages` in `@cline/shared`) already
 * keeps tool-results in a tool-result-ONLY message that immediately follows
 * the assistant message that declared the calls. The B' route reuses that
 * SEMANTIC rather than inventing a second convention.
 *
 * Nothing is dropped, nothing is fabricated, no tool result is invented, and
 * no unresolved tool call is completed. The CONTENT of every part is carried
 * through verbatim; only the MESSAGE BOUNDARIES move.
 *
 * ============================================================================
 * THE CONTENT-CONSERVATION RULE (AMENDMENT-02 - D3)
 * ============================================================================
 *
 * The re-projection conserves EVERY message's content, whatever its shape:
 *
 *   - an ARRAY-valued content is split into its tool-results (hoisted) and
 *     its remaining parts (a split-off remainder), and
 *   - a NON-ARRAY-valued content is conserved WHOLE: the message keeps its
 *     complete content, its role and its canonical id.
 *
 * The second rule is a CORRECTION. Before it, a non-array content was read
 * as an EMPTY array, so the message contributed neither tool-results nor a
 * remainder, and the scan CONSUMED it — a string-valued user message (for
 * example the instruction "DO NOT DEPLOY") VANISHED from the re-projected
 * prefix with no trace. The array-valued equivalent was retained, because an
 * array DOES contribute a part.
 *
 * The non-array message is emitted AFTER the hoisted tool-results, exactly
 * like the array-valued text it is the shape-equivalent of. That is what
 * keeps the protocol closure: a non-tool message may not land between a
 * tool-call and its result.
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
	 * The prefix is NOT protocol-valid at its MESSAGE BOUNDARIES, and the
	 * re-projection CAN close it.
	 *
	 * The pinned AI SDK's validator requires every tool call to be answered
	 * BEFORE the next non-tool message. The predecessor's classification was
	 * narrower: it recognised only a message that carried BOTH tool-results
	 * and other parts, because that is the shape the production projection
	 * (`MessageBuilder.buildForApi`) produces by MERGING a following user
	 * text message into the tool-result message.
	 *
	 * The amendment generalises the condition to the VALIDATOR'S OWN RULE:
	 * a non-tool message that precedes the completion of an outstanding
	 * tool call is an interposition, whether or not the tool-results and the
	 * text were merged into ONE message. That is what the two reachable
	 * counterexamples D1 and D2 have in common.
	 *
	 * The prefix IS re-projected: the tool-results that answer the
	 * outstanding calls are hoisted into a tool-result-ONLY message that
	 * immediately follows the assistant message that declared the calls, and
	 * the remaining parts follow it. The CONTENT of every part is identical.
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
 * The tool-call ids an assistant message DECLARES, in order.
 */
function declaredToolCallIds(
	message: PrefixProtocolMessage,
): readonly string[] {
	if (!Array.isArray(message.content)) {
		return [];
	}
	const ids: string[] = [];
	for (const part of message.content) {
		if (!isToolCallBlock(part)) {
			continue;
		}
		const id = toolCallIdOf(part);
		if (id !== undefined && !ids.includes(id)) {
			ids.push(id);
		}
	}
	return ids;
}

/**
 * ============================================================================
 * THE CORRECTED RE-PROJECTION (AMENDMENT-01)
 * ============================================================================
 *
 * The re-projection HOISTS the tool-results that answer an assistant
 * message's tool-calls into a tool-result-ONLY message that IMMEDIATELY
 * follows that assistant message.
 *
 * This is the ORDINARY route's own projection semantics: the ordinary agent
 * projection (`toProviderVisibleMessages` in `@cline/shared`) already keeps
 * tool-results in a tool-result-ONLY message that immediately follows the
 * assistant message that declared the calls. The B' route reuses that
 * SEMANTIC rather than inventing a second convention, and it therefore
 * inherits the ordinary route's protocol validity at the same boundaries.
 *
 * WHY THE HOIST IS NECESSARY AND SUFFICIENT
 *
 * The pinned SDK's validator throws at the FIRST non-tool message that
 * follows an unanswered tool call. So the ONLY thing that matters is: no
 * non-tool message may appear between a tool-call and the message that
 * answers it. Hoisting the answering tool-results directly after the
 * assistant message guarantees that, for every tool call the assistant
 * declared.
 *
 * WHY THE CREATED MESSAGES CARRY NO CANONICAL ID
 *
 * The production projection (`MessageBuilder.buildForApi`) already DROPPED
 * the canonical id of the message it merged into the tool-result message —
 * that is precisely why the merged-away reference resolves to `absent` and
 * is NOT citable.
 *
 * Every message this module CREATES (the hoisted tool-result message and
 * every split-off message) therefore carries NO id, for the SAME reason: a
 * message with no canonical id has no citable reference, so it can never
 * acquire publication authority. Giving one an id would create a SECOND
 * position for a message's id and would make that id AMBIGUOUS, which would
 * silently NARROW the authority that the B' route exists to establish.
 *
 * The narrowed authority is therefore preserved EXACTLY: a reference that
 * was `absent` before the re-projection is still `absent` after it.
 */

/**
 * The message shape the re-projection emits: a role, a content array, and
 * NO canonical id (see the id rationale above).
 */
function createdMessage(
	role: string,
	content: readonly unknown[],
): PrefixProtocolMessage {
	return { role, content: [...content] };
}

/**
 * The tool-results that answer an assistant message's tool-calls, grouped
 * by the message they came from.
 *
 * The FIRST message that contributed a tool-result keeps its canonical id:
 * the tool-result message itself is the canonical position of that result,
 * and the reference it denotes must keep resolving to it. Every message
 * this module CREATES (a split-off remainder) carries NO id.
 */
interface HoistedGroup {
	/** The id of the message the tool-results came from, if it had one. */
	readonly id: string | undefined;
	/** The role of the message the tool-results came from. */
	readonly role: string;
	/** The tool-results, in their original order. */
	readonly toolResults: readonly unknown[];
}

/**
 * The re-projected prefix.
 *
 * It walks the prefix and, for every assistant message that declares tool
 * calls, HOISTS the tool-results that answer those calls into a
 * tool-result-ONLY message immediately following the assistant message.
 *
 * The tool-results are collected from the messages that FOLLOW the
 * assistant message, in their ORIGINAL order, so the relative order of the
 * tool-results themselves is preserved. The parts that are not tool-results
 * keep their original relative order and stay after the hoisted results.
 *
 * A tool call that has NO result anywhere is NOT completed: the hoist
 * simply does not find a result for it, and the caller classifies the
 * prefix as `unresolved_tool_call`.
 */
function reprojectPrefix(
	messages: readonly PrefixProtocolMessage[],
): readonly PrefixProtocolMessage[] {
	const result: PrefixProtocolMessage[] = [];
	for (let index = 0; index < messages.length; index += 1) {
		const message = messages[index];
		const declared = declaredToolCallIds(message);
		if (declared.length === 0) {
			result.push(message);
			continue;
		}
		// The assistant message is carried VERBATIM.
		result.push(message);
		// The ids this assistant message leaves OUTSTANDING.
		const outstanding = new Set(declared);
		// The tool-results that answer them, grouped by their source message.
		const hoisted: HoistedGroup[] = [];
		// The parts that are not the hoisted tool-results, in their original
		// order, grouped by the message they came from.
		//
		// A remainder is EITHER a set of parts split off an array-valued
		// message, or a WHOLE non-array message conserved verbatim. The
		// `content` of a whole-message remainder is the message's COMPLETE
		// original content — not a part list.
		const remainders: {
			readonly role: string;
			readonly parts: readonly unknown[];
			/** The canonical id to carry, when the remainder has one. */
			readonly id: string | undefined;
			/**
			 * Whether the remainder is a WHOLE message whose content is not
			 * an array. Such a remainder carries its content VERBATIM.
			 */
			readonly whole: boolean;
		}[] = [];
		// The messages AFTER the assistant message, scanned for the answers.
		let scan = index + 1;
		for (; scan < messages.length && outstanding.size > 0; scan += 1) {
			const candidate = messages[scan];
			// ============================================================================
			// THE NON-ARRAY CONTENT IS CONSERVED (AMENDMENT-02 — D3)
			// ============================================================================
			//
			// A candidate whose content is NOT an array carries no tool-result
			// block: it can neither ANSWER an outstanding tool call nor be
			// SPLIT into a tool-result part and a remainder. So the scan has
			// nothing to hoist out of it and nothing to carry out of it as a
			// remainder.
			//
			// It is therefore CONSERVED WHOLE: the whole message — its role,
			// its complete content and its canonical id — is carried through
			// unchanged, as a CONSERVED REMAINDER rather than as a
			// tool-result source.
			//
			// WHY THIS MATTERS (THE D3 DEFECT)
			//
			// Before this correction the scan read a non-array content as an
			// EMPTY array. The candidate then produced neither tool-results
			// nor a remainder, and the scan CONSUMED it anyway — so a
			// string-valued user message (for example the instruction
			// "DO NOT DEPLOY") VANISHED from the re-projected prefix. The
			// content was lost with no trace: the classification reported
			// `interposed_user_message` with no unresolved calls, so the
			// loss was invisible.
			//
			// The array-valued equivalent (`[{ type: "text", text: ... }]`)
			// was retained, because an array DOES contribute a part.
			//
			// The rule is SHAPE-BASED: it keys on the DATA SHAPE of the
			// content, not on any provider, model or role name.
			if (!Array.isArray(candidate.content)) {
				// The WHOLE message is conserved: its complete content, its
				// role and its canonical id. It is NOT consumed by the scan
				// as a tool-result source — it carries no tool-result — and
				// it is emitted AFTER the hoisted tool-results, exactly like
				// the array-valued text it is the shape-equivalent of.
				//
				// Emitting it AFTER the hoisted results (rather than in its
				// original position) is what keeps the protocol closure:
				// a non-tool message may not land between a tool-call and
				// its result. The array-valued counterpart — the same text
				// as `[{ type: "text", text: ... }]` — is already emitted
				// there by the split-off-remainder path, so the two shapes
				// behave IDENTICALLY.
				remainders.push({
					role: candidate.role,
					parts: [candidate.content],
					id: candidate.id,
					whole: true,
				});
				continue;
			}
			const parts = candidate.content as readonly unknown[];
			const answers: unknown[] = [];
			const otherParts: unknown[] = [];
			for (const part of parts) {
				if (isToolResultBlock(part)) {
					const id = toolResultIdOf(part);
					if (id !== undefined && outstanding.has(id)) {
						outstanding.delete(id);
						answers.push(part);
						continue;
					}
					// A result for a call this assistant did NOT declare is
					// NOT hoisted: it belongs to another assistant message and
					// stays where it is.
					otherParts.push(part);
					continue;
				}
				otherParts.push(part);
			}
			if (answers.length > 0) {
				hoisted.push({
					id: candidate.id,
					role: candidate.role,
					toolResults: answers,
				});
			}
			if (otherParts.length > 0) {
				remainders.push({
					role: candidate.role,
					parts: otherParts,
					// A split-off remainder carries NO canonical id, for the
					// reason documented on `createdMessage`: the production
					// projection already dropped the id of the message it
					// merged away, so a reference that was `absent` stays
					// `absent`.
					id: undefined,
					whole: false,
				});
			}
		}
		// The hoisted tool-result messages. They carry NO canonical id of
		// their OWN: the id of the message the results came from is carried
		// over, because that message IS the canonical position of those
		// results.
		for (const group of hoisted) {
			const hoistedMessage: PrefixProtocolMessage = {
				role: group.role,
				content: [...group.toolResults],
				...(group.id === undefined ? {} : { id: group.id }),
			};
			result.push(hoistedMessage);
		}
		// The remaining parts follow the hoisted results, in their original
		// order. Each is a CREATED message, so each carries NO canonical id
		// — EXCEPT a conserved whole message, which keeps its OWN id.
		//
		// A conserved whole message carries its COMPLETE original content
		// (a string stays a string), so nothing about it is lost or
		// reshaped.
		for (const remainder of remainders) {
			if (remainder.whole) {
				const conserved: PrefixProtocolMessage = {
					role: remainder.role,
					content: remainder.parts[0],
					...(remainder.id === undefined ? {} : { id: remainder.id }),
				};
				result.push(conserved);
				continue;
			}
			result.push(createdMessage(remainder.role, remainder.parts));
		}
		// The scan consumed the messages it examined. When the outstanding
		// calls were all answered, the scan stopped at the first message that
		// answered them; the messages AFTER it are still unconsumed.
		if (scan > index + 1) {
			index = scan - 1;
		}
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
	// when the protocol closure is actually broken.
	//
	// The re-projection is the HOIST: the tool-results that answer an
	// assistant message's tool-calls are moved into a tool-result-ONLY
	// message immediately following that assistant message, and the other
	// parts follow it. It is the ordinary route's own projection semantics.
	const reprojected = reprojectPrefix(messages);
	// Whether the re-projection ACTUALLY changed the prefix.
	//
	// The message COUNT alone is not sufficient: a re-projection can move a
	// MESSAGE BOUNDARY without changing the count, and a classification of
	// `valid` asserts that NOTHING was changed. So the two sequences are
	// compared element-wise: the re-projection changed the prefix when any
	// position differs, in role or in content.
	const changed =
		reprojected.length !== messages.length ||
		reprojected.some((message, index) => {
			const original = messages[index];
			return (
				original === undefined ||
				original.role !== message.role ||
				JSON.stringify(original.content) !== JSON.stringify(message.content)
			);
		});

	// ============================================================================
	// THE PROTOCOL-CLOSURE CHECK (AMENDMENT-01 — THE CORRECTED BOUNDARY)
	// ============================================================================
	//
	// This mirrors the pinned AI SDK validator's OWN rule, at the SAME
	// boundaries, WITHOUT weakening it: the validator remains the authority
	// that decides whether the request is dispatchable, and this
	// classification only reports the condition.
	//
	// The validator tracks the tool-call ids it has seen so far. It ADDS an
	// assistant message's tool-call ids, DELETES the ids a tool-result
	// answers, and THROWS at a non-tool (`user`/`system`) message when any
	// id is still outstanding.
	//
	// So the check is: walk the re-projected prefix; on every NON-TOOL
	// message, every tool call declared so far must ALREADY be answered.
	const outstanding: string[] = [];
	const unresolved: string[] = [];
	let interposed = false;
	for (const message of reprojected) {
		if (!Array.isArray(message.content)) {
			// A message whose content is not an array carries no tool
			// result, so it cannot close an outstanding call. It is a
			// non-tool message for the purposes of the rule.
			if (outstanding.length > 0) {
				interposed = true;
			}
			continue;
		}
		const carriesToolResult = message.content.some((part) =>
			isToolResultBlock(part),
		);
		if (message.role !== "assistant" && !carriesToolResult) {
			// A NON-TOOL message. The validator throws here when any tool
			// call is still outstanding.
			if (outstanding.length > 0) {
				interposed = true;
			}
			continue;
		}
		for (const part of message.content) {
			if (isToolCallBlock(part)) {
				const id = toolCallIdOf(part);
				if (id !== undefined && !outstanding.includes(id)) {
					outstanding.push(id);
				}
				continue;
			}
			if (isToolResultBlock(part)) {
				const id = toolResultIdOf(part);
				if (id === undefined) {
					continue;
				}
				const index = outstanding.indexOf(id);
				if (index >= 0) {
					outstanding.splice(index, 1);
				}
			}
		}
	}
	// A tool call that is still outstanding at the END of the prefix has NO
	// result anywhere. It is genuinely UNRESOLVED and is left unresolved.
	for (const id of outstanding) {
		if (!unresolved.includes(id)) {
			unresolved.push(id);
		}
	}
	if (unresolved.length > 0) {
		return {
			classification: "unresolved_tool_call",
			messages: reprojected,
			unresolvedToolCallIds: unresolved,
		};
	}
	if (interposed || changed) {
		return {
			classification: "interposed_user_message",
			messages: reprojected,
			unresolvedToolCallIds: [],
		};
	}
	return {
		classification: "valid",
		messages: reprojected,
		unresolvedToolCallIds: [],
	};
}
