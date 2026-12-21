// ACT-CLINEMM-OPD-01-C3-C3 — SOURCE-BOUND EXECUTABLE CORRESPONDENCE (successor).
//
// Runs pinned Dafny verifier+auditor on the CORRECTED successor model (A01),
// checks a SOURCE-BOUND manifest of model/oracle/harness/production-subject
// hashes (A02) — deliberately NOT hardwiring a historical dist hash — and drives
// the ACTUAL production kernel (resolvePauseCauseForWriter over the real
// @cline/core retention, the real TurnStateTracker selected-publication helper
// and the shared pauseReasonPresentation) on typed fixtures, comparing each to
// the INDEPENDENT model-derived successor oracle (opd01c3c3.oracle.ts).
//
// Two corrections exercised: W2a mixed validity (per-field projection) and W2b
// owner-derived expected occurrence.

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
import { pauseReasonPresentation, RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import { resolvePauseCauseForWriter } from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import {
	oracleResolve,
	oracleSelectedCause,
	oracleDeposit,
	oracleAdvance,
	oracleReleaseDeferred,
	oracleProject,
	type OracleRawCounts,
	type OracleExpected,
	type OracleSnapshot,
	type OracleWriter,
	type OracleState,
} from "./opd01c3c3.oracle.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "opd01c3c3.terminal-application-authority.dfy")
const ORACLE = join(HERE, "opd01c3c3.oracle.ts")
const HARNESS = fileURLToPath(import.meta.url)
const MANIFEST = join(HERE, "opd01c3c3.correspondence.manifest.json")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

type CheckValue = boolean | number | string | null
interface Check { readonly name: string; readonly expected: CheckValue; readonly observed: CheckValue; readonly pass: boolean }
interface Row { readonly id: string; readonly contract: string; readonly checks: readonly Check[]; readonly pass: boolean }

function sha256(value: string | Buffer): string { return createHash("sha256").update(value).digest("hex") }
function check(name: string, expected: CheckValue, observed: CheckValue): Check {
	return { name, expected, observed, pass: JSON.stringify(expected) === JSON.stringify(observed) }
}
const rows: Row[] = []
function addRow(id: string, contract: string, checks: readonly Check[]): void {
	rows.push({ id, contract, checks, pass: checks.every((e) => e.pass) })
}

// --------------------------------------------------------------- A01
const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const dafnyVerify = spawnSync(DAFNY, ["verify", MODEL], { encoding: "utf8", cwd: REPO })
const verifyMatch = /(\d+) verified, (\d+) errors/.exec(dafnyVerify.stdout + dafnyVerify.stderr)
const dafnyAudit = spawnSync(DAFNY, ["audit", MODEL], { encoding: "utf8", cwd: REPO })
const auditOut = dafnyAudit.stdout + dafnyAudit.stderr
const auditFindings = /(\d+) findings/.exec(auditOut)
addRow("A01", "successor Dafny model verifies clean (0 errors) and audits 0 findings", [
	check("verifyExit", 0, dafnyVerify.status ?? -1),
	check("errors", "0", verifyMatch ? verifyMatch[2] : "?"),
	check("auditExit", 0, dafnyAudit.status ?? -1),
	check("auditFindings", "0", auditFindings ? auditFindings[1] : "?"),
	check("dafnyVersion", "4.11.0", (dafnyVersion.stdout ?? "").trim()),
])
console.log(`A01 dafny verify: ${verifyMatch ? verifyMatch[1] : "?"} verified, ${verifyMatch ? verifyMatch[2] : "?"} errors; audit ${auditFindings ? auditFindings[1] : "?"} findings`)

// --------------------------------------------------------------- A02 source-bound manifest
interface Manifest { readonly subjects: Readonly<Record<string, string>> }
const subjectPaths: Readonly<Record<string, string>> = {
	model: MODEL,
	oracle: ORACLE,
	harness: HARNESS,
	"production:pause-reason": join(REPO, "apps/vscode/src/shared/pause-reason.ts"),
	"production:turn-abort-origin": join(REPO, "apps/vscode/src/sdk/turn-abort-origin.ts"),
	"production:turn-state-tracker": join(REPO, "apps/vscode/src/sdk/turn-state-tracker.ts"),
	"production:message-translator": join(REPO, "apps/vscode/src/sdk/message-translator.ts"),
	"production:sdk-session-event-coordinator": join(REPO, "apps/vscode/src/sdk/sdk-session-event-coordinator.ts"),
	"production:SdkController": join(REPO, "apps/vscode/src/sdk/SdkController.ts"),
	"production:agent-runtime": join(REPO, "sdk/packages/agents/src/agent-runtime.ts"),
	"production:abort-cause-retention": join(REPO, "sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts"),
	"production:turn-state-writer-provenance": join(REPO, "apps/vscode/src/shared/turn-state-writer-provenance.ts"),
}
const manifest: Manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest
const manifestChecks: Check[] = []
for (const [name, path] of Object.entries(subjectPaths)) {
	const actual = sha256(readFileSync(path))
	manifestChecks.push(check(name, manifest.subjects[name] ?? "<absent>", actual))
}
const wrongCheck = check("self-test:mismatch-detected", "deadbeef", sha256(readFileSync(MODEL)))
addRow("A02", "source-bound manifest matches recomputed hashes (source-only, no hardwired dist hash); mismatch detectable", [
	...manifestChecks,
	check("mismatchDetected", false, wrongCheck.pass),
])

// --------------------------------------------------------------- typed fixtures
const S = "1797832443523_opdc3c3"
const RW = RUNTIME_INTERRUPTION_WRITER
const R = "execution_stagnation_recovery_exhausted" as const

const VALID: OracleRawCounts = {
	finalUnproductiveRounds: 5,
	unproductiveRoundThreshold: 5,
	episodeCharged: 2,
	episodeLimit: 2,
	runCharged: 3,
	runLimit: 4,
}

interface SnapSpec {
	readonly session: string
	readonly run: string
	readonly terminal?: {
		readonly status: "aborted" | "other"
		readonly outcome: "applied" | "requested" | "not_applied"
		readonly reason: "execution_stagnation_recovery_exhausted" | "other"
		readonly evalSeq?: number
	}
	readonly requests: ReadonlyArray<{ readonly run: string; readonly evalSeq: number; readonly counts: OracleRawCounts | null }>
}
interface Fixture {
	readonly id: string
	readonly writer: OracleWriter
	readonly expectedRun: string | null
	readonly snapshots: readonly SnapSpec[]
}

function writerIdOf(w: OracleWriter): string {
	return w === "operator_cancel" ? "controller-cancel-task" : w === "runtime_interruption" ? RW : "someone-else"
}
const appliedTerminal = (evalSeq?: number) => ({
	status: "aborted" as const,
	outcome: "applied" as const,
	reason: R,
	...(evalSeq !== undefined ? { evalSeq } : {}),
})
const vreq = (run: string, evalSeq: number, counts: OracleRawCounts | null = VALID) => ({ run, evalSeq, counts })

function feedRetention(spec: Fixture): void {
	_resetSdkAbortCauseRetention()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe = (event: string, sessionId: string, runId: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3c3", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	const put = (payload: Record<string, unknown>, c: OracleRawCounts | null, key: string, protoKey: string): void => {
		payload[protoKey] = c === null ? "not-a-number" : (c as Record<string, unknown>)[key]
	}
	for (const sn of spec.snapshots) {
		observe("model_request_start", sn.session, sn.run, {})
		for (const req of sn.requests) {
			const payload: Record<string, unknown> = {
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "terminal_authority",
				stopReason: R,
				stagnationTerminalEvaluationSeq: req.evalSeq,
			}
			put(payload, req.counts, "finalUnproductiveRounds", "stagnationUnproductiveRounds")
			put(payload, req.counts, "unproductiveRoundThreshold", "stagnationUnproductiveRoundThreshold")
			put(payload, req.counts, "episodeCharged", "stagnationEpisodeInstructionsInjected")
			put(payload, req.counts, "episodeLimit", "stagnationMaxRecoveryInstructions")
			put(payload, req.counts, "runCharged", "stagnationRunInstructionsInjected")
			put(payload, req.counts, "runLimit", "stagnationMaxTotalRecoveryInstructions")
			observe("run_abort_requested", sn.session, req.run, payload)
		}
		if (sn.terminal !== undefined) {
			observe("run_terminated", sn.session, sn.run, {
				status: sn.terminal.status === "aborted" ? "aborted" : "failed",
				stopReason: sn.terminal.reason === R ? R : "some_other_reason",
				stagnationTerminalOutcome: sn.terminal.outcome,
				...(sn.terminal.evalSeq !== undefined ? { stagnationTerminalEvaluationSeq: sn.terminal.evalSeq } : {}),
			})
		}
	}
}

function toOracleSnapshot(sn: SnapSpec): OracleSnapshot {
	return {
		session: sn.session,
		run: sn.run,
		...(sn.terminal !== undefined ? { terminal: sn.terminal } : {}),
		requests: sn.requests.map((r) => ({ run: r.run, evalSeq: r.evalSeq, counts: r.counts })),
	}
}

// Canonical six-scalar projection for comparison (absent -> null).
const SIX = ["finalUnproductiveRounds", "unproductiveRoundThreshold", "episodeRecoveryCharged", "episodeRecoveryLimit", "runRecoveryCharged", "runRecoveryLimit"] as const
function prodSix(detail: Record<string, unknown> | undefined): string {
	const out: Record<string, number | null> = {}
	for (const k of SIX) out[k] = (detail?.[k] as number | undefined) ?? null
	return JSON.stringify(out)
}
function oracleSix(detail: Record<string, number | undefined> | undefined): string {
	const out: Record<string, number | null> = {}
	for (const k of SIX) out[k] = (detail?.[k] as number | undefined) ?? null
	return JSON.stringify(out)
}

const fixtures: readonly Fixture[] = [
	{ id: "B01a", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }] },
	{ id: "B01b", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [] }] },
	{ id: "B01c", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "requested", reason: R, evalSeq: 11 }, requests: [] }] },
	{ id: "B01d", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "not_applied", reason: R, evalSeq: 11 }, requests: [] }] },
	{ id: "B01e", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "other", outcome: "applied", reason: R, evalSeq: 11 }, requests: [] }] },
	{ id: "B01f", writer: "runtime_interruption", expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [] }] },
	{ id: "B01g", writer: "runtime_interruption", expectedRun: "runA", snapshots: [] },
	{ id: "B01h", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 9)] }] },
	{ id: "B01i", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11), vreq("runA", 11)] }] },
	{ id: "B01j", writer: "operator_cancel", expectedRun: "runA", snapshots: [] },
	{ id: "B01k", writer: "other", expectedRun: "runA", snapshots: [] },
	{ id: "B01l", writer: "runtime_interruption", expectedRun: null, snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }] },
	{ id: "B01m", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11, null)] }] },
	{ id: "B01n", writer: "runtime_interruption", expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }, { session: S, run: "runB", requests: [] }] },
	{ id: "B01o", writer: "runtime_interruption", expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }, { session: S, run: "runB", terminal: appliedTerminal(22), requests: [vreq("runB", 22)] }] },
	{ id: "B01p", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "applied", reason: "other", evalSeq: 11 }, requests: [] }] },
	{ id: "B01q", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("otherRun", 11)] }] },
	{ id: "B01r", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }] },
]

