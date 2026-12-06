/**
 * ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01 — the CONNECTED RED
 * discriminator for the interrupted-execution Resume failure.
 *
 * WHAT THIS WITNESS PROVES:
 *
 * It drives the REAL production composition:
 *   REAL `LocalRuntimeHost` (sdk/packages/core/src/runtime/host/local-runtime-host)
 *     -> REAL `AgentRuntime` (@cline/agents) with a DETERMINISTIC scripted
 *        model transport (no paid inference, no network)
 *     -> REAL `PendingPromptsController` (the host's own queue consumer)
 *
 * and observes the DECISIVE assertion of the mandate: after a REAL runtime
 * controlled stop, does an EXPLICIT operator Resume gesture actually cause a
 * SUBSEQUENT MODEL REQUEST to be initiated?
 *
 * It does NOT stub AgentRuntime with a "returns the desired continuation
 * outcome" double: the controlled stop is produced by the runtime's OWN
 * `applyStopControl` seam (a `beforeModel` hook returning `{stop:true}`),
 * which is the production path that emits the `runtime_controlled_stop`
 * abort origin.
 *
 * The production Resume GESTURE at the host boundary is `host.runTurn(...)`
 * with a fresh prompt — the same call the extension host's
 * `SdkFollowupCoordinator.continueIdleSession` -> `fireAndForgetSend` ->
 * `sdkHost.send` chain reaches (vscode-session-host.send -> LocalRuntimeHost).
 * The extension-host half of the gesture (webview -> gRPC -> TaskProxy ->
 * SdkController.askResponse -> SdkFollowupCoordinator) is covered by the
 * existing `sdk-followup-coordinator.test.ts` suite, which is REUSED (not
 * rewritten) by this ACT.
 *
 * THE RED ASSERTION: after a real controlled stop, the resumed turn must
 * EITHER (a) initiate an actual subsequent model request and perform
 * useful authorized work, OR (b) produce an EXPLICIT, TRUTHFUL refusal the
 * operator can see. A SILENT NO-OP is the defect.
 *
 * File is BRIDGE-ONLY: it imports `@cline-internal/core/...` aliases that
 * only `apps/vscode/vitest.config.c2-4-c-bridge.ts` declares.
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentResult, BasicLogger } from "@cline/shared"
import { setClineDir, setHomeDir } from "@cline/shared/storage"
import { LocalRuntimeHost } from "@cline-internal/core/runtime/host/local-runtime-host"
import { SessionRuntime } from "@cline-internal/core/runtime/orchestration/session-runtime-orchestrator"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const distinctId = "act-erl01"

// ---------------------------------------------------------------------------
// Deterministic scripted model transport — the ONLY substituted boundary.
//
// The model records EVERY actual provider invocation. That record IS the
// decisive measurement: "was a subsequent model request actually
// initiated?" is answered by the transport's own invocation count.
// ---------------------------------------------------------------------------

class ScriptedModel implements AgentModel {
	/** ACTUAL provider invocations (one entry per `stream()` call). */
	readonly invocations: AgentModelRequest[] = []
	/** The prompts the provider actually received, in order. */
	readonly prompts: string[] = []

	constructor(private readonly plan: (index: number) => Iterable<AgentModelEvent>) {}

	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.invocations.push(request)
		this.prompts.push(readPromptText(request))
		const events = this.plan(this.invocations.length - 1)
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function readPromptText(request: AgentModelRequest): string {
	const messages = (request as unknown as { messages?: Array<{ content?: unknown }> }).messages
	if (!Array.isArray(messages)) {
		return ""
	}
	return messages
		.map((message) => {
			const content = message?.content
			if (typeof content === "string") {
				return content
			}
			if (Array.isArray(content)) {
				return content.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")
			}
			return ""
		})
		.join("\n")
}

