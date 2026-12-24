/**
 * ACT-CLINEMM-SDT-03-BOUNDED-STRUCTURED-TOOL-COMPOSITION-AND-FORMAL-QUALIFICATION-01
 *
 * W2 — REGISTERED PRODUCTION-SEAM witness for the ONE bounded, typed, read-only
 * composition `read_workspace_matches` (discovery -> exact search restricted to
 * the admitted candidates -> bounded selected range read).
 *
 * Every case drives the REAL production seam:
 *   dogfood feature activation -> `createVscodeExtraTools` (registration) -> the
 *   REAL `read_workspace_matches` tool -> the REAL host adapter
 *   (`createVscodeRepositoryInspectionHost`) -> the REAL incumbent read
 *   authority (`.clineignore` via ClineIgnoreController) -> the REAL incumbent
 *   discovery / search / bounded receiving read kernels.
 *
 * The ONLY fixture is an inert temp repository under os.tmpdir(). NO shell, NO
 * operator data, NO extension host, NO live workspace. NOT LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentTool, AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME as DEFAULT_SEARCH_RUNTIME } from "./exact-content-search"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createReadWorkspaceMatchesTool } from "./repository-inspection-tool"
import { createVscodeExtraTools } from "./vscode-runtime-builder"
import type {
	WorkspaceReadCompositionLimits,
	WorkspaceReadCompositionResult,
	WorkspaceReadCompositionRuntime,
} from "./workspace-read-composition"

const mcpHubStub = { getServers: () => [] as never[] } as never

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "sdt03-witness", iteration: 1, ...overrides } as AgentToolContext
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

const FIXTURE: Record<string, string> = {
	".clineignore": "secret.txt\n",
	"secret.txt": "sharedMarker inert-secret-placeholder\n",
	"src/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha'\nexport const tail = 3\n",
	"src/beta.ts": "export const beta = 2\n// sharedMarker here too\nexport const end = 4\n",
	"src/gamma.md": "# inert doc\nno marker here\n",
	"docs/notes.txt": "sharedMarker in docs\nsecond line\n",
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt03-witness-")))
	for (const [rel, body] of Object.entries(FIXTURE)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
	authority = createSessionCodeIntelligenceReadAuthority(workspace)
	await authority.initialize()
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await authority.dispose().catch(() => undefined)
	fs.rmSync(workspace, { recursive: true, force: true })
})

function buildHost(): RepositoryInspectionHost {
	return createVscodeRepositoryInspectionHost({
		authority,
		workspaceRoot: workspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function registeredTools(): Promise<AgentTool[]> {
	return createVscodeExtraTools(mcpHubStub, {
		cwd: workspace,
		resolveWorkspaceTrust: () => true,
		repositoryInspectionHost: buildHost(),
	})
}

function toolNamed(tools: AgentTool[], name: string): AgentTool {
	const tool = tools.find((t) => t.name === name)
	if (tool === undefined) throw new Error(`registered tool ${name} not found`)
	return tool
}

async function compose(
	input: Record<string, unknown>,
	options: {
		limits?: Partial<WorkspaceReadCompositionLimits>
		runtime?: WorkspaceReadCompositionRuntime
		signal?: AbortSignal
	} = {},
): Promise<WorkspaceReadCompositionResult> {
	const tool = createReadWorkspaceMatchesTool({
		host: buildHost(),
		...(options.limits === undefined ? {} : { compositionLimits: options.limits as never }),
		...(options.runtime === undefined ? {} : { compositionRuntime: options.runtime }),
	} as never)
	return (await tool.execute(
		{ operationId: "sdt03-case", ...input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as WorkspaceReadCompositionResult
}

const POSITIVE = {
	glob: "src/**/*.ts",
	literal: "sharedMarker",
	selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
}

