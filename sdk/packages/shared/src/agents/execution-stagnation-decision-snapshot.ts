/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
 *
 * THE READ-ONLY DECISION SNAPSHOT.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * The incumbent DEC-01 evidence is published ONLY on the runtime's TERMINAL
 * channels: the abort-request boundary and the terminal-disposition
 * boundary. A manual incident captured while the task is still EXECUTING
 * therefore carries no decision history, because no controlled stop has
 * happened yet.
 *
 * This module builds the SNAPSHOT that makes the SAME incumbent evidence
 * observable at an ordinary, NON-TERMINAL capture boundary.
 *
 * IT IS A READER, NOT A COLLECTOR
 * --------------------------------
 * It duplicates NO history collector. It reads the incumbent
 * {@link ExecutionStagnationDecisionHistory} and the incumbent accounting,
 * and it projects them. It therefore:
 *
 *   - appends NOTHING to the history (inspection is not an event);
 *   - re-runs NO productivity classifier;
 *   - advances and resets NO counter;
 *   - consumes NO recovery allowance;
 *   - clears and drains NOTHING;
 *   - reconstructs NO historical fact from current state.
 *
 * WHAT IT PRODUCES
 * ----------------
 * A single, bounded, privacy-safe structure whose fields are scalars,
 * closed-vocabulary verdicts, opaque identities and the incumbent
 * decision records. It NEVER carries a prompt, a tool payload, a command
 * string, a file path, a message body or a credential.
 *
 * THE AVAILABILITY VOCABULARY
 * ---------------------------
 * The snapshot distinguishes the six states the ACT requires, and it does
 * so with an EXPLICIT availability token rather than by absence:
 *
 *   - `active_with_records`        — the policy is active and the history
 *                                    retains at least one record;
 *   - `active_no_records_yet`      — the policy is active and the history is
 *                                    EMPTY (which is NOT the same as
 *                                    disabled capture);
 *   - `policy_absent_or_disabled`  — no policy, or the policy is disabled;
 *   - `runtime_unavailable`        — there is no live runtime to observe;
 *   - `history_partially_retained` — the history overflowed and the loss is
 *                                    disclosed;
 *   - `capture_failed`             — the snapshot could not be built.
 *
 * An ABSENT field stays ABSENT. It is never substituted with zero or
 * false: a zero unproductive count and an UNOBSERVED unproductive count are
 * materially different facts.
 */

import type {
	ExecutionStagnationAccounting,
	ExecutionStagnationPolicy,
} from "./execution-stagnation";
import type {
	ExecutionStagnationDecisionHistory,
	ExecutionStagnationDecisionRecord,
} from "./execution-stagnation-decision-history";

/**
 * THE AVAILABILITY TOKEN of a decision snapshot.
 *
 * It is a CLOSED vocabulary. A consumer therefore never has to INFER the
 * state from the presence or absence of a field.
 */
export type ExecutionStagnationDecisionSnapshotAvailability =
	/** The policy is active and at least one decision record is retained. */
	| "active_with_records"
	/** The policy is active and NO decision record is retained yet. */
	| "active_no_records_yet"
	/** No stagnation policy is configured, or the policy is disabled. */
	| "policy_absent_or_disabled"
	/** There is no live runtime to observe. */
	| "runtime_unavailable"
	/** The history overflowed; the evicted range is disclosed. */
	| "history_partially_retained"
	/** The snapshot could not be built. */
	| "capture_failed";

/**
 * THE READ-ONLY DECISION SNAPSHOT.
 *
 * Every field is optional, and an absent field means UNKNOWN. The
 * availability token is the ONLY way to read the snapshot's state, so an
 * empty history is never mistaken for a disabled capture.
 */
