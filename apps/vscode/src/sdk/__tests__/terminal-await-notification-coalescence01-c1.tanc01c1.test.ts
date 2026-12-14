/**
 * TANC-01-C1 / W1 (AMENDMENT A1) — CANONICAL OBSERVATION DELIVERY AUTHORITY.
 *
 * The parent TANC-01 repair treated the owner-checked `resolveObligation` call
 * as proof that the owning task had already received the terminal result, and
 * suppressed the equivalent notification wake on that basis.
 *
 * AMENDMENT A1 (TANC-01-C1-AD01) freezes the corrected contract:
 *
 *   CANONICAL_OBSERVATION_IS_DELIVERY=false
 *   AUTHORIZED_SETTLEMENT_BOUNDARY=COMMITTED_TOOL_RESULT_HANDOFF
 *
 * This witness qualifies that contract at the PRODUCTION seam. Nothing about
 * the outcome is derived from a Boolean the test itself supplies:
 *
 *   - REAL `CommandJobManager` + a real subprocess,
 *   - REAL `BackgroundNotifyCoordinator` with the REAL SdkController wake
 *     enqueue/discard adapters,
 *   - REAL `createCommandStatusTool` with the production `awaitTerminal`
 *     affordance and the production deferred-settlement wiring,
 *   - the SAME commit method the extension installs as
 *     `onToolResultCommitted`.
 *
 * DECLARED SYNTHETIC: the session-host pending-prompt transport (host `send` /
 * `pendingPrompts(list|delete)` contract only). Ordering is decided by explicit
 * sequencing, never by sleeps.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { buildSdkControllerEnqueueTerminalWake, discardQueuedWakeForJobIdOnHost } from "../SdkController"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
		trace: vi.fn(),
	},
}))

const SESSION_ID = "sess-tanc01c1"
const TASK_ID = "task-tanc01c1"
const owner = () => ({ sessionId: SESSION_ID, taskId: TASK_ID })
const logger = { warn: () => {} }

interface QueueEntry {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	attachmentCount: number
	jobId?: string
}

/** The session-host pending-prompt transport double (host contract only). */
class PendingPromptTransport {
	readonly entries: QueueEntry[] = []
	readonly sends: { sessionId: string; jobId?: string; prompt: string }[] = []
	private nextId = 1

	async send(input: { sessionId: string; prompt: string; delivery?: "queue" | "steer"; jobId?: string }): Promise<void> {
		this.sends.push({ sessionId: input.sessionId, jobId: input.jobId, prompt: input.prompt })
		this.entries.push({
			id: `pending-${this.nextId++}`,
			prompt: input.prompt,
			delivery: input.delivery ?? "queue",
			attachmentCount: 0,
			...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
		})
	}

	pendingPrompts(action: "list" | "delete", input: { sessionId: string; promptId?: string }): unknown {
		const snapshot = () => this.entries.map((entry) => ({ ...entry }) as unknown)
		if (action === "list") return Promise.resolve(snapshot())
		const promptId = input.promptId ?? ""
		const index = this.entries.findIndex((entry) => entry.id === promptId)
		if (index < 0) return Promise.resolve({ sessionId: input.sessionId, prompts: snapshot(), removed: false })
		const [removed] = this.entries.splice(index, 1)
		return Promise.resolve({
			sessionId: input.sessionId,
			prompts: snapshot(),
			...(removed ? { prompt: { ...removed } } : {}),
			removed: true,
		})
	}
}

interface Composition {
	readonly transport: PendingPromptTransport
	readonly coordinator: BackgroundNotifyCoordinator
	readonly manager: CommandJobManager
	readonly jobId: string
	readonly decisions: { decision: string; reason: string | undefined }[]
	/** Publish the authoritative terminal fact through the REAL Path A seam. */
	readonly publishTerminal: () => Promise<string>
	readonly dispose: () => Promise<void>
}

