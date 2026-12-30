/**
 * ACT-CLINEMM-ALM-03-TOTAL-ELM-LEARN-DECISION-KERNEL-AND-ZERO-APPROVAL-EXECUTION-01
 *
 * TypeScript adapter for the ALM-03 learn-decision-authority Elm kernel.
 *
 * The Elm kernel OWNS the effective Learn decision. This adapter only:
 *   - projects host-owned facts into the closed wire JSON,
 *   - invokes the compiled kernel through its private namespace,
 *   - fail-closed-decodes the outbound directive,
 *   - revalidates identity/authority facts before execution.
 *
 * It can NEVER upgrade a refusal into an approval request: the closed
 * decision vocabulary has no ask/pending constructor, and every
 * non-directive outcome (decode error, offline kernel, timeout, malformed
 * or unknown directive) maps to a typed NON-INTERACTIVE refusal.
 *
 * Mirrors the incumbent private-namespace worker pattern
 * (`apps/vscode/src/sdk/background-notify-authority-elm.ts`): the bundle is
 * evaluated into a per-kernel namespace object and NEVER mutates globalThis.
 */

import { pathToFileURL } from "node:url"
import { Logger } from "@/shared/services/Logger"

export const LEARN_DECISION_AUTHORITY_ELM_RUNTIME_ASSET_ID = "runtime-assets/learn-decision-authority.js" as const

export type LearnShadowKind = "allow" | "ask" | "deny"

export interface LearnShadowVerdict {
	readonly kind: LearnShadowKind
	readonly source: string
	readonly reason: string
	readonly refusalClasses: readonly string[]
}

export type LearnParserCategory = "structured" | "opaque" | "invalid" | "unavailable"
export type LearnReservationState = "reserved" | "failed" | "absent"

/** Closed Learn decision — there is NO ask and NO pending constructor. */
export type LearnDecisionValue =
	| { readonly kind: "execute"; readonly planRef: string; readonly shadow: LearnShadowVerdict }
	| { readonly kind: "refuse"; readonly reason: string; readonly shadow: LearnShadowVerdict }
	| { readonly kind: "reformulate"; readonly message: string; readonly shadow: LearnShadowVerdict }
	| { readonly kind: "ordinary" }

/** Host-owned facts projected into the kernel. */
export interface LearnDecisionFactsInput {
	readonly learnSelected: boolean
	readonly bindingReady: boolean
	readonly ownerCurrent: boolean
	readonly consentCurrent: boolean
	readonly occurrenceGeneration: number
	readonly currentGeneration: number
	readonly planValid: boolean
	readonly planRef: string
	readonly hardDeny: boolean
	readonly explicitProhibition: boolean
	readonly supportedRoute: boolean
	readonly backendAvailable: boolean
	readonly independentAuthority: boolean
	readonly parserCategory: LearnParserCategory
	readonly shadow: LearnShadowVerdict
	readonly reservationState: LearnReservationState
	readonly reformulationAttempted: boolean
	readonly reformulationEligible: boolean
}

export type LearnDecisionAudit =
	| {
			readonly kind: "directive"
			readonly value: LearnDecisionValue
			readonly summary: string
			readonly requestId: string | null
	  }
	| {
			readonly kind: "decode_error"
			readonly reason: string
			readonly classification: "learn_decision_authority_elm_decode_error"
			readonly requestId: string | null
	  }
	| {
			readonly kind: "kernel_offline"
			readonly classification: "learn_decision_authority_elm_kernel_offline"
	  }
	| {
			readonly kind: "response_timeout"
			readonly requestId: string
			readonly timeoutMs: number
			readonly classification: "learn_decision_authority_elm_response_timeout"
	  }
	| {
			readonly kind: "response_mismatch"
			readonly requestId: string | null
			readonly reason: string
			readonly classification: "learn_decision_authority_elm_response_mismatch"
	  }

export interface LearnDecisionEnvelope {
	readonly requestId: string
	readonly facts: LearnDecisionFactsInput
}

export function buildLearnDecisionEnvelope(requestId: string, facts: LearnDecisionFactsInput): LearnDecisionEnvelope {
	return {
		requestId,
		facts: {
			...facts,
			shadow: {
				kind: facts.shadow.kind,
				source: facts.shadow.source,
				reason: facts.shadow.reason,
				refusalClasses: [...facts.shadow.refusalClasses],
			},
		},
	}
}

interface OutboundMessage {
	readonly kind?: string
	readonly requestId?: string | null
	readonly summary?: string
	readonly error?: string
	readonly decision?: {
		readonly kind?: string
		readonly planRef?: string
		readonly reason?: string
		readonly message?: string
		readonly shadow?: unknown
	}
}

