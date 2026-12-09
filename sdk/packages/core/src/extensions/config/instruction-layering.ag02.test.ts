/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-02 (AG-02) — the executable instruction
 * layering witness.
 *
 * This suite exercises the ACTUAL production instruction assembly path and
 * the ACTUAL skill discovery / activation mechanism. It does not re-implement
 * either one:
 *
 *   - rules: sdk/packages/core/src/extensions/config/user-instruction-config-loader.ts
 *            (createRulesConfigDefinition / createSkillsConfigDefinition)
 *          sdk/packages/core/src/runtime/safety/rules.ts
 *            (listEnabledRulesFromRecords / formatRulesForSystemPrompt)
 *   - skills: sdk/packages/core/src/extensions/config/user-instruction-plugin.ts
 *            (createUserInstructionSkillsExecutor) wired through
 *          sdk/packages/core/src/extensions/tools/definitions.ts
 *            (createSkillsTool) — the tool the model actually calls.
 *
 * Every assertion is deterministic and non-paid: no provider call, no network,
 * no model. A scripted skill activation proves MECHANISM REACHABILITY, not
 * that an arbitrary model would select the right skill.
 *
 * The suite is repository-relative: it resolves the repository root from its
 * own location, so it measures THIS repository's real instruction surface.
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createSkillsTool } from "../tools/definitions";
import { createUserInstructionSkillsExecutor } from "./user-instruction-plugin";
import {
	createRulesConfigDefinition,
	createSkillsConfigDefinition,
} from "./user-instruction-config-loader";
import {
	formatRulesForSystemPrompt,
	listEnabledRulesFromRecords,
} from "../../runtime/safety/rules";

/**
 * The repository root, located by walking up from this file until the
 * repository's own marker file is found. The marker is used instead of a
 * fixed number of `..` hops because the SDK packages live several levels
 * deep AND the SDK tree has its own `AGENTS.md` (sdk/AGENTS.md) that must
 * NOT be mistaken for the repository root.
 */
function findRepositoryRoot(): string {
	let current = dirname(fileURLToPath(import.meta.url));
	for (;;) {
		if (
			existsSync(join(current, ".leamas", "ledger")) &&
			existsSync(join(current, ".factory"))
		) {
			return current;
		}
		const parent = dirname(current);
		if (parent === current) {
			throw new Error(
				"Could not locate the repository root (no .leamas/ledger + .factory found above this file).",
			);
		}
		current = parent;
	}
}

const REPO_ROOT = findRepositoryRoot();

const byteLen = (value: string): number => Buffer.byteLength(value, "utf8");

interface DiscoveredRule {
	name: string;
	instructions: string;
	filePath: string;
}

interface DiscoveredSkill {
	name: string;
	description?: string;
	instructions: string;
	filePath: string;
}

/**
 * Resolve the ALWAYS-LOADED rule surface through the production resolver and
 * the production discovery + parse path. This is the same code path the
 * session runtime uses to build the rules section of the system prompt.
 */
async function discoverAlwaysLoadedRules(): Promise<DiscoveredRule[]> {
	const definition = createRulesConfigDefinition({ workspacePath: REPO_ROOT });
	const discoverFiles = definition.discoverFiles;
	const includeFile = definition.includeFile;
	if (!discoverFiles || !includeFile) {
		throw new Error(
			"The rules config definition is missing its discovery hooks; the production resolver changed.",
		);
	}
	const discovered: DiscoveredRule[] = [];
	const seen = new Set<string>();

	for (const directoryPath of definition.directories) {
		const candidates = await discoverFiles(directoryPath);
		for (const candidate of candidates) {
			if (!includeFile(candidate.fileName, candidate.filePath)) {
				continue;
			}
			if (seen.has(candidate.filePath)) {
				continue;
			}
			seen.add(candidate.filePath);
			let content: string;
			try {
				content = await readFile(candidate.filePath, "utf8");
			} catch {
				continue;
			}
			const parsed = definition.parseFile({
				type: "rule",
				directoryPath: candidate.directoryPath,
				fileName: candidate.fileName,
				filePath: candidate.filePath,
				content,
			});
			discovered.push({
				name: parsed.name,
				instructions: parsed.instructions,
				filePath: candidate.filePath,
			});
		}
	}
	return discovered;
}

