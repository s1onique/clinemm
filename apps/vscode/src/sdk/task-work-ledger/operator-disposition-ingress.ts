/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — THE PRODUCTION OPERATOR
 * AUTHORIZATION INGRESS.
 *
 * THE DEFECT THIS CLOSES (CTC-01/A1, W0)
 * --------------------------------------
 * A1 delivered the model-facing `withdraw` operation and gated it on a
 * host-recorded operator authorization — but NOTHING in production could record
 * one. `recordOperatorDispositionAuthorization` had exactly ONE caller outside
 * its own module: the A1 test. The chain
 *
 *     trusted operator action -> host ingress -> exact task and obligation
 *       binding -> authorization recording -> model-facing withdrawal ->
 *       coordinator -> committed Elm state
 *
 * was therefore broken at its PRODUCER. The model could never lawfully settle an
 * inapplicable obligation, and the root could never close.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * ONE host-owned function that turns a STRUCTURED, DELIBERATE operator decision
 * into a recorded authorization. It is the mandatory middle of the chain:
 *
 *   - the operator control (a modal confirmation naming the exact task and the
 *     exact obligations) supplies the decision;
 *   - this ingress resolves the ACTIVE task's COMMITTED ledger, refuses unless
 *     every named obligation is really OUTSTANDING in that task, binds the exact
 *     committed condition and the committed engineering revision, and only then
 *     records the authorization through the host-only primitive;
 *   - the model-facing tool then consumes it.
 *
 * WHAT IT DELIBERATELY IS NOT
 * ---------------------------
 *   - it is NOT a generic approval framework, and it does not model "approve
 *     anything": the ONLY disposition it can record is `withdraw_inapplicable`,
 *     and only for obligations it has just re-verified against committed state;
 *   - it does NOT infer authority from chat text, workspace content, tool output,
 *     a model assertion, or any other tool's auto-approval — the decision must
 *     name the task and the obligations, and it is only ever produced by the
 *     trusted operator control;
 *   - it does NOT choose obligations on the operator's behalf: an id that is not
 *     outstanding in the named task is REFUSED, never silently dropped;
 *   - it does NOT grant execution or completion authority. It records a
 *     SETTLEMENT permission; the kernel still decides every transition.
 *
 * THE MODEL CANNOT REACH IT. It is not part of the model-facing tool schema and
 * it takes no model-supplied argument. `withdraw` reads the RESULT through the
 * applicability read; it never writes the authority.
 */

import type { TWLSnapshotJson } from "./elm-bridge"
import { getTaskWorkLedgerBinding, recordOperatorDispositionAuthorization, type TWLOperatorDisposition } from "./session-host"

/**
 * A STRUCTURED operator decision. Every field is required: an ambiguous
 * decision is not a decision, and a decision that does not name the task AND
 * the obligations cannot authorize anything.
 */
export interface TWLOperatorDispositionDecision {
	/** The EXACT task the operator is deciding about (the ledger's own task id). */
	readonly sessionId: string
	/** The EXACT obligations the operator is authorizing disposition of. */
	readonly itemIds: readonly string[]
	/** The ONLY disposition the operator permitted. */
	readonly disposition: TWLOperatorDisposition
	/** The operator-facing rationale retained with the authorization. */
	readonly reason: string
}

/** What the ingress established, or precisely why it refused. */
export type TWLOperatorDispositionIngressOutcome =
	| {
			readonly kind: "authorized"
			readonly sessionId: string
			readonly itemIds: readonly string[]
			readonly disposition: TWLOperatorDisposition
			/** The committed engineering revision the authority is bound to. */
			readonly engineeringRevision: number
	  }
	| {
			readonly kind: "refused"
			/** A stable, machine-distinguishable refusal cause. */
			readonly reason: string
			/** Operator-facing explanation; never a silent failure. */
			readonly detail: string
	  }

/** The states in which an obligation can still lawfully be withdrawn. */
const WITHDRAWABLE_STATES = new Set(["pending", "in_progress", "blocked", "awaiting_verification"])

