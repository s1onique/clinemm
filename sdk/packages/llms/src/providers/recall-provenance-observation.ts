/**
 * ACT-CLINEMM-HAA-05-04-01-RECALL-FINAL-REQUEST-PROVENANCE-CONSERVATION-01
 *
 * THE FINAL-REQUEST RECALL-PROVENANCE OBSERVATION.
 *
 * HAA-05-02 attached the typed recall-provenance record to the EXISTING
 * request-metadata bag of the FIRST `beforeModel` contribution. This module
 * observes that record at the OBSERVED FINAL REQUEST (the sanitized
 * provider-request capture boundary, after context preparation and hook
 * composition) and answers HONESTLY:
 *
 *   - is a recall contribution ACTUALLY PRESENT in the observed request
 *     representation (not merely is its metadata retained)?
 *   - does its consumed-content REVISION match the one the record carries?
 *   - what is the EFFECTIVE availability of the consumed-recall claim?
 *
 * WHAT IT IS NOT (each is load-bearing)
 * ------------------------------------
 *   - NOT a claim that metadata presence implies contribution presence. The
 *     record alone NEVER produces a complete claim: the ACTUAL observed
 *     message representation is scanned for the recall envelope.
 *   - NOT a reconstruction from later state or from chronology. The record is
 *     read from the SAME request being observed; the scan reads the SAME
 *     payload that is being captured.
 *   - NOT wire evidence when the serializer cannot expose an equivalent
 *     representation: an uninspectable payload yields `presence: "unknown"`
 *     and the EFFECTIVE availability is never complete.
 *   - NOT an instruction and NOT an authorization input. The source class and
 *     `authorization: "none"` are CONSERVED from the record.
 *   - NO raw recall text, no absolute path, no credential and no unbounded
 *     diagnostic text is exported: only bounded enumerations, identities and
 *     SHA-256 digests.
 *   - NO new correlation identity is minted: the incumbent host-owned
 *     preparation identity and the observation stage are reported unchanged.
 */
import { createHash } from "node:crypto";
import {
	type GatewayStreamRequest,
	MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY,
	MYC_RECALL_AUTHORIZATION,
	MYC_RECALL_PROVENANCE_METADATA_KEY,
	MYC_RECALL_REPRESENTATION_CLASS,
	MYC_RECALL_SOURCE_CLASS,
} from "@cline/shared";

/** The observation stages the sanitized provider-request capture writes. */
export type RecallFinalRequestObservationStage =
	| "ai_sdk_prompt"
	| "wire_request";

/** How the recall contribution was observed in the final request. */
export type RecallFinalRequestPresence =
	/** Exactly ONE matching envelope was found and its revision matches. */
	| "observed"
	/** The request representation was inspectable and contained no match. */
	| "absent"
	/** A matching envelope was found but its consumed-content revision DIFFERS. */
	| "changed"
	/** More than one matching envelope was found; which one was consumed is not established. */
	| "ambiguous"
	/** The request representation could not be inspected at this boundary. */
	| "unknown";

/** The closed availability vocabulary conserved from HAA-05-02. */
export type RecallFinalRequestAvailability =
	| "complete"
	| "partial"
	| "unavailable";

/**
 * The bounded observation of ONE request at ONE observation stage.
 *
 * Every field is a closed enumeration, a host-owned identity or a SHA-256
 * digest. No recall content is present.
 */
