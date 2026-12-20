/**
 * ACT-CLINEMM-VE-BRQ-04-C3 — HOST-OWNED BASELINE-RELATIVE SETTLEMENT MAPPING.
 *
 * WHAT THIS IS
 * ------------
 * The pure, host-owned bridge between the ACTUAL paired-evidence producer
 * (`baseline-relative-observation.ts`, BRQ-03/BRQ-04-C1) and the FROZEN pure
 * decision relation (`baseline-relative-decision.ts`, SHA-256 cc4496ba…). It:
 *
 *   - maps an ADMITTED paired-evidence handoff into the corrected formal input
 *     domain (`BroDecisionObservation` / `BroDecisionScopeAuth` /
 *     `BroDecisionComparisonAuth` / `BroDecisionBaselineState`);
 *   - applies the EXPLICIT host-owned BOUNDED REPEAT-CONSISTENCY POLICY to both
 *     sides (agreeing repeats are bounded empirical evidence, never a proof of
 *     absence of nondeterminism);
 *   - applies the EXPLICIT host-owned ASSURANCE MAPPING of
 *     `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION` into the formal
 *     assurance ordering (the numeric ordering and local class are NOT
 *     interchangeable — an unknown/insufficient class refuses);
 *   - derives the result with the frozen `classifyBroPair` and the credit with
 *     the frozen `admitBroCredit` / `admitBroRelative`.
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a verdict, NOT a host-issued capability and NOT a committed receipt.
 *     It issues no credit and performs no settlement: the coordinator commits
 *     the typed relative receipt through the compiled Elm kernel.
 *   - NOT a change to the incumbent absolute route. It never turns a relative
 *     result into absolute executable qualification.
 *   - NOT in-process authority persistence: it is a pure mapping over
 *     host-supplied, host-owned facts. Nothing here is serialised.
 *
 * BOUNDED LIMITS (recorded, never claimed stronger): in-process, run-scoped.
 * Report provenance, OS isolation, continuous integrity and durable
 * cross-restart BRQ evidence authority remain NOT_ESTABLISHED.
 */

import {
	admitBroCredit,
	type BroDecisionBaselineState,
	type BroDecisionCaseEntry,
	type BroDecisionComparisonAuth,
	type BroDecisionCredit,
	type BroDecisionCreditContext,
	type BroDecisionObservation,
	type BroDecisionResult,
	type BroDecisionScopeAuth,
	broDecisionCreditName,
	broDecisionSignatureFromBroFailure,
	classifyBroPair,
} from "./baseline-relative-decision"
import {
	BRO_ASSURANCE_CLASS,
	BRO_OBSERVATION_POLICY_REVISION,
	type BroObservationBinding,
	type BroPairedEvidenceHandoff,
} from "./baseline-relative-observation"
import type { TWLRelativeBindingJson } from "./elm-bridge"

/** The frozen settlement-policy identity carried on derived bindings. */
export const BRO_SETTLEMENT_POLICY_ID = "clinemm.baseline-relative-settlement.policy.v1"

/**
 * BOUNDED REPEAT-CONSISTENCY POLICY. A positive witness requires at least this
 * many independently executed, complete observations of EACH side. Agreeing
 * repeats are bounded empirical evidence, NOT a proof of the absence of
 * nondeterminism.
 */
export const BRO_BOUNDED_REPEAT_MIN_OBSERVATIONS = 2

/**
 * ASSURANCE MAPPING — obligation assurance requirement -> formal numeric level.
 *
 * Only a `host_verification` obligation is satisfied by the bounded local host
 * observation class; `executable_verification` (which the local class does NOT
 * satisfy) and `semantic_attestation` are deliberately ABSENT and therefore
 * refuse. We never lower an obligation's required assurance to make a positive.
 */
export const BRO_REQUIRED_ASSURANCE_LEVELS: Readonly<Record<string, number>> = Object.freeze({
	host_verification: 1,
})

/**
 * ASSURANCE MAPPING — provided observation class -> formal numeric level.
 *
 * The local host observation class maps to level 1, EXACTLY the level of a
 * `host_verification` obligation — no higher. The numeric ordering and local
 * class are not interchangeable: this entry IS the host-owned justification.
 */
export const BRO_PROVIDED_ASSURANCE_LEVELS: Readonly<Record<string, number>> = Object.freeze({
	[BRO_ASSURANCE_CLASS]: 1,
})

/** The host-owned, approved oracle/environment identity shared by both sides. */
export const BRO_APPROVED_ORACLE_ENV = BRO_OBSERVATION_POLICY_REVISION

/** One side's independently executed, complete observation facts. */
export interface BroSideRepeatEvidence {
	/** Normalized observation identities, one per independently executed observation. */
	readonly observationIds: readonly string[]
	/** Distinct invocation identities (one per fresh authorized occurrence). */
	readonly invocationIds: readonly string[]
	/** Distinct host-observed job identities. */
	readonly jobIds: readonly string[]
}

