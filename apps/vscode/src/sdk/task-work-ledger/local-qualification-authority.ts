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
	TWL_LOCAL_QUALIFICATION_ASSURANCE,
	TWL_LOCAL_QUALIFICATION_ORACLE,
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
	/**
	 * The assurance the HOST-AUTHORIZED TASK CONTRACT demands (F03).
	 *
	 * It is captured at binding time from the host's own contract, so a
	 * consumer can never choose a weaker assurance: the receipt consumer reads
	 * this field and has no way to substitute another one.
	 */
	readonly requiredAssurance: TWLLocalAssuranceRequirement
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

/**
 * The COMMITTED identity of a coordinator's ledger, or `null` when it cannot
 * be read.
 *
 * This is the correlation primitive the receipt consumer uses (F01): the
 * authority being transferred must land on the ledger whose committed task and
 * session the binding names. An unreadable model is NOT a match.
 */
function observeCommittedIdentity(
	coordinator: TaskWorkLedgerCoordinator,
): { readonly taskId: string; readonly sessionId: string } | null {
	let model: Record<string, unknown>
	try {
		model = coordinator.model() as unknown as Record<string, unknown>
	} catch {
		return null
	}
	const taskId = typeof model.taskId === "string" ? model.taskId : null
	const sessionId = typeof model.sessionId === "string" ? model.sessionId : null
	if (taskId === null || sessionId === null) return null
	return { taskId, sessionId }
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
	/**
	 * The assurance the HOST-AUTHORIZED TASK CONTRACT demands (F03).
	 *
	 * It is part of the contract the host admitted the task under, so it is
	 * captured HERE and carried on the binding. The receipt consumer has no
	 * parameter through which it could ask for a weaker class.
	 */
	readonly requiredAssurance: TWLLocalAssuranceRequirement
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
				requiredAssurance: input.requiredAssurance,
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
		requiredAssurance: input.requiredAssurance,
		checkScheme: TWL_LOCAL_QUALIFICATION_SCHEME,
		bindingDigest,
	})
	BINDINGS.add(binding)
	BOUND_CHECKS.set(binding, input.check)
	return { kind: "bound", binding }
}

/** The inputs a host supplies to consume a bound local receipt. */
export interface TWLLocalQualificationConsumptionRequest {
	/**
	 * The coordinator that will RECEIVE the qualification authority.
	 *
	 * It must be the binding's own committed ledger: the consumer verifies its
	 * committed task and session identity before transferring authority (F01).
	 */
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLLocalQualificationBinding
	/** The run-scoped receipt the local producer minted. */
	readonly receipt: TWLLocalQualificationReceipt
}

/** Why a consumption produced no qualification. */
export type TWLLocalConsumptionRefusalReason =
	| "binding_unverified"
	| "coordinator_mismatch"
	| "workspace_mismatch"
	| "receipt_incomplete"
	| "kernel_refused"
	| TWLLocalRefusalReason

/** The outcome of consuming one bound local receipt. */
export type TWLLocalQualificationConsumptionOutcome =
	| { readonly kind: "accepted"; readonly qualificationStatus: "satisfied" }
	| { readonly kind: "refused"; readonly reason: TWLLocalConsumptionRefusalReason; readonly detail?: string }

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * W1) — IS THIS UNSUCCESSFUL QUALIFICATION OUTCOME ONE A LOCAL ENGINEERING
 * REPAIR CAN LAWFULLY ADDRESS?
 *
 * THE DEFECT THIS CLASSIFIES AWAY
 * -------------------------------
 * The predecessor recorded the bounded repair obligation after ANY unsuccessful
 * receipt consumption. That collapsed materially different outcomes into one
 * work-admission signal, so a missing Bun executable, an assurance downgrade
 * refusal, a foreign-session receipt or a kernel refusal would each have
 * authorized SOURCE-REPAIR work that no source repair can discharge. An
 * admission exception was therefore being granted without an outcome
 * discriminator.
 *
 * WHAT THIS IS, AND WHAT IT IS NOT
 * --------------------------------
 * A HOST CLASSIFICATION of the host's OWN two observations: the receipt the
 * host executed, and the reason the host's consumer refused it. It grants
 * nothing by itself — it decides only whether the bounded repair signal may be
 * RECORDED. The signal is still cleared by a fresh ACCEPTED qualification and
 * by binding disposal, and it still grants NO completion credit: the kernel
 * decides completion and the gate re-executes the check.
 *
 * EXACTLY TWO CLASSES ARE REPAIRABLE, DELIBERATELY NARROW:
 *   - `authorized_check_failed` — the authorized check ACTUALLY RAN to a
 *     TERMINAL NON-PASS result (`outcome: "fail"` carrying a real terminal
 *     state and an exit status). The implementation is wrong, so changing the
 *     implementation is the repair.
 *   - `tracked_source_dirty` — the subject could not be evaluated at all
 *     because tracked source is dirty, which an AUTHORIZED COMMIT settles.
 * Every other outcome is classified with the reason it is NOT locally
 * repairable, so it can never acquire repair admission.
 */
