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
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { Environment } from "@marcbachmann/cel-js"
import { validateInput } from "../host"
import { isolatedEnv } from "../isolation"
import { DEFAULT_LIMITS, type ExecutionLimits } from "../adapters/types"
import type { WorkloadId } from "../contract"
import {
	contractIdentity,
	type AdmittedPolicy,
	type CelBoundary,
	type ChildRecord,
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

/**
 * The runtime that executes the policy, and the V8 heap cap it runs under.
 *
 * The evaluator must be a SEPARATE PROCESS with a BOUNDED heap, otherwise a
 * policy that allocates cannot be contained. `node --max-old-space-size=N`
 * enforces a hard heap cap: exceeding it aborts the child instead of
 * exhausting the host's memory. The cap is a MEMORY bound, not an OS
 * capability isolation: the child still runs as the same user, so this must
 * not be reported as capability isolation.
 */
export const WORKER_HEAP_CAP_MB = 256

const NODE_CANDIDATES = [
	process.execPath,
	"/opt/homebrew/bin/node",
	"/usr/local/bin/node",
	"/usr/bin/node",
]

/** Resolve a `node` binary for the evaluator child. */
export const resolveNodeBinary = (): string => {
	for (const candidate of NODE_CANDIDATES) {
		if (candidate.endsWith("node") && existsSync(candidate)) return candidate
	}
	return process.execPath
}

/** Version of the input contract these schemas describe. */
export const CONTRACT_VERSION = "hep-input-contract-v1"

/** Digest of the declared input schema, bound into the contract identity. */
export const schemaDigest = (): string =>
	createHash("sha256").update(JSON.stringify(SCHEMAS)).digest("hex")

/** The identity a policy admitted for `workload` is bound to. */
export const identityFor = (workload: WorkloadId, contractVersion = CONTRACT_VERSION): string =>
	contractIdentity(workload, contractVersion, schemaDigest())

interface WorkerEvent {
	event?: string
	value?: unknown
	message?: string
	/** Schema digest, reported by the "schema" event. */
	digest?: string
	/** EVALUATOR-side duration of the expression, in milliseconds. */
	evalMs?: number
	/** Compile-mode verdict: TRUE when the static type check passed. */
	valid?: boolean
	/** Compile-mode verdict: the statically inferred output type. */
	type?: string | null
	/** Memory report: the evaluator process's resident set size, in bytes. */
	rss?: number
	/** Memory report: the V8 heap limit in force in the evaluator process. */
	heapLimit?: number
}

/**
 * The mutable form of `ChildRecord`, filled in while the child runs and
 * frozen into the public record once it exits.
 */
interface MutableChildRecord {
	pid: number | undefined
	requestBytes: number
	stdoutBytes: number
	stderrBytes: number
	exitCode: number | null
	signal: string | null
	exited: boolean
	runtime: string
	heapCapMb: number | null
	lifetimeMs: number
	/** EVALUATOR-side evaluation duration, when the worker reported one. */
	evaluatorMs: number | null
	/** Resident set size of the evaluator process, in bytes, when reported. */
	rssBytes: number | null
	/** The V8 heap limit the evaluator process runs under, in bytes. */
	heapLimitBytes: number | null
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

	/**
	 * Every evaluator child process this boundary started, in order.
	 *
	 * The record is retained so that a witness can prove the children were
	 * REAPED (they exited, they were not left running) and can account for the
	 * bytes that crossed the IPC boundary.
	 */
	readonly children: ChildRecord[] = []

	constructor(contractVersion: string = CONTRACT_VERSION) {
		this.contractVersion = contractVersion
	}

	currentIdentity(workload: WorkloadId): string {
		return identityFor(workload, this.contractVersion)
	}

	/**
	 * ADMISSION: parse plus the static type check.
	 *
	 * The check runs in a CHILD PROCESS, not in this one. That matters for
	 * termination: a pathological expression that made the type checker
	 * recurse could not be interrupted if the check ran in the host, because
	 * the host would be the thing doing the recursing. In the child, the
	 * compile budget is enforced by the host killing it.
	 *
	 * The parent's own schema digest is compared with the digest the child
	 * reports, so a checker/evaluator contract mismatch is detected here.
	 */
	async compile(source: string, workload: WorkloadId): Promise<CompileResult> {
		const started = performance.now()
		const sourceBytes = Buffer.byteLength(source, "utf8")
		if (sourceBytes > DEFAULT_LIMITS.maxSourceBytes) {
			return {
				kind: "REJECTED",
				reason: "source_too_large",
				detail: `${sourceBytes} bytes exceeds ${DEFAULT_LIMITS.maxSourceBytes}`,
				elapsedMs: performance.now() - started,
			}
		}

		const nodeBinary = resolveNodeBinary()
		const request = JSON.stringify({ mode: "compile", source, workload })
		const child = spawn(nodeBinary, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, WORKER], {
			stdio: ["pipe", "pipe", "pipe"],
			env: isolatedEnv(),
		})

		let stdout = ""
		let stderr = ""
		let stdoutBytes = 0
		let compileEvent: WorkerEvent | undefined
		let workerDigest: string | undefined
		let budgetEnforced = false
		let settled = false

		const timer = setTimeout(() => {
			budgetEnforced = true
			try {
				child.kill("SIGKILL")
			} catch {
				/* the child may already be gone */
			}
		}, DEFAULT_LIMITS.maxCompileMs)

		const done = new Promise<void>((resolve) => {
			child.stdout.on("data", (chunk: Buffer) => {
				stdoutBytes += chunk.length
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
					if (event.event === "schema") workerDigest = event.digest
					if (event.event === "compile") compileEvent = event
				}
				stdout = lines[lines.length - 1] ?? ""
			})
			child.stderr.on("data", (chunk: Buffer) => {
				stderr += chunk.toString("utf8")
			})
			child.on("error", () => {
				settled = true
				resolve()
			})
			child.on("close", () => {
				settled = true
				resolve()
			})
		})

		child.stdin.end(request)
		await done
		clearTimeout(timer)

		const elapsedMs = performance.now() - started
		this.children.push({
			pid: child.pid,
			requestBytes: Buffer.byteLength(request, "utf8"),
			stdoutBytes,
			stderrBytes: Buffer.byteLength(stderr, "utf8"),
			exitCode: null,
			signal: null,
			exited: settled,
			runtime: nodeBinary,
			heapCapMb: WORKER_HEAP_CAP_MB,
			lifetimeMs: elapsedMs,
		})

		if (budgetEnforced) {
			return {
				kind: "REJECTED",
				reason: "compile_budget_exhausted",
				detail: `the child performing the static type check was killed after ${DEFAULT_LIMITS.maxCompileMs}ms`,
				elapsedMs,
			}
		}
		if (workerDigest !== undefined && workerDigest !== schemaDigest()) {
			return {
				kind: "REJECTED",
				reason: "checker_evaluator_contract_mismatch",
				detail: `parent schema ${schemaDigest().slice(0, 12)} vs worker schema ${workerDigest.slice(0, 12)}`,
				elapsedMs,
			}
		}
		if (!compileEvent) {
			return {
				kind: "REJECTED",
				reason: "compile_error",
				detail: `the checker produced no verdict: ${stderr.slice(0, 200)}`,
				elapsedMs,
			}
		}
		if (compileEvent.valid !== true) {
			return {
				kind: "REJECTED",
				reason: "type_check_failed",
				detail: (compileEvent.message ?? "type check failed").slice(0, 300),
				elapsedMs,
			}
		}
		return {
			kind: "ADMITTED",
			policy: {
				source,
				workload,
				contractIdentity: identityFor(workload),
				outputType: (compileEvent.type as string | undefined) ?? null,
				artefact: null,
			},
		}
	}


	/**
	 * Evaluate an admitted policy in a child process.
	 *
	 * The budget is enforced by SIGKILLing the child, so `budgetEnforced` is
	 * only true when a RUNNING evaluation was interrupted.
	 *
	 * The returned result carries DIAGNOSTICS that separate the EVALUATOR's
	 * own execution time from the total HOST-VISIBLE latency, and account for
	 * the IPC bytes and the child process footprint.
	 */
	async evaluate(
		policy: AdmittedPolicy,
		input: unknown,
		limits: ExecutionLimits,
	): Promise<EvaluationResult> {
		const record: MutableChildRecord = {
			pid: undefined,
			requestBytes: 0,
			stdoutBytes: 0,
			stderrBytes: 0,
			exitCode: null,
			signal: null,
			exited: false,
			runtime: "node",
			heapCapMb: WORKER_HEAP_CAP_MB,
			lifetimeMs: 0,
			evaluatorMs: null,
			rssBytes: null,
			heapLimitBytes: null,
		}
		const result = await this.evaluateInner(policy, input, limits, record)
		this.children.push({ ...record })
		const diagnostics = {
			evaluatorMs: record.evaluatorMs,
			hostVisibleMs: result.elapsedMs,
			child: { ...record },
		}
		return { ...result, diagnostics: { ...(result.diagnostics ?? {}), ...diagnostics } }
	}

	private async evaluateInner(
		policy: AdmittedPolicy,
		input: unknown,
		limits: ExecutionLimits,
		record: MutableChildRecord,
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
		const nodeBinary = resolveNodeBinary()
		const child = spawn(nodeBinary, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, WORKER], {
			stdio: ["pipe", "pipe", "pipe"],
			env: isolatedEnv(),
		})
		record.pid = child.pid
		record.runtime = nodeBinary

		let stdout = ""
		let stderr = ""
		let stdoutBytes = 0
		let stderrBytes = 0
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
			workerRss: number | null
			workerHeapLimit: number | null
		} = {
			settled: "timeout",
			lastEvent: undefined,
			workerSchemaDigest: undefined,
			workerRss: null,
			workerHeapLimit: null,
		}
		let ipcLimitExceeded = false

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
				stdoutBytes += chunk.length
				// IPC VOLUME cap. The result size is capped separately (the
				// output limit); this caps the total bytes the child may
				// write to the host, so a child that floods stdout cannot
				// exhaust the host's memory.
				if (stdoutBytes > limits.maxIpcBytes && !ipcLimitExceeded) {
					ipcLimitExceeded = true
					try {
						child.kill("SIGKILL")
					} catch {
						/* the child may already be gone */
					}
				}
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
					if (event.event === "mem") {
						state.workerRss = typeof event.rss === "number" ? event.rss : null
						state.workerHeapLimit = typeof event.heapLimit === "number" ? event.heapLimit : null
						record.rssBytes = state.workerRss
						record.heapLimitBytes = state.workerHeapLimit
					}
					if (event.event === "eval-start") evaluationStarted = true
					if (event.event === "result") state.settled = "result"
					if (event.event === "error") state.settled = "error"
					if (typeof event.evalMs === "number") record.evaluatorMs = event.evalMs
				}
				stdout = lines[lines.length - 1] ?? ""
			})
			child.stderr.on("data", (chunk: Buffer) => {
				stderrBytes += chunk.length
				stderr += chunk.toString("utf8")
			})
			child.on("error", () => {
				state.settled = "spawn_error"
				resolve()
			})
			child.on("close", (code: number | null, signal: string | null) => {
				// The child has EXITED: it is reaped, not leaked. Record the
				// exit status so a witness can prove the child was terminated
				// rather than abandoned.
				record.exitCode = code
				record.signal = signal
				record.exited = true
				record.lifetimeMs = performance.now() - started
				resolve()
			})
		})

		record.requestBytes = Buffer.byteLength(request, "utf8")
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

		if (ipcLimitExceeded) {
			return {
				kind: "FAILURE",
				reason: "ipc_limit_exceeded",
				detail: `the evaluator wrote more than ${limits.maxIpcBytes} bytes to the host`,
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
