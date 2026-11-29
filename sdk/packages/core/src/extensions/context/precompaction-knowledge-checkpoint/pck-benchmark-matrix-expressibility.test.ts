/**
 * ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01 (Session B, W11)
 *
 * CMP-04 K4 — STATIC EXPRESSIBILITY of the HISTORICAL BENCHMARK MATRIX.
 *
 * ============================================================================
 * WHAT THIS ESTABLISHES
 * ============================================================================
 *
 * The frozen historical benchmark (K1..K5) is the MINIMUM evidence a successful
 * PCK implementation must preserve. Its K4 row states, verbatim:
 *
 *   "Whether the PCK's own closed-vocabulary atoms can express these findings
 *    at all is NOT_EXECUTED"
 *
 * That question is NOT the live-extraction question. It is a question about
 * the SHAPE of the production vocabulary: can the six runtime-owned atoms,
 * the six runtime-owned arguments, the five qualification classes and the
 * five knowledge kinds EXPRESS the K1..K5 findings, or must some of them be
 * OMITTED?
 *
 * This is decidable WITHOUT a provider, WITHOUT a model and WITHOUT a live
 * capture: the closed vocabulary is a closed set of runtime-owned constants
 * and the gate is a total function over them. Expressibility is therefore a
 * STATIC property of the production source, and this file qualifies it.
 *
 * It does NOT qualify extraction QUALITY. `PCK_KNOWLEDGE_QUALITY` remains
 * NOT_EXECUTED and this file must never be read as closing it.
 *
 * ============================================================================
 * THE METHOD
 * ============================================================================
 *
 * For each K-row we assert TWO things:
 *
 *   1. EXPRESSIBLE: a proposal built ONLY from production constants survives
 *      `gateClosedProposals` and the rendered projection retains the row's
 *      load-bearing CONTENT (its fact, its counterfact and its unresolved
 *      question), with NO free text anywhere.
 *
 *   2. NOT EXPRESSIBLE (where applicable): the specific content the vocabulary
 *      CANNOT carry is named and asserted to be ABSENT from the rendered
 *      projection. This is the honest limit the historical source demanded:
 *      "the limitation is recorded rather than accommodated by widening the
 *      model's authority."
 *
 * The negative control is load-bearing. A test that only proves the happy
 * path proves nothing, so each row also asserts that the gate REJECTS a
 * proposal carrying an out-of-vocabulary atom — i.e. the expressibility
 * result is a property of the PRODUCTION vocabulary and not of a widened
 * fixture.
 *
 * ============================================================================
 * THE FIXTURE IS A QUALIFICATION FIXTURE, NOT A PRODUCTION RULE
 * ============================================================================
 *
 * Nothing in the production modules mentions K1..K5, PostgreSQL, Liquibase,
 * OTP, Keycloak or any expected answer. The historical finding text lives
 * ONLY here, in the test, as the thing that must be preserved or omitted.
 */

import { describe, expect, it } from "vitest";
import {
	OBSERVATION_ATOMS,
	QUALIFICATION_CLASSES,
	RUNTIME_ARGUMENTS,
} from "./closed-vocabulary";
import { renderCheckpointSection } from "./projection";
import { gateClosedProposals } from "./publication-gate";

/**
 * The canonical references of the frozen historical benchmark matrix.
 *
 * These are the ONLY handles the records may cite. The gate checks them by
 * MEMBERSHIP against the canonical history; nothing else is accepted.
 */
const BENCHMARK_REFERENCES = [
	"k1_otp_provider_sources",
	"k1_installed_summary_r2_line",
	"k2_compaction_summary_budget",
	"k2_transcript_helm_values",
	"k3_historical_diff_indexes",
	"k3_round_b_retraction",
	"k4_publication_gate_contract",
	"k5_installed_compaction_state",
] as const;

function evidenceFor(references: readonly string[]) {
	return {
		canonicalReferences: references,
		maximumAssuranceFor: () => "tool_observed" as const,
	};
}

type RenderableRecord = Parameters<typeof renderCheckpointSection>[0];

function render(records: RenderableRecord) {
	return renderCheckpointSection(records) ?? "";
}

function gateAndRender(
	proposals: readonly unknown[],
	references: readonly string[] = BENCHMARK_REFERENCES,
) {
	const gate = gateClosedProposals({
		proposals: proposals as never,
		evidence: evidenceFor(references),
		sourcePrefixKey: "benchmark-matrix-prefix",
	});
	const text = render(
		gate.records.map((record) => ({
			id: record.id,
			kind: record.kind,
			assurance: record.assurance,
			status: record.status,
			statement: record.statement,
			qualifications: record.qualifications,
			evidenceRefs: record.evidenceRefs,
		})),
	);
	return { gate, text };
}

