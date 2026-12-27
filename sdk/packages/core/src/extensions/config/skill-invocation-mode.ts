/**
 * ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01
 *
 * Normalized skill invocation mode — the single source of truth for the
 * portable `disable-model-invocation` convention.
 *
 * - absent or explicit Boolean `false`  -> `ordinary` (model + user)
 * - explicit Boolean `true`             -> `user-only` (explicit user route only)
 * - any other value                     -> MALFORMED and rejected (no coercion)
 *
 * `disabled` is an INDEPENDENT incumbent control and is never overloaded with
 * the invocation mode: a disabled skill stays disabled regardless of its mode.
 */

export const DISABLE_MODEL_INVOCATION_FIELD = "disable-model-invocation";

export type SkillInvocationMode = "ordinary" | "user-only";

/**
 * Normalize the recognized Boolean invocation-mode frontmatter value.
 *
 * Absence (`undefined`) and explicit Boolean `false` conserve the incumbent
 * ordinary behaviour. An explicit Boolean `true` is the user-only mode. Every
 * other value — a quoted `"true"`/`"false"`, `0`, `null`, a mapping or a
 * sequence — is malformed and THROWS rather than being coerced to ordinary.
 */
export function parseSkillInvocationMode(value: unknown): SkillInvocationMode {
	if (value === undefined) {
		return "ordinary";
	}
	if (typeof value !== "boolean") {
		throw new Error(
			`Frontmatter field '${DISABLE_MODEL_INVOCATION_FIELD}' must be a boolean.`,
		);
	}
	return value ? "user-only" : "ordinary";
}

/** True when the record is explicitly-user-only and must never be model-invoked. */
export function isUserOnlySkillInvocation(
	mode?: SkillInvocationMode,
): boolean {
	return mode === "user-only";
}

/** The effective mode of a record (absent -> ordinary). */
export function effectiveSkillInvocationMode(
	mode?: SkillInvocationMode,
): SkillInvocationMode {
	return mode === "user-only" ? "user-only" : "ordinary";
}

/**
 * Whether a skill record is admissible to the MODEL channel: enabled and
 * ordinary. A disabled skill and a user-only skill are both inadmissible, and
 * the applicable admission decision remains an independent input.
 */
export function isSkillModelAdmissible(record: {
	disabled?: boolean;
	invocationMode?: SkillInvocationMode;
}): boolean {
	return (
		record.disabled !== true && !isUserOnlySkillInvocation(record.invocationMode)
	);
}
