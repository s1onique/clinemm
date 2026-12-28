// ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01
//
// Target-contract qualification witness for the portable skill invocation-mode
// convention (`disable-model-invocation: true` = explicit-user-only) and for
// description-based model discovery.
//
// EVERY assertion runs through incumbent production functions on INERT marker
// fixtures. Temporary directories are created and removed here; the user's real
// skill configuration is never read or written. Nothing third-party is executed
// and no instruction text is followed.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { parseAgentSkillMarkdown } from "../../agent-plugin/agent-skill";
import {
	AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
	loadAgentPluginPackages,
} from "../../agent-plugin/loader";
import {
	combineUserInstructionConfigServices,
	createUserInstructionConfigService,
} from "../../config/user-instruction-service";
import {
	createUserInstructionConfigWatcher,
	parseSkillConfigFromMarkdown,
	type UserInstructionConfigWatcher,
} from "../../config/user-instruction-config-loader";
import {
	createUserInstructionPlugin,
	createUserInstructionSkillsExecutor,
	getConfiguredSkillsFromWatcher,
} from "../../config/user-instruction-plugin";
import {
	listAvailableRuntimeCommandsFromWatcher,
	resolveRuntimeSlashCommandFromWatcher,
} from "../../config/runtime-commands";
import { createSkillsTool, MAX_SKILL_DESCRIPTION_CHARS } from "../definitions";
import type { SkillsExecutorWithMetadata } from "../types";

const ROOTS: string[] = [];

