import { join } from "node:path";

// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01, A1/A2/A3).
//
// The transport authority and the destination origin authority live in
// `@cline/llms`.
//
// They are reached through a LAZY, DEFENSIVE accessor rather than a
// module-scope binding for one concrete reason: the compaction module is
// imported by hosts and witnesses that substitute `@cline/llms` wholesale.
// A module-scope named import would make every such substitute fail at the
// FIRST CALL, because a substituted module does not carry these exports.
//
// The accessor therefore resolves the authority when it is needed and
// degrades to "NOT ESTABLISHED" when the module does not provide it. That
// degradation is the SAFE direction: an unestablished transport grants no
// reasoning-authorization requirement (every reasoning block is measured,
// exactly as before this repair) and an unestablished destination grants
// no opaque replay authority (the reasoning the wire would also drop is
// not measured). Neither can silently exclude content the provider
// receives.
type LlmTransportAuthority = {
	buildReasoningOriginAuthority?: (input: {
		providerId: string;
		baseUrl: string | undefined;
	}) => string | undefined;
	/**
	 * ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A2): the SINGLE
	 * destination origin-authority resolver. It consumes the route facts
	 * (provider id, configured base URL, API line) and produces the ONE
	 * destination authority the wire, the budget authority, the task-contract
	 * guard and the compaction trigger all use.
	 */
	resolveDestinationOriginAuthority?: (input: {
		providerId: string;
		baseUrl?: string | undefined;
		apiLine?: string | undefined;
	}) => string | undefined;
	resolveEffectiveBaseUrl?: (input: {
		providerId: string;
		baseUrl?: string | undefined;
		apiLine?: string | undefined;
	}) => string | undefined;
	resolveTransportFacts?: (input: { providerId: string; model?: unknown }) => {
		client?: string;
		apiProtocol?: string;
		// ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A1): the
		// EFFECTIVE transport — the serializer that actually runs.
		effectiveClient?: string;
	};
};

let llmTransportAuthority: LlmTransportAuthority | undefined;
let llmTransportAuthorityResolved = false;

function getLlmTransportAuthority(): LlmTransportAuthority {
	if (!llmTransportAuthorityResolved) {
		llmTransportAuthorityResolved = true;
		try {
			llmTransportAuthority =
				require("@cline/llms") as Partial<LlmTransportAuthority>;
		} catch {
			llmTransportAuthority = undefined;
		}
	}
	return llmTransportAuthority ?? {};
}

import {
	computeCandidateContentFingerprint,
	estimateRequestInputTokens,
	type CompactionShadowObservation,
	type CompactionShadowSink,
	type MessageWithMetadata,
	omitUnauthorizedReasoningBlocks,
	projectPredictiveContextPressure,
	requiresSignedReasoningCapability,
} from "@cline/shared";
import {
	CompactionCandidateCaptureStore,
	type CompactionCandidateSnapshot,
	filterCapturableRequestOptions,
	isCompactionCandidateCaptureArmed,
	resolveCompactionCandidateCaptureStorageRoot,
} from "../../runtime/observability/compaction-candidate-capture";
import { resolveModelBehaviorTraceBudget } from "../../runtime/observability/model-behavior-trace";
import { resolveConnectionProviderConfig } from "../../services/llms/handler-factory";
import {
	captureCompactionBudgetEmergency,
	captureCompactionExecuted,
	captureCompactionSkipped,
	type TelemetryCompactionStrategy,
} from "../../services/telemetry/core-events";
import {
	canonicalSourceMessages,
	canonicalSourcePrefixKey,
	countCanonicalSourceMessages,
	createSessionCompactionState,
	projectSessionCompactionState,
	type SessionCompactionState,
} from "../../session/models/session-compaction";
import type {
	CoreCompactionConfig,
	CoreCompactionContext,
	CoreCompactionMode,
	CoreCompactionResult,
	CoreCompactionStrategy,
	CoreCompactionSummarizationUsage,
	CoreSessionConfig,
} from "../../types/config";
import type { ProviderConfig } from "../../types/provider-settings";
import {
	type AdjudicationEvidenceRegistry,
	applyAdjudicationContinuityToCompactedMessages,
	deriveAcceptedAdjudications,
} from "./adjudication-continuity";
import { runAgenticCompaction } from "./agentic-compaction";
import { runBasicCompaction } from "./basic-compaction";
import {
	applyUserContextCeiling,
	COMPACTION_TRIGGER_RATIO,
	createTokenEstimator,
	DEFAULT_MAX_INPUT_TOKENS,
	DEFAULT_PRESERVE_RECENT_TOKENS,
	DEFAULT_TARGET_RATIO,
	findLatestSummaryIndex,
	isCompactionCancellation,
	MAX_INPUT_UNDERESTIMATE_FACTOR,
	normalizeUserContextCeiling,
	resolveEffectiveMaxInputTokens,
} from "./compaction-shared";
import { applyVerifiedEvidenceToCompactedMessages } from "./evidence-continuity";
import {
	isPckPrefixCaptureEnabled,
	recordPckPrefixCapture,
} from "./precompaction-knowledge-checkpoint/pck-capture";
import type { PrefixPreservingParentAuthority } from "./precompaction-knowledge-checkpoint/prefix-preserving-request";
import { selectPrefixPreservingRoute } from "./precompaction-knowledge-checkpoint/prefix-preserving-request";
import {
	assembleParentRequestAuthority,
	isPckPrefixPreservingEnabled,
} from "./precompaction-knowledge-checkpoint/prefix-preserving-route";
import {
	applyCheckpointToCompactedMessages,
	type ProjectableCheckpointRecord,
} from "./precompaction-knowledge-checkpoint/projection";
import {
	isPckClosedEnabled,
	type PckAttemptIdentity,
	type PckGenerate,
	type PckObservedAttempt,
	resolvePckDeadlineMs,
	runPckAttempt,
} from "./precompaction-knowledge-checkpoint/runtime";
import { applySourceBoundEvidenceToCompactedMessages } from "./source-bound-evidence";
import { selectTaskConditionedEvidenceAtBoundary } from "./task-conditioned-evidence-selection";
import { applyTaskContractToCompactedMessages } from "./task-contract";

export interface ContextPipelinePrepareTurnInput {
	agentId: string;
	conversationId: string;
	parentAgentId: string | null;
	iteration: number;
	messages: CoreCompactionContext["messages"];
	apiMessages: CoreCompactionContext["messages"];
	abortSignal: AbortSignal;
	systemPrompt: string;
	tools: unknown[];
	model: CoreCompactionContext["model"];
	/**
	 * Set by the runtime when the provider rejected the previous request as
	 * exceeding the model's context window. Forces a compaction regardless of
	 * the token-estimate trigger (the estimate just proved wrong) and uses the
	 * deterministic basic strategy — recovery must not depend on another
	 * successful LLM request.
	 */
	overflowRecovery?: boolean;
	/**
	 * Actual provider-reported input tokens for the previous request this run,
	 * used as a floor on the char-based estimate so dense content still triggers
	 * compaction. See AgentPrepareTurnContext.previousRequestInputTokens.
	 */
	previousRequestInputTokens?: number;
	/**
	 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
	 *
	 * The PREPARATION REQUEST IDENTITY — the id the agent runtime minted
	 * ONCE, EARLY, before this compaction seam ran, for the model request
	 * being prepared.
	 *
	 * It is forwarded here so the compaction DECISION can be joined to the
	 * exact request it measured, and that request to the provider dispatch
	 * and the provider-reported usage. Before this, the decision seam
	 * minted its own identity (`sessionId#iteration#decisionOrdinal`)
	 * because the preparation id was not reachable here, which made the
	 * join inferential (chronological pairing) rather than authoritative.
	 *
	 * ABSENT (never synthesized) when the host did not supply one.
	 */
	preparationRequestId?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
	 *
	 * The formatting-relevant REQUEST OPTIONS of the request being prepared.
	 *
	 * They are forwarded so a private candidate capture can record the
	 * options that affect how the provider renders the candidate (thinking
	 * mode, reasoning effort, tool-choice, output limits). Without them the
	 * captured candidate could not be replayed equivalently.
	 *
	 * The capture NEVER records a credential: the option bag is filtered
	 * before it reaches the capture.
	 */
	requestOptions?: Readonly<Record<string, unknown>>;
	emitStatusNotice?: (
		message: string,
		metadata?: Record<string, unknown>,
	) => void;
	/**
	 * ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01.
	 *
	 * The Pre-Compaction Knowledge Checkpoint seam, forwarded by the
	 * state-aware wrapper into the seam that OWNS the compaction
	 * eligibility decision.
	 *
	 * It travels WITH the specific compaction invocation, so the
	 * checkpoint is generated by — and belongs to — the compaction that
	 * actually ran, and never by a turn that merely prepared a request.
	 *
	 * ABSENT when the feature is disabled or the host did not supply the
	 * seam.
	 */
	knowledgeCheckpoint?: {
		generate: PckGenerate;
		decisionId: () => string;
		deadlineMs?: () => number;
		/**
		 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
		 * — C6.
		 *
		 * The ACTUAL RESOLVED inference policy of the checkpoint request.
		 *
		 * It is resolved at the policy's own boundary and read here only
		 * for the capture. It is never a substituted or reconstructed
		 * value.
		 */
		resolvedInferencePolicyId?: () => string | undefined;
	};
	/**
	 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01.
	 *
	 * The channel through which the compaction reports the
	 * PROVIDER-REPORTED USAGE of the auxiliary inferences it performed.
	 *
	 * It is OUT OF BAND on purpose: a compaction that rejected its
	 * candidate, was cancelled, or was refused at the persistence boundary
	 * produced no transcript, so a usage field on the compaction's RESULT
	 * would be lost exactly in the cases where the inference was still paid
	 * for.
	 *
	 * It is forwarded into the compaction invocation VERBATIM, so the
	 * summarizer's usage reaches the accounting owner whatever the
	 * compaction's outcome.
	 */
	reportAuxiliaryUsage?: (usage: CoreCompactionSummarizationUsage) => void;
}

export interface ContextPipelinePrepareTurnResult {
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	 * (tenth-pass): `messages` is INTENTIONALLY OPTIONAL at the
	 * type level. The post-fix runtime contract has three
	 * return shapes from `prepareTurn`:
	 *
	 *   1. `undefined`  — no return at all (no producer-side
	 *                     W publication possible, used in the
	 *                     pre-fix compact path before the
	 *                     producer-cadence GREEN).
	 *   2. `{ messages, systemPrompt?, currentWorkingContext-
	 *        Estimate? }` — projection in progress; downstream
	 *        at agent-runtime.ts:2319-2324 replaces the
	 *        upstream `request` with the projected shape.
	 *   3. `{ currentWorkingContextEstimate }` — metadata-
	 *        only return; `messages` and `systemPrompt` are
	 *        intentionally NOT set. Downstream falls through
	 *        the projection branches (`next === request`,
	 *        semantic conservation) but reads W from the
	 *        result.
	 *
	 * The optionality reflects the actual contract; making
	 * it required (as it was pre-tenth-pass) forces a type
	 * lie on the metadata-only return and would require
	 * either a runtime cast or a structural-subtype
	 * helper. Type-level optionality is the cleanest
	 * expression of the contract.
	 */
	messages?: CoreCompactionContext["messages"];
	/**
	 * Same: optional for the metadata-only return path.
	 * Downstream at agent-runtime.ts:2323 only replaces the
	 * upstream `request.systemPrompt` when
	 * `result.systemPrompt !== undefined`, so a metadata-only
	 * return preserves the upstream systemPrompt by construction.
	 */
	systemPrompt?: string;
	/**
	 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-AUTHORITY-PUBLISH01:
	 * working-context authority published at the prepare-turn seam.
	 * Computed from the FINAL returned request shape (systemPrompt +
	 * messages + tools) by CANONICAL_W_ESTIMATOR, NOT from the
	 * pre-compaction `shouldCompact()` inputs. Independent of provider
	 * billing / input accounting (structural provider-usage non-
	 * interference via TokenEstimatedRequest). Optional at the type
	 * level for back-compat with hosts that have not yet been
	 * upgraded; the state-aware wrapper always publishes W when the
	 * upstream `compact` returned a result.
	 */
	currentWorkingContextEstimate?: number;
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the EFFECTIVE
	 * request-input ceiling this turn enforces.
	 *
	 * Published so the agent runtime can enforce the SAME ceiling against
	 * the FINAL provider request — the one that includes any `beforeModel`
	 * hook mutations. The runtime captures it verbatim and never resolves,
	 * relaxes, or invents a limit of its own.
	 *
	 * ADDITIVE-OPTIONAL. A host that publishes no ceiling leaves the
	 * runtime-side check disabled.
	 */
	maxRequestTokens?: number;
	/**
	 * ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01.
	 *
	 * The ACCEPTED Pre-Compaction Knowledge Checkpoint records, carried
	 * from the compaction that PRODUCED this result.
	 *
	 * The records are produced by the seam that OWNS the compaction
	 * eligibility decision, and they travel with the SPECIFIC compaction
	 * invocation that generated them. The state-aware wrapper consumes
	 * them from the result it received, so a checkpoint can never be
	 * projected against a compaction that did not generate it.
	 *
	 * ABSENT when no checkpoint was generated, when the attempt produced
	 * no accepted record, or when the feature is disabled.
	 */
	knowledgeCheckpointRecords?: readonly ProjectableCheckpointRecord[];
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01) —
	 * C6.
	 *
	 * The OBSERVED checkpoint attempt, carried with the records.
	 *
	 * It travels with the SPECIFIC compaction invocation that generated
	 * it, so the capture can record the gate-admitted count AND the
	 * installed count, which are DISTINCT.
	 */
	knowledgeCheckpointObserved?: PckObservedAttempt;
	/**
	 * The CAPTURE CONTEXT for the observed attempt.
	 *
	 * It travels with the attempt for the same reason.
	 */
	knowledgeCheckpointCaptureContext?: {
		readonly sessionId?: string;
		readonly parentRequestId?: string;
		readonly providerId?: string;
		readonly modelId?: string;
		readonly resolvedInferencePolicyId?: string;
		readonly decisionId?: string;
	};
}

export type ContextPipelinePrepareTurn = (
	context: ContextPipelinePrepareTurnInput,
) => Promise<ContextPipelinePrepareTurnResult | undefined>;

type EstimateMessageTokens = ReturnType<typeof createTokenEstimator>;

type BuiltinCompactionStrategyOptions = {
	context: CoreCompactionContext;
	providerConfig: ProviderConfig;
	compaction: CoreCompactionConfig | undefined;
	estimateMessageTokens: EstimateMessageTokens;
	logger: Pick<CoreSessionConfig, "logger">["logger"];
};

type BuiltinCompactionStrategyRunner = (
	options: BuiltinCompactionStrategyOptions,
) =>
	| Promise<CoreCompactionResult | undefined>
	| CoreCompactionResult
	| undefined;

export interface ContextCompactionPrepareTurnOptions {
	mode?: CoreCompactionMode;
	manualTargetRatio?: number;
	/** Overrides layered over `config.compaction`. */
	compaction?: Partial<CoreCompactionConfig>;
	/**
	 * ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01.
	 *
	 * The Pre-Compaction Knowledge Checkpoint seam.
	 *
	 * It is supplied to the seam that OWNS the compaction eligibility
	 * decision, because the checkpoint is an ADDITIONAL provider model
	 * call and must be paid for ONLY by a decision that was actually
	 * ELIGIBLE and that actually ran the AGENTIC strategy.
	 *
	 * The seam is absent whenever the feature is disabled, so nothing
	 * downstream changes.
	 */
	knowledgeCheckpoint?: {
		generate: PckGenerate;
		decisionId: () => string;
		deadlineMs?: () => number;
		/**
		 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
		 * — C6.
		 *
		 * The ACTUAL RESOLVED inference policy of the checkpoint request.
		 *
		 * It is resolved at the policy's own boundary and read here only
		 * for the capture. It is never a substituted or reconstructed
		 * value.
		 */
		resolvedInferencePolicyId?: () => string | undefined;
	};
}

const LONG_CONVERSATION_TARGET_RATIO = 0.5;

// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01: the cancellation
// classifier now lives in `compaction-shared.ts`, because the agentic
// compactor needs the SAME rule and `compaction.ts` already imports that
// module — a local copy here would let the two boundaries drift.

/**
 * ACT-CLINEMM-CMP05-CANCELLATION-COMMIT-AUTHORITY-01.
 *
 * The INSTALLATION AUTHORITY CHECK, at the boundary that OWNS the
 * installation.
 *
 * THE COMMIT POINT
 * ----------------
 *
 * The compaction's installation is committed by the `saveState()` call in
 * `createCompactionStateAwarePrepareTurn()`. That call is NOT the durable
 * linearization point on its own: the host's `saveState` implementation
 * validates the state, enqueues the write behind the session's write queue,
 * and only then performs the atomic file write that actually replaces the
 * persisted sidecar. Several ASYNCHRONOUS boundaries sit between the
 * acceptance decision and that durable write.
 *
 * The check therefore belongs IMMEDIATELY BEFORE `saveState` is invoked:
 * that is the last point at which this seam still has authority to refuse
 * the installation. After `saveState` is invoked the write is in flight
 * and cancelling would be a rollback of an already committed compaction,
 * which this contract does NOT do.
 *
 * THE AUTHORITY
 * -------------
 *
 * The SAME abort signal that the acceptance decision consults
 * (`runAgenticCompaction()`) is consulted here. It is the single
 * cancellation authority; this is not a second one, and it does not
 * introduce a new state.
 *
 * WHY IT IS NEEDED
 * ----------------
 *
 * The acceptance decision runs BEFORE the enrichment pipeline — the task
 * contract, the verified-outcome carry-forward, the source-bound evidence
 * carry-forward and the adjudication carry-forward — and every one of those
 * is `await`ed. A cancellation signalled during that window arrives AFTER
 * the summary was accepted and BEFORE the state is written, and without this
 * check it was simply ignored: the state was written and a successful
 * compaction was published for work the user had already cancelled.
 */
function isInstallationCancelled(
	abortSignal: AbortSignal | undefined,
): boolean {
	return abortSignal?.aborted === true;
}

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-01 A1) —
 * THE INSTALLATION OUTCOME.
 *
 * What the host reports about a compaction installation.
 *
 * The outcome is a DISCRIMINATED UNION: a successful installation and an
 * unsuccessful one are DISTINCT typed variants, and an unsuccessful one
 * ALWAYS carries an ESTABLISHED refusal reason.
 *
 * - `{ installed: true }` — the state was durably installed.
 * - `{ installed: false, reason: "cancelled" }` — the durable commit
 *   boundary refused the replacement because the turn was cancelled.
 * - `{ installed: false, reason: "persistence_failed" }` — the durable
 *   replacement FAILED, or the state was refused before the commit
 *   boundary because it does not project onto the session's messages.
 * - `{ installed: false, reason: "stale_state" }` — the incoming state is
 *   OLDER than the state already installed, so it was skipped.
 *
 * WHY THE REASONS ARE DISTINCT
 * -----------------------------
 *
 * The three refusals are THREE DIFFERENT FACTS with three different
 * remedies:
 *
 *   - a CANCELLATION is the user's intent and is not retried;
 *   - a PERSISTENCE FAILURE is a fault and may be retried or surfaced;
 *   - a STALE STATE is a benign skip: the newer state already won, and
 *     nothing is wrong at all.
 *
 * Reporting a stale-state skip as a cancellation is a MISDIAGNOSIS: it
 * tells an operator the user stopped the turn when the user did nothing
 * wrong. Reporting it as a persistence failure is equally wrong: it
 * invents a fault that did not occur.
 *
 * A cancellation is therefore NEVER reported without cancellation
 * authority, and a filesystem failure is NEVER reported for a
 * non-filesystem refusal.
 */
