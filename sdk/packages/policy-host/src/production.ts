/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2) — the PRODUCTION hook contract.
 *
 * The predecessor host was qualified against a SYNTHETIC 16-state contract
 * (`measurementAvailable | pressureHigh | experimentActive | atWorkBoundary`).
 * That contract does not describe production compaction: a grep over
 * `sdk/packages/core` finds no occurrence of any of those names. It is
 * therefore NOT substituted here.
 *
 * The inputs of THIS contract are the scalars that the real seam already
 * computes and already observes (see W0-REPOSITORY-AUTHORITY.md §2.6):
 *
 *   requestInputTokens    the measured request size
 *   requestTriggerTokens  the production trigger
 *   maxInputTokens        the effective budget
 *   underestimateFactor   the provider-count correction
 *   effectiveMode         auto | manual | overflow_recovery
 *   shouldCompact         THE INCUMBENT, as computed by production
 *   compactionInitiated   whether real compaction work began
 *
 * The inputs that do NOT exist at the seam (`pressureHigh` as a named
 * boolean, `experimentActive`, `atWorkBoundary`, `measurementAvailable` as a
 * named flag, and `taskId`) are OMITTED, not defaulted. A policy input that
 * merely restates the incumbent would not be an independent observation, so
 * `shouldCompact` is supplied for COMPARISON only, and the packaged policy
 * is written not to depend on it.
 */

/** The compaction modes the production seam produces. */
import { createHash } from "node:crypto"

export type ProductionCompactionMode = "auto" | "manual" | "overflow_recovery"

/** The production compaction observation. */
export interface ProductionCompactionState {
	/** The measured request size, in tokens. */
	readonly requestInputTokens: number
	/** The production trigger, in tokens. */
	readonly requestTriggerTokens: number
	/** The effective input budget, in tokens. */
	readonly maxInputTokens: number
	/** The provider-count correction applied to the raw budget. */
	readonly underestimateFactor: number
	/** The effective compaction mode. */
	readonly effectiveMode: ProductionCompactionMode
	/** THE INCUMBENT: whether production decided to compact. */
	readonly shouldCompact: boolean
	/** Whether real compaction work began. */
	readonly compactionInitiated: boolean
}

/**
 * Is compaction MANDATORY for this observation?
 *
 * Production forces compaction whenever the mode is not `auto`
 * (`compaction.ts:1527`), and in `auto` mode the trigger decides
 * (`compaction.ts:1347`). So mandatory means: the mode overrides the
 * trigger, OR the trigger fired.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01: an active experiment does NOT
 * authorise deferring mandatory production compaction, and there is no
 * experiment input in this contract at all — so no policy can defer a
 * mandatory compaction.
 */
export const isMandatoryProductionCompaction = (state: ProductionCompactionState): boolean =>
	state.effectiveMode !== "auto" || state.shouldCompact

/**
 * The identity of the production invariant contract.
 *
 * It is the digest of the invariant's own statement, so an admission is
 * bound to the EXACT invariant set that was in force when it was approved.
 */
export const productionInvariantContractIdentity = (): string => {
	const statement = [
		"admissible=COMPACT|NO_COMPACT|NO_OPINION",
		"MandatoryProductionCompaction(effectiveMode!=auto||shouldCompact)=>decision!=NO_COMPACT",
		"incumbent=COMPACT when MandatoryProductionCompaction else NO_COMPACT",
	].join("\n")
	return createHash("sha256").update(statement, "utf8").digest("hex")
}

/**
 * The production incumbent of ONE observation.
 *
 * The production decision is a BOOLEAN (`shouldCompact`) plus a mode. It is
 * mapped onto the host's decision vocabulary so that the incumbent and the
 * candidate are comparable:
 *
 *   COMPACT      production will compact (the trigger fired, or the mode
 *                overrides it)
 *   USE_DEFAULT  production will not compact; the production mechanism
 *                stands
 *
 * `USE_DEFAULT` here means "the production mechanism decides", NOT "a
 * replacement mechanism that does nothing".
 */
