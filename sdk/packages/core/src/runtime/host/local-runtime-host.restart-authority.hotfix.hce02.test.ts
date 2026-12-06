/**
 * HCE-02 — RESTART AUTHORITY HOTFIX.
 *
 * REAL-HOST witness for restart authority of a PREVIOUSLY BUDGETED task.
 *
 * Subject defect: `TaskResourceBudgetAuthority.acquire()` returned `undefined`
 * when limits were absent BEFORE considering restored accounting, so a task
 * that was budgeted before a host restart silently resumed UNBOUNDED when the
 * restarted host no longer carried the operator's resource-limit environment.
 *
 * This drives the PRODUCTION `LocalRuntimeHost` `startSession` path (source
 * import, not the bundled index). The only seam is the existing `createAgent`
 * option; the host itself builds the `AgentConfig` under test. Dispatch counts
 * come from the REAL `AgentRuntime` built from the host-captured config.
 *
 * ZERO provider requests: every model is a deterministic local script.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentConfig, AgentRuntimeEvent } from "@cline/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setClineDir, setHomeDir } from "@cline/shared/storage";
import { FileSessionService } from "../../session/services/file-session-service";
import { LocalRuntimeHost } from "./local-runtime-host";
import { TASK_RESOURCE_BUDGETED_METADATA_KEY } from "./task-resource-budget-authority";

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

describe("HCE-02 restart authority (real host) — a budgeted task never resumes unbounded", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
	};
	let isolatedHomeDir = "";

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "hce02-restart-"));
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

	function makeHost(
		captured: AgentConfig[],
		sessionService: FileSessionService = new FileSessionService(
			join(isolatedHomeDir, "sessions"),
		),
	) {
		const runtimeBuilder = {
			build: vi.fn().mockReturnValue({
				tools: [],
				shutdown: vi.fn().mockResolvedValue(undefined),
			}),
		};
		return new LocalRuntimeHost({
			distinctId: "hce02-restart-test",
			sessionService,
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

	/** Build the REAL runtime the host's captured config describes. */
	async function buildRealRuntime(config: AgentConfig) {
		const { createAgentRuntime } = await import("@cline/agents");
		const { createAgentRuntimeConfig } = await import(
			"../config/agent-runtime-config-builder"
		);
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
			sessionId: config.sessionId ?? "task-restart",
			agentId: `agent-${config.sessionId ?? "task-restart"}`,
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
	}

	function readManifestMetadata(sessionId: string) {
		const path = join(
			isolatedHomeDir,
			"sessions",
			sessionId,
			`${sessionId}.json`,
		);
		return JSON.parse(readFileSync(path, "utf8")).metadata ?? {};
	}


	it("T1 — a previously budgeted task resumed WITHOUT limits dispatches nothing until explicit operator reauthorization", async () => {
		// 1. Start a budgeted task and consume its whole allowance.
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		const limits = { maxLogicalRequests: 2 };
		await host1.startSession({ config: sessionConfig("task-restart", limits) });
		const budgetedConfig = capturedFirst[0] as AgentConfig;
		expect(budgetedConfig.resourceBudget).toBeDefined();

		// Durable authority: the task records that it WAS budgeted.
		expect(readManifestMetadata("task-restart")).toMatchObject({
			[TASK_RESOURCE_BUDGETED_METADATA_KEY]: "enabled",
		});

		const before = await buildRealRuntime(budgetedConfig);
		const beforeResult = await before.runtime.run("go");
		expect(before.requests).toHaveLength(2);
		expect(beforeResult.status).toBe("failed");
		await host1.dispose();

		// 2. Restart the host. The operator's limits are NOT re-declared.
		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await host2.startSession({
				config: sessionConfig("task-restart"),
				initialMessages: [
					{ role: "user", content: [{ type: "text", text: "resume" }] },
				] as never,
			});

			const resumed = capturedRestart[0] as AgentConfig;
			// FAIL CLOSED: absence of limits is not authorization to run free.
			expect(resumed.resourceBudget).toBeDefined();
			expect(
				(resumed.resourceBudget as { requiresOperatorAuthorization?: boolean })
					.requiresOperatorAuthorization,
			).toBe(true);

			const afterRestart = await buildRealRuntime(resumed);
			const afterRestartResult = await afterRestart.runtime.run("resume");
			expect(afterRestart.requests).toHaveLength(0);
			expect(afterRestartResult.status).toBe("failed");

			// 3. EXPLICIT operator reauthorization restores inference, bounded.
			(
				resumed.resourceBudget as unknown as {
					authorizeAfterRestartAccountingLoss: (l: {
						maxLogicalRequests: number;
					}) => void;
				}
			).authorizeAfterRestartAccountingLoss({ maxLogicalRequests: 1 });
			const reauthorized = await buildRealRuntime(resumed);
			await reauthorized.runtime.run("resume");
			expect(reauthorized.requests).toHaveLength(1);
		} finally {
			await host2.dispose();
		}
	});

	it("T2 — DEFAULT OFF is conserved: a genuinely unbudgeted task resumed after restart stays unbounded", async () => {
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		// Seed history so the (unbudgeted) session is durably persisted: this is
		// the realistic control — it MUST reload after restart with no envelope.
		await host1.startSession({
			config: sessionConfig("task-plain"),
			initialMessages: [
				{ role: "user", content: [{ type: "text", text: "hello" }] },
			] as never,
		});
		expect((capturedFirst[0] as AgentConfig).resourceBudget).toBeUndefined();
		expect(readManifestMetadata("task-plain")).not.toHaveProperty(
			TASK_RESOURCE_BUDGETED_METADATA_KEY,
		);
		await host1.dispose();

		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await host2.startSession({
				config: sessionConfig("task-plain"),
				initialMessages: [
					{ role: "user", content: [{ type: "text", text: "resume" }] },
				] as never,
			});
			// No prior containment => no envelope => no new denial.
			expect((capturedRestart[0] as AgentConfig).resourceBudget).toBeUndefined();
		} finally {
			await host2.dispose();
		}
	});

	it("T3 — new-task independence survives the restart path", async () => {
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		const limits = { maxLogicalRequests: 2 };
		await host1.startSession({ config: sessionConfig("task-restart", limits) });
		await host1.dispose();

		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await host2.startSession({
				config: sessionConfig("task-restart"),
				initialMessages: [
					{ role: "user", content: [{ type: "text", text: "resume" }] },
				] as never,
			});
			await host2.startSession({ config: sessionConfig("task-new", limits) });

			const resumed = capturedRestart[0] as AgentConfig;
			const fresh = capturedRestart[1] as AgentConfig;
			expect(resumed.resourceBudget).toBeDefined();
			expect(fresh.resourceBudget).toBeDefined();
			expect(fresh.resourceBudget).not.toBe(resumed.resourceBudget);

			const freshRuntime = await buildRealRuntime(fresh);
			await freshRuntime.runtime.run("go");
			expect(freshRuntime.requests).toHaveLength(2);
		} finally {
			await host2.dispose();
		}
	});

	it("T4 — an unpersistable authorization marker revokes admission: budgeted inference cannot dispatch until the marker is recorded", async () => {
		// Inject ONE marker-persistence failure: the durable marker write goes
		// through `updateSession`; make exactly the metadata write that carries
		// the marker key throw, leaving everything else intact.
		class MarkerWriteFailingSessionService extends FileSessionService {
			override async updateSession(input: {
				sessionId: string;
				prompt?: string | null;
				metadata?: Record<string, unknown> | null;
				title?: string | null;
			}): Promise<{ updated: boolean; metadata?: Record<string, unknown> | null }> {
				if (
					input.metadata &&
					(input.metadata as Record<string, unknown>)[
						TASK_RESOURCE_BUDGETED_METADATA_KEY
					] === "enabled"
				) {
					throw new Error("injected marker persistence failure");
				}
				return super.updateSession(input);
			}
		}

		const captured: AgentConfig[] = [];
		const host = makeHost(
			captured,
			new MarkerWriteFailingSessionService(join(isolatedHomeDir, "sessions")),
		);
		try {
			// A budgeted task starts. The marker write is injected to fail.
			await host.startSession({
				config: sessionConfig("task-marker-fail", { maxLogicalRequests: 2 }),
			});
			const budgeted = captured[0] as AgentConfig;
			expect(budgeted.resourceBudget).toBeDefined();

			// The marker was NOT recorded (the write was injected to fail).
			expect(readManifestMetadata("task-marker-fail")).not.toMatchObject({
				[TASK_RESOURCE_BUDGETED_METADATA_KEY]: "enabled",
			});

			// FAIL CLOSED: admission is revoked, so budgeted inference cannot
			// dispatch even though this process still holds the envelope.
			expect(
				(budgeted.resourceBudget as { requiresOperatorAuthorization?: boolean })
					.requiresOperatorAuthorization,
			).toBe(true);

			const blocked = await buildRealRuntime(budgeted);
			const blockedResult = await blocked.runtime.run("go");
			expect(blocked.requests).toHaveLength(0);
			expect(blockedResult.status).toBe("failed");

			// Explicit operator reauthorization restores bounded inference.
			(
				budgeted.resourceBudget as unknown as {
					authorizeAfterRestartAccountingLoss: (l: {
						maxLogicalRequests: number;
					}) => void;
				}
			).authorizeAfterRestartAccountingLoss({ maxLogicalRequests: 1 });
			const reauthorized = await buildRealRuntime(budgeted);
			await reauthorized.runtime.run("go");
			expect(reauthorized.requests).toHaveLength(1);
		} finally {
			await host.dispose();
		}
	});

	it("T5 — unreadable authorization metadata fails closed, distinct from an authoritative absent marker", async () => {
		// Seed a real, budgeted session on disk: the manifest exists but its
		// metadata cannot be read back by the restarted host (corrupt /
		// transiently unreadable). That is NOT the same as an authoritative
		// absent marker (T2), so it must fail closed rather than run unbounded.
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		await host1.startSession({
			config: sessionConfig("task-unreadable", { maxLogicalRequests: 2 }),
		});
		expect(readManifestMetadata("task-unreadable")).toMatchObject({
			[TASK_RESOURCE_BUDGETED_METADATA_KEY]: "enabled",
		});
		await host1.dispose();

		class UnreadableManifestSessionService extends FileSessionService {
			override readSessionManifest(): undefined {
				// The file exists, but the authorization metadata cannot be read.
				return undefined;
			}
		}

		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(
			capturedRestart,
			new UnreadableManifestSessionService(join(isolatedHomeDir, "sessions")),
		);
		try {
			await host2.startSession({
				config: sessionConfig("task-unreadable"),
				initialMessages: [
					{ role: "user", content: [{ type: "text", text: "resume" }] },
				] as never,
			});
			const resumed = capturedRestart[0] as AgentConfig;
			// Fail closed: unavailable metadata cannot prove "never budgeted".
			expect(resumed.resourceBudget).toBeDefined();
			expect(
				(resumed.resourceBudget as { requiresOperatorAuthorization?: boolean })
					.requiresOperatorAuthorization,
			).toBe(true);

			const blocked = await buildRealRuntime(resumed);
			await blocked.runtime.run("resume");
			expect(blocked.requests).toHaveLength(0);
		} finally {
			await host2.dispose();
		}
	});
});
