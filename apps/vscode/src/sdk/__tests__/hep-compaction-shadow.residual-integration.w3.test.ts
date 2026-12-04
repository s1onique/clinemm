/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3) — the BOUNDED
 * RESIDUAL INTEGRATION regression suite.
 *
 * It drives the REAL `HepCompactionShadowRuntime` (the production shadow
 * runtime). The host is a CONTROLLED double, so the evaluation can be held
 * on a gate and the failure classes can be produced deterministically.
 *
 *   R5  The evaluation PREFLIGHT is deferred beyond the synchronous
 *       observation callback: the production compaction seam never pays
 *       for the host's admission work inline.
 *   R6  Disposal is exercised with QUEUED work: every queued observation
 *       receives an explicit drop receipt that retains the identity
 *       captured at observation time.
 *   R7  Disposal is exercised with IN-FLIGHT work: the in-flight
 *       evaluation still produces its receipt.
 *   R8  The TIMEOUT and CANCELLATION classes are conserved in TYPED form
 *       rather than by matching a substring of a disposition string.
 *   R9  The queued, dropped and completed receipts each retain the
 *       ORIGINAL observation identity.
 */

import type { TrustedPolicyHost } from "@cline/policy-host"
import { describe, expect, it } from "vitest"
import { type HepCompactionShadowReceipt, HepCompactionShadowRuntime } from "../hep-compaction-shadow"

/** The identities every receipt carries. */
const IDENTITIES = {
	policySourceSha256: "a".repeat(64),
	evaluatorClosureDigest: "b".repeat(64),
	contractDigest: "c".repeat(64),
	verificationDomain: "compaction_production",
	invariantContract: "mandatory_compaction_invariant",
} as const

/** A real observation, in the shape the production seam publishes. */
const observation = (overrides: Record<string, unknown> = {}) => ({
	sessionId: "session-W3",
	iteration: 1,
	decisionId: "session-W3#1#4",
	decisionOrdinal: 4,
	effectiveMode: "auto" as const,
	requestInputTokens: 870,
	requestTriggerTokens: 900,
	maxInputTokens: 1000,
	underestimateFactor: 1,
	shouldCompact: false,
	compactionInitiated: false,
	...overrides,
})

/** A gate the test releases explicitly. */
const createGate = () => {
	let release: () => void = () => {}
	const promise = new Promise<void>((resolve) => {
		release = resolve
	})
	return { promise, release }
}

/** The typed failure a controlled host reports. */
type Failure = {
	readonly disposition: string
	readonly transportFailureReason?: string
}

/**
 * A controlled host double.
 *
 * It records every invocation, holds the evaluation on a gate, and reports
 * a configurable typed failure.
 */
const createControlledHost = (gate: Promise<void>, failure?: Failure) => {
	const invocations: unknown[] = []
	let disposed = false
	const host = {
		observe: async (options: { invocation: unknown }) => {
			invocations.push(options.invocation)
			await gate
			if (failure) {
				return {
					disposition: failure.disposition,
					decision: "NO_COMPACT",
					applied: false,
					candidate: null,
					reason: `the evaluation failed: ${failure.transportFailureReason ?? "unknown"}`,
					transportFailureReason: failure.transportFailureReason,
					invocation: options.invocation,
					elapsedMs: 1,
					evaluatorMs: 1,
				}
			}
			return {
				disposition: "CANDIDATE_OBSERVED",
				decision: "NO_COMPACT",
				applied: false,
				candidate: "NO_COMPACT",
				invocation: options.invocation,
				elapsedMs: 1,
				evaluatorMs: 1,
			}
		},
		dispose: async () => {
			disposed = true
		},
	}
	return {
		host: host as unknown as TrustedPolicyHost,
		invocations,
		isDisposed: () => disposed,
	}
}

