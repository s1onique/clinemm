/**
 * ACT-CLINEMM-ELM-SEAM08-DEFERRED-COMPLETION-BARRIER-AUTHORITY-MIGRATION
 *
 * TypeScript adapter for the deferred-completion-barrier E3.1
 * Elm kernel.
 *
 * Architecture (per ACT §C2 / §C6 / §C12):
 *
 *     raw host facts (collected at the consult point)
 *       -> buildFactsJson(input)
 *       -> invokeElmKernel(factsJson)
 *       -> decodeBarrierDirective(...)
 *       -> typed BarrierDirective value
 *
 * C11 private-namespace isolation: mirrors the prior kernels'
 * pattern. NEVER mutates `globalThis.Elm`.
 *
 * The kernel-side asset ID is
 * `runtime-assets/deferred-completion-barrier.js`.
 *
 * The C15 strict-typing invariant applies: the Elm kernel uses
 * `Decode.decodeString`, which calls `JSON.parse` on the inbound
 * payload before running the schema decoder. The TS adapter MUST
 * pre-serialize the facts through `JSON.stringify` and pass the
 * resulting JSON STRING to the kernel.
 */

import { Logger } from "@/shared/services/Logger"

// ---------------------------------------------------------------------------
// Public typed surface
// ---------------------------------------------------------------------------

/**
 * Host-side facts about one E3.1 post-await consult point. Mirrors
 * the Elm `Facts` record 1:1 (see
 * `apps/vscode/elm/deferred-completion-barrier/src/Domain.elm`).
 */
/**
 * ACT-CLINEMM-STQ-01-C5 — the CLOSED authority source of the E3.1 request.
 * Mirrors the Elm `AuthoritySource` sum.
 */
export type DeferredCompletionBarrierAuthoritySource = "marker_bound" | "independent_result_drain"

/**
 * ACT-CLINEMM-STQ-01-C5 — the CLOSED entitlement evidence the host established
 * from incumbent authoritative sources (owner-scoped unconsumed terminal result
 * count AND its non-empty owned job id roster). Mirrors Elm `EntitlementEvidence`.
 */
export type DeferredCompletionBarrierEntitlementEvidence = "positive" | "absent_or_unknown"

export interface DeferredCompletionBarrierFactsInput {
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly markerSessionId: string
	readonly markerTaskId: string | undefined
	readonly markerEpoch: number
	readonly currentEpoch: number
	readonly continuationSessionEpoch: string
	readonly lastContinuationSessionEpoch: string | undefined
	readonly currentHeldSetSorted: readonly string[]
	readonly priorHeldSetSorted: readonly string[] | undefined
	readonly heldJobCount: number
	readonly liveMarkerPresent: boolean
	/**
	 * ACT-CLINEMM-STQ-01-C5: the closed authority source decided ONCE by the
	 * host at capture time. Optional for backward compatibility; ABSENT is
	 * conservatively treated as "marker_bound" (incumbent semantics), never as
	 * an implicit drain permission.
	 */
	readonly authoritySource?: DeferredCompletionBarrierAuthoritySource
	/**
	 * ACT-CLINEMM-STQ-01-C5: positive entitlement evidence for the CURRENT
	 * owner/occurrence. Optional; ABSENT is conservatively treated as
	 * "absent_or_unknown" (no implicit entitlement).
	 */
	readonly entitlementEvidence?: DeferredCompletionBarrierEntitlementEvidence
}

/**
 * The pure decision — 1:1 with the Elm `BarrierDirective` sum.
 */
export type DeferredCompletionBarrierDirective =
	| { readonly kind: "permit_enqueue"; readonly mustClearRearm: boolean }
	| { readonly kind: "suppress_duplicate" }
	| { readonly kind: "preserve_barrier" }
	| {
			readonly kind: "reject_stale_identity"
			readonly reason: "marker_absent" | "session_mismatch" | "task_mismatch" | "epoch_mismatch" | "entitlement_absent"
	  }

/**
 * What the consult returns. The producer treats every
 * non-`directive` outcome as `ElmUnavailable_UsePredecessor` (the
 * full TS predecessor path). The `directive` value carries the
 * typed decision; the `summary` is the diagnostic one-liner from
 * the Elm `Main.elm`.
 */