export interface RecallFinalRequestProvenanceObservation {
	/** Recalled background data — never an operator instruction document. */
	readonly sourceClass: typeof MYC_RECALL_SOURCE_CLASS;
	/** Recalled data authorizes nothing. */
	readonly authorization: typeof MYC_RECALL_AUTHORIZATION;
	/** The capture stage at which this observation was taken. */
	readonly observationStage: RecallFinalRequestObservationStage;
	/** What was actually observed in the request representation. */
	readonly presence: RecallFinalRequestPresence;
	/** True only when the observed contribution's digest matches the record. */
	readonly revisionVerified: boolean;
	/** Whether the metadata record itself passed the bounded validation. */
	readonly recordValid: boolean;
	/**
	 * The EFFECTIVE availability of the consumed-recall claim:
	 * `complete` ONLY when the record is valid+consistent+complete, the
	 * contribution is `observed`, and its revision is verified. A missing,
	 * changed, ambiguous, unknown or unavailable representation is NEVER
	 * reported as complete.
	 */
	readonly availability: RecallFinalRequestAvailability;
	/** The availability the record itself carried (conserved, never promoted). */
	readonly recordAvailability?: RecallFinalRequestAvailability;
	/** The binding the record itself carried (conserved). */
	readonly binding?: "consistent" | "inconsistent" | "unestablished";
	/** The incumbent host-owned preparation identity, when present. */
	readonly preparationRequestId?: string;
	/** The host-owned recall occurrence identity (from the record). */
	readonly recallId?: string;
	/** The host-owned session identity the occurrence belongs to. */
	readonly sessionId?: string;
	/** The host-owned acquisition timestamp (ms) of the occurrence. */
	readonly occurrenceTs?: number;
	/** The source kind of the acquired recall. */
	readonly sourceKind?: "mcp_tool_result";
	/** The source identity (`<server>:<tool>`). */
	readonly sourceIdentity?: string;
	/** The digest of the consumed recall content (the revision identity). */
	readonly consumedContentSha256?: string;
	/** The host-requested scope as a privacy-preserving digest. */
	readonly requestedScope?: {
		readonly kind: "workspace" | "repo" | "unspecified";
		readonly scopeSha256?: string;
	};
}

interface NormalizedRecallRecord {
	readonly recallId: string;
	readonly sessionId: string;
	readonly occurrenceTs: number;
	readonly sourceKind: "mcp_tool_result";
	readonly sourceIdentity: string;
	readonly consumedContentSha256?: string;
	readonly requestedScope: {
		readonly kind: "workspace" | "repo" | "unspecified";
		readonly scopeSha256?: string;
	};
	readonly availability: RecallFinalRequestAvailability;
	readonly binding: "consistent" | "inconsistent" | "unestablished";
}

/** SHA-256 of a text value (the HAA-05-02 consumed-content digest). */
function sha256Hex(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex");
}

function isSha256Hex(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length === 64 &&
		/^[0-9a-f]{64}$/.test(value)
	);
}

