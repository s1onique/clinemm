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
import { compareCapabilitySurfaces } from "./capabilities"
import { defaultWorkerPath, packageDirectory, schemaPathFor } from "./artifacts"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

/** The hook contract this transport admits against. */
export type HookId =
	| "compaction"
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2): the PRODUCTION compaction
	 * hook.
	 *
	 * Its inputs are the scalars the real seam already computes (see
	 * `src/production.ts`). The synthetic predecessor contract stays
	 * available under `compaction`; it is not substituted for it.
	 */
	| "compactionProduction"
	/**
	 * ACT-CLINEMM-HEP-TWL-ALLOCATION-SHADOW-01 (W2): the TWL ALLOCATION
	 * renewal hook.
	 *
	 * Its inputs are the scalars the real allocation seam already computes
	 * from committed, kernel-owned state. It observes the allocation
	 * decision; it never changes it.
	 */
	| "twlAllocationProduction"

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

/**
 * The bounded fallback used when a killed evaluator child does not report
 * its exit.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): this is a DEADLINE on the
 * wait, not the wait itself. The normal path ends when the child is
 * actually reaped.
 */
export const TERMINATION_FALLBACK_MS = 2_000

/**
 * The maximum number of evaluator-child records the transport retains.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the child history is a
 * diagnostic aid, and an unbounded one is a memory leak in a long-lived
 * extension host. The oldest records are dropped first.
 */
export const MAX_CHILD_HISTORY = 64

/**
 * The evaluator's Node runtime, and the environment it needs.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): a PACKAGED extension must not
 * depend on a Node binary that happens to be installed on the machine.
 *
 * A VS Code extension host is Electron, and Electron runs as a plain Node
 * when `ELECTRON_RUN_AS_NODE=1` is set. The host's OWN executable is
 * therefore the runtime the evaluator child uses: it is always present,
 * it always matches the host's Node ABI, and it is the runtime the
 * extension was actually installed against.
 *
 * The plain-Node candidates remain as a fallback for a NON-Electron host
 * (the CLI and the standalone core), and they are ordered so a
 * developer-local installation is never preferred over the host runtime.
 */
const NODE_CANDIDATES = ["/usr/local/bin/node", "/usr/bin/node", "/opt/homebrew/bin/node"]

/** Whether this process is an Electron host (a VS Code extension host). */
export const isElectronHost = (): boolean =>
	typeof (process as { versions?: { electron?: string } }).versions?.electron === "string"

/**
 * Resolve the `node` binary for the evaluator child.
 *
 * In an Electron host this is the host's own executable, which is run as
 * Node through `ELECTRON_RUN_AS_NODE` (see `evaluatorRuntimeEnv`).
 */
export const resolveNodeBinary = (): string => {
	if (isElectronHost()) return process.execPath
	for (const candidate of NODE_CANDIDATES) {
		if (existsSync(candidate)) return candidate
	}
	return process.execPath
}

/**
 * The environment the evaluator child needs beyond the minimal set.
 *
 * `ELECTRON_RUN_AS_NODE` is what makes the Electron host executable
 * behave as the Node runtime the evaluator is written for. Without it the
 * child would launch the editor UI instead of evaluating a policy.
 */
export const evaluatorRuntimeEnv = (): Record<string, string> =>
	isElectronHost() ? { ELECTRON_RUN_AS_NODE: "1" } : {}

const schemaCache = new Map<string, { readonly bytes: Buffer; readonly schemas: Record<string, SchemaSpec> }>()

const loadSchema = (schemaPath: string): { readonly bytes: Buffer; readonly schemas: Record<string, SchemaSpec> } => {
	const cached = schemaCache.get(schemaPath)
	if (cached) return cached
	const bytes = readFileSync(schemaPath)
	const loaded = { bytes, schemas: JSON.parse(bytes.toString("utf8")) as Record<string, SchemaSpec> }
	schemaCache.set(schemaPath, loaded)
	return loaded
}

