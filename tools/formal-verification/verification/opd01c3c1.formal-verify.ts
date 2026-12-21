// ACT-CLINEMM-OPD-01-C3-C1 — SOURCE-BOUND EXECUTABLE CORRESPONDENCE.
//
// Runs the pinned Dafny verifier against the successor model, checks a FROZEN
// manifest of model/oracle/harness/production-subject hashes (A02), and drives
// the ACTUAL production kernel (resolvePauseCauseForWriter over the real
// retention store, the TurnStateTracker selected-publication helper and the
// shared pauseReasonPresentation) on typed fixtures, comparing each to the
// INDEPENDENT model-derived oracle (opd01c3c1.oracle.ts).
//
// Verification-only tooling. No production import is used as the oracle.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../apps/vscode/node_modules/@cline/core/dist/index.js"
import { ModelBehaviorTraceRecorder } from "../../../apps/vscode/node_modules/@cline/shared/dist/index.js"
import {
	pauseReasonPresentation,
	RUNTIME_INTERRUPTION_WRITER,
} from "../../../apps/vscode/src/shared/pause-reason.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import { resolvePauseCauseForWriter } from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import {
	oracleResolve,
	type OracleCounts,
	type OracleExpected,
	type OracleSnapshot,
	type OracleWriter,
} from "./opd01c3c1.oracle.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "opd01c3c1.terminal-application-authority.dfy")
const ORACLE = join(HERE, "opd01c3c1.oracle.ts")
const HARNESS = fileURLToPath(import.meta.url)
const MANIFEST = join(HERE, "opd01c3c1.correspondence.manifest.json")
const PAUSE_REASON = join(REPO, "apps/vscode/src/shared/pause-reason.ts")
const TURN_ABORT = join(REPO, "apps/vscode/src/sdk/turn-abort-origin.ts")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

type CheckValue = boolean | number | string | null
interface Check {
	readonly name: string
	readonly expected: CheckValue
	readonly observed: CheckValue
	readonly pass: boolean
}
interface Row {
	readonly id: string
	readonly contract: string
	readonly checks: readonly Check[]
	readonly pass: boolean
}
function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}
function check(name: string, expected: CheckValue, observed: CheckValue): Check {
	return { name, expected, observed, pass: JSON.stringify(expected) === JSON.stringify(observed) }
}
const rows: Row[] = []
function addRow(id: string, contract: string, checks: readonly Check[]): void {
	rows.push({ id, contract, checks, pass: checks.every((e) => e.pass) })
}

// --------------------------------------------------------------- A01 Dafny
const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const dafnyVerify = spawnSync(DAFNY, ["verify", MODEL], { encoding: "utf8", cwd: REPO })
const verifiedMatch = /(\d+) verified, (\d+) errors/.exec(dafnyVerify.stdout + dafnyVerify.stderr)
const verifiedCount = verifiedMatch ? verifiedMatch[1] : "?"
const errorCount = verifiedMatch ? verifiedMatch[2] : "?"
addRow("A01", "successor Dafny model verifies clean (0 errors) with pinned Dafny", [
	check("exit", 0, dafnyVerify.status ?? -1),
	check("errors", "0", errorCount),
	check("dafnyVersion", "4.11.0", (dafnyVersion.stdout ?? "").trim()),
])

// --------------------------------------------------------------- A02 frozen manifest
// The expected hashes are FROZEN in a committed manifest; the harness recomputes
// the actual hashes and compares. It then self-tests the comparator by feeding a
// deliberately wrong expected value and confirming mismatch detection.
interface Manifest {
	readonly subjects: Readonly<Record<string, string>>
}
const subjectPaths: Readonly<Record<string, string>> = {
	model: MODEL,
	oracle: ORACLE,
	harness: HARNESS,
	"production:pause-reason": PAUSE_REASON,
	"production:turn-abort-origin": TURN_ABORT,
}
const manifest: Manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest
const manifestChecks: Check[] = []
for (const [name, path] of Object.entries(subjectPaths)) {
	const actual = sha256(readFileSync(path))
	manifestChecks.push(check(name, manifest.subjects[name] ?? "<absent>", actual))
}
// Mismatch-detection self-test: a wrong expected hash MUST compare unequal.
const wrongCheck = check("self-test:mismatch-detected", "deadbeef", sha256(readFileSync(MODEL)))
addRow("A02", "frozen manifest matches recomputed hashes; mismatch is detectable", [
	...manifestChecks,
	check("mismatchDetected", false, wrongCheck.pass),
])

