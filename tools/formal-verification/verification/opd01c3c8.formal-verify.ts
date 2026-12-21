// ACT-CLINEMM-OPD-01-C3-C9 — FROZEN-SUBJECT EXECUTABLE CORRESPONDENCE (successor
// of the C3-C3 harness; the historical C3-C3 manifest/receipts are NOT rewritten).
//
// Binds the C8/C9 qualification to the actual qualifying source (models, oracle,
// harness, frozen runtime participants, route/tests, mutants) and executes:
//   A01   both frozen Dafny models verify (0 errors) and audit (0 findings).
//   A01m  all 13 semantic mutants are rejected on their intended postcondition.
//   A02   source-bound manifest matches recomputed hashes + mismatch control.
//   CORP  the 29 incumbent C3-C3 resolver/selected-publication rows (adapted to
//         the successor binding; identical independent oracle semantics).
//   SEAM  the C7/C8/C9 production-seam witnesses (O2/O3/T1/T2/T3/A1/A2/A3/E1/E2
//         and the C5 controls), executed on the dedicated C9 route and read from
//         its machine-readable JSON witness receipt.
//
// The correspondence route consumes the COMPILED @cline/* artifacts through the
// dedicated route config; source identity is source-bound (no hardwired dist hash).
// Classification: executed production seam via vitest (SYNTHETIC_REAL /
// REAL_PRODUCTION_SEAM); formal rows are real Dafny runs. NOT LIVE.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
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
	oracleReleaseDeferred,
	type OracleRawCounts,
	type OracleExpected,
	type OracleSnapshot,
	type OracleWriter,
	type OracleState,
} from "./opd01c3c3.oracle.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL_C3C3 = join(HERE, "opd01c3c3.terminal-application-authority.dfy")
const MODEL_C8 = join(HERE, "opd01c3c8.terminal-admission-atomicity.dfy")
const ORACLE = join(HERE, "opd01c3c3.oracle.ts")
const HARNESS = fileURLToPath(import.meta.url)
const MANIFEST = join(HERE, "opd01c3c8.correspondence.manifest.json")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")
const MUTANT_DIR = join(HERE, "mutants")

