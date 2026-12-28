// ACT-CLINEMM-STQ-01-C1-CONNECTED-RUNTIME-AND-FORMAL-QUALIFICATION-CLOSURE-01
//
// BOUNDED, DEVELOPMENT-ONLY Dafny model for the FROZEN production decision
//
//   decideStaleTerminalQualification()
//     in apps/vscode/src/sdk/task-work-ledger/completion-hold-dead-end.ts
//
// This model is QUALIFICATION-ONLY. It is NOT a runtime dependency, NOT a new
// formal subsystem and NOT a rewrite of any existing canonical/mandatory
// subject. It exists because the delivered STQ-01 repair introduced a finite,
// closed decision helper that has NO existing formal subject, so a new bounded
// proof file is the smallest thing that can carry its totality/safety proof.
//
// SCOPE — deliberately the DECISION ONLY. The model proves the classification
// of the finite input domain. It does NOT prove runtime scheduling, observation
// freshness, host ownership or ledger persistence; those are supplied by the
// composed executable witnesses (W1/W2) and the compiled-oracle correspondence
// (W3.4). No `assume`, no `{:axiom}`, no `verify false`.
//
// THE FROZEN PRODUCTION LOGIC (verbatim structure):
//
//   if (!staleVeto)                    -> incumbent
//   if (terminality != terminal_completed) -> incumbent_hold
//   if (recovery   != unavailable)     -> incumbent_hold
//   if (drain == pending)              -> defer_to_drain
//   if (drain == unknown)              -> incumbent_hold
//   else                               -> terminate(reason)

// ---------------------------------------------------------------------------
// The finite, closed input domain (2 x 3 x 3 x 3 = 54 rows)
// ---------------------------------------------------------------------------

datatype Terminality = TC | NT | TU   // terminal_completed | not_terminal_completed | unknown
datatype Recovery = RA | RU | RUk      // available | unavailable | unknown
datatype Drain = DN | DP | DUk         // none | pending | unknown

// The closed decision domain of the terminal-stale qualification seam.
datatype Decision =
  | Incumbent
  | IncumbentHold
  | DeferToDrain
  | Terminate(reason: string)

// The exact stable terminating reason (twl_qualification_unproven:stale_unrevocable_terminal).
const TerminateReason: string := "twl_qualification_unproven:stale_unrevocable_terminal"

// ---------------------------------------------------------------------------
// THE EXECUTABLE MODEL
// ---------------------------------------------------------------------------

function Decide(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if r != RU then IncumbentHold
  else if d == DP then DeferToDrain
  else if d == DUk then IncumbentHold
  else Terminate(TerminateReason)
}

// ---------------------------------------------------------------------------
// THE INDEPENDENT SPECIFICATION
//
// The contract is stated as NECESSARY-AND-SUFFICIENT conditions, not as a copy
// of the implementation's branch order. The "iff" characterisation is what the
// semantic mutants must violate.
// ---------------------------------------------------------------------------

// The unique input row that authorizes a truthful UNQUALIFIED termination.
predicate IsTerminateInput(sv: bool, t: Terminality, r: Recovery, d: Drain) {
  sv && t == TC && r == RU && d == DN
}

// The unique input row that preserves a legitimately pending independent drain.
predicate IsDeferInput(sv: bool, t: Terminality, r: Recovery, d: Drain) {
  sv && t == TC && r == RU && d == DP
}

// The unique class of rows that DELEGATE to the incumbent gate (no current veto).
predicate IsIncumbentInput(sv: bool, t: Terminality, r: Recovery, d: Drain) {
  !sv
}

// The closed specification the model must satisfy for every input.
predicate Spec(sv: bool, t: Terminality, r: Recovery, d: Drain, dc: Decision) {
  // T: a truthful termination IFF the exact eligible row (and the exact reason).
  (dc.Terminate? <==> IsTerminateInput(sv, t, r, d)) &&
  (dc.Terminate? ==> dc.reason == TerminateReason) &&
  // D: defer to drain IFF the exact pending-drain row.
  (dc == DeferToDrain <==> IsDeferInput(sv, t, r, d)) &&
  // I: incumbent delegation IFF there is no current veto.
  (dc == Incumbent <==> IsIncumbentInput(sv, t, r, d)) &&
  // H: every other veto-bearing row is a fail-closed HOLD.
  (dc == IncumbentHold <==> (sv && !IsTerminateInput(sv, t, r, d) && !IsDeferInput(sv, t, r, d)))
}

// ---------------------------------------------------------------------------
// PROOFS — totality, safety, necessity/sufficiency
// ---------------------------------------------------------------------------

