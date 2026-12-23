/**
 * Per-session `SessionRuntime` orchestrator.
 *
 * Owns all cross-turn state for one logical agent session:
 *
 *   - `ConversationStore`      — message transcript + session-started gate
 *   - `MistakeTracker`         — per-session consecutive-mistake counter
 *   - `LoopDetectionTracker`   — per-session repeated-tool-call detector
 *   - `MessageBuilder`         — provider-message assembly cache
 *   - `AgentRuntimeHooks`      — runtime-native hooks from config/extensions
 *   - `RuntimeEventAdapter`    — per-run stateful `AgentRuntimeEvent`
 *                                → legacy `AgentEvent` translator
 *   - listener registry        — host subscribers see legacy `AgentEvent`s
 *   - pending tool set, abort  — per-run lifecycle housekeeping
 *
 * A fresh `AgentRuntime` is instantiated per run via
 * `createAgentRuntime(createAgentRuntimeConfig({...}))`. All
 * session-level state outlives any one `AgentRuntime`, making
 * OAuth-retry and run replay feasible.
 */

import { randomUUID } from "node:crypto";
import type {
	AgentRuntime,
	AgentRuntimeAbortOrigin,
	AgentRuntimeStopAuthority,
} from "@cline/agents";
import { createAgentRuntime } from "@cline/agents";
import {
	type AgentConfig,
	type AgentEvent,
	type AgentExtension,
	type AgentExtensionRegistry,
	type AgentExtensionRule,
	type AgentFinishReason,
	type AgentMessage,
	type AgentResult,
	type AgentRunResult,
	type AgentRuntimeEvent,
	type AgentRuntimeHooks,
	type AgentRuntimePrepareTurnContext,
	type AgentRuntimeRecoverySnapshot,
	type AgentTool,
	type BasicLogger,
	buildInstructionCompositionProvenance,
	type ContributionRegistry,
	createContributionRegistry,
	EDIT_OBSERVATION_SINK_METADATA_KEY,
	EDIT_OBSERVATION_WORKSPACE_METADATA_KEY,
	// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07 CAPTURE-BOUNDARY
	// REPAIR: the PRODUCTION canonical exhaustion stop reason the runtime's
	// own terminal authority publishes. Used ONLY to READ BACK the runtime's
	// own authoritative terminal outcome when the diagnostic decision-snapshot
	// capture is unavailable — never to re-evaluate a policy.
	EXECUTION_STAGNATION_TERMINATION_REASON,
	type ExecutionStagnationDecisionSnapshot,
	// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: the runtime's own terminal
	// recovery evaluation, carried by the session-level disposition below.
	type ExecutionStagnationTerminalEvaluation,
	type InstructionCompositionProvenance,
	type InstructionDocumentProvenance,
	type ITelemetryService,
	isLikelyAuthError,
	type LegacyAgentUsage,
	type LiveAgentRuntimeStateSnapshot,
	type LoopDetectionConfig,
	// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the optional
	// decision reason the host predicate may report alongside the boolean.
	type LoopObservationDecision,
	type Message,
	type MessageWithMetadata,
	type ModelBehaviorTraceRequestOutcome,
	type ModelBehaviorTraceSink,
	type ModelBehaviorTraceTerminalPath,
	type ModelInfo,
	mergeModelOptions,
	modelSupportsImageInput,
	modelSupportsToolCalling,
	sanitizeTraceErrorMessage,
	type ToolCallRecord,
	type ToolResultAcquisition,
	usesImageGenerationOperation,
	type AgentAfterToolResult,
	type ExtensionHookAdmissionDecision,
	type ExtensionHookAdmissionObservation,
	type OperatorExtensionHookAdmissionPolicy,
	isManagedAfterToolRoute,
	isResultTransformScopeDecline,
	resolveExtensionHookAdmission,
} from "@cline/shared";
import {
	captureAcquisitionEvidence,
	renderAcquisitionRecord,
	type SourceRevisionResolver,
} from "../../extensions/context/adjudication-continuity";
import { filterDisabledTools } from "../../services/global-settings";
import {
	createAgentModelFromConfig,
	resolveKnownModelsFromConfig,
} from "../../services/llms/handler-factory";
import {
	captureAuthRunRetry,
	captureMistakeLimitReached,
	captureSessionErrorRecorded,
} from "../../services/telemetry/core-events";
import { RunHealthObserver } from "../../services/telemetry/run-health";
import { toPersistedToolResultContent } from "../../session/persisted-tool-result-content";
import {
	DEFAULT_MAX_TOOL_RESULT_CHARS,
	getMessageBuilderOptionsFromEnv,
	MessageBuilder,
	type MessageBuilderOptions,
} from "../../session/services/message-builder";
import {
	prepareToolResultPreview,
	prepareToolResultRecovery,
	type ToolResultCanonicalOccurrence,
	ToolResultCache,
} from "../../session/services/tool-result-cache";
import { ConversationStore } from "../../session/stores/conversation-store";
import {
	canonicalizeMessageForSurface,
	computeSurfaceDigestChain,
	isPreparationAttributionCaptureArmed,
	measureToolResultTextBytes,
	observePreparationAttribution,
	type PreparationObservationContext,
} from "../../observability/context-economics-preparation-capture";
import {
	agentMessagesToMessagesWithMetadata,
	attachAcquisitionsToAgentMessages,
	messagesToAgentMessages,
	providerMessagesForModelRequest,
} from "../config/agent-message-codec";
import {
	buildModelOptions,
	createAgentRuntimeConfig,
} from "../config/agent-runtime-config-builder";
import {
	type ConnectionUpdate,
	normalizeConnectionUpdate,
} from "../config/connection-update";
import { LoopDetectionTracker } from "../safety/loop-detection";
import { MistakeTracker } from "../safety/mistake-tracker";
import { isHostRuntimeControlMessage } from "../turn-queue/host-runtime-control-brand";
import { RuntimeEventAdapter } from "./runtime-event-adapter";

export const SESSION_RUN_IN_PROGRESS_ERROR_CODE = "session_run_in_progress";

/**
 * A session was asked to shut down while one of its runs was still in flight and
 * no abort had been requested.
 *
 * Carries a code so callers can recognise it structurally after it crosses the
 * hub's JSON boundary, where an `Error` arrives as a bare message. Connectors use
 * it to tell "this thread's session is unusable" apart from a genuine run failure,
 * and to recover by starting a fresh session instead of wedging the thread.
 */
export class SessionRunInProgressError extends Error {
	readonly code = SESSION_RUN_IN_PROGRESS_ERROR_CODE;

	constructor(readonly agentId?: string) {
		super(
			`SessionRuntime.shutdown called while a run is in progress${
				agentId ? ` (agentId=${agentId})` : ""
			}`,
		);
		this.name = "SessionRunInProgressError";
	}
}

function formatToolResultError(output: unknown): string {
	if (typeof output === "string") {
		return output;
	}
	if (output instanceof Error) {
		return output.message;
	}
	try {
		return JSON.stringify(output);
	} catch {
		return String(output);
	}
}

