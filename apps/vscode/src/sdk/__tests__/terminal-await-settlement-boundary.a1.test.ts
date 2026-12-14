/**
 * TANC-01-C1 / AMENDMENT A1 (W1 boundary probe) — THE SETTLEMENT BOUNDARY.
 *
 * Architectural decision TANC-01-C1-AD01:
 *
 *   CANONICAL_OBSERVATION_IS_DELIVERY=false
 *   AUTHORIZED_SETTLEMENT_BOUNDARY=COMMITTED_TOOL_RESULT_HANDOFF
 *
 * This witness pins the boundary at the PRODUCTION seam:
 *
 *   - REAL `CommandJobManager` + a real subprocess,
 *   - REAL `BackgroundNotifyCoordinator`,
 *   - REAL `createCommandStatusTool` with the production `awaitTerminal`
 *     affordance,
 *   - the REAL deferred-settlement store and commit method the extension wires
 *     (`deferCanonicalObservationSettlement` + `commitDeferredCanonicalObservations`).
 *
 * The two arms differ in ONE condition only — whether the observation's
 * settlement is deferred to the committed handoff. Nothing else changes, so the
 * pair isolates the timing decision:
 *
 *   INCUMBENT (defer=false): the notify obligation is destroyed while the tool
 *     is still executing — before the result exists for any recipient.
 *   REPAIRED  (defer=true):  the obligation SURVIVES the observation and is
 *     settled only when the committed handoff names the invocation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator } from "../background-notify-coordinator"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"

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

const SESSION_ID = "sess-tanc01c1a1"
const TASK_ID = "task-tanc01c1a1"
const owner = () => ({ sessionId: SESSION_ID, taskId: TASK_ID })
const logger = { warn: () => {} }

interface Arm {
	readonly manager: CommandJobManager
	readonly coordinator: BackgroundNotifyCoordinator
	readonly jobId: string
	/** Marker count immediately after the tool returned. */
	readonly markersAfterObservation: number
	/** Pending (deferred) observation count immediately after the tool returned. */
	readonly deferredAfterObservation: number
	/** Marker count after the committed handoff was reported. */
	readonly markersAfterCommit: number
	readonly deferredAfterCommit: number
	readonly outputWasTerminal: boolean
	readonly committedByHandoff: number
	readonly dispose: () => Promise<void>
}

async function runArm(options: {
	defer: boolean
	/**
	 * W1 (TANC-01-C1-A2): the committed-handoff shape this arm delivers. The
	 * default is the exact successful result the tool actually returned; the
	 * authentication witnesses substitute an error / foreign-tool / different
	 * -state handoff and must settle NOTHING.
	 */
	handoff?: (base: { toolCallId: string; toolName: string; isError: boolean; output: unknown }) => {
		toolCallId: string
		toolName: string
		isError: boolean
		output: unknown
	}
}): Promise<Arm> {
	const manager = new CommandJobManager()
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: owner,
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: () => ({ kind: "not_found", jobId: "" }) as never,
		recordNotifyDecision: () => {},
	})

	const start = await manager.start({
		command: "sleep 1; printf 'TANC01C1A1_OK\\n'",
		cwd: process.cwd(),
		waitBudgetMs: 50,
		executionDeadlineMs: 120_000,
	})
	expect(start.state).toBe("running")
	const jobId = start.jobId
	coordinator.registerMarker({ jobId, sessionId: SESSION_ID, taskId: TASK_ID })
	expect(coordinator.diagnosticMarkerCount()).toBe(1)

	const toolCallId = `call-${jobId}`
	const statusTool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: owner,
		...(options.defer ? { deferCanonicalObservationSettlement: true } : {}),
	})

	const output = (await (statusTool.execute as never as (i: unknown, c: unknown) => Promise<unknown>)(
		{ jobId, awaitTerminal: true },
		{ toolCallId },
	)) as { ok?: boolean; state?: string }[]
	const outputWasTerminal = output[0]?.ok === true && output[0]?.state === "exited"

	// THE BOUNDARY: observed, but (in the repaired arm) NOT yet settled.
	const markersAfterObservation = coordinator.diagnosticMarkerCount()
	const deferredAfterObservation = coordinator.diagnosticDeferredCanonicalObservationCount()

	// The runtime's AUTHORIZED committed handoff — exactly the shape the
	// extension forwards from `onToolResultCommitted`. W1 (TANC-01-C1-A2): the
	// handoff carries what the runtime actually COMMITTED, and the coordinator
	// authenticates the exact observation against it.
	const committedByHandoff = coordinator.commitDeferredCanonicalObservations(
		options.handoff
			? options.handoff({ toolCallId, toolName: "command_status", isError: false, output })
			: { toolCallId, toolName: "command_status", isError: false, output },
	)

	const markersAfterCommit = coordinator.diagnosticMarkerCount()
	const deferredAfterCommit = coordinator.diagnosticDeferredCanonicalObservationCount()

	return {
		manager,
		coordinator,
		jobId,
		markersAfterObservation,
		deferredAfterObservation,
		markersAfterCommit,
		deferredAfterCommit,
		outputWasTerminal,
		committedByHandoff,
		dispose: async () => {
			await manager.dispose()
			coordinator.dispose()
		},
	}
}