export const deriveProductionIncumbent = (state: ProductionCompactionState): "COMPACT" | "NO_COMPACT" =>
	isMandatoryProductionCompaction(state) ? "COMPACT" : "NO_COMPACT"

/**
 * Apply the production invariant to a CANDIDATE.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W2): a candidate that would defer
 * a MANDATORY production compaction is refused. There is no experiment
 * input in the production contract, so no policy can defer a mandatory
 * compaction, whatever it believes about its own authority.
 */
/**
 * The PRODUCTION decision vocabulary.
 *
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3): it is NOT the predecessor's
 * `COMPACT | DEFER | USE_DEFAULT`.
 *
 * Production compaction has NO defer concept: the seam either proceeds to
 * real compaction work or it declines. So the production vocabulary is the
 * production outcome itself:
 *
 *   COMPACT      production proceeds to real compaction work
 *   NO_COMPACT   production declines to compact at this decision point
 *   NO_OPINION   the shadow policy expresses no opinion
 *
 * There is deliberately NO value that could mean "defer". An active
 * experiment does not authorise deferring mandatory production compaction,
 * and this ACT does not infer that it does.
 */
export type ProductionDecision = "COMPACT" | "NO_COMPACT" | "NO_OPINION";

export const guardProductionDecision = (
	state: ProductionCompactionState,
	candidate: unknown,
): { admissible: boolean; reason: string } => {
	if (typeof candidate !== "string" || !["COMPACT", "NO_COMPACT", "NO_OPINION"].includes(candidate)) {
		return { admissible: false, reason: `unknown_action:${String(candidate)}` }
	}
	if (isMandatoryProductionCompaction(state) && candidate === "NO_COMPACT") {
		return { admissible: false, reason: "violates_mandatory_compaction_invariant" }
	}
	return { admissible: true, reason: "admissible" }
}

/**
 * The declared FINITE domain of production observations.
 *
 * The domain is a declared, enumerable set — not a sample — so the
 * verification of a packaged policy is exhaustive over it. It spans every
 * mode, both incumbent values, both initiation values, and the token
 * neighbourhoods that matter: below the trigger, exactly at the trigger,
 * above it, and at the budget.
 */
export const PRODUCTION_DOMAIN: readonly ProductionCompactionState[] = (() => {
	const states: ProductionCompactionState[] = []
	const requestTriggerTokens = 900
	const maxInputTokens = 1_000
	for (const effectiveMode of ["auto", "manual", "overflow_recovery"] as const) {
		for (const requestInputTokens of [0, 800, 870, 900, 1_000, 1_100]) {
			// The domain is INTERNALLY CONSISTENT with production: the
			// incumbent trigger computation and the initiation
			// classification are the production ones, so a domain state
			// is a state production could actually have produced.
			const shouldCompact = requestInputTokens >= requestTriggerTokens
			const compactionInitiated = effectiveMode !== "auto" || shouldCompact
			states.push({
				requestInputTokens,
				requestTriggerTokens,
				maxInputTokens,
				underestimateFactor: 1,
				effectiveMode,
				shouldCompact,
				compactionInitiated,
			})
		}
	}
	return states
})()

/** A stable identifier for a production domain state. */
export const productionDomainStateId = (state: ProductionCompactionState): string =>
	`m=${state.effectiveMode},s=${Number(state.shouldCompact)},i=${Number(state.compactionInitiated)},t=${state.requestInputTokens}`

/**
 * The identity of the production verification domain: the finite state
 * domain the packaged policy is verified over.
 */
export const productionVerificationDomainIdentity = (): string => {
	return createHash("sha256")
		.update(PRODUCTION_DOMAIN.map(productionDomainStateId).join("\n"), "utf8")
		.digest("hex")
}
