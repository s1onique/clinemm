// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
// EXECUTABLE ORACLE HARNESS for pag01.prompt-work-scope-admission.dfy.
//
// Enumerates the COMPLETE closed domain of the finite PAG decision model and
// prints ONE keyed line per row. Every value is computed by the VERIFIED model
// function `Decide`; NO expected result is hardcoded here.
//
// Build:  dafny build --target:js pag01.correspondence-harness.dfy
// Run:    node pag01.correspondence-harness.js
include "pag01.prompt-work-scope-admission.dfy"

module Pag01Harness {
  import Pag01PromptWorkScopeAdmission

  function BTag(b: bool): string { if b then "1" else "0" }

  function VTag(v: Pag01PromptWorkScopeAdmission.Verdict): string {
    match v
    case AdmitIncumbent => "ADMIT_INCUMBENT"
    case AdmitAtomic => "ADMIT_ATOMIC"
    case RejectOverscoped => "REJECT_OVERSCOPED"
    case RejectInvalidAct => "REJECT_INVALID_ACT"
  }

  function RTag(r: Pag01PromptWorkScopeAdmission.Reason): string {
    match r
    case IncumbentUnstructured => "incumbent_unstructured"
    case IncumbentUnclassified => "incumbent_unclassified"
    case IncumbentSourceChange => "incumbent_source_change"
    case IncumbentQualification => "incumbent_qualification"
    case IncumbentLifecycleNotFreshLocal => "incumbent_lifecycle_not_fresh_local"
    case AtomicGitRefAlignment => "atomic_git_ref_alignment"
    case AtomicReadOnlyRecon => "atomic_read_only_recon"
    case OverscopedFormalCampaign => "overscoped_formal_campaign"
    case OverscopedBroadBuildCohort => "overscoped_broad_build_cohort"
    case OverscopedMandatoryLedger => "overscoped_mandatory_ledger"
    case OverscopedUnknownObligation => "overscoped_unknown_obligation"
    case InvalidMissingPurpose => "invalid_missing_purpose"
    case InvalidMissingDeltaDeclaration => "invalid_missing_delta_declaration"
    case InvalidDuplicateField => "invalid_duplicate_field"
    case InvalidConflictingDeclaration => "invalid_conflicting_declaration"
    case InvalidUnknownField => "invalid_unknown_field"
    case InvalidInvalidDisposition => "invalid_invalid_disposition"
    case InvalidInputTooLarge => "invalid_input_too_large"
    case InvalidMalformedObligationRow => "invalid_malformed_obligation_row"
  }

  function LTag(l: Pag01PromptWorkScopeAdmission.Lifecycle): string {
    match l
    case FreshLocal => "fresh_local"
    case Restore => "restore"
    case QueuedFollowUp => "queued_followup"
    case AutomaticContinuation => "automatic_continuation"
    case OtherLifecycle => "other"
  }

  function EffTag(e: Pag01PromptWorkScopeAdmission.Effects): string {
    BTag(e.providerTurn) + BTag(e.twlInitialization) + BTag(e.commandExecution)
  }

  function RowOf(key: string, d: Pag01PromptWorkScopeAdmission.Decision): string {
    "ROW " + key + "|" + VTag(d.verdict) + "|" + RTag(d.reason) + "|" + EffTag(d.effects) + "\n"
  }

  function StructuredKey(
    f: Pag01PromptWorkScopeAdmission.Facts,
    o: Pag01PromptWorkScopeAdmission.Obligations): string {
    "kind=structured;fa=" + BTag(f.gitRefAlignment) + BTag(f.readOnlyRecon) + BTag(f.sourceChange) +
    BTag(f.formalQualification) + BTag(f.unclassified) +
    ";ob=" + BTag(o.gitIdentity) + BTag(o.targetedExecCheck) + BTag(o.broadBuildCohort) +
    BTag(o.formalQualification) + BTag(o.mandatoryLedgerDecomposition) + BTag(o.unknown)
  }

