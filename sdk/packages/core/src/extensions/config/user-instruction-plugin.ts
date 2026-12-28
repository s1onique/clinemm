import type { AgentExtension, AgentTool } from "@cline/shared";
import { loadRulesForSystemPromptFromWatcher } from "../../runtime/safety/rules";
import {
	createSkillsTool,
	type SkillsExecutor,
	type SkillsExecutorWithMetadata,
} from "../tools";
import {
	listRuleDocumentsFromWatcher,
	observeRuleSelectionFromWatcher,
} from "./instruction-document-provenance";
import { listAvailableRuntimeCommandsFromWatcher } from "./runtime-commands";
import {
	SKILL_EXPOSURE_LIMITS,
	type SkillAttemptOutcome,
	type SkillExposureRoute,
	type SkillMaterialVersion,
	sha256HexUtf8,
} from "./skill-exposure-telemetry";
import {
	isSkillModelAdmissible,
	isUserOnlySkillInvocation,
	type SkillInvocationMode,
} from "./skill-invocation-mode";
import type {
	SkillConfig,
	UserInstructionConfigWatcher,
} from "./user-instruction-config-loader";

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
	 * ACT-CLINEMM-MPS-04-C3 (I1): the OPTIONAL, failure-isolated observation
	 * sink for the skills tool THIS extension registers.
	 *
	 * It is bound at extension-construction time — which is PER-RUNTIME — so a
	 * host-supplied per-session observer is never attached to a shared,
	 * workspace-scoped config service. Absent means the registered tool is
	 * byte-identical to the incumbent path.
	 */
	skillInvocationObserver?: SkillInvocationObserver;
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
	return (
		getConfiguredSkillsFromWatcher(watcher, allowedSkillNames)
			// ACT-CLINEMM-MPS-02: the suggestion list is MODEL-facing, so a
			// disabled OR user-only record is never offered.
			.filter((skill) => isSkillModelAdmissible(skill))
			.map((skill) => skill.name.trim())
			.filter((name) => name.length > 0)
			.sort((a, b) => a.localeCompare(b))
	);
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
	candidates: ReadonlyArray<{
		id: string;
		disabled: boolean;
		invocationMode?: SkillInvocationMode;
	}>,
): string {
	const offered = candidates
		.filter((candidate) => isSkillModelAdmissible(candidate))
		.map((candidate) => candidate.id)
		.sort((left, right) => left.localeCompare(right));
	return offered.length > 0 ? ` Use one of: ${offered.join(", ")}` : "";
}

/**
 * ACT-CLINEMM-MPS-04-C1 (R05): the TYPED outcome of ONE resolution.
 *
 * The refusal branches of `resolveSkillRecord` are the only places that know
 * WHICH refusal they produced, so the classified outcome is carried as TYPED
 * DATA from the branch that decided it. The incumbent public error text is
 * produced by that same branch and is NEVER parsed: substring matching on
 * error prose would silently reclassify an outcome the moment the prose
 * changes, and it would misclassify a provider that returned denial-looking
 * text successfully.
 */
type SkillResolution =
	| {
			readonly kind: "selected";
			readonly id: string;
			readonly skill: SkillConfig;
	  }
	| {
			readonly kind: "refused";
			readonly outcome: SkillAttemptOutcome;
			readonly error: string;
	  };

function refusal(
	outcome: SkillAttemptOutcome,
	error: string,
): Extract<SkillResolution, { kind: "refused" }> {
	return { kind: "refused", outcome, error };
}

