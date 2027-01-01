/**
 * ACT-CLINEMM-ABORT-ORIGIN-RECOVERY-01 — the host-side abort-ORIGIN
 * classifier.
 *
 * WHY THIS MODULE EXISTS
 * ----------------------
 * The SDK already RETAINS the abort origin (the `run_abort_requested`
 * record's `abortOrigin`, kept by the bounded abort-cause retention as
 * `attribution.abortOrigin`) and already ships a PURE, closed-vocabulary
 * classifier for it (`classifyRetainedAbortOriginForSession`).
 *
 * This module is the thin HOST adapter that makes that classification
 * reachable from the turn-ownership boundary, without pulling the whole
 * model-behavior-trace runtime (and its recorder side effects) into the
 * boundary's import graph.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - It records nothing and adds no recorder, wire field or state machine.
 *   - It does NOT infer the origin from the terminal status: a run that
 *     ended `aborted` is NOT thereby an operator cancellation.
 *   - It does NOT authorize anything. Whether a successor may be dispatched
 *     for a given origin is a SEPARATE gate and remains unauthorized.
 *
 * An absent origin stays absent: the classification is `unknown`.
 */
import { classifyRetainedAbortOriginForSession, getSdkAbortCauseSnapshots, type TurnAbortOriginClass } from "@cline/core"
import type {
	AppliedTerminalOutcomeEvidence,
	PauseCauseCode,
	PauseCauseResolution,
	PauseDiagnosis,
	PauseIntegrityFaultCode,
	PauseReasonDetail,
} from "@shared/pause-reason"
import { APPLIED_STOP_TERMINAL_OUTCOME, RUNTIME_INTERRUPTION_WRITER } from "@shared/pause-reason"
import {
	classifyPauseAuthority,
	decideOpd03Lifecycle,
	type LifecycleDecision,
	type LifecycleHostFacts,
	type PauseAuthorityDiagnosis,
	type PauseAuthorityFacts,
} from "./pause-authority-elm"

/**
 * Classify the abort ORIGIN retained for ONE session.
 *
 * The MOST RECENT retained snapshot for that session describes the run that
 * ended last; an older snapshot must never be presented as the current one.
 */
export function getRetainedAbortOriginClass(sessionId: string): TurnAbortOriginClass {
	try {
		return classifyRetainedAbortOriginForSession(sessionId, getSdkAbortCauseSnapshots())
	} catch {
		// Failure isolation: a diagnostic read must never affect the runtime.
		return "unknown"
	}
}

/**
 * ACT-CLINEMM-OPD-01 — the APPLIED stop evidence retained for ONE session.
 *
 * WHAT THIS READS
 * ---------------
 * The MOST RECENT retained abnormal-terminal snapshot for that session. A
 * snapshot is ONLY created when the run reached an ABNORMAL TERMINAL status
 * (`aborted` | `failed`) — the `run_terminated` boundary — so its existence
 * IS the application of the stop. A stop REQUEST that was never applied
 * produces no snapshot and therefore no evidence here.
 *
 * WHAT IT EXTRACTS
 * ----------------
 * The declared stop facts of that terminal run: the `abortOrigin`, the
 * `stopAuthority` and the `stopReason` the runtime recorded at the seam that
 * applied the stop, plus the BOUNDED stagnation accounting scalars (final
 * unproductive streak, threshold, episode- and run-scoped recovery charges
 * and limits). Everything is a closed-vocabulary token or a scalar count.
 *
 * WHAT IT NEVER DOES
 * ------------------
 *   - It never infers a cause from the terminal status.
 *   - It never reads a foreign session's snapshot: the join is by the
 *     snapshot's OWN `identity.sessionId`.
 *   - It never fabricates a missing field: an absent token stays absent.
 *
 * Returns `undefined` when no snapshot for that session exists.
 */
type RetainedSnapshot = ReturnType<typeof getSdkAbortCauseSnapshots>[number]

/**
 * ACT-CLINEMM-OPD-01-C1 — the LATEST retained abnormal-terminal snapshot for
 * ONE session.
 *
 * A pure READ. It selects by the snapshot's OWN `identity.sessionId`, so a
 * foreign session's snapshot is never consulted, and it never fabricates.
 */
