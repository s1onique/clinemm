/**
 * ACT-CLINEMM-OPD-02-C3-TYPED-STOP-REASON-AUTHORITY-CONSERVATION-01 — W1
 * typed-stop-reason CONSERVATION witness (isolated; OWN route config
 * `vitest.config.opd02c3.ts`; EXCLUDED from the base suite).
 *
 * THE P0 THIS WITNESSES
 * ---------------------
 * The diagnostic trace projection replaced any string longer than 64
 * characters with `[STRING:<len>]`. The admitted runtime-hook stop reason
 * `twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum` is
 * EXACTLY 68 characters, so the DIAGNOSTIC layer destroyed it BEFORE the SDK
 * abort-cause retention read it back. The retained terminal evidence then
 * carried no recognizable producer token and the real pause resolver could
 * only return `integrity_fault:unrecognized_producer_token` with NO bounded
 * detail and NO source occurrence — even though the frozen Elm policy
 * recognizes that exact token.
 *
 * WHAT IS ASSERTED
 * ----------------
 *  - CONSERVATION: the exact admitted typed stop reason and its exact
 *    occurrence survive acquisition -> retention -> resolver -> committed
 *    pause -> selected/presented state.
 *  - DISCRIMINATION: the coarse cause, the bounded detail and the identity
 *    stay DISTINCT (W4-25 vs W4-26 vs W4-27 share the coarse cause and must
 *    still be told apart by the detail; W4-15 vs W4-16 likewise).
 *  - FAIL-CLOSED: an unrecognized long token, a near-miss with an extra
 *    suffix, a wrong authority, an unapplied outcome, a foreign occurrence
 *    and a disabled trace each stay an explicit integrity fault — never a
 *    guessed stop and never a minted cause.
 *  - PRIVACY: the general 64-character elision, the forbidden-key redaction
 *    and the value-shape rules are UNCHANGED. No prefix is exempted and no
 *    arbitrary string is preserved under the stopReason key.
 *
 * THE REAL PRODUCTION SEAM (nothing is stubbed):
 *   - REAL `ModelBehaviorTraceRecorder` (the production ring, `@cline/shared`)
 *     — the exact sanitizer this ACT repairs;
 *   - REAL compiled-dist abort-cause RETENTION (`@cline/core`);
 *   - REAL host adapter `buildPauseAuthorityFacts` /
 *     `resolvePauseCauseForWriter` over the COMPILED Elm pause-authority;
 *   - REAL `TurnStateTracker.setWithWriter` mutation seam;
 *   - REAL `selectSelectedPauseReason` / `pauseReasonPresentation` /
 *     `taskHeaderPresentationStateLabel` operator projections.
 *
 * CLASSIFICATION: the retained runtime records are INJECTED (SYNTHETIC_REAL),
 * everything they flow through afterwards is REAL production code. NOT LIVE.
 */
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "@cline/core"
import { ModelBehaviorTraceRecorder } from "@cline/shared"
import type { TurnState } from "@shared/ExtensionMessage"
import { pauseReasonPresentation, RUNTIME_INTERRUPTION_WRITER } from "@shared/pause-reason"
import { describe, expect, it } from "vitest"
import { selectSelectedPauseReason } from "../../../webview-ui/src/components/chat/pause-reason-selection"
import { taskHeaderPresentationStateLabel } from "../../../webview-ui/src/components/chat/task-header/taskHeaderTelemetryHelpers"
import { MessageIdMinter } from "../message-id-minter"
import { buildPauseAuthorityFacts, resolvePauseCauseForWriter } from "../turn-abort-origin"
import { TurnStateTracker } from "../turn-state-tracker"

const SESSION_ID = "1798900000000_opd02c3"
const TASK_ID = "conv_opd02c3_task"
const EPOCH = 7

/** The 68-character admitted token — the exact value the sanitizer destroyed. */
const LONG_CONTROL_PLANE = "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
const SHORT_CONTROL_PLANE = "twl_control_plane_bound_exhausted"
const NO_SUCCESSOR_CONTROL_PLANE = "twl_control_plane_bound_exhausted:no_admissible_successor"

