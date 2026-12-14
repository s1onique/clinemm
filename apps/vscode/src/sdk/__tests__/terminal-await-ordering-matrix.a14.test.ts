/**
 * TANC-01-C1 / AMENDMENT A1 (A1.4) — COMPACT ORDERING MATRIX.
 *
 * Seven deterministic orderings of the SAME two events (the committed
 * canonical observation and the terminal-notification wake), each asserting the
 * normative outcome from the amendment. No arm sleeps to decide ordering:
 * sequencing is explicit, and the in-flight arm uses a released gate.
 *
 * REAL: `BackgroundNotifyCoordinator` with the production SdkController
 * enqueue/discard adapters, the real owner-checked observation
 * (`resolveObligation`), the real wake-creation authority (`consumeTerminal`)
 * and the real deferred-settlement commit. The pending-prompt transport is the
 * only declared double (host contract only).
 */
import { describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, MAX_DEFERRED_CANONICAL_INVOCATIONS } from "../background-notify-coordinator"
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

const OWNER = { sessionId: "sess-a14", taskId: "task-a14" }
const FOREIGN = { sessionId: "sess-a14-foreign", taskId: "task-a14-foreign" }
const logger = { warn: () => {} }

interface Entry {
	id: string
	prompt: string
	delivery: "queue" | "steer"
	attachmentCount: number
	jobId?: string
}

/** Session-host pending-prompt transport double (host contract only). */
class Transport {
	readonly entries: Entry[] = []
	readonly sends: { jobId?: string; prompt: string }[] = []
	/** When set, `send` queues its entry only after this gate resolves. */
	gate: Promise<void> | null = null
	private nextId = 1

	async send(input: { prompt: string; delivery?: "queue" | "steer"; jobId?: string }): Promise<void> {
		this.sends.push({ jobId: input.jobId, prompt: input.prompt })
		const entry: Entry = {
			id: `p-${this.nextId++}`,
			prompt: input.prompt,
			delivery: input.delivery ?? "queue",
			attachmentCount: 0,
			...(input.jobId !== undefined ? { jobId: input.jobId } : {}),
		}
		if (this.gate) {
			await this.gate
		}
		this.entries.push(entry)
	}

	pendingPrompts(action: "list" | "delete", input: { promptId?: string }): unknown {
		const snapshot = () => this.entries.map((entry) => ({ ...entry }) as unknown)
		if (action === "list") return Promise.resolve(snapshot())
		const index = this.entries.findIndex((entry) => entry.id === (input.promptId ?? ""))
		if (index < 0) return Promise.resolve({ prompts: snapshot(), removed: false })
		const [removed] = this.entries.splice(index, 1)
		return Promise.resolve({
			prompts: snapshot(),
			...(removed ? { prompt: { ...removed } } : {}),
			removed: true,
		})
	}
}

interface Harness {
	readonly transport: Transport
	readonly coordinator: BackgroundNotifyCoordinator
	readonly decisions: string[]
}

function harness(): Harness {
	const transport = new Transport()
	const decisions: string[] = []
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: buildSdkControllerEnqueueTerminalWake({
			getActiveSession: () => ({ sessionId: OWNER.sessionId, sdkHost: transport }) as never,
			logger,
		}),
		discardQueuedWake: ({ sessionId, jobId }) =>
			discardQueuedWakeForJobIdOnHost(transport, sessionId, jobId, logger) as never,
		recordNotifyDecision: (record: { decision: string }) => {
			decisions.push(record.decision)
		},
	})
	return { transport, coordinator, decisions }
}

const TERMINAL = {
	terminalState: "exited" as const,
	exitCode: 0,
	reason: undefined,
	isContainmentFailed: false,
}

async function flush(): Promise<void> {
	for (let i = 0; i < 12; i += 1) await Promise.resolve()
	await new Promise((resolve) => setTimeout(resolve, 20))
}

function register(h: Harness, jobId: string): void {
	h.coordinator.registerMarker({ jobId, sessionId: OWNER.sessionId, taskId: OWNER.taskId })
}

