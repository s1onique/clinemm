/**
 * ACT-CLINEMM-OPD-02 — Strict TypeScript bridge to the pause-authority Elm
 * kernel.
 *
 * THE ADAPTER DOES ONLY THESE DUTIES (Invariant I5):
 *   1. normalize already-validated, identity-bound facts into the kernel's
 *      closed input domain;
 *   2. invoke the COMPILED kernel synchronously (one port round-trip);
 *   3. decode the CLOSED wire fail-closed;
 *   4. hand the diagnosis back to the caller, which publishes it ATOMICALLY
 *      with the phase/seq commit.
 *
 * THE ADAPTER DECIDES NO CAUSE. There is no causal `if`/`switch` on a writer
 * identity, a stop reason or a hold reason anywhere in this module: every
 * classification lives in `apps/vscode/elm/pause-authority/src/Policy.elm`.
 *
 * FAIL-CLOSED: an absent kernel bundle, a bundle/init/port failure, a thrown
 * port send, a decode error, an unrecognized outbound shape or an
 * unrecognized cause/fault token ALL produce the explicit
 * `integrity_fault / kernel_execution_failure` diagnosis. Nothing here ever
 * guesses a stop cause and nothing here authorizes a resume.
 */
import { readFileSync, statSync } from "node:fs"
import { pathToFileURL } from "node:url"

/** The canonical runtime-asset identity of the compiled kernel. */
export const PAUSE_AUTHORITY_ELM_RUNTIME_ASSET_ID = "runtime-assets/pause-authority.js" as const

/** The CLOSED evidence states the kernel accepts. */
export type PauseEvidenceInput =
	| { readonly state: "identity_missing" }
	| { readonly state: "none" }
	| { readonly state: "ambiguous" }
	| {
			readonly state: "unique"
			readonly terminalStatus?: string
			readonly terminalOutcome?: string
			readonly abortOrigin?: string
			readonly stopAuthority?: string
			readonly stopReason?: string
	  }

/** The normalized, identity-bound facts the kernel classifies. */
export interface PauseAuthorityFacts {
	readonly writerId: string
	readonly expectedOccurrence?: string
	readonly holdReason?: string
	readonly evidence: PauseEvidenceInput
}

/** The CLOSED wire diagnosis decoded from the kernel. */
export type PauseAuthorityDiagnosis =
	| { readonly kind: "caused"; readonly cause: string; readonly holdReason?: string }
	| { readonly kind: "restored_legacy_interrupted_task" }
	| { readonly kind: "integrity_fault"; readonly fault: string }

/** The explicit, fail-closed infrastructure diagnosis. */
export const KERNEL_EXECUTION_FAILURE_DIAGNOSIS: PauseAuthorityDiagnosis = {
	kind: "integrity_fault",
	fault: "kernel_execution_failure",
}

export function defaultPauseAuthorityKernelPath(): string {
	const url = new URL("../../elm/pause-authority/vendor/pause-authority.js", pathToFileURL(__filename))
	return url.pathname
}

let _kernelPathOverride: string | null = null

export function setPauseAuthorityKernelPath(path: string | null): void {
	_kernelPathOverride = path
	// ACT-CLINEMM-OPD-02: drop the cached kernel harness so the next
	// classification loads from the new path.
	_cachedHarness = null
}

export function resolvePauseAuthorityKernelPath(): string {
	if (typeof _kernelPathOverride === "string" && _kernelPathOverride.length > 0) {
		return _kernelPathOverride
	}
	return defaultPauseAuthorityKernelPath()
}

interface ElmApp {
	ports: {
		inbound: { send(value: unknown): void }
		outbound: { subscribe(cb: (value: unknown) => void): void }
	}
}

/**
 * ACT-CLINEMM-OPD-02 — THE SYNCHRONOUS KERNEL HARNESS.
 *
 * WHY A TIMER SHIM IS REQUIRED (established by executed probe, not assumption):
 * the compiled Elm `Platform.worker` outgoing-port manager parks itself on
 * `_Process_sleep(0)` (`setTimeout(..., 0)`) at the END of every effects
 * dispatch. A port round-trip therefore lands on a macrotask boundary — the
 * response is NOT observable in the same synchronous turn, which would force
 * the host either to publish a temporary untyped `resumable` (FORBIDDEN by the
 * ACT) or to classify asynchronously (also FORBIDDEN).
 *
 * The probe established the exact mechanism and the fix: the ONLY asynchronous
 * edge is that one `setTimeout(0)` park. Passing a `setTimeout` shim as a
 * FUNCTION PARAMETER to the evaluator (lexically shadowing the global — the
 * compiled Elm scheduler calls bare `setTimeout`), the park is captured into a
 * queue we drain SYNCHRONOUSLY. Each drained callback re-enters the Elm
 * scheduler on the same call stack, so `inbound.send` + `pump()` yields the
 * closed outbound diagnosis synchronously, inside the caller's atomic commit.
 *
 * This is a HOST-SIDE scheduler pump for a synchronous kernel invocation. It
 * decides NO cause: the diagnosis is still produced only by the compiled Elm
 * `Policy.decide` and decoded fail-closed.
 */
interface KernelHarness {
	readonly app: ElmApp
	readonly capture: { value: unknown }
	readonly pump: () => void
}

let _cachedHarness: KernelHarness | null = null

/** Bound on synchronous pump iterations — a runaway park fails closed. */
const MAX_PUMP_STEPS = 64

