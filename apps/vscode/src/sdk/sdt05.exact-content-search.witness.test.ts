/**
 * ACT-CLINEMM-SDT-05-DETERMINISTIC-EXACT-CONTENT-SEARCH-01
 *
 * W4 — PRODUCTION-SEAM WITNESS for the registered `search_workspace_text` tool.
 *
 * Every assertion drives the REAL registered tool (`createSearchWorkspaceTextTool`
 * -> `runSearchWorkspaceTextToolRequest` -> host authority seam -> kernel ->
 * finalizer). Transport-only doubles (an in-memory directory/file runtime and a
 * logical clock) replace the OS filesystem so the smallest decisive witnesses are
 * deterministic; no real user workspace, no provider, no GUI. SYNTHETIC_REAL.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES,
	type ExactContentSearchLimits,
	type ExactContentSearchResult,
	type ExactContentSearchRuntime,
	type ExactSearchFileRead,
	finalizeExactContentSearchResult,
} from "./exact-content-search"
import type { GlobDirectoryEntry, GlobDirectoryHandle } from "./repository-inspection"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createSearchWorkspaceTextTool } from "./repository-inspection-tool"

const context = (overrides: Partial<AgentToolContext> = {}): AgentToolContext =>
	({ agentId: "sdt05-w4", iteration: 1, ...overrides }) as AgentToolContext

let workspace: string

beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05-w4-")))
})
afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

function makeHost(
	root: string,
	resolvePathAuthority: (absolutePath: string) => boolean | "unavailable" = () => true,
	overrides: { valid?: boolean; revision?: number } = {},
): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => overrides.revision ?? 1,
		resolveAuthority: (decisionEpoch: number) => ({
			authorizedRoot: root,
			taskId: "inert-task",
			ownerId: "inert-owner",
			grantEpoch: 1,
			decisionEpoch,
			valid: overrides.valid ?? true,
			resolvePathAuthority,
		}),
	}
}

// A transport-only in-memory filesystem: a logical directory tree + file bytes,
// keyed by workspace-relative POSIX path. Grants NO authority; authority stays a
// separate per-path host predicate.
interface RuntimeSpec {
	/** directory (relative, "." = root) -> entry names with kind. */
	readonly dirs: Record<string, Array<{ name: string; kind: "file" | "dir" | "link" }>>
	/** file (relative) -> utf8 body | "too_large" | "error". */
	readonly files: Record<string, string | "too_large" | "error">
	/** optional logical clock advancing per read. */
	readonly now?: () => number
}

function entryOf(name: string, kind: "file" | "dir" | "link"): GlobDirectoryEntry {
	return {
		name,
		isSymbolicLink: () => kind === "link",
		isDirectory: () => kind === "dir",
		isFile: () => kind === "file",
	}
}

