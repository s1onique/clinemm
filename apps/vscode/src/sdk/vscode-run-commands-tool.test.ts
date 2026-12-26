import { CommandExitError, createShellTool, digestObservation } from "@cline/core"
import { readVerifiedObservationIdentities } from "@cline/shared"
import { EventEmitter } from "events"
import * as fs from "fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import * as vscode from "vscode"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import { SdkForegroundCommandCoordinator } from "./sdk-foreground-command-coordinator"
import {
	createVscodeRunCommandsTool,
	executeForeground,
	FOREGROUND_COMMAND_AUTO_PROCEED_MS,
	formatCommandForTerminal,
	PROCEED_LOG_MAX_BYTES,
} from "./vscode-run-commands-tool"

const mocks = vi.hoisted(() => ({
	existsSync: vi.fn<(path: fs.PathLike) => boolean>(),
	getGlobalSettingsKey: vi.fn(() => "default"),
}))

vi.mock("fs", async (importOriginal) => ({
	...(await importOriginal<typeof import("fs")>()),
	existsSync: mocks.existsSync,
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: mocks.getGlobalSettingsKey }),
	},
}))

// The real telemetry proxy lazily initializes TelemetryService, which requires
// a HostProvider that unit tests don't set up.
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const originalPlatform = process.platform
const originalEnv = { ...process.env }
const originalGetConfiguration = vscode.workspace.getConfiguration

afterEach(() => {
	vi.useRealTimers()
	Object.defineProperty(process, "platform", { value: originalPlatform })
	process.env = { ...originalEnv }
	vscode.workspace.getConfiguration = originalGetConfiguration
	mocks.existsSync.mockReset()
	mocks.getGlobalSettingsKey.mockReset()
	mocks.getGlobalSettingsKey.mockReturnValue("default")
})

describe("createVscodeRunCommandsTool", () => {
	it("uses the VS Code terminal when the execution mode is omitted", async () => {
		const process = createFakeTerminalProcess({ lines: ["terminal-default-ok"] })
		const getTerminalManager = vi.fn(() => createFakeTerminalManager(process))
		const tool = createVscodeRunCommandsTool({ cwd: "/workspace", getTerminalManager })

		const results = await tool.execute(
			{ commands: ["printf 'terminal-default-ok\\n'"] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
		)

		expect(getTerminalManager).toHaveBeenCalledOnce()
		expect(results).toEqual([expect.objectContaining({ result: "terminal-default-ok", success: true })])
	})

	it("constructs a cmd tool from the stock array-valued Command Prompt profile", () => {
		Object.defineProperty(process, "platform", { value: "win32" })
		process.env.windir = "C:\\Windows"
		mocks.existsSync.mockImplementation((candidate) => candidate === "C:\\Windows\\System32\\cmd.exe")
		vscode.workspace.getConfiguration = () =>
			({
				get: (key: string) => {
					if (key === "defaultProfile.windows") {
						return "Command Prompt"
					}
					if (key === "profiles.windows") {
						return {
							"Command Prompt": {
								path: [`\${env:windir}\\Sysnative\\cmd.exe`, `\${env:windir}\\System32\\cmd.exe`],
							},
						}
					}
					return undefined
				},
			}) as never

		const tool = createVscodeRunCommandsTool({
			cwd: "C:\\workspace",
			getTerminalManager: () => {
				throw new Error("Terminal manager should not be created during tool construction")
			},
			vscodeTerminalExecutionMode: "vscodeTerminal",
		})

		expect(tool.name).toBe("run_commands")
		expect(tool.description).toContain("Commands run through cmd.exe")
	})

	it("re-derives the description from the current profile on each read", () => {
		Object.defineProperty(process, "platform", { value: "win32" })
		mocks.existsSync.mockReturnValue(true)
		mocks.getGlobalSettingsKey.mockReturnValue("cmd")

		const tool = createVscodeRunCommandsTool({
			cwd: "C:\\workspace",
			getTerminalManager: () => {
				throw new Error("Terminal manager should not be created during tool construction")
			},
			vscodeTerminalExecutionMode: "vscodeTerminal",
		})
		expect(tool.description).toContain("Commands run through cmd.exe")

		// A profile change takes effect at the next description read (the
		// model-request boundary), without a session rebuild.
		mocks.getGlobalSettingsKey.mockReturnValue("powershell-7")
		expect(tool.description).toContain("PowerShell (pwsh.exe)")
		expect(tool.description).not.toMatch(/PowerShell (?:Core|\d)/)
		expect(tool.description).toContain("quote paths and arguments for pwsh.exe")
		expect(tool.description).toContain("another pwsh.exe -Command invocation")

		mocks.getGlobalSettingsKey.mockReturnValue("powershell-legacy")
		expect(tool.description).toContain("Windows PowerShell (powershell.exe)")
		expect(tool.description).toContain("quote paths and arguments for powershell.exe")
		expect(tool.description).toContain("another powershell.exe -Command invocation")
	})

	it("keeps the prompted PowerShell edition until the next model request", async () => {
		Object.defineProperty(process, "platform", { value: "win32" })
		mocks.existsSync.mockReturnValue(true)
		mocks.getGlobalSettingsKey.mockReturnValue("powershell-legacy")
		const manager = createFakeTerminalManager(createFakeTerminalProcess({ lines: ["ok"] }))
		const getOrCreateTerminal = vi.spyOn(manager, "getOrCreateTerminal")
		const tool = createVscodeRunCommandsTool({ cwd: "C:\\workspace", getTerminalManager: () => manager })
		const legacyDescription = tool.description
		expect(legacyDescription).toContain("Windows PowerShell (powershell.exe)")

		mocks.getGlobalSettingsKey.mockReturnValue("powershell-7")
		await tool.execute(
			{ commands: ["Write-Output 'ok'"] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 1 },
		)
		expect(getOrCreateTerminal).toHaveBeenLastCalledWith("C:\\workspace", "powershell-legacy")

		const nextDescription = tool.description
		expect(nextDescription).toContain("PowerShell (pwsh.exe)")
		expect(nextDescription).not.toBe(legacyDescription)
		expect(tool.description).toBe(nextDescription)
		manager.runCommand = () => createFakeTerminalProcess({ lines: ["ok"] })
		await tool.execute(
			{ commands: ["Write-Output 'ok'"] },
			{ agentId: "agent-1", conversationId: "conversation-1", iteration: 2 },
		)
		expect(getOrCreateTerminal).toHaveBeenLastCalledWith("C:\\workspace", "powershell-7")
	})
})

/**
 * Minimal fake of the process object returned by VscodeTerminalManager.runCommand():
 * an EventEmitter that is also awaitable (mirroring mergePromise in
 * VscodeTerminalProcess.ts), emitting the given lines then completing.
 */
function createFakeTerminalProcess(options: { lines?: string[]; completionDetails?: TerminalCompletionDetails } = {}) {
	const emitter = new EventEmitter()
	let resolvePromise!: () => void
	// Emit on a macrotask (not a microtask) so executeForeground's
	// `await terminalManager.getOrCreateTerminal(cwd)` and subsequent
	// `process.on("line", ...)` registration are guaranteed to run first,
	// matching the ordering a real terminal process provides.
	const promise = new Promise<void>((resolve) => {
		resolvePromise = resolve
		setTimeout(() => {
			for (const line of options.lines ?? []) {
				emitter.emit("line", line)
			}
			emitter.emit("completed", options.completionDetails)
			emitter.emit("continue")
			resolve()
		}, 0)
	})
	const fakeProcess = Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => options.completionDetails ?? {},
		detach: () => {
			emitter.emit("continue")
			resolvePromise()
		},
	})
	return fakeProcess as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
}

