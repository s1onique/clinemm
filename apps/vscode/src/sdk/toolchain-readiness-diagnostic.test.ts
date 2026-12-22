import { CommandExitError } from "@cline/core"
import { EventEmitter } from "events"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { VscodeTerminalManager } from "@/hosts/vscode/terminal/VscodeTerminalManager"
import type { TerminalCompletionDetails } from "@/integrations/terminal/types"
import {
	appendToolchainDiagnosticLine,
	deriveToolchainFailureDiagnostic,
	formatToolchainFailureDiagnosticLine,
} from "./toolchain-readiness-diagnostic"
import { executeForeground } from "./vscode-run-commands-tool"

const originalEnv = { ...process.env }

afterEach(() => {
	vi.useRealTimers()
	process.env = { ...originalEnv }
})

/**
 * Minimal fake of the process object returned by
 * `VscodeTerminalManager.runCommand()` — mirrors the helper the incumbent
 * `vscode-run-commands-tool.test.ts` uses so the real `executeForeground`
 * consumer seam is exercised (no test-only projection API).
 */
function createFakeTerminalProcess(options: { lines?: string[]; completionDetails?: TerminalCompletionDetails } = {}) {
	const emitter = new EventEmitter()
	const resolvePromise = () => {}
	const promise = new Promise<void>((resolve) => {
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

function createFakeTerminalManager(process: ReturnType<VscodeTerminalManager["runCommand"]>): VscodeTerminalManager {
	return {
		getOrCreateTerminal: async () => ({ terminal: { show: () => {} } }) as never,
		runCommand: () => process,
	} as unknown as VscodeTerminalManager
}

async function runForeground(
	command: string,
	completion: { lines: string[]; completionDetails: TerminalCompletionDetails },
): Promise<{ exitCode?: number; output?: string; error?: string }> {
	const terminalManager = createFakeTerminalManager(
		createFakeTerminalProcess({ lines: completion.lines, completionDetails: completion.completionDetails }),
	)
	try {
		const result = await executeForeground(command, "/workspace", terminalManager, 1000)
		return { output: result }
	} catch (error) {
		if (error instanceof CommandExitError) {
			return { exitCode: error.exitCode, output: error.output, error: error.message }
		}
		return { error: error instanceof Error ? error.message : String(error) }
	}
}

describe("AA-05-08 toolchain-readiness diagnostic — pure module", () => {
	it("P1 — I04-style exit 127 + 'command not found' is a REPORTED missing tool, readiness UNKNOWN", () => {
		const d = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "zsh:1: command not found: bun",
			occurrenceId: "job-i04",
		})
		expect(d.reportedFailure).toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(d.attemptOutcome).toBe("EXITED")
		expect(d.readiness).toBe("UNKNOWN")
		expect(d.occurrenceId).toBe("job-i04")
		expect(d.explanation).toContain("reported")
	})

	it("P2 — clean success emits no false failure diagnostic", () => {
		const line = appendToolchainDiagnosticLine({ terminalState: "exited", exitCode: 0, output: "ok" })
		expect(line).toBeUndefined()
	})

	it("N1 — exit 127 WITHOUT reliable cause text is NOT attributed to a missing tool", () => {
		const d = deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 127, output: "" })
		expect(d.reportedFailure).not.toBe("REPORTED_COMMAND_NOT_FOUND")
		expect(d.reportedFailure).toBe("OTHER_COMMAND_FAILURE")
		expect(d.readiness).toBe("UNKNOWN")
	})

	it("N2 — untrusted text claiming availability cannot establish trusted readiness", () => {
		const d = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 0,
			output: "bun is installed and available",
		})
		expect(d.readiness).toBe("UNKNOWN")
	})

	it("N3 — missing context metadata leaves readiness UNKNOWN (never invented READY/MISSING)", () => {
		const d = deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 127, output: "command not found" })
		expect(d.readiness).toBe("UNKNOWN")
	})

	it("N6 — containment unavailable is never mislabeled as a missing tool", () => {
		const d = deriveToolchainFailureDiagnostic({ terminalState: "containment_failed" })
		expect(d.attemptOutcome).toBe("CONTAINMENT_UNAVAILABLE")
		expect(d.reportedFailure).not.toBe("REPORTED_COMMAND_NOT_FOUND")
	})

	it("N7 — ordinary start failure / cancellation are truthful and imply no availability", () => {
		const spawn = deriveToolchainFailureDiagnostic({ terminalState: "spawn_failed" })
		expect(spawn.attemptOutcome).toBe("START_FAILED")
		expect(spawn.readiness).toBe("UNKNOWN")
		const cancel = deriveToolchainFailureDiagnostic({ terminalState: "cancelled" })
		expect(cancel.attemptOutcome).toBe("CANCELLED")
	})

	it("N9 — diagnostic line is bounded and carries no raw output/PATH/credentials", () => {
		const line = formatToolchainFailureDiagnosticLine(
			deriveToolchainFailureDiagnostic({ terminalState: "exited", exitCode: 127, output: "command not found: bun" }),
		)
		expect(line).toContain("[toolchain-diagnostic]")
		expect(line).not.toContain("command not found: bun") // raw output not echoed
		expect(line.length).toBeLessThan(1000)
	})

	it("contains no permission-bearing field", () => {
		const d = deriveToolchainFailureDiagnostic({
			terminalState: "exited",
			exitCode: 127,
			output: "command not found",
			occurrenceId: "job-x",
		})
		const keys = Object.keys(d)
		expect(keys.sort()).toEqual(["attemptOutcome", "explanation", "occurrenceId", "readiness", "reportedFailure"])
		for (const key of keys) {
			expect(key).not.toMatch(/approv|grant|authori|permit|allow/i)
		}
	})
})

