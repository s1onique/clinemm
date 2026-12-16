/**
 * ACT-CLINEMM-VP-02 (W1) — THE HOST-OWNED TRUSTED VERIFICATION CATALOG
 * COMPOSITION BOUNDARY.
 *
 * WHY THIS MODULE EXISTS. VP-01 made the DEFINITIONS declarative and the RESOLVER
 * generic, but the product compatibility adapter still bound the resolved catalog
 * to a CLOSED TypeScript identity union and to two ClineMM-specific marker paths.
 * A different trusted pack could therefore be VALIDATED but never ADMITTED: the
 * resolver was project-independent while the composition was still project-bound.
 *
 * WHAT THIS MODULE IS. The one place where a TRUSTED PACK POPULATION becomes a
 * catalog of admissible executable predicates for the actual product machinery.
 * It composes and refuses; it executes nothing, authorizes nothing and admits no
 * obligation.
 *
 * TRUST IS INJECTED, NEVER DISCOVERED. The population is passed IN as pack
 * VALUES the caller already trusts. This module does not read a pack from the
 * workspace, the environment, a URL, a plugin or a process-global registry, so a
 * repository, an operator variable or a model turn cannot create a trusted
 * definition. There is deliberately NO mutable module-level catalog: each caller
 * composes exactly the population it decides to trust.
 *
 * THREE COMPOSITION-SPECIFIC FACTS (each refuses, never silently reduces):
 *
 *   REQUIRED IDENTITIES  — a composition may DECLARE identities it must carry.
 *                          A pack population that is individually valid but
 *                          omits one is REFUSED, so the mandatory set can never
 *                          contract into the members that happened to validate.
 *                          Only the composition that declares them is affected:
 *                          an independent catalog is never required to carry a
 *                          ClineMM identity.
 *
 *   ADMITTED IDENTITIES  — a composition may restrict admission to a CLOSED
 *                          identity set. The built-in ClineMM composition keeps
 *                          its incumbent closed union exactly, which is what
 *                          preserves every committed receipt and definition
 *                          digest.
 *
 *   RESERVED IDENTITIES  — an identity that the incumbent SELECTION reader would
 *                          normalize into a reserved selector value (`0`, `off`,
 *                          `false`) is unaddressable: no operator selection could
 *                          ever name it, because the reader treats that token as
 *                          an explicit OPT-OUT. Such an identity is refused
 *                          rather than admitted as an unreachable predicate.
 */

import type { TWLLocalAssuranceRequirement } from "./local-working-copy-qualification"
import {
	resolveVerificationCatalog,
	type TWLVerificationPackRefusalReason,
	type TWLVerificationPackRuntime,
} from "./verification-pack"

/**
 * ONE admissible executable predicate, with a GENERIC identity.
 *
 * `checkId` is a `string` here — and only here. The predicate identity is a
 * TRUSTED HOST VALUE that came from a validated pack; what makes it admitted is
 * the composition that produced it, not a TypeScript union. The closed ClineMM
 * union is preserved where it carries authority: the built-in composition
 * declares it as its ADMITTED IDENTITIES, so an incumbent caller still cannot
 * observe an identity it never had.
 */
export interface TWLTrustedVerificationCatalogEntry {
	readonly checkId: string
	/** The proposition this identity declares (upstream pack `description`). */
	readonly description: string
	readonly requiredAssurance: TWLLocalAssuranceRequirement
	/** Workspace-relative HOST artifacts that make this check applicable. */
	readonly applicableArtifacts: readonly string[]
	/** The HOST-RESOLVED runtime identity this predicate names (never a path). */
	readonly runtime: TWLVerificationPackRuntime
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly successCriterion: "exit_status_zero"
	readonly relevantPaths: readonly string[]
	/** The file whose BYTES define what "passes" means for this check. */
	readonly oracleRelativePath: string
	/** The host-declared closure of inputs that decide what is EVALUATED. */
	readonly verificationPolicyFiles: readonly string[]
}

/** One composed, immutable trusted catalog. */
export interface TWLTrustedVerificationCatalog {
	readonly packIds: readonly string[]
	/** Every admitted identity, in DECLARED PACK AND PREDICATE ORDER. */
	readonly identities: readonly string[]
	readonly entries: readonly TWLTrustedVerificationCatalogEntry[]
	/** The catalog entry for one identity, or `undefined` when it is not admitted. */
	entryFor(checkId: string): TWLTrustedVerificationCatalogEntry | undefined
}

/** Why a trusted pack population could not be composed into a catalog. */
export type TWLTrustedVerificationCatalogRefusalReason =
	/** The underlying pack resolution refused (schema, identity or path defect). */
	| TWLVerificationPackRefusalReason
	/** The population is valid but omits an identity this composition REQUIRES. */
	| "required_identity_absent"
	/** The population declares an identity this composition does not admit. */
	| "identity_not_admitted"
	/** The identity would be unaddressable through the incumbent selection reader. */
	| "reserved_identity"

/** The result of composing one trusted catalog. */
export type TWLTrustedVerificationCatalogResolution =
	| { readonly kind: "composed"; readonly catalog: TWLTrustedVerificationCatalog }
	| {
			readonly kind: "refused"
			readonly reason: TWLTrustedVerificationCatalogRefusalReason
			readonly detail: string
	  }