function uniqueSnapshotForOccurrence(
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
): RetainedSnapshot | undefined {
	// ACT-CLINEMM-OPD-01-C2 — NO LATEST-FOR-SESSION LOOKUP.
	//
	// A session is not an execution occurrence. The expected interruption
	// occurrence is supplied INDEPENDENTLY by the accepted transition, and the
	// retained evidence is admitted ONLY when exactly ONE snapshot carries
	// that session AND that occurrence as its OWN identity. Zero matches and
	// ambiguous matches both fail closed.
	if (sessionId === undefined || expectedOccurrence === undefined || expectedOccurrence.length === 0) {
		return undefined
	}
	let match: RetainedSnapshot | undefined
	for (const snapshot of getSdkAbortCauseSnapshots()) {
		if (snapshot.identity.sessionId !== sessionId) {
			continue
		}
		if (snapshot.identity.runId !== expectedOccurrence) {
			continue
		}
		if (match !== undefined) {
			// Two retained candidates claim the SAME occurrence: the
			// application is ambiguous and therefore establishes nothing.
			return undefined
		}
		match = snapshot
	}
	return match
}

/**
 * ACT-CLINEMM-OPD-01-C2 — read the APPLIED TERMINAL OUTCOME of ONE retained
 * interruption.
 *
 * THE AUTHORITY IS THE TERMINAL APPLICATION, NOT THE REQUEST.
 *
 * The `run_terminated` record is the boundary at which the runtime COMMITS the
 * disposition. It carries the application fact itself
 * (`stagnationTerminalOutcome`: `requested` | `applied` | `not_applied`) and
 * the stop reason the terminal boundary recorded. A `run_abort_requested`
 * record is a REQUEST: it establishes nothing about application, so it is
 * NEVER the source of the cause.
 *
 * A generic abnormal termination (`status: "failed"`) is NOT the application
 * of a stop.
 *
 * The bounded accounting scalars are read from the SINGLE most-recent request
 * record ONLY when the terminal record itself establishes the application and
 * carries the runtime's evaluation join identity — the runtime's own unique
 * request-to-application relation.
 */
function readAppliedTerminalOutcome(snapshot: RetainedSnapshot): AppliedTerminalOutcomeEvidence | undefined {
	let terminal: Record<string, unknown> | undefined
	for (let index = snapshot.events.length - 1; index >= 0; index--) {
		const event = snapshot.events[index]
		if (event?.event === "run_terminated") {
			terminal = event.payload as Record<string, unknown>
			break
		}
	}
	if (terminal === undefined) {
		return undefined
	}
	const terminalStatus = typeof terminal.status === "string" ? terminal.status : undefined
	const stagnationTerminalOutcome =
		typeof terminal.stagnationTerminalOutcome === "string" ? terminal.stagnationTerminalOutcome : undefined
	const stopReason = typeof terminal.stopReason === "string" ? terminal.stopReason : undefined
	const joinedEvaluation = terminal.stagnationTerminalEvaluationSeq
	const detail = buildAppliedStopDetail(
		stopReason,
		stagnationTerminalOutcome === APPLIED_STOP_TERMINAL_OUTCOME && typeof joinedEvaluation === "number"
			? linkedRequestPayload(snapshot, joinedEvaluation)
			: undefined,
	)
	const runId = snapshot.identity.runId
	const occurrence = typeof runId === "string" && runId.length > 0 ? runId : undefined
	return {
		...(terminalStatus !== undefined ? { terminalStatus } : {}),
		...(stagnationTerminalOutcome !== undefined ? { stagnationTerminalOutcome } : {}),
		...(stopReason !== undefined ? { stopReason } : {}),
		...(detail !== undefined ? { detail } : {}),
		...(occurrence !== undefined ? { occurrence } : {}),
	}
}