export interface ExecutionStagnationDecisionSnapshot {
	/**
	 * How the snapshot itself was classified.
	 *
	 * It is the ONLY field that states whether the evidence is present,
	 * absent, partial or unavailable. A consumer MUST read it before
	 * reading anything else.
	 */
	readonly availability: ExecutionStagnationDecisionSnapshotAvailability;
	/** The instant the snapshot was observed. */
	readonly observedAt: string;
	/** The runtime's own run identity, when it is authoritative. */
	readonly runId?: string;
	/** The host-owned session identity, when it is authoritative. */
	readonly sessionId?: string;
	/** The runtime's iteration at the observation boundary. */
	readonly iteration?: number;
	/**
	 * Whether a stagnation policy governs this runtime at all.
	 *
	 * It is `false` when the policy is ABSENT or explicitly disabled, and
	 * `undefined` when the fact could not be established.
	 */
	readonly policyActive?: boolean;
	/** The effective unproductive-round threshold. */
	readonly effectiveUnproductiveRoundThreshold?: number;
	/** The effective EPISODE-scoped recovery allowance. */
	readonly effectiveMaxRecoveryInstructions?: number;
	/** The effective RUN-scoped recovery ceiling. */
	readonly effectiveMaxTotalRecoveryInstructions?: number;
	/** The consecutive unproductive-round count at the observation boundary. */
	readonly unproductiveRounds?: number;
	/** The EPISODE-scoped recovery count at the observation boundary. */
	readonly episodeRecoveryInstructions?: number;
	/** The RUN-scoped recovery count at the observation boundary. */
	readonly runRecoveryInstructions?: number;
	/**
	 * The identity of the last round whose verdict the stagnation
	 * mechanism ACCEPTED.
	 *
	 * It is the acceptance record's own sequence number, so a consumer
	 * can resolve it against the retained records BY IDENTITY.
	 */
	readonly lastAcceptedProgressSeq?: number;
	/** The iteration of the last accepted progress round. */
	readonly lastAcceptedProgressIteration?: number;
	/** The verdict of the last accepted progress round. */
	readonly lastAcceptedProgressProductivity?: string;
	/** The identity of the last recovery charge. */
	readonly lastRecoveryChargeSeq?: number;
	/**
	 * Whether a recovery instruction is PENDING inclusion.
	 *
	 * It is `true` when the accounting was charged and the request
	 * assembly boundary has NOT yet observed whether the instruction
	 * reached a request. It is `undefined` when the fact could not be
	 * established — never `false` as a substitute.
	 */
	readonly recoveryInclusionPending?: boolean;
	/**
	 * Whether a terminal stop is PENDING.
	 *
	 * It is `true` only when the runtime has actually requested a
	 * stagnation stop and the disposition is not committed yet. It is
	 * `undefined` when the fact could not be established.
	 */
	readonly terminalStopPending?: boolean;
	/** The lowest retained sequence number, when a record is retained. */
	readonly retainedFromSeq?: number;
	/** The highest retained sequence number, when a record is retained. */
	readonly retainedToSeq?: number;
	/** The retained record count. */
	readonly retainedCount: number;
	/** The configured maximum retained record count. */
	readonly maxRecords: number;
	/** The configured maximum retained byte volume. */
	readonly maxBytes: number;
	/**
	 * The retained byte volume.
	 *
	 * It is an ESTIMATE, and `retainedBytesIsEstimate` says so. The byte
	 * bound is enforced against the SAME estimate, so the claim and the
	 * measurement cannot disagree.
	 */
	readonly retainedBytes?: number;
	/** Whether the retained byte volume is an estimate. */
	readonly retainedBytesIsEstimate?: boolean;
	/** Whether any record was evicted from the history. */
	readonly truncated?: boolean;
	/** The number of evicted records. */
	readonly droppedCount?: number;
	/** The lowest evicted sequence number. */
	readonly droppedFromSeq?: number;
	/** The highest evicted sequence number. */
	readonly droppedToSeq?: number;
	/**
	 * The number of records that could not be captured at all.
	 *
	 * A capture failure is counted, so the loss is disclosed rather than
	 * silent.
	 */
	readonly appendFailureCount?: number;
	/**
	 * THE RECORDS THIS OBSERVATION CARRIES.
	 *
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3).
	 *
	 * It is the ACTUAL CURRENTLY RETAINED history, in its entirety: every
	 * retained record, with NO record-kind filter and NO incremental
	 * window.
	 *
	 * WHY IT IS THE WHOLE HISTORY.
	 *
	 * The snapshot is taken ONCE, at the MANUAL CAPTURE BOUNDARY, and is
	 * sealed with the rest of the incident evidence. It is not republished
	 * on every round, so there is no repeated-publication cost to amortize
	 * and therefore no reason to withhold any retained record.
	 *
	 * The pre-correction design published a snapshot on the ordinary
	 * `model_request_start` boundary and therefore had to narrow what it
	 * carried: a materiality gate suppressed ordinary accounting changes,
	 * a record-kind filter excluded the round observations, the accounting
	 * transitions and the recovery evaluations, and a publication cursor
	 * advanced across the omitted records. The result was a STALE latest
	 * snapshot and an unreconstructable history.
	 *
	 * At the capture boundary those defects are gone: the exported records
	 * exactly conserve the authoritative retained sequence identities and
	 * the allowed fields for that run.
	 *
	 * `retainedCount`, `retainedFromSeq` and `retainedToSeq` describe the
	 * WHOLE retained history, so a consumer always knows the complete
	 * extent of the evidence and can detect a gap.
	 */
	readonly records?: readonly ExecutionStagnationDecisionRecord[];
}