function controlledRuntime(spec: RuntimeSpec): {
	runtime: ExactContentSearchRuntime
	stats: { openDirs: number; closedDirs: number; reads: number; fileReads: number }
} {
	const stats = { openDirs: 0, closedDirs: 0, reads: 0, fileReads: 0 }
	const runtime: ExactContentSearchRuntime = {
		now: spec.now ?? (() => 0),
		openDirectory: async (absolutePath: string): Promise<GlobDirectoryHandle> => {
			const rel = path.relative(workspace, absolutePath).split(path.sep).join("/") || "."
			const entries = spec.dirs[rel]
			if (entries === undefined) {
				throw Object.assign(new Error("ENOENT"), { code: "ENOENT" })
			}
			stats.openDirs += 1
			let index = 0
			return {
				read: async (): Promise<GlobDirectoryEntry | null> => {
					stats.reads += 1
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
			stats.fileReads += 1
			const rel = path.relative(workspace, absolutePath).split(path.sep).join("/")
			const value = spec.files[rel]
			if (value === undefined || value === "error") return { kind: "error" }
			if (value === "too_large") return { kind: "too_large" }
			const bytes = Buffer.from(value, "utf8")
			if (bytes.length > maxBytes) return { kind: "too_large" }
			return { kind: "ok", bytes }
		},
	}
	return { runtime, stats }
}

async function runSearch(
	options: {
		root?: string
		input: Record<string, unknown>
		resolvePathAuthority?: (absolutePath: string) => boolean | "unavailable"
		limits?: Partial<ExactContentSearchLimits>
		runtime?: ExactContentSearchRuntime
		hostOverrides?: { valid?: boolean; revision?: number }
		signal?: AbortSignal
	} = { input: {} },
): Promise<ExactContentSearchResult> {
	const root = options.root ?? workspace
	const tool = createSearchWorkspaceTextTool({
		host: makeHost(root, options.resolvePathAuthority, options.hostOverrides),
		...(options.limits === undefined ? {} : { searchLimits: { ...DEFAULT_EXACT_CONTENT_SEARCH_LIMITS, ...options.limits } }),
		...(options.runtime === undefined ? {} : { searchRuntime: options.runtime }),
	})
	return (await tool.execute(
		{ operationId: "w4-witness", ...options.input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as ExactContentSearchResult
}

describe("SDT-05 W4 — literal semantics over the real registered tool", () => {
	it("finds an ordinary keyword, one row per matching line, deterministic order", async () => {
		const { runtime } = controlledRuntime({
			dirs: {
				".": [
					{ name: "a.txt", kind: "file" },
					{ name: "b.txt", kind: "file" },
				],
			},
			files: {
				"a.txt": "alpha\nresolveReadAuthority here\nresolveReadAuthority again\n",
				"b.txt": "resolveReadAuthority in b\n",
			},
		})
		const r = await runSearch({ input: { literal: "resolveReadAuthority" }, runtime })
		expect(r.status).toBe("complete")
		expect(r.matchCount).toBe(3)
		expect(r.matches.map((m) => [m.path, m.line, m.column])).toEqual([
			["a.txt", 2, 1],
			["a.txt", 3, 1],
			["b.txt", 1, 1],
		])
		expect(r.truncated).toBe(false)
		expect(r.authorityApplied).toBe(true)
	})

	it("treats regex metacharacters and backslashes as EXACT literals", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "re.txt", kind: "file" }] },
			files: { "re.txt": "value = a.b;\nvalue = axb;\na*b\n.*NOPE\nback\\slash\n" },
		})
		const dot = await runSearch({ input: { literal: "a.b" }, runtime })
		expect(dot.status).toBe("complete")
		expect(dot.matches.map((m) => m.line)).toEqual([1]) // NOT line 2 (axb)
		const star = await runSearch({ input: { literal: "a*b" }, runtime })
		expect(star.matches.map((m) => m.line)).toEqual([3])
		const back = await runSearch({ input: { literal: "back\\slash" }, runtime })
		expect(back.matches.map((m) => m.line)).toEqual([5])
	})

	it("is case-sensitive and does not fold", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "c.txt", kind: "file" }] },
			files: { "c.txt": "ResolveReadAuthority\nresolveReadAuthority\n" },
		})
		const r = await runSearch({ input: { literal: "resolveReadAuthority" }, runtime })
		expect(r.matches.map((m) => m.line)).toEqual([2])
	})

	it("supports LF, CRLF and a final line without trailing newline; reports UTF-16 columns", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "e.txt", kind: "file" }] },
			files: { "e.txt": "x\r\n\u{1F600} hello\r\nlast hello no newline" },
		})
		const r = await runSearch({ input: { literal: "hello" }, runtime })
		expect(r.matches.map((m) => [m.line, m.column])).toEqual([
			[2, 4], // emoji is a UTF-16 surrogate pair (2 units), then space -> 'hello' at col 4
			[3, 6],
		])
	})

	it("counts one row per matching line even with repeated occurrences", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "m.txt", kind: "file" }] },
			files: { "m.txt": "foo foo foo\nfoo\n" },
		})
		const r = await runSearch({ input: { literal: "foo" }, runtime })
		expect(r.matchCount).toBe(2)
		expect(r.matches.map((m) => m.line)).toEqual([1, 2])
		expect(r.matches[0].column).toBe(1) // earliest occurrence
	})

	it("rejects an empty/NUL/newline literal and unknown fields BEFORE any I/O", async () => {
		const { runtime, stats } = controlledRuntime({ dirs: { ".": [] }, files: {} })
		for (const bad of [
			{ literal: "" },
			{ literal: "a\nb" },
			{ literal: "a\rb" },
			{ literal: "a\u0000b" },
			{ literal: "ok", extra: 1 },
			{ literal: "ok", root: "/etc" },
		]) {
			const r = await runSearch({ input: bad, runtime })
			expect(r.status).toBe("refused")
			expect(r.reason).toBe("request_invalid")
		}
		expect(stats.openDirs).toBe(0)
		expect(stats.fileReads).toBe(0)
	})
})

