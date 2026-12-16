/**
 * ACT-CLINEMM-VCC-01 — COMPLETION CONVERGENCE: REPRODUCTION + CAUSAL DISCRIMINATION.
 *
 * INCIDENT: manual-incident-mxqe9rhx-1-96uosr (2026-12-16).
 *   - completion attempt 17:17:14.119Z held with exactly ONE owned unconsumed
 *     terminal job, ZERO unresolved containment failures, ZERO active notify;
 *   - observation-capacity snapshot: nonNotifyObservations = 1, attached
 *     reservations = 1, heldTerminalResults = 0, primaryReceipts = 0, i.e. the
 *     single outstanding obligation is a NON-NOTIFY terminal observation;
 *   - nine `terminal_observation_deferred` records, phase = `registered`,
 *     resolution = `canonical_status_observed`, nine DISTINCT invocation ids;
 *   - ZERO `terminal_observation_commitment` records — although the same
 *     `captureTerminalObservationDiagnostic` channel demonstrably recorded the
 *     registrations, so the capture was ON;
 *   - trace: `run_abort_requested` + `run_terminated` after 95 completed tool
 *     calls (produced), and the report's "denied command execution".
 *
 * THE SEAM UNDER TEST (real, undisputed authorities — no mock replacement)
 * -----------------------------------------------------------------------
 *   REAL `CommandJobManager` (real subprocess)
 *     -> REAL non-notify terminal observation debt at the RUNNING handoff
 *     -> REAL `createCommandStatusTool` production factory with the PRODUCTION
 *        wiring `deferCanonicalObservationSettlement: true`
 *        (`vscode-runtime-builder.ts` sets it exactly on
 *         `backgroundNotifyCoordinator !== undefined`)
 *     -> the REAL settlement boundary `coordinator.recordDeferredCanonicalObservation`
 *     -> the REAL committed-tool-result handoff
 *        `coordinator.commitDeferredCanonicalObservations(handoff)`
 *        (`vscode-session-host.ts:1096` -> `agent-runtime.ts:7398`
 *         `notifyToolResultCommitted`, invoked ONLY inside the
 *         `state.messages.push(toolMessage)` commit loop)
 *     -> the REAL completion-barrier membership provider
 *        `coordinator.unconsumedOwnedTerminalJobIdsForOwner` (the exact
 *        projection the barrier's BCB/C10 conjunct consults).
 *
 * THE ESTABLISHED MECHANISM
 * -------------------------
 * `command_status` does NOT settle at observation time when the deferral is
 * wired: it only RECORDS, keyed by `deferralRoot ?? toolCallId`. Settlement
 * happens in exactly ONE other place — the committed handoff. The runtime
 * invokes that handoff only in the commit loop, which an aborted / terminated
 * run never reaches. For a NON-NOTIFY observation there is no notification
 * fallback, so a registration whose commit never arrives has NO legal
 * discharge path at all.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (deterministic test, synthetic job
 * command + synthetic scheduler). This is NOT live incident evidence.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator, legacyConsumeTerminalPolicy } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import { createCommandStatusTool } from "@/sdk/command-status-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
		info: vi.fn(),
	},
}))

const SESSION_ID = "1797441046122_iq9lx"
const TASK_ID = "1797441046122_iq9lx"

/** The exact handoff facts `agent-runtime.ts:notifyToolResultCommitted` emits. */
interface Handoff {
	toolCallId: string
	toolName: string
	isError: boolean
	output: unknown
}

