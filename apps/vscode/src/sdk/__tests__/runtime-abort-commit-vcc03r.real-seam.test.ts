/**
 * ACT-CLINEMM-VCC-03R — RUNTIME ABORT / COMMIT BOUNDARY WITNESS (A02).
 *
 * TARGET A02: a real status-tool result is produced; the real runtime abort is
 * applied before the matching result is committed; the matching commit callback
 * is absent.
 *
 * WHAT IS REAL HERE (no authority is replaced by a mock)
 * -----------------------------------------------------
 *   - REAL `AgentRuntime` (sdk/packages/agents/src/agent-runtime.ts): the real
 *     run loop, real `executeToolCalls`/`executePreparedTool` dispatch, the real
 *     commit loop, and the real public `abort()`.
 *   - REAL `CommandJobManager` driving a REAL local subprocess.
 *   - REAL `BackgroundNotifyCoordinator` (real non-notify terminal obligation).
 *   - REAL `createCommandStatusTool` production factory wired exactly as
 *     production wires it (`deferCanonicalObservationSettlement: true`).
 *   - REAL `onToolResultCommitted` host hook -> REAL
 *     `coordinator.commitDeferredCanonicalObservations(handoff)`.
 *
 * The provider is a deterministic SCRIPTED model: a controlled stimulus for the
 * runtime seam, NOT live provider behaviour.
 *
 * THE ESTABLISHED CUT (established by source, then driven here)
 * ------------------------------------------------------------
 *   agent-runtime.ts:13708  `const output = await prepared.tool.execute(...)`
 *        => RESULT_PRODUCED (the real status result exists; its delegated
 *           observation is already registered).
 *   agent-runtime.ts:14034  `await this.notifyToolRuntimeOutcome(...)`
 *        => CUT_REACHED. A REAL awaited production boundary lying STRICTLY
 *           between result production and the matching commit. The runtime
 *           awaits the host's `onToolRuntimeOutcome` hook here, so abort is
 *           applied at a genuine suspension point of the incumbent scheduling.
 *           No `await`, timer or callback is injected to create the interleaving.
 *   agent-runtime.ts:7371   `const toolMessages = await this.executeToolCalls(...)`
 *        => the batch returns to the main loop.
 *   agent-runtime.ts:7374   `this.state.messages.push(toolMessage)` => MESSAGE_APPEND
 *   agent-runtime.ts:7398   `this.notifyToolResultCommitted(toolMessage)` => COMMIT_CALLBACK
 *
 * The hook observes without changing control flow: it is a production hook, it
 * calls only the incumbent public `abort()` authority, and when absent the
 * runtime behaves identically.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM_WITH_CONTROLLED_STIMULUS.
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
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

const SESSION_ID = "synthetic-vcc03r-session"
const TASK_ID = "synthetic-vcc03r-task"

/** Ordered observations. These labels describe the witness, not production events. */
type Phase = "RESULT_PRODUCED" | "CUT_REACHED" | "ABORT_REQUESTED" | "ABORT_APPLIED" | "COMMIT_CALLBACK" | "RUN_TERMINATED"

interface Arm {
	phases: Phase[]
	commitCallbacks: string[]
	callbacks: number
	appends: number
	runStatus: string
	abortAppliedAtCut: boolean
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
		// A later request means the run CONTINUED: it was not terminated at the cut.
		return (async function* () {
			yield { type: "text-delta" as const, text: "ack" }
			yield { type: "finish" as const, reason: "stop" as const }
		})()
	}
}