function readNonEmptyString(value: unknown): string | undefined {
	return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Validate and project a candidate recall-provenance record.
 *
 * The metadata bag is an untyped transport channel, so the record is
 * VALIDATED, not trusted. A malformed or internally inconsistent record
 * yields `undefined` and is reported as an INVALID observation — never as a
 * valid, complete one. The consistency rules mirror the HAA-05-02 contract:
 *   - closed source class / authorization / representation class;
 *   - `unavailable` carries NO consumed digest and NO scope digest;
 *   - `partial` carries a consumed digest but NO scope digest;
 *   - `complete` carries BOTH a consumed digest and a known scope digest.
 */
function projectRecallRecord(
	candidate: unknown,
): NormalizedRecallRecord | undefined {
	if (!candidate || typeof candidate !== "object") return undefined;
	const record = candidate as Record<string, unknown>;
	if (record.sourceClass !== MYC_RECALL_SOURCE_CLASS) return undefined;
	if (record.authorization !== MYC_RECALL_AUTHORIZATION) return undefined;
	if (record.representationClass !== MYC_RECALL_REPRESENTATION_CLASS)
		return undefined;
	const recallId = readNonEmptyString(record.recallId);
	const sessionId = readNonEmptyString(record.sessionId);
	if (!recallId || !sessionId) return undefined;
	const occurrenceTs = record.occurrenceTs;
	if (typeof occurrenceTs !== "number" || !Number.isFinite(occurrenceTs))
		return undefined;
	if (record.sourceKind !== "mcp_tool_result") return undefined;
	const sourceIdentity = readNonEmptyString(record.sourceIdentity);
	if (!sourceIdentity) return undefined;
	const availability = record.availability;
	if (
		availability !== "complete" &&
		availability !== "partial" &&
		availability !== "unavailable"
	) {
		return undefined;
	}
	const binding = record.binding;
	if (
		binding !== "consistent" &&
		binding !== "inconsistent" &&
		binding !== "unestablished"
	) {
		return undefined;
	}
	const rawDigest = record.consumedContentSha256;
	if (rawDigest !== undefined && !isSha256Hex(rawDigest)) return undefined;
	const consumedContentSha256 = rawDigest as string | undefined;
	const rawScope = record.requestedScope;
	if (!rawScope || typeof rawScope !== "object") return undefined;
	const scopeRecord = rawScope as Record<string, unknown>;
	const scopeKind = scopeRecord.kind;
	if (
		scopeKind !== "workspace" &&
		scopeKind !== "repo" &&
		scopeKind !== "unspecified"
	) {
		return undefined;
	}
	const rawScopeSha256 = scopeRecord.scopeSha256;
	if (rawScopeSha256 !== undefined && !isSha256Hex(rawScopeSha256))
		return undefined;
	const scopeSha256 = rawScopeSha256 as string | undefined;
	if (scopeKind === "unspecified" && scopeSha256 !== undefined)
		return undefined;
	if (scopeKind !== "unspecified" && scopeSha256 === undefined)
		return undefined;
	if (availability === "unavailable") {
		if (consumedContentSha256 !== undefined || scopeKind !== "unspecified")
			return undefined;
	}
	if (availability === "partial") {
		if (consumedContentSha256 === undefined || scopeKind !== "unspecified")
			return undefined;
	}
	if (availability === "complete") {
		if (consumedContentSha256 === undefined || scopeKind === "unspecified")
			return undefined;
	}
	return {
		recallId,
		sessionId,
		occurrenceTs,
		sourceKind: "mcp_tool_result",
		sourceIdentity,
		...(consumedContentSha256 !== undefined ? { consumedContentSha256 } : {}),
		requestedScope: {
			kind: scopeKind,
			...(scopeSha256 !== undefined ? { scopeSha256 } : {}),
		},
		availability,
		binding,
	};
}

function parseJson(value: string): unknown {
	const trimmed = value.trim();
	if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return undefined;
	try {
		return JSON.parse(trimmed);
	} catch {
		return undefined;
	}
}

/**
 * Extract the SUPPORTED typed message inventory from a capture payload.
 *
 * Only the typed `messages` array is a supported observation representation:
 *   - `ai_sdk_prompt` carries the adapter's message array directly;
 *   - the wire stage carries a serialized body whose `messages` array is the
 *     same typed model-message shape.
 *
 * Alternate arbitrary textual material (`prompt`, `contents`, unrelated object
 * fields) is NOT proof of host-contribution identity, and an unparseable or
 * absent inventory establishes nothing; both yield `undefined` so the
 * observation is `unknown`, never a definitive presence verdict.
 */
function extractSupportedMessages(payload: unknown): unknown[] | undefined {
	if (!payload || typeof payload !== "object") return undefined;
	const record = payload as Record<string, unknown>;
	if ("messages" in record) {
		return Array.isArray(record.messages) ? record.messages : undefined;
	}
	const body = record.body;
	if (typeof body === "string") {
		const parsed = parseJson(body);
		if (parsed && typeof parsed === "object") {
			const bodyRecord = parsed as Record<string, unknown>;
			if ("messages" in bodyRecord) {
				return Array.isArray(bodyRecord.messages)
					? bodyRecord.messages
					: undefined;
			}
		}
	}
	return undefined;
}

const MAX_INSPECTION_LEAVES = 4096;

/**
 * An INDEPENDENT completeness fact about the actual inspected domain.
 *
 *   - `complete`    — every typed text content part was inspected within the
 *                     resource bound (the qualified domain is exhaustive);
 *   - `incomplete`  — the supported representation exceeded the bound, so the
 *                     qualified domain was NOT fully inspected;
 *   - `unsupported` — the representation is not the supported typed shape.
 *
 * `incomplete` and `unsupported` are NOT absence: only a `complete` inspection
 * may produce a definitive absence or a unique/verified contribution claim.
 */
type MessageInspection =
	| { readonly kind: "complete"; readonly leaves: readonly string[] }
	| { readonly kind: "incomplete" }
	| { readonly kind: "unsupported" };

/**
 * Bounded traversal of the SUPPORTED typed message/content representation.
 *
 * Only typed text content (a string `content`, or `{ type: "text", text }`
 * parts) is inspected. Unrelated textual material is never treated as proof of
 * host-contribution identity, and any shape that cannot be authoritatively
 * bounded yields `unsupported`. The resource bound is preserved: exceeding it
 * yields `incomplete` rather than silently dropping the remainder.
 */
function inspectSupportedMessages(
	messages: readonly unknown[],
): MessageInspection {
	const leaves: string[] = [];
	for (const message of messages) {
		if (!message || typeof message !== "object") {
			return { kind: "unsupported" };
		}
		const record = message as Record<string, unknown>;
		if (typeof record.role !== "string") {
			return { kind: "unsupported" };
		}
		const content = record.content;
		if (typeof content === "string") {
			if (leaves.length >= MAX_INSPECTION_LEAVES) {
				return { kind: "incomplete" };
			}
			leaves.push(content);
			continue;
		}
		if (!Array.isArray(content)) {
			return { kind: "unsupported" };
		}
		for (const part of content) {
			if (!part || typeof part !== "object") {
				return { kind: "unsupported" };
			}
			const partRecord = part as Record<string, unknown>;
			if (partRecord.type !== "text" || typeof partRecord.text !== "string") {
				return { kind: "unsupported" };
			}
			if (leaves.length >= MAX_INSPECTION_LEAVES) {
				return { kind: "incomplete" };
			}
			leaves.push(partRecord.text);
		}
	}
	return { kind: "complete", leaves };
}

interface PrimePacketMatch {
	readonly session?: string;
	readonly ts?: string;
	readonly source?: string;
	readonly consumedText: string;
}

const PRIME_PACKET_PATTERN =
	/<prime_packet\b([^>]*)>([\s\S]*?)<\/prime_packet>/g;
const ATTRIBUTE_PATTERN = /([a-zA-Z_][a-zA-Z0-9_-]*)="([^"]*)"/g;

