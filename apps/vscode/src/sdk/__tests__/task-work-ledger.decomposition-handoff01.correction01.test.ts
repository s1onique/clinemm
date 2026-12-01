/**
 * ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 — CORRECTION-01, W1 / W2.
 *
 * Two bounded discriminators against the ACCEPTED handoff architecture. Neither
 * reopens the architecture, the scheduler, the grace or the quantum.
 *
 * W1 — MODEL-FACING GUIDANCE MUST NOT RECOMMEND AN INELIGIBLE ITEM.
 *   The committed `propose_breakdown` result named ONE specific child as the
 *   item to select. That item was taken from "the parent's outstanding direct
 *   children" — an OBLIGATION projection, not an eligibility projection — so
 *   when the first outstanding child waits on a later, immediately eligible
 *   child the kernel releases ownership correctly and the guidance then points
 *   the model at the one item the kernel will refuse.
 *
 * W2 — THE HANDOFF MUST CONSIDER ELIGIBLE DESCENDANTS, NOT ONLY DIRECT CHILDREN.
 *   An ADDITIVE decomposition of the root can leave every DIRECT child ineligible
 *   (decomposed containers, children waiting on an open prerequisite) while a
 *   DEEPER descendant of the same decomposition is immediately eligible. The
 *   kernel then keeps the container's quantum, which is the very shape dogfood 07
 *   exhibited: the container keeps absorbing runtime turns while eligible scoped
 *   work exists.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession() / openTaskWorkLedgerBinding()
 *     -> SidecarTWLSnapshotStore           <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator      <-- real commit engine
 *           -> compiled Elm kernel         <-- SOLE transition authority
 *   feedTaskWorkLedgerRuntimeRound()         <-- the REAL round accounting seam
 *   createTaskWorkLedgerTool()               <-- the REAL model-facing tool
 *
 * No reducer, no eligibility rule and no ownership rule is restated here: every
 * expectation is read from the kernel's committed snapshot or from the tool's
 * own committed result.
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

const SESSION = "SESSION-TWL-DECOMPOSITION-HANDOFF-CORRECTION01"
const OBJECTIVE = "Repair the parser contract and report what is true about the verdict matrix"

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
	root = mkdtempSync(join(tmpdir(), "twl-handoff-correction01-"))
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

function child(itemId: string, extra: Record<string, unknown> = {}) {
	return { itemId, title: `work for ${itemId}`, ...extra }
}

async function attach(): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (binding === null) throw new Error("expected the ledger to attach for an opted-in act session")
	return binding
}

async function openWithPrerequisite(): Promise<TaskWorkLedgerSessionBinding> {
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
	return binding
}

function itemOf(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	if (item === undefined) throw new Error(`unknown item ${itemId}`)
	return item
}

function chargedRounds(binding: TaskWorkLedgerSessionBinding, itemId: string): readonly string[] {
	return itemOf(binding, itemId).chargedRoundIds
}

/** Drive the REAL model-facing tool exactly as the runtime would. */
function toolCaller(binding: TaskWorkLedgerSessionBinding) {
	const tool = createTaskWorkLedgerTool(binding)
	return async (input: Record<string, unknown>): Promise<Record<string, unknown>> =>
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		((await (tool as any).execute(input)) as Array<Record<string, unknown>>)[0]
}

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 CORRECTION-01 W1: guidance vs eligibility", () => {
	/**
	 * THE DISCRIMINATOR.
	 *
	 * `a1` is the parent's FIRST outstanding direct child and it waits on `a2`,
	 * the later, immediately eligible child. The kernel releases the parent
	 * (there IS eligible scoped work), so the guidance must not tell the model to
	 * select `a1`: the kernel refuses exactly that item.
	 */
	it("N1: the committed breakdown result does not recommend an item the kernel refuses", async () => {
		const binding = await attach()
		const call = toolCaller(binding)

		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-n1")
		expect(chargedRounds(binding, "root")).toHaveLength(1)

		const token = binding.coordinator.engineeringRevisionValue()
		const result = await call({
			operation: "propose_breakdown",
			expectedRevision: token,
			items: [child("a1", { dependencies: ["a2"] }), child("a2")],
		})

		expect(result.ok).toBe(true)
		expect(result.disposition).toBe("committed")

		// The KERNEL released the parent: `a2` can take the quantum.
		expect(binding.coordinator.model().activeItemId).toBe(null)
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(0)
		expect((result.projection as Record<string, unknown>).currentItem).toBe(null)
		// Root's pre-transition charges are conserved, not reassigned.
		expect(chargedRounds(binding, "root")).toHaveLength(1)

		// Both children are OUTSTANDING obligations ...
		const projection = result.projection as Record<string, unknown>
		expect(projection.mandatoryOutstanding).toEqual(expect.arrayContaining(["root", "a1", "a2"]))
		const nextStep = String(result.nextStep)
		expect(nextStep).toContain('"root" released the execution quantum')
		expect(nextStep).toContain("a1")
		expect(nextStep).toContain("a2")

		// ... but only `a2` is an eligible EXECUTION TARGET. The kernel says so:
		expect((await binding.coordinator.selectItem("a1")).kind).toBe("refused")

		// So the guidance may not single `a1` out as the item to select.
		expect(nextStep).not.toMatch(/itemId\s*=\s*a1/)

		// And the guidance still has to be actionable: the eligible child commits.
		expect((await binding.coordinator.selectItem("a2")).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("a2")
	})

	/**
	 * PRESERVATION CONTROL. Ordinary independent children — where the outstanding
	 * projection and the eligibility projection happen to coincide — keep
	 * actionable guidance, and the guidance addition never changes the mutation
	 * token the kernel committed.
	 */
	it("N1b: independent children keep actionable guidance and the token is unchanged", async () => {
		const binding = await attach()
		const call = toolCaller(binding)

		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-n1b")
		const tokenBefore = binding.coordinator.engineeringRevisionValue()

		const result = await call({
			operation: "propose_breakdown",
			expectedRevision: tokenBefore,
			items: [child("c1"), child("c2")],
		})
		expect(result.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe(null)

		// The tool reports the token the kernel actually committed, so a follow-up
		// mutation keeps exactly the same semantics as before the guidance.
		expect(result.revision).toBe(binding.coordinator.engineeringRevisionValue())
		const nextStep = String(result.nextStep)
		expect(nextStep).toContain('"root" released the execution quantum')
		expect(nextStep).toContain("c1")
		expect(nextStep).toContain("c2")
		// The guidance names obligations; it does not pin one of them as the next
		// execution target.
		expect(nextStep).not.toMatch(/itemId\s*=/)

		expect((await call({ operation: "select", itemId: "c1", expectedRevision: result.revision })).ok).toBe(true)
		expect(binding.coordinator.model().activeItemId).toBe("c1")
	})
})

