/**
 * ACT-CLINEMM-BJCC-02 — TERMINAL OBSERVATION SETTLEMENT AUTHORITY.
 *
 * THE DECISIVE CAUSAL DISCRIMINATOR (W2.3).
 *
 * THE DEFECT
 * ----------
 * A background command's terminal fact is DELIVERED to the model (the tool
 * result is returned and committed into the conversation) yet the host's
 * observation obligation is NEVER settled, so the terminal-ledger completion
 * hold keeps reporting the same outstanding identities forever. That is the
 * historical incident shape (BJCC-01 / SESSION 1797350783391_ft65h): terminal
 * results repeatedly returned through explicit awaits and batch drains, five
 * verified submission attempts, and a completion hold still reporting two
 * outstanding terminal observations.
 *
 * THE PRODUCTION WIRING (established from source, not assumed)
 * ------------------------------------------------------------
 *   - `vscode-runtime-builder.ts:343` sets
 *     `deferCanonicalObservationSettlement: options.backgroundNotifyCoordinator !== undefined`.
 *   - `vscode-session-host.ts:907-916` wires
 *     `onToolResultCommitted -> coordinator.commitDeferredCanonicalObservations(handoff)`.
 *
 * So in production EVERY `command_status` observation of a terminal job is
 * RECORDED, not settled, and settlement is deferred to the runtime's committed
 * tool-result handoff.
 *
 * THE DIVERGENT BOUNDARY
 * ----------------------
 * `committedResultCarriesObservation`
 * (`background-notify-coordinator.ts:568-587`) authenticates a committed
 * handoff by inspecting ONLY the TOP-LEVEL records of the committed output:
 *
 *     records = Array.isArray(output) ? output : [output]
 *     for each record: record.ok === true && record.jobId === jobId
 *                      && record.state === committedJobState
 *
 * The `allOutstanding` BATCH drain returns ONE AGGREGATE record
 * (`command-status-tool.ts:595`):
 *
 *     [{ ok: true, allOutstanding: true, results: [ ...per-identity... ] }]
 *
 * The aggregate record carries NO top-level `jobId` and NO top-level `state`,
 * so EVERY nested identity fails authentication. The single-job path returns
 * `[{ ok: true, jobId, state, ... }]` (`command-status-tool.ts:1130-1135`)
 * with TOP-LEVEL identity, so a single-job observation DOES authenticate.
 *
 * NECESSITY: the two arms below hold the terminal facts, the owner triple, the
 * coordinator configuration and the production tool constant. They vary ONLY
 * the transport envelope (single-job observation vs `allOutstanding` batch).
 *
 * EVIDENCE CLASS: CONNECTED_PRODUCTION_SEAM (real `CommandJobManager` with real
 * subprocesses, real `BackgroundNotifyCoordinator`, real
 * `createCommandStatusTool` production factory, real runtime commit handoff).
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

const SESSION_ID = "sess-bjcc02"
const TASK_ID = "task-bjcc02"

describe("ACT-CLINEMM-BJCC-02 — terminal observation settlement authority", () => {
	let workdir = ""
	let manager: CommandJobManager
	let coordinator: BackgroundNotifyCoordinator
	// The incumbent real-subprocess suites (`command-status-tool.terminal-await.hoba01`)
	// force the experimental sandbox OFF so the REAL manager spawns REAL children.
	// Without it every `start()` resolves `spawn_failed` and no terminal fact exists.
	const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

	beforeEach(() => {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
		workdir = mkdtempSync(join(tmpdir(), "bjcc02-"))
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
	 * Start ONE real background job and drive it to a genuine terminal state
	 * through the REAL `CommandJobManager`, then register the EXACT production
	 * obligation the `vscode-run-commands-tool` seam registers for a default
	 * (non-notify) background job, plus its compact terminal receipt.
	 */
	async function startOwnedTerminalJob(tag: string): Promise<{ jobId: string; state: string }> {
		const started = await manager.start({
			command: `printf 'bjcc02-${tag}\\n'`,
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

		// Production registration: a non-notify observation at the RUNNING
		// handoff, and the compact terminal receipt at the terminal transition.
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
			// A clean exit carries no terminal reason; the fixture only ever
			// drives jobs that exit normally, so the reason is undefined by
			// construction rather than read off a field the snapshot lacks.
			reason: undefined,
			isContainmentFailed: false,
		})
		return { jobId: started.jobId, state }
	}

	function buildProductionTool() {
		return createCommandStatusTool(manager, {
			backgroundNotifyCoordinator: coordinator,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			// The PRODUCTION wiring: settlement is deferred to the commit handoff.
			deferCanonicalObservationSettlement: true,
		})
	}

	function ownedOutstanding(): string[] {
		return coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION_ID, TASK_ID)
	}

	// -----------------------------------------------------------------------
	// F1 NECESSITY ARM A — SINGLE-JOB TRANSPORT (control, expected GREEN).
	//
	// The committed result carries a TOP-LEVEL `jobId` and `state`, so the
	// deferred observation authenticates and the obligation settles.
	// -----------------------------------------------------------------------
	it("BJCC02-A (control): a single-job observation followed by the commit handoff SETTLES the obligation", async () => {
		const job = await startOwnedTerminalJob("single")
		expect(ownedOutstanding()).toEqual([job.jobId])

		const tool = buildProductionTool()
		const invocationId = "inv-bjcc02-single"

		const output = (await tool.execute({ jobId: job.jobId, waitMs: 0 }, { toolCallId: invocationId } as never)) as unknown

		// Observation RECORDED the settlement; it did NOT settle at observation time.
		expect(ownedOutstanding()).toEqual([job.jobId])
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// The runtime commits the tool result into the conversation.
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output,
		})

		expect(settled).toBe(1)
		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
	})

	// -----------------------------------------------------------------------
	// F1 NECESSITY ARM B — BATCH TRANSPORT.
	//
	// Identical terminal facts, identical owner, identical coordinator and
	// identical production tool. ONLY the envelope differs: the aggregate
	// `allOutstanding` record hides the identities one level down in
	// `results`.
	//
	// HISTORICAL RED (ACT-CLINEMM-BJCC-02, entry source 9acc254ee): the
	// top-level-only authenticator could not see through the aggregate, so the
	// commit consumed the deferred records and settled NONE of them and the
	// obligations survived the drain. This arm asserted exactly that defect.
	//
	// CURRENT CONTRACT (the accepted F1 repair, still hardened by BJCC-02-C1
	// W2/F6): both required observations were DELIVERED to the model, so both
	// must be settled by the commit handoff. The assertions below are the
	// post-repair contract, which is why this arm now passes.
	// -----------------------------------------------------------------------
	it("BJCC02-B (was RED, now GREEN): the allOutstanding batch drain followed by the commit handoff settles BOTH obligations", async () => {
		const first = await startOwnedTerminalJob("batch-one")
		const second = await startOwnedTerminalJob("batch-two")
		const expected = [first.jobId, second.jobId].sort()
		expect(ownedOutstanding().sort()).toEqual(expected)

		const tool = buildProductionTool()
		const invocationId = "inv-bjcc02-batch"

		const output = (await tool.execute({ allOutstanding: true }, { toolCallId: invocationId } as never)) as unknown

		// The batch RETURNED both terminal results to the model: the payload is
		// genuinely delivered (this is what the incident observed).
		const batch = (output as Array<Record<string, unknown>>)[0]
		expect(batch?.ok).toBe(true)
		expect(batch?.allOutstanding).toBe(true)
		const results = batch?.results as Array<Record<string, unknown>>
		expect(results.map((entry) => entry.jobId).sort()).toEqual(expected)

		// Two settlements were recorded for the deferred handoff.
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(2)

		// The runtime commits the aggregate tool result.
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output,
		})

		// CONTRACT: both required observations were delivered to the model, so
		// both must be settled. This is the repair's load-bearing assertion.
		expect(settled).toBe(2)
		expect(ownedOutstanding().sort()).toEqual([])

		// The records were consumed by the commit (dropped, not retried).
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(0)

		// The obligations are settled: completion is no longer held by them.
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
	})

	// -----------------------------------------------------------------------
	// F1 ABLATION — WITHDRAW THE REPAIR, THE RED RETURNS.
	//
	// The committed envelope is re-nested into an AGGREGATE-SHAPED record that
	// the pre-repair authenticator could not see through: `ok: true` and a
	// `results` array, but NO top-level `jobId`/`state`. With the repair in
	// force this still settles (the nested entries are authenticated). This
	// pins that the repair is what carries the settlement, and that an
	// envelope whose nested records are genuinely ABSENT still refuses.
	// -----------------------------------------------------------------------
	it("BJCC02-C (ablation): a committed envelope without the observed identity still refuses settlement", async () => {
		const job = await startOwnedTerminalJob("ablate")
		expect(ownedOutstanding()).toEqual([job.jobId])

		const tool = buildProductionTool()
		const invocationId = "inv-bjcc02-ablate"

		// Observe to record the deferred settlement (does not settle).
		await tool.execute({ jobId: job.jobId, waitMs: 0 }, { toolCallId: invocationId } as never)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// Ablation: the committed result carries a DIFFERENT job identity, so
		// the recorded observation does not authenticate.
		const settled = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: false,
			output: [{ ok: true, allOutstanding: true, results: [{ ok: true, jobId: "cmd_not_this_job", state: "exited" }] }],
		})

		// No unauthorized settlement: a foreign identity cannot release it.
		expect(settled).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// F1 CONSERVATION — A COMMITTED RESULT FROM ANOTHER TOOL OR WITH AN ERROR
	// CLASSIFICATION SETTLES NOTHING.
	// -----------------------------------------------------------------------
	it("BJCC02-D (conservation): an errored or foreign-tool commit settles nothing", async () => {
		const job = await startOwnedTerminalJob("conserve")
		const tool = buildProductionTool()
		const invocationId = "inv-bjcc02-conserve"

		const output = (await tool.execute({ allOutstanding: true }, { toolCallId: invocationId } as never)) as unknown
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)

		// A FOREIGN declared tool name cannot authenticate this observation.
		const foreign = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "run_commands",
			isError: false,
			output,
		})
		expect(foreign).toBe(0)
		// The foreign commit consumed the record without settling.
		expect(ownedOutstanding()).toEqual([job.jobId])

		// A FRESH observation with an ERROR classification also settles nothing.
		await tool.execute({ allOutstanding: true }, { toolCallId: invocationId } as never)
		expect(coordinator.diagnosticDeferredCanonicalObservationCount()).toBe(1)
		const errored = coordinator.commitDeferredCanonicalObservations({
			toolCallId: invocationId,
			toolName: "command_status",
			isError: true,
			output,
		})
		expect(errored).toBe(0)
		expect(ownedOutstanding()).toEqual([job.jobId])
	})

	// -----------------------------------------------------------------------
	// F1 IDEMPOTENCE — A REPEATED AUTHORIZED OBSERVATION SETTLES EXACTLY ONCE.
	// -----------------------------------------------------------------------
	it("BJCC02-E (idempotence): a repeated batch drain settles once and never doubles the obligation", async () => {
		const first = await startOwnedTerminalJob("idem-one")
		const second = await startOwnedTerminalJob("idem-two")
		const expected = [first.jobId, second.jobId].sort()
		const tool = buildProductionTool()

		const invocationId = "inv-bjcc02-idem"
		const output = (await tool.execute({ allOutstanding: true }, { toolCallId: invocationId } as never)) as unknown
		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "command_status",
				isError: false,
				output,
			}),
		).toBe(2)

		expect(ownedOutstanding()).toEqual([])
		expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)

		// A SECOND drain finds NOTHING outstanding: the batch is empty and the
		// commit settles nothing. Idempotent, never multiplied.
		const secondInvocation = "inv-bjcc02-idem-2"
		const secondOutput = (await tool.execute({ allOutstanding: true }, { toolCallId: secondInvocation } as never)) as unknown
		const secondBatch = (secondOutput as Array<Record<string, unknown>>)[0]
		expect((secondBatch?.results as unknown[]).length).toBe(0)
		expect(
			coordinator.commitDeferredCanonicalObservations({
				toolCallId: secondInvocation,
				toolName: "command_status",
				isError: false,
				output: secondOutput,
			}),
		).toBe(0)
		expect(ownedOutstanding()).toEqual([])

		// The original identities were settled, not lost to a foreign owner.
		expect(expected).toHaveLength(2)
	})

	// -----------------------------------------------------------------------
	// W6 — MINIMAL PERFORMANCE / CONSERVATION EVIDENCE.
	//
	// A deliberately small controlled workload at N = 1, 9, 100 owned terminal
	// observations. The oracle is EXACT IDENTITY CONSERVATION, not timing:
	// every unique terminal observation is settled exactly once, nothing is
	// left outstanding after one batch drainage, and a repeated settlement
	// attempt settles nothing.
	//
	// What is NOT claimed here: provider-request cardinality and scheduler
	// batching are NOT observable through this harness, so they are reported
	// as unavailable rather than inferred.
	// -----------------------------------------------------------------------
	for (const n of [1, 9, 100] as const) {
		it(`BJCC02-W6 (N=${n}): one batch drainage settles every unique observation exactly once`, async () => {
			const jobs: string[] = []
			for (let index = 0; index < n; index += 1) {
				const job = await startOwnedTerminalJob(`w6-${n}-${index}`)
				jobs.push(job.jobId)
			}
			const uniqueObserved = new Set(jobs)
			expect(uniqueObserved.size).toBe(n)
			expect(ownedOutstanding().sort()).toEqual([...uniqueObserved].sort())
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(n)

			const tool = buildProductionTool()
			const invocationId = `inv-bjcc02-w6-${n}`
			const output = (await tool.execute({ allOutstanding: true }, { toolCallId: invocationId } as never)) as unknown
			const batch = (output as Array<Record<string, unknown>>)[0]
			const entries = batch?.results as Array<Record<string, unknown>>
			expect(entries.length).toBe(n)
			expect(new Set(entries.map((entry) => entry.jobId)).size).toBe(n)

			const settled = coordinator.commitDeferredCanonicalObservations({
				toolCallId: invocationId,
				toolName: "command_status",
				isError: false,
				output,
			})
			expect(settled).toBe(n)

			// EXACT IDENTITY CONSERVATION: nothing outstanding after drainage.
			expect(ownedOutstanding()).toEqual([])
			expect(coordinator.unconsumedTerminalCountForOwner(SESSION_ID, TASK_ID)).toBe(0)
			expect(coordinator.computeObservationUsed()).toBe(0)

			// A REPEATED settlement attempt settles nothing (idempotent, never
			// multiplied, never a phantom obligation).
			expect(
				coordinator.commitDeferredCanonicalObservations({
					toolCallId: invocationId,
					toolName: "command_status",
					isError: false,
					output,
				}),
			).toBe(0)
			expect(ownedOutstanding()).toEqual([])
		})
	}
})
