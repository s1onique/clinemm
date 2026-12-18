/**
 * ACT-CLINEMM-ALS-04-C3 — real session creation/registration/lifecycle
 * witnesses (F15, K01).
 *
 * Drives the ACTUAL production session-start seam:
 *   VscodeSessionHost.create -> prepare.applyToStartSessionInput
 *   (prepareStartSessionInput) -> createVscodeExtraTools (registration)
 *   -> the REAL code_intelligence tool -> REAL VS Code host adapter ->
 *   REAL SessionCodeIntelligenceReadAuthority (incumbent `.clineignore`).
 *
 * Only `@cline/core` (no real SDK host), `StateManager`, `distinctId` and the
 * `vscode` transport (`require("vscode")`) are substituted. The read policy,
 * authority lifecycle, session host prepare seam, tool registration and tool
 * itself are the production code.
 *
 * Evidence class: REAL_PRODUCTION_SEAM (session host / registration / authority
 * / tool / adapter / incumbent read policy); SYNTHETIC_REAL editor transport
 * and provider payload. S08 is NOT established here.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
// Side-effect: installs `String.prototype.toPosix` used by the incumbent
// `ClineIgnoreController.validateAccess`. Without it validateAccess throws and
// (fail-open) returns true, so the incumbent policy would not be exercised.
import "@/utils/path"

const mockClineCoreCreate = vi.hoisted(() => vi.fn())
const editorState = vi.hoisted(() => ({
	documents: [] as Array<unknown>,
	dispatch: [] as Array<{ command: string; fsPath: string }>,
	dispatchFn: (() => [] as unknown) as () => unknown,
}))

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: mockClineCoreCreate } }
})
vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalStateKey: () => undefined,
			getGlobalSettingsKey: () => "act",
		}),
	},
}))

import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { type VscodeCodeIntelligenceModule } from "./code-intelligence-vscode-host"
import { VscodeSessionHost } from "./vscode-session-host"

// Deterministic EDITOR TRANSPORT injected through the narrow session-host
// seam. It substitutes ONLY URI/Position/document/command transport.
function editorModule(): VscodeCodeIntelligenceModule {
	return {
		Uri: { file: (fsPath: string) => ({ fsPath, scheme: "file" }) },
		Position: class {
			constructor(
				public line: number,
				public character: number,
			) {}
		},
		workspace: {
			get textDocuments() {
				return editorState.documents as never
			},
			openTextDocument: async (uri: { fsPath: string }) => {
				const existing = (editorState.documents as Array<{ uri: { fsPath: string } }>).find(
					(doc) => doc.uri.fsPath === uri.fsPath,
				)
				if (existing !== undefined) return existing as never
				throw new Error("document not available")
			},
		},
		commands: {
			executeCommand: async (command: string, ...args: unknown[]) => {
				editorState.dispatch.push({ command, fsPath: (args[0] as { fsPath: string }).fsPath })
				return await editorState.dispatchFn()
			},
		},
	}
}

const mcpHubStub = { getServers: () => [] as never[] } as never
const SOURCE = "a.ts"
const TARGET_A = "b.ts"
const DENIED = "denied.ts"

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "als04c3-lifecycle", iteration: 1, ...overrides } as AgentToolContext
}
function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveFn: ((value: T) => void) | undefined
	const promise = new Promise<T>((resolve) => {
		resolveFn = resolve
	})
	return { promise, resolve: (value: T) => resolveFn?.(value) }
}
function makeDoc(absolutePath: string, lines: string[]) {
	return {
		uri: { fsPath: absolutePath, scheme: "file" },
		version: 1,
		isDirty: false,
		lineCount: lines.length,
		lineAt: (lineZeroBased: number) => ({ text: lines[lineZeroBased] ?? "" }),
	}
}
function location(absolutePath: string) {
	return {
		uri: { fsPath: absolutePath, scheme: "file", authority: "" },
		range: { start: { line: 0, character: 0 }, end: { line: 0, character: 2 } },
	}
}

describe("ACT-CLINEMM-ALS-04-C3 — real session lifecycle (F15/K01)", () => {
	let workspace: string
	let latestPrepare: (() => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }>) | undefined

	beforeEach(async () => {
		workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c3-life-")))
		fs.writeFileSync(path.join(workspace, SOURCE), "const v = 1\nexport const x = 2\nexport const y = 3\n")
		fs.writeFileSync(path.join(workspace, TARGET_A), "const v = 1\nexport const x = 2\nexport const y = 3\n")
		fs.writeFileSync(path.join(workspace, DENIED), "export const secret = 1\n")
		fs.writeFileSync(path.join(workspace, ".clineignore"), `${DENIED}\n`)
		editorState.documents = []
		editorState.dispatch = []
		editorState.dispatchFn = () => []
		latestPrepare = undefined
		mockClineCoreCreate.mockReset()
		mockClineCoreCreate.mockImplementation((opts: { prepare?: typeof latestPrepare }) => {
			latestPrepare = opts.prepare
			return Promise.resolve({
				runtimeAddress: undefined,
				start: async () => ({ sessionId: "lifecycle" }),
				dispose: async () => undefined,
				send: async () => undefined,
				stop: async () => undefined,
			})
		})
	})

	afterEach(() => {
		resetDogfoodFeatureActivationProfile()
		fs.rmSync(workspace, { recursive: true, force: true })
	})

	async function createHost(): Promise<VscodeSessionHost> {
		return await VscodeSessionHost.create({
			mcpHub: mcpHubStub,
			telemetry: {} as never,
			resolveWorkspaceTrust: () => true,
			codeIntelligenceEditorModule: editorModule(),
		})
	}

	async function prepareSession(sessionId: string) {
		if (latestPrepare === undefined) throw new Error("prepare seam not captured")
		const bootstrap = await latestPrepare()
		return (await bootstrap.applyToStartSessionInput({
			source: undefined,
			config: { cwd: workspace, extraTools: [], sessionId },
		})) as { config?: { extraTools?: AgentTool[] } }
	}

	function extractTool(prepared: { config?: { extraTools?: AgentTool[] } }): AgentTool {
		const tools = prepared.config?.extraTools ?? []
		const tool = tools.find((candidate) => candidate?.name === "code_intelligence")
		expect(tool).toBeDefined()
		return tool as AgentTool
	}

	// Read-authority-only probe that never needs the editor transport: an
	// IGNORED source is refused by the incumbent policy IF the session authority
	// still answers, and fails closed as `read_authority_unavailable` when the
	// authority was revoked (disposed).
	async function deniedProbe(tool: AgentTool): Promise<{ status: string; reason?: string }> {
		return (await tool.execute({ operation: "definition", path: DENIED, line: 1, column: 1 }, context())) as {
			status: string
			reason?: string
		}
	}

	it("F15/K01: a DISABLED session replacement revokes the prior session's read authority", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const host = await createHost()
		const tool1 = extractTool(await prepareSession("s1"))
		// Sanity: while session 1 is live, its authority answers the real policy.
		const before = await deniedProbe(tool1)
		expect(before.status).toBe("unauthorized")
		expect(before.reason).toBe("source_read_denied")

		// Replace the session with the capability DISABLED. The prior authority
		// must be revoked on EVERY replacement, including this one.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "0" })
		await prepareSession("s2")

		// The stale (superseded) session authority must no longer answer policy.
		const after = await deniedProbe(tool1)
		expect(after.status).toBe("unavailable")
		expect(after.reason).toBe("read_authority_unavailable")
		expect(editorState.dispatch).toHaveLength(0)
		await host.dispose()
	})

	it("F15/K01: a late/concurrent initialization does not re-install a superseded session authority", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const host = await createHost()
		// Two concurrent session starts from the SAME prepare seam.
		const [prepared1, prepared2] = await Promise.all([prepareSession("c1"), prepareSession("c2")])
		const tool1 = extractTool(prepared1)
		const tool2 = extractTool(prepared2)

		const reasons: Array<string | undefined> = []
		for (const tool of [tool1, tool2]) {
			reasons.push((await deniedProbe(tool)).reason)
		}
		// Exactly ONE session authority remains installed/live (it answers the
		// incumbent policy: source_read_denied). The superseded concurrent
		// initialization was disposed and fails closed (read_authority_unavailable).
		expect(reasons.filter((r) => r === "source_read_denied")).toHaveLength(1)
		expect(reasons.filter((r) => r === "read_authority_unavailable")).toHaveLength(1)
		await host.dispose()
	})

	it("F15/K01: disposal invalidates an in-flight old-session request (positive control for a new session)", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const host1 = await createHost()
		const tool1 = extractTool(await prepareSession("d1"))
		editorState.documents = [makeDoc(path.join(workspace, SOURCE), ["const v = 1", "export const x = 2", "export const y = 3"])]
		const reached = deferred()
		const hold = deferred<unknown>()
		editorState.dispatchFn = () => {
			reached.resolve()
			return hold.promise
		}
		const pending = tool1.execute({ operation: "definition", path: SOURCE, line: 1, column: 1 }, context()) as Promise<{
			status: string
			locations?: unknown
		}>
		await reached.promise
		await host1.dispose()
		hold.resolve([location(path.join(workspace, TARGET_A))])
		const result = await pending
		expect(result.status).not.toBe("ok")
		expect(result.locations).toBeUndefined()

		// Positive control: a NEW host/session works.
		const host2 = await createHost()
		const tool2 = extractTool(await prepareSession("d2"))
		editorState.dispatch = []
		editorState.dispatchFn = () => [location(path.join(workspace, TARGET_A))]
		const ok = (await tool2.execute(
			{ operation: "definition", path: SOURCE, line: 1, column: 1 },
			context(),
		)) as { status: string; locations?: Array<{ path: string }> }
		expect(ok.status).toBe("ok")
		expect(ok.locations?.[0]?.path).toBe(TARGET_A)
		await host2.dispose()
	})
})
