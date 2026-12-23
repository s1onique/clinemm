/**
 * ACT-CLINEMM-HAA-05-02-MYC-RECALL-PROVENANCE-AND-AUTHORITY-CONSERVATION-01
 * — the bounded RECALL-PROVENANCE carrier for the session-start `myc prime`
 * recall on the real acquisition -> first-request route.
 *
 * WHAT THIS IS
 * ------------
 * The AG-04 carrier idiom (`@cline/shared` `INSTRUCTION_PROVENANCE_METADATA_KEY`)
 * binds the operator-authored INSTRUCTION composition to an observed model
 * request. This module is the DISTINCT carrier for RECALLED background data:
 * it answers "which recall did this request consume, at which revision, for
 * which host-requested scope" and NOTHING MORE.
 *
 * WHAT IT IS NOT (each is load-bearing)
 * ------------------------------------
 *   - NOT an instruction document and NOT an authorization input. Recalled
 *     text is recalled background DATA. `sourceClass` is a distinct literal
 *     ("recalled_background_data") from the instruction-document provenance
 *     type, and `authorization` is the literal "none": a digest, a label or a
 *     model-facing envelope NEVER grants authority, and the host's own
 *     authorization remains the sole authority.
 *   - NOT a claim about what the model attended to, understood or obeyed.
 *   - NOT a claim about the memory BACKEND: a host-requested scope is not
 *     evidence of backend filtering, of the project membership of any
 *     individual returned memory, or of backend persistence. Those facts are
 *     unknown here and stay unknown.
 *   - NOT reconstructed from later filesystem or session state: the digest is
 *     over the content ACTUALLY CONSUMED by the recall.
 *   - NO absolute operator path, NO credentials and NO raw memory text is
 *     carried. The host-requested scope is bound only as a SHA-256 digest.
 *
 * The transport channel is the EXISTING request-metadata bag (the same
 * channel the AG-04 carrier uses): it is a transport-side correlation channel,
 * not a provider payload field, so carrying the record cannot change what the
 * provider receives.
 */

import { createHash } from "node:crypto"

/**
 * The metadata key carrying the recall provenance from the first-request
 * contribution to the request observation. DISTINCT from the AG-04
 * instruction-composition key: recalled data is never reported as an
 * operator instruction document.
 */
export const MYC_RECALL_PROVENANCE_METADATA_KEY = "__clineMycRecallProvenance" as const

/** The closed source class of recalled background data. */
export const MYC_RECALL_SOURCE_CLASS = "recalled_background_data" as const
export type MycRecallSourceClass = typeof MYC_RECALL_SOURCE_CLASS

/** Recalled background data is never an authorization input. */
export const MYC_RECALL_AUTHORIZATION = "none" as const
export type MycRecallAuthorization = typeof MYC_RECALL_AUTHORIZATION

/**
 * The representation class of the injected recall on the model-facing side.
 *
 * A provider requires a user-role envelope for this contribution, so the
 * host states the classification HONESTLY on the host side and makes the
 * data-only semantics explicit in the envelope itself. This is a
 * classification, not an enforcement mechanism.
 */
export const MYC_RECALL_REPRESENTATION_CLASS = "synthetic_user_message_envelope" as const
export type MycRecallRepresentationClass = typeof MYC_RECALL_REPRESENTATION_CLASS

/**
 * How complete the provenance observation is.
 *
 * - `complete`  — the host-owned occurrence, the host-requested scope, the
 *   source identity and the consumed-content digest are ALL known.
 * - `partial`   — something was observed but at least one of those inputs is
 *   NOT known (for example the host supplied no requested scope).
 * - `unavailable` — nothing usable was observed, or a KNOWN INCONSISTENT
 *   binding was detected. An unavailable record is NEVER promoted to
 *   complete, and never carries a scope digest or a content digest.
 */
export type MycRecallProvenanceAvailability = "complete" | "partial" | "unavailable"

/** Whether the record describes the recall it is bound to. */
export type MycRecallProvenanceBinding = "consistent" | "inconsistent" | "unestablished"

/** Which host-requested scope kind the recall was acquired for. */
export type MycRecallRequestedScopeKind = "workspace" | "repo" | "unspecified"