/**
 * ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1) — THE TRUSTED OPERATOR
 * CONTROL PORT.
 *
 * The decision is never synthesised: it is CONFIRMED against a deliberate
 * operator control. Production binds this port to a modal VS Code confirmation
 * naming the exact task and the exact obligations; a witness binds it to a
 * scripted operator. Both drive the SAME production function below, so the
 * witness exercises the real handoff rather than a test-only shortcut.
 */
export interface TWLOperatorDispositionControl {
	/**
	 * Present the EXACT request to the operator and return the operator's
	 * decision. It must be a deliberate confirmation, and it must never be
	 * satisfied by chat text, workspace content, tool output or a model
	 * assertion.
	 */
	confirm(request: TWLOperatorDispositionConfirmationRequest): Promise<boolean>
}

/** The exact request a trusted operator control is asked to confirm. */
export interface TWLOperatorDispositionConfirmationRequest {
	/** The exact task whose obligations would be disposed of. */
	readonly sessionId: string
	/** The exact obligations, with their committed state and condition. */
	readonly obligations: readonly {
		readonly itemId: string
		readonly state: string
		readonly verificationCondition: string | null
	}[]
	/** The ONLY disposition being confirmed. */
	readonly disposition: TWLOperatorDisposition
	/** The operator-facing rationale that will be retained. */
	readonly reason: string
}

/**
 * Resolve the ACTIVE task's OUTSTANDING obligations that a disposition could
 * possibly apply to, for the operator control to present. It is a READ: it
 * authorizes nothing and changes nothing.
 *
 * Returns `undefined` when the task has no live ledger binding, so the control
 * can truthfully say there is nothing to authorize.
 */
export function listOperatorDispositionCandidates(sessionId: string): TWLOperatorDispositionConfirmationRequest["obligations"] | undefined {
	const binding = getTaskWorkLedgerBinding(typeof sessionId === "string" ? sessionId.trim() : "")
	if (binding === undefined) return undefined
	let model: TWLSnapshotJson
	try {
		model = binding.coordinator.model()
	} catch {
		return undefined
	}
	return model.items
		.filter((item) => WITHDRAWABLE_STATES.has(item.state))
		.map((item) => ({
			itemId: item.itemId,
			state: item.state,
			verificationCondition: typeof item.verificationCondition === "string" ? item.verificationCondition : null,
		}))
}

/**
 * THE PRODUCTION OPERATOR INGRESS: ask the trusted operator control, and only
 * then apply the decision.
 *
 * A DECLINED or ABSENT confirmation authorizes NOTHING, so this is where "the
 * model may request authorization but must never grant it" is enforced in
 * production: the model has no argument here, and the control's answer is the
 * only thing that can produce an authorization.
 */
export async function authorizeOperatorObligationDisposition(input: {
	readonly decision: TWLOperatorDispositionDecision
	readonly control: TWLOperatorDispositionControl
}): Promise<TWLOperatorDispositionIngressOutcome> {
	const candidates = listOperatorDispositionCandidates(input.decision.sessionId)
	if (candidates === undefined) {
		return {
			kind: "refused",
			reason: "no_ledger_for_task",
			detail: "That task has no committed ledger binding, so there is no obligation to dispose of.",
		}
	}
	const named = new Set(input.decision.itemIds.map((itemId) => (typeof itemId === "string" ? itemId.trim() : "")))
	const presented = candidates.filter((candidate) => named.has(candidate.itemId))
	if (presented.length === 0) {
		return {
			kind: "refused",
			reason: "no_applicable_obligation",
			detail: "None of the named obligations is outstanding in this task, so there is nothing for the operator to decide.",
		}
	}
	const confirmed = await input.control.confirm({
		sessionId: input.decision.sessionId,
		obligations: presented,
		disposition: input.decision.disposition,
		reason: input.decision.reason,
	})
	if (!confirmed) {
		return {
			kind: "refused",
			reason: "operator_declined",
			detail: "The operator did not confirm the disposition, so nothing was authorized.",
		}
	}
	return applyOperatorObligationDispositionDecision(input.decision)
}

