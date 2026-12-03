/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — the PREDECESSOR boundary.
 *
 * This adapter exposes the predecessor's `cel-js@0.8.2` in-process evaluator
 * through the corrected boundary contract, so that the corrected witnesses
 * can be run against it as a RED baseline.
 *
 * It is deliberately HONEST about what the predecessor implementation can and
 * cannot establish:
 *
 *   - It has NO static type checker, so an undeclared field reference is
 *     admitted (the host's input-key validation is not a substitute).
 *   - It evaluates IN-PROCESS, so a running evaluation cannot be interrupted.
 *     The elapsed-time check is made AFTER the evaluation returns, so the
 *     budget is observed, not ENFORCED, and evaluation cannot be proven to
 *     have begun.
 *   - There is no isolated worker to reap.
 */
import { evaluate as celEvaluate, parse as celParse } from "cel-js"
import { validateInput } from "../host"
import { DEFAULT_LIMITS, type ExecutionLimits } from "../adapters/types"
import type { WorkloadId } from "../contract"
import type {
	AdmittedPolicy,
	CelBoundary,
	CompileResult,
	EvaluationResult,
} from "./types"

export class LegacyCelBoundary implements CelBoundary {
	readonly implementation = "cel-js"
	readonly version = "0.8.2"

	currentIdentity(workload: WorkloadId): string {
		return `${workload}@legacy`
	}

	async compile(source: string, workload: WorkloadId): Promise<CompileResult> {
		const started = performance.now()
		if (Buffer.byteLength(source, "utf8") > DEFAULT_LIMITS.maxSourceBytes) {
			return {
				kind: "REJECTED",
				reason: "source_too_large",
				detail: `${Buffer.byteLength(source, "utf8")} bytes exceeds ${DEFAULT_LIMITS.maxSourceBytes}`,
				elapsedMs: performance.now() - started,
			}
		}
		const parsed = celParse(source)
		if (!parsed.isSuccess) {
			return {
				kind: "REJECTED",
				reason: "parse_error",
				detail: JSON.stringify(parsed.errors).slice(0, 300),
				elapsedMs: performance.now() - started,
			}
		}
		// No static type check exists in this implementation: the policy is
		// admitted regardless of which fields it references.
		return {
			kind: "ADMITTED",
			policy: {
				source,
				workload,
				contractIdentity: `${workload}@legacy`,
				outputType: null,
				artefact: null,
			},
		}
	}

	async evaluate(
		policy: AdmittedPolicy,
		input: unknown,
		limits: ExecutionLimits,
	): Promise<EvaluationResult> {
		const started = performance.now()
		const boundary = "in_process"
		const serialised = JSON.stringify(input ?? {})
		if (Buffer.byteLength(serialised, "utf8") > limits.maxInputBytes) {
			return {
				kind: "FAILURE",
				reason: "input_too_large",
				detail: `${Buffer.byteLength(serialised, "utf8")} bytes exceeds ${limits.maxInputBytes}`,
				elapsedMs: performance.now() - started,
				boundary,
				evaluationStarted: false,
				budgetEnforced: false,
			}
		}
		const accepted = validateInput(policy.workload, input)
		if (!accepted.ok) {
			return {
				kind: "FAILURE",
				reason: "input_rejected",
				detail: `${accepted.reason}: ${accepted.detail}`,
				elapsedMs: performance.now() - started,
				boundary,
				evaluationStarted: false,
				budgetEnforced: false,
			}
		}
		try {
			const value = celEvaluate(policy.source, { h: input })
			const elapsedMs = performance.now() - started
			if (elapsedMs > limits.maxEvaluateMs) {
				// The budget was OBSERVED after the evaluation returned. It was
				// not enforced against a running evaluation.
				return {
					kind: "FAILURE",
					reason: "evaluation_budget_exhausted",
					detail: `evaluation returned after ${elapsedMs.toFixed(1)}ms and was then observed to exceed the ${limits.maxEvaluateMs}ms budget`,
					elapsedMs,
					boundary,
					evaluationStarted: false,
					budgetEnforced: false,
				}
			}
			const out = JSON.stringify(value ?? null)
			if (Buffer.byteLength(out, "utf8") > limits.maxOutputBytes) {
				return {
					kind: "FAILURE",
					reason: "output_too_large",
					detail: `${Buffer.byteLength(out, "utf8")} bytes exceeds ${limits.maxOutputBytes}`,
					elapsedMs,
					boundary,
					evaluationStarted: false,
					budgetEnforced: false,
				}
			}
			return { kind: "DECISION", decision: value, elapsedMs, boundary }
		} catch (error) {
			return {
				kind: "FAILURE",
				reason: "evaluator_error",
				detail: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
				elapsedMs: performance.now() - started,
				boundary,
				evaluationStarted: false,
				budgetEnforced: false,
			}
		}
	}

	async dispose(): Promise<void> {
		/* in-process evaluator: nothing to release */
	}
}
