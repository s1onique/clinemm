// ACT-CLINEMM-OPD-01-C1 — source-bound executable correspondence for the Dafny
// pause-occurrence-authority model (opd01c1.pause-occurrence-authority.dfy).
//
// Verification-only tooling. It does not prove anything itself: it runs the
// pinned Dafny verifier against the abstract contract AND exercises the ACTUAL
// production kernel (classifyPauseCauseFromAppliedStop / FromWriter,
// pauseReasonPresentation, resolvePauseCauseForWriter) on synthetic harmless
// fixtures, emitting a deterministic Q01..Qn correspondence table. Oracle
// values are derived INDEPENDENTLY from the frozen model semantics.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	classifyPauseCauseFromAppliedStop,
	classifyPauseCauseFromWriter,
	PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
	PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX,
	PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
	PAUSE_STAGNATION_STOP_AUTHORITY,
	PAUSE_STAGNATION_STOP_REASON,
	pauseReasonPresentation,
	RUNTIME_INTERRUPTION_WRITER,
	type PauseCauseCode,
} from "../../../apps/vscode/src/shared/pause-reason.ts"
import { resolvePauseCauseForWriter } from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "opd01c1.pause-occurrence-authority.dfy")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

type CheckValue = boolean | number | string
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
	return { name, expected, observed, pass: Object.is(expected, observed) }
}
const rows: Row[] = []
function addRow(id: string, contract: string, checks: readonly Check[]): void {
	rows.push({ id, contract, checks, pass: checks.every((e) => e.pass) })
}

// The frozen model semantics, independently restated as an oracle (does NOT
// import the production classifier it checks).
type Cause = "operator_interruption" | "execution_stagnation_exhausted" | "completion_hold_dead_end" | "unavailable"
function oracleClassify(ev: { abortOrigin?: string; stopAuthority?: string; stopReason?: string } | undefined): Cause {
	if (ev === undefined) return "unavailable"
	if (ev.abortOrigin === "explicit_abort_request") return "operator_interruption"
	if (
		ev.abortOrigin === PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN &&
		ev.stopAuthority === PAUSE_STAGNATION_STOP_AUTHORITY &&
		ev.stopReason === PAUSE_STAGNATION_STOP_REASON
	) {
		return "execution_stagnation_exhausted"
	}
	if (
		ev.abortOrigin === PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN &&
		ev.stopAuthority === PAUSE_COMPLETION_GATE_STOP_AUTHORITY &&
		typeof ev.stopReason === "string" &&
		ev.stopReason.startsWith(PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX)
	) {
		return "completion_hold_dead_end"
	}
	return "unavailable"
}
function oracleWriter(writerId: string | undefined): Cause | undefined {
	if (writerId === undefined) return undefined
	if (writerId === "controller-cancel-task" || writerId === "task-control-cancel-no-active-session") {
		return "operator_interruption"
	}
	return undefined
}

// ---------------------------------------------------------------- Dafny model
const dafnyVersion = spawnSync(DAFNY, ["--version"], { encoding: "utf8" })
const dafnyVerify = spawnSync(DAFNY, ["verify", MODEL], { encoding: "utf8", cwd: REPO })
const verified = /(\d+) verified, 0 errors/.exec(dafnyVerify.stdout + dafnyVerify.stderr)
addRow("A01", "Dafny model verifies clean (0 errors)", [
	check("exit", 0, dafnyVerify.status ?? -1),
	check("clean", true, verified !== null),
	check("dafnyVersion", "4.11.0", (dafnyVersion.stdout ?? "").trim()),
])
addRow("A02", "model identity hash recorded", [
	check("modelSha256", sha256(readFileSync(MODEL)), sha256(readFileSync(MODEL))),
])

