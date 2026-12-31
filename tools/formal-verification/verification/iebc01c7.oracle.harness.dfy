/*
 * ACT-CLINEMM-IEBC-01-C7 (W2/X) — INPUT-DRIVEN COMPILED ORACLE HARNESS.
 *
 * This file INCLUDES the corrected canonical C7 successor model verbatim (one
 * maintained model, no duplicate proof family) and adds ONLY a compilable
 * entrypoint that EVALUATES the model's decision functions on the NORMALIZED
 * INPUT handed to it on argv by a FROZEN EXTERNAL CASE ROSTER
 * (tools/formal-verification/verification/iebc01c7.x.roster.json).
 *
 * There is NO hard-coded case list here: every case's normalized pre-decision
 * input comes from the roster, and the oracle prints ONLY the decision that the
 * compiled model computes from that input.
 *
 * The decisions printed here are the oracle side of the X correspondence. They
 * are produced by the COMPILED model computation - never by a hand-authored
 * golden, never by a handwritten TypeScript mirror of the model, and never by
 * the production producer describing itself.
 *
 * ABSTRACTION BOUNDARY: as in the model, serialized size is an integer cost and
 * durable measurement is an integer bound to (identity, revision). Nothing here
 * claims to prove JSON/ZIP/filesystem internals.
 *
 * ARGV PROTOCOL (args[1..]; args[0] is the compiled program path):
 *   F01  <token>                                  token = ABSENT | <raw digits>
 *   F04V <qid> <idxRev> <idxBytes> <measured0|1> <pid> <rev> <bytes> <present0|1>
 *   F04E <count> <aggregate> <invKnown0|1> <evictOk0|1> <n>
 *        <q0> <ir0> <ib0> <m0> <q1> <ir1> <ib1> <m1>
 *        <p0> <r0> <b0> <pr0> <p1> <r1> <b1> <pr1>
 *   F05  <captured CAPTURED|LEGACY_UNKNOWN> <capturedMib> <currentMib>
 *   F05R <captured CAPTURED|LEGACY_UNKNOWN> <capturedMib> <currentMib> <bytes> <hash>
 *   F06B <mib>
 *   F06  <bound> <complete0|1> <n> <manifestBytes> <m0> <m1>
 */

include "iebc01c6.exact-subject.model.dfy"

module IEBC01C7Oracle {

  import opened IEBC01C6
  import opened IEBC01C3

  /** Digits of a non-negative decimal token, else a sentinel -1. */
  function IsDigits(s: seq<char>): bool {
    forall i :: 0 <= i < |s| ==> '0' <= s[i] <= '9'
  }

  function Pow10(n: int): int {
    if n <= 0 then 1 else 10 * Pow10(n - 1)
  }

  function DigitsValue(s: seq<char>): int {
    if |s| == 0 then 0
    else (s[0] as int - '0' as int) * Pow10(|s| - 1) + DigitsValue(s[1..])
  }

  /** Total parser: every roster numeric token is a non-negative decimal. */
  function ParseOrNeg(s: seq<char>): int {
    if |s| > 0 && IsDigits(s) then DigitsValue(s) else -1
  }

  function ClassTag(c: Classification): string {
    match c
    case AbsentDefault8 => "ABSENT_DEFAULT_8"
    case InvalidDefaultEight(_) => "INVALID_DEFAULT_8"
    case ExplicitOperatorEnvironment => "OPERATOR_ENVIRONMENT"
  }

  function ProvenanceTag(p: Provenance): string {
    match p
    case CapturedMib(_) => "CAPTURED"
    case LegacyUnknown => "LEGACY_UNKNOWN"
  }

  // ---------------- F01: policy classification + derived budgets ----------------

  method EmitF01(a: seq<string>)
    requires |a| >= 1
  {
    var input := if a[0] == "ABSENT" then Absent else Present(a[0]);
    var mib := ResolvedMib(input);
    var pol := PolicyForMib(mib);
    print "class=", ClassTag(Classify(input)), "|mib=", mib,
      "|P=", pol.perIncidentBytes, "|A=", pol.aggregateRetainedBytes,
      "|E=", pol.exportMemberBytes, "|count=", pol.retainedCount, "\n";
  }

  // ---------------- F04: fresh identity/revision-bound measurement ----------

  method EmitF04V(a: seq<string>)
    requires |a| >= 8
  {
    var qid := ParseOrNeg(a[0]);
    var idxRev := ParseOrNeg(a[1]);
    var idxBytes := ParseOrNeg(a[2]);
    var pid := ParseOrNeg(a[4]);
    var rev := ParseOrNeg(a[5]);
    var bytes := ParseOrNeg(a[6]);
    if qid < 0 || idxRev < 0 || idxBytes < 0 || pid < 0 || rev < 0 || bytes < 0 {
      print "BAD_ARG\n";
    } else {
      var e := QuotaEntry(qid, idxRev, idxBytes, if a[3] == "1" then Measured else Unmeasured);
      var p := PrimaryDoc(pid, rev, bytes, a[7] == "1");
      match Verify(e, p)
      case Verified(b) => print "verdict=VERIFIED|bytes=", b, "\n";
      case Unverifiable => print "verdict=UNVERIFIABLE\n";
    }
  }

