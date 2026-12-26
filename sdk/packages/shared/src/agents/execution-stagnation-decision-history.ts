/**
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE (DEC-01).
 *
 * THE BOUNDED EXECUTION-STAGNATION DECISION HISTORY.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * The incumbent terminal snapshot reports CURRENT-STATE predicates only: the
 * consecutive unproductive count, the episode-scoped and run-scoped
 * instruction counters, the effective thresholds and the last round's
 * productivity verdict. Those facts answer "what does the accounting look
 * like NOW", but they CANNOT answer "what actually happened".
 *
 * The incumbent runtime does not retain the event history, and its own source
 * says so: the runtime "does not retain the event history that would
 * support" a historical reset event, and it "does not retain the event
 * history that would establish which bound first" for the exhaustion
 * ordering.
 *
 * This module defines the MISSING evidence as a BOUNDED, IDENTITY-BOUND
 * record of the decisions the runtime actually took — never a retrospective
 * reconstruction.
 *
 * WHAT THIS MODULE DOES NOT DO
 * -----------------------------
 * It defines no authority, no policy and no lifecycle of its own:
 *
 *   - it does not decide anything;
 *   - it does not count anything;
 *   - it does not inject anything;
 *   - it does not mutate the runtime's accounting.
 *
 * The RUNTIME owns the accounting; this module owns the VOCABULARY of the
 * history it records. Every record is produced from a value the runtime had
 * ALREADY computed, so a record can never disagree with the decision it
 * describes.
 *
 * PRIVACY / HONESTY DISCIPLINE
 * -----------------------------
 * A decision record carries ONLY closed-vocabulary verdicts, numeric
 * accounting values, boolean predicates and opaque identities. It NEVER
 * carries a prompt, a tool input, a tool output, a command string, a file
 * path or a message body.
 */

/**
 * The KIND of a decision-history record.
 *
 * The vocabulary separates the seven distinctions the incident evidence
 * must make:
 *
 *   - `round_observation`      — an OBSERVATION: the productivity verdict
 *                                the runtime classified for one round.
 *   - `round_accounting`       — an ACCOUNTING TRANSITION: the before/after
 *                                values as they were APPLIED.
 *   - `progress_acceptance`    — an OBSERVATION: a progress round that the
 *                                stagnation mechanism ACCEPTED.
 *   - `recovery_evaluation`    — an EVALUATION: the recovery eligibility
 *                                decision and its reason.
 *   - `recovery_charge`         — an ACCOUNTING CHARGE: the recovery
 *                                allowance was actually charged.
 *   - `recovery_injection`     — a REQUEST INCLUSION: an instruction that was
 *                                actually carried by an assembled request.
 *   - `recovery_delivery`      — a QUALIFIED INVOCATION OUTCOME: the model
 *                                invocation that carried a charged
 *                                instruction produced an applicable response,
 *                                so a recovery OPPORTUNITY was established.
 *   - `terminal_evaluation`    — a TERMINAL DECISION: the evaluation that
 *                                concluded the recovery was exhausted.
 *   - `terminal_application`   — an APPLIED OUTCOME: whether the stop was
 *                                actually applied.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * `recovery_charge` and `recovery_injection` are SEPARATE kinds because
 * they are separate facts. A charge establishes that the accounting moved;
 * it does NOT establish that any instruction reached a provider request. The
 * inclusion kind exists so the two facts can never be conflated.
 */
export type ExecutionStagnationDecisionRecordKind =
	| "round_observation"
	| "round_accounting"
	| "progress_acceptance"
	| "recovery_evaluation"
	| "recovery_charge"
	| "recovery_injection"
	| "recovery_delivery"
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * A BOUNDED OBSERVER-BOUNDARY EVALUATION: the observation facts the
	 * request-inclusion observer actually read while evaluating ONE pending
	 * recovery attempt at ONE assembled request.
	 *
	 * It is a SEPARATE kind from `recovery_injection` on purpose. The
	 * injection record states the OUTCOME the runtime concluded; this record
	 * states WHAT THE OBSERVER SAW that led to it — the inspected request
	 * identity, the independently recomputed instruction-content matches,
	 * the authority-metadata attribution counts and whether the attributable
	 * message carried readable text.
	 *
	 * It is TEMPORARY diagnostic instrumentation with a removal trigger: it
	 * is recorded ONLY while the observer-boundary probe is armed, and it is
	 * removed together with its activation switch once the applicable
	 * observation exists.
	 */
	| "recovery_observer_evaluation"
	| "terminal_evaluation"
	| "terminal_application";

