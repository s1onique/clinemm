/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-AUTHORITY-INTEGRATION-01 (LQAI-01, W3) —
 * THE COMMITTED-REQUIREMENT BINDING FOR A LOCAL WORKING-COPY CHECK.
 *
 * WHAT IT IS
 * ----------
 * The seam that ties ONE host-authorized local check to ONE task's COMMITTED
 * executable-qualification requirement:
 *
 *   committed kernel model (requirement = executable_qualification_required)
 *     + host-authorized check definition (in-process capability)
 *       -> a frozen, capability-marked binding
 *
 * WHY IT IS A SEPARATE MODULE
 * ---------------------------
 * `local-working-copy-qualification.ts` deliberately imports neither the
 * coordinator nor the Elm bridge: it is a pure observation/producer module and
 * its conservation witnesses assert that. The AUTHORITY decision — "may THIS
 * check serve THIS task's committed requirement?" — is host-level policy over
 * the committed model, so it lives here instead of widening that module.
 *
 * WHAT IT CANNOT DO
 * -----------------
 *   - it cannot CREATE a requirement: the requirement is READ from the
 *     committed kernel model, which only task admission can establish;
 *   - it cannot accept a model-supplied executable, argv or working directory:
 *     the check must carry the host's in-process capability;
 *   - it cannot satisfy anything: a binding is a PREMISE for consumption (W4),
 *     never a qualification credit;
 *   - it is not reachable from the model-facing ledger tool.
 */

import { createHash } from "node:crypto"

import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "./contracts"
import type { TaskWorkLedgerCoordinator } from "./coordinator"
import {
	consumeLocalWorkingCopyQualification,
	hasAuthorizedLocalCheckCapability,
	observeLocalSourceSubject,
	TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
	TWL_LOCAL_QUALIFICATION_SCHEME,
	type TWLAuthorizedLocalCheck,
	type TWLLocalAssuranceRequirement,
	type TWLLocalQualificationReceipt,
	type TWLLocalRefusalReason,
} from "./local-working-copy-qualification"

/** The binding scheme. Bumping it invalidates every earlier binding. */
export const TWL_LOCAL_QUALIFICATION_BINDING_SCHEME = "lqai01.local-qualification-binding.v1"

/** Why a binding attempt was refused. */
export type TWLLocalBindingRefusalReason =
	| "requirement_not_executable"
	| "check_not_authorized"
	| "session_mismatch"
	| "task_mismatch"
	| "workspace_mismatch"
	| "model_unreadable"

/**
 * A host-authorized binding of one local check to one committed requirement.
 *
 * Every field is host data: the committed kernel model and the
 * host-authorized check definition. `workspace_mismatch` exists in the refusal
 * union because a consumer compares a binding against the submission's own
 * workspace; the binder itself never rewrites it.
 */
export interface TWLLocalQualificationBinding {
	readonly scheme: string
	readonly taskId: string
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly checkId: string
	readonly checkDefinitionDigest: string
	/** The committed requirement the binding is tied to. */
	readonly requirement: typeof TWL_QUALIFICATION_EXECUTABLE_REQUIRED
	/** The check's own receipt scheme, so a stale check cannot bind. */
	readonly checkScheme: string
	readonly bindingDigest: string
}

/** In-process host authority over bindings (never serialised). */
const BINDINGS = new WeakSet<object>()

/** The host-authorized check a binding was created for (never serialised). */
const BOUND_CHECKS = new WeakMap<object, TWLAuthorizedLocalCheck>()

/** Whether this exact object carries host binding authority. */
export function hasLocalQualificationBindingCapability(binding: object): boolean {
	return BINDINGS.has(binding)
}

/**
 * The host-authorized check a binding was created for.
 *
 * The check definition is NOT stored on the binding object: it stays in this
 * host-side map, so a bound-check lookup cannot be satisfied by a look-alike
 * binding or by a model-authored definition.
 */
/**
 * The host-authorized check a binding was created for.
 *
 * The check definition is NOT stored on the binding object: it stays in this
 * host-side map, so a bound-check lookup cannot be satisfied by a look-alike
 * binding or by a model-authored definition.
 */
export function resolveBoundLocalCheck(binding: TWLLocalQualificationBinding): TWLAuthorizedLocalCheck | null {
	if (!BINDINGS.has(binding)) return null
	return BOUND_CHECKS.get(binding) ?? null
}

/** The inputs a host supplies to bind a local check. */
export interface TWLLocalQualificationBindingInput {
	/** The coordinator that owns the COMMITTED kernel model. */
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly taskId: string
	readonly sessionId: string
	/** The incumbent working copy the check was authorized against. */
	readonly workspaceRoot: string
	/** The host-authorized check definition. */
	readonly check: TWLAuthorizedLocalCheck
}

