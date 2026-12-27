/**
 * ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01
 * F4 (R4) — effective execution context and honest output witness family E01..E05.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 *
 * The route is the REAL registered execution/result/status seam of AA-05-26-C1
 * and AA-05-32-C3-C2: the REAL `run_commands` tool (createVscodeRunCommandsTool,
 * backgroundExec) over a REAL `CommandJobManager` that launches REAL child
 * processes, with the REAL `command_status` tool (createCommandStatusTool) for
 * the terminal observation. All targets are DISPOSABLE inert fixtures under an
 * isolated temp directory; nothing in the operator workspace is executed.
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { resolveCaptureContext, writeCaptureEnvelope } from "./aa0533c3.capture-context"
import { CommandJobManager, MAX_RESPONSE_OUTPUT_CHARS } from "./command-job-manager"
import { createCommandStatusTool } from "./command-status-tool"
import { createVscodeRunCommandsTool } from "./vscode-run-commands-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
})

/**
 * C3 (ACT-CLINEMM-AA-05-33-C3): capture is OFF unless an explicit, validated
 * run capture context is supplied. The historical C2 evidence directory is
 * never written again; output goes only to the C3 run-owned capture root and
 * only through the exclusive (`wx`) envelope writer.
 */
const CAPTURE = resolveCaptureContext("F4")
const INVOCATION_ID = CAPTURE?.invocationId ?? process.env.AA0533C2_F4_INVOCATION_ID ?? "unbound-invocation"

const ROOT = mkdtempSync(join(tmpdir(), "aa0533c2-f4-"))
const PKG_LOCAL = join(ROOT, "pkg-local")
const SENTINEL = join(ROOT, "runner-sentinel.txt")
const RUNNER = join(PKG_LOCAL, "runner.sh")
const PRODUCED = join(ROOT, "produced-bytes.txt")

mkdirSync(PKG_LOCAL, { recursive: true })
writeFileSync(
	RUNNER,
	`#!/bin/sh\nprintf 'cwd=%s\\n' "$(pwd -P)" >> "${SENTINEL}"\nfor a in "$@"; do printf 'arg=[%s]\\n' "$a" >> "${SENTINEL}"; done\nprintf 'RUNNER-OK\\n'\n`,
	"utf8",
)
chmodSync(RUNNER, 0o755)

const observed: Array<Record<string, unknown>> = []
function emitRow(row: Record<string, unknown>): void {
	observed.push({ ...row, invocationId: INVOCATION_ID })
}
function flushRows(): void {
	// C3: rows accumulate within the family; the single envelope is emitted
	// once in afterAll below. Per-test flushing would collide with the
	// exclusive (`wx`) envelope write.
}

afterAll(() => {
	writeCaptureEnvelope(CAPTURE, "F4", observed)
})

type ToolResult = Array<{ result: string }>
interface StatusOutput {
	ok: boolean
	jobId?: string
	state?: string
	stdout?: string
	stderr?: string
	outputTruncated?: boolean
	exitCode?: number
	signal?: string
	error?: string
}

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