describe("SDT-05 W4 — scope and authority conservation", () => {
	it("restricts to a selected directory and a reused glob relative to that directory", async () => {
		// The selected base directory must exist on real disk (the kernel stats it),
		// while its entries/bytes are served by the controlled runtime.
		fs.mkdirSync(path.join(workspace, "src"), { recursive: true })
		const { runtime } = controlledRuntime({
			dirs: {
				".": [{ name: "src", kind: "dir" }],
				src: [
					{ name: "keep.ts", kind: "file" },
					{ name: "skip.md", kind: "file" },
				],
			},
			files: {
				"src/keep.ts": "target line\n",
				"src/skip.md": "target line\n",
			},
		})
		const r = await runSearch({
			input: { literal: "target", directory: "src", glob: "*.ts" },
			runtime,
		})
		expect(r.status).toBe("complete")
		expect(r.matches.map((m) => m.path)).toEqual(["src/keep.ts"])
	})

	it("never reads or discloses a protected path; it is a declared exclusion, not a failure", async () => {
		const { runtime, stats } = controlledRuntime({
			dirs: { ".": [{ name: "secret.txt", kind: "file" }] },
			files: { "secret.txt": "target secret\n" },
		})
		const r = await runSearch({
			input: { literal: "target" },
			runtime,
			resolvePathAuthority: (abs) => !abs.endsWith("secret.txt"),
		})
		expect(r.status).toBe("no_matches")
		expect(r.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		expect(r.matches.length).toBe(0)
		expect(stats.fileReads).toBe(0) // protected content was never read
	})

	it("fails closed when authority is unavailable (no partial disclosure)", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		const r = await runSearch({
			input: { literal: "target" },
			runtime,
			resolvePathAuthority: () => "unavailable",
		})
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unavailable")
		expect(r.matches.length).toBe(0)
	})

	it("refuses an out-of-root directory and never traverses", async () => {
		const { runtime, stats } = controlledRuntime({ dirs: { ".": [] }, files: {} })
		const r = await runSearch({ input: { literal: "x", directory: "../../etc" }, runtime })
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("out_of_scope")
		expect(stats.openDirs).toBe(0)
	})

	it("never follows or discloses a symbolic link", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "link.txt", kind: "link" }] },
			files: { "link.txt": "target\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime })
		expect(r.skippedLinkCount).toBeGreaterThanOrEqual(1)
		expect(r.matches.length).toBe(0)
	})
})

