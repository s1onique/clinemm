/**
 * ACT-CLINEMM-ALS-04 — S02 production REGISTRATION witness.
 *
 * Drives the REAL `createVscodeExtraTools` builder (the incumbent agent tool
 * ingress) and asserts the activation MATRIX of the read-only semantic tool:
 * the dogfood profile default reaches it with no feature override, the stable
 * profile leaves it OFF, and the explicit `CLINEMM_CODE_INTELLIGENCE` operator
 * override still wins in either direction.
 *
 * ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01: the operator authorized the dogfood
 * profile default (STABLE stays OFF). The registration seam is unchanged — the
 * tool is registered ONLY when the resolved registry bit is ON — and the
 * disabled/stable path is the unchanged incumbent tool set.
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
import { resolveDogfoodFeatureStates } from "./dogfood-feature-profile"
import { buildToolPolicies, isReadTool } from "./sdk-tool-policies"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

afterEach(() => {
	resetDogfoodFeatureActivationProfile()
})

describe("S02 — production tool registration (createVscodeExtraTools)", () => {
	it("ACTIVATION MATRIX: profile x operator override -> effective bit AND actual registration", async () => {
		// ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 — the production registry ->
		// activation resolver -> REGISTERED TOOL seam. Every row reads the REAL
		// activation resolver AND the REAL `createVscodeExtraTools` builder; no
		// table of constants is asserted on its own.
		//
		//   profile  override  expected
		//   stable   absent    OFF   (stable stays disabled)
		//   dogfood  absent    ON    (operator-authorized dogfood default)
		//   dogfood  "0"       OFF   (immediate disable override)
		//   stable   "1"       ON    (existing explicit opt-in, NOT a default)
		//   dogfood  "1"       ON    (explicit enable override)
		const rows: Array<{
			label: string
			env: NodeJS.ProcessEnv
			expected: boolean
		}> = [
			{ label: "stable / absent -> OFF", env: { CLINEMM_RUNTIME_PROFILE: "public" }, expected: false },
			{ label: "dogfood / absent -> ON", env: { CLINEMM_RUNTIME_PROFILE: "dogfood" }, expected: true },
			{
				label: "dogfood / explicit 0 -> OFF",
				env: { CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "0" },
				expected: false,
			},
			{
				label: "stable / explicit 1 -> ON (explicit opt-in, not default)",
				env: { CLINEMM_RUNTIME_PROFILE: "public", CLINEMM_CODE_INTELLIGENCE: "1" },
				expected: true,
			},
			{
				label: "dogfood / explicit 1 -> ON",
				env: { CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" },
				expected: true,
			},
		]

		const baseline = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		const baselineNames = baseline.map((tool) => tool.name)
		expect(baselineNames).not.toContain("code_intelligence")

		for (const row of rows) {
			const activation = applyDogfoodFeatureActivationProfile(row.env)
			expect(resolveCodeIntelligenceEnabled(), row.label).toBe(row.expected)
			expect(activation.codeIntelligence, row.label).toBe(row.expected)

			const tools = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
			const names = tools.map((tool) => tool.name)
			if (row.expected) {
				// Enabled: the ONLY added tool is the existing read-only semantic
				// tool — no other registered tool appears or disappears.
				expect(names, row.label).toContain("code_intelligence")
				expect(
					names.filter((name) => !baselineNames.includes(name)),
					row.label,
				).toEqual(["code_intelligence"])
			} else {
				// Disabled: the tool is OMITTED and the incumbent tool set is
				// conserved exactly.
				expect(names, row.label).not.toContain("code_intelligence")
				expect(names, row.label).toEqual(baselineNames)
			}
		}
	})

	it("an UNKNOWN profile and a MALFORMED override conserve the incumbent fail-closed behaviour", async () => {
		// An UNKNOWN profile value is not recognised by the launcher-owned
		// authority: `resolveClineMmRuntimeProfile` fails closed to `public`
		// (stable), so the bit is OFF and nothing is registered.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "not-a-profile" })
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
		const unknownProfile = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		expect(unknownProfile.map((tool) => tool.name)).not.toContain("code_intelligence")

		// A MALFORMED override never fails open: it falls through to the
		// PROFILE DEFAULT (the incumbent resolver behaviour, unchanged), with
		// the reason reported on the resolved state.
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_CODE_INTELLIGENCE: "yes-please",
		})
		expect(resolveCodeIntelligenceEnabled()).toBe(true)
		const malformedDogfood = resolveDogfoodFeatureStates({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_CODE_INTELLIGENCE: "yes-please",
		} as NodeJS.ProcessEnv)
		expect(malformedDogfood.get("code-intelligence")?.enabled).toBe(true)
		expect(malformedDogfood.get("code-intelligence")?.source).toBe("PROFILE_DEFAULT")
		expect(malformedDogfood.get("code-intelligence")?.malformedOverrideReason).toBeTruthy()

		// In the stable profile the same malformed override falls through to
		// the STABLE default: OFF.
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "public",
			CLINEMM_CODE_INTELLIGENCE: "yes-please",
		})
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
	})

	it("registers the existing read-only semantic tool when the explicit operator override enables it", async () => {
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

	it("DOGFOOD DEFAULT ACTIVATION does not widen authority: hover refused, missing policy fails closed, zero dispatch", async () => {
		// ACT-CLINEMM-ALS-04-DOGFOOD-DEFAULT-01 — with the DOGFOOD profile default
		// and NO feature override at all, the tool is registered, and NOTHING in
		// its qualified operating mode is widened by the profile:
		//   - `hover` is still refused before any provider dispatch;
		//   - a missing read policy still fails closed (`read_authority_unavailable`)
		//     with ZERO provider dispatch;
		//   - the C3 reduced operation set is enforced at the tool entry.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		expect(resolveCodeIntelligenceEnabled()).toBe(true)

		const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04-dogfood-default-")))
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
						return [{ contents: [{ value: "SECRET_HOVER_PROSE_MUST_NOT_LEAK" }] }]
					},
				},
			}
			// NO codeIntelligenceReadAuthority supplied: the activation alone must
			// not authorize data access.
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: workspace,
				resolveWorkspaceTrust: () => true,
				codeIntelligenceEditorModule: editorModule,
			})
			const registered = tools.find((tool) => tool.name === "code_intelligence") as AgentTool | undefined
			expect(registered).toBeDefined()
			if (registered === undefined) return

			// Hover is refused at the tool entry: zero dispatch, no payload.
			const hoverResult = (await registered.execute({ operation: "hover", path: "a.ts", line: 1, column: 1 }, {
				agentId: "als04-dogfood-default",
				iteration: 1,
			} as never)) as { status: string; reason?: string; hoverText?: string }
			expect(hoverResult.status).toBe("unavailable")
			expect(hoverResult.reason).toBe("hover_not_authorized")
			expect(hoverResult.hoverText).toBeUndefined()
			expect(JSON.stringify(hoverResult)).not.toContain("SECRET_HOVER_PROSE_MUST_NOT_LEAK")
			expect(dispatchCalls).toHaveLength(0)

			// A definition request with NO read policy still fails closed.
			const definitionResult = (await registered.execute({ operation: "definition", path: "a.ts", line: 1, column: 1 }, {
				agentId: "als04-dogfood-default",
				iteration: 1,
			} as never)) as { status: string; reason?: string }
			expect(definitionResult.status).toBe("unavailable")
			expect(definitionResult.reason).toBe("read_authority_unavailable")
			expect(dispatchCalls).toHaveLength(0)
		} finally {
			fs.rmSync(workspace, { recursive: true, force: true })
		}
	})

	it("DISABLED dogfood (explicit 0) omits the tool and leaves no dispatch route", async () => {
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_CODE_INTELLIGENCE: "0",
		})
		expect(resolveCodeIntelligenceEnabled()).toBe(false)
		const tools = await createVscodeExtraTools(mcpHubStub, { cwd: "/tmp/als04-workspace" })
		expect(tools.map((tool) => tool.name)).not.toContain("code_intelligence")
	})

	it("keeps code_intelligence in the read-tool approval class (existing read approval behaviour)", () => {
		expect(isReadTool("code_intelligence")).toBe(true)
		const policies = buildToolPolicies({ actions: { readFiles: true } } as never)
		expect(policies.code_intelligence).toEqual({ autoApprove: false })
	})
})
