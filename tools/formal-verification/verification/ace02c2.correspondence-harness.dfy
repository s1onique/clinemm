// ACT-CLINEMM-ACE-02-C2 — compiled executable correspondence harness.
//
// It computes the projections for the FINITE ACE-02-C2 panel from the additive
// model in ace02c2.argv-authorization.dfy. Rows are COMPUTED, never hardcoded.
// `dafny run --target:py ace02c2.correspondence-harness.dfy` prints one
// `key|field=value` line per row for the strict comparator.

include "ace02c2.argv-authorization.dfy"

function DecisionText(d: Decision): string {
  match d
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function ReasonText(r: Reason): string {
  match r
  case RDeny => "host_hard_deny"
  case RRuleMatched => "host_mode_safe_only_rule"
  case RHostModeAll => "host_mode_all"
  case RHostModeAllIndeterminate => "host_mode_all_argv_projection_indeterminate"
  case RHostWorkspaceAsk => "host_workspace_realpath_authority"
}

function BandText(b: Band): string {
  match b
  case BandAllow => "allow"
  case BandAsk => "ask"
  case BandDeny => "deny"
}

function TypedCli(): Subject {
  Subject("ls", [Token("apps/cli", true)])
}

function TypedEmptyToken(): Subject {
  Subject("ls", [Token("apps/cli", true), Token("", false)])
}

function TypedLossyDisplay(): Subject {
  Subject("ls", [Token("apps/cli apps/vscode", false)])
}

function TypedTwoTokens(): Subject {
  Subject("ls", [Token("apps/cli", true), Token("apps/vscode", true)])
}

function CliEvidence(): seq<EvidenceEntry> {
  [EvidenceEntry("apps/cli", true, true)]
}

function TwoTokenEvidence(): seq<EvidenceEntry> {
  [EvidenceEntry("apps/cli", true, true), EvidenceEntry("apps/vscode", true, true)]
}

function SnapshotSafeOnly(): Snapshot {
  Snapshot(ModeSafeOnly, true, true, 1)
}

function SnapshotAll(): Snapshot {
  Snapshot(ModeAll, true, true, 1)
}

function V1Row(snap: Snapshot, s: Subject, denyMatched: bool, ruleMatched: bool,
               ev: seq<EvidenceEntry>): string {
  var (d, r) := EvaluateOne(snap, s, denyMatched, ruleMatched, ev);
  DecisionText(d) + "/" + ReasonText(r)
}

function V2Row(band: Band, s: Subject, ev: seq<EvidenceEntry>, pe: ParserEvidence): string {
  BandText(PromoteV2(band, s, ev, pe))
}

function ReceiptRow(r: Receipt): string {
  if Dispatches(r) then "dispatch" else "refuse"
}

function ObjectiveRow(delivered: seq<string>, required: seq<string>, term: Terminal): string {
  if ObjectiveComplete(delivered, required, term) then "complete" else "incomplete"
}

function RRow(nonAdmissionDelivered: bool, followUpLinked: bool): string {
  if ReformulationEpisodes(nonAdmissionDelivered, followUpLinked) == 1 then "1" else "0"
}

method Main() {
  var sameInv := Invocation("ace02c2-tc-1", "sd-cli", "pd-cli", 7);

  // P01 — authorized typed subject on the safe-only rule path.
  print "P01|v1=", V1Row(SnapshotSafeOnly(), TypedCli(), false, true, CliEvidence()),
        "|dispatch=", ReceiptRow(Receipt(Allow, sameInv, sameInv, true, true, false, false)),
        "\n";

  // N04-Q1 — mode ALL bypass attempts with a non-token-faithful subject (Q1),
  // and the explicit hard-deny precedence.
  print "N04Q1|lossy=", V1Row(SnapshotAll(), TypedLossyDisplay(), false, false, CliEvidence()),
        "|deny=", V1Row(SnapshotAll(), TypedLossyDisplay(), true, false, CliEvidence()), "\n";

  // Q3 — causal receiving/at-most-once.
  print "Q3|same=", ReceiptRow(Receipt(Allow, sameInv, sameInv, true, true, false, false)),
        "|duplicate=", ReceiptRow(Receipt(Allow, sameInv, sameInv, true, true, true, false)),
        "|prepareFail=", ReceiptRow(Receipt(Allow, sameInv, sameInv, true, false, false, false)),
        "|ask=", ReceiptRow(Receipt(Ask, sameInv, sameInv, true, true, false, false)), "\n";

  // F01 — objective completion and causal R.
  print "F01|complete=",
        ObjectiveRow(["cli-inventory-alpha.txt"], ["cli-inventory-alpha.txt"], Exited(0)),
        "|noFacts=", ObjectiveRow([], ["cli-inventory-alpha.txt"], Exited(0)),
        "|Rcausal=", RRow(true, true),
        "|Runcausal=", RRow(true, false), "\n";

  // P04 — batch member/evidence binding.
  var members: seq<Subject> := [TypedCli(), TypedTwoTokens()];
  var slices: seq<seq<EvidenceEntry>> := [CliEvidence(), TwoTokenEvidence()];
  print "P04|all=", if BatchAuthorized(members, slices, [true, true]) then "true" else "false",
        "|partial=", if BatchAuthorized(members, slices, [true, false]) then "true" else "false",
        "\n";
}

