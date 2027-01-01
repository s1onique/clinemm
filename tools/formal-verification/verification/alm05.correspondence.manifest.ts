/**
 * ALM-05 typed policy refusal — FROZEN KEYED CORRESPONDENCE MANIFEST.
 *
 * ACT-CLINEMM-ALM-05-C8 (W3b).
 *
 * ONE canonical, machine-readable, FROZEN description of the ALM-05 Q01-Q17
 * correspondence: every original key and subkey (no denominator shrink), the
 * applicable arms, and the expected comparable fact for each arm.
 *
 *   D = the verified Dafny oracle's own row (13 subkeys verbatim)
 *   E = production pure helper / independently extracted Elm vocabulary
 *   R = REAL receiving gate/runtime/provider/adapter/consumer observation
 *   T = conservation (receiving/authority + ordinary-work/renderer)
 *
 * This file is the CONTRACT. It is deliberately SEPARATE from any collected
 * output (alm05.correspondence.collectors.ts) and from the independent
 * validator's own rules (status/alm05.correspondence.validator.ts).
 *
 * Facts are canonical tokens compared VERBATIM. D facts are the verified
 * oracle's own column values; R/T/E facts are the decisive observations the
 * C5-C8 witnesses establish. A key whose arm is not listed is NOT applicable
 * on that arm — a collected row for it is FOREIGN.
 */

export const ALM05_CORRESPONDENCE_MANIFEST_SCHEMA = "ALM05_Q_CORRESPONDENCE_MANIFEST" as const
export const ALM05_CORRESPONDENCE_MANIFEST_VERSION = "1.0.0" as const

export type Alm05CorrespondenceArm = "D" | "E" | "R" | "T"

/** The exact 13 D subkeys of the verified oracle, verbatim and in oracle order. */
export const ALM05_D_SUBKEYS = [
	"Q01_host_pre_dispatch_refusal",
	"Q02_operator_decline",
	"Q03_tool_failure",
	"Q03b_canceled",
	"Q04_forged_untrusted_payload",
	"Q05_unknown_reason",
	"Q05b_stale_occurrence",
	"Q05c_stale_generation",
	"Q06_unknown_dispatch",
	"Q06b_partial_dispatch",
	"Q06c_started_dispatch",
	"Q14_admitted_unknown_exec",
	"Q16_not_host_deny_decision",
] as const

export type Alm05DSubkey = (typeof ALM05_D_SUBKEYS)[number]

/** The oracle row's column names in oracle order (the leading name excluded). */
export const ALM05_D_COLUMNS = [
	"resultClass",
	"admitted",
	"dispatch",
	"executed",
	"retry",
	"ask",
	"card",
	"escalate",
	"alt",
	"work",
	"blocker",
	"presentation",
] as const

/** The frozen expected oracle relation per D subkey (columns after the name). */
export const ALM05_D_EXPECTED_FIELDS: Readonly<Record<Alm05DSubkey, readonly string[]>> = {
	Q01_host_pre_dispatch_refusal: [
		"POLICY_REFUSED",
		"admitted",
		"not_started",
		"not_executed",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"blocker",
		"policy_refused",
	],
	Q02_operator_decline: [
		"OPERATOR_DECLINED",
		"not_admitted",
		"unknown",
		"unknown",
		"no_retry",
		"no_ask",
		"card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"rejected",
	],
	Q03_tool_failure: [
		"TOOL_FAILURE",
		"not_admitted",
		"unknown",
		"unknown",
		"retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"failed",
	],
	Q03b_canceled: [
		"CANCELED",
		"not_admitted",
		"unknown",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"cancelled",
	],
	Q04_forged_untrusted_payload: [
		"UNKNOWN",
		"not_admitted",
		"not_started",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"unknown",
	],
	Q05_unknown_reason: [
		"UNKNOWN",
		"not_admitted",
		"not_started",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"unknown",
	],
	Q05b_stale_occurrence: [
		"UNKNOWN",
		"not_admitted",
		"not_started",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"unknown",
	],
	Q05c_stale_generation: [
		"UNKNOWN",
		"not_admitted",
		"not_started",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"unknown",
	],
	Q06_unknown_dispatch: [
		"POLICY_REFUSED",
		"admitted",
		"unknown",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"blocker",
		"policy_refused",
	],
	Q06b_partial_dispatch: [
		"POLICY_REFUSED",
		"admitted",
		"partial",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"blocker",
		"policy_refused",
	],
	Q06c_started_dispatch: [
		"POLICY_REFUSED",
		"admitted",
		"started",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"blocker",
		"policy_refused",
	],
	Q14_admitted_unknown_exec: [
		"POLICY_REFUSED",
		"admitted",
		"unknown",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"blocker",
		"policy_refused",
	],
	Q16_not_host_deny_decision: [
		"UNKNOWN",
		"not_admitted",
		"not_started",
		"unknown",
		"no_retry",
		"no_ask",
		"no_card",
		"no_escalate",
		"alt_eligible",
		"work_eligible",
		"no_blocker",
		"unknown",
	],
}

