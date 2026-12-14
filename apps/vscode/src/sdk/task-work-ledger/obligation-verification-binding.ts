/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02 (DEV-02, W2) —
 * THE HOST-OWNED OBLIGATION VERIFICATION BINDING.
 *
 * WHAT IT IS
 * ----------
 * The missing PRE-EXECUTION identity: it ties ONE host-authorized executable
 * check to ONE COMMITTED engineering obligation and to ONE OUTSTANDING
 * verification request, and records the SOURCE SUBJECT the execution will be
 * run against.
 *
 *   committed kernel item (conditionId + pendingRequestRevision)
 *     + host-authorized check (in-process capability)
 *       + observed source subject
 *         -> a frozen, capability-marked obligation binding
 *
 * WHY IT MUST EXIST BEFORE EXECUTION
 * ----------------------------------
 * Attaching an item id to an already-produced task-level receipt would
 * MANUFACTURE obligation-specific authority after the fact. The binding is
 * therefore established from the committed model BEFORE the check runs, and
 * every field it carries is host data:
 *
 *   - the obligation identity (`itemId`) and the authorized condition identity
 *     (`conditionId`) are READ from the committed kernel model;
 *   - the request identity (`requestRevision`) is the kernel's own
 *     `pendingRequestRevision`, so a superseded or absent request cannot bind;
 *   - the predicate identity is the host-authorized check's id AND definition
 *     digest, so a substituted check cannot bind;
 *   - the subject identity is the OBSERVED source digest of a SUPPORTED subject,
 *     so an unsupported or unobservable working copy is refused rather than
 *     assumed unchanged.
 *
 * WHAT IT CANNOT DO
 * -----------------
 *   - it cannot request verification, settle an item or grant any credit: a
 *     binding is a PREMISE for consumption (W3), never a qualification;
 *   - it cannot accept a model-supplied item, condition, executable or verdict;
 *   - it cannot claim freshness: it records the subject observed at bind time,
 *     and the consumer re-observes before settlement;
 *   - it is not reachable from the model-facing ledger tool.
 */

import { createHash } from "node:crypto"
import { realpathSync } from "node:fs"

import type { CommandJobManager } from "../command-job-manager"
import { TWL_ASSURANCE_EXECUTABLE_VERIFICATION } from "./contracts"
import type { TaskWorkLedgerCoordinator } from "./coordinator"
import {
	hasAuthorizedLocalCheckCapability,
	observeLocalSourceSubject,
	type TWLAuthorizedLocalCheck,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"

/** The binding scheme. Bumping it invalidates every earlier binding. */
export const TWL_OBLIGATION_VERIFICATION_BINDING_SCHEME = "dev02.obligation-verification-binding.v1"

/** Why an obligation binding attempt was refused. */
export type TWLObligationBindingRefusalReason =
	| "model_unreadable"
	| "task_mismatch"
	| "session_mismatch"
	| "item_unknown"
	| "condition_absent"
	| "no_outstanding_request"
	| "check_not_authorized"
	| "assurance_mismatch"
	| "subject_unobservable"
	| "subject_unsupported"

/**
 * A host-owned binding of one authorized check to one committed obligation.
 * Every field is host data read at bind time; nothing here is caller-chosen
 * except WHICH committed obligation the host intends to qualify.
 */
export interface TWLObligationVerificationBinding {
	readonly scheme: string
	readonly taskId: string
	readonly sessionId: string
	readonly itemId: string
	/** The kernel-derived identity of the item's authorized condition. */
	readonly conditionId: string
	/** The kernel's own outstanding request identity. */
	readonly requestRevision: number
	readonly predicateId: string
	readonly predicateDefinitionDigest: string
	/** The source subject observed at bind time (before execution). */
	readonly subjectDigest: string
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W1,
	 * F3): THE WORKING COPY THIS BINDING WAS AUTHORIZED AGAINST.
	 *
	 * A subject digest alone says "some source", not "THIS subject in THIS
	 * workspace". Without the root identity a foreign working copy that
	 * happens to hold identical source could consume the receipt, and a
	 * different checkout could be presented at settlement time.
	 */
	readonly workspaceRoot: string
	readonly workspaceRootDigest: string
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	readonly bindingDigest: string
}

