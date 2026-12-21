// ACT-CLINEMM-OPD-01-C3-C1 — INDEPENDENT model-derived oracle.
//
// This restates the semantics of the verified Dafny model
// (opd01c3c1.terminal-application-authority.dfy) in TypeScript. It imports
// NOTHING from production: it is the model-derived expected table used by the
// correspondence harness, so a behavioural row that passes is a genuine
// production-vs-model comparison, never a production self-test.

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

export interface OracleTerminal {
	readonly status: "aborted" | "other"
	readonly outcome: "applied" | "requested" | "not_applied"
	readonly reason: "execution_stagnation_recovery_exhausted" | "other"
	readonly evalSeq?: number
}

export interface OracleRequest {
	readonly run: string
	readonly evalSeq: number
	readonly counts: OracleCounts
}

export interface OracleSnapshot {
	readonly session: string
	readonly run: string
	readonly terminal?: OracleTerminal
	readonly requests: readonly OracleRequest[]
}

export interface OracleExpected {
	readonly session: string
	readonly run: string
}

export interface OracleResolution {
	readonly cause: OracleCause
	readonly detail?: OracleCounts
	readonly sourceRun?: string
}

/** model ClassifyTerminal */
export function oracleClassifyTerminal(t: OracleTerminal | undefined): OracleCause {
	if (t === undefined) return "unavailable"
	if (t.status !== "aborted") return "unavailable"
	if (t.outcome !== "applied") return "unavailable"
	if (t.reason !== "execution_stagnation_recovery_exhausted") return "unavailable"
	return "execution_stagnation_exhausted"
}

/** model LinkedDetail — unique request of the SAME run AND the SAME evaluation */
export function oracleLinkedDetail(sn: OracleSnapshot): OracleCounts | undefined {
	const t = sn.terminal
	if (t === undefined || t.evalSeq === undefined) return undefined
	if (t.outcome !== "applied") return undefined
	const matches = sn.requests.filter((r) => r.run === sn.run && r.evalSeq === t.evalSeq)
	return matches.length === 1 ? matches[0].counts : undefined
}

/** model Resolve — expected (session, run) supplied independently */
export function oracleResolve(
	writer: OracleWriter,
	exp: OracleExpected,
	snaps: readonly OracleSnapshot[],
	consumed: ReadonlySet<string>,
): OracleResolution {
	if (writer === "operator_cancel") return { cause: "operator_interruption" }
	if (writer !== "runtime_interruption") return { cause: "unavailable" }
	const matches = snaps.filter((s) => s.session === exp.session && s.run === exp.run)
	if (matches.length !== 1) return { cause: "unavailable" }
	const sn = matches[0]
	if (consumed.has(sn.run)) return { cause: "unavailable" }
	const cause = oracleClassifyTerminal(sn.terminal)
	if (cause === "unavailable") return { cause: "unavailable" }
	const detail = oracleLinkedDetail(sn)
	return {
		cause,
		...(detail !== undefined ? { detail } : {}),
		sourceRun: sn.run,
	}
}

/** model Present — selected publication coherence (seq match) */
export function oraclePresent(
	selectedSeq: number,
	reasonSeq: number,
	cause: OracleCause,
): OracleCause {
	return selectedSeq === reasonSeq ? cause : "unavailable"
}
