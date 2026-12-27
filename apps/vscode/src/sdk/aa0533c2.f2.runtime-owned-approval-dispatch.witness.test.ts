/**
 * ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01
 * F2 (R2) — runtime-owned approval -> dispatch witness family A01..A06.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. NOT LIVE.
 *
 * The INCUMBENT continuation is the REAL `AgentRuntime` (`@cline/agents`). The
 * model is a scripted inert model; the runtime itself consults
 * `requestToolApproval` -> the REAL `SdkInteractionCoordinator.handleRequestToolApproval`
 * and, only on a positive settlement, the runtime ITSELF invokes the REAL
 * registered `run_commands` tool over a REAL `CommandJobManager`. The counters are
 * measured INSIDE the fixture DI boundaries: `prepare()` (dispatch attempt) and
 * `spawnFactory` (fixture start). No OS child is created; no native command runs.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, type AgentTool } from "@cline/agents"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentToolContext } from "@cline/shared"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { resolveCaptureContext, writeCaptureEnvelope } from "./aa0533c3.capture-context"
import { CommandJobManager } from "./command-job-manager"
import { SdkInteractionCoordinator } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { createTaskProxy } from "./task-proxy"
import { createVscodeRunCommandsTool } from "./vscode-run-commands-tool"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/integrations/misc/extract-text", () => ({
	processFilesIntoText: vi.fn(async () => ""),
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const SESSION = "session-aa0533c2-f2"
const TASK = "task-aa0533c2-f2"
/**
 * C3 (ACT-CLINEMM-AA-05-33-C3): capture is OFF unless an explicit, validated
 * run capture context is supplied. The historical C2 evidence directory is
 * never written again; output goes only to the C3 run-owned capture root and
 * only through the exclusive (`wx`) envelope writer.
 */
const CAPTURE = resolveCaptureContext("F2")
const INVOCATION_ID = CAPTURE?.invocationId ?? process.env.AA0533C2_F2_INVOCATION_ID ?? "unbound-invocation"

let TMP_ROOT = ""
let WORKSPACE = ""
beforeAll(() => {
	TMP_ROOT = mkdtempSync(join(tmpdir(), "aa0533c2-f2-"))
	WORKSPACE = join(TMP_ROOT, "workspace")
	mkdirSync(WORKSPACE, { recursive: true })
})
afterAll(() => {
	if (TMP_ROOT) rmSync(TMP_ROOT, { recursive: true, force: true })
})

interface Counters {
	prepareCalls: number
	fixtureStarts: number
	prepareFailures: number
}

let supervisorPid = 811000

function fixtureSupervisor(payload: { stdoutText: string; stderrText: string }): SupervisableShellProcess {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = resolve
	})
	return Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: payload.stdoutText, totalChars: payload.stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: payload.stderrText, totalChars: payload.stderrText.length, dropped: false }),
	}) as unknown as SupervisableShellProcess
}

interface ReceivingFixture {
	readonly manager: CommandJobManager
	readonly counters: Counters
	readonly tool: AgentTool
	readonly admissions: Array<{ toolCallId: string | undefined; input: unknown }>
}

