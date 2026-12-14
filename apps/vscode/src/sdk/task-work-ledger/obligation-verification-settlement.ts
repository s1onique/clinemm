/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W3) —
 * CONNECTING AN AUTHORIZED EXECUTION TO THE INCUMBENT PER-ITEM SETTLEMENT.
 *
 * WHAT IT IS
 * ----------
 * The consumption half of the composition. It takes the PRE-EXECUTION binding
 * (W2), the run-scoped receipt the incumbent local producer minted, and the
 * working copy the host authorized, and it establishes — in this order —
 * producer authenticity, execution identity, predicate identity, subject
 * applicability, task/session identity, obligation identity, request identity,
 * outcome and absence of an earlier settlement. Only if EVERY check holds does
 * it invoke the incumbent kernel transition `consumeVerification`.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - it never manufactures a verdict: the kernel receives `host_observation`
 *     because the HOST observed a real terminal execution; it does not receive
 *     the model's assertion and it does not receive `command_exit` on trust;
 *   - it never invents a new settlement authority: the kernel transition is the
 *     SAME one the incumbent per-item verifier uses;
 *   - it never launders executable evidence into an artifact observation: the
 *     receipt's own identities are what carry the authorization;
 *   - it never re-uses a binding after the request or the subject moved.
 */

import { createHash } from "node:crypto"
import { realpathSync } from "node:fs"

import type { CommandJobManager } from "../command-job-manager"
import { TWL_ASSURANCE_EXECUTABLE_VERIFICATION, type TWLOpOutcome } from "./contracts"
import type { TaskWorkLedgerCoordinator } from "./coordinator"
import {
	consumeLocalWorkingCopyQualification,
	hasLocalQualificationCapability,
	observeLocalSourceSubject,
	runLocalWorkingCopyQualification,
	TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
	type TWLLocalQualificationReceipt,
	type TWLLocalRefusalReason,
} from "./local-working-copy-qualification"
import {
	hasObligationVerificationBindingCapability,
	resolveObligationBoundCheck,
	type TWLObligationVerificationBinding,
} from "./obligation-verification-binding"

/** Why executable evidence did NOT settle the obligation. */
export type TWLObligationSettlementRefusalReason =
	| "binding_unverified"
	| "coordinator_mismatch"
	| "receipt_unverified"
	| "receipt_not_bound"
	| "predicate_mismatch"
	| "workspace_mismatch"
	| "obligation_not_executable_required"
	| "subject_mismatch"
	| "obligation_mismatch"
	| "request_not_current"
	| "already_settled"
	| "outcome_not_pass"
	| "kernel_refused"
	| TWLLocalRefusalReason

/** The outcome of an attempt to settle one obligation from executable evidence. */
export type TWLObligationSettlementOutcome =
	| {
			readonly kind: "settled"
			readonly receiptId: string
			/**
			 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1,
			 * W2): the INCUMBENT kernel transition's own outcome, so the
			 * model-facing dispatch can report the settlement it actually
			 * obtained instead of synthesizing one.
			 */
			readonly outcome: TWLOpOutcome
	  }
	| { readonly kind: "refused"; readonly reason: TWLObligationSettlementRefusalReason; readonly detail?: string }

/** The host inputs for settlement. */
export interface TWLObligationSettlementInput {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLObligationVerificationBinding
	readonly receipt: TWLLocalQualificationReceipt
	/** The working copy the check was authorized against. */
	readonly workspaceRoot: string
}

/**
 * Settle ONE committed obligation from ONE genuine authorized execution.
 *
 * The order is load-bearing: identity before evidence, evidence before
 * applicability, applicability before the kernel transition.
 */
