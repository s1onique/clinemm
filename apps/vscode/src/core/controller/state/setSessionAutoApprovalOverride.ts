import { Empty } from "@shared/proto/cline/common"
import type { SetSessionAutoApprovalOverrideRequest } from "@shared/proto/cline/state"
import { parseSessionAutoApprovalOverride } from "@/sdk/session-auto-approval"
import { Logger } from "@/shared/services/Logger"
import type { Controller } from ".."

/**
 * ACT-CLINEMM-SESSION-AUTONOMY01
 *
 * Webview -> host RPC: activate or deactivate the session-scoped
 * auto-approval override.
 *
 * The override is ephemeral (never persisted) and is bound to the
 * active SDK session id by the controller. Hard DENY / execution_plan_invalid
 * still DENY at the canonical command policy lattice.
 *
 * Unknown `override` values are rejected and logged; this prevents a
 * webview regression from silently mutating host behavior.
 */
export async function setSessionAutoApprovalOverride(
	controller: Controller,
	request: SetSessionAutoApprovalOverrideRequest,
): Promise<Empty> {
	const raw = request.override?.trim()
	// ACT-CLINEMM-ALM-01 (W1): the accepted override vocabulary has exactly one
	// owner (`parseSessionAutoApprovalOverride`), so the operator RPC and the
	// host store can never disagree about which selections exist.
	// `"all-learn"` is the explicit, task-scoped LEARNING selection on the
	// ALL authority basis; it is accepted here and bound — or refused — by
	// the store (which refuses to pre-arm it).
	const parsed = parseSessionAutoApprovalOverride(raw)
	if (parsed === undefined) {
		Logger.warn(`[setSessionAutoApprovalOverride] refusing invalid override=${JSON.stringify(raw)}; treating as "none"`)
		await controller.setSessionAutoApprovalOverride("none")
		return Empty.create()
	}
	await controller.setSessionAutoApprovalOverride(parsed)
	return Empty.create()
}