describe("SDT-05 W4 — truthful negatives and bounded partials", () => {
	it("reports no_matches ONLY after an observed exhausted traversal", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "nothing relevant here\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime })
		expect(r.status).toBe("no_matches")
		expect(r.truncated).toBe(false)
		expect(r.matchCount).toBe(0)
	})

	it("an oversize eligible file is an explicit truncated cause, never silent no_matches", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "big.txt", kind: "file" }] },
			files: { "big.txt": "too_large" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("file_size_budget")
		expect(r.truncated).toBe(true)
	})

	it("a read error is an explicit truncated cause, never no_matches", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "bad.txt", kind: "file" }] },
			files: { "bad.txt": "error" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("read_error")
	})

	it("a directory enumeration error is an explicit truncated cause", async () => {
		const { runtime } = controlledRuntime({
			dirs: {}, // root openDirectory throws -> enumeration_error
			files: {},
		})
		const r = await runSearch({ input: { literal: "target" }, runtime })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("enumeration_error")
	})

	it("a match limit yields a bounded partial (truncatedBy=limit), preserving the prefix", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target 1\ntarget 2\ntarget 3\n" },
		})
		const r = await runSearch({ input: { literal: "target", limit: 2 }, runtime })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("limit")
		expect(r.matches.map((m) => m.line)).toEqual([1, 2])
	})

	it("a non-text (NUL) file is a declared exclusion counted in skippedNonTextCount", async () => {
		const bytes = Buffer.from([0x74, 0x61, 0x72, 0x67, 0x65, 0x74, 0x00, 0x0a]) // "target\0\n"
		const runtime: ExactContentSearchRuntime = {
			now: () => 0,
			openDirectory: async (): Promise<GlobDirectoryHandle> => {
				let done = false
				return {
					read: async () => {
						if (done) return null
						done = true
						return entryOf("bin.dat", "file")
					},
					close: async () => undefined,
				}
			},
			readFileBounded: async () => ({ kind: "ok", bytes }),
		}
		const r = await runSearch({ input: { literal: "target" }, runtime })
		expect(r.skippedNonTextCount).toBe(1)
		expect(r.matches.length).toBe(0)
		// A non-text exclusion is declared, so the scan of the declared text domain is complete.
		expect(r.status).toBe("no_matches")
	})
})

describe("SDT-05 W4 — cancellation, deadline, handle cleanup and late-result absorption", () => {
	it("closes every opened directory handle on completion", async () => {
		const { runtime, stats } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		await runSearch({ input: { literal: "target" }, runtime })
		expect(stats.closedDirs).toBe(stats.openDirs)
	})

	it("a pre-aborted signal cancels before any traversal (no I/O, no disclosure)", async () => {
		const { runtime, stats } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		const controller = new AbortController()
		controller.abort()
		const r = await runSearch({ input: { literal: "target" }, runtime, signal: controller.signal })
		expect(r.status).toBe("cancelled")
		expect(r.matches.length).toBe(0)
		expect(stats.openDirs).toBe(0)
	})

	it("a cancellation observed AFTER an awaited EOF returns no matches and no success", async () => {
		const controller = new AbortController()
		let reads = 0
		const runtime: ExactContentSearchRuntime = {
			now: () => 0,
			openDirectory: async (): Promise<GlobDirectoryHandle> => {
				return {
					read: async () => {
						reads += 1
						if (reads === 1) {
							return entryOf("a.txt", "file")
						}
						// EOF returned, but cancel fires now -> must NOT report complete.
						controller.abort()
						return null
					},
					close: async () => undefined,
				}
			},
			readFileBounded: async () => ({ kind: "ok", bytes: Buffer.from("target\n", "utf8") }),
		}
		const r = await runSearch({ input: { literal: "target" }, runtime, signal: controller.signal })
		expect(r.status).toBe("cancelled")
		expect(r.matches.length).toBe(0)
	})

	it("a monotonic deadline cut yields truncatedBy=time_budget, not no_matches", async () => {
		let tick = 0
		const runtime: ExactContentSearchRuntime = {
			now: () => {
				tick += 1000
				return tick
			},
			openDirectory: async (): Promise<GlobDirectoryHandle> => ({
				read: async () => null,
				close: async () => undefined,
			}),
			readFileBounded: async () => ({ kind: "ok", bytes: Buffer.from("", "utf8") }),
		}
		const r = await runSearch({ input: { literal: "target" }, runtime, limits: { maxElapsedMs: 10 } })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("time_budget")
	})
})

