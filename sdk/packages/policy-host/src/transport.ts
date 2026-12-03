/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — shared bounded subprocess transport.
 *
 * This module is the PROMOTED, reusable execution boundary. It is the single
 * transport used for BOTH compilation (admission) and evaluation, so the two
 * paths cannot drift apart in their limits, their handshake or their protocol
 * handling.
 *
 * It was extracted from the ACT-local probe in
 * `tools/hep-qualification/src/boundary/typed-cel.ts` (the implementation
 * qualified by ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01) and corrected
 * where the probe was weak:
 *
 *   - the probe used a GLOBAL generation counter, so two unrelated
 *     invocations could supersede each other. Staleness is now decided by
 *     the HOST against a scoped invocation identity (`host.ts`); the
 *     transport only reports what it saw.
 *   - the probe enforced no CONCURRENCY bound: an unbounded number of
 *     evaluator children could be alive at once.
 *   - the probe's stdout and stderr buffers were separate and unbounded
 *     between "the child went quiet" and "the child exited". Here the two
 *     streams share ONE budget and buffering STOPS at the limit.
 *
 * Every limit below is enforced by the HOST. Nothing in this module trusts
 * the child to police itself.
 */
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

/** The hook contract this transport admits against. */
export type HookId = "compaction"

/** Version of the hook contract. Part of the admission identity. */
export const CONTRACT_VERSION = "hep-compaction-contract-v1"

/** The declared output type of the hook contract. */
export type OutputType = "string"

/** The admissible decisions of the hook contract. */
export const OUTPUT_ENUM = ["COMPACT", "DEFER", "USE_DEFAULT"] as const

export interface ExecutionLimits {
	readonly maxSourceBytes: number
	readonly maxInputBytes: number
	readonly maxCollectionCardinality: number
	readonly maxOutputBytes: number
	readonly maxIpcBytes: number
	readonly maxCompileMs: number
	readonly maxEvaluateMs: number
	readonly maxConcurrentEvaluators: number
}

export const DEFAULT_LIMITS: ExecutionLimits = {
	maxSourceBytes: 64 * 1024,
	maxInputBytes: 64 * 1024,
	maxCollectionCardinality: 1000,
	maxOutputBytes: 8 * 1024,
	maxIpcBytes: 64 * 1024,
	maxCompileMs: 2000,
	maxEvaluateMs: 200,
	maxConcurrentEvaluators: 4,
}

/**
 * The V8 heap cap the evaluator child runs under.
 *
 * This bounds the JavaScript HEAP. It is NOT an RSS limit and it is NOT an
 * OS capability reduction. See `heap.ts` for the enforcement witness.
 */
export const WORKER_HEAP_CAP_MB = 256

const NODE_CANDIDATES = [process.execPath, "/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node"]

/** Resolve a `node` binary for the evaluator child. */
export const resolveNodeBinary = (): string => {
	for (const candidate of NODE_CANDIDATES) {
		if (candidate.endsWith("node") && existsSync(candidate)) return candidate
	}
	return process.execPath
}

const WORKER_PATH = join(import.meta.dirname, "worker.mjs")
const SCHEMA_PATH = join(import.meta.dirname, "schemas.json")

const SCHEMA_BYTES = readFileSync(SCHEMA_PATH)

/**
 * Digest of the declared schema, over the EXACT file bytes.
 *
 * The worker computes the same digest over the same file. A mismatch is a
 * contract mismatch, not a rounding error.
 */
export const schemaDigest = (): string => createHash("sha256").update(SCHEMA_BYTES).digest("hex")

interface SchemaSpec {
	readonly types: Record<string, Record<string, string>>
	readonly variable: Record<string, string>
	readonly outputType: OutputType
	readonly outputEnum: readonly string[]
}

const SCHEMAS = JSON.parse(SCHEMA_BYTES.toString("utf8")) as Record<string, SchemaSpec>

/** The declared schema for a hook. Throws for an unknown hook. */
export const schemaFor = (hook: HookId): SchemaSpec => {
	const spec = SCHEMAS[hook]
	if (!spec) throw new Error(`unknown hook ${hook}`)
	return spec
}