/**
 * The schema path used when a caller does not supply one.
 *
 * It is the schema beside THIS module's worker, which exists exactly when
 * this module is used from its built package rather than from a bundle.
 */
const defaultSchemaPath = (): string => {
	const directory = packageDirectory()
	if (!directory) {
		throw new Error(
			"the policy host is bundled: the schema path must be supplied explicitly (see HepCompactionShadowAssets)",
		)
	}
	return join(directory, "schemas.json")
}

/**
 * The evaluator paths this transport uses.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the worker path is
 * EXPLICIT, because the executable bytes that run are part of the
 * admission identity. A packaged extension loads the worker from an asset
 * directory, and a witness may execute a copy; in both cases the host must
 * bind its admission to the bytes that are actually spawned.
 */
export interface EvaluatorPaths {
	/** The worker script that is spawned. Defaults to this module's sibling. */
	readonly workerPath?: string
	/**
	 * The SHA-256 the worker script's bytes MUST have when it is spawned.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the transport re-reads
	 * the worker file immediately before spawning it and refuses to spawn
	 * bytes that differ from the admitted identity. This narrows the
	 * window between "the admission was checked" and "the bytes were
	 * executed"; it is NOT an adversarial protection against a same-user
	 * filesystem writer (see the executable-identity witnesses).
	 */
	readonly expectedWorkerSha256?: string
	/**
	 * The schema file the evaluator was given.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): it defaults to the schema
	 * BESIDE the worker, because that is the file the worker loads itself.
	 */
	readonly schemaPath?: string
}

/**
 * Digest of the declared schema, over the EXACT file bytes.
 *
 * The worker computes the same digest over the same file. A mismatch is a
 * contract mismatch, not a rounding error.
 */
export { schemaPathFor }

export const schemaDigest = (schemaPath?: string): string =>
	createHash("sha256").update(loadSchema(schemaPath ?? defaultSchemaPath()).bytes).digest("hex")

interface SchemaSpec {
	readonly types: Record<string, Record<string, string>>
	readonly variable: Record<string, string>
	readonly outputType: OutputType
	readonly outputEnum: readonly string[]
	/**
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the DECLARED capability
	 * surface of the hook.
	 *
	 * The schema is the contract artefact and its digest is bound into the
	 * contract identity, so the declared surface is covered by the
	 * admission exactly like the input schema is.
	 */
	readonly capabilities?: {
		readonly functions: readonly string[]
		readonly features: readonly string[]
	}
}

/**
 * The declared schema for a hook. Throws for an unknown hook.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W6): the schema is read from the
 * PACKAGED schema file — the one beside the worker that will run — so the
 * contract the host enforces is the contract the evaluator was given.
 */
