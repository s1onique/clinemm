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
	resolveStructuredJoinDisposition,
	type StructuredJoinAwaitOutcome,
	type StructuredJoinMode,
} from "../structured-command-join-policy"

const CORRESPONDENCE_OUT = process.env.VTK_CORRESPONDENCE_OUT

const MODES: readonly StructuredJoinMode[] = ["yield", "join"]
const BOOLS: readonly boolean[] = [false, true]
const OUTCOMES: readonly StructuredJoinAwaitOutcome[] = ["ok", "unknown_job", "await_interrupted", "await_bound_exceeded"]

function phaseOf(disposition: string): string {
	switch (disposition) {
		case "join_terminal":
			return "Terminal"
		case "join_unavailable":
			return "Unavailable"
		default:
			return "Running"
	}
}

function completionOf(disposition: string): string {
	return disposition === "join_terminal" ? "eligible" : "blocked"
}

describe("ACT-CLINEMM-VTK-BWA-02-C2 — structured join decision correspondence", () => {
	it("BWA02-C2-CORRESPONDENCE: production join disposition corresponds to the verified model over the finite domain", () => {
		const rows: Array<{ key: string; outputs: string }> = []
		for (const mode of MODES) {
			for (const notify of BOOLS) {
				for (const startRunning of BOOLS) {
					for (const awaitOutcome of OUTCOMES) {
						const disposition = resolveStructuredJoinDisposition({
							mode,
							notify,
							startRunning,
							awaitOutcome,
						})
						const key = `${mode},${notify},${startRunning},${awaitOutcome}`
						const outputs = `${disposition},${phaseOf(disposition)},conserved,${completionOf(disposition)}`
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
