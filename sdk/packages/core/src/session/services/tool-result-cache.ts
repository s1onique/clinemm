import { createHash, randomUUID } from "node:crypto";
import type { ImageContent } from "@cline/shared";
import YAML from "yaml";

export const TOOL_RESULT_CACHE_MAX_BYTES = 16 * 1024 * 1024;
export const TOOL_RESULT_CACHE_IDLE_ITERATIONS = 5;
export const TOOL_RESULT_CACHE_MISS =
	"Cache not found. Make a new tool call for the latest result again if needed. DO NOT repeat side-effecting actions to recover output.";

/**
 * ACT-CLINEMM-DHP-03-02.
 *
 * ONE canonical tool-result occurrence retained by the owning session.
 *
 * `content` is the canonical persisted tool-result content (the durable
 * authority written by session persistence) and `recoveryText` is the approved
 * recovery representation of that same content. A recovery reference is derived
 * from the occurrence, so a reference issued in an earlier runtime lifetime
 * resolves from the retained canonical result — no second durable payload copy
 * and no second source of truth.
 */
export interface ToolResultCanonicalOccurrence {
	/** Canonical tool-use identity of the occurrence inside its owning session. */
	readonly toolUseId: string;
	/** Canonical persisted content of the occurrence. */
	readonly content: unknown;
	/** Approved recovery representation of `content`. */
	readonly recoveryText: string;
}

export interface ToolResultCacheOptions {
	/**
	 * Canonical occurrences currently retained by the owning session, in
	 * transcript order. Evaluated lazily: only when the bounded in-memory copy
	 * is not resident, and always scoped to the owning session.
	 */
	readonly canonicalOccurrences?: () => readonly ToolResultCanonicalOccurrence[];
}

/**
 * Occurrence-bound recovery reference identity.
 *
 * The reference denotes exactly ONE canonical tool-result occurrence of ONE
 * owning session: owning session identity, canonical `tool_use_id` and a digest
 * of the canonical result content. Two occurrences with equal payloads and
 * different tool-use ids are distinct references; two occurrences that share a
 * tool-use id AND a payload are ambiguous and resolve as unavailable rather
 * than selecting a convenient one.
 */
export function toolResultReferenceId(
	sessionId: string,
	toolUseId: string,
	content: unknown,
): string {
	const hash = createHash("sha256");
	hash.update(sessionId, "utf8");
	hash.update("\u0000");
	hash.update(toolUseId, "utf8");
	hash.update("\u0000");
	if (typeof content === "string") {
		hash.update("string\u0000");
		hash.update(content, "utf8");
	} else {
		hash.update("json\u0000");
		hash.update(JSON.stringify(content) ?? "undefined", "utf8");
	}
	return hash.digest("hex");
}

interface CachedResult {
	text: string;
	bytes: number;
	lastReadIteration: number;
	/**
	 * ACT-CLINEMM-DHP-03-02-C1: occurrence identity this resident copy was
	 * issued for — the derived reference id over (owning session, canonical
	 * tool-use id, canonical content). A resident copy is only ever the copy
	 * of THAT occurrence; it is never served for a different occurrence.
	 */
	bindingId: string;
}

/** Session-owned volatile text cache. Looking up a URI never extends its lifetime. */
export class ToolResultCache {
	private readonly entries = new Map<string, CachedResult>();
	// References outlive cached content so eviction never rewrites old notices.
	private readonly referencesByToolCall = new Map<
		string,
		{ id: string; uri: string; bindingId: string }
	>();
	private readonly canonicalOccurrences?: () => readonly ToolResultCanonicalOccurrence[];
	private iteration = 0;
	private bytes = 0;

	constructor(
		private readonly sessionId: string,
		private readonly maxBytes = TOOL_RESULT_CACHE_MAX_BYTES,
		options?: ToolResultCacheOptions,
	) {
		this.canonicalOccurrences = options?.canonicalOccurrences;
	}

