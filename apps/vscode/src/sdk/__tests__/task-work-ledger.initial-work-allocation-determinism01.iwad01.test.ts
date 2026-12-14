/**
 * ACT-CLINEMM-INITIAL-WORK-ALLOCATION-DETERMINISM-01 (IWAD-01).
 *
 * W2/W3/W4 — THE DETERMINISTIC INITIAL ALLOCATION DISCRIMINATORS.
 *
 * WHAT THIS WITNESS PROVES
 * ------------------------
 * The live failure class is: a fresh task's FIRST model response proposes an
 * ordinary work-plane command while the quantum is OWNERLESS, so
 * `executeToolCalls`'s pre-dispatch admission refuses it and the model must
 * negotiate `inspect -> select -> retry` before any work executes.
 *
 * The repair makes the decision DETERMINISTIC where committed state already
 * determines it. This witness holds the two load-bearing decisions to their
 * contract, varying exactly ONE committed-state condition per case:
 *
 *   `isGenuineInitialLedgerState`  — the INITIAL-ONLY lifecycle boundary;
 *   `selectUniqueInitialTarget`    — the UNAMBIGUOUS eligibility boundary.
 *
 * A wrong answer from EITHER would be an authority defect. The kernel still
 * re-checks every candidate before committing, so the only possible
 * disagreement is a REFUSAL, never an unauthorized allocation.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (pure production functions;
 * no ledger state is written).
 */

import { describe, expect, it } from "vitest"
import type { TWLSnapshotJson, TWLWorkItemJson } from "../task-work-ledger/elm-bridge"
import { isGenuineInitialLedgerState, selectUniqueInitialTarget } from "../task-work-ledger/session-host"

/** A committed item in its DEFAULT (never allocated) shape. */
function item(overrides: Partial<TWLWorkItemJson> & { itemId: string }): TWLWorkItemJson {
	return {
		itemId: overrides.itemId,
		parentItemId: overrides.parentItemId ?? null,
		title: overrides.title ?? overrides.itemId,
		state: overrides.state ?? "pending",
		dependencies: overrides.dependencies ?? [],
		blockers: overrides.blockers ?? [],
		evidenceRefs: overrides.evidenceRefs ?? [],
		checkpoint: overrides.checkpoint ?? null,
		nextAction: overrides.nextAction ?? null,
		verificationCondition: overrides.verificationCondition ?? null,
		conditionId: overrides.conditionId ?? `${overrides.itemId}-condition`,
		pendingRequestRevision: overrides.pendingRequestRevision ?? null,
		receipts: overrides.receipts ?? [],
		childItemIds: overrides.childItemIds ?? [],
		withdrawalReason: overrides.withdrawalReason ?? null,
		yieldCount: overrides.yieldCount ?? 0,
		assuranceRequirement: overrides.assuranceRequirement ?? "semantic_attestation",
		attestations: overrides.attestations ?? [],
		chargedRoundIds: overrides.chargedRoundIds ?? [],
		createdRevision: overrides.createdRevision ?? 1,
		updatedRevision: overrides.updatedRevision ?? 1,
		...(overrides.expiryCount === undefined ? {} : { expiryCount: overrides.expiryCount }),
		...(overrides.renewalCount === undefined ? {} : { renewalCount: overrides.renewalCount }),
	}
}

/** A freshly initialized, never-allocated ledger holding exactly `items`. */
function initialSnapshot(items: TWLWorkItemJson[], overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	return {
		schemaVersion: 1,
		sessionId: "session-iwad",
		taskId: "task-iwad",
		revision: 1,
		status: { kind: "initialized" },
		parent: null,
		items,
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "initialize",
		terminalReason: null,
		completionPolicy: "semantic_attestation",
		...overrides,
	}
}

