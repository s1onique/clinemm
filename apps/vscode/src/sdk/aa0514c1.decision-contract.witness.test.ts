/**
 * ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
 *
 * W3 — FOCUSED DECISION-CONTRACT WITNESS (bounded, no-spawn).
 * REAL_PRODUCTION_SEAM / SYNTHETIC_INERT fixtures. NOT LIVE.
 *
 * Drives the REAL incumbent governing seam (getCommandHostAuthorization ->
 * resolveSessionHostAuthorization -> evaluateCommandToolApproval) over INERT
 * synthetic opaque compound-shell fixtures in the four frozen source contexts.
 * No command is spawned, no approval event is forged, no policy input widened.
 * No historical command string is reproduced here.
 *
 * Contract asserted (mirrors the additive model aa0514c1.decision-contract.dfy):
 *   - an opaque compound composition under task-ALL cannot establish workspace
 *     resource authority -> conservative ASK (never promoted to ALLOW);
 *   - safe-only and manual contexts fall through to ASK for the same payloads;
 *   - parser readiness and legitimate intent do not confer authority;
 *   - an ASK decision never reports approved === true and never carries the
 *     executor-side Seatbelt obligation;
 *   - the frozen M01..M05 roster is conserved as five distinct keys.
 */

import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it } from "vitest"
import { evaluateCommandToolApproval, getCommandHostAuthorization } from "./sdk-tool-policies"
import { resolveSessionHostAuthorization } from "./session-auto-approval"

/** INERT synthetic opaque compound-shell payloads (no real host paths). */
const INERT_PAYLOADS: Array<{ key: string; command: string }> = [
	{ key: "M01", command: "cd /nonexistent-inert-a && printf inert-a" },
	{ key: "M02", command: "cd /nonexistent-inert-b && printf inert-b" },
	{ key: "M03", command: "cd /nonexistent-inert-c && printf inert-c" },
	{ key: "M04", command: "cd /nonexistent-inert-d && printf inert-d" },
	{ key: "M05", command: "cd /nonexistent-inert-e && printf inert-e" },
]

const ROSTER_KEYS = ["M01", "M02", "M03", "M04", "M05"] as const

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}
const manualSettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: false },
}

function baseAuth(settings: AutoApprovalSettings) {
	return getCommandHostAuthorization("run_commands", settings)
}

function evaluate(command: string, hostAuth: unknown) {
	return evaluateCommandToolApproval({ command, requires_approval: false }, hostAuth as never)
}

describe("AA-05-14-C1 — decision contract witness (no-spawn, inert fixtures)", () => {
	it("conserves the frozen M01..M05 roster as five distinct keys", () => {
		expect(INERT_PAYLOADS.map((p) => p.key)).toEqual([...ROSTER_KEYS])
		expect(new Set(INERT_PAYLOADS.map((p) => p.key)).size).toBe(5)
	})

	it("task-ALL keeps an opaque compound composition at conservative ASK (never ALLOW)", () => {
		const safeBase = baseAuth(safeOnlySettings)
		const sessionAll = resolveSessionHostAuthorization(safeBase, "all")
		expect(sessionAll).toBeDefined()
		for (const { command } of INERT_PAYLOADS) {
			const evaluated = evaluate(command, sessionAll)
			expect(evaluated.decision.kind).toBe("ask")
			expect(evaluated.approved).toBe(false)
			expect(evaluated.mandatorySeatbeltExecution).toBe(false)
			expect(String(evaluated.decision.source)).toBe("host_mode_all_opaque_authority_indeterminate")
		}
	})

	it("safe-only and manual contexts fall through to ASK for the same inert payloads", () => {
		for (const { command } of INERT_PAYLOADS) {
			const safe = evaluate(command, baseAuth(safeOnlySettings))
			expect(safe.decision.kind).toBe("ask")
			expect(safe.approved).toBe(false)

			const manual = evaluate(command, baseAuth(manualSettings))
			expect(manual.decision.kind).toBe("ask")
			expect(manual.approved).toBe(false)
		}
	})

	it("an ASK decision never admits and never carries the Seatbelt obligation", () => {
		const safeBase = baseAuth(safeOnlySettings)
		for (const hostAuth of [safeBase, resolveSessionHostAuthorization(safeBase, "all")]) {
			for (const { command } of INERT_PAYLOADS) {
				const evaluated = evaluate(command, hostAuth)
				if (evaluated.decision.kind === "ask") {
					expect(evaluated.approved).toBe(false)
					expect(evaluated.mandatorySeatbeltExecution).toBe(false)
				}
			}
		}
	})
})
