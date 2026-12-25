/**
 * ACT-CLINEMM-AA-05-26-C1-GENERIC-EXECUTION-AND-STRUCTURED-RESULT-CLOSURE-01
 *
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL witness over the ACTUAL registered
 * model-facing seams:
 *
 *   - `run_commands`  -> createVscodeRunCommandsTool (backgroundExec)
 *   - `command_status`-> createCommandStatusTool
 *   - `inspect_json`  -> createStructuredDataInspectionTool / runStructuredDataInspectionToolRequest
 *
 * It drives a REAL `CommandJobManager`/detached child processes and REAL
 * bounded structured-inspection calls with INERT fixtures. It is NOT a live
 * model observation, NOT a paid provider trial and NOT incident capture.
 *
 * Why this exists: the AA-05-26 parent witness called raw spawnSync, read and
 * sliced files itself and asserted test literals — it never dispatched the
 * registered tools. This witness DOES dispatch the registered tools and
 * observes the incumbent terminal/result facts. A raw-subprocess or
 * local-JSON.parse test is explicitly NOT accepted as evidence for A/B.
 */
import * as fs from "fs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"
import { DEFAULT_STRUCTURED_INSPECTION_LIMITS, type StructuredInspectionResult } from "./structured-data-inspection"
import {
	createStructuredDataInspectionTool,
	runStructuredDataInspectionToolRequest,
	STRUCTURED_DATA_INSPECTION_TOOL_NAME,
} from "./structured-data-inspection-tool"
import { createVscodeRunCommandsTool } from "./vscode-run-commands-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

const isPosix = process.platform !== "win32"

type ToolResult = Array<{ result: string; success?: boolean }>
type StatusOutput = {
	ok: boolean
	jobId?: string
	state?: string
	stdout?: string
	stderr?: string
	outputTruncated?: boolean
	exitCode?: number
	signal?: string
	error?: string
	notification?: string
	outputRetained?: boolean
	observation?: string
	results?: StatusOutput[]
}

/**
 * INSTRUMENTATION (not replacement): wrap the REAL manager.start so we can
 * count launches and capture the exact job id allocated to each dispatch. The
 * incumbent implementation still runs; this only observes it.
 */
function instrumentStart(manager: CommandJobManager): { starts: unknown[]; jobIds: string[] } {
	const starts: unknown[] = []
	const jobIds: string[] = []
	const original = manager.start.bind(manager)
	manager.start = (async (options: never, context: never) => {
		starts.push(options)
		const result = await original(options, context)
		jobIds.push(result.jobId)
		return result
	}) as typeof manager.start
	return { starts, jobIds }
}

function makeRunCommandsTool(
	manager: CommandJobManager,
	opts?: { waitBudgetMs?: number; deadlineMs?: number },
): ReturnType<typeof createVscodeRunCommandsTool> {
	return createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("terminal manager is not used in backgroundExec mode")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: opts?.waitBudgetMs ?? 0,
		backgroundExecutionDeadlineMs: opts?.deadlineMs ?? 30_000,
	})
}

async function dispatchRunCommands(tool: ReturnType<typeof createVscodeRunCommandsTool>, input: unknown): Promise<ToolResult> {
	return (await tool.execute(input, {
		agentId: "agent-c1",
		conversationId: "conversation-c1",
		iteration: 1,
	})) as ToolResult
}

/** Observe a job's authoritative terminal snapshot through the REAL status tool. */
async function observeTerminal(statusTool: ReturnType<typeof createCommandStatusTool>, jobId: string): Promise<StatusOutput> {
	const out = (await statusTool.execute({ jobId, awaitTerminal: true }, {
		agentId: "agent-c1",
		iteration: 1,
		toolCallId: `obs-${jobId}`,
	} as never)) as StatusOutput[]
	return out[0] ?? { ok: false, error: "no_result" }
}

