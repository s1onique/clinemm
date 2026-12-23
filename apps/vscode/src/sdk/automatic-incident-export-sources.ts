/**
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01 (AICE01)
 *
 * The OWNER-SCOPED SOURCE JOIN for the automatic incident export.
 *
 * THE GAP THIS MODULE CLOSES
 * --------------------------
 *
 * The automatic incident export produces two evidence members that the
 * production export call site never populated:
 *
 *   - `phase-writers.jsonl` — the phase-writer provenance; and
 *   - `continuation-summary.json` — the continuation outcome summary.
 *
 * `buildAutomaticIncidentExportBundle` already accepts BOTH as inputs
 * and already defines their shapes. The ONE production export call site
 * (`automatic-incident-export-runtime.ts` -> `prepareAutomaticIncidentExport`)
 * simply never passed them, so the two members were STRUCTURALLY EMPTY
 * regardless of what the host had actually observed.
 *
 * WHY A JOIN, NOT A NEW INSTRUMENTATION SUBSYSTEM
 * ------------------------------------------------
 *
 * Every source this module reads is an EXISTING, bounded, host-realm
 * diagnostic ring that is ALREADY produced by the production seams:
 *
 *   | Source             | Producer                             | Ring                |
 *   |--------------------|--------------------------------------|---------------------|
 *   | phase writers      | `TurnStateTracker.setWithWriter`     | TSWPD host ring     |
 *   | continuation (CCARD)| the completion-authority seams        | CCARD host ring     |
 *   | continuation (BCAPT)| the BCB decision boundary             | BCAPT host ring     |
 *   | reconciliation      | TCRR01 -> the default-off sink        | incident timeline   |
 *
 * This module therefore REUSES existing data/capture facilities. It
 * adds NO recorder, NO recorder call site, NO protocol, NO public API
 * and NO MCP operation.
 *
 * REALM / OWNERSHIP
 * -----------------
 *
 * All four rings live in the EXTENSION-HOST JS realm:
 *
 *   - `apps/vscode/src/shared/turn-state-writer-provenance.ts` is
 *     stamped by `apps/vscode/src/sdk/turn-state-tracker.ts` (host);
 *   - `apps/vscode/src/sdk/continuation-cardinality-authority.ts` is
 *     stamped by the completion-authority seams (host);
 *   - `apps/vscode/src/shared/bcb-observation-unavailable-capture.ts`
 *     is stamped by `sdk-session-event-coordinator.ts` (host);
 *   - `apps/vscode/src/sdk/reconciliation-diagnostic-capture.ts` is
 *     stamped by `command-job-manager.ts` (host).
 *
 * The webview / React realm NEVER produces these records, so an export
 * that reads them in the extension host sees the SAME instances the
 * production seams wrote. No cross-realm transfer is required and none
 * is introduced.
 *
 * OWNER SCOPING
 * -------------
 *
 * A record joins an incident ONLY when its identity matches the
 * incident's causal identity:
 *
 *   - phase writers: `taskId` AND `epoch` must match (when the record
 *     carries them). A record that carries NEITHER is NOT joined:
 *     an unscoped record cannot be attributed to one incident.
 *   - continuation (CCARD): `sessionId` AND `taskId` must match. CCARD
 *     carries NO epoch, so a joined CCARD record is a TASK-LEVEL
 *     post-open OBSERVATION, never an incident-exact outcome.
 *   - continuation (BCAPT): `sessionId` AND `taskId` AND `epoch` must
 *     match. BCAPT carries an epoch, so a joined BCAPT record IS bound
 *     to the incident by its full causal identity.
 *
 * A record that does not match is DROPPED. It never leaks.
 *
 * ATTRIBUTION BOUNDARY
 * --------------------
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02:
 *
 * A temporal predicate alone cannot prove exact incident-level
 * attribution: `openedAt` excludes records captured BEFORE the incident
 * opened, but it cannot exclude a record captured AFTER the incident
 * opened in a LATER epoch of the same task. `Date.now()` is wall-clock
 * time, not a monotonic causal sequence, so a timestamp comparison
 * cannot independently establish event ownership.
 *
 * The summary therefore states its attribution explicitly:
 *
 *   - `attribution: "incident_exact"` — bound to THIS incident by
 *     exact epoch identity (BCAPT only).
 *   - `attribution: "task_level_observation"` — a post-open
 *     observation of the same task that cannot be bound to the
 *     incident's epoch (CCARD).
 *
 * The `outcome` field is reserved for the former. A task-level
 * observation is reported under `observedOutcome`, so a consumer can
 * never mistake it for this incident's own outcome.
 *
 * HONESTY CONTRACT
 * ----------------
 *
 * Every source reports an EXPLICIT availability state. A source that
 * could not be observed is `unavailable` with a REASON. An empty
 * collection is NEVER presented as a complete capture:
 *
 *   - `not_armed`  — the diagnostic sink was DISARMED, so NO record
 *                    could have been produced. This is the state the
 *                    public default produces.
 *   - `no_matching_records` — the sink was ARMED, but no record
 *                    matched this incident's identity.
 *   - `unknown` — the arming state could not be established.
 *
 * The reconciliation arming state is read at EXPORT time. It is NOT
 * retro-fitted onto the incident: the export reports the arming state
 * it could observe, and it never claims to know whether the sink was
 * armed AT INCIDENT TIME when that cannot be established.
 *
 * PRIVACY
 * -------
 *
 * The joined records carry only identities, phases, reason codes and
 * counters. The export's own strict allowlist (`sanitizeDetail`)
 * remains the FINAL gate: a key that is not allowlisted is DROPPED,
 * not redacted.
 */

