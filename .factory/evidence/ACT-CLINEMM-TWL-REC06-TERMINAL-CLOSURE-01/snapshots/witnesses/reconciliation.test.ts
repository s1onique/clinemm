/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01-AMENDMENT-01 (W3) —
 * exact-candidate reconciliation.
 *
 * An ambiguous persistence acknowledgement means the host does not know whether
 * its candidate reached the disk. Reconciliation must therefore decide between
 * THREE EXACT states, never by revision arithmetic:
 *
 *   - the EXACT previous snapshot is durable   → previous state conserved;
 *   - the EXACT attempted candidate is durable → the candidate is committed;
 *   - anything else at either revision         → conflicting durable state, and
 *                                                mutation stays blocked.
 *
 * The store below injects the ambiguity at the real `write` acknowledgement
 * boundary, so the production coordinator (not a stand-in) makes the decision.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import type { TWLSnapshotAck, TWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-reconcile-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

type FaultMode =
	/** Throw before anything is persisted: the candidate definitely did not land. */
	| "fail_before"
	/** Persist the candidate, then throw: the acknowledgement was lost. */
	| "lose_ack"
	/** Persist a DIFFERENT snapshot at the next revision, then throw. */
	| "substitute_next"
	/** Persist a DIFFERENT snapshot at the PREVIOUS revision, then throw. */
	| "substitute_current"
interface FaultStore extends TWLSnapshotStore {
	readonly durable: TWLSnapshotJson | null
	arm(fault: { atWrite: number; mode: FaultMode }): void
}

function faultStore(): FaultStore {
	let durable: TWLSnapshotJson | null = null
	let writeCount = 0
	let fault: { atWrite: number; mode: FaultMode } | null = null
	const ack = (snapshot: TWLSnapshotJson): TWLSnapshotAck => ({
		sessionId: snapshot.sessionId,
		taskId: snapshot.taskId,
		revision: snapshot.revision,
		transitionId: snapshot.lastTransitionId,
	})
	return {
		get durable() {
			return durable
		},
		arm(next) {
			fault = next
		},
		read: () => durable,
		write: (snapshot) => {
			writeCount += 1
			const mode = fault !== null && fault.atWrite === writeCount ? fault.mode : null
			if (mode === "fail_before") {
				throw new Error("injected write failure (nothing persisted)")
			}
			if (mode === "substitute_next") {
				durable = { ...snapshot, lastTransitionId: "substituted-by-another-writer" }
				throw new Error("injected acknowledgement loss after a conflicting write")
			}
			if (mode === "substitute_current") {
				// A DIFFERENT snapshot occupying the revision we already committed:
				// the durable state and the committed state disagree at one revision.
				if (durable === null) throw new Error("substitute_current requires a committed snapshot")
				durable = { ...durable, lastTransitionId: "conflict-at-current" }
				throw new Error("injected acknowledgement loss after a conflicting write")
			}
			durable = snapshot
			if (mode === "lose_ack") {
				throw new Error("injected acknowledgement loss")
			}
			return ack(snapshot)
		},
		hasInitializationMarker: () => durable !== null,
	}
}

async function open(store: TWLSnapshotStore) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "reconcile-session",
		taskId: "reconcile-task",
		objective: "reconcile an ambiguous write",
		completionCondition: null,
		roundLimit: 8,
		items: [],
		kernelPath: KERNEL_PATH,
		store,
		verificationDeps: defaultVerificationDeps([sessionsDir]),
	})
}