/** In-process host authority over obligation bindings (never serialised). */
const BINDINGS = new WeakSet<object>()

/** The authorized check a binding was created for (never serialised). */
const BOUND_CHECKS = new WeakMap<object, TWLAuthorizedLocalCheck>()

/** Whether this exact object carries host binding authority. */
export function hasObligationVerificationBindingCapability(binding: object): boolean {
	return BINDINGS.has(binding)
}

/**
 * The authorized check a binding was created for.
 *
 * The check stays in this host-side map, so a look-alike binding carrying the
 * right digests still resolves to NO check and cannot authorize execution.
 */
export function resolveObligationBoundCheck(binding: TWLObligationVerificationBinding): TWLAuthorizedLocalCheck | null {
	if (!BINDINGS.has(binding)) return null
	return BOUND_CHECKS.get(binding) ?? null
}

/** The inputs the host supplies to bind an obligation verification. */
export interface TWLObligationVerificationBindingInput {
	/** The coordinator that owns the COMMITTED kernel model. */
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly taskId: string
	readonly sessionId: string
	/** The committed obligation the host intends to qualify. */
	readonly itemId: string
	/** The incumbent working copy the check was authorized against. */
	readonly workspaceRoot: string
	readonly check: TWLAuthorizedLocalCheck
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W3/F4).
	 *
	 * A caller MAY restate the assurance class, but it can never CHOOSE it: the
	 * authoritative class is read from the COMMITTED obligation below, and a
	 * restatement that disagrees is refused. A local working-copy observation
	 * can only ever establish `LOCAL_ENGINEERING_CHECK`, so the only admissible
	 * restatement is that one — anything stronger is a caller claiming a class
	 * the evidence cannot carry.
	 */
	readonly requiredAssurance?: TWLLocalAssuranceRequirement
}

/**
 * Bind one host-authorized executable check to one committed obligation and one
 * outstanding verification request, BEFORE execution.
 *
 * Every refusal is fail-closed: no partial binding is minted, so a caller that
 * ignored a refusal would still have no capability-marked object to consume.
 */
