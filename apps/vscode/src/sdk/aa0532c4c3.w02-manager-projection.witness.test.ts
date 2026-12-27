/**
 * ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01
 * W1 — corrected manager projection (additive successor witness).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL. A GENUINE `CommandJobManager` is driven through its
 * documented constructor lifecycle callback (`onCommandJobLifecycle`), its documented
 * test-only `spawnFactory` supervisor seam and the admitted `sandboxBackendResolver`
 * fixture DI seam — the same seams as `aa0532c4c2.w02-manager-integrity.witness.test.ts`,
 * which is preserved byte-for-byte. No OS child is ever created by the fixture supervisor;
 * the sandbox policy is NOT disabled (`CLINEMM_EXPERIMENTAL_SANDBOX=seatbelt`).
 * NATIVE_ENFORCEMENT=NOT_EXECUTED.
 *
 * Corrected projection defects closed here:
 *  - Q1: the observed retained orphan (readOk=true, state cancelled, zero receipts, no owner
 *        provenance) is bound by its OWN retained identity; a separate missing-job case is
 *        kept distinct. The frozen oracle misbound this case and is exercised separately
 *        (see W1/q1-discriminator.json).
 *  - Q2: the invocation's rows are written to a FRESH exclusive-create file owned by this
 *        invocation, with strict unique keys and one invocation identity. Duplicate keys and
 *        mixed invocation ids are structurally rejected (exercised on the frozen duplicated
 *        C4-C2 input, which remains byte-for-byte immutable).
 *  - M02: the projection carries A's OWN pre-eviction payload plus a separate
 *        retained-after-cap count and evicted count (never B's payload standing in for A).
 */
import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import type {
	CommandCapability,
	CommandInvocation,
	SandboxBackend,
	SandboxPreparedInvocation,
	SupervisableShellProcess,
} from "@cline/core"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	BackgroundNotifyCoordinator,
	legacyConsumeTerminalPolicy,
	recordTerminalReceiptFromLifecycle,
} from "./background-notify-coordinator"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "seatbelt"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

const REPO_ROOT = fileURLToPath(new URL("../../../../", import.meta.url))
const FROZEN_C4C2_ROWS = join(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01/W1/rows-manager-integrity.jsonl",
)

/**
 * Invocation-owned row sink. Every invocation gets its own identity and its own FRESH
 * exclusive-create file: a second invocation into the same directory FAILS instead of
 * appending (the historical C4-C2 two-run append is preserved, never repeated here).
 * Hermetic by default — with AA0532C4C3_W1_ROWS_DIR unset nothing is written.
 */
const ROWS_DIR = process.env.AA0532C4C3_W1_ROWS_DIR
const INVOCATION_ID = `w1-${randomUUID()}`
const rows: Array<Record<string, unknown>> = []
const emittedKeys = new Set<string>()

function emitRow(row: Record<string, unknown>): void {
	const key = String(row.key ?? "")
	expect(key.length).toBeGreaterThan(0)
	if (emittedKeys.has(key)) {
		throw new Error(`duplicate_key:${key} within invocation ${INVOCATION_ID}`)
	}
	emittedKeys.add(key)
	rows.push({ ...row, invocationId: INVOCATION_ID })
}

interface StructuralReport {
	readonly ok: boolean
	readonly reasons: string[]
	readonly rowCount: number
	readonly distinctKeys: number
	readonly duplicateKeys: string[]
	readonly invocationIds: string[]
}

/** Strict structural check: unique keys per invocation, ONE invocation identity, no
 * malformed rows. Duplicate keys or mixed invocation ids are rejected outright. */
