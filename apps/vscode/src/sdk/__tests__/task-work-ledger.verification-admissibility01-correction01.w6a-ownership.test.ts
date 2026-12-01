/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W4) — FAILED
 * VERIFICATION OWNERSHIP DISCRIMINATOR (the requested W6A control).
 *
 * THE QUESTION
 * ------------
 * When a machine-verifiable item's predicate is legitimately UNSATISFIED and the
 * host returns an UNSUCCESSFUL receipt, what happens to that work?
 *
 * Four failure modes look alike from outside and must be told apart:
 *
 *   A. dependency-blocked execution — the refusal is about ORDERING (another
 *      item must be dispositioned first), not about the failed predicate;
 *   B. bounded ownerless grace      — the ledger has NO active owner while the
 *      runtime is still allowed to continue (host scheduling grace);
 *   C. failed continuation          — the runtime stops making progress after an
 *      unsuccessful verification;
 *   D. missing round charging       — ordinary engineering rounds stop being
 *      accounted after the unsuccessful verification.
 *
 * WHAT THIS WITNESS DRIVES
 * ------------------------
 * The production seams the runtime itself uses:
 *
 *   attachTaskWorkLedgerForStartedSession   (the ordinary identity boundary)
 *   coordinator.proposeBreakdown / selectItem / requestVerification
 *   feedTaskWorkLedgerRuntimeRound          (the runtime's round accounting)
 *   renderActiveObjectiveInstruction        (the instruction actually delivered)
 *   taskWorkLedgerCompletionHold            (the completion decision)
 *
 * The predicate is REAL and unsatisfied, and the condition is ADMISSIBLE (a
 * future artifact is admissible), so the request reaches the verifier instead of
 * being refused at admission — which is exactly the case the frozen live session
 * produced.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { renderActiveObjectiveInstruction } from "../task-work-ledger/request-instruction"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const SESSION_ID = "SESSION-TWL-W6A"
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}
let root = ""
let sessionsDir = ""
let workspace = ""
let iteration = 0

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-w6a-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	iteration = 0
})

afterEach(() => {
	if (getTaskWorkLedgerBinding(SESSION_ID)) disposeTaskWorkLedgerBinding(SESSION_ID)
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	rmSync(root, { recursive: true, force: true })
})

/** Charge one ordinary runtime round through the production accounting seam. */
async function chargeRound(): Promise<{
	readonly activeItemId: string | null
	readonly chargedCount: number
	readonly reason: string | null
}> {
	iteration += 1
	const disposition = await feedTaskWorkLedgerRuntimeRound(SESSION_ID, iteration)
	const binding = getTaskWorkLedgerBinding(SESSION_ID)
	const active = binding?.coordinator.model().activeItemId ?? null
	const item = binding?.coordinator.model().items.find((candidate) => candidate.itemId === active)
	return {
		activeItemId: active,
		chargedCount: item?.chargedRoundIds.length ?? 0,
		reason: disposition && typeof disposition === "object" ? (disposition.reason ?? null) : null,
	}
}

