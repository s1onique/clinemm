/**
 * ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 — W1 / W4.
 *
 * THE DECOMPOSITION-HANDOFF DISCRIMINATOR.
 *
 * FROZEN LIVE EVIDENCE (dogfood 07, extension `4.1.26-5bcd1b756`):
 * session `1796097451979_7nm09`, runtime run `run_xcUY9FUZ`. The root's first
 * breakdown invocation was message 10 and the committed breakdown was message 11
 * at engineering revision 5. The committed result still presented the original
 * ACT as `currentItem`; the root went on absorbing runtime turns 4-11 and only
 * then did the scoped child R1 acquire turns 12-17. The number of root rounds
 * charged AFTER the breakdown is not established by that correlation and is not
 * asserted here.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
 *     -> SidecarTWLSnapshotStore              <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- real commit engine
 *           -> compiled Elm kernel            <-- SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()          <-- the REAL round accounting seam
 *                                                 (kernel `record_round`)
 *
 * The compiled kernel is the real `vendor/task-work-ledger.js`; no reducer is
 * re-implemented and no ownership rule is restated in TypeScript.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference).
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION = "SESSION-TWL-DECOMPOSITION-HANDOFF"
const OBJECTIVE = "Repair the parser contract and report what is true about the verdict matrix"
/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8
/** The unchanged global scheduling grace: ordinary ownerless turns tolerated. */
const SCHEDULING_GRACE = 3

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-decomposition-handoff-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	rmSync(root, { recursive: true, force: true })
})

async function attach(): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION,
		objective: OBJECTIVE,
		mode: "act",
		// A machine-checkable root condition keeps the ledger on host
		// verification, so completion never depends on model attestation.
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (binding === null) throw new Error("expected the ledger to attach for an opted-in act session")
	return binding
}

/** A child spec that carries no dependency, so it is immediately eligible. */
function child(itemId: string, extra: Record<string, unknown> = {}) {
	return { itemId, title: `work for ${itemId}`, ...extra }
}

function itemOf(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	if (item === undefined) throw new Error(`unknown item ${itemId}`)
	return item
}

function chargedRounds(binding: TaskWorkLedgerSessionBinding, itemId: string): readonly string[] {
	return itemOf(binding, itemId).chargedRoundIds
}

/**
 * A real sidecar store whose writes fail from a chosen point on, so the
 * persistence-failure control exercises the PRODUCTION commit path rather than a
 * hand-rolled coordinator.
 */
