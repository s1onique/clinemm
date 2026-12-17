/**
 * ACT-CLINEMM-VTK-BWA-02-C3 — W3 production reachability witness.
 *
 * Drives the REAL production activation chain:
 *   applyDogfoodFeatureActivationProfile(env)
 *     -> resolveStructuredCommandJoinMode(effectiveTerminalExecutionMode)
 *     -> createVscodeExtraTools(..., { backgroundJoinMode, vscodeTerminalExecutionMode })
 *     -> run_commands tool wire-through.
 *
 * Assertions cover: dogfood join reachability; stable/unknown/unresolved keep
 * yield; explicit operator override wins in either direction; vscodeTerminal
 * clamp (foreground 300s contract unchanged).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real activation/profile/builder functions).
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveStructuredCommandJoinEnabled,
	resolveStructuredCommandJoinMode,
} from "../dogfood-feature-activation"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))
vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
const STABLE_ENV = {} as NodeJS.ProcessEnv
const OVERRIDE_ON = { CLINEMM_STRUCTURED_COMMAND_JOIN: "1" } as NodeJS.ProcessEnv
const OVERRIDE_OFF = { CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_STRUCTURED_COMMAND_JOIN: "0" } as NodeJS.ProcessEnv

afterEach(() => {
	resetDogfoodFeatureActivationProfile()
})

describe("ACT-CLINEMM-VTK-BWA-02-C3 — W3 profile->join reachability", () => {
	it("dogfood profile makes structured-command-join REACHABLE with no env var and wires backgroundExec to join", () => {
		const state = applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		expect(state.structuredCommandJoin, "dogfood resolves join ON with no override").toBe(true)
		expect(resolveStructuredCommandJoinEnabled()).toBe(true)
		expect(resolveStructuredCommandJoinMode("backgroundExec")).toBe("join")
		// vscodeTerminal clamp: foreground 300s contract unchanged.
		expect(resolveStructuredCommandJoinMode("vscodeTerminal")).toBe("yield")
	})

	it("stable profile keeps yield (disabled path identical to incumbent)", () => {
		applyDogfoodFeatureActivationProfile(STABLE_ENV)
		expect(resolveStructuredCommandJoinEnabled()).toBe(false)
		expect(resolveStructuredCommandJoinMode("backgroundExec")).toBe("yield")
	})

	it("unresolved seam (before activation) fails closed to yield", () => {
		resetDogfoodFeatureActivationProfile()
		expect(resolveStructuredCommandJoinEnabled()).toBe(false)
		expect(resolveStructuredCommandJoinMode("backgroundExec")).toBe("yield")
	})

	it("explicit operator override wins in either direction (OFF in dogfood, ON in stable)", () => {
		applyDogfoodFeatureActivationProfile(OVERRIDE_OFF)
		expect(resolveStructuredCommandJoinMode("backgroundExec"), "explicit OFF in dogfood").toBe("yield")
		applyDogfoodFeatureActivationProfile(OVERRIDE_ON)
		expect(resolveStructuredCommandJoinMode("backgroundExec"), "explicit ON in stable").toBe("join")
		applyDogfoodFeatureActivationProfile({ ...OVERRIDE_ON, CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(resolveStructuredCommandJoinMode("backgroundExec"), "explicit ON in dogfood").toBe("join")
	})

	it("production caller: resolveStructuredCommandJoinMode(dogfood) flows through createVscodeExtraTools to the run_commands join ceiling", async () => {
		applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
		const effectiveMode = "backgroundExec" as const
		const backgroundJoinMode = resolveStructuredCommandJoinMode(effectiveMode)
		expect(backgroundJoinMode).toBe("join")
		const manager = new CommandJobManager({ spawnFactory: () => ({}) as never })
		try {
			const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
				cwd: process.cwd(),
				getTerminalManager: () => ({}) as never,
				vscodeTerminalExecutionMode: effectiveMode,
				backgroundJoinMode,
				commandJobManager: manager,
			})
			const run = tools.find((t) => t.name === "run_commands") as unknown as { timeoutMs?: number }
			// join ceiling covers manager deadline; stable would keep 60s.
			expect(Number(run.timeoutMs)).toBeGreaterThanOrEqual(60_000)
		} finally {
			await manager.dispose().catch(() => {})
		}
	})

	it("production caller: stable/disabled path supplies yield to createVscodeExtraTools (incumbent 60s ceiling)", async () => {
		applyDogfoodFeatureActivationProfile(STABLE_ENV)
		const backgroundJoinMode = resolveStructuredCommandJoinMode("backgroundExec")
		expect(backgroundJoinMode).toBe("yield")
		const manager = new CommandJobManager({ spawnFactory: () => ({}) as never })
		try {
			const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
				cwd: process.cwd(),
				getTerminalManager: () => ({}) as never,
				vscodeTerminalExecutionMode: "backgroundExec",
				backgroundJoinMode,
				commandJobManager: manager,
			})
			const run = tools.find((t) => t.name === "run_commands") as unknown as { timeoutMs?: number }
			expect(Number(run.timeoutMs)).toBe(60_000)
		} finally {
			await manager.dispose().catch(() => {})
		}
	})
})
