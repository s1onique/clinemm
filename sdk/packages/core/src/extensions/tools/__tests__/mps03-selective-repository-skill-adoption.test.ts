// ACT-CLINEMM-MPS-03-SELECTIVE-REPOSITORY-SKILL-ADOPTION-AND-FACTORY-RETROSPECTIVE-01
//
// TEST-ONLY qualification witness for the three repository skills adopted in
// this ACT: `writing-for-agents` (ordinary), `codebase-design` (ordinary) and
// `factory-retro` (explicit-user-only via `disable-model-invocation: true`).
//
// EVERY assertion runs through incumbent production seams:
//   resolveSkillsConfigSearchPaths, createUserInstructionConfigWatcher,
//   parseSkillConfigFromMarkdown, getConfiguredSkillsFromWatcher,
//   createUserInstructionSkillsExecutor, createUserInstructionPlugin,
//   createSkillsTool, formatSkillsCatalogue, listAvailableRuntimeCommandsFromWatcher,
//   resolveRuntimeSlashCommandFromWatcher and the hub snapshot receiving proxy.
//
// The installed SKILL.md bodies are treated as INERT DATA: nothing third-party is
// executed and no instruction text inside a skill is followed. Temporary roots are
// created and removed by this suite; the user's real skill configuration is never
// read or written. Where an isolated fixture or the hub snapshot transport stands
// in for live state, that is recorded as SYNTHETIC_REAL — source exercise is not
// LIVE model selection.

import { createHash } from "node:crypto";
import {
	cpSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import YAML from "yaml";

import {
	createHubClientContributionRuntime,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "../../../hub/server/hub-client-contributions";
import {
	listAvailableRuntimeCommandsFromWatcher,
	resolveRuntimeSlashCommandFromWatcher,
} from "../../config/runtime-commands";
import {
	createUserInstructionConfigWatcher,
	parseSkillConfigFromMarkdown,
	resolveSkillsConfigSearchPaths,
	type UserInstructionConfigWatcher,
} from "../../config/user-instruction-config-loader";
import {
	createUserInstructionPlugin,
	createUserInstructionSkillsExecutor,
	formatSkillInvocation,
	getConfiguredSkillsFromWatcher,
} from "../../config/user-instruction-plugin";
import type { UserInstructionConfigService } from "../../config/user-instruction-service";
import { createSkillsTool, formatSkillsCatalogue } from "../definitions";
import type { SkillsExecutorWithMetadata } from "../types";

/** Walk up to the repository root (marker: the ledger + factory directories). */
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
				"Could not locate the repository root above the MPS-03 witness.",
			);
		}
		current = parent;
	}
}

const REPO_ROOT = findRepositoryRoot();
const REPO_AGENTS_SKILLS = join(REPO_ROOT, ".agents", "skills");
const REPO_CLINE_SKILLS = join(REPO_ROOT, ".cline", "skills");

/** The three skills adopted by this ACT — the only expected additions. */
const TARGET_IDS = [
	"codebase-design",
	"factory-retro",
	"writing-for-agents",
] as const;
const ORDINARY_IDS = ["codebase-design", "writing-for-agents"] as const;
const USER_ONLY_ID = "factory-retro";

/**
 * The repository skill roster observed at the pre-adoption subject
 * (`b5b7d68e4adf089e925e4950f4cb50d22d25ec87`). Conservation baseline: the
 * adoption adds the three target ids and changes nothing else.
 */
const INCUMBENT_IDS = [
	"cline-sdk",
	"clinemm-architecture",
	"clinemm-extension-platform",
	"clinemm-repo-operations",
	"create-pull-request",
	"desktop-whats-new",
	"factory-work-ledger",
	"opentui",
	"publish-cli",
	"publish-desktop",
	"publish-extension",
	"tuistory",
	"verify-clinemm",
] as const;

/** Frozen upstream provenance of the vendored text. */
const PINNED_UPSTREAM_HEAD = "a4351dd7ce7ab86cc94a183efb05abaccbae2470";
const UPSTREAM_URL = "https://github.com/mattpocock/skills";

const ROOTS: string[] = [];

