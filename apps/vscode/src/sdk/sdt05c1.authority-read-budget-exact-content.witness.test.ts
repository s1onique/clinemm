/**
 * ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01
 *
 * W0/W3 — PRODUCTION-SEAM WITNESS for the C1 repair of `search_workspace_text`.
 *
 * Every assertion drives the REAL registered tool
 * (`createSearchWorkspaceTextTool` -> `runSearchWorkspaceTextToolRequest` ->
 * incumbent host authority seam -> search kernel -> single finalizer).
 * Transport-only doubles supply the directory tree / file bytes / logical
 * clock; authority always comes from a `RepositoryInspectionHost` double that
 * mirrors the incumbent host contract. No editor, no provider, no GUI.
 *
 * `RED:` cases are the exact C1 review counterexamples converted into
 * repository seam witnesses; the remaining cases are positive controls.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	type ExactContentSearchLimits,
	type ExactContentSearchResult,
	type ExactContentSearchRuntime,
	type ExactSearchFileRead,
} from "./exact-content-search"
import type { GlobDirectoryEntry, GlobDirectoryHandle } from "./repository-inspection"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createSearchWorkspaceTextTool } from "./repository-inspection-tool"

const context = (overrides: Partial<AgentToolContext> = {}): AgentToolContext =>
	({ agentId: "sdt05c1", iteration: 1, ...overrides }) as AgentToolContext

let workspace: string

beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05c1-")))
})
afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Host double — mirrors the incumbent `createVscodeRepositoryInspectionHost`
// contract: an absent / non-live / epoch-mismatched authority answers
// `undefined` (fail closed). Every knob is mutable so a case can revoke
// authority at a precise awaited boundary.
// ---------------------------------------------------------------------------
interface HostControl {
	live: boolean
	revision: number
	root: string
	taskId: string
	ownerId: string
	grantEpoch: number
	pathAuthority: (absolutePath: string) => boolean | "unavailable"
}

function makeHostControl(overrides: Partial<HostControl> = {}): HostControl {
	return {
		live: true,
		revision: 1,
		root: workspace,
		taskId: "c1-task",
		ownerId: "c1-owner",
		grantEpoch: 1,
		pathAuthority: () => true,
		...overrides,
	}
}

function makeHost(control: HostControl): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => (control.live ? control.revision : undefined),
		resolveAuthority: (decisionEpoch: number) => {
			if (!control.live) return undefined
			if (decisionEpoch !== control.revision) return undefined
			return {
				authorizedRoot: control.root,
				taskId: control.taskId,
				ownerId: control.ownerId,
				grantEpoch: control.grantEpoch,
				decisionEpoch,
				valid: true,
				resolvePathAuthority: (absolutePath: string) => control.pathAuthority(absolutePath),
			}
		},
	}
}

// ---------------------------------------------------------------------------
// Controlled transport (no authority): logical tree + file bytes + hooks.
// ---------------------------------------------------------------------------
function entryOf(name: string, kind: "file" | "dir" | "link"): GlobDirectoryEntry {
	return {
		name,
		isSymbolicLink: () => kind === "link",
		isDirectory: () => kind === "dir",
		isFile: () => kind === "file",
	}
}

interface Tree {
	dirs: Record<string, Array<{ name: string; kind: "file" | "dir" | "link" }>>
	files: Record<string, string | Uint8Array | "too_large" | "error">
}

interface ReadObservation {
	rel: string
	maxBytes: number
	returnedBytes: number
}

interface Hooks {
	now?: () => number
	beforeOpenDir?: (rel: string) => void
	beforeReadFile?: (rel: string, maxBytes: number) => void
	/** Overrides the default `readFileBounded` behaviour for this fake path. */
	readFile?: (rel: string, maxBytes: number) => ExactSearchFileRead | undefined
}

function relOf(absolutePath: string): string {
	return path.relative(workspace, absolutePath).split(path.sep).join("/") || "."
}

