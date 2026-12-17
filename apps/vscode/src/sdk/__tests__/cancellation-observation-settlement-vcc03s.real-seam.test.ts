/**
 * ACT-CLINEMM-VCC-03S — CANCELLATION OBSERVATION SETTLEMENT DISCRIMINATOR.
 *
 * THE QUESTION. Can the ACTUAL cancellation / containment lifecycle produce an
 * owned non-notify observation that the normal committed status handoff cannot
 * settle and for which the independent host recovery transport (HOJO-01
 * pending-delivery fallback) is unavailable?
 *
 * REAL here: `createVscodeRunCommandsTool` production launch (registering the
 * owned non-notify debt at the RUNNING handoff), `CommandJobManager` + real
 * local subprocesses + real containment classifier, `BackgroundNotifyCoordinator`
 * with the real lifecycle producer `recordTerminalReceiptFromLifecycle` (the
 * exact callee of `SdkController.handleCommandJobLifecycle`), the real
 * `createCommandStatusTool` wired as production wires it
 * (`deferCanonicalObservationSettlement: true`), and the real `AgentRuntime`
 * run/commit loop + `onToolResultCommitted` -> real
 * `commitDeferredCanonicalObservations`.
 *
 * EVIDENCE CLASS: S03/S04 inject a deterministic `terminalPostconditionProbe`
 * verdict (controlled external fault at the incumbent kernel-postcondition
 * seam — NOT a live OS containment failure):
 * REAL_PRODUCTION_SEAM_WITH_CONTROLLED_EXTERNAL_FAULT. The provider is a
 * deterministic scripted model (stimulus, not live model behaviour).
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import { createVscodeRunCommandsTool } from "@/sdk/vscode-run-commands-tool"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
		}),
	},
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))
vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
}))

const SESSION_ID = "synthetic-vcc03s-session"
const TASK_ID = "synthetic-vcc03s-task"

type ProbeVerdict = "gone" | "alive" | "eperm" | "unknown"

interface LifecycleEvent {
	event: string
	jobId: string
	jobState?: string
	ownerSessionId?: string
	ownerTaskId?: string | null
	containmentFailed?: string
	pgid?: number
	[k: string]: unknown
}

interface Harness {
	coordinator: BackgroundNotifyCoordinator
	manager: CommandJobManager
	launchTool: ReturnType<typeof createVscodeRunCommandsTool>
	events: LifecycleEvent[]
	waitForLifecycle: (pred: (e: LifecycleEvent) => boolean, label: string, timeoutMs?: number) => Promise<LifecycleEvent>
	dispose: () => Promise<void>
}

interface HarnessOptions {
	readonly workdir: string
	readonly probe?: (pgid: number) => ProbeVerdict
	readonly reconciliation?: {
		readonly enabled?: boolean
		readonly maxAttempts?: number
		readonly horizonMs?: number
		readonly intervalMs?: number
	}
}

function makeHarness(options: HarnessOptions): Harness {
	const owner = { sessionId: SESSION_ID, taskId: TASK_ID }
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
		now: () => Date.now(),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
	})
	const events: LifecycleEvent[] = []
	const waiters: Array<{ pred: (e: LifecycleEvent) => boolean; resolve: (e: LifecycleEvent) => void }> = []

	const manager = new CommandJobManager({
		...(options.probe ? { terminalPostconditionProbe: options.probe } : {}),
		...(options.reconciliation ? { containmentReconciliation: options.reconciliation } : {}),
		onCommandJobLifecycle: (event) => {
			const e = event as unknown as LifecycleEvent
			events.push(e)
			// THE EXACT PRODUCTION LIFECYCLE PRODUCER
			// (`SdkController.handleCommandJobLifecycle`'s callee).
			recordTerminalReceiptFromLifecycle(coordinator, {
				...e,
				ownerSessionId: e.ownerSessionId ?? SESSION_ID,
				ownerTaskId: e.ownerTaskId ?? TASK_ID,
			} as never)
			for (const waiter of [...waiters]) {
				if (waiter.pred(e)) {
					waiters.splice(waiters.indexOf(waiter), 1)
					waiter.resolve(e)
				}
			}
		},
	})

	const launchTool = createVscodeRunCommandsTool({
		cwd: options.workdir,
		getTerminalManager: () => {
			throw new Error("not used in background mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 5,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => owner,
	})

	const waitForLifecycle = (pred: (e: LifecycleEvent) => boolean, label: string, timeoutMs = 8000): Promise<LifecycleEvent> => {
		const already = events.find(pred)
		if (already) return Promise.resolve(already)
		return new Promise<LifecycleEvent>((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error(`watchdog: lifecycle event not observed: ${label}`)), timeoutMs)
			waiters.push({
				pred,
				resolve: (e) => {
					clearTimeout(timer)
					resolve(e)
				},
			})
		})
	}

	return {
		coordinator,
		manager,
		launchTool,
		events,
		waitForLifecycle,
		dispose: async () => {
			try {
				coordinator.dispose()
			} catch {
				// best effort
			}
			try {
				await manager.dispose()
			} catch {
				// best effort
			}
		},
	}
}

interface LaunchResult {
	readonly status: string
	readonly jobId?: string
}

async function launch(h: Harness, command: string): Promise<LaunchResult> {
	const results = (await h.launchTool.execute({ commands: [command] }, {
		agentId: "agent-vcc03s",
		conversationId: "conv-vcc03s",
		iteration: 1,
		metadata: {},
	} as never)) as Array<{ result: string }>
	try {
		return JSON.parse(results[0].result) as LaunchResult
	} catch {
		return { status: "raw" }
	}
}

function blockers(h: Harness): string[] {
	return h.coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
}

/** Deterministic scripted model: exactly one `command_status` tool call. */
class ScriptedStatusModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private step = 0
	private readonly toolCallId: string
	private readonly jobId: string

	constructor(toolCallId: string, jobId: string) {
		this.toolCallId = toolCallId
		this.jobId = jobId
	}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const toolCallId = this.toolCallId
		const jobId = this.jobId
		if (this.step++ === 0) {
			return (async function* () {
				yield {
					type: "tool-call-delta" as const,
					toolCallId,
					toolName: "command_status",
					inputText: JSON.stringify({ jobId, waitMs: 0 }),
				}
				yield { type: "finish" as const, reason: "tool-calls" as const }
			})()
		}
		return (async function* () {
			yield { type: "text-delta" as const, text: "ack" }
			yield { type: "finish" as const, reason: "stop" as const }
		})()
	}
}

