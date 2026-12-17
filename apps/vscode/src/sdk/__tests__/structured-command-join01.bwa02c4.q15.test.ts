/**
 * ACT-CLINEMM-VTK-BWA-02-C4 — C4-01 / Q15: TERMINAL AUTHORITY QUALIFICATION.
 *
 * The PRODUCTION composition is exercised end to end:
 *
 *   applyDogfoodFeatureActivationProfile(dogfood)
 *     -> resolveStructuredCommandJoinMode("backgroundExec")  == "join"
 *     -> createVscodeExtraTools(...)  (the REAL production builder)
 *     -> run_commands tool (join mode wired by the builder)
 *     -> REAL CommandJobManager (controlled supervisor + controlled soft budget)
 *     -> REAL BackgroundNotifyCoordinator with the PRODUCTION-SELECTED terminal-fact
 *        consumption authority (NO `consumeTerminalAuthority` override: the default
 *        compiled Elm `background-notify-authority` kernel reached through
 *        `defaultElmAuthority`) and the PRODUCTION continuation consumer
 *        (`buildSdkControllerEnqueueTerminalWake` -> active session `sdkHost.send`)
 *     -> REAL AgentRuntime + scripted model transport (each stream() = one dispatch)
 *
 * Two independent managed jobs are admitted through the SAME production tool:
 *
 *   J — an ordinary invocation (joined by the dogfood profile)  -> NON-NOTIFY
 *   K — an explicitly detached invocation (notifyOnCompletion)  -> NOTIFY
 *
 * K terminalizes FIRST (a competing wake while J is still pending), then J
 * terminalizes. Every authority counter below counts a REAL production
 * authority event (a terminal-fact consumption decision fed to the coordinator's
 * terminal-consumption authority, a wake actually handed to the host transport,
 * a provider dispatch actually issued by the runtime) — never a UI callback and
 * never a Promise settlement.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real runtime + real builder + real manager +
 * real coordinator authority; scripted model transport and controlled
 * supervisor). NOT a live model run.
 */
import { AgentRuntime } from "@cline/agents"
import type { SupervisableShellProcess } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundNotifyCoordinator, type NotifyDecisionRecord } from "../background-notify-coordinator"
import type { ActiveSession } from "../cline-session-factory"
import { CommandJobManager } from "../command-job-manager"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveStructuredCommandJoinMode,
} from "../dogfood-feature-activation"
import { buildSdkControllerEnqueueTerminalWake } from "../SdkController"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@/services/telemetry", () => ({
	TerminalUserInteractionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	resetDogfoodFeatureActivationProfile()
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

let c4PidCounter = 995000

interface FakeHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	stdout: string
}

function fakeSupervisor(): FakeHandle {
	const pid = ++c4PidCounter
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = (code) => resolve({ exitCode: code, signal: null })
	})
	const handle: FakeHandle = {
		resolveExit,
		stdout: "",
		supervisor: Object.freeze({
			exit: exitPromise as unknown as Promise<never>,
			pid,
			pgid: pid,
			killTree: async () => {},
			terminateTree: async () => {
				resolveExit(0)
				return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
			},
			stdoutSnapshot: () => ({ text: handle.stdout, totalChars: handle.stdout.length, dropped: false }),
			stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		}),
	}
	return handle
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("BWA02C4_Q15: no scripted provider step available")
		const events = step()
		return (async function* () {
			for await (const event of events) yield event
		})()
	}
}

function runCommandsStep(input: Record<string, unknown>): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: "tc-run-c4",
			toolName: "run_commands",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

const finishStep: () => AgentModelEvent[] = () => [
	{ type: "text-delta", text: "done" },
	{ type: "finish", reason: "stop" },
]

const MANAGERS: CommandJobManager[] = []
const COORDINATORS: BackgroundNotifyCoordinator[] = []
afterEach(async () => {
	for (const manager of MANAGERS.splice(0)) {
		try {
			await manager.dispose()
		} catch {
			// best-effort cleanup of the test-created managers
		}
	}
	for (const coordinator of COORDINATORS.splice(0)) {
		try {
			coordinator.dispose()
		} catch {
			// best-effort cleanup of the test-created coordinators
		}
	}
})

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitFor(predicate: () => boolean, what: string, attempts = 1000): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`BWA02C4_Q15: timed out waiting for ${what}`)
}

function toolResultText(request: AgentModelRequest): string {
	const parts: string[] = []
	for (const message of request.messages) {
		for (const part of message.content ?? []) {
			if ((part as { type?: string }).type === "tool-result") {
				parts.push(JSON.stringify(part))
			}
		}
	}
	return parts.join("\n")
}

