// ACT-CLINEMM-OPD-01-C3-C3 — INDEPENDENT model-derived oracle (successor).
//
// Restates the semantics of the verified successor Dafny model
// (opd01c3c3.terminal-application-authority.dfy). Imports NOTHING from
// production: it is the model-derived expected table used by the correspondence
// harness, so a passing row is a genuine comparison.
//
// CORRECTIONS vs C3-C2:
//  W2a — detail is the FIELDWISE projection of the uniquely linked request:
//        each scalar is validated INDIVIDUALLY (integral, finite, >= 0), an
//        invalid field is OMITTED while valid siblings SURVIVE. No whole-record
//        rejection for one malformed count.
//  W2b — the expected occurrence is DERIVED from the accepted owner identity
//        (Deposit/Advance) or the current deferred marker (ReleaseDeferred);
//        there is no free expected parameter.
//
// STATELESS: no consumed set (production has none).

export type OracleCause = "operator_interruption" | "execution_stagnation_exhausted" | "unavailable"
export type OracleWriter = "operator_cancel" | "runtime_interruption" | "other"

/** Six raw, unvalidated scalar fields exactly as retained by production. */
export interface OracleRawCounts {
	readonly finalUnproductiveRounds?: unknown
	readonly unproductiveRoundThreshold?: unknown
	readonly episodeCharged?: unknown
	readonly episodeLimit?: unknown
	readonly runCharged?: unknown
	readonly runLimit?: unknown
}

/** The projected six-scalar detail; a field is present only when it validated. */
export interface OracleDetail {
	readonly finalUnproductiveRounds?: number
	readonly unproductiveRoundThreshold?: number
	readonly episodeRecoveryCharged?: number
	readonly episodeRecoveryLimit?: number
	readonly runRecoveryCharged?: number
	readonly runRecoveryLimit?: number
}

export interface OracleExpected {
	readonly session: string
	readonly run: string
}

export interface OracleTerminal {
	readonly status: "aborted" | "other"
	readonly outcome: "applied" | "requested" | "not_applied"
	readonly reason: "execution_stagnation_recovery_exhausted" | "other"
	readonly evalSeq?: number
}

export interface OracleRequest {
	readonly run: string
	readonly evalSeq: number
	readonly counts: OracleRawCounts | null
}

export interface OracleSnapshot {
	readonly session: string
	readonly run: string
	readonly terminal?: OracleTerminal
	readonly requests: readonly OracleRequest[]
}

export interface OracleResolution {
	readonly cause: OracleCause
	readonly detail?: OracleDetail
	readonly sourceRun?: string
}

export interface OracleOwner {
	readonly taskId: string
	readonly epoch: number
	readonly run: string
}

export interface OraclePublication {
	readonly stamp: number
	readonly phase: string
	readonly owner: OracleOwner
	readonly cause: OracleCause
	readonly detail?: OracleDetail
}

export interface OracleState {
	readonly owner: OracleOwner
	readonly phase: string
	readonly stamp: number
	readonly publication: OraclePublication
	readonly deferred?: string
}

export interface OracleReasonProj {
	readonly cause: OracleCause
	readonly stamp: number
	readonly taskId: string
	readonly epoch: number
}

/** Production's per-scalar validity predicate (readBoundedCount semantics). */
export function validScalar(v: unknown): number | undefined {
	return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined
}

/** model Project — fieldwise projection of the raw counts. */
export function oracleProject(raw: OracleRawCounts | null): OracleDetail {
	if (raw === null) return {}
	const out: { -readonly [K in keyof OracleDetail]: number | undefined } = {}
	const put = (k: keyof OracleDetail, v: unknown): void => {
		const n = validScalar(v)
		if (n !== undefined) out[k] = n
	}
	put("finalUnproductiveRounds", raw.finalUnproductiveRounds)
	put("unproductiveRoundThreshold", raw.unproductiveRoundThreshold)
	put("episodeRecoveryCharged", raw.episodeCharged)
	put("episodeRecoveryLimit", raw.episodeLimit)
	put("runRecoveryCharged", raw.runCharged)
	put("runRecoveryLimit", raw.runLimit)
	return out as OracleDetail
}

/** model ClassifyTerminal. */
export function oracleClassifyTerminal(t: OracleTerminal | undefined): OracleCause {
	if (t === undefined) return "unavailable"
	if (t.status !== "aborted") return "unavailable"
	if (t.outcome !== "applied") return "unavailable"
	if (t.reason !== "execution_stagnation_recovery_exhausted") return "unavailable"
	return "execution_stagnation_exhausted"
}