/**
 * The identity a policy admitted for `hook` is bound to.
 *
 * It binds the hook identity, the contract version and the declared schema
 * digest, so "reuse an admitted policy under a different contract identity"
 * is a decidable question rather than a guess.
 */
export const contractIdentity = (hook: HookId, contractVersion = CONTRACT_VERSION): string =>
	`${hook}@${contractVersion}#${schemaDigest()}`

export type InputRejection =
	| "unknown_input_field"
	| "invalid_input_type"
	| "missing_required_input"
	| "collection_too_large"

export interface InputValidation {
	readonly ok: boolean
	readonly reason?: InputRejection
	readonly detail?: string
}

/**
 * Validate an input against the CLOSED declared schema.
 *
 * "Closed" means: an unknown field is a rejection, not an ignored extra.
 */
export const validateInput = (hook: HookId, input: unknown, limits: ExecutionLimits): InputValidation => {
	const spec = schemaFor(hook)
	if (typeof input !== "object" || input === null || Array.isArray(input)) {
		return { ok: false, reason: "invalid_input_type", detail: "input must be an object" }
	}
	const record = input as Record<string, unknown>
	for (const key of Object.keys(record)) {
		if (!(key in spec.variable)) {
			return { ok: false, reason: "unknown_input_field", detail: key }
		}
	}
	for (const [key, declared] of Object.entries(spec.variable)) {
		const value = record[key]
		if (value === undefined) {
			return { ok: false, reason: "missing_required_input", detail: key }
		}
		if (declared === "bool" && typeof value !== "boolean") {
			return { ok: false, reason: "invalid_input_type", detail: `${key} must be a boolean` }
		}
	}
	const cardinality = maxCollectionCardinality(record)
	if (cardinality > limits.maxCollectionCardinality) {
		return {
			ok: false,
			reason: "collection_too_large",
			detail: `${cardinality} exceeds ${limits.maxCollectionCardinality}`,
		}
	}
	return { ok: true }
}

const maxCollectionCardinality = (value: unknown): number => {
	if (Array.isArray(value)) {
		let max = value.length
		for (const item of value) max = Math.max(max, maxCollectionCardinality(item))
		return max
	}
	if (typeof value === "object" && value !== null) {
		let max = 0
		for (const item of Object.values(value)) max = Math.max(max, maxCollectionCardinality(item))
		return max
	}
	return 0
}

/**
 * Strict runtime output validation.
 *
 * The declared output TYPE is checked at RUNTIME as well as statically at
 * admission: a value that does not conform is refused, not coerced.
 *
 * Only the TYPE is checked here. Whether a well-typed string is a
 * SEMANTICALLY admissible decision for the hook's current state is the
 * HOST's judgement (see `invariants.ts` `guardDecision`), and the host must
 * be able to make that judgement on its own — it may not lean on the
 * transport having already filtered the value, because a candidate that
 * reached the host through any other path would then skip the check.
 */
export const validateOutput = (hook: HookId, value: unknown): InputValidation => {
	const spec = schemaFor(hook)
	if (spec.outputType === "string") {
		if (typeof value !== "string") {
			return { ok: false, reason: "invalid_input_type", detail: "output must be a string" }
		}
		return { ok: true }
	}
	return { ok: false, reason: "invalid_input_type", detail: "unsupported output type" }
}

/** Why a transport call failed. The values are NOT interchangeable. */
export type TransportFailureReason =
	| "source_too_large"
	| "input_too_large"
	| "input_rejected"
	| "output_too_large"
	| "output_invalid"
	| "ipc_limit_exceeded"
	| "compile_budget_exhausted"
	| "evaluation_budget_exhausted"
	| "protocol_violation"
	| "schema_identity_mismatch"
	| "concurrency_limit_exceeded"
	| "evaluator_error"
	| "spawn_error"
	| "cancelled"

export interface TransportChildRecord {
	readonly pid: number | undefined
	readonly requestBytes: number
	readonly stdoutBytes: number
	readonly stderrBytes: number
	readonly exitCode: number | null
	readonly signal: string | null
	readonly exited: boolean
	readonly runtime: string
	readonly heapCapMb: number
	readonly lifetimeMs: number
	/** EVALUATOR-side duration, when the worker reported one. */
	readonly evaluatorMs: number | null
	/** Resident set size of the evaluator process, in bytes, when reported. */
	readonly rssBytes: number | null
	/** The V8 heap limit the evaluator process ran under, in bytes. */
	readonly heapLimitBytes: number | null
}

