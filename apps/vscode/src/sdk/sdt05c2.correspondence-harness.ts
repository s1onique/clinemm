/**
 * ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01
 *
 * Shared harness for the C2 correspondence gate and the isolated NEGATIVE
 * CONTROLS. NOT production code and NOT a test. It supplies the controlled
 * host double, the scoped default-reader instrumentation, the deterministic
 * kernel-egress revocation barrier, the observed-row builders (bound to the
 * real receiving dispatch / publication observers) and the executed-oracle
 * loader, plus a disposable module-mutation helper for NC-A / NC-B.
 */
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import type { AgentToolContext } from "@cline/shared"
import {
	DEFAULT_EXACT_CONTENT_SEARCH_LIMITS,
	type ExactContentSearchLimits,
	type ExactContentSearchResult,
} from "./exact-content-search"
import { createSearchWorkspaceTextTool, type RepositoryInspectionHost } from "./repository-inspection-tool"

export const C2_LITERAL = "target"
export const C2_FILE = `${C2_LITERAL}\n` // 7 bytes

export function makeTempWorkspace(): string {
	return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sdt05c2-corr-")))
}

export interface HostControl {
	live: boolean
	revision: number
	root: string
	taskId: string
	ownerId: string
	grantEpoch: number
	pathAuthority: (absolutePath: string) => boolean | "unavailable"
}