function createRejectedTerminalProcess(error: Error) {
	const emitter = new EventEmitter()
	const promise = new Promise<void>((_resolve, reject) => setTimeout(() => reject(error), 0))
	const fakeProcess = Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => ({}),
	})
	return fakeProcess as unknown as ReturnType<VscodeTerminalManager["runCommand"]>
}

function createFakeTerminalManager(process: ReturnType<VscodeTerminalManager["runCommand"]>): VscodeTerminalManager {
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
		runCommand: () => process,
	} as unknown as VscodeTerminalManager
}

/**
 * A controllable fake terminal process for detach tests: the caller decides
 * when lines are emitted and when the command completes. Mirrors the real
 * VscodeTerminalProcess contract: detach() resolves the awaited promise while
 * 'line'/'completed' events keep flowing.
 */
function createControllableTerminalProcess() {
	const emitter = new EventEmitter()
	let resolvePromise!: () => void
	const promise = new Promise<void>((resolve) => {
		resolvePromise = resolve
	})
	const fakeProcess = Object.assign(emitter, {
		then: promise.then.bind(promise),
		catch: promise.catch.bind(promise),
		finally: promise.finally.bind(promise),
		getCompletionDetails: () => ({}),
		detach: () => {
			emitter.emit("continue")
			resolvePromise()
		},
		continue: () => {
			// Mirror VscodeTerminalProcess.continue(): stop observing and resolve.
			emitter.removeAllListeners("line")
			emitter.emit("continue")
			resolvePromise()
		},
	})
	return {
		process: fakeProcess as unknown as ReturnType<VscodeTerminalManager["runCommand"]>,
		emitLine: (line: string) => emitter.emit("line", line),
		complete: (details?: TerminalCompletionDetails) => {
			emitter.emit("completed", details)
			emitter.emit("continue")
			resolvePromise()
		},
		fail: (error: Error) => emitter.emit("error", error),
	}
}

function createControllableUnobservedTerminalProcess() {
	const controlled = createControllableTerminalProcess()
	return {
		...controlled,
		completeUnobserved: () => controlled.complete({ unobservedCommand: { source: "sendText", ownership: "detached" } }),
	}
}