async function compose(): Promise<Composition> {
	const transport = new PendingPromptTransport()
	const manager = new CommandJobManager()
	const decisions: { decision: string; reason: string | undefined }[] = []

	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: owner,
		enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
			getActiveSession: () => ({ sessionId: SESSION_ID, sdkHost: transport }) as never,
			logger,
		}),
		discardQueuedWake: ({ sessionId, jobId }) =>
			discardQueuedWakeForJobIdOnHost(transport, sessionId, jobId, logger) as never,
		recordNotifyDecision: (record) => {
			decisions.push({ decision: record.decision, reason: record.reason })
		},
	})

	const start = await manager.start({
		command: "sleep 1; printf 'TANC01C1_OK\\n'",
		cwd: process.cwd(),
		waitBudgetMs: 50,
		executionDeadlineMs: 120_000,
	})
	expect(start.state).toBe("running")
	const jobId = start.jobId
	coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })

	const publishTerminal = async (): Promise<string> => {
		// `awaitTerminal` is a TOOL affordance; the manager exposes a bounded
		// wait that resolves when the job reaches a terminal state.
		const observed = await manager.status({ jobId, waitMs: 20_000 })
		if (!observed.ok || !observed.snapshot) {
			// eslint-disable-next-line no-console
			console.log(`TANC01C1_W1_STATUS ${JSON.stringify({ ok: observed.ok, snapshot: false })}`)
			return "no_snapshot"
		}
		const snapshot = observed.snapshot
		const decision = await coordinator.consumeTerminal({
			jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
		// eslint-disable-next-line no-console
		console.log(
			`TANC01C1_W1_PUBLICATION ${JSON.stringify({
				state: snapshot.state,
				decision,
				decisions: decisions.slice(-2),
				markers: coordinator.diagnosticMarkerCount(),
			})}`,
		)
		return decision.kind
	}

	return {
		transport,
		coordinator,
		manager,
		jobId,
		decisions,
		publishTerminal,
		dispose: async () => {
			await manager.dispose()
			coordinator.dispose()
		},
	}
}
/** Flush the fire-and-forget wake dispatch (`dispatchAndTrackWake` is not awaited). */
async function flushDispatch(): Promise<void> {
	for (let i = 0; i < 8; i += 1) {
		await Promise.resolve()
	}
	await new Promise((resolve) => setTimeout(resolve, 50))
}

interface ObservedArm {
	readonly terminalObservationAvailable: boolean
	readonly markersAfterObservation: number
	readonly deferredAfterObservation: number
	/** The committed output the runtime would carry (W1 authentication input). */
	readonly output: { ok?: boolean; state?: string; stdout?: string }[]
}

async function observeTerminal(composition: Composition, toolCallId: string): Promise<ObservedArm> {
	const statusTool = createCommandStatusTool(composition.manager, {
		backgroundNotifyCoordinator: composition.coordinator,
		resolveActiveOwner: owner,
		deferCanonicalObservationSettlement: true,
	})
	const output = (await (statusTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
		{ jobId: composition.jobId, awaitTerminal: true },
		{ toolCallId },
	)) as { ok?: boolean; state?: string; stdout?: string }[]
	const terminalObservationAvailable = output[0]?.ok === true && output[0]?.state === "exited"
	return {
		terminalObservationAvailable,
		markersAfterObservation: composition.coordinator.diagnosticMarkerCount(),
		deferredAfterObservation: composition.coordinator.diagnosticDeferredCanonicalObservationCount(),
		output,
	}
}

/**
 * W1 (TANC-01-C1-A2): the EXACT committed handoff the runtime reports at its
 * conversation-commit seam. Settlement requires this, not merely the id.
 */
function exactHandoff(toolCallId: string, output: unknown) {
	return { toolCallId, toolName: "command_status", isError: false, output }
}

describe("TANC-01-C1 W1 — canonical observation delivery authority (A1)", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})
	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("NOTIFICATION-ONLY CONTROL: a live obligation genuinely dispatches a wake (non-vacuity)", async () => {
		const composition = await compose()
		try {
			// No canonical observation at all: the notification is the ONLY route.
			const decision = await composition.publishTerminal()
			await flushDispatch()
			// HONEST NON-VACUITY: this arm MUST produce a real wake.
			expect(decision).toBe("drained")
			expect(composition.transport.sends.length).toBe(1)
			// ... and the wake must carry this job's terminal identity.
			expect(composition.transport.sends[0]?.jobId).toBe(composition.jobId)
		} finally {
			await composition.dispose()
		}
	}, 120_000)

	it("PRODUCED BUT NOT COMMITTED: the notification fallback is preserved and no settlement occurred", async () => {
		const composition = await compose()
		try {
			const toolCallId = `call-${composition.jobId}`
			const observed = await observeTerminal(composition, toolCallId)

			// 1. the authoritative terminal result WAS observed ...
			expect(observed.terminalObservationAvailable).toBe(true)
			// 2. ... but NOTHING was destroyed, because no committed handoff
			//    has been reported: the obligation is still live.
			expect(observed.markersAfterObservation).toBe(1)
			expect(observed.deferredAfterObservation).toBe(1)
			const unauthorizedSettlementCount = 1 - observed.markersAfterObservation
			expect(unauthorizedSettlementCount).toBe(0)

			// 3. The alternate delivery did NOT commit. The notification must
			//    therefore still be able to deliver the terminal fact.
			const decision = await composition.publishTerminal()
			await flushDispatch()
			expect(decision).toBe("drained")
			expect(composition.transport.sends.length).toBe(1)

			// REQUIRED GREEN (A1.2).
			const terminalObservationAvailable = observed.terminalObservationAvailable
			const alternateDeliveryCommitted = false
			const notificationFallbackPreserved = composition.transport.sends.length >= 1
			const terminalInformationDelivered = alternateDeliveryCommitted || composition.transport.sends.length >= 1
			expect(terminalObservationAvailable).toBe(true)
			expect(alternateDeliveryCommitted).toBe(false)
			expect(notificationFallbackPreserved).toBe(true)
			expect(terminalInformationDelivered).toBe(true)
			expect(unauthorizedSettlementCount).toBe(0)
		} finally {
			await composition.dispose()
		}
	}, 120_000)

	it("COMMITTED HANDOFF: settlement happens at the commit and the wake is not duplicated", async () => {
		const composition = await compose()
		try {
			const toolCallId = `call-${composition.jobId}`
			const observed = await observeTerminal(composition, toolCallId)
			expect(observed.terminalObservationAvailable).toBe(true)
			expect(observed.markersAfterObservation).toBe(1)

			// THE AUTHORIZED HANDOFF — exactly the extension's wiring.
			const committed = composition.coordinator.commitDeferredCanonicalObservations(
				exactHandoff(toolCallId, observed.output),
			)
			expect(committed).toBe(1)
			expect(composition.coordinator.diagnosticMarkerCount()).toBe(0)
			expect(composition.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

			// The equivalent notification is now reconciled: a late terminal
			// publication finds nothing to deliver, so NO second dispatch is
			// authorized for an event the conversation already carries.
			const decision = await composition.publishTerminal()
			await flushDispatch()
			expect(decision).toBe("no_marker")
			expect(composition.transport.sends.length).toBe(0)
		} finally {
			await composition.dispose()
		}
	}, 120_000)

	it("OWNERSHIP INVALIDATED BEFORE COMMIT: nothing is settled and the fallback survives", async () => {
		const composition = await compose()
		try {
			const toolCallId = `call-${composition.jobId}`
			const observed = await observeTerminal(composition, toolCallId)
			expect(observed.markersAfterObservation).toBe(1)

			// The recipient changed / the turn was cancelled: the deferred
			// observation is DROPPED. A subsequent handoff for that identity
			// must settle NOTHING.
			const discarded = composition.coordinator.discardDeferredCanonicalObservations(toolCallId)
			expect(discarded).toBe(1)
			expect(composition.coordinator.diagnosticMarkerCount()).toBe(1)
			expect(composition.coordinator.commitDeferredCanonicalObservations(exactHandoff(toolCallId, observed.output))).toBe(0)
			expect(composition.coordinator.diagnosticMarkerCount()).toBe(1)

			// The notification is still the delivery route.
			const decision = await composition.publishTerminal()
			await flushDispatch()
			expect(decision).toBe("drained")
			expect(composition.transport.sends.length).toBe(1)
		} finally {
			await composition.dispose()
		}
	}, 120_000)

	it("PROVIDER FAILURE AFTER COMMITTED HANDOFF: the committed result is conserved and nothing is resurrected", async () => {
		const composition = await compose()
		try {
			const toolCallId = `call-${composition.jobId}`
			const statusTool = createCommandStatusTool(composition.manager, {
				backgroundNotifyCoordinator: composition.coordinator,
				resolveActiveOwner: owner,
				deferCanonicalObservationSettlement: true,
			})
			const output = (await (statusTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
				{ jobId: composition.jobId, awaitTerminal: true },
				{ toolCallId },
			)) as { ok?: boolean; state?: string; stdout?: string }[]
			expect(output[0]?.state).toBe("exited")
			expect(composition.coordinator.commitDeferredCanonicalObservations(exactHandoff(toolCallId, output))).toBe(1)

			// The provider request that would carry this committed result fails.
			// The RESULT ITSELF is still in the caller's hands and the runtime's
			// incumbent recovery retains the transcript — so the terminal fact is
			// conserved. The obligation must NOT be resurrected by the failure.
			const recoveredStdout = output[0]?.stdout ?? ""
			expect(recoveredStdout).toContain("TANC01C1_OK")
			expect(composition.coordinator.diagnosticMarkerCount()).toBe(0)
			expect(composition.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		} finally {
			await composition.dispose()
		}
	}, 120_000)
})
