/**
 * ACT-CLINEMM-TDP-02-COMMITTED-DECOMPOSITION-EVOLUTION-TIMELINE-01.
 *
 * THE BOUNDED, PRIVACY-SAFE COMMITTED DECOMPOSITION EVOLUTION TIMELINE.
 *
 * WHAT THIS IS
 * ------------
 * A bounded, immutable observation window over the COMMITTED transitions the
 * task-work-ledger coordinator actually published. It exists because the
 * terminal graph is not a history: the same final snapshot can be reached by
 * many distinct committed histories (initial breakdown vs additive breakdown,
 * selection, checkpoint, settlement, recovery adoption). The timeline preserves
 * those differences as bounded STRUCTURAL evidence instead of inferring them
 * from final counters, conversational text or the UI.
 *
 * WHAT IT IS NOT
 * --------------
 *   - It is NOT a transition authority. It never decides, defers or alters any
 *     transition. Every value it records is taken from an authority value the
 *     coordinator has already established (an acknowledged publication, an
 *     exact readback adoption, a kernel refusal, ...).
 *   - It is NOT durable history. Retention is an in-memory bounded ring. The
 *     absence of an early prefix is an EXPLICIT coverage state, never a
 *     fabricated zero and never a claim of complete task history.
 *   - It contains NO raw model text, NO raw operation payload, NO recovery key,
 *     NO free-form error string. Only allowlisted operation FAMILIES and
 *     bounded opaque identifiers cross the boundary.
 *
 * UNAVAILABLE IS NOT ZERO
 * -----------------------
 * A record that could not be observed is `null` with an explicit reason, never
 * a zero. An empty window produced by an armed observer that genuinely saw
 * nothing is `known_empty`, which is DISTINCT from `unavailable`.
 */

/**
 * The timeline record schema version.
 *
 * A dedicated subrecord carries its OWN schema version so a legacy allocation
 * evidence record (schema 1, no timeline) remains readable: a record with no
 * timeline is `timeline-unavailable`, never an empty timeline tied to a
 * fictitious snapshot.
 */
export const TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION = 1

/** Default bounded events retained in the in-memory ring. */
export const TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN = 256
/** Hard ceiling on retained events — a configured retain can never exceed it. */
export const TWL_EVOLUTION_TIMELINE_MAX_RETAIN = 1024
/** Default exact whole-record UTF-8 byte budget for an export. */
export const TWL_EVOLUTION_TIMELINE_DEFAULT_EXPORT_BYTES = 32 * 1024
/** Absolute ceiling on the export byte budget. */
export const TWL_EVOLUTION_TIMELINE_ABSOLUTE_EXPORT_BYTES = 128 * 1024

/** The maximum number of item/affected references carried on one event. */
export const TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS = 8
/** The maximum characters of any opaque alias retained on an event. */
export const TWL_EVOLUTION_TIMELINE_MAX_ALIAS_CHARS = 64

/**
 * The typed event classes.
 *
 * These are a DISJOINT taxonomy on purpose: only the two `committed_*` classes
 * are certified commits. A refusal, a non-persistence, an unresolved attempt or
 * a loaded baseline can NEVER be classified as a committed transition.
 */
export type TwlEvolutionEventClass =
	| "committed_acknowledged"
	| "committed_reconciled"
	| "refused"
	| "not_persisted"
	| "commit_unresolved"
	| "reconciliation_not_applied"
	| "reconciliation_unresolved"
	| "baseline_loaded"

// ---------------------------------------------------------------------------
// Operation families (allowlisted). Mirrors the coordinator's real operation
// tags. Anything not in this allowlist collapses to `other` — verbatim
// free-form tag text is NEVER emitted.
// ---------------------------------------------------------------------------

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

/**
 * Map a raw coordinator operation tag to an allowlisted family.
 *
 * Any tag outside the allowlist collapses to `other` — the raw tag is never
 * copied through, so a malformed or adversarial tag cannot leak free text.
 */
export function classifyTwlOperationFamily(tag: string | null | undefined): TwlEvolutionOperationFamily {
	if (typeof tag !== "string") return "other"
	if (OPERATION_FAMILY_SET.has(tag)) return tag as TwlEvolutionOperationFamily
	return "other"
}