/**
 * The INPUT of a decision snapshot.
 *
 * It is the incumbent state, read at the observation boundary. The
 * builder never reaches past these values for anything else.
 */
export interface ExecutionStagnationDecisionSnapshotInput {
	/** The incumbent policy, when one is configured. */
	readonly policy: ExecutionStagnationPolicy | undefined;
	/** The incumbent accounting, when a live runtime holds it. */
	readonly accounting: ExecutionStagnationAccounting | undefined;
	/** The incumbent decision history, when a live runtime holds it. */
	readonly history: ExecutionStagnationDecisionHistory | undefined;
	/** The runtime's own run identity. */
	readonly runId?: string | undefined;
	/** The host-owned session identity. */
	readonly sessionId?: string | undefined;
	/** The runtime's iteration at the observation boundary. */
	readonly iteration?: number | undefined;
	/** Whether a recovery instruction is pending inclusion. */
	readonly recoveryInclusionPending?: boolean | undefined;
	/** Whether a terminal stop is pending. */
	readonly terminalStopPending?: boolean | undefined;
	/** The instant the snapshot was observed. */
	readonly observedAt: string;
}

/**
 * BUILD THE READ-ONLY DECISION SNAPSHOT.
 *
 * It is FAIL-CLOSED: if the incumbent state cannot be read, the snapshot
 * reports `capture_failed` and carries NO partial claim. It never
 * substitutes a default for a fact it could not establish.
 */