/**
 * BOUNDED STABILITY. "stable" ONLY when at least the minimum number of
 * independently executed observations (distinct invocations AND jobs) agree on
 * their complete normalized observation identity. Contradictory, unavailable or
 * insufficient observations stay "unknown" — never forced stable.
 */
export function broSideStability(evidence: BroSideRepeatEvidence): "stable" | "unknown" {
	if (evidence.observationIds.length < BRO_BOUNDED_REPEAT_MIN_OBSERVATIONS) return "unknown"
	if (evidence.invocationIds.length !== evidence.observationIds.length) return "unknown"
	if (evidence.jobIds.length !== evidence.observationIds.length) return "unknown"
	const first = evidence.observationIds[0]
	if (!evidence.observationIds.every((id) => id === first)) return "unknown"
	if (new Set(evidence.invocationIds).size !== evidence.invocationIds.length) return "unknown"
	if (new Set(evidence.jobIds).size !== evidence.jobIds.length) return "unknown"
	return "stable"
}

/** Map ONE admitted observation binding into the formal decision domain. */
function mapObservation(
	binding: BroObservationBinding,
	role: "baseline" | "subject",
	params: {
		readonly sessionId: string
		readonly obligationId: string
		readonly requestRevision: number
		readonly baselineEpoch: number
		readonly stability: "stable" | "unknown"
	},
): BroDecisionObservation {
	const o = binding.observation
	const cases: BroDecisionCaseEntry[] = o.cases.map((row) => ({
		caseId: row.key,
		outcome:
			row.outcome === "pass"
				? ({ kind: "pass" } as const)
				: ({ kind: "fail", signature: broDecisionSignatureFromBroFailure(row.failure) } as const),
	}))
	return {
		role,
		repoId: o.repositoryRoot,
		subjectId: { commitOid: o.subjectCommitOid, treeOid: o.subjectTreeOid, contentDigest: o.subjectContentDigest },
		defId: { family: o.checkFamilyId, checkId: o.checkId, definitionDigest: o.checkDefinitionDigest },
		runner: { executableDigest: o.executableDigest, runtimeVersion: o.policyRevision },
		policyRev: o.policyRevision,
		oracleEnv: BRO_APPROVED_ORACLE_ENV,
		obsId: o.observationId,
		invocationId: binding.invocationId,
		taskId: binding.taskId,
		sessionId: params.sessionId,
		obligationId: params.obligationId,
		requestRevision: params.requestRevision,
		baselineEpoch: params.baselineEpoch,
		completeness: { kind: "complete" },
		terminal: { kind: "exit", code: binding.completion === "completed_all_pass" ? 0 : 1 },
		compat: "compatible",
		stability: params.stability,
		anchor: "host_anchored",
		validation: "validated",
		cases,
	}
}

/** The host-owned facts of one relative settlement attempt. */
export interface BroSettlementFacts {
	readonly handoff: BroPairedEvidenceHandoff
	readonly taskId: string
	readonly sessionId: string
	readonly itemId: string
	readonly conditionId: string
	readonly requestRevision: number
	/** The committed obligation's assurance requirement (e.g. host_verification). */
	readonly assuranceRequirement: string
	readonly baselineRepeat: BroSideRepeatEvidence
	readonly candidateRepeat: BroSideRepeatEvidence
}

/**
 * The decision. `relativeResult`/`relativeBinding` are populated ONLY for an
 * ELIGIBLE (`PASS` / `BASELINE_PRESERVED`) result with a satisfied credit
 * guard. Every other outcome is a refusal carrying no binding and no credit.
 */
export interface BroSettlementDecision {
	readonly kind: "eligible" | "refused"
	readonly result: BroDecisionResult
	readonly credit: BroDecisionCredit | null
	readonly relativeResult: "pass" | "baseline_preserved" | null
	readonly relativeBinding: TWLRelativeBindingJson | null
	readonly detail: string
}

function refuseDecision(result: BroDecisionResult, detail: string): BroSettlementDecision {
	return { kind: "refused", result, credit: null, relativeResult: null, relativeBinding: null, detail }
}

/**
 * Derive the relative settlement decision from host-owned facts using the
 * FROZEN `classifyBroPair` and `admitBroCredit` relations.
 *
 * Refuses (issues NO result/binding/credit) when:
 *   - the observation assurance class is not the admitted local class;
 *   - the obligation's required assurance class has no host-owned mapping
 *     (never lowered to make a positive);
 *   - the derived result is not ELIGIBLE (REGRESSION / INDETERMINATE);
 *   - the frozen credit guard refuses.
 */
