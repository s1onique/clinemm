/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the MANDATORY CACHE EVIDENCE in
 * the incident ZIP export.
 *
 * WHY THIS EXISTS
 * ---------------
 * The incumbent incident export (`apps/vscode/src/sdk/automatic-incident-export.ts`)
 * already guarantees a FIXED member set: every inventoried member is written
 * on every export, even when it is EMPTY, and the member's emptiness is always
 * explained by an explicit AVAILABILITY entry in `evidence-index.json`. That is
 * precisely the contract the ACT needs for cache telemetry:
 *
 *   "An archive with unavailable cache telemetry must still contain truthful
 *    cache availability metadata."
 *
 * So the cache evidence is expressed in the incumbent idiom — a fixed set of
 * members plus an explicit availability classification — rather than as a new
 * export subsystem.
 *
 * THE AVAILABILITY CLASSIFICATIONS (TEL-05 reused)
 * --------------------------------------------------
 * The ACT requires these distinctions, and they must not collapse into one
 * another:
 *
 *   CAPTURE_DISABLED     — cache capture was never armed;
 *   NO_EVENTS            — capture ran and produced no events;
 *   PROVIDER_UNAVAILABLE — the provider does not expose the quantity;
 *   LIVE_UNOBSERVABLE    — the quantity exists but is not observable live;
 *   PARTIAL              — some attempts captured, others not;
 *   AVAILABLE            — captured and available.
 *
 * A MISSING member, an EMPTY member and a ZERO-VALUED counter are therefore
 * three distinguishable states, never substitutes for one another.
 *
 * PRIVACY
 * -------
 * The cache evidence carries COUNTS, IDS, TIMESTAMPS and CLASSIFICATIONS
 * only. It never carries prompts, tool results, raw provider headers,
 * credentials or reasoning content. The per-attempt records are built from a
 * STRICT ALLOWLIST of scalar fields, exactly like the incumbent
 * `sanitizeDetail`, so an unexpected payload can never leak into the archive.
 */

import type { PreparationAttributionRecord, PreparationAttributionRetention } from "@cline/core"
import {
	aggregateSessionCacheAccounting,
	type CacheAttemptEvidence,
	type CacheAttemptIdentity,
	type CacheAvailability,
	type CostProvenance,
	computeCacheEconomics,
	type SessionCacheAccounting,
} from "@cline/shared"
import { type CacheAttemptObservation, projectCacheAttempt } from "@shared/cacheTelemetryProjection"

/**
 * The cache telemetry schema version.
 *
 * A consumer can tell the cache evidence's shape from the archive's own
 * schema version, so a later shape change is detectable rather than silent.
 */
export const CACHE_EVIDENCE_SCHEMA_VERSION = 1

/**
 * The TEL-05-style availability classification of the cache telemetry.
 *
 * These are the incumbent's classifications, reused verbatim so a reader who
 * already understands the archive's availability semantics needs no new
 * vocabulary.
 */
export type CacheEvidenceAvailability =
	| "AVAILABLE"
	| "CAPTURE_DISABLED"
	| "NO_EVENTS"
	| "PROVIDER_UNAVAILABLE"
	| "LIVE_UNOBSERVABLE"
	| "PARTIAL"

/**
 * The context/compaction boundary categories the ACT enumerates.
 *
 * These are OBSERVATIONS or CANDIDATE EXPLANATIONS, not causal claims: a
 * boundary that was observed adjacent to a cache-read reduction does not
 * establish causation.
 */
export type CacheContextBoundaryKind =
	| "COMPACTION"
	| "CONTEXT_EPOCH_CHANGE"
	| "SYSTEM_INSTRUCTION_CHANGE"
	| "TOOL_SCHEMA_CHANGE"
	| "MODEL_CHANGE"
	| "PROVIDER_CHANGE"
	| "CACHE_POLICY_CHANGE"

/**
 * ONE observed context boundary.
 *
 * A boundary is recorded ONLY when it was actually observed. An unobserved
 * boundary is never fabricated.
 */