describe("SDT-03 W2 F1 — end-to-end discover -> exact match -> batched selected ranges", () => {
	it("F1-a: positive workflow returns admitted candidates, matches and selected ranges", async () => {
		const r = await compose(POSITIVE)
		expect(r.status).toBe("complete")
		expect(r.truncated).toBe(false)
		expect(r.authorityApplied).toBe(true)
		expect(r.candidates).toEqual(["src/alpha.ts", "src/beta.ts"])
		expect(r.candidateCount).toBe(2)
		expect(r.matches.map((m) => `${m.path}:${m.line}`)).toEqual(["src/alpha.ts:2", "src/beta.ts:2"])
		// Selected ranges carry ACTUAL fixture text with the inclusive bounds.
		expect(r.ranges).toHaveLength(2)
		expect(r.ranges[0]).toEqual({
			path: "src/alpha.ts",
			matchOrdinal: 0,
			startLine: 2,
			endLine: 3,
			lines: ["export const sharedMarker = 'alpha'", "export const tail = 3"],
			clipped: false,
		})
		expect(r.ranges[1]).toEqual({
			path: "src/beta.ts",
			matchOrdinal: 1,
			startLine: 2,
			endLine: 2,
			lines: ["// sharedMarker here too"],
			clipped: false,
		})
		// The protected secret never appears anywhere in the published payload.
		expect(JSON.stringify(r)).not.toContain("inert-secret-placeholder")
	})

	it("F1-b: empty discovery stops safely with no dependent dispatch", async () => {
		const r = await compose({ glob: "nope/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] })
		expect(r.status).toBe("no_matches")
		expect(r.candidateCount).toBe(0)
		expect(r.matchCount).toBe(0)
		expect(r.rangeCount).toBe(0)
		expect(r.dispatches).toBe(1)
		expect(r.stageNotes).toEqual(expect.arrayContaining(["search:skipped_empty_candidates"]))
	})

	it("F1-c: no matching rows is an honest no_matches, not a refusal", async () => {
		const r = await compose({ glob: "src/**/*.ts", literal: "zzz-not-present", selections: [{ matchOrdinal: 0 }] })
		expect(r.status).toBe("no_matches")
		expect(r.candidateCount).toBe(2)
		expect(r.matchCount).toBe(0)
		expect(r.rangeCount).toBe(0)
		expect(r.stageNotes).toEqual(expect.arrayContaining(["ranges:skipped_empty_matches"]))
	})

	it("F1-d: a truncated prerequisite keeps partial coverage explicit", async () => {
		const r = await compose(
			{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0, spanAfter: 1 }] },
			{ limits: { maxCandidates: 1 } },
		)
		// The candidate cap admitted ONE candidate, so the search only saw it.
		expect(r.candidateCount).toBe(1)
		expect(r.truncated).toBe(true)
		expect(r.status).toBe("partial")
		expect(r.candidates).toEqual(["src/alpha.ts"])
		expect(r.rangeCount).toBe(1)
		// A truncated prerequisite is reported with a truthful cause and note.
		expect(r.truncatedBy).toBeDefined()
		expect(r.stageNotes.some((n) => n.startsWith("discovery:truncated"))).toBe(true)
		expect(r.note).toContain("BOUNDED PARTIAL")
	})
})

describe("SDT-03 W2 F2 — request validation and typed dependency", () => {
	it("F2-a: an invalid request is refused BEFORE any protected effect", async () => {
		const bad = [
			{ glob: "", literal: "sharedMarker", selections: [] },
			{ glob: "src/**/*.ts", literal: "", selections: [] },
			{ glob: "src/**/*.ts", literal: "bad\nline", selections: [] },
			{ ...POSITIVE, extra: "not-allowed" },
			{ ...POSITIVE, selections: [{ matchOrdinal: 0 }, { matchOrdinal: 0 }] },
		]
		for (const input of bad) {
			const r = await compose(input as Record<string, unknown>)
			expect(["unsupported_input", "partial"]).toContain(r.status)
			expect(r.dispatches).toBe(0)
			expect(r.candidates).toHaveLength(0)
			expect(r.matches).toHaveLength(0)
			expect(r.ranges).toHaveLength(0)
		}
	})

	it("F2-b: a selection ordinal beyond the admitted matches is rejected without dependent effect", async () => {
		const r = await compose({ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 5 }] })
		expect(r.status).toBe("partial")
		expect(r.truncatedBy).toBe("incomplete")
		expect(r.rangeCount).toBe(0)
		expect(r.stageNotes).toEqual(expect.arrayContaining(["selection:dependency_invalid"]))
		// discovery + search dispatched, NO range read dispatched
		expect(r.dispatches).toBe(2)
	})

	it("F2-c: selections must be STRICTLY ASCENDING by matchOrdinal (static refusal)", async () => {
		const r = await compose({
			glob: "src/**/*.ts",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 1 }, { matchOrdinal: 0 }],
		})
		// Order/duplication is a STATIC input property: refused before any effect.
		expect(r.status).toBe("unsupported_input")
		expect(r.dispatches).toBe(0)
		expect(r.rangeCount).toBe(0)
		expect(r.candidates).toHaveLength(0)
	})

	it("F2-d: only ADMITTED candidates and matches are read (protected/outside files never enter)", async () => {
		const r = await compose({
			glob: "**/*.ts",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0 }, { matchOrdinal: 1 }],
		})
		expect(r.status).toBe("complete")
		// docs/notes.txt is a .txt (outside the glob) and secret.txt is protected.
		expect(r.candidates).toEqual(["src/alpha.ts", "src/beta.ts"])
		expect(r.candidates).not.toContain("secret.txt")
		expect(r.candidates).not.toContain("docs/notes.txt")
		expect(JSON.stringify(r)).not.toContain("inert-secret-placeholder")
	})
})

