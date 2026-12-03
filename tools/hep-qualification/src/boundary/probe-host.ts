/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — ACT-local probe host.
 *
 * A minimal host that owns AUTHORITATIVE STATE and applies a candidate
 * decision to it. It exists so that the containment witnesses (S18, S20) can
 * observe state conservation across an evaluator failure: the authoritative
 * state must be byte-identical before and after a failed evaluation, and the
 * host must still accept a decision afterwards.
 *
 * This is NOT a production host framework. It is a probe, and it is not
 * attached to any production code path.
 */
import type { CelBoundary, EvaluationResult } from "./types"

export interface AuthoritativeState {
	/** The decision the host is currently acting on, or null. */
	readonly appliedDecision: unknown
	/** Monotonic counter of decisions actually applied. */
	readonly appliedCount: number
}

/**
 * What the host did with an evaluation attempt.
 *
 * The disposition is DISTINCT from the authoritative state: a fallback is an
 * explicit refusal to act, not a decision, so it must never be counted as an
 * applied decision. A witness that only looked at `appliedCount` would not
 * be able to tell "the evaluator failed and the host fell back" from "the
 * evaluator failed and the host silently did nothing".
 */
export type Disposition =
	| "DECISION_APPLIED"
	/** The evaluator failed; the host fell back to its declared default. */
	| "FALLBACK"
	/** The policy was refused before evaluation; the host fell back. */
	| "REJECTED_AT_ADMISSION"

export interface ProbeRunOutcome {
	readonly result: EvaluationResult
	readonly applied: boolean
	readonly disposition: Disposition
	/** The fallback the host would act on, when the disposition is a fallback. */
	readonly fallback: unknown
}

export interface ProbeHost {
	readonly boundary: CelBoundary
	/** The authoritative state, as an immutable snapshot. */
	state(): AuthoritativeState
	/**
	 * Run a policy and apply its decision ONLY when the evaluation produced a
	 * decision that passed the host's own validation.
	 */
	run(
		source: string,
		workload: "A.compaction" | "B.knowledge" | "C.scheduling",
		input: unknown,
		limits: import("../adapters/types").ExecutionLimits,
	): Promise<ProbeRunOutcome>
	dispose(): Promise<void>
}

/**
 * The host's declared fallback for each workload.
 *
 * A fallback is an EXPLICIT disposition: it names the decision the host would
 * act on when the evaluator could not produce one. It is never counted as an
 * applied decision, so the authoritative state still reflects only real
 * decisions.
 */
export const FALLBACKS: Record<string, unknown> = {
	"A.compaction": "USE_DEFAULT",
	"B.knowledge": [],
	"C.scheduling": { status: "ABSTAIN", id: null },
}

export const createProbeHost = (boundary: CelBoundary): ProbeHost => {
	let appliedDecision: unknown = null
	let appliedCount = 0
	return {
		boundary,
		state: () => ({ appliedDecision, appliedCount }),
		run: async (source, workload, input, limits) => {
			const admitted = await boundary.compile(source, workload)
			if (admitted.kind === "REJECTED") {
				return {
					result: {
						kind: "FAILURE",
						reason: "compile_rejected",
						detail: admitted.reason,
						elapsedMs: admitted.elapsedMs,
						boundary: "admission",
						evaluationStarted: false,
						budgetEnforced: false,
					},
					applied: false,
					disposition: "REJECTED_AT_ADMISSION",
					fallback: FALLBACKS[workload],
				}
			}
			const result = await boundary.evaluate(admitted.policy, input, limits)
			if (result.kind === "DECISION") {
				appliedDecision = result.decision
				appliedCount += 1
				return { result, applied: true, disposition: "DECISION_APPLIED", fallback: null }
			}
			// The evaluator failed: the host falls back EXPLICITLY, and the
			// authoritative state is left untouched.
			return { result, applied: false, disposition: "FALLBACK", fallback: FALLBACKS[workload] }
		},
		dispose: () => boundary.dispose(),
	}
}