for (const spec of fixtures) {
	feedRetention(spec)
	const prod = resolvePauseCauseForWriter(writerIdOf(spec.writer), S, spec.expectedRun ?? undefined)
	const expected: OracleExpected | null = spec.expectedRun === null ? null : { session: S, run: spec.expectedRun }
	const oracle = oracleResolve(spec.writer, expected, spec.snapshots.map(toOracleSnapshot))
	addRow(spec.id, `production-vs-oracle ${spec.id} (fieldwise detail, fail-closed)`, [
		check("cause", oracle.cause, prod?.cause ?? "unavailable"),
		check("counts", oracleSix(oracle.detail), prodSix(prod?.detail as Record<string, unknown> | undefined)),
		check("sourceOccurrence", (oracle.detail !== undefined ? oracle.sourceRun : oracle.sourceRun) ?? null, prod?.sourceOccurrence ?? null),
	])
}

// --------------------------------------------------------------- W2a mixed validity (fieldwise)
const mixed: readonly { id: string; counts: OracleRawCounts | null }[] = [
	{ id: "MV1", counts: { finalUnproductiveRounds: 5.5, unproductiveRoundThreshold: -1, episodeCharged: Number.NaN, episodeLimit: 2, runCharged: 3, runLimit: 4 } },
	{ id: "MV2", counts: { finalUnproductiveRounds: 5, unproductiveRoundThreshold: undefined, episodeCharged: 2, episodeLimit: 2, runCharged: 3, runLimit: 4 } },
	{ id: "MV3", counts: null },
	{ id: "MV4", counts: VALID },
]
for (const m of mixed) {
	const spec: Fixture = { id: m.id, writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [{ run: "runA", evalSeq: 11, counts: m.counts }] }] }
	feedRetention(spec)
	const prod = resolvePauseCauseForWriter(RW, S, "runA")
	const oracle = oracleResolve("runtime_interruption", { session: S, run: "runA" }, spec.snapshots.map(toOracleSnapshot))
	addRow(m.id, `W2a mixed-validity ${m.id}: per-field projection matches oracle`, [
		check("cause", oracle.cause, prod?.cause ?? "unavailable"),
		check("counts", oracleSix(oracle.detail), prodSix(prod?.detail as Record<string, unknown> | undefined)),
		check("stopReasonCode", m.counts === null || true ? R : R, (prod?.detail as Record<string, unknown> | undefined)?.stopReasonCode ?? null),
	])
}

