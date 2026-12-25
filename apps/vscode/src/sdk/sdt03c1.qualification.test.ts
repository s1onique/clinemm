/**
 * ACT-CLINEMM-SDT-03-C1-PUBLICATION-RANGE-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * W2 — REGISTERED PRODUCTION-SEAM qualification witnesses for the three
 * independently reproduced SDT-03 production-contract defects:
 *
 *   A  a path admitted during the outstanding operation can become unavailable
 *      before final publication; retained content must NOT be disclosed.
 *   B  inclusive range arithmetic at BOF, the returned (not requested) extent
 *      at EOF, per-line clipping and truthful aggregate classification.
 *   C  observable match dependency continuity at the receiving range read.
 *
 * Every case drives the REAL production seam: the registered
 * `read_workspace_matches` tool (`createReadWorkspaceMatchesTool`) with the
 * REAL incumbent discovery / exact-search / bounded receiving read kernels and
 * REAL native fixture bytes. The ONLY fixture is an inert temp repository
 * under os.tmpdir(). NO shell, NO operator data, NO extension host, NO live
 * workspace. Evidence class: REAL_PRODUCTION_SEAM (controlled host authority
 * decision / deterministic fixture barrier), NOT LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME as DEFAULT_SEARCH_RUNTIME } from "./exact-content-search"
import { createReadWorkspaceMatchesTool } from "./repository-inspection-tool"
import type {
	WorkspaceReadCompositionLimits,
	WorkspaceReadCompositionResult,
	WorkspaceReadCompositionRuntime,
} from "./workspace-read-composition"

function context(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "sdt03c1-witness", iteration: 1, ...overrides } as AgentToolContext
}

let workspace: string
let authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

/** Inert fixture bytes for the A/B/C witnesses (deterministic, owned, benign). */
const FIXTURE: Record<string, string> = {
	".clineignore": "secret.txt\n",
	"secret.txt": "sharedMarker inert-secret-placeholder\n",
	// --- A: two admitted candidates/matches, two selections ------------------
	"adir/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha'\nexport const tail = 3\n",
	"adir/beta.ts": "export const beta = 2\n// sharedMarker here too\nexport const end = 4\n",
	// --- B: BOF / interior / EOF windows ------------------------------------
	"bofdir/bof.txt": "sharedMarker at line one\nline two\nline three\nline four\nline five\nline six\n",
	"mid/bmid.txt": "line one\nline two\nsharedMarker interior\nline four\nline five\nline six\n",
	"eofdir/eof.txt": "line one\nline two\nsharedMarker at last\n",
	// --- B: per-line character clipping -------------------------------------
	// 519 UTF-16 code units: genuinely beyond the 400-code-unit per-line cap.
	"clipdir/clip.txt": `head ${"x".repeat(250)} sharedMarker ${"y".repeat(250)}\n`,
	// --- C: observable match continuity -------------------------------------
	"cdir/c.txt": "sharedMarker alpha\nline two\nline three\n",
}

