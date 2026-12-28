import type { AgentExtension, AgentTool } from "@cline/shared";
import { loadRulesForSystemPromptFromRecords } from "../../runtime/safety/rules";
import { createSkillsTool, type SkillsExecutorWithMetadata } from "../tools";
import {
	type AvailableRuntimeCommand,
	listAvailableRuntimeCommandsFromWatcher,
	normalizeRuntimeCommandName,
	type ResolveRuntimeSlashCommandOptions,
	resolveRuntimeSlashCommandFromWatcher,
} from "./runtime-commands";
import {
	type CreateUserInstructionConfigWatcherOptions,
	createUserInstructionConfigWatcher,
	type RuleConfig,
	type UserInstructionConfig,
	type UserInstructionConfigType,
	type UserInstructionConfigWatcher,
} from "./user-instruction-config-loader";
import {
	isSkillModelAdmissible,
	isUserOnlySkillInvocation,
} from "./skill-invocation-mode";
import {
	type CreateUserInstructionPluginOptions,
	createUserInstructionPlugin,
	createUserInstructionSkillsExecutor,
	getConfiguredSkillsFromWatcher,
	observeDirectCatalogueDiscovery,
	type SkillInvocationObserver,
	skillOccurrenceKey,
} from "./user-instruction-plugin";

export interface UserInstructionConfigRecord<
	TConfig extends UserInstructionConfig = UserInstructionConfig,
> {
	type: UserInstructionConfigType;
	id: string;
	filePath: string;
	item: TConfig;
}

export interface CreateUserInstructionConfigServiceOptions
	extends CreateUserInstructionConfigWatcherOptions {}

export interface UserInstructionConfigService {
	start(): Promise<void>;
	stop(): void;
	refreshType(type: UserInstructionConfigType): Promise<void>;
	listRecords<TConfig extends UserInstructionConfig = UserInstructionConfig>(
		type: UserInstructionConfigType,
	): UserInstructionConfigRecord<TConfig>[];
	listRuntimeCommands(): AvailableRuntimeCommand[];
	resolveRuntimeSlashCommand(
		input: string,
		options?: ResolveRuntimeSlashCommandOptions,
	): string;
	hasConfiguredSkills(allowedSkillNames?: ReadonlyArray<string>): boolean;
	createSkillsExecutor?(
		allowedSkillNames?: ReadonlyArray<string>,
		/**
		 * ACT-CLINEMM-MPS-04-C3 (I1): the OPTIONAL observation sink. It is
		 * accepted by the service only so a composing executor can hand it to
		 * the layer that decides the outcome — it is NEVER stored on the
		 * service, so a shared workspace-scoped service cannot capture a
		 * session observer.
		 */
		observer?: SkillInvocationObserver,
	): SkillsExecutorWithMetadata;
	createExtension(
		options: Omit<
			CreateUserInstructionPluginOptions,
			"watcher" | "watcherReady"
		>,
	): AgentExtension;
}

function normalizeSkillToken(token: string): string {
	return token.trim().replace(/^\/+/, "").toLowerCase();
}