/**
 * ACT-CLINEMM-OPD-01-C3 — the payload of the ONE request record LINKED to the
 * applied terminal evaluation.
 *
 * The runtime's request boundary records the evaluation identity it acted on
 * (`stagnationTerminalEvaluationSeq`), and the terminal boundary records the
 * evaluation identity it APPLIED. A request belongs to the application only
 * when those identities are the SAME. The mere presence of a numeric
 * evaluation key on the terminal record is NOT a match, and "the most recent
 * request" is NOT a match: a request for a different evaluation must never
 * donate its bounded accounting to this application.
 *
 * Zero matches and ambiguous matches (two requests claiming the same
 * evaluation) both fail closed.
 */
function linkedRequestPayload(snapshot: RetainedSnapshot, appliedEvaluationSeq: number): Record<string, unknown> | undefined {
	const snapshotRunId = snapshot.identity.runId
	let linked: Record<string, unknown> | undefined
	for (const event of snapshot.events) {
		if (event?.event !== "run_abort_requested") {
			continue
		}
		// The request must belong to the SAME execution occurrence as the
		// snapshot's terminal application. A record from another run that
		// happens to share a scope key (e.g. a session-wide model request id)
		// is not a link.
		if (snapshotRunId !== undefined && (event as { runId?: string }).runId !== snapshotRunId) {
			continue
		}
		const payload = event.payload as Record<string, unknown>
		if (payload.stagnationTerminalEvaluationSeq !== appliedEvaluationSeq) {
			continue
		}
		if (linked !== undefined) {
			// Two requests claim the SAME applied evaluation: the linkage is
			// ambiguous and therefore donates nothing.
			return undefined
		}
		linked = payload
	}
	return linked
}

export function getRetainedAppliedStopEvidence(
	sessionId: string,
	expectedOccurrence?: string,
): AppliedTerminalOutcomeEvidence | undefined {
	try {
		const snapshot = uniqueSnapshotForOccurrence(sessionId, expectedOccurrence)
		if (snapshot === undefined) {
			return undefined
		}
		return readAppliedTerminalOutcome(snapshot)
	} catch {
		// Failure isolation: a diagnostic read must never affect the runtime.
		return undefined
	}
}

/**
 * Read one bounded non-negative integer from the applied stop payload.
 *
 * A missing, non-numeric, negative or non-finite value is ABSENT — it is
 * never coerced, rounded or defaulted.
 */
function readBoundedCount(payload: Record<string, unknown> | undefined, key: string): number | undefined {
	const value = payload?.[key]
	// ACT-CLINEMM-OPD-01-C1 (W2.C): a non-INTEGRAL, negative or non-finite count
	// is invalid and is REJECTED (absent) — never rounded, coerced or defaulted.
	// `Number.isInteger` is false for NaN/Infinity, and `>= 0` rejects negatives.
	return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined
}

/**
 * THE BOUNDED, AUTHORITATIVE STAGNATION ACCOUNTING DETAIL of an applied
 * stop.
 *
 * The episode allowance (`stagnationMaxRecoveryInstructions`) and the run
 * ceiling (`stagnationMaxTotalRecoveryInstructions`) are SEPARATE budgets
 * and are projected as SEPARATE fields. A field the runtime did not record
 * is omitted, never guessed.
 */
function buildAppliedStopDetail(
	stopReason: string | undefined,
	payload: Record<string, unknown> | undefined,
): PauseReasonDetail | undefined {
	const detail: PauseReasonDetail = {
		...(stopReason !== undefined ? { stopReasonCode: stopReason } : {}),
		...boundedDetailFields(payload),
	}
	return Object.keys(detail).length > 0 ? detail : undefined
}

/**
 * ACT-CLINEMM-OPD-03-C3 — WHICH EVIDENCE SOURCE THIS ROUTE MAY CONSULT.
 *
 * TWO DISTINCT CONTRACTS SHARE THIS RESOLVER, and they do NOT have the same
 * evidence authority:
 *
 *  - `operational_only` — the LIFECYCLE CLASSIFICATION route (the coordinator's
 *    accepted-applied-stop decision, I10). The runtime's committed operational
 *    applied-stop fact is the ONLY admissible evidence. When it is absent the
 *    answer is a fail-closed closed evidence state; a retained DIAGNOSTIC
 *    snapshot may never be reconstructed into applied-stop authority.
 *
 *  - `operational_or_retained` — the incumbent OPD-01 PAUSE-REASON PROJECTION
 *    route (`SdkController`'s `TurnStateTracker` cause resolver). Its qualified
 *    contract is the retained abnormal-terminal evidence, and it is a
 *    presentation projection — it never grants a lifecycle transition, a stop,
 *    a terminal outcome, success or resume authority. Conserved as-is.
 *
 * The default is the incumbent projection contract so that every existing
 * caller keeps its qualified behaviour; the lifecycle route opts IN to the
 * strict policy explicitly.
 */