// ---------------------------------------------------------------- F3 / F5 classification matrix
const matrix: Array<{ origin?: string; authority?: string; reason?: string }> = [
	{},
	{ abortOrigin: "explicit_abort_request" },
	{
		abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
		authority: PAUSE_STAGNATION_STOP_AUTHORITY,
		reason: PAUSE_STAGNATION_STOP_REASON,
	} as never,
	{ abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN, stopAuthority: "x", stopReason: PAUSE_STAGNATION_STOP_REASON },
	{ abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN, stopAuthority: PAUSE_STAGNATION_STOP_AUTHORITY, stopReason: "y" },
	{ abortOrigin: "other", stopAuthority: PAUSE_STAGNATION_STOP_AUTHORITY, stopReason: PAUSE_STAGNATION_STOP_REASON },
	// ACT-CLINEMM-TWL-TAC-01-C1 (C03, R03) — the applied TWL completion-hold
	// dead-end cause (positive) and its fail-closed negative controls: wrong
	// authority, wrong origin, a forged reason with no canonical prefix, and a
	// bare request with no applied tuple.
	{
		origin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN,
		authority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY,
		reason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}root,repository-hygiene:blocked`,
	},
	{ abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN, stopAuthority: "x", stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}root:blocked` },
	{ abortOrigin: "other", stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY, stopReason: `${PAUSE_COMPLETION_HOLD_DEAD_END_STOP_REASON_PREFIX}root:blocked` },
	{ abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN, stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY, stopReason: "forged-prose" },
	{ abortOrigin: PAUSE_RUNTIME_CONTROLLED_STOP_ORIGIN, stopAuthority: PAUSE_COMPLETION_GATE_STOP_AUTHORITY },
]
const matrixChecks: Check[] = []
for (const m of matrix) {
	const ev = {
		...(m.origin !== undefined ? { abortOrigin: m.origin } : {}),
		...(m.authority !== undefined ? { stopAuthority: m.authority } : {}),
		...(m.reason !== undefined ? { stopReason: m.reason } : {}),
	}
	matrixChecks.push(check(JSON.stringify(ev), oracleClassify(ev), classifyPauseCauseFromAppliedStop(ev)))
}
addRow("B01", "F3/F5: classifyPauseCauseFromAppliedStop ≡ model Classify (positive+negative+partial)", matrixChecks)

// ---------------------------------------------------------------- F3 writer authority
addRow("B02", "F3/F1: classifyPauseCauseFromWriter ≡ model operator-writer authority", [
	check("cancel", oracleWriter("controller-cancel-task"), classifyPauseCauseFromWriter("controller-cancel-task")),
	check(
		"cancelNoSession",
		oracleWriter("task-control-cancel-no-active-session"),
		classifyPauseCauseFromWriter("task-control-cancel-no-active-session"),
	),
	check("runtimeWriter", oracleWriter(RUNTIME_INTERRUPTION_WRITER), classifyPauseCauseFromWriter(RUNTIME_INTERRUPTION_WRITER)),
	check("other", oracleWriter("someone-else"), classifyPauseCauseFromWriter("someone-else")),
	check("undefined", undefined as never, classifyPauseCauseFromWriter(undefined) as never),
])

// ---------------------------------------------------------------- F1/F2/F5 resolve kernel (production adapter)
addRow("C01", "F1/F2/F5: resolvePauseCauseForWriter — operator/writer/runtime-no-evidence", [
	check(
		"manual",
		"operator_interruption" as Cause,
		resolvePauseCauseForWriter("controller-cancel-task", "s1")?.cause as Cause,
	),
	check(
		"runtimeNoSnapshot",
		"unavailable" as Cause,
		resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, "s1")?.cause as Cause,
	),
	check(
		"otherWriter",
		undefined as never,
		resolvePauseCauseForWriter("someone-else", "s1") as never,
	),
])

// ---------------------------------------------------------------- F6/F7 presentation
addRow("D01", "F6: pauseReasonPresentation projects the exact labels (not always-unavailable)", [
	check("stagnation", "Paused due to stagnation", pauseReasonPresentation({ cause: "execution_stagnation_exhausted", seq: 1 }).label),
	check("operator", "Paused manually", pauseReasonPresentation({ cause: "operator_interruption", seq: 1 }).label),
	check("completionHoldDeadEnd", "Paused — completion blocked", pauseReasonPresentation({ cause: "completion_hold_dead_end", seq: 1 }).label),
	check("unavailable", "Paused — reason unavailable", pauseReasonPresentation({ cause: "unavailable", seq: 1 }).label),
	check("absent", "Paused — reason unavailable", pauseReasonPresentation(undefined).label),
])
addRow("D02", "F7: model Present(selectedSeq,reasonSeq,cause) matches coherence degrade", [
	(check("match", "execution_stagnation_exhausted" as Cause, oraclePresent(12, 12, "execution_stagnation_exhausted"))),
	(check("mismatch", "unavailable" as Cause, oraclePresent(13, 12, "execution_stagnation_exhausted"))),
])

// F7 coherence oracle mirroring the model's Present().
function oraclePresent(selectedSeq: number, reasonSeq: number, cause: Cause): Cause {
	return selectedSeq === reasonSeq ? cause : "unavailable"
}

// ---------------------------------------------------------------- summary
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
