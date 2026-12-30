/**
 * ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
 *
 * TypeScript BRIDGE for the prompt-work-scope-admission Elm kernel.
 *
 * This module is a thin transport ONLY. Every work-scope fact, every
 * grammar rule and every verdict decision lives in the Elm kernel
 * (`apps/vscode/elm/prompt-work-scope-admission`). TypeScript supplies:
 *
 *   - the exact prompt characters,
 *   - the typed lifecycle context and host-owned occurrence identity,
 *   - structural bounds,
 *   - the strict decode of the closed wire response.
 *
 * It contains NO alternate policy and NO fallback classifier. A missing
 * artifact, a decode error, a duplicate/malformed response, a wrong
 * occurrence or a timeout is a STRUCTURED FAILURE — it never silently
 * becomes an admission.
 *
 * The only structural predicate here is `hasStructuredActEnvelope`, which
 * answers "does the trusted ACT envelope exist at all?" — used solely to
 * decide whether an unavailable kernel must fail CLOSED (structured
 * request) or leave the ordinary incumbent path untouched (ordinary
 * prose). It is not a scope decision.
 */

import { pathToFileURL } from "node:url"

// ---------------------------------------------------------------------------
// Closed public surface (mirrors Domain.elm 1:1)
// ---------------------------------------------------------------------------

export type PromptWorkScopeLifecycle = "fresh_local" | "restore" | "queued_followup" | "automatic_continuation" | "other"

export type PromptWorkScopeVerdict = "ADMIT_INCUMBENT" | "ADMIT_ATOMIC" | "REJECT_OVERSCOPED" | "REJECT_INVALID_ACT"

export interface PromptWorkScopeEffects {
	readonly providerTurn: boolean
	readonly twlInitialization: boolean
	readonly commandExecution: boolean
}

export interface PromptWorkScopeDecision {
	readonly kind: "decision"
	readonly occurrenceId: string
	readonly verdict: PromptWorkScopeVerdict
	readonly reasonCode: string
	readonly suggestionCode: string
	readonly structured: boolean
	readonly effects: PromptWorkScopeEffects
}

export type PromptWorkScopeFailureReason =
	| "kernel_offline"
	| "decode_error"
	| "malformed_response"
	| "duplicate_response"
	| "occurrence_mismatch"
	| "response_timeout"
	| "input_bound_exceeded"

export interface PromptWorkScopeStructuredFailure {
	readonly kind: "structured_failure"
	readonly occurrenceId: string
	readonly reason: PromptWorkScopeFailureReason
	/** Whether the request carried the trusted ACT envelope. */
	readonly structuredRequest: boolean
}

export type PromptWorkScopeAdmissionOutcome = PromptWorkScopeDecision | PromptWorkScopeStructuredFailure

export const PROMPT_WORK_SCOPE_ADMISSION_RUNTIME_ASSET_ID = "runtime-assets/prompt-work-scope-admission.js" as const

export const DEFAULT_PROMPT_WORK_SCOPE_ADMISSION_TIMEOUT_MS = 5_000

/** Hard structural byte bound enforced before dispatch. */
export const MAX_PROMPT_WORK_SCOPE_ADMISSION_PROMPT_BYTES = 1_048_576

// ---------------------------------------------------------------------------
// Structural envelope presence (fail-closed routing only, never a verdict)
// ---------------------------------------------------------------------------

export function hasStructuredActEnvelope(prompt: string): boolean {
	const lines = prompt.split("\n")
	for (const line of lines) {
		const trimmed = line.trim()
		if (trimmed.length === 0) continue
		return trimmed.startsWith("# ACT-")
	}
	return false
}

// ---------------------------------------------------------------------------
// Kernel loading (lazy, private namespace, fail-closed)
// ---------------------------------------------------------------------------

interface ElmPorts {
	readonly inbound: { send(value: unknown): void }
	readonly outbound: { subscribe(callback: (value: unknown) => void): void }
}

interface CompiledKernelApp {
	readonly ports: ElmPorts
}

let _kernelNamespace: Record<string, unknown> | null = null
let _kernelEvaluatedOnce = false
let _kernelApp: CompiledKernelApp | null = null
let _productionKernelPath: string | null = null

