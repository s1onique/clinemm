/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02)
 *
 * The SEALED evidence carried by a retained incident.
 *
 * WHY A SEPARATE MODULE
 * ---------------------
 *
 * The sealed payload is referenced by BOTH the capture manager (which
 * stores it) and the export-sources joiner (which produces it). Putting
 * the type in its own module keeps the dependency graph acyclic: the
 * capture manager must NOT import the export joiner.
 *
 * WHAT "SEALED" MEANS
 * -------------------
 *
 * A sealed payload is a COPY of the applicable observations, taken at
 * the capture boundary. It is NOT a live reference and NOT a pointer:
 *
 *   - a later mutation of the live recorder CANNOT change it, and
 *   - a later eviction of the live recorder CANNOT remove it.
 *
 * The acquisition boundary is recorded honestly. The seal is taken in
 * the EXTENSION-HOST realm from the bounded collector rings; it is NOT
 * a cross-realm atomic snapshot and it never claims to be one.
 *
 * IDENTITY HONESTY
 * ----------------
 *
 * The sealed payload records the identity it was scoped against and
 * HOW that identity was established. A derived epoch is reported as
 * derived; it is never presented as an authoritative execution epoch.
 */

/**
 * The schema version of the sealed payload.
 */
export const SEALED_EVIDENCE_SCHEMA_VERSION = 1

/**
 * How the captured execution identity was established.
 *
 * - `authoritative` — the host resolved the identity from its own
 *   authority (the runtime's own epoch/session).
 * - `derived_from_live_ring` — the identity was inferred from the
 *   live collector rings for the observed subject. It is the best
 *   available attribution, but it is NOT an authoritative epoch.
 * - `UNOBSERVED` — no identity could be established at all.
 */
export type SealedIdentityProvenance = "authoritative" | "derived_from_live_ring" | "UNOBSERVED"

/**
 * The availability of ONE evidence source.
 *
 * This vocabulary is the CANONICAL one, shared with the evidence
 * inventory. It lives here because the SEAL is the module that owns the
 * shared evidence vocabulary: the inventory imports these types, and the
 * sealed snapshot carries them.
 */
export type SealedEvidenceAvailability =
	| "AVAILABLE"
	| "ENABLED_NO_EVENTS"
	| "DISABLED"
	| "EVICTED"
	| "NOT_APPLICABLE"
	| "CAPTURE_FAILED"
	| "LIVE_UNOBSERVABLE"

/**
 * The identity scope of ONE evidence source.
 */
export type SealedEvidenceIdentityScope = "EXACT_SUBJECT" | "TASK_SCOPED" | "SESSION_SCOPED" | "HOST_SCOPED" | "IDENTITY_UNBOUND"

/**
 * The membership disposition of ONE evidence source.
 */
export type SealedEvidenceMembership = "canonical" | "excluded"

/**
 * The sealed disposition of ONE canonical evidence source.
 *
 * It is the structural mirror of an inventory entry: the acquisition
 * time, the activation observation, the selected and excluded counts,
 * the known loss, the explicit exclusion and the availability are all
 * carried, so a reader NEVER has to consult a live recorder to learn
 * what was acquired and what was not.
 */
export interface SealedEvidenceSourceEntry {
	/** The stable source id (the collector name). */
	readonly sourceId: string
	/** Whether the collector belongs in the canonical ZIP. */
	readonly membership: SealedEvidenceMembership
	/** Why the collector is excluded (present only when excluded). */
	readonly exclusionReason?: string
	/**
	 * Whether the collector was ARMED at the acquisition boundary.
	 *
	 * This is an INDEPENDENT fact from the availability: a collector
	 * that is disarmed NOW may still hold records it produced WHILE it
	 * was armed, and those records are retained evidence.
	 */
	readonly armed: boolean
	/** The availability AT THE ACQUISITION BOUNDARY. */
	readonly availability: SealedEvidenceAvailability
	/** The identity scope of the acquired evidence. */
	readonly identityScope: SealedEvidenceIdentityScope
	/** The acquisition time of the source's evidence. */
	readonly acquiredAt: string
	/** The number of records the collector held within the subject scope. */
	readonly recordCount: number
	/** The number of records actually included. */
	readonly selectedRecordCount: number
	/** The number of records excluded by the selection boundary. */
	readonly excludedRecordCount: number
	/** Whether the collector reported known loss or eviction. */
	readonly loss: boolean
	/**
	 * ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.3):
	 * the number of records this source's bounded ring has evicted.
	 *
	 * The count is GLOBAL to the ring: an evicted record's identity is
	 * gone, so the ring can never attribute an eviction to a particular
	 * subject. It is reported so a reader can distinguish a LEGITIMATE
	 * absence ("the source produced no record and nothing was evicted")
	 * from an UNKNOWN one ("the source retained nothing, but the ring
	 * HAS evicted records, so earlier loss cannot be established").
	 */
	readonly evictedRecordCount?: number
	/**
	 * ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01-CORRECTION-01 (PRX-01-C1):
	 * the number of capture CANDIDATES the provider-request acquisition did
	 * NOT observe.
	 *
	 * PRX-01-C1 (terminal micro-amendment): the acquisition's INCOMPLETE
	 * OBSERVATION must SURVIVE into the canonical evidence inventory — and
	 * therefore into the SEALED inventory that the archive carries, because
	 * the sealed inventory is the one that is actually exported.
	 *
	 * It is ZERO for a complete observation and POSITIVE whenever the
	 * observation was partial — a bounded scan that did not reach every
	 * candidate, a candidate that could not be read, or a record that could
	 * not be described. It is the SAME dimension as `evictedRecordCount`:
	 * both answer "could this collector's observation be complete?".
	 */
	readonly unobservedCandidateCount?: number
	/** The reason for the availability. */
	readonly reason?: string
	/** The archive member this source's records are written to. */
	readonly memberPath?: string
	/** The privacy-safe records acquired for this source. */
	readonly records?: readonly unknown[]
}

