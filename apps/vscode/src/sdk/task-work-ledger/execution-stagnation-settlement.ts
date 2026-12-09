/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01 (ESTS-01) — W5.
 *
 * THE BOUNDED TERMINAL SETTLEMENT FOR AN EXHAUSTED-STAGNATION RUN.
 *
 * WHAT THIS IS
 * ------------
 * ONE host-side decision surface that answers a single question at the
 * moment the runtime's execution-stagnation authority has decided to STOP a
 * run:
 *
 *   "Given the COMMITTED task state, is there a TRUTHFUL terminal
 *    disposition this run can be settled to — and if so, what is it?"
 *
 * WHY IT EXISTS
 * -------------
 * The runtime has TWO independent stop seams and they are DISJOINT:
 *
 *   - the STAGNATION terminal authority, consulted at the TOOL-RESULT
 *     CONTINUATION boundary (`AgentRuntime.consultTerminalAuthorityAtToolContinuation`),
 *     whose observation deliberately carries ONLY round-shaped facts
 *     (unproductive rounds, tool names, edit attempts, the round's
 *     productivity verdict, the episode counter, the run counter and the
 *     intervention reachability). It carries NO obligation state, NO blocker
 *     state and NO ledger state — by design, so a host policy can never
 *     terminate on a tool argument, an unchanged result, an unknown job
 *     identity or a terminal ledger.
 *
 *   - the COMPLETION gate, consulted at the COMPLETION-REJECTION point,
 *     which IS the incumbent SETTLEMENT AUTHORITY: it reads the COMMITTED
 *     ledger, holds completion, and can terminate truthfully with the
 *     blocked-obligation reason.
 *
 * A run that ends by STAGNATION EXHAUSTION is decided at the FIRST seam, so
 * it NEVER reaches the SECOND. Nothing therefore reads the committed
 * obligation state at that stop, nothing records the external blocker,
 * nothing dispositions the outstanding obligations, and nothing tells the
 * operator what remains. The host then projects the interrupted run as the
 * generic resumable phase — with no obligation truth attached.
 *
 * THAT IS THE DEFECT (H4_TERMINAL_SETTLEMENT_ADMISSION_DEFECT). The
 * termination itself is TRUTHFUL — the stop reason is correct and the
 * attribution is exact — but the task is terminated WITHOUT BEING SETTLED.
 *
 * WHAT IT DOES
 * ------------
 *   - it READS the committed ledger state through the EXISTING observer
 *     (`observeTaskWorkLedgerCompletionHoldDeadEnd`);
 *   - it CLASSIFIES the remaining obligations into the incumbent domain
 *     vocabulary (settled / outstanding / blocked / unknown);
 *   - it PRODUCES a bounded, truthful terminal reason naming the
 *     outstanding obligations and the recorded blockers;
 *   - it NEVER completes, verifies, attests or withdraws anything;
 *   - it NEVER fabricates verification or a successful completion;
 *   - it NEVER dispatches a model request, a command, a background job or
 *     a successor;
 *   - it NEVER mutates the ledger;
 *   - it introduces NO new subsystem, state machine, counter, recorder or
 *     public protocol.
 *
 * WHAT IT IS NOT
 * --------------
 * It is NOT a second interpretation of TWL eligibility or terminal
 * completeness. It CONSUMES the incumbent observer and the incumbent
 * disposition vocabulary; it never re-derives them.
 *
 * THE BUDGET (W5.4) — FROZEN BEFORE IMPLEMENTATION
 * -----------------------------------------------
 *   budget unit        = ONE host-side committed-state read per terminal
 *                       decision
 *   maximum consumption = 1 per terminal decision
 *   owner              = the HOST (never the model)
 *   creation condition = the stagnation terminal decision returned
 *                       "terminate"
 *   consumption condition = the read happens immediately, at that decision
 *   expiration condition = the read is consumed by that single decision; it
 *                       confers no reusable authority
 *   resume behaviour   = a resumed run re-evaluates from scratch; no
 *                       settlement allowance survives the stop
 *
 * ADDITIONAL MODEL REQUESTS: ZERO. The settlement is host-generated from
 * already available authoritative state, which is the ACT's first preference.
 *
 * FAIL-CLOSED
 * -----------
 * An UNKNOWN state — no binding, an unreadable ledger, a suspended ledger, a
 * terminal ledger — is never reported as a settled completion. The incumbent
 * stagnation stop stands unchanged in every such case.
 */
