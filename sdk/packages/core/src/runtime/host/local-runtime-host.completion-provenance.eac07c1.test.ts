/**
 * ACT-CLINEMM-EAC-07-C1-CONTINUATION-01 — durable completion-provenance
 * ACKNOWLEDGEMENT contract.
 *
 * Pins the corrections for two entry defects, both in the PRODUCTION host (this
 * drives the real `LocalRuntimeHost`, not a re-implementation):
 *
 *   F02  A failed durable persist used to leave an IN-MEMORY record, and the
 *        next identical observation short-circuited on that in-memory presence
 *        and returned "not recorded" WITHOUT retrying the persist — so a retry
 *        could never repair the durability gap.
 *
 *   F03  The append capability used to be consumed through an OPTIONAL call
 *        (`agent.appendDisplayOnlyMessage?.(...)`) on an unsafe cast. When the
 *        capability was absent the call was a silent no-op and the writer still
 *        reported success after persisting an UNCHANGED transcript — a false
 *        success that acknowledged provenance never written.
 *
 * Zero provider requests: every agent is a deterministic local stub and the
 * persistence boundary is the real `FileSessionService` (spied, not replaced).
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentConfig, AgentRuntimeEvent, MessageWithMetadata } from "@cline/shared";
import { setClineDir, setHomeDir } from "@cline/shared/storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileSessionService } from "../../session/services/file-session-service";
import {
	type CompletionProvenance,
	completionProvenanceKey,
	readCompletionProvenance,
} from "./completion-authority-provenance";
import { LocalRuntimeHost } from "./local-runtime-host";

const SESSION_ID = "task-eac07c1-provenance";

const PROVENANCE: CompletionProvenance = {
	sessionId: SESSION_ID,
	taskId: SESSION_ID,
	completionId: "completion-1",
	episodeEpoch: 1,
	state: "held",
};

/**
 * A stub agent. `withAppendCapability: false` models a runtime that does NOT
 * expose the display-only append capability at all.
 */
function makeStubAgent(withAppendCapability: boolean) {
	const messages: unknown[] = [];
	const agent: Record<string, unknown> = {
		run: vi.fn(),
		continue: vi.fn(),
		abort: vi.fn(),
		subscribe: vi.fn(),
		subscribeEvents: vi.fn(() => () => {}),
		subscribeRuntimeEvents: vi.fn((_listener: (event: AgentRuntimeEvent) => void) => () => {}),
		subscribeRecoveryStateChange: vi.fn(() => () => {}),
		canStartRun: vi.fn(() => true),
		shutdown: vi.fn(async () => {}),
		getMessages: vi.fn(() => messages),
		getAgentId: vi.fn(() => "agent_eac07c1"),
		getConversationId: vi.fn(() => "conv_eac07c1"),
	};
	if (withAppendCapability) {
		agent.appendDisplayOnlyMessage = vi.fn((message: unknown) => {
			messages.push(message);
		});
	}
	return { agent, messages };
}

