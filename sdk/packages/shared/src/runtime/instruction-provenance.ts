/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04) — instruction-revision
 * provenance at the model-request observation boundary.
 *
 * WHAT THIS EXISTS FOR
 * --------------------
 * Before AG-04 there was NO way to establish WHICH instruction composition was
 * associated with an OBSERVED model request. The composed system prompt
 * reached the provider only as raw prompt text; no document identity, no
 * content revision and no composition identity travelled with it.
 *
 * This module is the CARRIER for that provenance. It defines:
 *
 *   - the ordered list of contributing instruction DOCUMENT identities,
 *   - a deterministic digest of the ACTUAL content consumed by composition,
 *   - the composition identity derived from the two, and
 *   - the transport metadata key that carries the result from the runtime to
 *     the provider-request capture.
 *
 * DESIGN CONSTRAINTS (all of them are load-bearing)
 * ----------------------------------------------------
 *   - NO raw instruction text is carried. Only identities and digests. The
 *     provenance record is safe to write next to a request record.
 *   - The digest is computed over the content that was ACTUALLY CONSUMED by
 *     the composition, never over a later filesystem reread. A digest of the
 *     current file would describe a DIFFERENT (later) revision than the one
 *     the request was composed from, and would silently mislabel history.
 *   - Workspace-relative source identity, never an absolute operator
 *     filesystem path. The provenance must be portable and must not export
 *     the operator's directory layout.
 *   - A same-named document from a DIFFERENT scope is a DIFFERENT document.
 *     Identity therefore carries a scope, not just a file name.
 *   - Ordering is part of the composition identity: two documents composed in
 *     a different effective order produce a different composed result and
 *     therefore a different identity.
 *
 * The transport channel is the EXISTING request-metadata bag — the same
 * channel the incumbent wire-reasoning correlation id already uses. The
 * metadata is a transport-side correlation channel, NOT a provider payload
 * field: it is never serialized into the provider body, so capturing it
 * cannot change what the provider receives.
 */

import { createHash } from "node:crypto";

/**
 * The metadata key that carries the instruction-composition provenance from
 * the runtime to the provider transport and the provider-request capture.
 *
 * The provenance is minted ONCE per composed instruction composition and is
 * placed in the EXISTING request metadata bag. It is never serialized into
 * the provider body — the metadata is a transport-side correlation channel,
 * not a payload field.
 */
export const INSTRUCTION_PROVENANCE_METADATA_KEY =
	"__clineInstructionProvenance" as const;

/**
 * How the contributing document's source identity was resolved.
 *
 * The scope is part of the identity precisely because two documents can share
 * a file NAME and still be different documents (a workspace `AGENTS.md` and a
 * global `AGENTS.md`, for example).
 */
export type InstructionDocumentScope =
	/** Relative to the session's workspace root. */
	| "workspace"
	/** The operator's global instruction location, outside any workspace. */
	| "global"
	/** An extension-, plugin- or package-provided instruction document. */
	| "package"
	/** The source could not be classified; the raw identity is still carried. */
	| "unknown";

/**
 * ONE contributing instruction document of a composition.
 *
 * The document identity is a SCOPED relative path, so it never exposes the
 * operator's absolute filesystem layout and never collides across scopes.
 */
export interface InstructionDocumentProvenance {
	/**
	 * The scoped, relative identity of the document.
	 *
	 * For a workspace document this is the workspace-relative path (for
	 * example `AGENTS.md`); for a global document it is a stable
	 * scope-qualified label. Two documents with the same name in different
	 * scopes therefore have different identities.
	 */
	readonly sourceId: string;
	/** Which scope the source identity was resolved against. */
	readonly scope: InstructionDocumentScope;
	/**
	 * The deterministic digest of the document's instruction content — the
	 * content ACTUALLY CONSUMED by the composition.
	 *
	 * This is the document's content REVISION identity: it changes whenever
	 * the consumed content changes, and it does NOT change when the document
	 * is merely renamed or moved within its scope.
	 */
	readonly contentSha256: string;
	/**
	 * The document's human-facing name, when the source provides one.
	 *
	 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the name
	 * is a MATERIAL RENDERED PROPERTY, not mere advice. The renderer emits
	 * the document's name as a heading (`## <name>`), so a name change alters
	 * the composed prompt text even when the instruction body is unchanged.
	 * The name therefore participates in the composition identity, and a
	 * rename that leaves the body unchanged DOES change the composition.
	 */
	readonly name?: string;
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): how complete
 * an instruction-provenance observation is.
 *
 * The observation SCOPE is fixed and narrow: it describes the instruction
 * DOCUMENTS that contributed RENDERED content to the effective composition.
 * It says nothing about the base system prompt, the trusted continuation, or
 * any other prompt segment, and it says nothing about what the model attended
 * to, understood or obeyed.
 *
 * The three values distinguish COMPLETE from PARTIAL from UNAVAILABLE so a
 * consumer can never mistake a partial observation for a complete one:
 *
 * - `complete` — every instruction document that contributed rendered
 *   content was observed, and every contributing document's identity and
 *   consumed-content digest are known.
 * - `partial` — at least one contributing document was observed, but at least
 *   one contributing document could NOT be observed (its provenance resolver
 *   failed, or the rule that rendered content has no document resolver). The
 *   documents list contains ONLY the observed ones. The identity is ABSENT:
 *   a partial observation must not carry a composition identity, because an
 *   identity over an incomplete inventory does not describe the composition.
 * - `unavailable` — nothing could be observed. The documents list is empty
 *   and the identity is absent. The provenance is NEVER reconstructed from a
 *   later filesystem state.
 */
export type InstructionProvenanceAvailability =
	| "complete"
	| "partial"
	| "unavailable";

