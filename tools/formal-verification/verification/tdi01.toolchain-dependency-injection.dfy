// ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
//
// THE HOST-OWNED TOOLCHAIN DEPENDENCY BINDING — FORMAL CONTRACT (F1..F5).
//
// WHAT THIS MODEL IS
// ------------------
// A deterministic abstraction of the PRODUCTION seam delivered by this ACT:
//   - apps/vscode/src/sdk/toolchain-dependency-binding.ts
//       createHostToolchainBindingProvider: ONE memoised resolution of a
//       host-owned selection to `resolved` (projection + opaque binding id) or
//       an explicit `unavailable` reason; the requirement ORDER decides which
//       failure reason is reported, so the model iterates the requirement
//       sequence exactly as the production loop does.
//   - sdk/packages/core/src/runtime/sandbox/environment.ts
//       materializeEnvironment step 3b: the projection is applied LAST so the
//       allow list cannot re-introduce the ambient PATH.
//   - sdk/packages/core/src/runtime/sandbox/macos/seatbelt-backend.ts prepare():
//       fail-closed validation and threading of the projection into the child.
//   - apps/vscode/src/sdk/command-job-manager.ts: prelaunch refusal with NO
//       spawn and NO ambient fallback when the binding is unavailable, and the
//       prepared invocation staying authoritative for every spawn field.
//
// WHAT THIS MODEL IS NOT
// ----------------------
// It does NOT prove that a real binary exists, that the OS sandbox admits the
// child, or that an execution succeeds. Those are EXTERNAL PREMISES whose only
// evidence is the receiving-boundary witness
// (apps/vscode/src/sdk/tdi01.deterministic-toolchain-injection.witness.test.ts)
// and the recorded host limits (Seatbelt substrate unavailable => the sandboxed
// launch is NOT_EXECUTED in this host). This model states ONLY what the
// host-owned resolution, preparation, admission and readiness decisions may
// return, given the directory/executable/context inputs.

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

// One (directory, tool) pair means "an executable named `tool` exists in
// `directory`". `available` is the trusted inventory of the admitted
// projection; the ambient environment is NOT part of any input to this model.
datatype TdiOutcome =
  | TdiResolved(bindingId: string, projection: seq<string>)
  | TdiUnavailable(reason: string)

predicate TdiIsResolved(o: TdiOutcome) { o.TdiResolved? }
predicate TdiIsUnavailable(o: TdiOutcome) { o.TdiUnavailable? }

// A PREPARED invocation — the fields the launch consumes as-is (F2).
datatype TdiPrepared = TdiPrepared(
  envPath: seq<string>,   // the child lookup path, in lookup order
  cwd: string,
  bindingId: string,
  generation: int)

datatype TdiLaunchOutcome =
  | TdiSpawn(prepared: TdiPrepared)
  | TdiRefuse(reason: string)

datatype TdiAttemptResult = TdiAttemptResult(
  outcome: TdiLaunchOutcome,
  spawns: int,
  fallback: bool)

datatype TdiReadinessVerdict =
  | TdiReady
  | TdiUnknown
  | TdiKnownUnavailable

// ---------------------------------------------------------------------------
// F1 — unique resolution, OR an explicit unavailable result
// ---------------------------------------------------------------------------

// The directories of the projection that carry an executable `tool`.
// Restricted to the projection BY CONSTRUCTION: an entry outside the admitted
// projection cannot participate in a match, so no ambient lookup is reachable.
function Matches(dirs: seq<string>, available: set<(string, string)>, tool: string): set<string> {
  set d: string | d in dirs && (d, tool) in available
}

// The production resolution loop, mirrored exactly: requirements are examined
// in sequence order; the FIRST requirement whose match count is 0 (missing) or
// greater than 1 (ambiguous shadow) determines the unavailable reason.
function TdiResolve(dirs: seq<string>, available: set<(string, string)>, reqs: seq<string>, i: nat): TdiOutcome
  requires i <= |reqs|
  decreases |reqs| - i
{
  if i == |reqs| then
    TdiResolved("tb", dirs)
  else
    var t := reqs[i];
    var n := |Matches(dirs, available, t)|;
    if n == 0 then
      TdiUnavailable("tool_missing")
    else if n > 1 then
      TdiUnavailable("tool_ambiguous")
    else
      TdiResolve(dirs, available, reqs, i + 1)
}

// The entry-validity gate that runs BEFORE the resolution loop in production.
function TdiResolveChecked(valid: bool, dirs: seq<string>, available: set<(string, string)>,
                           reqs: seq<string>): TdiOutcome
{
  if !valid then
    TdiUnavailable("toolchain_projection_entry_invalid")
  else
    TdiResolve(dirs, available, reqs, 0)
}

// F1-a: a RESOLVED outcome means EVERY requirement matched EXACTLY ONCE.
lemma F1_ResolvedMeansUniqueForAll(dirs: seq<string>, available: set<(string, string)>,
                                   reqs: seq<string>, i: nat)
  requires i <= |reqs|
  requires TdiIsResolved(TdiResolve(dirs, available, reqs, i))
  ensures forall k :: i <= k < |reqs| ==> |Matches(dirs, available, reqs[k])| == 1
  decreases |reqs| - i
{
  if i < |reqs| {
    F1_ResolvedMeansUniqueForAll(dirs, available, reqs, i + 1);
  }
}

// F1-b: an UNAVAILABLE outcome is EXPLICIT — some requirement in the remaining
// sequence has a match count that is not 1. There is no third state.
lemma F1_UnavailableIsExplicit(dirs: seq<string>, available: set<(string, string)>,
                               reqs: seq<string>, i: nat)
  requires i <= |reqs|
  requires TdiIsUnavailable(TdiResolve(dirs, available, reqs, i))
  ensures exists k :: i <= k < |reqs| && |Matches(dirs, available, reqs[k])| != 1
  decreases |reqs| - i
{
  if i < |reqs| {
    var t := reqs[i];
    var n := |Matches(dirs, available, t)|;
    if n == 1 {
      F1_UnavailableIsExplicit(dirs, available, reqs, i + 1);
    }
  }
}

// F1-c: NO AMBIENT FALLBACK. A directory that is NOT part of the admitted
// projection cannot make a missing tool resolvable — adding it to the inventory
// leaves the match set unchanged. A configured resolution failure therefore
// cannot silently fall back to the ambient PATH.
lemma F1_OutOfProjectionEntryCannotResolve(dirs: seq<string>, available: set<(string, string)>,
                                           foreignDir: string, tool: string)
  requires foreignDir !in dirs
  ensures Matches(dirs, available + {(foreignDir, tool)}, tool) == Matches(dirs, available, tool)
{
}

// F1-d: determinism — the outcome is a pure function of the projection,
// inventory and requirement sequence. Two identical inputs agree, and the
// checked form agrees with the bare loop on a valid entry set.
lemma F1_Deterministic(dirs: seq<string>, available: set<(string, string)>, reqs: seq<string>)
  ensures TdiResolveChecked(true, dirs, available, reqs) == TdiResolve(dirs, available, reqs, 0)
{
}

// F1-e: non-vacuity of the resolved constructor — no requirements always
// resolves.
lemma F1_EmptyRequirementsResolve(dirs: seq<string>, available: set<(string, string)>)
  ensures TdiIsResolved(TdiResolve(dirs, available, [], 0))
{
}

// F1-f: a single uniquely present requirement resolves.
lemma F1_UniqueMatchResolves(d: string, t: string)
  ensures TdiIsResolved(TdiResolve([d], {(d, t)}, [t], 0))
{
  assert Matches([d], {(d, t)}, t) == {d};
}

// F1-g: the same name present in TWO admitted directories is AMBIGUOUS — it is
// refused rather than silently ordered (no user-writable shadow may win).
lemma F1_DuplicateShadowIsAmbiguous(d1: string, d2: string, t: string)
  requires d1 != d2
  ensures TdiResolve([d1, d2], {(d1, t), (d2, t)}, [t], 0) == TdiUnavailable("tool_ambiguous")
{
  assert Matches([d1, d2], {(d1, t), (d2, t)}, t) == {d1, d2};
}

// ---------------------------------------------------------------------------
// F2 — the SAME frozen toolchain/context reaches prepare AND launch
// ---------------------------------------------------------------------------

// Preparation is a pure projection of the RESOLVED binding: the child's lookup
// path IS the admitted projection, the cwd IS the canonical cwd, and the
// binding identity and generation travel with the prepared invocation.
function TdiPrepare(bindingId: string, projection: seq<string>, cwd: string,
                    generation: int): TdiPrepared
{
  TdiPrepared(projection, cwd, bindingId, generation)
}

// The final receiving admission: a prepared invocation is launched ONLY for
// the context generation and cwd it was prepared for.
function TdiAdmit(p: TdiPrepared, currentCwd: string, currentGeneration: int): bool {
  p.generation == currentGeneration && p.cwd == currentCwd
}

// One launch attempt: resolve -> (refuse | prepare+admit -> spawn).
function TdiAttempt(res: TdiOutcome, cwd: string, generation: int,
                    currentCwd: string, currentGeneration: int): TdiAttemptResult
{
  match res
  case TdiUnavailable(reason) =>
    TdiAttemptResult(TdiRefuse(reason), 0, false)
  case TdiResolved(bindingId, projection) =>
    var p := TdiPrepare(bindingId, projection, cwd, generation);
    if TdiAdmit(p, currentCwd, currentGeneration) then
      TdiAttemptResult(TdiSpawn(p), 1, false)
    else
      TdiAttemptResult(TdiRefuse("context_superseded"), 0, false)
}