export const schemaFor = (hook: HookId, schemaPath?: string): SchemaSpec => {
	const spec = loadSchema(schemaPath ?? defaultSchemaPath()).schemas[hook]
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
export const contractIdentity = (
	hook: HookId,
	contractVersion = CONTRACT_VERSION,
	schemaPath?: string,
): string => `${hook}@${contractVersion}#${schemaDigest(schemaPath)}`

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
export const validateInput = (
	hook: HookId,
	input: unknown,
	limits: ExecutionLimits,
	schemaPath?: string,
): InputValidation => {
	const spec = schemaFor(hook, schemaPath)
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
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2): the production hook
		// carries MEASURED SCALARS, so their runtime types are checked at
		// runtime too, exactly as the booleans are.
		if (declared === "double" && (typeof value !== "number" || !Number.isFinite(value))) {
			return { ok: false, reason: "invalid_input_type", detail: `${key} must be a finite number` }
		}
		if (declared === "string" && typeof value !== "string") {
			return { ok: false, reason: "invalid_input_type", detail: `${key} must be a string` }
		}
		if (declared === "int" && !Number.isInteger(value)) {
			return { ok: false, reason: "invalid_input_type", detail: `${key} must be an integer` }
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
export const validateOutput = (hook: HookId, value: unknown, schemaPath?: string): InputValidation => {
	const spec = schemaFor(hook, schemaPath)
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
	| "evaluator_artifact_changed"
	| "capability_surface_mismatch"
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
	capabilities?: {
		functions?: string[]
		features?: string[]
	}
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
	/**
	 * The number of evaluator-child records dropped by the bounded history.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the loss is COUNTED, so
	 * a consumer can tell that the history is bounded rather than
	 * complete.
	 */
	private droppedChildRecords = 0
	private readonly alive = new Set<ChildProcessWithoutNullStreams>()
	private readonly workerPath: string
	/** The schema the evaluator was given, beside the worker. */
	private readonly schemaPath: string
	/**
	 * The digest the worker file must have when it is spawned.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the host sets this from
	 * the identity it admitted against, immediately before each call, so
	 * the bytes that run are the bytes the admission covered.
	 */
	private expectedWorkerSha256: string | undefined
	private live = 0
	private disposed = false

	constructor(limits: ExecutionLimits = DEFAULT_LIMITS, paths: EvaluatorPaths = {}) {
		this.limits = limits
		this.workerPath = paths.workerPath ?? defaultWorkerPath()
		this.schemaPath = paths.schemaPath ?? schemaPathFor(this.workerPath)
		this.expectedWorkerSha256 = paths.expectedWorkerSha256
	}

	/**
	 * Verify that the worker file still has the bytes that were admitted.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the file is RE-READ
	 * here, immediately before the spawn, so a replacement performed after
	 * the admission was checked is detected.
	 *
	 * The limitation is stated plainly: this detects ACCIDENTAL or
	 * ordinary change, and it detects a substitution performed BEFORE the
	 * check. It is NOT a protection against an adversary who can write the
	 * file as the same user and win the race between this read and the
	 * exec. Such an adversary is outside the trust class this host
	 * supports (operator-approved policies only).
	 */
	private verifyWorkerBytes(): { ok: true } | { ok: false; detail: string } {
		if (this.expectedWorkerSha256 === undefined) return { ok: true }
		let actual: string
		try {
			actual = createHash("sha256").update(readFileSync(this.workerPath)).digest("hex")
		} catch (error) {
			return { ok: false, detail: `the worker script could not be read: ${String(error)}` }
		}
		if (actual === this.expectedWorkerSha256) return { ok: true }
		return {
			ok: false,
			detail: `the worker script bytes changed: admitted ${this.expectedWorkerSha256.slice(0, 12)}, on disk ${actual.slice(0, 12)}`,
		}
	}

	/**
	 * Bind the worker bytes this transport may spawn.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the host calls this with
	 * the digest of the identity it just admitted against. The transport
	 * re-reads the file before every spawn and refuses to spawn bytes that
	 * differ.
	 */
	setExpectedWorkerSha256(digest: string | undefined): void {
		this.expectedWorkerSha256 = digest
	}

	/**
	 * The worker script this transport ACTUALLY spawns.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.2): the admission binds the
	 * artefact closure of THIS path, so the closure identity and the
	 * executed bytes cannot diverge.
	 */
	get workerScriptPath(): string {
		return this.workerPath
	}

	/** Every evaluator child this transport started, in order. */
	get childRecords(): readonly TransportChildRecord[] {
		return this.children
	}

	/**
	 * The number of evaluator-child records dropped by the bounded history.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the loss is reported, so
	 * a consumer can tell that the history is bounded rather than complete.
	 */
	get droppedChildHistory(): number {
		return this.droppedChildRecords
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
			hook,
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
		const declared = schemaFor(hook, this.schemaPath).outputType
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
		const accepted = validateInput(hook, input, this.limits, this.schemaPath)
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
			hook,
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
		const outputCheck = validateOutput(hook, resultEvent.value, this.schemaPath)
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
	 * Terminate every live child and WAIT FOR IT TO BE REAPED.
	 *
	 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the predecessor slept
	 * for a fixed 50 ms and then returned, which is a GUESS about
	 * termination rather than a synchronization with it. This waits for the
	 * actual exit of every child it killed, with a bounded fallback so a
	 * child that ignores SIGKILL cannot hang the host forever.
	 *
	 * After this resolves, no evaluator child of this transport is alive.
	 */
	async dispose(): Promise<void> {
		this.disposed = true
		const terminations: Promise<void>[] = []
		for (const child of [...this.alive]) {
			terminations.push(
				new Promise<void>((resolve) => {
					let settled = false
					const finish = () => {
						if (settled) return
						settled = true
						resolve()
					}
					child.once("close", finish)
					child.once("exit", finish)
					child.once("error", finish)
					try {
						child.kill("SIGKILL")
					} catch {
						finish()
					}
				}),
			)
		}
		if (terminations.length === 0) return
		// The fallback is a DEADLINE, not a sleep: the wait ends when the
		// children are actually reaped, and only after the deadline does it
		// give up waiting.
		await Promise.race([
			Promise.all(terminations),
			new Promise<void>((resolve) => setTimeout(resolve, TERMINATION_FALLBACK_MS)),
		])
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
		hook: HookId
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
		const workerBytes = this.verifyWorkerBytes()
		if (!workerBytes.ok) {
			return {
				kind: "failure",
				reason: "evaluator_artifact_changed",
				detail: workerBytes.detail,
				child: this.emptyChild(),
				evaluationStarted: false,
				budgetEnforced: false,
			}
		}
		const nodeBinary = resolveNodeBinary()
		const child = spawn(nodeBinary, [`--max-old-space-size=${WORKER_HEAP_CAP_MB}`, this.workerPath], {
			stdio: ["pipe", "pipe", "pipe"],
			env: sanitizedEnv(evaluatorRuntimeEnv()),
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
		let workerCapabilities: WorkerEvent["capabilities"] | undefined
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
					if (event.event === "schema") {
						workerDigest = event.digest
						workerCapabilities = event.capabilities
					}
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
					// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): STRICT
					// PROTOCOL SEQUENCING. The handshake must be the FIRST
					// event and must appear EXACTLY ONCE; a second handshake
					// is a protocol violation rather than a re-read.
					const schemaCount = events.filter((e) => e.event === "schema").length
					if (schemaCount > 1) {
						contradictory = "more than one schema handshake"
					}
					if (event.event !== "schema" && schemaCount === 0) {
						contradictory = "an event arrived before the schema handshake"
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
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the child history is
		// BOUNDED. An unbounded diagnostic ring is a memory leak in a
		// long-lived extension host, so the oldest records are dropped and
		// the number dropped is counted.
		while (this.children.length > MAX_CHILD_HISTORY) {
			this.children.shift()
			this.droppedChildRecords += 1
		}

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
		if (workerDigest !== schemaDigest(this.schemaPath)) {
			return {
				kind: "failure",
				reason: "schema_identity_mismatch",
				detail: `host schema ${schemaDigest(this.schemaPath).slice(0, 12)} vs evaluator schema ${workerDigest.slice(0, 12)}`,
				child: record,
				evaluationStarted,
				budgetEnforced: false,
			}
		}
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3): the DECLARED and the
		// EXECUTED capability surfaces must agree.
		//
		// The evaluator reports the surface it enforced; the host compares
		// it with the surface the schema declares. A drift is refused, so
		// the admission can never cover a wider surface than the one that
		// actually ran.
		const declaredCapabilities = schemaFor(options.hook, this.schemaPath).capabilities
		if (declaredCapabilities) {
			const drift = compareCapabilitySurfaces(
				{
					functions: [...declaredCapabilities.functions],
					features: [...declaredCapabilities.features],
				},
				{
					functions: [...(workerCapabilities?.functions ?? [])],
					features: [...(workerCapabilities?.features ?? [])],
				},
			)
			if (drift) {
				return {
					kind: "failure",
					reason: "capability_surface_mismatch",
					detail: `the evaluator's capability surface differs from the declared one: ${drift}`,
					child: record,
					evaluationStarted,
					budgetEnforced: false,
				}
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

