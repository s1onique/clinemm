/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 (W3) — the controlled
 * causal discriminator for the residual gap.
 *
 * W2 established, executably, that the KERNEL already supports the settlement
 * the incident failed to reach: a decomposed parent reaches its OWN
 * verification once its children are dispositioned, and its dependents then
 * become selectable. The kernel is therefore NOT the discriminating factor.
 *
 * This witness discriminates the REMAINING candidate: the MODEL-FACING
 * guidance surface. It renders the REAL instruction for the incident-shaped
 * decomposed parent and asks the single decisive question:
 *
 *   Does the instruction tell the model that this item is a DECOMPOSED
 *   container that is STILL OUTSTANDING, and that it must be settled with
 *   request_verification against its OWN condition once its children are done?
 *
 * A decomposed parent falls into the `else` branch of the instruction composer
 * (`request-instruction.ts`), which renders only the generic LEAF-oriented
 * focus sentence — the same sentence the undecomposed-root case was corrected
 * away from. Nothing in that branch states the parent's outstanding status or
 * names the lawful settlement operation for it.
 *
 * The instruction renderer is the REAL production renderer
 * (`renderActiveObjectiveInstruction`), fed a REAL committed snapshot shape.
 * Nothing here re-implements a transition.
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
 * The incident-shaped committed snapshot at the moment the model is told what
 * to do next: `mutation-accounting` is DECOMPOSED, owns two probe children
 * that are still open, and its own condition is an `exists:` artifact
 * condition.
 */
function decomposedParentSnapshot(): TWLSnapshotJson {
	return {
		schemaVersion: 3,
		sessionId: "session-1",
		taskId: "task-1",
		revision: 240,
		status: { kind: "initialized" },
		parent: {
			objective: "incident-shaped dependency settlement",
			completionCondition: "exists:evidence/final-report.md",
		},
		items: [
			workItem({
				itemId: "root",
				title: "root obligation",
				state: "in_progress",
				verificationCondition: "exists:evidence/final-report.md",
				conditionId: "cond:exists:evidence/final-report.md",
			}),
			workItem({
				itemId: "mutation-accounting",
				title: "mutation accounting",
				state: "decomposed",
				verificationCondition: "exists:evidence/mutation-accounting.md",
				conditionId: "cond:exists:evidence/mutation-accounting.md",
			}),
			workItem({
				itemId: "probe-new-file-existing-dir",
				parentItemId: "mutation-accounting",
				title: "probe existing dir",
				state: "pending",
			}),
			workItem({
				itemId: "probe-new-file-new-dir",
				parentItemId: "mutation-accounting",
				title: "probe new dir",
				state: "pending",
			}),
			workItem({
				itemId: "cross-subnet-isolation",
				title: "cross subnet isolation",
				state: "pending",
				dependencies: ["mutation-accounting"],
			}),
		],
		activeItemId: "mutation-accounting",
		quantum: { roundsUsed: 63, roundLimit: 8 },
		suspended: false,
		lastTransitionId: null,
		terminalReason: null,
		completionPolicy: "semantic_attestation_authorized",
	} as unknown as TWLSnapshotJson
}

