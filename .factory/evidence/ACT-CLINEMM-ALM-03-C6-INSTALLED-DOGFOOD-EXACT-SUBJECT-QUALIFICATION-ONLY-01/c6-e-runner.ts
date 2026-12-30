/**
 * ACT-CLINEMM-ALM-03-C6 (W2) — E-arm runner.
 *
 * Reuses the retained ACT-CLINEMM-ALM-03-C3 w5-e-runner.ts byte-for-byte for
 * its 15 declared rows and adds ONLY the declared-but-omitted oracle vector
 * Q06_no_authority_first_again (declared in the committed oracle roster with
 * facts equal to Q03 but a DISTINCT named key). No expected value is imported:
 * the rows are the kernel's own answers.
 */
import {
	invokeLearnDecision,
	projectLearnDecisionAudit,
	setLearnDecisionElmProductionKernelPath,
} from "../../../apps/vscode/src/sdk/learn-decision-authority-elm"

setLearnDecisionElmProductionKernelPath(
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js",
)

const base = {
	learnSelected: true,
	bindingReady: true,
	ownerCurrent: true,
	consentCurrent: true,
	occurrenceGeneration: 1,
	currentGeneration: 1,
	planValid: true,
	planRef: "plan-digest-1",
	hardDeny: false,
	explicitProhibition: false,
	supportedRoute: true,
	backendAvailable: true,
	independentAuthority: true,
	parserCategory: "opaque" as const,
	shadow: {
		kind: "ask" as const,
		source: "host_mode_all_opaque_authority_indeterminate",
		reason: "mode_all_opaque",
		refusalClasses: ["cwd-composition-ineligible"],
	},
	reservationState: "reserved" as const,
	reformulationAttempted: false,
	reformulationEligible: true,
}

const V: Array<[string, Record<string, unknown>]> = [
	["Q01_all_positive", {}],
	["Q02_stale_owner", { ownerCurrent: false }],
	["Q03_no_authority_first", { independentAuthority: false }],
	["Q04_ordinary_allow", { shadow: { ...base.shadow, kind: "allow" } }],
	["Q05_no_authority_consumed", { independentAuthority: false, reformulationAttempted: true }],
	["Q06_no_authority_first_again", { independentAuthority: false }],
	["F01_hard_floor", { hardDeny: true }],
	["D01_deny", { shadow: { ...base.shadow, kind: "deny" } }],
	["O01_off", { learnSelected: false }],
	["R01_not_ready", { bindingReady: false }],
	["E01_no_reservation", { reservationState: "failed" }],
	["G01_stale_generation", { occurrenceGeneration: 1, currentGeneration: 2 }],
	["V01_outside_envelope", { planValid: false }],
	["U01_unknown_parser_authorized", { parserCategory: "unavailable" }],
	["U02_unknown_parser_unauthorized", { parserCategory: "unavailable", independentAuthority: false }],
	["S01_structured_authorized", { parserCategory: "structured" }],
]

const rows: string[] = []
for (const [name, patch] of V) {
	const facts = { ...base, ...patch } as never
	const audit = await invokeLearnDecision(facts, { requestId: "req-" + name })
	const projected = projectLearnDecisionAudit(audit) as { decision?: { kind?: string; reason?: string }; provenance?: string }
	rows.push([name, audit.kind, projected.provenance ?? "", projected.decision?.kind ?? "", projected.decision?.reason ?? ""].join("\t"))
}
console.log(rows.join("\n"))
