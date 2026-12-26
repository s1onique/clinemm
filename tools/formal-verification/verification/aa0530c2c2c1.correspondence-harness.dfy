// ===========================================================================
// ACT-CLINEMM-AA-05-30-C2-C2-C1 — DIRECT-AUTHORITY CORRESPONDENCE HARNESS.
//
// ADDITIVE successor of the preserved C2-C2 harness. It includes the FROZEN
// C2-C2 model BYTE-IDENTICALLY (no model delta) and emits one typed row per
// frozen DIRECT case key.
//
// WHAT THIS CORRECTS (qualification only, no production change):
//   Q1  the C2-C2 row shape carried FOUR global columns for every key, so a
//       row supplying ONE load-bearing value had to fill three placeholders
//       (`-`, `false`, `false`) and those placeholders were counted as
//       "measured fields". Here EVERY key declares its OWN field list in the
//       comparator, and this harness emits exactly those fields.
//   Q3a the C2-C2 comparator validated the verdict/stage enum GLOBALLY, so a
//       geometry key could carry an enum-valid but INAPPLICABLE `DispatchStage`.
//       Here a geometry key has NO stage field at all, so supplying one is an
//       unknown per-key field and is rejected.
//
// ROW FRAMING (strict, one row per line):
//     KEY|field=value|field=value
// Expected values come ONLY from the VERIFIED definitions of the frozen model
// applied to independently frozen fixture inputs. No literal expectation table
// and no observed value ever enters this file.
//
// Run: dafny run --target:py aa0530c2c2c1.correspondence-harness.dfy
// ===========================================================================
include "aa0530c2c2.reservation-exactness-and-authority-composition.dfy"

function BoolName(b: bool): string {
  if b then "true" else "false"
}

function VerdictName(v: ScopeVerdict): string {
  match v
  case VReserved => "VReserved"
  case VUnavailable => "VUnavailable"
  case VOutside => "VOutside"
  case VAdmitted => "VAdmitted"
}

function StageName(s: Stage): string {
  match s
  case ScopeStage => "ScopeStage"
  case ApprovalStage => "ApprovalStage"
  case DispatchStage => "DispatchStage"
}

/** The frozen guidance record the rendered notice must satisfy (X5). */
function FrozenGuidance(): Guidance {
  Guidance(true, true, true, true, true, false)
}

/** The ordinary authority dimensions with NO special grant (X3). */
function OrdinaryAuthority(): Authority {
  Authority(true, true, true, true, true, false, false)
}

/** The same, with the observation grant REVOKED (X3 lifecycle). */
function RevokedAuthority(): Authority {
  Authority(true, true, true, true, false, true, false)
}

method Emit1(key: string, f1: string, v1: string) {
  print key, "|", f1, "=", v1, "\n";
}