export type PauseAuthorityEvidencePolicy = "operational_only" | "operational_or_retained"

/**
 * ACT-CLINEMM-OPD-01-C2 — resolve the pause cause for ONE accepted `resumable`
 * transition, from the authoritative terminal evidence and the INDEPENDENTLY
 * established expected interruption occurrence.
 *
 * The order is fixed and fail-closed:
 *   1. the committed WRITER IDENTITY (an accepted operator interruption is
 *      conclusive on its own);
 *   2. for a RUNTIME interruption, the APPLIED TERMINAL OUTCOME of the EXACT
 *      expected interruption occurrence, when that occurrence is uniquely
 *      bound in the retained evidence AND the terminal record establishes the
 *      application;
 *   3. otherwise `unavailable` — never a historical snapshot selected by
 *      session, by recency or by "not yet consumed".
 *
 * `expectedOccurrence` MUST come from the accepted interruption path itself
 * (the independently established execution occurrence of the transition being
 * committed). When the accepted transition supplies none, the cause is
 * `unavailable`: a session is not an execution occurrence, and chronology is
 * not identity.
 */
export function resolvePauseCauseForWriter(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence?: string,
	holdReason?: string,
	operationalAppliedStop?: import("@cline/shared").AgentAppliedStopRecord,
	evidencePolicy: PauseAuthorityEvidencePolicy = "operational_or_retained",
): PauseCauseResolution | undefined {
	// ACT-CLINEMM-OPD-02 — the compiled Elm pause authority is the SOLE
	// classification authority. This function does only the strict adapter
	// duties (acquire identity-bound facts, invoke the kernel, map the closed
	// diagnosis). Every causal decision lives in
	// apps/vscode/elm/pause-authority/src/Policy.elm.
	//
	// ACT-CLINEMM-OPD-03-C3 — the facts acquisition now takes the runtime's
	// OWN committed applied-stop operational fact when the accepted
	// transition supplies one. That fact crosses the operational path
	// independently of diagnostic tracing, so the kernel reaches the SAME
	// decision with diagnostics OFF or ON (I10).
	const facts = buildPauseAuthorityFacts(
		writerId,
		sessionId,
		expectedOccurrence,
		holdReason,
		operationalAppliedStop,
		evidencePolicy,
	)
	const diagnosis = classifyPauseAuthority(facts)
	return resolutionFromDiagnosis(writerId, sessionId, expectedOccurrence, diagnosis)
}

/**
 * ACT-CLINEMM-OPD-03-C4 (I01/I05/I10 C4 refinement) — resolve the CLOSED
 * LIFECYCLE DECISION for ONE accepted transition.
 *
 * This reuses the EXACT same identity-bound fact acquisition as
 * `resolvePauseCauseForWriter` (same operational applied-stop provenance, same
 * evidence policy) and hands it to the compiled Elm kernel, which now owns the
 * lifecycle state AND the explicit permitted effect. TypeScript supplies only
 * independently produced host facts; it never chooses a disposition.
 */
export function resolveLifecycleDecisionForWriter(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
	holdReason: string | undefined,
	operationalAppliedStop: import("@cline/shared").AgentAppliedStopRecord | undefined,
	evidencePolicy: PauseAuthorityEvidencePolicy,
	hostFacts: LifecycleHostFacts,
): LifecycleDecision {
	const facts = buildPauseAuthorityFacts(
		writerId,
		sessionId,
		expectedOccurrence,
		holdReason,
		operationalAppliedStop,
		evidencePolicy,
	)
	return decideOpd03Lifecycle(facts, hostFacts)
}

