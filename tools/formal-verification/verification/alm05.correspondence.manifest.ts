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
import { ALM05_SOURCE_CLOSURE_PATHS } from "./alm05.source.closure.ts"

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
			{
				arm: "E",
				// C11/W2a (c11-e-q05): the E arm now carries MEASURED runtime
				// projection facts taken from the genuine production closed
				// helper/decoder, so the cell can be validated on the applicable
				// projection/admission relation rather than on vocabulary equality
				// alone. Every value below was observed by driving the real helper.
				expectedFacts: {
					vocabularyEqual: "true",
					elmTagCount: "11",
					knownReasonAdmitted: "true",
					unknownReasonAdmitted: "false",
					everyElmTagAdmitted: "true",
					projectedStatus: "policy_refused",
					projectedExecuted: "false",
					projectedRecovery: "authorized_alternative_or_report_blocker",
					roundTripDecoded: "true",
					executedTrueRejected: "true",
				},
			},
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
			// C10/W2b (c10-r-q06b-c): observed at the REAL scoped mixed-batch
			// occurrence owner (alm05c7.q06-mixed-batch-dispatch.test.ts) —
			// the refused occurrence never reached the executor, the admitted
			// sibling reached it exactly once, the runtime classified them
			// separately, and the typed refusal carrier exists only on the
			// refused occurrence.
			{
				arm: "R",
				expectedFacts: {
					dispatchKnowledge: "scoped_mixed_batch",
					refusedDisposition: "rejected_before_execution",
					siblingDisposition: "executed",
					executorCalls: "1",
					siblingCarrier: "no_policy_refusal_on_sibling",
					refusedCarrier: "typed_policy_refusal",
				},
			},
		],
		obligation: "Partial dispatch knowledge: absence of a dispatch disposition is opaque and never synthesized.",
	},
	{
		key: "Q06c",
		dSubkey: "Q06c_started_dispatch",
		arms: [
			{ arm: "D", expectedFacts: {} },
			// C10/W2b (c10-r-q06b-c): observed at the REAL already-started state —
			// a backgrounded-run envelope through the actual receiving translator
			// yields commandExecutionDisposition "backgrounded" with
			// commandCompleted false (alm05c10.w2b.q06b-c.witness.test.ts).
			{
				arm: "R",
				expectedFacts: {
					dispatchKnowledge: "started_non_terminal",
					executionDisposition: "backgrounded",
					commandCompleted: "false",
					startedJobIdentity: "observed",
				},
			},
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
		// C10/W2c (c10-r-q09): observed at the real identity owner
		// (alm05c7.q08-terminal-replay-receiving.test.ts) — two occurrences with
		// IDENTICAL action text but distinct trusted call identities were each
		// independently decided (no inherited authority), neither was retried,
		// a repeated terminal of the same trusted identity added NO row, and no
		// request/effect equivalence classifier exists on this path, so that
		// equivalence stays UNKNOWN.
		arms: [
			{
				arm: "R",
				expectedFacts: {
					equivalenceClassifier: "absent",
					sameActionTextOccurrences: "2",
					repeatedTerminalRowsAdded: "0",
					independentAuthorityDecisions: "1",
					automaticSameActionRetries: "0",
					requestEffectEquivalence: "UNKNOWN",
				},
			},
		],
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
		// C10/W2e (c10-r-q14): the D:Q14 row is the ADMITTED refusal whose
		// dispatch knowledge is UNKNOWN (executedKnown == "unknown", never
		// "not_executed"). Observed at the real envelope/receiving seam
		// (alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts): a real
		// host_policy DENY with the CLOSED reason `authority_not_established`
		// mints the typed carrier, the adapter decodes it strictly, and the
		// receiving row keeps `policyRefused: true` while an envelope WITHOUT a
		// dispatch stamp leaves `commandExecutionDisposition` ABSENT (unknown is
		// not converted into not-executed). The unknown-reason rejection stays a
		// SEPARATE negative in the same witness, never this positive.
		arms: [
			{ arm: "D", expectedFacts: {} },
			{
				arm: "R",
				expectedFacts: {
					admittedRefusal: "typed_policy_refusal",
					refusalReason: "authority_not_established",
					carrierExecuted: "false",
					stampedOccurrenceDisposition: "rejected_before_execution",
					dispatchKnowledge: "unknown",
					executionDisposition: "absent",
					policyRefused: "true",
				},
			},
		],
		obligation:
			"Model-facing typed projection: an admitted refusal carrying unknown execution knowledge never claims not-executed; an unknown host-DENY reason mints no typed carrier.",
	},
	{
		key: "Q15",
		arms: [
			{
				arm: "R",
				expectedFacts: {
					policyRefused: "true",
					toolNames: "run_commands,execute_command",
					commandCompleted: "true",
					executionDisposition: "rejected_before_execution",
					approvalAsks: "0",
					operatorDeclineMarker: "absent",
					toolFailureMarker: "absent",
					absentMarker: "absent",
					forgedTextMarker: "absent",
					forgedEnvelopeMarker: "absent",
				},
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

/**
 * C9/R2 — HOW a cell's comparable facts RELATE to the frozen obligation.
 *
 * A cell is one (arm, key) pair. Counting cells is NOT counting semantic
 * equivalences: the C8 joined run reported `comparableCount = 36` and that
 * number was read as "36 D/E comparisons". It is not — 13 of the cells are the
 * oracle's own rows, 21 are receiving observations and 1 is a conservation
 * tally, and several of them do NOT establish the discriminating relation their
 * obligation demands. This classification makes the difference explicit and
 * machine-checked.
 *
 *   semantic_equality         the observed normalized fields are compared
 *                             EXACTLY against the frozen obligation
 *   structural_applicability  the formal abstraction has no exact runtime
 *                             transport; the cell records structural
 *                             applicability with a real executed boundary
 *   capture_insufficient      the witness that exists does NOT establish the
 *                             required discriminating relation. Such a cell is
 *                             NEVER a PASS and is never counted as comparable.
 */
export type Alm05RelationKind = "semantic_equality" | "structural_applicability" | "capture_insufficient"

/** Arms that are DECLARED not applicable for a key (no row may be supplied). */
export const ALM05_ALL_ARMS = ["D", "E", "R", "T"] as const

/**
 * The frozen per-cell relation declaration. Every one of the 36 required cells
 * appears exactly once; an undeclared cell is a manifest integrity defect and
 * the validator refuses it rather than defaulting.
 *
 * The `capture_insufficient` entries are not a weakening: they are the honest
 * record of the C8 review's own findings, which C9 adopts as open obligations.
 * Each one remains a required key in the 22-key roster (no denominator shrink);
 * what changes is that the cell can no longer be counted as a validated
 * semantic equality while its discriminating witness is missing.
 */
export const ALM05_CELL_RELATIONS: Readonly<Record<string, Alm05RelationKind>> = {
	// ---- D arm: the verified oracle's own row, verbatim (13) ----------------
	"D:Q01": "semantic_equality",
	"D:Q02": "semantic_equality",
	"D:Q03": "semantic_equality",
	"D:Q03b": "semantic_equality",
	"D:Q04": "semantic_equality",
	"D:Q05": "semantic_equality",
	"D:Q05b": "semantic_equality",
	"D:Q05c": "semantic_equality",
	"D:Q06": "semantic_equality",
	"D:Q06b": "semantic_equality",
	"D:Q06c": "semantic_equality",
	"D:Q14": "semantic_equality",
	"D:Q16": "semantic_equality",
	// ---- E arm (1) ---------------------------------------------------------
	// C9/R2 correction: the E arm currently carries ONLY the independently
	// extracted Elm-vs-TS vocabulary relation. The obligation additionally
	// requires invoking the ACTUAL closed runtime pure helper/projection on the
	// exact corresponding input and comparing the mapped fields with D
	// independently. That projection relation does not exist yet, so the cell is
	// capture-insufficient rather than a satisfied E equality.
	//
	// C10/W2a (c10-e-q05): the executed witness
	// tools/formal-verification/status/alm05c10.e-q05.witness.test.ts (8 tests)
	// now establishes BOTH halves — the 11-tag Elm-vs-TS comparison with
	// deleted/extra/changed controls AND the real closed runtime helpers
	// (isHostPolicyRefusalReason / createPolicyRefusal / decodePolicyRefusal)
	// compared field-by-field against the actual Q05_unknown_reason D oracle row.
	// The relation is nevertheless LEFT capture-insufficient: the E ROW emitted
	// by collectAlm05ECorrespondence still carries only { vocabularyEqual,
	// elmTagCount }, so re-declaring the relation would let the cell be accepted
	// on vocabulary equality alone — which is explicitly insufficient. The
	// re-declaration requires the E row facts to carry the projection comparison.
	// C11/W2a (c11-e-q05): the original proposition is preserved. The E arm now
	// emits MEASURED runtime projection facts from the genuine production closed
	// helper/decoder (known/unknown reason admission, projection status, executed
	// false, recovery directive, decoder round-trip, executed:true refusal), so
	// the cell is comparable on the projection/admission relation instead of
	// remaining capture-insufficient.
	"E:Q05": "semantic_equality",
	// ---- R arm: real receiving observations (21) ---------------------------
	"R:Q01": "semantic_equality",
	"R:Q02": "semantic_equality",
	"R:Q03": "semantic_equality",
	"R:Q03b": "semantic_equality",
	"R:Q04": "semantic_equality",
	"R:Q05": "semantic_equality",
	"R:Q05b": "semantic_equality",
	"R:Q05c": "semantic_equality",
	"R:Q06": "semantic_equality",
	// C9/R2 correction: Q06b and Q06c currently emit the SAME absent-dispatch
	// observation on different tool names. Absence-as-opaque is a useful fact,
	// but it is not evidence of distinct partial vs started dispatch states.
	// C11/W2b (c11-r-q06b-c): R:Q06b reclassified on the discriminating
	// execution at the real mixed-batch occurrence owner: the refused
	// occurrence is refused at BOTH the first and a non-first index, exactly
	// ONE admitted sibling reaches the executor (executorCalls 1), the typed
	// policy-refusal carrier exists ONLY on the refused occurrence
	// (refusedCarrier typed_policy_refusal vs siblingCarrier
	// no_policy_refusal_on_sibling), and the admitted sibling's known
	// executed state is NOT transferred to the refused occurrence. The
	// original proposition is unchanged.
	"R:Q06b": "semantic_equality",
	// R:Q06c STAYS capture_insufficient: the existing witness drives a
	// backgrounded ENVELOPE through the receiving translator, which is a
	// proxy, and the ACT requires real started/effect identity at the owning
	// boundary - an envelope alone is not equivalence.
	"R:Q06c": "capture_insufficient",
	"R:Q07": "semantic_equality",
	"R:Q08": "semantic_equality",
	// C11/W2c (c11-r-q09): the original proposition is preserved. The C10 replay
	// witness now supplies a discriminating execution that the C9/R2 observation
	// lacked: the same trusted call id terminal replay adds NO row
	// (repeatedTerminalRowsAdded measured 0), two distinct calls with IDENTICAL
	// action text were each independently decided and neither retried
	// (independentAuthorityDecisions 1, automaticSameActionRetries 0, execute
	// never called), no equivalence classifier exists on this receiving path so
	// request/effect equivalence stays UNKNOWN, and the emitted row is bound in
	// the campaign observation run with run/source/witness provenance.
	"R:Q09": "semantic_equality",
	"R:Q10": "semantic_equality",
	"R:Q11": "semantic_equality",
	// C9/R2 correction: checking a formatted string that CONTAINS a blocker
	// directive does not demonstrate owner delivery, an unsuccessful objective
	// outcome or independent-work eligibility.
	"R:Q12": "capture_insufficient",
	"R:Q13": "semantic_equality",
	// C11/W2e (c11-r-q14): STRUCTURAL APPLICABILITY, not equality. The formal
	// Q14 abstraction (admitted_unknown_exec) has NO exact runtime transport:
	// the receiving translator types commandExecutionDisposition as the closed
	// union "executed" | "rejected_before_execution" | "backgrounded" |
	// undefined (message-translator.ts:2684) and its else branch assigns
	// undefined (2697) under the explicit no-synthesis rule - there is NO
	// "unknown" member. Unknown execution can therefore only exist as ABSENT
	// (a missing dispatch stamp), never as a typed admitted state, so no
	// semantic equality can be invented. What IS established at the real
	// owner: the typed carrier, the strict adapter decode and the receiving
	// row (policyRefused true, carrier executed false, disposition absent),
	// with the unknown-reason/no-carrier case kept as a SEPARATE negative and
	// a forged executed flag refused. The original proposition is unchanged.
	"R:Q14": "structural_applicability",
	// C9/R2 correction: both routes carrying a marker alone does not establish
	// the renderer/lifecycle relation or the forged-label controls.
	"R:Q15": "capture_insufficient",
	"R:Q16": "semantic_equality",
	// ---- T arm: conservation (1) -------------------------------------------
	"T:Q17": "semantic_equality",
}

/**
 * Frozen source/qualification input roster identity (paths; digests bound at
 * run time).
 *
 * C9/R3: derived from the ONE canonical closure (`alm05.source.closure.ts`), the
 * same list the native composed roster uses, so the two rosters can never
 * disagree and no observation is relabelled across a different digest.
 */
export const ALM05_CORRESPONDENCE_INPUT_ROSTER = ALM05_SOURCE_CLOSURE_PATHS
