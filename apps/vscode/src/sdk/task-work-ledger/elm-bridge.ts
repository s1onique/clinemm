/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 — Task Work Ledger (TWL) Elm bridge.
 *
 * The compiled Elm kernel is the SOLE engineering-transition authority. This
 * module is the coarse interop boundary and nothing else:
 *
 *   - it loads `runtime-assets/task-work-ledger.js` into a SANDBOXED namespace
 *     (never `globalThis.Elm`, which the completion-authority kernel occupies);
 *   - it posts one tagged operation at a time and drains exactly one response;
 *   - it correlates each response with the revision the caller sent, so a
 *     delayed, duplicated or wrong-order outbound message can never advance the
 *     wrong revision;
 *   - it FAILS CLOSED: a missing/unreadable/unevaluable bundle, a missing port,
 *     a decode error, or a response that does not correlate is an error — this
 *     module never fabricates a state, a decision or a default model.
 *
 * There is deliberately NO TypeScript re-implementation of any transition here.
 */

import {
	TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES,
	TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY,
	validateTaskWorkLedgerKernelIntegrity,
} from "./kernel-integrity"

/** Canonical snapshot as emitted by `Codec.encodeModel`. */
export interface TWLSnapshotJson {
	schemaVersion: number
	sessionId: string
	taskId: string
	revision: number
	status: { kind: string; disposition?: string; reason?: string }
	parent: { objective: string; completionCondition: string | null } | null
	items: TWLWorkItemJson[]
	activeItemId: string | null
	quantum: { roundsUsed: number; roundLimit: number }
	suspended: boolean
	lastTransitionId: string | null
	terminalReason: string | null
	/** The EFFECTIVE completion policy the HOST established for this ledger. */
	completionPolicy: string
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * (EQI-02): the HOST-OWNED task-level executable-qualification
	 * REQUIREMENT.
	 *
	 * Optional: a durable snapshot written before this ACT does not carry it,
	 * and such a session is LEGACY (`none`) — its behaviour is unchanged.
	 */
	qualificationRequirement?: string
	/**
	 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W4):
	 * the CURRENT qualification authority the kernel exported, which the host
	 * projection mirrors instead of hard-coding `unproven`.
	 *
	 * It is `null`/absent when the kernel holds no current authority, and the
	 * INDIVIDUAL RECORD is carried separately as `qualificationEvidence`, so a
	 * persisted or restored history can never be read as current authority.
	 */
	qualificationAuthority?: {
		readonly outcome?: string
		readonly predicateId?: string
		readonly subjectDigest?: string
	} | null
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * -CORRECTION-01 (W1): the QUALIFICATION COVERAGE MARKER.
	 *
	 * Optional: a durable snapshot written before this ACT does not carry it,
	 * and such a session is LEGACY (`none`) — its behaviour is unchanged.
	 *
	 * A snapshot that DOES carry it belongs to the qualification-aware schema,
	 * so its `qualificationRequirement` MUST be present: a missing authority
	 * field is a corrupted qualification-bearing session and is refused rather
	 * than silently downgraded to legacy.
	 */
	qualificationCoverage?: boolean
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — whether this ledger maintains
	 * the allocation-boundary counters at all.
	 *
	 * Optional: a durable snapshot written before this ACT does not carry it,
	 * and its allocation history is then UNKNOWN — never a fabricated zero.
	 */
	allocationTracking?: boolean
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — whether the allocation-boundary
	 * counters are COMPLETE from this ledger's initialization. A ledger
	 * restored from a pre-ACT snapshot maintains the counters from the restore
	 * onward but its earlier history is unknown.
	 */
	allocationHistoryComplete?: boolean
}

