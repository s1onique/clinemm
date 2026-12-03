/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — execution-boundary contract.
 *
 * The predecessor's `Adapter` interface could not express the distinctions
 * this correction requires, so the corrected witnesses run against this
 * narrower, explicitly-typed boundary contract instead.
 *
 * The contract exists so that a witness can say WHICH boundary was actually
 * reached, instead of collapsing every refusal into a boolean:
 *
 *   - admission (compile-time) refused, or admitted?
 *   - evaluation began at all?
 *   - was the budget ENFORCED (interrupting a running evaluation), or merely
 *     measured after it returned?
 *   - was the refusal an OUTPUT limit, an EVALUATION budget, or an INPUT
 *     admission rejection? These are three different properties.
 */
import type { WorkloadId } from "../contract"
import type { ExecutionLimits } from "../adapters/types"

/** Why an evaluation failed. The values are NOT interchangeable. */
export type FailureReason =
	/** The supplied input violated the declared input contract. */
	| "input_rejected"
	/** The supplied input exceeded the frozen input size / cardinality limits. */
	| "input_too_large"
	/** The produced result exceeded the frozen output size limit. */
	| "output_too_large"
	/** The evaluation budget was ENFORCED against a running evaluation. */
	| "evaluation_budget_exhausted"
	/** The evaluator itself failed (e.g. an evaluation error). */
	| "evaluator_error"
	/** The policy was admitted against a different contract identity. */
	| "contract_identity_mismatch"
	/** The policy was refused at admission (parse or type check). */
	| "compile_rejected"
	/** The implementation cannot establish this property at all. */
	| "unsupported_property"
	/** A late result arrived after the evaluation was superseded. */
	| "stale_result"

export interface AdmittedPolicy {
	readonly source: string
	readonly workload: WorkloadId
	/**
	 * Identity of the contract this policy was admitted against. A policy
	 * admitted for one identity MUST NOT be reusable under another.
	 */
	readonly contractIdentity: string
	/** The statically inferred output type, when the implementation has one. */
	readonly outputType: string | null
	/** Opaque, implementation-internal compiled artefact. */
	readonly artefact: unknown
}

export type CompileResult =
	| { kind: "ADMITTED"; policy: AdmittedPolicy }
	| { kind: "REJECTED"; reason: string; detail?: string; elapsedMs: number }

export type EvaluationResult =
	| {
			kind: "DECISION"
			decision: unknown
			elapsedMs: number
			/** Which boundary the decision was produced across. */
			boundary: string
	  }
	| {
			kind: "FAILURE"
			reason: FailureReason
			detail?: string
			elapsedMs: number
			boundary: string
			/**
			 * TRUE only when the evaluator was PROVEN to have begun executing
			 * the policy. A post-return elapsed-time measurement cannot set
			 * this to true.
			 */
			evaluationStarted: boolean
			/**
			 * TRUE only when the budget was ENFORCED against a running
			 * evaluation (interrupted), not merely observed afterwards.
			 */
			budgetEnforced: boolean
	  }

/**
 * The boundary under qualification.
 *
 * `compile` performs ADMISSION only: it never evaluates, and it must be able
 * to refuse a policy that references a field the declared contract does not
 * declare, including a reference in a branch the sample input never takes.
 */
export interface CelBoundary {
	readonly implementation: string
	readonly version: string
	/**
	 * The contract identity this boundary CURRENTLY admits against.
	 *
	 * A policy carries the identity it was admitted under. Reusing it under a
	 * different identity must be refused before evaluation.
	 */
	currentIdentity(workload: WorkloadId): string
	/** Admission: parse plus every static check the implementation performs. */
	compile(source: string, workload: WorkloadId): Promise<CompileResult>
	/** Evaluation against an already-admitted policy and a bounded input. */
	evaluate(
		policy: AdmittedPolicy,
		input: unknown,
		limits: ExecutionLimits,
	): Promise<EvaluationResult>
	/** Release any resources (child processes, workers). */
	dispose(): Promise<void>
}

/**
 * The contract identity a policy is admitted against.
 *
 * It binds the workload, the contract version and the declared input schema,
 * so that "reuse an admitted policy under a different contract identity" is a
 * decidable question rather than a guess.
 */
export const contractIdentity = (
	workload: WorkloadId,
	contractVersion: string,
	schemaDigest: string,
): string => `${workload}@${contractVersion}#${schemaDigest}`
