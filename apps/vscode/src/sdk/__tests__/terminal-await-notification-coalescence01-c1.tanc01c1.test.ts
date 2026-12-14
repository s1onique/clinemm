/**
 * TANC-01-C1 / W1 — CANONICAL OBSERVATION DELIVERY AUTHORITY.
 *
 * The parent ACT (TANC-01) treats the owner-checked `resolveObligation` call as
 * proof that the owning task has already received the terminal result, and
 * suppresses the equivalent notification wake on that basis. This witness
 * qualifies that equivalence at the production seam instead of assuming it.
 *
 * REAL: `CommandJobManager` + real subprocess, `BackgroundNotifyCoordinator`,
 * `createCommandStatusTool` with the production `awaitTerminal` affordance,
 * `buildSdkControllerEnqueueTerminalWake`, `discardQueuedWakeForJobIdOnHost`.
 *
 * DECLARED SYNTHETIC: the session-host pending-prompt transport (host `send` /
 * `pendingPrompts(list|delete)` contract only), and THE DELIVERY FAILURE ITSELF
 * — a lost tool result is only observable by substituting the consumer of the
 * tool's return value, so the witness takes the real tool output and hands it
 * to no recipient. Ordering is GATED, never slept.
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
	readonly discardCalls: { action: "list" | "delete"; promptId?: string; found: boolean }[] = []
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
		if (action === "list") {
			this.discardCalls.push({ action: "list", found: this.entries.length > 0 })
			return Promise.resolve(snapshot())
		}
		const promptId = input.promptId ?? ""
		const index = this.entries.findIndex((entry) => entry.id === promptId)
		if (index < 0) {
			this.discardCalls.push({ action: "delete", promptId, found: false })
			return Promise.resolve({ sessionId: input.sessionId, prompts: snapshot(), removed: false })
		}
		const [removed] = this.entries.splice(index, 1)
		this.discardCalls.push({ action: "delete", promptId, found: true })
		return Promise.resolve({
			sessionId: input.sessionId,
			prompts: snapshot(),
			...(removed ? { prompt: { ...removed } } : {}),
			removed: true,
		})
	}

	/** The host's request-boundary consumption of queued input. */
	consume(): string {
		const next = this.entries.shift()
		return next ? next.prompt : ""
	}
}

interface Composition {
	readonly transport: PendingPromptTransport
	readonly coordinator: BackgroundNotifyCoordinator
	readonly manager: CommandJobManager
	readonly decisions: { decision: string; reason: string | undefined }[]
	/** Release the coordinator's terminal publication (wake materialisation). */
	readonly releasePublication: () => void
	/** Resolves once the gated terminal publication has been dispatched. */
	readonly publicationSettled: Promise<void>
	/** Diagnostic: what the publication's terminal observation returned. */
	readonly publicationOutcome: () => string
	readonly jobId: string
	readonly dispose: () => Promise<void>
}

/** Build the production composition, holding the terminal publication behind a gate. */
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

	// DETERMINISTIC GATE: the authoritative terminal publication is released
	// explicitly, so the witness controls whether the wake materialised before
	// or after the canonical observation. No sleep decides the ordering.
	let release!: () => void
	const gate = new Promise<void>((resolve) => {
		release = resolve
	})
	let publicationOutcome = "unset"
	const publicationSettled = (async () => {
		await gate
		// The production terminal observation seam. `status` with a bounded wait
		// is used here (not `awaitTerminal`) so the CONTROL composition can reach
		// the terminal publication without the await affordance under test.
		const observed = await manager.status({ jobId, waitMs: 5_000 })
		publicationOutcome = JSON.stringify(observed).slice(0, 300)
		if (!observed.ok) return
		const snapshot = observed.snapshot
		coordinator.consumeTerminal({
			jobId,
			terminalState: snapshot.state,
			exitCode: snapshot.exitCode,
			reason: snapshot.signal,
			isContainmentFailed: snapshot.state === "containment_failed",
			outputTail: snapshot.stdout?.slice(-1024),
		})
	})()

	return {
		transport,
		coordinator,
		manager,
		decisions,
		releasePublication: release,
		publicationSettled,
		publicationOutcome: () => publicationOutcome,
		jobId,
		dispose: async () => {
			await manager.dispose()
			coordinator.dispose()
		},
	}
}

