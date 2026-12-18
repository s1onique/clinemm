/**
 * ACT-CLINEMM-ALS-04 — Semantic Code Intelligence MVP.
 *
 * Focused contract tests for the read-only `code_intelligence` tool. The tool
 * contract is exercised through the REAL production factory
 * (`createCodeIntelligenceTool`) with an injected deterministic host double for
 * the editor dispatch and with the REAL `classifyEditTarget` path authority on
 * disposable temp fixtures.
 *
 * Evidence class: REAL_PRODUCTION_SEAM for the tool route, SYNTHETIC_REAL for
 * the provider dispatch (deterministic double). Gate S08 (actual built-in
 * language provider) is NOT established here.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	CODE_INTELLIGENCE_MAX_LOCATIONS,
	CODE_INTELLIGENCE_MAX_OUTPUT_BYTES,
	CODE_INTELLIGENCE_PROVIDER_COMMANDS,
	CODE_INTELLIGENCE_TOOL_NAME,
	type CodeIntelligenceDocumentSnapshot,
	type CodeIntelligenceHost,
	type CodeIntelligenceResult,
	createCodeIntelligenceTool,
} from "./code-intelligence-tool"
import { classifyEditTarget } from "./editor-path-authority"

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "als04-test", iteration: 1, ...overrides } as AgentToolContext
}

interface DispatchCall {
	command: string
	absolutePath: string
	line: number
	character: number
}

interface FakeHostHandle {
	host: CodeIntelligenceHost
	calls: DispatchCall[]
	setTrusted(value: boolean | undefined): void
	setSnapshot(value: CodeIntelligenceDocumentSnapshot | undefined): void
	setDispatch(fn: (call: DispatchCall) => Promise<unknown> | unknown): void
	setClassify(fn: (absolutePath: string) => Promise<"inside" | "outside" | "unavailable">): void
}

function createFakeHost(initial: {
	workspaceRoot: string | undefined
	trusted: boolean | undefined
	snapshot: CodeIntelligenceDocumentSnapshot | undefined
	dispatch?: (call: DispatchCall) => Promise<unknown> | unknown
	classify?: (absolutePath: string) => Promise<"inside" | "outside" | "unavailable">
}): FakeHostHandle {
	const calls: DispatchCall[] = []
	let trusted = initial.trusted
	let snapshot = initial.snapshot
	let dispatch = initial.dispatch ?? (() => undefined)
	let classify = initial.classify ?? (async () => "inside" as const)
	const host: CodeIntelligenceHost = {
		resolveWorkspaceRoot: () => initial.workspaceRoot,
		isWorkspaceTrusted: () => trusted,
		classifyPath: (absolutePath) => classify(absolutePath),
		// ACT-CLINEMM-ALS-04-C1 (F01): the double derives its read decision
		// from the SAME containment verdict it was configured with, so the
		// baseline suite exercises the new required authority seam without
		// substituting a permissive policy.
		authorizeReadPath: async (absolutePath) => {
			const verdict = await classify(absolutePath)
			return verdict === "inside" ? "allowed" : "denied"
		},
		resolveSourceDocument: async () => snapshot,
		dispatchProviderCommand: async (command, absolutePath, line, character) => {
			const call = { command, absolutePath, line, character }
			calls.push(call)
			return await dispatch(call)
		},
	}
	return {
		host,
		calls,
		setTrusted: (value) => {
			trusted = value
		},
		setSnapshot: (value) => {
			snapshot = value
		},
		setDispatch: (fn) => {
			dispatch = fn
		},
		setClassify: (fn) => {
			classify = fn
		},
	}
}

function snapshotFromLines(
	lines: string[],
	version = 1,
	isDirty = false,
	documentId = "doc-lifecycle-1",
): CodeIntelligenceDocumentSnapshot {
	return {
		documentId,
		version,
		isDirty,
		lineCount: lines.length,
		lineLength: (line) => (line >= 1 && line <= lines.length ? lines[line - 1].length : undefined),
	}
}

function location(absolutePath: string, startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
	return {
		uri: { fsPath: absolutePath, scheme: "file" },
		range: {
			start: { line: startLine, character: startCharacter },
			end: { line: endLine, character: endCharacter },
		},
	}
}

async function run(
	host: CodeIntelligenceHost,
	input: unknown,
	options: { context?: AgentToolContext; deadlineMs?: number; maxLocations?: number; maxOutputBytes?: number } = {},
): Promise<CodeIntelligenceResult> {
	const tool = createCodeIntelligenceTool({
		host,
		deadlineMs: options.deadlineMs,
		maxLocations: options.maxLocations,
		maxOutputBytes: options.maxOutputBytes,
	})
	return (await tool.execute(input, options.context ?? context())) as CodeIntelligenceResult
}

const ROOT = "/tmp/als04-workspace"

describe("S02 — schema and ingress exposure", () => {
	it("advertises the real tool name and description with operations, units and limits", () => {
		const host = createFakeHost({ workspaceRoot: ROOT, trusted: true, snapshot: snapshotFromLines(["const a = 1"]) })
		const tool = createCodeIntelligenceTool({ host: host.host })
		expect(tool.name).toBe(CODE_INTELLIGENCE_TOOL_NAME)
		expect(tool.name).toBe("code_intelligence")
		expect(tool.description).toContain('"definition"')
		expect(tool.description).toContain('"references"')
		expect(tool.description).toContain('"hover"')
		expect(tool.description).toContain("1-based")
		expect(tool.description).toContain("workspace-relative")
		expect(tool.description).toContain("50 locations")
		expect(tool.description).toContain("code search")
	})

	it("refuses unknown operations, unknown fields and malformed coordinates before execution", () => {
		const host = createFakeHost({ workspaceRoot: ROOT, trusted: true, snapshot: snapshotFromLines(["const a = 1"]) })
		const tool = createCodeIntelligenceTool({ host: host.host })
		expect(tool.validateInput).toBeTypeOf("function")
		expect(tool.validateInput?.({ operation: "rename", path: "a.ts", line: 1, column: 1 })).toBeTypeOf("string")
		expect(tool.validateInput?.({ operation: "definition", path: "a.ts", line: 1, column: 1, command: "x" })).toBeTypeOf(
			"string",
		)
		expect(tool.validateInput?.({ operation: "definition", path: "a.ts", line: 0, column: 1 })).toBeTypeOf("string")
		expect(tool.validateInput?.({ operation: "definition", path: "a.ts", line: 1.5, column: 1 })).toBeTypeOf("string")
		expect(tool.validateInput?.({ operation: "definition", path: "a.ts", line: 1, column: 1 })).toBeUndefined()
	})

	it("returns invalid_input (and calls no provider) when executed with a malformed request", async () => {
		const host = createFakeHost({ workspaceRoot: ROOT, trusted: true, snapshot: snapshotFromLines(["const a = 1"]) })
		const result = await run(host.host, { operation: "rename", path: "a.ts", line: 1, column: 1 })
		expect(result.status).toBe("invalid_input")
		expect(host.calls).toHaveLength(0)
	})
})

describe("S03 — input authority", () => {
	let workspace: string
	let outside: string

	beforeEach(() => {
		workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04-ws-")))
		outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "als04-out-")))
		fs.writeFileSync(path.join(workspace, "a.ts"), "const value = 1\n")
		fs.writeFileSync(path.join(outside, "secret.ts"), "const secret = 1\n")
	})

	afterEach(() => {
		fs.rmSync(workspace, { recursive: true, force: true })
		fs.rmSync(outside, { recursive: true, force: true })
	})

	function realHost(): FakeHostHandle {
		return createFakeHost({
			workspaceRoot: workspace,
			trusted: true,
			snapshot: snapshotFromLines(["const value = 1"]),
			classify: (absolutePath) => classifyEditTarget(absolutePath, workspace),
		})
	}

	it("invokes exactly the selected fixed command once for an authorized in-root file", async () => {
		const host = realHost()
		host.setDispatch(() => [location(path.join(workspace, "a.ts"), 0, 6, 0, 11)])
		const result = await run(host.host, { operation: "definition", path: "a.ts", line: 1, column: 7 })
		expect(result.status).toBe("ok")
		expect(host.calls).toHaveLength(1)
		expect(host.calls[0]).toEqual({
			command: CODE_INTELLIGENCE_PROVIDER_COMMANDS.definition,
			absolutePath: path.join(workspace, "a.ts"),
			line: 0,
			character: 6,
		})
	})

	it("refuses traversal, absolute paths, symlink escape and untrusted workspace before any provider call", async () => {
		const host = realHost()
		const escapeLink = path.join(workspace, "escape.ts")
		fs.symlinkSync(path.join(outside, "secret.ts"), escapeLink)

		const traversal = await run(host.host, { operation: "definition", path: "../outside/a.ts", line: 1, column: 1 })
		expect(traversal.status).toBe("unauthorized")
		expect(traversal.reason).toBe("path_outside_workspace")

		const absolute = await run(host.host, { operation: "definition", path: "/etc/passwd", line: 1, column: 1 })
		expect(absolute.status).toBe("invalid_input")
		expect(absolute.reason).toBe("path_must_be_workspace_relative")

		const escaped = await run(host.host, { operation: "definition", path: "escape.ts", line: 1, column: 1 })
		expect(escaped.status).toBe("unauthorized")
		expect(escaped.reason).toBe("path_outside_workspace")

		host.setTrusted(false)
		const untrusted = await run(host.host, { operation: "definition", path: "a.ts", line: 1, column: 1 })
		expect(untrusted.status).toBe("unauthorized")
		expect(untrusted.reason).toBe("workspace_untrusted")

		expect(host.calls).toHaveLength(0)
	})

	it("reports unavailable when no task-authorized workspace root is available", async () => {
		const host = createFakeHost({ workspaceRoot: undefined, trusted: true, snapshot: snapshotFromLines(["a"]) })
		const result = await run(host.host, { operation: "hover", path: "a.ts", line: 1, column: 1 })
		expect(result.status).toBe("unavailable")
		expect(result.reason).toBe("no_authorized_workspace")
		expect(host.calls).toHaveLength(0)
	})
})

describe("S04 — definition / references normalization", () => {
	const target = "/tmp/als04-workspace/src/target.ts"

	function baseHost(dispatch: (call: DispatchCall) => unknown): FakeHostHandle {
		return createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"]),
			dispatch,
		})
	}

	it("normalizes Location and LocationLink, dedupes and converts ranges to 1-based", async () => {
		const host = baseHost(() => [
			location(target, 0, 6, 0, 11),
			// duplicate of the previous location
			location(target, 0, 6, 0, 11),
			// LocationLink: targetUri + targetSelectionRange wins over targetRange
			{
				targetUri: { fsPath: target, scheme: "file" },
				targetRange: { start: { line: 0, character: 0 }, end: { line: 0, character: 9 } },
				targetSelectionRange: { start: { line: 0, character: 6 }, end: { line: 0, character: 11 } },
			},
		])
		const result = await run(host.host, { operation: "definition", path: "src/target.ts", line: 1, column: 1 })
		expect(result.status).toBe("ok")
		expect(result.locationCount).toBe(1)
		expect(result.truncated).toBe(false)
		expect(result.locations).toEqual([
			{ path: "src/target.ts", range: { startLine: 1, startColumn: 7, endLine: 1, endColumn: 12 } },
		])
	})

	it("filters outside-root, non-file scheme and escaping targets before publication, leaking no path", async () => {
		const host = baseHost(() => [
			location("/etc/project-secret.ts", 0, 0, 0, 4),
			location(target, 0, 0, 0, 4),
			{
				...location("/tmp/als04-workspace/virtual.ts", 0, 0, 0, 4),
				uri: { fsPath: "/tmp/als04-workspace/virtual.ts", scheme: "untitled" },
			},
		])
		const result = await run(host.host, { operation: "references", path: "src/target.ts", line: 1, column: 1 })
		expect(result.status).toBe("ok")
		expect(result.filteredOutLocationCount).toBe(2)
		expect(result.locations).toEqual([
			{ path: "src/target.ts", range: { startLine: 1, startColumn: 1, endLine: 1, endColumn: 5 } },
		])
		const serialized = JSON.stringify(result)
		expect(serialized).not.toContain("/etc/project-secret.ts")
		expect(serialized).not.toContain("untitled")
	})

	it("caps at maxLocations and reports truncation truthfully", async () => {
		const many = Array.from({ length: CODE_INTELLIGENCE_MAX_LOCATIONS + 5 }, (_, index) =>
			location(target, index, 0, index, 1),
		)
		const host = baseHost(() => many)
		const result = await run(host.host, { operation: "references", path: "src/target.ts", line: 1, column: 1 })
		expect(result.status).toBe("ok")
		expect(result.locationCount).toBe(CODE_INTELLIGENCE_MAX_LOCATIONS)
		expect(result.truncated).toBe(true)
	})

	it("reports no_results_or_provider_unavailable for an empty result and provider_error for a non-array", async () => {
		const emptyHost = baseHost(() => [])
		const empty = await run(emptyHost.host, { operation: "definition", path: "src/target.ts", line: 1, column: 1 })
		expect(empty.status).toBe("no_results_or_provider_unavailable")

		const badHost = baseHost(() => ({ not: "an array" }))
		const bad = await run(badHost.host, { operation: "definition", path: "src/target.ts", line: 1, column: 1 })
		expect(bad.status).toBe("provider_error")
		expect(bad.reason).toBe("unexpected_provider_shape")
	})
})

describe("S05 — hover serialization", () => {
	function hoverHost(dispatch: (call: DispatchCall) => unknown): FakeHostHandle {
		return createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"]),
			dispatch,
		})
	}

	it("serializes bounded plain text from string, MarkdownString and MarkedString contents", async () => {
		const host = hoverHost(() => [
			{
				contents: [
					{ value: "```ts\nconst value: number\n```" },
					"plain string",
					{ language: "ts", value: "type T = string" },
				],
			},
		])
		const result = await run(host.host, { operation: "hover", path: "src/target.ts", line: 1, column: 7 })
		expect(result.status).toBe("ok")
		expect(result.hoverText).toContain("const value: number")
		expect(result.hoverText).toContain("plain string")
		expect(result.hoverText).toContain("type T = string")
		expect(result.note).toContain("UNTRUSTED_PROVIDER_TEXT")
	})

	it("strips command URIs, markdown links and HTML, and preserves TypeScript generics", async () => {
		const host = hoverHost(() => [
			{
				contents: [
					{
						value: 'Array<string> <script>alert(1)</script> [click](command:evil.doThing) [docs](https://x.test) <a href="y">l</a>',
					},
				],
			},
		])
		const result = await run(host.host, { operation: "hover", path: "src/target.ts", line: 1, column: 1 })
		expect(result.status).toBe("ok")
		expect(result.hoverText).toContain("Array<string>")
		expect(result.hoverText).not.toContain("command:")
		expect(result.hoverText).not.toContain("<script>")
		expect(result.hoverText).not.toContain("<a ")
		expect(result.hoverText).toContain("click")
		expect(result.hoverText).toContain("docs")
		// Raw provider objects are never emitted.
		expect(JSON.stringify(result)).not.toContain("isTrusted")
	})

	it("bounds long hover text and reports truncation", async () => {
		const host = hoverHost(() => [{ contents: [{ value: "x".repeat(5_000) }] }])
		const result = await run(host.host, { operation: "hover", path: "src/target.ts", line: 1, column: 1 })
		expect(result.status).toBe("ok")
		expect(result.hoverTruncated).toBe(true)
		expect(result.hoverText?.length).toBe(2_048)
	})

	it("is truthful when hover yields no usable content", async () => {
		const empty = hoverHost(() => [{ contents: [] }])
		const emptyResult = await run(empty.host, { operation: "hover", path: "src/target.ts", line: 1, column: 1 })
		expect(emptyResult.status).toBe("no_results_or_provider_unavailable")

		const missing = hoverHost(() => undefined)
		const missingResult = await run(missing.host, { operation: "hover", path: "src/target.ts", line: 1, column: 1 })
		expect(missingResult.status).toBe("no_results_or_provider_unavailable")
	})
})

describe("S06 — coordinate conversion and freshness", () => {
	it("performs one checked 1-based to 0-based conversion (including non-BMP UTF-16 columns)", async () => {
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			// "const e = '😀'" has length 14 in UTF-16 code units ('😀' is a surrogate pair)
			snapshot: snapshotFromLines(["const e = '😀'"]),
			dispatch: () => [],
		})
		expect("const e = '😀'".length).toBe(14)
		const lastColumn = await run(host.host, { operation: "hover", path: "a.ts", line: 1, column: 15 })
		expect(lastColumn.status).toBe("no_results_or_provider_unavailable")
		expect(host.calls[0]).toMatchObject({ line: 0, character: 14 })

		const overColumn = await run(host.host, { operation: "hover", path: "a.ts", line: 1, column: 16 })
		expect(overColumn.status).toBe("invalid_input")
		expect(overColumn.reason).toBe("column_out_of_range")
		expect(host.calls).toHaveLength(1)
	})

	it("rejects out-of-range lines without clamping and refuses dirty documents", async () => {
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["line one", "line two"]),
			dispatch: () => [],
		})
		const overLine = await run(host.host, { operation: "definition", path: "a.ts", line: 3, column: 1 })
		expect(overLine.status).toBe("invalid_input")
		expect(overLine.reason).toBe("line_out_of_range")
		const zeroLine = await run(host.host, { operation: "definition", path: "a.ts", line: 0, column: 1 })
		expect(zeroLine.status).toBe("invalid_input")
		expect(host.calls).toHaveLength(0)

		host.setSnapshot(snapshotFromLines(["line one"], 4, true))
		const dirty = await run(host.host, { operation: "definition", path: "a.ts", line: 1, column: 1 })
		expect(dirty.status).toBe("unavailable")
		expect(dirty.reason).toBe("dirty_document_unsupported")
		expect(host.calls).toHaveLength(0)
	})

	it("denies publication when the document version changes during dispatch", async () => {
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"], 1),
			dispatch: () => {
				host.setSnapshot(snapshotFromLines(["const a = 2"], 2))
				return [location("/tmp/als04-workspace/a.ts", 0, 0, 0, 1)]
			},
		})
		const result = await run(host.host, { operation: "definition", path: "a.ts", line: 1, column: 1 })
		expect(result.status).toBe("stale")
		expect(result.reason).toBe("source_document_changed")
	})

	it("denies publication when workspace authority changes during dispatch", async () => {
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"], 1),
			dispatch: () => {
				host.setTrusted(false)
				return [location("/tmp/als04-workspace/a.ts", 0, 0, 0, 1)]
			},
		})
		const result = await run(host.host, { operation: "definition", path: "a.ts", line: 1, column: 1 })
		expect(result.status).toBe("unauthorized")
		expect(result.reason).toBe("authority_changed")
	})
})

describe("S07 — resource, failure, deadline, cancellation and occupancy", () => {
	it("reports provider_error on a thrown dispatch without leaking the raw error", async () => {
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"]),
			dispatch: () => {
				throw new Error("SECRET_PROVIDER_INTERNALS")
			},
		})
		const result = await run(host.host, { operation: "definition", path: "a.ts", line: 1, column: 1 })
		expect(result.status).toBe("provider_error")
		expect(JSON.stringify(result)).not.toContain("SECRET_PROVIDER_INTERNALS")
	})

	it("returns cancelled when the task signal is already aborted (no provider call)", async () => {
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"]),
			dispatch: () => [],
		})
		const controller = new AbortController()
		controller.abort()
		const result = await run(
			host.host,
			{ operation: "definition", path: "a.ts", line: 1, column: 1 },
			{ context: context({ signal: controller.signal }) },
		)
		expect(result.status).toBe("cancelled")
		expect(host.calls).toHaveLength(0)
	})

	it("enforces the deadline, drops the late result, keeps the lane occupied until the provider settles", async () => {
		let releaseProvider: (() => void) | undefined
		let dispatchCount = 0
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"]),
			dispatch: () => {
				dispatchCount++
				if (dispatchCount === 1) {
					return new Promise((resolve) => {
						releaseProvider = () => resolve([location("/tmp/als04-workspace/a.ts", 0, 0, 0, 1)])
					})
				}
				return [location("/tmp/als04-workspace/a.ts", 0, 0, 0, 1)]
			},
		})
		const tool = createCodeIntelligenceTool({ host: host.host, deadlineMs: 20 })
		const first = (await tool.execute(
			{ operation: "definition", path: "a.ts", line: 1, column: 1 },
			context(),
		)) as CodeIntelligenceResult
		expect(first.status).toBe("deadline_or_occupied")
		expect(first.reason).toBe("provider_deadline")
		expect(first.locations).toBeUndefined()

		// The lane is still occupied because the provider has not settled.
		const occupied = (await tool.execute(
			{ operation: "definition", path: "a.ts", line: 1, column: 1 },
			context(),
		)) as CodeIntelligenceResult
		expect(occupied.status).toBe("deadline_or_occupied")
		expect(occupied.reason).toBe("lane_occupied")
		expect(host.calls).toHaveLength(1)

		// Release the provider: its late result is discarded and the lane frees.
		releaseProvider?.()
		await new Promise((resolve) => setTimeout(resolve, 0))

		const hostResult = (await tool.execute(
			{ operation: "definition", path: "a.ts", line: 1, column: 1 },
			context(),
		)) as CodeIntelligenceResult
		expect(hostResult.status).toBe("ok")
		expect(host.calls).toHaveLength(2)
	})

	it("fits oversized results inside the UTF-8 byte budget", async () => {
		const target = "/tmp/als04-workspace/src/target.ts"
		const host = createFakeHost({
			workspaceRoot: ROOT,
			trusted: true,
			snapshot: snapshotFromLines(["const a = 1"]),
			dispatch: () =>
				Array.from({ length: CODE_INTELLIGENCE_MAX_LOCATIONS }, (_, index) => location(target, index, 0, index, 20)),
		})
		const result = await run(
			host.host,
			{ operation: "references", path: "src/target.ts", line: 1, column: 1 },
			{ maxOutputBytes: 2_048 },
		)
		expect(result.status).toBe("ok")
		expect(new TextEncoder().encode(JSON.stringify(result)).length).toBeLessThanOrEqual(2_048)
		expect(CODE_INTELLIGENCE_MAX_OUTPUT_BYTES).toBe(8 * 1024)
	})
})
