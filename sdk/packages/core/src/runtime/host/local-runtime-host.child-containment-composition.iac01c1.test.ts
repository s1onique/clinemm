/**
 * ACT-CLINEMM-INFERENCE-ADMISSION-COVERAGE-01-CORRECTION-01 (IAC-01-C1) — W1.
 *
 * THE ACTUAL CHILD EXECUTION WITNESS.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * IAC-01 propagated the task envelope into delegated children at two seams
 * (`runtime-builder.ts:718`, `spawn-tool.ts:173`), but the only witness of
 * that propagation is a CONFIG-BUILDING witness: it asserts object identity
 * and then calls `childConfig.resourceBudget.admitLogicalRequest()` DIRECTLY.
 * That is not child execution. It never constructs a child runtime, never
 * dispatches a model request, and therefore never shows that a real child
 * inference consumes the task-global entitlement — nor that a real child is
 * actually DENIED once the shared entitlement is spent.
 *
 * This witness closes exactly that gap.
 *
 * WHAT IS REAL HERE (nothing re-implemented)
 * -----------------------------------------
 *   LocalRuntimeHost (REAL)                    -- local-runtime-host.ts
 *     resolveTaskResourceBudget()              -- the AUTHORITATIVE host resolution
 *     configWithProvider.resourceBudget        -- the host's publication of the envelope
 *     agentConfig.resourceBudget (:1769)       -- the host hands it to the runtime
 *   SessionRuntime (REAL)                      -- the production orchestrator
 *     createAgentRuntimeConfig()               -- the REAL config builder
 *     createAgentRuntimeImpl (deps seam)       -- production default is `createAgentRuntime`
 *   createDelegatedAgentConfigProvider (REAL)  -- the exact provider runtime-builder.ts:693 builds
 *   buildDelegatedAgentConfig (REAL)           -- the delegated child configuration
 *   AgentRuntime (REAL)                        -- the actual execution loop
 *     enforceLogicalAdmission()                -- charged before every provider dispatch
 *   ResourceAdmissionEnvelope (REAL)           -- the one task-global entitlement
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport, by a deterministic scripted transport that
 *   RECORDS every invocation and THROWS on an invocation it was not
 *   scripted for. ZERO paid inference. The transport is shared by parent
 *   and child, so a single dispatch count covers the whole task.
 *
 * WHAT IS ASSERTED
 * ----------------
 *   W1a  the host resolves the authoritative parent envelope;
 *   W1b  that envelope reaches the delegated child config by IDENTITY;
 *   W1c  the ACTUAL child runtime consumes the SAME envelope;
 *   W1d  parent and child JOINTLY exhaust one finite entitlement, and a
 *        further governed model dispatch is DENIED — asserted on the
 *        transport's recorded dispatches and the envelope's consumed count,
 *        never on a direct `admitLogicalRequest()` call;
 *   W1e  an unbudgeted parent does not acquire a fabricated child entitlement;
 *   W1f  a caller-supplied envelope does not survive absent authoritative
 *        host resolution.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentRuntime, ResourceAdmissionEnvelope } from "@cline/agents";
import type {
	AgentConfig,
	AgentModel,
	AgentModelEvent,
	AgentModelRequest,
	AgentResult,
	AgentTool,
} from "@cline/shared";
import { setClineDir, setHomeDir } from "@cline/shared/storage";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	buildDelegatedAgentConfig,
	createDelegatedAgentConfigProvider,
} from "../../extensions/tools/team/delegated-agent";
import { FileSessionService } from "../../session/services/file-session-service";
import { SessionRuntime } from "../orchestration/session-runtime-orchestrator";
import { LocalRuntimeHost } from "./local-runtime-host";

/**
 * The deliberately SMALL task-global logical entitlement.
 *
 * Three, not two: the witness must show that BOTH the parent and the child
 * charge the same counter, that the counter is what runs out, and that the
 * dispatch which follows exhaustion never reaches the transport.
 */
