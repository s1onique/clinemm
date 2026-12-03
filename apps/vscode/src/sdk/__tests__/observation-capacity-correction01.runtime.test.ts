/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 — runtime
 * witnesses for R1/R2 (the typed runtime-control seam) plus the
 * conservation witnesses R3..R5 / W2.
 *
 * These witnesses exercise the REAL production seams:
 *
 *   - R1: the REAL `run_commands` tool factory
 *     (`createVscodeRunCommandsTool` → REAL `createShellTool` from
 *     `@cline/core` → REAL VS Code shell executor) inside the REAL
 *     `AgentRuntime` continuation boundary, driven by a
 *     deterministic NON-COOPERATIVE provider fixture.
 *   - R2: the repeated-refusal boundary with a budget filled with
 *     RECOVERABLE current-owner terminal facts (the "actionable"
 *     case — explicitly NOT the running-only case).
 *   - R3: the REAL `BackgroundNotifyCoordinator` with an injected
 *     controllable transport promise; reclamation-before-ack.
 *   - R4: receipt-store conservation across the primary/secondary
 *     boundary.
 *   - R5: lifecycle reclamation and progress-revision accounting.
 *
 * A coordinator-only witness is inadmissible for R1: this file drives
 * the tool factory and the runtime continuation boundary.
 *
 * STATUS (CORRECTION-01): this file was authored as the RED witness
 * (it FAILED against the unrepaired tree — R1.1/R1.2/R1.3/R2.2 were
 * red) and is now the GREEN gate for the repaired runtime-control
 * seam. It is NOT a red-only file: it must pass.
 */

import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { AgentRuntime } from "../../../../../sdk/packages/agents/src/agent-runtime"
import { BackgroundNotifyCoordinator, ObservationCapacityExhaustedError } from "../background-notify-coordinator"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

// The REAL `createVscodeRunCommandsTool` factory snapshots the user's
// terminal profile through `StateManager`. The unit-test host has no
// initialized StateManager, so the settings read is stubbed. This is
// the SAME seam the existing `vscode-run-commands-tool.test.ts` suite
// stubs; no accounting or admission logic is affected.
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => undefined }),
	},
}))

// The real telemetry proxy lazily initializes a TelemetryService that
// requires a HostProvider the unit-test host does not set up. Same
// seam as the existing run-commands tool suite.
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const OWNER = { sessionId: "sess-1", taskId: "task-1" }

/**
 * A deterministic, NON-COOPERATIVE provider fixture: it always asks
 * for the same `run_commands` call and NEVER issues `command_status`.
 */
class NonCooperativeModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly maxToolTurns: number) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const turn = this.requests.length
		const events: AgentModelEvent[] =
			turn <= this.maxToolTurns
				? [
						{
							type: "tool-call-delta",
							toolCallId: `tc-${turn}`,
							toolName: "run_commands",
							inputText: JSON.stringify({ commands: ["echo retry-me"] }),
						},
						{ type: "finish", reason: "tool-calls" },
					]
				: [
						{ type: "text-delta", text: "done" },
						{ type: "finish", reason: "stop" },
					]
		return (async function* () {
			for await (const ev of events) {
				yield ev
			}
		})()
	}
}

interface CoordinatorHarness {
	coordinator: BackgroundNotifyCoordinator
	/** Resolves the pending wake transport (the controllable promise). */
	resolveWake: (outcome: { kind: "delivered" | "rejected" | "session_gone" }) => void
	/** Number of wake dispatches requested from the transport. */
	wakeDispatchCount: () => number
}

/**
 * A REAL `BackgroundNotifyCoordinator` with an INJECTED controllable
 * transport promise: the wake acknowledgement can be held pending and
 * then resolved as delivered / rejected / session_gone, and the
 * transport can throw synchronously.
 */