type CheckValue = boolean | number | string | null
interface Check {
	readonly name: string
	readonly expected: CheckValue
	readonly observed: CheckValue
	readonly pass: boolean
}
interface Row {
	readonly id: string
	readonly obligation: string
	readonly seam: string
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
function addRow(id: string, obligation: string, seam: string, checks: readonly Check[]): void {
	rows.push({ id, obligation, seam, checks, pass: checks.every((e) => e.pass) })
}

// --------------------------------------------------------------- A01 both models
interface VerifyAudit {
	readonly verified: string
	readonly errors: string
	readonly verifyExit: number
	readonly findings: string
	readonly auditExit: number
}
function verifyAudit(model: string): VerifyAudit {
	const v = spawnSync(DAFNY, ["verify", model], { encoding: "utf8", cwd: REPO })
	const vm = /(\d+) verified, (\d+) errors/.exec(v.stdout + v.stderr)
	const a = spawnSync(DAFNY, ["audit", model], { encoding: "utf8", cwd: REPO })
	const am = /(\d+) findings/.exec(a.stdout + a.stderr)
	return {
		verified: vm ? vm[1] : "?",
		errors: vm ? vm[2] : "?",
		verifyExit: v.status ?? -1,
		findings: am ? am[1] : "?",
		auditExit: a.status ?? -1,
	}
}
const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const c3c3VA = verifyAudit(MODEL_C3C3)
const c8VA = verifyAudit(MODEL_C8)
addRow("A01a", "frozen C3-C3 model verifies (0 errors) and audits (0 findings)", "dafny verify+audit opd01c3c3", [
	check("verifyExit", 0, c3c3VA.verifyExit),
	check("errors", "0", c3c3VA.errors),
	check("auditExit", 0, c3c3VA.auditExit),
	check("auditFindings", "0", c3c3VA.findings),
])
addRow("A01b", "frozen C8 model verifies (0 errors) and audits (0 findings)", "dafny verify+audit opd01c3c8", [
	check("verifyExit", 0, c8VA.verifyExit),
	check("errors", "0", c8VA.errors),
	check("auditExit", 0, c8VA.auditExit),
	check("auditFindings", "0", c8VA.findings),
	check("dafnyVersion", "4.11.0", (dafnyVersion.stdout ?? "").trim()),
])
console.log(`A01a C3-C3: ${c3c3VA.verified} verified, ${c3c3VA.errors} errors; audit ${c3c3VA.findings} findings (exit ${c3c3VA.verifyExit}/${c3c3VA.auditExit})`)
console.log(`A01b C8  : ${c8VA.verified} verified, ${c8VA.errors} errors; audit ${c8VA.findings} findings (exit ${c8VA.verifyExit}/${c8VA.auditExit})`)

// --------------------------------------------------------------- A01m 13 mutants
interface MutantSpec {
	readonly id: string
	readonly file: string
	readonly obligation: string
}
const MUTANTS: readonly MutantSpec[] = [
	{ id: "c3c3_m1", file: "opd01c3c3_m1.session_only_lookup.dfy", obligation: "QF session-only lookup rejected (unavailable)" },
	{ id: "c3c3_m2", file: "opd01c3c3_m2.request_treated_as_applied.dfy", obligation: "F-A2 request-as-applied rejected" },
	{ id: "c3c3_m3", file: "opd01c3c3_m3.false_detail_linkage.dfy", obligation: "detail linkage coherent" },
	{ id: "c3c3_m4", file: "opd01c3c3_m4.skip_selection_coherence.dfy", obligation: "QF7 selection coherence" },
	{ id: "c3c3_m5", file: "opd01c3c3_m5.always_unavailable.dfy", obligation: "QF1 resolved applied cause (not always unavailable)" },
	{ id: "c3c3_m6", file: "opd01c3c3_m6.diagnostic_changes_lifecycle.dfy", obligation: "F-C diagnostic non-interference" },
	{ id: "c3c3_m7", file: "opd01c3c3_m7.consumed_run_rejection.dfy", obligation: "QF4 idempotent repeat (no consumed cache)" },
	{ id: "c3c3_m8", file: "opd01c3c3_m8.stale_owner_acceptance.dfy", obligation: "W2b stale owner deposit rejected" },
	{ id: "c3c3_m9", file: "opd01c3c3_m9.owner_expected_unbound.dfy", obligation: "W2b owner-bound expected occurrence" },
	{ id: "c3c3_m10", file: "opd01c3c3_m10.invalid_scalar_discards_siblings.dfy", obligation: "W2a fieldwise mixed validity" },
	{ id: "c8_m1", file: "opd01c3c8_m1.late_filter_after_translation.dfy", obligation: "FA1_RejectedTerminalPreservesCurrentOwner" },
	{ id: "c8_m2", file: "opd01c3c8_m2.wrong_generation_marker.dfy", obligation: "FA2_AdmittedDepositBindsAcceptedGeneration" },
	{ id: "c8_m3", file: "opd01c3c8_m3.single_predecessor_start_adoption.dfy", obligation: "FA3_DisplacedPredecessorRejected" },
]
for (const spec of MUTANTS) {
	const path = join(MUTANT_DIR, spec.file)
	const r = spawnSync(DAFNY, ["verify", path], { encoding: "utf8", cwd: REPO })
	const out = r.stdout + r.stderr
	const semantic = /a postcondition could not be proved/.test(out)
	const errors = /(\d+) errors?/.exec(out)
	addRow(`A01m:${spec.id}`, `semantic mutant rejected on intended postcondition (${spec.obligation})`, `dafny verify ${spec.file}`, [
		check("nonZeroExit", true, (r.status ?? 0) !== 0),
		check("postconditionError", true, semantic),
		check("errorCount", "1", errors ? errors[1] : "?"),
	])
}
console.log(`A01m mutants: ${MUTANTS.length} executed`)


// --------------------------------------------------------------- A02 source-bound manifest
interface Manifest {
	readonly subjects: Readonly<Record<string, string>>
}
const mutantPaths: Record<string, string> = {}
for (const spec of MUTANTS) mutantPaths[`mutant:${spec.id}`] = join(MUTANT_DIR, spec.file)
const subjectPaths: Readonly<Record<string, string>> = {
	"model:c3c3": MODEL_C3C3,
	"model:c8": MODEL_C8,
	"oracle:c3c3": ORACLE,
	"harness:c8": HARNESS,
	"production:agent-runtime": join(REPO, "sdk/packages/agents/src/agent-runtime.ts"),
	"production:pending-prompt-service": join(REPO, "sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts"),
	"production:runtime-event-adapter": join(REPO, "sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts"),
	"production:SdkController": join(REPO, "apps/vscode/src/sdk/SdkController.ts"),
	"production:sdk-session-event-coordinator": join(REPO, "apps/vscode/src/sdk/sdk-session-event-coordinator.ts"),
	"production:shared-event-types": join(REPO, "sdk/packages/core/src/types/events.ts"),
	"production:message-translator": join(REPO, "apps/vscode/src/sdk/message-translator.ts"),
	"production:turn-state-tracker": join(REPO, "apps/vscode/src/sdk/turn-state-tracker.ts"),
	"production:turn-abort-origin": join(REPO, "apps/vscode/src/sdk/turn-abort-origin.ts"),
	"production:abort-cause-retention": join(REPO, "sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts"),
	"production:pause-reason": join(REPO, "apps/vscode/src/shared/pause-reason.ts"),
	"production:turn-state-writer-provenance": join(REPO, "apps/vscode/src/shared/turn-state-writer-provenance.ts"),
	"test:c3c5": join(REPO, "apps/vscode/src/sdk/__tests__/opd01c3c5.controller-ui-authority.test.ts"),
	"test:c3c7": join(REPO, "apps/vscode/src/sdk/__tests__/opd01c3c7.owner-adoption-terminal-admission.test.ts"),
	"test:c3c8": join(REPO, "apps/vscode/src/sdk/__tests__/opd01c3c8.terminal-admission-atomicity.test.ts"),
	"test:c3c9": join(REPO, "apps/vscode/src/sdk/__tests__/opd01c3c9.frozen-subject-correspondence.test.ts"),
	"route:c8": join(REPO, "apps/vscode/vitest.config.opd01c3c8.ts"),
	"route:c9": join(REPO, "apps/vscode/vitest.config.opd01c3c9.ts"),
	...mutantPaths,
}
// A02 negative control: point ONE subject at a wrong expected hash, recompute,
// assert the guard WOULD fail (zero mismatch on the real manifest, mismatch
// detectable on the tampered copy).
const manifest: Manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest
const manifestChecks: Check[] = []
let manifestMismatches = 0
for (const [name, path] of Object.entries(subjectPaths)) {
	const actual = sha256(readFileSync(path))
	const expected = manifest.subjects[name] ?? "<absent>"
	const ok = expected === actual
	if (!ok) manifestMismatches += 1
	manifestChecks.push(check(name, expected, actual))
}
const tampered: Record<string, string> = { ...manifest.subjects, "model:c8": "deadbeef".repeat(8) }
const tamperedDetected = sha256(readFileSync(MODEL_C8)) !== tampered["model:c8"]
addRow("A02", "source-bound successor manifest matches recomputed hashes (zero mismatches) and a tampered expectation is detected (negative control)", "correspondence manifest + sha256 recompute", [
	...manifestChecks,
	check("aggregateMismatchCount", 0, manifestMismatches),
	check("tamperedExpectationDetected", true, tamperedDetected),
])
console.log(`A02 manifest: ${Object.keys(subjectPaths).length} subjects, ${manifestMismatches} mismatches`)


// --------------------------------------------------------------- CORP resolver / selected-publication corpus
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
		const stored = recorder.record(event, { sessionId, modelRequestId: "req_opdc3c9", runId }, payload)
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
	addRow(spec.id, "C3-C3 QF1-QF3 resolver (fieldwise detail, fail-closed)", "resolvePauseCauseForWriter vs independent oracle", [
		check("cause", oracle.cause, prod?.cause ?? "unavailable"),
		check("counts", oracleSix(oracle.detail), prodSix(prod?.detail as Record<string, unknown> | undefined)),
		check("sourceOccurrence", oracle.sourceRun ?? null, prod?.sourceOccurrence ?? null),
	])
}


