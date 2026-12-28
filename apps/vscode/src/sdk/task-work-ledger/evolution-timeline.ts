/**
 * ACT-CLINEMM-TDP-02-C1 — corrected bounded committed-evolution timeline contract.
 *
 * A bounded, immutable observation window over the COMMITTED transitions the
 * task-work-ledger coordinator actually published. It is strictly
 * observational: no value it records may decide, defer or alter any
 * transition. Only authority values the coordinator already established are
 * recorded (acknowledged publications, exact readback adoptions, typed
 * refusals/non-persistence/unresolved attempts and loaded baselines).
 *
 * CORRECTIONS OVER TDP-02 (R01–R09):
 *   R01 whole-record UTF-8 budget has a final guard; if the minimum envelope
 *       cannot fit, a typed `unavailable` result is returned and NO timeline
 *       subrecord is emitted (never an oversized object).
 *   R02 the freeze validates the snapshot cut; a mismatched/future cut yields
 *       typed unavailable with no certified history claim; a candidate revision
 *       is separately typed and never a committed endpoint.
 *   R03 raw model-authored affected references are never emitted: they are
 *       presented as capture-local injective aliases (`rf-<n>`), or omitted.
 *   R04 unavailable snapshot is `unavailable` (never known_empty); a restored
 *       baseline is a baseline, not a commit, and never claims complete history.
 *   R05 uniqueness is claimed only over proven transition identities; no fake
 *       anonymous ordinal; identity-unavailable commits yield a scoped lower bound.
 *   R06 counts live in explicit, conserved namespaces.
 *   R07 freeze takes an explicit cut; no second snapshot read.
 *   R08 every retained container is bounded and retired with ring eviction;
 *       non-finite bounds are clamped; freeze never throws outside its guard.
 *   R09 (assertions live with the tests).
 */

export const TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION = 2

export const TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN = 256
export const TWL_EVOLUTION_TIMELINE_MAX_RETAIN = 1024
export const TWL_EVOLUTION_TIMELINE_DEFAULT_EXPORT_BYTES = 32 * 1024
export const TWL_EVOLUTION_TIMELINE_ABSOLUTE_EXPORT_BYTES = 128 * 1024
export const TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS = 8
export const TWL_EVOLUTION_TIMELINE_MAX_ALIAS_CHARS = 64
export const TWL_EVOLUTION_TIMELINE_MAX_RAW_REF_CHARS = 128

/**
 * ACT-CLINEMM-RCT-01-C2-C1 — TRUTHFUL affected-reference evidence status.
 *
 *   known            a CERTIFIED authority-derived affected identity set was
 *                    observed for a committed transition. The emitted opaque
 *                    alias count plus `affectedRefsOmitted` is EXACTLY the
 *                    distinct known affected population.
 *   unavailable      the set is UNKNOWN (a missing/legacy input, an invalid or
 *                    non-advancing endpoint, an observer failure). Never a
 *                    zero claim: NO count is invented.
 *   not_applicable   no committed delta exists at all (initialize/baseline,
 *                    refusal, unresolved attempt, non-persisted observation).
 *
 * A certified KNOWN-EMPTY set is therefore `known` with zero refs, which is a
 * different statement from `unavailable` and from `not_applicable`.
 */
export type TwlAffectedEvidenceStatus = "known" | "unavailable" | "not_applicable"
export const TWL_AFFECTED_EVIDENCE_STATUSES: readonly TwlAffectedEvidenceStatus[] = ["known", "unavailable", "not_applicable"]
const AFFECTED_STATUS_SET: ReadonlySet<string> = new Set<string>(TWL_AFFECTED_EVIDENCE_STATUSES)

export type TwlEvolutionEventClass =
	| "committed_acknowledged"
	| "committed_reconciled"
	| "refused"
	| "not_persisted"
	| "commit_unresolved"
	| "reconciliation_not_applied"
	| "reconciliation_unresolved"
	| "baseline_loaded"

const OPERATION_FAMILIES = [
	"initialize",
	"restore_snapshot",
	"propose_breakdown",
	"decompose_item",
	"admit_relative_obligation",
	"select_item",
	"yield_quantum",
	"block_item",
	"unblock_item",
	"withdraw_item",
	"observe_progress",
	"checkpoint_item",
	"request_verification",
	"consume_verification",
	"record_qualification_evidence",
	"invalidate_qualification_evidence",
	"attest_semantic_completion",
	"record_round",
	"suspend",
	"resume",
	"evaluate_completion",
	"cancel",
	"other",
] as const

export type TwlEvolutionOperationFamily = (typeof OPERATION_FAMILIES)[number]
const OPERATION_FAMILY_SET = new Set<string>(OPERATION_FAMILIES)

export function classifyTwlOperationFamily(tag: string | null | undefined): TwlEvolutionOperationFamily {
	if (typeof tag !== "string") return "other"
	if (OPERATION_FAMILY_SET.has(tag)) return tag as TwlEvolutionOperationFamily
	return "other"
}

/** One exported, privacy-safe timeline event. */
export interface TwlEvolutionEvent {
	readonly ordinal: number
	readonly eventClass: TwlEvolutionEventClass
	readonly family: TwlEvolutionOperationFamily
	/** Committed ledger revision BEFORE the transition (actual published cut). */
	readonly beforeRevision: number | null
	/** Committed ledger revision AFTER the transition (actual published cut). Never a candidate. */
	readonly afterRevision: number | null
	/** Predicted candidate revision — ONLY for unresolved classes; never a committed endpoint. */
	readonly candidateRevision: number | null
	/** Capture-local opaque alias of the committed transition identity (never raw). */
	readonly transitionAlias: string | null
	/** Whether this event carries a proven committed transition identity. */
	readonly identityStatus: "present" | "unavailable"
	/** Capture-local opaque alias of the attempt correlation, when one exists. */
	readonly attemptAlias: string | null
	/** Up to MAX_EVENT_REFS capture-local injective affected-reference aliases. */
	readonly affectedRefs: readonly string[]
	/** Affected references omitted (truncated or unjoinable). */
	readonly affectedRefsOmitted: number
	/**
	 * ACT-CLINEMM-RCT-01-C2-C1 — whether the two fields above describe a
	 * CERTIFIED authority-derived affected set (`known`), an UNKNOWN one
	 * (`unavailable`), or a transition that has no committed delta at all
	 * (`not_applicable`). Additive: an older reader that ignores it keeps the
	 * incumbent alias/omission presentation and its truthful absence.
	 */
	readonly affectedStatus: TwlAffectedEvidenceStatus
}

