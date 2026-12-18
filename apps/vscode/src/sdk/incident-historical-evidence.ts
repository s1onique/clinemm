/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W2).
 *
 * The HISTORICAL TASK-SCOPED evidence of a retained incident.
 *
 * WHAT THIS FIXES
 * ---------------
 *
 * A manual incident capture reports what the INCIDENT itself observed.
 * When the incident's own execution identity is UNOBSERVED, the legacy
 * summary could only say:
 *
 *   "No completion hold observation was captured for this incident."
 *   "Whether the completion eventually committed was not observed."
 *
 * Those sentences are scoped to the INCIDENT — but they READ as a
 * global claim, and they are contradicted by the retained canonical
 * evidence of the SAME TASK, which the very same incident carries:
 *
 *   - the completion-incident flight recorder's causal records,
 *   - the continuation-cardinality authority's completion-commit
 *     assertions, and
 *   - the turn-state-writer provenance's phase transitions.
 *
 * The reader was therefore told "not observed" while the archive held
 * the observation, and the summary never said at WHICH scope the
 * observation was missing.
 *
 * THE SCOPE DISTINCTION
 * ---------------------
 *
 *   INCIDENT-EXACT   — what THIS incident's own causal identity
 *                      establishes. A manual report has no barrier and
 *                      no incident-exact epoch, so it establishes
 *                      nothing beyond the operator's observation.
 *
 *   TASK-SCOPED      — what the retained canonical records of the
 *                      SUBJECT TASK establish. It is a real
 *                      observation of the task; it is NEVER the
 *                      incident's own outcome and it is NEVER promoted
 *                      to incident-exact.
 *
 * UNKNOWN STAYS UNKNOWN
 * ----------------------
 *
 * Nothing here turns "not observed by this incident" into "did not
 * happen". The historical facts are reported with their SOURCE and
 * their COUNT, and the incident-exact statements keep saying that the
 * incident did not establish them.
 */

import type { AutomaticIncident } from "./automatic-incident-capture"
import { LEGITIMATE_TURN_PHASES } from "./incident-evidence-privacy"

/**
 * The canonical source id that carries the completion-commit
 * assertion.
 *
 * The continuation-cardinality authority records the
 * `task_completion_committed` stage: it is the canonical, per-task
 * record of a committed completion. It carries NO epoch, so it is a
 * TASK-LEVEL observation and is never incident-exact.
 */
export const COMPLETION_COMMIT_SOURCE_ID = "continuation_cardinality_authority"

/**
 * The stage that asserts a committed completion.
 */
export const COMPLETION_COMMITTED_STAGE = "task_completion_committed"

/**
 * The canonical source id that carries the phase transitions.
 */
export const TURN_STATE_WRITER_SOURCE_ID = "turn_state_writer_provenance"

/**
 * The canonical source id that carries the completion-incident causal
 * records.
 */
export const FLIGHT_RECORDER_SOURCE_ID = "completion_incident_flight_recorder"

/**
 * The flight recorder stage that records the completion authority's
 * decision.
 */
export const COMPLETION_AUTHORITY_STAGE = "completion_authority"

/**
 * The flight recorder outcome that means the completion was WITHHELD.
 *
 * The coordinator records `stage: "completion_authority"` with
 * `outcome: "withheld"` when the authority refused to let the
 * completion through. That is the retained causal record of a
 * completion HOLD.
 */
export const COMPLETION_WITHHELD_OUTCOME = "withheld"

/**
 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F3): the flight-recorder
 * stage that records a completion ATTEMPT (the live hold shape), and the
 * outcome that means it was HELD.
 *
 * The live incident's retained hold is `stage: "completion_attempt"`,
 * `outcome: "held"` (eventSeq 16253). Recognising ONLY the
 * `completion_authority`/`withheld` shape left that retained hold invisible
 * to the summary, so the summary could report that no hold was observed
 * while the archive itself carried it.
 */
export const COMPLETION_ATTEMPT_STAGE = "completion_attempt"
export const COMPLETION_HELD_OUTCOME = "held"

/**
 * The flight recorder outcome that means the completion was COMMITTED.
 */
export const COMPLETION_COMMITTED_OUTCOME = "committed"

/**
 * The flight recorder stage that records the CONTINUATION delivery.
 */
export const CONTINUATION_STAGE = "continuation"

/**
 * One canonical source's retained contribution.
 */
export interface HistoricalSourceFacts {
	/** The stable source id. */
	readonly sourceId: string
	/** The identity scope the source's records were retained under. */
	readonly identityScope: string
	/** How many records of this source were retained for the subject. */
	readonly selectedRecordCount: number
}

/**
 * The historical, task-scoped facts of a retained incident.
 */