export function defaultElmKernelPath(): string {
	const url = new URL("../../elm/prompt-work-scope-admission/vendor/prompt-work-scope-admission.js", pathToFileURL(__filename))
	return url.pathname
}

export function setPromptWorkScopeAdmissionKernelPath(path: string | null): void {
	_productionKernelPath = path
	_kernelEvaluatedOnce = false
	_kernelNamespace = null
	_kernelApp = null
}

export function resolveProductionKernelPath(): string {
	if (typeof _productionKernelPath === "string" && _productionKernelPath.length > 0) {
		return _productionKernelPath
	}
	return defaultElmKernelPath()
}

interface PendingEntry {
	readonly occurrenceId: string
	readonly resolve: (outcome: PromptWorkScopeAdmissionOutcome) => void
	readonly timer: ReturnType<typeof setTimeout> | null
	settled: boolean
}

const _pendingByOccurrence = new Map<string, PendingEntry>()

let _kernelOfflineCount = 0
let _decodeErrorCount = 0
let _duplicateResponseCount = 0
let _occurrenceMismatchCount = 0
let _timeoutCount = 0
let _malformedResponseCount = 0

function settleEntry(entry: PendingEntry, outcome: PromptWorkScopeAdmissionOutcome): void {
	if (entry.settled) {
		_duplicateResponseCount++
		return
	}
	entry.settled = true
	if (entry.timer !== null) clearTimeout(entry.timer)
	_pendingByOccurrence.delete(entry.occurrenceId)
	entry.resolve(outcome)
}

function disposeAllPending(reason: PromptWorkScopeFailureReason): void {
	for (const [, entry] of _pendingByOccurrence) {
		if (entry.settled) continue
		entry.settled = true
		if (entry.timer !== null) clearTimeout(entry.timer)
		entry.resolve({
			kind: "structured_failure",
			occurrenceId: entry.occurrenceId,
			reason,
			structuredRequest: false,
		})
	}
	_pendingByOccurrence.clear()
}

function failure(
	occurrenceId: string,
	reason: PromptWorkScopeFailureReason,
	structuredRequest: boolean,
): PromptWorkScopeStructuredFailure {
	return { kind: "structured_failure", occurrenceId, reason, structuredRequest }
}

// ---------------------------------------------------------------------------
// Strict outbound decode (failure always carries structuredRequest=false; the
// caller overlays the request's own structural envelope fact)
// ---------------------------------------------------------------------------

function decodeVerdictTag(raw: unknown): PromptWorkScopeVerdict | null {
	switch (raw) {
		case "ADMIT_INCUMBENT":
		case "ADMIT_ATOMIC":
		case "REJECT_OVERSCOPED":
		case "REJECT_INVALID_ACT":
			return raw
		default:
			return null
	}
}

function decodeEffects(raw: unknown): PromptWorkScopeEffects | null {
	if (raw === null || typeof raw !== "object") return null
	const effects = raw as Record<string, unknown>
	if (
		typeof effects.providerTurn !== "boolean" ||
		typeof effects.twlInitialization !== "boolean" ||
		typeof effects.commandExecution !== "boolean"
	) {
		return null
	}
	return {
		providerTurn: effects.providerTurn,
		twlInitialization: effects.twlInitialization,
		commandExecution: effects.commandExecution,
	}
}

