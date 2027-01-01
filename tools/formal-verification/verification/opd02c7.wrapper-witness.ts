/**
 * ACT-CLINEMM-OPD-02-C7 W1a — INDEPENDENT WRAPPER / PUBLICATION WITNESS.
 *
 * WHY THIS IS SEPARATE FROM THE C7 SEMANTIC GATE
 * ----------------------------------------------
 * `opd02c7.semantic-oracle.ts` drives the retention by CONSTRUCTING a
 * `ModelBehaviorTraceRecorder` and calling the retention observer itself
 * (exactly what frozen C6 did with `c6Retain`). That is a bounded synthetic
 * invocation of real functions: it never exercises the PRODUCTION wrapper
 * (`recordModelBehaviorTrace`) that the real emitters call, so it proves
 * nothing about the wrapper edge.
 *
 * This witness drives the ACTUAL wrapper entry (`recordModelBehaviorTrace`)
 * with the ACTUAL runtime enable seam (`setModelBehaviorTraceEnabled`), then
 * reads the publication identity the REAL minter stamped, selects with THAT
 * committed identity, and separately drives a DELIBERATELY ALIEN selection as
 * its own negative stimulus.
 *
 * Nothing here is LIVE: no operator session, no shipped UI, no real provider.
 * Classification stays SYNTHETIC_REAL. Nothing frozen is edited.
 */
import {
	setModelBehaviorTraceEnabled,
	getModelBehaviorTraceRecords,
	recordModelBehaviorTrace,
	_resetModelBehaviorTrace,
} from "../../../apps/vscode/src/sdk/model-behavior-trace-runtime.ts"
import {
	buildPauseAuthorityFacts,
	resolvePauseCauseForWriter,
} from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import { selectSelectedPauseReason } from "../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import {
	_resetSdkAbortCauseRetention,
	setSdkAbortCauseRecordProvider,
} from "../../../sdk/packages/core/dist/index.js"
import { ROSTER_C6 } from "./opd02c6.frozen-roster.ts"

const SESSION = "1798999000801_opd02c7_wrapper"
const RT = RUNTIME_INTERRUPTION_WRITER
const REQUEST_ID = "req_opd02c7_wrapper_1"

export interface C7WrapperRow {
	readonly id: string
	readonly expected: string
	readonly expectedSource: string
	readonly observed: string
	readonly observedSource: string
	readonly bound: boolean
}

const stimulus = (rowId: string): { authority: string; reason: string } => {
	const row = ROSTER_C6.find((r) => r.id === rowId)
	if (row === undefined) throw new Error(`STIMULUS_ROW_ABSENT:${rowId}`)
	const ev = row.evidence as { state?: string; stopAuthority?: string; stopReason?: string }
	if (ev.state !== "unique" || typeof ev.stopAuthority !== "string" || typeof ev.stopReason !== "string") {
		throw new Error(`STIMULUS_ROW_NOT_TYPED_UNIQUE:${rowId}`)
	}
	return { authority: ev.stopAuthority, reason: ev.stopReason }
}

export interface C7WrapperObservation {
	readonly rows: readonly C7WrapperRow[]
	readonly runId: string
	readonly committedSeq: number
	readonly retainedRecords: number
}

/**
 * Drive the REAL production wrapper and return the witness rows.
 *
 * `stimulusRowId` exists ONLY so a NEGATIVE control can drive the wrapper with
 * a DIFFERENT frozen typed stimulus and prove the observed side actually
 * TRACKS the stimulus (a stimulus/observed correlation control). The qualifying
 * call uses the default W4-15 row.
 */
