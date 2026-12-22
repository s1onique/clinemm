/**
 * ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
 *
 * Webview -> host RPC: the OPERATOR-CONTROLLED read-only task-resource scope
 * review.
 *
 * This handler is the trusted review boundary. It forwards the operator's
 * action to the host-owned review lifecycle (`TaskResourceScopeReviewStore`
 * on the controller) and returns the operator-visible PROJECTION ONLY.
 *
 * The response carries NO permission-bearing field: an accepted review record
 * is NOT an execution grant and NOT a resource-access grant. This handler does
 * not touch the shell evaluator, the auto-approval override, any approved root
 * set, any approval publication or any containment state.
 */

import { TaskResourceScopeReviewRequest, TaskResourceScopeReviewResponse } from "@shared/proto/cline/state"
import type { TaskResourceScopeReviewProjection } from "@/sdk/task-resource-scope-review"
import type { Controller } from ".."

/** Convert the host projection into the wire response (display fields only). */
export function toTaskResourceScopeReviewResponse(
	projection: TaskResourceScopeReviewProjection,
): TaskResourceScopeReviewResponse {
	return TaskResourceScopeReviewResponse.create({
		proposalId: projection.proposalId,
		taskId: projection.taskId,
		ownerId: projection.ownerId,
		repositoryLabel: projection.repositoryLabel,
		operation: projection.operation,
		consentState: projection.consentState,
		enforceability: projection.enforceability,
		detail: projection.detail,
		// Always false: a review record never admits execution or access.
		admitsExecution: false,
		admitsResourceAccess: false,
		epoch: projection.epoch,
	})
}

export async function reviewTaskResourceScope(
	controller: Controller,
	request: TaskResourceScopeReviewRequest,
): Promise<TaskResourceScopeReviewResponse> {
	const projection = await controller.reviewTaskResourceScope({
		action: request.action ?? "",
		proposalId: request.proposalId ?? "",
		taskId: request.taskId ?? "",
		ownerId: request.ownerId ?? "",
		repositoryLabel: request.repositoryLabel ?? "",
		operation: request.operation ?? "",
		expectedEpoch: request.expectedEpoch ?? Number.NaN,
	})
	return toTaskResourceScopeReviewResponse(projection)
}