export interface CacheContextBoundary {
	readonly kind: CacheContextBoundaryKind
	/** The boundary's timestamp, when known. */
	readonly timestamp?: number
	/** The context epoch AFTER the boundary, when known. */
	readonly contextEpoch?: string
	/**
	 * Whether the boundary's relation to a cache-read change was VERIFIED
	 * (a local request change), PROVIDER-CONFIRMED, TEMPORAL (adjacent in
	 * time only), or UNOBSERVABLE (provider-side).
	 */
	readonly relation: "VERIFIED_LOCAL_CHANGE" | "PROVIDER_CONFIRMED" | "TEMPORAL_ONLY" | "UNOBSERVABLE"
}

/**
 * The per-attempt cache evidence record.
 *
 * Every field is a COUNT, an ID, a TIMESTAMP or a CLASSIFICATION. There is
 * no free-text prompt content and no raw provider payload.
 */
export interface CacheAttemptEvidenceRecord {
	readonly attemptId?: string
	readonly modelRequestId?: string
	readonly receiptId?: string
	readonly providerRequestId?: string
	readonly modelId?: string
	readonly requestedProviderId?: string
	readonly servingProviderId?: string
	readonly contextEpoch?: string
	readonly timestamp?: number
	readonly totalInputTokens?: number
	readonly cacheReadInputTokens?: number
	readonly cacheWriteInputTokens?: number
	readonly ordinaryUncachedInputTokens?: number
	readonly nonReadInputTokens?: number
	readonly outputTokens?: number
	readonly reasoningTokens?: number
	readonly providerReportedCost?: number
	readonly estimatedCost?: number
	readonly cacheAvailability: CacheAvailability
	readonly costAvailability: string
	readonly semantics: string
	readonly mechanism: string
	readonly anomalies: readonly { readonly kind: string; readonly detail: string }[]
}

/**
 * The cache summary written to the archive.
 *
 * This is the MANDATORY member: it establishes the schema version, the
 * availability, the session identity, the capture interval, the aggregate
 * quantities, the token-weighted share, the observed/missing attempt counts,
 * the cost provenance, and the truncation disclosure.
 */
export interface CacheEvidenceSummary {
	readonly schemaVersion: number
	readonly availability: CacheEvidenceAvailability
	readonly sessionId?: string
	readonly taskId?: string
	readonly captureInterval?: { readonly from?: number; readonly to?: number }
	readonly sourceIdentity?: { readonly sourceHead?: string; readonly extensionVersion?: string }
	readonly exportedAt?: number
	readonly totalInputTokens: number
	readonly totalCacheReadInputTokens: number
	readonly totalOrdinaryUncachedInputTokens?: number
	readonly totalNonReadInputTokens?: number
	readonly totalCacheWriteInputTokens?: number
	readonly sessionCacheReadShare?: number
	readonly attemptsObserved: number
	readonly attemptsMissing: number
	readonly attemptsWithKnownInputTokens: number
	readonly coverage: "COMPLETE" | "PARTIAL"
	readonly costProvenance: CostProvenance
	readonly truncated: boolean
	readonly omittedRecords: number
	readonly contextBoundaryCount: number
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	 * RETENTION DISCLOSURE.
	 *
	 * An archive containing only the SURVIVING records MUST NOT claim a
	 * complete capture when earlier records were LOST. The disclosure carries
	 * the retention capacity, the number of observations the producer
	 * recorded, the number that survived and the number that were evicted, so
	 * a reader can tell a complete capture from a truncated one.
	 */
	readonly retention?: CacheEvidenceRetentionDisclosure
	/**
	 * ACT-CLINEMM-HAA-04-03-C1: the PROJECTION ATTRIBUTION disclosure.
	 *
	 * It states, in the archive's own availability idiom, whether the runtime
	 * observed a provider-message projection at all, how many preparations were
	 * observed, whether the retained population was TRUNCATED, and that the
	 * ring's counters are GLOBAL-RING accounting.
	 */
	readonly projectionAttribution?: ProjectionAttributionDisclosure
}

/** ACT-CLINEMM-HAA-04-03-C1: the projection-attribution availability class. */
export type ProjectionAttributionAvailability = "AVAILABLE" | "CAPTURE_DISABLED" | "NO_EVENTS" | "UNAVAILABLE" | "PARTIAL"

