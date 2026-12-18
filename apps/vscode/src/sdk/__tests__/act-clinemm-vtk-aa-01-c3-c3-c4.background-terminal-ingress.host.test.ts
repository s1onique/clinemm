/**
 * ACT-CLINEMM-VTK-AA-01-C3-C3-C4 — Background Terminal Ingress and Pending
 * Conservation (W1 P12 + W2 P13).
 *
 * Real production seam composition (shared fixture
 * `fixtures/aa01-c3-c3-c2-host-response-seam.ts`):
 *   - real production authorization closures + SessionAutoApprovalStore +
 *     SdkInteractionCoordinator + core askResponse ingress + counted executor
 *     (ordinary command A / manual approval M);
 *   - production `createVscodeExtraTools` -> real `run_commands`/`command_status`
 *     -> REAL `CommandJobManager` (controlled supervisor + postcondition probe)
 *     -> REAL `BackgroundNotifyCoordinator` with the PRODUCTION-SELECTED Elm
 *     consumption authority (no `consumeTerminalAuthority` override)
 *     -> REAL `buildSdkControllerEnqueueTerminalWake` (queued transport double
 *     records the send input only) -> REAL `AgentRuntime` + scripted provider.
 *
 * Declared substitutions: scripted model provider, counted OS executor,
 * controlled supervisor/terminal-postcondition probe (no real process launch),
 * fixture `this` for SdkController prototype methods, inert StateManager
 * reader, stable active-session read, session-host `sdkHost.send` transport
 * double, the fixture `onCommandJobLifecycle` wrapper (calls the EXACT
 * exported production consumer `recordTerminalReceiptFromLifecycle` plus
 * `Controller.maybeReevaluateDeferredContinuationOnTerminalSettlement`).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. NOT_LIVE. No OS execution claimed.
 */
import type { AgentModelEvent } from "@cline/shared"
import { approvalRequestIdFields } from "@shared/approval-response-emission"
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

async function waitFor(predicate: () => boolean, what: string, attempts = 1000): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`C3-C3-C4: timed out waiting for ${what}`)
}

const runCommandsStep =
	(toolCallId: string, input: Record<string, unknown>): (() => AgentModelEvent[]) =>
	() =>
		[
			{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input: input as never },
			{ type: "finish", reason: "tool-calls" },
		] as AgentModelEvent[]

const finish = (): AgentModelEvent[] => finishStep()

const admissionsFor = (seam: HostSeam, toolCallId: string): number =>
	seam.executorInvocations.filter((a) => a.toolCallId === toolCallId).length

const waitForPendingApproval = async (seam: HostSeam, toolCallId: string): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 400; guard++) {
		const owner = seam.pendingApprovalOwner()
		if (owner && owner.toolCallId === toolCallId) return owner
		await sleep(5)
	}
	throw new Error(`C3-C3-C4: no pending approval was observed for ${toolCallId}`)
}

const boundResponse = (responseType: "yesButtonClicked" | "noButtonClicked", approvalRequestId: string | undefined) =>
	AskResponseRequest.create({
		responseType,
		...approvalRequestIdFields(approvalRequestId),
	})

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
	const runtime = bg.buildBackgroundRuntime([runCommandsStep(toolCallId, input), finish])
	const runtimePromise = runtime.run(`launch ${toolCallId}`)
	await waitFor(() => bg.spawnedSupervisors.length >= 1, `the job ${toolCallId} to spawn a controlled supervisor`)
	const spawned = bg.spawnedSupervisors[bg.spawnedSupervisors.length - 1]!
	await waitFor(() => bg.manager.getActiveJobIds().length >= 1, `the job ${toolCallId} to be active in the manager`)
	const jobId = bg.manager.getActiveJobIds()[bg.manager.getActiveJobIds().length - 1]!
	return { runtimePromise, jobId, spawned }
}

function terminalEventFor(bg: BackgroundComposition, jobId: string) {
	const event = bg.lifecycleEventObjects.find((e) => e.jobId === jobId && e.event === "command_job_terminal_committed")
	if (!event) throw new Error(`C3-C3-C4: no command_job_terminal_committed event recorded for ${jobId}`)
	return event
}

