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
import * as fs from "node:fs"
import * as os from "node:os"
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
	over: {
		resolveWorkspaceTrust?: () => boolean
		formatDocumentIsCancelled?: () => boolean
		cwd?: string
	} = {},
) {
	const tools = await createVscodeExtraTools(mcpHubStub, {
		cwd: over.cwd ?? ROOT,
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
		// ACT-CLINEMM-CQ-06-C3-C3-C1-SDT02-DETERMINISTIC-SCOPE-WITNESS-AND-EXECUTABLE-CAMPAIGN-01
		// Deterministic, test-owned physical symlink fixture. It makes NO
		// assumption about the checkout's node_modules topology: it creates a
		// unique temp root with a task workspace directory and a SIBLING outside
		// directory, plus a real directory symlink inside the workspace that
		// targets the outside sibling. `realpathSync` on the temp root accounts
		// for macOS `/var` -> `/private/var` path symlinks.
		const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt02-scope-")))
		try {
			const workspace = path.join(root, "workspace")
			const outside = path.join(root, "outside")
			fs.mkdirSync(workspace, { recursive: true })
			fs.mkdirSync(outside, { recursive: true })
			const insideFile = path.join(workspace, "inside.js")
			const escapeTarget = path.join(outside, "index.js")
			fs.writeFileSync(insideFile, "const hello = 1\n")
			fs.writeFileSync(escapeTarget, "const secret = 1\n")
			// A REAL directory symlink inside the task workspace -> outside sibling.
			fs.symlinkSync(outside, path.join(workspace, "escape"), "dir")

			const ESCAPE_REL = "escape/index.js"
			const INSIDE_REL = "inside.js"
			const canonicalWorkspace = fs.realpathSync(workspace)
			const canonicalOutside = fs.realpathSync(outside)

			// Fixture premises, asserted against REAL filesystem resolution
			// (canonical / component-aware checks, never string-prefix guesses).
			const escapeLexical = path.resolve(workspace, ESCAPE_REL)
			const escapeCanonical = fs.realpathSync(escapeLexical)
			const insideCanonical = fs.realpathSync(insideFile)
			// lexical escape target lies strictly INSIDE the task workspace
			expect(path.relative(workspace, escapeLexical).startsWith("..")).toBe(false)
			// canonical escape target lies OUTSIDE the task workspace...
			expect(path.relative(canonicalWorkspace, escapeCanonical).startsWith("..")).toBe(true)
			// ...and inside the sibling outside directory
			expect(path.relative(canonicalOutside, escapeCanonical).startsWith("..")).toBe(false)
			// ordinary control file resolves canonically INSIDE the task workspace
			expect(path.relative(canonicalWorkspace, insideCanonical).startsWith("..")).toBe(false)

			// --- NEGATIVE: escaping target refused BEFORE provider dispatch ---
			const grantsNeg = new NativeFormatterApprovalGrantStore()
			await decideApproval(grantsNeg, true, "call-scope", ESCAPE_REL)
			expect(grantsNeg.isApproved("call-scope", ESCAPE_REL)).toBe(true)
			const outsideBefore = fs.readFileSync(escapeTarget)
			const docNeg = makeDoc(["hello", "world"], escapeLexical)
			const editorNeg = makeEditor(docNeg)
			const { module: moduleNeg, providerCalls: providerNeg } = makeModule(editorNeg)
			const toolNeg = await registerTool(grantsNeg, moduleNeg, { cwd: workspace })
			const rNeg = await dispatch(toolNeg, ESCAPE_REL, "call-scope")
			expect(providerNeg.length).toBe(0)
			expect(editorNeg.appliedCount()).toBe(0)
			expect(rNeg.outcome).toBe("rejected_refused")
			// document state and outside fixture bytes are unchanged
			expect(docNeg.lines).toEqual(["hello", "world"])
			expect(docNeg.version).toBe(1)
			expect(fs.readFileSync(escapeTarget).equals(outsideBefore)).toBe(true)

			// --- CAUSAL DISCRIMINATION: admitted inside comparator, same
			// approval/registration configuration, distinct operation + fresh
			// editor/registry; provider called once, guarded edit applied once ---
			const grantsPos = new NativeFormatterApprovalGrantStore()
			await decideApproval(grantsPos, true, "call-scope-ok", INSIDE_REL)
			expect(grantsPos.isApproved("call-scope-ok", INSIDE_REL)).toBe(true)
			const docPos = makeDoc(["hello", "world"], path.resolve(workspace, INSIDE_REL))
			const editorPos = makeEditor(docPos)
			const { module: modulePos, providerCalls: providerPos } = makeModule(editorPos)
			const toolPos = await registerTool(grantsPos, modulePos, { cwd: workspace })
			const rPos = await dispatch(toolPos, INSIDE_REL, "call-scope-ok")
			expect(providerPos.length).toBe(1)
			expect(editorPos.appliedCount()).toBe(1)
			expect(rPos.outcome).toBe("committed")
			// the on-disk in-scope fixture file is untouched (in-memory guarded edit only)
			expect(fs.readFileSync(insideFile, "utf8")).toBe("const hello = 1\n")
		} finally {
			fs.rmSync(root, { recursive: true, force: true })
		}
	})
})
