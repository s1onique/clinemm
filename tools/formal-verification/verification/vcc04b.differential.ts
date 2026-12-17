// ACT-CLINEMM-VCC-04B — PRODUCTION-SIDE correspondence differential driver.
//
// It drives the ACTUAL production coordinator seam
// (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts`) over the SAME event
// roster as `harness_vcc04b_correspondence.dfy`, observes the two candidate
// locations and the promotion emissions, canonicalises them and compares the
// result case-key by case-key with the EXECUTED Dafny reference functions.
//
// Run from apps/vscode (the extension tsconfig resolves the production `@/`
// aliases):
//   bun ../../tools/formal-verification/verification/vcc04b.differential.ts
//
// HONEST BOUNDARY: the model-only roster cases (N, O) are NOT executed here —
// production has no independent candidate-validity authority and no negative
// Elm decision the roster can set without replacing the real Elm kernel. They
// are declared exclusions, reported by this driver.
import { spawnSync } from "node:child_process"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { CoreSessionEvent } from "@cline/core"
import {
	enqueueElmAuthorityRecord,
	flushElmAuthorityForSession,
	getElmAuthorityCompletionDecision,
	resetElmAuthorityForTests,
	setElmAuthorityProvider,
} from "../../../apps/vscode/src/sdk/completion-authority-elm-authority-runtime"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../../../apps/vscode/src/sdk/message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../../../apps/vscode/src/sdk/sdk-session-event-coordinator"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const REAL_KERNEL_PATH = join(REPO, "apps/vscode/elm/completion-authority/vendor/completion-authority.js")
const HARNESS = join(HERE, "harness_vcc04b_correspondence.dfy")

type Ev =
	| { k: "submit"; id: number; payload: number }
	| { k: "endTurn" }
	| { k: "continuation" }
	| { k: "reevaluate" }
	| { k: "block"; b: boolean }
	| { k: "terminal"; b: boolean }
	| { k: "owner"; session: number; task: number; epoch: number }
	| { k: "invalidate"; id: number }
	| { k: "revalidate"; id: number }
	| { k: "elm"; a: boolean }

const S = (id: number, payload: number): Ev => ({ k: "submit", id, payload })
const ET: Ev = { k: "endTurn" }
const CONT: Ev = { k: "continuation" }
const RE: Ev = { k: "reevaluate" }
const BLK = (b: boolean): Ev => ({ k: "block", b })
const TERM = (b: boolean): Ev => ({ k: "terminal", b })
const OWN = (session: number, task: number, epoch: number): Ev => ({ k: "owner", session, task, epoch })

const REPORT: Record<number, string> = {
	101: "Report (VCC-04B): the task is complete; the queued background notification reports no new work and changes no prerequisite of this report.",
	202: "Report (VCC-04B, superseding): the queued work produced new evidence; this is the current report of the task.",
}
const TOKEN_OF_TEXT = new Map<string, number>(Object.entries(REPORT).map(([k, v]) => [v, Number(k)]))

/** The roster — IDENTICAL to `harness_vcc04b_correspondence.dfy` `Main`. */
const ROSTER: Array<{ caseId: string; events: Ev[]; productionReachable: boolean }> = [
	{ caseId: "A-immediate-valid", events: [S(1, 101), ET], productionReachable: true },
	{
		caseId: "B-held-continue-release",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, RE],
		productionReachable: true,
	},
	{
		caseId: "C-held-withheld-then-release",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, BLK(true), RE, BLK(false), RE],
		productionReachable: true,
	},
	{
		caseId: "D-fresh-replacement-supersedes",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, S(2, 202), BLK(true), ET, BLK(false), RE],
		productionReachable: true,
	},
	{
		caseId: "E-identity-epoch",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, OWN(1, 1, 1), RE],
		productionReachable: true,
	},
	{
		caseId: "F-identity-task",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, OWN(1, 2, 0), RE],
		productionReachable: true,
	},
	{
		caseId: "G-identity-session",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, OWN(2, 1, 0), RE],
		productionReachable: true,
	},
	{
		caseId: "H-terminal-blocker-withholds",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, TERM(true), RE, TERM(false), RE],
		productionReachable: true,
	},
	{
		caseId: "I-duplicate-reevaluation",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, RE, RE, RE],
		productionReachable: true,
	},
	{ caseId: "J-model-only-candidate-less-barrier", events: [BLK(true), ET, BLK(false), RE], productionReachable: false },
	{ caseId: "K-candidate-less-no-blocker", events: [ET], productionReachable: true },
	{
		caseId: "L-late-turn-complete-after-commit",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, RE, ET],
		productionReachable: true,
	},
	{
		caseId: "M-same-text-replacement",
		events: [BLK(true), S(1, 101), ET, BLK(false), CONT, ET, S(2, 101), BLK(true), ET, BLK(false), RE],
		productionReachable: true,
	},
	{
		caseId: "N-model-only-independent-invalidation",
		events: [S(1, 101), BLK(true), ET, BLK(false), CONT, ET, { k: "invalidate", id: 1 }, RE, { k: "revalidate", id: 1 }, RE],
		productionReachable: false,
	},
	{
		caseId: "O-model-only-negative-elm",
		events: [S(1, 101), BLK(true), ET, BLK(false), CONT, ET, { k: "elm", a: false }, RE, { k: "elm", a: true }, RE],
		productionReachable: false,
	},
]

