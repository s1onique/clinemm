/**
 * ACT-CLINEMM-STQ-01-C5 W3.2 — C4 EPILOGUE-CONSERVATION PRODUCTION COMPARATOR.
 *
 * QUALIFICATION-ONLY. Drives the REAL `SdkSessionEventCoordinator` terminal-event
 * epilogue through the REAL `translateSessionEvent` for the authority x terminality
 * grid of `stq01c5.c4-epilogue-conservation.dfy`, and compares the observed
 * effects with the FRESH compiled Dafny oracle rows
 * (`.factory/evidence/<ACT>/w3/stq01c5.c4-epilogue.oracle-rows.fresh.txt`).
 *
 * OBSERVATION PROJECTION (bounded, documented):
 *   resumablePublished  <-> a "resumable" phase write in THIS arm
 *   completedCommitted  <-> a "completed" phase write in THIS arm
 *   logicalTerminalCommit > 0 <-> the terminal event produced ANY epilogue effect
 *                                  (setRunning / postState / duration persistence)
 * The report/payload/ledger fields are observed as `appendAndEmit` message rows and
 * are reported, not asserted (documented in the receipt).
 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it, vi } from "vitest"
import { flushElmAuthorityForSession, getElmAuthorityCompletionDecision } from "../completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator } from "../sdk-session-event-coordinator"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

const SESSION = "c5-w32-session"
const FOREIGN = "c5-w32-foreign-session"
const TASK = "c5-w32-task"

const HERE = fileURLToPath(new URL(".", import.meta.url))
const ROWS_PATH = resolve(
	HERE,
	"../../../../../.factory/evidence/ACT-CLINEMM-STQ-01-C5-MARKER-INDEPENDENT-OWNED-RESULT-ENTITLEMENT-AND-QUALIFICATION-CLOSURE-01/w3/stq01c5.c4-epilogue.oracle-rows.fresh.txt",
)

interface Effects {
	phaseWrites: { phase: string; writerId?: string }[]
	setRunning: (boolean | undefined)[]
	postState: number
	durationPersist: number
	appendAndEmit: number
}

function makeHarness() {
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const effects: Effects = {
		phaseWrites: [],
		setRunning: [],
		postState: 0,
		durationPersist: 0,
		appendAndEmit: 0,
	}
	let runningState = false
	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		translateSessionEvent,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION },
				isRunning: runningState,
			}),
			setRunning: ((flag: boolean) => {
				effects.setRunning.push(flag)
				runningState = flag
			}) as never,
		},
		messages: {
			appendAndEmit: (() => {
				effects.appendAndEmit += 1
			}) as never,
		},
		taskHistory: { updateTaskUsage: () => Promise.resolve() } as never,
		getTask: () => ({ taskId: TASK }) as never,
		postStateToWebview: (() => {
			effects.postState += 1
			return Promise.resolve()
		}) as never,
		persistDurationAccounting: (() => {
			effects.durationPersist += 1
			return Promise.resolve()
		}) as never,
		readDurationPersistence: () => ({ taskId: TASK, record: {} as never, captureSeq: 1 }) as never,
		setTurnPhase: ((phase: string, anchorTs?: number, writerId?: string) => {
			effects.phaseWrites.push({ phase, writerId })
			tracker.setWithWriter(phase as never, anchorTs, {
				writerId: (writerId ?? "unknown-legacy-writer") as never,
			})
		}) as never,
		getTurnPhase: () => tracker.currentPhase,
		getElmCompletionAuthorityDecision: (sessionId?: string) => getElmAuthorityCompletionDecision(sessionId ?? ""),
		flushElmAuthorityForSession: async (sessionId: string) => flushElmAuthorityForSession(sessionId),
		getPendingPromptCount: () => ({ available: true, count: 0 }),
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		enqueueCompletionContinuation: async () => ({ kind: "delivered" as const }),
		liveTools: () => ["command_status", "submit_and_exit"],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	} as never)
	return { coordinator, translatorState, effects }
}

type Terminality = "accepted_success" | "accepted_non_success" | "interruption"
type Authority = "current" | "duplicate" | "foreign"

interface Observation {
	readonly resumable: boolean
	readonly completed: boolean
	readonly commits: number
	readonly raw: Effects
}

function countCommits(e: Effects): number {
	return e.setRunning.length + e.postState + e.durationPersist > 0 ? 1 : 0
}

function snapshot(e: Effects) {
	return {
		phaseWrites: e.phaseWrites.length,
		setRunning: e.setRunning.length,
		postState: e.postState,
		durationPersist: e.durationPersist,
		appendAndEmit: e.appendAndEmit,
	}
}

/** Drive the REAL coordinator epilogue for ONE (authority, terminality) arm. */
async function runArm(auth: Authority, t: Terminality): Promise<Observation> {
	const h = makeHarness()
	const target = auth === "foreign" ? FOREIGN : SESSION
	if (t === "accepted_success") {
		h.translatorState.setAttemptCompletionSeen()
		h.translatorState.setTerminalResponseCommittedThisTurn()
	}
	const doneEvent = {
		type: "done",
		reason: t === "accepted_non_success" ? "aborted" : "completed",
	}

	if (auth === "duplicate") {
		// first terminal delivery establishes the occurrence
		await h.coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: target, event: doneEvent },
		} as never)
		const before = snapshot(h.effects)
		await h.coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: target, event: doneEvent },
		} as never)
		const deltaPhaseWrites = h.effects.phaseWrites.slice(before.phaseWrites)
		const delta: Effects = {
			phaseWrites: deltaPhaseWrites,
			setRunning: h.effects.setRunning.slice(before.setRunning),
			postState: h.effects.postState - before.postState,
			durationPersist: h.effects.durationPersist - before.durationPersist,
			appendAndEmit: h.effects.appendAndEmit - before.appendAndEmit,
		}
		return {
			resumable: delta.phaseWrites.some((p) => p.phase === "resumable"),
			completed: delta.phaseWrites.some((p) => p.phase === "completed"),
			commits: countCommits(delta),
			raw: delta,
		}
	}

	await h.coordinator.handleSessionEvent({
		type: "agent_event",
		payload: { sessionId: target, event: doneEvent },
	} as never)
	return {
		resumable: h.effects.phaseWrites.some((p) => p.phase === "resumable"),
		completed: h.effects.phaseWrites.some((p) => p.phase === "completed"),
		commits: countCommits(h.effects),
		raw: h.effects,
	}
}

