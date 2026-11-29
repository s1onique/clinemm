/**
 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C2/C6
 *
 * The B' ROUTE: the DEFAULT-OFF opt-in and the runtime-owned assembly of
 * the parent request authority.
 *
 * ============================================================================
 * THE CONFIGURATION KEY
 * ============================================================================
 *
 * The B' route is selected by ONE environment variable, which is the SAME
 * mechanism the sibling PCK features already use:
 *
 *   CLINEMM_PCK_PREFIX_PRESERVING_ENABLED=1
 *
 * It is DEFAULT-OFF. With the variable absent, or set to anything other
 * than "1" / "true", the LEGACY independent PCK request is dispatched
 * exactly as before and the parent request is not read at all.
 *
 * ============================================================================
 * THE PARENT REQUEST AUTHORITY
 * ============================================================================
 *
 * The authority is assembled from the ORDINARY request the runtime is
 * preparing. It is the REAL provider-visible projection, the REAL system
 * prompt and the REAL visible tool schema — never a reconstruction.
 */

import type { MessageWithMetadata } from "@cline/shared";
import {
	collectCanonicalToolEvents,
	collectObservedCanonicalReferences,
} from "./evidence";
import type {
	BoundedObservation,
	PrefixPreservingParentAuthority,
	ProviderVisibleToolSchema,
} from "./prefix-preserving-request";
import {
	buildProviderVisibleBindings,
	collectAuthorizedReferences,
	collectAuthorizedToolEventReferences,
	narrowCanonicalMessagesToAuthority,
	type ProviderVisibleBinding,
	type ProviderVisibleMessage,
} from "./provider-visible-binding";

/**
 * The environment variable that opts into the prefix-preserving PCK route.
 */
export const PCK_PREFIX_PRESERVING_ENV_VAR =
	"CLINEMM_PCK_PREFIX_PRESERVING_ENABLED";

/**
 * Whether the prefix-preserving PCK route is enabled.
 *
 * The value must be exactly "1" or "true" (case-insensitive) so an
 * unrelated value cannot enable it accidentally.
 */
export function isPckPrefixPreservingEnabled(
	env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
	const raw = env[PCK_PREFIX_PRESERVING_ENV_VAR];
	if (typeof raw !== "string") {
		return false;
	}
	const normalized = raw.trim().toLowerCase();
	return normalized === "1" || normalized === "true";
}

/**
 * The identity of the SELECTIVE extraction objective experiment.
 *
 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — W1.
 *
 * The experiment changes EXACTLY ONE semantic thing: the extraction
 * OBJECTIVE text the suffix carries. The contract, the closed vocabulary,
 * the authorized source interval, the bindings, the observation metadata,
 * the parser, the publication gate, the 4096-token output ceiling, the
 * `qwen-strata-v1` provider-policy parameters (reasoning effort `none`,
 * temperature `0.1`, JSON-object response format), the structured-output
 * compatibility correction, the 180-second deadline and the one physical
 * attempt are all CONSERVED.
 *
 * The identity is recorded explicitly so the experimental objective can
 * never be confused with the broad objective it replaces
 * ({@link PCK_PREDECESSOR_EXTRACTION_OBJECTIVE}).
 *
 * THE THREE-RECORD INSTRUCTION IS A PROMPT-LEVEL CONSTRAINT, NOT A SCHEMA
 * CONSTRAINT. Nothing in the parser or the publication gate enforces a
 * maximum cardinality, and this experiment does NOT add such enforcement.
 */
export const PCK_SELECTIVE_EXTRACTION_OBJECTIVE_EXPERIMENT_ID =
	"ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01/selective-objective-v1";

/**
 * The BROAD extraction objective the experiment replaces.
 *
 * It is conserved verbatim as the predecessor identity. It asked for
 * established knowledge, supporting evidence, unresolved hypotheses and
 * per-claim references with NO record bound and NO omission instruction,
 * which is the one source-established driver of unbounded fan-out.
 */
export const PCK_PREDECESSOR_EXTRACTION_OBJECTIVE =
	"Report the working knowledge this session has ESTABLISHED, what its evidence actually supports, its unresolved hypotheses, and the canonical references that support each claim.";

/**
 * The SELECTIVE extraction objective the suffix carries.
 *
 * ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — W1.
 *
 * It is a fixed, runtime-owned statement. It is NOT model-authored and it
 * is NOT user-authored, so a forged instruction in the conversation cannot
 * become the objective.
 *
 * It selects AT MOST THREE high-value working-knowledge records and it
 * makes OMISSION the correct behaviour for a finding the closed vocabulary
 * cannot represent faithfully. It adds NO vocabulary value, NO field and NO
 * evidence reference, and it grants NO new authority: every prohibition in
 * the surrounding contract is untouched.
 */
