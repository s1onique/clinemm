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

// C03 projection safety — decision over EXPLICIT OBSERVED FACTS (see the
// abstraction-boundary note in tdi01.toolchain-dependency-injection.dfy).
function ProjectionName(f: TdiProjFacts): string {
  if TdiProjectionAccepted(f) then "ACCEPTED" else "REJECTED"
}

method EmitProjectionC1(key: string, f: TdiProjFacts)
{
  print "TDI01_ROW|", key, "|origin=model_only|projection=", ProjectionName(f), "\n";
}

// C06 authority — the granted set is unchanged by a projection decision.
function AuthorityName(g: set<string>, res: TdiOutcome): string {
  if TdiGrantsAfter(g, res) == g then "UNCHANGED" else "CHANGED"
}

method EmitAuthorityC1(key: string, g: set<string>, res: TdiOutcome)
{
  print "TDI01_ROW|", key, "|origin=model_only|authority=", AuthorityName(g, res), "\n";
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C3 — K01..K05 ORACLE EMITTERS
// ---------------------------------------------------------------------------
method EmitOriginC3(key: string, o: TdiOrigin, available: set<(string, string)>,
                    ident: map<(string, string), string>)
{
  var out := TdiComposeOrigin(o, available, ident);
  print "TDI01_ROW|", key, "|origin=model_only|compose=", ComposeName(out), "\n";
}

method EmitResolveC3(key: string, dirs: seq<string>, available: set<(string, string)>,
                     content: map<(string, string), string>, version: map<(string, string), string>,
                     reqs: seq<TdiReqC3>)
{
  var o := TdiResolveC3(dirs, available, content, version, reqs, 0);
  print "TDI01_ROW|", key, "|origin=model_only|resolution=", ResolutionName(o), "\n";
}

method EmitReceiptC3(key: string, r: TdiReceiptC3, cb: string, cr: string, ci: string)
{
  print "TDI01_ROW|", key, "|origin=model_only|receipt=",
        (if TdiReceiptAcceptedC3(r, cb, cr, ci) then "ACCEPTED" else "REJECTED"), "\n";
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C4 — FRESHNESS ORACLE EMITTERS (F03/F04)
// ---------------------------------------------------------------------------
// These emit model-computed effective-binding DECISIONS for the freshness
// boundary: the assessed effective resolution, the producer's invocation
// decision and the receipt acceptance. They are `origin=model_only` rows,
// compared by the strict correspondence comparator against the REAL production
// effective-context behaviour. They emit only production-observable DECISIONS
// (never the opaque `ee:<n>` token, whose numeric value is a process-global
// production mint counter and therefore NOT a deterministic observable).
function EffectiveDecisionName(e: TdiEffectiveBinding): string {
  match e
    case TdiEffResolved(_, _) => "RESOLVED"
    case TdiEffUnavailable(reason) => "UNAVAILABLE:" + reason
}

// Would the receiving producer actually INVOKE its fixed check? A current
// refusal refuses BEFORE invoking.
function ProducerExecutedName(e: TdiEffectiveBinding): string {
  match e
    case TdiEffResolved(_, _) => "true"
    case TdiEffUnavailable(_) => "false"
}
function ProducerInvocations(e: TdiEffectiveBinding): nat {
  match e
    case TdiEffResolved(_, _) => 1
    case TdiEffUnavailable(_) => 0
}

// The provenance of the intentional UNCONFIGURED lane: an absent configured
// selection keeps the host's declared `default-ambient` lane.
function LegacyProvenance(sel: TdiSelection): string {
  match sel
    case TdiNoSelection => "default-ambient"
    case TdiSelected(_, _) => "configured"
}

method EmitEffectiveC4(key: string, st: TdiEffState, obs: TdiAuthObs)
{
  var pair := TdiObserveEffective(st, obs);
  var res := pair.1;
  print "TDI01_ROW|", key, "|origin=model_only|effective=", EffectiveDecisionName(res), "\n";
}

method EmitProducerC4(key: string, st: TdiEffState, obs: TdiAuthObs)
{
  var pair := TdiObserveEffective(st, obs);
  var res := pair.1;
  print "TDI01_ROW|", key, "|origin=model_only|executed=", ProducerExecutedName(res),
        "|invocations=", ProducerInvocations(res), "\n";
}

method EmitReceiptC4(key: string, r: TdiReceiptC4, cb: nat, cr: string, ci: string)
{
  print "TDI01_ROW|", key, "|origin=model_only|receipt=",
        (if TdiReceiptAcceptedC4(r, cb, cr, ci) then "ACCEPTED" else "REJECTED"), "\n";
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

  // ---- F05 projection safety (C03) ---------------------------------------
  // Each row supplies an EXPLICIT observed fact set; the model decides only
  // from those facts (no axiomatized filesystem/OS property).
  EmitProjectionC1("C03-CANONICAL-ACCEPTED", TdiProjFacts(true, true, true, true, true, true));
  EmitProjectionC1("C03-RELATIVE-REJECTED", TdiProjFacts(true, true, true, false, true, true));
  EmitProjectionC1("C03-EMPTY-ENTRY-REJECTED", TdiProjFacts(true, false, true, true, true, true));
  EmitProjectionC1("C03-SEPARATOR-REJECTED", TdiProjFacts(true, true, false, true, true, true));
  EmitProjectionC1("C03-ALIAS-REJECTED", TdiProjFacts(true, true, true, true, false, true));
  EmitProjectionC1("C03-WRITABLE-REJECTED", TdiProjFacts(true, true, true, true, true, false));

  // ---- F04/C05 descendant lookup -----------------------------------------
  // A shell-descendant interpreter resolves in the SAME projection.
  EmitResolveC1("C05-DESCENDANT-INTERPRETER-RESOLVED", proj,
                {("/admitted/bin", "node"), ("/admitted/bin", "sh")}, identOk, pinned);

  // ---- F06 authority (C06) ----------------------------------------------
  var g0: set<string> := {"/admitted/bin/node"};
  EmitAuthorityC1("C06-AUTHORITY-UNCHANGED-RESOLVED", g0, TdiResolved("tb", proj));
  EmitAuthorityC1("C06-AUTHORITY-UNCHANGED-UNAVAILABLE", g0, TdiUnavailable("tool_missing"));

  // =========================================================================
  // C3 ROWS — K01 origin, K02 pinned identity, K03 freshness, K04 receipt, K05 lookup
  // =========================================================================
  var c3rev := "cfg:r1";
  var c3otherrev := "cfg:r2";
  var idOk := "sha-ok";
  var idWrong := "sha-wrong";
  var verOk := "v22.11.0";
  var verWrong := "v9.9.9";
  var oneAvail: set<(string, string)> := {("/admitted/bin", "node")};
  var noAvail: set<(string, string)> := {};
  var contentOk: map<(string, string), string> := map[("/admitted/bin", "node") := idOk];
  var contentWrong: map<(string, string), string> := map[("/admitted/bin", "node") := idWrong];
  var versionOk: map<(string, string), string> := map[("/admitted/bin", "node") := verOk];
  var versionWrong: map<(string, string), string> := map[("/admitted/bin", "node") := verWrong];
  var reqPin: seq<TdiReqC3> := [TdiReqC3("node", verOk, idOk)];

  // ---- K01 — the operator configuration origin ----------------------------
  EmitOriginC3("K01-CONFIGURED-ORIGIN-RESOLVED",
               TdiOriginConfigured(proj, [TdiReq("node", verOk)], c3rev), oneAvail, identOk);
  EmitOriginC3("K01-UNCONFIGURED-LEGACY", TdiOriginUnconfigured, oneAvail, identOk);
  EmitOriginC3("K01-INVALID-FAILCLOSED",
               TdiOriginInvalid("configuration_required_invalid", c3rev), oneAvail, identOk);
  print "TDI01_ROW|K01-INVALID-DISTINCT|origin=model_only|distinct=",
        (if TdiComposeOrigin(TdiOriginInvalid("configuration_required_invalid", c3rev), oneAvail, identOk)
            != TdiComposeOrigin(TdiOriginUnconfigured, oneAvail, identOk) then "true" else "false"), "\n";
  print "TDI01_ROW|K01-REVISION-CHANGES|origin=model_only|changed=",
        (if TdiReusable(TdiBound(c3rev, ["sig1"]), c3otherrev, ["sig1"]) then "false" else "true"), "\n";

  // ---- K02 — pinned identity (version AND content) ------------------------
  EmitResolveC3("K02-EXACT-IDENTITY-MATCH", proj, oneAvail, contentOk, versionOk, reqPin);
  EmitResolveC3("K02-OMITTED-VERSION", proj, oneAvail, contentOk, versionOk,
                [TdiReqC3("node", "", idOk)]);
  EmitResolveC3("K02-OMITTED-IDENTITY", proj, oneAvail, contentOk, versionOk,
                [TdiReqC3("node", verOk, "")]);
  EmitResolveC3("K02-UNPINNED-REFUSED", proj, oneAvail, contentOk, versionOk,
                [TdiReqC3("node", "", "")]);
  EmitResolveC3("K02-WRONG-VERSION", proj, oneAvail, contentOk, versionWrong, reqPin);
  EmitResolveC3("K02-SAME-VERSION-WRONG-BYTES", proj, oneAvail, contentWrong, versionOk, reqPin);
  EmitResolveC3("K02-AMBIGUOUS", ["/admitted/a", "/admitted/b"],
                {("/admitted/a", "node"), ("/admitted/b", "node")},
                map[("/admitted/a", "node") := idOk, ("/admitted/b", "node") := idOk],
                map[("/admitted/a", "node") := verOk, ("/admitted/b", "node") := verOk], reqPin);
  EmitResolveC3("K02-MISSING", proj, noAvail, contentOk, versionOk, reqPin);

  // ---- K03 — freshness: a superseded bound snapshot is not reusable ------
  print "TDI01_ROW|K03-RETARGET-INVALIDATES|origin=model_only|reusable=",
        (if TdiReusable(TdiBound(c3rev, ["sig2"]), c3rev, ["sig1"]) then "true" else "false"), "\n";
  print "TDI01_ROW|K03-SAME-PATH-REPLACEMENT-INVALIDATES|origin=model_only|reusable=",
        (if TdiReusable(TdiBound(c3rev, ["sig1"]), c3rev, ["sig1-changed"]) then "true" else "false"), "\n";

  // ---- K04 — shared receiving binding receipt acceptance ------------------
  EmitReceiptC3("K04-SAME-BINDING-ACCEPTED", TdiReceiptC3("ee:1", c3rev, verOk),
                "ee:1", c3rev, verOk);
  EmitReceiptC3("K04-DIFFERENT-BINDING-REJECTED", TdiReceiptC3("ee:1", c3rev, verOk),
                "ee:2", c3rev, verOk);
  EmitReceiptC3("K04-OLD-REVISION-REJECTED", TdiReceiptC3("ee:1", c3rev, verOk),
                "ee:1", c3otherrev, verOk);
  EmitReceiptC3("K04-DIFFERENT-IDENTITY-REJECTED", TdiReceiptC3("ee:1", c3rev, verOk),
                "ee:1", c3rev, verWrong);

  // ---- K05 — configured lookup, unavailable, no ambient fallback ---------
  EmitResolveC3("K05-DIRECT-CONFIGURED-LOOKUP", proj, oneAvail, contentOk, versionOk, reqPin);
  EmitResolveC3("K05-CONFIGURED-UNAVAILABLE-NO-FALLBACK", proj, noAvail, contentOk, versionOk, reqPin);

  // =========================================================================
  // C4 ROWS — freshness of the receiving effective-context binding (F03/F04)
  // =========================================================================
  // The provider state is explicit: (identity, binding, nextId). An initial
  // valid binding is (id1, 1, 1); an unavailable current observation resets it;
  // a recovered valid identity mints a new binding. Every emitted field is a
  // production-observable DECISION (never the opaque `ee:<n>` token).
  var id1 := "tb:1";
  var stValid := TdiEffState(id1, 1, 1);

  // ---- C4-R01 — exact retarget: managed refusal invalidates the effective env
  EmitEffectiveC4("C4R01-INITIAL-VALID", stValid, TdiAuthResolved(id1));
  EmitEffectiveC4("C4R01-RETARGET-UNAVAILABLE", stValid, TdiAuthUnavailable("tool_content_mismatch"));
  print "TDI01_ROW|C4R01-OLD-BINDING-INVALIDATED|origin=model_only|invalidated=",
        (if TdiStepState(stValid, TdiAuthUnavailable("tool_content_mismatch")).binding == 0
          then "true" else "false"), "\n";

  // ---- C4-R03 — unchanged stable current binding retains its identity ------
  print "TDI01_ROW|C4R03-UNCHANGED-STABLE|origin=model_only|stable=",
        (if TdiEffBindingId(TdiStepBinding(stValid, TdiAuthResolved(id1))) == stValid.binding
          then "true" else "false"), "\n";

  // ---- C4-R02 — actual receiving producer/consumer ------------------------
  EmitProducerC4("C4R02-PRODUCER-EXECUTES-WHEN-VALID", stValid, TdiAuthResolved(id1));
  EmitReceiptC4("C4R02-CURRENT-BINDING-RECEIPT-ACCEPTED",
                TdiReceiptC4(stValid.binding, c3rev, verOk),
                stValid.binding, c3rev, verOk);
  EmitProducerC4("C4R02-PRODUCER-REFUSES-BEFORE-INVOKING", stValid,
                 TdiAuthUnavailable("tool_content_mismatch"));
  EmitReceiptC4("C4R02-STALE-RECEIPT-NOT-QUALIFY-AFTER-RETARGET",
                TdiReceiptC4(stValid.binding, c3rev, verOk),
                TdiStepState(stValid, TdiAuthUnavailable("tool_content_mismatch")).binding,
                c3rev, verOk);

  // ---- C4-R04 — recovery mints a NEW effective binding, old receipt rejected
  print "TDI01_ROW|C4R04-RECOVERY-NEW-BINDING|origin=model_only|newBinding=",
        (if TdiEffBindingId(TdiRecoverBinding(stValid, id1, "tool_content_mismatch")) != stValid.binding
          then "true" else "false"), "\n";
  EmitReceiptC4("C4R04-OLD-RECEIPT-AFTER-RECOVERY-REJECTED",
                TdiReceiptC4(stValid.binding, c3rev, verOk),
                TdiEffBindingId(TdiRecoverBinding(stValid, id1, "tool_content_mismatch")),
                c3rev, verOk);

  // ---- C4-R05 — invalid configured route distinct from intentional ambient -
  EmitEffectiveC4("C4R05-INVALID-CONFIGURED-UNAVAILABLE", stValid,
                  TdiAuthUnavailable("tool_content_mismatch"));
  print "TDI01_ROW|C4R05-AMBIENT-UNCHANGED-LANE|origin=model_only|provenance=",
        LegacyProvenance(TdiNoSelection), "\n";
}
