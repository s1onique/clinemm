// ACT-CLINEMM-TWL-TAC-01-C4 (c4-dafny) — EXECUTABLE HARNESS for the bounded
// F01-F07 model. It exercises the VERIFIED model functions and prints one
// deterministic row per property. It proves nothing itself.
//
// Run: dafny run twl-tac01.harness.dfy   (dafny 4.11.0)

include "twl-tac01.task-applicability-and-conversational-completion.dfy"

module TwlTac01Harness {
  import opened TwlTac01TaskApplicabilityAndCompletion

  function ShowKind(k: Applicability): string {
    match k
    case UNESTABLISHED => "UNESTABLISHED"
    case ANSWER_ONLY => "ANSWER_ONLY"
    case READ_ONLY => "READ_ONLY"
    case ENGINEERING => "ENGINEERING"
  }

  function ShowSource(s: ScopeSource): string {
    match s
    case NoSource => "none"
    case OperatorScope => "operator"
    case HostAuthorization => "host"
  }

  function ShowScope(s: Scope): string {
    ShowKind(s.kind) + "/" + ShowSource(s.source)
  }

  function ShowBool(b: bool): string {
    if b then "true" else "false"
  }

  function ShowCause(c: Cause): string {
    match c
    case OperatorInterruption => "operator_interruption"
    case StagnationExhausted => "stagnation_exhausted"
    case CompletionHoldDeadEnd => "completion_hold_dead_end"
    case CauseUnavailable => "unavailable"
  }

  function ShowPub(p: Publication): string {
    match p
    case NotPublished => "not_published"
    case Published(ts, d) => "published"
  }

  method Main() {
    // ---------------------------------------------------------------- F01
    print "F01|operator_engineering|" + ShowScope(ResolveScope(HasChoice(ENGINEERING), false, true)) + "\n";
    print "F01|ledger_carrier_not_authority|" + ShowScope(ResolveScope(NoChoice, false, true)) + "\n";
    print "F01|operator_answer_only|" + ShowScope(ResolveScope(HasChoice(ANSWER_ONLY), true, true)) + "\n";
    print "F01|host_engineering|" + ShowScope(ResolveScope(NoChoice, true, true)) + "\n";
    print "F01|unestablished|" + ShowScope(ResolveScope(NoChoice, false, false)) + "\n";
    var eng := ResolveScope(HasChoice(ENGINEERING), false, true);
    print "F01|singular_plural_agree|" + ShowBool(SingularCommits(eng) == PluralCommits(eng)) + "\n";
    var b0: map<nat, Binding> := map[7 := Binding(1, ENGINEERING)];
    print "F01|foreign_owner_release_preserves|" + ShowBool(7 in Release(b0, 7, 2)) + "\n";
    print "F01|owned_release_removes|" + ShowBool(!(7 in Release(b0, 7, 1))) + "\n";
    print "F01|grant_no_transfer|" + ShowScope(Consume(HasGrant(Grant(3, ENGINEERING)), 4)) + "\n";
    print "F01|restore_conserves|" + ShowScope(ScopeForOccurrence(Recorded(Scope(ENGINEERING, HostAuthorization)), HasChoice(ANSWER_ONLY), true, true)) + "\n";
    print "F01|fresh_resolves|" + ShowScope(ScopeForOccurrence(NoRecord, HasChoice(ANSWER_ONLY), true, true)) + "\n";

    // ---------------------------------------------------------------- F02
    print "F02|required_by_answer_only_empty|" + ShowBool(RequiredBy(Scope(ANSWER_ONLY, OperatorScope)) == {}) + "\n";
    print "F02|mandate_conserved|" + ShowBool(ExecutableVerification in ObligationUnion({ExecutableVerification}, RequiredBy(Scope(ANSWER_ONLY, OperatorScope)))) + "\n";

    // ---------------------------------------------------------------- F03
    print "F03|accepted_admissible|" + ShowBool(AdmissibleAnswer(Candidate(true, true, 5, 9, true, true), 5, 9)) + "\n";
    print "F03|unaccepted_inadmissible|" + ShowBool(!AdmissibleAnswer(Candidate(false, true, 5, 9, true, true), 5, 9)) + "\n";
    print "F03|foreign_owner_inadmissible|" + ShowBool(!AdmissibleAnswer(Candidate(true, true, 6, 9, true, true), 5, 9)) + "\n";
    print "F03|unsettled_no_publication|" + ShowPub(Publish(LedgerState(true, [Item(SemanticAttestation, Pending)], NotPublished))) + "\n";
    print "F03|settled_publication|" + ShowPub(Publish(LedgerState(true, [Item(SemanticAttestation, Attested)], NotPublished))) + "\n";

    // ---------------------------------------------------------------- F04
    print "F04|accepted_discharges_semantic|" + ShowBool(Discharges(AcceptedAnswer(5, 9), Item(SemanticAttestation, Pending), true)) + "\n";
    print "F04|transcript_never_discharges|" + ShowBool(!Discharges(Transcript, Item(ExecutableVerification, Pending), true)) + "\n";
    print "F04|answer_not_executable|" + ShowBool(!Discharges(AcceptedAnswer(5, 9), Item(ExecutableVerification, Pending), true)) + "\n";
    print "F04|unresolved_child_blocks|" + ShowBool(!CanSettleNode(Node([Item(SemanticAttestation, Pending)], false))) + "\n";

    // ---------------------------------------------------------------- F05
    print "F05|applied_dead_end|" + ShowCause(Classify(Applied(2, 5, 6))) + "\n";
    print "F05|requested_only|" + ShowCause(Classify(RequestedOnly)) + "\n";
    print "F05|operator_interruption|" + ShowCause(Classify(Applied(1, 5, 6))) + "\n";
    print "F05|stagnation|" + ShowCause(Classify(Applied(2, 3, 4))) + "\n";
    print "F05|prior_preserved|" + ShowCause(ProjectCause(OperatorInterruption, RequestedOnly)) + "\n";
    print "F05|applied_overrides|" + ShowCause(ProjectCause(OperatorInterruption, Applied(2, 5, 6))) + "\n";

    // ---------------------------------------------------------------- F06
    print "F06|stop_no_success|" + ShowPub(PublishWith(LedgerState(true, [Item(SemanticAttestation, Attested)], NotPublished), Stopped(CompletionHoldDeadEnd))) + "\n";
    print "F06|failure_no_success|" + ShowPub(PublishWith(LedgerState(true, [Item(SemanticAttestation, Attested)], NotPublished), Failed)) + "\n";
    print "F06|success_publishes|" + ShowPub(PublishWith(LedgerState(true, [Item(SemanticAttestation, Attested)], NotPublished), Success)) + "\n";

    // ---------------------------------------------------------------- F07
    var w := World(HasChoice(ENGINEERING), false, true, TelemetryOff);
    print "F07|telemetry_scope_invariant|" + ShowBool(WScope(w.(telemetry := TelemetryThrows)) == WScope(w)) + "\n";
    var c := Candidate(true, true, 5, 9, true, true);
    print "F07|telemetry_settlement_invariant|" + ShowBool(WSettles(w.(telemetry := TelemetryUnavailable), c, 5, 9) == WSettles(w, c, 5, 9)) + "\n";
  }
}
