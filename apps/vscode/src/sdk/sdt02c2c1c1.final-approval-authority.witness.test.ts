/**
 * ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01 (Q1)
 *
 * PRODUCTION APPROVAL PRODUCER -> REGISTERED CONSUMER witness.
 *
 * Drives the REAL production producer/consumer path end to end:
 *   incumbent approval decision fixture -> createNativeFormatterApprovalProducer
 *   (the production-consumed wrapper the session host installs) -> real grant
 *   store -> REAL runtime-builder registration (createVscodeExtraTools) of
 *   format_document -> registered tool.execute -> host adapter -> fixed proposal
 *   command -> guarded revision-conditional adapter -> controlled buffer effect.
 *
 * Only the approval decision, the editor transport and the clock are fixtures.
 * The grant is NEVER minted below the wrapper. Evidence class: SYNTHETIC_REAL.
 */
import * as path from "node:path"
import type { ToolApprovalRequest, ToolApprovalResult } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { FORMAT_DOCUMENT_TOOL_NAME } from "./native-document-formatter"
import { createNativeFormatterApprovalProducer, NativeFormatterApprovalGrantStore } from "./native-formatter-approval-grants"
import { RevisionConditionalOperationRegistry } from "./revision-conditional-editor-mutation"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const ROOT = path.resolve(__dirname, "../../../..")
const REL = "apps/vscode/package.json"
const ABS = path.resolve(ROOT, REL)
// Lexically inside ROOT, canonically OUTSIDE (existing symlink -> /nix/store).
const REL_OUT = "tools/formal-verification/node_modules/some-pkg/index.js"
const ABS_OUT = path.resolve(ROOT, REL_OUT)

const mcpHubStub = { getServers: () => [] as never[] } as never

const EDIT_RESULT = [{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } }, newText: "FORMATTED" }]

interface FakeDoc {
	uri: { fsPath: string; scheme: string; toString(): string }
	version: number
	lineCount: number
	eol: number
	isClosed: boolean
	lineAt(line: number): { text: string }
	getText(): string
	lines: string[]
}

function makeDoc(lines: string[], fsPath = ABS): FakeDoc {
	const doc: FakeDoc = {
		uri: { fsPath, scheme: "file", toString: () => `file://${fsPath}` },
		version: 1,
		lineCount: lines.length,
		eol: 1,
		isClosed: false,
		lines: [...lines],
		lineAt(line: number) {
			return { text: doc.lines[line] ?? "" }
		},
		getText() {
			return doc.lines.join("\n")
		},
	}
	return doc
}

function makeEditor(doc: FakeDoc, options = { tabSize: 4, insertSpaces: false }) {
	let applied = 0
	const editor = {
		document: doc,
		options,
		appliedCount: () => applied,
		async edit(cb: (builder: { replace(range: unknown, text: string): void }) => void): Promise<boolean> {
			applied += 1
			const edits: Array<{
				range: { start: { line: number; character: number }; end: { line: number; character: number } }
				text: string
			}> = []
			cb({ replace: (range, text) => edits.push({ range: range as never, text }) })
			const sorted = [...edits].sort((a, b) => b.range.start.line - a.range.start.line)
			for (const e of sorted) {
				const line = doc.lines[e.range.start.line] ?? ""
				const merged = line.slice(0, e.range.start.character) + e.text + line.slice(e.range.end.character)
				doc.lines.splice(e.range.start.line, 1, merged)
			}
			doc.version += 1
			doc.lineCount = doc.lines.length
			return true
		},
	}
	return editor
}

function makeModule(editor: unknown, providerImpl?: () => Promise<unknown>) {
	const calls: Array<{ command: string; uri: string; options: unknown }> = []
	const module = {
		Uri: { file: (fsPath: string) => ({ fsPath, scheme: "file", toString: () => `file://${fsPath}` }) },
		window: { visibleTextEditors: [editor] },
		commands: {
			executeCommand: async (command: string, ...args: unknown[]) => {
				const uri = args[0] as { toString(): string }
				calls.push({ command, uri: uri.toString(), options: args[1] })
				if (providerImpl !== undefined) return await providerImpl()
				return EDIT_RESULT
			},
		},
	}
	return { providerCalls: calls, module }
}

