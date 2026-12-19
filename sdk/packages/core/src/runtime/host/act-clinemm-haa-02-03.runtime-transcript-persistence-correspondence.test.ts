/**
 * ACT-CLINEMM-HAA-02-03 — Runtime-produced transcript persistence correspondence.
 *
 * Bounded, inert, isolated, test-only qualification of the ONE missing upstream
 * edge left open by ACT-CLINEMM-HAA-02-02: a runtime-PRODUCED transcript
 * observation reaching the already-qualified production storage writer through
 * the host's ORDINARY persistence trigger, then reading back through the
 * production storage-backed reader.
 *
 * Real production boundaries exercised (SYNTHETIC_REAL inert data only):
 *   LocalRuntimeHost.startSession
 *     → real SessionRuntime (orchestrator)
 *     → real AgentRuntime            (scripted inert model; NO provider, NO tools)
 *     → orchestrator conversation / host agent.getMessages()
 *     → ordinary host persistence trigger (invoke persistSessionMessages)
 *     → real FileSessionService writer (observed call-through, never replaced)
 *     → real on-disk messages file
 *     → real storage-backed reader host.readSessionMessages
 *
 * Substitutions (explicit, peripheral ONLY): the model transport is a scripted
 * inert AgentModel; the `@cline/llms` gateway CONSTRUCTION is stubbed (same as
 * the incumbent model-behavior chain witness) because the production runtime
 * imports it at module scope. The decisive producer / trigger / writer / reader
 * are all real. No tool execution, no shell command, no external effect.
 *
 * Gates:
 *   P1  One runtime-produced assistant observation → host trigger → real writer
 *       → disk → storage-backed readback, preserving runtime message identity
 *       and payload.
 *   P2  Two distinguishable runtime-produced observations conserve distinct
 *       occurrence identity, payload and per-session association (ordered input
 *       only; no reordering exercised). Plus one PREEXISTING seeded is_error
 *       tool_result observation through the same ordinary trigger, preserving
 *       structured tool_use_id / is_error on disk and readback.
 *   P3  One incomplete seeded tool_use observation is persisted WITHOUT any
 *       invented matching result. (The runtime producer cannot itself represent
 *       an incomplete call/result without tool dispatch, which this ACT forbids;
 *       see the evidence seam-map.)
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

// The production agent runtime imports `@cline/llms` at module scope (and the
// shared barrel evaluates zod at module scope, which this package's unit-test
// vitest config does not pre-bundle). Stub ONLY the gateway CONSTRUCTION; the
// witness supplies its own scripted inert model and drives the REAL runtime.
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
// Scripted inert model (no network, no tools)
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	constructor(
		private readonly steps: Array<
			(request: AgentModelRequest) => Iterable<AgentModelEvent>
		>,
	) {}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift();
		if (!step) {
			throw new Error("No scripted model step available");
		}
		return toAsyncIterable(step(request));
	}
}

async function* toAsyncIterable(
	events: Iterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	for await (const event of events) {
		yield event;
	}
}

/** One plain-text answer, then stop. No tool call, so nothing is dispatched. */
function textStep(text: string): () => Iterable<AgentModelEvent> {
	return () => [
		{ type: "text-delta", text } as unknown as AgentModelEvent,
		{ type: "finish", reason: "stop" } as unknown as AgentModelEvent,
	];
}

// ---------------------------------------------------------------------------
// Message helpers
// ---------------------------------------------------------------------------

type AnyMessage = Record<string, unknown>;

function textOf(message: unknown): string {
	const content = (message as { content?: unknown } | undefined)?.content;
	if (typeof content === "string") return content;
	if (Array.isArray(content)) {
		return content
			.map((block) => {
				const b = block as { type?: unknown; text?: unknown };
				return b?.type === "text" && typeof b.text === "string" ? b.text : "";
			})
			.join("");
	}
	return "";
}

function findAssistant(messages: unknown, text: string): AnyMessage | undefined {
	const list = Array.isArray(messages) ? (messages as AnyMessage[]) : [];
	return list.find(
		(message) => message?.role === "assistant" && textOf(message).includes(text),
	);
}

// ---------------------------------------------------------------------------
// Harness — real host + real orchestrator + real runtime + real writer/reader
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
	service: FileSessionService;
	host: RuntimeHostUnderTest;
	capturedAgents: SessionRuntime[];
	persistInvocations: Array<{ sessionId: string; messages: unknown[] }>;
	readFromDisk: (sessionId: string) => Promise<unknown[]>;
	dispose: () => Promise<void>;
}

