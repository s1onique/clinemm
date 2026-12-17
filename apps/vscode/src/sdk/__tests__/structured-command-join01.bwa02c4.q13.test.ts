/**
 * ACT-CLINEMM-VTK-BWA-02-C4 — C4-04 / Q13: PROVIDER DISPATCH vs MONITORING TOOL
 * EXECUTION vs ACTUAL LOGICAL-LEDGER DEBIT.
 *
 * C3's Q13 witness reported `monitorObservations.length === 0`. That is a
 * TOOL-OBSERVATION count, not a ledger debit. This witness counts the three
 * quantities SEPARATELY at their real production boundaries:
 *
 *   provider dispatch    — each `ScriptedModel.stream()` call (one dispatch)
 *   monitoring execution — each real `command_status` execution
 *   ledger debit         — each REAL logical admission receipt produced by the
 *                          incumbent `ResourceAdmissionEnvelope` and observed by
 *                          the runtime's `modelBehaviorTraceSink.onLogicalAdmission`
 *
 * JOIN arm (dogfood profile -> production builder -> join): two real ledger
 * debits (initial + the single terminal continuation), ZERO monitoring
 * executions, ZERO denials.
 *
 * YIELD arm (stable profile -> production builder -> yield): the running
 * envelope admits the monitoring proposal while the command is still running,
 * so the monitoring execution costs a THIRD real debit. The join arm's debit
 * count is therefore NOT inferred from zero tool observations: it is measured.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real builder + real run_commands +
 * real command_status + real CommandJobManager + real AgentRuntime +
 * real ResourceAdmissionEnvelope; scripted model transport). NOT a live run.
 */
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type { SupervisableShellProcess } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool, ModelBehaviorTraceSink } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveStructuredCommandJoinMode,
} from "../dogfood-feature-activation"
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

let q13PidCounter = 993000

interface FakeHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	stdout: string
}

function fakeSupervisor(): FakeHandle {
	const pid = ++q13PidCounter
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
		if (!step) throw new Error("BWA02C4_Q13: no scripted provider step available")
		const events = step()
		return (async function* () {
			for await (const event of events) yield event
		})()
	}
}

function runCommandsStep(input: Record<string, unknown>): () => AgentModelEvent[] {
	return () => [
		{ type: "tool-call-delta", toolCallId: "tc-run-q13", toolName: "run_commands", inputText: JSON.stringify(input) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function monitoringProposalStep(getJobId: () => string | undefined): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: "tc-monitor-q13",
			toolName: "command_status",
			inputText: JSON.stringify({ jobId: getJobId() ?? "unknown-job", waitMs: 0 }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

const finishStep: () => AgentModelEvent[] = () => [
	{ type: "text-delta", text: "done" },
	{ type: "finish", reason: "stop" },
]

const MANAGERS: CommandJobManager[] = []
afterEach(async () => {
	for (const manager of MANAGERS.splice(0)) {
		try {
			await manager.dispose("test_cleanup")
		} catch {
			// best-effort cleanup of the test-created managers
		}
	}
})

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`BWA02C4_Q13: timed out waiting for ${what}`)
}

function entryRaw(result: unknown): string {
	const arr = Array.isArray(result) ? result : [result]
	const entry = (arr[0] ?? {}) as { result?: string; error?: string }
	return [entry.result, entry.error].filter((v): v is string => typeof v === "string" && v.length > 0).join("\n")
}

function extractJobId(raw: string): string | undefined {
	try {
		const parsed = JSON.parse(raw) as { jobId?: unknown }
		if (typeof parsed.jobId === "string") return parsed.jobId
	} catch {
		// not a JSON envelope — fall through to the terminal identity line
	}
	return raw.match(/\[command-job-id\] (cmd_[A-Za-z0-9_]+)/)?.[1]
}

interface AdmissionReceipt {
	readonly payload: Record<string, unknown>
}

interface DebitCountedOutcome {
	readonly dispatches: number
	readonly admittedDebits: number
	readonly deniedDebits: number
	readonly monitorExecutions: number
	readonly monitorObservations: string[]
	readonly status: string
}

/** Build the production tool chain for the requested profile. */
async function buildTools(profile: "dogfood" | "stable"): Promise<{
	manager: CommandJobManager
	spawned: FakeHandle[]
	runTool: AgentTool
	statusTool: AgentTool
	joinMode: "yield" | "join"
}> {
	applyDogfoodFeatureActivationProfile(
		(profile === "dogfood" ? { CLINEMM_RUNTIME_PROFILE: "dogfood" } : {}) as NodeJS.ProcessEnv,
	)
	const joinMode = resolveStructuredCommandJoinMode("backgroundExec")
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
	const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02-C4 Q13 witness")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		backgroundJoinMode: joinMode,
		commandJobManager: manager,
	})
	const runTool = tools.find((t) => t.name === "run_commands") as unknown as AgentTool
	const statusTool = tools.find((t) => t.name === "command_status") as unknown as AgentTool
	expect(runTool, "the production builder supplies the run_commands tool").toBeTruthy()
	expect(statusTool, "the production builder supplies the command_status tool").toBeTruthy()
	return { manager, spawned, runTool, statusTool, joinMode }
}

