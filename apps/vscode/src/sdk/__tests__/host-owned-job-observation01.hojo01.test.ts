/**
 * ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01 (HOJO-01) — PRINCIPAL H1
 * CONNECTED WITNESS.
 *
 * WHAT THIS FILE ESTABLISHES.
 *
 * A DEFAULT (notify-disabled) background job's terminal fact is retained by
 * the host (`recordNonNotifyTerminalObservation` + `recordTerminalReceipt`)
 * but is NOT delivered to the model. The only production consumer is a
 * MODEL-ORIGINATED `command_status` call. The consequence is mandatory model
 * polling: with the completion barrier's §0.1 second conjunct
 * (unconsumed terminal results == 0) the model must discover terminal facts
 * it never asked for, and completion is admitted only after it does.
 *
 * THE COMPOSITION (all production classes; only the MODEL TRANSPORT is
 * scripted, the same accepted seam used by
 * `async-observation-connected-witness.aol01.c24-c-bridge.test.ts`):
 *
 *   - REAL `AgentRuntime` from `@cline/agents` — the real agent loop, the
 *     real tool dispatch, the real `tool-started` / `tool-finished` events.
 *   - REAL `createVscodeRunCommandsTool` (production factory) — the real
 *     `run_commands` execution tool, exercising the DEFAULT notify-disabled
 *     background path (`recordNonNotifyTerminalObservation`).
 *   - REAL `CommandJobManager` — the authoritative job lifecycle, real
 *     subprocesses, real exit codes.
 *   - REAL `BackgroundNotifyCoordinator` — the production observation
 *     authority (`tryReserveObservationCapacity` /
 *     `recordNonNotifyTerminalObservation` / `recordTerminalReceipt`).
 *   - A `ScriptedModel` that NEVER issues `command_status`.
 *
 * THE ASSERTED CONTRACT (the RED).
 *
 * After both background jobs have reached terminal state, at the NEXT
 * legitimate model-request boundary the model-facing request must contain
 * BOTH terminal facts with their correct job identities, terminal classes and
 * exit statuses — because the host already knows them. The model must not be
 * required to discover them through `command_status`.
 *
 * Against the unmodified production tree these assertions FAIL: neither
 * terminal fact appears in any model-facing request, and the observation
 * obligations remain outstanding. That failure IS the RED.
 *
 * NOT ESTABLISHED by this file (it does not claim them):
 *   - completion admission / BCB01 §0.1 settlement (a separate witness),
 *   - notification preference behaviour for notify=enabled,
 *   - physical durability / restart recovery (out of scope).
 */

import { AgentRuntime } from "@cline/agents"
import type { AgentMessage, AgentModel, AgentModelEvent, AgentModelRequest, ITelemetryService } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { BackgroundNotifyCoordinator } from "@/sdk/background-notify-coordinator"
import { CommandJobManager } from "@/sdk/command-job-manager"
import {
	composeHostOwnedTerminalFactDelivery,
	createHostOwnedTerminalFactDeliveryHook,
} from "@/sdk/host-owned-terminal-fact-delivery"
import { createVscodeRunCommandsTool } from "@/sdk/vscode-run-commands-tool"

// The production `run_commands` tool snapshots the user's shell through
// `getShellForProfile()`. Under the unit-test host `os.userInfo().shell` is
// the literal string `"unknown"` (not a falsy value), so the production
// resolver returns a non-existent executable and the REAL supervisor can
// never spawn. This is a HOST-CONFIGURATION seam, not the mechanism under
// test: the witness pins the shell to a POSIX shell that exists on every
// supported host.
vi.mock("@/utils/shell", () => ({
	getShellForProfile: () => "/bin/sh",
}))

// The REAL `createVscodeRunCommandsTool` factory snapshots the user's
// terminal profile through `StateManager`. The unit-test host has no
// initialized StateManager, so the settings read is stubbed. This is the
// SAME seam the existing `observation-capacity-correction01.runtime` and
// `vscode-run-commands-tool` suites stub; no admission logic is affected.
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalSettingsKey: () => undefined }),
	},
}))