/**
 * ACT-CLINEMM-OPD-02 — acquire the identity-bound facts for ONE accepted
 * `resumable` transition. Every failure to bind evidence is an EXPLICIT closed
 * evidence state; this never guesses and never substitutes "latest" for the
 * exact expected occurrence.
 */
export function buildPauseAuthorityFacts(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
	holdReason?: string,
	operationalAppliedStop?: import("@cline/shared").AgentAppliedStopRecord,
	evidencePolicy: PauseAuthorityEvidencePolicy = "operational_or_retained",
): PauseAuthorityFacts {
	const base = {
		writerId,
		...(expectedOccurrence !== undefined ? { expectedOccurrence } : {}),
		...(holdReason !== undefined ? { holdReason } : {}),
	}
	if (writerId !== RUNTIME_INTERRUPTION_WRITER) {
		// Host-owned route: the writer identity alone decides; no runtime
		// applied-stop evidence is consulted.
		return { ...base, evidence: { state: "identity_missing" } }
	}
	if (sessionId === undefined || expectedOccurrence === undefined || expectedOccurrence.length === 0) {
		return { ...base, evidence: { state: "identity_missing" } }
	}
	// ACT-CLINEMM-OPD-03-C3 — THE OPERATIONAL APPLIED-STOP FACT FIRST.
	//
	// The runtime commits its applied-stop fact at the boundary that ACTUALLY
	// applies the stop, and it crosses the operational path independently of
	// diagnostic tracing. It is therefore the PRIMARY evidence source: the
	// kernel reaches the same decision with diagnostics OFF or ON (I10).
	//
	// The fact is admitted ONLY when it is bound to the SAME accepted
	// occurrence. A fact for a different occurrence establishes nothing —
	// `none` — and is never substituted for this one.
	if (operationalAppliedStop !== undefined) {
		if (operationalAppliedStop.runId !== expectedOccurrence) {
			return { ...base, evidence: { state: "none" } }
		}
		return {
			...base,
			evidence: {
				state: "unique",
				terminalStatus: operationalAppliedStop.terminalStatus,
				terminalOutcome: operationalAppliedStop.applicationOutcome,
				...(operationalAppliedStop.abortOrigin !== undefined ? { abortOrigin: operationalAppliedStop.abortOrigin } : {}),
				...(operationalAppliedStop.stopAuthority !== undefined
					? { stopAuthority: operationalAppliedStop.stopAuthority }
					: {}),
				...(operationalAppliedStop.stopReason !== undefined ? { stopReason: operationalAppliedStop.stopReason } : {}),
			},
		}
	}
	// ACT-CLINEMM-OPD-03-C3 — I10: NO DIAGNOSTIC DERIVED APPLIED-STOP AUTHORITY
	// ON THE LIFECYCLE CLASSIFICATION ROUTE.
	//
	// With `operational_only` the runtime's committed operational applied-stop
	// fact is the ONLY admissible evidence source. When it is absent — most
	// importantly when the strict closed decoder REJECTED the record it was
	// given (for example a `requested`-only stop, which is not an applied stop)
	// — the answer is a FAIL-CLOSED closed evidence state, never a
	// reconstruction from retained diagnostic snapshots.
	//
	// Previously this function fell through to `lookupSnapshotsForOccurrence`
	// (the retained DIAGNOSTIC snapshots) and rebuilt `unique` applied evidence
	// from them. Because snapshots are retained only while diagnostic tracing
	// is enabled, that made the LIFECYCLE DECISION depend on the diagnostic
	// setting: the same operational input produced
	// `blocked`/`completion_hold_dead_end` with tracing ON and
	// `internal_execution_error`/`no_matching_applied_terminal` with tracing
	// OFF (executed discriminator, E03). Diagnostic retention must never grant
	// applied-stop or terminal authority, and the decision must be identical
	// for the same operational facts with diagnostics OFF or ON.
	if (evidencePolicy === "operational_only") {
		return { ...base, evidence: { state: "none" } }
	}
	// THE INCUMBENT OPD-01 PAUSE-REASON PROJECTION ROUTE, CONSERVED.
	//
	// This is a PRESENTATION projection of an already-committed `resumable`
	// phase — it never grants a lifecycle transition, a stop, a terminal
	// outcome, success or resume authority. Its qualified contract is the
	// retained abnormal-terminal evidence, and OPD-01-C1/C2 witnesses pin it.
	try {
		const lookup = lookupSnapshotsForOccurrence(sessionId, expectedOccurrence)
		if (lookup.kind === "ambiguous") return { ...base, evidence: { state: "ambiguous" } }
		if (lookup.kind === "none") return { ...base, evidence: { state: "none" } }
		const applied = readAppliedTerminalOutcome(lookup.snapshot)
		if (applied === undefined) {
			// Snapshot exists but carries no terminal record: the application is
			// NOT established.
			return { ...base, evidence: { state: "none" } }
		}
		const declared = readDeclaredDecisionFacts(lookup.snapshot)
		const stopReason = declared.stopReason ?? applied.stopReason
		return {
			...base,
			evidence: {
				state: "unique",
				...(applied.terminalStatus !== undefined ? { terminalStatus: applied.terminalStatus } : {}),
				...(applied.stagnationTerminalOutcome !== undefined
					? { terminalOutcome: applied.stagnationTerminalOutcome }
					: {}),
				...(declared.abortOrigin !== undefined ? { abortOrigin: declared.abortOrigin } : {}),
				...(declared.stopAuthority !== undefined ? { stopAuthority: declared.stopAuthority } : {}),
				...(stopReason !== undefined ? { stopReason } : {}),
			},
		}
	} catch {
		return { ...base, evidence: { state: "none" } }
	}
}

