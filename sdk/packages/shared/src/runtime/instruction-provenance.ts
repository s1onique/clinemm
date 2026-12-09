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
	 * Advisory only: it is NOT part of the composition identity, because a
	 * rename that leaves the content unchanged does not change what the model
	 * was instructed with.
	 */
	readonly name?: string;
}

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
	 * It is ABSENT when the composition could not be observed: an
	 * unavailable composition has NO identity, because inventing one would
	 * be a guess. A consumer that requires an identity must treat its
	 * absence as "provenance unavailable", never as "the default
	 * composition".
	 */
	readonly compositionSha256?: string;
	/**
	 * The ordered contributing documents.
	 *
	 * The order is the EFFECTIVE composition order, which is the order in
	 * which the documents' content reached the composed result.
	 */
	readonly documents: ReadonlyArray<InstructionDocumentProvenance>;
	/**
	 * How the provenance was observed.
	 *
	 * - `composed` — the composition was observed at the SDK composition
	 *   seam, where the consumed content was in hand.
	 * - `unavailable` — the composition could not be observed; the documents
	 *   list is empty and the identity is absent. The provenance is NEVER
	 *   reconstructed from a later filesystem state.
	 */
	readonly availability: "composed" | "unavailable";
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
		documents: Object.freeze([]) as ReadonlyArray<InstructionDocumentProvenance>,
	});

/**
 * Build the provenance of an observed composition.
 *
 * The caller supplies the documents in their EFFECTIVE composition order,
 * with the content digest of the content ACTUALLY consumed.
 */
export function buildInstructionCompositionProvenance(
	documents: ReadonlyArray<InstructionDocumentProvenance>,
): InstructionCompositionProvenance {
	if (documents.length === 0) {
		return INSTRUCTION_COMPOSITION_UNAVAILABLE;
	}
	return {
		availability: "composed",
		compositionSha256: computeCompositionSha256(documents),
		documents: documents.map((document) => ({ ...document })),
	};
}
