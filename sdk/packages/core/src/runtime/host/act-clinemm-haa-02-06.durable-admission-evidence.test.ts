/**
 * ACT-CLINEMM-HAA-02-06 — Durable admission evidence.
 *
 * Bounded, inert, isolated, test-only qualification of ONE question: after
 * reconstruction of session state, can incumbent production persistence
 * distinguish ADMISSION evidence from its ABSENCE for a selected occurrence?
 *
 * Selected production chain (REAL_PRODUCTION_SEAM, SYNTHETIC_REAL inert data):
 *   LocalRuntimeHost.startSession (ordinary writer trigger on a seeded session)
 *     → real FileSessionService writer
 *     → real SessionManifestStore.persistSessionMessages (ordinary writeFileSync)
 *     → real on-disk messages file
 *     → FRESH reader: a separately constructed LocalRuntimeHost over the SAME
 *       isolated storage, host.readSessionMessages → readPersistedMessagesFile
 *
 * The witness uses the incumbent `initialMessages` seed contract (the runtime
 * producer cannot represent a tool_use/tool_result without tool dispatch, which
 * this ACT forbids; see seam-map S1). No tool execution, no shell command, no
 * external effect, no provider, no network. No admission marker is fabricated.
 *
 * Gates (A0–A4):
 *   A0  Storage-backed positive control (WRITER_READER_ROUNDTRIP) — a known
 *       synthetic record traverses the real writer and fresh reader; on-disk
 *       identity and payload verified. Producer handoff NOT executed.
 *   A1  No recorded admission control — an incomplete occurrence has NO
 *       incumbent admission record; classify NO_RECORDED_ADMISSION (never
 *       "admission did not happen").
 *   A2  Admission-without-outcome discriminator — NO incumbent admission fact
 *       exists to seed or read; this gate asserts the exact unavailable boundary
 *       and is STRUCTURAL / NOT_EXECUTED for the discriminator itself.
 *   A3  Recorded outcome conservation — an attributable recorded result retains
 *       identity/payload; never promoted to external-effect or retry authority.
 *   A4  Confounding identity / unavailable evidence control — a different
 *       occurrence cannot establish admission for the selected occurrence, and a
 *       missing/malformed record yields EVIDENCE_UNAVAILABLE_OR_AMBIGUOUS.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type {
	AgentConfig,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
} from "@cline/shared";
import {
	resolveClineDir,
	resolveDocumentsClineDirectoryPath,
	setClineDir,
	setHomeDir,
} from "@cline/shared/storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CoreSessionConfig } from "../../types/config";
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host";
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host";

// The production agent runtime imports `@cline/llms` at module scope (same
// substitution HAA-02-03 uses). Stub ONLY gateway construction; the witness
// never dispatches a model turn (interactive seeded sessions start without a
// turn), so no provider is contacted.
vi.mock("@cline/llms", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@cline/llms")>();
	return {
		...actual,
		createGateway: vi.fn(() => ({
			createAgentModel: vi.fn(),
		})),
	};
});

import { createAgentRuntime } from "@cline/agents";
import { FileSessionService } from "../../session/services/file-session-service";
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator";

// ---------------------------------------------------------------------------
// Inert scripted model (never used for seeded sessions; no network, no tools)
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	async stream(): Promise<AsyncIterable<AgentModelEvent>> {
		// A seeded interactive session starts without a turn; if a turn is ever
		// requested this throws (no fabricated answer, no provider contact).
		throw new Error("No scripted model step available (inert seeded session)");
	}
}

// ---------------------------------------------------------------------------
// Harness — real host + real writer + FRESH real reader over isolated storage
// ---------------------------------------------------------------------------

function normalizeStartInput(
	input: Omit<StartSessionInput, "config" | "localRuntime"> & {
		config: CoreSessionConfig;
	},
): StartSessionInput {
	const split = splitCoreSessionConfig(input.config);
	return { ...input, ...split };
}

function baseConfig(root: string, sessionId: string): CoreSessionConfig {
	return {
		sessionId,
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: root,
		systemPrompt: "You are an inert qualification test agent",
		mode: "act",
		enableTools: false,
		enableSpawnAgent: false,
		enableAgentTeams: false,
	};
}

interface Harness {
	root: string;
	sessionsDir: string;
	service: FileSessionService;
	host: RuntimeHostUnderTest;
	readFromDisk: (sessionId: string) => unknown[];
	createFreshHost: () => RuntimeHostUnderTest;
	dispose: () => Promise<void>;
}

function createHarness(homeDir: string): Harness {
	const root = mkdtempSync(join(homeDir, "haa0206-"));
	const sessionsDir = join(root, "sessions");
	mkdirSync(sessionsDir, { recursive: true });

	const service = new FileSessionService(sessionsDir);

	const host = new RuntimeHostUnderTest({
		distinctId: "haa0206-writer",
		sessionService: service as never,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
		},
		createAgent: ((config: AgentConfig) => {
			return new SessionRuntime(config, {
				createAgentRuntimeImpl: (runtimeConfig) =>
					createAgentRuntime({
						...runtimeConfig,
						model: new ScriptedModel(),
						tools: [],
					} as never),
			});
		}) as never,
	});

	const readFromDisk = (sessionId: string): unknown[] => {
		const index = JSON.parse(
			readFileSync(join(sessionsDir, "sessions.index.json"), "utf8"),
		) as { sessions?: Record<string, { messagesPath?: string }> };
		const path = index.sessions?.[sessionId]?.messagesPath;
		if (!path || !existsSync(path)) return [];
		const parsed = JSON.parse(readFileSync(path, "utf8")) as
			| { messages?: unknown[] }
			| unknown[];
		return Array.isArray(parsed) ? parsed : (parsed.messages ?? []);
	};

	const hosts: RuntimeHostUnderTest[] = [host];
	const createFreshHost = (): RuntimeHostUnderTest => {
		// A separately constructed host over the SAME isolated storage. It shares
		// no in-memory conversation with the writer and must read the on-disk
		// messages file.
		const freshService = new FileSessionService(sessionsDir);
		const fresh = new RuntimeHostUnderTest({
			distinctId: "haa0206-fresh-reader",
			sessionService: freshService as never,
			runtimeBuilder: {
				build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
			},
			createAgent: (() => {
				throw new Error("fresh reader must not construct an agent");
			}) as never,
		});
		hosts.push(fresh);
		return fresh;
	};

	return {
		root,
		sessionsDir,
		service,
		host,
		readFromDisk,
		createFreshHost,
		dispose: async () => {
			for (const h of hosts) {
				await h.dispose().catch(() => undefined);
			}
			rmSync(root, { recursive: true, force: true });
		},
	};
}

type AnyMessage = Record<string, unknown>;

function jsonOf(messages: unknown): string {
	return JSON.stringify(messages);
}

function hasFieldNamed(json: string, names: readonly string[]): boolean {
	// Presence of any admission/execution-disposition key in the PERSISTED bytes.
	for (const name of names) {
		if (json.includes(`"${name}"`)) return true;
	}
	return false;
}

const ADMISSION_CORRELATED_FIELDS = [
	"admission",
	"admitted",
	"admissionState",
	"toolExecutionInvoked",
	"executionDisposition",
	"executionInvoked",
	"admission_authority_invalidated",
] as const;

function seedFor(id: string, name: string): AnyMessage[] {
	// A single assistant tool_use part with a distinguishable occurrence id.
	return [
		{
			role: "assistant",
			content: [
				{
					type: "tool_use",
					id,
					name,
					input: { commands: [`echo inert-${id}`] },
				},
			],
		},
	];
}

function resultPart(toolUseId: string, isError: boolean, text: string): AnyMessage[] {
	return [
		{
			role: "user",
			content: [
				{
					type: "tool_result",
					tool_use_id: toolUseId,
					is_error: isError,
					content: [{ type: "text", text }],
				},
			],
		},
	];
}

// ---------------------------------------------------------------------------
// Witness suite
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HAA-02-06 durable admission evidence", () => {
	// ACT-CLINEMM-HAA-02-04 (fixture isolation) pattern: capture ambient state
	// before any isolation; restore by presence-aware assignment/deletion.
	const envSnapshot = new Map<string, string | undefined>([
		["HOME", process.env.HOME],
		["CLINE_DIR", process.env.CLINE_DIR],
	]);
	const ambientHomeDir = dirname(dirname(resolveDocumentsClineDirectoryPath()));
	const ambientClineDir = resolveClineDir();
	let isolatedHomeDir = "";
	let harness: Harness | undefined;

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "cline-haa0206-home-"));
		process.env.HOME = isolatedHomeDir;
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline");
		setHomeDir(isolatedHomeDir);
		setClineDir(process.env.CLINE_DIR);
	});

	afterEach(async () => {
		await harness?.dispose();
		harness = undefined;
		for (const [key, value] of envSnapshot) {
			if (value === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = value;
			}
		}
		setHomeDir(ambientHomeDir);
		setClineDir(ambientClineDir);
		rmSync(isolatedHomeDir, { recursive: true, force: true });
	});

	async function startSeeded(
		h: Harness,
		sessionId: string,
		seed: AnyMessage[],
	): Promise<void> {
		await h.host.startSession(
			normalizeStartInput({
				config: baseConfig(h.root, sessionId),
				interactive: true,
				initialMessages: seed as unknown as StartSessionInput["initialMessages"],
			}),
		);
	}

	it("A0: a known synthetic record traverses the real writer and fresh reader (WRITER_READER_ROUNDTRIP)", async () => {
		const sessionId = "haa0206-a0";
		harness = createHarness(isolatedHomeDir);
		const occurrenceId = "call-haa0206-a0";

		await startSeeded(harness, sessionId, [
			...seedFor(occurrenceId, "run_commands"),
			...resultPart(occurrenceId, false, "A0-OUTCOME-PAYLOAD"),
		]);

		// On-disk persisted bytes (real writer target).
		const diskJson = jsonOf(harness.readFromDisk(sessionId));
		expect(diskJson).toContain(`"id":"${occurrenceId}"`);
		expect(diskJson).toContain(`"tool_use_id":"${occurrenceId}"`);
		expect(diskJson).toContain("A0-OUTCOME-PAYLOAD");

		// Fresh reader (a separately constructed host over the same storage).
		const fresh = harness.createFreshHost();
		const read = jsonOf(await fresh.readSessionMessages(sessionId));
		expect(read).toContain(`"id":"${occurrenceId}"`);
		expect(read).toContain(`"tool_use_id":"${occurrenceId}"`);
		expect(read).toContain("A0-OUTCOME-PAYLOAD");

		// The persisted record carries NO admission-correlated field.
		expect(hasFieldNamed(diskJson, ADMISSION_CORRELATED_FIELDS)).toBe(false);
		expect(hasFieldNamed(read, ADMISSION_CORRELATED_FIELDS)).toBe(false);
	});

	it("A1: an incomplete occurrence has NO incumbent admission record (NO_RECORDED_ADMISSION)", async () => {
		const sessionId = "haa0206-a1";
		harness = createHarness(isolatedHomeDir);
		const occurrenceId = "call-haa0206-a1";

		// tool_use only, no tool_result — the "admitted, outcome unrecorded"
		// candidate shape AND the "never admitted" shape are IDENTICAL here.
		await startSeeded(harness, sessionId, seedFor(occurrenceId, "run_commands"));

		const diskJson = jsonOf(harness.readFromDisk(sessionId));
		expect(diskJson).toContain(`"id":"${occurrenceId}"`);
		// No outcome record for this occurrence.
		expect(diskJson).not.toContain(`"tool_use_id":"${occurrenceId}"`);
		// And NO admission record of any kind can be read from the persisted bytes.
		expect(hasFieldNamed(diskJson, ADMISSION_CORRELATED_FIELDS)).toBe(false);

		const fresh = harness.createFreshHost();
		const read = jsonOf(await fresh.readSessionMessages(sessionId));
		expect(read).toContain(`"id":"${occurrenceId}"`);
		expect(read).not.toContain(`"tool_use_id":"${occurrenceId}"`);
		expect(hasFieldNamed(read, ADMISSION_CORRELATED_FIELDS)).toBe(false);
	});

	it("A2: no incumbent admission fact exists to distinguish admission-without-outcome (unavailable boundary; STRUCTURAL)", async () => {
		const sessionId = "haa0206-a2";
		harness = createHarness(isolatedHomeDir);
		const occurrenceId = "call-haa0206-a2";

		// The wheel of this ACT: an "admitted, outcome unrecorded" state and a
		// "never admitted" state must be distinguishable if admission evidence is
		// durable. Incumbent persistence has NO admission field, so the only
		// persisted shape for BOTH is a bare tool_use part. We assert the exact
		// unavailable boundary: the writer/reader produce such a record and it
		// contains NO admission-correlated field to read back.
		await startSeeded(harness, sessionId, seedFor(occurrenceId, "run_commands"));

		const diskJson = jsonOf(harness.readFromDisk(sessionId));
		expect(diskJson).toContain(`"id":"${occurrenceId}"`);
		expect(diskJson).not.toContain(`"tool_use_id":"${occurrenceId}"`);
		// The discriminator's required fact is ABSENT: nothing to read.
		expect(hasFieldNamed(diskJson, ADMISSION_CORRELATED_FIELDS)).toBe(false);

		const fresh = harness.createFreshHost();
		const read = jsonOf(await fresh.readSessionMessages(sessionId));
		expect(hasFieldNamed(read, ADMISSION_CORRELATED_FIELDS)).toBe(false);
	});

	it("A3: a recorded outcome retains identity/payload (RECORDED_OUTCOME; no effect/retry authority)", async () => {
		const sessionId = "haa0206-a3";
		harness = createHarness(isolatedHomeDir);
		const occurrenceId = "call-haa0206-a3";

		await startSeeded(harness, sessionId, [
			...seedFor(occurrenceId, "run_commands"),
			...resultPart(occurrenceId, true, "A3-RECORDED-OUTCOME"),
		]);

		const diskJson = jsonOf(harness.readFromDisk(sessionId));
		expect(diskJson).toContain(`"tool_use_id":"${occurrenceId}"`);
		expect(diskJson).toContain(`"is_error":true`);
		expect(diskJson).toContain("A3-RECORDED-OUTCOME");
		// A recorded outcome is NOT an admission record, and is NOT a retry/effect
		// authority: no such field exists in the persisted bytes.
		expect(hasFieldNamed(diskJson, ADMISSION_CORRELATED_FIELDS)).toBe(false);
		expect(hasFieldNamed(diskJson, ["retry", "mayRetry", "externalEffect"])).toBe(
			false,
		);

		const fresh = harness.createFreshHost();
		const read = jsonOf(await fresh.readSessionMessages(sessionId));
		expect(read).toContain(`"tool_use_id":"${occurrenceId}"`);
		expect(read).toContain("A3-RECORDED-OUTCOME");
	});

	it("A4: a different occurrence cannot establish admission for the selected one, and missing evidence is unavailable", async () => {
		const sessionId = "haa0206-a4";
		harness = createHarness(isolatedHomeDir);
		const selected = "call-haa0206-a4-selected";
		const other = "call-haa0206-a4-other";

		// Only `other` has a recorded outcome; `selected` is incomplete.
		await startSeeded(harness, sessionId, [
			...seedFor(selected, "run_commands"),
			...seedFor(other, "run_commands"),
			...resultPart(other, false, "A4-OTHER-OUTCOME"),
		]);

		const diskJson = jsonOf(harness.readFromDisk(sessionId));
		// `other`'s outcome exists, but it is NOT attributable to `selected`.
		expect(diskJson).toContain(`"tool_use_id":"${other}"`);
		expect(diskJson).not.toContain(`"tool_use_id":"${selected}"`);
		// No admission record exists for `selected` (nor for `other`).
		expect(hasFieldNamed(diskJson, ADMISSION_CORRELATED_FIELDS)).toBe(false);

		const fresh = harness.createFreshHost();
		const read = jsonOf(await fresh.readSessionMessages(sessionId));
		expect(read).toContain(`"tool_use_id":"${other}"`);
		expect(read).not.toContain(`"tool_use_id":"${selected}"`);

		// Unavailable evidence: a session that was never persisted reads back empty
		// (EVIDENCE_UNAVAILABLE_OR_AMBIGUOUS), not as a positive admission/outcome.
		const missing = await fresh.readSessionMessages("haa0206-a4-never-persisted");
		expect(missing).toEqual([]);
	});
});




