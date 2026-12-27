/**
 * ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01
 * W1 — manager witness integrity.
 *
 * W1a: necessity discriminators. The OLD C4-C1 arrangement is reconstructed inside an
 *      in-test disposable fixture and probed for: missing owner provenance (Q1), empty
 *      payloads (Q2) and a receipt that is absent/consumed before the foreign read (Q3).
 * W1b: the additive corrected direct panel, keys M01..M06.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. A GENUINE `CommandJobManager` is driven through its
 * DOCUMENTED constructor lifecycle callback (`onCommandJobLifecycle`), its documented
 * test-only `spawnFactory` supervisor seam and the admitted `sandboxBackendResolver`
 * fixture DI seam (the same DI seam as `command-job-manager.sandbox-integration.test.ts`).
 * No real OS process is created — the fixture supervisor never spawns — and the sandbox
 * policy is NOT disabled. NATIVE_ENFORCEMENT=NOT_EXECUTED; nothing here is a LIVE or
 * native-enforcement claim. The historical C4-C1 witness is preserved unchanged.
 */
import { appendFileSync, mkdirSync } from "node:fs"
import { join } from "node:path"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "./background-notify-coordinator"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	// The sandbox is NOT disabled: the fixture backend below is the admitted DI seam.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "seatbelt"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

/**
 * Optional row sink for the W4 executable correspondence: ONE JSON object per line.
 * Hermetic by default — with `AA0532C4C2_W1_ROWS_DIR` unset nothing is written.
 */
const ROWS_DIR = process.env.AA0532C4C2_W1_ROWS_DIR
function emitRow(row: Record<string, unknown>): void {
	if (!ROWS_DIR) return
	mkdirSync(ROWS_DIR, { recursive: true })
	appendFileSync(join(ROWS_DIR, "rows-manager-integrity.jsonl"), `${JSON.stringify(row)}\n`)
}

const SESSION = "session-aa0532c4c2"
const TASK = "task-aa0532c4c2"
const FOREIGN_SESSION = "session-aa0532c4c2-foreign"
const FOREIGN_TASK = "task-aa0532c4c2-foreign"

let supervisorPid = 530000

interface FixtureSupervisor {
	readonly process: SupervisableShellProcess
	readonly pid: number
	readonly pgid: number
}

/** In-test fixture supervisor: NO OS process is ever created. `terminateTree` resolves
 * the exit promise, so the manager runs its NORMAL terminal transition. */
function fixtureSupervisor(payload: { stdoutText: string; stderrText: string }): FixtureSupervisor {
	const pid = ++supervisorPid
	const pgid = ++supervisorPid
	let resolveExit: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = resolve
	})
	const proc = Object.freeze({
		exit: exitPromise,
		pid,
		pgid,
		killTree: async () => {},
		terminateTree: async () => {
			resolveExit({ exitCode: 0, signal: null })
			return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
		},
		stdoutSnapshot: () => ({ text: payload.stdoutText, totalChars: payload.stdoutText.length, dropped: false }),
		stderrSnapshot: () => ({ text: payload.stderrText, totalChars: payload.stderrText.length, dropped: false }),
	}) as unknown as SupervisableShellProcess
	return { process: proc, pid, pgid }
}

/** In-test FIXTURE sandbox backend injected through the documented DI seam. It performs
 * NO containment of its own and never launches anything: the supervisor is the fixture
 * above. It exists only so the manager's prepare() path is satisfied without touching the
 * real Seatbelt substrate. */
const fixtureBackend: SandboxBackend = {
	id: "aa0532c4c2-fixture-backend",
	async isAvailable() {
		return true
	},
	async prepare(input: { capability: CommandCapability; command: CommandInvocation }): Promise<SandboxPreparedInvocation> {
		return {
			executable: input.command.executable,
			args: [...input.command.args],
			cwd: input.command.cwd,
			env: { ...input.command.env },
			...(input.command.input !== undefined ? { input: input.command.input } : {}),
			envSemantics: "complete",
			backendId: "aa0532c4c2-fixture-backend",
			cleanup: async () => {},
		}
	},
}

