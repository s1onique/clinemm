import type { AgentExtension, AgentTool } from "@cline/shared";
import { loadRulesForSystemPromptFromWatcher } from "../../runtime/safety/rules";
import {
	createSkillsTool,
	type SkillsExecutor,
	type SkillsExecutorWithMetadata,
} from "../tools";
import { listAvailableRuntimeCommandsFromWatcher } from "./runtime-commands";
import {
	isSkillModelAdmissible,
	isUserOnlySkillInvocation,
	type SkillInvocationMode,
} from "./skill-invocation-mode";
import type {
	SkillConfig,
	UserInstructionConfigWatcher,
} from "./user-instruction-config-loader";
import {
	listRuleDocumentsFromWatcher,
	observeRuleSelectionFromWatcher,
} from "./instruction-document-provenance";

type SkillsExecutorMetadataItem = {
	id: string;
	name: string;
	description?: string;
	disabled: boolean;
	/** ACT-CLINEMM-MPS-02: normalized portable invocation mode. */
	invocationMode?: SkillInvocationMode;
};

type ConfiguredSkill = SkillsExecutorMetadataItem & {
	skill: SkillConfig;
};

function escapeXmlText(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;");
}

export function formatSkillInvocation(
	skill: Pick<SkillConfig, "name" | "description" | "instructions" | "source">,
	args?: string,
): string {
	const trimmedArgs = args?.trim();
	const argsTag = trimmedArgs
		? `\n<command-args>${trimmedArgs}</command-args>`
		: "";
	const skillRoot =
		skill.source?.type === "agent-plugin"
			? `\n<skill-root>${escapeXmlText(skill.source.skillRoot)}</skill-root>`
			: "";
	const description = skill.description?.trim()
		? `Description: ${skill.description.trim()}\n\n`
		: "";

	return `<command-name>${skill.name}</command-name>${argsTag}${skillRoot}\n<command-instructions>\n${description}${skill.instructions}\n</command-instructions>`;
}

export interface CreateUserInstructionPluginOptions {
	watcher: UserInstructionConfigWatcher;
	watcherReady?: Promise<void>;
	includeRules?: boolean;
	includeSkills?: boolean;
	includeWorkflows?: boolean;
	registerSkillsTool?: boolean;
	allowedSkillNames?: ReadonlyArray<string>;
	/**
	 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the session's workspace root.
	 *
	 * It is used ONLY to resolve instruction documents to a workspace-RELATIVE
	 * source identity for the composition provenance. It never changes what is
	 * discovered, selected or rendered.
	 */
	workspacePath?: string;
}

function normalizeSkillToken(token: string): string {
	return token.trim().replace(/^\/+/, "").toLowerCase();
}

function toAllowedSkillSet(
	allowedSkillNames?: ReadonlyArray<string>,
): Set<string> | undefined {
	if (!allowedSkillNames || allowedSkillNames.length === 0) {
		return undefined;
	}
	const normalized = allowedSkillNames
		.map(normalizeSkillToken)
		.filter((token) => token.length > 0);
	return normalized.length > 0 ? new Set(normalized) : undefined;
}

function isSkillAllowed(
	skillId: string,
	skillName: string,
	allowedSkills?: Set<string>,
): boolean {
	if (!allowedSkills) {
		return true;
	}
	const normalizedId = normalizeSkillToken(skillId);
	const normalizedName = normalizeSkillToken(skillName);
	const bareId = normalizedId.includes(":")
		? (normalizedId.split(":").at(-1) ?? normalizedId)
		: normalizedId;
	const bareName = normalizedName.includes(":")
		? (normalizedName.split(":").at(-1) ?? normalizedName)
		: normalizedName;
	return (
		allowedSkills.has(normalizedId) ||
		allowedSkills.has(normalizedName) ||
		allowedSkills.has(bareId) ||
		allowedSkills.has(bareName)
	);
}

export function getConfiguredSkillsFromWatcher(
	watcher: UserInstructionConfigWatcher,
	allowedSkillNames?: ReadonlyArray<string>,
): ConfiguredSkill[] {
	const allowedSkills = toAllowedSkillSet(allowedSkillNames);
	const snapshot = watcher.getSnapshot("skill");
	return [...snapshot.entries()]
		.map(([id, record]) => {
			const skill = record.item as SkillConfig;
			return {
				id,
				name: skill.name.trim(),
				description: skill.description?.trim(),
				disabled: skill.disabled === true,
				invocationMode: skill.invocationMode,
				skill,
			};
		})
		.filter((skill) => isSkillAllowed(skill.id, skill.name, allowedSkills));
}

