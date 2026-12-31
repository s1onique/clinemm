/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 — THE COMPLETION-HOLD DEAD END.
 *
 * WHAT THIS IS
 * ------------
 * ONE policy switch and ONE decision function that decide whether a run that
 * the durable ledger holds at completion may be TERMINATED TRUTHFULLY,
 * instead of being re-prompted forever.
 *
 * WHY IT EXISTS
 * -------------
 * The runtime's completion gate HOLDS completion by delivering a runtime
 * reminder and CONTINUING the loop (`agent-runtime.ts:5012-5019` for the
 * zero-tool-call success path, `agent-runtime.ts:5123-5127` for the terminal
 * completion tool path). A hold is therefore not a termination.
 *
 * When the outstanding obligations are all BLOCKED, the re-prompt is a LOOP:
 *
 *   - the model's tool surface has NO `unblock` operation
 *     (`TWL_OPERATION_ARGUMENTS`, ledger-tool.ts:152), so it cannot clear the
 *     recorded prerequisite;
 *   - an attestation can NEVER answer a blocked obligation;
 *   - the coordinator's `unblock` is host-side only.
 *
 * So every iteration produces another truthful partial completion and another
 * ACTUAL model invocation — indefinitely. The live incident is exactly this.
 *
 * WHAT IT DOES NOT DO
 * -------------------
 *   - it does NOT complete, verify, attest or withdraw anything;
 *   - it does NOT fabricate verification;
 *   - it does NOT claim a user handoff ("Your turn");
 *   - it does NOT resume a run or dispatch a successor;
 *   - it does NOT use the completion report as a substitute for terminating
 *     execution — the stop IS the termination;
 *   - it does NOT create a scheduler, a durable counter, a recorder or a
 *     progress oracle.
 *
 * DEFAULT ON
 * ----------
 * ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01) — the termination
 * is enabled BY DEFAULT, and `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END` becomes
 * the explicit DISABLE opt-out: `0`/`false` disables it, every other non-blank
 * value enables it, and an ABSENT or blank value falls through to the enabled
 * default.
 *
 * WHY THIS CHANGED
 * ----------------
 * The termination was DEFAULT OFF, and NOTHING in production ever set the
 * switch, so the authority was UNREACHABLE in the live path. See the BTL01
 * header below for the incident and the executed evidence.
 */