function decodeOutbound(raw: unknown, expectedOccurrenceId: string): PromptWorkScopeAdmissionOutcome {
	if (raw === null || typeof raw !== "object") {
		_malformedResponseCount++
		return failure(expectedOccurrenceId, "malformed_response", false)
	}
	const msg = raw as Record<string, unknown>
	const kind = msg.kind
	if (kind === "decode_error") {
		_decodeErrorCount++
		const echoed = typeof msg.occurrenceId === "string" ? msg.occurrenceId : null
		if (echoed !== null && echoed !== expectedOccurrenceId) {
			_occurrenceMismatchCount++
			return failure(expectedOccurrenceId, "occurrence_mismatch", false)
		}
		return failure(expectedOccurrenceId, "decode_error", false)
	}
	if (kind !== "decision") {
		_malformedResponseCount++
		return failure(expectedOccurrenceId, "malformed_response", false)
	}
	const echoed = msg.occurrenceId
	if (typeof echoed !== "string") {
		_malformedResponseCount++
		return failure(expectedOccurrenceId, "malformed_response", false)
	}
	if (echoed !== expectedOccurrenceId) {
		_occurrenceMismatchCount++
		return failure(expectedOccurrenceId, "occurrence_mismatch", false)
	}
	const verdict = decodeVerdictTag(msg.verdict)
	if (verdict === null) {
		_malformedResponseCount++
		return failure(expectedOccurrenceId, "malformed_response", false)
	}
	if (typeof msg.reasonCode !== "string" || typeof msg.suggestionCode !== "string" || typeof msg.structured !== "boolean") {
		_malformedResponseCount++
		return failure(expectedOccurrenceId, "malformed_response", false)
	}
	const effects = decodeEffects(msg.effects)
	if (effects === null) {
		_malformedResponseCount++
		return failure(expectedOccurrenceId, "malformed_response", false)
	}
	return {
		kind: "decision",
		occurrenceId: expectedOccurrenceId,
		verdict,
		reasonCode: msg.reasonCode,
		suggestionCode: msg.suggestionCode,
		structured: msg.structured,
		effects,
	}
}

function routeOutbound(raw: unknown): void {
	if (raw === null || typeof raw !== "object") return
	const msg = raw as Record<string, unknown>
	if (msg.kind === "ready") return
	const echoed = typeof msg.occurrenceId === "string" ? msg.occurrenceId : ""
	const entry = echoed.length > 0 ? _pendingByOccurrence.get(echoed) : undefined
	if (!entry) {
		_occurrenceMismatchCount++
		return
	}
	settleEntry(entry, decodeOutbound(raw, entry.occurrenceId))
}

// ---------------------------------------------------------------------------
// Kernel loading (lazy, private namespace, fail-closed)
// ---------------------------------------------------------------------------

interface ElmPorts {
	readonly inbound: { send(value: unknown): void }
	readonly outbound: { subscribe(callback: (value: unknown) => void): void }
}

interface CompiledKernelApp {
	readonly ports: ElmPorts
}

function loadCompiledKernel(): CompiledKernelApp | null {
	if (_kernelApp) return _kernelApp
	const root = _kernelNamespace as { Elm?: { Main?: { init?: (flags: unknown) => CompiledKernelApp } } } | null
	const main = root?.Elm?.Main
	if (!main || typeof main.init !== "function") {
		_kernelOfflineCount++
		return null
	}
	let app: CompiledKernelApp
	try {
		app = main.init({})
	} catch {
		_kernelOfflineCount++
		return null
	}
	if (!app.ports || !app.ports.inbound || !app.ports.outbound) {
		_kernelOfflineCount++
		return null
	}
	app.ports.outbound.subscribe(routeOutbound)
	_kernelApp = app
	return app
}

export function ensurePromptWorkScopeAdmissionKernelEvaluated(kernelPath: string): boolean {
	if (_kernelEvaluatedOnce && _kernelNamespace) return loadCompiledKernel() !== null
	_kernelEvaluatedOnce = false
	_kernelNamespace = null
	_kernelApp = null
	if (typeof kernelPath !== "string" || kernelPath.length === 0) {
		_kernelOfflineCount++
		return false
	}
	try {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const fs = require("node:fs") as typeof import("node:fs")
		if (!fs.existsSync(kernelPath)) {
			_kernelOfflineCount++
			return false
		}
		const code = fs.readFileSync(kernelPath, "utf8") as string
		// Private namespace: NEVER mutates globalThis.Elm.
		// eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
		const evaluator = new Function("scope", `${code}; return this;`) as (
			scope: Record<string, unknown>,
		) => Record<string, unknown>
		const ns: Record<string, unknown> = {}
		evaluator.call(ns, ns)
		_kernelNamespace = ns
	} catch {
		_kernelOfflineCount++
		return false
	}
	const app = loadCompiledKernel()
	if (!app) return false
	_kernelEvaluatedOnce = true
	return true
}