export type DeferredCompletionBarrierElmConsult =
	| {
			readonly kind: "directive"
			readonly value: DeferredCompletionBarrierDirective
			readonly summary: string
			readonly requestId: string | null
	  }
	| {
			readonly kind: "decode_error"
			readonly reason: string
			readonly classification: "deferred_completion_barrier_elm_decode_error"
			readonly requestId: string | null
	  }
	| {
			readonly kind: "kernel_offline"
			readonly classification: "deferred_completion_barrier_elm_kernel_offline"
	  }
	| {
			readonly kind: "no_decision"
			readonly classification: "deferred_completion_barrier_elm_no_decision"
	  }

/**
 * Kernel-side runtime asset id. MUST match the `_ELM_KERNELS`
 * entry in `scripts/build_dogfood_vsix_lib.py`.
 */
export const DEFERRED_COMPLETION_BARRIER_ELM_RUNTIME_ASSET_ID = "runtime-assets/deferred-completion-barrier.js"

// ---------------------------------------------------------------------------
// Facts JSON projection
// ---------------------------------------------------------------------------

export interface DeferredCompletionBarrierFactsJson {
	readonly version: 1
	readonly requestId: string | null
	readonly facts: {
		readonly sessionId: string
		readonly taskId: string | null
		readonly markerSessionId: string
		readonly markerTaskId: string | null
		readonly markerEpoch: number
		readonly currentEpoch: number
		readonly continuationSessionEpoch: string
		readonly lastContinuationSessionEpoch: string | null
		readonly currentHeldSetSorted: readonly string[]
		readonly priorHeldSetSorted: readonly string[] | null
		readonly heldJobCount: number
		readonly liveMarkerPresent: boolean
		readonly authoritySource: DeferredCompletionBarrierAuthoritySource
		readonly entitlementEvidence: DeferredCompletionBarrierEntitlementEvidence
	}
}

/**
 * Project the host input into the closed wire JSON shape.
 */
export function buildDeferredCompletionBarrierFactsJson(
	input: DeferredCompletionBarrierFactsInput,
	requestId: string | null = null,
): DeferredCompletionBarrierFactsJson {
	return {
		version: 1,
		requestId,
		facts: {
			sessionId: input.sessionId,
			taskId: input.taskId ?? null,
			markerSessionId: input.markerSessionId,
			markerTaskId: input.markerTaskId ?? null,
			markerEpoch: input.markerEpoch,
			currentEpoch: input.currentEpoch,
			continuationSessionEpoch: input.continuationSessionEpoch,
			lastContinuationSessionEpoch: input.lastContinuationSessionEpoch ?? null,
			currentHeldSetSorted: input.currentHeldSetSorted.slice().sort(),
			priorHeldSetSorted: input.priorHeldSetSorted === undefined ? null : input.priorHeldSetSorted.slice().sort(),
			heldJobCount: input.heldJobCount,
			liveMarkerPresent: input.liveMarkerPresent,
			// ACT-CLINEMM-STQ-01-C5: conservative defaults. An absent
			// authoritySource is incumbent marker-bound semantics; an absent
			// entitlementEvidence is never positive.
			authoritySource: input.authoritySource ?? "marker_bound",
			entitlementEvidence: input.entitlementEvidence ?? "absent_or_unknown",
		},
	}
}

// ---------------------------------------------------------------------------
// Kernel loader (mirrors the prior kernels' pattern)
// ---------------------------------------------------------------------------

interface PendingRequest {
	readonly resolve: (outbound: unknown) => void
	readonly reject: (err: Error) => void
	readonly timer: ReturnType<typeof setTimeout> | null
}

interface ElmKernelHandle {
	sendInbound: (jsonString: string) => void
	/**
	 * Pending-request map keyed by `requestId`. The adapter owns
	 * the map; the kernel only reads / writes through the
	 * `sendInbound` surface. The outbound subscription is owned
	 * by the loader (registered in `loadCompiledElmKernel`); the
	 * per-requestId dispatch is internal to the adapter.
	 */
	pending: Map<string, PendingRequest>
}

