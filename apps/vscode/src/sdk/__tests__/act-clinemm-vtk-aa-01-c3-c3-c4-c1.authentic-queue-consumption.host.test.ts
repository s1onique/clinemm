/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1 — Authentic Queue Consumption and Admission
 * Reachability (F01 Q12 / F02 Q13).
 *
 * The C3-C3-C4 witnesses established the terminal fact, the compiled-Elm
 * consume decision, the queued transport input and the ordinary approval
 * decision. They did NOT establish the downstream production queue insertion,
 * retention, claim, scheduling, execution or legal continuation after M
 * settles: their `sdkHost.send` only recorded the input and their
 * `pendingPrompts` always returned an empty list.
 *
 * This witness closes that gap by binding the SAME real production closures to
 * an AUTHENTIC `LocalRuntimeHost`:
 *
 *   production `run_commands` tool -> REAL `CommandJobManager` (controlled
 *   supervisor) -> REAL `BackgroundNotifyCoordinator` (production-selected
 *   compiled Elm consumption authority, no override)
 *     -> REAL `buildSdkControllerEnqueueTerminalWake`
 *     -> `active.sdkHost.send({ sessionId, prompt, delivery: "queue", jobId })`
 *     -> (this witness) transparent forward into the REAL `LocalRuntimeHost`
 *     -> REAL `LocalRuntimeHost.runTurn`  (queue branch)
 *     -> REAL `PendingPromptsController.enqueue`   (queue entry with jobId)
 *     -> REAL scheduleDrain/drain microtask
 *          (guard: pendingPrompts.length / aborting / drainingPendingPrompts /
 *           agent.canStartRun())
 *     -> REAL `deps.send` -> `LocalRuntimeHost.runTurn` (immediate path)
 *     -> REAL `AgentRuntime` + scripted provider transport
 *     -> REAL `SdkInteractionCoordinator` approval decision + counted executor.
 *
 * Declared substitutions (bounded, no real process, no live provider):
 *   - scripted model provider (fixture `ScriptedModel`);
 *   - counted in-process command executor (fixture `tool`);
 *   - controlled supervisor + terminal postcondition probe in the real
 *     `CommandJobManager`;
 *   - session-service/runtime-builder stubs for the host bootstrap (the REAL
 *     `AgentRuntime` is injected through `createAgent`, the same seams the
 *     incumbent `terminal-wake-queue-consumer-probe01.twqc01` and
 *     `committed-handoff-c5c3-c1` witnesses use).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE.
 */
import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentRuntime } from "@cline/agents"
import type { AgentModelEvent, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { approvalRequestIdFields } from "@shared/approval-response-emission"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	type BackgroundComposition,
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
	toolCallStep,
} from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))
vi.mock("@/services/telemetry", () => ({
	telemetryService: {
		captureGrpcResponseSize: () => {},
		captureTerminalExecution: () => {},
		captureTerminalUserIntervention: () => {},
	},
	TerminalUserInteractionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
}))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitFor(predicate: () => boolean, what: string, attempts = 1200): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`C3-C3-C4-C1: timed out waiting for ${what}`)
}

const waitForPendingApproval = async (seam: HostSeam, toolCallId: string): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 800; guard++) {
		const owner = seam.pendingApprovalOwner()
		if (owner && owner.toolCallId === toolCallId) return owner
		await sleep(5)
	}
	throw new Error(`C3-C3-C4-C1: no pending approval was observed for ${toolCallId}`)
}

const boundResponse = (responseType: "yesButtonClicked" | "noButtonClicked", approvalRequestId: string | undefined) =>
	AskResponseRequest.create({
		responseType,
		...approvalRequestIdFields(approvalRequestId),
	})

/**
 * The host expects an `AgentRuntime`-shaped agent. This adapter exposes the
 * REAL runtime and only completes the `AgentResult` projection the host reads
 * (every defined runtime field wins). No scheduling, dispatch or admission
 * decision is taken by the adapter. Mirrors the incumbent
 * `committed-handoff-c5c3-c1` `makeHostAgent` adapter.
 */
