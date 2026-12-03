/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — typed CEL execution boundary.
 *
 * This is the ACT-LOCAL boundary probe required by W3. It is NOT a production
 * attachment point: nothing in the extension imports it.
 *
 * Two properties are implemented by DIFFERENT mechanisms, and the witnesses
 * must be able to tell them apart:
 *
 *   1. ADMISSION happens in this process, in the evaluator's own type
 *      checker. A policy that references a field the declared input schema
 *      does not declare is refused BEFORE any evaluation, including when the
 *      reference sits in a branch the sample input never takes. The refusal
 *      is the evaluator's, not the host's input validation.
 *
 *   2. EVALUATION happens in a CHILD PROCESS (./worker.mjs). The parent
 *      enforces the evaluation budget by killing that child, so the budget is
 *      ENFORCED against a running evaluation rather than measured after it
 *      returned. The child emits an "eval-start" event before the expression
 *      runs, which is the proof that evaluation actually began.
 *
 * The child environment is sanitised and the child holds no host functions:
 * the CEL environment registers only the declared input variable and the CEL
 * built-ins.
 */
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { Environment } from "@marcbachmann/cel-js"
import { validateInput } from "../host"
import { isolatedEnv } from "../isolation"
import { DEFAULT_LIMITS, type ExecutionLimits } from "../adapters/types"
import type { WorkloadId } from "../contract"
import {
	contractIdentity,
	type AdmittedPolicy,
	type CelBoundary,
	type CompileResult,
	type EvaluationResult,
} from "./types"

const WORKER = join(import.meta.dirname, "worker.mjs")
const SCHEMAS = JSON.parse(
	readFileSync(join(import.meta.dirname, "schemas.json"), "utf8"),
) as Record<
	string,
	{ types: Record<string, Record<string, string>>; variable: Record<string, string>; outputType: string }
>

/** Version of the input contract these schemas describe. */
export const CONTRACT_VERSION = "hep-input-contract-v1"

/** Digest of the declared input schema, bound into the contract identity. */
export const schemaDigest = (): string =>
	createHash("sha256").update(JSON.stringify(SCHEMAS)).digest("hex")

/** The identity a policy admitted for `workload` is bound to. */
export const identityFor = (workload: WorkloadId, contractVersion = CONTRACT_VERSION): string =>
	contractIdentity(workload, contractVersion, schemaDigest())

/** Build a CLOSED environment: only the declared variable, only CEL built-ins. */
const buildEnvironment = (workload: WorkloadId): Environment => {
	const spec = SCHEMAS[workload]
	if (!spec) throw new Error(`unknown workload ${workload}`)
	const env = new Environment({ unlistedVariablesAreDyn: false })
	for (const [name, schema] of Object.entries(spec.types ?? {})) {
		env.registerType({ name, schema })
	}
	env.registerVariable("h", { schema: spec.variable })
	return env
}

interface WorkerEvent {
	event?: string
	value?: unknown
	message?: string
	/** Schema digest, reported by the "schema" event. */
	digest?: string
}

/**
 * A monotonically increasing token that identifies one evaluation attempt.
 *
 * A result whose token is no longer the current one is STALE and must not
 * become authoritative.
 */
let generation = 0

export class TypedCelBoundary implements CelBoundary {
	readonly implementation = "@marcbachmann/cel-js"
	readonly version = "8.0.0"

	/**
	 * The contract version this boundary admits against.
	 *
	 * It is a constructor parameter so that the contract-identity witness can
	 * simulate a contract version change: a policy admitted under version N
	 * must not be reusable once the host has moved to version N+1.
	 */
	readonly contractVersion: string

	constructor(contractVersion: string = CONTRACT_VERSION) {
		this.contractVersion = contractVersion
	}

	currentIdentity(workload: WorkloadId): string {
		return identityFor(workload, this.contractVersion)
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
		let check: { valid: boolean; type?: string; error?: { message?: string } }
		try {
			check = buildEnvironment(workload).check(source)
		} catch (error) {
			return {
				kind: "REJECTED",
				reason: "compile_error",
				detail: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
				elapsedMs: performance.now() - started,
			}
		}
		if (!check.valid) {
			return {
				kind: "REJECTED",
				reason: "type_check_failed",
				detail: (check.error?.message ?? "type check failed").slice(0, 300),
				elapsedMs: performance.now() - started,
			}
		}
		return {
			kind: "ADMITTED",
			policy: {
				source,
				workload,
				contractIdentity: identityFor(workload),
				outputType: check.type ?? null,
				artefact: null,
			},
		}
	}


