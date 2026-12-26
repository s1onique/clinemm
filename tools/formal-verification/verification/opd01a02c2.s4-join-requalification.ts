/**
 * ACT-CLINEMM-OPD-01-A02-C2-POST-ESPC-INTEGRATION-REQUALIFICATION-01 — S4.
 *
 * ADDITIVE terminal-occurrence attribution join witness for the NEW independent
 * reconnaissance-continuation-exhausted cause.
 *
 * WHY THIS FILE IS ADDITIVE. The incumbent C5-C5 correspondence driver
 * (`opd01c5c5.correspondence.ts`) is manifest-bound as `driver:c5c5` inside the
 * frozen 56-entry A02 roster. Editing it would drift a FIFTH subject and widen
 * the ACT's authorized four-subject scope. This file therefore REUSES the
 * incumbent retained-runtime-terminal mechanism (the real
 * `ModelBehaviorTraceRecorder` retention feed, capture/observe functions and the
 * real `getRetainedAppliedStopEvidence -> exact occurrence join` read back via
 * `readTerminalOccurrenceAttribution`) WITHOUT touching that bound driver.
 *
 * Classification: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. NOT LIVE.
 */
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../apps/vscode/node_modules/@cline/core/dist/index.js";
import { ModelBehaviorTraceRecorder } from "../../../apps/vscode/node_modules/@cline/shared/dist/index.js";
import { readTerminalOccurrenceAttribution } from "../../../apps/vscode/src/sdk/terminal-occurrence-attribution.ts";

const SESSION = "1797832451200_opda02c2s4";
const OLD = "execution_stagnation_recovery_exhausted" as const;
const NEW =
	"execution_stagnation_reconnaissance_continuation_exhausted" as const;
const UNRECOGNISED = "execution_stagnation_made_up_reason" as const;

type StopOutcome = "applied" | "requested" | "not_applied";

/** Feed ONE retained runtime terminal for `runId`, with a typed cause. */
function retain(
	runId: string,
	options: {
		readonly repeat?: number;
		readonly stopReason?: string;
		readonly outcome?: StopOutcome | null;
		readonly status?: string;
	} = {},
): void {
	const repeat = options.repeat ?? 1;
	const stopReason = options.stopReason ?? OLD;
	const outcome = options.outcome === undefined ? "applied" : options.outcome;
	const status = options.status ?? "aborted";
	_resetSdkAbortCauseRetention();
	const recorder = new ModelBehaviorTraceRecorder();
	recorder.setEnabled(true);
	setSdkAbortCauseRecordProvider(() => recorder.getRecords());
	const store = (event: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(
			event as never,
			{ sessionId: SESSION, modelRequestId: "req_opda02c2s4", runId },
			payload,
		);
		observeSdkAbortCauseRecord(stored);
		captureSdkAbortCauseSnapshot(stored);
	};
	for (let i = 0; i < repeat; i++) {
		store("model_request_start", {});
		// `outcome: null` OMITS the stagnationTerminalOutcome key (partial evidence).
		store("run_terminated", {
			status,
			stopReason,
			...(outcome !== null ? { stagnationTerminalOutcome: outcome } : {}),
			stagnationTerminalEvaluationSeq: 7,
		});
	}
}

interface Field {
	readonly id: string;
	readonly expected: unknown;
	readonly observed: unknown;
	readonly pass: boolean;
}

function field(id: string, expected: unknown, observed: unknown): Field {
	return {
		id,
		expected,
		observed,
		pass: JSON.stringify(expected) === JSON.stringify(observed),
	};
}

const doneEvent = { type: "done", reason: "aborted" };

/** Read back the exact-occurrence join typed projection for one observation. */
function observed(
	occurrence: string | undefined,
): ReturnType<typeof readTerminalOccurrenceAttribution> {
	return readTerminalOccurrenceAttribution(SESSION, occurrence, doneEvent);
}

