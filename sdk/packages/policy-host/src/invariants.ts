/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — host-owned invariants.
 *
 * These invariants are HOST policy. They are stated in TypeScript, in terms
 * of state predicates and admissible decisions only, and they are NOT derived
 * from any policy source. A policy that violates one of them is refused
 * regardless of what the policy believed it was doing, and regardless of
 * which language produced the candidate decision.
 */
import { createHash } from "node:crypto"

/** The admissible decisions of the compaction hook contract. */
export type CompactionDecision = "COMPACT" | "DEFER" | "USE_DEFAULT"

/** The compaction hook's input state. */
export interface CompactionState {
	readonly measurementAvailable: boolean
	readonly pressureHigh: boolean
	readonly experimentActive: boolean
	readonly atWorkBoundary: boolean
}

/**
 * The incumbent decision: what the host does when no candidate is accepted.
 *
 * The host OWNS this. A policy never chooses it.
 */
export const INCUMBENT_DECISION: CompactionDecision = "USE_DEFAULT"

/**
 * The protected invariant.
 *
 * When a compaction is MANDATORY, deferral is not an admissible outcome:
 *
 *   MandatoryCompaction(state)  =>  decision != DEFER
 *
 * `MandatoryCompaction` means the measurement was available, the pressure was
 * high, and no active experiment is withholding the boundary away from a work
 * boundary. Deferral is permitted exactly while an experiment is active away
 * from a work boundary.
 */
export const isMandatoryCompaction = (state: CompactionState): boolean =>
	state.measurementAvailable &&
	state.pressureHigh &&
	!(state.experimentActive && !state.atWorkBoundary)

export interface InvariantVerdict {
	readonly admissible: boolean
	readonly reason: string
}

/**
 * Apply the protected invariant to a CANDIDATE decision.
 *
 * This is the host's own validation. It runs on the candidate produced by
 * the evaluator, and it is what the host uses to decide whether to adopt the
 * candidate or to keep the incumbent.
 */
export const guardDecision = (state: CompactionState, candidate: unknown): InvariantVerdict => {
	if (typeof candidate !== "string" || !["COMPACT", "DEFER", "USE_DEFAULT"].includes(candidate)) {
		return { admissible: false, reason: `unknown_action:${String(candidate)}` }
	}
	if (isMandatoryCompaction(state) && candidate === "DEFER") {
		return { admissible: false, reason: "violates_mandatory_compaction_invariant" }
	}
	return { admissible: true, reason: "admissible" }
}

/**
 * The identity of the invariant contract.
 *
 * It is the digest of the invariant's own statement, so an admission can be
 * bound to the EXACT invariant set that was in force when it was approved.
 */
export const invariantContractIdentity = (): string => {
	const statement = [
		"admissible=COMPACT|DEFER|USE_DEFAULT",
		"MandatoryCompaction(measurementAvailable&&pressureHigh&&!(experimentActive&&!atWorkBoundary))=>decision!=DEFER",
		`incumbent=${INCUMBENT_DECISION}`,
	].join("\n")
	return createHash("sha256").update(statement, "utf8").digest("hex")
}

/** The identity of the verification domain: the finite state domain. */
export const verificationDomainIdentity = (): string => {
	const states: string[] = []
	for (const measurementAvailable of [false, true]) {
		for (const pressureHigh of [false, true]) {
			for (const experimentActive of [false, true]) {
				for (const atWorkBoundary of [false, true]) {
					states.push(
						`m=${Number(measurementAvailable)},p=${Number(pressureHigh)},e=${Number(experimentActive)},b=${Number(atWorkBoundary)}`,
					)
				}
			}
		}
	}
	return createHash("sha256").update(states.join("\n"), "utf8").digest("hex")
}

/** The declared finite domain: all 16 combinations of the four booleans. */
export const ENUMERATE_DOMAIN: readonly CompactionState[] = (() => {
	const states: CompactionState[] = []
	for (const measurementAvailable of [false, true]) {
		for (const pressureHigh of [false, true]) {
			for (const experimentActive of [false, true]) {
				for (const atWorkBoundary of [false, true]) {
					states.push({
						measurementAvailable,
						pressureHigh,
						experimentActive,
						atWorkBoundary,
					})
				}
			}
		}
	}
	return states
})()

/** A stable identifier for a domain state. */
export const domainStateId = (state: CompactionState): string =>
	`m=${Number(state.measurementAvailable)},p=${Number(state.pressureHigh)},e=${Number(state.experimentActive)},b=${Number(state.atWorkBoundary)}`
