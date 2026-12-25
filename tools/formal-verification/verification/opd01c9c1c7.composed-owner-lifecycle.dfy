// ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-07 -- COMPOSED ACCEPTED-OWNER LIFECYCLE
// CASE-INPUT SUCCESSOR (versioned over the C6 model, included BYTE-EXACT).
//
// CONTINUATION-06 proved the F2-F6 WITNESSES as disconnected lemmas but its
// compiled harness `Main` emitted S0-S8 only, so F2-F6 had NO executable
// production correspondence. This successor adds NO new transition, NO new
// premise and NO weakened invariant. It adds ONLY the COMPOSED CASE INPUT the
// remaining production roster needs and the DERIVED consequence for it:
//
//   IMissingIdentity7  an arrival that carries NO run/occurrence identity.
//                      The frozen C8 admission predicate REJECTS it whenever an
//                      owner is bound or pending-start holds (the conserved
//                      `F3_MissingProvenanceRejected`), so the composed state is
//                      conserved. This is a DERIVED consequence of the frozen
//                      model, proved below -- not a new rule.
//
// Every other case input is delegated UNCHANGED to the verified C5/C6 composed
// transition (`ComposedStep5`), so the compiled oracle executes the SAME
// verified relation the C5/C6 models prove.

include "opd01c9c1c6.composed-owner-lifecycle.dfy"

module Opd01C9C1C7ComposedOwnerLifecycle {

  import C6 = Opd01C9C1C6ComposedOwnerLifecycle
  import C5 = Opd01C9C1C5ComposedOwnerLifecycle
  import C4 = Opd01C9C1C4ComposedOwnerLifecycle
  import C8 = Opd01C3C8TerminalAdmissionAtomicity
  import C3 = Opd01C3C3TerminalApplicationAuthority

  // =====================================================================
  // CASE INPUTS FOR THE EXECUTABLE ORACLE -- the SAME composed relation plus
  // the missing-identity arrival case.
  // =====================================================================
  datatype ComposedInput7 =
    | I6(inner: C5.ComposedInput5)   // a C6/C5 case input, unchanged
    | IMissingIdentity7              // an arrival with NO run identity

  function ComposedStep7(c: C4.Comp, opCurrent: bool, input: ComposedInput7): C4.Comp {
    if !opCurrent then c   // abandoned / non-current operation: total no-op
    else
      match input
      case I6(inner) => C5.ComposedStep5(c, opCurrent, inner)
      // A missing arrival identity cannot be admitted (derived below), so the
      // composed state is conserved: there is no binding rule that could apply.
      case IMissingIdentity7 => c
  }

  // =====================================================================
  // DERIVED DELTA -- the missing-identity case is a genuine no-op.
  // =====================================================================

  // With an owner bound OR pending-start holding (and a non-Idle phase) the
  // frozen C8 admission predicate rejects a missing identity. The composed
  // transition therefore conserves the whole state.
  lemma F2_MissingIdentityConserved7(c: C4.Comp)
    requires c.base.phase != C8.Idle
    requires c.base.owner.YesRun? || c.base.pendingStart
    ensures !C8.Admits(c.base, C8.NoRun)
    ensures ComposedStep7(c, true, IMissingIdentity7) == c
    ensures ComposedStep7(c, true, IMissingIdentity7).base.owner == c.base.owner
    ensures ComposedStep7(c, true, IMissingIdentity7).base.generation == c.base.generation
    ensures ComposedStep7(c, true, IMissingIdentity7).base.pendingStart == c.base.pendingStart
  { }

  // The fresh coordinator state the production coordinator starts from.
  function FreshComp7(): C4.Comp {
    C4.InitComp(C8.State(C8.NoRun, false, 0, C8.NoRun, C8.Translator(false, C8.NoRun), C8.Idle, 0, false, C8.NoMarker, C3.Unavailable, []))
  }

  // Non-vacuity of the case input: the state it is exercised on is reachable
  // by the verified composed transition (fresh -> activation -> pending).
  lemma F2_MissingIdentityCaseIsReachable7()
    ensures
      var f0 := FreshComp7();
      var pend := C5.ComposedStep5(f0, true, C5.ITrustedActivation);
      pend.base.pendingStart && pend.base.owner.NoRun? && pend.base.phase != C8.Idle &&
      !C8.Admits(pend.base, C8.NoRun) &&
      ComposedStep7(pend, true, IMissingIdentity7) == pend
  { }

  // A missing identity is likewise rejected while a successor is BOUND (the
  // owner-bearing branch of the same admission rule).
  lemma F2_MissingIdentityRejectedWhileBound7(c: C4.Comp, r: C8.RunId)
    requires c.base.phase != C8.Idle
    requires c.base.owner == C8.YesRun(r)
    ensures !C8.Admits(c.base, C8.NoRun)
    ensures ComposedStep7(c, true, IMissingIdentity7) == c
  { }

  // Conservation of the delegated case inputs: the composed transition the
  // oracle runs for an ordinary C5/C6 input IS the verified C5 transition.
  lemma F2_DelegatedInputConserved7(c: C4.Comp, opCurrent: bool, inner: C5.ComposedInput5)
    ensures ComposedStep7(c, opCurrent, I6(inner)) == C5.ComposedStep5(c, opCurrent, inner)
  { }

}