function resolveSkillRecord(
	watcher: UserInstructionConfigWatcher,
	requestedSkill: string,
	allowedSkillNames?: ReadonlyArray<string>,
): SkillResolution {
	const normalized = normalizeSkillToken(requestedSkill);
	if (!normalized) {
		return refusal("failed", "Missing skill name.");
	}

	const configuredSkills = getConfiguredSkillsFromWatcher(
		watcher,
		allowedSkillNames,
	);
	const exact = configuredSkills.find((entry) => entry.id === normalized);
	if (exact) {
		const { skill } = exact;
		if (skill.disabled === true) {
			return refusal(
				"disabled",
				`Skill "${skill.name}" is configured but disabled.`,
			);
		}
		// ACT-CLINEMM-MPS-02: a user-only skill is refused on the MODEL
		// channel. The refusal returns no body and does not fall through to a
		// same-named record from another source.
		if (isUserOnlySkillInvocation(exact.invocationMode)) {
			return refusal(
				"denied-user-only",
				`Skill "${skill.name}" is available only through an explicit user invocation.`,
			);
		}
		return { kind: "selected", id: exact.id, skill };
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
			return refusal(
				"denied-user-only",
				`Skill "${skill.name}" is available only through an explicit user invocation.`,
			);
		}
		return { kind: "selected", id, skill };
	}
	if (enabledSuffixMatches.length > 1) {
		// ACT-CLINEMM-MPS-02-C1: the ambiguity is decided over the COMPLETE
		// candidate set (so filtering never changes the outcome), but the
		// choices OFFERED to the model are only the model-admissible ones. A
		// restricted identity is never emitted as a candidate choice, and the
		// result stays ambiguous — it never silently selects the ordinary
		// alternative.
		return refusal(
			"ambiguous",
			`Skill "${requestedSkill}" is ambiguous.${describeModelChoices(enabledSuffixMatches)}`,
		);
	}
	if (suffixMatches.length === 1) {
		const { skill } = suffixMatches[0];
		return refusal(
			"disabled",
			`Skill "${skill.name}" is configured but disabled.`,
		);
	}
	if (suffixMatches.length > 1) {
		// Every enabled candidate is absent: whatever matched here is disabled
		// and/or restricted, so no model-facing choice may be offered at all.
		return refusal(
			"ambiguous",
			`Skill "${requestedSkill}" is ambiguous, and all matches are disabled.`,
		);
	}

	const available = listAvailableSkillNames(watcher, allowedSkillNames);
	return refusal(
		"not-found",
		available.length > 0
			? `Skill "${requestedSkill}" not found. Available skills: ${available.join(", ")}`
			: "No skills are currently available.",
	);
}

/** The source category of a skill record for the material version identity. */
export function skillSourceCategory(skill: SkillConfig): string {
	return skill.source?.type === "agent-plugin" ? "agent-plugin" : "native";
}

/**
 * ACT-CLINEMM-MPS-04: the OPTIONAL observation sink for the skills executor.
 *
 * It is purely additive: recording an attempt or a load NEVER changes the text
 * the executor returns and NEVER throws into the tool call. When no observer is
 * supplied the executive behaviour is byte-identical to the incumbent path.
 */
export interface SkillInvocationObservation {
	readonly origin: "model" | "user";
	readonly route: SkillExposureRoute;
	readonly attemptId?: string;
	readonly outcome: SkillAttemptOutcome;
	readonly version?: SkillMaterialVersion;
}

export interface SkillInvocationObserver {
	observedAttempt(input: SkillInvocationObservation): void;
	/**
	 * ACT-CLINEMM-MPS-05 (W1b): OPTIONAL, failure-isolated observation of the
	 * EFFECTIVE catalogue at the real composition boundary for ONE route.
	 *
	 * It carries only bounded identity metadata (canonical identity strings) —
	 * never instruction text, descriptions, paths or secrets. Reading the
	 * catalogue never mutates it: the observation is a pure side channel and
	 * the returned metadata the model sees is unchanged.
	 *
	 * `modelAddressable` / `userOnly` are the effective identities for the
	 * route's own bucket; an empty array is a POSITIVE known-empty observation
	 * and must be distinguished from an absent call (never observed).
	 */
	observedDiscovery?(input: {
		readonly route: SkillExposureRoute;
		readonly modelAddressable: ReadonlyArray<string>;
		readonly userOnly: ReadonlyArray<string>;
		/**
		 * ACT-CLINEMM-MPS-05-C1 (R03): the PRODUCER bounded its own traversal of
		 * the effective catalogue and omitted some entries (over-budget length,
		 * rejected oversized identity, or a malformed entry). The observation is
		 * still a valid positive one, but its counts are a LOWER BOUND — never
		 * exact and never an implied known-empty.
		 */
		readonly omitted?: boolean;
	}): void;
	observedLoad(input: {
		readonly version: SkillMaterialVersion;
		/**
		 * ACT-CLINEMM-MPS-04-C3 (I1/R06): the STABLE occurrence identity of the
		 * load. Derived from the incumbent tool-call context, never from arrival
		 * order, so a repeated notification for the SAME occurrence is
		 * idempotent. Absent when no trustworthy identity exists.
		 */
		readonly loadId?: string;
		/**
		 * ACT-CLINEMM-MPS-04-C3 (I2): SHA-256 of the EXACT material string this
		 * invocation DELIVERED (the string returned to the tool dispatcher).
		 *
		 * It is what a submission-time digest must be compared against: a
		 * provider-visible tool result carrying the same bytes proves the SAME
		 * MATERIAL reached the handoff, whereas equal LENGTH proves nothing.
		 * Absent when the material could not be hashed.
		 */
		readonly materialDigest?: string;
	}): void;
}