import { readRetainedPreparationAttribution } from "@cline/core"
import { getBcbObservationUnavailableCaptureRecords } from "@shared/bcb-observation-unavailable-capture"
import type { TurnPhase } from "@shared/ExtensionMessage"
import { getTurnStateWriterProvenanceRecords, type TurnStateWriterProvenanceRecord } from "@shared/turn-state-writer-provenance"
import type { AutomaticIncident } from "./automatic-incident-capture"
// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the cache
// telemetry evidence joined into the export by the incident's own identity.
import type { CacheEvidenceInput, PreparationDispatchAttemptBinding, PreparationDispatchBinding } from "./cache-economics-export"
// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the retained
// usage evidence the export reads back.
import { readRetainedUsageEvidence } from "./cache-usage-evidence-source"
import { getContinuationCardinalityAuthorityCaptureRecords } from "./continuation-cardinality-authority"
import { LEGITIMATE_TURN_PHASES as SHARED_LEGITIMATE_TURN_PHASES } from "./incident-evidence-privacy"
import type { AutomaticIncidentSealedEvidence } from "./incident-sealed-evidence"
import { isReconciliationDiagnosticCaptureEnabled } from "./reconciliation-diagnostic-capture"
// ACT-CLINEMM-HAA-04-03-C4: the INCUMBENT dispatch attribution authority — the
// same retained dispatch/physical-attempt/usage-receipt population the TDP
// adapter records. The projection join uses it READ-ONLY and by EXACT identity.
import { dispatchAttributionProjectionForSession } from "./task-work-ledger/dispatch-attribution-runtime"

/**
 * The CLOSED set of legitimate turn phases.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01 (P1):
 *
 * The export's privacy gate is a KEY allowlist: `commitOrigin` is an
 * allowlisted key, and the export assumed its VALUE was a bounded enum
 * member. That assumption was never enforced. A phase slot carrying
 * arbitrary text therefore reached `phase-writers.jsonl` verbatim.
 *
 * The value is now validated against this closed set BEFORE it is
 * exported. A value outside the set is DROPPED, so no
 * attacker-controlled text can reach the archive through a legitimate
 * key.
 */
// The CLOSED set of legitimate turn phases lives in the SHARED
// privacy module, so the export joiner and the capture-time seal
// validate against the SAME set.
const LEGITIMATE_TURN_PHASES = SHARED_LEGITIMATE_TURN_PHASES

/**
 * Export a phase value ONLY when it is a legitimate turn phase.
 *
 * Returns `undefined` for anything else, so the caller DROPS the field
 * instead of forwarding an unvalidated value.
 */
function exportSafePhase(phase: TurnPhase | string | undefined): string | undefined {
	if (typeof phase !== "string") {
		return undefined
	}
	return LEGITIMATE_TURN_PHASES.has(phase) ? phase : undefined
}

/**
 * The EXPLICIT availability state of one export source.
 *
 * - `available` — the source produced at least one JOINED record.
 * - `unavailable` — the source produced NO joined record. The reason
 *   names WHY, and the reason NEVER claims "nothing happened" when the
 *   truth is "the observer was not watching".
 */
export type AutomaticIncidentExportSourceAvailability = "available" | "unavailable"

/**
 * Why a source produced no joined record.
 *
 * - `not_armed` — the diagnostic sink was DISARMED. No record could
 *   have been produced. This is NOT evidence that no event occurred.
 * - `no_matching_records` — the sink was ARMED, but no record matched
 *   this incident's identity.
 * - `unknown` — the arming state could not be established.
 * - `no_identity` — the incident itself carries no usable identity.
 */
export type AutomaticIncidentExportUnavailableReason = "not_armed" | "no_matching_records" | "unknown" | "no_identity"

/**
 * One export source's availability, with its reason.
 */
export interface AutomaticIncidentExportSourceStatus {
	readonly availability: AutomaticIncidentExportSourceAvailability
	readonly reason?: AutomaticIncidentExportUnavailableReason
	readonly recordCount: number
}

/**
 * The joined phase-writer records, in the EXPORT's allowlisted shape.
 *
 * The keys are the export's allowlisted detail keys, so the export's
 * `sanitizeDetail` gate passes them through unchanged and DROPS every
 * key that is not allowlisted.
 */
export interface AutomaticIncidentExportPhaseWriter {
	readonly phaseWriter: string
	readonly commitOrigin?: string
	readonly taskId?: string
	readonly epoch?: number
	readonly previousPhase?: string
	readonly requestedPhase?: string
	readonly committedPhase?: string
	readonly capturedAt?: number
}

/**
 * The joined continuation outcome.
 *
 * The `outcome` is the AUTHORITATIVE recorded stage. It is never
 * synthesized: a continuation summary with no joined authority stays
 * `unavailable` with a reason.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02:
 *
 * `attribution` and `scope` make the ATTRIBUTION BOUNDARY explicit.
 *
 *   - `attribution: "incident_exact"` — the record is bound to THIS
 *     incident by its full causal identity. Only BCAPT qualifies: it
 *     carries an epoch, and the epoch is compared EXACTLY against the
 *     incident's epoch.
 *   - `attribution: "task_level_observation"` — the record is a real
 *     observation of the SAME TASK after the incident opened, but it
 *     CANNOT be bound to this incident's epoch. It is reported as an
 *     observation, never as this incident's exact outcome.
 *
 * `scope` names the identity the attribution was established against
 * (`"incident"` or `"task"`).
 */
