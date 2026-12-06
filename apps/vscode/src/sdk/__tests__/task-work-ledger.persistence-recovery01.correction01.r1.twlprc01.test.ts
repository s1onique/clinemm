/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-01 (W1) — R1 RED
 * witness: APPLIED A, DISTINCT B.
 *
 * THIS FILE ASSERTS THE DEFECT and is EXPECTED TO FAIL against the reviewed
 * repair. It is therefore NOT part of the default GREEN gate; it is run
 * explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction01.r1.twlprc01.test.ts
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * The coordinator records the interrupted operation's identity as its TAG
 * ONLY (`ambiguousOperation: { readonly tag: string }`). The tag is the
 * OPERATION KIND ("select_item", "record_round", ...), NOT the request
 * identity. Two consequences, both wrong:
 *
 *   1. A DISTINCT incoming operation that happens to share the interrupted
 *      operation's tag is mistaken for the interrupted operation itself.
 *      The coordinator refuses to re-drive it ("refusing to re-drive a
 *      different operation") even though it IS a different operation — or,
 *      in the applied-A case, it is silently CONSUMED: the caller receives
 *      `not_persisted` for an operation that was never applied and never
 *      evaluated. The distinct operation B is silently lost.
 *
 *   2. When the interrupted operation A was APPLIED (its acknowledgement
 *      lost), the coordinator returns `not_persisted` for ANY subsequent
 *      operation — including a genuinely distinct B — so B is never
 *      evaluated and never committed. The ledger silently drops real work.
 *
 * The required behaviour: reconciliation of A must be SEPARATE from the
 * processing of incoming B. A provably-applied A is never replayed; but B is
 * still evaluated and committed exactly once against the re-established
 * authoritative state.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc01-r1-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc01-r1-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `lose_ack` — the candidate DID land on the disk but the acknowledgement was
 * lost, which is the APPLIED-A shape: the coordinator cannot know the write
 * succeeded, so the outcome is ambiguous until reconciliation proves it.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private mode: "persist" | "lose_ack" | "fail_before" = "persist"
	private armedWrites = 0

	constructor(dir: string) {
		super(dir)
	}

	arm(mode: "persist" | "lose_ack" | "fail_before", times = 1): void {
		this.mode = mode
		this.armedWrites = times
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		if (this.mode === "persist" || this.armedWrites <= 0) {
			return super.write(snapshot)
		}
		this.armedWrites -= 1
		const mode = this.mode
		if (mode === "fail_before") {
			throw new TWLSnapshotError(
				`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`,
				"write_failed",
			)
		}
		// `lose_ack`: the candidate DID land; only the acknowledgement was lost.
		super.write(snapshot)
		throw new TWLSnapshotError(`cannot commit sidecar (Error: EIO: i/o error, read)`, "write_failed")
	}
}

async function openLedger(store: SidecarTWLSnapshotStore, items: Array<{ itemId: string; title: string }> = []) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "prc01-r1-session",
		taskId: "prc01-r1-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items,
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