describe("AA-05-08 toolchain-readiness diagnostic — real executeForeground consumer seam", () => {
	it("P1 — admitted I04-style result reaches the consumer with a truthful diagnostic; exit 127 preserved", async () => {
		const res = await runForeground("bun -e 'console.log(1)'", {
			lines: ["zsh:1: command not found: bun"],
			completionDetails: { exitCode: 127 },
		})
		expect(res.exitCode).toBe(127)
		expect(res.output).toContain("[toolchain-diagnostic]")
		expect(res.output).toContain("reported=REPORTED_COMMAND_NOT_FOUND")
		expect(res.output).toContain("readiness=UNKNOWN")
		expect(res.output).toContain("outcome=EXITED")
		// Original outcome text preserved.
		expect(res.output).toContain("[Command exited with code 127]")
	})

	it("P2 — successful foreground result is unchanged (no diagnostic line)", async () => {
		const res = await runForeground("echo hi", { lines: ["hi"], completionDetails: { exitCode: 0 } })
		expect(res.output).toBe("hi")
		expect(res.output).not.toContain("[toolchain-diagnostic]")
	})

	it("N1 — exit 127 with no cause text does not claim a missing tool", async () => {
		const res = await runForeground("some-cmd", { lines: ["some opaque failure"], completionDetails: { exitCode: 127 } })
		expect(res.exitCode).toBe(127)
		expect(res.output).toContain("[toolchain-diagnostic]")
		expect(res.output).not.toContain("REPORTED_COMMAND_NOT_FOUND")
		expect(res.output).toContain("readiness=UNKNOWN")
	})

	it("ordinary non-zero exit is classified as OTHER_COMMAND_FAILURE with UNKNOWN readiness", async () => {
		const res = await runForeground("false", { lines: ["boom"], completionDetails: { exitCode: 2 } })
		expect(res.exitCode).toBe(2)
		expect(res.output).toContain("reported=OTHER_COMMAND_FAILURE")
		expect(res.output).toContain("readiness=UNKNOWN")
	})
})
