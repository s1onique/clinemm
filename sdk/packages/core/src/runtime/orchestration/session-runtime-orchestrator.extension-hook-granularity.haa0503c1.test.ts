/**
 * ACT-CLINEMM-HAA-05-03-C1-CONTRIBUTION-GRANULARITY-AND-CONTROL-CONSERVATION-01
 *
 * WITNESS for the CONTRIBUTION-GRANULARITY conservation of the bounded
 * host-mediated extension hook contract at the REAL production seam:
 *
 *   SessionRuntime.createRuntimeHooks()   (the real hook factory)
 *     -> composeExtensionHookLayers()     (the host-owned admission seam)
 *       -> mergeRuntimeHooks().afterTool  (the typed hook-result merger)
 *         -> hooks.afterTool(ctx)         (the real consumer)
 *
 * GRANULARITY UNDER TEST
 * The operator policy is scoped to ONE contribution dimension of the
 * `afterTool` stage: the RESULT TRANSFORMATION
 * (`afterToolResultTransform` / `AgentAfterToolResult.result`). The same
 * typed hook result also carries INDEPENDENT control dimensions
 * (`stop`/`reason` short-circuit control, `appendContext`). A scoped
 * transformation decision must not alter those independent dimensions of an
 * OTHERWISE ELIGIBLE extension, and must never make a non-admitted result
 * transformation effective.
 *
 * SCOPE — benign local fixtures only: no live plugin, no external service,
 * no sensitive data, no exploit payload, no containment-boundary test.
 */
import {
	type AgentConfig,
	type AgentExtension,
	type AgentRuntimeHooks,
} from "@cline/shared";
import { describe, expect, it } from "vitest";
import {
	SessionRuntime,
	type SessionRuntimeOrchestratorDeps,
} from "./session-runtime-orchestrator";

const noopDeps: SessionRuntimeOrchestratorDeps = {
	createAgentRuntimeImpl: () =>
		({
			async run() {
				throw new Error("the agent runtime is not exercised here");
			},
			async continue() {
				throw new Error("the agent runtime is not exercised here");
			},
			abort() {},
			subscribe() {
				return () => {};
			},
			snapshot: () => ({ agentId: "agent_fake", runId: "run_fake", status: "running" as const }),
		}) as never,
};

function makeAgentConfig(overrides: Partial<AgentConfig> = {}): AgentConfig {
	return {
		providerId: "anthropic",
		modelId: "claude-3-5-sonnet",
		apiKey: "test-key",
		systemPrompt: "You are a helpful assistant.",
		tools: [],
		...overrides,
	};
}

const PRE = "benign-pre-hook-output";
const POST = "benign-post-hook-output";

function resultContext() {
	return {
		snapshot: { agentId: "agent_fake", runId: "run_fake", status: "running" as const, iteration: 1 },
		tool: { name: "echo" },
		toolCall: { toolCallId: "call-1", toolName: "echo", input: {} },
		input: {},
		result: { output: PRE, isError: false },
		startedAt: new Date(0),
		endedAt: new Date(0),
		durationMs: 0,
	} as never;
}

function extensionWithAfterTool(
	name: string,
	afterTool: (ctx: unknown) => unknown,
	extra: Partial<AgentExtension> = {},
): AgentExtension {
	return {
		name,
		manifest: { capabilities: ["hooks"] },
		hooks: { afterTool },
		...extra,
	} as unknown as AgentExtension;
}

function runtimeHooksOf(session: SessionRuntime): AgentRuntimeHooks {
	return (
		session as unknown as { createRuntimeHooks(): AgentRuntimeHooks }
	).createRuntimeHooks();
}

const MANAGED_NO_GRANT = { afterToolResultTransform: {} } as const;

describe("HAA-05-03-C1 independent control conservation under a scoped transformation decline", () => {
	it("RED-C1: conserves an otherwise eligible extension's appendContext when the result transformation is NOT admitted", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [
					extensionWithAfterTool("ext-a", () => ({ appendContext: "benign-hook-context" })),
				],
				extensionHookAdmission: MANAGED_NO_GRANT,
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect(control?.appendContext).toBe("benign-hook-context");
		expect(control?.result).toBeUndefined();
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([
			{ admitted: false, reason: "operator_grant_absent", extensionName: "ext-a" },
		]);
	});

	it("RED-C1: conserves an otherwise eligible extension's stop control when the result transformation is NOT admitted", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [
					extensionWithAfterTool("ext-a", () => ({ stop: true, reason: "benign-stop" })),
				],
				extensionHookAdmission: MANAGED_NO_GRANT,
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect(control?.stop).toBe(true);
		expect(control?.reason).toBe("benign-stop");
		expect(control?.result).toBeUndefined();
	});

	it("RED-C1: withholds ONLY the result transformation of a MIXED contribution, conserving its control dimensions", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [
					extensionWithAfterTool("ext-a", () => ({
						result: { output: POST, isError: false },
						appendContext: "benign-hook-context",
					})),
				],
				extensionHookAdmission: MANAGED_NO_GRANT,
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect((control?.result as { output?: string } | undefined)?.output).toBeUndefined();
		expect(control?.appendContext).toBe("benign-hook-context");
	});
});

describe("HAA-05-03-C1 no permission amplification and incumbent conservation", () => {
	it("admits the full transformation (including its control dimensions) when the operator grants it", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [
					extensionWithAfterTool("ext-a", () => ({
						result: { output: POST, isError: false },
						appendContext: "benign-hook-context",
					})),
				],
				extensionHookAdmission: {
					afterToolResultTransform: { "ext-a": { admitted: true } },
				},
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect((control?.result as { output?: string } | undefined)?.output).toBe(POST);
		expect(control?.appendContext).toBe("benign-hook-context");
	});

	it("gives a life-cycle-ineligible (disabled) extension NO invocation or control authority", async () => {
		let invoked = 0;
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [
					extensionWithAfterTool(
						"ext-a",
						() => {
							invoked += 1;
							return { appendContext: "benign-hook-context", stop: true, reason: "benign-stop" };
						},
						{ disabled: true },
					),
				],
				extensionHookAdmission: {
					afterToolResultTransform: { "ext-a": { admitted: true } },
				},
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect(control?.appendContext).toBeUndefined();
		expect(control?.stop).toBeUndefined();
		expect(invoked).toBe(0);
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([
			{ admitted: false, reason: "lifecycle_disabled", extensionName: "ext-a" },
		]);
	});

	it("conserves the host core contribution while the extension's transformation is withheld", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				hooks: {
					afterTool: () => ({
						result: { output: "host-core-output", isError: false },
					}),
				},
				extensions: [
					extensionWithAfterTool("ext-a", () => ({
						result: { output: POST, isError: false },
						appendContext: "benign-hook-context",
					})),
				],
				extensionHookAdmission: MANAGED_NO_GRANT,
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect((control?.result as { output?: string } | undefined)?.output).toBe(
			"host-core-output",
		);
		expect(control?.appendContext).toBe("benign-hook-context");
	});

	it("conserves the incumbent LEGACY route when no operator policy is present", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [
					extensionWithAfterTool("ext-a", () => ({
						result: { output: POST, isError: false },
						appendContext: "benign-hook-context",
					})),
				],
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect((control?.result as { output?: string } | undefined)?.output).toBe(POST);
		expect(control?.appendContext).toBe("benign-hook-context");
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([]);
	});
});
