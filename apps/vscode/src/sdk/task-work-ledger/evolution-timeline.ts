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
		readonly affectedRefs?: readonly string[]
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
		{ before: number | null; after: number | null; eventClass: TwlEvolutionEventClass; family: TwlEvolutionOperationFamily }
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

	// Present affected references as capture-local injective aliases. Raw
	// model-authored text is NEVER emitted; an over-long / blank reference is
	// treated as unjoinable and omitted (counted), with graphJoin unavailable.
	const aliasRefs = (refs: readonly string[] | undefined): { aliases: string[]; omitted: number; keys: string[] } => {
		if (refs === undefined || refs.length === 0) return { aliases: [], omitted: 0, keys: [] }
		const aliases: string[] = []
		const keys: string[] = []
		let omitted = 0
		for (const raw of refs) {
			if (aliases.length >= TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS) {
				omitted += 1
				continue
			}
			if (typeof raw !== "string" || raw.length === 0 || raw.length > TWL_EVOLUTION_TIMELINE_MAX_RAW_REF_CHARS) {
				omitted += 1
				addReason("affected_reference_unjoinable")
				continue
			}
			let entry = refAliases.get(raw)
			if (entry === undefined) {
				refAliasCounter += 1
				entry = { alias: `rf-${refAliasCounter}`, count: 0 }
				refAliases.set(raw, entry)
			}
			entry.count += 1
			aliases.push(entry.alias)
			keys.push(raw)
		}
		return { aliases, omitted, keys }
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
				duplicates += 1
				return
			}
			committedByIdentity.set(transitionId, {
				before: rec.beforeRevision,
				after: rec.afterRevision,
				eventClass,
				family: rec.family,
			})
		}
		const bounded = aliasRefs(rec.affectedRefs)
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
			},
			transitionId,
			attemptId: null,
			refKeys: bounded.keys,
			eventClass,
			family: rec.family,
			beforeRevision: rec.beforeRevision,
			afterRevision: rec.afterRevision,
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
			},
			transitionId: null,
			attemptId: null,
			refKeys: [],
			eventClass: "baseline_loaded",
			family: "restore_snapshot",
			beforeRevision: null,
			afterRevision: rec.revision,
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
				reasons: [...reasons],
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
const STRUCTURAL_DECOMPOSITION_FAMILIES: ReadonlySet<TwlEvolutionOperationFamily> = new Set<TwlEvolutionOperationFamily>([
	"initialize",
	"restore_snapshot",
	"propose_breakdown",
	"decompose_item",
	"admit_relative_obligation",
])

const CRITICAL_NON_COMMITTED_CLASSES: ReadonlySet<TwlEvolutionEventClass> = new Set<TwlEvolutionEventClass>([
	"refused",
	"commit_unresolved",
	"reconciliation_not_applied",
	"reconciliation_unresolved",
	"not_persisted",
])

const CRITICAL_TERMINAL_FAMILIES: ReadonlySet<TwlEvolutionOperationFamily> = new Set<TwlEvolutionOperationFamily>([
	"evaluate_completion",
	"cancel",
])

/** Anchor event indices in priority order (structural origin, latest critical). */
function retentionAnchorIndices(events: readonly TwlEvolutionEvent[]): number[] {
	const anchors: number[] = []
	let firstDecomposition = -1
	for (let i = 0; i < events.length; i += 1) {
		const e = events[i]!
		const committed = e.eventClass === "committed_acknowledged" || e.eventClass === "committed_reconciled"
		if (committed && STRUCTURAL_DECOMPOSITION_FAMILIES.has(e.family)) {
			firstDecomposition = i
			break
		}
	}
	if (firstDecomposition >= 0) anchors.push(firstDecomposition)
	let latestCritical = -1
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const e = events[i]!
		if (CRITICAL_NON_COMMITTED_CLASSES.has(e.eventClass) || CRITICAL_TERMINAL_FAMILIES.has(e.family)) {
			latestCritical = i
			break
		}
	}
	if (latestCritical >= 0 && !anchors.includes(latestCritical)) anchors.push(latestCritical)
	return anchors
}

/**
 * Deterministically select `keptCount` events: protected anchors first, then the
 * most recent remaining events; returned in ascending ordinal (index) order.
 */
function selectRetainedByPriority(
	events: readonly TwlEvolutionEvent[],
	anchors: readonly number[],
	keptCount: number,
): TwlEvolutionEvent[] {
	if (keptCount <= 0) return []
	const chosen = new Set<number>()
	for (const idx of anchors) {
		if (chosen.size >= keptCount) break
		chosen.add(idx)
	}
	for (let i = events.length - 1; i >= 0 && chosen.size < keptCount; i -= 1) {
		if (!chosen.has(i)) chosen.add(i)
	}
	return [...chosen].sort((a, b) => a - b).map((i) => events[i]!)
}

export function applyEvolutionTimelineBudget(window: TwlEvolutionTimelineWindow, byteBudget: number): TwlEvolutionTimelineResult {
	const budget = clampTimelineExportBudget(byteBudget)
	if (window.available !== true) return window
	if (exactUtf8ByteLength(window) <= budget) return window
	const preExportRetained = window.counts.retained
	const total = window.events.length
	const alreadyOmitted = Math.max(0, preExportRetained - total)
	const anchors = retentionAnchorIndices(window.events)
	for (let kept = total; kept >= 0; kept -= 1) {
		const keptEvents = selectRetainedByPriority(window.events, anchors, kept)
		const omitted = alreadyOmitted + (total - keptEvents.length)
		const candidate = withEmission(window, keptEvents, preExportRetained, omitted)
		if (anchors.length > 0 && omitted > 0 && anchors.some((idx) => window.events[idx] !== undefined)) {
			// Priority retention kept at least one structural/critical anchor while
			// omitting events in between — the emitted coverage is non-contiguous.
			const keptIndices = new Set<number>(keptEvents.map((e) => e.ordinal))
			const anchorKept = anchors.some((idx) => {
				const e = window.events[idx]
				return e !== undefined && keptIndices.has(e.ordinal)
			})
			if (anchorKept) {
				const reasons = candidate.coverage.reasons.includes("priority_retention_applied")
					? candidate.coverage.reasons
					: [...candidate.coverage.reasons, "priority_retention_applied"]
				const withReasons: TwlEvolutionTimelineWindow = { ...candidate, coverage: { ...candidate.coverage, reasons } }
				if (exactUtf8ByteLength(withReasons) <= budget) return withReasons
			}
		}
		if (exactUtf8ByteLength(candidate) <= budget) return candidate
	}
	return {
		available: false,
		schemaVersion: window.schemaVersion,
		reason: "export_budget_exceeds_minimum_envelope",
		// Detached copy: the caller can never mutate the recorder's scope.
		scope: { ...window.scope },
	}
}

const finishBudget = applyEvolutionTimelineBudget

/** Serialize a frozen window to its exact canonical JSON string. */
export function serializeTwlEvolutionTimelineWindow(window: TwlEvolutionTimelineWindow): string {
	return JSON.stringify(window)
}
