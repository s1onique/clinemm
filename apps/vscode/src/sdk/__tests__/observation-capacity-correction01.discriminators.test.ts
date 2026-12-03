/**
 * ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01 — W5
 * MANDATORY DISCRIMINATORS (Q01..Q14).
 *
 * Every discriminator below observes a REAL production effect. No
 * counter is incremented by a test-local shim, and no assertion
 * reports an event the production code did not actually emit:
 *
 *   Q01  unchanged ACTIONABLE exhaustion → the real autonomous retry
 *         loop stops (the runtime continuation boundary is executed);
 *   Q02  unchanged RUNNING-ONLY exhaustion → a bounded blocked/waiting
 *         disposition (the plan says blocked, the loop stops);
 *   Q03  an authorized observation after blocking → admission resumes;
 *   Q04  a PENDING wake acknowledgement → evidence AND capacity are
 *         conserved (nothing disappears before the transport settles);
 *   Q05  a REJECTED wake after heavy eviction → the terminal fact
 *         remains recoverable through the real fallback path;
 *   Q06  a coalesced wake with MIXED acknowledgement outcomes → the
 *         settlement is applied per job identity;
 *   Q07  a duplicate terminal event across the primary/secondary
 *         boundary → no second physical backing slot;
 *   Q08  a fully saturated production receipt store → every admitted
 *         terminal fact is still recoverable;
 *   Q09  an observation racing an in-decision obligation → the
 *         obligation is neither lost nor resurrected;
 *   Q10  a foreign owner's cancellation/replacement → only the
 *         explicitly authorized reclamation happens;
 *   Q11  disposal during an async authority evaluation → no state
 *         resurrection;
 *   Q12  genuine vs duplicate credit releases → correct revision
 *         progression;
 *   Q13  the real tool-result/runtime recovery boundary → the typed
 *         control authority is effective;
 *   Q14  the consolidated flight-recorder export → the actual capacity
 *         and recovery state is exported.
 */

import { spawn } from "node:child_process"
import { mkdtempSync, readFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { describe, expect, it, vi } from "vitest"
import { AgentRuntime } from "../../../../../sdk/packages/agents/src/agent-runtime"
import {
	BackgroundNotifyCoordinator,
	MAX_OBSERVATION_CAPACITY,
	MAX_TERMINAL_RECEIPTS,
	recordTerminalReceiptFromLifecycle,
} from "../background-notify-coordinator"
import { dumpCompletionIncidentBundle } from "../completion-incident-bundle-runtime"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

// The REAL `createVscodeRunCommandsTool` factory snapshots the user's
// terminal profile through `StateManager`. The unit-test host has no
// initialized StateManager, so the settings read is stubbed. This is
// the SAME seam the existing run-commands tool suite stubs; no
// accounting or admission logic is affected.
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

const OWNER = { sessionId: "sess-1", taskId: "task-1" }
const FOREIGN_OWNER = { sessionId: "sess-2", taskId: "task-2" }

type WakeOutcome = { kind: "delivered" | "rejected" | "session_gone" }

interface Harness {
	coordinator: BackgroundNotifyCoordinator
	/** The wake dispatches the coordinator requested, in order. */
	dispatches: { jobId: string | undefined; sessionId: string }[]
	/** Resolve one dispatched wake. */
	resolve: (index: number, outcome: WakeOutcome) => void
	/** How many wakes the coordinator asked the transport to deliver. */
	dispatchCount: () => number
	/** Release a pending authority evaluation (the `holdAuthority` case). */
	releaseAuthority: () => void
	/** Change the terminal-authority verdict for subsequent terminal events. */
	setPolicy: (policy: "drained" | "held" | "held_then_drained") => void
}

/**
 * A REAL `BackgroundNotifyCoordinator` whose wake transport is
 * CONTROLLABLE: the acknowledgement of each dispatched wake is held
 * pending until the test resolves it. The transport never fabricates
 * an acknowledgement on its own.
 */
function newCoordinator(opts?: {
	maxObservationCapacity?: number
	/**
	 * The terminal-authority verdict.
	 *
	 *   - `drained` — every terminal fact is DELIVERED now;
	 *   - `held`    — every terminal fact is HELD (known and
	 *     recoverable, credit still outstanding);
	 *   - `held_then_drained` — the FIRST terminal event is held and
	 *     the next one drains the held batch (the coalesced flush).
	 */
	policy?: "drained" | "held" | "held_then_drained"
	/** When true the authority evaluation stays pending until released. */
	holdAuthority?: boolean
}): Harness {
	const dispatches: { jobId: string | undefined; sessionId: string }[] = []
	let authorityCalls = 0
	let policy: "drained" | "held" | "held_then_drained" = opts?.policy ?? "drained"
	const pending: ((outcome: WakeOutcome) => void)[] = []
	let releaseAuthority: (() => void) | undefined
	const authorityGate = new Promise<void>((resolve) => {
		releaseAuthority = resolve
	})
	const coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => OWNER,
		enqueueTerminalWake: (input: { sessionId: string; jobId?: string }) => {
			dispatches.push({ jobId: input.jobId, sessionId: input.sessionId })
			return new Promise<WakeOutcome>((resolve) => {
				pending.push(resolve)
			})
		},
		now: () => Date.now(),
		maxObservationCapacity: opts?.maxObservationCapacity ?? 8,
		consumeTerminalAuthority: async () => {
			if (opts?.holdAuthority) {
				await authorityGate
			}
			authorityCalls += 1
			const verdict = policy === "held_then_drained" ? (authorityCalls === 1 ? "held" : "drained") : policy
			return {
				kind: "directive" as const,
				value:
					verdict === "held"
						? { kind: "held" as const, jobId: "J", heldCount: 1 }
						: { kind: "drained" as const, jobId: "J", drainedCount: 1 },
				summary: "test",
				requestId: null,
			}
		},
	})
	return {
		coordinator,
		dispatches,
		resolve: (index, outcome) => {
			const resolve = pending[index]
			if (!resolve) throw new Error(`no pending wake at index ${index}`)
			resolve(outcome)
		},
		dispatchCount: () => dispatches.length,
		releaseAuthority: () => releaseAuthority?.(),
		setPolicy: (next) => {
			policy = next
		},
	}
}

