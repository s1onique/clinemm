// ACT-CLINEMM-OPD-01-C5 — CANONICAL FORMAL GATE INTEGRATION: the versioned
// successor CORRESPONDENCE driver (the C9 `opd01c3c8.*`/C3-C3 historical files
// are preserved byte-exact and NOT rewritten).
//
// The native gate (`vtk-qualify.ts`) runs the Dafny verify/audit of BOTH frozen
// models and the 13 semantic mutants ONCE, and runs AFV freshness BEFORE
// spawning this driver (this driver statically imports the compiled @cline dist,
// so a post-import receipt is unacceptable). This driver owns the EXECUTABLE
// correspondence that needs the compiled artifacts:
//   A02   REAL source admission over the versioned manifest (`opd01c5.*.manifest.json`).
//   CORP  the 27 inherited independent-oracle behavior rows (C3-C3 resolver /
//         selected publication: B01a–r, MV1–MV4, W2b, QF4a, D02a/b, QF7).
//   SEAM  the EXACT 33 production-seam witnesses on the dedicated C9 route,
//         read from the Vitest JSON receipt and validated by the EXACT-set
//         roster validator (no prefix mapping, no count threshold).
// It emits a structured KEY=VALUE receipt consumed and validated by the native
// gate. Classification: executed production seam (SYNTHETIC_REAL /
// REAL_PRODUCTION_SEAM); formal rows are the native gate's real Dafny runs. NOT LIVE.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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
import {
	OPD_EXPECTED_WITNESSES,
	OPD_EXPECTED_WITNESS_COUNT,
	parseVitestWitnessReport,
	validateWitnessSet,
	type WitnessSetVerdict,
} from "./opd01c5.witness.roster.ts"
import { validateOpdSourceManifest, sha256Hex, type OpdManifestVerdict } from "./opd01c5.source-admission.ts"
import { successorReceiptLines } from "./opd01c5c5.correspondence.ts"
// ACT-CLINEMM-OPD-01-C5-C1 — the authoritative CORP identity set lives in the pure
// (compiled-dist-free) shared module so the native gate CONSUMER can conserve the
// exact set without importing THIS driver (which statically imports @cline dist).
// Re-exported here so existing importers keep the same symbol.
import { OPD_CORP_EXPECTED_ROW_IDS } from "./opd01c5.identity-sets.ts"
export { OPD_CORP_EXPECTED_ROW_IDS }

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
// ACT-CLINEMM-OPD-01-C5-C4 — canonical successor manifest (same authority the
// native OPD registry selects). `OPD_MANIFEST_PATH` remains honored for the
// ISOLATED negative-control use; the native gate always passes the canonical
// manifest explicitly so an inherited override cannot diverge from native A02.
const DEFAULT_MANIFEST = join(HERE, "opd01c5c5.correspondence.manifest.json")
const MANIFEST = process.env.OPD_MANIFEST_PATH && process.env.OPD_MANIFEST_PATH.length > 0
	? resolve(process.env.OPD_MANIFEST_PATH)
	: DEFAULT_MANIFEST
const ROUTE_C9 = join(REPO, "apps/vscode/vitest.config.opd01c3c9.ts")
const VITEST_MJS = join(REPO, "apps/vscode/node_modules/vitest/vitest.mjs")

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

function check(name: string, expected: CheckValue, observed: CheckValue): Check {
	return { name, expected, observed, pass: JSON.stringify(expected) === JSON.stringify(observed) }
}
function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

// --------------------------------------------------------------- A02 source admission
/**
 * REAL source admission. Reads the (possibly overridden) manifest and runs the
 * shared fail-closed validator. A tampered/missing/extra/duplicate/malformed
 * identity returns `ok: false` — the driver then exits non-zero so the native
 * gate stage is a non-success, never a qualified pass.
 */