import { EXECUTION_STAGNATION_TERMINATION_REASON } from "@cline/shared"
import { observeTaskWorkLedgerCompletionHoldDeadEnd } from "./session-host"
import { boundTelemetryText } from "./terminal-telemetry-projection"

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
 * (ESTS-01-CORRECTION-01, C3) — THE STABLE STOP IDENTITY IS THE CAUSE.
 *
 * The DELIVERED ESTS-01 projection replaced the canonical stop reason with a
 * free-form settlement string that concatenated raw obligation ids and
 * blocker prerequisites. That was BOTH unbounded and unsafe:
 *
 *   1. The runtime's stop-reason classification is a CLOSED vocabulary. The
 *      settlement string matched neither an exact token nor an explicit
 *      `<prefix>:<detail>` grammar, so the downstream typed `stopReason`
 *      degraded to `unclassified` — the delivered change DESTROYED the
 *      canonical cause `execution_stagnation_recovery_exhausted`.
 *   2. The unbounded detail injected raw, model-influenced content into a
 *      stable diagnostic identifier.
 *
 * THE CORRECTION: the stop reason IS the canonical cause. The settlement
 * DISPOSITION and the supporting OBLIGATION EVIDENCE are carried SEPARATELY,
 * in this module's own bounded and sanitized fields, and are projected by the
 * incumbent terminal-telemetry facility rather than being concatenated into
 * the cause.
 */
export const EXECUTION_STAGNATION_SETTLEMENT_REASON_PREFIX =
	"execution_stagnation_settlement:"

/**
 * THE DISPOSITION CLASSES a settlement may report.
 *
 * They are the incumbent ledger's own vocabulary, projected. A disposition
 * that is not in this closed set is never produced.
 */
export type ExecutionStagnationSettlementDisposition =
	/** Every outstanding obligation is BLOCKED by a recorded prerequisite. */
	| "blocked"
	/** Outstanding obligations remain and at least one is NOT blocked. */
	| "outstanding"
	/** The ledger owes nothing: the work is settled. */
	| "settled"
	/** The committed state could not be read or is not interpretable. */
	| "unknown"

/**
 * THE TRUTHFUL TERMINAL SETTLEMENT OF ONE RUN.
 *
 * `reason` is the STABLE CAUSE IDENTITY — it is the incumbent canonical
 * stagnation cause, unchanged. The disposition and the obligation evidence
 * are carried in their OWN fields, never concatenated into the cause.
 *
 * The obligation identities are BOUNDED and SANITIZED: they originate in
 * model-influenced ledger data, so they are escaped and truncated before
 * they reach any projection boundary, and the collection sizes are capped.
 * They never carry file contents, command text, tool output, credentials or
 * any model-authored prose into a stable diagnostic identifier.
 */
export interface ExecutionStagnationSettlement {
	readonly disposition: ExecutionStagnationSettlementDisposition
	/**
	 * The STABLE terminal reason: the canonical stagnation cause.
	 *
	 * It is deliberately the SAME identity the incumbent stagnation
	 * authority reports, so the downstream typed stop reason keeps its
	 * closed-vocabulary classification and the incident export keeps its
	 * diagnosability.
	 */
	readonly reason: string
	/** The identities of the obligations that are still outstanding. */
	readonly outstandingItemIds: readonly string[]
	/** The identities of the outstanding BLOCKED obligations. */
	readonly blockedItemIds: readonly string[]
	/** The recorded prerequisites that block them. */
	readonly blockedPrerequisites: readonly string[]
}

