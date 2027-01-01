// ACT-CLINEMM-OPD-02-C6
//   W1 — VERSIONED COMPILED TRANSPORT EXPECTED-RECORD HARNESS (QD2 closure).
//
// WHY THIS FILE EXISTS
// --------------------
// The frozen C4 additive gate (`opd02c4.compiled-correspondence.ts::
// c4AdditiveGate`) derives its EXPECTED side from TypeScript literals and
// quantities computed in TypeScript from the observed state. The frozen
// transport model (`opd02c4.transport.dfy`) independently emits `C4T_*` rows
// from its `Main`, but that compiled stdout NEVER feeds the 25-row additive
// gate. Separately verified model + TS tests are not composed correspondence.
// An executed C6 discriminator confirmed the disconnection: a genuinely
// changed compiled transport-oracle output (C4T_P5_MISMATCH flipped) produced a
// byte-identical 25-row additive comparison, and the frozen route emitted zero
// `C4T_` rows.
//
// This harness is the versioned C6 successor. It does NOT restate, weaken or
// edit the frozen models: it INCLUDES `opd02c4.transport.dfy` (which includes
// `opd02.pause-authority.dfy`) and derives every expected record by CALLING the
// frozen model functions, so the expected values are produced by real Dafny
// transition evaluation rather than transcribed answers.
//
// THIN VERSIONED MODEL EXTENSION (stated, not hidden)
// --------------------------------------------------
// The frozen transport model carries token IDENTITIES and transcribed LENGTHS
// (`TokenLength`) but not the exact admitted STRINGS, because the frozen model
// only needed length semantics. Exact-string correspondence is therefore a
// genuinely absent semantic observation. It is added HERE, versioned, as
// `TokenString` — a total map from the frozen `ConservedToken` to the exact
// admitted string — and nothing about the frozen proofs is changed. The
// transcribed lengths are consistent with the frozen `TokenLength`
// (31/59/33/68/57) and that consistency is asserted executably by the
// comparator, which measures the REAL length of the emitted string and compares
// it against the frozen model's `TokenLength` row.
//
// RENDERING REPRESENTATIONS
// -------------------------
// The trace sanitizer's elision tag and forbidden-key redaction are rendering
// representations, not model semantics. This harness emits the MODEL-DERIVED
// exact elision LENGTHS (`Elided(l)`) and the abstract `Redacted`; the C6
// comparator owns the explicit versioned total map from those model values to
// the rendered representation. A generic elision abstraction is NOT treated as
// proof of a particular length: the length comes from the real model value.
//
// EVIDENCE CLASS: compiled model output (PURE_ABSTRACT_SPECIFICATION executed).
// Model proof is not production correspondence; the C6 comparator supplies the
// observed side.

include "opd02c4.transport.dfy"

module Opd02C6TransportHarness {

  import opened Opd02PauseAuthority
  import opened Opd02C4Transport

  // ── VERSIONED TOTAL MAP: frozen token identity -> the EXACT admitted string.
  // The five strings are the C3-repaired transport boundary's admitted set as
  // the frozen transport model already identifies them (its `ConservedToken`),
  // transcribed once here because the frozen model kept only lengths.
  function TokenString(t: ConservedToken): string {
    match t
    case CtWorkPlaneAdmissionDenied =>
      "twl_work_plane_admission_denied"
    case CtWorkPlaneAdmissionDeniedDetail =>
      "twl_work_plane_admission_denied:work_plane_admission_denied"
    case CtControlPlaneBoundExhausted =>
      "twl_control_plane_bound_exhausted"
    case CtControlPlaneBoundNoItem =>
      "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
    case CtControlPlaneBoundNoSuccessor =>
      "twl_control_plane_bound_exhausted:no_admissible_successor"
  }

