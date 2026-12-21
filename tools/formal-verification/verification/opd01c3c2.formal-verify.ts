// ACT-CLINEMM-OPD-01-C3-C2 — SOURCE-BOUND EXECUTABLE CORRESPONDENCE (successor).
//
// Runs the pinned Dafny verifier + auditor against the CORRECTED successor
// model, checks a FROZEN manifest of model/oracle/harness/production-subject
// and artifact hashes (A02), and drives the ACTUAL production kernel
// (resolvePauseCauseForWriter over the real @cline/core retention store, the
// TurnStateTracker selected-publication helper and the shared
// pauseReasonPresentation) on typed fixtures, comparing each to the INDEPENDENT
// model-derived successor oracle (opd01c3c2.oracle.ts). The oracle has NO
// consumed set (production has none).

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
	type OracleCounts,
	type OracleExpected,
	type OracleSnapshot,
	type OracleWriter,
} from "./opd01c3c2.oracle.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "opd01c3c2.terminal-application-authority.dfy")
const ORACLE = join(HERE, "opd01c3c2.oracle.ts")
const HARNESS = fileURLToPath(import.meta.url)
const MANIFEST = join(HERE, "opd01c3c2.correspondence.manifest.json")
const DAFNY =
	process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

type CheckValue = boolean | number | string | null
interface Check { readonly name: string; readonly expected: CheckValue; readonly observed: CheckValue; readonly pass: boolean }
interface Row { readonly id: string; readonly contract: string; readonly checks: readonly Check[]; readonly pass: boolean }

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

// --------------------------------------------------------------- A01 Dafny verify + audit
const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const dafnyVerify = spawnSync(DAFNY, ["verify", MODEL], { encoding: "utf8", cwd: REPO })
const verifyMatch = /(\d+) verified, (\d+) errors/.exec(dafnyVerify.stdout + dafnyVerify.stderr)
const verifiedCount = verifyMatch ? verifyMatch[1] : "?"
const errorCount = verifyMatch ? verifyMatch[2] : "?"
const dafnyAudit = spawnSync(DAFNY, ["audit", MODEL], { encoding: "utf8", cwd: REPO })
const auditOut = dafnyAudit.stdout + dafnyAudit.stderr
const auditFindings = /(\d+) findings/.exec(auditOut)
addRow("A01", "successor Dafny model verifies clean (0 errors) and audits 0 findings", [
	check("verifyExit", 0, dafnyVerify.status ?? -1),
	check("errors", "0", errorCount),
	check("auditExit", 0, dafnyAudit.status ?? -1),
	check("auditFindings", "0", auditFindings ? auditFindings[1] : "?"),
	check("dafnyVersion", "4.11.0", (dafnyVersion.stdout ?? "").trim()),
])
console.log(`A01 dafny verify: ${verifiedCount} verified, ${errorCount} errors; audit ${auditFindings ? auditFindings[1] : "?"} findings`)

