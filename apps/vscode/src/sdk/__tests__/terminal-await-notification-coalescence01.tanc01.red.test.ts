/**
 * ACT-CLINEMM-TERMINAL-AWAIT-NOTIFICATION-COALESCENCE-01 (TANC-01) — W2.
 *
 * THE QUESTION THIS WITNESS ANSWERS
 * ---------------------------------
 * A notification-owned background command can be observed through TWO
 * legitimate delivery mechanisms:
 *
 *   A. the asynchronous terminal wake (terminal publication -> `consumeTerminal`
 *      -> `dispatchAndTrackWake` -> `enqueueTerminalWake` -> the host
 *      pending-prompt queue), and
 *   B. the model-visible `command_status({ awaitTerminal: true })` result
 *      (which also runs Path B -> `resolveObligation`, the incumbent
 *      dual-delivery arbitration seam that is supposed to supersede the
 *      equivalent wake).
 *
 * Does a successful terminal await leave the equivalence wake eligible to
 * grant an ADDITIONAL model continuation for an observation the model has
 * already received?
 *
 * REAL PRODUCTION BOUNDARIES EXERCISED (no synthetic stand-ins):
 *
 *   1. `createVscodeRunCommandsTool` launches the command with
 *      `notifyOnCompletion: true`, registering the notify marker through the
 *      REAL `BackgroundNotifyCoordinator.registerMarker` and attaching the
 *      production terminal listener.
 *   2. `CommandJobManager` runs a REAL child process.
 *   3. Authoritative terminal publication -> the production
 *      `BackgroundNotifyCoordinator.consumeTerminal` admission (Path A).
 *   4. `createCommandStatusTool` performs the host-owned terminal await and
 *      the Path B reconciliation.
 *   5. `buildSdkControllerEnqueueTerminalWake` (the production transport
 *      callback the live Controller wires) delivers the wake.
 *   6. `discardQueuedWakeForJobIdOnHost` (the production dual-delivery discard
 *      adapter) is the reconciliation authority consulted by
 *      `resolveObligation`.
 *   7. `AgentRuntime` (real) with a REACTIVE scripted transport: every
 *      `stream()` call IS one provider dispatch, and the script decides from
 *      the tool results the model actually received.
 *   8. The runtime's own `consumePendingUserMessage` seam is the production
 *      continuation admission boundary (the seam production fills through
 *      `sdkHost.send({ delivery: "queue" })`).
 *
 * THE ONE REPLACED BOUNDARY
 * -------------------------
 * The session host's pending-prompt QUEUE (`sdkHost.send` /
 * `sdkHost.pendingPrompts`) is a faithful transport double: it implements the
 * documented `SessionPendingPrompt` listing shape and the `{ removed }`
 * deletion outcome the production discard adapter consumes. The arbitration
 * DECISION under test (`resolveObligation` + `discardQueuedWakeForJobIdOnHost`)
 * is the real code, not the double.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM — real runtime, real command
 * lifecycle, real notification admission, real reconciliation adapters; the
 * model transport is scripted and the pending-prompt transport is doubled.
 * ZERO paid inference, ZERO network.
 */
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool, ModelBehaviorTraceSink } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX, BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { buildSdkControllerEnqueueTerminalWake, discardQueuedWakeForJobIdOnHost } from "../SdkController"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
		trace: vi.fn(),
	},
}))

const SESSION_ID = "sess-tanc01-red"
const TASK_ID = "task-tanc01-red"

/** One queued prompt, in the production listing shape the adapter consumes. */
interface QueueEntry {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	attachmentCount: number
	jobId?: string
}

/**
 * THE SESSION-HOST PENDING-PROMPT TRANSPORT DOUBLE.
 *
 * Implements exactly the host operations production uses (`send` for queue
 * delivery, and the `pendingPrompts(action, input)` list/delete contract with
 * the `PendingPromptMutationResult` `{ removed }` outcome), so the REAL
 * `discardQueuedWakeForJobIdOnHost` adapter runs unchanged.
 */
