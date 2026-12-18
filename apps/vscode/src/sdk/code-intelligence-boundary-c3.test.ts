/**
 * ACT-CLINEMM-ALS-04-C3 — authority continuity and hover closure witnesses.
 *
 * Composed witnesses for F13 (coherent source + all disclosed target
 * authorization at the ACTUAL dispatch/publication boundary), F14 (temporal
 * discriminator: a target accepted initially and again in the final pass is
 * later revoked), F16 (hover safely refused), and the K01 alias control
 * through the REAL VS Code host adapter + REAL incumbent read policy.
 *
 * Deterministic barriers (deferred promises) stage the timing; the incumbent
 * `ClineIgnoreController` is the real read policy. No sleeps are used as proof
 * of causality.
 *
 * Evidence class: REAL_PRODUCTION_SEAM for the tool/adapter/session-authority
 * and incumbent read policy; SYNTHETIC_REAL for the provider payload and the
 * deterministic barrier/timing shape. S08 (built-in TS/JS provider) is NOT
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
	type CodeIntelligenceHost,
	type CodeIntelligenceReadDecision,
	type CodeIntelligenceResult,
	createCodeIntelligenceTool,
} from "./code-intelligence-tool"
import { type VscodeCodeIntelligenceModule } from "./code-intelligence-vscode-host"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never
const SOURCE = "a.ts"
const TARGET_A = "b.ts"
const TARGET_B = "c.ts"
const DENIED = "denied.ts"
const SENTINEL = "C3_HOVER_SENTINEL_DO_NOT_DISCLOSE"
const LINES = "const v = 1\nexport const x = 2\nexport const y = 3\n"

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "als04c3-witness", iteration: 1, ...overrides } as AgentToolContext
}

function deferred<T = void>(): { promise: Promise<T>; resolve: (value: T) => void } {
	let resolveFn: ((value: T) => void) | undefined
	const promise = new Promise<T>((resolve) => {
		resolveFn = resolve
	})
	return { promise, resolve: (value: T) => resolveFn?.(value) }
}

interface DecisionObs {
	readonly via: string
	readonly path: string
	readonly decision: CodeIntelligenceReadDecision
}

interface ControlledHost {
	host: CodeIntelligenceHost
	observations: DecisionObs[]
	trace: string[]
	dispatchCalls: Array<{ command: string; absolutePath: string; line: number; character: number }>
	documentCalls: number
	denied: Set<string>
	setDispatch(fn: () => unknown): void
	setBarrier(fn: ((label: string, absolutePath: string, count: number) => Promise<void> | undefined) | undefined): void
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

function snapshotForSource() {
	return {
		documentId: "doc-c3",
		version: 1,
		isDirty: false,
		lineCount: 3,
		lineLength: (line: number) => (line >= 1 && line <= 3 ? 20 : undefined),
	}
}

// The host double keeps the incumbent controller as the real read policy; the
// two extra capabilities (peekReadDecision / resolveAuthorityRevision) are the
// C3 coherent seam (ignored by ENTRY_HEAD, consumed after repair).
function createControlledHost(workspace: string, controller: ClineIgnoreController): ControlledHost {
	const observations: DecisionObs[] = []
	const trace: string[] = []
	const dispatchCalls: Array<{ command: string; absolutePath: string; line: number; character: number }> = []
	const denied = new Set<string>()
	const counts = new Map<string, number>()
	let dispatchFn: () => unknown = () => []
	let barrier: ((label: string, absolutePath: string, count: number) => Promise<void> | undefined) | undefined
	let documentCalls = 0
	const revision = 1

	const nextCount = (label: string, absolutePath: string): number => {
		const key = `${label}:${absolutePath}`
		const next = (counts.get(key) ?? 0) + 1
		counts.set(key, next)
		return next
	}
	const decide = (absolutePath: string): CodeIntelligenceReadDecision => {
		if (denied.has(absolutePath)) return "denied"
		try {
			return controller.validateAccess(absolutePath) ? "allowed" : "denied"
		} catch {
			return "unavailable"
		}
	}
	const host: CodeIntelligenceHost & {
		peekReadDecision(absolutePath: string): CodeIntelligenceReadDecision
		resolveAuthorityRevision(): number
	} = {
		resolveWorkspaceRoot: () => workspace,
		isWorkspaceTrusted: () => true,
		classifyPath: async (absolutePath) => {
			const n = nextCount("classify", absolutePath)
			const hold = barrier?.("classify", absolutePath, n)
			if (hold !== undefined) {
				trace.push(`barrier:classify:${path.basename(absolutePath)}:${n}`)
				await hold
			}
			const { classifyEditTarget } = await import("./editor-path-authority")
			return await classifyEditTarget(absolutePath, workspace)
		},
		authorizeReadPath: async (absolutePath) => {
			const n = nextCount("authorize", absolutePath)
			const hold = barrier?.("authorize", absolutePath, n)
			if (hold !== undefined) {
				trace.push(`barrier:authorize:${path.basename(absolutePath)}:${n}`)
				await hold
			}
			const decision = decide(absolutePath)
			observations.push({ via: "authorize", path: absolutePath, decision })
			trace.push(`authorize:${path.basename(absolutePath)}:${n}:${decision}`)
			return decision
		},
		peekReadDecision: (absolutePath) => {
			const decision = decide(absolutePath)
			observations.push({ via: "peek", path: absolutePath, decision })
			trace.push(`peek:${path.basename(absolutePath)}:${decision}`)
			return decision
		},
		resolveAuthorityRevision: () => revision,
		resolveSourceDocument: async () => {
			documentCalls += 1
			return snapshotForSource()
		},
		peekSourceDocument: () => snapshotForSource(),
		dispatchProviderCommand: async (command, absolutePath, line, character) => {
			dispatchCalls.push({ command, absolutePath, line, character })
			trace.push(`dispatch:${path.basename(absolutePath)}`)
			return await dispatchFn()
		},
	}
	return {
		host,
		observations,
		trace,
		dispatchCalls,
		get documentCalls() {
			return documentCalls
		},
		denied,
		setDispatch: (fn) => {
			dispatchFn = fn
		},
		setBarrier: (fn) => {
			barrier = fn
		},
	}
}

// Minimal editor double for the real adapter (used by the alias witness).
function createEditorDouble() {
	let documents: Array<{
		uri: { fsPath: string; scheme: string }
		version: number
		isDirty: boolean
		lineCount: number
		lineAt(lineZeroBased: number): { text: string }
	}> = []
	let dispatchFn: (call: { command: string; fsPath: string }) => unknown = () => []
	const dispatch: Array<{ command: string; fsPath: string }> = []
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
				const call = { command, fsPath: (args[0] as { fsPath: string }).fsPath }
				dispatch.push(call)
				return await dispatchFn(call)
			},
		},
	}
	return {
		module,
		dispatch,
		opens,
		setDocuments: (next: typeof documents) => {
			documents = next
		},
		setDispatch: (fn: typeof dispatchFn) => {
			dispatchFn = fn
		},
	}
}

function makeDocument(absolutePath: string, lines: string[], version = 1) {
	return {
		uri: { fsPath: absolutePath, scheme: "file" },
		version,
		isDirty: false,
		lineCount: lines.length,
		lineAt: (lineZeroBased: number) => ({ text: lines[lineZeroBased] ?? "" }),
	}
}

describe("ACT-CLINEMM-ALS-04-C3 — authority continuity (F13/F14), hover (F16), alias (K01)", () => {
	let workspace: string
	let controller: ClineIgnoreController

	beforeEach(async () => {
		workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c3-")))
		fs.writeFileSync(path.join(workspace, SOURCE), LINES)
		fs.writeFileSync(path.join(workspace, TARGET_A), LINES)
		fs.writeFileSync(path.join(workspace, TARGET_B), LINES)
		fs.writeFileSync(path.join(workspace, DENIED), `export const S = "${SENTINEL}"\n`)
		fs.writeFileSync(path.join(workspace, ".clineignore"), `${DENIED}\n`)
		controller = new ClineIgnoreController(workspace)
		await controller.initialize()
	})

	afterEach(async () => {
		await controller.dispose()
		resetDogfoodFeatureActivationProfile()
		fs.rmSync(workspace, { recursive: true, force: true })
	})

	it("K02 dispatch withdrawal: source read revoked during a pre-dispatch await dispatches nothing", async () => {
		const h = createControlledHost(workspace, controller)
		const sourceAbs = path.join(workspace, SOURCE)
		const reached = deferred()
		const hold = deferred()
		h.setBarrier((label, absolutePath, n) => {
			if (label === "classify" && absolutePath === sourceAbs && n === 2) {
				reached.resolve()
				return hold.promise
			}
			return undefined
		})
		h.setDispatch(() => [location(path.join(workspace, TARGET_A), 0, 0, 0, 1)])
		const tool = createCodeIntelligenceTool({ host: h.host })
		const pending = tool.execute({ operation: "definition", path: SOURCE, line: 1, column: 1 }, context())
		await reached.promise
		expect(h.observations.some((o) => o.path === sourceAbs && o.decision === "allowed")).toBe(true)
		h.denied.add(sourceAbs)
		hold.resolve()

		const result = (await pending) as CodeIntelligenceResult
		expect(result.status).toBe("unauthorized")
		expect(result.reason).toBe("source_read_denied")
		expect(result.locations).toBeUndefined()
		expect(h.dispatchCalls).toHaveLength(0)
		expect(h.observations.some((o) => o.path === sourceAbs && o.decision === "denied")).toBe(true)
	})

	it("K02 control: withdrawal before document admission opens no document and dispatches nothing", async () => {
		const h = createControlledHost(workspace, controller)
		const sourceAbs = path.join(workspace, SOURCE)
		const reached = deferred()
		const hold = deferred()
		h.setBarrier((label, absolutePath, n) => {
			if (label === "authorize" && absolutePath === sourceAbs && n === 1) {
				reached.resolve()
				return hold.promise
			}
			return undefined
		})
		h.setDispatch(() => [location(path.join(workspace, TARGET_A), 0, 0, 0, 1)])
		const tool = createCodeIntelligenceTool({ host: h.host })
		const pending = tool.execute({ operation: "definition", path: SOURCE, line: 1, column: 1 }, context())
		await reached.promise
		h.denied.add(sourceAbs)
		hold.resolve()

		const result = (await pending) as CodeIntelligenceResult
		expect(result.status).toBe("unauthorized")
		expect(result.reason).toBe("source_read_denied")
		expect(h.documentCalls).toBe(0)
		expect(h.dispatchCalls).toHaveLength(0)
	})

	it("K03 publication withdrawal (source): source revoked while target authorization is held publishes no payload", async () => {
		const h = createControlledHost(workspace, controller)
		const sourceAbs = path.join(workspace, SOURCE)
		const targetBAbs = path.join(workspace, TARGET_B)
		const reached = deferred()
		const hold = deferred()
		h.setBarrier((label, absolutePath, n) => {
			if (label === "authorize" && absolutePath === targetBAbs && n === 2) {
				reached.resolve()
				return hold.promise
			}
			return undefined
		})
		h.setDispatch(() => [location(targetBAbs, 0, 0, 0, 5)])
		const tool = createCodeIntelligenceTool({ host: h.host })
		const pending = tool.execute({ operation: "definition", path: SOURCE, line: 1, column: 1 }, context())
		await reached.promise
		const sourceAllowedBeforeHold = h.observations.filter(
			(o) => o.path === sourceAbs && o.decision === "allowed",
		).length
		expect(sourceAllowedBeforeHold).toBeGreaterThanOrEqual(3)
		h.denied.add(sourceAbs)
		hold.resolve()

		const result = (await pending) as CodeIntelligenceResult
		expect(result.locations).toBeUndefined()
		expect(result.locationCount).toBeUndefined()
		expect(JSON.stringify(result)).not.toContain(TARGET_B)
		expect(h.trace).toContain(`barrier:authorize:${TARGET_B}:2`)
		expect(h.trace).toContain(`authorize:${TARGET_B}:2:allowed`)
	})

	it("K03 publication withdrawal (target): target accepted initially AND in final pass is not published after revocation", async () => {
		const h = createControlledHost(workspace, controller)
		const targetAAbs = path.join(workspace, TARGET_A)
		const targetBAbs = path.join(workspace, TARGET_B)
		const reached = deferred()
		const hold = deferred()
		h.setBarrier((label, absolutePath, n) => {
			if (label === "authorize" && absolutePath === targetBAbs && n === 2) {
				reached.resolve()
				return hold.promise
			}
			return undefined
		})
		h.setDispatch(() => [location(targetAAbs, 0, 0, 0, 5), location(targetBAbs, 0, 0, 0, 5)])
		const tool = createCodeIntelligenceTool({ host: h.host })
		const pending = tool.execute({ operation: "references", path: SOURCE, line: 1, column: 1 }, context())
		await reached.promise
		const aAccepted = h.observations.filter(
			(o) => o.path === targetAAbs && o.via === "authorize" && o.decision === "allowed",
		)
		expect(aAccepted.length).toBeGreaterThanOrEqual(2)
		h.denied.add(targetAAbs)
		hold.resolve()

		const result = (await pending) as CodeIntelligenceResult
		expect(JSON.stringify(result)).not.toContain(TARGET_A)
		if (result.status === "ok") {
			expect(result.locations?.map((l) => l.path)).toEqual([TARGET_B])
		} else {
			expect(result.locations).toBeUndefined()
		}
		expect(h.trace).toContain(`barrier:authorize:${TARGET_B}:2`)
	})

	it("K03 positive control: a stable two-target result publishes both authorized targets", async () => {
		const h = createControlledHost(workspace, controller)
		h.setDispatch(() => [
			location(path.join(workspace, TARGET_A), 0, 0, 0, 5),
			location(path.join(workspace, TARGET_B), 0, 0, 0, 5),
		])
		const tool = createCodeIntelligenceTool({ host: h.host })
		const result = (await tool.execute(
			{ operation: "references", path: SOURCE, line: 1, column: 1 },
			context(),
		)) as CodeIntelligenceResult
		expect(result.status).toBe("ok")
		expect(result.locations?.map((l) => l.path)).toEqual([TARGET_A, TARGET_B])
	})

	it("K05 hover is safely refused with zero dispatch and no payload (no hidden hover route)", async () => {
		const h = createControlledHost(workspace, controller)
		h.setDispatch(() => [{ contents: [{ value: `type Leak = "${SENTINEL}"` }] }])
		const tool = createCodeIntelligenceTool({ host: h.host })
		const result = (await tool.execute(
			{ operation: "hover", path: SOURCE, line: 1, column: 1 },
			context(),
		)) as CodeIntelligenceResult
		expect(result.status).toBe("unavailable")
		expect(result.reason).toBe("hover_not_authorized")
		expect(result.hoverText).toBeUndefined()
		expect(JSON.stringify(result)).not.toContain(SENTINEL)
		expect(h.dispatchCalls).toHaveLength(0)
	})

	it("K01 alias control: the real adapter refuses to disclose a permitted alias to a denied canonical target", async () => {
		fs.symlinkSync(path.join(workspace, DENIED), path.join(workspace, "alias.ts"))
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
		const authority = createSessionCodeIntelligenceReadAuthority(workspace)
		await authority.initialize()
		try {
			const editor = createEditorDouble()
			editor.setDocuments([
				makeDocument(path.join(workspace, SOURCE), ["const v = 1", "export const x = 2", "export const y = 3"]),
			])
			editor.setDispatch(() => [location(path.join(workspace, "alias.ts"), 0, 0, 0, 5)])
			const tools = await createVscodeExtraTools(mcpHubStub, {
				cwd: workspace,
				resolveWorkspaceTrust: () => true,
				codeIntelligenceReadAuthority: (p) => authority.resolveReadAuthority(p),
				codeIntelligenceAuthorityRevision: () => (authority.isLive() ? authority.identity : 0),
				codeIntelligenceEditorModule: editor.module,
			})
			const tool = tools.find((candidate) => candidate.name === "code_intelligence") as AgentTool | undefined
			expect(tool).toBeDefined()
			const result = (await tool?.execute(
				{ operation: "definition", path: SOURCE, line: 1, column: 1 },
				context(),
			)) as CodeIntelligenceResult
			expect(JSON.stringify(result)).not.toContain("alias.ts")
			expect(result.locations ?? []).toHaveLength(0)
		} finally {
			await authority.dispose()
		}
	})
})
