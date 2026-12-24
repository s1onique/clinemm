/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1-REGISTERED-COMPOSITION-AND-MANDATORY-FORMAL-CLOSURE-01
 *
 * W3 — INTEGRATED REGISTERED-COMPOSITION WITNESSES + EXECUTABLE CORRESPONDENCE.
 *
 * Drives the REAL production seams: format_document tool -> real host adapter
 * (`createVscodeNativeFormatterHost`) with the DEFAULT invocation-lifecycle
 * owner (no registry injected) -> the real approval grant store -> the pure
 * formatter relation -> the incumbent guarded adapter.
 *
 * Evidence class: SYNTHETIC_REAL — a controlled `vscode`-shaped editor
 * transport + controlled clock, no native extension host, no GUI. NOT a
 * live/native claim.
 */
import * as path from "node:path"
import { describe, expect, it } from "vitest"
import { createFormatDocumentTool } from "./format-document-tool"
import { createVscodeNativeFormatterHost } from "./native-document-formatter-vscode-host"
import { resolveEffectiveFormattingOptions, strictTextFieldEdits } from "./native-document-formatter-vscode-host"
import { NativeFormatterApprovalGrantStore } from "./native-formatter-approval-grants"
import { RevisionConditionalOperationRegistry } from "./revision-conditional-editor-mutation"

// The real repository root is the authorized task root (no disposable
// workspace is created); the fake document identity points at an in-root file.
const ROOT = path.resolve(__dirname, "../../../..")
const REL = "apps/vscode/package.json"
const ABS = path.resolve(ROOT, REL)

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

