import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type * as LlmsProviders from "@cline/llms";
import type { HookEventPayload } from "../../hooks";
import type { CoreSessionEvent } from "../../types/events";
import type {
	RuntimeHostSubscribeOptions,
	SessionAccumulatedUsage,
} from "./runtime-host";

export class RuntimeHostEventBus {
	private readonly listeners = new Set<{
		listener: (event: CoreSessionEvent) => void;
		sessionId?: string;
	}>();

	subscribe(
		listener: (event: CoreSessionEvent) => void,
		options?: RuntimeHostSubscribeOptions,
	): () => void {
		const entry = {
			listener,
			sessionId: options?.sessionId?.trim() || undefined,
		};
		this.listeners.add(entry);
		return () => {
			this.listeners.delete(entry);
		};
	}

	emit(event: CoreSessionEvent): void {
		const sessionId = event.payload.sessionId?.trim();
		for (const entry of this.listeners) {
			if (entry.sessionId && entry.sessionId !== sessionId) {
				continue;
			}
			entry.listener(event);
		}
	}

	get size(): number {
		return this.listeners.size;
	}
}

/**
 * ACT-CLINEMM-DHP-03-05-SESSION-ARTIFACT-VERSIONING-AND-MIGRATION-CONSERVATION-01
 *
 * The persisted session-messages artifact (`<sessionId>.messages.json`) is
 * versioned by its top-level `version` field (see
 * `sdk/packages/core/docs/messages-contract-v1.md`). This decoder is the ONE
 * explicit version-dispatch boundary for that artifact: it classifies the raw
 * committed text BEFORE any interpretation, so a newer/unknown version or a
 * malformed shape is REFUSED instead of being silently read as the current
 * representation.
 *
 * Supported representations (source-established):
 *   - `current-v1`: object with `version: 1` and a `messages` array. Unknown
 *     additional top-level keys are tolerated (additive fields do not bump
 *     the version, per the contract).
 *   - `legacy-bare-array`: a bare JSON array of messages. This is the
 *     pre-versioned shape the incumbent reader and committed tests already
 *     accepted; it is retained as an explicitly classified legacy form.
 *
 * Refused (never interpreted as current):
 *   - `unsupported-version`: object whose `version` is present but not the
 *     supported literal `1` (including numeric newer versions and non-number
 *     encodings).
 *   - `unversioned-object`: object with no `version` field. A missing version
 *     is NOT established compatibility, so it is not treated as success.
 *   - `unknown-shape`: anything else that is neither a supported array nor a
 *     supported versioned object.
 *   - `malformed`: the raw text is not JSON (or is empty).
 *
 * This decoder is READ-ONLY: it performs no publication, migration or write.
 */
export type PersistedMessagesFileDecode =
	| {
			status: "supported";
			representation: "current-v1" | "legacy-bare-array";
			messages: LlmsProviders.MessageWithMetadata[];
	  }
	| {
			status: "refused";
			reason:
				| "malformed"
				| "unsupported-version"
				| "unversioned-object"
				| "unknown-shape";
	  };

export function decodePersistedMessagesFile(
	raw: string,
): PersistedMessagesFileDecode {
	const trimmed = raw.trim();
	if (!trimmed) return { status: "refused", reason: "malformed" };
	let parsed: unknown;
	try {
		parsed = JSON.parse(trimmed) as unknown;
	} catch {
		return { status: "refused", reason: "malformed" };
	}
	if (Array.isArray(parsed)) {
		return {
			status: "supported",
			representation: "legacy-bare-array",
			messages: parsed as LlmsProviders.MessageWithMetadata[],
		};
	}
	if (parsed === null || typeof parsed !== "object") {
		return { status: "refused", reason: "unknown-shape" };
	}
	const record = parsed as { version?: unknown; messages?: unknown };
	if (record.version === undefined) {
		return { status: "refused", reason: "unversioned-object" };
	}
	if (record.version !== 1) {
		return { status: "refused", reason: "unsupported-version" };
	}
	if (!Array.isArray(record.messages)) {
		return { status: "refused", reason: "unknown-shape" };
	}
	return {
		status: "supported",
		representation: "current-v1",
		messages: record.messages as LlmsProviders.MessageWithMetadata[],
	};
}

// Returns the persisted messages verbatim. User messages keep their
// runtime-generated <user_input mode="..."> wrappers and <mode_notice>
// elements: they are the durable record of which mode each message was sent
// in, and session restarts re-seed new sessions through this read path, so
// stripping here would launder that history off disk (and out of the model's
// context) a little more on every restart. Display surfaces are responsible
// for their own formatting via formatDisplayUserInput.
//
// Reading is interpretation ONLY: an unsupported/newer version or a malformed
// artifact is refused (returns []) and is never rewritten here.
export async function readPersistedMessagesFile(
	messagesPath?: string | null,
): Promise<LlmsProviders.MessageWithMetadata[]> {
	const path = messagesPath?.trim();
	if (!path || !existsSync(path)) return [];
	try {
		const raw = await readFile(path, "utf8");
		const decoded = decodePersistedMessagesFile(raw);
		return decoded.status === "supported" ? decoded.messages : [];
	} catch {
		return [];
	}
}

export function cloneAccumulatedUsage(
	usage: SessionAccumulatedUsage | undefined,
): SessionAccumulatedUsage | undefined {
	return usage ? { ...usage } : undefined;
}

type HookAuditBackend = {
	queueSpawnRequest(payload: HookEventPayload): Promise<void>;
	upsertSubagentSessionFromHook(
		payload: HookEventPayload,
	): Promise<string | undefined>;
	appendSubagentHookAudit(
		sessionId: string,
		payload: HookEventPayload,
	): Promise<void>;
	applySubagentStatus(
		sessionId: string,
		payload: HookEventPayload,
	): Promise<void>;
};

export async function replaySubagentHookEvent(
	payload: HookEventPayload,
	backend: HookAuditBackend,
): Promise<void> {
	const shouldTouchSessions =
		payload.hookName === "tool_call" || !!payload.parent_agent_id;
	if (!shouldTouchSessions) {
		return;
	}
	await backend.queueSpawnRequest(payload);
	const subSessionId = await backend.upsertSubagentSessionFromHook(payload);
	if (!subSessionId) {
		return;
	}
	await backend.appendSubagentHookAudit(subSessionId, payload);
	await backend.applySubagentStatus(subSessionId, payload);
}
