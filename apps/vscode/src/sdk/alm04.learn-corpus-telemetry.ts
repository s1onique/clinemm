/**
 * ACT-CLINEMM-ALM-04-DETERMINISTIC-LEARN-TELEMETRY-AND-CORPUS-CANDIDATE-EXPORT-01
 *
 * Host-owned, deterministic, review-only Learn-mode corpus discovery telemetry.
 *
 * WHAT THIS IS: an OBSERVATION-ONLY surface. It records selected-Learn decision
 * occurrences that the host ALREADY settled, projects each into a strict safe
 * fact allowlist, compares that projection against a VERIFIED frozen corpus
 * index, partitions the occurrences into disjoint classes, and renders a
 * host-generated terminal section + a review-only candidate artifact.
 *
 * WHAT THIS IS NOT: it grants nothing, denies nothing, schedules nothing, waits
 * for nothing, dispatches nothing and never calls a model. It cannot change an
 * approval decision, an approval card, an execution outcome, a completion
 * authorization or a safety guard. Every failure path is swallowed and yields
 * only a LESS informative report — never a different decision.
 *
 * HONESTY: missing evidence is UNKNOWN, never zero. A consistent subset cannot
 * establish COMPLETE coverage. Absence from an UNVERIFIED corpus cannot imply
 * novelty. No candidate carries an expected label.
 */
import { createHash } from "node:crypto"

/** The stable heading of the host-generated terminal section. */
export const LEARN_CORPUS_SECTION_HEADING = "Learn mode (host-generated)"

/** Version of the pure classification projection. Bound to every export. */
export const LEARN_CORPUS_PROJECTION_VERSION = "alm04.learn-corpus-projection.v1" as const

/** Version of the exported candidate artifact schema. */
export const LEARN_CORPUS_EXPORT_SCHEMA_VERSION = "alm04.learn-corpus-candidates.v1" as const

// ---------------------------------------------------------------------------
// Closed vocabularies
// ---------------------------------------------------------------------------

/** Closed coverage status of the observed Learn interval. */
export type LearnCoverageStatus = "COMPLETE" | "OBSERVED_LOWER_BOUND" | "UNAVAILABLE"

/** Closed mode-exposure status. `UNKNOWN` never implies OFF and never implies zero. */
export type LearnModeExposureStatus = "OBSERVED_LEARN" | "PROVEN_OFF_ONLY" | "UNKNOWN"

/** Closed terminal classification of one observed selected-Learn occurrence. */
export type LearnCorpusClassification = "MATCH" | "NEW_FACTS" | "DIVERGENCE" | "INCOMPARABLE"

/** Closed typed observed outcome of a selected-Learn decision. */
export type LearnObservedOutcome = "execute" | "refuse" | "reformulate" | "ordinary" | "unknown"

/** Closed typed governing (ordinary/shadow) decision. */
export type LearnGoverningDecision = "allow" | "ask" | "deny" | "unknown"

/** Closed parser/analysis category of the observed subject. */
export type LearnParserCategoryToken = "structured" | "opaque" | "invalid" | "unavailable" | "unknown"

/** Closed coarse route category. */
export type LearnRouteToken = "command" | "non_command" | "unknown"

/**
 * SAFE SOURCE TOKEN GATE.
 *
 * A governing source token is exportable ONLY when it is a closed-vocabulary
 * host token: a lowercase snake_case identifier. Any free text (uppercase,
 * spaces, punctuation, parentheses, a path, a command) is NOT a token and is
 * projected to `null`, which demotes the occurrence to INCOMPARABLE rather
 * than smuggling a distinguishing fact out. This is a centralization by DATA
 * SHAPE, never a provider-specific branch and never a hash of a raw secret.
 */
const SAFE_TOKEN_RE = /^[a-z][a-z0-9_]{0,63}$/

/**
 * CLOSED INCUMBENT HOST-MODE ALLOWLIST (ACT-CLINEMM-ALM-04-C2 R2).
 *
 * Mirrors the incumbent typed vocabulary `CommandHostMode` in
 * `sdk/packages/core/src/runtime/command-policy/command-policy-types.ts`.
 * A lexical shape test is NOT privacy: a token-shaped secret
 * ("synthetic_private_token_9f3a") is a valid snake_case identifier, so the
 * data-shape rule alone admitted it. Only a CLOSED semantic enum value is a
 * safe, comparable, distinguishing host-mode fact; everything else (including
 * an unknown or token-shaped value) is projected to `null` and demotes the
 * occurrence to INCOMPARABLE rather than exporting it.
 */
const CLOSED_HOST_MODES: ReadonlySet<string> = new Set(["manual", "safe-only", "all"])

/**
 * CLOSED INCUMBENT DECISION-SOURCE ALLOWLIST (ACT-CLINEMM-ALM-04-C2 R2).
 *
 * Mirrors the incumbent typed union `CommandDecisionSource` in
 * `command-policy-types.ts`. The `SAFE_TOKEN_RE` shape gate is preserved as a
 * SECOND (defence-in-depth) condition but is no longer the only gate: a value
 * must be a member of the incumbent vocabulary. A token-shaped secret is not a
 * member and is projected to `null`.
 */
const CLOSED_DECISION_SOURCES: ReadonlySet<string> = new Set([
	"host_mode_all",
	"host_mode_all_seatbelt_required",
	"host_mode_all_opaque_authority_indeterminate",
	"host_mode_all_argv_projection_indeterminate",
	"host_mode_safe_only_rule",
	"host_mode_safe_only_fallthrough",
	"host_mode_manual",
	"host_hard_deny",
	"model_escalation",
	"execution_plan_invalid",
	"unknown_input",
	"risk_hard_floor",
	"risk_v2_structured_promotion",
	"host_workspace_path_authority",
	"host_workspace_realpath_authority",
	"host_mktemp_temp_authority_unbound",
	"host_mktemp_executable_identity_unbound",
	"host_mktemp_shell_resolution_unbound",
])

export function projectSafeSourceToken(source: string | undefined): string | null {
	if (typeof source !== "string") return null
	if (!SAFE_TOKEN_RE.test(source)) return null
	return CLOSED_DECISION_SOURCES.has(source) ? source : null
}

/** Closed incumbent host-mode gate (semantic allowlist). */
export function projectSafeHostModeToken(mode: string | undefined): string | null {
	if (typeof mode !== "string") return null
	return CLOSED_HOST_MODES.has(mode) ? mode : null
}

// ---------------------------------------------------------------------------
// Safe fact projection (STRICT ALLOWLIST)
// ---------------------------------------------------------------------------

/**
 * The strict safe projection of ONE observed selected-Learn occurrence. Only
 * typed enums and closed-vocabulary tokens live here — never a prompt, a
 * command, argv, a path, an environment value, a tool payload, an output, a
 * credential or free text.
 */
export interface LearnSafeFacts {
	readonly governingDecision: LearnGoverningDecision
	/** Closed-vocabulary source token, or `null` when the source is not safe/comparable. */
	readonly governingSource: string | null
	readonly parserCategory: LearnParserCategoryToken
	readonly route: LearnRouteToken
	/** Closed-vocabulary host-mode token, or `null` when not safe/comparable. */
	readonly hostMode: string | null
	readonly outcome: LearnObservedOutcome
}

/**
 * NORMALIZE a projection: any source/host-mode value that is NOT a closed
 * vocabulary token is projected to `null`. This is the single privacy gate —
 * it runs on the projection itself, so no exported form can carry free text
 * even when a caller hands over an unprojected value.
 */
const CLOSED_GOVERNING_DECISION: ReadonlySet<string> = new Set(["allow", "ask", "deny", "unknown"])
const CLOSED_PARSER_CATEGORY: ReadonlySet<string> = new Set(["structured", "opaque", "invalid", "unavailable", "unknown"])
const CLOSED_ROUTE: ReadonlySet<string> = new Set(["command", "non_command", "unknown"])
const CLOSED_OUTCOME: ReadonlySet<string> = new Set(["execute", "refuse", "reformulate", "ordinary", "unknown"])

