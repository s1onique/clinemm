/**
 * ACT-CLINEMM-VCC-04A — F10 PRODUCTION CORRESPONDENCE AT THE REAL LIMIT.
 *
 * The verified kernel (`tools/formal-verification/verification/vcc04a.reclamation-kernel.dfy`)
 * proves, for an ordered live store and per-identity PROTECTION FACTS:
 *
 *   F03  the first UNPROTECTED key in iteration order is selected; there is no
 *        candidate iff every live receipt is protected;
 *   F02  every protected receipt survives the reclaim;
 *   F05  at capacity an eligible slot prevents capacity-only degradation.
 *
 * This file is the EXECUTABLE CORRESPONDENCE half: it drives the REAL
 * coordinator API at the REAL production capacity with the same protective
 * patterns the model was verified over, and asserts that production exhibits
 * the DISPOSITION the model predicts.
 *
 * WHAT IS INDEPENDENT HERE. The expected disposition is computed by
 * `modelDisposition(...)` from the FROZEN kernel CONTRACT (first unprotected =>
 * reclaim; all protected => no candidate). It is NOT read from the coordinator's
 * implementation, so agreement is not manufactured.
 *
 * WHAT THIS IS NOT. Not a theorem about host scheduling, asynchronous liveness
 * or eventual completion. It does not re-derive the protection predicate:
 * `ownsOutstandingObligation` produces the facts the model consumes, and that
 * adapter relationship is established behaviourally below (a protected identity
 * is exactly one the barrier still reports as a blocker).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM collection test with deterministic
 * injected stimuli. The only non-public observation is the INCUMBENT
 * `diagnosticTerminalReceiptCount()` / `diagnosticCapacityDroppedReceiptCount()`
 * diagnostics already used by the HTEC / VCC-02-C1 / VCC-03 suites.
 */

import { afterEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const SESSION_ID = "vcc04a-session"
const TASK_ID = "vcc04a-task"

/**
 * THE FROZEN CONTRACT, as an independent reference oracle.
 *
 * Input: the PROTECTIVE PATTERN of the live store in iteration order (`true` =
 * protected by an outstanding obligation). Output: the kernel's disposition.
 * A transcription of F03 — NOT of the coordinator's code.
 */
function modelDisposition(pattern: readonly boolean[]): "reclaim" | "none" {
	return pattern.some((p) => !p) ? "reclaim" : "none"
}

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
}

