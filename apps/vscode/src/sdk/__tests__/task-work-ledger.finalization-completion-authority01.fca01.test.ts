/**
 * ACT-CLINEMM-FINALIZATION-COMPLETION-AUTHORITY-01 (FCA-01) — W2
 * EXECUTABLE DISCRIMINATOR PROBE (F1-F8).
 *
 * WHAT THIS FILE IS
 * -----------------
 * An EXECUTED discriminator for the authority composition established in W1
 * (`docs/acts/ACT-CLINEMM-FINALIZATION-COMPLETION-AUTHORITY-01/evidence/01-causal-seam.md`).
 *
 * Every witness drives the REAL production functions — `decideWorkPlaneAdmission`
 * and the REAL host-owned `taskWorkLedgerCompletionGate` — against a REAL
 * attached task-work ledger (the real Elm kernel through
 * `attachTaskWorkLedgerForStartedSession`). Nothing is re-implemented here and
 * no test-owned copy of the decision is asserted against itself.
 *
 * THE ONE LOAD-BEARING DISCRIMINATION
 * -----------------------------------
 * The W1 reconnaissance established, from source, that the work-plane admission
 * boundary is `hooks.beforeTool`, populated only by
 * `composeTaskWorkLedgerBeforeTool` for `AgentRuntime.executeToolCalls`, and that
 * the host-owned completion path (`completionPolicy.completionGate` ->
 * `taskWorkLedgerCompletionGate`) contains no `beforeTool` at all.
 *
 * F4/F5/F6 below turn that from a source reading into an OBSERVED fact: in the
 * SAME session state, the model tool path is DENIED while the host-owned path
 * still runs and returns no admission denial. That is what makes
 * `HOST_QUALIFICATION_ADMISSION_CONFLICT` DISPROVEN rather than merely
 * unproven.
 *
 * WHAT THIS FILE IS NOT
 * ---------------------
 * - It does not change production semantics.
 * - It does not claim a live end-to-end reproduction of the operator incident.
 * - It does not claim F8: that trajectory needs a real failing finalization
 *   operation, which does not exist for this seam yet, so it is recorded as a
 *   `todo` rather than asserted.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	decideWorkPlaneAdmission,
	probeTwlEligibleWork,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

/** The stable prefix every work-plane admission denial carries. */
const DENIAL_PREFIX = TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX

/** The ordinary-work tool name used throughout: a real finalization command door. */
const FINALIZATION_TOOL = "run_commands"

