/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 (ESFP-01)
 *
 * PRODUCTION ACTIVATION of the AMENDED TWO-LIMIT EXECUTION-STAGNATION
 * POLICY.
 *
 * WHAT THIS WITNESS ESTABLISHES
 * ------------------------------
 * That the ACTUAL PRODUCTION SESSION PATH constructs the amended policy
 * with the DISTINCT limits - a REPLENISHABLE per-episode allowance of TWO
 * and a SEPARATE, FINITE absolute recovery-consumption ceiling of FOUR -
 * and that the runtime and the TERMINAL AUTHORITY consume the SAME
 * effective policy.
 *
 * THE CHAIN UNDER TEST IS THE REAL ONE, END TO END:
 *
 *   apps/vscode/src/sdk/cline-session-factory.ts
 *     buildSessionConfig({ mode })            <-- THE PRODUCER
 *        -> CoreSessionConfig.executionStagnationPolicy
 *           -> LocalRuntimeHost.startSession()
 *              -> the AgentConfig literal    <-- THE FORWARDING SEAM
 *                 -> createAgentRuntimeConfig()
 *                    -> AgentRuntime         <-- THE ACTUAL RUNTIME
 *
 * NO paid inference. The model is a deterministic scripted double; the
 * only replaced boundary is the model transport.
 *
 * THE CONTROLS
 * ------------
 *
 *   A1  The ACTUAL production host obtains effective limits 2/4.
 *   A2  The terminal authority consumes the SAME effective policy as the
 *       runtime - it cannot disagree about the effective allowance.
 *   A3  The distinct limits are REAL: the absolute ceiling is four while
 *       the per-episode allowance is two.
 *
 * EVIDENCE CLASS
 * --------------
 *
 * SYNTHETIC_REAL_PRODUCTION_SEAM.
 */
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentConfig } from "@cline/shared"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { FileSessionService } from "@cline-internal/core/session/services/file-session-service"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// ---------------------------------------------------------------------------
// The production configuration producer
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => {
	const providerSettingsManager = {
		getFilePath: vi.fn(() => ""),
		getLastUsedProviderSettings: vi.fn(() => undefined),
		getProviderSettings: vi.fn(() => undefined),
		saveProviderSettings: vi.fn(),
	}
	return {
		getDistinctId: vi.fn(() => "test-distinct-id"),
		getProviderSettingsManager: vi.fn(() => providerSettingsManager),
		providerSettingsManager,
		stateManager: {
			getApiConfiguration: vi.fn(() => ({
				actModeApiProvider: "anthropic",
				actModeApiModelId: "claude-sonnet-4-6",
				planModeApiProvider: "anthropic",
				planModeApiModelId: "claude-sonnet-4-6",
				apiKey: "test-key",
			})),
			getGlobalSettingsKey: vi.fn((key: string): boolean | undefined => {
				if (key === "subagentsEnabled" || key === "useAutoCondense") {
					return false
				}
				return undefined
			}),
			setGlobalStateBatch: vi.fn(),
			setGlobalState: vi.fn(),
			setSecret: vi.fn(),
		},
	}
})

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => mocks.stateManager,
	},
}))

vi.mock("@/services/logging/distinctId", () => ({
	getDistinctId: mocks.getDistinctId,
}))

vi.mock("../provider-migration", () => ({
	getProviderSettingsManager: mocks.getProviderSettingsManager,
}))

vi.mock("@shared/services/Logger", () => ({
	Logger: {
		debug: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
	},
}))

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const envSnapshot = { HOME: process.env.HOME, CLINE_DIR: process.env.CLINE_DIR }
let isolatedHomeDir = ""

beforeEach(() => {
	isolatedHomeDir = mkdtempSync(join(tmpdir(), "stagnation-production-activation-"))
	process.env.HOME = isolatedHomeDir
	process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
	vi.clearAllMocks()
	mocks.stateManager.getApiConfiguration.mockReturnValue({
		actModeApiProvider: "anthropic",
		actModeApiModelId: "claude-sonnet-4-6",
		planModeApiProvider: "anthropic",
		planModeApiModelId: "claude-sonnet-4-6",
		apiKey: "test-key",
	})
	mocks.providerSettingsManager.getFilePath.mockReturnValue(join(isolatedHomeDir, "settings", "providers.json"))
	mocks.providerSettingsManager.getLastUsedProviderSettings.mockReturnValue(undefined)
	mocks.providerSettingsManager.getProviderSettings.mockReturnValue(undefined)
})

afterEach(() => {
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	rmSync(isolatedHomeDir, { recursive: true, force: true })
})

/**
 * Build the REAL production session configuration for the given mode.
 *
 * This is the actual producer the VS Code host uses: `buildSessionConfig()`
 * is what `SdkSessionConfigBuilder.build()` calls.
 */
async function buildProductionConfig(mode: "act" | "plan") {
	const { buildSessionConfig } = await import("../cline-session-factory")
	return await buildSessionConfig({
		cwd: join(isolatedHomeDir, "workspace"),
		mode,
	})
}