// --------------------------------------------------------------- W2b owner binding (oracle model-level)
{
	const ownerB = { taskId: S, epoch: 3, run: "runB" }
	const stA: OracleState = {
		owner: { taskId: S, epoch: 3, run: "runA" },
		phase: "streaming",
		stamp: 1,
		publication: { stamp: 1, phase: "streaming", owner: { taskId: S, epoch: 3, run: "runA" }, cause: "unavailable" },
	}
	const snapsForeign = [{ session: S, run: "runA", terminal: { status: "aborted" as const, outcome: "applied" as const, reason: R, evalSeq: 11 }, requests: [{ run: "runA", evalSeq: 11, counts: VALID }] }]
	// current owner B (runB) with foreign runA evidence retained: expected is B's own run -> unavailable
	const depForeign = oracleDeposit({ ...stA, owner: ownerB }, ownerB, "runtime_interruption", snapsForeign, "resumable")
	// B own evidence -> known
	const snapsOwn = [{ session: S, run: "runB", terminal: { status: "aborted" as const, outcome: "applied" as const, reason: R, evalSeq: 22 }, requests: [{ run: "runB", evalSeq: 22, counts: VALID }] }]
	const depOwn = oracleDeposit({ ...stA, owner: ownerB }, ownerB, "runtime_interruption", snapsOwn, "resumable")
	// deferred release uses the marker run
	const stDef: OracleState = { ...stA, owner: ownerB, deferred: "runB" }
	const relMarker = oracleReleaseDeferred(stDef, ownerB, "runB", "runtime_interruption", snapsOwn)
	addRow("W2b", "W2b owner-bound expected: current B cannot donate foreign A; B own evidence known; marker release uses marker run", [
		check("foreignCause", "unavailable", depForeign.publication.cause),
		check("ownCause", "execution_stagnation_exhausted", depOwn.publication.cause),
		check("markerCause", "execution_stagnation_exhausted", relMarker.publication.cause),
	])
}

