// ACT-CLINEMM-OPD-01-C3-C3 — W2a mixed-validity EXECUTABLE CONTROL.
//
// Runs the INCUMBENT (C3-C2) real kernel `resolvePauseCauseForWriter` and the
// INCUMBENT oracle `oracleResolve` on an E10-shaped MIXED-VALIDITY request and
// compares the per-field detail. Production validates each count INDIVIDUALLY
// (`readBoundedCount`: integral, finite, >= 0, else absent), so invalid fields
// are omitted while valid siblings survive. The incumbent model/oracle is
// ALL-OR-NOTHING (`CountsValid` requires all six valid; `oracleLinkedDetail`
// returns counts or undefined). This control records which behaviour the REAL
// incumbent kernel exhibits so the W2a correction is evidence-based.
//
// Real production seam: the real @cline/core retention store
// (observeSdkAbortCauseRecord / captureSdkAbortCauseSnapshot) + real shared
// ModelBehaviorTraceRecorder + real host resolver. EVIDENCE CLASS:
// REAL_PRODUCTION_SEAM + SYNTHETIC_REAL (no live runtime, no live UI).

import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../apps/vscode/node_modules/@cline/core/dist/index.js"
import { ModelBehaviorTraceRecorder } from "../../../apps/vscode/node_modules/@cline/shared/dist/index.js"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import { resolvePauseCauseForWriter } from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { oracleResolve, type OracleCounts, type OracleSnapshot } from "./opd01c3c2.oracle.ts"

const S = "1797832443523_opdc3c3mv"
const R = "execution_stagnation_recovery_exhausted" as const
const RW = RUNTIME_INTERRUPTION_WRITER

const SIX_KEYS = [
	["finalUnproductiveRounds", "stagnationUnproductiveRounds"],
	["unproductiveRoundThreshold", "stagnationUnproductiveRoundThreshold"],
	["episodeRecoveryCharged", "stagnationEpisodeInstructionsInjected"],
	["episodeRecoveryLimit", "stagnationMaxRecoveryInstructions"],
	["runRecoveryCharged", "stagnationRunInstructionsInjected"],
	["runRecoveryLimit", "stagnationMaxTotalRecoveryInstructions"],
] as const

type SixValues = readonly [unknown, unknown, unknown, unknown, unknown, unknown]

function feedAndResolve(values: SixValues): {
	prodDetail: Record<string, unknown> | undefined
	prodCause: string
} {
	_resetSdkAbortCauseRetention()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe = (event: string, sessionId: string, runId: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3c3mv", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	observe("model_request_start", S, "runA", {})
	const req: Record<string, unknown> = {
		abortOrigin: "runtime_controlled_stop",
		initiator: "agent_runtime",
		stopAuthority: "terminal_authority",
		stopReason: R,
		stagnationTerminalEvaluationSeq: 11,
	}
	SIX_KEYS.forEach(([, protoKey], i) => {
		req[protoKey] = values[i]
	})
	observe("run_abort_requested", S, "runA", req)
	observe("run_terminated", S, "runA", {
		status: "aborted",
		stopReason: R,
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 11,
	})
	const prod = resolvePauseCauseForWriter(RW, S, "runA")
	return {
		prodDetail: prod?.detail as Record<string, unknown> | undefined,
		prodCause: prod?.cause ?? "unavailable",
	}
}

function oracleFor(values: SixValues, allInvalid: boolean): string {
	const counts: OracleCounts | null = allInvalid
		? null
		: {
				finalUnproductiveRounds: values[0] as number,
				unproductiveRoundThreshold: values[1] as number,
				episodeCharged: values[2] as number,
				episodeLimit: values[3] as number,
				runCharged: values[4] as number,
				runLimit: values[5] as number,
			}
	const snap: OracleSnapshot = {
		session: S,
		run: "runA",
		terminal: { status: "aborted", outcome: "applied", reason: R, evalSeq: 11 },
		requests: [{ run: "runA", evalSeq: 11, counts }],
	}
	const r = oracleResolve("runtime_interruption", { session: S, run: "runA" }, [snap])
	return JSON.stringify(r.detail ?? null)
}

function presentKeySet(detail: Record<string, unknown> | undefined): string[] {
	if (detail === undefined) return []
	return SIX_KEYS.map(([k]) => k).filter((k) => detail[k] !== undefined)
}

const cases: ReadonlyArray<{ name: string; values: SixValues; oracleAllInvalid: boolean }> = [
	{
		// E10 exact pattern: final rounds=5.5, threshold=-1, episode charged=NaN;
		// valid episode limit=2, run charged=3, run limit=4.
		name: "MIXED-E10 (5.5 | -1 | NaN | 2 | 3 | 4)",
		values: [5.5, -1, Number.NaN, 2, 3, 4],
		oracleAllInvalid: false,
	},
	{
		name: "ONE-INVALID-MISSING (5 | undefined | 2 | 2 | 3 | 4)",
		values: [5, undefined, 2, 2, 3, 4],
		oracleAllInvalid: false,
	},
	{
		name: "ALL-VALID (5 | 5 | 2 | 2 | 3 | 4)",
		values: [5, 5, 2, 2, 3, 4],
		oracleAllInvalid: false,
	},
	{
		name: "ALL-INVALID (strings)",
		values: ["x", "x", "x", "x", "x", "x"],
		oracleAllInvalid: true,
	},
]

let mismatches = 0
for (const c of cases) {
	const { prodDetail, prodCause } = feedAndResolve(c.values)
	const prodPresent = presentKeySet(prodDetail)
	const oracleStr = oracleFor(c.values, c.oracleAllInvalid)
	const prodSix: Record<string, unknown> = {}
	for (const [k] of SIX_KEYS) prodSix[k] = prodDetail?.[k] ?? null
	console.log(`\n=== ${c.name} ===`)
	console.log(`  prodCause           : ${prodCause}`)
	console.log(`  prodDetail(stopCode): ${JSON.stringify(prodDetail?.stopReasonCode ?? null)}`)
	console.log(`  prod six (present)  : ${JSON.stringify(prodPresent)}`)
	console.log(`  oracle detail       : ${oracleStr}`)
	const oracleParsed = JSON.parse(oracleStr) as Record<string, number> | null
	let oracleSix: Record<string, unknown>
	if (oracleParsed === null) {
		oracleSix = Object.fromEntries(SIX_KEYS.map(([k]) => [k, null]))
	} else {
		oracleSix = {
			finalUnproductiveRounds: oracleParsed.finalUnproductiveRounds,
			unproductiveRoundThreshold: oracleParsed.unproductiveRoundThreshold,
			episodeRecoveryCharged: oracleParsed.episodeCharged,
			episodeRecoveryLimit: oracleParsed.episodeLimit,
			runRecoveryCharged: oracleParsed.runCharged,
			runRecoveryLimit: oracleParsed.runLimit,
		}
	}
	const equal = JSON.stringify(prodSix) === JSON.stringify(oracleSix)
	console.log(`  prodSix             : ${JSON.stringify(prodSix)}`)
	console.log(`  oracleSix           : ${JSON.stringify(oracleSix)}`)
	console.log(`  MATCH               : ${equal}`)
	if (!equal) mismatches++
}
console.log(`\nincumbent mixed-validity mismatches: ${mismatches}/${cases.length}`)
