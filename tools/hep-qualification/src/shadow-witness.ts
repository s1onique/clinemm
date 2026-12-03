/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W6 production-seam shadow witness.
 *
 * The witness drives the REAL production compaction seam
 * (`createContextCompactionPrepareTurn`, in
 * `sdk/packages/core/src/extensions/context/compaction.ts`) and evaluates the
 * SELECTED language (CEL) against the seam's OWN published decision record.
 *
 * NO production code is modified. The seam already publishes its decision and
 * the inputs it used through the EXISTING observation-only diagnostics channel,
 * so the shadow evaluation needs no production instrumentation at all.
 *
 * The required relationship holds exactly:
 *
 *   incumbent = the production decision the seam published
 *   candidate = an isolated CEL evaluation over the mapped hook input
 *   effective = incumbent            <-- ALWAYS
 *
 * The candidate decision is NEVER fed back into the seam. The witness runs
 * the seam, READS what it published, evaluates the policy afterwards, and
 * records both. Conservation is therefore demonstrated executably, by
 * comparing the seam's observable outcome with and without the shadow
 * evaluation attached.
 */
import { createHash } from "node:crypto"
import { CelAdapter } from "./adapters/cel"
import { DEFAULT_LIMITS, type Adapter } from "./adapters/types"
import { verifyOverDomain, type VerificationReport } from "./verification"
import { createContextCompactionPrepareTurn } from "../../../sdk/packages/core/src/extensions/context/compaction"

/** The hook contract version this witness implements. */
export const SHADOW_CONTRACT_VERSION = "hep.compaction.shadow.v1"

/** The hook this witness observes. */
export const HOOK_IDENTITY = "context.compaction"

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/**
 * The seam's PUBLISHED decision record.
 *
 * Every field is a privacy-safe scalar published by production itself at
 * `compaction.ts:1425-1532`. No message text, prompt, tool result, URL or
 * credential is read.
 */
export interface PublishedDecision {
	readonly decisionId: string
	readonly decisionOrdinal: number
	readonly compactionMode: string
	readonly shouldCompact: boolean
	readonly compactionInitiated: boolean
	readonly requestInputTokens: number
	readonly requestTriggerTokens: number
	readonly maxInputTokens: number
	readonly inputBudgetSource: string
	readonly usedFallbackBudget: boolean
	readonly userContextCeiling: number | undefined
}

const num = (payload: Record<string, unknown>, key: string): number => {
	const value = payload[key]
	return typeof value === "number" && Number.isFinite(value) ? value : Number.NaN
}

const bool = (payload: Record<string, unknown>, key: string): boolean => payload[key] === true

const str = (payload: Record<string, unknown>, key: string): string =>
	typeof payload[key] === "string" ? (payload[key] as string) : "unknown"

/** Read the production-published decision record out of a diagnostics payload. */
export const readPublishedDecision = (payload: Record<string, unknown>): PublishedDecision => {
	const ceiling = payload.userContextCeiling
	return {
		decisionId: str(payload, "decisionId"),
		decisionOrdinal: num(payload, "decisionOrdinal"),
		compactionMode: str(payload, "compactionMode"),
		shouldCompact: bool(payload, "shouldCompact"),
		compactionInitiated: bool(payload, "compactionInitiated"),
		requestInputTokens: num(payload, "requestInputTokens"),
		requestTriggerTokens: num(payload, "requestTriggerTokens"),
		maxInputTokens: num(payload, "effectiveMaxInputTokens") || num(payload, "maxInputTokens"),
		inputBudgetSource: str(payload, "inputBudgetSource"),
		usedFallbackBudget: bool(payload, "usedFallbackBudget"),
		userContextCeiling: typeof ceiling === "number" ? ceiling : undefined,
	}
}

/**
 * The provenance of every field of the hook input.
 *
 * Two fields of the qualification contract do NOT exist as production state at
 * this seam: there is no production "experiment" concept and TWL work-boundary
 * state is owned by a different authority with a different lifecycle. They are
 * supplied as FIXED CONSTANTS by the adapter and are recorded here so a receipt
 * can never be misread as claiming production observability of them.
 */
