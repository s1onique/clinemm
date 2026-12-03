/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W1.3) — the DECLARED CEL
 * capability surface.
 *
 * The predecessor declared a narrow capability surface (a list of CEL
 * functions and features) in the admission record, but the evaluator
 * executed the evaluator's WHOLE builtin registry. The declared surface and
 * the executed surface therefore disagreed: a policy could call a builtin
 * that the admission never covered.
 *
 * This module is the single declaration of the surface the host admits
 * against. The schema file declares the same surface per hook (the schema
 * is the contract artefact, and its digest is bound into the contract
 * identity), and the evaluator reports the surface it actually enforced.
 * All three are compared, so a drift between them is refused rather than
 * assumed away.
 */

/** The CEL functions a policy may call. */
export const ENABLED_CEL_FUNCTIONS = ["size", "startsWith", "endsWith", "contains", "matches", "in"] as const

/** The CEL features a policy may rely on. */
export const ENABLED_CEL_FEATURES = ["lists", "strings", "booleans", "integer-arithmetic"] as const

export interface CelCapabilitySurface {
	readonly functions: readonly string[]
	readonly features: readonly string[]
}

/** The declared surface, as a plain record. */
export const DECLARED_CEL_CAPABILITY_SURFACE: CelCapabilitySurface = {
	functions: [...ENABLED_CEL_FUNCTIONS],
	features: [...ENABLED_CEL_FEATURES],
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
	if (a.length !== b.length) return false
	const left = [...a].sort()
	const right = [...b].sort()
	return left.every((value, index) => value === right[index])
}

/**
 * Compare two capability surfaces.
 *
 * The result is `undefined` when they agree, and otherwise a human-readable
 * description of the FIRST difference. The order of the lists is
 * irrelevant: a surface is a set.
 */
export const compareCapabilitySurfaces = (
	declared: CelCapabilitySurface,
	observed: CelCapabilitySurface,
): string | undefined => {
	if (!sameSet(declared.functions, observed.functions)) {
		return `functions: declared [${declared.functions.join(",")}], observed [${observed.functions.join(",")}]`
	}
	if (!sameSet(declared.features, observed.features)) {
		return `features: declared [${declared.features.join(",")}], observed [${observed.features.join(",")}]`
	}
	return undefined
}
