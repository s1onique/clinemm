/**
 * ACT-CLINEMM-AA-05-21-MODEL-CALLABLE-REPOSITORY-INSPECTION-01
 *
 * The PRODUCTION host adapter for the two read-only repository inspection
 * tools (`list_repository_files`, `inspect_git`).
 *
 * Every authority fact is read from an INCUMBENT trusted boundary — never from
 * model input, a fixture constant or a tool name:
 *
 *   authorizedRoot          <- the task-authorized session cwd (the same root
 *                              the read-only `code_intelligence` /
 *                              `scoped_integrity_verify` tools consume)
 *   taskId / ownerId        <- the incumbent active-owner resolver
 *   grantEpoch              <- the live session read authority identity
 *   decisionEpoch           <- the epoch captured at request entry; a changed
 *                              use-time epoch is a stale decision the kernel
 *                              refuses
 *   valid                   <- the incumbent session read authority is LIVE
 *   resolvePathAuthority    <- the live `.clineignore` read boundary for the
 *                              bound cwd (fail-closed: any error/unavailable
 *                              authority yields "unavailable")
 *
 * Fail-closed: any absent/unresolved fact answers `undefined`, which the tool
 * turns into a truthful refusal. There is NO less-protected fallback route.
 * This adapter confers no new authority: it exposes only the disclosure
 * boundary the incumbent read tools already use.
 */

import * as path from "node:path"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import type { RepositoryInspectionAuthoritySnapshot, RepositoryInspectionHost } from "./repository-inspection-tool"

/** The narrow set of incumbent facts the adapter consumes. */
export interface VscodeRepositoryInspectionHostOptions {
	/** The live session read authority (incumbent `.clineignore` controller + identity). */
	authority: SessionCodeIntelligenceReadAuthority
	/** The task-authorized session cwd (absolute). */
	workspaceRoot: string | undefined
	/** Incumbent active-owner resolver: `{ sessionId, taskId }` or `undefined`. */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/** Host-established editor workspace trust; only literal `true` is trusted. */
	resolveWorkspaceTrust?: () => boolean | undefined
}

/** Build the `RepositoryInspectionHost` over the incumbent boundaries. */
export function createVscodeRepositoryInspectionHost(options: VscodeRepositoryInspectionHostOptions): RepositoryInspectionHost {
	return {
		resolveAuthorityRevision: () => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			return authority.identity
		},
		resolveAuthority: (decisionEpoch: number): RepositoryInspectionAuthoritySnapshot | undefined => {
			const authority = options.authority
			if (!authority.isLive()) return undefined
			// Revoked/replaced authority cannot authorize subsequent use.
			if (authority.identity !== decisionEpoch) return undefined
			const root = options.workspaceRoot
			if (typeof root !== "string" || root.trim().length === 0 || !path.isAbsolute(root)) return undefined
			const owner = options.resolveActiveOwner?.()
			if (owner === undefined) return undefined
			const taskId = owner.taskId
			if (typeof taskId !== "string" || taskId.trim().length === 0) return undefined
			if (typeof owner.sessionId !== "string" || owner.sessionId.trim().length === 0) return undefined
			if (options.resolveWorkspaceTrust?.() !== true) return undefined
			return {
				authorizedRoot: root,
				taskId,
				ownerId: owner.sessionId,
				grantEpoch: authority.identity,
				decisionEpoch,
				valid: true,
				// Fail-closed disclosure boundary: any controller error -> "unavailable".
				resolvePathAuthority: (absolutePath: string) => {
					try {
						return authority.resolveReadAuthority(absolutePath)
					} catch {
						return "unavailable"
					}
				},
			}
		},
	}
}