function strictStructureCheck(lines: string[]): StructuralReport {
	const reasons: string[] = []
	const keys: string[] = []
	const invocationIds: string[] = []
	for (const line of lines) {
		let parsed: unknown
		try {
			parsed = JSON.parse(line)
		} catch {
			reasons.push("malformed_row")
			continue
		}
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
			reasons.push("malformed_row")
			continue
		}
		const rec = parsed as Record<string, unknown>
		if (typeof rec.key !== "string" || rec.key.length === 0) {
			reasons.push("missing_key")
			continue
		}
		keys.push(rec.key)
		if (typeof rec.invocationId === "string") {
			invocationIds.push(rec.invocationId)
		} else {
			reasons.push("missing_invocation_id")
		}
	}
	const distinct = Array.from(new Set(keys))
	const duplicateKeys = Array.from(new Set(keys.filter((k, i) => keys.indexOf(k) !== i)))
	if (duplicateKeys.length > 0) reasons.push("duplicate_key")
	const distinctInvocations = Array.from(new Set(invocationIds))
	if (distinctInvocations.length > 1) reasons.push("mixed_invocation_id")
	return {
		ok: reasons.length === 0,
		reasons: Array.from(new Set(reasons)),
		rowCount: lines.length,
		distinctKeys: distinct.length,
		duplicateKeys,
		invocationIds: distinctInvocations,
	}
}

afterAll(() => {
	if (!ROWS_DIR) return
	const selfLines = rows.map((r) => JSON.stringify(r))
	const selfCheck = strictStructureCheck(selfLines)
	expect(selfCheck.ok).toBe(true)
	expect(selfCheck.invocationIds).toEqual([INVOCATION_ID])
	mkdirSync(ROWS_DIR, { recursive: true })
	// EXCLUSIVE CREATE — never append across invocations.
	writeFileSync(join(ROWS_DIR, "rows-manager-projection.jsonl"), `${selfLines.join("\n")}\n`, { flag: "wx" })
})

const SESSION = "session-aa0532c4c3"
const TASK = "task-aa0532c4c3"
const FOREIGN_SESSION = "session-aa0532c4c3-foreign"
const FOREIGN_TASK = "task-aa0532c4c3-foreign"

let supervisorPid = 631000

interface FixtureSupervisor {
	readonly process: SupervisableShellProcess
	readonly pid: number
	readonly pgid: number
}

/** In-test fixture supervisor: NO OS process is ever created. */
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

/** In-test FIXTURE sandbox backend injected through the documented DI seam. */
const fixtureBackend: SandboxBackend = {
	id: "aa0532c4c3-fixture-backend",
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
			backendId: "aa0532c4c3-fixture-backend",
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
	agentId: "aa0532c4c3",
	iteration: 1,
} as unknown as StartContext