	/**
	 * ACT-CLINEMM-DHP-03-02: `canonicalContent` is the canonical persisted
	 * content of the occurrence this result will persist as. When supplied, the
	 * issued reference id is DERIVED from the occurrence (owning session,
	 * canonical tool-use id, canonical content digest), so the same reference
	 * is re-derivable after supported re-entry from the retained canonical
	 * result. When omitted (in-memory only callers), the opaque random identity
	 * is preserved.
	 */
	store(
		toolCallId: string,
		text: string,
		canonicalContent?: unknown,
	): string | undefined {
		const bytes = Buffer.byteLength(text);
		const previous = this.referencesByToolCall.get(toolCallId);
		if (previous) this.remove(previous.id);
		this.referencesByToolCall.delete(toolCallId);
		if (bytes > this.maxBytes) return undefined;
		while (this.bytes + bytes > this.maxBytes) {
			const oldest = this.entries.keys().next().value;
			if (oldest === undefined) break;
			this.remove(oldest);
		}
		// ACT-CLINEMM-DHP-03-02: a durable occurrence-bound identity is claimed
		// ONLY when the approved recovery representation reconstructed from the
		// canonical persisted content is byte-identical to the representation
		// issued here. Structured outputs persist as serialized JSON text whose
		// YAML recovery copy is not reconstructible from the canonical text, so
		// they keep the opaque in-memory identity instead of promising a durable
		// reference that would resolve to different bytes.
		const durable =
			canonicalContent !== undefined &&
			prepareToolResultRecovery(canonicalContent).text === text;
		// ACT-CLINEMM-DHP-03-02-C1: the occurrence identity of this result is
		// derived from the canonical persisted content whenever the caller can
		// supply it. The issued reference id is that identity only when the
		// approved recovery copy is reconstructible from it (`durable`);
		// structured outputs keep the opaque identity but still carry the
		// occurrence binding of the canonical result they were produced from.
		const bindingId =
			canonicalContent !== undefined
				? toolResultReferenceId(this.sessionId, toolCallId, canonicalContent)
				: undefined;
		const id = durable ? bindingId! : randomUUID();
		const uri = this.uriForId(id);
		this.entries.set(id, {
			text,
			bytes,
			lastReadIteration: this.iteration,
			bindingId: bindingId ?? id,
		});
		this.referencesByToolCall.set(toolCallId, {
			id,
			uri,
			bindingId: bindingId ?? id,
		});
		this.bytes += bytes;
		return uri;
	}

	uriFor(toolCallId: string): string | undefined {
		return this.referencesByToolCall.get(toolCallId)?.uri;
	}

	/**
	 * ACT-CLINEMM-DHP-03-02: availability of one model-facing tool-result
	 * occurrence. A resident in-lifetime reference is returned unchanged;
	 * otherwise the reference is derived from the occurrence's own canonical
	 * persisted content and is offered only when the owning session retains
	 * exactly ONE canonical occurrence matching that identity. Zero or ambiguous
	 * matches return `undefined` (no notice, honest unavailable).
	 */
	uriForResult(result: {
		tool_use_id: string;
		content?: unknown;
	}): string | undefined {
		// ACT-CLINEMM-DHP-03-02-C1: the projection decision is bound to the FULL
		// occurrence identity (owning session, tool-use id, canonical content)
		// AND to authoritative retention. A resident reference is only the
		// reference of the occurrence it was issued for, and it is offered only
		// while the owning session still retains exactly that occurrence. An
		// in-lifetime copy never promotes an uncommitted or removed occurrence
		// to durable availability.
		if (result.content === undefined) return undefined;
		const bindingId = toolResultReferenceId(
			this.sessionId,
			result.tool_use_id,
			result.content,
		);
		// A cache with no canonical occurrence authority can make no durable
		// availability claim (in-memory-only callers keep the incumbent
		// opaque in-lifetime reference via `uriFor`).
		if (!this.canonicalOccurrences) return undefined;
		if (this.canonicalMatches(bindingId).length !== 1) return undefined;
		const resident = this.referencesByToolCall.get(result.tool_use_id);
		if (resident && resident.bindingId === bindingId) return resident.uri;
		return this.uriForId(bindingId);
	}

	/**
	 * ACT-CLINEMM-DHP-03-02-C1: authoritative-retention check for one occurrence
	 * binding. A cache with no canonical occurrence provider has no durable
	 * authority (in-memory-only callers), so residency alone decides.
	 */
	private isAuthoritativelyRetained(bindingId: string): boolean {
		if (!this.canonicalOccurrences) return true;
		return this.canonicalMatches(bindingId).length === 1;
	}

	private uriForId(id: string): string {
		return `cline://cache/${encodeURIComponent(this.sessionId)}/${id}.result.txt`;
	}

