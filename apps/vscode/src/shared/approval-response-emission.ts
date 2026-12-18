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
import type { ClineMessage, TurnState } from "@shared/ExtensionMessage"

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2: resolve the ACTIONABLE transcript row a
 * user decision belongs to from committed state.
 *
 * The authoritative anchor is the backend-owned `turnState.anchorTs` — the same
 * selector the footer buttons (`getButtonConfigFromState` /
 * `getTurnStateMessage`) are derived from. Trailing unrelated rows (bookkeeping
 * status publications, delayed transcript events) never change the actionable
 * row while the committed turnState still points at the ask.
 *
 * A committed turnState WITHOUT an anchor cannot name an actionable approval
 * row, so it resolves to `undefined` (fail closed) rather than guessing.
 * Only the legacy state with no turnState at all keeps the incumbent tail-row
 * behavior.
 */
export function resolveActionableApprovalMessage(
	messages: ClineMessage[],
	turnState: TurnState | undefined,
): ClineMessage | undefined {
	if (turnState) {
		if (turnState.anchorTs === undefined) {
			return undefined
		}
		return messages.find((message) => message.ts === turnState.anchorTs)
	}
	return messages.at(-1)
}

/**
 * Capture the actionable approval occurrence identity from committed state
 * (transcript + authoritative turnState). Used by the real webview emitters and
 * by production-seam witnesses so both resolve the same row.
 */
export function captureActionableApprovalRequestIdFromState(
	messages: ClineMessage[],
	turnState: TurnState | undefined,
): string | undefined {
	return captureActionableApprovalRequestId(resolveActionableApprovalMessage(messages, turnState))
}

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