export async function settleObligationFromExecutableEvidence(
	input: TWLObligationSettlementInput,
): Promise<TWLObligationSettlementOutcome> {
	// (1) BINDING AUTHENTICITY: object identity, not shape.
	if (!hasObligationVerificationBindingCapability(input.binding)) {
		return { kind: "refused", reason: "binding_unverified" }
	}
	const check = resolveObligationBoundCheck(input.binding)
	if (check === null) return { kind: "refused", reason: "binding_unverified" }

	// (2) THE RECEIVING LEDGER MUST BE THE BINDING'S OWN COMMITTED LEDGER.
	let model: Record<string, unknown>
	try {
		model = input.coordinator.model() as unknown as Record<string, unknown>
	} catch {
		return { kind: "refused", reason: "coordinator_mismatch", detail: "model_unreadable" }
	}
	if (model.taskId !== input.binding.taskId || model.sessionId !== input.binding.sessionId) {
		return { kind: "refused", reason: "coordinator_mismatch" }
	}

	// (3) THE OBLIGATION AND THE REQUEST MUST STILL BE THE BOUND ONES.
	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	const item = items.find((candidate) => candidate.itemId === input.binding.itemId)
	if (item === undefined) return { kind: "refused", reason: "obligation_mismatch", detail: "item_unknown" }
	if (item.state === "verified") return { kind: "refused", reason: "already_settled", detail: input.binding.itemId }
	if (item.conditionId !== input.binding.conditionId) {
		return { kind: "refused", reason: "obligation_mismatch", detail: "condition_changed" }
	}
	// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W3):
	// THE COMMITTED OBLIGATION, NOT THE CALLER, SAYS WHICH EVIDENCE CLASS MAY
	// DISPOSE OF IT. The kernel enforces the same rule from the committed
	// assurance class; this refusal keeps the host from offering executable
	// evidence for an obligation the kernel would reject anyway.
	if (item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION) {
		return {
			kind: "refused",
			reason: "obligation_not_executable_required",
			detail: String(item.assuranceRequirement ?? "absent"),
		}
	}
	if (item.pendingRequestRevision !== input.binding.requestRevision) {
		return { kind: "refused", reason: "request_not_current", detail: String(item.pendingRequestRevision ?? "absent") }
	}

	// (4) PRODUCER AUTHENTICITY — the receipt must be this producer's own.
	const receipt = input.receipt
	if (!hasLocalQualificationCapability(receipt)) {
		return { kind: "refused", reason: "receipt_unverified", detail: "fabricated" }
	}
	if (receipt.producerIdentity !== TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY) {
		return { kind: "refused", reason: "receipt_unverified", detail: "foreign_producer" }
	}
	if (receipt.taskId !== input.binding.taskId || receipt.sessionId !== input.binding.sessionId) {
		return { kind: "refused", reason: "receipt_unverified", detail: "foreign_task" }
	}

	// (4b) THE RECEIPT MUST HAVE BEEN PRODUCED FOR THIS OBLIGATION. Without
	// this, one genuine receipt could settle ANY obligation of the same task
	// awaiting the same check.
	if (!isReceiptBoundToObligation(receipt, input.binding)) {
		return { kind: "refused", reason: "receipt_not_bound", detail: input.binding.itemId }
	}

	// (5) PREDICATE IDENTITY — id AND definition digest.
	if (
		receipt.checkId !== input.binding.predicateId ||
		receipt.checkDefinitionDigest !== input.binding.predicateDefinitionDigest
	) {
		return { kind: "refused", reason: "predicate_mismatch", detail: receipt.checkId }
	}

	// (6) EXECUTION IDENTITY — a REAL terminal invocation, not an intention.
	if (receipt.commandJobId === null || receipt.terminalState === null) {
		return { kind: "refused", reason: "receipt_unverified", detail: "never_executed" }
	}

	// (7) OUTCOME.
	if (receipt.outcome !== "pass") return { kind: "refused", reason: "outcome_not_pass", detail: receipt.outcome }

	// (8) THE RUN'S OWN POST-EXECUTION SUBJECT must be the bound subject.
	if (receipt.postSource === null || receipt.postSource.subjectDigest !== input.binding.subjectDigest) {
		return { kind: "refused", reason: "subject_mismatch", detail: "executed_on_other_subject" }
	}

	// (9) SUBJECT APPLICABILITY AT CONSUMPTION — an unobservable or advanced
	// subject is refused, never treated as unchanged.
	//
	// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W1/F3):
	// the WORKING COPY ITSELF must be the one the binding was authorized
	// against. A foreign checkout that happens to hold identical source cannot
	// consume this receipt.
	let liveWorkspaceRoot: string
	try {
		liveWorkspaceRoot = realpathSync(input.workspaceRoot)
	} catch {
		return { kind: "refused", reason: "workspace_mismatch", detail: "unobservable" }
	}
	const liveWorkspaceRootDigest = `sha256:${createHash("sha256").update(liveWorkspaceRoot).digest("hex")}`
	if (liveWorkspaceRootDigest !== input.binding.workspaceRootDigest) {
		return { kind: "refused", reason: "workspace_mismatch", detail: "foreign_workspace" }
	}
	const live = observeLocalSourceSubject(input.workspaceRoot, check.relevantPaths)
	if (
		live === null ||
		live.unsupportedIndexState !== null ||
		live.unreadableRelevantPaths.length > 0 ||
		live.unsupportedRelevantPaths.length > 0
	) {
		return { kind: "refused", reason: "subject_mismatch", detail: "subject_unobservable" }
	}
	if (live.subjectDigest !== input.binding.subjectDigest) {
		return { kind: "refused", reason: "subject_mismatch", detail: "subject_advanced" }
	}

	// (10) THE INCUMBENT RUN-SCOPED CONSUMER (identity, definition, outcome, freshness).
	const consumption = consumeLocalWorkingCopyQualification({
		receipt,
		taskId: input.binding.taskId,
		sessionId: input.binding.sessionId,
		workspaceRoot: input.workspaceRoot,
		check,
		requiredAssurance: input.binding.requiredAssurance,
	})
	if (!consumption.accepted) {
		return { kind: "refused", reason: consumption.reason, detail: consumption.detail }
	}

	// (11) THE INCUMBENT KERNEL TRANSITION — the SAME one the per-item verifier
	// uses. The host observed a real terminal execution; the model asserted
	// nothing, and the kernel still decides.
	const receiptId = `executable-evidence:${receipt.commandJobId}`
	const outcome = await input.coordinator.consumeVerification(
		input.binding.itemId,
		receiptId,
		// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W2):
		// the evidence class is EXPLICIT. The kernel accepts it only for an
		// obligation whose committed assurance class demands executed evidence,
		// so an artifact observation can never satisfy THIS obligation and this
		// receipt can never satisfy an artifact obligation.
		"executed_check",
		"verified",
		input.binding.conditionId,
		input.binding.requestRevision,
	)
	if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
		return {
			kind: "refused",
			reason: "kernel_refused",
			detail: "violation" in outcome ? outcome.violation : outcome.kind,
		}
	}
	// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3): record WHICH
	// subject and WHICH authorized predicate this settlement actually applied to.
	// The host can then tell a preserved historical fact from current authority at
	// every later progression boundary.
	APPLIED_SUBJECTS.set(
		appliedSubjectKey(input.binding.taskId, input.binding.itemId),
		Object.freeze({
			taskId: input.binding.taskId,
			itemId: input.binding.itemId,
			// DEV-03-C1 (W3): the record names the OWNING lifecycle and the ACTUAL
			// receipt, so a process-global read cannot transfer authority between
			// sessions or rest on a settlement that produced no receipt.
			sessionId: input.binding.sessionId,
			receiptId,
			// The settlement's OWN observation context, so current applicability
			// can be re-established without a coordinator-level authority.
			workspaceRoot: input.binding.workspaceRoot,
			relevantPaths: [...check.relevantPaths],
			subjectDigest: input.binding.subjectDigest,
			workspaceRootDigest: input.binding.workspaceRootDigest,
			predicateDefinitionDigest: input.binding.predicateDefinitionDigest,
		}),
	)
	return { kind: "settled", receiptId, outcome }
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03 (DEV-03, W3) — THE SUBJECT
 * A SETTLEMENT ACTUALLY APPLIED TO.
 *
 * A kernel receipt records THAT a settlement happened; it does not record which
 * subject or which authorized predicate it was about. Without that identity the
 * runtime cannot tell "this was verified" (history) from "this is verified NOW"
 * (current authority), and a superseded pass keeps authorizing new dependent
 * work.
 *
 * The decision is deliberately IN-PROCESS ONLY and never serialised:
 *
 *   - a receipt-shaped or snapshot-shaped record therefore cannot be promoted
 *     into trusted current evidence after a restart (AC-14);
 *   - an obligation with no recorded settlement subject is treated as NOT
 *     applicable and must be requalified, which is the fail-closed answer.
 */