function clampEnum<T extends string>(value: unknown, allowed: ReadonlySet<string>, fallback: T): T {
	return typeof value === "string" && allowed.has(value) ? (value as T) : fallback
}

export function normalizeSafeFacts(facts: LearnSafeFacts): LearnSafeFacts {
	return {
		governingDecision: clampEnum<LearnGoverningDecision>(facts.governingDecision, CLOSED_GOVERNING_DECISION, "unknown"),
		governingSource: projectSafeSourceToken(facts.governingSource ?? undefined),
		parserCategory: clampEnum<LearnParserCategoryToken>(facts.parserCategory, CLOSED_PARSER_CATEGORY, "unknown"),
		route: clampEnum<LearnRouteToken>(facts.route, CLOSED_ROUTE, "unknown"),
		hostMode: projectSafeHostModeToken(facts.hostMode ?? undefined),
		outcome: clampEnum<LearnObservedOutcome>(facts.outcome, CLOSED_OUTCOME, "unknown"),
	}
}

/** Stable canonical JSON over the safe projection (keys in fixed order). */
export function canonicalSafeFacts(facts: LearnSafeFacts): string {
	const normalized = normalizeSafeFacts(facts)
	return JSON.stringify([
		normalized.governingDecision,
		normalized.governingSource,
		normalized.parserCategory,
		normalized.route,
		normalized.hostMode,
		normalized.outcome,
	])
}

/**
 * Whether the projection is COMPLETE enough to be compared with the corpus at
 * all. A redacted/unsafe/unknown distinguishing fact makes the occurrence
 * INCOMPARABLE — it can never be promoted to a match or to novelty.
 */
export function safeFactsComparable(facts: LearnSafeFacts): boolean {
	const n = normalizeSafeFacts(facts)
	return (
		n.governingDecision !== "unknown" &&
		n.governingSource !== null &&
		// A source that is NOT a closed-vocabulary token can never be a safe
		// distinguishing fact: it is treated exactly like a redacted one.
		projectSafeSourceToken(n.governingSource) !== null &&
		n.parserCategory !== "unknown" &&
		// EVERY distinguishing fact must be established before a comparison:
		// an unknown route, a null/unestablished host mode or an unknown observed
		// outcome makes the occurrence INCOMPARABLE (never a fabricated MATCH).
		n.route !== "unknown" &&
		n.hostMode !== null &&
		n.outcome !== "unknown"
	)
}

// ---------------------------------------------------------------------------
// Frozen corpus index (READ-ONLY)
// ---------------------------------------------------------------------------

/** One comparable frozen-corpus case: source token -> frozen expected label. */
export interface LearnCorpusComparableCase {
	readonly key: string
	readonly governingSource: string
	readonly expectedLabel: "allow" | "ask" | "deny"
}

/** Status of the frozen corpus access. */
export type LearnCorpusIndexStatus = "VERIFIED" | "UNAVAILABLE" | "INCOMPATIBLE"

export interface LearnCorpusIndex {
	readonly status: LearnCorpusIndexStatus
	/** Canonical cardinality of the verified corpus, `null` when not verified. */
	readonly cardinality: number | null
	/** Verified sha256 of the frozen corpus bytes, `null` when not verified. */
	readonly sha256: string | null
	readonly schema: string | null
	readonly cases: readonly LearnCorpusComparableCase[]
	readonly reason?: string
}

/**
 * The canonical identity of the frozen 108-entry corpus this projection was
 * frozen against. A corpus whose bytes/cardinality/schema do not match this
 * identity is NOT verified and cannot establish a match or novelty.
 */
export const FROZEN_LEARN_CORPUS_IDENTITY = {
	cardinality: 108,
	schema: "aa0531.workload-occurrence-ledger.v1",
	sha256: "bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad",
} as const

const CLOSED_LABELS: ReadonlySet<string> = new Set(["allow", "ask", "deny"])

export function unavailableLearnCorpusIndex(reason: string): LearnCorpusIndex {
	return {
		status: "UNAVAILABLE",
		cardinality: null,
		sha256: null,
		schema: null,
		cases: [],
		reason,
	}
}

function incompatibleLearnCorpusIndex(reason: string, sha256: string | null): LearnCorpusIndex {
	return { status: "INCOMPATIBLE", cardinality: null, sha256, schema: null, cases: [], reason }
}

/**
 * Validate frozen-corpus bytes and derive the comparable case roster. FAIL
 * CLOSED: a malformed, partial, foreign or digest-mismatched corpus is never
 * treated as a verified corpus — and therefore never establishes a match or
 * novelty.
 */
export function verifyFrozenLearnCorpusIndex(raw: string | Buffer | undefined): LearnCorpusIndex {
	try {
		if (raw === undefined) return unavailableLearnCorpusIndex("corpus_absent")
		const bytes = typeof raw === "string" ? Buffer.from(raw, "utf8") : raw
		const sha256 = createHash("sha256").update(bytes).digest("hex")
		if (sha256 !== FROZEN_LEARN_CORPUS_IDENTITY.sha256) {
			return incompatibleLearnCorpusIndex("corpus_digest_mismatch", sha256)
		}
		const doc = JSON.parse(bytes.toString("utf8")) as { schema?: unknown; occurrences?: unknown }
		if (doc.schema !== FROZEN_LEARN_CORPUS_IDENTITY.schema) {
			return incompatibleLearnCorpusIndex("corpus_schema_mismatch", sha256)
		}
		const rows = doc.occurrences
		if (!Array.isArray(rows) || rows.length !== FROZEN_LEARN_CORPUS_IDENTITY.cardinality) {
			return incompatibleLearnCorpusIndex("corpus_cardinality_mismatch", sha256)
		}
		const cases: LearnCorpusComparableCase[] = []
		for (const row of rows as Array<Record<string, unknown>>) {
			const label = row.historical_governing_decision
			const source = row.historical_source
			if (typeof label !== "string" || !CLOSED_LABELS.has(label)) continue
			const sourceToken = projectSafeSourceToken(typeof source === "string" ? source : undefined)
			if (sourceToken === null) continue
			cases.push({
				key: typeof row.key === "string" ? row.key : "",
				governingSource: sourceToken,
				expectedLabel: label as "allow" | "ask" | "deny",
			})
		}
		cases.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
		return {
			status: "VERIFIED",
			cardinality: rows.length,
			sha256,
			schema: FROZEN_LEARN_CORPUS_IDENTITY.schema,
			cases,
		}
	} catch (err) {
		return incompatibleLearnCorpusIndex(`corpus_malformed: ${err instanceof Error ? err.message : String(err)}`, null)
	}
}

// ---------------------------------------------------------------------------
// Pure classifier (one occurrence -> one closed classification)
// ---------------------------------------------------------------------------

export type LearnComparisonBasis = "historical_label_fact_only" | "none"

export interface LearnClassificationResult {
	readonly classification: LearnCorpusClassification
	readonly reasonCode: string
	/**
	 * What the comparison is actually a comparison OF. The frozen corpus carries
	 * only a HISTORICAL governing-decision label (never an observed outcome), so
	 * a MATCH/DIVERGENCE is a FACT-ONLY historical-label relation and must never
	 * be advertised as an exact observed delivery/outcome match.
	 */
	readonly relationKind: LearnComparisonBasis
	/** The frozen expected label, when a comparable corpus case defined one. */
	readonly expectedLabel: "allow" | "ask" | "deny" | null
	/** Stable canonical safe facts JSON (never raw command/secret text). */
	readonly canonicalFacts: string
}

/**
 * PURE. Classify ONE observed selected-Learn occurrence against the frozen
 * corpus index.
 *
 *   - the corpus must be VERIFIED, otherwise nothing is comparable;
 *   - the safe projection must be COMPLETE, otherwise INCOMPARABLE;
 *   - a corpus case is found by the COMPARABLE KEY (the closed source token);
 *     no case -> NEW_FACTS;
 *   - a case with an expected label equal to the observed governing decision
 *     -> MATCH; a differing typed observed outcome -> DIVERGENCE.
 */
