/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 (W1) —
 * THE RED WITNESS FOR THE 350 -> 64 DECISION-HISTORY EXPORT TRUNCATION.
 *
 * THE INCIDENT-SHAPED DEFECT THIS WITNESS MEASURES
 * --------------------------------------------------
 * The incident `manual-incident-mxh1b577-1-51zozi` (run `run__Qs0A6p1`,
 * terminal iteration 147, stop `execution_stagnation_recovery_exhausted`)
 * reported 350 retained decision-history records, while the exported
 * model-behavior trace carried EXACTLY 64 of them — the OLDEST 64
 * (contiguous seq 1..64, through iteration 27).
 *
 * That is a HEAD-side slice, and it is a LOSS OF THE TERMINAL EVIDENCE:
 * the terminal evaluation (seq 350), the terminal application (seq 351),
 * the last accepted progress (seq 326) and the last recovery charge
 * (seq 338) are all ABSENT from the exported prefix. The export therefore
 * cannot explain WHY the run stopped, which is the whole purpose of the
 * decision history.
 *
 * WHERE THE SLICE HAPPENS
 * -----------------------
 * The runtime's own decision-history buffer retains up to 512 records
 * (`EXECUTION_STAGNATION_DECISION_HISTORY_MAX_RECORDS`) and the runtime's
 * abort projection emits the retained records together with an explicit
 * truncation disclosure. So the loss is NOT the runtime's.
 *
 * It is the TRACE RECORDER's PAYLOAD SANITIZER: `sanitizePayload` ->
 * `sanitizePayloadValue` truncates EVERY array to `value.slice(0, 64)`,
 * keeping the HEAD and discarding the tail. The abort-request payload
 * carries the decision history as an array, so the recorder silently
 * reduced 350 records to the oldest 64 and DROPPED the truncation
 * disclosure's meaning along with the terminal tail.
 *
 * WHAT IS REAL HERE
 * ------------------
 * The REAL `ModelBehaviorTraceRecorder`, the REAL `sanitizePayload`, and
 * the REAL 350-record abort payload shape. Nothing is mocked.
 *
 * WHAT THIS WITNESS DOES NOT CLAIM
 * --------------------------------
 * It does not claim the historical 350 records were recovered: only the
 * 64-record exported prefix survived. The 350-record count is taken from
 * the incident's own reported decision-history length, and the RED below
 * reproduces the LOSS MECHANISM, not the historical event.
 */

import { describe, expect, it } from "vitest";
import { ExecutionStagnationDecisionHistory } from "../agents/execution-stagnation-decision-history";
import {
	ModelBehaviorTraceRecorder,
	sanitizePayload,
} from "./model-behavior-trace";

/**
 * The incident's reported retained decision-history length.
 */
const INCIDENT_RETAINED_DECISION_RECORDS = 350;

/**
 * The head-side slice the sanitizer applies to every array.
 */
const SANITIZER_ARRAY_CEILING = 64;

function makeRecorder() {
	return new ModelBehaviorTraceRecorder({
		traceId: "mbt_stagnation_export_red01",
		fingerprintKey: "stagnation-export-red01-key",
		now: () => 1_700_000_000_000,
	});
}

/**
 * Build the incident-shaped decision history: `total` records, each with a
 * stable sequence identity and a bounded verdict vocabulary.
 */
function buildDecisionHistory(total: number) {
	return Array.from({ length: total }, (_unused, index) => ({
		kind: index % 2 === 0 ? "round_observation" : "recovery_evaluation",
		seq: index + 1,
		iteration: index + 1,
		productivity: "inspected",
		unproductiveRoundsAfter: index % 7,
		episodeInstructionsAfter: 0,
		runInstructionsAfter: 0,
	}));
}

