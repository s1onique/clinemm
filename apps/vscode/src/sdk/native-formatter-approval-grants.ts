import type { ToolApprovalRequest, ToolApprovalResult } from "@cline/shared"
import { FORMAT_DOCUMENT_TOOL_NAME } from "./native-document-formatter"

/**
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

/**
 * The INCUMBENT approval PRODUCER wrapper (ACT-CLINEMM-SDT-02-C2-C1-C1 R1).
 *
 * Extracted verbatim from the inline closure that `VscodeSessionHost.create`
 * installs as the SDK `requestToolApproval` capability, so the REAL wrapper is
 * a production-consumed, directly exercisable function (the session host calls
 * it; the qualification witness drives the SAME function rather than re-minting
 * a grant below it).
 *
 * It adds NO auto-approval: the decision is exactly the incumbent callback's own
 * result. On an APPROVED `format_document` decision it records a grant bound to
 * the runtime `toolCallId` AND the exact requested path; any denied / malformed
 * decision revokes that call's grant. A missing raw approval yields no wrap.
 */
export function createNativeFormatterApprovalProducer(
	rawApproval: ((request: ToolApprovalRequest) => Promise<ToolApprovalResult>) | undefined,
	grants: NativeFormatterApprovalGrantStore,
): ((request: ToolApprovalRequest) => Promise<ToolApprovalResult>) | undefined {
	if (rawApproval === undefined) return undefined
	return async (request: ToolApprovalRequest): Promise<ToolApprovalResult> => {
		const result = await rawApproval(request)
		if (request.toolName === FORMAT_DOCUMENT_TOOL_NAME) {
			const input = request.input as { path?: unknown } | undefined
			const requestedPath = typeof input?.path === "string" ? input.path : undefined
			if (result.approved === true && requestedPath !== undefined) {
				grants.grant(request.toolCallId, requestedPath)
			} else {
				grants.revoke(request.toolCallId)
			}
		}
		return result
	}
}