export type TWLLocalRepairEligibility =
	| {
			readonly repairable: true
			readonly cause: "authorized_check_failed" | "tracked_source_dirty"
	  }
	| { readonly repairable: false; readonly cause: TWLNonRepairableQualificationCause }

/** Why an unsuccessful qualification is NOT addressable by local repair. */
export type TWLNonRepairableQualificationCause =
	/** No authorized check could run at all (capability, assurance, binding). */
	| "qualification_unauthorized"
	/** The check could not be EXECUTED (substrate, start, observation, running). */
	| "qualification_unavailable"
	/** The SUBJECT could not be observed as a supported tracked tree. */
	| "qualification_subject_unobservable"
	/** The receipt does not belong to this task / session / workspace. */
	| "qualification_identity_mismatch"
	/** The receiving kernel refused the authority transfer. */
	| "qualification_kernel_refused"
	/** The subject moved under the observation; a repair is not what settles it. */
	| "qualification_subject_moved"
	/** A non-pass outcome that is not a defect (timeout, cancel, invalidation). */
	| "qualification_not_repairable_outcome"

/**
 * Classify whether one unsuccessful consumption owes a LOCAL ENGINEERING REPAIR.
 *
 * Both admitted classes require a POSITIVE host observation. None of the
 * refused cases falls through to `repairable: true`.
 */
export function classifyLocalQualificationRepairEligibility(input: {
	readonly receipt: TWLLocalQualificationReceipt
	readonly reason: TWLLocalConsumptionRefusalReason
}): TWLLocalRepairEligibility {
	const { receipt, reason } = input

	// A DIRTY SUBJECT IS SETTLED BY AN AUTHORIZED COMMIT, not by a check rerun.
	if (reason === "tracked_source_dirty") {
		return { repairable: true, cause: "tracked_source_dirty" }
	}

	// A REAL FAILURE REQUIRES BOTH FACTS: the consumer refused the OUTCOME
	// itself, and the producer observed a TERMINAL non-pass carrying an exit
	// status. A timeout, a cancellation, an unavailable substrate or an
	// invalidated receipt is NOT a failing check and must not authorize source
	// repair.
	if (reason === "outcome_not_pass") {
		if (receipt.outcome === "fail" && receipt.terminalState !== null && typeof receipt.exitCode === "number") {
			return { repairable: true, cause: "authorized_check_failed" }
		}
		return { repairable: false, cause: "qualification_not_repairable_outcome" }
	}

	switch (reason) {
		case "check_not_authorized":
		case "assurance_downgrade_refused":
		case "check_mismatch":
		case "definition_mismatch":
		case "binding_unverified":
		case "coordinator_mismatch":
		case "receipt_unverified":
			return { repairable: false, cause: "qualification_unauthorized" }
		case "source_unavailable":
		case "invocation_start_failed":
		case "execution_substrate_failed":
		case "terminal_observation_unavailable":
		case "invocation_still_running":
			return { repairable: false, cause: "qualification_unavailable" }
		case "unsupported_index_state":
		case "relevant_source_unreadable":
		case "relevant_source_unsupported":
		case "cwd_outside_workspace":
			return { repairable: false, cause: "qualification_subject_unobservable" }
		case "task_mismatch":
		case "session_mismatch":
		case "workspace_mismatch":
			return { repairable: false, cause: "qualification_identity_mismatch" }
		case "kernel_refused":
			return { repairable: false, cause: "qualification_kernel_refused" }
		case "stale_source":
		case "source_changed_during_execution":
			return { repairable: false, cause: "qualification_subject_moved" }
		default:
			return { repairable: false, cause: "qualification_not_repairable_outcome" }
	}
}

/** The outcome of a staleness revocation check. */
export interface TWLLocalQualificationRevocation {
	/** Whether the recorded authority was withdrawn because it no longer applies. */
	readonly revoked: boolean
	/** Why it was withdrawn, or why it was kept. */
	readonly reason:
		| "subject_advanced"
		| "still_applicable"
		| "revocation_refused"
		| "source_unavailable"
		// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01,
		// W1): the recorded authority did not satisfy the COMPLETE currently
		// authorized contract (identity, definition, assurance, scope or
		// lifecycle), so it was withdrawn instead of being reused.
		| "inapplicable"
}