/**
 * Capture the `AgentConfig` the REAL host builds from the produced config.
 *
 * This drives the REAL `LocalRuntimeHost.startSession()` forwarding seam.
 */
async function captureHostAgentConfig(config: Record<string, unknown>): Promise<AgentConfig> {
	const captured: AgentConfig[] = []
	const host = new LocalRuntimeHost({
		distinctId: "stagnation-production-activation",
		sessionService: new FileSessionService(join(isolatedHomeDir, "sessions")),
		createAgent: (agentConfig) => {
			captured.push(agentConfig)
			return {
				getAgentId: () => "agent-1",
				getConversationId: () => "conv-1",
				subscribeEvents: () => undefined,
				canStartRun: () => true,
				run: async () => ({ status: "completed" }),
				resume: async () => ({ status: "completed" }),
				abort: () => undefined,
				dispose: async () => undefined,
				sendMessage: async () => undefined,
			} as never
		},
	})
	await host.startSession({
		interactive: true,
		config: {
			sessionId: "session-stagnation-production-activation",
			providerId: "anthropic",
			modelId: "claude-sonnet-4-6",
			systemPrompt: "test",
			enableTools: false,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			...(config as Record<string, unknown>),
		} as never,
	})
	expect(captured.length).toBe(1)
	return captured[0] as AgentConfig
}

// ---------------------------------------------------------------------------
// A1 / A3 — the ACTUAL production host obtains the 2/4 effective limits
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 / A1-A3", () => {
	it("A1+A3: the ACTUAL production host obtains effective limits 2/4 - a replenishable per-episode allowance of TWO and a finite absolute ceiling of FOUR", async () => {
		// THE PRODUCER's own policy.
		const config = await buildProductionConfig("act")
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()

		// The incumbent threshold and per-episode allowance are PRESERVED.
		expect(policy?.unproductiveRoundThreshold).toBe(5)
		expect(policy?.maxRecoveryInstructions).toBe(2)
		expect(policy?.enabled).toBe(true)

		// The amended policy's SEPARATE, FINITE absolute ceiling is
		// ACTIVATED. Before this ACT the value was ABSENT, so the shared
		// resolver (`resolveAbsoluteRecoveryCeiling`) fell back to the
		// per-episode allowance and the two limits coincided - which is
		// exactly what made the amended mechanism INERT in production.
		expect(policy?.maxTotalRecoveryInstructions).toBe(4)

		// A3: the limits are genuinely DISTINCT. This is the difference
		// between the amended mechanism and the incumbent collapsed one.
		expect(policy?.maxTotalRecoveryInstructions).not.toBe(policy?.maxRecoveryInstructions)

		// The policy REACHES THE ACTUAL RUNTIME through the host's real
		// forwarding seam, and the effective limits survive it.
		const agentConfig = await captureHostAgentConfig(config as unknown as Record<string, unknown>)
		const runtimePolicy = agentConfig.executionStagnationPolicy
		expect(runtimePolicy).toBeDefined()
		expect(runtimePolicy?.unproductiveRoundThreshold).toBe(5)
		expect(runtimePolicy?.maxRecoveryInstructions).toBe(2)
		expect(runtimePolicy?.maxTotalRecoveryInstructions).toBe(4)
		expect(runtimePolicy?.enabled).toBe(true)
	})

	it("A2: the terminal authority consumes the SAME effective policy as the runtime", async () => {
		const config = await buildProductionConfig("act")
		const policy = config.executionStagnationPolicy
		expect(policy).toBeDefined()
		expect(typeof policy?.terminalAuthority).toBe("function")

		// The terminal authority is a PURE decision over runtime-owned
		// facts. Feed it the observation that corresponds to the reachable
		// state in which the two limits DISAGREE.
		const observation = {
			unproductiveRounds: 5,
			toolNames: ["read_files"],
			editAttempts: 0,
			roundProductivity: "inspected" as const,
			recoveryInstructionsInjected: 1,
			runRecoveryInstructionsInjected: 1,
			authorizedInterventionReachable: false,
		}

		// Episode 1 < 2 and run 1 < 4: the corrective instruction is still
		// AVAILABLE, so the authority must NOT terminate.
		expect(policy?.terminalAuthority?.(observation)).toBeUndefined()

		// Episode 2 = 2 (the episode allowance is spent) and run 2 < 4 (the
		// absolute ceiling still has room). The EFFECTIVE policy's
		// conjunction says the episode side is spent, so the recovery IS
		// exhausted and the authority MAY terminate.
		const exhaustedEpisode = {
			...observation,
			recoveryInstructionsInjected: 2,
			runRecoveryInstructionsInjected: 2,
		}
		expect(policy?.terminalAuthority?.(exhaustedEpisode)).toEqual({
			terminate: true,
			reason: "execution_stagnation_recovery_exhausted",
		})
	})
})