interface InternalEvent {
	readonly exported: TwlEvolutionEvent
	readonly transitionId: string | null
	readonly attemptId: string | null
	readonly refKeys: readonly string[]
	readonly eventClass: TwlEvolutionEventClass
	readonly family: TwlEvolutionOperationFamily
	readonly beforeRevision: number | null
	readonly afterRevision: number | null
	/**
	 * ACT-CLINEMM-RCT-01-C2-C1 — the retained affected-evidence classification
	 * and the exact omitted count, kept for bounded duplicate/conflict
	 * classification. Evicted with the event; never restorable.
	 */
	readonly affectedStatus: TwlAffectedEvidenceStatus
	readonly affectedOmitted: number
}

export type TwlEvolutionCoverageStatus =
	| "available"
	| "known_empty"
	| "complete_window"
	| "partial_history"
	| "retention_truncated"
	| "conflicting"
	| "observer_failed"
	| "unavailable"

export type TwlEvolutionTaskHistory = "complete" | "partial" | "unavailable"

/**
 * ACT-CLINEMM-RCT-01-C1-C1 (R05-A) — TRUTHFUL structural-origin status.
 *
 * Exactly ONE of these bounded tokens is ALWAYS present in
 * `coverage.reasons` of every emitted window (full-fit, truncated, sparse or
 * empty): the origin claim is required envelope metadata, never optional.
 *
 *   known_original            the observation establishes the original prefix
 *                             (revision-0 origin, no eviction, no restored
 *                             baseline) and contains a committed substantive
 *                             decomposition — the historical first is known.
 *   earliest_retained         a committed substantive decomposition is present
 *                             but the prefix is NOT established (eviction,
 *                             restoration or unobserved prefix): the first
 *                             RETAINED one, never claimed as the historical
 *                             first.
 *   omitted_for_export        the observation carried a decomposition that the
 *                             export byte budget did not emit.
 *   no_decomposition_observed a complete observation with no substantive
 *                             decomposition at all.
 *   unknown_prior_history     no decomposition is present AND the observation
 *                             does not establish the prior history.
 */
export type TwlEvolutionOriginStatus =
	| "origin_known_original"
	| "origin_earliest_retained"
	| "origin_omitted_for_export"
	| "origin_no_decomposition_observed"
	| "origin_unknown_prior_history"

export const TWL_EVOLUTION_ORIGIN_STATUSES: readonly TwlEvolutionOriginStatus[] = [
	"origin_known_original",
	"origin_earliest_retained",
	"origin_omitted_for_export",
	"origin_no_decomposition_observed",
	"origin_unknown_prior_history",
]

export interface TwlEvolutionCoverage {
	/**
	 * Completeness of the OBSERVED window, BEFORE any byte-budget truncation.
	 * It reflects the certified committed chain, its origin and its cut — never
	 * the emitted event count.
	 */
	readonly timelineObservation: TwlEvolutionCoverageStatus
	/**
	 * Coverage of the EMITTED record's task-history claim. On byte-budget
	 * omission or truncation this is `partial` even where the observation
	 * window itself was complete: a truncated export never presents full
	 * emitted history.
	 */
	readonly taskHistory: TwlEvolutionTaskHistory
	/**
	 * Whether the EMITTED events represent the complete observed window/history.
	 * Separated from `timelineObservation` so observation completeness and
	 * emitted-evidence completeness can never be conflated.
	 */
	readonly emittedHistory: TwlEvolutionTaskHistory
	readonly eventFamilies: "observed" | "partial" | "unavailable"
	readonly dedup: "retained_window" | "unavailable"
	readonly uniqueCommits: "exact" | "lower_bound" | "unavailable"
	readonly graphJoin: "unavailable"
	readonly reasons: readonly string[]
}

export interface TwlEvolutionCounts {
	/** Every record* call, including duplicates and conflicts. */
	readonly deliveries: number
	/** Idempotent repeat deliveries of a known identity. */
	readonly duplicates: number
	/** Conflicting identity deliveries (rejected). */
	readonly conflicts: number
	/** Accepted distinct events = retained + evicted (within stated scope). */
	readonly uniqueEvents: number
	/** Distinct proven committed identities retained (lower bound if identity incomplete). */
	readonly uniqueCommits: number
	/** Committed events retained that lack a proven identity. */
	readonly commitsWithoutIdentity: number
	/** Pre-export retained ring count. */
	readonly retained: number
	/** Events actually emitted in this window. */
	readonly emittedEvents: number
	/** Retained events omitted from emission for the byte budget. */
	readonly omittedForExport: number
	/** Events evicted from the bounded ring. */
	readonly evicted: number
}

export interface TwlEvolutionScope {
	readonly sessionId: string
	readonly taskId: string
	readonly observationEpoch: string
}

export interface TwlEvolutionLimits {
	readonly retainedCap: number
	readonly maxRetainedCap: number
	readonly exportByteBudget: number
	readonly absoluteExportByteCeiling: number
}

/** Successful timeline observation window. */
export interface TwlEvolutionTimelineWindow {
	readonly available: true
	readonly schemaVersion: number
	readonly scope: TwlEvolutionScope
	readonly snapshotRevision: number | null
	readonly snapshotOrigin: "live" | "retained" | "unavailable"
	readonly startRevision: number | null
	readonly endRevision: number | null
	readonly lowerOrdinal: number | null
	readonly upperOrdinal: number | null
	readonly events: readonly TwlEvolutionEvent[]
	readonly counts: TwlEvolutionCounts
	readonly coverage: TwlEvolutionCoverage
	readonly limits: TwlEvolutionLimits
	readonly truncatedForExport: boolean
}

/** Typed unavailability: NO timeline subrecord may be emitted for this result. */
export interface TwlEvolutionTimelineUnavailable {
	readonly available: false
	readonly schemaVersion: number
	readonly reason: string
	readonly scope: TwlEvolutionScope
}

export type TwlEvolutionTimelineResult = TwlEvolutionTimelineWindow | TwlEvolutionTimelineUnavailable

export interface TwlEvolutionCut {
	readonly snapshotRevision: number | null
	readonly snapshotOrigin: "live" | "retained" | "unavailable"
	readonly observationOrdinalCut?: number
}