interface StatusArm {
	commitCallbacks: string[]
	handoffIsError: boolean[]
	commitReturn: number[]
	deferredBeforeCommit: number[]
	appends: number
	resultState: string | undefined
	runStatus: string
}

/**
 * Drive the SAME REAL status tool through the REAL AgentRuntime with the REAL
 * production commit wiring. No settlement authority is re-implemented.
 */
async function runStatusArm(h: Harness, options: { jobId: string; toolCallId: string }): Promise<StatusArm> {
	const tool = createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.coordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
	const model = new ScriptedStatusModel(options.toolCallId, options.jobId)
	const arm: StatusArm = {
		commitCallbacks: [],
		handoffIsError: [],
		commitReturn: [],
		deferredBeforeCommit: [],
		appends: 0,
		resultState: undefined,
		runStatus: "unknown",
	}
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		onToolResultCommitted: (handoff) => {
			arm.commitCallbacks.push(handoff.toolCallId)
			arm.handoffIsError.push(handoff.isError === true)
			arm.deferredBeforeCommit.push(h.coordinator.diagnosticDeferredCanonicalObservationCount())
			arm.commitReturn.push(h.coordinator.commitDeferredCanonicalObservations(handoff))
		},
	})
	runtime.subscribe((event) => {
		if (event.type !== "message-added") return
		const message = (event as { message?: { role?: string; content?: unknown } }).message
		if (!message || message.role !== "tool") return
		const content = message.content
		if (!Array.isArray(content)) return
		for (const part of content) {
			const candidate = part as { type?: string; toolCallId?: string; output?: unknown }
			if (candidate.type !== "tool-result" || candidate.toolCallId !== options.toolCallId) continue
			arm.appends += 1
			const output = candidate.output
			if (Array.isArray(output) && output.length > 0) {
				const first = output[0] as { state?: string }
				arm.resultState = first.state
			}
		}
	})
	try {
		const result = await runtime.run("observe the owned terminal job")
		arm.runStatus = result.status
	} catch {
		arm.runStatus = runtime.snapshot().status
	}
	return arm
}