// F2-a: the child lookup path delivered to the launch IS the projection of the
// binding that was resolved — the prepared invocation is authoritative and no
// re-materialization happens at spawn.
lemma F2_PreparedEnvIsTheResolvedProjection(bindingId: string, projection: seq<string>,
                                            cwd: string, generation: int)
  ensures TdiPrepare(bindingId, projection, cwd, generation).envPath == projection
  ensures TdiPrepare(bindingId, projection, cwd, generation).bindingId == bindingId
  ensures TdiPrepare(bindingId, projection, cwd, generation).cwd == cwd
  ensures TdiPrepare(bindingId, projection, cwd, generation).generation == generation
{
}

// F2-b: a resolved binding launched in its OWN context yields exactly one spawn
// whose prepared fields equal the binding's fields (conditional progress — the
// model claims reachability of the launch, not OS execution success).
lemma F2_ResolvedAdmittedSpawnsWithPreparedFields(bindingId: string, projection: seq<string>,
                                                  cwd: string, generation: int)
  ensures var r := TdiAttempt(TdiResolved(bindingId, projection), cwd, generation, cwd, generation);
          r.spawns == 1 && r.outcome.TdiSpawn? &&
          r.outcome.prepared == TdiPrepared(projection, cwd, bindingId, generation)
  ensures var r := TdiAttempt(TdiResolved(bindingId, projection), cwd, generation, cwd, generation);
          !r.fallback
{
}

// F2-c: the launch outcome never carries a different binding identity than the
// one that was resolved (no binding substitution at spawn).
lemma F2_NoBindingSubstitution(bindingId: string, projection: seq<string>, cwd: string,
                               generation: int, currentCwd: string, currentGeneration: int)
  ensures var r := TdiAttempt(TdiResolved(bindingId, projection), cwd, generation,
                              currentCwd, currentGeneration);
          r.outcome.TdiSpawn? ==> r.outcome.prepared.bindingId == bindingId
{
}

// ---------------------------------------------------------------------------
// F3 — context/generation invalidation and NO FALSE READINESS
// ---------------------------------------------------------------------------

// Readiness is issued ONLY for an observation that was actually made
// (`observed`) AND whose generation is the CURRENT generation of the context.
function TdiReadiness(res: TdiOutcome, p: TdiPrepared, currentGeneration: int,
                      observed: bool): TdiReadinessVerdict
{
  match res
  case TdiUnavailable(_) =>
    TdiKnownUnavailable
  case TdiResolved(_, _) =>
    if observed && p.generation == currentGeneration then
      TdiReady
    else
      TdiUnknown
}

// F3-a: a STALE generation cannot be promoted to a positive readiness.
lemma F3_StaleGenerationCannotBeReady(res: TdiOutcome, p: TdiPrepared,
                                      currentGeneration: int, observed: bool)
  requires p.generation != currentGeneration
  ensures TdiReadiness(res, p, currentGeneration, observed) != TdiReady
{
}

// F3-b: an UNOBSERVED claim cannot manufacture readiness — version output or a
// bare assertion without an actual observation stays UNKNOWN.
lemma F3_ObservationRequired(res: TdiOutcome, p: TdiPrepared, currentGeneration: int)
  requires TdiIsResolved(res)
  ensures TdiReadiness(res, p, currentGeneration, false) == TdiUnknown
{
}

// F3-c: an unavailable binding is known-unavailable, never ready and never
// unknown (the reason is explicit and actionable).
lemma F3_UnavailableIsKnownUnavailable(reason: string, p: TdiPrepared,
                                       currentGeneration: int, observed: bool)
  ensures TdiReadiness(TdiUnavailable(reason), p, currentGeneration, observed) == TdiKnownUnavailable
{
}

// F3-d: a HOST-ONLY receipt does not promote the ordinary context. The receipt
// names the context it was taken in; a consumer in another context is not
// certified by it.
function TdiReceiptPromotes(receiptContext: string, consumerContext: string): bool {
  receiptContext == consumerContext
}

lemma F3_HostOnlyReceiptDoesNotPromoteOrdinaryContext(hostContext: string, ordinaryContext: string)
  requires hostContext != ordinaryContext
  ensures !TdiReceiptPromotes(hostContext, ordinaryContext)
{
}

// ---------------------------------------------------------------------------
// F4 — authority and sanitized-environment conservation
// ---------------------------------------------------------------------------

const TdiPathKey := "PATH"

// The presence or absence of a host-owned projection (Dafny has no built-in
// option type).
datatype TdiProjection =
  | TdiUnprojected
  | TdiProjected(entries: seq<string>)

function TdiJoined(s: seq<string>): string
  decreases |s|
{
  if |s| == 0 then ""
  else if |s| == 1 then s[0]
  else s[0] + ":" + TdiJoined(s[1..])
}

// The allow-listed part of the sanitized baseline; PATH is deliberately NOT
// copied here, so only step 3b (the projection) or, without a projection, the
// incumbent ambient value can assign it.
function TdiBase(allowList: set<string>, baseline: map<string, string>): map<string, string> {
  map k <- baseline.Keys | (k in allowList && k != TdiPathKey) :: baseline[k]
}

// The production materializeEnvironment with the TDI-01 step 3b applied LAST
// (the allow-list step runs BEFORE it). `baseline` holds the safe baseline
// values; `ambient` is the parent environment.
function TdiMaterialize(allowList: set<string>, baseline: map<string, string>,
                        ambient: map<string, string>,
                        projection: TdiProjection): map<string, string>
{
  var base := TdiBase(allowList, baseline);
  // step 2 + 3b, in that order: the incumbent ambient PATH applies ONLY
  //         without a projection; the HOST-OWNED projection is applied LAST
  match projection
  case TdiUnprojected =>
    if TdiPathKey in allowList && TdiPathKey in ambient
    then base[TdiPathKey := ambient[TdiPathKey]] else base
  case TdiProjected(entries) =>
    base[TdiPathKey := TdiJoined(entries)]
}

// Helper: the keys of the base map are exactly the allow-listed, non-PATH
// baseline names.
lemma TdiBaseKeys(allowList: set<string>, baseline: map<string, string>, k: string)
  ensures k in TdiBase(allowList, baseline)
        <==> (k in baseline && k in allowList && k != TdiPathKey)
{
}

// Helper: a key of the base map is always in the allow list.
lemma TdiBaseInAllowList(allowList: set<string>, baseline: map<string, string>, k: string)
  requires k in TdiBase(allowList, baseline)
  ensures k in allowList
{
  TdiBaseKeys(allowList, baseline, k);
}

// Helper: updating one key only adds that key.
lemma TdiUpdateKeys(m: map<string, string>, key: string, value: string, k: string)
  ensures k in m[key := value] <==> (k == key || k in m)
{
}

// The DEFECTIVE ordering the production code avoids: the allow-list ambient
// PATH is applied AFTER the projection and overwrites it.
function TdiMaterializeWrongOrder(allowList: set<string>, baseline: map<string, string>,
                                  ambient: map<string, string>,
                                  projection: seq<string>): map<string, string>
{
  var out := map k <- baseline.Keys | (k in allowList) :: baseline[k];
  var out1 := out[TdiPathKey := TdiJoined(projection)];
  if TdiPathKey in allowList && TdiPathKey in ambient
  then out1[TdiPathKey := ambient[TdiPathKey]] else out1
}

// F4-a: with a projection the child PATH is EXACTLY the joined projection,
// regardless of the ambient PATH.
lemma F4_ProjectionWinsOverAmbientPath(allowList: set<string>, baseline: map<string, string>,
                                       ambient: map<string, string>, projection: seq<string>)
  ensures TdiMaterialize(allowList, baseline, ambient, TdiProjected(projection))[TdiPathKey]
        == TdiJoined(projection)
{
}

// F4-b: no variable OTHER than PATH is introduced outside the allow list — the
// sanitized profile is conserved (no ambient secret can ride along).
lemma F4_NoAmbientSecretBeyondPathHelper(allowList: set<string>, baseline: map<string, string>,
                                         ambient: map<string, string>, projection: TdiProjection,
                                         k: string)
  requires k != TdiPathKey
  requires k in TdiMaterialize(allowList, baseline, ambient, projection)
  ensures k in allowList
{
  var base := TdiBase(allowList, baseline);
  match projection {
    case TdiUnprojected =>
      if TdiPathKey in allowList && TdiPathKey in ambient {
        TdiUpdateKeys(base, TdiPathKey, ambient[TdiPathKey], k);
        TdiBaseInAllowList(allowList, baseline, k);
      } else {
        TdiBaseInAllowList(allowList, baseline, k);
      }
    case TdiProjected(entries) =>
      TdiUpdateKeys(base, TdiPathKey, TdiJoined(entries), k);
      TdiBaseInAllowList(allowList, baseline, k);
  }
}

// F4-c: the WRONG ordering really does lose the binding — the ordering premise
// the production fix rests on.
lemma F4_WrongOrderLosesTheBinding(allowList: set<string>, baseline: map<string, string>,
                                   ambient: map<string, string>, projection: seq<string>)
  requires TdiPathKey in allowList && TdiPathKey in ambient
  requires ambient[TdiPathKey] != TdiJoined(projection)
  ensures TdiMaterializeWrongOrder(allowList, baseline, ambient, projection)[TdiPathKey]
        != TdiJoined(projection)
{
}

// F4-d: resolution confers NO authority. The granted set is unchanged by the
// binding — the same permissions before and after.
function TdiGrantsBefore(g: set<string>): set<string> { g }
function TdiGrantsAfter(g: set<string>, res: TdiOutcome): set<string> { g }

lemma F4_NoAuthorityGranted(g: set<string>, res: TdiOutcome)
  ensures TdiGrantsAfter(g, res) == TdiGrantsBefore(g)
{
}

// ---------------------------------------------------------------------------
// F5 — fail-closed refusal: NO spawn, NO fallback
// ---------------------------------------------------------------------------