export type CompactionInstallationOutcome =
	| { readonly installed: true }
	| {
			readonly installed: false;
			readonly reason: CompactionInstallationRefusalReason;
	  };

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-01 A1) —
 * THE ESTABLISHED REFUSAL REASONS.
 *
 * Every unsuccessful installation names one of these. There is no
 * "unspecified" refusal: an outcome without an established reason is not a
 * well-formed report.
 */
export type CompactionInstallationRefusalReason =
	| "cancelled"
	| "persistence_failed"
	| "stale_state";

/**
 * ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01 — THE HOST'S
 * INSTALLATION REPORT.
 *
 * Everything a host may return from `saveState`.
 *
 * `void` is part of it because a host that installs the state and reports
 * NOTHING is the historical contract, and such a function must stay
 * assignable to the `saveState` signature.
 */
export type CompactionInstallationReport =
	| void
	| boolean
	| CompactionInstallationOutcome;

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-01 A1) —
 * THE OUTCOME NORMALIZER.
 *
 * It maps the host's return value onto ONE shape, and it is deliberately
 * CONSERVATIVE about the HISTORICAL contract:
 *
 * - `undefined` / `void` — the host reports no outcome, which is the
 *   HISTORICAL contract: the installation is treated as committed;
 * - `true` — installed;
 * - `false` — refused, with the reason UNKNOWN. The refusal is reported as
 *   a cancellation, which is the PRE-EXISTING behaviour, so no existing
 *   host's diagnosis changes;
 * - the object form — installed or refused, with the host's OWN reason.
 *
 * THE LEGACY SHAPES ARE PRESERVED EXACTLY
 * ----------------------------------------
 *
 * The bare `false` and the reason-less object are the LEGACY contracts and
 * they keep their historical meaning. A reason-less object is a host that
 * has not opted into the structured form; it is reported as a cancellation
 * because that is what it meant before.
 *
 * The defect this repair closes is DIFFERENT and narrower: the STRUCTURED
 * form must not be able to express an unsuccessful installation WITHOUT an
 * established reason. A host that opts into the structured form names the
 * refusal it actually observed.
 */
function normalizeInstallationOutcome(
	outcome: CompactionInstallationReport | undefined,
): {
	installed: boolean;
	reason?: CompactionInstallationRefusalReason;
} {
	if (outcome === undefined || outcome === null) {
		return { installed: true };
	}
	if (typeof outcome === "boolean") {
		return outcome
			? { installed: true }
			: { installed: false, reason: "cancelled" };
	}
	if (outcome.installed) {
		return { installed: true };
	}
	// The STRUCTURED form always names its refusal. A host that reports an
	// unsuccessful installation without an established reason is reporting
	// an ill-formed outcome; the conservative reading of an UNNAMED refusal
	// is the historical one (a cancellation), and it is NOT an invented
	// filesystem failure.
	const reason: CompactionInstallationRefusalReason =
		outcome.reason ?? "cancelled";
	return { installed: false, reason };
}

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-01 A1) —
 * THE REFUSAL DIAGNOSIS.
 *
 * The three refusals are three DIFFERENT facts, and each one is named by
 * the fact it actually is:
 *
 *   - a CANCELLATION names the user's intent;
 *   - a PERSISTENCE FAILURE names the fault;
 *   - a STALE STATE names the benign skip: the newer state already won.
 *
 * A stale-state skip is never reported as a cancellation, and it is never
 * reported as a filesystem failure.
 */
function describeInstallationRefusal(
	reason: CompactionInstallationRefusalReason,
): string {
	switch (reason) {
		case "cancelled":
			return "Skipped agentic compaction: the turn was cancelled before the compaction was durably installed";
		case "stale_state":
			return "Skipped agentic compaction: a newer compaction state is already installed";
		case "persistence_failed":
			return "Skipped agentic compaction: the compaction could not be durably installed";
	}
}

/**
 * ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01 (AMENDMENT-01 A1) —
 * THE REFUSAL KIND.
 *
 * The published kind names the refusal boundary and the refusal reason, so
 * a consumer can tell the three refusals apart without parsing prose.
 */
function describeInstallationRefusalKind(
	reason: CompactionInstallationRefusalReason,
):
	| "cancelled_before_durable_commit"
	| "persistence_failed_at_durable_commit"
	| "stale_state_at_durable_commit" {
	switch (reason) {
		case "cancelled":
			return "cancelled_before_durable_commit";
		case "stale_state":
			return "stale_state_at_durable_commit";
		case "persistence_failed":
			return "persistence_failed_at_durable_commit";
	}
}

/**
 * ACT-CLINEMM-CMP05-CANCELLATION-COMMIT-AUTHORITY-01.
 *
 * THE SUCCESS PUBLICATION GATE.
 *
 * THE ORDERING PROBLEM
 * --------------------
 *
 * The compaction's SUCCESS PUBLICATION ("compacted") is emitted by the
 * inner seam, which runs the compaction strategy and returns the compacted
 * transcript. The INSTALLATION is performed by the OUTER seam — this one —
 * which writes the replacement state.
 *
 * So the publication naturally PRECEDES the installation. That ordering is
 * only safe while nothing can refuse the installation between the two.
 * With the installation authority check in place, something CAN: a
 * cancellation signalled in the window between the publication and the
 * installation refuses the write, and a publication that already claimed a
 * successful compaction would then be a lie — the operator would be told a
 * compaction happened when nothing was installed.
 *
 * THE FIX
 * -------
 *
 * The publication is DEFERRED past the installation and RELEASED only when
 * the installation actually committed. The interception reuses the seam's
 * EXISTING `emitStatusNotice` channel — the same channel the imported-
 * history seam already intercepts — so no new channel and no new contract
 * are introduced.
 *
 * Every OTHER notice is passed through immediately and in order, so the
 * observable notice sequence is unchanged apart from the success notice
 * moving after the installation it describes. That is the point: the
 * success notice now describes an installation that actually happened.
 *
 * The buffered notice is RELEASED when the installation committed, and
 * SUPPRESSED when the installation was refused by the cancellation
 * authority. In the refused case the outer seam reports the compaction as
 * SKIPPED, which is the truthful outcome.
 */
interface DeferredCompactionSuccessPublication {
	/** The buffered success notice, when one was published. */
	readonly pending: {
		readonly message: string;
		readonly metadata: unknown;
	} | null;
	/** The interception installed on the inner seam's context. */
	readonly intercept: (
		message: string,
		metadata?: Record<string, unknown>,
	) => void;
	/**
	 * Release the buffered success notice, if any.
	 *
	 * Called ONLY after the installation committed.
	 */
	readonly release: () => void;
	/**
	 * Drop the buffered success notice, if any.
	 *
	 * Called when the installation was refused, so no successful
	 * compaction is published for work that was not installed.
	 */
	readonly discard: () => void;
	/**
	 * Publish the TRUTHFUL outcome of a refused installation.
	 *
	 * The buffered success notice is dropped and the compaction is
	 * reported as SKIPPED with the cancellation reason, so an operator
	 * sees WHY nothing was installed instead of seeing a compaction that
	 * appears to have started and then stopped for no reason.
	 */
	readonly publishRefused: (metadata: Record<string, unknown>) => void;
}

function createDeferredCompactionSuccessPublication(input: {
	emitStatusNotice:
		| ((message: string, metadata?: Record<string, unknown>) => void)
		| undefined;
	/**
	 * Whether the notice is the compaction SUCCESS publication.
	 *
	 * The success notice is the one whose suffix is exactly `compacted`;
	 * the sibling notices are `compacting`, `compaction-skipped` and
	 * `compaction-budget-adjusted`.
	 */
	isSuccessNotice: (message: string) => boolean;
}): DeferredCompactionSuccessPublication {
	let pending: {
		readonly message: string;
		readonly metadata: unknown;
	} | null = null;
	return {
		get pending() {
			return pending;
		},
		intercept: (message, metadata) => {
			if (input.isSuccessNotice(message)) {
				pending = { message, metadata };
				return;
			}
			input.emitStatusNotice?.(message, metadata);
		},
		release: () => {
			const notice = pending;
			pending = null;
			if (notice) {
				input.emitStatusNotice?.(
					notice.message,
					notice.metadata as Record<string, unknown> | undefined,
				);
			}
		},
		discard: () => {
			pending = null;
		},
		publishRefused: (metadata) => {
			pending = null;
			// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01: the
			// refusal REASON is reported truthfully. The `reason` the caller
			// supplies is the authority; a persistence failure is not
			// reported as a cancellation.
			const reason =
				typeof metadata.reason === "string" ? metadata.reason : "cancelled";
			input.emitStatusNotice?.("compaction-skipped", {
				phase: "skipped",
				rejectionReason: reason,
				...metadata,
			});
		},
	};
}

function describeCompactionError(error: unknown): Record<string, unknown> {
	return error instanceof Error
		? { errorName: error.name, errorMessage: error.message }
		: { errorMessage: String(error) };
}

function safeJsonSize(value: unknown): number {
	try {
		return JSON.stringify(value).length;
	} catch {
		return String(value).length;
	}
}

function summarizeToolResults(messages: CoreCompactionContext["messages"]): {
	toolResultCount: number;
	toolResultSerializedChars: number;
	maxToolResultSerializedChars: number;
} {
	let toolResultCount = 0;
	let toolResultSerializedChars = 0;
	let maxToolResultSerializedChars = 0;
	for (const message of messages) {
		if (!Array.isArray(message.content)) {
			continue;
		}
		for (const block of message.content) {
			if (block.type !== "tool_result") {
				continue;
			}
			const size = safeJsonSize(block.content);
			toolResultCount += 1;
			toolResultSerializedChars += size;
			maxToolResultSerializedChars = Math.max(
				maxToolResultSerializedChars,
				size,
			);
		}
	}
	return {
		toolResultCount,
		toolResultSerializedChars,
		maxToolResultSerializedChars,
	};
}

const BUILTIN_COMPACTION_STRATEGIES = {
	basic: ({ context, estimateMessageTokens, logger }) =>
		runBasicCompaction({
			context,
			estimateMessageTokens,
			logger,
		}),
	agentic: ({
		context,
		providerConfig,
		compaction,
		estimateMessageTokens,
		logger,
	}) =>
		runAgenticCompaction({
			context,
			providerConfig,
			summarizer: compaction?.summarizer,
			preserveRecentTokens: Math.min(
				compaction?.preserveRecentTokens ?? DEFAULT_PRESERVE_RECENT_TOKENS,
				context.budget.messages.targetTokens,
			),
			estimateMessageTokens,
			logger,
		}),
} satisfies Record<CoreCompactionStrategy, BuiltinCompactionStrategyRunner>;

function resolveManualMessageTargetTokens(input: {
	messageInputTokens: number;
	messageTriggerTokens: number;
	manualTargetRatio: number | undefined;
}): number {
	const ratio =
		typeof input.manualTargetRatio === "number" &&
		Number.isFinite(input.manualTargetRatio)
			? input.manualTargetRatio
			: 0.5;
	const targetRatio = Math.min(0.95, Math.max(0.05, ratio));
	return Math.max(
		1,
		Math.floor(
			Math.min(
				input.messageTriggerTokens,
				input.messageInputTokens * targetRatio,
			),
		),
	);
}

function resolveAutoRequestTargetTokens(input: {
	maxInputTokens: number;
	modelMaxTokens?: number;
	triggerTokens: number;
	messagePairCount: number;
}): number {
	const targetTokens =
		input.messagePairCount >= 5 &&
		typeof input.modelMaxTokens === "number" &&
		Number.isFinite(input.modelMaxTokens) &&
		input.modelMaxTokens < input.maxInputTokens
			? Math.floor(input.maxInputTokens * LONG_CONVERSATION_TARGET_RATIO)
			: Math.floor(input.triggerTokens * DEFAULT_TARGET_RATIO);
	const triggerCeiling = Math.max(1, input.triggerTokens - 1);
	return Math.max(
		1,
		Math.min(targetTokens, input.maxInputTokens, triggerCeiling),
	);
}

function translateRequestBudgetToMessages(
	requestTokens: number,
	overheadTokens: number,
): number {
	return Math.max(1, Math.floor(requestTokens - overheadTokens));
}

function countUserAssistantPairs(
	messages: CoreCompactionContext["messages"],
): number {
	let pairs = 0;
	let hasPendingUser = false;
	for (const message of messages) {
		if (message.role === "user") {
			hasPendingUser = true;
		} else if (message.role === "assistant" && hasPendingUser) {
			pairs += 1;
			hasPendingUser = false;
		}
	}
	return pairs;
}

/**
 * Build the `prepareTurn` callback used by the agent runtime to compact the
 * transcript before each model request.
 *
 * Telemetry: emits `task.compaction_executed` on a successful compaction and
 * `task.compaction_skipped` when the configured strategy returns `undefined`.
 * Telemetry is keyed by `config.sessionId` (falling back to the per-turn
 * `conversationId`) and tagged with `provider` / `modelId`.
 *
 * Known gap: compactions performed via plugin `registerMessageBuilder()` or
 * via the `beforeModel` runtime hook bypass this wrapper entirely, so they
 * do not emit compaction telemetry. If we want coverage there too, the
 * plugin/hook pipelines must be instrumented separately.
 */

/**
 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
 *
 * Whether the PRIVATE candidate capture is armed for this process.
 *
 * The arming decision is read ONCE per process and cached, so the hot
 * decision path performs a boolean check rather than an environment read
 * on every turn.
 *
 * Reading the environment creates nothing and writes nothing.
 */
let privateCaptureArmed: boolean | undefined;

function privateCandidateCaptureArmed(): boolean {
	if (privateCaptureArmed === undefined) {
		privateCaptureArmed = isCompactionCandidateCaptureArmed();
	}
	return privateCaptureArmed;
}

/**
 * The private capture store for this process, created lazily.
 *
 * It is created ONLY when the capture is armed, so the default path
 * allocates no store and touches no filesystem.
 */
let privateCaptureStore: CompactionCandidateCaptureStore | undefined;

function resolvePrivateCaptureStore():
	| CompactionCandidateCaptureStore
	| undefined {
	if (privateCaptureStore) {
		return privateCaptureStore;
	}
	const directory = resolvePrivateCompactionCandidateCaptureDirectory();
	if (!directory) {
		// Fail closed: without an explicit ISOLATED storage root there is
		// nowhere provably private to write the candidate to.
		return undefined;
	}
	privateCaptureStore = new CompactionCandidateCaptureStore(directory);
	return privateCaptureStore;
}

/**
 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
 *
 * Capture the exact pre-compaction CLIENT DECISION CANDIDATE.
 *
 * The capture is:
 *
 *   - SKIPPED entirely when the private opt-in is not armed (no
 *     serialization, no I/O, no state);
 *   - FAILURE-ISOLATED: a capture failure never changes the runtime's
 *     behaviour — it is swallowed and reported as an absent capture;
 *   - ONE-WAY: nothing is read back into the runtime.
 */
async function captureCompactionDecisionCandidate(input: {
	config: {
		providerId?: string;
		modelId?: string;
		sessionId?: string;
		logger?: CoreSessionConfig["logger"];
	};
	context: ContextPipelinePrepareTurnInput;
	decisionId: string | undefined;
	decisionOrdinal: number | undefined;
	requestInputTokens: number;
	requestTriggerTokens: number;
	shouldCompact: boolean;
	compactionInitiated: boolean;
}): Promise<void> {
	if (!privateCandidateCaptureArmed()) {
		return;
	}
	try {
		const store = resolvePrivateCaptureStore();
		if (!store) {
			// Fail closed: the capture is armed but no ISOLATED storage root
			// is configured, so there is nowhere provably private to write.
			return;
		}
		const candidate: CompactionCandidateSnapshot = {
			systemPrompt: input.context.systemPrompt,
			// The ALREADY-PREPARED API messages are captured verbatim. The
			// stateful `MessageBuilder` is NEVER called again here.
			apiMessages: input.context.apiMessages,
			tools: input.context.tools,
			options: filterCapturableRequestOptions(input.context.requestOptions),
			modelId: input.config.modelId,
			providerId: input.config.providerId,
			preparationRequestId: input.context.preparationRequestId,
			decisionId: input.decisionId,
		};
		store.record(candidate, input.compactionInitiated);
		const receipts = await store.flush(async (snapshot) => {
			const fingerprint = computeCandidateContentFingerprint({
				systemPrompt: snapshot.systemPrompt,
				apiMessages: snapshot.apiMessages,
				tools: snapshot.tools,
				options: snapshot.options,
			});
			return {
				kind: "compaction_candidate" as const,
				requestIdentity:
					snapshot.preparationRequestId ??
					snapshot.decisionId ??
					"unknown-request",
				representation: fingerprint.representation,
				snapshotComplete: true,
				contentFingerprint: fingerprint.fingerprint,
				estimatedInputTokens: input.requestInputTokens,
				requestTriggerTokens: input.requestTriggerTokens,
				// The candidate was NOT submitted: no provider ever reported
				// usage for it. The field is explicitly null, never zero.
				providerInputTokens: null,
				providerInputAuthority: "UNAVAILABLE_FROM_TRACE",
				compactionInitiated: input.compactionInitiated,
				decisionId: snapshot.decisionId,
				preparationRequestId: snapshot.preparationRequestId,
				payloadBytes: 0,
				truncated: false,
			};
		});
		for (const receipt of receipts) {
			input.config.logger?.debug?.("Private compaction candidate captured", {
				requestIdentity: receipt.requestIdentity,
				contentFingerprint: receipt.contentFingerprint,
				snapshotComplete: receipt.snapshotComplete,
				truncated: receipt.truncated,
				compactionInitiated: receipt.compactionInitiated,
			});
		}
	} catch {
		// Failure isolation: the capture never changes runtime behaviour.
	}
}

/**
 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01.
 *
 * The PRIVATE diagnostic directory the candidate capture writes to.
 *
 * It is EXPLICITLY private: it lives under the ISOLATED dogfood storage
 * root in a `private/` subdirectory that the standard diagnostics exports
 * and the incident bundles never include.
 *
 * ## Fail-closed isolation (P0-3 correction)
 *
 * The storage root is the dogfood runtime's ACTUAL configured data
 * directory (`CLINE_DATA_DIR`, or `<CLINE_DIR>/data`). There is deliberately
 * NO `~/.cline/data` fallback: the shared default data directory is not
 * provably inside the isolated dogfood profile, and it may hold the
 * operator's real credentials and prompts. When no explicit root is
 * configured the capture is NOT armed at all.
 *
 * The directory is NOT created here — only its path is resolved. The store
 * creates it (with 0700) when it actually writes.
 */