/**
 * ACT-CLINEMM-VE-BRQ-04-B / -C1: THE MINIMUM AUDITABLE RELATIVE BINDING SHAPE
 * as emitted by the kernel (`Codec.encodeRelativeBinding`).
 *
 * A persisted binding is HISTORICAL DATA, never a recoverable live
 * authorization. The host-side validation (BRQ-04-C) re-authenticates it at
 * effect time; this interface only describes the durable wire shape.
 */
export interface TWLRelativeBindingJson {
	taskId: string
	sessionId: string
	itemId: string
	conditionId: string
	requestRevision: number
	candidateIdentity: string
	baselineIdentity: string
	comparisonEpoch: number
	/**
	 * ACT-CLINEMM-VE-BRQ-04-B-C2 (W2.A): the EXPLICIT revision of the comparison
	 * that produced the relative result. A positive integer; parity with
	 * `Domain.relativeBindingWellFormed`.
	 */
	comparisonRevision: number
	/**
	 * ACT-CLINEMM-VE-BRQ-04-B-C2 (W2.A): the EXPLICIT evaluation-occurrence
	 * identity of the comparison. Non-empty; a persisted relative receipt cannot
	 * be relabelled to a current epoch/evaluation, and a missing occurrence
	 * identity is never defaulted.
	 */
	evaluationOccurrenceId: string
	policyRevision: string
	assuranceClass: string
}

export interface TWLWorkItemJson {
	itemId: string
	parentItemId: string | null
	title: string
	state: string
	dependencies: string[]
	blockers: string[]
	evidenceRefs: string[]
	checkpoint: {
		checkpointId: string
		summary: string
		evidenceRefs: string[]
		nextAction: string | null
		revision: number
	} | null
	nextAction: string | null
	verificationCondition: string | null
	/** Stable identity of the AUTHORIZED verification condition (kernel-derived). */
	conditionId: string
	/** Exact identity of the outstanding verification request, if any. */
	pendingRequestRevision: number | null
	receipts: Array<{
		receiptId: string
		itemId: string
		source: string
		verdict: string
		revision: number
		conditionId: string
		requestRevision: number
		/**
		 * ACT-CLINEMM-VE-BRQ-04-B / -C1: WHICH verification criterion this
		 * receipt answers. Absent on a genuine legacy (v2/v3) receipt, which
		 * decodes as `absolute`. A `baseline_relative` receipt MUST carry an
		 * eligible `relativeResult` and a `relativeBinding`, and can only live
		 * in the relative-capable schema (v4).
		 */
		criterion?: string
		relativeResult?: string | null
		relativeBinding?: TWLRelativeBindingJson | null
	}>
	childItemIds: string[]
	withdrawalReason: string | null
	yieldCount: number
	/** How this item's completion is ALLOWED to be established. */
	assuranceRequirement: string
	/**
	 * ACT-CLINEMM-VE-BRQ-04-B / -C1: WHAT must be established for this item.
	 * Absent on a genuine legacy (v2/v3) item, which decodes as `absolute`. A
	 * `baseline_relative` item can only live in the relative-capable schema (v4).
	 */
	criterion?: string
	/** Durable model attestations for a semantic obligation. */
	attestations: Array<{
		attestationId: string
		itemId: string
		conditionId: string
		evidenceRefs: string[]
		account: string
		limitations: string[]
		requestRevision: number
		revision: number
	}>
	/** Exact identities of the runtime rounds charged to this item. */
	chargedRoundIds: string[]
	createdRevision: number
	updatedRevision: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the COMMITTED quantum
	 * expirations of this item's allocations. Distinct from `yieldCount`,
	 * which counts EXPLICIT yields only.
	 *
	 * Optional because a durable snapshot written before this ACT does not
	 * carry it; the ledger's own `allocationTracking` flag says whether the
	 * history is knowable at all.
	 */
	expiryCount?: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — the COMMITTED same-item
	 * renewals that followed this item's expirations.
	 */
	renewalCount?: number
	/**
	 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — this item's allocation ended
	 * in an expiry and has not yet been re-selected.
	 */
	renewalPending?: boolean
}