function makeCoordinator(): BackgroundNotifyCoordinator {
	return new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
		enqueueTerminalWake: () => Promise.resolve({ kind: "delivered" as const }),
		discardQueuedWake: ({ jobId }) => ({ kind: "not_found" as const, jobId }),
		consumeTerminalAuthority: legacyConsumeTerminalPolicy,
		now: () => Date.now(),
	})
}

interface LifecycleEvent {
	event: string
	jobId: string
	ownerSessionId?: string | undefined
	ownerTaskId?: string | null | undefined
	jobState: string
	exitCode?: number | null
	signal?: string | null
}

type StartContext = Parameters<CommandJobManager["start"]>[1]

/** The lawful invoking-session context the runtime stamps on a real start. */
const OWNER_CONTEXT = {
	sessionId: SESSION,
	agentId: "aa0532c4c2",
	iteration: 1,
} as unknown as StartContext

interface PanelManagerInput {
	coordinator: BackgroundNotifyCoordinator
	payloads: ReadonlyArray<{ stdoutText: string; stderrText: string }>
	/**
	 * `true` reproduces the OLD C4-C1 arrangement verbatim: the start carries NO owner
	 * context and the lifecycle recorder patches the absent identifiers with constants
	 * (`ownerSessionId ?? SESSION`, `ownerTaskId ?? TASK`) before recording a receipt.
	 * `false` is the corrected panel: the raw event is recorded, and the owner must come
	 * from the actual start context plus the incumbent task marker.
	 */
	patchOwnerWithConstants: boolean
	maxTerminalJobs: number
}

interface PanelManager {
	readonly manager: CommandJobManager
	readonly events: LifecycleEvent[]
	launches: () => number
}

/** Builds the genuine manager with the DOCUMENTED constructor lifecycle callback. */
function makePanelManager(input: PanelManagerInput): PanelManager {
	const events: LifecycleEvent[] = []
	let launches = 0
	const manager = new CommandJobManager({
		maxTerminalJobs: input.maxTerminalJobs,
		maxWaitBudgetMs: 50,
		spawnFactory: () => {
			const payload = input.payloads[Math.min(launches, input.payloads.length - 1)] ?? {
				stdoutText: "",
				stderrText: "",
			}
			launches += 1
			return fixtureSupervisor(payload).process
		},
		sandboxBackendResolver: async () => fixtureBackend,
		experimentalSandboxWorkspaceRoots: [process.cwd()],
		onCommandJobLifecycle: (event) => {
			const e = event as unknown as LifecycleEvent
			events.push(e)
			recordTerminalReceiptFromLifecycle(
				input.coordinator,
				input.patchOwnerWithConstants
					? { ...e, ownerSessionId: e.ownerSessionId ?? SESSION, ownerTaskId: e.ownerTaskId ?? TASK }
					: e,
			)
		},
	})
	return { manager, events, launches: () => launches }
}

type StatusPayload = Record<string, unknown>

async function readViaStatusTool(
	manager: CommandJobManager,
	coordinator: BackgroundNotifyCoordinator,
	jobId: string,
	invokingSessionId: string,
): Promise<StatusPayload> {
	const tool = createCommandStatusTool(manager, {
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => ({ sessionId: SESSION, taskId: TASK }),
	})
	const result = (await tool.execute(
		{ jobId, waitMs: 0 },
		{ sessionId: invokingSessionId, agentId: "aa0532c4c2", iteration: 1 },
	)) as Array<Record<string, unknown>>
	expect(result.length).toBe(1)
	return result[0] as StatusPayload
}

const START = (command: string) => ({
	command,
	cwd: process.cwd(),
	waitBudgetMs: 25,
	executionDeadlineMs: 30_000,
})