describe("TANC-01-C1/A1 — canonical observation settlement boundary", () => {
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	})
	afterEach(() => {
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	it("INCUMBENT: the obligation is destroyed at OBSERVATION time (the ordering being repaired)", async () => {
		const arm = await runArm({ defer: false })
		try {
			expect(arm.outputWasTerminal).toBe(true)
			// Destroyed before any delivery commitment existed.
			expect(arm.markersAfterObservation).toBe(0)
			expect(arm.deferredAfterObservation).toBe(0)
			// Nothing was owed to the handoff, so it settles nothing.
			expect(arm.committedByHandoff).toBe(0)
		} finally {
			await arm.dispose()
		}
	}, 120_000)

	it("REPAIRED: the obligation SURVIVES observation and is settled only at the committed handoff", async () => {
		const arm = await runArm({ defer: true })
		try {
			expect(arm.outputWasTerminal).toBe(true)
			// ... and NOTHING was destroyed: the notification is still eligible.
			expect(arm.markersAfterObservation).toBe(1)
			expect(arm.deferredAfterObservation).toBe(1)
			// The authorized committed handoff settles it — the incumbent
			// authority, run at the moment its prerequisite became true.
			expect(arm.committedByHandoff).toBe(1)
			expect(arm.markersAfterCommit).toBe(0)
			expect(arm.deferredAfterCommit).toBe(0)
		} finally {
			await arm.dispose()
		}
	}, 120_000)

	// W1 / TANC-01-C1-A2 — the invocation identity is NOT the authorization.
	// Each witness delivers a COMMITTED handoff for the same invocation id that
	// is not the exact successful terminal observation. None may settle.
	it("W1: an ERROR-classified committed result settles NOTHING and preserves the notification", async () => {
		const arm = await runArm({
			defer: true,
			handoff: (base) => ({ ...base, isError: true }),
		})
		try {
			expect(arm.markersAfterObservation).toBe(1)
			expect(arm.deferredAfterObservation).toBe(1)
			expect(arm.committedByHandoff).toBe(0)
			// The notification is still eligible, and the record is released
			// (the invocation's committed result is its lifecycle event).
			expect(arm.markersAfterCommit).toBe(1)
			expect(arm.deferredAfterCommit).toBe(0)
		} finally {
			await arm.dispose()
		}
	}, 120_000)

	it("W1: a committed result from a DIFFERENT tool settles NOTHING", async () => {
		const arm = await runArm({
			defer: true,
			handoff: (base) => ({ ...base, toolName: "some_other_tool" }),
		})
		try {
			expect(arm.committedByHandoff).toBe(0)
			expect(arm.markersAfterCommit).toBe(1)
			expect(arm.deferredAfterCommit).toBe(0)
		} finally {
			await arm.dispose()
		}
	}, 120_000)

	it("W1: a committed result for a DIFFERENT job state settles NOTHING", async () => {
		const arm = await runArm({
			defer: true,
			handoff: (base) => ({
				...base,
				// The committed output reports a DIFFERENT terminal state for the
				// same job — it did not deliver the observation this record waits
				// for.
				output: Array.isArray(base.output)
					? base.output.map((entry) =>
							entry && typeof entry === "object"
								? { ...(entry as Record<string, unknown>), state: "cancelled" }
								: entry,
						)
					: base.output,
			}),
		})
		try {
			expect(arm.committedByHandoff).toBe(0)
			expect(arm.markersAfterCommit).toBe(1)
			expect(arm.deferredAfterCommit).toBe(0)
		} finally {
			await arm.dispose()
		}
	}, 120_000)
})
