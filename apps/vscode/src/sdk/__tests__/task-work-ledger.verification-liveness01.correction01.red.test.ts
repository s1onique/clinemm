/**
 * ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 (C1) — THE RECOVERABLE-VERIFICATION
 * ADVERSARIAL RED.
 *
 * WHAT THIS ASSERTS
 * -----------------
 * The W1 classifier (`isUnadjudicableVerificationObligation`, session-host.ts)
 * admits an obligation into the completion-hold DEAD END class from a SETTLED
 * NEGATIVE host verdict alone:
 *
 *   - `assuranceRequirement === "host_verification"`, AND
 *   - NO pending verification request, AND
 *   - the LAST receipt for the item's OWN condition has verdict `unverified` or
 *     `unavailable`.
 *
 * That predicate conflates two facts that are NOT the same:
 *
 *   - `unverified` — the host OBSERVED the condition and it did NOT hold. The
 *     artifact is missing, or lacks a marker. The world can CHANGE: the model
 *     can produce the artifact, and the very next verification succeeds.
 *   - `unavailable` — the host holds NO authority to decide the condition at
 *     all (malformed reserved syntax, a semantic claim, no observation
 *     authority). The host can establish NOTHING about it, so no amount of
 *     world-change discharges it.
 *
 * C1.1 exercises a VALID ATOMIC host-verification condition
 * (`exists:<path>`, one machine predicate, inside the authorized workspace)
 * referencing an INITIALLY ABSENT artifact. The artifact is inside the
 * authorized observation scope for the whole run — the authority is never
 * revoked. The only thing missing is the FILE.
 *
 * The run therefore has an AUTHORIZED RECOVERY ACTION available to it: create
 * the artifact. This is NOT the W1 incident's shape (where the authority was
 * revoked, so nothing could be discharged). The W1 classifier cannot tell the
 * two apart, because it reads only the settled verdict.
 *
 * WHAT MUST BE SHOWN
 * ------------------
 *   R1 — the classifier declares the RECOVERABLE obligation un-adjudicable
 *        (`unadjudicableItemIds` contains the item, `allOutstandingUndischargeable`
 *        is true) — a DEAD END that would terminate further inference through
 *        the production completion-hold seam;
 *   R2 — creating the artifact (the authorized recovery action) makes the very
 *        next verification SUCCEED, so the condition was dischargeable all
 *        along and the classification was a FALSE dead end;
 *   R3 — the classifier failure is DISTINGUISHED from actual runtime
 *        termination: this file exercises the PRODUCTION decision function
 *        (`decideCompletionHoldDeadEnd`) and the PRODUCTION observation
 *        (`observeTaskWorkLedgerCompletionHoldDeadEnd`), and the assertions
 *        name the classifier's own verdict — not a fixture-initialized flag.
 *
 * DISPOSITION
 * -----------
 * This is a RED-ONLY witness: it ASSERTS THE DEFECT. It is EXPECTED TO PASS
 * against the DELIVERED (W1) production code and EXPECTED TO FAIL once the
 * bounded correction lands — because the correction closes the very defect it
 * asserts. It is therefore NOT part of the post-correction GREEN gate; it is
 * retained as the executable RED witness for the C1 review disposition.
 *
 * Run explicitly:
 *   cd apps/vscode && bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.verification-liveness01.correction01.red.test.ts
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

/** The MANDATORY obligation under test. */
const ITEM = "v1"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-verification-liveness-c1-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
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


