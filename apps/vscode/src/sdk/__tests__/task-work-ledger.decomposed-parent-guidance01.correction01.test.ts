/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C2) — the
 * DECOMPOSED-PARENT GUIDANCE CONTRACT, qualified against the REAL renderer and
 * REAL committed coordinator snapshots.
 *
 * WHAT C2 ESTABLISHES
 * -------------------
 * The delivered repair added ONE statement for the `decomposed-parent` standing
 * and KEPT the generic `focusLine` beside it. `focusLine` is a LEAF-oriented
 * sentence: every one of its forms ends with an imperative about FINISHING the
 * active item ("work this item now, and finish it before starting anything
 * else", or "do not work <siblings> until this item is checkpointed, attested or
 * blocked"). For a decomposed CONTAINER both are FALSE — it is settled by
 * `request_verification` against its OWN condition, and a machine-checkable
 * parent can be NEITHER checkpointed NOR attested NOR blocked into a
 * settlement. The delivered instruction therefore told the model two
 * incompatible things at once.
 *
 * There was a SECOND defect, in the classification itself.
 * `decompositionStanding` read only OPEN children, so a parent whose children
 * had ALL been dispositioned REGRESSED to `undecomposed-root`/`scoped-child`
 * and LOST the settlement statement entirely — the guidance vanished at exactly
 * the moment it became actionable (the moment `request_verification` on the
 * parent becomes lawful), and the leaf-oriented focus sentence took its place.
 *
 * THE FIVE STATES
 * ---------------
 *   A. a decomposed parent with ELIGIBLE OUTSTANDING children;
 *   B. a decomposed parent whose children are ALL DISPOSITIONED;
 *   C. a decomposed parent with a GENUINELY BLOCKED child;
 *   D. an ordinary LEAF;
 *   E. an UNDECOMPOSED ROOT.
 *
 * For B the witness explicitly proves that the settlement guidance SURVIVES the
 * transition from outstanding children to settled children.
 *
 * The assertions are on the ACTUAL ACTIONABLE INSTRUCTION — not on the mere
 * presence of the words "decomposed", "outstanding" or "request_verification".
 *
 * ON THE SNAPSHOTS: every snapshot below is the REAL committed model produced
 * by the REAL compiled Elm kernel through the REAL coordinator. The ONLY thing
 * this file adjusts is `activeItemId`, because the kernel REFUSES to select a
 * decomposed parent (a container is not a work item — the work is its
 * children), so the incident's shape — a decomposed parent that OWNS the
 * quantum — is a state the kernel does not itself produce. Setting the active
 * identity reproduces that shape faithfully against otherwise committed state;
 * every ITEM field, including the parent's state, condition and children, is
 * the kernel's.
 *
 * ASSURANCE CONSERVATION: nothing here directs a SEMANTIC obligation toward a
 * host-verification operation that cannot settle it. The settlement statement is
 * scoped to a container, and the renderer states the parent's OWN condition
 * verbatim (through `conditionLine`), so the lawful route for a semantic
 * parent remains the existing attestation route.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLItemSpecInput } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { renderActiveObjectiveInstruction } from "../task-work-ledger/request-instruction"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string
let workspaceDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-dsr01-c2-sessions-"))
	workspaceDir = mkdtempSync(join(tmpdir(), "twl-dsr01-c2-workspace-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspaceDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/**
 * The instruction the model would actually receive for a REAL committed
 * snapshot whose active item is `activeItemId`.
 *
 * The renderer is the REAL production renderer. Nothing here re-implements a
 * transition, and no ITEM field is hand-built.
 */
function instructionFor(snapshot: TWLSnapshotJson, activeItemId: string): string {
	const shaped: TWLSnapshotJson = { ...snapshot, activeItemId }
	const text = renderActiveObjectiveInstruction({ snapshot: shaped, engineeringRevision: snapshot.revision })
	expect(text).not.toBeNull()
	if (text === null) throw new Error("expected an instruction")
	return text
}

/**
 * The leaf-oriented imperative the decomposed-parent shape must NOT carry.
 *
 * This is the exact wording of the delivered `focusLine` forms. The assertion
 * is on the ACTIONABLE IMPERATIVE, not on a keyword.
 */
const LEAF_FINISH_IMPERATIVE = /finish it before starting anything else/i
const LEAF_SETTLEMENT_IMPERATIVE = /until this item is checkpointed, attested or blocked/i

async function openLedger(items: TWLItemSpecInput[]) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-c2",
		taskId: "task-c2",
		objective: "decomposed-parent guidance qualification",
		completionCondition: "exists:evidence/final-report.md",
		roundLimit: 8,
		items,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([workspaceDir]),
	})
}

