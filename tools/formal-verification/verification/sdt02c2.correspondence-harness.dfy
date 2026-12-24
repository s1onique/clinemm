// ACT-CLINEMM-SDT-02-C2 — SUCCESSOR CORRESPONDENCE ORACLE HARNESS (delta).
//
// Enumerates a bounded case space over the VERIFIED successor model
// (`sdt02c2.native-formatter-composition.dfy`, which includes the frozen C1-C2
// source-closure model and therefore the C1-C1 lifecycle model). Compiled +
// executed with `dafny run --target:py`. Paired with the INDEPENDENT production
// observations emitted by the REAL production code in
//   apps/vscode/src/sdk/native-document-formatter.ts
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
//
// Row grammar (successor delta only; the inherited 117 C1-C1 rows + 24 C1-C2
// delta rows are CONSERVED and compared against the frozen predecessor oracles):
//   SDT02C2_ENC|<id>|equal=<bool>          (F1 plan identity encoding)
//   SDT02C2_ADM|<id>|admitted=true         (F2 admission; valid param abstracted,
//   SDT02C2_ADM|<id>|admitted=false|refusal=<name>   mapped to production validation)
//   SDT02C2_RMO|<refusal>|outcome=<name>   (F5 refusal -> model-facing outcome)

include "sdt02c2.native-formatter-composition.dfy"

function AdmStr(r: FRefusal): string {
  match r
  case FActivationDisabled => "activation_disabled"
  case FWorkspaceUntrusted => "workspace_untrusted"
  case FSubjectUnavailable => "subject_unavailable"
  case FCancelled => "cancelled"
  case FProviderUnavailable => "provider_unavailable"
  case FNoEditsOffered => "no_edits_offered"
  case FProposalInvalid => "proposal_invalid"
}

function RoStr(o: RefusalOutcome): string {
  match o
  case ROActivationDisabled => "activation_disabled"
  case ROWorkspaceUntrusted => "workspace_untrusted"
  case ROSubjectUnavailable => "subject_unavailable"
  case ROCancelled => "cancelled"
  case ROProviderNoResult => "provider_no_result"
  case RONoEditsOffered => "no_edits_offered"
  case ROProposalInvalid => "proposal_invalid"
}

method EmitEnc(id: string, a: seq<nat>, b: seq<nat>) {
  var eq := Enc(a) == Enc(b);
  print "SDT02C2_ENC|", id, "|equal=", if eq then "true" else "false", "\n";
}

method EmitAdm(id: string, act: bool, tru: bool, sub: bool, can: bool, obs: FObs, val: bool) {
  match DecideF(act, tru, sub, can, obs, val)
  case FAdmitted =>
    print "SDT02C2_ADM|", id, "|admitted=true\n";
  case FRefused(f) =>
    print "SDT02C2_ADM|", id, "|admitted=false|refusal=", AdmStr(f), "\n";
}

method EmitRmo(f: FRefusal) {
  print "SDT02C2_RMO|", AdmStr(f), "|outcome=", RoStr(MapRefusal(f)), "\n";
}

method Main() {
  // --- ENC: F1 plan identity encoding (4 rows) ---
  EmitEnc("same", [1, 2, 3], [1, 2, 3]);
  EmitEnc("surrogate-800-801", [0xD800], [0xD801]);
  EmitEnc("astral-self", [0xD83D, 0xDE00], [0xD83D, 0xDE00]);
  EmitEnc("text-differs", [97], [98]);

  // --- ADM: F2 admission (11 rows) ---
  EmitAdm("admitted-all", true, true, true, false, FEdits, true);
  EmitAdm("activation-off", false, true, true, false, FEdits, true);
  EmitAdm("untrusted", true, false, true, false, FEdits, true);
  EmitAdm("subject-absent", true, true, false, false, FEdits, true);
  EmitAdm("cancelled", true, true, true, true, FEdits, true);
  EmitAdm("no-result", true, true, true, false, FNoResult, true);
  EmitAdm("failed", true, true, true, false, FFailed, true);
  EmitAdm("obs-cancelled", true, true, true, false, FObsCancelled, true);
  EmitAdm("no-edits", true, true, true, false, FNoEdits, true);
  EmitAdm("proposal-invalid", true, true, true, false, FEdits, false);
  EmitAdm("precedence-act-untrusted", false, false, false, false, FNoResult, false);

  // --- RMO: F5 refusal -> outcome mapping (7 rows) ---
  EmitRmo(FActivationDisabled);
  EmitRmo(FWorkspaceUntrusted);
  EmitRmo(FSubjectUnavailable);
  EmitRmo(FCancelled);
  EmitRmo(FProviderUnavailable);
  EmitRmo(FNoEditsOffered);
  EmitRmo(FProposalInvalid);
}
