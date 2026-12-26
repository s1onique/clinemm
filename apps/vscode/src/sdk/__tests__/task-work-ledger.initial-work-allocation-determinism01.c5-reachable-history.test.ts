/**
 * ACT-CLINEMM-IWAD-01-C5 — REAL REACHABLE-HISTORY QUALIFICATION DRIVER.
 *
 * WHAT THIS WITNESS PROVES
 * ------------------------
 * The C4 repair replaced the restrictive predecessor `isGenuineInitialLedgerState`
 * with a predicate keyed on the EXACT committed initialization identity
 * (`sessionId:1:initialize`), revision 1 and the kernel's root lineage. The C4
 * fixtures that exercised it were SYNTHETIC snapshots.
 *
 * This file drives the REAL production composition —
 *
 *   TaskWorkLedgerCoordinator.open(...)        <-- real commit engine
 *     -> compiled Elm kernel                   <-- sole transition authority
 *        -> SidecarTWLSnapshotStore            <-- real durable sidecar
 *   isGenuineInitialLedgerState(model)         <-- the C4 host classifier
 *   selectUniqueInitialTarget(model)           <-- the C4 candidate selector
 *
 * — to generate GENUINE, Elm-reachable committed states and read back BOTH the
 * predicate and the selector outcome for each. Nothing is re-implemented and no
 * production code is modified: every state below is produced by a real kernel
 * transition and persisted through the real sidecar.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (real kernel transitions over a
 * real durable sidecar; the model transport is not involved).
 *
 * The observed rows are collected and, when `IWAD_C5_HISTORY_OUT` is set, written
 * as JSON so W2 correspondence can reuse the exact observed inputs/outputs.
 */

import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import {
	initialLedgerTransitionId,
	isGenuineInitialLedgerState,
	selectUniqueInitialTarget,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = resolveTaskWorkLedgerKernelPath()
const OBJECTIVE = "IWAD-01-C5: real reachable-history qualification of the initial-state predicate."

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "iwad01c5-history-"))
})

afterEach(() => {
	if (sessionsDir.length > 0) rmSync(sessionsDir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// Compact projection of the committed facts the classifier + selector consult.
// ---------------------------------------------------------------------------

interface ItemProjection {
	readonly itemId: string
	readonly parentItemId: string | null
	readonly state: string
	readonly charged: number
	readonly yieldCount: number
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly pendingRequestRevision: number | null
	readonly dependencies: readonly string[]
	readonly blockers: readonly string[]
	readonly createdRevision: number
	readonly updatedRevision: number
}

interface SnapshotProjection {
	readonly sessionId: string
	readonly taskId: string
	readonly revision: number
	readonly statusKind: string
	readonly suspended: boolean
	readonly activeItemId: string | null
	readonly roundsUsed: number
	readonly roundLimit: number
	readonly lastTransitionId: string | null
	readonly terminalReason: string | null
	readonly completionPolicy: string
	readonly items: readonly ItemProjection[]
}

function projectItem(item: TWLSnapshotJson["items"][number]): ItemProjection {
	const raw = item as unknown as Record<string, unknown>
	return {
		itemId: item.itemId,
		parentItemId: item.parentItemId ?? null,
		state: item.state,
		charged: item.chargedRoundIds.length,
		yieldCount: item.yieldCount,
		expiryCount: typeof raw.expiryCount === "number" ? raw.expiryCount : null,
		renewalCount: typeof raw.renewalCount === "number" ? raw.renewalCount : null,
		pendingRequestRevision: item.pendingRequestRevision ?? null,
		dependencies: [...item.dependencies],
		blockers: [...item.blockers],
		createdRevision: item.createdRevision,
		updatedRevision: item.updatedRevision,
	}
}

function project(model: TWLSnapshotJson): SnapshotProjection {
	return {
		sessionId: model.sessionId,
		taskId: model.taskId,
		revision: model.revision,
		statusKind: model.status.kind,
		suspended: model.suspended,
		activeItemId: model.activeItemId,
		roundsUsed: model.quantum.roundsUsed,
		roundLimit: model.quantum.roundLimit,
		lastTransitionId: model.lastTransitionId ?? null,
		terminalReason: model.terminalReason ?? null,
		completionPolicy: model.completionPolicy,
		items: model.items.map(projectItem),
	}
}

interface ObservationRow {
	readonly rowId: string
	readonly label: string
	readonly transition: string
	readonly outcomeKind: string
	readonly violation: string | null
	readonly snapshot: SnapshotProjection
	readonly classifierGenuineInitial: boolean
	readonly selectorDecision: ReturnType<typeof selectUniqueInitialTarget>
}

const observations: ObservationRow[] = []

function observe(
	rowId: string,
	label: string,
	transition: string,
	outcomeKind: string,
	model: TWLSnapshotJson,
	violation: string | null = null,
): ObservationRow {
	const row: ObservationRow = {
		rowId,
		label,
		transition,
		outcomeKind,
		violation,
		snapshot: project(model),
		classifierGenuineInitial: isGenuineInitialLedgerState(model),
		selectorDecision: selectUniqueInitialTarget(model),
	}
	observations.push(row)
	return row
}

// ---------------------------------------------------------------------------
// Real-kernel helpers (reuse the production open path; no re-implementation).
// ---------------------------------------------------------------------------

function openLedger(overrides: Partial<Parameters<typeof TaskWorkLedgerCoordinator.open>[0]> = {}) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-iwad-c5",
		taskId: "task-iwad-c5",
		objective: OBJECTIVE,
		completionCondition: null,
		roundLimit: 8,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		...overrides,
	})
}