describe("ACT-CLINEMM-VCC-01 — completion convergence at the real production seam", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		// The incumbent real-subprocess suites force the experimental sandbox OFF
		// so the REAL manager spawns REAL children.
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "vcc01-"))
		manager = new CommandJobManager()
		coordinator = new BackgroundNotifyCoordinator({
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
			discardQueuedWake: () => ({ kind: "not_found" as const, jobId: "" }),
			now: () => Date.now(),
			consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		})
	})

	afterEach(async () => {
		try {
			coordinator.dispose()
		} catch {
			// disposing an already-disposed coordinator must not mask assertions
		}
		try {
			await manager.dispose()
		} catch {
			// best effort
		}
		if (workdir.length > 0) rmSync(workdir, { recursive: true, force: true })
		if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
		else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	})

	/**
	 * Start ONE real background job that reaches a genuine terminal state, and
	 * register the EXACT production non-notify debt the
	 * `vscode-run-commands-tool` seam registers at the RUNNING handoff.
	 */
	async function startOwnedTerminalJob(tag: string): Promise<{ jobId: string }> {
		const started = await manager.start({
			command: `/bin/sh -c 'sleep 0.05; printf "vcc01-${tag}\\n"'`,
			cwd: workdir,
			waitBudgetMs: 0,
			executionDeadlineMs: 600_000,
		})
		await started.terminalPromise
		const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error(`fixture requires a terminal snapshot for ${started.jobId}`)
		if (status.snapshot.state === "running") {
			throw new Error("fixture requires a settled terminal state")
		}
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		if (recorded.kind !== "recorded") {
			throw new Error(`fixture requires the production non-notify debt, got ${recorded.kind}`)
		}
		return { jobId: started.jobId }
	}

	/** The REAL completion-barrier membership projection. */
	function barrierBlockers(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/** The REAL production factory, wired as production wires it. */
	function productionTool() {
		return createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// vscode-runtime-builder.ts: `backgroundNotifyCoordinator !== undefined`.
			deferCanonicalObservationSettlement: true,
		})
	}

	/** The REAL committed-tool-result handoff, exactly as the runtime emits it. */
	function committedHandoff(tool: { name: string }, toolCallId: string, output: unknown): Handoff {
		return { toolCallId, toolName: tool.name, isError: false, output }
	}

	// ---------------------------------------------------------------------
	// R02 — SAFE POSITIVE CONTROL
	// ---------------------------------------------------------------------
	it("R02 control: the committed handoff discharges exactly one non-notify obligation and the barrier releases", async () => {
		const { jobId } = await startOwnedTerminalJob("control")
		expect(barrierBlockers()).toEqual([jobId])

		const tool = productionTool()
		const toolCallId = "chatcmpl-tool-vcc01-control"
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as unknown[]

		// Observation alone must NOT settle: it only records.
		expect(barrierBlockers()).toEqual([jobId])

		const settled = coordinator.commitDeferredCanonicalObservations(committedHandoff(tool, toolCallId, output))

		expect(settled).toBe(1)
		expect(barrierBlockers()).toEqual([])
	})

	// ---------------------------------------------------------------------
	// R01 — CANDIDATE INCIDENT REPLAY (the RED)
	// ---------------------------------------------------------------------
	it("R01 RED: a registration whose committed handoff never arrives leaves the exact jobId blocking completion", async () => {
		const { jobId } = await startOwnedTerminalJob("incident")

		const tool = productionTool()
		const toolCallId = "chatcmpl-tool-8de6c60b74e012d0"
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as unknown[]

		// The terminal fact WAS observed and the obligation WAS registered.
		expect(output.length).toBeGreaterThan(0)
		expect(barrierBlockers()).toEqual([jobId])

		// THE ABORTED-RUN CONDITION: the runtime produced the tool result
		// (`tool_finish`) but never reached `state.messages.push` +
		// `notifyToolResultCommitted`, so NO handoff is ever emitted for this
		// invocation id. Every other production precondition is satisfied:
		//   - zero unresolved containment failures,
		//   - zero active notify for this job,
		//   - the owner triple resolves,
		//   - the observation was registered against this very identity.
		expect(coordinator.hasActiveNotify(jobId)).toBe(false)

		// The hold's OWN prescribed transport is a further canonical observation.
		// Re-observing is legal and registers again — but the obligation keeps
		// blocking until a commit for THAT invocation arrives, and a terminated
		// run produces no such turn.
		await tool.execute({ jobId, waitMs: 0 }, { toolCallId: "chatcmpl-tool-vcc01-second" } as never)

		// R01 ASSERTION (the violated contract): after satisfying every required
		// precondition, the owned observation is STILL outstanding and it is
		// EXACTLY this jobId that blocks completion.
		expect(barrierBlockers()).toEqual([jobId])
	})

	// ---------------------------------------------------------------------
	// NECESSITY ABLATION (matched pair, one condition varied)
	// ---------------------------------------------------------------------
	it("necessity: delivering the very same handoff is the only difference between the stranded and the settled arm", async () => {
		const { jobId } = await startOwnedTerminalJob("ablation")
		const tool = productionTool()
		const toolCallId = "chatcmpl-tool-vcc01-ablation"
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as unknown[]

		// Failing arm (identical to R01 up to here).
		expect(barrierBlockers()).toEqual([jobId])

		// Matched passing arm: ONLY the committed handoff is supplied.
		const settled = coordinator.commitDeferredCanonicalObservations(committedHandoff(tool, toolCallId, output))
		expect(settled).toBe(1)
		expect(barrierBlockers()).toEqual([])
	})

	// ---------------------------------------------------------------------
	// R03 — GENUINE BLOCKER CONTROLS
	// ---------------------------------------------------------------------
	it("R03a foreign/stale identity: a mismatched committed result settles nothing and consumes nothing", async () => {
		const { jobId } = await startOwnedTerminalJob("foreign")
		const tool = productionTool()
		const toolCallId = "chatcmpl-tool-vcc01-foreign"
		await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)

		// A FOREIGN owner cannot see this obligation at all.
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner("someone-else", "someone-else")).toEqual([])

		// A committed result naming a DIFFERENT job authenticates nothing.
		const settledWrong = coordinator.commitDeferredCanonicalObservations({
			toolCallId,
			toolName: tool.name,
			isError: false,
			output: [{ ok: true, jobId: "cmd_not_this_job", state: "exited" }],
		})
		expect(settledWrong).toBe(0)

		// The genuine obligation is untouched, never silently converted to success.
		expect(barrierBlockers()).toEqual([jobId])
	})

	it("R03b error classification: an ERROR-classified committed result settles nothing", async () => {
		const { jobId } = await startOwnedTerminalJob("errored")
		const tool = productionTool()
		const toolCallId = "chatcmpl-tool-vcc01-errored"
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as unknown[]

		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId,
			toolName: tool.name,
			isError: true,
			output,
		})
		expect(settled).toBe(0)
		expect(barrierBlockers()).toEqual([jobId])
	})

	// ---------------------------------------------------------------------
	// R04 — CONTINUATION CHARACTERIZATION (bounded, source-supported slice)
	// ---------------------------------------------------------------------
	it("R04: repeated observations without a committed handoff make no progress; settlement clears the blocker", async () => {
		const { jobId } = await startOwnedTerminalJob("continuation")
		const tool = productionTool()

		for (const id of ["a", "b", "c"]) {
			await tool.execute({ jobId, waitMs: 0 }, { toolCallId: `chatcmpl-tool-vcc01-${id}` } as never)
			expect(barrierBlockers()).toEqual([jobId])
		}

		const toolCallId = "chatcmpl-tool-vcc01-final"
		const output = (await tool.execute({ jobId, waitMs: 0 }, { toolCallId } as never)) as unknown[]
		expect(coordinator.commitDeferredCanonicalObservations(committedHandoff(tool, toolCallId, output))).toBe(1)
		expect(barrierBlockers()).toEqual([])
	})

	// ---------------------------------------------------------------------
	// PRIMARY CAUSAL DISCRIMINATOR — the missing terminal RECEIPT
	// ---------------------------------------------------------------------
	/**
	 * The incident snapshot records `nonNotifyObservations: 1` together with
	 * `primaryReceipts: 0` and `secondaryReceipts: 0`.
	 *
	 * `pendingNonNotifyDeliveriesForOwner` is the ONLY producer of the facts
	 * the HOJO-01 host-owned delivery fallback can carry, and it begins
	 * `if (!receipt) continue`. So with no receipt the fallback is
	 * STRUCTURALLY unavailable: it can never emit, never claim, and therefore
	 * can never reach `settleDeliveredNonNotifyObservations`.
	 *
	 * That leaves the committed `command_status` handoff as the sole remaining
	 * discharge — and an aborted/terminated run never produces it.
	 *
	 * The two arms below hold the owner, the job, the terminal state and the
	 * registered observation fixed and vary ONLY the receipt.
	 */
	it("primary discriminator: with no terminal receipt the HOJO-01 fallback cannot deliver, while the obligation still blocks completion", async () => {
		const { jobId } = await startOwnedTerminalJob("no-receipt")

		// The obligation exists and blocks the barrier.
		expect(barrierBlockers()).toEqual([jobId])

		// Failing arm — NO receipt (the incident's `primaryReceipts: 0`).
		expect(coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)).toEqual([])

		// Matched passing arm — ONLY the receipt is added.
		const recorded = coordinator.recordTerminalReceipt({
			jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			terminalState: "exited",
			exitCode: 0,
			reason: undefined,
			isContainmentFailed: false,
		})
		expect(recorded.kind).toBe("recorded")

		// The fallback can now emit the fact. Before the receipt it could not.
		const pending = coordinator.pendingNonNotifyDeliveriesForOwner(SESSION_ID, TASK_ID)
		expect(pending.map((fact) => fact.jobId)).toEqual([jobId])

		// And the obligation is still outstanding until one of the two legal
		// discharge transports actually runs.
		expect(barrierBlockers()).toEqual([jobId])
	})
})
