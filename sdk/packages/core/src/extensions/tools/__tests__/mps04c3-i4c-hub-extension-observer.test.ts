// ACT-CLINEMM-MPS-04-C3 (I4C) — the HUB EXTENSION-REGISTRATION route witness.
//
// I4j already drove the hub `createSkillsExecutor` path with an observer. The
// MODEL-FACING hub route is different: the agent runtime reaches skills through
// the extension the hub contributes, whose `setup` registers the `skills` tool
// via `createSkillsTool(...)`. Before this change that registration dropped the
// observer entirely, so a real hub session could never observe a skills call
// (the terminal cut could therefore never see the hub route as covered).
//
// This witness drives the REAL extension registration (`service.createExtension`
// → `setup(api)` → the registered `skills` tool → `execute`), and proves:
//
//   - with `skillInvocationObserver` on the extension options, ONE admission
//     (typed attempt, route "hub") and ONE load with the FULL digest appear;
//   - with the option ABSENT the delivered material is BYTE-IDENTICAL and the
//     registered tool still operates exactly as the incumbent;
//   - a THROWING observer neither throws nor changes the material.

import { describe, expect, it } from "vitest";

import {
	createHubClientContributionRuntime,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "../../../hub/server/hub-client-contributions";
import { sha256HexUtf8 } from "../../config/skill-exposure-telemetry";
import type { SkillInvocationObserver } from "../../config/user-instruction-plugin";
import type { UserInstructionConfigService } from "../../config/user-instruction-service";

const TOOL_CONTEXT = {
	agentId: "mps04c3-i4c-ext",
	conversationId: "mps04c3-i4c-ext-conv",
	iteration: 1,
} as never;

const BODY_ORDINARY = "MPS04C3_I4C_HUB_EXT_BODY_ORDINARY";

function snapshotRecord(entry: { id: string; name: string; body: string }) {
	return {
		type: "skill",
		id: entry.id,
		filePath: `/client/.claude/skills/${entry.id}/SKILL.md`,
		item: {
			name: entry.name,
			instructions: entry.body,
			frontmatter: { "disable-model-invocation": false },
		},
	};
}

async function buildHubService(
	records: Array<{ id: string; name: string; body: string }>,
	sessionObserver?: SkillInvocationObserver,
): Promise<UserInstructionConfigService> {
	const runtime = createHubClientContributionRuntime({
		sessionId: "mps04c3-i4c-ext-session",
		targetClientId: "mps04c3-i4c-ext-client",
		contributions: [
			{
				kind: "userInstructionService",
				capabilityName: HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
			},
		],
		...(sessionObserver ? { skillInvocationObserver: sessionObserver } : {}),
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

/** Register the hub extension and capture the `skills` tool it installs. */
function registeredSkillsTool(
	service: UserInstructionConfigService,
	observer?: SkillInvocationObserver,
): { name: string; execute: (input: unknown, context: unknown) => Promise<string> } {
	const extension = service.createExtension({
		registerSkillsTool: true,
		...(observer ? { skillInvocationObserver: observer } : {}),
	} as never);
	if (!extension.setup) throw new Error("hub extension has no setup");
	const tools: Array<{ name: string; execute: (input: unknown, context: unknown) => Promise<string> }> =
		[];
	const api = {
		registerRule: () => {},
		registerCommand: () => {},
		registerTool: (tool: unknown) => {
			tools.push(tool as never);
		},
	} as never;
	extension.setup(api);
	const skills = tools.find((tool) => tool.name === "skills");
	if (!skills) throw new Error("hub extension did not register the skills tool");
	return skills;
}


describe("MPS-04-C3 I4C — hub EXTENSION-REGISTRATION route observation", () => {
	it("observes ONE hub admission and ONE delivered load through the registered skills tool", async () => {
		const service = await buildHubService([
			{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY },
		]);
		const attempts: Record<string, unknown>[] = [];
		const loads: Record<string, unknown>[] = [];
		const observer: SkillInvocationObserver = {
			observedAttempt: (input) => attempts.push(input as Record<string, unknown>),
			observedLoad: (input) => loads.push(input as Record<string, unknown>),
		};

		const tool = registeredSkillsTool(service, observer);
		const material = await tool.execute({ skill: "hub-ordinary", args: "ARG_I4C" }, TOOL_CONTEXT);

		// Incumbent material, byte for byte.
		expect(material).toContain(BODY_ORDINARY);
		expect(material).toContain("ARG_I4C");

		// Exactly ONE typed admission on the HUB route.
		expect(attempts).toHaveLength(1);
		expect(attempts[0]!.route).toBe("hub");
		expect(attempts[0]!.outcome).toBe("selected");
		const version = attempts[0]!.version as { id: string; digest: string };
		expect(version.id).toBe("hub-ordinary");
		expect(version.digest).toBe(sha256HexUtf8(BODY_ORDINARY));

		// Exactly ONE load, digesting the EXACT delivered bytes.
		expect(loads).toHaveLength(1);
		expect(loads[0]!.materialDigest).toBe(sha256HexUtf8(String(material)));
	});

	it("delivers BYTE-IDENTICAL material when the observer option is ABSENT", async () => {
		const service = await buildHubService([
			{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY },
		]);
		const plain = await registeredSkillsTool(service).execute(
			{ skill: "hub-ordinary", args: "ARG_I4C" },
			TOOL_CONTEXT,
		);

		const observed: Record<string, unknown>[] = [];
		const withObserver = await registeredSkillsTool(service, {
			observedAttempt: (input) => observed.push(input as Record<string, unknown>),
		}).execute({ skill: "hub-ordinary", args: "ARG_I4C" }, TOOL_CONTEXT);

		expect(withObserver).toBe(plain);
		expect(observed).toHaveLength(1);
	});

	it("does not throw and keeps the material when the observer THROWS", async () => {
		const service = await buildHubService([
			{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY },
		]);
		const plain = await registeredSkillsTool(service).execute(
			{ skill: "hub-ordinary", args: "ARG_I4C" },
			TOOL_CONTEXT,
		);

		const throwing: SkillInvocationObserver = {
			observedAttempt: () => {
				throw new Error("hub extension observer attempt exploded");
			},
			observedLoad: () => {
				throw new Error("hub extension observer load exploded");
			},
		};
		const withThrowing = await registeredSkillsTool(service, throwing).execute(
			{ skill: "hub-ordinary", args: "ARG_I4C" },
			TOOL_CONTEXT,
		);

		expect(withThrowing).toBe(plain);
	});

	it("observes through the PER-SESSION observer supplied by the hub runtime composition", async () => {
		const attempts: Record<string, unknown>[] = [];
		const loads: Record<string, unknown>[] = [];
		// The observer arrives on the RUNTIME INPUT (the per-session
		// composition), NOT on the extension options.
		const sessionObserver: SkillInvocationObserver = {
			observedAttempt: (input) => attempts.push(input as Record<string, unknown>),
			observedLoad: (input) => loads.push(input as Record<string, unknown>),
		};
		const service = await buildHubService(
			[{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY }],
			sessionObserver,
		);

		// The extension is built with NO observer of its own.
		const material = await registeredSkillsTool(service).execute(
			{ skill: "hub-ordinary", args: "ARG_I4C" },
			TOOL_CONTEXT,
		);

		expect(material).toContain(BODY_ORDINARY);
		expect(attempts).toHaveLength(1);
		expect(attempts[0]!.route).toBe("hub");
		expect(attempts[0]!.outcome).toBe("selected");
		expect(loads).toHaveLength(1);
		expect(loads[0]!.materialDigest).toBe(sha256HexUtf8(String(material)));
	});

	it("prefers the EXTENSION observer over the session observer, and the session one sees nothing", async () => {
		const sessionAttempts: Record<string, unknown>[] = [];
		const extensionAttempts: Record<string, unknown>[] = [];
		const service = await buildHubService(
			[{ id: "hub-ordinary", name: "hub-ordinary", body: BODY_ORDINARY }],
			{ observedAttempt: (input) => sessionAttempts.push(input as Record<string, unknown>) },
		);

		await registeredSkillsTool(service, {
			observedAttempt: (input) => extensionAttempts.push(input as Record<string, unknown>),
		}).execute({ skill: "hub-ordinary", args: "ARG_I4C" }, TOOL_CONTEXT);

		// ONE observer records the admission — the extension-scoped one.
		expect(extensionAttempts).toHaveLength(1);
		expect(sessionAttempts).toHaveLength(0);
	});
});
