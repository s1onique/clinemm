/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1 — occurrence-bound approval identity.
 *
 * One approval RESPONSE belongs to exactly one authorized approval OCCURRENCE
 * and owner incarnation. The host mints an opaque correlation identity when it
 * publishes the actionable approval and validates it against the LIVE pending
 * owner before ANY settlement.
 *
 * Identity composition (all host-owned, immutable for the occurrence):
 *   sessionId  — the task/session that owns the approval
 *   epoch      — the conversation/replica fence (bumped on task reset / rebuild)
 *   messageTs  — the ask row identity minted by the shared monotonic minter
 *   toolCallId — the tool-call occurrence the approval is for
 *
 * Non-reuse: `messageTs` is minted from the shared monotonic `MessageIdMinter`
 * (never the wall clock), so a settled occurrence can never be re-issued the
 * same (messageTs, toolCallId) pair; the epoch/session components fence task
 * resets and rebuilds. The pending record (and therefore the identity) is
 * cleared on settlement and teardown, so a previously valid identity is inert
 * once its occurrence is gone.
 */
export interface ApprovalRequestIdentityInput {
	sessionId: string
	epoch: number
	messageTs: number
	toolCallId: string
}

const IDENTITY_VERSION_PREFIX = "apv1"

export function mintApprovalRequestId(input: ApprovalRequestIdentityInput): string {
	const parts = [input.sessionId, String(input.epoch), String(input.messageTs), input.toolCallId]
	return `${IDENTITY_VERSION_PREFIX}.${parts.map((part) => encodeURIComponent(part)).join(".")}`
}

/**
 * Consume-time equality check between the authoritative live pending identity
 * and the identity supplied by the response. Absent/empty/mismatched identity
 * NEVER authorizes settlement.
 */
export function approvalRequestIdentityMatches(expected: string | undefined, supplied: string | undefined): boolean {
	if (typeof expected !== "string" || expected.length === 0) {
		return false
	}
	if (typeof supplied !== "string") {
		return false
	}
	const trimmed = supplied.trim()
	if (trimmed.length === 0) {
		return false
	}
	return trimmed === expected
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2 — an approval DECISION response is a
 * YES/NO that explicitly carries a non-empty occurrence identity. Such a
 * response was emitted for an approval occurrence and may settle ONLY that
 * matching live occurrence; when it does not match (stale/foreign/after
 * settlement) it is a consumed no-op and must never be routed into generic
 * follow-up / ask-question authority.
 *
 * Legacy identity-less YES/NO routes (resume, mistake-limit dismiss,
 * reportBug, old clients) are NOT approval decision responses and keep their
 * incumbent routing.
 */
export function isBoundApprovalDecisionResponse(
	responseType: string | undefined,
	approvalRequestId: string | undefined,
): boolean {
	if (responseType !== "yesButtonClicked" && responseType !== "noButtonClicked") {
		return false
	}
	return typeof approvalRequestId === "string" && approvalRequestId.trim().length > 0
}