// --------------------------------------------------------------- QF4a sequential idempotence (real resolver)
{
	const appliedA: Fixture = { id: "QF4a", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }] }
	feedRetention(appliedA)
	const prod1 = resolvePauseCauseForWriter(RW, S, "runA")
	const prod2 = resolvePauseCauseForWriter(RW, S, "runA")
	const oracleTwice = oracleResolve("runtime_interruption", { session: S, run: "runA" }, appliedA.snapshots.map(toOracleSnapshot))
	addRow("QF4a", "repeated resolution of the SAME accepted application is idempotent (no consumed cache)", [
		check("firstCause", "execution_stagnation_exhausted", prod1?.cause ?? "unavailable"),
		check("secondCause", oracleTwice.cause, prod2?.cause ?? "unavailable"),
		check("secondCounts", oracleSix(oracleTwice.detail), prodSix(prod2?.detail as Record<string, unknown> | undefined)),
		check("secondSourceOccurrence", "runA", prod2?.sourceOccurrence ?? null),
	])
}

// --------------------------------------------------------------- D02 real tracker selected publication
function driveTracker(expectedRun: string | undefined): { cause: string; label: string; hasDetail: boolean } {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, occ) => resolvePauseCauseForWriter(writerId, S, occ))
	tracker.setWithWriter("resumable", undefined, { writerId: RW as never, taskId: S, epoch: minter.epoch, interruptionOccurrence: expectedRun as never })
	const proj = tracker.get().pauseReason
	return { cause: proj?.cause ?? "unavailable", label: pauseReasonPresentation(proj).label, hasDetail: proj?.detail !== undefined }
}
{
	feedRetention(fixtures[0])
	const pos = driveTracker("runA")
	addRow("D02a", "selected publication (real tracker) binds the applied stagnation cause + label + detail", [
		check("cause", "execution_stagnation_exhausted", pos.cause),
		check("label", "Paused due to stagnation", pos.label),
		check("hasDetail", true, pos.hasDetail),
	])
	feedRetention(fixtures.find((f) => f.id === "B01g") ?? fixtures[0])
	const miss = driveTracker("runA")
	addRow("D02b", "selected publication with no evidence degrades to explicit unavailable", [
		check("cause", "unavailable", miss.cause),
		check("label", "Paused — reason unavailable", miss.label),
	])
}