// ---------------------------------------------------------------------------
// Invocation (one bounded local call per occurrence)
// ---------------------------------------------------------------------------

export interface PromptWorkScopeAdmissionRequest {
	readonly occurrenceId: string
	readonly lifecycle: PromptWorkScopeLifecycle
	readonly prompt: string
	readonly structuredRequest: boolean
}

export interface InvokePromptWorkScopeAdmissionOptions {
	readonly timeoutMs?: number
}

let _occurrenceCounter = 0

/** Host-owned occurrence identity for one fresh admission call. */
export function nextPromptWorkScopeOccurrenceId(prefix = "pag"): string {
	_occurrenceCounter++
	return `${prefix}:${Date.now().toString(36)}:${_occurrenceCounter}`
}

export async function invokePromptWorkScopeAdmission(
	request: PromptWorkScopeAdmissionRequest,
	options: InvokePromptWorkScopeAdmissionOptions = {},
): Promise<PromptWorkScopeAdmissionOutcome> {
	const structuredRequest = request.structuredRequest
	const promptBytes = Buffer.byteLength(request.prompt, "utf8")
	if (promptBytes > MAX_PROMPT_WORK_SCOPE_ADMISSION_PROMPT_BYTES) {
		return failure(request.occurrenceId, "input_bound_exceeded", structuredRequest)
	}
	ensurePromptWorkScopeAdmissionKernelEvaluated(resolveProductionKernelPath())
	const app = loadCompiledKernel()
	if (!app) {
		return failure(request.occurrenceId, "kernel_offline", structuredRequest)
	}
	const timeoutMs = options.timeoutMs ?? DEFAULT_PROMPT_WORK_SCOPE_ADMISSION_TIMEOUT_MS
	const wire = JSON.stringify({
		version: 1,
		occurrenceId: request.occurrenceId,
		lifecycle: request.lifecycle,
		prompt: request.prompt,
	})
	const outcome = await new Promise<PromptWorkScopeAdmissionOutcome>((resolve) => {
		const timer = setTimeout(() => {
			_timeoutCount++
			const entry = _pendingByOccurrence.get(request.occurrenceId)
			if (entry) settleEntry(entry, failure(request.occurrenceId, "response_timeout", structuredRequest))
		}, timeoutMs)
		_pendingByOccurrence.set(request.occurrenceId, {
			occurrenceId: request.occurrenceId,
			resolve,
			timer,
			settled: false,
		})
		try {
			app.ports.inbound.send(wire)
		} catch {
			_kernelOfflineCount++
			settleEntry(
				_pendingByOccurrence.get(request.occurrenceId) as PendingEntry,
				failure(request.occurrenceId, "kernel_offline", structuredRequest),
			)
		}
	})
	if (outcome.kind === "structured_failure") {
		return { ...outcome, structuredRequest }
	}
	return outcome
}

export interface PromptWorkScopeAdmissionCounters {
	readonly kernelOffline: number
	readonly decodeError: number
	readonly malformedResponse: number
	readonly duplicateResponse: number
	readonly occurrenceMismatch: number
	readonly timeout: number
	readonly pendingCount: number
}

export function getPromptWorkScopeAdmissionCounters(): PromptWorkScopeAdmissionCounters {
	return {
		kernelOffline: _kernelOfflineCount,
		decodeError: _decodeErrorCount,
		malformedResponse: _malformedResponseCount,
		duplicateResponse: _duplicateResponseCount,
		occurrenceMismatch: _occurrenceMismatchCount,
		timeout: _timeoutCount,
		pendingCount: _pendingByOccurrence.size,
	}
}

export function resetPromptWorkScopeAdmissionForTests(): void {
	disposeAllPending("kernel_offline")
	_kernelOfflineCount = 0
	_decodeErrorCount = 0
	_malformedResponseCount = 0
	_duplicateResponseCount = 0
	_occurrenceMismatchCount = 0
	_timeoutCount = 0
	_kernelEvaluatedOnce = false
	_kernelNamespace = null
	_kernelApp = null
	_occurrenceCounter = 0
}