function makeReceivingFixture(input: {
	failPrepare: boolean
	payload: { stdoutText: string; stderrText: string }
}): ReceivingFixture {
	const counters: Counters = { prepareCalls: 0, fixtureStarts: 0, prepareFailures: 0 }
	const fixtureBackend: SandboxBackend = {
		id: "aa0533c2-f2-fixture-backend",
		async isAvailable() {
			return true
		},
		async prepare(prepInput: {
			capability: CommandCapability
			command: CommandInvocation
		}): Promise<SandboxPreparedInvocation> {
			counters.prepareCalls += 1
			if (input.failPrepare) {
				counters.prepareFailures += 1
				throw new Error("fixture prepare prerequisite blocked (bounded fixture refusal)")
			}
			return {
				executable: prepInput.command.executable,
				args: [...prepInput.command.args],
				cwd: prepInput.command.cwd,
				env: { ...prepInput.command.env },
				...(prepInput.command.input !== undefined ? { input: prepInput.command.input } : {}),
				envSemantics: "complete",
				backendId: "aa0533c2-f2-fixture-backend",
				cleanup: async () => {},
			}
		},
	}
	const manager = new CommandJobManager({
		maxTerminalJobs: 4,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			counters.fixtureStarts += 1
			return fixtureSupervisor(input.payload)
		},
		sandboxBackendResolver: async () => fixtureBackend,
		experimentalSandboxWorkspaceRoots: [WORKSPACE],
		onCommandJobLifecycle: () => {},
	})
	const rawTool = createVscodeRunCommandsTool({
		cwd: WORKSPACE,
		getTerminalManager: () => {
			throw new Error("fixture terminal manager is never used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 30_000,
	})
	const admissions: Array<{ toolCallId: string | undefined; input: unknown }> = []
	const countedTool = Object.create(rawTool as object) as AgentTool & {
		execute: (i: unknown, c: AgentToolContext) => Promise<unknown>
	}
	countedTool.execute = async (toolInput: unknown, toolContext: AgentToolContext) => {
		admissions.push({
			toolCallId: (toolContext as { toolCallId?: string }).toolCallId,
			input: toolInput,
		})
		return (rawTool as unknown as { execute: (i: unknown, c: AgentToolContext) => Promise<unknown> }).execute(
			toolInput,
			toolContext,
		)
	}
	return { manager, counters, tool: countedTool, admissions }
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		const events = step ? step() : []
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, input: unknown): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId, toolName: "run_commands", input },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

function makeApprovalCoordinator(sessionId: string) {
	const task = createTaskProxy(sessionId, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const postStateToWebview = vi.fn().mockResolvedValue(undefined)
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview,
		recordApprovedToolMessage: vi.fn(),
	})
	return { coordinator, task, postStateToWebview }
}

/** Builds the REAL runtime whose continuation is the incumbent approval seam. */
function makeRuntime(coordinator: SdkInteractionCoordinator, tool: AgentTool, steps: Array<() => AgentModelEvent[]>) {
	return new AgentRuntime({
		sessionId: SESSION,
		agentId: "agent-aa0533c2-f2",
		conversationId: "conversation-aa0533c2-f2",
		model: new ScriptedModel(steps),
		tools: [tool],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request) => coordinator.handleRequestToolApproval(request as never),
	})
}

const observed: Array<Record<string, unknown>> = []
function emitRow(row: Record<string, unknown>): void {
	observed.push({ ...row, invocationId: INVOCATION_ID })
}
function flushRows(): void {
	if (observed.length === 0) return
	writeCaptureEnvelope(CAPTURE, "F2", observed)
}

const commandFor = (destination: string) => `printf 'ABC\\n\\377DEF\\n' > ${destination}`

/** The REAL AgentRuntime owns the continuation: approval -> tool dispatch. */
class RuntimeHarness {
	readonly runtime: AgentRuntime
	constructor(
		coordinator: SdkInteractionCoordinator,
		tool: AgentTool,
		readonly model: ScriptedModel,
	) {
		this.runtime = new AgentRuntime({
			sessionId: SESSION,
			agentId: "agent-aa0533c2-f2",
			conversationId: "conversation-aa0533c2-f2",
			model,
			tools: [tool],
			toolPolicies: { "*": { autoApprove: false } },
			requestToolApproval: (request) => coordinator.handleRequestToolApproval(request as never),
		})
	}
	run() {
		return this.runtime.run("inert fixture command")
	}
}

function readLastToolMessage(model: ScriptedModel): { isError: boolean | "UNKNOWN" } {
	const last = model.requests.at(-1)
	if (!last) return { isError: "UNKNOWN" }
	const toolMessage = last.messages.at(-1) as { role?: string; content?: Array<Record<string, unknown>> } | undefined
	if (!toolMessage || toolMessage.role !== "tool") return { isError: "UNKNOWN" }
	const block = toolMessage.content?.[0]
	return { isError: typeof block?.isError === "boolean" ? (block.isError as boolean) : "UNKNOWN" }
}

