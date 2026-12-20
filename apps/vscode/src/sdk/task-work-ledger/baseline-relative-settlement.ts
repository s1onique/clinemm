/**
 * ACT-CLINEMM-VE-BRQ-04-C3 — HOST-OWNED BASELINE-RELATIVE SETTLEMENT MAPPING.
 * ACT-CLINEMM-VE-BRQ-04-C3-C1 — AUTHORITY-OWNED EVIDENCE BOUNDARY.
 *
 * WHAT THIS IS
 * ------------
 * The pure, host-owned bridge between the ACTUAL paired-evidence authority
 * (`baseline-relative-observation.ts`) and the FROZEN pure decision relation
 * (`baseline-relative-decision.ts`, SHA-256 cc4496ba…).
 *
 * C3-C1 REPAIR: this mapping consumes ONLY the AUTHORITY-OWNED evidence the
 * authority resolves for the exact currently admitted pair
 * (`BroPairedEvidenceAuthority.resolveSettlementEvidence`). The caller supplies
 * NO handoff, NO repeat-consistency arrays and NO obligation identity. Every
 * qualifying input is derived from the resolved owned data and the explicit
 * host-owned policy below:
 *
 *   - bounded repeat consistency of BOTH sides from owned records;
 *   - observed completeness, terminal state, policy/environment compatibility,
 *     anchoring and validation from the owned bindings (never hard-coded);
 *   - the obligation association from the STORED, pre-evaluation authorization;
 *   - the explicit assurance mapping (an unknown/insufficient class refuses).
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a verdict, NOT a host-issued capability and NOT a committed receipt.
 *     It issues no credit and performs no settlement: the coordinator commits
 *     the typed relative receipt through the compiled Elm kernel.
 *   - NOT a change to the incumbent absolute route. It never turns a relative
 *     result into absolute executable qualification.
 *   - NOT in-process authority persistence: it is a pure mapping over
 *     authority-owned facts. Nothing here is serialised.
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
	type BroDecisionCompleteness,
	type BroDecisionCredit,
	type BroDecisionCreditContext,
	type BroDecisionObservation,
	type BroDecisionResult,
	type BroDecisionScopeAuth,
	type BroDecisionTerminalState,
	broDecisionCreditName,
	broDecisionSignatureFromBroFailure,
	classifyBroPair,
} from "./baseline-relative-decision"
import {
	BRO_ASSURANCE_CLASS,
	type BroObservationBinding,
	type BroOwnedSideRepeatEvidence,
	type BroOwnedSettlementEvidence,
} from "./baseline-relative-observation"
import type { TWLRelativeBindingJson } from "./elm-bridge"

/** The frozen settlement-policy identity carried on derived bindings. */
export const BRO_SETTLEMENT_POLICY_ID = "clinemm.baseline-relative-settlement.policy.v1"

/**
 * BOUNDED REPEAT-CONSISTENCY POLICY. A positive witness requires at least this
 * many independently executed, complete observations of EACH side. Agreeing
 * repeats are bounded empirical evidence, NOT a proof of the absence of
 * nondeterminism. The repeat facts themselves are AUTHORITY-OWNED (resolved
 * from canonical records); this policy only bounds them.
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

/**
 * BOUNDED STABILITY over AUTHORITY-OWNED repeat evidence. "stable" ONLY when at
 * least the minimum number of independently executed observations (distinct
 * invocations AND jobs) agree on their complete normalized observation identity.
 * Contradictory, unavailable or insufficient observations stay "unknown" — never
 * forced stable.
 */
export function broSideStability(evidence: BroOwnedSideRepeatEvidence): "stable" | "unknown" {
	if (evidence.observationIds.length < BRO_BOUNDED_REPEAT_MIN_OBSERVATIONS) return "unknown"
	if (evidence.invocationIds.length !== evidence.observationIds.length) return "unknown"
	if (evidence.jobIds.length !== evidence.observationIds.length) return "unknown"
	const first = evidence.observationIds[0]
	if (!evidence.observationIds.every((id) => id === first)) return "unknown"
	if (new Set(evidence.invocationIds).size !== evidence.invocationIds.length) return "unknown"
	if (new Set(evidence.jobIds).size !== evidence.jobIds.length) return "unknown"
	return "stable"
}