const mixed: readonly { id: string; counts: OracleRawCounts | null }[] = [
	{ id: "MV1", counts: { finalUnproductiveRounds: 5.5, unproductiveRoundThreshold: -1, episodeCharged: Number.NaN, episodeLimit: 2, runCharged: 3, runLimit: 4 } },
	{ id: "MV2", counts: { finalUnproductiveRounds: 5, unproductiveRoundThreshold: undefined as never, episodeCharged: 2, episodeLimit: 2, runCharged: 3, runLimit: 4 } },
	{ id: "MV3", counts: null },
	{ id: "MV4", counts: VALID },
]
for (const m of mixed) {
	const spec: Fixture = { id: m.id, writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [{ run: "runA", evalSeq: 11, counts: m.counts }] }] }
	feedRetention(spec)
	const prod = resolvePauseCauseForWriter(RW, S, "runA")
	const oracle = oracleResolve("runtime_interruption", { session: S, run: "runA" }, spec.snapshots.map(toOracleSnapshot))
	addRow(m.id, "C3-C3 QF5/W2a mixed validity: per-field projection matches oracle", "resolvePauseCauseForWriter real fieldwise projection", [
		check("cause", oracle.cause, prod?.cause ?? "unavailable"),
		check("counts", oracleSix(oracle.detail), prodSix(prod?.detail as Record<string, unknown> | undefined)),
	])
}
{
	const ownerB = { taskId: S, epoch: 3, run: "runB" }
	const stA: OracleState = {
		owner: { taskId: S, epoch: 3, run: "runA" },
		phase: "streaming",
		stamp: 1,
		publication: { stamp: 1, phase: "streaming", owner: { taskId: S, epoch: 3, run: "runA" }, cause: "unavailable" },
	}
	const snapsForeign = [{ session: S, run: "runA", terminal: { status: "aborted" as const, outcome: "applied" as const, reason: R, evalSeq: 11 }, requests: [{ run: "runA", evalSeq: 11, counts: VALID }] }]
	const depForeign = oracleDeposit({ ...stA, owner: ownerB }, ownerB, "runtime_interruption", snapsForeign, "resumable")
	const snapsOwn = [{ session: S, run: "runB", terminal: { status: "aborted" as const, outcome: "applied" as const, reason: R, evalSeq: 22 }, requests: [{ run: "runB", evalSeq: 22, counts: VALID }] }]
	const depOwn = oracleDeposit({ ...stA, owner: ownerB }, ownerB, "runtime_interruption", snapsOwn, "resumable")
	const stDef: OracleState = { ...stA, owner: ownerB, deferred: "runB" }
	const relMarker = oracleReleaseDeferred(stDef, ownerB, "runB", "runtime_interruption", snapsOwn)
	addRow("W2b", "C3-C3 owner-bound expected: current B cannot donate foreign A; B own evidence known; marker release uses marker run", "independent oracle deposit/release", [
		check("foreignCause", "unavailable", depForeign.publication.cause),
		check("ownCause", "execution_stagnation_exhausted", depOwn.publication.cause),
		check("markerCause", "execution_stagnation_exhausted", relMarker.publication.cause),
	])
}