/** Poll until the predicate holds, for asserting on async log-file writes. */
async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
	const start = Date.now()
	while (!predicate()) {
		if (Date.now() - start > timeoutMs) {
			throw new Error("waitFor timed out")
		}
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

describe("formatCommandForTerminal", () => {
	it.each([
		{
			name: "raw shell command",
			input: "which git",
			expected: "which git",
		},
		{
			name: "raw shell command with pipes and quotes",
			input: "git status --short | sed -n '1,20p'",
			expected: "git status --short | sed -n '1,20p'",
		},
		{
			name: "structured command with omitted args",
			input: { command: "which git" },
			expected: "which git",
		},
		{
			name: "structured shell command with omitted args and metacharacters",
			input: { command: "git status --short | head -20" },
			expected: "git status --short | head -20",
		},
		{
			name: "structured executable with explicit empty args",
			input: { command: "/tmp/path with spaces/tool", args: [] },
			expected: "'/tmp/path with spaces/tool'",
		},
		{
			name: "structured executable with simple args",
			input: { command: "which", args: ["git"] },
			expected: "which git",
		},
		{
			name: "structured executable with spaced args",
			input: { command: "echo", args: ["hello world", "again"] },
			expected: "echo 'hello world' again",
		},
		{
			name: "structured executable with apostrophe args",
			input: { command: "printf", args: ["it's ok"] },
			expected: "printf 'it'\\''s ok'",
		},
		{
			name: "structured executable with empty arg",
			input: { command: "printf", args: [""] },
			expected: "printf ''",
		},
		{
			name: "structured executable with shell metacharacters in args",
			input: { command: "echo", args: ["$HOME", "a&b", "semi;colon", "paren(value)"] },
			expected: "echo '$HOME' 'a&b' 'semi;colon' 'paren(value)'",
		},
		{
			name: "structured executable with quoted args",
			input: { command: "node", args: ["-e", 'console.log("hi")'] },
			expected: "node -e 'console.log(\"hi\")'",
		},
	])("$name", ({ input, expected }) => {
		expect(formatCommandForTerminal(input)).toBe(expected)
	})

	it("quotes multiple structured args that need shell escaping", () => {
		expect(formatCommandForTerminal({ command: "echo", args: ["hello world", "it's ok"] })).toBe(
			"echo 'hello world' 'it'\\''s ok'",
		)
	})
})

describe("executeForeground", () => {
	it("returns output as-is on success (no exit code captured)", async () => {
		const process = createFakeTerminalProcess({ lines: ["hello"] })
		const terminalManager = createFakeTerminalManager(process)

		const result = await executeForeground("echo hello", "/workspace", terminalManager, 1000)

		expect(result).toBe("hello")
	})

	it("returns output as-is when the exit code is 0", async () => {
		const process = createFakeTerminalProcess({ lines: ["hello"], completionDetails: { exitCode: 0 } })
		const terminalManager = createFakeTerminalManager(process)

		const result = await executeForeground("echo hello", "/workspace", terminalManager, 1000)

		expect(result).toBe("hello")
	})

	it("passes the caller's terminal profile through to getOrCreateTerminal", async () => {
		const process = createFakeTerminalProcess({ lines: ["ok"] })
		const getOrCreateTerminal = vi.fn(async () => ({ terminal: { show: () => {} } }) as never)
		const terminalManager = {
			getOrCreateTerminal,
			runCommand: () => process,
		} as unknown as VscodeTerminalManager

		await executeForeground("echo ok", "/workspace", terminalManager, 1000, undefined, undefined, "wsl-bash")

		expect(getOrCreateTerminal).toHaveBeenCalledWith("/workspace", "wsl-bash")
	})

	it("throws CommandExitError with the exit code on non-zero exit", async () => {
		const terminalManager = createFakeTerminalManager(
			createFakeTerminalProcess({ lines: ["boom"], completionDetails: { exitCode: 127 } }),
		)

		try {
			await executeForeground("nonexistent-cmd", "/workspace", terminalManager, 1000)
			expect.unreachable("expected executeForeground to throw")
		} catch (error) {
			expect(error).toBeInstanceOf(CommandExitError)
			expect((error as InstanceType<typeof CommandExitError>).exitCode).toBe(127)
			expect((error as InstanceType<typeof CommandExitError>).output).toContain("boom")
		}
	})

	it("caps buffered output lines instead of accumulating without bound", async () => {
		// One more line than the cap — the earliest line must be dropped rather
		// than growing the buffer indefinitely.
		const manyLines = Array.from({ length: 10_001 }, (_, i) => `line-${i}`)
		const terminalManager = createFakeTerminalManager(createFakeTerminalProcess({ lines: manyLines }))

		const result = await executeForeground("noisy-cmd", "/workspace", terminalManager, 10_000_000)

		expect(result).not.toContain("line-0\n")
		expect(result).toContain("line-10000")
		expect(result).toContain("dropped")
	})

	it("throws CommandExitError when the terminal closes mid-command, even with no exit code", async () => {
		const process = createFakeTerminalProcess({
			lines: ["partial output"],
			completionDetails: { terminalClosed: true },
		})
		const terminalManager = createFakeTerminalManager(process)

		try {
			await executeForeground("long-running-cmd", "/workspace", terminalManager, 1000)
			expect.unreachable("expected executeForeground to throw when the terminal closed mid-command")
		} catch (error) {
			expect(error).toBeInstanceOf(CommandExitError)
			expect((error as InstanceType<typeof CommandExitError>).output).toContain("Terminal closed")
		}
	})

	it("throws an indeterminate CommandExitError when command completion cannot be observed", async () => {
		const process = createFakeTerminalProcess({
			lines: ["partial output"],
			completionDetails: { unobservedCommand: { source: "sendText", ownership: "managed" } },
		})
		const terminalManager = createFakeTerminalManager(process)

		try {
			await executeForeground("long-running-cmd", "/workspace", terminalManager, 1000)
			expect.unreachable("expected executeForeground to reject indeterminate completion")
		} catch (error) {
			expect(error).toBeInstanceOf(CommandExitError)
			expect((error as InstanceType<typeof CommandExitError>).output).toContain("must not be assumed to have succeeded")
			expect((error as InstanceType<typeof CommandExitError>).output).toContain(
				"The terminal remains open for now, but starting another foreground command will attempt to close it",
			)
			expect((error as InstanceType<typeof CommandExitError>).output).toContain("partial output")
		}
	})

	it("says markerless terminals will be preserved when completion cannot be observed", async () => {
		const process = createFakeTerminalProcess({
			completionDetails: {
				unobservedCommand: { source: "markerlessShellIntegration", ownership: "managed" },
			},
		})

		try {
			await executeForeground("remote-command", "/workspace", createFakeTerminalManager(process), 1000)
			expect.unreachable("expected executeForeground to reject indeterminate completion")
		} catch (error) {
			expect(error).toBeInstanceOf(CommandExitError)
			expect((error as InstanceType<typeof CommandExitError>).output).toContain(
				"left open and will not be closed automatically",
			)
			expect((error as InstanceType<typeof CommandExitError>).output).not.toContain("next foreground command")
		}
	})

	it("unregisters its foreground handle when the command completes normally", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const terminalManager = createFakeTerminalManager(createFakeTerminalProcess({ lines: ["hello"] }))

		const result = await executeForeground("echo hello", "/workspace", terminalManager, 1000, undefined, coordinator)

		expect(result).toBe("hello")
		expect(coordinator.isRunning).toBe(false)
	})

	it("removes per-call listeners when the command completes", async () => {
		const process = createFakeTerminalProcess({ lines: ["hello"] })

		await executeForeground("echo hello", "/workspace", createFakeTerminalManager(process), 1000)

		expect(process.listenerCount("line")).toBe(0)
	})

	it("removes per-call and abort listeners when the command rejects", async () => {
		const process = createRejectedTerminalProcess(new Error("stream failed"))
		const abortController = new AbortController()
		const removeAbortListener = vi.spyOn(abortController.signal, "removeEventListener")

		await expect(
			executeForeground("failing-command", "/workspace", createFakeTerminalManager(process), 1000, abortController.signal),
		).rejects.toThrow("stream failed")

		expect(process.listenerCount("line")).toBe(0)
		expect(process.listenerCount("completed")).toBe(0)
		expect(process.listenerCount("continue")).toBe(0)
		expect(removeAbortListener).toHaveBeenCalledWith("abort", expect.any(Function))
	})

	it("interrupts the running command in the terminal when the task is aborted", async () => {
		const { process, emitLine } = createControllableTerminalProcess()
		const sendInterrupt = vi.fn()
		const terminalManager = {
			getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
			runCommand: () => process,
			sendInterrupt,
		} as unknown as VscodeTerminalManager
		const abortController = new AbortController()

		const resultPromise = executeForeground("sleep 300", "/workspace", terminalManager, 1000, abortController.signal)

		// Wait until the command has actually started (line listeners attached).
		await waitFor(() => process.listenerCount("line") > 0)
		emitLine("still running")

		abortController.abort()

		await expect(resultPromise).rejects.toThrow("Command execution aborted")
		// The command must be interrupted (Ctrl+C), not merely left running.
		expect(sendInterrupt).toHaveBeenCalledTimes(1)
		// And observation stops afterward.
		expect(process.listenerCount("line")).toBe(0)
	})

	it("still cancels the task if interrupting the terminal throws", async () => {
		const { process } = createControllableTerminalProcess()
		const terminalManager = {
			getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
			runCommand: () => process,
			sendInterrupt: () => {
				throw new Error("terminal already disposed")
			},
		} as unknown as VscodeTerminalManager
		const abortController = new AbortController()

		const resultPromise = executeForeground("sleep 300", "/workspace", terminalManager, 1000, abortController.signal)

		await waitFor(() => process.listenerCount("line") > 0)
		abortController.abort()

		await expect(resultPromise).rejects.toThrow("Command execution aborted")
	})
})