export interface TWLAppliedEvidenceSubject {
	readonly taskId: string
	readonly itemId: string
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W3) — the
	 * OWNING session lifecycle this settlement was produced in.
	 *
	 * The registry is process-global, so without this the record for one session
	 * could be read as current authority for another that carries the same task
	 * and item identity.
	 */
	readonly sessionId: string
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-03-C1 (DEV-03-C1, W3) — the
	 * ACTUAL receipt the successful settlement was bound to.
	 *
	 * Applicability is a property of a RECEIPT, not of an item: a settlement that
	 * produced no receipt establishes nothing that later work may rely on.
	 */
	readonly receiptId: string
	/**
	 * The working copy the binding was AUTHORIZED against (its realpath).
	 *
	 * Recorded so current applicability can be re-established from the
	 * settlement's OWN observation context. A host-authorized binding produces a
	 * trusted in-process record (never serialised), and that record — not a
	 * coordinator-level authority object — is what keeps the settlement
	 * re-observable.
	 */
	readonly workspaceRoot: string
	/**
	 * The authorized check's relevant inputs, so the subject can be re-observed
	 * without a new authority being configured for this task.
	 */
	readonly relevantPaths: readonly string[]
	/** The source subject digest the settling execution was bound to. */
	readonly subjectDigest: string
	/** The working copy the binding was authorized against. */
	readonly workspaceRootDigest: string
	/** The authorized predicate definition the pass was measured against. */
	readonly predicateDefinitionDigest: string
}

