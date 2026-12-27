// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// Target-contract witness for the three hub snapshot receiving defects observed
// at the C1 delivery subject:
//
//   H1 — a DISABLED exact identity must refuse terminally; the union match must
//        never redirect the request onto a same-named enabled suffix record;
//   H2 — an ENABLED ORDINARY exact identity must be invoked once even when a
//        user-only suffix with the same bare name is present (it neither vetoes
//        nor substitutes);
//   H3 — an original ambiguity stays ambiguous and offers ONLY the
//        model-admissible choices (never a restricted identity/description).
//
// EVERY assertion drives the REAL hub receiving composition
// (`createHubClientContributionRuntime` → snapshot proxy →
// `service.createSkillsExecutor()` → `createSkillsTool` / direct executor).
//
// SYNTHETIC_REAL: only the upstream `requestCapability` snapshot response is
// fabricated (inert marker fixtures). The resolver, the snapshot proxy, the
// receiving executor and the model-facing tool are REAL production code.
// Nothing third-party is executed and no instruction text is followed.

import { describe, expect, it } from "vitest";

import {
	createHubClientContributionRuntime,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "../../../hub/server/hub-client-contributions";
import type { UserInstructionConfigService } from "../../config/user-instruction-service";
import { createSkillsTool } from "../definitions";

const TOOL_CONTEXT = {
	agentId: "mps02c2-qualification",
	conversationId: "mps02c2-conv",
	iteration: 1,
} as never;

// Distinct inert body markers: each fixture record owns exactly one.
const MARK_DISABLED_EXACT = "MPS02C2_BODY_DISABLED_EXACT";
const MARK_ORDINARY_EXACT = "MPS02C2_BODY_ORDINARY_EXACT";
const MARK_PUBLIC_SUFFIX = "MPS02C2_BODY_PUBLIC_SUFFIX";
const MARK_PRIVATE_USER_ONLY = "MPS02C2_BODY_PRIVATE_USER_ONLY";
const MARK_HIDDEN_USER_ONLY = "MPS02C2_BODY_HIDDEN_USER_ONLY";
const TRIGGER_PUBLIC = "MPS02C2_TRIGGER_PUBLIC";
const TRIGGER_RESTRICTED = "MPS02C2_TRIGGER_RESTRICTED";

interface SnapshotSkill {
	id: string;
	name: string;
	description?: string;
	invocationMode?: string;
	disabled?: boolean;
	/** Inert marker body this fixture record would deliver. */
	marker: () => string;
}

function snapshotRecord(entry: SnapshotSkill) {
	return {
		type: "skill",
		id: entry.id,
		filePath: `/client/.claude/skills/${entry.id}/SKILL.md`,
		item: {
			name: entry.name,
			...(entry.description ? { description: entry.description } : {}),
			instructions: entry.marker(),
			frontmatter: {
				"disable-model-invocation":
					entry.invocationMode === "user-only" ? true : false,
			},
			...(entry.invocationMode ? { invocationMode: entry.invocationMode } : {}),
			...(entry.disabled ? { disabled: true } : {}),
		},
	};
}

/**
 * Drive the REAL hub receiving composition. `requestCapability` stands for the
 * upstream snapshot wire data (SYNTHETIC_REAL).
 */
async function buildHubService(
	records: SnapshotSkill[],
): Promise<UserInstructionConfigService> {
	const runtime = createHubClientContributionRuntime({
		sessionId: "mps02c2-session",
		targetClientId: "mps02c2-client",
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
	if (!service) {
		throw new Error("hub runtime did not create a user-instruction proxy");
	}
	await service.start();
	return service;
}

/** Run the ACTUAL skills tool (the model-facing receiving route). */
async function invokeThroughTool(
	service: UserInstructionConfigService,
	skill: string,
	args?: string,
): Promise<string> {
	const executor = service.createSkillsExecutor?.();
	if (!executor) throw new Error("hub skills executor missing");
	const tool = createSkillsTool(executor);
	return tool.execute({ skill, ...(args ? { args } : {}) }, TOOL_CONTEXT);
}

/** Run the ACTUAL executor directly (the other receiving route). */
async function invokeDirectly(
	service: UserInstructionConfigService,
	skill: string,
	args?: string,
): Promise<string> {
	const executor = service.createSkillsExecutor?.();
	if (!executor) throw new Error("hub skills executor missing");
	return executor(skill, args, TOOL_CONTEXT);
}

function markerCount(text: string, marker: string): number {
	return text.split(marker).length - 1;
}

// H1 — exact disabled identity terminal
const H1_DISABLED_EXACT: SnapshotSkill = {
	id: "shared",
	name: "shared",
	invocationMode: "ordinary",
	disabled: true,
	marker: () => MARK_DISABLED_EXACT,
};
const H1_PUBLIC_SUFFIX: SnapshotSkill = {
	id: "review.public:shared",
	name: "shared",
	description: TRIGGER_PUBLIC,
	invocationMode: "ordinary",
	marker: () => MARK_PUBLIC_SUFFIX,
};

// H2 — exact ordinary identity wins over a user-only suffix
const H2_ORDINARY_EXACT: SnapshotSkill = {
	id: "shared",
	name: "shared",
	invocationMode: "ordinary",
	marker: () => MARK_ORDINARY_EXACT,
};
const H2_PRIVATE_USER_ONLY: SnapshotSkill = {
	id: "review.private:shared",
	name: "shared",
	description: TRIGGER_RESTRICTED,
	invocationMode: "user-only",
	marker: () => MARK_PRIVATE_USER_ONLY,
};

// H3 — mixed ambiguity: restricted + public with the same bare name
const H3_PRIVATE_USER_ONLY: SnapshotSkill = H2_PRIVATE_USER_ONLY;
const H3_PUBLIC: SnapshotSkill = {
	id: "review.public:shared",
	name: "shared",
	description: TRIGGER_PUBLIC,
	invocationMode: "ordinary",
	marker: () => MARK_PUBLIC_SUFFIX,
};
const H3_HIDDEN_USER_ONLY: SnapshotSkill = {
	id: "review.hidden:shared",
	name: "shared",
	description: TRIGGER_RESTRICTED,
	invocationMode: "user-only",
	marker: () => MARK_HIDDEN_USER_ONLY,
};

describe("H1 — a disabled exact identity refuses terminally", () => {
	it("never delivers the enabled same-named suffix body, and the explicit public address still works", async () => {
		for (const order of [
			[H1_DISABLED_EXACT, H1_PUBLIC_SUFFIX],
			[H1_PUBLIC_SUFFIX, H1_DISABLED_EXACT],
		] as SnapshotSkill[][]) {
			const service = await buildHubService(order);
			try {
				const throughTool = await invokeThroughTool(service, "shared", "ARG");
				expect(throughTool).not.toContain(MARK_PUBLIC_SUFFIX);
				expect(throughTool).not.toContain(MARK_DISABLED_EXACT);
				expect(markerCount(throughTool, MARK_PUBLIC_SUFFIX)).toBe(0);
				expect(throughTool).toContain("disabled");

				const direct = await invokeDirectly(service, "shared", "ARG");
				expect(direct).not.toContain(MARK_PUBLIC_SUFFIX);
				expect(direct).not.toContain(MARK_DISABLED_EXACT);

				// CONTROL: the explicit addressable public identity works.
				const explicit = await invokeThroughTool(
					service,
					"review.public:shared",
					"--flag value",
				);
				expect(explicit).toContain(MARK_PUBLIC_SUFFIX);
				expect(markerCount(explicit, MARK_PUBLIC_SUFFIX)).toBe(1);
				expect(explicit).toContain("--flag value");
			} finally {
				service.stop();
			}
		}
	});

	it("a disabled exact native record still refuses when it is the only candidate", async () => {
		const service = await buildHubService([H1_DISABLED_EXACT]);
		try {
			const out = await invokeThroughTool(service, "shared");
			expect(out).not.toContain(MARK_DISABLED_EXACT);
			expect(out).toContain("disabled");
		} finally {
			service.stop();
		}
	});
});

describe("H2 — an enabled ordinary exact identity is invoked once", () => {
	it("a same-named user-only suffix neither vetoes nor substitutes, and the exact private address refuses", async () => {
		for (const order of [
			[H2_ORDINARY_EXACT, H2_PRIVATE_USER_ONLY],
			[H2_PRIVATE_USER_ONLY, H2_ORDINARY_EXACT],
		] as SnapshotSkill[][]) {
			const service = await buildHubService(order);
			try {
				const out = await invokeThroughTool(service, "shared", "ARG_MARKER");
				expect(out).toContain(MARK_ORDINARY_EXACT);
				expect(markerCount(out, MARK_ORDINARY_EXACT)).toBe(1);
				expect(out).toContain("ARG_MARKER");
				expect(out).not.toContain(MARK_PRIVATE_USER_ONLY);
				expect(out).not.toContain("explicit user invocation");

				const direct = await invokeDirectly(service, "shared", "ARG_MARKER");
				expect(direct).toContain(MARK_ORDINARY_EXACT);
				expect(direct).not.toContain(MARK_PRIVATE_USER_ONLY);

				// CONTROL: the exact private address refuses without a body.
				const privateOut = await invokeThroughTool(
					service,
					"review.private:shared",
				);
				expect(privateOut).not.toContain(MARK_PRIVATE_USER_ONLY);
				expect(privateOut).not.toContain(TRIGGER_RESTRICTED);
			} finally {
				service.stop();
			}
		}
	});

	describe("H3 — an original ambiguity stays ambiguous and offers only admissible choices", () => {
		it("mixed ambiguity offers the public option only, with no restricted identity, description or body", async () => {
			const service = await buildHubService([H3_PRIVATE_USER_ONLY, H3_PUBLIC]);
			try {
				const out = await invokeThroughTool(service, "shared");
				expect(out).toContain("ambiguous");
				expect(out).toContain("review.public:shared");
				expect(out).not.toContain("review.private:shared");
				expect(out).not.toContain(TRIGGER_RESTRICTED);
				expect(out).not.toContain(MARK_PRIVATE_USER_ONLY);
				expect(out).not.toContain(MARK_PUBLIC_SUFFIX);

				// CONTROL: the explicit public address works with its args once.
				const explicit = await invokeThroughTool(
					service,
					"review.public:shared",
					"A1",
				);
				expect(explicit).toContain(MARK_PUBLIC_SUFFIX);
				expect(markerCount(explicit, MARK_PUBLIC_SUFFIX)).toBe(1);
				expect(explicit).toContain("A1");

				// CONTROL: the explicit restricted address refuses without a body.
				const restricted = await invokeThroughTool(
					service,
					"review.private:shared",
				);
				expect(restricted).not.toContain(MARK_PRIVATE_USER_ONLY);
				expect(restricted).not.toContain(TRIGGER_RESTRICTED);

				// The model-facing catalogue withholds the restricted identity.
				const executor = service.createSkillsExecutor?.();
				if (!executor) throw new Error("executor missing");
				const description = createSkillsTool(executor).description ?? "";
				expect(description).toContain("review.public:shared");
				expect(description).not.toContain("review.private:shared");
				expect(description).not.toContain(TRIGGER_RESTRICTED);
			} finally {
				service.stop();
			}
		});

		it("all-restricted ambiguity offers nothing and discloses no identity", async () => {
			const service = await buildHubService([
				H3_PRIVATE_USER_ONLY,
				H3_HIDDEN_USER_ONLY,
			]);
			try {
				const out = await invokeThroughTool(service, "shared");
				expect(out).not.toContain(MARK_PRIVATE_USER_ONLY);
				expect(out).not.toContain(MARK_HIDDEN_USER_ONLY);
				expect(out).not.toContain("review.private");
				expect(out).not.toContain("review.hidden");
				expect(out).not.toContain(TRIGGER_RESTRICTED);
			} finally {
				service.stop();
			}
		});
	});

	describe("C2 controls — unchanged incumbent hub behaviour", () => {
		it("unknown name is truthful and offers no restricted identity", async () => {
			const service = await buildHubService([H3_PRIVATE_USER_ONLY, H3_PUBLIC]);
			try {
				const missing = await invokeThroughTool(service, "not-there");
				expect(missing).not.toContain("review.private");
				expect(missing).not.toContain(TRIGGER_RESTRICTED);
				expect(missing).toContain("not-there");
			} finally {
				service.stop();
			}
		});

		it("the allowlist is conserved in-scope and out-of-scope", async () => {
			const service = await buildHubService([H3_PRIVATE_USER_ONLY, H3_PUBLIC]);
			try {
				const inScope = service.createSkillsExecutor?.([
					"review.public:shared",
				]);
				if (!inScope) throw new Error("executor missing");
				const inOut = await inScope("review.public:shared", "A1", TOOL_CONTEXT);
				expect(inOut).toContain(MARK_PUBLIC_SUFFIX);

				const outScope = service.createSkillsExecutor?.(["some.other:skill"]);
				if (!outScope) throw new Error("executor missing");
				const outOut = await outScope(
					"review.public:shared",
					undefined,
					TOOL_CONTEXT,
				);
				expect(outOut).not.toContain(MARK_PUBLIC_SUFFIX);
			} finally {
				service.stop();
			}
		});
	});
});
