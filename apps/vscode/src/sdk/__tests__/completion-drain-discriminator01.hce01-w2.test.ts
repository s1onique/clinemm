/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-01 (HCE-01) — W2 CAUSAL DISCRIMINATOR
 *
 * Deterministic, ZERO-PROVIDER-INFERENCE. Uses the REAL production seams
 * (`BackgroundNotifyCoordinator`, `formatCompletionContinuationPrompt`) to
 * DISTINGUISH the competing candidate mechanisms. Each assertion is a
 * discriminator, not a repair:
 *
 *   M1 Missing canonical settlement        -> REFUTED: settlement paths exist and
 *                                             fully settle an N-receipt set.
 *   M2 Unnecessary semantic acknowledgment -> REFUTED: non-notify fire-and-forget
 *                                             facts are recorded at LAUNCH handoff
 *                                             (vscode-run-commands-tool.ts:2188),
 *                                             BEFORE the model observes them, so
 *                                             observation is genuinely required
 *                                             (BCB01 §0.1), not redundant.
 *   M3 Identity enumeration failure        -> CONFIRMED (first violated invariant):
 *                                             the only model-facing channel for
 *                                             outstanding identities is the
 *                                             byte-bounded continuation prompt which
 *                                             truncates the tail behind an
 *                                             unactionable suffix; there is NO batch
 *                                             / enumeration tool.
 *   M4 Receipt retention/reclamation       -> REFUTED: settleObligationCredit
 *                                             releases every representation together.
 *   M5 Continuation amplification          -> CONSEQUENCE of M3: ceil(N/~51) rounds.
 *   M6 New obligations during finalization -> REFUTED: drain only contracts the set.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	COMPLETION_CONTINUATION_PROMPT_MAX_BYTES,
	formatCompletionContinuationPrompt,
	legacyConsumeTerminalPolicy,
} from "../background-notify-coordinator"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => "default", getGlobalStateKey: () => undefined, setGlobalState: vi.fn() }),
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
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
})

const SESSION = "session-hce01-w2"
const TASK = "task-hce01-w2"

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

function namedIdentities(heldJobIds: readonly string[]): string[] {
	const prompt = formatPrompt(heldJobIds)
	return heldJobIds.filter((jid) => prompt.includes(`  - ${jid}\n`))
}

describe("HCE-01 W2 — causal discriminator", () => {
	it("M1 REFUTED: canonical settlement fully settles an N=256 receipt set (no missing settlement)", () => {
		const c = makeCoordinator()
		try {
			const ids = seedFireAndForget(256, c)
			for (const jid of ids) c.consumeNonNotifyTerminalObservation({ jobId: jid, sessionId: SESSION, taskId: TASK })
			expect(c.unconsumedTerminalCountForOwner(SESSION, TASK)).toBe(0)
			expect(c.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([])
		} finally {
			c.dispose()
		}
	})

	it("M3 CONFIRMED: the bounded prompt cannot name the full 256-identity set; the tail is unactionable", () => {
		const c = makeCoordinator()
		try {
			const ids = seedFireAndForget(256, c)
			const named = namedIdentities(ids)
			// Truncation: strictly fewer identities are named than are genuinely held.
			expect(named.length).toBeLessThan(256)
			const prompt = formatPrompt(ids)
			// The suffix admits the omission...
			expect(prompt.includes(" more held jobIds")).toBe(true)
			// The NAMED list is byte-bounded to the declared cap (the truncation
			// suffix + provenance tag are appended AFTER the list budget and are not
			// subtracted, so the whole prompt can overrun the cap by a small bounded
			// margin — recorded as an incidental observation, not the discriminator).
			const namedBytes = named.reduce((sum, jid) => sum + Buffer.byteLength(`  - ${jid}\n`, "utf8"), 0)
			expect(namedBytes).toBeLessThanOrEqual(COMPLETION_CONTINUATION_PROMPT_MAX_BYTES)
			// The un-named tail identities appear NOWHERE in the prompt — they are
			// inaccessible from a single continuation (no batch/enumeration tool).
			const unNamed = ids.filter((id) => !named.includes(id))
			expect(unNamed.length).toBeGreaterThan(0)
			for (const tailId of unNamed) {
				expect(prompt.includes(tailId)).toBe(false)
			}
		} finally {
			c.dispose()
		}
	})

	it("M5 CONSEQUENCE of M3: draining 256 needs >1 continuation round (amplification)", () => {
		const c = makeCoordinator()
		try {
			let remaining = seedFireAndForget(256, c)
			let rounds = 0
			while (remaining.length > 0) {
				rounds += 1
				const named = namedIdentities(remaining)
				expect(named.length).toBeGreaterThan(0)
				for (const jid of named) {
					c.consumeNonNotifyTerminalObservation({ jobId: jid, sessionId: SESSION, taskId: TASK })
				}
				const next = c.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)
				// Progress is strictly monotone: drain only contracts the set.
				expect(next.length).toBeLessThan(remaining.length)
				remaining = next
			}
			expect(rounds).toBeGreaterThan(1)
		} finally {
			c.dispose()
		}
	})

	it("M4 REFUTED: settlement releases every representation of the obligation together", () => {
		const c = makeCoordinator()
		try {
			seedFireAndForget(1, c)
			const before = c.diagnosticObservationCapacitySnapshot().representations
			expect(before.nonNotifyObservations).toBe(1)
			c.consumeNonNotifyTerminalObservation({ jobId: jobId(0), sessionId: SESSION, taskId: TASK })
			const after = c.diagnosticObservationCapacitySnapshot().representations
			expect(after.nonNotifyObservations).toBe(0)
			expect(after.heldTerminalResults).toBe(0)
			expect(after.reservedMarkers).toBe(0)
		} finally {
			c.dispose()
		}
	})
})