/**
 * ACT-CLINEMM-HAA-04-03-C1: the projection-attribution disclosure carried by
 * the cache-evidence summary.
 *
 * A truncated or partially captured population is NEVER presented as a
 * complete one.
 */
export interface ProjectionAttributionDisclosure {
	readonly availability: ProjectionAttributionAvailability
	readonly preparationsObserved: number
	readonly stagesExact: number
	readonly stagesUnknown: number
	readonly classifications: Readonly<Record<string, number>>
	readonly coverage: "COMPLETE" | "PARTIAL"
	readonly truncated: boolean
	readonly retention?: PreparationAttributionRetention
	/**
	 * ACT-CLINEMM-HAA-04-03-C4: the IDENTITY-BOUND DISPATCH/USAGE disclosure.
	 *
	 * It states how many retained preparation observations were joined BY EXACT
	 * PREPARATION IDENTITY to a certified dispatch of the incumbent dispatch
	 * attribution authority, how many were NOT joined, and how many carried no
	 * joinable identity at all. It is a COUNT of preparations and physical
	 * attempts — never a summed token total, and never a claim that the
	 * retained ring is the whole incident population.
	 */
	readonly dispatchBinding?: ProjectionDispatchBindingDisclosure
}

/**
 * ACT-CLINEMM-HAA-04-03-C4 — ONE certified physical attempt bound to a
 * preparation observation.
 *
 * CONTENT-FREE: opaque runtime-minted ids, a usage STATUS and the certified
 * per-attempt provider-reported metrics the incumbent dispatch attribution
 * authority retained. An absent metric stays ABSENT (unknown, never zero).
 */
export interface PreparationDispatchAttemptBinding {
	/** The runtime-minted PHYSICAL attempt identity. */
	readonly attemptId: string
	/** Whether a provider-reported usage receipt was admitted for this attempt. */
	readonly usageStatus: "known" | "unknown"
	/** The incumbent receipt identity, when a receipt was admitted. */
	readonly receiptId?: string
	readonly inputTokens?: number
	readonly outputTokens?: number
	readonly cacheReadTokens?: number
	readonly cacheWriteTokens?: number
	/** The source semantics of the cache category (inclusive subset, never added). */
	readonly cacheBasis?: "inclusive" | "disjoint" | "unknown"
	readonly semantics?: "provider_reported" | "estimated" | "unknown"
	/** The receipt basis. Attempt usage is NEVER summed into a logical total. */
	readonly basis?: "attempt" | "logical"
	/** True when the attempt's receipt content was disputed by the core. */
	readonly disputed?: boolean
}

/**
 * ACT-CLINEMM-HAA-04-03-C4 — the join STATUS of ONE preparation observation.
 *
 *   joined     — exactly ONE retained logical dispatch matched the preparation
 *                identity; its certified physical attempts are listed;
 *   unjoined   — the preparation carried an identity but NO retained dispatch
 *                matched it (a refusal, or a dispatch observation that was
 *                never retained): nothing is manufactured;
 *   ambiguous  — MORE THAN ONE retained dispatch matched: no join is claimed;
 *   unknown    — the observation carried NO preparation identity, so no join
 *                is possible (never guessed from chronology).
 */
export type PreparationDispatchJoinStatus = "joined" | "unjoined" | "ambiguous" | "unknown"

export interface PreparationDispatchBinding {
	readonly status: PreparationDispatchJoinStatus
	readonly attempts?: readonly PreparationDispatchAttemptBinding[]
}

/** ACT-CLINEMM-HAA-04-03-C4: the per-status preparation counts. */
export interface ProjectionDispatchBindingDisclosure {
	readonly joinedPreparations: number
	readonly unjoinedPreparations: number
	readonly ambiguousPreparations: number
	readonly unknownIdentityPreparations: number
	/** Distinct certified physical attempts across the joined preparations. */
	readonly certifiedAttempts: number
	/** Attempts with a provider-reported usage receipt admitted. */
	readonly attemptsWithKnownUsage: number
	/** Attempts certified at submission with NO usage receipt (unknown, never zero). */
	readonly attemptsWithUnknownUsage: number
}