interface ClineMessage {
	ts: number
	type: "say" | "ask"
	say?: string
	ask?: string
	text?: string
	partial?: boolean
	isAuthoritativelyCompletedResult?: boolean
	supersededCompletionReport?: boolean
}

interface ProductionHarness {
	coordinator: SdkSessionEventCoordinator
	tracker: TurnStateTracker
	translatorState: MessageTranslatorState
	store: ClineMessage[]
	currentSessionId: () => string
	setSessionId: (s: string) => void
	control: { activeNotifyJobIds: Set<string>; pendingPromptCount: number }
	unconsumedTerminalJobIds: string[]
	inputs: { runningBackgroundJobForOwner: boolean; taskId: string }
	emissions: Array<{ channel: "publish" | "hook"; row: ClineMessage }>
	phaseHistory: Array<{ phase: string; writer: string }>
}

const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
	({ type: "agent_event", payload: { sessionId, event: event as never } }) as CoreSessionEvent

const isCompletionShaped = (r: ClineMessage): boolean => r.say === "completion_result" || r.ask === "completion_result"
const isFinalizedCompletion = (m: ClineMessage): boolean => m.say === "completion_result" && m.partial !== true

function makeHarness(sessionToken: number, taskToken: number): ProductionHarness {
	let currentSessionId = `sess-${sessionToken}`
	const taskId = `task-${taskToken}`
	const minter = new MessageIdMinter()
	const tracker = new TurnStateTracker(minter)
	const translatorState = new MessageTranslatorState(minter)
	const store: ClineMessage[] = []
	const control = { activeNotifyJobIds: new Set<string>(), pendingPromptCount: 0 }
	const unconsumedTerminalJobIds: string[] = []
	const inputs = { runningBackgroundJobForOwner: false, taskId }
	const emissions: Array<{ channel: "publish" | "hook"; row: ClineMessage }> = []
	const phaseHistory: Array<{ phase: string; writer: string }> = []

	enqueueElmAuthorityRecord({ stage: "task_started", sessionId: currentSessionId, taskId })

	const ingest = (m: ClineMessage) => {
		const idx = store.findIndex((r) => r.ts === m.ts)
		if (idx >= 0) store[idx] = m
		else store.push(m)
	}

	const coordinator = new SdkSessionEventCoordinator({
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: currentSessionId,
				sdkHost: {} as never,
				unsubscribe: () => {},
				startResult: { sessionId: currentSessionId },
				isRunning: false,
			}),
			setRunning: () => {},
		},
		messages: {
			appendAndEmit: (msgs: ClineMessage[]) => {
				for (const m of msgs) {
					emissions.push({ channel: "publish", row: m })
					ingest(m)
				}
			},
			emitHookMessage: (m: ClineMessage) => {
				emissions.push({ channel: "hook", row: m })
				ingest(m)
			},
		},
		taskHistory: { updateTaskUsage: () => {} },
		getTask: () => ({ taskId: inputs.taskId }) as never,
		postStateToWebview: () => Promise.resolve(),
		setTurnPhase: ((phase: string, anchorTs: number, writerId?: string) => {
			const writer = String(writerId ?? "unknown-legacy-writer")
			phaseHistory.push({ phase, writer })
			tracker.setWithWriter(phase as never, anchorTs, { writerId: writer as never })
		}) as NonNullable<SdkSessionEventCoordinatorOptions["setTurnPhase"]>,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent,
		getElmCompletionAuthorityDecision: (sid?: string) => getElmAuthorityCompletionDecision(sid ?? currentSessionId),
		flushElmAuthorityForSession: (sid: string) => flushElmAuthorityForSession(sid),
		hasRunningBackgroundJobForOwner: () => inputs.runningBackgroundJobForOwner,
		getUnconsumedOwnedTerminalResultCount: () => unconsumedTerminalJobIds.length,
		getUnconsumedOwnedTerminalJobIds: () => unconsumedTerminalJobIds.slice(),
		getPendingPromptCount: () => ({ available: true as const, count: control.pendingPromptCount }),
		getActiveNotifyCount: () => control.activeNotifyJobIds.size,
		hasActiveNotify: (jobId: string) => control.activeNotifyJobIds.has(jobId),
		getLaunchedBackgroundJobIds: () => Array.from(control.activeNotifyJobIds),
		liveTools: () => ["submit_and_exit", "read_files", "run_commands", "command_status"],
	} as unknown as SdkSessionEventCoordinatorOptions)

	return {
		coordinator,
		tracker,
		translatorState,
		store,
		currentSessionId: () => currentSessionId,
		setSessionId: (s: string) => {
			currentSessionId = s
		},
		control,
		unconsumedTerminalJobIds,
		inputs,
		emissions,
		phaseHistory,
	}
}