/** model LinkedDetail — unique same-run same-eval request, FIELDWISE detail. */
export function oracleLinkedDetail(sn: OracleSnapshot): OracleDetail | undefined {
	const t = sn.terminal
	if (t === undefined || t.evalSeq === undefined) return undefined
	if (t.outcome !== "applied") return undefined
	const matches = sn.requests.filter((r) => r.run === sn.run && r.evalSeq === t.evalSeq)
	if (matches.length !== 1) return undefined
	return oracleProject(matches[0].counts)
}

/** model Resolve — STATELESS. */
export function oracleResolve(
	writer: OracleWriter,
	exp: OracleExpected | null,
	snaps: readonly OracleSnapshot[],
): OracleResolution {
	if (writer === "operator_cancel") return { cause: "operator_interruption" }
	if (writer !== "runtime_interruption") return { cause: "unavailable" }
	if (exp === null) return { cause: "unavailable" }
	const matches = snaps.filter((s) => s.session === exp.session && s.run === exp.run)
	if (matches.length !== 1) return { cause: "unavailable" }
	const sn = matches[0]
	const cause = oracleClassifyTerminal(sn.terminal)
	if (cause === "unavailable") return { cause: "unavailable" }
	const detail = oracleLinkedDetail(sn)
	return { cause, ...(detail !== undefined ? { detail } : {}), sourceRun: sn.run }
}

/** model SelectedCause. */
export function oracleSelectedCause(
	phase: string,
	stateStamp: number,
	stateTaskId: string,
	stateEpoch: number,
	reason: OracleReasonProj | null,
): OracleCause {
	if (phase !== "resumable") return "unavailable"
	if (reason === null) return "unavailable"
	if (reason.stamp === stateStamp && reason.taskId === stateTaskId && reason.epoch === stateEpoch) {
		return reason.cause
	}
	return "unavailable"
}

function mkPublication(stamp: number, phase: string, owner: OracleOwner, r: OracleResolution): OraclePublication {
	if (phase === "resumable") {
		return { stamp, phase, owner, cause: r.cause, ...(r.detail !== undefined ? { detail: r.detail } : {}) }
	}
	return { stamp, phase, owner, cause: "unavailable" }
}

/** model Deposit — expected occurrence DERIVED from the accepted applicant owner. */
export function oracleDeposit(
	st: OracleState,
	applicant: OracleOwner,
	writer: OracleWriter,
	snaps: readonly OracleSnapshot[],
	nextPhase: string,
): OracleState {
	if (applicant.taskId !== st.owner.taskId || applicant.epoch !== st.owner.epoch || applicant.run !== st.owner.run) {
		return st
	}
	const exp: OracleExpected = { session: applicant.taskId, run: applicant.run }
	const r = oracleResolve(writer, exp, snaps)
	return {
		owner: st.owner,
		phase: nextPhase,
		stamp: st.stamp + 1,
		publication: mkPublication(st.stamp + 1, nextPhase, st.owner, r),
		...(st.deferred !== undefined ? { deferred: st.deferred } : {}),
	}
}

/** model Advance — expected occurrence DERIVED from the NEW owner. */
export function oracleAdvance(
	st: OracleState,
	nextOwner: OracleOwner,
	writer: OracleWriter,
	snaps: readonly OracleSnapshot[],
	nextPhase: string,
	nextDeferred?: string,
): OracleState {
	const exp: OracleExpected = { session: nextOwner.taskId, run: nextOwner.run }
	const r = oracleResolve(writer, exp, snaps)
	return {
		owner: nextOwner,
		phase: nextPhase,
		stamp: st.stamp + 1,
		publication: mkPublication(st.stamp + 1, nextPhase, nextOwner, r),
		...(nextDeferred !== undefined ? { deferred: nextDeferred } : {}),
	}
}

/** model ReleaseDeferred — expected occurrence from the CURRENT MARKER. */
export function oracleReleaseDeferred(
	st: OracleState,
	applicant: OracleOwner,
	markerRun: string,
	writer: OracleWriter,
	snaps: readonly OracleSnapshot[],
): OracleState {
	if (applicant.taskId !== st.owner.taskId || applicant.epoch !== st.owner.epoch || applicant.run !== st.owner.run) {
		return st
	}
	if (st.deferred !== markerRun) return st
	const exp: OracleExpected = { session: applicant.taskId, run: markerRun }
	const r = oracleResolve(writer, exp, snaps)
	return {
		owner: st.owner,
		phase: "resumable",
		stamp: st.stamp + 1,
		publication: mkPublication(st.stamp + 1, "resumable", st.owner, r),
	}
}