const TEST_MAX_LOGICAL_REQUESTS = 3;

/**
 * A scripted model transport that RECORDS every invocation.
 *
 * It throws when asked for a step it was not scripted for, so an
 * over-dispatch cannot pass unnoticed: a request that admission should have
 * denied but that reached the transport anyway fails the test outright
 * instead of silently succeeding.
 */
class RecordingTransport implements AgentModel {
	public readonly requests: AgentModelRequest[] = [];
	private readonly steps: Array<() => AgentModelEvent[]>;

	constructor(steps: Array<() => AgentModelEvent[]>) {
		this.steps = [...steps];
	}

	async stream(
		request: AgentModelRequest,
	): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request);
		const step = this.steps.shift();
		if (!step) {
			throw new Error(
				`UNAUTHORIZED DISPATCH: model request #${this.requests.length} reached the transport after the task entitlement was exhausted`,
			);
		}
		const events = step();
		return (async function* () {
			for (const event of events) yield event;
		})();
	}
}

/** A turn that calls `toolName` and ends, so the runtime iterates again. */
const toolCallTurn =
	(toolName: string, index: number): (() => AgentModelEvent[]) =>
	() => [
		{
			type: "tool-call-delta",
			toolCallId: `call-${toolName}-${index}`,
			toolName,
			inputText: JSON.stringify({ text: `step-${index}` }),
		},
		{ type: "finish", reason: "tool-calls" },
	];

const echoTool = (): AgentTool<{ text: string }, { echoed: string }> => ({
	name: "echo",
	description: "Echo",
	inputSchema: { type: "object" },
	async execute(input) {
		return { echoed: input.text };
	},
});

/**
 * Build the REAL `AgentRuntime` from the REAL production runtime config,
 * substituting ONLY the model transport.
 *
 * `SessionRuntimeOrchestratorDeps.createAgentRuntimeImpl` is the seam the
 * production orchestrator itself exposes for this; production leaves it
 * undefined and gets `createAgentRuntime`. Everything else in `config` —
 * including `resourceBudget`, which `createAgentRuntimeConfig` forwarded from
 * the HOST-resolved session configuration — is passed through untouched, so
 * the runtime's admission seam sees the host's envelope.
 */
function withTransport(transport: RecordingTransport) {
	return (config: unknown) =>
		new AgentRuntime({
			...(config as Record<string, unknown>),
			model: transport,
		} as never);
}

interface ObservedChild {
	config: AgentConfig;
	/** The child's terminal result, when its run RESOLVED. */
	result?: AgentResult;
	/** The child's thrown error, when its run REJECTED. */
	error?: Error;
}

/**
 * The child's and the parent's terminal denial, whichever way the production
 * orchestrator surfaced it.
 *
 * `SessionRuntime.run()` resolves a legacy `AgentResult` for a FAILED
 * `AgentRunResult` (the runtime reports the failure in its result rather than
 * throwing) and rejects only for a real exception. Reading both channels is
 * therefore required to observe the denial truthfully — and reading it from
 * the ADMISSION reason string is what distinguishes an admission denial from
 * a transport error such as "UNAUTHORIZED DISPATCH".
 */
function denialText(input: {
	result?: AgentResult;
	error?: Error;
}): string {
	const parts: string[] = [];
	if (input.error) parts.push(input.error.name, input.error.message);
	if (input.result) parts.push(input.result.finishReason, input.result.text);
	return parts.join(" | ");
}