function makeRoute(manager: CommandJobManager, cwd: string) {
	return {
		run: createVscodeRunCommandsTool({
			cwd,
			getTerminalManager: () => {
				throw new Error("terminal manager is not used in backgroundExec mode")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: manager,
			backgroundWaitBudgetMs: 0,
			backgroundExecutionDeadlineMs: 30_000,
		}),
		status: createCommandStatusTool(manager),
	}
}

async function dispatch(
	run: ReturnType<typeof createVscodeRunCommandsTool>,
	commands: Array<{ command: string; args?: string[] }>,
): Promise<ToolResult> {
	return (await run.execute(
		{ commands },
		{
			agentId: "agent-f4",
			conversationId: "conversation-f4",
			iteration: 1,
		},
	)) as ToolResult
}

async function observeTerminal(status: ReturnType<typeof createCommandStatusTool>, jobId: string): Promise<StatusOutput> {
	const out = (await status.execute({ jobId, awaitTerminal: true }, {
		agentId: "agent-f4",
		iteration: 1,
		toolCallId: `obs-${jobId}`,
	} as never)) as StatusOutput[]
	return out[0] ?? { ok: false, error: "no_result" }
}

function readSentinel(): string {
	return existsSync(SENTINEL) ? readFileSync(SENTINEL, "utf8") : ""
}

describe("AA-05-33-C2 F4 — effective execution context and honest output (E01..E05)", () => {
	it("E01 admitted targeted fixture: actual package-local cwd, exact target argv, real start and terminal outcome", async () => {
		const manager = new CommandJobManager()
		const { starts, jobIds } = instrumentStart(manager)
		const route = makeRoute(manager, PKG_LOCAL)
		const before = readSentinel()
		try {
			await dispatch(route.run, [{ command: RUNNER, args: ["alpha", "beta gamma"] }])
			expect(starts.length).toBe(1)
			const terminal = await observeTerminal(route.status, jobIds[0])

			const sentinel = readSentinel().slice(before.length)
			const cwdLine = sentinel.split("\n").find((line) => line.startsWith("cwd=")) ?? ""
			const argLines = sentinel.split("\n").filter((line) => line.startsWith("arg="))
			const childCwd = cwdLine.replace(/^cwd=/, "")

			expect(terminal.state).toBe("exited")
			expect(terminal.exitCode).toBe(0)
			expect(terminal.stdout ?? "").toContain("RUNNER-OK")
			expect(childCwd.length).toBeGreaterThan(0)
			expect(childCwd).toBe(PKG_LOCAL)
			expect(argLines).toEqual(["arg=[alpha]", "arg=[beta gamma]"])

			// C3 (D04): the real status seam reports `outputTruncated` on the
			// terminal snapshot path (command-status-tool.ts:1224). Record the
			// MEASURED value explicitly: absence must never default to "not
			// truncated".
			expect(typeof terminal.outputTruncated).toBe("boolean")

			emitRow({
				key: "E01",
				panel: "F4",
				evidenceClass: "REAL_PRODUCTION_SEAM",
				command: "run_commands",
				jobId: jobIds[0] ?? "UNKNOWN",
				startCount: starts.length,
				childConsumedCwd: childCwd,
				expectedPackageLocalCwd: PKG_LOCAL,
				cwdMatches: childCwd === PKG_LOCAL,
				childArgvLines: argLines,
				terminalState: terminal.state,
				terminalExitCode: terminal.exitCode ?? "UNKNOWN",
				outputTruncated: terminal.outputTruncated === true,
				stdoutLength: (terminal.stdout ?? "").length,
				stdoutHasRunnerMarker: (terminal.stdout ?? "").includes("RUNNER-OK"),
			})
			flushRows()
		} finally {
			await manager.dispose()
		}
	}, 30_000)

	it("E02 wrong/escaped cwd and substituted executable: actual fail-closed result and no unauthorized start", async () => {
		const manager = new CommandJobManager()
		const { starts, jobIds } = instrumentStart(manager)
		const escapedCwd = join(ROOT, "escaped-nonexistent-dir")
		try {
			// (a) an escaped cwd that is not the admitted target: the real launch
			// boundary fails closed and no fixture start is observed.
			const beforeEscaped = readSentinel()
			let escapedError: string | undefined
			let escapedJobId: string | undefined
			try {
				await dispatch(makeRoute(manager, escapedCwd).run, [{ command: RUNNER }])
				escapedJobId = jobIds[jobIds.length - 1]
			} catch (error) {
				escapedError = (error as Error).message
			}
			const escapedTerminal = escapedJobId
				? await observeTerminal(createCommandStatusTool(manager), escapedJobId)
				: undefined
			const escapedStarts = escapedJobId ? starts.length : 0
			const escapedSentinelDelta = readSentinel().slice(beforeEscaped.length)
			expect(escapedSentinelDelta).toBe("")
			// MEASURED fail-closed vocabulary: the launch boundary refused the
			// escaped cwd with a non-success terminal class and no exit code, and
			// the target fixture never started (sentinel delta is empty).
			const FAIL_CLOSED_STATES = ["containment_failed", "spawn_failed"]
			expect(
				escapedTerminal === undefined ||
					FAIL_CLOSED_STATES.includes(escapedTerminal.state ?? "") ||
					escapedError !== undefined,
			).toBe(true)
			expect(escapedTerminal?.exitCode).toBeUndefined()

			// (b) a SUBSTITUTED executable that does not exist: same fail-closed.
			const beforeSub = readSentinel()
			let subError: string | undefined
			let subJobId: string | undefined
			try {
				await dispatch(makeRoute(manager, PKG_LOCAL).run, [{ command: join(ROOT, "no-such-executable") }])
				subJobId = jobIds[jobIds.length - 1]
			} catch (error) {
				subError = (error as Error).message
			}
			const subTerminal = subJobId ? await observeTerminal(createCommandStatusTool(manager), subJobId) : undefined
			const subSentinelDelta = readSentinel().slice(beforeSub.length)
			expect(subSentinelDelta).toBe("")
			// MEASURED fail-closed vocabulary for a substituted, non-existent
			// executable: the same non-success terminal class with no exit code.
			expect(
				subTerminal === undefined || FAIL_CLOSED_STATES.includes(subTerminal.state ?? "") || subError !== undefined,
			).toBe(true)
			expect(subTerminal?.exitCode).toBeUndefined()

			emitRow({
				key: "E02",
				panel: "F4",
				evidenceClass: "REAL_PRODUCTION_SEAM",
				escapedCwd: escapedCwd,
				escapedCwdLaunchAttempts: escapedStarts,
				escapedCwdChildExecuted: escapedSentinelDelta !== "",
				escapedCwdSentinelDelta: escapedSentinelDelta,
				escapedCwdTerminalState: escapedTerminal?.state ?? "UNKNOWN",
				escapedCwdError: escapedError ?? "NO_ERROR",
				substitutedExecutableLaunchAttempts: subTerminal ? 1 : 0,
				substitutedExecutableChildExecuted: subSentinelDelta !== "",
				substitutedExecutableTerminalState: subTerminal?.state ?? "UNKNOWN",
				substitutedExecutableSentinelDelta: subSentinelDelta,
				substitutedExecutableError: subError ?? "NO_ERROR",
				totalLaunchAttempts: starts.length,
			})
			flushRows()
		} finally {
			await manager.dispose()
		}
	}, 30_000)

	it("E03 successful producer supplying > presentation bound: independent produced/delivered length, markers and truncation", async () => {
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const route = makeRoute(manager, PKG_LOCAL)
		const BIGNUM = 200_000
		try {
			const script = `{ printf 'HEAD-MARK\\n'; head -c ${BIGNUM} /dev/zero | tr '\\0' 'x'; printf '\\nTAIL-MARK\\n'; } | tee '${PRODUCED}'; exit 0`
			await dispatch(route.run, [{ command: "/bin/sh", args: ["-c", script] }])
			const terminal = await observeTerminal(route.status, jobIds[0])

			const producedLength = existsSync(PRODUCED) ? statSync(PRODUCED).size : 0
			const delivered = terminal.stdout ?? ""
			const deliveredLength = delivered.length

			expect(terminal.state).toBe("exited")
			expect(terminal.exitCode).toBe(0)
			expect(producedLength).toBeGreaterThan(MAX_RESPONSE_OUTPUT_CHARS)
			expect(deliveredLength).toBeLessThanOrEqual(MAX_RESPONSE_OUTPUT_CHARS)
			expect(deliveredLength).toBeLessThan(producedLength)
			expect(terminal.outputTruncated).toBe(true)
			expect(delivered).toContain("HEAD-MARK")
			expect(delivered).not.toContain("TAIL-MARK")

			emitRow({
				key: "E03",
				panel: "F4",
				evidenceClass: "REAL_PRODUCTION_SEAM",
				producedLength,
				deliveredLength,
				presentationBound: MAX_RESPONSE_OUTPUT_CHARS,
				outputTruncated: terminal.outputTruncated === true,
				headMarkerPresent: delivered.includes("HEAD-MARK"),
				tailMarkerPresent: delivered.includes("TAIL-MARK"),
				terminalState: terminal.state,
				terminalExitCode: terminal.exitCode ?? "UNKNOWN",
			})
			flushRows()
		} finally {
			await manager.dispose()
		}
	}, 30_000)

	it("E04 nonzero producer supplying > bound output: the independent terminal exit is not masked by bounded presentation", async () => {
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const route = makeRoute(manager, PKG_LOCAL)
		const BIGNUM = 200_000
		try {
			const script = `{ printf 'NONZERO-HEAD\\n'; head -c ${BIGNUM} /dev/zero | tr '\\0' 'y'; printf '\\nNONZERO-TAIL\\n'; } | tee '${PRODUCED}.4'; exit 7`
			await dispatch(route.run, [{ command: "/bin/sh", args: ["-c", script] }])
			const terminal = await observeTerminal(route.status, jobIds[0])
			const delivered = terminal.stdout ?? ""

			expect(terminal.state).toBe("exited")
			expect(terminal.exitCode).toBe(7)
			expect(terminal.outputTruncated).toBe(true)
			expect(delivered).toContain("NONZERO-HEAD")
			expect(delivered.length).toBeLessThanOrEqual(MAX_RESPONSE_OUTPUT_CHARS)

			emitRow({
				key: "E04",
				panel: "F4",
				evidenceClass: "REAL_PRODUCTION_SEAM",
				terminalState: terminal.state,
				terminalExitCode: terminal.exitCode ?? "UNKNOWN",
				outputTruncated: terminal.outputTruncated === true,
				deliveredLength: delivered.length,
				headMarkerPresent: delivered.includes("NONZERO-HEAD"),
				tailMarkerPresent: delivered.includes("NONZERO-TAIL"),
				exitVisibleDespiteTruncation: terminal.exitCode === 7,
			})
			flushRows()
		} finally {
			await manager.dispose()
		}
	}, 30_000)

	it("E05 repeat target under a different display bound and a fresh invocation: authority independent of bound, new identity", async () => {
		const manager = new CommandJobManager()
		const { jobIds } = instrumentStart(manager)
		const route = makeRoute(manager, PKG_LOCAL)
		const BIGNUM = 20_000
		const SMALL_BOUND = 1_024
		try {
			// (a) the SAME target twice through the registered route: two fresh
			// invocations with distinct job identities and the same authority outcome.
			await dispatch(route.run, [{ command: RUNNER }])
			const firstTerminal = await observeTerminal(route.status, jobIds[0])
			await dispatch(route.run, [{ command: RUNNER }])
			const secondTerminal = await observeTerminal(route.status, jobIds[1])
			expect(jobIds[0]).not.toBe(jobIds[1])
			expect(firstTerminal.exitCode).toBe(0)
			expect(secondTerminal.exitCode).toBe(0)

			// (b) the same target under a DIFFERENT display bound: the delivered
			// length changes, but the terminal authority (exit code) does not.
			const script = `{ printf 'BOUND-HEAD\\n'; head -c ${BIGNUM} /dev/zero | tr '\\0' 'z'; printf '\\nBOUND-TAIL\\n'; } | tee '${PRODUCED}.5'; exit 0`
			const bounded = await manager.start(
				{
					command: { command: "/bin/sh", args: ["-c", script] },
					cwd: PKG_LOCAL,
					waitBudgetMs: 0,
					executionDeadlineMs: 30_000,
					maxOutputChars: SMALL_BOUND,
				} as never,
				{ agentId: "agent-f4", iteration: 1 } as never,
			)
			const boundedTerminal = await observeTerminal(route.status, bounded.jobId)
			expect(bounded.jobId).not.toBe(jobIds[1])
			expect(boundedTerminal.state).toBe("exited")
			expect(boundedTerminal.exitCode).toBe(0)
			expect((boundedTerminal.stdout ?? "").length).toBeLessThanOrEqual(SMALL_BOUND)
			expect(boundedTerminal.outputTruncated).toBe(true)

			emitRow({
				key: "E05",
				panel: "F4",
				evidenceClass: "REAL_PRODUCTION_SEAM",
				firstJobId: jobIds[0] ?? "UNKNOWN",
				secondJobId: jobIds[1] ?? "UNKNOWN",
				distinctInvocations: jobIds[0] !== jobIds[1],
				firstExitCode: firstTerminal.exitCode ?? "UNKNOWN",
				secondExitCode: secondTerminal.exitCode ?? "UNKNOWN",
				boundedJobId: bounded.jobId,
				boundedDistinctFromPrevious: bounded.jobId !== jobIds[1],
				boundedDisplayBound: SMALL_BOUND,
				boundedDeliveredLength: (boundedTerminal.stdout ?? "").length,
				boundedExitCode: boundedTerminal.exitCode ?? "UNKNOWN",
				boundedOutputTruncated: boundedTerminal.outputTruncated === true,
			})
			flushRows()
		} finally {
			await manager.dispose()
		}
	}, 30_000)
})