export interface AutomaticIncidentExportContinuationSummary {
	readonly status: AutomaticIncidentExportSourceAvailability
	readonly reason?: AutomaticIncidentExportUnavailableReason
	readonly outcome?: string
	/**
	 * The OBSERVED stage of a TASK-LEVEL post-open observation.
	 *
	 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02:
	 *
	 * This is the stage a same-task observation carried. It is NOT
	 * this incident's outcome and is never presented as such: the
	 * record carries no epoch, so it cannot be bound to the incident's
	 * epoch. `outcome` is reserved for records bound to THIS incident
	 * by exact epoch identity.
	 */
	readonly observedOutcome?: string
	readonly origin?: string
	readonly sessionId?: string
	readonly taskId?: string
	readonly epoch?: number
	readonly writerId?: string
	readonly committedPhase?: string
	readonly observedAt?: number
	/**
	 * How the joined record was attributed.
	 *
	 * `incident_exact` — bound to this incident by exact epoch identity.
	 * `task_level_observation` — a post-open observation of the same
	 * task that cannot be bound to this incident's epoch.
	 */
	readonly attribution?: AutomaticIncidentExportContinuationAttribution
	/** The identity scope the attribution was established against. */
	readonly scope?: AutomaticIncidentExportContinuationScope
}

/**
 * The attribution boundary of a joined continuation record.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02.
 */
export type AutomaticIncidentExportContinuationAttribution = "incident_exact" | "task_level_observation"

/**
 * The identity scope a continuation attribution was established against.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02.
 */
export type AutomaticIncidentExportContinuationScope = "incident" | "task"

/**
 * The reconciliation timeline's availability classification.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01:
 *
 * The INCIDENT-TIME arming state is `unknown` unless it is actually
 * established. The incident does NOT record whether the diagnostic sink
 * was armed when it was opened, so `unknown` is the only truthful
 * value. The EXPORT-TIME arming state is reported SEPARATELY and
 * EXPLICITLY labeled, because it is a fact about the export moment and
 * not about the incident.
 *
 * The states are DISTINCT and are never collapsed:
 *
 *   - `unknown` — the incident-time arming was never established (the
 *     only honest value for an incident that recorded no timeline);
 *   - `available` — records WERE joined to this incident.
 */
export type AutomaticIncidentExportReconciliationAvailability =
	| "available"
	| "unknown"
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the six
	// DISTINCT acquisition states the incident captured at its own boundary.
	| "DISABLED"
	| "ARMED_NO_MATCHING_EVENTS"
	| "ARMED_MATCHING_EVENTS"
	| "ARMED_UNRELATED_EVENTS_ONLY"
	| "ARMED_EVICTION_SUBJECT_LOSS_UNKNOWN"
	| "ACQUISITION_FAILED"

/**
 * The EXPORT-TIME arming state of the reconciliation sink.
 *
 * This is a fact about the EXPORT MOMENT. It is reported separately
 * from the incident-time availability and is NEVER used to explain why
 * an incident's historical evidence is absent.
 */
export type AutomaticIncidentExportArmingState = "armed" | "disarmed"

/**
 * The complete joined source set for ONE incident.
 */
export interface AutomaticIncidentExportSources {
	readonly phaseWriters: readonly AutomaticIncidentExportPhaseWriter[]
	readonly phaseWriterStatus: AutomaticIncidentExportSourceStatus
	readonly continuationSummary: AutomaticIncidentExportContinuationSummary
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the cache
	 * telemetry evidence for the subject.
	 *
	 * It is joined to the incident by the incident's OWN identity — never by
	 * an unrelated chronological position — and it carries the EXPLICIT
	 * availability so a missing observation is never presented as a complete
	 * capture.
	 */
	readonly cacheEvidence: CacheEvidenceInput
	/**
	 * The INCIDENT-TIME availability of the reconciliation timeline.
	 * `unknown` unless records were actually joined to this incident.
	 */
	readonly reconciliationAvailability: AutomaticIncidentExportReconciliationAvailability
	/**
	 * The EXPORT-TIME arming state of the reconciliation sink. Reported
	 * SEPARATELY: it is a fact about the export moment and is NEVER used
	 * to explain an incident's historical evidence.
	 */
	readonly reconciliationExportTimeArming: AutomaticIncidentExportArmingState
}

/**
 * Whether the incident's identity can be used for an owner-scoped join.
 */
function usableIdentity(incident: AutomaticIncident): boolean {
	const identity = incident.identity
	return (
		typeof identity.sessionId === "string" &&
		identity.sessionId !== "UNOBSERVED" &&
		typeof identity.taskId === "string" &&
		identity.taskId !== "UNOBSERVED" &&
		typeof identity.epoch === "number" &&
		identity.epoch !== ("UNOBSERVED" as unknown as number)
	)
}

/**
 * Join the host-ring phase-writer records to the incident.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01 (P0-1):
 *
 * The FIRST correction joined a record whose `epoch` was `undefined`,
 * on the grounds that an unscoped record could not be attributed to a
 * DIFFERENT epoch. That was wrong: an epoch-LESS record cannot be
 * attributed to THIS incident's epoch either, and attaching it to a
 * specific-epoch incident is exactly the cross-epoch misattribution
 * this ACT must not commit.
 *
 * The rule is now EXACT: a record joins ONLY when its `epoch` EQUALS the
 * incident's epoch. A record with no epoch never joins.
 */
