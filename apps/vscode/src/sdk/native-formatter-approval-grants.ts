/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1 (R1) — the bounded host-owned approval-grant store
 * that bridges the INCUMBENT per-invocation approval decision to the native
 * formatter route.
 *
 * Producer: `VscodeSessionHost` wraps the incumbent `requestToolApproval`
 * callback. When the host policy (auto-approval settings / manual operator
 * approval) approves a `format_document` request, the grant is recorded bound to
 * the RUNTIME-MINTED `toolCallId` AND the exact requested path.
 *
 * Consumer: `createVscodeNativeFormatterHost`'s `approvalBound` +
 * guarded-adapter approval consult `isApproved(toolCallId, path)`.
 *
 * Fail-closed properties:
 *   - a missing/empty call identity or path never matches;
 *   - a grant is bound to ONE exact call + path (a different call or path never
 *     matches);
 *   - a denied/empty-path decision revokes any prior grant for that call;
 *   - the store is bounded and per host/session (no process-global authority).
 * The grant store confers NO mutation authority of its own: the guarded adapter
 * still owns the revision-conditional effect and its own approval check.
 */
export const NATIVE_FORMATTER_APPROVAL_GRANT_LIMIT = 256

export class NativeFormatterApprovalGrantStore {
	private readonly grants = new Map<string, string>()

	constructor(private readonly maxGrants: number = NATIVE_FORMATTER_APPROVAL_GRANT_LIMIT) {}

	size(): number {
		return this.grants.size
	}

	/** Record an approved decision bound to the exact runtime call + path. */
	grant(toolCallId: string, path: string): void {
		if (typeof toolCallId !== "string" || toolCallId.trim().length === 0) return
		if (typeof path !== "string" || path.trim().length === 0) return
		if (!this.grants.has(toolCallId) && this.grants.size >= this.maxGrants) {
			// Fail closed at capacity: do NOT evict a live grant, simply refuse to
			// add a new one (a later call then refuses approval).
			return
		}
		this.grants.set(toolCallId, path)
	}

	/** Revoke any grant for this call (denied / malformed decision). */
	revoke(toolCallId: string): void {
		if (typeof toolCallId !== "string") return
		this.grants.delete(toolCallId)
	}

	/** Exact call + path match. Absent/empty/mismatched never authorizes. */
	isApproved(toolCallId: string, path: string): boolean {
		if (typeof toolCallId !== "string" || toolCallId.trim().length === 0) return false
		if (typeof path !== "string" || path.trim().length === 0) return false
		const granted = this.grants.get(toolCallId)
		if (granted === undefined) return false
		return granted === path
	}
}
