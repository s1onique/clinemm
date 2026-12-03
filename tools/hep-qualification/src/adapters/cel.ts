/**
 * CEL adapter (cel-js, MIT, ECMAScript implementation).
 *
 * Observed capability facts (measured, see LANGUAGE-QUALIFICATION.md):
 *  - cel-js 0.8.2 provides parse() and evaluate() only: there is NO static
 *    type checker, NO cost limit, NO sort, NO dyn()/int()/string() macros and
 *    no string methods. Those absences are candidate properties, not adapter
 *    choices, and are recorded as such.
 *  - cel-js map literals reject a `null` value ("invalid_argument: null"),
 *    so an abstaining decision omits the `id` field; the adapter normalises
 *    the missing field to null, exactly as it normalises CUE's "" and Dhall's
 *    `None`.
 */
import { evaluate, parse } from "cel-js"
import { validateInput } from "../host"
import { DEFAULT_LIMITS } from "./types"
import type {
	AcceptedDecision,
	Adapter,
	CandidateDecision,
	CheckedPolicy,
	Decision,
	EvaluationFailure,
	ExecutionLimits,
	Rejection,
} from "./types"

const IMPLEMENTATION = "cel-js"
const IMPLEMENTATION_VERSION = "0.8.2"

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export class CelAdapter implements Adapter {
	readonly language = "CEL"
	readonly implementation = IMPLEMENTATION
	readonly implementationVersion = IMPLEMENTATION_VERSION

	compile(source: string, workload: CheckedPolicy["workload"]): CheckedPolicy | Rejection {
		// Host-enforced source-size bound: a pathological policy is rejected
		// before any parsing work is attempted.
		if (Buffer.byteLength(source, "utf8") > DEFAULT_LIMITS.maxSourceBytes) {
			return { kind: "REJECTED", stage: "compile", reason: "source_too_large" }
		}
		const parsed = parse(source)
		if (!parsed.isSuccess) {
			return {
				kind: "REJECTED",
				stage: "compile",
				reason: "cel_parse_error",
				detail: JSON.stringify(parsed.errors).slice(0, 400),
			}
		}
		return {
			kind: "CHECKED",
			language: this.language,
			implementation: this.implementation,
			implementationVersion: this.implementationVersion,
			workload,
			source,
			artefact: parsed,
			sourceBytes: Buffer.byteLength(source, "utf8"),
		}
	}

	evaluate(
		policy: CheckedPolicy,
		input: unknown,
		limits: ExecutionLimits,
	): CandidateDecision | EvaluationFailure {
		const serialised = JSON.stringify(input ?? {})
		if (Buffer.byteLength(serialised, "utf8") > limits.maxInputBytes) {
			return { kind: "FAILURE", reason: "input_too_large" }
		}
		// Host-enforced input contract: the policy never sees an input that
		// violates the hook contract.
		const accepted = validateInput(policy.workload, input)
		if (!accepted.ok) {
			return { kind: "FAILURE", reason: `input_rejected:${accepted.reason}`, detail: accepted.detail }
		}
		const started = performance.now()
		try {
			const value = evaluate(policy.source, { h: input })
			const elapsed = performance.now() - started
			if (elapsed > limits.maxEvaluateMs) {
				return { kind: "FAILURE", reason: "evaluation_timeout", detail: `${elapsed.toFixed(1)}ms` }
			}
			const decision = this.normalise(value)
			if (decision === undefined) {
				return { kind: "FAILURE", reason: "unrepresentable_decision", detail: JSON.stringify(value) }
			}
			const out = JSON.stringify(decision)
			if (Buffer.byteLength(out, "utf8") > limits.maxOutputBytes) {
				return { kind: "FAILURE", reason: "output_too_large" }
			}
			return { kind: "CANDIDATE", decision }
		} catch (error) {
			return {
				kind: "FAILURE",
				reason: "evaluation_error",
				detail: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
			}
		}
	}

	validate(candidate: Decision, workload: CheckedPolicy["workload"]): AcceptedDecision | Rejection {
		if (workload === "A.compaction") {
			if (typeof candidate !== "string" || !["COMPACT", "DEFER", "USE_DEFAULT"].includes(candidate)) {
				return { kind: "REJECTED", stage: "validate", reason: "invalid_action", detail: String(candidate) }
			}
			return { kind: "ACCEPTED", decision: candidate }
		}
		if (workload === "B.knowledge") {
			if (!isRecord(candidate) || !Array.isArray(candidate.identities)) {
				return { kind: "REJECTED", stage: "validate", reason: "invalid_output_shape" }
			}
			if (!candidate.identities.every((i) => typeof i === "string")) {
				return { kind: "REJECTED", stage: "validate", reason: "non_string_identity" }
			}
			return { kind: "ACCEPTED", decision: { identities: candidate.identities as string[] } }
		}
		if (!isRecord(candidate) || !["RECOMMEND", "ABSTAIN"].includes(String(candidate.status))) {
			return { kind: "REJECTED", stage: "validate", reason: "invalid_output_shape" }
		}
		const id = candidate.id ?? null
		if (candidate.status === "RECOMMEND" && typeof id !== "string") {
			return { kind: "REJECTED", stage: "validate", reason: "missing_recommendation_identity" }
		}
		return {
			kind: "ACCEPTED",
			decision: { status: candidate.status as "RECOMMEND" | "ABSTAIN", id: (id ?? null) as string | null },
		}
	}

	async dispose(): Promise<void> {
		/* in-process evaluator: nothing to release */
	}

	private normalise(value: unknown): Decision | undefined {
		if (typeof value === "string") return value
		if (Array.isArray(value)) {
			if (!value.every((v) => typeof v === "string")) return undefined
			return { identities: value as string[] }
		}
		if (isRecord(value)) {
			if (Array.isArray(value.identities)) {
				if (!value.identities.every((v) => typeof v === "string")) return undefined
				return { identities: value.identities as string[] }
			}
			if (typeof value.status === "string") {
				return {
					status: value.status as "RECOMMEND" | "ABSTAIN",
					id: typeof value.id === "string" ? value.id : null,
				}
			}
		}
		return undefined
	}
}