describe("A — generic registered command execution and terminal observation", () => {
	it("A1: independent structured invocations and an ordinary batch launch distinct jobs with independent exits", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { starts, jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		try {
			await dispatchRunCommands(tool, { commands: [{ command: "/usr/bin/printf", args: ["OK-ONE"] }] })
			await dispatchRunCommands(tool, { commands: [{ command: "/bin/sh", args: ["-c", "printf 'FAIL-TWO'; exit 3"] }] })
			await dispatchRunCommands(tool, {
				commands: [
					{ command: "/usr/bin/printf", args: ["BATCH-A"] },
					{ command: "/bin/sh", args: ["-c", "printf 'BATCH-B'; exit 5"] },
				],
			})

			expect(starts.length).toBe(4)
			expect(jobIds.length).toBe(4)
			const [j1, j2, jb1, jb2] = jobIds
			expect(new Set([j1, j2, jb1, jb2]).size).toBe(4)

			const o1 = await observeTerminal(statusTool, j1)
			expect(o1.ok).toBe(true)
			expect(o1.state).toBe("exited")
			expect(o1.exitCode).toBe(0)
			expect(o1.stdout).toContain("OK-ONE")

			const o2 = await observeTerminal(statusTool, j2)
			expect(o2.state).toBe("exited")
			expect(o2.exitCode).toBe(3)
			expect(o2.stdout).toContain("FAIL-TWO")

			const ob1 = await observeTerminal(statusTool, jb1)
			const ob2 = await observeTerminal(statusTool, jb2)
			expect(ob1.exitCode).toBe(0)
			expect(ob2.exitCode).toBe(5)
			expect(ob1.stdout).toContain("BATCH-A")
			expect(ob2.stdout).toContain("BATCH-B")
		} finally {
			await manager.dispose()
		}
	})

	it("A1: shell metacharacters in direct-argv args remain DATA (no shell interpretation)", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		const marker = `/tmp/aa0526c1-injected-${process.pid}-${Date.now()}`
		const payload = `literal ; $(touch ${marker}) \`touch ${marker}\` | touch ${marker}`
		try {
			await dispatchRunCommands(tool, { commands: [{ command: "/usr/bin/printf", args: ["%s", payload] }] })
			const observed = await observeTerminal(statusTool, jobIds[0])
			expect(observed.state).toBe("exited")
			expect(observed.exitCode).toBe(0)
			expect(observed.stdout).toBe(payload)
			expect(fs.existsSync(marker)).toBe(false)
		} finally {
			await manager.dispose()
		}
	})

	it("A1: repeated/same argv and same label never collapse separate occurrences", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { starts, jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		const same = { command: "/usr/bin/printf", args: ["SAME"] }
		try {
			await dispatchRunCommands(tool, { commands: [same] })
			await dispatchRunCommands(tool, { commands: [same] })
			expect(starts.length).toBe(2)
			expect(jobIds[0]).not.toBe(jobIds[1])
			const a = await observeTerminal(statusTool, jobIds[0])
			const b = await observeTerminal(statusTool, jobIds[1])
			expect(a.jobId).toBe(jobIds[0])
			expect(b.jobId).toBe(jobIds[1])
			expect(a.stdout).toContain("SAME")
			expect(b.stdout).toContain("SAME")
		} finally {
			await manager.dispose()
		}
	})

	it("A2: exit zero, nonzero FAIL report, signal, deadline and cancellation are distinct truthful terminal facts", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager, { waitBudgetMs: 0, deadlineMs: 1_200 })
		const statusTool = createCommandStatusTool(manager)
		try {
			await dispatchRunCommands(tool, {
				commands: [{ command: "/bin/sh", args: ["-c", "sleep 0.1; printf 'ZERO'; exit 0"] }],
			})
			const zero = await observeTerminal(statusTool, jobIds[0])
			expect(zero.state).toBe("exited")
			expect(zero.exitCode).toBe(0)
			expect(zero.stdout).toContain("ZERO")

			await dispatchRunCommands(tool, {
				commands: [{ command: "/bin/sh", args: ["-c", 'sleep 0.1; printf \'{"verdict":"FAIL"}\'; exit 7'] }],
			})
			const nonzero = await observeTerminal(statusTool, jobIds[1])
			expect(nonzero.state).toBe("exited")
			expect(nonzero.exitCode).toBe(7)
			expect(nonzero.stdout).toContain('"verdict":"FAIL"')

			await dispatchRunCommands(tool, { commands: [{ command: "/bin/sh", args: ["-c", "sleep 0.1; kill -TERM $$"] }] })
			const signaled = await observeTerminal(statusTool, jobIds[2])
			// Incumbent truthful classification: a self-inflicted signal death with no
			// host deadline/cancel reports state "exited", no exit code, and the signal.
			expect(signaled.state).toBe("exited")
			expect(signaled.exitCode).toBeUndefined()
			expect(signaled.signal).toBe("SIGTERM")

			await dispatchRunCommands(tool, { commands: [{ command: "/bin/sleep", args: ["5"] }] })
			const deadline = await observeTerminal(statusTool, jobIds[3])
			expect(deadline.state).toBe("deadline_exceeded")
			expect(deadline.exitCode).toBeUndefined()

			await dispatchRunCommands(tool, { commands: [{ command: "/bin/sleep", args: ["5"] }] })
			const cancelJob = jobIds[4]
			await manager.cancel({ jobId: cancelJob, origin: "test:cancel" })
			const cancelled = await observeTerminal(statusTool, cancelJob)
			expect(cancelled.state).toBe("cancelled")
		} finally {
			await manager.dispose()
		}
	})

	it("A2: empty output and unavailable output are distinguished", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		try {
			await dispatchRunCommands(tool, { commands: [{ command: "/bin/sh", args: ["-c", "sleep 0.05; exit 0"] }] })
			const empty = await observeTerminal(statusTool, jobIds[0])
			expect(empty.state).toBe("exited")
			expect(empty.exitCode).toBe(0)
			expect(empty.stdout).toBe("")
			const unknown = (await statusTool.execute({ jobId: "no-such-job-c1", waitMs: 0 }, {
				agentId: "agent-c1",
				iteration: 1,
			} as never)) as StatusOutput[]
			expect(unknown[0].ok).toBe(false)
			expect(unknown[0].error).toContain("unknown_job")
		} finally {
			await manager.dispose()
		}
	})

	it("A2: producer-vs-wrapper — outer success is not inner child success", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		try {
			const producer = { command: "/bin/sh", args: ["-c", "printf 'INNER-FAIL'; exit 7"] }
			const wrapper = {
				command: "/bin/sh",
				args: ["-c", "/bin/sh -c 'printf \"INNER-FAIL\"; exit 7'; exit 0"],
			}
			await dispatchRunCommands(tool, { commands: [wrapper] })
			await dispatchRunCommands(tool, { commands: [producer] })
			const outer = await observeTerminal(statusTool, jobIds[0])
			const direct = await observeTerminal(statusTool, jobIds[1])
			expect(outer.state).toBe("exited")
			expect(outer.exitCode).toBe(0)
			expect(direct.state).toBe("exited")
			expect(direct.exitCode).toBe(7)
			expect(outer.stdout).toContain("INNER-FAIL")
		} finally {
			await manager.dispose()
		}
	})

	it("A2: re-observing the existing job never relaunches and start count stays 1", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const { starts, jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		try {
			await dispatchRunCommands(tool, { commands: [{ command: "/bin/sh", args: ["-c", "sleep 0.1; printf 'ONCE'"] }] })
			expect(starts.length).toBe(1)
			const a = await observeTerminal(statusTool, jobIds[0])
			const b = await observeTerminal(statusTool, jobIds[0])
			const c = (await statusTool.execute({ jobId: jobIds[0], waitMs: 0 }, {
				agentId: "agent-c1",
				iteration: 1,
			} as never)) as StatusOutput[]
			expect(starts.length).toBe(1)
			expect(a.exitCode).toBe(0)
			expect(b.stdout).toContain("ONCE")
			expect(c[0].state).toBe(a.state)
		} finally {
			await manager.dispose()
		}
	})

	it("A2: allOutstanding refuses a foreign observer rather than leaking another owner's work", async () => {
		if (!isPosix) return
		const manager = new CommandJobManager()
		const statusTool = createCommandStatusTool(manager, {
			resolveActiveOwner: () => ({ sessionId: "owner-session", taskId: "owner-task" }),
		})
		try {
			const out = (await statusTool.execute({ allOutstanding: true }, {
				agentId: "agent-c1",
				iteration: 1,
				sessionId: "foreign-session",
			} as never)) as StatusOutput[]
			expect(out[0].ok).toBe(false)
			expect(out[0].error).toContain("foreign observer")
		} finally {
			await manager.dispose()
		}
	})
})