	/** Canonical occurrences whose derived reference identity equals `id`. */
	private canonicalMatches(
		id: string,
	): readonly ToolResultCanonicalOccurrence[] {
		const occurrences = this.canonicalOccurrences?.();
		if (!occurrences || occurrences.length === 0) return [];
		return occurrences.filter(
			(occurrence) =>
				toolResultReferenceId(
					this.sessionId,
					occurrence.toolUseId,
					occurrence.content,
				) === id,
		);
	}

	read(uri: string): string {
		const match = /^cline:\/\/cache\/([^/]+)\/([a-f0-9-]+)\.result\.txt$/.exec(
			uri,
		);
		if (!match || decodeURIComponent(match[1]) !== this.sessionId) {
			throw new Error("Invalid tool result cache URI for this session");
		}
		const entry = this.entries.get(match[2]);
		// ACT-CLINEMM-DHP-03-02-C1: a resident copy is served only while the
		// occurrence it was issued for is still authoritatively retained by the
		// owning session; a stale in-memory copy cannot revive a removed
		// occurrence.
		if (entry && this.isAuthoritativelyRetained(entry.bindingId)) {
			entry.lastReadIteration = this.iteration;
			// Explicit reads refresh LRU order. Model projection calls only uriFor.
			this.entries.delete(match[2]);
			this.entries.set(match[2], entry);
			return entry.text;
		}
		const canonical = this.readCanonical(match[2]);
		if (canonical !== undefined) return canonical;
		throw new Error(TOOL_RESULT_CACHE_MISS);
	}

	/**
	 * ACT-CLINEMM-DHP-03-02: resolve a reference from the retained canonical
	 * result of the OWNING session when the bounded in-memory copy is gone.
	 * Exactly one canonical occurrence must match the reference; zero or an
	 * ambiguous match is an honest unavailable result.
	 */
	private readCanonical(id: string): string | undefined {
		const occurrences = this.canonicalOccurrences?.();
		if (!occurrences || occurrences.length === 0) return undefined;
		const matched = occurrences.filter(
			(occurrence) =>
				toolResultReferenceId(
					this.sessionId,
					occurrence.toolUseId,
					occurrence.content,
				) === id,
		);
		return matched.length === 1 ? matched[0].recoveryText : undefined;
	}

	advanceIteration(): void {
		this.iteration++;
		for (const [id, entry] of this.entries) {
			if (
				this.iteration - entry.lastReadIteration >=
				TOOL_RESULT_CACHE_IDLE_ITERATIONS
			)
				this.remove(id);
		}
	}

	clear(): void {
		this.entries.clear();
		this.referencesByToolCall.clear();
		this.bytes = 0;
	}

	private remove(id: string): void {
		const entry = this.entries.get(id);
		if (!entry) return;
		this.bytes -= entry.bytes;
		this.entries.delete(id);
	}
}

/** Keep native images on the media path for both text representations. */
function splitToolResultMedia(output: unknown): {
	textual: unknown;
	images: ImageContent[];
} {
	const images: ImageContent[] = [];
	function extract(value: unknown): unknown {
		if (value !== null && typeof value === "object") {
			if (
				"type" in value &&
				value.type === "image" &&
				"data" in value &&
				typeof value.data === "string"
			) {
				if ("mediaType" in value && typeof value.mediaType === "string") {
					images.push(value as ImageContent);
					return "[image attached]";
				}
				if ("mimeType" in value && typeof value.mimeType === "string") {
					images.push({
						type: "image",
						data: value.data,
						mediaType: value.mimeType,
					});
					return "[image attached]";
				}
			}
			if (Array.isArray(value)) return value.map(extract);
			return Object.fromEntries(
				Object.entries(value).map(([key, entry]) => [key, extract(entry)]),
			);
		}
		return value;
	}
	return { textual: extract(output), images };
}

/** Size and truncate the persisted representation sent to the model. */
export function prepareToolResultPreview(content: unknown): {
	text: string | undefined;
	images: ImageContent[];
} {
	const { textual, images } = splitToolResultMedia(content);
	return {
		text:
			typeof textual === "string" ? textual : JSON.stringify(textual, null, 2),
		images,
	};
}

/** YAML is only the readable recovery copy, not the truncation threshold. */
export function prepareToolResultRecovery(output: unknown): {
	text: string | undefined;
	images: ImageContent[];
} {
	const { textual, images } = splitToolResultMedia(output);
	return {
		text:
			typeof textual === "string"
				? textual
				: textual === undefined
					? undefined
					: YAML.stringify(textual, { blockQuote: "literal", lineWidth: 0 }),
		images,
	};
}