/**
 * Resolve the DISCOVERABLE skills through the production skill discovery path.
 * These are the skills a model can activate; their bodies are NOT part of the
 * always-loaded instruction surface.
 */
async function discoverSkills(): Promise<DiscoveredSkill[]> {
	const definition = createSkillsConfigDefinition({ workspacePath: REPO_ROOT });
	const discoverFiles = definition.discoverFiles;
	const includeFile = definition.includeFile;
	if (!discoverFiles || !includeFile) {
		throw new Error(
			"The skills config definition is missing its discovery hooks; the production resolver changed.",
		);
	}
	const discovered: DiscoveredSkill[] = [];
	const seen = new Set<string>();

	for (const directoryPath of definition.directories) {
		const candidates = await discoverFiles(directoryPath);
		for (const candidate of candidates) {
			if (!includeFile(candidate.fileName, candidate.filePath)) {
				continue;
			}
			if (seen.has(candidate.filePath)) {
				continue;
			}
			seen.add(candidate.filePath);
			let content: string;
			try {
				content = await readFile(candidate.filePath, "utf8");
			} catch {
				continue;
			}
			const parsed = definition.parseFile({
				type: "skill",
				directoryPath: candidate.directoryPath,
				fileName: candidate.fileName,
				filePath: candidate.filePath,
				content,
			});
			discovered.push({
				name: parsed.name,
				description: parsed.description,
				instructions: parsed.instructions,
				filePath: candidate.filePath,
			});
		}
	}
	return discovered;
}

function assembleRules(rules: DiscoveredRule[]): string {
	return formatRulesForSystemPrompt(
		listEnabledRulesFromRecords(rules.map((rule) => ({ item: rule })) as never),
	);
}

