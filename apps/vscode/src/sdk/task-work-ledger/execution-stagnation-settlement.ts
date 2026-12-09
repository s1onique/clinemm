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
import { observeTaskWorkLedgerCompletionHoldDeadEnd } from "./session-host"

/**
 * THE STABLE PREFIX of the settlement stop reason.
 *
 * It is an IDENTIFIER, never a narrative. It must never be confused with a
 * completion, an operator cancellation, a provider failure or the incumbent
 * stagnation reason: a reader must be able to tell WHICH authority produced
 * the terminal outcome.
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
 * `reason` is a BOUNDED, STRUCTURED identifier — it names the disposition
 * and the outstanding obligation identities and the recorded blockers. It
 * never carries file contents, command text, tool output, credentials or
 * any model-authored prose.
 */
export interface ExecutionStagnationSettlement {
	readonly disposition: ExecutionStagnationSettlementDisposition
	/** The terminal reason the host may use to stop the run truthfully. */
	readonly reason: string
	/** The identities of the obligations that are still outstanding. */
	readonly outstandingItemIds: readonly string[]
	/** The identities of the outstanding BLOCKED obligations. */
	readonly blockedItemIds: readonly string[]
	/** The recorded prerequisites that block them. */
	readonly blockedPrerequisites: readonly string[]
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
			reason: `${EXECUTION_STAGNATION_SETTLEMENT_REASON_PREFIX}unknown`,
			outstandingItemIds: [],
			blockedItemIds: [],
			blockedPrerequisites: [],
		}
	}
	if (!deadEnd.outstanding) {
		return {
			disposition: "settled",
			reason: `${EXECUTION_STAGNATION_SETTLEMENT_REASON_PREFIX}settled`,
			outstandingItemIds: [],
			blockedItemIds: [],
			blockedPrerequisites: [],
		}
	}
	if (deadEnd.allOutstandingBlocked) {
		return {
			disposition: "blocked",
			reason: `${EXECUTION_STAGNATION_SETTLEMENT_REASON_PREFIX}blocked:${deadEnd.blockedItemIds.join(",")}:${deadEnd.blockedPrerequisites.join(",")}`,
			outstandingItemIds: [...deadEnd.outstandingItemIds],
			blockedItemIds: [...deadEnd.blockedItemIds],
			blockedPrerequisites: [...deadEnd.blockedPrerequisites],
		}
	}
	return {
		disposition: "outstanding",
		reason: `${EXECUTION_STAGNATION_SETTLEMENT_REASON_PREFIX}outstanding:${deadEnd.outstandingItemIds.join(",")}`,
		outstandingItemIds: [...deadEnd.outstandingItemIds],
		blockedItemIds: [...deadEnd.blockedItemIds],
		blockedPrerequisites: [...deadEnd.blockedPrerequisites],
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
