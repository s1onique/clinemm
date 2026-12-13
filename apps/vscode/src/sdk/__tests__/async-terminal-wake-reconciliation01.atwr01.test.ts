/**
 * ACT-CLINEMM-ASYNC-TERMINAL-WAKE-RECONCILIATION-01 / ATWR-01 — W1 decisive
 * executable causal discriminator.
 *
 * MISSION. Establish whether an already-settled terminal observation can
 * still authorize a redundant model wake.
 *
 * REAL PRODUCTION BOUNDARIES exercised (no synthetic stand-ins):
 *
 *   BackgroundNotifyCoordinator (apps/vscode/src/sdk/background-notify-coordinator.ts)
 *     -> options.enqueueTerminalWake            (wired to host.runTurn below)
 *     -> LocalRuntimeHost.runTurn({delivery:"queue"})
 *          -> PendingPromptsController.enqueue          (C4 queue boundary)
 *     -> options.discardQueuedWake
 *          -> discardQueuedWakeForJobIdOnHost           (SdkController.ts:1339 —
 *             the EXACT production adapter `Controller.discardQueuedWakeForJobId`
 *             invokes at SdkController.ts:6168)
 *          -> host.pendingPrompts("list"|"delete", …)   (the session-host surface)
 *     -> PendingPromptsController.scheduleDrain / drain   (admission boundary)
 *          -> deps.send -> LocalRuntimeHost.runTurn (immediate)
 *          -> agent.run                                  (the model invocation)
 *
 * WHY THIS IS THE NARROWEST DEFECT WITNESS. The coordinator's dual-delivery
 * arbitration is correct: `resolveObligation` deletes the jobId from
 * `wakeEnqueuedJobIds` and asks the host to remove the queued wake through
 * `discardQueuedWake`. The load-bearing question is therefore whether that
 * callback can actually SEE the queue. `discardQueuedWakeForJobIdOnHost`
 * reads the listing SYNCHRONOUSLY:
 *
 *     const list = host.pendingPrompts("list", { sessionId })
 *     entries = Array.isArray(list) ? list : []
 *
 * while the production session host declares and returns a Promise:
 *
 *     pendingPrompts(action:"list", …): Promise<SessionPendingPrompt[]>
 *     … case "list": return this.inner.pendingPrompts.list(input)
 *
 * `Array.isArray(Promise)` is false, so the adapter observes an EMPTY listing
 * and answers `not_found` for a wake that is really queued. The supersession
 * cannot be CONFIRMED, so the obsolete wake survives to admission.
 *
 * EVIDENCE LEVELS kept distinct (incumbent TWQC01 discipline):
 *   (a) adapter decision   — discardQueuedWakeForJobIdOnHost return value
 *   (b) queue state        — the real pendingPrompts listing (awaited)
 *   (c) wake admission     — the drain dispatching the entry
 *   (d) model invocation   — agent.run call count (the cardinality the ACT
 *                            requires; NOT a test-authored wake classifier)
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentResult, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX,
	BackgroundNotifyCoordinator,
	formatTerminalWakePrompt,
} from "../background-notify-coordinator"
import type { CommandJobState } from "../command-job-types"
import { discardQueuedWakeForJobIdOnHost } from "../SdkController"

const JOB_ID = "job-atwr01-wake"
const OTHER_JOB_ID = "job-atwr01-wake-b"
const SESSION_ID = "sess-atwr01"
const TASK_ID = "task-atwr01"
const terminalState: CommandJobState = "exited"
const OUTPUT_TAIL = "typecheck: ok"

/**
 * Deterministic microtask drain. `PendingPromptsController.scheduleDrain`
 * schedules with `queueMicrotask`, so a bounded number of `setImmediate`
 * turns is a deterministic barrier (the incumbent TWQC01 discipline), NOT a
 * sleep.
 */
async function flush(turns = 6): Promise<void> {
	for (let i = 0; i < turns; i += 1) {
		await new Promise((resolve) => setImmediate(resolve))
	}
}

