/**
 * ACT-CLINEMM-ALS-04-C1 — COMPOSED boundary witnesses (F01–F06).
 *
 * Every witness drives the REAL production composition:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) ->
 *   the REAL `code_intelligence` tool -> the REAL VS Code host adapter ->
 *   the REAL incumbent read policy (`.clineignore` via ClineIgnoreController)
 *   and the REAL incumbent path containment (`classifyEditTarget`).
 *
 * The ONLY double is the EDITOR TRANSPORT (`vscode` module: URI/Position,
 * open-document lifecycle and `commands.executeCommand`), injected at the
 * adapter's narrow `codeIntelligenceEditorModule` seam.
 *
 * Evidence labels: REAL_PRODUCTION_SEAM (registration/policy/tool/adapter),
 * SYNTHETIC_REAL provider payload (dispatch double). NOT a built-in TS/JS
 * language provider: S08 remains NOT_ESTABLISHED.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ClineIgnoreController } from "@/core/ignore/ClineIgnoreController"
import { CODE_INTELLIGENCE_PROVIDER_COMMANDS, type CodeIntelligenceResult } from "./code-intelligence-tool"
import { CODE_INTELLIGENCE_HOST_LANE, type VscodeCodeIntelligenceModule } from "./code-intelligence-vscode-host"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { createVscodeExtraTools } from "./vscode-runtime-builder"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "als04c1-witness", iteration: 1, ...overrides } as AgentToolContext
}

interface FakeDocument {
	uri: { fsPath: string; scheme: string }
	version: number
	isDirty: boolean
	lineCount: number
	lineAt(lineZeroBased: number): { text: string }
}

function makeDocument(absolutePath: string, lines: string[], version = 1): FakeDocument {
	return {
		uri: { fsPath: absolutePath, scheme: "file" },
		version,
		isDirty: false,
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
	setOpenHook(fn: ((fsPath: string) => Promise<FakeDocument | undefined>) | undefined): void
	setDispatch(fn: (call: DispatchCall) => unknown): void
}

function createEditorDouble(): EditorDouble {
	let documents: FakeDocument[] = []
	let openHook: ((fsPath: string) => Promise<FakeDocument | undefined>) | undefined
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
				if (openHook !== undefined) {
					const hooked = await openHook(uri.fsPath)
					if (hooked !== undefined) return hooked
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
		setOpenHook: (fn) => {
			openHook = fn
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

describe("ACT-CLINEMM-ALS-04-C1 — read authority, publication continuity, bounds, composed route", () => {
	let workspace: string
	let outside: string
	let ignoreController: ClineIgnoreController
	let editor: EditorDouble
	let trusted: boolean

	const SOURCE = "a.ts"
	const DENIED = "denied.ts"
	const SENTINEL = "SENTINEL_DO_NOT_DISCLOSE"

	beforeEach(async () => {
		workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c1-ws-")))
		outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04c1-out-")))
		fs.writeFileSync(path.join(workspace, SOURCE), "const value = 1\nexport const other = value\n")
		fs.writeFileSync(path.join(workspace, DENIED), `export const DENIED = "${SENTINEL}"\n`)
		fs.writeFileSync(path.join(workspace, ".clineignore"), `${DENIED}\n`)
		fs.writeFileSync(path.join(outside, "secret.ts"), "export const OUTSIDE = 1\n")
		// The REAL incumbent read policy: .clineignore rules, loaded by the
		// incumbent controller (watcher disposed; the loaded rules persist).
		ignoreController = new ClineIgnoreController(workspace)
		await ignoreController.initialize()
		await ignoreController.dispose()
		editor = createEditorDouble()
		editor.setDocuments([makeDocument(path.join(workspace, SOURCE), ["const value = 1", "export const other = value"])])
		trusted = true
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_CODE_INTELLIGENCE: "1" })
	})

	afterEach(() => {
		CODE_INTELLIGENCE_HOST_LANE.release()
		resetDogfoodFeatureActivationProfile()
		fs.rmSync(workspace, { recursive: true, force: true })
		fs.rmSync(outside, { recursive: true, force: true })
	})

	async function buildRegisteredTool(
		overrides: {
			readAuthority?: (absolutePath: string) => boolean | "unavailable" | undefined
			trust?: () => boolean | undefined
		} = {},
	): Promise<AgentTool> {
		const tools = await createVscodeExtraTools(mcpHubStub, {
			cwd: workspace,
			resolveWorkspaceTrust: overrides.trust ?? (() => trusted),
			codeIntelligenceReadAuthority:
				"readAuthority" in overrides
					? overrides.readAuthority
					: (absolutePath: string) => ignoreController.validateAccess(absolutePath),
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

	describe("F01 — incumbent read authority (source and disclosed targets)", () => {
		it("refuses a source denied by the incumbent read policy before any open or dispatch", async () => {
			const tool = await buildRegisteredTool()
			editor.setDispatch(() => [location(path.join(workspace, SOURCE), 0, 0, 0, 5)])

			const result = await call(tool, { operation: "definition", path: DENIED, line: 1, column: 1 })

			expect(result.status).toBe("unauthorized")
			expect(result.reason).toBe("source_read_denied")
			expect(editor.opens).toHaveLength(0)
			expect(editor.dispatch).toHaveLength(0)
			const serialized = JSON.stringify(result)
			expect(serialized).not.toContain(DENIED)
			expect(serialized).not.toContain(SENTINEL)
		})

		it("discloses authorized targets and filters denied ones with no denied identity in the output", async () => {
			const tool = await buildRegisteredTool()
			editor.setDispatch(() => [
				location(path.join(workspace, DENIED), 0, 0, 0, 5),
				location(path.join(workspace, SOURCE), 1, 13, 1, 18),
			])

			const result = await call(tool, { operation: "references", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("ok")
			expect(result.locationCount).toBe(1)
			expect(result.filteredOutLocationCount).toBe(1)
			expect(result.locations).toEqual([
				{ path: SOURCE, range: { startLine: 2, startColumn: 14, endLine: 2, endColumn: 19 } },
			])
			expect(JSON.stringify(result)).not.toContain(DENIED)
			expect(editor.dispatch).toHaveLength(1)
			expect(editor.dispatch[0]?.command).toBe(CODE_INTELLIGENCE_PROVIDER_COMMANDS.references)
		})

		it("reports an all-filtered result as truthful unavailable, not an empty semantic index", async () => {
			const tool = await buildRegisteredTool()
			editor.setDispatch(() => [location(path.join(workspace, DENIED), 0, 0, 0, 5)])

			const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("unavailable")
			expect(result.reason).toBe("all_results_filtered_out")
			expect(result.locations).toEqual([])
			expect(result.filteredOutLocationCount).toBe(1)
			expect(JSON.stringify(result)).not.toContain(DENIED)
		})

		it("fails closed when the host cannot supply an incumbent read policy", async () => {
			const tool = await buildRegisteredTool({ readAuthority: undefined })
			editor.setDispatch(() => [location(path.join(workspace, SOURCE), 0, 0, 0, 5)])

			const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("unavailable")
			expect(result.reason).toBe("read_authority_unavailable")
			expect(editor.opens).toHaveLength(0)
			expect(editor.dispatch).toHaveLength(0)
		})

		it("refuses a symlink alias that escapes the workspace before any dispatch", async () => {
			fs.symlinkSync(path.join(outside, "secret.ts"), path.join(workspace, "alias.ts"))
			const tool = await buildRegisteredTool()
			editor.setDispatch(() => [location(path.join(workspace, SOURCE), 0, 0, 0, 5)])

			const result = await call(tool, { operation: "definition", path: "alias.ts", line: 1, column: 1 })

			expect(result.status).toBe("unauthorized")
			expect(result.reason).toBe("path_outside_workspace")
			expect(editor.dispatch).toHaveLength(0)
		})

		it("safely refuses hover without any provider dispatch or payload (F16)", async () => {
			const tool = await buildRegisteredTool()
			editor.setDispatch(() => [{ contents: [{ value: "secret prose" }] }])

			const result = await call(tool, { operation: "hover", path: DENIED, line: 1, column: 1 })

			// ACT-CLINEMM-ALS-04-C3 (F16): hover is disabled (opaque provider
			// prose cannot be proven to disclose only authorized provenance).
			expect(result.status).toBe("unavailable")
			expect(result.reason).toBe("hover_not_authorized")
			expect(result.hoverText).toBeUndefined()
			expect(JSON.stringify(result)).not.toContain("secret prose")
			expect(editor.dispatch).toHaveLength(0)
		})

		it("refuses an untrusted workspace (editor trust is necessary, not a data grant)", async () => {
			trusted = false
			const tool = await buildRegisteredTool()
			editor.setDispatch(() => [location(path.join(workspace, SOURCE), 0, 0, 0, 5)])

			const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("unauthorized")
			expect(result.reason).toBe("workspace_untrusted")
			expect(editor.dispatch).toHaveLength(0)
		})
	})

	describe("F02 — dispatch and publication continuity", () => {
		function deferred<T>(): {
			promise: Promise<T>
			resolve: (value: T) => void
		} {
			let resolveFn: ((value: T) => void) | undefined
			const promise = new Promise<T>((resolve) => {
				resolveFn = resolve
			})
			return { promise, resolve: (value: T) => resolveFn?.(value) }
		}

		it("dispatches nothing when the task is cancelled while source resolution is pending", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			const sourceDoc = makeDocument(sourcePath, ["const value = 1", "export const other = value"])
			editor.setDocuments([])
			const gate = deferred<FakeDocument>()
			editor.setOpenHook(async () => await gate.promise)
			editor.setDispatch(() => [location(sourcePath, 0, 0, 0, 5)])

			const tool = await buildRegisteredTool()
			const controller = new AbortController()
			const pending = call(
				tool,
				{ operation: "definition", path: SOURCE, line: 1, column: 7 },
				context({ signal: controller.signal }),
			)
			// Cancellation happens while the awaited source resolution is held.
			await Promise.resolve()
			await Promise.resolve()
			controller.abort()
			gate.resolve(sourceDoc)

			const result = await pending
			expect(result.status).toBe("cancelled")
			expect(result.reason).toBe("task_cancelled")
			expect(editor.dispatch).toHaveLength(0)
			expect(result.locations).toBeUndefined()
		})

		it("publishes NO payload when cancelled after the provider settled and source revalidation is held", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			const sourceDoc = makeDocument(sourcePath, ["const value = 1", "export const other = value"])
			editor.setDocuments([])
			let openCount = 0
			const gate = deferred<FakeDocument>()
			editor.setOpenHook(async () => {
				openCount++
				if (openCount === 2) return await gate.promise
				return sourceDoc
			})
			editor.setDispatch(() => [location(sourcePath, 1, 13, 1, 18)])

			const tool = await buildRegisteredTool()
			const controller = new AbortController()
			const pending = call(
				tool,
				{ operation: "definition", path: SOURCE, line: 1, column: 7 },
				context({ signal: controller.signal }),
			)
			// The provider has settled and normalization/publication is pending.
			await vi.waitFor(() => expect(openCount).toBeGreaterThanOrEqual(2))
			controller.abort()
			gate.resolve(sourceDoc)

			const result = await pending
			expect(result.status).toBe("cancelled")
			expect(result.locations).toBeUndefined()
			expect(result.locationCount).toBeUndefined()
		})

		it("rejects a REPLACED document that carries the same version counter", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			const firstDoc = makeDocument(sourcePath, ["const value = 1", "export const other = value"], 1)
			const replacementDoc = makeDocument(sourcePath, ["const value = 1", "export const other = value"], 1)
			editor.setDocuments([])
			let openCount = 0
			editor.setOpenHook(async () => {
				openCount++
				// Same version, DIFFERENT document lifecycle object.
				if (openCount === 2) return replacementDoc
				return firstDoc
			})
			editor.setDispatch(() => [location(sourcePath, 1, 13, 1, 18)])

			const tool = await buildRegisteredTool()
			const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("stale")
			expect(result.reason).toBe("source_document_changed")
			expect(result.locations).toBeUndefined()
		})

		it("publishes NO payload when workspace trust is revoked after the provider settled", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			const sourceDoc = makeDocument(sourcePath, ["const value = 1", "export const other = value"])
			editor.setDocuments([])
			let openCount = 0
			const gate = deferred<FakeDocument>()
			editor.setOpenHook(async () => {
				openCount++
				if (openCount === 2) return await gate.promise
				return sourceDoc
			})
			editor.setDispatch(() => [location(sourcePath, 1, 13, 1, 18)])

			const tool = await buildRegisteredTool()
			const pending = call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })
			await vi.waitFor(() => expect(openCount).toBeGreaterThanOrEqual(2))
			trusted = false
			gate.resolve(sourceDoc)

			const result = await pending
			expect(result.status).toBe("unauthorized")
			expect(result.reason).toBe("authority_changed")
			expect(result.locations).toBeUndefined()
		})

		it("positive control: a stable admitted identity/version/authority publishes the real route output", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			editor.setDispatch(() => [location(sourcePath, 1, 13, 1, 18)])

			const tool = await buildRegisteredTool()
			const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("ok")
			expect(result.locations).toEqual([
				{ path: SOURCE, range: { startLine: 2, startColumn: 14, endLine: 2, endColumn: 19 } },
			])
			expect(editor.dispatch).toHaveLength(1)
		})
	})

	describe("F03 — bounded hover work (F16: hover refused, no bounded-work scan occurs)", () => {
		it("never dispatches or reads a hostile/oversized hover payload (bounded-work invariant conserved by refusal)", async () => {
			const totalItems = 20_000
			let valueReads = 0
			const hoverEntries = Array.from({ length: totalItems }, () => ({
				contents: [
					{
						get value() {
							valueReads++
							return "x".repeat(50)
						},
					},
				],
			}))
			editor.setDispatch(() => hoverEntries)

			const tool = await buildRegisteredTool()
			const result = await call(tool, { operation: "hover", path: SOURCE, line: 1, column: 7 })

			// ACT-CLINEMM-ALS-04-C3 (F16): hover is refused BEFORE any provider
			// work, so no raw provider entry is dispatched or scanned.
			expect(result.status).toBe("unavailable")
			expect(result.reason).toBe("hover_not_authorized")
			expect(result.hoverText).toBeUndefined()
			expect(valueReads).toBe(0)
			expect(editor.dispatch).toHaveLength(0)
		})

		it("refuses a single oversized nested hover item list without dispatching", async () => {
			editor.setDispatch(() => [
				{ contents: Array.from({ length: 200 }, (_, index) => ({ value: `item-${index}-${"y".repeat(200)}` })) },
			])

			const tool = await buildRegisteredTool()
			const result = await call(tool, { operation: "hover", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("unavailable")
			expect(result.reason).toBe("hover_not_authorized")
			expect(result.hoverText).toBeUndefined()
			expect(editor.dispatch).toHaveLength(0)
		})
	})

	describe("F05 — strict result normalization", () => {
		it("rejects malformed URIs and ranges without letting provider exceptions escape", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			const throwingUri = {
				get fsPath(): string {
					throw new Error("PROVIDER_ACCESSOR_EXPLOSION")
				},
				scheme: "file",
			}
			editor.setDispatch(() => [
				// missing scheme
				{ uri: { fsPath: sourcePath }, range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } },
				// remote scheme
				{
					uri: { fsPath: sourcePath, scheme: "vscode-remote" },
					range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
				},
				// file URI with a non-empty authority
				{
					uri: { fsPath: sourcePath, scheme: "file", authority: "remote-host" },
					range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
				},
				// null range
				{ uri: { fsPath: sourcePath, scheme: "file" }, range: null },
				// reversed range
				{
					uri: { fsPath: sourcePath, scheme: "file" },
					range: { start: { line: 3, character: 4 }, end: { line: 1, character: 0 } },
				},
				// non-finite coordinate
				{
					uri: { fsPath: sourcePath, scheme: "file" },
					range: { start: { line: Number.NaN, character: 0 }, end: { line: 0, character: 1 } },
				},
				// throwing accessor
				{
					uri: throwingUri,
					range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
				},
				// one authorized control
				location(sourcePath, 1, 13, 1, 18),
			])

			const tool = await buildRegisteredTool()
			const result = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })

			expect(result.status).toBe("ok")
			expect(result.locationCount).toBe(1)
			expect(result.filteredOutLocationCount).toBe(7)
			expect(JSON.stringify(result)).not.toContain("PROVIDER_ACCESSOR_EXPLOSION")
			expect(JSON.stringify(result)).not.toContain("vscode-remote")
		})
	})

	describe("F04 — one bounded host lane across distinct tool instances/sessions", () => {
		it("a second session's tool cannot dispatch while the first request is unsettled", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			let releaseFirst: ((value: unknown) => void) | undefined
			let firstDispatched: (() => void) | undefined
			const dispatched = new Promise<void>((resolve) => {
				firstDispatched = resolve
			})
			let dispatchCount = 0
			editor.setDispatch(() => {
				dispatchCount++
				if (dispatchCount === 1) {
					firstDispatched?.()
					return new Promise((resolve) => {
						releaseFirst = resolve
					})
				}
				return [location(sourcePath, 1, 13, 1, 18)]
			})

			// TWO separately created tool instances (two sessions) in the same host.
			const toolA = await buildRegisteredTool()
			const toolB = await buildRegisteredTool()
			expect(toolA).not.toBe(toolB)

			const pendingA = call(toolA, { operation: "definition", path: SOURCE, line: 1, column: 7 })
			await dispatched

			const refused = await call(toolB, { operation: "references", path: SOURCE, line: 1, column: 7 })
			expect(refused.status).toBe("deadline_or_occupied")
			expect(refused.reason).toBe("lane_occupied")
			expect(dispatchCount).toBe(1)

			// After the first request ACTUALLY settles the shared slot frees.
			releaseFirst?.([location(sourcePath, 1, 13, 1, 18)])
			const firstResult = await pendingA
			expect(firstResult.status).toBe("ok")

			const second = await call(toolB, { operation: "references", path: SOURCE, line: 1, column: 7 })
			expect(second.status).toBe("ok")
			expect(dispatchCount).toBe(2)
		})
	})

	describe("F06 — composed production route (registration -> policy -> tool -> adapter -> result)", () => {
		it("routes each fixed operation through the composed route and never dispatches another command", async () => {
			const sourcePath = path.join(workspace, SOURCE)
			editor.setDispatch((call_) => {
				if (call_.command === CODE_INTELLIGENCE_PROVIDER_COMMANDS.hover) {
					return [{ contents: [{ value: "```ts\nconst value: number\n```" }] }]
				}
				return [location(sourcePath, 1, 13, 1, 18)]
			})

			const tool = await buildRegisteredTool()
			const definition = await call(tool, { operation: "definition", path: SOURCE, line: 1, column: 7 })
			const references = await call(tool, { operation: "references", path: SOURCE, line: 1, column: 7 })
			const hover = await call(tool, { operation: "hover", path: SOURCE, line: 1, column: 7 })

			expect(definition.status).toBe("ok")
			expect(references.status).toBe("ok")
			// ACT-CLINEMM-ALS-04-C3 (F16): hover is refused and never dispatches.
			expect(hover.status).toBe("unavailable")
			expect(hover.reason).toBe("hover_not_authorized")
			expect(hover.hoverText).toBeUndefined()
			expect(editor.dispatch.map((entry) => entry.command)).toEqual([
				CODE_INTELLIGENCE_PROVIDER_COMMANDS.definition,
				CODE_INTELLIGENCE_PROVIDER_COMMANDS.references,
			])
		})
	})
})