/** The frozen S4 case roster. Every key is predicted BEFORE measuring. */
export function runS4Rows(): Field[] {
	const rows: Field[] = [];

	// ---- D1: OLD exact cause, unique exact occurrence, APPLIED ---------------
	retain("run_s4_old");
	{
		const o = observed("run_s4_old");
		rows.push(field("S4-OLD-CAUSE", OLD, o.runtimeStopReasonClass));
		rows.push(
			field(
				"S4-OLD-ORIGIN",
				"RUNTIME_TERMINAL_RECORD",
				o.terminalProducerOrigin,
			),
		);
		rows.push(
			field(
				"S4-OLD-LINKAGE",
				"BOUND_EXACT_OCCURRENCE",
				o.terminalProducerIngressLinkage,
			),
		);
		rows.push(field("S4-OLD-STATUS", "aborted", o.runtimeTerminalStatusClass));
		rows.push(
			field("S4-OLD-OUTCOME", "applied", o.runtimeStagnationOutcomeClass),
		);
	}

	// ---- D2: NEW exact cause, unique exact occurrence, APPLIED ---------------
	retain("run_s4_new", { stopReason: NEW });
	{
		const o = observed("run_s4_new");
		rows.push(field("S4-NEW-CAUSE", NEW, o.runtimeStopReasonClass));
		rows.push(
			field(
				"S4-NEW-ORIGIN",
				"RUNTIME_TERMINAL_RECORD",
				o.terminalProducerOrigin,
			),
		);
		rows.push(
			field(
				"S4-NEW-LINKAGE",
				"BOUND_EXACT_OCCURRENCE",
				o.terminalProducerIngressLinkage,
			),
		);
		rows.push(field("S4-NEW-STATUS", "aborted", o.runtimeTerminalStatusClass));
		rows.push(
			field("S4-NEW-OUTCOME", "applied", o.runtimeStagnationOutcomeClass),
		);
	}

	// ---- D3: two DISTINCT exact causes must not collapse into each other -----
	retain("run_s4_old");
	const oldSeen = observed("run_s4_old").runtimeStopReasonClass;
	retain("run_s4_new", { stopReason: NEW });
	const newSeen = observed("run_s4_new").runtimeStopReasonClass;
	rows.push(
		field(
			"S4-CONSERVE-DISTINCT",
			{ old: OLD, new: NEW },
			{ old: oldSeen, new: newSeen },
		),
	);

	// ---- D4: NEW cause but NOT-APPLIED preserves its own outcome --------------
	retain("run_s4_new_requested", { stopReason: NEW, outcome: "requested" });
	{
		const o = observed("run_s4_new_requested");
		rows.push(field("S4-NEW-REQ-CAUSE", NEW, o.runtimeStopReasonClass));
		rows.push(
			field("S4-NEW-REQ-OUTCOME", "requested", o.runtimeStagnationOutcomeClass),
		);
	}
	retain("run_s4_new_notapplied", { stopReason: NEW, outcome: "not_applied" });
	rows.push(
		field(
			"S4-NEW-NOTAPPLIED-OUTCOME",
			"not_applied",
			observed("run_s4_new_notapplied").runtimeStagnationOutcomeClass,
		),
	);

	// ---- D5: ABSENT occurrence stays UNBOUND / UNKNOWN ------------------------
	retain("run_s4_new", { stopReason: NEW });
	{
		const o = observed(undefined);
		rows.push(field("S4-ABSENT-ORIGIN", "UNKNOWN", o.terminalProducerOrigin));
		rows.push(
			field("S4-ABSENT-LINKAGE", "UNBOUND", o.terminalProducerIngressLinkage),
		);
		rows.push(field("S4-ABSENT-CAUSE", undefined, o.runtimeStopReasonClass));
	}

	// ---- D6: FOREIGN occurrence (only another run retained) stays UNBOUND -----
	retain("run_s4_foreign", { stopReason: NEW });
	{
		const o = observed("run_s4_missing");
		rows.push(field("S4-FOREIGN-ORIGIN", "UNKNOWN", o.terminalProducerOrigin));
		rows.push(
			field("S4-FOREIGN-LINKAGE", "UNBOUND", o.terminalProducerIngressLinkage),
		);
		rows.push(field("S4-FOREIGN-CAUSE", undefined, o.runtimeStopReasonClass));
	}

	// ---- D7: AMBIGUOUS (two identical records claim the same occurrence) ------
	retain("run_s4_new", { stopReason: NEW, repeat: 2 });
	{
		const o = observed("run_s4_new");
		rows.push(
			field("S4-AMBIGUOUS-ORIGIN", "UNKNOWN", o.terminalProducerOrigin),
		);
		rows.push(
			field(
				"S4-AMBIGUOUS-LINKAGE",
				"UNBOUND",
				o.terminalProducerIngressLinkage,
			),
		);
		rows.push(field("S4-AMBIGUOUS-CAUSE", undefined, o.runtimeStopReasonClass));
	}

	// ---- D8: UNRECOGNISED stop reason must NOT default to a known cause ------
	retain("run_s4_unrecognised", { stopReason: UNRECOGNISED });
	{
		const o = observed("run_s4_unrecognised");
		rows.push(
			field(
				"S4-UNRECOGNISED-CAUSE",
				"REASON_REDACTED",
				o.runtimeStopReasonClass,
			),
		);
		rows.push(
			field(
				"S4-UNRECOGNISED-LINKAGE",
				"BOUND_EXACT_OCCURRENCE",
				o.terminalProducerIngressLinkage,
			),
		);
	}

	// ---- D9a: a NON-ABNORMAL terminal creates NO retained snapshot -> UNBOUND -
	// (a `completed` run_terminated is not an abnormal terminal, so the retained
	//  applied-stop evidence is absent and the join must NOT fabricate a bound
	//  cause — F5 "partial evidence cannot fabricate bound cause".)
	retain("run_s4_completed", { stopReason: NEW, status: "completed" });
	{
		const o = observed("run_s4_completed");
		rows.push(
			field("S4-NONABNORMAL-ORIGIN", "UNKNOWN", o.terminalProducerOrigin),
		);
		rows.push(
			field(
				"S4-NONABNORMAL-LINKAGE",
				"UNBOUND",
				o.terminalProducerIngressLinkage,
			),
		);
		rows.push(
			field("S4-NONABNORMAL-CAUSE", undefined, o.runtimeStopReasonClass),
		);
	}

	// ---- D9b: PARTIAL evidence (aborted, new reason, outcome OMITTED) ---------
	// The join still binds the exact occurrence and retains the new cause, but
	// the absent outcome stays ABSENT — never defaulted to `applied`.
	retain("run_s4_partial", { stopReason: NEW, outcome: null });
	{
		const o = observed("run_s4_partial");
		rows.push(field("S4-PARTIAL-CAUSE", NEW, o.runtimeStopReasonClass));
		rows.push(
			field("S4-PARTIAL-OUTCOME", undefined, o.runtimeStagnationOutcomeClass),
		);
		rows.push(
			field(
				"S4-PARTIAL-LINKAGE",
				"BOUND_EXACT_OCCURRENCE",
				o.terminalProducerIngressLinkage,
			),
		);
	}

	return rows;
}

export interface S4Verdict {
	readonly ok: boolean;
	readonly count: number;
	readonly failures: readonly string[];
}

export function validateS4Rows(rows: readonly Field[]): S4Verdict {
	const failures: string[] = [];
	const seen = new Set<string>();
	for (const r of rows) {
		if (seen.has(r.id)) failures.push(`duplicate row ${r.id}`);
		seen.add(r.id);
		if (!r.pass)
			failures.push(
				`mismatch ${r.id}: expected=${JSON.stringify(r.expected)} observed=${JSON.stringify(r.observed)}`,
			);
	}
	return { ok: failures.length === 0, count: rows.length, failures };
}

if (import.meta.main) {
	const rows = runS4Rows();
	const verdict = validateS4Rows(rows);
	console.log(`S4_ROWS_COUNT=${verdict.count}`);
	for (const r of rows)
		console.log(
			`${r.pass ? "PASS" : "FAIL"} ${r.id} expected=${JSON.stringify(r.expected)} observed=${JSON.stringify(r.observed)}`,
		);
	if (verdict.ok) console.log("S4_JOIN_RESULT=PASS");
	for (const f of verdict.failures) console.log(`FAILURE=${f}`);
	process.exit(verdict.ok ? 0 : 1);
}
