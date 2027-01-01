/**
 * ACT-CLINEMM-OPD-02-C4-TYPED-STOP-REASON-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01
 * — W2a-1 Q1 FALSE-GREEN DISCRIMINATOR + the STRICT detail-observation successor.
 *
 * VERSIONED SUCCESSOR of the detail-observation rule in
 * `opd02c2.compiled-correspondence.ts`. The predecessor's bytes are NOT edited:
 * it is imported and EXECUTED here so the false GREEN is demonstrated on the
 * incumbent code, not hypothesised.
 *
 * THE Q1 DEFECT (reproduced, not hypothesised)
 * --------------------------------------------
 * `opd02c2.compiled-correspondence.ts::observeDetail` reads the REAL retained
 * stop reason back and, when the diagnostic projection elided it
 * (`[STRING:<len>]`), falls back to
 *
 *     { ...classifierProjection(row, `READBACK_ELIDED:${readBack}`) }
 *
 * i.e. it SUBSTITUTES a compiled-Elm classifier projection for the REQUIRED
 * production read-back. A lost required value therefore became a normal
 * observed tag with source `CLASSIFIER_PROJECTION:READBACK_ELIDED:…` — a
 * false GREEN: the qualification can pass while the REQUIRED actual read-back
 * no longer exists.
 *
 * The elision is produced by the CURRENT, C3-REPAIRED production sanitizer on
 * an over-long NON-member reason (the repaired sanitizer conserves only its
 * exact finite admitted member set; everything else over 64 characters still
 * elides). NO production ablation is needed to reproduce it.
 *
 * WHAT THE C4 SUCCESSOR DOES
 * --------------------------
 *  - the REQUIRED read-back is READ from the real retention and is the ONLY
 *    source of the observed detail tag;
 *  - an ELIDED / MISSING / MALFORMED required read-back is a NAMED REFUSAL
 *    (`status: "REFUSED"`), NEVER a substituted classifier projection;
 *  - no `CLASSIFIER_PROJECTION:READBACK_ELIDED` value can ever be a qualified
 *    observation, and the comparator refuses on the presence of such a source.
 *
 * CLASSIFICATION: the applied-stop stimuli are injected through the REAL
 * production sanitizer and the REAL compiled-dist retention (SYNTHETIC_REAL);
 * everything they flow through afterwards is REAL production code. NOT LIVE.
 */
import {
	observeDetail as observeDetailC2,
	projectProductionDetail,
} from "./opd02c2.compiled-correspondence.ts"
import {
	classifyPauseAuthority,
	type PauseEvidenceInput,
} from "../../../apps/vscode/src/sdk/pause-authority-elm.ts"
import {
	buildPauseAuthorityFacts,
	resolvePauseCauseForWriter,
} from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../sdk/packages/core/dist/index.js"
import { ModelBehaviorTraceRecorder } from "../../../sdk/packages/shared/dist/index.js"

// ─────────────────────────────────────────────────────────────────────────────
// THE STIMULI (no expected value is transcribed as an assertion: the C4
// assertions below compare the OBSERVED production values only).
// ─────────────────────────────────────────────────────────────────────────────
const RT = RUNTIME_INTERRUPTION_WRITER
const Q1_SESSION = "1798999000101_opd02c4_q1"
const Q1_OCCURRENCE = "occ_opd02c4_q1"

/** The 68-character admitted runtime-hook token the C3 repair conserves. */
const LONG_CONTROL_PLANE = "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
/**
 * A NEAR-MISS: the admitted token plus a suffix. It is a NON-member, it is
 * 74 characters, so the C3-REPAIRED sanitizer still elides it. This is the
 * realistic shape in which the REQUIRED read-back is genuinely LOST on the
 * CURRENT production bytes — no ablation required.
 */
const NEAR_MISS_EXTRA = `${LONG_CONTROL_PLANE}:extra`

/** The production trace-recorder elision placeholder. */
const ELIDED_STRING = /^\[STRING:\d+\]$/

interface StrictRow {
	readonly id: string
	readonly family: string
	readonly writerId: string
	readonly holdReason?: string
	readonly evidence: PauseEvidenceInput
}