/** Register the REAL format_document tool through the runtime builder. */
async function registerTool(
	grants: NativeFormatterApprovalGrantStore,
	module: unknown,
	over: { resolveWorkspaceTrust?: () => boolean; formatDocumentIsCancelled?: () => boolean } = {},
) {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: ROOT,
		resolveWorkspaceTrust: over.resolveWorkspaceTrust ?? (() => true),
		formatDocumentIsOperationApproved: (operationId: string, requestPath: string) =>
			grants.isApproved(operationId, requestPath),
		formatDocumentRegistry: new RevisionConditionalOperationRegistry(),
		formatDocumentEditorModule: module as never,
		...(over.formatDocumentIsCancelled !== undefined ? { formatDocumentIsCancelled: over.formatDocumentIsCancelled } : {}),
	})
	const tool = tools.find((t) => t.name === FORMAT_DOCUMENT_TOOL_NAME)
	if (tool === undefined) throw new Error("format_document tool was not registered")
	return tool
}

/** Dispatch through the registered AgentTool exactly as the runtime would. */
async function dispatch(tool: Awaited<ReturnType<typeof registerTool>>, relPath: string, toolCallId?: string) {
	const context: Record<string, unknown> = {
		agentId: "q1-witness",
		iteration: 1,
		signal: new AbortController().signal,
	}
	if (toolCallId !== undefined) context.toolCallId = toolCallId
	return (await tool.execute({ path: relPath }, context as never)) as { outcome: string }
}

/** The REAL incumbent approval PRODUCER wrapper + a controlled decision fixture. */
function producerFor(grants: NativeFormatterApprovalGrantStore, approve: (req: ToolApprovalRequest) => boolean) {
	return createNativeFormatterApprovalProducer(
		async (request: ToolApprovalRequest): Promise<ToolApprovalResult> => ({ approved: approve(request) }),
		grants,
	)
}

async function decideApproval(grants: NativeFormatterApprovalGrantStore, approve: boolean, toolCallId: string, relPath: string) {
	const producer = producerFor(grants, () => approve)
	if (producer === undefined) throw new Error("producer must exist")
	await producer({
		toolName: FORMAT_DOCUMENT_TOOL_NAME,
		toolCallId,
		input: { path: relPath },
	} as never)
}