const pendingPromptSubmittedEvent = (sessionId: string): CoreSessionEvent =>
	({ type: "pending_prompt_submitted", payload: { sessionId } }) as unknown as CoreSessionEvent

/** Execute ONE roster case against the production seam; return canonical line. */
async function runProductionCase(
	caseId: string,
	events: Ev[],
): Promise<{ canonical: string; commitTransitions: number; submissions: number; phaseHistory: Array<{ phase: string; writer: string }> }> {
	resetElmAuthorityForTests()
	setElmAuthorityProvider(REAL_KERNEL_PATH)
	const h = makeHarness(1, 1)
	const tsToId = new Map<number, number>()
	let submissions = 0
	let commitTransitions = 0
	let lastPhase = h.tracker.currentPhase
	// OBSERVATION MODEL: `completed` reports whether the production completion
	// COMMIT phase writer was observed for this case (a commit-decision proxy).
	// It is NOT the final phase value: a late turn-complete can rewrite the UI
	// phase afterwards (`session-event-turn-complete-resumable-straggler-preserve`)
	// without any duplicate commit or promotion.
	let completedReached = false

	const recordPhase = () => {
		if (h.tracker.currentPhase === "completed" && lastPhase !== "completed") commitTransitions += 1
		if (h.tracker.currentPhase === "completed") completedReached = true
		lastPhase = h.tracker.currentPhase
	}

	const submit = async (id: number, payload: number): Promise<void> => {
		submissions += 1
		const summary = REPORT[payload]
		if (summary === undefined) throw new Error(`unknown payload token ${payload}`)
		const before = new Set(h.store.filter(isCompletionShaped).map((r) => r.ts))
		h.translatorState.setStreamingToolContext("submit_and_exit", { summary })
		const toolCallId = `tc-${caseId}-${id}`
		await h.coordinator.handleSessionEvent(
			agentEvent(h.currentSessionId(), {
				type: "content_start",
				contentType: "tool",
				toolName: "submit_and_exit",
				toolCallId,
				input: { summary },
			}),
		)
		await h.coordinator.handleSessionEvent(
			agentEvent(h.currentSessionId(), {
				type: "content_end",
				contentType: "tool",
				toolName: "submit_and_exit",
				toolCallId,
				input: { summary },
			}),
		)
		const created = h.store.filter((r) => isCompletionShaped(r) && !before.has(r.ts))
		if (created.length !== 0) tsToId.set(created[created.length - 1]!.ts, id)
		recordPhase()
	}

	const endTurn = async (text: string): Promise<void> => {
		await h.coordinator.handleSessionEvent(
			agentEvent(h.currentSessionId(), { type: "done", reason: "completed", text, iterations: 1 }),
		)
		recordPhase()
	}

	for (const ev of events) {
		switch (ev.k) {
			case "submit":
				await submit(ev.id, ev.payload)
				break
			case "endTurn":
				await endTurn("Report (VCC-04B): turn end.")
				break
			case "continuation":
				await h.coordinator.handleSessionEvent(pendingPromptSubmittedEvent(h.currentSessionId()))
				await h.coordinator.handleSessionEvent(
					agentEvent(h.currentSessionId(), { type: "content_start", contentType: "text", text: "" }),
				)
				await h.coordinator.handleSessionEvent(
					agentEvent(h.currentSessionId(), {
						type: "content_end",
						contentType: "text",
						text: "Continuation: the background notification reported no new work; nothing further to do.",
					}),
				)
				break
			case "reevaluate":
				await h.coordinator.notifyAgentTurnDone(h.currentSessionId())
				recordPhase()
				break
			case "block":
				h.control.pendingPromptCount = ev.b ? 1 : 0
				break
			case "terminal":
				if (ev.b) h.unconsumedTerminalJobIds.push("cmd_vcc04b_terminal")
				else h.unconsumedTerminalJobIds.length = 0
				break
			case "owner": {
				h.setSessionId(`sess-${ev.session}`)
				h.inputs.taskId = `task-${ev.task}`
				while (h.translatorState.getMinter().epoch < ev.epoch) h.translatorState.getMinter().bumpEpoch()
				break
			}
			case "invalidate":
			case "revalidate":
			case "elm":
				throw new Error(`event ${ev.k} is model-only; case ${caseId} must not be executed on production`)
		}
	}



	const idOf = (ts: number | undefined): string => {
		if (ts === undefined) return "?"
		const id = tsToId.get(ts)
		return id === undefined ? "?" : String(id)
	}
	const payloadOf = (text: string | undefined): string => {
		if (text === undefined) return "?"
		const tok = TOKEN_OF_TEXT.get(text)
		return tok === undefined ? "?" : String(tok)
	}
	const cand = (row: ClineMessage | undefined): string => `${idOf(row?.ts)}:${payloadOf(row?.text)}`

	const internal = h.coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		deferredCompletionBarrier?: {
			sessionId: string
			taskId: string | undefined
			epoch: number
			completionAuthorityRow?: ClineMessage
		}
		supersededCompletionAuthorityRows?: ClineMessage[]
	}

	const promotionEmissions = h.emissions
		.filter((e) => e.channel === "hook" && e.row.isAuthoritativelyCompletedResult === true)
		.map((e) => `${idOf(e.row.ts)}:${payloadOf(e.row.text)}`)
		.join(";")

	const barrier = internal.deferredCompletionBarrier
	const barrierStr = barrier
		? `${barrier.sessionId.replace("sess-", "")}.${(barrier.taskId ?? "none").replace("task-", "")}.${barrier.epoch}`
		: "none"
	const heldStr = barrier ? cand(barrier.completionAuthorityRow) : "none"
	const turnStr = internal.pendingCompletionAuthorityRow ? cand(internal.pendingCompletionAuthorityRow) : "none"
	const sup = (internal.supersededCompletionAuthorityRows ?? []).map((r) => idOf(r.ts)).join(",")

	const canonical =
		`promotions=${promotionEmissions}|completed=${completedReached ? "true" : "false"}` +
		`|barrier=${barrierStr}|held=${heldStr}|turn=${turnStr}|superseded=${sup}`

	return { canonical, commitTransitions, submissions, phaseHistory: h.phaseHistory }
}

