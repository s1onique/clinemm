/**
 * ACT-CLINEMM-INFERENCE-ADMISSION-COVERAGE-01 (IAC-01) — W3.
 *
 * CHILD ENTITLEMENT CONSERVATION AT THE REAL PROPAGATION SEAM.
 *
 * WHY THIS SEAM
 * -------------
 * A delegated agent (`spawn_agent` sub-agent, team teammate) is built from
 * `buildDelegatedAgentConfig`. That configuration is what a child
 * `AgentRuntime` is constructed from, and `AgentRuntime` prefers a supplied
 * envelope over minting one:
 *
 *     config.resourceBudget ?? new ResourceAdmissionEnvelope(config.resourceLimits)
 *
 * So the ONLY question W3 has to answer is whether the child configuration
 * CARRIES the parent task's envelope. Before this ACT it did not: the child
 * found no envelope and silently initialized a FRESH, unbounded entitlement
 * of its own, escaping the task-global ceiling.
 *
 * This witness asserts IDENTITY — the child receives the SAME envelope
 * OBJECT as the parent, not a copy and not a fresh one — which is what makes
 * child inference consume the task-global entitlement.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (the real config builder and the real
 * envelope class; only the model transport is absent, and it is never
 * reached by a configuration-building seam).
 */

import { ResourceAdmissionEnvelope } from "@cline/agents";
import { describe, expect, it } from "vitest";
import {
	buildDelegatedAgentConfig,
	createDelegatedAgentConfigProvider,
} from "./delegated-agent";

describe("IAC-01 W3 — delegated child shares the parent task entitlement", () => {
	it("carries the parent's ONE envelope into the child configuration", () => {
		const envelope = new ResourceAdmissionEnvelope({
			maxLogicalRequests: 3,
		});
		const configProvider = createDelegatedAgentConfigProvider({
			providerId: "anthropic",
			modelId: "claude-sonnet-4-5",
			sessionId: "sess-parent",
			resourceBudget: envelope,
		});

		const childConfig = buildDelegatedAgentConfig({
			kind: "subagent",
			prompt: "implement the bounded objective",
			tools: [],
			configProvider,
			parentAgentId: "agent-lead",
		});

		// IDENTITY, not equality: the child consumes the task-global
		// accounting instead of initializing a fresh entitlement.
		expect(childConfig.resourceBudget).toBe(envelope);

		// A child inference charges the PARENT's counters, and the bound is
		// therefore the task's bound.
		childConfig.resourceBudget?.admitLogicalRequest();
		expect(envelope.snapshot().logicalRequests).toBe(1);
	});

	it("leaves the child unbudgeted when the parent has no task envelope (DEFAULT OFF preserved)", () => {
		const configProvider = createDelegatedAgentConfigProvider({
			providerId: "anthropic",
			modelId: "claude-sonnet-4-5",
		});

		const childConfig = buildDelegatedAgentConfig({
			kind: "teammate",
			prompt: "review the diff",
			tools: [],
			configProvider,
		});

		// No fabricated authority: an unbudgeted parent yields an unbudgeted
		// child, exactly as before this ACT.
		expect(childConfig.resourceBudget).toBeUndefined();
	});
});