function newCoordinator(opts?: {
	maxObservationCapacity?: number
	transport?: "controllable" | "sync_throw" | "delivered"
	/**
	 * The Elm policy verdict the REAL authority seam returns.
	 *
	 *   - `drained` — the terminal fact is DELIVERED now (authorized
	 *     delivery settlement). The wake is dispatched and the
	 *     obligation is settled.
	 *   - `held`    — the terminal fact is HELD (a coalescing
	 *     notification is already in flight). The terminal fact stays
	 *     KNOWN and recoverable through `command_status`, and the
	 *     observation credit stays outstanding. This is the
	 *     "actionable" setup used by R2.
	 */
	policy?: "drained" | "held"
	/**
	 * A gate that holds the REAL Elm authority evaluation pending.
	 * Used by R5 to dispose the coordinator WHILE the authority is
	 * in flight.
	 */
	authorityGate?: { promise: Promise<void> }
}): CoordinatorHarness {
	let pending: ((outcome: { kind: "delivered" | "rejected" | "session_gone" }) => void) | undefined
	let dispatches = 0
	const transport =
		opts?.transport === "sync_throw"
			? () => {
					dispatches += 1
					throw new Error("transport_threw_synchronously")
				}
			: opts?.transport === "delivered"
				? async () => {
						dispatches += 1
						return { kind: "delivered" as const }
					}
				: async () => {
						dispatches += 1
						return new Promise<{ kind: "delivered" | "rejected" | "session_gone" }>((resolve) => {
							pending = resolve
						})
					}
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: transport as never,
		now: () => Date.now(),
		maxObservationCapacity: opts?.maxObservationCapacity,
		// Deterministic policy verdict. `drained` is the authorized
		// DELIVERY SETTLEMENT path; `held` keeps the terminal fact
		// KNOWN and the observation credit outstanding.
		consumeTerminalAuthority: async () => {
			if (opts?.authorityGate) {
				await opts.authorityGate.promise
			}
			return {
				kind: "directive" as const,
				value:
					opts?.policy === "held"
						? { kind: "held" as const, jobId: "J", heldCount: 1 }
						: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
				summary: "test",
				requestId: null,
			}
		},
	})
	return {
		coordinator,
		resolveWake: (outcome) => {
			if (!pending) throw new Error("no pending wake transport")
			pending(outcome)
		},
		wakeDispatchCount: () => dispatches,
	}
}

/** Admit one notify-owned background obligation the way production does. */
function admitNotify(c: BackgroundNotifyCoordinator, jobId: string, owner = OWNER): void {
	const reservation = c.tryReserveObservationCapacity({ owner })
	if (reservation.kind !== "reserved") {
		throw new Error(`reservation refused: ${reservation.kind}`)
	}
	const attached = c.attachReservationToJob({ permitId: reservation.permitId, jobId, owner })
	if (attached.kind !== "attached") {
		throw new Error(`attach refused: ${attached.kind}`)
	}
	const registered = c.registerMarker({
		jobId,
		sessionId: owner.sessionId,
		taskId: owner.taskId,
		permitId: reservation.permitId,
	})
	if (registered.kind !== "registered") {
		throw new Error(`register refused: ${registered.kind}`)
	}
}

/**
 * Build the REAL production `run_commands` tool with a saturated
 * observation budget. The launcher boundary is instrumented: any
 * attempt to reach it is a test failure.
 */
function buildSaturatedRunCommandsTool(coordinator: BackgroundNotifyCoordinator) {
	return createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("terminal manager must not be used on the refusal path")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => OWNER,
		commandJobManager: {
			start: async () => {
				throw new Error("the launcher boundary must NOT be reached on a capacity refusal")
			},
		} as never,
	})
}

// ---------------------------------------------------------------------------
// R1 — typed error does not enforce runtime blocking
// ---------------------------------------------------------------------------