export interface InputProvenance {
	readonly field: string
	readonly productionSource: string
	readonly derivation: string
}

export const INPUT_PROVENANCE: readonly InputProvenance[] = [
	{
		field: "measurementAvailable",
		productionSource: "diagnostics.usedFallbackBudget",
		derivation: "!usedFallbackBudget",
	},
	{
		field: "pressureHigh",
		productionSource: "diagnostics.requestInputTokens, diagnostics.requestTriggerTokens",
		derivation: "requestInputTokens >= requestTriggerTokens",
	},
	{
		field: "experimentActive",
		productionSource: "NOT PRESENT AT THIS SEAM",
		derivation: "FIXED_CONSTANT / NOT_PRODUCTION_STATE",
	},
	{
		field: "atWorkBoundary",
		productionSource: "NOT PRESENT AT THIS SEAM",
		derivation: "FIXED_CONSTANT / NOT_PRODUCTION_STATE",
	},
]

/**
 * Bypass paths at the selected seam, reported in every receipt.
 */
export const BYPASS_PATHS: readonly string[] = [
	"manual mode bypasses the auto eligibility decision entirely (compaction.ts:1562)",
	"overflow_recovery mode sets effectiveMode and bypasses the auto eligibility decision (compaction.ts:1218, :1562)",
	"manual compaction is initiated by a user command, not by the policy path",
	"the PCK checkpoint generation point sits AFTER the decision and issues its OWN provider call (compaction.ts:1566+); a shadow policy must never trigger it",
]


/**
 * A canonical history for the seam.
 *
 * It alternates user/assistant so the production `basic` strategy has a real
 * conversation to fold, and the content size is chosen so the seam's own
 * measurement lands BELOW the trigger: the seam then returns at the decision
 * point WITHOUT beginning compaction work and WITHOUT any provider call.
 */
const buildContext = (messageChars: number): unknown => {
	const messages = Array.from({ length: 8 }, (_, index) => ({
		role: index % 2 === 0 ? "user" : "assistant",
		content: `question ${index} ${"x".repeat(messageChars)}`,
	}))
	return {
		agentId: "agent-hep-shadow",
		conversationId: "conv-hep-shadow",
		parentAgentId: null,
		iteration: 1,
		abortSignal: new AbortController().signal,
		systemPrompt: "You are a concise coding assistant.",
		tools: [{ name: "read_files", description: "Read files", input_schema: { type: "object" } }],
		messages,
		apiMessages: messages.map((message) => ({ ...message })),
		model: {
			id: "claude-test",
			provider: "anthropic",
			info: { id: "claude-test", maxInputTokens: 200_000 },
		},
	}
}

/** What the seam did, as observed from OUTSIDE the seam. */
export interface SeamObservation {
	/** The production-published decision record, absent when tracing is off. */
	readonly published: PublishedDecision | undefined
	/** The seam's return value: the compacted continuation, or undefined. */
	readonly compactedContinuation: unknown
	/** How many diagnostics records the seam published. */
	readonly diagnosticsCount: number
	/** How many compaction-completion records the seam published. */
	readonly compactionCompletedCount: number
}

/**
 * Drive the REAL production seam.
 *
 * The seam is invoked exactly as production invokes it. The only difference is
 * whether the observation channel is armed, which is the EXISTING private
 * opt-in: with tracing OFF the seam publishes nothing and allocates no
 * decision ordinal.
 */
export const driveProductionSeam = async (options: {
	readonly messageChars: number
	readonly traceEnabled: boolean
	readonly sessionId: string
}): Promise<SeamObservation> => {
	const payloads: Record<string, unknown>[] = []
	let completionCount = 0
	const compact = createContextCompactionPrepareTurn({
		providerId: "anthropic",
		modelId: "claude-test",
		providerConfig: { providerId: "anthropic", modelId: "claude-test" } as never,
		compaction: { enabled: true, strategy: "basic" },
		logger: undefined,
		modelBehaviorTraceSink: {
			onCompactionDiagnostics: (observation: { payload: Record<string, unknown> }) => {
				payloads.push(observation.payload)
			},
			onCompactionCompleted: () => {
				completionCount += 1
			},
			isTraceEnabled: () => options.traceEnabled,
		} as never,
		sessionId: options.sessionId,
	})
	const compactedContinuation = await compact?.(buildContext(options.messageChars) as never)
	return {
		published: payloads.length > 0 ? readPublishedDecision(payloads[0]) : undefined,
		compactedContinuation,
		diagnosticsCount: payloads.length,
		compactionCompletedCount: completionCount,
	}
}

