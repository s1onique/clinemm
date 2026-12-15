/**
 * ACT-CLINEMM-BJCC-02 — W4: THE FAIL-OPEN COMPLETION-BARRIER CANDIDATE (BJCC01-F4).
 *
 * THE CANDIDATE
 * -------------
 * `ownedOutstandingTerminalObservations`
 * (`apps/vscode/src/sdk/task-work-ledger/session-host.ts:2495-2505`) answers
 * the terminal-ledger completion gate. When the host-registered provider
 * THROWS, the `catch` returns `[]`:
 *
 *     } catch (error) {
 *         Logger.warn("[TWL] outstanding terminal observation provider failed:", error)
 *         return []
 *     }
 *
 * An empty answer means "nothing owned is outstanding", which RELEASES the
 * completion hold. If a required observation is genuinely outstanding while
 * the authority is UNREADABLE, that release is a fail-open: the host
 * interprets the inability to read its own obligation state as affirmative
 * evidence that completion is safe.
 *
 * THE FOUR AUTHORITY STATES (the ACT's required distinction)
 * ---------------------------------------------------------
 *   1. PROVIDER_NOT_CONFIGURED          — no provider registered.
 *   2. PROVIDER_CONFIGURED_AND_EMPTY    — provider answers "none outstanding".
 *   3. PROVIDER_CONFIGURED_AND_NONEMPTY — provider answers one required id.
 *   4. PROVIDER_CONFIGURED_BUT_FAILED   — provider THROWS.
 *
 * (1) and (2) are genuinely ABSENT authority and must keep releasing the hold
 * byte-for-byte (the incumbent contract the TCD01-07 witness pins). (3) must
 * hold. (4) is the candidate: UNAVAILABLE authority must not become
 * affirmative evidence that completion is safe.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM (real compiled Elm
 * task-work-ledger kernel through the real `taskWorkLedgerCompletionHold`
 * production gate). Only the provider body is substituted, because the
 * provider IS the authority under test.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	taskWorkLedgerCompletionHold,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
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

const SESSION_ID = "sess-bjcc02-f4"
const TASK_ID = "task-bjcc02-f4"
const JOB_ID = "cmd_bjcc02_f4_required"

describe("ACT-CLINEMM-BJCC-02 / W4 — the fail-open completion-barrier candidate", () => {
	let root = ""
	let sessionsDir = ""
	let workspace = ""
	const attached = new Set<string>()

	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
		CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	}

	beforeEach(() => {
		root = mkdtempSync(join(tmpdir(), "bjcc02-f4-"))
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
		// The provider is MODULE-GLOBAL state: never leak it into another suite.
		setOutstandingTerminalObservationProvider(undefined)
		for (const sessionId of attached) {
			try {
				disposeTaskWorkLedgerBinding(sessionId)
			} catch {
				// a fixture that already failed closed must not mask the assertion
			}
		}
		attached.clear()
		if (root.length > 0) rmSync(root, { recursive: true, force: true })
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

	/** Attach a REAL ledger through the REAL production attachment seam. */
	async function attachLedger() {
		writeFileSync(join(workspace, "bjcc02-f4-artifact.txt"), "bjcc02 f4 deterministic artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "BJCC02-F4: the fail-open completion barrier.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "bjcc02-f4-artifact.txt")}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(SESSION_ID)
		return binding
	}

	/** Drive the REAL ledger to terminal/completed through production transitions. */
	async function driveLedgerTerminal(binding: Awaited<ReturnType<typeof attachLedger>>): Promise<void> {
		const coordinator = binding.coordinator
		const rootItemId = coordinator.model().items[0]?.itemId
		if (!rootItemId) throw new Error("the fixture requires a root obligation")
		const verified = await coordinator.verifyItem(rootItemId)
		if (verified.kind !== "committed") {
			throw new Error(`the fixture requires a verified root, got ${verified.kind}`)
		}
		const settled = await coordinator.evaluateCompletion()
		if (settled.kind !== "committed") {
			throw new Error(`the fixture requires a committed completion, got ${settled.kind}`)
		}
		const terminal = coordinator.model()
		expect(terminal.status.kind).toBe("terminal")
		expect(terminal.status.disposition).toBe("completed")
	}

	// -----------------------------------------------------------------------
	// CASE 1 — PROVIDER_NOT_CONFIGURED (absent authority). The incumbent
	// terminal short-circuit must release the hold byte-for-byte.
	// -----------------------------------------------------------------------
	it("F4-1: with NO provider registered the terminal ledger releases the hold", async () => {
		setOutstandingTerminalObservationProvider(undefined)
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	// -----------------------------------------------------------------------
	// CASE 2 — PROVIDER_CONFIGURED_AND_EMPTY (readable, nothing owed). The
	// hold must release.
	// -----------------------------------------------------------------------
	it("F4-2: with a provider reporting NO outstanding observation the hold releases", async () => {
		setOutstandingTerminalObservationProvider(() => [])
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	// -----------------------------------------------------------------------
	// CASE 3 — PROVIDER_CONFIGURED_AND_NONEMPTY (a genuine outstanding
	// obligation). The hold must RAISE and name the required identity.
	// -----------------------------------------------------------------------
	it("F4-3: with a provider reporting ONE required observation the hold is raised", async () => {
		setOutstandingTerminalObservationProvider((sessionId) => (sessionId === SESSION_ID ? [JOB_ID] : []))
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain("Completion is HELD")
		expect(hold).toContain(JOB_ID)
	})

	// -----------------------------------------------------------------------
	// CASE 4 — PROVIDER_CONFIGURED_BUT_FAILED (UNAVAILABLE authority). The
	// required obligation is real, but the authority cannot be read. Releasing
	// the hold here would interpret "I cannot read my obligations" as "I have
	// none" — the fail-open. The bounded repair must HOLD with an explicit,
	// recoverable diagnostic instead.
	// -----------------------------------------------------------------------
	it("F4-4: a THROWING provider with required state outstanding must NOT release the hold", async () => {
		setOutstandingTerminalObservationProvider(() => {
			throw new Error("authority unreadable: simulated coordinator read failure")
		})
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain("Completion is HELD")
	})

	// -----------------------------------------------------------------------
	// CASE 4b — the REACHABILITY probe. Does an ordinary production state make
	// the REAL provider body throw? The production provider closes over
	// `this.backgroundNotifyCoordinator`, `this.sessions.getActiveSession()`
	// and `coordinator.unconsumedOwnedTerminalJobIdsForOwner(...)`. A DISPOSED
	// coordinator is the realistic teardown state.
	//
	// EVIDENCE CLASSIFICATION (ACT-CLINEMM-BJCC-02-C1 W3) — stated precisely,
	// because the two arms are NOT the same kind of evidence:
	//
	//   - CASE 4 (above) is an INJECTED FAULT: the provider body is replaced by
	//     one that throws. It is EXECUTED and it proves the completion gate's
	//     reaction to an exception. It is NOT evidence that production throws.
	//   - CASE 4b (here) is a REACHABILITY PROBE of one realistic teardown
	//     state. EXECUTED RESULT: a disposed coordinator answers EMPTY and does
	//     NOT throw, so this particular production state would be read as an
	//     empty pending set.
	//
	// What is therefore established: the fail-closed reaction exists and is
	// exercised by an injected exception. What is NOT claimed: that any
	// production state actually throws. No such production state is asserted
	// here, and none is inferred from this probe.
	// -----------------------------------------------------------------------
	it("F4-4b: a DISPOSED coordinator answers empty rather than throwing (reachability probe)", async () => {
		const { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } = await import("@/sdk/background-notify-coordinator")
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
		coordinator.recordNonNotifyTerminalObservation({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([JOB_ID])
		coordinator.dispose()
		// The realistic teardown state does NOT throw: it answers empty.
		expect(() => coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).not.toThrow()
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
	})
})
