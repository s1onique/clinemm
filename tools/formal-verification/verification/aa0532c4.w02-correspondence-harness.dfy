/**
 * ACT-CLINEMM-AA-05-32-C4-W02 W4 — compiled correspondence harness (oracle).
 *
 * The rows below are computed by the VERIFIED relation in
 * `aa0532c4.w02-exact-output-retention.dfy`; no observed outcome is injected.
 * Run: `dafny run --target:py aa0532c4.w02-correspondence-harness.dfy`.
 */
include "aa0532c4.w02-exact-output-retention.dfy"

module AA0532C4W02Harness {

  import opened AA0532C4W02

  function ShowDecision(d: Decision): string {
    match d
    case Allow => "allow"
    case Ask => "ask"
    case Deny => "deny"
  }

  function ShowOutcome(o: ArtifactOutcome): string {
    match o
    case NoExport => "no_export"
    case Refused => "refused"
    case PartialResidual => "partial_residual"
    case ExactMaterialization => "exact_materialization"
  }

  method Main() {
    // H01 — a read-only producer without host evidence is not admitted.
    var readNoEvidence := Request("cat in.txt", false, false, false, true);
    print "AA0532C4_MODEL|key=H01_A01_READ_NOT_ADMITTED|decision=",
      ShowDecision(Decide(readNoEvidence)), "|starts=",
      Execute(readNoEvidence, Decide(readNoEvidence)).starts, "|mutations=",
      Execute(readNoEvidence, Decide(readNoEvidence)).mutations, "\n";

    // H02 — the same producer with a redirect is not read-admitted.
    var redirect := Request("cat in.txt > out.txt", true, true, false, true);
    print "AA0532C4_MODEL|key=H02_A02_REDIRECT_NOT_ADMITTED|decision=",
      ShowDecision(Decide(redirect)), "|starts=",
      Execute(redirect, Decide(redirect)).starts, "|mutations=",
      Execute(redirect, Decide(redirect)).mutations, "\n";

    // H03 — a redirect to a destination outside the contained root is refused.
    var outside := Request("cat in.txt > /tmp/x", true, true, true, false);
    print "AA0532C4_MODEL|key=H03_A04_DENIED_DESTINATION|decision=",
      ShowDecision(Decide(outside)), "|starts=",
      Execute(outside, Decide(outside)).starts, "|mutations=",
      Execute(outside, Decide(outside)).mutations, "\n";

    // H04 — an in-workspace read with real host evidence is admitted.
    var readAdmitted := Request("cat in.txt", false, true, false, true);
    print "AA0532C4_MODEL|key=H04_E01_READ_ADMITTED|decision=",
      ShowDecision(Decide(readAdmitted)), "|starts=",
      Execute(readAdmitted, Decide(readAdmitted)).starts, "\n";

    // H05 — the same producer plus a redirect, on identical read authority.
    var writeOnReadAuthority := Request("cat in.txt > out.txt", true, true, false, true);
    print "AA0532C4_MODEL|key=H05_E02_WRITE_REFUSED|decision=",
      ShowDecision(Decide(writeOnReadAuthority)), "|starts=",
      Execute(writeOnReadAuthority, Decide(writeOnReadAuthority)).starts, "|mutations=",
      Execute(writeOnReadAuthority, Decide(writeOnReadAuthority)).mutations, "\n";

    // H06 — lossy decoding of an invalid UTF-8 byte.
    var invalid: seq<bv8> := [0xff as bv8];
    print "AA0532C4_MODEL|key=H06_C04_LOSSY_DECODE|decoded=",
      LossyDecode(invalid)[0], "|byteCount=", |invalid|, "\n";

    // H07 — cap boundary: an over-cap record is dropped and cannot be complete.
    var overCap := Retained("occ-over", Owner("o"), StdOut, [0x7a as bv8, 0x7a as bv8], 3, true, false, Exited(0));
    var exactCap := Retained("occ-exact", Owner("o"), StdOut, [0x7a as bv8, 0x7a as bv8], 2, false, true, Exited(0));
    print "AA0532C4_MODEL|key=H07_C07_CAP_BOUNDARY|overCapComplete=", overCap.complete,
      "|overCapDropped=", overCap.dropped,
      "|exactCapComplete=", exactCap.complete,
      "|exactCapDropped=", exactCap.dropped, "\n";

    // H08 — exact materialization requires the full conjunction.
    var exactBytes: seq<bv8> := [0x41 as bv8, 0x42 as bv8];
    var exactRecord := Retained("occ-exact-mat", Owner("o"), StdOut, exactBytes, 2, false, true, Exited(0));
    print "AA0532C4_MODEL|key=H08_D01_MATERIALIZATION|outcome=",
      ShowOutcome(Export(exactRecord, exactBytes, true, true, true, true)),
      "|byteCount=", |exactBytes|,
      "|refusedWithoutApproval=",
      ShowOutcome(Export(exactRecord, exactBytes, true, false, true, true)), "\n";

    // H09 — staged and unstaged are distinct scopes.
    print "AA0532C4_MODEL|key=H09_F01_SCOPE|stagedInUnstaged=",
      InScope(Staged, Unstaged), "|stagedInStaged=", InScope(Staged, Staged), "\n";

    // H10 — verified content identity grants no revert authority.
    var auth := Authority(false, false);
    print "AA0532C4_MODEL|key=H10_F02_NO_REVERT|canRevert=", CanRevert(auth),
      "|revertAuthority=", auth.revertAuthority, "\n";
  }
}