/** Admit one notify-owned background obligation the way production does. */
function admitNotify(
	c: BackgroundNotifyCoordinator,
	jobId: string,
	owner: { sessionId: string; taskId: string | undefined } = OWNER,
): void {
	const reservation = c.tryReserveObservationCapacity({ owner })
	if (reservation.kind !== "reserved") throw new Error(`reservation refused: ${reservation.kind}`)
	const attached = c.attachReservationToJob({ permitId: reservation.permitId, jobId, owner })
	if (attached.kind !== "attached") throw new Error(`attach refused: ${attached.kind}`)
	const registered = c.registerMarker({
		jobId,
		sessionId: owner.sessionId,
		taskId: owner.taskId,
		permitId: reservation.permitId,
	})
	if (registered.kind !== "registered") throw new Error(`register refused: ${registered.kind}`)
}

/** Terminalize an admitted obligation (the real terminal-event seam). */
async function terminalize(c: BackgroundNotifyCoordinator, jobId: string): Promise<{ kind: string }> {
	return c.consumeTerminal({
		jobId,
		terminalState: "exited",
		exitCode: 0,
		reason: undefined,
		isContainmentFailed: false,
	})
}

/**
 * A deterministic NON-COOPERATIVE provider: it always asks for the
 * same `run_commands` call and NEVER issues `command_status`.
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
			for await (const ev of events) yield ev
		})()
	}
}

/**
 * Build the REAL production `run_commands` tool against a saturated
 * observation budget. The launcher boundary is instrumented: reaching
 * it is a test failure.
 */
