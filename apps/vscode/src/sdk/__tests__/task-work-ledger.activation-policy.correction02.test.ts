/**
 * ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-02 (W0/W2) — DECISION LIFETIME
 * DISCRIMINATORS.
 *
 * WHAT THIS EXERCISES: the REAL production module
 * `apps/vscode/src/sdk/task-work-ledger/activation-policy.ts` (nothing
 * re-implemented, no stand-in registry). The seams are the exported ones:
 *
 *   resolveEffectiveExecutionPolicy()  <-- the single resolution authority
 *   bindSessionExecutionPolicy()      <-- activation decision handoff
 *   settleSessionExecutionPolicy()    <-- ACT identity-boundary consumption
 *   peekSessionExecutionPolicy()      <-- observation (never takes)
 *
 * THE DEFECT THESE DISCRIMINATE (W0):
 *
 *   The handoff used to evict records for CAPACITY — 128 entries — choosing the
 *   victim by insertion order and preferring a SETTLED record. Allocating
 *   unrelated sessions was therefore sufficient to destroy an authoritative
 *   execution-policy decision:
 *
 *     X  a PENDING decision disappears after 128 unrelated bindings;
 *     Y  a SETTLED decision disappears after 128 unrelated bindings, and the
 *        session then silently accepts a NEW decision (a re-resolve).
 *
 *   Each witness therefore asserts retention BEFORE rebuilding or re-resolving
 *   anything, so retention cannot be confused with "the rebuild happened to
 *   resolve the same value again".
 *
 * EVIDENCE CLASS: structural — the production module plus the real environment
 * read path (no filesystem, no network).
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	type EffectiveExecutionPolicy,
	peekSessionExecutionPolicy,
	resolveEffectiveExecutionPolicy,
	settleSessionExecutionPolicy,
} from "../task-work-ledger/activation-policy"

const MINIMAX_PROVIDER = "minimax"
const MINIMAX_MODEL = "MiniMax-M3.1-Flash"
const INCUMBENT_PROVIDER = "anthropic"
const INCUMBENT_MODEL = "claude-sonnet-4-6"

const OWNED_SESSION = "correction02-owned-session"
const SWITCHES = ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_SEMANTIC_ATTESTATION"] as const

/** Well past the historical capacity bound (128). */
const UNRELATED_COUNT = 300

