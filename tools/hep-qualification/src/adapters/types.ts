/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W2 adapter boundary.
 *
 * Conceptual interface from the ACT, expressed for this qualification spike:
 *
 *   compile(source, contract)   -> CheckedPolicy | Rejection
 *   evaluate(policy, input, limits) -> CandidateDecision | EvaluationFailure
 *   validate(candidateDecision, contract) -> AcceptedDecision | Rejection
 *
 * Every adapter MUST share the same fixtures, the same normalisation rules and
 * the same expected decisions. No adapter may add a convenience that is not
 * available to the others.
 */

import type { WorkloadId } from "../contract"

/**
 * A candidate decision.
 *
 * The two object shapes are deliberately ONE type with optional fields rather
 * than a discriminated union: every adapter narrows the value with an
 * `isRecord` guard and then reads `identities` / `status` / `id` off it. With a
 * union, that access is a type error even though the guard has already
 * excluded the wrong member. The runtime shape is still enforced per workload
 * by each adapter's `validate`, which is the authority that matters.
 */
export type Decision =
	| string
	| {
			identities?: string[]
			status?: "RECOMMEND" | "ABSTAIN"
			id?: string | null
	  }

export interface Rejection {
	readonly kind: "REJECTED"
	readonly stage: "compile" | "evaluate" | "validate"
	readonly reason: string
	readonly detail?: string
}

export interface CheckedPolicy {
	readonly kind: "CHECKED"
	readonly language: string
	readonly implementation: string
	readonly implementationVersion: string
	readonly workload: WorkloadId
	/** Exact policy source bytes that were compiled. */
	readonly source: string
	/** Opaque, adapter-internal compiled artefact. */
	readonly artefact: unknown
	readonly sourceBytes: number
}

export interface CandidateDecision {
	readonly kind: "CANDIDATE"
	readonly decision: Decision
}

export interface EvaluationFailure {
	readonly kind: "FAILURE"
	readonly reason: string
	readonly detail?: string
}

export interface AcceptedDecision {
	readonly kind: "ACCEPTED"
	readonly decision: Decision
}

export interface ExecutionLimits {
	/** Maximum accepted policy source size, in bytes. */
	readonly maxSourceBytes: number
	/** Maximum accepted input payload size, in bytes (JSON serialised). */
	readonly maxInputBytes: number
	/** Maximum accepted collection cardinality. */
	readonly maxCollectionCardinality: number
	/** Maximum accepted output size, in bytes (JSON serialised). */
	readonly maxOutputBytes: number
	/**
	 * Maximum total IPC volume the evaluator may write to the host, in bytes.
	 *
	 * This is distinct from `maxOutputBytes`: the output limit caps the size
	 * of the RESULT, this caps the total bytes the evaluator process writes
	 * over the IPC channel.
	 */
	readonly maxIpcBytes: number
	/** Maximum accepted compilation duration, in milliseconds. */
	readonly maxCompileMs: number
	/** Maximum accepted evaluation duration, in milliseconds. */
	readonly maxEvaluateMs: number
}

export interface Adapter {
	readonly language: string
	readonly implementation: string
	readonly implementationVersion: string
	/** Compile a policy source against a contract. Never evaluates. */
	compile(source: string, workload: WorkloadId): CheckedPolicy | Rejection
	/** Evaluate a compiled policy against a bounded input. */
	evaluate(policy: CheckedPolicy, input: unknown, limits: ExecutionLimits): CandidateDecision | EvaluationFailure
	/** Validate a candidate decision against the contract. */
	validate(candidate: Decision, workload: WorkloadId): AcceptedDecision | Rejection
	/** Free adapter resources (child processes, temp dirs). */
	dispose(): Promise<void>
}

export const DEFAULT_LIMITS: ExecutionLimits = {
	maxSourceBytes: 64 * 1024,
	maxInputBytes: 256 * 1024,
	maxCollectionCardinality: 1000,
	maxOutputBytes: 64 * 1024,
	maxIpcBytes: 256 * 1024,
	maxCompileMs: 2000,
	maxEvaluateMs: 200,
}