// The real telemetry proxy lazily initializes a TelemetryService that
// requires a HostProvider the unit-test host does not set up. Same seam
// as the existing run-commands tool suite.
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
	},
}))

const OWNER_SESSION_ID = "sess-hojo01-connected-owner"
const OWNER_TASK_ID = "task-hojo01-connected-owner"

/**
 * The failing job's IDENTIFIABLE BOUNDED OUTPUT.
 *
 * It is produced by the shell at RUNTIME (`$((6+1))`) so the literal string
 * `HOJO01_OUTPUT_7` never appears in the launching command the model wrote.
 * A request that contains this literal therefore carries ACTUAL command
 * output, not an echo of the tool-call input.
 */
const FAILURE_OUTPUT = "HOJO01_OUTPUT_7"
const FAILURE_EXIT_CODE = 7

/** A minimal telemetry sink: the runtime requires one to be shaped correctly. */
function createTelemetryMock(): ITelemetryService {
	return {
		trackEvent: () => {},
		trackError: () => {},
		captureException: () => {},
		setProvider: () => {},
		setSession: () => {},
	} as unknown as ITelemetryService
}

/** A model that replays a fixed script and records every provider request. */
class ScriptedModel implements AgentModel {
	public readonly requests: AgentModelRequest[] = []

	constructor(
		private readonly steps: Array<(request: AgentModelRequest) => Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>>,
	) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		if (!step) {
			throw new Error("No scripted model step available")
		}
		return toAsyncIterable(step(request))
	}
}

async function* toAsyncIterable(
	items: Iterable<AgentModelEvent> | AsyncIterable<AgentModelEvent>,
): AsyncIterable<AgentModelEvent> {
	if (Symbol.asyncIterator in items) {
		for await (const item of items as AsyncIterable<AgentModelEvent>) {
			yield item
		}
		return
	}
	for (const item of items as Iterable<AgentModelEvent>) {
		yield item
	}
}

/** The full model-facing text of one provider request (for fact search). */
function requestText(request: AgentModelRequest): string {
	return JSON.stringify(request.messages ?? [])
}

/** The tool names the runtime actually dispatched, from its own messages. */
function toolCallNamesFrom(messages: readonly AgentMessage[]): string[] {
	const names: string[] = []
	for (const message of messages) {
		for (const part of message.content) {
			const candidate = part as unknown as { type?: string; toolName?: string }
			if (candidate.type === "tool-call" && typeof candidate.toolName === "string") {
				names.push(candidate.toolName)
			}
		}
	}
	return names
}

/** Every tool-result payload in the runtime's own message history. */
function toolResultsFrom(messages: readonly AgentMessage[]): string[] {
	const results: string[] = []
	for (const message of messages) {
		for (const part of message.content) {
			if (part.type === "tool-result") {
				// `run_commands` returns `ToolOperationResult[]`; each entry
				// carries the JSON payload on its `result` field. Flatten so a
				// caller sees the payload strings themselves.
				const output = part.output as unknown
				if (Array.isArray(output)) {
					for (const entry of output) {
						if (entry && typeof entry === "object" && typeof (entry as { result?: unknown }).result === "string") {
							results.push((entry as { result: string }).result)
						} else {
							results.push(JSON.stringify(entry))
						}
					}
					continue
				}
				results.push(typeof output === "string" ? output : JSON.stringify(output))
			}
		}
	}
	return results
}

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
const originalShell = process.env.SHELL

let manager: CommandJobManager | undefined
let coordinator: BackgroundNotifyCoordinator | undefined

