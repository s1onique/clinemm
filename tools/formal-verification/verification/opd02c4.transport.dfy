// ACT-CLINEMM-OPD-02-C4 (W2b-1) — THIN TRANSPORT CONSERVATION RELATION.
//
// A BOUNDED abstract model of the C3-REPAIRED TRANSPORT BOUNDARY ONLY. It
// imports the frozen classification kernel and NEVER restates or weakens it:
// the five admitted tokens are the same ones the frozen Elm policy already
// recognizes, and an unrecognized long token is STILL elided, so this boundary
// can never mint pause authority.
//
// SOURCE CORRESPONDENCE (transcribed from the actual C3-repaired bytes):
//   CONSERVED_TYPED_STOP_REASON_TOKENS
//     <- sdk/packages/shared/src/runtime/model-behavior-trace.ts
//        (exactly five EXACT strings)
//   CONSERVED_TYPED_STOP_REASON_KEYS  <- {"stopReason"}   (KEY-SCOPED)
//   generic projection ceiling        <- 64 chars -> "[STRING:<len>]"
//   FORBIDDEN_PAYLOAD_KEYS redaction  <- UNCHANGED
//
// OUT OF SCOPE (stated, not silently omitted): the SHORT-token regime
// (length <= 64) is unchanged by the repair and this relation makes NO claim
// about it; only the LONG regime (length > 64) is modeled.
//
// EVIDENCE CLASS: PURE_ABSTRACT_SPECIFICATION. Model proof is not production
// correspondence.

include "opd02.pause-authority.dfy"

module Opd02C4Transport {
  import opened Opd02PauseAuthority

  // ------------------------------------------------------------------
  // 1. The generic ceiling is UNCHANGED by the C3 repair.
  // ------------------------------------------------------------------
  const GENERIC_CEILING: nat := 64

  // ------------------------------------------------------------------
  // 2. The five EXACT admitted typed stop-reason tokens.
  //    Exact membership — not a prefix test — and only under the named key.
  // ------------------------------------------------------------------
  datatype ConservedToken =
    | CtWorkPlaneAdmissionDenied
    | CtWorkPlaneAdmissionDeniedDetail
    | CtControlPlaneBoundExhausted
    | CtControlPlaneBoundNoItem
    | CtControlPlaneBoundNoSuccessor

  // Transcribed character lengths of the exact admitted strings.
  function TokenLength(t: ConservedToken): nat {
    match t
    case CtWorkPlaneAdmissionDenied => 31
    case CtWorkPlaneAdmissionDeniedDetail => 59
    case CtControlPlaneBoundExhausted => 33
    case CtControlPlaneBoundNoItem => 68
    case CtControlPlaneBoundNoSuccessor => 57
  }

  // ------------------------------------------------------------------
  // 3. What a wire string IS, relative to the admitted set.
  //    ONLY `WsAdmitted` is an exact member; a near-miss (embedded prefix,
  //    altered spelling) and an arbitrary string are NOT.
  // ------------------------------------------------------------------
  datatype WireString =
    | WsAdmitted(token: ConservedToken)
    | WsNearMiss(token: ConservedToken)
    | WsArbitrary(length: nat)

  function LengthOf(s: WireString): nat {
    match s
    case WsAdmitted(t) => TokenLength(t)
    case WsNearMiss(t) => TokenLength(t)
    case WsArbitrary(l) => l
  }

  predicate IsExactMember(s: WireString) { s.WsAdmitted? }

  // ------------------------------------------------------------------
  // 4. The key class: the exemption is a NAMED key, not a blanket rule.
  // ------------------------------------------------------------------
  datatype KeyClass =
    | KeyStopReason
    | KeyOther(name: string)
    | KeyForbidden

  predicate IsConservedKey(k: KeyClass) { k == KeyStopReason }

  // ------------------------------------------------------------------
  // 5. The transport projection (mirrors sanitizePayloadValue).
  // ------------------------------------------------------------------
  datatype Transported =
    | ExactConserved(token: ConservedToken)
    | Elided(originalLength: nat)
    | ShortPassthrough
    | Redacted

  function Transport(k: KeyClass, s: WireString): Transported {
    match s
    case WsAdmitted(t) =>
      if k == KeyForbidden then Redacted
      else if IsConservedKey(k) then ExactConserved(t)
      else if TokenLength(t) > GENERIC_CEILING then Elided(TokenLength(t))
      else ShortPassthrough
    case WsNearMiss(t) =>
      if k == KeyForbidden then Redacted
      else if TokenLength(t) > GENERIC_CEILING then Elided(TokenLength(t))
      else ShortPassthrough
    case WsArbitrary(l) =>
      if k == KeyForbidden then Redacted
      else if l > GENERIC_CEILING then Elided(l)
      else ShortPassthrough
  }