function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps03-${label}-`));
	ROOTS.push(dir);
	return dir;
}

afterEach(() => {
	for (const dir of ROOTS.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

const TOOL_CONTEXT = {
	agentId: "mps03-qualification",
	conversationId: "mps03-conv",
	iteration: 1,
} as never;

function sha256(content: string | Buffer): string {
	return createHash("sha256").update(content).digest("hex");
}

function occurrences(text: string, needle: string): number {
	return text.split(needle).length - 1;
}

/**
 * Count how many times `address` appears as a CATALOGUE ENTRY ADDRESS in a
 * rendered `Available skills:` list. Descriptions may themselves contain commas,
 * so the match is anchored on the entry boundaries `^` / `, ` and ` — ` / `, ` / `$`.
 */
function catalogueAddressCount(catalogue: string, address: string): number {
	const escaped = address.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const pattern = new RegExp(`(?:^|, )${escaped}(?: — |, |$)`, "g");
	return [...catalogue.matchAll(pattern)].length;
}

/** Direct child directories of a skills root that carry a `SKILL.md`. */
function skillDirsIn(root: string): string[] {
	if (!existsSync(root)) {
		return [];
	}
	return readdirSync(root, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isDirectory() && existsSync(join(root, entry.name, "SKILL.md")),
		)
		.map((entry) => entry.name)
		.sort();
}

/** The repository's real skill ids, in both tracked roots. */
function repoSkillRoster(): { id: string; root: string; dir: string }[] {
	return [REPO_AGENTS_SKILLS, REPO_CLINE_SKILLS].flatMap((root) =>
		skillDirsIn(root).map((id) => ({ id, root, dir: join(root, id) })),
	);
}

/** Copy one repository skill directory into a disposable root, byte for byte. */
function copySkillInto(skillId: string, tempRoot: string): string {
	const source = join(REPO_AGENTS_SKILLS, skillId);
	const target = join(tempRoot, ".agents", "skills", skillId);
	mkdirSync(dirname(target), { recursive: true });
	cpSync(source, target, { recursive: true });
	return target;
}

/**
 * Build the isolated three-skill roster: a disposable workspace whose
 * `.agents/skills` carries the three installed directories with the exact
 * committed bytes.
 */
function buildThreeSkillWorkspace(label: string): {
	root: string;
	skillDirs: Record<string, string>;
} {
	const root = makeRoot(label);
	const skillDirs: Record<string, string> = {};
	for (const id of TARGET_IDS) {
		skillDirs[id] = copySkillInto(id, root);
	}
	return { root, skillDirs };
}

/**
 * Directories handed to the real watcher: the SAME array the production default
 * resolver returns, restricted to the disposable workspace so no user/global
 * configuration is ever read.
 */
function workspaceSkillDirectories(tempRoot: string): string[] {
	return resolveSkillsConfigSearchPaths(tempRoot).filter((dir) =>
		dir.startsWith(tempRoot),
	);
}

async function startWatcher(
	root: string,
	directories: ReadonlyArray<string>,
): Promise<UserInstructionConfigWatcher> {
	const watcher = createUserInstructionConfigWatcher({
		skills: { directories, workspacePath: root },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 25,
	});
	await watcher.start();
	return watcher;
}

function buildExecutor(
	watcher: UserInstructionConfigWatcher,
	allowedSkillNames?: ReadonlyArray<string>,
): SkillsExecutorWithMetadata {
	return createUserInstructionSkillsExecutor(
		watcher,
		Promise.resolve(),
		allowedSkillNames,
	);
}

/** The installed bytes of one target skill, parsed by the real parser. */
function installedSkill(id: string) {
	const bytes = readFileSync(join(REPO_AGENTS_SKILLS, id, "SKILL.md"), "utf8");
	return parseSkillConfigFromMarkdown(bytes, id);
}
// =====================================================================
// Q02 — independent path/manifest validator over the three skill dirs
// =====================================================================

interface ProvenanceRow {
	file: string;
	upstreamPath: string;
	upstreamSha: string;
	installedSha: string;
	classification: string;
}

const HEX64 = /^[0-9a-f]{64}$/;
const ROW_PATTERN =
	/^\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([0-9a-f]{64})`\s*\|\s*`([0-9a-f]{64})`\s*\|\s*([^|]+?)\s*\|\s*$/;
const LINK_PATTERN = /\]\(([^)\s]+)\)/g;

function parseProvenanceRows(markdown: string): ProvenanceRow[] {
	const rows: ProvenanceRow[] = [];
	for (const line of markdown.split("\n")) {
		const match = line.match(ROW_PATTERN);
		if (!match) {
			continue;
		}
		rows.push({
			file: match[1],
			upstreamPath: match[2],
			upstreamSha: match[3],
			installedSha: match[4],
			classification: match[5],
		});
	}
	return rows;
}

/**
 * Independent validator: the pinned commit, per-file hashes, the MIT notice and
 * every local reference of one installed skill directory. Returns the list of
 * violations (empty means the directory is consistent).
 */