describe("C3-C3-C4 W1 — P12 authentic background terminal ingress -> ordinary command A", () => {
	it("B12-1 non-notify background J (same owner) terminalizes through real manager/receipt/publication; A under scoped ALL admits once with no own pending", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b12-1", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")

			const j = await launchBackgroundJob(bg, "tc_b12_1_j", [`head -20 ${seam.pkgPath}`])
			expect(j.jobId, "J carries a managed job identity").toBeTruthy()
			expect(seam.pendingApprovalOwner(), "J under scoped ALL has no manual pending").toBeUndefined()
			await waitFor(() => bg.backgroundProjection()[j.jobId] === "running", "J start to publish the running projection")
			expect(bg.backgroundRunning()).toBe(true)
			await j.runtimePromise
			await waitFor(
				() => bg.runObservations.some((o) => o.includes(j.jobId)),
				"the running envelope carrying J's job identity",
			)

			// J cleanly terminalizes through the real manager finalize boundary.
			j.spawned.stdout = "c3c3c4-b12-1-done\n"
			j.spawned.resolveExit(0)

			await waitFor(
				() => bg.backgroundProjection()[j.jobId] === "exited",
				"J terminal projection publication to the controller state",
			)
			expect(
				bg.lifecycleEventsReceived.filter((e) => e.jobId === j.jobId && e.event === "command_job_terminal_committed")
					.length,
			).toBe(1)
			const terminalEvent = terminalEventFor(bg, j.jobId)
			expect(terminalEvent.jobState).toBe("exited")
			expect(bg.backgroundProjection()[j.jobId]).toBe("exited")
			expect(bg.backgroundOwners()[j.jobId], "launch-time owner conserved").toBe(seam.currentSessionId())
			await waitFor(() => !bg.backgroundRunning(), "no running background job remains")

			// Ordinary command A under the SAME valid scoped ALL.
			const runtimeA = seam.buildRuntime([
				toolCallStep("tc_b12_1_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeA.run("ordinary A after completed J")
			expect(admissionsFor(seam, "tc_b12_1_a"), "A admits exactly once").toBe(1)
			expect(seam.pendingApprovalOwner(), "A owns no pending approval").toBeUndefined()
			const decisionA = seam.decisions.find((d) => d.toolCallId === "tc_b12_1_a")
			expect(decisionA?.approved, "A allowed by the real authority decision").toBe(true)
			expect(decisionA?.kind, "A decision is an allow under scoped ALL").toBe("allow")

			// J's settled identity is preserved.
			const status = await bg.manager.status({ jobId: j.jobId, waitMs: 0 })
			expect(status.ok).toBe(true)
			if (status.ok) {
				expect(status.snapshot.state).toBe("exited")
				expect(status.snapshot.exitCode).toBe(0)
			}
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B12-2 notify-on-completion J reaches the real terminal wake path (marker, Elm consume decision, queued transport, ack); A admits once with no inherited ASK", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b12-2", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b12_2_j", ["echo c3c3c4-notify-j"], true)
			await waitFor(
				() => bg.notifyCoordinator.hasActiveNotify(j.jobId),
				"the notify marker to be registered by the production run_commands tool",
			)
			expect(bg.launchedBackgroundJobs).toContain(j.jobId)
			await j.runtimePromise

			j.spawned.stdout = "c3c3c4-b12-2-notify-done\n"
			j.spawned.resolveExit(0)

			await waitFor(
				() => bg.wakeTransportEvents.some((w) => w.jobId === j.jobId),
				"the terminal wake to reach the queued host transport",
			)
			const drains = bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained")
			expect(drains.length, "production Elm consumption authority decides once").toBe(1)

			const wakes = bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId)
			expect(wakes.length, "exactly one queued wake handed to the transport").toBe(1)
			expect(wakes[0]!.delivery).toBe("queue")
			expect(wakes[0]!.sessionId).toBe(seam.currentSessionId())
			expect(bg.notifyCoordinator.wasWakeDelivered(j.jobId), "transport ack recorded by coordinator").toBe(true)
			expect(bg.notifyCoordinator.isWakeAuthoritySettled(j.jobId), "wake authority settled").toBe(true)
			expect(seam.pendingApprovalOwner(), "terminal wake is not an approval and creates no pending").toBeUndefined()

			const runtimeA = seam.buildRuntime([
				toolCallStep("tc_b12_2_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeA.run("ordinary A after notify terminal wake")
			expect(admissionsFor(seam, "tc_b12_2_a")).toBe(1)
			expect(seam.decisions.find((d) => d.toolCallId === "tc_b12_2_a")?.approved).toBe(true)
			expect(seam.pendingApprovalOwner(), "no inherited ASK from the wake path").toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B12-3 joined J (production join mode) delivers its terminal inline with no forced wake; A admits once with no own pending", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b12-3", { backgroundJoinMode: "join" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b12_3_j", ["echo c3c3c4-join-j"])
			j.spawned.stdout = "c3c3c4-b12-3-done\n"
			j.spawned.resolveExit(0)
			await j.runtimePromise

			await waitFor(
				() => bg.lifecycleEventsReceived.some((e) => e.jobId === j.jobId && e.event === "command_job_terminal_committed"),
				"the joined job's real terminal lifecycle event",
			)
			expect(bg.runObservations.join("\n"), "joined terminal result delivered inline").toContain("c3c3c4-b12-3-done")
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length, "join does not force a wake").toBe(0)
			expect(bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length).toBe(0)
			expect(
				bg.notifyCoordinator.unconsumedTerminalCountForOwner(seam.currentSessionId(), seam.task.taskId),
				"joined invocation leaves no unconsumed held observation obligation",
			).toBe(0)

			const runtimeA = seam.buildRuntime([
				toolCallStep("tc_b12_3_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeA.run("ordinary A after joined terminal")
			expect(admissionsFor(seam, "tc_b12_3_a")).toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B12-4 manual control after completed J: real mode ingress withdraws ALL -> owned ASK with 0 admissions until bound YES (1), NO stays 0", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b12-4", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b12_4_j", ["echo c3c3c4-b12-4-j"])
			await waitFor(() => bg.backgroundProjection()[j.jobId] === "running", "J running projection")
			await j.runtimePromise
			j.spawned.stdout = "c3c3c4-b12-4-done\n"
			j.spawned.resolveExit(0)
			await waitFor(() => bg.backgroundProjection()[j.jobId] === "exited", "J terminal publication")

			// Real mode ingress withdraws the scoped ALL before A.
			await seam.driveSessionAutoApprovalOverride("none")
			expect(seam.boundOverride()).toBe("none")

			const runtimeA1 = seam.buildRuntime([
				toolCallStep("tc_b12_4_a1", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runA1 = runtimeA1.run("manual A1 after completed J")
			const pendingA1 = await waitForPendingApproval(seam, "tc_b12_4_a1")
			expect(pendingA1.approvalRequestId, "owned ASK carries an immutable approvalRequestId").toBeTruthy()
			expect(admissionsFor(seam, "tc_b12_4_a1"), "no ambient grant from the completed job").toBe(0)
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingA1.approvalRequestId))
			await runA1
			expect(admissionsFor(seam, "tc_b12_4_a1"), "bound YES admits exactly once").toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			const runtimeA2 = seam.buildRuntime([
				toolCallStep("tc_b12_4_a2", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runA2 = runtimeA2.run("manual A2 NO control")
			const pendingA2 = await waitForPendingApproval(seam, "tc_b12_4_a2")
			expect(admissionsFor(seam, "tc_b12_4_a2")).toBe(0)
			await seam.deliverIngressRequest(boundResponse("noButtonClicked", pendingA2.approvalRequestId))
			await runA2
			expect(admissionsFor(seam, "tc_b12_4_a2"), "NO leaves 0 admissions").toBe(0)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B12-5 duplicate/delayed terminal receipt replay and repeated status observation are idempotent: no duplicate wake/consumption/pending", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b12-5", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b12_5_j", ["echo c3c3c4-b12-5"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "notify marker registered")
			await j.runtimePromise
			j.spawned.stdout = "c3c3c4-b12-5-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => bg.wakeTransportEvents.some((w) => w.jobId === j.jobId && w.delivery === "queue"),
				"initial queued wake",
			)
			await waitFor(() => bg.notifyCoordinator.isWakeAuthoritySettled(j.jobId), "wake authority settled")
			const terminalEvent = terminalEventFor(bg, j.jobId)
			const drainedBefore = bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length
			expect(drainedBefore, "one consumption decision before replay").toBe(1)
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length).toBe(1)

			// Reachable replay: re-deliver the exact committed manager terminal event
			// through the production lifecycle consumer (the same exported function
			// the production lifecycle sink invokes), and repeat the production
			// command_status observation.
			const replayReceipt = recordTerminalReceiptFromLifecycle(bg.notifyCoordinator, terminalEvent)
			expect(["no_obligation", "at_capacity", "ignored"]).toContain(replayReceipt.kind)
			const statusAgain = await bg.commandStatusTool!.execute(
				{ jobId: j.jobId, waitMs: 0 } as never,
				{
					toolCallId: "tc_b12_5_status",
					sessionId: seam.currentSessionId(),
				} as never,
			)
			expect(JSON.stringify(statusAgain)).toContain(j.jobId)

			await sleep(50)
			expect(
				bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length,
				"replay adds no second terminal-fact consumption",
			).toBe(1)
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length, "replay adds no second wake").toBe(1)
			expect(seam.pendingApprovalOwner(), "replay creates no spurious pending").toBeUndefined()

			const runtimeA = seam.buildRuntime([
				toolCallStep("tc_b12_5_a", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeA.run("ordinary A after replay")
			expect(admissionsFor(seam, "tc_b12_5_a"), "exactly one admission, no duplicate").toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B12-6 foreign previous-owner J terminal while current owner B holds valid/absent ALL: J owner/wake isolation conserved; B admits once under ALL and stays manual-pending under absent ALL", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b12-6", { backgroundJoinMode: "yield" })
		try {
			const sessionA = seam.currentSessionId()
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b12_6_j", ["echo c3c3c4-b12-6-foreign"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "foreign J marker registered")
			await j.runtimePromise

			// Real owner switch: active session moves to B and the epoch fence bumps.
			seam.switchActiveOwner("task-c3c3c4-b12-6-b")
			const sessionB = seam.currentSessionId()
			expect(sessionB).not.toBe(sessionA)

			// Foreign previous-owner J terminalizes under current owner B.
			j.spawned.stdout = "c3c3c4-b12-6-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => bg.wakeDecisionRecords.some((r) => r.jobId === j.jobId && r.decision === "owner_mismatch"),
				"the consumption authority to refuse the foreign wake on owner mismatch",
			)
			expect(bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length).toBe(0)
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length, "no wake transported to foreign owner").toBe(
				0,
			)
			await waitFor(() => bg.backgroundProjection()[j.jobId] === "exited", "foreign J terminal projection publication")
			expect(bg.backgroundOwners()[j.jobId], "J launch-time owner conserved across switch").toBe(sessionA)

			// Valid eligible B under scoped ALL admits once without inherited pending.
			await seam.driveSessionAutoApprovalOverride("all")
			const runtimeB1 = seam.buildRuntime([
				toolCallStep("tc_b12_6_b1", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeB1.run("B ordinary command under ALL")
			expect(admissionsFor(seam, "tc_b12_6_b1"), "eligible B admits once").toBe(1)
			expect(seam.pendingApprovalOwner(), "no pending inherited from foreign J").toBeUndefined()
			expect(seam.decisions.find((d) => d.toolCallId === "tc_b12_6_b1")?.approved).toBe(true)

			// Manual B remains pending with 0 invocations until current B YES.
			await seam.driveSessionAutoApprovalOverride("none")
			const runtimeB2 = seam.buildRuntime([
				toolCallStep("tc_b12_6_b2", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runB2 = runtimeB2.run("B manual pending")
			const pendingB2 = await waitForPendingApproval(seam, "tc_b12_6_b2")
			expect(admissionsFor(seam, "tc_b12_6_b2"), "manual B stays pending at 0 admissions").toBe(0)
			expect(pendingB2.approvalRequestId).toBeTruthy()
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingB2.approvalRequestId))
			await runB2
			expect(admissionsFor(seam, "tc_b12_6_b2"), "current B YES admits exactly once").toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})
})

describe("C3-C3-C4 W2 — P13 independent pending conservation under background terminal ingress", () => {
	it("B13-1 current manual ASK M survives J's real terminal publication unchanged; M YES admits 1, independent NO control 0", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b13-1", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b13_1_j", ["echo c3c3c4-b13-1-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker")
			await j.runtimePromise

			// Real mode ingress withdraws ALL, then a manual ASK M is opened.
			await seam.driveSessionAutoApprovalOverride("none")
			const runtimeM = seam.buildRuntime([
				toolCallStep("tc_b13_1_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runM = runtimeM.run("manual M pending")
			const pendingM = await waitForPendingApproval(seam, "tc_b13_1_m")
			expect(pendingM.approvalRequestId).toBeTruthy()
			expect(admissionsFor(seam, "tc_b13_1_m"), "M pending with 0 invocations").toBe(0)
			await seam.publish("b13_1_m_pending")
			expect(seam.committedTurnState()?.phase).toBe("awaiting_approval")

			// J independently terminalizes through the real manager/receipt/publication.
			j.spawned.stdout = "c3c3c4-b13-1-done\n"
			j.spawned.resolveExit(0)
			await waitFor(() => bg.wakeDecisionRecords.some((r) => r.jobId === j.jobId), "J terminal-fact consumption decision")
			await waitFor(() => bg.backgroundProjection()[j.jobId] === "exited", "J terminal projection")
			await sleep(30)

			// M retains original owner, immutable approvalRequestId, messageTs, actionability.
			const pendingAfter = seam.pendingApprovalOwner()
			expect(pendingAfter?.toolCallId, "M owner unchanged").toBe("tc_b13_1_m")
			expect(pendingAfter?.approvalRequestId, "M approvalRequestId unchanged").toBe(pendingM.approvalRequestId)
			expect(pendingAfter?.messageTs, "M messageTs unchanged").toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_b13_1_m"), "J terminal processing did not settle/approve M").toBe(0)
			await seam.publish("b13_1_after_j_terminal")
			expect(seam.committedTurnState()?.phase, "M remains actionable/committed").toBe("awaiting_approval")

			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingAfter!.approvalRequestId))
			await runM
			expect(admissionsFor(seam, "tc_b13_1_m"), "matching M YES admits exactly once").toBe(1)
			expect(seam.pendingApprovalOwner(), "M settled and pending cleared").toBeUndefined()

			// Independent NO control on a fresh manual ASK.
			const runtimeN = seam.buildRuntime([
				toolCallStep("tc_b13_1_n", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runN = runtimeN.run("manual N NO control")
			const pendingN = await waitForPendingApproval(seam, "tc_b13_1_n")
			expect(admissionsFor(seam, "tc_b13_1_n")).toBe(0)
			await seam.deliverIngressRequest(boundResponse("noButtonClicked", pendingN.approvalRequestId))
			await runN
			expect(admissionsFor(seam, "tc_b13_1_n"), "NO leaves 0 admissions").toBe(0)
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B13-2 J's queued terminal wake/re-drive while M pending preserves the pending slot, committed actionable anchor and queue/hold semantics; M settles then legal delivery proceeds without phantom pending", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b13-2", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b13_2_j", ["echo c3c3c4-b13-2-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker")
			await j.runtimePromise

			await seam.driveSessionAutoApprovalOverride("none")
			const runtimeM = seam.buildRuntime([
				toolCallStep("tc_b13_2_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runM = runtimeM.run("manual M pending")
			const pendingM = await waitForPendingApproval(seam, "tc_b13_2_m")
			await seam.publish("b13_2_m_pending")
			const anchorBefore = seam.committedTurnState()?.anchorTs
			expect(seam.committedTurnState()?.phase).toBe("awaiting_approval")

			// J terminalizes while M is pending: the real consume authority decides.
			j.spawned.stdout = "c3c3c4-b13-2-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => bg.wakeDecisionRecords.some((r) => r.jobId === j.jobId),
				"J terminal-fact consumption decision while M pending",
			)
			await waitFor(() => bg.backgroundProjection()[j.jobId] === "exited", "J terminal projection")
			await sleep(40)

			const decision = bg.wakeDecisionRecords.find((r) => r.jobId === j.jobId)
			expect(decision, "a real consumption decision for J recorded").toBeTruthy()
			// pending slot, committed anchor and actionability preserved (no synthetic clearing).
			const pendingAfter = seam.pendingApprovalOwner()
			expect(pendingAfter?.toolCallId).toBe("tc_b13_2_m")
			expect(pendingAfter?.approvalRequestId).toBe(pendingM.approvalRequestId)
			expect(pendingAfter?.messageTs).toBe(pendingM.messageTs)
			await seam.publish("b13_2_after_j")
			expect(seam.committedTurnState()?.phase, "committed awaiting_approval anchor retained").toBe("awaiting_approval")
			expect(seam.committedTurnState()?.anchorTs, "committed anchorTs retained").toBe(anchorBefore)
			expect(admissionsFor(seam, "tc_b13_2_m")).toBe(0)
			expect(bg.backgroundProjection()[j.jobId]).toBe("exited")

			// M settles by its own bound YES -> exactly one admission, no phantom pending.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runM
			expect(admissionsFor(seam, "tc_b13_2_m"), "M settles once").toBe(1)
			expect(seam.pendingApprovalOwner(), "no phantom pending remains").toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B13-3 late/duplicate/foreign J terminal while new B-owned manual pending M exists: M untouched, stale bound responses inert, own M settles", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b13-3", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b13_3_j", ["echo c3c3c4-b13-3-j"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker")
			await j.runtimePromise

			// Real owner switch to B; B opens its own manual pending M.
			seam.switchActiveOwner("task-c3c3c4-b13-3-b")
			await seam.driveSessionAutoApprovalOverride("none")
			const runtimeM = seam.buildRuntime([
				toolCallStep("tc_b13_3_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runM = runtimeM.run("B manual M")
			const pendingM = await waitForPendingApproval(seam, "tc_b13_3_m")
			await seam.publish("b13_3_m_pending")

			// Foreign previous-owner J terminalizes (owner mismatch) and its
			// committed event is replayed twice through the production consumer.
			j.spawned.stdout = "c3c3c4-b13-3-done\n"
			j.spawned.resolveExit(0)
			await waitFor(
				() => bg.wakeDecisionRecords.some((r) => r.jobId === j.jobId && r.decision === "owner_mismatch"),
				"foreign J wake refused on owner mismatch",
			)
			const terminalEvent = terminalEventFor(bg, j.jobId)
			recordTerminalReceiptFromLifecycle(bg.notifyCoordinator, terminalEvent)
			recordTerminalReceiptFromLifecycle(bg.notifyCoordinator, terminalEvent)
			await sleep(40)
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length, "no wake to current owner B").toBe(0)

			// M still owns the pending slot with its immutable identity; 0 admissions.
			const pendingAfter = seam.pendingApprovalOwner()
			expect(pendingAfter?.toolCallId).toBe("tc_b13_3_m")
			expect(pendingAfter?.approvalRequestId).toBe(pendingM.approvalRequestId)
			expect(pendingAfter?.messageTs).toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_b13_3_m")).toBe(0)
			await seam.publish("b13_3_after_foreign_j")
			expect(seam.committedTurnState()?.phase).toBe("awaiting_approval")

			// Old bound YES with a stale identity is inert (no settlement, no admission).
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", "stale-approval-id-from-previous-owner"))
			await sleep(30)
			expect(seam.pendingApprovalOwner()?.approvalRequestId, "stale bound YES inert").toBe(pendingM.approvalRequestId)
			expect(admissionsFor(seam, "tc_b13_3_m")).toBe(0)

			// Own M bound YES settles M exactly once.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runM
			expect(admissionsFor(seam, "tc_b13_3_m"), "own M YES settles once").toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()

			// Old bound NO after settlement is a consumed no-op (no new admission).
			await seam.deliverIngressRequest(boundResponse("noButtonClicked", pendingM.approvalRequestId))
			await sleep(30)
			expect(admissionsFor(seam, "tc_b13_3_m"), "old bound NO after settlement adds nothing").toBe(1)
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B13-4 independent auto-granted ordinary occurrence X while lawful manual M is pending: X admits once with no own pending, M stays actionable and settles only on its own decision", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b13-4", { backgroundJoinMode: "yield" })
		try {
			// Lawful manual M is pending (override absent).
			const runtimeM = seam.buildRuntime([
				toolCallStep("tc_b13_4_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runM = runtimeM.run("manual M pending")
			const pendingM = await waitForPendingApproval(seam, "tc_b13_4_m")
			expect(admissionsFor(seam, "tc_b13_4_m")).toBe(0)
			await seam.publish("b13_4_m_pending")

			// Real mode ingress enables scoped ALL while M stays pending.
			await seam.driveSessionAutoApprovalOverride("all")
			expect(seam.boundOverride()).toBe("all")
			// Enabling ALL is a context change, not a settlement of M.
			expect(seam.pendingApprovalOwner()?.approvalRequestId, "M still pending after mode ingress").toBe(
				pendingM.approvalRequestId,
			)
			expect(admissionsFor(seam, "tc_b13_4_m")).toBe(0)

			// X: independent auto-granted ordinary occurrence in presence of M.
			const runtimeX = seam.buildRuntime([
				toolCallStep("tc_b13_4_x", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			await runtimeX.run("auto-granted X while M pending")
			expect(admissionsFor(seam, "tc_b13_4_x"), "X admits exactly once").toBe(1)
			expect(seam.decisions.find((d) => d.toolCallId === "tc_b13_4_x")?.approved, "X auto-allowed").toBe(true)
			// M remains actionable and unsettled; no pending reassignment to X.
			const pendingAfterX = seam.pendingApprovalOwner()
			expect(pendingAfterX?.toolCallId, "pending owner still M").toBe("tc_b13_4_m")
			expect(pendingAfterX?.approvalRequestId).toBe(pendingM.approvalRequestId)
			expect(pendingAfterX?.messageTs).toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_b13_4_m"), "M not implicitly approved").toBe(0)
			await seam.publish("b13_4_after_x")
			expect(seam.committedTurnState()?.phase, "M remains the committed actionable phase").toBe("awaiting_approval")

			// M settles only on its own bound decision -> exactly one admission.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runM
			expect(admissionsFor(seam, "tc_b13_4_m"), "M settles once on own YES").toBe(1)
			expect(seam.pendingApprovalOwner(), "no phantom pending").toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})

	it("B13-5 J terminal containment failure / residual: no clean terminal settlement, no wake, no grant to M; lawful pending M conserved", async () => {
		const { seam, bg } = await makeSeam("task-c3c3c4-b13-5", { backgroundJoinMode: "yield" })
		try {
			await seam.driveSessionAutoApprovalOverride("all")
			const j = await launchBackgroundJob(bg, "tc_b13_5_j", ["echo c3c3c4-b13-5"], true)
			await waitFor(() => bg.notifyCoordinator.hasActiveNotify(j.jobId), "J notify marker")
			await j.runtimePromise

			// Manual M pending under absent ALL.
			await seam.driveSessionAutoApprovalOverride("none")
			const runtimeM = seam.buildRuntime([
				toolCallStep("tc_b13_5_m", { command: `head -20 ${seam.pkgPath}`, requires_approval: false }),
				finishStep,
			])
			const runM = runtimeM.run("manual M pending")
			const pendingM = await waitForPendingApproval(seam, "tc_b13_5_m")
			await seam.publish("b13_5_m_pending")

			// The controlled postcondition probe reports the owned group NOT gone.
			bg.setPostconditionOverride("alive")
			j.spawned.stdout = "c3c3c4-b13-5-residual\n"
			j.spawned.resolveExit(0)

			await waitFor(
				() => bg.lifecycleEventsReceived.some((e) => e.jobId === j.jobId && e.event === "command_job_containment_failed"),
				"the real containment_failed terminal lifecycle event",
			)
			await waitFor(
				() => bg.backgroundProjection()[j.jobId] === "containment_failed",
				"durable containment_failed projection publication",
			)
			await sleep(60)

			// No clean terminal settlement, no wake, no completion on invented authority.
			expect(
				bg.lifecycleEventsReceived.filter((e) => e.jobId === j.jobId && e.event === "command_job_terminal_committed")
					.length,
				"no command_job_terminal_committed on a failed containment postcondition",
			).toBe(0)
			expect(bg.wakeTransportEvents.filter((w) => w.jobId === j.jobId).length, "no wake on containment failure").toBe(0)
			expect(bg.wakeDecisionRecords.filter((r) => r.jobId === j.jobId && r.decision === "drained").length).toBe(0)

			// Lawful pending M is conserved; no grant from J's invented authority.
			const pendingAfter = seam.pendingApprovalOwner()
			expect(pendingAfter?.toolCallId).toBe("tc_b13_5_m")
			expect(pendingAfter?.approvalRequestId).toBe(pendingM.approvalRequestId)
			expect(pendingAfter?.messageTs).toBe(pendingM.messageTs)
			expect(admissionsFor(seam, "tc_b13_5_m"), "M not granted by containment failure").toBe(0)
			await seam.publish("b13_5_after_containment_failure")
			expect(seam.committedTurnState()?.phase).toBe("awaiting_approval")

			// M settles only by its own bound YES.
			await seam.deliverIngressRequest(boundResponse("yesButtonClicked", pendingM.approvalRequestId))
			await runM
			expect(admissionsFor(seam, "tc_b13_5_m"), "M settles once on own YES").toBe(1)
			expect(seam.pendingApprovalOwner()).toBeUndefined()
		} finally {
			await bg.dispose()
			seam.cleanup()
		}
	})
})
