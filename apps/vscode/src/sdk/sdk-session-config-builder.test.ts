import { describe, expect, it, vi } from "vitest"
import { SdkSessionConfigBuilder } from "./sdk-session-config-builder"

const mocks = vi.hoisted(() => ({
	buildSessionConfig: vi.fn(),
	buildAgentHooks: vi.fn(() => ({})),
}))

vi.mock("./cline-session-factory", () => ({
	buildSessionConfig: mocks.buildSessionConfig,
}))

vi.mock("./hooks-adapter", () => ({
	buildAgentHooks: mocks.buildAgentHooks,
}))

describe("SdkSessionConfigBuilder", () => {
	it("never exposes a switch_to_act_mode tool, even in plan mode", async () => {
		// Matches the legacy extension: the model cannot switch plan -> act
		// itself; the user must flip the Plan/Act toggle.
		const builder = new SdkSessionConfigBuilder({
			stateManager: {} as never,
			emitHookMessage: vi.fn(),
		})

		mocks.buildSessionConfig.mockResolvedValueOnce({
			extraTools: [],
			hooks: {},
		})
		const planConfig = await builder.build({ cwd: "/workspace", mode: "plan" })
		expect(planConfig.extraTools?.some((tool) => tool.name === "switch_to_act_mode")).toBe(false)

		mocks.buildSessionConfig.mockResolvedValueOnce({
			extraTools: [],
			hooks: {},
		})
		const actConfig = await builder.build({ cwd: "/workspace", mode: "act" })
		expect(actConfig.extraTools?.some((tool) => tool.name === "switch_to_act_mode")).toBe(false)
	})

	it("wires the agent hooks into the SDK config", async () => {
		const hooks = { beforeModel: vi.fn() }
		mocks.buildAgentHooks.mockReturnValueOnce(hooks)
		mocks.buildSessionConfig.mockResolvedValueOnce({ hooks: {} })

		const builder = new SdkSessionConfigBuilder({
			stateManager: {} as never,
			emitHookMessage: vi.fn(),
		})

		const config = await builder.build({ cwd: "/workspace", mode: "act" })
		// The effective bag is the incumbent hooks PLUS the task-work ledger
		// composition. It must NOT be the bare incumbent bag:
		// `buildSessionConfig` already composed the ledger contributions onto
		// ITS bag, and this assignment replaces that bag - so a bare
		// replacement silently removed the active-objective instruction from
		// every ordinary request (ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-
		// DISCRIMINATOR-01).
		expect(typeof config.hooks?.beforeModel).toBe("function")
		expect(config.hooks).not.toBe(hooks)
	})

	it("passes the mistake-limit callback into the SDK config without overriding SDK execution defaults", async () => {
		const onConsecutiveMistakeLimitReached = vi.fn()
		mocks.buildSessionConfig.mockResolvedValueOnce({ hooks: {}, execution: { maxRetries: 1 } })

		const builder = new SdkSessionConfigBuilder({
			stateManager: { getGlobalSettingsKey: vi.fn(() => 3) } as never,
			emitHookMessage: vi.fn(),
			onConsecutiveMistakeLimitReached,
		})

		const config = await builder.build({ cwd: "/workspace", mode: "act" })

		expect(config.execution).toEqual({ maxRetries: 1 })
		expect(config.onConsecutiveMistakeLimitReached).toBe(onConsecutiveMistakeLimitReached)
	})
})

describe("SdkSessionConfigBuilder (Act-only)", () => {
	it("V04: normalizes a legacy plan request to the Act mode at the config seam", async () => {
		const buildSessionConfig = vi.fn().mockResolvedValue({ hooks: {} })
		vi.resetModules()
		vi.doMock("./cline-session-factory", () => ({ buildSessionConfig }))
		vi.doMock("./hooks-adapter", () => ({ buildAgentHooks: vi.fn(() => ({})) }))
		const mod = await import("./sdk-session-config-builder")
		const builder = new mod.SdkSessionConfigBuilder({ stateManager: {} as never, emitHookMessage: vi.fn() })
		await builder.build({ cwd: "/workspace", mode: "plan" })
		expect(buildSessionConfig).toHaveBeenCalledWith(expect.objectContaining({ mode: "act" }))
	})
})