async function resolveRuleContent(
	rule: AgentExtensionRule,
): Promise<string | undefined> {
	// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): `content` is optional,
	// because a rule that exposes an ATOMIC `contribution` renders its
	// content from that single observation instead.
	const raw =
		typeof rule.content === "function" ? await rule.content() : rule.content;
	const trimmed = raw?.trim() ?? "";
	return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the ONE atomic observation of
 * a registered rule's contribution to the composition.
 *
 * The content AND the document provenance are derived from the SAME
 * resolution operation. A rule therefore contributes its rendered content and
 * its document provenance together, or contributes an explicitly
 * unobservable contribution — the two can never come from different
 * snapshots.
 *
 * A rule that renders content but exposes NO document resolver contributes an
 * UNOBSERVABLE contribution: the content reached the prompt, but the
 * contributing documents are unknown. The observation is then INCOMPLETE and
 * the composition identity must not be minted over it.
 *
 * A rule whose content is not rendered (empty, whitespace-only, or filtered
 * out) contributes NO document provenance: only RENDERED contributions are
 * contributors.
 */
interface RuleCompositionContribution {
	/** The rendered content of the rule, when it rendered anything. */
	readonly content?: string;
	/** The ordered documents of the rule's rendered content. */
	readonly documents: ReadonlyArray<InstructionDocumentProvenance>;
	/** Whether the rule rendered content that could not be fully attributed. */
	readonly complete: boolean;
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the fallback observation of a
 * rule that does NOT expose an atomic contribution.
 *
 * The rendered content and the documents would be TWO SEPARATE observations, so
 * the recorded provenance CAN come from a different snapshot than the rendered
 * content. That is why a rule that CAN observe its instruction source
 * atomically must expose `contribution`: this fallback cannot establish
 * snapshot atomicity, and the composition therefore does not claim it.
 *
 * ACT-04 TERMINAL MICRO-AMENDMENT: the legacy `documents()` resolver is NOT
 * consulted at all. It is an INDEPENDENT observation, so the documents it
 * returns may describe a DIFFERENT revision than the content that was actually
 * rendered — retaining them would put a possibly-mismatched document into the
 * composition's inventory, and a partial inventory must contain ONLY reliably
 * attributed documents. The rendered content is preserved (the contribution
 * still reaches the prompt); the provenance is reported as UNAVAILABLE: an
 * empty document inventory and an INCOMPLETE observation, so no composition
 * identity is minted over it.
 */
async function resolveLegacyRuleContribution(
	rule: AgentExtensionRule,
): Promise<RuleCompositionContribution> {
	const content = await resolveRuleContent(rule);
	// A rule whose content is not rendered contributes NOTHING: it is not a
	// contributor, so it never appears in the document inventory.
	if (!content) {
		return { documents: [], complete: true };
	}
	// The content WAS rendered, but the contributing documents cannot be
	// attributed to the rendered revision: the legacy `documents()` resolver is
	// an independent observation and is deliberately NOT consulted. The
	// contributing documents are therefore UNKNOWN, the observation is
	// INCOMPLETE, and no document identity is fabricated.
	return { content, documents: [], complete: false };
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the ONE atomic observation of a
 * registered rule's contribution to the composition.
 *
 * A rule that exposes an ATOMIC contribution is observed ONCE: its rendered
 * content and its document provenance come from that single observation and
 * therefore describe the SAME instruction revision.
 *
 * A rule that does NOT expose one falls back to the incumbent behaviour,
 * which observes content and documents SEPARATELY. Such an observation is
 * only PARTIAL — the provenance cannot claim to describe the rendered
 * content — so no composition identity is minted over it.
 */
async function resolveRuleContribution(
	rule: AgentExtensionRule,
): Promise<RuleCompositionContribution> {
	if (rule.contribution) {
		try {
			const observation = await rule.contribution();
			const content = observation.content?.trim();
			// A rule that rendered NO content contributes NOTHING: it is not
			// a contributor, so it never appears in the document inventory.
			if (!content) {
				return { documents: [], complete: true };
			}
			return {
				content,
				documents: observation.documents,
				// The producer states whether EVERY contributing document was
				// observed. A producer that cannot attest completeness
				// reports an incomplete observation, and the composition
				// identity is then NOT minted.
				//
				// ACT-04 TERMINAL MICRO-AMENDMENT: a rendered contribution with an
				// EMPTY document inventory is NOT complete either. The producer
				// claims completeness, but there is no attributable document to
				// attest, so the rendered content cannot be tied to any document.
				// Completeness therefore requires BOTH the producer's explicit
				// attestation AND a nonempty attributable document inventory.
				complete:
					observation.complete !== false && observation.documents.length > 0,
			};
		} catch {
			// A provenance resolver must never affect model execution. A
			// failing atomic producer yields NO content and NO documents, so
			// the rule contributes nothing and the observation stays
			// incomplete rather than falsely complete.
			return { documents: [], complete: false };
		}
	}
	return resolveLegacyRuleContribution(rule);
}

function mergeSystemPromptRules(
	systemPrompt: string,
	rules: ReadonlyArray<string>,
): string {
	const base = systemPrompt.trim();
	const additional = rules
		.map((rule) => rule.trim())
		.filter(Boolean)
		.join("\n\n");
	if (base && additional) {
		return `${base}\n\n${additional}`;
	}
	return base || additional;
}

/**
 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
 * Extract the textual payload of an `AgentMessage.content` shape into a
 * single string suitable for projection into the model-boundary
 * privileged-instruction channel (`instructions` on `streamText` /
 * `generateText`).
 *
 * The producer side (`LocalRuntimeHost.executeAgentTurn`) only puts
 * `content: [{ type: "text", text: prompt }]` into a brand-gated
 * envelope, so the typical path is one text part. Mixed content
 * (e.g. an `image` part attached to a host continuation) is joined
 * by the textual parts in their original order; non-text parts are
 * omitted because the privileged-instruction channel is a string
 * and AI SDK v7 does not accept multi-part content there.
 *
 * Returns `undefined` when no textual payload can be extracted
 * (empty content, no text parts); the caller treats that as a
 * no-op and does not project into `instructions`.
 */
function extractAgentMessageText(
	content: AgentMessage["content"],
): string | undefined {
	const parts: string[] = [];
	for (const part of content) {
		if (part.type === "text") {
			parts.push(part.text);
		}
	}
	const joined = parts.join("\n").trim();
	return joined.length > 0 ? joined : undefined;
}

function isToolEnabledByPolicies(
	toolName: string,
	toolPolicies: AgentConfig["toolPolicies"],
): boolean {
	const globalPolicy = toolPolicies?.["*"] ?? {};
	const toolPolicy = toolPolicies?.[toolName] ?? {};
	return (
		{
			...globalPolicy,
			...toolPolicy,
		}.enabled !== false
	);
}

function filterToolsByPolicies(
	tools: AgentTool[],
	toolPolicies: AgentConfig["toolPolicies"],
): AgentTool[] {
	return tools.filter((tool) =>
		isToolEnabledByPolicies(tool.name, toolPolicies),
	);
}

function filterAvailableExtensionTools(
	tools: AgentTool[],
	toolPolicies: AgentConfig["toolPolicies"],
): AgentTool[] {
	return filterDisabledTools(filterToolsByPolicies(tools, toolPolicies));
}

function mergeRuntimeHooks(
	layers: Array<Partial<AgentRuntimeHooks> | undefined>,
): Partial<AgentRuntimeHooks> {
	const hooks = layers.filter(
		(layer): layer is Partial<AgentRuntimeHooks> => layer !== undefined,
	);
	if (hooks.length === 0) {
		return {};
	}

	return {
		beforeRun: async (ctx) => {
			let aggregate:
				| Awaited<ReturnType<NonNullable<AgentRuntimeHooks["beforeRun"]>>>
				| undefined;
			for (const hook of hooks) {
				const result = await hook.beforeRun?.(ctx);
				if (!result) continue;
				if (result.stop) return result;
				const appendContext = [aggregate?.appendContext, result.appendContext]
					.filter((value): value is string => Boolean(value?.trim()))
					.join("\n\n");
				aggregate = {
					...aggregate,
					...result,
					appendContext: appendContext || undefined,
				};
			}
			return aggregate;
		},
		afterRun: async (ctx) => {
			for (const hook of hooks) {
				await hook.afterRun?.(ctx);
			}
		},
		beforeModel: async (ctx) => {
			let request = ctx.request;
			let aggregate:
				| Awaited<ReturnType<NonNullable<AgentRuntimeHooks["beforeModel"]>>>
				| undefined;
			for (const hook of hooks) {
				const result = await hook.beforeModel?.({ ...ctx, request });
				if (!result) continue;
				if (result.stop) return result;
				aggregate = {
					...aggregate,
					...result,
					options: mergeModelOptions(aggregate?.options, result.options),
				};
				request = {
					...request,
					...(result.messages ? { messages: result.messages } : {}),
					...(result.tools ? { tools: result.tools } : {}),
					...(result.options
						? { options: mergeModelOptions(request.options, result.options) }
						: {}),
				};
			}
			return aggregate;
		},
		afterModel: async (ctx) => {
			for (const hook of hooks) {
				const result = await hook.afterModel?.(ctx);
				if (result?.stop) return result;
			}
			return undefined;
		},
		beforeTool: async (ctx) => {
			let input = ctx.input;
			let aggregate:
				| Awaited<ReturnType<NonNullable<AgentRuntimeHooks["beforeTool"]>>>
				| undefined;
			for (const hook of hooks) {
				const result = await hook.beforeTool?.({ ...ctx, input });
				if (!result) continue;
				if (result.stop || result.skip) return result;
				aggregate = { ...aggregate, ...result };
				if (Object.hasOwn(result, "input")) {
					input = result.input;
				}
			}
			return aggregate;
		},
		afterTool: async (ctx) => {
			let result = ctx.result;
			let aggregate:
				| Awaited<ReturnType<NonNullable<AgentRuntimeHooks["afterTool"]>>>
				| undefined;
			for (const hook of hooks) {
				const next = await hook.afterTool?.({ ...ctx, result });
				if (!next) continue;
				if (next.stop) return next;
				aggregate = { ...aggregate, ...next };
				if (next.result) {
					result = next.result;
				}
			}
			return aggregate;
		},
		onEvent: async (event) => {
			for (const hook of hooks) {
				await hook.onEvent?.(event);
			}
		},
		// ACT-CLINEMM-TOOL-EXECUTION-SEMANTICS-OUTCOME-PROJECTION01
		// (TES-OUT-01): fan out the typed runtime-outcome observation
		// seam. It was previously dropped here, so no host could ever
		// subscribe to the runtime's authoritative `ToolRuntimeOutcome`.
		//
		// READ-ONLY OBSERVATION: the hook's return value is ignored by
		// `AgentRuntime.notifyToolRuntimeOutcome`, so fanning it out
		// cannot influence tool execution, approval, or recovery.
		onToolRuntimeOutcome: async (ctx) => {
			for (const hook of hooks) {
				await hook.onToolRuntimeOutcome?.(ctx);
			}
		},
	};
}

// =============================================================================
// Public types
// =============================================================================

/**
 * Listener invoked for every legacy `AgentEvent` produced by the
 * session runtime. Use `subscribeEvents(listener)` — it returns an
 * `unsubscribe` function.
 */
export type SessionEventListener = (event: AgentEvent) => void;

/** Subset of host-side deps needed by the session orchestrator. */
export interface SessionRuntimeOrchestratorDeps {
	readonly logger?: BasicLogger;
	readonly telemetry?: ITelemetryService;
	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: optional read-only observation
	 * sink. When absent the orchestrator is observationally inert.
	 */
	readonly modelBehaviorTraceSink?: ModelBehaviorTraceSink;
	/**
	 * Test hook: override the `AgentRuntime` factory. Production
	 * callers leave this undefined and get the real `createAgentRuntime`.
	 */
	readonly createAgentRuntimeImpl?: (
		config: Parameters<typeof createAgentRuntime>[0],
	) => AgentRuntime;
}

/** Connection overrides applied via `updateConnection`. */
export type ConnectionOverrides = ConnectionUpdate;

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — THE SESSION-LEVEL TERMINAL
 * RECOVERY DISPOSITION.
 *
 * WHY THIS EXISTS
 * ---------------
 * The runtime's terminal recovery observation lives on the ACTIVE
 * `AgentRuntime` (`snapshot().lastError`). The production `SessionRuntime`
 * creates that runtime per run and CLEARS it on teardown
 * (`this.activeRuntime = null`), so the observation becomes UNAVAILABLE the
 * moment the run ends — before any subsequent host admission decision. A
 * host that only reads the live snapshot therefore loses the exhaustion fact
 * across the teardown boundary.
 *
 * WHAT IT IS — AND IS NOT
 * -----------------------
 * It is NOT a cached runtime snapshot and NOT a second recovery policy, budget
 * counter or authority. It is the runtime's OWN terminal decision, DERIVED
 * from the runtime's own decision history at the boundary where the run's
 * terminal disposition was actually committed (`terminal_application` with
 * `terminalOutcome: "applied"`), and RETAINED at session scope — scoped to
 * the execution ACTIVATION it belongs to.
 *
 * LIFECYCLE
 * ---------
 *   - ESTABLISHED when a run ends with an APPLIED terminal recovery decision.
 *   - ABSENT when the run ends without one (an ordinary completion, an
 *     operator cancel, a provider error — incumbent behaviour is unchanged).
 *   - SUPERSEDED (cleared) when a NEW execution activation begins: reaching
 *     that boundary IS the legitimate, explicitly authorized authority
 *     transition. An autonomous continuation that would renew an exhausted
 *     recovery authority is refused BEFORE that boundary by host admission.
 */
export interface SessionTerminalRecoveryDisposition {
	/**
	 * The runtime's own canonical, bounded terminal stop reason: the value its
	 * terminal authority concluded when it stopped the run.
	 */
	readonly stopReason: string;
	/**
	 * The runtime's own terminal evaluation that concluded the stop, when the
	 * runtime reported one. Never inferred or synthesized here.
	 */
	readonly terminalEvaluation?: ExecutionStagnationTerminalEvaluation;
	/**
	 * The runtime's own run identity (the execution activation) the
	 * disposition belongs to, when the runtime reported one.
	 */
	readonly runId?: string;
}

// =============================================================================
// SessionRuntime orchestrator
// =============================================================================

/**
 * Per-session orchestrator. Construct once per agent session; call
 * `run` / `continue` repeatedly. The class matches the subset of
 * runtime-facing session surface.
 */
export class SessionRuntime {
	private config: AgentConfig;
	private readonly agentId: string;
	private readonly parentAgentId?: string;
	private readonly logger?: BasicLogger;
	// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: read-only observation sink. The
	// orchestrator REPORTS the production loop-detector verdict and the
	// production compaction boundaries through it. No value is ever read
	// back, so the sink cannot influence execution.
	private readonly modelBehaviorTraceSink?: ModelBehaviorTraceSink;
	// §3.4.4 telemetry parity. Currently consumed by the MistakeTracker's
	// `onLimitTelemetry` hook (task.mistake_limit_reached); most other
	// runtime telemetry is emitted host-side from the agent event stream
	// (services/agent-events.ts).
	readonly telemetry?: ITelemetryService;
	private readonly conversation: ConversationStore;
	private readonly toolResultCache: ToolResultCache;
	private cacheableToolNames = new Set<string>();
	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
	 *
	 * The ACQUISITION-TIME provenance records captured at the tool boundary.
	 *
	 * They are keyed by canonical tool-call id and are applied to the
	 * canonical history at the CONVERSION boundary, which is where the
	 * agent's messages become the persisted transcript. A record attached to
	 * the persisted tool-result block is part of the DURABLE canonical
	 * history, so a session recreated from that file restores the evidence
	 * provenance with no in-memory handover.
	 */
	private readonly toolAcquisitions = new Map<string, ToolResultAcquisition>();
	private readonly maxCachedResultChars: number;
	private pendingTerminalError:
		| Extract<AgentEvent, { type: "error" }>
		| undefined;
	private readonly mistakeTracker: MistakeTracker;
	private readonly loopTracker: LoopDetectionTracker;
	/**
	 * True when `execution.loopDetection === false` at construction
	 * time. Loop inspection is skipped entirely — the tracker still
	 * exists for API compatibility but is never fed.
	 */
	private readonly loopDetectionDisabled: boolean;
	/**
	 * ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01).
	 *
	 * The host-supplied authoritative eligibility predicate, or `undefined`
	 * when the host supplied none. `undefined` means NOT eligible — the
	 * detector must never invent an exemption (I11).
	 *
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the predicate
	 * MAY additionally supply a reason-reporting companion. The incumbent
	 * boolean contract is UNCHANGED — a host that supplies only the boolean
	 * behaves exactly as before.
	 */
	private readonly isAuthorizedBoundedObservation:
		| ((call: { name: string; input: unknown }) => boolean)
		| undefined;
	/**
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
	 *
	 * The OPTIONAL reason-reporting companion to
	 * {@link isAuthorizedBoundedObservation}.
	 *
	 * When the host supplies it, the adjudicator consults it INSTEAD of the
	 * boolean predicate — never in addition to it — so the reported reason
	 * comes from the SAME evaluation that produced the decision. There is
	 * therefore NO second eligibility evaluation.
	 */
	private readonly describeObservationDecision:
		| ((call: { name: string; input: unknown }) => LoopObservationDecision)
		| undefined;
	// Host-owned provider request preparation. This runs immediately
	// before the model call so every loop iteration sees extension
	// message builders and API-safe normalization.
	readonly messageBuilder: MessageBuilder;
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the options used to
	 * construct the production `messageBuilder`, retained so the
	 * request-budget guard can construct an ISOLATED, short-lived builder
	 * for accounting-only projections. The production builder is never used
	 * for accounting because `buildForApi` carries sticky cross-call state.
	 */
	private readonly messageBuilderOptions: MessageBuilderOptions;
	/**
	 * Contribution registry that hosts extension-provided tools,
	 * commands, message builders, and providers. Lazily initialized
	 * on first run (parity with legacy `Agent.ensureExtensionsInitialized`
	 * at `packages/agents/src/agent.ts:1122-1147`).
	 */
	private readonly contributionRegistry: ContributionRegistry<
		AgentExtension,
		AgentTool,
		Message[]
	>;
	private extensionsInitialized = false;
	/**
	 * ACT-CLINEMM-HAA-05-03: the host's bounded admission decisions for the
	 * managed `afterTool` result-transformation class, in evaluation order.
	 * Populated only when the operator selected the managed route (an
	 * operator-owned `extensionHookAdmission` policy is present). Each entry
	 * carries the extension identity and a privacy-safe reason only.
	 */
	private extensionHookAdmissionDecisions: ExtensionHookAdmissionDecision[] =
		[];
	/**
	 * ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
	 * Per-run transient field that carries the trusted continuation
	 * directive extracted from a CORRECTION04-branded host envelope.
	 *
	 * Lifecycle:
	 *   - Set by `executeRunInternal` when `input.userMessage` is a
	 *     branded `AgentMessage` whose content the orchestrator
	 *     extracts.
	 *   - Read by `executeRunInternal` at the moment it composes the
	 *     model request — appended to `composeSystemPrompt`'s output
	 *     so it reaches the model on the top-level `instructions`
	 *     channel of `streamText` / `generateText` (AI SDK v7
	 *     privileged channel). NEVER plain in `messages[]`.
	 *   - Cleared by `resetConversationBoundaryTrackers` so a future,
	 *     unrelated turn does NOT inherit a stale privileged
	 *     instruction (per C8 / C20 / TRANSPORT-06).
	 *
	 * Trust gate: only `executeRunInternal` populates this field, and
	 * ONLY after `isHostRuntimeControlMessage(rawMessage)` returns
	 * `true`. The brand is the only producer; user / tool / file /
	 * forged metadata cannot reach this branch.
	 */
	private runtimeTrustedContinuationInstruction: string | undefined;
	private readonly listeners = new Set<SessionEventListener>();
	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: host-side observers that want
	 * the canonical recovery projection on every externally-meaningful
	 * transition. The host-only `TaskTelemetryTracker` subscribes here to
	 * drive the Task Header's cumulative recovery counter; the runtime's
	 * recovery-policy path never reads this stream (observation is not
	 * control — see bounded-recovery's C1.5 discipline).
	 *
	 * `runtime-state-changed` events with `event.snapshot.recovery` are
	 * forwarded here verbatim. The orchestrator does NOT mutate them;
	 * subscribers receive a frozen snapshot.
	 */
	private readonly recoveryListeners = new Set<
		(sessionId: string, recovery: AgentRuntimeRecoverySnapshot) => void
	>();
	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * canonical `AgentRuntimeEvent` listener registry. Every event the
	 * runtime dispatches reaches each listener, including
	 * `execution-state-changed` and `recovery-state-changed` (which
	 * `RuntimeEventAdapter.translate()` drops to `[]`).
	 *
	 * Semantics (see F1 plan freeze §1.1):
	 *   - zero buffering; new subscribers see only future events;
	 *   - exact-once per registered listener;
	 *   - event object passed verbatim (no copying, no invented fields);
	 *   - order matches `handleRuntimeEvent()` input order;
	 *   - per-listener try/catch isolation;
	 *   - idempotent unsubscribe.
	 */
	private readonly runtimeEventListeners = new Set<
		(event: AgentRuntimeEvent) => void
	>();
	private readonly createAgentRuntimeImpl: (
		config: Parameters<typeof createAgentRuntime>[0],
	) => AgentRuntime;

	/** Stable run id for the active run. */
	private activeRunId: string | null = null;
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the LAST KNOWN model request
	 * id for the active run, learned from the observation channel.
	 *
	 * It is ABSENT (never synthesized) when no model request was observed,
	 * so the run-terminal payload can say "no request was observed" instead
	 * of implying one.
	 */
	private lastKnownModelRequestId: string | undefined;
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the OBSERVED outcome of the
	 * last known model request.
	 *
	 * `undefined` means NO terminal provider event was observed — which the
	 * run-terminal payload reports as `in_flight_at_run_end` rather than as
	 * a provider failure.
	 */
	private lastKnownRequestOutcome: ModelBehaviorTraceRequestOutcome | undefined;
	/** True while a run is in flight. `canStartRun()` is the negation. */
	private running = false;
	/** True once `abort()` has been requested for the active run. */
	private abortRequested = false;
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the ORIGIN of the pending
	 * abort request.
	 *
	 * It is retained so a DEFERRED abort (one requested before the runtime
	 * reached `run-started`, and forwarded later at that existing lifecycle
	 * boundary) still reports the origin the ORIGINAL caller declared.
	 */
	private abortOrigin: AgentRuntimeAbortOrigin = "explicit_abort_request";
	/**
	 * ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01-CORRECTION-01 (W1):
	 * The producer-declared STOP AUTHORITY of the pending abort request.
	 *
	 * It is retained alongside the origin so a DEFERRED abort (one requested
	 * before the runtime reached `run-started`, and forwarded later at that
	 * existing lifecycle boundary) still reports the authority the ORIGINAL
	 * producer declared. The lifecycle boundary itself is PRESERVED: the
	 * abort is still forwarded at `run-started`, not earlier.
	 */
	private abortStopAuthority: AgentRuntimeStopAuthority | undefined;
	/** Last abort reason requested for the active run. */
	private abortReason: string | undefined;
	/** Reference to the current run's `AgentRuntime` so `abort` can forward. */
	private activeRuntime: AgentRuntime | null = null;
	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: the session-level terminal
	 * recovery disposition of the most recently ACTIVATED execution.
	 *
	 * It exists because the runtime's own terminal observation lives on
	 * `activeRuntime` — which is cleared on teardown. It is DERIVED from the
	 * runtime's actual terminal decision at the boundary where that decision
	 * was committed, it is SCOPED to the activation it belongs to, and it is
	 * SUPERSEDED only by a new execution activation. It never retains the
	 * `AgentRuntime` and it is not a copy of the runtime snapshot.
	 */
	private currentTerminalRecoveryDisposition:
		| SessionTerminalRecoveryDisposition
		| undefined;
	/** Promise returned from the current run so shutdown can await its drain. */
	private activeRunPromise: Promise<AgentResult> | null = null;
	/** Per-run `Agent → AgentEvent` adapter; `reset()` each run. */
	private readonly eventAdapter = new RuntimeEventAdapter();
	/** Session-shutdown gate — rejects late runs. */
	private shutdownCalled = false;
	/** Running tally of tool-call records for `AgentResult.toolCalls`. */
	private currentRunToolCalls: ToolCallRecord[] = [];
	/** Aggregated usage across the current run. */
	private currentRunUsage: LegacyAgentUsage = {
		inputTokens: 0,
		outputTokens: 0,
	};
	/** Tool-start timestamps for `ToolCallRecord.durationMs`. */
	private toolStartedAt = new Map<string, Date>();
	/** Tool-call input snapshot for `ToolCallRecord.input`. */
	private toolInputs = new Map<string, unknown>();
	/**
	 * Per-turn tool outcome counters used by the MistakeTracker wiring.
	 * Reset on every `turn-started` event; consumed on `turn-finished`
	 * to feed `mistakeTracker.record` when every tool call erred and no
	 * successful call landed. Matches legacy `agent.ts` tool-failure
	 * mistake-feed path (§3.4.6 + pre-Step-9 oracle lines 972-997).
	 */
	private currentTurnSuccessfulTools = 0;
	private currentTurnFailedTools = 0;
	private currentTurnFailureDetails: string[] = [];
	/**
	 * Serial queue for `MistakeTracker.record(...)` + loop-detection
	 * side-effects fired from the sync `handleRuntimeEvent` stream. The
	 * tracker's `record()` is async but the runtime event stream is
	 * synchronous, so we chain tracker work onto a promise and await it
	 * in `executeRun` before returning the `AgentResult`.
	 */
	private activeTrackerWork: Promise<void> = Promise.resolve();
	/** True when tracker logic has issued an abort for the active run. */
	private trackerAbortInFlight = false;
	/** Why the tracker stopped the run; returned as stop control from the hooks. */
	private trackerStopReason: string | undefined;
	private readonly handleExternalAbort = (): void => {
		this.abort(this.config.abortSignal?.reason);
	};

	constructor(config: AgentConfig, deps: SessionRuntimeOrchestratorDeps = {}) {
		this.config = config;
		this.agentId = `agent_${randomUUID()}`;
		this.parentAgentId = config.parentAgentId;
		this.logger = deps.logger ?? config.logger;
		this.telemetry = deps.telemetry ?? config.telemetry;
		// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: the observation sink is
		// resolved from the deps first, then the config. Both are optional;
		// when neither supplies one the runtime is observationally inert.
		this.modelBehaviorTraceSink =
			deps.modelBehaviorTraceSink ?? config.modelBehaviorTraceSink;
		// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the orchestrator wraps the
		// sink so it can learn the LAST KNOWN model request id and its
		// outcome from the SAME observation channel the runtime already
		// emits. There is no second emitter: the wrapper delegates to the
		// real sink and only records two scalars for the run-terminal
		// payload.
		//
		// The wrapper is only installed when a sink exists, so an
		// observationally-inert runtime stays inert.
		this.modelBehaviorTraceSink = this.wrapTraceSinkForRunTerminalFacts(
			this.modelBehaviorTraceSink,
		);
		this.createAgentRuntimeImpl =
			deps.createAgentRuntimeImpl ?? createAgentRuntime;

		this.conversation = new ConversationStore(config.initialMessages);
		// ACT-CLINEMM-DHP-03-02: the bounded cache remains the resident
		// optimization; the canonical result retained by THIS session's own
		// transcript is the durable recovery authority. The provider is lazy
		// and only consulted when no resident copy exists.
		this.toolResultCache = new ToolResultCache(
			config.sessionId ?? this.agentId,
			undefined,
			{
				canonicalOccurrences: () =>
					this.canonicalRecoveryOccurrences(),
			},
		);
		const messageBuilderOptions = getMessageBuilderOptionsFromEnv();
		this.maxCachedResultChars =
			messageBuilderOptions.maxToolResultChars ?? DEFAULT_MAX_TOOL_RESULT_CHARS;
		// ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the builder
		// options are retained so the request-budget guard can build an
		// ISOLATED, short-lived `MessageBuilder` for accounting purposes.
		//
		// `MessageBuilder.buildForApi` is STATEFUL: it carries sticky
		// cross-call state (`committedOutdatedRewrites`) and mutates it during
		// each build. Re-using the long-lived production builder for an
		// extra, accounting-only build could therefore change the result of a
		// LATER real build (stale-read rewriting decisions). A fresh builder
		// with the same options produces the same projection while leaving the
		// production builder completely untouched.
		this.messageBuilderOptions = messageBuilderOptions;
		this.messageBuilder = new MessageBuilder({
			...messageBuilderOptions,
			getToolResultRecovery: (result) =>
				this.cacheableToolNames.has(result.name ?? "")
					? { uri: this.toolResultCache.uriForResult(result) }
					: undefined,
		});
		this.contributionRegistry = createContributionRegistry<
			AgentExtension,
			AgentTool,
			Message[]
		>({
			extensions: config.extensions ? [...config.extensions] : [],
			setupContext: {
				session: config.extensionContext?.session,
				client: config.extensionContext?.client,
				user: config.extensionContext?.user,
				workspaceInfo: config.extensionContext?.workspace,
				automation: config.extensionContext?.automation,
				logger: config.extensionContext?.logger ?? this.logger,
				telemetry: config.extensionContext?.telemetry ?? this.telemetry,
			},
		});
		// Resolve + validate eagerly so `getExtensionRegistry()` is
		// callable before the first run (legacy parity with
		// `Agent` constructor at packages/agents/src/agent.ts:158-159).
		// `setup()` is deferred to `ensureExtensionsInitialized` on
		// the first run so async extension setup can't block the
		// constructor.
		this.contributionRegistry.resolve();
		this.contributionRegistry.validate();

		const maxMistakes = config.execution?.maxConsecutiveMistakes ?? 6;
		this.mistakeTracker = new MistakeTracker({
			maxConsecutiveMistakes: maxMistakes,
			onLimitReached: config.onConsecutiveMistakeLimitReached,
			onLimitTelemetry: (context) => {
				// Read connection fields from `this.config` at fire time so a
				// mid-session `updateConnection` is reflected in the event.
				captureMistakeLimitReached(this.telemetry, {
					ulid: this.config.sessionId ?? this.conversation.getConversationId(),
					model: this.config.modelId,
					provider: this.config.providerId,
					reason: context.reason,
					consecutiveMistakes: context.consecutiveMistakes,
					maxConsecutiveMistakes: context.maxConsecutiveMistakes,
					agentId: this.agentId,
					conversationId: this.conversation.getConversationId(),
					parentAgentId: this.parentAgentId,
					isSubagent: Boolean(this.parentAgentId),
				});
			},
			emit: (event) => this.emitLegacyEvent(event),
			log: (level, message, metadata) =>
				leveledLog(this.logger, level, message, metadata),
			agentId: this.agentId,
			getConversationId: () => this.conversation.getConversationId(),
			getActiveRunId: () => this.activeRunId ?? "",
			appendRecoveryNotice: (message, _reason) => {
				this.conversation.appendMessage({
					role: "user",
					content: [{ type: "text", text: message }],
				});
			},
		});
		const loopDetectionInput = config.execution?.loopDetection;
		this.loopDetectionDisabled = loopDetectionInput === false;
		const loopConfig: Partial<LoopDetectionConfig> | undefined =
			loopDetectionInput === false || loopDetectionInput === undefined
				? undefined
				: loopDetectionInput;
		this.loopTracker = new LoopDetectionTracker(loopConfig);
		// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01): retain the
		// host-supplied authoritative eligibility predicate. `undefined` means
		// the host supplied none, which means NOT eligible — the detector must
		// never invent an exemption (I11).
		this.isAuthorizedBoundedObservation =
			config.execution?.isAuthorizedBoundedObservation;
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the
		// OPTIONAL reason-reporting companion. When absent, the adjudicator
		// consults only the incumbent boolean predicate and the behavior is
		// exactly incumbent.
		this.describeObservationDecision =
			config.execution?.describeObservationDecision;
	}

	// -------------------------------------------------------------------
	// Accessors & state mutators
	// -------------------------------------------------------------------

	getAgentId(): string {
		return this.agentId;
	}

	getConversationId(): string {
		return this.conversation.getConversationId();
	}

	getMessages(): MessageWithMetadata[] {
		return this.conversation.getMessages();
	}

	/**
	 * ACT-CLINEMM-EAC-07-C1-DURABLE-COMPLETION-PROVENANCE-01:
	 *
	 * Append a HOST-OWNED, DISPLAY-ONLY record to the in-memory conversation so
	 * the incumbent whole-transcript persistence pass carries it to disk.
	 *
	 * Purpose-bound by construction: the caller is the local runtime host's
	 * persist-only authority seam, and the record it passes is built by
	 * `buildHeldCompletionProvenanceMessage` (displayOnly ⇒ inert for model
	 * request construction). This is NOT a generic transcript mutation API: it
	 * is the smallest write required to keep durable authority provenance from
	 * being lost to the next `agent.getMessages()` snapshot.
	 *
	 * Appending to the IN-MEMORY conversation — rather than persisting a
	 * spliced copy — is what conserves ordering: a concurrent assistant or
	 * tool-result persistence pass serializes `getMessages()`, which now
	 * includes this record, so the record cannot be overwritten by a lost
	 * update.
	 */
	appendDisplayOnlyMessage(message: MessageWithMetadata): void {
		this.conversation.appendMessage(message);
	}

	/** True when no run is currently active and the session is not shut down. */
	canStartRun(): boolean {
		return !this.running && !this.activeRunPromise && !this.shutdownCalled;
	}

	/**
	 * Snapshot of the contribution registry (tools, commands, and other
	 * extension contributions).
	 *
	 * Before the first run, the registry is in the `validate` phase:
	 * extensions are validated but their `setup()` callbacks have not
	 * run yet, so the snapshot only reflects eagerly-declared
	 * contributions. After the first `run()`/`continue()`, the
	 * registry is initialized (§`ensureExtensionsInitialized`), and
	 * the snapshot reflects everything extensions registered via
	 * `api.registerTool` / `registerCommand` / `registerMessageBuilder`
	 * / `registerProvider` / `registerAutomationEventType`.
	 */
	getExtensionRegistry(): AgentExtensionRegistry<AgentTool, Message[]> {
		return this.contributionRegistry.getRegistrySnapshot();
	}

	/**
	 * ACT-CLINEMM-HAA-05-03: the host's recorded admission decisions for the
	 * managed `afterTool` result-transformation contribution class.
	 *
	 * Empty when the operator did not select the managed route (LEGACY mode
	 * is outside this capability-qualified domain). Each entry is the
	 * bounded identity + privacy-safe reason only.
	 */
	getExtensionHookAdmissionDiagnostics(): readonly ExtensionHookAdmissionDecision[] {
		return this.extensionHookAdmissionDecisions.map((decision) => ({
			...decision,
		}));
	}

	/** Append additional tools to every subsequent turn's runtime config. */
	addTools(tools: AgentTool[]): void {
		if (tools.length === 0) {
			return;
		}
		const existing = new Set(this.config.tools.map((tool) => tool.name));
		const merged = [...this.config.tools];
		for (const tool of tools) {
			if (!existing.has(tool.name)) {
				merged.push(tool);
				existing.add(tool.name);
			}
		}
		this.config = { ...this.config, tools: merged };
	}

	/** Mutate provider / reasoning fields for subsequent runs. */
	updateConnection(overrides: ConnectionOverrides): void {
		const updates = normalizeConnectionUpdate(overrides);
		const next: AgentConfig = { ...this.config };
		if (updates.providerId !== undefined) next.providerId = updates.providerId;
		if (updates.modelId !== undefined) next.modelId = updates.modelId;
		if (updates.apiKey !== undefined) next.apiKey = updates.apiKey;
		if (updates.baseUrl !== undefined) next.baseUrl = updates.baseUrl;
		if (updates.headers !== undefined) next.headers = updates.headers;
		if (updates.providerConfig !== undefined)
			next.providerConfig = updates.providerConfig;
		if (Object.hasOwn(updates, "reasoningEffort")) {
			next.reasoningEffort = updates.reasoningEffort ?? undefined;
		}
		if (Object.hasOwn(updates, "thinkingBudgetTokens")) {
			next.thinkingBudgetTokens = updates.thinkingBudgetTokens ?? undefined;
		}
		if (Object.hasOwn(updates, "thinking")) {
			next.thinking = updates.thinking ?? undefined;
			if (updates.thinking === false || updates.thinking === null) {
				next.reasoningEffort = undefined;
				next.thinkingBudgetTokens = undefined;
			}
		}
		this.config = next;
	}

	clearHistory(): void {
		this.conversation.clearHistory();
		this.resetConversationBoundaryTrackers();
	}

	restore(messages: readonly MessageWithMetadata[]): void {
		this.conversation.restore(messages);
		this.resetConversationBoundaryTrackers();
	}

	private resetConversationBoundaryTrackers(): void {
		this.toolResultCache.clear();
		this.messageBuilder.resetConversationState();
		this.mistakeTracker.reset();
		this.loopTracker.reset();
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
		// Per-run transient field (C8 / C20). Cleared on every
		// boundary reset so a future, unrelated run does NOT inherit a
		// stale privileged instruction from a previous resumed turn.
		// This is the only place that clears the field besides `run()`
		// below (which calls `resetForRun` → boundary reset → here).
		this.runtimeTrustedContinuationInstruction = undefined;
	}

	// -------------------------------------------------------------------
	// Event subscription (legacy shape)
	// -------------------------------------------------------------------

	/**
	 * Subscribe to **legacy** `AgentEvent`s. The session runtime
	 * translates the new `AgentRuntimeEvent` stream via
	 * `RuntimeEventAdapter` before fanout, so consumers see the
	 * pre-swap shape.
	 */
	subscribeEvents(listener: SessionEventListener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	/**
	 * ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: subscribe to canonical
	 * recovery-state transitions. The runtime emits a single
	 * `recovery-state-changed` event per externally-meaningful change,
	 * with the canonical `AgentRuntimeRecoverySnapshot` projected onto
	 * `event.snapshot.recovery`. The session runtime forwards that
	 * projection to every registered listener.
	 *
	 * This is a **side-channel** for host-side telemetry consumers
	 * only. The runtime's recovery-policy path does NOT read this
	 * stream (observation is not control). Subscribers MUST NOT
	 * influence recovery behavior; they may only mirror state.
	 *
	 * Returns an unsubscribe function.
	 */
	subscribeRecoveryStateChange(
		listener: (
			sessionId: string,
			recovery: AgentRuntimeRecoverySnapshot,
		) => void,
	): () => void {
		this.recoveryListeners.add(listener);
		return () => {
			this.recoveryListeners.delete(listener);
		};
	}

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
	 * subscribe to raw `AgentRuntimeEvent`s from this session's
	 * runtime. This is the **canonical** seam: every event the
	 * runtime dispatches is delivered, including the
	 * `execution-state-changed` and `recovery-state-changed` events
	 * which `RuntimeEventAdapter.translate()` drops to `[]`.
	 *
	 * Parallel to:
	 *   - `subscribeEvents(listener)`           — legacy `AgentEvent`s
	 *   - `subscribeRecoveryStateChange(listener)` — recovery snapshot only
	 *
	 * Listeners are observation-only; nothing on the recovery-policy,
	 * task-control, or tool-execution path reads from them.
	 *
	 * Returns an unsubscribe function. Calling unsubscribe more than
	 * once is harmless (idempotent — Set.delete returns false on miss).
	 */
	subscribeRuntimeEvents(
		listener: (event: AgentRuntimeEvent) => void,
	): () => void {
		this.runtimeEventListeners.add(listener);
		return () => {
			this.runtimeEventListeners.delete(listener);
		};
	}

	// -------------------------------------------------------------------
	// Abort / shutdown
	// -------------------------------------------------------------------

	/**
	 * ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-F1-CANONICAL-RUNTIME-EVENT-SEAM01-ELM-02F-CORRECTION01:
	 * Returns the canonical `AgentRuntime.snapshot()` of the currently
	 * active `AgentRuntime` instance for this session, if any. The
	 * `AgentRuntime` is created per `run()` and cleared on drain, so
	 * there is no live snapshot between runs or after `stop()` /
	 * `dispose()`; in those gaps this returns `undefined` and the
	 * canonical arbiter source falls back to the legacy mirror.
	 *
	 * This is the single load-bearing producer of the canonical
	 * arbiter source that ELM-02F-CORRECTION01 unblocks. The
	 * `LocalRuntimeHost.getActiveRuntimeSnapshot(sessionId)` proxy
	 * reaches this method through `ActiveSession.agent.snapshot?.()`,
	 * so the production chain is `?.()`-only (CONTRACT_2) and the
	 * two absence states (Hub/Remote host absent vs Local active
	 * but no agent instance) collapse to the same legacy fallback.
	 */
	snapshot(): LiveAgentRuntimeStateSnapshot | undefined {
		return this.activeRuntime?.snapshot();
	}

	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
	 *
	 * THE CAPTURE-TIME DECISION SNAPSHOT.
	 *
	 * It returns the incumbent DEC-01 decision history and accounting of
	 * the currently active `AgentRuntime` instance for this session, if any.
	 *
	 * It exists so a MANUAL incident capture, taken while the task is
	 * still EXECUTING, carries the ACTUAL CURRENTLY RETAINED decision
	 * evidence — the same evidence the terminal boundary already carries,
	 * obtained without waiting for a controlled stop.
	 *
	 * It is a READ. The `AgentRuntime` method it reaches appends no
	 * record, re-runs no classifier, advances no counter, consumes no
	 * recovery allowance and drains nothing.
	 *
	 * It returns `undefined` when there is no live runtime to observe:
	 * between runs, after `stop()` / `dispose()`, or when the session is
	 * not active on this host. The caller MUST report that as runtime
	 * unavailability and MUST NEVER substitute an older snapshot for it.
	 */
	executionStagnationDecisionSnapshot():
		| ExecutionStagnationDecisionSnapshot
		| undefined {
		return this.activeRuntime?.executionStagnationDecisionSnapshot?.();
	}

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — THE SESSION-LEVEL
	 * TERMINAL RECOVERY DISPOSITION READ.
	 *
	 * Returns the terminal recovery disposition of the most recently
	 * ACTIVATED execution, when that execution ended with an APPLIED terminal
	 * recovery decision. It is READ-ONLY and `?.()`-only exactly like
	 * `snapshot()` / `executionStagnationDecisionSnapshot()`: a session that
	 * holds no such disposition reports `undefined`, and absence is never
	 * rendered as an exhausted authority.
	 *
	 * Unlike `snapshot()`, the read REMAINS AVAILABLE between runs and after
	 * the run's `activeRuntime` was cleared — because the disposition is
	 * session-scoped and derived from the runtime's actual terminal decision
	 * at the moment that decision was committed. A new execution activation
	 * supersedes it; an autonomous continuation that could renew an exhausted
	 * recovery authority never reaches that activation (host admission
	 * refuses it).
	 */
	terminalRecoveryDisposition():
		| SessionTerminalRecoveryDisposition
		| undefined {
		return this.currentTerminalRecoveryDisposition;
	}

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 — DERIVE THE DISPOSITION FROM
	 * THE RUNTIME'S OWN TERMINAL DECISION.
	 *
	 * The runtime's decision history records the terminal disposition at the
	 * boundary that actually committed it (`terminal_application` with
	 * `terminalOutcome: "applied"` and the canonical bounded `stopReason`).
	 * That record — not a cached snapshot, not the free-form error text and not
	 * a policy this orchestrator re-evaluates — is the authority.
	 *
	 * L07/R07 CAPTURE-BOUNDARY REPAIR (P0 AUTHORITY CONSERVATION): the
	 * diagnostic decision-snapshot read is EVIDENCE COLLECTION, not the only
	 * record of an APPLIED decision. When that read is unavailable,
	 * `capture_failed` or throws, the runtime's OWN AUTHORITATIVE TERMINAL
	 * OUTCOME (the run's terminal result + the runtime's own terminal state at
	 * this teardown boundary) still holds the applied decision. Losing an
	 * applied exhaustion solely because observation collection failed would
	 * renew an exhausted recovery authority at host admission, so the
	 * disposition is derived from that authoritative outcome instead. No
	 * policy is re-evaluated, no counter is invented and nothing is inferred
	 * from a status alone: the fallback requires BOTH the run's own terminal
	 * result being `aborted` AND the runtime's own terminal state publishing
	 * the canonical `EXECUTION_STAGNATION_TERMINATION_REASON`.
	 *
	 * ABSENCE IS ABSENCE: no policy, no decision history, a disabled policy, a
	 * capture failure WITH no applied exhaustion terminal outcome, or a run
	 * that ended without an APPLIED terminal recovery decision all yield
	 * `undefined`. Nothing is inferred from the mere presence of a policy or
	 * from the terminal status.
	 */
	private deriveTerminalRecoveryDisposition(
		runtime: AgentRuntime,
		terminalOutcome?: { readonly status?: string },
	): SessionTerminalRecoveryDisposition | undefined {
		const fromDecisionEvidence = this.deriveDispositionFromDecisionEvidence(runtime);
		if (fromDecisionEvidence !== undefined) {
			return fromDecisionEvidence;
		}
		return this.deriveDispositionFromAuthoritativeTerminalOutcome(runtime, terminalOutcome);
	}

	/**
	 * The diagnostic decision-evidence derivation (the incumbent FIRST source).
	 * It returns `undefined` whenever the evidence is absent, `capture_failed`
	 * or the read throws — never a fabricated disposition.
	 */
	private deriveDispositionFromDecisionEvidence(
		runtime: AgentRuntime,
	): SessionTerminalRecoveryDisposition | undefined {
		try {
			const snapshot = runtime.executionStagnationDecisionSnapshot?.();
			if (!snapshot || snapshot.availability === "capture_failed") {
				return undefined;
			}
			const records = snapshot.records ?? [];
			for (let index = records.length - 1; index >= 0; index -= 1) {
				const record = records[index];
				if (
					record?.kind !== "terminal_application" ||
					record.terminalOutcome !== "applied" ||
					typeof record.stopReason !== "string" ||
					record.stopReason.length === 0
				) {
					continue;
				}
				return {
					stopReason: record.stopReason,
					...(record.terminalEvaluation !== undefined
						? { terminalEvaluation: record.terminalEvaluation }
						: {}),
					...(snapshot.runId !== undefined ? { runId: snapshot.runId } : {}),
				};
			}
			return undefined;
		} catch {
			// A failure to read the diagnostic evidence must never interrupt the
			// run teardown. It falls through to the authoritative terminal
			// outcome below, and leaves the disposition ABSENT when that outcome
			// is not an applied exhaustion either — never fabricated.
			return undefined;
		}
	}

	/**
	 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07 CAPTURE-BOUNDARY
	 * REPAIR — THE AUTHORITATIVE TERMINAL OUTCOME DERIVATION.
	 *
	 * This is the FALLBACK source the diagnostic capture must not be able to
	 * silently erase. It READS BACK what the runtime's own terminal authority
	 * already committed for THIS activation:
	 *
	 *   - the run's own terminal result (`status: "aborted"`), AND
	 *   - the runtime's own terminal state at this teardown boundary
	 *     (`snapshot().lastError`), which the runtime's terminal authority set
	 *     to the canonical, bounded `EXECUTION_STAGNATION_TERMINATION_REASON`.
	 *
	 * Both must hold: a status alone is never enough, and no policy, threshold
	 * or recovery counter is evaluated here. When either is absent the result
	 * is `undefined` — ordinary completions, operator cancellations and
	 * provider failures keep the incumbent absence.
	 */
	private deriveDispositionFromAuthoritativeTerminalOutcome(
		runtime: AgentRuntime,
		terminalOutcome?: { readonly status?: string },
	): SessionTerminalRecoveryDisposition | undefined {
		try {
			const live = runtime.snapshot?.();
			const status = terminalOutcome?.status ?? live?.status;
			if (status !== "aborted") {
				return undefined;
			}
			if (live?.lastError !== EXECUTION_STAGNATION_TERMINATION_REASON) {
				return undefined;
			}
			return {
				stopReason: EXECUTION_STAGNATION_TERMINATION_REASON,
				...(live?.runId !== undefined ? { runId: live.runId } : {}),
			};
		} catch {
			// A failure to read the runtime's terminal state must never
			// interrupt the run teardown, and never fabricates a disposition.
			return undefined;
		}
	}
	notifyPendingUserMessage(): void {
		this.activeRuntime?.notifyPendingUserMessage();
	}

	/**
	 * Request that the active run be aborted.
	 *
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: `origin` declares WHICH
	 * production seam requested the termination. It is forwarded to the
	 * agent runtime, which records it as the abort-ORIGIN event.
	 *
	 * The default is `explicit_abort_request`: this method is the public
	 * abort API, so a caller that does not declare an origin is — by
	 * definition — a host / caller request.
	 */
	abort(
		reason?: unknown,
		origin: AgentRuntimeAbortOrigin = "explicit_abort_request",
		stopAuthority?: AgentRuntimeStopAuthority,
	): void {
		const message =
			typeof reason === "string"
				? reason
				: reason instanceof Error
					? reason.message
					: reason === undefined
						? undefined
						: String(reason);
		this.abortRequested = true;
		this.abortReason = message;
		this.abortOrigin = origin;
		this.abortStopAuthority = stopAuthority;
		if (this.activeRunPromise) {
			/**
			 * Why this exists in hub mode:
			 *
			 * The TUI and the runtime are not always in the same process. In hub
			 * mode, the visible TUI talks to a shared daemon over websocket. When the
			 * user sends a prompt, the TUI sends a "start this run" command to the
			 * daemon. The daemon starts the AgentRuntime and stores the promise for
			 * that run as `activeRunPromise`.
			 *
			 * If the user presses Escape, the TUI sends a separate "cancel the
			 * current run" command to the daemon. Cancelling a run means aborting the
			 * AgentRuntime. That is supposed to interrupt the provider stream or any
			 * other in-flight async work, and the normal way that interruption shows
			 * up in JavaScript is a rejected promise. That rejection is not a bug by
			 * itself. It is the expected result of the user saying "stop this
			 * request."
			 *
			 * The important detail is that the rejection is already handled by the
			 * code path that started the run. The original "start this run" command
			 * is still awaiting `sessionHost.send(...)`, and that await is what
			 * should eventually turn the run result or run error into a reply/event
			 * for the client.
			 *
			 * The problem we hit was a timing gap inside the daemon process. The
			 * separate cancel command can call `activeRuntime.abort(message)` while
			 * the original start command is still waiting elsewhere. The abort can
			 * make `activeRunPromise` reject immediately. If the runtime reports that
			 * rejection before the original start command observes it, Node/Bun can
			 * briefly classify it as an `unhandledRejection`.
			 *
			 * In the hub daemon, `unhandledRejection` is fatal. That is normally the
			 * right policy because real unhandled errors should not be ignored. But
			 * for this cancellation path it meant Escape could kill the daemon even
			 * though the run error was expected and the original start command was
			 * still responsible for handling it. After the daemon died, the next
			 * prompt looked like it started loading, then silently stalled because
			 * the TUI was talking to a dead runtime process.
			 *
			 * This `.catch()` is not the real application-level error handling. It is
			 * only a local safety observer attached before we trigger the abort, so
			 * the daemon does not mistake an expected cancellation rejection for a
			 * process crash. We do not replace `activeRunPromise`, await this catch,
			 * or convert the rejection into success. The original start command, and
			 * any other caller awaiting `run()` / `continue()`, still receives the
			 * same result or error it would have received without this observer.
			 */
			void this.activeRunPromise.catch(() => {});
		}
		this.activeRuntime?.abort(message, origin, stopAuthority);
	}

	/** Shut the session down after any active run drains. */
	async shutdown(_reason?: string, _timeoutMs?: number): Promise<void> {
		if (this.running) {
			if (!this.abortRequested || !this.activeRunPromise) {
				throw new SessionRunInProgressError(this.agentId);
			}
			await this.activeRunPromise;
		}
		if (this.shutdownCalled) {
			return;
		}
		this.shutdownCalled = true;
		this.toolResultCache.clear();
	}

	// -------------------------------------------------------------------
	// Run / continue
	// -------------------------------------------------------------------

	run(
		userMessage: AgentMessage | string,
		userImages?: string[],
		userFiles?: string[],
	): Promise<AgentResult> {
		const rejection = this.getRunAdmissionError();
		if (rejection) return Promise.reject(rejection);
		this.conversation.resetForRun();
		this.resetConversationBoundaryTrackers();
		return this.executeRun({
			userMessage,
			userImages,
			userFiles,
			isContinue: false,
		});
	}

	continue(
		userMessage?: AgentMessage | string,
		userImages?: string[],
		userFiles?: string[],
	): Promise<AgentResult> {
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
		// Clear the per-run transient field before `continue()` so
		// a stale privileged instruction cannot leak across continues
		// within the same session (C8 / C20 / TRANSPORT-06). `run()`
		// already calls `resetConversationBoundaryTrackers`, but
		// `continue()` does not — this explicit clear closes the gap.
		// A new brand-gated envelope reaching the trusted seam on the
		// next turn will repopulate the field; no envelope reaches
		// `continue()` from the trusted host seam today.
		this.runtimeTrustedContinuationInstruction = undefined;
		const rejection = this.getRunAdmissionError();
		if (rejection) return Promise.reject(rejection);
		// ACT-CLINEMM-EXECUTION-STOP-AND-RESUME-REPAIR-01 (ESR-R01):
		// EPOCH-LOCAL REPETITION STATE. A newly admitted execution epoch
		// starts a FRESH repetition episode, so the loop tracker's
		// consecutive-identical-call state must not carry over from the
		// epoch that ended before this one.
		//
		// Concrete defect this repairs: an execution that escalated at the
		// incumbent threshold and ABORTED left the counter at the
		// threshold, and the resumed execution — whose very first identical
		// call was adjudicated against the retained count — escalated again
		// at iteration 1 (incident `manual-incident-mxjqp61u-1-adbhcf`,
		// epoch 20: one model request, one tool start, no tool finish).
		//
		// WHY THIS EXACT OPERATION AND THIS EXACT PLACE
		// ---------------------------------------------
		//   - `run()` already resets through
		//     `resetConversationBoundaryTrackers()`; that broader helper is
		//     deliberately NOT used here, because it also clears the
		//     tool-result cache, the conversation projection state and the
		//     mistake tracker, none of which a Resume is allowed to discard.
		//     `loopTracker.reset()` removes EXACTLY the episode-local
		//     repetition state and nothing else.
		//   - It runs AFTER the admission guard, so a rejected continuation
		//     (already running, or shutdown) never touches detector state.
		//   - It runs BEFORE `executeRun`, so the reset is in force before
		//     the first tool adjudication of the new epoch.
		//   - It does not exempt an INTERNAL continuation: the auth-retry
		//     inside `executeRunWithAuthRetry` re-enters `executeRunInternal`
		//     directly and never passes through here, so a repetition that
		//     spans a retried attempt is still counted as one episode.
		//
		// Reset a repetition episode — NOT execution authority. Task-global
		// state (resource entitlement, recovery accounting, operator Stop,
		// logical-request admissions) is untouched.
		this.loopTracker.reset();
		return this.executeRun({
			userMessage,
			userImages,
			userFiles,
			isContinue: true,
		});
	}

	// -------------------------------------------------------------------
	// Private implementation
	// -------------------------------------------------------------------

	/**
	 * The effective instruction composition and its provenance.
	 *
	 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the composition seam is the
	 * ONE place where the ACTUAL consumed instruction content is in hand, so
	 * it is the ONE place where the composition identity can be computed
	 * faithfully.
	 *
	 * The documents are collected from the SAME registered rules, in the SAME
	 * effective order, and from the SAME live snapshot the rule content is
	 * rendered from — so the recorded documents always describe the selection
	 * that was actually composed.
	 */
	private async composeSystemPrompt(
		availableToolNames: ReadonlySet<string>,
	): Promise<{
		systemPrompt: string;
		instructionProvenance?: InstructionCompositionProvenance;
	}> {
		const rules: string[] = [];
		const documents: InstructionDocumentProvenance[] = [];
		// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the
		// observation is complete only when EVERY rendered contribution was
		// fully attributed to observed documents.
		let complete = true;
		for (const rule of this.contributionRegistry.getRegisteredRules()) {
			if (
				rule.whenToolAvailable &&
				!availableToolNames.has(rule.whenToolAvailable)
			) {
				continue;
			}
			// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): ONE
			// atomic resolution yields the rendered content AND the document
			// provenance together, so the content and the provenance can never
			// be attributed to different snapshots.
			const contribution = await resolveRuleContribution(rule);
			if (contribution.content) {
				rules.push(contribution.content);
			}
			if (contribution.documents.length > 0) {
				documents.push(...contribution.documents);
			}
			if (!contribution.complete) {
				complete = false;
			}
		}
		// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
		// Compose the trusted continuation onto the system prompt at
		// model-request build time. The transient field is set ONLY by
		// `executeRunInternal` after a positive
		// `isHostRuntimeControlMessage(rawMessage)` check, and is
		// cleared by `resetConversationBoundaryTrackers` so a future
		// unrelated turn cannot inherit it (per C8 / C20).
		//
		// Deterministic ordering: base + extension rules + trusted
		// continuation. The continuation is appended LAST so the host's
		// privileged directive shadows extension-provided guidance on the
		// rare conflict — the trusted seam is the most authoritative
		// producer for this turn.
		const baseWithRules = mergeSystemPromptRules(
			this.config.systemPrompt,
			rules,
		);
		const continuation = this.runtimeTrustedContinuationInstruction;
		const systemPrompt = continuation
			? mergeSystemPromptRules(baseWithRules, [continuation])
			: baseWithRules;
		// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the
		// composition identity is computed from the ORDERED contributing
		// documents and their CONSUMED content digests, and is minted ONLY
		// when the observation was COMPLETE. When no document could be
		// observed the provenance is explicitly UNAVAILABLE; when only some
		// contributing documents could be observed the provenance is
		// explicitly PARTIAL and carries NO identity — a digest over an
		// incomplete inventory would falsely attribute a composition.
		return {
			systemPrompt,
			instructionProvenance: buildInstructionCompositionProvenance(documents, {
				complete,
			}),
		};
	}

	private getRunAdmissionError(): Error | undefined {
		if (this.shutdownCalled)
			return new Error(
				`SessionRuntime.run called after shutdown (agentId=${this.agentId})`,
			);
		if (this.running || this.activeRunPromise)
			return new Error(
				`SessionRuntime state is "running"; call canStartRun() first (agentId=${this.agentId})`,
			);
		return undefined;
	}

	private executeRun(input: {
		userMessage?: AgentMessage | string;
		userImages?: string[];
		userFiles?: string[];
		isContinue: boolean;
	}): Promise<AgentResult> {
		let activePromise!: Promise<AgentResult>;
		activePromise = this.executeRunWithAuthRetry(input)
			.then(
				(result) => {
					if (result.finishReason === "error") {
						this.recordTerminalError(result.text, "result");
						return { ...result, messages: this.conversation.getMessages() };
					}
					this.pendingTerminalError = undefined;
					return result;
				},
				(error: unknown) => {
					this.recordTerminalError(
						error instanceof Error ? error.message : String(error),
						"thrown",
					);
					throw error;
				},
			)
			.finally(() => {
				if (this.activeRunPromise === activePromise) {
					this.activeRunPromise = null;
				}
			});
		this.activeRunPromise = activePromise;
		return activePromise;
	}

	private recordTerminalError(
		message: string,
		source: "result" | "thrown",
	): void {
		this.conversation.appendMessage({
			id: `error_${crypto.randomUUID()}`,
			role: "assistant",
			content: [{ type: "text", text: message }],
			ts: Date.now(),
			metadata: { displayOnly: true, displayRole: "error" },
			modelInfo: { id: this.config.modelId, provider: this.config.providerId },
		});
		const event = this.pendingTerminalError;
		this.pendingTerminalError = undefined;
		this.emitLegacyEvent(
			event?.error.message === message
				? event
				: {
						type: "error",
						error: new Error(message),
						recoverable: false,
						iteration: 0,
					},
		);
		// Count terminal visible failures without collecting provider error text,
		// prompts, credentials, or transcript content.
		try {
			captureSessionErrorRecorded(this.telemetry, {
				sessionId: this.config.sessionId,
				provider: this.config.providerId,
				model: this.config.modelId,
				source,
			});
		} catch {
			// Telemetry must not prevent the transcript from being returned/saved.
		}
	}

	/**
	 * Retry a run once when it failed with an auth-like error and the host
	 * refreshed credentials via `config.onAuthError`. The failed attempt's
	 * trail is already persisted to the conversation store, so the retry
	 * continues from where the stream died instead of replaying the run.
	 */
	private async executeRunWithAuthRetry(input: {
		userMessage?: AgentMessage | string;
		userImages?: string[];
		userFiles?: string[];
		isContinue: boolean;
	}): Promise<AgentResult> {
		const result = await this.executeRunInternal(input);
		if (
			result.finishReason !== "error" ||
			!this.config.onAuthError ||
			!isLikelyAuthError(result.text)
		) {
			return result;
		}
		const refreshed = await this.config.onAuthError().catch(() => false);
		if (!refreshed) {
			return result;
		}
		const retryResult = await this.executeRunInternal({ isContinue: true });
		captureAuthRunRetry(this.telemetry, this.config.providerId, {
			recovered: retryResult.finishReason !== "error",
		});
		return retryResult;
	}

	private async executeRunInternal(input: {
		userMessage?: AgentMessage | string;
		userImages?: string[];
		userFiles?: string[];
		isContinue: boolean;
	}): Promise<AgentResult> {
		if (this.shutdownCalled) {
			throw new Error(
				`SessionRuntime.run called after shutdown (agentId=${this.agentId})`,
			);
		}
		if (this.running) {
			throw new Error(
				`SessionRuntime state is "running"; call canStartRun() first (agentId=${this.agentId})`,
			);
		}
		this.running = true;
		this.abortRequested = false;
		this.abortReason = undefined;
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: a NEW execution
		// activation SUPERSEDES the previous activation's terminal recovery
		// disposition. Reaching this boundary IS the legitimate, explicitly
		// authorized authority transition: every autonomous continuation that
		// could renew an exhausted recovery authority is refused BEFORE this
		// boundary at host admission, and the disposition is re-derived from
		// THIS activation's own terminal decision when it ends.
		this.currentTerminalRecoveryDisposition = undefined;
		this.activeRunId = `run_${Date.now()}_${Math.random()
			.toString(36)
			.slice(2, 8)}`;
		// Lazily initialize contribution-registry extensions on the
		// first run, before runtime construction.
		await this.initializeExtensions();
		this.eventAdapter.reset();
		this.currentRunToolCalls = [];
		this.currentRunUsage = { inputTokens: 0, outputTokens: 0 };
		this.toolStartedAt.clear();
		this.toolInputs.clear();
		this.currentTurnSuccessfulTools = 0;
		this.currentTurnFailedTools = 0;
		this.currentTurnFailureDetails = [];
		this.activeTrackerWork = Promise.resolve();
		this.trackerAbortInFlight = false;
		this.trackerStopReason = undefined;

		const startedAt = new Date();
		const effectiveUserMessage = input.userMessage;

		// Append the user turn (if any) to the conversation store. This
		// must happen BEFORE we snapshot `initialMessages` below so the
		// runtime sees the user message as part of its seed — we then
		// pass an empty input to `runtime.run()` so the runtime does not
		// append the message a second time (AgentRuntime.execute treats
		// a falsy input as "no additional messages", per
		// packages/agents/src/agent-runtime.ts normalizeInput path).
		if (effectiveUserMessage !== undefined) {
			// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION04-PRIVATE-BRAND:
			// Promotion to the privileged instruction role is gated ONLY
			// on the WeakSet brand
			// (`isHostRuntimeControlMessage(rawMessage)`). The
			// `metadata.runtimeAuthority` string is plain provenance and
			// is NEVER a promotion predicate — a user-supplied envelope
			// that reaches `SessionRuntime.run(AgentMessage)` directly
			// can set any metadata string but cannot be registered into
			// the module-private WeakSet (the WeakSet reference is
			// module-internal; the @cline/core barrel does NOT export
			// `markHostRuntimeControl`). The metadata discriminator was
			// retained through CORRECTION02 as the authentication bit;
			// the reviewer's halt
			// `HALT_MODEL_PRIVILEGE_EVIDENCE_NOT_EXECUTED` showed that
			// the metadata is forgeable.
			//
			// CORRECTION03 attempted a `Symbol.for(...)` brand. The
			// reviewer's halt `HALT_RUNTIME_CONTROL_BRAND_FORGEABLE`
			// correctly identified that `Symbol.for(key)` returns the
			// runtime-wide registry symbol for `key`, so any attacker
			// can reconstruct the brand via
			// `Object.defineProperty(message, Symbol.for(key), {value: true})`.
			// CORRECTION04 replaces that with a module-private WeakSet —
			// no string key, no exported Symbol, no reconstructable
			// credential. The verification is `privateBrands.has(message)`.
			if (typeof effectiveUserMessage === "object") {
				const rawMessage = effectiveUserMessage;
				// Brand is authoritative. No fallback to metadata.
				const isHostRuntimeControl = isHostRuntimeControlMessage(rawMessage);
				// ACT-CLINEMM-P0-COMPLETION-CONTINUATION-CONTROL-AUTHORITY01-CORRECTION05-INSTRUCTIONS-TRANSPORT:
				// The brand-gated envelope is persisted with
				// `role: "user"` (NOT `"system"`). Privileged routing
				// happens at the model-boundary projection, not the
				// transcript role. This:
				//   - avoids the AI SDK v7 `messages[]` rejection of
				//     `role:"system"` entries
				//     (C6 / TRANSPORT-01),
				//   - keeps the conversation transcript free of
				//     `role:"system"` runtime-control entries
				//     (C9 / TRANSPORT-01),
				//   - preserves audit metadata (`runtimeAuthority`,
				//     `kind`, `userRunSpan`) so observability sees the
				//     runtime origin in the persisted record, AND
				//   - composes the trusted continuation onto the
				//     top-level `instructions` channel at
				//     model-request build time (see `composeSystemPrompt`
				//     append below).
				//
				// A user-supplied envelope (no brand) is coerced to
				// `role: "user"` exactly as before (TRANSPORT-02). The
				// brand is the only privilege gate; metadata alone is
				// insufficient and cannot reach this code path with
				// `isHostRuntimeControl === true`.
				const persistedAgentMessage: MessageWithMetadata = {
					id: rawMessage.id,
					role: "user",
					content:
						typeof rawMessage.content === "string"
							? await buildUserTurnContent(
									rawMessage.content,
									input.userImages,
									input.userFiles,
									this.config.userFileContentLoader,
								)
							: (rawMessage.content as Message["content"]),
					ts: rawMessage.createdAt,
					metadata: rawMessage.metadata,
					modelInfo: rawMessage.modelInfo,
				};
				this.conversation.appendMessage(persistedAgentMessage);
				// Extract the runtime-control text into the transient
				// per-run field. Only the brand-gated producer can set
				// this; user / tool / forged-metadata input cannot.
				// The field is read once, in the same `executeRunInternal`
				// invocation, to compose `systemPrompt` before the
				// runtime config is built (below).
				if (isHostRuntimeControl) {
					const continuationText = extractAgentMessageText(rawMessage.content);
					if (continuationText) {
						this.runtimeTrustedContinuationInstruction = continuationText;
					}
				}
			} else {
				const content = await buildUserTurnContent(
					effectiveUserMessage,
					input.userImages,
					input.userFiles,
					this.config.userFileContentLoader,
				);
				// R3: upstream stamps an explicit message id on the persisted
				// user turn. The fork's brand-gated path already persists
				// `rawMessage.id`; the non-branded branch now stamps the same
				// id shape so both paths agree.
				this.conversation.appendMessage({
					id: crypto.randomUUID(),
					role: "user",
					content,
				});
			}
		}

		// Build the AgentRuntime for this turn.
		const agentModel = createAgentModelFromConfig(
			this.config,
			this.logger,
			this.telemetry,
		);
		// Merge extension-contributed tools with the config-declared
		// tools for this turn. Extensions register tools via
		// `api.registerTool` during `setup()` — parity with legacy
		// `Agent.ensureExtensionsInitialized` at pre-Step-9 `agent.ts:1140-1146`
		// which merged `this.contributionRegistry.getRegisteredTools()`
		// into `this.config.tools`. Dedupe by name so a config tool
		// wins over a same-named extension tool (legacy behaviour:
		// `validateTools` rejects duplicates; here we prefer the
		// explicitly-declared config tool).
		const extensionToolsByName = new Map<string, AgentTool>();
		for (const tool of this.contributionRegistry.getRegisteredTools()) {
			extensionToolsByName.set(tool.name, tool);
		}
		const extensionTools = filterAvailableExtensionTools(
			[...extensionToolsByName.values()],
			this.config.toolPolicies,
		);
		const mergedToolsByName = new Map<string, AgentTool>();
		for (const tool of extensionTools) {
			mergedToolsByName.set(tool.name, tool);
		}
		for (const tool of this.config.tools) {
			mergedToolsByName.set(tool.name, tool);
		}
		const conversationId = this.conversation.getConversationId();
		const modelInfo = tryGetModelInfo(this.config);
		const dedicatedImageGeneration = usesImageGenerationOperation(
			modelInfo ?? {},
		);
		const toolCallingDisabled =
			dedicatedImageGeneration || !modelSupportsToolCalling(modelInfo ?? {});
		const availableTools = filterAvailableExtensionTools(
			Array.from(mergedToolsByName.values()),
			this.config.toolPolicies,
		);
		const tools = toolCallingDisabled ? [] : availableTools;
		// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the composition seam
		// returns the composed prompt AND the provenance of the instruction
		// composition it was composed from.
		const { systemPrompt, instructionProvenance } =
			await this.composeSystemPrompt(new Set(tools.map((tool) => tool.name)));
		// Seed initialMessages with the full prior transcript (including
		// the user message we just appended) so multi-turn history is
		// preserved across runs. Fixes P1 #1: prior turns were silently
		// lost because `createAgentRuntimeConfig` received no seed and
		// `replaceMessages(runResult.messages)` downstream overwrote the
		// conversation with just the current-turn trail.
		const initialMessages = messagesToAgentMessages(
			this.conversation.getMessages(),
		);
		this.cacheableToolNames = new Set(
			tools
				.filter((tool) => tool.resultPolicy === "cache-oversized")
				.map((tool) => tool.name.toLowerCase()),
		);
		const runHealth =
			this.telemetry &&
			new RunHealthObserver(this.telemetry, {
				sessionId: this.config.sessionId,
				isSubagent: Boolean(this.parentAgentId),
				providerId: this.config.providerId,
				modelId: this.config.modelId,
			});
		const runtimeConfig = createAgentRuntimeConfig({
			agentConfig: this.config,
			sessionId: this.config.sessionId,
			agentId: this.agentId,
			conversationId,
			parentAgentId: this.parentAgentId,
			model: agentModel,
			logger: this.logger,
			telemetry: this.telemetry,
			runEndTelemetryProperties: runHealth
				? () => runHealth.endProperties()
				: undefined,
			tools,
			toolContextMetadata: {
				modelSupportsImages: modelSupportsImageInput(modelInfo ?? {}),
				...this.config.toolContextMetadata,
				// ACT-CLINEMM-MODEL-BEHAVIOR-EDIT-EFFICIENCY-TRACE01: the
				// edit-observation channel reaches the executor through the
				// tool context metadata.
				//
				// The sink is added ONLY when the recorder is provably ON
				// (`isTraceEnabled()` returns true), so the tracing-OFF path
				// produces exactly the metadata it produced before this
				// feature existed: no sink key, no extra allocation.
				...(this.modelBehaviorTraceSink?.isTraceEnabled?.() === true &&
				this.modelBehaviorTraceSink
					? {
							[EDIT_OBSERVATION_SINK_METADATA_KEY]: this.modelBehaviorTraceSink,
							// ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2):
							// the workspace identity is handed down so the write
							// layer can classify each destination's scope. It is
							// added ONLY when the recorder is provably ON, so the
							// tracing-OFF path produces exactly the metadata it
							// produced before this feature existed.
							[EDIT_OBSERVATION_WORKSPACE_METADATA_KEY]:
								this.buildEditObservationWorkspaceIdentity(),
						}
					: {}),
				toolResultCache: this.toolResultCache,
			},
			hooks: this.createRuntimeHooks(),
			prepareTurn: this.createRuntimePrepareTurn(modelInfo, tools),
			initialMessages,
			completionPolicy: toolCallingDisabled ? null : undefined,
			systemPrompt,
			// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the provenance of
			// the instruction composition the system prompt was composed from.
			instructionProvenance,
		});
		const runtime = this.createAgentRuntimeImpl(runtimeConfig);
		this.activeRuntime = runtime;

		// Subscribe to runtime events; fan out legacy events to listeners
		// and keep private book-keeping for tool-call records / usage.
		const unsubscribe = runtime.subscribe((event: AgentRuntimeEvent) => {
			// AgentRuntime does not accept abort() until run-started. Retain an abort
			// requested during finite startup and forward it at that existing lifecycle
			// boundary instead of adding a second initialization-cancellation path.
			if (event.type === "run-started" && this.abortRequested) {
				runtime.abort(
					this.abortReason,
					this.abortOrigin,
					this.abortStopAuthority,
				);
			}
			runHealth?.observe(event);
			this.handleRuntimeEvent(event);
		});
		if (this.config.abortSignal) {
			if (this.config.abortSignal.aborted) {
				this.handleExternalAbort();
			} else {
				this.config.abortSignal.addEventListener(
					"abort",
					this.handleExternalAbort,
					{ once: true },
				);
			}
		}

		let runResult: AgentRunResult | undefined;
		let thrownError: Error | undefined;
		try {
			// Pass empty input so AgentRuntime does not duplicate the
			// user message we already seeded via `initialMessages`. The
			// runtime's `normalizeInput` treats `""`/`undefined` as
			// "no extra messages".
			if (input.isContinue) {
				runResult = await runtime.continue(undefined);
			} else {
				runResult = await runtime.run("");
			}
		} catch (error) {
			thrownError = error instanceof Error ? error : new Error(String(error));
		} finally {
			unsubscribe();
			runHealth?.dispose();
			this.config.abortSignal?.removeEventListener(
				"abort",
				this.handleExternalAbort,
			);
			// Drain any in-flight tracker work (mistake/loop side-effects
			// queued from handleRuntimeEvent) before we clear state so a
			// late abort can still reach the runtime if needed.
			try {
				await this.activeTrackerWork;
			} catch (error) {
				this.logger?.error?.(
					"SessionRuntime tracker work failed during drain",
					{ agentId: this.agentId, error },
				);
			}
			// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01: capture the runtime's
			// OWN terminal recovery decision BEFORE the runtime becomes
			// unavailable (the `activeRuntime` release below). The disposition
			// is derived from the runtime's decision history at the boundary
			// where the terminal disposition was committed — never from a
			// cached snapshot, and never by retaining the runtime.
			//
			// ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07
			// CAPTURE-BOUNDARY REPAIR: the run's OWN terminal result is passed
			// so an APPLIED exhaustion decision that the diagnostic read cannot
			// report is still derived from the authoritative terminal outcome.
			this.currentTerminalRecoveryDisposition =
				this.deriveTerminalRecoveryDisposition(runtime, runResult);
			this.activeRuntime = null;
			this.running = false;
			this.abortRequested = false;
			this.abortReason = undefined;
		}

		// Persist the runtime's message trail back into the conversation
		// store so later turns see assistant output. The runtime state
		// was seeded with the full transcript, so `runResult.messages`
		// IS the complete new transcript (seed + newly-produced turn).
		if (runResult && runResult.messages.length > 0) {
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
			// the acquisition records are attached HERE, at the conversion
			// boundary, so they become part of the PERSISTED canonical
			// history and are restored by a recreated session.
			const replacement = this.toCanonicalMessages(runResult.messages);
			this.conversation.replaceMessages(replacement);
		}

		const endedAt = new Date();
		try {
			return this.buildLegacyResult({
				runResult,
				thrownError,
				startedAt,
				endedAt,
			});
		} finally {
			this.activeRunId = null;
		}
	}

	/**
	 * Initialize the contribution registry once per session. Runs
	 * extension `setup()` callbacks so they can `registerTool`,
	 * `registerCommand`, `registerMessageBuilder`, and
	 * `registerProvider`. Matches legacy `Agent.ensureExtensionsInitialized`
	 * at pre-Step-9 `agent.ts:1122-1147`:
	 *
	 *   - on `hookErrorMode === "throw"`, setup failures propagate;
	 *   - otherwise setup failures emit a recoverable `error` event
	 *     via the legacy event channel and leave the registry
	 *     partially initialized.
	 *
	 * Idempotent: subsequent calls are no-ops once the registry has
	 * been activated.
	 */
	private extensionInitialization?: Promise<void>;
	async initializeExtensions(): Promise<void> {
		this.extensionInitialization ??= this.ensureExtensionsInitialized().catch(
			(error) => {
				this.extensionInitialization = undefined;
				throw error;
			},
		);
		return this.extensionInitialization;
	}
	private async ensureExtensionsInitialized(): Promise<void> {
		if (this.extensionsInitialized) {
			return;
		}
		try {
			await this.contributionRegistry.initialize({
				tolerateSetupErrors: this.config.hookErrorMode !== "throw",
			});
		} catch (error) {
			if (this.config.hookErrorMode === "throw") {
				throw error;
			}
			this.emitLegacyEvent({
				type: "error",
				error: error instanceof Error ? error : new Error(String(error)),
				recoverable: true,
				iteration: 0,
			});
		}
		this.extensionsInitialized = true;
	}

	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-WORKSPACE-EFFECT-TRACE01 (R2).
	 *
	 * Build the workspace identity handed down to the write layer.
	 *
	 * The `workspaceRoot` is the ACTIVE workspace — the root the agent was
	 * given. The `cwd` is the executor's working directory, which is NOT
	 * necessarily the workspace: the production tool definitions default it
	 * to `process.cwd()`, which in the VS Code extension host is frequently
	 * not the workspace root at all.
	 *
	 * The benchmark root is the root whose RETAINED changes the benchmark
	 * measures. It is carried separately because "the workspace the agent
	 * was given" and "the workspace the benchmark measures" are different
	 * questions, and conflating them is precisely the failure this ACT
	 * exists to expose.
	 */
	private buildEditObservationWorkspaceIdentity(): {
		readonly workspaceRoot?: string;
		readonly otherWorkspaceRoots?: readonly string[];
		readonly benchmarkRoot?: string;
	} {
		const config = this.config as {
			cwd?: string;
			workspaceRoot?: string;
		};
		const workspaceRoot = config.workspaceRoot?.trim() || undefined;
		// The benchmark root is the workspace root: the run's designated
		// root IS the workspace whose changes the benchmark observes.
		return {
			...(workspaceRoot !== undefined ? { workspaceRoot } : {}),
			...(workspaceRoot !== undefined ? { benchmarkRoot: workspaceRoot } : {}),
		};
	}

	/**
	 * ACT-CLINEMM-HAA-05-03: compose the EXTENSION hook layers for the
	 * runtime hook bag.
	 *
	 * LEGACY (no operator `extensionHookAdmission` policy): returns every
	 * validated extension's hooks unchanged — the incumbent route, labelled
	 * outside the capability-qualified domain.
	 *
	 * MANAGED (operator policy present): for the SINGLE managed class
	 * (`afterTool` result transformation), only an ADMITTED extension's
	 * contribution participates. Every other hook stage of every extension
	 * is conserved verbatim, and the host's own `config.hooks` layer is
	 * NEVER passed through this decision. Each decision is recorded with
	 * bounded identity + privacy-safe reason and is observable through
	 * `getExtensionHookAdmissionDiagnostics()`.
	 */
	private composeExtensionHookLayers(): Array<
		Partial<AgentRuntimeHooks> | undefined
	> {
		const policy: OperatorExtensionHookAdmissionPolicy | undefined =
			this.config.extensionHookAdmission;
		const extensions = this.contributionRegistry.getValidatedExtensions();
		if (!isManagedAfterToolRoute(policy)) {
			this.extensionHookAdmissionDecisions = [];
			return extensions.map((extension) => extension.hooks);
		}
		const decisions: ExtensionHookAdmissionDecision[] = [];
		const layers = extensions.map((extension) => {
			const extensionHooks = extension.hooks;
			if (!extensionHooks) {
				return extensionHooks;
			}
			const observation: ExtensionHookAdmissionObservation = {
				extensionName: extension.name,
				declaredCapabilities: extension.manifest?.capabilities,
				disabled: extension.disabled === true,
				hasHook: typeof extensionHooks.afterTool === "function",
			};
			const decision = resolveExtensionHookAdmission({ observation, policy });
			decisions.push(decision);
			this.logger?.debug?.(
				"[extension-hook-admission] afterToolResultTransform decision",
				{
					extension: decision.extensionName,
					admitted: decision.admitted,
					reason: decision.reason,
				},
			);
			if (decision.admitted) {
				return extensionHooks;
			}
			// ACT-CLINEMM-HAA-05-03-C1: the managed capability is the RESULT
			// TRANSFORMATION DIMENSION of this stage, never the whole stage.
			// For an otherwise ELIGIBLE extension whose operator grant is
			// absent/denied, the decline is scoped to that one dimension, so
			// the independent control dimensions of the same typed hook
			// result (`stop`/`reason` short-circuit control, `appendContext`)
			// are CONSERVED and only `result` is withheld. A structural or
			// life-cycle decline grants no invocation authority at all, so
			// the stage handler stays removed.
			if (isResultTransformScopeDecline(decision)) {
				const stageHandler = extensionHooks.afterTool;
				if (typeof stageHandler !== "function") {
					return { ...extensionHooks, afterTool: undefined };
				}
				return {
					...extensionHooks,
					afterTool: async (
						ctx: Parameters<NonNullable<AgentRuntimeHooks["afterTool"]>>[0],
					) => {
						const contribution = await stageHandler(ctx);
						if (!contribution) {
							return contribution;
						}
						const { result: _withheld, ...conserved } = contribution;
						return Object.keys(conserved).length > 0
							? (conserved as AgentAfterToolResult)
							: undefined;
					},
				};
			}
			// Decline ONLY the managed class; every other hook stage is
			// conserved verbatim.
			return { ...extensionHooks, afterTool: undefined };
		});
		this.extensionHookAdmissionDecisions = decisions;
		return layers;
	}

	private createRuntimeHooks(): Partial<AgentRuntimeHooks> {
		const hooks = mergeRuntimeHooks([
			this.config.hooks,
			...this.composeExtensionHookLayers(),
		]);
		// Mistake-limit decisions run on activeTrackerWork, off the agent loop.
		// Holding each model/tool boundary on it pauses the run while the
		// onConsecutiveMistakeLimitReached callback (e.g. a user prompt) decides;
		// it is already settled in every other turn. Failures are logged by the
		// end-of-run drain, not raised here. A Stop decision is returned as stop
		// control: abort alone does not keep the rest of a tool batch from running.
		const trackerSettled = async () => {
			await this.activeTrackerWork.catch(() => undefined);
			return this.trackerAbortInFlight
				? { stop: true as const, reason: this.trackerStopReason }
				: undefined;
		};
		return {
			...hooks,
			beforeTool: async (ctx) => {
				const stopped = await trackerSettled();
				if (stopped) return stopped;
				return hooks.beforeTool?.(ctx);
			},
			afterTool: async (ctx) => {
				const stopped = await trackerSettled();
				if (stopped) return stopped;
				const control = await hooks.afterTool?.(ctx);
				const result = control?.result ?? ctx.result;
				// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01:
				// the ACQUISITION-TIME capture.
				//
				// The capture runs on the EFFECTIVE result — the one AFTER the
				// host's `afterTool` hook has had its chance to replace or
				// redact it. An `afterTool` hook is a result-transforming hook,
				// so the pre-hook result is not necessarily the result the
				// canonical history records, and a record derived from it
				// would describe content that was never persisted.
				//
				// The record is captured ONCE, at the moment the evidence is
				// observed, and is applied to the canonical history at the
				// conversion boundary.
				await this.captureToolAcquisition(
					ctx.toolCall.toolCallId,
					ctx.toolCall.toolName,
					result,
				);
				if (ctx.tool.resultPolicy === "cache-oversized") {
					const canonicalContent = toPersistedToolResultContent(
						result.output,
					);
					const { text: previewText } =
						prepareToolResultPreview(canonicalContent);
					if (
						typeof previewText === "string" &&
						previewText.length > this.maxCachedResultChars
					) {
						const { text } = prepareToolResultRecovery(result.output);
						if (typeof text === "string")
							// ACT-CLINEMM-DHP-03-02: the reference is bound to the
							// canonical persisted occurrence it denotes, so the SAME
							// reference is re-derivable after supported re-entry.
							this.toolResultCache.store(
								ctx.toolCall.toolCallId,
								text,
								canonicalContent,
							);
					}
				}
				return control;
			},
			beforeModel: async (ctx) => {
				const stopped = await trackerSettled();
				if (stopped) return stopped;
				const control = await hooks.beforeModel?.(ctx);
				if (control?.stop) {
					return control;
				}
				const messages = control?.messages ?? ctx.request.messages;
				// ACT-CLINEMM-HAA-04-03-C3: the FINAL preparation the runtime is
				// about to dispatch is observed with its ACTUAL scoped context.
				//
				// ACT-CLINEMM-HAA-04-03-C4: the runtime forwards the EXISTING
				// runtime-minted preparation identity of THIS request on the
				// hook context (`ctx.preparationRequestId`). It is carried
				// VERBATIM into the observation context — never derived from
				// chronology, a mutable global, a message count or the
				// provider-visible request — so the retained preparation
				// observation is bound by EXACT identity to the provider
				// dispatch / physical attempt / usage receipt of the same
				// preparation. When the runtime forwards none, the field stays
				// ABSENT and the gate records the logical identity as UNKNOWN.
				const preparedMessages =
					await this.prepareMessagesForModelRequest(messages, {
						...(ctx.snapshot.sessionId !== undefined
							? { sessionId: ctx.snapshot.sessionId }
							: this.config.sessionId !== undefined
								? { sessionId: this.config.sessionId }
								: {}),
						...(ctx.snapshot.conversationId ?? this.conversation.getConversationId()
							? {
									taskId:
										ctx.snapshot.conversationId ?? this.conversation.getConversationId(),
								}
							: {}),
						...(ctx.preparationRequestId !== undefined
							? { preparationRequestId: ctx.preparationRequestId }
							: {}),
						modelId: this.config.modelId,
						providerId: this.config.providerId,
					});
				// ACT-CLINEMM-HAA-04-01-C1: a projection-level REFUSAL of an
				// ordinary eligible all-text tool result is an ADMISSION
				// REFUSAL. The refused content must not be dispatched to the
				// provider. The refusal is consumed through the EXISTING typed
				// admission refusal (`AgentBeforeModelResult.stop`), which the
				// runtime turns into a `ControlledStopError` (terminal
				// `aborted`) BEFORE any provider dispatch — never a disguised
				// unchanged projection, a fabricated result, or a provider
				// error. Canonical conversation bytes and tool-call identity
				// are preserved (the production builder never mutates input).
				const refused = this.messageBuilder.getRefusedEligibleToolResults();
				if (refused.length > 0) {
					const first = refused[0];
					const ids = refused.map((entry) => entry.toolUseId).join(",");
					return {
						...control,
						stop: true,
						reason: `eligible_tool_result_projection_refused: tool_use_ids=${ids}; cap=${first?.cap ?? 0}; logical_length=${first?.logicalLength ?? 0}; representation=${first?.representation ?? "unknown"}`,
					};
				}
				return {
					...control,
					messages: preparedMessages,
				};
			},
		};
	}

	private createRuntimePrepareTurn(
		modelInfo: ModelInfo | undefined,
		tools: AgentTool[],
	):
		| ((context: AgentRuntimePrepareTurnContext) => Promise<
				| {
						messages?: readonly AgentMessage[];
						systemPrompt?: string;
						/**
						 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
						 * (thirty-seventh-pass, attempt 2): REPAIR.
						 *
						 * The producer-side prepareTurn seam
						 * (`createCompactionStateAwarePrepareTurn`)
						 * publishes `currentWorkingContextEstimate`
						 * on every successful prepareTurn. The
						 * `AgentRuntime.prepareTurnForModelRequest`
						 * consumer at sdk/packages/agents/src/
						 * agent-runtime.ts:2601 reads this field
						 * verbatim and surfaces it as
						 * `state.currentWorkingContextEstimate` (W).
						 *
						 * Before this fix the wrapper stripped W
						 * (the return type declared only `messages?` +
						 * `systemPrompt?`, so the spread did not
						 * include W). That caused the live runtime
						 * trace to observe `prepareTurnW: undefined`
						 * on every prepareTurn (see session
						 * `1788440371166_9hf7u`) even though the
						 * producer-side `createCompactionStateAware
						 * PrepareTurn` correctly set W.
						 *
						 * This field is the wiring repair. W is
						 * forwarded verbatim — no recomputation, no
						 * shape change. Producers that do not publish
						 * W leave the field undefined; the runtime
						 * preserves fail-closed semantics on the
						 * receiving side.
						 *
						 * Conservative single-field addition; no
						 * new public API; no schema bump; type
						 * signature widened to match the upstream
						 * `AgentRuntimePrepareTurnResult` shape.
						 */
						currentWorkingContextEstimate?: number;
						/**
						 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the
						 * EFFECTIVE request-input ceiling the host enforces for
						 * this turn.
						 *
						 * Forwarded verbatim so the agent runtime can enforce the
						 * SAME ceiling against the FINAL provider request — after
						 * the `beforeModel` hooks have had the chance to replace
						 * the messages or the tool inventory. The runtime never
						 * resolves, relaxes, or invents a limit of its own.
						 *
						 * Additive-optional: a host that publishes no ceiling
						 * leaves the runtime-side check disabled.
						 */
						maxRequestTokens?: number;
				  }
				| undefined
		  >)
		| undefined {
		const prepareTurn = this.config.prepareTurn;
		if (!prepareTurn) {
			return undefined;
		}

		return async (context) => {
			const messages = agentMessagesToMessagesWithMetadata(context.messages);
			// ACT-CLINEMM-HAA-04-03-C1: the preparation identity is the ACTUAL
			// invocation authority this closure already carries — the runtime's
			// forwarded `preparationRequestId`, bound to this session's own
			// session/task/model/provider. It is NOT inferred from chronology,
			// from a mutable global or from the message count. When the runtime
			// forwards no preparation id, the identity stays ABSENT and the
			// attribution gate records it as UNKNOWN rather than guessing.
			const apiMessages = await this.prepareProviderMessagesForApi(messages, {
				...(this.config.sessionId !== undefined
					? { sessionId: this.config.sessionId }
					: {}),
				...(this.conversation.getConversationId()
					? { taskId: this.conversation.getConversationId() }
					: {}),
				...(context.preparationRequestId !== undefined
					? { preparationRequestId: context.preparationRequestId }
					: {}),
				modelId: this.config.modelId,
				providerId: this.config.providerId,
			});
			const result = await prepareTurn({
				agentId: context.agentId,
				conversationId:
					context.conversationId ?? this.conversation.getConversationId(),
				parentAgentId: context.parentAgentId ?? null,
				iteration: context.iteration,
				messages,
				apiMessages,
				abortSignal: context.signal ?? new AbortController().signal,
				systemPrompt: context.systemPrompt ?? "",
				tools,
				model: {
					id: this.config.modelId,
					provider: this.config.providerId,
					info: modelInfo,
				},
				overflowRecovery: context.overflowRecovery,
				previousRequestInputTokens: context.previousRequestInputTokens,
				// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: forward the
				// preparation request identity VERBATIM. The compaction
				// decision seam records it on the decision record, which is
				// what makes the decision -> dispatch -> usage join
				// authoritative instead of chronological.
				...(context.preparationRequestId !== undefined
					? { preparationRequestId: context.preparationRequestId }
					: {}),
				// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: forward the
				// formatting-relevant request options. They are forwarded
				// verbatim from the session's own model options — the same bag
				// the request is built from.
				...(buildModelOptions(this.config) !== undefined
					? { requestOptions: buildModelOptions(this.config) }
					: {}),
				// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01: the
				// runtime's usage channel is forwarded into the compaction
				// seam, so the summarizer's provider-reported usage reaches
				// the ordinary production accounting consumer.
				//
				// It is forwarded VERBATIM and unconditionally: a compaction
				// that rejected, cancelled or refused its candidate still
				// performed a PAID inference, and its usage must not be
				// lost with the rejected candidate.
				...(context.reportAuxiliaryUsage
					? { reportAuxiliaryUsage: context.reportAuxiliaryUsage }
					: {}),
				emitStatusNotice: context.emitStatusNotice,
			});
			if (!result) {
				return undefined;
			}
			return {
				...(result.messages
					? { messages: messagesToAgentMessages(result.messages) }
					: {}),
				...(result.systemPrompt !== undefined
					? { systemPrompt: result.systemPrompt }
					: {}),
				// Forward the producer-published W verbatim. The
				// runtime-side state-bind at agent-runtime.ts:2601
				// reads this field; stripping it (as the previous
				// return literal did) caused the live defect.
				...(result.currentWorkingContextEstimate !== undefined
					? {
							currentWorkingContextEstimate:
								result.currentWorkingContextEstimate,
						}
					: {}),
				// ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: forward
				// the producer-published effective request-input ceiling
				// verbatim. The agent runtime enforces it against the FINAL
				// provider request — the one that includes any `beforeModel`
				// hook mutations — so a hook that replaces the messages or the
				// tool inventory cannot escape the ceiling.
				//
				// The runtime never resolves, relaxes, or invents a limit of its
				// own; it captures exactly what the host published.
				...(result.maxRequestTokens !== undefined
					? { maxRequestTokens: result.maxRequestTokens }
					: {}),
			};
		};
	}

	private async prepareMessagesForModelRequest(
		messages: readonly AgentMessage[],
		observationContext?: PreparationObservationContext,
	): Promise<AgentMessage[]> {
		// ACT-CLINEMM-RID-02 (W3): the provider-visible projection is
		// CONTENT-shaped (it drops the agent-message envelope). Using the
		// bare projection here erased the runtime's OWN attribution
		// metadata from the request it inspects after the hook, so a
		// delivered recovery instruction was recorded as
		// `prepared_transcript_not_delivered`. `providerMessagesForModelRequest`
		// performs the SAME canonical content projection and restores ONLY
		// verified runtime-owned attribution metadata (fail-closed on any
		// unverified correspondence). Restored metadata is never
		// provider-visible: dispatch re-projects through
		// `toProviderVisibleMessages`.
		const providerMessages = await this.prepareProviderMessagesForApi(
			providerMessagesForModelRequest(messages),
			observationContext,
		);
		return messagesToAgentMessages(providerMessages);
	}

	/**
	 * Projects canonical messages into the provider-request shape: extension
	 * message builders, then `MessageBuilder.buildForApi` (tool-result
	 * truncation, repairs). Produces the `apiMessages` given to `prepareTurn`.
	 */
	async prepareProviderMessagesForApi(
		messages: MessageWithMetadata[],
		observationContext?: PreparationObservationContext,
	): Promise<MessageWithMetadata[]> {
		let providerMessages = messages;
		const messageBuilders =
			this.contributionRegistry.getRegistrySnapshot().messageBuilder;
		for (const builder of messageBuilders) {
			providerMessages = await builder.build(providerMessages);
		}
		const projected = this.messageBuilder.buildForApi(providerMessages);
		// ACT-CLINEMM-HAA-04-03-C1: observe ONE actual preparation ONCE, at the
		// committed projection the runtime is about to dispatch. The observation
		// is FAILURE ISOLATED, gated on the capture arming, and reads only
		// content-free counts: it NEVER re-runs the stateful production builder,
		// never changes the projected messages, the canonical transcript, the
		// sticky builder state or the recovery cache, and adds no provider call.
		if (
			observationContext !== undefined &&
			isPreparationAttributionCaptureArmed()
		) {
			try {
				observePreparationAttribution({
					context: observationContext,
					originalBytes: measureToolResultTextBytes(messages),
					projectedBytes: measureToolResultTextBytes(projected),
					compositeEdge: messageBuilders.length > 0,
					observedAt: Date.now(),
					surfaceDigestChain: computeSurfaceDigestChain(
						projected.map((message) => canonicalizeMessageForSurface(message)),
					),
				});
			} catch {
				// Observation failure is an EVIDENCE GAP, never a runtime
				// perturbation: the projected request is delivered unchanged.
			}
		}
		return projected;
	}

	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: an ISOLATED
	 * accounting-only projection of a candidate message list.
	 *
	 * The request-budget guard must measure the PROVIDER-VISIBLE
	 * representation of the candidate, not the internal envelope form. But
	 * `MessageBuilder.buildForApi` is STATEFUL: it carries sticky cross-call
	 * state (`committedOutdatedRewrites`) and mutates it during each build.
	 * Calling the LONG-LIVED production builder an extra time purely for
	 * accounting could therefore change the result of a LATER real build —
	 * a semantic mutation of the dispatched request.
	 *
	 * This method therefore builds the projection with a FRESH, short-lived
	 * `MessageBuilder` that carries the SAME options as the production
	 * builder. The projection is identical to what the production builder
	 * would produce for the same input, while the production builder's
	 * state is left completely untouched.
	 *
	 * The extension message builders are NOT re-run here: they are already
	 * applied by the caller before the guard measures the candidate, and
	 * re-running them could duplicate their own semantic mutations.
	 */
	async prepareProviderMessagesForBudgetAccounting(
		messages: MessageWithMetadata[],
	): Promise<MessageWithMetadata[]> {
		const accountingBuilder = new MessageBuilder({
			...this.messageBuilderOptions,
			// The production builder can serve cached tool results. The
			// accounting builder deliberately does NOT: the guard must not
			// mutate the tool-result cache, and the cache only ever SHRINKS a
			// result, so omitting it keeps the accounting conservative.
			getToolResultRecovery: undefined,
		});
		return accountingBuilder.buildForApi(messages);
	}

	private handleRuntimeEvent(event: AgentRuntimeEvent): void {
		// Track tool-call records before translation so the timing data
		// is available to observers via `AgentResult.toolCalls`.
		switch (event.type) {
			case "message-added":
			case "assistant-message": {
				this.syncConversationFromRuntimeMessage(event.snapshot.messages, [
					event.message,
				]);
				break;
			}
			case "turn-started": {
				this.toolResultCache.advanceIteration();
				// Reset per-turn tool-outcome counters used by the
				// MistakeTracker wiring. Parity with pre-Step-9
				// agent.ts which accumulates per-iteration success/fail
				// counts and feeds them into recordMistake at the
				// turn boundary.
				this.currentTurnSuccessfulTools = 0;
				this.currentTurnFailedTools = 0;
				this.currentTurnFailureDetails = [];
				break;
			}
			case "tool-started": {
				this.toolStartedAt.set(event.toolCall.toolCallId, new Date());
				this.toolInputs.set(event.toolCall.toolCallId, event.toolCall.input);
				if (event.toolCall.execution) {
					break;
				}
				// Loop-detection inspection: identical consecutive
				// tool-call signatures trip the tracker. On "soft"
				// verdict we append a recovery notice; on "hard"
				// verdict we feed the mistake tracker with
				// forceAtLimit:true and abort. Parity with pre-Step-9
				// agent.ts L917-954.
				this.inspectLoopForToolCall(
					event.toolCall.toolName,
					event.toolCall.input,
					event.toolCall.toolCallId,
				);
				break;
			}
			case "tool-finished": {
				const startedAt = this.toolStartedAt.get(event.toolCall.toolCallId);
				const endedAt = new Date();
				const input = this.toolInputs.get(event.toolCall.toolCallId);
				this.toolStartedAt.delete(event.toolCall.toolCallId);
				this.toolInputs.delete(event.toolCall.toolCallId);
				const resultPart = event.message.content.find(
					(part) => part.type === "tool-result",
				);
				const isError =
					resultPart?.type === "tool-result" && resultPart.isError === true;
				const errorText = isError
					? formatToolResultError(
							resultPart?.type === "tool-result"
								? resultPart.output
								: undefined,
						)
					: undefined;
				const record: ToolCallRecord = {
					id: event.toolCall.toolCallId,
					name: event.toolCall.toolName,
					execution: event.toolCall.execution,
					input,
					output:
						resultPart?.type === "tool-result" ? resultPart.output : undefined,
					error: errorText,
					durationMs:
						startedAt === undefined
							? 0
							: endedAt.getTime() - startedAt.getTime(),
					startedAt: startedAt ?? endedAt,
					endedAt,
				};
				this.currentRunToolCalls.push(record);
				if (event.toolCall.execution) {
					break;
				}
				// Per-turn success/failure bookkeeping for MistakeTracker.
				if (isError) {
					this.currentTurnFailedTools += 1;
					if (errorText) {
						this.currentTurnFailureDetails.push(
							`[${event.toolCall.toolName}] ${errorText}`,
						);
					}
				} else {
					this.currentTurnSuccessfulTools += 1;
				}
				break;
			}
			case "turn-finished": {
				// End-of-turn mistake evaluation: legacy parity (pre-Step-9
				// agent.ts L972-997). When some tool calls failed and the
				// turn had no successful tool calls, record a mistake;
				// reset on productive turns.
				const failed = this.currentTurnFailedTools;
				const succeeded = this.currentTurnSuccessfulTools;
				if (failed > 0 && succeeded === 0) {
					const details = this.currentTurnFailureDetails.join("; ");
					this.enqueueMistakeRecord({
						iteration: event.iteration,
						reason: "tool_execution_failed",
						details: `${failed} tool call(s) failed${
							details ? `: ${details}` : ""
						}`,
					});
				} else if (succeeded > 0) {
					// Productive turn — reset the tracker so transient
					// failures don't accumulate across unrelated turns.
					this.mistakeTracker.reset();
				}
				break;
			}
			case "usage-updated": {
				this.currentRunUsage = {
					inputTokens: event.usage.inputTokens,
					outputTokens: event.usage.outputTokens,
					cacheReadTokens:
						event.usage.cacheReadTokens > 0
							? event.usage.cacheReadTokens
							: undefined,
					cacheWriteTokens:
						event.usage.cacheWriteTokens > 0
							? event.usage.cacheWriteTokens
							: undefined,
					totalCost: event.usage.totalCost,
				};
				break;
			}
			default:
				break;
		}
		// ACT-CLINEMM-ELM-ARCHITECTURE01-E2F-CANONICAL-RUNTIME-EVENT-SEAM01-F1:
		// canonical `AgentRuntimeEvent` fanout FIRST, before any
		// translation or projection. This is the parallel seam that
		// preserves the runtime's verbatim event surface, including
		// `execution-state-changed` and `recovery-state-changed` (which
		// `RuntimeEventAdapter.translate()` drops to `[]`).
		//
		// Per-listener try/catch isolates listener failures; one
		// throwing listener cannot prevent others from receiving the
		// event, and cannot break the legacy translation below.
		for (const listener of this.runtimeEventListeners) {
			try {
				listener(event);
			} catch (error) {
				this.logger?.error?.(
					"SessionRuntime canonical runtime-event listener threw",
					{
						agentId: this.agentId,
						eventType: event.type,
						error,
					},
				);
			}
		}
		// ACT-CLINEMM-TASK-HEADER-TELEMETRY01-A: forward
		// `recovery-state-changed` to the host-side telemetry listeners.
		// The runtime's own policy path does NOT consume this stream; the
		// dispatch is observation-only and feeds the TaskHeader's
		// cumulative recovery counter via the host-owned
		// `TaskTelemetryTracker`.
		if (event.type === "recovery-state-changed" && event.snapshot.recovery) {
			const recovery = event.snapshot.recovery;
			const sessionId = this.config.sessionId ?? "";
			for (const listener of this.recoveryListeners) {
				try {
					listener(sessionId, recovery);
				} catch (error) {
					this.logger?.error?.("SessionRuntime recovery listener threw", {
						agentId: this.agentId,
						error,
					});
				}
			}
		}
		for (const legacy of this.eventAdapter.translate(event)) {
			if (legacy.type === "error" && !legacy.recoverable) {
				// Auth retry is an internal attempt, not a terminal public failure.
				this.pendingTerminalError = legacy;
				continue;
			}
			this.emitLegacyEvent(legacy);
		}
	}

	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
	 *
	 * Capture the ACQUISITION-TIME provenance record of one tool result.
	 *
	 * The capture is a no-op unless the host enabled the adjudication
	 * contract and supplied a source-revision resolver: without a resolver
	 * the runtime cannot establish a workspace revision, and without the
	 * contract nothing consumes the record.
	 *
	 * A tool that established no source identity produces NO record. An
	 * absent record is `UNBOUND` downstream, which is the fail-closed
	 * direction.
	 */
	/**
	 * ACT-CLINEMM-DHP-03-02: the canonical tool-result occurrences THIS session
	 * currently retains, derived from its own conversation transcript.
	 *
	 * The transcript is the durable authority — the same bytes canonical
	 * session persistence writes — so a reference issued in an earlier runtime
	 * lifetime resolves after supported re-entry with no second payload store.
	 * Only cacheable, oversized, text-reconstructible occurrences are exposed;
	 * each entry carries its canonical content and the approved recovery
	 * representation of that same content.
	 */
	private canonicalRecoveryOccurrences(): readonly ToolResultCanonicalOccurrence[] {
		const occurrences: ToolResultCanonicalOccurrence[] = [];
		for (const message of this.conversation.getMessages()) {
			if (!Array.isArray(message.content)) continue;
			for (const block of message.content) {
				if (block.type !== "tool_result") continue;
				if (
					typeof block.tool_use_id !== "string" ||
					block.tool_use_id.length === 0
				) {
					continue;
				}
				const name =
					typeof block.name === "string" ? block.name.toLowerCase() : "";
				if (!this.cacheableToolNames.has(name)) continue;
				const { text: preview } = prepareToolResultPreview(block.content);
				if (
					typeof preview !== "string" ||
					preview.length <= this.maxCachedResultChars
				) {
					continue;
				}
				const { text } = prepareToolResultRecovery(block.content);
				if (typeof text !== "string") continue;
				occurrences.push({
					toolUseId: block.tool_use_id,
					content: block.content,
					recoveryText: text,
				});
			}
		}
		return occurrences;
	}

	private async captureToolAcquisition(
		toolCallId: string,
		toolName: string,
		result: { output: unknown; isError?: boolean },
	): Promise<void> {
		const resolver = this.adjudicationRevisionResolver;
		if (!resolver) {
			return;
		}
		if (result.isError === true) {
			return;
		}
		const evidence = await captureAcquisitionEvidence({
			toolUseId: toolCallId,
			toolName,
			content: result.output,
			resolver,
		});
		if (!evidence) {
			return;
		}
		this.toolAcquisitions.set(toolCallId, renderAcquisitionRecord(evidence));
	}

	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
	 *
	 * The source-revision resolver the host supplied, when the adjudication
	 * contract is enabled.
	 */
	private get adjudicationRevisionResolver():
		| SourceRevisionResolver
		| undefined {
		return this.config.adjudication?.revisionResolver;
	}

	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
	 *
	 * Convert the runtime's agent messages into the canonical history, with
	 * the captured acquisition records attached to the tool results.
	 *
	 * This is the CONVERSION boundary: it is where the agent's messages
	 * become the persisted transcript, so it is where the acquisition record
	 * must be attached for the record to be DURABLE.
	 */
	private toCanonicalMessages(
		messages: readonly AgentMessage[],
	): MessageWithMetadata[] {
		const withAcquisitions = attachAcquisitionsToAgentMessages(
			messages,
			this.toolAcquisitions,
		);
		return agentMessagesToMessagesWithMetadata(withAcquisitions);
	}

	private syncConversationFromRuntimeMessage(
		snapshotMessages: readonly AgentMessage[],
		fallbackMessages: readonly AgentMessage[],
	): void {
		if (snapshotMessages.length > 0) {
			this.conversation.replaceMessages(
				this.toCanonicalMessages(snapshotMessages),
			);
			return;
		}
		if (fallbackMessages.length === 0) return;
		const existingIds = new Set(
			this.conversation
				.getMessages()
				.map((message) => message.id)
				.filter((id): id is string => typeof id === "string"),
		);
		const newMessages = this.toCanonicalMessages(fallbackMessages).filter(
			(message) => !message.id || !existingIds.has(message.id),
		);
		if (newMessages.length === 0) return;
		this.conversation.replaceMessages([
			...this.conversation.getMessages(),
			...newMessages,
		]);
	}

	private emitLegacyEvent(event: AgentEvent): void {
		for (const listener of this.listeners) {
			try {
				listener(event);
			} catch (error) {
				this.logger?.error?.("SessionRuntime event listener threw", {
					agentId: this.agentId,
					error,
				});
			}
		}
	}

	/**
	 * Feed the `LoopDetectionTracker` with a tool-call and react to
	 * the returned verdict.
	 *
	 * ACT-CLINEMM-MODEL-QUALITY-WARNING-NONBLOCKING01: the hard-escalation
	 * path used to funnel through `MistakeTracker.record` (which used to
	 * default to `action: "stop"`). Now that the MistakeTracker's default
	 * is `action: "continue"` (advisory, not terminal), the loop-detector
	 * is a separate, real terminal signal and aborts the runtime directly.
	 *
	 *   - `"soft"`  → append a recovery notice telling the model to
	 *                 change approach;
	 *   - `"hard"`  → append a stop notice and abort the runtime. This is
	 *                 a stuck-loop condition, not a model-quality verdict
	 *                 — it must remain terminal so the user can intervene.
	 */
	/**
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01.
	 *
	 * Wrap the observation sink so the orchestrator can learn the LAST KNOWN
	 * model request id and its OBSERVED outcome.
	 *
	 * This is a DELEGATING wrapper, not a second emitter: every channel is
	 * forwarded to the real sink unchanged, and the wrapper only reads two
	 * scalars out of the model-request observations for the run-terminal
	 * payload.
	 *
	 * The wrapper is installed only when a sink exists. When it is absent,
	 * the runtime is observationally inert and the last-known facts stay
	 * `undefined` — which the run-terminal payload reports as
	 * "not observed", never as "no request was made".
	 */
	private wrapTraceSinkForRunTerminalFacts(
		sink: ModelBehaviorTraceSink | undefined,
	): ModelBehaviorTraceSink | undefined {
		if (!sink) {
			return undefined;
		}
		const observe = (
			observation: {
				modelRequestId?: string;
				payload: Readonly<Record<string, unknown>>;
			},
			outcome: ModelBehaviorTraceRequestOutcome | undefined,
		): void => {
			if (observation.modelRequestId !== undefined) {
				this.lastKnownModelRequestId = observation.modelRequestId;
			}
			this.lastKnownRequestOutcome = outcome;
		};
		return {
			// ACT-CLINEMM-ROUND-C-HARNESS-01: the spread MUST NOT be the
			// only carrier of the sink's channels.
			//
			// An object spread copies OWN properties only. A sink that is
			// a CLASS INSTANCE keeps its channels on the PROTOTYPE, so
			// `...sink` copied NOTHING and every channel the wrapper did
			// not explicitly re-declare — `onToolStart`, `onToolFinish`,
			// `onEffectiveModelConfig`, `onEditAttempt`, and the rest — was
			// SILENTLY DROPPED. The tool boundaries were therefore never
			// observed, with no error and no warning.
			//
			// The wrapper now re-declares every channel it forwards, so the
			// wrapper's OWN behaviour is independent of the sink's
			// implementation shape.
			...sink,
			onModelRequestStart: sink.onModelRequestStart
				? (observation) => {
						observe(observation, undefined);
						sink.onModelRequestStart?.(observation);
					}
				: undefined,
			onModelRequestFinish: sink.onModelRequestFinish
				? (observation) => {
						observe(observation, "completed");
						sink.onModelRequestFinish?.(observation);
					}
				: undefined,
			onModelRequestError: sink.onModelRequestError
				? (observation) => {
						observe(observation, "provider_error");
						sink.onModelRequestError?.(observation);
					}
				: undefined,
			onModelRequestAbort: sink.onModelRequestAbort
				? (observation) => {
						observe(observation, "caller_cancelled");
						sink.onModelRequestAbort?.(observation);
					}
				: undefined,
			// The remaining channels are forwarded UNCHANGED. They are
			// re-declared (rather than left to the spread) so that a
			// prototype-backed sink keeps working.
			onEffectiveModelConfig: sink.onEffectiveModelConfig
				? (observation) => sink.onEffectiveModelConfig?.(observation)
				: undefined,
			// ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — the first-response and
			// first-token channels are forwarded EXPLICITLY, like the other
			// prototype-implemented channels, so a prototype-backed sink
			// keeps working.
			onProviderFirstResponse: sink.onProviderFirstResponse
				? (observation) => sink.onProviderFirstResponse?.(observation)
				: undefined,
			onProviderFirstText: sink.onProviderFirstText
				? (observation) => sink.onProviderFirstText?.(observation)
				: undefined,
			onToolStart: sink.onToolStart
				? (observation) => sink.onToolStart?.(observation)
				: undefined,
			onToolFinish: sink.onToolFinish
				? (observation) => sink.onToolFinish?.(observation)
				: undefined,
			onEditAttempt: sink.onEditAttempt
				? (observation) => sink.onEditAttempt?.(observation)
				: undefined,
			onEditApplication: sink.onEditApplication
				? (observation) => sink.onEditApplication?.(observation)
				: undefined,
			onEditFailure: sink.onEditFailure
				? (observation) => sink.onEditFailure?.(observation)
				: undefined,
			onRunTerminated: sink.onRunTerminated
				? (observation) => sink.onRunTerminated?.(observation)
				: undefined,
			onLoopVerdict: sink.onLoopVerdict
				? (observation) => sink.onLoopVerdict?.(observation)
				: undefined,
			onCompactionDiagnostics: sink.onCompactionDiagnostics
				? (observation) => sink.onCompactionDiagnostics?.(observation)
				: undefined,
			onCompactionCompleted: sink.onCompactionCompleted
				? (observation) => sink.onCompactionCompleted?.(observation)
				: undefined,
			// ACT-CLINEMM-ROUND-C-HARNESS-02: the three boundaries that
			// the runtime reports directly.
			//
			// They are forwarded EXPLICITLY, not by spreading the sink,
			// because a spread copies own properties only and would drop
			// every channel implemented on a prototype.
			onSchemaValidation: sink.onSchemaValidation
				? (observation) => sink.onSchemaValidation?.(observation)
				: undefined,
			onToolResultDelivered: sink.onToolResultDelivered
				? (observation) => sink.onToolResultDelivered?.(observation)
				: undefined,
			onProviderReady: sink.onProviderReady
				? (observation) => sink.onProviderReady?.(observation)
				: undefined,
			onEditCheckpointObservation: sink.onEditCheckpointObservation
				? (observation) => sink.onEditCheckpointObservation?.(observation)
				: undefined,
			onEditTargetResolved: sink.onEditTargetResolved
				? (observation) => sink.onEditTargetResolved?.(observation)
				: undefined,
			onEditWriteVerification: sink.onEditWriteVerification
				? (observation) => sink.onEditWriteVerification?.(observation)
				: undefined,
			onProcessObservation: sink.onProcessObservation
				? (observation) => sink.onProcessObservation?.(observation)
				: undefined,
			// ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01: the filesystem
			// permission observation rides the EXISTING command-process
			// observation channel — the same sink, the same identity, the
			// same recorder. No second telemetry store is introduced.
			onFilesystemPermissionObservation: sink.onFilesystemPermissionObservation
				? (observation) => sink.onFilesystemPermissionObservation?.(observation)
				: undefined,
			onRunAbortRequested: sink.onRunAbortRequested
				? (observation) => sink.onRunAbortRequested?.(observation)
				: undefined,
			isTraceEnabled: sink.isTraceEnabled
				? () => sink.isTraceEnabled?.() === true
				: undefined,
			fingerprintToolArguments: sink.fingerprintToolArguments
				? (toolName, input) => sink.fingerprintToolArguments?.(toolName, input)
				: undefined,
			fingerprintFilePath: sink.fingerprintFilePath
				? (resolvedPath) => sink.fingerprintFilePath?.(resolvedPath)
				: undefined,
			fingerprintFileContent: sink.fingerprintFileContent
				? (content) => sink.fingerprintFileContent?.(content)
				: undefined,
		};
	}

	/**
	 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: report the RUN TERMINATION
	 * boundary to the read-only observation sink.
	 *
	 * ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the payload now carries the
	 * ERROR IDENTITY and the TERMINAL PATH of the run boundary.
	 *
	 * Before this ACT the payload was only `{finishReason, durationMs,
	 * iterations}`, so a run that ended `aborted` was indistinguishable
	 * between an explicit cancel, a bounded-recovery controlled stop and a
	 * provider failure — the three produce the same terminal status.
	 *
	 * The `terminalPath` says WHICH production path produced the result:
	 *   - `resolved_run_result`  — the run returned a result object,
	 *   - `caught_exception`     — the run threw and this boundary caught it,
	 *   - `controlled_stop`      — the run ended via a controlled-stop path,
	 *   - `observed_cancellation`— the run ended because an abort was seen.
	 */
	private observeRunTerminated(
		finishReason: AgentFinishReason,
		durationMs: number,
		iterations: number,
		terminal?: {
			status?: string;
			error?: unknown;
			terminalPath?: ModelBehaviorTraceTerminalPath;
			lastKnownModelRequestId?: string;
			lastKnownRequestOutcome?: ModelBehaviorTraceRequestOutcome;
		},
	): void {
		const handler = this.modelBehaviorTraceSink?.onRunTerminated;
		if (!handler) {
			return;
		}
		try {
			const errorName =
				terminal?.error instanceof Error &&
				typeof terminal.error.name === "string" &&
				terminal.error.name.length > 0
					? terminal.error.name
					: undefined;
			const errorMessage = sanitizeTraceErrorMessage(
				terminal?.error instanceof Error ? terminal.error.message : undefined,
			);
			handler({
				...(this.config.sessionId ? { sessionId: this.config.sessionId } : {}),
				...(this.conversation.getConversationId()
					? { taskId: this.conversation.getConversationId() }
					: {}),
				...(this.activeRunId ? { runId: this.activeRunId } : {}),
				...(this.config.providerId
					? { providerId: this.config.providerId }
					: {}),
				...(this.config.modelId ? { modelId: this.config.modelId } : {}),
				payload: {
					finishReason,
					durationMs,
					iterations,
					// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the terminal
					// status and the error identity.
					...(terminal?.status !== undefined
						? { status: terminal.status }
						: {}),
					...(errorName !== undefined ? { errorName } : {}),
					...(errorMessage !== undefined ? { errorMessage } : {}),
					...(terminal?.terminalPath !== undefined
						? { terminalPath: terminal.terminalPath }
						: {}),
					...(terminal?.lastKnownModelRequestId !== undefined
						? { lastKnownModelRequestId: terminal.lastKnownModelRequestId }
						: {}),
					...(terminal?.lastKnownRequestOutcome !== undefined
						? { lastKnownRequestOutcome: terminal.lastKnownRequestOutcome }
						: {}),
				},
			});
		} catch {
			// Failure isolation.
		}
	}

	private inspectLoopForToolCall(
		toolName: string,
		input: unknown,
		toolCallId?: string,
	): void {
		if (this.trackerAbortInFlight || this.loopDetectionDisabled) {
			return;
		}
		// ACT-CLINEMM-ASYNC-OBSERVATION-LOOP-DETECTION-01 (AOL-01).
		//
		// Separate "repeated attempts to perform an action" from "repeated
		// attempts to learn the outcome of an action that is already authorized
		// and executing". The latter is NOT pathological repetition, and
		// classifying it from syntactic identity alone is the defect.
		//
		// The classification is AUTHORITATIVE, not syntactic: only the
		// host-supplied predicate may grant eligibility, and only from existing
		// job/ownership/lifecycle/deadline authorities. Tool name, model-supplied
		// fields and prior success are never sufficient (I03).
		//
		// DETECTOR-STATE CONSERVATION (I10): an eligible call is NOT fed to the
		// tracker at all, so `lastToolName`, `lastToolSignature` and
		// `consecutiveIdenticalCount` are left exactly as they were. It neither
		// advances nor resets ordinary counters, so inserting a legitimate
		// observation cannot launder an ordinary repetition. No separate
		// unbounded polling counter is introduced.
		//
		// FAIL CLOSED (I11): a missing predicate, a `false` result, or a throwing
		// predicate all mean NOT eligible, so behavior is exactly incumbent.
		//
		// NO TOCTOU GAP (W3.1): this is a pre-dispatch classification consulted
		// at adjudication ONLY. It does not replace authoritative execution-time
		// ownership and lifecycle validation inside the observation operation,
		// and it grants no permission to bypass that validation (I05/I08).
		//
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): the
		// OPTIONAL decision reason.
		//
		// The host predicate MAY return a decision object instead of a bare
		// boolean, carrying the authoritative source-derived reason for the
		// refusal. A host that returns `true`/`false` behaves EXACTLY as
		// before — the boolean is read from the same expression as the
		// incumbent, so no behavior can change.
		//
		// The reason is read from the SAME evaluation that produced the
		// boolean. There is deliberately NO second eligibility evaluation:
		// a second evaluation would observe a LATER lifecycle state and
		// would manufacture evidence that differs from the decision the
		// runtime actually made.
		let observationDecision: LoopObservationDecision | undefined;
		if (this.isAuthorizedBoundedObservation !== undefined) {
			let eligible = false;
			try {
				// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01).
				//
				// The INCUMBENT boolean predicate is consulted EXACTLY as
				// before — its contract is unchanged, so every existing
				// caller and every existing test keeps working.
				//
				// When the host ALSO supplies the reason-reporting companion,
				// it is consulted INSTEAD of the boolean predicate — never in
				// addition to it — so the reason comes from the SAME
				// evaluation that produced the decision. There is therefore
				// NO second eligibility evaluation: a second evaluation
				// would observe a LATER lifecycle state and would
				// manufacture evidence that differs from the decision the
				// runtime actually made.
				const call = { name: toolName, input };
				if (this.describeObservationDecision !== undefined) {
					const decision = this.describeObservationDecision(call);
					eligible = decision.eligible === true;
					observationDecision = decision;
				} else {
					eligible = this.isAuthorizedBoundedObservation(call) === true;
				}
			} catch {
				// A failing authority probe must never grant eligibility.
				eligible = false;
				observationDecision = {
					eligible: false,
					reason: "authority_predicate_threw",
				};
			}
			if (eligible) {
				// No verdict is computed for an eligible observation, so none is
				// observed: the observation sink is never given a fabricated
				// verdict.
				//
				// LDC-01: the AUTHORIZED decision is still observed — on the
				// existing `loop_verdict` channel — because "eligible" was
				// previously INVISIBLE (an eligible call produced no record
				// at all, so it could not be told apart from a call that
				// never reached the adjudicator). The observation is
				// read-only and cannot influence the decision above.
				//
				// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C5).
				//
				// THE VERDICT CLASS STAYS INSIDE THE INCUMBENT VOCABULARY.
				//
				// The predecessor recorded the verdict class `"eligible"` for an
				// authorized observation. That token is NOT a member of the
				// incumbent verdict vocabulary (`ok` / `soft` / `hard`), so it was
				// DROPPED by the incident-export allowlist and never reached an
				// exported record. Two events sharing the name `loop_verdict` must
				// carry consistent semantics, so the authorized case reports the
				// incumbent `"ok"` class -- which is factually correct: no repeated
				// call was detected, because the tracker was never consulted for
				// this call.
				//
				// The AUTHORIZATION itself is carried by the decision fields
				// (`observationEligible` / `observationReason`), never by the verdict
				// class. The verdict class keeps its ONE meaning: the class the
				// production loop detector assigned.
				this.observeLoopDecision(
					observationDecision,
					toolName,
					"ok",
					toolCallId,
				);
				return;
			}
		} else {
			// LDC-01: the host supplied NO authority predicate. That is a
			// distinct source-supported condition from "the predicate
			// refused", and it is recorded as such.
			observationDecision = {
				eligible: false,
				reason: "authority_predicate_absent",
			};
		}
		const verdict = this.loopTracker.inspect({ name: toolName, input });
		// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: report the PRODUCTION loop
		// detector's verdict to the read-only observation sink. The verdict
		// itself is computed by the unchanged `LoopDetectionTracker`; this
		// call only OBSERVES it and cannot influence it.
		//
		// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C5).
		//
		// EXACTLY ONE `loop_verdict` RECORD PER ADJUDICATION.
		//
		// The predecessor emitted TWO records for the same adjudication:
		// `observeLoopVerdict` (the incumbent verdict-only record) and
		// `observeLoopDecision` (the LDC-01 decision record). BOTH write to
		// the SAME `onLoopVerdict` channel, so the recorder stored two
		// entries for one adjudication, with the same verdict class and the
		// same tool name. Any consumer counting `loop_verdict` records --
		// including the canonical tracker statistics -- therefore counted
		// every adjudication twice, and the two entries were
		// indistinguishable on the channel itself.
		//
		// Only the decision record is emitted now. It is a strict SUPERSET
		// of the incumbent verdict record: it carries the same verdict class
		// (`ok` / `soft` / `hard`), the same tool name, the same
		// `hasMessage` flag, and the same session/task/run identity, plus
		// the LDC-01 decision fields. The incumbent consumer contract is
		// therefore preserved byte-for-byte, and the channel now carries
		// exactly one record per adjudication.
		//
		// LDC-01: correlate the REFUSAL reason with the verdict and the
		// escalation.
		this.observeLoopDecision(
			observationDecision,
			toolName,
			verdict.kind,
			toolCallId,
		);
		if (verdict.kind === "ok") {
			return;
		}
		if (verdict.kind === "soft") {
			if (verdict.message) {
				this.conversation.appendMessage({
					role: "user",
					content: [{ type: "text", text: verdict.message }],
				});
			}
			return;
		}
		// Hard escalation — genuine terminal condition (stuck loop). Bypass
		// the MistakeTracker (which is now advisory-by-default) and abort
		// the runtime directly so the user can intervene.
		this.trackerAbortInFlight = true;
		const message =
			verdict.message ??
			`Detected repeated tool calls to \`${toolName}\`; stopping to avoid a loop.`;
		this.conversation.appendMessage({
			role: "user",
			content: [{ type: "text", text: message }],
		});
		// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the loop-detector hard
		// escalation declares its OWN origin, so it is distinguishable from
		// an explicit user cancel in the retained evidence.
		this.activeRuntime?.abort(message, "loop_detector_escalation");
	}

	/**
	 * ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01 (LDC-01): report the
	 * AUTHORITATIVE loop-adjudication DECISION to the read-only observation
	 * sink.
	 *
	 * WHAT THIS IS
	 * ------------
	 * The decision record answers the question this ACT exists to answer:
	 * *why* was a repeated tool call counted by the loop detector rather than
	 * treated as an eligible bounded observation?
	 *
	 * It is emitted on the EXISTING `loop_verdict` channel — no new
	 * telemetry infrastructure, no new recorder, no new dump path. The
	 * existing recorder's default-OFF semantics, bounded retention, privacy
	 * contract and failure isolation all apply unchanged.
	 *
	 * WHAT IT NEVER DOES
	 * -------------------
	 * It never computes, re-derives or alters a decision; it never performs
	 * a second eligibility evaluation; it never influences admission,
	 * waiting, abort, cancellation or continuation; and it never carries a
	 * raw command body, raw arguments, stdout/stderr, credentials or model
	 * content. The captured fields are a closed-vocabulary reason token, a
	 * privacy-safe job identifier, an operation CLASS label, a request-MODE
	 * label derived from the argument shape only, the authoritative
	 * lifecycle state, and the verdict class.
	 *
	 * @param decision the decision observed in the SAME evaluation that
	 *   produced the eligibility boolean; `undefined` means the host
	 *   supplied no reason.
	 * @param toolName the tool name (the existing channel already carries it)
	 * @param verdictClass the INCUMBENT production verdict class
	 *   (`"ok"` / `"soft"` / `"hard"`). An authorized observation reports
	 *   `"ok"`, because the loop tracker was never consulted for that call.
	 *   The verdict class stays inside the incumbent vocabulary; the
	 *   authorization itself is carried by the decision fields, never by a
	 *   synthetic verdict token.
	 */
	private observeLoopDecision(
		decision: LoopObservationDecision | undefined,
		toolName: string,
		verdictClass: string,
		toolCallId?: string,
	): void {
		const handler = this.modelBehaviorTraceSink?.onLoopVerdict;
		if (!handler) {
			return;
		}
		try {
			handler({
				...(this.config.sessionId ? { sessionId: this.config.sessionId } : {}),
				...(this.conversation.getConversationId()
					? { taskId: this.conversation.getConversationId() }
					: {}),
				...(this.activeRunId ? { runId: this.activeRunId } : {}),
				...(this.config.providerId
					? { providerId: this.config.providerId }
					: {}),
				...(this.config.modelId ? { modelId: this.config.modelId } : {}),
				payload: {
					// The verdict class and the tool name are the fields the
					// EXISTING channel already carries, so the existing
					// normalizer and the existing analysis keep working.
					verdict: verdictClass,
					toolName,
					hasMessage: false,
					//
					// ACT-CLINEMM-LOOP-DETECTOR-DECISION-CAPTURE-01-CORRECTION-01 (C4).
					//
					// THE INVOCATION IDENTITY OF THE RESPONSIBLE CALL.
					//
					// The record previously carried only session/task/run
					// identity and the tool NAME. That is CHRONOLOGY: it
					// says WHICH TASK the record belongs to, but not WHICH
					// INVOCATION was adjudicated. Two observations of the
					// same tool in the same run are indistinguishable, so an
					// exported decision could not be connected to the
					// invocation that caused it, nor to the escalation it
					// produced.
					//
					// `toolCallId` is the EXISTING invocation identity the
					// runtime already uses to correlate a tool call with its
					// start and its result (`toolStartedAt`,
					// `toolInputs`). It is the same identity the tool-call
					// records carry, so the exported decision joins the
					// existing correlation key rather than inventing one.
					//
					// It is ABSENT when the runtime had no invocation
					// identity to report — never synthesized.
					...(toolCallId ? { toolCallId } : {}),
					// LDC-01: the decision reason and its privacy-safe
					// correlates. ABSENT when the host supplied no reason —
					// never synthesized.
					...(decision
						? {
								observationEligible: decision.eligible,
								observationReason: decision.reason,
								...(decision.jobId !== undefined
									? { observationJobId: decision.jobId }
									: {}),
								...(decision.operationClass !== undefined
									? { observationOperationClass: decision.operationClass }
									: {}),
								...(decision.requestMode !== undefined
									? { observationRequestMode: decision.requestMode }
									: {}),
								...(decision.jobState !== undefined
									? { observationJobState: decision.jobState }
									: {}),
							}
						: {}),
				},
			});
		} catch {
			// Failure isolation: the recorder must never affect the runtime.
		}
	}

	/**
	 * Enqueue a mistake-record onto the serial tracker work chain. The
	 * runtime event stream is synchronous but `MistakeTracker.record`
	 * is async — chaining onto a shared promise preserves ordering
	 * (legacy parity) and lets `executeRun` await draining before
	 * returning the `AgentResult`.
	 *
	 * When the tracker returns `action: "stop"`, append the stop notice
	 * to the conversation and abort the active runtime so the run ends
	 * with `finishReason: "aborted"`.
	 */
	private enqueueMistakeRecord(input: {
		iteration: number;
		reason: "api_error" | "invalid_tool_call" | "tool_execution_failed";
		details?: string;
		forceAtLimit?: boolean;
	}): void {
		if (this.trackerAbortInFlight) {
			return;
		}
		this.activeTrackerWork = this.activeTrackerWork.then(async () => {
			if (this.trackerAbortInFlight) {
				return;
			}
			const outcome = await this.mistakeTracker.record(input);
			if (outcome.action === "stop") {
				this.trackerAbortInFlight = true;
				this.trackerStopReason = outcome.reason ?? outcome.message;
				this.conversation.appendMessage({
					role: "user",
					content: [{ type: "text", text: outcome.message }],
				});
				// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the mistake tracker's
				// stop action is a RUNTIME-controlled stop, distinct from an
				// explicit user cancel.
				//
				// ACT-CLINEMM-RUNTIME-CONTROLLED-STOP-CAUSAL-CLOSURE-01
				// -CORRECTION-01 (W1): the producer DECLARES its own
				// authority. Without this declaration the abort observation
				// carried NO `stopAuthority` at all, so the mistake tracker
				// was indistinguishable from every other unclassified
				// producer — the capture said nothing rather than saying
				// "the mistake tracker decided this".
				this.activeRuntime?.abort(
					outcome.reason ?? outcome.message,
					"runtime_controlled_stop",
					"mistake_tracker",
				);
			}
		});
	}

	private buildLegacyResult(input: {
		runResult: AgentRunResult | undefined;
		thrownError: Error | undefined;
		startedAt: Date;
		endedAt: Date;
	}): AgentResult {
		const { runResult, thrownError, startedAt, endedAt } = input;
		const durationMs = endedAt.getTime() - startedAt.getTime();
		const finishReason: AgentFinishReason = thrownError
			? "error"
			: deriveFinishReason(runResult);
		const text =
			(runResult?.status === "failed" ? runResult.error?.message : undefined) ||
			runResult?.outputText ||
			"";
		const usage: LegacyAgentUsage = runResult
			? {
					inputTokens: runResult.usage.inputTokens,
					outputTokens: runResult.usage.outputTokens,
					cacheReadTokens:
						runResult.usage.cacheReadTokens > 0
							? runResult.usage.cacheReadTokens
							: undefined,
					cacheWriteTokens:
						runResult.usage.cacheWriteTokens > 0
							? runResult.usage.cacheWriteTokens
							: undefined,
					totalCost: runResult.usage.totalCost,
				}
			: this.currentRunUsage;
		const messages = this.conversation.getMessages();
		const modelInfo = tryGetModelInfo(this.config);
		// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: report the RUN TERMINATION
		// boundary — the production finish reason plus the run's active
		// duration. This is what lets the offline analysis answer "did the
		// task actually converge, and how long did it take?".
		//
		// ACT-CLINEMM-SDK-ABORT-CAUSE-RETENTION01: the terminal status, the
		// error identity and the terminal path are reported alongside it, so
		// the retained evidence distinguishes an explicit cancel from a
		// controlled stop from a provider failure.
		const terminalPath: ModelBehaviorTraceTerminalPath = thrownError
			? "caught_exception"
			: runResult?.status === "aborted"
				? "observed_cancellation"
				: "resolved_run_result";
		const terminalError =
			thrownError ??
			(runResult?.status === "failed" ? runResult.error : undefined) ??
			(runResult?.status === "aborted" ? runResult.error : undefined);
		this.observeRunTerminated(
			finishReason,
			durationMs,
			runResult?.iterations ?? 0,
			{
				...(runResult?.status !== undefined
					? { status: runResult.status }
					: {}),
				...(terminalError !== undefined ? { error: terminalError } : {}),
				terminalPath,
				...(this.lastKnownModelRequestId !== undefined
					? { lastKnownModelRequestId: this.lastKnownModelRequestId }
					: {}),
				...(this.lastKnownRequestOutcome !== undefined
					? { lastKnownRequestOutcome: this.lastKnownRequestOutcome }
					: {}),
			},
		);
		if (thrownError) {
			throw thrownError;
		}
		return {
			text,
			usage,
			messages,
			toolCalls: this.currentRunToolCalls,
			iterations: runResult?.iterations ?? 0,
			finishReason,
			model: {
				id: this.config.modelId,
				provider: this.config.providerId,
				info: modelInfo,
			},
			startedAt,
			endedAt,
			durationMs,
		};
	}
}

// =============================================================================
// Module-level helpers
// =============================================================================

function leveledLog(
	logger: BasicLogger | undefined,
	level: "debug" | "info" | "warn" | "error",
	message: string,
	metadata?: Record<string, unknown>,
): void {
	if (!logger) {
		return;
	}
	if (level === "debug") {
		logger.debug(message, metadata);
		return;
	}
	if (level === "error" && logger.error) {
		logger.error(message, metadata);
		return;
	}
	const severity: "info" | "warn" | "error" =
		level === "warn" ? "warn" : level === "error" ? "error" : "info";
	logger.log(message, { ...metadata, severity });
}

function deriveFinishReason(
	runResult: AgentRunResult | undefined,
): AgentFinishReason {
	if (!runResult) {
		return "error";
	}
	switch (runResult.status) {
		case "completed":
			return "completed";
		case "aborted":
			return "aborted";
		case "failed":
			return "error";
	}
}

async function buildUserTurnContent(
	userMessage: string,
	userImages: string[] | undefined,
	userFiles: string[] | undefined,
	loader: AgentConfig["userFileContentLoader"],
): Promise<Message["content"]> {
	// Import lazily to avoid a circular-import hazard via runtime barrels.
	const { buildInitialUserContent } = await import("./user-input-builder");
	return buildInitialUserContent(userMessage, userImages, userFiles, loader);
}

function tryGetModelInfo(config: AgentConfig): ModelInfo | undefined {
	return resolveKnownModelsFromConfig(config)?.[config.modelId];
}
