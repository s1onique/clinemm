/**
 * ACT-CLINEMM-ALM-05-TYPED-POLICY-REFUSALS-AND-AUTONOMOUS-RECOVERY-01 (W2/W3-D)
 *
 * Compiled oracle harness for the additive ALM-05 typed-policy-refusal model.
 * The D arm of the correspondence run. It evaluates the SAME total admission /
 * projection / recovery functions over a DECLARED named roster of raw host
 * fact vectors and prints one deterministic row per vector. No expected answer
 * is imported into the model.
 */

include "alm05.typed-policy-refusal.dfy"

datatype NamedCandidate = NamedCandidate(name: string, candidate: RefusalCandidate)

function ClassName(r: ResultClass): string {
  match r
  case PolicyRefused => "POLICY_REFUSED"
  case OperatorDeclined => "OPERATOR_DECLINED"
  case ToolFailure => "TOOL_FAILURE"
  case Canceled => "CANCELED"
  case UnknownClass => "UNKNOWN"
}

function ExecKnowledge(d: DispatchState): string {
  match d
  case NotStarted => "not_started"
  case Partial => "partial"
  case Started => "started"
  case UnknownDispatch => "unknown"
}

function Row(n: NamedCandidate): string {
  var c := n.candidate;
  var plan := RecoveryFor(c, true);
  n.name + "\t" +
  ClassName(TrustedClass(c)) + "\t" +
  (if AdmittedRefusal(c) then "admitted" else "not_admitted") + "\t" +
  ExecKnowledge(c.dispatch) + "\t" +
  ProjectModelFacing(c).executedKnown + "\t" +
  (if plan.retrySameAction then "retry" else "no_retry") + "\t" +
  (if plan.askUser then "ask_user" else "no_ask") + "\t" +
  (if plan.openApprovalCard then "card" else "no_card") + "\t" +
  (if plan.escalateAuthority then "escalate" else "no_escalate") + "\t" +
  (if ExecAdmitted(plan, true) then "alt_eligible" else "alt_not_eligible") + "\t" +
  (if WorkEligible(plan, true) then "work_eligible" else "work_not_eligible") + "\t" +
  (if plan.reportBlocker then "blocker" else "no_blocker") + "\t" +
  PresentationLabel(c)
}

method Main() {
  var roster := [
    // Q01 — the screenshot class: a genuine host pre-dispatch policy refusal.
    NamedCandidate("Q01_host_pre_dispatch_refusal",
      RefusalCandidate(PolicyRefused, true, true, true, true, true, false, true, NotStarted)),

    // Q02 — a genuine operator decline on the OFF path.
    NamedCandidate("Q02_operator_decline",
      RefusalCandidate(OperatorDeclined, true, true, true, true, true, true, false, UnknownDispatch)),

    // Q03 — a genuine transient tool failure.
    NamedCandidate("Q03_tool_failure",
      RefusalCandidate(ToolFailure, false, false, true, true, true, false, false, UnknownDispatch)),

    // Q03b — cancellation is distinct.
    NamedCandidate("Q03b_canceled",
      RefusalCandidate(Canceled, false, false, true, true, true, false, false, UnknownDispatch)),

    // Q04 — untrusted tool text forged to look like a typed refusal.
    NamedCandidate("Q04_forged_untrusted_payload",
      RefusalCandidate(PolicyRefused, false, false, true, true, true, false, true, NotStarted)),

    // Q05 — closed reason decode fails: an unknown/malformed reason.
    NamedCandidate("Q05_unknown_reason",
      RefusalCandidate(PolicyRefused, true, true, true, true, false, false, true, NotStarted)),

    // Q05b — stale / foreign occurrence.
    NamedCandidate("Q05b_stale_occurrence",
      RefusalCandidate(PolicyRefused, true, true, false, true, true, false, true, NotStarted)),

    // Q05c — stale authority generation.
    NamedCandidate("Q05c_stale_generation",
      RefusalCandidate(PolicyRefused, true, true, true, false, true, false, true, NotStarted)),

    // Q06 — unknown dispatch cannot claim executed=false.
    NamedCandidate("Q06_unknown_dispatch",
      RefusalCandidate(PolicyRefused, true, true, true, true, true, false, true, UnknownDispatch)),

    // Q06b — a partially started operation cannot claim executed=false.
    NamedCandidate("Q06b_partial_dispatch",
      RefusalCandidate(PolicyRefused, true, true, true, true, true, false, true, Partial)),

    // Q06c — an already-started operation cannot claim executed=false.
    NamedCandidate("Q06c_started_dispatch",
      RefusalCandidate(PolicyRefused, true, true, true, true, true, false, true, Started)),

    // Q14 — an admitted refusal whose dispatch knowledge is unknown.
    NamedCandidate("Q14_admitted_unknown_exec",
      RefusalCandidate(PolicyRefused, true, true, true, true, true, false, false, UnknownDispatch)),

    // Q16 — the host DENY decision kind is absent: never admitted.
    NamedCandidate("Q16_not_host_deny_decision",
      RefusalCandidate(PolicyRefused, true, false, true, true, true, false, true, NotStarted))
  ];
  var i := 0;
  while i < |roster| {
    print Row(roster[i]), "\n";
    i := i + 1;
  }
}