/** Drive the REAL runtime over the REAL tools and count at REAL boundaries. */
async function runWithLedgerCounting(options: {
	steps: Array<() => AgentModelEvent[]>
	runTool: AgentTool
	statusTool: AgentTool
	maxLogicalRequests?: number
}): Promise<DebitCountedOutcome> {
	const receipts: AdmissionReceipt[] = []
	const sink: ModelBehaviorTraceSink = {
		onLogicalAdmission: (observation) => {
			receipts.push(observation as AdmissionReceipt)
		},
	}
	const monitorObservations: string[] = []
	const observedStatus: AgentTool = {
		...options.statusTool,
		async execute(input: unknown, context: unknown) {
			const output = await (options.statusTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
				input,
				context,
			)
			monitorObservations.push(JSON.stringify(output))
			return output
		},
	} as AgentTool
	const model = new ScriptedModel(options.steps)
	const envelope = new ResourceAdmissionEnvelope({
		maxLogicalRequests: options.maxLogicalRequests ?? 10,
	})
	const runtime = new AgentRuntime({
		model,
		tools: [options.runTool, observedStatus],
		maxIterations: 20,
		resourceBudget: envelope,
		modelBehaviorTraceSink: sink,
	} as never)
	const result = await runtime.run("run the probe and report")
	return {
		dispatches: model.requests.length,
		admittedDebits: receipts.filter((receipt) => receipt.payload.admissionOutcome === "admitted").length,
		deniedDebits: receipts.filter((receipt) => receipt.payload.admissionOutcome === "denied").length,
		monitorExecutions: monitorObservations.length,
		monitorObservations,
		status: String(result.status),
	}
}

describe("ACT-CLINEMM-VTK-BWA-02-C4 — C4-04/Q13 dispatch vs monitoring execution vs real ledger debit", () => {
	it("Q13 JOIN: the joined path charges exactly TWO real logical debits (initial + one terminal continuation) with ZERO monitoring executions and ZERO denials", async () => {
		const built = await buildTools("dogfood")
		expect(built.joinMode, "dogfood profile resolves join").toBe("join")

		const outcomePromise = runWithLedgerCounting({
			steps: [runCommandsStep({ commands: ["echo q13-join"] }), finishStep],
			runTool: built.runTool,
			statusTool: built.statusTool,
		})
		await waitFor(() => built.spawned.length >= 1, "the joined job to launch")
		const jHandle = built.spawned[0]
		if (!jHandle) throw new Error("expected the joined job to spawn its supervisor")
		await sleep(120)
		jHandle.stdout = "q13-join-done\n"
		jHandle.resolveExit(0)
		const outcome = await outcomePromise

		// Real ledger debits — counted at the ResourceAdmissionEnvelope boundary,
		// NOT inferred from a tool-observation count.
		expect(outcome.status).toBe("completed")
		expect(outcome.dispatches, "two provider dispatches").toBe(2)
		expect(outcome.admittedDebits, "two REAL logical-ledger debits").toBe(2)
		expect(outcome.deniedDebits, "no logical admission was denied").toBe(0)
		expect(outcome.monitorExecutions, "no monitoring tool executed on the joined path").toBe(0)
		expect(built.spawned.length, "one launch only").toBe(1)
		console.log(
			`BWA02C4_Q13_JOIN ${JSON.stringify({
				provider_dispatches: outcome.dispatches,
				admitted_ledger_debits: outcome.admittedDebits,
				denied_debits: outcome.deniedDebits,
				monitoring_executions: outcome.monitorExecutions,
			})}`,
		)
	}, 60_000)

	it("Q13 YIELD CONTROL: the running envelope admits the monitoring proposal while running, so the monitoring execution costs a THIRD real debit", async () => {
		const built = await buildTools("stable")
		expect(built.joinMode, "stable profile resolves yield").toBe("yield")

		const observedJoinRun: string[] = []
		const outcome = await runWithLedgerCounting({
			steps: [
				runCommandsStep({ commands: ["echo q13-yield"] }),
				monitoringProposalStep(() => {
					const first = observedJoinRun[0]
					return first ? extractJobId(first) : undefined
				}),
				finishStep,
			],
			runTool: {
				...(built.runTool as unknown as Record<string, unknown>),
				async execute(input: unknown, context: unknown) {
					const output = await (built.runTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
						input,
						context,
					)
					observedJoinRun.push(entryRaw(output))
					return output
				},
			} as unknown as AgentTool,
			statusTool: built.statusTool,
		})

		expect(outcome.status).toBe("completed")
		expect(outcome.monitorExecutions, "the monitoring proposal EXECUTED while the command ran").toBeGreaterThanOrEqual(1)
		expect(outcome.monitorObservations.join("\n"), "the monitoring observation names the live job identity").toMatch(
			/cmd_[A-Za-z0-9_]+/,
		)
		expect(outcome.dispatches, "three provider dispatches (initial + monitoring + continuation)").toBe(3)
		expect(outcome.admittedDebits, "three REAL logical-ledger debits").toBe(3)
		expect(outcome.deniedDebits, "no logical admission was denied").toBe(0)
		// The yielded command keeps running and is cancelled by the harness.
		const activeJobIds = built.manager.getActiveJobIds()
		for (const jobId of activeJobIds) {
			await built.manager.cancel({ jobId })
		}
		console.log(
			`BWA02C4_Q13_YIELD ${JSON.stringify({
				provider_dispatches: outcome.dispatches,
				admitted_ledger_debits: outcome.admittedDebits,
				denied_debits: outcome.deniedDebits,
				monitoring_executions: outcome.monitorExecutions,
			})}`,
		)
	})
})