/**
 * ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01) — THE UNREACHABLE
 * INCUMBENT SEMANTICS.
 *
 * THE INCIDENT (`manual-incident-mxembv51-1-2pad3o`)
 * ---------------------------------------------------
 * A root obligation had a DECOMPOSED qualification child. One descendant was
 * ATTESTED; another was BLOCKED by an EXTERNAL prerequisite. The worker
 * repeatedly attempted root attestation, blocker resolution and reblocking.
 * Stagnation recovery exhausted, but the subsequent continuation RE-ENTERED the
 * same situation. The intended outcome was PARTIAL DELIVERY with a PRESERVED
 * external blocker — NOT a successful root attestation.
 *
 * WHAT WAS ESTABLISHED, EXECUTABLY
 * -------------------------------
 * Through the REAL production seam (the compiled Elm kernel, the production
 * coordinator, the production session binding, the production durable sidecar;
 * only the model transport substituted), the incident-shaped nested ledger
 * produces:
 *
 *   - `evaluateCompletion()` -> `hold_parent_completion` / `blocked_items`;
 *   - the production dead-end observer -> `{ outstanding: true,
 *     allOutstandingBlocked: true, outstandingItemIds: ["qual-externally-blocked"],
 *     blockedPrerequisites: ["external-prerequisite-not-yet-granted"] }`.
 *
 * So the effective-obligation-set computation REACHES the incident shape
 * correctly: the decomposed parents (root and the qualification container) are
 * EXCLUDED while their children are not all dispositioned, so they are never
 * falsely verified or attested, and the settled work is preserved.
 *
 * THE DEFECT
 * ----------
 * The truthful termination was correct and reachable IN CODE, but gated behind
 * a DEFAULT-OFF environment switch that NOTHING in production ever set. The
 * live incident therefore never reached it: the completion gate kept HOLDING
 * completion and re-prompting the model forever, which IS the livelock.
 *
 * Measured at the production completion gate, same committed state:
 *
 *   DEFAULT          -> a HOLD STRING  => the run is re-prompted forever.
 *   opt-in switch on -> `{ terminate: true, reason: "twl_completion_hold_dead_end:…" }`
 *                     => the run ends as a TRUTHFUL ABORT.
 *
 * THE REPAIR
 * ----------
 * Make the incumbent authority REACHABLE: the termination is enabled BY
 * DEFAULT and the environment variable becomes the explicit DISABLE opt-out.
 *
 * This is the SMALLEST causally justified repair, and it is deliberately
 * conservative:
 *
 *   - it reuses the incumbent decision function, the incumbent observation and
 *     the incumbent runtime seam — no new ledger, governor, telemetry
 *     subsystem or policy engine is introduced;
 *   - it does NOT change the decision: it remains a pure function of the
 *     COMMITTED ledger state, and it still requires the policy to be enabled,
 *     the ledger to really HOLD completion, the observation to be KNOWN, work
 *     to be outstanding and EVERY outstanding obligation to be BLOCKED;
 *   - it does NOT increase any retry or request budget;
 *   - it does NOT fabricate verification, completion, a user handoff or a
 *     resume authorization — the termination is an ABORT, never a success.
 *
 * WHY DEFAULT-ON IS THE SAFE DIRECTION
 * -------------------------------------
 * The decision is a NEGATIVE observation: it fires ONLY when every outstanding
 * obligation is blocked, and a blocked obligation is one the model CANNOT
 * discharge by itself (the model's tool surface has no `unblock` operation,
 * and an attestation can never answer a blocked obligation). So enabling it by
 * default cannot terminate a session that still owes the model dischargeable
 * work: an ordinary working session is unaffected, and a genuinely satisfied
 * prerequisite makes the obligation continuable again, which removes the
 * all-blocked condition and therefore the termination.
 *
 * The escape hatch is preserved and is now EXPLICIT: setting
 * `CLINEMM_TWL_COMPLETION_HOLD_DEAD_END=0` (or `false`) disables the
 * termination and restores the incumbent hold-and-re-prompt behaviour.
 */

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE ACTUAL
 * COMPLETION REJECTION.
 *
 * THE DEFECT THIS CORRECTION REPAIRS
 * ---------------------------------
 * The dead-end termination was evaluated in the `beforeModel` hook. The runtime
 * invokes `beforeModel` BEFORE each model request, so the sequence was:
 *
 *   1. the model calls `report_blocker` (a tool call turn);
 *   2. the runtime prepares the NEXT model request;
 *   3. `beforeModel` observes an all-blocked ledger and returns `stop: true`;
 *   4. the runtime throws `ControlledStopError` — the model's intended FINAL
 *      PARTIAL REPORT IS NEVER PRODUCED.
 *
 * The W1 witness proved this executably: `partialCompletionAttempts` was `0`.
 * The operator received a bare termination with no statement of what was done
 * and what remained unresolved.
 *
 * THE CORRECTION
 * --------------
 * The termination is BOUND TO AN ACTUAL COMPLETION REJECTION. The runtime
 * already has a post-model control seam — `afterModel` — which fires AFTER the
 * assistant message has been created (agent-runtime.ts:7417) and which returns
 * the SAME `AgentStopControl` authority the runtime already consumes through
 * `applyStopControl`. The assistant message is already in the runtime's
 * transcript at that point, so a termination there RETAINS the partial report:
 * the aborted result carries `outputText` and `messages` with the truthful
 * partial outcome.
 *
 * The `beforeModel` seam is used ONLY for the bound that must be able to refuse
 * a request BEFORE it is dispatched (the control-plane bound). The dead-end
 * termination must NOT live there, because a refusal before dispatch is
 * exactly what destroys the final partial report.
 *
 * WHAT IT STILL DOES NOT DO
 * -------------------------
 *   - it never completes, verifies, attests or withdraws anything;
 *   - it never fabricates verification;
 *   - it never claims "Your turn" or any user handoff;
 *   - it never resumes a run or dispatches a successor;
 *   - it adds NO durable counter, recorder, scheduler or supervisor: the
 *     decision is a pure function of the committed ledger state.
 */

import { resolveTwlCapabilityEnabledFromProfile, TWL_COMPLETION_HOLD_DEAD_END_FEATURE_ID } from "@/sdk/dogfood-feature-activation"
import {
	getTaskWorkLedgerBinding,
	hasApplicableAuthorizedQualificationRoute,
	hasAuthorizedQualificationExecutor,
	observeTaskWorkLedgerCompletionHoldDeadEnd,
	observeTaskWorkLedgerCompletionHoldReason,
	taskWorkLedgerCompletionHold,
} from "./session-host"

/**
 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4) —
 * THE OBSERVED QUALIFICATION RECOVERY STATE.
 *
 * This is the OBSERVED availability of a legitimate recovery route, not an
 * assumption about one. It answers: "is there still an authorized way to
 * establish the qualification?"
 *
 * The answer is `undefined` when the state cannot be established — and an
 * unknown state ADMITS the invocation, because the dead end is what authorizes
 * a truthful termination and an unknown state must never authorize one.
 */
export type TWLQualificationRecovery = {
	readonly producerAvailable: boolean
	readonly verificationPending: boolean
	readonly repairAvailable: boolean
}