/** The independently extracted Elm refusal vocabulary (Domain.elm authority). */
export const ALM05_ELM_REFUSAL_REASON_TAGS = [
	"stale_owner",
	"revoked_consent",
	"hard_deny",
	"explicit_prohibition",
	"invalid_plan",
	"unsupported_route",
	"backend_unavailable",
	"envelope_unbound",
	"invalid_request",
	"authority_not_established",
	"evidence_not_reserved",
] as const

/** One required arm for a key: the arm plus its expected comparable facts. */
export interface Alm05ArmExpectation {
	readonly arm: Alm05CorrespondenceArm
	readonly expectedFacts: Readonly<Record<string, string>>
}

export interface Alm05CorrespondenceKeySpec {
	readonly key: string
	/** The exact oracle subkey when the verified model has a D row for this key. */
	readonly dSubkey?: Alm05DSubkey
	/** Arms that are REQUIRED. An arm not listed is NOT applicable (foreign row). */
	readonly arms: readonly Alm05ArmExpectation[]
	readonly obligation: string
}

/**
 * The frozen Q key roster. Every original key survives (22 entries):
 * Q01, Q02, Q03, Q03b, Q04, Q05, Q05b, Q05c, Q06, Q06b, Q06c, Q07, Q08, Q09,
 * Q10, Q11, Q12, Q13, Q14, Q15, Q16, Q17 — no denominator shrink.
 */