function buildRuntime(
	tree: Tree,
	hooks: Hooks = {},
): {
	runtime: ExactContentSearchRuntime
	stats: { openedDirs: string[]; closedDirs: number; entryReads: number; fileReads: ReadObservation[] }
} {
	const stats = { openedDirs: [] as string[], closedDirs: 0, entryReads: 0, fileReads: [] as ReadObservation[] }
	const runtime: ExactContentSearchRuntime = {
		now: hooks.now ?? (() => 0),
		openDirectory: async (absolutePath: string): Promise<GlobDirectoryHandle> => {
			const rel = relOf(absolutePath)
			hooks.beforeOpenDir?.(rel)
			const entries = tree.dirs[rel]
			if (entries === undefined) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" })
			stats.openedDirs.push(rel)
			let index = 0
			return {
				read: async (): Promise<GlobDirectoryEntry | null> => {
					stats.entryReads += 1
					if (index >= entries.length) return null
					const e = entries[index]
					index += 1
					return entryOf(e.name, e.kind)
				},
				close: async (): Promise<void> => {
					stats.closedDirs += 1
				},
			}
		},
		readFileBounded: async (absolutePath: string, maxBytes: number): Promise<ExactSearchFileRead> => {
			const rel = relOf(absolutePath)
			hooks.beforeReadFile?.(rel, maxBytes)
			const override = hooks.readFile?.(rel, maxBytes)
			if (override !== undefined) {
				stats.fileReads.push({
					rel,
					maxBytes,
					returnedBytes:
						override.kind === "ok"
							? override.bytes.length
							: ((override as { chargedBytes?: number }).chargedBytes ?? 0),
				})
				return override
			}
			const value = tree.files[rel]
			if (value === undefined || value === "error") {
				stats.fileReads.push({ rel, maxBytes, returnedBytes: 0 })
				return { kind: "error" }
			}
			if (value === "too_large") {
				stats.fileReads.push({ rel, maxBytes, returnedBytes: 0 })
				return { kind: "too_large" }
			}
			const bytes = typeof value === "string" ? Buffer.from(value, "utf8") : value
			if (bytes.length > maxBytes) {
				stats.fileReads.push({ rel, maxBytes, returnedBytes: 0 })
				return { kind: "too_large" }
			}
			stats.fileReads.push({ rel, maxBytes, returnedBytes: bytes.length })
			return { kind: "ok", bytes }
		},
	}
	return { runtime, stats }
}

