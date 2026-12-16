/**
 * ACT-CLINEMM-TERMINAL-OBSERVATION-CONSERVATION-01 (TOC-01) — W1/W2.
 *
 * THE INCIDENT SHAPE (ACT §1)
 * ---------------------------
 *   state=exited
 *   stderr=zsh:1: nice(5) failed: operation not permitted
 *   (the wrapper produced no compiler verdict)
 *
 * The incident is NOT the BJCC-07 `cancelled` / `containment_failed` class
 * already qualified by `post-settlement-completion-liveness.bjcc07`: the
 * offending job reached the ORDINARY `exited` terminal class with an
 * UNSUCCESSFUL execution outcome.
 *
 * CHAIN EXERCISED (no load-bearing substitution)
 * ----------------------------------------------
 *   REAL `CommandJobManager` subprocess that EXITS NON-ZERO
 *     -> REAL terminal publication (`state: "exited"`, `exitCode: 5`)
 *     -> REAL non-notify observation debt (`recordNonNotifyTerminalObservation`,
 *        exactly what `vscode-run-commands-tool.ts:2189` records at the
 *        RUNNING handoff)
 *     -> REAL terminal ledger (REAL compiled Elm kernel)
 *     -> REAL `taskWorkLedgerCompletionHold`
 *     -> the hold's OWN prescribed transport (`command_status`) through the
 *        REAL tool, with the REAL committed-tool-result handoff wired exactly
 *        as `vscode-session-host.ts` wires it
 *     -> REAL coordinator settlement -> REAL hold RELEASE
 *
 * The ONLY substituted component is the model TRANSPORT (a scripted
 * `AgentModel`), which is what makes the tool call deterministic.
 *
 * W2 RESULT — RED NOT REPRODUCED
 * ------------------------------
 * Every arm below is GREEN at the TOC-01 entry head. The mission contract
 *
 *   authoritative required result consumed
 *     + all applicable obligations settled
 *     -> completion can progress
 *
 * HOLDS for the incident's own terminal shape (`state: "exited"`,
 * non-zero exit code, the incident's `nice(5) failed` stderr) under EVERY
 * supported consuming observation form:
 *
 *   A  { jobId, waitMs: 0 }      settled, hold released
 *   B  { allOutstanding: true }  settled, hold released
 *   C  { jobId, awaitTerminal }  settled, hold released
 *   F  no consuming observation  hold RETAINED (negative control)
 *   G  notify-owned result already HELD by the coordinator, then observed
 *      -> the observed identity stops holding completion
 *
 * So this file is preserved as the NOT_REPRODUCED conservation witness: it
 * is the evidence that the reproducible incident shape is already conserved,
 * and it will FAIL if a future change breaks any of these behaviours.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	setOutstandingTerminalObservationProvider,
	taskWorkLedgerCompletionHold,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn(), trace: vi.fn() },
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

const SESSION_ID = "sess-toc01-liveness"
const TASK_ID = "task-toc01-liveness"

interface Handoff {
	toolCallId: string
	toolName: string
	isError: boolean
	output: unknown
}

type ObservationInput = Record<string, unknown>

/**
 * THE SCRIPTED MODEL TRANSPORT (the only substitution).
 *
 * FIRST dispatch: ONE `command_status` call with the arm's observation input.
 * Later dispatches answer with plain text so the runtime ends.
 */
class ObservingModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	readonly toolCallId = "call-toc01-observe"

	constructor(private readonly input: ObservationInput) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const dispatchIndex = this.requests.length
		this.requests.push(request)
		const events: AgentModelEvent[] =
			dispatchIndex === 0
				? [
						{
							type: "tool-call-delta",
							toolCallId: this.toolCallId,
							toolName: "command_status",
							input: this.input,
						},
						{ type: "finish", reason: "tool-calls" },
					]
				: [
						{ type: "text-delta", text: "observed" },
						{ type: "finish", reason: "stop" },
					]
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