/** Predicted effect. Every effect is performed by this host, never by Elm. */
export type TWLEffectJson =
	| { kind: "persist_snapshot"; revision: number; transitionId: string }
	| { kind: "yield_to_parent"; disposition: string; itemId: string; revision: number }
	| { kind: "authorize_parent_completion"; revision: number }
	| { kind: "hold_parent_completion"; reason: string; hold: string; count: number }
	| { kind: "refuse_transition"; violation: string }
	| { kind: "no_effect" }
	/**
	 * ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71): the kernel's OWN declared
	 * authority-semantic capability vocabulary. It carries no revision because it
	 * is not a transition.
	 */
	| { kind: "declared_protocol_capabilities"; capabilities: string[] }

/** Bounded operator projection (W9). */
export interface TWLProjectionJson {
	schemaVersion: number
	sessionId: string
	taskId: string
	revision: number
	activeObjective: string | null
	verifiedCount: number
	/** Dispositions established by MODEL ATTESTATION (never host verification). */
	attestedCount: number
	/** Explicitly withdrawn scope: terminal, but never a successful settlement. */
	withdrawnCount: number
	/** Outstanding obligations that were DECOMPOSED into children. */
	decomposedCount: number
	/** Every obligation in the ledger, whatever its state. */
	totalCount: number
	/** Charged runtime rounds (SCHEDULING accounting, not engineering progress). */
	roundsUsed: number
	/** The execution quantum's bound. */
	roundLimit: number
	completionPolicy: string
	outstandingCount: number
	blockedCount: number
	currentItem: string | null
	currentCheckpoint: string | null
	suspended: boolean
	terminal: string | null
	mandatoryOutstanding: string[]
}

export interface TWLStepResult {
	readonly model: TWLSnapshotJson
	readonly effect: TWLEffectJson
	readonly projection: TWLProjectionJson
	/** Present when the kernel refused the operation. */
	readonly refused: string | undefined
}

export class TWLKernelUnavailableError extends Error {
	constructor(
		message: string,
		readonly stage: string,
	) {
		super(`[twl-kernel] ${message}`)
		this.name = "TWLKernelUnavailableError"
	}
}

export class TWLKernelProtocolError extends Error {
	constructor(message: string) {
		super(`[twl-kernel] ${message}`)
		this.name = "TWLKernelProtocolError"
	}
}

interface KernelNamespace {
	readonly Main?: {
		readonly init: (flags: unknown) => {
			readonly ports: {
				readonly inbound: { send: (value: unknown) => void }
				readonly outbound: { subscribe: (callback: (value: unknown) => void) => void }
			}
		}
	}
}

interface OutboundMessage {
	kind?: string
	model?: TWLSnapshotJson
	effect?: TWLEffectJson
	projection?: TWLProjectionJson
	refused?: string
	error?: string
	opId?: string | null
}

function describeError(error: unknown): string {
	if (error instanceof Error) return `${error.name}: ${error.message}`
	return String(error)
}

/**
 * Load the compiled kernel from an absolute path.
 *
 * Sandboxing rationale (identical to the TaskHeader kernel loader): the Elm
 * 0.19.2 IIFE tail is `(function(scope){...}(this))`, and `_Platform_export`
 * writes the exports onto `scope`. Evaluating with `.call(namespace, namespace)`
 * makes the outer `this` — and therefore the inner `scope` — a private object,
 * so two kernels can coexist in one extension host.
 */
