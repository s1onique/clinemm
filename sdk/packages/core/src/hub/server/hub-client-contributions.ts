import type {
	AgentExtension,
	AgentHooks,
	AgentRuntimeEvent,
	AgentTool,
	AgentToolContext,
	ConsecutiveMistakeLimitDecision,
	HubClientCheckpointContribution,
	HubClientCompactionContribution,
	HubClientContribution,
	HubClientHookContribution,
	HubClientToolContribution,
	HubClientToolExecutorContribution,
	JsonValue,
} from "@cline/shared";
import {
	HUB_CHECKPOINT_CAPABILITY,
	HUB_COMPACTION_CAPABILITY,
	HUB_CUSTOM_TOOL_CAPABILITY_PREFIX,
	HUB_HOOK_CAPABILITY_PREFIX,
	HUB_MISTAKE_LIMIT_CAPABILITY,
	HUB_TOOL_EXECUTOR_CAPABILITY_PREFIX,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
	isHubToolExecutorName,
} from "@cline/shared";

export {
	HUB_CHECKPOINT_CAPABILITY,
	HUB_COMPACTION_CAPABILITY,
	HUB_CUSTOM_TOOL_CAPABILITY_PREFIX,
	HUB_HOOK_CAPABILITY_PREFIX,
	HUB_MISTAKE_LIMIT_CAPABILITY,
	HUB_TOOL_EXECUTOR_CAPABILITY_PREFIX,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "@cline/shared";

import type {
	AvailableRuntimeCommand,
	SkillConfig,
	UserInstructionConfig,
	UserInstructionConfigRecord,
	UserInstructionConfigService,
	UserInstructionConfigType,
} from "../../extensions/config";
import { normalizeRuntimeCommandName } from "../../extensions/config/runtime-commands";
import {
	isSkillModelAdmissible,
	isUserOnlySkillInvocation,
	type SkillInvocationMode,
} from "../../extensions/config/skill-invocation-mode";
import {
	formatSkillInvocation,
	skillSourceCategory,
	type SkillInvocationObserver,
} from "../../extensions/config/user-instruction-plugin";
import { sha256HexUtf8 } from "../../extensions/config/skill-exposure-telemetry";
import type { ToolExecutors } from "../../extensions/tools";
import {
	createSkillsTool,
	type SkillsExecutor,
	type SkillsExecutorWithMetadata,
} from "../../extensions/tools";
import type {
	LocalRuntimeStartOptions,
	RuntimeSessionConfig,
} from "../../runtime/host/runtime-host";
import { loadRulesForSystemPromptFromRecords } from "../../runtime/safety/rules";
import type { CoreSessionConfig } from "../../types/config";

type RequestCapability = (
	sessionId: string,
	capabilityName: string,
	payload: Record<string, unknown>,
	targetClientId: string,
	onProgress?: (payload: Record<string, unknown>) => void,
) => Promise<Record<string, unknown> | undefined>;

type CompactFunction = NonNullable<
	NonNullable<CoreSessionConfig["compaction"]>["compact"]
>;
type CreateCheckpointFunction = NonNullable<
	NonNullable<CoreSessionConfig["checkpoint"]>["createCheckpoint"]
>;

type UserInstructionSnapshot = {
	records: Record<UserInstructionConfigType, UserInstructionConfigRecord[]>;
	runtimeCommands: AvailableRuntimeCommand[];
};

const HOOK_NAMES = [
	"beforeRun",
	"afterRun",
	"beforeModel",
	"afterModel",
	"beforeTool",
	"afterTool",
	"onEvent",
] as const satisfies readonly (keyof AgentHooks)[];

type HubAgentHookName = (typeof HOOK_NAMES)[number];

export function listHubAgentHookNames(hooks: AgentHooks | undefined): string[] {
	if (!hooks) return [];
	return HOOK_NAMES.filter((name) => typeof hooks[name] === "function");
}

function cloneRecord(
	value: unknown,
): Record<string, JsonValue | undefined> | undefined {
	return value && typeof value === "object" && !Array.isArray(value)
		? (JSON.parse(JSON.stringify(value)) as Record<
				string,
				JsonValue | undefined
			>)
		: undefined;
}

function parseToolContribution(
	record: Record<string, unknown>,
	seenCapabilities: Set<string>,
): HubClientToolContribution | undefined {
	const name = typeof record.name === "string" ? record.name.trim() : "";
	const description =
		typeof record.description === "string" ? record.description : "";
	const capabilityName =
		typeof record.capabilityName === "string"
			? record.capabilityName.trim()
			: "";
	const inputSchema = cloneRecord(record.inputSchema);
	if (
		!name ||
		!description ||
		!inputSchema ||
		!capabilityName ||
		seenCapabilities.has(capabilityName)
	) {
		return undefined;
	}
	seenCapabilities.add(capabilityName);
	return {
		kind: "tool",
		capabilityName,
		name,
		description,
		inputSchema,
		...(typeof record.successContext === "string"
			? { successContext: record.successContext }
			: {}),
		...(cloneRecord(record.lifecycle)
			? { lifecycle: cloneRecord(record.lifecycle) }
			: {}),
	};
}

export function parseHubClientContributions(
	value: unknown,
): HubClientContribution[] {
	if (!Array.isArray(value)) return [];
	const contributions: HubClientContribution[] = [];
	const seenCapabilities = new Set<string>();
	for (const item of value) {
		if (!item || typeof item !== "object" || Array.isArray(item)) continue;
		const record = item as Record<string, unknown>;
		const kind = record.kind;
		const capabilityName =
			typeof record.capabilityName === "string"
				? record.capabilityName.trim()
				: "";
		if (!capabilityName || seenCapabilities.has(capabilityName)) continue;

		if (kind === "tool") {
			const contribution = parseToolContribution(record, seenCapabilities);
			if (contribution) contributions.push(contribution);
			continue;
		}

		if (kind === "toolExecutor") {
			const executor = record.executor;
			if (!isHubToolExecutorName(executor)) continue;
			seenCapabilities.add(capabilityName);
			contributions.push({
				kind: "toolExecutor",
				capabilityName,
				executor,
			});
			continue;
		}

		if (kind === "hook") {
			const name = typeof record.name === "string" ? record.name.trim() : "";
			if (!name) continue;
			seenCapabilities.add(capabilityName);
			contributions.push({ kind: "hook", capabilityName, name });
			continue;
		}

		if (kind === "compaction") {
			seenCapabilities.add(capabilityName);
			contributions.push({
				kind: "compaction",
				capabilityName,
				...(cloneRecord(record.config)
					? { config: cloneRecord(record.config) }
					: {}),
			});
			continue;
		}

		if (kind === "checkpoint") {
			seenCapabilities.add(capabilityName);
			contributions.push({
				kind: "checkpoint",
				capabilityName,
				...(cloneRecord(record.config)
					? { config: cloneRecord(record.config) }
					: {}),
			});
			continue;
		}

		if (kind === "mistakeLimit") {
			seenCapabilities.add(capabilityName);
			contributions.push({ kind: "mistakeLimit", capabilityName });
			continue;
		}

		if (kind === "userInstructionService") {
			seenCapabilities.add(capabilityName);
			contributions.push({ kind: "userInstructionService", capabilityName });
		}
	}
	return contributions;
}

function serializeToolContext(
	context: AgentToolContext,
): Record<string, unknown> {
	const metadata = context.metadata ? { ...context.metadata } : undefined;
	return {
		sessionId: context.sessionId,
		agentId: context.agentId,
		conversationId: context.conversationId,
		runId: context.runId,
		iteration: context.iteration,
		toolCallId: context.toolCallId,
		metadata:
			metadata && Object.keys(metadata).length > 0 ? metadata : undefined,
	};
}

function asToolUpdate(payload: Record<string, unknown>): unknown {
	return Object.hasOwn(payload, "update") ? payload.update : payload;
}

function normalizeSkillToken(token: string): string {
	return token.trim().replace(/^\/+/, "").toLowerCase();
}

function toAllowedSkillSet(
	allowedSkillNames?: ReadonlyArray<string>,
): Set<string> | undefined {
	const normalized = (allowedSkillNames ?? [])
		.map(normalizeSkillToken)
		.filter(Boolean);
	return normalized.length > 0 ? new Set(normalized) : undefined;
}

function isSkillAllowed(
	skillId: string,
	skillName: string,
	allowedSkills?: Set<string>,
): boolean {
	if (!allowedSkills) return true;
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

function configuredSkills(
	snapshot: UserInstructionSnapshot,
	allowedSkillNames?: ReadonlyArray<string>,
) {
	const allowed = toAllowedSkillSet(allowedSkillNames);
	return snapshot.records.skill
		.map((record) => ({
			id: record.id,
			name: record.item.name,
			description:
				"description" in record.item &&
				typeof record.item.description === "string"
					? record.item.description
					: undefined,
			disabled: record.item.disabled === true,
			// ACT-CLINEMM-MPS-02: conserve the normalized invocation mode across
			// the snapshot transport — the snapshot carries the SkillConfig with
			// its `invocationMode`, so the receiving route applies the same
			// policy as the direct service.
			invocationMode:
				"invocationMode" in record.item
					? (record.item.invocationMode as SkillInvocationMode | undefined)
					: undefined,
			skill: record.item,
		}))
		.filter((entry) => isSkillAllowed(entry.id, entry.name, allowed));
}

function createSnapshotSkillsExecutor(
	snapshot: UserInstructionSnapshot,
	allowedSkillNames?: ReadonlyArray<string>,
	observer?: SkillInvocationObserver,
): SkillsExecutorWithMetadata {
	// ACT-CLINEMM-MPS-04-C3 (I4j): the OPTIONAL, failure-isolated observation
	// sink for the HUB route. Same discipline as the direct executor: with no
	// observer attached nothing is hashed or allocated, and an observer fault
	// can never change the text this executor returns.
	const recordSafely = (fn: () => void): void => {
		try {
			fn();
		} catch {
			// Observation MUST NOT change the tool outcome.
		}
	};
	const executor: SkillsExecutorWithMetadata = (async (skillName, args) => {
		const normalized = normalizeSkillToken(skillName);
		if (!normalized) {
			recordSafely(() =>
				observer?.observedAttempt({
					origin: "model",
					route: "hub",
					outcome: "not-found",
				}),
			);
			return "Missing skill name.";
		}
		const entries = configuredSkills(snapshot, allowedSkillNames);
		// ACT-CLINEMM-MPS-02-C2: canonical identity resolution over the COMPLETE
		// candidate view BEFORE model eligibility, exactly as the repaired
		// combined composition resolves. Exact canonical identity first; only
		// when there is NO exact match does the bare-name/suffix fallback apply.
		// A refused exact identity is terminal — it never redirects onto a
		// same-named record from another source.
		const exactMatches = entries.filter(
			(entry) => normalizeSkillToken(entry.id) === normalized,
		);
		const matches =
			exactMatches.length > 0
				? exactMatches
				: entries.filter(
						(entry) =>
							normalizeSkillToken(entry.name) === normalized ||
							normalizeSkillToken(entry.id).endsWith(`:${normalized}`),
					);
		if (matches.length === 1) {
			const selected = matches[0]!;
			// ADMISSION IS EVALUATED AFTER RESOLUTION. The identity was already
			// decided above, so an ineligible match refuses terminally.
			if (selected.disabled) {
				recordSafely(() =>
					observer?.observedAttempt({
						origin: "model",
						route: "hub",
						outcome: "disabled",
					}),
				);
				return `Skill "${skillName}" is configured but disabled.`;
			}
			if (isUserOnlySkillInvocation(selected.invocationMode)) {
				recordSafely(() =>
					observer?.observedAttempt({
						origin: "model",
						route: "hub",
						outcome: "denied-user-only",
					}),
				);
				return `Skill "${skillName}" is available only through an explicit user invocation.`;
			}
			const material = formatSkillInvocation(selected.skill as SkillConfig, args);
			// ACT-CLINEMM-MPS-04-C3 (I4j): ALL telemetry-only work — the version
			// identity, both digests and both observer calls — lives INSIDE the
			// optional boundary, so an observer-less hub call returns the
			// identical material without hashing anything.
			recordSafely(() => {
				if (!observer) return;
				const skill = selected.skill as SkillConfig;
				const version = {
					id: selected.id,
					source: skillSourceCategory(skill),
					digest: sha256HexUtf8(skill.instructions ?? ""),
				};
				observer.observedAttempt({
					origin: "model",
					route: "hub",
					outcome: "selected",
					version,
				});
				observer.observedLoad({
					version,
					// the digest of the EXACT material this hub call delivered
					materialDigest: sha256HexUtf8(material),
				});
			});
			return material;
		}
		if (matches.length > 1) {
			// The selection is ambiguous over the COMPLETE matched set. The
			// choices OFFERED are only the model-admissible ones — a restricted
			// or disabled identity is never emitted, and the original ambiguity
			// is never resolved by discarding a candidate.
			const offered = matches
				.filter((entry) =>
					isSkillModelAdmissible({
						disabled: entry.disabled,
						invocationMode: entry.invocationMode,
					}),
				)
				.map((entry) => entry.id)
				.sort((left, right) => left.localeCompare(right));
			recordSafely(() =>
				observer?.observedAttempt({
					origin: "model",
					route: "hub",
					outcome: "ambiguous",
				}),
			);
			return offered.length > 0
				? `Skill "${skillName}" is ambiguous. Use one of: ${offered.join(", ")}`
				: `Skill "${skillName}" is ambiguous.`;
		}
		recordSafely(() =>
			observer?.observedAttempt({
				origin: "model",
				route: "hub",
				outcome: "not-found",
			}),
		);
		return `Skill "${skillName}" not found.`;
	}) as SkillsExecutor;

	Object.defineProperty(executor, "configuredSkills", {
		get: () =>
			configuredSkills(snapshot, allowedSkillNames)
				// ACT-CLINEMM-MPS-02: the model-facing metadata projection must not
				// disclose a user-only record.
				.filter((entry) => !isUserOnlySkillInvocation(entry.invocationMode))
				.map(({ skill: _skill, ...metadata }) => metadata),
		enumerable: true,
	});

	// ACT-CLINEMM-MPS-02-C1: the INTERNAL resolution candidate view, so a
	// composing executor over the snapshot proxy resolves the canonical
	// identity over the COMPLETE candidate set before admission. Never a
	// catalogue, suggestion list or body.
	Object.defineProperty(executor, "resolutionSkills", {
		get: () =>
			configuredSkills(snapshot, allowedSkillNames).map(
				({ skill: _skill, ...metadata }) => metadata,
			),
		enumerable: true,
	});
	return executor;
}

function createUserInstructionServiceProxy(
	sessionId: string,
	targetClientId: string,
	contribution: HubClientContribution,
	requestCapability: RequestCapability,
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I4C): the OPTIONAL per-session observation sink.
	 *
	 * It is supplied by the hub runtime composition for THIS session only and
	 * is used as the DEFAULT for an extension that does not carry its own
	 * `skillInvocationObserver`. It is never stored on the shared proxy state,
	 * so another session's observer cannot be reached from here.
	 */
	skillInvocationObserver?: SkillInvocationObserver,
): UserInstructionConfigService {
	let snapshot: UserInstructionSnapshot = {
		records: { skill: [], rule: [], workflow: [] },
		runtimeCommands: [],
	};
	const loadSnapshot = async (): Promise<void> => {
		const response = await requestCapability(
			sessionId,
			contribution.capabilityName,
			{},
			targetClientId,
		);
		if (response?.snapshot) {
			snapshot = response.snapshot as UserInstructionSnapshot;
		}
	};
	return {
		start: loadSnapshot,
		stop: () => {},
		refreshType: async () => {
			await loadSnapshot();
		},
		listRecords: <
			TConfig extends UserInstructionConfig = UserInstructionConfig,
		>(
			type: UserInstructionConfigType,
		) => [...snapshot.records[type]] as UserInstructionConfigRecord<TConfig>[],
		listRuntimeCommands: () => [...snapshot.runtimeCommands],
		resolveRuntimeSlashCommand: (input, options) => {
			if (!input.startsWith("/") || input.length < 2) return input;
			const match = input.match(/^\/(\S+)/);
			const rawName = match?.[1];
			if (!rawName) return input;
			const name = normalizeRuntimeCommandName(rawName);
			// Normalize the snapshot side too: older clients serve snapshots
			// with raw configured names (e.g. "Ship"), which would otherwise
			// never match the normalized typed token.
			const command = snapshot.runtimeCommands.find(
				(item) => normalizeRuntimeCommandName(item.name) === name,
			);
			if (!command) return input;
			if (command.kind === "skill" && options?.expandSkillCommands === false) {
				// ACT-CLINEMM-MPS-02-C1: the pass-through exists because the
				// `skills` tool can serve an ORDINARY skill later. A user-only
				// skill can never be served by that tool, so the trusted user
				// command entry is the only delivery path and it expands here —
				// exactly the incumbent native route's contract.
				if (!isUserOnlySkillInvocation(command.invocationMode)) {
					return input;
				}
			}
			return `${command.instructions}${input.slice(rawName.length + 1)}`;
		},
		hasConfiguredSkills: (allowedSkillNames) =>
			configuredSkills(snapshot, allowedSkillNames).some(
				(entry) => !entry.disabled,
			),
		createSkillsExecutor: (allowedSkillNames, observer) =>
			createSnapshotSkillsExecutor(snapshot, allowedSkillNames, observer),
		createExtension: (options): AgentExtension => ({
			name: "cline-hub-user-instructions",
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
						id: "cline-hub-user-instructions:rules",
						source: "hub-user-instructions",
						content: () =>
							loadRulesForSystemPromptFromRecords(snapshot.records.rule),
					});
				}
				if (options.registerSkillsTool) {
					// ACT-CLINEMM-MPS-04-C3 (I4C): the HUB route observes through the
					// SAME per-runtime option the incumbent extension honours. The
					// observer travels on the extension options (bound per runtime) or,
					// failing that, on the per-session proxy parameter supplied by the
					// hub runtime composition; it is never stored on shared state, so
					// one session's observer can never reach another session. Absent
					// ⇒ byte-identical incumbent tool.
					api.registerTool(
						createSkillsTool(
							createSnapshotSkillsExecutor(
								snapshot,
								options.allowedSkillNames,
								options.skillInvocationObserver ?? skillInvocationObserver,
							),
						) as AgentTool,
					);
				}
				for (const command of snapshot.runtimeCommands.filter(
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

function createToolExecutorProxy(
	sessionId: string,
	targetClientId: string,
	contributions: HubClientToolExecutorContribution[],
	requestCapability: RequestCapability,
): Partial<ToolExecutors> | undefined {
	const entries = contributions.map((contribution) => [
		contribution.executor,
		async (...argsAndContext: unknown[]) => {
			const context = argsAndContext.at(-1) as AgentToolContext;
			const args = argsAndContext.slice(0, -1);
			const response = await requestCapability(
				sessionId,
				contribution.capabilityName,
				{
					executor: contribution.executor,
					args,
					context: serializeToolContext(context),
				},
				targetClientId,
				context.emitUpdate
					? (payload) => {
							context.emitUpdate?.(asToolUpdate(payload));
						}
					: undefined,
			);
			return response?.result;
		},
	]);
	return entries.length > 0
		? (Object.fromEntries(entries) as Partial<ToolExecutors>)
		: undefined;
}

function createToolProxies(
	sessionId: string,
	targetClientId: string,
	contributions: HubClientToolContribution[],
	requestCapability: RequestCapability,
): AgentTool[] | undefined {
	if (contributions.length === 0) return undefined;
	return contributions.map((contribution) => ({
		name: contribution.name,
		description: contribution.description,
		inputSchema: contribution.inputSchema,
		lifecycle: contribution.lifecycle as AgentTool["lifecycle"],
		successContext: contribution.successContext,
		async execute(input, context) {
			const response = await requestCapability(
				sessionId,
				contribution.capabilityName,
				{
					toolName: contribution.name,
					input,
					context: serializeToolContext(context),
				},
				targetClientId,
				context.emitUpdate
					? (payload) => {
							context.emitUpdate?.(asToolUpdate(payload));
						}
					: undefined,
			);
			return response?.result;
		},
	}));
}

// Per-chunk stream events never leave the hub as hook traffic. A proxied
// onEvent call serializes the full runtime snapshot, persists it as a
// capability event, and blocks the agent loop on a client round trip, so
// forwarding every streamed token turned a reasoning model's output rate into
// hundreds of KB of IPC and SQLite writes per chunk (#14091).
const STREAMING_EVENT_TYPES = new Set<AgentRuntimeEvent["type"]>([
	"assistant-text-delta",
	"assistant-reasoning-delta",
	"tool-call-delta",
	"tool-updated",
]);

function createHookProxies(
	sessionId: string,
	targetClientId: string,
	contributions: HubClientHookContribution[],
	requestCapability: RequestCapability,
): AgentHooks | undefined {
	const available = new Map(contributions.map((item) => [item.name, item]));
	const hooks: Partial<Record<HubAgentHookName, (ctx: unknown) => unknown>> =
		{};
	for (const name of HOOK_NAMES) {
		const contribution = available.get(name);
		if (!contribution) continue;
		hooks[name] = async (ctx: unknown) => {
			if (
				name === "onEvent" &&
				STREAMING_EVENT_TYPES.has((ctx as AgentRuntimeEvent).type)
			) {
				return undefined;
			}
			const response = await requestCapability(
				sessionId,
				contribution.capabilityName,
				{ context: ctx },
				targetClientId,
			);
			return response?.control;
		};
	}
	return Object.keys(hooks).length > 0 ? (hooks as AgentHooks) : undefined;
}

export function createHubClientContributionRuntime(input: {
	sessionId: string;
	targetClientId: string;
	contributions: readonly HubClientContribution[];
	sessionConfig?: Partial<RuntimeSessionConfig>;
	requestCapability: RequestCapability;
	/**
	 * ACT-CLINEMM-MPS-04-C3 (I4C): the OPTIONAL per-session observation sink for
	 * the hub user-instruction route. Supplied by the hub runtime composition for
	 * THIS session only; absent means the hub skills tool is byte-identical to
	 * the incumbent path and nothing is hashed or allocated.
	 */
	skillInvocationObserver?: SkillInvocationObserver;
}): {
	localRuntime: LocalRuntimeStartOptions;
	toolExecutors?: Partial<ToolExecutors>;
	hasClientContributions: boolean;
} {
	const toolExecutors = input.contributions.filter(
		(item): item is HubClientToolExecutorContribution =>
			item.kind === "toolExecutor",
	);
	const tools = input.contributions.filter(
		(item): item is HubClientToolContribution => item.kind === "tool",
	);
	const hooks = input.contributions.filter(
		(item): item is HubClientHookContribution => item.kind === "hook",
	);
	const compaction = input.contributions.find(
		(item): item is HubClientCompactionContribution =>
			item.kind === "compaction",
	);
	const checkpoint = input.contributions.find(
		(item): item is HubClientCheckpointContribution =>
			item.kind === "checkpoint",
	);
	const mistakeLimit = input.contributions.find(
		(item): item is HubClientContribution => item.kind === "mistakeLimit",
	);
	const userInstructionService = input.contributions.find(
		(item): item is HubClientContribution =>
			item.kind === "userInstructionService",
	);

	return {
		hasClientContributions: input.contributions.length > 0,
		toolExecutors: createToolExecutorProxy(
			input.sessionId,
			input.targetClientId,
			toolExecutors,
			input.requestCapability,
		),
		localRuntime: {
			...(hooks.length > 0
				? {
						hooks: createHookProxies(
							input.sessionId,
							input.targetClientId,
							hooks,
							input.requestCapability,
						),
					}
				: {}),
			...(tools.length > 0
				? {
						extraTools: createToolProxies(
							input.sessionId,
							input.targetClientId,
							tools,
							input.requestCapability,
						),
					}
				: {}),
			...(compaction
				? {
						compaction: {
							...(input.sessionConfig?.compaction ?? {}),
							...(compaction.config as NonNullable<
								CoreSessionConfig["compaction"]
							>),
							compact: async (context) => {
								const response = await input.requestCapability(
									input.sessionId,
									compaction.capabilityName,
									{ context },
									input.targetClientId,
								);
								return response?.result as Awaited<ReturnType<CompactFunction>>;
							},
						},
					}
				: {}),
			...(checkpoint
				? {
						checkpoint: {
							...(input.sessionConfig?.checkpoint ?? {}),
							...(checkpoint.config as NonNullable<
								CoreSessionConfig["checkpoint"]
							>),
							createCheckpoint: async (context) => {
								const response = await input.requestCapability(
									input.sessionId,
									checkpoint.capabilityName,
									{ context },
									input.targetClientId,
								);
								return response?.result as Awaited<
									ReturnType<CreateCheckpointFunction>
								>;
							},
						},
					}
				: {}),
			...(mistakeLimit
				? {
						onConsecutiveMistakeLimitReached: async (
							context: Parameters<
								NonNullable<
									CoreSessionConfig["onConsecutiveMistakeLimitReached"]
								>
							>[0],
						): Promise<ConsecutiveMistakeLimitDecision> => {
							const response = await input.requestCapability(
								input.sessionId,
								mistakeLimit.capabilityName,
								{ context },
								input.targetClientId,
							);
							return response?.result as ConsecutiveMistakeLimitDecision;
						},
					}
				: {}),
			...(userInstructionService
				? {
						userInstructionService: createUserInstructionServiceProxy(
							input.sessionId,
							input.targetClientId,
							userInstructionService,
							input.requestCapability,
							input.skillInvocationObserver,
						),
					}
				: {}),
		},
	};
}

export function defaultClientContributionCapabilityName(
	contribution: Pick<HubClientContribution, "kind"> & Record<string, unknown>,
): string | undefined {
	switch (contribution.kind) {
		case "toolExecutor":
			return typeof contribution.executor === "string"
				? `${HUB_TOOL_EXECUTOR_CAPABILITY_PREFIX}${contribution.executor}`
				: undefined;
		case "tool":
			return typeof contribution.name === "string"
				? `${HUB_CUSTOM_TOOL_CAPABILITY_PREFIX}${contribution.name}`
				: undefined;
		case "hook":
			return typeof contribution.name === "string"
				? `${HUB_HOOK_CAPABILITY_PREFIX}${contribution.name}`
				: undefined;
		case "compaction":
			return HUB_COMPACTION_CAPABILITY;
		case "checkpoint":
			return HUB_CHECKPOINT_CAPABILITY;
		case "mistakeLimit":
			return HUB_MISTAKE_LIMIT_CAPABILITY;
		case "userInstructionService":
			return HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY;
		default:
			return undefined;
	}
}