/**
 * THE BOUNDS of the settlement's obligation evidence.
 *
 * The evidence is MODEL-INFLUENCED: an obligation identity or a recorded
 * prerequisite is a string the model can shape. Without an explicit bound a
 * single obligation could dictate the size of any projection that renders
 * the evidence, and without sanitization it could carry structure into a
 * rendering surface.
 */
export const EXECUTION_STAGNATION_SETTLEMENT_MAX_OBLIGATIONS = 10
export const EXECUTION_STAGNATION_SETTLEMENT_MAX_TEXT = 240

/**
 * ESCAPE AND BOUND one untrusted obligation identity.
 *
 * The escaping is the incumbent telemetry sanitizer's, so a settlement
 * evidence value is safe in the SAME surfaces the incumbent telemetry
 * evidence is safe in. The bound is applied AFTER escaping, so a bound is a
 * bound on rendered characters and an escaped sequence is never cut in half.
 */
function boundSettlementIdentity(value: string): string {
	return boundTelemetryText(value, EXECUTION_STAGNATION_SETTLEMENT_MAX_TEXT)
}

/**
 * BOUND AND SANITIZE a collection of obligation identities.
 *
 * The collection is capped, each element is sanitized and bounded, and the
 * elements are DEDUPLICATED so a repeated identity cannot inflate the
 * rendering. The count that did not fit is not silently dropped: the
 * caller sees the truncated collection and the raw count is available from
 * the committed snapshot.
 */
function boundSettlementIdentities(values: readonly string[]): string[] {
	const seen = new Set<string>()
	const bounded: string[] = []
	for (const value of values) {
		if (typeof value !== "string") continue
		const identity = boundSettlementIdentity(value)
		if (identity.length === 0 || seen.has(identity)) continue
		seen.add(identity)
		bounded.push(identity)
		if (bounded.length >= EXECUTION_STAGNATION_SETTLEMENT_MAX_OBLIGATIONS) break
	}
	return bounded
}

/**
 * PROJECT the committed ledger state into a bounded settlement.
 *
 * The projection is a PURE function of the incumbent observer's output, so
 * the settlement decision can be made SYNCHRONOUSLY at the runtime's
 * synchronous terminal-authority seam. It performs NO read of its own: the
 * observer already read the committed state.
 *
 * It NEVER returns a disposition of "settled" from an UNKNOWN state, and it
 * NEVER invents an obligation identity or a blocker.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-TERMINAL-SETTLEMENT-01-CORRECTION-01
 * (ESTS-01-CORRECTION-01, C3): the `reason` is ALWAYS the canonical
 * stagnation cause. The disposition is the settlement's own truth and is
 * reported in `disposition`; the obligation evidence is reported in the
 * bounded, sanitized identity collections. The cause is never polluted by
 * ledger content, and the cause is never replaced.
 */
export function projectExecutionStagnationSettlement(
	deadEnd: {
		readonly outstanding: boolean
		readonly allOutstandingBlocked: boolean
		readonly outstandingItemIds: readonly string[]
		readonly blockedItemIds: readonly string[]
		readonly blockedPrerequisites: readonly string[]
	} | null,
): ExecutionStagnationSettlement {
	// AN UNKNOWN STATE ADMITS. It is never reported as a settlement, and it
	// never claims the work is done.
	if (deadEnd === null) {
		return {
			disposition: "unknown",
			reason: EXECUTION_STAGNATION_TERMINATION_REASON,
			outstandingItemIds: [],
			blockedItemIds: [],
			blockedPrerequisites: [],
		}
	}
	if (!deadEnd.outstanding) {
		return {
			disposition: "settled",
			reason: EXECUTION_STAGNATION_TERMINATION_REASON,
			outstandingItemIds: [],
			blockedItemIds: [],
			blockedPrerequisites: [],
		}
	}
	if (deadEnd.allOutstandingBlocked) {
		return {
			disposition: "blocked",
			reason: EXECUTION_STAGNATION_TERMINATION_REASON,
			outstandingItemIds: boundSettlementIdentities(deadEnd.outstandingItemIds),
			blockedItemIds: boundSettlementIdentities(deadEnd.blockedItemIds),
			blockedPrerequisites: boundSettlementIdentities(deadEnd.blockedPrerequisites),
		}
	}
	return {
		disposition: "outstanding",
		reason: EXECUTION_STAGNATION_TERMINATION_REASON,
		outstandingItemIds: boundSettlementIdentities(deadEnd.outstandingItemIds),
		blockedItemIds: boundSettlementIdentities(deadEnd.blockedItemIds),
		blockedPrerequisites: boundSettlementIdentities(deadEnd.blockedPrerequisites),
	}
}