export function loadTaskWorkLedgerKernel(
	kernelPath: string,
	options: { readonly consumer?: "development" | "installed" } = {},
): TaskWorkLedgerKernel {
	if (typeof kernelPath !== "string" || kernelPath.length === 0) {
		throw new TWLKernelUnavailableError("kernel path not resolved", "path_unresolved")
	}
	// ACT-CLINEMM-DEV-02A-C3-C5 (W3/W6.2): COMPATIBILITY AND ARTIFACT INTEGRITY
	// BEFORE ANY AUTHORITY-BEARING WORK.
	//
	// The bundle is gitignored, so a clean worktree says nothing about it, and a
	// matching checksum says only that the bytes equal whatever was hashed. A
	// stale kernel carrying an older assurance vocabulary silently downgraded
	// `executable_verification` to `host_verification` in ACT-CLINEMM-DEV-02A-C3,
	// so the host must refuse a bundle it cannot bind to its intended inputs and
	// protocol rather than begin authority-bearing work against it.
	//
	// This is the SINGLE loader both the vitest source-qualification suites and
	// the packaged extension use, so the gate cannot be bypassed by a consumer
	// that forgets to call a helper.
	//
	// An installed distribution has no Elm source and no compiler: there the gate
	// asserts integrity and protocol compatibility of what release preparation
	// staged. A development checkout additionally asserts FRESHNESS against the
	// current material build inputs.
	const integrity = validateTaskWorkLedgerKernelIntegrity(kernelPath, { consumer: options.consumer })
	if (!integrity.ok) {
		throw new TWLKernelUnavailableError(
			`generated kernel refused (${integrity.refusal ?? "unknown"}): ${integrity.detail ?? ""}`,
			integrity.refusal ?? "integrity_refused",
		)
	}
	// ACT-CLINEMM-DEV-02A-C3-C5-C1 (F56) — EVALUATE THE BYTES THAT WERE VALIDATED.
	//
	// The gate above read the artifact in order to establish its integrity. Reading
	// the PATHNAME a second time would leave a window in which a deterministic
	// replacement between validation and consumption hands the evaluator bytes
	// that were never validated. The validated immutable bytes are therefore
	// passed straight through to the evaluator, so `VALIDATED_ARTIFACT_DIGEST`
	// and `EVALUATED_ARTIFACT_DIGEST` are the same observation by construction
	// rather than by timing.
	const validatedBytes = integrity.artifactBytes
	if (validatedBytes === undefined || validatedBytes.length === 0) {
		throw new TWLKernelUnavailableError(`kernel admission produced no validated bytes for ${kernelPath}`, "read_failed")
	}
	const code = validatedBytes.toString("utf8")

	let namespace: KernelNamespace
	try {
		const evaluator = new Function("scope", `${code}; return this;`)
		const scoped = {} as Record<string, unknown>
		evaluator.call(scoped, scoped)
		namespace = scoped as KernelNamespace
	} catch (error) {
		throw new TWLKernelUnavailableError(`kernel bundle failed to evaluate (${describeError(error)})`, "eval_failed")
	}

	const elm = (namespace as { Elm?: KernelNamespace }).Elm
	if (!elm) {
		throw new TWLKernelUnavailableError("kernel did not expose Elm after evaluation", "export_missing")
	}
	if (typeof elm.Main?.init !== "function") {
		throw new TWLKernelUnavailableError("kernel did not expose Elm.Main.init", "main_init_missing")
	}

	let ports: { inbound: { send: (value: unknown) => void }; outbound: { subscribe: (cb: (value: unknown) => void) => void } }
	try {
		ports = elm.Main.init({}).ports
	} catch (error) {
		throw new TWLKernelUnavailableError(`kernel app failed to initialize (${describeError(error)})`, "app_init_failed")
	}
	if (!ports?.inbound?.send || !ports?.outbound?.subscribe) {
		throw new TWLKernelUnavailableError("kernel ports are not usable", "ports_invalid")
	}

	return new TaskWorkLedgerKernel(ports)
}

/** The revision an effect requires to be durably committed first, if any. */
export function effectRevisionOf(effect: TWLEffectJson): number | null {
	switch (effect.kind) {
		case "persist_snapshot":
		case "yield_to_parent":
		case "authorize_parent_completion":
			return effect.revision
		default:
			return null
	}
}