/**
 * WITHDRAW a recorded local qualification that can no longer be justified.
 *
 * The kernel records the authority an invocation established; a later edit or
 * commit does not retract it by itself. This is the host-side applicability
 * re-check, mirroring the incumbent isolated path: if the LIVE subject is no
 * longer the subject the pass applied to, the CURRENT authority is cleared (the
 * historical record is conserved) so completion is refused again.
 *
 * AN INABILITY TO ESTABLISH FRESHNESS IS NOT EVIDENCE OF FRESHNESS (F02).
 * An unavailable, unreadable or unsupported source therefore WITHDRAWS the
 * authority exactly like an advanced subject does. Only a source that can be
 * positively observed to equal the recorded subject keeps the credit, and a
 * withdrawal that the kernel refuses, or that throws, is reported as
 * `revocation_refused` so the completion gate can fail closed on it.
 *
 * The recorded subject digest comes from the COMMITTED AUTHORITY
 * (`qualificationAuthority.subjectDigest`), not from an in-memory receipt, so
 * the re-check also works after a restart.
 */
export async function revokeStaleBoundLocalQualification(input: {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLLocalQualificationBinding
	/** The subject digest the kernel recorded for the authority under re-check. */
	readonly recordedSubjectDigest: string | null
}): Promise<TWLLocalQualificationRevocation> {
	const check = resolveBoundLocalCheck(input.binding)
	if (check === null || !hasLocalQualificationBindingCapability(input.binding)) {
		return Object.freeze({ revoked: false, reason: "still_applicable" })
	}
	if (input.recordedSubjectDigest === null) {
		return withdrawBoundLocalQualification(input, "local_source_unavailable")
	}

	const current = observeLocalSourceSubject(input.binding.workspaceRoot, check.relevantPaths)
	// AN UNOBSERVABLE SOURCE WITHDRAWS THE CREDIT.
	if (current === null) return withdrawBoundLocalQualification(input, "local_source_unavailable")
	if (
		current.unsupportedIndexState !== null ||
		current.unreadableRelevantPaths.length > 0 ||
		current.unsupportedRelevantPaths.length > 0
	) {
		return withdrawBoundLocalQualification(input, "local_source_unobservable")
	}
	if (current.subjectDigest === input.recordedSubjectDigest) {
		return Object.freeze({ revoked: false, reason: "still_applicable" })
	}
	return withdrawBoundLocalQualification(input, "local_subject_advanced")
}

/**
 * Withdraw the current authority through the kernel's OWN invalidation
 * transition. A refusal, a failed commit or a thrown error is never swallowed:
 * it is reported as `revocation_refused`, and the completion gate denies
 * completion on it.
 */
async function withdrawBoundLocalQualification(
	input: {
		readonly coordinator: TaskWorkLedgerCoordinator
		readonly binding: TWLLocalQualificationBinding
	},
	cause:
		| "local_subject_advanced"
		| "local_source_unavailable"
		| "local_source_unobservable"
		| "local_qualification_not_correlated",
): Promise<TWLLocalQualificationRevocation> {
	try {
		const outcome = await input.coordinator.invalidateQualificationEvidence(cause)
		if (outcome.kind === "refused" || outcome.kind === "commit_failed") {
			return Object.freeze({ revoked: false, reason: "revocation_refused" })
		}
		return Object.freeze({
			revoked: true,
			reason:
				cause === "local_subject_advanced"
					? "subject_advanced"
					: cause === "local_qualification_not_correlated"
						? "inapplicable"
						: "source_unavailable",
		})
	} catch {
		return Object.freeze({ revoked: false, reason: "revocation_refused" })
	}
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W1) —
 * A RECORDED PASS IS REUSABLE ONLY WHEN THE COMPLETE CONTRACT STILL HOLDS.
 *
 * The predecessor re-used a recorded local pass after correlating TWO facts:
 * the predicate id and (through `revokeStaleBoundLocalQualification`) the live
 * subject. Everything else about the contract could have changed underneath it:
 *
 *   - the AUTHORIZED CHECK DEFINITION (same check id, different definition
 *     digest) — the recorded pass then proves a DIFFERENT check;
 *   - the REQUIRED ASSURANCE class of the task contract — a local working-copy
 *     observation can only ever establish `LOCAL_ENGINEERING_CHECK`, so a
 *     contract demanding `ISOLATED_COMMITTED_SUBJECT` must not be satisfied by
 *     reusing it;
 *   - the EVIDENCE SCOPE (which producer/oracle minted it);
 *   - the RECEIVING LEDGER identity (task/session) the authority would land on;
 *   - the BINDING/check schemes, i.e. the lifecycle of the authority itself.
 *
 * This function positively establishes ALL of them, and — unlike a silent
 * `return` — it WITHDRAWS the incompatible authority through the kernel's own
 * invalidation transition. A withdrawal the kernel refuses is reported as
 * `withdrawal_refused` so the completion gate can fail closed on it, because a
 * PASS that can no longer be justified must never stay usable.
 *
 * THE ONE EXCEPTION IS A FOREIGN EVIDENCE SCOPE. An authority stamped by
 * ANOTHER producer/oracle is not this contract's to judge: its own consumer
 * establishes its applicability, and destroying it here would withdraw a
 * qualification this contract never owned. That case reports `foreign_scope`
 * and changes nothing.
 */