// ---------------------------------------------------------------------------
// B — generic exact bounded multi-row result projection (registered inspect_json)
// ---------------------------------------------------------------------------

/** INERT fixture: accepted-receipts index-shaped (CQ S02 analogue). */
const ACCEPTED_INDEX = {
	schema: "cq02c1-accepted-receipts-index-v1",
	entries: [
		{
			acceptanceId: "ACC-1",
			subjectId: "subj.one",
			acceptanceState: "ACCEPTED",
			qualificationScope: "SCOPE_A",
			receiptSha256: "a".repeat(64),
		},
		{
			acceptanceId: "ACC-2",
			subjectId: "subj.two",
			acceptanceState: "REJECTED",
			qualificationScope: "SCOPE_B",
			receiptSha256: "b".repeat(64),
		},
		{
			acceptanceId: "ACC-3",
			subjectId: "subj.three",
			acceptanceState: "ACCEPTED",
			qualificationScope: "SCOPE_C",
			receiptSha256: "c".repeat(64),
		},
	],
}

function projectRequest(overrides: Record<string, unknown>): unknown {
	return {
		operationId: "proj",
		content: JSON.stringify(ACCEPTED_INDEX),
		mode: "project",
		location: ["entries"],
		keyField: "acceptanceId",
		expectedKeys: ["ACC-3", "ACC-1", "ACC-2"],
		fields: ["subjectId", "acceptanceState", "qualificationScope"],
		...overrides,
	}
}