describe("ACT-CLINEMM-VCC-03R — runtime abort/commit boundary (A02)", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		// The incumbent real-subprocess suites force the experimental sandbox OFF
		// so the REAL manager spawns REAL children.
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "vcc03r-"))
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

	/** One REAL owned non-notify terminal observation (the production debt shape). */
	async function startOwnedTerminalJob(): Promise<string> {
		const started = await manager.start({
			command: `/bin/sh -c 'sleep 0.05; printf "vcc03r\\n"'`,
			cwd: workdir,
			waitBudgetMs: 0,
			executionDeadlineMs: 600_000,
		})
		await started.terminalPromise
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		if (recorded.kind !== "recorded") {
			throw new Error(`fixture requires the production non-notify debt, got ${recorded.kind}`)
		}
		return started.jobId
	}

	/** The REAL completion-barrier membership projection. */
	function barrierBlockers(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/**
	 * Drive ONE real run through the real runtime.
	 *
	 * The ONLY intentional semantic difference between the two arms is
	 * `applyAbortAtCut`. Job identity shape, scripted input, tool identity, owner
	 * and coordinator state shape are equivalent.
	 */
	async function driveArm(options: { jobId: string; toolCallId: string; applyAbortAtCut: boolean }): Promise<Arm> {
		const arm: Arm = {
			phases: [],
			commitCallbacks: [],
			callbacks: 0,
			appends: 0,
			runStatus: "unknown",
			abortAppliedAtCut: false,
		}

		// The REAL production factory, wired as production wires it.
		const tool = createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// vscode-runtime-builder.ts: set when `backgroundNotifyCoordinator !== undefined`.
			deferCanonicalObservationSettlement: true,
		})

		const model = new ScriptedStatusModel(options.toolCallId, options.jobId)

		const runtime = new AgentRuntime({
			model,
			tools: [tool],
			/**
			 * THE COMMIT CALLBACK COUNTER. This is the production hook the commit
			 * loop invokes at `agent-runtime.ts:7398`.
			 */
			onToolResultCommitted: (handoff) => {
				arm.callbacks += 1
				arm.commitCallbacks.push(handoff.toolCallId)
				arm.phases.push("COMMIT_CALLBACK")
				// Delegate to the INCUMBENT settlement authority — never re-implement it.
				return coordinator.commitDeferredCanonicalObservations(handoff)
			},
			hooks: {
				/**
				 * THE CUT. Production awaits this hook at `agent-runtime.ts:14034`,
				 * strictly after result production and strictly before the commit.
				 */
				onToolRuntimeOutcome: (ctx) => {
					if (ctx.toolCall.toolCallId !== options.toolCallId) return
					arm.phases.push("RESULT_PRODUCED", "CUT_REACHED")
					if (!options.applyAbortAtCut) return
					arm.phases.push("ABORT_REQUESTED")
					runtime.abort("vcc03r operator stop", "explicit_abort_request")
					// ABORT_APPLIED is read from the RUNTIME's own authority, not
					// from the fact that we called the method. `abort()` mutates
					// `state.lastError` SYNCHRONOUSLY at agent-runtime.ts:3022 and
					// aborts the controller at 3085; `state.status` only becomes
					// `aborted` later, in the loop's catch block (7591).
					arm.abortAppliedAtCut = typeof runtime.snapshot().lastError === "string"
					arm.phases.push("ABORT_APPLIED")
				},
			},
		})

		// Count real message appends through the runtime's real event stream.
		runtime.subscribe((event) => {
			if (event.type !== "message-added") return
			const message = (event as { message?: { role?: string; content?: unknown } }).message
			if (!message || message.role !== "tool") return
			const content = message.content
			if (!Array.isArray(content)) return
			for (const part of content) {
				const candidate = part as { type?: string; toolCallId?: string }
				if (candidate.type === "tool-result" && candidate.toolCallId === options.toolCallId) {
					arm.appends += 1
				}
			}
		})

		try {
			const result = await runtime.run("observe the owned terminal job")
			arm.runStatus = result.status
		} catch {
			// An aborted run may reject; the arm records the outcome, it does not
			// suppress it.
			arm.runStatus = runtime.snapshot().status
		} finally {
			arm.phases.push("RUN_TERMINATED")
		}
		return arm
	}

	// ---------------------------------------------------------------------
	// THE MATCHED WITNESS — one fixture, two arms, ONE varied condition.
	// ---------------------------------------------------------------------
	it("A02 matched witness (D3): the real abort is APPLIED at the post-production cut, yet the matching commit still executes exactly once", async () => {
		// ---------------- CONTROL ARM (A02c): no abort ----------------
		const controlJobId = await startOwnedTerminalJob()
		expect(barrierBlockers()).toEqual([controlJobId])

		const control = await driveArm({
			jobId: controlJobId,
			toolCallId: "synthetic-vcc03r-control",
			applyAbortAtCut: false,
		})

		// The control must REACH the commit. Without this, an empty treatment
		// arm proves nothing: the observer could simply be attached to the
		// wrong path.
		expect(control.phases).toContain("RESULT_PRODUCED")
		expect(control.phases).toContain("CUT_REACHED")
		expect(control.phases).not.toContain("ABORT_REQUESTED")
		expect(control.callbacks).toBe(1)
		expect(control.commitCallbacks).toEqual(["synthetic-vcc03r-control"])
		expect(control.appends).toBe(1)
		// Normal canonical settlement: the owned obligation was discharged.
		expect(barrierBlockers()).toEqual([])

		// ---------------- TREATMENT ARM (A02+): abort at the cut ------
		const treatmentJobId = await startOwnedTerminalJob()
		expect(barrierBlockers()).toEqual([treatmentJobId])

		const treatment = await driveArm({
			jobId: treatmentJobId,
			toolCallId: "synthetic-vcc03r-treatment",
			applyAbortAtCut: true,
		})

		// The real result WAS produced and the real cut WAS reached — the same
		// scheduling boundary as the control.
		expect(treatment.phases).toContain("RESULT_PRODUCED")
		expect(treatment.phases).toContain("CUT_REACHED")
		// ... and the REAL abort was requested and APPLIED at that boundary,
		// witnessed by the runtime's own authoritative state.
		expect(treatment.phases).toContain("ABORT_REQUESTED")
		expect(treatment.phases).toContain("ABORT_APPLIED")
		expect(treatment.abortAppliedAtCut).toBe(true)

		// THE A02 OBSERVATION (ACTUAL ORDERING).
		//
		// A02 predicted: abort applied before the matching commit => the matching
		// commit callback is ABSENT. The real runtime does NOT do that. The abort
		// is applied (the run terminates `aborted`), yet the matching commit
		// callback still fires EXACTLY ONCE, the message is appended, and the
		// owned obligation is settled by the normal production handoff.
		//
		// Structural cause (source, not inference): there is NO abort gate and no
		// `await` between `executeToolCalls` returning (7371) and
		// `notifyToolResultCommitted` (7398), and `executePreparedTool` converts
		// an aborted executor into an `isError` result (13764-13796) instead of
		// rejecting. `throwIfAborted()` is reached only at the TOP of the next
		// loop iteration (7081), i.e. strictly AFTER the commit.
		expect({
			commitCallbacks: treatment.commitCallbacks,
			callbacks: treatment.callbacks,
			appends: treatment.appends,
			barrier: barrierBlockers(),
			runStatus: treatment.runStatus,
		}).toEqual({
			commitCallbacks: ["synthetic-vcc03r-treatment"],
			callbacks: 1,
			appends: 1,
			barrier: [],
			runStatus: "aborted",
		})
	})
})