beforeEach(async () => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt03c1-witness-")))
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

interface ControlledHost {
	readonly host: never
	readonly runtime: WorkspaceReadCompositionRuntime
	readonly pathDecisions: Array<{ path: string; decision: boolean }>
	readonly readLog: string[]
	readonly denied: Set<string>
}

/**
 * A controlled incumbent host seam: the SAME captured binding (root / task /
 * owner / grant / decision epoch) stays valid and current for the whole
 * operation, while the PER-PATH decision can be withdrawn by an explicit,
 * deterministic barrier. No new authority policy is introduced: the same
 * `resolveAuthorityRevision` / `resolveAuthority` / `resolvePathAuthority`
 * host contract is driven with a controlled answer.
 */
function controlledHost(options: { readonly onRead?: (abs: string) => void } = {}): ControlledHost {
	const pathDecisions: Array<{ path: string; decision: boolean }> = []
	const readLog: string[] = []
	const denied = new Set<string>()
	const runtime: WorkspaceReadCompositionRuntime = {
		search: {
			now: () => 0,
			openDirectory: DEFAULT_SEARCH_RUNTIME.openDirectory,
			readFileBounded: async (abs: string, maxBytes: number, guard?: () => boolean) => {
				readLog.push(path.relative(workspace, abs).split(path.sep).join("/"))
				options.onRead?.(abs)
				return DEFAULT_SEARCH_RUNTIME.readFileBounded(abs, maxBytes, guard)
			},
		},
	}
	const host = {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: () => ({
			authorizedRoot: workspace,
			taskId: "inert-task",
			ownerId: "inert-owner",
			grantEpoch: 1,
			decisionEpoch: 1,
			valid: true as const,
			resolvePathAuthority: (abs: string) => {
				const decision = !denied.has(abs)
				pathDecisions.push({
					path: path.relative(workspace, abs).split(path.sep).join("/") || ".",
					decision,
				})
				return decision
			},
		}),
	}
	return { host: host as never, runtime, pathDecisions, readLog, denied }
}

async function compose(
	input: Record<string, unknown>,
	options: {
		limits?: Partial<WorkspaceReadCompositionLimits>
		runtime?: WorkspaceReadCompositionRuntime
		host?: never
	} = {},
): Promise<WorkspaceReadCompositionResult> {
	const tool = createReadWorkspaceMatchesTool({
		host: options.host ?? controlledHost().host,
		...(options.limits === undefined ? {} : { compositionLimits: options.limits as never }),
		...(options.runtime === undefined ? {} : { compositionRuntime: options.runtime }),
	} as never)
	return (await tool.execute({ operationId: "sdt03c1-case", ...input }, context())) as WorkspaceReadCompositionResult
}

// ===========================================================================
// A — receiving and final disclosure authority conservation
// ===========================================================================
describe("SDT-03-C1 A — final publication disclosure authority", () => {
	it("A-healthy: healthy control completes with both ranges", async () => {
		const ctl = controlledHost()
		const r = await compose(
			{
				glob: "adir/*.ts",
				literal: "sharedMarker",
				selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
			},
			{ host: ctl.host, runtime: ctl.runtime },
		)
		expect(r.status).toBe("complete")
		expect(r.rangeCount).toBe(2)
		expect(r.matchCount).toBe(2)
		expect(JSON.stringify(r)).not.toContain("inert-secret-placeholder")
	})

	it("A-red: per-path authority withdrawn before final publication refuses with NO protected payload", async () => {
		const alphaAbs = path.join(workspace, "adir/alpha.ts")
		const betaAbs = path.join(workspace, "adir/beta.ts")
		const ctl = controlledHost({
			onRead: (abs) => {
				// Deterministic barrier: the SECOND native read of beta.ts is the
				// range read of the LAST admitted selection, i.e. the operation is
				// finished producing its admissible result data. alpha.ts is never
				// re-checked by the kernel after its own selection is complete.
				if (abs === betaAbs && ctl.readLog.filter((p) => p === "adir/beta.ts").length === 2) {
					ctl.denied.add(alphaAbs)
				}
			},
		})
		const r = await compose(
			{
				glob: "adir/*.ts",
				literal: "sharedMarker",
				selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
			},
			{ host: ctl.host, runtime: ctl.runtime },
		)
		// The withdrawn per-path decision must be enforced at the ACTUAL final
		// publication boundary: a typed refusal with EVERY protected byte
		// suppressed — never `complete`, never a silently dropped row.
		expect(r.status).toBe("refused")
		expect(r.ranges).toHaveLength(0)
		expect(r.matches).toHaveLength(0)
		expect(r.candidates).toHaveLength(0)
		expect(JSON.stringify(r)).not.toContain("adir/alpha.ts")
		expect(JSON.stringify(r)).not.toContain("export const sharedMarker")
	})
})

// ===========================================================================
// B — exact inclusive range and honest clipping
// ===========================================================================
describe("SDT-03-C1 B — inclusive range arithmetic, actual extent and clipping", () => {
	it("B-bof-before-only: beginning-of-file clamping must not widen the after side", async () => {
		const r = await compose({
			glob: "bofdir/*.txt",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0, spanBefore: 3 }],
		})
		expect(r.matches.map((m) => m.line)).toEqual([1])
		expect(r.rangeCount).toBe(1)
		const row = r.ranges[0]
		expect(row.startLine).toBe(1)
		expect(row.endLine).toBe(1)
		expect(row.lines).toEqual(["sharedMarker at line one"])
		expect(row.clipped).toBe(false)
		expect(r.status).toBe("complete")
	})

	it("B-bof-before-and-after: the requested window is anchored on the match line", async () => {
		const r = await compose({
			glob: "bofdir/*.txt",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0, spanBefore: 3, spanAfter: 1 }],
		})
		const row = r.ranges[0]
		expect(row.startLine).toBe(1)
		expect(row.endLine).toBe(2)
		expect(row.lines).toEqual(["sharedMarker at line one", "line two"])
		expect(row.clipped).toBe(false)
		expect(r.status).toBe("complete")
	})

	it("B-interior: an exact interior interval stays complete", async () => {
		const r = await compose({
			glob: "mid/*.txt",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0, spanBefore: 1, spanAfter: 1 }],
		})
		const row = r.ranges[0]
		expect(row.startLine).toBe(2)
		expect(row.endLine).toBe(4)
		expect(row.lines).toEqual(["line two", "sharedMarker interior", "line four"])
		expect(row.clipped).toBe(false)
		expect(r.status).toBe("complete")
	})

	it("B-exact-eof: a window ending exactly at the last line stays complete", async () => {
		const r = await compose({
			glob: "eofdir/*.txt",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0 }],
		})
		const row = r.ranges[0]
		expect(row.startLine).toBe(3)
		expect(row.endLine).toBe(3)
		expect(row.lines).toEqual(["sharedMarker at last"])
		expect(row.clipped).toBe(false)
		expect(r.status).toBe("complete")
	})

	it("B-beyond-eof: a window extending beyond EOF reports the ACTUAL extent and is not complete", async () => {
		const r = await compose({
			glob: "eofdir/*.txt",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0, spanAfter: 4 }],
		})
		const row = r.ranges[0]
		// Only ONE physical line exists at/after the match: the reported inclusive
		// extent must not claim lines that were never returned.
		expect(row.startLine).toBe(3)
		expect(row.endLine).toBe(3)
		expect(row.lines).toEqual(["sharedMarker at last"])
		expect(row.clipped).toBe(true)
		expect(r.status).not.toBe("complete")
		expect(r.truncated).toBe(true)
	})

	it("B-line-cap: a character-clipped line is marked and the aggregate is not complete", async () => {
		const exact = await compose({
			glob: "clipdir/*.txt",
			literal: "sharedMarker",
			selections: [{ matchOrdinal: 0 }],
		})
		// The fixture line is far longer than the host per-line cap.
		const row = exact.ranges[0]
		expect(row.clipped).toBe(true)
		expect(row.lines[0].length).toBeLessThanOrEqual(400)
		expect(exact.status).not.toBe("complete")
		expect(exact.truncated).toBe(true)

		// A cap wide enough for the whole line is NOT clipped.
		const full = await compose(
			{ glob: "clipdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] },
			{ limits: { maxLineChars: 1000 } },
		)
		expect(full.ranges[0].clipped).toBe(false)
		expect(full.status).toBe("complete")
	})
})