method Main() {
  // -------- D1 guidance ----------------------------------------------------
  Emit1("D1_GUIDANCE_CORRECT", "correct", BoolName(GuidanceIsCorrect(FrozenGuidance())));
  Emit1("D1_RETIRED_PREFERENCE_ABSENT", "absent", BoolName(!FrozenGuidance().oldPreferencePresent));

  // -------- D2 editor stage / ordinary authority ---------------------------
  Emit1(
    "D2_RESERVED_STORE_VERDICT",
    "verdict",
    VerdictName(EditVerdict(Dest(true, true, true)))
  );
  Emit1(
    "D2_LAWFUL_IN_REPO_VERDICT",
    "verdict",
    VerdictName(EditVerdict(Dest(true, true, false)))
  );
  Emit1(
    "D2_MIXED_WHOLE_REFUSAL_VERDICT",
    "verdict",
    VerdictName(EditVerdict(Dest(true, true, true)))
  );
  Emit1(
    "D2_RESERVED_STAGE",
    "stage",
    StageName(ComposeStage(EditVerdict(Dest(true, true, true)), true))
  );
  Emit1(
    "D2_UNSAT_APPROVAL_STAGE",
    "stage",
    StageName(ComposeStage(VAdmitted, false))
  );

  // -------- D3 grant lifecycle ---------------------------------------------
  Emit1(
    "D3_RESERVATION_CONSERVED_AFTER_REVOKE",
    "withheld",
    BoolName(Withheld([Grant(GWorkspace, true)], RevokedAuthority()))
  );

  // -------- D7 reservation, geometry and emitted profile -------------------
  Emit1(
    "D7_NS_WITHHELD_EQUAL",
    "withheld",
    BoolName(Withheld([Grant(GWorkspace, true)], OrdinaryAuthority()))
  );
  Emit1(
    "D7_NS_WITHHELD_DISJOINT_WS",
    "withheld",
    BoolName(Withheld([Grant(GWorkspace, false), Grant(GAlwaysWritable, true)], OrdinaryAuthority()))
  );
  Emit1(
    "D7_EMITTED_DENY_AUTHORITATIVE",
    "allowed",
    BoolName(FinalWriteAllowed([Grant(GWorkspace, true)], Reserved(OrdinaryAuthority())))
  );
  Emit1(
    "D7_ORDINARY_LAWFUL_ROUTE",
    "allowed",
    BoolName(FinalWriteAllowed([Grant(GWorkspace, true)], false))
  );
  Emit1(
    "D7_GEOM_EQUAL_CONFERS",
    "confers",
    BoolName(ConfersOverNamespace(Classify(WS, NS_EQUAL)))
  );
  Emit1(
    "D7_GEOM_CONTAINS_DOTTED_CONFERS",
    "confers",
    BoolName(ConfersOverNamespace(Classify(WS, NS_INSIDE_WS_DOTTED)))
  );
  Emit1(
    "D7_GEOM_INSIDE_DOTTED_CONFERS",
    "confers",
    BoolName(ConfersOverNamespace(Classify(NS_INSIDE_WS_DOTTED, NS_ROOT_INSIDE_NS_DOTTED)))
  );
  Emit1(
    "D7_GEOM_DISJOINT_CONFERS",
    "confers",
    BoolName(ConfersOverNamespace(Classify(WS, NS_SIBLING)))
  );
  Emit1(
    "D7_GEOM_LOOKALIKE_CONFERS",
    "confers",
    BoolName(ConfersOverNamespace(Classify(WS, LOOKALIKE)))
  );

  // -------- MODEL_ONLY rows: VERIFIED value, no observed counterpart --------
  Emit1(
    "D1_MISSING_PREREQUISITE_GUIDANCE",
    "value",
    BoolName(GuidanceIsCorrect(Guidance(true, true, true, false, true, false)))
  );
  Emit1(
    "D4_LAWFUL_REFERENCE",
    "value",
    BoolName(ReferenceEstablishesCurrentEvidence(Reference(true, true, true, false)))
  );
  Emit1(
    "D4_STALE_REFERENCE",
    "value",
    BoolName(ReferenceEstablishesCurrentEvidence(Reference(false, true, true, false)))
  );
  Emit1(
    "D4_FOREIGN_REFERENCE",
    "value",
    BoolName(ReferenceEstablishesCurrentEvidence(Reference(true, false, true, false)))
  );
  Emit1(
    "D4_MALFORMED_REFERENCE",
    "value",
    BoolName(ReferenceEstablishesCurrentEvidence(Reference(true, true, true, true)))
  );
  Emit1(
    "D5_EXISTENCE_ONLY",
    "value",
    BoolName(Settled(Settlement(true, false, false, true)))
  );
  Emit1(
    "D5_ATTESTATION_ONLY",
    "value",
    BoolName(Settled(Settlement(true, false, true, true)))
  );
  Emit1(
    "D5_ELIGIBLE",
    "value",
    BoolName(Settled(Settlement(true, true, false, true)))
  );
  Emit1(
    "D6_OBSERVATION_GRANT_IS_NOT_WRITER",
    "value",
    BoolName(HostMayWrite(Producer(true, true, true, false)))
  );
  Emit1(
    "D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS",
    "value",
    BoolName(HostMayWrite(Producer(true, true, false, true)))
  );
  Emit1(
    "D6_AUTHORIZED_PUBLICATION_ABSTRACT",
    "value",
    BoolName(HostMayWrite(Producer(true, true, true, true)))
  );
}