// SAFETY / TOTALITY: the model ALWAYS satisfies the specification for every
// input in the closed domain. This is the totality proof: no input escapes the
// closed 4-way classification and every classification respects the iff-contract.
lemma DecideMeetsSpec(sv: bool, t: Terminality, r: Recovery, d: Drain)
  ensures Spec(sv, t, r, d, Decide(sv, t, r, d))
{ }

// NECESSITY: a termination is produced ONLY on the exact eligible row.
lemma TerminateOnlyWhenEligible(sv: bool, t: Terminality, r: Recovery, d: Drain)
  ensures Decide(sv, t, r, d).Terminate? ==> IsTerminateInput(sv, t, r, d)
{ }

// SUFFICIENCY: the exact eligible row ALWAYS terminates, with the exact reason.
lemma EligibleRowTerminates()
  ensures Decide(true, TC, RU, DN) == Terminate(TerminateReason)
  ensures Decide(true, TC, RU, DN).Terminate?
  ensures Decide(true, TC, RU, DN).reason == TerminateReason
{ }

// A pending independent drain is NEVER skipped by a termination: on the row
// that would otherwise be the sole eligible termination, a pending drain defers.
lemma PendingDrainDefersToDrain()
  ensures Decide(true, TC, RU, DP) == DeferToDrain
  ensures Decide(true, TC, RU, DP) != Terminate(TerminateReason)
{ }

// No-veto delegation: without a current veto the helper never terminates and
// never holds — it delegates to the incumbent gate.
lemma NoVetoDelegatesToIncumbent(t: Terminality, r: Recovery, d: Drain)
  ensures Decide(false, t, r, d) == Incumbent
  ensures !Decide(false, t, r, d).Terminate?
{ }

// Unknown terminality can NEVER authorize this stop.
lemma UnknownTerminalityNeverTerminates(sv: bool, r: Recovery, d: Drain)
  ensures Decide(sv, TU, r, d) != Terminate(TerminateReason)
  ensures Decide(sv, TU, r, d) == (if !sv then Incumbent else IncumbentHold)
{ }

// A non-terminal ledger can NEVER authorize this stop.
lemma NonTerminalNeverTerminates(sv: bool, r: Recovery, d: Drain)
  ensures Decide(sv, NT, r, d) != Terminate(TerminateReason)
{ }

// Available recovery is NEVER misclassified as a dead end.
lemma AvailableRecoveryNeverTerminates(sv: bool, t: Terminality, d: Drain)
  ensures Decide(sv, t, RA, d) != Terminate(TerminateReason)
{ }

// Unknown recovery can NEVER authorize this stop.
lemma UnknownRecoveryNeverTerminates(sv: bool, t: Terminality, d: Drain)
  ensures Decide(sv, t, RUk, d) != Terminate(TerminateReason)
{ }

// Unknown drain fails closed (HOLD), never terminates.
lemma UnknownDrainNeverTerminates(sv: bool, t: Terminality, r: Recovery)
  ensures Decide(sv, t, r, DUk) != Terminate(TerminateReason)
{ }

// ---------------------------------------------------------------------------
// NON-VACUOUS WITNESSES for each outcome and each important boundary
// ---------------------------------------------------------------------------

lemma W_Incumbent()    ensures Decide(false, TC, RU, DN) == Incumbent { }
lemma W_HoldUnknownT() ensures Decide(true,  TU, RU, DN) == IncumbentHold { }
lemma W_HoldNonTerm()  ensures Decide(true,  NT, RU, DN) == IncumbentHold { }
lemma W_HoldAvailR()   ensures Decide(true,  TC, RA, DN) == IncumbentHold { }
lemma W_HoldUnknownR() ensures Decide(true,  TC, RUk, DN) == IncumbentHold { }
lemma W_HoldUnknownD() ensures Decide(true,  TC, RU, DUk) == IncumbentHold { }
lemma W_Defer()        ensures Decide(true,  TC, RU, DP) == DeferToDrain { }
lemma W_Terminate()    ensures Decide(true,  TC, RU, DN) == Terminate(TerminateReason) { }

// Boundaries: the three rows that differ from the eligible row by exactly one
// predicate each must NOT terminate.
lemma Boundary_TerminalityUnknownNot() ensures Decide(true, TU, RU, DN) != Terminate(TerminateReason) { }
lemma Boundary_RecoveryAvailableNot()  ensures Decide(true, TC, RA, DN) != Terminate(TerminateReason) { }
lemma Boundary_DrainPendingDefers()    ensures Decide(true, TC, RU, DP) == DeferToDrain { }
lemma Boundary_DrainUnknownHolds()     ensures Decide(true, TC, RU, DUk) == IncumbentHold { }
