/**
 * ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
 *
 * Witnesses for the operator-controlled review RPC seam
 * (`reviewTaskResourceScope`), driven through the REAL handler and the REAL
 * review store via the incumbent controller method shape
 * (`applyOperatorReviewBoundaryAction`).
 *
 * No repository is read, no command is executed, no approval is published: the
 * seam only records and projects operator consent.
 */

import { TaskResourceScopeReviewRequest } from "@shared/proto/cline/state"
import { describe, expect, it } from "vitest"
import {
	applyOperatorReviewBoundaryAction,
	READ_ONLY_REPOSITORY_INSPECTION,
	TaskResourceScopeReviewStore,
} from "@/sdk/task-resource-scope-review"
import { reviewTaskResourceScope, toTaskResourceScopeReviewResponse } from "./reviewTaskResourceScope"

const TASK = "task-7"
const OWNER = "session-7"

/** A controller double whose review method runs the REAL production dispatch. */
function makeController() {
	const store = new TaskResourceScopeReviewStore({
		resolveActiveOwner: () => ({ sessionId: OWNER, taskId: TASK }),
	})
	return {
		store,
		reviewTaskResourceScope: async (input: Parameters<typeof applyOperatorReviewBoundaryAction>[1]) =>
			applyOperatorReviewBoundaryAction(store, input),
	}
}

function request(overrides: Partial<TaskResourceScopeReviewRequest> = {}): TaskResourceScopeReviewRequest {
	return TaskResourceScopeReviewRequest.create({
		action: "propose",
		proposalId: "rp-1",
		taskId: TASK,
		ownerId: OWNER,
		repositoryLabel: "inert-sibling-a",
		operation: READ_ONLY_REPOSITORY_INSPECTION,
		expectedEpoch: 0,
		...overrides,
	})
}

describe("AA-05-09 reviewTaskResourceScope operator RPC seam", () => {
	it("propose -> unreviewed; accept -> operator-accepted but not enforceable and never admitted", async () => {
		const controller = makeController()
		const proposed = await reviewTaskResourceScope(controller as never, request())
		expect(proposed.consentState).toBe("PROPOSED_UNREVIEWED")
		expect(proposed.admitsExecution).toBe(false)
		expect(proposed.admitsResourceAccess).toBe(false)

		const accepted = await reviewTaskResourceScope(
			controller as never,
			request({ action: "accept", expectedEpoch: proposed.epoch }),
		)
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")
		expect(accepted.enforceability).toBe("NOT_CURRENTLY_ENFORCEABLE")
		expect(accepted.admitsExecution).toBe(false)
		expect(accepted.admitsResourceAccess).toBe(false)
	})

	it("decline and withdraw are reachable and the read-back reflects the terminal state", async () => {
		const controller = makeController()
		const p1 = await reviewTaskResourceScope(controller as never, request({ proposalId: "rp-decline" }))
		const declined = await reviewTaskResourceScope(
			controller as never,
			request({ action: "decline", proposalId: "rp-decline", expectedEpoch: p1.epoch }),
		)
		expect(declined.consentState).toBe("OPERATOR_DECLINED")

		const p2 = await reviewTaskResourceScope(
			controller as never,
			request({ proposalId: "rp-withdraw", repositoryLabel: "inert-sibling-b" }),
		)
		const accepted2 = await reviewTaskResourceScope(
			controller as never,
			request({ action: "accept", proposalId: "rp-withdraw", expectedEpoch: p2.epoch }),
		)
		const withdrawn = await reviewTaskResourceScope(
			controller as never,
			request({ action: "withdraw", proposalId: "rp-withdraw", expectedEpoch: accepted2.epoch }),
		)
		expect(withdrawn.consentState).toBe("OPERATOR_WITHDRAWN")

		const readBack = await reviewTaskResourceScope(
			controller as never,
			request({ action: "read", proposalId: "rp-withdraw" }),
		)
		expect(readBack.consentState).toBe("OPERATOR_WITHDRAWN")
		expect(readBack.admitsResourceAccess).toBe(false)
	})

	it("a mismatched task/owner decision is refused by the operator seam", async () => {
		const controller = makeController()
		const proposed = await reviewTaskResourceScope(controller as never, request({ proposalId: "rp-foreign" }))
		const foreign = await reviewTaskResourceScope(
			controller as never,
			request({
				action: "accept",
				proposalId: "rp-foreign",
				taskId: "task-other",
				expectedEpoch: proposed.epoch,
			}),
		)
		expect(foreign.consentState).toBe("PROPOSED_UNREVIEWED")
		expect(foreign.admitsResourceAccess).toBe(false)
	})

	it("the wire response carries only display fields and no permission-bearing field", async () => {
		const controller = makeController()
		const proposed = await reviewTaskResourceScope(controller as never, request({ proposalId: "rp-schema" }))
		const accepted = await reviewTaskResourceScope(
			controller as never,
			request({ action: "accept", proposalId: "rp-schema", expectedEpoch: proposed.epoch }),
		)
		expect(Object.keys(accepted).sort()).toEqual(
			[
				"admitsExecution",
				"admitsResourceAccess",
				"consentState",
				"detail",
				"enforceability",
				"epoch",
				"operation",
				"ownerId",
				"proposalId",
				"repositoryLabel",
				"taskId",
			].sort(),
		)
		const permissionFields = Object.keys(accepted).filter((key) => /approve|grant|authorize|permit|allow/i.test(key))
		expect(permissionFields).toEqual([])

		// The conversion helper never promotes either admission flag.
		const wire = toTaskResourceScopeReviewResponse(controller.store.inspect("rp-schema"))
		expect(wire.admitsExecution).toBe(false)
		expect(wire.admitsResourceAccess).toBe(false)
	})
})
