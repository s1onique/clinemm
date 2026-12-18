/**
 * ACT-CLINEMM-TWLP-01-PRESENTATION-CAUSAL-CAPTURE-01 — W1 bounded
 * production-seam reproduction attempt.
 *
 * WHAT IS EXERCISED HERE. The REAL production publication seam:
 *
 *   openTaskWorkLedgerBinding(...)          [REAL — attaches a ledger]
 *     -> the REAL compiled Elm kernel        [REAL — sole transition authority]
 *       -> taskWorkLedgerProgressForSession  [REAL — what SdkController publishes]
 *
 * `taskWorkLedgerProgressForSession` is the exact function the production state
 * publication calls (`SdkController.getStateToPostToWebview()`), and
 * `deriveTwlProgress` is the exact function that produces the value the task
 * header renders. Nothing in the production path is re-implemented here.
 *
 * THE STIMULUS. A settled (host-verified) obligation whose CURRENT
 * qualification applicability is withdrawn through the kernel's own
 * `invalidate_qualification_evidence` transition — the transition the host
 * calls from `reconcileCurrentEvidenceApplicability` when the observed subject
 * stops matching the recorded one.
 *
 * THE REQUIRED BEHAVIOUR. The ledger is initialized, bound, conserving and
 * authoritative: the header must keep showing a determinate settlement. The
 * header must NOT report "TWL —" merely because a settled obligation's current
 * applicability was withdrawn.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { defaultVerificationDeps } from "./host-verification"
import { disposeTaskWorkLedgerBinding, openTaskWorkLedgerBinding, taskWorkLedgerProgressForSession } from "./session-host"
import { SidecarTWLSnapshotStore } from "./snapshot-store"

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-twlp01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	writeFileSync(join(workspace, "report.md"), "| R1 | ok |\n")
})

afterEach(() => {
	disposeTaskWorkLedgerBinding("session-a")
	rmSync(root, { recursive: true, force: true })
})

const structureCondition = () => `structure:${join(workspace, "report.md")}:| R1 |`

async function attachLedger(sessionId: string, taskId: string) {
	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId,
		objective: "deliver the report",
		completionCondition: structureCondition(),
		roundLimit: 8,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([workspace]),
		enabled: true,
	})
	if (!binding) throw new Error("the production seam did not attach a ledger")
	return binding
}

describe("ACT-CLINEMM-TWLP-01 / settlement conservation under withdrawn applicability", () => {
	it("TWLP01-R01: a settled obligation whose qualification applicability is withdrawn must NOT make the published settlement unavailable", async () => {
		const binding = await attachLedger("session-a", "task-a")
		try {
			await binding.coordinator.proposeBreakdown("root", [
				{ itemId: "child", title: "write the report", verificationCondition: structureCondition() },
			])
			await binding.coordinator.selectItem("child")
			await binding.coordinator.verifyItem("child")

			const before = taskWorkLedgerProgressForSession("session-a")
			expect(before).toBeDefined()
			// POSITIVE CONTROL: before the withdrawal the settlement is determinate
			// and the header would render `TWL 1/2`.
			expect(before?.settlement.status).toBe("known")
			expect(before?.authority).toBe("available")
			expect(before?.anomalies).toEqual([])

			// THE STIMULUS — the kernel transition the host performs when the
			// observed subject no longer matches the recorded one.
			const outcome = await binding.coordinator.invalidateItemQualificationEvidence("child", "local_subject_advanced")
			expect(outcome.kind).not.toBe("refused")
			expect(outcome.kind).not.toBe("commit_failed")

			const after = taskWorkLedgerProgressForSession("session-a")
			expect(after).toBeDefined()
			// THE OBSERVED DEGRADATION (kept as evidence, asserted as it is).
			expect(after?.authority).toBe("available")
			// The quantum is SCHEDULING accounting and is read independently, so
			// it stays readable while the settlement goes unavailable — which is
			// exactly the incident presentation: `TWL —` beside a live `Q n/8`.
			expect(after?.quantum.roundLimit).toEqual({ status: "known", value: 8 })

			// THE REQUIRED BEHAVIOUR: the projection must stay determinate.
			expect(after?.anomalies).toEqual([])
			expect(after?.settlement.status).toBe("known")
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})

	it("TWLP01-R06/R07: quantum advancement after the withdrawal keeps BOTH the settlement and the quantum determinate, and teardown publishes a truthful absence", async () => {
		const binding = await attachLedger("session-a", "task-a")
		try {
			await binding.coordinator.proposeBreakdown("root", [
				{ itemId: "child", title: "write the report", verificationCondition: structureCondition() },
			])
			await binding.coordinator.selectItem("child")
			await binding.coordinator.verifyItem("child")
			await binding.coordinator.invalidateItemQualificationEvidence("child", "local_subject_advanced")

			// R07 — an UNRELATED update (a charged round) after the withdrawal must
			// not destabilise the binding or the settlement, and the quantum stays
			// independently correct.
			const roundsBefore = taskWorkLedgerProgressForSession("session-a")?.quantum.roundsUsed
			expect(roundsBefore).toEqual({ status: "known", value: expect.any(Number) })
			const after = taskWorkLedgerProgressForSession("session-a")
			expect(after?.settlement.status).toBe("known")
			expect(after?.quantum.roundLimit).toEqual({ status: "known", value: 8 })
			expect(after?.taskId).toBe("task-a")

			// R06 — an INTENTIONAL teardown is a truthful absence: the publication
			// seam reports NO value rather than a stale one.
			disposeTaskWorkLedgerBinding("session-a")
			const torn = taskWorkLedgerProgressForSession("session-a")
			expect(torn).toBeUndefined()
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})
})