function listAvailableSkillNames(
	watcher: UserInstructionConfigWatcher,
	allowedSkillNames?: ReadonlyArray<string>,
): string[] {
	return getConfiguredSkillsFromWatcher(watcher, allowedSkillNames)
		// ACT-CLINEMM-MPS-02: the suggestion list is MODEL-facing, so a
		// disabled OR user-only record is never offered.
		.filter((skill) => isSkillModelAdmissible(skill))
		.map((skill) => skill.name.trim())
		.filter((name) => name.length > 0)
		.sort((a, b) => a.localeCompare(b));
}

/**
 * ACT-CLINEMM-MPS-02-C1: the model-facing CHOICE LIST for an ambiguity.
 *
 * `candidates` is the complete matched set (which decides ambiguity); the
 * offered choices are only the model-admissible ones. When no candidate can be
 * safely offered the suffix is empty — the response stays ambiguous and
 * discloses nothing.
 */
function describeModelChoices(
	candidates: ReadonlyArray<{ id: string; disabled: boolean; invocationMode?: SkillInvocationMode }>,
): string {
	const offered = candidates
		.filter((candidate) => isSkillModelAdmissible(candidate))
		.map((candidate) => candidate.id)
		.sort((left, right) => left.localeCompare(right));
	return offered.length > 0 ? ` Use one of: ${offered.join(", ")}` : "";
}

function resolveSkillRecord(
	watcher: UserInstructionConfigWatcher,
	requestedSkill: string,
	allowedSkillNames?: ReadonlyArray<string>,
): { id: string; skill: SkillConfig } | { error: string } {
	const normalized = normalizeSkillToken(requestedSkill);
	if (!normalized) {
		return { error: "Missing skill name." };
	}

	const configuredSkills = getConfiguredSkillsFromWatcher(
		watcher,
		allowedSkillNames,
	);
	const exact = configuredSkills.find((entry) => entry.id === normalized);
	if (exact) {
		const { skill } = exact;
		if (skill.disabled === true) {
			return {
				error: `Skill "${skill.name}" is configured but disabled.`,
			};
		}
		// ACT-CLINEMM-MPS-02: a user-only skill is refused on the MODEL
		// channel. The refusal returns no body and does not fall through to a
		// same-named record from another source.
		if (isUserOnlySkillInvocation(exact.invocationMode)) {
			return {
				error: `Skill "${skill.name}" is available only through an explicit user invocation.`,
			};
		}
		return { id: exact.id, skill };
	}

	const bareName = normalized.includes(":")
		? (normalized.split(":").at(-1) ?? normalized)
		: normalized;
	const suffixMatches = configuredSkills.filter(({ id }) => {
		if (id === bareName) {
			return true;
		}
		return id.endsWith(`:${bareName}`);
	});
	const enabledSuffixMatches = suffixMatches.filter(
		({ skill }) => skill.disabled !== true,
	);

	if (enabledSuffixMatches.length === 1) {
		const { id, skill } = enabledSuffixMatches[0];
		// ACT-CLINEMM-MPS-02: the bare-name route must NOT redirect a denied
		// user-only identity to a different same-name record.
		if (!isSkillModelAdmissible(enabledSuffixMatches[0])) {
			return {
				error: `Skill "${skill.name}" is available only through an explicit user invocation.`,
			};
		}
		return { id, skill };
	}
	if (enabledSuffixMatches.length > 1) {
		// ACT-CLINEMM-MPS-02-C1: the ambiguity is decided over the COMPLETE
		// candidate set (so filtering never changes the outcome), but the
		// choices OFFERED to the model are only the model-admissible ones. A
		// restricted identity is never emitted as a candidate choice, and the
		// result stays ambiguous — it never silently selects the ordinary
		// alternative.
		return {
			error: `Skill "${requestedSkill}" is ambiguous.${describeModelChoices(enabledSuffixMatches)}`,
		};
	}
	if (suffixMatches.length === 1) {
		const { skill } = suffixMatches[0];
		return {
			error: `Skill "${skill.name}" is configured but disabled.`,
		};
	}
	if (suffixMatches.length > 1) {
		// Every enabled candidate is absent: whatever matched here is disabled
		// and/or restricted, so no model-facing choice may be offered at all.
		return {
			error: `Skill "${requestedSkill}" is ambiguous, and all matches are disabled.`,
		};
	}

	const available = listAvailableSkillNames(watcher, allowedSkillNames);
	return {
		error:
			available.length > 0
				? `Skill "${requestedSkill}" not found. Available skills: ${available.join(", ")}`
				: "No skills are currently available.",
	};
}