// ---------------------------------------------------------------------------
// Certified event (what is exported). `internal` holds the exact identity used
// for de-duplication that is never exported verbatim.
// ---------------------------------------------------------------------------

/** One exported, privacy-safe timeline event. */
export interface TwlEvolutionEvent {
	/** The observation ordinal at the serialized host boundary (never wall time). */
	readonly ordinal: number
	readonly eventClass: TwlEvolutionEventClass
	readonly family: TwlEvolutionOperationFamily
	/** The committed ledger revision BEFORE the transition, when known. */
	readonly beforeRevision: number | null
	/** The committed ledger revision AFTER the transition, when known. */
	readonly afterRevision: number | null
	/**
	 * A timeline-local opaque alias of the committed transition identity.
	 *
	 * This is a capture-local presentation (`tr-<n>`), NOT a proof of identity
	 * across projections. Cross-projection graph joins are reported unavailable.
	 */
	readonly transitionAlias: string | null
	/** Up to `MAX_EVENT_REFS` bounded affected-item aliases, when observed. */
	readonly affectedRefs: readonly string[]
	/** The affected-item aliases that were truncated off this event. */
	readonly affectedRefsOmitted: number
}

/** The internal record: the exported event plus the exact identity used for
 * de-duplication, which is NEVER exported. */
interface TwlEvolutionInternalEvent {
	readonly exported: TwlEvolutionEvent
	/** The exact committed transition identity (internal only). */
	readonly transitionId: string | null
	/** The exact before/after revisions, for conflict detection. */
	readonly beforeRevision: number | null
	readonly afterRevision: number | null
}

/**
 * Coverage status for the timeline observation window.
 *
 * `known_empty` (armed observer saw nothing) is DISTINCT from `unavailable`
 * (no observation existed). Neither is ever silently promoted to
 * `complete_history`.
 */
export type TwlEvolutionCoverageStatus =
	| "known_empty"
	| "complete_window"
	| "partial_history"
	| "retention_truncated"
	| "conflicting"
	| "observer_failed"
	| "unavailable"

export interface TwlEvolutionCoverage {
	readonly timelineObservation: TwlEvolutionCoverageStatus
	readonly eventFamilies: "observed" | "partial" | "unavailable"
	readonly dedup: "window_scoped" | "unavailable"
	readonly graphJoin: "unavailable"
	readonly reasons: readonly string[]
}

/** Counts partitioned by an explicit namespace (deliveries vs unique). */
export interface TwlEvolutionCounts {
	/** Every observation delivered to the sink, including duplicates. */
	readonly deliveries: number
	/** Unique non-duplicate events retained plus omitted. */
	readonly uniqueEvents: number
	/** Unique committed transition identities recorded (acknowledged + reconciled). */
	readonly uniqueCommits: number
	/** Events currently retained in the window. */
	readonly retained: number
	/** Events still in retention but omitted from the export for byte budget. */
	readonly omittedForExport: number
	/** Events evicted from the bounded ring and no longer retained. */
	readonly evicted: number
}

export interface TwlEvolutionScope {
	readonly sessionId: string
	readonly taskId: string
	/** A per-observer-lifetime epoch; distinguishes a re-bound observer. */
	readonly observationEpoch: string
}

export interface TwlEvolutionLimits {
	readonly retainedCap: number
	readonly maxRetainedCap: number
	readonly exportByteBudget: number
	readonly absoluteExportByteCeiling: number
}

/** The immutable observation window returned to a capture boundary. */
export interface TwlEvolutionTimelineWindow {
	readonly schemaVersion: number
	readonly scope: TwlEvolutionScope
	/** The committed ledger revision the window was frozen at, when known. */
	readonly snapshotRevision: number | null
	readonly snapshotOrigin: "live" | "retained" | "unavailable"
	/** The established start / end committed revisions, when known. */
	readonly startRevision: number | null
	readonly endRevision: number | null
	readonly lowerOrdinal: number | null
	readonly upperOrdinal: number | null
	readonly events: readonly TwlEvolutionEvent[]
	readonly counts: TwlEvolutionCounts
	readonly coverage: TwlEvolutionCoverage
	readonly limits: TwlEvolutionLimits
	/** True when the export dropped events for the byte budget (explicit loss). */
	readonly truncatedForExport: boolean
}