export interface TwlEvolutionTimelineRecorder {
	readonly recordCommitted: (input: {
		readonly reconciled: boolean
		readonly transitionId: string | null
		readonly beforeRevision: number | null
		readonly afterRevision: number | null
		readonly family: TwlEvolutionOperationFamily
		/**
		 * ACT-CLINEMM-RCT-01-C2-C1 — the AUTHORITY-derived affected identities
		 * of this committed transition (raw, recorder-private). Presented as
		 * `rf-<n>` aliases and never published. Honoured ONLY for a certified
		 * status; an explicit `unavailable`/`not_applicable` delivery can never
		 * upgrade or invent a set.
		 */
		readonly affectedRefs?: readonly string[]
		/**
		 * ACT-CLINEMM-RCT-01-C2-C1 — the truthful status of `affectedRefs`.
		 * ABSENT means: a legacy caller. A legacy caller that supplies refs
		 * keeps its incumbent presentation (`known`); a legacy caller that
		 * supplies neither is truthful UNKNOWN (`unavailable`), never a zero.
		 */
		readonly affectedStatus?: TwlAffectedEvidenceStatus
	}) => void
	readonly recordNonCommitted: (input: {
		readonly eventClass:
			| "refused"
			| "not_persisted"
			| "commit_unresolved"
			| "reconciliation_not_applied"
			| "reconciliation_unresolved"
		readonly family: TwlEvolutionOperationFamily
		readonly beforeRevision: number | null
		readonly afterRevision: number | null
		readonly candidateRevision?: number | null
		readonly attemptId?: string | null
	}) => void
	readonly recordBaselineLoaded: (input: { readonly revision: number }) => void
	readonly markObserverFailed: (reason: string) => void
	readonly freeze: (cut: TwlEvolutionCut) => TwlEvolutionTimelineResult
}

let epochCounter = 0
function nextObservationEpoch(): string {
	epochCounter += 1
	return `evo-epoch-${epochCounter}`
}

function clampRetain(value: number | undefined): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN
	return Math.max(1, Math.min(Math.floor(value), TWL_EVOLUTION_TIMELINE_MAX_RETAIN))
}

export function clampTimelineExportBudget(value: number | undefined): number {
	if (typeof value !== "number" || !Number.isFinite(value)) return TWL_EVOLUTION_TIMELINE_DEFAULT_EXPORT_BYTES
	return Math.max(0, Math.min(Math.floor(value), TWL_EVOLUTION_TIMELINE_ABSOLUTE_EXPORT_BYTES))
}

export function exactUtf8ByteLength(value: unknown): number {
	const serialized = JSON.stringify(value)
	return new TextEncoder().encode(serialized).length
}

function cloneEvent(e: TwlEvolutionEvent): TwlEvolutionEvent {
	return { ...e, affectedRefs: e.affectedRefs.slice() }
}

function cloneWindow(w: TwlEvolutionTimelineWindow): TwlEvolutionTimelineWindow {
	return {
		...w,
		events: w.events.map(cloneEvent),
		counts: { ...w.counts },
		coverage: { ...w.coverage, reasons: w.coverage.reasons.slice() },
		scope: { ...w.scope },
		limits: { ...w.limits },
	}
}

