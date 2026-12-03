/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W3) — runtime
 * observation integrity for ownerless rounds.
 *
 * An ownerless round is a RUNTIME observation: it executes while no item owns
 * the quantum, it is charged to nobody, and nothing is committed for it. The
 * runtime's round event is delivered PER LISTENER, so the same round really
 * can arrive twice — and a count published as a count of ROUNDS must not grow
 * when one round is delivered twice.
 *
 * These witnesses drive the PRODUCTION round-feed seam, against a REAL durable
 * sidecar.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerRuntimeObservations,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

const OBJECTIVE = "Qualify the runtime observation integrity for unowned rounds"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-w3-observation-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

/**
 * Attach a ledger WITHOUT selecting anything, so the quantum is genuinely
 * ownerless and a delivered round is an ownerless round.
 */
async function attachUnowned(sessionId: string) {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	return binding
}

describe("W3 — a repeated delivery of one ownerless round is ONE round", () => {
	it("counts the duplicate delivery as two observations of one unique round", async () => {
		const sessionId = "SESSION-W3-DUPLICATE"
		await attachUnowned(sessionId)

		// The FIRST delivery of the round identity (run RUN-A, turn 1).
		const first = await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-A")
		expect(first?.charged).toBe(false)
		expect(first?.reason).toBe("no_active_item")
		expect(getTaskWorkLedgerRuntimeObservations(sessionId)?.ownerlessRounds).toBe(1)
		expect(getTaskWorkLedgerRuntimeObservations(sessionId)?.ownerlessRoundObservations).toBe(1)

		// The SAME round identity delivered AGAIN — the runtime's round event is
		// delivered per listener, so this really happens.
		const second = await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-A")
		expect(second?.charged).toBe(false)

		const observations = getTaskWorkLedgerRuntimeObservations(sessionId)
		// OBSERVATIONS are distinguished from UNIQUE ROUNDS: the host saw the
		// delivery twice, but there is only ONE ownerless round.
		expect(observations?.ownerlessRoundObservations).toBe(2)
		expect(observations?.ownerlessRounds).toBe(1)

		// A DIFFERENT round identity is a different round.
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-B")
		const after = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(after?.ownerlessRounds).toBe(2)
		expect(after?.ownerlessRoundObservations).toBe(3)
	})

	it("keeps the runtime observations OUTSIDE the canonical ledger state", async () => {
		const sessionId = "SESSION-W3-OUTSIDE"
		await attachUnowned(sessionId)
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-A")
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-A")

		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		const snapshot = binding?.coordinator.model() as TWLSnapshotJson

		// The observation is NOT on the committed snapshot.
		expect(JSON.stringify(snapshot)).not.toContain("ownerless")
		// And it is NOT in the canonical counts: an ownerless round is not an
		// expiry and not a renewal.
		const telemetry = projectTerminalTelemetry(snapshot)
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)

		// The durable sidecar carries no trace of the observation either, so a
		// HOST RESTART cannot recover it.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable).toBeDefined()
		expect(JSON.stringify(durable)).not.toContain("ownerless")

		// The terminal report publishes the observation in its OWN field, and
		// still reports zero canonical expirations and renewals.
		const report = resolveTerminalTelemetryReportForSession(sessionId)
		expect(report?.runtimeObservations?.ownerlessRounds).toBe(1)
		expect(report?.runtimeObservations?.ownerlessRoundObservations).toBe(2)
		expect(report?.allocation?.expiries ?? 0).toBe(0)
		expect(report?.allocation?.renewals ?? 0).toBe(0)
	})
})

describe("W3 — the observation window is the BINDING's lifetime, never the task's", () => {
	it("drops the observation at disposal and starts a fresh window at restoration", async () => {
		const sessionId = "SESSION-W3-WINDOW"
		await attachUnowned(sessionId)
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-A")
		expect(getTaskWorkLedgerRuntimeObservations(sessionId)?.ownerlessRounds).toBe(1)

		// DISPOSAL ends the window: the scheduling state is host-local and
		// in-memory, so the observation is GONE — reported as unknown (null),
		// never as a fabricated zero.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(getTaskWorkLedgerRuntimeObservations(sessionId)).toBeNull()

		// RESTORATION opens a NEW window. The restored ledger is the same
		// durable state, but the host-local observation counter did not survive
		// the disposal: the new window reports ZERO observed rounds, NOT the
		// pre-disposal count. (The session is known to the host again, so it
		// reports a zero for THIS window rather than an unknown — and the
		// payload states the window it covers.)
		const restored = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(restored?.restored).toBe(true)
		const reopened = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(reopened?.ownerlessRounds).toBe(0)
		expect(reopened?.ownerlessRoundObservations).toBe(0)
		expect(reopened?.window).toBe("binding_lifetime")

		// A fresh ownerless round in the restored binding counts from ZERO —
		// proof that the window is the binding's lifetime and NOT the task's.
		await feedTaskWorkLedgerRuntimeRound(sessionId, 1, "RUN-C")
		const fresh = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(fresh?.ownerlessRounds).toBe(1)
		expect(fresh?.ownerlessRoundObservations).toBe(1)

		// The canonical ledger state is untouched by any of it.
		const telemetry = projectTerminalTelemetry(restored?.coordinator.model() as TWLSnapshotJson)
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
	})
})