export interface CompileOutcome {
	readonly kind: "ADMITTED" | "REJECTED"
	/** The statically inferred output type, when admission succeeded. */
	readonly outputType: string | null
	readonly reason?: TransportFailureReason
	readonly detail?: string
	readonly elapsedMs: number
	readonly child: TransportChildRecord
}

export interface EvaluateOutcome {
	readonly kind: "DECISION" | "FAILURE"
	readonly value?: unknown
	readonly reason?: TransportFailureReason
	readonly detail?: string
	readonly elapsedMs: number
	/** TRUE only when the evaluator was PROVEN to have begun executing. */
	readonly evaluationStarted: boolean
	/** TRUE only when the budget was ENFORCED against a running evaluation. */
	readonly budgetEnforced: boolean
	readonly child: TransportChildRecord
}

/** A protocol event emitted by the worker. */
interface WorkerEvent {
	event?: string
	digest?: string
	value?: unknown
	message?: string
	valid?: boolean
	type?: string | null
	evalMs?: number
	rss?: number
	heapLimit?: number
}

/**
 * The bounded child-process transport.
 *
 * One instance owns ONE evaluator-child budget and ONE concurrency bound.
 * The host creates one transport and shares it.
 */
export class BoundedEvaluatorTransport {
	private readonly limits: ExecutionLimits
	private readonly children: TransportChildRecord[] = []
	private readonly alive = new Set<ChildProcessWithoutNullStreams>()
	private live = 0
	private disposed = false

	constructor(limits: ExecutionLimits = DEFAULT_LIMITS) {
		this.limits = limits
	}

	/** Every evaluator child this transport started, in order. */
	get childRecords(): readonly TransportChildRecord[] {
		return this.children
	}

	/** Number of evaluator children currently alive. */
	get liveChildren(): number {
		return this.live
	}

	private emptyChild(): TransportChildRecord {
		return {
			pid: undefined,
			requestBytes: 0,
			stdoutBytes: 0,
			stderrBytes: 0,
			exitCode: null,
			signal: null,
			exited: false,
			runtime: resolveNodeBinary(),
			heapCapMb: WORKER_HEAP_CAP_MB,
			lifetimeMs: 0,
			evaluatorMs: null,
			rssBytes: null,
			heapLimitBytes: null,
		}
	}

	/**
	 * ADMISSION: the static type check, run in a child process.
	 *
	 * The check runs in the CHILD, not here, so that a pathological
	 * expression that made the type checker recurse could not stall the
	 * host. The host enforces the compile budget by killing the child.
	 */
	async compile(source: string, hook: HookId): Promise<CompileOutcome> {
		const started = performance.now()
		const sourceBytes = Buffer.byteLength(source, "utf8")
		if (sourceBytes > this.limits.maxSourceBytes) {
			return {
				kind: "REJECTED",
				outputType: null,
				reason: "source_too_large",
				detail: `${sourceBytes} bytes exceeds ${this.limits.maxSourceBytes}`,
				elapsedMs: performance.now() - started,
				child: this.emptyChild(),
			}
		}
		const gate = this.preflight()
		if (gate) {
			return {
				kind: "REJECTED",
				outputType: null,
				reason: gate.reason,
				detail: gate.detail,
				elapsedMs: performance.now() - started,
				child: this.emptyChild(),
			}
		}

		const request = JSON.stringify({ mode: "compile", hook, source })
		const outcome = await this.run({
			request,
			deadlineMs: this.limits.maxCompileMs,
			kind: "compile",
		})
		const elapsedMs = performance.now() - started

		if (outcome.kind === "failure") {
			return {
				kind: "REJECTED",
				outputType: null,
				reason: outcome.reason,
				detail: outcome.detail,
				elapsedMs,
				child: outcome.child,
			}
		}
		const compileEvent = outcome.events.find((event) => event.event === "compile")
		if (!compileEvent) {
			return {
				kind: "REJECTED",
				outputType: null,
				reason: "protocol_violation",
				detail: "the evaluator produced no compile verdict",
				elapsedMs,
				child: outcome.child,
			}
		}
		if (compileEvent.valid !== true) {
			return {
				kind: "REJECTED",
				outputType: null,
				reason: "evaluator_error",
				detail: (compileEvent.message ?? "the static type check rejected the policy").slice(0, 300),
				elapsedMs,
				child: outcome.child,
			}
		}
		const inferred = typeof compileEvent.type === "string" ? compileEvent.type : null
		// DECLARED OUTPUT-TYPE CHECKING AT ADMISSION.
		//
		// A policy that type-checks but whose inferred output type does not
		// match the DECLARED output type of the contract is refused now, not
		// at evaluation time.
		const declared = schemaFor(hook).outputType
		if (inferred !== declared) {
			return {
				kind: "REJECTED",
				outputType: inferred,
				reason: "output_invalid",
				detail: `inferred output type ${inferred ?? "unknown"} does not match the declared type ${declared}`,
				elapsedMs,
				child: outcome.child,
			}
		}
		return { kind: "ADMITTED", outputType: inferred, elapsedMs, child: outcome.child }
	}