function entryRaw(result: unknown): string {
	const arr = Array.isArray(result) ? result : [result]
	const entry = (arr[0] ?? {}) as { result?: string; error?: string }
	return [entry.result, entry.error].filter((v): v is string => typeof v === "string" && v.length > 0).join("\n")
}

function jobIdOf(raw: string): string | undefined {
	try {
		const parsed = JSON.parse(raw) as { jobId?: unknown }
		if (typeof parsed.jobId === "string") return parsed.jobId
	} catch {
		// not a JSON envelope — fall through to the terminal identity line
	}
	const match = raw.match(/\[command-job-id\] (cmd_[A-Za-z0-9_]+)/)
	return match?.[1]
}

/**
 * The coordinator's terminal-fact CONSUME decision vocabulary
 * (`ConsumeTerminalDecision["kind"]`). A record in this class is emitted by
 * `consumeTerminal` for an authority decision; wake-dispatch records
 * (`WakeDispatchDecision`) are excluded so the counters below measure
 * consumption-authority decisions only.
 */
const CONSUME_DECISION_KINDS: ReadonlySet<string> = new Set([
	"drained",
	"held",
	"no_marker",
	"owner_mismatch",
	"containment_no_wake",
])

interface ComposedArm {
	manager: CommandJobManager
	coordinator: BackgroundNotifyCoordinator
	runTool: AgentTool
	scripted: ScriptedModel
	spawned: FakeHandle[]
	runObservations: string[]
	/**
	 * REAL terminal-fact consumption decisions from the PRODUCTION-SELECTED
	 * consumption authority. The coordinator's `consumeTerminalAuthority`
	 * option is NOT overridden, so the authority that runs is the production
	 * default — the compiled Elm `background-notify-authority` kernel reached
	 * through `defaultElmAuthority` (`invokeElmForConsumeDecision`). These
	 * records are read from the coordinator's own `recordNotifyDecision`
	 * audit sink (the same sink production wires).
	 */
	consumptionAuthorityEvents: Array<{ jobId: string; decision: string; reason: string | undefined }>
	/**
	 * REAL wakes accepted by the PRODUCTION continuation consumer
	 * (`buildSdkControllerEnqueueTerminalWake`): the wake the production
	 * closure hands to the active session's `sdkHost.send({ delivery:
	 * "queue" })` transport. The transport double stands at the session-host
	 * boundary and only RECORDS the input; it decides nothing about the wake.
	 */
	wakeTransportEvents: Array<{
		sessionId: string
		prompt: string
		jobId: string | undefined
		delivery: string | undefined
	}>
	runPromise: Promise<unknown>
}

const OWNER = { sessionId: "sess-bwa02c4-q15", taskId: "task-bwa02c4-q15" }

/**
 * Build the composed arm through the REAL production builder with the dogfood
 * profile resolved join mode. The manager's own `maxWaitBudgetMs` (50 ms) clamps
 * the builder's default soft wait budget so the composition crosses the soft
 * budget deterministically; the builder's OWN wiring (join mode, coordinator,
 * owner resolution, deadline ceiling) is what is under test.
 */
