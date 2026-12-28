// ACT-CLINEMM-STQ-01-C1 — SEMANTIC MUTANTS (W3.3) for the bounded model
// stq01c1.stale-terminal-qualification.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. No mutant here may survive in the
// production candidate; this is a development-only proof artifact.
//
// Each mutant changes ONLY the executable DECISION semantics. The independent
// contract `Spec(...)` is fixed (it is NOT mutated). Each mutant is REJECTED by
// a proved lemma showing that `Spec` is FALSE at the exact row(s) where the
// mutant's intended semantic violation occurs. A parser/type error is not a
// kill; the proof below is.
include "stq01c1.stale-terminal-qualification.dfy"

// M1 — DROP/BYPASS the stale veto: a stale termination-eligible row delegates
// to `incumbent` (a success route) instead of terminating.
function Mutant1(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if r != RU then IncumbentHold
  else if d == DP then DeferToDrain
  else if d == DUk then IncumbentHold
  else Incumbent // MUTANT: the stale veto no longer forces a termination
}

// M2 — SUPPRESS the sole eligible termination: the eligible row holds instead.
function Mutant2(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if r != RU then IncumbentHold
  else if d == DP then DeferToDrain
  else IncumbentHold // MUTANT: both DUk and DN hold — the termination is gone
}

// M3 — TREAT nonterminal or unknown terminality as terminal_completed.
//   3a: not_terminal_completed is treated as terminal.
//   3b: unknown terminality is treated as terminal.
function Mutant3a(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if r != RU then IncumbentHold
  else if d == DP then DeferToDrain
  else if d == DUk then IncumbentHold
  else Terminate(TerminateReason) // MUTANT: NT (and unknown) treated as TC
}
function Mutant3b(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t == NT then IncumbentHold
  else if r != RU then IncumbentHold
  else if d == DP then DeferToDrain
  else if d == DUk then IncumbentHold
  else Terminate(TerminateReason) // MUTANT: TU treated as TC
}

// M4 — TREAT available or unknown recovery as unavailable.
//   4a: available recovery is treated as unavailable.
//   4b: unknown recovery is treated as unavailable.
function Mutant4a(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if d == DP then DeferToDrain
  else if d == DUk then IncumbentHold
  else Terminate(TerminateReason) // MUTANT: RA (and unknown) treated as RU
}
function Mutant4b(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if r == RA then IncumbentHold
  else if d == DP then DeferToDrain
  else if d == DUk then IncumbentHold
  else Terminate(TerminateReason) // MUTANT: RUk treated as RU
}

// M5 — IGNORE a pending independent drain and terminate.
function Mutant5(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if r != RU then IncumbentHold
  else if d == DUk then IncumbentHold
  else Terminate(TerminateReason) // MUTANT: DP ignored -> terminate
}

// M6 — MISCLASSIFY an unknown drain as none and terminate.
function Mutant6(sv: bool, t: Terminality, r: Recovery, d: Drain): Decision {
  if !sv then Incumbent
  else if t != TC then IncumbentHold
  else if r != RU then IncumbentHold
  else if d == DP then DeferToDrain
  else Terminate(TerminateReason) // MUTANT: DUk treated as DN -> terminate
}

// ---------------------------------------------------------------------------
// REJECTION PROOFS — each mutant is rejected by the FIXED contract `Spec` at
// the exact row where its intended semantic violation occurs.
// (`Spec` is unchanged from stq01c1.stale-terminal-qualification.dfy.)
// ---------------------------------------------------------------------------

// M1 rejected: on the sole eligible termination row a stale veto must terminate;
// the mutant delegates to incumbent (a success route).
lemma M1_Rejected()
  ensures !Spec(true, TC, RU, DN, Mutant1(true, TC, RU, DN))
  ensures Mutant1(true, TC, RU, DN) == Incumbent
{ }

// M2 rejected: on the sole eligible termination row the mutant holds.
lemma M2_Rejected()
  ensures !Spec(true, TC, RU, DN, Mutant2(true, TC, RU, DN))
  ensures Mutant2(true, TC, RU, DN) == IncumbentHold
{ }

// M3a rejected: nonterminal terminality is treated as terminal.
lemma M3a_Rejected()
  ensures !Spec(true, NT, RU, DN, Mutant3a(true, NT, RU, DN))
  ensures Mutant3a(true, NT, RU, DN).Terminate?
{ }

// M3b rejected: unknown terminality is treated as terminal.
lemma M3b_Rejected()
  ensures !Spec(true, TU, RU, DN, Mutant3b(true, TU, RU, DN))
  ensures Mutant3b(true, TU, RU, DN).Terminate?
{ }

// M4a rejected: available recovery is treated as unavailable.
lemma M4a_Rejected()
  ensures !Spec(true, TC, RA, DN, Mutant4a(true, TC, RA, DN))
  ensures Mutant4a(true, TC, RA, DN).Terminate?
{ }

// M4b rejected: unknown recovery is treated as unavailable.
lemma M4b_Rejected()
  ensures !Spec(true, TC, RUk, DN, Mutant4b(true, TC, RUk, DN))
  ensures Mutant4b(true, TC, RUk, DN).Terminate?
{ }

// M5 rejected: a pending independent drain is ignored and the row terminates.
lemma M5_Rejected()
  ensures !Spec(true, TC, RU, DP, Mutant5(true, TC, RU, DP))
  ensures Mutant5(true, TC, RU, DP).Terminate?
{ }

// M6 rejected: an unknown drain is misclassified as none and terminates.
lemma M6_Rejected()
  ensures !Spec(true, TC, RU, DUk, Mutant6(true, TC, RU, DUk))
  ensures Mutant6(true, TC, RU, DUk).Terminate?
{ }
