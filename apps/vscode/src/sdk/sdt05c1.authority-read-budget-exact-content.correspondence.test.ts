/**
 * ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01
 *
 * W2 — PRODUCTION ↔ VERIFIED-SUCCESSOR-MODEL CORRESPONDENCE GATE.
 *
 * Oracle rows are READ FROM THE EXECUTED FILE
 * (`__tests__/fixtures/sdt05c1.oracle-rows.txt`) emitted by
 *   dafny run --target:py tools/formal-verification/verification/sdt05c1.correspondence-harness.dfy
 * Observed rows are produced INDEPENDENTLY by driving the REAL registered
 * operation (`createSearchWorkspaceTextTool` → incumbent host authority seam →
 * search kernel → single finalizer) with controlled transport.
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
	({
		agentId: "sdt05c1-correspondence",
		iteration: 1,
		...overrides,
	}) as AgentToolContext

let workspace: string
beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05c1-corr-")))
})
afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

// --- incumbent host double (same contract as the witness suite) ------------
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
		taskId: "c1-corr-task",
		ownerId: "c1-corr-owner",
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

// --- controlled transport (no authority) ----------------------------------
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
	beforeOpenDir?: (rel: string) => void
	beforeReadFile?: (rel: string, maxBytes: number) => void
	readFile?: (rel: string, maxBytes: number) => ExactSearchFileRead | undefined
}

function relOf(absolutePath: string): string {
	return path.relative(workspace, absolutePath).split(path.sep).join("/") || "."
}

function buildRuntime(
	tree: Tree,
	hooks: Hooks = {},
): { runtime: ExactContentSearchRuntime; stats: { fileReads: ReadObservation[] } } {
	const stats = { fileReads: [] as ReadObservation[] }
	const runtime: ExactContentSearchRuntime = {
		now: () => 0,
		openDirectory: async (absolutePath: string): Promise<GlobDirectoryHandle> => {
			const rel = relOf(absolutePath)
			hooks.beforeOpenDir?.(rel)
			const entries = tree.dirs[rel]
			if (entries === undefined) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" })
			let index = 0
			return {
				read: async (): Promise<GlobDirectoryEntry | null> => {
					if (index >= entries.length) return null
					const e = entries[index]
					index += 1
					return entryOf(e.name, e.kind)
				},
				close: async (): Promise<void> => {},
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
		{ operationId: "c1-correspondence", ...options.input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as ExactContentSearchResult
}

/** The EXACT row string, assembled from OBSERVED production facts only. */
function observedRow(id: string, result: ExactContentSearchResult, stats: { fileReads: ReadObservation[] }): string {
	const first = result.matches[0]
	const lastRead = stats.fileReads.length === 0 ? undefined : stats.fileReads[stats.fileReads.length - 1]
	return [
		"SDT05C1_ROW",
		id,
		`status=${result.status}`,
		`truncatedBy=${result.truncatedBy ?? "none"}`,
		`disclosed=${result.matchCount}`,
		`readBytes=${result.readByteCount}`,
		`requested=${lastRead === undefined ? 0 : lastRead.maxBytes}`,
		`column=${first === undefined ? 0 : first.column}`,
		`previewUnits=${first === undefined ? 0 : first.preview.length}`,
	].join("|")
}

const LITERAL = "target"
const BOM = "\uFEFF"

/** The 16 frozen vectors — the SAME vectors the Dafny harness emits. */
const VECTOR_IDS = [
	"f1-valid-control",
	"f1-revoked-during-read",
	"f1-queued-dir-denied",
	"f1-earlier-row-withheld",
	"f2-aggregate-binds",
	"f2-exact-fit",
	"f2-zero-remaining",
	"f2-partial-error-charge",
	"f2-per-file-binds",
	"f3-double-bom",
	"f3-single-bom",
	"f3-lone-cr-eof",
	"f3-crlf-interior-cr",
	"f3-utf16-supplementary",
	"f4-no-matches-exhausted",
	"f4-cancel-mid-read",
] as const

type VectorId = (typeof VECTOR_IDS)[number]

const oneFile = (name: string): Tree => ({
	dirs: { ".": [{ name, kind: "file" }] },
	files: {},
})

