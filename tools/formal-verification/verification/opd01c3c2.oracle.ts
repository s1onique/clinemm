// ACT-CLINEMM-OPD-01-C3-C2 — INDEPENDENT model-derived oracle (successor).
//
// Restates the semantics of the verified successor Dafny model
// (opd01c3c2.terminal-application-authority.dfy) in TypeScript. Imports
// NOTHING from production: it is the model-derived expected table used by the
// correspondence harness, so a passing row is a genuine comparison.
//
// CORRECTION vs C3-C1: NO consumed set. Production has no consumed-occurrence
// cache (W1a RED established the C3-C1 mismatch); the model and this oracle are
// STATELESS exact lookups over an independently supplied expected identity.

export type OracleCause = "operator_interruption" | "execution_stagnation_exhausted" | "unavailable"
export type OracleWriter = "operator_cancel" | "runtime_interruption" | "other"

export interface OracleCounts {
	readonly finalUnproductiveRounds: number
	readonly unproductiveRoundThreshold: number
	readonly episodeCharged: number
	readonly episodeLimit: number
	readonly runCharged: number
	readonly runLimit: number
}

/**
 * The expected occurrence is independently supplied by the accepted transition.
 * `null` models the model's NoExpected (a MISSING expected identity — not an
 * empty snapshot list).
 */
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
	/** A scalar count is valid only when an integral non-negative number; `null` = malformed. */
	readonly counts: OracleCounts | null
}

export interface OracleSnapshot {
	readonly session: string
	readonly run: string
	readonly terminal?: OracleTerminal
	readonly requests: readonly OracleRequest[]
}

export interface OracleResolution {
	readonly cause: OracleCause
	readonly detail?: OracleCounts
	readonly sourceRun?: string
}

export interface OracleOwner {
	readonly taskId: string
	readonly epoch: number
	readonly run: number
}

export interface OraclePublication {
	readonly stamp: number
	readonly phase: "streaming" | "resumable" | "completed"
	readonly owner: OracleOwner
	readonly cause: OracleCause
	readonly detail?: OracleCounts
}

export interface OracleState {
	readonly owner: OracleOwner
	readonly phase: "streaming" | "resumable" | "completed"
	readonly stamp: number
	readonly publication: OraclePublication
	readonly deferred?: number
}

export interface OracleReasonProj {
	readonly cause: OracleCause
	readonly stamp: number
	readonly taskId: string
	readonly epoch: number
}

/** model ClassifyTerminal — status, outcome and reason are SEPARATE facts. */
export function oracleClassifyTerminal(t: OracleTerminal | undefined): OracleCause {
	if (t === undefined) return "unavailable"
	if (t.status !== "aborted") return "unavailable"
	if (t.outcome !== "applied") return "unavailable"
	if (t.reason !== "execution_stagnation_recovery_exhausted") return "unavailable"
	return "execution_stagnation_exhausted"
}

/** model LinkedDetail — unique request of SAME run AND SAME applied evaluation; valid scalars only. */
export function oracleLinkedDetail(sn: OracleSnapshot): OracleCounts | undefined {
	const t = sn.terminal
	if (t === undefined || t.evalSeq === undefined) return undefined
	if (t.outcome !== "applied") return undefined
	const matches = sn.requests.filter((r) => r.run === sn.run && r.evalSeq === t.evalSeq)
	if (matches.length !== 1) return undefined
	const counts = matches[0].counts
	return counts === null ? undefined : counts
}

/** model Resolve — STATELESS. NO consumed set. exp === null models NoExpected. */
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
	return {
		cause,
		...(detail !== undefined ? { detail } : {}),
		sourceRun: sn.run,
	}
}

/**
 * model SelectedCause — projection coherence over phase + stamped identity
 * (stamp, taskId, epoch). Absence/mismatch/non-resumable fall back to unavailable.
 */
export function oracleSelectedCause(
	phase: "streaming" | "resumable" | "completed",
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

/** model LabelOf — closed label identity (1=a,2=b,3=c). */
export function oracleLabel(c: OracleCause): number {
	return c === "operator_interruption" ? 1 : c === "execution_stagnation_exhausted" ? 2 : 3
}

function mkPublication(
	stamp: number,
	phase: "streaming" | "resumable" | "completed",
	owner: OracleOwner,
	r: OracleResolution,
): OraclePublication {
	if (phase === "resumable") {
		return { stamp, phase, owner, cause: r.cause, ...(r.detail !== undefined ? { detail: r.detail } : {}) }
	}
	return { stamp, phase, owner, cause: "unavailable" }
}

/** model Deposit — accepted only for the CURRENT owner; else no-op. */
export function oracleDeposit(
	st: OracleState,
	applicant: OracleOwner,
	writer: OracleWriter,
	exp: OracleExpected | null,
	snaps: readonly OracleSnapshot[],
	nextPhase: "streaming" | "resumable" | "completed",
): OracleState {
	const sameOwner =
		applicant.taskId === st.owner.taskId && applicant.epoch === st.owner.epoch && applicant.run === st.owner.run
	if (!sameOwner) return st
	const r = oracleResolve(writer, exp, snaps)
	return {
		owner: st.owner,
		phase: nextPhase,
		stamp: st.stamp + 1,
		publication: mkPublication(st.stamp + 1, nextPhase, st.owner, r),
		...(st.deferred !== undefined ? { deferred: st.deferred } : {}),
	}
}

/** model Advance — a lifecycle advance SUPERSEDES the owner. */
export function oracleAdvance(
	st: OracleState,
	nextOwner: OracleOwner,
	writer: OracleWriter,
	exp: OracleExpected | null,
	snaps: readonly OracleSnapshot[],
	nextPhase: "streaming" | "resumable" | "completed",
	nextDeferred?: number,
): OracleState {
	const r = oracleResolve(writer, exp, snaps)
	return {
		owner: nextOwner,
		phase: nextPhase,
		stamp: st.stamp + 1,
		publication: mkPublication(st.stamp + 1, nextPhase, nextOwner, r),
		...(nextDeferred !== undefined ? { deferred: nextDeferred } : {}),
	}
}

/** model ReleaseDeferred — accepted only for current owner AND current marker. */
export function oracleReleaseDeferred(
	st: OracleState,
	applicant: OracleOwner,
	markerRun: number,
	writer: OracleWriter,
	exp: OracleExpected | null,
	snaps: readonly OracleSnapshot[],
): OracleState {
	const sameOwner =
		applicant.taskId === st.owner.taskId && applicant.epoch === st.owner.epoch && applicant.run === st.owner.run
	if (!sameOwner) return st
	if (st.deferred !== markerRun) return st
	const r = oracleResolve(writer, exp, snaps)
	return {
		owner: st.owner,
		phase: "resumable",
		stamp: st.stamp + 1,
		publication: mkPublication(st.stamp + 1, "resumable", st.owner, r),
	}
}