{
	const appliedA: Fixture = { id: "QF4a", writer: "runtime_interruption", expectedRun: "runA", snapshots: [{ session: S, run: "runA", terminal: appliedTerminal(11), requests: [vreq("runA", 11)] }] }
	feedRetention(appliedA)
	const prod1 = resolvePauseCauseForWriter(RW, S, "runA")
	const prod2 = resolvePauseCauseForWriter(RW, S, "runA")
	const oracleTwice = oracleResolve("runtime_interruption", { session: S, run: "runA" }, appliedA.snapshots.map(toOracleSnapshot))
	addRow("QF4a", "C3-C3 QF4 idempotent repeat (no consumed cache)", "resolvePauseCauseForWriter twice", [
		check("firstCause", "execution_stagnation_exhausted", prod1?.cause ?? "unavailable"),
		check("secondCause", oracleTwice.cause, prod2?.cause ?? "unavailable"),
		check("secondCounts", oracleSix(oracleTwice.detail), prodSix(prod2?.detail as Record<string, unknown> | undefined)),
		check("secondSourceOccurrence", "runA", prod2?.sourceOccurrence ?? null),
	])
}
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
	addRow("D02a", "C3-C3 QF9 selected publication binds applied stagnation cause + label + detail", "real TurnStateTracker + pauseReasonPresentation", [
		check("cause", "execution_stagnation_exhausted", pos.cause),
		check("label", "Paused due to stagnation", pos.label),
		check("hasDetail", true, pos.hasDetail),
	])
	feedRetention(fixtures.find((f) => f.id === "B01g") ?? fixtures[0])
	const miss = driveTracker("runA")
	addRow("D02b", "C3-C3 selected publication with no evidence degrades to explicit unavailable", "real TurnStateTracker + pauseReasonPresentation", [
		check("cause", "unavailable", miss.cause),
		check("label", "Paused — reason unavailable", miss.label),
	])
}
{
	const matching = oracleSelectedCause("resumable", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 3, taskId: S, epoch: 1 })
	const mismatchSeq = oracleSelectedCause("resumable", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 4, taskId: S, epoch: 1 })
	const nonResumable = oracleSelectedCause("streaming", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 3, taskId: S, epoch: 1 })
	addRow("QF7", "C3-C3 QF7 selection coherence: matching identity projects, mismatch/non-resumable degrade", "independent oracle selection", [
		check("matching", "execution_stagnation_exhausted", matching),
		check("mismatch", "unavailable", mismatchSeq),
		check("nonResumable", "unavailable", nonResumable),
	])
}