const GENERIC_LABEL = "Paused — reason unavailable"

/**
 * Narrow the `PauseDiagnosis` discriminated union.
 *
 * Only the `caused` variant carries `cause`; `restored_legacy_interrupted_task`
 * has none, so a bare `.cause` access is a type error. These helpers read the
 * field structurally and return undefined for any other variant.
 */
function diagnosisCause(diagnosis: unknown): string | undefined {
	return (diagnosis as { cause?: string } | undefined)?.cause
}

function diagnosisFault(diagnosis: unknown): string | undefined {
	return (diagnosis as { fault?: string } | undefined)?.fault
}

/**
 * Retain ONE applied runtime stop record-stream for a session, through the
 * REAL recorder (and therefore the REAL sanitiser this ACT repairs) and the
 * REAL retention ingestion.
 */
function retainAppliedStop(
	sessionId: string,
	declared: Record<string, unknown>,
	terminal: Record<string, unknown>,
	runId: string,
	enabled = true,
): { record: ReturnType<ModelBehaviorTraceRecorder["record"]> } {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(enabled)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	let record: ReturnType<ModelBehaviorTraceRecorder["record"]>
	const emit = (event: "model_request_start" | "run_abort_requested" | "run_terminated", payload: Record<string, unknown>) => {
		record = recorder.record(event, { sessionId, runId, modelRequestId: "req_opd02c3" }, payload)
		observeSdkAbortCauseRecord(record)
		captureSdkAbortCauseSnapshot(record)
	}
	emit("model_request_start", {})
	emit("run_abort_requested", declared)
	emit("run_terminated", terminal)
	return { record }
}

/** The REAL production tracker wired to the REAL host pause-cause resolver. */
function makeTracker(sessionId: string = SESSION_ID): TurnStateTracker {
	return new TurnStateTracker(new MessageIdMinter(), (writerId, expectedOccurrence) =>
		resolvePauseCauseForWriter(writerId, sessionId, expectedOccurrence),
	)
}

/** Commit one `resumable` transition through the REAL mutation seam. */
function commitResumable(tracker: TurnStateTracker, writerId: string, interruptionOccurrence?: string): TurnState {
	tracker.setWithWriter("resumable", undefined, {
		writerId: writerId as never,
		taskId: TASK_ID,
		epoch: EPOCH,
		...(interruptionOccurrence !== undefined ? { interruptionOccurrence } : {}),
	})
	return tracker.get()
}

/** The TWO real operator surfaces, from the SAME committed publication. */
function twoSurfaceOutput(turnState: TurnState): {
	header: string
	panel: string
	selectedCause: string
} {
	const header = taskHeaderPresentationStateLabel(undefined, turnState).label
	const selected = selectSelectedPauseReason(turnState, undefined)
	const panel = pauseReasonPresentation(selected).label
	return { header, panel, selectedCause: selected?.cause ?? "none" }
}

/**
 * Drive ONE applied runtime stop through the WHOLE real chain and return the
 * observed resolver diagnosis, detail and occurrence plus the committed and
 * selected presentation.
 */
function driveAppliedStop(
	authority: string,
	reason: string,
	runId: string,
	options: { sessionId?: string; terminalOutcome?: string } = {},
) {
	const sessionId = options.sessionId ?? SESSION_ID
	_resetSdkAbortCauseRetention()
	const retained = retainAppliedStop(
		sessionId,
		{
			abortOrigin: "runtime_controlled_stop",
			initiator: "agent_runtime",
			stopAuthority: authority,
			stopReason: reason,
		},
		{
			status: "aborted",
			terminalPath: "controlled_stop",
			stopReason: reason,
			stagnationTerminalOutcome: options.terminalOutcome ?? "applied",
			stagnationTerminalEvaluationSeq: 1,
		},
		runId,
	)
	const facts = buildPauseAuthorityFacts(RUNTIME_INTERRUPTION_WRITER, sessionId, runId, undefined)
	const resolution = resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, sessionId, runId, undefined)
	const tracker = makeTracker(sessionId)
	const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, runId)
	return {
		retained,
		facts,
		resolution,
		state,
		surfaces: twoSurfaceOutput(state),
		readBackStopReason: (facts.evidence as { stopReason?: string }).stopReason,
	}
}

