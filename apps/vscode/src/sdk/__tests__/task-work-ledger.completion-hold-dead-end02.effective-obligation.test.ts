/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W0) — THE
 * EFFECTIVE-OBLIGATION DEFECT.
 *
 * THE DEFECT
 * ----------
 * `observeTaskWorkLedgerCompletionHoldDeadEnd()` (session-host.ts) computes the
 * set of obligations the dead end is established over. It FIRST excludes every
 * container from `leaves`, and THEN tries to reconsider containers through a
 * filter over those leaves:
 *
 *   const leaves = outstanding.filter((item) => !containerIds.has(item.itemId))
 *   const leavesWithUndisposedChildren = leaves.filter((item) => {
 *     const children = item.childItemIds.map((id) => byId.get(id))...
 *     return !children.every((child) => DISPOSED.has(child.state))
 *   })
 *
 * A LEAF has no children, so `children` is always empty and
 * `children.every(...)` is vacuously TRUE — the filter keeps EVERY leaf, and
 * the filter can never reintroduce a container that was already excluded.
 *
 * The consequence is a SILENT LOSS of obligations from the effective set:
 *
 *   - A BLOCKED container whose children are all dispositioned is dropped
 *     entirely: the container that is actually blocked is invisible.
 *   - An outstanding container whose children are all dispositioned is also
 *     dropped, so an obligation the model must still SETTLE never appears in
 *     `outstandingItemIds`.
 *
 * WHAT THIS FILE PROVES
 * ---------------------
 * Executable witnesses through REAL kernel transitions (the compiled Elm
 * kernel is the sole transition authority):
 *
 *   W0.1 — a blocked LEAF plus an outstanding CONTAINER whose children are
 *          all dispositioned: the container remains eligible for settlement,
 *          so NO dead-end termination is authorized.
 *   W0.2 — all leaves dispositioned but an outstanding BLOCKED container: the
 *          authoritative completion and scheduling classification is used.
 *   W0.3 — all effective obligations genuinely blocked: the existing POSITIVE
 *          termination witness is preserved.
 *   W0.4 — unknown / inconsistent eligibility never authorizes termination.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Effective-obligation defect reproduction for the completion-hold dead end."

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-effective-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
})

async function openSession(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	return binding
}

/**
 * Drive REAL kernel transitions to a target shape.
 *
 * Every step below is a kernel transition through the coordinator — the
 * committed model, not a hand-built snapshot, is what the observation reads.
 */
describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 / W0 — effective obligations", () => {
	it("W0.1 RED — a blocked leaf plus an outstanding container whose children are all dispositioned", async () => {
		const sessionId = "SESSION-W0-1"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		// A container under the root, holding one leaf child.
		const breakdown = await coordinator.proposeBreakdown("root", [
			{ itemId: "container", title: "the container", verificationCondition: null },
		])
		expect(breakdown.kind).toBe("committed")

		const child = await coordinator.proposeBreakdown("container", [
			{ itemId: "leaf", title: "the leaf", verificationCondition: null },
		])
		expect(child.kind).toBe("committed")

		// Disposition the leaf through a REAL kernel transition (withdrawal is
		// the kernel's own terminal disposition).
		const withdrawn = await coordinator.withdraw("leaf", "settled by the witness")
		expect(withdrawn.kind).toBe("committed")

		// Block a SECOND leaf under the root so a blocked leaf exists too.
		const second = await coordinator.proposeBreakdown("root", [
			{ itemId: "blocked-leaf", title: "the blocked leaf", verificationCondition: null },
		])
		expect(second.kind).toBe("committed")
		const blocked = await coordinator.block("blocked-leaf", ["external-prerequisite-not-yet-resolved"])
		expect(blocked.kind).toBe("committed")

		const committed = coordinator.model()
		const container = committed.items.find((item) => item.itemId === "container")
		const blockedLeaf = committed.items.find((item) => item.itemId === "blocked-leaf")
		const disposedLeaf = committed.items.find((item) => item.itemId === "leaf")

		// THE PRECONDITION, asserted on the COMMITTED model: the container is
		// outstanding, has children, and ALL of its children are dispositioned.
		expect(container?.state).not.toBe("verified")
		expect(container?.state).not.toBe("attested")
		expect(container?.state).not.toBe("withdrawn")
		expect(container?.childItemIds.length).toBeGreaterThan(0)
		expect(["verified", "attested", "withdrawn"]).toContain(disposedLeaf?.state)
		expect(blockedLeaf?.state).toBe("blocked")

		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)

		// The observation must be KNOWN (the ledger is readable and not
		// terminal), and it must NOT establish a dead end: the outstanding
		// container is an obligation the model could still settle.
		expect(observation).not.toBeNull()
		expect(observation?.outstanding).toBe(true)
		expect(observation?.allOutstandingBlocked).toBe(false)

		// The container must not be silently dropped from the effective
		// obligation set: it is an outstanding obligation the model must settle.
		expect(observation?.outstandingItemIds).toContain("container")
	})

	it("W0.2 RED — all leaves dispositioned but an outstanding blocked container", async () => {
		const sessionId = "SESSION-W0-2"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		expect(
			(
				await coordinator.proposeBreakdown("root", [
					{ itemId: "container", title: "the container", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect(
			(
				await coordinator.proposeBreakdown("container", [
					{ itemId: "leaf", title: "the leaf", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await coordinator.withdraw("leaf", "settled")).kind).toBe("committed")

		// Block the CONTAINER itself — a container is a real obligation the
		// kernel can block.
		expect((await coordinator.block("container", ["container-prerequisite-not-yet-resolved"])).kind).toBe("committed")

		const committed = coordinator.model()
		const container = committed.items.find((item) => item.itemId === "container")
		expect(container?.state).toBe("blocked")
		expect(container?.childItemIds.length).toBeGreaterThan(0)

		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)

		expect(observation).not.toBeNull()
		expect(observation?.outstanding).toBe(true)
		// Every EFFECTIVE obligation is blocked, so the dead end IS established
		// and the container must be NAMED as the blocked obligation.
		expect(observation?.allOutstandingBlocked).toBe(true)
		expect(observation?.blockedItemIds).toContain("container")
		expect(observation?.outstandingItemIds).toContain("container")
		expect(observation?.blockedPrerequisites).toContain("container-prerequisite-not-yet-resolved")
	})

	it("W0.3 GREEN — all effective obligations genuinely blocked still establishes the dead end", async () => {
		const sessionId = "SESSION-W0-3"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		expect(
			(await coordinator.proposeBreakdown("root", [{ itemId: "leaf", title: "the leaf", verificationCondition: null }]))
				.kind,
		).toBe("committed")
		expect((await coordinator.block("leaf", ["external-prerequisite-not-yet-resolved"])).kind).toBe("committed")

		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)

		expect(observation).not.toBeNull()
		expect(observation?.outstanding).toBe(true)
		expect(observation?.allOutstandingBlocked).toBe(true)
		expect(observation?.blockedItemIds).toContain("leaf")
		expect(observation?.blockedPrerequisites).toContain("external-prerequisite-not-yet-resolved")
	})

	it("W0.4 GREEN — unknown and non-blocking states never authorize termination", async () => {
		// An unattached session is UNKNOWN.
		expect(observeTaskWorkLedgerCompletionHoldDeadEnd("SESSION-NOT-ATTACHED")).toBeNull()
		expect(observeTaskWorkLedgerCompletionHoldDeadEnd(undefined)).toBeNull()

		const sessionId = "SESSION-W0-4"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		// A PENDING obligation is not blocked: the model can still discharge it.
		expect(
			(
				await coordinator.proposeBreakdown("root", [
					{ itemId: "pending-leaf", title: "the pending leaf", verificationCondition: null },
				])
			).kind,
		).toBe("committed")

		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation).not.toBeNull()
		expect(observation?.outstanding).toBe(true)
		expect(observation?.allOutstandingBlocked).toBe(false)
	})
})