function joinPhaseWriters(
	incident: AutomaticIncident,
	provider: AutomaticIncidentExportSourceProvider,
): {
	records: AutomaticIncidentExportPhaseWriter[]
	status: AutomaticIncidentExportSourceStatus
} {
	const identity = incident.identity
	const taskId = typeof identity.taskId === "string" && identity.taskId !== "UNOBSERVED" ? identity.taskId : undefined
	const epoch = typeof identity.epoch === "number" ? identity.epoch : undefined
	if (!taskId || epoch === undefined) {
		return {
			records: [],
			status: { availability: "unavailable", reason: "no_identity", recordCount: 0 },
		}
	}
	const joined: AutomaticIncidentExportPhaseWriter[] = []
	for (const record of provider.phaseWriters) {
		if (record.taskId !== taskId) {
			// A DIFFERENT task (or an unscoped record) never joins.
			continue
		}
		if (record.epoch !== epoch) {
			// ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01
			// (P0-1): EXACT epoch match. A record with NO epoch and a
			// record with a DIFFERENT epoch are BOTH unattributable to
			// this incident and are both dropped.
			continue
		}
		joined.push({
			phaseWriter: record.writerId,
			commitOrigin: exportSafePhase(record.committedPhase),
			taskId: record.taskId,
			epoch: record.epoch,
			previousPhase: exportSafePhase(record.previousPhase),
			requestedPhase: exportSafePhase(record.requestedPhase),
			committedPhase: exportSafePhase(record.committedPhase),
			capturedAt: record.capturedAt,
		})
	}
	if (joined.length > 0) {
		return { records: joined, status: { availability: "available", recordCount: joined.length } }
	}
	return {
		records: [],
		status: { availability: "unavailable", reason: "no_matching_records", recordCount: 0 },
	}
}

/**
 * The CCARD stages that can constitute an incident's OUTCOME.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01 (P0-2):
 *
 * CCARD is a CYCLE recorder: it observes the whole lifecycle. Its
 * ENTER-only stages (`run_turn_started`, `execute_turn_prelude_enter`,
 * `terminal_committed`, `notify_consume_enter`, `wake_created`,
 * `pending_prompt_enqueued`, `pending_prompt_dequeued`,
 * `continuation_scheduled`, `task_started`, `continuation_started`) record
 * that something STARTED. They are NOT outcomes. Presenting one as the
 * incident's continuation outcome would misclassify a mid-flight
 * observation as a terminal verdict.
 *
 * Only the OUTCOME-bearing stages qualify.
 */
const AUTHORITATIVE_CONTINUATION_STAGES: ReadonlySet<string> = new Set<string>([
	"agent_turn_done",
	"submit_and_exit_seen",
	"task_completion_committed",
])

/**
 * The incident's temporal LOWER BOUND, in epoch milliseconds.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01 (P0-2):
 *
 * The CCARD record carries NO epoch. Session + task alone therefore do
 * NOT identify the incident: a task can run for several epochs, and the
 * ring retains records across them. The FIRST record that happens to
 * share the session/task is an ARBITRARY choice, not the incident's
 * outcome.
 *
 * The incident DOES carry a causal temporal anchor — `openedAt` — which
 * brackets the observations that belong to it. A record captured BEFORE
 * the incident opened belongs to an EARLIER epoch of the same task and
 * is dropped.
 *
 * There is deliberately NO upper bound: a continuation outcome is a
 * CONSEQUENCE of the hold, so it legitimately occurs AFTER the incident
 * opened. The upper-side discrimination is provided by the epoch match
 * (BCAPT) and by selecting the LATEST qualifying record (CCARD).
 *
 * Returns `undefined` when the anchor cannot be established.
 */
function incidentOpenedAtMs(incident: AutomaticIncident): number | undefined {
	const openedAt = Date.parse(incident.openedAt)
	return Number.isFinite(openedAt) ? openedAt : undefined
}

/**
 * Join the host-ring continuation records to the incident.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01 (P0-2):
 *
 * The CCARD ring is consulted FIRST: it is the canonical
 * completion-authority record and it carries the terminal stages. The
 * BCAPT ring is consulted SECOND: it carries the BCB decision boundary's
 * own outcome.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02:
 *
 * THE TWO RINGS ARE NOT SYMMETRIC, AND THE SUMMARY SAYS SO.
 *
 *   - BCAPT carries an EPOCH. It is compared EXACTLY against the
 *     incident's epoch, so a joined BCAPT record is bound to THIS
 *     incident by its full causal identity. It is reported as
 *     `attribution: "incident_exact"` with the incident's epoch.
 *
 *   - CCARD carries NO epoch. Session + task + a post-open timestamp
 *     cannot establish which epoch a record belongs to, so it is
 *     reported as `attribution: "task_level_observation"` with
 *     `scope: "task"` — a real observation of the same task, NEVER this
 *     incident's exact outcome. It carries no epoch claim.
 *
 * A record must satisfy ALL of:
 *
 *   1. the incident's session AND task (the owner scope);
 *   2. the incident's EPOCH, when the record carries one (BCAPT always
 *      does; CCARD never does);
 *   3. the incident's temporal LOWER BOUND — the record must not have
 *      been captured BEFORE the incident opened (CCARD and BCAPT both
 *      carry a capture timestamp);
 *   4. for CCARD, an AUTHORITATIVE outcome stage; and
 *   5. for CCARD, the LATEST qualifying record is selected, so the
 *      summary names the incident's most recent outcome rather than an
 *      arbitrary early one.
 *
 * When no record satisfies all of them, the summary is explicitly
 * `unavailable` with the reason. An arbitrary first-match event is
 * NEVER presented as the incident's outcome.
 */