interface PanelManagerInput {
	coordinator: BackgroundNotifyCoordinator
	payloads: ReadonlyArray<{ stdoutText: string; stderrText: string }>
	/** `true` reproduces the OLD C4-C1 constant-patching arrangement. */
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
		{ sessionId: invokingSessionId, agentId: "aa0532c4c3", iteration: 1 },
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

describe("AA-05-32-C4-C3 W1-Q2 fresh invocation-owned strict row structure", () => {
	it("Q2: the frozen C4-C2 two-run input is structurally REJECTED (duplicate keys, no invocation identity)", () => {
		const lines = readFileSync(FROZEN_C4C2_ROWS, "utf-8")
			.split("\n")
			.filter((l) => l.trim().length > 0)
		const report = strictStructureCheck(lines)
		expect(report.rowCount).toBe(20)
		expect(report.distinctKeys).toBe(10)
		expect(report.duplicateKeys.length).toBe(10)
		expect(report.ok).toBe(false)
		expect(report.reasons).toContain("duplicate_key")
		expect(report.reasons).toContain("missing_invocation_id")
		emitRow({
			key: "Q2_FROZEN_DUPLICATE_REJECTION",
			probe: "frozen_c4c2_rows",
			evidenceClass: "SYNTHETIC_REAL",
			frozenRowCount: report.rowCount,
			frozenDistinctKeys: report.distinctKeys,
			frozenDuplicateKeyCount: report.duplicateKeys.length,
			strictStructureAccepted: report.ok,
			rejectionReasons: report.reasons,
			note: "the historical C4-C2 manager rows contain two instances of each of ten keys and carry no invocation identity; strict structure rejects them (no last-write-wins deduplication)",
		})
	})

	it("Q2: mixed invocation ids are rejected even when every field value coincides", () => {
		const rowA = { key: "K", invocationId: "inv-a", value: 1 }
		const rowB = { key: "K2", invocationId: "inv-b", value: 1 }
		const report = strictStructureCheck([JSON.stringify(rowA), JSON.stringify(rowB)])
		expect(report.ok).toBe(false)
		expect(report.reasons).toContain("mixed_invocation_id")
		emitRow({
			key: "Q2_MIXED_INVOCATION_REJECTION",
			probe: "structural_control",
			evidenceClass: "SYNTHETIC_REAL",
			strictStructureAccepted: report.ok,
			rejectionReasons: report.reasons,
			invocationCount: report.invocationIds.length,
			note: "two invocations with identical field values are still rejected: rows are invocation-owned",
		})
	})
})

describe("AA-05-32-C4-C3 W1 corrected manager panel M01..M06 (SYNTHETIC_REAL)", () => {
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
		coordinator.registerMarker({ jobId: job.jobId, sessionId: SESSION, taskId: TASK })
		const cancel = await panel.manager.cancel({ jobId: job.jobId })
		expect(cancel.ok).toBe(true)

		const terminal = panel.events.find((e) => e.event === "command_job_terminal_committed" && e.jobId === job.jobId)
		expect(terminal).toBeDefined()
		const propagatedOwner = terminal?.ownerSessionId ?? null
		const eventOwnerTask = terminal?.ownerTaskId ?? null
		expect(propagatedOwner).toBe(SESSION)
		const receiptCountAfterTerminal = coordinator.diagnosticTerminalReceiptCount()
		expect(receiptCountAfterTerminal).toBe(1)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toContain(job.jobId)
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
			receiptCountAfterTerminal,
			wrongTaskConsumeKind: wrongTask.kind,
			lawfulConsumeKind: lawful.kind,
			launches: panel.launches(),
			provenance: "measured",
			note: "owner propagated from the actual start context; the task id joins through the incumbent marker, no constant patching",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M02: cap=1 keeps A's own nonempty pre-eviction content, then evicts exactly A and retains B", async () => {
		const coordinator = makeCoordinator()
		const A_OUT = "M02-A-OUT-AA0532C4C3"
		const A_ERR = "M02-A-ERR-AA0532C4C3"
		const B_OUT = "M02-B-OUT-AA0532C4C3"
		const B_ERR = "M02-B-ERR-AA0532C4C3"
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

		await panel.manager.cancel({ jobId: a.jobId })
		const aBefore = await panel.manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(aBefore.ok).toBe(true)
		expect(aBefore.ok && aBefore.snapshot.stdout).toBe(A_OUT)
		expect(aBefore.ok && aBefore.snapshot.stderr).toBe(A_ERR)
		expect(aBefore.ok && aBefore.snapshot.state).toBe("cancelled")

		await panel.manager.cancel({ jobId: b.jobId })
		const aAfter = await panel.manager.status({ jobId: a.jobId, waitMs: 0 })
		expect(aAfter.ok).toBe(false)
		const bAfter = await panel.manager.status({ jobId: b.jobId, waitMs: 0 })
		expect(bAfter.ok).toBe(true)
		expect(bAfter.ok && bAfter.snapshot.stdout).toBe(B_OUT)
		expect(bAfter.ok && bAfter.snapshot.stderr).toBe(B_ERR)
		expect(panel.launches()).toBe(2)

		const retainedAfterCapCount = [aAfter, bAfter].filter((r) => r.ok).length
		const evictedCount = [aAfter, bAfter].filter((r) => !r.ok).length
		expect(retainedAfterCapCount).toBe(1)
		expect(evictedCount).toBe(1)

		emitRow({
			key: "M02_RETAINED_CONTENT",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobIdA: a.jobId,
			jobIdB: b.jobId,
			aPreEvictionStdout: aBefore.ok ? aBefore.snapshot.stdout : null,
			aPreEvictionStderr: aBefore.ok ? aBefore.snapshot.stderr : null,
			aPreEvictionState: aBefore.ok ? aBefore.snapshot.state : null,
			aEvictedAfterB: !aAfter.ok,
			aEvictedCode: aAfter.ok ? null : aAfter.code,
			bRetainedStdoutAfterEviction: bAfter.ok ? bAfter.snapshot.stdout : null,
			bRetainedStderrAfterEviction: bAfter.ok ? bAfter.snapshot.stderr : null,
			bStateAfterEviction: bAfter.ok ? bAfter.snapshot.state : null,
			retainedAfterCapCount,
			evictedCount,
			launches: panel.launches(),
			receiptCount: coordinator.diagnosticTerminalReceiptCount(),
			provenance: "measured",
			note: "A's own pre-eviction payload is recorded for A; retained-after-cap and evicted counts are distinct quantities",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)
})

describe("AA-05-32-C4-C3 W1 corrected manager panel M03..M06 (SYNTHETIC_REAL)", () => {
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

		const receiptsBeforeForeign = coordinator.diagnosticTerminalReceiptCount()
		const unconsumedBeforeForeign = coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)
		expect(unconsumedBeforeForeign).toContain(a.jobId)
		const launchesBeforeForeign = panel.launches()

		const foreignRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, FOREIGN_SESSION)
		expect(foreignRead.ok).toBe(false)
		const foreignTaskConsume = coordinator.consumeTerminalReceipt({
			jobId: a.jobId,
			sessionId: SESSION,
			taskId: FOREIGN_TASK,
		})
		expect(foreignTaskConsume.kind).toBe("owner_mismatch")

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
			foreignTaskConsumeKind: foreignTaskConsume.kind,
			launchesBeforeForeign,
			launchesAfterForeign,
			provenance: "measured",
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
		expect(ownerRead.stdout).toBe("")
		expect(ownerRead.stderr).toBe("")
		expect(ownerRead.outputTruncated).toBe(false)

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
			provenance: "measured",
			note: "lawful owner read of the present receipt; consumption observed, no fabricated output, no extra start",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)


