/**
 * ACT-CLINEMM-ALS-04-HOST-BRIDGE-PACKAGING-FIX-01 — focused witnesses for the
 * repaired code-intelligence editor-host boundary (H01–H06).
 *
 * EVERY witness drives the REAL production seam:
 *   createVscodeCodeIntelligenceHost / createVscodeExtraTools
 *     -> repaired process-local editor-host adapter
 *        (`apps/vscode/src/hosts/vscode/code-intelligence-editor-host.ts`)
 *     -> REAL code_intelligence tool and REAL incumbent path containment
 *        (`classifyEditTarget`).
 *
 * Substitutions: ONLY the editor transport (`vscode` module: URI/Position,
 * open-document lifecycle and command dispatch), injected at the EXISTING
 * `loadVscodeModule` / `codeIntelligenceEditorModule` seam. The focused
 * authority predicate is a simple allow; the incumbent `.clineignore` read
 * policy is exercised by the existing C1/C2/C3 suites.
 *
 * Evidence class: REAL_PRODUCTION_SEAM for tool / VS Code host adapter /
 * repaired editor-host adapter / production registration wiring;
 * SYNTHETIC_REAL editor transport and provider payload. Never LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	CODE_INTELLIGENCE_PROVIDER_COMMANDS,
	type CodeIntelligenceHost,
	type CodeIntelligenceResult,
	createCodeIntelligenceTool,
} from "./code-intelligence-tool"
import {
	CODE_INTELLIGENCE_HOST_LANE,
	createVscodeCodeIntelligenceHost,
	type VscodeCodeIntelligenceHostOptions,
	type VscodeCodeIntelligenceModule,
} from "./code-intelligence-vscode-host"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never
const SOURCE = "a.ts"

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "als04-host-bridge-fix01", iteration: 1, ...overrides } as AgentToolContext
}

interface FakeDocument {
	uri: { fsPath: string; scheme: string }
	version: number
	isDirty: boolean
	lineCount: number
	lineAt(lineZeroBased: number): { text: string }
}

interface OpenCall {
	readonly fsPath: string
	readonly scheme: string | undefined
}

interface DispatchCall {
	readonly command: string
	readonly fsPath: string
	readonly line: number
	readonly character: number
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

function location(absolutePath: string, startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
	return {
		uri: { fsPath: absolutePath, scheme: "file", authority: "" },
		range: {
			start: { line: startLine, character: startCharacter },
			end: { line: endLine, character: endCharacter },
		},
	}
}

function createEditorSeam() {
	let documents: FakeDocument[] = []
	let openHook: ((call: OpenCall) => Promise<FakeDocument | undefined> | FakeDocument | undefined) | undefined
	let adoptOnOpen = false
	let dispatchFn: (call: DispatchCall) => Promise<unknown> | unknown = () => []
	const opens: OpenCall[] = []
	const dispatches: DispatchCall[] = []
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
			openTextDocument: async (uri: { fsPath: string; scheme?: string }) => {
				const call: OpenCall = { fsPath: uri.fsPath, scheme: uri.scheme }
				opens.push(call)
				const hooked = await openHook?.(call)
				if (hooked !== undefined) {
					if (adoptOnOpen && !documents.some((doc) => doc.uri.fsPath === hooked.uri.fsPath)) {
						documents = [...documents, hooked]
					}
					return hooked
				}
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
				dispatches.push(call)
				return await dispatchFn(call)
			},
		},
	}
	return {
		module,
		opens,
		dispatches,
		setDocuments(next: FakeDocument[]) {
			documents = next
		},
		setOpenHook(fn: typeof openHook) {
			openHook = fn
		},
		setAdoptOnOpen(value: boolean) {
			adoptOnOpen = value
		},
		setDispatch(fn: typeof dispatchFn) {
			dispatchFn = fn
		},
	}
}

function buildHost(
	workspace: string,
	editor: ReturnType<typeof createEditorSeam>,
	overrides: Partial<VscodeCodeIntelligenceHostOptions> = {},
): CodeIntelligenceHost {
	return createVscodeCodeIntelligenceHost({
		workspaceRoot: workspace,
		resolveWorkspaceTrust: () => true,
		resolveReadAuthority: () => true,
		loadVscodeModule: () => editor.module,
		...overrides,
	})
}

async function callTool(host: CodeIntelligenceHost, input: Record<string, unknown>): Promise<CodeIntelligenceResult> {
	const tool = createCodeIntelligenceTool({ host })
	return (await tool.execute(input, context())) as CodeIntelligenceResult
}

describe("ACT-CLINEMM-ALS-04-HOST-BRIDGE-PACKAGING-FIX-01 — editor host adapter witnesses", () => {
	let workspace: string
	let editor: ReturnType<typeof createEditorSeam>

	beforeEach(() => {
		workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04-host-bridge-fix01-ws-")))
		fs.writeFileSync(path.join(workspace, SOURCE), "const value = 1\nexport const other = value\n")
		editor = createEditorSeam()
	})

	afterEach(() => {
		CODE_INTELLIGENCE_HOST_LANE.release()
		resetDogfoodFeatureActivationProfile()
		fs.rmSync(workspace, { recursive: true, force: true })
	})

	it("H01: existing open dirty file document is preferred, current version/buffer snapshot is returned, and no open occurs", async () => {
		const sourcePath = path.join(workspace, SOURCE)
		const bufferLines = ["const bufferValue = 99", "export const other = bufferValue", "export const extra = 3"]
		editor.setDocuments([makeDocument(sourcePath, bufferLines, 7, true)])
		const host = buildHost(workspace, editor)

		const snapshot = await host.resolveSourceDocument(sourcePath)
		expect(snapshot).toBeDefined()
		expect(snapshot?.documentId).toBeTypeOf("string")
		expect(snapshot?.version).toBe(7)
		expect(snapshot?.isDirty).toBe(true)
		expect(snapshot?.lineCount).toBe(bufferLines.length)
		expect(snapshot?.lineLength(1)).toBe(bufferLines[0].length)
		expect(editor.opens).toHaveLength(0)

		// Incumbent dirty-document refusal is conserved with zero open/dispatch.
		const result = await callTool(host, { operation: "definition", path: SOURCE, line: 1, column: 1 })
		expect(result.status).toBe("unavailable")
		expect(result.reason).toBe("dirty_document_unsupported")
		expect(editor.opens).toHaveLength(0)
		expect(editor.dispatches).toHaveLength(0)
	})

	it("H02: absent open document opens exactly once through the authorized host adapter with the correct file URI and preserved snapshot fields", async () => {
		const sourcePath = path.join(workspace, SOURCE)
		const openedLines = ["const opened = 1", "export const other = opened"]
		editor.setAdoptOnOpen(true)
		editor.setOpenHook((call) => makeDocument(call.fsPath, openedLines, 4))
		const host = buildHost(workspace, editor)

		const snapshot = await host.resolveSourceDocument(sourcePath)
		expect(snapshot?.version).toBe(4)
		expect(snapshot?.isDirty).toBe(false)
		expect(snapshot?.lineCount).toBe(openedLines.length)
		expect(snapshot?.lineLength(2)).toBe(openedLines[1].length)
		expect(editor.opens).toEqual([{ fsPath: sourcePath, scheme: "file" }])

		// Once opened, the document is the incumbent open document: the full
		// request revalidates it without a second open and publishes the version.
		editor.opens.length = 0
		editor.setDocuments([])
		editor.setDispatch(() => [location(sourcePath, 0, 0, 0, 5)])
		const result = await callTool(host, { operation: "definition", path: SOURCE, line: 2, column: 14 })
		expect(result.status).toBe("ok")
		expect(result.documentVersion).toBe(4)
		expect(editor.opens).toEqual([{ fsPath: sourcePath, scheme: "file" }])
	})

	it("H02: document-open failure preserves the incumbent unavailable behavior with zero dispatch", async () => {
		const sourcePath = path.join(workspace, SOURCE)
		editor.setDocuments([]) // no open document and no open hook -> open rejects
		const host = buildHost(workspace, editor)

		expect(await host.resolveSourceDocument(sourcePath)).toBeUndefined()
		expect(editor.opens).toEqual([{ fsPath: sourcePath, scheme: "file" }])

		const result = await callTool(host, { operation: "definition", path: SOURCE, line: 1, column: 1 })
		expect(result.status).toBe("unavailable")
		expect(result.reason).toBe("source_document_unavailable")
		expect(editor.dispatches).toHaveLength(0)
	})

	it("H03: dispatches exactly one fixed provider command through the authorized boundary with source URI and zero-based position", async () => {
		const sourcePath = path.join(workspace, SOURCE)
		const lines = ["const value = 1", "export const other = value"]
		editor.setDocuments([makeDocument(sourcePath, lines, 3)])
		editor.setDispatch(() => [location(sourcePath, 1, 13, 1, 18)])
		const host = buildHost(workspace, editor)

		const result = await callTool(host, { operation: "references", path: SOURCE, line: 2, column: 14 })
		expect(result.status).toBe("ok")
		expect(result.documentVersion).toBe(3)
		expect(editor.dispatches).toEqual([
			{
				command: CODE_INTELLIGENCE_PROVIDER_COMMANDS.references,
				fsPath: sourcePath,
				line: 1,
				character: 13,
			},
		])
		expect(editor.opens).toHaveLength(0)
	})

	it("H03: provider rejection propagates as the incumbent provider_error without leaking the raw error", async () => {
		const sourcePath = path.join(workspace, SOURCE)
		editor.setDocuments([makeDocument(sourcePath, ["const value = 1", "export const other = value"], 1)])
		editor.setDispatch(() => {
			throw new Error("PROVIDER_REJECTION_SENTINEL")
		})
		const host = buildHost(workspace, editor)

		const result = await callTool(host, { operation: "definition", path: SOURCE, line: 1, column: 7 })
		expect(result.status).toBe("provider_error")
		expect(result.reason).toBe("provider_dispatch_error")
		expect(result.locations).toBeUndefined()
		expect(JSON.stringify(result)).not.toContain("PROVIDER_REJECTION_SENTINEL")
		expect(editor.dispatches).toHaveLength(1)
		expect(editor.dispatches[0]?.command).toBe(CODE_INTELLIGENCE_PROVIDER_COMMANDS.definition)
	})

	it("H05: peekSourceDocument is synchronous, never opens a document, and preserves open-document identity/freshness evidence", () => {
		const sourcePath = path.join(workspace, SOURCE)
		editor.setDocuments([])
		const host = buildHost(workspace, editor)

		const missing = host.peekSourceDocument?.(sourcePath)
		expect(missing).toBeUndefined()
		expect(editor.opens).toHaveLength(0)

		const lines = ["const value = 1"]
		editor.setDocuments([makeDocument(sourcePath, lines, 5)])
		const peeked = host.peekSourceDocument?.(sourcePath)
		expect(peeked).not.toBeInstanceOf(Promise)
		expect(peeked?.version).toBe(5)
		expect(peeked?.lineCount).toBe(1)
		expect(peeked?.lineLength(1)).toBe(lines[0].length)
		expect(peeked?.documentId).toBeTypeOf("string")
		expect(editor.opens).toHaveLength(0)

		// Same object -> stable lifecycle identity. A replaced object with the
		// SAME version exposes a different identity (the stale gate consumes it).
		expect(host.peekSourceDocument?.(sourcePath)?.documentId).toBe(peeked?.documentId)
		editor.setDocuments([makeDocument(sourcePath, lines, 5)])
		expect(host.peekSourceDocument?.(sourcePath)?.documentId).not.toBe(peeked?.documentId)
		expect(editor.opens).toHaveLength(0)
	})

	it("H06: refuses any non-fixed command and production registration selects the repaired open + dispatch wiring", async () => {
		const sourcePath = path.join(workspace, SOURCE)
		editor.setDocuments([makeDocument(sourcePath, ["const value = 1", "export const other = value"], 1)])
		const host = buildHost(workspace, editor)
		await expect(host.dispatchProviderCommand("workbench.action.terminal.focus", sourcePath, 0, 0)).rejects.toThrow(
			"unsupported code_intelligence provider command",
		)
		expect(editor.dispatches).toHaveLength(0)

		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const wiredWorkspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04-host-bridge-fix01-wired-")))
		try {
			const wiredPath = path.join(wiredWorkspace, SOURCE)
			fs.writeFileSync(wiredPath, "const value = 1\nexport const other = value\n")
			const wiredEditor = createEditorSeam()
			const lines = ["const value = 1", "export const other = value"]
			wiredEditor.setAdoptOnOpen(true)
			wiredEditor.setOpenHook((call) => makeDocument(call.fsPath, lines, 6))
			wiredEditor.setDispatch(() => [location(wiredPath, 0, 0, 0, 5)])

			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: wiredWorkspace,
				resolveWorkspaceTrust: () => true,
				codeIntelligenceReadAuthority: () => true,
				codeIntelligenceEditorModule: wiredEditor.module,
			})
			const tool = tools.find((candidate) => candidate.name === "code_intelligence") as AgentTool | undefined
			expect(tool).toBeDefined()
			const result = (await tool?.execute(
				{ operation: "definition", path: SOURCE, line: 1, column: 7 },
				context(),
			)) as CodeIntelligenceResult
			expect(result.status).toBe("ok")
			expect(result.documentVersion).toBe(6)
			expect(wiredEditor.opens).toEqual([{ fsPath: wiredPath, scheme: "file" }])
			expect(wiredEditor.dispatches).toEqual([
				{
					command: CODE_INTELLIGENCE_PROVIDER_COMMANDS.definition,
					fsPath: wiredPath,
					line: 0,
					character: 6,
				},
			])
		} finally {
			fs.rmSync(wiredWorkspace, { recursive: true, force: true })
		}
	})
})