function joinContinuation(
	incident: AutomaticIncident,
	provider: AutomaticIncidentExportSourceProvider,
): AutomaticIncidentExportContinuationSummary {
	const identity = incident.identity
	const sessionId =
		typeof identity.sessionId === "string" && identity.sessionId !== "UNOBSERVED" ? identity.sessionId : undefined
	const taskId = typeof identity.taskId === "string" && identity.taskId !== "UNOBSERVED" ? identity.taskId : undefined
	const epoch = typeof identity.epoch === "number" ? identity.epoch : undefined
	if (!sessionId || !taskId) {
		return { status: "unavailable", reason: "no_identity" }
	}
	const openedAt = incidentOpenedAtMs(incident)
	if (openedAt === undefined) {
		// Without a causal anchor the records cannot be attributed to
		// THIS incident, so no outcome may be claimed.
		return { status: "unavailable", reason: "no_identity" }
	}

	// CCARD — the canonical completion-authority record.
	//
	// ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION02:
	//
	// A CCARD record carries NO epoch. The incident DOES carry an
	// explicit epoch, and the incident's causal identity key is
	// `(sessionId, taskId, epoch, barrierId)`. The temporal lower
	// bound (`record.at >= openedAt`) excludes records captured BEFORE
	// the incident opened, but it CANNOT exclude a record captured
	// AFTER the incident opened in a LATER epoch of the same task:
	//
	//   t0  incident A opens at epoch 4
	//   t1  the task advances to epoch 5
	//   t2  CCARD records `task_completion_committed` in epoch 5
	//   t3  incident A is exported; the join can assign the epoch-5
	//       outcome to the epoch-4 incident
	//
	// `Date.now()` is wall-clock time, not a monotonic causal sequence,
	// so a timestamp comparison cannot independently establish event
	// ownership, and the incident manager's task-based lookup returns
	// the most recent retained incident for the task (so a later epoch
	// does not displace the earlier incident).
	//
	// Therefore a CCARD record is reported as a TASK-LEVEL POST-OPEN
	// OBSERVATION — a real observation of the same task — and NEVER as
	// this incident's exact outcome. It carries no epoch claim.
	//
	// The ordering is by the ring's MONOTONIC `seq`: it is the ring's
	// own ordering and is strictly increasing even when two records
	// land in the SAME millisecond, so it resolves the tie that `at`
	// alone cannot.
	let bestCcard:
		| {
				readonly seq: number
				readonly stage: string
				readonly origin: string
				readonly sessionId: string
				readonly taskId: string
				readonly at: number
		  }
		| undefined
	for (const record of provider.ccard) {
		if (record.sessionId !== sessionId || record.taskId !== taskId) {
			continue
		}
		if (!AUTHORITATIVE_CONTINUATION_STAGES.has(record.stage)) {
			// An ENTER-only stage is not an outcome.
			continue
		}
		if (record.at < openedAt) {
			// Captured BEFORE the incident opened: it belongs to an
			// earlier epoch of the same task.
			continue
		}
		if (bestCcard === undefined || record.seq > bestCcard.seq) {
			bestCcard = {
				seq: record.seq,
				stage: record.stage,
				origin: record.origin,
				sessionId: record.sessionId,
				taskId: record.taskId,
				at: record.at,
			}
		}
	}
	if (bestCcard !== undefined) {
		// The observed stage is reported under an EXPLICIT task-level
		// attribution. `outcome` is deliberately NOT set: the field
		// names the INCIDENT's outcome, and this record cannot
		// establish the incident's epoch. `observedOutcome` carries the
		// observation itself, labeled for what it is.
		return {
			status: "available",
			attribution: "task_level_observation",
			scope: "task",
			observedOutcome: bestCcard.stage,
			origin: bestCcard.origin,
			sessionId: bestCcard.sessionId,
			taskId: bestCcard.taskId,
			observedAt: bestCcard.at,
		}
	}

	// BCAPT — the BCB decision boundary's own outcome. The LATEST
	// qualifying record wins.
	//
	// BCAPT's records carry NO per-record sequence, so the ring's own
	// POSITION is the tiebreaker: a later position is a later record,
	// even when two records share a capture millisecond.
	let bestBcapt:
		| {
				readonly writerId: string
				readonly sessionId: string
				readonly taskId: string
				readonly epoch: number
				readonly committedPhase: string | undefined
				readonly capturedAt: number
		  }
		| undefined
	let bestBcaptPosition = -1
	const bcaptRecords = provider.bcapt
	for (let position = 0; position < bcaptRecords.length; position++) {
		const record = bcaptRecords[position]!
		if (record.sessionId !== sessionId || record.taskId !== taskId) {
			continue
		}
		if (epoch !== undefined && record.epoch !== epoch) {
			// A DIFFERENT epoch never joins.
			continue
		}
		if (record.capturedAt < openedAt) {
			// Captured BEFORE the incident opened.
			continue
		}
		if (bestBcapt === undefined || record.capturedAt > bestBcapt.capturedAt || position > bestBcaptPosition) {
			bestBcaptPosition = position
			bestBcapt = {
				writerId: record.writerId,
				sessionId: record.sessionId,
				taskId: record.taskId,
				epoch: record.epoch,
				committedPhase: exportSafePhase(record.committedPhase),
				capturedAt: record.capturedAt,
			}
		}
	}
	if (bestBcapt !== undefined) {
		// BCAPT carries an EPOCH and it was compared EXACTLY against the
		// incident's epoch above, so this record IS bound to this
		// incident by its full causal identity. The exact-epoch
		// attribution is PRESERVED.
		return {
			status: "available",
			attribution: "incident_exact",
			scope: "incident",
			outcome: bestBcapt.writerId,
			origin: bestBcapt.writerId,
			sessionId: bestBcapt.sessionId,
			taskId: bestBcapt.taskId,
			epoch: bestBcapt.epoch,
			writerId: bestBcapt.writerId,
			committedPhase: bestBcapt.committedPhase,
			observedAt: bestBcapt.capturedAt,
		}
	}

	return { status: "unavailable", reason: "no_matching_records" }
}