/**
 * A single kernel instance bound to one ledger.
 *
 * Operations are posted one at a time. Each post carries the EXACT committed
 * snapshot the host believes is durable, plus a unique operation identity. The
 * kernel is stateless across posts (it re-evaluates every operation against the
 * supplied snapshot), so a transition whose persistence failed cannot leave the
 * worker ahead of committed state.
 *
 * `apply` requires EXACTLY ONE matching response per post and validates the
 * correlation surface:
 *
 *   - `response.kind === "decode_error"` → protocol error (the host posted an
 *     operation the kernel does not understand; the decoder IS the contract);
 *   - `response.opId` must equal the operation identity we posted, so a delayed,
 *     duplicated or wrong-task reply cannot authorize anything;
 *   - `response.model.revision` must be the base revision (refusal or
 *     `no_effect`) or exactly `base + 1`;
 *   - when the effect carries a revision it must equal `model.revision`;
 *   - the session identity may not drift away from the committed base.
 */
export class TaskWorkLedgerKernel {
	private readonly queue: OutboundMessage[] = []
	private readonly waiters: Array<(message: OutboundMessage) => void> = []
	private expectedSessionId: string | null = null
	private operationCounter = 0

	constructor(
		private readonly ports: {
			readonly inbound: { send: (value: unknown) => void }
			readonly outbound: { subscribe: (callback: (value: unknown) => void) => void }
		},
	) {
		this.ports.outbound.subscribe((value: unknown) => {
			const message = (value ?? {}) as OutboundMessage
			const waiter = this.waiters.shift()
			if (waiter) {
				waiter(message)
				return
			}
			this.queue.push(message)
		})
	}

	/**
	 * Wait for the next meaningful outbound message.
	 *
	 * Elm port delivery is asynchronous (the runtime schedules the outgoing
	 * port callback), so the response is awaited rather than read
	 * synchronously. `{kind:"ready"}` banners are skipped; a kernel that never
	 * answers is a protocol failure, not an empty result.
	 */
	private next(timeoutMs: number, operation: string): Promise<OutboundMessage> {
		const queued = this.shiftMeaningful()
		if (queued) {
			return Promise.resolve(queued)
		}
		return new Promise<OutboundMessage>((resolve, reject) => {
			const timer = setTimeout(() => {
				const index = this.waiters.indexOf(waiter)
				if (index >= 0) this.waiters.splice(index, 1)
				reject(new TWLKernelProtocolError(`kernel did not answer ${operation} within ${timeoutMs}ms`))
			}, timeoutMs)
			const waiter = (message: OutboundMessage) => {
				clearTimeout(timer)
				if (message.kind === "ready") {
					// Skip banners and keep waiting for the real response.
					this.next(timeoutMs, operation).then(resolve, reject)
					return
				}
				resolve(message)
			}
			this.waiters.push(waiter)
		})
	}

	private shiftMeaningful(): OutboundMessage | null {
		while (this.queue.length > 0) {
			const message = this.queue.shift() as OutboundMessage
			if (message.kind !== "ready") {
				return message
			}
		}
		return null
	}

	/**
	 * Post one operation and return the correlated step result.
	 *
	 * `base` is the EXACT snapshot the caller believes is durably committed. It is
	 * sent to the kernel, which evaluates the operation against it — the host never
	 * asks the kernel to advance from a revision it has not durably committed, and
	 * the kernel never carries state forward that the host failed to persist.
	 *
	 * `initialize` and `restore_snapshot` are the two operations whose input state
	 * is the empty ledger, so they are posted without a base snapshot.
	 */
	/**
	 * ACT-CLINEMM-DEV-02A-C4-C1 (W3.5/F71) — THE AUTHORITY-SEMANTIC GATE.
	 *
	 * Every operation except the probe itself first awaits ONE bounded,
	 * side-effect-free capability declaration, so a kernel whose compiled decoder
	 * does not implement the required authority vocabulary can never receive real
	 * task authority. The probe is memoised, so it costs one round trip per
	 * loaded artifact and never repeats.
	 *
	 * The refusal is a LOAD-class refusal (`TWLKernelUnavailableError`) carrying
	 * its own stage, so a caller can distinguish "this artifact's semantics are
	 * incompatible" from "this artifact's bytes or metadata are wrong".
	 */
	private capabilityProbe: Promise<void> | null = null
	private declaredCapabilities: readonly string[] = []

