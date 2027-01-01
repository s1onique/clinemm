// ACT-CLINEMM-ALM-05-C9-... W1/R1 — REPRODUCTION PROBE for the C8 review negatives.
//
// Executes the ACTUAL production collectors and the ACTUAL independent validator
// (no duplicate implementation) to observe the current behaviour on two
// controlled negatives:
//
//   P0-01 FOREIGN_D_ROW_ACCEPTED      — a foreign oracle row appended to the real
//                                       oracle stdout is silently ignored.
//   P0-02 STALE_RT_OBSERVATION_REBOUND — an observation set that carries an
//                                       ORIGINAL producer digest B while the run
//                                       expects digest A is re-bound to A.
//
// This probe is a diagnostic reproduction, NOT evidence acceptance.
import { readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import {
	collectAlm05DCorrespondence,
	collectAlm05ECorrespondence,
	collectAlm05ObservedRows,
} from "../../../../tools/formal-verification/verification/alm05.correspondence.collectors.ts"
import { buildAlm05ExpectedIndex, validateAlm05Correspondence } from "../../../../tools/formal-verification/status/alm05.correspondence.validator.ts"

const C8_ORACLE_STDOUT =
	".factory/evidence/ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01/w5/oracle-rows-py.txt"
const ELM_DOMAIN = "apps/vscode/elm/learn-decision-authority/src/Domain.elm"
const TS_TOOLS = "sdk/packages/shared/src/llms/tools.ts"

function readRepo(path: string): string {
	return readFileSync(`${process.cwd()}/${path}`, "utf8")
}

const digestA = "a".repeat(64)
const digestB = "b".repeat(64)

const oracleStdout = readRepo(C8_ORACLE_STDOUT)

function joinAndValidate(dStdout: string): unknown {
	const d = collectAlm05DCorrespondence({ oracleStdout: dStdout, exitCode: 0, sourceDigest: digestA })
	const e = collectAlm05ECorrespondence({
		elmSource: readRepo(ELM_DOMAIN),
		tsPolicySource: readRepo(TS_TOOLS),
		sourceDigest: digestA,
	})
	const observations = buildAlm05ExpectedIndex()
		.filter((cell) => cell.arm === "R" || cell.arm === "T")
		.map((cell) => ({ arm: cell.arm as "R" | "T", key: cell.key, facts: cell.facts }))
	const rt = collectAlm05ObservedRows({ observations, sourceDigest: digestA } as never)
	const rows = [...d.rows, ...e.rows, ...rt.rows]
	const verdict = validateAlm05Correspondence({ rows, sourceDigest: digestA })
	return {
		dReasons: d.reasons,
		dRowCount: d.rows.length,
		rtReasons: rt.reasons,
		rtRowCount: rt.rows.length,
		verdictAccepted: verdict.accepted,
		verdictReasons: verdict.reasons,
		comparableCount: verdict.comparableCount,
	}
}

const baseline = joinAndValidate(oracleStdout)

const foreignStdout = `${oracleStdout}\nQ99_foreign_subkey\tUNKNOWN\n`
const p001 = joinAndValidate(foreignStdout)

// P0-02: an observation set whose rows were produced against digest B, while the
// joined run expects digest A. The current observation shape has NO digest field
// at all: the collector stamps the caller's digest onto every row.
const staleObservations = buildAlm05ExpectedIndex()
	.filter((cell) => cell.arm === "R" || cell.arm === "T")
	.map((cell) => ({
		arm: cell.arm as "R" | "T",
		key: cell.key,
		facts: cell.facts,
		metadata: { producedAgainst: digestB },
	}))
const staleCollect = collectAlm05ObservedRows({ observations: staleObservations, sourceDigest: digestA } as never)
const staleVerdict = validateAlm05Correspondence({
	rows: staleCollect.rows,
	sourceDigest: digestA,
})

const dForP002 = collectAlm05DCorrespondence({ oracleStdout, exitCode: 0, sourceDigest: digestA })
const eForP002 = collectAlm05ECorrespondence({
	elmSource: readRepo(ELM_DOMAIN),
	tsPolicySource: readRepo(TS_TOOLS),
	sourceDigest: digestA,
})
const staleJoinedVerdict = validateAlm05Correspondence({
	rows: [...dForP002.rows, ...eForP002.rows, ...staleCollect.rows],
	sourceDigest: digestA,
})

// Exit-evidence encoding: permissive parseInt acceptance of malformed text.
const permissiveExit = Number.parseInt("0abc", 10)

const report = {
	probe: "ALM05_C9_R1_REPRO_P0",
	subject: {
		oracleStdoutPath: C8_ORACLE_STDOUT,
		oracleStdoutSha256: createHash("sha256").update(oracleStdout, "utf8").digest("hex"),
		oracleStdoutLineCount: oracleStdout.split(/\r?\n/).length,
		digestA,
		digestB,
	},
	baselinePositiveControl: baseline,
	P0_01_foreign_d_row: {
		appendedLine: "Q99_foreign_subkey\tUNKNOWN",
		...p001,
	},
	P0_02_stale_rt_observation: {
		collectorReasons: staleCollect.reasons,
		rowDigestStampedByCollector: staleCollect.rows[0]?.sourceDigest,
		originalProducerDigestRecordedInMetadata: digestB,
		verdictAccepted: staleVerdict.accepted,
		verdictReasons: staleVerdict.reasons,
		joinedVerdictAccepted: staleJoinedVerdict.accepted,
		joinedVerdictReasons: staleJoinedVerdict.reasons,
		joinedComparableCount: staleJoinedVerdict.comparableCount,
	},
	permissiveExitParse: { input: "0abc", parsed: permissiveExit },
}

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