export interface TWLRecordedLocalQualificationAuthority {
	readonly outcome?: string
	readonly predicateId?: string
	readonly predicateDefinitionDigest?: string
	readonly subjectDigest?: string
	readonly oracleDigest?: string
	readonly invocationId?: string
	readonly producerIdentity?: string
}

/** Why a recorded authority could not justify the authorized contract. */
export type TWLLocalApplicabilityFailure =
	| "authority_not_current"
	| "identity_not_established"
	| "binding_not_current"
	| "predicate_mismatch"
	| "definition_mismatch"
	| "assurance_mismatch"
	| "subject_unobservable"
	| "subject_advanced"

/** The verdict of the complete applicability re-check. */
export type TWLLocalApplicabilityVerdict =
	| { readonly kind: "applicable" }
	| { readonly kind: "foreign_scope"; readonly scope: string }
	| { readonly kind: "withdrawn"; readonly cause: TWLLocalApplicabilityFailure }
	| { readonly kind: "withdrawal_refused"; readonly cause: TWLLocalApplicabilityFailure }

/**
 * Establish whether a recorded local PASS still justifies the CURRENTLY
 * authorized contract. Every non-foreign failure WITHDRAWS the authority.
 */
export async function establishBoundLocalQualificationApplicability(input: {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLLocalQualificationBinding
	readonly recorded: TWLRecordedLocalQualificationAuthority | null | undefined
	/** The assurance the HOST-AUTHORIZED TASK CONTRACT currently demands. */
	readonly requiredAssurance: TWLLocalAssuranceRequirement
}): Promise<TWLLocalApplicabilityVerdict> {
	const check = resolveBoundLocalCheck(input.binding)
	// A BINDING WITHOUT HOST AUTHORITY CANNOT JUDGE OR WITHDRAW. It is reported
	// as a refused withdrawal, which denies completion, rather than as a
	// harmless no-op that would leave the recorded pass usable.
	if (check === null || !hasLocalQualificationBindingCapability(input.binding)) {
		return Object.freeze({ kind: "withdrawal_refused", cause: "binding_not_current" })
	}

	const withdraw = async (cause: TWLLocalApplicabilityFailure): Promise<TWLLocalApplicabilityVerdict> => {
		const outcome = await withdrawBoundLocalQualification(
			{ coordinator: input.coordinator, binding: input.binding },
			cause === "subject_advanced"
				? "local_subject_advanced"
				: cause === "subject_unobservable"
					? "local_source_unobservable"
					: "local_qualification_not_correlated",
		)
		if (outcome.reason === "revocation_refused") {
			return Object.freeze({ kind: "withdrawal_refused", cause })
		}
		return Object.freeze({ kind: "withdrawn", cause })
	}

	const recorded = input.recorded
	if (recorded === null || recorded === undefined || recorded.outcome !== "pass") {
		return withdraw("authority_not_current")
	}

	// EVIDENCE SCOPE FIRST: a foreign producer's authority is not ours to judge
	// and not ours to withdraw.
	const scope = typeof recorded.oracleDigest === "string" ? recorded.oracleDigest : ""
	if (scope !== TWL_LOCAL_QUALIFICATION_ORACLE) {
		return Object.freeze({ kind: "foreign_scope", scope })
	}
	// A LOCAL-scope authority that was not minted by the local producer is not a
	// genuine local observation.
	if (
		typeof recorded.producerIdentity !== "string" ||
		recorded.producerIdentity !== TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY
	) {
		return withdraw("authority_not_current")
	}

	// THE RECEIVING LEDGER MUST STILL BE THE BINDING'S OWN COMMITTED LEDGER.
	const receiving = observeCommittedIdentity(input.coordinator)
	if (receiving === null || receiving.taskId !== input.binding.taskId || receiving.sessionId !== input.binding.sessionId) {
		return withdraw("identity_not_established")
	}
	// THE AUTHORITY'S OWN LIFECYCLE: an authenticated, current binding scheme.
	if (
		input.binding.scheme !== TWL_LOCAL_QUALIFICATION_BINDING_SCHEME ||
		input.binding.checkScheme !== TWL_LOCAL_QUALIFICATION_SCHEME ||
		input.binding.workspaceRoot.length === 0
	) {
		return withdraw("binding_not_current")
	}

	// THE AUTHORIZED CHECK IDENTITY: predicate AND definition digest.
	if (recorded.predicateId !== check.checkId) return withdraw("predicate_mismatch")
	if (
		typeof recorded.predicateDefinitionDigest !== "string" ||
		recorded.predicateDefinitionDigest !== check.definitionDigest ||
		recorded.predicateDefinitionDigest !== input.binding.checkDefinitionDigest
	) {
		return withdraw("definition_mismatch")
	}

	// THE REQUIRED ASSURANCE CLASS: a local working-copy observation establishes
	// exactly one class, and reusing it cannot establish a stronger one.
	if (input.requiredAssurance !== TWL_LOCAL_QUALIFICATION_ASSURANCE.scope) {
		return withdraw("assurance_mismatch")
	}

	// THE SUBJECT: positively established FRESHNESS. An unobservable source is
	// not evidence of freshness.
	if (typeof recorded.subjectDigest !== "string" || recorded.subjectDigest.length === 0) {
		return withdraw("subject_unobservable")
	}
	const current = observeLocalSourceSubject(input.binding.workspaceRoot, check.relevantPaths)
	if (current === null) return withdraw("subject_unobservable")
	if (
		current.unsupportedIndexState !== null ||
		current.unreadableRelevantPaths.length > 0 ||
		current.unsupportedRelevantPaths.length > 0
	) {
		return withdraw("subject_unobservable")
	}
	if (current.subjectDigest !== recorded.subjectDigest) return withdraw("subject_advanced")

	return Object.freeze({ kind: "applicable" })
}