/**
 * ACT-CLINEMM-HAA-04-03-C4 — the archive member row: the retained preparation
 * attribution record TOGETHER WITH its identity-bound dispatch/usage binding.
 */
export interface ProjectionAttributionEvidenceRecord extends PreparationAttributionRecord {
	readonly dispatch: PreparationDispatchBinding
}

/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the RETENTION
 * DISCLOSURE written into the archive.
 */
export interface CacheEvidenceRetentionDisclosure {
	/** The retention capacity of the source. */
	readonly capacity: number
	/** The number of observations the producer recorded into the scope. */
	readonly recordsObserved: number
	/** The number of observations that survived the capacity bound. */
	readonly recordsRetained: number
	/** The number of observations LOST to the capacity bound. */
	readonly recordsEvicted: number
	/**
	 * Whether the capture was TRUNCATED — i.e. whether records were lost
	 * upstream of the archive.
	 */
	readonly truncated: boolean
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
	 * ACCOUNTING SCOPE of the counters above.
	 *
	 * The counters are GLOBAL-RING ACCOUNTING: they count every observation
	 * the producer recorded into the retained ring, across every session and
	 * task — NOT only the observations that belong to this incident.
	 *
	 * INCIDENT-SCOPED accounting is NOT established on this substrate, so the
	 * disclosure states the scope explicitly rather than letting a reader
	 * mistake a global count for a per-incident one.
	 */
	readonly accountingScope: "GLOBAL_RING"
}

/**
 * The input to the cache evidence builder.
 */
export interface CacheEvidenceInput {
	/** The incident's session identity, when known. */
	readonly sessionId?: string
	/** The incident's task identity, when known. */
	readonly taskId?: string
	/** The usage observations, in chronological order. */
	readonly observations?: readonly CacheAttemptObservation[]
	/** The per-attempt identities, bound to the observations by index. */
	readonly identities?: readonly CacheAttemptIdentity[]
	/** The observed context boundaries. */
	readonly contextBoundaries?: readonly CacheContextBoundary[]
	/** Whether cache capture was armed for this incident. */
	readonly captureArmed?: boolean
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	 * RETENTION ACCOUNTING of the retained usage evidence.
	 *
	 * It carries the capacity, the observed count and the eviction count, so
	 * the archive can disclose a TRUNCATED capture instead of presenting the
	 * surviving records as a complete capture.
	 */
	readonly retention?: {
		readonly capacity: number
		readonly recordsObserved: number
		readonly recordsRetained: number
		readonly recordsEvicted: number
		/**
		 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
		 * ACCOUNTING SCOPE of the counters.
		 *
		 * `GLOBAL_RING` means the counters count every observation the
		 * producer recorded into the retained ring, across every session and
		 * task — NOT only this incident's observations. Incident-scoped
		 * accounting is not established on this substrate.
		 */
		readonly accountingScope?: "GLOBAL_RING"
	}
	/** The build/source identity, where available. */
	readonly sourceIdentity?: { readonly sourceHead?: string; readonly extensionVersion?: string }
	/**
	 * ACT-CLINEMM-HAA-04-03-C1: the RETAINED PREPARATION ATTRIBUTION the
	 * installed runtime observed at its committed provider-message projection.
	 *
	 * It carries the E2 signed stage conservation and the E3 gated request-series
	 * classification per observed preparation, plus the ring's retention
	 * accounting. Absent means the producer supplied no attribution evidence —
	 * which is reported as unavailable, never as an empty series.
	 */
	readonly projectionAttribution?: {
		readonly captureArmed?: boolean
		readonly records: readonly PreparationAttributionRecord[]
		readonly retention: PreparationAttributionRetention
		/**
		 * ACT-CLINEMM-HAA-04-03-C4: the IDENTITY-BOUND dispatch/usage bindings,
		 * keyed by the preparation identity of the record they join.
		 *
		 * Each binding is produced by the incumbent dispatch attribution
		 * authority for the incident's OWN session and is keyed by the EXACT
		 * preparation identity the runtime minted. A record with no entry (or
		 * no identity) stays `unjoined` / `unknown` — never guessed.
		 */
		readonly dispatchBindings?: Readonly<Record<string, PreparationDispatchBinding>>
	}
	/** The export timestamp. */
	readonly exportedAt?: number
	/** The pricing snapshot used for any cost ESTIMATE. */
	readonly pricing?: {
		readonly uncachedInputRate: number
		readonly cacheReadRate: number
		readonly cacheWriteRate: number
		readonly outputRate?: number
		readonly currency: string
		readonly pricingSource: string
	}
	/** The maximum number of per-attempt records to export. */
	readonly maxAttemptRecords?: number
}