	it("M05a: an unknown job fabricates no receipt and performs no launch", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [{ stdoutText: "M05-A-OUT", stderrText: "M05-A-ERR" }],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 4,
		})
		const absentJobId = "cmd_absent_aa0532c4c3"
		const receiptsBefore = coordinator.diagnosticTerminalReceiptCount()
		const absentRead = await readViaStatusTool(panel.manager, coordinator, absentJobId, SESSION)
		expect(absentRead.ok).toBe(false)
		const receiptsAfter = coordinator.diagnosticTerminalReceiptCount()
		const launchesAfter = panel.launches()
		expect(receiptsAfter).toBe(receiptsBefore)
		expect(launchesAfter).toBe(0)
		emitRow({
			key: "M05_ABSENT_RECEIPT",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: absentJobId,
			ok: absentRead.ok,
			receiptsBefore,
			receiptsAfter,
			launchesAfter,
			stdout: typeof absentRead.stdout === "string" ? absentRead.stdout : null,
			stderr: typeof absentRead.stderr === "string" ? absentRead.stderr : null,
			provenance: "measured",
			note: "unknown job fabricates no receipt and performs no launch; a MISSING job is distinct from a RETAINED orphan",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M05b: a RETAINED orphan with missing owner provenance answers from the retained snapshot and manufactures no receipt", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [{ stdoutText: "M05-B-OUT", stderrText: "M05-B-ERR" }],
			patchOwnerWithConstants: false,
			maxTerminalJobs: 4,
		})
		const orphan = await panel.manager.start(START("sleep 600"))
		expect(orphan.state).toBe("running")
		await panel.manager.cancel({ jobId: orphan.jobId })
		const orphanTerminal = panel.events.find(
			(e) => e.event === "command_job_terminal_committed" && e.jobId === orphan.jobId,
		)
		const orphanOwner = orphanTerminal?.ownerSessionId ?? null
		expect(orphanOwner).toBeNull()
		const receiptCount = coordinator.diagnosticTerminalReceiptCount()
		const capacityDroppedReceiptCount = coordinator.diagnosticCapacityDroppedReceiptCount()
		expect(receiptCount).toBe(0)
		expect(capacityDroppedReceiptCount).toBe(0)
		expect(coordinator.unconsumedOwnedTerminalJobIdsForOwner(SESSION, TASK)).toEqual([])

		// the orphan IS retained by the manager: its OWN identity answers
		const retainedDirect = await panel.manager.status({ jobId: orphan.jobId, waitMs: 0 })
		expect(retainedDirect.ok).toBe(true)
		const retainedJobPresent = retainedDirect.ok
		const unownedRead = await readViaStatusTool(panel.manager, coordinator, orphan.jobId, SESSION)
		expect(unownedRead.ok).toBe(true)
		const receiptCountAfterRead = coordinator.diagnosticTerminalReceiptCount()
		expect(receiptCountAfterRead).toBe(0)
		emitRow({
			key: "M05_MISSING_OWNER_PROVENANCE",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: orphan.jobId,
			propagatedOwnerSessionId: orphanOwner,
			receiptCount,
			capacityDroppedReceiptCount,
			receiptCountAfterRead,
			retainedJobPresent,
			readOk: unownedRead.ok,
			readObservation: typeof unownedRead.observation === "string" ? unownedRead.observation : null,
			readState: typeof unownedRead.state === "string" ? unownedRead.state : null,
			readStdout: typeof unownedRead.stdout === "string" ? unownedRead.stdout : null,
			launches: panel.launches(),
			provenance: "measured",
			note: "the observed orphan is RETAINED (readOk=true, state cancelled) with absent owner provenance and zero receipts; no receipt is manufactured and no owner authority is borrowed",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)


	it("M03/M04 continuation: the SAME receipt survives the foreign read and is then lawfully consumed", async () => {
		const coordinator = makeCoordinator()
		const panel = makePanelManager({
			coordinator,
			payloads: [
				{ stdoutText: "CONT-A-OUT", stderrText: "CONT-A-ERR" },
				{ stdoutText: "CONT-B-OUT", stderrText: "CONT-B-ERR" },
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

		const receiptsStart = coordinator.diagnosticTerminalReceiptCount()
		const launchesStart = panel.launches()
		const foreignRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, FOREIGN_SESSION)
		expect(foreignRead.ok).toBe(false)
		const receiptsAfterForeign = coordinator.diagnosticTerminalReceiptCount()
		expect(receiptsAfterForeign).toBe(receiptsStart)
		const launchesAfterForeign = panel.launches()

		const ownerRead = await readViaStatusTool(panel.manager, coordinator, a.jobId, SESSION)
		expect(ownerRead.ok).toBe(true)
		expect(ownerRead.observation).toBe("evicted_receipt")
		const receiptsAfterOwnerRead = coordinator.diagnosticTerminalReceiptCount()
		expect(receiptsAfterOwnerRead).toBe(receiptsAfterForeign - 1)
		const launchesAfterOwnerRead = panel.launches()
		expect(launchesAfterOwnerRead).toBe(launchesStart)

		emitRow({
			key: "M03_M04_SAME_RECEIPT_CONTINUATION",
			probe: "corrected_panel",
			evidenceClass: "SYNTHETIC_REAL",
			jobId: a.jobId,
			receiptsStart,
			foreignToolOk: foreignRead.ok,
			receiptsAfterForeign,
			ownerReadOk: ownerRead.ok,
			ownerObservation: ownerRead.observation,
			receiptsAfterOwnerRead,
			launchesStart,
			launchesAfterForeign,
			launchesAfterOwnerRead,
			provenance: "measured",
			note: "same-receipt continuation: the foreign refusal conserved the receipt, the matched owner then consumed exactly one receipt with no new start",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)

	it("M06: three real reads of a retained terminal job never start again", async () => {
		const coordinator = makeCoordinator()
		const PAYLOAD_OUT = "M06-RETAINED-OUT-AA0532C4C3"
		const PAYLOAD_ERR = "M06-RETAINED-ERR-AA0532C4C3"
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

		const launchesBeforeReads = panel.launches()
		const read1 = await panel.manager.status({ jobId: job.jobId, waitMs: 0 })
		expect(read1.ok).toBe(true)
		const read2 = await readViaStatusTool(panel.manager, coordinator, job.jobId, SESSION)
		const read3 = await readViaStatusTool(panel.manager, coordinator, job.jobId, SESSION)
		expect(read2.ok).toBe(true)
		expect(read3.ok).toBe(true)
		const launchesAfterReads = panel.launches()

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
		expect(launchesAfterReads).toBe(launchesBeforeReads)
		const launchDeltaFromReads = launchesAfterReads - launchesBeforeReads
		expect(launchDeltaFromReads).toBe(0)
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
			launchesBeforeReads,
			launchesAfterReads,
			launchDeltaFromReads,
			totalLaunches: panel.launches(),
			provenance: "measured",
			note: "job identity, state, both streams, exit and availability are conserved across three real reads; observation-delta starts is 0 (total fixture launches is the absolute counter, not a delta)",
		})
		await panel.manager.dispose()
		coordinator.dispose()
	}, 30_000)
})

