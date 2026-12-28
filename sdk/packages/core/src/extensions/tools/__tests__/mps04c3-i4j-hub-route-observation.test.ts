// ACT-CLINEMM-MPS-04-C3 (I4j) — the HUB route observation witness.
//
// Drives the REAL hub receiving composition (createHubClientContributionRuntime
// -> the hub user-instruction proxy -> the hub skills executor), which is a
// SEPARATE skills route from the direct executor. It proves:
//
//   - one observed ADMISSION (typed attempt + load) when an observer is attached;
//   - the delivered material is BYTE-IDENTICAL with the observer absent or
//     THROWING (observation can never change the tool outcome);
//   - a typed refusal is recorded as its OWN outcome, never as a load.

import { describe, expect, it } from "vitest";

import {
	createHubClientContributionRuntime,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "../../../hub/server/hub-client-contributions";
import { sha256HexUtf8 } from "../../config/skill-exposure-telemetry";
import type { SkillInvocationObserver } from "../../config/user-instruction-plugin";
import type { UserInstructionConfigService } from "../../config/user-instruction-service";

const TOOL_CONTEXT = {
	agentId: "mps04c3-i4j",
	conversationId: "mps04c3-i4j-conv",
	iteration: 1,
} as never;

const BODY_ORDINARY = "MPS04C3_I4J_HUB_BODY_ORDINARY";
const BODY_USER_ONLY = "MPS04C3_I4J_HUB_BODY_USER_ONLY";

interface SnapshotSkill {
	id: string;
	name: string;
	invocationMode?: string;
	body: string;
}

function snapshotRecord(entry: SnapshotSkill) {
	return {
		type: "skill",
		id: entry.id,
		filePath: `/client/.claude/skills/${entry.id}/SKILL.md`,
		item: {
			name: entry.name,
			instructions: entry.body,
			frontmatter: {
				"disable-model-invocation": entry.invocationMode === "user-only" ? true : false,
			},
			...(entry.invocationMode ? { invocationMode: entry.invocationMode } : {}),
		},
	};
}

async function buildHubService(records: SnapshotSkill[]): Promise<UserInstructionConfigService> {
	const runtime = createHubClientContributionRuntime({
		sessionId: "mps04c3-i4j-session",
		targetClientId: "mps04c3-i4j-client",
		contributions: [
			{
				kind: "userInstructionService",
				capabilityName: HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
			},
		],
		requestCapability: async () => ({
			snapshot: {
				records: {
					rule: [],
					workflow: [],
					skill: records.map((entry) => snapshotRecord(entry)),
				},
				runtimeCommands: [],
			},
		}),
	});
	const service = runtime.localRuntime.userInstructionService;
	if (!service) throw new Error("hub runtime did not create a user-instruction proxy");
	await service.start();
	return service;
}

function recordingObserver(): {
	observer: SkillInvocationObserver;
	attempts: Record<string, any>[];
	loads: Record<string, any>[];
} {
	const attempts: Record<string, any>[] = [];
	const loads: Record<string, any>[] = [];
	return {
		attempts,
		loads,
		observer: {
			observedAttempt: (input) => attempts.push(input as Record<string, any>),
			observedLoad: (input) => loads.push(input as Record<string, any>),
		},
	};
}

describe("MPS-04-C3 I4j — hub route observation", () => {
	it("records ONE admission and ONE delivered load with full attributable digest", async () => {
		const service = await buildHubService([
			{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY },
		]);
		const { observer, attempts, loads } = recordingObserver();

		const executor = service.createSkillsExecutor?.(undefined, observer);
		if (!executor) throw new Error("hub skills executor missing");
		const material = await executor("hub-ordinary", "ARG_I4J", TOOL_CONTEXT);

		// The delivered material is the incumbent material, byte for byte.
		expect(material).toContain(BODY_ORDINARY);
		expect(material).toContain("ARG_I4J");

		// Exactly one typed attempt, of the hub route, admitted.
		expect(attempts).toHaveLength(1);
		expect(attempts[0]!.origin).toBe("model");
		expect(attempts[0]!.route).toBe("hub");
		expect(attempts[0]!.outcome).toBe("selected");

		// The admitted VERSION identity carries the canonical id, source and a
		// FULL digest of the source instructions.
		const version = attempts[0]!.version;
		expect(version.id).toBe("hub-ordinary");
		expect(typeof version.source).toBe("string");
		expect(version.digest).toBe(sha256HexUtf8(BODY_ORDINARY));

		// Exactly one load, digesting the EXACT delivered material bytes.
		expect(loads).toHaveLength(1);
		expect(loads[0]!.materialDigest).toBe(sha256HexUtf8(String(material)));
		expect(loads[0]!.version.id).toBe("hub-ordinary");
	});

	it("returns BYTE-IDENTICAL material with the observer absent", async () => {
		const service = await buildHubService([
			{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY },
		]);
		const executorAbsent = service.createSkillsExecutor?.();
		if (!executorAbsent) throw new Error("hub skills executor missing");
		const withoutObserver = await executorAbsent("hub-ordinary", "ARG_I4J", TOOL_CONTEXT);

		const { observer } = recordingObserver();
		const executorObserved = service.createSkillsExecutor?.(undefined, observer);
		if (!executorObserved) throw new Error("hub skills executor missing");
		const withObserver = await executorObserved("hub-ordinary", "ARG_I4J", TOOL_CONTEXT);

		expect(withoutObserver).toBe(withObserver);
	});

	it("returns BYTE-IDENTICAL material and does not throw when the observer throws", async () => {
		const service = await buildHubService([
			{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY },
		]);
		const executorAbsent = service.createSkillsExecutor?.();
		if (!executorAbsent) throw new Error("hub skills executor missing");
		const withoutObserver = await executorAbsent("hub-ordinary", "ARG_I4J", TOOL_CONTEXT);

		const throwing: SkillInvocationObserver = {
			observedAttempt: () => {
				throw new Error("observer attempt exploded");
			},
			observedLoad: () => {
				throw new Error("observer load exploded");
			},
		};
		const executorObserved = service.createSkillsExecutor?.(undefined, throwing);
		if (!executorObserved) throw new Error("hub skills executor missing");
		const withThrowing = await executorObserved("hub-ordinary", "ARG_I4J", TOOL_CONTEXT);

		expect(withThrowing).toBe(withoutObserver);
	});

	it("records a TYPED user-only refusal and NEVER a load", async () => {
		const service = await buildHubService([
			{
				id: "hub-user-only",
				name: "hub-user-only",
				invocationMode: "user-only",
				body: BODY_USER_ONLY,
			},
		]);
		const { observer, attempts, loads } = recordingObserver();

		const executor = service.createSkillsExecutor?.(undefined, observer);
		if (!executor) throw new Error("hub skills executor missing");
		const refused = await executor("hub-user-only", "ARG_I4J", TOOL_CONTEXT);

		// The incumbent refusal string is preserved verbatim.
		expect(refused).toBe(
			'Skill "hub-user-only" is available only through an explicit user invocation.',
		);
		// The denial is typed as its own outcome — never an admitted load.
		expect(attempts).toHaveLength(1);
		expect(attempts[0]!.outcome).toBe("denied-user-only");
		expect(loads).toHaveLength(0);
		// The refused body never reached the caller.
		expect(refused).not.toContain(BODY_USER_ONLY);
	});
});