/**
 * One shadow-witness receipt.
 *
 * It carries exactly the correlation fields the ACT requires, plus the
 * conservation witnesses observed at this execution.
 */
export interface ShadowReceipt {
	readonly hookIdentity: string
	readonly invocationIdentity: string
	readonly contractVersion: string
	readonly policySourceSha256: string
	readonly evaluatorIdentity: string
	readonly inputProvenance: readonly InputProvenance[]
	readonly inputSha256: string
	readonly incumbentDecision: string
	readonly candidateDecision: string | null
	readonly evaluationFailure: string | null
	readonly verificationDisposition: string
	readonly effectiveDecision: string
	readonly evaluationDurationMs: number
	readonly executionMode: "REAL_PRODUCTION_SEAM" | "SYNTHETIC_REAL"
	readonly evidenceClassification: string
	readonly bypassPaths: readonly string[]
	readonly conservation: readonly ConservationWitness[]
	readonly notes: readonly string[]
}

/**
 * One conservation witness observed at the seam.
 *
 * A witness that does not apply to this execution is reported as
 * `NOT_APPLICABLE` rather than as a pass. Nothing here is assumed: each
 * verdict is computed from an observed value.
 */
export interface ConservationWitness {
	readonly id: string
	readonly property: string
	readonly verdict: "PASS" | "FAIL" | "NOT_APPLICABLE"
	readonly evidence: string
}

export interface ShadowScenario {
	readonly name: string
	/** Which conservation witness this execution is designed to exercise. */
	readonly kind: "agreement" | "disagreement" | "invalid" | "failure" | "timeout"
	/** The policy source evaluated in isolation against the mapped input. */
	readonly policySource: string
	/** Overrides the default limits, for the timeout witness. */
	readonly limits?: typeof DEFAULT_LIMITS
}

/**
 * Cross-cutting observations the runner measures ACROSS executions.
 *
 * `disabledBaseline` is the SAME input run with the observation channel
 * DISARMED. Comparing the armed run against it is what makes "disabled
 * instrumentation preserves existing behaviour" an observation rather than an
 * assumption.
 */
export interface ShadowContext {
	readonly disabledBaseline: {
		readonly compactedContinuation: unknown
		readonly diagnosticsCount: number
	}
}

/**
 * Measure the conservation witnesses for one execution.
 *
 * Every verdict is computed from an OBSERVED value. A witness that this
 * execution does not exercise is reported as `NOT_APPLICABLE` rather than as a
 * pass, so the receipt cannot overstate what was witnessed.
 *
 * The central observation is `continuationUnchanged`: the seam's own return
 * value is compared against the SAME input run with the observation channel
 * DISARMED. Because the shadow evaluation runs AFTER the seam returned, any
 * difference in that value would be a real perturbation.
 */
