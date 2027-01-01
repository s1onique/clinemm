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

/* ------------------------------------------------------------------------- *
 * ACT-CLINEMM-OPD-03-C4 — the CLOSED lifecycle decision (I01/I05/I10 C4
 * refinement).
 *
 * The compiled kernel owns BOTH the lifecycle state AND the explicit permitted
 * effect. TypeScript validates correlation/shape and executes exactly the
 * permitted effect; it never chooses a competing disposition, and a kernel or
 * transport failure can only FAIL CLOSED (never admit pause, resume, success
 * or a terminal claim).
 * ------------------------------------------------------------------------- */

/**
 * The closed terminal outcome. NOTE: there is NO success constructor — success
 * is owned by the incumbent completion authority, never by this decision.
 */
export type LifecycleTerminalOutcome = { kind: "blocked"; detail: string } | { kind: "internal_execution_error"; detail: string }

/** The closed lifecycle state. */
export type LifecycleState =
	| { kind: "recovering" }
	| { kind: "finalizing" }
	| { kind: "actionable_pause"; cause: string }
	| { kind: "terminal"; outcome: LifecycleTerminalOutcome }

/** The explicit permitted effect of one decision. */
export type LifecycleEffect =
	| { kind: "fail_closed" }
	| { kind: "no_op" }
	| { kind: "admit_reconciliation" }
	| { kind: "hold_finalization" }
	| { kind: "admit_actionable_pause"; cause: string }
	| { kind: "publish_terminal"; outcome: LifecycleTerminalOutcome }

/** Independently produced host facts the lifecycle decision needs. */
export interface LifecycleHostFacts {
	/** An owned, retained terminal result is consumable by an authorized continuation NOW. */
	heldOwnerResultConsumable: boolean
	/** The accepted owner is independently known to be still executing. */
	ownerStillActive: boolean
	/**
	 * The DURABLE bounded reconciliation authority for this accepted occurrence
	 * is still available (recorded before effect, monotone across restart,
	 * eviction and storage failure — see the durable recovery budget).
	 */
	reconciliationAvailable: boolean
}

export interface LifecycleDecision {
	diagnosis: PauseAuthorityDiagnosis
	lifecycle: LifecycleState
	effect: LifecycleEffect
	/** The kernel did NOT produce a closed decision; only fail-closed confinement is permitted. */
	failClosed: boolean
}

export const FAIL_CLOSED_LIFECYCLE_DECISION: LifecycleDecision = {
	diagnosis: KERNEL_EXECUTION_FAILURE_DIAGNOSIS,
	lifecycle: { kind: "recovering" },
	effect: { kind: "fail_closed" },
	failClosed: true,
}

function decodeTerminalOutcome(value: unknown): LifecycleTerminalOutcome | null {
	if (value === null || typeof value !== "object") return null
	const o = value as Record<string, unknown>
	if (typeof o.detail !== "string" || o.detail.length === 0) return null
	if (o.kind === "blocked") return { kind: "blocked", detail: o.detail }
	if (o.kind === "internal_execution_error") return { kind: "internal_execution_error", detail: o.detail }
	return null
}

/**
 * Decode the CLOSED lifecycle outbound wire. Fail-closed: any shape outside the
 * closed vocabulary, any mismatched correlation, or any lifecycle/effect
 * disagreement yields `FAIL_CLOSED_LIFECYCLE_DECISION`.
 */
