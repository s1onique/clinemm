/**
 * ACT-CLINEMM-STAGNATION-POLICY-MIGRATION-01-CORRECTION-01 (SPM-01-C1) — W2.
 *
 * THE QUALIFIED CONSTRUCTION SEAM.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * The delivered SPM-01 decided migration eligibility STRUCTURALLY inside the
 * runtime: it probed `grantState()` on whatever budget it had been handed and
 * treated the absence of two tool names as single-agent scope. That made a
 * generic SDK consumer — which supplies its OWN `resourceBudget` and never
 * passes through this host — silently eligible.
 *
 * This witness exercises the ACTUAL production construction boundary that
 * establishes eligibility: `LocalRuntimeHost` resolving the task's ONE
 * envelope through `TaskResourceBudgetAuthority` and publishing the
 * qualified-construction capability onto the `AgentConfig` the runtime is
 * built from.
 *
 * WHAT IS REAL HERE
 * -----------------
 *   LocalRuntimeHost (REAL)              -- local-runtime-host.ts
 *     resolveTaskResourceBudget()        -- the AUTHORITATIVE host resolution
 *     configWithProvider.resourceBudget  -- the host's OWNED envelope
 *     taskGlobalInferenceAuthority       -- the capability under test
 *     agentConfig / createAgent          -- what the runtime actually receives
 *   FileSessionService (REAL)
 *   establishTaskGlobalInferenceAuthority (REAL) -- the single minting point
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 * ONLY the agent construction, by a capture function — the same seam the
 * existing IAC-01-C1 witness uses (`createAgent`). No model, no inference.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentConfig } from "@cline/shared";
import { setClineDir, setHomeDir } from "@cline/shared/storage";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileSessionService } from "../../session/services/file-session-service";
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator";
import { LocalRuntimeHost } from "./local-runtime-host";

describe("SPM-01-C1 W2 — the QUALIFIED CONSTRUCTION provenance", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
	};
	let isolatedHomeDir = "";

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "spm01c1-host-"));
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

	function makeHost(onBuild: (config: AgentConfig) => void): LocalRuntimeHost {
		const runtimeBuilder = {
			build: () => ({ tools: [], shutdown: async () => {} }),
		};
		return new LocalRuntimeHost({
			distinctId: "spm01c1-host-witness",
			sessionService: new FileSessionService(join(isolatedHomeDir, "sessions")),
			runtimeBuilder: runtimeBuilder as never,
			// THE PRODUCTION AGENT OBJECT: the real `SessionRuntime`, exactly as
			// the incumbent IAC-01-C1 witness composes it. Only the underlying
			// `AgentRuntime` construction is substituted, because this witness
			// never dispatches inference — it observes the CONSTRUCTION.
			createAgent: ((config: AgentConfig) => {
				onBuild(config);
				return new SessionRuntime(config, {
					createAgentRuntimeImpl: (() => {
						throw new Error("this witness never dispatches a run");
					}) as never,
				});
			}) as never,
		});
	}

	function sessionConfig(
		sessionId: string,
		options: {
			resourceLimits?: { maxLogicalRequests?: number };
			resourceBudget?: unknown;
			enableSpawnAgent?: boolean;
			enableAgentTeams?: boolean;
		} = {},
	): never {
		return {
			sessionId,
			providerId: "mock-provider",
			modelId: "mock-model",
			systemPrompt: "test",
			enableTools: false,
			enableSpawnAgent: options.enableSpawnAgent === true,
			enableAgentTeams: options.enableAgentTeams === true,
			...(options.resourceLimits
				? { resourceLimits: options.resourceLimits }
				: {}),
			...(options.resourceBudget !== undefined
				? { resourceBudget: options.resourceBudget }
				: {}),
		} as never;
	}

	it("establishes the capability for a FINITE host-owned envelope, bound BY IDENTITY", async () => {
		let captured: AgentConfig | undefined;
		const host = makeHost((config) => {
			captured = config;
		});

		await host.startSession({
			config: sessionConfig("task-qualified", {
				resourceLimits: { maxLogicalRequests: 40 },
			}),
		});

		// The runtime actually received the capability...
		const authority = captured?.taskGlobalInferenceAuthority;
		expect(authority).toBeDefined();
		expect(authority?.provenance).toBe("host-owned-task-envelope");
		// ...and it names the EXACT envelope the host handed over.
		expect(authority?.envelope).toBe(captured?.resourceBudget);
		// The host's own normalized execution is single-agent.
		expect(authority?.singleAgentExecution).toBe(true);
	});

	it("does NOT establish the capability for an UNBUDGETED task (DEFAULT OFF)", async () => {
		let captured: AgentConfig | undefined;
		const host = makeHost((config) => {
			captured = config;
		});

		await host.startSession({ config: sessionConfig("task-unbudgeted") });

		expect(captured?.resourceBudget).toBeUndefined();
		expect(captured?.taskGlobalInferenceAuthority).toBeUndefined();
	});

	it("does NOT establish single-agent scope when child execution is REACHABLE", async () => {
		let captured: AgentConfig | undefined;
		const host = makeHost((config) => {
			captured = config;
		});

		await host.startSession({
			config: sessionConfig("task-delegating", {
				resourceLimits: { maxLogicalRequests: 40 },
				// THE HOST's OWN normalized execution capability.
				enableSpawnAgent: true,
			}),
		});

		const authority = captured?.taskGlobalInferenceAuthority;
		expect(authority).toBeDefined();
		expect(authority?.singleAgentExecution).toBe(false);
	});

	it("overwrites a CALLER-SUPPLIED envelope, so caller state cannot establish eligibility", async () => {
		let captured: AgentConfig | undefined;
		const host = makeHost((config) => {
			captured = config;
		});

		// A caller-supplied, foreign envelope with its OWN counters.
		const foreign = {
			admitLogicalRequest: () => ({ ok: true as const }),
			admitPhysicalAttempt: () => ({ ok: true as const }),
			markProviderQuotaExhausted: () => {},
			exhausted: false,
			snapshot: () => ({
				logicalRequests: 7,
				physicalAttempts: 0,
				providerQuotaExhausted: false,
				denialCount: 0,
			}),
		};

		await host.startSession({
			config: sessionConfig("task-foreign", {
				resourceLimits: { maxLogicalRequests: 40 },
				resourceBudget: foreign,
			}),
		});

		// The host is the task owner: the caller's envelope did NOT survive.
		expect(captured?.resourceBudget).not.toBe(foreign);
		// ...and the capability names the HOST's envelope, not the caller's.
		expect(captured?.taskGlobalInferenceAuthority?.envelope).toBe(
			captured?.resourceBudget,
		);
		expect(captured?.taskGlobalInferenceAuthority?.envelope).not.toBe(foreign);
	});
});