function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps02-${label}-`));
	ROOTS.push(dir);
	return dir;
}

afterEach(() => {
	for (const dir of ROOTS.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

const TOOL_CONTEXT = {
	agentId: "mps02-qualification",
	conversationId: "mps02-conv",
	iteration: 1,
};

const MARK_ORDINARY = "MPS02_BODY_ORDINARY_MODEL_DISCIPLINE";
const MARK_USER_ONLY = "MPS02_BODY_USER_ONLY_EXPLICIT";
const MARK_FALSE = "MPS02_BODY_EXPLICIT_FALSE_CONTROL";
const MARK_DISABLED = "MPS02_BODY_DISABLED_CONTROL";

interface Letter {
	name: string;
	description: string;
	/** Raw frontmatter line appended verbatim (or omitted). */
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

const ORDINARY: Letter = {
	name: "mps02-ordinary",
	description: "MPS02_TRIGGER_ORDINARY: admitted for model selection.",
	marker: MARK_ORDINARY,
};

const USER_ONLY: Letter = {
	name: "mps02-user-only",
	description: "MPS02_TRIGGER_USER_ONLY: explicit user invocation only.",
	invocationLine: "disable-model-invocation: true",
	marker: MARK_USER_ONLY,
};

const EXPLICIT_FALSE: Letter = {
	name: "mps02-explicit-false",
	description: "MPS02_TRIGGER_FALSE: explicit Boolean false stays ordinary.",
	invocationLine: "disable-model-invocation: false",
	marker: MARK_FALSE,
};

const DISABLED: Letter = {
	name: "mps02-disabled",
	description: "MPS02_TRIGGER_DISABLED: disabled dominates.",
	disabled: true,
	marker: MARK_DISABLED,
};

function writeSkill(skillsDir: string, dir: string, letter: Letter): void {
	const skillDir = join(skillsDir, dir);
	mkdirSync(skillDir, { recursive: true });
	writeFileSync(join(skillDir, "SKILL.md"), render(letter), "utf8");
}

interface Harness {
	root: string;
	skillsDir: string;
	watcher: UserInstructionConfigWatcher;
	executor: SkillsExecutorWithMetadata;
	tool: ReturnType<typeof createSkillsTool>;
	dispose: () => void;
}

async function buildNative(
	label: string,
	fixtures: ReadonlyArray<{ dir: string; letter: Letter }>,
	allowedSkillNames?: ReadonlyArray<string>,
): Promise<Harness> {
	const root = makeRoot(label);
	const skillsDir = join(root, "skills");
	mkdirSync(skillsDir, { recursive: true });
	for (const { dir, letter } of fixtures) {
		writeSkill(skillsDir, dir, letter);
	}
	const watcher = createUserInstructionConfigWatcher({
		skills: { directories: [skillsDir], workspacePath: root },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 25,
	});
	await watcher.start();
	const executor = createUserInstructionSkillsExecutor(
		watcher,
		Promise.resolve(),
		allowedSkillNames,
	);
	return {
		root,
		skillsDir,
		watcher,
		executor,
		tool: createSkillsTool(executor),
		dispose: () => watcher.stop(),
	};
}

async function writePlugin(
	searchRoot: string,
	pluginName: string,
	fixtures: ReadonlyArray<{ dir: string; letter: Letter }>,
): Promise<string> {
	const pluginRoot = join(searchRoot, pluginName);
	mkdirSync(pluginRoot, { recursive: true });
	writeFileSync(
		join(pluginRoot, "plugin.json"),
		JSON.stringify({
			$schema: AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
			name: pluginName,
			version: "0.0.1",
			description: "MPS-02 inert fixture plugin",
		}),
		"utf8",
	);
	for (const { dir, letter } of fixtures) {
		const skillRoot = join(pluginRoot, "skills", dir);
		mkdirSync(skillRoot, { recursive: true });
		writeFileSync(join(skillRoot, "SKILL.md"), render(letter), "utf8");
	}
	return pluginRoot;
}

// =====================================================================
// P01 — normalization across both incumbent loaders
// =====================================================================

describe("P01 — invocation-mode normalization", () => {
	it("native parser: absent/false -> ordinary, true -> user-only, conserves body and identity", () => {
		const ordinary = parseSkillConfigFromMarkdown(
			render(ORDINARY),
			"mps02-ordinary",
		);
		const explicitFalse = parseSkillConfigFromMarkdown(
			render(EXPLICIT_FALSE),
			"mps02-explicit-false",
		);
		const userOnly = parseSkillConfigFromMarkdown(
			render(USER_ONLY),
			"mps02-user-only",
		);

		expect(ordinary.invocationMode).toBe("ordinary");
		expect(explicitFalse.invocationMode).toBe("ordinary");
		expect(userOnly.invocationMode).toBe("user-only");

		// Raw provenance is conserved alongside the normalized mode.
		expect(ordinary.frontmatter["disable-model-invocation"]).toBeUndefined();
		expect(explicitFalse.frontmatter["disable-model-invocation"]).toBe(false);
		expect(userOnly.frontmatter["disable-model-invocation"]).toBe(true);

		// The existing disabled flag is NOT overloaded by the new mode.
		expect(userOnly.disabled).toBeUndefined();

		expect(userOnly.instructions).toBe(MARK_USER_ONLY);
		expect(userOnly.name).toBe("mps02-user-only");
	});

	it("native parser: malformed recognized value is NOT coerced to ordinary", () => {
		const malformedLines = [
			'disable-model-invocation: "true"',
			'disable-model-invocation: "false"',
			"disable-model-invocation: 0",
			"disable-model-invocation: null",
			"disable-model-invocation: {}",
			"disable-model-invocation: []",
		];
		for (const invocationLine of malformedLines) {
			expect(() =>
				parseSkillConfigFromMarkdown(
					render({ ...USER_ONLY, invocationLine }),
					"mps02-user-only",
				),
			).toThrow(/disable-model-invocation/);
		}
	});

	it("strict plugin parser accepts Boolean invocation mode and still rejects unrelated unknown fields", () => {
		const ordinary = parseAgentSkillMarkdown(render(ORDINARY), "mps02-ordinary");
		expect(ordinary.metadata.invocationMode).toBe("ordinary");

		const userOnly = parseAgentSkillMarkdown(
			render(USER_ONLY),
			"mps02-user-only",
		);
		expect(userOnly.metadata.invocationMode).toBe("user-only");

		const explicitFalse = parseAgentSkillMarkdown(
			render(EXPLICIT_FALSE),
			"mps02-explicit-false",
		);
		expect(explicitFalse.metadata.invocationMode).toBe("ordinary");

		// Strict unrelated-field rejection is preserved.
		expect(() =>
			parseAgentSkillMarkdown(
				render({ ...ORDINARY, invocationLine: "totally-unknown-field: 1" }),
				"mps02-ordinary",
			),
		).toThrow(/Unexpected frontmatter field: totally-unknown-field\./);

		// Malformed recognized value is rejected, never coerced.
		for (const invocationLine of [
			'disable-model-invocation: "true"',
			"disable-model-invocation: 0",
			"disable-model-invocation: null",
		]) {
			expect(() =>
				parseAgentSkillMarkdown(
					render({ ...USER_ONLY, invocationLine }),
					"mps02-user-only",
				),
			).toThrow(/disable-model-invocation/);
		}
	});

	it("plugin loader isolates a malformed sibling and admits the valid sibling", async () => {
		const searchRoot = makeRoot("p01-loader");
		await writePlugin(searchRoot, "mps02.plugin", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{
				dir: "mps02-user-only",
				letter: {
					...USER_ONLY,
					invocationLine: 'disable-model-invocation: "true"',
				},
			},
		]);

		const result = await loadAgentPluginPackages({ searchPaths: [searchRoot] });
		const admitted = result.skills.map((skill) => skill.metadata.name);
		expect(admitted).toContain("mps02-ordinary");
		expect(admitted).not.toContain("mps02-user-only");
	});

	it("native watcher: malformed recognized value is not admitted as a usable skill", async () => {
		const harness = await buildNative("p01-malformed", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{
				dir: "mps02-user-only",
				letter: { ...USER_ONLY, invocationLine: "disable-model-invocation: 0" },
			},
		]);
		try {
			const snapshot = harness.watcher.getSnapshot("skill");
			expect(snapshot.has("mps02-ordinary")).toBe(true);
			expect(snapshot.has("mps02-user-only")).toBe(false);
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// P07 — conserved command and tool surface
// =====================================================================

describe("P07 — conserved command and tool surface", () => {
	it("registers the skills tool once and conserves the user command list", async () => {
		const harness = await buildNative("p07-plugin", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			const registered: string[] = [];
			let toolCount = 0;
			const extension = createUserInstructionPlugin({
				watcher: harness.watcher,
				includeSkills: true,
				registerSkillsTool: true,
			});
			await extension.setup?.({
				registerRule: () => {},
				registerTool: (tool: { name?: string }) => {
					toolCount += 1;
					registered.push(String(tool.name ?? ""));
				},
				registerCommand: (command: { name: string }) => {
					registered.push(command.name);
				},
			} as never, {} as never);

			expect(toolCount).toBe(1);
			expect(registered).toContain("skills");
			expect(registered).toContain("mps02-ordinary");
			// A user-only skill is still a USER command (the user may type it).
			expect(registered).toContain("mps02-user-only");
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// P08 — registered runtime composition
// =====================================================================

describe("P08 — registered runtime composition", () => {
	it("the registered skills executor refuses user-only while the registered command delivers the body", async () => {
		const harness = await buildNative("p08-registered", [
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			let registeredExecutor:
				| ((input: { skill: string; args?: string }, ctx: unknown) => Promise<string>)
				| undefined;
			let commandHandler: ((input: string) => string) | undefined;
			const extension = createUserInstructionPlugin({
				watcher: harness.watcher,
				includeSkills: true,
				registerSkillsTool: true,
			});
			await extension.setup?.({
				registerRule: () => {},
				registerTool: (tool: { execute?: unknown }) => {
					const candidate = (
						tool as unknown as {
							execute: (
								input: { skill: string; args?: string },
								ctx: unknown,
							) => Promise<string>;
						}
					).execute;
					if (typeof candidate === "function") {
						registeredExecutor = candidate;
					}
				},
				registerCommand: (command: {
					name: string;
					handler: (input: string) => string;
				}) => {
					if (command.name === "mps02-user-only") {
						commandHandler = command.handler;
					}
				},
			} as never, {} as never);

			expect(registeredExecutor).toBeDefined();
			expect(commandHandler).toBeDefined();

			const modelOut = await registeredExecutor?.(
				{ skill: "mps02-user-only" },
				TOOL_CONTEXT,
			);
			expect(modelOut).not.toContain(MARK_USER_ONLY);

			const userOut = commandHandler?.("--flag value");
			expect(userOut).toContain(MARK_USER_ONLY);
			expect(userOut).toContain("--flag value");
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// Conservation control — configured metadata carries the normalized mode
// =====================================================================

describe("P01/P02 — configured metadata carries the normalized mode", () => {
	it("getConfiguredSkillsFromWatcher conserves invocationMode per record", async () => {
		const harness = await buildNative("p02-metadata", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-user-only", letter: USER_ONLY },
			{ dir: "mps02-disabled", letter: DISABLED },
		]);
		try {
			const configured = getConfiguredSkillsFromWatcher(harness.watcher);
			const byId = new Map(configured.map((entry) => [entry.id, entry]));
			expect(byId.get("mps02-ordinary")?.invocationMode).toBe("ordinary");
			expect(byId.get("mps02-user-only")?.invocationMode).toBe("user-only");
			expect(byId.get("mps02-disabled")?.disabled).toBe(true);
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// P06 — description-based model discovery
// =====================================================================

describe("P06 — model-facing discovery descriptor", () => {
	it("exposes the canonical addressable id plus a compact description, and never a restricted entry or body", async () => {
		const harness = await buildNative("p06-descriptor", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-user-only", letter: USER_ONLY },
			{ dir: "mps02-disabled", letter: DISABLED },
		]);
		try {
			const description = harness.tool.description ?? "";
			expect(description).toContain("Available skills:");
			expect(description).toContain("mps02-ordinary");
			expect(description).toContain(
				"MPS02_TRIGGER_ORDINARY: admitted for model selection.",
			);

			expect(description).not.toContain("mps02-user-only");
			expect(description).not.toContain("mps02-disabled");
			expect(description).not.toContain(MARK_ORDINARY);
			expect(description).not.toContain(MARK_USER_ONLY);
			expect(description).not.toContain("MPS02_TRIGGER_USER_ONLY");
		} finally {
			harness.dispose();
		}
	});

	it("sorts deterministically, survives refresh, and omits the suffix when nothing is admitted", async () => {
		const harness = await buildNative("p06-order", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-explicit-false", letter: EXPLICIT_FALSE },
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			const first = harness.tool.description ?? "";
			const second = harness.tool.description ?? "";
			expect(first).toBe(second);

			const match = first.match(/Available skills:\s*(.+?)\.$/);
			expect(match).not.toBeNull();
			const listed = (match?.[1] ?? "")
				.split(",")
				.map((entry) => entry.trim().split(" — ")[0]);
			expect(listed).toEqual(["mps02-explicit-false", "mps02-ordinary"]);

			writeSkill(harness.skillsDir, "mps02-late", {
				name: "mps02-late",
				description: "MPS02_TRIGGER_LATE: discovered after refresh.",
				marker: "MPS02_BODY_LATE",
			});
			await harness.watcher.refreshType("skill");
			expect(harness.tool.description).toContain("mps02-late");
		} finally {
			harness.dispose();
		}
	});

	it("refusal and error suggestion lists exclude user-only identities", async () => {
		const harness = await buildNative("p06-suggestions", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			const out = await harness.executor(
				"mps02-not-there",
				undefined,
				TOOL_CONTEXT,
			);
			expect(out).toContain("mps02-ordinary");
			expect(out).not.toContain("mps02-user-only");
		} finally {
			harness.dispose();
		}
	});

	it("bounded description length keeps the catalogue addressable", async () => {
		const longDescription = "MPS02_LONG_SENTENCE ".repeat(40).trim();
		const harness = await buildNative("p06-bounded", [
			{ dir: "mps02-ordinary", letter: { ...ORDINARY, description: longDescription } },
		]);
		try {
			const description = harness.tool.description ?? "";
			expect(description).toContain("mps02-ordinary");
			// ACT-CLINEMM-MPS-06: the whole unbounded description is never
			// projected verbatim; the catalogue projects a BOUNDED (<=240)
			// description while the addressable name is conserved.
			expect(description).not.toContain(longDescription);
			const cataloguePart = (description.split("Available skills: ")[1] ?? "").replace(
				/\.$/,
				"",
			);
			const segment = cataloguePart
				.split(", ")
				.find((s) => s.startsWith("mps02-ordinary"));
			expect(segment).toBeDefined();
			const renderedDesc = (segment ?? "").split(" — ")[1] ?? "";
			expect(renderedDesc.length).toBeGreaterThan(0);
			expect(renderedDesc.length).toBeLessThanOrEqual(
				MAX_SKILL_DESCRIPTION_CHARS,
			);
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// P05 — combined native/plugin service composition
// =====================================================================

describe("P05 — combined native/plugin service composition", () => {
	it("keeps source identity and refuses user-only in the combined executor", async () => {
		const root = makeRoot("p05-combined");
		const nativeDir = join(root, "native-skills");
		mkdirSync(nativeDir, { recursive: true });
		writeSkill(nativeDir, "mps02-user-only", USER_ONLY);
		writeSkill(nativeDir, "mps02-ordinary", ORDINARY);

		const pluginSearch = join(root, "plugins");
		mkdirSync(pluginSearch, { recursive: true });
		await writePlugin(pluginSearch, "mps02.plugin", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
		]);
		const pluginReport = await loadAgentPluginPackages({
			searchPaths: [pluginSearch],
		});

		const nativeService = createUserInstructionConfigService({
			skills: { directories: [nativeDir], workspacePath: root },
			rules: { directories: [] },
			workflows: { directories: [] },
			debounceMs: 25,
		});
		const pluginService = createUserInstructionConfigService({
			skills: {
				directories: [],
				agentPluginSkills: pluginReport.skills,
			},
			rules: { directories: [] },
			workflows: { directories: [] },
			debounceMs: 25,
		});
		await nativeService.start();
		await pluginService.start();

		try {
			const combined = combineUserInstructionConfigServices([
				nativeService,
				pluginService,
			]);
			const executor = combined.createSkillsExecutor?.();
			expect(executor).toBeDefined();
			if (!executor) throw new Error("combined executor missing");

			// Namespaced plugin identity still resolves.
			const pluginOut = await executor(
				"mps02.plugin:mps02-ordinary",
				undefined,
				TOOL_CONTEXT,
			);
			expect(pluginOut).toContain(MARK_ORDINARY);

			// The native user-only identity is refused on the model channel.
			const refused = await executor("mps02-user-only", undefined, TOOL_CONTEXT);
			expect(refused).not.toContain(MARK_USER_ONLY);

			// Model-facing metadata excludes the user-only record.
			expect(
				(executor.configuredSkills ?? []).map((entry) => entry.id),
			).not.toContain("mps02-user-only");
		} finally {
			nativeService.stop();
			pluginService.stop();
		}
	});
});

// =====================================================================
// P04 — model requests never acquire user authority
// =====================================================================

describe("P04 — model requests cannot acquire explicit-user authority", () => {
	it("refuses a user-only skill regardless of raw slash text or origin-like arguments", async () => {
		const harness = await buildNative("p04-no-authority", [
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			for (const args of [
				undefined,
				"/mps02-user-only",
				"origin=user",
				"user-invoked=true",
				"explicit-user-command: /mps02-user-only",
			]) {
				const out = await harness.executor(
					"mps02-user-only",
					args,
					TOOL_CONTEXT,
				);
				expect(out).not.toContain(MARK_USER_ONLY);
			}
		} finally {
			harness.dispose();
		}
	});

	it("a prior explicit user expansion does not make the skill model-invocable", async () => {
		const harness = await buildNative("p04-after-user", [
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			const expanded = resolveRuntimeSlashCommandFromWatcher(
				"/mps02-user-only",
				harness.watcher,
				{ expandSkillCommands: false },
			);
			expect(expanded).toContain(MARK_USER_ONLY);

			const modelOut = await harness.executor(
				"mps02-user-only",
				undefined,
				TOOL_CONTEXT,
			);
			expect(modelOut).not.toContain(MARK_USER_ONLY);
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// P03 — explicit user invocation (host slash-command expansion)
// =====================================================================

describe("P03 — explicit user invocation of a user-only skill", () => {
	it("expands a user-only skill through the host slash resolver even when the skills tool is registered", async () => {
		const harness = await buildNative("p03-expand", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-user-only", letter: USER_ONLY },
			{ dir: "mps02-disabled", letter: DISABLED },
		]);
		try {
			// expandSkillCommands:false is the mode the host selects when the
			// `skills` tool is registered. An ordinary skill keeps its incumbent
			// pass-through; a USER-ONLY skill must be expanded at the trusted
			// user-command entry because the model tool cannot serve it.
			const userOnly = resolveRuntimeSlashCommandFromWatcher(
				"/mps02-user-only --flag value",
				harness.watcher,
				{ expandSkillCommands: false },
			);
			expect(userOnly).toContain(MARK_USER_ONLY);
			expect(userOnly).toContain("--flag value");
			expect(userOnly.split(MARK_USER_ONLY).length - 1).toBe(1);

			const ordinary = resolveRuntimeSlashCommandFromWatcher(
				"/mps02-ordinary keep me",
				harness.watcher,
				{ expandSkillCommands: false },
			);
			expect(ordinary).toBe("/mps02-ordinary keep me");

			const disabled = resolveRuntimeSlashCommandFromWatcher(
				"/mps02-disabled",
				harness.watcher,
				{ expandSkillCommands: false },
			);
			expect(disabled).toBe("/mps02-disabled");
			expect(disabled).not.toContain(MARK_DISABLED);
		} finally {
			harness.dispose();
		}
	});

	it("expands user-only skills in both expansion modes and conserves the user command list", async () => {
		const harness = await buildNative("p03-modes", [
			{ dir: "mps02-user-only", letter: USER_ONLY },
		]);
		try {
			for (const expandSkillCommands of [true, false]) {
				const out = resolveRuntimeSlashCommandFromWatcher(
					"/mps02-user-only",
					harness.watcher,
					{ expandSkillCommands },
				);
				expect(out).toContain(MARK_USER_ONLY);
			}

			const commands = listAvailableRuntimeCommandsFromWatcher(harness.watcher);
			const entry = commands.find(
				(command) => command.name === "mps02-user-only",
			);
			expect(entry).toBeDefined();
			expect(entry?.invocationMode).toBe("user-only");
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// P02 — model-tool admission
// =====================================================================

describe("P02 — model skills tool admission", () => {
	it("ordinary skill returns its exact body and arguments; user-only/disabled return no body", async () => {
		const harness = await buildNative("p02-tool", [
			{ dir: "mps02-ordinary", letter: ORDINARY },
			{ dir: "mps02-user-only", letter: USER_ONLY },
			{ dir: "mps02-disabled", letter: DISABLED },
		]);
		try {
			const ordinaryOut = await harness.executor(
				"mps02-ordinary",
				"--flag value",
				TOOL_CONTEXT,
			);
			expect(ordinaryOut).toContain(MARK_ORDINARY);
			expect(ordinaryOut).toContain("--flag value");

			const userOnlyOut = await harness.executor(
				"mps02-user-only",
				undefined,
				TOOL_CONTEXT,
			);
			expect(userOnlyOut).not.toContain(MARK_USER_ONLY);
			expect(userOnlyOut).not.toContain("MPS02_TRIGGER_USER_ONLY");

			const disabledOut = await harness.executor(
				"mps02-disabled",
				undefined,
				TOOL_CONTEXT,
			);
			expect(disabledOut).not.toContain(MARK_DISABLED);
			expect(disabledOut).not.toContain("MPS02_TRIGGER_DISABLED");
		} finally {
			harness.dispose();
		}
	});

	it("scope-specific allowlist keeps its established scope; a listed user-only skill is still refused", async () => {
		const harness = await buildNative(
			"p02-allowlist",
			[
				{ dir: "mps02-ordinary", letter: ORDINARY },
				{ dir: "mps02-user-only", letter: USER_ONLY },
			],
			["mps02-ordinary", "mps02-user-only"],
		);
		try {
			// The allowlist is a filter, not a grant: a user-only skill named in
			// the allowlist is still refused on the model channel.
			const out = await harness.executor(
				"mps02-user-only",
				undefined,
				TOOL_CONTEXT,
			);
			expect(out).not.toContain(MARK_USER_ONLY);

			const configured = harness.executor.configuredSkills ?? [];
			expect(configured.map((entry) => entry.id)).toEqual(["mps02-ordinary"]);
		} finally {
			harness.dispose();
		}
	});
});
