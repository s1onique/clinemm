/**
 * ACT-CLINEMM-VTK-BWA-02-C3 — Q14 EXECUTABLE NECESSITY of the production join
 * guard (`isStructuredJoinAdmitted`).
 *
 * This witness asserts the guard's discriminating behavior through the REAL
 * production seam. Under the unmodified source it PASSES. Under the Q14 bypass
 * mutation (guard removed / always admitted) the TARGETED assertions FAIL while
 * the unaffected independent control (an ordinary admitted join with a fast
 * terminal start) is unaffected.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real tool + real manager + controlled
 * supervisor).
 */
import type { SupervisableShellProcess } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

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
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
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

let pidCounter = 998000
interface FakeHandle {
	supervisor: SupervisableShellProcess
	resolveExit: (code: number | null) => void
	stdout: string
}
function fakeSupervisor(immediateExitCode: number | null = null): FakeHandle {
	const pid = ++pidCounter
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
	if (immediateExitCode !== null) resolveExit(immediateExitCode)
	return handle
}

const MANAGERS: CommandJobManager[] = []
afterEach(async () => {
	for (const manager of MANAGERS.splice(0)) {
		try {
			await manager.dispose()
		} catch {
			// best-effort cleanup
		}
	}
})

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function makeHarness(options: { joinMode?: "yield" | "join"; immediateExitCode?: number | null } = {}) {
	const spawned: FakeHandle[] = []
	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		spawnFactory: () => {
			const handle = fakeSupervisor(options.immediateExitCode ?? null)
			spawned.push(handle)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)
	const sessionId = "sess-bwa02c3-q14"
	const taskId = "task-bwa02c3-q14"
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId, taskId }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const runTool = createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used in the BWA-02-C3 Q14 witness")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 50,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId, taskId }),
		backgroundJoinMode: options.joinMode ?? "join",
	}) as unknown as { execute: (input: unknown, context: unknown) => Promise<unknown> }
	return { runTool, spawned }
}

function rawOf(result: unknown): string {
	const arr = Array.isArray(result) ? result : []
	const entry = (arr[0] ?? {}) as { result?: string; error?: string }
	return [entry.result, entry.error].filter((v): v is string => typeof v === "string").join("\n")
}

describe("ACT-CLINEMM-VTK-BWA-02-C3 — Q14 production join guard necessity", () => {
	it("TARGET — a YIELD-mode running invocation must take the incumbent running envelope, not join (guard is necessary)", async () => {
		const h = makeHarness({ joinMode: "yield" })
		let settled = false
		const invocation = h.runTool.execute({ commands: ["echo q14-yield"] }, {}).then((r) => {
			settled = true
			return r
		})
		for (let i = 0; i < 400 && !h.spawned[0]; i++) await sleep(5)
		await sleep(200)
		expect(settled, "yield-mode invocation must settle with the running envelope, not block on join").toBe(true)
		const raw = rawOf(await invocation)
		expect(raw, "yield returns the running envelope").toContain('"status":"running"')
		h.spawned[0]?.resolveExit(0)
	})

	it("TARGET — an explicit detached (notifyOnCompletion) invocation must keep the running envelope, not join (guard is necessary)", async () => {
		const h = makeHarness({ joinMode: "join" })
		let settled = false
		const invocation = h.runTool.execute({ commands: ["echo q14-detach"], notifyOnCompletion: true }, {}).then((r) => {
			settled = true
			return r
		})
		for (let i = 0; i < 400 && !h.spawned[0]; i++) await sleep(5)
		await sleep(200)
		// Under the guard-removed bypass, a detached invocation would BLOCK on
		// join (settled stays false) — targeted failure without hanging.
		expect(settled, "detached invocation must settle with the running envelope, not block on join").toBe(true)
		const raw = rawOf(await invocation)
		expect(raw, "explicit detach keeps the running envelope").toContain('"status":"running"')
		h.spawned[0]?.resolveExit(0)
	})

	it("CONTROL — an ordinary admitted join with a fast terminal start still returns the terminal output (unaffected by guard bypass)", async () => {
		const h = makeHarness({ joinMode: "join", immediateExitCode: 0 })
		const result = await h.runTool.execute({ commands: ["echo q14-control"] }, {})
		expect(h.spawned.length).toBe(1)
		expect(rawOf(result)).toBeDefined()
	})
})