describe("ACT-CLINEMM-VCC-03S — cancellation observation settlement discriminator", () => {
	let workdir = ""
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "vcc03s-"))
	})

	afterEach(() => {
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("S01 normal control: normal exit after RUNNING handoff — exact debt, receipt, committed status handoff settles and clears the blocker", async () => {
		const h = makeHarness({ workdir })
		try {
			const launched = await launch(h, `/bin/sh -c 'sleep 0.15; printf "vcc03s-s01\\n"'`)
			expect(launched.status).toBe("running")
			const jobId = launched.jobId as string

			// REGISTRATION boundary: the owned non-notify debt exists at the
			// RUNNING handoff, and no terminal fact/receipt exists yet.
			expect(blockers(h)).toEqual([jobId])
			expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(1)
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)

			const terminal = await h.waitForLifecycle(
				(e) => e.event === "command_job_terminal_committed" && e.jobId === jobId,
				"S01 command_job_terminal_committed",
			)
			expect(terminal.jobState).toBe("exited")
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
			expect(blockers(h)).toEqual([jobId])

			const toolCallId = "call-vcc03s-s01"
			const arm = await runStatusArm(h, { jobId, toolCallId })

			expect(arm.resultState).toBe("exited")
			expect(arm.appends).toBe(1)
			expect(arm.deferredBeforeCommit).toEqual([1])
			expect(arm.commitCallbacks).toEqual([toolCallId])
			expect(arm.handoffIsError).toEqual([false])
			expect(arm.commitReturn).toEqual([1])
			expect(blockers(h)).toEqual([])
		} finally {
			await h.dispose()
		}
	})

	it("S02 cancellation control: real cancellation with successful containment — request, termination, clean containment disposition, receipt and status settlement", async () => {
		const h = makeHarness({ workdir })
		try {
			const launched = await launch(h, "/bin/sh -c 'sleep 30'")
			expect(launched.status).toBe("running")
			const jobId = launched.jobId as string
			expect(blockers(h)).toEqual([jobId])

			const cancelResult = await h.manager.cancel({ jobId })
			expect(cancelResult.ok).toBe(true)
			if (cancelResult.ok) expect(cancelResult.state).toBe("cancelled")

			await h.waitForLifecycle(
				(e) => e.event === "command_job_terminal_committed" && e.jobId === jobId,
				"S02 command_job_terminal_committed",
			)
			// Successful containment: NO containment-failure publication.
			expect(h.events.some((e) => e.event === "command_job_containment_failed" && e.jobId === jobId)).toBe(false)
			expect(h.coordinator.terminalDispositionFor(jobId)).toBeUndefined()
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
			expect(blockers(h)).toEqual([jobId])

			const toolCallId = "call-vcc03s-s02"
			const arm = await runStatusArm(h, { jobId, toolCallId })

			expect(arm.resultState).toBe("cancelled")
			expect(arm.deferredBeforeCommit).toEqual([1])
			expect(arm.commitCallbacks).toEqual([toolCallId])
			expect(arm.commitReturn).toEqual([1])
			expect(blockers(h)).toEqual([])
		} finally {
			await h.dispose()
		}
	})

	it("S03/S04 failure treatment + reconciliation: cancellation with a controlled containment failure, then the authentic bounded reconciliation", async () => {
		// CONTROLLED EXTERNAL FAULT at the incumbent kernel-postcondition seam.
		let verdict: ProbeVerdict = "alive"
		const h = makeHarness({
			workdir,
			probe: () => verdict,
			reconciliation: { enabled: true, intervalMs: 10, maxAttempts: 1000, horizonMs: 120_000 },
		})
		try {
			const launched = await launch(h, "/bin/sh -c 'sleep 30'")
			expect(launched.status).toBe("running")
			const jobId = launched.jobId as string
			expect(blockers(h)).toEqual([jobId])

			const cancelResult = await h.manager.cancel({ jobId })
			expect(cancelResult.ok).toBe(true)

			await h.waitForLifecycle(
				(e) => e.event === "command_job_containment_failed" && e.jobId === jobId,
				"S03 command_job_containment_failed",
			)
			// Real classifier: the terminal snapshot is containment_failed.
			const snapshot = await h.manager.status({ jobId, waitMs: 0 })
			expect(snapshot.ok).toBe(true)
			if (snapshot.ok) expect(snapshot.snapshot.state).toBe("containment_failed")
			// No terminal commit for this job — no positive receipt.
			expect(h.events.some((e) => e.event === "command_job_terminal_committed" && e.jobId === jobId)).toBe(false)
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
			// The job-specific disposition is retained.
			expect(h.coordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
			// Debt is still held, and the HOJO fallback is structurally empty.
			expect(blockers(h)).toEqual([jobId])
			expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toEqual([])

			const toolCallId = "call-vcc03s-s03"
			const arm = await runStatusArm(h, { jobId, toolCallId })

			expect(arm.resultState).toBe("containment_failed")
			expect(arm.deferredBeforeCommit).toEqual([1])
			expect(arm.commitCallbacks).toEqual([toolCallId])
			expect(arm.handoffIsError).toEqual([false])
			expect(arm.commitReturn).toEqual([1])
			// The containment guard survives the observation settlement.
			expect(h.coordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
			// ACT-CLINEMM-VCC-03L (W0 strengthening): the OBSERVATION STATE is
			// asserted INDEPENDENTLY of the containment guard. The guarded
			// settlement drained the owned non-notify observation while the
			// containment requirement is still held — the two states are not
			// the same state.
			expect(blockers(h)).toEqual([])
			expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(0)
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
			expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])
			expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			// ---- S04 reconciliation (continuation of S03) ------------------
			verdict = "gone"
			await h.waitForLifecycle(
				(e) => e.event === "command_job_containment_reconciled" && e.jobId === jobId,
				"S04 command_job_containment_reconciled",
			)
			expect(h.coordinator.terminalDispositionFor(jobId)).toBeUndefined()
			const reconciled = await h.manager.status({ jobId, waitMs: 0 })
			expect(reconciled.ok).toBe(true)
			if (reconciled.ok) expect(reconciled.snapshot.state).toBe("cancelled")
			// Reconciliation retires ONLY the containment requirement: it does
			// not record a terminal receipt and does not resurrect observation
			// debt that was already settled.
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
			expect(blockers(h)).toEqual([])
			expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(0)
		} finally {
			await h.dispose()
		}
	})
})