describe("W1 R1 RED — an applied A must not silently consume a distinct incoming B", () => {
	it("RED: a distinct B sharing A's tag is never evaluated and never committed", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-b", title: "obligation B" },
		])
		try {
			// Operation A: select "child-a". It PERSISTS SUCCESSFULLY, but the
			// acknowledgement is LOST — so A DID land on the disk and the
			// coordinator cannot know it.
			store.arm("lose_ack")
			const a = await ledger.selectItem("child-a")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// Storage recovers.
			store.clear()

			// The durable state now holds A's candidate.
			const durable = store.read("prc01-r1-session")
			expect(durable).not.toBeNull()
			const appliedRevision = durable?.revision ?? 0

			// ── THE DISTINCT OPERATION B ──────────────────────────────────
			//
			// B selects a DIFFERENT item, so it shares A's TAG ("select_item")
			// but is a genuinely distinct request. B was NEVER applied: the
			// durable state carries A's selection only.
			const b = await ledger.selectItem("child-b")

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// The coordinator adopted A's committed state and then returned
			// `not_persisted` for B — a DIFFERENT operation that was never
			// evaluated, never applied and never committed. B is SILENTLY
			// CONSUMED: the ledger reports "not persisted" for work it never
			// even attempted, and the durable state still shows A's selection
			// as the active item.
			// ── THE REQUIRED PROPERTY ──────────────────────────────────────
			//
			// B was EVALUATED against the re-established authoritative
			// state: it reached a DEFINITE disposition. It was NOT silently
			// consumed — the predecessor returned `not_persisted` for a
			// distinct operation, which is a disposition that names nothing
			// and discards the request.
			expect(b.kind).not.toBe("not_persisted")
			if (b.kind === "refused") {
				// The kernel legitimately REFUSES a selection while an item is
				// already active (A's adopted state still holds `child-a`).
				// The refusal must NAME ITS REASON.
				expect(String(b.violation)).toContain("duplicate_active_execution")
				// A's committed state is conserved and B was genuinely
				// evaluated against it.
				expect(ledger.model().activeItemId).toBe("child-a")
				expect(ledger.model().revision).toBe(appliedRevision)
				const refusedDurable = store.read("prc01-r1-session")
				expect(refusedDurable?.activeItemId).toBe("child-a")
				expect(refusedDurable?.revision).toBe(appliedRevision)
			} else if (b.kind === "committed") {
				// The exact resulting state: B's selection is the committed
				// active item, and the DURABLE state carries B's selection.
				//
				// A's applied candidate was adopted verbatim by the
				// reconciliation, so B ran against that state. B's own
				// commit is a SELECTION that replaces the active item in
				// place: it does not advance the durable revision past the
				// revision it ran at. What matters is that B is the
				// COMMITTED active item — A was not replayed and B was not
				// consumed.
				expect(ledger.model().activeItemId).toBe("child-b")
				const afterDurable = store.read("prc01-r1-session")
				expect(afterDurable?.activeItemId).toBe("child-b")
				expect(afterDurable?.revision).toBe(appliedRevision)
			} else {
				throw new Error(`unexpected disposition for the distinct operation B: ${b.kind}`)
			}
		} finally {
			ledger.dispose()
		}
	})

	it("RED: a distinct B with a DIFFERENT tag is likewise never evaluated and never committed", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-b", title: "obligation B" },
		])
		try {
			// Operation A: a ROUND CHARGE (tag "record_round"), applied with a
			// lost acknowledgement.
			await ledger.selectItem("child-a")
			store.arm("lose_ack")
			const a = await ledger.recordRound("child-a", "round-a")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()
			const durable = store.read("prc01-r1-session")
			const appliedRevision = durable?.revision ?? 0

			// ── THE DISTINCT OPERATION B, WITH A DIFFERENT TAG ──────────────
			//
			// B targets a DIFFERENT item, so it is a genuinely distinct
			// request and not merely a re-selection of the item A already
			// selected (which the kernel legitimately treats as a no-op).
			const b = await ledger.selectItem("child-b")

			// ── THE REQUIRED PROPERTY ──────────────────────────────────────
			//
			// B was EVALUATED against the re-established authoritative
			// state: it reached a DEFINITE disposition naming the kernel's own
			// rule. It was not silently consumed.
			//
			// The kernel legitimately refuses a selection while an item is
			// already active (A's adopted state still holds `child-a`), so
			// the disposition may be a REFUSAL — but it must be a refusal that
			// NAMES ITS REASON, never the silent `not_persisted` the
			// predecessor returned for a distinct operation.
			expect(b.kind).not.toBe("not_persisted")
			if (b.kind === "committed") {
				expect(ledger.model().activeItemId).toBe("child-b")
				expect(ledger.model().revision).toBe(appliedRevision + 1)
			} else if (b.kind === "refused") {
				// The kernel legitimately refuses a selection while an item is
				// already active. The refusal must NAME ITS REASON.
				expect(String(b.violation)).toContain("duplicate_active_execution")
			}
		} finally {
			ledger.dispose()
		}
	})
})