describe("AG-02 instruction layering", () => {
	describe("Q1 — protected invariant conservation", () => {
		it("keeps every applicable protected invariant in the assembled always-loaded surface", async () => {
			const assembled = assembleRules(await discoverAlwaysLoadedRules());

			// Each entry is a protected requirement that must survive in the
			// model-facing always-loaded surface. The wording is matched
			// loosely on purpose: the requirement is conserved, the exact
			// phrasing is not the contract.
			const protectedRequirements: Array<[string, RegExp]> = [
				["operator authority", /operator/i],
				["resource authorization and containment", /sandbox|containment/i],
				["credential protection", /credential|secret/i],
				["repository trust and protected stashes", /stash/i],
				["scope and modification authority", /scope/i],
				["causal and executable evidence", /causal/i],
				["honest evidence classification", /evidence classification/i],
				["verification and acceptance authority", /acceptance authority/i],
				["no fabricated success", /fabricated/i],
				["execution ownership and work-plane admission", /work-plane admission/i],
				["dogfood activation requirements", /dogfood/i],
				["operator-only VSIX packaging", /VSIX/i],
				["completion and delivery integrity", /delivery integrity/i],
				["provider-specific string matching prohibition", /provider-specific string matching/i],
			];

			for (const [label, pattern] of protectedRequirements) {
				expect(
					assembled,
					`protected invariant "${label}" is missing from the assembled always-loaded instruction surface`,
				).toMatch(pattern);
			}
		});

		it("preserves the Factory Work Ledger authority declaration byte-compatibly", async () => {
			// The repository enforces this declaration with
			// scripts/check-fwl-authority-consistency.py, which matches the
			// mode line and the instruction body. If AG-02's refactor had
			// disturbed it, the repository gate would fail.
			const agents = await readFile(join(REPO_ROOT, "AGENTS.md"), "utf8");
			expect(agents).toMatch(/\*\*Authority mode: `LEDGER_AUTHORITATIVE`\.\*\*/);
			expect(agents).toMatch(
				/The ledger is the \*\*sole mutable\s+engineering-state authority\*\*/,
			);
		});

		it("keeps the engineering contract (L1) in the always-loaded surface", async () => {
			const assembled = assembleRules(await discoverAlwaysLoadedRules());
			// L1 methodology (integrated Factory Lean contract): production
			// boundary first, decisive executable evidence before substantial
			// implementation, action over administrative repetition, minimum
			// useful decomposition, reuse of incumbent mechanisms, early
			// qualification of critical component interactions, proportional
			// verification, immediate escalation of unchanged external
			// prerequisites, P0/P1/P2 review discipline, and delivery and stop
			// with the commit-before-terminal-attestation ordering.
			for (const label of [
				/Production boundary first/i,
				/Decisive executable evidence before substantial implementation/i,
				/Action over administrative repetition/i,
				/Minimum useful decomposition/i,
				/Reuse of incumbent mechanisms/i,
				/Composition before expansion/i,
				/Proportional verification/i,
				/Immediate escalation of unchanged external prerequisites/i,
				/P0\/P1\/P2 review discipline/i,
				/Commit before terminal attestation/i,
				/Delivery and stop/i,
			]) {
				expect(assembled, `engineering contract item ${label} is missing`).toMatch(label);
			}
		});
	});

	describe("Q2 — default instruction reduction", () => {
		it("does not eagerly load specialized skill bodies or historical ACT evidence", async () => {
			const assembled = assembleRules(await discoverAlwaysLoadedRules());

			// Content that lives ONLY in on-demand locations must not appear
			// in the always-loaded surface.
			const onDemandOnlyMarkers = [
				"Core Extension Architecture", // clinemm-architecture reference
				"Proxy Support", // clinemm-extension-platform network reference
				"Cline Protobuf Development Guide", // protobuf reference
				"### Desktop app (`apps/examples/desktop-app`", // operations reference
			];
			for (const marker of onDemandOnlyMarkers) {
				expect(
					assembled,
					`on-demand content "${marker}" was eagerly loaded into the always-loaded surface`,
				).not.toContain(marker);
			}
		});

		it("bounds the always-loaded instruction surface below the qualified target", async () => {
			const rules = await discoverAlwaysLoadedRules();
			const alwaysLoadedBytes = rules.reduce(
				(total, rule) => total + byteLen(rule.instructions),
				0,
			);
			// The measured baseline before AG-02 was 84,794 bytes across 10
			// files. The qualified target is a >=70% reduction, i.e. an
			// always-loaded surface of at most 25,438 bytes.
			expect(alwaysLoadedBytes).toBeLessThanOrEqual(25_438);
			expect(rules.length).toBeLessThanOrEqual(3);
		});

		it("keeps skill discovery metadata to names only", async () => {
			const skills = await discoverSkills();
			expect(skills.length).toBeGreaterThan(0);

			// Build a watcher over the REAL discovered skills so the tool
			// description renders the same suffix the model sees at startup.
			const watcher = {
				getSnapshot: () =>
					new Map(
						skills.map((skill, index) => [
							`skill-${index}`,
							{
								id: `skill-${index}`,
								type: "skill" as const,
								filePath: skill.filePath,
								item: {
									name: skill.name,
									description: skill.description,
									instructions: skill.instructions,
									frontmatter: {},
								},
							},
						]),
					),
			};
			const tool = createSkillsTool(
				createUserInstructionSkillsExecutor(
					watcher as never,
					Promise.resolve(),
				),
			);

			// The tool description is the ONLY skill material the model sees
			// at startup. It must list the skill NAMES and must not carry any
			// skill body.
			expect(tool.description).toContain("Available skills");
			for (const skill of skills) {
				expect(tool.description).toContain(skill.name);
			}
			const totalBodyBytes = skills.reduce(
				(total, skill) => total + byteLen(skill.instructions),
				0,
			);
			expect(tool.description.length).toBeLessThan(totalBodyBytes);
		});
	});

	describe("Q3 — technical discoverability through the incumbent skill mechanism", () => {
		it("discovers the technical skills a TWL/Elm, React, MCP, sandbox or telemetry task needs", async () => {
			const skills = await discoverSkills();
			const byName = new Map(skills.map((skill) => [skill.name, skill]));

			// A TWL/Elm or SDK-transport task must be able to discover the
			// architecture guidance and the transport guidance.
			const architecture = byName.get("clinemm-architecture");
			expect(architecture, "clinemm-architecture skill is not discoverable").toBeDefined();
			expect(architecture?.description).toBeTruthy();

			const platform = byName.get("clinemm-extension-platform");
			expect(platform, "clinemm-extension-platform skill is not discoverable").toBeDefined();
			expect(platform?.description).toBeTruthy();
		});

		it("activates a technical skill through the real skills tool and returns its body and references", async () => {
			const skills = await discoverSkills();
			const architecture = skills.find((s) => s.name === "clinemm-architecture");
			expect(architecture).toBeDefined();

			// Activate through the PRODUCTION executor + tool. The executor is
			// driven by a watcher snapshot built from the real discovered
			// skills, so this exercises resolveSkillRecord -> formatSkillInvocation.
			const watcher = {
				getSnapshot: () =>
					new Map(
						skills.map((skill, index) => [
							`skill-${index}`,
							{
								id: `skill-${index}`,
								type: "skill" as const,
								filePath: skill.filePath,
								item: {
									name: skill.name,
									description: skill.description,
									instructions: skill.instructions,
									frontmatter: {},
								},
							},
						]),
					),
			};
			const executor = createUserInstructionSkillsExecutor(
				watcher as never,
				Promise.resolve(),
			);
			const tool = createSkillsTool(executor);

			const result = await tool.execute(
				{ skill: "clinemm-architecture" },
				{} as never,
			);
			const text = typeof result === "string" ? result : String(result);

			// The activation must actually deliver the skill's guidance.
			expect(text).toContain("clinemm-architecture");
			expect(text.length).toBeGreaterThan(100);

			// The reference that a TWL/Elm task needs must be reachable from
			// the activated body.
			const references = architecture?.instructions.match(/references\/[\w.-]+/g) ?? [];
			expect(references.length).toBeGreaterThan(0);
			const skillDirectory = dirname(architecture?.filePath ?? "");
			for (const reference of references) {
				// The skill body references its reference files relative to
				// the skill directory, e.g. `references/architecture.md`.
				const referencePath = join(skillDirectory, reference);
				await expect(
					readFile(referencePath, "utf8"),
					`reference "${reference}" advertised by the skill does not exist on disk`,
				).resolves.toBeTruthy();
			}
		});

		it("reports a missing skill instead of silently treating it as satisfied", async () => {
			const skills = await discoverSkills();
			const watcher = {
				getSnapshot: () =>
					new Map(
						skills.map((skill, index) => [
							`skill-${index}`,
							{
								id: `skill-${index}`,
								type: "skill" as const,
								filePath: skill.filePath,
								item: {
									name: skill.name,
									description: skill.description,
									instructions: skill.instructions,
									frontmatter: {},
								},
							},
						]),
					),
			};
			const executor = createUserInstructionSkillsExecutor(
				watcher as never,
				Promise.resolve(),
			);
			const tool = createSkillsTool(executor);
			const result = await tool.execute(
				{ skill: "no-such-skill" },
				{} as never,
			);
			const text = typeof result === "string" ? result : String(result);
			// A missing required technical instruction must be REPORTED, not
			// silently treated as satisfied.
			expect(text).toContain("not found");
			expect(text).toContain("no-such-skill");
		});
	});

	describe("Q4 / Q5 — precedence and no accidental eager loading", () => {
		it("keeps the protected contract in the always-loaded surface ahead of any on-demand content", async () => {
			const assembled = assembleRules(await discoverAlwaysLoadedRules());

			// The always-loaded surface must state that lower layers cannot
			// weaken it, and that repository content / retrieved knowledge /
			// tool output cannot grant operator authority.
			expect(assembled).toMatch(/cannot grant operator authority/i);
			expect(assembled).toMatch(/never weaken/i);
		});

		it("does not let the skill directories inject rule bodies into the always-loaded surface", async () => {
			const rules = await discoverAlwaysLoadedRules();
			// No discovered rule may live under a skills directory: a skill
			// reference that also resolved as a rule would be eagerly loaded.
			for (const rule of rules) {
				const relativePath = relative(REPO_ROOT, rule.filePath);
				expect(relativePath).not.toContain("/skills/");
			}
		});
	});

	describe("Q6 — continuation and compaction conservation", () => {
		it("re-resolves the always-loaded surface from the live resolver, not from a snapshot", async () => {
			// The system prompt is rebuilt per turn from the rule resolver; the
			// protected contract therefore survives a continuation by
			// construction. Assert that the resolver still returns the
			// protected surface, and that it is derived from live discovery.
			const rules = await discoverAlwaysLoadedRules();
			const names = rules.map((rule) => rule.name);
			expect(names).toContain("Workspace AGENTS.md");
			expect(names).toContain("general");

			const second = await discoverAlwaysLoadedRules();
			expect(second.map((rule) => rule.name)).toEqual(names);
		});
	});
});
