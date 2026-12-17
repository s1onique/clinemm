// VTK-06 C2 — EXECUTION HARNESS over the GENERATED local receipt consumption
// decision core. It proves nothing: it includes kernel.dfy and ENUMERATES the
// two frozen finite domains (receipt gate 16384 = 2^14; observed subject 64).
include "kernel.dfy"

function GateName(d: TWLLocalReceiptGateDecision): string {
  match d
  case assurance_downgrade_refused(x) => "assurance_downgrade_refused:" + x
  case receipt_capability_unverified => "receipt_capability_unverified"
  case receipt_scheme_unverified(x) => "receipt_scheme_unverified:" + x
  case receipt_producer_unverified(x) => "receipt_producer_unverified:" + x
  case task_mismatch(x) => "task_mismatch:" + x
  case session_mismatch(x) => "session_mismatch:" + x
  case workspace_mismatch(x) => "workspace_mismatch:" + x
  case check_mismatch(x) => "check_mismatch:" + x
  case definition_mismatch => "definition_mismatch"
  case outcome_not_pass(r, x) => "outcome_not_pass:" + r + ":" + x
  case stale_source => "stale_source"
  case observe => "observe"
}

function ObsName(d: TWLLocalObservedSubjectDecision): string {
  match d
  case source_unavailable => "source_unavailable"
  case unsupported_index_state(x) => "unsupported_index_state:" + x
  case relevant_source_unreadable => "relevant_source_unreadable"
  case relevant_source_unsupported => "relevant_source_unsupported"
  case stale_source(x) => "stale_source:" + x
  case accepted => "accepted"
}

method Main() {
  var bs := [false, true];
  var rs := ["outcome_not_pass", "oracle_not_authorized"];
  var hs := ["head-1", "head-2"];
  print "#RECEIPT_GATE\n";
  for a := 0 to 2 {
   for b := 0 to 2 {
    for c := 0 to 2 {
     for d := 0 to 2 {
      for e := 0 to 2 {
       for f := 0 to 2 {
        for g := 0 to 2 {
         for h := 0 to 2 {
          for i := 0 to 2 {
           for j := 0 to 2 {
            for k := 0 to 2 {
             for l := 0 to 2 {
              for m := 0 to 2 {
               for n := 0 to 2 {
                var facts := TWLLocalReceiptGateFacts(
                  if bs[a] then "LOCAL_ENGINEERING_CHECK" else "ISOLATED_COMMITTED_SUBJECT",
                  bs[b],
                  if bs[c] then "SCHEME_OK" else "SCHEME_BAD", "SCHEME_OK",
                  if bs[d] then "PRODUCER_OK" else "PRODUCER_BAD", "PRODUCER_OK",
                  if bs[e] then "TASK_OK" else "TASK_BAD", "TASK_OK",
                  if bs[f] then "SESSION_OK" else "SESSION_BAD", "SESSION_OK",
                  if bs[g] then "WS_OK" else "WS_BAD", "WS_OK",
                  if bs[h] then "CHECK_OK" else "CHECK_BAD", "CHECK_OK",
                  if bs[i] then "DIGEST_OK" else "DIGEST_BAD", "DIGEST_OK",
                  bs[j],
                  if bs[k] then "pass" else "fail",
                  rs[l], bs[m], bs[n]);
                print bs[a], ",", bs[b], ",", bs[c], ",", bs[d], ",", bs[e], ",", bs[f], ",", bs[g], ",", bs[h], ",", bs[i], ",", bs[j], ",", bs[k], ",", rs[l], ",", bs[m], ",", bs[n], "|", GateName(classifyLocalReceiptGate(facts)), "\n";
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
    }
   }
  }
  print "#OBSERVED_SUBJECT\n";
  for a := 0 to 2 {
   for b := 0 to 2 {
    for c := 0 to 2 {
     for d := 0 to 2 {
      for e := 0 to 2 {
       for f := 0 to 2 {
        var ofacts := TWLLocalObservedSubjectFacts(
          bs[a], bs[b], if bs[b] then "assume_unchanged" else "", bs[c], bs[d],
          if bs[e] then "sha256:aaa" else "sha256:bbb", "sha256:aaa", hs[f]);
        print bs[a], ",", bs[b], ",", bs[c], ",", bs[d], ",", bs[e], ",", hs[f], "|", ObsName(classifyObservedLocalSubject(ofacts)), "\n";
       }
      }
     }
    }
   }
  }
}
