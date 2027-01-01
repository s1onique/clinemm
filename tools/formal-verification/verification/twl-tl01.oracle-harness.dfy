// ACT-CLINEMM-TWL-TL01 — EXECUTABLE ORACLE HARNESS for the bounded model
// twl-tl01.terminal-liveness-and-qualification-admission.dfy.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
//
// It ENUMERATES the complete closed domain (2 x 2 x 2 x 2 x 9 x 2 = 288 rows)
// and prints ONE keyed line per row. Every line is computed by the VERIFIED
// model function Decide/ProducerAvailable/...; NO expected result is hardcoded
// here. Row labels and the 288-row denominator are derived from actual
// execution, and the independent comparator re-derives them from the output.
//
// Compile: dafny build --target:js twl-tl01.oracle-harness.dfy
// Run:     node twl-tl01.oracle-harness.js
include "twl-tl01.terminal-liveness-and-qualification-admission.dfy"

function BoolTag(b: bool): string { if b then "true" else "false" }
function ReqTag(r: Requirement): string {
  match r
  case Required => "required"
  case NotRequired => "not_required"
}
function ObservTag(o: Observ): string {
  match o
  case OPass => "pass"
  case OFail => "fail"
  case OPending => "pending"
  case OUnavailable => "unavailable"
  case ONoObservation => "none"
  case OAttested => "attested"
  case OStale => "stale"
  case OWrongSubject => "wrong_subject"
  case OUntrusted => "untrusted"
}
function DecisionTag(d: Decision): string {
  match d
  case Incumbent => "incumbent"
  case Continue(_) => "continue"
  case Terminate(_) => "terminate"
}
function DecisionReason(d: Decision): string {
  match d
  case Incumbent => ""
  case Continue(r) => r
  case Terminate(r) => r
}
function RowKey(w: World): string {
  "hold=" + BoolTag(w.holdMarker) +
  ";req=" + ReqTag(w.requirement) +
  ";exec=" + BoolTag(w.executorRegistered) +
  ";route=" + BoolTag(w.route) +
  ";obs=" + ObservTag(w.observ) +
  ";unk=" + BoolTag(w.recoveryUnknown)
}

method Main() {
  var bools: seq<bool> := [false, true];
  var reqs: seq<Requirement> := [Required, NotRequired];
  var obss: seq<Observ> := [
    OPass, OFail, OPending, OUnavailable, ONoObservation,
    OAttested, OStale, OWrongSubject, OUntrusted
  ];
  var count := 0;
  print "TL01_ROWS_BEGIN\n";
  for i := 0 to |bools| {
    for j := 0 to |reqs| {
      for k := 0 to |bools| {
        for l := 0 to |bools| {
          for m := 0 to |obss| {
            for n := 0 to |bools| {
              var w := World(bools[i], reqs[j], bools[k], bools[l], obss[m], bools[n]);
              var d := Decide(w);
              print "TL01|", RowKey(w),
                "|decision=", DecisionTag(d),
                "|reason=", DecisionReason(d),
                "|producer=", BoolTag(ProducerAvailable(w)),
                "|pending=", BoolTag(PendingObserved(w)),
                "|repair=", BoolTag(RepairAvailable(w)),
                "|wellformed=", BoolTag(WellFormed(w)),
                "|deadend=", BoolTag(IsKnownDeadEnd(w)), "\n";
              count := count + 1;
            }
          }
        }
      }
    }
  }
  print "TL01_TOTAL=", count, "\n";
  print "TL01_ROWS_END\n";
  AdmissionRows();
}

// ---------------------------------------------------------------------------
// C2 — the FRESH-vs-RESTORE admission domain (2 x 2 x 2 x 2 x 2 x 2 = 64 rows)
// ---------------------------------------------------------------------------

function OccTag(o: Occurrence): string {
  match o
  case Fresh => "fresh"
  case Restore => "restore"
}
function AdmissionTag(a: Admission): string {
  match a
  case Admitted => "admitted"
  case RefusedFreshUnroutable => "refused_fresh_unroutable"
}
function StageTag(s: AdmissionStage): string {
  match s
  case RefusedBeforeDispatch => "refused_before_dispatch"
  case Dispatched => "dispatched"
}
function AdmissionRowKey(o: Occurrence, r: Requirement, f: RouteFacts): string {
  "occ=" + OccTag(o) +
  ";req=" + ReqTag(r) +
  ";exec=" + BoolTag(f.executorPresent) +
  ";ws=" + BoolTag(f.workspaceAuthorized) +
  ";demo=" + BoolTag(f.demonstrationAuthorized) +
  ";local=" + BoolTag(f.localContractAuthorized) +
  ";retexec=" + BoolTag(f.executorRetained) +
  ";retws=" + BoolTag(f.workspaceRetained)
}
function AdmissionReason(o: Occurrence, r: Requirement, f: RouteFacts): string {
  if Admit(o, r, f) == RefusedFreshUnroutable then FreshUnroutableReason else ""
}

// ACT-CLINEMM-TWL-TL01-C5-R2 (W1) — THE DOMAIN NOW CARRIES THE INHERITED FACTS.
//
// The historical realization of every one of the 64 C2 keys is preserved as a
// LINEAGE sub-domain: a FRESH occurrence has no prior registration, and the
// lawful first occurrence of a RESTORED session registered BOTH an executor and
// a workspace root, so `retexec=true;retws=true`. The additional pre-declared
// effective-state cases are the RESTORED occurrence with nothing inherited
// (cold restore) and with a retained executor but NO retained workspace
// authorization. `retexec=false;retws=true` is structurally unreachable
// (RouteFactsWellFormed / session-host.ts:5704-5708).
method AdmissionRows() {
  var bools: seq<bool> := [false, true];
  var occs: seq<Occurrence> := [Fresh, Restore];
  var reqs: seq<Requirement> := [Required, NotRequired];
  var count := 0;
  print "TL01C2_ROWS_BEGIN\n";
  for a := 0 to |occs| {
    for b := 0 to |reqs| {
      for c := 0 to |bools| {
        for d := 0 to |bools| {
          for e := 0 to |bools| {
            for g := 0 to |bools| {
              for rx := 0 to |bools| {
                for rw := 0 to |bools| {
                  var f := RouteFacts(bools[c], bools[d], bools[e], bools[g], bools[rx], bools[rw]);
                  if AdmissionDomainWellFormed(occs[a], reqs[b], f) {
                    var adm := Admit(occs[a], reqs[b], f);
                    print "TL01C2|", AdmissionRowKey(occs[a], reqs[b], f),
                      "|route=", BoolTag(RouteEstablishable(reqs[b], f)),
                      "|admission=", AdmissionTag(adm),
                      "|stage=", StageTag(StageAfter(occs[a], reqs[b], f)),
                      "|reason=", AdmissionReason(occs[a], reqs[b], f),
                      "|requirement_after=", ReqTag(RequirementAfter(reqs[b], adm)), "\n";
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
  print "TL01C2_TOTAL=", count, "\n";
  print "TL01C2_ROWS_END\n";
}