let _kernelInstance: ElmKernelHandle | null = null
let _kernelLoadAttempted = false
let _kernelLoadError: string | null = null
let _productionKernelPath: string | null = null

/**
 * ACT-CLINEMM-ELM-SEAM08.1-E3.1-AUTHORITY-CUTOVER (REVIEWER P1):
 * the production activator sets this BEFORE the first consult.
 * When set, the loader reads the staged runtime asset from the
 * packaged extension (the canonical VSIX path). When null, the
 * loader falls back to the source-tree vendor path (test/dev
 * mode).
 */
export function setDeferredCompletionBarrierElmProductionKernelPath(path: string | null): void {
	_productionKernelPath = path
}

export function getDeferredCompletionBarrierElmProductionKernelPath(): string | null {
	return _productionKernelPath
}

/**
 * ACT-CLINEMM-ELM-SEAM08.1-E3.1-AUTHORITY-CUTOVER (REVIEWER P0):
 * unique request ID generator. The adapter generates a fresh
 * opaque token for EVERY consult; the Elm kernel echoes the
 * token back on the outbound message; the pending-map
 * dispatch routes the response to the matching resolver
 * only. A missing-token or token-mismatched response is
 * dropped (the caller's consult will resolve via its own
 * timeout, not by stealing another request's response).
 */
let _requestIdCounter = 0
function nextRequestId(): string {
	_requestIdCounter = (Date.now() * 1000 + _requestIdCounter + 1) % 0x7fffffff
	return `dcb-${_requestIdCounter.toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`
}

/**
 * ACT-CLINEMM-ELM-SEAM08.2-E3.1-PRODUCTION-CUTOVER (REVIEWER P0):
 * bounded response timeout. Every pending request MUST
 * eventually resolve or reject; its map entry MUST be removed.
 * The default is conservative (5 seconds) - long enough to
 * absorb a single Platform.worker flush + outbound routing
 * under any realistic load, short enough that a hung Elm
 * kernel cannot pin a coordinator promise indefinitely.
 *
 * This is NOT a production SLA - it is the settlement
 * guarantee. The cutover ACT may lower this for specific
 * coordinator paths (e.g. terminal-idle re-eval) but the
 * adapter-level default is intentionally conservative.
 *
 * The reject path maps to the existing C4 conservation
 * contract: `no_response -> ElmUnavailable_UsePredecessor` -
 * the `Promise` rejection is caught by
 * `consultDeferredCompletionBarrierElmKernel`'s try/catch and
 * surfaced as a `decode_error` consult, which the production
 * caller falls through to the original TS predecessor path.
 */
const DEFAULT_RESPONSE_TIMEOUT_MS = 5_000

/**
 * ACT-CLINEMM-ELM-SEAM08.2 (REVIEWER P0): the error class
 * raised when a pending request times out. Surfaced via the
 * public-adapter boundary as a `decode_error` consult.
 */
class DeferredCompletionBarrierRequestTimeoutError extends Error {
	constructor(
		public readonly requestId: string,
		public readonly timeoutMs: number,
	) {
		super(`[deferred-completion-barrier-elm] no_response within ${timeoutMs}ms (requestId=${requestId})`)
		this.name = "DeferredCompletionBarrierRequestTimeoutError"
	}
}

/**
 * ACT-CLINEMM-ELM-SEAM08.2 (REVIEWER P1): public-level
 * pending-request map. The default invoke path uses
 * `kernel.pending` (an Elm-kernel-internal map); the public
 * boundary needs its own map to enforce duplicate-ID
 * rejection when a custom `invokeForProduction` is supplied
 * (the public boundary never touches `kernel.pending`).
 *
 * The two maps are kept in sync via the `defaultInvokeElmKernel`
 * path; a public consult that uses a custom
 * `invokeForProduction` only uses this public map.
 *
 * The map is intentionally separate from `kernel.pending` to
 * keep the kernel-side concern (per-requestId routing of
 * Elm outbound messages) decoupled from the public-adapter
 * concern (settlement guarantee + duplicate-ID rejection at
 * the public boundary).
 */
const _publicPendingByRequestId = new Map<string, true>()