describe("HEP compaction shadow — residual integration (W3)", () => {
	it("R5 — the evaluation PREFLIGHT is deferred beyond the synchronous observation callback", async () => {
		const gate = createGate()
		const { host, invocations } = createControlledHost(gate.promise)

		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: IDENTITIES,
			taskIdProvider: () => "task-W3",
			epochProvider: () => 1,
			publisher: () => {},
		})

		runtime.observeCompactionDecision(observation() as never)

		// SYNCHRONOUSLY, on return from the observation callback, the host
		// has NOT been touched: the production compaction seam pays for no
		// admission work inline.
		expect(invocations.length).toBe(0)
		expect(runtime.inFlight).toBe(0)

		// Once the turn yields, the deferred pump starts the evaluation.
		await new Promise((resolve) => setTimeout(resolve, 5))
		expect(invocations.length).toBe(1)

		gate.release()
		await gate.promise
	})

	it("R6/R7/R9 — disposal with QUEUED and IN-FLIGHT work keeps every observation's identity", async () => {
		const gate = createGate()
		const { host, invocations, isDisposed } = createControlledHost(gate.promise)

		const receipts: HepCompactionShadowReceipt[] = []
		// The FIRST observation resolves one task, the SECOND another. The
		// counter counts RESOLUTIONS, so each observation gets its own.
		let resolutions = 0
		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: IDENTITIES,
			taskIdProvider: () => (resolutions++ === 0 ? "task-first" : "task-second"),
			epochProvider: () => 5,
			publisher: (receipt) => {
				receipts.push(receipt)
			},
			limits: { maxConcurrent: 1, maxQueue: 16 },
		})

		const observations: unknown[] = []

		// 1. The FIRST observation occupies the single worker and is held.
		observations.push(observation({ decisionId: "session-W3#1#4", decisionOrdinal: 4 }))
		runtime.observeCompactionDecision(observations[0] as never)
		await new Promise((resolve) => setTimeout(resolve, 5))
		expect(invocations.length).toBe(1)

		// 2. The SECOND observation is QUEUED behind the held worker.
		observations.push(observation({ decisionId: "session-W3#1#5", decisionOrdinal: 5 }))
		runtime.observeCompactionDecision(observations[1] as never)
		await new Promise((resolve) => setTimeout(resolve, 5))
		expect(runtime.queued).toBe(1)

		// 3. Dispose while one evaluation is IN FLIGHT and one is QUEUED.
		await runtime.dispose()
		expect(isDisposed()).toBe(true)

		// The QUEUED observation is not lost: it receives an EXPLICIT drop
		// receipt that retains ITS OWN observation identity.
		const dropped = receipts.filter((r) => r.disposition === "SHADOW_DROPPED")
		expect(dropped.length).toBe(1)
		expect(dropped[0].taskId).toBe("task-second")
		expect(dropped[0].sessionId).toBe("session-W3")
		expect(dropped[0].decisionId).toBe("session-W3#1#5")
		expect(dropped[0].invocationRevision).toBe(5)
		expect(dropped[0].epoch).toBe(5)

		// 4. The IN-FLIGHT evaluation still produces its receipt, with ITS
		// OWN observation identity.
		gate.release()
		await gate.promise
		await new Promise((resolve) => setTimeout(resolve, 10))

		const completed = receipts.filter((r) => r.disposition !== "SHADOW_DROPPED")
		expect(completed.length).toBe(1)
		expect(completed[0].taskId).toBe("task-first")
		expect(completed[0].decisionId).toBe("session-W3#1#4")
		expect(completed[0].invocationRevision).toBe(4)
		expect(completed[0].epoch).toBe(5)

		// R9 — the queued, dropped and completed receipts all carry the
		// identity captured at OBSERVATION TIME, and each carries its own.
		expect(dropped[0].taskId).not.toBe(completed[0].taskId)
	})

	it("R8 — the TIMEOUT and CANCELLATION classes are conserved in TYPED form", async () => {
		const cases: readonly {
			readonly name: string
			readonly reason: string
			readonly expected: string
		}[] = [
			{ name: "evaluation budget exhausted", reason: "evaluation_budget_exhausted", expected: "SHADOW_TIMEOUT" },
			{ name: "compile budget exhausted", reason: "compile_budget_exhausted", expected: "SHADOW_TIMEOUT" },
			{ name: "cancelled", reason: "cancelled", expected: "SHADOW_CANCELLED" },
			{ name: "evaluator error", reason: "evaluator_error", expected: "SHADOW_REJECTED" },
		]

		for (const entry of cases) {
			const gate = createGate()
			const { host } = createControlledHost(gate.promise, {
				disposition: "FALLBACK_EVALUATION_FAILED",
				transportFailureReason: entry.reason,
			})
			const receipts: HepCompactionShadowReceipt[] = []
			const runtime = new HepCompactionShadowRuntime({
				host,
				policySource: "// packaged policy",
				identities: IDENTITIES,
				taskIdProvider: () => "task-W3",
				epochProvider: () => 1,
				publisher: (receipt) => {
					receipts.push(receipt)
				},
			})

			runtime.observeCompactionDecision(observation() as never)
			await new Promise((resolve) => setTimeout(resolve, 5))
			gate.release()
			await gate.promise
			await new Promise((resolve) => setTimeout(resolve, 10))

			expect(receipts.length, entry.name).toBe(1)
			expect(receipts[0].disposition, entry.name).toBe(entry.expected)
			// The effective decision is ALWAYS the incumbent.
			expect(receipts[0].effectiveDecision, entry.name).toBe(receipts[0].incumbent)
		}
	})
})