/**
 * The TRANSITION an accounting record reports.
 *
 * The distinction matters: a counter that is zero does NOT establish that a
 * reset occurred, and a counter above zero does NOT establish when it
 * advanced. The transition names what actually happened.
 */
export type ExecutionStagnationAccountingTransition =
	/** The consecutive unproductive-round counter advanced by one. */
	| "advanced"
	/** The consecutive unproductive-round counter was preserved. */
	| "preserved"
	/** The consecutive unproductive-round counter was reset to zero. */
	| "streak_reset"
	/** The EPISODE-scoped allowance was discharged to zero. */
	| "episode_reset"
	/** The RUN-scoped ceiling was preserved while the episode was discharged. */
	| "episode_reset_run_preserved"
	/** The EPISODE-scoped allowance advanced by one (an injection). */
	| "episode_charged"
	/** No accounting transition was applied at this boundary. */
	| "none";

/**
 * WHY a recovery evaluation concluded what it concluded.
 *
 * This is the CLOSED vocabulary that distinguishes "the allowance remains"
 * from "the allowance is spent", and it names WHICH limit was spent
 * WITHOUT claiming a historical ordering that the evidence cannot establish.
 */
export type ExecutionStagnationRecoveryEvaluationReason =
	/** The streak had not yet reached the effective threshold. */
	| "below_threshold"
	/** A corrective instruction was admitted; both limits still had room. */
	| "available"
	/** The EPISODE-scoped allowance was spent. */
	| "episode_allowance_exhausted"
	/** The RUN-scoped absolute ceiling was spent. */
	| "run_ceiling_exhausted"
	/** Both limits were spent at this boundary. */
	| "both_exhausted"
	/**
	 * ACT-CLINEMM-ESPC-03-C1-C1 (K03) — THE INDEPENDENT
	 * RECONNAISSANCE-CONTINUATION ENTITLEMENT WAS EXHAUSTED.
	 *
	 * Neither recovery allowance need be spent: the binding limit is the
	 * finite continuation ENTITLEMENT (the round's observation was new but
	 * the reconnaissance grace was already gone), reported through the
	 * incumbent `allowance_exhausted` kind under its own distinct reason.
	 * Attributing it to `run_ceiling_exhausted` or
	 * `episode_allowance_exhausted` would assert a recovery budget was
	 * spent when it may not have been.
	 */
	| "reconnaissance_continuation_exhausted"
	/** No stagnation policy was configured, so no evaluation was possible. */
	| "policy_absent";

/**
 * Whether a recorded recovery instruction was ACTUALLY injected.
 *
 * The incumbent distinguishes PLANNING from INJECTION, and this vocabulary
 * preserves that distinction: an instruction that was prepared but never
 * carried by an assembled request is not reported as injected.
 *
 * ACT-CLINEMM-STAGNATION-RECOVERY-ACCOUNTING-01 (SRA-01).
 *
 * THE TELEMETRY REPAIR.
 *
 * The incumbent vocabulary had exactly two tokens, and it UNDERSTATED the
 * case the runtime actually observes. At the request-assembly boundary the
 * runtime distinguishes FOUR states, and only two of them were expressible:
 *
 *   - the instruction CARRIED the assembled request        -> `injected`
 *   - the instruction was prepared and inserted into the
 *     runtime's canonical transcript, but the assembled
 *     request did not carry it                            -> was expressible
 *   - the attempt was SUPERSEDED by a later attempt before
 *     the request was assembled                            -> was NOT expressible
 *   - the attempt was never observed at the assembly
 *     boundary at all (the turn ended first)               -> was NOT expressible
 *
 * The repair adds the two missing tokens AND splits the negative case, so a
 * consumer can tell "the runtime did its part and the request-shaping seam
 * dropped it" from "nothing was ever prepared".
 *
 * IT IS TELEMETRY ONLY. It changes NO accounting: the allowance is charged at
 * the charge boundary exactly as before, the thresholds are untouched, and no
 * run ceiling is reset. It only makes the OBSERVED outcome expressible.
 */