export function opdA02(manifestPath: string = MANIFEST): { ok: boolean; verdict: OpdManifestVerdict; manifestSha256: string } {
	if (!existsSync(manifestPath)) {
		return {
			ok: false,
			manifestSha256: "",
			verdict: {
				ok: false,
				checked: 0,
				missing: [],
				extra: [],
				duplicateKeys: [],
				malformedHashes: [],
				mismatched: [],
				missingFiles: [],
				reasons: [`manifest is missing: ${manifestPath}`],
			},
		}
	}
	const text = readFileSync(manifestPath, "utf8")
	const verdict = validateOpdSourceManifest(text, REPO)
	return { ok: verdict.ok, verdict, manifestSha256: sha256(text) }
}

// --------------------------------------------------------------- CORP independent-oracle rows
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
const SIX = [
	"finalUnproductiveRounds",
	"unproductiveRoundThreshold",
	"episodeRecoveryCharged",
	"episodeRecoveryLimit",
	"runRecoveryCharged",
	"runRecoveryLimit",
] as const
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

/** The 27 inherited independent-oracle behavior rows (B01a–r, MV1–4, W2b, QF4a, D02a/b, QF7). */
export function runCorpRows(): Row[] {
	const rows: Row[] = []
	const add = (id: string, obligation: string, seam: string, checks: readonly Check[]): void => {
		rows.push({ id, obligation, seam, checks, pass: checks.every((e) => e.pass) })
	}
	for (const spec of fixtures) {
		feedRetention(spec)
		const prod = resolvePauseCauseForWriter(writerIdOf(spec.writer), S, spec.expectedRun ?? undefined)
		const expected: OracleExpected | null = spec.expectedRun === null ? null : { session: S, run: spec.expectedRun }
		const oracle = oracleResolve(spec.writer, expected, spec.snapshots.map(toOracleSnapshot))
		add(spec.id, "C3-C3 QF1-QF3 resolver (fieldwise detail, fail-closed)", "resolvePauseCauseForWriter vs independent oracle", [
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
		add(m.id, "C3-C3 QF5/W2a mixed validity: per-field projection matches oracle", "resolvePauseCauseForWriter real fieldwise projection", [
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
		add("W2b", "C3-C3 owner-bound expected: current B cannot donate foreign A; B own evidence known; marker release uses marker run", "independent oracle deposit/release", [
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
		add("QF4a", "C3-C3 QF4 idempotent repeat (no consumed cache)", "resolvePauseCauseForWriter twice", [
			check("firstCause", "execution_stagnation_exhausted", prod1?.cause ?? "unavailable"),
			check("secondCause", oracleTwice.cause, prod2?.cause ?? "unavailable"),
			check("secondCounts", oracleSix(oracleTwice.detail), prodSix(prod2?.detail as Record<string, unknown> | undefined)),
			check("secondSourceOccurrence", "runA", prod2?.sourceOccurrence ?? null),
		])
	}
	{
		const driveTracker = (expectedRun: string | undefined): { cause: string; label: string; hasDetail: boolean } => {
			const minter = new MessageIdMinter()
			const tracker = new TurnStateTracker(minter, (writerId, occ) => resolvePauseCauseForWriter(writerId, S, occ))
			tracker.setWithWriter("resumable", undefined, { writerId: RW as never, taskId: S, epoch: minter.epoch, interruptionOccurrence: expectedRun as never })
			const proj = tracker.get().pauseReason
			return { cause: proj?.cause ?? "unavailable", label: pauseReasonPresentation(proj).label, hasDetail: proj?.detail !== undefined }
		}
		feedRetention(fixtures[0]!)
		const pos = driveTracker("runA")
		add("D02a", "C3-C3 QF9 selected publication binds applied stagnation cause + label + detail", "real TurnStateTracker + pauseReasonPresentation", [
			check("cause", "execution_stagnation_exhausted", pos.cause),
			check("label", "Paused due to stagnation", pos.label),
			check("hasDetail", true, pos.hasDetail),
		])
		feedRetention(fixtures.find((f) => f.id === "B01g") ?? fixtures[0]!)
		const miss = driveTracker("runA")
		add("D02b", "C3-C3 selected publication with no evidence degrades to explicit unavailable", "real TurnStateTracker + pauseReasonPresentation", [
			check("cause", "unavailable", miss.cause),
			check("label", "Paused — reason unavailable", miss.label),
		])
	}
	{
		const matching = oracleSelectedCause("resumable", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 3, taskId: S, epoch: 1 })
		const mismatchSeq = oracleSelectedCause("resumable", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 4, taskId: S, epoch: 1 })
		const nonResumable = oracleSelectedCause("streaming", 3, S, 1, { cause: "execution_stagnation_exhausted", stamp: 3, taskId: S, epoch: 1 })
		add("QF7", "C3-C3 QF7 selection coherence: matching identity projects, mismatch/non-resumable degrade", "independent oracle selection", [
			check("matching", "execution_stagnation_exhausted", matching),
			check("mismatch", "unavailable", mismatchSeq),
			check("nonResumable", "unavailable", nonResumable),
		])
	}
	return rows
}

// --------------------------------------------------------------- SEAM (exact 33-witness set)
export interface SeamRun {
	readonly vitestExit: number
	readonly verdict: WitnessSetVerdict
	readonly observed: number
	readonly stderr: string
}

/** Run the dedicated C9 route and validate the EXACT 33-witness set. */
export function runSeam(): SeamRun {
	const jsonOut = join(tmpdir(), `opd01c5-seam-${process.pid}.json`)
	const vitestEnv = { ...process.env, FORCE_COLOR: "0" }
	const vitestRun = spawnSync(
		"node",
		[VITEST_MJS, "run", "--config", ROUTE_C9, "--reporter=json", "--outputFile", jsonOut],
		{ cwd: join(REPO, "apps/vscode"), encoding: "utf8", env: vitestEnv },
	)
	let observations: import("./opd01c5.witness.roster.ts").WitnessObservation[] = []
	let schemaError: string | null = null
	if (!existsSync(jsonOut)) {
		schemaError = "vitest wrote no JSON report"
	} else {
		try {
			observations = parseVitestWitnessReport(readFileSync(jsonOut, "utf8"))
		} catch (error) {
			schemaError = error instanceof Error ? error.message : String(error)
		} finally {
			rmSync(jsonOut, { force: true })
		}
	}
	if (schemaError !== null) {
		return {
			vitestExit: vitestRun.status ?? -1,
			verdict: {
				ok: false,
				expectedCount: OPD_EXPECTED_WITNESS_COUNT,
				observedCount: 0,
				matchedIds: [],
				missingIds: OPD_EXPECTED_WITNESSES.map((w) => w.id),
				duplicateIds: [],
				unexpected: [],
				nonPassed: [],
				malformed: [],
				reasons: [`vitest report schema failure: ${schemaError}`],
			},
			observed: 0,
			stderr: (vitestRun.stderr ?? "").slice(-2000),
		}
	}
	const verdict = validateWitnessSet(OPD_EXPECTED_WITNESSES, observations)
	return {
		vitestExit: vitestRun.status ?? -1,
		verdict,
		observed: observations.length,
		stderr: (vitestRun.stderr ?? "").slice(-2000),
	}
}

// --------------------------------------------------------------- receipt + main
const EVIDENCE_OUT = (process.env.OPD_EVIDENCE_OUT ?? "").trim()

function writeReceipt(lines: readonly string[]): void {
	if (EVIDENCE_OUT.length === 0) return
	mkdirSync(EVIDENCE_OUT, { recursive: true })
	writeFileSync(join(EVIDENCE_OUT, "opd-correspondence-receipt.txt"), `${lines.join("\n")}\n`, "utf8")
}

export function main(): number {
	const out: string[] = []
	const fail = (boundary: string, detail: string): number => {
		out.push(
			"OPD_C5_CORRESPONDENCE=FAIL",
			`FAILURE=${boundary}: ${detail}`,
			"GATE=tools/formal-verification/verification/opd01c5.formal-verify.ts",
		)
		writeReceipt(out)
		console.log(out.join("\n"))
		return 1
	}

	// A02 — REAL source admission.
	const a02 = opdA02()
	out.push(`A02_MANIFEST_SHA256=${a02.manifestSha256 || "<missing>"}`, `A02_CHECKED=${a02.verdict.checked}`)
	if (!a02.ok) {
		return fail("A02_SOURCE_ADMISSION", a02.verdict.reasons.join("; ") || "source admission failed")
	}
	out.push("A02_MISMATCHES=0", "A02_MALFORMED=0", "A02_MISSING=0", "A02_EXTRA=0", "A02_DUPLICATE=0")
	console.log(`A02 source admission: ${a02.verdict.checked} subjects verified (manifest ${a02.manifestSha256.slice(0, 16)}…)`)

	// CORP — the exact 27 independent-oracle rows.
	const corp = runCorpRows()
	const corpIds = corp.map((r) => r.id)
	const corpExpected = OPD_CORP_EXPECTED_ROW_IDS
	const corpMissing = corpExpected.filter((id) => !corpIds.includes(id))
	const corpExtra = corpIds.filter((id) => !corpExpected.includes(id))
	const corpFailed = corp.filter((r) => !r.pass)
	out.push(`CORP_ROWS_EXPECTED=${corpExpected.length}`, `CORP_ROWS_TOTAL=${corp.length}`)
	if (corpMissing.length > 0) return fail("CORP_ROSTER", `missing rows: ${corpMissing.join(", ")}`)
	if (corpExtra.length > 0) return fail("CORP_ROSTER", `unexpected rows: ${corpExtra.join(", ")}`)
	if (corpFailed.length > 0) {
		console.log(
			corpFailed.map((r) => `${r.id}: ${r.checks.filter((c) => !c.pass).map((c) => `${c.name} exp=${JSON.stringify(c.expected)} obs=${JSON.stringify(c.observed)}`).join(", ")}`).join("\n"),
		)
		return fail("CORP_ROWS_FAILED", corpFailed.map((r) => r.id).join(", "))
	}
	out.push(`CORP_ROWS_PASSED=${corp.length}`, "CORP_RESULT=PASS")
	console.log(`CORP independent-oracle rows: ${corp.length}/${corpExpected.length} PASS`)

	// SEAM — the exact 33-witness set on the dedicated route.
	const seam = runSeam()
	out.push(`SEAM_WITNESSES_EXPECTED=${seam.verdict.expectedCount}`, `SEAM_WITNESSES_MATCHED=${seam.verdict.matchedIds.length}`, `SEAM_WITNESSES_OBSERVED=${seam.verdict.observedCount}`, `SEAM_VITEST_EXIT=${seam.vitestExit}`)
	if (seam.vitestExit !== 0) return fail("SEAM_VITEST_EXIT", `vitest exited ${seam.vitestExit}: ${seam.stderr.slice(-500)}`)
	if (!seam.verdict.ok) {
		console.log(seam.verdict.reasons.join("\n"))
		return fail("SEAM_WITNESS_SET", seam.verdict.reasons.join("; "))
	}
	out.push("SEAM_RESULT=PASS")
	console.log(`SEAM exact witness set: ${seam.verdict.matchedIds.length}/${seam.verdict.expectedCount} matched, status PASS`)

	// SUCC — ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01.
	// The successor correspondence rows (expected from the VERIFIED successor
	// model via the independent oracle, observed at the REAL production seams)
	// plus the perturbation controls the comparator MUST reject.
	const succ = successorReceiptLines()
	out.push(...succ.lines)
	if (!succ.ok) {
		console.log(succ.failures.join("\n"))
		return fail("C5C5_SUCCESSOR_CORRESPONDENCE", succ.failures.join("; "))
	}
	console.log("SUCC successor correspondence rows + perturbation controls PASS")

	out.push(
		"OPD_C5_CORRESPONDENCE=PASS",
		`SEAM_WITNESS_IDS=${seam.verdict.matchedIds.join(",")}`,
		`CORP_ROW_IDS=${corpIds.join(",")}`,
		"GATE=tools/formal-verification/verification/opd01c5.formal-verify.ts",
	)
	writeReceipt(out)
	console.log(out.join("\n"))
	return 0
}

if (import.meta.main) process.exit(main())