/**
 * Observe whether a legitimate recovery route remains for a session's
 * qualification.
 *
 * The three routes are:
 *
 *   - PRODUCER AVAILABLE: an authorized executable producer exists for this
 *     task AND its subject and oracle are actually readable, so the authorized
 *     invocation can really run. A theoretical capability the runtime cannot
 *     invoke is NOT a recovery path — so this is an OBSERVED availability.
 *   - VERIFICATION PENDING: a passing observation exists but has not been
 *     consumed by the qualification authority yet, so the result can still be
 *     consumed.
 *   - REPAIR AVAILABLE: the predicate failed against a subject the model can
 *     still change, so a productive repair and re-execution remain legitimate.
 */
export function observeQualificationRecovery(sessionId: string | undefined): TWLQualificationRecovery | undefined {
	if (!sessionId) return undefined
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return undefined
	try {
		const model = binding.coordinator.model() as unknown as Record<string, unknown>
		// A task that does not require executable qualification has no
		// qualification recovery to speak of.
		if (model.qualificationRequirement !== "executable_qualification_required") return undefined

		// THE AUTHORIZED EXECUTION ROUTE MUST REALLY EXIST.
		//
		// W4.2 requires that producer availability reflect an ACTUAL admissible
		// execution route: "A theoretical capability that the runtime cannot
		// invoke is not a recovery path." So this consults the real executor
		// registry rather than assuming the host can always run the predicate.
		//
		// Without this, a session with NO executor would report an available
		// producer forever, so the qualification could never become a genuine
		// dead end and the runtime would never terminate truthfully.
		if (!hasAuthorizedQualificationExecutor(sessionId)) {
			// No authorized route: the qualification is genuinely unproducible
			// for this session, so no recovery route remains.
			return { producerAvailable: false, verificationPending: false, repairAvailable: false }
		}

		// ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01
		// (TL01) — REGISTRY MEMBERSHIP IS NOT A REACHABLE ROUTE.
		//
		// The check above is REGISTRY MEMBERSHIP, and production ALWAYS
		// registers the incumbent executor, so it is true for every production
		// session — including one that compiled the qualification REQUIREMENT but
		// has NO applicable authorized predicate. EQI-SC-01 tightened the
		// EXECUTION path (`runAuthorizedQualificationIfRequired`) so it now
		// refuses to run without a recorded demonstration authorization, but
		// THIS observer still answered "producer available" on membership alone.
		//
		// The result is a permanent optimistic recovery signal: the meaning of a
		// producer registration (or a cached pass / theoretical capability) was
		// read as reachability. So `decideCompletionHoldDeadEnd` never saw a
		// genuine dead end and completion HELD forever with every obligation
		// settled — the TL01 settled-but-nonterminal deadlock.
		//
		// The route is therefore the SAME authorization fact the executor path
		// requires: a recorded demonstration or local contract the host can
		// LAWURLLY EXECUTE now. `routeApplicable` is observed once and consumed
		// below by every branch that would otherwise advertise a fresh invocation.
		const routeApplicable = hasApplicableAuthorizedQualificationRoute(sessionId)

		// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01-C1
		// (EQI-03-C1, W3): THE RECOVERY DECISION READS THE CURRENT AUTHORITY
		// AND THE OBSERVED EXECUTION CLASS.
		//
		// The predecessor read `model.qualificationEvidence`, the HISTORICAL
		// record, and collapsed the outcome into two branches. That was wrong
		// in three ways:
		//
		//   - a HISTORICAL passing record (a restored or fabricated one) was
		//     reported as a PENDING verification, so a dead end could never be
		//     reached for a session whose history contained a pass;
		//   - a `pending` observation (the invocation is still running) was
		//     reported as a repair opportunity, which offers the model a
		//     "repair" of a subject that has not been judged at all;
		//   - an `unavailable` observation (the execution route produced no
		//     verdict) was ALSO reported as a repair opportunity, so an
		//     unavailable execution looked like a repairable failure.
		//
		// The corrected decision uses the CURRENT AUTHORITY
		// (`qualificationAuthority`), which the kernel grants only for an
		// applicable, in-process observation and clears on revocation, and it
		// distinguishes the OBSERVED EXECUTION CLASSES.
		const authority = model.qualificationAuthority as { outcome?: string } | null | undefined

		// The CURRENT authority IS the applied qualification: there is
		// nothing left to consume or to repair.
		if (authority?.outcome === "pass") {
			return { producerAvailable: false, verificationPending: false, repairAvailable: false }
		}

		// A CURRENT failing authority means the assertions RAN and the
		// subject did not satisfy the oracle. The subject is still writable,
		// so a productive repair and re-execution remain legitimate — provided
		// the authorized invocation can still run.
		if (authority?.outcome === "fail") {
			// TL01: a repairable failure is only a recovery route if the
			// authorized invocation can ACTUALLY run again (the same route fact
			// the executor path requires). Membership alone is not enough.
			return { producerAvailable: routeApplicable, verificationPending: false, repairAvailable: routeApplicable }
		}

		// A PENDING observation means the authorized invocation is still
		// running: its result is not available yet, and the completion
		// decision must WAIT for it rather than declare a repair or a dead
		// end. The consumption path is preserved.
		const observed = model.qualificationEvidence as { outcome?: string } | null | undefined
		if (observed?.outcome === "pending") {
			// TL01: a PENDING observation's consumable result stays conservatively
			// pending (verificationPending), but a FRESH producer route still
			// requires an actually applicable authorized route.
			return { producerAvailable: routeApplicable, verificationPending: true, repairAvailable: false }
		}

		// An UNAVAILABLE observation means the authorized execution route
		// produced no verdict about the subject. It is NOT a repair
		// opportunity — there is nothing in the subject to repair — and it
		// is NOT a pending result either. The only remaining route is a
		// fresh authorized invocation, which the real executor registry
		// already established above. So the producer route remains, and no
		// repair is advertised.
		if (observed?.outcome === "unavailable") {
			// TL01: an unavailable execution produced no verdict. A fresh
			// authorized invocation is a recovery route ONLY when the route is
			// actually applicable (the executor path requires the demonstration
			// authorization). No repair is advertised.
			return { producerAvailable: routeApplicable, verificationPending: false, repairAvailable: false }
		}

		// NO observation yet: a fresh authorized invocation is legitimate only
		// when the route is actually applicable — NOT on registry membership.
		return { producerAvailable: routeApplicable, verificationPending: false, repairAvailable: routeApplicable }
	} catch {
		// An unreadable ledger is an UNKNOWN state, which admits.
		return undefined
	}
}