/**
 * Classify the reconciliation timeline's INCIDENT-TIME availability.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01:
 *
 * The FIRST correction read the sink's arming state AT EXPORT TIME and
 * reported `not_armed` / `no_matching_records` as if it described the
 * incident. That is a TEMPORAL ERROR: the sink may have been armed or
 * disarmed at any time between the incident and the export, and the
 * incident does not record the state it was in when it opened.
 *
 * The incident-time availability is therefore `unknown` unless records
 * were ACTUALLY joined to this incident. The export-time arming is
 * returned SEPARATELY and is never used to explain the absence of
 * historical evidence.
 */
function classifyReconciliation(incident: AutomaticIncident): AutomaticIncidentExportReconciliationAvailability {
	// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the
	// ACQUISITION classification taken at the incident's own capture boundary
	// is the availability authority when it exists. It distinguishes a
	// disabled sink from an armed sink that positively observed nothing, from
	// an evicted subject record, from a failed acquisition — none of which
	// "available"/"unknown" could tell apart. Legacy incidents (no captured
	// acquisition) keep the incumbent conservative `unknown`.
	if (incident.reconciliationAcquisition) {
		return incident.reconciliationAcquisition.classification
	}
	if (incident.reconciliationTimeline.length > 0) {
		return "available"
	}
	// The incident-time arming state was never established.
	return "unknown"
}

/**
 * Read the EXPORT-TIME arming state of the reconciliation sink.
 *
 * This is reported separately from the incident-time availability and
 * is NEVER used to explain why an incident's historical evidence is
 * absent.
 */
function readExportTimeArming(): AutomaticIncidentExportArmingState {
	return isReconciliationDiagnosticCaptureEnabled() ? "armed" : "disarmed"
}

/**
 * ONE phase-writer record, in the flat shape the join needs.
 *
 * The flat shape lets the SAME join consume either the LIVE ring or the
 * SEALED copy of that ring.
 */
export interface AutomaticIncidentExportPhaseWriterSource {
	readonly writerId: string
	readonly taskId?: string
	readonly epoch?: number
	readonly previousPhase?: string
	readonly requestedPhase?: string
	readonly committedPhase?: string
	readonly capturedAt?: number
}

/**
 * ONE BCB observation-unavailable record, in the flat join shape.
 */
export interface AutomaticIncidentExportBcaptSource {
	readonly writerId: string
	readonly sessionId: string
	readonly taskId: string | undefined
	readonly epoch: number
	readonly committedPhase: string | undefined
	readonly capturedAt: number
}

/**
 * ONE continuation-cardinality record, in the flat join shape.
 */
export interface AutomaticIncidentExportCcardSource {
	readonly stage: string
	readonly origin: string
	readonly sessionId?: string
	readonly taskId?: string
	readonly at: number
	readonly seq: number
}

/**
 * WHERE the join reads its records from.
 *
 * The default provider reads the LIVE host rings. The sealed provider
 * reads the incident's FROZEN copy of those rings, so a later mutation
 * or eviction of a live recorder cannot change the exported artifact.
 */
export interface AutomaticIncidentExportSourceProvider {
	readonly phaseWriters: readonly AutomaticIncidentExportPhaseWriterSource[]
	readonly bcapt: readonly AutomaticIncidentExportBcaptSource[]
	readonly ccard: readonly AutomaticIncidentExportCcardSource[]
}

/**
 * The LIVE host rings, flattened into the join shape.
 */
function liveExportSourceProvider(): AutomaticIncidentExportSourceProvider {
	return {
		phaseWriters: getTurnStateWriterProvenanceRecords().map((record) => ({
			writerId: record.writerId,
			taskId: record.taskId,
			epoch: record.epoch,
			previousPhase: record.previous.phase,
			requestedPhase: record.requested.phase,
			committedPhase: record.committed.phase,
			capturedAt: record.capturedAt,
		})),
		bcapt: getBcbObservationUnavailableCaptureRecords().map((record) => ({
			writerId: record.writerId,
			sessionId: record.sessionId,
			taskId: record.taskId,
			epoch: record.epoch,
			committedPhase: record.committedPhase,
			capturedAt: record.capturedAt,
		})),
		ccard: getContinuationCardinalityAuthorityCaptureRecords().map((record) => ({
			stage: record.stage,
			origin: record.origin,
			sessionId: record.sessionId,
			taskId: record.taskId,
			at: record.at,
			seq: record.seq,
		})),
	}
}

/**
 * The SEALED copy of the host rings, flattened into the join shape.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W2.2, W3.5):
 *
 * The seal is the incident's OWN frozen copy of the rings, taken at the
 * capture boundary. Reading the join from the seal - rather than from
 * the live rings - is what makes the exported EVIDENCE stable: a
 * record written after the capture cannot appear in the artifact, and a
 * record evicted after the capture cannot disappear from it.
 *
 * A seal that carries no continuation records yields an empty
 * continuation source, which the join reports as `no_matching_records`
 * or `not_armed` rather than silently falling back to the live rings.
 */