export function createTwlEvolutionTimelineRecorder(input: {
	readonly sessionId: string
	readonly taskId: string
	readonly retainedCap?: number
	readonly exportByteBudget?: number
	readonly observationEpoch?: string
}): TwlEvolutionTimelineRecorder {
	const retainedCap = clampRetain(input.retainedCap)
	const exportByteBudget = clampTimelineExportBudget(input.exportByteBudget)
	const scope: TwlEvolutionScope = {
		sessionId: String(input.sessionId),
		taskId: String(input.taskId),
		observationEpoch: input.observationEpoch ?? nextObservationEpoch(),
	}

	const ring: InternalEvent[] = []
	// Bounded de-dup index, retired with the ring: each entry is removed when
	// the event it belongs to is evicted, so the index can never grow without
	// bound. Dedup scope is explicitly the RETAINED window.
	const committedByIdentity = new Map<
		string,
		{
			before: number | null
			after: number | null
			eventClass: TwlEvolutionEventClass
			family: TwlEvolutionOperationFamily
			affectedStatus: TwlAffectedEvidenceStatus
			affectedKeys: readonly string[]
			affectedOmitted: number
		}
	>()
	const committedAliases = new Map<string, string>()
	const attemptAliases = new Map<string, { alias: string; count: number }>()
	const refAliases = new Map<string, { alias: string; count: number }>()
	let identAliasCounter = 0
	let attemptAliasCounter = 0
	let refAliasCounter = 0

	let deliveries = 0
	let duplicates = 0
	let conflicts = 0
	let evicted = 0
	let conflict = false
	let observerFailed = false
	let restoredBaseline = false
	let ordinal = 0
	const reasons = new Set<string>()

	const addReason = (r: string): void => {
		if (reasons.size < 32) reasons.add(r)
	}

	const evictIfNeeded = (): void => {
		while (ring.length > retainedCap) {
			const removed = ring.shift()
			if (removed === undefined) break
			evicted += 1
			if (removed.transitionId !== null) {
				committedByIdentity.delete(removed.transitionId)
				committedAliases.delete(removed.transitionId)
			}
			if (removed.attemptId !== null) {
				const a = attemptAliases.get(removed.attemptId)
				if (a !== undefined) {
					a.count -= 1
					if (a.count <= 0) attemptAliases.delete(removed.attemptId)
				}
			}
			for (const key of removed.refKeys) {
				const r = refAliases.get(key)
				if (r !== undefined) {
					r.count -= 1
					if (r.count <= 0) refAliases.delete(key)
				}
			}
		}
	}

	const aliasForIdentity = (id: string): string => {
		let alias = committedAliases.get(id)
		if (alias === undefined) {
			identAliasCounter += 1
			alias = `tr-${identAliasCounter}`
			committedAliases.set(id, alias)
		}
		return alias
	}

	const aliasForAttempt = (id: string): string => {
		let entry = attemptAliases.get(id)
		if (entry === undefined) {
			attemptAliasCounter += 1
			entry = { alias: `at-${attemptAliasCounter}`, count: 0 }
			attemptAliases.set(id, entry)
		}
		entry.count += 1
		return entry.alias
	}

	// ACT-CLINEMM-RCT-01-C2-C1 — SIDE-EFFECT-FREE partition of a certified
	// affected identity population: DEDUPLICATE first, order DETERMINISTICALLY
	// (independent of input order), then admit up to the per-event cap. The
	// outcome is an EXACT partition of the distinct known identities:
	//     distinctKnown = admitted + omitted
	// where `omitted` covers BOTH the unjoinable (blank/over-long) identities
	// and the ones past the cap. Nothing here touches the alias index, so a
	// duplicate/conflicting delivery can never perturb it.
	const partitionAffectedRefs = (
		refs: readonly string[] | undefined,
	): {
		readonly admitted: readonly string[]
		readonly omitted: number
		readonly unjoinable: number
		readonly distinctKnown: number
	} => {
		const distinct: string[] = []
		const seen = new Set<string>()
		for (const raw of refs ?? []) {
			const key = typeof raw === "string" ? raw : String(raw)
			if (seen.has(key)) continue
			seen.add(key)
			distinct.push(key)
		}
		distinct.sort()
		const admitted: string[] = []
		let omitted = 0
		let unjoinable = 0
		for (const raw of distinct) {
			if (raw.length === 0 || raw.length > TWL_EVOLUTION_TIMELINE_MAX_RAW_REF_CHARS) {
				omitted += 1
				unjoinable += 1
				continue
			}
			if (admitted.length >= TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS) {
				omitted += 1
				continue
			}
			admitted.push(raw)
		}
		return { admitted, omitted, unjoinable, distinctKnown: distinct.length }
	}

	// Present the admitted affected identities as capture-local INJECTIVE
	// aliases. A raw identity is NEVER emitted; an over-long / blank one is
	// unjoinable and counted as omitted, with graphJoin unavailable.
	const aliasAffectedRefs = (refs: readonly string[] | undefined): { aliases: string[]; omitted: number; keys: string[] } => {
		const partition = partitionAffectedRefs(refs)
		const aliases: string[] = []
		for (const raw of partition.admitted) {
			let entry = refAliases.get(raw)
			if (entry === undefined) {
				refAliasCounter += 1
				entry = { alias: `rf-${refAliasCounter}`, count: 0 }
				refAliases.set(raw, entry)
			}
			entry.count += 1
			aliases.push(entry.alias)
		}
		if (partition.unjoinable > 0) addReason("affected_reference_unjoinable")
		return { aliases, omitted: partition.omitted, keys: [...partition.admitted] }
	}

	const push = (event: InternalEvent): void => {
		ordinal += 1
		let exported = event.exported
		exported = { ...exported, ordinal }
		ring.push({ ...event, exported })
		evictIfNeeded()
	}

	const recordCommitted: TwlEvolutionTimelineRecorder["recordCommitted"] = (rec) => {
		deliveries += 1
		const transitionId = rec.transitionId
		const eventClass: TwlEvolutionEventClass = rec.reconciled ? "committed_reconciled" : "committed_acknowledged"
		// ACT-CLINEMM-RCT-01-C2-C1 — truthful affected-evidence status.
		//   explicit status         honoured as given, EXCEPT that a certified
		//                           `known` claim REQUIRES a supplied identity
		//                           population (R5): explicit `known` with an
		//                           absent/undefined or malformed non-array
		//                           population is downgraded to `unavailable`,
		//                           never a fabricated known-empty set. An
		//                           explicit `known` with a PRESENT [] array is
		//                           still a certified known-empty set.
		//   legacy caller WITH refs  incumbent presentation, certified `known`.
		//   legacy caller WITHOUT    truthful UNKNOWN — never a zero claim.
		const declared = rec.affectedStatus
		const hasPopulation = Array.isArray(rec.affectedRefs)
		const affectedStatus: TwlAffectedEvidenceStatus =
			declared !== undefined && AFFECTED_STATUS_SET.has(declared)
				? declared === "known" && !hasPopulation
					? "unavailable"
					: declared
				: hasPopulation
					? "known"
					: "unavailable"
		const incomingPartition = affectedStatus === "known" ? partitionAffectedRefs(rec.affectedRefs) : null
		if (transitionId !== null) {
			const seen = committedByIdentity.get(transitionId)
			if (seen !== undefined) {
				if (
					seen.before !== rec.beforeRevision ||
					seen.after !== rec.afterRevision ||
					seen.eventClass !== eventClass ||
					seen.family !== rec.family
				) {
					conflict = true
					conflicts += 1
					addReason("conflicting_committed_identity")
					return
				}
				// Conflicting OBSERVED affected metadata within the bounded
				// identity window is classified as a conflict and NEVER used to
				// overwrite (or upgrade) the retained evidence. Identities that
				// were already omitted are not claimed as exactly re-checked.
				const incomingKeys = incomingPartition?.admitted ?? []
				const incomingOmitted = incomingPartition?.omitted ?? 0
				if (
					seen.affectedStatus !== affectedStatus ||
					seen.affectedOmitted !== incomingOmitted ||
					seen.affectedKeys.length !== incomingKeys.length ||
					seen.affectedKeys.some((k, i) => k !== incomingKeys[i])
				) {
					conflict = true
					conflicts += 1
					addReason("conflicting_committed_identity")
					return
				}
				duplicates += 1
				return
			}
		}
		const bounded = affectedStatus === "known" ? aliasAffectedRefs(rec.affectedRefs) : { aliases: [], omitted: 0, keys: [] }
		if (transitionId !== null) {
			committedByIdentity.set(transitionId, {
				before: rec.beforeRevision,
				after: rec.afterRevision,
				eventClass,
				family: rec.family,
				affectedStatus,
				affectedKeys: [...bounded.keys],
				affectedOmitted: bounded.omitted,
			})
		}
		push({
			exported: {
				ordinal: 0,
				eventClass,
				family: rec.family,
				beforeRevision: rec.beforeRevision,
				afterRevision: rec.afterRevision,
				candidateRevision: null,
				transitionAlias: transitionId === null ? null : aliasForIdentity(transitionId),
				identityStatus: transitionId === null ? "unavailable" : "present",
				attemptAlias: null,
				affectedRefs: bounded.aliases,
				affectedRefsOmitted: bounded.omitted,
				affectedStatus,
			},
			transitionId,
			attemptId: null,
			refKeys: bounded.keys,
			eventClass,
			family: rec.family,
			beforeRevision: rec.beforeRevision,
			afterRevision: rec.afterRevision,
			affectedStatus,
			affectedOmitted: bounded.omitted,
		})
	}

	const recordNonCommitted: TwlEvolutionTimelineRecorder["recordNonCommitted"] = (rec) => {
		deliveries += 1
		const attemptId = rec.attemptId ?? null
		if (rec.candidateRevision != null) addReason("candidate_revision_separately_typed")
		push({
			exported: {
				ordinal: 0,
				eventClass: rec.eventClass,
				family: rec.family,
				beforeRevision: rec.beforeRevision,
				afterRevision: rec.afterRevision,
				candidateRevision: rec.candidateRevision ?? null,
				transitionAlias: null,
				identityStatus: "unavailable",
				attemptAlias: attemptId === null ? null : aliasForAttempt(attemptId),
				affectedRefs: [],
				affectedRefsOmitted: 0,
				// A refusal / unresolved / non-persisted attempt certifies NO
				// committed delta at all — explicitly not applicable.
				affectedStatus: "not_applicable",
			},
			// A non-committed observation NEVER enters the committed identity
			// index; it can never certify or de-duplicate a commit.
			transitionId: null,
			attemptId,
			refKeys: [],
			eventClass: rec.eventClass,
			family: rec.family,
			beforeRevision: rec.beforeRevision,
			afterRevision: rec.afterRevision,
			affectedStatus: "not_applicable",
			affectedOmitted: 0,
		})
	}

	const recordBaselineLoaded: TwlEvolutionTimelineRecorder["recordBaselineLoaded"] = (rec) => {
		deliveries += 1
		// A restored baseline establishes the current committed revision only; it
		// makes NO statement about prior commits. Mark the restore prefix so a
		// window built on it never claims complete task history.
		restoredBaseline = true
		addReason("restored_baseline_prior_history_unknown")
		push({
			exported: {
				ordinal: 0,
				eventClass: "baseline_loaded",
				family: "restore_snapshot",
				beforeRevision: null,
				afterRevision: rec.revision,
				candidateRevision: null,
				transitionAlias: null,
				identityStatus: "unavailable",
				attemptAlias: null,
				affectedRefs: [],
				affectedRefsOmitted: 0,
				// A restored baseline establishes the current committed revision
				// only. It is NOT a commit and implies NO committed delta.
				affectedStatus: "not_applicable",
			},
			transitionId: null,
			attemptId: null,
			refKeys: [],
			eventClass: "baseline_loaded",
			family: "restore_snapshot",
			beforeRevision: null,
			afterRevision: rec.revision,
			affectedStatus: "not_applicable",
			affectedOmitted: 0,
		})
	}

	const markObserverFailed: TwlEvolutionTimelineRecorder["markObserverFailed"] = () => {
		observerFailed = true
		addReason("observer_failed")
	}

	const unavailable = (reason: string): TwlEvolutionTimelineUnavailable => ({
		available: false,
		schemaVersion: TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION,
		reason,
		// Detached copy: the caller can never mutate the recorder's scope.
		scope: { ...scope },
	})

	const freeze: TwlEvolutionTimelineRecorder["freeze"] = (cut) => {
		try {
			// ---- Validate the snapshot cut (R02). ----
			if (cut.snapshotOrigin === "unavailable" || cut.snapshotRevision === null) {
				// No snapshot can be established: this is an OUTER unavailable
				// result (non-emittable), never a window with contradictory zero
				// counts and never a known-empty history claim.
				return unavailable("snapshot_unavailable")
			}
			const snapshotRevision = cut.snapshotRevision
			const retained = ring.slice()
			// Cut validation: no certified revision beyond the captured cut and no
			// later observation beyond the capture ordinal cut.
			let cutInvalid = false
			for (const e of retained) {
				if (cut.observationOrdinalCut !== undefined && e.exported.ordinal > cut.observationOrdinalCut) cutInvalid = true
				if (
					(e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled") &&
					((e.afterRevision !== null && e.afterRevision > snapshotRevision) ||
						(e.beforeRevision !== null && e.beforeRevision > snapshotRevision))
				) {
					cutInvalid = true
				}
			}
			if (cutInvalid) return unavailable("snapshot_cut_mismatch")
			const base = buildBase(cut, retained, snapshotRevision)
			return finishBudget(base, exportByteBudget)
		} catch {
			return unavailable("freeze_failed")
		}
	}

	const buildBase = (
		cut: TwlEvolutionCut,
		retained: readonly InternalEvent[],
		snapshotRevision: number,
	): TwlEvolutionTimelineWindow => {
		const committed = retained.filter(
			(e) => e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled",
		)
		const presentIdentities = new Set<string>()
		let commitsWithoutIdentity = 0
		for (const e of committed) {
			if (e.transitionId !== null) presentIdentities.add(e.transitionId)
			else commitsWithoutIdentity += 1
		}
		const uniqueCommits = presentIdentities.size
		// ---- Certified contiguous committed chain analysis (R02/R03). ----
		// The authority advances a non-restore committed revision by exactly +1
		// (elm-bridge revision continuity: non-restore revision is base or
		// base+1; coordinator commitCandidate commits only when the revision
		// advances; reconciliation requires durable.revision === previous+1). A
		// complete chain therefore needs every committed event to be a +1
		// successor of the previous one, an observed origin at revision 0 and an
		// observed endpoint exactly at the captured snapshot cut.
		let chainOk = true
		let previousAfter: number | null = null
		for (const e of committed) {
			const before = e.beforeRevision
			const after = e.afterRevision
			if (before === null || after === null) {
				chainOk = false
				addReason("commit_endpoint_unobserved")
				continue
			}
			if (after !== before + 1) {
				chainOk = false
				addReason("commit_chain_non_successor")
			}
			if (previousAfter !== null && before !== previousAfter) {
				chainOk = false
				addReason("commit_chain_gap")
			}
			previousAfter = after
		}
		const hasCommitted = committed.length > 0
		const observedStart = hasCommitted ? committed[0]!.beforeRevision : snapshotRevision === 0 ? 0 : null
		const observedEnd = hasCommitted ? committed[committed.length - 1]!.afterRevision : snapshotRevision === 0 ? 0 : null
		const startRevision = observedStart
		const endRevision = observedEnd
		const missingStart = observedStart === null || observedStart !== 0
		const missingEnd = observedEnd === null || observedEnd !== snapshotRevision
		if (missingStart) addReason(hasCommitted ? "unobserved_prefix" : "unknown_origin")
		if (missingEnd) addReason("unobserved_suffix")
		const identityComplete = commitsWithoutIdentity === 0

		let status: TwlEvolutionCoverageStatus
		if (conflict) status = "conflicting"
		else if (observerFailed) status = "observer_failed"
		else if (evicted > 0) status = "retention_truncated"
		else if (restoredBaseline) status = "partial_history"
		else if (!hasCommitted && retained.length === 0 && snapshotRevision === 0) status = "known_empty"
		else if (!chainOk || missingStart || missingEnd || !identityComplete) status = "partial_history"
		else status = "complete_window"
		const unavailableStatus = status === "conflicting" || status === "observer_failed"
		if (evicted > 0) addReason("dedup_retained_window_only")
		if (!identityComplete) addReason("unique_commit_identity_unavailable")

		// ACT-CLINEMM-RCT-01-C1-C1-C1 (R05-A) — TRUTHFUL structural origin.
		// The historical FIRST substantive decomposition is certified ONLY when the
		// ADMITTED PREFIX THROUGH that event is justified: contiguous authoritative
		// commits (+1 successors) from revision 0, known transition identities on
		// every prefix event, and no unresolved loss/conflict/observer failure
		// invalidating that prefix. Otherwise the retained decomposition is at best
		// the EARLIEST RETAINED. A positive no-decomposition claim additionally
		// requires a COMPLETE authoritative whole-cut observation (never merely a
		// known original start, which a missing suffix can invalidate).
		let firstSubstantiveIndex = -1
		for (let i = 0; i < committed.length; i += 1) {
			if (SUBSTANTIVE_DECOMPOSITION_FAMILIES.has(committed[i]!.family)) {
				firstSubstantiveIndex = i
				break
			}
		}
		let prefixThroughOriginal = false
		if (firstSubstantiveIndex >= 0 && evicted === 0 && !restoredBaseline && !conflict && !observerFailed) {
			prefixThroughOriginal = true
			let previousAfter: number | null = null
			for (let i = 0; i <= firstSubstantiveIndex; i += 1) {
				const e = committed[i]!
				if (
					e.beforeRevision === null ||
					e.afterRevision === null ||
					e.afterRevision !== e.beforeRevision + 1 ||
					(i === 0 && e.beforeRevision !== 0) ||
					(previousAfter !== null && e.beforeRevision !== previousAfter) ||
					e.transitionId === null
				) {
					prefixThroughOriginal = false
					break
				}
				previousAfter = e.afterRevision
			}
		}
		const hasObservedDecomposition = firstSubstantiveIndex >= 0
		const observationComplete = status === "complete_window" || status === "known_empty"
		const originToken: TwlEvolutionOriginStatus = hasObservedDecomposition
			? prefixThroughOriginal
				? "origin_known_original"
				: "origin_earliest_retained"
			: observationComplete
				? "origin_no_decomposition_observed"
				: "origin_unknown_prior_history"

		let taskHistory: TwlEvolutionTaskHistory
		if (unavailableStatus) taskHistory = "unavailable"
		else if (restoredBaseline || evicted > 0 || !chainOk || missingStart || missingEnd || !identityComplete)
			taskHistory = "partial"
		else taskHistory = "complete"
		// Emitted coverage is separated from observation coverage; at build
		// time nothing has been omitted yet, so they start equal.
		const emittedHistory: TwlEvolutionTaskHistory = taskHistory

		let uniqueCommitExactness: TwlEvolutionCoverage["uniqueCommits"]
		if (unavailableStatus) uniqueCommitExactness = "unavailable"
		else if (commitsWithoutIdentity > 0) uniqueCommitExactness = "lower_bound"
		else uniqueCommitExactness = "exact"

		const preExportRetained = retained.length
		const events = retained.map((e) => cloneEvent(e.exported))
		const lowerOrdinal = events.length > 0 ? events[0]!.ordinal : null
		const upperOrdinal = events.length > 0 ? events[events.length - 1]!.ordinal : null
		return {
			available: true,
			schemaVersion: TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION,
			// Detached copy: the caller can never mutate the recorder's scope.
			scope: { ...scope },
			snapshotRevision,
			snapshotOrigin: underOrigin(cut),
			startRevision,
			endRevision,
			lowerOrdinal,
			upperOrdinal,
			events,
			counts: {
				deliveries,
				duplicates,
				conflicts,
				uniqueEvents: preExportRetained + evicted,
				uniqueCommits,
				commitsWithoutIdentity,
				retained: preExportRetained,
				emittedEvents: events.length,
				omittedForExport: 0,
				evicted,
			},
			coverage: {
				timelineObservation: status,
				taskHistory,
				emittedHistory,
				eventFamilies: retained.length > 0 ? "partial" : unavailableStatus ? "unavailable" : "observed",
				dedup: unavailableStatus ? "unavailable" : "retained_window",
				uniqueCommits: uniqueCommitExactness,
				graphJoin: "unavailable",
				// The origin status token is REQUIRED envelope metadata and is
				// always present, on the full-fit fast path as well.
				reasons: [...reasons, originToken],
			},
			limits: {
				retainedCap,
				maxRetainedCap: TWL_EVOLUTION_TIMELINE_MAX_RETAIN,
				exportByteBudget,
				absoluteExportByteCeiling: TWL_EVOLUTION_TIMELINE_ABSOLUTE_EXPORT_BYTES,
			},
			truncatedForExport: false,
		}
	}

	const underOrigin = (cut: TwlEvolutionCut): "live" | "retained" | "unavailable" => cut.snapshotOrigin

	return { recordCommitted, recordNonCommitted, recordBaselineLoaded, markObserverFailed, freeze }
}

function withEmission(
	window: TwlEvolutionTimelineWindow,
	keptEvents: readonly TwlEvolutionEvent[],
	preExportRetained: number,
	omitted: number,
): TwlEvolutionTimelineWindow {
	const events = keptEvents.map(cloneEvent)
	const lowerOrdinal = events.length > 0 ? events[0]!.ordinal : null
	const upperOrdinal = events.length > 0 ? events[events.length - 1]!.ordinal : null
	const truncated = omitted > 0
	const reasons = truncated
		? [...new Set([...window.coverage.reasons, "export_byte_budget_omitted", "emitted_history_truncated"])]
		: window.coverage.reasons.slice()
	// R04: a truncated emitted record NEVER presents full emitted history.
	// Separation: observation completeness (timelineObservation) is preserved
	// while the EMITTED task-history claim is downgraded to partial.
	const downgrade = (h: TwlEvolutionTaskHistory): TwlEvolutionTaskHistory => (truncated && h === "complete" ? "partial" : h)
	return {
		...window,
		// Detached copy: the caller can never mutate the recorder's scope.
		scope: { ...window.scope },
		events,
		lowerOrdinal,
		upperOrdinal,
		counts: {
			...window.counts,
			retained: preExportRetained,
			emittedEvents: events.length,
			omittedForExport: omitted,
		},
		coverage: {
			...window.coverage,
			taskHistory: downgrade(window.coverage.taskHistory),
			emittedHistory: downgrade(window.coverage.emittedHistory),
			reasons,
		},
		truncatedForExport: truncated,
	}
}

/**
 * Apply the exact whole-record UTF-8 byte budget deterministically (R01).
 *
 * The budget covers the ENTIRE subrecord (scope, counts, coverage, reasons,
 * limits and events). Oldest events are dropped first; the conservation
 * `retained = emittedEvents + omittedForExport` holds at every step. If even
 * the empty-events envelope cannot fit, an `unavailable` result is returned —
 * NO timeline subrecord may be emitted for it (never an oversized object).
 */
/**
 * ACT-CLINEMM-RCT-01 W4 (R05) — deterministic RETENTION PRIORITY for the export
 * byte budget, replacing tail-only (oldest-first) suppression.
 *
 * The predecessor dropped the OLDEST events first, so a saturated export lost
 * the single most load-bearing structural anchor — the FIRST acknowledged
 * decomposition — and any early critical refusal/recovery anchor, keeping only
 * the most recent noise. This selector protects:
 *
 *   1. the FIRST acknowledged/reconciled decomposition (structural origin);
 *   2. the LATEST critical refusal / unresolved-recovery anchor;
 *   3. then the most recent eligible events, deterministic on ordinal;
 *
 * and emits the selected records in ascending ordinal order. Only event
 * SELECTION is prioritised; counts/coverage accounting is unchanged.
 */
/**
 * ACT-CLINEMM-RCT-01-C1 (R05) — the SUBSTANTIVE decomposition families.
 *
 * An ORIGINAL DECOMPOSITION anchor is an actual substantive structural
 * decomposition, and ONLY that. `initialize` and `restore_snapshot` are
 * structural ESTABLISHMENT / baseline facts: they are never a decomposition,
 * so a later real breakdown must outrank an initialization. Membership is
 * derived from the authority's own operation family, never from free-form text.
 */
const SUBSTANTIVE_DECOMPOSITION_FAMILIES: ReadonlySet<TwlEvolutionOperationFamily> = new Set<TwlEvolutionOperationFamily>([
	"propose_breakdown",
	"decompose_item",
	"admit_relative_obligation",
])

/**
 * ACT-CLINEMM-RCT-01-C1 (R05) — refused / unresolved / recovery-class events.
 * This is ONE critical anchor class, kept DISTINCT from the terminal class so a
 * later terminal-style event can never evict an earlier refusal.
 */
const CRITICAL_REFUSAL_RECOVERY_CLASSES: ReadonlySet<TwlEvolutionEventClass> = new Set<TwlEvolutionEventClass>([
	"refused",
	"commit_unresolved",
	"reconciliation_not_applied",
	"reconciliation_unresolved",
	"not_persisted",
])

/**
 * ACT-CLINEMM-RCT-01-C1 (R05) — terminal-INTENT families. The family alone is
 * NOT proof of a terminal disposition: a terminal anchor additionally requires
 * an AUTHORITY-ESTABLISHED committed transition (acknowledged publication or
 * exact reconciled adoption). A refused/unresolved/not-persisted attempt of a
 * terminal family is a refusal/recovery observation, never terminal authority.
 */
const TERMINAL_INTENT_FAMILIES: ReadonlySet<TwlEvolutionOperationFamily> = new Set<TwlEvolutionOperationFamily>([
	"evaluate_completion",
	"cancel",
])

/** Anchor class identities, in FROZEN priority order. */
export type TwlEvolutionAnchorClass =
	| "structural_decomposition_origin"
	| "structural_decomposition_earliest_retained"
	| "latest_refusal_recovery"
	| "latest_terminal_transition"
	| "structural_decomposition_later"

const isCommittedClass = (c: TwlEvolutionEventClass): boolean => c === "committed_acknowledged" || c === "committed_reconciled"

/**
 * An AUTHORITY-ESTABLISHED terminal transition: an acknowledged publication or
 * an exact reconciled adoption of a terminal-intent family that actually
 * ADVANCED the committed revision by exactly +1. The operation family alone is
 * never sufficient — a refused/held/unresolved attempt, a non-persisted
 * observation or a non-advancing observation carries no terminal authority.
 */
function isAuthoritativeTerminalTransition(e: TwlEvolutionEvent): boolean {
	return (
		isCommittedClass(e.eventClass) &&
		TERMINAL_INTENT_FAMILIES.has(e.family) &&
		e.beforeRevision !== null &&
		e.afterRevision !== null &&
		e.afterRevision === e.beforeRevision + 1
	)
}

/**
 * ACT-CLINEMM-RCT-01-C1-C1 (R05-A) — bounded, deterministic retention anchor
 * plan. Pure function of the retained window and the observation's prefix
 * establishment, so the outcome is deterministic.
 *
 * Priority order is FROZEN (higher priority wins when compatible):
 *
 *   1. `structural_decomposition_origin` — the historical FIRST substantive
 *      decomposition, ONLY when the observation establishes the original
 *      prefix; otherwise `structural_decomposition_earliest_retained` at the
 *      same top priority (the first RETAINED one is never claimed historical).
 *   2. `latest_refusal_recovery` — the latest refusal / unresolved / recovery
 *      observation (kept SEPARATE from the terminal class).
 *   3. `latest_terminal_transition` — the latest AUTHORITY-ESTABLISHED
 *      terminal transition (see `isAuthoritativeTerminalTransition`).
 *   4. `structural_decomposition_later` — every other committed substantive
 *      decomposition, ascending ordinal.
 *
 * Remaining capacity is filled with the most recent remaining observations
 * (descending index). Feasibility is decided by the caller against the exact
 * complete candidate record; an anchor present here may still be infeasible.
 */
interface RetentionAnchorPlan {
	/** Priority-ordered anchor indices (each unique, disjoint classes). */
	readonly ordered: readonly number[]
	/** Which anchor classes were actually present in the retained window. */
	readonly present: ReadonlySet<TwlEvolutionAnchorClass>
}

function retentionAnchorPlan(events: readonly TwlEvolutionEvent[], prefixEstablished: boolean): RetentionAnchorPlan {
	const ordered: number[] = []
	const present = new Set<TwlEvolutionAnchorClass>()
	const take = (idx: number, cls: TwlEvolutionAnchorClass): void => {
		if (idx < 0 || ordered.includes(idx)) return
		ordered.push(idx)
		present.add(cls)
	}

	// 1. Structural decomposition: the FIRST committed substantive
	//    decomposition in the retained evidence. It is the historical origin
	//    only when the observation establishes the prefix that precedes it.
	let origin = -1
	for (let i = 0; i < events.length; i += 1) {
		const e = events[i]!
		if (isCommittedClass(e.eventClass) && SUBSTANTIVE_DECOMPOSITION_FAMILIES.has(e.family)) {
			origin = i
			break
		}
	}
	take(origin, prefixEstablished ? "structural_decomposition_origin" : "structural_decomposition_earliest_retained")

	// 2. Latest refusal / unresolved / recovery-class observation.
	let latestRefusal = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		if (CRITICAL_REFUSAL_RECOVERY_CLASSES.has(events[i]!.eventClass)) {
			latestRefusal = i
			break
		}
	}
	take(latestRefusal, "latest_refusal_recovery")

	// 3. Latest AUTHORITY-ESTABLISHED terminal transition.
	let latestTerminal = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		if (isAuthoritativeTerminalTransition(events[i]!)) {
			latestTerminal = i
			break
		}
	}
	take(latestTerminal, "latest_terminal_transition")

	// 4. Every other committed substantive decomposition, ascending ordinal.
	for (let i = 0; i < events.length; i += 1) {
		const e = events[i]!
		if (isCommittedClass(e.eventClass) && SUBSTANTIVE_DECOMPOSITION_FAMILIES.has(e.family) && !ordered.includes(i)) {
			take(i, "structural_decomposition_later")
		}
	}

	return { ordered, present }
}