// --------------------------------------------------------------- A02 frozen manifest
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
	"artifact:core-dist": join(REPO, "apps/vscode/node_modules/@cline/core/dist/index.js"),
	"artifact:shared-dist": join(REPO, "apps/vscode/node_modules/@cline/shared/dist/index.js"),
}
const manifest: Manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest
const manifestChecks: Check[] = []
for (const [name, path] of Object.entries(subjectPaths)) {
	const actual = sha256(readFileSync(path))
	manifestChecks.push(check(name, manifest.subjects[name] ?? "<absent>", actual))
}
// Mismatch-detection self-test: a wrong expected hash MUST compare unequal.
const wrongCheck = check("self-test:mismatch-detected", "deadbeef", sha256(readFileSync(MODEL)))
addRow("A02", "frozen manifest matches recomputed hashes (incl. tracker/retention/producer/artifacts); mismatch detectable", [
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
	readonly requests: ReadonlyArray<{ readonly run: string; readonly evalSeq: number; readonly counts: OracleCounts | null }>
}
interface Fixture {
	readonly id: string
	readonly writer: OracleWriter
	readonly session: string
	/** null = MISSING expected identity (model NoExpected). */
	readonly expectedRun: string | null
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
const S = "1797832443523_opdc3c2"
const RW = RUNTIME_INTERRUPTION_WRITER
const R = "execution_stagnation_recovery_exhausted" as const
function writerIdOf(w: OracleWriter): string {
	return w === "operator_cancel" ? "controller-cancel-task" : w === "runtime_interruption" ? RW : "someone-else"
}
const appliedTerminal = (evalSeq?: number) => ({
	status: "aborted" as const,
	outcome: "applied" as const,
	reason: R,
	...(evalSeq !== undefined ? { evalSeq } : {}),
})
const oreq = (run: string, evalSeq: number, counts: OracleCounts | null = COUNTS) => ({ run, evalSeq, counts })

function toOracleSnapshot(sn: SnapSpec): OracleSnapshot {
	return {
		session: sn.session,
		run: sn.run,
		...(sn.terminal !== undefined ? { terminal: sn.terminal } : {}),
		requests: sn.requests.map((r) => ({ run: r.run, evalSeq: r.evalSeq, counts: r.counts })),
	}
}

/**
 * Drive the REAL @cline/core retention store. Each record is stamped with its
 * OWN identity: a request record uses `req.run` (NOT the enclosing snapshot
 * run). A malformed count is written as a non-numeric value so the real ingress
 * validation is exercised.
 */
function feedRetention(spec: Fixture): void {
	_resetSdkAbortCauseRetention()
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const observe = (event: string, sessionId: string, runId: string, payload: Record<string, unknown>): void => {
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3c2", runId }, payload)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	const readCount = (c: OracleCounts | null, key: string): unknown => {
		if (c === null) return "not-a-number"
		return (c as unknown as Record<string, unknown>)[key]
	}
	for (const sn of spec.snapshots) {
		observe("model_request_start", sn.session, sn.run, {})
		for (const req of sn.requests) {
			observe("run_abort_requested", sn.session, req.run, {
				abortOrigin: "runtime_controlled_stop",
				initiator: "agent_runtime",
				stopAuthority: "terminal_authority",
				stopReason: R,
				stagnationTerminalEvaluationSeq: req.evalSeq,
				stagnationUnproductiveRounds: readCount(req.counts, "finalUnproductiveRounds"),
				stagnationUnproductiveRoundThreshold: readCount(req.counts, "unproductiveRoundThreshold"),
				stagnationEpisodeInstructionsInjected: readCount(req.counts, "episodeCharged"),
				stagnationMaxRecoveryInstructions: readCount(req.counts, "episodeLimit"),
				stagnationRunInstructionsInjected: readCount(req.counts, "runCharged"),
				stagnationMaxTotalRecoveryInstructions: readCount(req.counts, "runLimit"),
			})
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

// Full six-field detail comparison (all charged/limit pairs, not three scalars).
interface FullCounts {
	readonly finalUnproductiveRounds: number | null
	readonly unproductiveRoundThreshold: number | null
	readonly episodeRecoveryCharged: number | null
	readonly episodeRecoveryLimit: number | null
	readonly runRecoveryCharged: number | null
	readonly runRecoveryLimit: number | null
}
function prodFullCounts(detail: Record<string, number | undefined> | undefined): FullCounts | null {
	if (detail === undefined) return null
	const f: FullCounts = {
		finalUnproductiveRounds: detail.finalUnproductiveRounds ?? null,
		unproductiveRoundThreshold: detail.unproductiveRoundThreshold ?? null,
		episodeRecoveryCharged: detail.episodeRecoveryCharged ?? null,
		episodeRecoveryLimit: detail.episodeRecoveryLimit ?? null,
		runRecoveryCharged: detail.runRecoveryCharged ?? null,
		runRecoveryLimit: detail.runRecoveryLimit ?? null,
	}
	if (Object.values(f).every((v) => v === null)) return null
	return f
}
function oracleFullCounts(c: OracleCounts | undefined): FullCounts | null {
	if (c === undefined) return null
	return {
		finalUnproductiveRounds: c.finalUnproductiveRounds,
		unproductiveRoundThreshold: c.unproductiveRoundThreshold,
		episodeRecoveryCharged: c.episodeCharged,
		episodeRecoveryLimit: c.episodeLimit,
		runRecoveryCharged: c.runCharged,
		runRecoveryLimit: c.runLimit,
	}
}

const fixtures: readonly Fixture[] = [
	{ id: "B01a", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11)] }] },
	{ id: "B01b", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [] }] },
	{ id: "B01c", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "requested", reason: R, evalSeq: 11 }, requests: [] }] },
	{ id: "B01d", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "not_applied", reason: R, evalSeq: 11 }, requests: [] }] },
	{ id: "B01e", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "other", outcome: "applied", reason: R, evalSeq: 11 }, requests: [] }] },
	{ id: "B01f", writer: "runtime_interruption", session: S, expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [] }] },
	{ id: "B01g", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [] },
	{ id: "B01h", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 9)] }] },
	{ id: "B01i", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11), oreq("runA", 11)] }] },
	{ id: "B01j", writer: "operator_cancel", session: S, expectedRun: "runA", snapshots: [] },
	{ id: "B01k", writer: "other", session: S, expectedRun: "runA", snapshots: [] },
	{ id: "B01l", writer: "runtime_interruption", session: S, expectedRun: null, snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11)] }] },
	{ id: "B01m", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11, null)] }] },
	{ id: "B01n", writer: "runtime_interruption", session: S, expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11)] }, { session: S, run: "runB", requests: [] }] },
	{ id: "B01o", writer: "runtime_interruption", session: S, expectedRun: "runB", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11)] }, { session: S, run: "runB", terminal: appliedTerminal(22), requests: [oreq("runB", 22)] }] },
	{ id: "B01p", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: { status: "aborted", outcome: "applied", reason: "other", evalSeq: 11 }, requests: [] }] },
	{ id: "B01q", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("otherRun", 11)] }] },
	{ id: "B01r", writer: "runtime_interruption", session: S, expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11)] }] },
]