/**
 * The default bound on the exported per-attempt records.
 *
 * The bundle growth is bounded, and the omission is DISCLOSED in the summary
 * (`truncated` / `omittedRecords`) rather than being silently dropped.
 */
const DEFAULT_MAX_ATTEMPT_RECORDS = 512

/**
 * Establishes the ARCHIVE-LEVEL availability of the cache telemetry.
 *
 * The precedence is deliberate:
 *
 *   CAPTURE_DISABLED      the capture was never armed — nothing could exist;
 *   NO_EVENTS             the capture ran and produced nothing;
 *   PROVIDER_UNAVAILABLE  observations exist but carry no cache accounting;
 *   PARTIAL               some attempts carry cache accounting, others do not;
 *   AVAILABLE             the accounting is complete.
 */
export function classifyCacheEvidenceAvailability(input: {
	readonly captureArmed?: boolean
	readonly observationCount: number
	readonly session: SessionCacheAccounting
}): CacheEvidenceAvailability {
	if (input.captureArmed === false) {
		return "CAPTURE_DISABLED"
	}
	if (input.observationCount === 0) {
		return "NO_EVENTS"
	}
	if (input.session.attemptsWithKnownCacheAccounting === 0) {
		return "PROVIDER_UNAVAILABLE"
	}
	if (input.session.attemptsWithoutKnownCacheAccounting > 0) {
		return "PARTIAL"
	}
	return "AVAILABLE"
}

/**
 * Builds the per-attempt cache evidence records.
 *
 * The identity is bound to the observation BY INDEX: the observations and the
 * identities are the same attempts in the same order. A missing identity
 * yields a record with no ids — never an invented one.
 */
