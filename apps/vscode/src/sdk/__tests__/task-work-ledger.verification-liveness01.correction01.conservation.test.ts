/**
 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 — THE CONSERVATION SUITE AFTER THE
 * TERMINAL WITHDRAWAL.
 *
 * DISPOSITION OF THIS ACT
 * -----------------------
 * The review disposition is `HALT_VERIFICATION_RECOVERABILITY_UNPROVEN`. The
 * delivered K3 witness proved that TWO ORDINARY NEGATIVE VERIFICATIONS of a
 * MISSING, AUTHORIZED WORKSPACE ARTIFACT were enough to authorize a
 * termination. That is RECOVERABLE work — the run can still produce the
 * artifact — not an established permanent refusal. The fixed receipt-count
 * threshold is NOT an authoritative recoverability discriminator, so the
 * verification-specific dead-end classification introduced by W1 and C1 has
 * been WITHDRAWN and the incumbent BLOCKED-ONLY production semantics restored.
 *
 * WHAT THIS FILE NOW ESTABLISHES
 * -------------------------------
 * The incumbent semantics, exercised through the PRODUCTION observation and
 * the PRODUCTION decision function:
 *
 *   K1 — NEGATIVE VERIFICATION FOLLOWED BY ARTIFACT CREATION AND SUCCESSFUL
 *        VERIFICATION. The negative observation is NOT a dead end, and the
 *        recovery action discharges the obligation. This is the finding that
 *        motivated the withdrawal: the condition was dischargeable all along.
 *   K2 — REPEATED NEGATIVE VERIFICATIONS REMAIN A NON-DEAD-END. The withdrawn
 *        classifier counted receipts; the incumbent classifier does not, so
 *        any number of ordinary negative observations still admits the run.
 *   K3 — THE INCUMBENT BLOCKED CLASS STILL ESTABLISHES THE DEAD END. An
 *        obligation waiting on a recorded external prerequisite establishes the
 *        dead end immediately, with NO receipt and NO persistence requirement,
 *        and the retained reason is byte-identical to the incumbent format.
 *   K4 — PENDING VERIFICATION REMAINS PROTECTED. While the host's verdict is
 *        still owed, the obligation is not a dead end.
 *   K5 — THE TERMINATION POLICY REMAINS DEFAULT OFF.
 *
 * The policy is DEFAULT OFF throughout: the suite asserts the CLASSIFICATION
 * (the production observation) and the production DECISION function, and does
 * not depend on the switch being enabled for any classification to hold.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { decideCompletionHoldDeadEnd, resolveCompletionHoldDeadEndPolicy } from "../task-work-ledger/completion-hold-dead-end"
import {
	disposeTaskWorkLedgerBinding,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const ITEM = "v1"
const OBJECTIVE = "C1 conservation: is the bounded correction safe?"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
}

let root = ""
let sessionsDir = ""
let workspace = ""
let grant: string[] = []
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-verification-liveness-conservation-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The policy is DEFAULT OFF: absent means disabled.
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	grant = []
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
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END === undefined) {
		delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	} else {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = envSnapshot.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	}
})

/** Open a ledger whose observation authority is the workspace plus `grant`. */
async function openLedger(sessionId: string) {
	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId: sessionId,
		objective: OBJECTIVE,
		completionCondition: null,
		items: [],
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspace],
		observationRoots: () => [workspace, ...grant],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	return binding
}