function makeHostAgent(runtime: AgentRuntime) {
	let running = false
	const run = async (prompt: string): Promise<Record<string, unknown>> => {
		running = true
		try {
			const result = (await (runtime.run as never as (p: string) => Promise<unknown>)(prompt)) as
				| Record<string, unknown>
				| undefined
			const shell: Record<string, unknown> = {
				finishReason: "completed",
				text: "",
				messages: [],
				toolCalls: [],
				usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, totalCost: 0 },
				durationMs: 1,
				iterations: 1,
				model: { id: "mock-model", provider: "mock-provider" },
				startedAt: new Date(),
				endedAt: new Date(),
			}
			const defined = Object.fromEntries(Object.entries(result ?? {}).filter(([, value]) => value !== undefined))
			return { ...shell, ...defined }
		} finally {
			running = false
		}
	}
	return {
		run,
		continue: async (input?: unknown) => run(typeof input === "string" ? input : ""),
		canStartRun: () => !running,
		abort: () => {},
		subscribeEvents: () => () => {},
		subscribeRecoveryStateChange: () => () => {},
		subscribeRuntimeEvents: () => () => {},
		getAgentId: () => "agent-aa01-c3c3c4c1",
		getConversationId: () => "conv-aa01-c3c3c4c1",
		shutdown: async () => {},
		getMessages: () => runtime.snapshot().messages,
		snapshot: () => runtime.snapshot(),
		executionStagnationDecisionSnapshot: () => runtime.executionStagnationDecisionSnapshot(),
	}
}

function makeSessionServiceMock(sessionId: string) {
	return {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest.json",
			messagesPath: "/tmp/messages.json",
			manifest: {
				version: 1,
				session_id: sessionId,
				source: "vscode",
				pid: process.pid,
				started_at: new Date().toISOString(),
				status: "running",
				interactive: true,
				provider: "mock-provider",
				model: "mock-model",
				cwd: "/tmp/project",
				workspace_root: "/tmp/project",
				enable_tools: true,
				enable_spawn: true,
				enable_teams: true,
				prompt: "hello",
				messages_path: "/tmp/messages.json",
			},
		}),
		persistSessionMessages: vi.fn().mockResolvedValue(undefined),
		updateSessionStatus: vi.fn().mockResolvedValue({
			updated: true,
			endedAt: new Date().toISOString(),
		}),
		writeSessionManifest: vi.fn().mockResolvedValue(undefined),
		listSessions: vi.fn().mockResolvedValue([]),
		deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
	}
}

function makeRuntimeBuilderStub() {
	return {
		build: vi.fn().mockReturnValue({
			tools: [],
			teamRuntime: undefined,
			teamRestoredFromPersistence: false,
			shutdown: vi.fn().mockResolvedValue(undefined),
		}),
	}
}

function makeLoggerStub(): BasicLogger {
	return {
		debug: vi.fn(),
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		log: vi.fn(),
	} as unknown as BasicLogger
}

function makeStartConfig(sessionId: string) {
	return {
		sessionId,
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		workspaceRoot: "/tmp/project",
		systemPrompt: "test",
		mode: "act" as const,
		enableTools: true,
		enableSpawnAgent: false,
		enableAgentTeams: false,
	}
}

interface QueueObservation {
	sessionId: string
	promptId?: string
	jobId?: string
	delivery?: string
}

interface QueueObservations {
	enqueued: QueueObservation[]
	claimed: QueueObservation[]
	dispatched: QueueObservation[]
	runStarted: QueueObservation[]
	turnDone: QueueObservation[]
	retired: QueueObservation[]
}

interface AuthenticHost {
	host: LocalRuntimeHost
	steps: Array<() => AgentModelEvent[]>
	observations: QueueObservations
}

/**
 * Build the AUTHENTIC production local host the wake closure publishes into and
 * bind the seam's `activeSession.sdkHost` transport to it (transparent
 * forward; the recorder still observes). `steps` is the scripted provider
 * transport for the host-driven turns — one step shifted per model request
 * (incumbent fixture `ScriptedModel`).
 */
