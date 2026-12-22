/**
 * ACT-CLINEMM-AA-05-09-OPERATOR-CONTROLLED-TASK-RESOURCE-AUTHORIZATION-01
 *
 * Focused witnesses for the host-owned operator-controlled task-resource scope
 * review lifecycle (`task-resource-scope-review.ts`).
 *
 * Every case drives the REAL store through the REAL operator decision seam,
 * with inert repository labels. No execution of any proposed operation is
 * performed anywhere in this file, and no case asserts an admitted occurrence:
 * `admitsExecution` and `admitsResourceAccess` are false in every projection.
 */
import { describe, expect, it } from "vitest"
import {
	isOperatorReviewBoundaryOrigin,
	READ_ONLY_REPOSITORY_INSPECTION,
	type TaskResourceOwnerIdentity,
	TaskResourceScopeReviewStore,
} from "./task-resource-scope-review"

const TASK = "task-1"
const OWNER = "session-1"

function makeStore(identity: TaskResourceOwnerIdentity | undefined = { sessionId: OWNER, taskId: TASK }) {
	let active: TaskResourceOwnerIdentity | undefined = identity
	const store = new TaskResourceScopeReviewStore({
		resolveActiveOwner: () => active,
	})
	return {
		store,
		setIdentity(next: TaskResourceOwnerIdentity | undefined) {
			active = next
		},
	}
}

function proposeSibling(store: TaskResourceScopeReviewStore, proposalId: string, label: string) {
	return store.propose({
		proposalId,
		taskId: TASK,
		ownerId: OWNER,
		repositoryLabel: label,
		operation: READ_ONLY_REPOSITORY_INSPECTION,
		origin: "operator_ui",
	})
}