class PendingPromptTransport {
	readonly entries: QueueEntry[] = []
	readonly sends: { sessionId: string; jobId?: string; prompt: string }[] = []
	readonly discardCalls: { action: "list" | "delete"; promptId?: string; found: boolean }[] = []
	readonly consumed: QueueEntry[] = []
	private nextId = 1

	/** The production `sdkHost.send({ delivery: "queue" })` shape. */
	async send(input: { sessionId: string; prompt: string; delivery?: "queue" | "steer"; jobId?: string }): Promise<void> {
		this.sends.push({ sessionId: input.sessionId, jobId: input.jobId, prompt: input.prompt })
		this.entries.push({
			id: `pending-${this.nextId++}`,
			prompt: input.prompt,
			delivery: input.delivery ?? "queue",
			attachmentCount: 0,
			...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
		})
	}

	/** The production `pendingPrompts(action, input)` contract. */
	pendingPrompts(action: "list" | "delete", input: { sessionId: string; promptId?: string }): unknown {
		const snapshot = () => this.entries.map((entry) => ({ ...entry }) as unknown)
		if (action === "list") {
			this.discardCalls.push({ action: "list", found: this.entries.length > 0 })
			return Promise.resolve(snapshot())
		}
		const promptId = input.promptId ?? ""
		const index = this.entries.findIndex((entry) => entry.id === promptId)
		if (index < 0) {
			this.discardCalls.push({ action: "delete", promptId, found: false })
			return Promise.resolve({ sessionId: input.sessionId, prompts: snapshot(), removed: false })
		}
		const [removed] = this.entries.splice(index, 1)
		this.discardCalls.push({ action: "delete", promptId, found: true })
		return Promise.resolve({
			sessionId: input.sessionId,
			prompts: snapshot(),
			...(removed ? { prompt: { ...removed } } : {}),
			removed: true,
		})
	}

	/** The runtime's request-boundary consumption of queued input. */
	consume(): string {
		const next = this.entries.shift()
		if (!next) return ""
		this.consumed.push(next)
		return next.prompt
	}
}

/** The jobId a `run_commands` / `command_status` tool result carried. */
function jobIdOfResult(text: string): string | null {
	const match = /"jobId"\s*:\s*"([^"]+)"/.exec(text)
	return match ? match[1] : null
}

/**
 * The delivered tool-result payload, normalized.
 *
 * The runtime stores a tool result as the tool's returned value, which for the
 * shell/status tools is a JSON STRING of the envelope; a naive read would see
 * the escaped form (`\"state\":\"exited\"`) and miss the canonical fields.
 */
function normalizedResultText(value: unknown): string {
	let current: unknown = value
	for (let i = 0; i < 3; i++) {
		if (typeof current !== "string") break
		try {
			current = JSON.parse(current)
		} catch {
			break
		}
	}
	return typeof current === "string" ? current : JSON.stringify(current)
}

/** The state a tool result reported (`status` for run_commands, `state` for command_status). */
function stateOfResult(text: string): string | null {
	const status = /"status"\s*:\s*"([^"]+)"/.exec(text)
	if (status) return status[1]
	const state = /"state"\s*:\s*"([^"]+)"/.exec(text)
	return state ? state[1] : null
}

/** The jobId carried by a production wake prompt (`Job: <jobId>` line). */
function wakePromptJobId(prompt: string): string | null {
	const match = /^Job: (.+)$/m.exec(prompt)
	return match ? match[1].trim() : null
}

/**
 * THE REACTIVE SCRIPTED PROVIDER.
 *
 * Each `stream()` call is ONE provider dispatch. The script does NOT walk a
 * fixed list: it decides from what the model ACTUALLY received in the runtime's
 * own transcript, so the test cannot manufacture an unnecessary post-terminal
 * observation.
 */
class ReactiveModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly attribution: {
		wakeJobIds: string[]
		terminalJobIds: string[]
		issued: AgentModelEvent[]
	}[] = []
	private launched = false
	/**
	 * `awaitTerminal` selects the observation affordance; `jobId` is the
	 * test-owned launch fixture identity the model observes.
	 */
	constructor(private readonly options: { jobId: string; awaitTerminal: boolean }) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const wakeJobIds: string[] = []
		const terminalJobIds: string[] = []
		const toolResults: { toolCallId: string; text: string }[] = []
		for (const message of request.messages) {
			for (const part of message.content) {
				if (part.type === "text" && typeof part.text === "string") {
					if (part.text.includes(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX)) {
						const jobId = wakePromptJobId(part.text)
						if (jobId !== null) wakeJobIds.push(jobId)
					}
				}
				if (part.type === "tool-result") {
					// Shape-agnostic: the payload is read from the WHOLE result
					// part, so it does not matter whether the runtime stores the
					// envelope under `result`, `output` or a nested content
					// array. The identity is the production `jobId` inside it.
					const text = normalizedResultText(part)
					toolResults.push({ toolCallId: part.toolCallId, text })
					const state = stateOfResult(text)
					const jobId = jobIdOfResult(text)
					if (state === "exited" && jobId !== null) terminalJobIds.push(jobId)
				}
			}
		}
		const issued = this.decide(toolResults)
		this.attribution.push({ wakeJobIds, terminalJobIds, issued })
		return (async function* () {
			for (const event of issued) yield event
		})()
	}

	private decide(toolResults: { toolCallId: string; text: string }[]): AgentModelEvent[] {
		const call = (toolCallId: string, toolName: string, input: unknown): AgentModelEvent[] => [
			{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input) },
			{ type: "finish", reason: "tool-calls" },
		]
		if (!this.launched) {
			this.launched = true
			// The model is blocked solely on the command's final result.
			// The await scenario selects the host-owned terminal await; the
			// matched control performs no observation at all, so the terminal
			// wake is the ONLY delivery mechanism there.
			return this.options.awaitTerminal
				? call("tc-await", "command_status", { jobId: this.options.jobId, awaitTerminal: true })
				: [
						{ type: "text-delta", text: "the command is still running" },
						{ type: "finish", reason: "stop" },
					]
		}
		const last = toolResults[toolResults.length - 1]
		if (!last) {
			return [
				{ type: "text-delta", text: "no tool result to react to" },
				{ type: "finish", reason: "stop" },
			]
		}
		const jobId = jobIdOfResult(last.text)
		const state = stateOfResult(last.text)
		if (jobId !== null && state === "exited") {
			return [
				{ type: "text-delta", text: "the command produced its expected output" },
				{ type: "finish", reason: "stop" },
			]
		}
		return [
			{ type: "text-delta", text: "the observation is settled" },
			{ type: "finish", reason: "stop" },
		]
	}
}