function loadCompiledElmKernel(): ElmKernelHandle | null {
	if (_kernelInstance) {
		return _kernelInstance
	}
	if (_kernelLoadAttempted && _kernelLoadError) {
		return null
	}
	_kernelLoadAttempted = true
	// Evaluate the bundle in a controlled scope so the kernel's
	// `Elm.Main` global does not collide with other kernels.
	// Mirrors `ensureElmKernelEvaluated` in
	// apps/vscode/src/sdk/completion-continuation-control-elm.ts.
	const path = require("node:path") as typeof import("node:path")
	const fs = require("node:fs") as typeof import("node:fs")
	// ACT-CLINEMM-ELM-SEAM08.1-E3.1-AUTHORITY-CUTOVER (REVIEWER P1):
	// the candidate paths now cover BOTH the source-tree vendor
	// (test/back-door load) AND the installed VSIX runtime-assets
	// path (production load). The production activator sets
	// `_productionKernelPath` via `setDeferredCompletionBarrierElmProductionKernelPath`
	// BEFORE the first consult; that path is the canonical
	// resolution for the packaged extension. The source-tree
	// candidate is a fallback for dev-mode and test runs.
	const candidatePaths = [
		_productionKernelPath,
		path.resolve(__dirname, "..", "..", "elm", "deferred-completion-barrier", "vendor", "deferred-completion-barrier.js"),
	].filter((p): p is string => typeof p === "string" && p.length > 0)
	let code: string | null = null
	for (const candidate of candidatePaths) {
		if (fs.existsSync(candidate)) {
			try {
				code = fs.readFileSync(candidate, "utf-8")
				break
			} catch {
				code = null
			}
		}
	}
	if (code === null) {
		_kernelLoadError = "Elm kernel bundle not found at any candidate path"
		return null
	}
	let namespace: Record<string, unknown>
	try {
		namespace = {}
		const evaluator = new Function("scope", `${code}; return this;`)
		evaluator.call(namespace, namespace)
	} catch (err) {
		_kernelLoadError = err instanceof Error ? err.message : String(err)
		return null
	}
	const kernelExports = (namespace as { Elm?: Record<string, unknown> }).Elm ?? null
	if (!kernelExports) {
		_kernelLoadError = "Elm namespace not exposed by the kernel bundle"
		return null
	}
	const mainModule = kernelExports.Main as
		| {
				readonly init?: (flags: unknown) => {
					readonly ports: {
						readonly inbound: { send: (v: unknown) => void }
						readonly outbound: { subscribe: (cb: (v: unknown) => void) => void }
					}
				}
		  }
		| undefined
	if (!mainModule || typeof mainModule.init !== "function") {
		_kernelLoadError = "Elm.Main.init not exposed by the kernel bundle"
		return null
	}
	let app: ReturnType<NonNullable<typeof mainModule.init>> | null = null
	try {
		app = mainModule.init({})
	} catch (err) {
		_kernelLoadError = err instanceof Error ? err.message : String(err)
		return null
	}
	if (!app || !app.ports || !app.ports.inbound || !app.ports.outbound) {
		_kernelLoadError = "Elm kernel app is missing inbound/outbound ports"
		return null
	}
	// ACT-CLINEMM-ELM-SEAM08.1-E3.1-AUTHORITY-CUTOVER (REVIEWER P0):
	// the adapter owns a per-requestId pending map; the kernel
	// only emits via `outbound.subscribe`. The handler routes
	// each outbound message to the resolver keyed by the
	// echoed `requestId`. Two concurrent consults cannot swap
	// responses because each resolver fires only when its
	// specific requestId arrives.
	const pending = new Map<string, PendingRequest>()
	app.ports.outbound.subscribe((v: unknown) => {
		// C4 conservation: a `ready` message has no requestId
		// and no pending entry. It is informational only and
		// is silently dropped (the kernel confirms init).
		if (v === null || typeof v !== "object") return
		const msg = v as { readonly kind?: string; readonly requestId?: unknown }
		if (msg.kind === "ready") return
		const requestId = typeof msg.requestId === "string" ? msg.requestId : null
		if (requestId === null) {
			// REVIEWER P0: the Elm kernel echoes correlation
			// identifiers; the TS transport MUST enforce
			// correlation. An outbound message with a missing
			// requestId is a contract violation — the
			// requestId is required for any consult that has
			// a non-direct response shape.
			return
		}
		const entry = pending.get(requestId)
		if (!entry) return
		pending.delete(requestId)
		if (entry.timer !== null) clearTimeout(entry.timer)
		entry.resolve(v)
	})
	_kernelInstance = {
		sendInbound(value: unknown) {
			app?.ports.inbound.send(value)
		},
		pending,
	}
	return _kernelInstance
}