function resolvePrivateCompactionCandidateCaptureDirectory():
	| string
	| undefined {
	const storageRoot = resolveCompactionCandidateCaptureStorageRoot();
	if (!storageRoot) {
		return undefined;
	}
	return join(storageRoot, "private", "compaction-candidates");
}

export function createContextCompactionPrepareTurn(
	config: Pick<
		CoreSessionConfig,
		| "providerConfig"
		| "providerId"
		| "modelId"
		| "apiKey"
		| "baseUrl"
		| "headers"
		| "compaction"
		| "logger"
		| "telemetry"
		| "sessionId"
		| "modelBehaviorTraceSink"
		| "compactionShadowSink"
	>,
	options: ContextCompactionPrepareTurnOptions = {},
):
	| ((
			context: ContextPipelinePrepareTurnInput,
	  ) => Promise<ContextPipelinePrepareTurnResult | undefined>)
	| undefined {
	const userCompaction: CoreCompactionConfig = {
		...config.compaction,
		...options.compaction,
	};
	if (userCompaction.enabled !== true) {
		return undefined;
	}

	// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01, A2/A3).
	//
	// The DESTINATION ORIGIN AUTHORITY of the request this turn dispatches.
	//
	// The trigger measures the request the provider ACTUALLY receives, and
	// the opaque reasoning payloads are replay-eligible only for the
	// destination that issued them. The budget therefore needs the SAME
	// destination authority the WIRE gate compares the recorded origin
	// against, and it is built by the repository's single resolver.
	//
	// An UNRESOLVED destination (an operator-configured base URL, a missing
	// one, a credential-bearing one) produces NO authority, exactly as the
	// wire treats it: no opaque replay authority, and the budget excludes
	// the reasoning the wire would also drop.
	//
	// ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A2).
	//
	// The destination is resolved by the repository's SINGLE resolver, from
	// the route facts — the configured base URL AND the API LINE. The API
	// line is part of the route: MiniMax's `china` and `international`
	// endpoints are different HOSTS, and therefore different trust domains
	// for the opaque reasoning payloads.
	const transportAuthority = getLlmTransportAuthority();
	const connectionProviderConfig = resolveConnectionProviderConfig(config);
	const destinationAuthority =
		transportAuthority.resolveDestinationOriginAuthority?.({
			providerId: config.providerId,
			baseUrl: connectionProviderConfig.baseUrl,
			apiLine: connectionProviderConfig.apiLine,
		});

	const estimateMessageTokens = createTokenEstimator();
	const strategy = userCompaction?.strategy ?? "agentic";
	const runBuiltinStrategy = BUILTIN_COMPACTION_STRATEGIES[strategy];
	const mode = options.mode ?? "auto";
	const telemetryStrategy: TelemetryCompactionStrategy = userCompaction?.compact
		? "custom"
		: strategy;
	// ACT-CLINEMM-USER-CONTEXT-CEILING01: user-controlled operating ceiling.
	// Sanitized once per `prepareTurn` so the per-turn closure works against a
	// trusted positive integer (or undefined for Auto). The canonical
	// resolver output (NOT the raw model metadata) is what the ceiling caps.
	const sanitizedUserContextCeiling = normalizeUserContextCeiling(
		userCompaction?.userContextCeiling,
	);
	// ACT-CLINEMM-COMPACTION-DECISION-CAPTURE01 — the DECISION ORDINAL.
	//
	// `(sessionId, iteration)` alone does NOT distinguish two eligibility
	// decisions inside the SAME iteration (a re-compaction attempt after a
	// failed summarizer call, for example). The ordinal is a per-session
	// monotonic counter that makes every decision observation uniquely
	// addressable within the session.
	//
	// It is incremented ONLY when an ACTUAL diagnostic sink is ARMED, so
	// the diagnostics-OFF path allocates no counter, keeps no state and
	// performs no decision-capture work beyond the sink presence check.
	let decisionOrdinal = 0;
	const traceSink = config.modelBehaviorTraceSink;
	const decisionDiagnosticsEnabled = (): boolean => {
		if (!traceSink) {
			return false;
		}
		try {
			// A sink without an enable bit is treated as ARMED: it may still
			// be a collecting sink that a test or a host reads directly.
			return traceSink.isTraceEnabled?.() !== false;
		} catch {
			return false;
		}
	};

	return async (context) => {
		const effectiveMode: CoreCompactionMode = context.overflowRecovery
			? "overflow_recovery"
			: mode;
		const apiMessageTokens = context.apiMessages.reduce(
			(total: number, message) => total + estimateMessageTokens(message),
			0,
		);
		// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01.
		//
		// The measurement MUST describe the request the provider actually
		// receives. On a transport that requires provider-origin
		// authorization for a reasoning block (the Anthropic family), an
		// UNSIGNED reasoning block is omitted by the resolved serializer, so
		// measuring it over-counts content the provider never sees.
		//
		// The historical consequence (session `1795639776267_j3nki`, run
		// `run_kR2y9UwW`): 659,674 characters of unsigned reasoning
		// accumulated across 18 output-exhausted responses, and 30.1% of a
		// later measured request was provider-excluded content. Because this
		// measurement IS the trigger's input, the divergence is causal: it
		// can flip the compaction verdict for a request the provider would
		// have accepted.
		//
		// The exclusion is applied to the SAME provider-visible projection
		// the wire consumes, and it is exactly the exclusion the resolved
		// serializer performs, so the two cannot drift.
		const transportFacts = getLlmTransportAuthority().resolveTransportFacts?.({
			providerId: context.model.provider,
			model: context.model.info,
		});
		const requiresSignedReasoning = requiresSignedReasoningCapability({
			// ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A1).
			//
			// The EFFECTIVE transport — the serializer that actually runs for
			// this provider/model pair — is the decisive fact. It already
			// accounts for the per-model protocol override, which the
			// provider client alone does NOT.
			effectiveTransportClient: transportFacts?.effectiveClient,
			transportClient: transportFacts?.client,
			apiProtocol: transportFacts?.apiProtocol,
			family: context.model.info?.family,
			apiFormat: context.model.info?.apiFormat,
			modelId: context.model.id,
			providerId: context.model.provider,
		});
		const measuredApiMessages = omitUnauthorizedReasoningBlocks(
			context.apiMessages,
			{ requiresSignedReasoning, destinationAuthority },
		);
		const requestInputTokens = estimateRequestInputTokens({
			systemPrompt: context.systemPrompt,
			messages: measuredApiMessages,
			tools: context.tools,
		});
		const messageInputTokens = context.messages.reduce(
			(total: number, message) => total + estimateMessageTokens(message),
			0,
		);
		// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01: the overhead is the
		// difference between the measured REQUEST and the measured MESSAGES.
		// Both must be taken from the SAME list, or the overhead would
		// silently absorb the excluded reasoning and the target computation
		// (which is derived from the overhead) would be computed against a
		// different request than the trigger measured.
		const measuredApiMessageTokens = measuredApiMessages.reduce(
			(total: number, message) => total + estimateMessageTokens(message),
			0,
		);
		const requestOverheadTokens = Math.max(
			0,
			requestInputTokens - measuredApiMessageTokens,
		);
		const modelMaxInputTokens = resolveEffectiveMaxInputTokens({
			maxInputTokens: context.model.info?.maxInputTokens,
			contextWindow: context.model.info?.contextWindow,
		});
		// ACT-CLINEMM-USER-CONTEXT-CEILING01 (R1 working-context authority):
		// the user's configured operating ceiling caps the canonical model
		// limit. It may only REDUCE the operating capacity, never expand it.
		const ceilingAdjustedMaxInputTokens = applyUserContextCeiling(
			modelMaxInputTokens,
			sanitizedUserContextCeiling,
		);
		// An unknown model limit is not evidence that the request is full.
		// Custom models can have any context window; using a guessed limit here
		// can trigger compaction even on a new session's system prompt/tools.
		// Manual compaction and provider-confirmed overflow recovery still need
		// a working budget, so only those modes use the default.
		if (
			effectiveMode === "auto" &&
			ceilingAdjustedMaxInputTokens === undefined
		) {
			return undefined;
		}
		const rawMaxInputTokens =
			ceilingAdjustedMaxInputTokens ?? DEFAULT_MAX_INPUT_TOKENS;
		// The char-based estimate under-counts dense content (disassembly, image
		// dumps, minified sources). When the provider's actual count for the
		// PREVIOUS request already exceeds our estimate for the (larger) current
		// transcript, the estimator is demonstrably under-counting, so scale the
		// whole budget down by that ratio. Scaling the budget rather than just the
		// trigger keeps every downstream number — trigger, target and the
		// projection's message costs — in the same estimate units while still
		// corresponding to the provider's real limit; raising only the trigger
		// would start a compaction that then retains too much and still overflows.
		//
		// Deliberately conservative: it never loosens the budget, engages only on
		// direct evidence of under-counting, and is capped so a tiny estimate
		// cannot collapse the budget.
		const actualPreviousInputTokens =
			typeof context.previousRequestInputTokens === "number" &&
			context.previousRequestInputTokens > 0
				? context.previousRequestInputTokens
				: 0;
		const underestimateFactor =
			actualPreviousInputTokens > 0 && requestInputTokens > 0
				? Math.min(
						MAX_INPUT_UNDERESTIMATE_FACTOR,
						Math.max(1, actualPreviousInputTokens / requestInputTokens),
					)
				: 1;
		const maxInputTokens = rawMaxInputTokens / underestimateFactor;
		const requestTriggerTokens = maxInputTokens * COMPACTION_TRIGGER_RATIO;
		const messageTriggerTokens = translateRequestBudgetToMessages(
			requestTriggerTokens,
			requestOverheadTokens,
		);
		// Equivalent to comparing the provider's actual count against the unscaled
		// trigger, because the budget above already carries the ratio.
		const shouldCompact = requestInputTokens >= requestTriggerTokens;
		config.logger?.debug("Context compaction diagnostics", {
			mode: effectiveMode,
			strategy,
			iteration: context.iteration,
			providerId: config.providerId,
			modelId: config.modelId,
			requestInputTokens,
			apiMessageTokens,
			messageInputTokens,
			requestOverheadTokens,
			maxInputTokens,
			rawMaxInputTokens,
			actualPreviousInputTokens,
			underestimateFactor,
			requestTriggerTokens,
			messageTriggerTokens,
			thresholdRatio: COMPACTION_TRIGGER_RATIO,
			shouldCompact,
			// ACT-CLINEMM-USER-CONTEXT-CEILING01: surface whether the trigger is
			// operating under a user-configured ceiling; undefined = Auto.
			userContextCeiling: sanitizedUserContextCeiling,
			messageCount: context.messages.length,
			apiMessageCount: context.apiMessages.length,
			apiMessagesJsonChars: safeJsonSize(context.apiMessages),
			...summarizeToolResults(context.apiMessages),
		});
		// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: report the compaction
		// boundary into the model behavior timeline, alongside the effective
		// input-budget PROVENANCE.
		//
		// The provenance is resolved from the EXACT inputs the production
		// resolver above just consumed, so an operator can tell a genuine
		// model limit apart from the 128k fallback. The production policy
		// math is NOT re-implemented here — `resolveModelBehaviorTraceBudget`
		// mirrors it and is checked against it by the budget provenance
		// witness.
		const budgetResolution = resolveModelBehaviorTraceBudget({
			modelMaxInputTokens: context.model.info?.maxInputTokens,
			contextWindow: context.model.info?.contextWindow,
			userContextCeiling: sanitizedUserContextCeiling,
		});
		// ACT-CLINEMM-COMPACTION-DECISION-CAPTURE01 — build the DECISION
		// RECORD only when an ACTUAL diagnostic sink is ARMED. With no
		// sink, or with a sink that explicitly reports itself disabled,
		// this path performs no ordinal allocation and no extra JSON
		// serialization of the provider-visible message array.
		// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01 — the DECISION
		// IDENTITY is hoisted out of the diagnostics-only block so the
		// private candidate capture can reference it too.
		//
		// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01: the ordinal is
		// now allocated for EVERY decision, not only for an armed
		// observer, because the seam that owns the decision must be able to
		// mint an AUTHORITATIVE decision identity for the checkpoint
		// attempt. Allocating it unconditionally keeps ONE identity per
		// decision, shared by the diagnostics, the private capture and the
		// checkpoint attempt — the identity can no longer disagree with
		// itself. The allocation remains a counter increment: no
		// serialization, no retained state, no observable side effect.
		const decisionOrdinalForObservation = decisionOrdinal++;
		const decisionIdForObservation = `${config.sessionId ?? "unknown-session"}#${context.iteration ?? 0}#${decisionOrdinalForObservation}`;
		if (decisionDiagnosticsEnabled()) {
			observeCompactionTrace(
				config.modelBehaviorTraceSink,
				"diagnostics",
				{
					sessionId: config.sessionId,
					iteration: context.iteration,
					providerId: config.providerId,
					modelId: config.modelId,
					// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: the
					// PREPARATION REQUEST IDENTITY, forwarded VERBATIM from the
					// agent runtime. It is the id of the request this decision
					// actually measured, so the decision joins to the provider
					// dispatch and the provider-reported usage by an EXACT key.
					preparationRequestId: context.preparationRequestId,
				},
				{
					compactionMode: effectiveMode,
					compactionStrategy: strategy,
					requestInputTokens,
					maxInputTokens,
					requestTriggerTokens,
					userContextCeiling: sanitizedUserContextCeiling,
					shouldCompact,
					// ACT-CLINEMM-COMPACTION-DECISION-CAPTURE01 — the DECISION
					// RECORD.
					//
					// The values below are the PRODUCTION resolver's OWN
					// results, already computed above. They are PUBLISHED here,
					// not recomputed: the tracer observes what the policy
					// actually used, and the captured arithmetic can therefore
					// be verified against the captured inputs.
					//
					// Before this, only a SUBSET reached the diagnostic, so a
					// consumer could not verify the captured `maxInputTokens`
					// against the captured `rawMaxInputTokens` and
					// `underestimateFactor` — the calibration step was
					// invisible, and the threshold was unauditable.
					//
					// Every field is a privacy-safe scalar: a token COUNT, a
					// ratio, a SIZE, a count or a classification. No message
					// text, tool result, prompt, URL or credential is carried.
					//
					// `actualPreviousInputTokens` is the PREVIOUS request's
					// provider-reported input usage — never the current
					// candidate's usage, which no provider ever reported
					// because the candidate was not submitted.
					apiMessageTokens,
					requestOverheadTokens,
					rawMaxInputTokens,
					actualPreviousInputTokens,
					underestimateFactor,
					messageCount: context.messages.length,
					apiMessageCount: context.apiMessages.length,
					apiMessagesJsonChars: safeJsonSize(context.apiMessages),
					// ACT-CLINEMM-COMPACTION-DECISION-CAPTURE01 — the
					// DECISION IDENTITY.
					//
					// The `modelRequestId` is NOT available here: it is minted
					// in `streamPreparedRequest`, AFTER this seam returns. The
					// decision therefore carries its OWN stable identity —
					// `(sessionId, iteration, decisionOrdinal)` — and the
					// provider-dispatch join is established later, at the
					// seam that owns the request id.
					//
					// The ordinal is a per-session monotonic counter of
					// eligibility decisions. It distinguishes consecutive
					// decisions within the SAME iteration (a re-compaction
					// attempt), which `(sessionId, iteration)` alone cannot.
					decisionId: decisionIdForObservation,
					decisionOrdinal: decisionOrdinalForObservation,
					// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01 — the
					// AUTHORITATIVE JOIN KEY.
					//
					// `decisionId` remains the per-session monotonic DECISION
					// identity: it distinguishes two eligibility decisions inside
					// the SAME iteration (a re-compaction attempt), which
					// `(sessionId, iteration)` alone cannot.
					//
					// `preparationRequestId` is the PREPARATION identity. It is
					// forwarded verbatim from the agent runtime (minted BEFORE
					// this seam ran) and therefore joins this decision to the
					// request it measured, to the provider dispatch of that
					// request, and to the provider-reported usage.
					//
					// A provider RETRY against the same prepared request keeps
					// the SAME preparation id and receives a DIFFERENT provider
					// attempt id, so retries cannot double-count decisions.
					//
					// `decisionJoinAuthority` states whether the join is
					// AUTHORITATIVE (the preparation id was forwarded) or
					// UNAVAILABLE (the host did not supply one). It is never
					// reported as authoritative when the id is absent.
					...(context.preparationRequestId !== undefined
						? {
								preparationRequestId: context.preparationRequestId,
								decisionJoinAuthority: "AUTHORITATIVE",
							}
						: { decisionJoinAuthority: "UNAVAILABLE" }),
					// ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — the ELIGIBILITY-CHECK
					// discriminator.
					//
					// `shouldCompact` alone is NOT the answer to "did real
					// compaction work begin?". In `auto` mode it answers
					// "should it?", and the seam returns `undefined`
					// immediately afterwards when it is false. In
					// `manual` and `overflow_recovery` modes the seam ALWAYS
					// proceeds to real work, whatever `shouldCompact` says.
					//
					// `compactionInitiated` answers the question the
					// measurement actually needs: it is true exactly when
					// this seam proceeds PAST the decision point and begins
					// real compaction work. A consumer that opens a span on
					// the diagnostics channel can therefore distinguish a
					// no-op eligibility CHECK from an INITIATED compaction,
					// and bound its span to the real execution.
					//
					// It is a boolean CLASSIFICATION, not content.
					compactionInitiated: effectiveMode !== "auto" || shouldCompact,
					// The ACT's required provenance field.
					inputBudgetSource: budgetResolution.source,
					effectiveMaxInputTokens: budgetResolution.effectiveMaxInputTokens,
					usedFallbackBudget: budgetResolution.usedFallback,
				},
			);
		}
		// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01 — the PRIVATE
		// CANDIDATE CAPTURE, at the ACTUAL DECISION BOUNDARY.
		//
		// The capture happens HERE: AFTER the decision arithmetic and the
		// decision record, and BEFORE any compaction work. That is the only
		// point at which the already-prepared inputs are still exactly the
		// inputs the decision measured.
		//
		// The stateful `MessageBuilder` is NEVER called again here — the
		// already-prepared `apiMessages` are captured verbatim. The captured
		// objects are never mutated.
		//
		// The capture is ONE-WAY: nothing is read back into the runtime, so
		// it cannot influence the request, the dispatch or the run.
		//
		// It runs ONLY when the separate private opt-in is armed. With the
		// opt-in off, this path performs no serialization and no I/O at all.
		await captureCompactionDecisionCandidate({
			config,
			context,
			decisionId: decisionIdForObservation,
			decisionOrdinal: decisionOrdinalForObservation,
			requestInputTokens,
			requestTriggerTokens,
			shouldCompact,
			compactionInitiated: effectiveMode !== "auto" || shouldCompact,
		});
		// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3) — the SHADOW
		// OBSERVATION, at the ACTUAL DECISION BOUNDARY.
		//
		// The observation is published HERE: after the decision arithmetic,
		// and BEFORE the decline branch and before any compaction work. So
		// it reports the decision for BOTH outcomes — a compaction that
		// begins and a compaction that is declined — and it reports it
		// while the measured inputs are still exactly the inputs the
		// decision measured.
		//
		// The publication is ONE-WAY and NON-BLOCKING:
		//
		//   - the sink is SYNCHRONOUS and returns nothing, so the
		//     production path never awaits a shadow evaluation;
		//   - a sink that throws is contained here, so a broken shadow
		//     can never change the compaction's behaviour;
		//   - the sink receives the incumbent and the measured inputs
		//     and NOTHING that could influence the decision.
		//
		// With no sink installed (the DEFAULT), this block performs no
		// allocation, no I/O and no work of any kind.
		publishCompactionShadowObservation(config.compactionShadowSink, {
			sessionId: config.sessionId,
			iteration: context.iteration,
			decisionId: decisionIdForObservation,
			decisionOrdinal: decisionOrdinalForObservation,
			preparationRequestId: context.preparationRequestId,
			effectiveMode,
			requestInputTokens,
			requestTriggerTokens,
			maxInputTokens,
			underestimateFactor,
			shouldCompact,
			compactionInitiated: effectiveMode !== "auto" || shouldCompact,
			// ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01.
			//
			// The TYPED, SEPARATELY-SCOPED predictive pressure projection,
			// built from the values THIS seam already computed — the incumbent
			// estimate (`requestInputTokens`) and the provider-reported prior
			// input (`actualPreviousInputTokens`). It is OBSERVATIONAL: it
			// decides nothing and changes no production decision. It is built
			// only when a sink exists (absent-safe: with no sink this block does
			// no work).
			predictivePressureProjection: projectPredictiveContextPressure({
				// The RAW provider-reported prior input: an ABSENT value stays
				// UNKNOWN (never the incumbent's 0-coerced floor operand, which
				// would turn an unavailable observation into a known zero).
				//
				// ACT-CLINEMM-DHP-03-03-C1: this scalar is the runtime's LAST
				// provider-reported input count; the seam supplies NO certified
				// prior receipt identity/scope. The projection therefore labels
				// it UNJOINED_PRIOR_OBSERVATION — never a certified, same-scope
				// provider receipt, and never attributed to the next request's
				// route/model. No receipt identity is inferred by chronology.
				observedPromptInputTokens: context.previousRequestInputTokens,
				projectedNextPromptTokens: requestInputTokens,
				effectiveMaxInputTokens: maxInputTokens,
				thresholdTokens: requestTriggerTokens,
				scope: {
					preparationRequestId: context.preparationRequestId,
					sessionId: config.sessionId,
					// The ACTUAL selected route/model of the prepared request.
					providerId: context.model.provider,
					modelId: context.model.id,
				},
				// No `observedReceipt`: the seam has no attributable prior receipt.
				// An absent receipt yields UNJOINED provenance (fail-closed).
			}),
		});
		if (effectiveMode === "auto" && !shouldCompact) {
			return undefined;
		}
		// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01 — the
		// AUTHORITATIVE GENERATION POINT.
		//
		// The checkpoint is an ADDITIONAL provider model call. It is
		// generated HERE — inside the seam that OWNS the eligibility
		// decision — so a turn that merely prepared a request, or whose
		// eligibility decision DECLINED compaction, never pays for it.
		//
		// The gates, in order:
		//
		//   1. The eligibility decision already DECLINED compaction
		//      (the `return undefined` above), so this point is only
		//      reachable by an ELIGIBLE decision.
		//   2. The STRATEGY is the supported AGENTIC one. The BASIC
		//      strategy has no summarizer to derive working knowledge
		//      from and no reason to pay an extra model call.
		//   3. The mode is NOT provider-confirmed OVERFLOW RECOVERY:
		//      recovery must not wait for a potentially expensive
		//      additional model generation, because that generation
		//      could itself overflow the very window recovery is trying
		//      to escape.
		//
		// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01 — the DECISION
		// IDENTITY.
		//
		// The attempt is bound to the compaction DECISION identity, and
		// this seam OWNS that decision, so the identity minted HERE is
		// authoritative. The session id is NOT a decision identity: two
		// eligibility decisions inside the SAME iteration (a re-compaction
		// attempt after a failed summarizer call, for example) share a
		// session id, and a session-scoped identity could not tell them
		// apart.
		//
		// The identity is the EXISTING per-session monotonic DECISION
		// ORDINAL identity — the SAME identity the diagnostics and the
		// private candidate capture already use — so the checkpoint
		// attempt, the diagnostics record and the captured candidate all
		// agree on ONE identity per decision.
		const pckSeam = context.knowledgeCheckpoint ?? options.knowledgeCheckpoint;
		const pckEligible =
			strategy === "agentic" &&
			effectiveMode !== "overflow_recovery" &&
			pckSeam !== undefined;
		let checkpointRecords: readonly ProjectableCheckpointRecord[] = [];
		/**
		 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
		 * — C6.
		 *
		 * The OBSERVED checkpoint attempt. It is retained so the capture
		 * can record the gate-admitted count AND the installed count, which
		 * are DISTINCT.
		 */
		let observedCheckpointAttempt: PckObservedAttempt | undefined;
		/**
		 * The CAPTURE CONTEXT for the observed attempt. It is built at
		 * the attempt's own boundary, where the decision identity and the
		 * preparation identity are known.
		 */
		let checkpointCaptureContext:
			| {
					readonly sessionId?: string;
					readonly parentRequestId?: string;
					readonly providerId?: string;
					readonly modelId?: string;
					readonly resolvedInferencePolicyId?: string;
					readonly decisionId?: string;
			  }
			| undefined;
		if (pckEligible && pckSeam) {
			const checkpointDecision = await generatePreCompactionKnowledgeCheckpoint(
				{
					seam: {
						generate: pckSeam.generate,
						// The seam's OWN decision identity is used when it
						// supplied a NON-EMPTY one; otherwise the identity
						// minted by the seam that owns the decision is
						// authoritative.
						decisionId: () => pckSeam.decisionId() || decisionIdForObservation,
						...(pckSeam.deadlineMs ? { deadlineMs: pckSeam.deadlineMs } : {}),
					},
					canonicalMessages: context.messages,
					abortSignal: context.abortSignal,
					logger: config.logger,
					// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 —
					// C8. The capture identities. They are the REAL ones.
					captureContext: {
						sessionId: config.sessionId,
						parentRequestId: context.preparationRequestId,
						providerId: config.providerId,
						modelId: config.modelId,
					},
					// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 —
					// the PARENT REQUEST AUTHORITY.
					//
					// `context.apiMessages` IS the real provider-visible
					// projection of `context.messages` (the runtime's
					// extension message builders plus
					// `MessageBuilder.buildForApi`), and
					// `context.systemPrompt` / `context.tools` are the real
					// system prompt and visible tool schema of the ordinary
					// request this decision belongs to. Nothing is
					// reconstructed.
					//
					// The authority is assembled ONLY when the feature is
					// enabled, so the disabled path does not read the parent
					// request at all.
					...(isPckPrefixPreservingEnabled()
						? {
								parentAuthority: assembleParentRequestAuthority({
									systemPrompt: context.systemPrompt,
									providerMessages: context.apiMessages,
									tools: context.tools,
									canonicalMessages: canonicalSourceMessages(context.messages),
									authorizedMessageCount: countCanonicalSourceMessages(
										context.messages,
									),
								}),
							}
						: {}),
				},
			);
			checkpointRecords = checkpointDecision.records;
			observedCheckpointAttempt = checkpointDecision.observed;
			checkpointCaptureContext = {
				sessionId: config.sessionId,
				parentRequestId: context.preparationRequestId,
				providerId: config.providerId,
				modelId: config.modelId,
				decisionId: pckSeam.decisionId() || decisionIdForObservation,
				// The ACTUAL RESOLVED policy, read at the policy's own
				// resolution boundary.
				...(pckSeam.resolvedInferencePolicyId?.() !== undefined
					? {
							resolvedInferencePolicyId: pckSeam.resolvedInferencePolicyId?.(),
						}
					: {}),
			};
		}
		let requestTargetTokens: number;
		let messageTargetTokens: number;
		if (effectiveMode === "auto") {
			requestTargetTokens = resolveAutoRequestTargetTokens({
				maxInputTokens,
				modelMaxTokens: context.model.info?.maxTokens,
				triggerTokens: requestTriggerTokens,
				messagePairCount: countUserAssistantPairs(context.messages),
			});
			messageTargetTokens = translateRequestBudgetToMessages(
				requestTargetTokens,
				requestOverheadTokens,
			);
		} else {
			messageTargetTokens = resolveManualMessageTargetTokens({
				messageInputTokens,
				messageTriggerTokens,
				manualTargetRatio: options.manualTargetRatio,
			});
			requestTargetTokens = requestOverheadTokens + messageTargetTokens;
		}

		const compactionContext = {
			agentId: context.agentId,
			conversationId: context.conversationId,
			parentAgentId: context.parentAgentId,
			iteration: context.iteration,
			messages: context.messages,
			model: context.model,
			mode: effectiveMode,
			abortSignal: context.abortSignal,
			// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01: the
			// usage channel is forwarded into the compaction context, so the
			// summarizer's provider-reported usage leaves the compaction
			// whatever the compaction's outcome.
			...(context.reportAuxiliaryUsage
				? { reportAuxiliaryUsage: context.reportAuxiliaryUsage }
				: {}),
			budget: {
				request: {
					inputTokens: requestInputTokens,
					maxInputTokens,
					triggerTokens: requestTriggerTokens,
					targetTokens: requestTargetTokens,
					overheadTokens: requestOverheadTokens,
					thresholdRatio: COMPACTION_TRIGGER_RATIO,
					utilizationRatio:
						maxInputTokens > 0 ? requestInputTokens / maxInputTokens : 0,
				},
				messages: {
					inputTokens: messageInputTokens,
					triggerTokens: messageTriggerTokens,
					targetTokens: messageTargetTokens,
				},
			},
		};

		const statusReason =
			effectiveMode === "manual"
				? "manual_compaction"
				: effectiveMode === "overflow_recovery"
					? "overflow_recovery_compaction"
					: "auto_compaction";
		const noticePrefix =
			effectiveMode === "manual"
				? ""
				: effectiveMode === "overflow_recovery"
					? "overflow-recovery-"
					: "auto-";
		context.emitStatusNotice?.(`${noticePrefix}compacting`, {
			kind: statusReason,
			reason: statusReason,
			phase: "started",
			iteration: context.iteration,
			triggerTokens: requestTriggerTokens,
			targetTokens: requestTargetTokens,
			maxInputTokens,
			messageTargetTokens,
		});

		const beforeMessageCount = context.messages.length;
		const startedAt = Date.now();

		const builtinOptions = {
			context: compactionContext,
			// Resolved per turn from the live session config, with the same
			// precedence as the main request, so the summarizer never sends
			// credentials the host has since refreshed or replaced.
			providerConfig: {
				...resolveConnectionProviderConfig(config),
				abortSignal: context.abortSignal,
			},
			compaction: userCompaction,
			estimateMessageTokens,
			logger: config.logger,
		};
		let executedStrategy = telemetryStrategy;
		let result: CoreCompactionResult | undefined;
		// ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — the TRUTHFUL TERMINAL OUTCOME
		// of an INITIATED compaction that ABORTED or FAILED.
		//
		// The span was opened by the diagnostics channel (the seam decided
		// to compact), so it must be closed with the OBSERVED outcome when
		// the work aborts. Without this the span is left open and the
		// tracer reports a `"span left open"` integrity failure — the very
		// defect this ACT repairs — and a cancelled compaction would be
		// indistinguishable from a check that never ran.
		//
		// The outcome is derived from the seam's OWN authority (the abort
		// signal and the cancellation classifier), never guessed.
		try {
			if (effectiveMode === "overflow_recovery") {
				// The provider already rejected the request, so recovery must end
				// deterministically: the agentic strategy's own summarizer call could
				// overflow the same window (its input budgeting trusts the same
				// estimator that just undercounted). A custom compactor gets first
				// shot — it sees mode "overflow_recovery" and owns its transcript
				// invariants — but its result is held to the same bar basic
				// compaction aims for: strictly smaller than the input (the runtime
				// refuses to retry with a request that is not smaller) AND within
				// the recovery token target. A marginal shrink would spend the
				// run's single retry on a request that still cannot fit. On throw,
				// decline, or an insufficient result, basic compaction runs so
				// recovery never depends on another successful LLM request.
				if (userCompaction?.compact) {
					try {
						result = await userCompaction.compact(compactionContext);
					} catch (error) {
						if (isCompactionCancellation(error, context.abortSignal)) {
							throw error;
						}
						config.logger?.log(
							"Custom compaction failed during overflow recovery; falling back to basic compaction",
							{
								severity: "warn",
								...describeCompactionError(error),
							},
						);
						result = undefined;
					}
					if (result?.messages) {
						const customMessageTokens = result.messages.reduce(
							(total: number, message) =>
								total + estimateMessageTokens(message),
							0,
						);
						// The full acceptance bar, covering every degenerate size: a
						// non-empty transcript (an empty one erases the request being
						// retried), strictly smaller than the input (the runtime
						// refuses a retry that is not smaller), and within the
						// recovery token target (a marginal shrink spends the run's
						// single retry on a request that still cannot fit). Both size
						// comparisons use the token estimator rather than serialized
						// length so they are expressed in the same unit as the target.
						const acceptable =
							result.messages.length > 0 &&
							customMessageTokens < messageInputTokens &&
							customMessageTokens <= messageTargetTokens;
						if (!acceptable) {
							config.logger?.log(
								"Custom compaction did not produce an acceptable overflow-recovery transcript; falling back to basic compaction",
								{
									severity: "warn",
									customMessageCount: result.messages.length,
									customMessageTokens,
									messageTargetTokens,
								},
							);
							result = undefined;
						}
					}
				}
				if (!result?.messages) {
					executedStrategy = "basic";
					result = await BUILTIN_COMPACTION_STRATEGIES.basic(builtinOptions);
				}
			} else if (userCompaction?.compact) {
				result = await userCompaction.compact(compactionContext);
			} else {
				try {
					result = await runBuiltinStrategy(builtinOptions);
				} catch (error) {
					if (
						strategy !== "agentic" ||
						isCompactionCancellation(error, context.abortSignal)
					) {
						throw error;
					}
					config.logger?.log(
						"Agentic compaction failed; falling back to basic compaction",
						{
							severity: "warn",
							...describeCompactionError(error),
						},
					);
					executedStrategy = "basic";
					result = await BUILTIN_COMPACTION_STRATEGIES.basic(builtinOptions);
				}
			}
		} catch (error) {
			// ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — close the INITIATED
			// compaction's span with the OBSERVED terminal outcome before
			// the error propagates.
			//
			// The outcome is derived from the seam's own authority: an
			// abort (the signal fired, or the error IS a cancellation) is
			// a CANCELLATION; anything else is a FAILURE. Neither is a
			// success, and neither is reported as one.
			const cancelled = isCompactionCancellation(error, context.abortSignal);
			observeCompactionTrace(
				config.modelBehaviorTraceSink,
				"completed",
				{
					sessionId: config.sessionId,
					iteration: context.iteration,
					providerId: config.providerId,
					modelId: config.modelId,
					// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: the
					// preparation identity is forwarded on the COMPLETION
					// record too, so the compaction execution joins to the same
					// prepared request as the decision that caused it.
					preparationRequestId: context.preparationRequestId,
				},
				{
					mode: effectiveMode,
					strategy: executedStrategy,
					requestInputTokens,
					maxInputTokens,
					requestTriggerTokens,
					compactionMessagesBefore: beforeMessageCount,
					compactionOutcome: cancelled ? "cancelled" : "failed",
				},
			);
			throw error;
		}

		const durationMs = Date.now() - startedAt;
		// Telemetry identity: surface the agent/conversation passed into the
		// prepareTurn so multi-agent runs can attribute compactions correctly.
		// `sessionId` is the host-owned session id (ulid). We fall back to the
		// conversation id when no sessionId is supplied (e.g. ad-hoc callers).
		const telemetryUlid = config.sessionId ?? context.conversationId;
		const telemetryIdentity = {
			agentId: context.agentId,
			conversationId: context.conversationId,
			parentAgentId: context.parentAgentId ?? undefined,
		};

		if (result?.messages) {
			const afterMessageTokens = result.messages.reduce(
				(total: number, message) => total + estimateMessageTokens(message),
				0,
			);
			const afterRequestTokens = requestOverheadTokens + afterMessageTokens;
			config.logger?.log("Context compaction completed", {
				severity: "info",
				strategy: executedStrategy,
				maxInputTokens,
				messageInputTokens,
				apiInputTokens: apiMessageTokens,
				requestInputTokens,
				requestOverheadTokens,
				afterMessageTokens,
				afterRequestTokens,
				tokensSaved: requestInputTokens - afterRequestTokens,
				utilizationBefore: `${((requestInputTokens / maxInputTokens) * 100).toFixed(1)}%`,
				utilizationAfter: `${((afterRequestTokens / maxInputTokens) * 100).toFixed(1)}%`,
				thresholdTrigger: `${(COMPACTION_TRIGGER_RATIO * 100).toFixed(1)}%`,
				messagesBefore: beforeMessageCount,
				messagesAfter: result.messages.length,
				messagesRemoved: beforeMessageCount - result.messages.length,
			} as Record<string, unknown>);
			// ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: report the compaction COMPLETION
			// boundary so the timeline carries the before/after token boundary in
			// the same sequence as the model requests and tool executions.
			//
			// ACT-CLINEMM-ROUND-C-HARNESS-02: the completion ALSO carries the
			// EVIDENCE REFERENCE CONTINUITY — how many of the tool-call
			// references present before the compaction are still present
			// after it.
			//
			// This is the measurement that makes the compaction evidence
			// gap QUANTIFIABLE at the seam: the Round C session dropped 202
			// of 208 tool results, and a reader of this payload can now see
			// the same number reported by the compaction itself rather than
			// inferring it afterwards from a lossy sidecar.
			//
			// Only COUNTS are reported. No reference, no content and no
			// summary text is recorded.
			const evidenceRefsBefore = collectToolCallReferenceIds(context.messages);
			const evidenceRefsAfter = collectToolCallReferenceIds(result.messages);
			const evidenceRefsRetained = countRetainedReferenceIds(
				evidenceRefsBefore,
				evidenceRefsAfter,
			);
			const evidenceRefsDropped =
				evidenceRefsBefore.size - evidenceRefsRetained;
			const evidenceRefsReplaced = countReplacementReferenceIds(
				evidenceRefsBefore,
				evidenceRefsAfter,
			);
			observeCompactionTrace(
				config.modelBehaviorTraceSink,
				"completed",
				{
					sessionId: config.sessionId,
					iteration: context.iteration,
					providerId: config.providerId,
					modelId: config.modelId,
					// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: the
					// preparation identity is forwarded on the COMPLETION
					// record too, so the compaction execution joins to the same
					// prepared request as the decision that caused it.
					preparationRequestId: context.preparationRequestId,
				},
				{
					mode: effectiveMode,
					strategy: executedStrategy,
					requestInputTokens,
					maxInputTokens,
					requestTriggerTokens,
					userContextCeiling: sanitizedUserContextCeiling,
					inputBudgetSource: budgetResolution.source,
					tokensBefore: requestInputTokens,
					tokensAfter: afterRequestTokens,
					tokensSaved: requestInputTokens - afterRequestTokens,
					messagesBefore: beforeMessageCount,
					messagesAfter: result.messages.length,
					compactionMessagesBefore: beforeMessageCount,
					compactionMessagesAfter: result.messages.length,
					compactionMessagesRemoved:
						beforeMessageCount - result.messages.length,
					compactionEvidenceRefsBefore: evidenceRefsBefore.size,
					compactionEvidenceRefsAfter: evidenceRefsAfter.size,
					compactionEvidenceRefsRetained: evidenceRefsRetained,
					compactionEvidenceRefsDropped: evidenceRefsDropped,
					compactionEvidenceRefsReplaced: evidenceRefsReplaced,
					// ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — the OBSERVED
					// terminal outcome. This compaction produced a
					// transcript, so it completed.
					compactionOutcome: "completed",
				},
			);
			context.emitStatusNotice?.(`${noticePrefix}compacted`, {
				kind: statusReason,
				reason: statusReason,
				phase: "completed",
				iteration: context.iteration,
				tokensBefore: requestInputTokens,
				tokensAfter: afterRequestTokens,
				messagesBefore: beforeMessageCount,
				messagesAfter: result.messages.length,
				maxInputTokens,
			});
			captureCompactionExecuted(config.telemetry, {
				ulid: telemetryUlid,
				strategy: executedStrategy,
				mode: effectiveMode,
				messagesBefore: beforeMessageCount,
				messagesAfter: result.messages.length,
				messagesRemoved: beforeMessageCount - result.messages.length,
				tokensBefore: requestInputTokens,
				tokensAfter: afterRequestTokens,
				tokensSaved: requestInputTokens - afterRequestTokens,
				triggerTokens: requestTriggerTokens,
				maxInputTokens,
				thresholdRatio: COMPACTION_TRIGGER_RATIO,
				durationMs,
				// Matches the field name used by other TASK telemetry helpers
				// (e.g. captureTaskCompleted, captureToolUsage).
				provider: config.providerId,
				modelId: config.modelId,
				...telemetryIdentity,
			});
			if (
				result.budget &&
				(result.budget.actionCount > 0 || result.budget.warningCount > 0)
			) {
				captureCompactionBudgetEmergency(config.telemetry, {
					ulid: telemetryUlid,
					strategy: executedStrategy,
					mode: effectiveMode,
					policyIntent: result.budget.policyIntent,
					actionCount: result.budget.actionCount,
					warningCount: result.budget.warningCount,
					liveTailHandling: result.budget.liveTailHandling,
					provider: config.providerId,
					modelId: config.modelId,
					...telemetryIdentity,
				});
				context.emitStatusNotice?.("compaction-budget-adjusted", {
					kind: "compaction_budget_emergency",
					reason: "compaction_budget_emergency",
					iteration: context.iteration,
					policyIntent: result.budget.policyIntent,
					actionCount: result.budget.actionCount,
					warningCount: result.budget.warningCount,
				});
			}
		} else {
			context.emitStatusNotice?.(`${noticePrefix}compaction-skipped`, {
				kind: statusReason,
				reason: statusReason,
				phase: "skipped",
				iteration: context.iteration,
				maxInputTokens,
			});
			// ACT-CLINEMM-ROUND-C-TRACE-QUAL01 — the TRUTHFUL TERMINAL
			// OUTCOME of an INITIATED compaction that produced no
			// transcript.
			//
			// The compaction WORK ran (the diagnostics opened the span),
			// but the strategy returned no result, so there is nothing to
			// complete. Reporting the terminal outcome here is what keeps
			// the span from being left open — and reporting it as a
			// FAILURE is what keeps it from being recorded as a
			// successful completion.
			observeCompactionTrace(
				config.modelBehaviorTraceSink,
				"completed",
				{
					sessionId: config.sessionId,
					iteration: context.iteration,
					providerId: config.providerId,
					modelId: config.modelId,
					// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: the
					// preparation identity is forwarded on the COMPLETION
					// record too, so the compaction execution joins to the same
					// prepared request as the decision that caused it.
					preparationRequestId: context.preparationRequestId,
				},
				{
					mode: effectiveMode,
					strategy: executedStrategy,
					requestInputTokens,
					maxInputTokens,
					requestTriggerTokens,
					compactionMessagesBefore: beforeMessageCount,
					compactionOutcome: "failed",
				},
			);
			captureCompactionSkipped(config.telemetry, {
				ulid: telemetryUlid,
				strategy: executedStrategy,
				mode: effectiveMode,
				reason: "no_result",
				tokensBefore: requestInputTokens,
				triggerTokens: requestTriggerTokens,
				maxInputTokens,
				thresholdRatio: COMPACTION_TRIGGER_RATIO,
				durationMs,
				provider: config.providerId,
				modelId: config.modelId,
				...telemetryIdentity,
			});
		}

		// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01: the ACCEPTED
		// checkpoint records travel WITH this compaction result.
		//
		// They are attached to the SPECIFIC invocation that generated
		// them, so the state-aware wrapper can only project a checkpoint
		// against the compaction it belongs to. When the attempt produced
		// no accepted record, the field is absent and the ordinary
		// compaction is preserved unchanged.
		//
		// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W3.
		//
		// The OBSERVED attempt and its CAPTURE CONTEXT are a DIFFERENT thing
		// from the accepted records, and they are attached on a DIFFERENT
		// condition.
		//
		// The predecessor attached them under the SAME condition as the
		// accepted records (`checkpointRecords.length > 0`). That made a
		// FAILED logical attempt — one that failed BEFORE any physical
		// dispatch — UNOBSERVABLE: the attempt was made, the runtime
		// observed its failure, and the capture was still not published,
		// because the gate admitted nothing.
		//
		// The capture exists to distinguish a failed LOGICAL attempt from a
		// physical dispatch. A failed logical attempt is precisely the case
		// the capture must publish, so gating its publication on the
		// ACCEPTANCE of the attempt defeated the capture's purpose.
		//
		// So the two are separated:
		//
		//   - `knowledgeCheckpointRecords` is attached only when the gate
		//     admitted something. The ordinary compaction is therefore
		//     preserved EXACTLY, and a failed attempt still projects and
		//     commits nothing.
		//
		//   - `knowledgeCheckpointObserved` and
		//     `knowledgeCheckpointCaptureContext` are attached whenever an
		//     attempt was OBSERVED, successful or not. The capture then
		//     publishes the terminal logical attempt, and it publishes NO
		//     physical attempt identity, NO provider usage and NO physical
		//     request duration for an attempt that never dispatched.
		if (result && observedCheckpointAttempt !== undefined) {
			return {
				...result,
				...(checkpointRecords.length > 0
					? { knowledgeCheckpointRecords: checkpointRecords }
					: {}),
				knowledgeCheckpointObserved: observedCheckpointAttempt,
				knowledgeCheckpointCaptureContext: checkpointCaptureContext,
			};
		}

		return result;
	};
}

