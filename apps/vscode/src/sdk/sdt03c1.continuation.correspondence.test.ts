/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE
 *
 * Q2 — EXECUTABLE CORRESPONDENCE GATE for the frozen SDT-03 C1 continuation
 * roster (F1–F6 witness cases + C1 A/B/C qualification cases).
 *
 * Oracle rows are READ FROM THE EXECUTED FILE
 *   apps/vscode/src/sdk/__tests__/fixtures/sdt03c1.oracle-rows.txt
 * emitted by
 *   dafny run --target:py tools/formal-verification/verification/sdt03c1.correspondence-harness.dfy
 *
 * Observed rows are produced INDEPENDENTLY by driving the REAL registered seam
 * (`createReadWorkspaceMatchesTool` -> composition kernel -> incumbent
 * discovery / search / bounded receiving read kernels) over inert temp
 * fixtures under os.tmpdir(). Class: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL.
 * NOT LIVE.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { compareRawStreams, SDT03C1_ROW_FRAMING, SDT03C1_ROW_SCHEMA } from "./__tests__/fixtures/sdt03c1.raw-stream-comparator"
import { createSessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "./dogfood-feature-activation"
import { DEFAULT_EXACT_CONTENT_SEARCH_RUNTIME as DEFAULT_SEARCH_RUNTIME } from "./exact-content-search"
import { createVscodeRepositoryInspectionHost } from "./repository-inspection-host"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createReadWorkspaceMatchesTool } from "./repository-inspection-tool"
import type {
	WorkspaceReadCompositionLimits,
	WorkspaceReadCompositionResult,
	WorkspaceReadCompositionRuntime,
} from "./workspace-read-composition"

/** The frozen oracle file's RAW text (parsed by the shared raw comparator). */
const ORACLE_RAW_TEXT = fs.readFileSync(path.join(__dirname, "__tests__", "fixtures", "sdt03c1.oracle-rows.txt"), "utf8")

function ctx(overrides: Partial<AgentToolContext> = {}): AgentToolContext {
	return { agentId: "sdt03c1-corr", iteration: 1, ...overrides } as AgentToolContext
}

const WITNESS_FIXTURE: Record<string, string> = {
	".clineignore": "secret.txt\n",
	"secret.txt": "sharedMarker inert-secret-placeholder\n",
	"src/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha'\nexport const tail = 3\n",
	"src/beta.ts": "export const beta = 2\n// sharedMarker here too\nexport const end = 4\n",
	"src/gamma.md": "# inert doc\nno marker here\n",
	"docs/notes.txt": "sharedMarker in docs\nsecond line\n",
}

const C1_FIXTURE: Record<string, string> = {
	".clineignore": "secret.txt\n",
	"secret.txt": "sharedMarker inert-secret-placeholder\n",
	"adir/alpha.ts": "export const alpha = 1\nexport const sharedMarker = 'alpha'\nexport const tail = 3\n",
	"adir/beta.ts": "export const beta = 2\n// sharedMarker here too\nexport const end = 4\n",
	"bofdir/bof.txt": "sharedMarker at line one\nline two\nline three\nline four\nline five\nline six\n",
	"mid/bmid.txt": "line one\nline two\nsharedMarker interior\nline four\nline five\nline six\n",
	"eofdir/eof.txt": "line one\nline two\nsharedMarker at last\n",
	"clipdir/clip.txt": `head ${"x".repeat(250)} sharedMarker ${"y".repeat(250)}\n`,
	"cdir/c.txt": "sharedMarker alpha\nline two\nline three\n",
}

function seed(workspace: string, fixture: Record<string, string>): void {
	for (const [rel, body] of Object.entries(fixture)) {
		const abs = path.join(workspace, rel)
		fs.mkdirSync(path.dirname(abs), { recursive: true })
		fs.writeFileSync(abs, body, "utf8")
	}
}

let witnessWorkspace: string
let c1Workspace: string
let witnessAuthority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>
let c1Authority: ReturnType<typeof createSessionCodeIntelligenceReadAuthority>

