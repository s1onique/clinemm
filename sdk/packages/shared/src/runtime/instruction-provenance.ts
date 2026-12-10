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
 * The fields a document identity may carry.
 *
 * The persisted carrier may carry arbitrary extra fields. Only these fields
 * are projected onto the validated document; every other field is DROPPED.
 * An unexpected field is never exported, so it cannot leak operator data or
 * misrepresent the document.
 */
const INSTRUCTION_DOCUMENT_FIELD_ALLOWLIST = [
	"sourceId",
	"scope",
	"contentSha256",
	"name",
] as const;

/**
 * The scopes a document identity may carry.
 *
 * A scope outside this set is not a known identity, so the document is
 * rejected rather than exported with an unrecognized scope.
 */
const INSTRUCTION_DOCUMENT_SCOPES = new Set([
	"workspace",
	"global",
	"package",
	"unknown",
]);

/**
 * Whether a string is a well-formed digest.
 *
 * The composition and content digests are lowercase hex SHA-256 values. A
 * record carrying anything else is malformed and is rejected, so an invalid
 * digest can never be presented as a valid identity.
 */
export function isSha256HexDigest(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length === 64 &&
		/^[0-9a-f]{64}$/.test(value)
	);
}

/**
 * The outcome of validating ONE persisted instruction-provenance carrier.
 *
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * the canonical validation result. A carrier that is VALID keeps its
 * qualified AG-04 semantics; a carrier that is INVALID degrades to
 * `unavailable` and carries NO composition identity.
 */
export type InstructionProvenanceValidation =
	| {
			readonly valid: true;
			readonly availability: InstructionProvenanceAvailability;
			readonly compositionSha256?: string;
			readonly documents: ReadonlyArray<InstructionDocumentProvenance>;
	  }
	| {
			readonly valid: false;
			readonly availability: "unavailable";
			readonly documents: ReadonlyArray<InstructionDocumentProvenance>;
	  };

/**
 * Validate and project ONE document of a persisted provenance carrier.
 *
 * Returns `undefined` for a malformed document. A malformed document is
 * REJECTED, not silently downgraded: a document with an invalid digest, an
 * unknown scope or a non-string identity cannot be described truthfully.
 */
function projectValidatedInstructionDocument(
	candidate: unknown,
): InstructionDocumentProvenance | undefined {
	if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
		return undefined;
	}
	const record = candidate as Record<string, unknown>;
	const sourceId = record.sourceId;
	const scope = record.scope;
	const contentSha256 = record.contentSha256;
	if (typeof sourceId !== "string" || sourceId.length === 0) {
		return undefined;
	}
	if (typeof scope !== "string" || !INSTRUCTION_DOCUMENT_SCOPES.has(scope)) {
		return undefined;
	}
	if (!isSha256HexDigest(contentSha256)) {
		return undefined;
	}
	const name = record.name;
	if (name !== undefined && typeof name !== "string") {
		return undefined;
	}
	const projected: Record<string, unknown> = {};
	for (const field of INSTRUCTION_DOCUMENT_FIELD_ALLOWLIST) {
		if (field === "name") {
			if (typeof name === "string") {
				projected.name = name;
			}
			continue;
		}
		const value = record[field];
		if (typeof value === "string") {
			projected[field] = value;
		}
	}
	return projected as unknown as InstructionDocumentProvenance;
}

/**
 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
 * the CANONICAL validation of a persisted instruction-provenance carrier.
 *
 * This is the SINGLE implementation of the AG-04 consistency rules. It was
 * extracted from the incumbent capture WRITER's own validator
 * (`captureInstructionProvenance` in
 * `sdk/packages/llms/src/providers/provider-request-capture.ts`) so that the
 * writer and the incident-export reader can no longer drift apart: the
 * reader previously carried an INDEPENDENT, WEAKER reimplementation that
 * accepted a `complete` carrier over an EMPTY inventory and never checked
 * the composition digest against the inventory it claimed to describe.
 *
 * The rules are the AG-04-C1 rules, unchanged:
 *
 *   - the availability must be one of the known values;
 *   - an `unavailable` or `partial` carrier may NOT carry a composition
 *     identity — an identity over an incomplete inventory falsely
 *     attributes a composition;
 *   - a `complete` carrier MUST carry a well-formed composition identity;
 *   - the composition identity MUST be CONSISTENT with the document
 *     inventory: it is recomputed from the projected documents and must
 *     match. A mismatch means the identity does not describe the documents
 *     it claims to describe, and the carrier is REJECTED;
 *   - a `complete` carrier over an EMPTY inventory is REJECTED: there is no
 *     composition to describe;
 *   - an `unavailable` carrier may NOT carry documents; and
 *   - every document is validated, and a malformed document invalidates the
 *     whole carrier.
 *
 * A REJECTED carrier degrades to `unavailable` with NO identity. The
 * validation NEVER reconstructs a provenance from the current filesystem
 * state: it only ever recomputes the digest for VALIDATION, over the
 * documents the carrier itself carries.
 */
export function validateInstructionProvenanceCarrier(
	candidate: unknown,
): InstructionProvenanceValidation {
	if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
		return { valid: false, availability: "unavailable", documents: [] };
	}
	const record = candidate as Record<string, unknown>;
	const availability = record.availability;
	if (
		availability !== "complete" &&
		availability !== "partial" &&
		availability !== "unavailable"
	) {
		return { valid: false, availability: "unavailable", documents: [] };
	}
	const rawDocuments = record.documents;
	if (!Array.isArray(rawDocuments)) {
		return { valid: false, availability: "unavailable", documents: [] };
	}
	const documents: InstructionDocumentProvenance[] = [];
	for (const rawDocument of rawDocuments) {
		const projected = projectValidatedInstructionDocument(rawDocument);
		if (!projected) {
			// A malformed document invalidates the carrier: a composition
			// whose inventory contains an undescribable entry cannot be
			// described truthfully.
			return { valid: false, availability: "unavailable", documents: [] };
		}
		documents.push(projected);
	}
	const compositionSha256 = record.compositionSha256;
	if (availability === "unavailable" || availability === "partial") {
		// An unavailable or partial composition has NO identity. A carrier
		// that carries one is inconsistent and is rejected outright.
		if (compositionSha256 !== undefined) {
			return { valid: false, availability: "unavailable", documents: [] };
		}
		if (availability === "unavailable" && documents.length > 0) {
			return { valid: false, availability: "unavailable", documents: [] };
		}
		return {
			valid: true,
			availability,
			documents: documents.map((document) => ({ ...document })),
		};
	}
	// `complete`: the identity is REQUIRED and must be well formed.
	if (!isSha256HexDigest(compositionSha256)) {
		return { valid: false, availability: "unavailable", documents: [] };
	}
	// PRX-01-C1: a `complete` carrier over an EMPTY inventory describes no
	// composition at all, so it cannot be a complete observation.
	if (documents.length === 0) {
		return { valid: false, availability: "unavailable", documents: [] };
	}
	// The identity must be consistent with the document inventory it claims
	// to describe.
	if (computeCompositionSha256(documents) !== compositionSha256) {
		return { valid: false, availability: "unavailable", documents: [] };
	}
	return {
		valid: true,
		availability,
		compositionSha256,
		documents: documents.map((document) => ({ ...document })),
	};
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