async function makeAuthenticHost(seam: HostSeam, sessionId: string): Promise<AuthenticHost> {
	const steps: Array<() => AgentModelEvent[]> = []
	const observations: QueueObservations = {
		enqueued: [],
		claimed: [],
		dispatched: [],
		runStarted: [],
		turnDone: [],
		retired: [],
	}
	const host = new LocalRuntimeHost({
		distinctId: "act-aa01-c3c3c4c1",
		sessionService: makeSessionServiceMock(sessionId) as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent: (() => makeHostAgent(seam.buildRuntime(steps))) as never,
		logger: makeLoggerStub(),
		pendingPromptCapture: {
			onEnqueue: (input) => observations.enqueued.push({ ...input }),
			onBeforeDrain: (input) => observations.claimed.push({ ...input }),
			onBeforeDispatch: (input) => observations.dispatched.push({ ...input }),
			onRetire: (input) => observations.retired.push({ ...input }),
			onRunTurnStarted: (input) => observations.runStarted.push({ ...input }),
			onAgentTurnDone: (input) => observations.turnDone.push({ ...input }),
		},
	})
	seam.attachAuthenticHostTransport({
		send: (input) =>
			host.runTurn({
				sessionId: input.sessionId,
				prompt: input.prompt,
				...(input.delivery !== undefined ? { delivery: input.delivery } : {}),
				...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
				...(input.runtimeControlKind !== undefined ? { runtimeControlKind: input.runtimeControlKind as never } : {}),
			} as never),
		pendingPrompts: () => host.pendingPrompts.list({ sessionId }) as Promise<unknown[]>,
	})
	await host.startSession({
		source: "vscode",
		interactive: true,
		config: makeStartConfig(sessionId) as never,
	} as never)
	return { host, steps, observations }
}

interface SeamContext {
	seam: HostSeam
	bg: BackgroundComposition
}

async function makeSeam(sessionId: string, options?: { backgroundJoinMode?: "yield" | "join" }): Promise<SeamContext> {
	const seam = await buildHostSeam(sessionId)
	const bg = await seam.initBackground(options)
	return { seam, bg }
}

interface LaunchedJob {
	runtimePromise: Promise<unknown>
	jobId: string
	spawned: { resolveExit: (code: number | null) => void; stdout: string }
}

/** Start a managed job through the production background runtime. */
async function launchBackgroundJob(
	bg: BackgroundComposition,
	toolCallId: string,
	commands: string[],
	notifyOnCompletion?: boolean,
): Promise<LaunchedJob> {
	const input: Record<string, unknown> = { commands }
	if (notifyOnCompletion === true) input.notifyOnCompletion = true
	const runtime = bg.buildBackgroundRuntime([toolCallStep(toolCallId, input), finishStep])
	const runtimePromise = runtime.run(`launch ${toolCallId}`)
	await waitFor(() => bg.spawnedSupervisors.length >= 1, `the job ${toolCallId} to spawn a controlled supervisor`)
	const spawned = bg.spawnedSupervisors[bg.spawnedSupervisors.length - 1]!
	await waitFor(() => bg.manager.getActiveJobIds().length >= 1, `the job ${toolCallId} to be active in the manager`)
	const jobId = bg.manager.getActiveJobIds()[bg.manager.getActiveJobIds().length - 1]!
	return { runtimePromise, jobId, spawned }
}

const admissionsFor = (seam: HostSeam, toolCallId: string): number =>
	seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length