export function classifyLearnOccurrence(facts: LearnSafeFacts, corpus: LearnCorpusIndex): LearnClassificationResult {
	const canonical = canonicalSafeFacts(facts)
	const n = normalizeSafeFacts(facts)
	if (corpus.status !== "VERIFIED") {
		return {
			classification: "INCOMPARABLE",
			reasonCode: corpus.status === "UNAVAILABLE" ? "corpus_unavailable" : "corpus_incompatible",
			relationKind: "none",
			expectedLabel: null,
			canonicalFacts: canonical,
		}
	}
	if (!safeFactsComparable(facts)) {
		return {
			classification: "INCOMPARABLE",
			reasonCode: "projection_incomplete_or_redacted",
			relationKind: "none",
			expectedLabel: null,
			canonicalFacts: canonical,
		}
	}
	const source = n.governingSource as string
	const matching = corpus.cases.filter((c) => c.governingSource === source)
	if (matching.length === 0) {
		return {
			classification: "NEW_FACTS",
			reasonCode: "absent_from_verified_corpus",
			relationKind: "none",
			expectedLabel: null,
			canonicalFacts: canonical,
		}
	}
	// Ambiguous corpus (two rows for one source with conflicting labels) is not
	// a comparable case: never manufacture an equality.
	const labels = new Set(matching.map((c) => c.expectedLabel))
	if (labels.size > 1) {
		return {
			classification: "INCOMPARABLE",
			reasonCode: "corpus_case_ambiguous",
			relationKind: "none",
			expectedLabel: null,
			canonicalFacts: canonical,
		}
	}
	const expectedLabel = matching[0]!.expectedLabel
	if (n.governingDecision === expectedLabel) {
		return {
			classification: "MATCH",
			reasonCode: "historical_label_agrees_fact_only",
			relationKind: "historical_label_fact_only",
			expectedLabel,
			canonicalFacts: canonical,
		}
	}
	return {
		classification: "DIVERGENCE",
		reasonCode: "historical_label_differs_fact_only",
		relationKind: "historical_label_fact_only",
		expectedLabel,
		canonicalFacts: canonical,
	}
}

// ---------------------------------------------------------------------------
// Bounded capture store (OBSERVATION ONLY)
// ---------------------------------------------------------------------------

export interface LearnCorpusObservationInput {
	readonly sessionId: string
	readonly taskId?: string
	/** Stable host identity of the decision occurrence. Never derived from chronology. */
	readonly occurrenceId: string
	/** Host activation/mode generation the occurrence was settled under. */
	readonly activationGeneration: number
	/** The selected-Learn selection AT EVENT TIME (immutable per occurrence). */
	readonly learnSelected: boolean
	readonly facts: LearnSafeFacts
}

export interface StoredLearnObservation extends LearnCorpusObservationInput {
	readonly sequence: number
	readonly scope: string
}

const MAX_OBSERVATIONS = 512
const MAX_SCOPES = 256

const observations: StoredLearnObservation[] = []
const seenOccurrences = new Map<string, true>()
const modeExposureByScope = new Map<string, LearnModeExposureStatus>()
let sequenceCounter = 0

/**
 * PER-SCOPE COUNTERS (ACT-CLINEMM-ALM-04-C2 R1).
 *
 * The predecessor kept ONE process-wide {duplicates, dropped, invalid} triple
 * and copied it into EVERY scope summary, so a duplicate in task A was reported
 * as a duplicate in tasks B and C. Counters are now owner-scoped: a scope only
 * ever sees the losses that happened TO IT.
 */
interface LearnScopeCounters {
	duplicates: number
	dropped: number
	invalid: number
}
const scopeCounters = new Map<string, LearnScopeCounters>()

function countersFor(scope: string): LearnScopeCounters {
	let existing = scopeCounters.get(scope)
	if (existing === undefined) {
		existing = { duplicates: 0, dropped: 0, invalid: 0 }
		scopeCounters.set(scope, existing)
	}
	return existing
}

function bumpCounter(scope: string, key: keyof LearnScopeCounters): void {
	const counters = countersFor(scope)
	counters[key] += 1
}

/**
 * IMMUTABLE TERMINAL SNAPSHOT (ACT-CLINEMM-ALM-04-C2 R1).
 *
 * A sealed scope retains a frozen copy of its observation set and its counters
 * so that a later terminal cut, a late callback or a repeated completion can
 * never rewrite the published summary. Active per-task storage is reclaimed at
 * seal so a new task is not saturated by an old process-wide cap.
 */
interface SealedLearnScope {
	readonly observations: readonly StoredLearnObservation[]
	readonly modeExposure: LearnModeExposureStatus
	readonly counters: LearnScopeCounters
}
const sealedScopes = new Map<string, SealedLearnScope>()

function scopeOf(sessionId: string, taskId: string | undefined): string {
	// A task is the TRUSTED scope. Two tasks inside one session must never share
	// counters or observations, and a never-observed task must inherit nothing.
	// Only when no task identity is supplied does the session remain the scope
	// (back-compatible with the session-scoped incumbent telemetry). Production
	// always supplies the host-authoritative task identity (see SdkController).
	return taskId !== undefined && taskId.length > 0 ? `${sessionId}\u0000${taskId}` : sessionId
}

function occurrenceKey(scope: string, activationGeneration: number, occurrenceId: string): string {
	return `${scope}\u0000${activationGeneration}\u0000${occurrenceId}`
}

/**
 * Record ONE selected-Learn decision occurrence. Idempotent for the SAME
 * occurrence (a repeated callback, a retry of the same occurrence or a
 * duplicate replay never inflates a count). DISTINCT occurrences with EQUAL
 * facts stay distinct. Never throws: observation can never change an outcome.
 */
export function recordLearnCorpusObservation(input: LearnCorpusObservationInput): void {
	try {
		if (typeof input.sessionId !== "string" || input.sessionId.length === 0) {
			invalidRecords += 1
			return
		}
		if (typeof input.occurrenceId !== "string" || input.occurrenceId.length === 0) {
			invalidRecords += 1
			return
		}
		const scope = scopeOf(input.sessionId, input.taskId)
		// A SEALED scope is immutable: a late callback can never change the
		// published terminal summary. The late record is counted against the
		// scope's own counters (honest) and discarded.
		if (sealedScopes.has(scope)) {
			bumpCounter(scope, "dropped")
			return
		}
		const key = occurrenceKey(scope, input.activationGeneration, input.occurrenceId)
		if (seenOccurrences.has(key)) {
			bumpCounter(scope, "duplicates")
			return
		}
		if (observations.length >= MAX_OBSERVATIONS) {
			bumpCounter(scope, "dropped")
			return
		}
		if (modeExposureByScope.size >= MAX_SCOPES && !modeExposureByScope.has(scope)) {
			bumpCounter(scope, "dropped")
			return
		}
		sequenceCounter += 1
		seenOccurrences.set(key, true)
		observations.push({ ...input, facts: normalizeSafeFacts(input.facts), sequence: sequenceCounter, scope })
		// An observed SELECTED-Learn decision is positive Learn exposure.
		if (input.learnSelected && modeExposureByScope.get(scope) !== "OBSERVED_LEARN") {
			modeExposureByScope.set(scope, "OBSERVED_LEARN")
		}
	} catch {
		/* observation must never change an outcome */
	}
}

/**
 * Record the mode/lifecycle exposure fact for a scope. `PROVEN_OFF_ONLY` is an
 * explicit host assertion (it can never be inferred from the absence of
 * records). `OBSERVED_LEARN` is sticky — a later transition to OFF never
 * rewrites it.
 */
export function recordLearnModeExposure(sessionId: string, taskId: string | undefined, exposure: LearnModeExposureStatus): void {
	try {
		if (typeof sessionId !== "string" || sessionId.length === 0) return
		const scope = scopeOf(sessionId, taskId)
		const current = modeExposureByScope.get(scope) ?? "UNKNOWN"
		if (current === "OBSERVED_LEARN") return
		modeExposureByScope.set(scope, exposure)
	} catch {
		/* observation must never change an outcome */
	}
}