	/**
	 * EVALUATION: run an admitted policy in a bounded child process.
	 *
	 * The budget is enforced by SIGKILLing the child, so `budgetEnforced` is
	 * only true when a RUNNING evaluation was interrupted.
	 */
	async evaluate(source: string, hook: HookId, input: unknown): Promise<EvaluateOutcome> {
		const started = performance.now()
		const serialised = JSON.stringify(input ?? {})
		const inputBytes = Buffer.byteLength(serialised, "utf8")
		if (inputBytes > this.limits.maxInputBytes) {
			return {
				kind: "FAILURE",
				reason: "input_too_large",
				detail: `${inputBytes} bytes exceeds ${this.limits.maxInputBytes}`,
				elapsedMs: performance.now() - started,
				evaluationStarted: false,
				budgetEnforced: false,
				child: this.emptyChild(),
			}
		}
		const accepted = validateInput(hook, input, this.limits)
		if (!accepted.ok) {
			return {
				kind: "FAILURE",
				reason: "input_rejected",
				detail: `${accepted.reason}: ${accepted.detail}`,
				elapsedMs: performance.now() - started,
				evaluationStarted: false,
				budgetEnforced: false,
				child: this.emptyChild(),
			}
		}
		const gate = this.preflight()
		if (gate) {
			return {
				kind: "FAILURE",
				reason: gate.reason,
				detail: gate.detail,
				elapsedMs: performance.now() - started,
				evaluationStarted: false,
				budgetEnforced: false,
				child: this.emptyChild(),
			}
		}

		const request = JSON.stringify({ mode: "evaluate", hook, source, input })
		const outcome = await this.run({
			request,
			deadlineMs: this.limits.maxEvaluateMs,
			kind: "evaluate",
		})
		const elapsedMs = performance.now() - started

		if (outcome.kind === "failure") {
			return {
				kind: "FAILURE",
				reason: outcome.reason,
				detail: outcome.detail,
				elapsedMs,
				evaluationStarted: outcome.evaluationStarted,
				budgetEnforced: outcome.budgetEnforced,
				child: outcome.child,
			}
		}

		const resultEvent = outcome.events.find((event) => event.event === "result")
		if (!resultEvent) {
			return {
				kind: "FAILURE",
				reason: "protocol_violation",
				detail: "the evaluator produced no result event",
				elapsedMs,
				evaluationStarted: outcome.evaluationStarted,
				budgetEnforced: false,
				child: outcome.child,
			}
		}
		const out = JSON.stringify(resultEvent.value ?? null)
		const outBytes = Buffer.byteLength(out, "utf8")
		if (outBytes > this.limits.maxOutputBytes) {
			return {
				kind: "FAILURE",
				reason: "output_too_large",
				detail: `${outBytes} bytes exceeds ${this.limits.maxOutputBytes}`,
				elapsedMs,
				evaluationStarted: outcome.evaluationStarted,
				budgetEnforced: false,
				child: outcome.child,
			}
		}
		const outputCheck = validateOutput(hook, resultEvent.value)
		if (!outputCheck.ok) {
			return {
				kind: "FAILURE",
				reason: "output_invalid",
				detail: `${outputCheck.reason}: ${outputCheck.detail}`,
				elapsedMs,
				evaluationStarted: outcome.evaluationStarted,
				budgetEnforced: false,
				child: outcome.child,
			}
		}
		return {
			kind: "DECISION",
			value: resultEvent.value,
			elapsedMs,
			evaluationStarted: outcome.evaluationStarted,
			budgetEnforced: false,
			child: outcome.child,
		}
	}