// ===========================================================================
// C — observable match dependency continuity (not a snapshot system)
// ===========================================================================
describe("SDT-03-C1 C — observable match dependency continuity at the range read", () => {
	it("C-healthy: an unchanged selected match remains a successful dependent range", async () => {
		const ctl = controlledHost()
		const r = await compose(
			{ glob: "cdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] },
			{ host: ctl.host, runtime: ctl.runtime },
		)
		expect(r.status).toBe("complete")
		expect(r.rangeCount).toBe(1)
		expect(r.ranges[0].lines).toEqual(["sharedMarker alpha"])
	})

	it("C-red: an observably changed selected match yields no successful dependent range and no complete", async () => {
		const cAbs = path.join(workspace, "cdir/c.txt")
		const ctl = controlledHost({
			onRead: (abs) => {
				// Deterministic barrier: the SECOND native read of c.txt is the
				// receiving range read. The fixture is rewritten so the admitted
				// match is observably gone at the selected physical line.
				if (abs === cAbs && ctl.readLog.filter((p) => p === "cdir/c.txt").length === 2) {
					fs.writeFileSync(cAbs, "changed line one\nline two\nline three\n", "utf8")
				}
			},
		})
		const r = await compose(
			{ glob: "cdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] },
			{ host: ctl.host, runtime: ctl.runtime },
		)
		expect(r.truncated).toBe(true)
		expect(r.status).not.toBe("complete")
		expect(r.stageNotes.some((n) => n.includes("match_dependency_mismatch"))).toBe(true)
		// No row is labelled a successful dependent range for the mismatch.
		expect(r.ranges.some((row) => row.path === "cdir/c.txt")).toBe(false)
	})
})
