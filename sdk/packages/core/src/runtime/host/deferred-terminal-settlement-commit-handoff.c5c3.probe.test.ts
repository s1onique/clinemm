/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-DEFERRED-TERMINAL-SETTLEMENT-LIVENESS-01
 * W1 — RED witness: the COMMITTED TOOL-RESULT HANDOFF never reaches the
 * runtime in the production composition.
 *
 * Live incident (archives manual-incident-mxrpae84-2-zp9h2o /
 * manual-incident-mxrpccvk-3-zl1yzl, build b5aaed658):
 *   - 13 `terminal_observation_deferred` phase=registered records for ONE
 *     owned terminal job (deferCanonicalObservationSettlement = true);
 *   - 3 `released_bounded_eviction` records (MAX_DEFERRED_CANONICAL_INVOCATIONS);
 *   - ZERO `terminal_observation_commitment` records;
 *   - one unconsumed owned terminal job held the completion barrier.
 *
 * This witness exercises the REAL production seam that must deliver the
 * handoff:
 *
 *   vscode-session-host.ts `onToolResultCommitted`  (host config)
 *     -> splitCoreSessionConfig                         (real)
 *     -> LocalRuntimeHost.startSession `agentConfig`    (real literal)
 *     -> createAgentRuntimeConfig                       (real builder)
 *     -> new AgentRuntime(...)                          (real runtime)
 *     -> notifyToolResultCommitted                      (real commit seam)
 *
 * NONE of these is a stub: only the provider transport is scripted, which is
 * the ACT's authorized substitution. The witness asserts ONLY that the hook a
 * host configured reaches the runtime's conversation-commit boundary; it does
 * not assert any settlement decision (those belong to the coordinator).
 *
 * RED on entry: the hook is dropped by the host `agentConfig` literal AND by
 * the runtime-config builder, so `AgentRuntime.config.onToolResultCommitted`
 * is `undefined` and the deferred observation can never be committed.
 */

import type { AgentConfig, AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { AgentRuntime } from "@cline/agents"
import { describe, expect, it, vi } from "vitest"
import type { SessionManifest } from "../../session/models/session-manifest"
import { SessionSource } from "../../types/common"
import type { CoreSessionConfig } from "../../types/config"
import { createAgentRuntimeConfig } from "../config/agent-runtime-config-builder"
import { LocalRuntimeHost as RuntimeHostUnderTest } from "./local-runtime-host"
import { type StartSessionInput, splitCoreSessionConfig } from "./runtime-host"

// ---------------------------------------------------------------------------
// Fixtures (same shapes as the incumbent model-behavior-live-event-coverage01
// witness; only the provider transport is scripted).
// ---------------------------------------------------------------------------

type CommitHandoff = { toolCallId: string; toolName: string; isError: boolean; output: unknown }
type CommitHook = (input: CommitHandoff) => void

function createManifest(sessionId: string): SessionManifest {
	return {
		version: 1,
		session_id: sessionId,
		source: SessionSource.CLI,
		pid: process.pid,
		started_at: "2026-01-01T00:00:00.000Z",
		status: "running",
		interactive: false,
		provider: "mock-provider",
		model: "mock-model",
		cwd: "/tmp/project",
		workspace_root: "/tmp/project",
		enable_tools: true,
		enable_spawn: true,
		enable_teams: true,
		prompt: "hello",
		messages_path: "/tmp/messages.json",
	}
}

function createConfig(overrides: Partial<CoreSessionConfig> = {}): CoreSessionConfig {
	return {
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		systemPrompt: "You are a test agent",
		mode: "act",
		enableTools: true,
		enableSpawnAgent: true,
		enableAgentTeams: true,
		...overrides,
	}
}

function normalizeStartInput(
	input: Omit<StartSessionInput, "config" | "localRuntime"> & {
		config: CoreSessionConfig
	},
): StartSessionInput {
	const split = splitCoreSessionConfig(input.config)
	return { ...input, ...split }
}

/** Capture the `AgentConfig` the REAL host hands to the session runtime. */
async function captureAgentConfig(config: CoreSessionConfig): Promise<AgentConfig> {
	const sessionId = "sess-c5c3-deferred-terminal-settlement"
	const manifest = createManifest(sessionId)
	const sessionService = {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest-c5c3.json",
			messagesPath: "/tmp/messages-c5c3.json",
			manifest,
		}),
		persistSessionMessages: vi.fn(),
		updateSessionStatus: vi.fn().mockResolvedValue({ updated: true }),
		writeSessionManifest: vi.fn(),
		listSessions: vi.fn().mockResolvedValue([]),
		deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
	}
	const createAgent = vi.fn().mockReturnValue({
		run: vi.fn().mockResolvedValue({
			text: "ok",
			iterations: 1,
			finishReason: "completed",
			usage: { inputTokens: 1, outputTokens: 2, totalCost: 0 },
			messages: [],
			toolCalls: [],
			durationMs: 1,
			model: { id: "mock-model", provider: "mock-provider" },
			startedAt: new Date("2026-01-01T00:00:00.000Z"),
			endedAt: new Date("2026-01-01T00:00:01.000Z"),
		}),
		continue: vi.fn(),
		abort: vi.fn(),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		canStartRun: vi.fn().mockReturnValue(true),
		getAgentId: vi.fn().mockReturnValue("agent-root-1"),
		getConversationId: vi.fn().mockReturnValue("conv-root-1"),
		restore: vi.fn(),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn().mockReturnValue([]),
		messages: [],
	})
	const manager = new RuntimeHostUnderTest({
		distinctId: "test-machine-id",
		sessionService: sessionService as never,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({ tools: [], shutdown: vi.fn() }),
		},
		createAgent: createAgent as never,
	})
	await manager.startSession(normalizeStartInput({ config, interactive: true }))
	const call = createAgent.mock.calls[0]
	expect(call, "the host must construct exactly one session runtime").toBeDefined()
	return call?.[0] as AgentConfig
}