/**
 * ACT-CLINEMM-MPS-04-C3 (I1): the STABLE occurrence identity of ONE skill tool
 * invocation, derived from the incumbent tool-call context.
 *
 * `toolCallId` is the incumbent per-tool-call identity the runtime already
 * binds. It is the only field that distinguishes two invocations of the SAME
 * skill in the SAME run (an `iteration` alone does not: a model may call the
 * tool twice in one iteration).
 *
 * When `toolCallId` is absent there is NO trustworthy occurrence identity, and
 * this returns `undefined` rather than inventing an arrival-order key: a
 * fabricated key would silently collapse two distinct invocations into one, or
 * split one invocation into two, and would present an unverifiable count as an
 * exact one.
 */
export function skillOccurrenceKey(
	context:
		| {
				readonly sessionId?: string;
				readonly runId?: string;
				readonly toolCallId?: string;
		  }
		| undefined,
): string | undefined {
	const toolCallId = context?.toolCallId;
	if (typeof toolCallId !== "string" || toolCallId.length === 0) {
		return undefined;
	}
	const scope = context?.sessionId ?? context?.runId;
	if (typeof scope === "string" && scope.length > 0) {
		return `${scope}\u0000${toolCallId}`;
	}
	return toolCallId;
}

/**
 * ACT-CLINEMM-MPS-05 (W1b): observe the EFFECTIVE enabled catalogue for the
 * DIRECT route at the real composition boundary — the metadata the model-facing
 * `skills` descriptor is built from. Bounded identity metadata only; a pure,
 * failure-isolated side channel that never mutates the returned metadata and
 * never throws into the caller. `configuredSkills` is ALREADY produced here, so
 * no extra scan is performed: the same array is observed and returned.
 */
export function observeDirectCatalogueDiscovery(
	configured: ReadonlyArray<{
		readonly id: string;
		readonly name: string;
		readonly disabled: boolean;
		readonly invocationMode?: SkillInvocationMode;
	}>,
	observer: SkillInvocationObserver | undefined,
): void {
	if (!observer?.observedDiscovery) return;
	try {
		// ACT-CLINEMM-MPS-05-C1 (R03): the PRODUCER bounds its OWN telemetry
		// work at the declared observation budget, INDEPENDENT of how large the
		// input catalogue is. No telemetry-only traversal proportional to an
		// arbitrary input length; the emitted identities, the temporary arrays
		// and each identity's key length are all bounded here, and any omission
		// is explicitly reported so the counts stay a LOWER BOUND.
		const budget = SKILL_EXPOSURE_LIMITS.maxAvailable;
		const maxKeyChars = SKILL_EXPOSURE_LIMITS.maxKeyChars;
		const modelAddressable: string[] = [];
		const userOnly: string[] = [];
		let omitted = false;
		const total = configured.length;
		if (total > budget) omitted = true;
		const limit = total < budget ? total : budget;
		for (let index = 0; index < limit; index++) {
			const entry = configured[index];
			if (!entry) {
				omitted = true;
				continue;
			}
			if (entry.disabled === true) continue;
			const id = entry.id;
			const raw = typeof id === "string" && id.includes(":") ? id : entry.name;
			const address = typeof raw === "string" ? raw.trim() : "";
			if (address.length === 0) continue;
			if (address.length > maxKeyChars) {
				// An oversized identity is an OMISSION, never stored or emitted.
				omitted = true;
				continue;
			}
			if (isUserOnlySkillInvocation(entry.invocationMode)) {
				userOnly.push(address);
			} else {
				modelAddressable.push(address);
			}
		}
		observer.observedDiscovery({ route: "direct", modelAddressable, userOnly, omitted });
	} catch {
		/* observation must never change the catalogue or the outcome */
	}
}