describe("AA-05-32-C4-C2 W1a necessity discriminators (OLD C4-C1 arrangement, SYNTHETIC_REAL)", () => {
	it("DQ1: the old arrangement's manager event carries NO owner provenance and the patch supplies it", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [{ stdoutText: "DQ1-OUT", stderrText: "DQ1-ERR" }],
			patchOwnerWithConstants: true,
			maxTerminalJobs: 4,
		})
		// the OLD arrangement: no owner context on the start
		const job = await panel.manager.start(START("sleep 600"))
		expect(job.state).toBe("running")
		coordinator.registerMarker({ jobId: job.jobId, sessionId: SESSION, taskId: TASK })
		const cancel = await panel.manager.cancel({ jobId: job.jobId })
		expect(cancel.ok).toBe(true)

		const terminal = panel.events.find((e) => e.event === "command_job_terminal_committed" && e.jobId === job.jobId)
		expect(terminal).toBeDefined()
		// MEASURED: the manager never received an owner context, so the lifecycle event's
		// ownerSessionId is ABSENT. The strengthened precondition "the terminal lifecycle
		// event carries the owner propagated from a lawful start context" FAILS here.
		const propagatedOwner = terminal?.ownerSessionId ?? null
		expect(propagatedOwner).toBeNull()
		// The compact receipt exists only because the recorder patched the absent identity
		// with constants — the receipt is NOT evidence of owner propagation.
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)
		emitRow({
			key: "DQ1_OWNER_PROVENANCE",
			probe: "old_c4c1_arrangement",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: job.jobId,
			propagatedOwnerSessionId: propagatedOwner,
			patchedConstant: SESSION,
			receiptCount: coordinator.diagnosticTerminalReceiptCount(),
			strengthenedPreconditionHolds: false,
			note: "owner provenance absent from the real event; the C4-C1 receipt depended on a constant patch",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("DQ2: the old arrangement's empty payloads make an empty evicted response ambiguous", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [{ stdoutText: "", stderrText: "" }],
			patchOwnerWithConstants: true,
			maxTerminalJobs: 1,
		})
		const a = await panel.manager.start(START("sleep 600"))
		coordinator.registerMarker({ jobId: a.jobId, sessionId: SESSION, taskId: TASK })
		const b = await panel.manager.start(START("sleep 600"))
		coordinator.registerMarker({ jobId: b.jobId, sessionId: SESSION, taskId: TASK })
		await panel.manager.cancel({ jobId: a.jobId })
		const aBeforeEviction = await panel.manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(aBeforeEviction.ok).toBe(true)
		await panel.manager.cancel({ jobId: b.jobId })
		const evicted = await panel.manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(evicted.ok).toBe(false)

		const preEvictionStdout = aBeforeEviction.ok ? aBeforeEviction.snapshot.stdout : null
		const preEvictionStderr = aBeforeEviction.ok ? aBeforeEviction.snapshot.stderr : null
		const preEvictionChars = (preEvictionStdout?.length ?? 0) + (preEvictionStderr?.length ?? 0)
		// MEASURED: NO content ever existed for job A, so the later empty evicted response
		// cannot distinguish "retained content omitted" from "content never existed". The
		// strengthened precondition (nonempty distinct content observed before eviction)
		// FAILS here.
		expect(preEvictionStdout).toBe("")
		expect(preEvictionStderr).toBe("")
		expect(preEvictionChars).toBe(0)
		emitRow({
			key: "DQ2_EMPTY_PAYLOAD",
			probe: "old_c4c1_arrangement",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: a.jobId,
			preEvictionStdout,
			preEvictionStderr,
			preEvictionChars,
			launches: panel.launches(),
			strengthenedPreconditionHolds: false,
			note: "the evicted job never had observable content, so an empty evicted response discriminates nothing",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("DQ3: in the old order the receipt is already consumed before the foreign read", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [
				{ stdoutText: "DQ3-A-OUT", stderrText: "DQ3-A-ERR" },
				{ stdoutText: "DQ3-B-OUT", stderrText: "DQ3-B-ERR" },
			],
			patchOwnerWithConstants: true,
			maxTerminalJobs: 1,
		})
		const a = await panel.manager.start(START("sleep 600"))
		coordinator.registerMarker({ jobId: a.jobId, sessionId: SESSION, taskId: TASK })
		const b = await panel.manager.start(START("sleep 600"))
		coordinator.registerMarker({ jobId: b.jobId, sessionId: SESSION, taskId: TASK })
		await panel.manager.cancel({ jobId: a.jobId })
		await panel.manager.cancel({ jobId: b.jobId })
		const receiptsBefore = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedBefore = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)

		// the OLD order: the rightful owner reads FIRST
		const ownerRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, SESSION)
		expect(ownerRead.ok).toBe(true)
		const receiptsAfterOwnerRead = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedAfterOwnerRead = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)

		// then the foreign observer reads a receipt that is already GONE
		const foreignRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, FOREIGN_SESSION)
		expect(foreignRead.ok).toBe(false)

		// MEASURED: the owner's read consumed the backing receipt, so the foreign refusal is
		// indistinguishable from "no receipt exists". The strengthened precondition (prove
		// the receipt is present BEFORE the foreign read) FAILS here.
		expect(receiptsBefore).toBeGreaterThan(receiptsAfterOwnerRead)
		expect(unconsumedBefore).toContain(a.jobId)
		expect(unconsumedAfterOwnerRead).not.toContain(a.jobId)
		emitRow({
			key: "DQ3_RECEIPT_CONSUMED_BEFORE_FOREIGN",
			probe: "old_c4c1_arrangement",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: a.jobId,
			receiptsBeforeOwnerRead: receiptsBefore,
			receiptsAfterOwnerRead,
			unconsumedBefore,
			unconsumedAfterOwnerRead,
			foreignOk: foreignRead.ok,
			launches: panel.launches(),
			strengthenedPreconditionHolds: false,
			note: "the foreign refusal happened with no receipt present, so it does not establish owner isolation while a receipt exists",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)
})