/**
 * The PRIVACY-PRESERVING identity of the host-requested scope.
 *
 * `kind` is the closed scope vocabulary; `scopeSha256` is a digest over the
 * canonical scope descriptor. The raw path is NEVER carried: a host-requested
 * scope is bound as a digest, so an absolute operator path never reaches a
 * diagnostic or the transport metadata.
 */
export interface MycRecallRequestedScopeIdentity {
	readonly kind: MycRecallRequestedScopeKind
	readonly scopeSha256?: string
}

/** The bounded recall-provenance record. */
export interface MycRecallProvenance {
	/** Recalled background data — never an operator instruction document. */
	readonly sourceClass: MycRecallSourceClass
	/** Recalled data authorizes nothing; the host's authorization is sole. */
	readonly authorization: MycRecallAuthorization
	/** The honest host-side representation class of the contribution. */
	readonly representationClass: MycRecallRepresentationClass
	/** The host-owned recall occurrence identity (session occurrence + ts). */
	readonly recallId: string
	/** The host-owned session identity the occurrence belongs to. */
	readonly sessionId: string
	/** The host-owned acquisition timestamp (ms) of this occurrence. */
	readonly occurrenceTs: number
	/** The source kind of the acquired recall. */
	readonly sourceKind: "mcp_tool_result"
	/** The source identity (`<server>:<tool>`), or "unavailable". */
	readonly sourceIdentity: string
	/** The digest of the content ACTUALLY CONSUMED by the recall. */
	readonly consumedContentSha256?: string
	/** The host-requested scope the recall was acquired for. */
	readonly requestedScope: MycRecallRequestedScopeIdentity
	/** How complete the observation is. */
	readonly availability: MycRecallProvenanceAvailability
	/** Whether this record describes the recall it is bound to. */
	readonly binding: MycRecallProvenanceBinding
}

/** The deterministic SHA-256 of the consumed recall content (UTF-8 bytes). */
export function computeMycRecallContentSha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/**
 * The deterministic, privacy-preserving digest of a host-requested scope.
 *
 * The descriptor is domain-separated so a workspace digest can never collide
 * with a repo digest of the same value, and the raw value is never carried.
 */
export function computeMycRecallScopeSha256(kind: "workspace" | "repo", value: string): string {
	return createHash("sha256").update(`myc-recall-scope:v1:${kind}:${value}`, "utf8").digest("hex")
}

/**
 * Build the requested-scope identity from the HOST-KNOWN inputs.
 *
 * A missing input yields `unspecified` with NO digest: an unknown scope is
 * never invented and never reconstructed from later state.
 */
export function buildMycRecallRequestedScope(input: {
	readonly cwd?: string
	readonly repo?: string
}): MycRecallRequestedScopeIdentity {
	if (typeof input.repo === "string" && input.repo.length > 0) {
		return { kind: "repo", scopeSha256: computeMycRecallScopeSha256("repo", input.repo) }
	}
	if (typeof input.cwd === "string" && input.cwd.length > 0) {
		return { kind: "workspace", scopeSha256: computeMycRecallScopeSha256("workspace", input.cwd) }
	}
	return { kind: "unspecified" }
}

/** The host-owned recall occurrence identity derived from existing identity. */
export function buildMycRecallId(sessionId: string, occurrenceTs: number): string {
	return `myc-recall-${sessionId}-${occurrenceTs}`
}

/** The inputs the ACQUISITION seam supplies (all host-known, none inferred). */
export interface BuildMycRecallProvenanceInput {
	readonly sessionId: string
	readonly occurrenceTs: number
	readonly serverName?: string
	readonly toolName: string
	readonly consumedText?: string
	readonly cwd?: string
	readonly repo?: string
}

/**
 * Build the acquisition-time provenance record.
 *
 * Availability is DERIVED, never assumed:
 *   - no consumed content digest -> `unavailable`;
 *   - digest known but no requested scope -> `partial`;
 *   - both known -> `complete`.
 *
 * A host-requested scope is recorded as a DIGEST only; it says nothing about
 * which memories the backend returned, whether it filtered, or whether it
 * persisted anything.
 */