  // ------------------------------------------------------------------
  // 6. Read-back: the preserved token maps into the FROZEN kernel; an
  //    elided/redacted/untyped read-back can ONLY be an integrity fault.
  // ------------------------------------------------------------------
  function TokenOf(t: ConservedToken): StopReason {
    match t
    case CtWorkPlaneAdmissionDenied => RTwlWorkPlaneAdmissionDenied
    case CtWorkPlaneAdmissionDeniedDetail => RTwlWorkPlaneAdmissionDeniedDetail
    case CtControlPlaneBoundExhausted => RTwlControlPlaneBoundExhausted
    case CtControlPlaneBoundNoItem => RTwlControlPlaneBoundNoItem
    case CtControlPlaneBoundNoSuccessor => RTwlControlPlaneBoundNoSuccessor
  }

  function Readback(d: Transported): PauseDiagnosis {
    match d
    case ExactConserved(t) => DecideRuntimeHook(TokenOf(t))
    case Elided(_) => DiagnosisIntegrityFault(UnrecognizedProducerToken)
    case ShortPassthrough => DiagnosisIntegrityFault(UnrecognizedProducerToken)
    case Redacted => DiagnosisIntegrityFault(UnrecognizedProducerToken)
  }

  // ------------------------------------------------------------------
  // 7. THE REQUIRED TRANSPORT PROPERTIES.
  // ------------------------------------------------------------------

