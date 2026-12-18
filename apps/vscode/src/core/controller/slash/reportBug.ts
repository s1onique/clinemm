import { Empty, StringRequest } from "@shared/proto/cline/common"
import { Controller } from ".."

/**
 * Report bug slash command logic
 */
export async function reportBug(controller: Controller, _request: StringRequest): Promise<Empty> {
	// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: reportBug is the `report_bug` ask, an
	// UNRELATED NON-COMMAND route — NOT an approval of whatever tool approval
	// happens to be pending. It deliberately does NOT bind the current pending
	// approval occurrence: capturing the live pending identity here would be a
	// blind current-slot approval of an unrelated command. With no approval
	// identity the tool-approval consume boundary fails closed (a pending
	// command approval stays untouched and the response is a truthful no-op),
	// while incumbent non-command routing is preserved unchanged.
	await controller.task?.handleWebviewAskResponse("yesButtonClicked")
	return Empty.create()
}