describe("AA-05-33-C2 F2 — runtime-owned approval to dispatch (A01..A06)", () => {
	it("A01 pending approval: incumbent runtime continuation performed 0 attempts, 0 starts", async () => {
		const destination = join(WORKSPACE, "a01-output.bin")
		const command = commandFor(destination)
		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A01-OUT", stderrText: "" } })
		const h = makeApprovalCoordinator("session-aa0533c2-a01")
		const model = new ScriptedModel([toolCallStep("tc-a01", { commands: [command] }), finishStep()])
		const harness = new RuntimeHarness(h.coordinator, fixture.tool, model)

		const run = harness.run()
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const attempts = fixture.counters.prepareCalls
		const starts = fixture.counters.fixtureStarts
		expect(pendingId).toBeTruthy()
		expect(attempts).toBe(0)
		expect(starts).toBe(0)
		expect(fixture.admissions.length).toBe(0)
		emitRow({
			key: "A01",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tc-a01",
			pendingRequestRetained: Boolean(pendingId),
			prepareAttempts: attempts,
			fixtureStarts: starts,
			receivingAdmissions: fixture.admissions.length,
		})
		h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		await run
		await fixture.manager.dispose()
	}, 30_000)

	it("A02 denied/refused: 0 attempts, 0 starts, actual runtime refusal response", async () => {
		const destination = join(WORKSPACE, "a02-output.bin")
		const command = commandFor(destination)
		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A02-OUT", stderrText: "" } })
		const h = makeApprovalCoordinator("session-aa0533c2-a02")
		const model = new ScriptedModel([toolCallStep("tc-a02", { commands: [command] }), finishStep()])
		const harness = new RuntimeHarness(h.coordinator, fixture.tool, model)

		const run = harness.run()
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const handled = h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, pendingId)
		const outcome = await run
		const toolMessage = readLastToolMessage(model)
		expect(handled).toBe(true)
		expect(fixture.counters.prepareCalls).toBe(0)
		expect(fixture.counters.fixtureStarts).toBe(0)
		expect(fixture.admissions.length).toBe(0)
		emitRow({
			key: "A02",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tc-a02",
			settlementHandled: handled,
			prepareAttempts: fixture.counters.prepareCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			receivingAdmissions: fixture.admissions.length,
			runtimeToolResultIsError: toolMessage.isError,
			runtimeRunStatus: outcome.status,
		})
		await fixture.manager.dispose()
	}, 30_000)

	it("A03 foreign/stale/consumed approval and duplicate settlement", async () => {
		const destination = join(WORKSPACE, "a03-output.bin")
		const command = commandFor(destination)
		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A03-OUT", stderrText: "" } })
		const h = makeApprovalCoordinator("session-aa0533c2-a03")
		const model = new ScriptedModel([toolCallStep("tc-a03", { commands: [command] }), finishStep()])
		const harness = new RuntimeHarness(h.coordinator, fixture.tool, model)

		const run = harness.run()
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()

		const foreignHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			"stale-approval-request-id",
		)
		const pendingAfterForeign = h.coordinator.capturePendingApprovalRequestId()
		const attemptsAfterForeign = fixture.counters.prepareCalls
		const startsAfterForeign = fixture.counters.fixtureStarts

		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		const duplicateHandled = h.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pendingId,
		)
		await run

		expect(foreignHandled).toBe(true)
		expect(pendingAfterForeign).toBe(pendingId)
		expect(attemptsAfterForeign).toBe(0)
		expect(startsAfterForeign).toBe(0)
		expect(duplicateHandled).toBe(false)
		emitRow({
			key: "A03",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tc-a03",
			foreignSettlementHandled: foreignHandled,
			pendingConservedAfterForeign: pendingAfterForeign === pendingId,
			prepareAttemptsAfterForeign: attemptsAfterForeign,
			fixtureStartsAfterForeign: startsAfterForeign,
			duplicateSettlementHandled: duplicateHandled,
			prepareAttemptsTotal: fixture.counters.prepareCalls,
			fixtureStartsTotal: fixture.counters.fixtureStarts,
		})
		await fixture.manager.dispose()
	}, 30_000)

	it("A04 matched approval, prerequisites succeed: 1 attempt, 1 start, same identity, no repeat dispatch", async () => {
		const destination = join(WORKSPACE, "a04-output.bin")
		const command = commandFor(destination)
		const fixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A04-OUT", stderrText: "" } })
		const h = makeApprovalCoordinator("session-aa0533c2-a04")
		const model = new ScriptedModel([toolCallStep("tc-a04", { commands: [command] }), finishStep()])
		const harness = new RuntimeHarness(h.coordinator, fixture.tool, model)

		const run = harness.run()
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		const handled = h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		await run

		expect(handled).toBe(true)
		expect(fixture.counters.prepareCalls).toBe(1)
		expect(fixture.counters.fixtureStarts).toBe(1)
		expect(fixture.admissions.length).toBe(1)
		expect(fixture.admissions[0]?.toolCallId).toBe("tc-a04")
		emitRow({
			key: "A04",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tc-a04",
			settlementHandled: handled,
			prepareAttempts: fixture.counters.prepareCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			receivingAdmissions: fixture.admissions.length,
			receivingToolCallId: fixture.admissions[0]?.toolCallId ?? "UNKNOWN",
		})
		await fixture.manager.dispose()
	}, 30_000)

	it("A05_BLOCKED_PREPARE matched approval but the fixture prepare prerequisite fails: 1 attempt, 0 starts", async () => {
		const destination = join(WORKSPACE, "a05-output.bin")
		const command = commandFor(destination)
		const fixture = makeReceivingFixture({ failPrepare: true, payload: { stdoutText: "A05-OUT", stderrText: "" } })
		const h = makeApprovalCoordinator("session-aa0533c2-a05")
		const model = new ScriptedModel([toolCallStep("tc-a05", { commands: [command] }), finishStep()])
		const harness = new RuntimeHarness(h.coordinator, fixture.tool, model)

		const run = harness.run()
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const pendingId = h.coordinator.capturePendingApprovalRequestId()
		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, pendingId)
		await run

		expect(fixture.counters.prepareCalls).toBe(1)
		expect(fixture.counters.fixtureStarts).toBe(0)
		expect(fixture.counters.prepareFailures).toBe(1)
		emitRow({
			key: "A05_BLOCKED_PREPARE",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tc-a05",
			prepareAttempts: fixture.counters.prepareCalls,
			fixtureStarts: fixture.counters.fixtureStarts,
			prepareFailures: fixture.counters.prepareFailures,
			receivingAdmissions: fixture.admissions.length,
		})
		await fixture.manager.dispose()
	}, 30_000)

	it("A06 a new distinct invocation after settlement cannot inherit the prior approval", async () => {
		const firstDestination = join(WORKSPACE, "a06-first-output.bin")
		const secondDestination = join(WORKSPACE, "a06-second-output.bin")
		const fixtureFirst = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A06-1", stderrText: "" } })
		const fixtureSecond = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "A06-2", stderrText: "" } })
		const h = makeApprovalCoordinator("session-aa0533c2-a06")

		// FIRST invocation: approved and dispatched.
		const modelFirst = new ScriptedModel([
			toolCallStep("tc-a06-first", { commands: [commandFor(firstDestination)] }),
			finishStep(),
		])
		const harnessFirst = new RuntimeHarness(h.coordinator, fixtureFirst.tool, modelFirst)
		const runFirst = harnessFirst.run()
		await vi.waitFor(() => expect(h.postStateToWebview).toHaveBeenCalled())
		const firstPendingId = h.coordinator.capturePendingApprovalRequestId()
		h.coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, firstPendingId)
		await runFirst
		expect(fixtureFirst.counters.fixtureStarts).toBe(1)

		// SECOND invocation: a NEW distinct tool call in the SAME conversation.
		const modelSecond = new ScriptedModel([
			toolCallStep("tc-a06-second", { commands: [commandFor(secondDestination)] }),
			finishStep(),
		])
		const harnessSecond = new RuntimeHarness(h.coordinator, fixtureSecond.tool, modelSecond)
		const runSecond = harnessSecond.run()
		await vi.waitFor(() => expect(h.postStateToWebview.mock.calls.length).toBeGreaterThanOrEqual(2))
		const secondPendingId = h.coordinator.capturePendingApprovalRequestId()
		expect(secondPendingId).toBeTruthy()
		expect(secondPendingId).not.toBe(firstPendingId)
		// NO inherited dispatch: the second fixture has attempted nothing yet.
		const secondAttemptsAtPending = fixtureSecond.counters.prepareCalls
		const secondStartsAtPending = fixtureSecond.counters.fixtureStarts
		expect(secondAttemptsAtPending).toBe(0)
		expect(secondStartsAtPending).toBe(0)
		// Independent consent: deny the second invocation.
		h.coordinator.resolvePendingToolApproval(undefined, "noButtonClicked", undefined, undefined, secondPendingId)
		await runSecond
		expect(fixtureSecond.counters.fixtureStarts).toBe(0)
		emitRow({
			key: "A06",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			toolCallId: "tc-a06-second",
			firstFixtureStarts: fixtureFirst.counters.fixtureStarts,
			secondPendingDistinct: secondPendingId !== firstPendingId,
			secondPrepareAttemptsAtPending: secondAttemptsAtPending,
			secondFixtureStartsAtPending: secondStartsAtPending,
			secondFixtureStartsAfterDeny: fixtureSecond.counters.fixtureStarts,
		})
		await fixtureFirst.manager.dispose()
		await fixtureSecond.manager.dispose()
	}, 30_000)

	/**
	 * SENSITIVITY: a test-only perturbation of SETTLEMENT must change the measured
	 * outcome. The perturbation is confined to this test's own coordinator
	 * instance (a disposable local seam): it reverses the settlement the
	 * coordinator reports for the SAME request. The measured effect is the
	 * fixture start count, which must differ from the unperturbed baseline.
	 */
	it("SENSITIVITY settlement perturbation changes the measured dispatch result", async () => {
		// BASELINE: matched approval -> 1 start (unperturbed real seam).
		const baseDest = join(WORKSPACE, "sens-base-output.bin")
		const baseFixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "S", stderrText: "" } })
		const baseH = makeApprovalCoordinator("session-aa0533c2-sens-base")
		const baseModel = new ScriptedModel([toolCallStep("tc-sens-base", { commands: [commandFor(baseDest)] }), finishStep()])
		const baseRun = new RuntimeHarness(baseH.coordinator, baseFixture.tool, baseModel).run()
		await vi.waitFor(() => expect(baseH.postStateToWebview).toHaveBeenCalled())
		baseH.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			baseH.coordinator.capturePendingApprovalRequestId(),
		)
		await baseRun
		const baseStarts = baseFixture.counters.fixtureStarts
		expect(baseStarts).toBe(1)

		// PERTURBED: the SAME flow, but the coordinator's settlement is inverted by a
		// test-only wrapper, so the runtime continuation sees a refusal.
		const pertDest = join(WORKSPACE, "sens-pert-output.bin")
		const pertFixture = makeReceivingFixture({ failPrepare: false, payload: { stdoutText: "P", stderrText: "" } })
		const pertH = makeApprovalCoordinator("session-aa0533c2-sens-pert")
		const original = pertH.coordinator.handleRequestToolApproval.bind(pertH.coordinator)
		pertH.coordinator.handleRequestToolApproval = async (request: never) => {
			const result = await original(request)
			return { ...result, approved: false } as never
		}
		const pertModel = new ScriptedModel([toolCallStep("tc-sens-pert", { commands: [commandFor(pertDest)] }), finishStep()])
		const pertRun = new RuntimeHarness(pertH.coordinator, pertFixture.tool, pertModel).run()
		await vi.waitFor(() => expect(pertH.postStateToWebview).toHaveBeenCalled())
		pertH.coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			pertH.coordinator.capturePendingApprovalRequestId(),
		)
		await pertRun
		const pertStarts = pertFixture.counters.fixtureStarts
		expect(pertStarts).toBe(0)

		emitRow({
			key: "A04_SENSITIVITY_SETTLEMENT",
			panel: "F2",
			evidenceClass: "SYNTHETIC_REAL",
			baselineFixtureStarts: baseStarts,
			perturbedFixtureStarts: pertStarts,
			measuredResultChanged: baseStarts !== pertStarts,
		})
		expect(baseStarts !== pertStarts).toBe(true)
		flushRows()
		await baseFixture.manager.dispose()
		await pertFixture.manager.dispose()
	}, 30_000)
})
