#!/usr/bin/env bun
/**
 * ACT-CLINEMM-FACTORY-ECONOMICS-01 — read-only economic attribution analyzer.
 *
 * Reads ONLY already-persisted Cline telemetry surfaces:
 *   - <clineData>/usage-observability/*.usage-observability.json   (per physical attempt)
 *   - <clineData>/provider-request-captures/*.provider-request.json (per attempt prompt identity)
 *   - <clineData>/sessions/<sid>/<sid>.json                        (session aggregate metadata)
 *   - <clineData>/sessions/<sid>/<sid>.messages.json               (per-message ts/metrics/tool_use)
 *   - <clineData>/sessions/<sid>.work-ledger.json                  (TWL quantum / charged rounds)
 *
 * It writes nothing except the optional --out report. No production runtime module is
 * imported or modified, no LLM is involved in the mandatory path, and every quantity the
 * captured payloads do not establish is reported as an explicit `unavailable` reason
 * instead of being reconstructed from chronology.
 *
 * Run:
 *   bun factory/scripts/economics/factory-economics.ts --summary
 *   bun factory/scripts/economics/factory-economics.ts --out /tmp/econ.json --sessions 12
 */

import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"

// ---------------------------------------------------------------------------
// Taxonomy
// ---------------------------------------------------------------------------

/**
 * Exclusive activity partition for PHYSICAL ATTEMPTS (each attempt is charged exactly
 * once, so the partition conserves cost). `waiting` is deliberately NOT an attempt class:
 * idle time carries no provider cost and is accounted in `wallTime` instead.
 *
 * CORRECTION-01 (W0.3). The command-derived class is named `COMMAND_EXECUTION_PROXY`.
 * The captured surfaces record that a command was EXECUTED; they do not record that its
 * outcome verified anything — no pass/fail classification accompanies a usage record, and
 * a command that mutates source is still an execution. Calling this class "verification"
 * asserted an engineering meaning the capture does not contain, so the class name states
 * only what is observed.
 */
export const ACTIVITY_CLASSES = [
	"discovery",
	"implementation",
	"COMMAND_EXECUTION_PROXY",
	"governance",
	"recovery",
	"delivery",
	"mixed",
	"unknown",
] as const

export type ActivityClass = (typeof ACTIVITY_CLASSES)[number]

/** The activity partition. The name is retained for callers; the members changed. */
export const ATTEMPT_ACTIVITIES = ACTIVITY_CLASSES
export type AttemptActivity = ActivityClass

/**
 * CORRECTION-01 (W0.1/W0.2). `CORRELATION_QUALITY` is reported on its OWN axis,
 * SEPARATE from activity classification.
 *
 * The attempt <-> assistant-message coupling is a HEURISTIC correlation over a numerical
 * fingerprint (inputTokens | outputTokens | round(cost * 1e6)). Two distinct attempts, or
 * two distinct messages, can carry the SAME fingerprint, so a fingerprint hit is evidence
 * of a plausible correspondence and NEVER an authoritative activity attribution.
 *
 *   AUTHORITATIVE       usage record carries an explicit `assistantMessageId` naming
 *                       exactly one message, and no other attempt claims that message.
 *                       Only this quality may attribute activity authoritatively.
 *   HEURISTIC_UNIQUE    the fingerprint matches exactly one candidate on BOTH sides.
 *   HEURISTIC_AMBIGUOUS the fingerprint collides on at least one side (two attempts share
 *                       it, or two messages share it). The match is recorded as ambiguous
 *                       and the attempt is charged to `unknown`; ambiguity never acquires
 *                       an authoritative attribution.
 *   UNMATCHED           no candidate carries the fingerprint.
 */
export const CORRELATION_QUALITIES = [
	"AUTHORITATIVE",
	"HEURISTIC_UNIQUE",
	"HEURISTIC_AMBIGUOUS",
	"UNMATCHED",
] as const

export type CorrelationQuality = (typeof CORRELATION_QUALITIES)[number]

/**
 * CORRECTION-01 (W0.2). The six reporting categories that keep correlation quality
 * separate from activity classification.
 *
 * `matchedButUnknownActivity` and `matchedGenuinelyMixed` are SUB-COUNTS of the correlated
 * attempts (AUTHORITATIVE + HEURISTIC_UNIQUE). They are not additional attempts, so the
 * four correlation-quality counts still conserve the physical attempt total.
 */
export const CORRELATION_OUTCOMES = [
	"authoritativeMatch",
	"uniqueHeuristicMatch",
	"ambiguous",
	"unmatched",
	"matchedButUnknownActivity",
	"matchedGenuinelyMixed",
] as const

export type CorrelationOutcome = (typeof CORRELATION_OUTCOMES)[number]

/**
 * Tool-name -> activity mapping. A DECLARED HEURISTIC over recorded tool names, not an
 * inference: `run_commands` maps to `COMMAND_EXECUTION_PROXY` because a recorded command
 * call is evidence of execution, not of verification. The mapping is reported verbatim in
 * `methodology.toolActivityMap`.
 */
export const TOOL_ACTIVITY_MAP: Readonly<Record<string, AttemptActivity>> = {
	read_files: "discovery",
	read_file: "discovery",
	search_files: "discovery",
	search_codebase: "discovery",
	list_files: "discovery",
	grep: "discovery",
	ls: "discovery",
	fetch_web_content: "discovery",
	skills: "discovery",
	use_skill: "discovery",
	editor: "implementation",
	write_to_file: "implementation",
	replace_in_file: "implementation",
	apply_patch: "implementation",
	run_commands: "COMMAND_EXECUTION_PROXY",
	execute_command: "COMMAND_EXECUTION_PROXY",
	task_work_ledger: "governance",
	ask_question: "governance",
	plan_mode_respond: "governance",
	act_mode_respond: "governance",
	submit_and_exit: "delivery",
	attempt_completion: "delivery",
}

/**
 * CORRECTION-01 (W0.4). A THRESHOLD over inter-attempt gaps.
 *
 * A gap between consecutive attempt timestamps is not measured non-inference duration: it
 * mixes tool execution, operator latency, harness waiting and retry backoff, and no
 * captured surface attributes it. The field names say `interAttemptGap` so a threshold
 * count is never read as a measured non-inference duration.
 */
export const INTER_ATTEMPT_GAP_THRESHOLD_MS = 60_000

// ---------------------------------------------------------------------------
// Captured payload shapes (only the fields actually consumed)
// ---------------------------------------------------------------------------

export interface ClineUsage {
	inputTokens?: number | null
	outputTokens?: number | null
	cacheReadTokens?: number | null
	cacheWriteTokens?: number | null
	reasoningTokenCount?: number | null
	totalCost?: number | null
}

export interface UsageRecord {
	observedAt: string
	providerId: string
	modelId: string
	sessionId: string
	modelRequestId: string
	iteration: number | null
	clineUsage: ClineUsage | null
	usageScope: string | null
	rawUsageScope: string | null
	observedAttemptCount: number | null
	/**
	 * CORRECTION-01 (W0.1). An OPTIONAL first-class message identity. When a writer records
	 * it, the correlation is AUTHORITATIVE. The historical capture does not record it, which
	 * is why every historical correlation is heuristic.
	 */
	assistantMessageId: string | null
}

export interface MessageMetrics {
	inputTokens?: number
	outputTokens?: number
	cacheReadTokens?: number
	cacheWriteTokens?: number
	cost?: number
}

export interface CapturedMessage {
	id?: string
	role: string
	ts?: number
	metrics?: MessageMetrics | null
	content?: unknown
}

export interface SessionMeta {
	sessionId?: string
	status?: string
	exit_code?: number | null
	provider?: string
	model?: string
	started_at?: string
	metadata?: {
		totalCost?: number
		tokensIn?: number
		tokensOut?: number
		cacheReads?: number
		cacheWrites?: number
	}
}

export interface WorkLedgerSnapshot {
	/**
	 * CORRECTION-01 (W0.5). `quantum.roundsUsed` counts rounds charged inside the CURRENT
	 * quantum. The kernel RESETS it to 0 in the transition that emits `yield_to_parent`
	 * (`apps/vscode/src/sdk/task-work-ledger/session-host.ts`), so it is NOT a cumulative
	 * session total and it must never be summed across sessions and presented as
	 * "cumulative charged rounds".
	 */
	quantum?: { roundsUsed?: number; roundLimit?: number }
	allocationTracking?: boolean
	allocationHistoryComplete?: boolean
	terminalReason?: string | null
	completionPolicy?: string
	items?: unknown[]
	activeItemId?: string | null
	lastTransitionId?: string | null
	/** CORRECTION-01 (W0.6): the ledger's own terminal disposition, kept as its own axis. */
	status?: { kind?: string; disposition?: string; reason?: string } | null
	revision?: number
	/** CORRECTION-01 (W0.5): persisted allocation counters, when the writer recorded them. */
	allocation?: { expiries?: number | null; renewals?: number | null; coverage?: string } | null
}