/**
 * The stable prefix of the stop reason this module produces.
 *
 * It must never be confused with a completion, a user cancellation, a
 * provider failure or an ordinary yield to the operator.
 */
export const TWL_COMPLETION_HOLD_DEAD_END_PREFIX = "twl_completion_hold_dead_end:"

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * (EQI-02): the marker that identifies the EXECUTABLE-QUALIFICATION hold in a
 * runtime hold text.
 *
 * The hold text is the runtime's own rendering of the kernel's hold reason,
 * and the kernel's reason string is the single source of truth for it.
 */
export const TWL_QUALIFICATION_HOLD_MARKER = "executable_qualification_unproven"

/**
 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
 * (EQI-02): the prefix of the TRUTHFUL NON-QUALIFIED termination reason.
 *
 * It is deliberately distinct from the blocked-obligation dead end prefix: a
 * qualification dead end means "the work ended, but the qualification was
 * never established", not "the work is blocked".
 */
export const TWL_QUALIFICATION_DEAD_END_PREFIX = "twl_qualification_unproven:"

/**
 * ACT-CLINEMM-TWL-STALE-TERMINAL-QUALIFICATION-DEAD-END-01 (W2) — THE
 * TERMINAL-STALE QUALIFICATION DEAD END.
 *
 * THE DEFECT THIS DECIDES
 * -----------------------
 * `taskWorkLedgerCompletionGate()` refuses completion while the host has
 * recorded that a STALE qualification authority could not be REVOKED. That
 * veto is fail-closed and it is correct.
 *
 * What was missing is its TERMINATION. When the committed ledger has ALREADY
 * terminally completed, the kernel refuses every later transition (including
 * `invalidate_qualification_evidence`, with `terminal_ledger_frozen`), so the
 * stale credit can never be revoked and a fresh qualification can never be
 * committed. The powerful, still-true stale-authority veto therefore holds
 * completed every later completion attempt — and the runtime re-prompts the
 * model forever. That is a completion-LIVENESS defect, not a freshness defect.
 *
 * This decision is the SAME authority as the incumbent dead end, on the SAME
 * completion-rejection seam, and it produces the SAME existing-shape
 * terminating decision (`{ terminate: true, reason }`). It is deliberately NOT
 * a new authority:
 *
 *   - it never claims a qualified result — the reason names an UNQUALIFIED
 *     outcome in the existing `twl_qualification_unproven:` family;
 *   - it never mutates the ledger, so the frozen terminal snapshot and the old
 *     historical PASS are conserved unchanged;
 *   - it is NOT gated on the incumbent blocked-obligation policy switch: the
 *     terminal qualification impossibility is a LOGICALLY INDEPENDENT premise.
 *
 * FAIL-CLOSED DIRECTION
 * ---------------------
 * A termination is produced ONLY when ALL three are POSITIVELY established:
 *
 *   - the stale-authority veto is current;
 *   - committed terminal COMPLETION is positively established AND no legitimate
 *     in-run recovery remains (a frozen terminal ledger cannot accept fresh
 *     qualification evidence, whatever executor object is registered);
 *   - no independent admitted result-consumption (drain) is still pending, and
 *     its availability is KNOWN.
 *
 * An UNKNOWN terminality, an UNKNOWN recovery state and an UNKNOWN drain state
 * all DENY with the incumbent HOLD — an unknown state never authorizes a
 * termination. A genuinely recoverable non-terminal ledger keeps its incumbent
 * behaviour verbatim.
 */