export function getLearnCorpusObservations(): readonly StoredLearnObservation[] {
	const out: StoredLearnObservation[] = observations.slice()
	for (const sealed of sealedScopes.values()) out.push(...sealed.observations)
	return out
}

export function getLearnModeExposure(sessionId: string, taskId?: string): LearnModeExposureStatus {
	const scope = scopeOf(sessionId, taskId)
	const sealed = sealedScopes.get(scope)
	if (sealed !== undefined) return sealed.modeExposure
	return modeExposureByScope.get(scope) ?? "UNKNOWN"
}

/** Read-only counters for the bounded store (PER-SCOPE, see R1). */
export function learnCorpusStoreCounters(
	sessionId?: string,
	taskId?: string,
): {
	readonly duplicates: number
	readonly dropped: number
	readonly invalid: number
} {
	if (typeof sessionId === "string") {
		const scope = scopeOf(sessionId, taskId)
		const sealed = sealedScopes.get(scope)
		const assigned = sealed?.counters ?? scopeCounters.get(scope)
		return {
			duplicates: assigned?.duplicates ?? 0,
			dropped: assigned?.dropped ?? 0,
			invalid: assigned?.invalid ?? 0,
		}
	}
	// Aggregate (diagnostic only): sum over every scope. NEVER used to build a
	// scope summary — a scope summary reads its OWN counters.
	let duplicates = 0
	let dropped = 0
	let invalid = 0
	for (const c of scopeCounters.values()) {
		duplicates += c.duplicates
		dropped += c.dropped
		invalid += c.invalid
	}
	return { duplicates, dropped, invalid }
}

/**
 * SEAL + RECLAIM one task scope (ACT-CLINEMM-ALM-04-C2 R1).
 *
 * A task that reaches its terminal boundary seals an IMMUTABLE snapshot of its
 * captured observations, mode exposure and counters and then releases the
 * active per-task storage (observations, dedup keys, counters) so a fresh task
 * begins with a clean bound and is not saturated by an old process-wide cap.
 * Idempotent: a second seal of an already-sealed scope is a no-op and returns
 * the SAME snapshot — a repeated terminal can never rewrite the summary.
 */
export function sealLearnCorpusTaskScope(sessionId: string, taskId: string | undefined): boolean {
	try {
		if (typeof sessionId !== "string" || sessionId.length === 0) return false
		const scope = scopeOf(sessionId, taskId)
		if (sealedScopes.has(scope)) return false
		const mine = observations.filter((o) => o.scope === scope)
		sealedScopes.set(scope, {
			observations: mine.map((o) => ({ ...o, facts: normalizeSafeFacts(o.facts) })),
			modeExposure: modeExposureByScope.get(scope) ?? "UNKNOWN",
			counters: { ...countersFor(scope) },
		})
		// RECLAIM active per-task storage.
		for (let i = observations.length - 1; i >= 0; i -= 1) {
			if (observations[i]!.scope === scope) observations.splice(i, 1)
		}
		for (const key of [...seenOccurrences.keys()]) {
			if (key.startsWith(`${scope}\u0000`)) seenOccurrences.delete(key)
		}
		modeExposureByScope.delete(scope)
		scopeCounters.delete(scope)
		return true
	} catch {
		return false
	}
}

/** Whether a scope is sealed (its terminal summary is immutable). */
export function isLearnCorpusScopeSealed(sessionId: string, taskId?: string): boolean {
	return sealedScopes.has(scopeOf(sessionId, taskId))
}

/** Test seam only: reset the bounded capture store. */
export function resetLearnCorpusTelemetryForTests(): void {
	observations.length = 0
	seenOccurrences.clear()
	modeExposureByScope.clear()
	scopeCounters.clear()
	sealedScopes.clear()
	issuedReceipts.clear()
	sequenceCounter = 0
	invalidRecords = 0
}

/** Aggregate invalid-record counter (a record with no usable identity). */
let invalidRecords = 0

// ---------------------------------------------------------------------------
// Pure deterministic reducer
// ---------------------------------------------------------------------------

export interface LearnObservationWindowFacts {
	/** The host observed the FULL applicable Learn decision interval for this task. */
	readonly intervalComplete: boolean
	/** Every ingress reserved occurrence was settled (ingress/settlement conservation). */
	readonly ingressSettlementConserved: boolean
	/** An observability gap was witnessed (an unobserved route, a skipped hook). */
	readonly observabilityGap: boolean
}

export interface LearnCorpusCandidateRow {
	readonly candidateKey: string
	readonly classification: "NEW_FACTS" | "DIVERGENCE"
	readonly facts: LearnSafeFacts
	readonly expectedLabel: "allow" | "ask" | "deny" | null
	readonly multiplicity: number
	readonly occurrenceRefs: readonly string[]
	readonly reasonCodes: readonly string[]
	readonly disposition: "REVIEW_REQUIRED"
	readonly expectedLabelAssignment: "UNASSIGNED"
}

export interface LearnCorpusDiscoverySummary {
	readonly scope: string
	readonly projectionVersion: string
	readonly coverage: LearnCoverageStatus
	readonly coverageReasons: readonly string[]
	readonly modeExposure: LearnModeExposureStatus
	readonly corpus: {
		readonly status: LearnCorpusIndexStatus
		readonly cardinality: number | null
		readonly sha256: string | null
		readonly schema: string | null
		readonly comparableCases: number
		readonly reason?: string
	}
	readonly distinctObservedDecisions: number
	readonly exactMatches: number
	readonly newFactOccurrences: number
	readonly divergentOutcomes: number
	readonly incomparable: number
	readonly duplicates: number
	readonly dropped: number
	readonly invalid: number
	readonly candidates: readonly LearnCorpusCandidateRow[]
	readonly candidateOccurrenceCount: number
	/** True when the observed counts are an honest LOWER BOUND (not an exact total). */
	readonly countsAreLowerBound: boolean
}

export interface LearnCorpusReductionInput {
	readonly sessionId: string
	readonly taskId?: string
	readonly observations: readonly StoredLearnObservation[]
	readonly modeExposure: LearnModeExposureStatus
	readonly window: LearnObservationWindowFacts | null
	readonly duplicates: number
	readonly dropped: number
	readonly invalid: number
	readonly corpus: LearnCorpusIndex
	readonly projectionVersion?: string
}

function stableCandidateKey(
	classification: "NEW_FACTS" | "DIVERGENCE",
	canonicalFacts: string,
	expectedLabel: string | null,
	corpusDigest: string | null,
): string {
	const material = JSON.stringify([classification, canonicalFacts, expectedLabel, corpusDigest])
	return createHash("sha256").update(material).digest("hex")
}

/**
 * PURE, DETERMINISTIC reduction over the observations of ONE scope.
 *
 * Every retained distinct selected-Learn occurrence receives EXACTLY ONE
 * classification, and the four classes are disjoint:
 *   exactMatches + newFactOccurrences + divergentOutcomes + incomparable
 *     === distinctObservedDecisions
 */