/** Only the prompt-side identity fields are consumed; payload bodies are never read. */
export interface PromptCaptureSummary {
	correlation?: {
		sessionId?: string
		modelRequestId?: string
		iteration?: number
		providerId?: string
		modelId?: string
	}
	attempt?: number
	timestamp?: string
}

// ---------------------------------------------------------------------------
// Report shape
// ---------------------------------------------------------------------------

export interface UnavailableMetric {
	metric: string
	reason: string
}

export interface ActivitySlice {
	attempts: number
	costUsd: number
	inputTokens: number
	outputTokens: number
	cacheReadTokens: number
}

/** CORRECTION-01 (W0.1/W0.2): correlation quality, reported on its OWN axis. */
export interface CorrelationQualityReport {
	counts: Record<CorrelationQuality, number>
	/** Always equals `attempts.physical`; the four qualities partition the attempts. */
	total: number
	conserved: boolean
	/**
	 * Attempts that carried NO usage quantities, so no fingerprint could be computed at all.
	 * They are counted under `UNMATCHED` AND disclosed here: "we could not compare" is never
	 * silently reported as "we compared and it did not match".
	 */
	fingerprintUnavailable: number
	notes: string[]
}

/** CORRECTION-01 (W0.2): the six required outcomes, kept separate from quality. */
export interface CorrelationOutcomeReport {
	counts: Record<CorrelationOutcome, number>
	notes: string[]
}

/** CORRECTION-01 (W0.7): usage-quantity completeness. Missing is never observed zero. */
export interface UsageCompleteness {
	records: number
	withClineUsage: number
	missingClineUsage: number
	missingInputTokens: number
	missingOutputTokens: number
	missingCost: number
	missingCacheReadTokens: number
	/** True only when EVERY analysed attempt carried every quantity the totals consume. */
	complete: boolean
	notes: string[]
}

export interface SessionEconomics {
	sessionId: string
	providerId: string | null
	modelId: string | null
	attempts: {
		physical: number
		logical: number
		retryAttempts: number
		maxAttemptsPerLogicalRequest: number
		/** Recorded attempt ordinal sum: a cross-check, never an attempt count. */
		observedAttemptCountSum: number
		/** Attempts charged exactly once into the activity partition. */
		charged: number
		/** `charged === physical`; a violation is a measurement defect, not a rounding. */
		conserved: boolean
	}
	tokens: {
		inputTokens: number
		outputTokens: number
		cacheReadTokens: number
		cacheWriteTokens: number
		reasoningTokens: number
		billableInputExclCache: number
		billableTotal: number
		/** The sums cover OBSERVED quantities only; see `usageCompleteness`. */
		observedOnly: true
	}
	cost: {
		estimatedUsd: number | null
		actualUsd: null
		basis: string
		/** True when at least one attempt's cost was absent and therefore excluded. */
		partial: boolean
		attemptsWithObservedCost: number
		/** Explicitly NOT cost per cumulative charged round; see `twl`. */
		costPerCurrentQuantumRound: number | null
	}
	wallTime: {
		firstAttemptAt: string | null
		lastAttemptAt: string | null
		attemptSpanMs: number | null
		/**
		 * CORRECTION-01 (W0.4). A THRESHOLD SUM over inter-attempt gaps. It is NOT measured
		 * non-inference duration: it mixes tool execution, operator latency, harness waiting
		 * and retry backoff, and nothing in the capture attributes it.
		 */
		interAttemptGapAboveThresholdMs: number
		interAttemptGapThresholdMs: number
		interAttemptGapShare: number | null
		semantics: string
	}
	twl: {
		/** Rounds charged in the CURRENT quantum only. Resets to 0 on quantum expiry. */
		currentQuantumRoundsUsed: number | null
		currentQuantumRoundLimit: number | null
		roundsRemainingInCurrentQuantum: number | null
		quantumSemantics: string
		/** CORRECTION-01 (W0.5): not recoverable from the persisted snapshot -> null. */
		cumulativeChargedRounds: null
		renewalsObservable: false
		expiries: number | null
		renewals: number | null
		allocationCoverage: string | null
		allocationTracking: boolean | null
		allocationHistoryComplete: boolean | null
		itemCount: number | null
	}
	interventions: {
		operator: number
		system: number
		resume: number
	}
	/**
	 * CORRECTION-01 (W0.6). Execution status, exit code, ledger disposition and the verified
	 * engineering outcome are INDEPENDENT axes. `exitCodeZero` never implies success: a
	 * cancelled session that exited 0 is `execution:cancelled`, not `completed`.
	 */
	outcome: {
		executionStatus: string | null
		exitCode: number | null
		exitCodeZero: boolean
		ledgerDisposition: string | null
		ledgerReason: string | null
		verifiedEngineeringOutcome: "VERIFIED_SUCCESS" | "NOT_VERIFIED" | "UNKNOWN"
		/** Composite label with explicit precedence; never upgrades the exit code to success. */
		terminalDisposition: string
		successBasis: string
	}
	/**
	 * Subset overlay (CORRECTION-01 W0.8): cost of retry attempts. Already INSIDE the
	 * `recovery` slice; it is never added on top of the partition.
	 */
	retryCostUsd: number
	activity: Record<AttemptActivity, ActivitySlice>
	correlation: CorrelationQualityReport
	correlationOutcomes: CorrelationOutcomeReport
	usageCompleteness: UsageCompleteness
	unavailable: UnavailableMetric[]
}

export interface EconomicsReport {
	schemaVersion: 2
	generatedAt: string
	clineDataDir: string
	/**
	 * CORRECTION-01 (W0.7). Input counts are RECONCILED and rejected records are disclosed.
	 * `usageRecordFilesSeen === usageRecordsParsed + usageRecordsRejected` and
	 * `usageRecordsParsed === usageRecordsAnalysed + usageRecordsOutsideSelection`.
	 */
	inputs: {
		usageRecordFilesSeen: number
		usageRecordsParsed: number
		usageRecordsRejected: number
		usageRecordsAnalysed: number
		usageRecordsOutsideSelection: number
		reconciliation: {
			reconciles: boolean
			statements: string[]
		}
		sessionsDiscovered: number
		sessionsAnalysed: number
		/** Sessions in the selection whose message capture is absent. */
		sessionsMissingMessages: number
		/** Sessions in the selection whose work-ledger snapshot is absent. */
		sessionsMissingLedger: number
		promptCaptures: number
		workLedgers: number
	}
	selection: string
	totals: {
		physicalAttempts: number
		logicalRequests: number
		retryAttempts: number
		costEstimatedUsd: number | null
		/** False when at least one analysed attempt had no observed cost. */
		costComplete: boolean
		actualCostAvailable: false
		inputTokens: number
		outputTokens: number
		cacheReadTokens: number
		reasoningTokens: number
		/**
		 * CORRECTION-01 (W0.5). The SUM of per-session CURRENT-quantum counters. It is NOT a
		 * cumulative charged-round total (the counter resets on each quantum expiry), and it
		 * carries no cost meaning.
		 */
		currentQuantumRoundsUsedSum: number | null
		/** Not recoverable from the persisted snapshots; reported as unavailable, not zero. */
		cumulativeChargedRounds: null
	}
	activityTotals: Record<AttemptActivity, ActivitySlice>
	correlationTotals: CorrelationQualityReport
	correlationOutcomeTotals: CorrelationOutcomeReport
	usageCompleteness: UsageCompleteness
	crossCheck: {
		sessionCostSumUsd: number
		activityCostSumUsd: number
		/** Cost conservation over OBSERVED costs only (missing costs are excluded, counted). */
		conserved: boolean
		attemptsConserved: boolean
		cacheReadIsSubsetOfInput: boolean
		notes: string[]
	}
	sessions: SessionEconomics[]
	unavailableGlobally: UnavailableMetric[]
	methodology: {
		correlation: string
		correlationQuality: string
		classificationModel: string
		commandExecutionProxy: string
		interAttemptGap: string
		quantumRounds: string
		outcomeAxes: string
		missingness: string
		doubleCountingControls: string[]
		toolActivityMap: Readonly<Record<string, AttemptActivity>>
	}
}

// ---------------------------------------------------------------------------
// Loading (fail-soft: a missing or malformed source becomes an explicit reason)
// ---------------------------------------------------------------------------