interface OracleRow {
	readonly auth: string
	readonly t: string
	readonly resumable: boolean
	readonly completed: boolean
	readonly commits: number
}

function parseOracleRows(): OracleRow[] {
	const rows: OracleRow[] = []
	for (const raw of readFileSync(ROWS_PATH, "utf8").split("\n")) {
		const line = raw.trim()
		if (!line.startsWith("STQ01C5_C4|")) continue
		const parts = line.split("|")
		const head: Record<string, string> = {}
		for (const seg of parts[1]!.split(";")) {
			const eq = seg.indexOf("=")
			head[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		const kv: Record<string, string> = {}
		for (const seg of parts.slice(2)) {
			const eq = seg.indexOf("=")
			kv[seg.slice(0, eq)] = seg.slice(eq + 1)
		}
		rows.push({
			auth: head.auth!,
			t: head.t!,
			resumable: kv.resumable === "true",
			completed: kv.completed === "true",
			commits: Number(kv.commits),
		})
	}
	return rows
}

const TERMINALITIES: Terminality[] = ["accepted_success", "accepted_non_success", "interruption"]
const AUTHORITIES: Authority[] = ["current", "duplicate", "foreign"]

/**
 * COMPARED ARMS (bounded projection): the arms the light harness can realize at the
 * REAL terminal-event epilogue. `accepted_success` at `current`/`duplicate` needs the
 * REAL Elm completion authority + TWL qualification gate (wired only by the connected
 * C4 witness, E3) and is therefore NOT asserted here — see RESIDUAL below.
 */
const COMPARED_ARMS: Array<[Authority, Terminality]> = [
	["current", "accepted_non_success"],
	["current", "interruption"],
	["duplicate", "accepted_non_success"],
	["duplicate", "interruption"],
	["foreign", "accepted_success"],
	["foreign", "accepted_non_success"],
	["foreign", "interruption"],
]

/** RESIDUAL rows (documented, not silently dropped). */
const RESIDUAL_ROWS: Array<{ auth: Authority | "stale"; t: Terminality; reason: string }> = [
	{ auth: "stale", t: "accepted_success", reason: "stale occurrence not realizable in the light harness" },
	{ auth: "stale", t: "accepted_non_success", reason: "stale occurrence not realizable in the light harness" },
	{ auth: "stale", t: "interruption", reason: "stale occurrence not realizable in the light harness" },
	{
		auth: "current",
		t: "accepted_success",
		reason: "completion-commit body requires the real Elm completion authority + TWL gate (C4 witness E3)",
	},
	{
		auth: "duplicate",
		t: "accepted_success",
		reason: "completion-commit body requires the real Elm completion authority + TWL gate (C4 witness E3)",
	},
]

function compare(oracle: OracleRow, obs: Observation, key: string): string[] {
	const out: string[] = []
	if (obs.resumable !== oracle.resumable) {
		out.push(`${key}: resumable oracle=${oracle.resumable} observed=${obs.resumable}`)
	}
	if (obs.completed !== oracle.completed) {
		out.push(`${key}: completed oracle=${oracle.completed} observed=${obs.completed}`)
	}
	if (obs.commits > 0 !== oracle.commits > 0) {
		out.push(`${key}: commits oracle=${oracle.commits} observed=${obs.commits}`)
	}
	return out
}

describe("STQ-01-C5 W3.2 — C4 epilogue-conservation production correspondence", () => {
	it("compares the fresh Dafny oracle rows with the real coordinator epilogue over the bounded compared arms", async () => {
		const rows = parseOracleRows()
		expect(rows.length).toBe(12)

		const mismatches: string[] = []
		const observations: Record<string, unknown> = {}
		let compared = 0

		for (const [auth, t] of COMPARED_ARMS) {
			const oracle = rows.find((r) => r.auth === auth && r.t === t)
			expect(oracle).toBeDefined()
			const obs = await runArm(auth, t)
			compared += 1
			const key = `${auth}|${t}`
			observations[key] = {
				oracle: { resumable: oracle!.resumable, completed: oracle!.completed, commits: oracle!.commits },
				observed: { resumable: obs.resumable, completed: obs.completed, commits: obs.commits },
				raw: {
					phaseWrites: obs.raw.phaseWrites,
					setRunning: obs.raw.setRunning,
					postState: obs.raw.postState,
					durationPersist: obs.raw.durationPersist,
					appendAndEmit: obs.raw.appendAndEmit,
				},
			}
			mismatches.push(...compare(oracle!, obs, key))
		}

		// NEGATIVE CONTROL (detected): the accepted_success arm CANNOT reach the
		// completion-commit body in this bare harness, so the comparator MUST see a
		// divergence there (oracle says completed, production says not). If that
		// divergence were ever invisible, the comparator would be vacuous.
		const successOracle = rows.find((r) => r.auth === "current" && r.t === "accepted_success")!
		const successObs = await runArm("current", "accepted_success")
		const detected = compare(successOracle, successObs, "current|accepted_success")

		process.stdout.write(
			`[C5-W3.2-CORRESPONDENCE] ${JSON.stringify({
				oracleRows: rows.length,
				compared,
				residual: RESIDUAL_ROWS,
				mismatches,
				negativeControl: { detected, expected: "divergence" },
				observations,
			})}\n`,
		)

		expect(mismatches).toEqual([])
		expect(detected.length).toBeGreaterThan(0)
		expect(RESIDUAL_ROWS.length + compared).toBe(12)
	}, 120_000)
})