beforeEach(() => {
	// The experimental Seatbelt sandbox is disabled so the REAL manager
	// reaches its CLASSIC supervised spawn path — the same repository
	// break-glass used by `containment-process-fixture.a2.test.ts` and by
	// `async-observation-connected-witness.aol01.c24-c-bridge.test.ts`.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	// The production `run_commands` tool snapshots the user's shell through
	// `getShell()`. The unit-test host has no `SHELL` environment variable,
	// so `getShellFromEnv()` would fall back to a platform path that need not
	// exist on the host (e.g. `/bin/bash` is absent on NixOS). Pin a POSIX
	// shell that exists on every supported host so the witness exercises the
	// real background execution path instead of failing to spawn.
	process.env.SHELL = originalShell || "/bin/sh"
})

afterEach(async () => {
	coordinator?.dispose()
	coordinator = undefined
	await manager?.dispose()
	manager = undefined
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
	if (originalShell === undefined) {
		delete process.env.SHELL
	} else {
		process.env.SHELL = originalShell
	}
})

/**
 * The connected witness.
 *
 * Runs ONE agent turn that launches TWO default (notify-disabled) background
 * jobs — one exiting 0, one exiting non-zero with bounded output — then, once
 * both are terminal, runs a SECOND legitimate model turn and returns the
 * ACTUAL model-facing requests.
 */
async function runPrincipalWitness(): Promise<{
	requests: AgentModelRequest[]
	jobIds: string[]
	toolNames: string[]
	successJobId: string
	failureJobId: string
	unconsumedTerminalCount: number
}> {
	manager = new CommandJobManager()

	const owner = { sessionId: OWNER_SESSION_ID, taskId: OWNER_TASK_ID }

	coordinator = new BackgroundNotifyCoordinator({
		resolveActiveOwner: () => owner,
		// Notify-enabled transport. This witness never uses it (both jobs are
		// notify-disabled), so a delivery here would itself be a defect.
		enqueueTerminalWake: async () => ({ kind: "delivered" as const }),
		now: () => Date.now(),
	})

	const runTool = createVscodeRunCommandsTool({
		cwd: process.cwd(),
		getTerminalManager: () => {
			throw new Error("foreground terminal not used by this witness")
		},
		vscodeTerminalExecutionMode: "backgroundExec",
		commandJobManager: manager,
		backgroundWaitBudgetMs: 5,
		backgroundExecutionDeadlineMs: 30_000,
		backgroundNotifyCoordinator: coordinator,
		resolveActiveOwner: () => owner,
	})

	const successCommand = `/bin/sh -c "sleep 0.2; exit 0"`
	// The marker is assembled by the SHELL at runtime so its literal value is
	// absent from the launching command text (see FAILURE_OUTPUT).
	const failureCommand = `/bin/sh -c "sleep 0.2; printf 'HOJO01_OUTPUT_%s\\n' $((6+1)); exit ${FAILURE_EXIT_CODE}"`

	const model = new ScriptedModel([
		// Turn 1 — launch BOTH default (notify-disabled) background jobs.
		() => [
			{
				type: "tool-call-delta",
				toolCallId: "tc-hojo-success",
				toolName: runTool.name,
				input: { commands: [successCommand] },
			},
			{
				type: "tool-call-delta",
				toolCallId: "tc-hojo-failure",
				toolName: runTool.name,
				input: { commands: [failureCommand] },
			},
			{ type: "finish", reason: "tool-calls" },
		],
		// Turn 1 completion — a plain assistant message. NO command_status.
		() => [
			{ type: "text-delta", text: "launched both background jobs" },
			{ type: "finish", reason: "stop" },
		],
		// Turn 2 — a subsequent LEGITIMATE inference boundary. The model does
		// productive semantic work and does NOT poll any job.
		() => [
			{ type: "text-delta", text: "summarising the completed work" },
			{ type: "finish", reason: "stop" },
		],
	])

	const runtime = new AgentRuntime({
		sessionId: OWNER_SESSION_ID,
		agentId: "agent-hojo01-connected",
		conversationId: "conv-hojo01-connected",
		model,
		tools: [runTool],
		toolPolicies: { "*": { autoApprove: true } },
		// The PRODUCTION host-owned delivery composition: the SAME hook factory
		// and the SAME composition helper `SdkSessionConfigBuilder` uses in
		// production, bound to the REAL coordinator.
		hooks: composeHostOwnedTerminalFactDelivery(
			{},
			createHostOwnedTerminalFactDeliveryHook({
				resolveOwner: () => owner,
				getPendingFacts: (factOwner) =>
					coordinator!.pendingNonNotifyTerminalFactsForOwner(factOwner.sessionId, factOwner.taskId),
				settleFacts: (input) => coordinator!.deliverNonNotifyTerminalFacts(input),
			}),
		),
		...createTelemetryMock(),
	})

	const firstRun = await runtime.run("launch the two background jobs")
	// The runtime's OWN record of the tool calls it dispatched. This is the
	// authority for "the model never polled", not the script's intent.
	const toolNames: string[] = toolCallNamesFrom(firstRun.messages)
	const launched = toolResultsFrom(firstRun.messages)
	const jobIds: string[] = []
	for (const raw of launched) {
		try {
			const parsed = JSON.parse(raw) as { jobId?: string; status?: string }
			if (parsed.jobId) jobIds.push(parsed.jobId)
		} catch {
			// not a run_commands payload
		}
	}
	expect(jobIds.length, `debug launched=${JSON.stringify(launched)} toolNames=${JSON.stringify(toolNames)}`).toBe(2)
	const [successJobId, failureJobId] = jobIds

	// Wait for BOTH real subprocesses to reach terminal state.
	for (const jobId of jobIds) {
		await manager.status({ jobId, waitMs: 5000 })
	}
	for (let i = 0; i < 200; i += 1) {
		if (manager.activeCount === 0) break
		await new Promise((resolve) => setTimeout(resolve, 25))
	}
	expect(manager.activeCount).toBe(0)

	// A SUBSEQUENT legitimate inference boundary.
	await runtime.run("continue with the remaining semantic work")

	return {
		requests: model.requests,
		jobIds,
		toolNames,
		successJobId,
		failureJobId,
		unconsumedTerminalCount: coordinator.unconsumedTerminalCountForOwner(OWNER_SESSION_ID, OWNER_TASK_ID),
	}
}