describe("SDT-05 W4 — host-owned limits and the single UTF-8 output envelope", () => {
	it("enforces the aggregate read-byte budget as truncatedBy=read_byte_budget", async () => {
		const { runtime } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "aaaaa\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime, limits: { maxTotalReadBytes: 1 } })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("read_byte_budget")
	})

	it("enforces the opened-file budget as truncatedBy=file_budget", async () => {
		const { runtime } = controlledRuntime({
			dirs: {
				".": [
					{ name: "a.txt", kind: "file" },
					{ name: "b.txt", kind: "file" },
				],
			},
			files: { "a.txt": "x\n", "b.txt": "x\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime, limits: { maxOpenedFiles: 1 } })
		expect(r.status).toBe("truncated")
		expect(r.truncatedBy).toBe("file_budget")
	})

	it("refuses an inadmissible output cap BEFORE any work", async () => {
		const { runtime, stats } = controlledRuntime({
			dirs: { ".": [{ name: "a.txt", kind: "file" }] },
			files: { "a.txt": "target\n" },
		})
		const r = await runSearch({ input: { literal: "target" }, runtime, limits: { maxOutputChars: 10 } })
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("request_invalid")
		expect(stats.openDirs).toBe(0)
	})
})

describe("SDT-05 W4 — single authoritative finalizer envelope", () => {
	it("finalizer bounds EVERY outcome to the UTF-8 byte cap (exact-fit keeps rows; one-over drops whole rows)", () => {
		const base: ExactContentSearchResult = {
			operationId: "cap",
			status: "complete",
			literal: "é",
			directory: ".",
			matches: [0, 1, 2].map((i) => ({
				path: `f${i}.txt`,
				line: i + 1,
				column: 1,
				preview: "é".repeat(40),
				previewClipped: false,
			})),
			matchCount: 3,
			matchedLineCount: 3,
			truncated: false,
			visitedDirectoryCount: 1,
			consideredEntryCount: 3,
			openedFileCount: 3,
			completedFileCount: 3,
			readByteCount: 30,
			skippedNonTextCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: true,
		}
		const exact = Buffer.byteLength(JSON.stringify(base), "utf8")
		const fitted = finalizeExactContentSearchResult(base, exact)
		expect(Buffer.byteLength(JSON.stringify(fitted), "utf8")).toBeLessThanOrEqual(exact)
		expect(fitted.matches.length).toBe(3) // exact fit keeps all rows

		const oneOver = finalizeExactContentSearchResult(base, exact - 1)
		expect(Buffer.byteLength(JSON.stringify(oneOver), "utf8")).toBeLessThanOrEqual(exact - 1)
		expect(oneOver.matches.length).toBeLessThan(3) // whole rows dropped
	})

	it("trimming the last row NEVER relabels an emptied result no_matches", () => {
		const base: ExactContentSearchResult = {
			operationId: "trim",
			status: "complete",
			literal: "x",
			directory: ".",
			matches: [{ path: "a.txt", line: 1, column: 1, preview: "x", previewClipped: false }],
			matchCount: 1,
			matchedLineCount: 1,
			truncated: false,
			visitedDirectoryCount: 1,
			consideredEntryCount: 1,
			openedFileCount: 1,
			completedFileCount: 1,
			readByteCount: 1,
			skippedNonTextCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: true,
		}
		const capped = finalizeExactContentSearchResult(base, EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES + 400)
		expect(capped.status).not.toBe("no_matches")
		if (capped.matches.length === 0) expect(capped.status).toBe("truncated")
	})

	it("an infeasible (below-floor) cap returns the smallest legal envelope", () => {
		const base: ExactContentSearchResult = {
			operationId: "x".repeat(200),
			status: "complete",
			literal: "longliteral",
			directory: ".".repeat(10),
			matches: [],
			matchCount: 0,
			matchedLineCount: 0,
			truncated: false,
			visitedDirectoryCount: 0,
			consideredEntryCount: 0,
			openedFileCount: 0,
			completedFileCount: 0,
			readByteCount: 0,
			skippedNonTextCount: 0,
			filteredProtectedCount: 0,
			skippedLinkCount: 0,
			authorityApplied: false,
		}
		const r = finalizeExactContentSearchResult(base, EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES - 1)
		expect(Buffer.byteLength(JSON.stringify(r), "utf8")).toBeLessThanOrEqual(EXACT_CONTENT_SEARCH_MIN_MODEL_OUTPUT_BYTES)
	})
})
