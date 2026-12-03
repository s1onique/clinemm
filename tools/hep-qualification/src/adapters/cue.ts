/**
 * CUE adapter (cue CLI v0.18.0, Apache-2.0).
 *
 * Observed capability facts (measured, see LANGUAGE-QUALIFICATION.md):
 *  - CUE has no `if` expression and no ternary; conditional logic is expressed
 *    through unification/disjunction, and structured selection through
 *    comprehensions (`[for x in xs if cond {x}]`).
 *  - A CUE policy is a VALUE, not a function: it is unified with a data file
 *    inside the same package. The adapter therefore materialises the policy
 *    and the input into one temporary package directory and runs `cue export`.
 *  - CUE has no sort/min/max builtins and no string methods; `strings.Join`
 *    lives in the separate `strings` package.
 *  - `cue export` requires the value to be fully concrete, so an
 *    under-determined policy fails loudly instead of silently defaulting.
 */
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { SAMPLE_INPUTS } from "../samples"
import { validateInput } from "../host"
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

/**
 * The wall-clock budget for ONE subprocess evaluation: the frozen policy
 * budget plus an allowance for the evaluator's own process startup, capped by
 * the policy budget so a zero budget still means "no time at all".
 */
const SUBPROCESS_STARTUP_ALLOWANCE_MS = 200

const subprocessBudget = (limits: ExecutionLimits): number =>
	limits.maxEvaluateMs + Math.min(SUBPROCESS_STARTUP_ALLOWANCE_MS, limits.maxEvaluateMs)

const IMPLEMENTATION = "cue-cli"
const IMPLEMENTATION_VERSION = "0.18.0"

export interface CueBinary {
	readonly path: string
	readonly version: string
}

export const resolveCueBinary = (): CueBinary => {
	const path = process.env.HEP_CUE_BIN ?? join(import.meta.dirname, "..", "..", ".bin", "cue")
	let version = IMPLEMENTATION_VERSION
	try {
		const res = spawnSync(path, ["version"], { encoding: "utf8", timeout: 10_000 })
		if (res.status === 0 && res.stdout.trim()) {
			version = res.stdout.trim().split("\n")[0] ?? IMPLEMENTATION_VERSION
		}
	} catch {
		/* keep default version string */
	}
	return { path, version }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v)

export class CueAdapter implements Adapter {
	readonly language = "CUE"
	readonly implementation = IMPLEMENTATION
	readonly implementationVersion: string
	private readonly binary: CueBinary
	private readonly workDirs: string[] = []

	private constructor(binary: CueBinary) {
		this.binary = binary
		this.implementationVersion = binary.version
	}

	static create(): CueAdapter {
		return new CueAdapter(resolveCueBinary())
	}

	compile(source: string, workload: CheckedPolicy["workload"]): CheckedPolicy | Rejection {
		const dir = mkdtempSync(join(tmpdir(), "hep-cue-compile-"))
		this.workDirs.push(dir)
		try {
			// CUE is a unification language: a policy only type-checks against a
			// concrete input, so compilation unifies the policy with a SAMPLE
			// input of the right shape. The sample is deliberately not a fixture
			// value (see src/samples.ts).
			const packageName = /^\s*package\s+([A-Za-z0-9_]+)/m.exec(source)?.[1]
			writeFileSync(join(dir, "policy.cue"), source)
			writeFileSync(
				join(dir, "input.cue"),
				`${packageName ? `package ${packageName}\n` : ""}input: ${JSON.stringify(SAMPLE_INPUTS[workload])}\n`,
			)
			const res = spawnSync(this.binary.path, ["vet", "./"], {
				cwd: dir,
				encoding: "utf8",
				env: isolatedEnv(),
			})
			if (res.status !== 0) {
				return {
					kind: "REJECTED",
					stage: "compile",
					reason: "cue_vet_error",
					detail: (res.stderr || res.stdout || "").slice(0, 400),
				}
			}
			return {
				kind: "CHECKED",
				language: this.language,
				implementation: this.implementation,
				implementationVersion: this.implementationVersion,
				workload,
				source,
				artefact: { dir },
				sourceBytes: Buffer.byteLength(source, "utf8"),
			}
		} finally {
			rmSync(dir, { recursive: true, force: true })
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
		const dir = mkdtempSync(join(tmpdir(), "hep-cue-eval-"))
		this.workDirs.push(dir)
		try {
			const packageName = /^\s*package\s+([A-Za-z0-9_]+)/m.exec(policy.source)?.[1]
			writeFileSync(join(dir, "policy.cue"), policy.source)
			writeFileSync(
				join(dir, "input.cue"),
				`${packageName ? `package ${packageName}\n` : ""}input: ${JSON.stringify(input)}\n`,
			)
			const started = performance.now()
			const res = spawnSync(this.binary.path, ["export", "./"], {
				cwd: dir,
				encoding: "utf8",
				timeout: subprocessBudget(limits),
				env: isolatedEnv(),
			})
			const elapsed = performance.now() - started
			if (res.error && (res.error as NodeJS.ErrnoException).code === "ETIMEDOUT") {
				return { kind: "FAILURE", reason: "evaluation_timeout", detail: `${elapsed.toFixed(1)}ms` }
			}
			if (res.status !== 0) {
				return {
					kind: "FAILURE",
					reason: "cue_export_error",
					detail: (res.stderr || res.stdout || "").slice(0, 300),
				}
			}
			if (elapsed > subprocessBudget(limits)) {
				return { kind: "FAILURE", reason: "evaluation_timeout", detail: `${elapsed.toFixed(1)}ms` }
			}
			let parsed: unknown
			try {
				parsed = JSON.parse(res.stdout)
			} catch {
				return { kind: "FAILURE", reason: "unparseable_output", detail: res.stdout.slice(0, 200) }
			}
			const decision = this.normalise(parsed)
			if (decision === undefined) {
				return { kind: "FAILURE", reason: "unrepresentable_decision", detail: res.stdout.slice(0, 200) }
			}
			const out = JSON.stringify(decision)
			if (Buffer.byteLength(out, "utf8") > limits.maxOutputBytes) {
				return { kind: "FAILURE", reason: "output_too_large" }
			}
			return { kind: "CANDIDATE", decision }
		} finally {
			rmSync(dir, { recursive: true, force: true })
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
		const id = typeof candidate.id === "string" && candidate.id !== "" ? candidate.id : null
		if (candidate.status === "RECOMMEND" && id === null) {
			return { kind: "REJECTED", stage: "validate", reason: "missing_recommendation_identity" }
		}
		return { kind: "ACCEPTED", decision: { status: candidate.status as "RECOMMEND" | "ABSTAIN", id } }
	}

	async dispose(): Promise<void> {
		for (const dir of this.workDirs.splice(0)) {
			rmSync(dir, { recursive: true, force: true })
		}
	}

	private normalise(value: unknown): Decision | undefined {
		if (!isRecord(value)) return undefined
		const out = "output" in value ? value.output : value
		if (typeof out === "string") return out
		if (!isRecord(out)) return undefined
		if (Array.isArray(out.identities)) {
			if (!out.identities.every((v) => typeof v === "string")) return undefined
			return { identities: out.identities as string[] }
		}
		if (typeof out.identities === "string") {
			return { identities: out.identities === "" ? [] : out.identities.split(",") }
		}
		if (typeof out.status === "string") {
			return {
				status: out.status as "RECOMMEND" | "ABSTAIN",
				id: typeof out.id === "string" && out.id !== "" ? out.id : null,
			}
		}
		return undefined
	}
}

