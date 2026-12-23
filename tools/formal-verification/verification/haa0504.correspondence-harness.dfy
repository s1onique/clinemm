// ACT-CLINEMM-HAA-05-04-01 — EXECUTABLE DAFNY ORACLE for the bounded
// final-request recall-provenance observation model.
//
// Compiled and EXECUTED (`dafny run --target js`) to emit one oracle row per
// bounded input. The independent comparator (`haa0504.correspondence.ts`)
// compares each oracle row with
//   (a) an independently hand-derived expected outcome, and
//   (b) the REAL production observation
//       (`observeRecallProvenanceAtFinalRequest` in
//       `sdk/packages/llms/src/providers/recall-provenance-observation.ts`).
include "haa0504.recall-final-request-provenance.dfy"

function SourceClassLabel(s: SourceClass): string {
  if s == RecalledBackgroundData then "recalled_background_data" else "operator_instruction"
}

function AvailabilityLabel(a: Availability): string {
  match a
  case Complete => "complete"
  case Partial => "partial"
  case Unavailable => "unavailable"
}

function PresenceLabel(p: Presence): string {
  match p
  case Observed => "observed"
  case Absent => "absent"
  case Changed => "changed"
  case Ambiguous => "ambiguous"
  case Unknown => "unknown"
}

function B(b: bool): string {
  if b then "true" else "false"
}

method EmitRow(key: string, m: MaybeRecord, rep: RequestRepresentation) {
  var out := Observe(m, rep);
  if out.NoObservation? {
    print "HAA0504_ROW|", key,
      "|presence=no_observation",
      "|revision=false",
      "|availability=none",
      "|source_class=none",
      "|authorization=false\n";
  } else {
    print "HAA0504_ROW|", key,
      "|presence=", PresenceLabel(out.presence),
      "|revision=", B(out.revisionVerified),
      "|availability=", AvailabilityLabel(out.availability),
      "|source_class=", SourceClassLabel(out.sourceClass),
      "|authorization=", B(out.authorizationNone),
      "\n";
  }
}

method Main() {
  var completeRec := RecallRecord(RecalledBackgroundData, true, Complete, Consistent, true, true);
  var partialRec := RecallRecord(RecalledBackgroundData, true, Partial, Consistent, true, false);
  var inconsistentRec := RecallRecord(RecalledBackgroundData, true, Complete, Inconsistent, true, true);
  var unavailableRec := RecallRecord(RecalledBackgroundData, true, Unavailable, Consistent, false, false);
  var operatorRec := RecallRecord(OperatorInstruction, true, Complete, Consistent, true, true);
  var unauthorizedRec := RecallRecord(RecalledBackgroundData, false, Complete, Consistent, true, true);

  var observedRep := RequestRepresentation(true, true, true, true, false, true);
  var absentRep := RequestRepresentation(true, true, true, false, false, false);
  var changedRep := RequestRepresentation(true, true, true, true, false, false);
  var ambiguousRep := RequestRepresentation(true, true, true, true, true, true);
  var unknownRep := RequestRepresentation(false, false, false, false, false, false);
  var incompleteRep := RequestRepresentation(true, true, false, true, false, true);
  var incompleteAbsentRep := RequestRepresentation(true, true, false, false, false, false);
  var unsupportedRep := RequestRepresentation(true, false, true, true, false, true);

  EmitRow("k01-complete-observed", Present(completeRec), observedRep);
  EmitRow("k02-complete-absent", Present(completeRec), absentRep);
  EmitRow("k03-complete-changed", Present(completeRec), changedRep);
  EmitRow("k04-complete-ambiguous", Present(completeRec), ambiguousRep);
  EmitRow("k05-complete-unknown", Present(completeRec), unknownRep);
  EmitRow("k06-partial-observed", Present(partialRec), observedRep);
  EmitRow("k07-partial-absent", Present(partialRec), absentRep);
  EmitRow("k08-inconsistent-binding-observed", Present(inconsistentRec), observedRep);
  EmitRow("k09-unavailable-record-observed", Present(unavailableRec), observedRep);
  EmitRow("k10-no-metadata", NoMetadata, observedRep);
  EmitRow("k11-operator-instruction-rejected", Present(operatorRec), observedRep);
  EmitRow("k12-authorization-granted-rejected", Present(unauthorizedRec), observedRep);
  EmitRow("k13-complete-incomplete-inspection", Present(completeRec), incompleteRep);
  EmitRow("k14-complete-incomplete-absent-inspection", Present(completeRec), incompleteAbsentRep);
  EmitRow("k15-complete-unsupported-representation", Present(completeRec), unsupportedRep);

  print "HAA0504_ORACLE_COMPLETE|rows=15\n";
}