async function readJson<T>(file: string): Promise<T | null> {
	try {
		return JSON.parse(await readFile(file, "utf8")) as T
	} catch {
		return null
	}
}

async function listDir(dir: string): Promise<string[]> {
	try {
		return await readdir(dir)
	} catch {
		return []
	}
}

function num(v: unknown): number {
	return typeof v === "number" && Number.isFinite(v) ? v : 0
}

function numOrNull(v: unknown): number | null {
	return typeof v === "number" && Number.isFinite(v) ? v : null
}

export async function loadUsageRecords(clineDataDir: string): Promise<{
	records: UsageRecord[]
	seen: number
	rejected: number
}> {
	const dir = path.join(clineDataDir, "usage-observability")
	const files = (await listDir(dir)).filter((f) => f.endsWith(".usage-observability.json"))
	const records: UsageRecord[] = []
	let rejected = 0
	for (const file of files) {
		const raw = await readJson<Record<string, unknown>>(path.join(dir, file))
		if (!raw) {
			rejected += 1
			continue
		}
		const sessionId = typeof raw.sessionId === "string" ? raw.sessionId : null
		const modelRequestId = typeof raw.modelRequestId === "string" ? raw.modelRequestId : null
		const observedAt = typeof raw.observedAt === "string" ? raw.observedAt : null
		if (!sessionId || !modelRequestId || !observedAt) {
			// Identity is authoritative or absent; it is never synthesised from the filename.
			rejected += 1
			continue
		}
		records.push({
			observedAt,
			providerId: typeof raw.providerId === "string" ? raw.providerId : "unknown",
			modelId: typeof raw.modelId === "string" ? raw.modelId : "unknown",
			sessionId,
			modelRequestId,
			iteration: numOrNull(raw.iteration),
			clineUsage: (raw.clineUsage as ClineUsage | null) ?? null,
			usageScope: typeof raw.usageScope === "string" ? raw.usageScope : null,
			rawUsageScope: typeof raw.rawUsageScope === "string" ? raw.rawUsageScope : null,
			observedAttemptCount: numOrNull(raw.observedAttemptCount),
			// CORRECTION-01 (W0.1): a writer may record the message identity; the historical
			// capture does not, which is why every historical correlation is heuristic.
			assistantMessageId: typeof raw.assistantMessageId === "string" ? raw.assistantMessageId : null,
		})
	}
	return { records, seen: files.length, rejected }
}

/** Tool names recorded in an assistant message's `tool_use` blocks. */
export function toolNamesOf(message: CapturedMessage): string[] {
	const content = message.content
	if (!Array.isArray(content)) {
		return []
	}
	const names: string[] = []
	for (const block of content) {
		if (!block || typeof block !== "object") {
			continue
		}
		const b = block as { type?: unknown; name?: unknown }
		if (b.type === "tool_use" && typeof b.name === "string") {
			names.push(b.name)
		}
	}
	return names
}

/**
 * CORRECTION-01 (W0.1). HEURISTIC numerical fingerprint for attempt <-> message
 * correlation.
 *
 * `usage-observability.clineUsage.{inputTokens,outputTokens,totalCost}` and
 * `messages[].metrics.{inputTokens,outputTokens,cost}` are recorded from the same numbers,
 * so an equal triple is evidence of a PLAUSIBLE correspondence. It is not an identity: two
 * distinct attempts (or two distinct messages) can produce the same triple, which is why
 * collisions are detected on BOTH sides and reported as ambiguous. Chronology is never used
 * to invent a coupling.
 */
export function attemptFingerprintKey(input: number, output: number, cost: number): string {
	return `${input}|${output}|${Math.round(cost * 1e6)}`
}

/** Kept as an alias so existing callers keep compiling; the semantics above apply. */
export const attemptIdentityKey = attemptFingerprintKey

export function messageFingerprintKey(metrics: MessageMetrics): string | null {
	const input = numOrNull(metrics.inputTokens)
	const output = numOrNull(metrics.outputTokens)
	const cost = numOrNull(metrics.cost)
	if (input === null || output === null || cost === null) {
		return null
	}
	return attemptFingerprintKey(input, output, cost)
}

export interface AttemptFingerprint {
	/** Numerical fingerprint, or null when the attempt carried no usable quantities. */
	key: string | null
	/** Optional authoritative message identity, when the writer recorded one. */
	assistantMessageId: string | null
}

export interface CorrelationResolution {
	quality: CorrelationQuality
	/** Index into the message array, only when the correlation actually matched. */
	messageIndex: number | null
	/** Audit note: why this quality was assigned. */
	reason: string
}

/**
 * CORRECTION-01 (W0.1). Correlate each attempt to at most one assistant message.
 *
 * Ambiguity is detected on BOTH sides:
 *   - the ATTEMPT side, when two attempts carry the same fingerprint (so the fingerprint
 *     cannot discriminate between them);
 *   - the MESSAGE side, when two messages carry the same fingerprint.
 *
 * An ambiguous attempt never receives a message index, so it can never acquire an
 * authoritative activity attribution. Every attempt receives exactly one resolution, so the
 * correlation axis conserves the attempt total.
 */
export function correlateAttempts(params: {
	attempts: AttemptFingerprint[]
	messages: CapturedMessage[]
}): CorrelationResolution[] {
	const { attempts, messages } = params

	const messageIndexByKey = new Map<string, number[]>()
	const messageIndexById = new Map<string, number[]>()
	messages.forEach((message, index) => {
		if (message.role !== "assistant") {
			return
		}
		if (typeof message.id === "string" && message.id.length > 0) {
			const byId = messageIndexById.get(message.id)
			if (byId) {
				byId.push(index)
			} else {
				messageIndexById.set(message.id, [index])
			}
		}
		if (!message.metrics) {
			return
		}
		const key = messageFingerprintKey(message.metrics)
		if (!key) {
			return
		}
		const bucket = messageIndexByKey.get(key)
		if (bucket) {
			bucket.push(index)
		} else {
			messageIndexByKey.set(key, [index])
		}
	})

	// ATTEMPT-side multiplicity: a fingerprint carried by several attempts cannot
	// discriminate between them, so none of them may be called unique.
	const attemptKeyCounts = new Map<string, number>()
	const attemptIdCounts = new Map<string, number>()
	for (const attempt of attempts) {
		if (attempt.key !== null) {
			attemptKeyCounts.set(attempt.key, (attemptKeyCounts.get(attempt.key) ?? 0) + 1)
		}
		if (attempt.assistantMessageId !== null) {
			attemptIdCounts.set(attempt.assistantMessageId, (attemptIdCounts.get(attempt.assistantMessageId) ?? 0) + 1)
		}
	}

	const claimed = new Set<number>()
	const resolutions: CorrelationResolution[] = []

	for (const attempt of attempts) {
		const id = attempt.assistantMessageId
		if (id !== null) {
			const byId = messageIndexById.get(id) ?? []
			if ((attemptIdCounts.get(id) ?? 0) === 1 && byId.length === 1) {
				const index = byId[0]
				if (claimed.has(index)) {
					resolutions.push({
						quality: "HEURISTIC_AMBIGUOUS",
						messageIndex: null,
						reason: "authoritative id names a message already claimed by another attempt",
					})
				} else {
					claimed.add(index)
					resolutions.push({
						quality: "AUTHORITATIVE",
						messageIndex: index,
						reason: "usage record carries an assistantMessageId naming exactly one unclaimed message",
					})
				}
				continue
			}
			// An explicit id that cannot be authoritative falls through to the heuristic
			// path; `explicitIdFailed` preserves why the authoritative route failed.
		}

		const explicitIdFailed = id !== null
		if (attempt.key === null) {
			resolutions.push({
				quality: "UNMATCHED",
				messageIndex: null,
				reason: explicitIdFailed
					? "no authoritative message and no usage quantities, so no fingerprint exists"
					: "no usage quantities, so no fingerprint exists",
			})
			continue
		}

		const candidates = messageIndexByKey.get(attempt.key) ?? []
		const attemptCollision = (attemptKeyCounts.get(attempt.key) ?? 0) > 1
		const messageCollision = candidates.length > 1

		if (candidates.length === 0) {
			resolutions.push({
				quality: "UNMATCHED",
				messageIndex: null,
				reason: explicitIdFailed
					? "no authoritative message and no message carries this fingerprint"
					: "no message carries this fingerprint",
			})
			continue
		}

		if (attemptCollision || messageCollision) {
			resolutions.push({
				quality: "HEURISTIC_AMBIGUOUS",
				messageIndex: null,
				reason: [
					attemptCollision ? `${attemptKeyCounts.get(attempt.key)} attempts share the fingerprint` : null,
					messageCollision ? `${candidates.length} messages share the fingerprint` : null,
				]
					.filter((part): part is string => part !== null)
					.join("; "),
			})
			continue
		}

		const index = candidates[0]
		if (claimed.has(index)) {
			resolutions.push({
				quality: "HEURISTIC_AMBIGUOUS",
				messageIndex: null,
				reason: "the single fingerprint candidate was already claimed by another attempt",
			})
			continue
		}
		claimed.add(index)
		resolutions.push({
			quality: "HEURISTIC_UNIQUE",
			messageIndex: index,
			reason: explicitIdFailed
				? "the explicit id could not be authoritative; the fingerprint is unique on both sides"
				: "the fingerprint is unique on both sides",
		})
	}

	return resolutions
}