// --------------------------------------------------------------- QF7 selection coherence (model-level)
{
	const matching = oracleSelectedCause("resumable", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 3, taskId: S, epoch: 1 })
	const mismatchSeq = oracleSelectedCause("resumable", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 4, taskId: S, epoch: 1 })
	const nonResumable = oracleSelectedCause("streaming", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 3, taskId: S, epoch: 1 })
	addRow("QF7", "model selection coherence: matching identity projects, mismatch/non-resumable degrade", [
		check("matching", "execution_stagnation_exhausted", matching),
		check("mismatch", "unavailable", mismatchSeq),
		check("nonResumable", "unavailable", nonResumable),
	])
}

// --------------------------------------------------------------- summary
const failed = rows.filter((r) => !r.pass)
for (const row of rows) {
	console.log(`${row.pass ? "PASS" : "FAIL"} ${row.id} — ${row.contract}`)
	for (const c of row.checks) if (!c.pass) console.log(`    x ${c.name}: expected=${JSON.stringify(c.expected)} observed=${JSON.stringify(c.observed)}`)
}
console.log(`\nmodel=${MODEL}`)
console.log(`modelSha256=${sha256(readFileSync(MODEL))}`)
console.log(`oracleSha256=${sha256(readFileSync(ORACLE))}`)
console.log(`dafnyVersion=${(dafnyVersion.stdout ?? "").trim()}`)
console.log(`correspondence: ${rows.length - failed.length}/${rows.length} rows pass`)
process.exit(failed.length === 0 ? 0 : 1)
