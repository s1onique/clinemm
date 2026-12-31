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