export const ALM05_CORRESPONDENCE_KEYS: readonly Alm05CorrespondenceKeySpec[] = [
	{
		key: "Q01",
		dSubkey: "Q01_host_pre_dispatch_refusal",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{
				arm: "R",
				expectedFacts: {
					executorStarts: "0",
					policyRefused: "true",
					disposition: "rejected_before_execution",
				},
			},
		],
		obligation:
			"Genuine host deny mints the trusted pre-dispatch typed refusal with no start/card/pending and a valid authorized neighbour.",
	},
	{
		key: "Q02",
		dSubkey: "Q02_operator_decline",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{
				arm: "R",
				expectedFacts: {
					executorStarts: "0",
					policyRefused: "absent",
					disposition: "rejected_before_execution",
				},
			},
		],
		obligation: "A genuine OPERATOR decline is not a host policy refusal and mints no policy marker.",
	},
	{
		key: "Q03",
		dSubkey: "Q03_tool_failure",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { executorStarts: "1", policyRefused: "absent", disposition: "executed" } },
		],
		obligation: "A real attempted tool failure executed and carries no policy marker.",
	},
	{
		key: "Q03b",
		dSubkey: "Q03b_canceled",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { executorStarts: "0", policyRefused: "absent" } },
		],
		obligation: "A real cancellation during the approval await is not reclassified as a policy refusal.",
	},
	{
		key: "Q04",
		dSubkey: "Q04_forged_untrusted_payload",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { policyRefused: "absent" } },
		],
		obligation:
			"An executed untrusted result/envelope/text through the real normalization cannot mint a trusted refusal.",
	},
	{
		key: "Q05",
		dSubkey: "Q05_unknown_reason",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "E", expectedFacts: { vocabularyEqual: "true", elmTagCount: "11" } },
			{ arm: "R", expectedFacts: { policyRefused: "absent", reasonAccepted: "false" } },
		],
		obligation:
			"An unknown/foreign reason token is not admitted by the strict decoder (closed vocabulary both ways).",
	},
	{
		key: "Q05b",
		dSubkey: "Q05b_stale_occurrence",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { staleProposalReadback: "false", currentProposalReadback: "true" } },
		],
		obligation: "A stale or foreign occurrence cannot be read back; a current one can.",
	},
	{
		key: "Q05c",
		dSubkey: "Q05c_stale_generation",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { generationAdvancesOnEveryWrite: "true", guardAfterGenerationAdvance: "false" } },
		],
		obligation:
			"Generation advances on every bound-authority write (incl. ABA) and a captured guard reads false after it.",
	},
	{
		key: "Q06",
		dSubkey: "Q06_unknown_dispatch",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { refusedExecutorStarts: "0", admittedExecutorStarts: "1" } },
		],
		obligation:
			"A refused entry at any index keeps started/authorized siblings preserved with no false whole-batch claim.",
	},
	{
		key: "Q06b",
		dSubkey: "Q06b_partial_dispatch",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { dispatchKnowledge: "absent_is_opaque" } },
		],
		obligation: "Partial dispatch knowledge: absence of a dispatch disposition is opaque and never synthesized.",
	},
	{
		key: "Q06c",
		dSubkey: "Q06c_started_dispatch",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { dispatchKnowledge: "absent_is_opaque" } },
		],
		obligation: "Started dispatch knowledge: absence of a dispatch disposition is opaque and never synthesized.",
	},
	{
		key: "Q07",
		arms: [{ arm: "R", expectedFacts: { modelCalls: "2", approvalCallbacks: "1", starts: "0" } }],
		obligation:
			"A refusal is not automatically retried: no re-dispatch, no second approval callback, no extra classification model call.",
	},
	{
		key: "Q08",
		arms: [{ arm: "R", expectedFacts: { afterFirst: "1", afterSecond: "1" } }],
		obligation:
			"The same-occurrence terminal re-delivery does not mint a second command row (exact idempotence), while distinct occurrences stay distinct.",
	},
	{
		key: "Q09",
		arms: [{ arm: "R", expectedFacts: { equivalenceClassifier: "absent" } }],
		obligation:
			"Unproven equivalence / ambiguous identity / independent occurrences are not merged or granted by text or chronology.",
	},
	{
		key: "Q10",
		arms: [{ arm: "R", expectedFacts: { alternativeExecutorStarts: "1", unauthorizedFallbackRefused: "true" } }],
		obligation:
			"An independently authorized distinct alternative delivers; an unauthorized fallback is refused and creates no authority.",
	},
	{
		key: "Q11",
		arms: [{ arm: "R", expectedFacts: { freshOccurrenceDisposition: "executed", freshModelCalls: "2" } }],
		obligation: "A fresh occurrence and new ordinary authority are unaffected by a stale refusal/generation.",
	},
	{
		key: "Q12",
		arms: [{ arm: "R", expectedFacts: { recoveryDirective: "authorized_alternative_or_report_blocker" } }],
		obligation:
			"Actual owner/task blocker reporting for an indispensable unresolved capability; no false objective delivery.",
	},
	{
		key: "Q13",
		arms: [{ arm: "R", expectedFacts: { heldLearnOffAwait: "zero_relevant_requests" } }],
		obligation:
			"Real selected-Learn non-command and held Learn->OFF await with stale/foreign/ABA protections; a fresh OFF positive stays zero-request.",
	},
	{
		key: "Q14",
		dSubkey: "Q14_admitted_unknown_exec",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { policyRefusal: "absent", disposition: "rejected_before_execution" } },
		],
		obligation:
			"Model-facing typed projection: an unknown host-DENY reason mints no typed carrier while the denial text stays neutral.",
	},
	{
		key: "Q15",
		arms: [
			{
				arm: "R",
				expectedFacts: { policyRefused: "true", toolNames: "run_commands,execute_command" },
			},
		],
		obligation:
			"Both command tool routes keep the trusted label, no forged label and no false Completed; expansion/terminal lifecycle preserved.",
	},
	{
		key: "Q16",
		dSubkey: "Q16_not_host_deny_decision",
		arms: [
			{ arm: "D", expectedFacts: {} },
			{ arm: "R", expectedFacts: { policyRefusal: "absent" } },
		],
		obligation: "A legacy text-compatible non-host-deny cannot mint a typed refusal.",
	},
	{
		key: "Q17",
		arms: [
			{
				arm: "T",
				expectedFacts: { alm03Tests: "83", alm04Tests: "30", corpusUnchanged: "true" },
			},
		],
		obligation:
			"Existing authority and normal independently authorized work conserved; no extra classification model call; ALM-03/ALM-04 conservation.",
	},
]

/** Frozen source/qualification input roster identity (paths; digests bound at run time). */
export const ALM05_CORRESPONDENCE_INPUT_ROSTER = [
	"tools/formal-verification/verification/alm05.typed-policy-refusal.dfy",
	"tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy",
	"tools/formal-verification/verification/alm05.correspondence.manifest.ts",
	"tools/formal-verification/verification/alm05.correspondence.collectors.ts",
	"tools/formal-verification/status/alm05.correspondence.validator.ts",
	"apps/vscode/elm/learn-decision-authority/src/Domain.elm",
] as const
