/**
 * ACT-CLINEMM-SDT-05-C1 — shared harness for the isolated NEGATIVE CONTROLS.
 *
 * NOT a test and NOT production code: it supplies the same controlled
 * host/transport doubles the correspondence gate uses so a `*.mutation.ts`
 * script can exercise the REAL registered operation in a disposable boundary
 * and prove the correspondence comparator DETECTS the predicted defect.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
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

export const LITERAL = "target"
export const BOM = "\uFEFF"

export interface HostControl {
	live: boolean
	revision: number
	root: string
	taskId: string
	ownerId: string
	grantEpoch: number
	pathAuthority: (absolutePath: string) => boolean | "unavailable"
}

export interface ReadObservation {
	rel: string
	maxBytes: number
	returnedBytes: number
}

export interface Hooks {
	beforeReadFile?: (rel: string, maxBytes: number) => void
	readFile?: (rel: string, maxBytes: number) => ExactSearchFileRead | undefined
}

export interface Tree {
	dirs: Record<string, Array<{ name: string; kind: "file" | "dir" | "link" }>>
	files: Record<string, string | Uint8Array | "too_large" | "error">
}

export function makeTempWorkspace(): string {
	return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05c1-nc-")))
}

export function makeHostControl(root: string): HostControl {
	return {
		live: true,
		revision: 1,
		root,
		taskId: "c1-nc-task",
		ownerId: "c1-nc-owner",
		grantEpoch: 1,
		pathAuthority: () => true,
	}
}

export function makeHost(control: HostControl): RepositoryInspectionHost {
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

function entryOf(name: string, kind: "file" | "dir" | "link"): GlobDirectoryEntry {
	return {
		name,
		isSymbolicLink: () => kind === "link",
		isDirectory: () => kind === "dir",
		isFile: () => kind === "file",
	}
}

export function buildRuntime(
	root: string,
	tree: Tree,
	hooks: Hooks = {},
): { runtime: ExactContentSearchRuntime; stats: { fileReads: ReadObservation[] } } {
	const stats = { fileReads: [] as ReadObservation[] }
	const relOf = (abs: string): string => path.relative(root, abs).split(path.sep).join("/") || "."
	const runtime: ExactContentSearchRuntime = {
		now: () => 0,
		openDirectory: async (absolutePath: string): Promise<GlobDirectoryHandle> => {
			const entries = tree.dirs[relOf(absolutePath)]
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

export async function runSearch(options: {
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
	const ctx = {
		agentId: "sdt05c1-nc",
		iteration: 1,
		...(options.signal === undefined ? {} : { signal: options.signal }),
	} as AgentToolContext
	return (await tool.execute({ operationId: "c1-negative-control", ...options.input }, ctx)) as ExactContentSearchResult
}

export function observedRow(id: string, result: ExactContentSearchResult, stats: { fileReads: ReadObservation[] }): string {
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

/** Read the executed oracle row for one vector id. */
export function oracleRow(id: string): string {
	const file = path.join(__dirname, "__tests__", "fixtures", "sdt05c1.oracle-rows.txt")
	for (const line of fs.readFileSync(file, "utf8").split("\n")) {
		const trimmed = line.trim()
		if (trimmed.startsWith("SDT05C1_ROW|") && trimmed.split("|")[1] === id) return trimmed
	}
	throw new Error(`oracle row not found: ${id}`)
}

/**
 * Create a DISPOSABLE mutant copy of the production kernel with a targeted
 * textual mutation, import it, run `use`, then delete it. The production
 * source is never modified.
 */
export async function withMutableKernel<T>(
	mutationId: string,
	replacements: ReadonlyArray<readonly [string, string]>,
	use: (kernel: typeof import("./exact-content-search")) => Promise<T>,
): Promise<T> {
	const srcPath = path.join(__dirname, "exact-content-search.ts")
	const source = fs.readFileSync(srcPath, "utf8")
	let mutated = source
	for (const [needle, replacement] of replacements) {
		const count = mutated.split(needle).length - 1
		if (count !== 1) {
			throw new Error(`NC ${mutationId}: mutation anchor matched ${count} times (expected 1)`)
		}
		mutated = mutated.replace(needle, replacement)
	}
	if (mutated === source) throw new Error(`NC ${mutationId}: mutation was a no-op`)
	const tmpPath = path.join(__dirname, `__sdt05c1_nc_disposable_${mutationId}.ts`)
	fs.writeFileSync(tmpPath, mutated, "utf8")
	try {
		const kernel = (await import(`${tmpPath}`)) as typeof import("./exact-content-search")
		return await use(kernel)
	} finally {
		try {
			fs.rmSync(tmpPath, { force: true })
		} catch {
			/* best-effort disposal */
		}
	}
}