export function getDeferredCompletionBarrierElmKernelDiagnostic(): {
	readonly loaded: boolean
	readonly error: string | null
} {
	if (_kernelInstance) {
		return { loaded: true, error: null }
	}
	if (!_kernelLoadAttempted) {
		return { loaded: false, error: null }
	}
	return { loaded: false, error: _kernelLoadError }
}

export function resetDeferredCompletionBarrierElmKernelForTests(): void {
	_kernelInstance = null
	_kernelLoadAttempted = false
	_kernelLoadError = null
	_productionKernelPath = null
}

// ---------------------------------------------------------------------------
// Outbound decoder
// ---------------------------------------------------------------------------

interface OutboundMessage {
	readonly kind: string
	readonly directive?: {
		readonly kind?: string
		readonly mustClearRearm?: boolean
		readonly reason?: string
	}
	readonly error?: string
	readonly requestId?: string | null
}

/**
 * Decode a typed `DeferredCompletionBarrierDirective` from the
 * outbound JSON. Fail-closed: any unknown `kind` becomes
 * `decode_error` (C13 invariant).
 */
function decodeBarrierDirective(out: OutboundMessage): DeferredCompletionBarrierElmConsult {
	if (out.kind !== "directive" || !out.directive) {
		return {
			kind: "decode_error",
			reason: `outbound kind=${out.kind} (expected "directive")`,
			classification: "deferred_completion_barrier_elm_decode_error",
			requestId: out.requestId ?? null,
		}
	}
	const d = out.directive
	switch (d.kind) {
		case "permit_enqueue":
			return {
				kind: "directive",
				value: {
					kind: "permit_enqueue",
					mustClearRearm: d.mustClearRearm === true,
				},
				summary: "permit_enqueue",
				requestId: out.requestId ?? null,
			}
		case "suppress_duplicate":
			return {
				kind: "directive",
				value: { kind: "suppress_duplicate" },
				summary: "suppress_duplicate",
				requestId: out.requestId ?? null,
			}
		case "preserve_barrier":
			return {
				kind: "directive",
				value: { kind: "preserve_barrier" },
				summary: "preserve_barrier",
				requestId: out.requestId ?? null,
			}
		case "reject_stale_identity": {
			const reason = d.reason
			if (
				reason === "marker_absent" ||
				reason === "session_mismatch" ||
				reason === "task_mismatch" ||
				reason === "epoch_mismatch"
			) {
				return {
					kind: "directive",
					value: { kind: "reject_stale_identity", reason },
					summary: `reject_stale_identity:${reason}`,
					requestId: out.requestId ?? null,
				}
			}
			return {
				kind: "decode_error",
				reason: `unknown reject_stale_identity reason=${reason}`,
				classification: "deferred_completion_barrier_elm_decode_error",
				requestId: out.requestId ?? null,
			}
		}
		default:
			return {
				kind: "decode_error",
				reason: `unknown directive kind=${d.kind}`,
				classification: "deferred_completion_barrier_elm_decode_error",
				requestId: out.requestId ?? null,
			}
	}
}

// ---------------------------------------------------------------------------
// Production consult
// ---------------------------------------------------------------------------

let _kernelOfflineCounter = 0
let _decodeErrorCounter = 0

/**
 * ACT-CLINEMM-ELM-SEAM08.1-E3.1-AUTHORITY-CUTOVER (REVIEWER P1):
 * strict public-adapter boundary validator. Runs on EVERY
 * consult result — including custom `invokeForProduction` —
 * to enforce the closed directive schema. Unknown kinds,
 * missing required fields (e.g. `mustClearRearm` on a
 * `permit_enqueue`), and wrong `requestId` echoes are
 * rejected as `decode_error` BEFORE the result leaves the
 * adapter. The prior substrate was too permissive (a custom
 * invoke could return any shape; the default decoder coerced
 * missing `mustClearRearm` to `false`).
 */