describe("HOJO-01 H1 — host-owned delivery of default (notify-disabled) terminal facts", () => {
	it("delivers BOTH terminal facts to an actual subsequent model request without any command_status call", async () => {
		const witness = await runPrincipalWitness()

		// The model never polled. This is asserted from the runtime's OWN
		// tool dispatch record, not from the script's intent.
		expect(witness.toolNames).toContain("run_commands")
		expect(witness.toolNames).not.toContain("command_status")

		// There IS a subsequent model-facing request (the second turn).
		expect(witness.requests.length).toBeGreaterThanOrEqual(3)
		const subsequent = witness.requests[witness.requests.length - 1]
		const subsequentText = requestText(subsequent)

		// THE CONTRACT: the host already knows both terminal facts, so the
		// subsequent request must carry them, keyed by their real identities.
		expect(subsequentText).toContain(witness.successJobId)
		expect(subsequentText).toContain(witness.failureJobId)

		// ... with terminal classes and exit statuses that only the host knows.
		// These patterns are satisfied only by DELIVERED terminal facts: the
		// launching command text contains neither an exit-code assignment nor
		// the runtime-assembled output marker.
		expect(subsequentText).toMatch(/exitCode=(0|7)/)
		expect(subsequentText).toContain(`jobId=${witness.successJobId} terminalState=exited exitCode=0`)
		expect(subsequentText).toContain(`jobId=${witness.failureJobId} terminalState=exited exitCode=7`)
		expect(subsequentText).toContain(FAILURE_OUTPUT)

		// The observation obligation was settled by the HOST, not the model.
		expect(witness.unconsumedTerminalCount).toBe(0)
	}, 60_000)
})