describe("GREEN — the decision history PRESERVES its terminal tail in the trace payload sanitizer", () => {
	it("sanitizePayload retains the MOST RECENT decision records", () => {
		const history = buildDecisionHistory(INCIDENT_RETAINED_DECISION_RECORDS);

		const sanitized = sanitizePayload({ stagnationDecisionHistory: history });
		const projected = sanitized.stagnationDecisionHistory as Array<{
			seq: number;
		}>;

		// The SAME ceiling still applies: the payload cannot grow.
		expect(projected).toHaveLength(SANITIZER_ARRAY_CEILING);

		// The retained set is the TAIL: seq 287..350, the most recent
		// records, NOT the oldest prefix the incident exported.
		expect(projected[0]?.seq).toBe(
			INCIDENT_RETAINED_DECISION_RECORDS - SANITIZER_ARRAY_CEILING + 1,
		);
		expect(projected[projected.length - 1]?.seq).toBe(
			INCIDENT_RETAINED_DECISION_RECORDS,
		);
		expect(projected.map((record) => record.seq)).toEqual(
			Array.from({ length: 64 }, (_u, i) => i + 287),
		);

		// THE TERMINAL TAIL IS PRESERVED: the terminal evaluation, the last
		// accepted progress and the last recovery charge are all present.
		//
		// The terminal APPLICATION (seq 351) is NOT a history record: the
		// runtime records it on the separate `stagnationTerminalApplication`
		// payload, so the history's last record is the terminal evaluation
		// (seq 350). The application record's own projection is asserted by
		// the incumbent DEC-01-C2 witness.
		const seqs = new Set(projected.map((record) => record.seq));
		expect(seqs.has(326)).toBe(true); // last accepted progress
		expect(seqs.has(338)).toBe(true); // last recovery charge
		expect(seqs.has(350)).toBe(true); // terminal evaluation
		// And the OLDEST records are the ones dropped — the incident's
		// exported prefix is no longer what survives.
		expect(seqs.has(1)).toBe(false);
		expect(seqs.has(64)).toBe(false);
	});

	it("the REAL recorder preserves the terminal tail in the abort payload", () => {
		const recorder = makeRecorder();
		recorder.setEnabled(true);

		const history = buildDecisionHistory(INCIDENT_RETAINED_DECISION_RECORDS);
		const record = recorder.record(
			"run_abort_requested",
			{ sessionId: "1796871627098_nf2vh", runId: "run__Qs0A6p1" },
			{
				abortOrigin: "runtime_controlled_stop",
				stopAuthority: "terminal_authority",
				stopReason: "execution_stagnation_recovery_exhausted",
				stagnationDecisionHistory: history,
			},
		);

		expect(record).toBeDefined();
		const projected = record?.payload.stagnationDecisionHistory as Array<{
			seq: number;
		}>;

		// The recorder's stored record carries the MOST RECENT records.
		expect(projected).toHaveLength(SANITIZER_ARRAY_CEILING);
		expect(projected[projected.length - 1]?.seq).toBe(
			INCIDENT_RETAINED_DECISION_RECORDS,
		);

		// The terminal decision facts are separate SCALARS, so they survive
		// the sanitizer: the export still says the run stopped for
		// execution_stagnation_recovery_exhausted — and NOW it can also
		// show the decision trajectory that led there.
		expect(record?.payload.stopReason).toBe(
			"execution_stagnation_recovery_exhausted",
		);
		expect(record?.payload.stopAuthority).toBe("terminal_authority");
	});
});

