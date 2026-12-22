// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01
//
// EXECUTABLE ORACLE HARNESS. Includes the verified AA-04-03 model and prints
// one AA0403_ROW line per abstract admission row. Executed with:
//
//   dafny run --target js aa0403.model-harness.dfy
//
// The correspondence check compares these rows against the REAL production
// seam observations (sdk/packages/core/src/runtime/sandbox/linux/*).
include "aa0403.linux-containment-backend.dfy"

method Main()
{
  var c := Capability({"ws"}, {}, true, false);
  var g := Grant(true, true);
  var contain := Request(Allow, c, true, 0);

  var ready := ResolveBackend(Linux, true, Ready);
  print "AA0403_ROW|POSITIVE_LINUX_READY|outcome=", Outcome(contain, g, ready, false),
        "|supported=", BackendSupported(ready),
        "|admit=", Admit(contain, g, ready, false), "\n";

  var rejected := ResolveBackend(Linux, true, Rejected);
  print "AA0403_ROW|NEGATIVE_UNREADY_REJECTED|outcome=", Outcome(contain, g, rejected, false),
        "|supported=", BackendSupported(rejected),
        "|admit=", Admit(contain, g, rejected, false), "\n";

  var unavailable := ResolveBackend(Linux, true, Unavailable);
  print "AA0403_ROW|NEGATIVE_UNREADY_UNAVAILABLE|outcome=", Outcome(contain, g, unavailable, false),
        "|supported=", BackendSupported(unavailable),
        "|admit=", Admit(contain, g, unavailable, false), "\n";

  var unsupported := Request(Allow, Capability({"ws"}, {}, true, true), true, 0);
  print "AA0403_ROW|NEGATIVE_UNSUPPORTED_REQUIREMENT|outcome=", Outcome(unsupported, g, ready, false),
        "|refused=", Project(unsupported.capability).refused, "\n";

  var noOptIn := ResolveBackend(Linux, false, Ready);
  print "AA0403_ROW|NEGATIVE_NO_OPTIN|outcome=", Outcome(contain, g, noOptIn, false),
        "|supported=", BackendSupported(noOptIn), "\n";

  var p := Project(c);
  print "AA0403_ROW|PROJECTION_SCOPE_CONSERVED|refused=", p.refused,
        "|writableProjectedCount=", |p.writableProjected|,
        "|networkDenyProjected=", p.networkDenyProjected, "\n";
}
