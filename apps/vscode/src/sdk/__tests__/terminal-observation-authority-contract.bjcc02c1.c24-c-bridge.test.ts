/**
 * ACT-CLINEMM-BJCC-02-C1 — W1/F5 (privacy) and W3/F7+F8 (unavailable-authority
 * contract) at the MODEL-FACING COMPLETION HOLD.
 *
 * W1 — NO EXCEPTION DISCLOSURE
 * ----------------------------
 * The completion hold is model input. The predecessor interpolated the
 * provider's exception text (`error.message` / `String(error)`) into it, so
 * anything a failing runtime authority echoed — a credential, an internal
 * path, a provider payload — entered the conversation. Identifier grammar,
 * truncation and ad-hoc sanitization are NOT privacy guarantees; the only
 * sound construction is that the hold is generated EXCLUSIVELY from static
 * text plus a CLOSED semantic classification
 * (`provider_exception` | `invalid_provider_response`).
 *
 * W3 — FOUR DISTINCT AUTHORITY STATES
 * -----------------------------------
 *   PROVIDER_ABSENT             -> nothing known is outstanding -> RELEASE
 *   PROVIDER_READABLE_EMPTY     -> nothing owed                 -> RELEASE
 *   PROVIDER_READABLE_NONEMPTY  -> a required observation       -> HOLD
 *   PROVIDER_UNAVAILABLE        -> unreadable authority         -> HOLD
 *
 * A MALFORMED identity array must not silently become a successful empty
 * read: `[42]`, a sparse array, a mixed `["cmd", null]` and a non-array are
 * all `invalid_provider_response`, not `[]`.
 *
 * The recovery witness drives the RECORDED continuation shape end to end:
 * throwing provider -> HOLD; the same provider becomes readable with the
 * required observation still outstanding -> HOLD; that observation is validly
 * settled through the coordinator's OWN settlement authority -> RELEASE.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM for the ledger side (real
 * compiled Elm task-work-ledger kernel through the real
 * `taskWorkLedgerCompletionHold` gate) and for the settlement side (real
 * `BackgroundNotifyCoordinator`). Only the provider BODY is substituted in the
 * fault arms, because the provider IS the authority under test.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "@/sdk/background-notify-coordinator"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	type ObservationReadFailure,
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

const SESSION_ID = "sess-bjcc02c1-contract"
const TASK_ID = "task-bjcc02c1-contract"
const JOB_ID = "cmd_bjcc02c1_required"

/**
 * Synthetic markers. NOT credentials: each is a fixed, obviously-synthetic
 * string whose ONLY purpose is to be searched for in model-facing output.
 */
const SYNTHETIC_CREDENTIAL_MARKER = "sk-bjcc02c1-SYNTHETIC-NOT-A-REAL-CREDENTIAL"
const SYNTHETIC_SECRET_MARKER = "bjcc02c1-synthetic-secret-not-real"

/** The approved classification vocabulary, asserted literally. */
const APPROVED_CLASSIFICATIONS: readonly ObservationReadFailure[] = ["provider_exception", "invalid_provider_response"]