function createHarness(modelTexts: string[], homeDir: string): Harness {
	const root = mkdtempSync(join(homeDir, "haa0203-"));
	const sessionsDir = join(root, "sessions");
	mkdirSync(sessionsDir, { recursive: true });

	const service = new FileSessionService(sessionsDir);

	const capturedAgents: SessionRuntime[] = [];
	const persistInvocations: Array<{ sessionId: string; messages: unknown[] }> =
		[];
	const pendingTexts = [...modelTexts];

	// Observe the REAL writer invocation WITHOUT replacing it: the call-through
	// spy records the invocation and then performs the genuine write.
	const persistOrig = service.persistSessionMessages.bind(service);
	vi.spyOn(service, "persistSessionMessages").mockImplementation((async (
		sessionId: string,
		messages: unknown,
		systemPrompt?: string,
	) => {
		persistInvocations.push({
			sessionId,
			messages: messages as unknown[],
		});
		return persistOrig(sessionId, messages as never, systemPrompt);
	}) as never);

	const host = new RuntimeHostUnderTest({
		distinctId: "haa0203-witness",
		sessionService: service as never,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
		},
		createAgent: ((config: AgentConfig) => {
			// One scripted text answer per runtime turn; no tools.
			const text = pendingTexts.shift() ?? "";
			const runtime = new SessionRuntime(config, {
				createAgentRuntimeImpl: (runtimeConfig) =>
					createAgentRuntime({
						...runtimeConfig,
						model: new ScriptedModel([textStep(text)]),
						tools: [],
					} as never),
			});
			capturedAgents.push(runtime);
			return runtime;
		}) as never,
	});

	const readFromDisk = async (sessionId: string): Promise<unknown[]> => {
		const sessions = await service.listSessions();
		const row = sessions.find((s) => s.sessionId === sessionId);
		if (!row?.messagesPath || !existsSync(row.messagesPath)) return [];
		const parsed = JSON.parse(readFileSync(row.messagesPath, "utf8")) as
			| { messages?: unknown[] }
			| unknown[];
		return Array.isArray(parsed) ? parsed : (parsed.messages ?? []);
	};

	return {
		root,
		service,
		host,
		capturedAgents,
		persistInvocations,
		readFromDisk,
		dispose: async () => {
			await host.dispose().catch(() => undefined);
			rmSync(root, { recursive: true, force: true });
		},
	};
}

