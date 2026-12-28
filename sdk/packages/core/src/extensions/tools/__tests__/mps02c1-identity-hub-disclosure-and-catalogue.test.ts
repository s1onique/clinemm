// ACT-CLINEMM-MPS-02-C1-IDENTITY-AND-HUB-INVOCATION-REPAIR-AND-EXACT-QUALIFICATION-CLOSURE-01
//
// Target-contract witness for the four C1 defects observed at the MPS-02
// predecessor subject (`0ef43ea05`):
//
//   R1 — a denied exact identity must survive aggregation into the combined
//        service (no redirection to a differently-namespaced ordinary record);
//   R2 — the hub snapshot receiving route must expand a user-only explicit
//        user command when `expandSkillCommands` is false;
//   R3 — model-facing ambiguity/suggestion responses must not disclose a
//        restricted identity, while preserving the ambiguity/refusal;
//   R4 — the model-facing catalogue must reserve the addressable names first
//        and then spend only the remaining budget on descriptions.
//
// EVERY assertion runs through incumbent production functions on INERT marker
// fixtures. Temporary directories are created and removed here; the user's real
// skill configuration is never read or written. Nothing third-party is executed
// and no instruction text is followed.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
	AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
	loadAgentPluginPackages,
} from "../../agent-plugin/loader";
import {
	combineUserInstructionConfigServices,
	createUserInstructionConfigService,
	type UserInstructionConfigService,
} from "../../config/user-instruction-service";
import {
	createHubClientContributionRuntime,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "../../../hub/server/hub-client-contributions";
import { createSkillsTool, formatSkillsCatalogue } from "../definitions";

const ROOTS: string[] = [];

function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps02c1-${label}-`));
	ROOTS.push(dir);
	return dir;
}

afterEach(() => {
	for (const dir of ROOTS.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

const TOOL_CONTEXT = {
	agentId: "mps02c1-qualification",
	conversationId: "mps02c1-conv",
	iteration: 1,
};

const MARK_USER_ONLY = "MPS02C1_BODY_USER_ONLY_EXPLICIT";
const MARK_ORDINARY_PLUGIN = "MPS02C1_BODY_ORDINARY_PLUGIN";
const MARK_PUBLIC = "MPS02C1_BODY_PUBLIC_ORDINARY";
const TRIGGER_USER_ONLY = "MPS02C1_TRIGGER_RESTRICTED";
const TRIGGER_PUBLIC = "MPS02C1_TRIGGER_PUBLIC";

interface Letter {
	name: string;
	description: string;
	invocationLine?: string;
	disabled?: boolean;
	marker: string;
}

function render(letter: Letter): string {
	return [
		"---",
		`name: ${letter.name}`,
		`description: "${letter.description}"`,
		...(letter.invocationLine ? [letter.invocationLine] : []),
		...(letter.disabled ? ["disabled: true"] : []),
		"---",
		"",
		letter.marker,
		"",
	].join("\n");
}

function writeSkill(skillsDir: string, dir: string, letter: Letter): void {
	const skillDir = join(skillsDir, dir);
	mkdirSync(skillDir, { recursive: true });
	writeFileSync(join(skillDir, "SKILL.md"), render(letter), "utf8");
}

async function writePlugin(
	searchRoot: string,
	pluginName: string,
	fixtures: ReadonlyArray<{ dir: string; letter: Letter }>,
): Promise<void> {
	const pluginRoot = join(searchRoot, pluginName);
	mkdirSync(pluginRoot, { recursive: true });
	writeFileSync(
		join(pluginRoot, "plugin.json"),
		JSON.stringify({
			$schema: AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
			name: pluginName,
			version: "0.0.1",
			description: "MPS-02-C1 inert fixture plugin",
		}),
		"utf8",
	);
	for (const { dir, letter } of fixtures) {
		const skillRoot = join(pluginRoot, "skills", dir);
		mkdirSync(skillRoot, { recursive: true });
		writeFileSync(join(skillRoot, "SKILL.md"), render(letter), "utf8");
	}
}

async function buildNativeService(
	root: string,
	label: string,
	fixtures: ReadonlyArray<{ dir: string; letter: Letter }>,
): Promise<UserInstructionConfigService> {
	const skillsDir = join(root, `native-${label}`);
	mkdirSync(skillsDir, { recursive: true });
	for (const { dir, letter } of fixtures) {
		writeSkill(skillsDir, dir, letter);
	}
	const service = createUserInstructionConfigService({
		skills: { directories: [skillsDir], workspacePath: root },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 25,
	});
	await service.start();
	return service;
}

async function buildPluginService(
	root: string,
	searchRoot: string,
	plugins: ReadonlyArray<{
		name: string;
		fixtures: ReadonlyArray<{ dir: string; letter: Letter }>;
	}>,
): Promise<UserInstructionConfigService> {
	for (const plugin of plugins) {
		await writePlugin(searchRoot, plugin.name, plugin.fixtures);
	}
	const report = await loadAgentPluginPackages({ searchPaths: [searchRoot] });
	const service = createUserInstructionConfigService({
		skills: { directories: [], agentPluginSkills: report.skills },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 25,
	});
	await service.start();
	return service;
}

/** Run the ACTUAL skills tool for one request. */
async function invokeThroughTool(
	tool: ReturnType<typeof createSkillsTool>,
	skill: string,
	args?: string,
): Promise<string> {
	return tool.execute(
		{ skill, ...(args ? { args } : {}) },
		TOOL_CONTEXT as never,
	);
}

const SHARED_USER_ONLY: Letter = {
	name: "shared",
	description: TRIGGER_USER_ONLY,
	invocationLine: "disable-model-invocation: true",
	marker: MARK_USER_ONLY,
};

const SHARED_ORDINARY: Letter = {
	name: "shared",
	description: TRIGGER_PUBLIC,
	marker: MARK_ORDINARY_PLUGIN,
};

// =====================================================================
// R1 — exact denial survives aggregation
// =====================================================================

describe("R1 — a denied exact identity survives aggregation", () => {
	it("bare `shared` refuses through the combined service and never returns the ordinary plugin body", async () => {
		const root = makeRoot("r1-combined");
		const pluginSearch = join(root, "plugins");
		mkdirSync(pluginSearch, { recursive: true });

		const native = await buildNativeService(root, "r1", [
			{ dir: "shared", letter: SHARED_USER_ONLY },
		]);
		const plugin = await buildPluginService(root, pluginSearch, [
			{ name: "review.plugin", fixtures: [{ dir: "shared", letter: SHARED_ORDINARY }] },
		]);

		try {
			const nativeExecutor = native.createSkillsExecutor?.();
			expect(nativeExecutor).toBeDefined();
			if (!nativeExecutor) throw new Error("native executor missing");
			const nativeTool = createSkillsTool(nativeExecutor);

			// CONTROL: the direct native tool refuses the exact user-only identity.
			const direct = await invokeThroughTool(nativeTool, "shared");
			expect(direct).not.toContain(MARK_USER_ONLY);
			expect(direct).toContain("available only through an explicit user invocation");

			// TARGET (RED at 0ef43ea05): the combined service must keep the
			// refused EXACT identity terminal — no redirection to the
			// differently-namespaced ordinary plugin record.
			const combined = combineUserInstructionConfigServices([native, plugin]);
			const combinedExecutor = combined.createSkillsExecutor?.();
			expect(combinedExecutor).toBeDefined();
			if (!combinedExecutor) throw new Error("combined executor missing");
			const combinedTool = createSkillsTool(combinedExecutor);

			const refused = await invokeThroughTool(combinedTool, "shared");
			expect(refused).not.toContain(MARK_ORDINARY_PLUGIN);
			expect(refused).not.toContain(MARK_USER_ONLY);
			expect(refused).toContain("available only through an explicit user invocation");

			// CONTROL: the explicit addressable ordinary plugin identity works.
			const explicit = await invokeThroughTool(
				combinedTool,
				"review.plugin:shared",
				"--flag value",
			);
			expect(explicit).toContain(MARK_ORDINARY_PLUGIN);
			expect(explicit).toContain("--flag value");

			// The model-facing catalogue never offers the restricted identity.
			const description = combinedTool.description ?? "";
			expect(description).toContain("review.plugin:shared");
			expect(description).not.toContain(TRIGGER_USER_ONLY);
			expect(description).not.toContain(MARK_USER_ONLY);
			expect((combinedExecutor.configuredSkills ?? []).map((e) => e.id)).toEqual([
				"review.plugin:shared",
			]);
		} finally {
			native.stop();
			plugin.stop();
		}
	});

	it("service order is irrelevant: the reversed composition refuses the same bare name", async () => {
		const root = makeRoot("r1-reversed");
		const pluginSearch = join(root, "plugins");
		mkdirSync(pluginSearch, { recursive: true });

		const native = await buildNativeService(root, "r1r", [
			{ dir: "shared", letter: SHARED_USER_ONLY },
		]);
		const plugin = await buildPluginService(root, pluginSearch, [
			{ name: "review.plugin", fixtures: [{ dir: "shared", letter: SHARED_ORDINARY }] },
		]);

		try {
			const combined = combineUserInstructionConfigServices([plugin, native]);
			const executor = combined.createSkillsExecutor?.();
			if (!executor) throw new Error("combined executor missing");
			const tool = createSkillsTool(executor);

			const refused = await invokeThroughTool(tool, "shared");
			expect(refused).not.toContain(MARK_ORDINARY_PLUGIN);
			expect(refused).not.toContain(MARK_USER_ONLY);

			const explicit = await invokeThroughTool(tool, "review.plugin:shared");
			expect(explicit).toContain(MARK_ORDINARY_PLUGIN);
		} finally {
			native.stop();
			plugin.stop();
		}
	});
});

// =====================================================================
// R2 — hub snapshot receiving route: explicit user expansion
// =====================================================================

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

function snapshotCommand(entry: SnapshotSkill, marker: string) {
	return {
		id: entry.id,
		name: entry.name,
		instructions: marker,
		description: entry.description,
		kind: "skill" as const,
		...(entry.invocationMode ? { invocationMode: entry.invocationMode } : {}),
	};
}

const USER_ONLY_HUB_SKILL: SnapshotSkill = {
	id: "review-user-only",
	name: "review-user-only",
	description: TRIGGER_USER_ONLY,
	invocationMode: "user-only",
	marker: () => MARK_USER_ONLY,
};

const ORDINARY_HUB_SKILL: SnapshotSkill = {
	id: "review-ordinary",
	name: "review-ordinary",
	description: TRIGGER_PUBLIC,
	invocationMode: "ordinary",
	marker: () => MARK_PUBLIC,
};

/**
 * Drive the REAL hub receiving composition: `createHubClientContributionRuntime`
 * with the incumbent `userInstructionService` contribution kind, a snapshot
 * response carrying the normalized records and runtime commands, and the real
 * `localRuntime.userInstructionService` proxy the host consumes.
 *
 * SYNTHETIC_REAL: the `requestCapability` callback represents upstream wire
 * data; the resolver, the receiving proxy and the model executor are REAL.
 */
async function buildHubService(
	records: SnapshotSkill[],
	commands: ReadonlyArray<{ entry: SnapshotSkill; instructions: string }>,
): Promise<UserInstructionConfigService> {
	const runtime = createHubClientContributionRuntime({
		sessionId: "mps02c1-session",
		targetClientId: "mps02c1-client",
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
				runtimeCommands: commands.map(({ entry, instructions }) =>
					snapshotCommand(entry, instructions),
				),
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

describe("R2 — hub snapshot receiving route expands an explicit user-only command", () => {
	it("expandSkillCommands:false expands the user-only command, passes the ordinary one through, and the model tool refuses", async () => {
		const service = await buildHubService(
			[USER_ONLY_HUB_SKILL, ORDINARY_HUB_SKILL],
			[
				{ entry: USER_ONLY_HUB_SKILL, instructions: MARK_USER_ONLY },
				{ entry: ORDINARY_HUB_SKILL, instructions: MARK_PUBLIC },
			],
		);

		// TARGET (RED at 0ef43ea05): the trusted user command entry must expand
		// a user-only skill even when ordinary skills pass through.
		const userOnlyFalse = service.resolveRuntimeSlashCommand(
			"/review-user-only ARG_MARKER",
			{ expandSkillCommands: false },
		);
		expect(userOnlyFalse).toContain(MARK_USER_ONLY);
		expect(userOnlyFalse).toContain("ARG_MARKER");
		expect(userOnlyFalse.split(MARK_USER_ONLY).length - 1).toBe(1);

		// Expansion mode true preserves the incumbent expansion semantics.
		const userOnlyTrue = service.resolveRuntimeSlashCommand(
			"/review-user-only ARG_MARKER",
			{ expandSkillCommands: true },
		);
		expect(userOnlyTrue).toContain(MARK_USER_ONLY);
		expect(userOnlyTrue).toContain("ARG_MARKER");
		expect(userOnlyTrue.split(MARK_USER_ONLY).length - 1).toBe(1);

		// CONTROL: an ordinary skill keeps the incumbent pass-through/expand
		// behaviour on both modes.
		const ordinaryFalse = service.resolveRuntimeSlashCommand(
			"/review-ordinary ARG_MARKER",
			{ expandSkillCommands: false },
		);
		expect(ordinaryFalse).toBe("/review-ordinary ARG_MARKER");

		const ordinaryTrue = service.resolveRuntimeSlashCommand(
			"/review-ordinary ARG_MARKER",
			{ expandSkillCommands: true },
		);
		expect(ordinaryTrue).toContain(MARK_PUBLIC);

		// CONTROL: an unknown command is unchanged.
		expect(
			service.resolveRuntimeSlashCommand("/review-unknown", {
				expandSkillCommands: false,
			}),
		).toBe("/review-unknown");

		// The MODEL channel still refuses the same user-only identity.
		const executor = service.createSkillsExecutor?.();
		expect(executor).toBeDefined();
		if (!executor) throw new Error("hub skills executor missing");
		const modelOut = await executor(
			"review-user-only",
			"ARG_MARKER",
			TOOL_CONTEXT as never,
		);
		expect(modelOut).not.toContain(MARK_USER_ONLY);

		// The model-facing catalogue withholds the restricted identity.
		expect((executor.configuredSkills ?? []).map((entry) => entry.id)).toEqual([
			"review-ordinary",
		]);
	});

	it("a disabled user-only command stays unavailable on the user route", async () => {
		const disabled: SnapshotSkill = {
			...USER_ONLY_HUB_SKILL,
			id: "review-disabled",
			name: "review-disabled",
			disabled: true,
		};
		const service = await buildHubService([disabled], []);

		expect(
			service.resolveRuntimeSlashCommand("/review-disabled", {
				expandSkillCommands: false,
			}),
		).toBe("/review-disabled");
	});
});

// =====================================================================
// R3 — model-facing ambiguity must not disclose a restricted candidate
// =====================================================================

async function buildTwoPluginService(root: string): Promise<UserInstructionConfigService> {
	const pluginSearch = join(root, "plugins");
	mkdirSync(pluginSearch, { recursive: true });
	return buildPluginService(root, pluginSearch, [
		{
			name: "review.private",
			fixtures: [{ dir: "shared", letter: SHARED_USER_ONLY }],
		},
		{
			name: "review.public",
			fixtures: [
				{
					dir: "shared",
					letter: {
						name: "shared",
						description: TRIGGER_PUBLIC,
						marker: MARK_PUBLIC,
					},
				},
			],
		},
	]);
}

describe("R3 — model-facing ambiguity never discloses a restricted candidate", () => {
	it("bare `shared` stays ambiguous, hides the restricted id, and the explicit public address works", async () => {
		const root = makeRoot("r3-plugins");
		const service = await buildTwoPluginService(root);
		try {
			const executor = service.createSkillsExecutor?.();
			expect(executor).toBeDefined();
			if (!executor) throw new Error("executor missing");
			const tool = createSkillsTool(executor);

			// TARGET (RED at 0ef43ea05): the ambiguity response must not list the
			// restricted identity.
			const ambiguous = await invokeThroughTool(tool, "shared");
			expect(ambiguous).toContain("ambiguous");
			expect(ambiguous).toContain("review.public:shared");
			expect(ambiguous).not.toContain("review.private:shared");
			expect(ambiguous).not.toContain(TRIGGER_USER_ONLY);
			expect(ambiguous).not.toContain(MARK_USER_ONLY);

			// CONTROL: the explicit ordinary address is still usable and returns
			// its own body.
			const explicit = await invokeThroughTool(tool, "review.public:shared", "A1");
			expect(explicit).toContain(MARK_PUBLIC);
			expect(explicit).toContain("A1");

			// CONTROL: the explicit restricted address is refused without a body.
			const restricted = await invokeThroughTool(
				tool,
				"review.private:shared",
			);
			expect(restricted).not.toContain(MARK_USER_ONLY);
			expect(restricted).not.toContain(TRIGGER_USER_ONLY);

			// The model catalogue offers only the ordinary identity.
			const description = tool.description ?? "";
			expect(description).toContain("review.public:shared");
			expect(description).not.toContain("review.private:shared");
			expect(description).not.toContain(TRIGGER_USER_ONLY);

			// A not-found suggestion list never offers the restricted identity.
			const missing = await invokeThroughTool(tool, "shared-not-there");
			expect(missing).not.toContain("review.private");
			expect(missing).not.toContain(TRIGGER_USER_ONLY);
		} finally {
			service.stop();
		}
	});

	it("an all-user-only collision stays refused and discloses no restricted identity", async () => {
		const root = makeRoot("r3-all-restricted");
		const pluginSearch = join(root, "plugins");
		mkdirSync(pluginSearch, { recursive: true });
		const service = await buildPluginService(root, pluginSearch, [
			{
				name: "review.private",
				fixtures: [{ dir: "shared", letter: SHARED_USER_ONLY }],
			},
			{
				name: "review.hidden",
				fixtures: [{ dir: "shared", letter: SHARED_USER_ONLY }],
			},
		]);
		try {
			const executor = service.createSkillsExecutor?.();
			if (!executor) throw new Error("executor missing");
			const tool = createSkillsTool(executor);

			const out = await invokeThroughTool(tool, "shared");
			expect(out).not.toContain(MARK_USER_ONLY);
			expect(out).not.toContain("review.private");
			expect(out).not.toContain("review.hidden");
			expect(out).not.toContain(TRIGGER_USER_ONLY);
		} finally {
			service.stop();
		}
	});
});

// =====================================================================
// R4 — catalogue budget must reserve the addressable names first
// =====================================================================

interface CatalogueEntry {
	id: string;
	name: string;
	description?: string;
	disabled: boolean;
}

const R4_NAMES = Array.from(
	{ length: 20 },
	(_, index) => `name-${String(index).padStart(2, "0")}-${"x".repeat(30)}`,
);

const R4_DESCRIPTION = `${"a ".repeat(49)}b.`;

function r4Entries(withDescriptions: boolean): CatalogueEntry[] {
	return R4_NAMES.map((name) => ({
		id: name,
		name,
		...(withDescriptions ? { description: R4_DESCRIPTION } : {}),
		disabled: false,
	}));
}

/** Split a rendered catalogue into its addressable segments. */
function catalogueSegments(rendered: string | undefined): string[] {
	return (rendered ?? "").split(", ");
}

function catalogueAddresses(rendered: string | undefined): string[] {
	return catalogueSegments(rendered).map((segment) => segment.split(" — ")[0] ?? "");
}

const EXPECTED_R4_ORDER = [...R4_NAMES].sort((left, right) => left.localeCompare(right));

describe("R4 — catalogue budget reserves the addressable names first", () => {
	it("the name-only floor is 798 and every address appears exactly once", () => {
		const rendered = formatSkillsCatalogue(r4Entries(false));
		expect(rendered).toBeDefined();
		expect((rendered ?? "").length).toBe(798);
		expect(catalogueAddresses(rendered)).toEqual(EXPECTED_R4_ORDER);
		expect(rendered).not.toContain(" — ");
	});

	it("fair allocation at an explicit 1200 budget is names-only when the minimum reserve is infeasible", () => {
		// floor 798; minimum reserve for 20 descriptions = 20*(3+32) = 700, but
		// only 1200 - 798 = 402 remains. Symmetric degradation -> no description
		// is emitted, and NO address is lost (name floor conserved exactly).
		const rendered = formatSkillsCatalogue(r4Entries(true), 1200) ?? "";
		expect(rendered.length).toBe(798);
		expect(rendered).not.toContain(" — ");
		expect(catalogueAddresses(rendered)).toEqual(EXPECTED_R4_ORDER);
	});

	it("fair allocation at the default 4096 budget describes every entry within budget", () => {
		const rendered = formatSkillsCatalogue(r4Entries(true)) ?? "";
		expect(rendered.length).toBeLessThanOrEqual(4096);
		expect(rendered.length).toBeGreaterThanOrEqual(798);
		// Every address is still present, exactly once, in deterministic order.
		expect(catalogueAddresses(rendered)).toEqual(EXPECTED_R4_ORDER);
		// No alphabetical starvation: EVERY entry receives a description.
		expect(catalogueSegments(rendered).every((s) => s.includes(" — "))).toBe(
			true,
		);
		// No body ever leaks and no description exceeds the new per-item cap (240).
		for (const segment of catalogueSegments(rendered)) {
			const [, description] = segment.split(" — ");
			if (description !== undefined) {
				expect(description.length).toBeLessThanOrEqual(240);
			}
		}
	});

	it("a description that exactly fills an explicit budget is admitted", () => {
		const address = "z".repeat(1097);
		const rendered = formatSkillsCatalogue(
			[
				{
					id: address,
					name: address,
					description: "q".repeat(200),
					disabled: false,
				},
			],
			1200,
		);
		expect(rendered).toBeDefined();
		// 1097 (address) + 3 (" — ") + 100 (granted description) == 1200.
		expect((rendered ?? "").length).toBe(1200);
		expect(rendered).toContain(" — ");
	});

	it("a description withheld by an infeasible reserve still keeps the address", () => {
		const address = "z".repeat(1098);
		// floor 1098; reserve 3+32 = 35; budget 1132 leaves only 34 -> infeasible
		// -> names-only, the address is never lost.
		const rendered = formatSkillsCatalogue(
			[
				{
					id: address,
					name: address,
					description: "q".repeat(200),
					disabled: false,
				},
			],
			1132,
		);
		expect(rendered).toBe(address);
	});

	it("when the name floor alone exceeds an explicit budget every name is kept and no description is added", () => {
		const entries: CatalogueEntry[] = Array.from({ length: 40 }, (_, index) => {
			const name = `floor-${String(index).padStart(2, "0")}-${"x".repeat(30)}`;
			return {
				id: name,
				name,
				description: R4_DESCRIPTION,
				disabled: false,
			};
		});
		// floor 1638 > explicit budget 1200 -> names-only, no description.
		const rendered = formatSkillsCatalogue(entries, 1200) ?? "";
		expect(rendered.length).toBeGreaterThan(1200);
		expect(rendered).not.toContain(" — ");
		expect(catalogueAddresses(rendered)).toEqual(
			[...entries]
				.map((entry) => entry.name)
				.sort((left, right) => left.localeCompare(right)),
		);
	});

	it("disabled and description-less entries conserve the incumbent projection", () => {
		const rendered = formatSkillsCatalogue([
			{ id: "alpha", name: "alpha", disabled: false },
			{ id: "beta", name: "beta", description: "   ", disabled: false },
			{ id: "gamma", name: "gamma", description: "visible.", disabled: true },
		]);
		expect(rendered).toBe("alpha, beta");
		expect(formatSkillsCatalogue([])).toBeUndefined();
		expect(formatSkillsCatalogue(undefined)).toBeUndefined();
	});
});