export function buildMycRecallProvenance(input: BuildMycRecallProvenanceInput): MycRecallProvenance {
	const requestedScope = buildMycRecallRequestedScope({ cwd: input.cwd, repo: input.repo })
	const consumedContentSha256 =
		typeof input.consumedText === "string" && input.consumedText.length > 0
			? computeMycRecallContentSha256(input.consumedText)
			: undefined
	const sourceIdentity =
		typeof input.serverName === "string" && input.serverName.length > 0
			? `${input.serverName}:${input.toolName}`
			: input.toolName
	const scopeKnown = requestedScope.kind !== "unspecified" && requestedScope.scopeSha256 !== undefined
	const availability: MycRecallProvenanceAvailability =
		consumedContentSha256 === undefined ? "unavailable" : scopeKnown ? "complete" : "partial"
	return {
		sourceClass: MYC_RECALL_SOURCE_CLASS,
		authorization: MYC_RECALL_AUTHORIZATION,
		representationClass: MYC_RECALL_REPRESENTATION_CLASS,
		recallId: buildMycRecallId(input.sessionId, input.occurrenceTs),
		sessionId: input.sessionId,
		occurrenceTs: input.occurrenceTs,
		sourceKind: "mcp_tool_result",
		sourceIdentity,
		...(consumedContentSha256 !== undefined ? { consumedContentSha256 } : {}),
		requestedScope,
		availability,
		binding: "unestablished",
	}
}

/** The minimal recorded-recall shape the contribution resolves against. */
export interface MycRecallRecordedLike {
	readonly sessionId: string
	readonly ts: number
	readonly text?: string
	readonly provenance?: MycRecallProvenance
}

/**
 * Degrade a record to `unavailable` with NO scope digest and NO content
 * digest. Used when the binding is KNOWN to be inconsistent: an inconsistent
 * binding must never be described or used as a valid scoped contribution.
 * Nothing is invented to replace the discarded fields.
 */
function degradeToUnavailable(record: MycRecallProvenance, binding: MycRecallProvenanceBinding): MycRecallProvenance {
	return {
		sourceClass: record.sourceClass,
		authorization: record.authorization,
		representationClass: record.representationClass,
		recallId: record.recallId,
		sessionId: record.sessionId,
		occurrenceTs: record.occurrenceTs,
		sourceKind: record.sourceKind,
		sourceIdentity: record.sourceIdentity,
		requestedScope: { kind: "unspecified" },
		availability: "unavailable",
		binding,
	}
}

/**
 * Resolve the provenance of the recall the FIRST contribution CONSUMES.
 *
 * R2: the contribution carries the provenance of the recall it consumes — the
 * record obtained from the SAME recorded result whose text is injected — and
 * not a later lookup. The binding is verified against the consumed content:
 *
 *   - the identity must match (session, occurrence identity, occurrence ts);
 *   - the consumed-content digest must match the text actually injected.
 *
 * A MISSING record produces an honestly `unavailable` record with binding
 * `unestablished` (never a complete one). A KNOWN INCONSISTENT binding
 * degrades to `unavailable` with no scope digest and no content digest.
 */
export function resolveMycRecallContributionProvenance(
	recorded: MycRecallRecordedLike,
	contributionSessionId: string,
): MycRecallProvenance {
	const expectedRecallId = buildMycRecallId(contributionSessionId, recorded.ts)
	const provenance = recorded.provenance
	if (!provenance) {
		return {
			sourceClass: MYC_RECALL_SOURCE_CLASS,
			authorization: MYC_RECALL_AUTHORIZATION,
			representationClass: MYC_RECALL_REPRESENTATION_CLASS,
			recallId: expectedRecallId,
			sessionId: contributionSessionId,
			occurrenceTs: recorded.ts,
			sourceKind: "mcp_tool_result",
			sourceIdentity: "unavailable",
			requestedScope: { kind: "unspecified" },
			availability: "unavailable",
			binding: "unestablished",
		}
	}
	const identityConsistent =
		provenance.recallId === expectedRecallId &&
		provenance.sessionId === contributionSessionId &&
		provenance.occurrenceTs === recorded.ts
	const consumedDigestConsistent =
		typeof recorded.text === "string" &&
		recorded.text.length > 0 &&
		provenance.consumedContentSha256 === computeMycRecallContentSha256(recorded.text)
	if (!identityConsistent || !consumedDigestConsistent) {
		return degradeToUnavailable(
			{
				...provenance,
				recallId: expectedRecallId,
				sessionId: contributionSessionId,
				occurrenceTs: recorded.ts,
			},
			"inconsistent",
		)
	}
	// The record describes the recall it is bound to. The availability is
	// CONSERVED from the acquisition observation — it is never promoted here.
	return { ...provenance, binding: "consistent" }
}