describe("ACT-CLINEMM-BJCC-02-C1 / W1+W3 — the model-facing observation-authority contract", () => {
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
		root = mkdtempSync(join(tmpdir(), "bjcc02c1-contract-"))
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
		writeFileSync(join(workspace, "bjcc02c1-artifact.txt"), "bjcc02c1 deterministic artifact\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "BJCC02C1: the observation-authority contract.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "bjcc02c1-artifact.txt")}`,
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

	/** Assert the model-facing hold text discloses NOTHING provider-supplied. */
	function expectNoDisclosure(hold: string | undefined, classification: ObservationReadFailure): void {
		expect(typeof hold).toBe("string")
		const text = hold as string
		expect(text).toContain("Completion is HELD")
		expect(text).toContain(`reason=${classification}`)
		expect(APPROVED_CLASSIFICATIONS).toContain(classification)
		// The synthetic markers must be absent from the MODEL-FACING output.
		expect(text).not.toContain(SYNTHETIC_CREDENTIAL_MARKER)
		expect(text).not.toContain(SYNTHETIC_SECRET_MARKER)
		// Nor may any fragment of the injected exception text appear.
		expect(text).not.toContain("authority unreadable")
		expect(text).not.toContain("simulated")
	}

	// =======================================================================
	// W1 — NO EXCEPTION DISCLOSURE INTO THE MODEL-FACING HOLD.
	// =======================================================================

	/**
	 * W1-1: the provider throws an `Error` whose message contains a synthetic
	 * credential marker. Completion stays HELD, the hold names an APPROVED
	 * classification, and the marker is absent from the model-facing text.
	 */
	it("W1-1: a throwing provider discloses no exception text (synthetic credential marker)", async () => {
		setOutstandingTerminalObservationProvider(() => {
			throw new Error(`authority unreadable: simulated coordinator read failure (token=${SYNTHETIC_CREDENTIAL_MARKER})`)
		})
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expectNoDisclosure(hold, "provider_exception")
	})

	/**
	 * W1-2: the provider throws a NON-Error value carrying a synthetic secret.
	 * `String(thrown)` would have interpolated it; the repair classifies it.
	 */
	it("W1-2: a non-Error thrown value discloses no secret (synthetic secret marker)", async () => {
		setOutstandingTerminalObservationProvider(() => {
			// A thrown object is not an `Error`; `String(...)`/`error.message`
			// handling differs, so this arm exercises the other lane.
			throw { secret: SYNTHETIC_SECRET_MARKER, detail: "authority unreadable: simulated" }
		})
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expectNoDisclosure(hold, "provider_exception")
	})

	/**
	 * W1-3 + W3 malformed responses: the provider RETURNS malformed data that
	 * carries the synthetic markers. The hold must classify the response and
	 * disclose nothing from it.
	 */
	it("W1-3: a malformed provider response discloses no payload (synthetic markers)", async () => {
		setOutstandingTerminalObservationProvider(
			() =>
				({
					detail: `authority unreadable: simulated (${SYNTHETIC_CREDENTIAL_MARKER}/${SYNTHETIC_SECRET_MARKER})`,
					jobIds: [JOB_ID],
				}) as never,
		)
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expectNoDisclosure(hold, "invalid_provider_response")
	})

	/**
	 * W1 control: an EXISTING VALID provider is unchanged — the hold names the
	 * real identity and carries no failure classification at all.
	 */
	it("W1-control: a valid provider keeps the incumbent hold wording", async () => {
		setOutstandingTerminalObservationProvider((sessionId) => (sessionId === SESSION_ID ? [JOB_ID] : []))
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)

		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain("Completion is HELD")
		expect(hold).toContain(JOB_ID)
		expect(hold).not.toContain("reason=")
	})

	// =======================================================================
	// W3 — THE FOUR AUTHORITY STATES AND THE MALFORMED-RESPONSE CONTRACT.
	// =======================================================================

	it("W3-1: PROVIDER_ABSENT releases the hold (incumbent compatibility)", async () => {
		setOutstandingTerminalObservationProvider(undefined)
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	it("W3-2: PROVIDER_READABLE_EMPTY releases the hold", async () => {
		setOutstandingTerminalObservationProvider(() => [])
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	it("W3-3: PROVIDER_READABLE_NONEMPTY holds and names the required identity", async () => {
		setOutstandingTerminalObservationProvider((sessionId) => (sessionId === SESSION_ID ? [JOB_ID] : []))
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain(JOB_ID)
	})

	it("W3-4: PROVIDER_UNAVAILABLE holds with the approved classification", async () => {
		setOutstandingTerminalObservationProvider(() => {
			throw new Error("authority unreadable: simulated coordinator read failure")
		})
		const binding = await attachLedger()
		await driveLedgerTerminal(binding)
		expectNoDisclosure(await taskWorkLedgerCompletionHold(SESSION_ID), "provider_exception")
	})

	/**
	 * W3-5: A MALFORMED IDENTITY ARRAY IS NOT A SUCCESSFUL EMPTY READ.
	 *
	 * Every shape below was previously FILTERED down to its string elements,
	 * i.e. answered as "nothing (valid) is outstanding", and RELEASED the hold.
	 * Each must now HOLD with `invalid_provider_response`.
	 */
	const MALFORMED_RESPONSES: ReadonlyArray<{ readonly label: string; readonly value: () => never }> = [
		{ label: "non-array object", value: () => ({ jobIds: [JOB_ID] }) as never },
		{ label: "non-array string", value: () => JOB_ID as never },
		{ label: "numeric element only", value: () => [42] as never },
		{ label: "mixed valid and null", value: () => [JOB_ID, null] as never },
		{ label: "mixed valid and numeric", value: () => [JOB_ID, 7] as never },
		{ label: "empty-string element", value: () => [""] as never },
		{
			label: "sparse array hole",
			value: () => {
				const sparse: unknown[] = new Array(2)
				sparse[0] = JOB_ID
				return sparse as never
			},
		},
	]

	for (const malformed of MALFORMED_RESPONSES) {
		it(`W3-5 (${malformed.label}): a malformed identity array HOLDS instead of releasing`, async () => {
			setOutstandingTerminalObservationProvider(malformed.value)
			const binding = await attachLedger()
			await driveLedgerTerminal(binding)

			const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
			expectNoDisclosure(hold, "invalid_provider_response")
		})
	}

	/**
	 * W3-6: RECOVERY — the recorded continuation shape, driven end to end.
	 *
	 *   configured provider throws                        -> HOLD
	 *   same provider becomes readable, required debt     -> HOLD
	 *   required observation validly settled              -> RELEASE
	 *
	 * The provider reads the REAL `BackgroundNotifyCoordinator`'s own
	 * outstanding set, and phase 3 settles through the coordinator's OWN
	 * settlement authority (`consumeNonNotifyTerminalObservation`) — no new
	 * retry subsystem, no prompt-wording claim.
	 *
	 * THE LIVENESS LIMIT (ACT-CLINEMM-BJCC-02-C1 W3) — stated precisely, so no
	 * recovery claim is inferred from prompt wording or from this witness:
	 *
	 *   - ESTABLISHED: (a) an unavailable authority HOLDS; (b) the hold is a
	 *     PURE function of the CURRENT read, so it releases by itself as soon
	 *     as the same provider becomes readable and reports no outstanding
	 *     obligation (phases 1→2→3 above); (c) a valid settlement through the
	 *     incumbent coordinator authority ends the hold.
	 *   - NOT ESTABLISHED, and NOT provided by this correction: any RETRY or
	 *     TERMINAL disposition for an authority that stays unreadable forever.
	 *     The incumbent completion-hold dead-end authority
	 *     (`observeTaskWorkLedgerCompletionHoldDeadEnd`) cannot close this hold:
	 *     it answers `null` for a TERMINAL ledger (`session-host.ts:3485`) and
	 *     otherwise keys on BLOCKED obligations, whereas this hold arises from
	 *     the host's own observation authority after the ledger is already
	 *     terminal/completed. A permanently throwing provider therefore
	 *     re-produces the hold each turn — the exact liveness gap recorded by
	 *     this ACT. Introducing a retry subsystem to close it is explicitly out
	 *     of scope for this correction.
	 */
	it("W3-6: a throwing authority recovers to HOLD and then RELEASE once the obligation is settled", async () => {
		const coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
		try {
			coordinator.recordNonNotifyTerminalObservation({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })

			// PHASE 1 — the authority is configured but unreadable.
			let readable = false
			setOutstandingTerminalObservationProvider((sessionId) => {
				if (!readable) throw new Error("authority unreadable: simulated coordinator read failure")
				return coordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
			})
			const binding = await attachLedger()
			await driveLedgerTerminal(binding)

			expectNoDisclosure(await taskWorkLedgerCompletionHold(SESSION_ID), "provider_exception")

			// PHASE 2 — the same provider is readable; the required observation
			// is still outstanding. The hold persists.
			readable = true
			const stillHeld = await taskWorkLedgerCompletionHold(SESSION_ID)
			expect(typeof stillHeld).toBe("string")
			expect(stillHeld).toContain(JOB_ID)

			// PHASE 3 — the observation is VALIDLY settled through the
			// coordinator's own settlement authority. The hold releases.
			coordinator.consumeNonNotifyTerminalObservation({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)).toEqual([])
			expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
		} finally {
			coordinator.dispose()
		}
	})
})