function parseAttributes(raw: string): Record<string, string> {
	const attrs: Record<string, string> = {};
	ATTRIBUTE_PATTERN.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = ATTRIBUTE_PATTERN.exec(raw)) !== null) {
		const name = match[1];
		const value = match[2];
		if (name !== undefined && value !== undefined) attrs[name] = value;
	}
	return attrs;
}

function findPrimePackets(text: string): PrimePacketMatch[] {
	const matches: PrimePacketMatch[] = [];
	PRIME_PACKET_PATTERN.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = PRIME_PACKET_PATTERN.exec(text)) !== null) {
		const rawAttrs = match[1];
		const rawInner = match[2];
		if (rawAttrs === undefined || rawInner === undefined) continue;
		const attrs = parseAttributes(rawAttrs);
		// The host-built envelope is `<prime_packet ...>\n{content}\n</prime_packet>`.
		let inner = rawInner;
		if (inner.startsWith("\n")) inner = inner.slice(1);
		if (inner.endsWith("\n")) inner = inner.slice(0, -1);
		matches.push({
			session: attrs.session,
			ts: attrs.ts,
			source: attrs.source,
			consumedText: inner,
		});
	}
	return matches;
}

function effectiveAvailability(
	record: NormalizedRecallRecord,
	presence: RecallFinalRequestPresence,
	revisionVerified: boolean,
): RecallFinalRequestAvailability {
	if (presence !== "observed") return "unavailable";
	if (record.binding !== "consistent") return "unavailable";
	if (record.availability === "unavailable") return "unavailable";
	if (!revisionVerified) return "unavailable";
	return record.availability === "complete" ? "complete" : "partial";
}