describe("ACT-CLINEMM-TERMINAL-OBSERVATION-CONSERVATION-01 — unsuccessful terminal observation", () => {
	let root = ""
	let workdir = ""
	let workspace = ""
	let sessionsDir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const attached = new Set<string>()
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
		CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	}

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		root = mkdtempSync(join(tmpdir(), "toc01-liveness-"))
		workdir = join(root, "work")
		sessionsDir = join(root, "sessions")
		workspace = join(root, "workspace")
		mkdirSync(workdir, { recursive: true })
		mkdirSync(sessionsDir, { recursive: true })
		mkdirSync(workspace, { recursive: true })
		process.env.HOME = root
		process.env.CLINE_DIR = join(root, ".cline")
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
		manager = new CommandJobManager({ containmentReconciliation: { enabled: false } })
		coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
	})

	afterEach(async () => {
		setOutstandingTerminalObservationProvider(undefined)
		for (const sessionId of attached) {
			try {
				disposeTaskWorkLedgerBinding(sessionId)
			} catch {
				// a fixture that already failed closed must not mask the assertion
			}
		}
		attached.clear()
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
		if (root.length > 0) rmSync(root, { recursive: true, force: true })
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
		else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
		if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
			delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		} else {
			process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
		}
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	/**
	 * Start ONE real background job that EXITS NON-ZERO after the RUNNING
	 * handoff has been taken. `waitBudgetMs: 0` guarantees `start.state ===
	 * "running"` (so the production non-notify debt is established at the
	 * RUNNING handoff exactly as `vscode-run-commands-tool.ts:2149-2194`
	 * requires), and the short `sleep` makes the terminal transition happen
	 * after the handoff without racing the admission path.
	 */
	async function startFailingJob(): Promise<{ jobId: string; status: Record<string, unknown> }> {
		const started = await manager.start({
			command: `/bin/sh -c 'sleep 0.2; echo "zsh:1: nice(5) failed: operation not permitted" >&2; exit 5'`,
			cwd: workdir,
			waitBudgetMs: 0,
			executionDeadlineMs: 600_000,
		})
		expect(started.state).toBe("running")
		await started.terminalPromise
		const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
		return { jobId: started.jobId, status: status.snapshot as unknown as Record<string, unknown> }
	}

	/** The PRODUCTION debt: the non-notify observation at the RUNNING handoff. */
	function recordProductionDebt(jobId: string) {
		expect(
			coordinator.recordNonNotifyTerminalObservation({
				jobId,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
			}).kind,
		).toBe("recorded")
	}

	function buildAgent(model: ObservingModel, tools: unknown[], onToolResultCommitted: (handoff: Handoff) => void) {
		return new AgentRuntime({
			model,
			tools,
			maxIterations: 4,
			resourceBudget: new ResourceAdmissionEnvelope({ maxLogicalRequests: 50 }),
			messageModelInfo: { id: "mock-model", provider: "mock-provider" },
			onToolResultCommitted,
		} as never)
	}

	/** Attach + drive the REAL ledger to a completed terminal disposition. */
	async function terminalLedger(): Promise<void> {
		writeFileSync(join(workspace, "toc01-artifact.txt"), "terminal observation conservation witness\n")
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "TOC01: terminal observation conservation.",
			mode: "act",
			completionCondition: `exists:${join(workspace, "toc01-artifact.txt")}`,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		if (!binding) throw new Error("the fixture requires an attached TWL binding")
		attached.add(SESSION_ID)
		const rootItemId = binding.coordinator.model().items[0]?.itemId
		if (!rootItemId) throw new Error("the fixture requires a root obligation")
		expect((await binding.coordinator.verifyItem(rootItemId)).kind).toBe("committed")
		expect((await binding.coordinator.evaluateCompletion()).kind).toBe("committed")
		expect(binding.coordinator.model().status.kind).toBe("terminal")
	}

	/** THE PRODUCTION PROVIDER SHAPE (`SdkController`): owner-scoped. */
	function registerProductionProvider(): void {
		setOutstandingTerminalObservationProvider((sessionId) => {
			if (sessionId !== SESSION_ID) return []
			return coordinator.unconsumedOwnedTerminalJobIdsForOwner(sessionId, TASK_ID)
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/** Run the hold's OWN prescribed transport through REAL tool + REAL commit handoff. */
	async function observeThroughProductionSeam(input: ObservationInput) {
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
		const model = new ObservingModel(input)
		const handoffs: Handoff[] = []
		let settledByCommit = 0
		const agent = buildAgent(model, [tool], (handoff) => {
			handoffs.push(handoff)
			settledByCommit = coordinator.commitDeferredCanonicalObservations(handoff)
		})
		await (agent.run as never as (p: string) => Promise<unknown>)("observe the outstanding terminal result")
		return { model, handoffs, settledByCommit }
	}

	/**
	 * TOC01-W1-A — THE INCIDENT SHAPE. An owned background job terminalizes
	 * `exited` with a NON-ZERO exit code. The prescribed transport then
	 * observes it. The hold MUST release: consumption is not verification,
	 * and an unsuccessful execution outcome is not a completion barrier.
	 */
	it("A: an unsuccessful EXITED terminal result is consumed by command_status and the hold releases", async () => {
		const job = await startFailingJob()

		// BOUNDARY 1 — THE INCIDENT'S OWN TERMINAL CLASS AND OUTCOME.
		expect(job.status.state).toBe("exited")
		expect(job.status.exitCode).toBe(5)

		recordProductionDebt(job.jobId)
		registerProductionProvider()
		await terminalLedger()

		// BOUNDARY 2 — OBSERVATION DEBT EXISTS (the hold the incident saw).
		expect(ownedOutstanding()).toEqual([job.jobId])
		const holdBefore = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof holdBefore).toBe("string")
		expect(holdBefore).toContain("Completion is HELD")
		expect(holdBefore).toContain(job.jobId)

		// BOUNDARY 3 — the prescribed transport through the REAL seam.
		const observation = await observeThroughProductionSeam({ jobId: job.jobId, waitMs: 0 })
		expect(observation.handoffs).toHaveLength(1)
		const committed = observation.handoffs[0]
		expect(committed.toolName).toBe("command_status")
		expect(committed.isError).toBe(false)
		const records = Array.isArray(committed.output) ? committed.output : [committed.output]
		const observed = (records[0] ?? {}) as Record<string, unknown>
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(job.jobId)
		expect(observed.state).toBe("exited")

		// BOUNDARY 4 — SETTLEMENT_AUTHORIZED at the committed handoff.
		expect(observation.settledByCommit).toBe(1)

		// BOUNDARY 5 — observation debt removed.
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		// BOUNDARY 6 — the REAL ledger gate releases.
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	/**
	 * TOC01-W1-B — THE BATCH FORM. The same unsuccessful terminal result,
	 * observed through the OTHER supported consuming transport
	 * (`{ allOutstanding: true }`), must settle identically (T14).
	 */
	it("B: the allOutstanding batch form consumes the same unsuccessful result", async () => {
		const job = await startFailingJob()
		expect(job.status.state).toBe("exited")
		expect(job.status.exitCode).toBe(5)
		recordProductionDebt(job.jobId)
		registerProductionProvider()
		await terminalLedger()
		expect(ownedOutstanding()).toEqual([job.jobId])

		const observation = await observeThroughProductionSeam({ allOutstanding: true })
		expect(observation.handoffs).toHaveLength(1)
		const records = Array.isArray(observation.handoffs[0].output)
			? (observation.handoffs[0].output as unknown[])
			: [observation.handoffs[0].output]
		const envelope = (records[0] ?? {}) as Record<string, unknown>
		expect(envelope.allOutstanding).toBe(true)
		const perIdentity = Array.isArray(envelope.results) ? (envelope.results as Record<string, unknown>[]) : []
		expect(perIdentity).toHaveLength(1)
		expect(perIdentity[0]?.jobId).toBe(job.jobId)
		expect(perIdentity[0]?.ok).toBe(true)
		expect(perIdentity[0]?.state).toBe("exited")

		expect(observation.settledByCommit).toBe(1)
		expect(ownedOutstanding()).toEqual([])
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	/**
	 * TOC01-W1-C — THE HOST-OWNED TERMINAL AWAIT. The form the ACT harness's
	 * own hold text recommends for a job that has already terminalized.
	 */
	it("C: the awaitTerminal form consumes the same unsuccessful result", async () => {
		const job = await startFailingJob()
		expect(job.status.state).toBe("exited")
		recordProductionDebt(job.jobId)
		registerProductionProvider()
		await terminalLedger()
		expect(ownedOutstanding()).toEqual([job.jobId])

		const observation = await observeThroughProductionSeam({ jobId: job.jobId, awaitTerminal: true })
		expect(observation.handoffs).toHaveLength(1)
		const records = Array.isArray(observation.handoffs[0].output)
			? (observation.handoffs[0].output as unknown[])
			: [observation.handoffs[0].output]
		const observed = (records[0] ?? {}) as Record<string, unknown>
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(job.jobId)
		expect(observed.state).toBe("exited")

		expect(observation.settledByCommit).toBe(1)
		expect(ownedOutstanding()).toEqual([])
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toBeUndefined()
	})

	/**
	 * TOC01-W1-F — NEGATIVE CONTROL (must stay RED-adjacent): a terminal but
	 * UNCONSUMED required result retains its hold. This proves the harness
	 * really exercises the barrier rather than an always-empty set.
	 */
	it("F: a terminal but UNCONSUMED unsuccessful result retains the hold", async () => {
		const job = await startFailingJob()
		recordProductionDebt(job.jobId)
		registerProductionProvider()
		await terminalLedger()

		expect(ownedOutstanding()).toEqual([job.jobId])
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")
		expect(hold).toContain(job.jobId)
		// A status-only look at the manager (no tool, no commit) consumes nothing.
		const status = await manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(status.ok).toBe(true)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	/**
	 * TOC01-W1-G — THE NOTIFY-OWNED HELD TERMINAL RESULT.
	 *
	 * A terminal fact that arrived while another notify-owned job was still
	 * in flight is moved OUT of the marker map into the coordinator's
	 * `heldTerminalResults` set (coalesced-wake discipline). This arm asks
	 * whether a SUPPORTED consuming observation can then settle it.
	 *
	 * The arm asserts the MISSION CONTRACT (the observed identity is no
	 * longer outstanding). It is therefore the RED/GREEN discriminator for
	 * this class, not an assertion of incumbent behaviour.
	 */
	it("G: an observed notify-owned HELD terminal result stops holding completion", async () => {
		const job = await startFailingJob()
		expect(job.status.state).toBe("exited")

		expect(coordinator.registerMarker({ jobId: job.jobId, sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe("registered")
		expect(coordinator.registerMarker({ jobId: "cmd_toc01_second", sessionId: SESSION_ID, taskId: TASK_ID }).kind).toBe(
			"registered",
		)

		const consumed = await coordinator.consumeTerminal({
			jobId: job.jobId,
			terminalState: job.status.state as never,
			exitCode: job.status.exitCode as number,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(consumed.kind).toBe("held")

		registerProductionProvider()
		await terminalLedger()

		expect(ownedOutstanding()).toContain(job.jobId)
		// The hold is the MULTI-result form here (the still-live second job
		// plus the held result), which deliberately does not enumerate ids.
		expect(await taskWorkLedgerCompletionHold(SESSION_ID)).toContain("Completion is HELD")

		const observation = await observeThroughProductionSeam({ jobId: job.jobId, waitMs: 0 })
		const records = Array.isArray(observation.handoffs[0].output)
			? (observation.handoffs[0].output as unknown[])
			: [observation.handoffs[0].output]
		const observed = (records[0] ?? {}) as Record<string, unknown>
		expect(observed.ok).toBe(true)
		expect(observed.jobId).toBe(job.jobId)
		expect(observed.state).toBe("exited")

		// THE CONTRACT: the observed terminal identity is no longer a
		// completion barrier. Only the still-running second job may hold.
		expect(ownedOutstanding()).not.toContain(job.jobId)
	})
})