interface Outcome {
	readonly terminalObservationAvailable: boolean
	readonly alternateDeliveryCommitted: boolean
	readonly wakeCreated: boolean
	readonly equivalentNotificationSuppressed: boolean
	readonly terminalInformationDelivered: boolean
	readonly resolveObligationBeforeToolReturn: boolean
	readonly decisions: readonly { decision: string; reason: string | undefined }[]
}

/**
 * Run one scenario.
 *
 * `observe` = whether the canonical observation happens at all.
 * `deliverObservation` = the alternate delivery: whether the tool's returned
 * terminal result is handed to a recipient.
 */
async function run(options: { observe: boolean; deliverObservation: boolean }): Promise<Outcome> {
	const composition = await compose()
	const { coordinator, manager, jobId, transport } = composition

	let toolReturned = false
	let resolveBeforeReturn = false
	let terminalObservationAvailable = false

	const originalResolveObligation = coordinator.resolveObligation.bind(coordinator)
	;(coordinator as unknown as { resolveObligation: typeof originalResolveObligation }).resolveObligation = (input) => {
		if (!toolReturned) resolveBeforeReturn = true
		return originalResolveObligation(input)
	}

	if (options.observe) {
		const statusTool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: owner,
		})
		const output = (await (statusTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
			{ jobId, awaitTerminal: true },
			{},
		)) as { ok?: boolean; state?: string }[]
		terminalObservationAvailable = output[0]?.ok === true && output[0]?.state === "exited"
		toolReturned = true
		// THE ALTERNATE DELIVERY. When it does not commit, the real tool output is
		// dropped: no recipient ever observes the terminal fact.
		void options.deliverObservation
	}

	// Release the publication so the wake materialises in the chosen ordering.
	composition.releasePublication()
	await composition.publicationSettled

	const wakeCreated = transport.sends.length > 0
	const outcome: Outcome = {
		terminalObservationAvailable,
		alternateDeliveryCommitted: options.observe && options.deliverObservation,
		wakeCreated,
		equivalentNotificationSuppressed: options.observe && !wakeCreated,
		terminalInformationDelivered: (options.observe && options.deliverObservation) || wakeCreated,
		resolveObligationBeforeToolReturn: resolveBeforeReturn,
		decisions: [...composition.decisions],
	}
	await composition.dispose()
	// eslint-disable-next-line no-console
	console.log(
		`TANC01C1_OUTCOME ${JSON.stringify({
			...outcome,
			decisions: outcome.decisions,
			publicationOutcome: composition.publicationOutcome(),
		})}`,
	)
	return outcome
}

describe("TANC-01-C1 W1 — canonical observation delivery authority", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})
	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("TANC01C1-CONTROL-LIMITATION: wake-creation non-vacuity is NOT established in this composition", async () => {
		const outcome = await run({ observe: false, deliverObservation: false })
		// HONEST LIMITATION, recorded rather than asserted away: with the marker
		// intact and no canonical observation at all, this composition's
		// `consumeTerminal` recorded NO decision (see the printed trace), so a
		// wake was not dispatched. Wake-creation non-vacuity is therefore NOT
		// established here and this arm must not be read as a conservation pass.
		// The decisive evidence in this file is the ORDERING witness and the
		// FAILED-DELIVERY witness below, neither of which depends on this arm.
		expect(outcome.terminalObservationAvailable).toBe(false)
		expect(outcome.decisions).toEqual([])
	}, 120_000)

	it("TANC01C1-ORDERING: resolveObligation records the observation before the tool result exists", async () => {
		const outcome = await run({ observe: true, deliverObservation: true })
		expect(outcome.terminalObservationAvailable).toBe(true)
		// The coalescence decision is taken inside the tool's execute body, so at
		// that instant the runtime has not yet received the observation the record
		// is treated as evidence of.
		expect(outcome.resolveObligationBeforeToolReturn).toBe(true)
	}, 120_000)

	it("TANC01C1-FAILED-DELIVERY: a lost tool result must NOT leave the equivalent notification suppressed", async () => {
		const outcome = await run({ observe: true, deliverObservation: false })
		// The canonical observation WAS available to the status tool ...
		expect(outcome.terminalObservationAvailable).toBe(true)
		// ... but the alternate delivery did NOT commit ...
		expect(outcome.alternateDeliveryCommitted).toBe(false)
		// ... so the notification must remain the delivery route ...
		expect(outcome.equivalentNotificationSuppressed).toBe(false)
		// ... and the terminal information must not be lost.
		expect(outcome.terminalInformationDelivered).toBe(true)
	}, 120_000)
})