interface ConservationRow {
	readonly id: string
	readonly authority: string
	readonly reason: string
	readonly runId: string
	/** The coarse cause the frozen Elm policy must produce. */
	readonly cause: string
	/** The bounded detail the applied terminal must conserve. */
	readonly detailCode: string
}

const CONSERVATION_ROWS: readonly ConservationRow[] = [
	{
		id: "W4-25",
		authority: "runtime_hook",
		reason: SHORT_CONTROL_PLANE,
		runId: "run_opd02c3_w425",
		cause: "twl_control_plane_bound_exhausted",
		detailCode: SHORT_CONTROL_PLANE,
	},
	{
		id: "W4-26",
		authority: "runtime_hook",
		reason: LONG_CONTROL_PLANE,
		runId: "run_opd02c3_w426",
		cause: "twl_control_plane_bound_exhausted",
		detailCode: LONG_CONTROL_PLANE,
	},
	{
		id: "W4-27",
		authority: "runtime_hook",
		reason: NO_SUCCESSOR_CONTROL_PLANE,
		runId: "run_opd02c3_w427",
		cause: "twl_control_plane_bound_exhausted",
		detailCode: NO_SUCCESSOR_CONTROL_PLANE,
	},
	{
		id: "W4-15",
		authority: "terminal_authority",
		reason: "execution_stagnation_recovery_exhausted",
		runId: "run_opd02c3_w415",
		cause: "execution_stagnation_exhausted",
		detailCode: "execution_stagnation_recovery_exhausted",
	},
	{
		id: "W4-16",
		authority: "terminal_authority",
		reason: "execution_stagnation_reconnaissance_continuation_exhausted",
		runId: "run_opd02c3_w416",
		cause: "execution_stagnation_exhausted",
		detailCode: "execution_stagnation_reconnaissance_continuation_exhausted",
	},
]

