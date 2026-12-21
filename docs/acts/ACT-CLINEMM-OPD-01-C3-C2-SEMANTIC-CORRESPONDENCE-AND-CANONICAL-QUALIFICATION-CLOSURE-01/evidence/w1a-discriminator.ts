// ACT-CLINEMM-OPD-01-C3-C2 — W1a minimal discriminator (P0 qualification integrity).
// Feeds a coherent APPLIED occurrence A (known cause + six linked counters) to
// (a) the FROZEN C3-C1 model-derived oracle (consumed-set semantics) and
// (b) the REAL production resolver over the REAL @cline/core retention store.
// Resolves A twice with retained evidence UNCHANGED, then probes same-session B.

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const REPO = process.cwd()

const core = await import(join(REPO, "apps/vscode/node_modules/@cline/core/dist/index.js"))
const shared = await import(join(REPO, "apps/vscode/node_modules/@cline/shared/dist/index.js"))
const pauseReason = await import(join(REPO, "apps/vscode/src/shared/pause-reason.ts"))
const turnAbort = await import(join(REPO, "apps/vscode/src/sdk/turn-abort-origin.ts"))
const oracle = await import(join(REPO, "tools/formal-verification/verification/opd01c3c1.oracle.ts"))

const { _resetSdkAbortCauseRetention, captureSdkAbortCauseSnapshot, observeSdkAbortCauseRecord, setSdkAbortCauseRecordProvider } = core
const { ModelBehaviorTraceRecorder } = shared
const { resolvePauseCauseForWriter } = turnAbort
const RW = pauseReason.RUNTIME_INTERRUPTION_WRITER

const S = "1797832443523_opdc3c2"
const COUNTS = { finalUnproductiveRounds: 5, unproductiveRoundThreshold: 5, episodeCharged: 2, episodeLimit: 2, runCharged: 3, runLimit: 4 }

function feed(snaps: any[]): void {
	_resetSdkAbortCauseRetention()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe = (event: string, sessionId: string, runId: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3c2", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	for (const sn of snaps) {
		observe("model_request_start", sn.session, sn.run, {})
		for (const req of sn.requests) {
			observe("run_abort_requested", sn.session, sn.run, {
				abortOrigin: "runtime_controlled_stop", initiator: "agent_runtime", stopAuthority: "terminal_authority",
				stopReason: "execution_stagnation_recovery_exhausted", stagnationTerminalEvaluationSeq: req.evalSeq,
				stagnationUnproductiveRounds: req.counts.finalUnproductiveRounds,
				stagnationUnproductiveRoundThreshold: req.counts.unproductiveRoundThreshold,
				stagnationEpisodeInstructionsInjected: req.counts.episodeCharged,
				stagnationMaxRecoveryInstructions: req.counts.episodeLimit,
				stagnationRunInstructionsInjected: req.counts.runCharged,
				stagnationMaxTotalRecoveryInstructions: req.counts.runLimit,
			})
		}
		if (sn.terminal !== undefined) {
			observe("run_terminated", sn.session, sn.run, {
				status: sn.terminal.status === "aborted" ? "aborted" : "failed",
				stopReason: sn.terminal.reason === "execution_stagnation_recovery_exhausted" ? "execution_stagnation_recovery_exhausted" : "some_other_reason",
				stagnationTerminalOutcome: sn.terminal.outcome,
				...(sn.terminal.evalSeq !== undefined ? { stagnationTerminalEvaluationSeq: sn.terminal.evalSeq } : {}),
			})
		}
	}
}

const A = { session: S, run: "runA", terminal: { status: "aborted", outcome: "applied", reason: "execution_stagnation_recovery_exhausted", evalSeq: 11 }, requests: [{ run: "runA", evalSeq: 11, counts: COUNTS }] }
const B_ONLY = { session: S, run: "runB", requests: [] }
const B_APPLIED = { session: S, run: "runB", terminal: { status: "aborted", outcome: "applied", reason: "execution_stagnation_recovery_exhausted", evalSeq: 22 }, requests: [{ run: "runB", evalSeq: 22, counts: COUNTS }] }

function fmt(r: any): string {
	return JSON.stringify({ cause: r?.cause ?? "unavailable", detail: r?.detail ?? null, sourceOccurrence: r?.sourceOccurrence ?? null })
}
function fmtOracle(r: any): string {
	return JSON.stringify({ cause: r.cause, detail: r.detail ?? null, sourceOccurrence: r.sourceRun ?? null })
}
function sha(): string {
	return createHash("sha256").update(readFileSync(join(REPO, "tools/formal-verification/verification/opd01c3c1.oracle.ts"))).digest("hex")
}

const expectedA = { session: S, run: "runA" }
const expectedB = { session: S, run: "runB" }
console.log(`oracleSha256=${sha()}`)

feed([A])
const prodA1 = resolvePauseCauseForWriter(RW, S, "runA")
const oracleA1 = oracle.oracleResolve("runtime_interruption", expectedA, [A], new Set<string>())
console.log(`A_RESOLVE_1 production=${fmt(prodA1)}`)
console.log(`A_RESOLVE_1 oracle(consumed={})  =${fmtOracle(oracleA1)}`)

const prodA2 = resolvePauseCauseForWriter(RW, S, "runA")
const oracleA2 = oracle.oracleResolve("runtime_interruption", expectedA, [A], new Set<string>(["runA"]))
console.log(`A_RESOLVE_2 production=${fmt(prodA2)}`)
console.log(`A_RESOLVE_2 oracle(consumed={runA})=${fmtOracle(oracleA2)}`)

const qf4Discrepancy = prodA2?.cause === "execution_stagnation_exhausted" && oracleA2.cause === "unavailable"

const prodB_retainedA = resolvePauseCauseForWriter(RW, S, "runB")
const oracleB_retainedA = oracle.oracleResolve("runtime_interruption", expectedB, [A, B_ONLY], new Set<string>(["runA"]))
console.log(`B_RETAINED_A production=${fmt(prodB_retainedA)}`)
console.log(`B_RETAINED_A oracle=${fmtOracle(oracleB_retainedA)}`)

feed([A, B_APPLIED])
const prodB_own = resolvePauseCauseForWriter(RW, S, "runB")
const oracleB_own = oracle.oracleResolve("runtime_interruption", expectedB, [A, B_APPLIED], new Set<string>(["runA"]))
console.log(`B_OWN_EVIDENCE production=${fmt(prodB_own)}`)
console.log(`B_OWN_EVIDENCE oracle=${fmtOracle(oracleB_own)}`)

console.log(`INCUMBENT_QF4_DISCREPANCY_RED=${qf4Discrepancy ? "REPRODUCED" : "NOT_REPRODUCED"}`)
process.exit(qf4Discrepancy ? 0 : 1)