async function runSearch(options: {
	input: Record<string, unknown>
	host: RepositoryInspectionHost
	limits?: Partial<ExactContentSearchLimits>
	runtime?: ExactContentSearchRuntime
	signal?: AbortSignal
}): Promise<ExactContentSearchResult> {
	const tool = createSearchWorkspaceTextTool({
		host: options.host,
		...(options.limits === undefined ? {} : { searchLimits: { ...DEFAULT_EXACT_CONTENT_SEARCH_LIMITS, ...options.limits } }),
		...(options.runtime === undefined ? {} : { searchRuntime: options.runtime }),
	})
	return (await tool.execute(
		{ operationId: "c1-witness", ...options.input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as ExactContentSearchResult
}

// ===========================================================================
// C1-F1 — the bound authority is consumed at the actual USE and PUBLICATION
// boundary, not only at discovery time.
// ===========================================================================
describe("C1-F1 — authority consumed at use and publication boundary", () => {
	it("positive control: a live bound authority discloses the single matching row", async () => {
		const control = makeHostControl()
		const { runtime } = buildRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("complete")
		expect(r.matches.map((m) => [m.path, m.line, m.column])).toEqual([["a.txt", 1, 1]])
		expect(r.authorityApplied).toBe(true)
	})

	it("RED: authority revoked during the awaited file read discloses NO row", async () => {
		const control = makeHostControl()
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": "target\n" } },
			{
				beforeReadFile: () => {
					control.live = false
				},
			},
		)
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unavailable")
		expect(r.matches).toEqual([])
		expect(r.matchCount).toBe(0)
	})

	it("RED: path authority going unavailable during the awaited read discloses NO row", async () => {
		const control = makeHostControl()
		let flipped = false
		control.pathAuthority = () => (flipped ? "unavailable" : true)
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": "target\n" } },
			{
				beforeReadFile: () => {
					flipped = true
					control.live = false
				},
			},
		)
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
	})

	it("RED: a NEWLY denied path at use is a fail-closed refusal, not a silent exclusion", async () => {
		const control = makeHostControl()
		let flipped = false
		control.pathAuthority = (abs) => (flipped && abs.endsWith("a.txt") ? false : true)
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": "target\n" } },
			{
				beforeReadFile: () => {
					flipped = true
				},
			},
		)
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
	})

	it("RED: an earlier accepted match is WITHHELD when authority is lost while a later file is read", async () => {
		const control = makeHostControl()
		const { runtime, stats } = buildRuntime(
			{
				dirs: {
					".": [
						{ name: "a.txt", kind: "file" },
						{ name: "b.txt", kind: "file" },
					],
				},
				files: { "a.txt": "target in a\n", "b.txt": "target in b\n" },
			},
			{
				beforeReadFile: (rel) => {
					if (rel === "b.txt") control.live = false
				},
			},
		)
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
		expect(r.matchCount).toBe(0)
		expect(stats.fileReads.map((f) => f.rel)).toEqual(["a.txt", "b.txt"])
	})

	it("RED: authority loss while the scan is internally truncated still suppresses every row", async () => {
		const control = makeHostControl()
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": "target 1\ntarget 2\n" } },
			{
				beforeReadFile: () => {
					control.live = false
				},
			},
		)
		const r = await runSearch({ input: { literal: "target", limit: 1 }, host: makeHost(control), runtime })
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
	})

	it("RED: authority loss dominates a simultaneous cancellation", async () => {
		const control = makeHostControl()
		const controller = new AbortController()
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": "target\n" } },
			{
				beforeReadFile: () => {
					control.live = false
					controller.abort()
				},
			},
		)
		const r = await runSearch({
			input: { literal: "target" },
			host: makeHost(control),
			runtime,
			signal: controller.signal,
		})
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
	})

	it("RED: a QUEUED directory is rechecked before it is opened", async () => {
		const control = makeHostControl()
		let flipped = false
		control.pathAuthority = (abs) => (flipped && abs === path.join(workspace, "a") ? "unavailable" : true)
		const { runtime, stats } = buildRuntime(
			{
				dirs: {
					".": [
						{ name: "a", kind: "dir" },
						{ name: "z.txt", kind: "file" },
					],
					a: [{ name: "b.txt", kind: "file" }],
				},
				files: { "z.txt": "nothing here\n", "a/b.txt": "target\n" },
			},
			{
				beforeReadFile: (rel) => {
					if (rel === "z.txt") flipped = true
				},
			},
		)
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
		expect(stats.openedDirs).not.toContain("a")
		expect(stats.fileReads.map((f) => f.rel)).not.toContain("a/b.txt")
	})

	it("control: an initially protected path stays an intentional exclusion", async () => {
		const control = makeHostControl({
			pathAuthority: (abs) => !abs.endsWith("secret.txt"),
		})
		const { runtime, stats } = buildRuntime({
			dirs: { ".": [{ name: "secret.txt", kind: "file" }] },
			files: { "secret.txt": "target\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(control), runtime })
		expect(r.status).toBe("no_matches")
		expect(r.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		expect(r.matches).toEqual([])
		expect(stats.fileReads).toEqual([])
	})
})

// ===========================================================================
// C1-F2 — the aggregate and per-file allowances are PRECONDITIONS of each
// native read, and the bytes actually returned are charged honestly.
// ===========================================================================
describe("C1-F2 — physical read admission and honest byte accounting", () => {
	it("RED: aggregate remaining < per-file cap binds the ACTUAL native read request", async () => {
		const { runtime, stats } = buildRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		const r = await runSearch({
			input: { literal: "target" },
			host: makeHost(makeHostControl()),
			runtime,
			limits: { maxTotalReadBytes: 1 },
		})
		expect(stats.fileReads[0].maxBytes).toBeLessThanOrEqual(1)
		expect(stats.fileReads[0].returnedBytes).toBeLessThanOrEqual(1)
		expect(r.readByteCount).toBe(stats.fileReads[0].returnedBytes)
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("read_byte_budget")
	})

	it("RED: a partial physical read from a failed chunk is charged, not zeroed", async () => {
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: {} },
			{ readFile: () => ({ kind: "error", chargedBytes: 3 }) as unknown as ExactSearchFileRead },
		)
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("read_error")
		expect(r.readByteCount).toBe(3)
	})

	it("RED: a cap exactly sufficient for the whole file narrows the request and completes", async () => {
		const { runtime, stats } = buildRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		const r = await runSearch({
			input: { literal: "target" },
			host: makeHost(makeHostControl()),
			runtime,
			limits: { maxTotalReadBytes: 7 },
		})
		expect(stats.fileReads[0].maxBytes).toBe(7)
		expect(r.status).toBe("complete")
		expect(r.matches.map((m) => m.line)).toEqual([1])
		expect(r.readByteCount).toBe(7)
	})

	it("RED: zero remaining allowance never reads a nonempty file and never claims exhaustion", async () => {
		const { runtime, stats } = buildRuntime({
			dirs: {
				".": [
					{ name: "a.txt", kind: "file" },
					{ name: "b.txt", kind: "file" },
				],
			},
			files: { "a.txt": "target\n", "b.txt": "x" },
		})
		const r = await runSearch({
			input: { literal: "target" },
			host: makeHost(makeHostControl()),
			runtime,
			limits: { maxTotalReadBytes: 7 },
		})
		expect(stats.fileReads.length).toBe(2)
		expect(stats.fileReads[1].maxBytes).toBe(0)
		expect(stats.fileReads[1].returnedBytes).toBe(0)
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("read_byte_budget")
		expect(r.readByteCount).toBe(7)
	})

	it("control: a non-text file charges exactly the bytes it consumed", async () => {
		const { runtime } = buildRuntime(
			{ dirs: { ".": [{ name: "bin.dat", kind: "file" }] }, files: {} },
			{ readFile: () => ({ kind: "ok", bytes: Buffer.from([0x74, 0x61, 0x72, 0x00, 0x0a]) }) },
		)
		const r = await runSearch({ input: { literal: "tar" }, host: makeHost(makeHostControl()), runtime })
		expect(r.skippedNonTextCount).toBe(1)
		expect(r.readByteCount).toBe(5)
		expect(r.matches).toEqual([])
	})

	it("control: the per-file cap still reports file_size_budget when it is the binding ceiling", async () => {
		const { runtime, stats } = buildRuntime({
			dirs: { ".": [{ name: "big.txt", kind: "file" }] },
			files: { "big.txt": "too_large" },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("file_size_budget")
		expect(stats.fileReads[0].maxBytes).toBe(DEFAULT_EXACT_CONTENT_SEARCH_LIMITS.maxFileBytes)
	})
})

// ===========================================================================
// C1-F3/F4 — exact byte-to-text and line identity
// ===========================================================================
describe("C1-F3/F4 — exact single-BOM decoding, CRLF and lone CR conservation", () => {
	const BOM = "\uFEFF"

	it("RED: exactly ONE leading byte-order mark is removed; a second stays content", async () => {
		const { runtime } = buildRuntime({
			dirs: { ".": [{ name: "bom2.txt", kind: "file" }] },
			files: { "bom2.txt": `${BOM}${BOM}target\n` },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.status).toBe("complete")
		expect(r.matches.length).toBe(1)
		expect(r.matches[0].column).toBe(2)
		expect(r.matches[0].preview).toBe(`${BOM}target`)
	})

	it("control: a single leading BOM is an encoding marker (column 1)", async () => {
		const { runtime } = buildRuntime({
			dirs: { ".": [{ name: "bom1.txt", kind: "file" }] },
			files: { "bom1.txt": `${BOM}target\n` },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.matches[0].column).toBe(1)
		expect(r.matches[0].preview).toBe("target")
	})

	it("control: a non-leading U+FEFF is conserved verbatim", async () => {
		const { runtime } = buildRuntime({
			dirs: { ".": [{ name: "x.txt", kind: "file" }] },
			files: { "x.txt": `x${BOM}target\n` },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.matches[0].column).toBe(3)
		expect(r.matches[0].preview).toBe(`x${BOM}target`)
	})

	it("RED: a lone CR at EOF is TEXT and is retained in the preview", async () => {
		const { runtime } = buildRuntime({
			dirs: { ".": [{ name: "cr.txt", kind: "file" }] },
			files: { "cr.txt": "target\r" },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.matches.length).toBe(1)
		expect(r.matches[0].preview).toBe("target\r")
	})

	it("RED: a CRLF terminator is stripped while an interior lone CR is retained", async () => {
		const { runtime } = buildRuntime({
			dirs: { ".": [{ name: "mix.txt", kind: "file" }] },
			files: { "mix.txt": "a\rtarget\r\ntarget\r" },
		})
		const r = await runSearch({ input: { literal: "target" }, host: makeHost(makeHostControl()), runtime })
		expect(r.matches.map((m) => m.line)).toEqual([1, 2])
		expect(r.matches[0].preview).toBe("a\rtarget")
		expect(r.matches[0].column).toBe(3)
		expect(r.matches[1].preview).toBe("target\r")
	})
})