export function decideBroRelativeSettlement(facts: BroSettlementFacts): BroSettlementDecision {
	const handoff = facts.handoff
	if (handoff.assurance !== BRO_ASSURANCE_CLASS) {
		return refuseDecision("INDETERMINATE", `observation assurance class not admitted: ${String(handoff.assurance)}`)
	}
	const requiredLevel = BRO_REQUIRED_ASSURANCE_LEVELS[facts.assuranceRequirement]
	if (requiredLevel === undefined) {
		return refuseDecision("INDETERMINATE", `no host-owned assurance mapping for requirement: ${facts.assuranceRequirement}`)
	}
	const providedLevel = BRO_PROVIDED_ASSURANCE_LEVELS[BRO_ASSURANCE_CLASS]
	if (providedLevel === undefined || providedLevel < requiredLevel) {
		return refuseDecision("INDETERMINATE", `local observation assurance insufficient for ${facts.assuranceRequirement}`)
	}
	if (handoff.baseline.taskId !== facts.taskId || handoff.candidate.taskId !== facts.taskId) {
		return refuseDecision("INDETERMINATE", "observation task identity disagrees with the obligation")
	}
	const baseline = mapObservation(handoff.baseline, "baseline", {
		sessionId: facts.sessionId,
		obligationId: facts.itemId,
		requestRevision: facts.requestRevision,
		baselineEpoch: handoff.epoch,
		stability: broSideStability(facts.baselineRepeat),
	})
	const subject = mapObservation(handoff.candidate, "subject", {
		sessionId: facts.sessionId,
		obligationId: facts.itemId,
		requestRevision: facts.requestRevision,
		baselineEpoch: handoff.epoch,
		stability: broSideStability(facts.candidateRepeat),
	})
	const required = handoff.requiredInventory
	const admitsNewCases = handoff.inventoryPolicy === "authorized_additive"
	const scope: BroDecisionScopeAuth = {
		repoId: baseline.repoId,
		baselineSubject: baseline.subjectId,
		currentSubject: subject.subjectId,
		defId: baseline.defId,
		runner: baseline.runner,
		policyRev: baseline.policyRev,
		oracleEnv: baseline.oracleEnv,
		baselineEpoch: handoff.epoch,
		baselineInvocation: baseline.invocationId,
		subjectInvocation: subject.invocationId,
	}
	const auth: BroDecisionComparisonAuth = {
		revision: handoff.authorizationRevision,
		scope,
		baselineObsId: handoff.baselineObservationId,
		required: [...required],
		admitsNewCases,
		requiredAssurance: { n: requiredLevel },
		binding: {
			taskId: facts.taskId,
			sessionId: facts.sessionId,
			obligationId: facts.itemId,
			requestRevision: facts.requestRevision,
		},
	}
	const state: BroDecisionBaselineState = {
		kind: "admitted",
		epoch: handoff.epoch,
		baseline: {
			role: "baseline",
			repoId: baseline.repoId,
			subjectId: baseline.subjectId,
			defId: baseline.defId,
			policyRev: baseline.policyRev,
			obsId: handoff.baselineObservationId,
			required: [...required],
			authorizedObservation: true,
			compatiblePolicy: true,
		},
		comparison: { kind: "authorized", auth },
	}
	const result = classifyBroPair(baseline, subject, scope, required, admitsNewCases)
	const context: BroDecisionCreditContext = {
		obligation: { kind: "non_regression", requiredAssurance: { n: requiredLevel }, binding: auth.binding },
		baseline,
		subject,
		claim: { result },
		authorization: { present: true, committed: true, auth, providedAssurance: { n: providedLevel } },
		absolute: { relationHolds: false, authorized: false, current: false, bound: false },
		state,
	}
	const credit = admitBroCredit(context)
	if (credit.kind !== "non_regression_credit") {
		return {
			kind: "refused",
			result,
			credit,
			relativeResult: null,
			relativeBinding: null,
			detail: broDecisionCreditName(credit),
		}
	}
	if (result !== "PASS" && result !== "BASELINE_PRESERVED") {
		return {
			kind: "refused",
			result,
			credit,
			relativeResult: null,
			relativeBinding: null,
			detail: `result_not_eligible:${result}`,
		}
	}
	const relativeResult = result === "PASS" ? "pass" : "baseline_preserved"
	const relativeBinding: TWLRelativeBindingJson = {
		taskId: facts.taskId,
		sessionId: facts.sessionId,
		itemId: facts.itemId,
		conditionId: facts.conditionId,
		requestRevision: facts.requestRevision,
		candidateIdentity: `bro-observation:${handoff.candidateObservationId}`,
		baselineIdentity: `bro-observation:${handoff.baselineObservationId}`,
		comparisonEpoch: handoff.epoch,
		comparisonRevision: handoff.authorizationRevision,
		evaluationOccurrenceId: handoff.evaluationId,
		policyRevision: handoff.policyRevision,
		assuranceClass: BRO_ASSURANCE_CLASS,
	}
	return { kind: "eligible", result, credit, relativeResult, relativeBinding, detail: `eligible:${result}` }
}