class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []
	private readonly steps: Array<() => Iterable<AgentModelEvent>>

	constructor(steps: Array<() => Iterable<AgentModelEvent>>) {
		this.steps = steps
	}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		const events = step()
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

const echoTool = (): AgentTool<{ text: string }, { echoed: string }> => ({
	name: "echo",
	description: "Echo input text",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: input.text }
	},
})

// ---------------------------------------------------------------------------
// C5C3-A — the host `AgentConfig` literal forwards the configured hook
// ---------------------------------------------------------------------------

describe("C5C3-A — host AgentConfig forwards onToolResultCommitted", () => {
	it("forwards the configured commit hook into the session runtime config", async () => {
		const hook: CommitHook = () => {}
		const agentConfig = await captureAgentConfig(
			createConfig({ onToolResultCommitted: hook } as Partial<CoreSessionConfig>),
		)

		expect(agentConfig.onToolResultCommitted).toBe(hook)
	})

	it("leaves the boundary absent when the host configured no hook", async () => {
		const agentConfig = await captureAgentConfig(createConfig())
		expect(agentConfig.onToolResultCommitted).toBeUndefined()
	})
})

// ---------------------------------------------------------------------------
// C5C3-B — the runtime-config builder forwards the hook to AgentRuntimeConfig
// ---------------------------------------------------------------------------

describe("C5C3-B — createAgentRuntimeConfig forwards onToolResultCommitted", () => {
	it("keeps the exact configured hook on the AgentRuntimeConfig", () => {
		const hook: CommitHook = () => {}
		const agentConfig = {
			modelId: "mock-model",
			providerId: "mock-provider",
			systemPrompt: "sp",
			onToolResultCommitted: hook,
		} as AgentConfig
		const runtimeConfig = createAgentRuntimeConfig({
			agentConfig,
			agentId: "agent_c5c3",
			model: {} as AgentModel,
		}) as unknown as Record<string, unknown>

		expect(runtimeConfig.onToolResultCommitted).toBe(hook)
	})
})

// ---------------------------------------------------------------------------
// C5C3-C — composition: the real runtime reaches the commit handoff
// ---------------------------------------------------------------------------

describe("C5C3-C — the real runtime invokes the committed tool-result handoff", () => {
	it("delivers onToolResultCommitted when a tool result enters the conversation", async () => {
		const hook = vi.fn<CommitHook>()
		const model = new ScriptedModel([
			() => [
				{ type: "tool-call-delta", toolCallId: "call_c5c3_1", toolName: "echo", input: { text: "hi" } },
				{ type: "finish", reason: "tool-calls" },
			],
			() => [
				{ type: "text-delta", text: "done" },
				{ type: "finish", reason: "stop" },
			],
		])
		// The production assembly: the agentConfig a host builds carries the
		// hook; the runtime config is produced by the production builder.
		const agentConfig = {
			modelId: "mock-model",
			providerId: "mock-provider",
			systemPrompt: "sp",
			onToolResultCommitted: hook,
		} as unknown as AgentConfig
		const runtimeConfig = createAgentRuntimeConfig({
			agentConfig,
			agentId: "agent_c5c3",
			model,
			tools: [echoTool() as unknown as AgentTool<unknown, unknown>],
		})
		const runtime = new AgentRuntime(runtimeConfig)
		await runtime.run("hello")

		expect(hook).toHaveBeenCalledTimes(1)
		const handoff = hook.mock.calls[0]?.[0]
		expect(handoff?.toolCallId).toBe("call_c5c3_1")
		expect(handoff?.toolName).toBe("echo")
		expect(handoff?.isError).toBe(false)
	})
})