export function buildCacheAttemptEvidenceRecords(input: {
	readonly observations: readonly CacheAttemptObservation[]
	readonly identities: readonly CacheAttemptIdentity[]
	readonly pricing?: CacheEvidenceInput["pricing"]
	readonly maxRecords?: number
}): { readonly records: readonly CacheAttemptEvidenceRecord[]; readonly omitted: number } {
	const maxRecords = input.maxRecords ?? DEFAULT_MAX_ATTEMPT_RECORDS
	const records: CacheAttemptEvidenceRecord[] = []
	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
	// DUPLICATE-RECEIPT CONSERVATION.
	//
	// Two records carrying the SAME receipt identity are the SAME usage and
	// must not be exported twice: the archive would otherwise report a
	// doubled attempt population that the summary's aggregate (which
	// deduplicates) does not carry, so the summary and the attempt member
	// would disagree.
	//
	// A retried attempt with a DISTINCT receipt carries distinct usage and
	// therefore remains visible.
	const seenReceipts = new Set<string>()

	for (let index = 0; index < input.observations.length; index++) {
		if (records.length >= maxRecords) {
			break
		}
		const observation = input.observations[index]
		const identity = input.identities[index]
		if (identity?.receiptId !== undefined) {
			if (seenReceipts.has(identity.receiptId)) {
				continue
			}
			seenReceipts.add(identity.receiptId)
		}
		const accounting = projectCacheAttempt(observation)
		const economics = computeCacheEconomics(accounting, input.pricing)

		records.push({
			...(identity?.attemptId !== undefined ? { attemptId: identity.attemptId } : {}),
			...(identity?.modelRequestId !== undefined ? { modelRequestId: identity.modelRequestId } : {}),
			...(identity?.receiptId !== undefined ? { receiptId: identity.receiptId } : {}),
			...(identity?.providerRequestId !== undefined ? { providerRequestId: identity.providerRequestId } : {}),
			...(identity?.modelId !== undefined ? { modelId: identity.modelId } : {}),
			...(identity?.requestedProviderId !== undefined ? { requestedProviderId: identity.requestedProviderId } : {}),
			...(identity?.servingProviderId !== undefined ? { servingProviderId: identity.servingProviderId } : {}),
			...(identity?.contextEpoch !== undefined ? { contextEpoch: identity.contextEpoch } : {}),
			...(identity?.timestamp !== undefined ? { timestamp: identity.timestamp } : {}),
			...(accounting.totalInputTokens !== undefined ? { totalInputTokens: accounting.totalInputTokens } : {}),
			...(accounting.cacheReadInputTokens !== undefined ? { cacheReadInputTokens: accounting.cacheReadInputTokens } : {}),
			...(accounting.cacheWriteInputTokens !== undefined
				? { cacheWriteInputTokens: accounting.cacheWriteInputTokens }
				: {}),
			...(accounting.ordinaryUncachedInputTokens !== undefined
				? { ordinaryUncachedInputTokens: accounting.ordinaryUncachedInputTokens }
				: {}),
			...(accounting.nonReadInputTokens !== undefined ? { nonReadInputTokens: accounting.nonReadInputTokens } : {}),
			...(accounting.outputTokens !== undefined ? { outputTokens: accounting.outputTokens } : {}),
			...(accounting.reasoningTokens !== undefined ? { reasoningTokens: accounting.reasoningTokens } : {}),
			...(accounting.providerReportedCost !== undefined ? { providerReportedCost: accounting.providerReportedCost } : {}),
			...(economics.observedTotalCost !== undefined ? { estimatedCost: economics.observedTotalCost } : {}),
			cacheAvailability: accounting.cacheAvailability,
			costAvailability: accounting.costAvailability,
			semantics: accounting.semantics,
			mechanism: accounting.mechanism,
			anomalies: accounting.anomalies.map((a) => ({ kind: a.kind, detail: a.detail })),
		})
	}

	return {
		records,
		omitted: Math.max(0, input.observations.length - records.length),
	}
}

/**
 * Builds the MANDATORY cache summary and the per-attempt / boundary members.
 *
 * The three members are returned together so the exporter writes them as one
 * coherent set: a summary that says AVAILABLE while the attempt member is
 * empty would be a false archive.
 */