beforeEach(() => {
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
})
afterEach(() => {
	resetDogfoodFeatureActivationProfile()
})
describe("SDT-02 Q1 — production approval producer -> registered consumer", () => {
	it("POSITIVE: approved decision through the real wrapper authorizes the registered tool end to end", async () => {
		const grants = new NativeFormatterApprovalGrantStore()
		await decideApproval(grants, true, "call-1", REL)
		expect(grants.isApproved("call-1", REL)).toBe(true)
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		const { module, providerCalls } = makeModule(editor)
		const tool = await registerTool(grants, module)
		const result = await dispatch(tool, REL, "call-1")
		expect(providerCalls.length).toBe(1)
		expect(providerCalls[0].command).toBe("vscode.executeFormatDocumentProvider")
		expect(result.outcome).toBe("committed")
		expect(editor.appliedCount()).toBe(1)
		expect(doc.lines[0]).toBe("FORMATTED")
		// explicit no-save: the ONLY command executed was the provider proposal
		expect(providerCalls.map((c) => c.command)).toEqual(["vscode.executeFormatDocumentProvider"])
	})

	it("NEGATIVE: denial / no-identity / wrong-call / revoked authorize nothing, approved control still works", async () => {
		// denial
		{
			const grants = new NativeFormatterApprovalGrantStore()
			await decideApproval(grants, false, "call-d", REL)
			const doc = makeDoc(["hello", "world"])
			const editor = makeEditor(doc)
			const { module, providerCalls } = makeModule(editor)
			const tool = await registerTool(grants, module)
			const r = await dispatch(tool, REL, "call-d")
			expect(providerCalls.length, "denial").toBe(0)
			expect(editor.appliedCount(), "denial").toBe(0)
			expect(r.outcome, "denial").toBe("authority_unavailable")
		}
		// missing trusted call identity
		{
			const grants = new NativeFormatterApprovalGrantStore()
			await decideApproval(grants, true, "call-m", REL)
			const doc = makeDoc(["hello", "world"])
			const editor = makeEditor(doc)
			const { module, providerCalls } = makeModule(editor)
			const tool = await registerTool(grants, module)
			const r = await dispatch(tool, REL)
			expect(providerCalls.length, "no-identity").toBe(0)
			expect(editor.appliedCount(), "no-identity").toBe(0)
			expect(r.outcome, "no-identity").toBe("authority_unavailable")
		}
		// wrong call id
		{
			const grants = new NativeFormatterApprovalGrantStore()
			await decideApproval(grants, true, "call-1", REL)
			const doc = makeDoc(["hello", "world"])
			const editor = makeEditor(doc)
			const { module, providerCalls } = makeModule(editor)
			const tool = await registerTool(grants, module)
			await dispatch(tool, REL, "call-2")
			expect(providerCalls.length, "wrong-call").toBe(0)
			expect(editor.appliedCount(), "wrong-call").toBe(0)
		}
		// revoked grant
		{
			const grants = new NativeFormatterApprovalGrantStore()
			await decideApproval(grants, true, "call-r", REL)
			await decideApproval(grants, false, "call-r", REL)
			expect(grants.isApproved("call-r", REL)).toBe(false)
			const doc = makeDoc(["hello", "world"])
			const editor = makeEditor(doc)
			const { module, providerCalls } = makeModule(editor)
			const tool = await registerTool(grants, module)
			await dispatch(tool, REL, "call-r")
			expect(providerCalls.length, "revoked").toBe(0)
			expect(editor.appliedCount(), "revoked").toBe(0)
		}
		// approved control still works after the negatives
		{
			const grants = new NativeFormatterApprovalGrantStore()
			await decideApproval(grants, true, "call-ok", REL)
			const doc = makeDoc(["hello", "world"])
			const editor = makeEditor(doc)
			const { module, providerCalls } = makeModule(editor)
			const tool = await registerTool(grants, module)
			const r = await dispatch(tool, REL, "call-ok")
			expect(providerCalls.length, "control").toBe(1)
			expect(r.outcome, "control").toBe("committed")
		}
	})
	it("ACROSS AWAIT: trust revoked while the provider is pending -> no guarded effect", async () => {
		const grants = new NativeFormatterApprovalGrantStore()
		await decideApproval(grants, true, "call-a", REL)
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		let release!: (v: unknown) => void
		const gate = new Promise((res) => {
			release = res
		})
		let entered!: () => void
		const enteredP = new Promise<void>((res) => {
			entered = res
		})
		const { module, providerCalls } = makeModule(editor, async () => {
			entered()
			return await gate
		})
		let trusted = true
		const tool = await registerTool(grants, module, { resolveWorkspaceTrust: () => trusted })
		const pending = dispatch(tool, REL, "call-a")
		await enteredP
		trusted = false
		release(EDIT_RESULT)
		const r = await pending
		expect(providerCalls.length).toBe(1)
		expect(editor.appliedCount()).toBe(0)
		expect(r.outcome).toBe("workspace_untrusted")
	})

	it("EXACT REPLAY: the same trusted call observes the ORIGINAL terminal result with no second dispatch", async () => {
		const grants = new NativeFormatterApprovalGrantStore()
		await decideApproval(grants, true, "call-rep", REL)
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		const { module, providerCalls } = makeModule(editor)
		const tool = await registerTool(grants, module)
		const first = await dispatch(tool, REL, "call-rep")
		expect(first.outcome).toBe("committed")
		expect(doc.version).toBe(2)
		const second = await dispatch(tool, REL, "call-rep")
		expect(providerCalls.length).toBe(1)
		expect(editor.appliedCount()).toBe(1)
		expect(second.outcome).toBe("committed")
	})

	it("SCOPE: an out-of-scope (symlink escape) target is refused BEFORE the provider is dispatched", async () => {
		const grants = new NativeFormatterApprovalGrantStore()
		await decideApproval(grants, true, "call-scope", REL_OUT)
		const doc = makeDoc(["hello", "world"], ABS_OUT)
		const editor = makeEditor(doc)
		const { module, providerCalls } = makeModule(editor)
		const tool = await registerTool(grants, module)
		const r = await dispatch(tool, REL_OUT, "call-scope")
		expect(providerCalls.length).toBe(0)
		expect(editor.appliedCount()).toBe(0)
		expect(r.outcome).toBe("rejected_refused")
	})
})