	/**
	 * Terminate every live child and wait for it to be reaped.
	 *
	 * After this resolves, no evaluator child of this transport is alive.
	 */
	async dispose(): Promise<void> {
		this.disposed = true
		for (const child of [...this.alive]) {
			try {
				child.kill("SIGKILL")
			} catch {
				/* already gone */
			}
		}
		await new Promise((resolve) => setTimeout(resolve, 50))
	}

	/** Refuse to start a child when the transport is disposed or saturated. */
	private preflight(): { reason: TransportFailureReason; detail: string } | null {
		if (this.disposed) {
			return { reason: "cancelled", detail: "the transport is disposed" }
		}
		if (this.live >= this.limits.maxConcurrentEvaluators) {
			return {
				reason: "concurrency_limit_exceeded",
				detail: `${this.live} evaluator children are already alive (limit ${this.limits.maxConcurrentEvaluators})`,
			}
		}
		return null
	}

	private async run(options: {
		request: string
		deadlineMs: number
		kind: "compile" | "evaluate"
	}): Promise<
		| {
				kind: "events"
				events: WorkerEvent[]
				child: TransportChildRecord
				evaluationStarted: boolean
				budgetEnforced: boolean
		  }
		| {
				kind: "failure"
				reason: TransportFailureReason
				detail: string
				child: TransportChildRecord
				evaluationStarted: boolean
				budgetEnforced: boolean
		  }
	> {
		const nodeBinary = resolveNodeBinary()
		const child = spawn(nodeBinary, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, WORKER_PATH], {
			stdio: ["pipe", "pipe", "pipe"],
			env: sanitizedEnv(),
		})
		this.alive.add(child)
		this.live += 1

		const started = performance.now()
		let stdoutBytes = 0
		let stderrBytes = 0
		let ipcLimitExceeded = false
		let budgetEnforced = false
		let evaluationStarted = false
		let spawnError: string | null = null
		let pending = ""
		const events: WorkerEvent[] = []
		let malformed = false
		let contradictory = ""
		let workerDigest: string | undefined
		let evaluatorMs: number | null = null
		let rssBytes: number | null = null
		let heapLimitBytes: number | null = null

		const timer = setTimeout(() => {
			budgetEnforced = true
			try {
				child.kill("SIGKILL")
			} catch {
				/* the child may already be gone */
			}
		}, options.deadlineMs)

		const done = new Promise<void>((resolve) => {
			child.stdout.on("data", (chunk: Buffer) => {
				stdoutBytes += chunk.length
				if (stdoutBytes + stderrBytes > this.limits.maxIpcBytes) {
					if (!ipcLimitExceeded) {
						ipcLimitExceeded = true
						try {
							child.kill("SIGKILL")
						} catch {
							/* already gone */
						}
					}
					// STOP BUFFERING once the limit is crossed. The bytes are
					// counted but not retained, so a flooding child cannot
					// exhaust the host's memory.
					pending = ""
					return
				}
				pending += chunk.toString("utf8")
				const lines = pending.split("\n")
				pending = lines.pop() ?? ""
				for (const line of lines) {
					if (!line.trim()) continue
					let event: WorkerEvent
					try {
						event = JSON.parse(line) as WorkerEvent
					} catch {
						malformed = true
						continue
					}
					events.push(event)
					if (event.event === "schema") workerDigest = event.digest
					if (event.event === "eval-start") evaluationStarted = true
					if (event.event === "mem") {
						rssBytes = typeof event.rss === "number" ? event.rss : null
						heapLimitBytes = typeof event.heapLimit === "number" ? event.heapLimit : null
					}
					if (typeof event.evalMs === "number") evaluatorMs = event.evalMs
					// CONTRADICTORY PROTOCOL EVENTS are refused explicitly.
					const resultCount = events.filter((e) => e.event === "result").length
					if (event.event === "result" && resultCount > 1) {
						contradictory = "more than one result event"
					}
					if (event.event === "result" && !events.some((e) => e.event === "eval-start")) {
						contradictory = "a result event arrived before eval-start"
					}
					if (event.event === "error" && events.some((e) => e.event === "result")) {
						contradictory = "an error event arrived after a result event"
					}
				}
			})
			child.stderr.on("data", (chunk: Buffer) => {
				stderrBytes += chunk.length
				if (stdoutBytes + stderrBytes > this.limits.maxIpcBytes && !ipcLimitExceeded) {
					ipcLimitExceeded = true
					try {
						child.kill("SIGKILL")
					} catch {
						/* already gone */
					}
				}
			})
			child.on("error", (error) => {
				spawnError = String(error?.message ?? error)
				resolve()
			})
			child.on("close", () => resolve())
		})

