// ACT-CLINEMM-VTK-CFP-05 — EXECUTABLE BOUNDED-SELECTION HARNESS.
//
// This file PROVES NOTHING beyond verification of its own totality. It EXECUTES
// the verified kernel's own selector functions (`SelectK`, `OmittedK`,
// `EligibleOutcomes`, `SelectedOf`) over concrete bounded sequences so the
// emitted rows are PRODUCED values, not equalities assigned by a test.
//
// Translation route (verification ENABLED, no --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/cfp05.selection-harness.dfy \
//     -o <clean-disposable-dir>/cfp05witness
//   bun <clean-disposable-dir>/cfp05witness.js
//
// `Main` asserts NOTHING; the runner compares the emitted rows against frozen
// expected rows and checks a deliberately wrong expectation control.
include "cfp02.compaction-fact-conservation.dfy"

function HId(i: nat): string {
  if i == 0 then "call_cfp05_01"
  else if i == 1 then "call_cfp05_02"
  else if i == 2 then "call_cfp05_03"
  else if i == 3 then "call_cfp05_04"
  else if i == 4 then "call_cfp05_05"
  else if i == 5 then "call_cfp05_06"
  else if i == 6 then "call_cfp05_07"
  else if i == 7 then "call_cfp05_08"
  else if i == 8 then "call_cfp05_09"
  else if i == 9 then "call_cfp05_10"
  else if i == 10 then "call_cfp05_11"
  else if i == 11 then "call_cfp05_12"
  else "call_cfp05_13"
}

function HKey(i: nat): FactKey {
  FactKey(EvidenceAndVerification, "cfp05-harness", HId(i))
}

function HKeys(n: nat): seq<FactKey>
  decreases n
{
  if n == 0 then [] else HKeys(n - 1) + [HKey(n - 1)]
}

lemma HKeysLength(n: nat)
  ensures |HKeys(n)| == n
  decreases n
{
  if n > 0 { HKeysLength(n - 1); }
}

function ContainsKey(es: seq<FactKey>, x: FactKey): bool
  decreases |es|
{
  if |es| == 0 then false
  else if es[0] == x then true
  else ContainsKey(es[1..], x)
}

// Executable analogue of `AvailableFor` over finite sequences.
function AllAvailable(required: seq<FactKey>, selected: seq<FactKey>, tail: seq<FactKey>, fallback: seq<FactKey>): bool
  decreases |required|
{
  if |required| == 0 then
    true
  else
    (ContainsKey(selected, required[0]) || ContainsKey(tail, required[0]) || ContainsKey(fallback, required[0]))
      && AllAvailable(required[1..], selected, tail, fallback)
}

method Main() {
  HKeysLength(11);
  HKeysLength(12);
  HKeysLength(13);
  var es11 := HKeys(11);
  var es12 := HKeys(12);
  var es13 := HKeys(13);
  var sel11 := SelectK(es11, SelectionCap);
  var om11 := OmittedK(es11, SelectionCap);
  var sel12 := SelectK(es12, SelectionCap);
  var om12 := OmittedK(es12, SelectionCap);
  var sel13 := SelectK(es13, SelectionCap);
  var om13 := OmittedK(es13, SelectionCap);
  print "CAP|value=", SelectionCap, "\n";
  print "UNDER_K|eligible=", |es11|, "|selected=", |sel11|, "|omitted=", |om11|,
        "|exact=", sel11 == es11, "\n";
  print "AT_K|eligible=", |es12|, "|selected=", |sel12|, "|omitted=", |om12|,
        "|exact=", sel12 == es12, "\n";
  var omittedOldest := if |om13| == 1 && |es13| > 0 then om13[0] == es13[0] else false;
  var selectedNewest := if |sel13| >= 1 && |es13| >= 1 then ContainsKey(sel13, es13[|es13| - 1]) else false;
  print "OVER_K|eligible=", |es13|, "|selected=", |sel13|, "|omitted=", |om13|,
        "|omitted_oldest=", omittedOldest, "|selected_newest=", selectedNewest, "\n";

  // Replacement / sequential composition over the kernel's cap-2 fixture:
  var s0 := Cfp05InitialState();
  var s1 := ApplyEventState(s0, AppendTranscript(Cfp05MsgC()));
  var t1 := s1.transcript;
  var before := SelectedOf(s0, Cfp05Cap);
  var after := SelectK(EligibleOutcomes(t1, 5), Cfp05Cap);
  var omittedAfter := OmittedK(EligibleOutcomes(t1, 5), Cfp05Cap);
  var evicted := !ContainsKey(after, Cfp05KeyA) && ContainsKey(omittedAfter, Cfp05KeyA);
  print "REPLACE|before_selected=", |before|, "|after_selected=", |after|,
        "|evicted_oldest=", evicted, "|included_new=", ContainsKey(after, Cfp05KeyC),
        "|authority_same=", s1.authority == s0.authority,
        "|transcript_len=", |t1|, "\n";

  // Conditional required availability at K+1 (13 required records, 12 slots):
  var availNoFallback := AllAvailable(es13, sel13, [], []);
  var fallback := if |om13| >= 1 then [om13[0]] else [];
  var availWithFallback := AllAvailable(es13, sel13, [], fallback);
  print "AVAILABILITY|no_fallback=", availNoFallback,
        "|with_fallback=", availWithFallback, "\n";
}