describe("SDT-03 W2 F3 — authority and registration conservation", () => {
	it("F3-a: profile disabled keeps the route ABSENT; absent host binding keeps it absent", async () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "stable" })
		const stableTools = await registeredTools()
		expect(stableTools.some((t) => t.name === "read_workspace_matches")).toBe(false)

		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		const noHost = await createVscodeExtraTools(mcpHubStub, { cwd: workspace, resolveWorkspaceTrust: () => true })
		expect(noHost.some((t) => t.name === "read_workspace_matches")).toBe(false)
	})

	it("F3-b: valid host + dogfood registers exactly ONE added read-only route alongside the incumbents", async () => {
		const tools = await registeredTools()
		const names = tools.map((t) => t.name)
		expect(names).toEqual(
			expect.arrayContaining([
				"list_repository_files",
				"inspect_git",
				"glob_workspace_files",
				"search_workspace_text",
				"inspect_git_history",
				"read_workspace_matches",
			]),
		)
		const tool = toolNamed(tools, "read_workspace_matches")
		const schema = tool.inputSchema as { required?: string[]; additionalProperties?: boolean }
		expect(schema.required).toEqual(expect.arrayContaining(["operationId", "glob", "literal", "selections"]))
		expect(schema.additionalProperties).toBe(false)
		const props = Object.keys((schema as { properties?: Record<string, unknown> }).properties ?? {})
		// No authority-widening, absolute-path or arbitrary-dispatch field exists.
		expect(props).not.toContain("root")
		expect(props).not.toContain("absolutePath")
		expect(props).not.toContain("authority")
		expect(props).not.toContain("operations")
		expect(props).not.toContain("toolNames")
	})

	it("F3-c: unavailable authority at admission refuses with NO disclosed payload", async () => {
		const denying = createReadWorkspaceMatchesTool({
			host: {
				resolveAuthorityRevision: () => undefined,
				resolveAuthority: () => undefined,
			},
		} as never)
		const r = (await denying.execute({ operationId: "f3-c", ...POSITIVE }, context())) as WorkspaceReadCompositionResult
		expect(r.status).toBe("refused")
		expect(r.candidates).toHaveLength(0)
		expect(r.matches).toHaveLength(0)
		expect(r.ranges).toHaveLength(0)
		expect(r.dispatches).toBe(0)
	})

	it("F3-d: authority loss observed during the workflow is ABSORBING (no later protected effect)", async () => {
		const snapshot = (decisionEpoch: number) => ({
			authorizedRoot: workspace,
			taskId: "t",
			ownerId: "s",
			grantEpoch: 1,
			decisionEpoch,
			valid: true,
			resolvePathAuthority: () => true as const,
		})
		// Healthy control: a stable decision epoch (1) completes the workflow.
		let _healthyCalls = 0
		const healthyTool = createReadWorkspaceMatchesTool({
			host: {
				resolveAuthorityRevision: () => {
					_healthyCalls += 1
					return 1
				},
				resolveAuthority: snapshot,
			},
		} as never)
		// Lossy binding: the SAME outstanding operation sees epoch 1 at entry and
		// at the first revalidation, then sees a NEW epoch (2) — a lost grant
		// lineage. From that point the operation must refuse and never revive.
		let lossCalls = 0
		const lossyTool = createReadWorkspaceMatchesTool({
			host: {
				resolveAuthorityRevision: () => {
					lossCalls += 1
					return lossCalls <= 2 ? 1 : 2
				},
				resolveAuthority: snapshot,
			},
		} as never)
		const healthy = (await healthyTool.execute(
			{ operationId: "f3-d-ok", ...POSITIVE },
			context(),
		)) as WorkspaceReadCompositionResult
		expect(healthy.status).toBe("complete")
		expect(healthy.ranges).toHaveLength(2)
		const refused = (await lossyTool.execute(
			{ operationId: "f3-d-loss", ...POSITIVE },
			context(),
		)) as WorkspaceReadCompositionResult
		expect(refused.status).toBe("refused")
		expect(refused.dispatches).toBeLessThan(healthy.dispatches)
		expect(refused.ranges).toHaveLength(0)
		expect(refused.matches).toHaveLength(0)
		expect(refused.candidates).toHaveLength(0)
		// Terminal latch: publication happened ONCE, on the honest envelope. No
		// fixture byte is disclosed (the echoed `literal` label is the caller's
		// own input, never repository content).
		expect(JSON.stringify(refused)).not.toContain("export const")
		expect(JSON.stringify(refused)).not.toContain("src/alpha.ts")
	})
})