export type ExecutionStagnationRecoveryInjectionOutcome =
	/** The instruction was assembled into the next model request. */
	| "injected"
	/**
	 * The instruction was prepared but never reached a request.
	 *
	 * SRA-01: this token is RETAINED for backward compatibility. It means
	 * "prepared, and the assembled request did not carry it" — and it does
	 * NOT distinguish WHY. The refined token below names the cause.
	 */
	| "prepared_not_injected"
	/**
	 * SRA-01: the instruction was prepared AND inserted into the runtime's
	 * canonical transcript, but the assembled provider-bound request did not
	 * carry it.
	 *
	 * THE RUNTIME'S PART WAS DONE. The instruction left the runtime; it did
	 * not reach the provider. A consumer can therefore distinguish this from
	 * a case in which the runtime never prepared anything.
	 */
	| "prepared_transcript_not_delivered"
	/**
	 * SRA-01: the attempt was superseded — a later recovery attempt
	 * replaced it before the request was assembled.
	 */
	| "superseded"
	/**
	 * SRA-01: the attempt was never observed at the request-assembly
	 * boundary, so its outcome is UNKNOWN.
	 *
	 * This is the honest token for "the runtime charged the allowance and
	 * the turn ended before the request was assembled". It is never
	 * reported as delivered and never as discarded.
	 */
	| "unknown";

/**
 * The APPLIED outcome of a terminal stop.
 *
 * A recommendation is not an application. The runtime reports the applied
 * outcome only when it actually applied it.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * The vocabulary distinguishes THREE states:
 *
 *   - `requested`  — the terminal authority CONCLUDED a stop and the abort
 *                    was requested at the abort-request boundary. The run's
 *                    terminal disposition was not yet committed at that
 *                    boundary, so an applied outcome MUST NOT be claimed.
 *   - `applied`    — the run's terminal disposition was actually committed.
 *   - `not_applied` — the authority concluded a stop but the run continued.
 */
export type ExecutionStagnationTerminalOutcome =
	/** The stop was REQUESTED at the abort-request boundary. */
	| "requested"
	/** The stop was requested and the run's terminal disposition committed. */
	| "applied"
	/** The terminal authority concluded a stop, but the run continued. */
	| "not_applied";

/**
 * The EVALUATION that concluded a terminal stop.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * The evaluation is a CLOSED vocabulary. It is reported only when the
 * evaluation actually happened at its authoritative boundary; it is never
 * assumed from the fact that a stop was requested.
 */
export type ExecutionStagnationTerminalEvaluation =
	/** The recovery allowance was exhausted at the terminal boundary. */
	| "recovery_exhausted"
	/** The evaluation could not be established at this boundary. */
	| "unavailable";

/**
 * ONE decision-history record.
 *
 * Every field is a scalar, a closed-vocabulary verdict, an opaque identity
 * or a boolean. There is no free-form text slot and no structure slot.
 */