/**
 * The provenance of ONE effective instruction composition.
 *
 * This is the metadata bound to an observed model request. It answers "which
 * instruction composition was associated with this request", and nothing
 * more — it says nothing about what the model attended to, understood or
 * obeyed.
 */
export interface InstructionCompositionProvenance {
	/**
	 * The composition identity.
	 *
	 * A deterministic digest over the ORDERED contributing documents and
	 * their consumed content digests. It therefore distinguishes materially
	 * different content, a different selection, and a different effective
	 * ordering.
	 *
	 * It is PRESENT ONLY for a `complete` observation. It is ABSENT for a
	 * `partial` observation (the document inventory is incomplete, so no
	 * digest can honestly describe the composition) and ABSENT for an
	 * `unavailable` observation. A consumer that requires an identity must
	 * treat its absence as "provenance unavailable", never as "the default
	 * composition".
	 */
	readonly compositionSha256?: string;
	/**
	 * The ordered contributing documents.
	 *
	 * The order is the EFFECTIVE composition order, which is the order in
	 * which the documents' content reached the composed result.
	 *
	 * ONLY RENDERED contributions appear here. A document whose content was
	 * not rendered into the composition is not a contributor and is never
	 * reported as one.
	 */
	readonly documents: ReadonlyArray<InstructionDocumentProvenance>;
	/**
	 * How complete the provenance observation is.
	 *
	 * - `complete` — the composition was observed at the SDK composition
	 *   seam, where the consumed content was in hand, and every contributing
	 *   document was observed.
	 * - `partial` — some contributing documents were observed and some were
	 *   not. The identity is absent.
	 * - `unavailable` — the composition could not be observed at all; the
	 *   documents list is empty and the identity is absent.
	 */
	readonly availability: InstructionProvenanceAvailability;
}

/**
 * The deterministic digest of a string.
 *
 * The digest is over the UTF-8 bytes, so it is stable across platforms and
 * across the Node/VS Code boundary.
 */
export function sha256Hex(value: string): string {
	return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * The digest of an ORDERED list of contributing documents.
 *
 * The digest covers BOTH the consumed content of each document AND its
 * position in the effective composition order, so:
 *
 *   - identical inputs produce an identical digest (stable),
 *   - a changed document content changes the digest,
 *   - a changed selection changes the digest (a document enters or leaves),
 *   - a changed effective order changes the digest even when the SET of
 *     documents is unchanged.
 *
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the digest also
 * covers each document's RENDERED NAME. The name is a material rendered
 * property — the renderer emits it as the document's heading — so a rename
 * that leaves the instruction body unchanged still changes the composed
 * prompt and therefore changes the composition identity. An absent name is
 * encoded as an explicit empty marker, so "no name" and "a name" can never
 * serialize to the same byte string.
 *
 * The per-field length prefix makes the encoding unambiguous: two different
 * lists can never serialize to the same byte string.
 */
export function computeCompositionSha256(
	documents: ReadonlyArray<InstructionDocumentProvenance>,
): string {
	const parts = documents.map((document, index) => {
		const fields = [
			String(index),
			document.scope,
			document.sourceId,
			document.contentSha256,
			document.name ?? "",
		];
		return fields.map((field) => `${field.length}:${field}`).join("|");
	});
	return sha256Hex(parts.join(" "));
}

/**
 * The provenance of a composition that could NOT be observed.
 *
 * The provenance is explicitly represented as unavailable. It is never
 * fabricated from the current filesystem state: a document that was not
 * observed at composition time has no known consumed content, and guessing
 * its digest from the file as it exists NOW would mislabel the request.
 */
export const INSTRUCTION_COMPOSITION_UNAVAILABLE: InstructionCompositionProvenance =
	Object.freeze({
		availability: "unavailable",
		documents: Object.freeze(
			[],
		) as ReadonlyArray<InstructionDocumentProvenance>,
	});

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the outcome
 * of ONE atomic composition observation.
 *
 * The composition seam performs ONE resolution operation that yields the
 * rendered content AND the document provenance from the SAME immutable
 * selected snapshot. The outcome therefore states, as a fact about that one
 * observation, whether the observation was complete.
 */
export interface InstructionCompositionObservation {
	/** The rendered instruction content of the composition. */
	readonly content: string;
	/**
	 * The ordered documents whose content was ACTUALLY RENDERED.
	 *
	 * ONLY rendered contributions appear here. A document whose content was
	 * not rendered is not a contributor.
	 */
	readonly documents: ReadonlyArray<InstructionDocumentProvenance>;
	/**
	 * Whether every contributing document was observed.
	 *
	 * `false` when at least one rendered contribution could not be attributed
	 * to an observed document.
	 */
	readonly complete: boolean;
}

/**
 * Build the provenance of an observed composition.
 *
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the builder
 * now distinguishes COMPLETE from PARTIAL from UNAVAILABLE.
 *
 * The composition identity is minted ONLY for a COMPLETE observation. A
 * partial observation carries the observed documents but NO identity: a
 * digest over an incomplete document inventory would claim to describe a
 * composition whose contributors are not fully known, and that is exactly
 * the falsely-attributed composition this correction exists to prevent.
 */
export function buildInstructionCompositionProvenance(
	documents: ReadonlyArray<InstructionDocumentProvenance>,
	options?: { complete?: boolean },
): InstructionCompositionProvenance {
	if (documents.length === 0) {
		return INSTRUCTION_COMPOSITION_UNAVAILABLE;
	}
	const complete = options?.complete !== false;
	if (!complete) {
		return {
			availability: "partial",
			documents: documents.map((document) => ({ ...document })),
		};
	}
	return {
		availability: "complete",
		compositionSha256: computeCompositionSha256(documents),
		documents: documents.map((document) => ({ ...document })),
	};
}