/**
 * Compaction policy for resuming a session imported from another coding agent.
 * The imported transcript keeps that agent's tool names and input schemas
 * verbatim, which a model continuing it may try to call, so the first turn
 * folds the whole foreign history into a summary before the model request
 * (manual mode, agentic strategy, nothing preserved but the new prompt).
 * Runs regardless of the session's auto-compaction setting, tags its status
 * notices with `importedFrom` so clients can label the wait, and on failure
 * falls back to the raw transcript. It makes one attempt per session start
 * (an aborted attempt does not count) and stands down once the working
 * context already opens with a compaction summary, which is how a resumed
 * sidecar presents; every other turn defers to `next`, the session's normal
 * compaction (if any).
 */
export function createImportedHistoryCompactionPrepareTurn(input: {
	config: Parameters<typeof createContextCompactionPrepareTurn>[0];
	/** Source tool id from the session's `importedFrom` metadata. */
	importedFrom: string;
	next?: ContextPipelinePrepareTurn;
}): ContextPipelinePrepareTurn {
	// Pass the live config through (not a copy) so the summary uses the
	// credentials and model current on the resumed turn.
	const summarize = createContextCompactionPrepareTurn(input.config, {
		mode: "manual",
		compaction: { enabled: true, strategy: "agentic", preserveRecentTokens: 0 },
	});
	let pending = summarize !== undefined;
	return async (context) => {
		if (pending && summarize && findLatestSummaryIndex(context.messages) < 0) {
			try {
				const result = await summarize({
					...context,
					emitStatusNotice: (message, metadata) =>
						context.emitStatusNotice?.(message, {
							...metadata,
							importedFrom: input.importedFrom,
						}),
				});
				pending = false;
				if (result?.messages) return result;
			} catch (error) {
				if (context.abortSignal.aborted) throw error;
				pending = false;
				input.config.logger?.log(
					"Failed to summarize imported session on resume; continuing with the raw transcript",
					{
						severity: "warn",
						sessionId: input.config.sessionId,
						...describeCompactionError(error),
					},
				);
			}
		}
		return input.next?.(context);
	};
}

