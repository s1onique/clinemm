/**
 * ACT-CLINEMM-TASK-RESOURCE-BUDGET-DURABILITY-01 (TRBD-01).
 *
 * PROCESS-LOSS witness for task-global entitlement conservation.
 *
 * The question is NOT "is the envelope reused within one process" (HCE-02 /
 * AER-02, already qualified). It is: when the process that owned the
 * expenditure counters is DESTROYED, does reconstructing the SAME task from
 * its persisted state silently mint fresh entitlement?
 *
 * THE PROCESS-LOSS SEAM. The production `LocalRuntimeHost` owns exactly one
 * `TaskResourceBudgetAuthority` PER HOST INSTANCE (`private readonly
 * taskResourceBudgets = new TaskResourceBudgetAuthority()`), and that authority
 * owns the per-task `ResourceAdmissionEnvelope`s in its own `Map`. There is NO
 * module-scope mutable authority on the production path (the only module-scope
 * items of `task-resource-budget-authority.ts` are two pure helpers and one
 * string constant). A second `LocalRuntimeHost` built over the SAME persisted
 * session directory therefore shares NO process-local authority state with the
 * first: the restarted host cannot reach the first host's envelope, its
 * counters, its consumed-evidence set or its blockers, and the first host is
 * disposed. `acquire()` for the same session id must therefore reconstruct from
 * persisted facts ALONE — which is exactly what a real restart does.
 *
 * Everything observed here comes from PRODUCTION code: the real
 * `LocalRuntimeHost.startSession` path (source import, not the bundled index),
 * the real `TaskResourceBudgetAuthority` / `ResourceAdmissionEnvelope` the host
 * issues, the real `createAgentRuntimeConfig` builder and the real
 * `createAgentRuntime` factory. The only test seam is the existing
 * `createAgent` host option, used to capture the config the host itself built.
 *
 * ZERO provider requests: every model is a deterministic local script.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ResourceAdmissionEnvelope } from "@cline/agents";
import type { AgentConfig, AgentRuntimeEvent } from "@cline/shared";
import { setClineDir, setHomeDir } from "@cline/shared/storage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

describe("TRBD-01 — task-global entitlement conservation across process loss", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
	};
	let isolatedHomeDir = "";

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "trbd01-"));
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

	/** A host instance. A NEW instance models a restarted process. */
	function makeHost(captured: AgentConfig[]) {
		const runtimeBuilder = {
			build: vi.fn().mockReturnValue({
				tools: [],
				shutdown: vi.fn().mockResolvedValue(undefined),
			}),
		};
		return new LocalRuntimeHost({
			distinctId: "trbd01-test",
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
		resourceGrantDelegation?: {
			authorizedLogicalRequests: number;
			trancheSize: number;
		},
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
			...(resourceGrantDelegation ? { resourceGrantDelegation } : {}),
		} as never;
	}

	/** Resume an EXISTING task through the production restart path. */
	async function resumeExisting(
		host: LocalRuntimeHost,
		sessionId: string,
		resourceLimits?: AgentConfig["resourceLimits"],
		resourceGrantDelegation?: {
			authorizedLogicalRequests: number;
			trancheSize: number;
		},
	) {
		await host.startSession({
			config: sessionConfig(sessionId, resourceLimits, resourceGrantDelegation),
			initialMessages: [
				{ role: "user", content: [{ type: "text", text: "resume" }] },
			] as never,
		});
	}

	function readManifestMetadata(sessionId: string): Record<string, unknown> {
		const path = join(
			isolatedHomeDir,
			"sessions",
			sessionId,
			`${sessionId}.json`,
		);
		return JSON.parse(readFileSync(path, "utf8")).metadata ?? {};
	}

	/** The host-issued envelope, typed as the production class it is. */
	function envelopeOf(config: AgentConfig | undefined): ResourceAdmissionEnvelope {
		const envelope = config?.resourceBudget;
		expect(envelope).toBeDefined();
		return envelope as unknown as ResourceAdmissionEnvelope;
	}

	it("W1 — expenditure does not survive process loss; reconstruction FAILS CLOSED until explicit operator reauthorization", async () => {
		const sessionId = "task-trbd-exhausted";
		const limits = { maxLogicalRequests: 3, maxPhysicalAttempts: 5 };

		// ── Process 1: budgeted task, entitlement fully consumed. ──────────
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		await host1.startSession({ config: sessionConfig(sessionId, limits) });
		const firstEnvelope = envelopeOf(capturedFirst[0]);

		// Durable authority: the task records that it WAS budgeted — and
		// NOTHING numeric. No allocation, no authorization, no expenditure.
		const persistedMetadata = readManifestMetadata(sessionId);
		expect(persistedMetadata).toMatchObject({
			[TASK_RESOURCE_BUDGETED_METADATA_KEY]: "enabled",
		});
		expect(
			Object.keys(persistedMetadata).filter((key) =>
				/logical|consumed|allocat|authoriz|physical|exhaust/i.test(key),
			),
		).toEqual([]);

		const beforeLoss = await runRealRuntime(
			capturedFirst[0] as AgentConfig,
			sessionId,
		);
		expect(beforeLoss.requests).toHaveLength(3);
		expect(beforeLoss.result.status).toBe("failed");
		expect(firstEnvelope.grantState()).toMatchObject({
			consumed: 3,
			allocated: 3,
			authorized: 3,
		});
		expect(firstEnvelope.snapshot().physicalAttempts).toBe(3);
		await host1.dispose();

		// ── Process 2: the SAME task, reconstructed from persisted state. ──
		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			// The operator RE-DECLARES the same limits after the restart.
			await resumeExisting(host2, sessionId, limits);
			const reconstructed = envelopeOf(capturedRestart[0]);

			// A NEW runtime object: the old in-memory authority is gone, so this
			// is a reconstruction and not a continuation.
			expect(reconstructed).not.toBe(firstEnvelope);

			// Explicit accounting-loss status; NO recovered expenditure.
			expect(reconstructed.requiresOperatorAuthorization).toBe(true);
			expect(reconstructed.snapshot().logicalRequests).toBe(0);
			expect(reconstructed.snapshot().physicalAttempts).toBe(0);
			expect(reconstructed.grantState()).toMatchObject({
				consumed: 0,
				allocated: undefined,
				authorized: undefined,
				trancheSize: undefined,
				consumedEvidenceCount: 0,
			});

			// Admission decisions: fail closed on BOTH dimensions.
			expect(reconstructed.admitLogicalRequest()).toEqual({
				ok: false,
				reason: "RESOURCE_ACCOUNTING_UNAVAILABLE",
			});
			expect(reconstructed.admitPhysicalAttempt()).toEqual({
				ok: false,
				reason: "RESOURCE_ACCOUNTING_UNAVAILABLE",
			});

			// Actual governed execution: NOTHING is dispatched even though the
			// operator re-declared a full allowance, so no fresh entitlement was
			// silently created (outcome C refuted).
			const noReauthorization = await runRealRuntime(
				capturedRestart[0] as AgentConfig,
				sessionId,
				"resume",
			);
			expect(noReauthorization.requests).toHaveLength(0);
			expect(noReauthorization.result.status).toBe("failed");
			expect(reconstructed.snapshot().logicalRequests).toBe(0);
		} finally {
			await host2.dispose();
		}

		// ── Process 3: repeated reconstruction — still fail closed. ────────
		const capturedThird: AgentConfig[] = [];
		const host3 = makeHost(capturedThird);
		try {
			await resumeExisting(host3, sessionId, limits);
			const reconstructedAgain = envelopeOf(capturedThird[0]);
			expect(reconstructedAgain.requiresOperatorAuthorization).toBe(true);
			const repeated = await runRealRuntime(
				capturedThird[0] as AgentConfig,
				sessionId,
				"resume",
			);
			expect(repeated.requests).toHaveLength(0);
			expect(repeated.result.status).toBe("failed");
		} finally {
			await host3.dispose();
		}

		// ── Process 4: EXPLICIT operator reauthorization (acknowledged
		// accounting loss). The production operator path declares
		// `authorizeRestartAccountingLoss: true` alongside the limits. ─────
		const capturedReauthorized: AgentConfig[] = [];
		const host4 = makeHost(capturedReauthorized);
		try {
			await resumeExisting(host4, sessionId, {
				maxLogicalRequests: 3,
				authorizeRestartAccountingLoss: true,
			});
			const reauthorized = envelopeOf(capturedReauthorized[0]);
			expect(reauthorized.requiresOperatorAuthorization).toBe(false);
			// A FRESH explicitly authorized envelope — NOT a reconstruction of
			// the unknown remaining entitlement.
			expect(reauthorized.grantState()).toMatchObject({
				consumed: 0,
				allocated: 3,
				authorized: 3,
			});

			const afterReauthorization = await runRealRuntime(
				capturedReauthorized[0] as AgentConfig,
				sessionId,
				"resume",
			);
			// Exactly the re-declared, FINITE entitlement — never unbounded.
			expect(afterReauthorization.requests).toHaveLength(3);
			expect(afterReauthorization.result.status).toBe("failed");
		} finally {
			await host4.dispose();
		}
	});

	/**
	 * Build the REAL runtime the host's captured config describes and run it.
	 * The returned `requests` length is the provider-facing dispatch count the
	 * envelope actually admitted.
	 */
	async function runRealRuntime(
		config: AgentConfig,
		sessionId: string,
		prompt = "go",
	) {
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
			sessionId,
			agentId: `agent-${sessionId}`,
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
		const result = await createAgentRuntime(runtimeConfig).run(prompt);
		return { requests, result };
	}

	it("W1 — an exhausted task never renews entitlement across repeated restarts", async () => {
		const sessionId = "task-trbd-renewal";
		const limits = { maxLogicalRequests: 1 };

		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		await host1.startSession({ config: sessionConfig(sessionId, limits) });
		const consumed = await runRealRuntime(
			capturedFirst[0] as AgentConfig,
			sessionId,
		);
		expect(consumed.requests).toHaveLength(1);
		expect(consumed.result.status).toBe("failed");
		await host1.dispose();

		// Two independent restarts, each with the limits re-declared. If any of
		// them silently renewed entitlement, the task would dispatch again.
		for (const attempt of [1, 2]) {
			const captured: AgentConfig[] = [];
			const host = makeHost(captured);
			try {
				await resumeExisting(host, sessionId, limits);
				const reconstructed = envelopeOf(captured[0]);
				expect(
					reconstructed.requiresOperatorAuthorization,
					`restart ${attempt} must carry explicit accounting-loss status`,
				).toBe(true);
				const dispatched = await runRealRuntime(
					captured[0] as AgentConfig,
					sessionId,
					"resume",
				);
				expect(
					dispatched.requests,
					`restart ${attempt} must dispatch nothing`,
				).toHaveLength(0);
				expect(dispatched.result.status).toBe("failed");
			} finally {
				await host.dispose();
			}
		}
	});

	it("W2 — a DELEGATED grant cannot manufacture entitlement after accounting loss", async () => {
		const sessionId = "task-trbd-delegated-loss";
		const limits = { maxLogicalRequests: 2 };

		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		await host1.startSession({ config: sessionConfig(sessionId, limits) });
		await runRealRuntime(capturedFirst[0] as AgentConfig, sessionId);
		await host1.dispose();

		// Restart WITH the operator's delegated tranche authority installed
		// through the host's own production delegation path.
		const delegation = { authorizedLogicalRequests: 10, trancheSize: 2 };
		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await resumeExisting(host2, sessionId, limits, delegation);
			const reconstructed = envelopeOf(capturedRestart[0]);
			expect(reconstructed.requiresOperatorAuthorization).toBe(true);
			// The delegation IS installed (the tranche size is known) …
			expect(reconstructed.grantState().trancheSize).toBe(2);

			// … yet it mints NOTHING: a grant can never restore lost
			// authorization, and it cannot raise a missing allocation.
			expect(
				reconstructed.applyDelegatedAdditiveGrant("evidence-after-loss"),
			).toEqual({
				granted: false,
				reason: "RESOURCE_ACCOUNTING_UNAVAILABLE",
			});
			expect(reconstructed.grantState()).toMatchObject({
				consumed: 0,
				allocated: undefined,
			});
			expect(reconstructed.admitLogicalRequest()).toEqual({
				ok: false,
				reason: "RESOURCE_ACCOUNTING_UNAVAILABLE",
			});

			// No delegated path dispatches anything either (outcome E refuted).
			const dispatched = await runRealRuntime(
				capturedRestart[0] as AgentConfig,
				sessionId,
				"resume",
			);
			expect(dispatched.requests).toHaveLength(0);
			expect(dispatched.result.status).toBe("failed");
		} finally {
			await host2.dispose();
		}
	});

	it("W2 — after EXPLICIT reauthorization a delegated grant stays bounded by the absolute ceiling and exhaustion holds", async () => {
		const sessionId = "task-trbd-delegated-reauthorized";
		const limits = { maxLogicalRequests: 2 };

		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		await host1.startSession({ config: sessionConfig(sessionId, limits) });
		await runRealRuntime(capturedFirst[0] as AgentConfig, sessionId);
		await host1.dispose();

		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await resumeExisting(
				host2,
				sessionId,
				{ maxLogicalRequests: 2, authorizeRestartAccountingLoss: true },
				{ authorizedLogicalRequests: 5, trancheSize: 2 },
			);
			const reconstructed = envelopeOf(capturedRestart[0]);
			expect(reconstructed.requiresOperatorAuthorization).toBe(false);
			expect(reconstructed.grantState()).toMatchObject({
				consumed: 0,
				allocated: 2,
				authorized: 5,
				trancheSize: 2,
			});

			// ONE qualifying grant raises the ALLOCATION, clamped by the
			// operator's absolute ceiling.
			expect(
				reconstructed.applyDelegatedAdditiveGrant("evidence-1"),
			).toMatchObject({ granted: true, allocation: 4 });
			// The SAME evidence can never mint a second grant.
			expect(reconstructed.applyDelegatedAdditiveGrant("evidence-1")).toEqual({
				granted: false,
				reason: "EVIDENCE_ALREADY_CONSUMED",
			});
			// A FRESH grant accumulates up to, but never past, the ceiling.
			expect(
				reconstructed.applyDelegatedAdditiveGrant("evidence-2"),
			).toMatchObject({ granted: true, allocation: 5 });
			expect(reconstructed.applyDelegatedAdditiveGrant("evidence-3")).toEqual({
				granted: false,
				reason: "ABSOLUTE_AUTHORIZATION_REACHED",
			});

			// Subsequent exhaustion: exactly the absolute ceiling, no more.
			const dispatched = await runRealRuntime(
				capturedRestart[0] as AgentConfig,
				sessionId,
				"resume",
			);
			expect(dispatched.requests).toHaveLength(5);
			expect(dispatched.result.status).toBe("failed");
			expect(reconstructed.admitLogicalRequest()).toEqual({
				ok: false,
				reason: "LOGICAL_REQUEST_LIMIT_EXHAUSTED",
			});
		} finally {
			await host2.dispose();
		}
	});

	it("W1 — a NEW independent task still initializes legitimately after a restart", async () => {
		const budgetedSession = "task-trbd-budgeted";
		const capturedFirst: AgentConfig[] = [];
		const host1 = makeHost(capturedFirst);
		await host1.startSession({
			config: sessionConfig(budgetedSession, { maxLogicalRequests: 1 }),
		});
		await runRealRuntime(capturedFirst[0] as AgentConfig, budgetedSession);
		await host1.dispose();

		const capturedRestart: AgentConfig[] = [];
		const host2 = makeHost(capturedRestart);
		try {
			await resumeExisting(host2, budgetedSession, {
				maxLogicalRequests: 1,
			});
			// A genuinely NEW task: no persisted accounting, so its envelope is
			// created fresh and is independent of the restored one.
			await host2.startSession({
				config: sessionConfig("task-trbd-fresh", { maxLogicalRequests: 2 }),
			});

			const restored = envelopeOf(capturedRestart[0]);
			const fresh = envelopeOf(capturedRestart[1]);
			expect(restored.requiresOperatorAuthorization).toBe(true);
			expect(fresh.requiresOperatorAuthorization).toBe(false);
			expect(fresh).not.toBe(restored);
			expect(fresh.grantState()).toMatchObject({ allocated: 2, authorized: 2 });

			const dispatched = await runRealRuntime(
				capturedRestart[1] as AgentConfig,
				"task-trbd-fresh",
			);
			expect(dispatched.requests).toHaveLength(2);
			expect(dispatched.result.status).toBe("failed");
		} finally {
			await host2.dispose();
		}
	});
});