export interface ExecutionStagnationDecisionRecord {
	/**
	 * The kind of record. See {@link ExecutionStagnationDecisionRecordKind}.
	 */
	readonly kind: ExecutionStagnationDecisionRecordKind;
	/**
	 * The MONOTONIC sequence number of this record within the history.
	 *
	 * It establishes ORDER, not causal dependence. A causal claim requires the
	 * explicit identity references below.
	 */
	readonly seq: number;
	/**
	 * The runtime iteration the record was produced at.
	 *
	 * It is the runtime's own counter, so it identifies the round boundary
	 * the record was taken at.
	 */
	readonly iteration: number;
	/**
	 * The identity of the round the record belongs to.
	 *
	 * This is the CAUSAL PREDECESSOR reference: a progress-acceptance record
	 * names the round whose verdict was accepted, and a recovery-injection
	 * record names the round that triggered it.
	 */
	readonly roundSeq?: number;
	/**
	 * The identity of the round that FOLLOWED this one, when the record
	 * caused a subsequent round.
	 */
	readonly nextRoundSeq?: number;
	/**
	 * The productivity verdict the runtime classified for the round.
	 *
	 * It is the verdict the runtime ACTUALLY CONSUMED, never a
	 * reclassification performed for telemetry.
	 */
	readonly productivity?: string;
	/**
	 * Whether the round's verdict was accepted as meaningful progress by the
	 * stagnation mechanism.
	 */
	readonly progressAccepted?: boolean;
	/**
	 * The ACCOUNTING TRANSITION applied at this boundary.
	 */
	readonly transition?: ExecutionStagnationAccountingTransition;
	/** The consecutive unproductive-round count BEFORE the transition. */
	readonly unproductiveRoundsBefore?: number;
	/** The consecutive unproductive-round count AFTER the transition. */
	readonly unproductiveRoundsAfter?: number;
	/** The EPISODE-scoped allowance BEFORE the transition. */
	readonly episodeInstructionsBefore?: number;
	/** The EPISODE-scoped allowance AFTER the transition. */
	readonly episodeInstructionsAfter?: number;
	/** The RUN-scoped ceiling BEFORE the transition. */
	readonly runInstructionsBefore?: number;
	/** The RUN-scoped ceiling AFTER the transition. */
	readonly runInstructionsAfter?: number;
	/**
	 * The recovery evaluation's reason. See
	 * {@link ExecutionStagnationRecoveryEvaluationReason}.
	 */
	readonly evaluationReason?: ExecutionStagnationRecoveryEvaluationReason;
	/**
	 * The recovery attempt's EPISODE-scoped counter.
	 *
	 * It is the value the EPISODE-scoped allowance held after the charge.
	 * It is NOT a run-unique identity: the episode counter is discharged by
	 * an episode reset, so two different attempts in one run can share it.
	 * Use {@link recoveryAttemptRef} to identify an attempt uniquely.
	 */
	readonly attempt?: number;
	/**
	 * The RUN-UNIQUE identity of the recovery attempt.
	 *
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	 *
	 * The episode-local counter alone cannot identify an attempt: an episode
	 * reset discharges it, so the same number names different attempts at
	 * different points of one run. This reference is unique within the run
	 * and is the identity that joins the charge, the request inclusion and
	 * any later accounting to ONE attempt.
	 */
	readonly recoveryAttemptRef?: string;
	/**
	 * The identity of the charge this record follows or belongs to.
	 *
	 * It is the CAUSAL PREDECESSOR reference that joins a request
	 * inclusion to the accounting charge that authorised it.
	 */
	readonly chargeSeq?: number;
	/**
	 * Whether the recovery instruction was actually injected.
	 */
	readonly injectionOutcome?: ExecutionStagnationRecoveryInjectionOutcome;
	/**
	 * The provider request the recovery instruction became part of.
	 *
	 * It is recorded ONLY when the instruction actually reached an assembled
	 * request, so its presence is itself evidence of injection.
	 */
	readonly modelRequestId?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01 (RID-01, W6).
	 *
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W3) — THE PREPARATION
	 * FINGERPRINT (NOT AN OBSERVED CONTENT DIGEST).
	 *
	 * It is a `sha256` hex digest computed at the PREPARATION boundary (the
	 * charge) from the instruction text the runtime prepared for this
	 * attempt.
	 *
	 * WHAT IT DOES NOT ESTABLISH
	 * --------------------------
	 * It is NOT, by itself, an observation of the content that reached a
	 * request. The predecessor presented this value on the request-inclusion
	 * record as if it were an independently observed content digest, which it
	 * never was: the inclusion record re-states the SAME value the charge
	 * computed, so it can only fingerprint what was PREPARED.
	 *
	 * The independently OBSERVED content digest is a SEPARATE field —
	 * {@link observedInstructionDigest} — computed from the instruction text
	 * actually found in the assembled request. Only a comparison of the two
	 * supports a content-integrity claim.
	 *
	 * It is a bounded opaque digest (64 lowercase hex chars), never
	 * free-form text, so no raw prompt is ever exported.
	 */
	readonly instructionDigest?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-INSTRUCTION-DELIVERY-01-C1 (W3) — THE OBSERVED
	 * INSTRUCTION CONTENT DIGEST.
	 *
	 * A `sha256` hex digest computed from the instruction text ACTUALLY
	 * FOUND in the assembled request at the request-inclusion boundary.
	 *
	 * WHY IT IS SEPARATE FROM `instructionDigest`
	 * ------------------------------------------
	 * The preparation fingerprint describes what the runtime PREPARED; this
	 * describes what the request actually CARRIED. Reporting the preparation
	 * value as if it were an observation would launder a preparation claim
	 * into a content-integrity claim.
	 *
	 * A consumer compares the two values:
	 *
	 *   - equal  -> the request carried the SAME bytes that were prepared;
	 *   - differ -> the instruction content was REPLACED downstream, so the
	 *               model did not receive the prepared instruction.
	 *
	 * It is ABSENT when the observer could not read the instruction text
	 * (the fact is then NOT ESTABLISHED, never "unchanged"). It is a bounded
	 * opaque digest, so privacy is preserved.
	 */
	readonly observedInstructionDigest?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * THE CHARGE ITERATION.
	 *
	 * The runtime iteration the recovery attempt was CHARGED at. The record's
	 * own `iteration` is the iteration the OBSERVER evaluated the assembled
	 * request at, so the two are DISTINCT facts and can be compared.
	 */
	readonly chargeIteration?: number;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * THE INSPECTED MODEL REQUEST IDENTITY.
	 *
	 * The request identity the observer ACTUALLY inspected. It is reported
	 * whether or not the attempt was delivered, so an observation can be
	 * bound to the exact assembled request — not to a timestamp and not to
	 * the identity an earlier delivered attempt happened to carry.
	 *
	 * It is a bounded opaque identity (`req_` + a producer-minted suffix),
	 * never free-form text.
	 */
	readonly inspectedModelRequestId?: string;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * HOW MANY MESSAGES CARRY THE PREPARED INSTRUCTION CONTENT.
	 *
	 * Counted by RE-COMPUTING the canonical text digest of every message's
	 * readable text and comparing it against the PREPARATION digest. The
	 * metadata is deliberately NOT consulted, so correct content with a lost
	 * attribution is a distinct observation from absent content.
	 */
	readonly instructionContentMatchCount?: number;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * HOW MANY MESSAGES CARRY THE RECOVERY AUTHORITY METADATA.
	 */
	readonly authorityMetadataMessageCount?: number;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * HOW MANY MESSAGES MATCH THE EXACT PENDING ATTEMPT REFERENCE (with the
	 * authority metadata present).
	 */
	readonly attemptRefMatchCount?: number;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * WHETHER THE SELECTED ATTRIBUTABLE MESSAGE CONTAINS READABLE TEXT.
	 *
	 * `false` with a matching attribution is the "attribution survived, the
	 * content did not" case; it is NEVER reported as a content match.
	 */
	readonly attributableMessageHasText?: boolean;
	/**
	 * ACT-CLINEMM-RECOVERY-OBSERVER-BOUNDARY-CAPTURE-01 (ROBC-01, A1).
	 *
	 * WHETHER THE PENDING ATTEMPT WAS CLEARED BY THIS EVALUATION.
	 *
	 * It is read from the observer's own post-evaluation state, so a retained
	 * pending attempt is distinguishable from a cleared one instead of being
	 * assumed.
	 */
	readonly pendingAttemptCleared?: boolean;
	/**
	 * Whether the terminal stop was actually applied.
	 */
	readonly terminalOutcome?: ExecutionStagnationTerminalOutcome;
	/**
	 * The EVALUATION that concluded the terminal stop.
	 *
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	 *
	 * It is reported only when the evaluation actually happened at its
	 * authoritative boundary; it is never inferred from the fact that a stop
	 * was requested.
	 */
	readonly terminalEvaluation?: ExecutionStagnationTerminalEvaluation;
	/**
	 * The identity of the terminal evaluation this record follows.
	 *
	 * It is the CAUSAL PREDECESSOR reference that joins an applied outcome
	 * to the evaluation that concluded it.
	 */
	readonly terminalEvaluationSeq?: number;
	/**
	 * The terminal stop reason, as the canonical bounded identifier.
	 *
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	 *
	 * It is the RUNTIME's canonical closed stop-reason vocabulary, NOT an
	 * arbitrary string: the export boundary restricts it to the incumbent
	 * vocabulary so it can never become a covert channel for free-form text.
	 */
	readonly stopReason?: string;
	/**
	 * The effective thresholds the evaluator consumed.
	 */
	readonly effectiveUnproductiveRoundThreshold?: number;
	/** The effective EPISODE-scoped allowance the evaluator consumed. */
	readonly effectiveMaxRecoveryInstructions?: number;
	/** The effective RUN-scoped ceiling the evaluator consumed. */
	readonly effectiveMaxTotalRecoveryInstructions?: number;
}