/**
 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01.
 *
 * The DETERMINISTIC adjudication carry-forward.
 *
 * It derives the ACCEPTED candidates from the CANONICAL history — never
 * from a previous summary, never from thinking, never from tool-result
 * contents — and attaches them to the existing `compaction_summary`
 * message.
 *
 * The derivation is bounded by the SOURCE BOUNDARY: only the canonical
 * prefix that existed at the boundary is considered, so the provider-visible
 * prefix stays byte-stable across every continuation.
 *
 * When the adjudication seam is absent, or when no candidate is accepted,
 * the compacted messages are returned UNCHANGED: an absent section is the
 * truthful representation of "nothing accepted".
 */
async function applyAdjudicationCarryForward(
	compactedMessages: readonly MessageWithMetadata[],
	canonicalMessages: readonly MessageWithMetadata[],
	adjudication:
		| {
				registry: AdjudicationEvidenceRegistry;
				vocabulary?: import("./adjudication-continuity").AdjudicationVocabulary;
				revisionResolver?: import("./adjudication-continuity").SourceRevisionResolver;
				/**
				 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
				 *
				 * The acquisition-time evidence records.
				 *
				 * The compaction path READS the records; it never re-resolves
				 * the workspace. A candidate whose cited evidence carries no
				 * record is `UNBOUND`, so the section it supported is
				 * dropped rather than carried with a guessed identity.
				 */
				getAcquisitions?: (
					canonicalMessages: readonly MessageWithMetadata[],
				) =>
					| import("./adjudication-continuity").AcquisitionEvidenceLedger
					| Promise<
							import("./adjudication-continuity").AcquisitionEvidenceLedger
					  >;
		  }
		| undefined,
	sourceMessageCount: number,
): Promise<{ messages: MessageWithMetadata[] }> {
	if (!adjudication) {
		return { messages: [...compactedMessages] };
	}
	const boundary = Math.max(
		0,
		Math.min(sourceMessageCount, canonicalMessages.length),
	);
	const boundaryPrefix = canonicalMessages.slice(0, boundary);
	const acquisitions = await adjudication.getAcquisitions?.(canonicalMessages);
	const accepted = await deriveAcceptedAdjudications(boundaryPrefix, {
		registry: adjudication.registry,
		...(adjudication.vocabulary ? { vocabulary: adjudication.vocabulary } : {}),
		...(adjudication.revisionResolver
			? { revisionResolver: adjudication.revisionResolver }
			: {}),
		...(acquisitions ? { acquisitions } : {}),
	});
	const applied = applyAdjudicationContinuityToCompactedMessages(
		compactedMessages,
		accepted,
	);
	return { messages: applied.messages };
}

/**
 * ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01 — SEAM 1.
 *
 * Generate the Pre-Compaction Knowledge Checkpoint for ONE compaction
 * decision, BEFORE the agentic compaction runs.
 *
 * THE ORDERING IS LOAD-BEARING
 * -----------------------------
 *
 * The checkpoint is generated only AFTER the compaction ELIGIBILITY decision
 * has been made and only on the explicitly supported AGENTIC path. A normal
 * turn that merely prepared a request never reaches this function, so no
 * checkpoint model call happens merely because a turn was prepared.
 *
 * The PROVIDER-CONFIRMED OVERFLOW RECOVERY path never reaches this
 * function: recovery must not wait for a potentially expensive additional
 * model generation, because that generation could itself overflow the very
 * window the recovery is trying to escape.
 *
 * The attempt is bound to the compaction DECISION identity and to the
 * CANONICAL source-prefix identity, so a re-evaluated `prepareTurn` cannot
 * silently repeat it for the same decision.
 *
 * ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01 — the CARDINALITY.
 *
 * The generation cardinality is BOUNDED per compaction decision: this
 * function performs AT MOST ONE generation attempt for the decision it is
 * given, and the budget it is bound by is the EXISTING production attempt
 * budget (`MAX_PCK_GENERATION_ATTEMPTS`). There is NO retry loop here and
 * NO global attempt registry: the bound is enforced by the CALL SITE,
 * which calls this function once for the authorized decision.
 */
async function generatePreCompactionKnowledgeCheckpoint(input: {
	readonly seam:
		| {
				generate: PckGenerate;
				decisionId: () => string;
				deadlineMs?: () => number;
		  }
		| undefined;
	readonly canonicalMessages: readonly MessageWithMetadata[];
	readonly abortSignal: AbortSignal;
	readonly logger: Pick<CoreSessionConfig, "logger">["logger"];
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C0.
	 *
	 * The PARENT REQUEST AUTHORITY, as the ordinary request boundary holds
	 * it.
	 *
	 * It is the REAL provider-visible projection, the REAL system prompt and
	 * the REAL visible tool schema of the ordinary request this compaction
	 * decision belongs to. It is ABSENT when the host did not supply it, in
	 * which case the LEGACY route is selected.
	 */
	readonly parentAuthority?: PrefixPreservingParentAuthority;
	/**
	 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
	 *
	 * The identities the capture records. They are READ ONLY when the
	 * capture is enabled and they have NO semantic effect.
	 */
	readonly captureContext?: {
		readonly sessionId?: string;
		readonly parentRequestId?: string;
		readonly providerId?: string;
		readonly modelId?: string;
		readonly resolvedInferencePolicyId?: string;
	};
}): Promise<{
	readonly records: readonly ProjectableCheckpointRecord[];
	readonly observed: PckObservedAttempt | undefined;
}> {
	// DEFAULT-OFF: with the feature disabled, the seam returns immediately
	// and NOTHING downstream changes.
	if (!isPckClosedEnabled() || !input.seam) {
		return { records: [], observed: undefined };
	}
	// The checkpoint is bound to the canonical source prefix it was
	// generated from. The identity is RE-VERIFIED at publication time, so a
	// checkpoint generated from a prefix that has since changed is stale
	// and is rejected rather than published against a newer prefix.
	const sourcePrefixKey = canonicalSourcePrefixKey(input.canonicalMessages);
	const identity: PckAttemptIdentity = {
		decisionId: input.seam.decisionId(),
		sourcePrefixKey,
	};
	const deadlineMs = input.seam.deadlineMs?.() ?? resolvePckDeadlineMs();
	// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — the ROUTE.
	//
	// The route is selected BEFORE the dispatch, so an ineligible B' never
	// reaches the provider and a failed B' never triggers a second
	// inference.
	const prefixPreservingRoute = selectPrefixPreservingRoute({
		featureEnabled: isPckPrefixPreservingEnabled(),
		authority: input.parentAuthority,
	});
	if (prefixPreservingRoute.selected === "legacy") {
		input.logger?.debug(
			"Pre-compaction knowledge checkpoint selected the legacy route",
			{
				decisionId: identity.decisionId,
				reason: prefixPreservingRoute.reason,
			},
		);
	}
	input.logger?.debug("Pre-compaction knowledge checkpoint attempt", {
		decisionId: identity.decisionId,
		sourcePrefixKey,
		deadlineMs,
	});
	const outcome = await runPckAttempt({
		generate: input.seam.generate,
		canonicalMessages: input.canonicalMessages,
		identity,
		taskSignal: input.abortSignal,
		deadlineMs,
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — C8.
		//
		// The capture context. It is READ ONLY when the capture is enabled
		// and it has NO semantic effect on the attempt.
		route: prefixPreservingRoute.selected === "b_prime" ? "b_prime" : "legacy",
		captureContext: {
			...(input.captureContext?.sessionId !== undefined
				? { sessionId: input.captureContext.sessionId }
				: {}),
			...(input.captureContext?.parentRequestId !== undefined
				? { parentRequestId: input.captureContext.parentRequestId }
				: {}),
			...(input.captureContext?.providerId !== undefined
				? { providerId: input.captureContext.providerId }
				: {}),
			...(input.captureContext?.modelId !== undefined
				? { modelId: input.captureContext.modelId }
				: {}),
			...(input.captureContext?.resolvedInferencePolicyId !== undefined
				? {
						resolvedInferencePolicyId:
							input.captureContext.resolvedInferencePolicyId,
					}
				: {}),
		},
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 — the ROUTE.
		//
		// The route is selected BEFORE dispatch, so a fallback never
		// launches a second inference after a failed B' attempt.
		...(prefixPreservingRoute?.selected === "b_prime"
			? { prefixPreservingRequest: prefixPreservingRoute.request }
			: {}),
		// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
		// — P0.
		//
		// The EFFECTIVE citation authority is carried into the PUBLICATION
		// ENFORCEMENT BOUNDARY. It is NOT relied upon as a prompt
		// instruction: the suffix's binding list is advisory, this is the
		// enforcement.
		//
		// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01) — W5.
		//
		// The narrowed authority is carried on the B' route AND on the
		// `unresolved_tool_call` FALLBACK.
		//
		// The predecessor carried it only on the B' route, so the
		// `unresolved_tool_call` fallback silently REVERTED to the
		// CANONICAL authority. That is WIDER, and the bypass REPRODUCED:
		// a reference the B' binding EXCLUDED — the merged-away user
		// message whose canonical id the production projection dropped
		// — became publishable, because the unresolved tool call had
		// selected the legacy route.
		//
		// The fallback exists to keep the auxiliary request dispatchable.
		// It does NOT exist to restore authority that the B' route
		// deliberately narrowed. So the fallback now carries the SAME
		// narrowed authority, and it can only ever NARROW what the gate
		// admits.
		//
		// The other legacy reasons are UNCHANGED: when the B' route was
		// not selected because the FEATURE was disabled, because the
		// parent authority was unavailable, because the projection was
		// empty, because no binding resolved, or because the decisive
		// evidence was absent, the legacy route keeps its EXISTING
		// canonical authority exactly. Only the fallback that exists
		// BECAUSE the B' authority was otherwise usable — the
		// `unresolved_tool_call` case — carries the narrowed authority.
		...(input.parentAuthority !== undefined &&
		(prefixPreservingRoute?.selected === "b_prime" ||
			(prefixPreservingRoute?.selected === "legacy" &&
				prefixPreservingRoute.reason === "unresolved_tool_call"))
			? {
					prefixPreservingAuthority: {
						authorizedReferences: input.parentAuthority.authorizedReferences,
						authorizedCanonicalMessages:
							input.parentAuthority.authorizedCanonicalMessages,
					},
				}
			: {}),
		// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01 — the SOURCE
		// PREFIX OWNERSHIP QUALIFICATION.
		//
		// This closure re-reads the SAME captured array it was derived
		// from, so it CANNOT observe a changed prefix: the check is
		// STRUCTURALLY VACUOUS at the production ownership boundary. It
		// is retained because `runPckAttempt` treats a changed prefix as
		// STALE, and the seam that owns the canonical history — not this
		// wrapper — is the only place a genuinely fresh prefix could be
		// read.
		//
		// The defect was NOT reproduced at the production ownership
		// boundary: the compaction path never mutates the canonical
		// message array between the generation and the publication, so
		// the prefix cannot change within one attempt. The qualification
		// is therefore recorded, not repaired, and no authoritative
		// freshness verification is claimed for it.
		currentSourcePrefixKey: () =>
			canonicalSourcePrefixKey(input.canonicalMessages),
	});
	if (!outcome.accepted) {
		input.logger?.log(
			"Pre-compaction knowledge checkpoint produced no accepted record",
			{
				severity: "info",
				failureReason: outcome.failureReason,
				gateCodes: outcome.gateCodes,
				decisionId: identity.decisionId,
			},
		);
		return { records: [], observed: outcome };
	}
	return {
		records: outcome.records.map((record) => ({
			id: record.id,
			kind: record.kind,
			assurance: record.assurance,
			status: record.status,
			statement: record.statement,
			qualifications: record.qualifications,
			evidenceRefs: record.evidenceRefs,
		})),
		observed: outcome,
	};
}