export function decodeLifecycleOutbound(out: unknown, expectedRequestId: string): LifecycleDecision {
	if (out === null || typeof out !== "object") return FAIL_CLOSED_LIFECYCLE_DECISION
	const message = out as Record<string, unknown>
	if (message.kind !== "lifecycle") return FAIL_CLOSED_LIFECYCLE_DECISION
	if (message.requestId !== expectedRequestId) return FAIL_CLOSED_LIFECYCLE_DECISION

	const diagnosis = decodePauseAuthorityOutbound(
		{ kind: "diagnosis", requestId: expectedRequestId, diagnosis: message.diagnosis },
		expectedRequestId,
	)

	const rawLifecycle = message.lifecycle
	if (rawLifecycle === null || typeof rawLifecycle !== "object") return FAIL_CLOSED_LIFECYCLE_DECISION
	const l = rawLifecycle as Record<string, unknown>
	let lifecycle: LifecycleState | null = null
	if (l.kind === "recovering") lifecycle = { kind: "recovering" }
	else if (l.kind === "finalizing") lifecycle = { kind: "finalizing" }
	else if (l.kind === "actionable_pause") {
		if (typeof l.cause !== "string" || l.cause.length === 0) return FAIL_CLOSED_LIFECYCLE_DECISION
		lifecycle = { kind: "actionable_pause", cause: l.cause }
	} else if (l.kind === "terminal") {
		const outcome = decodeTerminalOutcome(l.outcome)
		if (outcome === null) return FAIL_CLOSED_LIFECYCLE_DECISION
		lifecycle = { kind: "terminal", outcome }
	}
	if (lifecycle === null) return FAIL_CLOSED_LIFECYCLE_DECISION

	const rawEffect = message.effect
	if (rawEffect === null || typeof rawEffect !== "object") return FAIL_CLOSED_LIFECYCLE_DECISION
	const e = rawEffect as Record<string, unknown>
	let effect: LifecycleEffect | null = null
	if (e.kind === "fail_closed") effect = { kind: "fail_closed" }
	else if (e.kind === "no_op") effect = { kind: "no_op" }
	else if (e.kind === "admit_reconciliation") effect = { kind: "admit_reconciliation" }
	else if (e.kind === "hold_finalization") effect = { kind: "hold_finalization" }
	else if (e.kind === "admit_actionable_pause") {
		if (typeof e.cause !== "string" || e.cause.length === 0) return FAIL_CLOSED_LIFECYCLE_DECISION
		effect = { kind: "admit_actionable_pause", cause: e.cause }
	} else if (e.kind === "publish_terminal") {
		const outcome = decodeTerminalOutcome(e.outcome)
		if (outcome === null) return FAIL_CLOSED_LIFECYCLE_DECISION
		effect = { kind: "publish_terminal", outcome }
	}
	if (effect === null) return FAIL_CLOSED_LIFECYCLE_DECISION

	if (!coherentPair(lifecycle, effect)) return FAIL_CLOSED_LIFECYCLE_DECISION

	return { diagnosis, lifecycle, effect, failClosed: effect.kind === "fail_closed" }
}

function coherentPair(lifecycle: LifecycleState, effect: LifecycleEffect): boolean {
	switch (effect.kind) {
		case "fail_closed":
			return lifecycle.kind === "recovering"
		case "admit_reconciliation":
			return lifecycle.kind === "recovering"
		case "no_op":
			return lifecycle.kind === "recovering"
		case "hold_finalization":
			return lifecycle.kind === "finalizing"
		case "admit_actionable_pause":
			return lifecycle.kind === "actionable_pause"
		case "publish_terminal":
			return lifecycle.kind === "terminal"
	}
}

function toLifecycleEnvelope(requestId: string, facts: PauseAuthorityFacts, hostFacts: LifecycleHostFacts): string {
	const base = JSON.parse(toEnvelope(requestId, facts)) as Record<string, unknown>
	return JSON.stringify({
		kind: "lifecycle",
		...base,
		lifecycle: {
			heldOwnerResultConsumable: hostFacts.heldOwnerResultConsumable,
			ownerStillActive: hostFacts.ownerStillActive,
			reconciliationAvailable: hostFacts.reconciliationAvailable,
		},
	})
}

/**
 * Invoke the compiled kernel SYNCHRONOUSLY and decode the CLOSED lifecycle
 * decision. Any infrastructure failure fails closed to
 * `FAIL_CLOSED_LIFECYCLE_DECISION` — never a pause, resume, success or terminal
 * grant.
 */
export function decideOpd03Lifecycle(facts: PauseAuthorityFacts, hostFacts: LifecycleHostFacts): LifecycleDecision {
	const loaded = loadKernel()
	if (loaded === null) return FAIL_CLOSED_LIFECYCLE_DECISION
	const requestId = nextRequestId()
	loaded.capture.value = null
	try {
		loaded.app.ports.inbound.send(toLifecycleEnvelope(requestId, facts, hostFacts))
		loaded.pump()
	} catch {
		return FAIL_CLOSED_LIFECYCLE_DECISION
	}
	return decodeLifecycleOutbound(loaded.capture.value, requestId)
}
