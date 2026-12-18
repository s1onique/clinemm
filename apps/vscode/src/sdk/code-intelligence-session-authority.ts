/**
 * ACT-CLINEMM-ALS-04-C2 (F08) — the REAL production session read authority for
 * the read-only `code_intelligence` tool.
 *
 * The read-only semantic route must follow the SAME incumbent read-policy
 * lifecycle as ordinary session reads: a `.clineignore` controller bound to the
 * task-authorized session `cwd`, INITIALIZED before use, and revoked when the
 * session is replaced or torn down. This module owns that lifecycle so the
 * session host can supply a narrow LATE RESOLVER (never containment or
 * Workspace Trust alone, and never an always-allow predicate) to the semantic
 * adapter.
 *
 * Fail-closed contract:
 *   - no authorized cwd          -> `unavailable`
 *   - not yet initialized        -> `unavailable`
 *   - disposed / replaced        -> `unavailable`
 *   - throwing controller / error -> `unavailable`
 *   - a path outside the bound cwd -> `unavailable` (mismatched root)
 *   - otherwise                  -> the incumbent `validateAccess` verdict
 */

import * as path from "node:path"
import { ClineIgnoreController } from "@/core/ignore/ClineIgnoreController"

export type SessionReadAuthorityVerdict = boolean | "unavailable"

/**
 * ACT-CLINEMM-ALS-04-C3 (F13) — monotonically increasing identity of a live
 * session authority instance. Each `initialize()`-qualified authority gets a
 * distinct identity so an in-flight request can detect that the authority it
 * captured was replaced (the old authority is disposed on replacement, so it
 * also answers `unavailable`; the identity is the explicit generation token).
 */
let nextAuthorityIdentity = 0

export interface SessionCodeIntelligenceReadAuthority {
	/**
	 * Late resolver supplied to the semantic adapter. Never throws; any error or
	 * lifecycle violation yields `unavailable` (the tool then fails closed).
	 */
	resolveReadAuthority(absolutePath: string): SessionReadAuthorityVerdict
	/** True only after `initialize()` succeeded and before `dispose()`. */
	isReady(): boolean
	/** ACT-CLINEMM-ALS-04-C3 (F13): live generation token (stable per instance). */
	readonly identity: number
	/**
	 * ACT-CLINEMM-ALS-04-C3 (F13): synchronous liveness of the bound authority.
	 * `false` after `dispose()`, before a successful `initialize()` or when the
	 * incumbent controller is absent. Never a permissive fallback.
	 */
	isLive(): boolean
	/** Initialize the incumbent `.clineignore` controller for the bound cwd. */
	initialize(): Promise<void>
	/** Revoke + release the controller (session replaced / host disposed). */
	dispose(): Promise<void>
}

function resolveBoundCwd(candidate: string | undefined): string | undefined {
	if (typeof candidate !== "string") return undefined
	const trimmed = candidate.trim()
	if (trimmed.length === 0) return undefined
	if (!path.isAbsolute(trimmed)) return undefined
	return trimmed
}

export function createSessionCodeIntelligenceReadAuthority(
	cwd: string | undefined,
): SessionCodeIntelligenceReadAuthority {
	const boundCwd = resolveBoundCwd(cwd)
	const identity = ++nextAuthorityIdentity
	let controller: ClineIgnoreController | undefined
	let initialized = false
	let disposed = false

	const isLive = () => initialized && !disposed && controller !== undefined

	return {
		identity,
		isLive,
		isReady: () => isLive(),
		resolveReadAuthority: (absolutePath: string): SessionReadAuthorityVerdict => {
			if (disposed || !initialized) return "unavailable"
			if (boundCwd === undefined || controller === undefined) return "unavailable"
			if (typeof absolutePath !== "string" || absolutePath.length === 0) return "unavailable"
			if (!path.isAbsolute(absolutePath)) return "unavailable"
			// Mismatched-root: the authority is bound to ONE session cwd. A path
			// outside it is not this session's to authorize.
			const relative = path.relative(boundCwd, absolutePath)
			if (relative.startsWith("..") || path.isAbsolute(relative)) return "unavailable"
			try {
				return controller.validateAccess(absolutePath)
			} catch {
				return "unavailable"
			}
		},
		initialize: async (): Promise<void> => {
			if (disposed || initialized || boundCwd === undefined) return
			const next = new ClineIgnoreController(boundCwd)
			try {
				await next.initialize()
				if (disposed) {
					await next.dispose().catch(() => undefined)
					return
				}
				controller = next
				initialized = true
			} catch {
				await next.dispose().catch(() => undefined)
				controller = undefined
				initialized = false
			}
		},
		dispose: async (): Promise<void> => {
			disposed = true
			initialized = false
			const current = controller
			controller = undefined
			if (current !== undefined) {
				await current.dispose().catch(() => undefined)
			}
		},
	}
}
