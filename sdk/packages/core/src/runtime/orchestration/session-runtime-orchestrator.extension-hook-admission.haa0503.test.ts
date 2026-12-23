/**
 * ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01
 *
 * WITNESS for the bounded host-mediated extension hook contribution
 * contract on the REAL production seam:
 *
 *   SessionRuntime.createRuntimeHooks()   (the real hook factory)
 *     -> composeExtensionHookLayers()     (the host-owned admission seam)
 *       -> hooks.afterTool(ctx)           (the real consumer)
 *
 * SCOPE — ONE contribution class only: the `afterTool` RESULT-TRANSFORMATION
 * contribution of a capability-managed extension. The cases are benign,
 * local fixtures: no live plugin, no external service, no sensitive data.
 */
import {
	type AgentConfig,
	type AgentExtension,
	type AgentRuntimeHooks,
	isManagedAfterToolRoute,
	resolveExtensionHookAdmission,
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

function transformingExtension(
	name: string,
	extra: Partial<AgentExtension> = {},
): AgentExtension {
	return {
		name,
		manifest: { capabilities: ["hooks"] },
		hooks: {
			afterTool: () => ({ result: { output: POST, isError: false } }),
		},
		...extra,
	} as AgentExtension;
}

function runtimeHooksOf(session: SessionRuntime): AgentRuntimeHooks {
	return (
		session as unknown as { createRuntimeHooks(): AgentRuntimeHooks }
	).createRuntimeHooks();
}

describe("HAA-05-03 declared-versus-authorized admission predicate", () => {
	const policy = { afterToolResultTransform: { "ext-a": { admitted: true } } };
	const base = {
		extensionName: "ext-a",
		declaredCapabilities: ["hooks"],
		disabled: false,
		hasHook: true,
	};

	it("admits only when the operator grant is present (declaration alone is not authorization)", () => {
		expect(resolveExtensionHookAdmission({ observation: base, policy })).toEqual({
			admitted: true,
			reason: "admitted",
			extensionName: "ext-a",
		});
		expect(resolveExtensionHookAdmission({ observation: base, policy: undefined }))
			.toEqual({ admitted: false, reason: "operator_grant_absent", extensionName: "ext-a" });
		expect(resolveExtensionHookAdmission({ observation: base, policy: { afterToolResultTransform: {} } }))
			.toEqual({ admitted: false, reason: "operator_grant_absent", extensionName: "ext-a" });
	});

	it("rejects absent declaration, absent hook, disabled lifecycle and invalid identity", () => {
		expect(resolveExtensionHookAdmission({ observation: { ...base, declaredCapabilities: [] }, policy }))
			.toEqual({ admitted: false, reason: "declaration_absent", extensionName: "ext-a" });
		expect(resolveExtensionHookAdmission({ observation: { ...base, hasHook: false }, policy }))
			.toEqual({ admitted: false, reason: "hook_absent", extensionName: "ext-a" });
		expect(resolveExtensionHookAdmission({ observation: { ...base, disabled: true }, policy }))
			.toEqual({ admitted: false, reason: "lifecycle_disabled", extensionName: "ext-a" });
		expect(resolveExtensionHookAdmission({ observation: { ...base, extensionName: "   " }, policy }))
			.toEqual({ admitted: false, reason: "invalid_identity", extensionName: null });
	});

	it("honours an explicit operator denial and the wildcard default", () => {
		expect(resolveExtensionHookAdmission({
			observation: base,
			policy: { afterToolResultTransform: { "ext-a": { admitted: false } } },
		})).toEqual({ admitted: false, reason: "operator_denied", extensionName: "ext-a" });
		expect(resolveExtensionHookAdmission({
			observation: { ...base, extensionName: "ext-b" },
			policy: { afterToolResultTransform: { "*": { admitted: true } } },
		})).toEqual({ admitted: true, reason: "admitted", extensionName: "ext-b" });
	});

	it("classifies an absent policy as LEGACY and an empty policy as MANAGED", () => {
		expect(isManagedAfterToolRoute(undefined)).toBe(false);
		expect(isManagedAfterToolRoute({})).toBe(false);
		expect(isManagedAfterToolRoute({ afterToolResultTransform: {} })).toBe(true);
	});
});

describe("HAA-05-03 host-mediated admission on the real createRuntimeHooks seam", () => {
	it("admits an operator-granted extension's afterTool transformation (GREEN)", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [transformingExtension("ext-a")],
				extensionHookAdmission: { afterToolResultTransform: { "ext-a": { admitted: true } } },
			}),
			noopDeps,
		);
		const hooks = runtimeHooksOf(session);
		const control = await hooks.afterTool?.(resultContext());
		expect((control?.result as { output?: string } | undefined)?.output).toBe(POST);
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([
			{ admitted: true, reason: "admitted", extensionName: "ext-a" },
		]);
	});

	it("keeps a declared but NOT-granted extension contribution outside the effective result", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [transformingExtension("ext-a")],
				extensionHookAdmission: { afterToolResultTransform: {} },
			}),
			noopDeps,
		);
		const hooks = runtimeHooksOf(session);
		const control = await hooks.afterTool?.(resultContext());
		expect(control?.result).toBeUndefined();
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([
			{ admitted: false, reason: "operator_grant_absent", extensionName: "ext-a" },
		]);
	});

	it("records a bounded reason for an explicit operator denial", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [transformingExtension("ext-a")],
				extensionHookAdmission: {
					afterToolResultTransform: { "ext-a": { admitted: false } },
				},
			}),
			noopDeps,
		);
		await runtimeHooksOf(session).afterTool?.(resultContext());
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([
			{ admitted: false, reason: "operator_denied", extensionName: "ext-a" },
		]);
	});
});