/**
 * The maximum number of decision-history records the runtime retains.
 *
 * The bound is a CAPACITY, not a promise of completeness: when the history
 * overflows, the oldest records are evicted and the loss is DISCLOSED
 * through {@link ExecutionStagnationDecisionHistory.truncation}.
 */
export const EXECUTION_STAGNATION_DECISION_HISTORY_MAX_RECORDS = 512;

/**
 * The maximum serialized byte volume the runtime retains.
 *
 * It exists so a pathological trajectory cannot grow the history without
 * bound, and so the retained volume is measurable.
 */
export const EXECUTION_STAGNATION_DECISION_HISTORY_MAX_BYTES = 262_144;

/**
 * The bounded decision history.
 *
 * It is a RING BUFFER: when it overflows, the OLDEST record is evicted and
 * the eviction is counted and disclosed. It never grows without bound.
 *
 * The history is OBSERVATIONAL: appending a record never influences the
 * runtime's accounting, verdicts or decisions.
 */
export class ExecutionStagnationDecisionHistory {
	private readonly retained: ExecutionStagnationDecisionRecord[] = [];
	private nextSeq = 1;
	private evictedCount = 0;
	private evictedFromSeq: number | undefined;
	private evictedToSeq: number | undefined;
	private byteVolume = 0;
	/**
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	 *
	 * THE COUNT OF APPEND FAILURES.
	 *
	 * A record that fails to serialize is DROPPED — a capture failure is
	 * never presented as a complete capture. It is also COUNTED, so the
	 * loss is DISCLOSED rather than silent: a consumer can tell that a
	 * record was lost, instead of inferring that it never existed.
	 */
	private appendFailureCount = 0;