/** Run ONE vector through the REAL registered operation and observe its row. */
async function runVector(id: VectorId): Promise<string> {
	const control = makeHostControl()
	switch (id) {
		case "f1-valid-control": {
			const { runtime, stats } = buildRuntime({
				dirs: { ".": [{ name: "a.txt", kind: "file" }] },
				files: { "a.txt": `${LITERAL}\n` },
			})
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}
		case "f1-revoked-during-read": {
			const { runtime, stats } = buildRuntime(
				{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": `${LITERAL}\n` } },
				{
					beforeReadFile: () => {
						control.live = false
					},
				},
			)
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}
		case "f1-queued-dir-denied": {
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
					files: { "z.txt": "nothing here\n", "a/b.txt": `${LITERAL}\n` },
				},
				{
					beforeReadFile: (rel) => {
						if (rel === "z.txt") flipped = true
					},
				},
			)
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}
		case "f1-earlier-row-withheld": {
			const { runtime, stats } = buildRuntime(
				{
					dirs: {
						".": [
							{ name: "a.txt", kind: "file" },
							{ name: "b.txt", kind: "file" },
						],
					},
					files: { "a.txt": `${LITERAL} in a\n`, "b.txt": `${LITERAL} in b\n` },
				},
				{
					beforeReadFile: (rel) => {
						if (rel === "b.txt") control.live = false
					},
				},
			)
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}

		case "f2-aggregate-binds": {
			const { runtime, stats } = buildRuntime({
				dirs: { ".": [{ name: "a.txt", kind: "file" }] },
				files: { "a.txt": `${LITERAL}\n` },
			})
			const r = await runSearch({
				input: { literal: LITERAL },
				host: makeHost(control),
				runtime,
				limits: { maxTotalReadBytes: 1 },
			})
			return observedRow(id, r, stats)
		}
		case "f2-exact-fit": {
			const { runtime, stats } = buildRuntime({
				dirs: { ".": [{ name: "a.txt", kind: "file" }] },
				files: { "a.txt": `${LITERAL}\n` },
			})
			const r = await runSearch({
				input: { literal: LITERAL },
				host: makeHost(control),
				runtime,
				limits: { maxTotalReadBytes: 7 },
			})
			return observedRow(id, r, stats)
		}
		case "f2-zero-remaining": {
			const { runtime, stats } = buildRuntime({
				dirs: {
					".": [
						{ name: "a.txt", kind: "file" },
						{ name: "b.txt", kind: "file" },
					],
				},
				files: { "a.txt": "abcde", "b.txt": "x" },
			})
			const r = await runSearch({
				input: { literal: LITERAL },
				host: makeHost(control),
				runtime,
				limits: { maxTotalReadBytes: 5 },
			})
			return observedRow(id, r, stats)
		}
		case "f2-partial-error-charge": {
			const { runtime, stats } = buildRuntime(oneFile("a.txt"), {
				readFile: () => ({ kind: "error", chargedBytes: 3 }) as unknown as ExactSearchFileRead,
			})
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}
		case "f2-per-file-binds": {
			const { runtime, stats } = buildRuntime({
				dirs: { ".": [{ name: "big.txt", kind: "file" }] },
				files: { "big.txt": "too_large" },
			})
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}

		case "f3-double-bom":
		case "f3-single-bom":
		case "f3-lone-cr-eof":
		case "f3-crlf-interior-cr":
		case "f3-utf16-supplementary":
		case "f4-no-matches-exhausted": {
			const content: Record<string, string> = {
				"f3-double-bom": `${BOM}${BOM}${LITERAL}\n`,
				"f3-single-bom": `${BOM}${LITERAL}\n`,
				"f3-lone-cr-eof": `${LITERAL}\r`,
				"f3-crlf-interior-cr": `a\r${LITERAL}\r\n${LITERAL}\r`,
				"f3-utf16-supplementary": `\u{1F600}${LITERAL}\n`,
				"f4-no-matches-exhausted": "nothing here\n",
			}
			const { runtime, stats } = buildRuntime({
				dirs: { ".": [{ name: "x.txt", kind: "file" }] },
				files: { "x.txt": content[id] },
			})
			const r = await runSearch({ input: { literal: LITERAL }, host: makeHost(control), runtime })
			return observedRow(id, r, stats)
		}
		case "f4-cancel-mid-read": {
			const controller = new AbortController()
			const { runtime, stats } = buildRuntime(
				{ dirs: { ".": [{ name: "a.txt", kind: "file" }] }, files: { "a.txt": `${LITERAL}\n` } },
				{
					beforeReadFile: () => {
						controller.abort()
					},
				},
			)
			const r = await runSearch({
				input: { literal: LITERAL },
				host: makeHost(control),
				runtime,
				signal: controller.signal,
			})
			return observedRow(id, r, stats)
		}
	}
}

