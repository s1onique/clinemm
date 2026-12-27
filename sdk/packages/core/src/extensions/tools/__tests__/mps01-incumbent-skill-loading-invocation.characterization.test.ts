// ACT-CLINEMM-MPS-01-INCUMBENT-SKILL-LOADING-AND-INVOCATION-QUALIFICATION-01
// Production-seam CHARACTERIZATION of the incumbent ClineMM skill paths against
// the Matt Pocock "disable-model-invocation: true" user-only convention.
//
// TEST-ONLY witness. Adds no production behaviour and repairs no gap. Every
// assertion runs through incumbent production functions. Fixtures are inert
// marker text only. Temporary directories are created and removed by this
// suite; the user's real skill configuration is never touched.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
	AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
	loadAgentPluginPackages,
} from "../../agent-plugin/loader";
import { parseAgentSkillMarkdown } from "../../agent-plugin/agent-skill";
import { createSkillsTool } from "../definitions";
import type { SkillsExecutorWithMetadata } from "../types";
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

const ROOT: string[] = [];

function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps01-${label}-`));
	ROOT.push(dir);
	return dir;
}

afterEach(() => {
	for (const dir of ROOT.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

const TOOL_CONTEXT = {
	agentId: "mps01-characterization",
	conversationId: "mps01-conv",
	iteration: 1,
};

const MARK_BASELINE = "MPS01_BODY_BASELINE_MODEL_DISCIPLINE";
const MARK_TRUE = "MPS01_BODY_USER_WORKFLOW_TRUE";
const MARK_FALSE = "MPS01_BODY_USER_WORKFLOW_FALSE";
const MARK_DISABLED = "MPS01_BODY_DISABLED_CONTROL";

interface FixtureLetter {
	name: string;
	description: string;
	invocationLine?: string;
	disabled?: boolean;
	marker: string;
}

function render(f: FixtureLetter): string {
	const lines = [
		"---",
		`name: ${f.name}`,
		`description: "${f.description}"`,
		...(f.invocationLine ? [f.invocationLine] : []),
		...(f.disabled ? ["disabled: true"] : []),
		"---",
		"",
		f.marker,
		"",
	];
	return lines.join("\n");
}

const DISCIPLINE: FixtureLetter = {
	name: "mps-model-discipline",
	description: "MPS_TRIGGER_DISCIPLINE: select for a bounded diagnostic task.",
	marker: MARK_BASELINE,
};

const USER_WORKFLOW_TRUE: FixtureLetter = {
	name: "mps-user-workflow",
	description: "MPS_TRIGGER_WORKFLOW: a manually selected workflow.",
	invocationLine: "disable-model-invocation: true",
	marker: MARK_TRUE,
};

function writeNativeSkill(
	skillsDir: string,
	directoryName: string,
	letter: FixtureLetter,
): void {
	const dir = join(skillsDir, directoryName);
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, "SKILL.md"), render(letter), "utf8");
}

interface NativeHarness {
	skillsDir: string;
	watcher: UserInstructionConfigWatcher;
	executor: SkillsExecutorWithMetadata;
	tool: ReturnType<typeof createSkillsTool>;
	dispose: () => void;
}

async function buildNative(
	label: string,
	fixtures: ReadonlyArray<{ dir: string; letter: FixtureLetter }>,
	allowedSkillNames?: ReadonlyArray<string>,
): Promise<NativeHarness> {
	const root = makeRoot(label);
	const skillsDir = join(root, "skills");
	mkdirSync(skillsDir, { recursive: true });
	for (const { dir, letter } of fixtures) {
		writeNativeSkill(skillsDir, dir, letter);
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
	const tool = createSkillsTool(executor);
	return {
		skillsDir,
		watcher,
		executor,
		tool,
		dispose: () => watcher.stop(),
	};
}

interface PluginFixture {
	pluginName: string;
	directoryName: string;
	letter: FixtureLetter;
}

async function writePlugin(
	searchRoot: string,
	pluginName: string,
	fixtures: ReadonlyArray<PluginFixture>,
): Promise<string> {
	const pluginRoot = join(searchRoot, pluginName);
	mkdirSync(pluginRoot, { recursive: true });
	writeFileSync(
		join(pluginRoot, "plugin.json"),
		JSON.stringify({
			$schema: AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
			name: pluginName,
			version: "0.0.1",
			description: "MPS-01 inert fixture plugin",
		}),
		"utf8",
	);
	for (const f of fixtures) {
		const skillRoot = join(pluginRoot, "skills", f.directoryName);
		mkdirSync(skillRoot, { recursive: true });
		writeFileSync(join(skillRoot, "SKILL.md"), render(f.letter), "utf8");
	}
	return pluginRoot;
}

// =====================================================================
// Q01 — Native route: disable-model-invocation retained, NOT enforced
// =====================================================================

describe("Q01 — native/legacy route frontmatter handling", () => {
	it("parses baseline/true/false and retains the field verbatim without interpreting it", () => {
		const baseline = parseSkillConfigFromMarkdown(
			render({ ...DISCIPLINE }),
			"mps-model-discipline",
		);
		const userTrue = parseSkillConfigFromMarkdown(
			render(USER_WORKFLOW_TRUE),
			"mps-user-workflow",
		);
		const userFalse = parseSkillConfigFromMarkdown(
			render({
				name: "mps-user-workflow",
				description: "MPS_TRIGGER_WORKFLOW: a manually selected workflow.",
				invocationLine: "disable-model-invocation: false",
				marker: MARK_FALSE,
			}),
			"mps-user-workflow",
		);

		// Not rejected: the native parser is permissive about unknown fields.
		expect(baseline.frontmatter["disable-model-invocation"]).toBeUndefined();
		expect(userTrue.frontmatter["disable-model-invocation"]).toBe(true);
		expect(userFalse.frontmatter["disable-model-invocation"]).toBe(false);

		// Retained in raw frontmatter, but NOT interpreted: disabled stays undefined.
		expect(userTrue.disabled).toBeUndefined();
		expect(userFalse.disabled).toBeUndefined();

		// Body markers and identity are conserved.
		expect(userTrue.instructions).toBe(MARK_TRUE);
		expect(userFalse.instructions).toBe(MARK_FALSE);
		expect(baseline.instructions).toBe(MARK_BASELINE);
		expect(userTrue.description).toBe(
			"MPS_TRIGGER_WORKFLOW: a manually selected workflow.",
		);
	});

	it("retains the field through watcher discovery and refresh", async () => {
		const harness = await buildNative("q01-discovery", [
			{ dir: "mps-model-discipline", letter: DISCIPLINE },
			{ dir: "mps-user-workflow", letter: USER_WORKFLOW_TRUE },
		]);
		try {
			const snapshot = harness.watcher.getSnapshot("skill");
			expect(snapshot.has("mps-model-discipline")).toBe(true);
			expect(snapshot.has("mps-user-workflow")).toBe(true);

			const trueEntry = snapshot.get("mps-user-workflow")?.item;
			expect(trueEntry?.frontmatter["disable-model-invocation"]).toBe(true);
			expect(trueEntry?.disabled).toBeUndefined();
			expect(trueEntry?.instructions).toBe(MARK_TRUE);

			writeNativeSkill(harness.skillsDir, "mps-disabled-control", {
				name: "mps-disabled-control",
				description: "Disabled control.",
				disabled: true,
				marker: MARK_DISABLED,
			});
			await harness.watcher.refreshType("skill");
			const refreshed = harness.watcher
				.getSnapshot("skill")
				.get("mps-disabled-control")?.item;
			expect(refreshed?.disabled).toBe(true);
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// Q02 — Strict Agent Plugin route: field REJECTED
// =====================================================================

describe("Q02 — strict Agent Plugin route invocation-mode handling", () => {
	// ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION MAPPING.
	// The MPS-01 characterization recorded that this route REJECTED the
	// recognized Boolean `disable-model-invocation` as an unexpected field.
	// That defect is repaired: the field is now admitted and normalized, while
	// every OTHER unknown field is still rejected by the strict parser.
	it("parseAgentSkillMarkdown admits the Boolean flag and still rejects unrelated unknown fields", () => {
		const accepted = parseAgentSkillMarkdown(
			render({ ...DISCIPLINE }),
			"mps-model-discipline",
		);
		expect(accepted.metadata.name).toBe("mps-model-discipline");
		expect(accepted.metadata.invocationMode).toBe("ordinary");

		const trueVariant = parseAgentSkillMarkdown(
			render({
				name: "mps-model-discipline",
				description:
					"MPS_TRIGGER_DISCIPLINE: select for a bounded diagnostic task.",
				invocationLine: "disable-model-invocation: true",
				marker: MARK_TRUE,
			}),
			"mps-model-discipline",
		);
		expect(trueVariant.metadata.invocationMode).toBe("user-only");

		const falseVariant = parseAgentSkillMarkdown(
			render({
				name: "mps-model-discipline",
				description:
					"MPS_TRIGGER_DISCIPLINE: select for a bounded diagnostic task.",
				invocationLine: "disable-model-invocation: false",
				marker: MARK_FALSE,
			}),
			"mps-model-discipline",
		);
		expect(falseVariant.metadata.invocationMode).toBe("ordinary");

		// Control retained: an UNRELATED unknown field is still an error.
		expect(() =>
			parseAgentSkillMarkdown(
				render({
					name: "mps-model-discipline",
					description:
						"MPS_TRIGGER_DISCIPLINE: select for a bounded diagnostic task.",
					invocationLine: "not-a-real-field: whatever",
					marker: MARK_FALSE,
				}),
				"mps-model-discipline",
			),
		).toThrow(/Unexpected frontmatter field: not-a-real-field\./);
	});

	it("registered plugin loader isolates invalid siblings and admits the baseline", async () => {
		const searchRoot = makeRoot("q02-loader");
		await writePlugin(searchRoot, "mps.plugin", [
			{
				pluginName: "mps.plugin",
				directoryName: "mps-model-discipline",
				letter: DISCIPLINE,
			},
			{
				pluginName: "mps.plugin",
				directoryName: "mps-user-workflow",
				letter: USER_WORKFLOW_TRUE,
			},
			{
				pluginName: "mps.plugin",
				directoryName: "mps-unknown-field",
				letter: {
					name: "mps-unknown-field",
					description: "Unknown field control.",
					invocationLine: "not-a-real-field: whatever",
					marker: MARK_DISABLED,
				},
			},
		]);

		const report = await loadAgentPluginPackages({ searchPaths: [searchRoot] });
		const admitted = report.skills.map((s) => s.metadata.name);
		expect(admitted).toContain("mps-model-discipline");
		// ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION MAPPING: this route no longer
		// rejects the recognized Boolean flag, so the user-only sibling is now
		// ADMITTED. Per-skill isolation and unrelated-field rejection stand.
		expect(admitted).toContain("mps-user-workflow");
		expect(admitted).not.toContain("mps-unknown-field");

		const skillMessages = report.diagnostics
			.filter((d) => d.scope === "skill")
			.map((d) => d.message)
			.join("\n");
		expect(skillMessages).not.toMatch(/disable-model-invocation/);
		expect(skillMessages).toMatch(/not-a-real-field/);
		expect(report.plugins.map((p) => p.manifest.name)).toContain("mps.plugin");
	});

	it("config service namespaces the admitted plugin skill and re-applies the strict parser", async () => {
		const searchRoot = makeRoot("q02-service");
		await writePlugin(searchRoot, "mps.plugin", [
			{
				pluginName: "mps.plugin",
				directoryName: "mps-model-discipline",
				letter: DISCIPLINE,
			},
			{
				pluginName: "mps.plugin",
				directoryName: "mps-user-workflow",
				letter: USER_WORKFLOW_TRUE,
			},
		]);
		const report = await loadAgentPluginPackages({ searchPaths: [searchRoot] });
		const watcher = createUserInstructionConfigWatcher({
			skills: { directories: [], agentPluginSkills: report.skills },
			rules: { directories: [] },
			workflows: { directories: [] },
		});
		await watcher.refreshAll();
		try {
			const ids = [...watcher.getSnapshot("skill").keys()];
			expect(ids).toContain("mps.plugin:mps-model-discipline");
			// ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION MAPPING: the user-only
			// sibling is now admitted and namespaced like any other plugin skill.
			expect(ids).toContain("mps.plugin:mps-user-workflow");
		} finally {
			watcher.stop();
		}
	});
});

// =====================================================================
// Q03 — Discovery: metadata, model-facing descriptor, slash commands
// =====================================================================

describe("Q03 — discovery surface and freshness", () => {
	it("configured metadata carries description; tool description carries names only; body never leaks", async () => {
		const harness = await buildNative("q03-discovery", [
			{ dir: "mps-model-discipline", letter: DISCIPLINE },
			{ dir: "mps-user-workflow", letter: USER_WORKFLOW_TRUE },
			{
				dir: "mps-disabled-control",
				letter: {
					name: "mps-disabled-control",
					description: "Disabled control.",
					disabled: true,
					marker: MARK_DISABLED,
				},
			},
		]);
		try {
			const configured = getConfiguredSkillsFromWatcher(harness.watcher);
			const discipline = configured.find((s) => s.name === "mps-model-discipline");
			expect(discipline?.description).toBe(
				"MPS_TRIGGER_DISCIPLINE: select for a bounded diagnostic task.",
			);
			expect(discipline?.disabled).toBe(false);

			// The true-variant IS admitted by the native route and appears as enabled.
			const userWorkflow = configured.find((s) => s.name === "mps-user-workflow");
			expect(userWorkflow).toBeDefined();
			expect(userWorkflow?.disabled).toBe(false);

			// Model-facing descriptor — ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION
			// MAPPING: the descriptor is now description-bearing for admitted
			// ORDINARY skills, and a user-only skill is withheld from it.
			const description = harness.tool.description ?? "";
			expect(description).toContain("mps-model-discipline");
			expect(description).toContain("MPS_TRIGGER_DISCIPLINE");
			expect(description).not.toContain("mps-user-workflow");
			expect(description).not.toContain("mps-disabled-control");
			expect(description).not.toContain("MPS_TRIGGER_WORKFLOW");
			expect(description).not.toContain(MARK_BASELINE);
			expect(description).not.toContain(MARK_TRUE);
			expect(description).not.toContain("disable-model-invocation");

			// User-facing slash commands: enabled listed, disabled excluded.
			const commandNames = listAvailableRuntimeCommandsFromWatcher(
				harness.watcher,
			).map((c) => c.name);
			expect(commandNames).toContain("mps-model-discipline");
			expect(commandNames).toContain("mps-user-workflow");
			expect(commandNames).not.toContain("mps-disabled-control");
		} finally {
			harness.dispose();
		}
	});

	it("descriptor freshness after refresh", async () => {
		const harness = await buildNative("q03-freshness", [
			{ dir: "mps-model-discipline", letter: DISCIPLINE },
		]);
		try {
			expect(harness.tool.description).toContain("mps-model-discipline");
			// ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION MAPPING: a newly added
			// ORDINARY skill appears after refresh; a newly added USER-ONLY one
			// stays out of the model-facing catalogue (and out of the model tool).
			writeNativeSkill(harness.skillsDir, "mps-freshness-ordinary", {
				name: "mps-freshness-ordinary",
				description: "MPS_TRIGGER_FRESHNESS: added after refresh.",
				marker: "MPS_BODY_FRESHNESS",
			});
			writeNativeSkill(harness.skillsDir, "mps-user-workflow", USER_WORKFLOW_TRUE);
			await harness.watcher.refreshType("skill");
			expect(harness.tool.description).toContain("mps-freshness-ordinary");
			expect(harness.tool.description).not.toContain("mps-user-workflow");
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// Q04 — Identity / collision conservation
// =====================================================================

describe("Q04 — identity, namespacing and collision resolution", () => {
	it("distinguishes native bare id from namespaced plugin id and returns matching body", async () => {
		const root = makeRoot("q04-mixed");
		const searchRoot = join(root, "plugins");
		await writePlugin(searchRoot, "mps.plugin", [
			{
				pluginName: "mps.plugin",
				directoryName: "mps-model-discipline",
				letter: { ...DISCIPLINE, marker: "MPS01_BODY_PLUGIN_DISCIPLINE" },
			},
		]);
		const report = await loadAgentPluginPackages({ searchPaths: [searchRoot] });

		const skillsDir = join(root, "skills");
		mkdirSync(skillsDir, { recursive: true });
		writeNativeSkill(skillsDir, "mps-model-discipline", DISCIPLINE);

		const watcher = createUserInstructionConfigWatcher({
			skills: {
				directories: [skillsDir],
				workspacePath: root,
				agentPluginSkills: report.skills,
			},
			rules: { directories: [] },
			workflows: { directories: [] },
		});
		await watcher.refreshAll();
		const executor = createUserInstructionSkillsExecutor(watcher, Promise.resolve());
		const tool = createSkillsTool(executor);
		try {
			const ids = [...watcher.getSnapshot("skill").keys()].sort();
			expect(ids).toContain("mps-model-discipline");
			expect(ids).toContain("mps.plugin:mps-model-discipline");

			const bare = await tool.execute(
				{ skill: "mps-model-discipline" },
				TOOL_CONTEXT,
			);
			expect(bare).toContain(MARK_BASELINE);
			expect(bare).not.toContain("MPS01_BODY_PLUGIN_DISCIPLINE");

			const namespaced = await tool.execute(
				{ skill: "mps.plugin:mps-model-discipline" },
				TOOL_CONTEXT,
			);
			expect(namespaced).toContain("MPS01_BODY_PLUGIN_DISCIPLINE");
			expect(namespaced).not.toContain(MARK_BASELINE);
		} finally {
			watcher.stop();
		}
	});

	it("reports ambiguity when two plugin sources share a bare name", async () => {
		const root = makeRoot("q04-ambiguous");
		const searchRoot = join(root, "plugins");
		await writePlugin(searchRoot, "mps.alpha", [
			{
				pluginName: "mps.alpha",
				directoryName: "shared-skill",
				letter: {
					name: "shared-skill",
					description: "Shared bare name (alpha).",
					marker: "MPS01_BODY_ALPHA",
				},
			},
		]);
		await writePlugin(searchRoot, "mps.beta", [
			{
				pluginName: "mps.beta",
				directoryName: "shared-skill",
				letter: {
					name: "shared-skill",
					description: "Shared bare name (beta).",
					marker: "MPS01_BODY_BETA",
				},
			},
		]);
		const report = await loadAgentPluginPackages({ searchPaths: [searchRoot] });
		const watcher = createUserInstructionConfigWatcher({
			skills: { directories: [], agentPluginSkills: report.skills },
			rules: { directories: [] },
			workflows: { directories: [] },
		});
		await watcher.refreshAll();
		const executor = createUserInstructionSkillsExecutor(watcher, Promise.resolve());
		const tool = createSkillsTool(executor);
		try {
			const ids = [...watcher.getSnapshot("skill").keys()].sort();
			expect(ids).toContain("mps.alpha:shared-skill");
			expect(ids).toContain("mps.beta:shared-skill");

			const bare = await tool.execute({ skill: "shared-skill" }, TOOL_CONTEXT);
			expect(bare).toContain("is ambiguous");
			expect(bare).toContain("mps.alpha:shared-skill");
			expect(bare).toContain("mps.beta:shared-skill");

			const exactAlpha = await tool.execute(
				{ skill: "mps.alpha:shared-skill" },
				TOOL_CONTEXT,
			);
			expect(exactAlpha).toContain("MPS01_BODY_ALPHA");
			expect(exactAlpha).not.toContain("MPS01_BODY_BETA");

			const unknown = await tool.execute(
				{ skill: "mps-does-not-exist" },
				TOOL_CONTEXT,
			);
			expect(unknown).toContain('Skill "mps-does-not-exist" not found.');
		} finally {
			watcher.stop();
		}
	});
});


// =====================================================================
// Q05 — SDK direct model-tool route
// =====================================================================

describe("Q05 — direct model tool invocation", () => {
	it("dispatches admitted baseline and admitted true-variant; refuses disabled and unknown", async () => {
		const harness = await buildNative("q05-tool", [
			{ dir: "mps-model-discipline", letter: DISCIPLINE },
			{ dir: "mps-user-workflow", letter: USER_WORKFLOW_TRUE },
			{
				dir: "mps-disabled-control",
				letter: {
					name: "mps-disabled-control",
					description: "Disabled control.",
					disabled: true,
					marker: MARK_DISABLED,
				},
			},
		]);
		try {
			const ordinary = await harness.tool.execute(
				{ skill: "mps-model-discipline", args: "--diagnose" },
				TOOL_CONTEXT,
			);
			expect(ordinary).toContain(
				"<command-name>mps-model-discipline</command-name>",
			);
			expect(ordinary).toContain("<command-args>--diagnose</command-args>");
			expect(ordinary).toContain(MARK_BASELINE);

			// ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION MAPPING: the MPS-01
			// characterization recorded that this route STILL invoked the
			// true-variant. The defect is repaired: the model channel now
			// refuses it and returns no body.
			const trueVariant = await harness.tool.execute(
				{ skill: "mps-user-workflow" },
				TOOL_CONTEXT,
			);
			expect(trueVariant).toContain(
				'Skill "mps-user-workflow" is available only through an explicit user invocation.',
			);
			expect(trueVariant).not.toContain("<command-name>mps-user-workflow</command-name>");
			expect(trueVariant).not.toContain(MARK_TRUE);

			const disabled = await harness.tool.execute(
				{ skill: "mps-disabled-control" },
				TOOL_CONTEXT,
			);
			expect(disabled).toContain(
				'Skill "mps-disabled-control" is configured but disabled.',
			);
			expect(disabled).not.toContain(MARK_DISABLED);

			const unknown = await harness.tool.execute(
				{ skill: "mps-nope" },
				TOOL_CONTEXT,
			);
			expect(unknown).toContain('Skill "mps-nope" not found.');
			expect(unknown).toContain("Available skills:");
		} finally {
			harness.dispose();
		}
	});

	it("honours the allowlist: a skill outside it is not resolvable", async () => {
		const harness = await buildNative(
			"q05-allowlist",
			[
				{ dir: "mps-model-discipline", letter: DISCIPLINE },
				{ dir: "mps-user-workflow", letter: USER_WORKFLOW_TRUE },
			],
			["mps-model-discipline"],
		);
		try {
			const allowed = await harness.tool.execute(
				{ skill: "mps-model-discipline" },
				TOOL_CONTEXT,
			);
			expect(allowed).toContain(MARK_BASELINE);

			const notAllowed = await harness.tool.execute(
				{ skill: "mps-user-workflow" },
				TOOL_CONTEXT,
			);
			expect(notAllowed).toContain('Skill "mps-user-workflow" not found.');
			expect(notAllowed).not.toContain(MARK_TRUE);
		} finally {
			harness.dispose();
		}
	});

	it("plugin true-variant is admitted by the loader but refused on the model channel", async () => {
		const searchRoot = makeRoot("q05-plugin");
		await writePlugin(searchRoot, "mps.plugin", [
			{
				pluginName: "mps.plugin",
				directoryName: "mps-model-discipline",
				letter: DISCIPLINE,
			},
			{
				pluginName: "mps.plugin",
				directoryName: "mps-user-workflow",
				letter: USER_WORKFLOW_TRUE,
			},
		]);
		const report = await loadAgentPluginPackages({ searchPaths: [searchRoot] });
		const watcher = createUserInstructionConfigWatcher({
			skills: { directories: [], agentPluginSkills: report.skills },
			rules: { directories: [] },
			workflows: { directories: [] },
		});
		await watcher.refreshAll();
		const executor = createUserInstructionSkillsExecutor(watcher, Promise.resolve());
		const tool = createSkillsTool(executor);
		try {
			const baseline = await tool.execute(
				{ skill: "mps.plugin:mps-model-discipline" },
				TOOL_CONTEXT,
			);
			expect(baseline).toContain(MARK_BASELINE);

			// ACT-CLINEMM-MPS-02 SUPERSEDED ASSERTION MAPPING: the plugin route
			// now ADMITS the recognized Boolean flag, so the true-variant is a
			// real user-only skill and the model channel refuses it explicitly
			// (no body, no "not found" disguise, no cross-source substitution).
			const rejected = await tool.execute(
				{ skill: "mps.plugin:mps-user-workflow" },
				TOOL_CONTEXT,
			);
			expect(rejected).toContain(
				'Skill "mps-user-workflow" is available only through an explicit user invocation.',
			);
			expect(rejected).not.toContain(MARK_TRUE);
		} finally {
			watcher.stop();
		}
	});
});


// =====================================================================
// Q06 — User slash route
// =====================================================================

describe("Q06 — user slash command resolution", () => {
	it("passes typed text through when skills tool path is used, expands otherwise", async () => {
		const harness = await buildNative("q06-slash", [
			{ dir: "mps-model-discipline", letter: DISCIPLINE },
			{ dir: "mps-user-workflow", letter: USER_WORKFLOW_TRUE },
			{
				dir: "mps-disabled-control",
				letter: {
					name: "mps-disabled-control",
					description: "Disabled control.",
					disabled: true,
					marker: MARK_DISABLED,
				},
			},
		]);
		try {
			const typed = "/mps-model-discipline narrow the search";

			const preserved = resolveRuntimeSlashCommandFromWatcher(typed, harness.watcher, {
				expandSkillCommands: false,
			});
			expect(preserved).toBe(typed);

			const expanded = resolveRuntimeSlashCommandFromWatcher(typed, harness.watcher, {
				expandSkillCommands: true,
			});
			expect(expanded).toContain(MARK_BASELINE);
			expect(expanded.endsWith(" narrow the search")).toBe(true);

			// The admitted "user-only" true-variant still expands under native route.
			const userOnly = resolveRuntimeSlashCommandFromWatcher(
				"/mps-user-workflow do the thing",
				harness.watcher,
				{ expandSkillCommands: true },
			);
			expect(userOnly).toContain(MARK_TRUE);

			// Disabled and unknown leave text unchanged (no expansion, no refusal).
			const disabledInput = "/mps-disabled-control go";
			expect(
				resolveRuntimeSlashCommandFromWatcher(disabledInput, harness.watcher, {
					expandSkillCommands: true,
				}),
			).toBe(disabledInput);

			const missingInput = "/mps-missing go";
			expect(
				resolveRuntimeSlashCommandFromWatcher(missingInput, harness.watcher, {
					expandSkillCommands: true,
				}),
			).toBe(missingInput);

			// SYNTHETIC_REAL composition: resolver leaves typed text, then a MANUALLY
			// driven model tool call resolves the same name to the source body.
			const passThrough = resolveRuntimeSlashCommandFromWatcher(
				typed,
				harness.watcher,
				{ expandSkillCommands: false },
			);
			const skillName = (passThrough.match(/^\/(\S+)/)?.[1] ?? "").trim();
			expect(skillName).toBe("mps-model-discipline");
			const body = await harness.tool.execute({ skill: skillName }, TOOL_CONTEXT);
			expect(body).toContain(MARK_BASELINE);
		} finally {
			harness.dispose();
		}
	});
});


// =====================================================================
// Q07 — Extension receiving seam (expandSlashCommands skill pass-through)
// =====================================================================

describe("Q07 — extension receiving-seam precondition: configured skill command shape", () => {
	it("a configured skill is a kind=skill command with a non-builtin id (the branch guard)", async () => {
		// The executable extension branch (expandSlashCommands in
		// apps/vscode/src/sdk/slash-command-expansion.ts) is covered by the
		// extension's own suite (src/sdk/slash-command-expansion.test.ts). That
		// module is outside this package's rootDir, so this witness asserts the
		// SHARED AvailableRuntimeCommand precondition the guard reads:
		// `command.kind === "skill" && !command.id.startsWith("builtin:")`.
		const harness = await buildNative("q07-extension", [
			{ dir: "mps-model-discipline", letter: DISCIPLINE },
		]);
		try {
			const commands = listAvailableRuntimeCommandsFromWatcher(harness.watcher);
			const skillCmd = commands.find((c) => c.name === "mps-model-discipline");
			expect(skillCmd).toBeDefined();
			expect(skillCmd?.kind).toBe("skill");
			expect(skillCmd?.id.startsWith("builtin:")).toBe(false);
			// The body marker is present in the command record (expansion source).
			expect(skillCmd?.instructions).toContain(MARK_BASELINE);
		} finally {
			harness.dispose();
		}
	});
});

// =====================================================================
// Q08 — Authority conservation
// =====================================================================

describe("Q08 — authority conservation across the plugin registration boundary", () => {
	it("registers one skills tool; disabled/unknown invocation never expands tool set or allowlist", async () => {
		const harness = await buildNative(
			"q08-authority",
			[
				{ dir: "mps-model-discipline", letter: DISCIPLINE },
				{ dir: "mps-user-workflow", letter: USER_WORKFLOW_TRUE },
				{
					dir: "mps-disabled-control",
					letter: {
						name: "mps-disabled-control",
						description: "Disabled control.",
						disabled: true,
						marker: MARK_DISABLED,
					},
				},
			],
			["mps-model-discipline"],
		);
		try {
			const registeredTools: Array<{ name: string }> = [];
			const registeredCommands: Array<{ name: string }> = [];
			const registeredRules: Array<unknown> = [];
			const api = {
				registerTool: (tool: { name: string }) => registeredTools.push(tool),
				registerCommand: (command: { name: string }) =>
					registeredCommands.push(command),
				registerRule: (rule: unknown) => registeredRules.push(rule),
			};

			const extension = createUserInstructionPlugin({
				watcher: harness.watcher,
				registerSkillsTool: true,
				includeSkills: true,
				allowedSkillNames: ["mps-model-discipline"],
			});
			await extension.setup?.(api as never, {} as never);

			const beforeTools = registeredTools.map((t) => t.name);
			const beforeCommands = registeredCommands.map((c) => c.name);

			expect(beforeTools).toEqual(["skills"]);
			expect(beforeCommands).toContain("mps-model-discipline");
			// CHARACTERIZATION: the slash-command registration is NOT filtered by the
			// skills allowlist (createUserInstructionPlugin registers commands from
			// listAvailableRuntimeCommandsFromWatcher, which ignores allowedSkillNames).
			// The allowlist constrains only the skills tool executor.
			expect(beforeCommands).toContain("mps-user-workflow");

			const skillsTool = registeredTools[0] as unknown as ReturnType<
				typeof createSkillsTool
			>;
			expect(typeof skillsTool.execute).toBe("function");
			const notAllowed = await skillsTool.execute(
				{ skill: "mps-user-workflow" },
				TOOL_CONTEXT,
			);
			expect(notAllowed).toContain("not found");
			const unknown = await skillsTool.execute(
				{ skill: "mps-ghost" },
				TOOL_CONTEXT,
			);
			expect(unknown).toContain("not found");

			expect(registeredTools.map((t) => t.name)).toEqual(beforeTools);
			expect(registeredCommands.map((c) => c.name)).toEqual(beforeCommands);
			expect(registeredRules.length).toBe(0);

			const allowed = await skillsTool.execute(
				{ skill: "mps-model-discipline" },
				TOOL_CONTEXT,
			);
			expect(allowed).toContain(MARK_BASELINE);
		} finally {
			harness.dispose();
		}
	});
});