	constructor(
		private readonly maxRecords: number = EXECUTION_STAGNATION_DECISION_HISTORY_MAX_RECORDS,
		private readonly maxBytes: number = EXECUTION_STAGNATION_DECISION_HISTORY_MAX_BYTES,
	) {}

	/**
	 * Append ONE record.
	 *
	 * The record's sequence number is ASSIGNED here, so the order is the
	 * order of the boundary that produced it. A record that fails to
	 * serialize is DROPPED and COUNTED — a capture failure is never
	 * presented as a complete capture, and it is never silent.
	 */
	append(
		record: Omit<ExecutionStagnationDecisionRecord, "seq">,
	): ExecutionStagnationDecisionRecord | undefined {
		try {
			const stamped: ExecutionStagnationDecisionRecord = {
				...record,
				seq: this.nextSeq++,
			};
			this.retained.push(stamped);
			this.byteVolume += estimateRecordBytes(stamped);
			this.enforceBounds();
			return stamped;
		} catch {
			// A capture failure must never interrupt execution.
			this.appendFailureCount += 1;
			return undefined;
		}
	}

	/**
	 * Enforce the bounded capacity.
	 *
	 * The OLDEST records are evicted first. The evicted range is disclosed so
	 * a consumer can tell that history was lost.
	 */
	private enforceBounds(): void {
		while (
			this.retained.length > this.maxRecords ||
			this.byteVolume > this.maxBytes
		) {
			const evicted = this.retained.shift();
			if (evicted === undefined) {
				break;
			}
			this.byteVolume -= estimateRecordBytes(evicted);
			this.evictedCount += 1;
			this.evictedFromSeq =
				this.evictedFromSeq === undefined
					? evicted.seq
					: Math.min(this.evictedFromSeq, evicted.seq);
			this.evictedToSeq =
				this.evictedToSeq === undefined
					? evicted.seq
					: Math.max(this.evictedToSeq, evicted.seq);
		}
	}