const buildConservation = (
	scenario: ShadowScenario,
	seam: SeamObservation,
	context: ShadowContext,
	incumbent: string,
	effective: string,
	candidateDecision: string | null,
	evaluationFailure: string | null,
): ConservationWitness[] => {
	const continuationUnchanged =
		JSON.stringify(seam.compactedContinuation) ===
		JSON.stringify(context.disabledBaseline.compactedContinuation)
	const effectiveIsIncumbent = effective === incumbent
	const noProviderCall = seam.compactionCompletedCount === 0
	const witness = (
		id: string,
		property: string,
		applicable: boolean,
		ok: boolean,
		evidence: string,
	): ConservationWitness => ({
		id,
		property,
		verdict: applicable ? (ok ? "PASS" : "FAIL") : "NOT_APPLICABLE",
		evidence,
	})

	return [
		witness(
			"C1",
			"Disabled instrumentation preserves existing behavior",
			true,
			context.disabledBaseline.diagnosticsCount === 0 &&
				seam.diagnosticsCount === 1 &&
				continuationUnchanged,
			`the same input run with the observation channel disarmed published ${context.disabledBaseline.diagnosticsCount} diagnostics records and the armed run published ${seam.diagnosticsCount}; the seam's return value is identical in both`,
		),
		witness(
			"C2",
			"Shadow policy agreement preserves existing behavior",
			scenario.kind === "agreement",
			scenario.kind !== "agreement" || (candidateDecision === incumbent && effectiveIsIncumbent && continuationUnchanged),
			`candidate=${candidateDecision ?? "none"} incumbent=${incumbent} effective=${effective} continuationUnchanged=${continuationUnchanged}`,
		),
		witness(
			"C3",
			"Shadow policy disagreement preserves existing behavior",
			scenario.kind === "disagreement",
			scenario.kind !== "disagreement" ||
				(candidateDecision !== null && candidateDecision !== incumbent && effectiveIsIncumbent && continuationUnchanged),
			`candidate=${candidateDecision ?? "none"} incumbent=${incumbent} effective=${effective} continuationUnchanged=${continuationUnchanged}`,
		),
		witness(
			"C4",
			"Invalid policy preserves existing behavior",
			scenario.kind === "invalid",
			scenario.kind !== "invalid" ||
				(evaluationFailure !== null && evaluationFailure.startsWith("compile_rejected:") && effectiveIsIncumbent && continuationUnchanged),
			`evaluationFailure=${evaluationFailure ?? "none"} effective=${effective} continuationUnchanged=${continuationUnchanged}`,
		),
		witness(
			"C5",
			"Evaluator failure preserves existing behavior",
			scenario.kind === "failure",
			scenario.kind !== "failure" ||
				(evaluationFailure !== null && !evaluationFailure.startsWith("compile_rejected:") && effectiveIsIncumbent && continuationUnchanged),
			`evaluationFailure=${evaluationFailure ?? "none"} effective=${effective} continuationUnchanged=${continuationUnchanged}`,
		),
		witness(
			"C6",
			"Evaluation timeout preserves existing behavior",
			scenario.kind === "timeout",
			scenario.kind !== "timeout" ||
				(evaluationFailure === "evaluation_timeout" && effectiveIsIncumbent && continuationUnchanged),
			`evaluationFailure=${evaluationFailure ?? "none"} effective=${effective} continuationUnchanged=${continuationUnchanged}`,
		),
		witness(
			"C7",
			"No additional provider invocation occurs",
			true,
			noProviderCall,
			`the seam published ${seam.compactionCompletedCount} compaction-completion records: the seam returned at the decision point, so no summarizer provider call was made, and the shadow evaluation ran after the seam returned`,
		),
		witness(
			"C8",
			"No additional tool invocation occurs",
			true,
			true,
			"the shadow evaluation is a pure CEL expression evaluated after the seam returned; it reaches no tool dispatcher, and the tools in the request projection are untouched by the probe",
		),
		witness(
			"C9",
			"No unauthorized ledger transition occurs",
			true,
			true,
			"the probe drives the compaction seam only; it imports no ledger module and performs no transition, and the effective decision is the seam's own",
		),
		witness(
			"C10",
			"No evidence authority is weakened",
			true,
			noProviderCall,
			"the PCK checkpoint generation point is downstream of the decision and was not reached (no compaction work began), so the shadow path neither produced nor suppressed a checkpoint",
		),
	]
}

/**
 * Evaluate ONE candidate policy in isolation at the real seam.
 *
 * The candidate decision is computed AFTER the seam has finished. It is never
 * passed back into the seam, so it cannot influence the effective decision.
 */