/** The outcome of binding. */
export type TWLLocalQualificationBindingOutcome =
	| { readonly kind: "bound"; readonly binding: TWLLocalQualificationBinding }
	| { readonly kind: "refused"; readonly reason: TWLLocalBindingRefusalReason; readonly detail?: string }

/**
 * Bind one host-authorized local check to the task's COMMITTED requirement.
 *
 * Every check can only REMOVE authority. The requirement is read from the
 * committed model and is never supplied by a caller, so an ordinary task is
 * refused rather than silently acquiring a qualification obligation.
 */
export function bindLocalQualificationToCommittedRequirement(
	input: TWLLocalQualificationBindingInput,
): TWLLocalQualificationBindingOutcome {
	let model: Record<string, unknown>
	try {
		model = input.coordinator.model() as unknown as Record<string, unknown>
	} catch {
		return { kind: "refused", reason: "model_unreadable" }
	}

	// THE REQUIREMENT MUST ALREADY BE IN FORCE IN THE COMMITTED MODEL. A binding
	// never establishes one, and an ordinary task keeps `not_required`.
	if (model.qualificationRequirement !== TWL_QUALIFICATION_EXECUTABLE_REQUIRED) {
		return {
			kind: "refused",
			reason: "requirement_not_executable",
			detail: typeof model.qualificationRequirement === "string" ? model.qualificationRequirement : "absent",
		}
	}

	// THE LEDGER'S OWN IDENTITY must be the task and session the binding names.
	if (model.sessionId !== input.sessionId) {
		return { kind: "refused", reason: "session_mismatch", detail: String(model.sessionId ?? "") }
	}
	if (model.taskId !== input.taskId) {
		return { kind: "refused", reason: "task_mismatch", detail: String(model.taskId ?? "") }
	}

	// THE CHECK MUST CARRY HOST AUTHORITY. A model-authored look-alike carries
	// no capability, so no executable, argv or working directory can enter the
	// qualification path through this seam.
	if (!hasAuthorizedLocalCheckCapability(input.check)) {
		return { kind: "refused", reason: "check_not_authorized" }
	}

	const bindingDigest = `sha256:${createHash("sha256")
		.update(
			JSON.stringify({
				scheme: TWL_LOCAL_QUALIFICATION_BINDING_SCHEME,
				taskId: input.taskId,
				sessionId: input.sessionId,
				workspaceRoot: input.workspaceRoot,
				checkId: input.check.checkId,
				checkDefinitionDigest: input.check.definitionDigest,
				requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				checkScheme: TWL_LOCAL_QUALIFICATION_SCHEME,
			}),
		)
		.digest("hex")}`

	const binding: TWLLocalQualificationBinding = Object.freeze({
		scheme: TWL_LOCAL_QUALIFICATION_BINDING_SCHEME,
		taskId: input.taskId,
		sessionId: input.sessionId,
		workspaceRoot: input.workspaceRoot,
		checkId: input.check.checkId,
		checkDefinitionDigest: input.check.definitionDigest,
		requirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		checkScheme: TWL_LOCAL_QUALIFICATION_SCHEME,
		bindingDigest,
	})
	BINDINGS.add(binding)
	BOUND_CHECKS.set(binding, input.check)
	return { kind: "bound", binding }
}

/** The inputs a host supplies to consume a bound local receipt. */
export interface TWLLocalQualificationConsumptionRequest {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLLocalQualificationBinding
	/** The run-scoped receipt the local producer minted. */
	readonly receipt: TWLLocalQualificationReceipt
	readonly workspaceRoot: string
	/**
	 * The assurance the consuming contract demands. A contract that requires
	 * ISOLATED committed-subject execution is REFUSED rather than silently
	 * satisfied by local evidence.
	 */
	readonly requiredAssurance?: TWLLocalAssuranceRequirement
}

/** Why a consumption produced no qualification. */
export type TWLLocalConsumptionRefusalReason =
	| "binding_unverified"
	| "workspace_mismatch"
	| "receipt_incomplete"
	| "kernel_refused"
	| TWLLocalRefusalReason

/** The outcome of consuming one bound local receipt. */
export type TWLLocalQualificationConsumptionOutcome =
	| { readonly kind: "accepted"; readonly qualificationStatus: "satisfied" }
	| { readonly kind: "refused"; readonly reason: TWLLocalConsumptionRefusalReason; readonly detail?: string }

/** The outcome of a staleness revocation check. */
export interface TWLLocalQualificationRevocation {
	/** Whether the recorded authority was withdrawn because it no longer applies. */
	readonly revoked: boolean
	/** Why it was withdrawn, or why it was kept. */
	readonly reason: "subject_advanced" | "still_applicable" | "revocation_refused" | "source_unavailable"
}