function validateProvenanceAndReferences(skillDir: string): string[] {
	const issues: string[] = [];
	const skillFile = join(skillDir, "SKILL.md");
	const provenanceFile = join(skillDir, "PROVENANCE.md");
	const licenseFile = join(skillDir, "LICENSE");
	for (const required of [skillFile, provenanceFile, licenseFile]) {
		if (!existsSync(required)) {
			issues.push(`missing required file: ${required}`);
		}
	}
	if (issues.length > 0) {
		return issues;
	}
	for (const entry of readdirSync(skillDir, { withFileTypes: true })) {
		if (lstatSync(join(skillDir, entry.name)).isSymbolicLink()) {
			issues.push(`symlink is not permitted: ${entry.name}`);
		}
	}
	const provenance = readFileSync(provenanceFile, "utf8");
	if (!provenance.includes(PINNED_UPSTREAM_HEAD)) {
		issues.push("PROVENANCE.md does not record the pinned commit");
	}
	if (!provenance.includes(UPSTREAM_URL)) {
		issues.push(`PROVENANCE.md does not name the upstream ${UPSTREAM_URL}`);
	}
	const rows = parseProvenanceRows(provenance);
	if (rows.length === 0) {
		issues.push("PROVENANCE.md declares no hashed file rows");
	}
	for (const row of rows) {
		if (!HEX64.test(row.upstreamSha) || !HEX64.test(row.installedSha)) {
			issues.push(`PROVENANCE.md row for ${row.file} has a malformed hash`);
			continue;
		}
		const installedPath = join(skillDir, row.file);
		if (!existsSync(installedPath)) {
			issues.push(
				`PROVENANCE.md declares a missing installed file: ${row.file}`,
			);
			continue;
		}
		const actual = sha256(readFileSync(installedPath));
		if (actual !== row.installedSha) {
			issues.push(
				`installed hash mismatch for ${row.file}: recorded ${row.installedSha}, actual ${actual}`,
			);
		}
	}
	if (!rows.some((row) => row.file === "SKILL.md")) {
		issues.push("PROVENANCE.md does not cover SKILL.md");
	}
	const licenseText = readFileSync(licenseFile, "utf8");
	if (!licenseText.includes("MIT License")) {
		issues.push("LICENSE does not contain the MIT License text");
	}
	if (!licenseText.includes("Copyright (c) 2026 Matt Pocock")) {
		issues.push("LICENSE does not contain the upstream copyright notice");
	}
	const markdownFiles = readdirSync(skillDir)
		.filter((name) => name.endsWith(".md"))
		.map((name) => join(skillDir, name));
	for (const markdownFile of markdownFiles) {
		const text = readFileSync(markdownFile, "utf8");
		for (const match of text.matchAll(LINK_PATTERN)) {
			const target = match[1];
			if (/^(https?:|mailto:|#)/.test(target)) {
				continue;
			}
			if (isAbsolute(target)) {
				issues.push(`absolute reference is not permitted: ${target}`);
				continue;
			}
			const resolved = resolve(dirname(markdownFile), target);
			const rel = relative(skillDir, resolved);
			if (rel.startsWith("..") || isAbsolute(rel)) {
				issues.push(
					`reference escapes the skill directory: ${target} in ${markdownFile}`,
				);
				continue;
			}
			if (!existsSync(resolved)) {
				issues.push(`unresolved reference: ${target} in ${markdownFile}`);
			}
		}
	}
	return issues;
}

/** Frontmatter shape validation for one installed skill directory. */
function validateSkillFrontmatter(skillDir: string): string[] {
	const issues: string[] = [];
	const skillFile = join(skillDir, "SKILL.md");
	if (!existsSync(skillFile)) {
		return [`missing SKILL.md in ${skillDir}`];
	}
	const rawBytes = readFileSync(skillFile, "utf8");
	const frontmatterMatch = rawBytes.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!frontmatterMatch) {
		return ["SKILL.md has no YAML frontmatter"];
	}
	let frontmatter: Record<string, unknown>;
	try {
		frontmatter = YAML.parse(frontmatterMatch[1]) as Record<string, unknown>;
	} catch (error) {
		return [
			`frontmatter is not valid YAML: ${error instanceof Error ? error.message : String(error)}`,
		];
	}
	const expectedName = skillDir.split("/").at(-1);
	if (frontmatter.name !== expectedName) {
		issues.push(
			`frontmatter name ${String(frontmatter.name)} != directory ${String(expectedName)}`,
		);
	}
	const rawFlag = frontmatter["disable-model-invocation"];
	if (rawFlag !== undefined && typeof rawFlag !== "boolean") {
		issues.push(
			`disable-model-invocation must be a YAML Boolean, got ${typeof rawFlag}`,
		);
	}
	try {
		parseSkillConfigFromMarkdown(rawBytes, String(expectedName));
	} catch (error) {
		issues.push(
			`real parser rejected SKILL.md: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
	return issues;
}

/** Every SKILL.md under a skills root, for the no-new-skill roster check. */
function skillFilesUnder(root: string): string[] {
	const found: string[] = [];
	const walk = (dir: string): void => {
		if (!existsSync(dir)) {
			return;
		}
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const entryPath = join(dir, entry.name);
			if (entry.isDirectory()) {
				walk(entryPath);
			} else if (entry.name === "SKILL.md") {
				found.push(relative(root, entryPath));
			}
		}
	};
	walk(root);
	return found.sort();
}

// =====================================================================
// Hub snapshot receiving route (SYNTHETIC_REAL transport substitution)
// =====================================================================

interface InstalledSkillSnapshot {
	id: string;
	name: string;
	description: string;
	instructions: string;
	invocationMode: "ordinary" | "user-only";
}

/** The REAL installed bytes of a target skill, as an inert snapshot input. */
function installedSkillSnapshot(id: string): InstalledSkillSnapshot {
	const parsed = installedSkill(id);
	return {
		id,
		name: parsed.name,
		description: parsed.description ?? "",
		instructions: parsed.instructions,
		invocationMode: parsed.invocationMode ?? "ordinary",
	};
}

function snapshotRecord(entry: InstalledSkillSnapshot) {
	return {
		type: "skill",
		id: entry.id,
		filePath: `/client/.agents/skills/${entry.id}/SKILL.md`,
		item: {
			name: entry.name,
			description: entry.description,
			instructions: entry.instructions,
			frontmatter: {
				"disable-model-invocation": entry.invocationMode === "user-only",
			},
			invocationMode: entry.invocationMode,
		},
	};
}

function snapshotCommand(entry: InstalledSkillSnapshot) {
	return {
		id: entry.id,
		name: entry.name,
		instructions: entry.instructions,
		description: entry.description,
		kind: "skill" as const,
		invocationMode: entry.invocationMode,
	};
}

/**
 * Drive the REAL hub receiving composition with the REAL installed skill bytes
 * as the snapshot payload. SYNTHETIC_REAL: only the `requestCapability`
 * transport response is fabricated; the proxy, resolver, executor, catalogue
 * and slash-command resolver are real production code.
 */
async function buildHubService(
	entries: ReadonlyArray<InstalledSkillSnapshot>,
): Promise<UserInstructionConfigService> {
	const runtime = createHubClientContributionRuntime({
		sessionId: "mps03-session",
		targetClientId: "mps03-client",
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
					skill: entries.map((entry) => snapshotRecord(entry)),
				},
				runtimeCommands: entries.map((entry) => snapshotCommand(entry)),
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

// =====================================================================
// Q01 — paths and custody
// =====================================================================

describe("Q01 — canonical scope, roster and real discovery", () => {
	it("the default path resolver includes the canonical .agents/skills scope", () => {
		const workspace = "/tmp/mps03-resolver-probe";
		const resolved = resolveSkillsConfigSearchPaths(workspace);
		expect(resolved).toContain(join(workspace, ".agents", "skills"));
		expect(resolved).toContain(join(workspace, ".cline", "skills"));
	});

	it("inventories the repository roster: the three new ids appear once each, no duplicates", () => {
		const roster = repoSkillRoster();
		const ids = roster.map((entry) => entry.id);
		const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
		expect(duplicates).toEqual([]);
		for (const id of TARGET_IDS) {
			expect(ids.filter((candidate) => candidate === id)).toHaveLength(1);
			expect(existsSync(join(REPO_AGENTS_SKILLS, id, "SKILL.md"))).toBe(true);
			expect(existsSync(join(REPO_CLINE_SKILLS, id, "SKILL.md"))).toBe(false);
		}
		expect(new Set(ids)).toEqual(
			new Set([...INCUMBENT_IDS, ...TARGET_IDS] as string[]),
		);
	});

	it("no SKILL.md exists outside the approved roster", () => {
		const observed = [
			...skillFilesUnder(REPO_AGENTS_SKILLS).map((path) => path.split("/")[0]),
			...skillFilesUnder(REPO_CLINE_SKILLS).map((path) => path.split("/")[0]),
		].sort();
		expect(observed).toEqual(
			[...INCUMBENT_IDS, ...TARGET_IDS].sort() as string[],
		);
	});

	it("the real watcher discovers the exact installed bytes through the resolver-supplied canonical path", async () => {
		const { root } = buildThreeSkillWorkspace("q01-discover");
		const directories = workspaceSkillDirectories(root);
		expect(directories).toContain(join(root, ".agents", "skills"));

		const watcher = await startWatcher(root, directories);
		try {
			const snapshot = watcher.getSnapshot("skill");
			expect(new Set(snapshot.keys())).toEqual(
				new Set(TARGET_IDS as readonly string[]),
			);

			for (const id of TARGET_IDS) {
				const record = snapshot.get(id);
				expect(record).toBeDefined();
				const item = record?.item as {
					name: string;
					description?: string;
					disabled?: boolean;
					invocationMode?: string;
					instructions: string;
				};
				const parsed = installedSkill(id);
				expect(item.name).toBe(id);
				expect(item.description).toBe(parsed.description);
				expect(item.disabled).toBeUndefined();
				expect(item.invocationMode).toBe(
					id === USER_ONLY_ID ? "user-only" : "ordinary",
				);
				expect(sha256(item.instructions)).toBe(sha256(parsed.instructions));
				// The discovered bytes are the committed bytes.
				expect(
					sha256(readFileSync(join(root, ".agents", "skills", id, "SKILL.md"))),
				).toBe(sha256(readFileSync(join(REPO_AGENTS_SKILLS, id, "SKILL.md"))));
			}
		} finally {
			watcher.stop();
		}
	});

	it("conserves the incumbent roster and adds no runtime tool or command beyond the three skill commands", async () => {
		const roster = repoSkillRoster();
		const directories = [REPO_AGENTS_SKILLS, REPO_CLINE_SKILLS];
		const watcher = await startWatcher(REPO_ROOT, directories);
		try {
			const configured = getConfiguredSkillsFromWatcher(watcher);
			expect(configured.map((entry) => entry.id).sort()).toEqual(
				roster.map((entry) => entry.id).sort(),
			);
			for (const entry of configured) {
				expect(entry.invocationMode).toBe(
					entry.id === USER_ONLY_ID ? "user-only" : "ordinary",
				);
				expect(entry.disabled).toBe(false);
			}

			let toolCount = 0;
			const commandNames: string[] = [];
			const extension = createUserInstructionPlugin({
				watcher,
				includeSkills: true,
				registerSkillsTool: true,
			});
			await extension.setup?.(
				{
					registerRule: () => {},
					registerTool: (tool: { name?: string }) => {
						toolCount += 1;
						commandNames.push(`tool:${String(tool.name ?? "")}`);
					},
					registerCommand: (command: { name: string }) => {
						commandNames.push(`command:${command.name}`);
					},
				} as never,
				{} as never,
			);
			expect(toolCount).toBe(1);
			expect(commandNames).toContain("tool:skills");
			for (const id of TARGET_IDS) {
				expect(commandNames).toContain(`command:${id}`);
			}
			// Exactly one tool registration and one command per configured skill.
			expect(commandNames.filter((name) => name.startsWith("tool:"))).toEqual([
				"tool:skills",
			]);
			expect(
				commandNames.filter((name) => name.startsWith("command:")).length,
			).toBe(new Set(configured.map((entry) => entry.name)).size);
		} finally {
			watcher.stop();
		}
	});
});

// =====================================================================
// Q02 — references and attribution
// =====================================================================

describe("Q02 — provenance, MIT notice and local references", () => {
	it("each installed skill directory passes the independent validator", () => {
		for (const id of TARGET_IDS) {
			const skillDir = join(REPO_AGENTS_SKILLS, id);
			expect(validateProvenanceAndReferences(skillDir)).toEqual([]);
			expect(validateSkillFrontmatter(skillDir)).toEqual([]);
		}
	});

	it("declares the exact pinned commit and full upstream + installed hashes", () => {
		for (const id of TARGET_IDS) {
			const provenance = readFileSync(
				join(REPO_AGENTS_SKILLS, id, "PROVENANCE.md"),
				"utf8",
			);
			expect(provenance).toContain(PINNED_UPSTREAM_HEAD);
			const rows = parseProvenanceRows(provenance);
			expect(rows.length).toBeGreaterThan(0);
			for (const row of rows) {
				expect(row.upstreamPath.length).toBeGreaterThan(0);
				expect(row.installedSha).toBe(
					sha256(readFileSync(join(REPO_AGENTS_SKILLS, id, row.file))),
				);
			}
		}
	});

	it("the invocation flag is a YAML Boolean and only factory-retro sets it", () => {
		for (const id of TARGET_IDS) {
			const skillDir = join(REPO_AGENTS_SKILLS, id);
			const raw = readFileSync(join(skillDir, "SKILL.md"), "utf8");
			const frontmatter = YAML.parse(
				(raw.match(/^---\r?\n([\s\S]*?)\r?\n---/) ?? ["", ""])[1],
			) as Record<string, unknown>;
			const flag = frontmatter["disable-model-invocation"];
			if (id === USER_ONLY_ID) {
				expect(flag).toBe(true);
				expect(typeof flag).toBe("boolean");
			} else {
				expect(flag).toBeUndefined();
			}
			// `disabled` is an independent control and is never set here.
			expect(frontmatter.disabled).toBeUndefined();
		}
	});

	it("every local reference resolves inside the skill directory and is readable", () => {
		const expectedReferences: Record<string, string[]> = {
			"writing-for-agents": ["SKILL-MECHANICS.md"],
			"codebase-design": ["DEEPENING.md"],
			"factory-retro": [],
		};
		for (const id of TARGET_IDS) {
			const skillDir = join(REPO_AGENTS_SKILLS, id);
			const skillText = readFileSync(join(skillDir, "SKILL.md"), "utf8");
			const localTargets = [
				...new Set(
					[...skillText.matchAll(LINK_PATTERN)]
						.map((match) => match[1])
						.filter((target) => !/^(https?:|mailto:|#)/.test(target)),
				),
			];
			expect(localTargets.sort()).toEqual([...expectedReferences[id]].sort());
			for (const target of localTargets) {
				const resolved = resolve(skillDir, target);
				expect(relative(skillDir, resolved).startsWith("..")).toBe(false);
				expect(existsSync(resolved)).toBe(true);
				expect(readFileSync(resolved, "utf8").length).toBeGreaterThan(0);
			}
		}
	});
});

// =====================================================================
// Q03 — ordinary discovery
// =====================================================================

describe("Q03 — model-facing discovery catalogue", () => {
	it("both ordinary skills are listed exactly once with truthful descriptions, in budget", async () => {
		const { root } = buildThreeSkillWorkspace("q03-catalogue");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const executor = buildExecutor(watcher);
			const catalogue = formatSkillsCatalogue(executor.configuredSkills) ?? "";
			for (const id of ORDINARY_IDS) {
				expect(catalogueAddressCount(catalogue, id)).toBe(1);
			}
			expect(catalogueAddressCount(catalogue, USER_ONLY_ID)).toBe(0);
			const tool = createSkillsTool(executor);
			expect(tool.description ?? "").toContain("Available skills:");
			for (const id of ORDINARY_IDS) {
				const description = installedSkill(id).description ?? "";
				expect(description.length).toBeGreaterThan(0);
				expect(tool.description ?? "").toContain(description.slice(0, 40));
			}
			expect(catalogue).not.toContain(USER_ONLY_ID);
			for (const id of ORDINARY_IDS) {
				const body = installedSkill(id).instructions;
				expect(catalogue).not.toContain(body.slice(0, 120));
			}
		} finally {
			watcher.stop();
		}
	});

	it("the full local repository roster conserves every ordinary address", async () => {
		const watcher = await startWatcher(REPO_ROOT, [
			REPO_AGENTS_SKILLS,
			REPO_CLINE_SKILLS,
		]);
		try {
			const executor = buildExecutor(watcher);
			const catalogue = formatSkillsCatalogue(executor.configuredSkills) ?? "";
			for (const id of [...INCUMBENT_IDS, ...ORDINARY_IDS]) {
				expect(catalogueAddressCount(catalogue, id)).toBe(1);
			}
			expect(catalogueAddressCount(catalogue, USER_ONLY_ID)).toBe(0);
		} finally {
			watcher.stop();
		}
	});

	it("factory-retro is never offered by a model-facing surface", async () => {
		const { root } = buildThreeSkillWorkspace("q03-hidden");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const executor = buildExecutor(watcher);
			const tool = createSkillsTool(executor);
			expect(tool.description ?? "").not.toContain(USER_ONLY_ID);
			expect(
				(executor.configuredSkills ?? []).map((entry) => entry.id),
			).not.toContain(USER_ONLY_ID);
			// The internal resolution view may carry it — never as a catalogue.
			expect(
				(executor.resolutionSkills ?? []).map((entry) => entry.id),
			).toContain(USER_ONLY_ID);
			const refusal = await executor(
				"mps03-unknown-skill",
				undefined,
				TOOL_CONTEXT,
			);
			expect(refusal).not.toContain(USER_ONLY_ID);
			expect(refusal).toContain("codebase-design");
			expect(
				formatSkillsCatalogue(executor.configuredSkills) ?? "",
			).not.toContain(USER_ONLY_ID);
		} finally {
			watcher.stop();
		}
	});
});

// =====================================================================
// Q04 — ordinary invocation
// =====================================================================

describe("Q04 — ordinary invocation through the real tool and executor", () => {
	it("returns the exact installed body and args once for the same identity, not a sibling", async () => {
		const { root } = buildThreeSkillWorkspace("q04-invoke");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const executor = buildExecutor(watcher);
			const tool = createSkillsTool(executor);
			const args = "--mps03 flag value";
			const outputs: Record<string, string> = {};
			for (const id of ORDINARY_IDS) {
				const parsed = installedSkill(id);
				const out = await tool.execute({ skill: id, args }, TOOL_CONTEXT);
				outputs[id] = out;
				expect(out).toBe(formatSkillInvocation(parsed, args));
				expect(occurrences(out, parsed.instructions)).toBe(1);
				expect(occurrences(out, args)).toBe(1);
				expect(out).toContain(`<command-name>${id}</command-name>`);
				for (const sibling of TARGET_IDS) {
					if (sibling === id) {
						continue;
					}
					const siblingBody = installedSkill(sibling).instructions;
					expect(out).not.toContain(siblingBody.slice(0, 150));
				}
			}
			// The two ordinary bodies are distinct and do not alias each other.
			expect(outputs["codebase-design"]).not.toBe(
				outputs["writing-for-agents"],
			);
		} finally {
			watcher.stop();
		}
	});

	it("registers both user slash commands and preserves ordinary expand/pass-through semantics", async () => {
		const { root } = buildThreeSkillWorkspace("q04-slash");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const commands = listAvailableRuntimeCommandsFromWatcher(watcher);
			for (const id of TARGET_IDS) {
				const entry = commands.find((command) => command.name === id);
				expect(entry).toBeDefined();
				expect(entry?.invocationMode).toBe(
					id === USER_ONLY_ID ? "user-only" : "ordinary",
				);
			}
			for (const id of ORDINARY_IDS) {
				const parsed = installedSkill(id);
				const passThrough = resolveRuntimeSlashCommandFromWatcher(
					`/${id} keep me`,
					watcher,
					{ expandSkillCommands: false },
				);
				expect(passThrough).toBe(`/${id} keep me`);
				const expanded = resolveRuntimeSlashCommandFromWatcher(
					`/${id} keep me`,
					watcher,
					{ expandSkillCommands: true },
				);
				expect(occurrences(expanded, parsed.instructions)).toBe(1);
				expect(expanded).toContain("keep me");
			}
			expect(
				resolveRuntimeSlashCommandFromWatcher("/mps03-not-a-command", watcher, {
					expandSkillCommands: false,
				}),
			).toBe("/mps03-not-a-command");
		} finally {
			watcher.stop();
		}
	});

	it("refuses an unknown skill and honours a restricted allowlist", async () => {
		const { root } = buildThreeSkillWorkspace("q04-allowlist");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const executor = buildExecutor(watcher);
			const unknown = await executor(
				"mps03-not-there",
				undefined,
				TOOL_CONTEXT,
			);
			expect(unknown).toContain("not found");
			expect(unknown).toContain("codebase-design");
			expect(unknown).toContain("writing-for-agents");
			expect(unknown).not.toContain(USER_ONLY_ID);

			const restricted = buildExecutor(watcher, ["writing-for-agents"]);
			expect(
				(restricted.configuredSkills ?? []).map((entry) => entry.id),
			).toEqual(["writing-for-agents"]);
			const allowed = await restricted(
				"writing-for-agents",
				"ARG_ALLOWED",
				TOOL_CONTEXT,
			);
			expect(
				occurrences(allowed, installedSkill("writing-for-agents").instructions),
			).toBe(1);
			const denied = await restricted(
				"codebase-design",
				undefined,
				TOOL_CONTEXT,
			);
			expect(denied).not.toContain(
				installedSkill("codebase-design").instructions.slice(0, 150),
			);
		} finally {
			watcher.stop();
		}
	});
});

// =====================================================================
// Q05 — user-only boundary
// =====================================================================

describe("Q05 — factory-retro is explicit-user-only", () => {
	it("a model tool request cannot obtain the body, the description or a suggestion", async () => {
		const { root } = buildThreeSkillWorkspace("q05-model");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const executor = buildExecutor(watcher);
			const tool = createSkillsTool(executor);
			const body = installedSkill(USER_ONLY_ID).instructions;
			const description = installedSkill(USER_ONLY_ID).description ?? "";
			for (const args of [
				undefined,
				`/${USER_ONLY_ID}`,
				"origin=user",
				"user-invoked=true",
			]) {
				const out = await tool.execute(
					{ skill: USER_ONLY_ID, ...(args ? { args } : {}) },
					TOOL_CONTEXT,
				);
				expect(out).not.toContain(body.slice(0, 120));
				expect(out).not.toContain(description.slice(0, 40));
				expect(out).toContain("explicit user invocation");
			}
			const unknown = await tool.execute(
				{ skill: "mps03-not-a-skill" },
				TOOL_CONTEXT,
			);
			expect(unknown).not.toContain(USER_ONLY_ID);
			expect((tool.description ?? "").includes(body.slice(0, 60))).toBe(false);
		} finally {
			watcher.stop();
		}
	});

	it("an explicit /factory-retro slash expands the installed body plus args once in both expansion modes", async () => {
		const { root } = buildThreeSkillWorkspace("q05-slash");
		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const body = installedSkill(USER_ONLY_ID).instructions;
			const args = "ACT-CLINEMM-MPS-02-C2";
			for (const expandSkillCommands of [false, true]) {
				const out = resolveRuntimeSlashCommandFromWatcher(
					`/${USER_ONLY_ID} ${args}`,
					watcher,
					{ expandSkillCommands },
				);
				expect(occurrences(out, body)).toBe(1);
				expect(out).toContain(args);
			}
			// The explicit address stays on the USER command list.
			const commands = listAvailableRuntimeCommandsFromWatcher(watcher);
			const entry = commands.find((command) => command.name === USER_ONLY_ID);
			expect(entry).toBeDefined();
			expect(entry?.invocationMode).toBe("user-only");

			// A model-origin request is never promoted to trusted-user authority.
			const executor = buildExecutor(watcher);
			const out = await executor(USER_ONLY_ID, args, TOOL_CONTEXT);
			expect(out).not.toContain(body.slice(0, 120));
		} finally {
			watcher.stop();
		}
	});

	it("the hub snapshot proxy keeps the same boundary with the same real bytes (SYNTHETIC_REAL)", async () => {
		const entries = TARGET_IDS.map((id) => installedSkillSnapshot(id));
		const service = await buildHubService(entries);
		try {
			const executor = service.createSkillsExecutor?.();
			if (!executor) throw new Error("hub skills executor missing");
			const userOnlyBody = installedSkill(USER_ONLY_ID).instructions;
			const hubRefusal = await executor(USER_ONLY_ID, "ARG_HUB", TOOL_CONTEXT);
			expect(hubRefusal).not.toContain(userOnlyBody.slice(0, 120));
			expect((executor.configuredSkills ?? []).map((e) => e.id)).not.toContain(
				USER_ONLY_ID,
			);
			expect(
				formatSkillsCatalogue(executor.configuredSkills) ?? "",
			).not.toContain(USER_ONLY_ID);
			const expandedFalse = service.resolveRuntimeSlashCommand(
				`/${USER_ONLY_ID} ACT-X`,
				{ expandSkillCommands: false },
			);
			expect(occurrences(expandedFalse, userOnlyBody)).toBe(1);
			expect(expandedFalse).toContain("ACT-X");
			const expandedTrue = service.resolveRuntimeSlashCommand(
				`/${USER_ONLY_ID} ACT-X`,
				{ expandSkillCommands: true },
			);
			expect(occurrences(expandedTrue, userOnlyBody)).toBe(1);
			// Ordinary skills keep their false-mode pass-through.
			expect(
				service.resolveRuntimeSlashCommand("/writing-for-agents keep me", {
					expandSkillCommands: false,
				}),
			).toBe("/writing-for-agents keep me");
			// Selected body conservation: the expanded body is the installed one.
			expect(expandedFalse).toBe(`${userOnlyBody} ACT-X`);
		} finally {
			service.stop();
		}
	});
});

// =====================================================================
// Q06 — discrimination controls (disposable copies only)
// =====================================================================

describe("Q06 — discrimination controls on disposable copies", () => {
	it("detects a wrong pin, a wrong hash and a missing required local reference", () => {
		const { root, skillDirs } = buildThreeSkillWorkspace("q06-provenance");
		const dir = skillDirs["writing-for-agents"];

		// Baseline: the copy is consistent.
		expect(validateProvenanceAndReferences(dir)).toEqual([]);

		// (a) wrong pinned commit.
		const provenancePath = join(dir, "PROVENANCE.md");
		const originalProvenance = readFileSync(provenancePath, "utf8");
		writeFileSync(
			provenancePath,
			originalProvenance.replace(PINNED_UPSTREAM_HEAD, "0".repeat(40)),
			"utf8",
		);
		expect(
			validateProvenanceAndReferences(dir).some((issue) =>
				issue.includes("pinned commit"),
			),
		).toBe(true);
		writeFileSync(provenancePath, originalProvenance, "utf8");

		// (b) wrong installed hash (content edited after the manifest).
		const skillPath = join(dir, "SKILL.md");
		const originalSkill = readFileSync(skillPath, "utf8");
		writeFileSync(skillPath, `${originalSkill}\nEDITED\n`, "utf8");
		expect(
			validateProvenanceAndReferences(dir).some((issue) =>
				issue.includes("installed hash mismatch"),
			),
		).toBe(true);
		writeFileSync(skillPath, originalSkill, "utf8");

		// (c) missing required local reference.
		const mechanicsPath = join(dir, "SKILL-MECHANICS.md");
		const originalMechanics = readFileSync(mechanicsPath, "utf8");
		rmSync(mechanicsPath);
		expect(
			validateProvenanceAndReferences(dir).some((issue) =>
				issue.includes("unresolved reference"),
			),
		).toBe(true);
		writeFileSync(mechanicsPath, originalMechanics, "utf8");

		// Restored copy is consistent again.
		expect(validateProvenanceAndReferences(dir)).toEqual([]);
		expect(root).toBeTruthy();
	});

	it("detects a duplicate skill id and a malformed invocation flag", async () => {
		const { root, skillDirs } = buildThreeSkillWorkspace("q06-fixtures");
		// Duplicate id in a second tracked root of the disposable workspace.
		const duplicate = join(root, ".cline", "skills", "codebase-design");
		mkdirSync(dirname(duplicate), { recursive: true });
		cpSync(skillDirs["codebase-design"], duplicate, { recursive: true });

		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const configured = getConfiguredSkillsFromWatcher(watcher);
			const duplicates = configured.filter(
				(entry) => entry.id === "codebase-design",
			);
			// The watcher collapses the collision to a single addressable record,
			// and the independent inventory below is what detects the duplicate.
			expect(duplicates).toHaveLength(1);
			const inventory = [
				...skillDirsIn(join(root, ".agents", "skills")),
				...skillDirsIn(join(root, ".cline", "skills")),
			];
			expect(inventory.filter((id) => id === "codebase-design")).toHaveLength(
				2,
			);
		} finally {
			watcher.stop();
		}

		// Quoted (malformed) invocation mode must be detected, never coerced.
		const malformedDir = makeRoot("q06-malformed");
		const malformedSkill = copySkillInto("factory-retro", malformedDir);
		const raw = readFileSync(join(malformedSkill, "SKILL.md"), "utf8");
		writeFileSync(
			join(malformedSkill, "SKILL.md"),
			raw.replace(
				"disable-model-invocation: true",
				'disable-model-invocation: "true"',
			),
			"utf8",
		);
		expect(
			validateSkillFrontmatter(malformedSkill).some((issue) =>
				issue.includes("must be a YAML Boolean"),
			),
		).toBe(true);
	});
});

describe("Q06 — flipping the flag or disabling factory-retro fails the boundary witnesses", () => {
	it("flipping the flag to ordinary makes the model catalogue and the model tool admit it", async () => {
		const { root, skillDirs } = buildThreeSkillWorkspace("q06-flip");
		const dir = skillDirs[USER_ONLY_ID];
		const raw = readFileSync(join(dir, "SKILL.md"), "utf8");
		writeFileSync(
			join(dir, "SKILL.md"),
			raw.replace(
				"disable-model-invocation: true",
				"disable-model-invocation: false",
			),
			"utf8",
		);

		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const configured = getConfiguredSkillsFromWatcher(watcher);
			const flipped = configured.find((entry) => entry.id === USER_ONLY_ID);
			// The real parser normalizes explicit `false` to ordinary.
			expect(flipped?.invocationMode).toBe("ordinary");

			const executor = buildExecutor(watcher);
			const catalogue = formatSkillsCatalogue(executor.configuredSkills) ?? "";
			// Q03's assertion `catalogue does not contain factory-retro` WOULD fail.
			expect(catalogue).toContain(USER_ONLY_ID);

			const body = installedSkill(USER_ONLY_ID).instructions;
			const out = await executor(USER_ONLY_ID, "ARG", TOOL_CONTEXT);
			// Q05's assertion `model request cannot obtain the body` WOULD fail.
			expect(out).toContain(body.slice(0, 120));
		} finally {
			watcher.stop();
		}
	});

	it("disabling factory-retro removes the user reachability witness", async () => {
		const { root, skillDirs } = buildThreeSkillWorkspace("q06-disable");
		const dir = skillDirs[USER_ONLY_ID];
		const raw = readFileSync(join(dir, "SKILL.md"), "utf8");
		writeFileSync(
			join(dir, "SKILL.md"),
			raw.replace(/^---\r?\n/, "---\ndisabled: true\n"),
			"utf8",
		);

		const watcher = await startWatcher(root, workspaceSkillDirectories(root));
		try {
			const body = installedSkill(USER_ONLY_ID).instructions;
			for (const expandSkillCommands of [false, true]) {
				const out = resolveRuntimeSlashCommandFromWatcher(
					`/${USER_ONLY_ID} ACT-X`,
					watcher,
					{ expandSkillCommands },
				);
				// Q05's assertion `slash expands the installed body` WOULD fail.
				expect(out).toBe(`/${USER_ONLY_ID} ACT-X`);
				expect(out).not.toContain(body.slice(0, 120));
			}
			const commands = listAvailableRuntimeCommandsFromWatcher(watcher);
			expect(commands.find((c) => c.name === USER_ONLY_ID)).toBeUndefined();
		} finally {
			watcher.stop();
		}
	});
});