	/**
	 * The retained records, oldest first.
	 */
	records(): readonly ExecutionStagnationDecisionRecord[] {
		return [...this.retained];
	}

	/**
	 * The most recent record, when one exists.
	 */
	last(): ExecutionStagnationDecisionRecord | undefined {
		return this.retained[this.retained.length - 1];
	}

	/**
	 * The retained record count.
	 */
	retainedCount(): number {
		return this.retained.length;
	}

	/**
	 * The approximate retained byte volume.
	 */
	retainedBytes(): number {
		return this.byteVolume;
	}

	/**
	 * The LOSS DISCLOSURE.
	 *
	 * `truncated` is true when at least one record was evicted. The evicted
	 * RANGE tells a consumer exactly which part of the history is missing,
	 * so a missing predecessor is identifiable as missing rather than
	 * inferred to have never existed.
	 *
	 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
	 *
	 * `appendFailureCount` discloses the records that could not be
	 * captured at all. A capture failure is therefore never silent.
	 *
	 * `retainedBytes` is an ESTIMATE, and `retainedBytesIsEstimate` says
	 * so explicitly — the byte bound is enforced against the SAME estimate
	 * that is reported, so the claim matches the measurement.
	 */
	truncation(): {
		readonly truncated: boolean;
		readonly droppedCount: number;
		readonly droppedFromSeq?: number;
		readonly droppedToSeq?: number;
		readonly retainedCount: number;
		readonly retainedBytes: number;
		readonly retainedBytesIsEstimate: boolean;
		readonly appendFailureCount: number;
		readonly maxRecords: number;
		readonly maxBytes: number;
		readonly maxBytesIsEstimate: boolean;
	} {
		return {
			truncated: this.evictedCount > 0,
			droppedCount: this.evictedCount,
			...(this.evictedFromSeq !== undefined
				? { droppedFromSeq: this.evictedFromSeq }
				: {}),
			...(this.evictedToSeq !== undefined
				? { droppedToSeq: this.evictedToSeq }
				: {}),
			retainedCount: this.retained.length,
			retainedBytes: this.byteVolume,
			retainedBytesIsEstimate: true,
			appendFailureCount: this.appendFailureCount,
			maxRecords: this.maxRecords,
			maxBytes: this.maxBytes,
			maxBytesIsEstimate: true,
		};
	}

	/**
	 * Drop every retained record.
	 *
	 * It exists for the RUN-LIFECYCLE boundary: a new run starts with an
	 * empty history, so no decision evidence from one execution can be
	 * attributed to another.
	 */
	clear(): void {
		this.retained.length = 0;
		this.nextSeq = 1;
		this.evictedCount = 0;
		this.evictedFromSeq = undefined;
		this.evictedToSeq = undefined;
		this.byteVolume = 0;
		this.appendFailureCount = 0;
	}
}

/**
 * The approximate serialized size of ONE record.
 *
 * ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-01 (C1).
 *
 * It is an ESTIMATE, not an exact byte count: it counts the fixed key
 * overhead plus the length of every string value.
 *
 * It exists so the retained volume is bounded and MEASURABLE, not to be an
 * exact serializer. The byte bound is enforced against THIS SAME estimate,
 * and the estimate is reported as an estimate — so the byte-bound claim
 * and the measured volume cannot disagree.
 */
export function estimateRecordBytes(
	record: ExecutionStagnationDecisionRecord,
): number {
	let bytes = 64;
	for (const value of Object.values(record)) {
		if (typeof value === "string") {
			bytes += value.length + 2;
		} else if (typeof value === "number" || typeof value === "boolean") {
			bytes += 8;
		}
	}
	return bytes;
}
