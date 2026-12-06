/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 — CORRECTION-01 (W0).
 *
 * REAL-HOST witness for task-owned resource authorization.
 *
 * This constructs the PRODUCTION `LocalRuntimeHost` (source import, not the
 * bundled index) and drives the PRODUCTION `startSession` path. The only test
 * seam is the existing `createAgent` option, which the production class
 * delegates to; the host itself builds the `AgentConfig` under test.
 *
 * What it establishes:
 *   R1  a NEW task receives an envelope (owner-created, not test-created)
 *   R2  the SAME task's runtime recreation receives the SAME envelope object
 *       (consumed authorization is conserved, not replenished)
 *   R3  a different task receives a DIFFERENT envelope
 *   R4  a resumed task whose in-process accounting is gone requires explicit
 *       operator authorization before any inference
 *   R5  DEFAULT OFF: with no operator limits the host passes no envelope
 *
 * ZERO provider requests: the agent is a stub.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentConfig, AgentRuntimeEvent } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setClineDir, setHomeDir } from "@cline/shared/storage";
import { FileSessionService } from "../../session/services/file-session-service";
import { LocalRuntimeHost } from "./local-runtime-host";

function makeStubAgent() {
	const listeners = new Set<(event: AgentRuntimeEvent) => void>();
	const result = {
		agentId: "agent_test",
		runId: "run_test",
		status: "completed" as const,
		iterations: 1,
		outputText: "ok",
		messages: [],
		usage: {
			inputTokens: 0,
			outputTokens: 0,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
	};
	return {
		run: vi.fn(async () => result),
		continue: vi.fn(async () => result),
		abort: vi.fn(),
		subscribe: vi.fn(),
		subscribeEvents: vi.fn(() => () => {}),
		subscribeRuntimeEvents: vi.fn(
			(listener: (event: AgentRuntimeEvent) => void) => {
				listeners.add(listener);
				return () => listeners.delete(listener);
			},
		),
		subscribeRecoveryStateChange: vi.fn(() => () => {}),
		canStartRun: vi.fn(() => true),
		shutdown: vi.fn(async () => {}),
		getMessages: vi.fn(() => []),
		getAgentId: vi.fn(() => "agent_test"),
		getConversationId: vi.fn(() => "conv_test"),
	};
}

describe("W0 (real host) — LocalRuntimeHost owns the task envelope", () => {
	const envSnapshot = { HOME: process.env.HOME, CLINE_DIR: process.env.CLINE_DIR };
	let isolatedHomeDir = "";

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "hce02-owner-"));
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

	function makeHost(captured: AgentConfig[]) {
		const runtimeBuilder = {
			build: vi.fn().mockReturnValue({
				tools: [],
				shutdown: vi.fn().mockResolvedValue(undefined),
			}),
		};
		return new LocalRuntimeHost({
			distinctId: "hce02-owner-test",
			sessionService: new FileSessionService(join(isolatedHomeDir, "sessions")),
			runtimeBuilder: runtimeBuilder as never,
			createAgent: ((config: AgentConfig) => {
				captured.push(config);
				return makeStubAgent() as never;
			}) as never,
		});
	}

	function sessionConfig(
		sessionId: string,
		resourceLimits?: AgentConfig["resourceLimits"],
	): never {
		return {
			sessionId,
			providerId: "mock-provider",
			modelId: "mock-model",
			systemPrompt: "test",
			enableTools: false,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			...(resourceLimits ? { resourceLimits } : {}),
		} as never;
	}

	it("R1/R2/R3: new task independent, same task conserved, other task distinct", async () => {
		const captured: AgentConfig[] = [];
		const host = makeHost(captured);
		const limits = { maxLogicalRequests: 2 };
		try {
			await host.startSession({ config: sessionConfig("task-A", limits) });
			await host.startSession({ config: sessionConfig("task-A", limits) });
			await host.startSession({ config: sessionConfig("task-B", limits) });

			expect(captured).toHaveLength(3);
			const first = captured[0]?.resourceBudget;
			expect(first).toBeDefined();
			// R2: recreation for the SAME task reuses the SAME envelope object.
			expect(captured[1]?.resourceBudget).toBe(first);
			// R3: a different task gets its own envelope.
			expect(captured[2]?.resourceBudget).toBeDefined();
			expect(captured[2]?.resourceBudget).not.toBe(first);
		} finally {
			await host.dispose();
		}
	});

	it("R4/R5: resumed task requires operator authorization; DEFAULT OFF passes none", async () => {
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		const limits = { maxLogicalRequests: 2 };
		await host1.startSession({ config: sessionConfig("task-A", limits) });
		await host1.dispose();

		// A NEW host = restarted process. In-process accounting is gone.
		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await host2.startSession({
				config: sessionConfig("task-A", limits),
				initialMessages: [
					{ role: "user", content: [{ type: "text", text: "resume" }] },
				] as never,
			});
			const restored = capturedRestart[0]?.resourceBudget;
			expect(restored).toBeDefined();
			expect(
				(restored as { requiresOperatorAuthorization?: boolean })
					.requiresOperatorAuthorization,
			).toBe(true);

			// R5: DEFAULT OFF — no operator limits, no envelope at all.
			await host2.startSession({ config: sessionConfig("task-C") });
			expect(capturedRestart[1]?.resourceBudget).toBeUndefined();
		} finally {
			await host2.dispose();
		}
	});

	it("R6 (W3.1): the host-captured envelope conserves the budget across real runtimes", async () => {
		const captured: AgentConfig[] = [];
		const host = makeHost(captured);
		const limits = { maxLogicalRequests: 2 };
		try {
			await host.startSession({ config: sessionConfig("task-A", limits) });
			// Recreate the runtime for the SAME task through the host.
			await host.startSession({ config: sessionConfig("task-A", limits) });
		} finally {
			await host.dispose();
		}
		expect(captured).toHaveLength(2);
		expect(captured[1]?.resourceBudget).toBe(captured[0]?.resourceBudget);

		const { createAgentRuntime } = await import("@cline/agents");
		const { createAgentRuntimeConfig } = await import(
			"../config/agent-runtime-config-builder"
		);
		const buildRuntime = (config: AgentConfig) => {
			const requests: unknown[] = [];
			const model = {
				async stream() {
					requests.push({});
					return (async function* () {
						yield {
							type: "tool-call-delta" as const,
							toolCallId: `c${requests.length}`,
							toolName: "echo",
							inputText: JSON.stringify({ text: "s" }),
						};
						yield { type: "finish" as const, reason: "tool-calls" as const };
					})();
				},
			};
			const runtimeConfig = createAgentRuntimeConfig({
				agentConfig: config,
				sessionId: "task-A",
				agentId: "agent-task-A",
				model: model as never,
				tools: [
					{
						name: "echo",
						description: "Echo",
						inputSchema: { type: "object" },
						async execute() {
							return { echoed: "s" };
						},
					} as never,
				],
			});
			return { runtime: createAgentRuntime(runtimeConfig), requests };
		};

		const first = buildRuntime(captured[0] as AgentConfig);
		const firstResult = await first.runtime.run("go");
		expect(first.requests).toHaveLength(2);
		expect(firstResult.status).toBe("failed");

		// The host-issued envelope for the recreation carries the SAME budget:
		// the real second runtime dispatches NOTHING.
		const second = buildRuntime(captured[1] as AgentConfig);
		const secondResult = await second.runtime.run("continue");
		expect(second.requests).toHaveLength(0);
		expect(secondResult.status).toBe("failed");
	});
});