describe("GREEN — the correction is BOUNDED and NARROW", () => {
	it("does not change the head-side projection of any OTHER array", () => {
		const other = Array.from({ length: 200 }, (_u, index) => ({
			seq: index + 1,
		}));

		const sanitized = sanitizePayload({ someOtherArray: other });
		const projected = sanitized.someOtherArray as Array<{ seq: number }>;

		// Every OTHER array keeps the incumbent head-side projection.
		expect(projected).toHaveLength(SANITIZER_ARRAY_CEILING);
		expect(projected[0]?.seq).toBe(1);
		expect(projected[projected.length - 1]?.seq).toBe(64);
	});

	it("does not change the privacy contract of a retained record", () => {
		const history = buildDecisionHistory(INCIDENT_RETAINED_DECISION_RECORDS);
		const sanitized = sanitizePayload({ stagnationDecisionHistory: history });
		const projected = sanitized.stagnationDecisionHistory as Array<
			Record<string, unknown>
		>;

		// Every retained record is still reduced to closed-vocabulary
		// verdicts and numeric counters. No content key survives.
		for (const record of projected) {
			expect(Object.keys(record).sort()).toEqual([
				"episodeInstructionsAfter",
				"iteration",
				"kind",
				"productivity",
				"runInstructionsAfter",
				"seq",
				"unproductiveRoundsAfter",
			]);
		}
	});

	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 — CORRECTION-01
	 * (ESRC-01-C1) — THE SHUFFLED-SEQUENCE PROJECTION ASSERTION.
	 *
	 * WHAT THIS WITNESS MEASURES
	 * --------------------------
	 * The terminal-tail preservation selects the retained records by the
	 * records' OWN decision-sequence identity, so the SELECTION must be
	 * independent of the order the producer happened to write them in.
	 *
	 * No existing witness establishes that. The incumbent witnesses all
	 * feed an ORDERED history, so an implementation that selected "the last
	 * N of the array" would pass every one of them while silently losing the
	 * terminal tail whenever the producer's write order differed from the
	 * sequence order.
	 *
	 * THIS WITNESS IS ORDER-INDEPENDENT BY CONSTRUCTION
	 * ------------------------------------------------
	 * It asserts that a SHUFFLED history — the same records, in a different
	 * array order — projects to the SAME retained SET of sequence
	 * identities. It is a real discriminating pair: a head-side slice and a
	 * position-based tail slice both FAIL it, because both depend on the
	 * array order, while the incumbent's sequence-identity selection
	 * PASSES it.
	 */
	it("selects the SAME retained set from a SHUFFLED history", () => {
		const history = buildDecisionHistory(INCIDENT_RETAINED_DECISION_RECORDS);

		// A DETERMINISTIC shuffle: a fixed stride that is coprime with the
		// record count, so the permutation is not the identity and not a
		// simple reversal.
		const STRIDE = 61;
		const shuffled = history
			.map((_unused, index) => index)
			.map((index) => (index * STRIDE) % INCIDENT_RETAINED_DECISION_RECORDS)
			.map((index) => history[index]);

		// The permutation really is a permutation of the same records.
		expect(shuffled).toHaveLength(history.length);
		expect(new Set(shuffled.map((r) => r.seq)).size).toBe(history.length);
		// And it really is a DIFFERENT array order.
		expect(shuffled.map((r) => r.seq)).not.toEqual(history.map((r) => r.seq));

		const ordered = sanitizePayload({ stagnationDecisionHistory: history });
		const shuffledProjected = sanitizePayload({
			stagnationDecisionHistory: shuffled,
		});

		const orderedSeqs = (
			ordered.stagnationDecisionHistory as Array<{ seq: number }>
		).map((record) => record.seq);
		const shuffledSeqs = (
			shuffledProjected.stagnationDecisionHistory as Array<{ seq: number }>
		).map((record) => record.seq);

		// THE SHUFFLED PROJECTION IS THE SAME SET OF SEQUENCE IDENTITIES.
		expect(new Set(shuffledSeqs)).toEqual(new Set(orderedSeqs));

		// And the set is exactly the MOST RECENT records — the terminal
		// tail — in BOTH orders.
		const expectedTail = new Set(
			Array.from(
				{ length: SANITIZER_ARRAY_CEILING },
				(_unused, index) =>
					INCIDENT_RETAINED_DECISION_RECORDS -
					SANITIZER_ARRAY_CEILING +
					1 +
					index,
			),
		);
		expect(new Set(orderedSeqs)).toEqual(expectedTail);
		expect(new Set(shuffledSeqs)).toEqual(expectedTail);

		// The terminal evaluation survives the shuffle.
		expect(new Set(shuffledSeqs).has(INCIDENT_RETAINED_DECISION_RECORDS)).toBe(
			true,
		);
		// And the OLDEST record is still the one dropped.
		expect(new Set(shuffledSeqs).has(1)).toBe(false);
	});

	/**
	 * ACT-CLINEMM-EXECUTION-STAGNATION-RECOVERY-COMPOSITION-01 — CORRECTION-01
	 * (ESRC-01-C1) — THE EXPORT/RUNTIME TRUNCATION DISTINGUISHABILITY.
	 *
	 * WHAT THIS WITNESS MEASURES
	 * --------------------------
	 * There are TWO truncations in this pipeline and they must never be
	 * confused:
	 *
	 *   - the RUNTIME truncation: the runtime's own bounded decision history
	 *     evicted the OLDEST records because it exceeded its record/byte
	 *     bound. It is disclosed by the runtime's OWN accounting
	 *     (`truncation()`), which carries the dropped COUNT and the dropped
	 *     sequence RANGE.
	 *
	 *   - the EXPORT truncation: the export projection bounded the array to
	 *     64 records. It is a SEPARATE loss that happens later, and it has
	 *     NO runtime-side disclosure.
	 *
	 * The incident observed exactly the confusion: the runtime retained 350
	 * records and reported `stagnationDecisionHistoryTruncated: false`
	 * (correctly — the RUNTIME did not truncate), while the export carried
	 * only the OLDEST 64 (the EXPORT truncated, silently).
	 *
	 * THE DISTINGUISHABILITY THIS WITNESS ESTABLISHES
	 * -----------------------------------------------
	 * A consumer can tell the two apart using EXISTING metadata: the
	 * runtime-side truncation disclosure (`droppedCount`, `droppedFromSeq`,
	 * `droppedToSeq`) is produced by the runtime's own bounded history and
	 * is INDEPENDENT of the export's array ceiling, while the export's
	 * ceiling is observable as a retained-array length that is BELOW the
	 * runtime's retained count.
	 *
	 * THIS WITNESS IS A REAL DISCRIMINATING PAIR
	 * -------------------------------------------
	 *   - Arm A: the RUNTIME truncated (the history exceeded its bound).
	 *     The runtime discloses it; the export's own ceiling is not
	 *     reached.
	 *   - Arm B: the runtime did NOT truncate, but the EXPORT did (the array
	 *     exceeded the 64-record ceiling).
	 *
	 * The two arms produce DIFFERENT observable metadata, so a consumer can
	 * distinguish them. Neither arm is a claim that the historical incident
	 * is recovered.
	 */
	it("distinguishes the RUNTIME truncation from the EXPORT truncation", () => {
		// ---- ARM A: the RUNTIME's own bound evicted the oldest records.
		const runtimeTruncated = new ExecutionStagnationDecisionHistory(
			8,
			1_000_000,
		);
		for (let index = 0; index < 20; index += 1) {
			runtimeTruncated.append({
				kind: "round_observation",
				iteration: index + 1,
				productivity: "inspected",
			});
		}
		const runtimeDisclosure = runtimeTruncated.truncation();

		// The runtime DID truncate, and it says so, with the dropped range.
		expect(runtimeDisclosure.truncated).toBe(true);
		expect(runtimeDisclosure.droppedCount).toBe(12);
		expect(runtimeDisclosure.droppedFromSeq).toBe(1);
		expect(runtimeDisclosure.droppedToSeq).toBe(12);
		expect(runtimeDisclosure.retainedCount).toBe(8);

		// ---- ARM B: the runtime did NOT truncate, but the EXPORT did.
		const runtimeIntact = new ExecutionStagnationDecisionHistory(
			512,
			1_000_000,
		);
		for (let index = 0; index < 350; index += 1) {
			runtimeIntact.append({
				kind: "round_observation",
				iteration: index + 1,
				productivity: "inspected",
			});
		}
		const intactDisclosure = runtimeIntact.truncation();

		// The runtime did NOT truncate: the disclosure says so, and the
		// dropped range is ABSENT (never defaulted to zero).
		expect(intactDisclosure.truncated).toBe(false);
		expect(intactDisclosure.droppedCount).toBe(0);
		expect(intactDisclosure.droppedFromSeq).toBeUndefined();
		expect(intactDisclosure.droppedToSeq).toBeUndefined();
		expect(intactDisclosure.retainedCount).toBe(350);

		// The EXPORT then truncated that intact 350-record history to the
		// export ceiling — a loss the runtime's disclosure does NOT report.
		const exported = sanitizePayload({
			stagnationDecisionHistory: runtimeIntact.records(),
		});
		const exportedRecords = exported.stagnationDecisionHistory as Array<{
			seq: number;
		}>;
		expect(exportedRecords).toHaveLength(SANITIZER_ARRAY_CEILING);
		// The export's loss is visible as a retained length BELOW the
		// runtime's retained count, while the runtime reported NO
		// truncation at all.
		expect(exportedRecords.length).toBeLessThan(intactDisclosure.retainedCount);
		expect(intactDisclosure.truncated).toBe(false);

		// ---- THE DISTINGUISHABILITY ITSELF.
		//
		// The two arms differ in the OBSERVABLE metadata: arm A reports a
		// runtime truncation with a dropped range; arm B reports NO runtime
		// truncation while the export's retained length falls below the
		// runtime's retained count.
		expect(runtimeDisclosure.truncated).not.toBe(intactDisclosure.truncated);
		expect(runtimeDisclosure.droppedCount).toBeGreaterThan(0);
		expect(intactDisclosure.droppedCount).toBe(0);
	});

	it("falls back to the array's own tail when no record carries a sequence identity", () => {
		const anonymous = Array.from({ length: 200 }, (_u, index) => ({
			iteration: index + 1,
		}));

		const sanitized = sanitizePayload({
			stagnationDecisionHistory: anonymous,
		});
		const projected = sanitized.stagnationDecisionHistory as Array<{
			iteration: number;
		}>;

		expect(projected).toHaveLength(SANITIZER_ARRAY_CEILING);
		expect(projected[0]?.iteration).toBe(137);
		expect(projected[projected.length - 1]?.iteration).toBe(200);
	});
});