/**
 * SECONDARY (abrupt batch) — a scripted model issuing TWO tool calls in one
 * response (the production default `toolExecution: "sequential"` multi-tool
 * dispatch). Unlike `ScriptedStatusModel` this one dispatches a batch.
 */
class ScriptedBatchModel implements AgentModel {
	private step = 0
	private readonly calls: Array<{ toolCallId: string; jobId: string }>

	constructor(calls: Array<{ toolCallId: string; jobId: string }>) {
		this.calls = calls
	}

	async stream(_request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		if (this.step++ === 0) {
			const calls = this.calls
			return (async function* () {
				for (const c of calls) {
					yield {
						type: "tool-call-delta" as const,
						toolCallId: c.toolCallId,
						toolName: "command_status",
						inputText: JSON.stringify({ jobId: c.jobId, waitMs: 0 }),
					}
				}
				yield { type: "finish" as const, reason: "tool-calls" as const }
			})()
		}
		return (async function* () {
			yield { type: "text-delta" as const, text: "ack" }
			yield { type: "finish" as const, reason: "stop" as const }
		})()
	}
}

interface BatchArm {
	hookCalls: string[]
	commitCallbacks: string[]
	commitReturn: number[]
	appends: number
	runStatus: string
}

async function runBatchArm(
	h: Harness,
	options: {
		calls: Array<{ toolCallId: string; jobId: string }>
		stopAfterToolCallId?: string
	},
): Promise<BatchArm> {
	const tool = createCommandStatusTool(h.manager, {
		backgroundNotifyCoordinator: h.coordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		deferCanonicalObservationSettlement: true,
	})
	const model = new ScriptedBatchModel(options.calls)
	const arm: BatchArm = {
		hookCalls: [],
		commitCallbacks: [],
		commitReturn: [],
		appends: 0,
		runStatus: "unknown",
	}
	const runtime = new AgentRuntime({
		model,
		tools: [tool],
		hooks: {
			// THE PRODUCTION afterTool STOP-CONTROL CONTRACT (`AgentAfterToolResult
			// .stop` — the shape `hooks-adapter.mapStopOrContextResult` and the
			// session orchestrator's `trackerSettled()` return). The runtime's own
			// `applyStopControl` throws ControlledStopError at agent-runtime.ts:13822
			// — OUTSIDE the executor try/catch.
			afterTool: (ctx) => {
				arm.hookCalls.push(ctx.toolCall.toolCallId)
				if (options.stopAfterToolCallId && ctx.toolCall.toolCallId === options.stopAfterToolCallId) {
					return { stop: true, reason: "vcc03s controlled stop after earlier sibling result" }
				}
				return undefined
			},
		},
		onToolResultCommitted: (handoff) => {
			arm.commitCallbacks.push(handoff.toolCallId)
			arm.commitReturn.push(h.coordinator.commitDeferredCanonicalObservations(handoff))
		},
	})
	runtime.subscribe((event) => {
		if (event.type !== "message-added") return
		const message = (event as { message?: { role?: string; content?: unknown } }).message
		if (!message || message.role !== "tool") return
		const content = message.content
		if (!Array.isArray(content)) return
		for (const part of content) {
			const candidate = part as { type?: string; toolCallId?: string }
			if (candidate.type === "tool-result") arm.appends += 1
		}
	})
	try {
		const result = await runtime.run("observe the owned terminal job (batch)")
		arm.runStatus = result.status
	} catch {
		arm.runStatus = runtime.snapshot().status
	}
	return arm
}