/** Exact-occurrence retention lookup, with ambiguity distinguished. */
type OccurrenceLookup =
	| { readonly kind: "unique"; readonly snapshot: RetainedSnapshot }
	| { readonly kind: "none" }
	| { readonly kind: "ambiguous" }

function lookupSnapshotsForOccurrence(sessionId: string, expectedOccurrence: string): OccurrenceLookup {
	let match: RetainedSnapshot | undefined
	for (const snapshot of getSdkAbortCauseSnapshots()) {
		if (snapshot.identity.sessionId !== sessionId) continue
		if (snapshot.identity.runId !== expectedOccurrence) continue
		if (match !== undefined) return { kind: "ambiguous" }
		match = snapshot
	}
	return match !== undefined ? { kind: "unique", snapshot: match } : { kind: "none" }
}

/**
 * ACT-CLINEMM-OPD-02 — the DECLARED decision facts of the SAME execution
 * occurrence (the `run_abort_requested` record belonging to the snapshot's own
 * run). A request alone is never proof of application; the kernel requires the
 * terminal application facts independently. Two competing requests make the
 * declared decision ambiguous and establish nothing.
 *
 * ACT-CLINEMM-OPD-03-C3: this reader is now reachable ONLY from the incumbent
 * OPD-01 pause-reason PROJECTION route (see `PauseAuthorityEvidencePolicy`).
 * It is never consulted for a lifecycle classification decision.
 */
function readDeclaredDecisionFacts(snapshot: RetainedSnapshot): {
	abortOrigin?: string
	stopAuthority?: string
	stopReason?: string
} {
	const snapshotRunId = snapshot.identity.runId
	let found: { abortOrigin?: string; stopAuthority?: string; stopReason?: string } | undefined
	for (const event of snapshot.events) {
		if (event?.event !== "run_abort_requested") continue
		if (snapshotRunId !== undefined && (event as { runId?: string }).runId !== snapshotRunId) continue
		if (found !== undefined) return {}
		const payload = event.payload as Record<string, unknown>
		found = {
			...(typeof payload.abortOrigin === "string" ? { abortOrigin: payload.abortOrigin } : {}),
			...(typeof payload.stopAuthority === "string" ? { stopAuthority: payload.stopAuthority } : {}),
			...(typeof payload.stopReason === "string" ? { stopReason: payload.stopReason } : {}),
		}
	}
	return found ?? {}
}