function validateConsultResult(
	result: DeferredCompletionBarrierElmConsult,
	expectedRequestId: string | null,
): DeferredCompletionBarrierElmConsult {
	if (result.kind !== "directive") {
		// Non-directive outcomes (kernel_offline / decode_error /
		// no_decision) are accepted as-is.
		return result
	}
	// Strict requestId echo: the directive's requestId MUST
	// match the expected requestId. A mismatch is a contract
	// violation; the directive cannot be honored.
	if (result.requestId !== expectedRequestId) {
		_decodeErrorCounter += 1
		return {
			kind: "decode_error",
			reason: `directive requestId=${String(result.requestId)} does not match expected=${String(expectedRequestId)}`,
			classification: "deferred_completion_barrier_elm_decode_error",
			requestId: expectedRequestId,
		}
	}
	// Strict value-kind validation: every directive variant
	// has a closed shape. The default decoder already validates
	// most cases; this is a second-pass guard for the custom
	// `invokeForProduction` path.
	const v = result.value
	switch (v.kind) {
		case "permit_enqueue":
			// `mustClearRearm` MUST be an actual boolean (not
			// coerced from undefined). The default decoder uses
			// `=== true` which collapses undefined to false;
			// the strict validator enforces a real boolean.
			if (typeof (v as { mustClearRearm: unknown }).mustClearRearm !== "boolean") {
				_decodeErrorCounter += 1
				return {
					kind: "decode_error",
					reason: "permit_enqueue directive missing boolean mustClearRearm",
					classification: "deferred_completion_barrier_elm_decode_error",
					requestId: expectedRequestId,
				}
			}
			return result
		case "suppress_duplicate":
		case "preserve_barrier":
			return result
		case "reject_stale_identity": {
			const reason = (v as { reason: unknown }).reason
			if (
				reason !== "marker_absent" &&
				reason !== "session_mismatch" &&
				reason !== "task_mismatch" &&
				reason !== "epoch_mismatch" &&
				reason !== "entitlement_absent"
			) {
				_decodeErrorCounter += 1
				return {
					kind: "decode_error",
					reason: `reject_stale_identity directive has invalid reason=${String(reason)}`,
					classification: "deferred_completion_barrier_elm_decode_error",
					requestId: expectedRequestId,
				}
			}
			return result
		}
		default:
			_decodeErrorCounter += 1
			return {
				kind: "decode_error",
				reason: `unknown directive kind=${String((v as { kind: unknown }).kind)}`,
				classification: "deferred_completion_barrier_elm_decode_error",
				requestId: expectedRequestId,
			}
	}
}