	private ensureAuthoritySemantics(): Promise<void> {
		this.capabilityProbe ??= this.probeAuthoritySemantics()
		return this.capabilityProbe
	}

	private async probeAuthoritySemantics(): Promise<void> {
		const response = await this.postOperation({ tag: "declare_protocol_capabilities" }, null)
		const effect = response.effect as { kind?: string; capabilities?: unknown }
		const declared =
			effect.kind === "declared_protocol_capabilities" && Array.isArray(effect.capabilities)
				? effect.capabilities.filter((capability): capability is string => typeof capability === "string")
				: []
		this.declaredCapabilities = declared
		const missing = TWL_KERNEL_REQUIRED_AUTHORITY_CAPABILITIES.filter((capability) => !declared.includes(capability))
		if (missing.length > 0) {
			throw new TWLKernelUnavailableError(
				`generated kernel refused (authority_capability_mismatch): the compiled kernel does not implement ${missing.join(", ")} — declared vocabulary [${declared.join(", ")}]`,
				"authority_capability_mismatch",
			)
		}
	}

	/** The authority vocabulary this RUNNING artifact declared. */
	authoritySemantics(): readonly string[] {
		return this.declaredCapabilities
	}

	/**
	 * ACT-CLINEMM-DEV-02A-C4-C2 (F78) — THE RELEASE-PREPARATION CAPABILITY PROBE.
	 *
	 * The capability probe above is the SAME gate a source-free installed runtime
	 * runs before any authority-bearing operation. Exposing it as an explicit,
	 * side-effect-free entrypoint lets release preparation establish that the
	 * artifact it is about to publish actually implements the required authority
	 * vocabulary — BEFORE it is treated as a fully qualified release artifact.
	 *
	 * This is deliberately NOT a second probe: it awaits the identical memoised
	 * `ensureAuthoritySemantics()` the runtime gate uses, so release
	 * qualification and runtime admission can never disagree. A compiled decoder
	 * that does not implement a required capability therefore refuses here with
	 * the same classified `authority_capability_mismatch` stage it would at
	 * runtime. A file copy alone is not release qualification; this is.
	 */
	async probeAuthorityCapabilities(): Promise<readonly string[]> {
		await this.ensureAuthoritySemantics()
		return this.declaredCapabilities
	}

	/**
	 * ACT-CLINEMM-VE-BRQ-04-C2 — FAIL-CLOSED RELATIVE-ADMISSION CAPABILITY CHECK.
	 *
	 * A host expecting to commit a baseline-relative obligation must not treat a
	 * stale or mismatched kernel artifact as supporting it. The kernel reports
	 * `baseline_relative_admission` ONLY from its compiled decoder actually
	 * accepting the `admit_relative_obligation` operation (`Codec.admissionVocabulary`),
	 * so an artifact built from a source tree without that operation cannot
	 * declare it. This awaits the SAME memoised probe every authority-bearing
	 * operation awaits (never a second probe) and throws a classified
	 * LOAD-class refusal when the running artifact cannot admit relative work.
	 *
	 * This is deliberately NOT part of `ensureAuthoritySemantics`: requiring it
	 * of every operation would change incumbent absolute behaviour.
	 */
	async requireRelativeAdmissionCapability(): Promise<readonly string[]> {
		await this.ensureAuthoritySemantics()
		if (!this.declaredCapabilities.includes(TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY)) {
			throw new TWLKernelUnavailableError(
				`generated kernel refused (relative_admission_capability_mismatch): the compiled kernel does not declare ${TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY} — declared vocabulary [${this.declaredCapabilities.join(", ")}]`,
				"relative_admission_capability_mismatch",
			)
		}
		return this.declaredCapabilities
	}

