/**
 * ACT-CLINEMM-AA-05-02-C1-INTEGRITY-CAPABILITY-PRODUCTION-CORRESPONDENCE-01
 *
 * The PRODUCTION host adapter for the bounded, typed, read-only
 * `scoped_integrity_verify` operation.
 *
 * Every authority and protection fact is read from an INCUMBENT trusted
 * boundary — never from model input, never from a fixture constant, never from
 * a tool name:
 *
 *   approvedRoots      <- the task-authorized session cwd (the same root the
 *                         read-only `code_intelligence` tool consumes)
 *   taskId / ownerId   <- the incumbent active-owner resolver (sessionId +
 *                         taskId; a missing/empty task identity fails closed)
 *   grantEpoch         <- the live session read authority identity (monotonic
 *                         per instance, bumped on replacement)
 *   decisionEpoch      <- the epoch the tool captured at request entry; a
 *                         changed use-time epoch is a stale decision the kernel
 *                         refuses
 *   valid              <- the incumbent session read authority is LIVE
 *                         (initialized and not disposed/revoked)
 *   protectionInForce  <- the host-established editor workspace trust (only a
 *                         literal `true` is trusted)
 *
 * Fail-closed: any absent/unresolved fact answers `undefined`, which the tool
 * turns into a truthful refusal. There is NO less-protected fallback route.
 */

import * as path from "node:path"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import type { ScopedIntegrityAuthoritySnapshot, ScopedIntegrityHost } from "./scoped-integrity-tool"

/** The narrow set of incumbent facts the adapter consumes. */
export interface VscodeScopedIntegrityHostOptions {
	/** The live session read authority (incumbent `.clineignore` controller + identity). */
	authority: SessionCodeIntelligenceReadAuthority
	/** The task-authorized session cwd (absolute). */
	workspaceRoot: string | undefined
	/** Incumbent active-owner resolver: `{ sessionId, taskId }` or `undefined`. */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/** Host-established editor workspace trust; only literal `true` is trusted. */
	resolveWorkspaceTrust?: () => boolean | undefined
}

/**
 * Build the `ScopedIntegrityHost` over the incumbent boundaries.
 */
export function createVscodeScopedIntegrityHost(options: VscodeScopedIntegrityHostOptions): ScopedIntegrityHost {
	return {
		resolveAuthorityRevision: () => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			return authority.identity
		},
		resolveAuthority: (decisionEpoch: number): ScopedIntegrityAuthoritySnapshot | undefined => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			// Revoked/owner-invalidated authority cannot authorize subsequent use.
			if (authority.identity !== decisionEpoch) return undefined
			const root = options.workspaceRoot
			if (typeof root !== "string" || root.trim().length === 0 || !path.isAbsolute(root)) return undefined
			const owner = options.resolveActiveOwner?.()
			if (owner === undefined) return undefined
			const taskId = owner.taskId
			if (typeof taskId !== "string" || taskId.trim().length === 0) return undefined
			if (typeof owner.sessionId !== "string" || owner.sessionId.trim().length === 0) return undefined
			return {
				approvedRoots: [root],
				taskId,
				ownerId: owner.sessionId,
				grantEpoch: authority.identity,
				decisionEpoch,
				valid: true,
				protectionInForce: options.resolveWorkspaceTrust?.() === true,
			}
		},
	}
}