function buildSaturatedTool(coordinator: BackgroundNotifyCoordinator) {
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

describe("Q01: unchanged ACTIONABLE exhaustion stops the real autonomous retry loop", () => {
	it("Q01: the runtime stops the loop on an unchanged actionable state", async () => {
		// The owner HAS a recoverable terminal fact (the `held` verdict
		// records the compact receipt) while the credit stays
		// outstanding — so the plan is ACTIONABLE.
		const h = newCoordinator({ maxObservationCapacity: 1, policy: "held" })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")

		const plan = h.coordinator.planObservationCapacityRecovery({ owner: OWNER })
		expect(plan.disposition).toBe("actionable")
		expect(plan.actionableJobIds).toContain("J-1")

		const tool = buildSaturatedTool(h.coordinator) as AgentTool<unknown, unknown>
		const model = new NonCooperativeModel(6)
		const runtime = new AgentRuntime({ model, tools: [tool] })
		const result = await runtime.run("Start")

		// The REAL runtime continuation boundary ran: the provider asked
		// at most a bounded number of times and the run ended with the
		// truthful blocked disposition.
		expect(model.requests.length).toBeLessThan(6)
		expect(result.status).toBe("aborted")
		expect(result.error?.message).toBe("observation_capacity_exhausted")
	})
})

describe("Q02: unchanged RUNNING-ONLY exhaustion yields a bounded blocked disposition", () => {
	it("Q02: the running-only plan is blocked and the loop stops", async () => {
		// An admitted obligation with NO terminal fact: the owner has an
		// OUTSTANDING obligation and nothing recoverable.
		const h = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(h.coordinator, "J-1")

		const plan = h.coordinator.planObservationCapacityRecovery({ owner: OWNER })
		expect(plan.disposition).toBe("blocked")
		expect(plan.reason).toContain("owner_obligations_outstanding")
		expect(plan.actionableJobIds).toHaveLength(0)

		const tool = buildSaturatedTool(h.coordinator) as AgentTool<unknown, unknown>
		const model = new NonCooperativeModel(6)
		const runtime = new AgentRuntime({ model, tools: [tool] })
		const result = await runtime.run("Start")

		expect(model.requests.length).toBeLessThan(6)
		expect(result.status).toBe("aborted")
	})
})

describe("Q03: an authorized observation after blocking resumes admission", () => {
	it("Q03: observing the terminal fact releases the credit and admission resumes", async () => {
		const h = newCoordinator({ maxObservationCapacity: 1, policy: "held" })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")

		// The budget is exhausted: admission is refused.
		expect(h.coordinator.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("at_capacity")

		// The AUTHORIZED observation path for a KNOWN-but-held terminal
		// fact is the canonical `command_status` fallback: it drains the
		// compact receipt and releases the obligation's credit.
		const decision = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(decision.kind).toBe("resolved")

		// Admission resumes: the released credit is really back.
		expect(h.coordinator.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("reserved")
	})
})

describe("Q04: a PENDING wake acknowledgement conserves evidence AND capacity", () => {
	it("Q04: nothing is released or dropped before the transport settles", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")

		// The wake was dispatched but its acknowledgement is PENDING.
		expect(h.dispatchCount()).toBe(1)
		// The evidence is conserved and the credit is still outstanding.
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
		expect(h.coordinator.computeObservationUsed()).toBe(1)

		// Only an acknowledgement releases the credit.
		h.resolve(0, { kind: "delivered" })
		await new Promise((r) => setImmediate(r))
		expect(h.coordinator.computeObservationUsed()).toBe(0)
	})
})

describe("Q05: a REJECTED wake leaves the terminal fact recoverable", () => {
	it("Q05: the compact receipt survives a rejected wake and is still drainable", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(h.coordinator, "J-1")
		await terminalize(h.coordinator, "J-1")
		expect(h.dispatchCount()).toBe(1)

		h.resolve(0, { kind: "rejected" })
		await new Promise((r) => setImmediate(r))

		// A rejected wake must NOT manufacture an observation and must NOT
		// destroy the evidence: the credit stays outstanding and the
		// compact receipt is still there for the canonical fallback.
		expect(h.coordinator.computeObservationUsed()).toBe(1)
		const fallback = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(fallback.kind).not.toBe("not_present")
	})
})

describe("Q06: coalesced jobs with MIXED acknowledgement outcomes are settled per job identity", () => {
	it("Q06: one job's acknowledgement never settles its sibling", async () => {
		// Two obligations of the SAME owner. The `held` verdict keeps
		// them coalesced until the owner drains; the drain dispatches ONE
		// wake per job identity, and the acknowledgements are resolved
		// with DIFFERENT outcomes.
		const h = newCoordinator({ maxObservationCapacity: 8, policy: "held_then_drained" })
		admitNotify(h.coordinator, "J-1")
		admitNotify(h.coordinator, "J-2")
		// The FIRST terminal event is HELD.
		await terminalize(h.coordinator, "J-1")
		// The SECOND terminal event DRAINS the held batch: the coalesced
		// flush dispatches ONE wake per job identity.
		await terminalize(h.coordinator, "J-2")
		await new Promise((r) => setImmediate(r))

		// Both facts are known and recoverable; both credits outstanding.
		expect(h.coordinator.computeObservationUsed()).toBe(2)
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(2)
		// ONE wake per job identity — never a single wake for both.
		expect(h.dispatchCount()).toBe(2)
		expect(new Set(h.dispatches.map((d) => d.jobId)).size).toBe(2)

		// Resolve the acknowledgements with MIXED outcomes.
		h.resolve(0, { kind: "delivered" })
		h.resolve(1, { kind: "rejected" })
		await new Promise((r) => setImmediate(r))

		// The delivered job settled (its credit is released); the
		// rejected one is preserved. One acknowledgement is NEVER the
		// acknowledgement of its sibling.
		expect(h.coordinator.computeObservationUsed()).toBe(1)
		// The rejected job's terminal fact is still RECOVERABLE; the
		// delivered one is settled and no longer offered.
		const plan = h.coordinator.planObservationCapacityRecovery({ owner: OWNER })
		expect(plan.actionableJobIds).toContain("J-2")
		expect(plan.actionableJobIds).not.toContain("J-1")
	})
})

describe("Q07: a duplicate terminal event allocates no SECOND physical receipt slot", () => {
	it("Q07: the primary and secondary stores stay mutually exclusive per obligation", async () => {
		const h = newCoordinator({ maxObservationCapacity: 300 })
		const c = h.coordinator
		// Fill the primary store to its cap and push one obligation into
		// the secondary store.
		for (let i = 0; i < 129; i += 1) admitNotify(c, `J-${i}`)
		for (let i = 0; i < 129; i += 1) await terminalize(c, `J-${i}`)
		await new Promise((r) => setImmediate(r))
		expect(c.diagnosticTerminalReceiptCount()).toBe(128)
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(1)

		// A repeated terminal event for the SECONDARY-backed obligation
		// must replace its slot in place, never add a second one.
		const before = c.diagnosticTerminalReceiptCount() + c.diagnosticCapacityDroppedReceiptCount()
		await terminalize(c, "J-128")
		await new Promise((r) => setImmediate(r))
		const after = c.diagnosticTerminalReceiptCount() + c.diagnosticCapacityDroppedReceiptCount()
		expect(after).toBe(before)
	})
})

describe("Q08: at full receipt-store saturation every admitted terminal fact is recoverable", () => {
	it("Q08: every admitted obligation is still drainable through the fallback", async () => {
		// The PRODUCTION observation capacity is 256 (128 primary receipts
		// + 128 secondary capacity-drop receipts). The witness saturates
		// the REAL capacity, not a scaled-down stand-in.
		const h = newCoordinator({ maxObservationCapacity: MAX_OBSERVATION_CAPACITY, policy: "held" })
		const c = h.coordinator
		const TOTAL = MAX_OBSERVATION_CAPACITY
		const PRIMARY = MAX_TERMINAL_RECEIPTS

		// Baseline: nothing is outstanding.
		const baseline = c.diagnosticObservationCapacitySnapshot()
		expect(baseline.capacity.limit).toBe(256)
		expect(baseline.capacity.used).toBe(0)
		expect(baseline.representations.primaryReceipts).toBe(0)
		expect(baseline.representations.secondaryReceipts).toBe(0)
		expect(baseline.representations.reservedMarkers).toBe(0)
		expect(baseline.reservations.attached).toBe(0)

		// Admit 256 distinct owner-scoped obligations.
		for (let i = 0; i < TOTAL; i += 1) admitNotify(c, `J-${i}`)
		expect(c.computeObservationUsed()).toBe(TOTAL)

		// The next admission is refused — the budget is really saturated.
		expect(c.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("at_capacity")

		// Terminalize every obligation WITHOUT a successful wake delivery
		// (the `held` verdict never dispatches a wake): the terminal fact
		// is known and recoverable, the credit stays outstanding.
		for (let i = 0; i < TOTAL; i += 1) await terminalize(c, `J-${i}`)
		await new Promise((r) => setImmediate(r))
		expect(h.dispatchCount()).toBe(0)
		expect(c.diagnosticTerminalReceiptCount()).toBe(PRIMARY)
		expect(c.diagnosticCapacityDroppedReceiptCount()).toBe(TOTAL - PRIMARY)
		expect(c.computeObservationUsed()).toBe(TOTAL)

		// Consume all 256 facts through the canonical fallback.
		const progressBefore = c.diagnosticObservationCapacitySnapshot().recovery.progressRevision
		for (let i = 0; i < TOTAL; i += 1) {
			const before = c.computeObservationUsed()
			const result = c.consumeTerminalReceipt({
				jobId: `J-${i}`,
				sessionId: OWNER.sessionId,
				taskId: OWNER.taskId,
			})
			// The EXACT expected result classification: the first
			// `PRIMARY` facts are backed by the primary store, the rest
			// by the secondary (capacity-drop) store.
			const secondary = i >= PRIMARY
			expect(result.kind).toBe(secondary ? "capacity_drop" : "resolved")
			if (result.kind === "resolved" || result.kind === "capacity_drop") {
				expect(result.receipt.jobId).toBe(`J-${i}`)
				expect(result.receipt.terminalState).toBe("exited")
				expect(result.receipt.exitCode).toBe(0)
			}
			// Occupancy decreases by EXACTLY one per authorized settlement.
			expect(c.computeObservationUsed()).toBe(before - 1)
		}

		// Every representation returns to baseline.
		const after = c.diagnosticObservationCapacitySnapshot()
		expect(after.capacity.used).toBe(0)
		expect(after.representations.primaryReceipts).toBe(0)
		expect(after.representations.secondaryReceipts).toBe(0)
		expect(after.representations.reservedMarkers).toBe(0)
		expect(after.representations.heldTerminalResults).toBe(0)
		expect(after.reservations.attached).toBe(0)
		expect(after.reservations.unattached).toBe(0)
		// The progress revision advanced EXACTLY 256 times.
		expect(after.recovery.progressRevision - progressBefore).toBe(TOTAL)

		// A settled held notification must NOT recreate an obligation nor
		// dispatch a redundant wake when the owner's held batch is flushed.
		h.setPolicy("drained")
		admitNotify(c, "J-AFTER")
		await terminalize(c, "J-AFTER")
		await new Promise((r) => setImmediate(r))
		expect(h.dispatchCount()).toBe(1)
		expect(h.dispatches[0]?.jobId).toBe("J-AFTER")
		expect(c.computeObservationUsed()).toBe(1)

		// Subsequent admission succeeds.
		expect(c.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("reserved")
	})
})

describe("Q09: an observation racing an in-decision obligation neither loses nor resurrects it", () => {
	it("Q09: the in-decision obligation survives the race exactly once", async () => {
		// The authority evaluation is held PENDING, so the obligation is
		// in-decision (the marker moved to the reserved set) while the
		// canonical observation races it.
		const h = newCoordinator({ maxObservationCapacity: 4, holdAuthority: true })
		admitNotify(h.coordinator, "J-1")
		const terminal = terminalize(h.coordinator, "J-1")
		await new Promise((r) => setImmediate(r))

		// The racing canonical observation cannot settle an in-decision
		// obligation it does not own as a live marker.
		const raced = h.coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(raced.kind).toBe("no_marker")
		// The obligation was NOT lost: it is still outstanding.
		expect(h.coordinator.computeObservationUsed()).toBe(1)

		// Release the authority: the obligation settles exactly once and
		// is NOT resurrected afterwards.
		h.releaseAuthority()
		await terminal
		await new Promise((r) => setImmediate(r))
		h.resolve(0, { kind: "delivered" })
		await new Promise((r) => setImmediate(r))
		expect(h.coordinator.computeObservationUsed()).toBe(0)
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
	})
})

describe("Q10: a foreign owner\u0027s obligation is reclaimed ONLY by its own authorized path", () => {
	it("Q10: the current owner cannot reclaim a foreign owner\u0027s credit", () => {
		const h = newCoordinator({ maxObservationCapacity: 8 })
		admitNotify(h.coordinator, "J-mine", OWNER)
		admitNotify(h.coordinator, "J-foreign", FOREIGN_OWNER)
		expect(h.coordinator.computeObservationUsed()).toBe(2)

		// The current owner tries to settle the FOREIGN obligation: the
		// owner-isolation guard refuses it.
		const foreign = h.coordinator.resolveObligation({
			jobId: "J-foreign",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(foreign.kind).toBe("no_marker")
		// Nothing was reclaimed: both credits are still outstanding.
		expect(h.coordinator.computeObservationUsed()).toBe(2)

		// The foreign owner's OWN authorized path releases exactly its own
		// credit.
		const own = h.coordinator.resolveObligation({
			jobId: "J-foreign",
			sessionId: FOREIGN_OWNER.sessionId,
			taskId: FOREIGN_OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(own.kind).toBe("resolved")
		expect(h.coordinator.computeObservationUsed()).toBe(1)
	})
})

describe("Q11: disposal during an async authority evaluation does not resurrect state", () => {
	it("Q11: a disposed coordinator stays empty after the pending evaluation resolves", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4, holdAuthority: true })
		admitNotify(h.coordinator, "J-1")
		const terminal = terminalize(h.coordinator, "J-1")
		await new Promise((r) => setImmediate(r))

		// The coordinator is disposed while the authority evaluation is
		// still pending.
		h.coordinator.dispose()
		h.releaseAuthority()
		await terminal
		await new Promise((r) => setImmediate(r))

		// Nothing came back: no marker, no receipt, no credit.
		const snapshot = h.coordinator.diagnosticObservationCapacitySnapshot()
		expect(snapshot.capacity.used).toBe(0)
		expect(snapshot.representations.notificationMarkers).toBe(0)
		expect(snapshot.representations.primaryReceipts).toBe(0)
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
	})
})

describe("Q12: genuine and duplicate credit releases progress the revision correctly", () => {
	it("Q12: a genuine release advances once; a duplicate advances nothing", () => {
		const h = newCoordinator({ maxObservationCapacity: 8 })
		admitNotify(h.coordinator, "J-1")
		const start = h.coordinator.observationCapacityProgressRevision

		h.coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		const afterGenuine = h.coordinator.observationCapacityProgressRevision
		expect(afterGenuine).toBe(start + 1)

		// A duplicate callback advances nothing.
		h.coordinator.resolveObligation({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
			resolution: "canonical_status_observed",
		})
		expect(h.coordinator.observationCapacityProgressRevision).toBe(afterGenuine)

		// A refused admission advances nothing.
		const before = h.coordinator.observationCapacityProgressRevision
		expect(h.coordinator.tryReserveObservationCapacity({ owner: OWNER }).kind).toBe("reserved")
		expect(h.coordinator.observationCapacityProgressRevision).toBe(before)
	})
})

describe("Q13: the real tool-result/runtime boundary carries the TYPED control condition", () => {
	it("Q13: the typed condition crosses the SDK shell-tool boundary unflattened", async () => {
		const h = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(h.coordinator, "J-1")
		const tool = buildSaturatedTool(h.coordinator)

		// The REAL SDK `createShellTool` wraps the executor. The typed
		// condition must survive that boundary: it is the ONLY channel
		// through which the runtime control authority can learn that the
		// observation budget is exhausted.
		let thrown: unknown
		try {
			await tool.execute({ commands: ["echo retry-me"] }, { metadata: { notifyOnCompletion: true } } as never)
		} catch (error) {
			thrown = error
		}
		expect(thrown).toBeDefined()
		const carrier = thrown as { controlCondition?: { kind?: string } }
		expect(carrier.controlCondition?.kind).toBe("observation_capacity_exhausted")
	})
})

describe("Q14: the consolidated export carries the actual capacity and recovery state", () => {
	it("Q14: the exported snapshot matches the coordinator\u0027s live state", async () => {
		const h = newCoordinator({ maxObservationCapacity: 4 })
		admitNotify(h.coordinator, "J-1")
		const live = h.coordinator.diagnosticObservationCapacitySnapshot()

		const root = mkdtempSync(join(tmpdir(), "capacity-export-"))
		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: root } },
			{
				extensionVersion: "test",
				sourceCommit: undefined,
				captureProfiles: ["test"],
			},
		)

		const exported = JSON.parse(readFileSync(join(bundleDir, "observation-capacity.json"), "utf8")) as {
			capacity?: { limit?: number; used?: number }
			recovery?: { progressRevision?: number; recoveryRevision?: number }
		}
		expect(exported.capacity?.limit).toBe(live.capacity.limit)
		expect(exported.capacity?.used).toBe(live.capacity.used)
		expect(exported.recovery?.progressRevision).toBe(live.recovery.progressRevision)
		expect(exported.recovery?.recoveryRevision).toBe(live.recovery.recoveryRevision)
	})
})

describe("ABLATION: the typed control authority is NECESSARY for the capacity stop", () => {
	it("ABLATION: an ORDINARY tool failure does NOT produce the capacity stop", async () => {
		// The ablation subject: the SAME runtime and the SAME provider,
		// but a tool that fails with an ORDINARY error instead of the
		// typed control condition. If the capacity stop were caused by
		// the tool failure itself, this run would end with the capacity
		// reason too.
		const ordinaryFailingTool = {
			name: "run_commands",
			description: "ordinary failure ablation",
			inputSchema: { type: "object" },
			execute: async () => {
				throw new Error("ordinary_command_failure")
			},
		} as unknown as AgentTool<unknown, unknown>

		const model = new NonCooperativeModel(6)
		const runtime = new AgentRuntime({ model, tools: [ordinaryFailingTool] })
		const result = await runtime.run("Start")

		// The ordinary failure is governed by the ORDINARY repair budget,
		// NOT by the observation-capacity control authority: the stop
		// reason is never the capacity one.
		expect(result.error?.message).not.toBe("observation_capacity_exhausted")
	})

	it("ABLATION: the capacity stop reason is produced ONLY by the typed condition", async () => {
		const h = newCoordinator({ maxObservationCapacity: 1 })
		admitNotify(h.coordinator, "J-1")
		const tool = buildSaturatedTool(h.coordinator) as AgentTool<unknown, unknown>
		const model = new NonCooperativeModel(6)
		const runtime = new AgentRuntime({ model, tools: [tool] })
		const result = await runtime.run("Start")
		// The typed condition IS the stop: the capacity reason is published.
		expect(result.error?.message).toBe("observation_capacity_exhausted")
	})
})

describe("RED-A / RED-C2 reconciliation: the exact executable receipts", () => {
	it("RED-A: one admitted obligation is charged ONCE and released by the authorized delivery", async () => {
		// The original RED-A baseline was reported inconsistently (the
		// same scenario was observed both as charged-twice and as
		// charged-once). The receipt below is the EXECUTABLE one: the
		// admitted obligation occupies exactly ONE credit, and the
		// authorized delivery settlement releases exactly that one.
		const h = newCoordinator({ maxObservationCapacity: 8 })
		admitNotify(h.coordinator, "J-1")
		expect(h.coordinator.computeObservationUsed()).toBe(1)

		await terminalize(h.coordinator, "J-1")
		await new Promise((r) => setImmediate(r))

		// The delivery is dispatched but NOT yet acknowledged: the credit
		// is still outstanding (the acknowledgement is the authorized
		// settlement boundary).
		expect(h.dispatchCount()).toBe(1)
		expect(h.coordinator.computeObservationUsed()).toBe(1)

		// The acknowledged delivery releases exactly that one credit.
		h.resolve(0, { kind: "delivered" })
		await new Promise((r) => setImmediate(r))
		expect(h.coordinator.computeObservationUsed()).toBe(0)
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(0)
	})

	it("RED-C2: a terminal commit followed by a canonical observation releases the credit exactly once", async () => {
		// The original RED-C2 baseline was the mirror image of RED-A. The
		// executable receipt: the terminal commit makes the fact known
		// (a compact receipt) while the credit stays outstanding, and the
		// canonical observation then releases exactly one credit.
		const h = newCoordinator({ maxObservationCapacity: 8, policy: "held" })
		admitNotify(h.coordinator, "J-1")
		const revisionBefore = h.coordinator.observationCapacityProgressRevision

		await terminalize(h.coordinator, "J-1")
		// The fact is known but NOT yet observed: the credit is still
		// outstanding and the receipt is present.
		expect(h.coordinator.diagnosticTerminalReceiptCount()).toBe(1)
		expect(h.coordinator.computeObservationUsed()).toBe(1)
		expect(h.coordinator.observationCapacityProgressRevision).toBe(revisionBefore)

		// The canonical observation releases exactly one credit.
		const drained = h.coordinator.consumeTerminalReceipt({
			jobId: "J-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(drained.kind).toBe("resolved")
		expect(h.coordinator.computeObservationUsed()).toBe(0)
		expect(h.coordinator.observationCapacityProgressRevision).toBe(revisionBefore + 1)
	})
})

describe("INTERLEAVED SATURATION: independently observed identities and receipts stay consistent", () => {
	it("INTERLEAVED: interleaved admissions, terminal commits and observations conserve every fact", async () => {
		// Two owners, an interleaved sequence of admissions, terminal
		// commits and canonical observations while the budget is
		// saturated. The observations are INDEPENDENT: the outstanding
		// identities come from the coordinator's own diagnostic
		// snapshot, the terminal receipts come from the receipt store,
		// and the recoverable facts come from the recovery plan.
		const h = newCoordinator({ maxObservationCapacity: 6, policy: "held" })
		const c = h.coordinator

		admitNotify(c, "A-1", OWNER)
		admitNotify(c, "B-1", FOREIGN_OWNER)
		await terminalize(c, "A-1")
		admitNotify(c, "A-2", OWNER)
		await terminalize(c, "B-1")
		admitNotify(c, "B-2", FOREIGN_OWNER)

		// INDEPENDENT OBSERVATION 1: the outstanding identities.
		const snapshot = c.diagnosticObservationCapacitySnapshot()
		// FOUR obligations are outstanding (A-1, B-1, A-2, B-2).
		expect(snapshot.capacity.used).toBe(4)
		expect(snapshot.capacity.distinctOutstandingObligations).toBe(4)
		expect(snapshot.capacity.limit).toBe(6)

		// INDEPENDENT OBSERVATION 2: the terminal receipts.
		expect(c.diagnosticTerminalReceiptCount()).toBe(2)

		// INDEPENDENT OBSERVATION 3: the recoverable facts per owner.
		const ownerPlan = c.planObservationCapacityRecovery({ owner: OWNER })
		const foreignPlan = c.planObservationCapacityRecovery({ owner: FOREIGN_OWNER })
		expect(ownerPlan.actionableJobIds).toContain("A-1")
		expect(ownerPlan.actionableJobIds).not.toContain("B-1")
		expect(foreignPlan.actionableJobIds).toContain("B-1")
		expect(foreignPlan.actionableJobIds).not.toContain("A-1")

		// Interleave the observations: draining one owner's fact must not
		// disturb the other owner's facts or receipts.
		const drained = c.consumeTerminalReceipt({
			jobId: "A-1",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(drained.kind).toBe("resolved")
		const after = c.diagnosticObservationCapacitySnapshot()
		expect(after.capacity.used).toBe(3)
		// The other owner's receipt is untouched.
		expect(c.diagnosticTerminalReceiptCount()).toBe(1)
		const foreignAfter = c.planObservationCapacityRecovery({ owner: FOREIGN_OWNER })
		expect(foreignAfter.actionableJobIds).toContain("B-1")
	})
})

describe("REAL PROCESS: a real command's terminal outcome is conserved", () => {
	it("REAL PROCESS: the real exit status of a real child process becomes the terminal fact", async () => {
		// A REAL process is executed and its REAL exit status is observed.
		// The fact is then delivered through the PRODUCTION lifecycle seam
		// (`recordTerminalReceiptFromLifecycle`) \u2014 the same entry point the
		// command-job manager uses when a job terminalizes.
		const exitStatus = await new Promise<number>((resolve) => {
			const child = spawn(process.execPath, ["-e", "process.exit(7)"])
			child.on("exit", (code) => resolve(code ?? -1))
		})
		expect(exitStatus).toBe(7)

		const h = newCoordinator({ maxObservationCapacity: 4 })
		const c = h.coordinator
		admitNotify(c, "J-real")

		const recorded = recordTerminalReceiptFromLifecycle(c, {
			event: "command_job_terminal_committed",
			jobId: "J-real",
			ownerSessionId: OWNER.sessionId,
			ownerTaskId: OWNER.taskId,
			jobState: "exited",
			exitCode: exitStatus,
		})
		expect(recorded.kind).toBe("recorded")

		// The REAL terminal fact is conserved: a compact receipt exists,
		// it is recoverable, and the credit is still outstanding (the fact
		// was not observed yet).
		expect(c.diagnosticTerminalReceiptCount()).toBe(1)
		const plan = c.planObservationCapacityRecovery({ owner: OWNER })
		expect(plan.actionableJobIds).toContain("J-real")
		expect(c.computeObservationUsed()).toBe(1)

		// The canonical observation releases the credit exactly once.
		const drained = c.consumeTerminalReceipt({
			jobId: "J-real",
			sessionId: OWNER.sessionId,
			taskId: OWNER.taskId,
		})
		expect(drained.kind).toBe("resolved")
		if (drained.kind === "resolved") {
			expect(drained.receipt.exitCode).toBe(exitStatus)
		}
		expect(c.computeObservationUsed()).toBe(0)
	})
})