/**
 * The COMPLETE canonical evidence inventory, acquired at the capture
 * boundary.
 *
 * It is the whole inventory: every canonical collector, with its
 * privacy-safe records and its explicit disposition. A source that was
 * NOT acquired is present with an explicit unavailability, so it can
 * never be silently reconstructed from a live recorder at export time.
 */
export interface SealedEvidenceInventory {
	readonly schemaVersion: number
	/** The acquisition time of the inventory itself. */
	readonly acquiredAt: string
	/** The subject the inventory was scoped against. */
	readonly subject: {
		readonly taskId?: string | undefined
		readonly sessionId?: string | undefined
		readonly epoch?: number | undefined
	}
	/** Every inventoried collector. */
	readonly entries: readonly SealedEvidenceSourceEntry[]
}

/**
 * The availability of ONE sealed source.
 */
export type SealedSourceAvailability = "available" | "unavailable"

/**
 * Why a sealed source produced no record.
 */
export type SealedSourceUnavailableReason = "not_armed" | "no_matching_records" | "unknown" | "no_identity"

/**
 * The status of one sealed source.
 */
export interface SealedSourceStatus {
	readonly availability: SealedSourceAvailability
	readonly reason?: SealedSourceUnavailableReason
	readonly recordCount: number
	/**
	 * The number of records the collector held that were EXCLUDED by
	 * the selection boundary (a foreign task, a foreign session or a
	 * different epoch).
	 *
	 * It is reported explicitly: a selection is NEVER presented as a
	 * complete capture.
	 */
	readonly excludedCount: number
	/**
	 * Whether the collector was ARMED at the acquisition boundary.
	 *
	 * A DISARMED collector is NOT an evidence gap: it could not have
	 * produced a record. It is reported as `not_armed` and it does
	 * NOT make the capture partial. Only an ARMED collector that
	 * produced no matching record is a real gap.
	 */
	readonly armed: boolean
}

/**
 * The per-source status of one sealed source.
 */
export interface SealedSourceMember {
	/** The stable source id (the collector name). */
	readonly sourceId: string
	readonly status: SealedSourceStatus
}

/**
 * The sealed copy of the joined export sources.
 *
 * The shapes are deliberately STRUCTURAL (not the export joiner's
 * nominal types) so this module stays dependency-free. The export
 * runtime consumes them through the joiner's own types.
 */
export interface SealedSources {
	readonly phaseWriters: readonly unknown[]
	readonly phaseWriterStatus: SealedSourceStatus
	readonly continuationSummary: unknown
	readonly reconciliationAvailability: string
	readonly reconciliationExportTimeArming: string
	/**
	 * The per-source status of every sealed source.
	 *
	 * A source that was DISARMED at the acquisition boundary is
	 * reported as `not_armed`. It is NOT an evidence gap: it could
	 * not have produced a record.
	 */
	readonly members: readonly SealedSourceMember[]
	/**
	 * The COMPLETE canonical evidence inventory, acquired at the
	 * capture boundary.
	 *
	 * It is the authoritative record of what was acquired: the
	 * privacy-safe records, the acquisition time, the activation
	 * observation, the selected and excluded counts, the known loss,
	 * the explicit exclusions and the unavailable sources.
	 *
	 * An export that reads it NEVER consults a live recorder, so a
	 * source that was NOT acquired stays explicitly unavailable instead
	 * of being silently reconstructed at export time.
	 */
	readonly inventory?: SealedEvidenceInventory
}

/**
 * The sealed evidence payload of one retained incident.
 */
export interface AutomaticIncidentSealedEvidence {
	readonly schemaVersion: number
	/** The ISO timestamp of the seal. */
	readonly sealedAt: string
	/**
	 * A truthful description of the acquisition boundary.
	 *
	 * It names the realm and the fact that the copy is per-collector
	 * rather than a single atomic snapshot.
	 */
	readonly acquisitionBoundary: string
	/** How the captured execution identity was established. */
	readonly identityProvenance: SealedIdentityProvenance
	/** The sealed source join. */
	readonly sources: SealedSources
}