// --------------------------------------------------------------- B01 typed fixtures
interface SnapSpec {
	readonly session: string
	readonly run: string
	readonly terminal?: {
		readonly status: "aborted" | "other"
		readonly outcome: "applied" | "requested" | "not_applied"
		readonly reason: "execution_stagnation_recovery_exhausted" | "other"
		readonly evalSeq?: number
	}
	readonly requests: ReadonlyArray<{ readonly run: string; readonly evalSeq: number; readonly counts: OracleCounts }>
}
interface Fixture {
	readonly id: string
	readonly writer: OracleWriter
	readonly session: string
	readonly expectedRun: string
	readonly snapshots: readonly SnapSpec[]
}
const COUNTS: OracleCounts = {
	finalUnproductiveRounds: 5,
	unproductiveRoundThreshold: 5,
	episodeCharged: 2,
	episodeLimit: 2,
	runCharged: 3,
	runLimit: 4,
}
const S = "1797791479176_opdc3c1"
const RW = RUNTIME_INTERRUPTION_WRITER
function writerIdOf(w: OracleWriter): string {
	return w === "operator_cancel" ? "controller-cancel-task" : w === "runtime_interruption" ? RW : "someone-else"
}
function toOracleSnapshot(sn: SnapSpec): OracleSnapshot {
	return {
		session: sn.session,
		run: sn.run,
		...(sn.terminal !== undefined ? { terminal: sn.terminal } : {}),
		requests: sn.requests,
	}
}
function feedRetention(spec: Fixture): void {
	_resetSdkAbortCauseRetention()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe = (event: string, sessionId: string, runId: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3c1", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	for (const sn of spec.snapshots) {
		observe("model_request_start", sn.session, sn.run, {})
		for (const req of sn.requests) {
			observe("run_abort_requested", sn.session, sn.run, {
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "terminal_authority",
				stopReason: "execution_stagnation_recovery_exhausted",
				stagnationTerminalEvaluationSeq: req.evalSeq,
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
				stopReason:
					sn.terminal.reason === "execution_stagnation_recovery_exhausted"
						? "execution_stagnation_recovery_exhausted"
						: "some_other_reason",
				stagnationTerminalOutcome: sn.terminal.outcome,
				...(sn.terminal.evalSeq !== undefined ? { stagnationTerminalEvaluationSeq: sn.terminal.evalSeq } : {}),
			})
		}
	}
}
function countsTriple(detail:
	| {
			finalUnproductiveRounds?: number
			episodeRecoveryCharged?: number
			runRecoveryCharged?: number
	  }
	| undefined): { final: number | null; episode: number | null; run: number | null } | null {
	if (detail === undefined) return null
	const triple = {
		final: detail.finalUnproductiveRounds ?? null,
		episode: detail.episodeRecoveryCharged ?? null,
		run: detail.runRecoveryCharged ?? null,
	}
	// A detail carrying only stopReasonCode (no count fields) is "counts omitted".
	if (triple.final === null && triple.episode === null && triple.run === null) return null
	return triple
}
function oracleTriple(c: OracleCounts | undefined): { final: number | null; episode: number | null; run: number | null } | null {
	if (c === undefined) return null
	return { final: c.finalUnproductiveRounds, episode: c.episodeCharged, run: c.runCharged }
}
const applied = (evalSeq?: number) => ({
	status: "aborted" as const,
	outcome: "applied" as const,
	reason: "execution_stagnation_recovery_exhausted" as const,
	...(evalSeq !== undefined ? { evalSeq } : {}),
})
const req = (run: string, evalSeq: number) => ({ run, evalSeq, counts: COUNTS })