describe("IAC-01-C1 W1 — the ACTUAL child execution witness", () => {
	const envSnapshot = {
		HOME: process.env.HOME,
		CLINE_DIR: process.env.CLINE_DIR,
	};
	let isolatedHomeDir = "";

	beforeEach(() => {
		isolatedHomeDir = mkdtempSync(join(tmpdir(), "iac01c1-child-"));
		process.env.HOME = isolatedHomeDir;
		process.env.CLINE_DIR = join(isolatedHomeDir, ".cline");
		setHomeDir(isolatedHomeDir);
		setClineDir(process.env.CLINE_DIR);
	});

	afterEach(() => {
		process.env.HOME = envSnapshot.HOME;
		process.env.CLINE_DIR = envSnapshot.CLINE_DIR;
		setHomeDir(envSnapshot.HOME ?? "~");
		setClineDir(envSnapshot.CLINE_DIR ?? join("~", ".cline"));
		rmSync(isolatedHomeDir, { recursive: true, force: true });
	});

	function makeHost(
		capture: (config: AgentConfig) => SessionRuntime,
		onBuild?: (input: { config: AgentConfig }) => void,
	): LocalRuntimeHost {
		const runtimeBuilder = {
			build: (buildInput: { config: AgentConfig }) => {
				onBuild?.(buildInput);
				return {
					tools: [],
					shutdown: async () => {},
				};
			},
		};
		return new LocalRuntimeHost({
			distinctId: "iac01c1-child-witness",
			sessionService: new FileSessionService(join(isolatedHomeDir, "sessions")),
			runtimeBuilder: runtimeBuilder as never,
			createAgent: ((config: AgentConfig) => capture(config)) as never,
		});
	}

	function sessionConfig(
		sessionId: string,
		options: {
			resourceLimits?: AgentConfig["resourceLimits"];
			resourceBudget?: AgentConfig["resourceBudget"];
		} = {},
	): never {
		return {
			sessionId,
			providerId: "mock-provider",
			modelId: "mock-model",
			systemPrompt: "test",
			enableTools: false,
			enableSpawnAgent: false,
			enableAgentTeams: false,
			...(options.resourceLimits
				? { resourceLimits: options.resourceLimits }
				: {}),
			// A CALLER-SUPPLIED envelope. The host is the task owner; this is
			// the state W1 must establish the ownership of.
			...(options.resourceBudget
				? { resourceBudget: options.resourceBudget }
				: {}),
		} as never;
	}

	it("W1a-W1d: parent and child jointly exhaust ONE entitlement and further dispatch is denied", async () => {
		// Parent turn 1 delegates; child turns 1-2 each call a tool. The
		// transport is scripted for EXACTLY the finite entitlement, so the
		// dispatch that admission must refuse has no step: reaching the
		// transport at all fails loudly instead of silently succeeding.
		const transport = new RecordingTransport([
			toolCallTurn("delegate", 1),
			toolCallTurn("echo", 2),
			toolCallTurn("echo", 3),
		]);

		let parentConfig: AgentConfig | undefined;
		let observedChild: ObservedChild | undefined;
		let parentRuntime: SessionRuntime | undefined;
		let parentResult: AgentResult | undefined;
		let parentRunError: Error | undefined;

		const delegateTool: AgentTool<{ text: string }, { delegated: string }> = {
			name: "delegate",
			description: "Delegate a bounded objective to a sub-agent",
			inputSchema: { type: "object" },
			async execute() {
				// Production composition, exactly as `runtime-builder.ts:693`
				// builds it: the provider is seeded with the PARENT task's
				// envelope and nothing else.
				const configProvider = createDelegatedAgentConfigProvider({
					providerId: "mock-provider",
					modelId: "mock-model",
					sessionId: "task-child",
					resourceBudget: parentConfig?.resourceBudget,
				});
				const childConfig = buildDelegatedAgentConfig({
					kind: "subagent",
					prompt: "bounded child objective",
					tools: [echoTool() as AgentTool],
					configProvider,
					parentAgentId: "agent-parent",
				});
				// The ACTUAL child runtime: the production orchestrator over the
				// production child config, with only the transport substituted.
				const childRuntime = new SessionRuntime(childConfig, {
					createAgentRuntimeImpl: withTransport(transport) as never,
				});
				observedChild = { config: childConfig };
				try {
					// The ACTUAL child run. A denial is reported by the runtime
					// in its RESULT, so both channels are retained.
					observedChild.result = await childRuntime.run(
						"complete the bounded child objective",
					);
					return { delegated: "completed" };
				} catch (error) {
					observedChild.error =
						error instanceof Error ? error : new Error(String(error));
					// The parent continues: its own next dispatch is what must be
					// denied by the SHARED entitlement.
					return { delegated: "denied" };
				}
			},
		};

		const host = makeHost((config) => {
			parentConfig = config;
			// Only the witness's own delegation tool is appended. The envelope
			// is NOT touched: it is whatever the host published.
			const runtime = new SessionRuntime(
				{
					...config,
					tools: [...(config.tools ?? []), delegateTool as AgentTool],
				},
				{ createAgentRuntimeImpl: withTransport(transport) as never },
			);
			parentRuntime = runtime;
			return runtime;
		});

		try {
			await host.startSession({
				config: sessionConfig("task-parent", {
					resourceLimits: { maxLogicalRequests: TEST_MAX_LOGICAL_REQUESTS },
				}),
			});

			// W1a: the HOST resolved the authoritative parent envelope.
			const parentEnvelope = parentConfig?.resourceBudget as
				| ResourceAdmissionEnvelope
				| undefined;
			expect(parentEnvelope).toBeInstanceOf(ResourceAdmissionEnvelope);
			expect(parentEnvelope?.grantState().authorized).toBe(
				TEST_MAX_LOGICAL_REQUESTS,
			);
			expect(parentEnvelope?.grantState().consumed).toBe(0);

			try {
				parentResult = await parentRuntime?.run("delegate a bounded objective");
			} catch (error) {
				parentRunError =
					error instanceof Error ? error : new Error(String(error));
			}

			// W1b: the envelope reached the delegated child configuration by
			// IDENTITY — the same object, not a copy and not a fresh mint.
			expect(observedChild).toBeDefined();
			expect(observedChild?.config.resourceBudget).toBe(parentEnvelope);

			// W1c/W1d: the ACTUAL child runtime charged the SAME counter, and
			// the JOINT consumption is exactly the finite entitlement.
			expect(parentEnvelope?.grantState().consumed).toBe(
				TEST_MAX_LOGICAL_REQUESTS,
			);

			// W1d: the denied dispatch never reached the transport. The
			// transport was scripted for exactly the finite entitlement, so an
			// extra request would have thrown "UNAUTHORIZED DISPATCH" and
			// pushed the recorded count past the entitlement.
			expect(transport.requests).toHaveLength(TEST_MAX_LOGICAL_REQUESTS);

			// The CHILD was the first party denied once the shared entitlement
			// was spent. The denial is read from the child's TERMINAL OUTCOME and
			// must be the ADMISSION denial — not the transport tripwire.
			const childDenial = denialText(observedChild ?? {});
			expect(childDenial).toContain("Inference admission denied");
			expect(childDenial).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
			expect(childDenial).not.toContain("UNAUTHORIZED DISPATCH");

			// ...and the PARENT's own next dispatch was denied by the SAME
			// task-global entitlement.
			const parentDenial = denialText({
				result: parentResult,
				error: parentRunError,
			});
			expect(parentDenial).toContain("Inference admission denied");
			expect(parentDenial).toContain("LOGICAL_REQUEST_LIMIT_EXHAUSTED");
			expect(parentDenial).not.toContain("UNAUTHORIZED DISPATCH");

			// The denial is the envelope's own accounting, not a transport
			// failure: the counter is spent and the denial was recorded.
			expect(parentEnvelope?.snapshot().logicalRequests).toBe(
				TEST_MAX_LOGICAL_REQUESTS,
			);
			expect(parentEnvelope?.snapshot().denialCount).toBeGreaterThanOrEqual(1);
		} finally {
			await host.dispose();
		}
	});

	it("W1e: an unbudgeted parent does not acquire a fabricated child entitlement", async () => {
		const transport = new RecordingTransport([toolCallTurn("delegate", 1)]);

		let parentConfig: AgentConfig | undefined;
		let observedChild: ObservedChild | undefined;
		let parentRuntime: SessionRuntime | undefined;

		const delegateTool: AgentTool<{ text: string }, { delegated: string }> = {
			name: "delegate",
			description: "Delegate a bounded objective to a sub-agent",
			inputSchema: { type: "object" },
			async execute() {
				const configProvider = createDelegatedAgentConfigProvider({
					providerId: "mock-provider",
					modelId: "mock-model",
					sessionId: "task-child-unbudgeted",
					resourceBudget: parentConfig?.resourceBudget,
				});
				const childConfig = buildDelegatedAgentConfig({
					kind: "subagent",
					prompt: "bounded child objective",
					tools: [],
					configProvider,
				});
				observedChild = { config: childConfig };
				return { delegated: "completed" };
			},
		};

		const host = makeHost((config) => {
			parentConfig = config;
			const runtime = new SessionRuntime(
				{
					...config,
					tools: [...(config.tools ?? []), delegateTool as AgentTool],
				},
				{ createAgentRuntimeImpl: withTransport(transport) as never },
			);
			parentRuntime = runtime;
			return runtime;
		});

		try {
			// NO operator limits: the DEFAULT OFF path.
			await host.startSession({ config: sessionConfig("task-unbudgeted") });

			// The host resolved NO envelope...
			expect(parentConfig?.resourceBudget).toBeUndefined();

			await parentRuntime?.run("delegate").catch(() => {});

			// ...so the child configuration carries none either: no fabricated
			// authority is minted on the child's behalf.
			expect(observedChild).toBeDefined();
			expect(observedChild?.config.resourceBudget).toBeUndefined();
		} finally {
			await host.dispose();
		}
	});

	it("W1f: a caller-supplied envelope does not survive absent authoritative host resolution", async () => {
		const transport = new RecordingTransport([]);
		const callerEnvelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: 500,
		});
		// The caller's envelope has ALREADY consumed part of some allowance
		// that this host never granted.
		callerEnvelope.admitLogicalRequest();

		let parentConfig: AgentConfig | undefined;
		let publishedSessionConfig: AgentConfig | undefined;
		const host = makeHost(
			(config) => {
				parentConfig = config;
				return new SessionRuntime(config, {
					createAgentRuntimeImpl: withTransport(transport) as never,
				});
			},
			(buildInput) => {
				// The host-published `CoreSessionConfig` handed to the runtime
				// builder — the SAME object the host passes to
				// `createSessionSpawnTool` (local-runtime-host.ts:1081), whose
				// fallback delegated-child config reads `resourceBudget`.
				publishedSessionConfig = buildInput.config;
			},
		);

		try {
			await host.startSession({
				config: sessionConfig("task-caller-injected", {
					resourceBudget: callerEnvelope,
				}),
			});

			// The host resolved NO envelope for this session (no operator limits
			// were declared). The HOST is the task owner, so the authoritative
			// answer is "no task envelope": caller state must not install an
			// entitlement the host never authorized.
			//
			// The assertions below are deliberately NON-VACUOUS: the runtime
			// configuration must actually have been produced for THIS session
			// before its envelope is judged.
			expect(parentConfig).toBeDefined();
			expect(parentConfig?.sessionId).toBe("task-caller-injected");
			expect(parentConfig?.resourceBudget).toBeUndefined();

			// THE HOST-BOUNDARY REPRODUCTION.
			//
			// The runtime boundary above is already authoritative because the
			// agentConfig literal assigns `resourceBudget` unconditionally. The
			// PUBLISHED session configuration is not: it is what the host hands
			// to `createSessionSpawnTool`, whose fallback delegated-child config
			// reads `resourceBudget`. The host must not publish an entitlement it
			// never authorized.
			expect(publishedSessionConfig).toBeDefined();
			expect(publishedSessionConfig?.sessionId).toBe("task-caller-injected");
			expect(publishedSessionConfig?.resourceBudget).toBeUndefined();
		} finally {
			await host.dispose();
		}
	});
});