/**
 * THE INCUMBENT SELECTION NORMALIZATION RULES, reused rather than restated.
 *
 * The operator's local-qualification selection is read by trimming and
 * lower-casing the whole value and then splitting on commas
 * (`readLocalQualificationCapabilitySelection`). These are the tokens the
 * incumbent reader interprets as an explicit OPT-OUT, so an identity that
 * normalizes into one of them can never be named by any selection.
 */
export const TWL_RESERVED_SELECTION_IDENTITIES = ["0", "off", "false"] as const

/** The incumbent normalization of one selection/identity token. */
export function normalizeSelectionIdentity(value: string): string {
	return value.trim().toLowerCase()
}

/** The trusted inputs of one catalog composition. */
export interface TWLTrustedVerificationCatalogInput {
	/** The TRUSTED pack population, injected by the host. Never discovered. */
	readonly packs: readonly unknown[]
	/**
	 * Identities this composition MUST carry. A valid population that omits one
	 * is refused — the mandatory set never contracts.
	 */
	readonly requiredIdentities?: readonly string[] | undefined
	/**
	 * The CLOSED identity set this composition admits. When supplied, an
	 * identity outside it refuses the population.
	 */
	readonly admittedIdentities?: readonly string[] | undefined
}

/**
 * Compose one immutable trusted verification catalog.
 *
 * All or nothing: a single refused pack, a single missing required identity, a
 * single unadmitted identity or a single unaddressable identity refuses the WHOLE
 * composition. A partially admitted catalog is never returned, because an
 * admitted SUBSET is not the trusted set the host declared.
 */
export function composeTrustedVerificationCatalog(
	input: TWLTrustedVerificationCatalogInput,
): TWLTrustedVerificationCatalogResolution {
	const resolution = resolveVerificationCatalog(input.packs)
	if (resolution.kind === "refused") {
		return { kind: "refused", reason: resolution.reason, detail: resolution.detail }
	}

	const admitted = input.admittedIdentities === undefined ? undefined : new Set(input.admittedIdentities)
	const reserved = new Set<string>(TWL_RESERVED_SELECTION_IDENTITIES)
	const entries: TWLTrustedVerificationCatalogEntry[] = []
	const identityOwners = new Map<string, string>()

	for (const pack of resolution.packs) {
		for (const predicate of pack.predicates) {
			// AN IDENTITY THE OPERATOR COULD NEVER SELECT IS NOT AN ADMISSIBLE
			// PREDICATE. The incumbent reader lower-cases the whole selection, so
			// `Off` and `off` are the same token — and that token is an opt-out.
			if (reserved.has(normalizeSelectionIdentity(predicate.id))) {
				return {
					kind: "refused",
					reason: "reserved_identity",
					detail: `the trusted predicate identity "${predicate.id}" normalizes to a reserved selector value (${TWL_RESERVED_SELECTION_IDENTITIES.join(", ")}), so no operator selection could ever name it`,
				}
			}
			if (admitted !== undefined && !admitted.has(predicate.id)) {
				return {
					kind: "refused",
					reason: "identity_not_admitted",
					detail: `the trusted predicate identity "${predicate.id}" of pack "${pack.packId}" is not admitted by this composition`,
				}
			}
			// DEFENSIVE ONLY: `resolveVerificationCatalog` already refuses a
			// duplicate or conflicting identity. This never silently keeps the first.
			const owner = identityOwners.get(predicate.id)
			if (owner !== undefined) {
				return {
					kind: "refused",
					reason: "conflicting_pack_identity",
					detail: `the predicate identity "${predicate.id}" of pack "${pack.packId}" is already owned by pack "${owner}"`,
				}
			}
			identityOwners.set(predicate.id, pack.packId)
			entries.push(
				Object.freeze({
					checkId: predicate.id,
					description: predicate.description,
					requiredAssurance: predicate.requiredAssurance,
					applicableArtifacts: Object.freeze([...predicate.applicableArtifacts]),
					runtime: predicate.runtime,
					argv: Object.freeze([...predicate.argv]),
					cwdRelative: predicate.cwdRelative,
					executionDeadlineMs: predicate.executionDeadlineMs,
					successCriterion: predicate.successCriterion,
					relevantPaths: Object.freeze([...predicate.relevantPaths]),
					oracleRelativePath: predicate.oracleRelativePath,
					verificationPolicyFiles: Object.freeze([...predicate.verificationPolicyFiles]),
				}),
			)
		}
	}

	// THE MANDATORY SET IS CONSERVED, OR THE COMPOSITION IS REFUSED.
	//
	// Runs AFTER admission so an absent required identity is reported as ABSENT,
	// never as "not admitted": the two facts are different, and only the absence
	// is a defect in the trusted population the composing host declared.
	for (const required of input.requiredIdentities ?? []) {
		if (!identityOwners.has(required)) {
			return {
				kind: "refused",
				reason: "required_identity_absent",
				detail: `the trusted pack population does not declare the required predicate identity "${required}", so the mandatory set cannot be conserved`,
			}
		}
	}

	const frozenEntries = Object.freeze(entries)
	const byIdentity = new Map<string, TWLTrustedVerificationCatalogEntry>()
	for (const entry of frozenEntries) byIdentity.set(entry.checkId, entry)
	const catalog: TWLTrustedVerificationCatalog = Object.freeze({
		packIds: Object.freeze(resolution.packs.map((pack) => pack.packId)),
		identities: Object.freeze(frozenEntries.map((entry) => entry.checkId)),
		entries: frozenEntries,
		entryFor(checkId: string): TWLTrustedVerificationCatalogEntry | undefined {
			return byIdentity.get(checkId)
		},
	})
	return { kind: "composed", catalog }
}
