/**
 * ACT-CLINEMM-ALS-04-C2 — composed boundary witnesses (F08/F09/F10/F11).
 *
 * Composed witnesses drive the REAL production seam:
 *   dogfood activation -> createVscodeExtraTools (registration) -> REAL tool
 *   -> REAL VS Code host adapter -> REAL session read authority (incumbent
 *   .clineignore controller via createSessionCodeIntelligenceReadAuthority)
 *   and REAL path containment (classifyEditTarget). The ONLY double is the
 *   editor transport.
 *
 * F10/F11 witnesses use the REAL tool factory with a deterministic host double
 * (controlled promise barriers, no sleeps).
 *
 * Evidence class: REAL_PRODUCTION_SEAM (registration/policy/tool/adapter),
 * SYNTHETIC_REAL provider payload. S08 (actual built-in TS/JS provider) is NOT
 * established here.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ClineIgnoreController } from "@/core/ignore/ClineIgnoreController"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	type CodeIntelligenceDocumentSnapshot,
	type CodeIntelligenceHost,
	type CodeIntelligenceResult,
	createCodeIntelligenceTool,
} from "./code-intelligence-tool"
import { CODE_INTELLIGENCE_HOST_LANE, type VscodeCodeIntelligenceModule } from "./code-intelligence-vscode-host"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "als04c2-witness", iteration: 1, ...overrides } as AgentToolContext
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveFn: ((value: T) => void) | undefined
	const promise = new Promise<T>((resolve) => {
		resolveFn = resolve
	})
	return { promise, resolve: (value: T) => resolveFn?.(value) }
}

interface FakeDocument {
	uri: { fsPath: string; scheme: string }
	version: number
	isDirty: boolean
	lineCount: number
	lineAt(lineZeroBased: number): { text: string }
}

function makeDocument(absolutePath: string, lines: string[], version = 1, isDirty = false): FakeDocument {
	return {
		uri: { fsPath: absolutePath, scheme: "file" },
		version,
		isDirty,
		lineCount: lines.length,
		lineAt: (lineZeroBased: number) => ({ text: lines[lineZeroBased] ?? "" }),
	}
}

interface DispatchCall {
	command: string
	fsPath: string
	line: number
	character: number
}

interface EditorDouble {
	module: VscodeCodeIntelligenceModule
	dispatch: DispatchCall[]
	opens: string[]
	setDocuments(docs: FakeDocument[]): void
	setDispatch(fn: (call: DispatchCall) => unknown): void
}

function createEditorDouble(): EditorDouble {
	let documents: FakeDocument[] = []
	let dispatchFn: (call: DispatchCall) => unknown = () => []
	const dispatch: DispatchCall[] = []
	const opens: string[] = []
	const module: VscodeCodeIntelligenceModule = {
		Uri: { file: (fsPath: string) => ({ fsPath, scheme: "file" }) },
		Position: class {
			constructor(
				public line: number,
				public character: number,
			) {}
		},
		workspace: {
			get textDocuments() {
				return documents
			},
			openTextDocument: async (uri: { fsPath: string }) => {
				opens.push(uri.fsPath)
				const existing = documents.find((doc) => doc.uri.fsPath === uri.fsPath)
				if (existing !== undefined) return existing
				throw new Error("document not available")
			},
		},
		commands: {
			executeCommand: async (command: string, ...args: unknown[]) => {
				const call: DispatchCall = {
					command,
					fsPath: (args[0] as { fsPath: string }).fsPath,
					line: (args[1] as { line: number }).line,
					character: (args[1] as { character: number }).character,
				}
				dispatch.push(call)
				return await dispatchFn(call)
			},
		},
	}
	return {
		module,
		dispatch,
		opens,
		setDocuments: (next) => {
			documents = next
		},
		setDispatch: (fn) => {
			dispatchFn = fn
		},
	}
}

function location(absolutePath: string, startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
	return {
		uri: { fsPath: absolutePath, scheme: "file", authority: "" },
		range: {
			start: { line: startLine, character: startCharacter },
			end: { line: endLine, character: endCharacter },
		},
	}
}

describe("ACT-CLINEMM-ALS-04-C2 — session authority, publication continuity, whole-request boundary", () => {
	let workspace: string
	let editor: EditorDouble
	let ignoreController: ClineIgnoreController
	const SOURCE = "a.ts"
	const OTHER = "b.ts"
	const DENIED = "denied.ts"
	const SENTINEL = "C2_SENTINEL_DO_NOT_DISCLOSE"

	beforeEach(async () => {
		workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c2-ws-")))
		fs.writeFileSync(path.join(workspace, SOURCE), "const value = 1\nexport const other = value\n")
		fs.writeFileSync(path.join(workspace, OTHER), "export const other = 2\nconst value = 3\n")
		fs.writeFileSync(path.join(workspace, DENIED), `export const DENIED = "${SENTINEL}"\n`)
		fs.writeFileSync(path.join(workspace, ".clineignore"), `${DENIED}\n`)
		ignoreController = new ClineIgnoreController(workspace)
		await ignoreController.initialize()
		await ignoreController.dispose()
		editor = createEditorDouble()
		editor.setDocuments([
			makeDocument(path.join(workspace, SOURCE), ["const value = 1", "export const other = value"]),
			makeDocument(path.join(workspace, OTHER), ["export const other = 2", "const value = 3"]),
		])
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
	})

	afterEach(() => {
		CODE_INTELLIGENCE_HOST_LANE.release()
		resetDogfoodFeatureActivationProfile()
		fs.rmSync(workspace, { recursive: true, force: true })
	})

	async function buildRegisteredTool(
		authority: (absolutePath: string) => boolean | "unavailable" | undefined,
	): Promise<AgentTool> {
		const tools = await createVscodeExtraTools(mcpHubStub, {
			cwd: workspace,
			resolveWorkspaceTrust: () => true,
			codeIntelligenceReadAuthority: authority,
			codeIntelligenceEditorModule: editor.module,
		})
		const tool = tools.find((candidate) => candidate.name === "code_intelligence") as AgentTool | undefined
		expect(tool).toBeDefined()
		return tool as AgentTool
	}

	async function call(
		tool: AgentTool,
		input: Record<string, unknown>,
		ctx: AgentToolContext = context(),
	): Promise<CodeIntelligenceResult> {
		return (await tool.execute(input, ctx)) as CodeIntelligenceResult
	}

	describe("F08 — real session read authority (real incumbent controller, not always-allow)", () => {
		it("positive admission through the REAL session authority controller", async () => {
			const authority = createSessionCodeIntelligenceReadAuthority(workspace)
			await authority.initialize()
			try {
				const tool = await buildRegisteredTool((p) => authority.resolveReadAuthority(p))
				editor.setDispatch(() => [location(path.join(workspace, SOURCE), 1, 13, 1, 18)])
				const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })
				expect(result.status).toBe("ok")
				expect(result.locations).toEqual([
					{ path: SOURCE, range: { startLine: 2, startColumn: 14, endLine: 2, endColumn: 19 } },
				])
				expect(editor.dispatch).toHaveLength(1)
			} finally {
				await authority.dispose()
			}
		})

		it("an IGNORED source is refused by the real controller with no open or dispatch", async () => {
			const authority = createSessionCodeIntelligenceReadAuthority(workspace)
			await authority.initialize()
			try {
				const tool = await buildRegisteredTool((p) => authority.resolveReadAuthority(p))
				editor.setDispatch(() => [location(path.join(workspace, SOURCE), 1, 13, 1, 18)])
				const result = await call(tool, { operation: "definition", path: DENIED, line: 1, column: 1 })
				expect(result.status).toBe("unauthorized")
				expect(result.reason).toBe("source_read_denied")
				expect(editor.opens).toHaveLength(0)
				expect(editor.dispatch).toHaveLength(0)
				expect(JSON.stringify(result)).not.toContain(SENTINEL)
			} finally {
				await authority.dispose()
			}
		})

		it("uninitialized / disposed / mismatched-root authority fails closed with zero dispatch", async () => {
			const uninitialized = createSessionCodeIntelligenceReadAuthority(workspace)
			const t1 = await buildRegisteredTool((p) => uninitialized.resolveReadAuthority(p))
			editor.setDispatch(() => [location(path.join(workspace, SOURCE), 1, 13, 1, 18)])
			const r1 = await call(t1, { operation: "definition", path: SOURCE, line: 1, column: 7 })
			expect(r1.status).toBe("unavailable")
			expect(r1.reason).toBe("read_authority_unavailable")
			expect(editor.dispatch).toHaveLength(0)

			const disposed = createSessionCodeIntelligenceReadAuthority(workspace)
			await disposed.initialize()
			await disposed.dispose()
			const t2 = await buildRegisteredTool((p) => disposed.resolveReadAuthority(p))
			const r2 = await call(t2, { operation: "definition", path: SOURCE, line: 1, column: 7 })
			expect(r2.status).toBe("unavailable")
			expect(r2.reason).toBe("read_authority_unavailable")

			const otherWs = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c2-other-")))
			const mismatched = createSessionCodeIntelligenceReadAuthority(otherWs)
			await mismatched.initialize()
			try {
				const t3 = await buildRegisteredTool((p) => mismatched.resolveReadAuthority(p))
				const r3 = await call(t3, { operation: "definition", path: SOURCE, line: 1, column: 7 })
				expect(r3.status).toBe("unavailable")
				expect(r3.reason).toBe("read_authority_unavailable")
				expect(editor.dispatch).toHaveLength(0)
			} finally {
				await mismatched.dispose()
				fs.rmSync(otherWs, { recursive: true, force: true })
			}
		})
	})
})


describe("ACT-CLINEMM-ALS-04-C2 — temporal authority and whole-request boundary", () => {
	// Consults the REAL incumbent controller for the policy verdict, with
	// test-controlled withdrawal for temporal witnesses.
	function controllableAuthority(
		controller: ClineIgnoreController,
		state: { denySource?: boolean; denyOther?: boolean },
	) {
		return (absolutePath: string): boolean | "unavailable" => {
			if (state.denySource && absolutePath.endsWith("/a.ts")) return false
			if (state.denyOther && absolutePath.endsWith("/b.ts")) return false
			return controller.validateAccess(absolutePath)
		}
	}

	describe("F09 — final source read re-auth and target re-authorization before disclosure", () => {
		let workspace: string
		let editor: EditorDouble
		let ignoreController: ClineIgnoreController
		const SOURCE = "a.ts"
		const OTHER = "b.ts"

		beforeEach(async () => {
			workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c2-f09-")))
			fs.writeFileSync(path.join(workspace, SOURCE), "const value = 1\nexport const other = value\n")
			fs.writeFileSync(path.join(workspace, OTHER), "export const other = 2\nconst value = 3\n")
			ignoreController = new ClineIgnoreController(workspace)
			await ignoreController.initialize()
			await ignoreController.dispose()
			editor = createEditorDouble()
			editor.setDocuments([
				makeDocument(path.join(workspace, SOURCE), ["const value = 1", "export const other = value"]),
			])
			applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		})

		afterEach(() => {
			CODE_INTELLIGENCE_HOST_LANE.release()
			resetDogfoodFeatureActivationProfile()
			fs.rmSync(workspace, { recursive: true, force: true })
		})

		it("filters an early-accepted target invalidated before publication", async () => {
			const state: { denyOther?: boolean } = {}
			editor.setDispatch(() => {
				state.denyOther = true
				return [
					location(path.join(workspace, OTHER), 1, 0, 1, 5),
					location(path.join(workspace, SOURCE), 1, 13, 1, 18),
				]
			})
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: workspace,
				resolveWorkspaceTrust: () => true,
				codeIntelligenceReadAuthority: controllableAuthority(ignoreController, state),
				codeIntelligenceEditorModule: editor.module,
			})
			const tool = tools.find((candidate) => candidate.name === "code_intelligence") as AgentTool
			const result = (await tool.execute(
				{ operation: "references", path: SOURCE, line: 1, column: 7 },
				context(),
			)) as CodeIntelligenceResult
			expect(result.status).toBe("ok")
			expect(result.locations?.some((loc) => loc.path === OTHER)).toBe(false)
			expect(result.locations?.some((loc) => loc.path === SOURCE)).toBe(true)
			expect(JSON.stringify(result)).not.toContain(OTHER)
		})
	})
})

describe("ACT-CLINEMM-ALS-04-C2 — source withdrawal, whole-request deadline, sync freshness", () => {
	function snapshot(version = 1, isDirty = false, documentId = "doc-c2"): CodeIntelligenceDocumentSnapshot {
		return {
			documentId,
			version,
			isDirty,
			lineCount: 1,
			lineLength: (line: number) => (line === 1 ? 12 : undefined),
		}
	}

	it("F09: withdraws source read permission while result processing is pending and publishes no payload", async () => {
		const workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c2-f09b-")))
		const editor = createEditorDouble()
		const controller = new ClineIgnoreController(workspace)
		await controller.initialize()
		await controller.dispose()
		try {
			const SOURCE = "a.ts"
			fs.writeFileSync(path.join(workspace, SOURCE), "const value = 1\nexport const other = value\n")
			editor.setDocuments([
				makeDocument(path.join(workspace, SOURCE), ["const value = 1", "export const other = value"]),
			])
			const state: { denySource?: boolean } = {}
			const baseDispatch = editor.module.commands.executeCommand
			editor.module.commands.executeCommand = async (command: string, ...args: unknown[]) => {
				const out = await baseDispatch(command, ...args)
				state.denySource = true
				return out
			}
			editor.setDispatch(() => [location(path.join(workspace, SOURCE), 1, 13, 1, 18)])
			applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: workspace,
				resolveWorkspaceTrust: () => true,
				codeIntelligenceReadAuthority: (absolutePath: string) => {
					if (state.denySource && absolutePath.endsWith("/a.ts")) return false
					return controller.validateAccess(absolutePath)
				},
				codeIntelligenceEditorModule: editor.module,
			})
			const tool = tools.find((candidate) => candidate.name === "code_intelligence") as AgentTool
			const result = (await tool.execute(
				{ operation: "definition", path: SOURCE, line: 1, column: 7 },
				context(),
			)) as CodeIntelligenceResult
			expect(result.status).toBe("unauthorized")
			expect(result.reason).toBe("source_read_denied")
			expect(result.locations).toBeUndefined()
		} finally {
			CODE_INTELLIGENCE_HOST_LANE.release()
			resetDogfoodFeatureActivationProfile()
			fs.rmSync(workspace, { recursive: true, force: true })
		}
	})

	it("F10: deadline during async pre-admission refuses and a later resolution cannot dispatch", async () => {
		const gate = deferred<"inside">()
		let dispatched = 0
		const host: CodeIntelligenceHost = {
			resolveWorkspaceRoot: () => "/tmp/als04c2-ws",
			isWorkspaceTrusted: () => true,
			classifyPath: () => gate.promise,
			authorizeReadPath: async () => "allowed",
			resolveSourceDocument: async () => snapshot(),
			dispatchProviderCommand: async () => {
				dispatched++
				return []
			},
		}
		const tool = createCodeIntelligenceTool({ host, deadlineMs: 20 })
		const result = (await tool.execute(
			{ operation: "definition", path: "a.ts", line: 1, column: 7 },
			context(),
		)) as CodeIntelligenceResult
		expect(result.status).toBe("deadline_or_occupied")
		expect(result.reason).toBe("provider_deadline")
		gate.resolve("inside")
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(dispatched).toBe(0)
	})

	it("F11: the synchronous publication gate refuses a document stale only via peekSourceDocument", async () => {
		const host: CodeIntelligenceHost = {
			resolveWorkspaceRoot: () => "/tmp/als04c2-ws",
			isWorkspaceTrusted: () => true,
			classifyPath: async () => "inside",
			authorizeReadPath: async () => "allowed",
			resolveSourceDocument: async () => snapshot(1, false, "doc-c2"),
			peekSourceDocument: () => snapshot(2, false, "doc-c2"),
			dispatchProviderCommand: async () => [
				{
					uri: { fsPath: "/tmp/als04c2-ws/a.ts", scheme: "file" },
					range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
				},
			],
		}
		const tool = createCodeIntelligenceTool({ host })
		const result = (await tool.execute(
			{ operation: "definition", path: "a.ts", line: 1, column: 1 },
			context(),
		)) as CodeIntelligenceResult
		expect(result.status).toBe("stale")
		expect(result.reason).toBe("source_document_changed")
		expect(result.locations).toBeUndefined()
	})
})