describe("W4 — failed verification ownership discriminator (W6A)", () => {
	it("an unsuccessful verification keeps ownership, instruction delivery and round charging", async () => {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "Produce the phase artifact",
			mode: "act",
			completionCondition: "The phase artifact is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		const coordinator = binding.coordinator
		// The predicate is REAL and LEGITIMATELY unsatisfied: nothing creates it.
		const missing = join(sessionsDir, `${SESSION_ID}.evidence`, "phase0.txt")

		// (1) An admissible, machine-verifiable item.
		const breakdown = await coordinator.proposeBreakdown("root", [
			{
				itemId: "c1",
				title: "produce the phase artifact",
				parentItemId: "root",
				verificationCondition: `exists:${missing}`,
			},
			{
				itemId: "c2",
				title: "report on the artifact",
				parentItemId: "root",
				verificationCondition: "The report accounts for the artifact",
				dependencies: ["c1"],
			},
			// Independent eligible work, so the BOUNDED ownerless grace has a real
			// target to re-establish ownership of (a blocked or awaiting-verification
			// item is deliberately never auto-resumed).
			{
				itemId: "c3",
				title: "independent follow-up",
				parentItemId: "root",
				verificationCondition: "The follow-up is done",
			},
		])
		expect(breakdown.kind).toBe("committed")
		expect(coordinator.selectItem === undefined).toBe(false)

		// (2) Take ownership.
		const selected = await coordinator.selectItem("c1")
		expect(selected.kind).toBe("committed")
		expect(coordinator.model().activeItemId).toBe("c1")

		// (3) Charge ordinary execution rounds.
		const firstCharge = await chargeRound()
		const secondCharge = await chargeRound()
		expect(firstCharge.activeItemId).toBe("c1")
		expect(secondCharge.chargedCount).toBeGreaterThan(firstCharge.chargedCount)

		// (4) Request verification while the predicate is UNSATISFIED, through the
		// composed production path the model tool uses (`binding.verifyItem`:
		// request → real host observation → consume the receipt).
		const verification = await binding.verifyItem("c1")
		const itemAfter = coordinator.model().items.find((candidate) => candidate.itemId === "c1")
		// The UNSUCCESSFUL RECEIPT was consumed and it did NOT verify the item.
		expect(itemAfter?.state).not.toBe("verified")
		expect(itemAfter?.receipts.length).toBeGreaterThan(0)
		expect(itemAfter?.receipts.some((receipt) => receipt.verdict === "unverified")).toBe(true)
		// The failed attempt is a VERDICT, not an abandonment: the item is still the
		// owner's live work.
		expect(itemAfter?.state).not.toBe("withdrawn")
		expect(verification).toBeDefined()

		// (5) CONTINUE ordinary engineering requests. The failed verification
		// releases the quantum, but the ownerless window must be BOUNDED: within
		// the scheduling grace the host does not preempt, and after it the first
		// ELIGIBLE item regains ownership so ordinary rounds keep being charged.
		// (c1 is awaiting the model's response and c2 is dependency-blocked, so the
		// only eligible target is c3 — that distinction is the discriminator.)
		const window: Array<{ activeItemId: string | null; chargedCount: number; reason: string | null }> = []
		for (let turn = 0; turn < 6; turn += 1) {
			window.push(await chargeRound())
		}
		const ownerlessFor = window.findIndex((entry) => entry.activeItemId !== null)
		// (B) BOUNDED ownerless grace: ownership returns within the grace window,
		// and it does not return instantly (the model gets its turns first).
		expect(ownerlessFor).toBeGreaterThanOrEqual(1)
		expect(ownerlessFor).toBeLessThanOrEqual(3)
		// (D) Round charging resumed with the re-established owner, and the owner is
		// the SAME unfinished work — the unsuccessful verification did not abandon
		// or dispose of it.
		const reowned = window[ownerlessFor]
		expect(reowned?.activeItemId).toBe("c1")
		expect(reowned?.chargedCount ?? 0).toBeGreaterThan(firstCharge.chargedCount)

		// (C) Continuation is not lost: the active-objective instruction is
		// delivered for the re-established owner.
		const snapshot = coordinator.model()
		const instruction = renderActiveObjectiveInstruction({
			snapshot,
			engineeringRevision: coordinator.engineeringRevisionValue(),
		})
		expect(instruction).toBeTruthy()
		expect(instruction).toContain("c1")

		// (A) Dependency-blocked execution is a DIFFERENT fact: the dependent item
		// cannot take the quantum while its prerequisite is undispositioned, and
		// that refusal is ordering — it does not cancel c1 or verify it.
		const dependent = await coordinator.selectItem("c2")
		expect(dependent.kind).toBe("refused")
		if (dependent.kind === "refused") {
			expect(dependent.violation).toContain("unresolved_blockers")
		}
		const c1 = coordinator.model().items.find((candidate) => candidate.itemId === "c1")
		expect(c1?.state).not.toBe("verified")
		expect(c1?.state).not.toBe("withdrawn")

		// The completion authority withholds success, and says so.
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(binding.projection().outstandingCount).toBeGreaterThan(0)
	})
})