describe("AA-05-09 task-resource scope review lifecycle", () => {
	it("P1: operator accepts a read-only sibling proposal -> operator-accepted, still not enforceable, never an admission", () => {
		const { store } = makeStore()
		const proposed = proposeSibling(store, "p1", "inert-sibling-a")
		expect(proposed.consentState).toBe("PROPOSED_UNREVIEWED")
		expect(proposed.admitsExecution).toBe(false)
		expect(proposed.admitsResourceAccess).toBe(false)

		const decided = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(decided.consentState).toBe("OPERATOR_ACCEPTED")
		// No qualified read boundary is established in production: truthful state.
		expect(decided.enforceability).toBe("NOT_CURRENTLY_ENFORCEABLE")
		expect(decided.admitsExecution).toBe(false)
		expect(decided.admitsResourceAccess).toBe(false)
		expect(decided.repositoryLabel).toBe("inert-sibling-a")
	})

	it("P2: a second distinct sibling proposal is reviewed independently", () => {
		const { store } = makeStore()
		const a = proposeSibling(store, "p1", "inert-sibling-a")
		const b = proposeSibling(store, "p2", "inert-sibling-b")
		expect(a.epoch).not.toBe(b.epoch)
		const accepted = store.decide({
			proposalId: "p2",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: b.epoch,
		})
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")
		// The other proposal stays unreviewed: no implicit carry-over.
		expect(store.inspect("p1").consentState).toBe("PROPOSED_UNREVIEWED")
	})

	it("P3: operator declines, and a fresh separate review does not inherit consent", () => {
		const { store } = makeStore()
		const first = proposeSibling(store, "p1", "inert-sibling-a")
		const declined = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "decline",
			expectedEpoch: first.epoch,
		})
		expect(declined.consentState).toBe("OPERATOR_DECLINED")

		// A fresh review has its own proposal id and starts unreviewed.
		const fresh = proposeSibling(store, "p2", "inert-sibling-a")
		expect(fresh.consentState).toBe("PROPOSED_UNREVIEWED")
		expect(fresh.admitsResourceAccess).toBe(false)
	})

	it("P4: explicit withdrawal changes the state and no later consent is inferred from the old record", () => {
		const { store } = makeStore()
		const proposed = proposeSibling(store, "p1", "inert-sibling-a")
		const accepted = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		const withdrawn = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "withdraw",
			expectedEpoch: accepted.epoch,
		})
		expect(withdrawn.consentState).toBe("OPERATOR_WITHDRAWN")
		expect(withdrawn.admitsResourceAccess).toBe(false)

		// An old decision replayed against the withdrawn record cannot resurrect it.
		const replay = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: accepted.epoch,
		})
		expect(replay.consentState).toBe("OPERATOR_WITHDRAWN")
	})

	it("P4b: task completion / owner switch invalidates a previously accepted scope", () => {
		const { store, setIdentity } = makeStore()
		const proposed = proposeSibling(store, "p1", "inert-sibling-a")
		store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(store.inspect("p1").consentState).toBe("OPERATOR_ACCEPTED")

		setIdentity({ sessionId: "session-2", taskId: "task-2" })
		store.invalidateStale()
		expect(store.inspect("p1").consentState).toBe("INVALIDATED")
		expect(store.inspect("p1").admitsResourceAccess).toBe(false)
	})

	it("N1: model-origin / command / diagnostic proposals cannot settle a review into consent", () => {
		const { store } = makeStore()
		for (const origin of [
			"model_output",
			"command_text",
			"repository_reference",
			"parsed_command_structure",
			"toolchain_diagnostic",
			"prior_successful_execution",
		] as const) {
			expect(isOperatorReviewBoundaryOrigin(origin)).toBe(false)
			const proposed = store.propose({
				proposalId: `n1-${origin}`,
				taskId: TASK,
				ownerId: OWNER,
				repositoryLabel: "inert-sibling-a",
				operation: READ_ONLY_REPOSITORY_INSPECTION,
				origin,
			})
			expect(proposed.consentState).toBe("PROPOSED_UNREVIEWED")
			expect(proposed.admitsResourceAccess).toBe(false)
			expect(proposed.admitsExecution).toBe(false)
		}
		expect(isOperatorReviewBoundaryOrigin("operator_ui")).toBe(true)
	})

	it("N2: missing / mismatched / stale operator decision cannot establish consent", () => {
		const { store } = makeStore()
		const proposed = proposeSibling(store, "p1", "inert-sibling-a")

		// Mismatched task/owner.
		const wrongOwner = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: "session-other",
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(wrongOwner.consentState).toBe("PROPOSED_UNREVIEWED")

		const wrongTask = store.decide({
			proposalId: "p1",
			taskId: "task-other",
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(wrongTask.consentState).toBe("PROPOSED_UNREVIEWED")

		// Stale epoch.
		const stale = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch - 1,
		})
		expect(stale.consentState).toBe("PROPOSED_UNREVIEWED")

		// Unknown proposal.
		const missing = store.decide({
			proposalId: "does-not-exist",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(missing.consentState).toBe("NONE")
	})

	it("N3: repeated decisions and repeated proposals add no second consent occurrence", () => {
		const { store } = makeStore()
		const proposed = proposeSibling(store, "p1", "inert-sibling-a")
		const first = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		const repeat = store.decide({
			proposalId: "p1",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(repeat.epoch).toBe(first.epoch)
		expect(repeat.consentState).toBe("OPERATOR_ACCEPTED")

		// Re-proposing the same id does not upgrade or re-consent.
		const replayed = proposeSibling(store, "p1", "inert-sibling-a")
		expect(replayed.epoch).toBe(first.epoch)
		expect(replayed.consentState).toBe("OPERATOR_ACCEPTED")
	})

	it("N4: out-of-scope operations are recorded OUT_OF_SCOPE and never consented", () => {
		const { store } = makeStore()
		const proposed = store.propose({
			proposalId: "n4-write",
			taskId: TASK,
			ownerId: OWNER,
			repositoryLabel: "inert-sibling-a",
			operation: "write",
			origin: "operator_ui",
		})
		expect(proposed.consentState).toBe("OUT_OF_SCOPE")
		expect(proposed.admitsResourceAccess).toBe(false)
		expect(proposed.admitsExecution).toBe(false)

		const attempted = store.decide({
			proposalId: "n4-write",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(attempted.consentState).toBe("OUT_OF_SCOPE")
	})

	it("N5: accepted but unenforceable scope keeps the truthful limitation and stays refused", () => {
		const { store } = makeStore()
		const proposed = proposeSibling(store, "n5", "inert-sibling-a")
		const accepted = store.decide({
			proposalId: "n5",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
		expect(accepted.consentState).toBe("OPERATOR_ACCEPTED")
		expect(accepted.enforceability).toBe("NOT_CURRENTLY_ENFORCEABLE")
		expect(accepted.detail).toMatch(/NOT currently enforceable/)
		expect(accepted.admitsResourceAccess).toBe(false)
	})

	it("N9: the projection schema discloses only the defined minimal fields", () => {
		const { store } = makeStore()
		const proposed = proposeSibling(store, "n9", "inert-sibling-a")
		const accepted = store.decide({
			proposalId: "n9",
			taskId: TASK,
			ownerId: OWNER,
			kind: "accept",
			expectedEpoch: proposed.epoch,
		})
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
	})
})