export function bindObligationVerification(input: TWLObligationVerificationBindingInput): TWLObligationBindingOutcome {
	let model: Record<string, unknown>
	try {
		model = input.coordinator.model() as unknown as Record<string, unknown>
	} catch {
		return { kind: "refused", reason: "model_unreadable" }
	}

	// THE RECEIVING LEDGER MUST BE THE TASK AND SESSION THE BINDING NAMES.
	if (model.sessionId !== input.sessionId) {
		return { kind: "refused", reason: "session_mismatch", detail: String(model.sessionId ?? "") }
	}
	if (model.taskId !== input.taskId) {
		return { kind: "refused", reason: "task_mismatch", detail: String(model.taskId ?? "") }
	}

	const items = Array.isArray(model.items) ? (model.items as Array<Record<string, unknown>>) : []
	const item = items.find((candidate) => candidate.itemId === input.itemId)
	if (item === undefined) {
		return { kind: "refused", reason: "item_unknown", detail: input.itemId }
	}

	// THE AUTHORIZED CONDITION IDENTITY comes from the committed model.
	const conditionId = typeof item.conditionId === "string" ? item.conditionId : ""
	const conditionText = typeof item.verificationCondition === "string" ? item.verificationCondition.trim() : ""
	if (conditionId.length === 0 || conditionText.length === 0) {
		return { kind: "refused", reason: "condition_absent", detail: input.itemId }
	}

	// THE REQUEST MUST ALREADY BE COMMITTED. A binding never creates a request,
	// so an absent or superseded request cannot bind.
	const requestRevision = typeof item.pendingRequestRevision === "number" ? item.pendingRequestRevision : null
	if (requestRevision === null) {
		return { kind: "refused", reason: "no_outstanding_request", detail: input.itemId }
	}

	// THE CHECK MUST CARRY HOST AUTHORITY.
	if (!hasAuthorizedLocalCheckCapability(input.check)) {
		return { kind: "refused", reason: "check_not_authorized" }
	}

	// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W3/F4)
	//
	// THE ASSURANCE IS READ FROM THE COMMITTED OBLIGATION, NOT FROM AN ARGUMENT.
	//
	// In the predecessor the caller SUPPLIED `requiredAssurance`, so the
	// settlement premise was whatever the caller asserted rather than what the
	// committed obligation actually demands. A local working-copy observation
	// can only ever establish `LOCAL_ENGINEERING_CHECK`, so this seam refuses an
	// obligation that does not carry the executable class at all — the class
	// itself comes from the kernel's committed model.
	if (item.assuranceRequirement !== TWL_ASSURANCE_EXECUTABLE_VERIFICATION) {
		return {
			kind: "refused",
			reason: "assurance_mismatch",
			detail: `committed_assurance:${String(item.assuranceRequirement ?? "absent")}`,
		}
	}
	const requiredAssurance: TWLLocalAssuranceRequirement = "LOCAL_ENGINEERING_CHECK"
	// A caller's RESTATEMENT cannot widen the class the evidence carries.
	if (input.requiredAssurance !== undefined && input.requiredAssurance !== requiredAssurance) {
		return { kind: "refused", reason: "assurance_mismatch", detail: input.requiredAssurance }
	}

	// ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-02-C1 (DEV-02-C1, W1/F3)
	//
	// THE WORKING COPY IS PART OF THE BINDING IDENTITY. A subject digest says
	// "some source"; the root identity says WHICH working copy. A workspace that
	// cannot be resolved is refused rather than treated as the requested one.
	let workspaceRoot: string
	try {
		workspaceRoot = realpathSync(input.workspaceRoot)
	} catch {
		return { kind: "refused", reason: "subject_unobservable" }
	}
	const workspaceRootDigest = `sha256:${createHash("sha256").update(workspaceRoot).digest("hex")}`

	// THE SUBJECT MUST BE OBSERVABLE AND SUPPORTED. An unsupported index state
	// or an unreadable/symlinked relevant input is refused, never assumed.
	const subject = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	if (subject === null) return { kind: "refused", reason: "subject_unobservable" }
	if (
		subject.unsupportedIndexState !== null ||
		subject.unreadableRelevantPaths.length > 0 ||
		subject.unsupportedRelevantPaths.length > 0
	) {
		return {
			kind: "refused",
			reason: "subject_unsupported",
			detail: subject.unsupportedIndexState ?? "relevant_input_unobservable",
		}
	}

	const bindingDigest = `sha256:${createHash("sha256")
		.update(
			JSON.stringify({
				scheme: TWL_OBLIGATION_VERIFICATION_BINDING_SCHEME,
				taskId: input.taskId,
				sessionId: input.sessionId,
				itemId: input.itemId,
				conditionId,
				requestRevision,
				predicateId: input.check.checkId,
				predicateDefinitionDigest: input.check.definitionDigest,
				subjectDigest: subject.subjectDigest,
				workspaceRootDigest,
				requiredAssurance,
			}),
		)
		.digest("hex")}`

	const binding: TWLObligationVerificationBinding = Object.freeze({
		scheme: TWL_OBLIGATION_VERIFICATION_BINDING_SCHEME,
		taskId: input.taskId,
		sessionId: input.sessionId,
		itemId: input.itemId,
		conditionId,
		requestRevision,
		predicateId: input.check.checkId,
		predicateDefinitionDigest: input.check.definitionDigest,
		subjectDigest: subject.subjectDigest,
		workspaceRoot,
		workspaceRootDigest,
		requiredAssurance,
		bindingDigest,
	})
	BINDINGS.add(binding)
	BOUND_CHECKS.set(binding, input.check)
	return { kind: "bound", binding }
}

/** The outcome of binding an obligation verification. */
export type TWLObligationBindingOutcome =
	| { readonly kind: "bound"; readonly binding: TWLObligationVerificationBinding }
	| { readonly kind: "refused"; readonly reason: TWLObligationBindingRefusalReason; readonly detail?: string }
