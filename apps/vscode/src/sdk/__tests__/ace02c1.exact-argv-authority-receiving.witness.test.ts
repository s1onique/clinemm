/**
 * ACT-CLINEMM-ACE-02-C1-EXACT-ARGV-AUTHORITY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01
 * W1c — REAL receiving witness for the exact-argv authority subject.
 *
 * Seam chain (all REAL production objects; only the transport and the launch
 * boundary are fixtures):
 *
 *   evaluateCommandPolicy + DEFAULT_COMMAND_HOST_ALLOW_RULES  (real host policy)
 *     -> createVscodeRunCommandsTool (backgroundExec route: the direct-argv
 *        registration is selected by the HOST, never by the model)
 *     -> AgentRuntime + registered model-visible schema + approval callback
 *     -> CommandJobManager.start / prepare / spawnFactory
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL.
 *   FIXTURE_STARTS   = the inert `spawnFactory` was invoked (counted).
 *   OS_STARTS        = NOT_OBSERVED — the factory starts no OS process.
 *   CONTAINMENT      = NOT_OBSERVED.
 */

import { AgentRuntime } from "@cline/agents"
import type { SupervisableShellProcess } from "@cline/core"
import { DEFAULT_COMMAND_HOST_ALLOW_RULES, evaluateCommandPolicy } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentTool } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@/services/telemetry", () => ({
	TerminalUserInteractionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

// Incumbent inert-launch fixture pattern (see
// `structured-command-join01.bwa02c1.c02.test.ts`): the sandbox is disabled so
// the manager's launch boundary is the inert `spawnFactory` rather than a real
// Seatbelt-prepared OS process.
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

const ROOT = "/ws/root"

/** What the inert launch boundary actually received from the real manager. */
interface StartRecord {
	executable: string
	args: readonly string[]
	cwd: string
}

let pidCounter = 995000

function fakeSupervisor(stdout: string) {
	const pid = ++pidCounter
	let resolveExit: (code: number | null) => void = () => {}
	const exitPromise = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>((resolve) => {
		resolveExit = (code) => resolve({ exitCode: code, signal: null })
	})
	return {
		resolveExit,
		supervisor: Object.freeze({
			exit: exitPromise as unknown as Promise<never>,
			pid,
			pgid: pid,
			killTree: async () => {},
			terminateTree: async () => {
				resolveExit(0)
				return { treeTerminated: true, escalatedToKill: false, epermDetected: false }
			},
			stdoutSnapshot: () => ({ text: stdout, totalChars: stdout.length, dropped: false }),
			stderrSnapshot: () => ({ text: "", totalChars: 0, dropped: false }),
		}) as unknown as SupervisableShellProcess,
	}
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => Iterable<AgentModelEvent>>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) throw new Error("ACE02C1: no scripted model step available")
		const events = step()
		return (async function* () {
			for await (const event of events) yield event
		})()
	}
}