export function createUserInstructionSkillsExecutor(
	watcher: UserInstructionConfigWatcher,
	watcherReady: Promise<void> = Promise.resolve(),
	allowedSkillNames?: ReadonlyArray<string>,
	observer?: SkillInvocationObserver,
): SkillsExecutorWithMetadata {
	const runningSkills = new Set<string>();
	const recordSafely = (fn: () => void): void => {
		try {
			fn();
		} catch {
			// Observational telemetry MUST NOT change the tool outcome.
		}
	};
	const executor: SkillsExecutorWithMetadata = (async (
		skillName,
		args,
		context,
	) => {
		await watcherReady;
		// ACT-CLINEMM-MPS-04-C3 (I1): the occurrence identity is derived from
		// the INCUMBENT tool-call context and only when an observer exists —
		// with no observer no key is built at all.
		const occurrenceKey = observer ? skillOccurrenceKey(context) : undefined;
		const resolved = resolveSkillRecord(watcher, skillName, allowedSkillNames);
		if (resolved.kind === "refused") {
			// ACT-CLINEMM-MPS-04-C1 (R05): the outcome is the TYPED refusal the
			// deciding branch produced — never re-derived from the prose.
			recordSafely(() =>
				observer?.observedAttempt({
					origin: "model",
					route: "direct",
					attemptId: occurrenceKey,
					outcome: resolved.outcome,
				}),
			);
			return resolved.error;
		}

		const { id, skill } = resolved;
		if (runningSkills.has(id)) {
			recordSafely(() =>
				observer?.observedAttempt({
					origin: "model",
					route: "direct",
					attemptId: occurrenceKey,
					outcome: "already-running",
				}),
			);
			return `Skill "${skill.name}" is already running.`;
		}

		runningSkills.add(id);
		try {
			const material = formatSkillInvocation(skill, args);
			// ACT-CLINEMM-MPS-04-C1 (R01): ALL telemetry-only work — the
			// SHA-256 of the instruction body, the version record and both
			// observer calls — lives INSIDE the OPTIONAL, failure-isolated
			// boundary. With no observer attached the material is returned
			// without hashing, allocating observation material or doing any
			// other telemetry-only work, and an observer or digest fault can
			// never change the returned text.
			recordSafely(() => {
				if (!observer) return;
				const version: SkillMaterialVersion = {
					id,
					source: skillSourceCategory(skill),
					digest: sha256HexUtf8(skill.instructions ?? ""),
				};
				observer.observedAttempt({
					origin: "model",
					route: "direct",
					attemptId: occurrenceKey,
					outcome: "selected",
					version,
				});
				observer.observedLoad({
					version,
					loadId: occurrenceKey,
					// ACT-CLINEMM-MPS-04-C3 (I2): the digest of the EXACT
					// delivered material — the lineage a submission-time
					// digest is matched against. Computed inside the optional
					// boundary, so an observer-less run never hashes anything.
					materialDigest: sha256HexUtf8(material),
				});
			});
			return material;
		} finally {
			runningSkills.delete(id);
		}
	}) as SkillsExecutor;

	Object.defineProperty(executor, "configuredSkills", {
		get: () => {
			const configured = getConfiguredSkillsFromWatcher(watcher, allowedSkillNames);
			// ACT-CLINEMM-MPS-05 (W1b): observe the SAME already-produced
			// catalogue as discovery metadata for the direct route. Additive and
			// failure-isolated — the returned metadata below is unchanged.
			observeDirectCatalogueDiscovery(configured, observer);
			return (
				configured
					// ACT-CLINEMM-MPS-02: this metadata projection is what the
					// model-facing skills descriptor is built from. Disabled and
					// user-only records are withheld from it; the raw watcher
					// snapshot and the user command list keep them intact.
					.filter((entry) => !isUserOnlySkillInvocation(entry.invocationMode))
					.map(({ skill: _skill, ...metadata }) => metadata)
			);
		},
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
							// ACT-CLINEMM-MPS-04-C3 (I1): the host-supplied,
							// per-runtime observer reaches the ACTUAL tool
							// dispatcher here. Absent => byte-identical
							// incumbent tool.
							options.skillInvocationObserver,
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