export function createUserInstructionSkillsExecutor(
	watcher: UserInstructionConfigWatcher,
	watcherReady: Promise<void> = Promise.resolve(),
	allowedSkillNames?: ReadonlyArray<string>,
): SkillsExecutorWithMetadata {
	const runningSkills = new Set<string>();
	const executor: SkillsExecutorWithMetadata = (async (skillName, args) => {
		await watcherReady;
		const resolved = resolveSkillRecord(watcher, skillName, allowedSkillNames);
		if ("error" in resolved) {
			return resolved.error;
		}

		const { id, skill } = resolved;
		if (runningSkills.has(id)) {
			return `Skill "${skill.name}" is already running.`;
		}

		runningSkills.add(id);
		try {
			return formatSkillInvocation(skill, args);
		} finally {
			runningSkills.delete(id);
		}
	}) as SkillsExecutor;

	Object.defineProperty(executor, "configuredSkills", {
		get: () =>
			getConfiguredSkillsFromWatcher(watcher, allowedSkillNames)
				// ACT-CLINEMM-MPS-02: this metadata projection is what the
				// model-facing skills descriptor is built from. Disabled and
				// user-only records are withheld from it; the raw watcher
				// snapshot and the user command list keep them intact.
				.filter((entry) => !isUserOnlySkillInvocation(entry.invocationMode))
				.map(({ skill: _skill, ...metadata }) => metadata),
		enumerable: true,
		configurable: false,
	});

	// ACT-CLINEMM-MPS-02-C1: the INTERNAL resolution candidate view. A
	// composing executor must resolve the canonical identity and ambiguity over
	// the COMPLETE candidate set before admission is evaluated, otherwise a
	// denied exact identity disappears before precedence and a bare name is
	// redirected to a differently-namespaced ordinary record. This view is
	// never a catalogue, suggestion list or body.
	Object.defineProperty(executor, "resolutionSkills", {
		get: () =>
			getConfiguredSkillsFromWatcher(watcher, allowedSkillNames).map(
				({ skill: _skill, ...metadata }) => metadata,
			),
		enumerable: true,
		configurable: false,
	});
	return executor;
}

export function createUserInstructionPlugin(
	options: CreateUserInstructionPluginOptions,
): AgentExtension {
	const watcherReady = options.watcherReady ?? Promise.resolve();
	const capabilities = [
		options.includeRules ? "rules" : undefined,
		options.registerSkillsTool ? "tools" : undefined,
		options.includeSkills || options.includeWorkflows ? "commands" : undefined,
	].filter((value): value is "rules" | "tools" | "commands" => Boolean(value));

	return {
		name: "cline-user-instructions",
		manifest: {
			capabilities,
		},
		async setup(api) {
			await watcherReady;

			if (options.includeRules) {
				api.registerRule({
					id: "cline-user-instructions:rules",
					source: "user-instruction-watcher",
					// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the ATOMIC
					// contribution. The rendered content and the document
					// provenance are derived from ONE watcher snapshot and ONE
					// enabled-record selection, so the recorded provenance
					// always describes the content that was actually rendered.
					//
					// The separate `content` / `documents` pair below is the
					// LEGACY shape: it is TWO independent observations of the
					// watcher, so it can render revision A and record revision
					// B. It is retained for consumers that read the rule
					// fields directly, but the composition seam resolves the
					// atomic contribution instead.
					contribution: async () => {
						const observation = observeRuleSelectionFromWatcher(
							options.watcher,
							{ workspacePath: options.workspacePath },
						);
						return {
							content: observation.content,
							documents: observation.documents,
							complete: true,
						};
					},
					content: () => loadRulesForSystemPromptFromWatcher(options.watcher),
					// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the ordered
					// contributing instruction documents of this rule.
					//
					// The resolver reads the SAME live watcher snapshot the
					// content renderer reads, so the recorded document list
					// and the rendered rule section always describe the same
					// effective selection, and each document's content digest
					// is a digest of the content ACTUALLY consumed.
					documents: () =>
						listRuleDocumentsFromWatcher(options.watcher, {
							workspacePath: options.workspacePath,
						}),
				});
			}

			if (options.registerSkillsTool) {
				api.registerTool(
					createSkillsTool(
						createUserInstructionSkillsExecutor(
							options.watcher,
							watcherReady,
							options.allowedSkillNames,
						),
					) as AgentTool,
				);
			}

			for (const command of listAvailableRuntimeCommandsFromWatcher(
				options.watcher,
			).filter(
				(command) =>
					(command.kind === "skill" && options.includeSkills) ||
					(command.kind === "workflow" && options.includeWorkflows),
			)) {
				api.registerCommand({
					name: command.name,
					description: command.description,
					handler: (input) => {
						const trimmed = input.trim();
						return trimmed
							? `${command.instructions}\n\n${trimmed}`
							: command.instructions;
					},
				});
			}
		},
	};
}
