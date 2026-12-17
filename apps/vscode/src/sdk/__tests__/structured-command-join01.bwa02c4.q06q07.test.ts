/**
 * ACT-CLINEMM-VTK-BWA-02-C4 — C4-03 / Q06+Q07: TARGET TERMINAL RECORD EVICTION
 * and DISPOSAL / OBSERVATION RACE through the REAL production seam.
 *
 * The C1/C3 gap: Q06/Q07 rested on an INJECTED `{ok:false, code:"unknown_job"}`
 * (U01) and on retention pressure that evicted OTHER records (C04). This witness
 * exercises the REAL producer paths instead:
 *
 *   DISPOSAL — the host disposes the manager while an admitted join awaits: one
 *              truthful disposition, no relaunch, no invented wake, and the
 *              disposed record is truthfully unavailable to a later await.
 *   EVICTION — the bounded FIFO really evicts the TARGET job's own terminal
 *              record; the join's captured identity is conserved (it consumes
 *              its OWN terminal output, not another job's), exactly one
 *              continuation is published, and the post-eviction observation is
 *              truthfully unavailable rather than a wrong-identity read.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real builder + real run_commands join seam +
 * real CommandJobManager + real BackgroundNotifyCoordinator; controlled
 * supervisor). NOT a live model run.
 */
import type { SupervisableShellProcess } from "@cline/core"
import type { AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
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

let q06PidCounter = 994000

interface FakeHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	stdout: string
}