/**
 * ACT-CLINEMM-OPD-02 — map the CLOSED Elm diagnosis onto the committed
 * projection. PURE mapping: no classification.
 */
function resolutionFromDiagnosis(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
	diagnosis: PauseAuthorityDiagnosis,
): PauseCauseResolution {
	if (diagnosis.kind === "caused") {
		const cause = diagnosis.cause as PauseCauseCode
		const diagnosisValue: PauseDiagnosis =
			diagnosis.holdReason !== undefined
				? { kind: "caused", cause, holdReason: diagnosis.holdReason }
				: { kind: "caused", cause }
		const detail = boundedDetailFor(writerId, sessionId, expectedOccurrence)
		const sourceOccurrence = sourceOccurrenceFor(writerId, sessionId, expectedOccurrence)
		return {
			cause,
			diagnosis: diagnosisValue,
			...(detail !== undefined ? { detail } : {}),
			...(sourceOccurrence !== undefined ? { sourceOccurrence } : {}),
		}
	}
	if (diagnosis.kind === "restored_legacy_interrupted_task") {
		return {
			cause: "restored_legacy_interrupted_task",
			diagnosis: { kind: "restored_legacy_interrupted_task" },
		}
	}
	// The EXPLICIT integrity fault. `cause` keeps the legacy sentinel; the typed
	// `diagnosis` is what both operator surfaces render.
	return {
		cause: "unavailable",
		diagnosis: { kind: "integrity_fault", fault: diagnosis.fault as PauseIntegrityFaultCode },
	}
}

/** The bounded stagnation accounting detail of the exact occurrence, if any. */
function boundedDetailFor(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
): PauseReasonDetail | undefined {
	if (writerId !== RUNTIME_INTERRUPTION_WRITER) return undefined
	if (sessionId === undefined || expectedOccurrence === undefined) return undefined
	try {
		const lookup = lookupSnapshotsForOccurrence(sessionId, expectedOccurrence)
		if (lookup.kind !== "unique") return undefined
		return readAppliedTerminalOutcome(lookup.snapshot)?.detail
	} catch {
		return undefined
	}
}

/** The exact source occurrence the applied evidence belongs to, if any. */
function sourceOccurrenceFor(
	writerId: string,
	sessionId: string | undefined,
	expectedOccurrence: string | undefined,
): string | undefined {
	if (writerId !== RUNTIME_INTERRUPTION_WRITER) return undefined
	if (sessionId === undefined || expectedOccurrence === undefined) return undefined
	try {
		const lookup = lookupSnapshotsForOccurrence(sessionId, expectedOccurrence)
		if (lookup.kind !== "unique") return undefined
		return readAppliedTerminalOutcome(lookup.snapshot)?.occurrence
	} catch {
		return undefined
	}
}

/** The optional bounded stagnation scalars, read only when present. */
function boundedDetailFields(payload: Record<string, unknown> | undefined): Partial<PauseReasonDetail> {
	const finalUnproductiveRounds = readBoundedCount(payload, "stagnationUnproductiveRounds")
	const unproductiveRoundThreshold = readBoundedCount(payload, "stagnationUnproductiveRoundThreshold")
	const episodeRecoveryCharged = readBoundedCount(payload, "stagnationEpisodeInstructionsInjected")
	const episodeRecoveryLimit = readBoundedCount(payload, "stagnationMaxRecoveryInstructions")
	const runRecoveryCharged = readBoundedCount(payload, "stagnationRunInstructionsInjected")
	const runRecoveryLimit = readBoundedCount(payload, "stagnationMaxTotalRecoveryInstructions")
	return {
		...(finalUnproductiveRounds !== undefined ? { finalUnproductiveRounds } : {}),
		...(unproductiveRoundThreshold !== undefined ? { unproductiveRoundThreshold } : {}),
		...(episodeRecoveryCharged !== undefined ? { episodeRecoveryCharged } : {}),
		...(episodeRecoveryLimit !== undefined ? { episodeRecoveryLimit } : {}),
		...(runRecoveryCharged !== undefined ? { runRecoveryCharged } : {}),
		...(runRecoveryLimit !== undefined ? { runRecoveryLimit } : {}),
	}
}