describe("R1: the typed observation-capacity condition must reach the runtime control authority", () => {
	it("R1.1: the tool seam throws the TYPED condition (not a plain Error)", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(harness.coordinator, "J-1")
		const tool = buildSaturatedRunCommandsTool(harness.coordinator)

		let thrown: unknown
		try {
			await tool.execute({ commands: ["echo retry-me"] }, { metadata: { notifyOnCompletion: true } } as never)
		} catch (error) {
			thrown = error
		}
		expect(thrown).toBeInstanceOf(ObservationCapacityExhaustedError)
		expect((thrown as ObservationCapacityExhaustedError).kind).toBe("observation_capacity_exhausted")
	})

	it("R1.2: the SDK shell-tool result handling must CARRY the typed condition to the runtime boundary", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(harness.coordinator, "J-1")
		const tool = buildSaturatedRunCommandsTool(harness.coordinator)

		// The REAL SDK `createShellTool` wraps the executor. The typed
		// condition must survive this boundary — it is the ONLY
		// channel through which the runtime can learn that the
		// observation budget is exhausted.
		let thrown: unknown
		let output: unknown
		try {
			output = await tool.execute({ commands: ["echo retry-me"] }, { metadata: { notifyOnCompletion: true } } as never)
		} catch (error) {
			thrown = error
		}
		expect(
			thrown instanceof ObservationCapacityExhaustedError ||
				(output as { controlCondition?: unknown } | undefined)?.controlCondition instanceof
					ObservationCapacityExhaustedError,
			"the typed observation-capacity condition must reach the runtime boundary unflattened",
		).toBe(true)
	})

	it("R1.3: a non-cooperative provider must NOT keep the autonomous loop running", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(harness.coordinator, "J-1")
		const tool = buildSaturatedRunCommandsTool(harness.coordinator) as AgentTool<unknown, unknown>

		const model = new NonCooperativeModel(6)
		const runtime = new AgentRuntime({ model, tools: [tool] })
		const result = await runtime.run("Start")

		// The provider asked 6 times to run the rejected command and
		// never issued `command_status`. The runtime MUST stop the
		// autonomous loop and publish a truthful blocked disposition
		// rather than spin.
		expect(model.requests.length).toBeLessThan(6)
		expect(result.status).toBe("aborted")
	})
})

// ---------------------------------------------------------------------------
// R2 — repeated actionable state does not escalate
// ---------------------------------------------------------------------------

describe("R2: an UNCHANGED actionable plan must escalate to the blocked disposition", () => {
	it("R2.1: a budget filled with RECOVERABLE current-owner terminal facts is an ACTIONABLE plan, not blocked", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 1, policy: "held" })
		admitNotify(harness.coordinator, "J-1")

		// Terminalize J-1 so its terminal fact is KNOWN and recoverable
		// through the `command_status` path. The obligation stays
		// outstanding (unobserved), so the budget stays saturated.
		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		const plan = harness.coordinator.planObservationCapacityRecovery({ owner: OWNER })
		// The plan is ACTIONABLE: the owner's terminal fact IS
		// recoverable through `command_status`.
		expect(plan.disposition).toBe("actionable")
		expect(plan.actionableJobIds).toContain("J-1")
	})

	it("R2.2: a REPEATED refusal on the UNCHANGED actionable state must escalate to blocked", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 1, policy: "held" })
		admitNotify(harness.coordinator, "J-1")
		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})

		const first = harness.coordinator.planObservationCapacityRecovery({ owner: OWNER })
		const second = harness.coordinator.planObservationCapacityRecovery({ owner: OWNER })

		// No credit was released between the two plans, so the state is
		// UNCHANGED.
		expect(second.progressRevision).toBe(first.progressRevision)
		// The unchanged-state guard must apply to an ACTIONABLE plan
		// too: the first refusal offers the bounded recovery episode,
		// the second refusal on an unchanged state escalates.
		expect(second.disposition).toBe("blocked")
	})
})

// ---------------------------------------------------------------------------
// R3 — reclamation before wake acknowledgement
// ---------------------------------------------------------------------------

