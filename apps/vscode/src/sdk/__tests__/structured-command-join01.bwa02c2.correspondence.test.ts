/**
 * ACT-CLINEMM-VTK-BWA-02-C2 — PRODUCTION-SIDE CORRESPONDENCE DIFFERENTIAL.
 *
 * Drives the REAL production join-decision policy (`resolveStructuredJoinDisposition`
 * in `structured-command-join-policy.ts`, consumed by `createVscodeShellExecutor`)
 * over the complete finite normalized decision domain:
 *   mode (2) x notify (2) x startRunning (2) x awaitOutcome (4) = 32 cases.
 *
 * It emits one `inputs|outputs` row per case to `VTK_CORRESPONDENCE_OUT` — the
 * SAME stream shape the executed Dafny reference harness (`harness_bwa02_
 * correspondence.dfy`) prints, so the incumbent canonical gate can compare the
 * two streams case-key by case-key.
 */
import { writeFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
	isStructuredJoinAdmitted,
	resolveStructuredJoinDisposition,
	type StructuredJoinAwaitOutcome,
	type StructuredJoinMode,
} from "../structured-command-join-policy"

const CORRESPONDENCE_OUT = process.env.VTK_CORRESPONDENCE_OUT

const MODES: readonly StructuredJoinMode[] = ["yield", "join"]
const BOOLS: readonly boolean[] = [false, true]
const OUTCOMES: readonly StructuredJoinAwaitOutcome[] = ["ok", "unknown_job", "await_interrupted", "await_bound_exceeded"]

// ACT-CLINEMM-VTK-BWA-02-C3 (U02) BOUNDED PROJECTION CORRECTION. The four
// fields now mirror the corrected Dafny harness projection exactly:
//   field 0 path_class
//   field 1 phase_class  (Running is projected to neutral "Incumbent")
//   field 2 settled      (model IsSettled — replaces the literal "conserved")
//   field 3 local_continuation (model EnablesContinuation — LOCAL continuation
//           eligibility, NOT runtime completion eligibility)
// The real production guard `isStructuredJoinAdmitted` AND the production
// decision `resolveStructuredJoinDisposition` are both consumed here.

function pathClassOf(mode: StructuredJoinMode, notify: boolean, startRunning: boolean, disposition: string): string {
	if (disposition === "join_terminal") return "join_terminal"
	if (disposition === "join_unavailable") return "join_unavailable"
	if (!startRunning) return "incumbent_fast_terminal"
	if (notify) return "incumbent_detached"
	return "incumbent_yield_running"
}

function phaseClassOf(disposition: string): string {
	if (disposition === "join_terminal") return "Terminal"
	if (disposition === "join_unavailable") return "Unavailable"
	return "Incumbent"
}

function settledOf(disposition: string): string {
	return disposition === "join_terminal" || disposition === "join_unavailable" ? "settled" : "unsettled"
}

function localContinuationOf(disposition: string): string {
	return disposition === "join_terminal" ? "enabled" : "blocked"
}

describe("ACT-CLINEMM-VTK-BWA-02-C2 — structured join decision correspondence", () => {
	it("BWA02-C2-CORRESPONDENCE: production join disposition corresponds to the verified model over the finite domain", () => {
		const rows: Array<{ key: string; outputs: string }> = []
		for (const mode of MODES) {
			for (const notify of BOOLS) {
				for (const startRunning of BOOLS) {
					for (const awaitOutcome of OUTCOMES) {
						// Bind the REAL consuming guard AND decision (both are the
						// functions the production seam calls).
						const admitted = isStructuredJoinAdmitted({ mode, notify, startRunning })
						const disposition = resolveStructuredJoinDisposition({
							mode,
							notify,
							startRunning,
							awaitOutcome,
						})
						// The guard and the decision must agree: an admitted join
						// yields a join disposition; a non-admitted invocation takes
						// the neutral incumbent path.
						expect(admitted).toBe(disposition !== "not_joined")
						const key = `${mode},${notify},${startRunning},${awaitOutcome}`
						const outputs = `${pathClassOf(mode, notify, startRunning, disposition)},${phaseClassOf(disposition)},${settledOf(disposition)},${localContinuationOf(disposition)}`
						rows.push({ key, outputs })
					}
				}
			}
		}
		if (CORRESPONDENCE_OUT) {
			writeFileSync(CORRESPONDENCE_OUT, `${rows.map((r) => `${r.key}|${r.outputs}`).join("\n")}\n`, "utf8")
		}
		expect(rows).toHaveLength(32)
	})
})