function fakeSupervisor(): FakeHandle {
	const pid = ++q06PidCounter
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

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitFor(predicate: () => boolean, what: string, attempts = 800): Promise<void> {
	for (let i = 0; i < attempts; i++) {
		if (predicate()) return
		await sleep(5)
	}
	throw new Error(`BWA02C4_Q06Q07: timed out waiting for ${what}`)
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
	return raw.match(/\[command-job-id\] (cmd_[A-Za-z0-9_]+)/)?.[1]
}

const MANAGERS: CommandJobManager[] = []
const COORDINATORS: BackgroundNotifyCoordinator[] = []
afterEach(async () => {
	for (const manager of MANAGERS.splice(0)) {
		try {
			await manager.dispose("test_cleanup")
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

const OWNER = { sessionId: "sess-bwa02c4-q06", taskId: "task-bwa02c4-q06" }

interface EvictionArm {
	manager: CommandJobManager
	runTool: AgentTool
	spawned: FakeHandle[]
	wakeTransportEvents: Array<{ jobId: string | undefined }>
	consumptionAuthorityEvents: Array<{ jobId: string; terminalState: string }>
}

async function makeArm(options: { maxTerminalJobs?: number } = {}): Promise<EvictionArm> {
	applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
	const backgroundJoinMode = resolveStructuredCommandJoinMode("backgroundExec")
	expect(backgroundJoinMode, "dogfood + backgroundExec resolves join").toBe("join")

	const spawned: FakeHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 50,
		maxExecutionDeadlineMs: 60_000,
		...(options.maxTerminalJobs !== undefined ? { maxTerminalJobs: options.maxTerminalJobs } : {}),
		spawnFactory: () => {
			const handle = fakeSupervisor()
			spawned.push(handle)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)

	const wakeTransportEvents: EvictionArm["wakeTransportEvents"] = []
	const consumptionAuthorityEvents: EvictionArm["consumptionAuthorityEvents"] = []
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: async (input: unknown) => {
			const serialized = JSON.stringify(input)
			let jobId = (input as { jobId?: string }).jobId
			if (jobId === undefined) jobId = serialized.match(/cmd_[A-Za-z0-9_]+/)?.[0]
			wakeTransportEvents.push({ jobId })
			return { kind: "delivered" as const }
		},
		now: () => Date.now(),
		consumeTerminalAuthority: async (facts) => {
			consumptionAuthorityEvents.push({ jobId: facts.jobId, terminalState: String(facts.terminalState) })
			return legacyConsumeTerminalPolicy(facts)
		},
	})
	COORDINATORS.push(coordinator)

	const tools = await createVscodeExtraTools({ getServers: () => [] } as never, {
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02-C4 Q06/Q07 witness")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		backgroundJoinMode,
		commandJobManager: manager,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => OWNER,
	})
	const runTool = tools.find((t) => t.name === "run_commands") as unknown as AgentTool
	expect(runTool, "the production builder supplies the run_commands tool").toBeTruthy()
	return { manager, runTool, spawned, wakeTransportEvents, consumptionAuthorityEvents }
}

const CONTEXT = { agentId: "test-agent", conversationId: "conv-q06", iteration: 1 } as never

describe("ACT-CLINEMM-VTK-BWA-02-C4 — C4-03/Q06+Q07 target eviction and disposal race", () => {
	it("Q06/Q07 DISPOSAL: host disposal during an admitted join yields ONE truthful cancelled disposition, no relaunch, no invented wake, and a truthfully unavailable disposed record", async () => {
		const arm = await makeArm()
		let settleCount = 0
		const invocation = (arm.runTool.execute as unknown as (input: unknown, context: unknown) => Promise<unknown>)(
			{ commands: ["echo q06-dispose"] },
			CONTEXT,
		).then((result) => {
			settleCount += 1
			return entryRaw(result)
		})
		await waitFor(() => arm.spawned.length >= 1, "the joined job to launch")
		const activeJobIds = arm.manager.getActiveJobIds()
		expect(activeJobIds.length, "the joined job is active under its own identity").toBe(1)
		const jobId = activeJobIds[0]
		if (typeof jobId !== "string") throw new Error("expected the joined job identity")
		await sleep(150)
		expect(settleCount, "still pending across the soft budget before disposal").toBe(0)

		// REAL disposal while the join awaits.
		await arm.manager.dispose("extension_shutdown")
		const raw = await invocation
		expect(settleCount, "exactly one authoritative disposition").toBe(1)
		expect(raw, "the disposed join reports a truthful cancellation").toMatch(/cancelled/i)
		expect(raw, "the disposed join is not a running envelope").not.toContain('"status":"running"')
		expect(arm.spawned.length, "one launch only; disposal never relaunches").toBe(1)
		expect(arm.wakeTransportEvents.length, "no wake is invented for the joined job").toBe(0)
		expect(arm.consumptionAuthorityEvents.length, "no terminal-fact consumption authority is invented").toBe(0)

		// The disposed record is truthfully unavailable — not a guessed state.
		const afterDispose = await arm.manager.awaitTerminal({ jobId })
		expect(afterDispose.ok, "the disposed record is unavailable, not resurrected").toBe(false)
		if (!afterDispose.ok) {
			expect(afterDispose.code, "the truthful unavailable disposition is unknown_job").toBe("unknown_job")
		}
	})

	it("Q06/Q07 EVICTION: the bounded FIFO really evicts the TARGET job's terminal record; the join consumes its OWN identity once, no wrong-identity read, no relaunch, and the post-eviction observation is truthfully unavailable", async () => {
		const arm = await makeArm({ maxTerminalJobs: 1 })

		// J — the admitted join, still running.
		const invocation = (arm.runTool.execute as unknown as (input: unknown, context: unknown) => Promise<unknown>)(
			{ commands: ["echo q06-evict-J"] },
			CONTEXT,
		)
		await waitFor(() => arm.spawned.length >= 1, "the joined job J to launch")
		const activeJobIds = arm.manager.getActiveJobIds()
		expect(activeJobIds.length, "J is active under its own identity").toBe(1)
		const jJobId = activeJobIds[0]
		if (typeof jJobId !== "string") throw new Error("expected J's managed job identity")
		await sleep(150)

		// Retention pressure: an unrelated job terminalizes while J is pending.
		await arm.manager.start({
			command: "echo q06-pressure-1",
			cwd: process.cwd(),
			waitBudgetMs: 0,
			executionDeadlineMs: 5_000,
		})
		const pressure1 = arm.spawned[arm.spawned.length - 1]
		if (!pressure1) throw new Error("expected the pressure job to spawn its supervisor")
		pressure1.stdout = "q06-pressure-1-output\n"
		pressure1.resolveExit(0)
		await sleep(30)
		expect(arm.manager.getActiveJobIds(), "pressure job terminalized; only J is active").toEqual([jJobId])

		// J terminalizes: the join consumes J's OWN terminal fact.
		const jHandle = arm.spawned[0]
		if (!jHandle) throw new Error("expected J's supervisor")
		jHandle.stdout = "q06-evict-J-only-output\n"
		jHandle.resolveExit(0)
		const raw = entryRaw(await invocation)
		expect(raw, "the join consumed J's own terminal output").toContain("q06-evict-J-only-output")
		expect(raw, "the join did NOT consume another job's output").not.toContain("q06-pressure-1-output")
		expect(raw, "the joined result is terminal, not a running envelope").not.toContain('"status":"running"')

		// A second terminal job pushes J's OWN record out of the 1-slot FIFO.
		await arm.manager.start({
			command: "echo q06-pressure-2",
			cwd: process.cwd(),
			waitBudgetMs: 0,
			executionDeadlineMs: 5_000,
		})
		const pressure2 = arm.spawned[arm.spawned.length - 1]
		if (!pressure2) throw new Error("expected the second pressure job to spawn its supervisor")
		pressure2.stdout = "q06-pressure-2-output\n"
		pressure2.resolveExit(0)
		await sleep(50)

		// REAL eviction: the target record is gone from the manager's bounded
		// terminal retention. The observation is truthfully unavailable — never
		// another job's identity.
		const status = await arm.manager.status({ jobId: jJobId, waitMs: 0 })
		expect(status.ok, "the evicted target record is unavailable").toBe(false)
		const awaitedAfterEviction = await arm.manager.awaitTerminal({ jobId: jJobId })
		expect(awaitedAfterEviction.ok, "the evicted target is unavailable to a later await").toBe(false)
		if (!awaitedAfterEviction.ok) {
			expect(awaitedAfterEviction.code, "the truthful unavailable disposition is unknown_job").toBe("unknown_job")
		}

		// Authority conservation: one launch per job, no wake invented for the
		// joined J, and no terminal-fact consumption routed through the detached
		// notify authority.
		expect(arm.spawned.length, "three launches total (J + two pressure jobs); no relaunch").toBe(3)
		expect(
			arm.wakeTransportEvents.filter((w) => w.jobId === jJobId).length,
			"no wake was invented for the evicted joined job",
		).toBe(0)
		expect(
			arm.consumptionAuthorityEvents.filter((e) => e.jobId === jJobId).length,
			"no detached notify consumption authority was invented for J",
		).toBe(0)
	})
})