export const PCK_EXTRACTION_OBJECTIVE = [
	"Select at most three high-value working-knowledge records from the",
	"authorized source interval.",
	"Select only findings that can be represented faithfully using the",
	"available closed vocabulary.",
	"Omit findings that cannot be represented. Do not invent vocabulary",
	"values, additional fields or evidence references.",
	"Prefer consequential, reusable observations over routine",
	"tool-execution facts.",
	"Do not enumerate the conversation, repeat records or reproduce source",
	"contents.",
	"Use the minimum evidence references necessary to support each record.",
	'If no eligible finding exists, return {"records":[]}.',
	"Return exactly one JSON object conforming to the specified contract,",
	"without commentary, and stop.",
].join(" ");

/**
 * The parent request authority, as the ordinary request boundary holds it.
 */
export interface ParentRequestAuthorityInput {
	/** The parent's system prompt, verbatim. */
	readonly systemPrompt: string;
	/** The parent's REAL provider-visible projection. */
	readonly providerMessages: readonly ProviderVisibleMessage[];
	/**
	 * The parent's tool inventory, as the ordinary request boundary holds it.
	 *
	 * It is the RUNTIME's tool objects, not the wire schema, so it is
	 * PROJECTED onto the provider-visible schema below.
	 */
	readonly tools: readonly unknown[];
	/** The canonical history the projection was built from. */
	readonly canonicalMessages: readonly MessageWithMetadata[];
	/**
	 * The AUTHORIZED SOURCE INTERVAL: the number of leading canonical
	 * messages the compaction decision authorizes for extraction.
	 */
	readonly authorizedMessageCount: number;
}

/**
 * Project the parent's tool inventory onto the PROVIDER-VISIBLE schema.
 *
 * A tool that does not carry a usable name is DROPPED: it cannot be
 * advertised, so advertising a partial schema would make the rendered
 * request differ from the parent's for no reason.
 *
 * The projection is deliberately narrow. The runtime's tool objects carry
 * their EXECUTORS, and the auxiliary request must not hold one.
 */
export function projectProviderVisibleToolSchema(
	tools: readonly unknown[],
): readonly ProviderVisibleToolSchema[] {
	const projected: ProviderVisibleToolSchema[] = [];
	for (const tool of tools) {
		if (!tool || typeof tool !== "object") {
			continue;
		}
		const record = tool as {
			name?: unknown;
			description?: unknown;
			inputSchema?: unknown;
		};
		if (typeof record.name !== "string" || record.name.length === 0) {
			continue;
		}
		projected.push({
			name: record.name,
			description:
				typeof record.description === "string" ? record.description : "",
			inputSchema:
				record.inputSchema && typeof record.inputSchema === "object"
					? (record.inputSchema as Record<string, unknown>)
					: { type: "object", properties: {} },
		});
	}
	return projected;
}

/**
 * Assemble the parent request authority.
 *
 * It returns `undefined` when the parent authority is UNAVAILABLE, so the
 * caller selects the legacy route rather than dispatching an approximate
 * reconstruction.
 */
export function assembleParentRequestAuthority(
	input: ParentRequestAuthorityInput,
): PrefixPreservingParentAuthority | undefined {
	if (input.providerMessages.length === 0) {
		return undefined;
	}
	const bindings: ReadonlyMap<string, ProviderVisibleBinding> =
		buildProviderVisibleBindings({
			canonicalMessages: input.canonicalMessages,
			providerMessages: input.providerMessages,
			authorizedMessageCount: input.authorizedMessageCount,
		});
	// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) —
	// P0/P1.
	//
	// The EFFECTIVE citation authority is the INTERSECTION of the existing
	// canonical evidence authority and the B' visible-and-unambiguous
	// source authority.
	//
	// The canonical authority is `collectObservedCanonicalReferences()` over
	// the SAME canonical history the binding was computed from, so the
	// intersection can only ever NARROW it.
	const canonicalAuthority = new Set(
		collectObservedCanonicalReferences(input.canonicalMessages),
	);
	const authorizedReferences = collectAuthorizedReferences(bindings).filter(
		(reference) => canonicalAuthority.has(reference),
	);
	// The NARROWED canonical view. It is the interpreter's input, so an
	// excluded observation cannot re-enter the evidence.
	const authorizedCanonicalMessages = narrowCanonicalMessagesToAuthority(
		input.canonicalMessages,
		bindings,
	);
	// The observation metadata is derived from the SAME narrowed view, so
	// metadata from an EXCLUDED observation cannot silently reintroduce
	// unauthorized evidence.
	const observations: BoundedObservation[] = collectCanonicalToolEvents(
		authorizedCanonicalMessages,
	).map((event) => ({
		toolCallId: event.toolCallId,
		toolName: event.toolName,
		succeeded: event.succeeded,
	}));
	return {
		systemPrompt: input.systemPrompt,
		messages: input.providerMessages,
		tools: projectProviderVisibleToolSchema(input.tools),
		bindings,
		authorizedReferences,
		authorizedCanonicalMessages,
		authorizedToolEventReferences: collectAuthorizedToolEventReferences(
			bindings,
		).filter((reference) => canonicalAuthority.has(reference)),
		authorizedMessageCount: input.authorizedMessageCount,
		observations,
		objective: PCK_EXTRACTION_OBJECTIVE,
	};
}
