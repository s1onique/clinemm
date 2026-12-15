/**
 * ACT-CLINEMM-BJCC-02-C1 — W2/F6: THE BATCH-ENVELOPE AUTHENTICATION CONTRACT.
 *
 * THE DEFECT THIS CORRECTS
 * ------------------------
 * The accepted BJCC-02 F1 repair taught `committedResultCarriesObservation` to
 * see PER-IDENTITY OBSERVATIONS nested in the `allOutstanding` aggregate. It
 * did so by treating "any successful record that has an array `results`" as a
 * batch and RECURSING into it. That accepted the supported transport on the
 * authority of a field name, at ANY depth:
 *
 *   - a decorative `results` array on an unrelated successful record,
 *   - an envelope with the WRONG (or absent) batch discriminator,
 *   - an aggregate nested inside an aggregate,
 *
 * could each authenticate an observation the transport never delivered in the
 * supported shape — i.e. settle a real obligation on evidence that is not the
 * canonical delivery.
 *
 * THE CONTRACT (repaired)
 * -----------------------
 *   1. the outer record is SUCCESSFUL (`ok === true`);
 *   2. the ACTUAL batch discriminator is present (`allOutstanding === true`);
 *   3. `results` is an ARRAY;
 *   4. every nested entry is authenticated by the INCUMBENT identity/state
 *      predicate (`ok === true` + exact `jobId` + exact `state`);
 *   5. ONLY that one nesting level is accepted — an aggregate inside an
 *      aggregate is not a canonical observation.
 *
 * No new public schema or protocol field is introduced: the discriminator and
 * the record shape are the ones `command-status-tool.ts` already emits.
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM for the valid single-job and valid
 * batch arms (real `CommandJobManager` with a real subprocess, real
 * `BackgroundNotifyCoordinator`, real `createCommandStatusTool` production
 * factory). The remaining arms vary ONLY the committed envelope, because the
 * envelope IS the possession under test; the terminal facts, the owner triple,
 * the coordinator and the tool are held constant.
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

const SESSION_ID = "sess-bjcc02c1-envelope"
const TASK_ID = "task-bjcc02c1-envelope"

describe("ACT-CLINEMM-BJCC-02-C1 / W2 — batch-envelope authentication", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "bjcc02c1-envelope-"))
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

	async function startOwnedTerminalJob(tag: string): Promise<{ jobId: string; state: string }> {
		const started = await manager.start({
			command: `printf 'bjcc02c1-envelope-${tag}\\n'`,
			cwd: workdir,
			waitBudgetMs: 5_000,
			executionDeadlineMs: 10_000,
		})
		await started.terminalPromise
		const status = await manager.status({ jobId: started.jobId, waitMs: 0 })
		if (!status.ok) throw new Error(`fixture requires a readable terminal snapshot for ${started.jobId}`)
		const state = status.snapshot.state
		if (state === "running" || state === "containment_failed") {
			throw new Error(`fixture requires a settled terminal state, got ${state}`)
		}
		const recorded = coordinator.recordNonNotifyTerminalObservation({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
		})
		expect(recorded.kind).toBe("recorded")
		coordinator.recordTerminalReceipt({
			jobId: started.jobId,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			terminalState: state as never,
			exitCode: status.snapshot.exitCode,
			reason: undefined,
			isContainmentFailed: false,
		})
		return { jobId: started.jobId, state }
	}

	function buildProductionTool() {
		return createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			deferCanonicalObservationSettlement: true,
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	/** Record one deferred observation through the REAL production tool. */
	async function observeThroughProductionTool(input: Record<string, unknown>, invocationId: string): Promise<unknown> {
		const tool = buildProductionTool()
		return (await tool.execute(input, { toolCallId: invocationId } as never)) as unknown
	}

	// -----------------------------------------------------------------------
	// (1) VALID SINGLE-JOB RESULT — unchanged behaviour.
	// -----------------------------------------------------------------------
	it("W2-1: a valid single-job committed result still settles", async () => {
		const job = await startOwnedTerminalJob("single")
		const invocationId = "inv-w2-single"
		const output = await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(1)
		expect(ownedOutstanding()).toEqual([])
	})

	// -----------------------------------------------------------------------
	// (2) VALID BATCH RESULT — the supported aggregate transport.
	// -----------------------------------------------------------------------
	it("W2-2: a valid allOutstanding batch result still settles", async () => {
		const first = await startOwnedTerminalJob("batch-one")
		const second = await startOwnedTerminalJob("batch-two")
		const expected = [first.jobId, second.jobId].sort()
		const invocationId = "inv-w2-batch"
		const output = await observeThroughProductionTool({ allOutstanding: true }, invocationId)
		const aggregate = (output as Array<Record<string, unknown>>)[0]
		expect(aggregate?.ok).toBe(true)
		expect(aggregate?.allOutstanding).toBe(true)

		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(2)
		expect(ownedOutstanding().sort()).toEqual([])
		expect(expected).toHaveLength(2)
	})

	// -----------------------------------------------------------------------
	// (3) MISSING BATCH DISCRIMINATOR.
	//
	// A successful record carrying a `results` array but NO `allOutstanding`
	// discriminator is not the supported transport. The predecessor accepted
	// it (recursion on `results`); this contract refuses it.
	// -----------------------------------------------------------------------
	it("W2-3: a successful record with `results` but NO batch discriminator settles nothing", async () => {
		const job = await startOwnedTerminalJob("no-discriminator")
		const invocationId = "inv-w2-no-discriminator"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const committed = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [{ ok: true, results: [{ ok: true, jobId: job.jobId, state: job.state }] }],
		})

		expect(committed).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// (4) FALSE BATCH DISCRIMINATOR.
	// -----------------------------------------------------------------------
	it("W2-4: a record with a FALSE batch discriminator settles nothing", async () => {
		const job = await startOwnedTerminalJob("false-discriminator")
		const invocationId = "inv-w2-false-discriminator"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const committed = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [{ ok: true, allOutstanding: false, results: [{ ok: true, jobId: job.jobId, state: job.state }] }],
		})

		expect(committed).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// (5) NESTED AGGREGATE INSIDE AN AGGREGATE.
	//
	// Only ONE nesting level is the supported transport. The predecessor's
	// recursion walked arbitrary depth.
	// -----------------------------------------------------------------------
	it("W2-5: an aggregate nested inside an aggregate settles nothing", async () => {
		const job = await startOwnedTerminalJob("nested-aggregate")
		const invocationId = "inv-w2-nested-aggregate"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const committed = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [
				{
					ok: true,
					allOutstanding: true,
					results: [{ ok: true, allOutstanding: true, results: [{ ok: true, jobId: job.jobId, state: job.state }] }],
				},
			],
		})

		expect(committed).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// (6) WRONG JOB IDENTITY.
	// -----------------------------------------------------------------------
	it("W2-6: a batch carrying a DIFFERENT job identity settles nothing", async () => {
		const job = await startOwnedTerminalJob("wrong-identity")
		const invocationId = "inv-w2-wrong-identity"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const committed = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [{ ok: true, allOutstanding: true, results: [{ ok: true, jobId: "cmd_not_this_job", state: job.state }] }],
		})

		expect(committed).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// (7) WRONG TERMINAL STATE.
	// -----------------------------------------------------------------------
	it("W2-7: a batch reporting a DIFFERENT terminal state settles nothing", async () => {
		const job = await startOwnedTerminalJob("wrong-state")
		const invocationId = "inv-w2-wrong-state"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const committed = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [{ ok: true, allOutstanding: true, results: [{ ok: true, jobId: job.jobId, state: "running" }] }],
		})

		expect(committed).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// (8) FAILED NESTED RECORD (and a failed OUTER record).
	// -----------------------------------------------------------------------
	it("W2-8: a FAILED nested record (or failed outer record) settles nothing", async () => {
		const job = await startOwnedTerminalJob("failed-nested")
		const invocationId = "inv-w2-failed-nested"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const failedNested = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [
				{
					ok: true,
					allOutstanding: true,
					results: [{ ok: false, jobId: job.jobId, state: job.state, error: "observation_interrupted" }],
				},
			],
		})
		expect(failedNested).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])

		// A FRESH observation, then an envelope whose OUTER record is unsuccessful.
		const secondInvocation = "inv-w2-failed-outer"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, secondInvocation)
		const failedOuter = coordinator.commitDeferredCanonicalObservations({
			toolCallId: secondInvocation,
			toolName: "command_status",
			isError: false,
			output: [{ ok: false, allOutstanding: true, results: [{ ok: true, jobId: job.jobId, state: job.state }] }],
		})
		expect(failedOuter).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// (9) MIXED VALID AND INVALID NESTED RECORDS.
	//
	// The valid entry IS the canonical delivery for this identity, so it
	// authenticates; an invalid sibling authenticates nothing on its own.
	// -----------------------------------------------------------------------
	it("W2-9: a mixed batch authenticates ONLY its valid entry", async () => {
		const job = await startOwnedTerminalJob("mixed")
		const invocationId = "inv-w2-mixed"
		await observeThroughProductionTool({ jobId: job.jobId, waitMs: 0 }, invocationId)

		const committed = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [
				{
					ok: true,
					allOutstanding: true,
					results: [
						{ ok: false, jobId: "cmd_foreign", error: "observation_interrupted" },
						{ ok: true, jobId: job.jobId, state: job.state },
					],
				},
			],
		})

		expect(committed).toBe(1)
		expect(ownedOutstanding()).toEqual([])
	})

	// -----------------------------------------------------------------------
	// (10) REPEATED COMMITTED-RESULT HANDOFF.
	// -----------------------------------------------------------------------
	it("W2-10: a repeated committed-result handoff settles nothing more", async () => {
		const job = await startOwnedTerminalJob("repeat")
		const invocationId = "inv-w2-repeat"
		const output = await observeThroughProductionTool({ allOutstanding: true }, invocationId)

		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(1)
		expect(ownedOutstanding()).toEqual([])

		// The SAME handoff, committed twice: nothing left to consume, so nothing
		// is settled a second time.
		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(0)
		expect(ownedOutstanding()).toEqual([])
		expect(job.jobId.length).toBeGreaterThan(0)
	})

	// -----------------------------------------------------------------------
	// (11) FOREIGN TOOL OR ERRORED HANDOFF — the incumbent tool-call and
	// ownership authentication, unchanged by the envelope repair.
	// -----------------------------------------------------------------------
	it("W2-11: a foreign-tool or errored handoff settles nothing", async () => {
		const job = await startOwnedTerminalJob("foreign-tool")
		const invocationId = "inv-w2-foreign-tool"
		const output = await observeThroughProductionTool({ allOutstanding: true }, invocationId)

		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "run_commands",
				isError: false,
				output,
			}),
		).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])

		const erroredInvocation = "inv-w2-errored"
		const erroredOutput = await observeThroughProductionTool({ allOutstanding: true }, erroredInvocation)
		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: erroredInvocation,
				toolName: "command_status",
				isError: true,
				output: erroredOutput,
			}),
		).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})
})