export function sealedExportSourceProvider(sealed: AutomaticIncidentSealedEvidence): AutomaticIncidentExportSourceProvider {
	const continuation = sealed.sources.continuationSummary as
		| {
				readonly bcaptRecords?: readonly AutomaticIncidentExportBcaptSource[]
				readonly ccardRecords?: readonly AutomaticIncidentExportCcardSource[]
		  }
		| undefined
	return {
		phaseWriters: (sealed.sources.phaseWriters as readonly AutomaticIncidentExportPhaseWriterSource[] | undefined) ?? [],
		bcapt: continuation?.bcaptRecords ?? [],
		ccard: continuation?.ccardRecords ?? [],
	}
}

/**
 * Join every export source to the incident.
 *
 * This is the ONLY join the production export path needs. It reads
 * EXISTING host rings; it creates no recorder and no protocol.
 *
 * When the incident carries a SEAL, the join reads the seal instead of
 * the live rings, so the exported evidence is the evidence that was
 * captured - not whatever the rings happen to hold at export time.
 */
export function joinAutomaticIncidentExportSources(
	incident: AutomaticIncident,
	provider: AutomaticIncidentExportSourceProvider = liveExportSourceProvider(),
): AutomaticIncidentExportSources {
	const phase = joinPhaseWriters(incident, provider)
	return {
		phaseWriters: phase.records,
		phaseWriterStatus: phase.status,
		continuationSummary: joinContinuation(incident, provider),
		reconciliationAvailability: classifyReconciliation(incident),
		reconciliationExportTimeArming: readExportTimeArming(),
		cacheEvidence: joinCacheEvidence(incident),
	}
}

/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): joins the cache
 * telemetry evidence to the incident.
 *
 * THE JOIN IS IDENTITY-BOUND, NEVER CHRONOLOGICAL. The usage observations are
 * bound to the incident's OWN session/task identity; a task's usage is never
 * attached to an incident by an unrelated chronological position. When the
 * incident's identity is UNOBSERVED the evidence is reported as UNAVAILABLE
 * rather than guessed.
 *
 * THE AVAILABILITY IS TRUTHFUL. A MISSING producer input is NOT
 * automatically `CAPTURE_DISABLED`: capture-disabled means capture was never
 * ARMED, which is a different fact from "the producer did not supply
 * evidence". The distinction is preserved by the capture configuration, and an
 * absent capture configuration is reported as unavailable evidence rather than
 * being silently downgraded to the disabled classification.
 */
/**
 * ACT-CLINEMM-HAA-04-03-C4 — the IDENTITY-BOUND dispatch/usage join.
 *
 * The retained preparation observations are joined to the incumbent dispatch
 * attribution authority's certified dispatch / physical attempt / usage
 * receipt population BY THE EXACT PREPARATION IDENTITY the runtime minted.
 *
 * It never: re-resolves a live binding, uses a timestamp ordinal or the most
 * recent request, sums attempt usage into a logical total, or invents a usage
 * quantity. An identity that matches NO retained dispatch is `unjoined` (a
 * refusal, or an unretained dispatch); more than one match is `ambiguous`.
 * The scope is the incident's OWN session only.
 */
function joinPreparationDispatchBindings(
	sessionId: string,
	taskId: string | undefined,
	records: readonly { readonly preparationRequestId?: string }[],
): Readonly<Record<string, PreparationDispatchBinding>> {
	const bindings: Record<string, PreparationDispatchBinding> = {}
	try {
		// ACT-CLINEMM-HAA-04-03-C7-C2 — EXACT CERTIFIED TASK SCOPE.
		//
		// The retained preparation row is the incident's OWN (it was selected by
		// the incident's session AND task), but the TDP projection this join
		// reads is the session's AUTHORITATIVE scope — the binding resolver's
		// CURRENT task, which may be a DIFFERENT task. The C7-C1 runtime guard
		// refuses a foreign-task certified submission; the archive join must
		// refuse the same foreign invocation, or the archive contradicts the
		// qualified runtime decision.
		//
		// The match is therefore EXACT on all three identities the certified key
		// carries: session, task and preparation. An unavailable incident task
		// establishes nothing and can never contribute a positive association;
		// a known mismatch dominates even when the session and the preparation
		// identity agree.
		const incidentTaskId = typeof taskId === "string" && taskId.length > 0 ? taskId : undefined
		if (incidentTaskId === undefined) return bindings
		const projection = dispatchAttributionProjectionForSession(sessionId)
		const invocations = projection?.invocations ?? []
		for (const record of records) {
			const identity = record.preparationRequestId
			if (typeof identity !== "string" || identity.length === 0) continue
			if (bindings[identity] !== undefined) continue
			const matches = invocations.filter(
				(view) =>
					view.record.key.preparationRequestId === identity &&
					view.record.key.sessionId === sessionId &&
					view.record.key.taskId === incidentTaskId,
			)
			if (matches.length === 0) {
				bindings[identity] = { status: "unjoined" }
				continue
			}
			if (matches.length > 1) {
				bindings[identity] = { status: "ambiguous" }
				continue
			}
			const attempts: PreparationDispatchAttemptBinding[] = (matches[0].attempts ?? []).map((attempt) => {
				const metrics = attempt.metrics
				if (metrics === null) {
					return { attemptId: attempt.attemptId, usageStatus: "unknown" as const }
				}
				const value = (metric: { readonly known: boolean; readonly value?: number }): number | undefined =>
					metric.known === true && typeof metric.value === "number" ? metric.value : undefined
				const input = value(metrics.inputTokens)
				const output = value(metrics.outputTokens)
				const cacheRead = value(metrics.cacheReadTokens)
				const cacheWrite = value(metrics.cacheWriteTokens)
				return {
					attemptId: attempt.attemptId,
					usageStatus: "known" as const,
					...(input !== undefined ? { inputTokens: input } : {}),
					...(output !== undefined ? { outputTokens: output } : {}),
					...(cacheRead !== undefined ? { cacheReadTokens: cacheRead } : {}),
					...(cacheWrite !== undefined ? { cacheWriteTokens: cacheWrite } : {}),
					cacheBasis: metrics.cacheBasis,
					semantics: metrics.semantics,
					basis: metrics.basis,
					...(attempt.disputed ? { disputed: true } : {}),
				}
			})
			bindings[identity] = { status: "joined", attempts }
		}
	} catch {
		// A join failure is an EVIDENCE GAP: no binding is fabricated, and every
		// affected observation stays `unjoined` by the builder's own default.
	}
	return bindings
}

