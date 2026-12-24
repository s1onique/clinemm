/**
 * ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01
 *
 * W0/W3 — PRODUCTION-SEAM WITNESS for the two C2 temporal authority boundaries of
 * `search_workspace_text`.
 *
 *   C2-FA (receiving-side native read admission): the ACTUAL default
 *   `readFileBounded` must re-consume the invocation-bound guard after EVERY
 *   awaited metadata observation and immediately before every NEW native
 *   open/read dispatch. These cases drive the DEFAULT reader over a real temp
 *   file with a tightly scoped `fs.promises` interception restored in `finally`.
 *
 *   C2-FB (final publication boundary): `runSearchWorkspaceTextToolRequest` must
 *   revalidate the SAME captured binding and the C1 path perimeter AFTER the
 *   awaited kernel result and BEFORE returning the finalized model-facing
 *   result. These cases drive the REAL registered tool
 *   (`createSearchWorkspaceTextTool` -> `runSearchWorkspaceTextToolRequest` ->
 *   kernel -> single finalizer) with a controlled transport double and a
 *   deterministic microtask barrier (no sleep, no race).
 *
 * No extension host, no editor, no provider, no GUI.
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
} from "./exact-content-search"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { createSearchWorkspaceTextTool } from "./repository-inspection-tool"

const context = (overrides: Partial<AgentToolContext> = {}): AgentToolContext =>
	({ agentId: "sdt05c2", iteration: 1, ...overrides }) as AgentToolContext

let workspace: string

beforeEach(() => {
	workspace = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05c2-")))
})
afterEach(() => {
	fs.rmSync(workspace, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Host double — mirrors the incumbent host contract: an absent / non-live /
// epoch-mismatched authority answers `undefined` (fail closed). Every knob is
// mutable so a case can revoke authority at a precise awaited boundary.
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
		taskId: "c2-task",
		ownerId: "c2-owner",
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

async function runTool(options: {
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
		{ operationId: "c2-witness", ...options.input },
		context(options.signal === undefined ? {} : { signal: options.signal }),
	)) as ExactContentSearchResult
}
// ---------------------------------------------------------------------------
// Native-reader interception (C2-FA). Instrumentation only: every intercepted
// call forwards to the ACTUAL `fs.promises` implementation so the DEFAULT
// `readFileBounded` seam is exercised unchanged. Restored in `finally`.
// ---------------------------------------------------------------------------
interface NativeObs {
	lstatCalls: number
	openCalls: number
	statCalls: number
	readCalls: number
	closeCalls: number
	requested: number[]
	returned: number[]
	openAfterLoss: number
	statAfterLoss: number
	readAfterLoss: number
	bytesAfterLoss: number
	revoked: boolean
}

interface NativeHooks {
	onLstatResolved?: (abs: string, obs: NativeObs) => void
	onDescriptorStatResolved?: (abs: string, ordinal: number, obs: NativeObs) => void
	onReadResolved?: (abs: string, ordinal: number, obs: NativeObs) => void
	shortFirstRead?: number
}

function interceptDefaultReader(hooks: NativeHooks): { obs: NativeObs; restore: () => void } {
	const promises = fs.promises as unknown as Record<string, unknown>
	const origLstat = fs.promises.lstat
	const origOpen = fs.promises.open
	const obs: NativeObs = {
		lstatCalls: 0,
		openCalls: 0,
		statCalls: 0,
		readCalls: 0,
		closeCalls: 0,
		requested: [],
		returned: [],
		openAfterLoss: 0,
		statAfterLoss: 0,
		readAfterLoss: 0,
		bytesAfterLoss: 0,
		revoked: false,
	}
	promises.lstat = async (abs: string, ...rest: unknown[]) => {
		obs.lstatCalls += 1
		const st = await (origLstat as (p: string, ...r: unknown[]) => Promise<fs.Stats>)(abs, ...rest)
		hooks.onLstatResolved?.(abs, obs)
		return st
	}
	promises.open = async (abs: string, flags?: unknown, mode?: unknown) => {
		obs.openCalls += 1
		if (obs.revoked) obs.openAfterLoss += 1
		const realHandle = await (origOpen as (p: string, f?: unknown, m?: unknown) => Promise<fs.promises.FileHandle>)(
			abs,
			flags,
			mode,
		)
		let statOrdinal = 0
		let readOrdinal = 0
		const wrapped = {
			stat: async () => {
				obs.statCalls += 1
				if (obs.revoked) obs.statAfterLoss += 1
				statOrdinal += 1
				const st = await realHandle.stat()
				hooks.onDescriptorStatResolved?.(abs, statOrdinal, obs)
				return st
			},
			read: async (buffer: Buffer, offset: number, length: number, position: number) => {
				obs.readCalls += 1
				if (obs.revoked) obs.readAfterLoss += 1
				readOrdinal += 1
				let ask = length
				if (readOrdinal === 1 && hooks.shortFirstRead !== undefined) {
					ask = Math.min(length, hooks.shortFirstRead)
				}
				obs.requested.push(ask)
				const res = await realHandle.read(buffer, offset, ask, position)
				obs.returned.push(res.bytesRead)
				if (obs.revoked) obs.bytesAfterLoss += res.bytesRead
				hooks.onReadResolved?.(abs, readOrdinal, obs)
				return res
			},
			close: async () => {
				obs.closeCalls += 1
				await realHandle.close()
			},
		}
		return wrapped as unknown as fs.promises.FileHandle
	}
	return {
		obs,
		restore: () => {
			promises.lstat = origLstat
			promises.open = origOpen
		},
	}
}
// ===========================================================================
// C2-FA — receiving-side native read admission
// ===========================================================================
describe("C2-FA — receiving-side native read admission", () => {
	it("positive control: valid bound authority reads exactly the test bytes once and closes the handle", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl()
		const { obs, restore } = interceptDefaultReader({})
		try {
			const r = await runTool({ input: { literal: "target" }, host: makeHost(control) })
			expect(r.status).toBe("complete")
			expect(r.matches.map((m) => [m.path, m.line, m.column])).toEqual([["a.txt", 1, 1]])
			expect(r.matchCount).toBe(1)
			expect(obs.openCalls).toBe(1)
			expect(obs.readCalls).toBe(1)
			expect(obs.returned.reduce((a, b) => a + b, 0)).toBe(7)
			expect(obs.readAfterLoss).toBe(0)
			expect(obs.closeCalls).toBe(1)
		} finally {
			restore()
		}
	})

	it("RED A1: authority revoked during the awaited lstat admits NO open and NO content read", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl()
		const { obs, restore } = interceptDefaultReader({
			onLstatResolved: (abs, o) => {
				if (abs.endsWith("a.txt")) {
					control.live = false
					o.revoked = true
				}
			},
		})
		try {
			const r = await runTool({ input: { literal: "target" }, host: makeHost(control) })
			expect(obs.openAfterLoss).toBe(0)
			expect(obs.readAfterLoss).toBe(0)
			expect(obs.bytesAfterLoss).toBe(0)
			expect(obs.openCalls).toBe(0)
			expect(obs.closeCalls).toBe(0)
			expect(r.status).toBe("refused")
			expect(r.matches).toEqual([])
			expect(r.matchCount).toBe(0)
		} finally {
			restore()
		}
	})

	it("RED A2: authority revoked at the descriptor stat admits NO content read", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl()
		const { obs, restore } = interceptDefaultReader({
			onDescriptorStatResolved: (abs, ordinal, o) => {
				if (ordinal === 1 && abs.endsWith("a.txt")) {
					control.live = false
					o.revoked = true
				}
			},
		})
		try {
			const r = await runTool({ input: { literal: "target" }, host: makeHost(control) })
			expect(obs.readAfterLoss).toBe(0)
			expect(obs.bytesAfterLoss).toBe(0)
			expect(obs.openCalls).toBe(1)
			expect(obs.closeCalls).toBe(1)
			expect(r.status).toBe("refused")
			expect(r.matches).toEqual([])
			expect(r.matchCount).toBe(0)
		} finally {
			restore()
		}
	})

	it("RED A3: cancellation during the descriptor stat admits NO content read", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl()
		const controller = new AbortController()
		const { obs, restore } = interceptDefaultReader({
			onDescriptorStatResolved: (abs, ordinal, o) => {
				if (ordinal === 1 && abs.endsWith("a.txt")) {
					controller.abort()
					o.revoked = true
				}
			},
		})
		try {
			const r = await runTool({
				input: { literal: "target" },
				host: makeHost(control),
				signal: controller.signal,
			})
			expect(obs.readAfterLoss).toBe(0)
			expect(obs.bytesAfterLoss).toBe(0)
			expect(obs.openCalls).toBe(1)
			expect(obs.closeCalls).toBe(1)
			expect(r.status).toBe("cancelled")
			expect(r.matches).toEqual([])
			expect(r.matchCount).toBe(0)
		} finally {
			restore()
		}
	})

	it("RED A4: a short first chunk followed by authority loss charges the transferred bytes and dispatches NO next chunk", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "target\n")
		const control = makeHostControl()
		const { obs, restore } = interceptDefaultReader({
			shortFirstRead: 3,
			onReadResolved: (_abs, ordinal, o) => {
				if (ordinal === 1) {
					control.live = false
					o.revoked = true
				}
			},
		})
		try {
			const r = await runTool({ input: { literal: "target" }, host: makeHost(control) })
			expect(obs.readAfterLoss).toBe(0)
			expect(obs.bytesAfterLoss).toBe(0)
			expect(obs.readCalls).toBe(1)
			expect(obs.returned).toEqual([3])
			expect(obs.closeCalls).toBe(1)
			expect(r.status).toBe("refused")
			expect(r.matches).toEqual([])
			expect(r.matchCount).toBe(0)
		} finally {
			restore()
		}
	})
})
// ---------------------------------------------------------------------------
// Deterministic kernel-egress revocation barrier (C2-FB).
//
// The kernel's FINAL disclosure decision (`disclosurePermitted`) runs
// synchronously: `pathUsable(authorizedRoot)`, `pathUsable(startAbs)`, then one
// `pathUsable(<match path>)` per retained row. `control.pathAuthority` is
// consulted for each of those. We schedule a microtask on the LAST such check
// (a match-path check that occurs AFTER a root check following the first
// match-path check). A microtask queued inside the synchronous egress runs only
// after the egress decision completed and BEFORE the outer `await` in
// `runSearchWorkspaceTextToolRequest` resumes. No sleep, no race.
// ---------------------------------------------------------------------------
function armKernelEgressRevocation(
	control: HostControl,
	matchSuffix: string,
	onEgress: () => void,
): { scheduled: () => boolean } {
	const state = { fired: false, seenMatchCheck: false, seenRootAfterMatch: false }
	const base = control.pathAuthority
	control.pathAuthority = (abs: string) => {
		if (abs.endsWith(matchSuffix)) {
			if (state.seenRootAfterMatch && !state.fired) {
				state.fired = true
				queueMicrotask(onEgress)
			}
			state.seenMatchCheck = true
		} else if (abs === control.root && state.seenMatchCheck) {
			state.seenRootAfterMatch = true
		}
		return base(abs)
	}
	return { scheduled: () => state.fired }
}

// ===========================================================================
// C2-FB — final publication boundary
// ===========================================================================
describe("C2-FB — final publication boundary", () => {
	it("positive control: valid bound authority conserves candidate, preview and performs no extra file read", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "alpha\nbet target\ngamma\n")
		const control = makeHostControl()
		const { obs, restore } = interceptDefaultReader({})
		try {
			const r = await runTool({ input: { literal: "target" }, host: makeHost(control) })
			expect(r.status).toBe("complete")
			expect(r.matches.map((m) => [m.path, m.line, m.column, m.preview])).toEqual([["a.txt", 2, 5, "bet target"]])
			expect(r.matchCount).toBe(1)
			expect(obs.readCalls).toBe(1)
			expect(obs.closeCalls).toBe(1)
		} finally {
			restore()
		}
	})

	it("RED B1: authority revoked between the kernel decision and the outer await continuation suppresses ALL rows", async () => {
		fs.writeFileSync(path.join(workspace, "a.txt"), "alpha\nbet target\ngamma\n")
		const control = makeHostControl()
		let firedAt: () => boolean = () => false
		firedAt = armKernelEgressRevocation(control, "a.txt", () => {
			control.live = false
		}).scheduled
		const r = await runTool({ input: { literal: "target" }, host: makeHost(control) })
		expect(firedAt()).toBe(true)
		expect(control.live).toBe(false)
		expect(r.status).toBe("refused")
		expect(r.matches).toEqual([])
		expect(r.matchCount).toBe(0)
	})
})
// __END__