/**
 * OBSERVE the committed task state and project the truthful settlement.
 *
 * This is the ONE host-side read per terminal decision. It NEVER throws: an
 * unreadable committed state is UNKNOWN, and an UNKNOWN state never claims a
 * settlement.
 */
export function observeExecutionStagnationSettlement(
	sessionId: string | undefined,
): ExecutionStagnationSettlement {
	try {
		return projectExecutionStagnationSettlement(
			observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId),
		)
	} catch {
		// An unreadable ledger is NOT an established settlement.
		return projectExecutionStagnationSettlement(null)
	}
}

/**
 * THE HOST-OWNED RECORD of the LAST settlement decision for a session.
 *
 * This is the EXISTING host facility that carries the terminal settlement
 * disposition to the operator-visible projection WITHOUT polluting the
 * stable stop-cause identity.
 *
 * The record is deliberately SEPARATE from the stop reason:
 *
 *   - the stop reason is the CANONICAL cause, a closed vocabulary, and must
 *     stay classifiable downstream; and
 *   - the settlement disposition is the TRUTHFUL account of what the
 *     committed state showed at the moment the run stopped.
 *
 * It is a HOST-SIDE, IN-MEMORY record. It performs NO ledger mutation, NO
 * model request, NO command execution and NO completion, verification,
 * attestation or withdrawal. A resumed run re-evaluates from scratch: the
 * record is OVERWRITTEN by the next terminal decision and it never confers
 * any authority.
 */
interface ExecutionStagnationSettlementRecord {
	readonly sessionId: string
	readonly settlement: ExecutionStagnationSettlement
}

const settlementRecords = new Map<string, ExecutionStagnationSettlementRecord>()

/**
 * RECORD the settlement disposition for a session.
 *
 * It NEVER throws and it NEVER fails the terminal decision: a settlement
 * that cannot be recorded is simply not recorded, and the stop reason is
 * unaffected either way.
 */
export function recordExecutionStagnationSettlement(
	sessionId: string | undefined,
	settlement: ExecutionStagnationSettlement,
): void {
	if (!sessionId) {
		return
	}
	try {
		settlementRecords.set(sessionId, { sessionId, settlement })
	} catch {
		// A record that cannot be written is never a reason to change the
		// terminal decision.
	}
}

/**
 * READ BACK the recorded settlement disposition for a session.
 *
 * `undefined` means the host has not recorded a settlement for the session —
 * either no terminal decision has been taken, or the recorded settlement was
 * discarded. It NEVER means "the work is done".
 */
export function readExecutionStagnationSettlement(
	sessionId: string | undefined,
): ExecutionStagnationSettlement | undefined {
	if (!sessionId) {
		return undefined
	}
	return settlementRecords.get(sessionId)?.settlement
}

/**
 * FORGET the recorded settlement for a session.
 *
 * The record is scoped to the run that produced it: a RESUMED run
 * re-evaluates from scratch, and no settlement allowance survives the stop.
 */
export function clearExecutionStagnationSettlement(sessionId: string | undefined): void {
	if (!sessionId) {
		return
	}
	settlementRecords.delete(sessionId)
}