export function buildCacheEvidence(input: CacheEvidenceInput): {
	readonly summary: CacheEvidenceSummary
	readonly attemptRecords: readonly CacheAttemptEvidenceRecord[]
	readonly contextBoundaries: readonly CacheContextBoundary[]
	readonly session: SessionCacheAccounting
	readonly projectionAttributionRecords: readonly ProjectionAttributionEvidenceRecord[]
} {
	const observations = input.observations ?? []
	const identities = input.identities ?? []

	// The session aggregate is computed from the SAME canonical accounting
	// the per-attempt records use, so the summary and the attempt member can
	// never disagree.
	const evidence: CacheAttemptEvidence[] = observations.map((observation, index) => ({
		identity: identities[index] ?? {},
		accounting: projectCacheAttempt(observation),
	}))
	const session = aggregateSessionCacheAccounting(
		evidence.map((e) => ({ receiptId: e.identity.receiptId, accounting: e.accounting })),
	)

	const availability = classifyCacheEvidenceAvailability({
		captureArmed: input.captureArmed,
		observationCount: observations.length,
		session,
	})

	const { records, omitted } = buildCacheAttemptEvidenceRecords({
		observations,
		identities,
		pricing: input.pricing,
		maxRecords: input.maxAttemptRecords,
	})

	const boundaries = input.contextBoundaries ?? []
	const timestamps = boundaries.map((b) => b.timestamp).filter((t): t is number => typeof t === "number")

	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	// RETENTION DISCLOSURE.
	//
	// The archive's own `truncated` flag covers the EXPORT-side bound (the
	// per-attempt member's own cap). The retention disclosure covers the
	// UPSTREAM loss: records the producer recorded but the retention capacity
	// evicted before the export ever saw them. A surviving record set with
	// an eviction count above zero is a TRUNCATED capture, and the archive
	// says so rather than presenting the survivors as a complete capture.
	const retention = input.retention
		? {
				capacity: input.retention.capacity,
				recordsObserved: input.retention.recordsObserved,
				recordsRetained: input.retention.recordsRetained,
				recordsEvicted: input.retention.recordsEvicted,
				truncated: input.retention.recordsEvicted > 0,
				// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
				// counters are GLOBAL-RING ACCOUNTING unless the producer
				// states otherwise. The scope is disclosed so a reader never
				// mistakes a global count for an incident-scoped one.
				accountingScope: input.retention.accountingScope ?? "GLOBAL_RING",
			}
		: undefined

	// The coverage is PARTIAL when the upstream capture lost records: the
	// aggregate is computed over the SURVIVING population, so it cannot be
	// presented as a complete capture.
	const coverage: "COMPLETE" | "PARTIAL" =
		session.coverage === "PARTIAL" || retention?.truncated === true ? "PARTIAL" : "COMPLETE"

	// The cost provenance: a provider-REPORTED cost wins; otherwise an
	// estimate from the pricing snapshot; otherwise UNAVAILABLE. A
	// subscription-backed inference with no attributable per-attempt charge
	// is NOT replaced by a list-price estimate.
	const anyReportedCost = evidence.some((e) => e.accounting.providerReportedCost !== undefined)
	const costProvenance: CostProvenance = anyReportedCost
		? "PROVIDER_REPORTED"
		: input.pricing
			? "ESTIMATED_FROM_PRICING"
			: "UNAVAILABLE"

	// ACT-CLINEMM-HAA-04-03-C1: the PROJECTION ATTRIBUTION disclosure.
	//
	// The runtime's retained preparation attribution is disclosed in the
	// archive's OWN availability idiom: a missing producer input is
	// UNAVAILABLE (never CAPTURE_DISABLED), an armed-but-empty capture is
	// NO_EVENTS, and a truncated population is PARTIAL — never COMPLETE.
	const attributionRecords = input.projectionAttribution?.records ?? []
	const attributionRetention = input.projectionAttribution?.retention
	const attributionTruncated = (attributionRetention?.recordsEvicted ?? 0) > 0
	const attributionExact = attributionRecords.filter((record) => record.stageExact).length
	const classificationCounts: Record<string, number> = {}
	for (const record of attributionRecords) {
		classificationCounts[record.classification] = (classificationCounts[record.classification] ?? 0) + 1
	}

	// ACT-CLINEMM-HAA-04-03-C4: the IDENTITY-BOUND dispatch/usage binding.
	//
	// The retained preparation observation is joined to the incumbent dispatch
	// attribution authority's certified dispatch/physical attempts/usage
	// receipts ONLY by the EXACT preparation identity the runtime minted. An
	// observation with NO identity stays `unknown`; one whose identity matches
	// NO retained dispatch is `unjoined` (a refusal, or a dispatch that was
	// never retained) — nothing is manufactured for either. More than one
	// matching dispatch is `ambiguous`: no join is claimed.
	const dispatchBindings = input.projectionAttribution?.dispatchBindings ?? {}
	const attributionEvidenceRecords: ProjectionAttributionEvidenceRecord[] = attributionRecords.map((record) => {
		const identity = record.preparationRequestId
		const binding: PreparationDispatchBinding =
			identity === undefined ? { status: "unknown" } : (dispatchBindings[identity] ?? { status: "unjoined" })
		return { ...record, dispatch: binding }
	})
	const dispatchBindingCounts: ProjectionDispatchBindingDisclosure =
		attributionEvidenceRecords.reduce<ProjectionDispatchBindingDisclosure>(
			(acc, record) => {
				const status = record.dispatch.status
				const joined = status === "joined"
				const attempts = joined ? (record.dispatch.attempts ?? []) : []
				const known = attempts.filter((attempt) => attempt.usageStatus === "known").length
				return {
					joinedPreparations: acc.joinedPreparations + (joined ? 1 : 0),
					unjoinedPreparations: acc.unjoinedPreparations + (status === "unjoined" ? 1 : 0),
					ambiguousPreparations: acc.ambiguousPreparations + (status === "ambiguous" ? 1 : 0),
					unknownIdentityPreparations: acc.unknownIdentityPreparations + (status === "unknown" ? 1 : 0),
					certifiedAttempts: acc.certifiedAttempts + attempts.length,
					attemptsWithKnownUsage: acc.attemptsWithKnownUsage + known,
					attemptsWithUnknownUsage: acc.attemptsWithUnknownUsage + (attempts.length - known),
				}
			},
			{
				joinedPreparations: 0,
				unjoinedPreparations: 0,
				ambiguousPreparations: 0,
				unknownIdentityPreparations: 0,
				certifiedAttempts: 0,
				attemptsWithKnownUsage: 0,
				attemptsWithUnknownUsage: 0,
			},
		)
	const attributionAvailability: ProjectionAttributionAvailability =
		input.projectionAttribution === undefined
			? "UNAVAILABLE"
			: input.projectionAttribution.captureArmed === false
				? "CAPTURE_DISABLED"
				: attributionRecords.length === 0
					? "NO_EVENTS"
					: attributionTruncated
						? "PARTIAL"
						: "AVAILABLE"
	const projectionAttribution: ProjectionAttributionDisclosure = {
		availability: attributionAvailability,
		preparationsObserved: attributionRecords.length,
		stagesExact: attributionExact,
		stagesUnknown: attributionRecords.length - attributionExact,
		classifications: classificationCounts,
		coverage: attributionTruncated ? "PARTIAL" : "COMPLETE",
		truncated: attributionTruncated,
		...(attributionRetention !== undefined ? { retention: attributionRetention } : {}),
		// ACT-CLINEMM-HAA-04-03-C4: the identity-bound dispatch/usage disclosure
		// — genuine counts over the SAME retained population, no summed token
		// total and no claim of incident-population completeness.
		dispatchBinding: dispatchBindingCounts,
	}

	const summary: CacheEvidenceSummary = {
		schemaVersion: CACHE_EVIDENCE_SCHEMA_VERSION,
		availability,
		...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
		...(input.taskId !== undefined ? { taskId: input.taskId } : {}),
		...(timestamps.length > 0 ? { captureInterval: { from: Math.min(...timestamps), to: Math.max(...timestamps) } } : {}),
		...(input.sourceIdentity !== undefined ? { sourceIdentity: input.sourceIdentity } : {}),
		...(input.exportedAt !== undefined ? { exportedAt: input.exportedAt } : {}),
		totalInputTokens: session.totalInputTokens,
		totalCacheReadInputTokens: session.totalCacheReadInputTokens,
		...(session.totalOrdinaryUncachedInputTokens !== undefined
			? { totalOrdinaryUncachedInputTokens: session.totalOrdinaryUncachedInputTokens }
			: {}),
		...(session.totalNonReadInputTokens !== undefined ? { totalNonReadInputTokens: session.totalNonReadInputTokens } : {}),
		...(session.totalCacheWriteInputTokens !== undefined
			? { totalCacheWriteInputTokens: session.totalCacheWriteInputTokens }
			: {}),
		...(session.sessionCacheReadShare !== undefined ? { sessionCacheReadShare: session.sessionCacheReadShare } : {}),
		attemptsObserved: session.attemptsWithKnownCacheAccounting,
		attemptsMissing: session.attemptsWithoutKnownCacheAccounting,
		attemptsWithKnownInputTokens: session.attemptsWithKnownInputTokens,
		coverage,
		costProvenance,
		truncated: omitted > 0,
		omittedRecords: omitted,
		contextBoundaryCount: boundaries.length,
		...(retention !== undefined ? { retention } : {}),
		projectionAttribution,
	}

	return {
		summary,
		attemptRecords: records,
		contextBoundaries: boundaries,
		session,
		projectionAttributionRecords: attributionEvidenceRecords,
	}
}