  method Main() {
    var falses := [false, true];
    var falses2 := [false, true];
    var falses3 := [false, true];
    var falses4 := [false, true];
    var falses5 := [false, true];
    var o1 := [false, true];
    var o2 := [false, true];
    var o3 := [false, true];
    var o4 := [false, true];
    var o5 := [false, true];
    var o6 := [false, true];
    print "PAG01_ROWS_BEGIN\n";
    var count := 0;

    // 1. Structured, well-formed, fresh local, envelope present: full 32 x 64.
    for i := 0 to 2 {
      for j := 0 to 2 {
        for k := 0 to 2 {
          for l := 0 to 2 {
            for m := 0 to 2 {
              for a := 0 to 2 {
                for b := 0 to 2 {
                  for c := 0 to 2 {
                    for d := 0 to 2 {
                      for e := 0 to 2 {
                        for g := 0 to 2 {
                          var f := Pag01PromptWorkScopeAdmission.Facts(
                            falses[i], falses2[j], falses3[k], falses4[l], falses5[m]);
                          var o := Pag01PromptWorkScopeAdmission.Obligations(
                            o1[a], o2[b], o3[c], o4[d], o5[e], o6[g]);
                          var structured := Pag01PromptWorkScopeAdmission.WellFormed(f, o);
                          var dec := Pag01PromptWorkScopeAdmission.Decide(
                            Pag01PromptWorkScopeAdmission.FreshLocal, structured, true);
                          print RowOf(StructuredKey(f, o), dec);
                          count := count + 1;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    // 2. Structured malformed rows (every malformed reason).
    var malformedReasons: seq<Pag01PromptWorkScopeAdmission.Reason> := [
      Pag01PromptWorkScopeAdmission.InvalidMissingPurpose,
      Pag01PromptWorkScopeAdmission.InvalidMissingDeltaDeclaration,
      Pag01PromptWorkScopeAdmission.InvalidDuplicateField,
      Pag01PromptWorkScopeAdmission.InvalidConflictingDeclaration,
      Pag01PromptWorkScopeAdmission.InvalidUnknownField,
      Pag01PromptWorkScopeAdmission.InvalidInvalidDisposition,
      Pag01PromptWorkScopeAdmission.InvalidInputTooLarge,
      Pag01PromptWorkScopeAdmission.InvalidMalformedObligationRow
    ];
    for i := 0 to |malformedReasons| {
      var r := malformedReasons[i];
      var dec := Pag01PromptWorkScopeAdmission.Decide(
        Pag01PromptWorkScopeAdmission.FreshLocal,
        Pag01PromptWorkScopeAdmission.Malformed(r), true);
      print RowOf("kind=malformed;r=" + RTag(r), dec);
      count := count + 1;
    }

    // 3. Non-fresh lifecycles (restore / queued / automatic / other).
    var lifecycles: seq<Pag01PromptWorkScopeAdmission.Lifecycle> := [
      Pag01PromptWorkScopeAdmission.Restore,
      Pag01PromptWorkScopeAdmission.QueuedFollowUp,
      Pag01PromptWorkScopeAdmission.AutomaticContinuation,
      Pag01PromptWorkScopeAdmission.OtherLifecycle
    ];
    var f0 := Pag01PromptWorkScopeAdmission.Facts(false, false, false, false, false);
    var o0 := Pag01PromptWorkScopeAdmission.Obligations(false, false, false, false, false, false);
    for i := 0 to |lifecycles| {
      var lc := lifecycles[i];
      var dec := Pag01PromptWorkScopeAdmission.Decide(
        lc, Pag01PromptWorkScopeAdmission.WellFormed(f0, o0), true);
      print RowOf("kind=lifecycle;l=" + LTag(lc), dec);
      count := count + 1;
    }

    // 4. Unstructured prose (no trusted ACT envelope).
    var un := Pag01PromptWorkScopeAdmission.Decide(
      Pag01PromptWorkScopeAdmission.FreshLocal,
      Pag01PromptWorkScopeAdmission.WellFormed(f0, o0), false);
    print RowOf("kind=unstructured", un);
    count := count + 1;

    print "PAG01_ROWS_COUNT ", count, "\n";
    print "PAG01_ROWS_END\n";
  }
}