// F5-a: an unavailable configured binding refuses BEFORE any spawn.
lemma F5_UnavailableRefusesWithoutSpawn(reason: string, cwd: string, generation: int,
                                        currentCwd: string, currentGeneration: int)
  ensures var r := TdiAttempt(TdiUnavailable(reason), cwd, generation, currentCwd, currentGeneration);
          r.outcome == TdiRefuse(reason) && r.spawns == 0 && !r.fallback
{
}

// F5-b: a superseded context refuses before spawn as well (no stale launch).
lemma F5_SupersededContextRefusesWithoutSpawn(bindingId: string, projection: seq<string>,
                                              cwd: string, generation: int,
                                              currentCwd: string, currentGeneration: int)
  requires generation != currentGeneration || cwd != currentCwd
  ensures var r := TdiAttempt(TdiResolved(bindingId, projection), cwd, generation,
                              currentCwd, currentGeneration);
          r.outcome == TdiRefuse("context_superseded") && r.spawns == 0 && !r.fallback
{
}

// F5-c: NO ambient fallback is representable — every constructible attempt has
// fallback == false, for BOTH resolution outcomes.
lemma F5_NoFallbackIsRepresentable(res: TdiOutcome, cwd: string, generation: int,
                                   currentCwd: string, currentGeneration: int)
  ensures !TdiAttempt(res, cwd, generation, currentCwd, currentGeneration).fallback
{
  match res {
    case TdiUnavailable(reason) =>
    case TdiResolved(bindingId, projection) =>
  }
}

// F5-d: a refusal is a typed result, never a fabricated successful process
// result: it carries no `TdiSpawn` constructor at all.
lemma F5_RefusalIsNotASpawn(reason: string, cwd: string, generation: int,
                            currentCwd: string, currentGeneration: int)
  ensures var r := TdiAttempt(TdiUnavailable(reason), cwd, generation, currentCwd, currentGeneration);
          !r.outcome.TdiSpawn?
{
}

// F5-e: an invalid projection entry is an explicit unavailable reason (checked
// BEFORE any resolution attempt), so a malformed admission cannot resolve.
lemma F5_InvalidProjectionEntryIsUnavailable(dirs: seq<string>, available: set<(string, string)>,
                                            reqs: seq<string>)
  ensures TdiResolveChecked(false, dirs, available, reqs)
        == TdiUnavailable("toolchain_projection_entry_invalid")
  ensures TdiIsUnavailable(TdiResolveChecked(false, dirs, available, reqs))
{
}

// ---------------------------------------------------------------------------
// Composition summary — the F1..F5 conjunction in one place
// ---------------------------------------------------------------------------