function decodeShadow(raw: unknown): LearnShadowVerdict | null {
	if (raw === null || typeof raw !== "object") return null
	const s = raw as { kind?: unknown; source?: unknown; reason?: unknown; refusalClasses?: unknown }
	if (s.kind !== "allow" && s.kind !== "ask" && s.kind !== "deny") return null
	if (typeof s.source !== "string" || typeof s.reason !== "string") return null
	if (!Array.isArray(s.refusalClasses) || !s.refusalClasses.every((c) => typeof c === "string")) return null
	return {
		kind: s.kind,
		source: s.source,
		reason: s.reason,
		refusalClasses: [...(s.refusalClasses as string[])],
	}
}

function extractRequestId(out: unknown): string | null {
	if (out === null || typeof out !== "object") return null
	const msg = out as OutboundMessage
	if (typeof msg.requestId === "string" && msg.requestId.length > 0) return msg.requestId
	return null
}

function decodeDirective(out: unknown): LearnDecisionAudit {
	if (out === null || typeof out !== "object") {
		return {
			kind: "decode_error",
			reason: "kernel emitted no outbound message",
			classification: "learn_decision_authority_elm_decode_error",
			requestId: null,
		}
	}
	const msg = out as OutboundMessage
	const requestId = extractRequestId(out)
	if (msg.kind === "decode_error") {
		return {
			kind: "decode_error",
			reason: msg.error ?? "(missing error message)",
			classification: "learn_decision_authority_elm_decode_error",
			requestId,
		}
	}
	if (msg.kind === "ready") {
		return {
			kind: "decode_error",
			reason: "kernel ready message carried no decision",
			classification: "learn_decision_authority_elm_decode_error",
			requestId,
		}
	}
	if (msg.kind !== "directive") {
		return {
			kind: "decode_error",
			reason: `unknown outbound kind: ${String(msg.kind)}`,
			classification: "learn_decision_authority_elm_decode_error",
			requestId,
		}
	}
	const decision = msg.decision
	if (decision === null || typeof decision !== "object" || typeof decision.kind !== "string") {
		return {
			kind: "decode_error",
			reason: "directive missing typed decision.kind",
			classification: "learn_decision_authority_elm_decode_error",
			requestId,
		}
	}
	switch (decision.kind) {
		case "ordinary":
			return {
				kind: "directive",
				value: { kind: "ordinary" },
				summary: msg.summary ?? "ordinary",
				requestId,
			}
		case "execute": {
			const shadow = decodeShadow(decision.shadow)
			if (shadow === null || typeof decision.planRef !== "string" || decision.planRef.length === 0) {
				return {
					kind: "decode_error",
					reason: "execute directive missing planRef or shadow",
					classification: "learn_decision_authority_elm_decode_error",
					requestId,
				}
			}
			return {
				kind: "directive",
				value: { kind: "execute", planRef: decision.planRef, shadow },
				summary: msg.summary ?? `execute:${decision.planRef}`,
				requestId,
			}
		}
		case "refuse": {
			const shadow = decodeShadow(decision.shadow)
			if (shadow === null || typeof decision.reason !== "string") {
				return {
					kind: "decode_error",
					reason: "refuse directive missing reason or shadow",
					classification: "learn_decision_authority_elm_decode_error",
					requestId,
				}
			}
			return {
				kind: "directive",
				value: { kind: "refuse", reason: decision.reason, shadow },
				summary: msg.summary ?? `refuse:${decision.reason}`,
				requestId,
			}
		}
		case "reformulate": {
			const shadow = decodeShadow(decision.shadow)
			if (shadow === null || typeof decision.message !== "string") {
				return {
					kind: "decode_error",
					reason: "reformulate directive missing message or shadow",
					classification: "learn_decision_authority_elm_decode_error",
					requestId,
				}
			}
			return {
				kind: "directive",
				value: { kind: "reformulate", message: decision.message, shadow },
				summary: msg.summary ?? "reformulate",
				requestId,
			}
		}
		default:
			return {
				kind: "decode_error",
				reason: `unknown decision kind: ${String(decision.kind)}`,
				classification: "learn_decision_authority_elm_decode_error",
				requestId,
			}
	}
}

// ---------------------------------------------------------------------------
// Kernel loader (lazy, fail-closed, private namespace)
// ---------------------------------------------------------------------------

export interface CompiledElmKernel {
	sendInbound(value: unknown): void
}

let cachedKernel: CompiledElmKernel | null = null
let _kernelNamespace: Record<string, unknown> | null = null
let _kernelEvaluatedOnce = false
let _productionKernelPath: string | null = null