describe("IWAD-01 isGenuineInitialLedgerState — the INITIAL-ONLY lifecycle boundary", () => {
	it("A01 accepts a freshly initialized, never-allocated ledger", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root" })]))).toBe(true)
	})

	it("A05 refuses while an item already owns the quantum", () => {
		const snapshot = initialSnapshot([item({ itemId: "root", state: "in_progress" })], {
			activeItemId: "root",
		})
		expect(isGenuineInitialLedgerState(snapshot)).toBe(false)
	})

	it("A10 refuses a SUSPENDED ledger", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root" })], { suspended: true }))).toBe(false)
	})

	it("A11 refuses a terminal ledger", () => {
		const snapshot = initialSnapshot([item({ itemId: "root" })], {
			status: { kind: "terminal", disposition: "completed" },
		})
		expect(isGenuineInitialLedgerState(snapshot)).toBe(false)
	})

	it("A13 refuses a RESUMED/relinquished allocation — a non-pending item is never initial", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root", state: "in_progress" })]))).toBe(false)
	})

	it("A14 refuses after a committed quantum EXPIRY", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root", expiryCount: 1 })]))).toBe(false)
	})

	it("A15 refuses after an explicit YIELD", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root", yieldCount: 1 })]))).toBe(false)
	})

	it("A15b refuses after a same-item RENEWAL", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root", renewalCount: 1 })]))).toBe(false)
	})

	it("A25 refuses once ANY round has been charged", () => {
		const charged = initialSnapshot([item({ itemId: "root", chargedRoundIds: ["round#1"] })])
		expect(isGenuineInitialLedgerState(charged)).toBe(false)
		const advanced = initialSnapshot([item({ itemId: "root" })], { quantum: { roundsUsed: 1, roundLimit: 8 } })
		expect(isGenuineInitialLedgerState(advanced)).toBe(false)
	})
})

describe("IWAD-01 selectUniqueInitialTarget — the UNAMBIGUOUS eligibility boundary", () => {
	it("A01 selects the single eligible candidate", () => {
		expect(selectUniqueInitialTarget(initialSnapshot([item({ itemId: "root" })]))).toEqual({
			kind: "unique",
			itemId: "root",
		})
	})

	it("A02 refuses to choose between MULTIPLE eligible candidates", () => {
		const decision = selectUniqueInitialTarget(initialSnapshot([item({ itemId: "root" }), item({ itemId: "second" })]))
		expect(decision).toEqual({ kind: "ambiguous", eligible: 2 })
	})

	it("A03 reports NO eligible candidate when every item is blocked", () => {
		const decision = selectUniqueInitialTarget(
			initialSnapshot([item({ itemId: "root", state: "blocked", blockers: ["external"] })]),
		)
		expect(decision).toEqual({ kind: "no_eligible_candidate" })
	})

	it("A23 does NOT select a root that is ineligible", () => {
		// The root is blocked and the other item is eligible => exactly one
		// eligible candidate, and it is deliberately NOT the root.
		const decision = selectUniqueInitialTarget(
			initialSnapshot([
				item({ itemId: "root", state: "blocked", blockers: ["blocked-on-operator"] }),
				item({ itemId: "child", parentItemId: "root" }),
			]),
		)
		expect(decision).toEqual({ kind: "unique", itemId: "child" })
	})

	it("A24 shows NO name-based preference — the unique candidate need not be root", () => {
		expect(selectUniqueInitialTarget(initialSnapshot([item({ itemId: "alpha" })]))).toEqual({
			kind: "unique",
			itemId: "alpha",
		})
	})

	it("A06/A07 refuses an item with an UNRESOLVED dependency", () => {
		// A dependency naming an item absent from the snapshot is unresolved
		// (fail-closed), so the item is not eligible.
		expect(selectUniqueInitialTarget(initialSnapshot([item({ itemId: "root", dependencies: ["missing"] })]))).toEqual({
			kind: "no_eligible_candidate",
		})
	})

	it("A06b accepts a dependency that is already DISPOSITIONED", () => {
		const decision = selectUniqueInitialTarget(
			initialSnapshot([item({ itemId: "gate", state: "verified" }), item({ itemId: "root", dependencies: ["gate"] })]),
		)
		expect(decision).toEqual({ kind: "unique", itemId: "root" })
	})

	it("A04/A09 refuses while a verification verdict is still owed", () => {
		expect(selectUniqueInitialTarget(initialSnapshot([item({ itemId: "root", pendingRequestRevision: 4 })]))).toEqual({
			kind: "no_eligible_candidate",
		})
	})
})