export function reduceLearnCorpusDiscovery(input: LearnCorpusReductionInput): LearnCorpusDiscoverySummary {
	const scoped = input.observations
		.filter((o) => o.scope === scopeOf(input.sessionId, input.taskId) && o.learnSelected)
		.slice()
		.sort((a, b) => a.sequence - b.sequence)

	let exactMatches = 0
	let newFactOccurrences = 0
	let divergentOutcomes = 0
	let incomparable = 0

	const buckets = new Map<
		string,
		{
			classification: "NEW_FACTS" | "DIVERGENCE"
			facts: LearnSafeFacts
			expectedLabel: "allow" | "ask" | "deny" | null
			reasonCodes: string[]
			refs: string[]
			count: number
		}
	>()

	for (const observation of scoped) {
		const result = classifyLearnOccurrence(observation.facts, input.corpus)
		if (result.classification === "MATCH") {
			exactMatches += 1
			continue
		}
		if (result.classification === "INCOMPARABLE") {
			incomparable += 1
			continue
		}
		if (result.classification === "NEW_FACTS") newFactOccurrences += 1
		else divergentOutcomes += 1
		const key = stableCandidateKey(result.classification, result.canonicalFacts, result.expectedLabel, input.corpus.sha256)
		const existing = buckets.get(key)
		if (existing === undefined) {
			buckets.set(key, {
				classification: result.classification,
				facts: normalizeSafeFacts(observation.facts),
				expectedLabel: result.expectedLabel,
				reasonCodes: [result.reasonCode],
				refs: [observation.occurrenceId],
				count: 1,
			})
		} else {
			existing.count += 1
			existing.refs.push(observation.occurrenceId)
		}
	}

	const candidates: LearnCorpusCandidateRow[] = [...buckets.entries()]
		.map(([candidateKey, bucket]) => ({
			candidateKey,
			classification: bucket.classification,
			facts: bucket.facts,
			expectedLabel: bucket.expectedLabel,
			multiplicity: bucket.count,
			occurrenceRefs: bucket.refs.slice(),
			reasonCodes: bucket.reasonCodes.slice(),
			disposition: "REVIEW_REQUIRED" as const,
			expectedLabelAssignment: "UNASSIGNED" as const,
		}))
		.sort((a, b) => (a.candidateKey < b.candidateKey ? -1 : a.candidateKey > b.candidateKey ? 1 : 0))

	const candidateOccurrenceCount = candidates.reduce((sum, c) => sum + c.multiplicity, 0)
	const distinctObservedDecisions = scoped.length

	// --- coverage -----------------------------------------------------------
	const coverageReasons: string[] = []
	let coverage: LearnCoverageStatus
	const lossy = input.dropped > 0 || input.invalid > 0
	if (scoped.length === 0 && input.window === null) {
		coverage = "UNAVAILABLE"
		coverageReasons.push("no_observation_window")
	} else if (
		input.window !== null &&
		input.window.intervalComplete &&
		input.window.ingressSettlementConserved &&
		!input.window.observabilityGap &&
		!lossy
	) {
		coverage = "COMPLETE"
	} else {
		coverage = "OBSERVED_LOWER_BOUND"
		if (input.window === null) coverageReasons.push("window_not_declared")
		else {
			if (!input.window.intervalComplete) coverageReasons.push("interval_incomplete")
			if (!input.window.ingressSettlementConserved) coverageReasons.push("ingress_settlement_not_conserved")
			if (input.window.observabilityGap) coverageReasons.push("observability_gap")
		}
		if (input.dropped > 0) coverageReasons.push("records_dropped")
		if (input.invalid > 0) coverageReasons.push("records_invalid")
	}

	const countsAreLowerBound = coverage !== "COMPLETE" || input.dropped > 0 || input.invalid > 0

	return {
		scope: input.sessionId,
		projectionVersion: input.projectionVersion ?? LEARN_CORPUS_PROJECTION_VERSION,
		coverage,
		coverageReasons,
		modeExposure: input.modeExposure,
		corpus: {
			status: input.corpus.status,
			cardinality: input.corpus.cardinality,
			sha256: input.corpus.sha256,
			schema: input.corpus.schema,
			comparableCases: input.corpus.cases.length,
			reason: input.corpus.reason,
		},
		distinctObservedDecisions,
		exactMatches,
		newFactOccurrences,
		divergentOutcomes,
		incomparable,
		duplicates: input.duplicates,
		dropped: input.dropped,
		invalid: input.invalid,
		candidates,
		candidateOccurrenceCount,
		countsAreLowerBound,
	}
}

/**
 * PURE. The host-terminal cut for ONE scope: reduce the captured observations,
 * read the frozen corpus (READ-ONLY, fail-closed), and render the section.
 * `exportReceipt` is the receipt of a candidate artifact ALREADY published by
 * the thin host I/O adapter; `exportFailureReason` is set when publication was
 * attempted and FAILED (so the footer never claims a file that is not there).
 * Never throws.
 */
export function cutLearnCorpusReportForSession(
	sessionId: string | undefined,
	taskId: string | undefined,
	options: {
		readonly corpus: LearnCorpusIndex
		readonly window: LearnObservationWindowFacts | null
		readonly exportReceipt?: LearnCorpusArtifactReceipt | null
		readonly exportFailureReason?: string
		readonly projectionVersion?: string
	},
): LearnCorpusTerminalReport | undefined {
	try {
		if (typeof sessionId !== "string" || sessionId.length === 0) return undefined
		// PER-SCOPE counters (R1): a scope's summary reports ONLY its own losses.
		const counters = learnCorpusStoreCounters(sessionId, taskId)
		const summary = reduceLearnCorpusDiscovery({
			sessionId,
			taskId,
			observations: getLearnCorpusObservations(),
			modeExposure: getLearnModeExposure(sessionId, taskId),
			window: options.window,
			duplicates: counters.duplicates,
			dropped: counters.dropped,
			invalid: counters.invalid,
			corpus: options.corpus,
			projectionVersion: options.projectionVersion,
		})
		// The section is attached when the task has ANY Learn exposure or ANY
		// observed selected-Learn decision, AND ALSO when the mode exposure is
		// UNKNOWN — an unknown exposure is displayed as UNKNOWN, never implied OFF
		// and never implied zero.
		return renderLearnCorpusSection(summary, options.exportReceipt ?? null, options.exportFailureReason)
	} catch {
		return undefined
	}
}

// ---------------------------------------------------------------------------
// Thin host I/O adapter (READ-ONLY corpus + confined candidate export)
// ---------------------------------------------------------------------------

let _productionCorpusPath: string | null = null

/**
 * Pin the production READ-ONLY frozen corpus path (mirrors the Elm kernel
 * path pinning at extension activation). Absent → the corpus is UNAVAILABLE and
 * nothing is ever inferred as novel or matching.
 */
export function setLearnCorpusIndexProductionPath(path: string | null): void {
	_productionCorpusPath = path
}

export function resolveLearnCorpusIndexPath(): string | null {
	return _productionCorpusPath
}

/**
 * The confined task-scoped candidate artifact directory. The caller supplies a
 * task diagnostics root; the artifact lands in `<root>/learn-corpus/`. Any
 * attempt to escape the root is refused (no arbitrary filesystem writes).
 */
function confinedArtifactFileName(sessionId: string, taskId: string | undefined): string {
	const raw = taskId !== undefined && taskId.length > 0 ? taskId : sessionId
	const cleaned = raw.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 96)
	if (cleaned === raw) return `${cleaned}.json`
	// Distinct identities that sanitize to the same prefix must NOT collide.
	const suffix = createHash("sha256").update(raw, "utf8").digest("hex").slice(0, 12)
	return `${cleaned}-${suffix}.json`
}

function pathInsideRoot(realRoot: string, candidate: string): boolean {
	return candidate === realRoot || candidate.startsWith(`${realRoot}/`)
}

/**
 * Publish the review-only candidate artifact for ONE task. Atomic publication
 * (write-then-rename) inside the confined diagnostics directory. Idempotent: a
 * repeated publication of IDENTICAL bytes returns the SAME receipt; a
 * different existing artifact is reported as a mismatch rather than
 * overwritten. Never throws — a failure is returned as an explicit reason and
 * the footer then claims no file.
 */
export async function exportLearnCorpusCandidateArtifact(input: {
	readonly rootDir: string | undefined
	readonly sessionId: string
	readonly taskId?: string
	readonly artifact: LearnCorpusCandidateArtifact
}): Promise<
	{ readonly ok: true; readonly receipt: LearnCorpusArtifactReceipt } | { readonly ok: false; readonly reason: string }
