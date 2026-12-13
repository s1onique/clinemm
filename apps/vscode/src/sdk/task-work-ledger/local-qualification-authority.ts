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
	hasAuthorizedLocalCheckCapability,
	TWL_LOCAL_QUALIFICATION_SCHEME,
	type TWLAuthorizedLocalCheck,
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
