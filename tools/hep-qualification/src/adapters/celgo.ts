/**
 * CEL adapter backed by cel-go (Apache-2.0), used as the REFERENCE candidate
 * for CEL because the ECMAScript implementation (cel-js) exposes neither a
 * static type checker nor an evaluation cost limit.
 *
 * The reference evaluator is the small helper under tools/hep-qualification/
 * celgo/, which speaks a JSON protocol over stdin/stdout:
 *
 *   {"expr": "...", "vars": {...}, "limit": <cost limit>}
 *     -> {"ok": true, "value": ..., "type": "...", "cost": n}
 *     -> {"ok": false, "error": "...", "phase": "compile|eval"}
 *
 * The cost limit is enforced BY THE EVALUATOR, so it is a genuine execution
 * bound, unlike a post-hoc timer.
 */
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { SAMPLE_INPUTS } from "../samples"
import { isolatedEnv } from "../isolation"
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

const IMPLEMENTATION = "cel-go"
const IMPLEMENTATION_VERSION = "0.26.1"

/**
 * The evaluator cost budget for one evaluation. cel-go cost units are
 * evaluator-internal, not wall-clock, so this is a separate axis from the
 * wall-clock evaluation limit.
 */
export const DEFAULT_COST_LIMIT = 1_000_000

const TOOL_ROOT = join(import.meta.dirname, "..", "..")

export const resolveCelGoBinary = (): { path: string; available: boolean } => {
	const path = process.env.HEP_CELGO_BIN ?? join(TOOL_ROOT, ".bin", "celeval")
	return { path, available: existsSync(path) }
}

interface CelGoResponse {
	ok: boolean
	value?: unknown
	type?: string
	cost?: number
	error?: string
	phase?: string
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export class CelGoAdapter implements Adapter {
	readonly language = "CEL"
	readonly implementation = IMPLEMENTATION
	readonly implementationVersion = IMPLEMENTATION_VERSION
	private readonly binary: string

	constructor(binary?: string) {
		this.binary = binary ?? resolveCelGoBinary().path
	}

	compile(source: string, workload: CheckedPolicy["workload"]): CheckedPolicy | Rejection {
		if (!existsSync(this.binary)) {
			return {
				kind: "REJECTED",
				stage: "compile",
				reason: "cel_go_binary_unavailable",
				detail: `no cel-go reference evaluator at ${this.binary}`,
			}
		}
		// Type-check only: the expression is compiled against a SAMPLE input of
		// the right shape, so `h` is a declared name and the checker can reject
		// type errors without evaluating anything.
		const res = this.invoke({ expr: source, vars: { h: SAMPLE_INPUTS[workload] }, limit: 0 })
		if (!res.ok && res.phase === "compile") {
			return { kind: "REJECTED", stage: "compile", reason: "cel_go_compile_error", detail: res.error ?? "" }
		}
		return {
			kind: "CHECKED",
			language: this.language,
			implementation: this.implementation,
			implementationVersion: this.implementationVersion,
			workload,
			source,
			artefact: { binary: this.binary },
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
		const started = performance.now()
		const res = this.invoke({ expr: policy.source, vars: { h: input }, limit: DEFAULT_COST_LIMIT })
		const elapsed = performance.now() - started
		if (!res.ok) {
			return {
				kind: "FAILURE",
				reason: res.phase === "compile" ? "cel_go_compile_error" : "cel_go_evaluation_error",
				detail: (res.error ?? "").slice(0, 300),
			}
		}
		if (elapsed > limits.maxEvaluateMs) {
			return { kind: "FAILURE", reason: "evaluation_timeout", detail: `${elapsed.toFixed(1)}ms` }
		}
		const decision = this.normalise(res.value)
		if (decision === undefined) {
			return { kind: "FAILURE", reason: "unrepresentable_decision", detail: JSON.stringify(res.value) }
		}
		const out = JSON.stringify(decision)
		if (Buffer.byteLength(out, "utf8") > limits.maxOutputBytes) {
			return { kind: "FAILURE", reason: "output_too_large" }
		}
		return { kind: "CANDIDATE", decision }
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
		const id = typeof candidate.id === "string" && candidate.id !== "" ? candidate.id : null
		if (candidate.status === "RECOMMEND" && id === null) {
			return { kind: "REJECTED", stage: "validate", reason: "missing_recommendation_identity" }
		}
		return { kind: "ACCEPTED", decision: { status: candidate.status as "RECOMMEND" | "ABSTAIN", id } }
	}

	async dispose(): Promise<void> {
		/* one subprocess per evaluation; nothing to release */
	}

	private invoke(req: { expr: string; vars: Record<string, unknown>; limit: number }): CelGoResponse {
		const res = spawnSync(this.binary, [], {
			input: JSON.stringify(req),
			encoding: "utf8",
			timeout: 10_000,
			// The helper is a pure evaluator, but the child still gets a minimal
			// environment so no host secret is inherited by a policy process.
			env: isolatedEnv(),
		})
		if (!res.stdout) {
			return { ok: false, error: (res.stderr || "cel-go helper failed").slice(0, 300), phase: "eval" }
		}
		try {
			return JSON.parse(res.stdout) as CelGoResponse
		} catch {
			return {
				ok: false,
				error: (res.stderr || res.stdout || "unparseable cel-go output").slice(0, 300),
				phase: "eval",
			}
		}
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
					id: typeof value.id === "string" && value.id !== "" ? value.id : null,
				}
			}
		}
		return undefined
	}
}
