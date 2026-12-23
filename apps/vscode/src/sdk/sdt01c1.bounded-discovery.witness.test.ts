/**
 * ACT-CLINEMM-SDT-01-C1-BOUNDED-DISCOVERY-AND-RESULT-INTEGRITY-CLOSURE-01
 *
 * W3 — targeted production-seam witnesses for the bounded `glob_workspace_files`
 * discovery state machine. Every assertion drives the REAL tool route
 * (createGlobWorkspaceFilesTool -> host seam -> kernel) over small inert temp
 * fixtures with deterministic runtime injection where needed. No shell, no
 * hostile fixture, no real restricted area, no large file.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	DEFAULT_GLOB_WORKSPACE_FILES_LIMITS,
	type GlobDirectoryEntry,
	type GlobDirectoryHandle,
	type GlobWorkspaceFilesLimits,
	type GlobWorkspaceFilesResult,
	type GlobWorkspaceFilesRuntime,
} from "./repository-inspection"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createGlobWorkspaceFilesTool } from "./repository-inspection-tool"

const context = (overrides: Partial<AgentToolContext> = {}): AgentToolContext =>
	({ agentId: "sdt01c1-w3", iteration: 1, ...overrides }) as AgentToolContext

let workspace: string

function makeHost(
	root: string,
	resolvePathAuthority: (absolutePath: string) => boolean | "unavailable" = () => true,
): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) => ({
			authorizedRoot: root,
			taskId: "inert-task",
			ownerId: "inert-owner",
			grantEpoch: 1,
			decisionEpoch,
			valid: true,
			resolvePathAuthority,
		}),
	}
}

function writeFile(rel: string, body = "inert\n"): void {
	const abs = path.join(workspace, rel)
	fs.mkdirSync(path.dirname(abs), { recursive: true })
	fs.writeFileSync(abs, body, "utf8")
}

async function runGlob(
	root: string,
	input: Record<string, unknown>,
	options: {
		resolvePathAuthority?: (absolutePath: string) => boolean | "unavailable"
		globLimits?: Partial<GlobWorkspaceFilesLimits>
		globRuntime?: GlobWorkspaceFilesRuntime
		signal?: AbortSignal
	} = {},
): Promise<GlobWorkspaceFilesResult> {
	const tool = createGlobWorkspaceFilesTool({
		host: makeHost(root, options.resolvePathAuthority),
		...(options.globLimits === undefined
			? {}
			: { globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, ...options.globLimits } }),
		...(options.globRuntime === undefined ? {} : { globRuntime: options.globRuntime }),
	})
	return (await tool.execute(
		{ operationId: "w3-witness", ...input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as GlobWorkspaceFilesResult
}

// A runtime wrapping the real native async directory iterator, optionally
// invoking a hook after each read so a test can abort mid-flight. Tracks the
// number of reads and whether the handle was closed.
function instrumentedRuntime(hooks: { onRead?: (readIndex: number) => void } = {}): {
	runtime: GlobWorkspaceFilesRuntime
	stats: { reads: number; closed: number }
} {
	const stats = { reads: 0, closed: 0 }
	const runtime: GlobWorkspaceFilesRuntime = {
		now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
		openDirectory: async (absolutePath: string): Promise<GlobDirectoryHandle> => {
			const dir = await fs.promises.opendir(absolutePath)
			return {
				read: async (): Promise<GlobDirectoryEntry | null> => {
					const entry = await dir.read()
					stats.reads += 1
					hooks.onRead?.(stats.reads)
					return entry ?? null
				},
				close: async (): Promise<void> => {
					stats.closed += 1
					await dir.close()
				},
			}
		},
	}
	return { runtime, stats }
}

beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt01c1-w3-")))
})

afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

describe("SDT-01-C1 W3 — result integrity and intentional exclusions", () => {
	it("an authorized exclusion (protected path) is NOT an enumeration failure", async () => {
		writeFile("docs/secret.ts", "export const s = 1\n")
		const r = await runGlob(workspace, { glob: "docs/*.ts" }, { resolvePathAuthority: (abs) => !abs.endsWith("secret.ts") })
		expect(r.status).toBe("no_matches")
		expect(r.truncated).toBe(false)
		expect(r.filteredProtectedCount).toBeGreaterThanOrEqual(1)
		expect(r.entries.length).toBe(0)
	})

	it("an ordinary empty authorized directory is a truthful no_matches", async () => {
		fs.mkdirSync(path.join(workspace, "empty"), { recursive: true })
		const r = await runGlob(workspace, { glob: "empty/*.ts" })
		expect(r.status).toBe("no_matches")
		expect(r.truncated).toBe(false)
	})

	it("symlinks are never followed or disclosed (link handling conserved)", async () => {
		writeFile("real/target.ts", "export const t = 1\n")
		fs.symlinkSync(path.join(workspace, "real", "target.ts"), path.join(workspace, "real", "link.ts"))
		const r = await runGlob(workspace, { glob: "real/*.ts" })
		const names = r.entries.map((e) => e.name)
		expect(names).toContain("target.ts")
		expect(names).not.toContain("link.ts")
		expect(r.skippedLinkCount).toBeGreaterThanOrEqual(1)
	})
})

describe("SDT-01-C1 W3 — aggregate work bounds on wide directories", () => {
	it("a low aggregate entry budget explicitly truncates and caps considered work", async () => {
		for (let i = 0; i < 12; i += 1) {
			const ext = i % 2 === 0 ? "ts" : "txt"
			writeFile(`wide/file_${String(i).padStart(2, "0")}.${ext}`, "inert\n")
		}
		const r = await runGlob(workspace, { glob: "wide/*.ts" }, { globLimits: { maxConsideredEntries: 3 } })
		expect(r.truncated).toBe(true)
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("entry_budget")
		expect(r.consideredEntryCount ?? 0).toBeLessThanOrEqual(3)
	})
})

describe("SDT-01-C1 W3 — cancellation ingress, cleanup and late-result conservation", () => {
	it("a mid-flight AbortSignal after an admitted read is terminal, closes the handle and discloses nothing", async () => {
		for (let i = 0; i < 4; i += 1) writeFile(`w/f${i}.ts`, "export const x = 1\n")
		const controller = new AbortController()
		const { runtime, stats } = instrumentedRuntime({
			onRead: (readIndex) => {
				if (readIndex === 1) controller.abort()
			},
		})
		const r = await runGlob(workspace, { glob: "w/*.ts" }, { signal: controller.signal, globRuntime: runtime })
		expect(r.status).toBe("cancelled")
		expect(r.entries.length).toBe(0)
		// At least one read was admitted before cancellation was observed.
		expect(stats.reads).toBeGreaterThanOrEqual(1)
		// The directory handle was closed exactly once (cleanup protected).
		expect(stats.closed).toBe(1)
	})

	it("a pre-aborted signal is a control: cancelled without opening any directory", async () => {
		writeFile("p/a.ts", "export const a = 1\n")
		const controller = new AbortController()
		controller.abort()
		const { runtime, stats } = instrumentedRuntime()
		const r = await runGlob(workspace, { glob: "p/*.ts" }, { signal: controller.signal, globRuntime: runtime })
		expect(r.status).toBe("cancelled")
		expect(stats.reads).toBe(0)
		expect(stats.closed).toBe(0)
	})
})

describe("SDT-01-C1 W3 — authority loss fails closed with no disclosure", () => {
	it("an unavailable authority at a child boundary returns refused and discloses no path", async () => {
		writeFile("sec/a.ts", "export const a = 1\n")
		writeFile("sec/b.ts", "export const b = 1\n")
		const r = await runGlob(
			workspace,
			{ glob: "sec/*.ts" },
			{ resolvePathAuthority: (abs) => (abs.endsWith("b.ts") ? "unavailable" : true) },
		)
		expect(r.status).toBe("refused")
		expect(r.entries.length).toBe(0)
		expect((r as { reason?: string }).reason).toBe("authority_unavailable")
	})

	it("an unavailable base authority refuses the whole operation (no partial disclosure)", async () => {
		writeFile("hold/a.ts", "export const a = 1\n")
		const r = await runGlob(workspace, { glob: "hold/*.ts" }, { resolvePathAuthority: () => "unavailable" })
		expect(r.status).toBe("refused")
		expect(r.entries.length).toBe(0)
	})
})

describe("SDT-01-C1 W3 — output budget over the serialized model-visible response", () => {
	it("long, escaped and Unicode names stay within the cap (exact-fit and one-over)", async () => {
		writeFile('docs/a very long name with "quotes".md', "inert\n")
		writeFile("docs/文档-长长的名字-one.md", "inert\n")
		writeFile("docs/emoji-🚀-name.md", "inert\n")
		for (let i = 0; i < 5; i += 1) {
			writeFile(`docs/ordinary-file-name-${String(i).padStart(2, "0")}.md`, "inert\n")
		}
		const baseline = await runGlob(workspace, { glob: "docs/*.md" })
		const fullBytes = Buffer.byteLength(JSON.stringify(baseline), "utf8")
		expect(baseline.entries.length).toBeGreaterThanOrEqual(2)

		// Exact-fit control: the cap equals the serialized size.
		const exact = await runGlob(workspace, { glob: "docs/*.md" }, { globLimits: { maxOutputChars: fullBytes } })
		expect(Buffer.byteLength(JSON.stringify(exact), "utf8")).toBeLessThanOrEqual(fullBytes)
		expect(() => JSON.parse(JSON.stringify(exact))).not.toThrow()

		// One-over control: one byte tighter forces an explicit, valid truncation.
		const oneOver = await runGlob(workspace, { glob: "docs/*.md" }, { globLimits: { maxOutputChars: fullBytes - 1 } })
		expect(Buffer.byteLength(JSON.stringify(oneOver), "utf8")).toBeLessThanOrEqual(fullBytes - 1)
		expect(() => JSON.parse(JSON.stringify(oneOver))).not.toThrow()
		expect(oneOver.truncated).toBe(true)
		expect(oneOver.entries.length).toBeLessThan(baseline.entries.length)
	})

	it("the minimal truncated envelope is bounded and valid JSON", async () => {
		for (let i = 0; i < 6; i += 1) writeFile(`m/file-${String(i).padStart(2, "0")}.txt`, "inert\n")
		const small = await runGlob(workspace, { glob: "m/*.txt" }, { globLimits: { maxConsideredEntries: 1 } })
		const envBytes = Buffer.byteLength(JSON.stringify(small), "utf8")
		expect(envBytes).toBeLessThan(4096)
		expect(() => JSON.parse(JSON.stringify(small))).not.toThrow()
	})
})

describe("SDT-01-C1 W3 — deterministic complete result, relative semantics and follow-up read", () => {
	it("a fixed snapshot produces a deterministic complete result and an ordinary follow-up read", async () => {
		writeFile("proj/src/b.ts", "export const b = 1\n")
		writeFile("proj/src/a.ts", "export const a = 1\n")
		writeFile("proj/src/nested/c.ts", "export const c = 1\n")
		const first = await runGlob(workspace, { glob: "proj/**/*.ts" })
		const second = await runGlob(workspace, { glob: "proj/**/*.ts" })
		expect(first.status).toBe("complete")
		expect(JSON.stringify(first.entries)).toBe(JSON.stringify(second.entries))
		const firstEntry = first.entries[0]
		expect(firstEntry).toBeDefined()
		// Paths are root-relative and the follow-up read is authorized and ordinary.
		expect(path.isAbsolute(firstEntry.path)).toBe(false)
		const body = fs.readFileSync(path.join(workspace, firstEntry.path), "utf8")
		expect(body.startsWith("export const")).toBe(true)
	})

	it("the directory argument composes relative-root semantics", async () => {
		writeFile("sub/one.ts", "export const one = 1\n")
		writeFile("sub/deep/two.ts", "export const two = 2\n")
		const r = await runGlob(workspace, { glob: "**/*.ts", directory: "sub" })
		expect(r.status).toBe("complete")
		expect(r.directory).toBe("sub")
		expect(r.entries.every((e) => e.path.startsWith("sub/"))).toBe(true)
	})
})