describe("W3 reconciliation — exact candidate identity, not revision arithmetic", () => {
	it("the EXACT previous snapshot conserves the previous state", async () => {
		const store = faultStore()
		const ledger = await open(store)
		try {
			const before = ledger.model()
			// Write #2 is the first post-initialization mutation.
			store.arm({ atWrite: 2, mode: "fail_before" })
			const attempted = await ledger.selectItem("root")
			expect(attempted.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.model().revision).toBe(before.revision)
			expect(ledger.model().activeItemId).toBe(before.activeItemId)
			expect(ledger.needsReconciliation()).toBe(false)

			// The ledger resumes productively from that revision.
			expect((await ledger.selectItem("root")).kind).toBe("committed")
		} finally {
			ledger.dispose()
		}
	})

	it("the EXACT attempted candidate is adopted as committed", async () => {
		const store = faultStore()
		const ledger = await open(store)
		try {
			const before = ledger.model()
			// Select a real child item, not the root objective.
			expect((await ledger.selectItem("root")).kind).toBe("committed")
			const selected = ledger.model()
			expect(selected.activeItemId).toBe("root")

			const baseline = ledger.model()
			store.arm({ atWrite: 3, mode: "lose_ack" })
			const attempted = await ledger.checkpoint("root", "cp-1", "recorded a real checkpoint", [], "next")
			expect(attempted.kind).toBe("commit_failed")
			expect(ledger.model().revision).toBe(baseline.revision)
			const candidateRevision = baseline.revision + 1
			expect(store.durable?.revision).toBe(candidateRevision)

			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")
			expect(ledger.model().revision).toBe(candidateRevision)
			expect(ledger.committedRevision()).toBe(store.durable?.revision)
			// The adopted engineering state is the candidate's own.
			expect(ledger.model().items.find((item) => item.itemId === "root")?.checkpoint?.checkpointId).toBe("cp-1")
			expect(ledger.engineeringRevisionValue()).toBe(candidateRevision)
			expect(ledger.needsReconciliation()).toBe(false)
			expect(before.revision).toBe(1)
		} finally {
			ledger.dispose()
		}
	})

	it("a DIFFERENT snapshot at the NEXT revision leaves mutation blocked", async () => {
		const store = faultStore()
		const ledger = await open(store)
		try {
			expect((await ledger.selectItem("root")).kind).toBe("committed")
			store.arm({ atWrite: 3, mode: "substitute_next" })
			const attempted = await ledger.checkpoint("root", "cp-2", "summary", [], null)
			expect(attempted.kind).toBe("commit_failed")

			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("commit_failed")
			if (reconciled.kind === "commit_failed") {
				expect(reconciled.cause).toContain("not the exact attempted candidate")
			}
			// Still blocked: no changed canonical state is published.
			expect(ledger.needsReconciliation()).toBe(true)
			expect((await ledger.checkpoint("root", "cp-3", "summary", [], null)).kind).toBe("commit_failed")
		} finally {
			ledger.dispose()
		}
	})

	it("W4.A: reconciliation adopts the COMPLETE durable candidate, not the load-time restore projection", async () => {
		const store = faultStore()
		const ledger = await open(store)
		try {
			// Execution ownership must be non-trivial for this discriminator: a
			// real item is selected, so `activeItemId` is exactly the field that
			// the load-time `restore_snapshot` transition would silently clear.
			expect((await ledger.selectItem("root")).kind).toBe("committed")
			expect(ledger.model().activeItemId).toBe("root")
			expect(ledger.model().suspended).toBe(false)

			// Lose the acknowledgement of the next real transition.
			store.arm({ atWrite: 3, mode: "lose_ack" })
			const attempted = await ledger.checkpoint("root", "cp-exact", "recorded", [], "next")
			expect(attempted.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			const candidate = store.durable
			expect(candidate).not.toBeNull()
			expect(candidate!.activeItemId).toBe("root")
			expect(candidate!.suspended).toBe(false)

			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")

			// THE DISCRIMINATOR: after a lost acknowledgement and a successful
			// reconciliation, the committed snapshot IS the complete durable
			// candidate — activeItemId, suspended, lastTransitionId and every
			// item field included. Adopting the `restore_snapshot` model instead
			// would clear `activeItemId`, set `suspended = true` and stamp a new
			// `lastTransitionId` while keeping the SAME revision, publishing
			// changed canonical state under the candidate's revision.
			expect(ledger.model()).toEqual(candidate)
			expect(ledger.model().activeItemId).toBe("root")
			expect(ledger.model().suspended).toBe(false)
			expect(ledger.model().lastTransitionId).toBe(candidate!.lastTransitionId)
			expect(ledger.committedRevision()).toBe(candidate!.revision)

			// The ledger remains productive from exactly that state.
			expect(await ledger.evaluateCompletion()).toMatchObject({ kind: "not_persisted" })
		} finally {
			ledger.dispose()
		}
	})

	it("a DIFFERENT snapshot at the SAME revision leaves mutation blocked", async () => {
		const store = faultStore()
		const ledger = await open(store)
		try {
			expect((await ledger.selectItem("root")).kind).toBe("committed")
			store.arm({ atWrite: 3, mode: "substitute_current" })
			const attempted = await ledger.checkpoint("root", "cp-4", "summary", [], null)
			expect(attempted.kind).toBe("commit_failed")

			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("commit_failed")
			if (reconciled.kind === "commit_failed") {
				expect(reconciled.cause).toContain("conflicts with the committed snapshot")
			}
			expect(ledger.needsReconciliation()).toBe(true)
			expect((await ledger.checkpoint("root", "cp-5", "summary", [], null)).kind).toBe("commit_failed")
		} finally {
			ledger.dispose()
		}
	})
})