	async apply(operation: Record<string, unknown>, base: TWLSnapshotJson | null, timeoutMs = 4000): Promise<TWLStepResult> {
		// The probe establishes the required semantics BEFORE any real authority;
		// it is not itself gated (it would recurse).
		if (String(operation.tag) !== "declare_protocol_capabilities") {
			await this.ensureAuthoritySemantics()
		}
		return this.postOperation(operation, base, timeoutMs)
	}

	private async postOperation(
		operation: Record<string, unknown>,
		base: TWLSnapshotJson | null,
		timeoutMs = 4000,
	): Promise<TWLStepResult> {
		const tag = String(operation.tag)
		// `declare_protocol_capabilities` is answered against the empty ledger:
		// it declares a property of the artifact, not of a session.
		const carriesOwnBase = tag === "initialize" || tag === "restore_snapshot" || tag === "declare_protocol_capabilities"
		const previousRevision = carriesOwnBase ? 0 : (base?.revision ?? 0)
		if (!carriesOwnBase && !base) {
			throw new TWLKernelProtocolError(`operation ${tag} requires the committed snapshot`)
		}

		this.operationCounter += 1
		const opId = `${tag}#${this.operationCounter}`
		this.ports.inbound.send({
			...operation,
			opId,
			...(carriesOwnBase ? {} : { snapshot: base }),
		})
		const response = await this.next(timeoutMs, tag)
		if (response.kind === "decode_error") {
			throw new TWLKernelProtocolError(`kernel rejected operation ${tag}: ${response.error ?? "unknown"}`)
		}
		if (response.kind !== "state" || !response.model || !response.effect || !response.projection) {
			throw new TWLKernelProtocolError(`malformed kernel response to ${tag}`)
		}
		if (response.opId !== opId) {
			// A delayed, duplicated or wrong-task reply must never authorize this
			// operation.
			throw new TWLKernelProtocolError(
				`operation correlation failure on ${tag}: expected opId ${opId} received ${String(response.opId)}`,
			)
		}
		const revision = response.model.revision
		// `restore_snapshot` is not a transition: it adopts a previously
		// committed revision, so the +1 rule does not apply. Every other
		// operation must move by zero (refusal / no_effect) or exactly one.
		const isRestore = tag === "restore_snapshot"
		if (!isRestore && revision !== previousRevision && revision !== previousRevision + 1) {
			throw new TWLKernelProtocolError(`revision discontinuity on ${tag}: base=${previousRevision} received=${revision}`)
		}
		if (isRestore && revision < 0) {
			throw new TWLKernelProtocolError(`restore_snapshot produced a negative revision ${revision}`)
		}
		const effectRevision = effectRevisionOf(response.effect)
		if (effectRevision !== null && effectRevision !== revision) {
			throw new TWLKernelProtocolError(
				`effect/model revision mismatch on ${tag}: effect=${effectRevision} model=${revision}`,
			)
		}
		const expectedSession = this.expectedSessionId ?? base?.sessionId ?? null
		if (expectedSession !== null && expectedSession !== "" && response.model.sessionId !== expectedSession) {
			throw new TWLKernelProtocolError(
				`kernel session drift on ${tag}: expected ${expectedSession} received ${response.model.sessionId}`,
			)
		}
		this.expectedSessionId = response.model.sessionId
		return {
			model: response.model,
			effect: response.effect,
			projection: response.projection,
			refused: response.refused,
		}
	}

	/** The kernel has no teardown contract; the instance is dropped by the caller. */
	dispose(): void {
		this.queue.length = 0
		this.waiters.length = 0
	}
}