describe("ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 / C1 — the conservation suite", () => {
	it("K1 — a NEGATIVE verification followed by artifact creation and a SUCCESSFUL verification", async () => {
		const sessionId = "SESSION-TWL-VL-C1-CONS-01"
		const binding = await openLedger(sessionId)
		const artifact = join(workspace, "k1.txt")
		expect(existsSync(artifact)).toBe(false)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// The FIRST verification is NEGATIVE — the artifact is absent.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const afterFirst = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(afterFirst?.receipts.at(-1)?.verdict).toBe("unverified")
		expect(afterFirst?.pendingRequestRevision).toBeNull()

		// A NEGATIVE VERIFICATION IS NOT A DEAD END. The obligation is neither
		// blocked nor otherwise undischargeable: the model can still produce
		// the very artifact it promised.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(false)
		expect(observation?.blockedItemIds).toEqual([])

		// THE AUTHORIZED RECOVERY ACTION: the run produces the artifact.
		writeFileSync(artifact, "EVIDENCE-V1\n")

		// The NEXT verification SUCCEEDS.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const recovered = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(recovered?.state).toBe("verified")
		expect(recovered?.receipts.at(-1)?.verdict).toBe("verified")

		// And with the obligation settled, no dead end remains.
		const settled = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(settled?.allOutstandingBlocked).toBe(false)
	})

	it("K2 — REPEATED NEGATIVE verifications REMAIN a non-dead-end", async () => {
		// The DECISION assertions below need the policy ENABLED; the policy is
		// DEFAULT OFF in production and K5 proves that separately.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-CONS-02"
		const binding = await openLedger(sessionId)
		const artifact = join(workspace, "k2.txt")
		expect(existsSync(artifact)).toBe(false)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// TWO ordinary negative observations of the SAME condition against an
		// unchanged world. Under the WITHDRAWN classifier this shape was
		// promoted to a dead end and terminated the run — the very behaviour
		// the review disposition rejected, because the work was RECOVERABLE.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const settled = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(settled?.receipts.filter((receipt) => receipt.verdict === "unverified").length).toBe(2)

		// Under the RESTORED incumbent semantics the receipt count is NOT a
		// discriminator at all: the obligation is not blocked, so it is not a
		// dead end, and the production DECISION admits the invocation.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(false)
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(false)
		expect(decision.reason).toBe("model_can_continue")

		// RECOVERY: the world changes and the next verification succeeds.
		writeFileSync(artifact, "EVIDENCE-V2\n")
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect(binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)?.state).toBe("verified")
	})

	it("K3 — the INCUMBENT BLOCKED CLASS STILL ESTABLISHES THE DEAD END", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-CONS-03"
		const binding = await openLedger(sessionId)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.block(ITEM, ["external-prerequisite"])).kind).toBe("committed")

		// The blocked class establishes the dead end IMMEDIATELY — with NO
		// receipt at all and NO persistence requirement.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(true)
		expect(observation?.blockedItemIds).toContain(ITEM)
		expect(observation?.blockedPrerequisites).toContain("external-prerequisite")

		// The production DECISION terminates, and the reason RETAINS the causal
		// item identity in the INCUMBENT byte-identical format.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(true)
		expect(decision.reason).toBe(`twl_completion_hold_dead_end:${ITEM}:external-prerequisite`)

		// AND THE TERMINATION IS WITHOUT A SUCCESSFUL COMPLETION: nothing was
		// verified, attested, completed or withdrawn.
		const blocked = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(blocked?.state).not.toBe("verified")
		expect(blocked?.state).not.toBe("attested")
		expect(blocked?.state).not.toBe("withdrawn")
		expect(binding.coordinator.model().terminalReason).toBeNull()
		const rootItem = binding.coordinator.model().items.find((entry) => entry.itemId === "root")
		expect(rootItem?.state).not.toBe("verified")
		expect(rootItem?.state).not.toBe("attested")
		expect(rootItem?.state).not.toBe("withdrawn")
	})

	it("K4 — a PENDING verification REMAINS PROTECTED", async () => {
		// The DECISION assertion below needs the policy ENABLED.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-CONS-04"
		const binding = await openLedger(sessionId)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: "exists:k4.txt" },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// The host's verdict is REQUESTED and still owed: the run must WAIT.
		expect((await binding.coordinator.requestVerification(ITEM)).kind).toBe("committed")
		const pending = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(pending?.pendingRequestRevision).not.toBeNull()

		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(false)
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(false)
		expect(decision.reason).toBe("model_can_continue")
	})

	it("K5 - the termination policy REMAINS EXPLICITLY DISABLEABLE", async () => {
		// ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the policy is
		// ENABLED BY DEFAULT and the environment variable is the explicit
		// DISABLE opt-out. So the disable path is exercised EXPLICITLY here.
		//
		// The POINT of this witness is unchanged: the policy governs the
		// TERMINATION only, and never the CLASSIFICATION. The dead end is
		// established by the committed ledger state alone, whatever the policy
		// says.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
		const sessionId = "SESSION-TWL-VL-C1-CONS-06"
		const binding = await openLedger(sessionId)
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.block(ITEM, ["external-prerequisite"])).kind).toBe("committed")

		// The dead end IS established - the classification is unaffected by the
		// policy, which is the point: the policy governs the TERMINATION only.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(true)

		// But the termination is NOT taken: the policy is explicitly disabled.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(false)
		expect(decision.reason).toBe("policy_disabled")
	})

	it("K6 - the termination policy is ENABLED BY DEFAULT and the switch is the DISABLE opt-out", async () => {
		// ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the repair.
		//
		// The incumbent truthful termination was correct and reachable in code
		// but was gated behind a DEFAULT-OFF switch that NOTHING in production
		// ever set, so the live incident never reached it and the completion
		// gate re-prompted forever. The repair makes the authority REACHABLE
		// and keeps the switch as the explicit DISABLE opt-out.
		delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
		expect(resolveCompletionHoldDeadEndPolicy().enabled).toBe(true)

		// The explicit disable value turns it off.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "0"
		expect(resolveCompletionHoldDeadEndPolicy().enabled).toBe(false)

		// And an explicit enable value turns it on.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		expect(resolveCompletionHoldDeadEndPolicy().enabled).toBe(true)
	})
})