function byKey(result: StructuredInspectionResult): Record<string, { status: string; values: Record<string, string> }> {
	const out: Record<string, { status: string; values: Record<string, string> }> = {}
	for (const row of result.projectedRows ?? []) {
		const values: Record<string, string> = {}
		for (const field of row.fields ?? []) values[field.field] = `${field.outcome}:${field.value ?? ""}`
		out[row.key] = { status: row.status, values }
	}
	return out
}

describe("B — exact bounded multi-row key projection through registered inspect_json", () => {
	it("B: the tool is registered with the exact name and closed strict schema", () => {
		const tool = createStructuredDataInspectionTool()
		expect(tool.name).toBe(STRUCTURED_DATA_INSPECTION_TOOL_NAME)
		const schema = JSON.stringify((tool as { inputSchema?: unknown }).inputSchema ?? {})
		expect(schema).not.toMatch(/"(path|uri|ref|root|grant|commandToRun)"/)
	})

	it("B: exact keyed projection matches independently declared rows, declared order, no extras", () => {
		const result = runStructuredDataInspectionToolRequest(projectRequest({}))
		expect(result.status).toBe("complete")
		expect(result.reason).toBe("none")
		expect(result.dataScope).toBe("caller_supplied_content_only")
		expect(result.unexpectedKeyCount).toBe(0)
		expect(result.unkeyedRowCount).toBe(0)
		expect((result.projectedRows ?? []).map((r) => r.key)).toEqual(["ACC-3", "ACC-1", "ACC-2"])
		const m = byKey(result)
		expect(m["ACC-3"].status).toBe("present")
		expect(m["ACC-3"].values).toEqual({
			subjectId: 'present:"subj.three"',
			acceptanceState: 'present:"ACCEPTED"',
			qualificationScope: 'present:"SCOPE_C"',
		})
		expect(m["ACC-1"].values.acceptanceState).toBe('present:"ACCEPTED"')
		expect(m["ACC-2"].values.acceptanceState).toBe('present:"REJECTED"')
		// Uninstructed heavy fields are NOT projected (exactness + boundedness).
		expect(JSON.stringify(result)).not.toContain("receiptSha256")
	})

	it("B: row order does not change keyed identity or values", () => {
		const reordered = {
			schema: ACCEPTED_INDEX.schema,
			entries: [ACCEPTED_INDEX.entries[2], ACCEPTED_INDEX.entries[0], ACCEPTED_INDEX.entries[1]],
		}
		const result = runStructuredDataInspectionToolRequest(projectRequest({ content: JSON.stringify(reordered) }))
		expect(result.status).toBe("complete")
		const m = byKey(result)
		expect(m["ACC-3"].values.acceptanceState).toBe('present:"ACCEPTED"')
		expect(m["ACC-1"].values.qualificationScope).toBe('present:"SCOPE_A"')
	})

	it("B: missing expected key, extra key, duplicate key, duplicate requested key are distinct and truthful", () => {
		const missing = runStructuredDataInspectionToolRequest(projectRequest({ expectedKeys: ["ACC-1", "ACC-9"] }))
		expect(missing.status).toBe("missing")
		expect(missing.reason).toBe("record_not_found")
		expect(byKey(missing)["ACC-9"].status).toBe("absent")

		const extra = runStructuredDataInspectionToolRequest(projectRequest({ expectedKeys: ["ACC-1", "ACC-2"] }))
		expect(extra.unexpectedKeyCount).toBe(1)
		expect(extra.unexpectedKeys).toEqual(["ACC-3"])

		const dupContent = JSON.stringify({
			entries: [
				{ k: "K1", v: 1 },
				{ k: "K1", v: 2 },
			],
		})
		const dup = runStructuredDataInspectionToolRequest(
			projectRequest({ content: dupContent, keyField: "k", expectedKeys: ["K1"], fields: ["v"] }),
		)
		expect(dup.status).toBe("ambiguous")
		expect(byKey(dup)["K1"].status).toBe("duplicate")
		expect(byKey(dup)["K1"].values).toEqual({})

		const dupReq = runStructuredDataInspectionToolRequest(projectRequest({ expectedKeys: ["ACC-1", "ACC-1"] }))
		expect(dupReq.status).toBe("refused")
		expect(dupReq.reason).toBe("request_invalid")
	})

	it("B: missing field vs valid null are distinguished; irrelevant nested verdict is not first-visited", () => {
		const content = JSON.stringify({
			entries: [
				{ k: "K1", state: null, verdict: { nested: { state: "DEEP" } } },
				{ k: "K2", state: "OK" },
			],
		})
		const result = runStructuredDataInspectionToolRequest(
			projectRequest({ content, keyField: "k", expectedKeys: ["K1"], fields: ["state", "absentField"] }),
		)
		const fields = byKey(result)["K1"].values
		expect(fields["state"]).toBe("present:null")
		expect(fields["absentField"]).toBe("absent:")
		expect(JSON.stringify(result)).not.toContain("DEEP")
	})

	it("B: empty expectation is valid only as an explicit empty roster; nonempty report surfaces extras", () => {
		const emptyReport = runStructuredDataInspectionToolRequest(
			projectRequest({ content: JSON.stringify({ entries: [] }), expectedKeys: [] }),
		)
		expect(emptyReport.status).toBe("complete")
		expect(emptyReport.projectedRows).toEqual([])
		const nonEmpty = runStructuredDataInspectionToolRequest(projectRequest({ expectedKeys: [] }))
		expect(nonEmpty.unexpectedKeyCount).toBe(3)
		expect(nonEmpty.projectedRows).toEqual([])
	})

	it("B: input/shape/limit negative controls are refused or unsupported, never false success", () => {
		const malformed = runStructuredDataInspectionToolRequest(projectRequest({ content: "{not json" }))
		expect(malformed.status).toBe("malformed")
		const wrongShape = runStructuredDataInspectionToolRequest(projectRequest({ location: ["schema"] }))
		expect(wrongShape.status).toBe("unsupported")
		const dotKey = runStructuredDataInspectionToolRequest(projectRequest({ keyField: "acceptanceId.x" }))
		expect(dotKey.status).toBe("refused")
		expect(dotKey.reason).toBe("request_invalid")
		const resourceAttempt = runStructuredDataInspectionToolRequest(projectRequest({ path: "/etc/passwd" }))
		expect(resourceAttempt.status).toBe("refused")
		expect(resourceAttempt.reason).toBe("request_invalid")
		const incomplete = runStructuredDataInspectionToolRequest(projectRequest({}), {
			...DEFAULT_STRUCTURED_INSPECTION_LIMITS,
			maxRecordScan: 2,
		})
		expect(incomplete.status).toBe("unsupported")
		expect(incomplete.reason).toBe("output_budget_exceeded")
	})

	it("B: record mode cannot claim unique completeness from a one-hit prefix with an unscanned suffix", () => {
		const rows: Array<{ id: string; state: string }> = Array.from({ length: 10 }, (_, i) => ({
			id: `row.${i}`,
			state: "PENDING",
		}))
		rows[2].state = "DUP"
		rows[8].state = "DUP"
		const content = JSON.stringify({ rows })
		const request = {
			operationId: "rec",
			content,
			mode: "record" as const,
			location: ["rows"],
			match: { field: "state", value: "DUP" },
		}
		const limited = runStructuredDataInspectionToolRequest(request, {
			...DEFAULT_STRUCTURED_INSPECTION_LIMITS,
			maxRecordScan: 5,
		})
		expect(limited.status).not.toBe("complete")
		expect(limited.record).toBeUndefined()
		const full = runStructuredDataInspectionToolRequest(request)
		expect(full.status).toBe("ambiguous")
		expect(full.reason).toBe("record_ambiguous")
	})

	it("B: non-CQ reuse — the same registered path projects an independent non-CQ keyed report", () => {
		const deploy = {
			targets: [
				{ targetId: "eu-west", outcome: "PASS", replicas: 3 },
				{ targetId: "us-east", outcome: "FAIL", replicas: 0 },
			],
		}
		const result = runStructuredDataInspectionToolRequest({
			operationId: "non-cq",
			content: JSON.stringify(deploy),
			mode: "project",
			location: ["targets"],
			keyField: "targetId",
			expectedKeys: ["eu-west", "us-east"],
			fields: ["outcome", "replicas"],
		})
		expect(result.status).toBe("complete")
		const m = byKey(result)
		expect(m["eu-west"].values.outcome).toBe('present:"PASS"')
		expect(m["us-east"].values.outcome).toBe('present:"FAIL"')
		expect(m["us-east"].values.replicas).toBe("present:0")
	})
})