/**
 * ACT-CLINEMM-RCT-01-C1-C1-C1 — index of the FIRST committed substantive
 * decomposition in an emitted event list, or -1 when none is present. This is
 * the SPECIFIC certified-original identity whose survival decides whether a
 * known/earliest origin token may still be claimed after selection/rebudget.
 */
function firstCommittedSubstantiveIndex(events: readonly TwlEvolutionEvent[]): number {
	for (let i = 0; i < events.length; i += 1) {
		const e = events[i]!
		if (isCommittedClass(e.eventClass) && SUBSTANTIVE_DECOMPOSITION_FAMILIES.has(e.family)) return i
	}
	return -1
}

/** The origin-status token carried by an already-built window. */
function retentionOriginTokenOf(window: TwlEvolutionTimelineWindow): TwlEvolutionOriginStatus {
	return TWL_EVOLUTION_ORIGIN_STATUSES.find((t) => window.coverage.reasons.includes(t)) ?? "origin_unknown_prior_history"
}

/**
 * Build the COMPLETE admissible emission candidate for a chosen index set.
 *
 * Required envelope metadata is computed for that exact emission BEFORE any
 * fit decision: exactly one origin-status token and — when anything is omitted
 * — the explicit priority outcome. A candidate that omits required metadata is
 * never admissible, so it can never be preferred to a truthful smaller one.
 */