/**
 * Apply a STRUCTURED operator decision.
 *
 * It is synchronous and total: every path returns an outcome, and every refusal
 * leaves the registry untouched. A refusal caused by a genuinely inapplicable
 * request (an obligation that is already settled, or one this task does not
 * hold) is a REFUSAL, not an error: the operator can re-decide.
 */
export function applyOperatorObligationDispositionDecision(
	decision: TWLOperatorDispositionDecision,
): TWLOperatorDispositionIngressOutcome {
	const sessionId = typeof decision.sessionId === "string" ? decision.sessionId.trim() : ""
	if (sessionId.length === 0) {
		return { kind: "refused", reason: "no_task_named", detail: "The decision names no task, so it authorizes nothing." }
	}
	if (decision.disposition !== "withdraw_inapplicable") {
		return {
			kind: "refused",
			reason: "unsupported_disposition",
			detail: `"${String(decision.disposition)}" is not a disposition the host can record. The only one is \`withdraw_inapplicable\`.`,
		}
	}
	const requested = new Set(
		decision.itemIds
			.filter((itemId): itemId is string => typeof itemId === "string" && itemId.trim().length > 0)
			.map((itemId) => itemId.trim()),
	)
	if (requested.size === 0) {
		return {
			kind: "refused",
			reason: "no_obligation_named",
			detail: "The decision names no obligation, so it authorizes nothing. Name the exact obligations to dispose of.",
		}
	}

	// THE EXACT TASK: the operator's decision binds to a LIVE ledger binding. A
	// decision for a session with no binding cannot be verified against any
	// committed state, so it authorizes nothing.
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) {
		return {
			kind: "refused",
			reason: "no_ledger_for_task",
			detail: "That task has no committed ledger binding, so there is no obligation to dispose of.",
		}
	}
	// The binding's OWN task identity is the subject. A decision that names a
	// session the binding does not belong to is a FOREIGN request.
	if (binding.taskId.trim() !== sessionId) {
		return {
			kind: "refused",
			reason: "task_identity_mismatch",
			detail: "The named task is not the task this ledger belongs to; the authority would transfer, so it is refused.",
		}
	}

	let model: TWLSnapshotJson
	try {
		model = binding.coordinator.model()
	} catch {
		return {
			kind: "refused",
			reason: "ledger_unreadable",
			detail: "The committed ledger could not be read, so no obligation was authorized.",
		}
	}
	if (model.status.kind === "terminal" || model.suspended) {
		return {
			kind: "refused",
			reason: "ledger_not_active",
			detail: "The ledger is terminal or suspended, so nothing can be authorized against it.",
		}
	}

	// THE EXACT OBLIGATIONS: every named id must be a REAL, OUTSTANDING
	// obligation of THIS task. Anything else refuses the WHOLE decision — a
	// partially applicable authorization would let an inapplicable name ride
	// along with an applicable one.
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const conditions = new Map<string, string>()
	for (const itemId of requested) {
		const item = byId.get(itemId)
		if (item === undefined) {
			return {
				kind: "refused",
				reason: `obligation_not_in_task:${itemId}`,
				detail: `"${itemId}" is not an obligation of this task, so it cannot be authorized.`,
			}
		}
		if (!WITHDRAWABLE_STATES.has(item.state)) {
			return {
				kind: "refused",
				reason: `obligation_not_outstanding:${itemId}`,
				detail: `"${itemId}" is already ${item.state}, so there is nothing left to dispose of.`,
			}
		}
		// The committed condition is part of the SUBJECT. Bind it, so a later
		// replacement reusing this id under a different condition does not
		// inherit this authority.
		conditions.set(itemId, typeof item.verificationCondition === "string" ? item.verificationCondition : "")
	}

	const engineeringRevision = binding.coordinator.engineeringRevisionValue()
	recordOperatorDispositionAuthorization({
		sessionId,
		itemIds: [...requested],
		disposition: decision.disposition,
		reason: decision.reason,
		conditions,
		engineeringRevision,
	})

	return {
		kind: "authorized",
		sessionId,
		itemIds: [...requested],
		disposition: decision.disposition,
		engineeringRevision,
	}
}