> {
	try {
		const { rootDir, sessionId, taskId } = input
		if (typeof rootDir !== "string" || rootDir.length === 0) {
			return { ok: false, reason: "no_diagnostics_root" }
		}
		if (rootDir.includes("\u0000")) return { ok: false, reason: "disallowed_path" }
		// TRUSTED SCOPED ADMISSION: the artifact must belong to the CALLER's scope.
		const artifactScope = input.artifact?.scope
		const wantedTask = taskId !== undefined && taskId.length > 0 ? taskId : null
		if (artifactScope?.sessionId !== sessionId || (artifactScope?.taskId ?? null) !== wantedTask) {
			return { ok: false, reason: "artifact_scope_mismatch" }
		}
		const bytes = serializeLearnCorpusCandidateArtifact(input.artifact)
		const sha256 = createHash("sha256").update(bytes, "utf8").digest("hex")
		const { mkdir, lstat, readFile, realpath, rm, writeFile, link } = await import("node:fs/promises")
		// CONFINEMENT: canonicalize the trusted root and refuse a symlinked
		// artifact directory or any directory that escapes the root.
		let realRoot: string
		try {
			realRoot = await realpath(rootDir)
		} catch {
			return { ok: false, reason: "root_unresolvable" }
		}
		const dir = `${realRoot}/learn-corpus`
		try {
			const st = await lstat(dir)
			if (st.isSymbolicLink() || !st.isDirectory()) {
				return { ok: false, reason: "confinement_violation" }
			}
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
				return { ok: false, reason: "confinement_unverifiable" }
			}
			await mkdir(dir, { recursive: true })
		}
		const realDir = await realpath(dir)
		if (!pathInsideRoot(realRoot, realDir)) {
			return { ok: false, reason: "confinement_violation" }
		}
		const fileName = confinedArtifactFileName(sessionId, taskId)
		const target = `${realDir}/${fileName}`
		// EXISTING TARGET: must be a REGULAR non-symlink file with EXACT same
		// bytes. A symlink target (even one pointing at an identical-byte
		// sibling) is REFUSED — no follow of an arbitrary target.
		let existed = false
		try {
			const st = await lstat(target)
			if (st.isSymbolicLink() || !st.isFile()) {
				return { ok: false, reason: "target_not_regular_file" }
			}
			existed = true
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
				return { ok: false, reason: "target_unverifiable" }
			}
		}
		if (existed) {
			try {
				const existing = await readFile(target, "utf8")
				if (existing !== bytes) return { ok: false, reason: "existing_artifact_mismatch" }
			} catch {
				return { ok: false, reason: "existing_artifact_unreadable" }
			}
		}
		// UNIQUE exclusive temp (never collides, never clobbers an existing tmp).
		const tmp = `${target}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`
		await writeFile(tmp, bytes, { encoding: "utf8", flag: "wx" })
		try {
			if (!existed) {
				// EXCLUSIVE ATOMIC NO-CLOBBER PUBLICATION: `link` fails with
				// EEXIST if the destination exists, so a competing publisher
				// can never overwrite the winning bytes. No ENOENT-then-rename
				// window and no overwrite-then-detect.
				try {
					await link(tmp, target)
				} catch (e) {
					const code = (e as NodeJS.ErrnoException).code
					if (code === "EEXIST") {
						// A competing publisher won the race. Accept ONLY an
						// exact same-bytes regular file; never overwrite.
						try {
							const st = await lstat(target)
							if (st.isSymbolicLink() || !st.isFile()) {
								return { ok: false, reason: "target_not_regular_file" }
							}
							const winner = await readFile(target, "utf8")
							if (winner !== bytes) return { ok: false, reason: "publication_race_mismatch" }
						} catch {
							return { ok: false, reason: "publication_race_unverifiable" }
						}
					} else {
						return { ok: false, reason: `publication_failed:${code ?? "unknown"}` }
					}
				}
			}
			// POST-PUBLICATION READBACK: verify the committed bytes before a receipt.
			const committed = await readFile(target, "utf8")
			if (committed !== bytes) {
				return { ok: false, reason: "postpublication_mismatch" }
			}
		} finally {
			// CLEAN ONLY OUR OWN TEMP on every path.
			try {
				await rm(tmp, { force: true })
			} catch {
				/* best effort */
			}
		}
		const receipt: LearnCorpusArtifactReceipt = {
			reference: `learn-corpus/${fileName}`,
			bytes: Buffer.byteLength(bytes, "utf8"),
			sha256,
			scopeId: wantedTask !== null ? `${sessionId}#${wantedTask}` : sessionId,
			snapshotDigest: receiptSnapshotDigest(sessionId, wantedTask, sha256),
		}
		registerIssuedReceipt(receipt)
		return { ok: true, receipt }
	} catch (err) {
		return { ok: false, reason: `export_failed: ${err instanceof Error ? err.message : String(err)}` }
	}
}

// ---------------------------------------------------------------------------
// Synchronous, cached, fail-closed corpus index for the terminal seam
// ---------------------------------------------------------------------------

let _cachedIndex: LearnCorpusIndex | null = null

/**
 * Synchronously read + verify the shipped READ-ONLY index, cached for the
 * process. This is the terminal-seam accessor (the completion publication is
 * synchronous). One bounded read; never a scan; never a write. A failure is a
 * permanent `UNAVAILABLE` — it never becomes an inferred `VERIFIED`.
 */
export function getLearnCorpusIndexSync(): LearnCorpusIndex {
	if (_cachedIndex !== null) return _cachedIndex
	try {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const { readFileSync } = require("node:fs") as typeof import("node:fs")
		const raw = readFileSync(defaultLearnCorpusIndexPath(), "utf8")
		_cachedIndex = verifyShippedLearnCorpusIndex(raw)
		return _cachedIndex
	} catch (err) {
		_cachedIndex = unavailableLearnCorpusIndex(`index_unreadable: ${err instanceof Error ? err.message : String(err)}`)
		return _cachedIndex
	}
}

/** Test seam only: clear the cached index. */
export function resetLearnCorpusIndexCacheForTests(): void {
	_cachedIndex = null
}

/**
 * READ-ONLY corpus load from the pinned path (or an explicit override). FS
 * failure → UNAVAILABLE. Never writes, never fetches, never scans.
 */
export async function loadFrozenLearnCorpusIndex(readPath?: string): Promise<LearnCorpusIndex> {
	try {
		const path = readPath ?? resolveLearnCorpusIndexPath()
		if (typeof path !== "string" || path.length === 0) return unavailableLearnCorpusIndex("corpus_path_unpinned")
		const { readFile } = await import("node:fs/promises")
		const raw = await readFile(path)
		return verifyFrozenLearnCorpusIndex(raw)
	} catch (err) {
		return unavailableLearnCorpusIndex(`corpus_unreadable: ${err instanceof Error ? err.message : String(err)}`)
	}
}

// ---------------------------------------------------------------------------
// Shipped minimal READ-ONLY index (preserves frozen input identity)
// ---------------------------------------------------------------------------

/**
 * The ONLY authenticated comparable roster derivable from the frozen 108-entry
 * corpus. Completion of the derivation over all 108 rows: exactly 3 rows carry
 * BOTH a closed label (ask) and a closed-vocabulary safe source token. Every
 * one of the other 105 rows is excluded on SOURCE SHAPE (a non-safe token such
 * as UNAVAILABLE_FROM_TRACE / COUNTERFACTUAL_SAFE_ONLY, or an absent source),
 * and the count of rows excluded for carrying a safe token with a non-closed
 * label is 0 — so no observed safe token can equal ANY omitted row.
 */
export const EXPECTED_SHIPPED_LEARN_CORPUS_CASES: readonly LearnCorpusComparableCase[] = [
	{ key: "DHP-I01", governingSource: "host_mode_all_opaque_authority_indeterminate", expectedLabel: "ask" },
	{ key: "DHP-I02", governingSource: "host_mode_all_opaque_authority_indeterminate", expectedLabel: "ask" },
	{ key: "DHP-I03", governingSource: "host_mode_all_opaque_authority_indeterminate", expectedLabel: "ask" },
]

/** Soundness of novelty: every excluded row is source-shape incomparable. */
export const FROZEN_LEARN_CORPUS_EXCLUSION_PROOF = {
	governingRowCount: 108,
	comparableRowCount: 3,
	excludedWithSafeSourceAndNonClosedLabel: 0,
} as const

function canonicalRosterKey(c: LearnCorpusComparableCase): string {
	return `${c.key}\u0000${c.governingSource}\u0000${c.expectedLabel}`
}