  // P1 — the RECOGNIZED 68-character token SURVIVES EXACTLY and is read
  //      back as its own authoritative runtime cause.
  lemma T_C4_1_RecognizedLongTokenSurvives()
    ensures TokenLength(CtControlPlaneBoundNoItem) == 68
    ensures TokenLength(CtControlPlaneBoundNoItem) > GENERIC_CEILING
    ensures Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem))
      == ExactConserved(CtControlPlaneBoundNoItem)
    ensures Readback(Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem)))
      == Caused(TwlControlPlaneBoundExhausted)
  { }

  // P2 — a NEAR-MISS (embedded prefix / altered spelling) under the conserved
  //      key is STILL elided, and cannot be read back as a cause.
  lemma T_C4_2_NearMissUnderConservedKeyIsElided(t: ConservedToken)
    requires TokenLength(t) > GENERIC_CEILING
    ensures Transport(KeyStopReason, WsNearMiss(t)) == Elided(TokenLength(t))
    ensures Readback(Transport(KeyStopReason, WsNearMiss(t)))
      == DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }

  // P2 — the exemption is KEY-SCOPED: the same admitted token under any OTHER
  //      non-forbidden key is still elided.
  lemma T_C4_2_KeyScopedExemption(t: ConservedToken, k: KeyClass)
    requires k != KeyForbidden
    requires !IsConservedKey(k)
    requires TokenLength(t) > GENERIC_CEILING
    ensures Transport(k, WsAdmitted(t)) == Elided(TokenLength(t))
  { }

  // P2 — an ARBITRARY long string is elided under any non-forbidden key.
  lemma T_C4_2_ArbitraryLongIsElided(k: KeyClass, l: nat)
    requires k != KeyForbidden
    requires l > GENERIC_CEILING
    ensures Transport(k, WsArbitrary(l)) == Elided(l)
  { }

  // P3 — LOSS CANNOT PRODUCE AN AUTHORITATIVE CAUSE: whenever a long value is
  //      not BOTH under the conserved key AND an exact member, it is elided
  //      and the read-back is an integrity fault — never `Caused`.
  lemma T_C4_3_LossCannotCreateCause(k: KeyClass, s: WireString)
    requires LengthOf(s) > GENERIC_CEILING
    requires k != KeyForbidden
    requires !(IsConservedKey(k) && IsExactMember(s))
    ensures Transport(k, s) == Elided(LengthOf(s))
    ensures Readback(Transport(k, s)) == DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }

  // P4 — COARSE EQUALITY DOES NOT ERASE THE SUBTYPE: W4-26 and W4-27 share one
  //      coarse cause and one coarse detail, yet their EXACT retained stop
  //      reason values are distinct.
  lemma T_C4_4_CoarseEqualExactDistinct()
    ensures Readback(ExactConserved(CtControlPlaneBoundNoItem))
      == Readback(ExactConserved(CtControlPlaneBoundNoSuccessor))
    ensures DetailOf(Readback(ExactConserved(CtControlPlaneBoundNoItem)))
      == DetailOf(Readback(ExactConserved(CtControlPlaneBoundNoSuccessor)))
    ensures TokenOf(CtControlPlaneBoundNoItem) != TokenOf(CtControlPlaneBoundNoSuccessor)
  { }

  // P4 — reconnaissance and recovery are distinguishable at BOTH the diagnosis
  //      and the detail (W4-15 vs W4-16).
  lemma T_C4_4_ReconnaissanceDistinctFromRecovery()
    ensures DecideTerminalAuthority(RStagnationReconnaissanceExhausted)
      != DecideTerminalAuthority(RStagnationRecoveryExhausted)
    ensures DetailOf(DecideTerminalAuthority(RStagnationReconnaissanceExhausted))
      != DetailOf(DecideTerminalAuthority(RStagnationRecoveryExhausted))
  { }

  // P5 — SELECTED PUBLICATION CANNOT BORROW ANOTHER OCCURRENCE: on a sequence
  //      disagreement the surfaces render the SPECIFIC typed fault.
  lemma T_C4_5_SelectedCannotBorrow(selectedSeq: SeqNo, carrierSeq: SeqNo, d: PauseDiagnosis)
    requires selectedSeq != carrierSeq
    ensures SelectDiagnosis(selectedSeq, carrierSeq, d)
      == DiagnosisIntegrityFault(PublicationIdentityMismatch)
  { }

  // P5 — conservation: a MATCHING sequence preserves the selected diagnosis.
  lemma T_C4_5_MatchingSeqPreserves(s: SeqNo, d: PauseDiagnosis)
    ensures SelectDiagnosis(s, s, d) == d
  { }

  // P6 — GENERIC LONG DATA and FORBIDDEN-KEY REDACTION are UNAFFECTED by the
  //      repair: a forbidden key is redacted whatever its value, and the
  //      generic ceiling still elides arbitrary long content.
  lemma T_C4_6_ForbiddenKeyStillRedacted(s: WireString)
    ensures Transport(KeyForbidden, s) == Redacted
  { }

  lemma T_C4_6_GenericLongContentStillElided(k: KeyClass, l: nat)
    requires k != KeyForbidden
    requires !IsConservedKey(k)
    requires l > GENERIC_CEILING
    ensures Transport(k, WsArbitrary(l)) == Elided(l)
    ensures Readback(Transport(k, WsArbitrary(l)))
      == DiagnosisIntegrityFault(UnrecognizedProducerToken)
  { }

  // ------------------------------------------------------------------
  // 8. REACHABILITY — the positive and adverse cases are not vacuous.
  // ------------------------------------------------------------------
  lemma T_C4_R_ValidW426AndW427Reachable()
    ensures Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem))
      == ExactConserved(CtControlPlaneBoundNoItem)
    ensures Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoSuccessor))
      == ExactConserved(CtControlPlaneBoundNoSuccessor)
    ensures Readback(Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem)))
      == Caused(TwlControlPlaneBoundExhausted)
    ensures Readback(Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoSuccessor)))
      == Caused(TwlControlPlaneBoundExhausted)
  { }

  lemma T_C4_R_AdverseElidedAndMismatchedReachable()
    ensures Readback(Transport(KeyStopReason, WsArbitrary(120)))
      == DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures Readback(Transport(KeyOther("reason"), WsAdmitted(CtControlPlaneBoundNoItem)))
      == DiagnosisIntegrityFault(UnrecognizedProducerToken)
    ensures SelectDiagnosis(6, 5, Caused(OperatorInterruption))
      == DiagnosisIntegrityFault(PublicationIdentityMismatch)
  { }

  // ------------------------------------------------------------------
  // 9. Executable echo of the modeled boundary (build --target:js).
  // ------------------------------------------------------------------
  method Main() {
    print "C4T_CEILING ", GENERIC_CEILING, "\n";
    print "C4T_P1_EXACT68 ", Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem)), "\n";
    print "C4T_P1_READBACK ", Readback(Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem))), "\n";
    print "C4T_P2_NEARMISS ", Transport(KeyStopReason, WsNearMiss(CtControlPlaneBoundNoItem)), "\n";
    print "C4T_P2_KEYSCOPED ", Transport(KeyOther("reason"), WsAdmitted(CtControlPlaneBoundNoItem)), "\n";
    print "C4T_P2_ARBITRARY ", Transport(KeyStopReason, WsArbitrary(120)), "\n";
    print "C4T_P3_LOSS_READBACK ", Readback(Transport(KeyStopReason, WsArbitrary(120))), "\n";
    print "C4T_P4_W426_TOKEN ", TokenOf(CtControlPlaneBoundNoItem), "\n";
    print "C4T_P4_W427_TOKEN ", TokenOf(CtControlPlaneBoundNoSuccessor), "\n";
    print "C4T_P5_MISMATCH ", SelectDiagnosis(6, 5, Caused(OperatorInterruption)), "\n";
    print "C4T_P5_MATCH ", SelectDiagnosis(5, 5, Caused(OperatorInterruption)), "\n";
    print "C4T_P6_FORBIDDEN ", Transport(KeyForbidden, WsAdmitted(CtControlPlaneBoundNoItem)), "\n";
  }
}