/**
 * ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01 — SEAM 2.
 *
 * Project the ACCEPTED checkpoint records into the compacted messages, AFTER
 * the existing summary and enrichment sections.
 *
 * The projection attaches the section to the EXISTING `compaction_summary`
 * message. No new message is created, no provider tool call is added, and
 * every other projected message is preserved unchanged.
 *
 * The records it consumes are the gate's OUTPUT, so an ungated candidate
 * has no path into the persisted sidecar or the provider projection.
 */
function projectPreCompactionKnowledgeCheckpoint(
	compactedMessages: readonly MessageWithMetadata[],
	records: readonly ProjectableCheckpointRecord[],
): {
	readonly messages: MessageWithMetadata[];
	/**
	 * Whether the records were actually APPLIED to the transcript.
	 */
	readonly applied: boolean;
	/**
	 * The number of records the projection actually CARRIED.
	 *
	 * It is DISTINCT from the gate-admitted count: the projection can carry
	 * fewer records than the gate admitted.
	 */
	readonly carriedRecordCount: number;
} {
	if (records.length === 0) {
		return {
			messages: [...compactedMessages],
			applied: false,
			carriedRecordCount: 0,
		};
	}
	const applied = applyCheckpointToCompactedMessages(
		compactedMessages,
		records,
	);
	return {
		messages: applied.messages,
		applied: applied.applied,
		carriedRecordCount: applied.carriedRecordCount,
	};
}