export function makeHostControl(root: string, overrides: Partial<HostControl> = {}): HostControl {
	return {
		live: true,
		revision: 1,
		root,
		taskId: "c2-corr-task",
		ownerId: "c2-corr-owner",
		grantEpoch: 1,
		pathAuthority: () => true,
		...overrides,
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

// --- native-reader instrumentation (C2-FA) --------------------------------
export interface NativeObs {
	lstatCalls: number
	openCalls: number
	readCalls: number
	closeCalls: number
	requested: number[]
	returned: number[]
	revoked: boolean
}

export interface NativeHooks {
	onLstatResolved?: (abs: string, obs: NativeObs) => void
	onDescriptorStatResolved?: (abs: string, ordinal: number, obs: NativeObs) => void
	onReadResolved?: (abs: string, ordinal: number, obs: NativeObs) => void
	shortFirstRead?: number
}

export function interceptDefaultReader(hooks: NativeHooks): { obs: NativeObs; restore: () => void } {
	const promises = fs.promises as unknown as Record<string, unknown>
	const origLstat = fs.promises.lstat
	const origOpen = fs.promises.open
	const obs: NativeObs = {
		lstatCalls: 0,
		openCalls: 0,
		readCalls: 0,
		closeCalls: 0,
		requested: [],
		returned: [],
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
		const realHandle = await (origOpen as (p: string, f?: unknown, m?: unknown) => Promise<fs.promises.FileHandle>)(
			abs,
			flags,
			mode,
		)
		let statOrdinal = 0
		let readOrdinal = 0
		const wrapped = {
			stat: async () => {
				statOrdinal += 1
				const st = await realHandle.stat()
				hooks.onDescriptorStatResolved?.(abs, statOrdinal, obs)
				return st
			},
			read: async (buffer: Buffer, offset: number, length: number, position: number) => {
				obs.readCalls += 1
				readOrdinal += 1
				let ask = length
				if (readOrdinal === 1 && hooks.shortFirstRead !== undefined) {
					ask = Math.min(length, hooks.shortFirstRead)
				}
				obs.requested.push(ask)
				const res = await realHandle.read(buffer, offset, ask, position)
				obs.returned.push(res.bytesRead)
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

/**
 * Deterministic kernel-egress barrier: schedule a microtask on the LAST
 * match-path check (a match-path check that occurs AFTER a root check that
 * followed an earlier match-path check). The queued microtask runs only after
 * the synchronous kernel egress decision completed and BEFORE the outer
 * `await` in `runSearchWorkspaceTextToolRequest` resumes. No sleep, no race.
 */
export function armKernelEgressRevocation(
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

// --- controlled tool runner -------------------------------------------------
const c2Context = (signal?: AbortSignal): AgentToolContext =>
	({ agentId: "sdt05c2-corr", iteration: 1, ...(signal === undefined ? {} : { signal }) }) as AgentToolContext

export async function runC2Tool(options: {
	input: Record<string, unknown>
	host: RepositoryInspectionHost
	limits?: Partial<ExactContentSearchLimits>
	signal?: AbortSignal
}): Promise<ExactContentSearchResult> {
	const tool = createSearchWorkspaceTextTool({
		host: options.host,
		...(options.limits === undefined ? {} : { searchLimits: { ...DEFAULT_EXACT_CONTENT_SEARCH_LIMITS, ...options.limits } }),
	})
	return (await tool.execute(
		{ operationId: "c2-correspondence", ...options.input },
		c2Context(options.signal),
	)) as ExactContentSearchResult
}

// --- observed-row builders (bound to actual receiving/publication observers) -
/** FA row: native receiving observer + terminal result status. */
export function observedFaRow(id: string, obs: NativeObs, result: ExactContentSearchResult): string {
	const stop = result.status === "cancelled" ? "cancel" : result.status === "refused" ? "authority" : "none"
	const returned = obs.returned.reduce((a, b) => a + b, 0)
	return [
		"SDT05C2_FA",
		id,
		`stop=${stop}`,
		`opens=${obs.openCalls}`,
		`reads=${obs.readCalls}`,
		`returned=${returned}`,
		`charged=${returned}`,
		`closed=${obs.closeCalls > 0 ? 1 : 0}`,
	].join("|")
}

/** FB row: actual registered-tool publication result. */
export function observedFbRow(id: string, result: ExactContentSearchResult): string {
	const first = result.matches[0]
	return [
		"SDT05C2_FB",
		id,
		`status=${result.status}`,
		`cause=${result.truncatedBy ?? "none"}`,
		`disclosed=${result.matchCount}`,
		`readBytes=${result.readByteCount}`,
		`column=${first === undefined ? 0 : first.column}`,
		`previewUnits=${first === undefined ? 0 : first.preview.length}`,
	].join("|")
}

/** Load the ACTUAL executed delta-oracle file into rows keyed by vector id. */
export function loadC2OracleRows(): Map<string, string> {
	const file = path.join(__dirname, "__tests__", "fixtures", "sdt05c2.oracle-rows.txt")
	const rows = new Map<string, string>()
	for (const line of fs.readFileSync(file, "utf8").split("\n")) {
		const trimmed = line.trim()
		if (!trimmed.startsWith("SDT05C2_")) continue
		rows.set(trimmed.split("|")[1], trimmed)
	}
	return rows
}

export function c2OracleRow(id: string): string {
	const row = loadC2OracleRows().get(id)
	if (row === undefined) throw new Error(`C2 oracle row not found: ${id}`)
	return row
}

/** The subset of a disposable module's exports exercised by negative controls. */
export interface MutableModuleExports {
	runExactContentSearch: (request: unknown, authority: unknown) => Promise<ExactContentSearchResult>
	createSearchWorkspaceTextTool: (options: { host: RepositoryInspectionHost }) => {
		execute: (input: unknown, context: AgentToolContext) => Promise<ExactContentSearchResult>
	}
}

/**
 * Disposable mutant copy of a production module with targeted textual edits,
 * imported, used, then deleted. The production source is NEVER modified.
 */
export async function withMutableModule<T>(
	sourceFile: "exact-content-search.ts" | "repository-inspection-tool.ts",
	mutationId: string,
	replacements: ReadonlyArray<readonly [string, string]>,
	use: (mod: MutableModuleExports) => Promise<T>,
): Promise<T> {
	const srcPath = path.join(__dirname, sourceFile)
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
	const tmpPath = path.join(__dirname, `__sdt05c2_nc_disposable_${mutationId}.ts`)
	fs.writeFileSync(tmpPath, mutated, "utf8")
	try {
		const mod = await import(`${tmpPath}`)
		return await use(mod)
	} finally {
		try {
			fs.rmSync(tmpPath, { force: true })
		} catch {
			/* best-effort disposal */
		}
	}
}