// ---------------------------------------------------------------------------
// Witness suite
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-HAA-02-03 runtime transcript persistence correspondence", () => {
	// ACT-CLINEMM-HAA-02-04 (fixture isolation): capture the AMBIENT state before
	// any isolation. Environment slots are captured with PRESENCE, because a key
	// that was absent must be restored by DELETION — assigning `undefined` to
	// `process.env.X` stores the literal string "undefined" instead of removing
	// the variable. The SDK's effective storage configuration is captured
	// through the incumbent path getters, so restoration reproduces the
	// configuration that was actually in force rather than a "~" guess.
	const envSnapshot = new Map<string, string | undefined>([
		["HOME", process.env.HOME],
		["CLINE_DIR", process.env.CLINE_DIR],
	]);
	const ambientHomeDir = dirname(dirname(resolveDocumentsClineDirectoryPath()));
	const ambientClineDir = resolveClineDir();
	let isolatedHomeDir = "";
	let harness: Harness | undefined;

	beforeEach(() => {
		// Isolate all Cline data/hook-log paths from the developer's real ~/.cline.
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "cline-haa0203-home-"));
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
		// Limitation (incumbent API): the storage module keeps module-local
		// "set explicitly" flags that have no reset export, so the EFFECTIVE
		// resolved paths are restored while the internal "explicitly set" state
		// remains set. The resolved values are the ambient ones captured above.
		setHomeDir(ambientHomeDir);
		setClineDir(ambientClineDir);
		rmSync(isolatedHomeDir, { recursive: true, force: true });
	});

	it("P1: a runtime-produced assistant observation reaches the ordinary host trigger, real writer, disk and storage-backed reader", async () => {
		const sessionId = "haa0203-p1";
		const modelText = "P1-RUNTIME-OBSERVED-ALPHA";
		harness = createHarness([modelText], isolatedHomeDir);

		await harness.host.startSession(
			normalizeStartInput({
				config: baseConfig(harness.root, sessionId),
				prompt: "inert synthetic prompt",
				interactive: false,
			}),
		);

		// 1) PRODUCER OUTPUT — the real SessionRuntime orchestrator conversation.
		expect(harness.capturedAgents).toHaveLength(1);
		const producerMessages = harness.capturedAgents[0]!.getMessages();
		const producerAssistant = findAssistant(producerMessages, modelText);
		expect(producerAssistant).toBeDefined();
		const producerId = producerAssistant!.id;
		expect(typeof producerId).toBe("string");
		expect((producerId as string).length).toBeGreaterThan(0);

		// 2) ORDINARY WRITER INVOCATION — observed, real write still performed.
		const writerCallsForSession = harness.persistInvocations.filter(
			(call) => call.sessionId === sessionId,
		);
		expect(writerCallsForSession.length).toBeGreaterThanOrEqual(1);

		// 3) ON-DISK PERSISTED OBSERVATION — real serialized storage bytes.
		const onDisk = await harness.readFromDisk(sessionId);
		const diskAssistant = findAssistant(onDisk, modelText);
		expect(diskAssistant).toBeDefined();
		expect(diskAssistant!.id).toBe(producerId);
		expect(textOf(diskAssistant)).toBe(modelText);

		// 4) STORAGE-BACKED READBACK — the production reader path, not memory.
		const readback = await harness.host.readSessionMessages(sessionId);
		const readAssistant = findAssistant(readback, modelText);
		expect(readAssistant).toBeDefined();
		expect(readAssistant!.id).toBe(producerId);
		expect(textOf(readAssistant)).toBe(modelText);
	});

	it("P2: two distinguishable runtime-produced observations conserve distinct identity, payload and session association", async () => {
		const alphaText = "P2-RUNTIME-OBSERVED-ALPHA";
		const betaText = "P2-RUNTIME-OBSERVED-BETA";
		harness = createHarness([alphaText, betaText], isolatedHomeDir);

		const alphaSession = "haa0203-p2-alpha";
		const betaSession = "haa0203-p2-beta";

		await harness.host.startSession(
			normalizeStartInput({
				config: baseConfig(harness.root, alphaSession),
				prompt: "prompt alpha",
				interactive: false,
			}),
		);
		await harness.host.startSession(
			normalizeStartInput({
				config: baseConfig(harness.root, betaSession),
				prompt: "prompt beta",
				interactive: false,
			}),
		);

		expect(harness.capturedAgents).toHaveLength(2);
		const producerAlpha = findAssistant(
			harness.capturedAgents[0]!.getMessages(),
			alphaText,
		);
		const producerBeta = findAssistant(
			harness.capturedAgents[1]!.getMessages(),
			betaText,
		);
		expect(producerAlpha).toBeDefined();
		expect(producerBeta).toBeDefined();
		expect(producerAlpha!.id).not.toBe(producerBeta!.id);

		// Per-session disk association (ordered input only; no reordering exercised).
		const diskAlpha = await harness.readFromDisk(alphaSession);
		const diskBeta = await harness.readFromDisk(betaSession);
		expect(findAssistant(diskAlpha, alphaText)?.id).toBe(producerAlpha!.id);
		expect(findAssistant(diskBeta, betaText)?.id).toBe(producerBeta!.id);
		// No cross-session leakage of the distinguishable payloads.
		expect(JSON.stringify(diskAlpha)).not.toContain(betaText);
		expect(JSON.stringify(diskBeta)).not.toContain(alphaText);

		// Storage-backed readback association.
		const readAlpha = await harness.host.readSessionMessages(alphaSession);
		const readBeta = await harness.host.readSessionMessages(betaSession);
		expect(findAssistant(readAlpha, alphaText)?.id).toBe(producerAlpha!.id);
		expect(findAssistant(readBeta, betaText)?.id).toBe(producerBeta!.id);
	});

	it("P2 (preexisting error observation): a seeded is_error tool_result survives the ordinary trigger and readback in structured form", async () => {
		const sessionId = "haa0203-p2-error";
		harness = createHarness([], isolatedHomeDir);

		const seeded = [
			{
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: "call-haa0203-error",
						name: "run_commands",
						input: { commands: ["echo inert-error-observation"] },
					},
				],
			},
			{
				role: "user",
				content: [
					{
						type: "tool_result",
						tool_use_id: "call-haa0203-error",
						is_error: true,
						content: [{ type: "text", text: "SYNTHETIC-ERROR-OBSERVATION" }],
					},
				],
			},
		] as unknown as StartSessionInput["initialMessages"];

		await harness.host.startSession(
			normalizeStartInput({
				config: baseConfig(harness.root, sessionId),
				interactive: true,
				initialMessages: seeded,
			}),
		);

		const diskJson = JSON.stringify(await harness.readFromDisk(sessionId));
		expect(diskJson).toContain('"id":"call-haa0203-error"');
		expect(diskJson).toContain('"tool_use_id":"call-haa0203-error"');
		expect(diskJson).toContain('"is_error":true');

		const readbackJson = JSON.stringify(
			await harness.host.readSessionMessages(sessionId),
		);
		expect(readbackJson).toContain('"tool_use_id":"call-haa0203-error"');
		expect(readbackJson).toContain('"is_error":true');
	});

	it("P3: an incomplete seeded tool_use observation persists with NO invented matching result", async () => {
		const sessionId = "haa0203-p3-incomplete";
		harness = createHarness([], isolatedHomeDir);

		const seeded = [
			{
				role: "assistant",
				content: [
					{
						type: "tool_use",
						id: "call-haa0203-incomplete",
						name: "run_commands",
						input: { commands: ["echo inert-incomplete-observation"] },
					},
				],
			},
		] as unknown as StartSessionInput["initialMessages"];

		await harness.host.startSession(
			normalizeStartInput({
				config: baseConfig(harness.root, sessionId),
				interactive: true,
				initialMessages: seeded,
			}),
		);

		const diskJson = JSON.stringify(await harness.readFromDisk(sessionId));
		expect(diskJson).toContain('"id":"call-haa0203-incomplete"');
		// No invented attributable result for the unmatched call.
		expect(diskJson).not.toContain('"tool_use_id":"call-haa0203-incomplete"');

		const readbackJson = JSON.stringify(
			await harness.host.readSessionMessages(sessionId),
		);
		expect(readbackJson).toContain('"id":"call-haa0203-incomplete"');
		expect(readbackJson).not.toContain('"tool_use_id":"call-haa0203-incomplete"');
	});
});