function makeDoc(lines: string[]): FakeDoc {
	const doc: FakeDoc = {
		uri: { fsPath: ABS, scheme: "file", toString: () => `file://${ABS}` },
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

interface FakeEditor {
	document: FakeDoc
	options?: { tabSize?: unknown; insertSpaces?: unknown }
	edit(cb: (builder: { replace(range: unknown, text: string): void }) => void): Promise<boolean>
	appliedCount(): number
}

function makeEditor(doc: FakeDoc, options = { tabSize: 4, insertSpaces: false }): FakeEditor {
	let applied = 0
	const editor: FakeEditor = {
		document: doc,
		options,
		appliedCount: () => applied,
		async edit(cb) {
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

function makeModule(editor: FakeEditor, providerResult: unknown, onProvider?: () => void) {
	const providerCalls: Array<{ command: string; uri: string; options: unknown }> = []
	const module = {
		Uri: {
			file: (fsPath: string) => ({ fsPath, scheme: "file", toString: () => `file://${fsPath}` }),
		},
		window: { visibleTextEditors: [editor] },
		commands: {
			executeCommand: async (command: string, ...args: unknown[]) => {
				const uri = args[0] as { toString(): string }
				providerCalls.push({ command, uri: uri.toString(), options: args[1] })
				onProvider?.()
				return providerResult
			},
		},
	}
	return { providerCalls, module }
}

const EDIT_RESULT = [
	{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } }, newText: "FORMATTED" },
]

function makeHost(
	module: ReturnType<typeof makeModule>["module"],
	grants: NativeFormatterApprovalGrantStore,
	over: Partial<Parameters<typeof createVscodeNativeFormatterHost>[0]> = {},
) {
	return createVscodeNativeFormatterHost({
		workspaceRoot: ROOT,
		resolveWorkspaceTrust: () => true,
		resolveActivationEnabled: () => true,
		isOperationApproved: (callId: string, reqPath: string) => grants.isApproved(callId, reqPath),
		registry: new RevisionConditionalOperationRegistry(),
		loadVscodeModule: () => module as never,
		...over,
	})
}

describe("SDT-02-C2-C1-C1 R1/R2 — approved registered positive through the DEFAULT lifecycle owner", () => {
	it("approves via the real grant store and commits through the default registry owner", async () => {
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		const grants = new NativeFormatterApprovalGrantStore()
		const { module, providerCalls } = makeModule(editor, EDIT_RESULT)
		grants.grant("call-1", REL)
		// NO invocationRegistry injected: the host must allocate its own owner.
		const host = makeHost(module, grants)
		const result = await host({ path: REL }, "call-1", { trustedCallId: "call-1", isCancelled: () => false })
		expect(providerCalls.length).toBe(1)
		expect(providerCalls[0].command).toBe("vscode.executeFormatDocumentProvider")
		expect(result.outcome).toBe("committed")
		expect(editor.appliedCount()).toBe(1)
		expect(doc.lines[0]).toBe("FORMATTED")
	})

	it("refuses every authority negative pre-provider (zero provider, zero native effect)", async () => {
		const cases: Array<{ name: string; setup: (g: NativeFormatterApprovalGrantStore) => void; call: string }> = [
			{ name: "no-grant", setup: () => {}, call: "call-1" },
			{ name: "wrong-call", setup: (g) => g.grant("call-2", REL), call: "call-1" },
			{ name: "wrong-path", setup: (g) => g.grant("call-1", "apps/vscode/other.json"), call: "call-1" },
			{ name: "empty-call", setup: (g) => g.grant("call-1", REL), call: "" },
		]
		for (const c of cases) {
			const doc = makeDoc(["hello", "world"])
			const editor = makeEditor(doc)
			const grants = new NativeFormatterApprovalGrantStore()
			c.setup(grants)
			const { module, providerCalls } = makeModule(editor, EDIT_RESULT)
			const host = makeHost(module, grants)
			const result = await host({ path: REL }, c.call, {
				...(c.call.length > 0 ? { trustedCallId: c.call } : {}),
				isCancelled: () => false,
			})
			expect(providerCalls.length, c.name).toBe(0)
			expect(editor.appliedCount(), c.name).toBe(0)
			expect(result.outcome, c.name).not.toBe("committed")
		}
	})

	it("R3 — terminal replay after the committed edit (version moved) returns the ORIGINAL result, no second provider/effect", async () => {
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		const grants = new NativeFormatterApprovalGrantStore()
		const { module, providerCalls } = makeModule(editor, EDIT_RESULT)
		grants.grant("call-r", REL)
		const host = makeHost(module, grants)
		const first = await host({ path: REL }, "call-r", { trustedCallId: "call-r", isCancelled: () => false })
		expect(first.outcome).toBe("committed")
		expect(doc.version).toBe(2)
		// The document version moved because the ORIGINAL effect committed. The
		// same trusted call/request must observe the original terminal result.
		const second = await host({ path: REL }, "call-r", { trustedCallId: "call-r", isCancelled: () => false })
		expect(providerCalls.length).toBe(1)
		expect(editor.appliedCount()).toBe(1)
		expect(second.outcome).toBe("committed")
	})

	it("R5 — the format_document tool refuses without a trusted runtime call identity", async () => {
		const run = async () => {
			throw new Error("host runner must not be invoked without a trusted identity")
		}
		const tool = createFormatDocumentTool({ run: run as never })
		const result = (await tool.execute({ path: REL }, { agentId: "a", iteration: 1 } as never)) as {
			outcome: string
		}
		expect(result.outcome).toBe("authority_unavailable")
	})

	it("R4 — an exhausted budget (0 ms) refuses BEFORE the provider is called", async () => {
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		const grants = new NativeFormatterApprovalGrantStore()
		const { module, providerCalls } = makeModule(editor, EDIT_RESULT)
		grants.grant("call-z", REL)
		const host = makeHost(module, grants, { providerWaitMs: 0 })
		const result = await host({ path: REL }, "call-z", { trustedCallId: "call-z", isCancelled: () => false })
		expect(providerCalls.length).toBe(0)
		expect(result.outcome).toBe("provider_timeout")
	})

	it("R1 — revocation of activation across the transaction refuses with zero effect", async () => {
		const doc = makeDoc(["hello", "world"])
		const editor = makeEditor(doc)
		const grants = new NativeFormatterApprovalGrantStore()
		let activation = true
		const { module, providerCalls } = makeModule(editor, EDIT_RESULT, () => {
			activation = false
		})
		grants.grant("call-a", REL)
		const host = makeHost(module, grants, { resolveActivationEnabled: () => activation })
		const result = await host({ path: REL }, "call-a", { trustedCallId: "call-a", isCancelled: () => false })
		expect(providerCalls.length).toBe(1)
		expect(editor.appliedCount()).toBe(0)
		expect(result.outcome).toBe("activation_disabled")
	})
})

describe("SDT-02-C2-C1-C1 — executable correspondence (production rows vs verified-model oracle)", () => {
	// Oracle rows are MODEL-DERIVED, emitted by executing the verified successor
	// model harness (`dafny run --target:py sdt02c2c1.correspondence-harness.dfy`).
	const ORACLE = [
		"SDT02C2C1_GNT|exact|approved=true",
		"SDT02C2C1_GNT|no-grant|approved=false",
		"SDT02C2C1_GNT|wrong-call|approved=false",
		"SDT02C2C1_GNT|wrong-path|approved=false",
		"SDT02C2C1_GNT|empty-call|approved=false",
		"SDT02C2C1_GNT|empty-path|approved=false",
		"SDT02C2C1_ADM|all-ok|admitted=true",
		"SDT02C2C1_ADM|no-trusted-id|admitted=false",
		"SDT02C2C1_ADM|not-approved|admitted=false",
		"SDT02C2C1_ADM|activation-off|admitted=false",
		"SDT02C2C1_ADM|untrusted|admitted=false",
		"SDT02C2C1_ADM|subject-absent|admitted=false",
		"SDT02C2C1_ADM|cancelled|admitted=false",
		"SDT02C2C1_EFF|unchanged-ok|effect=true",
		"SDT02C2C1_EFF|version-moved|effect=false",
		"SDT02C2C1_EFF|activation-revoked|effect=false",
		"SDT02C2C1_EFF|trust-revoked|effect=false",
		"SDT02C2C1_EFF|cancelled|effect=false",
		"SDT02C2C1_EFF|deadline-exceeded|effect=false",
		"SDT02C2C1_LIFE|start|provider=0|mutation=0|terminal=false|stopped=false",
		"SDT02C2C1_LIFE|reserve|provider=0|mutation=0|terminal=false|stopped=false",
		"SDT02C2C1_LIFE|provider|provider=1|mutation=0|terminal=false|stopped=false",
		"SDT02C2C1_LIFE|provider-dup|provider=1|mutation=0|terminal=false|stopped=false",
		"SDT02C2C1_LIFE|mutation|provider=1|mutation=1|terminal=false|stopped=false",
		"SDT02C2C1_LIFE|mutation-dup|provider=1|mutation=1|terminal=false|stopped=false",
		"SDT02C2C1_LIFE|terminal-then-provider|provider=0|mutation=0|terminal=true|stopped=false",
		"SDT02C2C1_LIFE|stopped-then-provider|provider=0|mutation=0|terminal=false|stopped=true",
		"SDT02C2C1_ING|valid|admitted=true",
		"SDT02C2C1_ING|malformed|admitted=false",
		"SDT02C2C1_ING|oversized|admitted=false",
		"SDT02C2C1_OPT|tab4-notspaces|preserved=true",
		"SDT02C2C1_OPT|tab2-spaces|preserved=true",
	]

	function gntRow(id: string, g: NativeFormatterApprovalGrantStore, call: string, p: string): string {
		return `SDT02C2C1_GNT|${id}|approved=${g.isApproved(call, p)}`
	}

	it("GNT — grant-store rows equal the model oracle", () => {
		const rows: string[] = []
		const store = new NativeFormatterApprovalGrantStore()
		store.grant("call-1", "a.ts")
		rows.push(gntRow("exact", store, "call-1", "a.ts"))
		rows.push(gntRow("no-grant", new NativeFormatterApprovalGrantStore(), "call-1", "a.ts"))
		const s2 = new NativeFormatterApprovalGrantStore()
		s2.grant("call-2", "a.ts")
		rows.push(gntRow("wrong-call", s2, "call-1", "a.ts"))
		const s3 = new NativeFormatterApprovalGrantStore()
		s3.grant("call-1", "b.ts")
		rows.push(gntRow("wrong-path", s3, "call-1", "a.ts"))
		rows.push(gntRow("empty-call", store, "", "a.ts"))
		rows.push(gntRow("empty-path", store, "call-1", ""))
		expect(rows).toEqual(ORACLE.slice(0, 6))
	})

	it("ING — strict TextEdit ingress rows equal the model oracle", () => {
		const ok = strictTextFieldEdits([
			{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } }, newText: "x" },
		])
		const bad = strictTextFieldEdits([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "x" }])
		const huge = strictTextFieldEdits(
			Array.from({ length: 400 }, () => ({
				range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
				newText: "x",
			})),
		)
		const rows = [
			`SDT02C2C1_ING|valid|admitted=${ok.kind === "ok"}`,
			`SDT02C2C1_ING|malformed|admitted=${bad.kind === "ok"}`,
			`SDT02C2C1_ING|oversized|admitted=${huge.kind === "ok"}`,
		]
		expect(rows).toEqual(ORACLE.slice(27, 30))
	})

	it("OPT — effective options acceptance rows equal the model oracle", () => {
		const r1 = resolveEffectiveFormattingOptions({ tabSize: 4, insertSpaces: false })
		const r2 = resolveEffectiveFormattingOptions({ tabSize: 2, insertSpaces: true })
		const rows = [
			`SDT02C2C1_OPT|tab4-notspaces|preserved=${r1?.tabSize === 4 && r1.insertSpaces === false}`,
			`SDT02C2C1_OPT|tab2-spaces|preserved=${r2?.tabSize === 2 && r2.insertSpaces === true}`,
		]
		expect(rows).toEqual(ORACLE.slice(30, 32))
	})
})
