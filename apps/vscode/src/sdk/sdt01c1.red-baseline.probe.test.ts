/**
 * ACT-CLINEMM-SDT-01-C1-BOUNDED-DISCOVERY-AND-RESULT-INTEGRITY-CLOSURE-01
 *
 * W0 — RED baseline probe for the discovery-result integrity and resource-bound
 * defects of `glob_workspace_files` at the pre-repair HEAD:
 *
 *   P0-A  enumeration failure swallowed by catch/continue -> false complete/no_matches;
 *         inaccessible base disguised as not_found.
 *   P0-B  time checked between directories only; no aggregate entry/work cap;
 *         whole-directory materialization/sort; only pre-aborted cancellation.
 *   P1-C  maxOutputChars counts only relative-path strings, not the serialized
 *         model-visible response.
 *
 * Every assertion encodes the INTENDED repaired behaviour (RED before, GREEN
 * after). It drives the REAL tool route (createGlobWorkspaceFilesTool -> host
 * seam -> kernel) over inert temp fixtures. No shell, no real restricted area,
 * no large hostile file. NOT LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, type GlobWorkspaceFilesResult } from "./repository-inspection"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createGlobWorkspaceFilesTool } from "./repository-inspection-tool"

const context = (overrides: Partial<AgentToolContext> = {}): AgentToolContext =>
	({ agentId: "sdt01c1-red", iteration: 1, ...overrides }) as AgentToolContext

let workspace: string
const unreadable: string[] = []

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

function lockDir(rel: string): void {
	const abs = path.join(workspace, rel)
	fs.mkdirSync(abs, { recursive: true })
	fs.chmodSync(abs, 0o000)
	unreadable.push(abs)
}

async function runGlob(
	root: string,
	input: Record<string, unknown>,
	options: {
		resolvePathAuthority?: (absolutePath: string) => boolean | "unavailable"
		globLimits?: Record<string, unknown>
		globRuntime?: unknown
		signal?: AbortSignal
	} = {},
): Promise<GlobWorkspaceFilesResult> {
	const tool = createGlobWorkspaceFilesTool({
		host: makeHost(root, options.resolvePathAuthority),
		...(options.globLimits === undefined ? {} : { globLimits: options.globLimits as never }),
		...(options.globRuntime === undefined ? {} : ({ globRuntime: options.globRuntime } as never)),
	} as never)
	return (await tool.execute(
		{ operationId: "red-probe", ...input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as GlobWorkspaceFilesResult
}

beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt01c1-red-")))
})

afterEach(() => {
	for (const dir of unreadable.splice(0)) {
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			/* best effort */
		}
	}
	fs.rmSync(workspace, { recursive: true, force: true })
})

describe("SDT-01-C1 RED — P0-A truthful completeness on enumeration failure", () => {
	it("an authorized unreadable child before any match is NOT reported as no_matches", async () => {
		writeFile("blocked/inner.ts", "export const inner = 1\n")
		lockDir("blocked")
		const r = await runGlob(workspace, { glob: "**/*.ts" })
		expect(r.status).toBe("truncated")
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("enumeration_error")
	})

	it("an authorized unreadable child after a valid match is NOT reported as complete", async () => {
		writeFile("visible.ts", "export const visible = 1\n")
		writeFile("blocked/inner.ts", "export const inner = 1\n")
		lockDir("blocked")
		const r = await runGlob(workspace, { glob: "**/*.ts" })
		expect(r.status).toBe("truncated")
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("enumeration_error")
	})

	it("an inaccessible base is distinct from a missing base", async () => {
		writeFile("locked/inner.ts", "export const inner = 1\n")
		lockDir("locked")
		const inaccessible = await runGlob(workspace, { glob: "**/*.ts", directory: "locked" })
		expect(inaccessible.status).toBe("truncated")
		expect((inaccessible as { truncatedBy?: string }).truncatedBy).toBe("enumeration_error")
		const missing = await runGlob(workspace, { glob: "**/*.ts", directory: "no-such-dir" })
		expect(missing.status).toBe("not_found")
	})
})

describe("SDT-01-C1 RED — P0-B meaningful work bounds", () => {
	it("an injected aggregate considered-entry budget cuts wide-directory work", async () => {
		for (let i = 0; i < 10; i += 1) {
			writeFile(`files/a_file_${String(i).padStart(2, "0")}.txt`, "inert\n")
		}
		let authorityCalls = 0
		const r = await runGlob(
			workspace,
			{ glob: "files/**/*.zzz" },
			{
				globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxConsideredEntries: 3 },
				resolvePathAuthority: () => {
					authorityCalls += 1
					return true
				},
			},
		)
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("entry_budget")
		expect(r.truncated).toBe(true)
		expect(authorityCalls).toBeLessThanOrEqual(4)
	})

	it("a monotonic clock crossing the deadline during a directory is observed", async () => {
		writeFile("d/one.ts", "export const one = 1\n")
		writeFile("d/two.ts", "export const two = 2\n")
		let clock = 0
		const runtime = {
			now: () => clock,
			openDirectory: async (abs: string) => {
				const dir = await fs.promises.opendir(abs)
				return {
					read: async () => {
						const e = await dir.read()
						return e ?? null
					},
					close: async () => {
						await dir.close()
					},
				}
			},
		}
		const r = await runGlob(
			workspace,
			{ glob: "d/*.ts" },
			{
				globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxElapsedMs: 50 },
				globRuntime: runtime,
				resolvePathAuthority: () => {
					clock += 1000
					return true
				},
			},
		)
		expect((r as { truncatedBy?: string }).truncatedBy).toBe("time_budget")
	})

	it("a mid-flight event-loop AbortSignal is observed during discovery", async () => {
		for (let i = 0; i < 4; i += 1) {
			writeFile(`w/f${i}.ts`, "export const x = 1\n")
		}
		const controller = new AbortController()
		queueMicrotask(() => controller.abort())
		const r = await runGlob(workspace, { glob: "w/**/*.ts" }, { signal: controller.signal })
		expect(r.status).toBe("cancelled")
	})
})

describe("SDT-01-C1 RED — P1-C output accounting over the serialized response", () => {
	it("the model-visible serialized result stays within maxOutputChars", async () => {
		writeFile('docs/a very long name with "quotes".md', "inert\n")
		writeFile("docs/文档-长长的名字-one.md", "inert\n")
		for (let i = 0; i < 6; i += 1) {
			writeFile(`docs/ordinary-file-name-${String(i).padStart(2, "0")}.md`, "inert\n")
		}
		const baseline = await runGlob(workspace, { glob: "docs/*.md" })
		const fullBytes = Buffer.byteLength(JSON.stringify(baseline), "utf8")
		const cap = fullBytes - 1
		const bounded = await runGlob(
			workspace,
			{ glob: "docs/*.md" },
			{ globLimits: { ...DEFAULT_GLOB_WORKSPACE_FILES_LIMITS, maxOutputChars: cap } },
		)
		expect(Buffer.byteLength(JSON.stringify(bounded), "utf8")).toBeLessThanOrEqual(cap)
	})
})
