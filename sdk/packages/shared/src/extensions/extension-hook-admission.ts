/**
 * ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01
 *
 * The BOUNDED, host-owned admission decision for ONE extension contribution
 * class on the session-runtime hook composition boundary.
 *
 * A pure, finite decision function for a SINGLE typed declarative hook
 * result: the `afterTool` RESULT-TRANSFORMATION contribution of a
 * capability-managed extension (`AgentAfterToolResult.result`), composed by
 * `SessionRuntime.createRuntimeHooks()` through `mergeRuntimeHooks`.
 *
 * DECLARATION IS NOT AUTHORIZATION
 * An extension manifest's `capabilities: ["hooks"]` (and the presence of the
 * hook handler) expresses the REQUESTED capability only. On the MANAGED
 * route the host admits the contribution ONLY when operator-owned policy
 * explicitly grants it:
 *     named grant, then "*" default:
 *       true  -> admitted | false -> denied | absent -> NOT granted
 * A manifest alone is NEVER admitted by this function.
 *
 * NOT a permission engine, NOT a tool/command authorization path, NOT a
 * proof of isolation, code safety or model adherence.
 */

/** The SINGLE managed contribution class qualified by this contract. */
export type ManagedExtensionHookClass = "afterToolResultTransform";

/**
 * The operator-owned admission policy for the managed class.
 *
 * Shaped like the incumbent plugin policy (`{ enabled?: boolean }` keyed by
 * name with a `"*"` default) so the operator vocabulary is reused. An
 * ABSENT grant is NOT an admission.
 */
export interface OperatorExtensionHookAdmissionPolicy {
	readonly afterToolResultTransform?: Readonly<
		Record<string, { readonly admitted?: boolean } | undefined>
	>;
}

/**
 * The observable facts of ONE extension at the composition boundary.
 * Nothing is inferred from a filesystem state, discovery listing or
 * settings inventory.
 */
export interface ExtensionHookAdmissionObservation {
	readonly extensionName: string | undefined;
	/** The manifest capability DECLARATION (requested capability only). */
	readonly declaredCapabilities: ReadonlyArray<string> | undefined;
	/** Lifecycle observation: the extension is marked disabled. */
	readonly disabled: boolean;
	/** Whether the extension actually supplies the selected hook stage. */
	readonly hasHook: boolean;
}

/** Privacy-safe, bounded decision reasons. */
export type ExtensionHookAdmissionReason =
	| "admitted"
	| "invalid_identity"
	| "declaration_absent"
	| "hook_absent"
	| "lifecycle_disabled"
	| "operator_grant_absent"
	| "operator_denied";

/** The host's decision for ONE extension contribution of the class. */
export interface ExtensionHookAdmissionDecision {
	readonly admitted: boolean;
	readonly reason: ExtensionHookAdmissionReason;
	/** The bounded extension identity, or null when unobservable. */
	readonly extensionName: string | null;
}

/**
 * Resolve the operator-owned grant for one extension name.
 * Named entry wins over the `"*"` default (incumbent plugin-policy
 * precedence). Returns true (granted), false (explicitly denied) or
 * undefined (not granted).
 */
function resolveOperatorGrant(
	policy: OperatorExtensionHookAdmissionPolicy | undefined,
	extensionName: string,
): boolean | undefined {
	const grants = policy?.afterToolResultTransform;
	if (!grants) return undefined;
	const named = grants[extensionName]?.admitted;
	if (typeof named === "boolean") return named;
	const wildcard = grants["*"]?.admitted;
	return typeof wildcard === "boolean" ? wildcard : undefined;
}

/**
 * The host-owned admission decision.
 * Evaluation order is fixed and fail-closed: identity, then declaration,
 * then hook presence, then lifecycle, then operator grant.
 */
export function resolveExtensionHookAdmission(input: {
	readonly observation: ExtensionHookAdmissionObservation;
	readonly policy: OperatorExtensionHookAdmissionPolicy | undefined;
}): ExtensionHookAdmissionDecision {
	const { observation, policy } = input;
	const rawName = observation.extensionName;
	const extensionName =
		typeof rawName === "string" && rawName.trim().length > 0
			? rawName.trim()
			: null;

	if (extensionName === null) {
		return { admitted: false, reason: "invalid_identity", extensionName: null };
	}

	const declared = Array.isArray(observation.declaredCapabilities)
		? observation.declaredCapabilities
		: [];
	if (!declared.includes("hooks")) {
		return { admitted: false, reason: "declaration_absent", extensionName };
	}

	if (!observation.hasHook) {
		return { admitted: false, reason: "hook_absent", extensionName };
	}

	if (observation.disabled) {
		return { admitted: false, reason: "lifecycle_disabled", extensionName };
	}

	const grant = resolveOperatorGrant(policy, extensionName);
	if (grant === false) {
		return { admitted: false, reason: "operator_denied", extensionName };
	}
	if (grant !== true) {
		return { admitted: false, reason: "operator_grant_absent", extensionName };
	}

	return { admitted: true, reason: "admitted", extensionName };
}

/**
 * Whether an operator selected the MANAGED route for the selected class.
 * An ABSENT policy conserves the incumbent composition route byte-for-byte
 * and is labelled LEGACY — outside this capability-qualified domain. An
 * empty object IS a managed route in which nothing is granted.
 */
export function isManagedAfterToolRoute(
	policy: OperatorExtensionHookAdmissionPolicy | undefined,
): boolean {
	return policy?.afterToolResultTransform !== undefined;
}

/**
 * ACT-CLINEMM-HAA-05-03-C1-CONTRIBUTION-GRANULARITY-AND-CONTROL-CONSERVATION-01
 *
 * GRANULARITY OF A DECLINE.
 *
 * The managed capability is ONE contribution DIMENSION of the `afterTool`
 * stage — the RESULT TRANSFORMATION — and never the whole hook stage. A
 * decline is therefore of two different kinds, and the host treats them
 * differently:
 *
 *   - SCOPE decline (`operator_grant_absent`, `operator_denied`): the
 *     extension IS otherwise eligible (valid identity, declared `hooks`
 *     capability, supplies the stage, enabled lifecycle). Only the
 *     RESULT-TRANSFORMATION dimension is not admitted, so the independent
 *     control dimensions of the same typed hook result (`stop`/`reason`
 *     short-circuit control, `appendContext`) are CONSERVED.
 *
 *   - ELIGIBILITY decline (`invalid_identity`, `declaration_absent`,
 *     `hook_absent`, `lifecycle_disabled`): the extension is structurally or
 *     life-cycle ineligible, so it gains no invocation or control authority
 *     at all.
 */
export function isResultTransformScopeDecline(
	decision: ExtensionHookAdmissionDecision,
): boolean {
	return (
		decision.reason === "operator_grant_absent" ||
		decision.reason === "operator_denied"
	);
}