describe("ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — decomposed-parent guidance discriminator", () => {
	it("the instruction for a DECOMPOSED parent states it is still outstanding and names request_verification as its settlement", () => {
		const text = renderActiveObjectiveInstruction({
			snapshot: decomposedParentSnapshot(),
			engineeringRevision: 240,
		})
		expect(text).not.toBeNull()
		if (text === null) throw new Error("expected an instruction")

		// THE CONTRACT under test: the model must be told that this item is a
		// decomposed container that is STILL OUTSTANDING, and how to settle it.
		//
		// Without this, the model has no way to know from the repeated
		// instruction that the lawful route is
		// `request_verification` on the PARENT once its children are done.
		const mentionsDecomposed = /decompos/i.test(text)
		const mentionsOutstanding = /outstanding|still .*(unsettled|open)/i.test(text)
		const namesSettlementOperation = /request_verification/.test(text)

		// `request_verification` IS advertised by the mandatory intents line for
		// every item — that part of the contract is already met.
		expect(namesSettlementOperation).toBe(true)

		// The two that are NOT met today.
		expect(
			{
				mentionsDecomposed,
				mentionsOutstanding,
				namesSettlementOperation,
			},
			"a decomposed parent must be told it is still outstanding and how to settle it",
		).toEqual({
			mentionsDecomposed: true,
			mentionsOutstanding: true,
			namesSettlementOperation: true,
		})
	})

	it("CONTROL: the same instruction does not tell an UNDECOMPOSED root to settle itself", () => {
		// The negative control: the remedy must be scoped to the decomposed
		// parent, not sprayed onto every item. This keeps the fix bounded and
		// preserves the existing undecomposed-root decomposition guidance.
		const snapshot = decomposedParentSnapshot()
		const undecomposed = {
			...snapshot,
			items: snapshot.items.filter((item) => item.parentItemId !== "mutation-accounting"),
			activeItemId: "root",
		} as unknown as TWLSnapshotJson

		const text = renderActiveObjectiveInstruction({ snapshot: undecomposed, engineeringRevision: 240 })
		expect(text).not.toBeNull()
		if (text === null) throw new Error("expected an instruction")
		// The undecomposed root keeps the DECOMPOSITION guidance instead.
		expect(text).toContain("Decomposition:")
		expect(text).not.toMatch(/still outstanding/i)
	})

	// -----------------------------------------------------------------------
	// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-02 — the
	// SEMANTIC decomposed parent.
	//
	// The host-verified parent's settlement route is `request_verification`
	// alone: the host observation that answers it disposes of the item
	// (`Verified`). The SEMANTIC parent's route is NOT that. The incumbent
	// kernel says so, and it was established EXECUTABLY against the real
	// transition kernel:
	//
	//   - `attest_completion` is the ONLY path to `Attested`, and it requires
	//     the item to be `AwaitingVerification` (Transition.elm guard 3) and
	//     its assurance class to be `AllowSemanticAttestation` (guard 2). A
	//     DIRECT `attest_completion` on the decomposed parent is REFUSED with
	//     `AttestationWithoutRequest`.
	//   - `request_verification` on the parent IS admitted once its children
	//     are dispositioned (`mayRequestVerification` → `childrenResolved`),
	//     and it moves the parent to `AwaitingVerification` — exactly the
	//     state the attestation guard requires.
	//
	// So the semantic parent's authorized settlement is `request_verification`
	// AND THEN `attest_completion`. Emitting only `request_verification` for
	// it — as the incumbent text did — directs a semantic parent EXCLUSIVELY
	// toward an operation that cannot settle it, which is precisely the
	// "obligation with no visible terminal route" failure class this ACT is
	// about.
	// -----------------------------------------------------------------------

	it("names the FULL settlement route for a SEMANTIC decomposed parent, not request_verification alone", () => {
		const snapshot = decomposedParentSnapshot()
		const semanticParent = {
			...snapshot,
			items: snapshot.items.map((item) =>
				item.itemId === "mutation-accounting" ? { ...item, assuranceRequirement: "semantic_attestation" } : item,
			),
		} as unknown as TWLSnapshotJson

		const text = renderActiveObjectiveInstruction({ snapshot: semanticParent, engineeringRevision: 240 })
		expect(text).not.toBeNull()
		if (text === null) throw new Error("expected an instruction")

		// The DECOMPOSED-PARENT framing and the outstanding status are
		// unchanged by the assurance class — a semantic parent is still a
		// container that is still outstanding.
		expect(text).toMatch(/decompos/i)
		expect(text).toMatch(/outstanding/i)

		// The DECISIVE assertion: the semantic parent's lawful settlement is
		// named IN FULL. `attest_completion` must appear — it is the only path
		// to the terminal `Attested` disposition for a semantic item, and a
		// host observation cannot establish a semantic condition.
		expect(text, "a semantic parent must be told attest_completion is required").toContain("attest_completion")

		// And the statement must not claim that `request_verification` ALONE
		// settles it. This is the exclusivity defect: instructing the model
		// exclusively toward an operation incapable of settling the item.
		//
		// The precise shape of the defect is "settled by request_verification"
		// with NOTHING after it — i.e. the operation named as the settlement
		// route and nothing more. The correct semantic text says "settled by
		// request_verification followed by attest_completion", so the defect
		// pattern must exclude that continuation.
		expect(text, "a semantic parent must not be told request_verification alone settles it").not.toMatch(
			/settle (this item )?with request_verification against its own condition/i,
		)
		expect(text, "a semantic parent must not be told request_verification alone settles it").not.toMatch(
			/settled by request_verification(?!\s+followed by attest_completion)/i,
		)

		// And the CORRECT route IS what it is told.
		//
		// SVRE-01 corrects the earlier reading of this contract. ARM-A/ARM-E of
		// `task-work-ledger.svre01.direct-semantic-settlement.test.ts` drive the
		// REAL model-facing tool and settle a semantic child AND a semantic root
		// in ONE `attest_completion` call: the tool COMPOSES the existing
		// request/consume/attest transitions, so the Elm `AwaitingVerification`
		// guard is satisfied by the HOST, not by a separate model-facing call.
		// Demanding "request_verification AND THEN attest_completion" therefore
		// named a round trip that protects no invariant. The retained contract
		// is: the host composes the request, and request_verification ALONE
		// still does not settle a semantic parent.
		expect(text).toMatch(/settle THIS item with attest_completion/i)
		expect(text).toMatch(/no separate call is required/i)
		expect(text).toMatch(/request_verification alone does NOT settle it/i)
	})

	it("keeps the HOST-VERIFIED decomposed parent's route on request_verification alone", () => {
		// The control on the other side of the branch: the host-verified
		// parent's route is UNCHANGED. Its lawful settlement really is
		// `request_verification` alone (the host observation disposes of it),
		// so the assurance-aware variant must not leak into it.
		const text = renderActiveObjectiveInstruction({
			snapshot: decomposedParentSnapshot(),
			engineeringRevision: 240,
		})
		expect(text).not.toBeNull()
		if (text === null) throw new Error("expected an instruction")

		expect(text).toMatch(/settle (this item )?with request_verification against its own condition/i)
		// The semantic route must NOT be offered for a host-verified parent.
		expect(text, "a host-verified parent must not be sent down the attestation route").not.toContain("attest_completion with")
	})

	it("keeps the SIBLING scope restriction intact for a semantic decomposed parent", () => {
		// The scope restriction is not assurance-dependent: the siblings stay
		// out of scope until THIS item is settled. The correction changed only
		// WHICH settlement operation is named.
		const snapshot = decomposedParentSnapshot()
		const semanticParent = {
			...snapshot,
			items: snapshot.items.map((item) =>
				item.itemId === "mutation-accounting" ? { ...item, assuranceRequirement: "semantic_attestation" } : item,
			),
		} as unknown as TWLSnapshotJson

		const text = renderActiveObjectiveInstruction({ snapshot: semanticParent, engineeringRevision: 240 })
		expect(text).not.toBeNull()
		if (text === null) throw new Error("expected an instruction")

		expect(text).toMatch(/Scope:/)
		expect(text).toMatch(/NOT your current assignment/i)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDP-00 (W2) — Q03/Q04/Q06
//
// The TDP-00 treatment edits ONLY the undecomposed-root opportunity and the
// scoped-child suffix. A DECOMPOSED PARENT (host-verified OR semantic) must be
// BYTE-IDENTICAL to the pre-treatment incumbent: its assurance-specific
// settlement and scope statements are conserved and it receives no outcome
// hint, no leaf-style instruction and no new decomposition advice.
// ---------------------------------------------------------------------------

const TDP00_HOST_VERIFIED_INCUMBENT = [
	"[TWL ACTIVE OBJECTIVE]",
	"Active item: mutation-accounting - mutation accounting",
	"Task goal (complete text: inspect complete:true): incident-shaped dependency settlement",
	"Done when: exists:evidence/mutation-accounting.md",
	"Decomposed parent: this item is a decomposed container that is still OUTSTANDING — its own completion condition still governs it, and its children do not satisfy it. Once its children are settled, settle THIS item with request_verification against its own condition; creating a replacement obligation does NOT discharge it.",
	"Scope: root, cross-subnet-isolation are different items and are NOT your current assignment; do not work them until this decomposed parent is settled by request_verification.",
	"Intents (ONE task_work_ledger call each; itemId = the active item; every mutation also sends expectedRevision = the token below): checkpoint {operation, checkpointId, summary}; request_verification {operation}; attest_completion {operation, account, evidenceRefs}; report_blocker {operation, blockers}; select {operation, itemId:<other>}; inspect {operation, complete:true} -> untruncated goal and condition.",
	"Mutation token: expectedRevision = 240 (the only revision to send).",
].join("\n")

const TDP00_SEMANTIC_INCUMBENT = [
	"[TWL ACTIVE OBJECTIVE]",
	"Active item: mutation-accounting",
	"Done when: exists:evidence/mutation-accounting.md",
	"Decomposed parent: this item is a decomposed container that is still OUTSTANDING — its own completion condition still governs it, and its children do not satisfy it. Its condition is SEMANTIC: once its children are settled, settle THIS item with attest_completion (the host composes the request it needs; no separate call is required); request_verification alone does NOT settle it. A replacement obligation does NOT discharge it.",
	"Scope: 2 other items are NOT your current assignment; do not work them until this decomposed parent is settled by attest_completion.",
	"Intents (ONE task_work_ledger call each; itemId = the active item; every mutation also sends expectedRevision = the token below): checkpoint {operation, checkpointId, summary}; request_verification {operation}; attest_completion {operation, account, evidenceRefs}; report_blocker {operation, blockers}; select {operation, itemId:<other>}; inspect {operation, complete:true} -> untruncated goal and condition.",
	"Mutation token: expectedRevision = 240 (the only revision to send).",
].join("\n")

function semanticDecomposedParentSnapshot(): TWLSnapshotJson {
	const snapshot = decomposedParentSnapshot()
	return {
		...snapshot,
		items: snapshot.items.map((item) =>
			item.itemId === "mutation-accounting" ? { ...item, assuranceRequirement: "semantic_attestation" } : item,
		),
	} as unknown as TWLSnapshotJson
}

describe("ACT-CLINEMM-TDP-00 — treatment conservation at the real renderer", () => {
	it("Q03: a HOST-VERIFIED decomposed parent is BYTE-IDENTICAL to the incumbent instruction", () => {
		const text = renderActiveObjectiveInstruction({
			snapshot: decomposedParentSnapshot(),
			engineeringRevision: 240,
		})
		expect(text).toBe(TDP00_HOST_VERIFIED_INCUMBENT)
		// The treatment wording is ABSENT; the lawful route is INTACT.
		expect(text).not.toContain("Prefer verifiable outcomes over phases")
		expect(text).not.toContain("Execute atomic tasks directly")
		expect(text).not.toContain("Further breakdown permitted")
		expect(text).toContain("request_verification against its own condition")
	})

	it("Q04: a SEMANTIC decomposed parent is BYTE-IDENTICAL to the incumbent instruction", () => {
		const text = renderActiveObjectiveInstruction({
			snapshot: semanticDecomposedParentSnapshot(),
			engineeringRevision: 240,
		})
		expect(text).toBe(TDP00_SEMANTIC_INCUMBENT)
		// Authorized attestation route intact; no generic host-verification-only
		// recommendation and no treatment hint.
		expect(text).toContain("settle THIS item with attest_completion")
		expect(text).toContain("request_verification alone does NOT settle it")
		expect(text).not.toContain("Prefer verifiable outcomes over phases")
		expect(text).not.toContain("Further breakdown permitted")
	})

	it("Q06: terminal, suspended, missing and dispositioned active items render no bytes (fail-closed)", () => {
		// Terminal disposition.
		const terminal = {
			...decomposedParentSnapshot(),
			status: { kind: "terminal" },
		} as unknown as TWLSnapshotJson
		expect(renderActiveObjectiveInstruction({ snapshot: terminal, engineeringRevision: 240 })).toBeNull()

		// Suspended.
		const suspended = {
			...decomposedParentSnapshot(),
			suspended: true,
		} as unknown as TWLSnapshotJson
		expect(renderActiveObjectiveInstruction({ snapshot: suspended, engineeringRevision: 240 })).toBeNull()

		// Active item identity that matches no committed item.
		const missing = {
			...decomposedParentSnapshot(),
			activeItemId: "does-not-exist",
		} as unknown as TWLSnapshotJson
		expect(renderActiveObjectiveInstruction({ snapshot: missing, engineeringRevision: 240 })).toBeNull()

		// Dispositioned active item.
		const dispositioned = {
			...decomposedParentSnapshot(),
			items: decomposedParentSnapshot().items.map((item) =>
				item.itemId === "mutation-accounting" ? { ...item, state: "verified" } : item,
			),
		} as unknown as TWLSnapshotJson
		expect(renderActiveObjectiveInstruction({ snapshot: dispositioned, engineeringRevision: 240 })).toBeNull()

		// Malformed snapshot: fail-closed, never throws.
		expect(
			renderActiveObjectiveInstruction({ snapshot: null as unknown as TWLSnapshotJson, engineeringRevision: 240 }),
		).toBeNull()
	})
})