/**
 * W1 (TANC-01-C1-A2): the EXACT committed tool-result handoff the runtime
 * reports — the declared tool name, the runtime's error classification and
 * the committed output. A settlement requires this, not merely an id.
 */
function exactHandoff(toolCallId: string, output: unknown) {
	return { toolCallId, toolName: "command_status", isError: false, output }
}

/** Record a deferred observation and settle it through the committed handoff. */
function commitObservation(h: Harness, jobId: string, toolCallId: string): number {
	h.coordinator.recordDeferredCanonicalObservation(toolCallId, {
		jobId,
		sessionId: OWNER.sessionId,
		taskId: OWNER.taskId,
		resolution: "canonical_status_observed",
		toolName: "command_status",
		committedJobState: TERMINAL.terminalState,
		resolveNotifyObligation: true,
		drainNonNotifyObservation: false,
	})
	return h.coordinator.commitDeferredCanonicalObservations(
		exactHandoff(toolCallId, [{ ok: true, jobId, state: TERMINAL.terminalState }]),
	)
}

describe("TANC-01-C1/A1.4 — ordering matrix", () => {
	it("CASE 1 — committed delivery BEFORE wake creation: no redundant wake is authorized", async () => {
		const h = harness()
		const jobId = "J1"
		register(h, jobId)
		// Delivery first.
		expect(commitObservation(h, jobId, "call-1")).toBe(1)
		expect(h.coordinator.diagnosticMarkerCount()).toBe(0)
		// Wake creation afterwards finds nothing to deliver.
		const decision = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		await flush()
		expect(decision.kind).toBe("no_marker")
		expect(h.transport.sends.length).toBe(0)
		expect(h.transport.entries.length).toBe(0)
		h.coordinator.dispose()
	})

	it("CASE 2 (MANDATORY) — wake ALREADY QUEUED before committed delivery: the exact equivalent wake is removed", async () => {
		const h = harness()
		const jobId = "J2"
		register(h, jobId)
		// The live-incident ordering: Path A publishes and the wake is queued.
		const drained = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		await flush()
		expect(drained.kind).toBe("drained")
		expect(h.transport.entries.length).toBe(1)
		// The owner then commits its canonical observation.
		h.coordinator.resolveObligation({
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		await flush()
		// The equivalent queued wake is superseded — not left to fire a second turn.
		expect(h.transport.entries.length).toBe(0)
		expect(h.transport.sends.length).toBe(1)
		expect(h.coordinator.isWakeAuthoritySettled(jobId)).toBe(true)
		h.coordinator.dispose()
	})

	it("CASE 3 — enqueue IN FLIGHT during committed delivery: reconciled by the incumbent authority, never assumed settled", async () => {
		const h = harness()
		const jobId = "J3"
		register(h, jobId)
		// Hold the transport so the wake is dispatched but NOT yet queueable.
		let release!: () => void
		h.transport.gate = new Promise<void>((resolve) => {
			release = resolve
		})
		const drained = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		expect(drained.kind).toBe("drained")
		expect(h.transport.entries.length).toBe(0)
		// The committed observation cannot confirm a discard it cannot see.
		h.coordinator.resolveObligation({
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		await flush()
		// The incumbent reconciliation runs at the DELIVERY boundary: because the
		// canonical observation superseded this in-flight publication, the wake
		// authority settles by DISCARD and no delivered claim is made. That is a
		// redundant wake refused, not a wake assumed delivered.
		expect(h.coordinator.isWakeAuthoritySettled(jobId)).toBe(true)
		expect(h.coordinator.wasWakeDelivered(jobId)).toBe(false)
		release()
		await flush()
		// Whatever the host did with the late enqueue, no wake-driven turn may be
		// authorized for an event the conversation already carries.
		expect(h.coordinator.wasWakeDelivered(jobId)).toBe(false)
		// F05: the TRACKER is not the queue. The ACTUAL pending-prompt queue must
		// be EMPTY — `COORDINATOR_TRACKERS_CLEAN != HOST_PENDING_QUEUE_EMPTY` was
		// the original TANC-01 defect, so the queue itself is asserted here.
		expect(h.transport.entries.length).toBe(0)
		h.coordinator.dispose()
	})

	it("CASE 4 — alternate delivery FAILS before commit: the genuine wake is preserved", async () => {
		const h = harness()
		const jobId = "J4"
		register(h, jobId)
		// The observation is recorded but its delivery never commits.
		h.coordinator.recordDeferredCanonicalObservation("call-4", {
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
			toolName: "command_status",
			committedJobState: TERMINAL.terminalState,
			resolveNotifyObligation: true,
			drainNonNotifyObservation: false,
		})
		expect(h.coordinator.discardDeferredCanonicalObservations("call-4")).toBe(1)
		const decision = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		await flush()
		expect(decision.kind).toBe("drained")
		expect(h.transport.entries.length).toBe(1)
		expect(h.transport.entries[0]?.jobId).toBe(jobId)
		h.coordinator.dispose()
	})

	it("CASE 5 — independent prompt and a second job present: both are preserved", async () => {
		const h = harness()
		const jobA = "J5A"
		const jobB = "J5B"
		// An INDEPENDENT user prompt, unrelated to any wake.
		await h.transport.send({ prompt: "independent instruction" })
		register(h, jobB)
		const drainedB = await h.coordinator.consumeTerminal({ jobId: jobB, ...TERMINAL })
		await flush()
		expect(drainedB.kind).toBe("drained")
		register(h, jobA)
		const drainedA = await h.coordinator.consumeTerminal({ jobId: jobA, ...TERMINAL })
		await flush()
		expect(drainedA.kind).toBe("drained")
		expect(h.transport.entries.length).toBe(3)

		// The owner commits A's observation: ONLY A's exact equivalent wake goes.
		h.coordinator.resolveObligation({
			jobId: jobA,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		await flush()
		const jobIds = h.transport.entries.map((entry) => entry.jobId)
		expect(jobIds).not.toContain(jobA)
		expect(jobIds).toContain(jobB)
		expect(h.transport.entries.some((entry) => entry.jobId === undefined)).toBe(true)
		h.coordinator.dispose()
	})

	it("CASE 6 — wake ALREADY DISPATCHED: no retrospective alteration of the accounting", async () => {
		const h = harness()
		const jobId = "J6"
		register(h, jobId)
		const drained = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		expect(drained.kind).toBe("drained")
		await flush()
		// The host drains the queued wake into a running turn and its transport
		// acknowledgement resolves (marking the wake DELIVERED).
		h.transport.entries.length = 0
		await flush()
		expect(h.coordinator.wasWakeDelivered(jobId)).toBe(true)

		// A committed observation arrives afterwards. The discard finds nothing
		// to remove, so the DELIVERED claim must survive untouched.
		h.coordinator.resolveObligation({
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		await flush()
		expect(h.coordinator.wasWakeDelivered(jobId)).toBe(true)
		h.coordinator.dispose()
	})

	it("CASE 7 — ownership changes before commit: no unauthorized settlement", async () => {
		const h = harness()
		const jobId = "J7"
		register(h, jobId)
		h.coordinator.recordDeferredCanonicalObservation("call-7", {
			jobId,
			sessionId: FOREIGN.sessionId,
			taskId: FOREIGN.taskId,
			resolution: "canonical_status_observed",
			toolName: "command_status",
			committedJobState: TERMINAL.terminalState,
			resolveNotifyObligation: true,
			drainNonNotifyObservation: false,
		})
		// A handoff for the foreign observation settles NOTHING.
		expect(
			h.coordinator.commitDeferredCanonicalObservations(
				exactHandoff("call-7", [{ ok: true, jobId, state: TERMINAL.terminalState }]),
			),
		).toBe(1)
		expect(h.coordinator.diagnosticMarkerCount()).toBe(1)
		expect(h.coordinator.diagnosticCanonicalObservationDeliveryCount()).toBe(0)

		// The true owner still receives its notification.
		const decision = await h.coordinator.consumeTerminal({ jobId, ...TERMINAL })
		await flush()
		expect(decision.kind).toBe("drained")
		expect(h.transport.entries.length).toBe(1)
		h.coordinator.dispose()
	})

	// W1(b) / F03 — the deferred record's LIFECYCLE. An invocation whose turn is
	// abandoned never commits a handoff, so its record must be released by an
	// incumbent lifecycle event, and retention must be BOUNDED per owner.
	it("CASE 8 — an ABANDONED invocation releases its deferred records and retention is bounded", () => {
		const h = harness()
		const jobId = "J8"
		register(h, jobId)
		const observation = {
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed" as const,
			toolName: "command_status",
			committedJobState: TERMINAL.terminalState,
			resolveNotifyObligation: true,
			drainNonNotifyObservation: false,
		}

		// The invocation observed a terminal snapshot; its turn is abandoned.
		h.coordinator.recordDeferredCanonicalObservation("call-8", observation)
		expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// The INCUMBENT ABORT lifecycle releases it, and settles NOTHING.
		expect(h.coordinator.discardDeferredCanonicalObservationsForOwner({ sessionId: OWNER.sessionId })).toBe(1)
		expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)
		expect(h.coordinator.diagnosticMarkerCount()).toBe(1)

		// Retention is BOUNDED per owner: abandoned invocations cannot grow
		// without limit, and the released ones were never settled.
		for (let i = 0; i < MAX_DEFERRED_CANONICAL_INVOCATIONS + 3; i += 1) {
			h.coordinator.recordDeferredCanonicalObservation(`call-8-${i}`, observation)
		}
		expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(MAX_DEFERRED_CANONICAL_INVOCATIONS)
		expect(h.coordinator.diagnosticMarkerCount()).toBe(1)

		// An OWNER CHANGE is the incumbent supersession event: the previous
		// owner's abandoned records are released, never settled.
		h.coordinator.recordDeferredCanonicalObservation("call-8-foreign", {
			...observation,
			sessionId: FOREIGN.sessionId,
			taskId: FOREIGN.taskId,
		})
		expect(h.coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		expect(h.coordinator.diagnosticMarkerCount()).toBe(1)
		h.coordinator.dispose()
	})

	// F04 — the PATH C GATE ORDER. The incumbent code evaluated
	// `!hasActiveNotify(jobId)` AFTER Path B settlement; recording the value at
	// observation time would not be equivalent, because Path B itself consumes
	// the marker. The deferred commit must evaluate the GATE at the incumbent
	// position.
	it("CASE 9 (F04) — the Path C gate is evaluated AFTER Path B, exactly as the incumbent order", () => {
		const h = harness()
		const jobId = "J9"
		register(h, jobId)
		h.coordinator.recordNonNotifyTerminalObservation({
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(1)

		// The observation records the GATE, not its observation-time value.
		h.coordinator.recordDeferredCanonicalObservation("call-9", {
			jobId,
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
			toolName: "command_status",
			committedJobState: TERMINAL.terminalState,
			resolveNotifyObligation: true,
			drainNonNotifyObservation: false,
			drainNonNotifyObservationGate: true,
		})

		// At commit: Path B drains the marker, and the gate is evaluated AFTER it
		// — so Path C drains the non-notify observation too. Capturing the value
		// before Path B (marker still live) would have skipped Path C.
		expect(
			h.coordinator.commitDeferredCanonicalObservations(
				exactHandoff("call-9", [{ ok: true, jobId, state: TERMINAL.terminalState }]),
			),
		).toBe(1)
		expect(h.coordinator.diagnosticMarkerCount()).toBe(0)
		expect(h.coordinator.diagnosticNonNotifyTerminalObservationCount()).toBe(0)
		h.coordinator.dispose()
	})
})