export type TWLStaleTerminalQualificationTerminality = "terminal_completed" | "not_terminal_completed" | "unknown"

/** Whether a legitimate in-run qualification recovery route remains. */
export type TWLStaleTerminalQualificationRecovery = "available" | "unavailable" | "unknown"

/** Whether an independent admitted terminal-result consumption is outstanding. */
export type TWLStaleTerminalQualificationDrain = "none" | "pending" | "unknown"

/** The facts the terminal-stale qualification decision is made from. */
export interface TWLStaleTerminalQualificationInput {
	/** Whether the host currently holds the stale-authority veto. */
	readonly staleVeto: boolean
	/** Whether the COMMITTED ledger is terminally completed. */
	readonly terminality: TWLStaleTerminalQualificationTerminality
	/** Whether a legitimate in-run recovery route remains. */
	readonly recovery: TWLStaleTerminalQualificationRecovery
	/** Whether an independent admitted terminal-result drain is outstanding. */
	readonly drain: TWLStaleTerminalQualificationDrain
}

/** The closed decision domain of the terminal-stale qualification seam. */
export type TWLStaleTerminalQualificationDecision =
	/** No current stale-authority veto: the incumbent gate decision stands. */
	| { readonly kind: "incumbent" }
	/** Deny qualified completion with the incumbent stale-authority HOLD. */
	| { readonly kind: "incumbent_hold" }
	/** Preserve the incumbent bounded drain opportunity (terminal ledger). */
	| { readonly kind: "defer_to_drain" }
	/** Truthful UNQUALIFIED termination at this completion rejection. */
	| { readonly kind: "terminate"; readonly reason: string }

/** The stable truthful non-qualified classification of this dead end. */
export const TWL_STALE_TERMINAL_QUALIFICATION_REASON = `${TWL_QUALIFICATION_DEAD_END_PREFIX}stale_unrevocable_terminal`

/**
 * Decide the terminal-stale qualification seam.
 *
 * PURE: it reads no host state, mutates nothing and has no retry counter — ONE
 * decision from ONE set of committed observations.
 */
export function decideStaleTerminalQualification(
	input: TWLStaleTerminalQualificationInput,
): TWLStaleTerminalQualificationDecision {
	// NO VETO -> the incumbent gate decides, untouched.
	if (!input.staleVeto) return { kind: "incumbent" }
	// TERMINALITY MUST BE POSITIVELY ESTABLISHED. Unknown or non-terminal keeps
	// the incumbent fail-closed HOLD.
	if (input.terminality !== "terminal_completed") return { kind: "incumbent_hold" }
	// NO LEGITIMATE RECOVERY MUST BE POSITIVELY ESTABLISHED. Unknown (or a
	// genuinely recoverable route) keeps the incumbent HOLD.
	if (input.recovery !== "unavailable") return { kind: "incumbent_hold" }
	// AN INDEPENDENT DRAIN IS PRESERVED. Pending -> bounded drain opportunity;
	// unknown -> fail closed.
	if (input.drain === "pending") return { kind: "defer_to_drain" }
	if (input.drain === "unknown") return { kind: "incumbent_hold" }
	return { kind: "terminate", reason: TWL_STALE_TERMINAL_QUALIFICATION_REASON }
}

/**
 * The EXPLICIT environment override.
 *
 * ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the override is
 * now the explicit DISABLE opt-out rather than an explicit enable opt-in.
 *
 * `0`/`false` disables the termination, every other non-blank value enables it,
 * and an ABSENT or blank value falls through to the ENABLED default.
 *
 * The direction of the default is the repair. The predecessor read this
 * variable as an opt-IN and defaulted to DISABLED, and NOTHING in production
 * ever set it, so the truthful termination was unreachable in the live path and
 * the incident's livelock was the result. The decision itself is unchanged: it
 * is still a pure function of the committed ledger state, and it still fires
 * only when EVERY outstanding obligation is blocked.
 */
export function readCompletionHoldDeadEndEnvironmentOverride(): boolean | undefined {
	const raw = process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (value === "0" || value === "false") return false
	return true
}

