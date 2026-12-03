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
	): Promise<{ result: EvaluationResult; applied: boolean }>
	dispose(): Promise<void>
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
				}
			}
			const result = await boundary.evaluate(admitted.policy, input, limits)
			if (result.kind === "DECISION") {
				appliedDecision = result.decision
				appliedCount += 1
				return { result, applied: true }
			}
			return { result, applied: false }
		},
		dispose: () => boundary.dispose(),
	}
}