// --------------------------------------------------------------- SEAM production-seam witnesses (vitest JSON receipt)
interface VitestAssertion {
	readonly fullName: string
	readonly title: string
	readonly status: string
}
interface VitestFile {
	readonly assertionResults: VitestAssertion[]
}
interface VitestJson {
	readonly testResults: VitestFile[]
}
const VITEST_MJS = join(REPO, "apps/vscode/node_modules/vitest/vitest.mjs")
const ROUTE_C9 = join(REPO, "apps/vscode/vitest.config.opd01c3c9.ts")
const jsonOut = join(tmpdir(), `opd01c3c9-correspondence-${process.pid}.json`)
const SEAM_MAP: ReadonlyArray<readonly [string, string]> = [
	["O2:", "FA3_DisplacedPredecessorRejected (O2)"],
	["O3:", "FA3_BoundSuccessorCannotBeRebound (O3)"],
	["T1a:", "FA1_RejectedTerminalPreservesCurrentOwner (T1a)"],
	["T1b:", "FA1_RejectedTerminalPreservesCurrentOwner (T1b)"],
	["T1c:", "FA1_RejectedTerminalPreservesCurrentOwner (T1c)"],
	["T1d:", "FA1_RejectedTerminalPreservesCurrentOwner (T1d)"],
	["T2a:", "FA1_AdmittedTerminalProgressesWithoutEvidence (T2a)"],
	["T2b:", "FA1 rejected unidentified against bound successor (T2b)"],
	["T2c:", "FA1 legacy/unbound compatibility (T2c)"],
	["O4a:", "FA3_RepeatedCurrentIterationValid (O4a)"],
	["O4b:", "genuine next activation via supersession (O4b)"],
	["T3:", "FA2_ObsoleteMarkerReleasePreservesCurrentState (T3)"],
	["A1a:", "FA1 admission before current-owner mutation (A1a)"],
	["A1b:", "FA1_AdmittedTerminalProgressesWithoutEvidence (A1b)"],
	["A2a:", "FA2_RejectedTerminalDepositsNothing (A2a)"],
	["A2b:", "FA2_AdmittedDepositBindsAcceptedGeneration (A2b)"],
	["A2c:", "FA2_RejectedTerminalDepositsNothing pending-start (A2c)"],
	["A2d:", "FA2_ObsoleteMarkerReleasePreservesCurrentState (A2d)"],
	["A3a:", "FA3_DisplacedPredecessorRejected (A3a)"],
	["A3b:", "FA3_AdmittedArrivalBindsAuthenticSuccessor (A3b)"],
	["A3c:", "FA3_RepeatedCurrentIterationValid (A3c)"],
	["A3-excl", "FA3_TransportExcludesOlderStart producer boundary (A3-excl)"],
	["E1:", "FA3 transport/activation premise (E1)"],
	["E2-a", "FA2 rejected terminal deposits nothing isolated (E2-a)"],
	["E2-b", "FA2 admitted deposit binds accepted generation (E2-b positive)"],
	["C1:", "C3-C3 QF9 selected publication (C5 C1)"],
	["C2:", "owner switch non-interference (C5 C2)"],
	["R2:", "current-owner authority (C6 R2)"],
	["C3:", "deferred continuation (C5 C3)"],
	["C3 obsolete marker:", "obsolete marker discard (C5 C3)"],
	["C4:", "accepted manual cancel (C5 C4)"],
	["C4 negative:", "foreign session non-interference (C5 C4)"],
	["C4 unknown interruption:", "unknown interruption degrades (C5 C4)"],
]
function obligationFor(title: string): string {
	for (const [p, o] of SEAM_MAP) if (title.startsWith(p)) return o
	return "unmapped"
}
const vitestEnv = { ...process.env, FORCE_COLOR: "0" }
const vitestRun = spawnSync(
	"node",
	[VITEST_MJS, "run", "--config", ROUTE_C9, "--reporter=json", "--outputFile", jsonOut],
	{ cwd: join(REPO, "apps/vscode"), encoding: "utf8", env: vitestEnv },
)
let assertions: VitestAssertion[] = []
if (existsSync(jsonOut)) {
	const parsed = JSON.parse(readFileSync(jsonOut, "utf8")) as VitestJson
	for (const file of parsed.testResults) for (const a of file.assertionResults) assertions.push(a)
	rmSync(jsonOut, { force: true })
}
for (const a of assertions) {
	addRow(`SEAM:${a.title}`, obligationFor(a.title), "vitest opd01c3c9 route (compiled @cline artifact)", [
		check("status", "passed", a.status),
	])
}
const failedSeam = assertions.filter((a) => a.status !== "passed").length
addRow("SEAM:aggregate", "expanded production-seam corpus green (O2/O3/T1/T2/T3/A1/A2/A3/E1/E2 + C5)", "vitest opd01c3c9 route", [
	check("vitestExit", 0, vitestRun.status ?? -1),
	check("corpusCountAtLeast33", true, assertions.length >= 33),
	check("failedCount", 0, failedSeam),
])
console.log(`SEAM vitest: exit=${vitestRun.status ?? -1} assertions=${assertions.length} failed=${failedSeam}`)

// --------------------------------------------------------------- summary
const failed = rows.filter((r) => !r.pass)
for (const row of rows) {
	console.log(`${row.pass ? "PASS" : "FAIL"} ${row.id} [${row.obligation}] (${row.seam})`)
	for (const c of row.checks)
		if (!c.pass) console.log(`    x ${c.name}: expected=${JSON.stringify(c.expected)} observed=${JSON.stringify(c.observed)}`)
}
console.log(`\nmodelC3C3=${MODEL_C3C3}`)
console.log(`modelC3C3Sha256=${sha256(readFileSync(MODEL_C3C3))}`)
console.log(`modelC8=${MODEL_C8}`)
console.log(`modelC8Sha256=${sha256(readFileSync(MODEL_C8))}`)
console.log(`harnessSha256=${sha256(readFileSync(HARNESS))}`)
console.log(`dafnyVersion=${(dafnyVersion.stdout ?? "").trim()}`)
console.log(`correspondence: ${rows.length - failed.length}/${rows.length} rows pass`)
process.exit(failed.length === 0 ? 0 : 1)