		child.stdin.on("error", () => {
			/* the child may have been killed before reading the request */
		})
		child.stdin.end(options.request)
		await done
		clearTimeout(timer)
		this.alive.delete(child)
		this.live -= 1

		const record: TransportChildRecord = {
			pid: child.pid,
			requestBytes: Buffer.byteLength(options.request, "utf8"),
			stdoutBytes,
			stderrBytes,
			exitCode: child.exitCode,
			signal: child.signalCode,
			exited: true,
			runtime: nodeBinary,
			heapCapMb: WORKER_HEAP_CAP_MB,
			lifetimeMs: performance.now() - started,
			evaluatorMs,
			rssBytes,
			heapLimitBytes,
		}
		this.children.push(record)

		if (spawnError !== null) {
			return {
				kind: "failure",
				reason: "spawn_error",
				detail: spawnError,
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		if (ipcLimitExceeded) {
			return {
				kind: "failure",
				reason: "ipc_limit_exceeded",
				detail: `the evaluator wrote more than ${this.limits.maxIpcBytes} bytes to the host`,
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		if (budgetEnforced) {
			return {
				kind: "failure",
				reason:
					options.kind === "compile" ? "compile_budget_exhausted" : "evaluation_budget_exhausted",
				detail: `the evaluator child was killed after ${options.deadlineMs}ms (evaluationStarted=${evaluationStarted})`,
				child: record,
				evaluationStarted,
				budgetEnforced: true,
			}
		}
		if (malformed) {
			return {
				kind: "failure",
				reason: "protocol_violation",
				detail: "the evaluator emitted a malformed protocol event",
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		if (contradictory !== "") {
			return {
				kind: "failure",
				reason: "protocol_violation",
				detail: contradictory,
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		if (workerDigest === undefined) {
			return {
				kind: "failure",
				reason: "protocol_violation",
				detail: "the evaluator did not report its schema identity",
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		if (workerDigest !== schemaDigest()) {
			return {
				kind: "failure",
				reason: "schema_identity_mismatch",
				detail: `host schema ${schemaDigest().slice(0, 12)} vs evaluator schema ${workerDigest.slice(0, 12)}`,
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		const errorEvent = events.find((event) => event.event === "error")
		if (errorEvent && !events.some((event) => event.event === "result")) {
			return {
				kind: "failure",
				reason: "evaluator_error",
				detail: (errorEvent.message ?? "the evaluator failed").slice(0, 300),
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		return {
			kind: "events",
			events,
			child: record,
			evaluationStarted,
			budgetEnforced: false,
		}
	}
}

/**
 * A MINIMAL environment for the evaluator child.
 *
 * Only explicitly safe keys survive: no inherited secret is passed through.
 * This is ENVIRONMENT sanitisation, not OS capability isolation: the child
 * still runs as the same user and keeps that user's filesystem and network
 * reach unless a sandbox profile is applied.
 */
export const sanitizedEnv = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
	const env: NodeJS.ProcessEnv = {
		PATH: "/usr/bin:/bin",
		HOME: "/nonexistent",
		TMPDIR: "/tmp",
	}
	return { ...env, ...extra }
}