describe("ACT-CLINEMM-OPD-02-C3 W1 — typed stop reason conservation at the real seam", () => {
	it("C1: the exact admitted typed stop reason and its occurrence survive acquisition -> retention -> resolver -> commit -> selection", () => {
		for (const row of CONSERVATION_ROWS) {
			const observed = driveAppliedStop(row.authority, row.reason, row.runId)
			// 1. The DIAGNOSTIC read-back must carry the EXACT token, not an
			//    elided `[STRING:<len>]` placeholder.
			expect(`${row.id}:readBack:${observed.readBackStopReason}`).toBe(`${row.id}:readBack:${row.reason}`)
			// 2. The REAL resolver must emit the coarse cause.
			expect(`${row.id}:cause:${observed.resolution?.diagnosis?.kind}`).toBe(`${row.id}:cause:caused`)
			expect(`${row.id}:causeCode:${diagnosisCause(observed.resolution?.diagnosis)}`).toBe(
				`${row.id}:causeCode:${row.cause}`,
			)
			// 3. The bounded detail must be the EXACT applied reason.
			expect(`${row.id}:detail:${observed.resolution?.detail?.stopReasonCode}`).toBe(`${row.id}:detail:${row.detailCode}`)
			// 4. The source occurrence must be the accepted interruption occurrence.
			expect(`${row.id}:occurrence:${observed.resolution?.sourceOccurrence}`).toBe(`${row.id}:occurrence:${row.runId}`)
			// 5. The COMMITTED pause must publish the SAME diagnosis + detail +
			//    occurrence atomically (no transient untyped pause).
			expect(`${row.id}:committedCause:${observed.state.pauseReason?.cause}`).toBe(`${row.id}:committedCause:${row.cause}`)
			expect(`${row.id}:committedDetail:${observed.state.pauseReason?.detail?.stopReasonCode}`).toBe(
				`${row.id}:committedDetail:${row.detailCode}`,
			)
			expect(`${row.id}:committedOccurrence:${observed.state.pauseReason?.sourceOccurrence}`).toBe(
				`${row.id}:committedOccurrence:${row.runId}`,
			)
			// 6. The SELECTED presentation must agree and must never be generic.
			expect(`${row.id}:selectedCause:${observed.surfaces.selectedCause}`).toBe(`${row.id}:selectedCause:${row.cause}`)
			expect(`${row.id}:headerIsGeneric:${observed.surfaces.header === GENERIC_LABEL}`).toBe(
				`${row.id}:headerIsGeneric:false`,
			)
			expect(`${row.id}:headerPanelAgree:${observed.surfaces.header === observed.surfaces.panel}`).toBe(
				`${row.id}:headerPanelAgree:true`,
			)
		}
	})

	it("C2: the coarse cause, the bounded detail and the identity stay DISTINCT (W4-25/26/27 and W4-15/16)", () => {
		const byId = new Map<string, ReturnType<typeof driveAppliedStop>>()
		for (const row of CONSERVATION_ROWS) {
			byId.set(row.id, driveAppliedStop(row.authority, row.reason, row.runId))
		}
		const detail = (id: string) => byId.get(id)?.resolution?.detail?.stopReasonCode
		const cause = (id: string) => diagnosisCause(byId.get(id)?.resolution?.diagnosis)
		// The three control-plane rows share ONE coarse cause ...
		expect(cause("W4-25")).toBe(cause("W4-26"))
		expect(cause("W4-26")).toBe(cause("W4-27"))
		// ... and are still TOLD APART by the bounded detail.
		expect(detail("W4-25")).not.toBe(detail("W4-26"))
		expect(detail("W4-26")).not.toBe(detail("W4-27"))
		expect(detail("W4-25")).not.toBe(detail("W4-27"))
		// No control-plane detail may degrade into an elision placeholder.
		for (const id of ["W4-25", "W4-26", "W4-27"]) {
			expect(`${id}:placeholder:${String(detail(id)).startsWith("[STRING:")}`).toBe(`${id}:placeholder:false`)
		}
		// The two stagnation rows share ONE coarse cause and differ in detail.
		expect(cause("W4-15")).toBe(cause("W4-16"))
		expect(detail("W4-15")).not.toBe(detail("W4-16"))
	})
})

/** A long unrecognized reason: no closed token, so it must stay elided. */
const LONG_UNRECOGNIZED = `unrecognized_runtime_stop_${"x".repeat(50)}`
/** A near-miss: the admitted token with an extra suffix — NOT an exact member. */
const NEAR_MISS_EXTRA = `${LONG_CONTROL_PLANE}:extra`
/**
 * A truncated admitted token — NOT an exact member. It is trimmed to 67
 * characters so it still CROSSES the 64-character ceiling: the point is that
 * an over-long non-member is elided rather than conserved.
 */
const TRUNCATED_TOKEN = LONG_CONTROL_PLANE.slice(0, 67)