describe("EAC-07-C1-CONT01 — durable completion provenance is acknowledged truthfully", () => {
	const envSnapshot = { HOME: process.env.HOME, CLINE_DIR: process.env.CLINE_DIR };
	let isolatedHomeDir = "";

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "eac07c1-provenance-"));
		process.env.HOME = isolatedHomeDir;
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline");
		setHomeDir(isolatedHomeDir);
		setClineDir(process.env.CLINE_DIR);
	});

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME;
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR;
		setHomeDir(envSnapshot.HOME ?? "~");
		setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"));
		rmSync(isolatedHomeDir, { recursive: true, force: true });
	});

	async function startHost(withAppendCapability: boolean) {
		const sessionService = new FileSessionService(join(isolatedHomeDir, "sessions"));
		// The acknowledged durable persistence boundary. Controlled here so the
		// acknowledgement algebra — not the storage adapter — is what is under
		// test. (The real serialization roundtrip is qualified separately.)
		const persistSpy = vi
			.spyOn(sessionService, "persistSessionMessages")
			.mockResolvedValue(undefined as never);
		const stub = makeStubAgent(withAppendCapability);
		const runtimeBuilder = {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn().mockResolvedValue(undefined) }),
		};
		const host = new LocalRuntimeHost({
			distinctId: "eac07c1-provenance-test",
			sessionService,
			runtimeBuilder: runtimeBuilder as never,
			createAgent: ((_config: AgentConfig) => stub.agent) as never,
		});
		await host.startSession({
			config: {
				sessionId: SESSION_ID,
				providerId: "mock-provider",
				modelId: "mock-model",
				systemPrompt: "test",
				enableTools: false,
				enableSpawnAgent: false,
				enableAgentTeams: false,
			} as never,
		});
		return { host, sessionService, stub, persistSpy };
	}

	/** Provenance records the host handed to the persistence owner on its last write. */
	function durableProvenanceCount(sessionService: FileSessionService): number {
		const calls =
			(sessionService.persistSessionMessages as unknown as { mock?: { calls: unknown[][] } }).mock
				?.calls ?? [];
		const last = calls.at(-1);
		if (!last) return 0;
		const messages = last[1] as MessageWithMetadata[];
		return messages.filter((m) => readCompletionProvenance(m) !== undefined).length;
	}

	it("T01 — an absent append capability is `unsupported`, never a durable success (F03)", async () => {
		const { host, sessionService, stub } = await startHost(false);
		try {
			const result = await host.recordCompletionProvenance(PROVENANCE);

			// Nothing was materialized and nothing durable carries the identity.
			expect(stub.messages).toHaveLength(0);
			expect(durableProvenanceCount(sessionService)).toBe(0);

			// Truthful classification: the host cannot do this, and says so.
			expect(result).toEqual({
				kind: "unsupported",
				reason: "append_display_only_message_unavailable",
			});
			// And it did not persist an unchanged transcript as a "success".
			expect((sessionService.persistSessionMessages as unknown as { mock: { calls: unknown[] } }).mock.calls)
				.toHaveLength(0);
		} finally {
			await host.dispose();
		}
	});

	it("T02 — a failed persist leaves durability PENDING and the retry reaches persistence (F02)", async () => {
		const { host, sessionService, stub, persistSpy } = await startHost(true);
		try {
			// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (Q04): the durable write is now
			// TWO passes — the session-level modern-history discriminator FIRST,
			// then the per-proposal record. This test is about the RECORD pass, so
			// the discriminator pass succeeds and only the record pass fails.
			persistSpy.mockResolvedValueOnce(undefined as never);
			persistSpy.mockRejectedValueOnce(new Error("simulated durable write failure"));

			const first = await host.recordCompletionProvenance(PROVENANCE);
			expect(persistSpy.mock.calls.length).toBe(2);
			expect(first).toEqual({ kind: "failed", retryable: true, reason: "persistence_failed" });

			// The record IS materialized in memory — that must never be mistaken
			// for durability. (Two messages: the history marker + the record.)
			expect(stub.messages).toHaveLength(2);
			expect(stub.messages.some((message) => readCompletionProvenance(message) !== undefined)).toBe(true);
			// NOTE: the ATTEMPTED payload carries the record, but the write failed.
			// Durability is proven by the ACKNOWLEDGED result, never by the payload
			// handed to the storage layer — which is exactly why the result above is
			// `failed` and stays retryable.

			// Retry the same logical observation.
			const second = await host.recordCompletionProvenance(PROVENANCE);

			// The retry MUST reach the persistence boundary again.
			expect(persistSpy.mock.calls.length).toBe(3);
			// And it now truthfully acknowledges durability.
			expect(second).toEqual({ kind: "persisted" });
			expect(durableProvenanceCount(sessionService)).toBe(1);
			// Reusing the already materialized in-memory record is correct; a
			// duplicate record is not.
			expect(stub.messages).toHaveLength(2);
		} finally {
			await host.dispose();
		}
	});

	it("T03 — a repeated successful recording is `already_persisted`, not a second write", async () => {
		const { host, sessionService, stub, persistSpy } = await startHost(true);
		try {
			const first = await host.recordCompletionProvenance(PROVENANCE);
			expect(first).toEqual({ kind: "persisted" });
			// ACT-CLINEMM-EAC-07-C1-CONTINUATION-03 (Q04): two durable passes on the
			// first observation — the session-level discriminator, then the record.
			expect(persistSpy.mock.calls.length).toBe(2);

			const second = await host.recordCompletionProvenance(PROVENANCE);
			expect(second).toEqual({ kind: "already_persisted" });
			// An idempotent no-op performs no additional durable write.
			expect(persistSpy.mock.calls.length).toBe(2);

			// Exactly one durable record for one logical observation (plus the one
			// session-level discriminator, which is not a per-proposal record).
			expect(stub.messages).toHaveLength(2);
			expect(durableProvenanceCount(sessionService)).toBe(1);
			const durable = stub.messages
				.map((m) => readCompletionProvenance(m))
				.filter((p): p is CompletionProvenance => p !== undefined);
			expect(durable.map(completionProvenanceKey)).toEqual([completionProvenanceKey(PROVENANCE)]);
		} finally {
			await host.dispose();
		}
	});
});