	/**
	 * Evaluate an admitted policy in a child process.
	 *
	 * The budget is enforced by SIGKILLing the child, so `budgetEnforced` is
	 * only true when a RUNNING evaluation was interrupted.
	 */
	async evaluate(
		policy: AdmittedPolicy,
		input: unknown,
		limits: ExecutionLimits,
	): Promise<EvaluationResult> {
		const started = performance.now()
		const boundary = "child_process_worker"

		// Contract identity is checked BEFORE the worker is started: a policy
		// admitted under a different identity must never be evaluated.
		if (policy.contractIdentity !== this.currentIdentity(policy.workload)) {
			return {
				kind: "FAILURE",
				reason: "contract_identity_mismatch",
				detail: `admitted under ${policy.contractIdentity}, current identity ${this.currentIdentity(policy.workload)}`,
				elapsedMs: performance.now() - started,
				boundary,
				evaluationStarted: false,
				budgetEnforced: false,
			}
		}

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

		const token = ++generation
		const request = JSON.stringify({ source: policy.source, input, workload: policy.workload })
		const child = spawn(process.execPath, [WORKER], {
			stdio: ["pipe", "pipe", "pipe"],
			env: isolatedEnv(),
		})

		let stdout = ""
		let stderr = ""
		let evaluationStarted = false
		let budgetEnforced = false
		/**
		 * Worker progress, kept in an object rather than in bare variables.
		 *
		 * The fields are written from stream callbacks, so TypeScript's
		 * control-flow analysis would otherwise keep narrowing them to their
		 * initial values and report the later comparisons as impossible.
		 */
		const state: {
			settled: "result" | "error" | "timeout" | "spawn_error"
			lastEvent: WorkerEvent | undefined
			workerSchemaDigest: string | undefined
		} = { settled: "timeout", lastEvent: undefined, workerSchemaDigest: undefined }

		const timer = setTimeout(() => {
			budgetEnforced = true
			try {
				child.kill("SIGKILL")
			} catch {
				/* the child may already be gone */
			}
		}, limits.maxEvaluateMs)

		const done = new Promise<void>((resolve) => {
			child.stdout.on("data", (chunk: Buffer) => {
				stdout += chunk.toString("utf8")
				const lines = stdout.split("\n")
				for (const line of lines.slice(0, -1)) {
					if (!line.trim()) continue
					let event: WorkerEvent
					try {
						event = JSON.parse(line) as WorkerEvent
					} catch {
						continue
					}
					state.lastEvent = event
					if (event.event === "schema") state.workerSchemaDigest = event.digest
					if (event.event === "eval-start") evaluationStarted = true
					if (event.event === "result") state.settled = "result"
					if (event.event === "error") state.settled = "error"
				}
				stdout = lines[lines.length - 1] ?? ""
			})
			child.stderr.on("data", (chunk: Buffer) => {
				stderr += chunk.toString("utf8")
			})
			child.on("error", () => {
				state.settled = "spawn_error"
				resolve()
			})
			child.on("close", () => resolve())
		})

		child.stdin.end(request)
		await done
		clearTimeout(timer)

		const elapsedMs = performance.now() - started

		// CHECKER / EVALUATOR EQUIVALENCE.
		//
		// The admission check ran in THIS process against the schema loaded
		// here; the evaluation ran in the child against the schema loaded
		// there. If those two schemas differ, the checker and the evaluator
		// implement DIFFERENT contracts and no equivalence can be claimed.
		// The child reports the digest it actually loaded, and it is compared.
		if (state.workerSchemaDigest !== undefined && state.workerSchemaDigest !== schemaDigest()) {
			return {
				kind: "FAILURE",
				reason: "evaluator_error",
				detail: `checker/evaluator contract mismatch: parent schema ${schemaDigest().slice(0, 12)} vs worker schema ${state.workerSchemaDigest.slice(0, 12)}`,
				elapsedMs,
				boundary,
				evaluationStarted,
				budgetEnforced,
			}
		}

		// A late result from a superseded evaluation must never become
		// authoritative.
		if (token !== generation) {
			return {
				kind: "FAILURE",
				reason: "stale_result",
				detail: `token ${token} superseded by ${generation}`,
				elapsedMs,
				boundary,
				evaluationStarted,
				budgetEnforced,
			}
		}

		if (budgetEnforced) {
			return {
				kind: "FAILURE",
				reason: "evaluation_budget_exhausted",
				detail: `child killed after ${limits.maxEvaluateMs}ms budget (evaluationStarted=${evaluationStarted})`,
				elapsedMs,
				boundary,
				evaluationStarted,
				budgetEnforced: true,
			}
		}


		const event = state.lastEvent
		const finalSettled = state.settled

		if (finalSettled === "error" || event?.event === "error") {
			return {
				kind: "FAILURE",
				reason: "evaluator_error",
				detail: (event?.message ?? stderr ?? "evaluator failed").slice(0, 300),
				elapsedMs,
				boundary,
				evaluationStarted,
				budgetEnforced,
			}
		}
		if (finalSettled !== "result" || event?.event !== "result") {
			return {
				kind: "FAILURE",
				reason: "evaluator_error",
				detail: `worker produced no result (${finalSettled}): ${stderr.slice(0, 200)}`,
				elapsedMs,
				boundary,
				evaluationStarted,
				budgetEnforced,
			}
		}

		const out = JSON.stringify(event.value ?? null)
		if (Buffer.byteLength(out, "utf8") > limits.maxOutputBytes) {
			return {
				kind: "FAILURE",
				reason: "output_too_large",
				detail: `${Buffer.byteLength(out, "utf8")} bytes exceeds ${limits.maxOutputBytes}`,
				elapsedMs,
				boundary,
				evaluationStarted,
				budgetEnforced,
			}
		}
		return {
			kind: "DECISION",
			decision: event.value,
			elapsedMs,
			boundary,
		}
	}

	async dispose(): Promise<void> {
		/* one child per evaluation; nothing is retained */
	}
}