/** Dominant activity of a tool-name set; ties and unknowns stay explicit. */
export function classifyToolNames(names: string[]): AttemptActivity {
	const counts = new Map<AttemptActivity, number>()
	for (const name of names) {
		const activity = TOOL_ACTIVITY_MAP[name] ?? "unknown"
		counts.set(activity, (counts.get(activity) ?? 0) + 1)
	}
	if (counts.size === 0) {
		return "unknown"
	}
	const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1])
	if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) {
		return "mixed"
	}
	return ranked[0][0]
}

function emptyActivityRecord(): Record<AttemptActivity, ActivitySlice> {
	const record = {} as Record<AttemptActivity, ActivitySlice>
	for (const activity of ATTEMPT_ACTIVITIES) {
		record[activity] = { attempts: 0, costUsd: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 }
	}
	return record
}

function round8(v: number): number {
	return Math.round(v * 1e8) / 1e8
}

const UNAVAILABLE_COST_ACTUAL: UnavailableMetric = {
	metric: "cost.actualUsd",
	reason:
		"no invoiced provider bill is present in any captured surface; clineUsage.totalCost is a catalog-priced estimate",
}

const UNAVAILABLE_FIRST_DECISIVE_EVIDENCE: UnavailableMetric = {
	metric: "timeToFirstDecisiveEvidence",
	reason:
		"no persisted marker records when evidence became decisive; deriving it from message order would invent a causal identity",
}

const UNAVAILABLE_LAST_ACCEPTED_VERIFICATION: UnavailableMetric = {
	metric: "timeToLastAcceptedVerification",
	reason:
		"verification acceptance lives in work-ledger item state, not in a per-session timestamped stream",
}

const UNAVAILABLE_POST_VERIFICATION_TAIL: UnavailableMetric = {
	metric: "postVerificationExecutionTail",
	reason: "requires timeToLastAcceptedVerification, which the captured surfaces do not timestamp per session",
}

const UNAVAILABLE_RENEWALS: UnavailableMetric = {
	metric: "twl.cumulativeChargedRounds",
	reason:
		"the persisted work-ledger snapshot records `quantum.roundsUsed` for the CURRENT quantum only, and the kernel resets that counter to 0 on every quantum expiry (see apps/vscode/src/sdk/task-work-ledger/session-host.ts), so no persisted surface carries a cumulative charged-round total; per-ITEM `renewalCount` / `expiryCount` / `yieldCount` ARE persisted, but they are item-scoped and are never added up as a session round total",
}

const UNAVAILABLE_RENEWAL_TIMELINE: UnavailableMetric = {
	metric: "twl.renewalEventTimeline",
	reason:
		"renewals and expiries are persisted as PER-ITEM aggregated counters, not as a timestamped event stream, so a renewal cannot be placed in time relative to the attempts around it",
}

const UNAVAILABLE_QUANTUM_OWNER: UnavailableMetric = {
	metric: "twl.roundsChargedToOwner",
	reason:
		"the snapshot carries the quantum counter but not which item was charged for each round, so rounds cannot be attributed to an obligation offline",
}

const UNAVAILABLE_COMMAND_OUTCOME: UnavailableMetric = {
	metric: "commandTerminalOutcome",
	reason:
		"command text and tool results ARE persisted in the session messages and join to their tool_use EXACTLY by tool_use_id, but they are not joined to the CHARGED attempt: that join is the heuristic fingerprint correlation. The result envelope also carries `is_error` rather than a uniform process exit code, so `COMMAND_EXECUTION_PROXY` states that a command ran and nothing about whether it verified anything",
}

const UNAVAILABLE_VERIFIED_OUTCOME: UnavailableMetric = {
	metric: "outcome.verifiedEngineeringOutcome",
	reason:
		"no captured surface records a verification verdict joined to the session; a zero exit code is a process status, not an engineering verdict, so success is not claimed",
}

const UNAVAILABLE_WAITING_SPLIT: UnavailableMetric = {
	metric: "wallTime.interAttemptGapComposition",
	reason:
		"inter-attempt gaps mix tool execution, operator latency, harness waiting and retry backoff; captured surfaces do not attribute gap time to any of them",
}

/**
 * Analyse one session's already-loaded records.
 *
 * CORRECTION-01 (W0). Three axes are reported SEPARATELY and are never collapsed into one
 * another:
 *   1. CORRELATION QUALITY — how each attempt was joined to an assistant message (the join
 *      is heuristic over a numerical fingerprint unless the record carries a message id);
 *   2. ACTIVITY CLASSIFICATION — what the joined message's recorded tool names imply;
 *   3. OUTCOME AXES — execution status, exit code, ledger disposition and the verified
 *      engineering outcome, each preserved independently.
 *
 * Every attempt is charged exactly once to exactly one activity (so attempts and observed
 * cost conserve). Retry attempts are charged to `recovery` and their cost is additionally
 * reported as `retryCostUsd`, an explicit SUBSET overlay that is never added on top. An
 * attempt whose correlation is ambiguous is charged to `unknown`: ambiguity never buys an
 * authoritative activity attribution.
 */