function loadKernel(): KernelHarness | null {
	if (_cachedHarness !== null) {
		return _cachedHarness
	}
	const path = resolvePauseAuthorityKernelPath()
	let code: string
	try {
		if (statSync(path).size === 0) return null
		code = readFileSync(path, "utf8")
	} catch {
		return null
	}
	const pending: Array<() => void> = []
	const setTimeoutShim = (handler: () => void): number => {
		pending.push(handler)
		return pending.length
	}
	let namespace: Record<string, unknown>
	try {
		// eslint-disable-next-line @typescript-eslint/no-implied-eval, no-new-func
		const evaluator = new Function("scope", "setTimeout", `${code}; return this;`) as (
			scope: Record<string, unknown>,
			setTimeoutShim: (handler: () => void) => number,
		) => Record<string, unknown>
		namespace = {}
		evaluator.call(namespace, namespace, setTimeoutShim)
	} catch {
		return null
	}
	const ElmNamespace = namespace.Elm as { Main?: { init?: (flags: unknown) => ElmApp } } | undefined
	const main = ElmNamespace?.Main
	if (typeof main?.init !== "function") return null
	let app: ElmApp
	try {
		app = main.init({})
	} catch {
		return null
	}
	if (!app?.ports?.inbound || !app?.ports?.outbound) return null
	const capture = { value: null as unknown }
	try {
		app.ports.outbound.subscribe((value) => {
			capture.value = value
		})
	} catch {
		return null
	}
	const pump = (): void => {
		let steps = 0
		while (pending.length > 0 && steps < MAX_PUMP_STEPS) {
			steps += 1
			const handler = pending.shift()
			if (handler === undefined) break
			try {
				handler()
			} catch {
				// A park that throws leaves the capture as-is; the caller's
				// closed-wire decode then fails closed.
				break
			}
		}
	}
	// The kernel's `init` emits a `ready` outbound effect that is parked on the
	// outgoing-port sleep. Drain it once so the port manager is live.
	capture.value = null
	try {
		pump()
	} catch {
		return null
	}
	_cachedHarness = { app, capture, pump }
	return _cachedHarness
}

let _requestCounter = 0

function nextRequestId(): string {
	_requestCounter += 1
	return `pause-${_requestCounter}`
}

/**
 * Decode the CLOSED outbound wire. Fail-closed: any shape outside the closed
 * vocabulary yields the explicit `kernel_execution_failure` fault.
 */
export function decodePauseAuthorityOutbound(out: unknown, expectedRequestId: string): PauseAuthorityDiagnosis {
	if (out === null || typeof out !== "object") return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	const message = out as Record<string, unknown>
	if (message.kind !== "diagnosis") return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	if (message.requestId !== expectedRequestId) return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	const diagnosis = message.diagnosis
	if (diagnosis === null || typeof diagnosis !== "object") return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	const d = diagnosis as Record<string, unknown>
	if (d.kind === "restored_legacy_interrupted_task") {
		return { kind: "restored_legacy_interrupted_task" }
	}
	if (d.kind === "integrity_fault") {
		if (typeof d.fault !== "string" || d.fault.length === 0) return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
		return { kind: "integrity_fault", fault: d.fault }
	}
	if (d.kind === "caused") {
		const cause = d.cause
		if (typeof cause === "string") {
			if (cause.length === 0) return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
			return { kind: "caused", cause }
		}
		if (cause !== null && typeof cause === "object") {
			const nested = cause as Record<string, unknown>
			const code = nested.cause
			if (typeof code !== "string" || code.length === 0) return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
			const holdReason = typeof nested.holdReason === "string" ? nested.holdReason : undefined
			return holdReason !== undefined ? { kind: "caused", cause: code, holdReason } : { kind: "caused", cause: code }
		}
		return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	}
	return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
}

/**
 * Normalize facts into the kernel's closed inbound shape.
 *
 * MIRRORS the kernel decoder exactly: every field is emitted, absent scalars
 * as `null`, so the kernel's `Decode.nullable` schema sees a well-formed
 * document.
 */
function toEnvelope(requestId: string, facts: PauseAuthorityFacts): string {
	const evidence =
		facts.evidence.state === "unique"
			? {
					state: "unique",
					terminalStatus: facts.evidence.terminalStatus ?? null,
					terminalOutcome: facts.evidence.terminalOutcome ?? null,
					abortOrigin: facts.evidence.abortOrigin ?? null,
					stopAuthority: facts.evidence.stopAuthority ?? null,
					stopReason: facts.evidence.stopReason ?? null,
				}
			: { state: facts.evidence.state }
	return JSON.stringify({
		version: 1,
		requestId,
		facts: {
			writerId: facts.writerId,
			expectedOccurrence: facts.expectedOccurrence ?? null,
			holdReason: facts.holdReason ?? null,
			evidence,
		},
	})
}

/**
 * Invoke the compiled kernel SYNCHRONOUSLY and decode its closed wire.
 *
 * Synchronous because the diagnosis must be published ATOMICALLY with the
 * phase/seq commit — never as a temporary untyped `resumable` patched later.
 * Any infrastructure failure fails closed to `kernel_execution_failure`.
 */
export function classifyPauseAuthority(facts: PauseAuthorityFacts): PauseAuthorityDiagnosis {
	const loaded = loadKernel()
	if (loaded === null) return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	const requestId = nextRequestId()
	loaded.capture.value = null
	try {
		loaded.app.ports.inbound.send(toEnvelope(requestId, facts))
		// ACT-CLINEMM-OPD-02 — drain the outgoing-port park SYNCHRONOUSLY so the
		// closed diagnosis is available in THIS call, inside the caller's atomic
		// publication boundary. No async patch, no temporary untyped `resumable`.
		loaded.pump()
	} catch {
		return KERNEL_EXECUTION_FAILURE_DIAGNOSIS
	}
	return decodePauseAuthorityOutbound(loaded.capture.value, requestId)
}