class FailingStore extends SidecarTWLSnapshotStore {
	writeCount = 0
	failWritesFrom = Number.POSITIVE_INFINITY
	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]) {
		this.writeCount += 1
		if (this.writeCount >= this.failWritesFrom) throw new Error("simulated persistence failure")
		return super.write(snapshot)
	}
}

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 W1: committed ownership after a breakdown", () => {
	/**
	 * A. THE ACTIVE ROOT.
	 *
	 * Selecting the root and charging three rounds below the quantum limit is the
	 * exact precondition dogfood 07 was in when the root was decomposed. A
	 * successful, nonempty breakdown that creates an immediately eligible child
	 * must establish the handoff: the parent stops owning the execution quantum,
	 * the quantum is reset, and the historical charges are conserved verbatim.
	 */
	it("A: a committed root breakdown releases the root's execution ownership", async () => {
		const binding = await attach()

		const selected = await binding.coordinator.selectItem("root")
		expect(selected.kind).toBe("committed")

		// Three charged rounds: strictly below the eight-round quantum limit, so
		// the breakdown happens INSIDE the parent's quantum, not at its boundary.
		for (let turn = 1; turn <= 3; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-handoff-a")
		}
		const before = binding.coordinator.model()
		expect(before.activeItemId).toBe("root")
		expect(before.quantum.roundsUsed).toBe(3)
		expect(before.quantum.roundsUsed).toBeLessThan(QUANTUM_ROUNDS)
		expect(chargedRounds(binding, "root")).toHaveLength(3)
		const rootBefore = itemOf(binding, "root")
		const chargedBefore = [...rootBefore.chargedRoundIds]

		const breakdown = await binding.coordinator.proposeBreakdown("root", [child("c1"), child("c2")])
		expect(breakdown.kind).toBe("committed")

		// The children really were committed under the root.
		expect(itemOf(binding, "root").childItemIds).toEqual(["c1", "c2"])
		expect(itemOf(binding, "c1").parentItemId).toBe("root")
		expect(itemOf(binding, "c1").state).toBe("pending")

		// W2 conservation: the parent stays OUTSTANDING, its completion
		// condition identity, its assurance class, its evidence, its checkpoint,
		// its next action and every charged round identity survive verbatim.
		const rootAfter = itemOf(binding, "root")
		expect(rootAfter.state).toBe(rootBefore.state)
		expect(rootAfter.state).toBe("in_progress")
		expect(rootAfter.verificationCondition).toBe(rootBefore.verificationCondition)
		expect(rootAfter.conditionId).toBe(rootBefore.conditionId)
		expect(rootAfter.assuranceRequirement).toBe(rootBefore.assuranceRequirement)
		expect(rootAfter.evidenceRefs).toEqual(rootBefore.evidenceRefs)
		expect(rootAfter.checkpoint).toEqual(rootBefore.checkpoint)
		expect(rootAfter.nextAction).toEqual(rootBefore.nextAction)
		expect(rootAfter.chargedRoundIds).toEqual(chargedBefore)

		const after = binding.coordinator.model()
		// Historical charges are never reassigned and the quantum limit is intact.
		expect(after.quantum.roundLimit).toBe(QUANTUM_ROUNDS)

		// THE W2 CONTRACT: ownership released, quantum reset.
		expect(after.activeItemId).toBe(null)
		expect(after.quantum.roundsUsed).toBe(0)

		// Release is not a yield: no synthetic quantum event is counted.
		expect(rootAfter.yieldCount).toBe(rootBefore.yieldCount)
	})

	/**
	 * A (continued). Whatever the committed ownership is, the production
	 * accounting boundary must not attribute further ordinary runtime turns to
	 * the parent once eligible scoped work exists.
	 */
	it("A2: ordinary runtime turns after a root breakdown are not charged to the root", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		for (let turn = 1; turn <= 3; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-handoff-a2")
		}
		const rootChargesBefore = [...chargedRounds(binding, "root")]
		const breakdown = await binding.coordinator.proposeBreakdown("root", [child("c1"), child("c2")])
		expect(breakdown.kind).toBe("committed")

		// Drive ordinary runtime turns through the REAL accounting boundary.
		// Turn 4 is the first turn after the breakdown.
		for (let turn = 4; turn <= 4 + SCHEDULING_GRACE + 1; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-handoff-a2")
		}

		// The root must not absorb a single additional round.
		expect(chargedRounds(binding, "root")).toEqual(rootChargesBefore)

		// The scoped child work must be what takes the quantum, and it must do so
		// through the existing bounded continuation (grace, then one attempt).
		const childCharges = [
			...chargedRounds(binding, "c1").map((roundId) => `c1:${roundId}`),
			...chargedRounds(binding, "c2").map((roundId) => `c2:${roundId}`),
		]
		expect(childCharges.length).toBeGreaterThan(0)
		expect(binding.coordinator.model().activeItemId).not.toBe("root")
	})
})

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 W4: the conservation matrix", () => {
	/** B. AN ACTIVE NESTED ITEM releases ownership on the same principle. */
	it("B: an active nested item releases ownership and keeps its nested state", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		// Root scoped into a single child, then the ROOT itself is selected again
		// so the nested item can legitimately become the active owner.
		expect((await binding.coordinator.proposeBreakdown("root", [child("n1")])).kind).toBe("committed")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-b")
		expect((await binding.coordinator.selectItem("n1")).kind).toBe("committed")
		for (let turn = 2; turn <= 4; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-b")
		}
		const n1Before = itemOf(binding, "n1")
		expect(n1Before.state).toBe("in_progress")
		expect(binding.coordinator.model().activeItemId).toBe("n1")

		expect((await binding.coordinator.proposeBreakdown("n1", [child("n1a"), child("n1b")])).kind).toBe("committed")

		const n1After = itemOf(binding, "n1")
		expect(n1After.state).toBe("decomposed")
		expect(n1After.childItemIds).toEqual(["n1a", "n1b"])
		expect(n1After.chargedRoundIds).toEqual(n1Before.chargedRoundIds)
		expect(n1After.conditionId).toBe(n1Before.conditionId)
		expect(n1After.yieldCount).toBe(n1Before.yieldCount)
		expect(itemOf(binding, "n1a").parentItemId).toBe("n1")
		expect(binding.coordinator.model().activeItemId).toBe(null)
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(0)
	})

	/** C. A NON-ACTIVE parent leaves the unrelated active owner untouched. */
	it("C: breakdown of a non-active item preserves the active owner and quantum", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		// Two independent children of the root; the root keeps the quantum.
		expect((await binding.coordinator.proposeBreakdown("root", [child("x1"), child("x2")])).kind).toBe("committed")
		expect((await binding.coordinator.selectItem("x1")).kind).toBe("committed")
		for (let turn = 1; turn <= 2; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-c")
		}
		const before = binding.coordinator.model()
		expect(before.activeItemId).toBe("x1")
		expect(before.quantum.roundsUsed).toBe(2)
		// The PRE-TRANSITION charged identities, captured before the commit.
		const x1ChargedBefore = [...chargedRounds(binding, "x1")]
		expect(x1ChargedBefore).toHaveLength(2)

		expect((await binding.coordinator.proposeBreakdown("x2", [child("x2a")])).kind).toBe("committed")

		const after = binding.coordinator.model()
		expect(after.activeItemId).toBe("x1")
		expect(after.quantum.roundsUsed).toBe(2)
		expect(after.quantum.roundLimit).toBe(before.quantum.roundLimit)
		// Every charged identity is CONSERVED byte for byte: the pre-transition
		// capture is compared against the committed post-transition identities of
		// the same item, so a release of an unrelated item can neither drop nor
		// re-create a charge.
		expect([...chargedRounds(binding, "x1")]).toEqual(x1ChargedBefore)
		expect([...chargedRounds(binding, "x1")]).toHaveLength(2)
		// The decomposed item was charged nothing by this transition.
		expect(chargedRounds(binding, "x2")).toHaveLength(0)
	})

	/** D. A REFUSED breakdown publishes nothing at all. */
	it("D: a refused breakdown leaves the committed snapshot byte-identical", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-d")
		const before = JSON.stringify(binding.coordinator.model())

		// `root` is unknown -> refused; then a cyclic dependency -> refused.
		expect((await binding.coordinator.proposeBreakdown("does-not-exist", [child("z1")])).kind).toBe("refused")
		expect(JSON.stringify(binding.coordinator.model())).toBe(before)
		expect((await binding.coordinator.proposeBreakdown("root", [child("z1", { dependencies: ["z2"] })])).kind).toBe("refused")
		expect(JSON.stringify(binding.coordinator.model())).toBe(before)
		expect(binding.coordinator.model().activeItemId).toBe("root")
	})

	/** E. An EMPTY breakdown gains no ownership-release behaviour. */
	it("E: an empty breakdown does not release ownership", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		for (let turn = 1; turn <= 2; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-e")
		}
		const before = binding.coordinator.model()
		expect((await binding.coordinator.proposeBreakdown("root", [])).kind).toBe("committed")
		const after = binding.coordinator.model()
		expect(after.activeItemId).toBe("root")
		expect(after.quantum.roundsUsed).toBe(before.quantum.roundsUsed)
		expect(itemOf(binding, "root").childItemIds).toEqual([])
	})

	/** F. NO immediately eligible descendant: legitimate coordination survives. */
	it("F: a breakdown whose descendants all wait on an open prerequisite keeps parent ownership", async () => {
		// A pre-existing obligation ("gate") that nothing has dispositioned, so
		// every child of the root waits on it and NONE of them is immediately
		// eligible.
		const binding = await openTaskWorkLedgerBinding({
			sessionId: SESSION,
			taskId: SESSION,
			objective: OBJECTIVE,
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			items: [{ itemId: "gate", title: "an open prerequisite obligation" }],
			enabled: true,
		})
		if (binding === null) throw new Error("expected the ledger to open")
		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-f")

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					child("q1", { dependencies: ["gate"] }),
					child("q2", { dependencies: ["gate"] }),
				])
			).kind,
		).toBe("committed")

		// No descendant can take the quantum, so releasing it would leave the
		// ledger ownerless: the parent keeps coordinating, exactly as before.
		expect(binding.coordinator.model().activeItemId).toBe("root")
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(1)
		expect(itemOf(binding, "root").childItemIds).toEqual(["q1", "q2"])
		// Proof that neither child was eligible: the kernel refuses each.
		expect((await binding.coordinator.selectItem("q1")).kind).toBe("refused")
		expect(binding.coordinator.model().activeItemId).toBe("root")
	})
})

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 W4: settlement, selection and durability", () => {
	/** G / H / I. An atomic task, the completion gate, and explicit selection. */
	it("G/H/I: an undecomposed task keeps direct execution, and children are selectable", async () => {
		const binding = await attach()
		// G: an atomic objective with no breakdown keeps the root directly
		// executable and charges the root exactly as before.
		await binding.coordinator.selectItem("root")
		for (let turn = 1; turn <= 2; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-ghi")
		}
		expect(chargedRounds(binding, "root")).toHaveLength(2)
		expect(binding.coordinator.model().activeItemId).toBe("root")

		// H: the parent completion gate is unchanged — outstanding work holds it,
		// before AND after a decomposition.
		const heldBefore = await binding.coordinator.evaluateCompletion()
		expect(heldBefore.kind).not.toBe("committed")
		if (heldBefore.kind === "not_persisted") expect(heldBefore.effect.kind).toBe("hold_parent_completion")

		expect((await binding.coordinator.proposeBreakdown("root", [child("c1"), child("c2")])).kind).toBe("committed")
		// The parent is still OUTSTANDING work, so completion is still held.
		expect(itemOf(binding, "root").state).toBe("in_progress")
		expect(binding.coordinator.model().status.kind).toBe("initialized")
		const heldAfter = await binding.coordinator.evaluateCompletion()
		expect(heldAfter.kind).not.toBe("committed")

		// I: single-owner authority is preserved — the model selects ONE child.
		expect((await binding.coordinator.selectItem("c1")).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("c1")
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(0)
		// A second concurrent selection is still refused.
		expect((await binding.coordinator.selectItem("c2")).kind).toBe("refused")
	})

	/** J. The host continuation keeps its grace and its cross-run identity. */
	it("J: the host continuation keeps its grace and its observation identity", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		for (let turn = 1; turn <= 2; turn += 1) {
			await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-j")
		}
		expect((await binding.coordinator.proposeBreakdown("root", [child("c1")])).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe(null)

		// Every turn inside the grace leaves the ledger ownerless.
		for (let turn = 3; turn <= 2 + SCHEDULING_GRACE; turn += 1) {
			const disposition = await feedTaskWorkLedgerRuntimeRound(SESSION, turn, "run-j")
			expect(disposition?.charged).toBe(false)
			expect(binding.coordinator.model().activeItemId).toBe(null)
		}
		// ONE bounded continuation fires after the grace, and it selects the
		// scoped child rather than the container.
		await feedTaskWorkLedgerRuntimeRound(SESSION, 3 + SCHEDULING_GRACE, "run-j")
		expect(binding.coordinator.model().activeItemId).toBe("c1")
		// Observation de-duplication: re-delivering the SAME (runId, iteration)
		// does not grant another grace step nor a second attempt.
		const revisionAfterContinuation = binding.coordinator.model().revision
		await feedTaskWorkLedgerRuntimeRound(SESSION, 3 + SCHEDULING_GRACE, "run-j")
		expect(binding.coordinator.model().revision).toBe(revisionAfterContinuation)
	})

	/** K. Suspension preserved; a terminal ledger stays frozen. */
	it("K: a suspended ledger does not hand off, and a terminal one refuses", async () => {
		const binding = await attach()
		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-k")
		expect((await binding.coordinator.suspend()).kind).toBe("committed")
		// Suspended: nothing can take the quantum, so the breakdown must not
		// release it (a release would be permanent ownerlessness).
		expect((await binding.coordinator.proposeBreakdown("root", [child("c1")])).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("root")

		expect((await binding.coordinator.resume()).kind).toBe("committed")
		expect((await binding.coordinator.cancel("operator ended the task")).kind).toBe("committed")
		const terminalSnapshot = JSON.stringify(binding.coordinator.model())
		expect((await binding.coordinator.proposeBreakdown("root", [child("c9")])).kind).toBe("refused")
		expect(JSON.stringify(binding.coordinator.model())).toBe(terminalSnapshot)
	})
})

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 W4-L: persistence failure", () => {
	/**
	 * L. A failed persistence acknowledgement publishes NO ownership release.
	 *
	 * The release is part of the candidate snapshot, so it becomes observable only
	 * through the same acknowledgement path as every other transition. When the
	 * write fails, the committed model and the durable sidecar keep the
	 * pre-transition ownership: nothing is released that was not committed.
	 */
	it("L: a failed transition does not publish an uncommitted ownership release", async () => {
		const store = new FailingStore(sessionsDir)
		const binding = await openTaskWorkLedgerBinding({
			sessionId: SESSION,
			taskId: SESSION,
			objective: OBJECTIVE,
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			store,
			enabled: true,
		})
		if (binding === null) throw new Error("expected the ledger to open")
		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-l")
		expect(binding.coordinator.model().activeItemId).toBe("root")

		// Every further write fails.
		store.failWritesFrom = store.writeCount + 1
		const outcome = await binding.coordinator.proposeBreakdown("root", [child("c1")])
		expect(outcome.kind).toBe("commit_failed")

		const committed = binding.coordinator.model()
		expect(committed.activeItemId).toBe("root")
		expect(committed.quantum.roundsUsed).toBe(1)
		expect(itemOf(binding, "root").childItemIds).toEqual([])

		// The DURABLE snapshot agrees: it still shows the root owning the quantum.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION)
		expect(durable).not.toBe(null)
		expect(durable?.activeItemId).toBe("root")
		expect(durable?.items.find((item) => item.itemId === "root")?.childItemIds).toEqual([])
	})
})

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 W3: model-facing conservation", () => {
	/**
	 * The committed tool result must not present the released parent as still
	 * active, and it must let the model reach the scoped work without another
	 * operator instruction.
	 */
	it("W3: the committed breakdown result states the handoff and names the scoped work", async () => {
		const binding = await attach()
		const tool = createTaskWorkLedgerTool(binding)
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const call = async (input: Record<string, unknown>): Promise<Record<string, unknown>> =>
			((await (tool as any).execute(input)) as Array<Record<string, unknown>>)[0]

		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-w3")
		const token = binding.coordinator.engineeringRevisionValue()
		const result = await call({
			operation: "propose_breakdown",
			expectedRevision: token,
			items: [
				{ itemId: "c1", title: "work for c1" },
				{ itemId: "c2", title: "work for c2" },
			],
		})

		expect(result.ok).toBe(true)
		expect(result.disposition).toBe("committed")
		const projection = result.projection as Record<string, unknown>
		// Truthful: nothing is presented as the active item any more.
		expect(projection.currentItem).toBe(null)
		expect(projection.mandatoryOutstanding).toEqual(expect.arrayContaining(["root", "c1", "c2"]))
		// Actionable: the result names the released parent and the scoped items.
		const nextStep = String(result.nextStep)
		expect(nextStep).toContain('"root" released the execution quantum')
		expect(nextStep).toContain("c1")
		expect(nextStep).toContain("c2")

		// The model can act on that immediately: selecting a named child commits.
		const selected = await call({ operation: "select", itemId: "c1", expectedRevision: result.revision })
		expect(selected.ok).toBe(true)
		// `currentItem` is the committed active item's TITLE (kernel projection).
		expect(String((selected.projection as Record<string, unknown>).currentItem)).toContain("c1")
		expect(binding.coordinator.model().activeItemId).toBe("c1")
	})
})
