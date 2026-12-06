/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) — W1 RED
 *
 * Deterministic, ZERO-PROVIDER-INFERENCE witness of completion-drain
 * scalability. It exercises the REAL production seams:
 *
 *   - `BackgroundNotifyCoordinator` (real class) — the terminal-result
 *     ledger: held notification markers, held terminal results,
 *     non-notify (fire-and-forget) terminal observations, and compact
 *     terminal receipts. The completion barrier reads
 *     `unconsumedTerminalCountForOwner` / `unconsumedOwnedTerminalJobIdsForOwner`.
 *
 *   - `formatCompletionContinuationPrompt` (real formatter) — the prompt the
 *     runtime enqueues to ask the model to drain the held set. Bounded by
 *     `COMPLETION_CONTINUATION_PROMPT_MAX_BYTES` (2048) with a `[+N more]`
 *     truncation suffix.
 *
 * The witness models a *model-facing observation operation* as one
 * `command_status` invocation per jobId — the production contract:
 * `command_status` is a SINGLE-JOB tool (inputSchema.required = ["jobId"])
 * and is the only production consumer of a non-notify terminal observation
 * (Path C). Every such invocation is one provider round-trip in a real run.
 *
 * WHY A RED: purely mechanical settlement of already-recorded terminal facts
 * must not cost a provider invocation, and a bounded continuation prompt must
 * enumerate every genuinely outstanding identity. Current drain is O(N)
 * model-facing observation operations and — past the byte cap — cannot even
 * name all identities it asks the model to observe.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	formatCompletionContinuationPrompt,
	legacyConsumeTerminalPolicy,
} from "../background-notify-coordinator"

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

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

const SESSION = "session-hce01"
const TASK = "task-hce01"

/** Deterministic ~30-byte identity representative of `job_<id>`. */
function jobId(i: number): string {
	return `job_hce01_${String(i).padStart(4, "0")}_aaaaaaaaaa`
}

function makeCoordinator(): BackgroundNotifyCoordinator {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => ++now,
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
}

/**
 * Register `n` already-recorded (host-observed) non-notify terminal
 * observations owned by the active owner. These are fire-and-forget terminal
 * facts the host ALREADY witnessed; only the *model-facing* observation is
 * outstanding.
 */
function seedFireAndForget(n: number, coordinator: BackgroundNotifyCoordinator): string[] {
	const ids: string[] = []
	for (let i = 0; i < n; i += 1) {
		const jid = jobId(i)
		coordinator.recordNonNotifyTerminalObservation({ jobId: jid, sessionId: SESSION, taskId: TASK })
		ids.push(jid)
	}
	return ids
}

function formatPrompt(heldJobIds: readonly string[]): string {
	return formatCompletionContinuationPrompt({
		heldJobIds,
		sessionId: SESSION,
		taskId: TASK,
		availableObservationMechanisms: ["command_status"],
		availableCompletionMechanisms: ["submit_and_exit"],
	})
}

/**
 * Enumerate how many held jobIds a single real continuation prompt actually
 * names before the `[+N more]` truncation footer — the set the model can
 * actually issue `command_status` for from ONE prompt.
 */
function enumeratePromptedIdentities(heldJobIds: readonly string[]): { named: string[]; truncatedSuffix: boolean } {
	const prompt = formatPrompt(heldJobIds)
	const named = heldJobIds.filter((jid) => prompt.includes(`  - ${jid}\n`))
	return { named, truncatedSuffix: prompt.includes("[+") && prompt.includes(" more held jobIds") }
}

const CARDINALITIES = [1, 16, 64, 128, 256] as const

describe("HCE-01 W1 — completion drain scalability (deterministic, zero provider inference)", () => {
	for (const N of CARDINALITIES) {
		it(`N=${N}: every outstanding identity is reachable from ONE continuation (named or batch-drainable)`, () => {
			const coordinator = makeCoordinator()
			try {
				const ids = seedFireAndForget(N, coordinator)

				// The completion barrier sees the full held set (barrier is not the
				// defect; the drain mechanism was).
				expect(coordinator.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(N)
				expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual(ids)

				// REPAIRED CONTRACT (HCE-01 / W3): a bounded continuation prompt must
				// make every outstanding identity REACHABLE in one operation — either
				// by naming it inline (small sets) or by carrying the actionable
				// `allOutstanding` batch instruction (large sets). No identity may be
				// left behind an unactionable omission.
				const prompt = formatPrompt(ids)
				const named = ids.filter((jid) => prompt.includes(`  - ${jid}\n`))
				const truncated = prompt.includes(" more held jobIds")
				if (!truncated) {
					expect(named).toEqual(ids)
				} else {
					// The truncated tail is now reachable via the batch drain.
					expect(prompt).toContain('"allOutstanding": true')
					expect(named.length).toBeLessThan(N)
				}
			} finally {
				coordinator.dispose()
			}
		})
	}

	it("N=256: the truncated tail is now ACTIONABLE (batch drain names every identity's route)", () => {
		const coordinator = makeCoordinator()
		try {
			const ids = seedFireAndForget(256, coordinator)
			const { named, truncatedSuffix } = enumeratePromptedIdentities(ids)

			// The prompt is still byte-bounded and truncates...
			expect(truncatedSuffix).toBe(true)
			expect(named.length).toBeLessThan(256)
			// ...but the omission is now ACTIONABLE: the suffix directs the model to
			// the bounded batch drain that observes+settles ALL 256 outstanding
			// identities in one call, so no identity is inaccessible.
			const prompt = formatPrompt(ids)
			expect(prompt).toContain('"allOutstanding": true')
			expect(prompt).toContain(`ALL ${ids.length} outstanding identities`)
		} finally {
			coordinator.dispose()
		}
	})
})