export function defaultLearnDecisionElmKernelPath(): string {
	const url = new URL("../../elm/learn-decision-authority/vendor/learn-decision-authority.js", pathToFileURL(__filename))
	return url.pathname
}

export function setLearnDecisionElmProductionKernelPath(path: string | null): void {
	_productionKernelPath = path
}

export function resolveLearnDecisionKernelPath(): string {
	if (typeof _productionKernelPath === "string" && _productionKernelPath.length > 0) return _productionKernelPath
	return defaultLearnDecisionElmKernelPath()
}

interface PendingEntry {
	readonly resolve: (audit: LearnDecisionAudit) => void
	readonly timeoutHandle: ReturnType<typeof setTimeout> | null
}

const _pendingByRequestId = new Map<string, PendingEntry>()
let _requestIdCounter = 0
function nextRequestId(): string {
	_requestIdCounter = (Date.now() * 1000 + _requestIdCounter + 1) % 0x7fffffff
	return `lda-${_requestIdCounter.toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`
}

function settlePending(requestId: string, audit: LearnDecisionAudit): boolean {
	const entry = _pendingByRequestId.get(requestId)
	if (!entry) return false
	_pendingByRequestId.delete(requestId)
	if (entry.timeoutHandle !== null) clearTimeout(entry.timeoutHandle)
	entry.resolve(audit)
	return true
}

function routeOutbound(out: unknown): void {
	if (out === null || typeof out !== "object") {
		Logger.error("[learn-decision-authority-elm] outbound null/non-object")
		return
	}
	const msg = out as OutboundMessage
	if (msg.kind === "ready") return
	const requestId = extractRequestId(out)
	if (requestId === null) {
		Logger.error(`[learn-decision-authority-elm] response_mismatch: outbound has no requestId (kind=${msg.kind})`)
		return
	}
	const audit = decodeDirective(out)
	settlePending(requestId, audit)
}

function disposeAllPending(reason: LearnDecisionAudit): void {
	for (const [, entry] of _pendingByRequestId) {
		if (entry.timeoutHandle !== null) clearTimeout(entry.timeoutHandle)
		entry.resolve(reason)
	}
	_pendingByRequestId.clear()
}

interface ElmKernelPorts {
	readonly inbound: { send: (v: unknown) => void }
	readonly outbound: { subscribe: (cb: (v: unknown) => void) => void }
}

interface ElmKernelApp {
	readonly ports: ElmKernelPorts
}

interface ElmMainInit {
	readonly init: (flags: unknown) => ElmKernelApp
}

interface ElmNamespace {
	readonly Main?: ElmMainInit
}

interface ElmRoot {
	readonly Elm?: ElmNamespace
}

let _kernelDiagnosticStage: string = "not_attempted"
export function getLearnDecisionElmKernelStage(): string {
	return _kernelDiagnosticStage
}

export function ensureLearnDecisionKernelEvaluated(kernelPath: string): boolean {
	if (_kernelEvaluatedOnce && _kernelNamespace) return true
	if (typeof kernelPath !== "string" || kernelPath.length === 0) {
		_kernelDiagnosticStage = "failed:KERNEL_PATH_UNRESOLVED"
		return false
	}
	let code: string
	try {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const fs = require("node:fs") as typeof import("node:fs")
		if (!fs.existsSync(kernelPath)) {
			_kernelDiagnosticStage = "failed:KERNEL_FILE_MISSING"
			return false
		}
		code = fs.readFileSync(kernelPath, "utf8") as string
	} catch {
		_kernelDiagnosticStage = "failed:KERNEL_READ_FAILED"
		return false
	}
	try {
		// eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
		const evaluator = new Function("scope", `${code}; return this;`) as (
			scope: Record<string, unknown>,
		) => Record<string, unknown>
		const ns: Record<string, unknown> = {}
		evaluator.call(ns, ns)
		_kernelNamespace = ns
	} catch {
		_kernelDiagnosticStage = "failed:KERNEL_EVAL_FAILED"
		return false
	}
	const root = _kernelNamespace as ElmRoot
	const main = root.Elm?.Main
	if (!main || typeof main.init !== "function") {
		_kernelDiagnosticStage = "failed:KERNEL_EXPORT_MISSING"
		return false
	}
	_kernelEvaluatedOnce = true
	_kernelDiagnosticStage = "evaluated"
	return true
}

