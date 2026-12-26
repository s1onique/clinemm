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

/**
 * ACT-CLINEMM-IWAD-01-C4 (W1): THE GENUINE ELM INITIALIZATION IMAGE.
 *
 * `Transition.initialize` commits revision 1 with
 * `lastTransitionId = transitionIdFor payload.sessionId 1 "initialize"`, seeds
 * the coordinating root `in_progress` (`Transition.rootItem`) and every
 * admitted initial spec `pending` (`Transition.buildItem`). The predecessor
 * fixtures used a fictitious `pending` root with a bare `"initialize"` id,
 * which is NOT what the kernel can produce.
 */
const INITIAL_SESSION_ID = "session-iwad"

/** `Domain.transitionIdFor sessionId 1 "initialize"`. */
function initializeIdentity(sessionId: string): string {
	return `${sessionId}:1:initialize`
}

/** The coordinating root exactly as `Transition.rootItem` seeds it. */
function initialRoot(overrides: Omit<Partial<TWLWorkItemJson>, "itemId"> = {}): TWLWorkItemJson {
	return item({ itemId: "root", state: "in_progress", ...overrides })
}

/** A committed snapshot carrying an EXPLICIT revision/transition identity. */
function committedSnapshot(
	items: TWLWorkItemJson[],
	revision: number,
	opName: string,
	overrides: Partial<TWLSnapshotJson> = {},
): TWLSnapshotJson {
	const sessionId = overrides.sessionId ?? INITIAL_SESSION_ID
	return {
		schemaVersion: 1,
		sessionId,
		taskId: "task-iwad",
		revision,
		status: { kind: "initialized" },
		parent: null,
		items,
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: `${sessionId}:${revision}:${opName}`,
		terminalReason: null,
		completionPolicy: "semantic_attestation",
		...overrides,
	}
}

/** The genuine freshly-initialized, never-allocated ledger holding `items`. */
function initialSnapshot(items: TWLWorkItemJson[] = [initialRoot()], overrides: Partial<TWLSnapshotJson> = {}): TWLSnapshotJson {
	const sessionId = overrides.sessionId ?? INITIAL_SESSION_ID
	return {
		schemaVersion: 1,
		sessionId,
		taskId: "task-iwad",
		revision: 1,
		status: { kind: "initialized" },
		parent: null,
		items,
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: initializeIdentity(sessionId),
		terminalReason: null,
		completionPolicy: "semantic_attestation",
		...overrides,
	}
}

describe("IWAD-01 isGenuineInitialLedgerState — the INITIAL-ONLY lifecycle boundary", () => {
	it("A01 accepts the GENUINE Elm initialization image (root `in_progress`, ownerless, zero rounds)", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot())).toBe(true)
	})

	it("A01b accepts a fresh ledger carrying ADMITTED INITIAL SPECS (root `in_progress`, specs `pending`)", () => {
		const snapshot = initialSnapshot([
			initialRoot(),
			item({ itemId: "spec-a", parentItemId: "root" }),
			item({ itemId: "spec-b", parentItemId: "root" }),
		])
		expect(isGenuineInitialLedgerState(snapshot)).toBe(true)
	})

	it("A05 refuses while an item already owns the quantum", () => {
		const snapshot = initialSnapshot([initialRoot()], { activeItemId: "root" })
		expect(isGenuineInitialLedgerState(snapshot)).toBe(false)
	})

	it("A10 refuses a SUSPENDED ledger", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot(undefined, { suspended: true }))).toBe(false)
	})

	it("A11 refuses a terminal ledger", () => {
		const snapshot = initialSnapshot(undefined, {
			status: { kind: "terminal", disposition: "completed" },
		})
		expect(isGenuineInitialLedgerState(snapshot)).toBe(false)
	})

	it("A13 refuses a RESTORED revision-1 image — `restore_snapshot` identity, not initialization", () => {
		// `Transition.restoreSnapshot` stamps its OWN identity at the snapshot's
		// own revision and suspends the ledger. At revision 1 that is
		// `session:1:restore_snapshot` — never the initialization transition.
		const restored = committedSnapshot([initialRoot()], 1, "restore_snapshot", { suspended: true })
		expect(restored.lastTransitionId).toBe(`${INITIAL_SESSION_ID}:1:restore_snapshot`)
		expect(isGenuineInitialLedgerState(restored)).toBe(false)
	})

	it("A13b refuses a RESUMED ledger — `resume` advances above revision 1 even at zero rounds", () => {
		const resumed = committedSnapshot([initialRoot()], 2, "resume")
		expect(isGenuineInitialLedgerState(resumed)).toBe(false)
	})

	it("A13c refuses a post-SELECTION relinquished image — ownerless, zero rounds, root `in_progress`", () => {
		// select_item advanced past revision 1; the item was then yielded, so
		// `activeItemId` is null again and NOTHING was charged. A naive
		// `pending || in_progress` acceptance would wrongly admit this.
		const relinquished = committedSnapshot([initialRoot()], 3, "yield_quantum")
		expect(relinquished.activeItemId).toBeNull()
		expect(relinquished.quantum.roundsUsed).toBe(0)
		expect(isGenuineInitialLedgerState(relinquished)).toBe(false)
	})

	it("A13d refuses a revision-1 image that carries NO valid initialization identity", () => {
		const missing = initialSnapshot()
		expect(isGenuineInitialLedgerState({ ...missing, lastTransitionId: null })).toBe(false)
		expect(isGenuineInitialLedgerState({ ...missing, lastTransitionId: "initialize" })).toBe(false)
		expect(isGenuineInitialLedgerState({ ...missing, lastTransitionId: "someone-else:1:initialize" })).toBe(false)
		expect(isGenuineInitialLedgerState({ ...missing, lastTransitionId: "session-iwad:2:initialize" })).toBe(false)
	})

	it("A13e refuses a NON-ROOT `in_progress` item in an otherwise fresh image", () => {
		const snapshot = initialSnapshot([initialRoot(), item({ itemId: "spec", parentItemId: "root", state: "in_progress" })])
		expect(isGenuineInitialLedgerState(snapshot)).toBe(false)
	})

	it("A13f refuses an image whose root lineage does not match `rootItem`", () => {
		// No coordinating root at all.
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "spec" })]))).toBe(false)
		// The root claims a parent: `rootItem` always sets `parentItemId = Nothing`.
		expect(isGenuineInitialLedgerState(initialSnapshot([initialRoot({ parentItemId: "someone" })]))).toBe(false)
		// The root is still `pending`: `rootItem` always seeds `InProgress`.
		expect(isGenuineInitialLedgerState(initialSnapshot([item({ itemId: "root" })]))).toBe(false)
	})

	it("A14 refuses after a committed quantum EXPIRY", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([initialRoot({ expiryCount: 1 })]))).toBe(false)
	})

	it("A15 refuses after an explicit YIELD", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([initialRoot({ yieldCount: 1 })]))).toBe(false)
	})

	it("A15b refuses after a same-item RENEWAL", () => {
		expect(isGenuineInitialLedgerState(initialSnapshot([initialRoot({ renewalCount: 1 })]))).toBe(false)
	})

	it("A25 refuses once ANY round has been charged", () => {
		const charged = initialSnapshot([initialRoot({ chargedRoundIds: ["round#1"] })])
		expect(isGenuineInitialLedgerState(charged)).toBe(false)
		const advanced = initialSnapshot([initialRoot()], { quantum: { roundsUsed: 1, roundLimit: 8 } })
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