/**
 * The EFFECTIVE policy. The DEFAULT is ENABLED.
 *
 * ACT-CLINEMM-TWL-BLOCKED-TERMINATION-LIVENESS-01 (BTL01): the termination is
 * enabled by default so the incumbent truthful authority is REACHABLE in the
 * live path. The explicit DISABLE opt-out (`CLINEMM_TWL_COMPLETION_HOLD_DEAD_END=0`)
 * restores the incumbent hold-and-re-prompt behaviour verbatim.
 *
 * The decision remains fail-closed in the direction that matters: it can only
 * be produced when the ledger really HOLDS completion, the dead-end observation
 * is KNOWN, work is outstanding and EVERY outstanding obligation is BLOCKED. An
 * unknown state, a ledger that does not hold completion, a runnable obligation
 * or an ordinary working session all ADMIT — so no session that still owes
 * dischargeable work is ever terminated.
 */
export function resolveCompletionHoldDeadEndPolicy(): { readonly enabled: boolean } {
	// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the resolved dogfood profile is
	// the capability's activation authority. The EXPLICIT operator override
	// still wins (it is read FIRST), so an operator can always disable the
	// termination, and the profile only fills in the ABSENT case.
	//
	// When the profile has NOT spoken (`undefined`), the incumbent
	// env-var-only behaviour is preserved verbatim.
	//
	// NOTE the polarity difference this module already carries: its
	// incumbent default is ENABLED and its environment variable is the
	// explicit DISABLE opt-out. The profile decision is only consulted for
	// the ABSENT case, so that default survives the wiring unchanged.
	const override = readCompletionHoldDeadEndEnvironmentOverride()
	if (override !== undefined) return { enabled: override }
	const fromProfile = resolveTwlCapabilityEnabledFromProfile(TWL_COMPLETION_HOLD_DEAD_END_FEATURE_ID)
	if (fromProfile !== undefined) return { enabled: fromProfile }
	return { enabled: true }
}

/** The facts the decision is made from. */
export interface TWLCompletionHoldDeadEndInput {
	/**
	 * The completion hold the production policy produced, or `undefined` when
	 * the ledger does NOT hold completion.
	 *
	 * A ledger that does not hold completion is not in a dead end — it is
	 * simply still working.
	 */
	readonly hold: string | undefined
	/**
	 * ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	 * -CORRECTION-01 (W3): the AUTHORITATIVE hold IDENTITY.
	 *
	 * This is the kernel's own hold reason — the `hold_parent_completion`
	 * effect's `hold` field — read from the COMMITTED kernel state. It is
	 * NOT the rendered hold text: the rendered text is prose for the model and
	 * carries the effect's KIND and ADVICE, never the kernel's hold identity.
	 *
	 * The qualification dead end is decided on THIS field, so it is decided on
	 * the kernel's own authority rather than on a rendering. `undefined` means
	 * the ledger does not hold completion.
	 */
	readonly holdReason?: string | undefined
	/**
	 * The dead-end observation, or `null` when the state is UNKNOWN.
	 *
	 * An unknown observation ADMITS the invocation: the dead end is what
	 * authorizes a truthful termination, and an unknown state must never
	 * authorize one.
	 */
	readonly deadEnd: {
		readonly outstanding: boolean
		readonly allOutstandingBlocked: boolean
		readonly blockedItemIds: readonly string[]
		readonly blockedPrerequisites: readonly string[]
	} | null
	/**
	 * ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03,
	 * W4): whether a LEGIMATE RECOVERY ROUTE remains for the qualification.
	 *
	 * The qualification hold establishes that the qualification is CURRENTLY
	 * UNPROVEN. It does NOT establish that qualification is IMPOSSIBLE. So the
	 * qualification dead end is only a dead end when there is genuinely no
	 * authorized route left to obtain the evidence.
	 *
	 * `undefined` means the recovery state is UNKNOWN, and an unknown state
	 * ADMITS the invocation: the dead end is what authorizes a truthful
	 * termination, and an unknown state must never authorize one.
	 */
	readonly qualificationRecovery?:
		| {
				/**
				 * True when an AUTHORIZED executable producer exists for this task AND
				 * it is actually reachable through an admissible execution route.
				 *
				 * A theoretical capability the runtime cannot invoke is NOT a recovery
				 * path — so this is an observed availability, not a mere presence of a
				 * tool name.
				 */
				readonly producerAvailable: boolean
				/**
				 * True when the authorized verification is still PENDING (started, or
				 * scheduled but not yet consumed). A pending verification must NOT be
				 * terminated as a dead end.
				 */
				readonly verificationPending: boolean
				/**
				 * True when the failure is REPAIRABLE — the predicate failed against a
				 * subject the model can still change, so a productive repair and
				 * re-execution remain legitimate.
				 */
				readonly repairAvailable: boolean
		  }
		| undefined
}

/** The dead-end decision for one model invocation. */
export type TWLCompletionHoldDeadEndDecision =
	| { readonly terminate: false; readonly reason: string }
	| { readonly terminate: true; readonly reason: string }

