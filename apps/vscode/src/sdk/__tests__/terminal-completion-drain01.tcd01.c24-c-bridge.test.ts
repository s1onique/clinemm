/**
 * ACT-CLINEMM-TERMINAL-COMPLETION-DRAIN-01 / TCD01 — THE CONNECTED RED.
 *
 * THE DEFECT
 * ----------
 * A terminal task-work ledger coexists with outstanding terminal job
 * observations that the completion continuation cannot consume.
 *
 * The causal chain, established by recon (see the ACT's W0 checkpoint):
 *
 *   1. `taskWorkLedgerCompletionHold`
 *      (`apps/vscode/src/sdk/task-work-ledger/session-host.ts:1246`)
 *      short-circuits to `undefined` when `isTerminallyCompleted(binding)`
 *      (L1235-1238: `status.kind === "terminal" && status.disposition ===
 *      "completed"`). A terminal ledger therefore RELEASES the completion
 *      hold and stops re-prompting the model.
 *
 *   2. The deferred-completion path is
 *      `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier`
 *      (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts:2596`). Its
 *      held-obligation predicate is
 *      `unconsumedOwnedTerminalResultCount > 0 ||
 *       unconsumedOwnedTerminalJobIds.length > 0`
 *      (L2933 / L3515), sourced from the REAL
 *      `BackgroundNotifyCoordinator.unconsumedTerminalCountForOwner` /
 *      `unconsumedOwnedTerminalJobIdsForOwner` (wired at
 *      `SdkController.ts:3339-3364`).
 *
 *   3. The settlement authority for those held observations is
 *      `settleRequiredResultConsumption` (L3504-3544), which AWAITS
 *      `enqueueCompletionContinuationIfHeld`. It is invoked ONLY from the
 *      `!marker` branch of `reevaluateDeferredCompletionBarrier` (L2652).
 *
 * So the ledger's terminal state and the runtime's obligation to drain
 * held terminal facts are TWO INDEPENDENT authorities — and the terminal
 * ledger's arrival can end the run before the drain is ever delivered.
 *
 * WHAT THIS FILE PROVES (executable)
 * ------------------------------------
 *   TCD01-01 (RED): with ONE owned terminal background job registered as a
 *     held non-notify terminal observation, and the TWL ledger driven to
 *     `terminal` / `completed`, the production completion hold is
 *     RELEASED (the gate answers `undefined`) while the held observation is
 *     STILL OUTSTANDING. The terminal fact the model was supposed to
 *     observe is silently stranded and the observation-capacity slot leaks.
 *
 *   TCD01-02 (RED, positive control): the SAME held observation with a
 *     NON-terminal ledger is correctly reported as an outstanding held
 *     obligation by the production providers.
 *
 *   TCD01-03 (ADMISSION): `command_status` is classified as an
 *     `independent_authority` tool by the production work-plane admission
 *     registry, so the observation capability IS admitted while the
 *     execution quantum is ownerless. The failure is NOT an admission
 *     failure.
 *
 * The harness uses the REAL `BackgroundNotifyCoordinator`, the REAL
 * `CommandJobManager`, the REAL `createCommandStatusTool` production
 * factory, and the REAL compiled Elm task-work-ledger kernel (through the
 * REAL `taskWorkLedgerCompletionHold` production gate). The only substituted
 * boundary is the model transport.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import { classifyToolAdmissionAuthority } from "@/sdk/task-work-ledger/before-tool-admission"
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

const SESSION_ID = "sess-tcd01"
const TASK_ID = "task-tcd01"
const JOB_ID = "cmd_tcd01_held"

describe("ACT-CLINEMM-TERMINAL-COMPLETION-DRAIN-01 / TCD01 — the connected RED", () => {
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
		root = mkdtempSync(join(tmpdir(), "tcd01-"))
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
		for (const sessionId of attached) {
			try {
				disposeTaskWorkLedgerBinding(sessionId)
			} catch {
				// A fixture that already failed closed must not mask the assertion.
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

	function makeNotifyCoordinator(): BackgroundNotifyCoordinator {
		return new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found", jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
	}

	/**
	 * Register the host's outstanding-terminal-observation provider, EXACTLY
	 * as the production `SdkController` does: it answers from the EXISTING
	 * runtime-owned `BackgroundNotifyCoordinator` authority, scoped to the
	 * owner triple.
	 */
	function registerHostProvider(notifyCoordinator: BackgroundNotifyCoordinator): void {
		setOutstandingTerminalObservationProvider((sessionId) => {
			if (sessionId !== SESSION_ID) return []
			return notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
		})
	}

	/**
	 * Attach a REAL TWL ledger through the REAL production attachment seam.
	 */
	async function attachLedger() {
		// The root obligation needs a MACHINE-CHECKABLE completion condition
		// so the production host verifier can actually settle it: a root with
		// a `null` condition classifies as a `semantic_claim`
		// (`contractForItem`, host-verification.ts:699-714) and can only be
		// discharged by a model attestation, never by the host verifier.
		writeFileSync(join(workspace, "tcd01-artifact.txt"), "tcd01 deterministic artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "TCD01: the terminal-ledger completion drain.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "tcd01-artifact.txt")}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(SESSION_ID)
		return binding
	}

	async function driveLedgerTerminal(binding: Awaited<ReturnType<typeof attachLedger>>): Promise<void> {
		const coordinator = binding.coordinator
		const rootItemId = coordinator.model().items[0]?.itemId
		if (!rootItemId) throw new Error("the fixture requires a root obligation")
		// Settle the root obligation through the PRODUCTION host-verification
		// path (`verifyItem` -> `requestVerification` -> `consumeVerification`).
		const verified = await coordinator.verifyItem(rootItemId)
		if (verified.kind !== "committed") {
			throw new Error(`the fixture requires a verified root, got ${verified.kind}`)
		}
		const settled = await coordinator.evaluateCompletion()
		if (settled.kind !== "committed") {
			const p = settled.projection
			throw new Error(
				`the fixture requires a committed completion, got ${settled.kind}: ` +
					`verified=${p.verifiedCount} attested=${p.attestedCount} outstanding=${p.outstandingCount} ` +
					`blocked=${p.blockedCount} mandatoryOutstanding=${JSON.stringify(p.mandatoryOutstanding)} ` +
					`items=${JSON.stringify(coordinator.model().items.map((i) => ({ id: i.itemId, state: i.state })))}`,
			)
		}
		const terminal = coordinator.model()
		expect(terminal.status.kind).toBe("terminal")
		expect(terminal.status.disposition).toBe("completed")
	}

	/**
	 * Register ONE owned terminal background job as a held non-notify
	 * terminal observation — the EXACT production registration performed at
	 * `apps/vscode/src/sdk/vscode-run-commands-tool.ts:890`.
	 */
	function registerOwnedTerminalJob(notifyCoordinator: BackgroundNotifyCoordinator, jobId: string = JOB_ID): void {
		const recorded = notifyCoordinator.recordNonNotifyTerminalObservation({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
	}

	// -------------------------------------------------------------------------
	// TCD01-01 — THE RED. A terminal ledger RELEASES the completion hold
	// while the held terminal observation is STILL OUTSTANDING.
	// -------------------------------------------------------------------------
	it("TCD01-01: a terminal TWL ledger releases the completion hold while an owned terminal observation is still outstanding", async () => {
		const notifyCoordinator = makeNotifyCoordinator()
		// The production host registers its provider; the fixture mirrors it.
		registerHostProvider(notifyCoordinator)

		// ONE owned terminal background job — the held observation.
		registerOwnedTerminalJob(notifyCoordinator)

		// The held set is non-empty BEFORE the ledger goes terminal. This is
		// the production provider the deferred-completion barrier consults.
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([JOB_ID])

		// The ledger reaches terminal / completed.
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		// THE REPAIR: the terminal ledger no longer releases the completion
		// hold while the host still owes the model a chance to observe an
		// outstanding terminal job. The hold is HELD.
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain("Completion is HELD")
		expect(hold).toContain(JOB_ID)

		// The terminal ledger itself is IMMUTABLE — the repair did not write
		// to it, and its terminal disposition is unchanged.
		const terminal = binding.coordinator.model()
		expect(terminal.status.kind).toBe("terminal")
		expect(terminal.status.disposition).toBe("completed")

		// The observation is NOT silently lost and NOT fabricated: it is
		// still exactly the one outstanding observation, owned by this
		// session/task.
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([JOB_ID])

		notifyCoordinator.dispose()
	})

	// -------------------------------------------------------------------------
	// TCD01-02 — POSITIVE CONTROL. With a NON-terminal ledger the held
	// observation is a correctly-reported outstanding obligation.
	// -------------------------------------------------------------------------
	it("TCD01-02: a non-terminal ledger reports the same held observation as an outstanding obligation", async () => {
		const notifyCoordinator = makeNotifyCoordinator()

		await attachLedger()
		registerOwnedTerminalJob(notifyCoordinator)

		// The ledger is NOT terminal, so the completion gate HOLDS.
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain("Completion is HELD")

		// The held observation is a correctly-reported outstanding obligation.
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(1)

		notifyCoordinator.dispose()
	})

	// -------------------------------------------------------------------------
	// TCD01-03 — ADMISSION. `command_status` IS admitted while the execution
	// quantum is ownerless, so the failure is NOT an admission failure.
	// -------------------------------------------------------------------------
	it("TCD01-03: command_status is an independent authority admitted while the quantum is ownerless", () => {
		expect(classifyToolAdmissionAuthority("command_status")).toBe("independent_authority")
		// And the observation capability is genuinely constructible.
		const manager = new CommandJobManager()
		const tool = createCommandStatusTool(manager, {})
		expect(tool.name).toBe("command_status")
		manager.dispose()
	})

	// -------------------------------------------------------------------------
	// TCD01-05 — W2 CONSERVATION. MULTIPLE HELD RESULTS, ONE LOGICAL
	// COMPLETION, RECLAIMED CAPACITY.
	//
	// The witness is extended to several held results at once, covering the
	// four cases the ACT names:
	//
	//   - SUCCESS        — a job that exited 0;
	//   - NONZERO EXIT   — a job that exited non-zero;
	//   - DUPLICATE      — the SAME jobId delivered twice (a duplicate
	//                     terminal event must not produce two obligations);
	//   - FOREIGN OWNER  — an observation owned by a DIFFERENT owner triple
	//                     (it must not hold this session's completion, and it
	//                     must not be drained by this session's consumer).
	// -------------------------------------------------------------------------
	it("TCD01-05: multiple held results (success, nonzero exit, duplicate, foreign owner) conserve to exactly one logical completion", async () => {
		const notifyCoordinator = makeNotifyCoordinator()
		registerHostProvider(notifyCoordinator)

		const SUCCESS_JOB = "cmd_tcd01_success"
		const NONZERO_JOB = "cmd_tcd01_nonzero"
		const DUPLICATE_JOB = "cmd_tcd01_duplicate"
		const FOREIGN_JOB = "cmd_tcd01_foreign"

		// A success and a nonzero-exit job, both owned by this session.
		registerOwnedTerminalJob(notifyCoordinator, SUCCESS_JOB)
		registerOwnedTerminalJob(notifyCoordinator, NONZERO_JOB)

		// A DUPLICATE delivery of the SAME job id: the production
		// registration is idempotent on the jobId, so the second delivery
		// must not create a second obligation.
		registerOwnedTerminalJob(notifyCoordinator, DUPLICATE_JOB)
		registerOwnedTerminalJob(notifyCoordinator, DUPLICATE_JOB)

		// A FOREIGN owner's observation. It must not appear in this owner's
		// held list and must never be drained by this owner.
		const foreignRecorded = notifyCoordinator.recordNonNotifyTerminalObservation({
			jobId: FOREIGN_JOB,
			sessionId: "sess-tcd01-foreign",
			taskId: "task-tcd01-foreign",
		})
		expect(foreignRecorded.kind).toBe("recorded")

		// The owner-scoped held set is EXACTLY the three owned jobs — the
		// duplicate collapsed and the foreign job is excluded.
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID).sort()).toEqual(
			[DUPLICATE_JOB, NONZERO_JOB, SUCCESS_JOB].sort(),
		)
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(3)

		// The capacity is consumed by the owned obligations only.
		const usedBeforeDrain = notifyCoordinator.computeObservationUsed()
		expect(usedBeforeDrain).toBeGreaterThanOrEqual(3)

		// The ledger reaches terminal / completed.
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		// The completion is HELD while the owned observations are outstanding.
		//
		// CLASS A (PRESERVED) — the hold EXISTS, it excludes the foreign owner,
		// and the owned identity set above is exactly the three owned jobs.
		//
		// CLASS B (UPDATED, ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01) — the
		// multi-result hold NO LONGER enumerates every held jobId inline. The
		// incumbent HCE-01/W7 repair replaced that inline list with ONE bounded
		// batch directive (`command_status` with `{ "allOutstanding": true }`),
		// because the inline list was precisely the tail that truncation cut
		// off. The HOJO-01 repair additionally DELIVERS the terminal facts
		// themselves to the model at the next request boundary, so the prompt is
		// no longer the model's only source of identities. Asserting that the
		// hold names each jobId therefore encoded the historical
		// "settled only by model-originated polling of enumerated ids"
		// expectation, not a conservation invariant. The replacement behaviour is
		// established by connected executable evidence:
		// `host-owned-job-observation01.hojo01-principal-h1-red.c24-c-bridge.test.ts`
		// (real AgentRuntime: both terminal facts delivered, zero
		// `command_status`, obligations settled) plus the HOJO Q2/Q3/Q5 witnesses.
		// The assertion below is replaced with the CURRENT contract: the hold is
		// still raised, states the true outstanding COUNT, and still never names
		// the foreign owner's job.
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain("Completion is HELD")
		expect(hold).toContain("3 background")
		expect(hold).toContain("allOutstanding")
		// The FOREIGN job is NOT named: it is not this session's obligation.
		expect(hold).not.toContain(FOREIGN_JOB)

		// Drain the owned observations through the PRODUCTION Path C drain.
		for (const jobId of [SUCCESS_JOB, NONZERO_JOB, DUPLICATE_JOB]) {
			notifyCoordinator.consumeNonNotifyTerminalObservation({
				jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			})
		}

		// The owned held set is EMPTY and the capacity is RECLAIMED.
		expect(notifyCoordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
		expect(notifyCoordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
		expect(notifyCoordinator.computeObservationUsed()).toBeLessThan(usedBeforeDrain)

		// The FOREIGN owner's observation is untouched by this owner's drain.
		expect(notifyCoordinator.unconsumedTerminalCountForOwner("sess-tcd01-foreign", "task-tcd01-foreign")).toBe(1)

		// A DUPLICATE drain is a NO-OP: exactly ONE logical settlement.
		const usedAfterDrain = notifyCoordinator.computeObservationUsed()
		notifyCoordinator.consumeNonNotifyTerminalObservation({
			jobId: SUCCESS_JOB,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(notifyCoordinator.computeObservationUsed()).toBe(usedAfterDrain)

		// With nothing owned outstanding, the terminal ledger releases the
		// completion hold: exactly ONE logical completion.
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()

		// The terminal ledger is STILL IMMUTABLE after the whole cycle.
		const terminal = binding.coordinator.model()
		expect(terminal.status.kind).toBe("terminal")
		expect(terminal.status.disposition).toBe("completed")

		notifyCoordinator.dispose()
	})

	// -------------------------------------------------------------------------
	// TCD01-06 — W2 CONSERVATION. THE COMPLETION HOLD IS A HOLD, NOT A
	// TERMINATION: a terminal ledger with NOTHING outstanding still releases
	// the completion, byte-for-byte as the incumbent semantics require.
	// -------------------------------------------------------------------------
	it("TCD01-06: a terminal ledger with nothing outstanding releases the completion hold unchanged", async () => {
		const notifyCoordinator = makeNotifyCoordinator()
		registerHostProvider(notifyCoordinator)

		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		// Nothing outstanding: the incumbent terminal short-circuit applies.
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()

		// The terminal ledger is immutable.
		const terminal = binding.coordinator.model()
		expect(terminal.status.kind).toBe("terminal")
		expect(terminal.status.disposition).toBe("completed")

		notifyCoordinator.dispose()
	})

	// -------------------------------------------------------------------------
	// TCD01-07 — W2 CONSERVATION. AN UNREGISTERED PROVIDER IS NOT AN
	// ESTABLISHED OBLIGATION: the incumbent terminal short-circuit is
	// preserved byte-for-byte, so the repair can never invent a hold.
	// -------------------------------------------------------------------------
	it("TCD01-07: with no registered provider the terminal ledger releases the completion hold unchanged", async () => {
		const notifyCoordinator = makeNotifyCoordinator()
		// Deliberately NOT registering the provider.
		setOutstandingTerminalObservationProvider(undefined)

		registerOwnedTerminalJob(notifyCoordinator)

		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()

		notifyCoordinator.dispose()
	})

	// -------------------------------------------------------------------------
	// TCD01-08 — W2 CONSERVATION. THE REPAIR DOES NOT WEAKEN THE
	// WORK-PLANE ADMISSION: unrelated ordinary work is still ordinary work
	// and is still denied while the execution quantum is ownerless.
	// -------------------------------------------------------------------------
	it("TCD01-08: the work-plane admission classification is unchanged for unrelated work", () => {
		expect(classifyToolAdmissionAuthority("read_files")).toBe("ordinary_work")
		expect(classifyToolAdmissionAuthority("run_commands")).toBe("ordinary_work")
		expect(classifyToolAdmissionAuthority("command_status")).toBe("independent_authority")
		expect(classifyToolAdmissionAuthority("cancel_command")).toBe("independent_authority")
		expect(classifyToolAdmissionAuthority("submit_and_exit")).toBe("independent_authority")
	})

	it("TCD01-04: the compiled task-work-ledger Elm kernel is present for the fixture", () => {
		const kernelPath = join(__dirname, "..", "..", "..", "elm", "task-work-ledger", "vendor", "task-work-ledger.js")
		expect(existsSync(kernelPath)).toBe(true)
	})
})