function authenticatedRosterMatches(cases: readonly LearnCorpusComparableCase[]): boolean {
	const expected = EXPECTED_SHIPPED_LEARN_CORPUS_CASES.map(canonicalRosterKey).slice().sort()
	const actual = cases.map(canonicalRosterKey).slice().sort()
	if (expected.length !== actual.length) return false
	for (let i = 0; i < expected.length; i += 1) {
		if (expected[i] !== actual[i]) return false
	}
	return true
}

/**
 * Verify the shipped minimal compatible index. It is NOT the corpus bytes: it
 * carries the frozen identity (schema/cardinality/digest) plus the closed
 * comparable roster derived from the frozen corpus. It is authenticated against
 * the module's trusted EXPECTED roster — a header-retained empty index, a
 * substituted key/label, a duplicate or a partial roster is INCOMPATIBLE and
 * establishes nothing. Never writes.
 */
export function verifyShippedLearnCorpusIndex(raw: string | undefined): LearnCorpusIndex {
	try {
		if (raw === undefined) return unavailableLearnCorpusIndex("index_absent")
		const doc = JSON.parse(raw) as {
			schemaVersion?: unknown
			source?: { schema?: unknown; cardinality?: unknown; sha256?: unknown }
			cases?: unknown
		}
		if (doc.schemaVersion !== "alm04.learn-corpus-index.v1") {
			return incompatibleLearnCorpusIndex("index_schema_version_mismatch", null)
		}
		const source = doc.source
		if (
			source?.schema !== FROZEN_LEARN_CORPUS_IDENTITY.schema ||
			source?.cardinality !== FROZEN_LEARN_CORPUS_IDENTITY.cardinality ||
			source?.sha256 !== FROZEN_LEARN_CORPUS_IDENTITY.sha256
		) {
			return incompatibleLearnCorpusIndex("index_frozen_identity_mismatch", null)
		}
		if (!Array.isArray(doc.cases)) {
			return incompatibleLearnCorpusIndex("index_cases_absent", null)
		}
		const cases: LearnCorpusComparableCase[] = []
		const seenKeys = new Set<string>()
		for (const row of doc.cases as Array<Record<string, unknown>>) {
			const label = row.expectedLabel
			const sourceToken = projectSafeSourceToken(typeof row.governingSource === "string" ? row.governingSource : undefined)
			const key = typeof row.key === "string" ? row.key : ""
			if (typeof label !== "string" || !CLOSED_LABELS.has(label) || sourceToken === null || key.length === 0) {
				return incompatibleLearnCorpusIndex("index_case_malformed", null)
			}
			if (seenKeys.has(key)) {
				return incompatibleLearnCorpusIndex("index_case_duplicate", null)
			}
			seenKeys.add(key)
			cases.push({
				key,
				governingSource: sourceToken,
				expectedLabel: label as "allow" | "ask" | "deny",
			})
		}
		cases.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
		if (!authenticatedRosterMatches(cases)) {
			return incompatibleLearnCorpusIndex("index_roster_unauthenticated", null)
		}
		return {
			status: "VERIFIED",
			cardinality: FROZEN_LEARN_CORPUS_IDENTITY.cardinality,
			sha256: FROZEN_LEARN_CORPUS_IDENTITY.sha256,
			schema: FROZEN_LEARN_CORPUS_IDENTITY.schema,
			cases,
		}
	} catch (err) {
		return incompatibleLearnCorpusIndex(`index_malformed: ${err instanceof Error ? err.message : String(err)}`, null)
	}
}

/** Default shipped index path (resolves beside this module). */
export function defaultLearnCorpusIndexPath(): string {
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	const url = new URL("./alm04.learn-corpus-index.json", import.meta.url)
	return decodeURIComponent(url.pathname)
}

/**
 * Load the shipped read-only index: the pinned corpus path when it is a real
 * VERIFIED corpus, otherwise the shipped minimal index. Any failure →
 * UNAVAILABLE. Never writes, never fetches, never scans unrelated disks.
 */
export async function loadLearnCorpusIndexFailClosed(pinnedPath?: string): Promise<LearnCorpusIndex> {
	try {
		if (typeof pinnedPath === "string" && pinnedPath.length > 0) {
			const fromDisk = await loadFrozenLearnCorpusIndex(pinnedPath)
			if (fromDisk.status === "VERIFIED") return fromDisk
			if (fromDisk.status === "INCOMPATIBLE") return fromDisk
		}
		const { readFile } = await import("node:fs/promises")
		const raw = await readFile(defaultLearnCorpusIndexPath(), "utf8")
		return verifyShippedLearnCorpusIndex(raw)
	} catch (err) {
		return unavailableLearnCorpusIndex(`index_unreadable: ${err instanceof Error ? err.message : String(err)}`)
	}
}

// ---------------------------------------------------------------------------
// Candidate artifact (review-only, versioned, deterministic)
// ---------------------------------------------------------------------------

export interface LearnCorpusArtifactReceipt {
	/** Task-scoped, confined relative reference of the published artifact. */
	readonly reference: string
	readonly bytes: number
	readonly sha256: string
	readonly scopeId: string
	/**
	 * ACT-CLINEMM-ALM-04-C2 R3: the writer-issued binding of this receipt to the
	 * exact sealed summary snapshot it published (scope + bytes digest +
	 * projection version). A receipt whose binding does not match the CURRENT
	 * summary is foreign/stale/forged and can never be rendered AVAILABLE.
	 */
	readonly snapshotDigest: string
}

/** The writer-issued snapshot binding for a receipt (R3). */
export function receiptSnapshotDigest(sessionId: string, taskId: string | null, sha256: string): string {
	return createHash("sha256")
		.update(JSON.stringify([sessionId, taskId, sha256, LEARN_CORPUS_PROJECTION_VERSION]), "utf8")
		.digest("hex")
}

export interface LearnCorpusCandidateArtifact {
	readonly schemaVersion: string
	readonly projectionVersion: string
	readonly scope: { readonly sessionId: string; readonly taskId: string | null }
	readonly corpus: {
		readonly status: LearnCorpusIndexStatus
		readonly cardinality: number | null
		readonly sha256: string | null
		readonly schema: string | null
	}
	readonly coverage: LearnCoverageStatus
	readonly coverageReasons: readonly string[]
	readonly modeExposure: LearnModeExposureStatus
	readonly counts: {
		readonly distinctObservedDecisions: number
		readonly exactMatches: number
		readonly newFactOccurrences: number
		readonly divergentOutcomes: number
		readonly incomparable: number
		readonly duplicates: number
		readonly dropped: number
		readonly invalid: number
		readonly candidates: number
		readonly candidateOccurrenceCount: number
		readonly lowerBound: boolean
	}
	readonly candidates: readonly LearnCorpusCandidateRow[]
}

/** PURE. Build the versioned candidate artifact from a reduction summary. */
export function buildLearnCorpusCandidateArtifact(
	summary: LearnCorpusDiscoverySummary,
	scope: { sessionId: string; taskId?: string },
): LearnCorpusCandidateArtifact {
	return {
		schemaVersion: LEARN_CORPUS_EXPORT_SCHEMA_VERSION,
		projectionVersion: summary.projectionVersion,
		scope: { sessionId: scope.sessionId, taskId: scope.taskId ?? null },
		corpus: {
			status: summary.corpus.status,
			cardinality: summary.corpus.cardinality,
			sha256: summary.corpus.sha256,
			schema: summary.corpus.schema,
		},
		coverage: summary.coverage,
		coverageReasons: summary.coverageReasons,
		modeExposure: summary.modeExposure,
		counts: {
			distinctObservedDecisions: summary.distinctObservedDecisions,
			exactMatches: summary.exactMatches,
			newFactOccurrences: summary.newFactOccurrences,
			divergentOutcomes: summary.divergentOutcomes,
			incomparable: summary.incomparable,
			duplicates: summary.duplicates,
			dropped: summary.dropped,
			invalid: summary.invalid,
			candidates: summary.candidates.length,
			candidateOccurrenceCount: summary.candidateOccurrenceCount,
			lowerBound: summary.countsAreLowerBound,
		},
		candidates: summary.candidates,
	}
}