/**
 * Observe the HAA-05-02 recall provenance at ONE observed final request.
 *
 * Returns `undefined` when the request carries NO recall-provenance metadata
 * at all (the feature-OFF path), so the incumbent capture record is conserved
 * byte-for-byte on that path.
 */
export function observeRecallProvenanceAtFinalRequest(input: {
	readonly request: GatewayStreamRequest;
	readonly stage: RecallFinalRequestObservationStage;
	readonly payload: unknown;
}): RecallFinalRequestProvenanceObservation | undefined {
	const metadata =
		input.request.metadata && typeof input.request.metadata === "object"
			? (input.request.metadata as Record<string, unknown>)
			: undefined;
	if (!metadata) return undefined;
	const candidate = metadata[MYC_RECALL_PROVENANCE_METADATA_KEY];
	if (candidate === undefined) return undefined;
	const preparationRequestId = readNonEmptyString(
		metadata[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY],
	);
	const base = {
		sourceClass: MYC_RECALL_SOURCE_CLASS,
		authorization: MYC_RECALL_AUTHORIZATION,
		observationStage: input.stage,
		...(preparationRequestId !== undefined ? { preparationRequestId } : {}),
	} as const;
	const record = projectRecallRecord(candidate);
	if (!record) {
		return {
			...base,
			presence: "unknown",
			revisionVerified: false,
			recordValid: false,
			availability: "unavailable",
		};
	}
	const messages = extractSupportedMessages(input.payload);
	const inspection: MessageInspection =
		messages === undefined
			? { kind: "unsupported" }
			: inspectSupportedMessages(messages);
	let presence: RecallFinalRequestPresence;
	let revisionVerified = false;
	// ONLY a complete inspection of the supported typed representation can
	// produce a definitive absence or a unique/verified contribution claim.
	// An incomplete or unsupported inspection is NOT absence: it is `unknown`
	// and never promotes availability.
	if (inspection.kind !== "complete") {
		presence = "unknown";
	} else {
		const candidates = inspection.leaves
			.flatMap((leaf) => findPrimePackets(leaf))
			.filter(
				(packet) =>
					packet.session === record.sessionId &&
					packet.ts === String(record.occurrenceTs) &&
					(packet.source === undefined || packet.source === "myc"),
			);
		if (candidates.length === 0) {
			presence = "absent";
		} else if (candidates.length > 1) {
			presence = "ambiguous";
		} else {
			const only = candidates[0];
			if (only !== undefined && record.consumedContentSha256 !== undefined) {
				if (sha256Hex(only.consumedText) === record.consumedContentSha256) {
					presence = "observed";
					revisionVerified = true;
				} else {
					presence = "changed";
				}
			} else if (only !== undefined) {
				presence = "observed";
			} else {
				presence = "absent";
			}
		}
	}
	return {
		...base,
		presence,
		revisionVerified,
		recordValid: true,
		availability: effectiveAvailability(record, presence, revisionVerified),
		recordAvailability: record.availability,
		binding: record.binding,
		recallId: record.recallId,
		sessionId: record.sessionId,
		occurrenceTs: record.occurrenceTs,
		sourceKind: record.sourceKind,
		sourceIdentity: record.sourceIdentity,
		...(record.consumedContentSha256 !== undefined
			? { consumedContentSha256: record.consumedContentSha256 }
			: {}),
		requestedScope: record.requestedScope,
	};
}