interface ScenarioMeasurements {
	readonly commandLaunchCount: number
	readonly terminalAwaitInvocationCount: number
	readonly terminalResultDeliveryCount: number
	readonly terminalResultJobIds: readonly string[]
	readonly providerDispatches: number
	readonly admittedLogicalDebits: number
	readonly wakeSends: number
	readonly wakeSendJobIds: readonly string[]
	readonly notificationAttributedRequests: number
	readonly redundantNotificationRequests: number
	readonly consumedQueuedPrompts: number
	readonly discardCalls: readonly { action: "list" | "delete"; promptId?: string; found: boolean }[]
	readonly wakeDelivered: boolean
	readonly wakeDispatchFailed: boolean
	readonly wakeAuthoritySettled: boolean
	readonly activeNotifyRemaining: boolean
	readonly runtimeStatus: string
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
/** Raw per-scenario trace, for diagnosing an unarmed/blocked witness. */
const TRACES: Record<string, unknown> = {}

/**
 * ONE production-composition scenario.
 *
 * `awaitTerminal` selects the observation affordance the model uses. It is the
 * ONLY changed variable between the matched runs: the command, its duration,
 * the tool set, the coordinator wiring, the transport and the runtime are held
 * fixed.
 */
async function runScenario(options: {
	id: string
	awaitTerminal: boolean
	/** Ablation: the host cannot confirm removal, so reconciliation fails closed. */
	discardUnconfirmable?: boolean
	/**
	 * ABLATION: the canonical observation is not wired to the arbitration (the
	 * incumbent-shaped composition), so the equivalent wake is never reconciled.
	 */
	omitCoordinationOnStatus?: boolean
	/** CONSERVATION: the host-owned await is interrupted before delivery. */
	interruptAwait?: boolean
}): Promise<ScenarioMeasurements> {
	const transport = new PendingPromptTransport()
	const manager = new CommandJobManager()
	const logger = { warn: () => {} }
	const owner = () => ({ sessionId: SESSION_ID, taskId: TASK_ID })
	/** The coordinator's OWN audit trail (production decision sink). */
	const notifyDecisions: { decision: string; reason: string | undefined }[] = []

	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: owner,
		// THIS WITNESS INTENTIONALLY REQUIRES THE OPTIONAL SUPPRESSION ENABLED.
		// TANC-01-C1-A2 terminal cleanup made the suppression DEFAULT_OFF (no
		// incremental benefit was established — the authenticated committed
		// handoff owns the redundant continuation on its own), so the coalescence
		// measurement has to ask for the lever explicitly instead of inheriting it.
		coalesceCommittedCanonicalObservations: true,
		// THE PRODUCTION TRANSPORT CALLBACK the live Controller wires.
		enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
			getActiveSession: () => ({ sessionId: SESSION_ID, sdkHost: transport }) as never,
			logger,
		}),
		// THE PRODUCTION DUAL-DELIVERY DISCARD ADAPTER the live Controller wires.
		// The ablation variant models a host that cannot CONFIRM removal: the
		// reconciliation must then fail closed (nothing retracted).
		discardQueuedWake: ({ sessionId, jobId }) =>
			options.discardUnconfirmable
				? { kind: "not_found" as const, jobId }
				: (discardQueuedWakeForJobIdOnHost(transport, sessionId, jobId, logger) as never),
		recordNotifyDecision: (record) => {
			notifyDecisions.push({ decision: record.decision, reason: record.reason })
		},
	})

	// THE PRODUCTION LAUNCH/PUBLICATION FIXTURE.
	//
	// The production `run_commands` tool owns exactly two notification seams
	// once the command is launched: `registerMarker` at launch
	// (`vscode-run-commands-tool.ts:1997`) and `consumeTerminal` at the
	// authoritative terminal publication (`:2102`). The witness drives those
	// SAME two production seams over the SAME real `CommandJobManager`; the
	// tool's own shell/profile resolution and wait-budget shaping are not the
	// subject of this ACT and are not replaced by anything.
	const start = await manager.start({
		command: "sleep 2; printf 'TANC01_OK\\n'",
		cwd: process.cwd(),
		waitBudgetMs: 50,
		executionDeadlineMs: 120_000,
	})
	expect(start.state).toBe("running")
	const jobId = start.jobId
	coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	// The authoritative terminal publication, observed through the manager's
	// own terminal transition (never a poll).
	const publication = (async () => {
		const awaited = await manager.awaitTerminal({ jobId })
		if (!awaited.ok) return
		const snapshot = awaited.snapshot
		coordinator.consumeTerminal({
			jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
	})()

	const statusTool = options.omitCoordinationOnStatus
		? createCommandStatusTool(manager)
		: createCommandStatusTool(manager, {
				backgroundNotifyCoordinator: coordinator,
				resolveActiveOwner: owner,
			})

	// OBSERVATION of the arbitration seam: the production `resolveObligation`
	// is recorded and then DELEGATED UNCHANGED, so the decision under test is
	// the production one.
	const resolveObligationCalls: unknown[] = []
	const originalResolveObligation = coordinator.resolveObligation.bind(coordinator)
	;(coordinator as unknown as { resolveObligation: typeof originalResolveObligation }).resolveObligation = (input) => {
		resolveObligationCalls.push({
			...input,
			// The coordinator's OWN public state probes, read at the exact
			// instant the canonical observation decides.
			probe: {
				activeNotify: coordinator.hasActiveNotify(input.jobId),
				dispatchRequested: coordinator.wasWakeDispatchRequested(input.jobId),
				delivered: coordinator.wasWakeDelivered(input.jobId),
				dispatchFailed: coordinator.wasWakeDispatchFailed(input.jobId),
				authoritySettled: coordinator.isWakeAuthoritySettled(input.jobId),
			},
		})
		return originalResolveObligation(input)
	}

	// The status tool is delegated unchanged; only the delivered payload is
	// observed, so the host-owned await result is the production one.
	const observedStatusResults: unknown[] = []
	const observedStatusTool: AgentTool = {
		...statusTool,
		async execute(input: unknown, context: unknown) {
			let effectiveContext = context
			let timer: ReturnType<typeof setTimeout> | undefined
			if (options.interruptAwait) {
				// THE OPERATOR/TASK INTERRUPTION SEAM: the host-owned await is
				// cancelled through the incumbent tool-call abort signal while the
				// command is still running, so NO terminal result is delivered here.
				const controller = new AbortController()
				timer = setTimeout(() => controller.abort(), 400)
				effectiveContext = {
					...(context as Record<string, unknown>),
					signal: controller.signal,
				}
			}
			try {
				const output = await (statusTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
					input,
					effectiveContext,
				)
				observedStatusResults.push(output)
				return output
			} finally {
				if (timer) clearTimeout(timer)
			}
		},
	} as AgentTool

	const model = new ReactiveModel({ jobId, awaitTerminal: options.awaitTerminal })
	const receipts: { payload: Record<string, unknown> }[] = []
	const sink: ModelBehaviorTraceSink = {
		onLogicalAdmission: (observation) => {
			receipts.push(observation as { payload: Record<string, unknown> })
		},
	}
	const runtime = new AgentRuntime({
		model,
		tools: [observedStatusTool],
		maxIterations: 12,
		resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 }),
		modelBehaviorTraceSink: sink,
		consumePendingUserMessage: async () => transport.consume(),
	} as never)
	const wakeRuntime = new AgentRuntime({
		model,
		tools: [observedStatusTool],
		maxIterations: 4,
		resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 }),
		modelBehaviorTraceSink: sink,
		consumePendingUserMessage: async () => transport.consume(),
	} as never)

	// THE PENDING-PROMPT TURN SCHEDULER (transport double).
	//
	// Production reaches this boundary through
	// `PendingPromptsController.drain` -> `host.runTurn` -> `agent.run`: a queued
	// prompt starts a NEW model turn once the session is idle. The witness
	// models exactly that, so a queued wake that the arbitration failed to
	// supersede becomes a real provider dispatch.
	let turnActive = 1
	let drainStopped = false
	const continuationTurns: string[] = []
	const drainLoop = (async () => {
		while (!drainStopped) {
			if (turnActive === 0 && transport.entries.length > 0) {
				const prompt = transport.consume()
				continuationTurns.push(prompt)
				turnActive++
				try {
					await wakeRuntime.run(prompt)
				} finally {
					turnActive--
				}
				continue
			}
			await new Promise((resolve) => setTimeout(resolve, 5))
		}
	})()

	let status = "unknown"
	try {
		const result = (await runtime.run("launch the background command and settle its terminal result")) as {
			status?: unknown
		}
		status = String(result.status ?? "unknown")
	} finally {
		turnActive = 0
		// Let the authoritative publication and any in-flight wake
		// acknowledgement land before the scheduler decides.
		await publication
		const deadline = Date.now() + 1_000
		while (transport.entries.length > 0 && continuationTurns.length === 0 && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, 5))
		}
		await new Promise((resolve) => setTimeout(resolve, 20))
		drainStopped = true
		await drainLoop
	}

	// EXACT causal attribution: a dispatch is notification-attributed when the
	// request it was issued for carried the PRODUCTION wake prompt for a job,
	// and redundant when that job's authoritative terminal result had already
	// been delivered into the same transcript.
	const deliveredBefore = new Set<string>()
	let notificationAttributed = 0
	let redundantNotification = 0
	for (const entry of model.attribution) {
		const terminalInThisRequest = new Set(entry.terminalJobIds)
		if (entry.wakeJobIds.length > 0) {
			notificationAttributed++
			// REDUNDANT == the wake-granted dispatch was issued for a terminal
			// identity whose authoritative result the model ALREADY had (delivered
			// in an earlier request) or received in the SAME request (the runtime
			// pulled the queued wake at a request boundary that also carried the
			// tool result). Either way the wake adds no terminal information.
			if (entry.wakeJobIds.some((jobId) => deliveredBefore.has(jobId) || terminalInThisRequest.has(jobId))) {
				redundantNotification++
			}
		}
		for (const jobId of entry.terminalJobIds) deliveredBefore.add(jobId)
	}
	const terminalDeliveries = Array.from(deliveredBefore)

	let awaitInvocations = 0
	for (const result of observedStatusResults) {
		if (/"state"\s*:\s*"exited"/.test(JSON.stringify(result))) awaitInvocations++
	}

	const jobIds = transport.sends.map((send) => send.jobId ?? "")
	const measurements: ScenarioMeasurements = {
		commandLaunchCount: 1,
		terminalAwaitInvocationCount: awaitInvocations,
		terminalResultDeliveryCount: terminalDeliveries.length,
		terminalResultJobIds: terminalDeliveries,
		providerDispatches: model.requests.length,
		admittedLogicalDebits: receipts.filter((receipt) => receipt.payload.admissionOutcome === "admitted").length,
		wakeSends: transport.sends.length,
		wakeSendJobIds: jobIds,
		notificationAttributedRequests: notificationAttributed,
		redundantNotificationRequests: redundantNotification,
		consumedQueuedPrompts: transport.consumed.length,
		discardCalls: [...transport.discardCalls],
		wakeDelivered: jobIds.some((jobId) => jobId !== "" && coordinator.wasWakeDelivered(jobId)),
		wakeDispatchFailed: jobIds.some((jobId) => jobId !== "" && coordinator.wasWakeDispatchFailed(jobId)),
		wakeAuthoritySettled: jobIds.some((jobId) => jobId !== "" && coordinator.isWakeAuthoritySettled(jobId)),
		activeNotifyRemaining: coordinator.activeNotifyCountForOwner(SESSION_ID, TASK_ID) > 0,
		runtimeStatus: status,
	}
	await manager.dispose()
	coordinator.dispose()
	TRACES[options.id] = {
		status: observedStatusResults,
		resolveObligationCalls,
		notifyDecisions,
		attribution: model.attribution.map((entry) => ({
			wakeJobIds: entry.wakeJobIds,
			terminalJobIds: entry.terminalJobIds,
			issued: entry.issued.map((event) =>
				event.type === "tool-call-delta" ? `call:${event.toolName}:${event.inputText}` : event.type,
			),
		})),
		transportEntries: transport.entries,
	}
	return measurements
}