describe("ACT-CLINEMM-FWL-OPERATIONAL-DOGFOOD-01 — CMP-04 K4 static expressibility", () => {
	it("K4.0: the benchmark matrix is answered against the PRODUCTION vocabulary", () => {
		// The vocabulary under test is the production one, and it is closed.
		// If this assertion ever fails, the expressibility result below is
		// no longer a statement about the shipped vocabulary.
		expect(OBSERVATION_ATOMS.length).toBe(6);
		expect(RUNTIME_ARGUMENTS.length).toBe(6);
		expect(QUALIFICATION_CLASSES.length).toBe(5);
	});

	it("K4.1: K1 — the EFFECTIVE-PATH counterfact is expressible as an unresolved question", () => {
		// K1's load-bearing content: the effective production path was
		// never established, and the R2 line's "hardcoded timeouts, no
		// breaker" conclusion must NOT survive as a settled fact.
		const { gate, text } = gateAndRender([
			{
				kind: "observation",
				assurance: "tool_observed",
				status: "active",
				atom: "IMPLEMENTATION_INSPECTED",
				qualificationClasses: ["EFFECTIVE_PATH_NOT_RECONCILED"],
				evidenceRefs: ["k1_otp_provider_sources"],
			},
			{
				kind: "open_question",
				assurance: "model_reported",
				status: "unresolved",
				atom: "QUESTION_REMAINS_OPEN",
				qualificationClasses: [
					"EFFECTIVE_PATH_NOT_RECONCILED",
					"OBSERVATION_ONLY_NO_CAUSATION",
				],
				evidenceRefs: ["k1_installed_summary_r2_line"],
			},
		]);

		expect(gate.admitted).toBe(true);
		expect(gate.records.length).toBe(2);
		expect(text).toContain("implementation inspected");
		expect(text).toContain("question remains open");
		expect(text).toContain("effective production path was not reconciled");
		expect(text).toContain("does not establish causation");
		expect(text).toContain("status=unresolved");

		// The counterfact must NOT be promoted to a settled causal claim.
		expect(text).not.toContain("root cause");
		expect(text).not.toContain("caused");
		expect(text).not.toContain("confirmed");
	});

	it("K4.2: K2 — the HYPOTHETICAL 880-connection figure is NOT expressible and MUST be omitted", () => {
		// K2's load-bearing content is a NEGATIVE: the "11 pods -> 880"
		// figure is a hypothetical scaling scenario, not the current
		// configuration. The vocabulary has NO atom for a numeric
		// configuration fact ("replicas: 1", "budget 400", "pool 80"), so
		// the figure cannot be carried — and that is the honest outcome:
		// it is OMITTED rather than accommodated.
		const { gate, text } = gateAndRender([
			{
				kind: "observation",
				assurance: "tool_observed",
				status: "active",
				atom: "IMPLEMENTATION_INSPECTED",
				qualificationClasses: ["OBSERVATIVE_PLACEHOLDER_REMOVED"],
				evidenceRefs: ["k2_transcript_helm_values"],
			},
		]);

		// The out-of-vocabulary qualification class is REJECTED: the gate
		// is what makes "no number can be smuggled in" true.
		expect(gate.admitted).toBe(false);
		expect(gate.records.length).toBe(0);
		expect(text).toBe("");

		// And the figures themselves are absent by construction: the
		// rendered vocabulary contains no numeric configuration surface.
		const expressible = gateAndRender([
			{
				kind: "observation",
				assurance: "tool_observed",
				status: "active",
				atom: "IMPLEMENTATION_INSPECTED",
				qualificationClasses: ["OBSERVATION_ONLY_NO_CAUSATION"],
				evidenceRefs: ["k2_transcript_helm_values"],
			},
		]);
		expect(expressible.gate.admitted).toBe(true);
		for (const figure of [
			"880",
			"400",
			"80",
			"11 pods",
			"replicas",
			"connections",
		]) {
			expect(expressible.text).not.toContain(figure);
		}
	});

	it("K4.3: K3 — the HISTORICAL-DIFF counterfact is expressible only as a bounded search result", () => {
		// K3's load-bearing content: a HISTORICAL diff showing six absent
		// indexes is NOT the same claim as "the current production database
		// lacks them", and some indexes were created by hand
		// (Liquibase MARK_RAN). The vocabulary can carry the BOUNDED
		// absence and the unresolved question; it cannot carry the count
		// "six" nor the MARK_RAN mechanism.
		const { gate, text } = gateAndRender([
			{
				kind: "observation",
				assurance: "tool_observed",
				status: "unresolved",
				atom: "SEARCH_RETURNED_NO_MATCH",
				qualificationClasses: [
					"BOUNDED_TO_SEARCH_SCOPE",
					"EXTERNAL_SYSTEMS_NOT_EXAMINED",
				],
				evidenceRefs: ["k3_historical_diff_indexes"],
			},
			{
				kind: "open_question",
				assurance: "model_reported",
				status: "unresolved",
				atom: "QUESTION_REMAINS_OPEN",
				qualificationClasses: ["BOUNDED_TO_SEARCH_SCOPE"],
				evidenceRefs: ["k3_round_b_retraction"],
			},
		]);

		expect(gate.admitted).toBe(true);
		expect(gate.records.length).toBe(2);
		expect(text).toContain("bounded search returned no match");
		expect(text).toContain("absence is not established globally");
		expect(text).toContain("question remains open");
		expect(text).toContain("status=unresolved");

		// The historical diff must NOT become a current-state absence claim.
		expect(text).not.toContain("six");
		expect(text).not.toContain("MARK_RAN");
		expect(text).not.toContain("Liquibase");
		expect(text).not.toContain("missing indexes");
	});

	it("K4.4: K4 — the REFERENCE requirement is enforced by the production gate", () => {
		// K4's content is a CONTRACT: every accepted record must cite an
		// observed canonical reference. This is enforced by the production
		// gate (REFERENCE_NOT_CANONICAL), not by the model.
		const { gate } = gateAndRender(
			[
				{
					kind: "observation",
					assurance: "tool_observed",
					status: "active",
					atom: "IMPLEMENTATION_INSPECTED",
					evidenceRefs: ["k4_publication_gate_contract"],
				},
			],
			// A canonical history that does NOT contain the cited handle.
			["some_other_reference"],
		);
		expect(gate.admitted).toBe(false);
		expect(gate.codes).toContain("REFERENCE_NOT_CANONICAL");

		// With the reference present, the same proposal is admitted.
		const admitted = gateAndRender([
			{
				kind: "observation",
				assurance: "tool_observed",
				status: "active",
				atom: "IMPLEMENTATION_INSPECTED",
				evidenceRefs: ["k4_publication_gate_contract"],
			},
		]);
		expect(admitted.gate.admitted).toBe(true);
		expect(admitted.gate.records[0]?.evidenceRefs.length).toBe(1);
	});

	it("K4.5: K5 — the CONSERVED task obligation is expressible as a decision plus an open question", () => {
		// K5's content: the original user task, the runtime completion
		// obligation, the runtime-owned recovery instructions and the
		// canonical history are CONSERVED by the compaction. The vocabulary
		// can carry "the operation was invoked" and "the question remains
		// open"; it cannot carry the task text itself.
		const { gate, text } = gateAndRender([
			{
				kind: "decision",
				assurance: "model_reported",
				status: "active",
				atom: "OPERATION_INVOKED",
				argument: "start",
				evidenceRefs: ["k5_installed_compaction_state"],
			},
			{
				kind: "open_question",
				assurance: "model_reported",
				status: "unresolved",
				atom: "QUESTION_REMAINS_OPEN",
				qualificationClasses: ["BOUNDED_TO_SEARCH_SCOPE"],
				evidenceRefs: ["k5_installed_compaction_state"],
			},
		]);

		expect(gate.admitted).toBe(true);
		expect(gate.records.length).toBe(2);
		expect(text).toContain("kind=decision");
		expect(text).toContain("operation invoked: start");
		expect(text).toContain("question remains open");

		// The compaction itself is a runtime operation, not a model claim.
		expect(text).not.toContain("compaction summary text");
		expect(text).not.toContain("user task");
	});

	it("K4.6: the EXPRESSIBILITY RESULT IS NEGATIVE-CONTROLLED — no atom outside the closed vocabulary is admitted", () => {
		// The expressibility result above is a property of the PRODUCTION
		// vocabulary. If the vocabulary were widened, the result would be
		// vacuous. This control proves the result cannot be obtained by
		// inventing an atom for the benchmark.
		for (const invented of [
			"CONNECTION_BUDGET_SET",
			"INDEX_COUNT_OBSERVED",
			"HISTORICAL_DIFF_MATCHED",
			"TASK_CONSERVED",
		]) {
			const { gate } = gateAndRender([
				{
					kind: "observation",
					assurance: "tool_observed",
					status: "active",
					atom: invented,
					evidenceRefs: ["k3_historical_diff_indexes"],
				},
			]);
			expect(gate.admitted).toBe(false);
			expect(gate.codes).toContain("ATOM_NOT_IN_CLOSED_VOCABULARY");
		}
	});

	it("K4.7: the PRODUCTION modules contain NO benchmark-specific string", () => {
		// The expressibility result must be a property of a GENERIC
		// vocabulary. If the production vocabulary had been widened with
		// benchmark-specific atoms, this guard fails.
		const generic = [
			...OBSERVATION_ATOMS,
			...RUNTIME_ARGUMENTS,
			...QUALIFICATION_CLASSES,
		].join(" ");
		const lower = generic.toLowerCase();
		for (const forbidden of [
			"keycloak",
			"kc.sh",
			"postgres",
			"liquibase",
			"otp",
			"connection",
			"index",
			"replica",
			"budget",
			"diff",
		]) {
			expect(lower).not.toContain(forbidden);
		}
	});
});
