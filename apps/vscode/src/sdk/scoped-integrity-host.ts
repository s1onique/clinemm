/**
 * ACT-CLINEMM-AA-05-02-C1-INTEGRITY-CAPABILITY-PRODUCTION-CORRESPONDENCE-01
 * ACT-CLINEMM-AA-05-02-C2-PROTECTION-AUTHORITY-AND-EXECUTABLE-CLOSURE-01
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
 *   protectionInForce  <- INDEPENDENT protection evidence for THIS operation
 *                         class (see `resolveProtectionEvidence`)
 *
 * PROTECTION IS NOT EDITOR WORKSPACE TRUST (AA-05-02-C2 repair)
 * -------------------------------------------------------------
 * The reviewed subject mapped `protectionInForce` to
 * `resolveWorkspaceTrust() === true`. Editor Workspace Trust is the editor's
 * decision about executing workspace code; it is NOT an enforcement boundary
 * and NOT a protection witness for an in-host native file read. It is retained
 * here as a SEPARATE PREREQUISITE and it can never establish protection.
 *
 * Protection is accepted ONLY from an explicit, typed evidence record produced
 * by an INDEPENDENTLY QUALIFIED enforcement mechanism whose declared operation
 * class matches this operation. No boolean, platform name, backend
 * discoverability, task ALL grant or editor fact can be relabeled into that
 * evidence.
 *
 * In-host native reads are performed with `node:fs` inside the extension host
 * process. A containment boundary that only wraps SPAWNED processes (Seatbelt /
 * `sandbox-exec`, bubblewrap) does NOT enforce this operation and therefore
 * cannot discharge its protection obligation. No incumbent qualified mechanism
 * for in-host native reads exists, so production supplies NO
 * `resolveProtectionEvidence` and the capability truthfully refuses
 * (`authority_unbound`) with no less-protected fallback.
 *
 * Fail-closed: any absent/unresolved fact answers `undefined`, which the tool
 * turns into a truthful refusal. There is NO less-protected fallback route.
 */

import * as path from "node:path"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import type { ScopedIntegrityAuthoritySnapshot, ScopedIntegrityHost } from "./scoped-integrity-tool"

/**
 * The operation class the REQUIRED protection must actually enforce.
 *
 * `scoped_integrity_verify` reads files with `node:fs` inside the extension
 * host process. Only protection evidence declared for THIS class is accepted;
 * evidence for a different class (for example a spawned-process containment
 * backend) is rejected.
 */
export const SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS = "in_host_native_read" as const

export type ScopedIntegrityProtectionOperationClass = typeof SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS

/**
 * Evidence that an INDEPENDENTLY QUALIFIED protection mechanism is actually in
 * force for THIS operation. It names the enforcement boundary and the operation
 * class that boundary enforces, so a caller cannot relabel workspace trust, a
 * task ALL grant, a platform name or backend discoverability into "protection".
 */
export interface ScopedIntegrityProtectionEvidence {
	/** The independently qualified enforcement boundary that provides protection. */
	readonly boundary: string
	/** The operation class that boundary actually enforces (must match this operation). */
	readonly enforces: ScopedIntegrityProtectionOperationClass
	/** True only when that boundary is established AND currently in force. */
	readonly inForce: boolean
}

/** The narrow set of incumbent facts the adapter consumes. */
export interface VscodeScopedIntegrityHostOptions {
	/** The live session read authority (incumbent `.clineignore` controller + identity). */
	authority: SessionCodeIntelligenceReadAuthority
	/** The task-authorized session cwd (absolute). */
	workspaceRoot: string | undefined
	/** Incumbent active-owner resolver: `{ sessionId, taskId }` or `undefined`. */
	resolveActiveOwner?: () => { sessionId: string; taskId: string | undefined } | undefined
	/**
	 * Host-established editor workspace trust; only literal `true` is trusted.
	 * SEPARATE PREREQUISITE — it is required, but it is NEVER protection evidence
	 * and can never set `protectionInForce`.
	 */
	resolveWorkspaceTrust?: () => boolean | undefined
	/**
	 * Independent protection evidence for the
	 * {@link SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS} operation, resolved at
	 * USE time. Absent, throwing, wrong-class or not-in-force means the required
	 * protection is NOT established and the operation refuses. Production
	 * supplies no such source: no incumbent qualified mechanism enforces in-host
	 * native reads.
	 */
	resolveProtectionEvidence?: () => ScopedIntegrityProtectionEvidence | undefined
}

/**
 * Derive the admission contract's `protectionInForce` fact from independent
 * protection evidence. Fail-closed: anything other than a matching operation
 * class on an in-force boundary is "not in force".
 */
export function deriveProtectionInForce(evidence: ScopedIntegrityProtectionEvidence | undefined): boolean {
	if (evidence === undefined) return false
	if (evidence.enforces !== SCOPED_INTEGRITY_PROTECTION_OPERATION_CLASS) return false
	return evidence.inForce === true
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
			// SEPARATE PREREQUISITE: editor workspace trust. It never establishes protection.
			if (options.resolveWorkspaceTrust?.() !== true) return undefined
			// USE-TIME independent protection evidence. Absent/lost protection refuses.
			let evidence: ScopedIntegrityProtectionEvidence | undefined
			try {
				evidence = options.resolveProtectionEvidence?.()
			} catch {
				evidence = undefined
			}
			return {
				approvedRoots: [root],
				taskId,
				ownerId: owner.sessionId,
				grantEpoch: authority.identity,
				decisionEpoch,
				valid: true,
				protectionInForce: deriveProtectionInForce(evidence),
			}
		},
	}
}