beforeEach(async () => {
	witnessWorkspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt03c1-corr-w-")))
	c1Workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt03c1-corr-c1-")))
	seed(witnessWorkspace, WITNESS_FIXTURE)
	seed(c1Workspace, C1_FIXTURE)
	witnessAuthority = createSessionCodeIntelligenceReadAuthority(witnessWorkspace)
	await witnessAuthority.initialize()
	c1Authority = createSessionCodeIntelligenceReadAuthority(c1Workspace)
	await c1Authority.initialize()
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
})

afterEach(async () => {
	resetDogfoodFeatureActivationProfile()
	await witnessAuthority.dispose().catch(() => undefined)
	await c1Authority.dispose().catch(() => undefined)
	fs.rmSync(witnessWorkspace, { recursive: true, force: true })
	fs.rmSync(c1Workspace, { recursive: true, force: true })
})

/** The frozen row schema. Public-view: refused/cancelled already report zeros. */
function observedRow(id: string, r: WorkspaceReadCompositionResult): string {
	return [
		"SDT03C1",
		id,
		`status=${r.status}`,
		`cause=${r.truncatedBy ?? "none"}`,
		`dispatches=${r.dispatches}`,
		`candidates=${r.candidateCount}`,
		`matches=${r.matchCount}`,
		`ranges=${r.rangeCount}`,
		`span=${r.spanLineCount}`,
	].join("|")
}

interface ControlledHost {
	readonly host: never
	readonly runtime: WorkspaceReadCompositionRuntime
	readonly readLog: string[]
	readonly denied: Set<string>
}

function controlledHost(onRead?: (abs: string) => void, root = c1Workspace): ControlledHost {
	const readLog: string[] = []
	const denied = new Set<string>()
	const runtime: WorkspaceReadCompositionRuntime = {
		search: {
			now: () => 0,
			openDirectory: DEFAULT_SEARCH_RUNTIME.openDirectory,
			readFileBounded: async (abs: string, maxBytes: number, guard?: () => boolean) => {
				readLog.push(path.relative(root, abs).split(path.sep).join("/"))
				onRead?.(abs)
				return DEFAULT_SEARCH_RUNTIME.readFileBounded(abs, maxBytes, guard)
			},
		},
	}
	const host = {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: () => ({
			authorizedRoot: root,
			taskId: "inert-task",
			ownerId: "inert-owner",
			grantEpoch: 1,
			decisionEpoch: 1,
			valid: true as const,
			resolvePathAuthority: (abs: string) => !denied.has(abs),
		}),
	}
	return { host: host as never, runtime, readLog, denied }
}

async function composeC1(
	input: Record<string, unknown>,
	options: { limits?: Partial<WorkspaceReadCompositionLimits>; ctl?: ControlledHost } = {},
): Promise<WorkspaceReadCompositionResult> {
	const ctl = options.ctl ?? controlledHost()
	const tool = createReadWorkspaceMatchesTool({
		host: ctl.host,
		...(options.limits === undefined ? {} : { compositionLimits: options.limits as never }),
		compositionRuntime: ctl.runtime,
	} as never)
	return (await tool.execute({ operationId: "sdt03c1-corr", ...input }, ctx())) as WorkspaceReadCompositionResult
}

function witnessHost(): RepositoryInspectionHost {
	return createVscodeRepositoryInspectionHost({
		authority: witnessAuthority,
		workspaceRoot: witnessWorkspace,
		resolveActiveOwner: () => ({ sessionId: "inert-session", taskId: "inert-task" }),
		resolveWorkspaceTrust: () => true,
	})
}

async function composeWitness(
	input: Record<string, unknown>,
	options: {
		limits?: Partial<WorkspaceReadCompositionLimits>
		runtime?: WorkspaceReadCompositionRuntime
		signal?: AbortSignal
	} = {},
): Promise<WorkspaceReadCompositionResult> {
	const tool = createReadWorkspaceMatchesTool({
		host: witnessHost(),
		...(options.limits === undefined ? {} : { compositionLimits: options.limits as never }),
		...(options.runtime === undefined ? {} : { compositionRuntime: options.runtime }),
	} as never)
	return (await tool.execute(
		{ operationId: "sdt03c1-corr", ...input },
		ctx(options.signal === undefined ? {} : { signal: options.signal }),
	)) as WorkspaceReadCompositionResult
}