export function runWrapperWitness(
	modelDetailForW415: string | undefined,
	stimulusRowId = "W4-15-rt-stagnation-recovery",
): C7WrapperObservation {
	const rows: C7WrapperRow[] = []
	const push = (
		id: string,
		expected: string | undefined,
		expectedSource: string,
		observed: string,
		observedSource: string,
	): void => {
		if (expected === undefined) {
			rows.push({ id, bound: false, expected: "PENDING", expectedSource, observed, observedSource })
			return
		}
		rows.push({ id, bound: true, expected, expectedSource, observed, observedSource })
	}

	const stim = stimulus(stimulusRowId)
	const runId = "occ_opd02c7_wrapper_1"

	// The REAL reset seam runs FIRST: `_resetModelBehaviorTrace()` clears the
	// runtime recorder (including its enabled state), so enabling after the
	// reset is what leaves the production wrapper actually recording.
	_resetModelBehaviorTrace()
	_resetSdkAbortCauseRetention()
	setModelBehaviorTraceEnabled(true)
	// RE-ASSERT THE PRODUCTION RETENTION WIRING. Production wires this once at
	// module load (model-behavior-trace-runtime.ts:178). The synthetic C7
	// semantic gate that ran earlier in this same process installs its OWN
	// recorder as the record provider, so without re-asserting the production
	// wiring the retention would consult a foreign recorder and the resolver
	// would fail closed with `unrecognized_producer_token`. This restores the
	// SHIPPED wiring; it adds no production behaviour.
	setSdkAbortCauseRecordProvider(() => getModelBehaviorTraceRecords())

	// The REAL wrapper, driven with the REAL emission-boundary identity.
	recordModelBehaviorTrace(
		"model_request_start",
		{ sessionId: SESSION, runId, modelRequestId: REQUEST_ID, payload: {} } as never,
	)
	recordModelBehaviorTrace(
		"run_abort_requested",
		{
			sessionId: SESSION,
			runId,
			modelRequestId: REQUEST_ID,
			payload: {
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: stim.authority,
				stopReason: stim.reason,
			},
		} as never,
	)
	recordModelBehaviorTrace(
		"run_terminated",
		{
			sessionId: SESSION,
			runId,
			modelRequestId: REQUEST_ID,
			payload: {
				status: "aborted",
				terminalPath: "controlled_stop",
				stopReason: stim.reason,
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 1,
			},
		} as never,
	)

	const retained = getModelBehaviorTraceRecords()

	// The REAL readback through the production resolver chain.
	const facts = buildPauseAuthorityFacts(RT, SESSION, runId, undefined)
	const readBack = (facts.evidence as { stopReason?: string }).stopReason

	const tracker = new TurnStateTracker(new MessageIdMinter(), (w, occ) =>
		resolvePauseCauseForWriter(w, SESSION, occ),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: RT as never,
		taskId: "conv_opd02c7_wrapper",
		epoch: 7,
		interruptionOccurrence: runId,
	})
	const state = tracker.get()
	const committed = state.pauseReason as
		| { seq?: number; sourceOccurrence?: string; detail?: { stopReasonCode?: string }; diagnosis?: unknown }
		| undefined

	// PUBLICATION IDENTITY is taken from the REAL committed publication, never
	// from a value we predicted.
	const committedSeq = committed?.seq
	if (committedSeq === undefined) throw new Error("COMMITTED_PUBLICATION_SEQ_ABSENT")
	console.log(`WRAPPER_DEBUG facts=${JSON.stringify(facts)}`)
	console.log(`WRAPPER_DEBUG committed=${JSON.stringify(committed)}`)
	console.log(`WRAPPER_DEBUG state_keys=${JSON.stringify(Object.keys(state as never))}`)

	// 1. the REAL wrapper retained the exact admitted token
	push(
		"C7-W01-wrapper-retained-token-exact",
		stim.reason,
		"FROZEN_TYPED_STIMULUS_ROSTER:W4-15",
		String(readBack),
		"PRODUCTION_WRAPPER_READBACK",
	)
	// 2. the wrapper retained at least the three emission records
	push(
		"C7-W02-wrapper-record-stream-present",
		"present",
		"MODEL_EMISSION_BOUNDARY_THREE_EVENTS",
		retained.length >= 3 ? "present" : `absent:${retained.length}`,
		"PRODUCTION_WRAPPER_RECORD_STREAM",
	)
	// 3. the committed publication carries the REAL emitting run identity
	push(
		"C7-W03-publication-source-occurrence-exact",
		runId,
		"ACTUAL_EMISSION_BOUNDARY_RUN_ID",
		String(committed?.sourceOccurrence),
		"COMMITTED_PUBLICATION",
	)
	// 4. the SELECTION at the publication's OWN committed identity is that SAME
	//    publication (identity relation, selected seq taken from the real commit)
	const ownSel = selectSelectedPauseReason(state as never, { seq: committedSeq })
	push(
		"C7-W04-selection-at-own-identity-is-commit",
		"same",
		"COMMITTED_PUBLICATION_IDENTITY",
		ownSel === committed ? "same" : "different",
		"SELECTED_PUBLICATION",
	)
	// 5. the selected publication detail is the exact admitted token, and the
	//    model detail tag maps to the model's closed stop-reason identity
	push(
		"C7-W05-selected-detail-exact",
		stim.reason,
		"FROZEN_TYPED_STIMULUS_ROSTER:W4-15",
		String((ownSel as { detail?: { stopReasonCode?: string } } | undefined)?.detail?.stopReasonCode),
		"SELECTED_PUBLICATION",
	)
	// 6. a DELIBERATELY ALIEN selection is its own negative stimulus: a typed
	//    integrity fault with NO borrowed detail and NO borrowed occurrence
	const alien = selectSelectedPauseReason(state as never, { seq: committedSeq + 1 })
	const alienShape = alien as
		| { detail?: { stopReasonCode?: string }; sourceOccurrence?: string; diagnosis?: { kind?: string; fault?: string } }
		| undefined
	push(
		"C7-W06-alien-selection-typed-fault-kind",
		"integrity_fault",
		"MODEL_DIAGNOSIS_CONSTRUCTOR_TOTAL_MAP:C6T_P5_MISMATCH",
		String(alienShape?.diagnosis?.kind),
		"SELECTED_PUBLICATION",
	)
	push(
		"C7-W07-alien-selection-no-borrowed-detail",
		"absent",
		"MODEL_T_C4_5_SelectedCannotBorrow",
		alienShape?.detail?.stopReasonCode === undefined ? "absent" : "present",
		"SELECTED_PUBLICATION",
	)
	push(
		"C7-W08-alien-selection-no-borrowed-occurrence",
		"absent",
		"MODEL_T_C4_5_SelectedCannotBorrow",
		alienShape?.sourceOccurrence === undefined ? "absent" : "present",
		"SELECTED_PUBLICATION",
	)
	// 9. the retained model detail for W4-15 maps to the model's own closed
	//    stop-reason identity (model tag -> production constant)
	push(
		"C7-W09-model-detail-maps-to-admitted-token",
		modelDetailForW415,
		"MODEL_DETAIL_TAG_X_CLOSED_STOPREASON_MAP:C6T_W415_DETAIL",
		String(committed?.detail?.stopReasonCode),
		"COMMITTED_PUBLICATION",
	)

	return { rows, runId, committedSeq, retainedRecords: retained.length }
}