/**
 * WITHDRAW a recorded local qualification whose subject has ADVANCED.
 *
 * The kernel records the authority an invocation established; a later edit or
 * commit does not retract it by itself. This is the host-side applicability
 * re-check, mirroring the incumbent isolated path: if the LIVE subject is no
 * longer the subject the pass applied to, the CURRENT authority is cleared
 * (the historical record is conserved) so completion is refused again.
 */
export async function revokeStaleBoundLocalQualification(input: {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLLocalQualificationBinding
	readonly receipt: TWLLocalQualificationReceipt
}): Promise<TWLLocalQualificationRevocation> {
	const check = resolveBoundLocalCheck(input.binding)
	if (check === null || !hasLocalQualificationBindingCapability(input.binding)) {
		return Object.freeze({ revoked: false, reason: "still_applicable" })
	}
	const recorded = input.receipt.postSource
	if (recorded === null) return Object.freeze({ revoked: false, reason: "source_unavailable" })

	const current = observeLocalSourceSubject(input.binding.workspaceRoot, check.relevantPaths)
	if (current === null) return Object.freeze({ revoked: false, reason: "source_unavailable" })
	if (current.subjectDigest === recorded.subjectDigest) {
		return Object.freeze({ revoked: false, reason: "still_applicable" })
	}

	const outcome = await input.coordinator.invalidateQualificationEvidence("local_subject_advanced")
	if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
		return Object.freeze({ revoked: false, reason: "revocation_refused" })
	}
	return Object.freeze({ revoked: true, reason: "subject_advanced" })
}

/**
 * Consume ONE genuine local pass receipt through the INCUMBENT completion
 * authority.
 *
 * The receipt must be authentic (this module's producer minted it), bound to
 * this task, this session, this workspace and this check, and FRESH against
 * the live source. Only then is it handed to the SAME kernel transition the
 * isolated producer uses (`record_qualification_evidence`), so the kernel
 * remains the only authority that can call a task qualified.
 *
 * NO new completion authority is introduced: a refusal here leaves the kernel
 * status exactly as it was, and the kernel's own
 * `qualificationStatusFor`/`evaluate_completion` decision is unchanged.
 */
export async function consumeBoundLocalQualification(
	request: TWLLocalQualificationConsumptionRequest,
): Promise<TWLLocalQualificationConsumptionOutcome> {
	// BINDING AUTHENTICITY: object identity, not shape.
	if (!hasLocalQualificationBindingCapability(request.binding)) {
		return { kind: "refused", reason: "binding_unverified" }
	}
	const check = resolveBoundLocalCheck(request.binding)
	if (check === null) {
		return { kind: "refused", reason: "binding_unverified" }
	}
	if (request.binding.workspaceRoot !== request.workspaceRoot) {
		return { kind: "refused", reason: "workspace_mismatch", detail: request.binding.workspaceRoot }
	}

	// RUN-SCOPED APPLICABILITY, through the incumbent local consumer: identity,
	// definition, outcome and freshness against the LIVE source.
	const consumption = consumeLocalWorkingCopyQualification({
		receipt: request.receipt,
		taskId: request.binding.taskId,
		sessionId: request.binding.sessionId,
		workspaceRoot: request.binding.workspaceRoot,
		check,
		requiredAssurance: request.requiredAssurance ?? "LOCAL_ENGINEERING_CHECK",
	})
	if (!consumption.accepted) {
		return { kind: "refused", reason: consumption.reason, detail: consumption.detail }
	}

	// THE EVIDENCE MUST NAME THE INVOCATION AND THE SUBJECT IT APPLIED TO.
	const receipt = request.receipt
	if (receipt.postSource === null || receipt.commandJobId === null) {
		return { kind: "refused", reason: "receipt_incomplete" }
	}

	// THE SAME KERNEL TRANSITION THE ISOLATED PRODUCER USES. The host has
	// already established applicability; the kernel records it and recomputes
	// the qualification status from the CURRENT authority.
	const outcome = await request.coordinator.recordQualificationEvidence({
		predicateId: check.checkId,
		predicateDefinitionDigest: check.definitionDigest,
		subjectDigest: receipt.postSource.subjectDigest,
		// A local working-copy check has no oracle fixture; the field names the
		// assurance scope so the record stays distinguishable.
		oracleDigest: "local-working-copy",
		invocationId: receipt.commandJobId,
		producerIdentity: TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
		outcome: "pass",
	})
	if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
		return {
			kind: "refused",
			reason: "kernel_refused",
			detail: "violation" in outcome ? outcome.violation : outcome.kind,
		}
	}
	return { kind: "accepted", qualificationStatus: "satisfied" }
}