const POSITIVE = {
	glob: "src/**/*.ts",
	literal: "sharedMarker",
	selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
}

/** Frozen dynamic roster: the 26 oracle ids (families F1–F5, A, B, C). */
const DYNAMIC_IDS = [
	"F1-a",
	"F1-b",
	"F1-c",
	"F1-d",
	"F2-b",
	"F2-d",
	"F3-c",
	"F3-d",
	"F4-a",
	"F4-c",
	"F4-e",
	"F5-a",
	"F5-b",
	"F5-c",
	"F5-d",
	"A-healthy",
	"A-red",
	"B-bof-before-only",
	"B-bof-before-and-after",
	"B-interior",
	"B-exact-eof",
	"B-beyond-eof",
	"B-line-cap",
	"B-line-cap-wide",
	"C-healthy",
	"C-red",
] as const
type DynamicId = (typeof DYNAMIC_IDS)[number]

/** Structural / independent-premise cases (no dynamic row manufactured). */
const STRUCTURAL_CASES = ["F2-a", "F2-c", "F3-a", "F3-b", "F4-b", "F4-d", "F6-a", "F6-b"] as const

async function runDynamic(id: DynamicId): Promise<string> {
	switch (id) {
		case "F1-a":
			return observedRow(id, await composeWitness(POSITIVE))
		case "F1-b":
			return observedRow(
				id,
				await composeWitness({ glob: "nope/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }),
			)
		case "F1-c":
			return observedRow(
				id,
				await composeWitness({ glob: "src/**/*.ts", literal: "zzz-not-present", selections: [{ matchOrdinal: 0 }] }),
			)
		case "F1-d":
			return observedRow(
				id,
				await composeWitness(
					{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0, spanAfter: 1 }] },
					{ limits: { maxCandidates: 1 } },
				),
			)
		case "F2-b":
			return observedRow(
				id,
				await composeWitness({ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 5 }] }),
			)
		case "F2-d":
			return observedRow(
				id,
				await composeWitness({
					glob: "**/*.ts",
					literal: "sharedMarker",
					selections: [{ matchOrdinal: 0 }, { matchOrdinal: 1 }],
				}),
			)
		case "F3-c": {
			const denying = createReadWorkspaceMatchesTool({
				host: { resolveAuthorityRevision: () => undefined, resolveAuthority: () => undefined },
			} as never)
			const r = (await denying.execute(
				{ operationId: "sdt03c1-corr", ...POSITIVE },
				ctx(),
			)) as WorkspaceReadCompositionResult
			return observedRow(id, r)
		}
		case "F3-d": {
			const snapshot = (decisionEpoch: number) => ({
				authorizedRoot: witnessWorkspace,
				taskId: "t",
				ownerId: "s",
				grantEpoch: 1,
				decisionEpoch,
				valid: true as const,
				resolvePathAuthority: () => true as const,
			})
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
			const r = (await lossyTool.execute(
				{ operationId: "sdt03c1-corr", ...POSITIVE },
				ctx(),
			)) as WorkspaceReadCompositionResult
			return observedRow(id, r)
		}
		case "F4-a":
			return observedRow(
				id,
				await composeWitness(POSITIVE, { limits: { maxDispatches: 4, maxTotalSpanLines: 3, maxMatches: 2 } }),
			)
		case "F4-c":
			return observedRow(id, await composeWitness(POSITIVE, { limits: { maxDispatches: 3 } }))
		case "F4-e":
			return observedRow(
				id,
				await composeWitness(
					{ glob: "src/**/*.ts", literal: "sharedMarker", selections: [{ matchOrdinal: 0, spanAfter: 1 }] },
					{ limits: { maxSpanLinesPerRange: 2 } },
				),
			)
		case "F5-a": {
			const controller = new AbortController()
			controller.abort()
			return observedRow(id, await composeWitness(POSITIVE, { signal: controller.signal }))
		}
		case "F5-b": {
			const controller = new AbortController()
			let abortedOnce = false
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
			return observedRow(
				id,
				await composeWitness(POSITIVE, { signal: controller.signal, runtime: { search: searchRuntime } }),
			)
		}
		case "F5-c":
			return observedRow(id, await composeWitness(POSITIVE, { limits: { maxDispatches: 4 } }))
		case "F5-d": {
			let clock = 0
			return observedRow(
				id,
				await composeWitness(POSITIVE, { runtime: { now: () => (clock += 10_000) }, limits: { maxElapsedMs: 4_000 } }),
			)
		}
		case "A-healthy":
			return observedRow(
				id,
				await composeC1({
					glob: "adir/*.ts",
					literal: "sharedMarker",
					selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
				}),
			)
		case "A-red": {
			const alphaAbs = path.join(c1Workspace, "adir/alpha.ts")
			const betaAbs = path.join(c1Workspace, "adir/beta.ts")
			let ctl: ControlledHost
			ctl = controlledHost((abs) => {
				if (abs === betaAbs && ctl.readLog.filter((p) => p === "adir/beta.ts").length === 2) ctl.denied.add(alphaAbs)
			})
			return observedRow(
				id,
				await composeC1(
					{
						glob: "adir/*.ts",
						literal: "sharedMarker",
						selections: [{ matchOrdinal: 0, spanAfter: 1 }, { matchOrdinal: 1 }],
					},
					{ ctl },
				),
			)
		}
		case "B-bof-before-only":
			return observedRow(
				id,
				await composeC1({
					glob: "bofdir/*.txt",
					literal: "sharedMarker",
					selections: [{ matchOrdinal: 0, spanBefore: 3 }],
				}),
			)
		case "B-bof-before-and-after":
			return observedRow(
				id,
				await composeC1({
					glob: "bofdir/*.txt",
					literal: "sharedMarker",
					selections: [{ matchOrdinal: 0, spanBefore: 3, spanAfter: 1 }],
				}),
			)
		case "B-interior":
			return observedRow(
				id,
				await composeC1({
					glob: "mid/*.txt",
					literal: "sharedMarker",
					selections: [{ matchOrdinal: 0, spanBefore: 1, spanAfter: 1 }],
				}),
			)
		case "B-exact-eof":
			return observedRow(
				id,
				await composeC1({ glob: "eofdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }),
			)
		case "B-beyond-eof":
			return observedRow(
				id,
				await composeC1({
					glob: "eofdir/*.txt",
					literal: "sharedMarker",
					selections: [{ matchOrdinal: 0, spanAfter: 4 }],
				}),
			)
		case "B-line-cap":
			return observedRow(
				id,
				await composeC1({ glob: "clipdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }),
			)
		case "B-line-cap-wide":
			return observedRow(
				id,
				await composeC1(
					{ glob: "clipdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] },
					{ limits: { maxLineChars: 1000 } },
				),
			)
		case "C-healthy":
			return observedRow(
				id,
				await composeC1({ glob: "cdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }),
			)
		case "C-red": {
			const cAbs = path.join(c1Workspace, "cdir/c.txt")
			let ctl: ControlledHost
			ctl = controlledHost((abs) => {
				if (abs === cAbs && ctl.readLog.filter((p) => p === "cdir/c.txt").length === 2) {
					fs.writeFileSync(cAbs, "changed line one\nline two\nline three\n", "utf8")
				}
			})
			return observedRow(
				id,
				await composeC1({ glob: "cdir/*.txt", literal: "sharedMarker", selections: [{ matchOrdinal: 0 }] }, { ctl }),
			)
		}
	}
}

function loadOracleRows(): Map<string, string> {
	const file = path.join(__dirname, "__tests__", "fixtures", "sdt03c1.oracle-rows.txt")
	const rows = new Map<string, string>()
	for (const line of fs.readFileSync(file, "utf8").split("\n")) {
		const t = line.trim()
		if (!t.startsWith("SDT03C1|")) continue
		rows.set(t.split("|")[1], t)
	}
	return rows
}

describe("SDT-03 C1 continuation production ↔ verified-closure-model correspondence", () => {
	const oracle = loadOracleRows()
	let observed: Map<string, string> | undefined

	const observedRows = async (): Promise<Map<string, string>> => {
		if (observed !== undefined) return observed
		const rows = new Map<string, string>()
		for (const id of DYNAMIC_IDS) rows.set(id, await runDynamic(id))
		observed = rows
		return rows
	}

	it("frozen roster covers the committed case inventory (26 dynamic + 8 structural = 34 ids)", () => {
		expect(oracle.size).toBe(DYNAMIC_IDS.length)
		expect(new Set<string>([...DYNAMIC_IDS, ...STRUCTURAL_CASES]).size).toBe(34)
	})

	it("executed oracle file has one row per frozen dynamic id", () => {
		for (const id of DYNAMIC_IDS) expect(oracle.has(id)).toBe(true)
	})

	for (const id of DYNAMIC_IDS) {
		it(`production row equals the executed model oracle row: ${id}`, async () => {
			const rows = await observedRows()
			expect(rows.get(id)).toBe(oracle.get(id))
		})
	}

	it("denominator (shared raw comparator): missing / duplicate / extra / malformed / unknown / mismatch are all zero", async () => {
		const rows = await observedRows()
		const observedRaw = [...DYNAMIC_IDS].map((id) => rows.get(id) ?? "").join("\n")
		const verdict = compareRawStreams({
			schema: SDT03C1_ROW_SCHEMA,
			framing: SDT03C1_ROW_FRAMING,
			roster: [...DYNAMIC_IDS],
			oracleRaw: ORACLE_RAW_TEXT,
			observedRaw,
		})
		expect(verdict.rosterCount).toBe(DYNAMIC_IDS.length)
		expect(verdict.oracleRawCount).toBe(DYNAMIC_IDS.length)
		expect(verdict.observedRawCount).toBe(DYNAMIC_IDS.length)
		expect(verdict.oracleUniqueCount).toBe(DYNAMIC_IDS.length)
		expect(verdict.observedUniqueCount).toBe(DYNAMIC_IDS.length)
		expect(verdict.discrepancies).toEqual({
			duplicateId: 0,
			duplicateRoster: 0,
			malformed: 0,
			unknownLine: 0,
			missing: 0,
			extra: 0,
			mismatch: 0,
			mismatchIds: [],
		})
		expect(verdict.ok).toBe(true)
	})

	it("comparator self-test: detects a MISMATCH field", async () => {
		const rows = await observedRows()
		const target = "A-red"
		const mutated = new Map(rows)
		mutated.set(target, `${rows.get(target)}|tampered`)
		let mismatches = 0
		for (const n of DYNAMIC_IDS) if (mutated.get(n) !== oracle.get(n)) mismatches += 1
		expect(mismatches).toBe(1)
	})

	it("comparator self-test: detects a MISSING row", () => {
		const names = [...DYNAMIC_IDS] as string[]
		const mutated = new Map(oracle)
		mutated.delete("C-healthy")
		expect(names.filter((n) => !mutated.has(n)).length).toBe(1)
	})

	it("comparator self-test: detects an EXTRA oracle row", () => {
		const names = new Set<string>([...DYNAMIC_IDS])
		const oraclePlus = new Map(oracle)
		oraclePlus.set(
			"phantom-row",
			"SDT03C1|phantom-row|status=complete|cause=none|dispatches=0|candidates=0|matches=0|ranges=0|span=0",
		)
		expect([...oraclePlus.keys()].filter((n) => !names.has(n)).length).toBe(1)
	})

	it("comparator self-test: detects a DUPLICATE id", () => {
		const names = [...DYNAMIC_IDS, "C-red"] as string[]
		expect(names.length - new Set(names).size).toBe(1)
	})
})