// A resolved bound context reaches exactly one launch whose prepared env is the
// frozen projection; every other reachable outcome is a typed refusal with zero
// spawns and no fallback.
lemma F1_F5_Composition(res: TdiOutcome, cwd: string, generation: int,
                        currentCwd: string, currentGeneration: int)
  ensures var r := TdiAttempt(res, cwd, generation, currentCwd, currentGeneration);
          (r.outcome.TdiRefuse? ==> r.spawns == 0) && !r.fallback
  ensures var r := TdiAttempt(res, cwd, generation, currentCwd, currentGeneration);
          r.outcome.TdiSpawn? ==> r.spawns == 1
  ensures var r := TdiAttempt(res, cwd, generation, currentCwd, currentGeneration);
          (r.outcome.TdiSpawn? &&
            r.outcome.prepared.envPath == (match res
              case TdiResolved(b, p) => p
              case TdiUnavailable(reason) => []))
            ==> r.spawns == 1
{
  match res {
    case TdiUnavailable(reason) =>
    case TdiResolved(bindingId, projection) =>
  }
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C1 — THE SUCCESSOR CONTRACT F01..F06
// ---------------------------------------------------------------------------
//
// WHY A SUCCESSOR LAYER AND NOT A REWRITE
// ---------------------------------------
// The F1..F5 contracts above describe the PREDECESSOR (parent TDI-01) seam,
// whose resolution was NAME-ONLY, MEMOISED-FOREVER and OPTIONAL at
// composition. That implementation was reviewed and found defective
// (P0.1/P0.2/P0.3), so parts of its contract are now SUPERSEDED for the
// configured managed lane:
//
//   * F1-e "EmptyRequirementsResolve" — an EMPTY required inventory resolved.
//     That is the R02 defect. It is retained above as the explicit, scoped
//     record of the predecessor semantics and is SUPERSEDED by F02 below: in
//     the configured managed lane an empty inventory can NEVER qualify.
//   * resolution checked only executable EXISTENCE + UNIQUENESS; F02 now
//     requires an EXACT observed identity match against a declared pin.
//   * resolution was memoised once per provider instance with no
//     revalidation; F03 now requires the bound snapshot to be invalidated by
//     an observed change of configuration revision or tool identity.
//
// The predecessor lemmas remain valid for the domain they state (name-level
// uniqueness, projection-wins-over-ambient, no-authority-granted, fail-closed
// refusal). They are NOT deleted and NOT promoted.
//
// ABSTRACTION BOUNDARY (what is NOT proved here)
// ----------------------------------------------
// The model decides over EXPLICIT OBSERVED FACTS supplied as inputs:
//   - `available` / `ident` : a host observation of which executables exist
//                             and which version identity each reports.
//   - `currentSignatures`   : a host observation of the bound executables'
//                             current stat identity.
//   - `host` / `managed`    : the OBSERVED outcome of each route.
// It does NOT prove that a file is immutable, that an OS permission bit means
// non-writability, how a version string is extracted, that a token matches the
// bytes on disk, or that a launch actually happened. Those are EXTERNAL OS
// PREMISES evidenced only by the receiving-boundary witnesses.

// One requirement carrying an EXACT expected identity. `expectedVersion == ""`
// denotes the explicitly UNPINNED legacy name-only lookup.
datatype TdiReq = TdiReq(tool: string, expectedVersion: string)

// An OBSERVED identity match for one candidate directory.
predicate TdiIdentityOk(ident: map<(string, string), string>, d: string, r: TdiReq) {
  r.expectedVersion == "" ||
  ((d, r.tool) in ident && ident[(d, r.tool)] == r.expectedVersion)
}

// EVERY candidate for the requirement must carry the pinned identity.
predicate TdiAllIdentitiesOk(ident: map<(string, string), string>, m: set<string>, r: TdiReq) {
  forall d :: d in m ==> TdiIdentityOk(ident, d, r)
}

// The tool names of the requirement sequence, in order.
function TdiNames(reqs: seq<TdiReq>): seq<string>
  decreases |reqs|
{
  if |reqs| == 0 then [] else [reqs[0].tool] + TdiNames(reqs[1..])
}

// The identity gate for the whole requirement sequence.
predicate TdiIdentitiesMatch(ident: map<(string, string), string>, dirs: seq<string>,
                             available: set<(string, string)>, reqs: seq<TdiReq>, i: nat)
  requires i <= |reqs|
  decreases |reqs| - i
{
  i == |reqs| || (
    var t := reqs[i];
    var m := Matches(dirs, available, t.tool);
    TdiAllIdentitiesOk(ident, m, t) && TdiIdentitiesMatch(ident, dirs, available, reqs, i + 1)
  )
}

// THE C1 RESOLUTION. Order of refusal mirrors the production resolver: EMPTY
// inventory first, then EMPTY projection, then the name-level uniqueness
// contract, then the EXACT identity pin. The name-level loop is REUSED from the
// predecessor (no second resolution authority).
function TdiResolveC1(dirs: seq<string>, available: set<(string, string)>,
                      ident: map<(string, string), string>,
                      reqs: seq<TdiReq>): TdiOutcome
{
  if |reqs| == 0 then
    TdiUnavailable("toolchain_required_inventory_empty")
  else if |dirs| == 0 then
    TdiUnavailable("toolchain_projection_empty")
  else
    match TdiResolve(dirs, available, TdiNames(reqs), 0)
      case TdiUnavailable(reason) => TdiUnavailable(reason)
      case TdiResolved(b, p) =>
        if TdiIdentitiesMatch(ident, dirs, available, reqs, 0) then
          TdiResolved(b, p)
        else
          TdiUnavailable("tool_identity_mismatch")
}

// F01 — THE COMPOSITION ROOT. A host may supply NO selection (an intentional
// out-of-scope / unconfigured lane) or a CONFIGURED selection. An absent
// selection is NEVER reported as configured success, and it is a DIFFERENT
// state from a configured-but-unavailable failure.
datatype TdiSelection =
  | TdiNoSelection
  | TdiSelected(dirs: seq<string>, reqs: seq<TdiReq>)

function TdiCompose(sel: TdiSelection, available: set<(string, string)>,
                    ident: map<(string, string), string>): TdiOutcome
{
  match sel
    case TdiNoSelection => TdiUnavailable("not_configured")
    case TdiSelected(dirs, reqs) => TdiResolveC1(dirs, available, ident, reqs)
}

// F01-a: an ABSENT selection never implies configured success.
lemma F01_AbsentSelectionIsNotConfiguredSuccess(available: set<(string, string)>,
                                                ident: map<(string, string), string>)
  ensures TdiIsUnavailable(TdiCompose(TdiNoSelection, available, ident))
  ensures !TdiIsResolved(TdiCompose(TdiNoSelection, available, ident))
{
}

// F01-b: the unconfigured lane is DISTINGUISHED from a configured failure —
// their outcomes differ, so a consumer cannot conflate "not configured" with
// "configured but unavailable".
lemma F01_UnconfiguredIsDistinctFromConfiguredFailure(available: set<(string, string)>,
                                                      ident: map<(string, string), string>)
  ensures TdiCompose(TdiNoSelection, available, ident)
        != TdiResolveC1([], available, ident, [TdiReq("node", "")])
{
}

// F01-c: a CONFIGURED selection is CARRIED to the resolution decision — the
// decision is a function of the selection, never of an ambient environment
// (no ambient input exists in this model at all).
lemma F01_ConfiguredSelectionIsCarried(dirs: seq<string>, reqs: seq<TdiReq>,
                                       available: set<(string, string)>,
                                       ident: map<(string, string), string>)
  ensures TdiCompose(TdiSelected(dirs, reqs), available, ident)
        == TdiResolveC1(dirs, available, ident, reqs)
{
}

// F02-a: an EMPTY required inventory can NEVER qualify a binding (supersedes
// F1-e for the configured managed lane).
lemma F02_EmptyInventoryCannotQualify(dirs: seq<string>, available: set<(string, string)>,
                                      ident: map<(string, string), string>)
  ensures TdiResolveC1(dirs, available, ident, [])
        == TdiUnavailable("toolchain_required_inventory_empty")
  ensures TdiIsUnavailable(TdiResolveC1(dirs, available, ident, []))
{
}

// F02-b: an EMPTY projection can NEVER qualify a binding.
lemma F02_EmptyProjectionCannotQualify(available: set<(string, string)>,
                                       ident: map<(string, string), string>,
                                       reqs: seq<TdiReq>)
  requires |reqs| > 0
  ensures TdiResolveC1([], available, ident, reqs) == TdiUnavailable("toolchain_projection_empty")
{
}

// Lemma: TdiNames preserves length and projects the tool name at each index.
lemma TdiNamesLength(reqs: seq<TdiReq>)
  ensures |TdiNames(reqs)| == |reqs|
  ensures forall k :: 0 <= k < |reqs| ==> TdiNames(reqs)[k] == reqs[k].tool
  decreases |reqs|
{
  if |reqs| > 0 {
    TdiNamesLength(reqs[1..]);
    assert TdiNames(reqs) == [reqs[0].tool] + TdiNames(reqs[1..]);
  }
}

// F02-c: a RESOLVED binding means the inventory was NONEMPTY, the projection
// was NONEMPTY, every requirement matched exactly once, AND every candidate
// carried its pinned identity.
lemma F02_ResolvedMeansPinnedUniqueInventory(dirs: seq<string>, available: set<(string, string)>,
                                             ident: map<(string, string), string>,
                                             reqs: seq<TdiReq>)
  requires TdiIsResolved(TdiResolveC1(dirs, available, ident, reqs))
  ensures |reqs| > 0 && |dirs| > 0
  ensures forall k :: 0 <= k < |reqs| ==> |Matches(dirs, available, reqs[k].tool)| == 1
  ensures TdiIdentitiesMatch(ident, dirs, available, reqs, 0)
{
  TdiNamesLength(reqs);
  F1_ResolvedMeansUniqueForAll(dirs, available, TdiNames(reqs), 0);
}

// F02-d: NON-VACUITY (positive) — exactly one candidate carrying the pinned
// identity DOES resolve.
lemma F02_Positive_UniquePinnedCandidateResolves(d: string, t: string, v: string)
  ensures TdiIsResolved(TdiResolveC1([d], {(d, t)}, map[(d, t) := v], [TdiReq(t, v)]))
{
  var reqs := [TdiReq(t, v)];
  assert TdiNames(reqs) == [t];
  assert Matches([d], {(d, t)}, t) == {d};
  assert TdiResolve([d], {(d, t)}, [t], 0) == TdiResolved("tb", [d]);
  assert TdiIdentityOk(map[(d, t) := v], d, TdiReq(t, v));
  assert TdiAllIdentitiesOk(map[(d, t) := v], {d}, TdiReq(t, v));
  assert TdiIdentitiesMatch(map[(d, t) := v], [d], {(d, t)}, reqs, 0);
}

// F02-e: NON-VACUITY (negative) — a candidate whose OBSERVED identity differs
// from a NONEMPTY declared pin CANNOT qualify, even though it is the unique
// executable of that name. (An EMPTY pin means the requirement is explicitly
// UNPINNED, so identity is deliberately not a constraint for it.)
lemma F02_Negative_WrongIdentityCannotQualify(d: string, t: string, v: string, observed: string)
  requires v != ""
  requires v != observed
  ensures TdiResolveC1([d], {(d, t)}, map[(d, t) := observed], [TdiReq(t, v)])
        == TdiUnavailable("tool_identity_mismatch")
{
  var reqs := [TdiReq(t, v)];
  assert TdiNames(reqs) == [t];
  assert Matches([d], {(d, t)}, t) == {d};
  assert TdiResolve([d], {(d, t)}, [t], 0) == TdiResolved("tb", [d]);
  assert !TdiIdentityOk(map[(d, t) := observed], d, TdiReq(t, v));
  assert !TdiAllIdentitiesOk(map[(d, t) := observed], {d}, TdiReq(t, v));
  assert !TdiIdentitiesMatch(map[(d, t) := observed], [d], {(d, t)}, reqs, 0);
}

// F02-f: a MISSING tool cannot qualify.
lemma F02_MissingToolCannotQualify(d: string, t: string)
  ensures TdiResolveC1([d], {}, map[], [TdiReq(t, "")]) == TdiUnavailable("tool_missing")
{
  assert Matches([d], {}, t) == {};
}

// F02-g: an AMBIGUOUS (shadowed) tool cannot qualify even when BOTH candidates
// carry the pinned identity — the shadow is refused rather than ordered.
lemma F02_AmbiguousCannotQualify(d1: string, d2: string, t: string, v: string)
  requires d1 != d2
  ensures TdiResolveC1([d1, d2], {(d1, t), (d2, t)}, map[(d1, t) := v, (d2, t) := v],
                       [TdiReq(t, v)]) == TdiUnavailable("tool_ambiguous")
{
  assert Matches([d1, d2], {(d1, t), (d2, t)}, t) == {d1, d2};
}

// ---------------------------------------------------------------------------
// F03 — FRESHNESS: a bound snapshot may be reused only for the SAME revision
// and unchanged observed identity
// ---------------------------------------------------------------------------

// A previously bound snapshot: the configuration revision it was bound under,
// and the observed stat identity of each bound executable.
datatype TdiBound = TdiBound(revision: string, signatures: seq<string>)

function TdiReusable(b: TdiBound, currentRevision: string, currentSignatures: seq<string>): bool {
  b.revision == currentRevision && b.signatures == currentSignatures
}

// F03-a: a changed configuration revision invalidates reuse.
lemma F03_ChangedRevisionInvalidatesReuse(b: TdiBound, currentRevision: string,
                                          currentSignatures: seq<string>)
  requires b.revision != currentRevision
  ensures !TdiReusable(b, currentRevision, currentSignatures)
{
}

// F03-b: an observed change of tool identity invalidates reuse — this is the
// R04 defect (a removed/replaced executable kept returning the stale binding).
lemma F03_ChangedIdentityInvalidatesReuse(b: TdiBound, currentRevision: string,
                                          currentSignatures: seq<string>)
  requires b.signatures != currentSignatures
  ensures !TdiReusable(b, currentRevision, currentSignatures)
{
}

// F03-c: NON-VACUITY (positive) — an unchanged binding IS reusable.
lemma F03_Positive_UnchangedBindingReusable(b: TdiBound, currentRevision: string,
                                            currentSignatures: seq<string>)
  requires b.revision == currentRevision && b.signatures == currentSignatures
  ensures TdiReusable(b, currentRevision, currentSignatures)
{
}

// The C1 readiness verdict. Positive readiness requires ALL of: a resolved
// binding, an ACTUAL observation, a CURRENT generation AND a REUSABLE binding.
function TdiReadinessC1(res: TdiOutcome, p: TdiPrepared, currentGeneration: int, observed: bool,
                        b: TdiBound, currentRevision: string,
                        currentSignatures: seq<string>): TdiReadinessVerdict
{
  if TdiIsUnavailable(res) then
    TdiKnownUnavailable
  else if observed && p.generation == currentGeneration &&
          TdiReusable(b, currentRevision, currentSignatures) then
    TdiReady
  else
    TdiUnknown
}

// F03-d: a STALE receipt cannot preserve ready authority — an observed change
// or an invalidated revision can never yield TdiReady.
lemma F03_StaleReceiptCannotKeepReadyAuthority(res: TdiOutcome, p: TdiPrepared, currentGeneration: int,
                                               observed: bool, b: TdiBound, currentRevision: string,
                                               currentSignatures: seq<string>)
  requires p.generation != currentGeneration || !TdiReusable(b, currentRevision, currentSignatures)
  ensures TdiReadinessC1(res, p, currentGeneration, observed, b, currentRevision, currentSignatures)
        != TdiReady
{
}

// F03-e: NON-VACUITY (positive) — a current, observed, reusable binding DOES
// reach TdiReady for a resolved binding.
lemma F03_Positive_CurrentBindingIsReady(bindingId: string, projection: seq<string>, cwd: string,
                                         generation: int, b: TdiBound, rev: string,
                                         sigs: seq<string>)
  requires b.revision == rev && b.signatures == sigs
  ensures TdiReadinessC1(TdiResolved(bindingId, projection),
                         TdiPrepare(bindingId, projection, cwd, generation),
                         generation, true, b, rev, sigs) == TdiReady
{
}

// ---------------------------------------------------------------------------
// F04 — PARITY: host verification and managed readiness correspond ONLY when
// both routes observed the same toolchain identity
// ---------------------------------------------------------------------------

// One route's OBSERVED outcome: whether the tool was available there, and the
// identity it observed.
datatype TdiRoute = TdiRoute(available: bool, identity: string)

// Parity requires BOTH routes to have observed an available tool AND the two
// observed identities to be equal. It is never inferred from a path string.
function TdiParity(host: TdiRoute, managed: TdiRoute): bool {
  host.available && managed.available && host.identity == managed.identity
}

// F04-a: host-only success is NOT parity — a host receipt cannot certify a
// managed route that observed nothing.
lemma F04_HostOnlySuccessIsNotParity(host: TdiRoute, managed: TdiRoute)
  requires host.available && !managed.available
  ensures !TdiParity(host, managed)
{
}

// F04-b: two observed but DIFFERENT identities are NOT parity — no false
// readiness from a matching path or name.
lemma F04_DifferingIdentityIsNotParity(host: TdiRoute, managed: TdiRoute)
  requires host.identity != managed.identity
  ensures !TdiParity(host, managed)
{
}

// F04-c: parity implies both routes observed an available tool and agreed.
lemma F04_ParityImpliesBothObserved(host: TdiRoute, managed: TdiRoute)
  ensures TdiParity(host, managed) ==> (host.available && managed.available &&
          host.identity == managed.identity)
{
}

// F04-d: NON-VACUITY (positive) — identical observed identities ARE parity.
lemma F04_Positive_SameIdentityIsParity(v: string)
  ensures TdiParity(TdiRoute(true, v), TdiRoute(true, v))
{
}

// ---------------------------------------------------------------------------
// F05 — PROJECTION / LAUNCH: an unavailable binding prevents preparation and
// spawn, and a denial has NO fallback
// ---------------------------------------------------------------------------

// F05-a: an identity-mismatched binding refuses BEFORE any spawn, with no
// fallback and no ambient retry.
lemma F05_IdentityMismatchRefusesWithoutSpawn(d: string, t: string, v: string, observed: string,
                                              cwd: string, generation: int)
  requires v != ""
  requires v != observed
  ensures var res := TdiResolveC1([d], {(d, t)}, map[(d, t) := observed], [TdiReq(t, v)]);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          r.spawns == 0 && !r.fallback && !r.outcome.TdiSpawn?
{
  F02_Negative_WrongIdentityCannotQualify(d, t, v, observed);
  var res := TdiResolveC1([d], {(d, t)}, map[(d, t) := observed], [TdiReq(t, v)]);
  assert res == TdiUnavailable("tool_identity_mismatch");
}

// F05-b: an EMPTY-inventory binding refuses before any spawn.
lemma F05_EmptyInventoryRefusesWithoutSpawn(dirs: seq<string>, available: set<(string, string)>,
                                            ident: map<(string, string), string>,
                                            cwd: string, generation: int)
  ensures var res := TdiResolveC1(dirs, available, ident, []);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          r.spawns == 0 && !r.fallback && !r.outcome.TdiSpawn?
{
}

// F05-c: an invalid/unsafe projection entry refuses before any resolution, so
// it can never reach preparation or spawn.
lemma F05_InvalidProjectionRefusesWithoutSpawn(dirs: seq<string>, available: set<(string, string)>,
                                               reqs: seq<string>, cwd: string, generation: int)
  ensures var res := TdiResolveChecked(false, dirs, available, reqs);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          r.spawns == 0 && !r.fallback && !r.outcome.TdiSpawn?
{
  F5_InvalidProjectionEntryIsUnavailable(dirs, available, reqs);
}

// F05-d: a resolved, pinned, uniquely-identified binding DOES reach exactly one
// spawn whose prepared lookup path IS the frozen projection (conditional
// progress — reachability of the launch, not OS execution success).
lemma F05_Positive_PinnedBindingReachesReceiver(d: string, t: string, v: string, cwd: string,
                                                generation: int)
  ensures var res := TdiResolveC1([d], {(d, t)}, map[(d, t) := v], [TdiReq(t, v)]);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          r.spawns == 1 && r.outcome.TdiSpawn? && r.outcome.prepared.envPath == [d] && !r.fallback
{
  F02_Positive_UniquePinnedCandidateResolves(d, t, v);
  // The CONCRETE resolved value (not merely that it is resolved): the binding
  // id is `tb` and the projection is exactly the admitted `[d]`.
  assert TdiNames([TdiReq(t, v)]) == [t];
  assert TdiResolve([d], {(d, t)}, [t], 0) == TdiResolved("tb", [d]);
  assert TdiIdentitiesMatch(map[(d, t) := v], [d], {(d, t)}, [TdiReq(t, v)], 0);
  assert TdiResolveC1([d], {(d, t)}, map[(d, t) := v], [TdiReq(t, v)]) == TdiResolved("tb", [d]);
  // Then the single prepared launch carries that projection.
  var res := TdiResolved("tb", [d]);
  var r := TdiAttempt(res, cwd, generation, cwd, generation);
  assert r.spawns == 1 && r.outcome.TdiSpawn? && r.outcome.prepared.envPath == [d] && !r.fallback;
}

// ---------------------------------------------------------------------------
// F06 — CONSERVATION: dependency injection adds no capability, permission,
// sandbox mode or lifecycle authority, and a receipt never turns unavailable
// into success
// ---------------------------------------------------------------------------

// F06-a: the resolved/refused decision confers NO new authority.
lemma F06_DiAddsNoAuthority(g: set<string>, sel: TdiSelection,
                            available: set<(string, string)>,
                            ident: map<(string, string), string>)
  ensures TdiGrantsAfter(g, TdiCompose(sel, available, ident)) == g
{
  F4_NoAuthorityGranted(g, TdiCompose(sel, available, ident));
}

// F06-b: the sandbox mode is ORTHOGONAL to the projection: the projection
// decision never changes the sandbox mode value it is given.
function TdiSandboxModeAfter(mode: string, res: TdiOutcome): string { mode }

lemma F06_ProjectionIsOrthogonalToSandboxMode(mode: string, res: TdiOutcome)
  ensures TdiSandboxModeAfter(mode, res) == mode
{
}

// F06-c: a receipt NEVER turns an unavailable binding into success — the
// unavailable branch is always TdiKnownUnavailable, for every observation,
// generation, revision and signature combination.
lemma F06_ReceiptNeverTurnsUnavailableIntoSuccess(reason: string, p: TdiPrepared, generation: int,
                                                  observed: bool, b: TdiBound, rev: string,
                                                  sigs: seq<string>)
  ensures TdiReadinessC1(TdiUnavailable(reason), p, generation, observed, b, rev, sigs)
        == TdiKnownUnavailable
{
}

// F06-d: an UNOBSERVED claim can never manufacture readiness in the C1
// readiness either.
lemma F06_UnobservedCannotBeReady(bindingId: string, projection: seq<string>, cwd: string,
                                  generation: int, b: TdiBound, rev: string, sigs: seq<string>)
  ensures TdiReadinessC1(TdiResolved(bindingId, projection),
                         TdiPrepare(bindingId, projection, cwd, generation),
                         generation, false, b, rev, sigs) != TdiReady
{
}

// F06-e: NON-VACUITY (positive) — a SUCCESSFULLY resolved selection still
// confers no authority: the granted set is unchanged after a resolved binding.
lemma F06_Positive_ResolvedSelectionGrantsNothing(g: set<string>, dirs: seq<string>,
                                                   available: set<(string, string)>,
                                                   ident: map<(string, string), string>,
                                                   reqs: seq<TdiReq>)
  requires TdiIsResolved(TdiCompose(TdiSelected(dirs, reqs), available, ident))
  ensures TdiGrantsAfter(g, TdiCompose(TdiSelected(dirs, reqs), available, ident)) == g
{
  F4_NoAuthorityGranted(g, TdiCompose(TdiSelected(dirs, reqs), available, ident));
}

// ---------------------------------------------------------------------------
// C03 PROJECTION SAFETY — decision over EXPLICIT OBSERVED FACTS
// ---------------------------------------------------------------------------
// ABSTRACTION BOUNDARY: the model does NOT axiomatize filesystem immutability,
// OS permissions, symlink resolution or version extraction. Each field below is
// an OBSERVED fact supplied by the caller. The model proves only that a
// projection is accepted iff EVERY observed fact holds — the production resolver
// observes those facts itself (canonical target, separator-free, absolute,
// no duplicate/alias target, trusted directory) and reports its own reasons.
datatype TdiProjFacts = TdiProjFacts(
  canonical: bool,
  nonEmpty: bool,
  separatorFree: bool,
  absolute: bool,
  noAlias: bool,
  trusted: bool
)

predicate TdiProjectionAccepted(f: TdiProjFacts) {
  f.canonical && f.nonEmpty && f.separatorFree && f.absolute && f.noAlias && f.trusted
}

// F05-b: acceptance is CONJUNCTIVE — an accepted projection has every fact true.
lemma F05_ProjectionAcceptanceIsConjunctive(f: TdiProjFacts)
  requires TdiProjectionAccepted(f)
  ensures f.canonical && f.nonEmpty && f.separatorFree && f.absolute && f.noAlias && f.trusted
{
}

// F05-c: NON-VACUITY (negative) — a single unsafe observed fact (here the
// world-writable / untrusted directory case) makes the projection NOT accepted.
lemma F05_ProjectionUntrustedIsRejected(canonical: bool, nonEmpty: bool, separatorFree: bool,
                                        absolute: bool, noAlias: bool)
  ensures !TdiProjectionAccepted(
            TdiProjFacts(canonical, nonEmpty, separatorFree, absolute, noAlias, false))
{
}

// F05-d: NON-VACUITY (positive) — the all-good observed fact set IS accepted.
lemma F05_ProjectionAllGoodIsAccepted()
  ensures TdiProjectionAccepted(TdiProjFacts(true, true, true, true, true, true))
{
}

// ---------------------------------------------------------------------------
// F01..F06 COMPOSITION SUMMARY — the whole successor conjunction in one place
// ---------------------------------------------------------------------------

// Whatever the observed state, a configured selection NEVER acquires a
// fallback, and an unavailable one yields a typed refusal with ZERO spawns.
lemma F01_F06_Composition(dirs: seq<string>, available: set<(string, string)>,
                          ident: map<(string, string), string>, reqs: seq<TdiReq>,
                          cwd: string, generation: int)
  ensures var res := TdiCompose(TdiSelected(dirs, reqs), available, ident);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          (TdiIsUnavailable(res) ==> r.spawns == 0 && !r.outcome.TdiSpawn?)
  ensures var res := TdiCompose(TdiSelected(dirs, reqs), available, ident);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          !r.fallback
{
  var res := TdiCompose(TdiSelected(dirs, reqs), available, ident);
  F5_NoFallbackIsRepresentable(res, cwd, generation, cwd, generation);
  if TdiIsUnavailable(res) {
    var reason :| res == TdiUnavailable(reason);
    F5_RefusalIsNotASpawn(reason, cwd, generation, cwd, generation);
  }
}
// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C3 — THE OPERATOR CONFIGURATION ORIGIN (F01)
// ---------------------------------------------------------------------------
// SUPERSESSION NOTE. The C1 layer above modeled a host that hands the resolver
// a `TdiSelection` (present or absent). C3 delivers the ACTUAL production
// origin — apps/vscode/src/sdk/trusted-toolchain-configuration.ts — whose
// outcome is a THREE-WAY deterministic decode of the operator-owned
// configuration (selector `CLINEMM_TRUSTED_TOOLCHAIN_CONFIGURATION` -> absolute
// JSON path). The C1 `TdiSelection` contract is CONSERVED and REUSED below; the
// origin only decides WHICH selection reaches it. Nothing here widens it.
//
//   configured    a well-formed operator selection (projection, pins, revision)
//   unconfigured  the INTENTIONAL legacy ambient lane — no pinned injection is
//                 claimed, and it is an explicit unavailable result, never a
//                 resolved binding
//   invalid       a selector was set but the configuration is unreadable,
//                 malformed or unpinned: FAIL-CLOSED with an EMPTY required
//                 inventory, so the receiving seam REFUSES rather than silently
//                 inheriting ambient lookup
datatype TdiOrigin =
  | TdiOriginConfigured(dirs: seq<string>, reqs: seq<TdiReq>, revision: string)
  | TdiOriginUnconfigured
  | TdiOriginInvalid(reason: string, revision: string)

function TdiComposeOrigin(o: TdiOrigin, available: set<(string, string)>,
                          ident: map<(string, string), string>): TdiOutcome
{
  match o
    case TdiOriginConfigured(dirs, reqs, revision) =>
      TdiResolveC1(dirs, available, ident, reqs)
    case TdiOriginUnconfigured =>
      TdiUnavailable("not_configured")
    case TdiOriginInvalid(reason, revision) =>
      TdiResolveC1([], available, ident, [])
}

// F01-C3-a: an INVALID origin is FAIL-CLOSED — the empty required inventory can
// never resolve, so a malformed operator configuration refuses instead of
// inheriting ambient lookup.
lemma F01C3_InvalidOriginIsFailClosed(available: set<(string, string)>,
                                      ident: map<(string, string), string>,
                                      reason: string, revision: string)
  ensures TdiComposeOrigin(TdiOriginInvalid(reason, revision), available, ident)
        == TdiUnavailable("toolchain_required_inventory_empty")
  ensures TdiIsUnavailable(TdiComposeOrigin(TdiOriginInvalid(reason, revision), available, ident))
{
  F02_EmptyInventoryCannotQualify([], available, ident);
}

// F01-C3-b: the INVALID outcome is DISTINCT from the intentional unconfigured
// lane, so no consumer can conflate "malformed configuration" with "nothing
// provisioned".
lemma F01C3_InvalidIsDistinctFromUnconfigured(available: set<(string, string)>,
                                              ident: map<(string, string), string>,
                                              reason: string, revision: string)
  ensures TdiComposeOrigin(TdiOriginInvalid(reason, revision), available, ident)
        != TdiComposeOrigin(TdiOriginUnconfigured, available, ident)
{
  F01C3_InvalidOriginIsFailClosed(available, ident, reason, revision);
}

// F01-C3-c: ABSENT configured authority never qualifies — the unconfigured lane
// is an explicit, typed unavailable result and never a resolved binding.
lemma F01C3_UnconfiguredNeverQualifies(available: set<(string, string)>,
                                       ident: map<(string, string), string>)
  ensures TdiComposeOrigin(TdiOriginUnconfigured, available, ident)
        == TdiUnavailable("not_configured")
  ensures !TdiIsResolved(TdiComposeOrigin(TdiOriginUnconfigured, available, ident))
{
}


// F01-C3-d: a CONFIGURED origin is CARRIED verbatim to the ONE authoritative
// resolver — the receiving decision is a function of the operator selection,
// never of an ambient environment (no ambient input exists in this model).
lemma F01C3_ConfiguredOriginIsCarried(dirs: seq<string>, reqs: seq<TdiReq>,
                                      revision: string,
                                      available: set<(string, string)>,
                                      ident: map<(string, string), string>)
  ensures TdiComposeOrigin(TdiOriginConfigured(dirs, reqs, revision), available, ident)
        == TdiResolveC1(dirs, available, ident, reqs)
{
}

// F01-C3-e: NON-VACUITY (positive) — a configured, pinned, uniquely present
// requirement DOES resolve through the real origin.
lemma F01C3_Positive_ConfiguredOriginResolves(d: string, t: string, v: string,
                                              revision: string)
  ensures TdiIsResolved(TdiComposeOrigin(TdiOriginConfigured([d], [TdiReq(t, v)], revision),
                                         {(d, t)}, map[(d, t) := v]))
{
  F02_Positive_UniquePinnedCandidateResolves(d, t, v);
}

// F06-C3: the configuration origin confers NO authority.
lemma F06C3_OriginGrantsNothing(g: set<string>, o: TdiOrigin,
                                available: set<(string, string)>,
                                ident: map<(string, string), string>)
  ensures TdiGrantsAfter(g, TdiComposeOrigin(o, available, ident)) == g
{
  F4_NoAuthorityGranted(g, TdiComposeOrigin(o, available, ident));
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C3 — ONE SHARED RECEIVING BINDING (F04)
// ---------------------------------------------------------------------------
// A readiness observation is taken in a CONCRETE receiving binding: the opaque
// host-minted effective-context identity, the trusted configuration revision,
// and the identity the producer actually observed. The consumer accepts it ONLY
// when it currently resolves the SAME binding, the SAME revision and the SAME
// observed identity. A label, a host-only success or an older revision is never
// accepted.
datatype TdiReceiptC3 = TdiReceiptC3(
  binding: string,
  revision: string,
  observedIdentity: string)

predicate TdiReceiptAcceptedC3(r: TdiReceiptC3, currentBinding: string,
                               currentRevision: string,
                               currentObservedIdentity: string) {
  r.binding == currentBinding && r.revision == currentRevision &&
  r.observedIdentity == currentObservedIdentity
}

// F04-C3-a: a receipt taken in a DIFFERENT receiving binding (including a
// host-only one that carries no receiving binding at all) is never accepted.
lemma F04C3_DifferentBindingNotAccepted(r: TdiReceiptC3, currentBinding: string,
                                        currentRevision: string,
                                        currentObservedIdentity: string)
  requires r.binding != currentBinding
  ensures !TdiReceiptAcceptedC3(r, currentBinding, currentRevision, currentObservedIdentity)
{
}

// F04-C3-b: a receipt recorded under an OLDER configuration revision is never
// accepted by a successor.
lemma F04C3_StaleRevisionNotAccepted(r: TdiReceiptC3, currentBinding: string,
                                     currentRevision: string,
                                     currentObservedIdentity: string)
  requires r.revision != currentRevision
  ensures !TdiReceiptAcceptedC3(r, currentBinding, currentRevision, currentObservedIdentity)
{
}

// F04-C3-c: an observation of a DIFFERENT identity than the one the consumer
// currently resolves is never accepted — a replaced executable cannot be
// qualified by the observation of its predecessor.
lemma F04C3_DifferentIdentityNotAccepted(r: TdiReceiptC3, currentBinding: string,
                                         currentRevision: string,
                                         currentObservedIdentity: string)
  requires r.observedIdentity != currentObservedIdentity
  ensures !TdiReceiptAcceptedC3(r, currentBinding, currentRevision, currentObservedIdentity)
{
}

// F04-C3-d: NON-VACUITY (positive) — the SAME binding, revision and observed
// identity IS accepted.
lemma F04C3_Positive_SharedBindingAccepted(b: string, rev: string, v: string)
  ensures TdiReceiptAcceptedC3(TdiReceiptC3(b, rev, v), b, rev, v)
{
}

// F01-C3..F06-C3 COMPOSITION SUMMARY: whatever the origin decided, an
// unavailable outcome yields ZERO spawns and no fallback.
lemma F01C3_F06C3_Composition(o: TdiOrigin, available: set<(string, string)>,
                              ident: map<(string, string), string>,
                              cwd: string, generation: int)
  ensures var res := TdiComposeOrigin(o, available, ident);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          !r.fallback
  ensures var res := TdiComposeOrigin(o, available, ident);
          var r := TdiAttempt(res, cwd, generation, cwd, generation);
          (TdiIsUnavailable(res) ==> r.spawns == 0 && !r.outcome.TdiSpawn?)
{
  var res := TdiComposeOrigin(o, available, ident);
  F5_NoFallbackIsRepresentable(res, cwd, generation, cwd, generation);
  if TdiIsUnavailable(res) {
    var reason :| res == TdiUnavailable(reason);
    F5_RefusalIsNotASpawn(reason, cwd, generation, cwd, generation);
  }
}


// ---------------------------------------------------------------------------
// ACT-CLINEMM-TDI-01-C3 — PINNED (VERSION + CONTENT) REQUIREMENT RESOLUTION
// ---------------------------------------------------------------------------
// The C1 TdiResolveC1 layer pins the OBSERVABLE VERSION only. The C2 repair
// made a configured requirement pin BOTH the exact observable version AND the
// exact executable CONTENT identity (SHA-256), and made an UNPINNED requirement
// an explicit refusal (`tool_requirement_unpinned`). This layer mirrors the
// production loop order exactly and returns the SAME bounded reason tokens the
// production resolver reports (without the `:tool` suffix, which the
// correspondence comparator normalizes identically on both sides):
//
//   empty inventory -> empty projection -> (per requirement)
//   missing -> ambiguous -> unpinned -> content mismatch -> version mismatch
//
// ABSTRACTION BOUNDARY: `content` and `version` are EXPLICIT OBSERVED FACTS.
// The model does not compute a digest and does not run a probe.
datatype TdiReqC3 = TdiReqC3(tool: string, expectedVersion: string, expectedIdentity: string)

function TdiCountMatches(dirs: seq<string>, available: set<(string, string)>, tool: string): nat
  decreases |dirs|
{
  if |dirs| == 0 then 0
  else (if (dirs[0], tool) in available then 1 else 0) + TdiCountMatches(dirs[1..], available, tool)
}

function TdiFirstMatch(dirs: seq<string>, available: set<(string, string)>, tool: string): string
  requires TdiCountMatches(dirs, available, tool) > 0
  decreases |dirs|
{
  if (dirs[0], tool) in available then dirs[0] else TdiFirstMatch(dirs[1..], available, tool)
}

function TdiObservedFact(m: map<(string, string), string>, d: string, t: string): string {
  if (d, t) in m then m[(d, t)] else ""
}

function TdiResolveC3(dirs: seq<string>, available: set<(string, string)>,
                      content: map<(string, string), string>,
                      version: map<(string, string), string>,
                      reqs: seq<TdiReqC3>, i: nat): TdiOutcome
  decreases |reqs| - i
{
  if |reqs| == 0 then TdiUnavailable("toolchain_required_inventory_empty")
  else if |dirs| == 0 then TdiUnavailable("toolchain_projection_empty")
  else if i >= |reqs| then TdiResolved("tb", dirs)
  else
    var r := reqs[i];
    var n := TdiCountMatches(dirs, available, r.tool);
    if n == 0 then TdiUnavailable("tool_missing")
    else if n > 1 then TdiUnavailable("tool_ambiguous")
    else if r.expectedVersion == "" || r.expectedIdentity == "" then
      TdiUnavailable("tool_requirement_unpinned")
    else
      var d := TdiFirstMatch(dirs, available, r.tool);
      if TdiObservedFact(content, d, r.tool) != r.expectedIdentity then
        TdiUnavailable("tool_content_mismatch")
      else if TdiObservedFact(version, d, r.tool) != r.expectedVersion then
        TdiUnavailable("tool_identity_mismatch")
      else TdiResolveC3(dirs, available, content, version, reqs, i + 1)
}

// F02-C3: an UNPINNED requirement is refused (the C2 supersession of the C1
// unpinned-legacy semantics).
lemma F02C3_UnpinnedIsRefused(d: string, t: string, verOk: string, idOk: string)
  requires verOk != "" && idOk != ""
  ensures TdiResolveC3([d], {(d, t)}, map[(d, t) := idOk], map[(d, t) := verOk],
                       [TdiReqC3(t, "", idOk)], 0) == TdiUnavailable("tool_requirement_unpinned")
  ensures TdiResolveC3([d], {(d, t)}, map[(d, t) := idOk], map[(d, t) := verOk],
                       [TdiReqC3(t, verOk, "")], 0) == TdiUnavailable("tool_requirement_unpinned")
{
  assert TdiCountMatches([d], {(d, t)}, t) == 1;
}

// F02-C3: a SAME-VERSION, WRONG-CONTENT candidate cannot qualify.
lemma F02C3_WrongContentIsRefused(d: string, t: string, ver: string, idOk: string, idWrong: string)
  requires ver != "" && idOk != ""
  requires idWrong != idOk
  ensures TdiResolveC3([d], {(d, t)}, map[(d, t) := idWrong], map[(d, t) := ver],
                       [TdiReqC3(t, ver, idOk)], 0) == TdiUnavailable("tool_content_mismatch")
{
  assert TdiCountMatches([d], {(d, t)}, t) == 1;
  assert TdiFirstMatch([d], {(d, t)}, t) == d;
  assert TdiObservedFact(map[(d, t) := idWrong], d, t) == idWrong;
}

// F02-C3: a matching content with a WRONG OBSERVED VERSION cannot qualify.
lemma F02C3_WrongVersionIsRefused(d: string, t: string, verOk: string, verWrong: string, id: string)
  requires verOk != "" && id != ""
  requires verWrong != verOk
  ensures TdiResolveC3([d], {(d, t)}, map[(d, t) := id], map[(d, t) := verWrong],
                       [TdiReqC3(t, verOk, id)], 0) == TdiUnavailable("tool_identity_mismatch")
{
  assert TdiCountMatches([d], {(d, t)}, t) == 1;
  assert TdiFirstMatch([d], {(d, t)}, t) == d;
  assert TdiObservedFact(map[(d, t) := id], d, t) == id;
  assert TdiObservedFact(map[(d, t) := verWrong], d, t) == verWrong;
}

// F02-C3: NON-VACUITY (positive) — an exact version AND content match resolves.
lemma F02C3_Positive_ExactPinsResolve(d: string, t: string, ver: string, id: string)
  requires ver != "" && id != ""
  ensures TdiResolveC3([d], {(d, t)}, map[(d, t) := id], map[(d, t) := ver],
                       [TdiReqC3(t, ver, id)], 0) == TdiResolved("tb", [d])
{
  assert TdiCountMatches([d], {(d, t)}, t) == 1;
  assert TdiFirstMatch([d], {(d, t)}, t) == d;
  assert TdiObservedFact(map[(d, t) := id], d, t) == id;
  assert TdiObservedFact(map[(d, t) := ver], d, t) == ver;
}

// ===========================================================================
// ACT-CLINEMM-TDI-01-C4 — RECEIVING-BINDING FRESHNESS (F03/F04)
// ===========================================================================
//
// The C4 defect (P0-FRESH): the configured execution-environment provider
// MEMOISED its first resolved-or-unavailable result and thereafter never
// re-observed the CURRENT authoritative C2 resolution. A lookup symlink
// retarget left the MANAGED resolution refused (`tool_content_mismatch`) while
// the configured verification environment kept replaying the STALE effective
// binding.
//
// This additive layer models the FRESHNESS-AWARE effective-context provider
// (`execution-context-binding.ts` observeConfiguredEnvironment branch) as an
// explicit state transition over the CURRENT authoritative observation.
//
// ABSTRACTION BOUNDARY (explicit): the observation `TdiAuthObs` is an EXPLICIT
// OBSERVED INPUT — the current authoritative resolution the host's C2 resolver
// returns. The model does NOT prove filesystem immutability, symlink-retarget
// detection, digest matching or OS confinement (those are the C2 resolver's own
// observed facts and the receiving-boundary witnesses). It proves ONLY that,
// GIVEN the current observed authoritative decision, the effective binding and
// receipt decisions are what the contract requires.
//
// A current authoritative observation: the C2 resolution is either a valid
// opaque identity (`tb:<n>`) or an explicit unavailable reason.
datatype TdiAuthObs =
  | TdiAuthResolved(identity: string)
  | TdiAuthUnavailable(reason: string)

// The provider's effective-context state: the authoritative identity it is
// currently KEYED to ("" = none), the effective binding id it exposes (0 =
// none; the opaque `ee:<n>` token) and its monotone mint counter.
datatype TdiEffState = TdiEffState(
  identity: string,
  binding: nat,
  nextId: nat)

// The effective-context resolution the provider returns.
datatype TdiEffectiveBinding =
  | TdiEffResolved(binding: nat, identity: string)
  | TdiEffUnavailable(reason: string)

// A well-formed provider state: an empty identity iff no binding is exposed,
// and the exposed binding is never ahead of the mint counter (so a fresh mint
// strictly exceeds the current binding).
predicate TdiWellFormed(st: TdiEffState) {
  (st.binding == 0 ==> st.identity == "") &&
  st.binding <= st.nextId
}

// The effective binding id of a resolution (0 when unavailable).
function TdiEffBindingId(e: TdiEffectiveBinding): nat {
  match e
    case TdiEffResolved(b, _) => b
    case TdiEffUnavailable(_) => 0
}

// THE FRESHNESS-AWARE TRANSITION (mirrors the production observeConfiguredEnvironment
// branch exactly):
//   - an UNAVAILABLE current observation returns explicit unavailable AND
//     invalidates any previously valid effective binding (state reset);
//   - an UNCHANGED current identity keeps the SAME effective binding (stable);
//   - a NEW (or recovered) current identity MINTS a NEW effective binding.
function TdiObserveEffective(st: TdiEffState, obs: TdiAuthObs): (TdiEffState, TdiEffectiveBinding)
{
  match obs
    case TdiAuthUnavailable(reason) =>
      (TdiEffState("", 0, st.nextId), TdiEffUnavailable(reason))
    case TdiAuthResolved(identity) =>
      if st.identity == identity && st.binding != 0 then
        (st, TdiEffResolved(st.binding, identity))
      else
        var b := st.nextId + 1;
        (TdiEffState(identity, b, b), TdiEffResolved(b, identity))
}

// Convenience projections of the transition (used to keep lemmas readable).
function TdiStepState(st: TdiEffState, obs: TdiAuthObs): TdiEffState {
  TdiObserveEffective(st, obs).0
}
function TdiStepBinding(st: TdiEffState, obs: TdiAuthObs): TdiEffectiveBinding {
  TdiObserveEffective(st, obs).1
}

// Recovery = unavailable, then the identity returns. Uses the SAME transition
// twice, so the model states "recovery mints a NEW identity" literally.
function TdiRecoverState(st: TdiEffState, identity: string, reason: string): TdiEffState {
  TdiStepState(TdiStepState(st, TdiAuthUnavailable(reason)), TdiAuthResolved(identity))
}
function TdiRecoverBinding(st: TdiEffState, identity: string, reason: string): TdiEffectiveBinding {
  TdiStepBinding(TdiStepState(st, TdiAuthUnavailable(reason)), TdiAuthResolved(identity))
}

// A readiness receipt bound to a concrete effective binding, revision and
// observed identity. Accepted ONLY when the consumer currently resolves the
// SAME binding, revision and observed identity.
datatype TdiReceiptC4 = TdiReceiptC4(
  binding: nat,
  revision: string,
  observedIdentity: string)

predicate TdiReceiptAcceptedC4(r: TdiReceiptC4, currentBinding: nat,
                               currentRevision: string,
                               currentObservedIdentity: string) {
  r.binding == currentBinding && r.revision == currentRevision &&
  r.observedIdentity == currentObservedIdentity
}

// ---- F03-C4 — FRESHNESS OF THE EFFECTIVE-CONTEXT BINDING --------------------

// F03-C4-a (NEGATIVE — retarget): a CURRENT unavailable observation returns an
// explicit unavailable resolution (never a stale resolved environment) and
// invalidates any previously valid effective binding.
lemma F03C4_UnavailableInvalidatesEffectiveBinding(st: TdiEffState, reason: string)
  requires TdiWellFormed(st)
  ensures TdiStepBinding(st, TdiAuthUnavailable(reason)) == TdiEffUnavailable(reason)
  ensures TdiStepState(st, TdiAuthUnavailable(reason)).binding == 0
  ensures TdiStepState(st, TdiAuthUnavailable(reason)).identity == ""
  ensures TdiEffBindingId(TdiStepBinding(st, TdiAuthUnavailable(reason))) == 0
{
}

// F03-C4-b (NEGATIVE — superseded/new authority): a NEW authoritative identity
// mints a NEW effective binding, so an old receipt cannot be reused.
lemma F03C4_NewIdentityMintsNewBinding(st: TdiEffState, identity: string)
  requires TdiWellFormed(st)
  requires st.identity != identity || st.binding == 0
  ensures TdiStepBinding(st, TdiAuthResolved(identity)) == TdiEffResolved(st.nextId + 1, identity)
  ensures TdiStepState(st, TdiAuthResolved(identity)).binding == st.nextId + 1
  ensures TdiEffBindingId(TdiStepBinding(st, TdiAuthResolved(identity))) != st.binding
{
}

// F03-C4-c (POSITIVE — unchanged stability): the SAME valid current identity
// keeps the SAME effective binding (no gratuitous new identity per call).
lemma F03C4_Positive_UnchangedIdentityKeepsStableBinding(st: TdiEffState, identity: string)
  requires TdiWellFormed(st)
  requires st.identity == identity && st.binding != 0
  ensures TdiStepBinding(st, TdiAuthResolved(identity)) == TdiEffResolved(st.binding, identity)
  ensures TdiStepState(st, TdiAuthResolved(identity)) == st
  ensures TdiEffBindingId(TdiStepBinding(st, TdiAuthResolved(identity))) == st.binding
{
}

// F03-C4-d (NEGATIVE — recovery): after an unavailability a valid current
// binding returning (recovery) mints a NEW effective binding, even where the
// identity string equals the earlier value — the old receipt is NOT resurrected.
lemma F03C4_RecoveryMintsNewBinding(st: TdiEffState, identity: string, reason: string)
  requires TdiWellFormed(st)
  requires identity != ""
  requires st.identity == identity && st.binding != 0
  ensures TdiRecoverBinding(st, identity, reason) == TdiEffResolved(st.nextId + 1, identity)
  ensures TdiRecoverState(st, identity, reason).binding == st.nextId + 1
  ensures TdiEffBindingId(TdiRecoverBinding(st, identity, reason)) != st.binding
{
  assert TdiStepState(st, TdiAuthUnavailable(reason)) == TdiEffState("", 0, st.nextId);
  assert TdiStepBinding(st, TdiAuthUnavailable(reason)) == TdiEffUnavailable(reason);
}

// F03-C4-e (POSITIVE — recovery is reachable): the recovered resolution IS a
// resolved effective binding (the transition does not remain unavailable).
lemma F03C4_Positive_RecoveryIsResolved(st: TdiEffState, identity: string, reason: string)
  requires TdiWellFormed(st)
  requires identity != ""
  ensures TdiRecoverBinding(st, identity, reason) == TdiEffResolved(st.nextId + 1, identity)
{
}

// ---- F04-C4 — RECEIPT ACCEPTANCE AT THE FRESHNESS BOUNDARY ------------------

// F04-C4-a (NEGATIVE — stale receipt after retarget): a receipt bound to the
// PREVIOUS effective binding is NOT accepted against the new current binding.
lemma F04C4_StaleReceiptNotAcceptedAfterNewBinding(r: TdiReceiptC4, currentBinding: nat,
                                                    revision: string, observedIdentity: string)
  requires r.binding != currentBinding
  ensures !TdiReceiptAcceptedC4(r, currentBinding, revision, observedIdentity)
{
}

// F04-C4-b (NEGATIVE — host-only stale observation): an observation with NO
// receiving binding (binding 0) is never accepted against a valid current
// binding.
lemma F04C4_HostOnlyStaleObservationNotAccepted(currentBinding: nat,
                                                revision: string, observedIdentity: string)
  requires currentBinding != 0
  ensures !TdiReceiptAcceptedC4(TdiReceiptC4(0, revision, observedIdentity),
                               currentBinding, revision, observedIdentity)
{
}

// F04-C4-c (NEGATIVE — a retargeted/new authority invalidates the old receipt):
// after a new authoritative identity mints a new effective binding, a receipt
// bound to the OLD binding is rejected.
lemma F04C4_RetargetInvalidatesOldReceipt(st: TdiEffState, newIdentity: string,
                                          r: TdiReceiptC4, revision: string, observedIdentity: string)
  requires TdiWellFormed(st)
  requires st.binding != 0 && newIdentity != st.identity
  requires r.binding == st.binding && r.revision == revision && r.observedIdentity == observedIdentity
  ensures !TdiReceiptAcceptedC4(r,
              TdiEffBindingId(TdiStepBinding(st, TdiAuthResolved(newIdentity))),
              revision, observedIdentity)
{
  F03C4_NewIdentityMintsNewBinding(st, newIdentity);
}

// F04-C4-d (NEGATIVE — recovery does not resurrect the old receipt): after an
// unavailability and a recovered valid binding, a receipt bound to the old
// binding is rejected even though the identity string is the same.
lemma F04C4_RecoveryInvalidatesOldReceipt(st: TdiEffState, identity: string, reason: string,
                                          r: TdiReceiptC4, revision: string, observedIdentity: string)
  requires TdiWellFormed(st)
  requires identity != ""
  requires st.identity == identity && st.binding != 0
  requires r.binding == st.binding && r.revision == revision && r.observedIdentity == observedIdentity
  ensures !TdiReceiptAcceptedC4(r,
              TdiEffBindingId(TdiRecoverBinding(st, identity, reason)),
              revision, observedIdentity)
{
  F03C4_RecoveryMintsNewBinding(st, identity, reason);
}

// F04-C4-e (POSITIVE — non-vacuity): a receipt bound to the CURRENT effective
// binding (same revision and observed identity) IS accepted.
lemma F04C4_Positive_CurrentBindingReceiptAccepted(b: nat, revision: string,
                                                   observedIdentity: string)
  requires b != 0
  ensures TdiReceiptAcceptedC4(TdiReceiptC4(b, revision, observedIdentity),
                              b, revision, observedIdentity)
{
}

// F04-C4-f (POSITIVE — operation receipt correlates with the resolved binding):
// the effective binding the observation is recorded against is the SAME binding
// the readiness consumer resolves from the same current observation.
lemma F04C4_PositiveReceiptCorrelatesWithResolvedBinding(st: TdiEffState, identity: string,
                                                         revision: string, observedIdentity: string)
  requires TdiWellFormed(st)
  requires identity != ""
  requires st.identity == identity && st.binding != 0
  ensures TdiReceiptAcceptedC4(
            TdiReceiptC4(TdiEffBindingId(TdiStepBinding(st, TdiAuthResolved(identity))),
                         revision, observedIdentity),
            TdiEffBindingId(TdiStepBinding(st, TdiAuthResolved(identity))),
            revision, observedIdentity)
{
  F03C4_Positive_UnchangedIdentityKeepsStableBinding(st, identity);
}

// ---- F06-C4 — CONSERVATION ------------------------------------------------

// The freshness-aware effective-context observation confers NO authority: the
// transition returns only a status/binding (a bounded observation), never a
// grant. Expressed over the granted-set carrier the incumbent F06 uses.
function TdiGrantsAfterC4(g: set<string>, e: TdiEffectiveBinding): set<string> { g }

lemma F06C4_EffectiveBindingConfersNoAuthority(g: set<string>, e: TdiEffectiveBinding)
  ensures TdiGrantsAfterC4(g, e) == g
{
}

lemma F06C4_EffectiveBindingConfersNoAuthorityAfterStep(g: set<string>, st: TdiEffState,
                                                        obs: TdiAuthObs)
  ensures TdiGrantsAfterC4(g, TdiStepBinding(st, obs)) == g
{
}