async function defaultInvokeElmKernel(facts: DeferredCompletionBarrierFactsJson): Promise<DeferredCompletionBarrierElmConsult> {
	const kernel = loadCompiledElmKernel()
	if (!kernel) {
		_kernelOfflineCounter += 1
		Logger.error(`[deferred-completion-barrier-elm] kernel offline (count=${_kernelOfflineCounter})`)
		return {
			kind: "kernel_offline",
			classification: "deferred_completion_barrier_elm_kernel_offline",
		}
	}
	const requestId = facts.requestId
	if (requestId === null) {
		// REVIEWER P0: the production consult MUST generate a
		// unique requestId and pass it through the wire. A
		// null requestId at the default-invoke seam is a
		// programming error (the public
		// `consultDeferredCompletionBarrierElmKernel` wrapper
		// always sets one).
		_decodeErrorCounter += 1
		return {
			kind: "decode_error",
			reason: "consult produced null requestId; cannot correlate response",
			classification: "deferred_completion_barrier_elm_decode_error",
			requestId: null,
		}
	}
	// C15: pre-serialize to a JSON string so the kernel's
	// `Decode.decodeString` parses it and the strict-typing
	// checks fire.
	const wireValue = JSON.stringify(facts)
	// REVIEWER P1 (SEAM08.2): duplicate-requestId safety. If
	// the same explicit requestId is already in flight, the
	// in-flight request is left UNTOUCHED and this call is
	// rejected as a contract violation. The pending map is
	// not overwritten (so the original caller keeps its
	// resolver). A genuine collision is rare in production
	// (the default `nextRequestId()` is opaque + monotonic)
	// but the public API explicitly accepts caller-supplied
	// requestIds and must defend against them.
	if (kernel.pending.has(requestId)) {
		_decodeErrorCounter += 1
		Logger.error(
			`[deferred-completion-barrier-elm] duplicate_request_id: requestId=${requestId} already in flight; in-flight request untouched`,
		)
		return {
			kind: "decode_error",
			reason: `duplicate_request_id: requestId=${requestId} already in flight`,
			classification: "deferred_completion_barrier_elm_decode_error",
			requestId,
		}
	}
	// REVIEWER P0 (SEAM08.2): register a per-requestId pending
	// resolver BEFORE sending the inbound payload. The Elm
	// kernel will emit the outbound message on the next
	// event-loop tick; the pending map dispatches it to this
	// consult's resolver only. The Promise is bounded by
	// `responseTimeoutMs` so a hung kernel cannot pin the
	// coordinator indefinitely. On settlement (response OR
	// timeout OR sendInbound throw) the entry is removed
	// from the pending map and the timer is cleared.
	const response = await new Promise<unknown>((resolve, reject) => {
		let entry: PendingRequest | null = null
		const timeoutHandle = setTimeout(() => {
			if (entry === null) return
			const current = kernel.pending.get(requestId)
			if (current === entry) {
				kernel.pending.delete(requestId)
			}
			entry = null
			reject(new DeferredCompletionBarrierRequestTimeoutError(requestId, DEFAULT_RESPONSE_TIMEOUT_MS))
		}, DEFAULT_RESPONSE_TIMEOUT_MS)
		entry = {
			resolve: (v: unknown) => {
				if (entry === null) return
				clearTimeout(timeoutHandle)
				if (kernel.pending.get(requestId) === entry) {
					kernel.pending.delete(requestId)
				}
				entry = null
				resolve(v)
			},
			reject: (err: Error) => {
				if (entry === null) return
				clearTimeout(timeoutHandle)
				if (kernel.pending.get(requestId) === entry) {
					kernel.pending.delete(requestId)
				}
				entry = null
				reject(err)
			},
			timer: timeoutHandle,
		}
		kernel.pending.set(requestId, entry)
		try {
			kernel.sendInbound(wireValue)
		} catch (err) {
			// The entry's own reject handler will clear the
			// timer and delete the pending entry. We do not
			// need a separate cleanup here.
			entry.reject(err instanceof Error ? err : new Error(String(err)))
		}
	})
	const out = response as OutboundMessage | null
	if (out === null) {
		_decodeErrorCounter += 1
		return {
			kind: "no_decision",
			classification: "deferred_completion_barrier_elm_no_decision",
		}
	}
	return decodeBarrierDirective(out)
}

/**
 * Public consult entry point. Generates a unique `requestId`
 * (when one is not supplied), invokes the kernel, runs the
 * result through the strict public-adapter boundary
 * validator, and returns a typed
 * `DeferredCompletionBarrierElmConsult`.
 *
 * REVIEWER P0: every consult has its own opaque `requestId`;
 * the kernel echoes it; the adapter's pending-map dispatch
 * routes the response to the matching resolver only.
 *
 * REVIEWER P1: every result passes through
 * `validateConsultResult` which enforces the closed
 * directive schema (including mandatory `mustClearRearm`).
 * A custom `invokeForProduction` cannot bypass fail-closed.
 */