/** Derive the OBSERVED completeness of one side from its owned binding. */
function sideCompleteness(binding: BroObservationBinding): BroDecisionCompleteness {
	if (binding.completion === "completed_all_pass" || binding.completion === "completed_with_failures") {
		return { kind: "complete" }
	}
	return { kind: "incomplete", reason: String(binding.completion) }
}

/** Derive the OBSERVED terminal state of one side from its owned host terminal fact. */
function sideTerminal(binding: BroObservationBinding): BroDecisionTerminalState {
	const terminal = binding.terminal
	if (terminal === null || terminal === undefined) return { kind: "unavailable" }
	if (terminal.cancelled === true) return { kind: "cancelled" }
	if (terminal.timeout === true) return { kind: "timeout" }
	if (terminal.terminalState !== "exited") return { kind: "unavailable" }
	if (terminal.signal !== undefined) return { kind: "runner_error" }
	if (typeof terminal.exitCode !== "number" || !Number.isInteger(terminal.exitCode)) return { kind: "unavailable" }
	return { kind: "exit", code: terminal.exitCode }
}

/**
 * Derive OBSERVED policy/environment compatibility of the two owned sides from
 * the owned observation facts. A policy version alone is NOT compatibility: the
 * repository, check/family/definition, executable and selection must agree, the
 * retained evidence must have been re-verified at resolution, both sides must
 * carry the admitted assurance class and an observed environment identity must
 * exist.
 */
function evidenceCompatible(evidence: BroOwnedSettlementEvidence): boolean {
	if (evidence.retainedEvidenceReverified !== true) return false
	if (typeof evidence.environmentIdentity !== "string" || evidence.environmentIdentity.length === 0) return false
	const baseline = evidence.handoff.baseline
	const candidate = evidence.handoff.candidate
	if (baseline.assurance !== BRO_ASSURANCE_CLASS || candidate.assurance !== BRO_ASSURANCE_CLASS) return false
	const left = baseline.observation
	const right = candidate.observation
	return (
		left.repositoryRoot === right.repositoryRoot &&
		left.checkId === right.checkId &&
		left.checkFamilyId === right.checkFamilyId &&
		left.checkDefinitionDigest === right.checkDefinitionDigest &&
		left.executableDigest === right.executableDigest &&
		left.policyRevision === right.policyRevision &&
		left.selection.length === right.selection.length &&
		left.selection.every((entry, index) => entry === right.selection[index])
	)
}

/** Derive host anchoring from the owned bindings' recorded host anchors. */
function evidenceAnchored(evidence: BroOwnedSettlementEvidence): boolean {
	if (evidence.retainedEvidenceReverified !== true) return false
	const anchorOf = (binding: BroObservationBinding): string | null => {
		const anchorId = (binding as { anchor?: { anchorId?: unknown } } | null)?.anchor?.anchorId
		return typeof anchorId === "string" && anchorId.length > 0 ? anchorId : null
	}
	return anchorOf(evidence.handoff.baseline) !== null && anchorOf(evidence.handoff.candidate) !== null
}

/** Map ONE authority-owned observation binding into the formal decision domain. */
function mapObservation(
	binding: BroObservationBinding,
	role: "baseline" | "subject",
	params: {
		readonly obligation: BroOwnedSettlementEvidence["obligation"]
		readonly epoch: number
		readonly environmentIdentity: string
		readonly stability: "stable" | "unknown"
		readonly compatible: boolean
		readonly anchored: boolean
		readonly validated: boolean
	},
): BroDecisionObservation {
	const o = binding.observation
	const cases: BroDecisionCaseEntry[] = o.cases.map((row) => {
		if (row.outcome === "pass") return { caseId: row.key, outcome: { kind: "pass" } as const }
		if (row.outcome === "fail") {
			return {
				caseId: row.key,
				outcome: { kind: "fail", signature: broDecisionSignatureFromBroFailure(row.failure) } as const,
			}
		}
		if (row.outcome === "skip") return { caseId: row.key, outcome: { kind: "skip" } as const }
		return { caseId: row.key, outcome: { kind: "error" } as const }
	})
	return {
		role,
		repoId: o.repositoryRoot,
		subjectId: { commitOid: o.subjectCommitOid, treeOid: o.subjectTreeOid, contentDigest: o.subjectContentDigest },
		defId: { family: o.checkFamilyId, checkId: o.checkId, definitionDigest: o.checkDefinitionDigest },
		runner: { executableDigest: o.executableDigest, runtimeVersion: params.environmentIdentity },
		policyRev: o.policyRevision,
		oracleEnv: params.environmentIdentity,
		obsId: o.observationId,
		invocationId: binding.invocationId,
		taskId: params.obligation.taskId,
		sessionId: params.obligation.sessionId,
		obligationId: params.obligation.itemId,
		requestRevision: params.obligation.requestRevision,
		baselineEpoch: params.epoch,
		completeness: sideCompleteness(binding),
		terminal: sideTerminal(binding),
		compat: params.compatible ? "compatible" : "incompatible",
		stability: params.stability,
		anchor: params.anchored ? "host_anchored" : "unanchored",
		validation: params.validated ? "validated" : "unvalidated",
		cases,
	}
}