export function analyseSession(params: {
	sessionId: string
	records: UsageRecord[]
	messages: CapturedMessage[]
	ledger: WorkLedgerSnapshot | null
	meta: SessionMeta | null
}): SessionEconomics {
	const { sessionId, records, messages, ledger, meta } = params
	const unavailable: UnavailableMetric[] = [
		UNAVAILABLE_COST_ACTUAL,
		UNAVAILABLE_FIRST_DECISIVE_EVIDENCE,
		UNAVAILABLE_LAST_ACCEPTED_VERIFICATION,
		UNAVAILABLE_POST_VERIFICATION_TAIL,
		UNAVAILABLE_RENEWALS,
		UNAVAILABLE_QUANTUM_OWNER,
		UNAVAILABLE_COMMAND_OUTCOME,
		UNAVAILABLE_VERIFIED_OUTCOME,
		UNAVAILABLE_WAITING_SPLIT,
	]

	const ordered = [...records].sort(
		(a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt) || (a.iteration ?? 0) - (b.iteration ?? 0),
	)

	// --- CORRECTION-01 (W0.1): correlation of each attempt to a message --------
	const fingerprints: AttemptFingerprint[] = ordered.map((record) => {
		const usage = record.clineUsage
		const input = usage ? numOrNull(usage.inputTokens) : null
		const output = usage ? numOrNull(usage.outputTokens) : null
		const cost = usage ? numOrNull(usage.totalCost) : null
		const key =
			input === null || output === null || cost === null ? null : attemptFingerprintKey(input, output, cost)
		return { key, assistantMessageId: record.assistantMessageId }
	})
	const resolutions = correlateAttempts({ attempts: fingerprints, messages })

	// --- CORRECTION-01 (W0.7): usage-quantity completeness -------------------
	const usageCompleteness: UsageCompleteness = {
		records: ordered.length,
		withClineUsage: 0,
		missingClineUsage: 0,
		missingInputTokens: 0,
		missingOutputTokens: 0,
		missingCost: 0,
		missingCacheReadTokens: 0,
		complete: true,
		notes: [
			"a quantity absent from the captured record is COUNTED as missing and EXCLUDED from every sum; it is never coerced to an observed zero",
			"the token and cost sums are therefore sums over OBSERVED quantities only, and `cost.partial` says whether any attempt was excluded",
		],
	}
	const attemptQuantities = ordered.map((record) => {
		const usage = record.clineUsage
		if (!usage) {
			usageCompleteness.missingClineUsage += 1
			usageCompleteness.missingInputTokens += 1
			usageCompleteness.missingOutputTokens += 1
			usageCompleteness.missingCost += 1
			usageCompleteness.missingCacheReadTokens += 1
			return {
				input: null as number | null,
				output: null as number | null,
				cacheRead: null as number | null,
				cacheWrite: null as number | null,
				reasoning: null as number | null,
				cost: null as number | null,
			}
		}
		usageCompleteness.withClineUsage += 1
		const input = numOrNull(usage.inputTokens)
		const output = numOrNull(usage.outputTokens)
		const cacheRead = numOrNull(usage.cacheReadTokens)
		const cacheWrite = numOrNull(usage.cacheWriteTokens)
		const reasoning = numOrNull(usage.reasoningTokenCount)
		const cost = numOrNull(usage.totalCost)
		if (input === null) usageCompleteness.missingInputTokens += 1
		if (output === null) usageCompleteness.missingOutputTokens += 1
		if (cost === null) usageCompleteness.missingCost += 1
		if (cacheRead === null) usageCompleteness.missingCacheReadTokens += 1
		return { input, output, cacheRead, cacheWrite, reasoning, cost }
	})
	usageCompleteness.complete =
		usageCompleteness.missingClineUsage === 0 &&
		usageCompleteness.missingInputTokens === 0 &&
		usageCompleteness.missingOutputTokens === 0 &&
		usageCompleteness.missingCost === 0 &&
		usageCompleteness.missingCacheReadTokens === 0

	const attemptsPerLogical = new Map<string, number>()
	for (const record of ordered) {
		attemptsPerLogical.set(record.modelRequestId, (attemptsPerLogical.get(record.modelRequestId) ?? 0) + 1)
	}
	const logicalOrderSeen = new Map<string, number>()

	const correlationCounts: Record<CorrelationQuality, number> = {
		AUTHORITATIVE: 0,
		HEURISTIC_UNIQUE: 0,
		HEURISTIC_AMBIGUOUS: 0,
		UNMATCHED: 0,
	}
	const outcomeCounts: Record<CorrelationOutcome, number> = {
		authoritativeMatch: 0,
		uniqueHeuristicMatch: 0,
		ambiguous: 0,
		unmatched: 0,
		matchedButUnknownActivity: 0,
		matchedGenuinelyMixed: 0,
	}
	let fingerprintUnavailable = 0
	let totalCost = 0
	let inputTokens = 0
	let outputTokens = 0
	let cacheReadTokens = 0
	let cacheWriteTokens = 0
	let reasoningTokens = 0
	let observedAttemptCountSum = 0
	let retryAttempts = 0
	let retryCost = 0
	let attemptsWithObservedCost = 0
	let chargedAttempts = 0
	const activity = emptyActivityRecord()

	for (const [index, record] of ordered.entries()) {
		const quantities = attemptQuantities[index]
		const resolution = resolutions[index]

		// OBSERVED quantities only (CORRECTION-01 W0.7). A missing quantity contributes
		// nothing to a sum and is counted in `usageCompleteness`; it is never read as an
		// observed zero.
		const attemptInput = quantities.input ?? 0
		const attemptOutput = quantities.output ?? 0
		const attemptCacheRead = quantities.cacheRead ?? 0
		const attemptCacheWrite = quantities.cacheWrite ?? 0
		const attemptReasoning = quantities.reasoning ?? 0
		const attemptCost = quantities.cost

		inputTokens += attemptInput
		outputTokens += attemptOutput
		cacheReadTokens += attemptCacheRead
		cacheWriteTokens += attemptCacheWrite
		reasoningTokens += attemptReasoning
		if (attemptCost !== null) {
			totalCost += attemptCost
			attemptsWithObservedCost += 1
		}
		observedAttemptCountSum += record.observedAttemptCount ?? 0

		if (fingerprints[index].key === null) {
			// No fingerprint could be computed at all: "we could not compare" is disclosed
			// separately from "we compared and it did not match".
			fingerprintUnavailable += 1
		}
		correlationCounts[resolution.quality] += 1
		if (resolution.quality === "AUTHORITATIVE") {
			outcomeCounts.authoritativeMatch += 1
		} else if (resolution.quality === "HEURISTIC_UNIQUE") {
			outcomeCounts.uniqueHeuristicMatch += 1
		} else if (resolution.quality === "HEURISTIC_AMBIGUOUS") {
			outcomeCounts.ambiguous += 1
		} else {
			outcomeCounts.unmatched += 1
		}

		const ordinal = (logicalOrderSeen.get(record.modelRequestId) ?? 0) + 1
		logicalOrderSeen.set(record.modelRequestId, ordinal)
		const isRetry = ordinal > 1
		if (isRetry) {
			retryAttempts += 1
			retryCost += attemptCost ?? 0
		}

		// Activity classification is DERIVED ONLY from a correlated message. An ambiguous or
		// unmatched correlation keeps the attempt in `unknown`: it must not acquire an
		// activity attribution it did not earn.
		const messageIndex = resolution.messageIndex
		const correlated = messageIndex !== null
		const toolClass: AttemptActivity = correlated
			? classifyToolNames(toolNamesOf(messages[messageIndex]))
			: "unknown"
		if (correlated) {
			if (toolClass === "unknown") {
				outcomeCounts.matchedButUnknownActivity += 1
			}
			if (toolClass === "mixed") {
				outcomeCounts.matchedGenuinelyMixed += 1
			}
		}
		const activityClass: AttemptActivity = isRetry ? "recovery" : correlated ? toolClass : "unknown"

		const slice = activity[activityClass]
		slice.attempts += 1
		slice.costUsd += attemptCost ?? 0
		slice.inputTokens += attemptInput
		slice.outputTokens += attemptOutput
		slice.cacheReadTokens += attemptCacheRead
		chargedAttempts += 1
	}

	for (const activityKey of ATTEMPT_ACTIVITIES) {
		activity[activityKey].costUsd = round8(activity[activityKey].costUsd)
	}

	// CORRECTION-01 (W0.4): the attempt-to-attempt span, plus a THRESHOLD SUM over
	// inter-attempt gaps. This is not measured non-inference duration: a gap mixes tool
	// execution, operator latency, harness waiting and retry backoff, and nothing in the
	// capture attributes it.
	const first = ordered[0]?.observedAt ?? null
	const last = ordered[ordered.length - 1]?.observedAt ?? null
	let spanMs: number | null = null
	let gapMs = 0
	if (first && last) {
		spanMs = Math.max(0, Date.parse(last) - Date.parse(first))
		for (let i = 1; i < ordered.length; i += 1) {
			const gap = Date.parse(ordered[i].observedAt) - Date.parse(ordered[i - 1].observedAt)
			if (gap >= INTER_ATTEMPT_GAP_THRESHOLD_MS) {
				gapMs += gap
			}
		}
	}

	// Operator / system interventions: text-bearing user messages after the first one.
	let operatorInterventions = 0
	let systemInterventions = 0
	let resumeInterventions = 0
	messages.forEach((message, index) => {
		if (message.role !== "user" || index === 0 || !Array.isArray(message.content)) {
			return
		}
		const textBlocks = (message.content as Array<{ type?: unknown; text?: unknown }>).filter(
			(block) => block?.type === "text" && typeof block.text === "string",
		)
		if (textBlocks.length === 0) {
			return
		}
		const text = textBlocks.map((block) => String(block.text)).join("\n")
		if (text.includes("[TASK RESUMPTION]")) {
			resumeInterventions += 1
		} else if (text.includes("[SYSTEM]") || text.includes("TWL ACTIVE OBJECTIVE")) {
			systemInterventions += 1
		} else {
			operatorInterventions += 1
		}
	})

	// --- CORRECTION-01 (W0.5): quantum semantics, stated before any round is reported ---
	const currentQuantumRoundsUsed = numOrNull(ledger?.quantum?.roundsUsed)
	const currentQuantumRoundLimit = numOrNull(ledger?.quantum?.roundLimit)
	const roundsRemainingInCurrentQuantum =
		currentQuantumRoundsUsed !== null &&
		currentQuantumRoundLimit !== null &&
		currentQuantumRoundLimit >= currentQuantumRoundsUsed
			? currentQuantumRoundLimit - currentQuantumRoundsUsed
			: null
	const QUANTUM_SEMANTICS =
		"`quantum.roundsUsed` counts rounds charged inside the CURRENT quantum. The kernel resets it to 0 in the transition that emits `yield_to_parent` (apps/vscode/src/sdk/task-work-ledger/session-host.ts), so it is NOT a cumulative session total and is never reported as one."

	const observedCostAvailable = attemptsWithObservedCost > 0
	const costEstimated = observedCostAvailable ? round8(totalCost) : null
	const costPerCurrentQuantumRound =
		costEstimated !== null && currentQuantumRoundsUsed !== null && currentQuantumRoundsUsed > 0
			? round8(costEstimated / currentQuantumRoundsUsed)
			: null

	// --- CORRECTION-01 (W0.6): four INDEPENDENT outcome axes -------------------
	const executionStatus = meta?.status ?? null
	const exitCode = numOrNull(meta?.exit_code)
	const exitCodeZero = exitCode === 0
	const ledgerDisposition = ledger?.status?.disposition ?? ledger?.terminalReason ?? null
	const ledgerReason = ledger?.status?.reason ?? null

	// A verified engineering outcome requires an explicit verification verdict joined to the
	// session. A zero exit code is a PROCESS status: it is never promoted to engineering
	// success, so a cancelled session that exited 0 stays cancelled and unverified.
	const verifiedEngineeringOutcome: "VERIFIED_SUCCESS" | "NOT_VERIFIED" | "UNKNOWN" = "UNKNOWN"

	// Composite label with EXPLICIT precedence. Execution status is authoritative about what
	// the process did; the exit code is only reported, never interpreted as success.
	let terminalDisposition = "unknown"
	if (executionStatus !== null && executionStatus.length > 0) {
		terminalDisposition = `execution:${executionStatus}`
	} else if (ledgerDisposition !== null && ledgerDisposition.length > 0) {
		terminalDisposition = `ledger:${ledgerDisposition}`
	} else if (exitCode !== null) {
		terminalDisposition = `exit:${exitCode}-unverified`
	}

	return {
		sessionId,
		providerId: records[0]?.providerId ?? meta?.provider ?? null,
		modelId: records[0]?.modelId ?? meta?.model ?? null,
		attempts: {
			physical: records.length,
			logical: attemptsPerLogical.size,
			retryAttempts,
			maxAttemptsPerLogicalRequest: Math.max(0, ...attemptsPerLogical.values()),
			observedAttemptCountSum,
			charged: chargedAttempts,
			conserved: chargedAttempts === records.length,
		},
		tokens: {
			inputTokens,
			outputTokens,
			cacheReadTokens,
			cacheWriteTokens,
			reasoningTokens,
			billableInputExclCache: Math.max(0, inputTokens - cacheReadTokens),
			billableTotal: Math.max(0, inputTokens - cacheReadTokens) + outputTokens,
			observedOnly: true,
		},
		cost: {
			estimatedUsd: costEstimated,
			actualUsd: null,
			basis: "sum(clineUsage.totalCost) over OBSERVED costs — catalog-priced estimate, not an invoiced amount",
			partial: attemptsWithObservedCost !== records.length,
			attemptsWithObservedCost,
			costPerCurrentQuantumRound,
		},
		wallTime: {
			firstAttemptAt: first,
			lastAttemptAt: last,
			attemptSpanMs: spanMs,
			interAttemptGapAboveThresholdMs: gapMs,
			interAttemptGapThresholdMs: INTER_ATTEMPT_GAP_THRESHOLD_MS,
			interAttemptGapShare: spanMs && spanMs > 0 ? Math.round((gapMs / spanMs) * 1e4) / 1e4 : null,
			semantics:
				"threshold sum over gaps between consecutive attempt timestamps; NOT measured non-inference duration, and not attributed to tool execution, operator latency, harness waiting or retry backoff",
		},
		twl: {
			currentQuantumRoundsUsed,
			currentQuantumRoundLimit,
			roundsRemainingInCurrentQuantum,
			quantumSemantics: QUANTUM_SEMANTICS,
			cumulativeChargedRounds: null,
			renewalsObservable: false,
			expiries: numOrNull(ledger?.allocation?.expiries),
			renewals: numOrNull(ledger?.allocation?.renewals),
			allocationCoverage: ledger?.allocation?.coverage ?? null,
			allocationTracking: ledger?.allocationTracking ?? null,
			allocationHistoryComplete: ledger?.allocationHistoryComplete ?? null,
			itemCount: Array.isArray(ledger?.items) ? ledger.items.length : null,
		},
		interventions: {
			operator: operatorInterventions,
			system: systemInterventions,
			resume: resumeInterventions,
		},
		outcome: {
			executionStatus,
			exitCode,
			exitCodeZero,
			ledgerDisposition,
			ledgerReason,
			verifiedEngineeringOutcome,
			terminalDisposition,
			successBasis:
				"no verification verdict is joined to the captured session, so a zero exit code is reported as `exitCodeZero` and never as engineering success",
		},
		retryCostUsd: round8(retryCost),
		activity,
		correlation: {
			counts: correlationCounts,
			total: records.length,
			conserved:
				correlationCounts.AUTHORITATIVE +
					correlationCounts.HEURISTIC_UNIQUE +
					correlationCounts.HEURISTIC_AMBIGUOUS +
					correlationCounts.UNMATCHED ===
				records.length,
			fingerprintUnavailable,
			notes: [
				"the metric is correlation QUALITY, not identity: a numerical fingerprint hit is a heuristic correspondence",
				"ambiguity is detected on BOTH sides (two attempts sharing a fingerprint, or two messages sharing one) and an ambiguous attempt is never attributed",
				`${fingerprintUnavailable} attempt(s) carried no usable quantities, so no fingerprint could be compared at all`,
			],
		},
		correlationOutcomes: {
			counts: outcomeCounts,
			notes: [
				"matchedButUnknownActivity and matchedGenuinelyMixed are SUB-COUNTS of the correlated attempts, not additional attempts",
				"retryCostUsd remains a subset overlay of the recovery slice and is never added on top of the partition",
			],
		},
		usageCompleteness,
		unavailable,
	}
}