/**
 * The mutable, bounded observer owned by one coordinator.
 *
 * NOT intended to be exported as a type to consumers; the coordinator holds one
 * internally and freezes a `TwlEvolutionTimelineWindow` at capture time.
 */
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
		readonly eventClass: "refused" | "not_persisted" | "commit_unresolved" | "reconciliation_not_applied"
		readonly family: TwlEvolutionOperationFamily
		readonly beforeRevision: number | null
		readonly afterRevision: number | null
		readonly transitionId?: string | null
	}) => void
	readonly recordBaselineLoaded: (input: { readonly revision: number }) => void
	readonly markObserverFailed: (reason: string) => void
	readonly freeze: (input: {
		readonly snapshotRevision: number | null
		readonly snapshotOrigin: "live" | "retained" | "unavailable"
	}) => TwlEvolutionTimelineWindow
}

/**
 * A per-observer epoch generator. Bounded and opaque; it is a scope identity,
 * never a proof of anything else.
 */
let epochCounter = 0
function nextObservationEpoch(): string {
	epochCounter += 1
	return `evo-epoch-${epochCounter}`
}

/**
 * Create the bounded observer for one coordinator binding.
 *
 * The recorder is strictly observational: it holds no authority and its return
 * values are ignored by the coordinator. Its only mutable state is the bounded
 * ring and bounded de-dup index.
 */