/** The host-owned AUTHORITY-RESOLVED facts of one relative settlement attempt. */
export interface BroSettlementFacts {
	/** The authority-resolved owned evidence for the CURRENT admitted pair. */
	readonly evidence: BroOwnedSettlementEvidence
	/** The committed obligation's assurance requirement (e.g. host_verification). */
	readonly assuranceRequirement: string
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
 * Derive the relative settlement decision from AUTHORITY-OWNED evidence using
 * the FROZEN `classifyBroPair` and `admitBroCredit` relations.
 */
export function decideBroRelativeSettlement(facts: BroSettlementFacts): BroSettlementDecision {
	const evidence = facts.evidence
	if (evidence === null || typeof evidence !== "object") {
		return refuseDecision("INDETERMINATE", "no authority-owned settlement evidence")
	}
	const handoff = evidence.handoff
	if (evidence.assurance !== BRO_ASSURANCE_CLASS) {
		return refuseDecision("INDETERMINATE", `observation assurance class not admitted: ${String(evidence.assurance)}`)
	}
	const requiredLevel = BRO_REQUIRED_ASSURANCE_LEVELS[facts.assuranceRequirement]
	if (requiredLevel === undefined) {
		return refuseDecision("INDETERMINATE", `no host-owned assurance mapping for requirement: ${facts.assuranceRequirement}`)
	}
	const providedLevel = BRO_PROVIDED_ASSURANCE_LEVELS[BRO_ASSURANCE_CLASS]
	if (providedLevel === undefined || providedLevel < requiredLevel) {
		return refuseDecision("INDETERMINATE", `local observation assurance insufficient for ${facts.assuranceRequirement}`)
	}
	if (typeof evidence.environmentIdentity !== "string" || evidence.environmentIdentity.length === 0) {
		return refuseDecision("INDETERMINATE", "no authority-owned environment identity")
	}
	const obligation = evidence.obligation
	if (handoff.baseline.assurance !== BRO_ASSURANCE_CLASS || handoff.candidate.assurance !== BRO_ASSURANCE_CLASS) {
		return refuseDecision("INDETERMINATE", "an authority-owned observation does not carry the admitted assurance class")
	}
	if (handoff.baseline.taskId !== obligation.taskId || handoff.candidate.taskId !== obligation.taskId) {
		return refuseDecision("INDETERMINATE", "observation task identity disagrees with the bound obligation")
	}
	const compatible = evidenceCompatible(evidence)
	const anchored = evidenceAnchored(evidence)
	const validated = evidence.retainedEvidenceReverified === true
	const baseline = mapObservation(handoff.baseline, "baseline", {
		obligation,
		epoch: handoff.epoch,
		environmentIdentity: evidence.environmentIdentity,
		stability: broSideStability(evidence.baselineRepeat),
		compatible,
		anchored,
		validated,
	})
	const subject = mapObservation(handoff.candidate, "subject", {
		obligation,
		epoch: handoff.epoch,
		environmentIdentity: evidence.environmentIdentity,
		stability: broSideStability(evidence.candidateRepeat),
		compatible,
		anchored,
		validated,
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
			taskId: obligation.taskId,
			sessionId: obligation.sessionId,
			obligationId: obligation.itemId,
			requestRevision: obligation.requestRevision,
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
			compatiblePolicy: compatible && baseline.policyRev === subject.policyRev,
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
		taskId: obligation.taskId,
		sessionId: obligation.sessionId,
		itemId: obligation.itemId,
		conditionId: obligation.conditionId,
		requestRevision: obligation.requestRevision,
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