  method EmitF04E(a: seq<string>)
    requires |a| >= 21
  {
    var count := ParseOrNeg(a[0]);
    var aggregate := ParseOrNeg(a[1]);
    var n := ParseOrNeg(a[4]);
    var q0 := ParseOrNeg(a[5]);
    var ir0 := ParseOrNeg(a[6]);
    var ib0 := ParseOrNeg(a[7]);
    var q1 := ParseOrNeg(a[9]);
    var ir1 := ParseOrNeg(a[10]);
    var ib1 := ParseOrNeg(a[11]);
    var p0 := ParseOrNeg(a[13]);
    var r0 := ParseOrNeg(a[14]);
    var b0 := ParseOrNeg(a[15]);
    var p1 := ParseOrNeg(a[17]);
    var r1 := ParseOrNeg(a[18]);
    var b1 := ParseOrNeg(a[19]);
    if count < 0 || aggregate < 0 || n < 0 || n > 2 ||
      q0 < 0 || ir0 < 0 || ib0 < 0 || q1 < 0 || ir1 < 0 || ib1 < 0 ||
      p0 < 0 || r0 < 0 || b0 < 0 || p1 < 0 || r1 < 0 || b1 < 0 {
      print "BAD_ARG\n";
    } else {
      var e0 := QuotaEntry(q0, ir0, ib0, if a[8] == "1" then Measured else Unmeasured);
      var e1 := QuotaEntry(q1, ir1, ib1, if a[12] == "1" then Measured else Unmeasured);
      var d0 := PrimaryDoc(p0, r0, b0, a[16] == "1");
      var d1 := PrimaryDoc(p1, r1, b1, a[20] == "1");
      var es := if n == 0 then [] else if n == 1 then [e0] else [e0, e1];
      var ps := if n == 0 then [] else if n == 1 then [d0] else [d0, d1];
      var s := StoreState(es, ps, a[2] == "1", a[3] == "1");
      print "inventoryKnown=", s.inventoryKnown, "|evictionSucceeded=", s.evictionSucceeded,
        "|entries=", |s.entries|, "|verifiedSum=", VerifiedSum(s.entries, s.primaries, 0),
        "|exact=", ReceiptExact(s, count, aggregate), "\n";
    }
  }

  // ---------------- F05: captured HISTORY tag vs CURRENT export authority ----

  method EmitF05(a: seq<string>)
    requires |a| >= 3
  {
    var capturedMib := ParseOrNeg(a[1]);
    var currentMib := ParseOrNeg(a[2]);
    if capturedMib < 0 || currentMib < 0 {
      print "BAD_ARG\n";
    } else {
      var p := if a[0] == "LEGACY_UNKNOWN" then LegacyUnknown else CapturedMib(capturedMib);
      var auth := AuthorityFor(p, currentMib);
      print "captured=", ProvenanceTag(auth.capturedTag),
        "|currentBound=", auth.currentBound, "\n";
    }
  }

  method EmitF05R(a: seq<string>)
    requires |a| >= 5
  {
    var capturedMib := ParseOrNeg(a[1]);
    var currentMib := ParseOrNeg(a[2]);
    var bytes := ParseOrNeg(a[3]);
    var hash := ParseOrNeg(a[4]);
    if capturedMib < 0 || currentMib < 0 || bytes < 0 || hash < 0 {
      print "BAD_ARG\n";
    } else {
      var p := if a[0] == "LEGACY_UNKNOWN" then LegacyUnknown else CapturedMib(capturedMib);
      var s := SealedOriginal(p, bytes, hash);
      var r := ReconcileIndex(s, currentMib);
      print "mibTag=", ProvenanceTag(r.mib), "|bytes=", r.bytes, "|hash=", r.hash,
        "|unchanged=", r == s, "\n";
    }
  }

  // ---------------- F06: export admission over the REAL member set -----------

  method EmitF06B(a: seq<string>)
    requires |a| >= 1
  {
    var mib := ParseOrNeg(a[0]);
    if mib < 0 {
      print "BAD_ARG\n";
    } else {
      print "E=", ExportBoundFor(mib), "\n";
    }
  }

  method EmitF06(a: seq<string>)
    requires |a| >= 6
  {
    var bound := ParseOrNeg(a[0]);
    var n := ParseOrNeg(a[2]);
    var manifestBytes := ParseOrNeg(a[3]);
    var m0 := ParseOrNeg(a[4]);
    var m1 := ParseOrNeg(a[5]);
    if bound < 0 || n < 0 || n > 2 || manifestBytes < 0 || m0 < 0 || m1 < 0 {
      print "BAD_ARG\n";
    } else {
      var members := if n == 0 then [] else if n == 1 then [m0] else [m0, m1];
      var state := if a[1] == "1" then ArchiveComplete(members, manifestBytes) else ArchiveIncomplete;
      match ExportC6Decide(state, bound)
      case C6ExportAccepted(t) => print "accepted=true|totalBytes=", t, "\n";
      case C6ExportRefused(r, t) => print "accepted=false|reason=", r, "|totalBytes=", t, "\n";
    }
  }

  /** argv-driven entrypoint: args[0] is the compiled program path. */
  method Main(args: seq<string>)
  {
    print "IEBC01C7_ORACLE_V1\n";
    if |args| < 3 {
      print "BAD_ARG\n";
      return;
    }
    var kind := args[1];
    var rest := args[2..];
    if kind == "F01" && |rest| >= 1 {
      EmitF01(rest);
    } else if kind == "F04V" && |rest| >= 8 {
      EmitF04V(rest);
    } else if kind == "F04E" && |rest| >= 21 {
      EmitF04E(rest);
    } else if kind == "F05" && |rest| >= 3 {
      EmitF05(rest);
    } else if kind == "F05R" && |rest| >= 5 {
      EmitF05R(rest);
    } else if kind == "F06B" && |rest| >= 1 {
      EmitF06B(rest);
    } else if kind == "F06" && |rest| >= 6 {
      EmitF06(rest);
    } else {
      print "BAD_ARG\n";
    }
  }
}
