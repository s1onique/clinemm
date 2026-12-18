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
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool } from "@cline/shared"
import { afterEach, describe, expect, it } from "vitest"
import type { VscodeCodeIntelligenceModule } from "./code-intelligence-vscode-host"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveCodeIntelligenceEnabled,
} from "./dogfood-feature-activation"
import { buildToolPolicies, isReadTool } from "./sdk-tool-policies"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

afterEach(() => {
	resetDogfoodFeatureActivationProfile()
})

describe("S02 — production tool registration (createVscodeExtraTools)", () => {
	it("does NOT advertise code_intelligence by default in EITHER profile (EXPLICIT_OPT_IN)", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "public" })
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
		const stable = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		expect(stable.map((tool) => tool.name)).not.toContain("code_intelligence")

		// ACT-CLINEMM-ALS-04-C1 W0: the dogfood profile no longer reaches an
		// unqualified capability by default.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
		const dogfood = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		expect(dogfood.map((tool) => tool.name)).not.toContain("code_intelligence")
	})

	it("registers only for an explicit operator override (controlled qualification fixture)", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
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
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const tools = await createVscodeExtraTools(mcpHubStub, {})
		const registered = tools.find((tool) => tool.name === "code_intelligence") as AgentTool | undefined
		expect(registered).toBeDefined()
		if (registered === undefined) return
		const result = await registered.execute({ operation: "definition", path: "a.ts", line: 1, column: 1 }, {
			agentId: "als04-registration",
			iteration: 1,
		} as never)
		expect((result as { status: string }).status).toBe("unavailable")
	})

	it("fails closed (unavailable read authority) when the host supplies no read policy", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04-reg-")))
		try {
			fs.writeFileSync(path.join(workspace, "a.ts"), "const a = 1\n")
			const dispatchCalls: string[] = []
			const editorModule: VscodeCodeIntelligenceModule = {
				Uri: { file: (fsPath: string) => ({ fsPath, scheme: "file" }) },
				Position: class {
					constructor(
						readonly line: number,
						readonly character: number,
					) {}
				},
				workspace: {
					textDocuments: [],
					openTextDocument: async () => ({
						uri: { fsPath: path.join(workspace, "a.ts"), scheme: "file" },
						version: 1,
						isDirty: false,
						lineCount: 1,
						lineAt: () => ({ text: "const a = 1" }),
					}),
				},
				commands: {
					executeCommand: async (command: string) => {
						dispatchCalls.push(command)
						return []
					},
				},
			}
			// NO codeIntelligenceReadAuthority supplied: containment alone must
			// not authorize data access, and nothing may be dispatched.
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: workspace,
				resolveWorkspaceTrust: () => true,
				codeIntelligenceEditorModule: editorModule,
			})
			const registered = tools.find((tool) => tool.name === "code_intelligence") as AgentTool | undefined
			expect(registered).toBeDefined()
			if (registered === undefined) return
			const result = await registered.execute({ operation: "definition", path: "a.ts", line: 1, column: 1 }, {
				agentId: "als04-registration",
				iteration: 1,
			} as never)
			expect((result as { status: string }).status).toBe("unavailable")
			expect((result as { reason: string }).reason).toBe("read_authority_unavailable")
			expect(dispatchCalls).toHaveLength(0)
		} finally {
			fs.rmSync(workspace, { recursive: true, force: true })
		}
	})

	it("keeps code_intelligence in the read-tool approval class (existing read approval behaviour)", () => {
		expect(isReadTool("code_intelligence")).toBe(true)
		const policies = buildToolPolicies({ actions: { readFiles: true } } as never)
		expect(policies.code_intelligence).toEqual({ autoApprove: false })
	})
})