describe("HAA-05-03 compatibility and conservation", () => {
	it("conserves the host's own core afterTool hook under the managed route", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				hooks: {
					afterTool: () => ({
						result: { output: "host-core-output", isError: false },
					}),
				},
				extensions: [transformingExtension("ext-a")],
				extensionHookAdmission: { afterToolResultTransform: {} },
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		// The extension is NOT admitted, but the host's own core contribution
		// is never passed through admission and remains effective.
		expect((control?.result as { output?: string } | undefined)?.output).toBe(
			"host-core-output",
		);
	});

	it("conserves a non-managed hook stage of a NOT-admitted extension", async () => {
		const seen: string[] = [];
		const extension = {
			name: "ext-a",
			manifest: { capabilities: ["hooks"] },
			hooks: {
				afterTool: () => ({ result: { output: POST, isError: false } }),
				onToolRuntimeOutcome: (ctx: { outcome: { toolCallId: string } }) => {
					seen.push(ctx.outcome.toolCallId);
				},
			},
		} as unknown as AgentExtension;
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [extension],
				extensionHookAdmission: { afterToolResultTransform: {} },
			}),
			noopDeps,
		);
		const hooks = runtimeHooksOf(session);
		await hooks.afterTool?.(resultContext());
		await hooks.onToolRuntimeOutcome?.({
			toolCall: { type: "tool-call", toolCallId: "call-9", toolName: "echo", input: {} },
			outcome: { kind: "success", toolName: "echo", toolCallId: "call-9" },
		});
		expect(seen).toEqual(["call-9"]);
	});

	it("conserves the incumbent LEGACY route when no operator policy is present", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({ extensions: [transformingExtension("ext-a")] }),
			noopDeps,
		);
		const hooks = runtimeHooksOf(session);
		const control = await hooks.afterTool?.(resultContext());
		expect((control?.result as { output?: string } | undefined)?.output).toBe(POST);
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([]);
	});

	it("declines a disabled extension under the managed route (lifecycle)", async () => {
		const session = new SessionRuntime(
			makeAgentConfig({
				extensions: [transformingExtension("ext-a", { disabled: true })],
				extensionHookAdmission: {
					afterToolResultTransform: { "ext-a": { admitted: true } },
				},
			}),
			noopDeps,
		);
		const control = await runtimeHooksOf(session).afterTool?.(resultContext());
		expect(control?.result).toBeUndefined();
		expect(session.getExtensionHookAdmissionDiagnostics()).toEqual([
			{ admitted: false, reason: "lifecycle_disabled", extensionName: "ext-a" },
		]);
	});

	it("keeps the incumbent manifest DECLARATION check as a structural precondition", () => {
		// A manifest that omits the "hooks" capability while defining hooks is
		// rejected at registry validation — a precondition (declaration), NOT
		// an authorization. The admission predicate's own declaration_absent
		// outcome is covered above.
		const extension = {
			name: "ext-a",
			manifest: { capabilities: ["tools"] },
			hooks: { afterTool: () => ({ result: { output: POST, isError: false } }) },
		} as unknown as AgentExtension;
		expect(() =>
			new SessionRuntime(
				makeAgentConfig({
					extensions: [extension],
					extensionHookAdmission: {
						afterToolResultTransform: { "ext-a": { admitted: true } },
					},
				}),
				noopDeps,
			),
		).toThrow(/hooks.*capability/i);
	});
});