describe("SDT-03 W2 F4 — shared bounded admission and output envelope", () => {
	it("F4-a: the exact-limit case still succeeds (no off-by-one)", async () => {
		// 1 discovery + 1 search + 2 range dispatches = 4 logical dispatches.
		const r = await compose(POSITIVE, { limits: { maxDispatches: 4, maxTotalSpanLines: 3, maxMatches: 2 } })
		expect(r.status).toBe("complete")
		expect(r.dispatches).toBe(4)
		expect(r.spanLineCount).toBe(3)
	})

	it("F4-b: ONE excess is rejected before any protected effect", async () => {
		const tooMany = await compose(
			{ ...POSITIVE, selections: [{ matchOrdinal: 0 }, { matchOrdinal: 1 }] },
			{ limits: { maxSelections: 1 } },
		)
		expect(tooMany.status).toBe("unsupported_input")
		expect(tooMany.dispatches).toBe(0)

		const tooManySpan = await compose(POSITIVE, { limits: { maxTotalSpanLines: 2 } })
		expect(tooManySpan.status).toBe("unsupported_input")
		expect(tooManySpan.dispatches).toBe(0)

		const tooManyCandidates = await compose(POSITIVE, { limits: { maxCandidates: 0 } })
		expect(tooManyCandidates.status).toBe("unsupported_input")
		expect(tooManyCandidates.dispatches).toBe(0)
	})

	it("F4-c: the aggregate dispatch budget is NOT reset per stage", async () => {
		// 1 discovery + 1 search = 2; a 3-dispatch ceiling leaves room for ONE range.
		const r = await compose(POSITIVE, { limits: { maxDispatches: 3 } })
		expect(r.status).toBe("partial")
		expect(r.truncatedBy).toBe("dispatch_budget")
		expect(r.dispatches).toBe(3)
		expect(r.rangeCount).toBe(1)
	})

	it("F4-d: the output ceiling bounds the ACTUAL serialized bytes and reports output_budget", async () => {
		// 1. Measure the unconstrained envelope, then cut strictly below it.
		const full = await compose(POSITIVE)
		const fullBytes = Buffer.byteLength(JSON.stringify(full), "utf8")
		expect(full.status).toBe("complete")
		const cap = fullBytes - 80
		const r = await compose(POSITIVE, { limits: { maxOutputChars: cap } })
		expect(r.truncated).toBe(true)
		expect(Buffer.byteLength(JSON.stringify(r), "utf8")).toBeLessThanOrEqual(cap)
		// An envelope cut is never reported as a complete result.
		expect(r.status).not.toBe("complete")
	})

	it("F4-e: the per-range span cap is enforced BEFORE effect and the exact span succeeds", async () => {
		// Exact: 1 match line + spanAfter 1 = 2 = the ceiling.
		const exact = await compose(
			{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0, spanAfter: 1 }] },
			{ limits: { maxSpanLinesPerRange: 2 } },
		)
		expect(exact.status).toBe("complete")
		expect(exact.ranges[0].endLine - exact.ranges[0].startLine + 1).toBe(2)

		// One excess: 1 + 9 = 10 > 2, refused statically with NO dispatch.
		const excess = await compose(
			{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0, spanAfter: 9 }] },
			{ limits: { maxSpanLinesPerRange: 2 } },
		)
		expect(excess.status).toBe("unsupported_input")
		expect(excess.dispatches).toBe(0)
		expect(excess.ranges).toHaveLength(0)
	})
})

