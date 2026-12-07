/**
 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 (C1) — THE CONSERVATION SUITE FOR
 * THE BOUNDED CORRECTION.
 *
 * THE CORRECTION UNDER TEST
 * -------------------------
 * `isUnadjudicableVerificationObligation` (session-host.ts) now requires a
 * PERSISTENT negative: the host must have observed the item's OWN condition
 * negatively at least `TWL_UNADJUDICABLE_PERSISTENCE_OBSERVATIONS` (2) times,
 * under DISTINCT receipt identities, before the completion-hold seam may treat
 * the model as unable to discharge the obligation.
 *
 * THE FIVE CONSERVATION WITNESSES (exactly the ones the review requires)
 * -----------------------------------------------------------------------
 *   K1 — NEGATIVE VERIFICATION FOLLOWED BY ARTIFACT CREATION AND SUCCESSFUL
 *        VERIFICATION. A single negative observation is NOT a dead end, and
 *        the recovery action discharges the obligation.
 *   K2 — TEMPORARY UNAVAILABILITY FOLLOWED BY RECOVERY. A temporarily
 *        unadjudicable condition recovers when the world changes, and is never
 *        classified as a dead end on a single observation.
 *   K3 — ESTABLISHED PERMANENT REFUSAL TERMINATES WITHOUT SUCCESSFUL
 *        COMPLETION. A PERSISTENT negative still establishes the dead end and
 *        still terminates — and the run ends WITHOUT the obligation being
 *        completed, verified or attested.
 *   K4 — PENDING VERIFICATION REMAINS PROTECTED. While the host's verdict is
 *        still owed, the obligation is not a dead end.
 *   K5 — THE EXISTING BLOCKED CLASS REMAINS CONSERVED. An obligation waiting
 *        on a recorded external prerequisite still establishes the dead end
 *        immediately, with NO persistence requirement.
 *
 * The policy is DEFAULT OFF throughout: the suite asserts the CLASSIFICATION
 * (the production observation) and the production DECISION function, and does
 * not depend on the switch being enabled for any classification to hold.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { decideCompletionHoldDeadEnd } from "../task-work-ledger/completion-hold-dead-end"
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

		// ONE negative observation is NOT a dead end.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.unadjudicableItemIds).not.toContain(ITEM)
		expect(observation?.allOutstandingUndischargeable).toBe(false)

		// THE AUTHORIZED RECOVERY ACTION: the run produces the artifact.
		writeFileSync(artifact, "EVIDENCE-V1\n")

		// The NEXT verification SUCCEEDS.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const recovered = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(recovered?.state).toBe("verified")
		expect(recovered?.receipts.at(-1)?.verdict).toBe("verified")

		// And with the obligation settled, no dead end remains.
		const settled = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(settled?.allOutstandingUndischargeable).toBe(false)
	})

	it("K2 — a TEMPORARY unavailability followed by RECOVERY", async () => {
		// The DECISION assertions below need the policy ENABLED; the policy is
		// DEFAULT OFF in production and K6 proves that separately.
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

		// The FIRST verification is NEGATIVE.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect(binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)?.receipts.at(-1)?.verdict).toBe(
			"unverified",
		)

		// A TEMPORARY unavailability — one negative observation — is never a dead
		// end, so the run is never terminated over it.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.unadjudicableItemIds).not.toContain(ITEM)
		expect(observation?.allOutstandingUndischargeable).toBe(false)
		// And the production DECISION admits the invocation.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(false)
		expect(decision.reason).toBe("model_can_continue")

		// RECOVERY: the world changes and the next verification succeeds.
		writeFileSync(artifact, "EVIDENCE-V2\n")
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect(binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)?.state).toBe("verified")
	})



	it("K3 — an ESTABLISHED PERMANENT refusal terminates WITHOUT a successful completion", async () => {
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-CONS-03"
		const binding = await openLedger(sessionId)
		const artifact = join(workspace, "k3.txt")
		expect(existsSync(artifact)).toBe(false)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// TWO distinct negative observations of the SAME condition, against an
		// unchanged world — the PERSISTENT shape.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const settled = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(settled?.receipts.filter((receipt) => receipt.verdict === "unverified").length).toBe(2)

		// The dead end IS established by the persistent negative.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.unadjudicableItemIds).toContain(ITEM)
		expect(observation?.allOutstandingUndischargeable).toBe(true)

		// The production DECISION terminates, and the reason RETAINS the causal
		// verification item identity.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(true)
		expect(decision.reason.startsWith("twl_completion_hold_dead_end:")).toBe(true)
		expect(decision.reason).toContain(ITEM)

		// AND THE TERMINATION IS WITHOUT A SUCCESSFUL COMPLETION: nothing was
		// verified, attested, completed or withdrawn.
		expect(settled?.state).not.toBe("verified")
		expect(settled?.state).not.toBe("attested")
		expect(settled?.state).not.toBe("withdrawn")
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
		expect(observation?.unadjudicableItemIds).not.toContain(ITEM)
		expect(observation?.allOutstandingUndischargeable).toBe(false)
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(false)
		expect(decision.reason).toBe("model_can_continue")
	})

	it("K5 — the EXISTING BLOCKED CLASS REMAINS CONSERVED", async () => {
		// The DECISION assertion below needs the policy ENABLED.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-CONS-05"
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
		// persistence requirement and NO receipt at all.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingBlocked).toBe(true)
		expect(observation?.allOutstandingUndischargeable).toBe(true)
		expect(observation?.blockedItemIds).toContain(ITEM)
		expect(observation?.blockedPrerequisites).toContain("external-prerequisite")

		// The reason is byte-identical to the incumbent format.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(true)
		expect(decision.reason).toBe(`twl_completion_hold_dead_end:${ITEM}:external-prerequisite`)
	})

	it("K6 — the termination policy REMAINS DEFAULT OFF", async () => {
		// The switch is ABSENT — the incumbent configuration. The policy must
		// stay DISABLED, so even an established dead end does not terminate.
		delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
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

		// The dead end IS established — the classification is unaffected by the
		// policy, which is the point: the policy governs the TERMINATION only.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingUndischargeable).toBe(true)

		// But the termination is NOT taken: the policy is disabled.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(false)
		expect(decision.reason).toBe("policy_disabled")
	})
})