for (const spec of fixtures) {
	feedRetention(spec)
	const prod = resolvePauseCauseForWriter(writerIdOf(spec.writer), spec.session, spec.expectedRun ?? undefined)
	const expected: OracleExpected | null = spec.expectedRun === null ? null : { session: spec.session, run: spec.expectedRun }
	const oracle = oracleResolve(spec.writer, expected, spec.snapshots.map(toOracleSnapshot))
	addRow(spec.id, `production-vs-oracle ${spec.id} (six-count detail, fail-closed)`, [
		check("cause", oracle.cause, prod?.cause ?? "unavailable"),
		check(
			"counts",
			JSON.stringify(oracleFullCounts(oracle.detail)),
			JSON.stringify(prodFullCounts(prod?.detail as Record<string, number | undefined> | undefined)),
		),
		check("sourceOccurrence", oracle.sourceRun ?? null, prod?.sourceOccurrence ?? null),
	])
}

// --------------------------------------------------------------- QF4a sequential idempotence (real resolver)
// A coherent APPLIED occurrence A resolved TWICE with unchanged retained
// evidence must yield the SAME cause/detail (no consumed-cache behavior — the
// exact P0 discriminator corrected by C3-C2).
{
	const appliedA: Fixture = {
		id: "QF4a",
		writer: "runtime_interruption",
		session: S,
		expectedRun: "runA",
		snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [oreq("runA", 11)] }],
	}
	feedRetention(appliedA)
	const prod1 = resolvePauseCauseForWriter(RW, S, "runA")
	const prod2 = resolvePauseCauseForWriter(RW, S, "runA")
	const oracleTwice = oracleResolve("runtime_interruption", { session: S, run: "runA" }, appliedA.snapshots.map(toOracleSnapshot))
	addRow("QF4a", "repeated resolution of the SAME accepted application is idempotent (no consumed cache)", [
		check("firstCause", "execution_stagnation_exhausted", prod1?.cause ?? "unavailable"),
		check("secondCause", oracleTwice.cause, prod2?.cause ?? "unavailable"),
		check(
			"secondCounts",
			JSON.stringify(oracleFullCounts(oracleTwice.detail)),
			JSON.stringify(prodFullCounts(prod2?.detail as Record<string, number | undefined> | undefined)),
		),
		check("secondSourceOccurrence", "runA", prod2?.sourceOccurrence ?? null),
	])
}

// --------------------------------------------------------------- D02 real tracker selected publication + both surfaces
function driveTracker(spec: Fixture): { cause: string; label: string; hasDetail: boolean; seq: number } {
	feedRetention(spec)
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter, (writerId, occ) => resolvePauseCauseForWriter(writerId, spec.session, occ))
	tracker.setWithWriter("resumable", undefined, {
		writerId: RW as never,
		taskId: spec.session,
		epoch: minter.epoch,
		interruptionOccurrence: (spec.expectedRun ?? undefined) as never,
	})
	const proj = tracker.get().pauseReason
	return {
		cause: proj?.cause ?? "unavailable",
		label: pauseReasonPresentation(proj).label,
		hasDetail: proj?.detail !== undefined,
		seq: proj?.seq ?? -1,
	}
}
const positiveSpec = fixtures[0]
const missingSpec = fixtures.find((f) => f.id === "B01g") ?? fixtures[0]
const positiveTracker = driveTracker(positiveSpec)
addRow("D02a", "selected publication (real tracker) binds the applied stagnation cause + label + detail", [
	check("cause", "execution_stagnation_exhausted", positiveTracker.cause),
	check("label", "Paused due to stagnation", positiveTracker.label),
	check("hasDetail", true, positiveTracker.hasDetail),
])
const missingTracker = driveTracker(missingSpec)
addRow("D02b", "selected publication with no evidence degrades to explicit unavailable", [
	check("cause", "unavailable", missingTracker.cause),
	check("label", "Paused — reason unavailable", missingTracker.label),
])

// --------------------------------------------------------------- QF7 selection coherence (model-level correspondence)
// The model's SelectedCause asserts the tracker's SAME-MUTATION stamping
// invariant (reason seq/taskId/epoch equal the committed state) and mismatch
// fallback. The production presentation is TOTAL over the projection it is
// given, so this row checks the MODEL-derived coherence function on matching
// and mismatched identities (a shared-formatter assertion is NOT a UI witness;
// the real React render is a separate composed witness).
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
	for (const c of row.checks) {
		if (!c.pass) {
			console.log(`    x ${c.name}: expected=${JSON.stringify(c.expected)} observed=${JSON.stringify(c.observed)}`)
		}
	}
}
console.log(`\nmodel=${MODEL}`)
console.log(`modelSha256=${sha256(readFileSync(MODEL))}`)
console.log(`oracleSha256=${sha256(readFileSync(ORACLE))}`)
console.log(`dafnyVersion=${(dafnyVersion.stdout ?? "").trim()}`)
console.log(`correspondence: ${rows.length - failed.length}/${rows.length} rows pass`)
process.exit(failed.length === 0 ? 0 : 1)