function createCombinedSkillsExecutor(
	services: ReadonlyArray<UserInstructionConfigService>,
	allowedSkillNames?: ReadonlyArray<string>,
	observer?: SkillInvocationObserver,
): SkillsExecutorWithMetadata {
	const executors = services
		.map((service) => service.createSkillsExecutor?.(allowedSkillNames, observer))
		.filter(
			(executor): executor is SkillsExecutorWithMetadata =>
				executor !== undefined,
		);
	const resolveEntries = () =>
		executors.flatMap((executor) =>
			// ACT-CLINEMM-MPS-02-C1: resolve over the COMPLETE candidate view
			// (`resolutionSkills` when the child exposes one) — never over the
			// model-facing projection. Correctness of identity demands that a
			// denied exact identity still takes part in precedence/ambiguity.
			(executor.resolutionSkills ?? executor.configuredSkills ?? []).map(
				(metadata) => ({ metadata, executor }),
			),
		);
	const executor: SkillsExecutorWithMetadata = async (
		skillName,
		args,
		context,
	) => {
		const normalized = normalizeSkillToken(skillName);
		// ACT-CLINEMM-MPS-04-C3 (I1): the composing executor owns the outcome
		// ONLY where the CHILD NEVER RUNS (its own typed refusals). A delegated
		// selection is counted by the child that actually delivered the
		// material, so a call is never counted twice by wrapper + child.
		const occurrenceKey = observer ? skillOccurrenceKey(context) : undefined;
		const recordComposedRefusal = (
			outcome:
				| "failed"
				| "disabled"
				| "denied-user-only"
				| "ambiguous"
				| "not-found",
		): void => {
			if (!observer) return;
			try {
				observer.observedAttempt({
					origin: "model",
					route: "direct",
					attemptId: occurrenceKey,
					outcome,
				});
			} catch {
				// Observational telemetry MUST NOT change the tool outcome.
			}
		};
		if (!normalized) {
			recordComposedRefusal("failed");
			return "Missing skill name.";
		}
		const entries = resolveEntries();
		const exactMatches = entries.filter(
			({ metadata }) => normalizeSkillToken(metadata.id) === normalized,
		);
		const matches =
			exactMatches.length > 0
				? exactMatches
				: entries.filter(({ metadata }) => {
						const id = normalizeSkillToken(metadata.id);
						return (
							normalizeSkillToken(metadata.name) === normalized ||
							id.endsWith(`:${normalized}`)
						);
					});
		// ADMISSION IS EVALUATED AFTER RESOLUTION. The identity was already
		// decided above, so an ineligible match refuses — it never disappears
		// and redirects the request onto a different ordinary record.
		const admissible = matches.filter(({ metadata }) =>
			isSkillModelAdmissible(metadata),
		);
		if (matches.length === 1) {
			const selected = matches[0];
			if (selected.metadata.disabled) {
				recordComposedRefusal("disabled");
				return `Skill "${skillName}" is configured but disabled.`;
			}
			if (isUserOnlySkillInvocation(selected.metadata.invocationMode)) {
				recordComposedRefusal("denied-user-only");
				return `Skill "${skillName}" is available only through an explicit user invocation.`;
			}
			return selected.executor(selected.metadata.id, args, context);
		}
		if (matches.length > 1) {
			// The selection is ambiguous over the complete candidate set. The
			// choices OFFERED are only the model-admissible ones — a restricted
			// identity is never emitted, and the previous ambiguity is never
			// resolved into an ordinary invocation by discarding it.
			const offered = admissible
				.map(({ metadata }) => metadata.id)
				.sort((left, right) => left.localeCompare(right));
			recordComposedRefusal("ambiguous");
			return offered.length > 0
				? `Skill "${skillName}" is ambiguous. Use one of: ${offered.join(", ")}`
				: `Skill "${skillName}" is ambiguous.`;
		}
		const available = entries
			.filter(({ metadata }) => isSkillModelAdmissible(metadata))
			.map(({ metadata }) => metadata.id)
			.sort((left, right) => left.localeCompare(right));
		recordComposedRefusal("not-found");
		return available.length > 0
			? `Skill "${skillName}" not found. Available skills: ${available.join(", ")}`
			: "No skills are currently available.";
	};

	Object.defineProperty(executor, "configuredSkills", {
		get: () => {
			const entries = resolveEntries();
			// ACT-CLINEMM-MPS-05-C1 (R03): guard the telemetry BEFORE any extra
			// projection and REUSE the incumbent already-produced metadata — the
			// same mapped array feeds both the observation and the returned
			// projection, so there is no whole-list telemetry-only map even when
			// the observer is on, and NOTHING telemetry-related runs when it is
			// absent.
			const metadata = entries.map((item) => item.metadata);
			if (observer?.observedDiscovery) {
				observeDirectCatalogueDiscovery(metadata, observer);
			}
			// ACT-CLINEMM-MPS-02-C1: the model-facing projection withholds the
			// restricted identities exactly as the child executors do.
			return metadata.filter(
				(item) => !isUserOnlySkillInvocation(item.invocationMode),
			);
		},
		enumerable: true,
		configurable: false,
	});

	Object.defineProperty(executor, "resolutionSkills", {
		get: () => resolveEntries().map(({ metadata }) => metadata),
		enumerable: true,
		configurable: false,
	});
	return executor;
}

/**
 * Present multiple instruction sources as one extension/tool surface. This is
 * used by the hub to overlay host-local Agent Plugin skills on a client-owned
 * instruction snapshot without moving package discovery into each client.
 */