function runReference(): Map<string, string> {
	const proc = spawnSync("dafny", ["run", "--no-verify", "--target:py", HARNESS], {
		cwd: REPO,
		encoding: "utf8",
		timeout: 300_000,
	})
	if (proc.error) throw proc.error
	const out = `${proc.stdout ?? ""}`
	const map = new Map<string, string>()
	for (const line of out.split("\n")) {
		const trimmed = line.trim()
		if (trimmed.length === 0) continue
		const bar = trimmed.indexOf("|")
		if (bar < 0) continue
		const id = trimmed.slice(0, bar)
		if (!ROSTER.some((c) => c.caseId === id)) continue
		map.set(id, trimmed.slice(bar + 1))
	}
	return map
}

async function main(): Promise<number> {
	const reference = runReference()
	if (reference.size !== ROSTER.length) {
		console.error(`FATAL: reference harness produced ${reference.size}/${ROSTER.length} cases`)
		return 2
	}
	let mismatches = 0
	let compared = 0
	let totalCommitTransitions = 0
	let totalPromotionEmissions = 0
	for (const c of ROSTER) {
		const ref = reference.get(c.caseId)
		if (!c.productionReachable) {
			console.log(`EXCLUDED ${c.caseId} (model-only; no production authority) ref=${ref}`)
			continue
		}
		const prod = await runProductionCase(c.caseId, c.events)
		compared += 1
		totalCommitTransitions += prod.commitTransitions
		const promoPart = prod.canonical.split("|")[0]!.replace("promotions=", "")
		totalPromotionEmissions += promoPart.length === 0 ? 0 : promoPart.split(";").filter((s) => s.length > 0).length
		const ok = prod.canonical === ref
		if (!ok) mismatches += 1
		console.log(`${ok ? "MATCH" : "MISMATCH"} ${c.caseId}`)
		if (!ok) {
			console.log(`  reference = ${ref}`)
			console.log(`  production= ${prod.canonical}`)
			console.log(`  phaseHistory= ${JSON.stringify(prod.phaseHistory)}`)
		}
	}
	console.log("--- VCC04B_CORRESPONDENCE ---")
	console.log(`cases_compared=${compared} excluded=${ROSTER.length - compared} mismatches=${mismatches}`)
	console.log(`completed_phase_transition_proxy=${totalCommitTransitions}`)
	console.log(`authoritative_commit_events=NOT_OBSERVED`)
	console.log(`promotion_emissions=${totalPromotionEmissions}`)
	return mismatches === 0 ? 0 : 1
}

main().then(
	(code) => process.exit(code),
	(err) => {
		console.error(err)
		process.exit(2)
	},
)