/**
 * Decide whether the run may be TERMINATED at a completion-hold dead end.
 *
 * A termination is produced ONLY when every one of these is positively
 * established:
 *
 *   1. the policy is enabled (default off);
 *   2. the ledger really HOLDS completion;
 *   3. the dead-end observation is KNOWN (an unknown state admits);
 *   4. the ledger still OWES work;
 *   5. EVERY outstanding obligation is BLOCKED — none of them is something the
 *      model could still discharge.
 *
 * Everything else admits, so an ordinary working session is never terminated.
 */
export function decideCompletionHoldDeadEnd(input: TWLCompletionHoldDeadEndInput): TWLCompletionHoldDeadEndDecision {
	// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
	// -CORRECTION-01 (W3): THE QUALIFICATION DEAD END IS DECIDED FIRST, AND ON
	// THE AUTHORITATIVE HOLD IDENTITY.
	//
	// It is decided FIRST because it is INDEPENDENT of the incumbent
	// blocked-obligation dead end:
	//
	//   - the incumbent dead end requires EVERY outstanding obligation to be
	//     BLOCKED, and it is governed by its own policy switch;
	//   - the qualification dead end means "every obligation is SETTLED, but
	//     the qualification was never established", so no obligation is
	//     blocked at all and the incumbent policy's premise does not even
	//     apply.
	//
	// Deciding it after the incumbent policy gate meant that DISABLING the
	// incumbent dead-end policy removed the ONLY termination route a
	// qualification-required task had — and EQI-02 deliberately provides no
	// positive qualification evidence producer, so such a task would then hold
	// forever. The qualification route is therefore decided on its own
	// authority, before the incumbent policy is consulted.
	//
	// It is decided on the AUTHORITATIVE hold IDENTITY — the kernel's own hold
	// reason — and NOT on a substring of the rendered hold text. The rendered
	// text is prose for the model: it carries the effect's KIND and its ADVICE,
	// never the kernel's hold identity, so a substring match on it could never
	// fire for a real qualification hold, while unrelated hold text that
	// merely CONTAINED the marker could fire it. An EXACT identity match on
	// the kernel's own reason is both necessary and sufficient.
	//
	// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01 (EQI-03, W4):
	// THE QUALIFICATION HOLD IS NOT, BY ITSELF, A DEAD END.
	//
	// The hold establishes that the qualification is CURRENTLY UNPROVEN. It does
	// not establish that qualification is IMPOSSIBLE — and EQI-03 now provides
	// a legitimate way to satisfy it. So the qualification dead end is decided
	// only when NO authorized recovery route remains:
	//
	//   - an authorized producer is AVAILABLE (and actually reachable through an
	//     admissible execution route) => the run CONTINUES, so the evidence can
	//     be obtained;
	//   - the authorized verification is PENDING => the run CONTINUES, so the
	//     pending result can be consumed;
	//   - the failure is REPAIRABLE => the run CONTINUES, so the model can
	//     repair the subject and re-execute.
	//
	// Only when none of those holds — and the recovery state is KNOWN — is the
	// qualification a genuine dead end, and the truthful non-qualified
	// termination is produced. An UNKNOWN recovery state ADMITS the
	// invocation, because the dead end is what authorizes a termination and an
	// unknown state must never authorize one.
	if (input.holdReason === TWL_QUALIFICATION_HOLD_MARKER) {
		const recovery = input.qualificationRecovery
		if (recovery === undefined) {
			// The recovery state is UNKNOWN, so it admits: a termination is
			// never authorized by an unknown state.
			return { terminate: false, reason: "qualification_recovery_unknown" }
		}
		if (recovery.producerAvailable) {
			return { terminate: false, reason: "qualification_producer_available" }
		}
		if (recovery.verificationPending) {
			return { terminate: false, reason: "qualification_verification_pending" }
		}
		if (recovery.repairAvailable) {
			return { terminate: false, reason: "qualification_repair_available" }
		}
		return { terminate: true, reason: `${TWL_QUALIFICATION_DEAD_END_PREFIX}executable_qualification_unproven` }
	}
	if (!resolveCompletionHoldDeadEndPolicy().enabled) return { terminate: false, reason: "policy_disabled" }
	if (input.hold === undefined) return { terminate: false, reason: "completion_not_held" }
	const deadEnd = input.deadEnd
	if (deadEnd === null) return { terminate: false, reason: "state_unknown" }
	if (!deadEnd.outstanding) return { terminate: false, reason: "nothing_outstanding" }
	// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W3): the ACT-owned
	// non-dischargeability predicate delta is REMOVED. The predecessor
	// blocked-only predicate is restored VERBATIM: a termination is produced
	// only when EVERY outstanding obligation is BLOCKED, which is the only
	// non-dischargeability fact the production completion authority actually
	// establishes on its own.
	if (!deadEnd.allOutstandingBlocked) return { terminate: false, reason: "model_can_continue" }
	return {
		terminate: true,
		reason: `${TWL_COMPLETION_HOLD_DEAD_END_PREFIX}${deadEnd.blockedItemIds.join(",")}:${deadEnd.blockedPrerequisites.join(",")}`,
	}
}