export interface HistoricalTaskEvidence {
	/** The scope of EVERY fact in this block. */
	readonly scope: "TASK_SCOPED"
	/**
	 * Whether a completion HOLD was observed for the subject TASK.
	 *
	 * It is a TASK-LEVEL observation. It is NOT this incident's own
	 * outcome.
	 */
	readonly completionHoldObserved: boolean
	/** The source that carries the completion-hold assertion. */
	readonly completionHoldSourceId: string | undefined
	/**
	 * Whether a CONTINUATION was observed for the subject TASK.
	 *
	 * It is a TASK-LEVEL observation. It is NOT this incident's own
	 * outcome.
	 */
	readonly continuationObserved: boolean
	/** The source that carries the continuation assertion. */
	readonly continuationSourceId: string | undefined
	/**
	 * Whether a completion commitment was observed for the subject
	 * TASK.
	 *
	 * It is a TASK-LEVEL observation. It is NOT this incident's own
	 * outcome.
	 */
	readonly completionCommitmentObserved: boolean
	/** The source that carries the completion-commit assertion. */
	readonly completionCommitmentSourceId: string | undefined
	/** The distinct committed phases observed for the subject task. */
	readonly observedCommittedPhases: readonly string[]
	/** Every canonical source that contributed retained records. */
	readonly sources: readonly HistoricalSourceFacts[]
}

/**
 * Read a bounded string field from a retained record.
 */
function stringField(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key]
	return typeof value === "string" && value.length > 0 ? value : undefined
}

/**
 * Derive the historical TASK-SCOPED evidence of an incident.
 *
 * The derivation reads ONLY the incident's own RETAINED canonical
 * inventory: it never consults a live recorder, so a later record
 * cannot change what an already-retained incident says.
 */
export function buildHistoricalTaskEvidence(incident: AutomaticIncident): HistoricalTaskEvidence | undefined {
	const inventory = incident.sealedEvidence?.sources.inventory
	if (!inventory) {
		// An incident without a retained canonical inventory has NO
		// historical task evidence to report. It is NOT reported as an
		// absence of history: it is simply not known.
		return undefined
	}
	const sources: HistoricalSourceFacts[] = []
	let completionHoldObserved = false
	let completionHoldSourceId: string | undefined
	let continuationObserved = false
	let continuationSourceId: string | undefined
	let completionCommitmentObserved = false
	let completionCommitmentSourceId: string | undefined
	const phases = new Set<string>()

	for (const entry of inventory.entries) {
		if (entry.membership !== "canonical" || entry.selectedRecordCount === 0) {
			continue
		}
		sources.push({
			sourceId: entry.sourceId,
			identityScope: entry.identityScope,
			selectedRecordCount: entry.selectedRecordCount,
		})
		for (const raw of entry.records ?? []) {
			if (!raw || typeof raw !== "object") {
				continue
			}
			const record = raw as Record<string, unknown>
			const stage = stringField(record, "stage")
			const outcome = stringField(record, "outcome")
			if (entry.sourceId === COMPLETION_COMMIT_SOURCE_ID) {
				// The canonical per-task completion-commit assertion.
				if (stage === COMPLETION_COMMITTED_STAGE) {
					completionCommitmentObserved = true
					completionCommitmentSourceId = entry.sourceId
				}
			}
			if (entry.sourceId === FLIGHT_RECORDER_SOURCE_ID) {
				// The completion authority WITHHELD the completion: a
				// completion HOLD was observed for the task.
				if (stage === COMPLETION_AUTHORITY_STAGE && outcome === COMPLETION_WITHHELD_OUTCOME) {
					completionHoldObserved = true
					completionHoldSourceId = entry.sourceId
				}
				// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F3): the
				// live hold shape is `completion_attempt` / `held`. It is a
				// completion HOLD observed for the task — never promoted to
				// incident-exact (this is TASK_SCOPED historical evidence).
				if (stage === COMPLETION_ATTEMPT_STAGE && outcome === COMPLETION_HELD_OUTCOME) {
					completionHoldObserved = true
					completionHoldSourceId = entry.sourceId
				}
				// The completion authority COMMITTED the completion.
				if (stage === COMPLETION_AUTHORITY_STAGE && outcome === COMPLETION_COMMITTED_OUTCOME) {
					completionCommitmentObserved = true
					completionCommitmentSourceId = entry.sourceId
				}
				// A CONTINUATION was recorded for the task.
				if (stage === CONTINUATION_STAGE) {
					continuationObserved = true
					continuationSourceId = entry.sourceId
				}
			}
			if (entry.sourceId === TURN_STATE_WRITER_SOURCE_ID) {
				const phase = stringField(record, "committedPhase")
				if (phase && LEGITIMATE_TURN_PHASES.has(phase)) {
					phases.add(phase)
				}
			}
		}
	}

	return {
		scope: "TASK_SCOPED",
		completionHoldObserved,
		completionHoldSourceId,
		continuationObserved,
		continuationSourceId,
		completionCommitmentObserved,
		completionCommitmentSourceId,
		observedCommittedPhases: [...phases].sort(),
		sources,
	}
}