export function buildExecutionStagnationDecisionSnapshot(
	input: ExecutionStagnationDecisionSnapshotInput,
): ExecutionStagnationDecisionSnapshot {
	try {
		const { policy, accounting, history } = input;
		// THE POLICY'S OWN STATE.
		//
		// A policy that is absent, or explicitly disabled, means the
		// stagnation mechanism is not governing this runtime at all. That
		// is a DIFFERENT fact from "the mechanism is active but has not
		// recorded anything yet", and the two must never be conflated.
		const policyActive = policy !== undefined && policy.enabled !== false;
		const effectiveUnproductiveRoundThreshold =
			policyActive && policy !== undefined
				? Math.max(1, Math.floor(policy.unproductiveRoundThreshold))
				: undefined;
		const effectiveMaxRecoveryInstructions =
			policyActive && policy !== undefined
				? Math.max(0, policy.maxRecoveryInstructions)
				: undefined;
		const effectiveMaxTotalRecoveryInstructions =
			policyActive && policy !== undefined
				? Math.max(
						0,
						policy.maxTotalRecoveryInstructions ??
							policy.maxRecoveryInstructions,
					)
				: undefined;
		// THE INCUMBENT HISTORY.
		//
		// It is READ, never appended to and never drained.
		const records = history?.records() ?? [];
		const truncation = history?.truncation();
		const retainedCount = truncation?.retainedCount ?? records.length;
		const lastAccepted = records
			.filter((record) => record.kind === "progress_acceptance")
			.at(-1);
		const lastCharge = records
			.filter((record) => record.kind === "recovery_charge")
			.at(-1);
		const truncated = truncation?.truncated ?? false;
		// THE CARRIED RECORDS.
		//
		// They are the ACTUAL CURRENTLY RETAINED records, in their
		// entirety. There is NO record-kind filter and NO incremental
		// window: the snapshot is taken ONCE, at the capture boundary, so
		// there is no repeated-publication cost to amortize and no reason
		// to withhold any retained record.
		//
		// The pre-correction design narrowed what it carried, because it
		// republished on every round: a materiality gate suppressed
		// ordinary accounting changes, a record-kind filter excluded the
		// round observations, the accounting transitions and the recovery
		// evaluations, and a publication cursor advanced across the
		// omitted records. At the capture boundary the exported records
		// therefore exactly conserve the authoritative retained sequence
		// identities and the allowed fields for that run.
		//
		// The retained EXTENT (count, first and last sequence) describes the
		// WHOLE retained history, so a consumer knows the complete evidence
		// extent and can detect a gap.
		const carriedRecords = records;

		// THE AVAILABILITY TOKEN.
		//
		// The order of the tests is load-bearing: a PARTIALLY retained
		// history is reported as partial even though it also holds
		// records, because the loss is the operationally important fact.
		let availability: ExecutionStagnationDecisionSnapshotAvailability;
		if (history === undefined && accounting === undefined) {
			availability = "runtime_unavailable";
		} else if (!policyActive) {
			availability = "policy_absent_or_disabled";
		} else if (truncated) {
			availability = "history_partially_retained";
		} else if (retainedCount > 0) {
			availability = "active_with_records";
		} else {
			availability = "active_no_records_yet";
		}
		return {
			availability,
			observedAt: input.observedAt,
			...(input.runId !== undefined ? { runId: input.runId } : {}),
			...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
			...(input.iteration !== undefined ? { iteration: input.iteration } : {}),
			policyActive,
			...(effectiveUnproductiveRoundThreshold !== undefined
				? { effectiveUnproductiveRoundThreshold }
				: {}),
			...(effectiveMaxRecoveryInstructions !== undefined
				? { effectiveMaxRecoveryInstructions }
				: {}),
			...(effectiveMaxTotalRecoveryInstructions !== undefined
				? { effectiveMaxTotalRecoveryInstructions }
				: {}),
			// THE ACCOUNTING.
			//
			// It is carried ONLY when the live runtime actually holds it.
			// An absent accounting leaves the counters ABSENT — never zero.
			...(accounting !== undefined
				? {
						unproductiveRounds: accounting.unproductiveRounds,
						episodeRecoveryInstructions: accounting.instructionsInjected,
						runRecoveryInstructions: accounting.runInstructionsInjected,
					}
				: {}),
			...(lastAccepted !== undefined
				? {
						lastAcceptedProgressSeq: lastAccepted.seq,
						lastAcceptedProgressIteration: lastAccepted.iteration,
						...(lastAccepted.productivity !== undefined
							? { lastAcceptedProgressProductivity: lastAccepted.productivity }
							: {}),
					}
				: {}),
			...(lastCharge !== undefined
				? { lastRecoveryChargeSeq: lastCharge.seq }
				: {}),
			...(input.recoveryInclusionPending !== undefined
				? { recoveryInclusionPending: input.recoveryInclusionPending }
				: {}),
			...(input.terminalStopPending !== undefined
				? { terminalStopPending: input.terminalStopPending }
				: {}),
			...(carriedRecords.length > 0 ? { records: carriedRecords } : {}),
			...(records.length > 0
				? {
						retainedFromSeq: records[0]?.seq,
						retainedToSeq: records[records.length - 1]?.seq,
					}
				: {}),
			retainedCount,
			maxRecords: truncation?.maxRecords ?? 0,
			maxBytes: truncation?.maxBytes ?? 0,
			...(truncation?.retainedBytes !== undefined
				? {
						retainedBytes: truncation.retainedBytes,
						retainedBytesIsEstimate: truncation.retainedBytesIsEstimate,
					}
				: {}),
			...(truncation !== undefined
				? {
						truncated: truncation.truncated,
						droppedCount: truncation.droppedCount,
						...(truncation.droppedFromSeq !== undefined
							? { droppedFromSeq: truncation.droppedFromSeq }
							: {}),
						...(truncation.droppedToSeq !== undefined
							? { droppedToSeq: truncation.droppedToSeq }
							: {}),
						appendFailureCount: truncation.appendFailureCount,
					}
				: {}),
		};
	} catch {
		// A snapshot failure must never interrupt execution, and it must
		// never be presented as a complete capture.
		return {
			availability: "capture_failed",
			observedAt: input.observedAt,
			records: [],
			retainedCount: 0,
			maxRecords: 0,
			maxBytes: 0,
		};
	}
}
