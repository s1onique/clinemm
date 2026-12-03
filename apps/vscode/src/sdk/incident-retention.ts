/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5)
 *
 * The RETENTION and DELETION of retained incidents.
 *
 * WHAT THIS OWNS
 * ---------------
 *
 * A retained incident lives in THREE places:
 *
 *   1. the MANUAL memory store (the operator's deliberate reports),
 *   2. the AUTOMATIC memory store (the lifecycle incidents), and
 *   3. the DURABLE store on disk (the artifacts and the index).
 *
 * An explicit deletion must remove the evidence from ALL of them. The
 * pre-correction operator action removed only the on-disk artifacts, so
 * the manual incidents stayed reachable in memory: the operator was
 * told the evidence was deleted while it was still there.
 *
 * The two memory stores stay DISTINCT (a manual incident has an
 * UNOBSERVED epoch, so the two kinds can never be coalesced into one
 * another), and they share the ONE documented durable budget: the
 * artifacts and the index live in the SAME bounded store.
 */

/**
 * The outcome of an explicit deletion.
 */
import { clearAutomaticIncidents, getAutomaticIncidents } from "./automatic-incident-capture"
import { deleteAllAutomaticIncidents } from "./automatic-incident-persistence"
import { clearManualIncidents, getManualIncidents } from "./manual-incident-capture"

export interface IncidentDeletionOutcome {
	/** The number of manual incidents that were released from memory. */
	readonly releasedManualIncidents: number
	/** The number of automatic incidents that were released from memory. */
	readonly releasedAutomaticIncidents: number
	/** Whether the durable store (artifacts AND index) was removed. */
	readonly durableStoreRemoved: boolean
}

/**
 * Delete EVERY retained incident: both memory stores and the durable
 * store.
 *
 * The acknowledgement is only truthful when every store was cleared,
 * so the outcome reports each one separately.
 */
export async function deleteAllRetainedIncidents(context: {
	readonly globalStorageUri: { readonly fsPath: string }
}): Promise<IncidentDeletionOutcome> {
	// The DURABLE store first: the artifacts AND the index live under
	// one root, so removing the root removes both.
	await deleteAllAutomaticIncidents(context)
	const releasedAutomaticIncidents = getAutomaticIncidents().length
	clearAutomaticIncidents()
	const releasedManualIncidents = getManualIncidents().length
	clearManualIncidents()
	return {
		releasedManualIncidents,
		releasedAutomaticIncidents,
		durableStoreRemoved: true,
	}
}