function buildRetentionCandidate(
	window: TwlEvolutionTimelineWindow,
	keptIndices: readonly number[],
	plan: RetentionAnchorPlan,
	incomingToken: TwlEvolutionOriginStatus,
	preExportRetained: number,
	total: number,
	alreadyOmitted: number,
	originDecompositionIndex: number,
): TwlEvolutionTimelineWindow {
	const sorted = [...keptIndices].sort((a, b) => a - b)
	const keptEvents = sorted.map((i) => window.events[i]!)
	const omitted = alreadyOmitted + (total - keptEvents.length)
	const candidate = withEmission(window, keptEvents, preExportRetained, omitted)
	// R05-A-C1 — ORIGIN IDENTITY CONSERVATION (R3 / F-A2): a known/earliest
	// token is claimed ONLY when the SPECIFIC certified original decomposition
	// survives into this emission. A later retained decomposition can never
	// stand in for an omitted original, and an already-omitted/unknown origin is
	// never resurrected or upgraded.
	const originalKept = originDecompositionIndex >= 0 && sorted.includes(originDecompositionIndex)
	let originToken: TwlEvolutionOriginStatus
	switch (incomingToken) {
		case "origin_known_original":
			originToken = originalKept ? "origin_known_original" : "origin_omitted_for_export"
			break
		case "origin_earliest_retained":
			originToken = originalKept ? "origin_earliest_retained" : "origin_omitted_for_export"
			break
		case "origin_no_decomposition_observed":
			originToken = "origin_no_decomposition_observed"
			break
		case "origin_omitted_for_export":
			originToken = "origin_omitted_for_export"
			break
		default:
			originToken = "origin_unknown_prior_history"
			break
	}
	const anchorKept = sorted.some((i) => plan.ordered.includes(i))
	// R05-A-C1 — CURRENT PRIORITY OUTCOME (R4 / F-A3): strip any prior origin AND
	// prior priority-outcome tokens so exactly ONE appropriate CURRENT token is
	// emitted (never a stale contradictory token, never a duplicated current
	// token across a rebudget). Genuine observation/loss/cumulative-omission
	// reasons are preserved.
	const reasons: string[] = []
	for (const r of candidate.coverage.reasons) {
		if (TWL_EVOLUTION_ORIGIN_STATUSES.includes(r as TwlEvolutionOriginStatus)) continue
		if (r === "priority_retention_applied" || r === "priority_anchors_not_retained") continue
		reasons.push(r)
	}
	if (omitted > 0) reasons.push(anchorKept ? "priority_retention_applied" : "priority_anchors_not_retained")
	reasons.push(originToken)
	return { ...candidate, coverage: { ...candidate.coverage, reasons: [...new Set(reasons)] } }
}