/**
 * Withdraw a recorded authority that can no longer be justified, through the
 * kernel's own invalidation transition.
 *
 * Returns `true` when the authority was withdrawn (or there was nothing to
 * withdraw) and `false` when the kernel REFUSED the withdrawal — the caller must
 * fail closed on `false`, because the stale PASS would otherwise stay usable.
 */
export async function withdrawRecordedLocalQualification(input: {
	readonly coordinator: TaskWorkLedgerCoordinator
	readonly binding: TWLLocalQualificationBinding
}): Promise<boolean> {
	const outcome = await withdrawBoundLocalQualification(input, "local_qualification_not_correlated")
	return outcome.reason !== "revocation_refused"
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

	// F01 — THE RECEIVING COORDINATOR MUST BE THE BINDING'S OWN COMMITTED
	// LEDGER.
	//
	// The receipt is bound to ONE task and ONE session, and the kernel
	// transition below is applied to whatever coordinator the caller supplied.
	// Validating the receipt against the binding is therefore not sufficient:
	// the RECEIVING authority must itself be that task's ledger, or one task's
	// qualification could be transferred to another task's completion.
	const receiving = observeCommittedIdentity(request.coordinator)
	if (receiving === null) {
		return { kind: "refused", reason: "coordinator_mismatch", detail: "model_unreadable" }
	}
	if (receiving.taskId !== request.binding.taskId) {
		return { kind: "refused", reason: "coordinator_mismatch", detail: receiving.taskId }
	}
	if (receiving.sessionId !== request.binding.sessionId) {
		return { kind: "refused", reason: "coordinator_mismatch", detail: receiving.sessionId }
	}

	// F03 — THE AUTHORIZED WORKSPACE AND THE REQUIRED ASSURANCE COME FROM THE
	// BINDING, never from a caller-supplied value. The binding is derived from
	// the host's own task contract, so a consumer cannot request a weaker
	// assurance than the contract the task was admitted under.
	const workspaceRoot = request.binding.workspaceRoot

	// RUN-SCOPED APPLICABILITY, through the incumbent local consumer: identity,
	// definition, outcome and freshness against the LIVE source.
	const consumption = consumeLocalWorkingCopyQualification({
		receipt: request.receipt,
		taskId: request.binding.taskId,
		sessionId: request.binding.sessionId,
		workspaceRoot,
		check,
		requiredAssurance: request.binding.requiredAssurance,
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
		// assurance scope so the record stays distinguishable from an ISOLATED
		// authority (which carries the trusted-expectations oracle digest).
		oracleDigest: TWL_LOCAL_QUALIFICATION_ORACLE,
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
