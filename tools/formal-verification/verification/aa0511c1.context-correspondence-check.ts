// ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01
//
// EXECUTED CONTEXT-CORRESPONDENCE DISCRIMINATOR (W1).
//
// Reconciles every frozen incident occurrence key with an evidence label and a
// context-correspondence label. It NEVER infers effective historical authority
// from a screenshot, command text, chronology, completion or a matching
// decision result: a historical-equivalence claim is accepted ONLY when the
// exact subject, occurrence key, origin build identity, the authoritative
// occurrence DECISION CONTEXT and the OBSERVED decision record are all bound
// and complete.
//
// EVIDENCE CLASS: evidence-correspondence tooling over inert/held evidence.
// It reads already-held JSON; it opens no path, spawns nothing, touches no
// network and changes no policy, grant, protection or admission semantics.
//
// Usage:
//   bun tools/formal-verification/verification/aa0511c1.context-correspondence-check.ts \
//     <occurrence-roster.json> <claims.json> [receipt.json]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"

const [_node, _script, rosterPath, claimsPath, receiptPath] = process.argv
if (!rosterPath || !claimsPath) {
	console.error("usage: aa0511c1.context-correspondence-check.ts <occurrence-roster.json> <claims.json> [receipt.json]")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

type EvidenceLabel =
	| "HISTORICAL_OBSERVED"
	| "LIVE_UI_OBSERVED"
	| "COUNTERFACTUAL_SAFE_ONLY"
	| "SYNTHETIC_REAL"
	| "UNOBSERVABLE"

interface Occurrence {
	occurrenceKey: string
	screenshotKey: string
	subject: { incidentSession: string; originBuild: string; parentEvidenceCommit: string }
	declaredContext: { evidenceClass: EvidenceLabel; hostMode: string; comparator: string }
	counterfactualDecision: { decision: string; source: string }
	historicalContextFields: Record<string, string>
	evidenceLabel: EvidenceLabel
	reconciliation: string
}

interface Roster {
	act: string
	derivedFrom: { parentEvidenceCommit: string; parentEvidenceTree: string }
	denominators: { screenshotCards: number; toolRequestOccurrences: number; occurrenceKeys: string[] }
	occurrences: Occurrence[]
}

interface Claim {
	claimId: string
	claimKind: "HISTORICAL_EQUIVALENCE" | "COUNTERFACTUAL_COMPARATOR" | "SYNTHETIC_DOMAIN"
	subject: { occurrenceKey?: string; parentEvidenceCommit?: string }
	contextIdentity: { decisionContext?: string; observedInContext?: string; epoch?: string }
	observedDecision?: { decision?: string; source?: string }
	declaredEvidenceClass?: EvidenceLabel
	note?: string
}

interface Classification {
	claimId: string
	occurrenceKey: string | null
	label: "CORRELATED" | "COUNTERFACTUAL_ONLY" | "CONTEXT_UNAVAILABLE"
	accepted: boolean
	rejectedFor: string[]
}

const MISSING_TOKENS = new Set(["UNAVAILABLE_FROM_TRACE", "UNAVAILABLE", "", "UNKNOWN", "UNOBSERVABLE"])

function present(v: unknown): boolean {
	return typeof v === "string" && !MISSING_TOKENS.has(v.trim())
}

const rosterText = readFileSync(rosterPath, "utf8")
const claimsText = readFileSync(claimsPath, "utf8")
const roster = JSON.parse(rosterText) as Roster
const claims = JSON.parse(claimsText) as { act?: string; claims: Claim[] }

const byKey = new Map<string, Occurrence>()
for (const o of roster.occurrences) byKey.set(o.occurrenceKey, o)

/**
 * The ONLY authority for a positive classification. Every conjunct is a
 * required, individually named piece of evidence; a missing piece can never be
 * promoted to historical evidence and a matching decision result alone proves
 * nothing about the context it was produced in.
 */
function classify(claim: Claim): Classification {
	const rejectedFor: string[] = []
	const occurrence = claim.subject.occurrenceKey ? byKey.get(claim.subject.occurrenceKey) : undefined
	if (!present(claim.subject.parentEvidenceCommit)) rejectedFor.push("subject_identity_missing")
	if (claim.subject.parentEvidenceCommit !== roster.derivedFrom.parentEvidenceCommit) {
		rejectedFor.push("subject_identity_mismatch")
	}
	if (occurrence && claim.subject.parentEvidenceCommit !== occurrence.subject.parentEvidenceCommit) {
		rejectedFor.push("subject_identity_mismatch")
	}

	if (claim.claimKind === "COUNTERFACTUAL_COMPARATOR") {
		// A comparator produced in a DECLARED alternative context is legitimate
		// evidence of its own domain only. It is never historical correspondence.
		if (claim.declaredEvidenceClass !== "COUNTERFACTUAL_SAFE_ONLY") rejectedFor.push("declared_evidence_class_mismatch")
		return {
			claimId: claim.claimId,
			occurrenceKey: claim.subject.occurrenceKey ?? null,
			label: "COUNTERFACTUAL_ONLY",
			accepted: rejectedFor.length === 0,
			rejectedFor,
		}
	}

	if (claim.claimKind === "SYNTHETIC_DOMAIN") {
		if (claim.declaredEvidenceClass !== "SYNTHETIC_REAL") rejectedFor.push("declared_evidence_class_mismatch")
		return {
			claimId: claim.claimId,
			occurrenceKey: claim.subject.occurrenceKey ?? null,
			label: "COUNTERFACTUAL_ONLY",
			accepted: rejectedFor.length === 0,
			rejectedFor,
		}
	}

	// HISTORICAL_EQUIVALENCE: needs bound occurrence key, bound subject identity,
	// bound decision-context identity, complete evidence and the OBSERVED decision.
	if (!occurrence) {
		if (claim.subject.occurrenceKey && !byKey.has(claim.subject.occurrenceKey)) {
			rejectedFor.push("occurrence_key_not_in_frozen_roster")
		}
		if (!claim.subject.occurrenceKey) rejectedFor.push("occurrence_key_missing")
		return {
			claimId: claim.claimId,
			occurrenceKey: claim.subject.occurrenceKey ?? null,
			label: "CONTEXT_UNAVAILABLE",
			accepted: false,
			rejectedFor,
		}
	}
	if (!present(occurrence.subject.originBuild)) rejectedFor.push("origin_build_identity_missing")

	const ctx = claim.contextIdentity ?? {}
	if (!present(ctx.decisionContext)) rejectedFor.push("historical_decision_context_missing")
	if (!present(ctx.observedInContext)) rejectedFor.push("observed_context_missing")
	if (!present(ctx.epoch)) rejectedFor.push("context_epoch_missing")
	if (present(ctx.decisionContext) && present(ctx.observedInContext) && ctx.decisionContext !== ctx.observedInContext) {
		rejectedFor.push("context_mismatch")
	}
	if (present(ctx.epoch) && present(occurrence.subject.originBuild) && ctx.epoch !== occurrence.subject.originBuild) {
		rejectedFor.push("context_stale")
	}

	const observedDecision = occurrence.historicalContextFields.perOccurrenceDecision
	if (!present(observedDecision)) rejectedFor.push("historical_observed_decision_missing")
	if (!present(occurrence.historicalContextFields.perOccurrenceDecisionSource)) {
		rejectedFor.push("historical_observed_decision_source_missing")
	}
	if (!present(claim.observedDecision?.decision)) rejectedFor.push("claim_observed_decision_missing")
	if (
		present(claim.observedDecision?.decision) &&
		present(observedDecision) &&
		claim.observedDecision?.decision !== observedDecision
	) {
		rejectedFor.push("observed_decision_mismatch")
	}
	if (occurrence.evidenceLabel !== "HISTORICAL_OBSERVED") rejectedFor.push("evidence_class_is_not_historical_observed")

	const label: Classification["label"] =
		rejectedFor.includes("context_mismatch") || rejectedFor.includes("context_stale")
			? "COUNTERFACTUAL_ONLY"
			: "CONTEXT_UNAVAILABLE"

	return {
		claimId: claim.claimId,
		occurrenceKey: claim.subject.occurrenceKey ?? null,
		label,
		accepted: rejectedFor.length === 0,
		rejectedFor,
	}
}

const primary = claims.claims.map(classify)

// --- roster reconciliation (independent of any claim) -----------------------
const reconciliation = roster.occurrences.map((o) => ({
	occurrenceKey: o.occurrenceKey,
	screenshotKey: o.screenshotKey,
	evidenceLabel: o.evidenceLabel,
	reconciliation: o.reconciliation,
	counterfactualDecision: o.counterfactualDecision.decision,
	historicalObservedDecision: o.historicalContextFields.perOccurrenceDecision,
}))

const counts = {
	CORRELATED: reconciliation.filter((r) => r.reconciliation === "CORRELATED").length,
	COUNTERFACTUAL_ONLY: reconciliation.filter((r) => r.reconciliation === "COUNTERFACTUAL_ONLY").length,
	CONTEXT_UNAVAILABLE: reconciliation.filter((r) => r.reconciliation === "CONTEXT_UNAVAILABLE").length,
}

// --- negative controls: differing or missing context MUST reject a historical
// equivalence claim EVEN WHEN the decisions agree. -------------------------
const controls: Record<string, string> = {}
function control(name: string, ok: boolean): void {
	controls[name] = ok ? "DETECTED" : "NOT_DETECTED"
}

const baseHistorical = (k: string): Claim => ({
	claimId: "CTRL",
	claimKind: "HISTORICAL_EQUIVALENCE",
	subject: { occurrenceKey: k, parentEvidenceCommit: roster.derivedFrom.parentEvidenceCommit },
	contextIdentity: {
		decisionContext: "interactive-factory-safe-only-all",
		observedInContext: "interactive-factory-safe-only-all",
		epoch: "4.1.26-6d98a3d09",
	},
	observedDecision: { decision: "ask", source: "host_mode_safe_only_fallthrough" },
	declaredEvidenceClass: "HISTORICAL_OBSERVED",
})

// A: missing context, decisions agree -> must reject.
{
	const c = baseHistorical("K01#0")
	c.contextIdentity = {}
	const r = classify(c)
	control(
		"A_missing_context_with_agreeing_decision",
		r.accepted === false && r.rejectedFor.includes("historical_decision_context_missing"),
	)
}
// B: differing context, decisions agree -> must reject as counterfactual only.
{
	const c = baseHistorical("K01#0")
	c.contextIdentity = {
		decisionContext: "interactive-factory-safe-only-all",
		observedInContext: "safe-only-comparator",
		epoch: "4.1.26-6d98a3d09",
	}
	const r = classify(c)
	control("B_differing_context_with_agreeing_decision", r.accepted === false && r.label === "COUNTERFACTUAL_ONLY")
}
// C: stale epoch (different origin build) -> must reject.
{
	const c = baseHistorical("K01#0")
	c.contextIdentity = {
		decisionContext: "interactive-factory-safe-only-all",
		observedInContext: "interactive-factory-safe-only-all",
		epoch: "4.1.26-6d98a3d09-stale",
	}
	const r = classify(c)
	control("C_stale_epoch", r.accepted === false && r.rejectedFor.includes("context_stale"))
}
// D: observed decision absent from the trace even with a full claimed context -> must reject.
{
	const c = baseHistorical("K01#0")
	const r = classify(c)
	control(
		"D_observed_decision_unavailable",
		r.accepted === false && r.rejectedFor.includes("historical_observed_decision_missing"),
	)
}
// E: unknown occurrence key -> must reject.
{
	const c = baseHistorical("K99#0")
	const r = classify(c)
	control("E_roster_identity_unknown", r.accepted === false && r.rejectedFor.includes("occurrence_key_not_in_frozen_roster"))
}
// F: subject identity mismatch -> must reject.
{
	const c = baseHistorical("K01#0")
	c.subject.parentEvidenceCommit = "0000000000000000000000000000000000000000"
	const r = classify(c)
	control("F_subject_identity_mismatch", r.accepted === false && r.rejectedFor.includes("subject_identity_mismatch"))
}
// G: a counterfactual comparator observation must never be accepted AS historical.
{
	const c: Claim = {
		claimId: "CTRL-G",
		claimKind: "HISTORICAL_EQUIVALENCE",
		subject: { occurrenceKey: "K05#2", parentEvidenceCommit: roster.derivedFrom.parentEvidenceCommit },
		contextIdentity: {
			decisionContext: "safe-only+DEFAULT",
			observedInContext: "safe-only+DEFAULT",
			epoch: "4.1.26-6d98a3d09",
		},
		observedDecision: { decision: "allow" },
		declaredEvidenceClass: "COUNTERFACTUAL_SAFE_ONLY",
	}
	const r = classify(c)
	control("G_counterfactual_promoted_to_historical", r.accepted === false)
}

const controlsDetected = Object.values(controls).filter((v) => v === "DETECTED").length
const allControlsDetected = controlsDetected === Object.keys(controls).length

const separator = claims.claims.filter((c) => c.claimKind === "COUNTERFACTUAL_COMPARATOR")
const historicalClaims = claims.claims.filter((c) => c.claimKind === "HISTORICAL_EQUIVALENCE")
const historicalAccepted = primary.filter((p) => {
	const c = claims.claims.find((x) => x.claimId === p.claimId)
	return c?.claimKind === "HISTORICAL_EQUIVALENCE" && p.accepted
})

const pass =
	roster.occurrences.length === 25 &&
	new Set(roster.occurrences.map((o) => o.occurrenceKey)).size === 25 &&
	counts.CORRELATED + counts.COUNTERFACTUAL_ONLY + counts.CONTEXT_UNAVAILABLE === 25 &&
	counts.CORRELATED === 0 &&
	historicalAccepted.length === 0 &&
	separator.length > 0 &&
	primary
		.filter((p) => separator.some((s) => s.claimId === p.claimId))
		.every((p) => p.label === "COUNTERFACTUAL_ONLY" && p.accepted) &&
	allControlsDetected

const receipt = {
	act: "ACT-CLINEMM-AA-05-11-C1-AUTHORIZATION-CONTEXT-CORRESPONDENCE-AND-WORKFLOW-CLOSURE-01",
	class: "EVIDENCE_CORRESPONDENCE_TOOLING (held evidence only; no policy/grant/admission change)",
	roster_sha256: sha256(rosterText),
	claims_sha256: sha256(claimsText),
	occurrence_keys: roster.occurrences.length,
	unique_occurrence_keys: new Set(roster.occurrences.map((o) => o.occurrenceKey)).size,
	reconciliation_counts: counts,
	reconciliation,
	claim_classifications: primary,
	historical_equivalence_claims: historicalClaims.length,
	historical_equivalence_claims_accepted: historicalAccepted.length,
	counterfactual_comparator_claims: separator.length,
	sensitivity_controls: controls,
	sensitivity_detected: `${controlsDetected}/${Object.keys(controls).length}`,
	verdict: pass ? "AA0511C1_CONTEXT_CORRESPONDENCE=PASS" : "AA0511C1_CONTEXT_CORRESPONDENCE=FAIL",
}

console.log(JSON.stringify(receipt, null, 2))
if (receiptPath) writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8")
process.exit(pass ? 0 : 1)