async function makeComposedArm(steps: Array<() => AgentModelEvent[]>): Promise<ComposedArm> {
	const state = applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
	expect(state.structuredCommandJoin, "dogfood profile resolves the join capability ON").toBe(true)
	const backgroundJoinMode = resolveStructuredCommandJoinMode("backgroundExec")
	expect(backgroundJoinMode, "dogfood + backgroundExec resolves the production join mode").toBe("join")

	const spawned: FakeHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 50,
		maxExecutionDeadlineMs: 60_000,
		spawnFactory: () => {
			const handle = fakeSupervisor()
			spawned.push(handle)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)

	const consumptionAuthorityEvents: ComposedArm["consumptionAuthorityEvents"] = []
	const wakeTransportEvents: ComposedArm["wakeTransportEvents"] = []

	// THE PRODUCTION CONTINUATION CONSUMER. `enqueueTerminalWake` is the exact
	// factory the production `SdkController` constructor calls: it resolves the
	// active session and forwards the wake to the session host's queued-prompt
	// transport (`sdkHost.send({ delivery: "queue", jobId })`), returning the
	// ack the coordinator's wake-authority tracker consumes. The `sdkHost`
	// double stands at the session-host boundary and only RECORDS the transport
	// input — the closure itself produces the delivery verdict from the send's
	// settlement, and a `sessionId` mismatch would return `session_gone`
	// instead (the production ownership contract).
	const activeSession = {
		sessionId: OWNER.sessionId,
		sdkHost: {
			send: async (input: { sessionId: string; prompt: string; delivery?: string; jobId?: string }): Promise<undefined> => {
				wakeTransportEvents.push({
					sessionId: input.sessionId,
					prompt: input.prompt,
					jobId: input.jobId,
					delivery: input.delivery,
				})
				return undefined
			},
		},
	} as unknown as ActiveSession

	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
			getActiveSession: () => activeSession,
			logger: { warn: () => {} },
		}),
		now: () => Date.now(),
		// NO `consumeTerminalAuthority` override: the PRODUCTION-SELECTED
		// consumption authority — the compiled Elm `background-notify-authority`
		// kernel reached through `defaultElmAuthority`
		// (`invokeElmForConsumeDecision`) — decides every terminal fact. The
		// `recordNotifyDecision` sink is the production audit seam; it only
		// observes what that authority decided.
		recordNotifyDecision: (record: NotifyDecisionRecord) => {
			if (CONSUME_DECISION_KINDS.has(record.decision)) {
				consumptionAuthorityEvents.push({
					jobId: record.jobId,
					decision: record.decision,
					reason: record.reason,
				})
			}
		},
	})
	COORDINATORS.push(coordinator)

	const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02-C4 Q15 witness")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		backgroundJoinMode,
		commandJobManager: manager,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => OWNER,
	})
	const runRaw = tools.find((t) => t.name === "run_commands") as unknown as AgentTool
	expect(runRaw, "the production builder supplies the run_commands tool").toBeTruthy()
	const statusRaw = tools.find((t) => t.name === "command_status") as unknown as AgentTool

	const runObservations: string[] = []
	const observedRun: AgentTool = {
		...runRaw,
		async execute(input: unknown, context: unknown) {
			const output = await (runRaw.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(input, context)
			runObservations.push(entryRaw(output))
			return output
		},
	} as AgentTool

	const scripted = new ScriptedModel(steps)
	const runtimeTools = statusRaw ? [observedRun, statusRaw] : [observedRun]
	const runtime = new AgentRuntime({
		model: scripted,
		tools: runtimeTools,
		maxIterations: 8,
	} as never)

	return {
		manager,
		coordinator,
		runTool: observedRun,
		scripted,
		spawned,
		runObservations,
		consumptionAuthorityEvents,
		wakeTransportEvents,
		runPromise: runtime.run("launch the managed probe and report"),
	}
}