describe("ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 CORRECTION-01 W2: nested eligibility", () => {
	/**
	 * THE NESTED DISCRIMINATOR.
	 *
	 * An ADDITIVE root decomposition over an existing nested graph:
	 *
	 *   root                        (active owner)
	 *     n1    -> decomposed         an existing container: NOT eligible
	 *       n1a -> pending            an eligible DEEPER descendant
	 *     b1    -> depends on `gate`  an open prerequisite: NOT eligible
	 *     b2    -> depends on `gate`  NOT eligible
	 *
	 * No DIRECT child of the root can take the quantum, but a descendant of the
	 * decomposition can. Releasing ownership here is what the contract requires
	 * and what stops the container from absorbing turns that scoped work could
	 * do; keeping it reproduces the dogfood 07 shape.
	 */
	it("N2: an eligible deeper descendant is enough to hand off, even when no direct child is eligible", async () => {
		const binding = await openWithPrerequisite()
		await binding.coordinator.selectItem("root")
		await feedTaskWorkLedgerRuntimeRound(SESSION, 1, "run-n2")
		expect(chargedRounds(binding, "root")).toHaveLength(1)

		// Build the existing nested graph: root -> n1 -> n1a.
		expect((await binding.coordinator.proposeBreakdown("root", [child("n1")])).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe(null)
		expect((await binding.coordinator.proposeBreakdown("n1", [child("n1a")])).kind).toBe("committed")
		expect(itemOf(binding, "n1").state).toBe("decomposed")
		expect(itemOf(binding, "n1a").state).toBe("pending")
		expect(itemOf(binding, "n1a").parentItemId).toBe("n1")

		// Re-take the quantum as the container, then decompose ADDITIVELY.
		expect((await binding.coordinator.selectItem("root")).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("root")
		const rootChargesBefore = [...chargedRounds(binding, "root")]

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					child("b1", { dependencies: ["gate"] }),
					child("b2", { dependencies: ["gate"] }),
				])
			).kind,
		).toBe("committed")

		// ADDITIVE conservation: pre-existing children are kept.
		expect(itemOf(binding, "root").childItemIds).toEqual(["n1", "b1", "b2"])

		// THE CONTRACT: an eligible descendant of this decomposition exists
		// (`n1a`), so the container must hand the quantum off.
		expect(binding.coordinator.model().activeItemId).toBe(null)
		expect(binding.coordinator.model().quantum.roundsUsed).toBe(0)
		expect([...chargedRounds(binding, "root")]).toEqual(rootChargesBefore)

		// And the release is legitimate: the deeper descendant takes the quantum.
		expect((await binding.coordinator.selectItem("n1a")).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("n1a")
	})
})