  // ── The canonical ordered expected records. Emitted by real model
  // evaluation; a record is `<id> <value>` on its own line, and the ORDER is
  // part of the schema (the comparator refuses missing/extra/reordered rows).
  // NOTE (evidenced): this method is NOT named `Main`. Dafny 4.11.0 rejects a
  // program with two `Main` methods ("More than one method is declared as
  // 'Main'") and has no `--main-method` option (probed: unrecognized). Because
  // the frozen `opd02c4.transport.dfy` already declares `Main` and MUST NOT be
  // edited, the C6 entry point is `EmitC6` and the C6 compiler driver invokes
  // it on the COMPILED module artefact (real compiled stdout), never on a
  // re-implementation.
  method EmitC6() {
    print "C6T_VERSION 1\n";
    print "C6T_CEILING ", GENERIC_CEILING, "\n";

    // ── exact admitted strings (model token identity -> exact string) and the
    //    frozen model's transcribed length for the same token.
    print "C6T_TOKEN_W425 ", TokenString(CtControlPlaneBoundExhausted), "\n";
    print "C6T_TOKEN_W426 ", TokenString(CtControlPlaneBoundNoItem), "\n";
    print "C6T_TOKEN_W427 ", TokenString(CtControlPlaneBoundNoSuccessor), "\n";
    print "C6T_TOKEN_LEN_W425 ", TokenLength(CtControlPlaneBoundExhausted), "\n";
    print "C6T_TOKEN_LEN_W426 ", TokenLength(CtControlPlaneBoundNoItem), "\n";
    print "C6T_TOKEN_LEN_W427 ", TokenLength(CtControlPlaneBoundNoSuccessor), "\n";

    // ── W4-26: the 68-char admitted token SURVIVES exactly, is NOT elided, and
    //    reads back as its own authoritative runtime cause.
    print "C6T_TRANSPORT_W426 ",
      Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem)), "\n";
    print "C6T_RETAINED_W426 ",
      Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem)).ExactConserved?, "\n";
    print "C6T_READBACK_W426 ",
      Readback(Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoItem))), "\n";
    print "C6T_READBACK_W427 ",
      Readback(Transport(KeyStopReason, WsAdmitted(CtControlPlaneBoundNoSuccessor))), "\n";

    // ── W4-25 / W4-27 admitted details and the three-distinct-details relation.
    print "C6T_STOPREASON_W425 ", TokenOf(CtControlPlaneBoundExhausted), "\n";
    print "C6T_STOPREASON_W426 ", TokenOf(CtControlPlaneBoundNoItem), "\n";
    print "C6T_STOPREASON_W427 ", TokenOf(CtControlPlaneBoundNoSuccessor), "\n";
    print "C6T_W426_W427_STOPREASON_DISTINCT ",
      TokenOf(CtControlPlaneBoundNoItem) != TokenOf(CtControlPlaneBoundNoSuccessor), "\n";

    // ── elision: near-miss under the conserved key, the SAME admitted token
    //    under another non-forbidden key (key-scoped exemption), and an
    //    arbitrary long string. All are Elided(<exact model length>).
    print "C6T_NEARMISS ",
      Transport(KeyStopReason, WsNearMiss(CtControlPlaneBoundNoItem)), "\n";
    print "C6T_KEYSCOPED ",
      Transport(KeyOther("reason"), WsAdmitted(CtControlPlaneBoundNoItem)), "\n";
    print "C6T_ARBITRARY_120 ", Transport(KeyStopReason, WsArbitrary(120)), "\n";
    print "C6T_LOSS_READBACK ",
      Readback(Transport(KeyStopReason, WsArbitrary(120))), "\n";

    // ── the 64/65 generic ceiling boundary is UNCHANGED by the repair.
    print "C6T_BOUNDARY_64 ", Transport(KeyStopReason, WsArbitrary(64)), "\n";
    print "C6T_BOUNDARY_65 ", Transport(KeyStopReason, WsArbitrary(65)), "\n";

    // ── forbidden-key redaction is UNCHANGED whatever the value.
    print "C6T_FORBIDDEN ",
      Transport(KeyForbidden, WsAdmitted(CtControlPlaneBoundNoItem)), "\n";

    // ── selected-publication identity: a sequence disagreement renders the
    //    SPECIFIC typed fault, and a matching sequence preserves the diagnosis.
    print "C6T_P5_MISMATCH ",
      SelectDiagnosis(6, 5, Caused(OperatorInterruption)), "\n";
    print "C6T_P5_MATCH ",
      SelectDiagnosis(5, 5, Caused(OperatorInterruption)), "\n";

    // ── W4-15 vs W4-16 stay distinguishable at diagnosis AND detail.
    print "C6T_W415_DIAGNOSIS ",
      DecideTerminalAuthority(RStagnationRecoveryExhausted), "\n";
    print "C6T_W416_DIAGNOSIS ",
      DecideTerminalAuthority(RStagnationReconnaissanceExhausted), "\n";
    print "C6T_W415_DETAIL ",
      DetailOf(DecideTerminalAuthority(RStagnationRecoveryExhausted)), "\n";
    print "C6T_W416_DETAIL ",
      DetailOf(DecideTerminalAuthority(RStagnationReconnaissanceExhausted)), "\n";
    print "C6T_W415_W416_DETAIL_DISTINCT ",
      DetailOf(DecideTerminalAuthority(RStagnationRecoveryExhausted))
        != DetailOf(DecideTerminalAuthority(RStagnationReconnaissanceExhausted)), "\n";

    print "C6T_END\n";
  }
}