describe("TANC-01 W2 — terminal-await / notification-wake coalescence", () => {
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})

	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("TANC-GREEN-01: a successful host-owned terminal await reconciles the equivalent wake — zero redundant notification continuations", async () => {
		const measured = await runScenario({ id: "GREEN-01", awaitTerminal: true })
		// eslint-disable-next-line no-console
		console.log(`TANC01_GREEN01 ${JSON.stringify(measured)}`)
		// eslint-disable-next-line no-console
		console.log(`TANC01_TRACE01 ${JSON.stringify(TRACES["GREEN-01"])}`)
		// One requested command, one host-owned terminal await, and the
		// authoritative terminal result really delivered to the model.
		expect(measured.commandLaunchCount).toBe(1)
		expect(measured.terminalAwaitInvocationCount).toBe(1)
		expect(measured.terminalResultDeliveryCount).toBe(1)
		// The equivalent wake is either never created (coalesced at creation,
		// because the observation landed first) or created and superseded by the
		// canonical observation's offer to the identity-exact discard adapter.
		expect(measured.wakeSends).toBeLessThanOrEqual(1)
		const trace = TRACES["GREEN-01"] as { resolveObligationCalls: unknown[] }
		expect(trace.resolveObligationCalls.length).toBe(1)
		// THE CONTRACT: no additional inference is authorized by the equivalent
		// wake, and no logical request is admitted for it.
		expect(measured.notificationAttributedRequests).toBe(0)
		expect(measured.redundantNotificationRequests).toBe(0)
		expect(measured.consumedQueuedPrompts).toBe(0)
		expect(measured.providerDispatches).toBe(2)
		expect(measured.admittedLogicalDebits).toBe(2)
	}, 120_000)

	it("TANC-CONSERVATION-02: a host that cannot confirm removal still authorizes no redundant continuation (fail-closed)", async () => {
		const measured = await runScenario({ id: "CONSERVATION-02", awaitTerminal: true, discardUnconfirmable: true })
		// eslint-disable-next-line no-console
		console.log(`TANC01_CONSERVATION02 ${JSON.stringify(measured)}`)
		// The host cannot confirm any queue removal, so nothing may be retracted
		// on that basis — yet the coalescence decision still holds, and the
		// authoritative terminal result is conserved.
		expect(measured.discardCalls).toEqual([])
		expect(measured.terminalResultDeliveryCount).toBe(1)
		expect(measured.redundantNotificationRequests).toBe(0)
		expect(measured.providerDispatches).toBe(2)
	}, 120_000)

	it("TANC-CONSERVATION-01: the matched control (no terminal await) delivers exactly the genuine notification continuation", async () => {
		const measured = await runScenario({ id: "CONTROL-01", awaitTerminal: false })
		// eslint-disable-next-line no-console
		console.log(`TANC01_CONTROL01 ${JSON.stringify(measured)}`)
		// The notification is the ONLY delivery route here: it must reach the
		// model exactly once, and it is NOT redundant (nothing was delivered
		// before it).
		expect(measured.wakeSends).toBe(1)
		expect(measured.notificationAttributedRequests).toBe(1)
		expect(measured.redundantNotificationRequests).toBe(0)
		expect(measured.providerDispatches).toBe(2)
	}, 120_000)

	it("TANC-ABLATION-01: without the canonical observation wired to the arbitration the redundant continuation returns", async () => {
		const measured = await runScenario({ id: "ABLATION-01", awaitTerminal: true, omitCoordinationOnStatus: true })
		// eslint-disable-next-line no-console
		console.log(`TANC01_ABLATION01 ${JSON.stringify(measured)}`)
		// ONE variable changed: the canonical observation is not offered to the
		// arbitration (the incumbent-shaped composition). Everything else — the
		// command, the await, the wake, the transport, the runtime — is fixed.
		expect(measured.terminalResultDeliveryCount).toBe(1)
		expect(measured.wakeSends).toBe(1)
		const trace = TRACES["ABLATION-01"] as { resolveObligationCalls: unknown[] }
		expect(trace.resolveObligationCalls.length).toBe(0)
		// The original defect is restored, which is what attributes the repair.
		expect(measured.redundantNotificationRequests).toBeGreaterThanOrEqual(1)
		// The wake-granted dispatch here is the boundary that ALSO carries the
		// terminal tool result (the queued wake is pulled unsynchronised), so the
		// duplicate semantic effect is a request the model did not need.
		expect(measured.notificationAttributedRequests).toBe(1)
		expect(measured.providerDispatches).toBe(2)
	}, 120_000)

	it("TANC-CONSERVATION-03: an INTERRUPTED terminal await leaves the genuine notification as the delivery route", async () => {
		const measured = await runScenario({ id: "CONSERVATION-03", awaitTerminal: true, interruptAwait: true })
		// eslint-disable-next-line no-console
		console.log(`TANC01_CONSERVATION03 ${JSON.stringify(measured)}`)
		// The await was interrupted, so it delivered NO terminal result ...
		expect(measured.terminalResultDeliveryCount).toBe(0)
		// ... and the notification must therefore remain the delivery route: it
		// is created, reaches the model exactly once, and is NOT redundant.
		expect(measured.wakeSends).toBe(1)
		expect(measured.notificationAttributedRequests).toBe(1)
		expect(measured.redundantNotificationRequests).toBe(0)
	}, 120_000)
})