export function createCompactionStateAwarePrepareTurn(input: {
	compact?: ContextPipelinePrepareTurn;
	getState?: () => SessionCompactionState | undefined;
	/**
	 * The runtime's provider-request transform (extension message builders +
	 * `MessageBuilder.buildForApi`), i.e. what produced `context.apiMessages`
	 * from `context.messages`. Re-compaction swaps in a projected transcript
	 * and must estimate against its API-safe form, not the raw projection.
	 */
	prepareApiMessages: (
		messages: CoreCompactionContext["messages"],
	) => Promise<CoreCompactionContext["messages"]>;
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: an ISOLATED,
	 * accounting-only provider projection used by the request-budget guard.
	 *
	 * The guard must measure the PROVIDER-VISIBLE representation of the
	 * contracted candidate. It cannot use `prepareApiMessages` for that,
	 * because the production `MessageBuilder` is STATEFUL: an extra,
	 * accounting-only build would mutate its sticky cross-call state and
	 * could change a LATER real build (stale-read rewriting decisions).
	 *
	 * This callback MUST therefore build the projection with a fresh,
	 * short-lived builder that leaves the production builder untouched.
	 *
	 * When absent, the guard falls back to measuring the internal
	 * representation — the conservative choice (it can only reject more,
	 * never less).
	 */
	prepareBudgetAccountingMessages?: (
		messages: CoreCompactionContext["messages"],
	) => Promise<CoreCompactionContext["messages"]>;
	/**
	 * ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01, A2/A3).
	 *
	 * The ORIGIN AUTHORITY of the destination the request is dispatched to.
	 *
	 * The task-contract budget guard applies the SAME destination-specific
	 * replay eligibility the WIRE gate applies, so it needs the SAME
	 * destination authority.
	 *
	 * `undefined` means the destination route is UNRESOLVED, which grants no
	 * replay authority — exactly as the wire treats it.
	 */
	destinationAuthority?: string;
	/**
	 * Persist a freshly-computed compaction state. `sourceMessages` are the
	 * exact canonical messages the state's source-prefix hash was computed
	 * over; hosts must validate projection against these rather than a
	 * separately derived transcript, which can legally differ mid-turn and
	 * spuriously reject the write.
	 *
	 * ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01.
	 *
	 * The host's persistence path is ASYNCHRONOUS: it serializes the
	 * session's compaction-state writes behind a queue and performs the
	 * durable replacement only when the write reaches the front of that
	 * queue. The seam's own cancellation check (immediately before this
	 * call) therefore governs only the ACCEPTANCE of the candidate, not
	 * its INSTALLATION: the write may still be QUEUED when the turn is
	 * cancelled.
	 *
	 * So the SEAM'S OWN abort signal is handed to the host here, and the
	 * host consults it at the DURABLE COMMIT BOUNDARY — the last point at
	 * which the replacement can still be refused. It is the SAME signal,
	 * not a second authority.
	 *
	 * The RETURN VALUE reports whether the state was actually INSTALLED:
	 *
	 *   - `undefined` / `void` — the host does not report an outcome; the
	 *     installation is treated as committed (the historical contract,
	 *     preserved for every existing host and test double);
	 *   - `true` — the state was durably installed;
	 *   - `false` — the installation was REFUSED at the durable commit
	 *     boundary, so nothing was written and the success notice must
	 *     NOT be published.
	 *
	 * ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01 — THE
	 * REFUSAL REASON.
	 *
	 * A bare `false` says only THAT the installation was refused, not WHY.
	 * The seam cannot tell a CANCELLATION from a PERSISTENCE FAILURE, and
	 * it used to report both as `cancelled` — a misclassification, because
	 * a persistence failure is a DIFFERENT fact with a DIFFERENT remedy.
	 *
	 * The host may therefore return an OBJECT carrying the reason:
	 *
	 *   - `{ installed: false, reason: "cancelled" }` — the durable commit
	 *     boundary refused the replacement because the turn was cancelled;
	 *   - `{ installed: false, reason: "persistence_failed" }` — the
	 *     durable replacement FAILED.
	 *
	 * The object form is ADDITIVE: a host that returns `undefined`,
	 * `true` or `false` behaves EXACTLY as before. Only a host that opts in
	 * to the object form gets the truthful diagnosis.
	 */
	saveState?: (
		state: SessionCompactionState,
		sourceMessages: CoreCompactionContext["messages"],
		abortSignal?: AbortSignal,
	) => CompactionInstallationReport | Promise<CompactionInstallationReport>;
	/**
	 * ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01: an
	 * additional ceiling on the effective request input limit, applied on top
	 * of the model limit and the context window. Production callers pass the
	 * user's configured operating ceiling here; it may only REDUCE the
	 * operating capacity, never expand it.
	 */
	maxRequestTokens?: number;
	/**
	 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01.
	 *
	 * The OPT-IN adjudication continuity seam.
	 *
	 * When it is absent, the adjudication carry-forward is NOT applied and
	 * the compaction output is byte-identical to the pre-ACT behaviour.
	 *
	 * When it is present, the accepted adjudication candidates are derived
	 * from the CANONICAL history and carried into the compaction summary as
	 * a DETERMINISTIC section, independently of whether the summarizer
	 * chose to repeat the candidate in its prose.
	 */
	adjudication?: {
		/** The session-scoped evidence-handle registry. */
		registry: AdjudicationEvidenceRegistry;
		/** The host-supplied task-scoped vocabulary. */
		vocabulary?: import("./adjudication-continuity").AdjudicationVocabulary;
		/** The runtime's source-revision resolver. */
		revisionResolver?: import("./adjudication-continuity").SourceRevisionResolver;
		/**
		 * ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01-CORRECTION01.
		 *
		 * The acquisition-time evidence records.
		 *
		 * It is a FUNCTION because the records are captured as the session
		 * proceeds, so the compaction path asks for the current set at the
		 * moment it derives the carried section.
		 */
		getAcquisitions?: (
			canonicalMessages: readonly MessageWithMetadata[],
		) =>
			| import("./adjudication-continuity").AcquisitionEvidenceLedger
			| Promise<import("./adjudication-continuity").AcquisitionEvidenceLedger>;
	};
	/**
	 * ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01.
	 *
	 * The Pre-Compaction Knowledge Checkpoint seam.
	 *
	 * When it is ABSENT, the compaction output is byte-identical to the
	 * pre-ACT behaviour: no checkpoint model call, no checkpoint section,
	 * no change to the summary, the sidecar, the task contract, the
	 * verified-outcome carry-forward or the adjudication carry-forward.
	 *
	 * When it is PRESENT, the checkpoint is generated BEFORE the agentic
	 * compaction runs and is projected AFTER the existing summary and
	 * enrichment sections. The publication gate runs BEFORE the sidecar is
	 * written and BEFORE the provider projection is built, so neither
	 * destination can receive an ungated candidate.
	 */
	knowledgeCheckpoint?: {
		/**
		 * The provider transport for the checkpoint model call.
		 *
		 * It is injected so the checkpoint uses the SAME provider
		 * configuration resolution as the ordinary summarizer, and so the
		 * qualification tests can drive the same seam deterministically.
		 */
		generate: PckGenerate;
		/**
		 * ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
		 * — C6.
		 *
		 * The ACTUAL RESOLVED inference policy of the checkpoint request.
		 *
		 * It is resolved at the policy's own boundary and read here only
		 * for the capture. It is never a substituted or reconstructed
		 * value.
		 */
		resolvedInferencePolicyId?: () => string | undefined;
		/**
		 * The DECISION identity of the compaction that the checkpoint
		 * belongs to.
		 *
		 * The attempt is bound to it, so a re-evaluated `prepareTurn`
		 * cannot silently repeat the checkpoint for the same decision.
		 */
		decisionId: () => string;
		/**
		 * The operator-selected deadline, in milliseconds.
		 *
		 * It is always FINITE. When absent, the default deadline applies,
		 * which is NOT smaller than the slowest legitimate checkpoint
		 * execution the predecessor observed.
		 */
		deadlineMs?: () => number;
	};
	/**
	 * ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01.
	 *
	 * The session logger, used for the checkpoint's OWN diagnostics.
	 *
	 * Only structural facts are logged: the decision identity, the source
	 * prefix identity, the deadline and the failure reason. No model
	 * content, no credential and no provider payload is ever logged.
	 */
	logger?: Pick<CoreSessionConfig, "logger">["logger"];
}): ContextPipelinePrepareTurn {
	return async (context) => {
		const existingState = input.getState?.();
		const projectedMessages = existingState
			? projectSessionCompactionState(existingState, context.messages)
			: undefined;
		// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01:
		// the effective request input limit, resolved with the SAME existing
		// limit resolvers the compaction budget machinery uses (model limit +
		// context window), and then reduced — never expanded — by the
		// caller's operating ceiling.
		const contractMaxRequestTokens = applyUserContextCeiling(
			resolveEffectiveMaxInputTokens({
				maxInputTokens: context.model.info?.maxInputTokens,
				contextWindow: context.model.info?.contextWindow,
			}),
			input.maxRequestTokens,
		);
		/**
		 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the ISOLATED
		 * accounting projection used both by the budget guard and by the
		 * published working-context estimate.
		 *
		 * It MUST NOT use the long-lived production `MessageBuilder`: that
		 * builder is STATEFUL, and an extra accounting-only build would
		 * mutate its sticky cross-call state and could change a LATER real
		 * build. When the host supplies the isolated projection it is used;
		 * otherwise the production transform is used as a fallback (the
		 * conservative choice — it can only over-count, never under-count).
		 */
		const budgetProjection = async (
			messages: readonly CoreCompactionContext["messages"][number][],
		): Promise<CoreCompactionContext["messages"]> => {
			const project =
				input.prepareBudgetAccountingMessages ?? input.prepareApiMessages;
			return await project([...messages]);
		};
		const contractBudget = (
			systemPrompt: string,
		): {
			maxRequestTokens: number | undefined;
			systemPrompt: string;
			tools: readonly unknown[];
			providerMessages: (
				messages: readonly CoreCompactionContext["messages"][number][],
			) => Promise<readonly unknown[]>;
			requiresSignedReasoning: boolean;
			destinationAuthority: string | undefined;
		} => {
			// ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A1).
			//
			// The transport facts are resolved ONCE per call and shared by the
			// guard, so the guard and the compaction trigger cannot disagree
			// about the transport that actually runs.
			const contractTransportFacts =
				getLlmTransportAuthority().resolveTransportFacts?.({
					providerId: context.model.provider,
					model: context.model.info,
				});
			return {
				maxRequestTokens: contractMaxRequestTokens,
				systemPrompt,
				tools: context.tools,
				// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01: the guard must
				// measure the request the provider actually receives, so it
				// applies the SAME reasoning-authorization exclusion the
				// resolved serializer performs.
				//
				// ACT-CLINEMM-CMP09-INTEGRATED-AUTHORITY-CLOSURE-01 (A1): the
				// EFFECTIVE transport — the serializer that actually runs for
				// this provider/model pair — is the decisive fact. The facts are
				// resolved ONCE and shared, so the guard and the trigger cannot
				// disagree about the transport.
				requiresSignedReasoning: requiresSignedReasoningCapability({
					effectiveTransportClient: contractTransportFacts?.effectiveClient,
					transportClient: contractTransportFacts?.client,
					apiProtocol: contractTransportFacts?.apiProtocol,
					family: context.model.info?.family,
					apiFormat: context.model.info?.apiFormat,
					modelId: context.model.id,
					providerId: context.model.provider,
				}),
				// ACT-CLINEMM-CMP09-CONTEXT-BUDGET-AUTHORITY-01 (AMENDMENT-01,
				// A2/A3): the guard applies the SAME destination-specific replay
				// eligibility the wire applies.
				destinationAuthority: input.destinationAuthority,
				// ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the guard
				// measures the PROVIDER-VISIBLE representation of the candidate,
				// produced by the runtime's provider-request transform. The
				// transform is applied to the CONTRACTED list (the guard passes
				// the list it is about to measure), so the measured shape is
				// exactly the one the provider would receive.
				//
				// The projection is taken with the ISOLATED accounting builder
				// (`prepareBudgetAccountingMessages`), NOT with
				// `prepareApiMessages`. The production `MessageBuilder` is
				// STATEFUL — an extra, accounting-only build on the long-lived
				// production builder would mutate its sticky cross-call state
				// and could change a LATER real build. The isolated builder
				// produces the same projection while leaving the production
				// builder untouched.
				//
				// The input list has NOT been through the provider transform
				// before (it is the freshly-compacted candidate), so the
				// provider-request preparation is never applied twice to the same
				// input and the dispatched request is unchanged.
				providerMessages: async (messages) => await budgetProjection(messages),
			};
		};
		if (existingState && projectedMessages) {
			// Re-compaction intentionally starts from the compacted projection plus
			// canonical tail. This keeps automatic turns bounded without rebuilding a
			// full-transcript summary every turn; manual `/compact` is the path for a
			// fresh summary from canonical history.
			//
			// ACT-CLINEMM-CMP05-CANCELLATION-COMMIT-AUTHORITY-01: the inner
			// seam's SUCCESS PUBLICATION is deferred until this seam has
			// actually installed the state, so a successful compaction is
			// never announced for work that was refused or never written.
			const successPublication = createDeferredCompactionSuccessPublication({
				emitStatusNotice: context.emitStatusNotice,
				isSuccessNotice: (message) => message.endsWith("compacted"),
			});
			const result = input.compact
				? await input.compact({
						...context,
						messages: projectedMessages,
						apiMessages: await input.prepareApiMessages(projectedMessages),
						emitStatusNotice: successPublication.intercept,
						// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01:
						// the usage channel is forwarded into the compaction
						// invocation, so the summarizer's provider-reported usage
						// leaves the compaction whatever its outcome.
						...(context.reportAuxiliaryUsage
							? { reportAuxiliaryUsage: context.reportAuxiliaryUsage }
							: {}),
					})
				: undefined;
			if (result?.messages) {
				// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01:
				// carry the active task contract forward from the CANONICAL
				// history into the freshly produced compaction summary, before
				// persistence and before provider preparation. The canonical
				// history is the only authority; a previous summary never
				// becomes one.
				const systemPrompt = result.systemPrompt ?? existingState.system_prompt;
				const contracted = await applyTaskContractToCompactedMessages(
					result.messages,
					context.messages,
					contractBudget(systemPrompt ?? context.systemPrompt),
				);
				// ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01: carry the
				// VERIFIED tool outcomes forward from the CANONICAL history into
				// the freshly produced compaction summary, before persistence
				// and before provider preparation.
				//
				// The generated summary is a LOSSY PROJECTION of the canonical
				// history: it can drop an operation that actually executed
				// successfully, and the continuing model then reports it as
				// NOT_EXECUTED - a statement the canonical record contradicts.
				// The carried section is DETERMINISTIC and derived from the
				// canonical tool-call/result pairs, so it never depends on the
				// summary prose that lost the evidence.
				//
				// It is applied AFTER the task contract so the two
				// carry-forwards compose without either overwriting the
				// other's section.
				//
				// ACT-CLINEMM-COMPACTION-STABLE-PREFIX-REPAIR-01: this is PHASE
				// A — a NEW COMPACTION. The summary is a fresh lossy projection
				// of the canonical history, and its boundary is the whole
				// canonical history at this moment. The section is therefore
				// derived from the FULL canonical history, which is the
				// explicit boundary the new sidecar will be persisted with.
				//
				// ACT-CLINEMM-COMPACTION-STABLE-PREFIX-REPAIR-01-CORRECTION01:
				// the boundary is the CANONICAL source-message count, NOT the raw
				// list length. `createSessionCompactionState()` persists
				// `source_message_count` over the CANONICAL messages (the
				// display-only ones are excluded), so a raw `context.messages.length`
				// would disagree with the persisted boundary whenever a
				// display-only message is present, and the persisted section would
				// then describe a DIFFERENT boundary than the one recorded
				// alongside it.
				const evidenced = applyVerifiedEvidenceToCompactedMessages(
					contracted.messages,
					context.messages,
					{
						sourceMessageCount: countCanonicalSourceMessages(context.messages),
					},
				);
				// ACT-CLINEMM-COMPACTION-FACTUAL-PRESERVATION-REPAIR-01:
				// carry a bounded set of APPROVED, SOURCE-BOUND evidence
				// excerpts forward from the CANONICAL history, alongside the
				// generated summary.
				//
				// The generated summary is a LOSSY PROJECTION: it can drop an
				// observation entirely, and it can also SUBSTITUTE a value
				// from a neighbouring subsystem. The predecessor ACT measured
				// the second mode: the summary published "500 ms / 1500 ms"
				// where the observed socket timeout was 1000 ms.
				//
				// The carried section is assembled by the RUNTIME from the
				// ORIGINAL excerpts, so the model never rewrites the bytes and
				// cannot distort them. It is DEFAULT OFF, and it is applied
				// AFTER the task contract and the verified outcomes so the
				// carry-forwards compose without overwriting one another.
				//
				// ACT-CLINEMM-COMPACTION-TASK-CONDITIONED-EVIDENCE-SELECTION-01:
				// the SELECTION is task-conditioned. The predecessor applied
				// the fragment budget BEFORE the selection, so the decisive
				// fragments were never offered to any selector; the budget is
				// now spent AFTER the selection.
				const sourceBound = applySourceBoundEvidenceToCompactedMessages(
					evidenced.messages,
					context.messages,
					{
						sourceMessageCount: countCanonicalSourceMessages(context.messages),
						selectedFragments: selectTaskConditionedEvidenceAtBoundary({
							messages: context.messages,
							sourceMessageCount: countCanonicalSourceMessages(
								context.messages,
							),
						}).fragments,
					},
				);
				// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01:
				// carry an ACCEPTED adjudication candidate forward from the
				// CANONICAL history into the freshly produced compaction
				// summary, before persistence and before provider preparation.
				//
				// The section is DETERMINISTIC: it does not depend on whether
				// the summarizer chose to repeat the candidate in its prose. A
				// summarizer that omits the candidate loses nothing.
				const adjudicated = await applyAdjudicationCarryForward(
					sourceBound.messages,
					context.messages,
					input.adjudication,
					countCanonicalSourceMessages(context.messages),
				);
				const contractedMessages = adjudicated.messages;
				// ACT-CLINEMM-CMP05-CANCELLATION-COMMIT-AUTHORITY-01: the
				// INSTALLATION AUTHORITY CHECK.
				//
				// The summary was ACCEPTED above, but the enrichment
				// pipeline that follows it is `await`ed, so a cancellation
				// signalled in that window arrives after the acceptance and
				// before the state is written. This is the last point at
				// which this seam can refuse the installation.
				//
				// A cancelled installation writes NOTHING: the previously
				// installed valid state is left exactly as it was, the
				// compacted source boundary does not advance, and no
				// successful compaction is published.
				//
				// The refusal FALLS THROUGH to the restoration path below,
				// which is exactly what this seam does when the compaction
				// produced no result: the previously installed sidecar is
				// projected for the provider. The rejected candidate is
				// never projected and never persisted.
				if (!isInstallationCancelled(context.abortSignal)) {
					const nextState = createSessionCompactionState({
						sourceMessages: context.messages,
						compactedMessages: contractedMessages,
						conversationId: context.conversationId,
						systemPrompt,
					});
					// ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01: the seam's
					// OWN abort signal travels with the installation, and the
					// host reports whether the state was actually INSTALLED.
					//
					// The host's persistence path is a QUEUE: the write can
					// still be pending when the turn is cancelled after this
					// seam's own check. The host therefore consults the SAME
					// signal at the DURABLE COMMIT BOUNDARY and refuses the
					// replacement there.
					const installed = normalizeInstallationOutcome(
						await input.saveState?.(
							nextState,
							context.messages,
							context.abortSignal,
						),
					);
					if (!installed.installed) {
						// The installation was REFUSED at the durable commit
						// boundary: nothing was written, so no successful
						// compaction may be published and the previously
						// installed state remains in force.
						//
						// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01:
						// the refusal REASON is reported truthfully. A
						// PERSISTENCE FAILURE is not a cancellation and is
						// not reported as one.
						const refusalReason: CompactionInstallationRefusalReason =
							installed.reason ?? "cancelled";
						input.logger?.log?.(describeInstallationRefusal(refusalReason), {
							severity: "warn",
							rejectionReason: refusalReason,
							phase: "durable_commit",
						});
						successPublication.publishRefused({
							kind: describeInstallationRefusalKind(refusalReason),
							reason: refusalReason,
							iteration: context.iteration,
						});
						// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01
						// — THE REFUSED CANDIDATE IS NOT RETURNED.
						//
						// The candidate was NOT installed: nothing was written
						// and the previously installed state remains in force.
						// Returning `contractedMessages` would nevertheless
						// hand the REJECTED candidate to the provider as this
						// turn's working transcript, so the refusal would
						// hold in the persisted sidecar but NOT in the
						// request the model actually sees.
						//
						// The refusal therefore returns the ORIGINAL messages,
						// exactly as the installation-refusal path below
						// does. The rejected candidate is absent from the
						// provider-visible projection.
						return publishWorkingContextEstimateMetadataOnly(
							context.messages,
							context.systemPrompt,
							context.tools,
						);
					}
					// The installation committed, so the success notice may
					// now be published.
					successPublication.release();
					return publishWorkingContextEstimate(
						contractedMessages,
						systemPrompt ?? context.systemPrompt,
						context.tools,
						contractMaxRequestTokens,
					);
				}
				input.logger?.log?.(
					"Skipped agentic compaction: the turn was cancelled before the compaction was installed",
					{
						severity: "warn",
						rejectionReason: "cancelled",
						phase: "installation",
					},
				);
				// No successful compaction is published for a compaction that
				// was not installed. The truthful outcome is reported
				// instead, naming the cancellation.
				successPublication.publishRefused({
					kind: "cancelled_before_installation",
					reason: "cancelled",
					iteration: context.iteration,
				});
			}
			const projectedSystemPrompt =
				result?.systemPrompt ?? existingState.system_prompt;
			// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01:
			// provider-visible restoration for a historical sidecar that was
			// written before this repair and therefore lacks the contract. The
			// persisted sidecar is NOT rewritten on read; only the projection
			// the model receives is enriched. The raw projector remains a
			// faithful projection of the sidecar.
			const restored = await applyTaskContractToCompactedMessages(
				projectedMessages,
				context.messages,
				contractBudget(projectedSystemPrompt ?? context.systemPrompt),
			);
			// ACT-CLINEMM-COMPACTION-STABLE-PREFIX-REPAIR-01: the same
			// provider-visible restoration for the VERIFIED tool outcomes, but
			// SCOPED TO THE SIDECAR'S OWN SOURCE BOUNDARY.
			//
			// The persisted summary is a HISTORICAL SNAPSHOT. Re-deriving its
			// verified-outcome section from the GROWING canonical transcript
			// rewrote the first provider-visible message on every
			// continuation, which invalidated every deeper prompt-cache
			// checkpoint. The section is now derived from the canonical prefix
			// that existed AT THE BOUNDARY, so it is byte-identical across
			// every continuation.
			//
			// The evidence-continuity guarantee is preserved: every outcome
			// verified AT the boundary stays carried (including the ones the
			// visible tail cannot represent), a historical sidecar without the
			// section is still enriched once, and the outcomes verified AFTER
			// the boundary remain model-visible through the provider-visible
			// canonical tail, whose `tool_result` block carries the canonical
			// tool-call identity, the tool name and the affirmative success
			// payload. The persisted sidecar is NOT rewritten on read.
			//
			// The boundary is the persisted sidecar's `source_message_count`.
			// It is AUTHORITATIVE here: the wrapper holds the sidecar, so the
			// boundary never has to be inferred.
			const restoredWithEvidence = applyVerifiedEvidenceToCompactedMessages(
				restored.messages,
				context.messages,
				{ sourceMessageCount: existingState.source_message_count },
			);
			// ACT-CLINEMM-COMPACTION-FACTUAL-PRESERVATION-REPAIR-01: the same
			// source-bound evidence carry-forward, SCOPED TO THE SIDECAR'S OWN
			// SOURCE BOUNDARY.
			//
			// The boundary is the persisted sidecar's `source_message_count`,
			// the same boundary the verified-outcome section uses, so the
			// provider-visible prefix stays byte-stable across every
			// continuation.
			const restoredWithSourceBoundEvidence =
				applySourceBoundEvidenceToCompactedMessages(
					restoredWithEvidence.messages,
					context.messages,
					{
						sourceMessageCount: existingState.source_message_count,
						// ACT-CLINEMM-COMPACTION-TASK-CONDITIONED-EVIDENCE-SELECTION-01:
						// the same task-conditioned selection, scoped to the
						// sidecar's OWN boundary.
						selectedFragments: selectTaskConditionedEvidenceAtBoundary({
							messages: context.messages,
							sourceMessageCount: existingState.source_message_count,
						}).fragments,
					},
				);
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01:
			// carry an ACCEPTED adjudication candidate forward from the
			// CANONICAL history, independently of the summarizer's prose.
			//
			// The boundary is the sidecar's OWN source_message_count, the
			// same boundary the verified-outcome section uses, so the
			// provider-visible prefix stays byte-stable across every
			// continuation.
			const restoredWithAdjudication = await applyAdjudicationCarryForward(
				restoredWithSourceBoundEvidence.messages,
				context.messages,
				input.adjudication,
				existingState.source_message_count,
			);
			return publishWorkingContextEstimate(
				restoredWithAdjudication.messages,
				projectedSystemPrompt ?? context.systemPrompt,
				context.tools,
				contractMaxRequestTokens,
			);
		}
		// ACT-CLINEMM-PCK-GENERATION-ELIGIBILITY-REPAIR-01 — SEAM 1.
		//
		// The checkpoint is generated ONLY on the FIRST compaction of a
		// session, and ONLY on the agentic path. The re-compaction path
		// below is the SECOND compaction: it re-compacts an already
		// summarised transcript, so its checkpoint would be generated from a
		// summary rather than from the working agent's context — which is
		// exactly the lossy representation the checkpoint exists to avoid.
		//
		// The generation itself happens INSIDE `input.compact`, in the
		// seam that OWNS the compaction eligibility decision. This wrapper
		// MUST NOT generate: before this repair it generated BEFORE
		// awaiting `input.compact`, so an ordinary, INELIGIBLE turn paid
		// a full provider model call for a compaction that never
		// happened.
		//
		// The ACCEPTED records are CARRIED BY the compaction result, so a
		// checkpoint can only ever be projected against the compaction
		// that generated it.
		//
		// The seam itself is FORWARDED INTO the compaction invocation, so
		// the seam that OWNS the eligibility decision is the one that
		// decides whether to pay for the checkpoint.
		// ACT-CLINEMM-CMP05-CANCELLATION-COMMIT-AUTHORITY-01: the inner
		// seam's SUCCESS PUBLICATION is deferred until this seam has
		// actually installed the state, so a successful compaction is never
		// announced for work that was refused or never written.
		const successPublication = createDeferredCompactionSuccessPublication({
			emitStatusNotice: context.emitStatusNotice,
			isSuccessNotice: (message) => message.endsWith("compacted"),
		});
		const result = input.compact
			? await input.compact({
					...context,
					...(input.knowledgeCheckpoint
						? { knowledgeCheckpoint: input.knowledgeCheckpoint }
						: {}),
					emitStatusNotice: successPublication.intercept,
					// ACT-CLINEMM-CMP08-SUMMARIZATION-USAGE-CONSERVATION-01:
					// the usage channel is forwarded into the compaction
					// invocation, so the summarizer's provider-reported usage
					// leaves the compaction whatever its outcome.
					...(context.reportAuxiliaryUsage
						? { reportAuxiliaryUsage: context.reportAuxiliaryUsage }
						: {}),
				})
			: undefined;
		const checkpointRecords = result?.knowledgeCheckpointRecords ?? [];
		if (result?.messages) {
			// ACT-CLINEMM-COMPACTION-TASK-CONTRACT-CONSERVATION-REPAIR01: carry
			// the active task contract forward from the CANONICAL history into
			// the freshly produced compaction summary, before persistence and
			// before provider preparation.
			const contracted = await applyTaskContractToCompactedMessages(
				result.messages,
				context.messages,
				contractBudget(result.systemPrompt ?? context.systemPrompt),
			);
			// ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-RECON01: carry the
			// VERIFIED tool outcomes forward from the CANONICAL history into the
			// freshly produced compaction summary, before persistence and
			// before provider preparation.
			//
			// ACT-CLINEMM-COMPACTION-STABLE-PREFIX-REPAIR-01: this is PHASE A
			// — a NEW COMPACTION. The summary is a fresh lossy projection of
			// the canonical history and its boundary is the whole canonical
			// history at this moment, so the section is derived from the FULL
			// canonical history — the explicit boundary the new sidecar will be
			// persisted with.
			//
			// ACT-CLINEMM-COMPACTION-STABLE-PREFIX-REPAIR-01-CORRECTION01: the
			// boundary is the CANONICAL source-message count, not the raw list
			// length — see the re-compaction site above.
			const evidenced = applyVerifiedEvidenceToCompactedMessages(
				contracted.messages,
				context.messages,
				{
					sourceMessageCount: countCanonicalSourceMessages(context.messages),
				},
			);
			// ACT-CLINEMM-COMPACTION-FACTUAL-PRESERVATION-REPAIR-01: the same
			// source-bound evidence carry-forward, applied on the FIRST
			// compaction of a session.
			//
			// ACT-CLINEMM-COMPACTION-TASK-CONDITIONED-EVIDENCE-SELECTION-01:
			// the SELECTION is task-conditioned, and the budget is spent AFTER
			// the selection.
			const sourceBound = applySourceBoundEvidenceToCompactedMessages(
				evidenced.messages,
				context.messages,
				{
					sourceMessageCount: countCanonicalSourceMessages(context.messages),
					selectedFragments: selectTaskConditionedEvidenceAtBoundary({
						messages: context.messages,
						sourceMessageCount: countCanonicalSourceMessages(context.messages),
					}).fragments,
				},
			);
			// ACT-CLINEMM-ADJUDICATION-OUTPUT-CONTRACT-IMPLEMENT-01:
			// the same deterministic adjudication carry-forward, applied on
			// the FIRST compaction of a session.
			const adjudicated = await applyAdjudicationCarryForward(
				sourceBound.messages,
				context.messages,
				input.adjudication,
				countCanonicalSourceMessages(context.messages),
			);
			// ACT-CLINEMM-PCK-CLOSED-PUBLICATION-IMPLEMENT-01 — SEAM 2.
			//
			// The ACCEPTED checkpoint is projected AFTER the summary and
			// every existing enrichment, and BEFORE the sidecar is written
			// and BEFORE the provider projection is built. So both
			// destinations consume the GATED content, and the existing
			// sections are preserved.
			const checkpointed = projectPreCompactionKnowledgeCheckpoint(
				adjudicated.messages,
				checkpointRecords,
			);
			const contractedMessages = checkpointed.messages;
			// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
			// (AMENDMENT-01) — C6.
			//
			// The CAPTURE. It is emitted here, where the INSTALLED count
			// is known, so the gate-admitted count and the installed count
			// are recorded as DISTINCT fields.
			//
			// The record is only CONSTRUCTED when the capture is enabled,
			// and the capture is DEFAULT-OFF, bounded, failure-isolated and
			// removable.
			const observedAttempt = result.knowledgeCheckpointObserved;
			const attemptCaptureContext = result.knowledgeCheckpointCaptureContext;
			// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01 (AMENDMENT-01)
			// — F2.
			//
			// The capture is DEFAULT-OFF. The record is CONSTRUCTED only
			// when the capture is armed, so the disabled path performs no
			// serialization and no identity resolution at all.
			// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
			// (AMENDMENT-01) — F2.
			//
			// The capture is DEFERRED to the durable commit boundary: the
			// COMMITTED count is only knowable there, because it is the
			// only place that knows whether the state was written. The
			// closure carries the ADMITTED and PROJECTED counts and
			// receives the COMMITTED count from the boundary.
			//
			// The capture is DEFAULT-OFF: with it disabled, no record is
			// constructed, no identity is resolved and nothing is
			// written.
			const emitPckPrefixCapture = (committedRecordCount: number): void => {
				if (observedAttempt === undefined || !isPckPrefixCaptureEnabled()) {
					return;
				}
				const captureContext = attemptCaptureContext ?? {};
				recordPckPrefixCapture({
					capturedAt: new Date().toISOString(),
					sessionId: captureContext.sessionId,
					// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
					// (AMENDMENT-01) — F2.
					//
					// The EXACT identity of the decision that ORIGINATED
					// this attempt. The predecessor minted "unknown" in
					// BOTH branches of its ternary, so every capture
					// recorded the same synthetic identity and no capture
					// could be joined to the decision that caused it.
					//
					// The identity is CARRIED, never minted: when the
					// attempt has no decision identity, the field is
					// ABSENT (UNKNOWN) rather than a synthetic value.
					decisionId: captureContext.decisionId,
					preparationRequestId: captureContext.parentRequestId,
					// The LAST DISPATCHED ordinary request identity is NOT
					// available at the PCK boundary. The ABSENCE is
					// preserved explicitly; it is never inferred.
					lastDispatchedRequestId: undefined,
					lastDispatchedRequestIdAvailable: false,
					pckLogicalRequestId: `${captureContext.decisionId ?? "decision"}#${observedAttempt.route}`,
					pckPhysicalAttemptId: observedAttempt.providerRequestId,
					route: observedAttempt.route,
					providerId: captureContext.providerId,
					modelId: captureContext.modelId,
					purpose: "pck",
					resolvedInferencePolicyId: captureContext.resolvedInferencePolicyId,
					inputTokens: observedAttempt.inputTokens,
					cacheReadTokens: observedAttempt.cacheReadTokens,
					// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
					// (AMENDMENT-01) — F2.
					//
					// The MEASURED request duration. The predecessor
					// hardcoded "undefined", so the capture never
					// recorded how long the auxiliary request took.
					//
					// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01)
					// — W3.
					//
					// The duration is the PHYSICAL REQUEST duration, so it is
					// reported only when a PHYSICAL REQUEST identity was
					// established. A logical attempt that failed BEFORE any
					// physical dispatch measured the elapsed time of its own
					// local failure, and publishing that as a request duration
					// would assert a physical request nobody observed.
					//
					// The elapsed time is NOT lost: it remains observable on
					// the attempt's own outcome. What the capture does not do
					// is present a non-request measurement AS a request
					// duration.
					durationMs:
						observedAttempt.providerRequestId === undefined
							? undefined
							: observedAttempt.durationMs,
					// The OBSERVED physical attempt cardinality. It is
					// the provider's own count, carried by PRESENCE: an
					// authority that established none leaves it
					// ABSENT (UNKNOWN) rather than claiming one.
					physicalAttemptCount: observedAttempt.physicalAttemptCount,
					// ACT-CLINEMM-PCK-OUTPUT-BUDGET-QUALIFICATION-01 — W2.
					//
					// The EXISTING generation-termination observations of the
					// auxiliary request. They are forwarded from the attempt's
					// own observation of the generation seam, by PRESENCE: a
					// value the transport did not report is ABSENT (UNKNOWN)
					// and is never written as zero.
					//
					// The provider's RAW finish reason and the PUBLIC-TEXT
					// token count are NOT exposed by the existing seam, so
					// they remain UNAVAILABLE rather than being approximated.
					normalizedFinishReason:
						observedAttempt.finishReason === undefined
							? undefined
							: String(observedAttempt.finishReason),
					incompleteReason: observedAttempt.incompleteReason,
					outputTokens: observedAttempt.outputTokens,
					reasoningTokenCount: observedAttempt.reasoningTokenCount,
					publicTextByteSize: observedAttempt.publicTextByteSize,
					// ACT-CLINEMM-PCK-TOOL-RESULT-CONSERVATION-01 (AMENDMENT-01)
					// — W3.
					//
					// The EXTRACTION OUTCOME distinguishes three terminal
					// states:
					//
					//   "accepted" the gate admitted at least one record.
					//   "rejected" the attempt produced a CANDIDATE and the
					//              publication gate refused it. The attempt
					//              REACHED the provider and produced output.
					//   "failed"   the attempt did NOT produce an admissible
					//              candidate at all — it timed out, it was
					//              cancelled, the provider failed, the response
					//              was not parseable, or it never dispatched.
					//
					// The predecessor mapped EVERY non-accepted attempt that
					// carried a failure reason to "rejected". That made a
					// FAILED attempt indistinguishable from a gate rejection,
					// which defeats the capture's stated purpose: it exists to
					// distinguish a failed LOGICAL attempt from a physical
					// dispatch, and a provider failure that never dispatched
					// is not a rejection.
					//
					// Only `gate_rejected` is a genuine rejection. Every other
					// failure reason is a failed attempt.
					extractionOutcome: observedAttempt.accepted
						? "accepted"
						: observedAttempt.failureReason === "gate_rejected"
							? "rejected"
							: "failed",
					failureReason: observedAttempt.failureReason,
					// The ADMITTED count: what the publication gate
					// accepted.
					gateAdmittedRecordCount: observedAttempt.records.length,
					// The PROJECTED count: what the projection placed
					// into the transcript that was about to be written.
					projectedRecordCount: checkpointed.applied
						? checkpointed.carriedRecordCount
						: 0,
					// The COMMITTED count: what was actually PERSISTED. It
					// comes from the DURABLE COMMIT BOUNDARY, which is
					// the only place that knows whether the write
					// happened.
					committedRecordCount,
				});
			};
			// ACT-CLINEMM-CMP05-CANCELLATION-COMMIT-AUTHORITY-01: the
			// INSTALLATION AUTHORITY CHECK.
			//
			// The same authority, at the same kind of boundary, on the FIRST
			// compaction path. The enrichment pipeline between the
			// acceptance and this point is `await`ed, so a cancellation
			// signalled in that window arrives after the acceptance and
			// before the state is written.
			//
			// A cancelled installation writes NOTHING and publishes NO
			// successful compaction.
			if (isInstallationCancelled(context.abortSignal)) {
				input.logger?.log?.(
					"Skipped agentic compaction: the turn was cancelled before the compaction was installed",
					{
						severity: "warn",
						rejectionReason: "cancelled",
						phase: "installation",
					},
				);
				// No successful compaction is published for a compaction
				// that was not installed. The truthful outcome is reported
				// instead, naming the cancellation.
				successPublication.publishRefused({
					kind: "cancelled_before_installation",
					reason: "cancelled",
					iteration: context.iteration,
				});
				return publishWorkingContextEstimateMetadataOnly(
					context.messages,
					context.systemPrompt,
					context.tools,
				);
			}
			const nextState = createSessionCompactionState({
				sourceMessages: context.messages,
				compactedMessages: contractedMessages,
				conversationId: context.conversationId,
				systemPrompt: result.systemPrompt,
			});
			// ACT-CLINEMM-CMP06-DURABLE-COMMIT-AUTHORITY-01: the seam's OWN
			// abort signal travels with the installation, and the host
			// reports whether the state was actually INSTALLED. The host's
			// persistence path is a QUEUE, so the write can still be pending
			// when the turn is cancelled after this seam's own check; the
			// host consults the SAME signal at the DURABLE COMMIT BOUNDARY
			// and refuses the replacement there.
			const installed = normalizeInstallationOutcome(
				await input.saveState?.(
					nextState,
					context.messages,
					context.abortSignal,
				),
			);
			if (!installed.installed) {
				// The installation was REFUSED at the durable commit
				// boundary: nothing was written, so no successful
				// compaction may be published and the previously installed
				// state remains in force.
				//
				// ACT-CLINEMM-CMP07-PROVIDER-CANCELLATION-PROPAGATION-01:
				// the refusal REASON is reported truthfully. A PERSISTENCE
				// FAILURE is not a cancellation and is not reported as one.
				const refusalReason: CompactionInstallationRefusalReason =
					installed.reason ?? "cancelled";
				input.logger?.log?.(describeInstallationRefusal(refusalReason), {
					severity: "warn",
					rejectionReason: refusalReason,
					phase: "durable_commit",
				});
				successPublication.publishRefused({
					kind: describeInstallationRefusalKind(refusalReason),
					reason: refusalReason,
					iteration: context.iteration,
				});
				return publishWorkingContextEstimateMetadataOnly(
					context.messages,
					context.systemPrompt,
					context.tools,
					contractMaxRequestTokens,
				);
			}
			// ACT-CLINEMM-PCK-PREFIX-PRESERVING-IMPLEMENTATION-01
			// (AMENDMENT-01) — F2.
			//
			// The COMMITTED-INSTALLATION EVIDENCE. It is emitted HERE,
			// — at the DURABLE COMMIT BOUNDARY — and nowhere else.
			// This is the only place that knows the state was really
			// written, so it is the only place a committed count may
			// be non-zero. A capture emitted before this boundary
			// would assert a committed installation that may still
			// be refused.
			emitPckPrefixCapture(
				checkpointed.applied ? checkpointed.carriedRecordCount : 0,
			);
			// The installation committed, so the success notice may now be
			// published.
			successPublication.release();
			return publishWorkingContextEstimate(
				contractedMessages,
				result.systemPrompt ?? context.systemPrompt,
				context.tools,
				contractMaxRequestTokens,
			);
		}
		// No-compaction branch (producer-cadence GREEN;
		// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-
		// TRANSPORT-REPAIR01 tenth-pass). The upstream
		// `compact` returned either `undefined` (no
		// compaction needed) or a result without
		// `messages` (compactor decided not to rewrite).
		// In both cases there is no projection to transport,
		// but the prepare-turn result MUST still carry the
		// authoritative `currentWorkingContextEstimate` so
		// the producer publishes W on every successful
		// prepare-turn, regardless of whether compaction
		// rewrote messages.
		//
		// The return uses a metadata-only helper to avoid
		// two downstream projection branches at agent-
		// runtime.ts:2319-2324: `if (result.messages)`
		// triggers cloneMessages, and `if (result.system-
		// Prompt !== undefined)` triggers replacement.
		// Setting either field — even with content-equal
		// values — would shift `next !== request` and break
		// the no-op projection invariant. The metadata-
		// only helper sets ONLY `currentWorkingContext-
		// Estimate`, so downstream falls through both
		// branches and `next === request` (semantic
		// conservation).
		//
		// saveState is NOT called here. Durable compaction
		// artifact cadence remains compactions-only by
		// design, the architectural separation enforced
		// in the ninth-pass HALT_DEFAULT_SUITE_RED
		// resolution.
		//
		// NO_COMPACTION_REQUEST_SEMANTICS_DELTA = ZERO
		// (P1_1 control asserted in compaction.working-
		// context-authority-publish.test.ts:176).
		return publishWorkingContextEstimateMetadataOnly(
			context.messages,
			context.systemPrompt,
			context.tools,
			contractMaxRequestTokens,
		);
	};
}

