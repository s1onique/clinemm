/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.1 privacy-qualifying experimental recorder.
 *
 * EXPERIMENT-ONLY code. It lives in the experiment's evidence directory, is
 * not part of any production tree, and it MODIFIES NOTHING in production.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * MC-01's experimental recorder (`../ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/
 * mc01-arm-harness.ts`) serialized COMPLETE agent events:
 *
 *     record("agent_event", agentEvent)
 *
 * The retained MC-01 streams therefore contain content-bearing reasoning
 * events, raw tool arguments and raw tool results — which contradicts the
 * experiment's own evidence-privacy contract. This file replaces that
 * persistence boundary with an explicit OPERATIONAL-METADATA PROJECTION.
 *
 * WHAT IT RETAINS (the ACT's "preserve, where available" list)
 * -----------------------------------------------------------
 *  - provider and model identity
 *  - logical request identity (per iteration)
 *  - physical attempt identity (per tool call)
 *  - timestamps and durations
 *  - usage counters
 *  - tool CATEGORIES (never free-form tool names)
 *  - operational outcomes
 *  - sanitized behavioural classifications
 *  - edit and verification observations
 *  - terminal outcomes
 *
 * WHAT IT EXCLUDES (the ACT's "exclude" list)
 * -------------------------------------------
 *  - private reasoning content
 *  - raw prompts
 *  - raw tool arguments and results
 *  - credentials and credential fragments
 *  - unnecessary workspace contents
 *  - unnecessary machine-local identifiers
 *
 * REUSE, NOT RE-INVENTION
 * -----------------------
 * The tool CATEGORY classification reuses the ALREADY QUALIFIED production
 * projection — `categorizeTraceTool` from `@cline/shared`
 * (`sdk/packages/shared/src/runtime/model-behavior-trace.ts`), the same
 * name-only classifier the corrected MC-01A export projection uses
 * (`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts:630`). No second
 * general-purpose telemetry subsystem is introduced; this is an
 * experiment-only boundary that consumes the existing qualified classifier.
 *
 * The projection is a CLOSED vocabulary: a field that is not explicitly
 * listed below is dropped, so a future `AgentEvent` field cannot leak by
 * accident.
 */
import { categorizeTraceTool } from "../../../../sdk/packages/shared/dist/index.js"

/**
 * The operational categories a tool call can be classified into.
 *
 * These are the ACT's "tool categories" — deliberately coarse, and derived
 * from the tool NAME only (never from its arguments), so that no argument
 * content can influence the classification.
 */
export type Mc02ToolCategory =
	| "test"
	| "search"
	| "read"
	| "write"
	| "command"
	| "other"
	| "unavailable"

/**
 * The operational outcome of a single tool call.
 *
 * `unavailable` is distinct from `success`: a missing measurement is
 * UNAVAILABLE, never `success` and never `failure`.
 */
export type Mc02ToolOutcome = "success" | "failure" | "rejected" | "unavailable"

/** The terminal outcome of a whole trial. */
export type Mc02TerminalOutcome =
	| "completed"
	| "failed"
	| "cancelled"
	| "timed_out"
	| "iteration_ceiling"
	| "unknown"

/**
 * The sanitized behavioural classification of one observation.
 *
 * This is a CATEGORY of engineering action, never its content. It is what
 * lets the analysis distinguish "did the model execute the failing test?" or
 * "did it apply a source mutation?" without retaining any command text.
 */
export type Mc02BehavioralClass =
	| "source_mutation"
	| "test_execution"
	| "verification_execution"
	| "reconnaissance"
	| "non_tool"

export interface Mc02ToolObservation {
	/** Physical attempt identity. Opaque, derived, never model-facing. */
	attemptId: string
	/** The coarse tool category. Never the free-form tool name. */
	category: Mc02ToolCategory
	/** The sanitized behavioural classification. */
	behavior: Mc02BehavioralClass
	/** The operational outcome. */
	outcome: Mc02ToolOutcome
	/** Wall-clock duration in ms, when the runtime reported one. */
	durationMs?: number
	/** Whether the tool's executor was actually invoked. */
	executed?: boolean
}

export interface Mc02RequestObservation {
	/** Logical request identity: one per model request (iteration). */
	requestId: string
	/** The iteration number this request belongs to. */
	iteration: number
	/** Provider identity. */
	providerId: string
	/** Model identity. */
	modelId: string
	/** The NATIVE reasoning effort requested on the wire, when known. */
	nativeReasoningEffort?: string
	/** Wall-clock start of the request. */
	startedAt: number
	/** Wall-clock end of the request. */
	endedAt?: number
	/** Duration in ms. */
	durationMs?: number
	/** Usage counters. Numbers only. */
	inputTokens?: number
	outputTokens?: number
	cacheReadTokens?: number
	cacheWriteTokens?: number
	/**
	 * Provider-reported reasoning tokens.
	 *
	 * ABSENT means the provider did not report them — that is UNAVAILABLE
	 * coverage, never zero.
	 */
	providerReportedReasoningTokens?: number
	/** Runtime-estimated cost. */
	cost?: number
}

export interface Mc02TerminalObservation {
	outcome: Mc02TerminalOutcome
	/** The number of logical requests observed. */
	logicalRequests: number
	/** The number of physical tool attempts observed. */
	physicalAttempts: number
	/** Iteration ceiling reached (if the ceiling ended the trial). */
	iterationCeiling?: number
	/** Wall-clock deadline in seconds (if the deadline ended the trial). */
	deadlineSeconds?: number
	/** True when the trial was terminated by operator action. */
	operatorIntervention?: boolean
}


/**
 * The complete retained record for one trial.
 *
 * Everything in this shape is operational metadata. There is deliberately
 * NO field that can hold reasoning text, prompt text, tool arguments, tool
 * results, credentials or workspace content.
 */
export interface Mc02OperationalRecord {
	schemaVersion: 1
	providerId: string
	modelId: string
	nativeReasoningEffort?: string
	/** The arm label (control/treatment) — an experiment label, not content. */
	arm?: string
	/** A digest of the frozen source tree this trial ran against. */
	sourceTree?: string
	requests: Mc02RequestObservation[]
	tools: Mc02ToolObservation[]
	terminal: Mc02TerminalObservation
	/** Wall-clock elapsed of the whole trial. */
	elapsedMs?: number
}

/**
 * The minimal shape this projector needs from an `AgentEvent`.
 *
 * It is declared structurally (not as the SDK's `AgentEvent`) so that the
 * projector can be exercised against ADVERSARIAL fixtures — events carrying
 * content-bearing reasoning, raw arguments and credential-like strings —
 * without needing to construct a well-typed SDK event.
 */
export interface Mc02RawEvent {
	type: string
	contentType?: string
	iteration?: number
	toolName?: string
	toolCallId?: string
	durationMs?: number
	error?: string
	executionDisposition?: string
	reasoning?: string
	text?: string
	input?: unknown
	output?: unknown
	update?: unknown
	accumulated?: string
	[key: string]: unknown
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value)
}

/**
 * Classify a tool call's behavioural contribution.
 *
 * The classification is derived from the tool CATEGORY (not its arguments),
 * so no argument content can influence it.
 */
export function classifyBehavior(
	category: Mc02ToolCategory,
	executionDisposition: string | undefined,
): Mc02BehavioralClass {
	if (category === "write") {
		return "source_mutation"
	}
	if (category === "command") {
		// A command that the runtime refused before execution is not an
		// executed verification; it is reconnaissance at best.
		if (executionDisposition === "rejected_before_execution") {
			return "reconnaissance"
		}
		return "verification_execution"
	}
	if (category === "test") {
		return "test_execution"
	}
	if (category === "search" || category === "read") {
		return "reconnaissance"
	}
	return "non_tool"
}

/**
 * Map a free-form tool NAME onto the coarse operational category.
 *
 * This reuses the ALREADY QUALIFIED production classifier and never
 * inspects the tool's arguments. A name the classifier cannot classify is
 * `other`, never the name itself.
 */
export function projectCategory(toolName: string): Mc02ToolCategory {
	try {
		const category = categorizeTraceTool(toolName)
		switch (category) {
			case "test":
			case "search":
			case "read":
			case "write":
			case "command":
				return category
			default:
				return "other"
		}
	} catch {
		return "unavailable"
	}
}


/**
 * Project ONE raw agent event onto the operational-metadata surface.
 *
 * Returns `null` when the event carries no operational fact at all (for
 * example a content_update carrying only a stdout chunk).
 */
export function projectEvent(
	event: Mc02RawEvent,
): Mc02ToolObservation | Mc02RequestObservation | null {
	switch (event.type) {
		case "content_start": {
			// The tool call START is the PHYSICAL ATTEMPT identity.
			if (event.contentType !== "tool" || typeof event.toolName !== "string") {
				return null
			}
			const attemptId = typeof event.toolCallId === "string" ? event.toolCallId : ""
			const category = projectCategory(event.toolName)
			return {
				attemptId,
				category,
				behavior: classifyBehavior(category, event.executionDisposition),
				outcome: "unavailable",
			}
		}
		case "content_end": {
			if (event.contentType !== "tool") {
				return null
			}
			const attemptId = typeof event.toolCallId === "string" ? event.toolCallId : ""
			const category =
				typeof event.toolName === "string"
					? projectCategory(event.toolName)
					: ("unavailable" as Mc02ToolCategory)
			const failed = typeof event.error === "string" && event.error.length > 0
			const rejected = event.executionDisposition === "rejected_before_execution"
			const outcome: Mc02ToolOutcome = rejected
				? "rejected"
				: failed
					? "failure"
					: "success"
			const observation: Mc02ToolObservation = {
				attemptId,
				category,
				behavior: classifyBehavior(category, event.executionDisposition),
				outcome,
			}
			if (isFiniteNumber(event.durationMs)) {
				observation.durationMs = event.durationMs
			}
			if (typeof event.executionDisposition === "string") {
				observation.executed = event.executionDisposition === "executed"
			}
			return observation
		}
		case "usage": {
			const observation: Mc02RequestObservation = {
				requestId: "",
				iteration: isFiniteNumber(event.iteration) ? event.iteration : 0,
				providerId: "",
				modelId: "",
				startedAt: 0,
			}
			if (isFiniteNumber(event.inputTokens)) {
				observation.inputTokens = event.inputTokens
			}
			if (isFiniteNumber(event.outputTokens)) {
				observation.outputTokens = event.outputTokens
			}
			if (isFiniteNumber(event.cacheReadTokens)) {
				observation.cacheReadTokens = event.cacheReadTokens
			}
			if (isFiniteNumber(event.cacheWriteTokens)) {
				observation.cacheWriteTokens = event.cacheWriteTokens
			}
			if (isFiniteNumber(event.reasoningTokenCount)) {
				observation.providerReportedReasoningTokens = event.reasoningTokenCount
			}
			if (isFiniteNumber(event.cost)) {
				observation.cost = event.cost
			}
			return observation
		}
		default:
			return null
	}
}


/**
 * Build the retained operational record from a stream of raw events.
 *
 * The raw events are consumed and DISCARDED: they are never retained, never
 * serialized, and never copied into the output.
 */
export function buildOperationalRecord(options: {
	providerId: string
	modelId: string
	nativeReasoningEffort?: string
	arm?: string
	sourceTree?: string
	events: readonly Mc02RawEvent[]
	terminal: Mc02TerminalOutcome
	iterationCeiling?: number
	deadlineSeconds?: number
	operatorIntervention?: boolean
	elapsedMs?: number
}): Mc02OperationalRecord {
	const requests: Mc02RequestObservation[] = []
	const tools: Mc02ToolObservation[] = []
	const byIteration = new Map<number, Mc02RequestObservation>()

	for (const event of options.events) {
		const projected = projectEvent(event)
		if (projected === null) {
			continue
		}
		if ("category" in projected) {
			// A tool observation. A `content_end` SUPERSEDES the matching
			// `content_start` (same attemptId), so the terminal outcome and
			// duration are not lost.
			const index = tools.findIndex((t) => t.attemptId === projected.attemptId)
			if (index >= 0) {
				tools[index] = { ...tools[index], ...projected }
			} else {
				tools.push(projected)
			}
			continue
		}
		const iteration = projected.iteration
		const existing = byIteration.get(iteration)
		if (existing) {
			Object.assign(existing, projected)
			continue
		}
		const created: Mc02RequestObservation = {
			...projected,
			requestId: `logical_request_${iteration}`,
			providerId: options.providerId,
			modelId: options.modelId,
			nativeReasoningEffort: options.nativeReasoningEffort,
		}
		byIteration.set(iteration, created)
		requests.push(created)
	}

	requests.sort((a, b) => a.iteration - b.iteration)

	const terminal: Mc02TerminalObservation = {
		outcome: options.terminal,
		logicalRequests: requests.length,
		physicalAttempts: tools.length,
	}
	if (options.iterationCeiling !== undefined) {
		terminal.iterationCeiling = options.iterationCeiling
	}
	if (options.deadlineSeconds !== undefined) {
		terminal.deadlineSeconds = options.deadlineSeconds
	}
	if (options.operatorIntervention !== undefined) {
		terminal.operatorIntervention = options.operatorIntervention
	}

	const record: Mc02OperationalRecord = {
		schemaVersion: 1,
		providerId: options.providerId,
		modelId: options.modelId,
		requests,
		tools,
		terminal,
	}
	if (options.nativeReasoningEffort !== undefined) {
		record.nativeReasoningEffort = options.nativeReasoningEffort
	}
	if (options.arm !== undefined) {
		record.arm = options.arm
	}
	if (options.sourceTree !== undefined) {
		record.sourceTree = options.sourceTree
	}
	if (options.elapsedMs !== undefined) {
		record.elapsedMs = options.elapsedMs
	}
	return record
}

/**
 * The forbidden-content audit markers.
 *
 * These are SUBSTRING markers chosen so that a leak of any of the ACT's
 * excluded classes is detected by a plain string scan of the serialized
 * retained record.
 */
export const MC02_FORBIDDEN_MARKERS = [
	"sk-",
	"sk-cp-",
	"x-access-token",
	"Bearer ",
	"apiKey",
	"api_key",
	"reasoning",
	"accumulated",
	"stdout",
	"stderr",
	"toolName",
	"toolCallId",
	"prompt",
	"arguments",
] as const

/**
 * The forbidden-content audit.
 *
 * Returns the list of forbidden markers found in the serialized record.
 * An EMPTY list is the pass condition.
 */
export function auditRecordForForbiddenContent(record: Mc02OperationalRecord): string[] {
	const serialized = JSON.stringify(record)
	const findings: string[] = []
	for (const marker of MC02_FORBIDDEN_MARKERS) {
		if (serialized.includes(marker)) {
			findings.push(marker)
		}
	}
	return findings
}