/**
 * Apply the exact whole-record UTF-8 byte budget deterministically (R01/R05-A).
 *
 * POLICY (frozen, deterministic, executable):
 *   - Priority order: the anchor classes of `retentionAnchorPlan` in their
 *     frozen class order, then the remaining events most-recent-first.
 *   - Feasibility walk: starting from the empty emission, each priority-ordered
 *     event is tentatively included and the EXACT COMPLETE candidate record
 *     (events + conserved counts + required metadata, serialized as UTF-8) is
 *     measured against the cap. It is retained when it fits and SKIPPED when it
 *     does not — an individually infeasible higher-priority event never stops
 *     the walk, so affordable lower-priority evidence is still selected.
 *   - A higher-priority event that fits keeps its place: the walk never evicts
 *     an earlier compatible choice (no global-optimality claim is made).
 *   - The emitted set is returned in strictly ascending unique ordinal order,
 *     conserving `retained = emitted + omittedForExport` (evicted counts stay
 *     separate).
 *   - If the truthful minimum (empty) envelope cannot fit, a typed `unavailable`
 *     result is returned — never an oversized or metadata-stripped object.
 *
 * The outcome is a pure function of the window and the cap; re-applying a cap
 * can only omit more (already-omitted events are never restored).
 */
export function applyEvolutionTimelineBudget(window: TwlEvolutionTimelineWindow, byteBudget: number): TwlEvolutionTimelineResult {
	const budget = clampTimelineExportBudget(byteBudget)
	if (window.available !== true) return window
	if (exactUtf8ByteLength(window) <= budget) return window
	const preExportRetained = window.counts.retained
	const total = window.events.length
	const alreadyOmitted = Math.max(0, preExportRetained - total)
	const incomingToken = retentionOriginTokenOf(window)
	const prefixEstablished = incomingToken === "origin_known_original" || incomingToken === "origin_no_decomposition_observed"
	const originDecompositionIndex = firstCommittedSubstantiveIndex(window.events)
	const plan = retentionAnchorPlan(window.events, prefixEstablished)
	const priority: number[] = [...plan.ordered]
	for (let i = total - 1; i >= 0; i -= 1) {
		if (!priority.includes(i)) priority.push(i)
	}
	const candidateFor = (chosen: readonly number[]): TwlEvolutionTimelineWindow =>
		buildRetentionCandidate(
			window,
			chosen,
			plan,
			incomingToken,
			preExportRetained,
			total,
			alreadyOmitted,
			originDecompositionIndex,
		)
	// Minimum truthful envelope first: below it there is NO admissible record.
	if (exactUtf8ByteLength(candidateFor([])) > budget) {
		return {
			available: false,
			schemaVersion: window.schemaVersion,
			reason: "export_budget_exceeds_minimum_envelope",
			// Detached copy: the caller can never mutate the recorder's scope.
			scope: { ...window.scope },
		}
	}
	const chosen: number[] = []
	for (const idx of priority) {
		const tentative = [...chosen, idx]
		if (exactUtf8ByteLength(candidateFor(tentative)) <= budget) chosen.push(idx)
	}
	return candidateFor(chosen)
}

const finishBudget = applyEvolutionTimelineBudget

/** Serialize a frozen window to its exact canonical JSON string. */
export function serializeTwlEvolutionTimelineWindow(window: TwlEvolutionTimelineWindow): string {
	return JSON.stringify(window)
}
