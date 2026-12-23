// ACT-CLINEMM-DHP-03-05-SESSION-ARTIFACT-VERSIONING-AND-MIGRATION-CONSERVATION-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// `Classify`, `ReadMessages`, `ApplyStep` and `ApplySteps` over a frozen roster
// of abstract raw-artifact shapes, so each row's outcome is a PRODUCED value
// from the verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/dhp0305.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/dhp0305witness
//   bun <clean-disposable-dir>/dhp0305witness.js
//
// The production adapter (dhp0305.formal-correspondence.test.ts) builds the
// MATCHING concrete JSON text for each row's raw shape and drives the REAL
// decoder `decodePersistedMessagesFile` / reader `readPersistedMessagesFile`,
// comparing field-by-field.
include "dhp0305.session-artifact-version.model.dfy"

function StatusName(c: Classification): string {
  if IsSupported(c) then "supported" else "refused"
}

function RepresentationName(c: Classification): string {
  match c
  case CurrentV1(_) => "current-v1"
  case LegacyBareArray(_) => "legacy-bare-array"
  case Refused(_) => "none"
}

function ReasonName(c: Classification): string {
  match c
  case Refused(r) => r
  case _ => "none"
}

function RenderIds(ms: seq<string>): string
  decreases |ms|
{
  if |ms| == 0 then "-"
  else if |ms| == 1 then ms[0]
  else ms[0] + "," + RenderIds(ms[1..])
}

function AckName(a: Acknowledged): string {
  if a == AckSuccess then "success" else "failure"
}

method EmitClassRow(tag: string, a: RawArtifact) {
  var c := Classify(a);
  print "DHP0305_ROW|", tag,
    "|status=", StatusName(c),
    "|representation=", RepresentationName(c),
    "|reason=", ReasonName(c),
    "|ids=", RenderIds(ReadMessages(c)), "\n";
}

method EmitPublishRow(tag: string, initial: State, candidate: RawArtifact, ack: Acknowledged) {
  var after := ApplyStep(initial, StepPublish(candidate, ack));
  var c := Classify(after.committed);
  print "DHP0305_ROW|", tag,
    "|status=", StatusName(Classify(initial.committed)),
    "|representation=none|reason=none|ids=", RenderIds(ReadMessages(c)),
    "|ack=", AckName(ack),
    "|writesAfter=", after.writes, "\n";
}

method EmitReadRow(tag: string, s: State) {
  var after := ApplyStep(s, StepRead);
  var c := Classify(after.committed);
  print "DHP0305_ROW|", tag,
    "|status=", StatusName(c),
    "|representation=", RepresentationName(c),
    "|reason=", ReasonName(c),
    "|ids=", RenderIds(ReadMessages(c)),
    "|writesAfter=", after.writes, "\n";
}

method Main() {
  var cur := ObjectArtifact(VNumber(1), MessagesPresent(["msg_user_1", "msg_assistant_1", "msg_user_2"]));
  var curEmpty := ObjectArtifact(VNumber(1), MessagesPresent([]));
  var legacy := BareArray(["legacy_user_1"]);
  var future2 := ObjectArtifact(VNumber(2), MessagesPresent(["msg_user_1"]));
  var future3 := ObjectArtifact(VNumber(3), MessagesPresent(["msg_user_1"]));
  var unknownStr := ObjectArtifact(VNonNumber, MessagesPresent(["msg_user_1"]));
  var unversioned := ObjectArtifact(VAbsent, MessagesPresent(["msg_user_1"]));
  var missingMessages := ObjectArtifact(VNumber(1), MessagesAbsent);
  var malformed := Malformed;
  var nonObject := NonObject;

  // ---- classification roster (F1/F2/F3) --------------------------------
  EmitClassRow("CURRENT_V1", cur);
  EmitClassRow("CURRENT_V1_EMPTY", curEmpty);
  EmitClassRow("LEGACY_BARE_ARRAY", legacy);
  EmitClassRow("FUTURE_V2", future2);
  EmitClassRow("FUTURE_V3", future3);
  EmitClassRow("UNKNOWN_STRING_VERSION", unknownStr);
  EmitClassRow("UNVERSIONED_OBJECT", unversioned);
  EmitClassRow("V1_MISSING_MESSAGES", missingMessages);
  EmitClassRow("MALFORMED", malformed);
  EmitClassRow("NON_OBJECT", nonObject);

  // ---- read-only rows (F4/F5) ------------------------------------------
  EmitReadRow("READ_CURRENT_V1", State(cur, 0, 0));
  EmitReadRow("READ_LEGACY_BARE_ARRAY", State(legacy, 0, 0));
  EmitReadRow("READ_REFUSED_FUTURE_V2", State(future2, 0, 0));
  EmitReadRow("READ_REFUSED_MALFORMED", State(malformed, 0, 0));
  EmitReadRow("REPEATED_READ_CURRENT_V1", ApplyStep(State(cur, 0, 0), StepRead));
  EmitReadRow("READ_AFTER_PREPARE_CANDIDATE", ApplyStep(State(cur, 0, 0), StepPrepare(cur)));

  // ---- publication boundary rows (F4/F6) -------------------------------
  EmitPublishRow("PUBLISH_VALID_ACK_SUCCESS", State(legacy, 0, 0), cur, AckSuccess);
  EmitPublishRow("PUBLISH_VALID_ACK_FAILURE", State(cur, 0, 0), cur, AckFailure);
  EmitPublishRow("PUBLISH_REFUSED_CANDIDATE", State(cur, 0, 0), future2, AckSuccess);
  EmitPublishRow("PUBLISH_LEGACY_NOT_CANDIDATE", State(cur, 0, 0), legacy, AckSuccess);
  EmitPublishRow("PUBLISH_FROM_LEGACY_READONLY", State(legacy, 0, 0), legacy, AckSuccess);
}