export async function consultDeferredCompletionBarrierElmKernel(
	input: DeferredCompletionBarrierFactsInput,
	options?: {
		readonly invokeForProduction?: (facts: DeferredCompletionBarrierFactsJson) => Promise<DeferredCompletionBarrierElmConsult>
		readonly requestId?: string | null
		readonly responseTimeoutMs?: number
	},
): Promise<DeferredCompletionBarrierElmConsult> {
	const requestId = options?.requestId ?? nextRequestId()
	const invoke = options?.invokeForProduction ?? defaultInvokeElmKernel
	// REVIEWER P1 (SEAM08.2): duplicate-requestId safety at
	// the PUBLIC boundary (independent of which invoke is
	// used). The default-invoke path ALSO checks
	// `kernel.pending` for the same key (a defense-in-depth
	// measure), but the public-level check fires first and
	// applies to BOTH the default and custom invoke paths.
	if (_publicPendingByRequestId.has(requestId)) {
		_decodeErrorCounter += 1
		Logger.error(
			`[deferred-completion-barrier-elm] duplicate_request_id: requestId=${requestId} already in flight at public boundary; in-flight request untouched`,
		)
		return {
			kind: "decode_error",
			reason: `duplicate_request_id: requestId=${requestId} already in flight`,
			classification: "deferred_completion_barrier_elm_decode_error",
			requestId,
		}
	}
	_publicPendingByRequestId.set(requestId, true)
	const facts = buildDeferredCompletionBarrierFactsJson(input, requestId)
	// REVIEWER P0 (SEAM08.2): race the public-adapter
	// Promise against the same settlement guarantee the
	// default-invoke path uses. Without this outer race, a
	// custom `invokeForProduction` that never resolves
	// (or one that hangs under load) would pin the
	// coordinator Promise indefinitely. The C4 conservation
	// contract requires every consult to eventually surface
	// `no_response` -> `ElmUnavailable_UsePredecessor`.
	const timeoutMs = options?.responseTimeoutMs ?? DEFAULT_RESPONSE_TIMEOUT_MS
	let timeoutHandle: ReturnType<typeof setTimeout> | null = null
	const timeoutPromise = new Promise<DeferredCompletionBarrierElmConsult>((resolve) => {
		timeoutHandle = setTimeout(() => {
			_decodeErrorCounter += 1
			Logger.error(
				`[deferred-completion-barrier-elm] no_response within ${timeoutMs}ms at public boundary (requestId=${requestId})`,
			)
			resolve({
				kind: "decode_error",
				reason: `no_response: consult did not settle within ${timeoutMs}ms`,
				classification: "deferred_completion_barrier_elm_decode_error",
				requestId,
			})
		}, timeoutMs)
	})
	try {
		const invokePromise = invoke(facts)
		const result = await Promise.race([invokePromise, timeoutPromise])
		if (timeoutHandle !== null) clearTimeout(timeoutHandle)
		// REVIEWER P1: every result passes through the strict
		// public-adapter boundary validator. A custom
		// `invokeForProduction` cannot bypass fail-closed.
		return validateConsultResult(result, requestId)
	} catch (err) {
		if (timeoutHandle !== null) clearTimeout(timeoutHandle)
		Logger.error(`[deferred-completion-barrier-elm] kernel threw: ${err instanceof Error ? err.message : String(err)}`)
		_decodeErrorCounter += 1
		return {
			kind: "decode_error",
			reason: err instanceof Error ? err.message : String(err),
			classification: "deferred_completion_barrier_elm_decode_error",
			requestId,
		}
	} finally {
		// REVIEWER P1 (SEAM08.2): the public-level pending
		// entry MUST be removed on EVERY code path (success,
		// failure, timeout, duplicate-rejection). Without
		// the `finally`, a hung invoke or a thrown error would
		// leak the entry and deadlock the next consult with
		// the same requestId.
		_publicPendingByRequestId.delete(requestId)
	}
}

export function getDeferredCompletionBarrierElmAuthorityCounters(): {
	readonly kernelOffline: number
	readonly decodeError: number
} {
	return { kernelOffline: _kernelOfflineCounter, decodeError: _decodeErrorCounter }
}

export function resetDeferredCompletionBarrierElmAuthorityForTests(): void {
	_kernelOfflineCounter = 0
	_decodeErrorCounter = 0
	// ACT-CLINEMM-ELM-SEAM08.2 (REVIEWER P1): the public
	// pending map must be cleared between tests so a leaked
	// entry from a hung test does not deadlock the next
	// test's first consult.
	_publicPendingByRequestId.clear()
}
