/**
 * ACT-CLINEMM-BJCC-05-C3 — Q3_REGISTERED_UNAVAILABLE_AUTHORITY.
 *
 * Replaces the predecessor's "no attached ledger" arm (the ACT rejects it: an
 * ABSENT authority is not an UNAVAILABLE one) and removes the misleading
 * `const forcedHoldAttempted = false; expect(forcedHoldAttempted).toBe(false)`
 * assertion — a test-owned constant can never witness production behaviour.
 *
 * HARNESS: the BJCC-02-C1 throwing-provider harness, reused.
 *   - `setOutstandingTerminalObservationProvider(...)` is the REAL registration
 *     seam; production registers it at `SdkController.ts:2369`.
 *   - `attachTaskWorkLedgerForStartedSession(...)` is the REAL ledger attach.
 *   - `taskWorkLedgerCompletionHold` / `taskWorkLedgerCompletionGate` are the
 *     REAL functions the runtime consults through `completionPolicy.completionGate`.
 *   - `BackgroundNotifyCoordinator.consumeNonNotifyTerminalObservation(...)` is
 *     the coordinator's OWN settlement operation used for valid recovery.
 * No retry framework is introduced.
 *
 * ASSERTED (executable, per clause):
 *   1. REPEATED HOLD while the registered authority is unreadable.
 *   2. NO SUCCESSFUL COMPLETION AUTHORIZATION while it is unreadable.
 *   3. CONTINUED HOLD while observation debt remains.
 *   4. RELEASE following valid recovery + settlement.
 *
 * PRODUCTION REACHABILITY IS CLASSIFIED SEPARATELY: the registered-authority
 * seam above is PRODUCTION_REACHABLE_REGISTERED_AUTHORITY; the branches guarded
 * by unexported module maps (`inFlight`, `requirement`,
 * `qualificationRevocationFailures`, `localQualificationFailures`) stay
 * PRODUCTION_REACHABILITY_UNESTABLISHED and are never forced here.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	taskWorkLedgerCompletionGate,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const SESSION_ID = "sess-bjcc05c3-q3-unavailable-authority"
const TASK_ID = "task-bjcc05c3-q3-unavailable-authority"
const JOB_ID = "cmd_bjcc05c3_q3_required_observation"

describe("ACT-CLINEMM-BJCC-05-C3 Q3 — registered unavailable observation authority", () => {
	let root = ""
	let sessionsDir = ""
	let workspace = ""
	let attached = false

	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
		CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	}

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "bjcc05c3-q3-"))
		sessionsDir = join(root, "sessions")
		workspace = join(root, "workspace")
		mkdirSync(sessionsDir, { recursive: true })
		mkdirSync(workspace, { recursive: true })
		process.env.HOME = root
		process.env.CLINE_DIR = join(root, ".cline")
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	})

	afterEach(() => {
		setOutstandingTerminalObservationProvider(undefined)
		if (attached) {
			try {
				disposeTaskWorkLedgerBinding(SESSION_ID)
			} catch {
				// a fixture that already failed closed must not mask the assertion
			}
			attached = false
		}
		rmSync(root, { recursive: true, force: true })
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
		else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
		if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
			delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		} else {
			process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
		}
	})

	async function attachLedger() {
		writeFileSync(join(workspace, "bjcc05c3-artifact.txt"), "bjcc05c3 deterministic artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "BJCC05C3: the registered unavailable-authority contract.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "bjcc05c3-artifact.txt")}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached = true
		return binding
	}

	async function driveLedgerTerminal(binding: Awaited<ReturnType<typeof attachLedger>>): Promise<void> {
		const coordinator = binding.coordinator
		const rootItemId = coordinator.model().items[0]?.itemId
		if (!rootItemId) throw new Error("the fixture requires a root obligation")
		const verified = await coordinator.verifyItem(rootItemId)
		if (verified.kind !== "committed") throw new Error(`the fixture requires a verified root, got ${verified.kind}`)
		const settled = await coordinator.evaluateCompletion()
		if (settled.kind !== "committed") {
			throw new Error(`the fixture requires a committed completion, got ${settled.kind}`)
		}
		const terminal = coordinator.model()
		expect(terminal.status.kind).toBe("terminal")
		expect(terminal.status.disposition).toBe("completed")
	}

	it("REPEATED HOLD / NO AUTHORIZATION / CONTINUED HOLD ON DEBT / RELEASE after valid settle", async () => {
		const notify = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
		try {
			// The required observation really is outstanding, and the authority
			// that reports it is REGISTERED but CONFIGURED-UNREADABLE.
			notify.recordNonNotifyTerminalObservation({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			let readable = false
			setOutstandingTerminalObservationProvider((sessionId) => {
				if (!readable) throw new Error("authority unreadable: simulated coordinator read failure")
				return notify.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
			})

			const binding = await attachLedger()
			await driveLedgerTerminal(binding)

			// (1) REPEATED HOLD while unavailable — the SAME read three times.
			const holds: string[] = []
			for (let attempt = 0; attempt < 3; attempt += 1) {
				const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
				expect(typeof hold).toBe("string")
				expect(hold).toContain("Completion is HELD")
				expect(hold).toContain("reason=provider_exception")
				holds.push(hold as string)
			}
			expect(new Set(holds).size).toBe(1)

			// (2) NO SUCCESSFUL COMPLETION AUTHORIZATION while unreadable.
			const gateWhileUnavailable = await taskWorkLedgerCompletionGate(SESSION_ID)
			expect(typeof gateWhileUnavailable).toBe("string")
			expect(gateWhileUnavailable).toContain("reason=provider_exception")

			// (3) CONTINUED HOLD while observation debt remains.
			readable = true
			expect(notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([JOB_ID])
			const holdWithDebt = await taskWorkLedgerCompletionHold(SESSION_ID)
			expect(typeof holdWithDebt).toBe("string")
			expect(holdWithDebt).toContain(JOB_ID)
			const gateWithDebt = await taskWorkLedgerCompletionGate(SESSION_ID)
			expect(typeof gateWithDebt).toBe("string")
			expect(gateWithDebt).toContain(JOB_ID)

			// (4) RELEASE following VALID recovery and SETTLEMENT.
			notify.consumeNonNotifyTerminalObservation({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(notify.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
			expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
			expect(await taskWorkLedgerCompletionGate(SESSION_ID)).toBeUndefined()
		} finally {
			notify.dispose()
		}
	})

	it("PRODUCTION_REACHABILITY: the absent authority is a DIFFERENT state from the unavailable one", async () => {
		// The registered-authority seam driven above is the production registration
		// seam (SdkController.ts:2369) => PRODUCTION_REACHABLE_REGISTERED_AUTHORITY.
		// The honest negative below preserves the OTHER state verbatim: with NO
		// provider and NO attached ledger the gate reports no ledger objection.
		setOutstandingTerminalObservationProvider(undefined)
		expect(await taskWorkLedgerCompletionHold("sess-bjcc05c3-q3-no-authority")).toBeUndefined()
		// The unexported module-map hold branches stay UNESTABLISHED (never forced).
	})
})