export function createTwlEvolutionTimelineRecorder(input: {
	readonly sessionId: string
	readonly taskId: string
	readonly retainedCap?: number
	readonly exportByteBudget?: number
	readonly observationEpoch?: string
}): TwlEvolutionTimelineRecorder {
	const retainedCap = Math.max(
		1,
		Math.min(Math.floor(input.retainedCap ?? TWL_EVOLUTION_TIMELINE_DEFAULT_RETAIN), TWL_EVOLUTION_TIMELINE_MAX_RETAIN),
	)
	const exportByteBudget = Math.max(
		64,
		Math.min(
			Math.floor(input.exportByteBudget ?? TWL_EVOLUTION_TIMELINE_DEFAULT_EXPORT_BYTES),
			TWL_EVOLUTION_TIMELINE_ABSOLUTE_EXPORT_BYTES,
		),
	)
	const scope: TwlEvolutionScope = {
		sessionId: input.sessionId,
		taskId: input.taskId,
		observationEpoch: input.observationEpoch ?? nextObservationEpoch(),
	}

	const ring: TwlEvolutionInternalEvent[] = []
	// Bounded de-dup index by exact transition identity. Bounded by the ring:
	// we only track identities still retained, so the set cannot grow without
	// limit. A stale duplicate outside the window is treated as a new delivery
	// and counted as such (the dedup claim is explicitly window-scoped).
	const committedByIdentity = new Map<string, { before: number | null; after: number | null }>()
	const committedAliases = new Map<string, string>()
	let aliasCounter = 0

	let deliveries = 0
	let evicted = 0
	let conflict = false
	let observerFailed = false
	let ordinal = 0
	const reasons = new Set<string>()

	const evictIfNeeded = (): void => {
		while (ring.length > retainedCap) {
			const removed = ring.shift()
			if (removed === undefined) break
			evicted += 1
			if (removed.transitionId !== null) {
				committedByIdentity.delete(removed.transitionId)
				committedAliases.delete(removed.transitionId)
			}
		}
	}

	const aliasFor = (transitionId: string): string => {
		let alias = committedAliases.get(transitionId)
		if (alias === undefined) {
			aliasCounter += 1
			alias = `tr-${aliasCounter}`
			committedAliases.set(transitionId, alias)
		}
		return alias
	}

	const boundedRefs = (refs: readonly string[] | undefined): { refs: string[]; omitted: number } => {
		if (refs === undefined || refs.length === 0) return { refs: [], omitted: 0 }
		const capped = refs
			.slice(0, TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS)
			.map((ref) => String(ref).slice(0, TWL_EVOLUTION_TIMELINE_MAX_ALIAS_CHARS))
		return { refs: capped, omitted: Math.max(0, refs.length - TWL_EVOLUTION_TIMELINE_MAX_EVENT_REFS) }
	}

	const push = (event: TwlEvolutionInternalEvent): void => {
		ordinal += 1
		ring.push({
			...event,
			exported: { ...event.exported, ordinal },
		})
		evictIfNeeded()
	}

	const recordCommitted: TwlEvolutionTimelineRecorder["recordCommitted"] = (rec) => {
		deliveries += 1
		const transitionId = rec.transitionId
		// Exact-identity de-duplication. A repeated delivery of a KNOWN identical
		// commit is not a new commit; a conflicting identity at the same
		// transition is INVALID evidence, never silently merged.
		if (transitionId !== null) {
			const seen = committedByIdentity.get(transitionId)
			if (seen !== undefined) {
				if (seen.before !== rec.beforeRevision || seen.after !== rec.afterRevision) {
					conflict = true
					reasons.add("conflicting_committed_identity")
					return
				}
				// Idempotent repeat delivery: not a new commit, not a conflict.
				return
			}
			committedByIdentity.set(transitionId, { before: rec.beforeRevision, after: rec.afterRevision })
		}
		const bounded = boundedRefs(rec.affectedRefs)
		push({
			exported: {
				ordinal: 0,
				eventClass: rec.reconciled ? "committed_reconciled" : "committed_acknowledged",
				family: rec.family,
				beforeRevision: rec.beforeRevision,
				afterRevision: rec.afterRevision,
				transitionAlias: transitionId === null ? null : aliasFor(transitionId),
				affectedRefs: bounded.refs,
				affectedRefsOmitted: bounded.omitted,
			},
			transitionId,
			beforeRevision: rec.beforeRevision,
			afterRevision: rec.afterRevision,
		})
	}

	const recordNonCommitted: TwlEvolutionTimelineRecorder["recordNonCommitted"] = (rec) => {
		deliveries += 1
		push({
			exported: {
				ordinal: 0,
				eventClass: rec.eventClass,
				family: rec.family,
				beforeRevision: rec.beforeRevision,
				afterRevision: rec.afterRevision,
				transitionAlias: rec.transitionId == null ? null : aliasFor(rec.transitionId),
				affectedRefs: [],
				affectedRefsOmitted: 0,
			},
			// A non-committed observation never enters the committed identity
			// index: it can never certify or de-duplicate a commit.
			transitionId: null,
			beforeRevision: rec.beforeRevision,
			afterRevision: rec.afterRevision,
		})
	}

	const recordBaselineLoaded: TwlEvolutionTimelineRecorder["recordBaselineLoaded"] = (rec) => {
		deliveries += 1
		push({
			exported: {
				ordinal: 0,
				eventClass: "baseline_loaded",
				family: "restore_snapshot",
				beforeRevision: null,
				afterRevision: rec.revision,
				transitionAlias: null,
				affectedRefs: [],
				affectedRefsOmitted: 0,
			},
			// A loaded baseline is NOT a commit and never enters the identity index.
			transitionId: null,
			beforeRevision: null,
			afterRevision: rec.revision,
		})
	}

	const markObserverFailed: TwlEvolutionTimelineRecorder["markObserverFailed"] = () => {
		observerFailed = true
		reasons.add("observer_failed")
	}

	const freeze: TwlEvolutionTimelineRecorder["freeze"] = (cut) => {
		const retained = ring.slice()
		const commits = retained.filter(
			(e) => e.exported.eventClass === "committed_acknowledged" || e.exported.eventClass === "committed_reconciled",
		)
		const uniqueCommits = new Set(commits.map((e) => e.transitionId ?? `anon-${e.exported.ordinal}`)).size
		const startRevision = retained.length > 0 ? (retained[0]?.exported.beforeRevision ?? null) : null
		const endRevision = retained.length > 0 ? (retained[retained.length - 1]?.exported.afterRevision ?? null) : null

		const timelineObservation: TwlEvolutionCoverageStatus = conflict
			? "conflicting"
			: observerFailed
				? "observer_failed"
				: evicted > 0
					? "retention_truncated"
					: retained.length === 0
						? "known_empty"
						: "complete_window"
		if (cut.snapshotOrigin === "unavailable") reasons.add("snapshot_unavailable")

		const baseWindow: Omit<TwlEvolutionTimelineWindow, "events" | "truncatedForExport"> = {
			schemaVersion: TWL_EVOLUTION_TIMELINE_SCHEMA_VERSION,
			scope,
			snapshotRevision: cut.snapshotRevision,
			snapshotOrigin: cut.snapshotOrigin,
			startRevision,
			endRevision,
			lowerOrdinal: retained.length > 0 ? (retained[0]?.exported.ordinal ?? null) : null,
			upperOrdinal: retained.length > 0 ? (retained[retained.length - 1]?.exported.ordinal ?? null) : null,
			counts: {
				deliveries,
				uniqueEvents: retained.length + evicted,
				uniqueCommits,
				retained: retained.length,
				omittedForExport: 0,
				evicted,
			},
			coverage: {
				timelineObservation,
				eventFamilies: retained.length > 0 ? "partial" : "unavailable",
				dedup: "window_scoped",
				graphJoin: "unavailable",
				reasons: [...reasons],
			},
			limits: {
				retainedCap,
				maxRetainedCap: TWL_EVOLUTION_TIMELINE_MAX_RETAIN,
				exportByteBudget,
				absoluteExportByteCeiling: TWL_EVOLUTION_TIMELINE_ABSOLUTE_EXPORT_BYTES,
			},
		}

		const exportedEvents = retained.map((e) => e.exported)
		return applyEvolutionTimelineBudget(
			{ ...baseWindow, events: exportedEvents, truncatedForExport: false },
			exportByteBudget,
		)
	}

	return { recordCommitted, recordNonCommitted, recordBaselineLoaded, markObserverFailed, freeze }
}