function joinCacheEvidence(incident: AutomaticIncident): CacheEvidenceInput {
	const identity = incident.identity
	const sessionId =
		typeof identity.sessionId === "string" && identity.sessionId !== "UNOBSERVED" ? identity.sessionId : undefined
	const taskId = typeof identity.taskId === "string" && identity.taskId !== "UNOBSERVED" ? identity.taskId : undefined

	// The retained usage evidence, read from the SAME host ring the export
	// path already reads for its other sources.
	const usage = readRetainedUsageEvidence()
	// ACT-CLINEMM-HAA-04-03-C1: the retained PROJECTION ATTRIBUTION is read
	// from the SAME host evidence path, and it is bound by the SAME strict
	// identity discipline below. An incident whose identity is unknown admits
	// no attribution record, and an unbound record never joins.
	const attribution = readRetainedPreparationAttribution()

	if (usage === undefined) {
		// The producer input is UNAVAILABLE — not "capture disabled". The
		// availability classification distinguishes the two, so an absent
		// producer input never masquerades as an armed-but-empty capture.
		//
		// ACT-CLINEMM-HAA-04-03-C4: the PROJECTION ATTRIBUTION is an
		// INDEPENDENT producer input. A missing cache-usage producer must NOT
		// erase the preparation attribution that WAS observed — the archive
		// member is explained by its own availability. The SAME strict
		// incident-identity discipline applies, so an unbound observation
		// still never joins.
		const boundAttribution =
			sessionId === undefined || taskId === undefined
				? []
				: (attribution?.records ?? []).filter((record) => {
						if (record.sessionId === undefined || record.taskId === undefined) return false
						return record.sessionId === sessionId && record.taskId === taskId
					})
		return {
			captureArmed: undefined,
			sessionId,
			taskId,
			observations: [],
			identities: [],
			...(attribution !== undefined
				? {
						projectionAttribution: {
							...(attribution.captureArmed !== undefined ? { captureArmed: attribution.captureArmed } : {}),
							records: boundAttribution,
							retention: attribution.retention,
							...(sessionId !== undefined
								? { dispatchBindings: joinPreparationDispatchBindings(sessionId, taskId, boundAttribution) }
								: {}),
						},
					}
				: {}),
		}
	}

	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): THE JOIN
	// FAILS CLOSED ON INSUFFICIENT IDENTITY.
	//
	// The previous join compared each field only when BOTH sides carried
	// one, so a record with NO identity compared `undefined !== undefined` as
	// EQUAL and was admitted to EVERY incident: an unbound usage observation
	// was attributed to an arbitrary incident.
	//
	// The rule is now EXACT and STRICT:
	//
	//   - the incident must carry BOTH a session and a task identity;
	//   - a record must carry BOTH a session and a task identity;
	//   - both must EQUAL the incident's.
	//
	// An unbound record (no identity) never joins. An incident with an
	// unknown identity never admits a retained record.
	if (sessionId === undefined || taskId === undefined) {
		return {
			captureArmed: usage.captureArmed,
			sessionId,
			taskId,
			observations: [],
			identities: [],
			retention: usage.retention,
			// An incident with an UNKNOWN identity admits no attribution record.
			...(attribution !== undefined
				? {
						projectionAttribution: {
							...(attribution.captureArmed !== undefined ? { captureArmed: attribution.captureArmed } : {}),
							records: [],
							retention: attribution.retention,
						},
					}
				: {}),
		}
	}

	const bound = usage.records.filter((record) => {
		const recordSession = record.identity.sessionId
		const recordTask = record.identity.taskId
		if (recordSession === undefined || recordTask === undefined) {
			// An UNBOUND record is never attributed to an incident.
			return false
		}
		return recordSession === sessionId && recordTask === taskId
	})

	const boundAttribution = (attribution?.records ?? []).filter((record) => {
		if (record.sessionId === undefined || record.taskId === undefined) {
			// An UNBOUND preparation observation never joins.
			return false
		}
		return record.sessionId === sessionId && record.taskId === taskId
	})

	return {
		captureArmed: usage.captureArmed,
		sessionId,
		taskId,
		observations: bound.map((record) => record.observation),
		identities: bound.map((record) => record.identity),
		retention: usage.retention,
		...(attribution !== undefined
			? {
					projectionAttribution: {
						...(attribution.captureArmed !== undefined ? { captureArmed: attribution.captureArmed } : {}),
						records: boundAttribution,
						retention: attribution.retention,
						// ACT-CLINEMM-HAA-04-03-C4: the identity-bound dispatch /
						// physical-attempt / usage-receipt join for THIS incident's
						// own session, keyed by the exact preparation identity.
						dispatchBindings: joinPreparationDispatchBindings(sessionId, taskId, boundAttribution),
					},
				}
			: {}),
	}
}

/**
 * Re-export the record type for the test's convenience.
 */
export type { TurnStateWriterProvenanceRecord }