describe("ACT-CLINEMM-OPD-02-C3 W1 — fail-closed authority and privacy conservation", () => {
	it("F1: an unrecognized long token, a near-miss and a truncated token stay explicit integrity faults", () => {
		const rows: ReadonlyArray<{ id: string; reason: string; runId: string }> = [
			{ id: "W4-29-long-unrecognized", reason: LONG_UNRECOGNIZED, runId: "run_opd02c3_f429" },
			{ id: "W4-30-near-miss-suffix", reason: NEAR_MISS_EXTRA, runId: "run_opd02c3_f430" },
			{ id: "W4-31-truncated-token", reason: TRUNCATED_TOKEN, runId: "run_opd02c3_f431" },
		]
		for (const row of rows) {
			const observed = driveAppliedStop("runtime_hook", row.reason, row.runId)
			// The diagnostic projection MUST still elide these (no prefix
			// exemption, no arbitrary-string preservation).
			expect(`${row.id}:readBack:${observed.readBackStopReason}`).toBe(`${row.id}:readBack:[STRING:${row.reason.length}]`)
			// The classifier stays the sole authority: an unrecognized token
			// is an explicit integrity fault, never a guessed cause.
			expect(`${row.id}:kind:${observed.resolution?.diagnosis?.kind}`).toBe(`${row.id}:kind:integrity_fault`)
			expect(`${row.id}:fault:${(observed.resolution?.diagnosis as { fault?: string })?.fault}`).toBe(
				`${row.id}:fault:unrecognized_producer_token`,
			)
			expect(`${row.id}:detail:${observed.resolution?.detail?.stopReasonCode}`).toBe(`${row.id}:detail:undefined`)
			expect(`${row.id}:occurrence:${observed.resolution?.sourceOccurrence}`).toBe(`${row.id}:occurrence:undefined`)
			expect(`${row.id}:selected:${observed.surfaces.selectedCause}`).toBe(`${row.id}:selected:unavailable`)
			expect(`${row.id}:headerIsGeneric:${observed.surfaces.header === GENERIC_LABEL}`).toBe(
				`${row.id}:headerIsGeneric:false`,
			)
		}
	})

	it("F2: a wrong authority, an unapplied outcome and a foreign occurrence stay fail-closed", () => {
		// Wrong AUTHORITY: the terminal authority never emitted this token.
		{
			const observed = driveAppliedStop("terminal_authority", LONG_CONTROL_PLANE, "run_opd02c3_f432")
			expect(`wrongAuthorities:kind:${observed.resolution?.diagnosis?.kind}`).toBe("wrongAuthorities:kind:integrity_fault")
			expect(`wrongAuthorities:fault:${(observed.resolution?.diagnosis as { fault?: string })?.fault}`).toBe(
				"wrongAuthorities:fault:unrecognized_producer_token",
			)
			expect(`wrongAuthorities:detail:${observed.resolution?.detail?.stopReasonCode}`).toBe(
				"wrongAuthorities:detail:undefined",
			)
		}
		// UNAPPLIED outcome: a declared stop that was never applied is NOT a cause.
		{
			const observed = driveAppliedStop("runtime_hook", LONG_CONTROL_PLANE, "run_opd02c3_f433", {
				terminalOutcome: "rejected",
			})
			expect(`unapplied:kind:${observed.resolution?.diagnosis?.kind}`).toBe("unapplied:kind:integrity_fault")
			expect(`unapplied:detail:${observed.resolution?.detail?.stopReasonCode}`).toBe("unapplied:detail:undefined")
			expect(`unapplied:occurrence:${observed.resolution?.sourceOccurrence}`).toBe("unapplied:occurrence:undefined")
		}
		// FOREIGN occurrence: a stop retained for another session cannot attribute here.
		{
			_resetSdkAbortCauseRetention()
			retainAppliedStop(
				"1798900000000_opd02c3_foreign",
				{
					abortOrigin: "runtime_controlled_stop",
					initiator: "agent_runtime",
					stopAuthority: "runtime_hook",
					stopReason: LONG_CONTROL_PLANE,
				},
				{
					status: "aborted",
					terminalPath: "controlled_stop",
					stopReason: LONG_CONTROL_PLANE,
					stagnationTerminalOutcome: "applied",
					stagnationTerminalEvaluationSeq: 1,
				},
				"run_opd02c3_f434",
			)
			const tracker = makeTracker(SESSION_ID)
			const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, "run_opd02c3_f434")
			expect(`foreign:cause:${state.pauseReason?.cause}`).toBe("foreign:cause:unavailable")
			expect(`foreign:detail:${state.pauseReason?.detail?.stopReasonCode}`).toBe("foreign:detail:undefined")
			expect(`foreign:occurrence:${state.pauseReason?.sourceOccurrence}`).toBe("foreign:occurrence:undefined")
		}
	})

	it("F3: the diagnostic projection stays LOSSY for everything else (privacy unchanged)", () => {
		const recorder = new ModelBehaviorTraceRecorder()
		recorder.setEnabled(true)
		const longContent = "A".repeat(100)
		const forbiddenValue = "sk-supersecretsyntheticvalue1234567890"
		// Deliberately > 64 chars so the incumbent ceiling is exercised.
		const arbitraryReason = `arbitrary_free_text_stop_reason_${"z".repeat(50)}`
		const record = recorder.record(
			"run_terminated",
			{ sessionId: SESSION_ID, runId: "run_opd02c3_privacy", modelRequestId: "req_opd02c3" },
			{
				// arbitrary long content in an ORDINARY diagnostic field
				ordinaryLongField: longContent,
				// an arbitrary long string under the conserved key is NOT a
				// closed member, so it is still elided
				stopReason: arbitraryReason,
				// a FORBIDDEN key stays redacted regardless of its value
				token: forbiddenValue,
				// a short opaque value in an ordinary field still survives
				shortOrdinaryField: "short_value",
			},
		)
		const payload = (record?.payload ?? {}) as Record<string, unknown>
		expect(`privacy:ordinaryLong:${payload.ordinaryLongField}`).toBe(`privacy:ordinaryLong:[STRING:${longContent.length}]`)
		expect(`privacy:arbitraryStopReason:${payload.stopReason}`).toBe(
			`privacy:arbitraryStopReason:[STRING:${arbitraryReason.length}]`,
		)
		expect(`privacy:forbiddenToken:${payload.token}`).toBe("privacy:forbiddenToken:[REDACTED_BY_TRACE_SCHEMA]")
		expect(`privacy:shortOrdinary:${payload.shortOrdinaryField}`).toBe("privacy:shortOrdinary:short_value")
		// The forbidden value must never appear anywhere in the sanitized record.
		expect(JSON.stringify(record).includes(forbiddenValue)).toBe(false)
		// The general 64-char ceiling is unchanged: 64 survives, 65 elides.
		const boundary = recorder.record(
			"run_terminated",
			{ sessionId: SESSION_ID, runId: "run_opd02c3_privacy2", modelRequestId: "req_opd02c3" },
			{ exactly64: "B".repeat(64), exactly65: "C".repeat(65) },
		)
		const boundaryPayload = (boundary?.payload ?? {}) as Record<string, unknown>
		expect(`privacy:64:${boundaryPayload.exactly64}`).toBe(`privacy:64:${"B".repeat(64)}`)
		expect(`privacy:65:${boundaryPayload.exactly65}`).toBe("privacy:65:[STRING:65]")
	})

	it("F4: a DISABLED trace produces no record and no minted cause (existing contract preserved)", () => {
		_resetSdkAbortCauseRetention()
		const retained = retainAppliedStop(
			SESSION_ID,
			{
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "runtime_hook",
				stopReason: LONG_CONTROL_PLANE,
			},
			{
				status: "aborted",
				terminalPath: "controlled_stop",
				stopReason: LONG_CONTROL_PLANE,
				stagnationTerminalOutcome: "applied",
				stagnationTerminalEvaluationSeq: 1,
			},
			"run_opd02c3_disabled",
			false,
		)
		// The recorder is OFF: nothing was retained and nothing was invented.
		expect(`disabled:record:${retained.record}`).toBe("disabled:record:undefined")
		const tracker = makeTracker(SESSION_ID)
		const state = commitResumable(tracker, RUNTIME_INTERRUPTION_WRITER, "run_opd02c3_disabled")
		// No observation -> the SPECIFIC integrity fault, never a guessed stop.
		expect(`disabled:cause:${state.pauseReason?.cause}`).toBe("disabled:cause:unavailable")
		expect(`disabled:detail:${state.pauseReason?.detail?.stopReasonCode}`).toBe("disabled:detail:undefined")
		expect(`disabled:occurrence:${state.pauseReason?.sourceOccurrence}`).toBe("disabled:occurrence:undefined")
	})
})