// ---------------------------------------------------------------------------
// W3 correspondence: emit production rows from the REAL registered seams for
// the independent comparator against the compiled oracle
// (aa0526c1.generic-execution-and-structured-results.oracle.dfy).
// ---------------------------------------------------------------------------

describe("W3 correspondence — production rows from real seams", () => {
	it("emits AA0526C1 production rows derived from real dispatch/observation and projection", async () => {
		if (!isPosix) return
		const rows: string[] = []
		const emit = (key: string, fields: Record<string, string | boolean | number>) => {
			const parts = Object.entries(fields).map(([k, v]) => `${k}=${String(v)}`)
			rows.push(`AA0526C1_ROW|${key}|${parts.join("|")}`)
		}
		const observationComplete = (
			ack: boolean,
			state: string | undefined,
			exitCode: number | undefined,
			truncated: boolean | undefined,
		) => ack && state === "exited" && exitCode === 0 && truncated === false
		const captureComplete = (truncated: boolean | undefined) => truncated === false

		const manager = new CommandJobManager()
		const { starts, jobIds } = instrumentStart(manager)
		const tool = makeRunCommandsTool(manager)
		const statusTool = createCommandStatusTool(manager)
		try {
			await dispatchRunCommands(tool, {
				commands: [{ command: "/bin/sh", args: ["-c", "sleep 0.05; printf 'OK'; exit 0"] }],
			})
			const zero = await observeTerminal(statusTool, jobIds[0])
			emit("G2.observation.exitZeroComplete", {
				observationComplete: observationComplete(zero.ok, zero.state, zero.exitCode, zero.outputTruncated),
			})

			await dispatchRunCommands(tool, {
				commands: [{ command: "/bin/sh", args: ["-c", 'sleep 0.05; printf \'{"verdict":"FAIL"}\'; exit 7'] }],
			})
			const nz = await observeTerminal(statusTool, jobIds[1])
			emit("G1.ack.nonSuccessMember", {
				observationComplete: observationComplete(nz.ok, nz.state, nz.exitCode, nz.outputTruncated),
			})
			emit("G2.capture.nonzeroCompleteFailReport", {
				captureComplete: captureComplete(nz.outputTruncated),
				observationComplete: observationComplete(nz.ok, nz.state, nz.exitCode, nz.outputTruncated),
			})

			await dispatchRunCommands(tool, {
				commands: [{ command: "/bin/sh", args: ["-c", "/bin/sh -c 'printf X; exit 7'; exit 0"] }],
			})
			const outer = await observeTerminal(statusTool, jobIds[2])
			const producerExitObserved = false
			const producerSuccess = producerExitObserved && outer.exitCode === 0
			emit("G2.wrapper.displayedZeroUnobservedProducer", { producerSuccess })

			const startsBefore = starts.length
			await dispatchRunCommands(tool, { commands: [{ command: "/usr/bin/printf", args: ["L"] }] })
			emit("G1.dispatch.correlatedAuthorized", { mayLaunch: starts.length === startsBefore + 1 })
		} finally {
			await manager.dispose()
		}

		// G3 projection rows from the REAL registered inspect_json.
		const exact = runStructuredDataInspectionToolRequest(projectRequest({}))
		emit("G3.exact", { keyedExact: exact.status === "complete" && exact.unexpectedKeyCount === 0 })
		const partial = runStructuredDataInspectionToolRequest(projectRequest({}), {
			...DEFAULT_STRUCTURED_INSPECTION_LIMITS,
			maxRecordScan: 2,
		})
		emit("G3.partialScan", { keyedExact: partial.status === "complete" })
		const dupContent = JSON.stringify({
			entries: [
				{ k: "A", v: "1" },
				{ k: "A", v: "2" },
			],
		})
		const dup = runStructuredDataInspectionToolRequest(
			projectRequest({ content: dupContent, keyField: "k", expectedKeys: ["A"], fields: ["v"] }),
		)
		emit("G3.duplicate", { keyedExact: dup.status === "complete" })
		const extra = runStructuredDataInspectionToolRequest(projectRequest({ expectedKeys: ["ACC-1", "ACC-2"] }))
		emit("G3.extra", { keyedExact: extra.unexpectedKeyCount === 0 })
		const missing = runStructuredDataInspectionToolRequest(projectRequest({ expectedKeys: ["ACC-1", "ACC-9"] }))
		emit("G3.missing", { keyedExact: missing.status === "complete" })

		const recRows: Array<{ id: string; state: string }> = Array.from({ length: 10 }, (_, i) => ({
			id: `row.${i}`,
			state: "PENDING",
		}))
		recRows[2].state = "DUP"
		recRows[8].state = "DUP"
		const recReq = {
			operationId: "rec",
			content: JSON.stringify({ rows: recRows }),
			mode: "record" as const,
			location: ["rows"],
			match: { field: "state", value: "DUP" },
		}
		const recLimited = runStructuredDataInspectionToolRequest(recReq, {
			...DEFAULT_STRUCTURED_INSPECTION_LIMITS,
			maxRecordScan: 5,
		})
		const recFull = runStructuredDataInspectionToolRequest(recReq)
		emit("G3.oneHitBeforeUnscannedSuffix", {
			totalHits: recFull.status === "ambiguous" ? 2 : recFull.status === "complete" ? 1 : 0,
			unique: recLimited.status === "complete",
		})

		const cq = runStructuredDataInspectionToolRequest(projectRequest({}))
		const nonCq = runStructuredDataInspectionToolRequest({
			operationId: "nc",
			content: JSON.stringify({
				targets: [
					{ targetId: "eu-west", outcome: "PASS" },
					{ targetId: "us-east", outcome: "FAIL" },
				],
			}),
			mode: "project",
			location: ["targets"],
			keyField: "targetId",
			expectedKeys: ["eu-west", "us-east"],
			fields: ["outcome"],
		})
		emit("G5.sameRelationTwoDomains", { cqExact: cq.status === "complete", nonCqExact: nonCq.status === "complete" })

		emit("G6.exactProjectionImpliesVisited", {
			fullyVisited: exact.status === "complete" || exact.status === "missing" || exact.status === "ambiguous",
		})

		const outPath = process.env.AA0526C1_OUT
		if (outPath) fs.writeFileSync(outPath, `${rows.join("\n")}\n`)

		const map = new Map(
			rows.map((line) => {
				const [, key, ...rest] = line.split("|")
				return [key, rest]
			}),
		)
		expect(map.get("G2.observation.exitZeroComplete")).toEqual(["observationComplete=true"])
		expect(map.get("G2.capture.nonzeroCompleteFailReport")).toEqual(["captureComplete=true", "observationComplete=false"])
		expect(map.get("G3.exact")).toEqual(["keyedExact=true"])
		expect(map.get("G3.partialScan")).toEqual(["keyedExact=false"])
		expect(map.get("G3.oneHitBeforeUnscannedSuffix")).toEqual(["totalHits=2", "unique=false"])
	})
})
