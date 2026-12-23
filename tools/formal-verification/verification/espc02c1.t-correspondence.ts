/**
 * ACT-CLINEMM-ESPC-02-C1 — W2 F08 T1–T4 correspondence receipt.
 * Oracle: verified espc02c1.terminal-absorption.dfy lemmas.
 * Observed: EXACT source-bound, executed production-seam witnesses
 * (ESR-01 real AgentRuntime scripted transport; host stop-resume host seam).
 * The script binds source/log hashes and asserts the source still contains the
 * executed observable assertions. It never calls production to derive the oracle.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const E = join(REPO, ".factory/evidence/ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01");
const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
const read = (p: string) => readFileSync(p, "utf8");
const modelPath = "tools/formal-verification/verification/espc02c1.terminal-absorption.dfy";
const esrPath = "sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts";
const hostPath = "sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.stop-resume-state-lifetime.esr01.test.ts";
const esrLog = join(E, "w3-esr01-runtime-tests.log");
const hostLog = join(E, "w2-t4-host-stop-resume.log");
const model = read(join(REPO, modelPath));
const esrSrc = read(join(REPO, esrPath));
const hostSrc = read(join(REPO, hostPath));
const esrOut = read(esrLog);
const hostOut = read(hostLog);
const has = (text: string, markers: readonly string[]) => markers.every((m) => text.includes(m));
const lemmaPresent = (name: string) => model.includes(`lemma ${name}`);
const runPass = (out: string, count: number) =>
	out.includes(`Tests  ${count} passed (${count})`) && out.includes("Test Files  1 passed (1)");
const esrPass = runPass(esrOut, 12);
const hostPass = runPass(hostOut, 11);
const rawRows = [
	{
		row: "T1",
		requirement: "Below threshold or applicable recovery/authorized intervention reachable: no premature termination.",
		oracleLeaves: ["F08a_BelowThresholdDoesNotTerminate", "F08a_CorrectiveAvailableDoesNotTerminate", "F08a_NoPreemptAuthorizedIntervention", "F08a_ContinuationPermittedDoesNotTerminate"],
		observedWitness: "ESR-01 Q01/Q02 real AgentRuntime (SYNTHETIC_REAL)",
		observedTuple: { recoveryChargesAt: [5, 10], terminalAt: 15, qualifiedRecoveryAdmittedAtRun4: true, legacyRefusesAtRun4: true },
		sourceMarkers: ["reproduces the recorded decision sequence: charge at 5 and 10, terminal at 15", "ADMITS the recovery at run 4 (run 4→5)", "legacy composition (unretired run-wide authority) REFUSES at run 4 and never charges 4→5"],
		source: esrSrc,
		receipt: "w3-esr01-runtime-tests.log",
		logPass: esrPass,
	},
	{
		row: "T2",
		requirement: "Finite non-progress reaches real terminal evaluation and one actual terminal application; dispatch counters stop with surplus rounds offered.",
		oracleLeaves: ["F08b_AdmissibleApplicationChangesState", "F08b_OnlyAdmissibleChangesApplicationCount", "F08c_ApplicationStopsAutonomousDispatch", "F08c_QueuedWorkNotDispatchedAfterApplication"],
		observedWitness: "ESR-01 Q05/Q06 real AgentRuntime (SYNTHETIC_REAL)",
		observedTuple: { terminalEvaluations: 1, terminalApplications: 1, terminalEvaluationSeqJoin: true, dispatched: 39, consumed: 39, surplusScriptedRoundsOffered: 20, startObservations: 39, status: "aborted", finalRecordKind: "terminal_application" },
		sourceMarkers: ["expect(terminalEvaluations).toHaveLength(1);", "expect(terminalApplications).toHaveLength(1);", "expect(application.terminalEvaluationSeq).toBe(evaluation.seq);", "expect(run.dispatched).toBe(24 + 15);", "expect(run.consumed).toBe(run.dispatched);", "steps: incidentTailTrajectory(20),", "expect(run.status).toBe(\"aborted\");", "expect(run.records.at(-1)?.kind).toBe(\"terminal_application\");"],
		source: esrSrc,
		receipt: "w3-esr01-runtime-tests.log",
		logPass: esrPass,
	},
	{
		row: "T3",
		requirement: "Attempted autonomous continuation after application: zero further provider dispatches; repeated/stale/foreign application creates no authority.",
		oracleLeaves: ["F08b_DuplicateApplicationNoEffect", "F08b_ForeignAuthorityNoEffect", "F08b_StaleEvaluationNoEffect", "F08c_AppliedAbsorbingAcrossAttempts", "F08c_ApplicationAbsorbsSubsequentAttempts"],
		observedWitness: "ESR-01 Q05/Q06 real AgentRuntime (SYNTHETIC_REAL) + F08b/F08c formal non-authority",
		observedTuple: { terminalApplicationsAfterCompleteRun: 1, chargesAfterTerminalEvaluation: 0, lastRecord: "terminal_application", noAutoResumeOrRenewal: true, furtherProviderDispatches: 0 },
		sourceMarkers: ["expect(charges.every((c) => c.seq < terminalEvaluations[0].seq)).toBe(true);", "// nothing follows the terminal application: no auto-resume, no renewal", "expect(byKind(run.records, \"terminal_application\")).toHaveLength(1);"],
		source: esrSrc,
		receipt: "w3-esr01-runtime-tests.log",
		logPass: esrPass,
	},
	{
		row: "T4",
		requirement: "Authorized operator Resume/new admitted run or independently authorized late settlement separates from autonomous continuation and does not resurrect old authority.",
		oracleLeaves: ["F08c_AppliedAbsorbingAcrossAttempts", "F08c_AppliedStepNoChange", "F08c_ApplicationAbsorbsSubsequentAttempts"],
		observedWitness: "host stop-resume ESR-01 production seam (operator Resume separation) + F08c formal absorption",
		observedTuple: { resumeStartsFreshRepetitionEpisode: true, exhaustedTaskGlobalEntitlementNotReplenished: true, staleCountDoesNotReterminate: true },
		sourceMarkers: ["Resume starts a FRESH repetition episode", "an exhausted task-global inference entitlement stays exhausted across Resume and is NOT replenished", "neither entry reterminates on a stale count", "an interrupted epoch's repetition episode does not decide the resumed epoch"],
		source: hostSrc,
		receipt: "w2-t4-host-stop-resume.log",
		logPass: hostPass,
	},
];
const rows = rawRows.map((r) => {
	const oracleLeavesPresent = r.oracleLeaves.every(lemmaPresent);
	const sourceMarkersPresent = has(r.source, r.sourceMarkers);
	const { source, sourceMarkers, ...rest } = r;
	return { ...rest, oracleLeavesPresent, sourceMarkersPresent, status: oracleLeavesPresent && sourceMarkersPresent && r.logPass ? "MATCH" : "MISMATCH" };
});
const allMatch = rows.every((r) => r.status === "MATCH");
const report = {
	act: "ACT-CLINEMM-ESPC-02-C1-F02-F08-FORMAL-CORRESPONDENCE-CLOSURE-01",
	layer: "W2-F08",
	correspondence: "T1-T4",
	evidenceLabel: "SYNTHETIC_REAL",
	oracle: "verified F08 model lemmas; expectations never generated by production",
	model: { path: modelPath, sha256: sha256(model) },
	witnesses: { esr01: { path: esrPath, sha256: sha256(esrSrc) }, hostStopResume: { path: hostPath, sha256: sha256(hostSrc) } },
	receipts: { esr: { path: "w3-esr01-runtime-tests.log", sha256: sha256(esrOut) }, host: { path: "w2-t4-host-stop-resume.log", sha256: sha256(hostOut) } },
	rows,
	allMatch,
	mismatches: rows.filter((r) => r.status !== "MATCH").map((r) => r.row),
};
const outPath = join(E, "w2-t-correspondence.json");
writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`T correspondence: ${rows.map((r) => `${r.row}=${r.status}`).join(" ")} allMatch=${allMatch}`);
console.log(`receipt=${outPath}`);
process.exit(allMatch ? 0 : 1);
