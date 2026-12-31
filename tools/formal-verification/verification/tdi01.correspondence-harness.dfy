// ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
//
// EXECUTABLE CORRESPONDENCE ORACLE.
//
// This harness PROVES NOTHING. It COMPILES AND RUNS the verified TDI-01 model
// (tdi01.toolchain-dependency-injection.dfy) and emits TDI01_ROW oracle rows
// computed by the model's OWN classification functions. The comparator
// (tdi01.correspondence-check.ts) diffs these EXPECTED rows against OBSERVED
// rows emitted by the REAL production receiving path
// (tdi01.observed-rows.produce.ts).
//
// Every row is `origin=model_only`: a model answer, never a production
// observation. The comparator labels and counts them as such.
include "tdi01.toolchain-dependency-injection.dfy"

function ResolutionName(o: TdiOutcome): string {
  match o
  case TdiResolved(b, p) => "RESOLVED"
  case TdiUnavailable(reason) => "UNAVAILABLE:" + reason
}

function AttemptName(r: TdiAttemptResult): string {
  match r.outcome
  case TdiSpawn(p) => "SPAWN"
  case TdiRefuse(reason) => "REFUSE:" + reason
}

function ReadinessName(v: TdiReadinessVerdict): string {
  match v
  case TdiReady => "READY"
  case TdiUnknown => "UNKNOWN"
  case TdiKnownUnavailable => "KNOWN_UNAVAILABLE"
}

method EmitResolution(key: string, dirs: seq<string>, available: set<(string, string)>,
                      reqs: seq<string>)
{
  var o := TdiResolve(dirs, available, reqs, 0);
  print "TDI01_ROW|", key, "|origin=model_only|resolution=", ResolutionName(o), "\n";
}

method EmitAttempt(key: string, res: TdiOutcome, cwd: string, generation: int,
                   currentCwd: string, currentGeneration: int)
{
  var r := TdiAttempt(res, cwd, generation, currentCwd, currentGeneration);
  print "TDI01_ROW|", key, "|origin=model_only|attempt=", AttemptName(r),
        "|spawns=", r.spawns, "|fallback=", if r.fallback then "true" else "false", "\n";
}