const envSnapshot = {
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

function restoreSwitches(): void {
	for (const key of SWITCHES) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
}

/**
 * Allocate unrelated sessions EXACTLY as production does: each one binds its own
 * resolved activation decision. No teardown is performed — these are ordinary
 * concurrent activations, not terminated ones.
 */
function allocateUnrelatedSessions(): string[] {
	const unrelatedPolicy = resolveEffectiveExecutionPolicy({
		providerId: MINIMAX_PROVIDER,
		modelId: MINIMAX_MODEL,
	})
	const unrelated: string[] = []
	for (let index = 0; index < UNRELATED_COUNT; index += 1) {
		const id = `correction02-unrelated-${index}`
		unrelated.push(id)
		bindSessionExecutionPolicy(id, unrelatedPolicy)
	}
	return unrelated
}

/** The incumbent policy: TWL OFF, semantic attestation OFF, via environment. */
function incumbentOffPolicy(): EffectiveExecutionPolicy {
	return {
		taskWorkLedger: { enabled: false, source: "environment" },
		semanticAttestation: { enabled: false, source: "environment" },
		executableQualification: { enabled: false, source: "environment" },
		executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
		providerId: INCUMBENT_PROVIDER,
		modelId: INCUMBENT_MODEL,
	}
}

/** The model-default policy: both settings ON. */
function minimaxOnPolicy(): EffectiveExecutionPolicy {
	return resolveEffectiveExecutionPolicy({ providerId: MINIMAX_PROVIDER, modelId: MINIMAX_MODEL })
}

let unrelatedIds: string[] = []

beforeEach(() => {
	// The ACT's precondition: no activation switches set, so a re-resolution of
	// MiniMax would come back ON while the incumbent identity comes back OFF.
	delete process.env.CLINEMM_TASK_WORK_LEDGER
	delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	unrelatedIds = []
})

afterEach(() => {
	clearSessionExecutionPolicy(OWNED_SESSION)
	for (const id of unrelatedIds) clearSessionExecutionPolicy(id)
	restoreSwitches()
})

describe("W0 — pending decision lifetime under unrelated traffic", () => {
	it("X — a PENDING activation decision is retained across 128+ unrelated bindings", () => {
		// A PLAN-side activation resolves OFF (the incumbent identity) while the
		// model it will be rebuilt under resolves ON, so the pending decision is
		// DISTINGUISHABLE from a re-resolution.
		const pending = incumbentOffPolicy()
		expect(
			resolveEffectiveExecutionPolicy({ providerId: INCUMBENT_PROVIDER, modelId: INCUMBENT_MODEL }).taskWorkLedger.enabled,
		).toBe(false)
		expect(bindSessionExecutionPolicy(OWNED_SESSION, pending)).toBe(pending)

		unrelatedIds = allocateUnrelatedSessions()

		// Retention is asserted BEFORE any rebuild or re-resolution.
		expect(peekSessionExecutionPolicy(OWNED_SESSION)).toBe(pending)
		expect(
			resolveEffectiveExecutionPolicy({ providerId: MINIMAX_PROVIDER, modelId: MINIMAX_MODEL }).taskWorkLedger.enabled,
		).toBe(true)

		// Pending REPLACEMENT is still the accepted lifecycle (CORRECTION-01): the
		// activation that actually runs may replace a decision that established no
		// authority — but only by binding explicitly, never by unrelated traffic.
		const replacement = minimaxOnPolicy()
		expect(bindSessionExecutionPolicy(OWNED_SESSION, replacement)).toBe(replacement)
		expect(peekSessionExecutionPolicy(OWNED_SESSION)).toBe(replacement)
	})
})

describe("W0 — settled decision lifetime under unrelated traffic", () => {
	it("Y — a SETTLED incumbent decision is retained and a later model default cannot replace it", () => {
		const settledOff = incumbentOffPolicy()
		bindSessionExecutionPolicy(OWNED_SESSION, settledOff)
		expect(settleSessionExecutionPolicy(OWNED_SESSION)).toBe(settledOff)

		unrelatedIds = allocateUnrelatedSessions()

		// Retention is asserted BEFORE the model-default rebind.
		expect(peekSessionExecutionPolicy(OWNED_SESSION)).toBe(settledOff)

		// The established authority is conserved: the model-default activation
		// must NOT be handed its own re-resolution.
		const rebound = bindSessionExecutionPolicy(OWNED_SESSION, minimaxOnPolicy())
		expect(rebound).toBe(settledOff)
		expect(peekSessionExecutionPolicy(OWNED_SESSION)).toBe(settledOff)
		expect(settleSessionExecutionPolicy(OWNED_SESSION)).toBe(settledOff)
	})
})

describe("W2 — explicit lifecycle release", () => {
	it("removes an obsolete decision for its OWN session only", () => {
		const policy = incumbentOffPolicy()
		bindSessionExecutionPolicy(OWNED_SESSION, policy)
		settleSessionExecutionPolicy(OWNED_SESSION)
		const otherId = "correction02-other-session"
		bindSessionExecutionPolicy(otherId, policy)
		unrelatedIds = [otherId]
		try {
			clearSessionExecutionPolicy(OWNED_SESSION)

			// Released: the session has no decision, and its next activation binds
			// its own resolution again (a genuinely new task, not a re-decision).
			expect(peekSessionExecutionPolicy(OWNED_SESSION)).toBeUndefined()
			expect(settleSessionExecutionPolicy(OWNED_SESSION)).toBeUndefined()
			const fresh = minimaxOnPolicy()
			expect(bindSessionExecutionPolicy(OWNED_SESSION, fresh)).toBe(fresh)

			// Release is scoped to the released session.
			expect(peekSessionExecutionPolicy(otherId)).toBe(policy)
		} finally {
			clearSessionExecutionPolicy(otherId)
		}
	})

	it("ordinary sessions do not accumulate unowned handoffs when released", () => {
		const policy = incumbentOffPolicy()
		const ids: string[] = []
		for (let index = 0; index < 400; index += 1) {
			const id = `correction02-released-${index}`
			ids.push(id)
			bindSessionExecutionPolicy(id, policy)
			settleSessionExecutionPolicy(id)
			clearSessionExecutionPolicy(id)
		}
		unrelatedIds = ids
		// Every released session is gone: nothing retained to observe.
		for (const id of ids) expect(peekSessionExecutionPolicy(id)).toBeUndefined()
	})
})