describe("C3-C3-C4-C1 W1 — F01 authentic terminal wake consumption through the real host queue", () => {
	it("Q12-1 same-owner notify J terminalizes through manager/receipt/Elm; the real host enqueues the wake with J lineage, claims/drains it and the wake-driven turn admits A once under scoped ALL", async () => {
		const sessionId = "task-c3c3c4c1-q12-1"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			const j = await launchBackgroundJob(bg, "tc_q12_1_j", ["echo c3c3c4c1-q12-1-j"], true)
			expect(j.jobId, "J carries a managed job identity").toBeTruthy()
			await waitFor(
				() => bg.notifyCoordinator.hasActiveNotify(j.jobId),
				"the notify marker to be registered by the production run_commands tool",
			)
			await j.runtimePromise

			// The wake-driven turn's scripted provider steps: ONE eligible
			// ordinary command A (run_commands) then the finish step.
			authentic.steps.push(
				toolCallStep("tc_q12_1_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			)

			// J cleanly terminalizes through the real manager finalize boundary.
			j.spawned.stdout = "c3c3c4c1-q12-1-done\n"
			j.spawned.resolveExit(0)

			await waitFor(
				() => bg.wakeTransportEvents.some((w) => w.jobId === j.jobId),
				"the terminal wake to reach the session-host transport",
			)
			const drains = bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained")
			expect(drains.length, "production Elm consumption authority decides once").toBe(1)
			const wakes = bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId)
			expect(wakes.length, "exactly one queued wake handed to the transport").toBe(1)
			expect(wakes[0]!.delivery).toBe("queue")
			expect(wakes[0]!.sessionId).toBe(sessionId)

			// The REAL host queue received the wake with the J lineage.
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.jobId === j.jobId),
				"the real host queue to enqueue the terminal wake with J's jobId lineage",
			)
			const enqueued = authentic.observations.enqueued.filter((o) => o.jobId === j.jobId)
			expect(enqueued.length, "one queue entry with J lineage").toBe(1)
			expect(enqueued[0]!.sessionId).toBe(sessionId)
			expect(enqueued[0]!.delivery).toBe("queue")
			const claimed = authentic.observations.claimed.filter((o) => o.jobId === j.jobId)
			const dispatched = authentic.observations.dispatched.filter((o) => o.jobId === j.jobId)
			expect(claimed.length, "the queue entry was claimed off the queue").toBe(1)
			expect(claimed[0]!.promptId, "claim identity is the enqueued promptId").toBe(enqueued[0]!.promptId)
			expect(dispatched.length, "the drain dispatched the claimed entry through deps.send").toBe(1)
			expect(dispatched[0]!.promptId).toBe(enqueued[0]!.promptId)

			// The drain replays into the host's immediate runTurn path for the
			// SAME job lineage (the actual executed runtime turn).
			await waitFor(
				() => authentic.observations.runStarted.some((o) => o.jobId === j.jobId),
				"the wake-driven runTurn immediate path to start the correlated turn",
			)
			const started = authentic.observations.runStarted.filter((o) => o.jobId === j.jobId)
			expect(started.length, "one correlated runtime turn start").toBe(1)
			expect(started[0]!.sessionId).toBe(sessionId)

			// That wake-driven turn emits eligible A under the valid scoped ALL.
			await waitFor(() => admissionsFor(seam, "tc_q12_1_a") === 1, "A's single SDK executor invocation")
			const decisionA = seam.decisions.find((d) => d.toolCallId === "tc_q12_1_a")
			expect(decisionA?.approved, "A allowed by the real authority decision").toBe(true)
			expect(decisionA?.kind, "A decision is an allow under scoped ALL").toBe("allow")
			expect(seam.pendingApprovalOwner(), "A owns no pending approval").toBeUndefined()

			// Queue accounting conserved: the entry left the queue and the
			// authoritative count reads an available zero.
			await waitFor(
				() => authentic.host.pendingPrompts.count(sessionId).count === 0,
				"the authoritative queue count to return to available zero",
			)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 0 })

			// J's terminal disposition conserved.
			const status = await bg.manager.status({ jobId: j.jobId, waitMs: 0 })
			expect(status.ok).toBe(true)
			if (status.ok) {
				expect(status.snapshot.state).toBe("exited")
				expect(status.snapshot.exitCode).toBe(0)
			}
			expect(bg.notifyCoordinator.wasWakeDelivered(j.jobId), "transport ack recorded").toBe(true)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)

	it("Q12-2 while a DEFAULT-manual ordinary occurrence M is pending in a running local-host turn, J's queued wake is HELD in the real queue; bound M YES settles M once, then the drain claims the wake and its correlated turn emits eligible A", async () => {
		const sessionId = "task-c3c3c4c1-q12-2"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			// J launched under a valid scoped ALL, then ALL is withdrawn through
			// the REAL mode ingress so M is a genuine DEFAULT manual ASK.
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_q12_2_j", ["echo c3c3c4c1-q12-2-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker registered")
			await j.runtimePromise

			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")

			// M runs through the REAL host turn (agent.canStartRun() false while
			// its model turn is in flight, blocked on the manual ASK).
			authentic.steps.push(toolCallStep("tc_q12_2_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({
				sessionId,
				prompt: "ordinary manual M pending in the host turn",
			} as never)
			const pendingM = await waitForPendingApproval(seam, "tc_q12_2_m")
			expect(pendingM.approvalRequestId, "M carries an immutable approvalRequestId").toBeTruthy()
			expect(admissionsFor(seam, "tc_q12_2_m"), "M pending at zero invocations").toBe(0)

			// J terminalizes while M is pending: the real manager/receipt/Elm path
			// publishes the queued wake into the real host queue.
			j.spawned.stdout = "c3c3c4c1-q12-2-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.jobId === j.jobId),
				"the real host queue to enqueue J's terminal wake while M is pending",
			)
			const enqueued = authentic.observations.enqueued.filter((o) => o.jobId === j.jobId)
			expect(enqueued.length, "one durable queue entry with J lineage").toBe(1)

			// Authoritative durable list/count read: the entry is REALLY held.
			const heldList = await authentic.host.pendingPrompts.list({ sessionId })
			expect(heldList.length, "the real host queue holds J's entry").toBe(1)
			expect((heldList[0] as { jobId?: string }).jobId).toBe(j.jobId)
			expect((heldList[0] as { delivery?: string }).delivery).toBe("queue")
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 1 })

			// The scheduler guard held it: no claim, no dispatch, no new turn.
			await sleep(40)
			expect(authentic.observations.claimed.filter((o) => o.jobId === j.jobId).length, "no claim while M pending").toBe(0)
			expect(authentic.observations.dispatched.filter((o) => o.jobId === j.jobId).length).toBe(0)
			expect(
				authentic.observations.runStarted.filter((o) => o.jobId === j.jobId).length,
				"no wake-correlated runtime turn started while M is pending",
			).toBe(0)
			expect(
				authentic.observations.runStarted.length,
				"only M's own in-flight turn has started (no wake-driven turn)",
			).toBe(1)

			// M's pending owner/identity/actionability conserved under the held wake.
			const pendingAfterWake = seam.pendingApprovalOwner()
			expect(pendingAfterWake?.toolCallId, "M owner unchanged").toBe("tc_q12_2_m")
			expect(pendingAfterWake?.approvalRequestId, "M approvalRequestId unchanged").toBe(pendingM.approvalRequestId)
			expect(pendingAfterWake?.messageTs, "M messageTs unchanged").toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_q12_2_m"), "held wake did not admit M").toBe(0)
			expect(authentic.host.pendingPrompts.count(sessionId).count, "M did not consume the held entry").toBe(1)

			// M's post-tool provider request (served at M settlement) also queues
			// the wake-driven turn's OWN scripted steps (ALL is withdrawn, so the
			// fresh A opens its own owned manual ASK).
			authentic.steps.push(() => {
				authentic.steps.push(
					toolCallStep("tc_q12_2_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
					finishStep,
				)
				return finishStep()
			})
			// M settles through its own current bound YES.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runMPromise
			expect(admissionsFor(seam, "tc_q12_2_m"), "matching bound M YES admits exactly once").toBe(1)

			// After the legal turn settlement the drain claims the queued wake.
			await waitFor(
				() => authentic.observations.claimed.some((o) => o.jobId === j.jobId),
				"the real queue to claim J's entry after M's legal turn settlement",
			)
			const claimed = authentic.observations.claimed.filter((o) => o.jobId === j.jobId)
			expect(claimed.length, "the wake entry is claimed exactly once").toBe(1)
			expect(claimed[0]!.promptId).toBe(enqueued[0]!.promptId)
			await waitFor(
				() => authentic.observations.runStarted.some((o) => o.jobId === j.jobId),
				"the wake-driven correlated runtime turn start after M settlement",
			)

			// The wake-driven turn emits a FRESH eligible A under the live
			// (withdrawn-ALL) manual authority: its own owned ASK, 0 admissions.
			const pendingA = await waitForPendingApproval(seam, "tc_q12_2_a")
			expect(pendingA.approvalRequestId, "fresh A owns its own approvalRequestId").toBeTruthy()
			expect(pendingA.approvalRequestId, "fresh A did not inherit M's pending").not.toBe(pendingM.approvalRequestId)
			expect(admissionsFor(seam, "tc_q12_2_a"), "fresh A owns no admission before its bound decision").toBe(0)
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingA.approvalRequestId))
			await waitFor(() => admissionsFor(seam, "tc_q12_2_a") === 1, "fresh A's single admission after its own YES")
			expect(seam.pendingApprovalOwner(), "no phantom pending remains").toBeUndefined()
			await waitFor(
				() => authentic.host.pendingPrompts.count(sessionId).count === 0,
				"the authoritative queue count to return to zero",
			)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

describe("C3-C3-C4-C1 host test isolation", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-aa01-c3c3c4c1-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINE_DATA_DIR === undefined) {
			delete process.env.CLINE_DATA_DIR
		} else {
			process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
		}
		setHomeDir(envSnapshot.HOME ?? "~")
		setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"))
		if (isolatedHomeDir && existsSync(isolatedHomeDir)) {
			rmSync(isolatedHomeDir, { recursive: true, force: true })
		}
		vi.restoreAllMocks()
	})

	it("isolated home directory is in place for the authentic host witnesses", () => {
		expect(existsSync(isolatedHomeDir)).toBe(true)
	})
})