/**
 * Observe the dead-end state of one session through the EXISTING host.
 *
 * Kept separate from the pure decision so the decision stays pure and
 * testable, and so the observation failure-isolates itself.
 */
export function observeCompletionHoldDeadEnd(sessionId: string | undefined) {
	try {
		return observeTaskWorkLedgerCompletionHoldDeadEnd(sessionId)
	} catch {
		// An unreadable ledger is NOT an established dead end.
		return null
	}
}

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE
 * TERMINATION DECISION AT THE COMPLETION-REJECTION POINT.
 *
 * The runtime consults the completion gate at the EXACT moment it decides
 * whether the run may complete. By that point the assistant message has
 * already been recorded in the runtime transcript, so a termination decided
 * here RETAINS the model's final partial report.
 *
 * Returns `undefined` when the run must CONTINUE — the ordinary case, and the
 * case where the policy is disabled, the ledger does not hold completion, or
 * the dead end is not established.
 */
export async function decideCompletionHoldDeadEndTermination(
	sessionId: string | undefined,
): Promise<{ readonly terminate: true; readonly reason: string } | undefined> {
	try {
		// ACT-CLINEMM-EXECUTABLE-QUALIFICATION-COMPLETION-AUTHORITY-CONSERVATION-01
		// -CORRECTION-01 (W3): the AUTHORITATIVE hold identity is read from the
		// COMMITTED kernel state, and the qualification dead end is decided on
		// it.
		//
		// The incumbent policy gate is deliberately NOT consulted before this
		// decision: the qualification dead end is an INDEPENDENT authority, and
		// gating it on the incumbent blocked-obligation policy left a
		// qualification-required task with no termination route at all.
		const holdReason = await observeTaskWorkLedgerCompletionHoldReason(sessionId)
		if (holdReason !== undefined) {
			const qualificationDecision = decideCompletionHoldDeadEnd({
				hold: holdReason,
				holdReason,
				deadEnd: null,
				// ACT-CLINEMM-CONDITION-BOUND-EXECUTABLE-EVIDENCE-AUTHORITY-01
				// (EQI-03, W4): the RECOVERY STATE is observed, not assumed. An
				// available authorized producer, a pending verification or a
				// repairable failure each mean the qualification is NOT a dead
				// end yet.
				qualificationRecovery: observeQualificationRecovery(sessionId),
			})
			if (qualificationDecision.terminate) {
				return { terminate: true, reason: qualificationDecision.reason }
			}
		}
		if (!resolveCompletionHoldDeadEndPolicy().enabled) return undefined
		// The DEAD END is only established when the ledger really holds
		// completion — an ACTUAL completion rejection is in question. A ledger
		// that does NOT hold completion is not in a dead end: it is simply
		// still working.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		const decision = decideCompletionHoldDeadEnd({
			hold,
			holdReason,
			deadEnd: observeCompletionHoldDeadEnd(sessionId),
		})
		if (!decision.terminate) return undefined
		return { terminate: true, reason: decision.reason }
	} catch {
		// An unreadable ledger is NOT an established dead end.
		return undefined
	}
}

/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W1) — THE SEAM
 * MATRIX.
 *
 * The termination must be bound to an ACTUAL COMPLETION REJECTION while the
 * model's FINAL PARTIAL REPORT survives. Every candidate seam was observed
 * against the REAL runtime:
 *
 *   - `beforeModel` — fires on EVERY turn, but BEFORE dispatch. A refusal
 *     there means the model's final partial report is NEVER PRODUCED
 *     (`partialCompletionAttempts` was `0`).
 *   - `afterModel` — fires after the model produced its message, but BEFORE
 *     `recordAssistantMessage` pushes it into the transcript
 *     (agent-runtime.ts:7417 versus :4857 -> :6455). The report is produced
 *     but the aborted result carries an EMPTY transcript.
 *   - `beforeTool` — fires AFTER `recordAssistantMessage`, so the message IS
 *     retained, but it is only consulted when the model issues a tool call,
 *     and the final partial turn is TEXT-ONLY. A runtime logger sink
 *     captured the run exhausting `maxIterations` with the dead end never
 *     observed.
 *   - the runtime's COMPLETION GATE — consulted at the EXACT moment the
 *     runtime decides whether the run may complete (agent-runtime.ts:5004 and
 *     :5123), which is AFTER the assistant message was recorded. It is the
 *     only seam that is BOTH reached on a text-only final turn AND reached
 *     with the partial report retained.
 *
 * The termination therefore travels through the completion gate's own return
 * value as a TERMINATING decision, consumed by the runtime at that rejection
 * point.
 */
export interface TWLCompletionHoldDeadEndTermination {
	readonly terminate: true
	readonly reason: string
}