const APPLIED_SUBJECTS = new Map<string, TWLAppliedEvidenceSubject>()

function appliedSubjectKey(taskId: string, itemId: string): string {
	return `${taskId}\u0000${itemId}`
}

/** The subject this task's obligation was last INDEPENDENTLY settled against. */
export function readAppliedEvidenceSubject(taskId: string, itemId: string): TWLAppliedEvidenceSubject | null {
	return APPLIED_SUBJECTS.get(appliedSubjectKey(taskId, itemId)) ?? null
}

/**
 * The receipt a binding's OWN execution produced (never serialised).
 *
 * A receipt is not obligation-bound by nature: it records a check, a task, a
 * session and a subject. Without this map, ONE genuine receipt could be offered
 * against ANY obligation of the same task that happened to await the same
 * check — authority would then be transferable between obligations. The map
 * makes the receipt obligation-bound by HOST OBJECT IDENTITY, so a receipt
 * produced for one obligation cannot settle another.
 */
const RECEIPT_BINDINGS = new WeakMap<object, TWLObligationVerificationBinding>()

/** Whether this exact receipt was produced by a run bound to this exact binding. */
export function isReceiptBoundToObligation(receipt: object, binding: TWLObligationVerificationBinding): boolean {
	return RECEIPT_BINDINGS.get(receipt) === binding
}

/**
 * Run ONE authorized obligation check and mark the resulting receipt as
 * belonging to the bound obligation.
 *
 * This is the ONLY way to obtain a receipt that can settle the obligation: the
 * producer is the incumbent one (a real child process through
 * `CommandJobManager`), and the host records which binding the execution served.
 */
export async function runBoundObligationQualification(input: {
	readonly binding: TWLObligationVerificationBinding
	readonly manager: CommandJobManager
	readonly workspaceRoot: string
}): Promise<TWLLocalQualificationReceipt> {
	const check = resolveObligationBoundCheck(input.binding)
	if (check === null) {
		throw new Error("runBoundObligationQualification: the binding carries no host authority")
	}
	const receipt = await runLocalWorkingCopyQualification({
		manager: input.manager,
		taskId: input.binding.taskId,
		sessionId: input.binding.sessionId,
		workspaceRoot: input.workspaceRoot,
		check,
	})
	RECEIPT_BINDINGS.set(receipt, input.binding)
	return receipt
}