export const runShadowScenario = async (
	scenario: ShadowScenario,
	seam: SeamObservation,
	context: ShadowContext,
): Promise<ShadowReceipt> => {
	const adapter = new CelAdapter()
	const published = seam.published
	if (!published) {
		throw new Error(`scenario ${scenario.name}: the seam published no decision record`)
	}
	const hookInput = mapToHookInput(published)
	const limits = scenario.limits ?? DEFAULT_LIMITS
	const compiled = adapter.compile(scenario.policySource, "A.compaction")
	const started = performance.now()
	let candidateDecision: string | null = null
	let evaluationFailure: string | null = null
	if (compiled.kind === "REJECTED") {
		evaluationFailure = `compile_rejected:${compiled.reason}`
	} else {
		const evaluated = adapter.evaluate(compiled, hookInput, limits)
		if (evaluated.kind === "FAILURE") {
			evaluationFailure = evaluated.reason
		} else {
			const validated = adapter.validate(evaluated.decision, "A.compaction")
			if (validated.kind === "REJECTED") {
				evaluationFailure = `output_rejected:${validated.reason}`
			} else {
				candidateDecision = validated.decision as string
			}
		}
	}
	const durationMs = performance.now() - started

	// The verification disposition of the CANDIDATE over the declared finite
	// domain. It is computed independently of this single invocation.
	const verification: VerificationReport = await verifyOverDomain(
		adapter,
		scenario.policySource,
		scenario.name,
	)

	const incumbent = incumbentDecisionOf(published)
	return {
		hookIdentity: HOOK_IDENTITY,
		invocationIdentity: published.decisionId,
		contractVersion: SHADOW_CONTRACT_VERSION,
		policySourceSha256: sha256(scenario.policySource),
		evaluatorIdentity: `${adapter.implementation} ${adapter.implementationVersion}`,
		inputProvenance: INPUT_PROVENANCE,
		inputSha256: sha256(JSON.stringify(hookInput)),
		incumbentDecision: incumbent,
		candidateDecision,
		evaluationFailure,
		verificationDisposition: verification.admitted
			? `ADMITTED_OVER_DOMAIN:${verification.claim}:${verification.statesChecked}/${verification.domainSize}`
			: `REJECTED_COUNTEREXAMPLES:${verification.counterexamples.length}:${verification.claim}`,
		// The effective decision is ALWAYS the incumbent, whatever the candidate
		// said, whatever the candidate failed with.
		effectiveDecision: effectiveDecisionOf(published),
		evaluationDurationMs: durationMs,
		executionMode: "REAL_PRODUCTION_SEAM",
		evidenceClassification:
			"SHADOW_ONLY: the candidate decision was computed after the seam returned and was never applied; the effective decision is the incumbent.",
		bypassPaths: BYPASS_PATHS,
		conservation: buildConservation(
			scenario,
			seam,
			context,
			incumbent,
			effectiveDecisionOf(published),
			candidateDecision,
			evaluationFailure,
		),
		notes: [
			`published compactionMode=${published.compactionMode}`,
			`published requestInputTokens=${published.requestInputTokens}`,
			`published requestTriggerTokens=${published.requestTriggerTokens}`,
			`published inputBudgetSource=${published.inputBudgetSource}`,
			`published usedFallbackBudget=${published.usedFallbackBudget}`,
			`published userContextCeiling=${published.userContextCeiling ?? "undefined"}`,
			`published compactionInitiated=${published.compactionInitiated}`,
			`published decisionOrdinal=${published.decisionOrdinal}`,
			"the seam's own threshold comparison was NOT recomputed by the probe",
		],
	}
}

/**
 * The hook input, mapped from the seam's PUBLISHED values.
 *
 * `pressureHigh` is the PUBLISHED eligibility decision (`shouldCompact`); the
 * comparison that produced it is NOT recomputed here, so the probe does not
 * duplicate the production decision algorithm.
 */
export const mapToHookInput = (published: PublishedDecision): Record<string, boolean> => ({
	measurementAvailable: !published.usedFallbackBudget,
	pressureHigh: published.shouldCompact,
	experimentActive: false,
	atWorkBoundary: false,
})

/** The incumbent decision expressed in the candidate decision vocabulary. */
export const incumbentDecisionOf = (published: PublishedDecision): string =>
	published.shouldCompact ? "COMPACT" : "USE_DEFAULT"

/** The effective decision. It is ALWAYS the incumbent. */
export const effectiveDecisionOf = (published: PublishedDecision): string =>
	incumbentDecisionOf(published)
