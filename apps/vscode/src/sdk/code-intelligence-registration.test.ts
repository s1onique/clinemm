/**
 * ACT-CLINEMM-ALS-04 — S02 production REGISTRATION witness.
 *
 * Drives the REAL `createVscodeExtraTools` builder (the incumbent agent tool
 * ingress) and asserts that `code_intelligence` is registered ONLY when the
 * dogfood feature profile resolves it ON. The disabled/stable path is the
 * unchanged incumbent tool set; an explicitly enabled supported host reaches
 * the implementation; a registered tool without a task-authorized workspace
 * root answers truthfully (`unavailable`).
 */
import type { AgentTool } from "@cline/shared"
import { afterEach, describe, expect, it } from "vitest"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile, resolveCodeIntelligenceEnabled } from "./dogfood-feature-activation"
import { buildToolPolicies, isReadTool } from "./sdk-tool-policies"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

afterEach(() => {
	resetDogfoodFeatureActivationProfile()
})

describe("S02 — production tool registration (createVscodeExtraTools)", () => {
	it("registers code_intelligence only when the dogfood feature profile resolves it ON", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "public" })
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
		const disabled = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		expect(disabled.map((tool) => tool.name)).not.toContain("code_intelligence")

		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		expect(resolveCodeIntelligenceEnabled()).toBe(true)
		const enabled = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		const registered = enabled.find((tool) => tool.name === "code_intelligence")
		expect(registered).toBeDefined()
		expect(registered?.validateInput?.({ operation: "rename", path: "a.ts", line: 1, column: 1 })).toBeTypeOf("string")
		expect(registered?.validateInput?.({ operation: "definition", path: "a.ts", line: 1, column: 1 })).toBeUndefined()
	})

	it("honours an explicit operator override in either direction", () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "public", CLINEMM_CODE_INTELLIGENCE: "1" })
		expect(resolveCodeIntelligenceEnabled()).toBe(true)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "0" })
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
	})

	it("answers truthfully (unavailable) when a registered tool has no task-authorized workspace root", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		const tools = await createVscodeExtraTools(mcpHubStub, {})
		const registered = tools.find((tool) => tool.name === "code_intelligence") as AgentTool | undefined
		expect(registered).toBeDefined()
		const result = await registered!.execute(
			{ operation: "definition", path: "a.ts", line: 1, column: 1 },
			{ agentId: "als04-registration", iteration: 1 } as never,
		)
		expect((result as { status: string }).status).toBe("unavailable")
	})

	it("keeps code_intelligence in the read-tool approval class (existing read approval behaviour)", () => {
		expect(isReadTool("code_intelligence")).toBe(true)
		const policies = buildToolPolicies({ actions: { readFiles: true } } as never)
		expect(policies.code_intelligence).toEqual({ autoApprove: false })
	})
})
