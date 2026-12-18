import { Controller } from "@core/controller"
import { sendChatButtonClickedEvent } from "@core/controller/ui/subscribeToChatButtonClicked"
import { Logger } from "@/shared/services/Logger"
import { ClineAPI } from "./cline"

export function createClineAPI(sidebarController: Controller): ClineAPI {
	const api: ClineAPI = {
		startNewTask: async (task?: string, images?: string[]) => {
			await sidebarController.clearTask()
			await sidebarController.postStateToWebview()

			await sendChatButtonClickedEvent()
			await sidebarController.initTask(task, images)
		},

		sendMessage: async (message?: string, images?: string[]) => {
			if (sidebarController.task) {
				await sidebarController.task.handleWebviewAskResponse("messageResponse", message || "", images || [])
			} else {
				Logger.error("No active task to send message to")
			}
		},

		pressPrimaryButton: async () => {
			if (sidebarController.task) {
				// ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1: a genuinely synchronous
				// trusted invocation explicitly authorized to act on the current
				// pending captures that exact target AT INVOCATION ENTRY (before
				// any await) and carries it through the same validated consume
				// path. Nothing is stamped from the then-current slot at delayed
				// delivery.
				const approvalRequestId = sidebarController.capturePendingApprovalRequestId()
				await sidebarController.task.handleWebviewAskResponse("yesButtonClicked", "", [], undefined, approvalRequestId)
			} else {
				Logger.error("No active task to press button for")
			}
		},

		pressSecondaryButton: async () => {
			if (sidebarController.task) {
				const approvalRequestId = sidebarController.capturePendingApprovalRequestId()
				await sidebarController.task.handleWebviewAskResponse("noButtonClicked", "", [], undefined, approvalRequestId)
			} else {
				Logger.error("No active task to press button for")
			}
		},
	}

	return api
}
