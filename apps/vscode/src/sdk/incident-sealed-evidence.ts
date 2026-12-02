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