/**
 * The exact UTF-8 serialized byte length of a value.
 */
export function exactUtf8ByteLength(value: unknown): number {
	const serialized = JSON.stringify(value)
	// TextEncoder is available in both Node and the VS Code extension host.
	return new TextEncoder().encode(serialized).length
}

/**
 * Apply the exact whole-record UTF-8 byte budget DETERMINISTICALLY.
 *
 * The budget covers the ENTIRE subrecord: metadata, reasons and omission
 * counts. When it is exceeded we drop the OLDEST exported events until the
 * record fits, recording the exact number dropped (`omittedForExport`). If even
 * the MINIMUM envelope (no events) does not fit, the record fails closed to a
 * typed `unavailable` reason rather than silently exceeding the budget.
 */
export function applyEvolutionTimelineBudget(window: TwlEvolutionTimelineWindow, byteBudget: number): TwlEvolutionTimelineWindow {
	if (exactUtf8ByteLength(window) <= byteBudget) return window

	const retainedEvents = window.events.slice()
	let dropped = 0
	while (retainedEvents.length > 0) {
		const candidate: TwlEvolutionTimelineWindow = {
			...window,
			events: retainedEvents,
			counts: { ...window.counts, omittedForExport: dropped },
			coverage: {
				...window.coverage,
				timelineObservation:
					window.coverage.timelineObservation === "complete_window"
						? "retention_truncated"
						: window.coverage.timelineObservation,
			},
			truncatedForExport: dropped > 0,
		}
		if (exactUtf8ByteLength(candidate) <= byteBudget) return candidate
		retainedEvents.shift()
		dropped += 1
	}

	// Minimum envelope: no events at all.
	const minimal: TwlEvolutionTimelineWindow = {
		...window,
		events: [],
		counts: { ...window.counts, retained: 0, omittedForExport: dropped },
		coverage: {
			...window.coverage,
			timelineObservation: "unavailable",
			reasons: [...new Set([...window.coverage.reasons, "export_budget_exceeds_minimum_envelope"])],
		},
		lowerOrdinal: null,
		upperOrdinal: null,
		truncatedForExport: true,
	}
	return minimal
}

/**
 * Serialize a frozen window to its exact canonical JSON string.
 *
 * The byte length of the returned string is the exact UTF-8 budget the freeze
 * already enforced.
 */
export function serializeTwlEvolutionTimelineWindow(window: TwlEvolutionTimelineWindow): string {
	return JSON.stringify(window)
}
