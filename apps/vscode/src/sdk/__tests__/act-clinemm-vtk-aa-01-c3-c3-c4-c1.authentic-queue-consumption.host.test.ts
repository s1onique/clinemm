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
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type { AgentRuntime } from "@cline/agents"
import type { CoreSessionEvent } from "@cline/core"
import type { AgentModelEvent, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { approvalRequestIdFields, captureActionableApprovalRequestIdFromState } from "@shared/approval-response-emission"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { recordTerminalReceiptFromLifecycle } from "../background-notify-coordinator"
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

const RP13_REPO_ROOT = resolve(__dirname, "../../../../..")

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3 (W1): independently supplied
 * qualification subject identity — the whole committed tree, not a handpicked
 * subset. Captured in-test from git; never declared by the witness.
 */
const rp13Subject = (): { head: string; tree: string; trackedClean: boolean } => {
	const exec = (args: string[]): string => execFileSync("git", args, { cwd: RP13_REPO_ROOT, encoding: "utf8" }).trim()
	const porcelain = exec(["status", "--porcelain", "--untracked-files=no"])
	return {
		head: exec(["rev-parse", "HEAD"]),
		tree: exec(["rev-parse", "HEAD^{tree}"]),
		trackedClean: porcelain.length === 0,
	}
}

const rp13DigestBytes = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex")

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3 (W1): raw wire bytes of the exact
 * `AskResponseRequest` the host ingress receives — encoded through the REAL
 * protobuf codec (`AskResponseRequest.encode(...).finish()`), never a parallel
 * response schema. Used to bind the response to its occurrence and admission.
 */
const rp13ResponseBytes = (request: AskResponseRequest): { byteLength: number; sha256: string; bytesBase64: string } => {
	const bytes = AskResponseRequest.encode(request).finish()
	return {
		byteLength: bytes.length,
		sha256: rp13DigestBytes(bytes),
		bytesBase64: Buffer.from(bytes).toString("base64"),
	}
}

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

interface OrderedObservation {
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2 (W1): TEST-OBSERVER sequence
	 * number. It identifies OBSERVATION ORDER ONLY and is never production
	 * occurrence identity.
	 */
	seq: number
	kind: string
	[key: string]: unknown
}

interface AuthenticHost {
	host: LocalRuntimeHost
	steps: Array<() => AgentModelEvent[]>
	observations: QueueObservations
	/**
	 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2: ordered test-observer log over
	 * the REAL production hooks (queue enqueue / claim / dispatch / retire,
	 * runtime turn start / done) plus the synchronous decision/executor
	 * observers the witness attaches. Appended in real observation order.
	 */
	ordered: OrderedObservation[]
	note: (kind: string, fields?: Record<string, unknown>) => void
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
	let observationSeq = 0
	const ordered: OrderedObservation[] = []
	const note = (kind: string, fields: Record<string, unknown> = {}): void => {
		ordered.push({ seq: ++observationSeq, kind, ...fields })
	}
	const host = new LocalRuntimeHost({
		distinctId: "act-aa01-c3c3c4c1",
		sessionService: makeSessionServiceMock(sessionId) as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent: (() => makeHostAgent(seam.buildRuntime(steps))) as never,
		logger: makeLoggerStub(),
		pendingPromptCapture: {
			onEnqueue: (input) => {
				observations.enqueued.push({ ...input })
				note("queue_enqueue", { ...input })
			},
			onBeforeDrain: (input) => {
				observations.claimed.push({ ...input })
				note("queue_claim", { ...input })
			},
			onBeforeDispatch: (input) => {
				observations.dispatched.push({ ...input })
				note("queue_dispatch", { ...input })
			},
			onRetire: (input) => {
				observations.retired.push({ ...input })
				note("queue_retire", { ...input })
			},
			onRunTurnStarted: (input) => {
				observations.runStarted.push({ ...input })
				note("runtime_turn_start", { ...input })
			},
			onAgentTurnDone: (input) => {
				observations.turnDone.push({ ...input })
				note("runtime_turn_done", { ...input })
			},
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
	return { host, steps, observations, ordered, note }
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

describe("C3-C3-C4-C1 W1 — F01 negative, replay and foreign controls on the real host queue", () => {
	it("Q12-3a bound NO on pending manual M admits M zero times; the held wake is consumed only after M's lawful turn settlement; late/duplicate terminal replay cannot re-enqueue or re-execute", async () => {
		const sessionId = "task-c3c3c4c1-q12-3a"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_q12_3_j", ["echo c3c3c4c1-q12-3-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker")
			await j.runtimePromise
			await seam.driveSessionAutoApprovalOverride("none")

			authentic.steps.push(toolCallStep("tc_q12_3_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({ sessionId, prompt: "manual M for the NO control" } as never)
			const pendingM = await waitForPendingApproval(seam, "tc_q12_3_m")
			expect(admissionsFor(seam, "tc_q12_3_m"), "M pending at zero admissions").toBe(0)

			j.spawned.stdout = "c3c3c4c1-q12-3-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.jobId === j.jobId),
				"J's wake to be enqueued while M is pending",
			)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 1 })

			// M's post-decision provider request also queues the wake-driven turn's
			// own scripted step (finish only — no tool call, no new pending).
			authentic.steps.push(() => {
				authentic.steps.push(finishStep)
				return finishStep()
			})
			await seam.deliverIngressRequest(boundResponse("noButtonClicked", pendingM.approvalRequestId))
			await runMPromise
			expect(admissionsFor(seam, "tc_q12_3_m"), "bound NO leaves M at exactly zero admissions").toBe(0)

			// The lawful turn settlement permits the queue drain: J is claimed once
			// and its correlated runtime turn starts.
			await waitFor(
				() => authentic.observations.claimed.some((o) => o.jobId === j.jobId),
				"J's queued wake to be claimed after M's turn settlement",
			)
			await waitFor(
				() => authentic.observations.runStarted.some((o) => o.jobId === j.jobId),
				"J's wake-correlated runtime turn start",
			)
			await waitFor(() => authentic.host.pendingPrompts.count(sessionId).count === 0, "the real queue to drain to zero")
			expect(seam.pendingApprovalOwner(), "the wake-driven turn owns no pending").toBeUndefined()
			expect(admissionsFor(seam, "tc_q12_3_m")).toBe(0)

			// Late/duplicate terminal replay through the REAL reachable paths: the
			// coordinator's consumeTerminal API and the exact exported receipt
			// consumer. Neither may donate authority or schedule duplicate work.
			const terminalEvent = bg.lifecycleEventObjects.find(
				(e) => e.jobId === j.jobId && e.event === "command_job_terminal_committed",
			)
			expect(terminalEvent, "the clean terminal fact exists for J").toBeDefined()
			const transportsBefore = bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length
			const enqueuedBefore = authentic.observations.enqueued.filter((o) => o.jobId === j.jobId).length
			const startedBefore = authentic.observations.runStarted.filter((o) => o.jobId === j.jobId).length
			await bg.notifyCoordinator.consumeTerminal({
				jobId: j.jobId,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: undefined,
			})
			if (terminalEvent) recordTerminalReceiptFromLifecycle(bg.notifyCoordinator, terminalEvent)
			await sleep(40)
			expect(
				bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length,
				"late replay transports no duplicate wake",
			).toBe(transportsBefore)
			expect(
				authentic.observations.enqueued.filter((o) => o.jobId === j.jobId).length,
				"late replay inserts no duplicate queue entry",
			).toBe(enqueuedBefore)
			expect(
				authentic.observations.runStarted.filter((o) => o.jobId === j.jobId).length,
				"late replay schedules no duplicate execution",
			).toBe(startedBefore)
			expect(admissionsFor(seam, "tc_q12_3_m"), "late replay grants nothing to M").toBe(0)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

describe("C3-C3-C4-C1 W1 — F01 foreign owner and continuation/containment controls", () => {
	it("Q12-3b foreign previous-owner J cannot enqueue or dispatch into B's REAL host queue; B-owned manual M is unaffected", async () => {
		const sessionIdA = "task-c3c3c4c1-q12-3-foreign-a"
		const sessionIdB = "task-c3c3c4c1-q12-3-foreign-b"
		const { seam, bg } = await makeSeam(sessionIdA, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionIdA)
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_q12_3f_j", ["echo c3c3c4c1-q12-3f-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "foreign J notify marker")
			await j.runtimePromise

			// Real owner switch to B; B gets its OWN real host session.
			seam.switchActiveOwner(sessionIdB)
			expect(seam.currentSessionId()).toBe(sessionIdB)
			await authentic.host.startSession({
				source: "vscode",
				interactive: true,
				config: makeStartConfig(sessionIdB) as never,
			} as never)
			await seam.driveSessionAutoApprovalOverride("none")

			// B-owned manual M pending in B's running host turn.
			authentic.steps.push(toolCallStep("tc_q12_3f_bm", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runBM = authentic.host.runTurn({
				sessionId: sessionIdB,
				prompt: "B-owned manual M pending",
			} as never)
			const pendingBM = await waitForPendingApproval(seam, "tc_q12_3f_bm")
			expect(admissionsFor(seam, "tc_q12_3f_bm")).toBe(0)

			// The foreign previous-owner J terminalizes under current owner B.
			j.spawned.stdout = "c3c3c4c1-q12-3f-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => bg.wakeDecisionRecords.some((r) => r.jobId === j.jobId && r.decision === "owner_mismatch"),
				"the consumption authority to refuse the foreign wake on owner mismatch",
			)
			await sleep(40)
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length, "no foreign wake is transported").toBe(0)
			expect(authentic.host.pendingPrompts.count(sessionIdB), "B's real host queue holds no foreign entry").toEqual({
				available: true,
				count: 0,
			})
			expect(
				authentic.observations.enqueued.filter((o) => o.sessionId === sessionIdB).length,
				"no foreign queue insertion into B",
			).toBe(0)
			expect(authentic.observations.claimed.length, "no dispatch of the foreign wake").toBe(0)

			// B-owned M identity conserved; no implicit admission.
			const pendingAfter = seam.pendingApprovalOwner()
			expect(pendingAfter?.toolCallId, "B M owner unchanged").toBe("tc_q12_3f_bm")
			expect(pendingAfter?.approvalRequestId, "B M approvalRequestId unchanged").toBe(pendingBM.approvalRequestId)
			expect(admissionsFor(seam, "tc_q12_3f_bm"), "foreign J did not admit B M").toBe(0)

			// B's own current bound YES settles B's M exactly once.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingBM.approvalRequestId))
			await runBM
			expect(admissionsFor(seam, "tc_q12_3f_bm"), "B M admits once on its own bound YES").toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

describe("C3-C3-C4-C1 W1 — F01 continuation/containment control", () => {
	it("Q12-4 the production terminal-settlement re-evaluation trigger actually fired for the clean terminal fact, while a containment-failure residual produces no clean settlement, no wake, no queue grant", async () => {
		const sessionId = "task-c3c3c4c1-q12-4"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_q12_4_j", ["echo c3c3c4c1-q12-4-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker")
			await j.runtimePromise

			// Containment-failure residual: the postcondition probe reports the
			// owned process still alive, so the manager must NOT commit a clean
			// terminal fact.
			bg.setPostconditionOverride("alive")
			const beforeContainment = seam.sessionEventsCalls()
			j.spawned.stdout = "c3c3c4c1-q12-4-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => bg.lifecycleEventsReceived.some((e) => e.jobId === j.jobId && e.state === "containment_failed"),
				"the containment-failure lifecycle fact",
			)
			expect(
				bg.lifecycleEventsReceived.filter((e) => e.jobId === j.jobId && e.event === "command_job_terminal_committed")
					.length,
				"no clean terminal settlement on containment failure",
			).toBe(0)
			await sleep(40)
			expect(
				bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length,
				"no wake decision on containment failure",
			).toBe(0)
			expect(
				bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length,
				"no wake transported on containment failure",
			).toBe(0)
			expect(authentic.observations.enqueued.length, "no queue grant on containment failure").toBe(0)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 0 })
			// The REAL production re-evaluation triggers were invoked by the
			// containment-failure publication path (the completion-barrier
			// re-evaluation hook and/or the terminal-settlement continuation
			// trigger) — observed, not a fixture no-op. The session-events seam is
			// a declared OBSERVER: the real SdkSessionEventCoordinator
			// completion-barrier DECISION is not executed here, so the claim is
			// scoped to: no clean terminal settlement, no wake, no queue grant.
			expect(
				seam.sessionEventsCalls().completionBarrier +
					seam.sessionEventsCalls().continuation -
					(beforeContainment.completionBarrier + beforeContainment.continuation),
				"the production re-evaluation seam was driven by the containment-failure publication",
			).toBeGreaterThanOrEqual(1)

			// A CLEAN terminal fact for a fresh same-owner job DOES drive the real
			// production re-evaluation trigger (the exported
			// `maybeReevaluateDeferredContinuationOnTerminalSettlement`, called by the
			// fixture lifecycle sink for the real event) into the session-events seam.
			bg.setPostconditionOverride(undefined)
			const runtimeJ2 = bg.buildBackgroundRuntime([
				toolCallStep("tc_q12_4_j2", { commands: ["echo c3c3c4c1-q12-4-j2"] }),
				finishStep,
			])
			const p2 = runtimeJ2.run("launch tc_q12_4_j2")
			await waitFor(() => bg.spawnedSupervisors.length >= 2, "J2's controlled supervisor")
			const spawned2 = bg.spawnedSupervisors[bg.spawnedSupervisors.length - 1]!
			await waitFor(
				() => bg.manager.getActiveJobIds().some((id) => id !== j.jobId),
				"J2 to be active in the manager under its own job identity",
			)
			const jobId2 = bg.manager.getActiveJobIds().find((id) => id !== j.jobId) as string
			await p2
			const beforeClean = seam.sessionEventsCalls()
			spawned2.stdout = "c3c3c4c1-q12-4-j2-done\n"
			spawned2.resolveExit(0)
			await waitFor(
				() => bg.lifecycleEventsReceived.some((e) => e.jobId === jobId2 && e.event === "command_job_terminal_committed"),
				"J2's clean terminal fact",
			)
			expect(
				seam.sessionEventsCalls().continuation,
				"the real production terminal-settlement continuation trigger fired for the clean terminal fact",
			).toBeGreaterThanOrEqual(beforeClean.continuation + 1)
			expect(
				bg.wakeTransportEvents.filter((w) => w.jobId === jobId2).length,
				"non-notify J2 produces no terminal wake",
			).toBe(0)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

describe("C3-C3-C4-C1 W2 — F02 authentic admission reachability with a current pending M", () => {
	it("Q13-1/Q13-2 while M is pending, an eligible ordinary X driven through the REAL host ingress is QUEUED and held (0 admissions); after valid M YES the queued X executes once under live ALL with no inherited ASK", async () => {
		const sessionId = "task-c3c3c4c1-q13-1"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")

			// M is a genuine DEFAULT-manual ASK in a running host turn.
			authentic.steps.push(toolCallStep("tc_q13_1_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({ sessionId, prompt: "manual M pending" } as never)
			const pendingM = await waitForPendingApproval(seam, "tc_q13_1_m")
			expect(admissionsFor(seam, "tc_q13_1_m"), "M pending at zero invocations").toBe(0)

			// Q13-1: competing ingress X through the ACTUAL supported host ingress
			// (an ordinary interactive follow-up with no explicit delivery). The real
			// runtime resolves it to `queue` because the agent cannot start a run.
			await authentic.host.runTurn({ sessionId, prompt: "ordinary eligible X while M pending" } as never)
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.sessionId === sessionId),
				"the real host queue to enqueue the competing follow-up X",
			)
			const xEntries = authentic.observations.enqueued.filter((o) => o.sessionId === sessionId)
			expect(xEntries.length, "one queued X entry").toBe(1)
			expect(xEntries[0]!.delivery, "the real host resolves the busy interactive input to queue").toBe("queue")
			expect(xEntries[0]!.jobId, "an ordinary follow-up carries no terminal-wake jobId").toBeUndefined()
			const held = await authentic.host.pendingPrompts.list({ sessionId })
			expect(held.length, "the authoritative queue holds X").toBe(1)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 1 })
			expect(
				authentic.observations.claimed.filter((o) => o.sessionId === sessionId).length,
				"X is not claimed while M is pending",
			).toBe(0)
			expect(authentic.observations.runStarted.length, "only M's own turn has started").toBe(1)
			expect(admissionsFor(seam, "tc_q13_1_x"), "no X admission before M settlement").toBe(0)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(pendingM.approvalRequestId)

			// Re-arm live ALL through the REAL mode ingress while M is pending: this
			// must not implicitly admit M or reassign its pending identity.
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			expect(seam.pendingApprovalOwner()?.approvalRequestId, "M pending identity unchanged under ALL").toBe(
				pendingM.approvalRequestId,
			)
			expect(admissionsFor(seam, "tc_q13_1_m"), "ALL does not implicitly admit the already-pending M").toBe(0)
			expect(authentic.host.pendingPrompts.count(sessionId).count, "X stays held under ALL").toBe(1)

			// M's post-decision provider request queues X's own scripted steps.
			authentic.steps.push(() => {
				authentic.steps.push(
					toolCallStep("tc_q13_1_x", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
					finishStep,
				)
				return finishStep()
			})
			// Q13-2: valid bound M YES settles M exactly once.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runMPromise
			expect(admissionsFor(seam, "tc_q13_1_m"), "M admits once on its own bound YES").toBe(1)

			// Then the legitimate queued X is claimed and executes once under live ALL.
			await waitFor(
				() => authentic.observations.claimed.some((o) => o.sessionId === sessionId),
				"the real queue to claim X after M's legal turn settlement",
			)
			await waitFor(() => admissionsFor(seam, "tc_q13_1_x") === 1, "X's single execution after M settlement")
			const decisionX = seam.decisions.find((d) => d.toolCallId === "tc_q13_1_x")
			expect(decisionX?.approved, "X allowed by the real authority decision under live ALL").toBe(true)
			expect(decisionX?.kind, "X decision is an allow under live ALL").toBe("allow")
			expect(String(decisionX?.source ?? ""), "X allow comes from the scoped host-mode ALL authority family").toMatch(
				/^host_mode_/,
			)
			expect(seam.pendingApprovalOwner(), "X owns no inherited ASK and no phantom pending").toBeUndefined()
			await waitFor(
				() => authentic.host.pendingPrompts.count(sessionId).count === 0,
				"the real queue to drain to zero after X executed",
			)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

describe("C3-C3-C4-C1 W2 — F02 identity and scope of a pending M", () => {
	it("Q13-3 a stale/foreign bound response cannot grant or reassign M; a second ordinary occurrence cannot execute concurrently in one owner (EXCLUDED_BY_ACTUAL_GUARD); the current bound M YES settles only M", async () => {
		const sessionId = "task-c3c3c4c1-q13-3"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			await seam.driveSessionAutoApprovalOverride("none")
			authentic.steps.push(toolCallStep("tc_q13_3_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({ sessionId, prompt: "manual M pending" } as never)
			const pendingM = await waitForPendingApproval(seam, "tc_q13_3_m")
			expect(pendingM.approvalRequestId).toBeTruthy()

			// A stale/foreign bound YES (different approvalRequestId) cannot grant M.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", "00000000-0000-4000-8000-000000000000"))
			await sleep(30)
			expect(admissionsFor(seam, "tc_q13_3_m"), "stale bound response admits nothing").toBe(0)
			const afterStale = seam.pendingApprovalOwner()
			expect(afterStale?.toolCallId, "M owner unchanged after stale response").toBe("tc_q13_3_m")
			expect(afterStale?.approvalRequestId, "M approvalRequestId unchanged").toBe(pendingM.approvalRequestId)

			// Competing ingress while M is pending: the REAL host converts a busy
			// interactive follow-up into a queued entry, so no second ordinary
			// occurrence executes concurrently in this owner — EXCLUDED_BY_ACTUAL_GUARD
			// (LocalRuntimeHost.runTurn resolvedDelivery: interactive && !canStartRun
			// -> "queue"; PendingPromptsController.scheduleDrain/drain guard on
			// agent.canStartRun()).
			await authentic.host.runTurn({ sessionId, prompt: "concurrent X attempt" } as never)
			await waitFor(() => authentic.host.pendingPrompts.count(sessionId).count === 1, "X to be queued behind M")
			await sleep(40)
			expect(authentic.observations.runStarted.length, "no concurrent second runtime turn").toBe(1)
			expect(admissionsFor(seam, "tc_q13_3_m"), "M still at zero admissions").toBe(0)
			expect(seam.pendingApprovalOwner()?.approvalRequestId).toBe(pendingM.approvalRequestId)

			// The current bound YES settles ONLY M exactly once; the queued X entry
			// remains for its own drain with no M authority donation.
			authentic.steps.push(() => {
				authentic.steps.push(finishStep)
				return finishStep()
			})
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runMPromise
			expect(admissionsFor(seam, "tc_q13_3_m"), "current bound YES admits M exactly once").toBe(1)
			await waitFor(
				() => authentic.host.pendingPrompts.count(sessionId).count === 0,
				"the queued follow-up to drain after M settled",
			)
			expect(seam.pendingApprovalOwner(), "no phantom pending after settlement").toBeUndefined()
			expect(admissionsFor(seam, "tc_q13_3_m"), "no duplicate M admission").toBe(1)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (W1/W2) — REAL completion-barrier /
 * continuation DECISION witness.
 *
 * The C4-C1 witnesses (Q12-4) observed only that the production re-evaluation
 * TRIGGER reached an observer-only seam; the real decision was never executed.
 * These cases attach an ACTUAL `SdkSessionEventCoordinator` behind the same
 * seam (`seam.enableRealSessionEvents`) so the production terminal ingress
 * executes the production-selected decision against REAL state (live session
 * identity, real minter/translator/tracker, the real `CommandJobManager`, the
 * production-selected `BackgroundNotifyCoordinator`, the real local host queue
 * count and the production-selected compiled-Elm completion authority).
 *
 * Declared substitutions stay the same as the incumbent Q12 cases: controlled
 * supervisor, scripted provider, counted executor, test transport/host fixture.
 */
describe("C3-C4-C1-C2-C3-01 W1 — CB-1 held: REAL coordinator decision while manual M is pending", () => {
	const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
		({ type: "agent_event", payload: { sessionId, event } }) as unknown as CoreSessionEvent

	it("CB-1 held: J's clean terminal ingress executes the production-selected decision on the ACTUAL coordinator while manual M is pending — the executed branch is the applicability guard (no deferred marker), M/J/queue identities conserved, zero M admission, no premature completion", async () => {
		const sessionId = "task-c3c4c1c2c3c1-cb-1"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			// Attach the ACTUAL coordinator. The pending-prompt count reads the
			// REAL local host queue; every other provider defaults to the real
			// seam/runtime/terminal state (manager, notify coordinator, projection).
			const realSessionEvents = seam.enableRealSessionEvents({
				getPendingPromptCount: (ownerSessionId) => authentic.host.pendingPrompts.count(ownerSessionId ?? sessionId),
			})
			expect(seam.realSessionEventsCoordinator(), "the REAL coordinator is attached").toBe(realSessionEvents)

			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_cb1_j", ["echo cb1-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker registered")
			await j.runtimePromise
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")

			// Genuine manual M pending in the active local-host turn.
			authentic.steps.push(toolCallStep("tc_cb1_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({
				sessionId,
				prompt: "manual M pending in the active host turn",
			} as never)
			const pendingM = await waitForPendingApproval(seam, "tc_cb1_m")
			expect(pendingM.approvalRequestId, "M carries an immutable approvalRequestId").toBeTruthy()
			expect(admissionsFor(seam, "tc_cb1_m")).toBe(0)

			// Pre-decision REAL coordinator state: no deferred continuation and
			// no held completion request exist in this lifecycle.
			expect(
				realSessionEvents.getDeferredContinuationForTesting(),
				"no deferred continuation before the ingress",
			).toBeUndefined()
			expect(
				realSessionEvents.getCurrentDeferredCompletionBarrier(),
				"no completion request is pending (held) in this lifecycle",
			).toBeUndefined()
			const callsBefore = seam.sessionEventsCalls()
			const phaseBefore = seam.turnStateTracker.currentPhase

			// J cleanly terminalizes while M is pending: manager -> receipt ->
			// production-selected Elm consumption authority -> queued wake ->
			// REAL host queue -> and the production terminal ingress fires.
			j.spawned.stdout = "cb1-j-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.jobId === j.jobId),
				"the real host queue to enqueue J's terminal wake while M is pending",
			)
			// The production ingress delegated to the ACTUAL coordinator. The
			// observer counters stay observers; they do not decide.
			expect(
				seam.sessionEventsCalls().continuation,
				"the real terminal-settlement ingress executed the continuation re-evaluation on the ACTUAL coordinator",
			).toBeGreaterThanOrEqual(callsBefore.continuation + 1)
			expect(
				seam.sessionEventsCalls().completionBarrier,
				"the real terminal-idle ingress executed the completion-barrier re-evaluation on the ACTUAL coordinator",
			).toBeGreaterThanOrEqual(callsBefore.completionBarrier + 1)

			// THE EXECUTED DECISION (CB-1). The real
			// `reevaluateDeferredContinuation` executed and took the
			// applicability-guard branch (rule 1: no deferred marker exists for
			// this lifecycle), and the real `reevaluateDeferredCompletionBarrier`
			// took the marker-missing branch: no marker was manufactured, no
			// phase was written, no completion was released or committed.
			expect(
				realSessionEvents.getDeferredContinuationForTesting(),
				"the held decision manufactured no deferred-continuation marker",
			).toBeUndefined()
			expect(
				realSessionEvents.getCurrentDeferredCompletionBarrier(),
				"the held decision registered no completion barrier",
			).toBeUndefined()
			expect(
				seam.turnStateTracker.currentPhase,
				"the held decision wrote no phase (no awaiting_followup / resumable / completed)",
			).toBe(phaseBefore)

			// M exact identity and actionability conserved under the held wake;
			// zero M admission; J stays held in the REAL queue; zero claim /
			// dispatch / provider start while the actual canStartRun is false.
			const ownerAfter = seam.pendingApprovalOwner()
			expect(ownerAfter?.toolCallId, "M owner unchanged").toBe("tc_cb1_m")
			expect(ownerAfter?.approvalRequestId, "M approvalRequestId unchanged").toBe(pendingM.approvalRequestId)
			expect(ownerAfter?.messageTs, "M messageTs unchanged").toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_cb1_m"), "zero M admission before bound settlement").toBe(0)
			const heldList = await authentic.host.pendingPrompts.list({ sessionId })
			expect(heldList.length, "the REAL host queue holds J's entry").toBe(1)
			expect((heldList[0] as { jobId?: string }).jobId).toBe(j.jobId)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 1 })
			expect(authentic.observations.claimed.filter((o) => o.jobId === j.jobId).length, "no claim of J").toBe(0)
			expect(authentic.observations.dispatched.filter((o) => o.jobId === j.jobId).length, "no dispatch of J").toBe(0)
			expect(
				authentic.observations.runStarted.filter((o) => o.jobId === j.jobId).length,
				"no J-correlated provider/runtime start",
			).toBe(0)
			expect(authentic.observations.runStarted.length, "only M's own in-flight turn started").toBe(1)

			// Leave no dangling host turn: settle M through its own bound YES.
			authentic.steps.push(() => {
				authentic.steps.push(finishStep)
				return finishStep()
			})
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runMPromise
			await waitFor(
				() => authentic.host.pendingPrompts.count(sessionId).count === 0,
				"the real queue to drain after M's lawful settlement",
			)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

describe("C3-C4-C1-C2-C3-01 W2 — CB-2 release/refusal: REAL decision through genuine lifecycle ingress", () => {
	const agentEvent = (sessionId: string, event: Record<string, unknown>): CoreSessionEvent =>
		({ type: "agent_event", payload: { sessionId, event } }) as unknown as CoreSessionEvent

	it("CB-2 release/refusal: a REAL deferred-continuation marker registered by `handleSessionEvent(done)` is RELEASED by the production terminal ingress on J's clean terminal settlement; an adjacent containment-failure control keeps the refusal (no clean settlement/wake/grant)", async () => {
		const sessionId = "task-c3c4c1c2c3c1-cb-2"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		try {
			const realSessionEvents = seam.enableRealSessionEvents({
				getPendingPromptCount: (ownerSessionId) => authentic.host.pendingPrompts.count(ownerSessionId ?? sessionId),
			})

			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_cb2_j", ["echo cb2-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker registered")
			await j.runtimePromise

			// GENUINE LIFECYCLE INGRESS: a turn-end (`done`) with no committed
			// terminal response while J is an owned, running autonomous
			// obligation. The production handler suppresses `awaiting_followup`
			// and registers the bounded deferred-continuation marker itself.
			await realSessionEvents.handleSessionEvent(agentEvent(sessionId, { type: "done", reason: "completed", text: "" }))
			const marker = realSessionEvents.getDeferredContinuationForTesting()
			expect(marker, "the production `done` handler registered a deferred-continuation marker").toBeDefined()
			expect(marker?.sessionId).toBe(sessionId)
			expect(marker?.taskId).toBe(seam.task.taskId)
			expect(marker?.epoch).toBe(seam.minter.epoch)
			expect(seam.turnStateTracker.currentPhase, "no premature awaiting_followup under the running obligation").not.toBe(
				"awaiting_followup",
			)
			// J cleanly terminalizes. The REAL terminal ingress
			// (`maybeReevaluateDeferredContinuationOnTerminalSettlement`) drives
			// the ACTUAL coordinator's `reevaluateDeferredContinuation()`.
			j.spawned.stdout = "cb2-j-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => realSessionEvents.getDeferredContinuationForTesting() === undefined,
				"the real decision to consume the deferred-continuation marker",
			)
			// THE EXECUTED RELEASE DECISION: the production writer committed
			// `awaiting_followup`; the marker is cleared by the same decision.
			expect(
				seam.turnStateTracker.currentPhase,
				"the real decision released the deferred continuation to awaiting_followup",
			).toBe("awaiting_followup")
			expect(realSessionEvents.getDeferredContinuationForTesting(), "marker consumed by the release").toBeUndefined()

			// Adjacent containment-failure REFUSAL control through the same real
			// ingress: a fresh owned obligation J2 and a fresh genuine marker,
			// then the containment-failure publication (the postcondition probe
			// reports the owned process still alive).
			await waitFor(
				() => authentic.host.pendingPrompts.count(sessionId).count === 0,
				"the wake-driven turn to drain before the refusal control",
			)
			authentic.steps.push(finishStep)
			const supervisorsBefore = bg.spawnedSupervisors.length
			const runtimeJ2 = bg.buildBackgroundRuntime([
				toolCallStep("tc_cb2_j2", { commands: ["echo cb2-j2"], notifyOnCompletion: true }),
				finishStep,
			])
			const p2 = runtimeJ2.run("launch tc_cb2_j2")
			await waitFor(
				() => bg.spawnedSupervisors.length > supervisorsBefore,
				"J2's own controlled supervisor (fresh identity)",
			)
			const spawned2 = bg.spawnedSupervisors[bg.spawnedSupervisors.length - 1]!
			await waitFor(
				() => bg.manager.getActiveJobIds().some((id) => id !== j.jobId),
				"J2 to be active in the manager under its own job identity",
			)
			const jobId2 = bg.manager.getActiveJobIds().find((id) => id !== j.jobId) as string
			await p2
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(jobId2), "J2 notify marker registered")
			await realSessionEvents.handleSessionEvent(agentEvent(sessionId, { type: "done", reason: "completed", text: "" }))
			expect(
				realSessionEvents.getDeferredContinuationForTesting(),
				"a second genuine deferred-continuation marker is registered under J2",
			).toBeDefined()

			bg.setPostconditionOverride("alive")
			spawned2.stdout = "cb2-j2-done\n"
			spawned2.resolveExit(0)
			await waitFor(
				() => bg.lifecycleEventsReceived.some((e) => e.jobId === jobId2 && e.state === "containment_failed"),
				"the containment-failure lifecycle fact for J2",
			)
			await waitFor(
				() => realSessionEvents.getDeferredContinuationForTesting() === undefined,
				"the real refusal decision to consume the deferred-continuation marker",
			)
			// THE EXECUTED REFUSAL: the containment classifier blocked the
			// release; no awaiting_followup handoff, no clean wake, no queue grant.
			expect(
				realSessionEvents.getDeferredContinuationForTesting(),
				"containment failure consumed the marker without releasing a handoff",
			).toBeUndefined()
			expect(seam.turnStateTracker.currentPhase, "the refusal wrote no awaiting_followup handoff").not.toBe(
				"awaiting_followup",
			)
			expect(
				bg.wakeTransportEvents.filter((w) => w.jobId === jobId2).length,
				"containment failure produces no clean terminal wake",
			).toBe(0)
			expect(
				authentic.observations.enqueued.filter((o) => o.jobId === jobId2).length,
				"containment failure produces no queue grant",
			).toBe(0)
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
})

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2 (W1) — RP-08 INDEPENDENT PENDING
 * CONSERVATION (frozen model M08 / AA09_IndependentPendingSurvivesAutoDispatch).
 *
 * Required protection (RP-08-PENDING-CONSERVATION): "an unrelated lawful
 * pending is not cleared by another eligible occurrence or terminal wake".
 *
 * One JOINED witness over the AUTHENTIC host queue + the ACTUAL
 * `SdkSessionEventCoordinator` (`enableRealSessionEvents`):
 *
 *   RP08_OWNED_PENDING_IDENTITY_CONSERVED       M's source-owned pending identity
 *       (owner/session/epoch/approvalRequestId/messageTs/selected input digest)
 *       is conserved across BOTH the real terminal wake AND the competing ingress.
 *   RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION  zero claim / dispatch / runtime /
 *       provider / executor entry for J or X before M settles.
 *   RP08_OWNED_M_SETTLEMENT_CARDINALITY         matching bound YES admits M once
 *       (bound NO control: exactly zero).
 *   RP08_FRESH_POST_SETTLEMENT_ADMISSION        the queued occurrence executes
 *       after M's settlement under its OWN current lawful authority with its OWN
 *       distinct source-owned identity (no stale-token donation).
 *
 * The ordered event artifact (`AA01C3C4C2_RP08_EVENT_OUT`) is TEST-OBSERVER
 * data: sequence numbers identify observation order only and are never
 * production occurrence identity. Declared substitutions stay the incumbent
 * ones (controlled supervisor, scripted provider, counted executor).
 */
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3 (W1): a captured ACTUAL host
 * publication frame — the exact `stateJson` bytes the real production
 * serializer (`SdkController.prototype.flushStateToWebview` ->
 * `getStateToPostToWebview` -> `sendStateUpdate`) emitted at the phase
 * boundary, plus its digest and the parsed phase identity.
 */
interface Rp08FrameRecord {
	phase: string
	label: string
	/** Whether the frame was captured via an explicit controlled flush (vs. an
	 *  automatic production publication). Identified so it is never overstated. */
	capture: "controlled_flush"
	stateJson: string
	sha256: string
	stateVersion?: number
	epoch?: number
	turnPhase?: string
	anchorTs?: number
	actionableApprovalRequestId?: string | null
	askRows?: Array<{ ts?: number; text?: string; approvalRequestId?: string }>
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3 (W1): an actual response payload
 * delivered through the real host ingress, bound to the occurrence it reached
 * and the resulting admission count.
 */
interface Rp08ResponseRecord {
	role: string
	responseType: string
	targetApprovalRequestId: string | null
	byteLength: number
	sha256: string
	bytesBase64: string
	admissionAfter: number
	reachedPending: boolean
}

interface Rp08CaseRecord {
	caseId: string
	scope: string
	events: OrderedObservation[]
	identities: Record<string, unknown>
	counts: Record<string, number>
	frames?: Rp08FrameRecord[]
	responses?: Rp08ResponseRecord[]
	limits: string[]
	verdict: "GREEN"
}

const RP08_EVENT_ARTIFACT = (process.env.AA01C3C4C2_RP08_EVENT_OUT ?? "").trim()
/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3-C1 (W2): subject-bound artifact
 * production requires an EXPLICIT invocation run id and an independently
 * captured clean subject. No default run id is accepted when an artifact
 * output is requested, and the historic `rp13run1` label may never be reused
 * for a fresh run.
 */
const RP13_RUN_ID = (process.env.AA01_RP13_RUN_ID ?? "").trim()
const RP13_EXPECTED_HEAD = (process.env.AA01_RP13_EXPECTED_HEAD ?? "").trim()
const RP13_EXPECTED_TREE = (process.env.AA01_RP13_EXPECTED_TREE ?? "").trim()
const rp08Cases: Rp08CaseRecord[] = []
const flushRp08Artifact = (): void => {
	if (RP08_EVENT_ARTIFACT.length === 0) return
	if (RP13_RUN_ID.length === 0) {
		throw new Error("RP13 artifact production requires an explicit AA01_RP13_RUN_ID invocation identity")
	}
	if (RP13_RUN_ID === "rp13run1") {
		throw new Error("RP13 artifact production: the historic rp13run1 run id may not be relabelled as a fresh pair")
	}
	if (!rp08Subject || rp08Subject.trackedClean !== true) {
		throw new Error("RP13 artifact production: the tracked worktree was not clean at subject capture")
	}
	if (RP13_EXPECTED_HEAD.length > 0 && rp08Subject.head !== RP13_EXPECTED_HEAD) {
		throw new Error(`RP13 artifact production: HEAD ${rp08Subject.head} != independently expected ${RP13_EXPECTED_HEAD}`)
	}
	if (RP13_EXPECTED_TREE.length > 0 && rp08Subject.tree !== RP13_EXPECTED_TREE) {
		throw new Error(`RP13 artifact production: TREE ${rp08Subject.tree} != independently expected ${RP13_EXPECTED_TREE}`)
	}
	writeFileSync(
		RP08_EVENT_ARTIFACT,
		`${JSON.stringify(
			{
				scopeId: "RP08-PENDING-CONSERVATION",
				proofFamily: "M08",
				actId: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3",
				runId: RP13_RUN_ID,
				subject: rp08Subject,
				cases: rp08Cases,
			},
			null,
			"\t",
		)}\n`,
		"utf8",
	)
}
// The subject identity is captured once, at artifact-write time, from git.
let rp08Subject: { head: string; tree: string; trackedClean: boolean } | undefined
const recordRp08Case = (record: Rp08CaseRecord): void => {
	rp08Cases.push(record)
	rp08Subject = rp13Subject()
	flushRp08Artifact()
}

/**
 * Capture an ACTUAL host publication frame at the production serializer
 * boundary via `seam.publish(label)`, and project the phase identity from the
 * emitted `stateJson` (never inferred from fixture-local state).
 */
const captureHostFrame = async (
	seam: HostSeam,
	phase: string,
	label: string,
): Promise<{ record: Rp08FrameRecord; state: Record<string, unknown> }> => {
	const frame = await seam.publish(label)
	const state = JSON.parse(frame.stateJson) as {
		stateVersion?: number
		epoch?: number
		turnState?: { phase?: string; anchorTs?: number }
		clineMessages?: Array<{ type?: string; ts?: number; ask?: string; text?: string; approvalRequestId?: string }>
	}
	const askRows = (state.clineMessages ?? [])
		.filter((m) => m.type === "ask")
		.map((m) => ({ ts: m.ts, text: m.text, approvalRequestId: m.approvalRequestId }))
	const actionable = captureActionableApprovalRequestIdFromState((state.clineMessages ?? []) as never, state.turnState as never)
	const record: Rp08FrameRecord = {
		phase,
		label: frame.label,
		capture: "controlled_flush",
		stateJson: frame.stateJson,
		sha256: frame.sha256,
		stateVersion: frame.stateVersion,
		epoch: frame.epoch,
		turnPhase: frame.turnPhase,
		anchorTs: state.turnState?.anchorTs,
		actionableApprovalRequestId: actionable ?? null,
		askRows,
	}
	return { record, state: state as Record<string, unknown> }
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C3 (W1): deliver a bound response through
 * the REAL host ingress (`seam.deliverIngressRequest` -> core/controller/task/
 * askResponse) while capturing its exact protobuf wire bytes and the pending
 * occurrence it actually targeted at ingress time. The admission count is
 * filled in by the caller after the resulting execution is observed.
 */
const deliverBoundWithCapture = async (
	seam: HostSeam,
	role: string,
	responseType: "yesButtonClicked" | "noButtonClicked",
	approvalRequestId: string | undefined,
	responses: Rp08ResponseRecord[],
): Promise<Rp08ResponseRecord> => {
	const request = boundResponse(responseType, approvalRequestId)
	const encoded = rp13ResponseBytes(request)
	// W2 byte-to-handler join: decode the CAPTURED wire bytes with the
	// authoritative generated codec and deliver THAT decoded request through the
	// real host ingress (core/controller/task/askResponse). This is a
	// byte-to-handler join, not observation of bytes crossing live IPC.
	const decodedRequest = AskResponseRequest.decode(Buffer.from(encoded.bytesBase64, "base64"))
	if (
		decodedRequest.responseType !== responseType ||
		(decodedRequest.approvalRequestId ?? undefined) !== (approvalRequestId ?? undefined)
	) {
		throw new Error(
			`RP13 byte-to-handler join: decoded request (${decodedRequest.responseType}/${String(decodedRequest.approvalRequestId)}) disagrees with captured bytes`,
		)
	}
	const pendingTarget = seam.pendingApprovalOwner()?.approvalRequestId ?? null
	const record: Rp08ResponseRecord = {
		role,
		responseType,
		targetApprovalRequestId: approvalRequestId ?? null,
		...encoded,
		admissionAfter: -1,
		reachedPending: pendingTarget !== null && pendingTarget === (approvalRequestId ?? null),
	}
	responses.push(record)
	await seam.deliverIngressRequest(decodedRequest)
	return record
}
const rp08Limits = [
	"TEST-OBSERVER sequence numbers identify OBSERVATION ORDER only; they are never production occurrence identity.",
	"No OS/native live claim: controlled supervisor, scripted provider, counted executor (declared substitutions).",
	"Frames captured via an explicit controlled flush of the REAL production serializer (SdkController.prototype.flushStateToWebview -> getStateToPostToWebview -> sendStateUpdate); identified as such, not claimed as automatic publications.",
	"Response bytes are the exact protobuf encoding (AskResponseRequest.encode(...).finish()); the captured bytes are decoded with the authoritative generated AskResponseRequest codec and the DECODED request is delivered through the real host ingress (core/controller/task/askResponse) — a byte-to-handler join, not observation of bytes crossing live IPC; the host receipt is an in-process admission count.",
]

describe("C3-C4-C1-C2-C3-C2 W1 — RP-08 independent pending conservation (M08) on the REAL host queue", () => {
	it("RP08-1 M manual pending: J's clean terminal wake (real receipt + compiled-Elm consumption + actual coordinator applicability branch) and a competing ordinary X through the real same-owner ingress conserve M; matching bound M YES admits M once; after settlement the queued X executes and its fresh A is admitted once under its own distinct identity (no stale-token donation)", async () => {
		const sessionId = "task-c3c4c1c2c3c2-rp08-1"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		const capturedFrames: Rp08FrameRecord[] = []
		const capturedResponses: Rp08ResponseRecord[] = []
		try {
			const realSessionEvents = seam.enableRealSessionEvents({
				getPendingPromptCount: (ownerSessionId) => authentic.host.pendingPrompts.count(ownerSessionId ?? sessionId),
			})
			expect(seam.realSessionEventsCoordinator(), "the REAL coordinator is attached").toBe(realSessionEvents)

			seam.setDecisionObserver((record) =>
				authentic.note("approval_decision", {
					toolCallId: record.toolCallId ?? null,
					kind: record.kind ?? null,
					approved: record.approved ?? null,
					source: record.source ?? null,
					inputDigest: record.inputDigest ?? null,
				}),
			)
			seam.setExecutorObserver((admission) =>
				authentic.note("sdk_executor", {
					toolCallId: admission.toolCallId,
					runId: admission.runId ?? null,
					sessionId: admission.sessionId ?? null,
					iteration: admission.iteration ?? null,
				}),
			)

			// J is launched under a valid scoped ALL, then ALL is withdrawn
			// through the REAL mode ingress so M is a genuine DEFAULT manual ASK.
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_rp08_1_j", ["echo rp08-1-j"], true)
			expect(j.jobId, "J carries a managed job identity").toBeTruthy()
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker registered")
			await j.runtimePromise
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")

			// ── 1. M: genuine manual pending, zero admission ──────────────
			authentic.steps.push(toolCallStep("tc_rp08_1_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({ sessionId, prompt: "manual M pending (RP08 witness)" } as never)
			const pendingM = await waitForPendingApproval(seam, "tc_rp08_1_m")
			const epochAtM = seam.minter.epoch
			const taskIdAtM = seam.task.taskId
			expect(
				pendingM.approvalRequestId,
				"RP08_OWNED_PENDING_IDENTITY_CONSERVED: M carries a source-minted approvalRequestId",
			).toBeTruthy()
			expect(typeof pendingM.messageTs, "RP08_OWNED_PENDING_IDENTITY_CONSERVED: M carries a source-minted messageTs").toBe(
				"number",
			)
			const decisionM = seam.decisions.find((d) => d.toolCallId === "tc_rp08_1_m")
			expect(decisionM?.kind, "M's selected authority outcome is a manual ASK").toBe("ask")
			expect(decisionM?.approved, "M is not auto-approved").toBe(false)
			expect(decisionM?.source).toBe("host_mode_manual")
			expect(decisionM?.inputDigest, "M's selected input digest was captured by the real decision").toBeTruthy()
			expect(admissionsFor(seam, "tc_rp08_1_m"), "M pending at zero admissions").toBe(0)
			// ── F1: M becomes pending — ACTUAL host publication ──────────
			const f1 = await captureHostFrame(seam, "F1_M_pending", "RP13_F1_M_pending")
			capturedFrames.push(f1.record)
			expect(
				f1.record.actionableApprovalRequestId,
				"F1: published frame's actionable approval is M's own pending identity",
			).toBe(pendingM.approvalRequestId)
			expect(f1.record.turnPhase, "F1: published turnState is awaiting_approval").toBe("awaiting_approval")
			expect(f1.record.anchorTs, "F1: published turnState anchors on M's messageTs").toBe(pendingM.messageTs)
			expect(
				(f1.record.askRows ?? []).some(
					(row) =>
						row.ts === pendingM.messageTs &&
						row.approvalRequestId === pendingM.approvalRequestId &&
						row.text === `head -20 ${seam.pkgPath}`,
				),
				"F1: published ask row carries M's own identity and text",
			).toBe(true)
			expect(admissionsFor(seam, "tc_rp08_1_m"), "F1: zero M admissions at the pending phase").toBe(0)
			authentic.note("pending_ask", {
				role: "M",
				toolCallId: pendingM.toolCallId,
				approvalRequestId: pendingM.approvalRequestId ?? null,
				messageTs: pendingM.messageTs,
				decisionInputDigest: decisionM?.inputDigest ?? null,
			})
			const phaseBefore = seam.turnStateTracker.currentPhase
			const callsBefore = seam.sessionEventsCalls()
			// ── 2. J clean terminal while M active ────────────────────────
			j.spawned.stdout = "rp08-1-j-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.jobId === j.jobId),
				"the real host queue to enqueue J's terminal wake while M is pending",
			)
			const jEnqueued = authentic.observations.enqueued.filter((o) => o.jobId === j.jobId)
			expect(jEnqueued.length, "RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION: one durable queue entry with J lineage").toBe(1)
			expect(jEnqueued[0]!.delivery).toBe("queue")
			expect(jEnqueued[0]!.promptId, "J's queue entry owns a source-minted promptId").toBeTruthy()
			expect(
				bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length,
				"the production-selected compiled-Elm consumption authority decided once",
			).toBe(1)
			await waitFor(
				() => seam.sessionEventsCalls().continuation >= callsBefore.continuation + 1,
				"the real terminal-settlement ingress to execute the continuation re-evaluation on the ACTUAL coordinator",
			)
			await waitFor(
				() => seam.sessionEventsCalls().completionBarrier >= callsBefore.completionBarrier + 1,
				"the real terminal-idle ingress to execute the completion-barrier re-evaluation on the ACTUAL coordinator",
			)
			// The executed CB-1 applicability branch on the REAL coordinator: no
			// marker manufactured, no phase write, no completion released.
			expect(
				realSessionEvents.getDeferredContinuationForTesting(),
				"the held decision manufactured no deferred-continuation marker",
			).toBeUndefined()
			expect(
				realSessionEvents.getCurrentDeferredCompletionBarrier(),
				"the held decision registered no completion barrier",
			).toBeUndefined()
			expect(seam.turnStateTracker.currentPhase, "the held decision wrote no phase").toBe(phaseBefore)
			authentic.note("terminal_receipt", {
				role: "J",
				jobId: j.jobId,
				promptId: jEnqueued[0]!.promptId ?? null,
				terminalCommittedEvents: bg.lifecycleEventsReceived.filter(
					(e) => e.jobId === j.jobId && e.event === "command_job_terminal_committed",
				).length,
			})

			// Awaited lifecycle: the enqueue's scheduleDrain microtask has run and
			// returned at the REAL `!session.agent.canStartRun()` guard.
			const heldAfterJ = await authentic.host.pendingPrompts.list({ sessionId })
			expect(heldAfterJ.length, "the authoritative queue holds J's entry while M is pending").toBe(1)
			expect((heldAfterJ[0] as { jobId?: string }).jobId).toBe(j.jobId)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 1 })
			expect(
				authentic.observations.claimed.filter((o) => o.jobId === j.jobId).length,
				"no claim of J while M pending",
			).toBe(0)
			expect(
				authentic.observations.dispatched.filter((o) => o.jobId === j.jobId).length,
				"no dispatch of J while M pending",
			).toBe(0)
			expect(
				authentic.observations.runStarted.filter((o) => o.jobId === j.jobId).length,
				"no J-correlated runtime/provider start while M pending",
			).toBe(0)
			expect(authentic.observations.runStarted.length, "only M's own in-flight turn has started").toBe(1)
			const ownerAfterJ = seam.pendingApprovalOwner()
			expect(
				ownerAfterJ?.toolCallId,
				"RP08_OWNED_PENDING_IDENTITY_CONSERVED: M owner unchanged after the terminal wake",
			).toBe("tc_rp08_1_m")
			expect(
				ownerAfterJ?.approvalRequestId,
				"RP08_OWNED_PENDING_IDENTITY_CONSERVED: M approvalRequestId unchanged after the terminal wake",
			).toBe(pendingM.approvalRequestId)
			expect(
				ownerAfterJ?.messageTs,
				"RP08_OWNED_PENDING_IDENTITY_CONSERVED: M messageTs unchanged after the terminal wake",
			).toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_rp08_1_m"), "the terminal wake did not admit M").toBe(0)
			// ── F2: J terminal/wake held — ACTUAL host publication ───────
			const f2 = await captureHostFrame(seam, "F2_J_terminal_held", "RP13_F2_J_terminal_held")
			capturedFrames.push(f2.record)
			expect(f2.record.actionableApprovalRequestId, "F2: M remains the actionable approval after the terminal wake").toBe(
				pendingM.approvalRequestId,
			)
			expect(f2.record.anchorTs, "F2: published anchor is still M's messageTs").toBe(pendingM.messageTs)
			expect((heldAfterJ[0] as { jobId?: string }).jobId, "F2: queued J entry is linked to the real jobId").toBe(j.jobId)
			expect(jEnqueued[0]!.promptId, "F2: the queued J entry carries its source-minted promptId").toBeTruthy()
			expect(admissionsFor(seam, "tc_rp08_1_m"), "F2: zero M admissions while holding").toBe(0)
			// ── 3. competing ordinary X through the legitimate same-owner ingress ──
			await authentic.host.runTurn({ sessionId, prompt: "ordinary competing X while M is pending" } as never)
			await waitFor(
				() => authentic.observations.enqueued.filter((o) => o.sessionId === sessionId).length === 2,
				"the real host queue to enqueue the competing ordinary X behind M",
			)
			const xEntries = authentic.observations.enqueued.filter((o) => o.sessionId === sessionId && o.jobId === undefined)
			expect(xEntries.length, "exactly one queued X entry through the real busy guard").toBe(1)
			expect(xEntries[0]!.delivery, "the real host resolves the busy interactive input to queue").toBe("queue")
			expect(xEntries[0]!.promptId, "X's queue entry owns a source-minted promptId").toBeTruthy()
			const heldBeforeSettlement = await authentic.host.pendingPrompts.list({ sessionId })
			expect(heldBeforeSettlement.length, "the authoritative queue holds BOTH J and X before M settles").toBe(2)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 2 })
			const preSettlement = {
				claimed: authentic.observations.claimed.length,
				dispatched: authentic.observations.dispatched.length,
				runtimeTurnsStarted: authentic.observations.runStarted.length,
				mAdmissions: admissionsFor(seam, "tc_rp08_1_m"),
				allExecutorInvocations: seam.executorInvocations.length,
			}
			authentic.note("pre_settlement_counts", { role: "RP08", ...preSettlement })
			expect(
				preSettlement,
				"RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION: zero claim/dispatch/runtime/provider/executor entry before M settlement",
			).toEqual({
				claimed: 0,
				dispatched: 0,
				runtimeTurnsStarted: 1,
				mAdmissions: 0,
				allExecutorInvocations: 0,
			})
			const ownerAfterX = seam.pendingApprovalOwner()
			expect(
				ownerAfterX?.approvalRequestId,
				"RP08_OWNED_PENDING_IDENTITY_CONSERVED: competing ingress conserved M's pending identity",
			).toBe(pendingM.approvalRequestId)
			expect(ownerAfterX?.messageTs).toBe(pendingM.messageTs)
			expect(seam.turnStateTracker.currentPhase).toBe(phaseBefore)
			expect(seam.minter.epoch, "epoch conserved across terminal wake and competing ingress").toBe(epochAtM)
			expect(seam.task.taskId, "task identity conserved across terminal wake and competing ingress").toBe(taskIdAtM)
			// ── F3: X ordinary ingress queued — ACTUAL host publication ──
			const f3 = await captureHostFrame(seam, "F3_X_ordinary_queued", "RP13_F3_X_ordinary_queued")
			capturedFrames.push(f3.record)
			expect(f3.record.actionableApprovalRequestId, "F3: M remains the actionable approval after X is queued").toBe(
				pendingM.approvalRequestId,
			)
			expect(f3.record.anchorTs, "F3: published anchor is still M's messageTs").toBe(pendingM.messageTs)
			expect(heldBeforeSettlement.length, "F3: authoritative queue holds both J and X before M settles").toBe(2)
			expect(String(xEntries[0]!.promptId ?? ""), "F3: X's queue entry carries its own promptId").toBeTruthy()
			expect(admissionsFor(seam, "tc_rp08_1_m"), "F3: zero M admissions while X is queued").toBe(0)
			// ── 4. matching bound M YES enters M exactly once ─────────────
			authentic.steps.push(() => {
				// M's post-decision provider request: finish M, then queue the
				// drained entries' OWN scripted steps (J wake turn finishes;
				// X's turn emits fresh A; A's continuation finishes).
				authentic.steps.push(
					finishStep,
					toolCallStep("tc_rp08_1_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
					finishStep,
				)
				return finishStep()
			})
			const mYes = await deliverBoundWithCapture(
				seam,
				"M",
				"yesButtonClicked",
				pendingM.approvalRequestId,
				capturedResponses,
			)
			expect(mYes.reachedPending, "M YES targeted the actual pending M occurrence at ingress").toBe(true)
			await runMPromise
			expect(
				admissionsFor(seam, "tc_rp08_1_m"),
				"RP08_OWNED_M_SETTLEMENT_CARDINALITY: matching bound M YES admits M exactly once",
			).toBe(1)
			mYes.admissionAfter = admissionsFor(seam, "tc_rp08_1_m")
			// ── F4: M settles — ACTUAL host publication ─────────────────
			const f4 = await captureHostFrame(seam, "F4_M_settled", "RP13_F4_M_settled")
			capturedFrames.push(f4.record)
			expect(
				f4.record.actionableApprovalRequestId,
				"F4: M is no longer the actionable approval after matching YES",
			).not.toBe(pendingM.approvalRequestId)
			expect(admissionsFor(seam, "tc_rp08_1_m"), "F4: M admitted exactly once").toBe(1)

			// ── post-settlement: queued entries run under their own authority ──
			await waitFor(
				() => authentic.observations.claimed.some((o) => o.jobId === j.jobId),
				"the real queue to claim J's entry after M's lawful settlement",
			)
			await waitFor(
				() => authentic.observations.claimed.some((o) => o.sessionId === sessionId && o.jobId === undefined),
				"the real queue to claim the competing X after M's lawful settlement",
			)
			const claimedOrder = authentic.observations.claimed.map((o) => ({
				jobId: o.jobId ?? null,
				promptId: o.promptId ?? null,
			}))
			expect(claimedOrder.length, "exactly two queued entries claimed after settlement").toBe(2)
			expect(claimedOrder[0]!.jobId, "J's wake entry is claimed first with its own promptId").toBe(j.jobId)
			expect(claimedOrder[0]!.promptId).toBe(jEnqueued[0]!.promptId)
			expect(claimedOrder[1]!.promptId, "X's entry is claimed second with its own promptId").toBe(xEntries[0]!.promptId)

			const pendingA = await waitForPendingApproval(seam, "tc_rp08_1_a")
			expect(
				pendingA.approvalRequestId,
				"RP08_FRESH_POST_SETTLEMENT_ADMISSION: fresh A owns its own source-minted approvalRequestId",
			).toBeTruthy()
			expect(
				pendingA.approvalRequestId,
				"RP08_FRESH_POST_SETTLEMENT_ADMISSION: fresh A did not inherit M's pending identity",
			).not.toBe(pendingM.approvalRequestId)
			expect(admissionsFor(seam, "tc_rp08_1_a"), "fresh A owns no admission before its own bound decision").toBe(0)
			const decisionA = seam.decisions.find((d) => d.toolCallId === "tc_rp08_1_a")
			expect(decisionA?.kind).toBe("ask")
			expect(decisionA?.source).toBe("host_mode_manual")
			authentic.note("pending_ask", {
				role: "A",
				toolCallId: pendingA.toolCallId,
				approvalRequestId: pendingA.approvalRequestId ?? null,
				messageTs: pendingA.messageTs,
				decisionInputDigest: decisionA?.inputDigest ?? null,
			})
			// ── F5: queue drains and A awaits — ACTUAL host publication ─
			const f5 = await captureHostFrame(seam, "F5_A_awaits", "RP13_F5_A_awaits")
			capturedFrames.push(f5.record)
			expect(
				f5.record.actionableApprovalRequestId,
				"F5: published frame's actionable approval is A's own pending identity",
			).toBe(pendingA.approvalRequestId)
			expect(f5.record.anchorTs, "F5: published anchor is A's messageTs").toBe(pendingA.messageTs)
			expect(
				(f5.record.askRows ?? []).some(
					(row) => row.ts === pendingA.messageTs && row.approvalRequestId === pendingA.approvalRequestId,
				),
				"F5: published ask row carries A's own identity",
			).toBe(true)
			expect(pendingA.approvalRequestId, "F5: A's identity is distinct from M's (never masked)").not.toBe(
				pendingM.approvalRequestId,
			)
			expect(admissionsFor(seam, "tc_rp08_1_a"), "F5: zero A admissions before its own bound decision").toBe(0)
			// No stale identity donation: M's settled token cannot settle fresh A.
			const staleM = await deliverBoundWithCapture(
				seam,
				"M_stale_after_settle",
				"yesButtonClicked",
				pendingM.approvalRequestId,
				capturedResponses,
			)
			await sleep(30)
			expect(staleM.reachedPending, "stale M token targeted no live pending occurrence at ingress").toBe(false)
			staleM.admissionAfter = admissionsFor(seam, "tc_rp08_1_a")
			expect(admissionsFor(seam, "tc_rp08_1_a"), "M's settled token donates no authority to fresh A").toBe(0)
			expect(
				seam.pendingApprovalOwner()?.approvalRequestId,
				"fresh A's pending identity unchanged by the stale token",
			).toBe(pendingA.approvalRequestId)

			// fresh A's OWN current bound YES admits it exactly once.
			const aYes = await deliverBoundWithCapture(
				seam,
				"A",
				"yesButtonClicked",
				pendingA.approvalRequestId,
				capturedResponses,
			)
			expect(aYes.reachedPending, "A YES targeted the actual pending A occurrence at ingress").toBe(true)
			await waitFor(
				() => admissionsFor(seam, "tc_rp08_1_a") === 1,
				"RP08_FRESH_POST_SETTLEMENT_ADMISSION: fresh A's single admission under its own bound authority",
			)
			aYes.admissionAfter = admissionsFor(seam, "tc_rp08_1_a")
			expect(seam.pendingApprovalOwner(), "no phantom pending remains").toBeUndefined()
			await waitFor(() => authentic.host.pendingPrompts.count(sessionId).count === 0, "the real queue to drain to zero")
			expect(admissionsFor(seam, "tc_rp08_1_m"), "RP08_OWNED_M_SETTLEMENT_CARDINALITY: no duplicate M admission").toBe(1)
			expect(
				seam.executorInvocations.length,
				"exactly two source-owned executor entries in the whole witness (M and A)",
			).toBe(2)
			// ── F6: A settles — ACTUAL final host publication ───────────
			const f6 = await captureHostFrame(seam, "F6_A_settled", "RP13_F6_A_settled")
			capturedFrames.push(f6.record)
			expect(f6.record.actionableApprovalRequestId, "F6: no actionable phantom approval remains after A settles").toBeNull()
			expect(seam.pendingApprovalOwner(), "F6: no phantom pending coordinator slot remains").toBeUndefined()

			// Ordered counter relation over the REAL production hooks: the queue
			// insertions and of the pre-settlement window precede M's own
			// admission, and the first queue claim follows it.
			const seqOf = (predicate: (e: OrderedObservation) => boolean): number => authentic.ordered.find(predicate)?.seq ?? -1
			const jEnqueueSeq = seqOf((e) => e.kind === "queue_enqueue" && e.jobId === j.jobId)
			const xEnqueueSeq = seqOf((e) => e.kind === "queue_enqueue" && e.promptId === xEntries[0]!.promptId)
			const mExecutorSeq = seqOf((e) => e.kind === "sdk_executor" && e.toolCallId === "tc_rp08_1_m")
			const aExecutorSeq = seqOf((e) => e.kind === "sdk_executor" && e.toolCallId === "tc_rp08_1_a")
			const firstClaimSeq = seqOf((e) => e.kind === "queue_claim")
			expect(jEnqueueSeq).toBeGreaterThan(0)
			expect(xEnqueueSeq, "X's queue insertion precedes M settlement").toBeGreaterThan(jEnqueueSeq)
			expect(
				mExecutorSeq,
				"RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION: M's own executor entry precedes any claim of the queued occurrences",
			).toBeGreaterThan(xEnqueueSeq)
			expect(firstClaimSeq, "the first queue claim follows M's settlement entry, not precedes it").toBeGreaterThan(
				mExecutorSeq,
			)
			expect(aExecutorSeq, "fresh A's executor entry follows the post-settlement claims").toBeGreaterThan(firstClaimSeq)
			recordRp08Case({
				caseId: "RP08-1",
				scope: "joined RP-08 independent pending conservation witness (M manual pending; J clean terminal wake; competing ordinary X; matching bound YES; fresh post-settlement A under its own authority)",
				events: authentic.ordered,
				identities: {
					sessionId,
					taskId: taskIdAtM,
					epoch: epochAtM,
					m: {
						toolCallId: pendingM.toolCallId,
						approvalRequestId: pendingM.approvalRequestId ?? "UNOBSERVED",
						messageTs: pendingM.messageTs,
						decisionInputDigest: decisionM?.inputDigest ?? "UNOBSERVED",
					},
					j: {
						jobId: j.jobId,
						promptId: jEnqueued[0]!.promptId ?? "UNOBSERVED",
						delivery: jEnqueued[0]!.delivery ?? null,
					},
					x: {
						promptId: xEntries[0]!.promptId ?? "UNOBSERVED",
						delivery: xEntries[0]!.delivery ?? null,
						jobId: "UNOBSERVED_ABSENT_FOR_ORDINARY_FOLLOWUP",
					},
					a: {
						toolCallId: pendingA.toolCallId,
						approvalRequestId: pendingA.approvalRequestId ?? "UNOBSERVED",
						messageTs: pendingA.messageTs,
						decisionInputDigest: decisionA?.inputDigest ?? "UNOBSERVED",
					},
				},
				counts: {
					enqueued: authentic.observations.enqueued.length,
					claimed: authentic.observations.claimed.length,
					dispatched: authentic.observations.dispatched.length,
					runtimeTurnsStarted: authentic.observations.runStarted.length,
					mAdmissions: admissionsFor(seam, "tc_rp08_1_m"),
					aAdmissions: admissionsFor(seam, "tc_rp08_1_a"),
					executorInvocations: seam.executorInvocations.length,
					preSettlementClaimed: preSettlement.claimed,
					preSettlementRuntimeTurnsStarted: preSettlement.runtimeTurnsStarted,
				},
				frames: capturedFrames,
				responses: capturedResponses,
				limits: rp08Limits,
				verdict: "GREEN",
			})
		} finally {
			await authentic.host.dispose()
			await bg.dispose()
			seam.cleanup()
		}
	}, 60_000)
	it("RP08-2 NO control: a matching bound NO settles M at exactly zero admissions; the queued J/X entries execute only after M's lawful turn settlement under their own authority", async () => {
		const sessionId = "task-c3c4c1c2c3c2-rp08-2"
		const { seam, bg } = await makeSeam(sessionId, { backgroundJoinMode: "yield" })
		const authentic = await makeAuthenticHost(seam, sessionId)
		const capturedFrames: Rp08FrameRecord[] = []
		const capturedResponses: Rp08ResponseRecord[] = []
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_rp08_2_j", ["echo rp08-2-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker registered")
			await j.runtimePromise
			await seam.driveSessionAutoApprovalOverride("none")

			authentic.steps.push(toolCallStep("tc_rp08_2_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }))
			const runMPromise = authentic.host.runTurn({ sessionId, prompt: "manual M for the RP08 NO control" } as never)
			const pendingM = await waitForPendingApproval(seam, "tc_rp08_2_m")
			expect(admissionsFor(seam, "tc_rp08_2_m"), "M pending at zero admissions").toBe(0)

			j.spawned.stdout = "rp08-2-j-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => authentic.observations.enqueued.some((o) => o.jobId === j.jobId),
				"J's terminal wake to be enqueued while M is pending",
			)
			await authentic.host.runTurn({ sessionId, prompt: "competing X while M is pending (NO control)" } as never)
			await waitFor(
				() => authentic.observations.enqueued.filter((o) => o.sessionId === sessionId).length === 2,
				"the competing ordinary X to be queued behind M",
			)
			expect(authentic.host.pendingPrompts.count(sessionId)).toEqual({ available: true, count: 2 })
			expect(authentic.observations.claimed.length, "no claim before M settles").toBe(0)
			expect(seam.pendingApprovalOwner()?.approvalRequestId, "M pending identity conserved before settlement").toBe(
				pendingM.approvalRequestId,
			)

			// ── F1(NO-pending): RP08-2's own M pending — ACTUAL host publication ──
			// W2: the deferred actionable pre-NO frame for THIS case's own
			// distinct task/occurrence (never reusing RP08-1's M identity).
			const f1No = await captureHostFrame(seam, "F1_M_pending", "RP13_RP08_2_F1_M_pending")
			capturedFrames.push(f1No.record)
			expect(
				f1No.record.actionableApprovalRequestId,
				"F1(NO): RP08-2's own M is the actionable approval before the bound NO",
			).toBe(pendingM.approvalRequestId)
			expect(f1No.record.anchorTs, "F1(NO): published anchor is RP08-2 M's messageTs").toBe(pendingM.messageTs)
			expect(f1No.record.turnPhase, "F1(NO): committed phase is awaiting_approval").toBe("awaiting_approval")
			expect(admissionsFor(seam, "tc_rp08_2_m"), "F1(NO): M pending at zero admissions").toBe(0)

			authentic.steps.push(() => {
				authentic.steps.push(finishStep, finishStep)
				return finishStep()
			})
			const mNo = await deliverBoundWithCapture(seam, "M", "noButtonClicked", pendingM.approvalRequestId, capturedResponses)
			expect(mNo.reachedPending, "M NO targeted the actual pending M occurrence at ingress").toBe(true)
			await runMPromise
			expect(
				admissionsFor(seam, "tc_rp08_2_m"),
				"RP08_OWNED_M_SETTLEMENT_CARDINALITY: matching bound NO leaves M at exactly zero admissions",
			).toBe(0)
			mNo.admissionAfter = admissionsFor(seam, "tc_rp08_2_m")
			// ── F4(NO): M settles at zero — ACTUAL host publication ─────
			const f4No = await captureHostFrame(seam, "F4_M_settled_no", "RP13_F4_M_settled_no")
			capturedFrames.push(f4No.record)
			expect(
				f4No.record.actionableApprovalRequestId,
				"F4(NO): M is no longer the actionable approval after matching NO",
			).not.toBe(pendingM.approvalRequestId)
			expect(admissionsFor(seam, "tc_rp08_2_m"), "F4(NO): M stays at zero admissions").toBe(0)

			await waitFor(
				() => authentic.observations.claimed.length >= 2,
				"both queued entries claimed after M's lawful turn settlement",
			)
			await waitFor(() => authentic.host.pendingPrompts.count(sessionId).count === 0, "the real queue to drain to zero")
			expect(seam.pendingApprovalOwner(), "no phantom pending remains").toBeUndefined()
			expect(admissionsFor(seam, "tc_rp08_2_m"), "M stays at zero admissions after the queue drained").toBe(0)
			expect(seam.executorInvocations.length, "zero executor entries in the NO control").toBe(0)

			recordRp08Case({
				caseId: "RP08-2",
				scope: "RP-08 NO control: matching bound NO settles M at zero admissions; queued J/X execute after M's lawful turn settlement",
				events: authentic.ordered,
				identities: {
					sessionId,
					m: {
						toolCallId: pendingM.toolCallId,
						approvalRequestId: pendingM.approvalRequestId ?? "UNOBSERVED",
						messageTs: pendingM.messageTs,
					},
					j: { jobId: j.jobId },
				},
				counts: {
					enqueued: authentic.observations.enqueued.length,
					claimed: authentic.observations.claimed.length,
					dispatched: authentic.observations.dispatched.length,
					runtimeTurnsStarted: authentic.observations.runStarted.length,
					mAdmissions: admissionsFor(seam, "tc_rp08_2_m"),
					executorInvocations: seam.executorInvocations.length,
				},
				frames: capturedFrames,
				responses: capturedResponses,
				limits: rp08Limits,
				verdict: "GREEN",
			})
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