/**
 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-AUTHORITY-PUBLISH01:
 * Publish currentWorkingContextEstimate on a prepared-turn result
 * by feeding the FINAL returned request shape (systemPrompt +
 * messages + tools) into CANONICAL_W_ESTIMATOR. The estimator is
 * `estimateRequestInputTokens` (sdk/packages/shared/src/llms/
 * tokens.ts:47); the input contract is TokenEstimatedRequest
 * (systemPrompt + messages + tools) — no provider-usage slots —
 * so the result is structurally independent of billing/input
 * accounting.
 *
 * The W estimate must come from the FINAL returned shape, NOT
 * from the pre-compaction values used at `shouldCompact()` in
 * createContextPipelinePrepareTurn. The two semantics are
 * different: shouldCompact triggers against the pre-compaction
 * shape; W_after is the post-preparation occupancy for the next
 * provider request.
 */
async function publishWorkingContextEstimate(
	messages: CoreCompactionContext["messages"],
	systemPrompt: string,
	tools: readonly unknown[],
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the effective
	 * request-input ceiling this turn enforces. Published so the agent
	 * runtime can enforce the SAME ceiling against the FINAL provider
	 * request — the one that includes any `beforeModel` hook mutations.
	 */
	maxRequestTokens?: number,
): Promise<ContextPipelinePrepareTurnResult> {
	// ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: W keeps its
	// EXISTING contract — the canonical estimator over the final internal
	// request shape. The working-context estimate is a DISPLAY /
	// occupancy signal with its own pinned contract
	// (`compaction.working-context-authority-publish.test.ts`); changing
	// its semantics is NOT part of this repair and would silently change
	// the compaction trigger's relationship to W.
	//
	// The REQUEST-BUDGET AUTHORITY is a separate concern and is repaired
	// in `applyTaskContractToCompactedMessages()`, which measures the
	// provider-visible representation of the candidate.
	return {
		messages,
		systemPrompt,
		currentWorkingContextEstimate: estimateRequestInputTokens({
			systemPrompt,
			messages,
			tools,
		}),
		...(maxRequestTokens === undefined ? {} : { maxRequestTokens }),
	};
}

/**
 * ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
 * producer-cadence GREEN (tenth-pass):
 *
 *   Returns a metadata-only prepare-turn result carrying
 *   `currentWorkingContextEstimate` for the FINAL request shape
 *   WITHOUT populating `messages` or `systemPrompt`. The
 *   downstream consumer at sdk/packages/agents/src/agent-
 *   runtime.ts:2303-2325 distinguishes:
 *
 *     result === undefined
 *       → no projection; use original `request`
 *
 *     result.messages !== undefined
 *       → projection; cloneMessages(result.messages)
 *         replaces `request.messages`
 *
 *     result.systemPrompt !== undefined
 *       → projection; result.systemPrompt replaces
 *         `request.systemPrompt`
 *
 *   So returning a result with `messages` or `systemPrompt`
 *   set — even when those values are content-equal to the
 *   input — would trigger the projection branch and:
 *
 *     (1) clone `messages` (new array reference, same
 *         content) — semantic delta: any downstream
 *         reference-equality observation fails.
 *
 *     (2) replace `systemPrompt` (new value, content-equal
 *         if input is unchanged) — semantic delta: any
 *         reference-equality on systemPrompt fails.
 *
 *   The metadata-only return avoids both: the result is
 *   defined (so downstream skips the `!result` early return)
 *   but neither `messages` nor `systemPrompt` is set, so
 *   `next === request` (semantic conservation preserved).
 *
 *   W publication cadence = every prepareTurn. Save-state
 *   cadence = real compactions only (unchanged).
 *
 *   NO_COMPACTION_REQUEST_SEMANTICS_DELTA = ZERO
 *   (P1_1 control asserted in
 *    compaction.working-context-authority-publish.test.ts:176).
 */
async function publishWorkingContextEstimateMetadataOnly(
	messages: CoreCompactionContext["messages"],
	systemPrompt: string,
	tools: readonly unknown[],
	/**
	 * ACT-CLINEMM-FLINT-128K-BUDGET-AUTHORITY-REPAIR01: the effective
	 * request-input ceiling this turn enforces. Published on the
	 * metadata-only return as well, so the runtime-side final-request check
	 * is active on EVERY prepare turn — not only on turns that compacted.
	 */
	maxRequestTokens?: number,
): Promise<ContextPipelinePrepareTurnResult> {
	// ACT-CLINEMM-COMPACTION-WORKING-CONTEXT-HEADER-TRANSPORT-REPAIR01
	// tenth-pass: this metadata-only return sets ONLY
	// `currentWorkingContextEstimate`; `messages` and
	// `systemPrompt` are intentionally NOT populated. The
	// `ContextPipelinePrepareTurnResult` type now declares
	// `messages` and `systemPrompt` as OPTIONAL (per
	// tenth-pass interface revision), so this return value
	// satisfies the contract directly.
	//
	// The runtime value matches the
	//   `Pick<ContextPipelinePrepareTurnResult,
	//     "currentWorkingContextEstimate">`
	// shape; downstream at agent-runtime.ts:2319 / :2323
	// only reads `result.messages` / `result.systemPrompt`
	// when they are defined, so the metadata-only return
	// is a valid no-op projection signal (semantically
	// equivalent to the pre-fix `return undefined` for
	// projection purposes, but publishes W on every
	// prepareTurn for the producer-cadence invariant).
	const measuredMessages = messages;
	return {
		currentWorkingContextEstimate: estimateRequestInputTokens({
			systemPrompt,
			messages: measuredMessages,
			tools,
		}),
		...(maxRequestTokens === undefined ? {} : { maxRequestTokens }),
	};
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-TRACE01: report one compaction observation to
 * the read-only model behavior trace sink.
 *
 * Failure isolation: a throwing sink can never affect the compaction
 * policy, the compaction strategy, or the model request that follows.
 */
/**
 * Collect the tool-call reference identities in a set of messages.
 *
 * ACT-CLINEMM-ROUND-C-HARNESS-02 CORRECTION01.
 *
 * A "tool-call reference" is a tool RESULT — the evidence the model would
 * have read. Retention is an IDENTITY question, not a cardinality
 * question: a compaction that replaces ten original references with ten
 * unrelated references retains none of them.
 *
 * The identities are used only inside this module to compute COUNTS.
 * No reference id and no content is emitted to telemetry.
 */
function collectToolCallReferenceIds(
	messages: readonly {
		readonly content?:
			| string
			| readonly {
					readonly type?: string;
					readonly id?: string;
					readonly tool_use_id?: string;
			  }[];
	}[],
): Set<string> {
	const ids = new Set<string>();
	for (const message of messages) {
		const content = message.content;
		if (typeof content === "string") {
			continue;
		}
		for (const part of content ?? []) {
			if (part.type !== "tool-result" && part.type !== "tool_result") {
				continue;
			}
			const id = part.tool_use_id ?? part.id;
			if (typeof id === "string" && id.length > 0) {
				ids.add(id);
			}
		}
	}
	return ids;
}

/** The number of original identities that survived the compaction. */
function countRetainedReferenceIds(
	before: ReadonlySet<string>,
	after: ReadonlySet<string>,
): number {
	let retained = 0;
	for (const id of before) {
		if (after.has(id)) {
			retained += 1;
		}
	}
	return retained;
}

/**
 * The number of post-compaction identities that did NOT exist before.
 *
 * These are REPLACEMENTS: the compaction emitted a different evidence
 * reference rather than retaining the original one. They are reported
 * separately from retained and dropped identities so an equal-count,
 * disjoint-reference compaction cannot masquerade as full retention.
 */
function countReplacementReferenceIds(
	before: ReadonlySet<string>,
	after: ReadonlySet<string>,
): number {
	let replaced = 0;
	for (const id of after) {
		if (!before.has(id)) {
			replaced += 1;
		}
	}
	return replaced;
}

/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 (W3) — publish the compaction
 * decision to the SHADOW sink.
 *
 * The helper is:
 *
 *   - ABSENT-SAFE: with no sink installed it performs no work at all;
 *   - FAILURE-ISOLATED: a throwing sink never changes the compaction's
 *     behaviour;
 *   - ONE-WAY: the sink receives facts and returns nothing, so it cannot
 *     influence the decision.
 *
 * The publication is SYNCHRONOUS. The seam therefore never awaits a
 * shadow evaluation: the sink captures the observation and schedules its
 * own bounded work, and the production path continues immediately.
 */
function publishCompactionShadowObservation(
	sink: CompactionShadowSink | undefined,
	observation: CompactionShadowObservation,
): void {
	if (!sink) {
		return;
	}
	try {
		sink.observeCompactionDecision(observation);
	} catch {
		// Failure isolation: the shadow must never affect compaction.
	}
}

/**
 * Report a compaction observation to the trace sink.
 *
 * The helper is failure-isolated: a throwing sink must never change the
 * compaction's behaviour.
 */
function observeCompactionTrace(
	sink:
		| {
				onCompactionDiagnostics?: (observation: {
					sessionId?: string;
					iteration?: number;
					providerId?: string;
					modelId?: string;
					preparationRequestId?: string;
					payload: Record<string, unknown>;
				}) => void;
				onCompactionCompleted?: (observation: {
					sessionId?: string;
					iteration?: number;
					providerId?: string;
					modelId?: string;
					preparationRequestId?: string;
					payload: Record<string, unknown>;
				}) => void;
		  }
		| undefined,
	channel: "diagnostics" | "completed",
	identity: {
		sessionId?: string;
		iteration?: number;
		providerId?: string;
		modelId?: string;
		/**
		 * ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: the preparation
		 * request identity, forwarded so the decision joins to the request it
		 * measured.
		 */
		preparationRequestId?: string;
	},
	payload: Record<string, unknown>,
): void {
	if (!sink) {
		return;
	}
	try {
		// ACT-CLINEMM-ROUND-C-HARNESS-02: the channel is invoked AS A
		// METHOD on the sink object.
		//
		// Passing the extracted function (`handler`) and calling it detached
		// loses the receiver, so a stateful adapter — the latency sink — threw
		// on `this.record(...)`. The failure was swallowed by the isolation
		// catch below, so the compaction boundary never appeared in the trace
		// even though the runtime believed it had reported it.
		const observation = {
			...(identity.sessionId !== undefined
				? { sessionId: identity.sessionId }
				: {}),
			...(identity.iteration !== undefined
				? { iteration: identity.iteration }
				: {}),
			...(identity.providerId !== undefined
				? { providerId: identity.providerId }
				: {}),
			...(identity.modelId !== undefined ? { modelId: identity.modelId } : {}),
			// ACT-CLINEMM-COMPACTION-TOKEN-EVIDENCE-CAPTURE01: forward the
			// preparation identity verbatim. It is OBSERVED (forwarded), never
			// synthesized.
			...(identity.preparationRequestId !== undefined
				? { preparationRequestId: identity.preparationRequestId }
				: {}),
			payload,
		};
		if (channel === "diagnostics") {
			if (!sink.onCompactionDiagnostics) {
				return;
			}
			sink.onCompactionDiagnostics(observation);
			return;
		}
		if (!sink.onCompactionCompleted) {
			return;
		}
		sink.onCompactionCompleted(observation);
	} catch {
		// Failure isolation: the recorder must never affect compaction.
	}
}