describe("ACT-CLINEMM-TWL-VERIFICATION-LIVENESS-01 / C1 — the recoverable-verification RED", () => {
	it("R1 RED — a settled `unverified` verdict on a VALID, ADMISSIBLE condition is classified as an un-adjudicable dead end", async () => {
		const sessionId = "SESSION-TWL-VL-C1-01"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: "C1 adversarial RED: does a recoverable verification get misclassified as a dead end?",
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		// A VALID, ATOMIC host-verification condition naming an INITIALLY
		// ABSENT artifact INSIDE the authorized workspace scope. The condition
		// is admitted (the canonical directory that WOULD contain it is inside
		// the authority, so a FUTURE artifact is admissible), the authority is
		// never revoked, and the artifact is simply not there yet.
		const artifact = join(workspace, "not-yet-produced.txt")
		expect(existsSync(artifact)).toBe(false)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// The committed obligation really IS a host-verification obligation.
		const committed = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(committed?.assuranceRequirement).toBe("host_verification")

		// Request verification. The host OBSERVES the condition and answers
		// NEGATIVELY because the artifact is absent — a settled `unverified`
		// receipt with NO pending request afterwards.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const settled = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(settled?.pendingRequestRevision).toBeNull()
		expect(settled?.receipts.at(-1)?.verdict).toBe("unverified")

		// THE RED: the classifier declares this RECOVERABLE obligation
		// un-adjudicable — the same class the W1 incident's revoked-authority
		// obligation belongs to.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.unadjudicableItemIds).toContain(ITEM)
		expect(observation?.allOutstandingUndischargeable).toBe(true)
		// The INCUMBENT blocked class is NOT what established it: nothing is
		// blocked here, so the new class is the whole basis of the dead end.
		expect(observation?.allOutstandingBlocked).toBe(false)
		expect(observation?.blockedItemIds).toEqual([])
	})


	it("R2 RED — creating the artifact (the authorized recovery action) makes the NEXT verification SUCCEED", async () => {
		const sessionId = "SESSION-TWL-VL-C1-02"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: "C1 adversarial RED: is a settled negative verdict really unrecoverable?",
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		const artifact = join(workspace, "recoverable.txt")
		expect(existsSync(artifact)).toBe(false)

		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")

		// The first verification is NEGATIVE: the artifact is absent.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		expect(binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)?.receipts.at(-1)?.verdict).toBe(
			"unverified",
		)

		// THE AUTHORIZED RECOVERY ACTION: the run produces the artifact it
		// promised. Nothing about the authority changed — only the world.
		writeFileSync(artifact, "EVIDENCE-V1\n")

		// The NEXT verification SUCCEEDS. So the settled negative verdict did
		// NOT establish an undischargeable obligation: the condition was
		// dischargeable the whole time, and the dead-end classification of R1
		// was FALSE.
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")
		const recovered = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(recovered?.state).toBe("verified")
		expect(recovered?.receipts.at(-1)?.verdict).toBe("verified")

		// And with the obligation settled, no dead end remains.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.allOutstandingUndischargeable).toBe(false)
	})

	it("R4 PROBE — which verdict values actually REACH the W1 un-adjudicable class", async () => {
		// The Elm kernel (Transition.elm `consumeVerification`) maps the verdicts
		// to STATES:
		//   VerdictUnverified -> InProgress,  pendingRequestRevision = Nothing
		//   VerdictUnavailable -> AwaitingVerification, pendingRequestRevision RETAINED
		// The W1 predicate requires `pendingRequestRevision === null`, so the
		// `unavailable` branch can only be reached by a receipt that does NOT go
		// through the kernel's own state mapping. This probe establishes WHICH
		// verdict actually reaches the class, from committed state only.
		const sessionId = "SESSION-TWL-VL-C1-04"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: "C1 probe: which verdicts reach the un-adjudicable class?",
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		const artifact = join(workspace, "probe.txt")
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")

		const settled = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		// The settled NEGATIVE verdict, with the state the kernel assigned.
		expect(settled?.receipts.at(-1)?.verdict).toBe("unverified")
		expect(settled?.state).toBe("in_progress")
		expect(settled?.pendingRequestRevision).toBeNull()

		// So the W1 class is reached through the `unverified` branch — the
		// branch C1.1 proved is RECOVERABLE.
		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation?.unadjudicableItemIds).toContain(ITEM)
	})

	it("R3 RED — the classifier failure is DISTINGUISHABLE from actual runtime termination", async () => {
		// The PRODUCTION decision function, fed the PRODUCTION observation.
		// The termination the classifier WOULD authorise is asserted here as a
		// decision — this fixture never starts a runtime, so no runtime
		// termination can be confused with the classifier's verdict.
		process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END = "1"
		const sessionId = "SESSION-TWL-VL-C1-03"
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: "C1 adversarial RED: is the classifier verdict a runtime termination?",
			completionCondition: null,
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(sessionId)

		const artifact = join(workspace, "classifier-only.txt")
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the obligation under test", verificationCondition: `exists:${artifact}` },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.selectItem(ITEM)).kind).toBe("committed")
		expect((await binding.coordinator.verifyItem(ITEM)).kind).toBe("committed")

		const observation = observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
		expect(observation).not.toBeNull()

		// The production DECISION, over a synthetic completion hold. This is a
		// CLASSIFIER verdict — it says what the seam WOULD do. It is NOT a
		// runtime termination, and this file asserts no runtime termination
		// occurred.
		const decision = decideCompletionHoldDeadEnd({ hold: "twl:completion_hold", deadEnd: observation })
		expect(decision.terminate).toBe(true)
		expect(decision.reason.startsWith("twl_completion_hold_dead_end:")).toBe(true)

		// The obligation is STILL outstanding and STILL unverified: the
		// classifier verdict neither verifies, attests nor completes anything.
		const committed = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(committed?.state).not.toBe("verified")
		expect(committed?.state).not.toBe("attested")
		expect(committed?.state).not.toBe("withdrawn")
	})
})

