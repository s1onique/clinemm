/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1 — approval response emission helper.
 *
 * The actionable ask row published by the host carries the opaque occurrence
 * identity (`approvalRequestId`). A response emitter captures that identity
 * from the SPECIFIC ask row the user's decision belongs to, AT EMISSION TIME
 * (before any await), and stamps it into the `AskResponseRequest`.
 *
 * This helper is shared by the real webview emitters
 * (`useMessageHandlers` approve/reject/proceed and the awaiting-approval
 * rejection) and by production-seam witnesses so the emission construction is
 * the same code in both.
 */
import type { ClineMessage } from "@shared/ExtensionMessage"

/**
 * Capture the actionable approval occurrence identity from the ask row the
 * action belongs to. Returns `undefined` for a non-ask row or an absent/empty
 * identity; an empty value is never used as authorization.
 */
export function captureActionableApprovalRequestId(askMessage: ClineMessage | undefined): string | undefined {
	if (!askMessage || askMessage.type !== "ask") {
		return undefined
	}
	const raw = askMessage.approvalRequestId
	if (typeof raw !== "string") {
		return undefined
	}
	const trimmed = raw.trim()
	return trimmed.length > 0 ? trimmed : undefined
}

/**
 * Build the identity-aware AskResponseRequest fields for a decision response.
 * Returns an empty object when no identity was captured (legacy/non-approval
 * rows) so the request shape stays unchanged for those routes; the host
 * fails closed for a command YES/NO with no identity.
 */
export function approvalRequestIdFields(approvalRequestId: string | undefined): { approvalRequestId?: string } {
	return approvalRequestId ? { approvalRequestId } : {}
}