// ---------------------------------------------------------------------------
// Report assembly
// ---------------------------------------------------------------------------

export interface AnalyzeOptions {
	clineDataDir: string
	/** Maximum number of sessions to analyse. */
	limit?: number
	/** Optional explicit session selection; when omitted the top-N by cost are chosen. */
	sessionIds?: string[]
	now?: Date
}

function addSlice(target: ActivitySlice, source: ActivitySlice): void {
	target.attempts += source.attempts
	target.costUsd = round8(target.costUsd + source.costUsd)
	target.inputTokens += source.inputTokens
	target.outputTokens += source.outputTokens
	target.cacheReadTokens += source.cacheReadTokens
}

export async function analyzeFactoryEconomics(options: AnalyzeOptions): Promise<EconomicsReport> {
	const { clineDataDir } = options
	const limit = options.limit ?? 12

	const usage = await loadUsageRecords(clineDataDir)
	const sessionsDir = path.join(clineDataDir, "sessions")
	const sessionsEntries = await listDir(sessionsDir)
	const sessionDirs = new Set(sessionsEntries.filter((entry) => !entry.includes(".")))
	const ledgerFiles = sessionsEntries.filter((entry) => entry.endsWith(".work-ledger.json"))
	const promptCaptureFiles = (await listDir(path.join(clineDataDir, "provider-request-captures"))).filter((f) =>
		f.endsWith(".provider-request.json"),
	)

	const bySid = new Map<string, UsageRecord[]>()
	for (const record of usage.records) {
		const bucket = bySid.get(record.sessionId)
		if (bucket) {
			bucket.push(record)
		} else {
			bySid.set(record.sessionId, [record])
		}
	}

	// Candidate sessions are those with captured provider usage; cost is the selection
	// key so expensive/non-convergent executions are not filtered out. A record whose cost
	// is absent contributes nothing to the selection key and is counted downstream as
	// missing, never read as an observed zero.
	const candidates = [...bySid.keys()].map((sessionId) => {
		const records = bySid.get(sessionId) ?? []
		const cost = records.reduce((sum, record) => sum + (numOrNull(record.clineUsage?.totalCost) ?? 0), 0)
		return { sessionId, cost }
	})
	candidates.sort((a, b) => b.cost - a.cost)

	let selected: string[]
	if (options.sessionIds && options.sessionIds.length > 0) {
		selected = options.sessionIds.filter((id) => bySid.has(id)).slice(0, limit)
	} else {
		selected = candidates.slice(0, limit).map((candidate) => candidate.sessionId)
	}

	const sessions: SessionEconomics[] = []
	let sessionsMissingMessages = 0
	let sessionsMissingLedger = 0
	for (const sessionId of selected) {
		const records = bySid.get(sessionId) ?? []
		const messagesRaw = await readJson<{ messages?: CapturedMessage[] }>(
			path.join(sessionsDir, sessionId, `${sessionId}.messages.json`),
		)
		const messages = Array.isArray(messagesRaw?.messages) ? messagesRaw.messages : []
		const ledger = await readJson<WorkLedgerSnapshot>(path.join(sessionsDir, `${sessionId}.work-ledger.json`))
		const meta = await readJson<SessionMeta>(path.join(sessionsDir, sessionId, `${sessionId}.json`))
		if (!Array.isArray(messagesRaw?.messages)) {
			sessionsMissingMessages += 1
		}
		if (ledger === null) {
			sessionsMissingLedger += 1
		}
		sessions.push(analyseSession({ sessionId, records, messages, ledger, meta }))
	}

	// CORRECTION-01 (W0.7): input counts reconcile explicitly.
	const usageRecordsAnalysed = selected.reduce((sum, id) => sum + (bySid.get(id)?.length ?? 0), 0)
	const usageRecordsOutsideSelection = usage.records.length - usageRecordsAnalysed
	const reconciliation = {
		reconciles:
			usage.seen === usage.records.length + usage.rejected &&
			usage.records.length === usageRecordsAnalysed + usageRecordsOutsideSelection,
		statements: [
			`files seen ${usage.seen} = parsed ${usage.records.length} + rejected ${usage.rejected}`,
			`parsed ${usage.records.length} = analysed ${usageRecordsAnalysed} + outside selection ${usageRecordsOutsideSelection}`,
			`${usage.rejected} record(s) were REJECTED (identity could not be established) and are disclosed rather than silently dropped`,
			`${sessionsMissingMessages} selected session(s) had no message capture and ${sessionsMissingLedger} had no work-ledger snapshot`,
		],
	}

	const activityTotals = emptyActivityRecord()
	for (const session of sessions) {
		for (const activityKey of ATTEMPT_ACTIVITIES) {
			addSlice(activityTotals[activityKey], session.activity[activityKey])
		}
	}

	const sessionCostSum = round8(sessions.reduce((sum, session) => sum + (session.cost.estimatedUsd ?? 0), 0))
	const activityCostSum = round8(
		ATTEMPT_ACTIVITIES.reduce((sum, activityKey) => sum + activityTotals[activityKey].costUsd, 0),
	)
	const cacheSubset = sessions.every((session) => session.tokens.cacheReadTokens <= session.tokens.inputTokens)
	const physicalAttempts = sessions.reduce((sum, s) => sum + s.attempts.physical, 0)
	const chargedAttempts = sessions.reduce((sum, s) => sum + s.attempts.charged, 0)
	const currentQuantumRoundsUsedSum = sessions.some((s) => s.twl.currentQuantumRoundsUsed !== null)
		? sessions.reduce((sum, s) => sum + (s.twl.currentQuantumRoundsUsed ?? 0), 0)
		: null

	// Correlation, outcomes and missingness are aggregated on their OWN axes.
	const correlationTotals: CorrelationQualityReport = {
		counts: { AUTHORITATIVE: 0, HEURISTIC_UNIQUE: 0, HEURISTIC_AMBIGUOUS: 0, UNMATCHED: 0 },
		total: 0,
		conserved: true,
		fingerprintUnavailable: 0,
		notes: [
			"correlation quality is aggregated separately from activity classification and from the outcome axes",
			"an ambiguous or unmatched correlation never contributes to an activity attribution",
		],
	}
	const correlationOutcomeTotals: CorrelationOutcomeReport = {
		counts: {
			authoritativeMatch: 0,
			uniqueHeuristicMatch: 0,
			ambiguous: 0,
			unmatched: 0,
			matchedButUnknownActivity: 0,
			matchedGenuinelyMixed: 0,
		},
		notes: [
			"matchedButUnknownActivity and matchedGenuinelyMixed are SUB-COUNTS of correlated attempts, never additional attempts",
		],
	}
	const usageCompletenessTotals: UsageCompleteness = {
		records: 0,
		withClineUsage: 0,
		missingClineUsage: 0,
		missingInputTokens: 0,
		missingOutputTokens: 0,
		missingCost: 0,
		missingCacheReadTokens: 0,
		complete: true,
		notes: ["missing quantities are counted and excluded from every sum; they are never observed zeros"],
	}
	for (const session of sessions) {
		for (const quality of CORRELATION_QUALITIES) {
			correlationTotals.counts[quality] += session.correlation.counts[quality]
		}
		correlationTotals.fingerprintUnavailable += session.correlation.fingerprintUnavailable
		for (const outcome of CORRELATION_OUTCOMES) {
			correlationOutcomeTotals.counts[outcome] += session.correlationOutcomes.counts[outcome]
		}
		usageCompletenessTotals.records += session.usageCompleteness.records
		usageCompletenessTotals.withClineUsage += session.usageCompleteness.withClineUsage
		usageCompletenessTotals.missingClineUsage += session.usageCompleteness.missingClineUsage
		usageCompletenessTotals.missingInputTokens += session.usageCompleteness.missingInputTokens
		usageCompletenessTotals.missingOutputTokens += session.usageCompleteness.missingOutputTokens
		usageCompletenessTotals.missingCost += session.usageCompleteness.missingCost
		usageCompletenessTotals.missingCacheReadTokens += session.usageCompleteness.missingCacheReadTokens
	}
	correlationTotals.total =
		correlationTotals.counts.AUTHORITATIVE +
		correlationTotals.counts.HEURISTIC_UNIQUE +
		correlationTotals.counts.HEURISTIC_AMBIGUOUS +
		correlationTotals.counts.UNMATCHED
	correlationTotals.conserved = correlationTotals.total === physicalAttempts
	usageCompletenessTotals.complete = sessions.every((session) => session.usageCompleteness.complete)

	return {
		schemaVersion: 2,
		generatedAt: (options.now ?? new Date()).toISOString(),
		clineDataDir,
		inputs: {
			usageRecordFilesSeen: usage.seen,
			usageRecordsParsed: usage.records.length,
			usageRecordsRejected: usage.rejected,
			usageRecordsAnalysed,
			usageRecordsOutsideSelection,
			reconciliation,
			sessionsDiscovered: sessionDirs.size,
			sessionsAnalysed: sessions.length,
			sessionsMissingMessages,
			sessionsMissingLedger,
			promptCaptures: promptCaptureFiles.length,
			workLedgers: ledgerFiles.length,
		},
		selection:
			options.sessionIds && options.sessionIds.length > 0
				? "explicit sessionIds"
				: `top ${limit} sessions by estimated cost (expensive/non-convergent executions are not excluded)`,
		totals: {
			physicalAttempts,
			logicalRequests: sessions.reduce((sum, s) => sum + s.attempts.logical, 0),
			retryAttempts: sessions.reduce((sum, s) => sum + s.attempts.retryAttempts, 0),
			costEstimatedUsd: usageCompletenessTotals.withClineUsage > 0 ? sessionCostSum : null,
			costComplete: usageCompletenessTotals.missingCost === 0,
			actualCostAvailable: false,
			inputTokens: sessions.reduce((sum, s) => sum + s.tokens.inputTokens, 0),
			outputTokens: sessions.reduce((sum, s) => sum + s.tokens.outputTokens, 0),
			cacheReadTokens: sessions.reduce((sum, s) => sum + s.tokens.cacheReadTokens, 0),
			reasoningTokens: sessions.reduce((sum, s) => sum + s.tokens.reasoningTokens, 0),
			currentQuantumRoundsUsedSum,
			cumulativeChargedRounds: null,
		},
		activityTotals,
		correlationTotals,
		correlationOutcomeTotals,
		usageCompleteness: usageCompletenessTotals,
		crossCheck: {
			sessionCostSumUsd: sessionCostSum,
			activityCostSumUsd: activityCostSum,
			conserved: Math.abs(sessionCostSum - activityCostSum) < 1e-6,
			attemptsConserved: chargedAttempts === physicalAttempts,
			cacheReadIsSubsetOfInput: cacheSubset,
			notes: [
				"physical attempts are counted from usage-observability records, NOT from summed observedAttemptCount (which would double count)",
				`every attempt is charged exactly once (charged ${chargedAttempts} of ${physicalAttempts})`,
				"cost conservation holds over OBSERVED costs only: an attempt whose cost is absent is excluded from BOTH sides and counted as missing, never balanced with a zero",
				"cacheReadTokens is a priced subcategory of prompt tokens and is never added to input tokens",
				"retryCostUsd is a subset overlay of the recovery slice, not an additional charge",
				"reasoning tokens are a subcategory of completion tokens and are never added to output tokens",
			],
		},
		sessions,
		unavailableGlobally: [
			UNAVAILABLE_COST_ACTUAL,
			UNAVAILABLE_FIRST_DECISIVE_EVIDENCE,
			UNAVAILABLE_LAST_ACCEPTED_VERIFICATION,
			UNAVAILABLE_POST_VERIFICATION_TAIL,
			UNAVAILABLE_RENEWALS,
			UNAVAILABLE_QUANTUM_OWNER,
			UNAVAILABLE_COMMAND_OUTCOME,
			UNAVAILABLE_VERIFIED_OUTCOME,
			UNAVAILABLE_WAITING_SPLIT,
		],
		methodology: {
			correlation:
				"attempt<->assistant-message coupling is a HEURISTIC correlation over the numerical fingerprint inputTokens|outputTokens|round(cost*1e6); chronology never invents a coupling, and only an explicit assistantMessageId can make it authoritative",
			correlationQuality:
				"correlation QUALITY (authoritative / unique heuristic / ambiguous / unmatched) is reported on an axis separate from activity classification; ambiguity is detected on BOTH sides and an ambiguous attempt is never attributed",
			classificationModel:
				"deterministic tool-name mapping over recorded tool_use blocks, dominant category, ties -> mixed, no match -> unknown; no LLM in the path",
			commandExecutionProxy:
				"`COMMAND_EXECUTION_PROXY` is a PROXY for command execution, not evidence of verification: a recorded command call proves a command ran, and nothing in the capture says whether it verified anything",
			interAttemptGap:
				"`interAttemptGapAboveThresholdMs` is a THRESHOLD sum over consecutive attempt timestamps; it is not measured non-inference duration and is not attributed to tool execution, operator latency, harness waiting or retry backoff",
			quantumRounds:
				"`quantum.roundsUsed` is the CURRENT quantum's counter and resets to 0 on quantum expiry, so no cumulative charged-round total is reported; `cumulativeChargedRounds` is unavailable rather than zero",
			outcomeAxes:
				"execution status, exit code, ledger disposition and verified engineering outcome are independent axes; a zero exit code is never promoted to engineering success",
			missingness:
				"a usage quantity absent from the capture is counted as missing and excluded from every sum; it is never coerced to an observed zero",
			doubleCountingControls: [
				"one charge per usage-observability record",
				"one charge per logical request per physical attempt ordinal",
				"activity partition is exclusive and exhaustive over attempts",
				"token subcategories are reported as subsets, never summed into headline totals",
			],
			toolActivityMap: TOOL_ACTIVITY_MAP,
		},
	}
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function defaultClineDataDir(): string {
	return (
		process.env.CLINE_DIR
			? path.join(process.env.CLINE_DIR, "data")
			: path.join(homedir(), ".vscodium-clinemm4", "cline-data")
	)
}

export function renderSummary(report: EconomicsReport): string {
	const money = (v: number | null) => (v === null ? "unavailable" : `$${v.toFixed(6)}`)
	const lines: string[] = []
	lines.push(`Factory economics baseline (CORRECTION-01 semantics) — ${report.generatedAt}`)
	lines.push(`source: ${report.clineDataDir}`)
	lines.push(
		`inputs: ${report.inputs.usageRecordsParsed}/${report.inputs.usageRecordFilesSeen} usage records ` +
			`(rejected ${report.inputs.usageRecordsRejected}, analysed ${report.inputs.usageRecordsAnalysed}, ` +
			`outside selection ${report.inputs.usageRecordsOutsideSelection}, reconciles=${report.inputs.reconciliation.reconciles})`,
	)
	lines.push(
		`inputs: ${report.inputs.sessionsAnalysed}/${report.inputs.sessionsDiscovered} sessions, ` +
			`${report.inputs.workLedgers} work ledgers, ${report.inputs.promptCaptures} prompt captures, ` +
			`missing messages ${report.inputs.sessionsMissingMessages}, missing ledgers ${report.inputs.sessionsMissingLedger}`,
	)
	lines.push(
		`totals: attempts=${report.totals.physicalAttempts} logical=${report.totals.logicalRequests} ` +
			`retries=${report.totals.retryAttempts} ` +
			`currentQuantumRounds=${report.totals.currentQuantumRoundsUsedSum ?? "unavailable"} ` +
			`cumulativeChargedRounds=unavailable ` +
			`cost(est)=${money(report.totals.costEstimatedUsd)} costComplete=${report.totals.costComplete} cost(actual)=unavailable`,
	)
	lines.push(
		`tokens (observed only): input=${report.totals.inputTokens} output=${report.totals.outputTokens} ` +
			`cacheRead=${report.totals.cacheReadTokens} reasoning=${report.totals.reasoningTokens}`,
	)
	lines.push(
		`missingness: missingClineUsage=${report.usageCompleteness.missingClineUsage} ` +
			`missingCost=${report.usageCompleteness.missingCost} ` +
			`missingInput=${report.usageCompleteness.missingInputTokens} complete=${report.usageCompleteness.complete}`,
	)
	lines.push(
		`correlation quality: authoritative=${report.correlationTotals.counts.AUTHORITATIVE} ` +
			`heuristicUnique=${report.correlationTotals.counts.HEURISTIC_UNIQUE} ` +
			`ambiguous=${report.correlationTotals.counts.HEURISTIC_AMBIGUOUS} ` +
			`unmatched=${report.correlationTotals.counts.UNMATCHED} ` +
			`conserved=${report.correlationTotals.conserved}`,
	)
	lines.push(
		`correlation outcomes: matchedUnknownActivity=${report.correlationOutcomeTotals.counts.matchedButUnknownActivity} ` +
			`matchedGenuinelyMixed=${report.correlationOutcomeTotals.counts.matchedGenuinelyMixed}`,
	)
	lines.push(
		`cross-check: costConserved=${report.crossCheck.conserved} attemptsConserved=${report.crossCheck.attemptsConserved} ` +
			`cacheReadSubsetOfInput=${report.crossCheck.cacheReadIsSubsetOfInput}`,
	)
	lines.push("")
	lines.push("activity (COMMAND_EXECUTION_PROXY is a proxy for command execution, NOT verification)")
	lines.push("activity                 attempts      cost(est)   share")
	for (const activity of ATTEMPT_ACTIVITIES) {
		const slice = report.activityTotals[activity]
		const total = report.totals.costEstimatedUsd ?? 0
		const share = total > 0 ? slice.costUsd / total : 0
		lines.push(
			`${activity.padEnd(22)} ${String(slice.attempts).padStart(8)} ${money(slice.costUsd).padStart(14)} ` +
				`${(share * 100).toFixed(1).padStart(6)}%`,
		)
	}
	lines.push("")
	lines.push("session                     attempts log retry qRounds   cost(est)  gap%  disposition")
	for (const session of report.sessions) {
		const gap =
			session.wallTime.interAttemptGapShare === null
				? "  n/a"
				: `${(session.wallTime.interAttemptGapShare * 100).toFixed(0)}%`
		lines.push(
			`${session.sessionId.padEnd(26)} ${String(session.attempts.physical).padStart(8)} ` +
				`${String(session.attempts.logical).padStart(3)} ${String(session.attempts.retryAttempts).padStart(5)} ` +
				`${String(session.twl.currentQuantumRoundsUsed ?? "-").padStart(7)} ${money(session.cost.estimatedUsd).padStart(12)} ` +
				`${gap.padStart(5)}  ${session.outcome.terminalDisposition}`,
		)
	}
	lines.push("")
	lines.push("unavailable (declared):")
	for (const item of report.unavailableGlobally) {
		lines.push(`  - ${item.metric}: ${item.reason}`)
	}
	return lines.join("\n")
}

async function main(argv: string[]): Promise<void> {
	const args = argv.slice(2)
	const getFlag = (name: string): string | undefined => {
		const index = args.indexOf(`--${name}`)
		return index >= 0 ? args[index + 1] : undefined
	}
	const clineDataDir = getFlag("cline-data") ?? defaultClineDataDir()
	const limitRaw = getFlag("sessions")
	const outFile = getFlag("out")
	const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 12

	const report = await analyzeFactoryEconomics({
		clineDataDir,
		limit: Number.isFinite(limit) && limit > 0 ? limit : 12,
	})

	if (outFile) {
		await mkdir(path.dirname(outFile), { recursive: true })
		await writeFile(outFile, `${JSON.stringify(report, null, 2)}\n`, "utf8")
		process.stdout.write(`wrote ${outFile}\n`)
	}

	if (args.includes("--json")) {
		process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	} else {
		process.stdout.write(`${renderSummary(report)}\n`)
	}
}

if (import.meta.main) {
	main(process.argv).catch((error: unknown) => {
		process.stderr.write(`factory-economics failed: ${String(error)}\n`)
		process.exitCode = 1
	})
}




