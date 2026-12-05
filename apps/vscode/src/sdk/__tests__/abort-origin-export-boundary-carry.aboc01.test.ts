/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the EXPORT-BOUNDARY witness.
 *
 * THE DEFECT THIS WITNESSES
 * -------------------------
 * The runtime already PRODUCED and RETAINED the abort origin (the
 * `run_abort_requested` record carries `payload.abortOrigin`, and the
 * retention layer keeps it as `attribution.abortOrigin`), but the
 * INCIDENT-EXPORT boundary DROPPED it: `projectMbtPayload()` copies only
 * closed-vocabulary string facts, and `abortOrigin` / `terminalPath` /
 * `status` were not on any vocabulary. An exported incident could therefore
 * say "the run aborted" but never "WHO aborted it".
 *
 * BEFORE THE CHANGE: projectMbtPayload({abortOrigin, terminalPath, status})
 * returned {}.
 *
 * THE THREE FACTS STAY DISTINCT
 * -----------------------------
 *   - OCCURRENCE — `status` (the run terminated abnormally).
 *   - ORIGIN     — `abortOrigin` (who requested the termination).
 *   - CAUSE      — `abortReason`, a bounded, secret-scrubbed free-form
 *                  string. It is NOT exported: a free-form string is the
 *                  one shape that can carry content, so it stays dropped
 *                  and the origin remains the exportable classification.
 *
 * NO RECOVERY AUTHORIZATION IS CLAIMED HERE: this file says nothing about
 * whether a successor may be dispatched.
 */
import { describe, expect, it } from "vitest"
import { projectMbtPayload, projectMbtRecord } from "@/sdk/incident-evidence-mbt-facts"

describe("ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — incident export boundary", () => {
	it("carries the abort origin, the terminal path and the terminal status", () => {
		const projected = projectMbtPayload({
			abortOrigin: "explicit_abort_request",
			terminalPath: "observed_cancellation",
			status: "aborted",
		})

		// OCCURRENCE.
		expect(projected.status).toBe("aborted")
		// ORIGIN.
		expect(projected.abortOrigin).toBe("explicit_abort_request")
		// The terminal PATH, which is what separates an explicit
		// cancellation from a runtime-initiated controlled stop.
		expect(projected.terminalPath).toBe("observed_cancellation")
	})

	it("distinguishes an operator abort from a runtime-initiated one", () => {
		const operator = projectMbtPayload({
			abortOrigin: "explicit_abort_request",
			terminalPath: "observed_cancellation",
			status: "aborted",
		})
		const runtime = projectMbtPayload({
			abortOrigin: "runtime_controlled_stop",
			terminalPath: "controlled_stop",
			status: "aborted",
		})

		// SAME terminal status, DIFFERENT origin: the exported incident can
		// now tell "the operator stopped it" from "the runtime stopped it".
		expect(operator.status).toBe(runtime.status)
		expect(operator.abortOrigin).not.toBe(runtime.abortOrigin)
		expect(operator.terminalPath).not.toBe(runtime.terminalPath)
	})

	it("drops an origin outside the closed vocabulary instead of coercing it", () => {
		const projected = projectMbtPayload({
			abortOrigin: "something_the_runtime_never_declares",
			terminalPath: "not_a_terminal_path",
			status: "not_a_status",
		})
		expect(projected.abortOrigin).toBeUndefined()
		expect(projected.terminalPath).toBeUndefined()
		expect(projected.status).toBeUndefined()
	})

	it("keeps the free-form cause OUT of the export", () => {
		const projected = projectMbtPayload({
			abortOrigin: "explicit_abort_request",
			abortReason: "operator pressed stop",
			initiator: "agent_runtime",
		})
		// The classification is exported...
		expect(projected.abortOrigin).toBe("explicit_abort_request")
		// ...but the free-form reason and the component name are NOT: a
		// free-form string is the one shape that can carry content.
		expect(projected.abortReason).toBeUndefined()
		expect(projected.initiator).toBeUndefined()
	})

	it("carries the origin through the whole-record projection", () => {
		const projected = projectMbtRecord({
			seq: 7,
			event: "run_abort_requested",
			evidenceBoundary: "observed",
			sessionId: "session-abort-origin-01",
			runId: "run_abort_origin_01",
			payload: {
				abortOrigin: "explicit_abort_request",
				terminalPath: "observed_cancellation",
				status: "aborted",
			},
		})

		expect(projected.event).toBe("run_abort_requested")
		expect(projected.sessionId).toBe("session-abort-origin-01")
		const payload = projected.payload as Record<string, unknown>
		expect(payload.abortOrigin).toBe("explicit_abort_request")
		expect(payload.terminalPath).toBe("observed_cancellation")
		expect(payload.status).toBe("aborted")
	})
})