function runCommandsStep(input: unknown): () => AgentModelEvent[] {
	return () => [
		{
			type: "tool-call-delta",
			toolCallId: "ace02c1-tc-1",
			toolName: "run_commands",
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(): AgentModelEvent[] {
	return [
		{ type: "text-delta", text: "done" },
		{ type: "finish", reason: "stop" },
	]
}

const MANAGERS: CommandJobManager[] = []
afterEach(async () => {
	for (const manager of MANAGERS.splice(0)) {
		try {
			await manager.dispose()
		} catch {
			// best-effort cleanup of test-created managers
		}
	}
})

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

interface Arm {
	starts: StartRecord[]
	approvals: unknown[]
	runPromise: Promise<unknown>
	scripted: ScriptedModel
}

function makeArm(payload: unknown, options: { approve?: boolean } = {}): Arm {
	const starts: StartRecord[] = []
	const approvals: unknown[] = []
	const fixtureStdout = "FIXTURE-OK\n"
	let handle: ReturnType<typeof fakeSupervisor> | undefined

	const manager = new CommandJobManager({
		maxWaitBudgetMs: 5_000,
		maxExecutionDeadlineMs: 60_000,
		spawnFactory: (config) => {
			// The real manager hands its PREPARED executable/argv/cwd here.
			starts.push({
				executable: config.executable,
				args: [...(config.args ?? [])],
				cwd: String(config.cwd ?? ""),
			})
			handle = fakeSupervisor(fixtureStdout)
			// Resolve the fixture's terminal outcome on its own schedule so the
			// run does not stall on a real process.
			setTimeout(() => handle?.resolveExit(0), 5)
			return handle.supervisor
		},
	})
	MANAGERS.push(manager)

	const runTool = createVscodeRunCommandsTool({
		cwd: ROOT,
		getTerminalManager: () => {
			throw new Error("ACE02C1: the foreground terminal route must not be used on backgroundExec")
		},
		bashTimeoutMs: 60_000,
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 500,
		backgroundExecutionDeadlineMs: 60_000,
		backgroundJoinMode: "join",
	}) as unknown as AgentTool

	const scripted = new ScriptedModel([runCommandsStep(payload), finishStep])
	const runtime = new AgentRuntime({
		model: scripted,
		tools: [runTool],
		toolPolicies: { run_commands: { enabled: true, autoApprove: false } },
		requestToolApproval: async (request: { input: unknown }) => {
			approvals.push(request.input)
			return { approved: options.approve !== false }
		},
	} as never)

	return {
		starts,
		approvals,
		scripted,
		runPromise: runtime.run("run the probe command and report"),
	}
}

async function waitForStarts(arm: Arm, count: number): Promise<void> {
	for (let i = 0; i < 1200; i++) {
		if (arm.starts.length >= count) return
		await sleep(5)
	}
}

function hostAuthorization(operands: readonly string[]) {
	return {
		mode: "safe-only" as const,
		explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		workspaceRoots: [ROOT],
		cwd: ROOT,
		pathAuthorityEvidence: {
			roots: [ROOT],
			cwd: ROOT,
			operands: operands.map((operand) => ({
				operand,
				resolvedRealPath: `${ROOT}/${operand}`,
				contained: true,
				reason: "resolved-and-contained" as const,
			})),
		},
	}
}

describe("ACE-02-C1 W1c — exact argv reaches the real receiver under the real policy", () => {
	it("P01: the real host policy ALLOWs a token-faithful typed vector and the real manager receives exactly that argv", async () => {
		const subject = { commands: [{ command: "git", args: ["status", "--short"] }] }

		// 1. REAL host policy on the exact subject.
		const policy = evaluateCommandPolicy({
			toolInput: subject,
			hostAuthorization: hostAuthorization([]),
		})
		expect(policy.commands).toHaveLength(1)
		expect(policy.commands[0]!.matchedRuleSource).toBe("host_safe_git_status")
		expect(policy.decision.kind).toBe("allow")

		// 2. REAL receiving: registered schema -> AgentRuntime -> approval ->
		//    CommandJobManager.start/prepare/spawnFactory.
		const arm = makeArm(subject)
		await waitForStarts(arm, 1)
		await arm.runPromise

		expect(arm.approvals).toHaveLength(1)
		expect(arm.approvals[0]).toEqual({
			commands: [{ command: "git", args: ["status", "--short"] }],
		})

		// 3. The prepared invocation the inert launch boundary received is the
		//    policy subject, token for token.
		expect(arm.starts).toHaveLength(1)
		expect(arm.starts[0]!.executable).toBe("git")
		expect(arm.starts[0]!.args).toEqual(["status", "--short"])
	})

	it("N02/N04: the lossy-display collision vector is WITHHELD by the real policy and never started when approval is declined", async () => {
		// ONE argument with an embedded space: the flattened display is
		// identical to the two-argument reviewed shape, but the argv is not.
		const collision = { commands: [{ command: "git", args: ["status --short"] }] }

		const policy = evaluateCommandPolicy({
			toolInput: collision,
			hostAuthorization: hostAuthorization([]),
		})
		// Positive promotion is withheld -> ordinary ASK (not a synthesized
		// DENY; the incumbent lattice still permits an explicit operator
		// approval).
		expect(policy.commands[0]!.matchedRuleSource).toBeUndefined()
		expect(policy.decision.kind).toBe("ask")

		const arm = makeArm(collision, { approve: false })
		await arm.runPromise
		await sleep(30)

		// The operator declined: no unauthorized start.
		expect(arm.approvals).toHaveLength(1)
		expect(arm.starts).toHaveLength(0)
	})

	it("N02: an operator-approved collision vector still receives its EXACT argv (no shell re-interpretation)", async () => {
		const collision = { commands: [{ command: "git", args: ["status --short"] }] }
		const arm = makeArm(collision, { approve: true })
		await waitForStarts(arm, 1)
		await arm.runPromise

		expect(arm.starts).toHaveLength(1)
		expect(arm.starts[0]!.executable).toBe("git")
		// ONE argument containing a space — NOT two arguments.
		expect(arm.starts[0]!.args).toEqual(["status --short"])
	})
})