/** Parse the ACTUAL executed oracle file into rows keyed by vector id. */
function loadOracleRows(): Map<string, string> {
	const file = path.join(__dirname, "__tests__", "fixtures", "sdt05c1.oracle-rows.txt")
	const rows = new Map<string, string>()
	for (const line of fs.readFileSync(file, "utf8").split("\n")) {
		const trimmed = line.trim()
		if (!trimmed.startsWith("SDT05C1_ROW|")) continue
		rows.set(trimmed.split("|")[1], trimmed)
	}
	return rows
}

describe("SDT-05 C1 production ↔ verified-successor-model correspondence", () => {
	const oracle = loadOracleRows()
	let observed: Map<string, string> | undefined

	const observedRows = async (): Promise<Map<string, string>> => {
		if (observed !== undefined) return observed
		const rows = new Map<string, string>()
		for (const id of VECTOR_IDS) rows.set(id, await runVector(id))
		observed = rows
		return rows
	}

	it("executed oracle file has 16 rows, one per frozen vector id", () => {
		expect(oracle.size).toBe(16)
		expect(VECTOR_IDS.length).toBe(16)
		for (const id of VECTOR_IDS) expect(oracle.has(id)).toBe(true)
	})

	for (const id of VECTOR_IDS) {
		it(`production row equals the verified model row: ${id}`, async () => {
			const rows = await observedRows()
			expect(rows.get(id)).toBe(oracle.get(id))
		})
	}

	it("denominator: missing / duplicate / extra / mismatch are all zero", async () => {
		const rows = await observedRows()
		const names = [...VECTOR_IDS] as string[]
		const unique = new Set(names)
		const duplicates = names.length - unique.size
		const missing = [...unique].filter((n) => !rows.has(n) || !oracle.has(n)).length
		const extra = [...oracle.keys()].filter((n) => !unique.has(n)).length
		let mismatches = 0
		for (const n of unique) if (rows.get(n) !== oracle.get(n)) mismatches += 1
		expect(duplicates).toBe(0)
		expect(missing).toBe(0)
		expect(extra).toBe(0)
		expect(mismatches).toBe(0)
		expect(unique.size).toBe(16)
	})

	it("covers every frozen status and every C1 truncation cause", () => {
		const rows = [...oracle.values()]
		const statuses = new Set(rows.map((r) => /status=([a-z_]+)/.exec(r)?.[1]))
		expect(statuses).toEqual(new Set(["complete", "no_matches", "truncated", "refused", "cancelled"]))
		const causes = new Set(
			rows.map((r) => /truncatedBy=([a-z_]+)/.exec(r)?.[1]).filter((c) => c !== undefined && c !== "none"),
		)
		expect(causes).toEqual(new Set(["read_error", "file_size_budget", "read_byte_budget"]))
	})

	// Comparator self-tests: the comparator DETECTS missing/duplicate/extra/
	// mismatch rather than silently passing.
	it("comparator self-test: detects a MISMATCH row", async () => {
		const rows = await observedRows()
		const target = "f2-exact-fit"
		const mutated = new Map(rows)
		mutated.set(target, `${rows.get(target)}|tampered`)
		let mismatches = 0
		for (const n of VECTOR_IDS) if (mutated.get(n) !== oracle.get(n)) mismatches += 1
		expect(mismatches).toBe(1)
	})

	it("comparator self-test: detects a MISSING row", () => {
		const names = [...VECTOR_IDS] as string[]
		const mutated = new Map(oracle)
		mutated.delete("f1-valid-control")
		const missing = names.filter((n) => !mutated.has(n)).length
		expect(missing).toBe(1)
	})

	it("comparator self-test: detects an EXTRA oracle row", () => {
		const names = new Set<string>([...VECTOR_IDS])
		const oraclePlus = new Map(oracle)
		oraclePlus.set("phantom-row", "SDT05C1_ROW|phantom-row|status=complete|truncatedBy=none")
		const extra = [...oraclePlus.keys()].filter((n) => !names.has(n)).length
		expect(extra).toBe(1)
	})

	it("comparator self-test: detects a DUPLICATE vector name", () => {
		const names = [...VECTOR_IDS, "f2-exact-fit"]
		const duplicates = names.length - new Set(names).size
		expect(duplicates).toBe(1)
	})
})