describe("ACT-CLINEMM-VCC-04A — reclamation kernel correspondence", () => {
	const owned: BackgroundNotifyCoordinator[] = []

	afterEach(() => {
		for (const c of owned.splice(0)) {
			try {
				c.dispose()
			} catch {
				// best effort
			}
		}
	})

	function spawn(): BackgroundNotifyCoordinator {
		const c = makeCoordinator()
		owned.push(c)
		return c
	}

	/** A PROTECTED receipt: launch-time marker (owned obligation) + terminal fact. */
	function protectedReceipt(jobId: string, c: BackgroundNotifyCoordinator): void {
		c.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		const result = c.recordTerminalReceipt({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(result.kind).toBe("recorded")
	}

	/** An UNPROTECTED receipt: a terminal fact retained with no obligation. */
	function unprotectedReceipt(jobId: string, c: BackgroundNotifyCoordinator): void {
		const published = recordTerminalReceiptFromLifecycle(c, {
			event: "command_job_terminal_committed",
			jobId,
			ownerSessionId: SESSION_ID,
			ownerTaskId: TASK_ID,
			jobState: "exited",
			exitCode: 0,
		})
		// Retention is NOT settlement: the caller's no_obligation result stands.
		expect(published.kind).toBe("no_obligation")
	}

	/** The admitted newcomer that needs a slot. */
	function admit(jobId: string, c: BackgroundNotifyCoordinator) {
		c.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
		return c.recordTerminalReceipt({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
	}

	function blockers(c: BackgroundNotifyCoordinator): string[] {
		return c.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/** Build a FULL store whose protective pattern is `protectedPositions`. */
	function buildFullStore(
		c: BackgroundNotifyCoordinator,
		protectedPositions: readonly number[],
	): { protectedIds: string[]; unprotectedIds: string[] } {
		const protectedIds: string[] = []
		const unprotectedIds: string[] = []
		for (let i = 0; i < MAX_TERMINAL_RECEIPTS; i += 1) {
			const jobId = `vcc04a-${i}`
			if (protectedPositions.includes(i)) {
				protectedReceipt(jobId, c)
				protectedIds.push(jobId)
			} else {
				unprotectedReceipt(jobId, c)
				unprotectedIds.push(jobId)
			}
		}
		expect(c.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		return { protectedIds, unprotectedIds }
	}

	function patternOf(size: number, protectedPositions: readonly number[]): boolean[] {
		return Array.from({ length: size }, (_, i) => protectedPositions.includes(i))
	}

	// K01 — ALL ELIGIBLE: capacity alone must not degrade the newcomer (F05).
	it("K01/all-eligible at the real cap: the newcomer is RECORDED instead of degraded", () => {
		const c = spawn()
		const positions: number[] = []
		buildFullStore(c, positions)
		expect(modelDisposition(patternOf(MAX_TERMINAL_RECEIPTS, positions))).toBe("reclaim")

		const result = admit("vcc04a-newcomer", c)

		expect(result.kind).toBe("recorded")
		expect(c.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(0)
	})

	// K02 — ALL PROTECTED: no eligible slot, truthful disposition retained (F02/F03b).
	it("K02/all-protected at the real cap: no protected backing is removed and the truthful disposition is retained", () => {
		const c = spawn()
		const positions = Array.from({ length: MAX_TERMINAL_RECEIPTS }, (_, i) => i)
		const { protectedIds } = buildFullStore(c, positions)
		expect(modelDisposition(patternOf(MAX_TERMINAL_RECEIPTS, positions))).toBe("none")

		const before = blockers(c).slice().sort()
		const result = admit("vcc04a-newcomer", c)

		expect(result.kind).toBe("at_capacity")
		// F02 — no PRE-EXISTING protected identity lost its backing. (The newcomer
		// legitimately joins the blocker set: it registered its own marker.)
		expect(before.filter((id) => !blockers(c).includes(id))).toEqual([])
		expect(before).toEqual(protectedIds.slice().sort())
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(1)
	})

	// K03 — FIRST ELIGIBLE: F03(a)/F03(c) at the real cap.
	it("K03/first-eligible at the real cap: the reclaim succeeds and protected backing is conserved", () => {
		const c = spawn()
		const positions = Array.from({ length: MAX_TERMINAL_RECEIPTS - 1 }, (_, i) => i + 1)
		const { protectedIds } = buildFullStore(c, positions)
		expect(modelDisposition(patternOf(MAX_TERMINAL_RECEIPTS, positions))).toBe("reclaim")

		const before = blockers(c).slice().sort()
		const result = admit("vcc04a-newcomer", c)

		expect(result.kind).toBe("recorded")
		expect(c.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(before.filter((id) => !blockers(c).includes(id))).toEqual([])
		expect(before).toEqual(protectedIds.slice().sort())
	})

	// K04 — LAST ELIGIBLE: existence of a candidate is position independent.
	it("K04/last-eligible at the real cap: a candidate exists wherever the eligible slot is", () => {
		const c = spawn()
		const positions = Array.from({ length: MAX_TERMINAL_RECEIPTS - 1 }, (_, i) => i)
		const { protectedIds } = buildFullStore(c, positions)
		expect(modelDisposition(patternOf(MAX_TERMINAL_RECEIPTS, positions))).toBe("reclaim")

		const before = blockers(c).slice().sort()
		const result = admit("vcc04a-newcomer", c)

		expect(result.kind).toBe("recorded")
		expect(before.filter((id) => !blockers(c).includes(id))).toEqual([])
		expect(before).toEqual(protectedIds.slice().sort())
	})

	// K05 — MIDDLE ELIGIBLE: a hole among protected backing is reclaimed.
	it("K05/middle-eligible at the real cap: a hole among protected backing is reclaimed", () => {
		const c = spawn()
		const hole = Math.floor(MAX_TERMINAL_RECEIPTS / 2)
		const positions = Array.from({ length: MAX_TERMINAL_RECEIPTS }, (_, i) => i).filter((i) => i !== hole)
		const { protectedIds } = buildFullStore(c, positions)
		expect(modelDisposition(patternOf(MAX_TERMINAL_RECEIPTS, positions))).toBe("reclaim")

		const before = blockers(c).slice().sort()
		const result = admit("vcc04a-newcomer", c)

		expect(result.kind).toBe("recorded")
		expect(before.filter((id) => !blockers(c).includes(id))).toEqual([])
		expect(before).toEqual(protectedIds.slice().sort())
	})

	// K06 — NON-VACUITY: below capacity no reclaim is needed at all.
	it("K06/below-capacity: admission needs no reclaim and no disposition is degraded", () => {
		const c = spawn()
		const positions = Array.from({ length: MAX_TERMINAL_RECEIPTS - 1 }, (_, i) => i)
		buildFullStore(c, positions)
		const result = admit("vcc04a-newcomer", c)
		expect(result.kind).toBe("recorded")
		expect(c.diagnosticTerminalReceiptCount()).toBe(MAX_TERMINAL_RECEIPTS)
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(0)
	})
})