function loadCompiledKernel(): CompiledElmKernel | null {
	if (cachedKernel) return cachedKernel
	const root = _kernelNamespace as ElmRoot | null
	const main = root?.Elm?.Main
	if (!main) return null
	let app: ElmKernelApp
	try {
		app = main.init({})
	} catch {
		_kernelDiagnosticStage = "failed:KERNEL_APP_INIT_FAILED"
		return null
	}
	if (!app.ports || !app.ports.inbound || !app.ports.outbound) {
		_kernelDiagnosticStage = "failed:KERNEL_PORTS_INVALID"
		return null
	}
	app.ports.outbound.subscribe(routeOutbound)
	_kernelDiagnosticStage = "ready"
	cachedKernel = { sendInbound: (value: unknown) => app.ports.inbound.send(value) }
	return cachedKernel
}

// ---------------------------------------------------------------------------
// Invocation + fail-closed projection
// ---------------------------------------------------------------------------

export interface InvokeLearnDecisionOptions {
	readonly requestId?: string
	readonly timeoutMs?: number
}

export const DEFAULT_LEARN_DECISION_ELM_TIMEOUT_MS = 5_000

export async function invokeLearnDecision(
	facts: LearnDecisionFactsInput,
	options: InvokeLearnDecisionOptions = {},
): Promise<LearnDecisionAudit> {
	ensureLearnDecisionKernelEvaluated(resolveLearnDecisionKernelPath())
	const kernel = loadCompiledKernel()
	if (!kernel) {
		return {
			kind: "kernel_offline",
			classification: "learn_decision_authority_elm_kernel_offline",
		}
	}
	const requestId = options.requestId ?? nextRequestId()
	const timeoutMs = options.timeoutMs ?? DEFAULT_LEARN_DECISION_ELM_TIMEOUT_MS
	const wireValue = JSON.stringify(buildLearnDecisionEnvelope(requestId, facts))
	return await new Promise<LearnDecisionAudit>((resolve) => {
		const timeoutHandle = setTimeout(() => {
			const stillPending = _pendingByRequestId.delete(requestId)
			if (stillPending) {
				resolve({
					kind: "response_timeout",
					requestId,
					timeoutMs,
					classification: "learn_decision_authority_elm_response_timeout",
				})
			}
		}, timeoutMs)
		_pendingByRequestId.set(requestId, { resolve, timeoutHandle })
		try {
			kernel.sendInbound(wireValue)
		} catch {
			settlePending(requestId, {
				kind: "kernel_offline",
				classification: "learn_decision_authority_elm_kernel_offline",
			})
		}
	})
}

/**
 * The FAIL-CLOSED projection of ANY audit into a closed Learn decision.
 *
 * Non-directive outcomes (decode error, offline kernel, timeout, response
 * mismatch) become a typed NON-INTERACTIVE refusal carrying provenance —
 * they can never become an approval request and never delegate to a card.
 */
export interface ProjectedLearnDecision {
	readonly decision: LearnDecisionValue
	readonly provenance: string
}

export function projectLearnDecisionAudit(audit: LearnDecisionAudit): ProjectedLearnDecision {
	if (audit.kind === "directive") {
		return { decision: audit.value, provenance: "elm_directive" }
	}
	switch (audit.kind) {
		case "decode_error":
			return {
				decision: {
					kind: "refuse",
					reason: "kernel_directive_invalid",
					shadow: { kind: "ask", source: "learn_kernel_unavailable", reason: "decode_error", refusalClasses: [] },
				},
				provenance: "elm_decode_error",
			}
		case "kernel_offline":
			return {
				decision: {
					kind: "refuse",
					reason: "kernel_unavailable",
					shadow: { kind: "ask", source: "learn_kernel_unavailable", reason: "kernel_offline", refusalClasses: [] },
				},
				provenance: "elm_kernel_offline",
			}
		case "response_timeout":
			return {
				decision: {
					kind: "refuse",
					reason: "kernel_unavailable",
					shadow: { kind: "ask", source: "learn_kernel_unavailable", reason: "response_timeout", refusalClasses: [] },
				},
				provenance: "elm_response_timeout",
			}
		case "response_mismatch":
			return {
				decision: {
					kind: "refuse",
					reason: "kernel_directive_invalid",
					shadow: { kind: "ask", source: "learn_kernel_unavailable", reason: "response_mismatch", refusalClasses: [] },
				},
				provenance: "elm_response_mismatch",
			}
	}
}

/**
 * Test-only reset of the private-namespace loader + pending map.
 */
export function resetLearnDecisionElmKernelForTests(): void {
	cachedKernel = null
	_kernelNamespace = null
	_kernelEvaluatedOnce = false
	_productionKernelPath = null
	_kernelDiagnosticStage = "not_attempted"
	disposeAllPending({
		kind: "kernel_offline",
		classification: "learn_decision_authority_elm_kernel_offline",
	})
}