describe("ACT-CLINEMM-VCC-03S — secondary abrupt-batch arm", () => {
	let workdir = ""
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "vcc03s-secondary-"))
	})

	afterEach(() => {
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("S05/S06 abrupt-batch arm → authentic reconciliation: stop-control leaves the observation outstanding; reconciliation retires containment only; the debt is settled by a later legitimate canonical status request", async () => {
		// ACT-CLINEMM-VCC-03L (S06): the mutable external probe. `alive` at the
		// cancellation seam produces the S05 precondition; flipping it to `gone`
		// lets the AUTHENTIC manager reconciliation (S04 mechanism) run.
		let verdict: ProbeVerdict = "alive"
		const h = makeHarness({
			workdir,
			probe: () => verdict,
			reconciliation: { enabled: true, intervalMs: 1000, maxAttempts: 50, horizonMs: 120_000 },
		})
		try {
			// ---- S05 precondition (same exact job throughout) --------------
			const launched = await launch(h, "/bin/sh -c 'sleep 30'")
			expect(launched.status).toBe("running")
			const jobId = launched.jobId as string
			expect(blockers(h)).toEqual([jobId])

			const cancelResult = await h.manager.cancel({ jobId })
			expect(cancelResult.ok).toBe(true)
			await h.waitForLifecycle(
				(e) => e.event === "command_job_containment_failed" && e.jobId === jobId,
				"SECONDARY command_job_containment_failed",
			)
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)

			const callA = "call-vcc03s-s05-a"
			const callB = "call-vcc03s-s05-b"
			const arm = await runBatchArm(h, {
				calls: [
					{ toolCallId: callA, jobId },
					{ toolCallId: callB, jobId },
				],
				stopAfterToolCallId: callB,
			})

			// Both siblings' executors ran and the hook observed both.
			expect(arm.hookCalls).toEqual([callA, callB])
			// STOP control escaped the executor: no commit, no append.
			expect(arm.runStatus).toBe("aborted")
			expect(arm.commitCallbacks).toEqual([])
			expect(arm.appends).toBe(0)
			// The observation obligation is STILL held and the fallback is
			// structurally empty (no receipt) — truthful unresolved containment.
			expect(blockers(h)).toEqual([jobId])
			expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toEqual([])
			expect(h.coordinator.terminalDispositionFor(jobId)?.kind).toBe("containment_failed")
			// Deferred roots recorded by both executors remain pending: the
			// invocation was stopped before its committed handoff.
			expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(2)
			expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(1)
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)

			// ---- S06.2 authentic reconciliation ----------------------------
			// Change ONLY the external postcondition probe alive → gone.
			verdict = "gone"
			await h.waitForLifecycle(
				(e) => e.event === "command_job_containment_reconciled" && e.jobId === jobId,
				"S06 command_job_containment_reconciled",
			)
			const reconciled = await h.manager.status({ jobId, waitMs: 0 })
			expect(reconciled.ok).toBe(true)
			if (reconciled.ok) expect(reconciled.snapshot.state).toBe("cancelled")
			// Containment guard retired by the authoritative reconciliation.
			expect(h.coordinator.terminalDispositionFor(jobId)).toBeUndefined()
			// Reconciliation does NOT settle the observation obligation and
			// does NOT produce a terminal receipt.
			expect(blockers(h)).toEqual([jobId])
			expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(1)
			expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
			// The HOJO fallback remains ineligible: no compact receipt backs it.
			expect(h.coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID).map((f) => f.jobId)).toEqual([])
			// The stopped batch's deferred roots are still pending (no commit
			// callback ever fired for those invocation ids).
			expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(2)

			// ---- S06.4 one later legitimate canonical status request ------
			const toolCallId = "call-vcc03s-s06"
			const later = await runStatusArm(h, { jobId, toolCallId })
			expect(later.resultState).toBe("cancelled")
			expect(later.deferredBeforeCommit).toEqual([3])
			expect(later.commitCallbacks).toEqual([toolCallId])
			expect(later.handoffIsError).toEqual([false])
			expect(later.commitReturn).toEqual([1])
			expect(later.appends).toBe(1)
			// The authorised later observation settles the outstanding debt.
			expect(blockers(h)).toEqual([])
			expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(0)
		} finally {
			await h.dispose()
		}
	})
})