interface AgentGate {
	/** While true the session cannot start a run, so the queue holds. */
	busy: boolean
}
function makeAgentStub(gate: AgentGate) {
	let running = false
	const result = (): AgentResult => ({
		finishReason: "completed",
		text: "",
		messages: [],
		toolCalls: [],
		usage: {
			inputTokens: 1,
			outputTokens: 1,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
		durationMs: 1,
		iterations: 1,
		model: { id: "mock", provider: "mock" },
		startedAt: new Date(),
		endedAt: new Date(),
	})
	const run = vi.fn(async (): Promise<AgentResult> => {
		running = true
		await new Promise((resolve) => setImmediate(resolve))
		running = false
		return result()
	})
	const continueFn = vi.fn(async (): Promise<AgentResult> => {
		running = true
		await new Promise((resolve) => setImmediate(resolve))
		running = false
		return result()
	})
	const agent = {
		run,
		continue: continueFn,
		// The admission gate. While `gate.busy` the session "cannot start a
		// run", so `scheduleDrain` refuses to drain — the exact production
		// condition under which a wake stays QUEUED and can become obsolete
		// before dispatch.
		canStartRun: vi.fn(() => gate.busy === false && running === false),
		abort: vi.fn(() => {
			running = false
		}),
		subscribeEvents: vi.fn().mockReturnValue(() => {}),
		subscribeRecoveryStateChange: vi.fn().mockReturnValue(() => {}),
		getAgentId: vi.fn().mockReturnValue("agent-atwr01"),
		getConversationId: vi.fn().mockReturnValue("conv-atwr01"),
		shutdown: vi.fn().mockResolvedValue(undefined),
		getMessages: vi.fn().mockReturnValue([]),
	}
	return { agent, run, continueRun: continueFn }
}

function makeSessionServiceMock() {
	return {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest.json",
			messagesPath: "/tmp/messages.json",
			manifest: {
				version: 1,
				session_id: SESSION_ID,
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
		updateSessionStatus: vi.fn().mockResolvedValue({ updated: true, endedAt: new Date().toISOString() }),
		writeSessionManifest: vi.fn().mockResolvedValue(undefined),
		listSessions: vi.fn().mockResolvedValue([]),
		deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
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

function makeStartConfig() {
	return {
		sessionId: SESSION_ID,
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

async function makeHost(gate: AgentGate) {
	const { agent, run, continueRun } = makeAgentStub(gate)
	const host = new LocalRuntimeHost({
		distinctId: "act-atwr01",
		sessionService: makeSessionServiceMock() as never,
		runtimeBuilder: {
			build: vi.fn().mockReturnValue({
				tools: [],
				teamRuntime: undefined,
				teamRestoredFromPersistence: false,
				shutdown: vi.fn().mockResolvedValue(undefined),
			}),
		} as never,
		createAgent: () => agent as never,
		logger: makeLoggerStub(),
	})
	await host.startSession({ source: "vscode", interactive: true, config: makeStartConfig() })
	return {
		host,
		runAgentSpy: run,
		// REAL model-invocation cardinality. A session's FIRST turn executes
		// through `agent.run`; every SUBSEQUENT turn in the same started
		// conversation executes through `agent.continue`
		// (`local-runtime-host.ts` `shouldContinue = session.started ||
		// getMessages().length > 0`). Counting only `run` would silently
		// UNDER-count the wake cardinality of a drained continuation.
		modelInvocations: () => run.mock.calls.length + continueRun.mock.calls.length,
	}
}

/**
 * The coordinator wired with the REAL production discard adapter. The adapter
 * is handed the real host, and `discardQueuedWakeForJobIdOnHost` declares the
 * host's `pendingPrompts` surface itself — so this is the production call
 * shape, NOT a test-authored reimplementation of the discard policy.
 */
function makeCoordinator(host: LocalRuntimeHost, wakeAckKind: "delivered" | "rejected" | "session_gone" = "delivered") {
	let now = 0
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
		enqueueTerminalWake: ({ sessionId, prompt, jobId }) =>
			host
				.runTurn({ sessionId, prompt, delivery: "queue", jobId })
				.then(() => ({ kind: wakeAckKind }) as { kind: "delivered" | "rejected" | "session_gone" }),
		discardQueuedWake: ({ sessionId, jobId }) =>
			discardQueuedWakeForJobIdOnHost(
				makeSessionHostProxy(host) as unknown as Parameters<typeof discardQueuedWakeForJobIdOnHost>[0],
				sessionId,
				jobId,
				{ warn: vi.fn() },
			),
		now: () => ++now,
	})
}

/**
 * The EXACT production session-host surface the discard adapter is handed.
 *
 * `Controller.discardQueuedWakeForJobId` (SdkController.ts:6168) passes
 * `active.sdkHost`, i.e. the callable `VscodeSessionHost`, NOT the inner
 * `LocalRuntimeHost`. `VscodeSessionHost.pendingPrompts(action, input)`
 * (vscode-session-host.ts:1293-1305) is a thin switch that forwards to the
 * inner service API:
 *
 *     case "list":   return this.inner.pendingPrompts.list(input)
 *     case "delete": return this.inner.pendingPrompts.delete(input)
 *     case "count":  return this.inner.pendingPrompts.count(input.sessionId)
 *
 * Forwarding to the REAL `LocalRuntimeHost` service methods is therefore the
 * production wire, and the returned values are the real promises the real
 * proxy returns.
 */
function makeSessionHostProxy(host: LocalRuntimeHost) {
	return {
		pendingPrompts(action: "list" | "update" | "delete" | "count", input: { sessionId: string; promptId?: string }) {
			switch (action) {
				case "list":
					return host.pendingPrompts.list({ sessionId: input.sessionId })
				case "update":
					return host.pendingPrompts.update({ sessionId: input.sessionId, promptId: input.promptId ?? "" })
				case "delete":
					return host.pendingPrompts.delete({ sessionId: input.sessionId, promptId: input.promptId ?? "" })
				case "count":
					return host.pendingPrompts.count(input.sessionId)
				default:
					throw new Error(`Unsupported pending prompt action: ${String(action)}`)
			}
		},
	}
}

/** The REAL queue listing, awaited (the production session host is async). */
async function queuedWakePrompts(host: LocalRuntimeHost, jobId: string) {
	const listing = await host.pendingPrompts.list({ sessionId: SESSION_ID })
	// EXACT line match. A substring test would let `Job: job-a` match
	// `Job: job-a-b` and silently merge two distinct identities.
	return listing.filter(
		(entry) =>
			typeof entry.prompt === "string" &&
			entry.prompt.startsWith(BACKGROUND_TERMINAL_WAKE_PROMPT_PREFIX) &&
			entry.prompt.split("\n").includes(`Job: ${jobId}`),
	) as Array<{ id?: string; prompt: string }>
}

/**
 * Enqueue ONE legitimate background wake while the session cannot start a
 * run, so the wake stays QUEUED — the production condition under which a
 * notification can become obsolete before dispatch.
 */
async function enqueueQueuedWake(host: LocalRuntimeHost, coordinator: BackgroundNotifyCoordinator, jobId: string) {
	coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	await coordinator.consumeTerminal({
		jobId,
		terminalState,
		exitCode: 0,
		reason: undefined,
		isContainmentFailed: false,
		outputTail: OUTPUT_TAIL,
	})
	await flush()
}

/** Trigger the REAL production drain through a no-op queue mutation. */
async function triggerDrain(host: LocalRuntimeHost) {
	await host.pendingPrompts.delete({ sessionId: SESSION_ID, promptId: "__atwr01_noop__" })
	await flush()
}

describe("ACT-CLINEMM-ASYNC-TERMINAL-WAKE-RECONCILIATION-01 / ATWR-01 W1", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-atwr01-"))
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

	// -----------------------------------------------------------------
	// ATWR-01A — the narrowest defect witness: can the production discard
	// adapter SEE a wake that is really queued?
	// -----------------------------------------------------------------
	it("ATWR-01A-ADAPTER: the production discard adapter must remove a really-queued wake", async () => {
		const gate: AgentGate = { busy: true }
		const { host } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)

			// FACT 1 — the wake is REALLY queued (real production listing,
			// awaited: the real session host returns a Promise).
			const queuedBefore = await queuedWakePrompts(host, JOB_ID)
			expect(queuedBefore.length).toBe(1)
			expect(queuedBefore[0]?.prompt).toBe(
				formatTerminalWakePrompt({
					jobId: JOB_ID,
					terminalState,
					reason: undefined,
					exitCode: 0,
					outputTail: OUTPUT_TAIL,
				}),
			)

			// FACT 2 — the PRODUCTION adapter is asked to discard exactly
			// that wake, through the exact call shape SdkController uses.
			// The adapter honours the host's real listing contract, so it may
			// answer synchronously (plain-array host) or with a Promise
			// (the async session host). Both are production shapes.
			const decision = await Promise.resolve(
				discardQueuedWakeForJobIdOnHost(
					makeSessionHostProxy(host) as unknown as Parameters<typeof discardQueuedWakeForJobIdOnHost>[0],
					SESSION_ID,
					JOB_ID,
					{ warn: vi.fn() },
				),
			)

			// FACT 3 — the queue state AFTER the adapter answered.
			const queuedAfter = await queuedWakePrompts(host, JOB_ID)

			const facts = { decision: decision.kind, queuedBefore: queuedBefore.length, queuedAfter: queuedAfter.length }
			if (decision.kind === "discarded") {
				expect(queuedAfter.length, JSON.stringify(facts)).toBe(0)
			}
			expect(decision.kind, JSON.stringify(facts)).toBe("discarded")
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// ATWR-01B — POSITIVE CONTROL: ordinary asynchronous continuation.
	// The terminal outcome is genuinely UNOBSERVED, the wake is queued, the
	// session becomes able to run, admission happens, and the model is
	// invoked exactly once. This must remain functional.
	// -----------------------------------------------------------------
	it("ATWR-01B-POSITIVE-CONTROL: an unobserved actionable outcome still establishes exactly one model wake", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(1)
			// Nothing admitted yet: the session cannot start a run.
			expect(runAgentSpy.mock.calls.length).toBe(0)

			// The session becomes able to run; a queue mutation triggers the
			// real production drain (the incumbent admission path).
			gate.busy = false
			await triggerDrain(host)

			// LEGITIMATE CONTINUATION CONSERVED: exactly one model invocation.
			expect(runAgentSpy.mock.calls.length).toBe(1)
			// And the wake was really consumed out of the queue.
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// ATWR-01C — DECISIVE RED.
	//
	// 1. A command is admitted and publishes its terminal outcome.
	// 2. A legitimate background notification is QUEUED (session busy).
	// 3. The applicable terminal obligation is settled through the INCUMBENT
	//    canonical observation path (`resolveObligation` — the exact call
	//    `command_status` Path B makes at command-status-tool.ts:835).
	// 4. The queued notification therefore carries NO remaining applicable
	//    obligation and no new information.
	// 5. The notification is nevertheless left for admission.
	// 6. A redundant inference opportunity is admitted.
	// -----------------------------------------------------------------
	it("ATWR-01C-RED: an already-settled observation must not authorize a redundant model wake", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			const queuedBefore = await queuedWakePrompts(host, JOB_ID)

			// RED FACT 1 — the terminal outcome is KNOWN: the coordinator
			// consumed the live marker when it published the terminal fact.
			const terminalOutcomeKnown = coordinator.hasActiveNotify(JOB_ID) === false
			// RED FACT 2 — the notification is QUEUED.
			const notificationQueued = queuedBefore.length === 1

			// Settle the applicable obligation through the INCUMBENT canonical
			// observation path — exactly what `command_status` Path B performs.
			const outstandingBefore = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
			const settle = coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()
			const outstandingAfter = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)

			// RED FACT 3 — the applicable observation is already SETTLED,
			// witnessed as a NON-TRIVIAL conjunction over production state:
			//   (a) no live notification obligation remains for the job
			//       (the terminal fact is KNOWN and consumed), AND
			//   (b) the coordinator's OWN canonical-observation arbitration
			//       recorded the wake as no longer enqueued — i.e. Path B
			//       believes it superseded the queued notification.
			// (b) is false before the observation and true only because
			// `resolveObligation` ran, so this is a discriminating witness,
			// not a trivially-true list check.
			const coordinatorRecordedSupersession = !coordinator.diagnosticWakeEnqueuedJobIds().includes(JOB_ID)
			const applicableObservationAlreadySettled =
				coordinator.hasActiveNotify(JOB_ID) === false && coordinatorRecordedSupersession && outstandingAfter.length === 0

			// RED FACT 4 — the queued notification carries no NEW actionable
			// information: its only subject (JOB_ID's terminal fact) has just
			// been authoritatively observed through the canonical path.
			const queuedAfterSettle = await queuedWakePrompts(host, JOB_ID)
			const newActionableInformation = false

			// Now let the session run and trigger the REAL production drain.
			const invocationsBeforeDrain = runAgentSpy.mock.calls.length
			gate.busy = false
			await triggerDrain(host)
			const invocationsAfterDrain = runAgentSpy.mock.calls.length

			// RED FACT 5 — was a redundant wake ADMITTED?
			const redundantWakeAdmitted = invocationsAfterDrain > invocationsBeforeDrain

			const redFacts = {
				TERMINAL_OUTCOME_KNOWN: terminalOutcomeKnown,
				NOTIFICATION_QUEUED: notificationQueued,
				APPLICABLE_OBSERVATION_ALREADY_SETTLED: applicableObservationAlreadySettled,
				NEW_ACTIONABLE_INFORMATION: newActionableInformation,
				SETTLE_DECISION: settle.kind,
				OUTSTANDING_BEFORE: outstandingBefore,
				OUTSTANDING_AFTER: outstandingAfter,
				COORDINATOR_RECORDED_SUPERSESSION: coordinatorRecordedSupersession,
				QUEUED_WAKE_AFTER_SETTLE: queuedAfterSettle.length,
				QUEUE_CONTRADICTS_COORDINATOR: queuedAfterSettle.length > 0 && coordinatorRecordedSupersession,
				REDUNDANT_WAKE_ADMITTED: redundantWakeAdmitted,
				MODEL_INVOCATIONS_AFTER_SETTLE: invocationsAfterDrain - invocationsBeforeDrain,
			}

			// The GREEN contract: an obsolete notification must not create a
			// new inference opportunity. Under the defect this is 1.
			expect(redFacts, JSON.stringify(redFacts, null, 2)).toMatchObject({
				TERMINAL_OUTCOME_KNOWN: true,
				NOTIFICATION_QUEUED: true,
				APPLICABLE_OBSERVATION_ALREADY_SETTLED: true,
				REDUNDANT_WAKE_ADMITTED: false,
				MODEL_INVOCATIONS_AFTER_SETTLE: 0,
			})
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// ATWR-01D — a genuinely actionable second command must NOT be lost
	// merely because another job's notification was superseded.
	// -----------------------------------------------------------------
	it("ATWR-01D-CONSERVATION: superseding one job's wake keeps a distinct actionable wake", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			await enqueueQueuedWake(host, coordinator, OTHER_JOB_ID)

			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(1)
			expect((await queuedWakePrompts(host, OTHER_JOB_ID)).length).toBe(1)

			// Settle ONLY the first job's obligation.
			const settle = coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()

			// The superseded job's wake must be gone; the distinct actionable
			// job's wake must SURVIVE.
			const supersededRemaining = (await queuedWakePrompts(host, JOB_ID)).length
			const actionableRemaining = (await queuedWakePrompts(host, OTHER_JOB_ID)).length
			expect({ supersededRemaining, actionableRemaining }).toMatchObject({
				supersededRemaining: 0,
				actionableRemaining: 1,
			})

			// Exactly one model invocation — the surviving actionable fact.
			gate.busy = false
			await triggerDrain(host)
			expect(runAgentSpy.mock.calls.length).toBe(1)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// ATWR-01E — CONTAINMENT FAIL-CLOSED CONSERVATION (AC08).
	//
	// A containment failure is the explicit "no wake" terminal class. The
	// repair touches ONLY the supersession acknowledgement for an
	// already-queued wake; it must not create, suppress or downgrade the
	// containment verdict itself.
	// -----------------------------------------------------------------
	it("ATWR-01E-CONTAINMENT: a containment-failed terminal outcome keeps its fail-closed no-wake authority", async () => {
		const gate: AgentGate = { busy: false }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			coordinator.registerMarker({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			const decision = await coordinator.consumeTerminal({
				jobId: JOB_ID,
				terminalState: "containment_failed",
				exitCode: undefined,
				reason: "postcondition_alive",
				isContainmentFailed: true,
				outputTail: undefined,
			})
			await flush()

			// The incumbent containment verdict is unchanged by the repair.
			expect(decision.kind).toBe("containment_no_wake")
			// No wake was manufactured for a containment failure...
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)
			// ...and therefore no inference opportunity was created.
			expect(runAgentSpy.mock.calls.length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// ATWR-01F — OPERATOR STEERING INDEPENDENCE (AC11).
	//
	// Explicit operator input must remain independent of background
	// notification reconciliation: superseding a queued wake must never
	// suppress admission of genuine foreground/user input.
	// -----------------------------------------------------------------
	it("ATWR-01F-OPERATOR-STEERING: superseding a wake does not suppress explicit operator input admission", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(1)

			// Supersede the queued background wake.
			const settle = coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()
			// The decision kind is reported CONSERVATIVELY while the host's
			// acknowledgement is asynchronous: the marker was already consumed
			// by Path A, so this call did not itself drain a marker. The
			// production-observable outcome is asserted below (the wake is
			// gone), which is the authority that matters.
			expect(["resolved", "no_marker"]).toContain(settle.kind)
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)

			// The session becomes runnable and the operator submits explicit
			// input. Operator steering is a DIFFERENT authority from the
			// background-notification deduplication, so it must be admitted.
			gate.busy = false
			await host.runTurn({ sessionId: SESSION_ID, prompt: "operator steering input" })
			await flush()

			// Exactly one model invocation — the operator's, not the
			// superseded wake's.
			expect(runAgentSpy.mock.calls.length).toBe(1)
			// And no background wake was resurrected.
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC03 — explicit status observation BEFORE a delayed notification.
	// -----------------------------------------------------------------
	it("AC03: explicit status observation before a delayed notification does not create a wake", async () => {
		const gate: AgentGate = { busy: false }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			coordinator.registerMarker({ jobId: JOB_ID, sessionId: SESSION_ID, taskId: TASK_ID })
			const settled = coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			expect(settled.kind).toBe("resolved")

			const decision = await coordinator.consumeTerminal({
				jobId: JOB_ID,
				terminalState,
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: OUTPUT_TAIL,
			})
			await flush()

			expect(decision.kind).toBe("no_marker")
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)
			await triggerDrain(host)
			expect(runAgentSpy.mock.calls.length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC04 — duplicate terminal event: no duplicate semantic wake.
	// -----------------------------------------------------------------
	it("AC04: a duplicate terminal event establishes no second wake and only one model invocation", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			const second = await coordinator.consumeTerminal({
				jobId: JOB_ID,
				terminalState,
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: OUTPUT_TAIL,
			})
			await flush()

			expect(second.kind).toBe("no_marker")
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(1)

			gate.busy = false
			await triggerDrain(host)
			expect(runAgentSpy.mock.calls.length).toBe(1)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC05 — multiple DISTINCT actionable commands: no lost continuation.
	// -----------------------------------------------------------------
	it("AC05: two distinct actionable commands both continue (no lost required continuation)", async () => {
		const gate: AgentGate = { busy: true }
		const { host, modelInvocations } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			await enqueueQueuedWake(host, coordinator, OTHER_JOB_ID)
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(1)
			expect((await queuedWakePrompts(host, OTHER_JOB_ID)).length).toBe(1)

			gate.busy = false
			await triggerDrain(host)
			// Each drained turn re-schedules the drain on completion, so the
			// second distinct entry is admitted one turn later. A bounded
			// deterministic window observes both admissions.
			await flush(40)

			const facts = {
				invocations: modelInvocations(),
				queueAfterJ: (await queuedWakePrompts(host, JOB_ID)).length,
				queueAfterOther: (await queuedWakePrompts(host, OTHER_JOB_ID)).length,
			}
			expect(facts, JSON.stringify(facts)).toMatchObject({
				invocations: 2,
				queueAfterJ: 0,
				queueAfterOther: 0,
			})
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC09 — completion hold over an UNCHANGED obsolete notification.
	// -----------------------------------------------------------------
	it("AC09: a completion hold released over an unchanged obsolete notification yields no inference", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()

			gate.busy = false
			await triggerDrain(host)
			expect(runAgentSpy.mock.calls.length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC10 — completion hold over GENUINELY CHANGED actionable state.
	// -----------------------------------------------------------------
	it("AC10: a completion hold released over genuinely new actionable state recovers legitimately", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			await enqueueQueuedWake(host, coordinator, OTHER_JOB_ID)
			coordinator.resolveObligation({
				jobId: OTHER_JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()

			gate.busy = false
			await triggerDrain(host)
			await flush()

			expect(runAgentSpy.mock.calls.length).toBe(1)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC13 — completion/notification interleaving: no lost actionable event.
	// -----------------------------------------------------------------
	it("AC13: a new actionable fact arriving after a supersession is admitted (no lost event)", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()

			await enqueueQueuedWake(host, coordinator, OTHER_JOB_ID)

			gate.busy = false
			await triggerDrain(host)
			await flush()

			expect(runAgentSpy.mock.calls.length).toBe(1)
			expect((await queuedWakePrompts(host, OTHER_JOB_ID)).length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC14 — duplicate processing is idempotent.
	// -----------------------------------------------------------------
	it("AC14: repeated settlement of the same observation is idempotent", async () => {
		const gate: AgentGate = { busy: true }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			await enqueueQueuedWake(host, coordinator, JOB_ID)
			const first = coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()
			const second = coordinator.resolveObligation({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				resolution: "canonical_status_observed",
			})
			await flush()

			expect(["resolved", "no_marker"]).toContain(first.kind)
			expect(second.kind).toBe("no_marker")
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)

			gate.busy = false
			await triggerDrain(host)
			expect(runAgentSpy.mock.calls.length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)

	// -----------------------------------------------------------------
	// AC12 — stale/foreign task identity: no unauthorized wake.
	// -----------------------------------------------------------------
	it("AC12: a marker owned by a foreign task identity establishes no wake", async () => {
		const gate: AgentGate = { busy: false }
		const { host, runAgentSpy } = await makeHost(gate)
		const coordinator = makeCoordinator(host)
		try {
			coordinator.registerMarker({
				jobId: JOB_ID,
				sessionId: SESSION_ID,
				taskId: "task-atwr01-foreign",
			})
			const decision = await coordinator.consumeTerminal({
				jobId: JOB_ID,
				terminalState,
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
				outputTail: OUTPUT_TAIL,
			})
			await flush()

			expect(decision.kind).toBe("owner_mismatch")
			expect((await queuedWakePrompts(host, JOB_ID)).length).toBe(0)
			await triggerDrain(host)
			expect(runAgentSpy.mock.calls.length).toBe(0)
		} finally {
			await host.dispose()
		}
	}, 30_000)
})