export function combineUserInstructionConfigServices(
	services: ReadonlyArray<UserInstructionConfigService>,
): UserInstructionConfigService {
	if (services.length === 0) {
		throw new Error("At least one user instruction service is required.");
	}
	if (services.length === 1) {
		return services[0];
	}

	const listRecords = <
		TConfig extends UserInstructionConfig = UserInstructionConfig,
	>(
		type: UserInstructionConfigType,
	): UserInstructionConfigRecord<TConfig>[] => {
		const records = new Map<string, UserInstructionConfigRecord<TConfig>>();
		for (const service of services) {
			for (const record of service.listRecords<TConfig>(type)) {
				if (!records.has(record.id)) {
					records.set(record.id, record);
				}
			}
		}
		return [...records.values()];
	};
	const listRuntimeCommands = (): AvailableRuntimeCommand[] => {
		const commands = new Map<string, AvailableRuntimeCommand>();
		for (const service of services) {
			for (const command of service.listRuntimeCommands()) {
				const normalized = normalizeRuntimeCommandName(command.name);
				if (normalized && !commands.has(normalized)) {
					commands.set(normalized, command);
				}
			}
		}
		return [...commands.values()].sort((left, right) =>
			left.name.localeCompare(right.name),
		);
	};

	return {
		start: async () => {
			await Promise.all(services.map((service) => service.start()));
		},
		stop: () => {
			for (const service of services) {
				service.stop();
			}
		},
		refreshType: async (type) => {
			await Promise.all(services.map((service) => service.refreshType(type)));
		},
		listRecords,
		listRuntimeCommands,
		resolveRuntimeSlashCommand: (input, options) => {
			for (const service of services) {
				const resolved = service.resolveRuntimeSlashCommand(input, options);
				if (resolved !== input) {
					return resolved;
				}
			}
			return input;
		},
		hasConfiguredSkills: (allowedSkillNames) =>
			services.some((service) =>
				service.hasConfiguredSkills(allowedSkillNames),
			),
		createSkillsExecutor: (allowedSkillNames, observer) =>
			createCombinedSkillsExecutor(services, allowedSkillNames, observer),
		createExtension: (options): AgentExtension => ({
			name: "cline-combined-user-instructions",
			manifest: {
				capabilities: [
					options.includeRules ? "rules" : undefined,
					options.registerSkillsTool ? "tools" : undefined,
					options.includeSkills || options.includeWorkflows
						? "commands"
						: undefined,
				].filter((value): value is "rules" | "tools" | "commands" =>
					Boolean(value),
				),
			},
			setup(api) {
				if (options.includeRules) {
					api.registerRule({
						id: "cline-combined-user-instructions:rules",
						source: "combined-user-instructions",
						content: () =>
							loadRulesForSystemPromptFromRecords(
								listRecords<RuleConfig>("rule"),
							),
					});
				}
				if (options.registerSkillsTool) {
					api.registerTool(
						createSkillsTool(
							createCombinedSkillsExecutor(
								services,
								options.allowedSkillNames,
								// ACT-CLINEMM-MPS-04-C3 (I1): the per-runtime
								// observer supplied to THIS extension reaches the
								// composed executor and its children.
								options.skillInvocationObserver,
							),
						) as AgentTool,
					);
				}
				for (const command of listRuntimeCommands().filter(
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
		}),
	};
}

class DefaultUserInstructionConfigService
	implements UserInstructionConfigService
{
	private readonly watcher: UserInstructionConfigWatcher;
	private readonly options: CreateUserInstructionConfigServiceOptions | undefined;
	private ready: Promise<void> | undefined;
	private stopped = false;

	constructor(options?: CreateUserInstructionConfigServiceOptions) {
		this.options = options;
		this.watcher = createUserInstructionConfigWatcher(options);
	}

	start(): Promise<void> {
		if (!this.ready) {
			this.stopped = false;
			this.ready = this.watcher.start();
		}
		return this.ready;
	}

	stop(): void {
		if (this.stopped) {
			return;
		}
		this.stopped = true;
		this.watcher.stop();
		this.ready = undefined;
	}

	async refreshType(type: UserInstructionConfigType): Promise<void> {
		await this.start();
		await this.watcher.refreshType(type);
	}

	listRecords<TConfig extends UserInstructionConfig = UserInstructionConfig>(
		type: UserInstructionConfigType,
	): UserInstructionConfigRecord<TConfig>[] {
		return [...this.watcher.getSnapshot(type).entries()].map(
			([id, record]) => ({
				type,
				id,
				filePath: record.filePath,
				item: record.item as TConfig,
			}),
		);
	}

	listRuntimeCommands(): AvailableRuntimeCommand[] {
		return listAvailableRuntimeCommandsFromWatcher(this.watcher);
	}

	resolveRuntimeSlashCommand(
		input: string,
		options?: ResolveRuntimeSlashCommandOptions,
	): string {
		return resolveRuntimeSlashCommandFromWatcher(input, this.watcher, options);
	}

	hasConfiguredSkills(allowedSkillNames?: ReadonlyArray<string>): boolean {
		return getConfiguredSkillsFromWatcher(this.watcher, allowedSkillNames).some(
			(skill) => !skill.disabled,
		);
	}

	createSkillsExecutor(
		allowedSkillNames?: ReadonlyArray<string>,
		observer?: SkillInvocationObserver,
	): SkillsExecutorWithMetadata {
		return createUserInstructionSkillsExecutor(
			this.watcher,
			(this.ready ?? Promise.resolve()).catch(() => {}),
			allowedSkillNames,
			// ACT-CLINEMM-MPS-04-C3 (I1): the caller-owned observer is bound to
			// the executor it creates — never retained by this service.
			observer,
		);
	}

	createExtension(
		options: Omit<
			CreateUserInstructionPluginOptions,
			"watcher" | "watcherReady"
		>,
	): AgentExtension {
		return createUserInstructionPlugin({
			...options,
			watcher: this.watcher,
			watcherReady: (this.ready ?? Promise.resolve()).catch(() => {}),
			// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the workspace root is
			// carried so the composition provenance can resolve a
			// workspace-RELATIVE document identity. It never affects
			// discovery, selection or rendering.
			workspacePath:
				options.workspacePath ?? this.options?.rules?.workspacePath,
		});
	}
}

export function createUserInstructionConfigService(
	options?: CreateUserInstructionConfigServiceOptions,
): UserInstructionConfigService {
	return new DefaultUserInstructionConfigService(options);
}