function outcomeKind(outcome: { kind: string }): string {
	return outcome.kind
}

function violationOf(outcome: { kind: string; violation?: string }): string | null {
	return outcome.kind === "refused" ? (outcome.violation ?? "") : null
}

function writeObservationsIfRequested(): void {
	const out = process.env.IWAD_C5_HISTORY_OUT
	if (!out) return
	mkdirSync(dirname(out), { recursive: true })
	appendFileSync(out, `${JSON.stringify({ kernelPath: KERNEL_PATH, rows: observations }, null, 2)}\n`, "utf8")
}

// ---------------------------------------------------------------------------
// R1 — ordinary fresh initialize.
// ---------------------------------------------------------------------------

describe("IWAD-01-C5 W1 — real reachable Elm histories", () => {
	it("R1 ordinary fresh initialize is genuine, ownerless, exact session:1:initialize identity", async () => {
		const ledger = await openLedger()
		try {
			const model = ledger.model()
			const row = observe("R1", "ordinary fresh initialize", "initialize", "initialized", model)
			expect(row.snapshot.revision).toBe(1)
			expect(row.snapshot.statusKind).toBe("initialized")
			expect(row.snapshot.lastTransitionId).toBe(initialLedgerTransitionId("session-iwad-c5"))
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.suspended).toBe(false)
			expect(row.snapshot.roundsUsed).toBe(0)
			// The genuine Elm initialization image is accepted by the C4 classifier.
			expect(row.classifierGenuineInitial).toBe(true)
			// The unique eligible candidate is the kernel's own root, by shape not preference.
			expect(row.selectorDecision).toEqual({ kind: "unique", itemId: "root" })
			const root = row.snapshot.items.find((entry) => entry.itemId === "root")
			expect(root?.state).toBe("in_progress")
			expect(root?.parentItemId).toBeNull()
		} finally {
			ledger.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R2 — fresh initialize with admitted initial specs.
	// -----------------------------------------------------------------------

	it("R2 fresh initialized with admitted specs: root InProgress, specs Pending, AMBIGUOUS", async () => {
		const ledger = await openLedger({
			items: [
				{ itemId: "spec-a", parentItemId: "root", title: "spec a" },
				{ itemId: "spec-b", parentItemId: "root", title: "spec b" },
			],
		})
		try {
			const row = observe("R2", "fresh init with admitted specs", "initialize", "initialized", ledger.model())
			expect(row.classifierGenuineInitial).toBe(true)
			const root = row.snapshot.items.find((entry) => entry.itemId === "root")
			const specA = row.snapshot.items.find((entry) => entry.itemId === "spec-a")
			const specB = row.snapshot.items.find((entry) => entry.itemId === "spec-b")
			expect(root?.state).toBe("in_progress")
			expect(specA?.state).toBe("pending")
			expect(specB?.state).toBe("pending")
			// Three continuable candidates (root + both specs): the selector must
			// NOT pick root or any by name/order — it reports AMBIGUITY.
			expect(row.selectorDecision).toEqual({ kind: "ambiguous", eligible: 3 })
		} finally {
			ledger.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R3 — an actual committed selection binds the owner and advances revision.
	// -----------------------------------------------------------------------

	it("R3 real selectItem binds the owner and advances the revision", async () => {
		const ledger = await openLedger()
		try {
			const outcome = await ledger.selectItem("root")
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R3", "committed selection of root", "select_item", outcomeKind(outcome), ledger.model())
			expect(row.snapshot.revision).toBe(2)
			expect(row.snapshot.activeItemId).toBe("root")
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:2:select_item")
			// Post-selection: no longer an initialization opportunity.
			expect(row.classifierGenuineInitial).toBe(false)
			// root is now InProgress (continuable) — the incumbent selector still
			// sees it, but the lifecycle gate above refuses the initial boundary.
			expect(row.selectorDecision).toEqual({ kind: "unique", itemId: "root" })
		} finally {
			ledger.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R4 — genuine RESTORE of the revision-1 initialized snapshot.
	// -----------------------------------------------------------------------

	it("R4 restore at revision 1: ownerless, suspended, `session:1:restore_snapshot`, classifier refuses", async () => {
		const first = await openLedger()
		expect(first.model().revision).toBe(1)
		first.dispose()
		// A NEW legitimate coordinator over the same durable sidecar restores it.
		const restored = await openLedger()
		try {
			const row = observe(
				"R4",
				"genuine restore of the revision-1 snapshot",
				"restore_snapshot",
				"restored",
				restored.model(),
			)
			// The revision is still 1, yet this is NOT an initialization image:
			// the transition identity is the restore, at the same revision.
			expect(row.snapshot.revision).toBe(1)
			expect(row.snapshot.suspended).toBe(true)
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:1:restore_snapshot")
			expect(row.classifierGenuineInitial).toBe(false)
			// Ownerless + in_progress root is still the single eligible candidate.
			expect(row.selectorDecision).toEqual({ kind: "unique", itemId: "root" })
		} finally {
			restored.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R5 — actual RESUME on the restored snapshot (consumes revision).
	// -----------------------------------------------------------------------

	it("R5 resume on a restored snapshot advances the revision, clears suspension, classifier refuses", async () => {
		const first = await openLedger()
		first.dispose()
		const restored = await openLedger()
		try {
			const outcome = await restored.resume()
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R5", "resume after restore", "resume", outcomeKind(outcome), restored.model())
			expect(row.snapshot.revision).toBe(2)
			expect(row.snapshot.suspended).toBe(false)
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:2:resume")
			// Zero-charge history, yet NOT the initialization boundary.
			expect(row.snapshot.roundsUsed).toBe(0)
			expect(row.classifierGenuineInitial).toBe(false)
			expect(row.selectorDecision).toEqual({ kind: "unique", itemId: "root" })
		} finally {
			restored.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R6 — select then legal release (yield): ownerless root InProgress,
	//      zero charged rounds. Also charged, expiry and renewal histories.
	// -----------------------------------------------------------------------

	it("R6a select then yield: ownerless root InProgress with ZERO charged rounds, classifier refuses", async () => {
		const ledger = await openLedger()
		try {
			await ledger.selectItem("root")
			const outcome = await ledger.yieldQuantum("root", "yield")
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R6a", "select then yield (zero charge)", "quantum_yield", outcomeKind(outcome), ledger.model())
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.roundsUsed).toBe(0)
			expect(row.snapshot.revision).toBe(3)
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:3:quantum_yield")
			const root = row.snapshot.items.find((entry) => entry.itemId === "root")
			expect(root?.state).toBe("in_progress")
			expect(root?.charged).toBe(0)
			expect(root?.yieldCount).toBe(1)
			// Ownerless, in_progress root, zero charged rounds — yet NOT initial.
			expect(row.classifierGenuineInitial).toBe(false)
			expect(row.selectorDecision).toEqual({ kind: "unique", itemId: "root" })
		} finally {
			ledger.dispose()
		}
	})

	it("R6b select then charge a round: roundsUsed>0, classifier refuses", async () => {
		const ledger = await openLedger()
		try {
			await ledger.selectItem("root")
			const outcome = await ledger.recordRound("root", "round#1")
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R6b", "select then record one round", "record_round", outcomeKind(outcome), ledger.model())
			expect(row.snapshot.activeItemId).toBe("root")
			expect(row.snapshot.roundsUsed).toBe(1)
			const root = row.snapshot.items.find((entry) => entry.itemId === "root")
			expect(root?.charged).toBe(1)
			expect(row.classifierGenuineInitial).toBe(false)
		} finally {
			ledger.dispose()
		}
	})

	it("R6c expiry then renewal: expiryCount=1 ownerless, then renewalCount=1 on re-select", async () => {
		// roundLimit 1 so a single charged round exhausts the quantum.
		const ledger = await openLedger({ roundLimit: 1 })
		try {
			await ledger.selectItem("root")
			const expired = await ledger.recordRound("root", "round#1")
			expect(outcomeKind(expired)).toBe("committed")
			const expiredRow = observe(
				"R6c-expiry",
				"record round exhausts the quantum",
				"record_round",
				outcomeKind(expired),
				ledger.model(),
			)
			expect(expiredRow.snapshot.activeItemId).toBeNull()
			const rootExpired = expiredRow.snapshot.items.find((entry) => entry.itemId === "root")
			expect(rootExpired?.expiryCount).toBe(1)
			expect(expiredRow.classifierGenuineInitial).toBe(false)

			const renewed = await ledger.selectItem("root")
			expect(outcomeKind(renewed)).toBe("committed")
			const renewedRow = observe(
				"R6c-renewal",
				"re-select after expiry (same-item renewal)",
				"select_item",
				outcomeKind(renewed),
				ledger.model(),
			)
			expect(renewedRow.snapshot.activeItemId).toBe("root")
			const rootRenewed = renewedRow.snapshot.items.find((entry) => entry.itemId === "root")
			expect(rootRenewed?.renewalCount).toBe(1)
			expect(renewedRow.classifierGenuineInitial).toBe(false)
		} finally {
			ledger.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R7 — real suspension and terminal transition histories.
	// -----------------------------------------------------------------------

	it("R7a suspend: suspended=true, classifier refuses", async () => {
		const ledger = await openLedger()
		try {
			const outcome = await ledger.suspend()
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R7a", "suspend", "suspend", outcomeKind(outcome), ledger.model())
			expect(row.snapshot.suspended).toBe(true)
			expect(row.snapshot.revision).toBe(2)
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:2:suspend")
			expect(row.classifierGenuineInitial).toBe(false)
		} finally {
			ledger.dispose()
		}
	})

	it("R7b cancel to terminal: status terminal, classifier refuses", async () => {
		const ledger = await openLedger()
		try {
			const outcome = await ledger.cancel("operator cancelled")
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R7b", "cancel to terminal", "cancel", outcomeKind(outcome), ledger.model())
			expect(row.snapshot.statusKind).toBe("terminal")
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.terminalReason).toBe("operator cancelled")
			expect(row.snapshot.revision).toBe(2)
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:2:cancel")
			expect(row.classifierGenuineInitial).toBe(false)
		} finally {
			ledger.dispose()
		}
	})

	// -----------------------------------------------------------------------
	// R8 — fresh eligibility/ambiguity and legitimate refusal (dependency).
	// -----------------------------------------------------------------------

	it("R8a fresh init with an unresolved dependency: eligible=2 (dependency excludes spec-a), still AMBIGUOUS", async () => {
		const ledger = await openLedger({
			items: [
				{ itemId: "spec-a", parentItemId: "root", title: "spec a", dependencies: ["spec-b"] },
				{ itemId: "spec-b", parentItemId: "root", title: "spec b" },
			],
		})
		try {
			const row = observe("R8a", "fresh init with a dependency", "initialize", "initialized", ledger.model())
			expect(row.classifierGenuineInitial).toBe(true)
			// root(in_progress) + spec-b(pending) eligible; spec-a excluded
			// because its dependency spec-b is not yet dispositioned.
			expect(row.selectorDecision).toEqual({ kind: "ambiguous", eligible: 2 })
		} finally {
			ledger.dispose()
		}
	})

	it("R8b legitimate REFUSAL: selecting an unresolved-dependency item commits nothing", async () => {
		const ledger = await openLedger({
			items: [
				{ itemId: "spec-a", parentItemId: "root", title: "spec a", dependencies: ["spec-b"] },
				{ itemId: "spec-b", parentItemId: "root", title: "spec b" },
			],
		})
		try {
			const outcome = await ledger.selectItem("spec-a")
			expect(outcomeKind(outcome)).toBe("refused")
			const row = observe(
				"R8b",
				"select refused (unresolved dependency)",
				"select_item",
				outcomeKind(outcome),
				ledger.model(),
				violationOf(outcome),
			)
			// Nothing committed: still the genuine, ownerless, revision-1 image.
			expect(row.snapshot.revision).toBe(1)
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.classifierGenuineInitial).toBe(true)
		} finally {
			ledger.dispose()
		}
	})

	it("R8c select then block: root Blocked, no eligible candidate, classifier refuses", async () => {
		const ledger = await openLedger()
		try {
			await ledger.selectItem("root")
			const outcome = await ledger.yieldQuantum("root", "block", "external-dep")
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe("R8c", "select then yield_quantum block", "quantum_yield", outcomeKind(outcome), ledger.model())
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.revision).toBe(3)
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:3:quantum_yield")
			const root = row.snapshot.items.find((entry) => entry.itemId === "root")
			expect(root?.state).toBe("blocked")
			expect(root?.blockers).toContain("external-dep")
			expect(row.classifierGenuineInitial).toBe(false)
			expect(row.selectorDecision).toEqual({ kind: "no_eligible_candidate" })
		} finally {
			ledger.dispose()
		}
	})

	it("R8d select then request verification: root AwaitingVerification, no eligible candidate, classifier refuses", async () => {
		const ledger = await openLedger()
		try {
			await ledger.selectItem("root")
			const outcome = await ledger.requestVerification("root")
			expect(outcomeKind(outcome)).toBe("committed")
			const row = observe(
				"R8d",
				"select then request verification",
				"request_verification",
				outcomeKind(outcome),
				ledger.model(),
			)
			expect(row.snapshot.activeItemId).toBeNull()
			expect(row.snapshot.revision).toBe(3)
			expect(row.snapshot.lastTransitionId).toBe("session-iwad-c5:3:request_verification")
			const root = row.snapshot.items.find((entry) => entry.itemId === "root")
			expect(root?.state).toBe("awaiting_verification")
			expect(root?.pendingRequestRevision).not.toBeNull()
			expect(row.classifierGenuineInitial).toBe(false)
			expect(row.selectorDecision).toEqual({ kind: "no_eligible_candidate" })
		} finally {
			ledger.dispose()
		}
	})
})

// ---------------------------------------------------------------------------
// SYNTHETIC adversarial controls — NOT Elm-reachable states.
//
// These are direct malformed / foreign / missing-identity inputs to the C4
// classifier. They exercise the comparator's handling of the identity surface
// that the real kernel can never produce, and are labelled SYNTHETIC so they
// are never confused with the reachable rows above.
// ---------------------------------------------------------------------------

describe("IWAD-01-C5 W1 — SYNTHETIC adversarial identity controls (not Elm-reachable)", () => {
	/** A synthetic snapshot built from a REAL fresh initialize, then tampered. */
	async function realFresh(): Promise<TWLSnapshotJson> {
		const ledger = await openLedger()
		const model = ledger.model()
		ledger.dispose()
		return model
	}

	it("SYN-foreign: a transition identity from ANOTHER session is refused", async () => {
		const base = await realFresh()
		const tampered: TWLSnapshotJson = { ...base, lastTransitionId: "other-session:1:initialize" }
		expect(isGenuineInitialLedgerState(tampered)).toBe(false)
	})

	it("SYN-missing: null / bare / wrong-revision / suffix identity is refused", async () => {
		const base = await realFresh()
		const variants = [
			null,
			"initialize",
			"session-iwad-c5:2:initialize",
			"session-iwad-c5:1:initialize:extra",
			"session-iwad-c5:1:restore_snapshot",
			"",
		]
		for (const id of variants) {
			expect(isGenuineInitialLedgerState({ ...base, lastTransitionId: id as string | null })).toBe(false)
		}
	})

	it("SYN-nonroot-inprogress: a non-root in_progress item is refused", async () => {
		const base = await realFresh()
		const root = base.items.find((entry) => entry.itemId === "root")
		if (!root) throw new Error("expected the kernel root")
		const tampered: TWLSnapshotJson = {
			...base,
			items: [...base.items, { ...root, itemId: "spec-x", parentItemId: "root", state: "in_progress" }],
		}
		expect(isGenuineInitialLedgerState(tampered)).toBe(false)
	})

	it("SYN-duplicate-root: two root identities are refused", async () => {
		const base = await realFresh()
		const root = base.items.find((entry) => entry.itemId === "root")
		if (!root) throw new Error("expected the kernel root")
		const tampered: TWLSnapshotJson = { ...base, items: [...base.items, { ...root }] }
		expect(isGenuineInitialLedgerState(tampered)).toBe(false)
	})

	it("SYN-rev-only: revision 1 with a valid initialization identity but a foreign session is refused", async () => {
		const base = await realFresh()
		// Identity carries the FK to the sessionId; mutating the session breaks it.
		const tampered: TWLSnapshotJson = { ...base, sessionId: "attacker-session" }
		expect(isGenuineInitialLedgerState(tampered)).toBe(false)
	})
})

afterAll(() => {
	writeObservationsIfRequested()
})
