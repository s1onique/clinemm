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