describe("ACT-CLINEMM-VTK-BWA-02-C4 — C4-01/Q15 production terminal authority composition", () => {
	it("Q15: dogfood join J (pending) + detached K settle out of order with a competing wake: no premature J dispatch, one consumption/publication, no duplicate wake, K identity conserved", async () => {
		const arm = await makeComposedArm([runCommandsStep({ commands: ["echo c4-join-j"] }), finishStep])
		const ctx = { agentId: "test-agent", conversationId: "conv-bwa02c4", iteration: 1 } as never

		// --- J: the joined invocation, dispatched by the runtime (dispatch #1).
		await waitFor(() => arm.spawned.length >= 1, "the joined job J to launch")
		const jHandle = arm.spawned[0]
		if (!jHandle) throw new Error("expected the joined job J to spawn one supervisor")
		await waitFor(() => arm.manager.getActiveJobIds().length >= 1, "J to be an active managed job")
		const jJobId = arm.manager.getActiveJobIds()[0]
		if (typeof jJobId !== "string") throw new Error("expected J to carry a managed job identity")
		expect(arm.scripted.requests.length, "J launched from the first provider dispatch").toBe(1)

		// --- K: an independent detached invocation through the SAME production tool.
		const kResult = await arm.runTool.execute({ commands: ["echo c4-detached-k"], notifyOnCompletion: true } as never, ctx)
		const kRaw = entryRaw(kResult)
		expect(kRaw, "detached K returns the incumbent running envelope").toContain('"status":"running"')
		const kJobId = jobIdOf(kRaw)
		expect(kJobId, "detached K carries its own managed job identity").toBeTruthy()
		expect(kJobId, "K identity is distinct from J").not.toBe(jJobId)
		await waitFor(() => arm.spawned.length >= 2, "the detached job K to launch")
		const kHandle = arm.spawned[1]
		if (!kHandle) throw new Error("expected the detached job K to spawn one supervisor")

		// --- J is still pending: the join owns its terminal outcome, so the
		//     joined tool call has NOT published anything and the runtime has
		//     dispatched NO second provider request.
		await sleep(150)
		expect(arm.scripted.requests.length, "no provider dispatch while J is pending").toBe(1)
		expect(
			arm.runObservations.filter((o) => o.includes("c4-join-j")).length,
			"the joined publication has not happened yet",
		).toBe(0)

		// --- Competing wake: K terminalizes FIRST while J is still pending.
		kHandle.stdout = "c4-k-done\n"
		kHandle.resolveExit(0)
		await waitFor(
			() => arm.wakeTransportEvents.some((w) => w.jobId === kJobId),
			"K's terminal wake to reach the host wake transport",
		)
		await sleep(100)

		// The competing wake MUST NOT dispatch a provider request while the
		// joined invocation is still pending, and must not touch J.
		expect(arm.scripted.requests.length, "competing K wake does not dispatch a provider request").toBe(1)
		expect(
			arm.consumptionAuthorityEvents.filter((e) => e.jobId === jJobId).length,
			"no terminal-fact consumption for J before J is terminal",
		).toBe(0)
		expect(arm.wakeTransportEvents.filter((w) => w.jobId === jJobId).length, "no wake is fabricated for the joined J").toBe(0)
		expect(arm.spawned.length, "no relaunch while J is pending and K settled").toBe(2)

		// --- J terminalizes: exactly ONE correlated terminal continuation.
		jHandle.stdout = "c4-j-done\n"
		jHandle.resolveExit(0)
		await waitFor(() => arm.scripted.requests.length >= 2, "the single authorized J continuation")
		await arm.runPromise

		expect(arm.scripted.requests.length, "exactly one authorized continuation after the join").toBe(2)
		expect(toolResultText(arm.scripted.requests[1]), "the continuation consumes J's own terminal output").toContain(
			"c4-j-done",
		)
		expect(
			toolResultText(arm.scripted.requests[1]),
			"the continuation is the joined terminal result, not a running envelope",
		).not.toContain('"status":"running"')

		const jPublications = arm.runObservations.filter((o) => o.includes("c4-j-done"))
		expect(jPublications.length, "exactly one J terminal-fact publication").toBe(1)
		expect(arm.spawned.length, "one launch per job; no relaunch").toBe(2)

		// --- Counted REAL authority events.
		expect(
			arm.consumptionAuthorityEvents.filter((e) => e.jobId === kJobId).length,
			"exactly one terminal-fact consumption decision for the detached K",
		).toBe(1)
		expect(
			arm.consumptionAuthorityEvents.filter((e) => e.jobId === jJobId).length,
			"the joined J's terminal fact is NOT routed through the detached notify authority",
		).toBe(0)
		const kWakes = arm.wakeTransportEvents.filter((w) => w.jobId === kJobId)
		expect(kWakes.length, "exactly one wake handed to the host transport for K (no duplicate wake)").toBe(1)
		expect(arm.wakeTransportEvents.length, "no wake beyond the single K wake").toBe(1)

		// --- K identity / authority conserved.
		const kStatus = await arm.manager.status({ jobId: String(kJobId), waitMs: 0 })
		expect(kStatus.ok, "K remains reachable at the manager").toBe(true)
		if (kStatus.ok) {
			expect(kStatus.snapshot.state, "K settled truthfully as exited").toBe("exited")
			expect(kStatus.snapshot.exitCode).toBe(0)
			expect(String(kStatus.snapshot.stdout)).toContain("c4-k-done")
		}
		expect(arm.coordinator.wasWakeDelivered(String(kJobId)), "K's wake authority is truthfully settled").toBe(true)
		expect(arm.coordinator.isWakeAuthoritySettled(String(kJobId)), "K's wake authority is closed").toBe(true)
		expect(arm.coordinator.wasWakeDelivered(jJobId), "no wake authority was invented for J").toBe(false)

		// --- Truthful task-completion blocker / settlement.
		const activeNotify = arm.coordinator.activeNotifyCountForOwner(OWNER.sessionId, OWNER.taskId)
		const unconsumed = arm.coordinator.unconsumedTerminalCountForOwner(OWNER.sessionId, OWNER.taskId)
		expect(activeNotify, "no outstanding notify obligation remains after K settles").toBe(0)
		expect(unconsumed, "no unconsumed owned terminal obligation is left behind").toBe(0)
	})
})