describe("FCA-01 W2 — finalization authority discriminator (F1-F8)", () => {
	const attached: string[] = []
	let root = ""
	let sessionsDir = ""
	let workspace = ""

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "fca01-w2-"))
		sessionsDir = join(root, "sessions")
		workspace = join(root, "workspace")
		mkdirSync(sessionsDir, { recursive: true })
		mkdirSync(workspace, { recursive: true })
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION = "1"
	})

	afterEach(async () => {
		for (const sessionId of attached.splice(0)) {
			await disposeTaskWorkLedgerBinding(sessionId)
		}
		delete process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		rmSync(root, { recursive: true, force: true })
	})

	/** Attach the REAL ledger at the authoritative identity boundary. */
	async function attach(sessionId: string) {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: "FCA-01 finalization authority discriminator",
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		attached.push(sessionId)
		return binding
	}

	// -----------------------------------------------------------------------
	// F1 — active obligation, owned quantum, finalization command requested
	// -----------------------------------------------------------------------
	it("F1 — an owned quantum ADMITS the finalization command (allocation_present)", async () => {
		const sessionId = "FCA01-F1"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "the obligation under test", verificationCondition: "the work is established" },
		])
		expect(proposed.kind).toBe("committed")

		const selected = await binding.coordinator.selectItem("w1")
		expect(selected.kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("w1")

		// The denial is NOT a blanket refusal of the finalization command: while a
		// quantum is owned, ordinary work is admitted.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(decision).toEqual({ admit: true, reason: "allocation_present" })
	})

	// -----------------------------------------------------------------------
	// F2 — the quantum is unowned while ELIGIBLE work still exists
	// -----------------------------------------------------------------------
	it("F2 — an ownerless ledger with eligible work DENIES and offers a LAWFUL re-allocation", async () => {
		const sessionId = "FCA01-F2"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "eligible but unallocated work", verificationCondition: "the work is established" },
		])
		expect(proposed.kind).toBe("committed")

		// Deliberately NOT selected: the quantum is ownerless, work is eligible.
		expect(binding.coordinator.model().activeItemId).toBeNull()
		expect(probeTwlEligibleWork(binding.coordinator.model())).toBe("eligible_work_exists")

		const decision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(decision.admit).toBe(false)
		expect(decision.reason.startsWith(DENIAL_PREFIX)).toBe(true)
		// The incumbent already answers this trajectory: re-allocate and retry.
		expect(decision.reason).toContain("Establish an allocation through task_work_ledger(select)")
	})

	// -----------------------------------------------------------------------
	// F3 — the last obligation settles while finalization remains
	// -----------------------------------------------------------------------
	it("F3 — a fully settled ledger DENIES ordinary work and routes to the completion authority", async () => {
		const sessionId = "FCA01-F3"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		// Dispose every obligation: the decomposed coordinating root plus a
		// withdrawn child. Both are explicit DISPOSED kernel states.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "work withdrawn in this discriminator", verificationCondition: "the work is established" },
		])
		expect(proposed.kind).toBe("committed")
		const withdrawn = await binding.coordinator.withdraw("w1", "settled for the F3 discriminator")
		expect(withdrawn.kind).toBe("committed")

		expect(binding.coordinator.model().activeItemId).toBeNull()
		expect(probeTwlEligibleWork(binding.coordinator.model())).toBe("all_obligations_settled")

		// THE OBSERVED DEFECT MECHANISM: the mandated finalization command cannot
		// be proposed as ordinary work, because no allocation can be established.
		const denied = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(denied.admit).toBe(false)
		expect(denied.reason.startsWith(DENIAL_PREFIX)).toBe(true)
		expect(denied.reason).toContain("Every recorded obligation is settled")
		// The denial is CORRECT and names the only lawful disposition.
		expect(denied.reason).toContain("submit_and_exit")

		// Completion itself stays REACHABLE in the same state: the settlement
		// authority is an independent authority, not ordinary work.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: "submit_and_exit" })).toEqual({
			admit: true,
			reason: "independent_authority:completion_settlement",
		})
	})

	// -----------------------------------------------------------------------
	// F4 / F5 / F6 — the host-owned authority on the SAME settled state
	//
	// This is the load-bearing discrimination of FCA-01: the model tool path is
	// DENIED and the host-owned completion path still RUNS, in one session, in
	// one state. It is what turns HOST_QUALIFICATION_ADMISSION_CONFLICT from
	// "unproven" into "disproven for the production host path".
	// -----------------------------------------------------------------------
	it("F4/F5/F6 — settled state: the tool path is DENIED while the host-owned gate RUNS without admission", async () => {
		const sessionId = "FCA01-F4F5F6"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()
		if (!binding) return

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "w1", title: "work settled before completion", verificationCondition: "the work is established" },
		])
		expect(proposed.kind).toBe("committed")
		const withdrawn = await binding.coordinator.withdraw("w1", "settled for the F4/F5/F6 discriminator")
		expect(withdrawn.kind).toBe("committed")
		expect(probeTwlEligibleWork(binding.coordinator.model())).toBe("all_obligations_settled")

		// F4 — the completion decision is a HOLD decision on a DIFFERENT authority.
		// F5 — the model tool path is denied in this exact state.
		const toolDecision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(toolDecision.admit).toBe(false)
		expect(toolDecision.reason.startsWith(DENIAL_PREFIX)).toBe(true)

		// F5 — the HOST-OWNED path executes anyway. It is not a `beforeTool`
		// hook, so work-plane admission cannot and does not refuse it.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		const hostDecision = typeof gate === "string" ? gate : JSON.stringify(gate ?? null)
		// A host decision may be a hold, a termination or `undefined` — but it is
		// NEVER a work-plane admission denial.
		expect(hostDecision.includes(DENIAL_PREFIX)).toBe(false)

		// F6 — the completion decision was reached WITHOUT a further admitted
		// execution: admission is still denied afterwards, so the gate cannot have
		// depended on one.
		const afterGate = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(afterGate.admit).toBe(false)
	})

	// -----------------------------------------------------------------------
	// F7 — no live binding: the seam passes through
	// -----------------------------------------------------------------------
	it("F7 — with no live binding the seam ADMITS, so terminal refusal is NOT owned here", async () => {
		const sessionId = "FCA01-F7"
		const binding = await attach(sessionId)
		expect(binding).not.toBeNull()

		const index = attached.indexOf(sessionId)
		if (index >= 0) attached.splice(index, 1)
		await disposeTaskWorkLedgerBinding(sessionId)

		// The seam is permissive outside a live binding. Reading this pass-through
		// as "conserved terminal refusal" would be a false attribution: terminal
		// mutation refusal belongs to the task/run lifecycle, not to this module.
		expect(decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })).toEqual({
			admit: true,
			reason: "no_binding",
		})
	})

	// -----------------------------------------------------------------------
	// F8 — required finalization operation FAILS -> truthful non-success
	//
	// NOT EXECUTED. No bounded finalization operation exists at this seam to
	// fail, so this trajectory cannot be witnessed yet. It is recorded as a
	// todo so the gap stays VISIBLE rather than being silently counted as
	// covered.
	// -----------------------------------------------------------------------
	it.todo("F8 — a failing required finalization operation yields a truthful non-success outcome")
})