/** PURE. Deterministic artifact bytes (stable key order, stable ordering). */
export function serializeLearnCorpusCandidateArtifact(artifact: LearnCorpusCandidateArtifact): string {
	return JSON.stringify(artifact, null, 2)
}

// ---------------------------------------------------------------------------
// Host terminal section
// ---------------------------------------------------------------------------

export interface LearnCorpusTerminalReport {
	readonly markdown: string
	readonly coverage: LearnCoverageStatus
	readonly modeExposure: LearnModeExposureStatus
	readonly sessionId: string | null
	readonly distinctObservedDecisions: number
	readonly exactMatches: number
	readonly newFactOccurrences: number
	readonly divergentOutcomes: number
	readonly incomparable: number
	readonly candidateCount: number
	readonly candidateOccurrenceCount: number
	readonly corpusStatus: LearnCorpusIndexStatus
	readonly corpusCardinality: number | null
	readonly corpusSha256: string | null
	readonly exportState: "AVAILABLE" | "NOT_ATTEMPTED" | "FAILED" | "UNAVAILABLE"
	readonly exportReference: string | null
	readonly exportBytes: number | null
	readonly exportSha256: string | null
	readonly countsAreLowerBound: boolean
}

function line(label: string, value: string): string {
	return `- ${label}: ${value}`
}

/**
 * RECEIPT ADMISSION (ACT-CLINEMM-ALM-04-C2 R3).
 *
 * A receipt is admitted ONLY when: (a) it was genuinely issued by the trusted
 * writer boundary in THIS process (registry membership), (b) its snapshot
 * binding equals the canonical binding of the CURRENT sealed summary, and
 * (c) its sha256/bytes/reference match the issued record. A fabricated,
 * foreign, stale, swapped, partial or digest-mismatched receipt is refused.
 */
const issuedReceipts = new Map<string, { sha256: string; bytes: number; reference: string }>()

function registerIssuedReceipt(receipt: LearnCorpusArtifactReceipt): void {
	issuedReceipts.set(receipt.snapshotDigest, {
		sha256: receipt.sha256,
		bytes: receipt.bytes,
		reference: receipt.reference,
	})
}

export function admitLearnCorpusArtifactReceipt(
	summary: LearnCorpusDiscoverySummary,
	receipt: LearnCorpusArtifactReceipt | null | undefined,
): boolean {
	try {
		if (!receipt || typeof receipt !== "object") return false
		if (typeof receipt.snapshotDigest !== "string" || typeof receipt.sha256 !== "string") return false
		if (typeof receipt.reference !== "string" || typeof receipt.scopeId !== "string") return false
		const issued = issuedReceipts.get(receipt.snapshotDigest)
		if (issued === undefined) return false
		if (issued.sha256 !== receipt.sha256) return false
		if (issued.bytes !== receipt.bytes) return false
		if (issued.reference !== receipt.reference) return false
		const sessionId = summary.scope
		if (receipt.scopeId !== sessionId && !receipt.scopeId.startsWith(`${sessionId}#`)) return false
		const taskId = receipt.scopeId === sessionId ? undefined : receipt.scopeId.slice(sessionId.length + 1)
		// The CURRENT sealed summary must reproduce the exact receipt bytes.
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId, taskId })
		const expected = createHash("sha256").update(serializeLearnCorpusCandidateArtifact(artifact), "utf8").digest("hex")
		if (expected !== receipt.sha256) return false
		if (receiptSnapshotDigest(sessionId, taskId ?? null, receipt.sha256) !== receipt.snapshotDigest) return false
		return true
	} catch {
		return false
	}
}

/** PURE. Render the host-generated, privacy-safe terminal section. */
export function renderLearnCorpusSection(
	summary: LearnCorpusDiscoverySummary,
	receipt: LearnCorpusArtifactReceipt | null,
	exportFailureReason?: string,
): LearnCorpusTerminalReport {
	const lines: string[] = []
	const admitted = admitLearnCorpusArtifactReceipt(summary, receipt)
	const rejectedReceipt = receipt !== null && !admitted
	const effectiveReceipt = admitted ? receipt : null
	const effectiveFailureReason = rejectedReceipt ? "receipt_not_admitted" : exportFailureReason
	const exportState: LearnCorpusTerminalReport["exportState"] = effectiveReceipt
		? "AVAILABLE"
		: effectiveFailureReason !== undefined
			? "FAILED"
			: summary.corpus.status === "UNAVAILABLE"
				? "UNAVAILABLE"
				: "NOT_ATTEMPTED"

	lines.push("---")
	lines.push(`**${LEARN_CORPUS_SECTION_HEADING}** (host-generated — not part of the model's report)`)
	lines.push(line("mode exposure", summary.modeExposure))
	lines.push(
		line(
			"coverage",
			summary.coverageReasons.length > 0 ? `${summary.coverage} (${summary.coverageReasons.join(", ")})` : summary.coverage,
		),
	)
	lines.push(
		line(
			"corpus",
			summary.corpus.status === "VERIFIED"
				? `${summary.corpus.cardinality} entries, sha256=${summary.corpus.sha256}`
				: `${summary.corpus.status}${summary.corpus.reason ? ` (${summary.corpus.reason})` : ""} — no match or novelty inferred`,
		),
	)
	lines.push(
		line(
			"comparable domain",
			`${summary.corpus.comparableCases} of ${summary.corpus.cardinality ?? "?"} frozen rows carry a closed label AND a safe closed-vocabulary source; the remaining rows are excluded/unavailable on source shape — this is a LIMITED historical-label projection, not a full-history or effective Learn-outcome relation`,
		),
	)
	lines.push(
		line(
			"distinct observed decisions",
			`${summary.distinctObservedDecisions}${summary.countsAreLowerBound ? " (lower bound)" : ""}`,
		),
	)
	lines.push(
		line(
			"classification",
			`historical-label agreement: ${summary.exactMatches} | historical-label conflict: ${summary.divergentOutcomes} | review-candidate new fact occurrences: ${summary.newFactOccurrences} | incomparable: ${summary.incomparable}`,
		),
	)
	lines.push(
		line(
			"comparison basis",
			"fact-only historical-label relation over the comparable projection (NOT an exact observed delivery/outcome match)",
		),
	)
	lines.push(line("duplicates / dropped / invalid", `${summary.duplicates} / ${summary.dropped} / ${summary.invalid}`))
	lines.push(
		line(
			"review candidates",
			`${summary.candidates.length} distinct (${summary.candidateOccurrenceCount} occurrences); corpus modifications: 0`,
		),
	)
	if (effectiveReceipt) {
		lines.push(
			line(
				"export",
				`AVAILABLE, ${effectiveReceipt.reference}, ${effectiveReceipt.bytes} bytes, sha256=${effectiveReceipt.sha256}`,
			),
		)
	} else if (exportState === "FAILED") {
		lines.push(line("export", `FAILED (${effectiveFailureReason ?? "unknown"}) — no file is available`))
	} else if (exportState === "UNAVAILABLE") {
		lines.push(line("export", "UNAVAILABLE — the frozen corpus could not be verified; no candidate file was published"))
	} else {
		lines.push(line("export", "NOT_ATTEMPTED"))
	}
	lines.push(line("expected labels", "UNASSIGNED; no automatic corpus admission"))

	return {
		markdown: lines.join("\n"),
		coverage: summary.coverage,
		modeExposure: summary.modeExposure,
		sessionId: summary.scope,
		distinctObservedDecisions: summary.distinctObservedDecisions,
		exactMatches: summary.exactMatches,
		newFactOccurrences: summary.newFactOccurrences,
		divergentOutcomes: summary.divergentOutcomes,
		incomparable: summary.incomparable,
		candidateCount: summary.candidates.length,
		candidateOccurrenceCount: summary.candidateOccurrenceCount,
		corpusStatus: summary.corpus.status,
		corpusCardinality: summary.corpus.cardinality,
		corpusSha256: summary.corpus.sha256,
		exportState,
		exportReference: receipt?.reference ?? null,
		exportBytes: receipt?.bytes ?? null,
		exportSha256: receipt?.sha256 ?? null,
		countsAreLowerBound: summary.countsAreLowerBound,
	}
}
