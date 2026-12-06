/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) — W7 / OBLIGATIONS 3+4
 *
 * Proves the completion-hold prompt PREFERS the single bounded batch
 * observation (`command_status` + `{ "allOutstanding": true }`) for EVERY
 * multiple-result hold — not only the truncated-notice case — and that it
 * states the aggregate-semantics truth: the aggregate `ok: true` means the
 * batch ran, NOT that every individual observation succeeded.
 *
 * The single-result hold keeps the canonical per-job instruction.
 *
 * Deterministic. Zero provider inference.
 */
import { describe, expect, it } from "vitest"
import { formatCompletionContinuationPrompt } from "../background-notify-coordinator"

const SESSION = "session-hce01-w7"
const TASK = "task-hce01-w7"

function prompt(heldJobIds: string[]): string {
	return formatCompletionContinuationPrompt({
		heldJobIds,
		sessionId: SESSION,
		taskId: TASK,
		availableObservationMechanisms: ["command_status"],
		availableCompletionMechanisms: ["submit_and_exit"],
	})
}

describe("HCE-01 W7 — multi-result completion hold prefers the allOutstanding batch", () => {
	it("MULTIPLE held results (untracked/legacy path) → single allOutstanding batch + ok clarification", () => {
		const p = prompt(["j1", "j2", "j3"])
		expect(p).toContain("allOutstanding")
		expect(p).toContain("command_status")
		expect(p).toContain("Observe and settle ALL of them in ONE call")
		// Requirement 4: aggregate ok:true is not a per-result verdict.
		expect(p).toContain("the aggregate `ok: true` means the batch ran, NOT that every individual observation succeeded")
		// The per-job instruction is NOT emitted for a multi-result hold.
		expect(p).not.toContain("For each held jobId above, issue ONE")
	})

	it("SINGLE held result keeps the canonical per-job instruction (no batch)", () => {
		const p = prompt(["j1"])
		expect(p).toContain("For each held jobId above, issue ONE")
		expect(p).not.toContain("allOutstanding")
	})
})