describe("SDT-03 W2 F5 — lifecycle, cancellation and non-revival", () => {
	it("F5-a: abort BEFORE the first action performs NO protected dispatch", async () => {
		const controller = new AbortController()
		controller.abort()
		const r = await compose(POSITIVE, { signal: controller.signal })
		expect(r.status).toBe("cancelled")
		expect(r.dispatches).toBe(0)
		expect(r.candidates).toHaveLength(0)
		expect(r.matches).toHaveLength(0)
		expect(r.ranges).toHaveLength(0)
	})

	it("F5-b: abort observed while the operation awaits a child stops LATER dispatch", async () => {
		const controller = new AbortController()
		let abortedOnce = false
		// Deterministic barrier: the FIRST bounded read in the search stage aborts
		// the operation. No sleeps, no timing guesses.
		const searchRuntime = {
			now: () => 0,
			openDirectory: DEFAULT_SEARCH_RUNTIME.openDirectory,
			readFileBounded: async (absolutePath: string, maxBytes: number, guard?: () => boolean) => {
				if (!abortedOnce) {
					abortedOnce = true
					controller.abort()
				}
				return DEFAULT_SEARCH_RUNTIME.readFileBounded(absolutePath, maxBytes, guard)
			},
		}
		const r = await compose(POSITIVE, { signal: controller.signal, runtime: { search: searchRuntime } })
		expect(r.status).toBe("cancelled")
		// The range-read stage never ran after the observed cancellation.
		expect(r.ranges).toHaveLength(0)
		expect(r.dispatches).toBeLessThan(4)
	})

	it("F5-c: a later healthy observation cannot revive a cancelled operation, and a second operation starts fresh", async () => {
		const controller = new AbortController()
		controller.abort()
		const cancelled = await compose(POSITIVE, { signal: controller.signal })
		expect(cancelled.status).toBe("cancelled")

		// A fresh independent operation inherits NO counters or selection.
		const fresh = await compose(POSITIVE, { limits: { maxDispatches: 4 } })
		expect(fresh.status).toBe("complete")
		expect(fresh.dispatches).toBe(4)
		expect(fresh.rangeCount).toBe(2)
	})

	it("F5-d: the elapsed budget is charged from the injected clock and cuts deterministically", async () => {
		let clock = 0
		const r = await compose(POSITIVE, {
			runtime: { now: () => (clock += 10_000) },
			limits: { maxElapsedMs: 4_000 },
		})
		expect(r.status).toBe("partial")
		expect(r.truncatedBy).toBe("time_budget")
	})
})

describe("SDT-03 W2 F6 — conservation of the incumbent direct operations", () => {
	it("F6-a: direct glob / search / read operations still work and stay independently authorized", async () => {
		const tools = await registeredTools()
		const glob = toolNamed(tools, "glob_workspace_files")
		const g = (await glob.execute({ operationId: "f6-glob", glob: "src/**/*.ts" }, context())) as {
			status: string
			entries?: Array<{ path: string }>
		}
		expect(g.status).toBe("complete")
		expect(g.entries?.map((e) => e.path)).toEqual(["src/alpha.ts", "src/beta.ts"])
		const search = toolNamed(tools, "search_workspace_text")
		const s = (await search.execute(
			{ operationId: "f6-search", literal: "sharedMarker", glob: "src/**/*.ts" },
			context(),
		)) as { status: string; matches?: unknown[] }
		expect(s.status).toBe("complete")
	})

	it("F6-b: the composition route cannot reach formatter/Git/terminal capabilities", async () => {
		const tools = await registeredTools()
		const tool = toolNamed(tools, "read_workspace_matches")
		const schema = tool.inputSchema as { properties?: Record<string, unknown> }
		const props = Object.keys(schema.properties ?? {})
		// Only narrowing caps and the two typed literals exist: no stage selector
		// that could name another tool, and no git/formatter/terminal input.
		expect(props.sort()).toEqual([
			"candidateLimit",
			"directory",
			"glob",
			"literal",
			"matchLimit",
			"operationId",
			"selections",
		])
		expect(tools.some((t) => t.name === "format_document")).toBe(true)
	})
})