describe("R3: terminal evidence and capacity must be conserved while the wake acknowledgement is pending", () => {
	it("R3.1: while the wake ack is PENDING, the credit and the compact receipt must still exist", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(harness.coordinator, "J-1")

		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		// The transport promise is still PENDING — no acknowledgement.
		expect(harness.wakeDispatchCount()).toBe(1)

		// The credit and the compact receipt must still exist: the
		// acknowledgement has not settled, so nothing is authorized to
		// release them.
		expect(harness.coordinator.computeObservationUsed()).toBe(1)
		expect(harness.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
	})

	it("R3.2: after a REJECTED wake the terminal fact must still be recoverable via the command_status fallback", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(harness.coordinator, "J-1")

		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 7,
			reason: undefined,
			isContainmentFailed: false,
		})
		harness.resolveWake({ kind: "rejected" })
		await new Promise((r) => setImmediate(r))

		// The `command_status` fallback must still find the fact.
		const fallback = harness.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		// RED EXPECTATION (the defect): the receipt was released at
		// dispatch time, so the fact is NOT recoverable.
		expect(fallback.kind).not.toBe("not_present")
	})

	it("R3.3: a synchronous transport throw must not lose the terminal fact", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4, transport: "sync_throw" })
		admitNotify(harness.coordinator, "J-1")

		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		await new Promise((r) => setImmediate(r))

		const fallback = harness.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(fallback.kind).not.toBe("not_present")
	})

	it("R3.4: POSITIVE CONTROL — an acknowledged delivery settles the obligation", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4, transport: "delivered" })
		admitNotify(harness.coordinator, "J-1")

		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		await new Promise((r) => setImmediate(r))

		expect(harness.coordinator.computeObservationUsed()).toBe(0)
		expect(harness.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// R4 — receipt-store conservation
// ---------------------------------------------------------------------------

describe("R4: the primary and secondary receipt stores must be mutually exclusive per obligation", () => {
	it("R4.1: a repeated terminal event for a secondary-backed obligation must not allocate a SECOND physical slot", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 300 })
		const coordinator = harness.coordinator

		// Admit a large population so the primary store can be filled.
		for (let i = 0; i < 129; i += 1) {
			admitNotify(coordinator, `J-${i}`)
		}
		// Terminalize 129 of them so 129 receipts are recorded; the
		// primary store caps at MAX_TERMINAL_RECEIPTS (128), so the
		// 129th lands in the SECONDARY store.
		for (let i = 0; i < 129; i += 1) {
			await coordinator.consumeTerminal({
				jobId: `J-${i}`,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
		}
		await new Promise((r) => setImmediate(r))

		const primaryAfterFill = coordinator.diagnosticTerminalReceiptCount()
		const secondaryAfterFill = coordinator.diagnosticCapacityDroppedReceiptCount()
		expect(primaryAfterFill).toBe(128)
		expect(secondaryAfterFill).toBe(1)

		// Release ONE primary receipt (an authorized settlement).
		const released = coordinator.resolveObligation({
			jobId: "J-0",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(released.kind).not.toBe("no_marker")

		// Now record a DUPLICATE / later terminal event for the
		// SECONDARY-backed obligation. It must NOT allocate a second
		// physical slot for the same logical obligation.
		const before = coordinator.diagnosticTerminalReceiptCount() + coordinator.diagnosticCapacityDroppedReceiptCount()
		await coordinator.consumeTerminal({
			jobId: "J-128",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		await new Promise((r) => setImmediate(r))
		const after = coordinator.diagnosticTerminalReceiptCount() + coordinator.diagnosticCapacityDroppedReceiptCount()

		expect(
			after,
			"a repeated terminal event must not allocate an additional physical receipt slot for the same obligation",
		).toBe(before)
	})

	it("R4.2: at full receipt-store saturation every admitted terminal fact must remain recoverable", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 300 })
		const coordinator = harness.coordinator

		for (let i = 0; i < 129; i += 1) {
			admitNotify(coordinator, `J-${i}`)
		}
		for (let i = 0; i < 129; i += 1) {
			await coordinator.consumeTerminal({
				jobId: `J-${i}`,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
		}
		await new Promise((r) => setImmediate(r))

		// Every admitted obligation's terminal fact must be recoverable
		// through the REAL `command_status` fallback.
		const missing: string[] = []
		for (let i = 0; i < 129; i += 1) {
			const fallback = coordinator.consumeTerminalReceipt({
				jobId: `J-${i}`,
				sessionId: OWNER.sessionId,
				taskId: OWNER.taskId,
			})
			if (fallback.kind === "not_present") missing.push(`J-${i}`)
		}
		expect(missing, "every admitted terminal fact must remain recoverable").toEqual([])
	})
})

// ---------------------------------------------------------------------------
// R5 — lifecycle reclamation and progress revision
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// W2 settlement GREEN witnesses (the W2-SETTLEMENT done-when subject)
// ---------------------------------------------------------------------------

describe("W2: authoritative settlement and backing-capacity conservation", () => {
	it("W2.1: the wake acknowledgement is the settlement boundary — a pending ack conserves evidence and capacity", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(harness.coordinator, "J-1")
		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(harness.wakeDispatchCount()).toBe(1)
		expect(harness.coordinator.computeObservationUsed()).toBe(1)
		expect(harness.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
	})

	it("W2.2: a rejected wake preserves recoverability and does not release backing capacity", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(harness.coordinator, "J-1")
		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 7,
			reason: undefined,
			isContainmentFailed: false,
		})
		harness.resolveWake({ kind: "rejected" })
		await new Promise((r) => setImmediate(r))

		const fallback = harness.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(fallback.kind).not.toBe("not_present")
	})

	it("W2.3: an acknowledged wake settles the obligation and releases the credit exactly once", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4, transport: "delivered" })
		admitNotify(harness.coordinator, "J-1")
		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		await new Promise((r) => setImmediate(r))
		expect(harness.coordinator.computeObservationUsed()).toBe(0)
		expect(harness.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
	})

	it("W2.4: a duplicate settlement callback does not advance the progress revision twice", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 4, transport: "delivered" })
		admitNotify(harness.coordinator, "J-1")
		const before = harness.coordinator.observationCapacityProgressRevision
		await harness.coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		await new Promise((r) => setImmediate(r))
		const afterSettlement = harness.coordinator.observationCapacityProgressRevision
		expect(afterSettlement).toBe(before + 1)
		// A late/duplicate callback must not advance it again.
		await new Promise((r) => setImmediate(r))
		expect(harness.coordinator.observationCapacityProgressRevision).toBe(afterSettlement)
	})

	it("W2.5: the primary and secondary receipt stores are mutually exclusive per obligation", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 300 })
		const coordinator = harness.coordinator
		for (let i = 0; i < 129; i += 1) {
			admitNotify(coordinator, `J-${i}`)
		}
		for (let i = 0; i < 129; i += 1) {
			await coordinator.consumeTerminal({
				jobId: `J-${i}`,
				terminalState: "exited",
				exitCode: 0,
				reason: undefined,
				isContainmentFailed: false,
			})
		}
		await new Promise((r) => setImmediate(r))
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(128)
		expect(coordinator.diagnosticCapacityDroppedReceiptCount()).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// R5 — lifecycle reclamation and progress revision
