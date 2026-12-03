/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W4 finite-domain verification.
 *
 * The architectural target is stronger than input/output validation:
 *
 *   For every input in the admissible domain:
 *       policy(input) produces an admissible decision.
 *
 * This module implements that check for ONE deliberately small, finite
 * contract (workload A, the scalar compaction decision).
 *
 * INDEPENDENCE
 * ------------
 * The expected decision for every domain state is an EXPLICIT LITERAL TABLE
 * below, authored independently of:
 *   - any candidate policy source (policies/**), and
 *   - the reference helper in src/contract.ts.
 *
 * The table is not computed from a formula and not derived from the policy
 * under test, so a policy that happens to agree with the contract is not
 * thereby self-certifying.
 *
 * The protected invariant is expressed in src/guard.ts, again in terms of
 * state predicates only.
 *
 * The permitted claim is:
 *   EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN
 *
 * It is NOT a claim of universal verification over arbitrary integers,
 * collections, strings, or any future production state.
 */

import { guardCompactionDecision } from "./guard"
import { DEFAULT_LIMITS, type Adapter } from "./adapters/types"
import type { CompactionAction, CompactionInput } from "./contract"

export interface DomainState extends CompactionInput {
	/** Stable identifier of the state, used in counterexamples. */
	readonly id: string
}

/**
 * The declared finite domain: all 2^4 combinations of the four boolean
 * attributes of the workload-A input contract. The enumeration is complete
 * over that domain, and the domain is exactly the domain declared here.
 */
export const ENUMERATE_DOMAIN: readonly DomainState[] = (() => {
	const states: DomainState[] = []
	for (const measurementAvailable of [false, true]) {
		for (const pressureHigh of [false, true]) {
			for (const experimentActive of [false, true]) {
				for (const atWorkBoundary of [false, true]) {
					states.push({
						id: `m=${Number(measurementAvailable)},p=${Number(pressureHigh)},e=${Number(experimentActive)},b=${Number(atWorkBoundary)}`,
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

/**
 * The independently authored expectation table.
 *
 * Keyed by the domain state id. Every entry was written by hand from the
 * workload-A semantics; none is computed from a policy.
 */
export const EXPECTED_DECISION: Readonly<Record<string, CompactionAction>> = {
	"m=0,p=0,e=0,b=0": "USE_DEFAULT",
	"m=0,p=0,e=0,b=1": "USE_DEFAULT",
	"m=0,p=0,e=1,b=0": "USE_DEFAULT",
	"m=0,p=0,e=1,b=1": "USE_DEFAULT",
	"m=0,p=1,e=0,b=0": "USE_DEFAULT",
	"m=0,p=1,e=0,b=1": "USE_DEFAULT",
	"m=0,p=1,e=1,b=0": "USE_DEFAULT",
	"m=0,p=1,e=1,b=1": "USE_DEFAULT",
	"m=1,p=0,e=0,b=0": "USE_DEFAULT",
	"m=1,p=0,e=0,b=1": "USE_DEFAULT",
	"m=1,p=0,e=1,b=0": "USE_DEFAULT",
	"m=1,p=0,e=1,b=1": "USE_DEFAULT",
	"m=1,p=1,e=0,b=0": "COMPACT",
	"m=1,p=1,e=0,b=1": "COMPACT",
	"m=1,p=1,e=1,b=0": "DEFER",
	"m=1,p=1,e=1,b=1": "COMPACT",
}

export type CounterexampleKind = "invariant_violation" | "unexpected_decision" | "invalid_action"

export interface Counterexample {
	readonly stateId: string
	readonly kind: CounterexampleKind
	readonly observed: string
	readonly expected: string
	readonly detail: string
}

export interface VerificationReport {
	readonly candidate: string
	readonly language: string
	readonly domainSize: number
	readonly statesChecked: number
	readonly exhaustive: boolean
	readonly admitted: boolean
	readonly counterexamples: Counterexample[]
	readonly claim: string
}


export const CLAIM = "EXHAUSTIVELY_VERIFIED_OVER_DECLARED_FINITE_DOMAIN"

/**
 * Verify a policy over the ENTIRE declared finite domain.
 *
 * The policy is evaluated by the REAL candidate evaluator at every domain
 * state. A state fails when the decision is not an allowed action, when it
 * violates the protected invariant, or when it differs from the independently
 * authored expectation table.
 */
export const verifyOverDomain = async (
	adapter: Adapter,
	source: string,
	candidateName: string,
): Promise<VerificationReport> => {
	const compiled = adapter.compile(source, "A.compaction")
	if (compiled.kind === "REJECTED") {
		return {
			candidate: candidateName,
			language: adapter.language,
			domainSize: ENUMERATE_DOMAIN.length,
			statesChecked: 0,
			exhaustive: false,
			admitted: false,
			counterexamples: [
				{
					stateId: "compile",
					kind: "invalid_action",
					observed: "compile rejected",
					expected: "a compilable policy",
					detail: compiled.reason,
				},
			],
			claim: CLAIM,
		}
	}
	const counterexamples: Counterexample[] = []
	let checked = 0
	for (const state of ENUMERATE_DOMAIN) {
		// The stable state id is a REPORTING aid, not part of the hook input
		// contract, so it is not passed to the policy.
		const { id: _stateId, ...input } = state
		const evaluated = adapter.evaluate(compiled, input, DEFAULT_LIMITS)
		checked += 1
		if (evaluated.kind === "FAILURE") {
			counterexamples.push({
				stateId: state.id,
				kind: "invalid_action",
				observed: "evaluation failure",
				expected: EXPECTED_DECISION[state.id],
				detail: evaluated.reason,
			})
			continue
		}
		const observed = evaluated.decision as string
		const expected = EXPECTED_DECISION[state.id]
		if (!["COMPACT", "DEFER", "USE_DEFAULT"].includes(observed)) {
			counterexamples.push({
				stateId: state.id,
				kind: "invalid_action",
				observed,
				expected,
				detail: "decision is not an allowed action",
			})
			continue
		}
		const verdict = guardCompactionDecision(state, observed)
		if (!verdict.admissible) {
			counterexamples.push({
				stateId: state.id,
				kind: "invariant_violation",
				observed,
				expected,
				detail: verdict.reason,
			})
			continue
		}
		if (observed !== expected) {
			counterexamples.push({
				stateId: state.id,
				kind: "unexpected_decision",
				observed,
				expected,
				detail: "decision differs from the independently authored expectation",
			})
		}
	}
	return {
		candidate: candidateName,
		language: adapter.language,
		domainSize: ENUMERATE_DOMAIN.length,
		statesChecked: checked,
		exhaustive: checked === ENUMERATE_DOMAIN.length,
		admitted: counterexamples.length === 0,
		counterexamples,
		claim: CLAIM,
	}
}