describe("AA-05-32-C4-C2 W1b corrected direct manager panel M01..M06 (SYNTHETIC_REAL)", () => {
	it("M01: owner propagation through the real start context plus the incumbent marker join", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [{ stdoutText: "M01-OUT", stderrText: "M01-ERR" }],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 4,
		})
		const job = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		expect(job.state).toBe("running")
		// the incumbent task marker/authority the host registers for a launched job
		coordinator.registerMarker({ jobId: job.jobId, sessionId: SESSION, taskId: TASK })
		const cancel = await panel.manager.cancel({ jobId: job.jobId })
		expect(cancel.ok).toBe(true)

		const terminal = panel.events.find((e) => e.event === "command_job_terminal_committed" && e.jobId === job.jobId)
		expect(terminal).toBeDefined()
		const propagatedOwner = terminal?.ownerSessionId ?? null
		const eventOwnerTask = terminal?.ownerTaskId ?? null
		// the owner identity is the one propagated from the ACTUAL start context — the raw
		// event is recorded with NO constant patch.
		expect(propagatedOwner).toBe(SESSION)
		expect(coordinator.diagnosticTerminalReceiptCount()).toBe(1)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toContain(job.jobId)
		// the receipt's canonical owner triple is joined through the incumbent marker: a
		// consumption with the marker's (session, task) resolves, while a wrong task does not.
		const wrongTask = coordinator.consumeTerminalReceipt({
			jobId: job.jobId,
			sessionId: SESSION,
			taskId: FOREIGN_TASK,
		})
		const lawful = coordinator.consumeTerminalReceipt({ jobId: job.jobId, sessionId: SESSION, taskId: TASK })
		expect(wrongTask.kind).toBe("owner_mismatch")
		expect(lawful.kind).toBe("resolved")
		emitRow({
			key: "M01_OWNER_PROPAGATION",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: job.jobId,
			propagatedOwnerSessionId: propagatedOwner,
			eventOwnerTaskId: eventOwnerTask,
			markerJoinSessionId: SESSION,
			markerJoinTaskId: TASK,
			receiptCountAfterTerminal: 1,
			wrongTaskConsumeKind: wrongTask.kind,
			lawfulConsumeKind: lawful.kind,
			launches: panel.launches(),
			note: "owner propagated from the actual start context; the task id joins through the incumbent marker, no constant patching",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M02: cap=1 eviction retains distinct nonempty content and evicts only the oldest terminal job", async () => {
		const coordinator = makeCoordinator()
		const A_OUT = "M02-A-OUT-AA0532C4C2"
		const A_ERR = "M02-A-ERR-AA0532C4C2"
		const B_OUT = "M02-B-OUT-AA0532C4C2"
		const B_ERR = "M02-B-ERR-AA0532C4C2"
		const panel = makePanelManager({
			coordinator,
			payloads: [
				{ stdoutText: A_OUT, stderrText: A_ERR },
				{ stdoutText: B_OUT, stderrText: B_ERR },
			],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 1,
		})
		const a = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		coordinator.registerMarker({ jobId: a.jobId, sessionId: SESSION, taskId: TASK })
		const b = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		coordinator.registerMarker({ jobId: b.jobId, sessionId: SESSION, taskId: TASK })
		expect(panel.launches()).toBe(2)
		expect(a.jobId).not.toBe(b.jobId)

		// A terminates first and is the one retained terminal job
		await panel.manager.cancel({ jobId: a.jobId })
		const aBefore = await panel.manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(aBefore.ok).toBe(true)
		expect(aBefore.ok && aBefore.snapshot.stdout).toBe(A_OUT)
		expect(aBefore.ok && aBefore.snapshot.stderr).toBe(A_ERR)
		expect(aBefore.ok && aBefore.snapshot.state).toBe("cancelled")

		// B terminates and evicts A (cap = 1)
		await panel.manager.cancel({ jobId: b.jobId })
		const aAfter = await panel.manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(aAfter.ok).toBe(false)
		const bAfter = await panel.manager.status({ jobId: b.jobId, waitMs: 0 })
		expect(bAfter.ok).toBe(true)
		expect(bAfter.ok && bAfter.snapshot.stdout).toBe(B_OUT)
		expect(bAfter.ok && bAfter.snapshot.stderr).toBe(B_ERR)
		expect(panel.launches()).toBe(2)

		emitRow({
			key: "M02_RETAINED_CONTENT",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobIdA: a.jobId,
			jobIdB: b.jobId,
			aStdoutBeforeEviction: aBefore.ok ? aBefore.snapshot.stdout : null,
			aStderrBeforeEviction: aBefore.ok ? aBefore.snapshot.stderr : null,
			aStateBeforeEviction: aBefore.ok ? aBefore.snapshot.state : null,
			aEvictedAfterB: !aAfter.ok,
			aEvictedCode: aAfter.ok ? null : aAfter.code,
			bStdoutAfterEviction: bAfter.ok ? bAfter.snapshot.stdout : null,
			bStderrAfterEviction: bAfter.ok ? bAfter.snapshot.stderr : null,
			bStateAfterEviction: bAfter.ok ? bAfter.snapshot.state : null,
			launches: panel.launches(),
			receiptCount: coordinator.diagnosticTerminalReceiptCount(),
			note: "distinct nonempty stdout/stderr for A and B; A's content observed before eviction and B's conserved after it",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M03: a foreign observer is refused WHILE the compact receipt is provably present and conserved", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [
				{ stdoutText: "M03-A-OUT", stderrText: "M03-A-ERR" },
				{ stdoutText: "M03-B-OUT", stderrText: "M03-B-ERR" },
			],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 1,
		})
		const a = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		coordinator.registerMarker({ jobId: a.jobId, sessionId: SESSION, taskId: TASK })
		const b = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		coordinator.registerMarker({ jobId: b.jobId, sessionId: SESSION, taskId: TASK })
		await panel.manager.cancel({ jobId: a.jobId })
		await panel.manager.cancel({ jobId: b.jobId })
		expect((await panel.manager.status({ jobId: a.jobId, waitMs: 0 })).ok).toBe(false)

		// BEFORE any rightful consumption: the backing compact receipt is present (production readback)
		const receiptsBeforeForeign = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedBeforeForeign = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)
		expect(unconsumedBeforeForeign).toContain(a.jobId)
		const launchesBeforeForeign = panel.launches()

		// the foreign invoking session is refused through the real tool owner boundary
		const foreignRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, FOREIGN_SESSION)
		expect(foreignRead.ok).toBe(false)
		// the task half of the owner fence: a foreign task cannot consume the same receipt
		const foreignTaskConsume = coordinator.consumeTerminalReceipt({
			jobId: a.jobId,
			sessionId: SESSION,
			taskId: FOREIGN_TASK,
		})
		expect(foreignTaskConsume.kind).toBe("owner_mismatch")

		// CONSERVATION: receipt, owner obligation and launch count are unchanged
		const receiptsAfterForeign = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedAfterForeign = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)
		const launchesAfterForeign = panel.launches()
		expect(receiptsAfterForeign).toBe(receiptsBeforeForeign)
		expect(unconsumedAfterForeign).toEqual(unconsumedBeforeForeign)
		expect(launchesAfterForeign).toBe(launchesBeforeForeign)
		emitRow({
			key: "M03_FOREIGN_FIRST",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: a.jobId,
			receiptPresentBeforeForeign: true,
			receiptsBeforeForeign,
			receiptsAfterForeign,
			unconsumedBeforeForeign,
			unconsumedAfterForeign,
			foreignToolOk: foreignRead.ok,
			foreignToolObservation: typeof foreignRead.observation === "string" ? foreignRead.observation : null,
			foreignTaskConsumeKind: foreignTaskConsume.kind,
			launchesBeforeForeign,
			launchesAfterForeign,
			note: "foreign rejection observed while the receipt was present; receipt, obligation and launch state conserved",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M04: with the SAME receipt present the lawful owner reads the real evicted_receipt classification", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [
				{ stdoutText: "M04-A-OUT", stderrText: "M04-A-ERR" },
				{ stdoutText: "M04-B-OUT", stderrText: "M04-B-ERR" },
			],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 1,
		})
		const a = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		coordinator.registerMarker({ jobId: a.jobId, sessionId: SESSION, taskId: TASK })
		const b = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		coordinator.registerMarker({ jobId: b.jobId, sessionId: SESSION, taskId: TASK })
		await panel.manager.cancel({ jobId: a.jobId })
		await panel.manager.cancel({ jobId: b.jobId })
		expect((await panel.manager.status({ jobId: a.jobId, waitMs: 0 })).ok).toBe(false)

		const receiptsBeforeOwnerRead = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedBeforeOwnerRead = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)
		expect(unconsumedBeforeOwnerRead).toContain(a.jobId)
		const launchesBeforeOwnerRead = panel.launches()

		const ownerRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, SESSION)
		expect(ownerRead.ok).toBe(true)
		expect(ownerRead.observation).toBe("evicted_receipt")
		expect(ownerRead.outputRetained).toBe(false)
		expect(ownerRead.state).toBe("cancelled")
		// NO fabricated stdout/stderr
		expect(ownerRead.stdout).toBe("")
		expect(ownerRead.stderr).toBe("")
		expect(ownerRead.outputTruncated).toBe(false)

		// the SETTLEMENT effect of the authorized read: the receipt is consumed, no new start
		const receiptsAfterOwnerRead = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedAfterOwnerRead = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)
		const launchesAfterOwnerRead = panel.launches()
		expect(receiptsAfterOwnerRead).toBe(receiptsBeforeOwnerRead - 1)
		expect(unconsumedAfterOwnerRead).not.toContain(a.jobId)
		expect(launchesAfterOwnerRead).toBe(launchesBeforeOwnerRead)
		emitRow({
			key: "M04_RIGHTFUL_RECEIPT",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: a.jobId,
			receiptPresentBeforeOwnerRead: true,
			receiptsBeforeOwnerRead,
			receiptsAfterOwnerRead,
			unconsumedBeforeOwnerRead,
			unconsumedAfterOwnerRead,
			observation: ownerRead.observation,
			outputRetained: ownerRead.outputRetained,
			state: ownerRead.state,
			stdout: ownerRead.stdout,
			stderr: ownerRead.stderr,
			outputTruncated: ownerRead.outputTruncated,
			launchesBeforeOwnerRead,
			launchesAfterOwnerRead,
			note: "lawful owner read of the present receipt; consumption observed, no fabricated output, no extra start",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M05: an absent receipt/unknown job and a missing owner provenance both fabricate nothing", async () => {
		// (a) absent receipt / unknown job: no receipt, no launch, no fabricated payload
		const coordinatorA = makeCoordinator()
		const panelA = makePanelManager({
			coordinator: coordinatorA,
			payloads: [{ stdoutText: "M05-A-OUT", stderrText: "M05-A-ERR" }],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 4,
		})
		const absentJobId = "cmd_absent_aa0532c4c2"
		const receiptsBeforeAbsent = coordinatorA.diagnosticTerminalReceiptCount()
		const absentRead = await readViaStatusTool(panelA.manager, coordinatorA, absentJobId, SESSION)
		expect(absentRead.ok).toBe(false)
		const receiptsAfterAbsent = coordinatorA.diagnosticTerminalReceiptCount()
		const launchesAfterAbsent = panelA.launches()
		expect(receiptsAfterAbsent).toBe(receiptsBeforeAbsent)
		expect(launchesAfterAbsent).toBe(0)
		emitRow({
			key: "M05_ABSENT_RECEIPT",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: absentJobId,
			ok: absentRead.ok,
			receiptsBefore: receiptsBeforeAbsent,
			receiptsAfter: receiptsAfterAbsent,
			launchesAfter: launchesAfterAbsent,
			stdout: typeof absentRead.stdout === "string" ? absentRead.stdout : null,
			stderr: typeof absentRead.stderr === "string" ? absentRead.stderr : null,
			note: "unknown job fabricates no receipt and performs no launch",
		})
		await panelA.manager.dispose()
		coordinatorA.dispose()

		// (b) missing owner provenance: the manager start carries NO owner context and the
		// lifecycle event is recorded RAW (no constant patch). No marker -> no held
		// obligation -> no compact receipt is manufactured from a borrowed identity.
		const coordinatorB = makeCoordinator()
		const panelB = makePanelManager({
			coordinator: coordinatorB,
			payloads: [{ stdoutText: "M05-B-OUT", stderrText: "M05-B-ERR" }],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 4,
		})
		const orphan = await panelB.manager.start(START("sleep 600"))
		expect(orphan.state).toBe("running")
		await panelB.manager.cancel({ jobId: orphan.jobId })
		const orphanTerminal = panelB.events.find(
			(e) => e.event === "command_job_terminal_committed" && e.jobId === orphan.jobId,
		)
		const orphanOwner = orphanTerminal?.ownerSessionId ?? null
		expect(orphanOwner).toBeNull()
		const receiptsWithMissingProvenance = coordinatorB.diagnosticTerminalReceiptCount()
		const droppedWithMissingProvenance = coordinatorB.diagnosticCapacityDroppedReceiptCount()
		expect(receiptsWithMissingProvenance).toBe(0)
		expect(droppedWithMissingProvenance).toBe(0)
		expect(coordinatorB.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([])
		// The read is answered from the manager's RETAINED snapshot only — no compact receipt
		// exists and none is manufactured, so the read can borrow no receipt authority.
		const unownedRead = await readViaStatusTool(panelB.manager, coordinatorB, orphan.jobId, SESSION)
		const receiptsAfterUnownedRead = coordinatorB.diagnosticTerminalReceiptCount()
		expect(receiptsAfterUnownedRead).toBe(0)
		emitRow({
			key: "M05_MISSING_OWNER_PROVENANCE",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: orphan.jobId,
			propagatedOwnerSessionId: orphanOwner,
			receiptCount: receiptsWithMissingProvenance,
			capacityDroppedReceiptCount: droppedWithMissingProvenance,
			receiptCountAfterRead: receiptsAfterUnownedRead,
			readOk: unownedRead.ok,
			readObservation: typeof unownedRead.observation === "string" ? unownedRead.observation : null,
			readState: typeof unownedRead.state === "string" ? unownedRead.state : null,
			launches: panelB.launches(),
			note: "absent owner provenance is never backfilled and no compact receipt is manufactured; the read is answered from the retained manager snapshot only",
		})
		await panelB.manager.dispose()
		coordinatorB.dispose()
	}, 30_000)

	it("M06: three real reads of a retained terminal job never start again", async () => {
		const coordinator = makeCoordinator()
		const PAYLOAD_OUT = "M06-RETAINED-OUT-AA0532C4C2"
		const PAYLOAD_ERR = "M06-RETAINED-ERR-AA0532C4C2"
		const panel = makePanelManager({
			coordinator,
			payloads: [{ stdoutText: PAYLOAD_OUT, stderrText: PAYLOAD_ERR }],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 4,
		})
		const job = await panel.manager.start(START("sleep 600"), OWNER_CONTEXT)
		expect(job.state).toBe("running")
		expect(panel.launches()).toBe(1)
		await panel.manager.cancel({ jobId: job.jobId })

		// three ACTUAL reads: manager.status, then two reads through the real status tool
		const read1 = await panel.manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(read1.ok).toBe(true)
		const read2 = await readViaStatusTool(panel.manager, coordinator, job.jobId, SESSION)
		const read3 = await readViaStatusTool(panel.manager, coordinator, job.jobId, SESSION)
		expect(read2.ok).toBe(true)
		expect(read3.ok).toBe(true)

		const seen = [
			{
				state: read1.ok ? read1.snapshot.state : null,
				stdout: read1.ok ? read1.snapshot.stdout : null,
				stderr: read1.ok ? read1.snapshot.stderr : null,
				exitCode: read1.ok ? read1.snapshot.exitCode : null,
			},
			{
				state: read2.state ?? null,
				stdout: read2.stdout ?? null,
				stderr: read2.stderr ?? null,
				exitCode: read2.exitCode ?? null,
			},
			{
				state: read3.state ?? null,
				stdout: read3.stdout ?? null,
				stderr: read3.stderr ?? null,
				exitCode: read3.exitCode ?? null,
			},
		]
		const states = new Set(seen.map((x) => String(x.state)))
		const stdouts = new Set(seen.map((x) => String(x.stdout)))
		const stderrs = new Set(seen.map((x) => String(x.stderr)))
		const exits = new Set(seen.map((x) => String(x.exitCode)))
		expect(states.size).toBe(1)
		expect(stdouts.size).toBe(1)
		expect(stderrs.size).toBe(1)
		expect(exits.size).toBe(1)
		expect(seen[0].state).toBe("cancelled")
		expect(seen[0].stdout).toBe(PAYLOAD_OUT)
		expect(seen[0].stderr).toBe(PAYLOAD_ERR)
		expect(panel.launches()).toBe(1)
		emitRow({
			key: "M06_REPEAT_STATUS",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: job.jobId,
			reads: 3,
			statesDistinct: states.size,
			stdoutsDistinct: stdouts.size,
			stderrsDistinct: stderrs.size,
			exitCodesDistinct: exits.size,
			state: seen[0].state,
			stdout: seen[0].stdout,
			stderr: seen[0].stderr,
			exitCode: seen[0].exitCode,
			launches: panel.launches(),
			note: "job identity, state, both streams, exit and availability are conserved across three real reads; no extra start",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)
})
