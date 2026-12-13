/**
 * ACT-CLINEMM-SEMANTIC-VERIFICATION-ROUNDTRIP-ELIMINATION-01 (SVRE-01) — W5/W7.
 *
 * THE RED: the delivered instruction for a SEMANTIC decomposed parent demands a
 * MODEL-FACING two-call round trip ("request_verification ... AND then
 * attest_completion are both required") that no authority actually requires.
 *
 * WHY IT IS NOT REQUIRED — established executably, not by reading code:
 *   - `task-work-ledger.svre01.direct-semantic-settlement.test.ts` ARM-A/ARM-E
 *     drive the REAL model-facing tool and settle a semantic child AND a
 *     semantic root in ONE `attest_completion` call. The tool composes the
 *     existing `request_verification` + host settlement + attestation
 *     transitions internally (`ledger-tool.ts`, the ENGINEERING-INTENT-PROTOCOL
 *     composition), so the Elm guard `item.state == AwaitingVerification`
 *     (`Transition.elm:1713`) is satisfied by the HOST, not by the model.
 *
 * So the requirement the instruction states is a MODEL-FACING one, and it is
 * false. The correction is guidance-only: no kernel transition, no new
 * authority, no relaxed guard. `request_verification` stays advertised and
 * stays the ONLY settlement for a host-verifiable condition.
 *
 * The renderer under test is the REAL production renderer
 * (`renderActiveObjectiveInstruction`) fed a REAL committed snapshot shape.
 */

import { describe, expect, it } from "vitest"
import type { TWLSnapshotJson, TWLWorkItemJson } from "../task-work-ledger/elm-bridge"
import { renderActiveObjectiveInstruction } from "../task-work-ledger/request-instruction"

function workItem(overrides: Partial<TWLWorkItemJson> & { itemId: string }): TWLWorkItemJson {
	return {
		parentItemId: null,
		title: `work ${overrides.itemId}`,
		state: "pending",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: null,
		conditionId: `cond:${overrides.itemId}`,
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		assuranceRequirement: "host_verification",
		...overrides,
	} as TWLWorkItemJson
}

/**
 * A SEMANTIC decomposed parent whose children are already dispositioned: the
 * exact shape in which its own settlement becomes lawful and the instruction
 * is the only thing telling the model what to do.
 */
function semanticDecomposedParentSnapshot(): TWLSnapshotJson {
	return {
		schemaVersion: 3,
		sessionId: "session-svre",
		taskId: "task-svre",
		revision: 41,
		status: { kind: "initialized" },
		parent: { objective: "semantic decomposed parent settlement", completionCondition: null },
		items: [
			workItem({
				itemId: "root-container",
				title: "root container",
				state: "in_progress",
				verificationCondition: null,
				conditionId: "cond:none",
				assuranceRequirement: "semantic_attestation",
			}),
			workItem({
				itemId: "investigate",
				parentItemId: "root-container",
				title: "investigate the predicate",
				state: "attested",
				verificationCondition: null,
				conditionId: "cond:none",
				assuranceRequirement: "semantic_attestation",
			}),
		],
		activeItemId: "root-container",
		quantum: { roundsUsed: 12, roundLimit: 8 },
		suspended: false,
		lastTransitionId: null,
		terminalReason: null,
		completionPolicy: "semantic_attestation_authorized",
	} as unknown as TWLSnapshotJson
}

function render(snapshot: TWLSnapshotJson): string {
	const text = renderActiveObjectiveInstruction({ snapshot, engineeringRevision: snapshot.revision })
	expect(text).not.toBeNull()
	if (text === null) throw new Error("expected an instruction")
	return text
}

describe("SVRE-01 W5 — a semantic parent is settled by ONE model-facing operation", () => {
	it("RED/GREEN: the instruction does NOT demand a separate model-facing request_verification", () => {
		const text = render(semanticDecomposedParentSnapshot())

		// THE DEFECT (RED): the incumbent text asserts a MODEL-facing two-call
		// requirement. Nothing in the production composition requires it.
		expect(text).not.toContain("request_verification on THIS item AND then attest_completion are both required")
		expect(text).not.toContain("request_verification followed by attest_completion")

		// GREEN: the ONE lawful model-facing operation is named.
		expect(text).toMatch(/attest_completion/)
		// ...and the composition is stated, so the model is not left guessing
		// whether it skipped a mandatory step.
		expect(text).toMatch(/no separate|single|host composes/i)
	})

	it("CONSERVATION: the semantic parent statement still says request_verification ALONE cannot settle it", () => {
		const text = render(semanticDecomposedParentSnapshot())
		// A host observation establishes a machine condition, never a semantic
		// one: naming only request_verification would point at an operation that
		// cannot settle this item. That fact is PRESERVED.
		expect(text).toContain("request_verification alone does NOT settle it")
	})

	it("CONSERVATION: request_verification stays advertised as an intent", () => {
		const text = render(semanticDecomposedParentSnapshot())
		// The explicit operation is preserved: an operator or model with a
		// legitimate reason may still ask the host directly.
		expect(text).toContain("request_verification {operation}")
		expect(text).toContain("attest_completion {operation, account, evidenceRefs}")
	})

	it("CONSERVATION: a MACHINE-CHECKABLE decomposed parent is still settled by request_verification", () => {
		const snapshot = semanticDecomposedParentSnapshot()
		const items = snapshot.items.map((candidate) =>
			candidate.itemId === "root-container"
				? { ...candidate, assuranceRequirement: "host_verification", verificationCondition: "exists:evidence/final.md" }
				: candidate,
		)
		const text = render({ ...snapshot, items } as unknown as TWLSnapshotJson)
		// A host-verifiable condition can never be attested: the machine route
		// is unchanged.
		expect(text).toContain("request_verification against its own condition")
		expect(text).not.toContain("attest_completion are both required")
	})
})