method EmitReadiness(key: string, res: TdiOutcome, p: TdiPrepared, currentGeneration: int,
                     observed: bool)
{
  var v := TdiReadiness(res, p, currentGeneration, observed);
  print "TDI01_ROW|", key, "|origin=model_only|readiness=", ReadinessName(v), "\n";
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C1 — SUCCESSOR (F01..F06) ORACLE ROWS
// ---------------------------------------------------------------------------
// These rows exercise the SUCCESSOR contract: exact identity, nonempty
// inventory, freshness and parity. The predecessor rows above are kept so the
// superseded semantics stay visible and are not silently replaced.

function ComposeName(o: TdiOutcome): string {
  match o
    case TdiResolved(b, p) => "RESOLVED"
    case TdiUnavailable(reason) => "UNAVAILABLE:" + reason
}

function ParityName(host: TdiRoute, managed: TdiRoute): string {
  if TdiParity(host, managed) then "PARITY" else "NO_PARITY"
}

method EmitComposeC1(key: string, sel: TdiSelection, available: set<(string, string)>,
                     ident: map<(string, string), string>)
{
  var o := TdiCompose(sel, available, ident);
  print "TDI01_ROW|", key, "|origin=model_only|compose=", ComposeName(o), "\n";
}

method EmitResolveC1(key: string, dirs: seq<string>, available: set<(string, string)>,
                     ident: map<(string, string), string>, reqs: seq<TdiReq>)
{
  var o := TdiResolveC1(dirs, available, ident, reqs);
  print "TDI01_ROW|", key, "|origin=model_only|resolution=", ResolutionName(o), "\n";
}

method EmitReadinessC1(key: string, res: TdiOutcome, p: TdiPrepared, currentGeneration: int,
                       observed: bool, b: TdiBound, rev: string, sigs: seq<string>)
{
  var v := TdiReadinessC1(res, p, currentGeneration, observed, b, rev, sigs);
  print "TDI01_ROW|", key, "|origin=model_only|readiness=", ReadinessName(v), "\n";
}

method EmitParity(key: string, host: TdiRoute, managed: TdiRoute)
{
  print "TDI01_ROW|", key, "|origin=model_only|parity=", ParityName(host, managed), "\n";
}

method Main()
{
  var reqs: seq<string> := ["node"];
  var emptyReq: seq<string> := [];
  var proj: seq<string> := ["/admitted/bin"];

  // ---- F1 resolution outcomes -------------------------------------------
  EmitResolution("RES-UNIQUE", proj, {("/admitted/bin", "node")}, reqs);
  EmitResolution("RES-EMPTY-REQUIREMENTS", proj, {}, emptyReq);
  EmitResolution("RES-MISSING", proj, {}, reqs);
  EmitResolution("RES-AMBIGUOUS", ["/admitted/a", "/admitted/b"],
                 {("/admitted/a", "node"), ("/admitted/b", "node")}, reqs);
  // an executable OUTSIDE the projection does not resolve a missing tool
  EmitResolution("RES-FOREIGN-DIR-DOES-NOT-RESOLVE", proj,
                 {("/not/admitted/bin", "node")}, reqs);

  // ---- F2 / F5 attempt outcomes -----------------------------------------
  var cwd := "/w";
  EmitAttempt("ATT-RESOLVED-IN-CONTEXT", TdiResolved("tb", proj), cwd, 7, cwd, 7);
  EmitAttempt("ATT-UNAVAILABLE-NO-SPAWN", TdiUnavailable("tool_missing"), cwd, 7, cwd, 7);
  EmitAttempt("ATT-SUPERSEDED-GENERATION", TdiResolved("tb", proj), cwd, 7, cwd, 8);
  EmitAttempt("ATT-SUPERSEDED-CWD", TdiResolved("tb", proj), cwd, 7, "/other", 7);

  // ---- F3 readiness ------------------------------------------------------
  var p := TdiPrepare("tb", proj, cwd, 7);
  EmitReadiness("RD-READY-OBSERVED-SAME-GEN", TdiResolved("tb", proj), p, 7, true);
  EmitReadiness("RD-STALE-GENERATION", TdiResolved("tb", proj), p, 8, true);
  EmitReadiness("RD-UNOBSERVED", TdiResolved("tb", proj), p, 7, false);
  EmitReadiness("RD-UNAVAILABLE", TdiUnavailable("tool_missing"), p, 7, true);

  // ---- F4 materialization ------------------------------------------------
  var allowList: set<string> := {"PATH", "HOME", "LANG"};
  var baseline: map<string, string> := map["HOME" := "/h", "LANG" := "C", "PATH" := "/usr/bin"];
  var ambient: map<string, string> := map["PATH" := "/ambient/bin", "AWS_SECRET_ACCESS_KEY" := "x",
                                            "HOME" := "/h2", "LANG" := "C"];
  var projected := TdiMaterialize(allowList, baseline, ambient, TdiProjected(proj));
  print "TDI01_ROW|ENV-PROJECTION-WINS|origin=model_only|pathIsProjection=",
        if projected[TdiPathKey] == TdiJoined(proj) then "true" else "false", "\n";
  // the DECISION is whether the ambient secret VALUE is present in the child
  // env (production may still emit an empty-string placeholder for a
  // secret-shaped name; an empty value is NOT a leak)
  var leaked := if "AWS_SECRET_ACCESS_KEY" in projected
                then projected["AWS_SECRET_ACCESS_KEY"] != "" else false;
  print "TDI01_ROW|ENV-NO-AMBIENT-SECRET|origin=model_only|leaked=",
        if leaked then "true" else "false", "\n";
  var unprojected := TdiMaterialize(allowList, baseline, ambient, TdiUnprojected);
  print "TDI01_ROW|ENV-LEGACY-AMBIENT-PATH|origin=model_only|pathIsAmbient=",
        if unprojected[TdiPathKey] == ambient[TdiPathKey] then "true" else "false", "\n";
  var wrong := TdiMaterializeWrongOrder(allowList, baseline, ambient, proj);
  print "TDI01_ROW|ENV-WRONG-ORDER-LOSES-BINDING|origin=model_only|pathIsProjection=",
        if wrong[TdiPathKey] == TdiJoined(proj) then "true" else "false", "\n";

  // =========================================================================
  // C1 SUCCESSOR ROWS — F01..F06
  // =========================================================================
  var pin := "v22.11.0";
  var otherPin := "v9.9.9";
  var availOne: set<(string, string)> := {("/admitted/bin", "node")};
  var identOk: map<(string, string), string> := map[("/admitted/bin", "node") := pin];
  var identWrong: map<(string, string), string> := map[("/admitted/bin", "node") := otherPin];
  var pinned: seq<TdiReq> := [TdiReq("node", pin)];
  var unpinned: seq<TdiReq> := [TdiReq("node", "")];
  var noReq: seq<TdiReq> := [];

  // ---- F01 composition ----------------------------------------------------
  EmitComposeC1("C01-ABSENT-SELECTION", TdiNoSelection, availOne, identOk);
  EmitComposeC1("C01-CONFIGURED-RESOLVED", TdiSelected(proj, pinned), availOne, identOk);
  EmitComposeC1("C01-CONFIGURED-UNAVAILABLE", TdiSelected(proj, noReq), availOne, identOk);

  // ---- F02 exact identity -------------------------------------------------
  EmitResolveC1("C02-PINNED-MATCH", proj, availOne, identOk, pinned);
  EmitResolveC1("C02-WRONG-IDENTITY", proj, availOne, identWrong, pinned);
  EmitResolveC1("C02-EMPTY-INVENTORY", proj, availOne, identOk, noReq);
  EmitResolveC1("C02-EMPTY-PROJECTION", [], availOne, identOk, pinned);
  EmitResolveC1("C02-MISSING", proj, {}, identOk, pinned);
  EmitResolveC1("C02-AMBIGUOUS", ["/admitted/a", "/admitted/b"],
                {("/admitted/a", "node"), ("/admitted/b", "node")},
                map[("/admitted/a", "node") := pin, ("/admitted/b", "node") := pin], pinned);
  EmitResolveC1("C02-UNPINNED-LEGACY", proj, availOne, identWrong, unpinned);

  // ---- F03 freshness / readiness -----------------------------------------
  var bSame := TdiBound("cfg:r1", ["sig1"]);
  var bOtherRev := TdiBound("cfg:r2", ["sig1"]);
  var bOtherSig := TdiBound("cfg:r1", ["sig2"]);
  var pp := TdiPrepare("tb", proj, cwd, 7);
  EmitReadinessC1("C04-UNCHANGED-READY", TdiResolved("tb", proj), pp, 7, true,
                  bSame, "cfg:r1", ["sig1"]);
  EmitReadinessC1("C04-CHANGED-REVISION-NOT-READY", TdiResolved("tb", proj), pp, 7, true,
                  bOtherRev, "cfg:r1", ["sig1"]);
  EmitReadinessC1("C04-CHANGED-IDENTITY-NOT-READY", TdiResolved("tb", proj), pp, 7, true,
                  bOtherSig, "cfg:r1", ["sig1"]);
  EmitReadinessC1("C04-STALE-GENERATION-NOT-READY", TdiResolved("tb", proj), pp, 8, true,
                  bSame, "cfg:r1", ["sig1"]);
  EmitReadinessC1("C04-UNOBSERVED-NOT-READY", TdiResolved("tb", proj), pp, 7, false,
                  bSame, "cfg:r1", ["sig1"]);
  EmitReadinessC1("C06-UNAVAILABLE-ALWAYS-KNOWN", TdiUnavailable("tool_missing"), pp, 7, true,
                  bSame, "cfg:r1", ["sig1"]);

  // ---- F04 parity ---------------------------------------------------------
  EmitParity("C05-SAME-IDENTITY-PARITY", TdiRoute(true, pin), TdiRoute(true, pin));
  EmitParity("C05-HOST-ONLY-NO-PARITY", TdiRoute(true, pin), TdiRoute(false, ""));
  EmitParity("C05-DIFFERENT-IDENTITY-NO-PARITY", TdiRoute(true, pin), TdiRoute(true, otherPin));
}