describe("executeForeground — Proceed While Running", () => {
	it("automatically proceeds after 300 seconds instead of blocking the agent turn", async () => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, complete } = createControllableTerminalProcess()
		const resultPromise = executeForeground(
			"devserver",
			"/workspace",
			createFakeTerminalManager(process),
			100_000,
			undefined,
			coordinator,
		)

		// Let terminal acquisition finish and output listeners attach without
		// advancing the auto-proceed clock.
		await new Promise<void>((resolve) => setImmediate(resolve))
		emitLine("listening on :3000")

		let settled = false
		void resultPromise.then(() => {
			settled = true
		})
		await vi.advanceTimersByTimeAsync(FOREGROUND_COMMAND_AUTO_PROCEED_MS - 1)
		expect(settled).toBe(false)

		await vi.advanceTimersByTimeAsync(1)
		const result = await resultPromise
		expect(result).toContain("automatically proceeded")
		expect(result).toContain("after 300 seconds")
		expect(result).not.toContain("The user chose")
		expect(result).toContain("listening on :3000")
		expect(coordinator.isRunning).toBe(false)

		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()
		vi.useRealTimers()
		complete({ exitCode: 0 })
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command completed with exit code 0]")
			} catch {
				return false
			}
		})
		fs.rmSync(logFilePath!, { force: true })
	})

	it("detach returns the partial output with the log file path, and later output lands in the log", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, complete } = createControllableTerminalProcess()
		const terminalManager = createFakeTerminalManager(process)

		const resultPromise = executeForeground("devserver", "/workspace", terminalManager, 100_000, undefined, coordinator)

		await waitFor(() => coordinator.isRunning)
		await waitFor(() => process.listenerCount("line") > 0)
		emitLine("listening on :3000")

		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise

		expect(result).toContain("still running")
		expect(result).toContain("listening on :3000")
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		// The handle is unregistered once the tool call returns.
		expect(coordinator.isRunning).toBe(false)

		// Output emitted after detach is appended to the log file, and
		// completion closes it out with a completion marker.
		emitLine("compiled successfully")
		complete({ exitCode: 0 })
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command completed with exit code 0]")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain("listening on :3000") // buffered lines flushed at detach
		expect(log).toContain("compiled successfully") // streamed after detach
		fs.rmSync(logFilePath!, { force: true })
	})

	it("does not label a detached unobserved command as completed in its log", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, completeUnobserved } = createControllableUnobservedTerminalProcess()
		const resultPromise = executeForeground(
			"devserver",
			"/workspace",
			createFakeTerminalManager(process),
			100_000,
			undefined,
			coordinator,
		)

		await waitFor(() => coordinator.isRunning)
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		completeUnobserved()
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("completion could not be observed")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain("the command may still be running")
		expect(log).not.toContain("[Command completed]")
		fs.rmSync(logFilePath!, { force: true })
	})

	it("does not label a detached terminal closure as completed in its log", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, complete } = createControllableTerminalProcess()
		const resultPromise = executeForeground(
			"devserver",
			"/workspace",
			createFakeTerminalManager(process),
			100_000,
			undefined,
			coordinator,
		)

		await waitFor(() => coordinator.isRunning)
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		complete({ terminalClosed: true })
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("Terminal closed while the command was running")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain("output may be incomplete")
		expect(log).not.toContain("[Command completed]")
		fs.rmSync(logFilePath!, { force: true })
	})

	it("records a command failure that occurs after detaching and closes the log", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, fail } = createControllableTerminalProcess()
		const resultPromise = executeForeground(
			"devserver",
			"/workspace",
			createFakeTerminalManager(process),
			100_000,
			undefined,
			coordinator,
		)

		await waitFor(() => coordinator.isRunning)
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		fail(new Error("stream failed"))
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command failed after detaching: stream failed]")
			} catch {
				return false
			}
		})
		expect(fs.readFileSync(logFilePath!, "utf8")).not.toContain("[Command completed]")
		fs.rmSync(logFilePath!, { force: true })
	})

	it("records a detached failure even after command output reaches the log cap", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, fail } = createControllableTerminalProcess()
		const resultPromise = executeForeground(
			"devserver",
			"/workspace",
			createFakeTerminalManager(process),
			100_000,
			undefined,
			coordinator,
		)

		await waitFor(() => coordinator.isRunning)
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		emitLine("x".repeat(PROCEED_LOG_MAX_BYTES))
		fail(new Error("stream failed after cap"))
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command failed after detaching: stream failed after cap]")
			} catch {
				return false
			}
		})
		fs.rmSync(logFilePath!, { force: true })
	})

	it("detaches each parallel command into its own log file", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const first = createControllableTerminalProcess()
		const second = createControllableTerminalProcess()

		const firstPromise = executeForeground(
			"first-cmd",
			"/workspace",
			createFakeTerminalManager(first.process),
			100_000,
			undefined,
			coordinator,
		)
		const secondPromise = executeForeground(
			"second-cmd",
			"/workspace",
			createFakeTerminalManager(second.process),
			100_000,
			undefined,
			coordinator,
		)

		await waitFor(() => coordinator.isRunning)
		await waitFor(() => first.process.listenerCount("line") > 0 && second.process.listenerCount("line") > 0)
		first.emitLine("first output")
		second.emitLine("second output")

		expect(coordinator.proceedWhileRunning()).toBe(2)
		const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise])

		const firstLog = /redirected to this file[^:]*: (.+)$/m.exec(firstResult)?.[1]?.trim()
		const secondLog = /redirected to this file[^:]*: (.+)$/m.exec(secondResult)?.[1]?.trim()
		expect(firstLog).toBeTruthy()
		expect(secondLog).toBeTruthy()
		expect(firstLog).not.toBe(secondLog)
		expect(coordinator.isRunning).toBe(false)

		first.complete()
		second.complete()
		await waitFor(() => {
			try {
				return (
					fs.readFileSync(firstLog!, "utf8").includes("[Command completed]") &&
					fs.readFileSync(secondLog!, "utf8").includes("[Command completed]")
				)
			} catch {
				return false
			}
		})
		expect(fs.readFileSync(firstLog!, "utf8")).toContain("first output")
		expect(fs.readFileSync(secondLog!, "utf8")).toContain("second output")
		fs.rmSync(firstLog!, { force: true })
		fs.rmSync(secondLog!, { force: true })
	})

	it("registers with the coordinator before terminal acquisition", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, complete } = createControllableTerminalProcess()
		// A terminal acquisition that never settles until released — the
		// registration must not wait for it.
		let releaseTerminal!: () => void
		const terminalGate = new Promise<void>((resolve) => {
			releaseTerminal = resolve
		})
		const terminalManager = {
			getOrCreateTerminal: async () => {
				await terminalGate
				return { terminal: { show: () => {} } } as never
			},
			runCommand: () => process,
		} as unknown as VscodeTerminalManager

		const resultPromise = executeForeground("slow-acquire", "/workspace", terminalManager, 1000, undefined, coordinator)

		await waitFor(() => coordinator.isRunning)
		releaseTerminal()
		await waitFor(() => process.listenerCount("line") > 0)
		complete({ exitCode: 0 })
		await resultPromise
		expect(coordinator.isRunning).toBe(false)
	})

	it("unregisters when terminal acquisition fails", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		let rejectTerminal!: (error: Error) => void
		const terminalGate = new Promise<never>((_, reject) => {
			rejectTerminal = reject
		})
		const terminalManager = {
			getOrCreateTerminal: () => terminalGate,
			runCommand: vi.fn(),
		} as unknown as VscodeTerminalManager

		const resultPromise = executeForeground("failed-acquire", "/workspace", terminalManager, 1000, undefined, coordinator)

		expect(coordinator.isRunning).toBe(true)
		rejectTerminal(new Error("terminal unavailable"))
		await expect(resultPromise).rejects.toThrow("terminal unavailable")
		expect(coordinator.isRunning).toBe(false)
		expect(terminalManager.runCommand).not.toHaveBeenCalled()
	})

	it("aborts during terminal acquisition without starting the command later", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const abortController = new AbortController()
		let releaseTerminal!: () => void
		const terminalGate = new Promise<void>((resolve) => {
			releaseTerminal = resolve
		})
		const runCommand = vi.fn()
		const terminalInfo = { terminal: { show: () => {} }, busy: true }
		const releaseTerminalReservation = vi.fn(() => {
			terminalInfo.busy = false
		})
		const terminalManager = {
			getOrCreateTerminal: async () => {
				await terminalGate
				return terminalInfo as never
			},
			runCommand,
			releaseTerminalReservation,
		} as unknown as VscodeTerminalManager

		const resultPromise = executeForeground(
			"cancelled-before-start",
			"/workspace",
			terminalManager,
			1000,
			abortController.signal,
			coordinator,
		)

		expect(coordinator.isRunning).toBe(true)
		abortController.abort()
		await expect(resultPromise).rejects.toThrow("Command execution aborted")
		expect(coordinator.isRunning).toBe(false)

		releaseTerminal()
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(runCommand).not.toHaveBeenCalled()
		expect(releaseTerminalReservation).toHaveBeenCalledWith(terminalInfo)
		expect(terminalInfo.busy).toBe(false)
	})

	it("releases the reservation when acquisition and abort settle in the same promise turn", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const abortController = new AbortController()
		const terminalInfo = { terminal: { show: () => {} }, busy: true }
		const runCommand = vi.fn()
		const releaseTerminalReservation = vi.fn(() => {
			terminalInfo.busy = false
		})
		const terminalManager = {
			getOrCreateTerminal: () =>
				Promise.resolve(terminalInfo as never).then((terminal) => {
					abortController.abort()
					return terminal
				}),
			runCommand,
			releaseTerminalReservation,
		} as unknown as VscodeTerminalManager

		await expect(
			executeForeground("cancelled-as-acquired", "/workspace", terminalManager, 1000, abortController.signal, coordinator),
		).rejects.toThrow("Command execution aborted")

		expect(runCommand).not.toHaveBeenCalled()
		expect(releaseTerminalReservation).toHaveBeenCalledWith(terminalInfo)
		expect(terminalInfo.busy).toBe(false)
		expect(coordinator.isRunning).toBe(false)
	})

	it("detach requested during terminal acquisition applies once the command starts", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, completeUnobserved } = createControllableUnobservedTerminalProcess()
		let releaseTerminal!: () => void
		const terminalGate = new Promise<void>((resolve) => {
			releaseTerminal = resolve
		})
		const terminalManager = {
			getOrCreateTerminal: async () => {
				await terminalGate
				return { terminal: { show: () => {} } } as never
			},
			runCommand: () => process,
		} as unknown as VscodeTerminalManager

		const resultPromise = executeForeground("late-cmd", "/workspace", terminalManager, 100_000, undefined, coordinator)
		await waitFor(() => coordinator.isRunning)

		// Proceed While Running fires while this command is still waiting for
		// its terminal. The detach must stick: once the command starts, it
		// resolves as detached instead of re-blocking the turn.
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		expect(result).toContain("still running")
		expect(coordinator.isRunning).toBe(false)

		// The tool result settles before terminal acquisition. Once the bounded
		// acquisition finishes, the approved command starts and streams to the log.
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()
		releaseTerminal()
		await waitFor(() => process.listenerCount("line") > 0)
		emitLine("started late")
		completeUnobserved()
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("completion could not be observed")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain("started late")
		expect(log).toContain("the command may still be running")
		expect(log).not.toContain("[Command completed]")
		fs.rmSync(logFilePath!, { force: true })
	})

	it("records terminal acquisition failure after detach in the promised log", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		let rejectTerminal!: (error: Error) => void
		const terminalGate = new Promise<never>((_, reject) => {
			rejectTerminal = reject
		})
		const terminalManager = {
			getOrCreateTerminal: () => terminalGate,
			runCommand: vi.fn(),
		} as unknown as VscodeTerminalManager

		const resultPromise = executeForeground(
			"failed-after-detach",
			"/workspace",
			terminalManager,
			1000,
			undefined,
			coordinator,
		)
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()
		expect(coordinator.isRunning).toBe(false)

		rejectTerminal(new Error("terminal unavailable"))
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("terminal unavailable")
			} catch {
				return false
			}
		})
		expect(terminalManager.runCommand).not.toHaveBeenCalled()
		fs.rmSync(logFilePath!, { force: true })
	})

	it("records a detached process failure after the tool result settles", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, fail } = createControllableTerminalProcess()
		const resultPromise = executeForeground(
			"failed-process",
			"/workspace",
			createFakeTerminalManager(process),
			1000,
			undefined,
			coordinator,
		)

		await waitFor(() => process.listenerCount("line") > 0)
		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		fail(new Error("terminal process failed"))
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("terminal process failed")
			} catch {
				return false
			}
		})
		expect(process.listenerCount("line")).toBe(0)
		fs.rmSync(logFilePath!, { force: true })
	})

	it("detaches a whole parallel batch even when one command is still awaiting its terminal", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const first = createControllableTerminalProcess()
		const second = createControllableTerminalProcess()
		let releaseSecondTerminal!: () => void
		const secondTerminalGate = new Promise<void>((resolve) => {
			releaseSecondTerminal = resolve
		})
		const secondTerminalManager = {
			getOrCreateTerminal: async () => {
				await secondTerminalGate
				return { terminal: { show: () => {} } } as never
			},
			runCommand: () => second.process,
		} as unknown as VscodeTerminalManager

		const firstPromise = executeForeground(
			"first-cmd",
			"/workspace",
			createFakeTerminalManager(first.process),
			100_000,
			undefined,
			coordinator,
		)
		const secondPromise = executeForeground(
			"second-cmd",
			"/workspace",
			secondTerminalManager,
			100_000,
			undefined,
			coordinator,
		)
		await waitFor(() => coordinator.isRunning)

		// The user clicks Proceed While Running while the second command is
		// still waiting for a terminal; both must be counted and both must
		// resolve detached — the late one must not keep the turn blocked.
		expect(coordinator.proceedWhileRunning()).toBe(2)
		const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise])
		expect(firstResult).toContain("still running")
		expect(secondResult).toContain("still running")
		expect(coordinator.isRunning).toBe(false)

		const logFilePaths = [firstResult, secondResult].map((result) =>
			/redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim(),
		)
		for (const logFilePath of logFilePaths) {
			expect(logFilePath).toBeTruthy()
		}
		releaseSecondTerminal()
		await waitFor(() => first.process.listenerCount("line") > 0 && second.process.listenerCount("line") > 0)
		first.complete()
		second.complete()
		await waitFor(() =>
			logFilePaths.every((logFilePath) => {
				try {
					return fs.readFileSync(logFilePath!, "utf8").includes("[Command completed]")
				} catch {
					return false
				}
			}),
		)
		for (const logFilePath of logFilePaths) {
			fs.rmSync(logFilePath!, { force: true })
		}
	})

	it("stops logging before a line that would exceed the size cap", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, complete } = createControllableTerminalProcess()
		const terminalManager = createFakeTerminalManager(process)

		const resultPromise = executeForeground("devserver", "/workspace", terminalManager, 100_000, undefined, coordinator)
		await waitFor(() => coordinator.isRunning)
		await waitFor(() => process.listenerCount("line") > 0)

		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()

		// A single line larger than the whole cap must not be written at all —
		// the cap is checked before writing, so one huge line (e.g. a dumped
		// blob) cannot blow the log far past PROCEED_LOG_MAX_BYTES.
		emitLine("small line before the blob")
		emitLine("x".repeat(PROCEED_LOG_MAX_BYTES))
		emitLine("after the cap")
		complete({ exitCode: 0 })

		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command completed with exit code 0]")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain("small line before the blob")
		expect(log).toContain(`[Log size cap of ${PROCEED_LOG_MAX_BYTES} bytes reached`)
		expect(log).not.toContain("xxxx")
		expect(log).not.toContain("after the cap")
		expect(log.length).toBeLessThan(PROCEED_LOG_MAX_BYTES)
		fs.rmSync(logFilePath!, { force: true })
	})

	it("applies the size cap to lines buffered before detach", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, complete } = createControllableTerminalProcess()
		const terminalManager = createFakeTerminalManager(process)

		const resultPromise = executeForeground("devserver", "/workspace", terminalManager, 100_000, undefined, coordinator)
		await waitFor(() => coordinator.isRunning)
		await waitFor(() => process.listenerCount("line") > 0)
		emitLine("x".repeat(PROCEED_LOG_MAX_BYTES))

		expect(coordinator.proceedWhileRunning()).toBe(1)
		const result = await resultPromise
		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		expect(logFilePath).toBeTruthy()
		complete({ exitCode: 0 })

		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command completed with exit code 0]")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain(`[Log size cap of ${PROCEED_LOG_MAX_BYTES} bytes reached`)
		expect(log).not.toContain("xxxx")
		expect(Buffer.byteLength(log)).toBeLessThanOrEqual(PROCEED_LOG_MAX_BYTES)
		fs.rmSync(logFilePath!, { force: true })
	})

	it("freezes the partial output at detach while later output still reaches the log", async () => {
		const coordinator = new SdkForegroundCommandCoordinator()
		const { process, emitLine, complete } = createControllableTerminalProcess()
		const terminalManager = createFakeTerminalManager(process)

		const resultPromise = executeForeground("devserver", "/workspace", terminalManager, 100_000, undefined, coordinator)
		await waitFor(() => coordinator.isRunning)
		await waitFor(() => process.listenerCount("line") > 0)
		emitLine("before detach")

		expect(coordinator.proceedWhileRunning()).toBe(1)
		// Emitted after detach but before the tool call's result is built:
		// must appear only in the log, never in the partial output.
		emitLine("after detach")
		const result = await resultPromise

		expect(result).toContain("before detach")
		expect(result).not.toContain("after detach")

		const logFilePath = /redirected to this file[^:]*: (.+)$/m.exec(result)?.[1]?.trim()
		complete({ exitCode: 0 })
		await waitFor(() => {
			try {
				return fs.readFileSync(logFilePath!, "utf8").includes("[Command completed with exit code 0]")
			} catch {
				return false
			}
		})
		const log = fs.readFileSync(logFilePath!, "utf8")
		expect(log).toContain("before detach")
		expect(log).toContain("after detach")
		fs.rmSync(logFilePath!, { force: true })
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-ESPC-03-C1-C8-COMPLETENESS-PROBE-AND-FINAL-QUALIFICATION-CLOSURE-01
// (R23) — COMPLETENESS OF THE DELIVERED TERMINAL OBSERVATION AT THE REAL
// FOREGROUND PRODUCER -> CONSUMER SEAM.
//
// THE QUESTION
// ------------
// The foreground VS Code executor caps its own buffered lines
// (`MAX_UNRETRIEVED_LINES`) and truncates the model-visible output
// (`truncateCommandOutput`). A POSITIVE terminal exit (`exitCode: 0`) over
// output the host already DROPPED or ELIDED is NOT a COMPLETE delivered
// observation: an observation identity taken from partial bytes would credit
// NOVELTY to a view the command never actually delivered in full, and a
// second identical partial delivery would be indistinguishable from a repeat
// of complete evidence.
//
// REAL PRODUCTION SEAM: the REAL `createShellTool` producer (the REAL
// `isInspectionCommandInput` read-only classification and the REAL
// observation-reporter admission), the REAL `executeForeground` executor (the
// real buffered-line cap, the real character truncation and the real
// positive-terminal report) and the REAL `readVerifiedObservationIdentities`
// consumer. The ONLY injected double is the VS Code terminal process, which
// IS the external host boundary. No fabricated observation is ever injected.
// ---------------------------------------------------------------------------

/** The SAME recognised inspection input for the positive and partial cases. */
const R23_INSPECTION_COMMAND = "grep -n x src/app.ts"

const R23_CONTEXT = { agentId: "agent-1", conversationId: "conv-1", iteration: 1 }

/**
 * Wrap the REAL `executeForeground` in the REAL `createShellTool` producer,
 * forwarding the ACTUAL tool-context metadata (which carries the producer's
 * own observation reporter) — nothing about the report is fabricated here.
 */
function createForegroundInspectionTool(options: {
	lines: string[]
	maxOutputChars: number
	completionDetails?: TerminalCompletionDetails
	getForegroundManagedJobId?: () => string | undefined
}) {
	const terminalManager = createFakeTerminalManager(
		createFakeTerminalProcess({
			lines: options.lines,
			completionDetails: options.completionDetails,
		}),
	)
	return createShellTool(async (_command, _cwd, context) =>
		executeForeground(
			R23_INSPECTION_COMMAND,
			"/workspace",
			terminalManager,
			options.maxOutputChars,
			undefined,
			undefined,
			undefined,
			context.metadata,
			undefined,
			options.getForegroundManagedJobId,
		),
	)
}

describe("ESPC-03-C1-C8 / R23 — foreground terminal observation completeness", () => {
	it("R23a: admits ONE stable trusted identity for COMPLETE positive output across two job occurrences", async () => {
		const lines = ["src/app.ts:1:x marks the spot"]
		const first = createForegroundInspectionTool({
			lines,
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_a",
		})
		const second = createForegroundInspectionTool({
			lines,
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_b",
		})

		const a = await first.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)
		const b = await second.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		// The positive, complete delivered content has a trusted identity.
		expect(readVerifiedObservationIdentities(a)).toEqual([digestObservation("src/app.ts:1:x marks the spot")])
		expect(readVerifiedObservationIdentities(b)).toEqual([digestObservation("src/app.ts:1:x marks the spot")])
		// The volatile occurrence decoration is preserved, and buys NO novelty.
		expect(JSON.stringify(a)).toContain("[command-job-id] cmd_job_a")
		expect(JSON.stringify(b)).toContain("[command-job-id] cmd_job_b")
	})

	it("R23a: still distinguishes genuinely CHANGED complete positive output", async () => {
		const first = createForegroundInspectionTool({
			lines: ["src/app.ts:1:x marks the spot"],
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_a",
		})
		const second = createForegroundInspectionTool({
			lines: ["src/app.ts:1:x MOVED here"],
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_a",
		})

		const a = await first.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)
		const b = await second.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		expect(readVerifiedObservationIdentities(a)).not.toEqual(readVerifiedObservationIdentities(b))
	})

	it("R23b: emits NO trusted complete observation for output the host line cap DROPPED", async () => {
		const manyLines = Array.from({ length: 10_001 }, (_, i) => `line-${i}`)
		const tool = createForegroundInspectionTool({
			lines: manyLines,
			// Char cap high enough that character truncation is NOT the branch
			// taken here: the dropped-lines branch is independently isolated.
			maxOutputChars: 10_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_partial",
		})

		const results = await tool.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		// The terminal DID exit 0, the tool call succeeded, and the delivered
		// bytes carry the dropped-lines marker plus the job reference.
		const serialized = JSON.stringify(results)
		expect(serialized).toContain("earlier lines dropped")
		expect(serialized).toContain("line-10000")
		expect(serialized).toContain("[command-job-id] cmd_job_partial")

		// The delivered bytes are a PARTIAL view of the command's output, so
		// no trusted COMPLETE observation may be admitted from them.
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})

	it("R23c: emits NO trusted complete observation for output the character cap ELIDED", async () => {
		const lines = Array.from({ length: 20 }, (_, i) => `${i}:${"a".repeat(100)}`)
		const tool = createForegroundInspectionTool({
			lines,
			// Below the line cap (20 lines), above the character cap.
			maxOutputChars: 400,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_truncated",
		})

		const results = await tool.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		const serialized = JSON.stringify(results)
		// The REAL `truncateCommandOutput` elided the middle of the delivered
		// content; this is a character truncation, NOT a line loss.
		expect(serialized).toContain("output truncated")
		expect(serialized).not.toContain("earlier lines dropped")
		expect(serialized).toContain("[command-job-id] cmd_job_truncated")

		// Partial delivered bytes establish no trusted positive observation.
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})

	it("R23e: emits NO trusted fact for a NON-ZERO foreground exit, and preserves the exit error", async () => {
		const tool = createForegroundInspectionTool({
			lines: ["src/app.ts:1:x marks the spot"],
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 2 },
			getForegroundManagedJobId: () => "cmd_job_nonzero",
		})

		const results = await tool.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		expect(results).toEqual([expect.objectContaining({ success: false })])
		expect(JSON.stringify(results)).toContain("Command exited with code 2")
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})

	it("R23e: emits NO trusted fact for a terminal CLOSED mid-command, and preserves that outcome", async () => {
		const tool = createForegroundInspectionTool({
			lines: ["src/app.ts:1:x marks the spot"],
			maxOutputChars: 1_000_000,
			completionDetails: { terminalClosed: true },
			getForegroundManagedJobId: () => "cmd_job_closed",
		})

		const results = await tool.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		expect(results).toEqual([expect.objectContaining({ success: false })])
		expect(JSON.stringify(results)).toContain("Terminal closed")
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})

	it("R23e: emits NO trusted fact for a non-inspection (execution) command even on complete exit+0", async () => {
		const terminalManager = createFakeTerminalManager(
			createFakeTerminalProcess({
				lines: ["removed build"],
				completionDetails: { exitCode: 0 },
			}),
		)
		const tool = createShellTool(async (_command, _cwd, context) =>
			executeForeground(
				"rm -rf build",
				"/workspace",
				terminalManager,
				1_000_000,
				undefined,
				undefined,
				undefined,
				context.metadata,
				undefined,
				() => "cmd_job_mutation",
			),
		)

		const results = await tool.execute({ commands: ["rm -rf build"] }, R23_CONTEXT)

		// The command's own outcome and delivered bytes are unchanged; the
		// producer's read-only classification refuses the inspection fact.
		expect(results).toEqual([expect.objectContaining({ success: true })])
		expect(JSON.stringify(results)).toContain("[command-job-id] cmd_job_mutation")
		expect(readVerifiedObservationIdentities(results)).toEqual([])
	})

	it("R23e: reaches the trusted consumer fold with the admitted identity and the exact job reference", async () => {
		const lines = ["src/app.ts:9:x found"]
		const first = createForegroundInspectionTool({
			lines,
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_1",
		})
		const second = createForegroundInspectionTool({
			lines,
			maxOutputChars: 1_000_000,
			completionDetails: { exitCode: 0 },
			getForegroundManagedJobId: () => "cmd_job_2",
		})

		const a = await first.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)
		const b = await second.execute({ commands: [R23_INSPECTION_COMMAND] }, R23_CONTEXT)

		const idsA = readVerifiedObservationIdentities(a)
		const idsB = readVerifiedObservationIdentities(b)
		expect(idsA).toEqual([digestObservation("src/app.ts:9:x found")])
		// A repeat of the SAME complete observation is the SAME evidence: the
		// second occurrence buys no novel identity.
		expect(idsB).toEqual(idsA)
		expect(JSON.stringify(a)).toContain("[command-job-id] cmd_job_1")
		expect(JSON.stringify(b)).toContain("[command-job-id] cmd_job_2")
	})
})