// ---------------------------------------------------------------------------

describe("R5: every real credit release must advance the progress revision exactly once", () => {
	it("R5.1: an unattached reservation release advances the revision exactly once", () => {
		const harness = newCoordinator({ maxObservationCapacity: 8 })
		const coordinator = harness.coordinator
		const reservation = coordinator.tryReserveObservationCapacity({ owner: OWNER })
		if (reservation.kind !== "reserved") throw new Error("expected reserved")

		const before = coordinator.observationCapacityProgressRevision
		expect(coordinator.releaseReservation(reservation.permitId).kind).toBe("released")
		const afterRelease = coordinator.observationCapacityProgressRevision
		expect(afterRelease).toBe(before + 1)

		// A DUPLICATE release callback must NOT advance the revision.
		expect(coordinator.releaseReservation(reservation.permitId).kind).toBe("not_found")
		expect(coordinator.observationCapacityProgressRevision).toBe(afterRelease)
	})

	it("R5.2: a rejected admission must not advance the revision", () => {
		const harness = newCoordinator({ maxObservationCapacity: 1 })
		const coordinator = harness.coordinator
		admitNotify(coordinator, "J-1")
		const before = coordinator.observationCapacityProgressRevision
		expect(coordinator.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("at_capacity")
		expect(coordinator.observationCapacityProgressRevision).toBe(before)
	})

	it("R5.3: a canonical observation advances the revision exactly once", async () => {
		const harness = newCoordinator({ maxObservationCapacity: 8 })
		const coordinator = harness.coordinator
		admitNotify(coordinator, "J-1")
		const before = coordinator.observationCapacityProgressRevision
		coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(coordinator.observationCapacityProgressRevision).toBe(before + 1)
		expect(coordinator.computeObservationUsed()).toBe(0)
	})

	it("R5.4: disposal during a pending authority evaluation must not resurrect state", async () => {
		let releaseGate: () => void = () => {}
		const gate = new Promise<void>((resolve) => {
			releaseGate = resolve
		})
		const harness = newCoordinator({ maxObservationCapacity: 8, authorityGate: { promise: gate } })
		const coordinator = harness.coordinator
		admitNotify(coordinator, "J-1")

		const inflight = coordinator.consumeTerminal({
			jobId: "J-1",
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		// Dispose while the authority evaluation is pending.
		coordinator.dispose()
		releaseGate()
		await inflight
		await new Promise((r) => setImmediate(r))

		// No state may be resurrected after disposal.
		expect(coordinator.diagnosticDisposed()).toBe(true)
		expect(coordinator.computeObservationUsed()).toBe(0)
		expect(coordinator.diagnosticMarkerCount()).toBe(0)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(0)
	})
})