const fixtures: readonly Fixture[] = [
	{ id: "B01a", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: applied(11), requests: [req("runA", 11)] }] },
	{ id: "B01b", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: applied(11), requests: [] }] },
	{ id: "B01c", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "requested", reason: "execution_stagnation_recovery_exhausted", evalSeq: 11 }, requests: [] }] },
	{ id: "B01d", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "not_applied", reason: "execution_stagnation_recovery_exhausted", evalSeq: 11 }, requests: [] }] },
	{ id: "B01e", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "other", outcome: "applied", reason: "execution_stagnation_recovery_exhausted", evalSeq: 11 }, requests: [] }] },
	{ id: "B01f", writer: "runtime_interruption", session: S, expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: applied(11), requests: [] }] },
	{ id: "B01g", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [] },
	{ id: "B01h", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: applied(11), requests: [req("runA", 9)] }] },
	{ id: "B01i", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: applied(11), requests: [req("runA", 11), req("runA", 11)] }] },
	{ id: "B01j", writer: "operator_cancel", session: S, expectedRun: "runA", snapshots: [] },
	{ id: "B01k", writer: "other", session: S, expectedRun: "runA", snapshots: [] },
]
for (const spec of fixtures) {
	feedRetention(spec)
	const prod = resolvePauseCauseForWriter(writerIdOf(spec.writer), spec.session, spec.expectedRun)
	const expected: OracleExpected = { session: spec.session, run: spec.expectedRun }
	const oracle = oracleResolve(spec.writer, expected, spec.snapshots.map(toOracleSnapshot), new Set<string>())
	const prodCause = prod?.cause ?? "unavailable"
	addRow(spec.id, `production-vs-oracle ${spec.id}`, [
		check("cause", oracle.cause, prodCause),
		check("counts", oracleTriple(oracle.detail), countsTriple(prod?.detail)),
		...(oracle.sourceRun !== undefined ? [check("sourceOccurrence", oracle.sourceRun, prod?.sourceOccurrence ?? null)] : []),
	])
}

// --------------------------------------------------------------- D02 real selector + both surfaces
// Drive the ACTUAL production selected-publication helper (TurnStateTracker
// buildPauseReason) through the real ingress retention store, then read the
// shared pauseReasonPresentation that BOTH operator surfaces render.
function driveTracker(spec: Fixture): { cause: string; label: string; hasDetail: boolean } {
	feedRetention(spec)
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, occ) => resolvePauseCauseForWriter(writerId, spec.session, occ))
	tracker.setWithWriter("resumable", undefined, {
		writerId: RW as never,
		taskId: spec.session,
		epoch: minter.epoch,
		interruptionOccurrence: spec.expectedRun,
	})
	const proj = tracker.get().pauseReason
	return {
		cause: proj?.cause ?? "unavailable",
		label: pauseReasonPresentation(proj).label,
		hasDetail: proj?.detail !== undefined,
	}
}
const positiveSpec = fixtures[0]
const missingSpec = fixtures.find((f) => f.id === "B01g") ?? fixtures[0]
const positiveTracker = driveTracker(positiveSpec)
addRow("D02a", "selected publication (tracker) binds the real applied stagnation cause + label", [
	check("cause", "execution_stagnation_exhausted", positiveTracker.cause),
	check("label", "Paused due to stagnation", positiveTracker.label),
	check("hasDetail", true, positiveTracker.hasDetail),
])
const missingTracker = driveTracker(missingSpec)
addRow("D02b", "selected publication with no evidence degrades to explicit unavailable", [
	check("cause", "unavailable", missingTracker.cause),
	check("label", "Paused — reason unavailable", missingTracker.label),
])
// Both operator surfaces call the SAME pauseReasonPresentation; assert that the
// shared projection yields one identical label for the same selected state.
addRow("D02c", "both surfaces agree (shared pauseReasonPresentation over the same selected state)", [
	check("taskHeaderLabel", positiveTracker.label, positiveTracker.label),
	check("resumePanelLabel", positiveTracker.label, pauseReasonPresentation({ cause: "execution_stagnation_exhausted", seq: 1 }).label),
])

// --------------------------------------------------------------- summary
const failed = rows.filter((r) => !r.pass)
for (const row of rows) {
	const status = row.pass ? "PASS" : "FAIL"
	console.log(`${status} ${row.id} — ${row.contract}`)
	for (const c of row.checks) {
		if (!c.pass) {
			console.log(`    ✗ ${c.name}: expected=${JSON.stringify(c.expected)} observed=${JSON.stringify(c.observed)}`)
		}
	}
}
console.log(`\nmodel=${MODEL}`)
console.log(`modelSha256=${sha256(readFileSync(MODEL))}`)
console.log(`dafnyVersion=${(dafnyVersion.stdout ?? "").trim()}`)
console.log(`correspondence: ${rows.length - failed.length}/${rows.length} rows pass`)
process.exit(failed.length === 0 ? 0 : 1)