/** Settle a child through the PRODUCTION host-verification path. */
async function settleChild(ledger: TaskWorkLedgerCoordinator, itemId: string) {
	await ledger.selectItem(itemId)
	await ledger.requestVerification(itemId)
	const bound = ledger.model().items.find((candidate) => candidate.itemId === itemId)
	if (!bound) throw new Error(`item not found: ${itemId}`)
	return ledger.consumeVerification(
		itemId,
		`receipt-${itemId}`,
		"host_observation",
		"verified",
		bound.conditionId,
		bound.pendingRequestRevision ?? 0,
	)
}

describe("ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C2) — decomposed-parent guidance contract", () => {
	it("A: a decomposed parent with eligible outstanding children is told it is outstanding and how to settle", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "child-a.md"), "a\n", "utf8")

		const ledger = await openLedger([])
		try {
			await ledger.decompose("root", [
				{
					itemId: "probe-a",
					parentItemId: "root",
					title: "probe a",
					verificationCondition: "exists:evidence/child-a.md",
				},
				{
					itemId: "probe-b",
					parentItemId: "root",
					title: "probe b",
					verificationCondition: "exists:evidence/child-b.md",
				},
			])
			const text = instructionFor(ledger.model(), "root")

			// THE ACTUAL ACTIONABLE INSTRUCTION: the parent is told it is still
			// outstanding, that its OWN condition governs it, and that
			// `request_verification` on THIS item is its lawful settlement.
			expect(text).toContain("Decomposed parent:")
			expect(text).toContain("still OUTSTANDING")
			expect(text).toContain("its own completion condition still governs it")
			expect(text).toContain("settle THIS item with request_verification")
			expect(text).toContain("creating a replacement obligation does NOT discharge it")

			// AND it does NOT carry the leaf-oriented imperative.
			expect(text).not.toMatch(LEAF_FINISH_IMPERATIVE)
			expect(text).not.toMatch(LEAF_SETTLEMENT_IMPERATIVE)
		} finally {
			ledger.dispose()
		}
	})

	it("B: the settlement guidance SURVIVES the transition from outstanding children to settled children", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "child-a.md"), "a\n", "utf8")
		writeFileSync(join(evidenceDir, "child-b.md"), "b\n", "utf8")

		const ledger = await openLedger([])
		try {
			await ledger.decompose("root", [
				{
					itemId: "probe-a",
					parentItemId: "root",
					title: "probe a",
					verificationCondition: "exists:evidence/child-a.md",
				},
				{
					itemId: "probe-b",
					parentItemId: "root",
					title: "probe b",
					verificationCondition: "exists:evidence/child-b.md",
				},
			])

			// BEFORE: the children are outstanding.
			const before = instructionFor(ledger.model(), "root")
			expect(before).toContain("Decomposed parent:")
			expect(before).toContain("settle THIS item with request_verification")

			// Settle BOTH children.
			await settleChild(ledger, "probe-a")
			await settleChild(ledger, "probe-b")
			expect(ledger.model().items.find((c) => c.itemId === "probe-a")?.state).toBe("verified")
			expect(ledger.model().items.find((c) => c.itemId === "probe-b")?.state).toBe("verified")

			// AFTER: the children are all dispositioned. The guidance MUST
			// SURVIVE — this is the state in which the parent's own settlement
			// becomes lawful.
			const after = instructionFor(ledger.model(), "root")
			expect(after).toContain("Decomposed parent:")
			expect(after).toContain("still OUTSTANDING")
			expect(after).toContain("settle THIS item with request_verification")
			expect(after).toContain("creating a replacement obligation does NOT discharge it")

			// AND the leaf-oriented imperative does not creep back in.
			expect(after).not.toMatch(LEAF_FINISH_IMPERATIVE)
			expect(after).not.toMatch(LEAF_SETTLEMENT_IMPERATIVE)

			// The parent's own condition is still named, so the lawful route is
			// concrete rather than abstract.
			expect(after).toContain("Done when:")
		} finally {
			ledger.dispose()
		}
	})

	it("C: a decomposed parent with a genuinely blocked child keeps the settlement statement", async () => {
		const ledger = await openLedger([])
		try {
			await ledger.decompose("root", [
				{
					itemId: "probe-a",
					parentItemId: "root",
					title: "probe a",
					verificationCondition: "exists:evidence/child-a.md",
				},
				{
					itemId: "probe-b",
					parentItemId: "root",
					title: "probe b",
					verificationCondition: "exists:evidence/child-b.md",
				},
			])
			// A GENUINELY blocked child: a recorded obstruction, not a settled
			// child. The child remains outstanding under the parent's contract.
			const blocked = await ledger.block("probe-b", ["awaiting an external input"])
			expect(blocked.kind).toBe("committed")
			expect(ledger.model().items.find((c) => c.itemId === "probe-b")?.state).toBe("blocked")

			const text = instructionFor(ledger.model(), "root")

			// The blocked child is still an open child, so the parent is still a
			// decomposed parent, and the settlement statement still stands.
			expect(text).toContain("Decomposed parent:")
			expect(text).toContain("settle THIS item with request_verification")
			expect(text).not.toMatch(LEAF_FINISH_IMPERATIVE)
			expect(text).not.toMatch(LEAF_SETTLEMENT_IMPERATIVE)

			// The statement is truthful: the parent's settlement is still
			// CONDITIONAL on its children, and a blocked child is not settled.
			expect(text).toContain("Once its children are settled")
		} finally {
			ledger.dispose()
		}
	})

	it("D: an ordinary LEAF keeps the leaf-oriented focus instruction", async () => {
		const ledger = await openLedger([])
		try {
			await ledger.decompose("root", [
				{
					itemId: "leaf-a",
					parentItemId: "root",
					title: "leaf a",
					verificationCondition: "exists:evidence/leaf-a.md",
				},
				{
					itemId: "leaf-b",
					parentItemId: "root",
					title: "leaf b",
					verificationCondition: "exists:evidence/leaf-b.md",
				},
			])
			await ledger.selectItem("leaf-a")
			expect(ledger.model().activeItemId).toBe("leaf-a")

			const text = instructionFor(ledger.model(), "leaf-a")

			// The leaf keeps its EXISTING focus instruction: the repair is scoped
			// to the decomposed-parent shape and does not spray onto every item.
			expect(text).toContain("Focus: work this item now")
			expect(text).not.toContain("Decomposed parent:")
			expect(text).not.toContain("settle THIS item with request_verification")
			// A leaf MAY be checkpointed/attested/blocked, so the leaf-oriented
			// wording is TRUE for it and is preserved.
			expect(text).toMatch(/Focus: work this item now/)
		} finally {
			ledger.dispose()
		}
	})

	it("E: an UNDECOMPOSED ROOT keeps the decomposition guidance and gains no settlement statement", async () => {
		const ledger = await openLedger([])
		try {
			const text = instructionFor(ledger.model(), "root")

			// The undecomposed root keeps the DECOMPOSITION guidance.
			expect(text).toContain("Decomposition:")
			expect(text).toContain("propose_breakdown")
			// And gains NO decomposed-parent settlement statement: a root that was
			// never decomposed is not a container.
			expect(text).not.toContain("Decomposed parent:")
			expect(text).not.toContain("settle THIS item with request_verification")
		} finally {
			ledger.dispose()
		}
	})
})