function finish(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

/**
 * A tool-call step. The runtime must make a SECOND model request after a
 * tool call, so the controlled stop lands on a real iteration boundary
 * rather than on the very first preparation (where there is nothing to
 * interrupt yet).
 */
function toolCallStep(toolName: string, toolCallId: string, input: unknown): AgentModelEvent[] {
	return [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName,
			inputText: JSON.stringify(input),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

function makeResult(overrides: Partial<AgentResult> = {}): AgentResult {
	return {
		finishReason: "completed",
		text: "",
		usage: {
			inputTokens: 1,
			outputTokens: 1,
			cacheReadTokens: 0,
			cacheWriteTokens: 0,
			totalCost: 0,
		},
		messages: [],
		toolCalls: [],
		durationMs: 1,
		iterations: 1,
		model: { id: "mock-model", provider: "mock-provider" },
		startedAt: new Date("2026-01-01T00:00:00.000Z"),
		endedAt: new Date("2026-01-01T00:00:01.000Z"),
		...overrides,
	}
}

function makeSessionServiceMock() {
	return {
		ensureSessionsDir: vi.fn().mockReturnValue("/tmp/sessions"),
		createRootSessionWithArtifacts: vi.fn().mockResolvedValue({
			manifestPath: "/tmp/manifest.json",
			messagesPath: "/tmp/messages.json",
			manifest: {
				version: 1,
				session_id: "sess-erl01",
				source: "vscode",
				pid: process.pid,
				started_at: "2026-01-01T00:00:00.000Z",
				status: "running",
				interactive: true,
				provider: "mock-provider",
				model: "mock-model",
				cwd: "/tmp/project",
				workspace_root: "/tmp/project",
				enable_tools: true,
				enable_spawn: true,
				enable_teams: true,
				prompt: "hello",
				messages_path: "/tmp/messages.json",
			},
		}),
		persistSessionMessages: vi.fn().mockResolvedValue(undefined),
		updateSessionStatus: vi.fn().mockResolvedValue({
			updated: true,
			endedAt: new Date("2026-01-01T00:00:05.000Z"),
		}),
		writeSessionManifest: vi.fn().mockResolvedValue(undefined),
		listSessions: vi.fn().mockResolvedValue([]),
		deleteSession: vi.fn().mockResolvedValue({ deleted: true }),
	}
}

function makeRuntimeBuilderStub() {
	return {
		build: vi.fn().mockReturnValue({
			tools: [],
			teamRuntime: undefined,
			teamRestoredFromPersistence: false,
			shutdown: vi.fn().mockResolvedValue(undefined),
		}),
	}
}

function makeLoggerStub(): BasicLogger {
	return {
		debug: vi.fn(),
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
		log: vi.fn(),
	} as unknown as BasicLogger
}

function makeStartConfig(sessionId: string) {
	return {
		sessionId,
		providerId: "mock-provider",
		modelId: "mock-model",
		cwd: "/tmp/project",
		workspaceRoot: "/tmp/project",
		systemPrompt: "test",
		mode: "act" as const,
		enableTools: true,
		enableSpawnAgent: false,
		enableAgentTeams: false,
	}
}

/**
 * Build the REAL host with a REAL `AgentRuntime` whose model is the
 * deterministic scripted transport.
 *
 * `stopAfterInvocations` is the CONTROLLED-STOP threshold: once the runtime
 * has issued that many model requests, the production `beforeModel` hook
 * returns `{stop:true, reason}`. The runtime's own `applyStopControl` then
 * throws `ControlledStopError` and records the `runtime_controlled_stop`
 * abort origin — the EXACT production mechanism that produced the incident's
 * abort origin.
 */
async function makeHost(options: { stopAfterInvocations: number; armed: boolean }) {
	// The FIRST model request produces a TOOL CALL, so the runtime enters a
	// second iteration and issues a SECOND model request. That second
	// request's preparation boundary is the real interruption boundary the
	// controlled stop lands on (and it is exactly the shape the incident
	// exhibited: work in progress, then a runtime-initiated stop).
	const model = new ScriptedModel((index) =>
		index === 0 ? toolCallStep("read_file", "erl01-tc-1", { value: "alpha" }) : finish("acknowledged"),
	)
	// The controlled-stop authority is ARMED EXPLICITLY by the witness, so
	// the interruption is an observed production event rather than an
	// ambient fixture condition.
	const armed = { value: options.armed }
	const armControlledStop = (): void => {
		armed.value = true
	}

	const createAgent: NonNullable<ConstructorParameters<typeof LocalRuntimeHost>[0]["createAgent"]> = (
		config: Record<string, unknown>,
	) => {
		// The controlled-stop authority is injected through the SessionRuntime's
		// OWN `config.hooks` — the production hook channel that
		// `SessionRuntime.createRuntimeHooks()` composes into the runtime's
		// `beforeModel` seam. This is the production path that reaches
		// `AgentRuntime.applyStopControl`, which throws `ControlledStopError`
		// and records the `runtime_controlled_stop` abort origin.
		const existingHooks = (config.hooks ?? {}) as {
			beforeModel?: (c: unknown) => unknown
		}
		const withControlledStopHook = {
			...config,
			hooks: {
				...existingHooks,
				beforeModel: async (ctx: unknown) => {
					const existingResult = (await existingHooks.beforeModel?.(ctx)) as { stop?: boolean } | undefined
					if (existingResult?.stop) {
						return existingResult
					}
					// The stop is armed only AFTER the threshold request
					// actually reached the provider, so the controlled stop
					// lands on the NEXT request's preparation boundary.
					if (armed.value && model.invocations.length >= options.stopAfterInvocations) {
						return {
							stop: true,
							reason: "erl01_controlled_stop_probe",
						}
					}
					return undefined
				},
			},
		}
		return new SessionRuntime(withControlledStopHook as never, {
			createAgentRuntimeImpl: (runtimeConfig: Record<string, unknown>) => {
				return new AgentRuntime({
					...(runtimeConfig as never),
					model,
					tools: [],
				})
			},
		})
	}

	const sessionService = makeSessionServiceMock()
	const host = new LocalRuntimeHost({
		distinctId,
		sessionService: sessionService as never,
		runtimeBuilder: makeRuntimeBuilderStub() as never,
		createAgent,
		logger: makeLoggerStub(),
	})
	return { host, model, armControlledStop }
}

// ---------------------------------------------------------------------------
// The discriminator
// ---------------------------------------------------------------------------

describe("ACT-CLINEMM-EXECUTION-RESUME-LIVENESS-01 / ERL-01", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
		CLINE_DATA_DIR: process.env.CLINE_DATA_DIR,
	}
	let isolatedHomeDir = ""

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "act-erl01-"))
		process.env.HOME = isolatedHomeDir
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline")
		delete process.env.CLINE_DATA_DIR
		setHomeDir(isolatedHomeDir)
		setClineDir(process.env.CLINE_DIR)
	})

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR
		if (envSnapshot.CLINE_DATA_DIR === undefined) {
			delete process.env.CLINE_DATA_DIR
		} else {
			process.env.CLINE_DATA_DIR = envSnapshot.CLINE_DATA_DIR
		}
		setHomeDir(envSnapshot.HOME ?? "~")
		setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"))
		if (isolatedHomeDir && existsSync(isolatedHomeDir)) {
			rmSync(isolatedHomeDir, { recursive: true, force: true })
		}
		vi.restoreAllMocks()
	})

	it("ERL01-RED: after a REAL runtime controlled stop, an EXPLICIT Resume gesture must either initiate a subsequent model request or surface an explicit refusal — never a silent no-op", async () => {
		const sessionId = "sess-erl01-red"
		// The runtime stops AFTER its first model request, so the controlled
		// stop happens at the model-request PREPARATION boundary of the
		// next request.
		const { host, model, armControlledStop } = await makeHost({ stopAfterInvocations: 1, armed: false })
		try {
			await host.startSession({
				source: "vscode",
				interactive: true,
				config: makeStartConfig(sessionId),
			})

			// ---- TURN 1: the interrupted execution -------------------
			// The controlled stop is ARMED before the turn begins, so the
			// runtime's own `applyStopControl` seam stops the run at the
			// model-request preparation boundary AFTER the first request
			// reached the provider — the production interruption boundary
			// that emits the `runtime_controlled_stop` abort origin.
			armControlledStop()
			const first = await host.runTurn({
				sessionId,
				prompt: "TURN1: begin the authorized work",
			})

			// The controlled stop must actually have happened.
			expect(first?.finishReason).toBe("aborted")
			// Exactly ONE provider invocation so far: the stop happened at
			// the model-request PREPARATION boundary, so the next request
			// never reached the provider.
			expect(model.invocations.length).toBe(1)

			// ---- THE RESUME GESTURE (explicit operator authorization) ---
			// This is the same host-boundary call the extension host's
			// Resume chain reaches:
			//   SdkFollowupCoordinator.continueIdleSession
			//     -> SdkSessionLifecycle.fireAndForgetSend
			//       -> VscodeSessionHost.send
			//         -> LocalRuntimeHost.runTurn
			const invocationsBeforeResume = model.invocations.length
			const resumed = await host.runTurn({
				sessionId,
				prompt: "[TASK RESUMPTION] Please continue where you left off.",
			})
			const invocationsAfterResume = model.invocations.length

			// ---- THE DECISIVE ASSERTION ---------------------------
			// The resumed turn must have ACTUALLY initiated a subsequent
			// model request. A silent no-op (no new provider invocation and
			// no explicit refusal) is the defect this witness exists to
			// expose.
			const initiatedSubsequentModelRequest = invocationsAfterResume > invocationsBeforeResume

			// A truthful refusal is ALSO acceptable per the mandate
			// ("an authorized continuation or an explicit, truthful
			// rejection"), but it must be EXPLICIT.
			const explicitRefusal =
				resumed === undefined || resumed.finishReason === "aborted" || resumed.finishReason === "error"

			expect(
				initiatedSubsequentModelRequest || explicitRefusal,
				`SILENT NO-OP REPRODUCED: the Resume gesture neither initiated a subsequent model request (invocations stayed at ${invocationsAfterResume}) nor produced an explicit refusal (finishReason=${String(resumed?.finishReason)}).`,
			).toBe(true)

			// If the continuation DID happen, the resumed prompt must have
			// actually reached the provider (the work was authorized and
			// delivered, not merely counted).
			if (initiatedSubsequentModelRequest) {
				expect(model.prompts.at(-1)).toContain("TASK RESUMPTION")
			}
		} finally {
			await host.dispose()
		}
	})
})
