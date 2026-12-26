import { CommandExitError, CommandSpawnError, CommandTerminationError } from "@cline/core"
import { readVerifiedObservationIdentities } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ITelemetryProvider } from "@/services/telemetry/providers/ITelemetryProvider"
import { createVscodeRunCommandsTool } from "./vscode-run-commands-tool"
import { getEffectiveTerminalExecutionMode } from "./vscode-terminal-execution-mode"

const mocks = vi.hoisted(() => ({
	/**
	 * ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's background execution
	 * path is owned by the host-owned `CommandJobManager` (the fork's
	 * terminal execution coordination authority), NOT by the SDK's
	 * `createShellExecutor` that upstream's background path used. The
	 * upstream test mocked `createShellExecutor`, which the merged tool
	 * never calls on the background path, so the mock never intercepted
	 * anything and every assertion failed.
	 *
	 * This mock now stands in for the fork's seam: `CommandJobManager.start`.
	 */
	startBackgroundJob: vi.fn(),
	log: vi.fn<ITelemetryProvider["log"]>(),
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

// Bypass only singleton/host initialization: keep the real capture method and
// provider dispatch so these assertions inspect the emitted telemetry event.
vi.mock("@services/telemetry", async () => {
	const { NoOpTelemetryProvider } = await import("@/services/telemetry/TelemetryProviderFactory")
	const { TelemetryService, TerminalUserInterventionAction } = await import("@/services/telemetry/TelemetryService")
	const provider = new NoOpTelemetryProvider()
	provider.log = mocks.log
	return {
		TerminalUserInterventionAction,
		telemetryService: new TelemetryService([provider], {
			extension_version: "test",
			cline_type: "cline-unit-tests",
			platform: "test-platform",
			platform_version: "1.0.0",
			os_type: "test-os",
			os_version: "test",
			is_remote_workspace: false,
			is_dev: "true",
		}),
	}
})

beforeEach(() => {
	mocks.startBackgroundJob.mockReset()
	mocks.log.mockClear()
})

afterEach(() => {
	vi.unstubAllEnvs()
})

describe.each([
	{ standalone: "true", terminalType: "standalone", requestedMode: "vscodeTerminal" as const },
	{ standalone: "false", terminalType: "vscode", requestedMode: "backgroundExec" as const },
	{ standalone: undefined, terminalType: "vscode", requestedMode: "backgroundExec" as const },
])("background telemetry with IS_STANDALONE=$standalone", ({ standalone, terminalType, requestedMode }) => {
	it.each([
		{ outcome: "success", error: undefined, success: true, dimensions: { exitCode: 0 } },
		{
			outcome: "nonzero exit",
			error: new CommandExitError(7, "command failed"),
			success: false,
			dimensions: { exitCode: 7 },
		},
		{
			outcome: "missing executable",
			error: new CommandSpawnError(Object.assign(new Error("spawn missing-shell ENOENT"), { code: "ENOENT" })),
			success: false,
			dimensions: { errorCode: "ENOENT" },
		},
		{
			outcome: "signal termination",
			error: new CommandTerminationError("SIGTERM", "command interrupted"),
			success: false,
			dimensions: { errorCode: "signal" },
		},
		{
			outcome: "termination without an exit code",
			error: new CommandTerminationError(null, "command interrupted"),
			success: false,
			dimensions: { errorCode: "no_exit_code" },
		},
		{ outcome: "execution error", error: new Error("execution failed"), success: false, dimensions: { errorCode: "other" } },
	])("captures the $outcome event with the actual host label", async ({ error, success, dimensions }) => {
		vi.stubEnv("IS_STANDALONE", standalone)
		// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's background path is
		// driven by the host-owned `CommandJobManager`, so the mock now
		// stands in for `CommandJobManager.start`. A SUCCESSFUL start
		// resolves with a terminal in-band result (the fork's fast path);
		// a FAILING start rejects with the error under test.
		if (error) {
			mocks.startBackgroundJob.mockRejectedValueOnce(error)
		} else {
			mocks.startBackgroundJob.mockResolvedValueOnce({
				jobId: "job-1",
				state: "exited",
				exitCode: 0,
				stdout: "command output",
				stderr: "",
			})
		}
		const getTerminalManager = vi.fn(() => {
			throw new Error("Background mode must not initialize a VS Code terminal")
		})
		// Match session setup: standalone hosts clamp a saved foreground setting
		// to backgroundExec, while VS Code explicitly opts in to background mode.
		const executionMode = getEffectiveTerminalExecutionMode(requestedMode)
		expect(executionMode).toBe("backgroundExec")
		const tool = createVscodeRunCommandsTool({
			cwd: "/workspace",
			getTerminalManager,
			vscodeTerminalExecutionMode: executionMode,
			// ACT-CLINEMM-FORK-UPSTREAM-MERGE01: the fork's background path
			// REQUIRES the host-owned job manager.
			commandJobManager: {
				start: mocks.startBackgroundJob,
			} as never,
		})

		const results = await tool.execute(
			{ commands: ["echo test"] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
		)

		expect(results).toEqual([expect.objectContaining({ success })])
		expect(mocks.startBackgroundJob).toHaveBeenCalledOnce()
		expect(getTerminalManager).not.toHaveBeenCalled()
		expect(mocks.log).toHaveBeenCalledExactlyOnceWith(
			"task.terminal_execution",
			expect.objectContaining({
				success,
				terminalType,
				method: "child_process",
				terminalExecutionMode: "backgroundExec",
				...dimensions,
			}),
		)
		const properties = mocks.log.mock.calls[0][1]
		if ("errorCode" in dimensions) {
			expect(properties).not.toHaveProperty("exitCode")
		} else {
			expect(properties).not.toHaveProperty("errorCode")
		}
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-ESPC-03-C1-C8-COMPLETENESS-PROBE-AND-FINAL-QUALIFICATION-CLOSURE-01
// (R23d) — COMPLETENESS OF THE MANAGED FAST-PATH TERMINAL OBSERVATION AT THE
// REAL PRODUCER -> CONSUMER SEAM.
//
// THE QUESTION
// ------------
// The managed fast path resolves with the job manager's own terminal snapshot,
// which carries `outputTruncated` — the manager's authority that a stream
// DROPPED content before this seam read it. A positive terminal outcome
// (`state: "exited"`, `exitCode: 0`) over a TRUNCATED snapshot is NOT a
// COMPLETE delivered observation, so no trusted identity may be admitted from
// it.
//
// REAL PRODUCTION SEAM: the REAL `createVscodeRunCommandsTool` (its REAL
// `createShellTool` producer, its REAL read-only classification and its REAL
// observation-reporter admission) driven in `backgroundExec` mode and read by
// the REAL `readVerifiedObservationIdentities` consumer. The ONLY injected
// double is `CommandJobManager.start` (the external process authority), whose
// snapshot is fixture input — the reporting and admission are NOT fabricated.
// ---------------------------------------------------------------------------

/** The SAME recognised inspection input for the complete and partial cases. */
const R23D_INSPECTION_COMMAND = "grep -n x src/app.ts"

describe("ESPC-03-C1-C8 / R23d — managed fast-path terminal observation completeness", () => {
	it("R23d: admits a trusted identity for a COMPLETE managed terminal snapshot", async () => {
		vi.stubEnv("IS_STANDALONE", "false")
		mocks.startBackgroundJob.mockResolvedValueOnce({
			jobId: "job-complete",
			state: "exited",
			exitCode: 0,
			stdout: "src/app.ts:1:x marks the spot",
			stderr: "",
			outputTruncated: false,
		})
		const executionMode = getEffectiveTerminalExecutionMode("backgroundExec")
		expect(executionMode).toBe("backgroundExec")
		const tool = createVscodeRunCommandsTool({
			cwd: "/workspace",
			getTerminalManager: () => {
				throw new Error("Background mode must not initialize a VS Code terminal")
			},
			vscodeTerminalExecutionMode: executionMode,
			commandJobManager: { start: mocks.startBackgroundJob } as never,
		})

		const results = await tool.execute(
			{ commands: [R23D_INSPECTION_COMMAND] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
		)

		// The complete positive snapshot has a trusted identity, and the job
		// reference is preserved in the delivered bytes.
		expect(readVerifiedObservationIdentities(results)).toHaveLength(1)
		expect(JSON.stringify(results)).toContain("[command-job-id] job-complete")
	})

	it("R23d: emits NO trusted identity for a TRUNCATED managed terminal snapshot (outputTruncated true)", async () => {
		vi.stubEnv("IS_STANDALONE", "false")
		mocks.startBackgroundJob.mockResolvedValueOnce({
			jobId: "job-truncated",
			state: "exited",
			exitCode: 0,
			stdout: "src/app.ts:1:x marks the spot",
			stderr: "",
			// The job manager's OWN authority that a stream dropped content.
			outputTruncated: true,
		})
		const executionMode = getEffectiveTerminalExecutionMode("backgroundExec")
		expect(executionMode).toBe("backgroundExec")
		const tool = createVscodeRunCommandsTool({
			cwd: "/workspace",
			getTerminalManager: () => {
				throw new Error("Background mode must not initialize a VS Code terminal")
			},
			vscodeTerminalExecutionMode: executionMode,
			commandJobManager: { start: mocks.startBackgroundJob } as never,
		})

		const results = await tool.execute(
			{ commands: [R23D_INSPECTION_COMMAND] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
		)

		// Same terminal success and same job reference contract — but the
		// delivered output is INCOMPLETE, so no trusted identity.
		expect(results).toEqual([expect.objectContaining({ success: true })])
		expect(JSON.stringify(results)).toContain("[command-job-id] job-truncated")
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})

	it("R23e: emits NO trusted identity for a CANCELLED / NON-ZERO managed terminal snapshot", async () => {
		vi.stubEnv("IS_STANDALONE", "false")
		const executionMode = getEffectiveTerminalExecutionMode("backgroundExec")
		for (const snapshot of [
			{ jobId: "job-cancelled", state: "cancelled", exitCode: 130, stdout: "partial", stderr: "", outputTruncated: false },
			{ jobId: "job-nonzero", state: "exited", exitCode: 1, stdout: "failure", stderr: "", outputTruncated: false },
		]) {
			mocks.startBackgroundJob.mockResolvedValueOnce(snapshot)
			const tool = createVscodeRunCommandsTool({
				cwd: "/workspace",
				getTerminalManager: () => {
					throw new Error("Background mode must not initialize a VS Code terminal")
				},
				vscodeTerminalExecutionMode: executionMode,
				commandJobManager: { start: mocks.startBackgroundJob } as never,
			})
			const results = await tool.execute(
				{ commands: [R23D_INSPECTION_COMMAND] },
				{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
			)
			expect(results).toEqual([expect.objectContaining({ success: false })])
			expect(readVerifiedObservationIdentities(results)).toEqual([])
		}
	})

	it("R23e: emits NO trusted identity for a non-inspection managed command on complete exit+0", async () => {
		vi.stubEnv("IS_STANDALONE", "false")
		mocks.startBackgroundJob.mockResolvedValueOnce({
			jobId: "job-mutation",
			state: "exited",
			exitCode: 0,
			stdout: "applied",
			stderr: "",
			outputTruncated: false,
		})
		const executionMode = getEffectiveTerminalExecutionMode("backgroundExec")
		const tool = createVscodeRunCommandsTool({
			cwd: "/workspace",
			getTerminalManager: () => {
				throw new Error("Background mode must not initialize a VS Code terminal")
			},
			vscodeTerminalExecutionMode: executionMode,
			commandJobManager: { start: mocks.startBackgroundJob } as never,
		})
		const results = await tool.execute(
			{ commands: ["rm -rf build"] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
		)
		expect(results).toEqual([expect.objectContaining({ success: true })])
		expect(JSON.stringify(results)).toContain("[command-job-id] job-mutation")
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})
})