const uniqueApplied = (authority: string, reason: string): PauseEvidenceInput => ({
	state: "unique",
	terminalStatus: "aborted",
	terminalOutcome: "applied",
	abortOrigin: "runtime_controlled_stop",
	stopAuthority: authority,
	stopReason: reason,
})

const Q1_ELIDED_ROW: StrictRow = {
	id: "Q1-W4-26-near-miss-required-readback-elided",
	family: "F4-applied-runtime",
	writerId: RT,
	evidence: uniqueApplied("runtime_hook", NEAR_MISS_EXTRA),
}

const Q1_VALID_ROW: StrictRow = {
	id: "Q1-W4-26-valid-conserved-token",
	family: "F4-applied-runtime",
	writerId: RT,
	evidence: uniqueApplied("runtime_hook", LONG_CONTROL_PLANE),
}

// ─────────────────────────────────────────────────────────────────────────────
// THE REAL RETENTION SEAM (identical to the incumbent qualification route).
// ─────────────────────────────────────────────────────────────────────────────
function retainAppliedStop(authority: string, reason: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (
		event: "model_request_start" | "run_abort_requested" | "run_terminated",
		payload: Record<string, unknown>,
	) => {
		const stored = recorder.record(event, { sessionId: Q1_SESSION, runId: Q1_OCCURRENCE, modelRequestId: "req_opd02c4_q1" }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	emit("model_request_start", {})
	emit("run_abort_requested", {
		abortOrigin: "runtime_controlled_stop",
		initiator: "agent_runtime",
		stopAuthority: authority,
		stopReason: reason,
	})
	emit("run_terminated", {
		status: "aborted",
		terminalPath: "controlled_stop",
		stopReason: reason,
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 1,
	})
}

// ─────────────────────────────────────────────────────────────────────────────
// THE C4 STRICT DETAIL OBSERVATION — the REQUIRED read-back or a NAMED REFUSAL.
// ─────────────────────────────────────────────────────────────────────────────
export interface StrictDetailObservation {
	readonly status: "OBSERVED" | "REFUSED"
	/** Present ONLY when status === "OBSERVED". */
	readonly tag?: string
	/** Present ONLY when status === "OBSERVED". Never a classifier fallback. */
	readonly source?: string
	readonly sourceOccurrence?: string
	/** Present ONLY when status === "REFUSED": the exact load-bearing reason. */
	readonly refusal?: string
}

/**
 * Is this row's detail REQUIRED to come from the APPLIED-TERMINAL read-back?
 *
 * The condition is the incumbent's APPLIED predicate EXACTLY: the writer is the
 * runtime-interruption writer, the evidence is a unique APPLIED ABORTED
 * runtime-controlled terminal AND it actually carries both a stop authority and
 * a stop reason. Only then does a bounded read-back EXIST to be required.
 *
 * A row that is a unique runtime-writer evidence but NOT an applied
 * runtime-controlled terminal (e.g. a request-only record, a `failed`
 * terminal, a `not_applied` outcome, a wrong origin, an absent reason) has NO
 * bounded read-back at all. For those the closed model detail is derived from
 * the compiled-Elm classifier and is EXPLICITLY typed as
 * `MODEL_ONLY_CLASSIFIER_NO_APPLIED_TERMINAL` — a model-only diagnostic that is
 * NOT counted as a production observation, never a substitution for a lost one.
 */
function isDetailRequired(row: StrictRow): boolean {
	if (row.writerId !== RT || row.evidence.state !== "unique") return false
	const ev = row.evidence as {
		terminalStatus?: string
		terminalOutcome?: string
		abortOrigin?: string
		stopAuthority?: string
		stopReason?: string
	}
	return (
		ev.terminalStatus === "aborted" &&
		ev.terminalOutcome === "applied" &&
		ev.abortOrigin === "runtime_controlled_stop" &&
		typeof ev.stopAuthority === "string" &&
		typeof ev.stopReason === "string"
	)
}

/**
 * Observe the detail of ONE roster row STRICTLY.
 *
 * THE ONLY ACCEPTED SOURCE is the retained applied-terminal read-back. When
 * that read-back is ELIDED, ABSENT or otherwise unusable this returns a NAMED
 * REFUSAL — it NEVER substitutes a classifier projection (the predecessor's
 * `CLASSIFIER_PROJECTION:READBACK_ELIDED:…` fallback is exactly the false
 * GREEN this successor removes).
 */
export function observeDetailStrict(row: StrictRow): StrictDetailObservation {
	if (!isDetailRequired(row)) {
		// Not an applied runtime terminal: there IS no bounded read-back to
		// require, so the closed model detail is derived from the compiled-Elm
		// classifier. This arm is EXPLICITLY typed and is NOT a production
		// read-back observation.
		const classified = classifyPauseAuthority({
			writerId: row.writerId,
			...(row.holdReason !== undefined ? { holdReason: row.holdReason } : {}),
			evidence: row.evidence,
		})
		return {
			status: "OBSERVED",
			tag: projectProductionDetail({ diagnosis: classified as never }),
			source: "MODEL_ONLY_CLASSIFIER_NO_APPLIED_TERMINAL",
		}
	}
	const ev = row.evidence as { stopAuthority?: string; stopReason?: string }
	if (typeof ev.stopAuthority !== "string" || typeof ev.stopReason !== "string") {
		return { status: "REFUSED", refusal: "REQUIRED_DETAIL_STIMULUS_INCOMPLETE" }
	}
	_resetSdkAbortCauseRetention()
	retainAppliedStop(ev.stopAuthority, ev.stopReason)
	const facts = buildPauseAuthorityFacts(RT, Q1_SESSION, Q1_OCCURRENCE, undefined)
	const readBack = (facts.evidence as { stopReason?: string }).stopReason
	if (typeof readBack !== "string" || readBack.length === 0) {
		return { status: "REFUSED", refusal: "REQUIRED_READBACK_ABSENT" }
	}
	if (ELIDED_STRING.test(readBack)) {
		// THE Q1 REFUSAL: the REQUIRED production value was LOST. This is RED.
		return { status: "REFUSED", refusal: `REQUIRED_READBACK_ELIDED:${readBack}` }
	}
	const resolution = resolvePauseCauseForWriter(RT, Q1_SESSION, Q1_OCCURRENCE, undefined)
	const tag = projectProductionDetail(resolution)
	return {
		status: "OBSERVED",
		tag,
		source: "BOUNDED_READBACK",
		...(resolution?.sourceOccurrence !== undefined ? { sourceOccurrence: resolution.sourceOccurrence } : {}),
	}
}

// ─────────────────────────────────────────────────────────────────────────────
// THE DISCRIMINATOR
// ─────────────────────────────────────────────────────────────────────────────
type IncumbentSource = ReturnType<typeof observeDetailC2>

/**
 * Is an INCUMBENT (C2) detail observation QUALIFYING?
 *
 * A `CLASSIFIER_PROJECTION:READBACK_ELIDED:…` source is NEVER qualifying: the
 * REQUIRED actual read-back no longer exists, so the observation is a
 * SUBSTITUTION. This is the predicate the incumbent comparison lacked.
 */
export function incumbentDetailQualifies(obs: IncumbentSource): { ok: boolean; reason: string } {
	if (obs.source.startsWith("CLASSIFIER_PROJECTION:READBACK_ELIDED")) {
		return { ok: false, reason: `NON_QUALIFYING_SUBSTITUTED_CLASSIFIER_AFTER_LOST_READBACK:${obs.source}` }
	}
	if (obs.source.startsWith("CLASSIFIER_PROJECTION:")) {
		return { ok: false, reason: `NON_QUALIFYING_SUBSTITUTED_CLASSIFIER:${obs.source}` }
	}
	if (obs.source !== "BOUNDED_READBACK") {
		return { ok: false, reason: `NON_QUALIFYING_SOURCE:${obs.source}` }
	}
	return { ok: true, reason: "QUALIFYING_BOUNDED_READBACK" }
}

/** The C4 successor's admissibility: a REQUIRED observation must be OBSERVED. */
export function strictDetailQualifies(obs: StrictDetailObservation): { ok: boolean; reason: string } {
	if (obs.status !== "OBSERVED") return { ok: false, reason: `REFUSED:${obs.refusal ?? "UNNAMED"}` }
	if (obs.source === "MODEL_ONLY_CLASSIFIER_NO_APPLIED_TERMINAL") {
		// explicit, typed, and NOT counted as a production observation
		return { ok: false, reason: "NOT_A_PRODUCTION_OBSERVATION:MODEL_ONLY_CLASSIFIER" }
	}
	if (obs.source !== "BOUNDED_READBACK") return { ok: false, reason: `NON_QUALIFYING_SOURCE:${obs.source}` }
	if (obs.tag === undefined || obs.tag.length === 0) return { ok: false, reason: "EMPTY_OBSERVED_TAG" }
	return { ok: true, reason: "QUALIFYING_BOUNDED_READBACK" }
}

function line(...parts: unknown[]): void {
	console.log(parts.map((p) => String(p)).join(" "))
}

function main(): void {
	let failures = 0
	const check = (label: string, condition: boolean, detail: string): void => {
		if (!condition) failures += 1
		line(`${label} ${condition ? "TRUE" : "FALSE"} ${detail}`)
	}

	// ── Q1-A: the INCUMBENT C2 comparator on a GENUINELY ELIDED required
	// read-back (current, C3-repaired production bytes; no ablation).
	line("# stage=Q1-A incumbent=opd02c2.compiled-correspondence.ts::observeDetail")
	const incumbentElided = observeDetailC2(Q1_ELIDED_ROW as never)
	line(`incumbent_elided_tag=${incumbentElided.tag}`)
	line(`incumbent_elided_source=${incumbentElided.source}`)
	line(`incumbent_elided_sourceOccurrence=${incumbentElided.sourceOccurrence ?? "undefined"}`)
	const incumbentElidedVerdict = incumbentDetailQualifies(incumbentElided)
	line(`incumbent_elided_qualifies=${incumbentElidedVerdict.ok} reason=${incumbentElidedVerdict.reason}`)
	check(
		"Q1_A_INCUMBENT_FALLBACK_OBSERVED",
		incumbentElided.source.startsWith("CLASSIFIER_PROJECTION:READBACK_ELIDED"),
		`source=${incumbentElided.source}`,
	)
	check(
		"Q1_A_INCUMBENT_FALLBACK_IS_NON_QUALIFYING",
		incumbentElidedVerdict.ok === false,
		incumbentElidedVerdict.reason,
	)

	// ── Q1-B: the C4 STRICT successor on the SAME elided read-back → REFUSAL.
	line("# stage=Q1-B successor=opd02c4.strict-correspondence.ts::observeDetailStrict (elided)")
	const strictElided = observeDetailStrict(Q1_ELIDED_ROW)
	line(`strict_elided_status=${strictElided.status}`)
	line(`strict_elided_refusal=${strictElided.refusal ?? "undefined"}`)
	line(`strict_elided_tag=${strictElided.tag ?? "undefined"}`)
	line(`strict_elided_source=${strictElided.source ?? "undefined"}`)
	const strictElidedVerdict = strictDetailQualifies(strictElided)
	line(`strict_elided_qualifies=${strictElidedVerdict.ok} reason=${strictElidedVerdict.reason}`)
	check(
		"Q1_B_STRICT_REFUSES_ELIDED_REQUIRED_READBACK",
		strictElided.status === "REFUSED",
		String(strictElided.refusal),
	)
	check(
		"Q1_B_STRICT_REFUSAL_NAMES_THE_PLACEHOLDER",
		String(strictElided.refusal ?? "").startsWith("REQUIRED_READBACK_ELIDED:"),
		String(strictElided.refusal),
	)
	check(
		"Q1_B_STRICT_SUBSTITUTES_NO_TAG",
		strictElided.tag === undefined,
		`tag=${strictElided.tag ?? "undefined"}`,
	)
	check("Q1_B_STRICT_IS_NON_QUALIFYING", strictElidedVerdict.ok === false, strictElidedVerdict.reason)
	stageQ1CAndE9(check)
	line(`FAILURES=${failures}`)
	line(`ALL_PASS=${failures === 0}`)
	if (failures !== 0) process.exit(1)
}

type Check = (label: string, condition: boolean, detail: string) => void

function stageQ1CAndE9(check: Check): void {
	// ── Q1-C: the VALID conserved row is GREEN on the strict successor with NO
	// fallback, and the incumbent agrees on the same row.
	line("# stage=Q1-C valid=W4-26 exact admitted 68-char token")
	const incumbentValid = observeDetailC2(Q1_VALID_ROW as never)
	const strictValid = observeDetailStrict(Q1_VALID_ROW)
	line(`incumbent_valid_tag=${incumbentValid.tag} source=${incumbentValid.source}`)
	line(`incumbent_valid_sourceOccurrence=${incumbentValid.sourceOccurrence ?? "undefined"}`)
	line(
		`strict_valid_status=${strictValid.status} tag=${strictValid.tag ?? "undefined"} source=${strictValid.source ?? "undefined"}`,
	)
	line(`strict_valid_sourceOccurrence=${strictValid.sourceOccurrence ?? "undefined"}`)
	const incumbentValidVerdict = incumbentDetailQualifies(incumbentValid)
	const strictValidVerdict = strictDetailQualifies(strictValid)
	line(`incumbent_valid_qualifies=${incumbentValidVerdict.ok} reason=${incumbentValidVerdict.reason}`)
	line(`strict_valid_qualifies=${strictValidVerdict.ok} reason=${strictValidVerdict.reason}`)
	check("Q1_C_VALID_INCUMBENT_NO_FALLBACK", incumbentValidVerdict.ok === true, incumbentValidVerdict.reason)
	check("Q1_C_VALID_STRICT_OBSERVED", strictValid.status === "OBSERVED", String(strictValid.status))
	check("Q1_C_VALID_STRICT_NO_FALLBACK", strictValidVerdict.ok === true, strictValidVerdict.reason)
	check(
		"Q1_C_VALID_STRICT_AGREES_WITH_INCUMBENT",
		strictValid.tag === incumbentValid.tag,
		`strict=${strictValid.tag} incumbent=${incumbentValid.tag}`,
	)
	check("Q1_C_VALID_STRICT_OCCURRENCE_CONSERVED", strictValid.sourceOccurrence === Q1_OCCURRENCE, String(strictValid.sourceOccurrence))
	check(
		"Q1_C_VALID_TAG_IS_NOT_AN_ELISION_PLACEHOLDER",
		!String(strictValid.tag ?? "").startsWith("[STRING:"),
		String(strictValid.tag),
	)

	// ── E9: PRESERVE the historical R3/E9 FALSE GREEN shape — an UNCHANGED
	// coarse diagnosis with a WRONG subtype detail must reach the DETAIL field,
	// not be absorbed by the coarse equality.
	line("# stage=E9 historical R3/E9 unchanged-coarse-cause + wrong subtype detail")
	const reconRow: StrictRow = {
		id: "E9-W4-16-reconnaissance",
		family: "F4-applied-runtime",
		writerId: RT,
		evidence: uniqueApplied("terminal_authority", "execution_stagnation_reconnaissance_continuation_exhausted"),
	}
	const strictRecon = observeDetailStrict(reconRow)
	line(`e9_recon_status=${strictRecon.status} tag=${strictRecon.tag ?? "undefined"} source=${strictRecon.source ?? "undefined"}`)
	const recovRow: StrictRow = {
		id: "E9-W4-15-recovery",
		family: "F4-applied-runtime",
		writerId: RT,
		evidence: uniqueApplied("terminal_authority", "execution_stagnation_recovery_exhausted"),
	}
	const strictRecov = observeDetailStrict(recovRow)
	line(`e9_recov_status=${strictRecov.status} tag=${strictRecov.tag ?? "undefined"} source=${strictRecov.source ?? "undefined"}`)
	check("E9_DETAILS_ARE_DISTINCT_SUBTYPES", strictRecon.tag !== strictRecov.tag, `recon=${strictRecon.tag} recov=${strictRecov.tag}`)
	check(
		"E9_WRONG_REQUIRED_DETAIL_REACHES_THE_DETAIL_FIELD",
		strictValid.tag !== strictRecon.tag,
		`observedW426=${strictValid.tag} wrongExpected=${strictRecon.tag}`,
	)
}

if (import.meta.main) main()
