// ACT-CLINEMM-MPS-02-SKILL-INVOCATION-MODE-AND-DISCOVERY-INTEROPERABILITY-01
//
// BOUNDED FORMAL DECISION CONTRACT — portable skill invocation mode and
// model-channel exclusion.
//
// SCOPE (bounded). This is a pure decision function over a NORMALIZED skill
// record: the normalized invocation mode (ordinary | user-only | malformed),
// the incumbent enabled flag, the applicable model-channel admission decision,
// the requesting channel and the request provenance. It models ONLY the
// production decision seam realized by
//   sdk/packages/core/src/extensions/config/skill-invocation-mode.ts
//     (parseSkillInvocationMode, isUserOnlySkillInvocation,
//      effectiveSkillInvocationMode, isSkillModelAdmissible)
// and the model-catalogue projection consumed by
//   sdk/packages/core/src/extensions/tools/definitions.ts
// plus the user-only expansion guard in the explicit host command route
//   sdk/packages/core/src/extensions/config/runtime-commands.ts,
//   apps/vscode/src/sdk/slash-command-expansion.ts.
//
// It is NOT a YAML parser, a frontmatter reader, a watcher, a filesystem
// reader, a slash-command grammar or a prompt formatter. Frontmatter decoding,
// strict-loader sibling isolation, descriptor text, truncation, ordering and
// request assembly are EXECUTABLE production-correspondence obligations
// (witness suite `mps02-skill-invocation-mode-and-discovery.test.ts`), not
// formal theorems.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, and no
// bodyless declaration.

/** The raw frontmatter value observed at the metadata boundary. */
datatype RawMode = Absent | BoolFalse | BoolTrue | Malformed

/** The result of normalization: a usable mode, or an explicitly MALFORMED marker. */
datatype NormResult = NormMode(m: Mode) | NormMalformed

/** The NORMALIZED invocation mode (produced once, at the metadata boundary). */
datatype Mode = Ordinary | UserOnly

/** The requesting channel. `ModelChannel` is the model's own tool/catalogue. */
datatype Channel = ModelChannel | UserChannel

/**
 * Request provenance. `HostUser` is an attributable host explicit-command
 * dispatch; `ModelControlled` covers anything the model can assert or emit —
 * raw slash text, an "origin" argument, a prior user invocation, a deterministic
 * manually issued follow-on tool call.
 */
datatype Origin = HostUser | ModelControlled

/** The bounded decision for ONE occurrence. */
datatype Decision = Invoke(id: nat) | Refuse

/** A normalized, source-correlated skill record. */
datatype Record = Record(id: nat, enabled: bool, raw: RawMode, modelAdmitted: bool)

/** Source identity of an aggregated entry (native loader vs Agent Plugin). */
datatype Source = Native | Plugin

datatype Entry = Entry(source: Source, record: Record)

/**
 * Normalization conservation: absence and explicit Boolean `false` are the
 * incumbent ordinary mode; explicit Boolean `true` is user-only; every other
 * recognized-but-malformed value is `NormMalformed` (never coerced to ordinary).
 */
function Normalize(raw: RawMode): NormResult
{
  match raw
  case Absent => NormMode(Ordinary)
  case BoolFalse => NormMode(Ordinary)
  case BoolTrue => NormMode(UserOnly)
  case Malformed => NormMalformed
}

/** The model-facing catalogue membership of a normalized record. */
predicate InModelCatalog(r: Record)
{
  Normalize(r.raw) == NormMode(Ordinary) && r.enabled && r.modelAdmitted
}

/**
 * The single bounded decision.
 *
 * - a malformed record is unusable on every channel;
 * - `disabled` dominates the invocation mode on every channel;
 * - the model channel requires an ordinary mode AND the independent applicable
 *   admission decision;
 * - the user channel requires attributable host-user provenance.
 */
function Decide(r: Record, ch: Channel, origin: Origin): Decision
{
  if Normalize(r.raw) == NormMalformed then Refuse
  else if !r.enabled then Refuse
  else if ch.ModelChannel? then
    (if Normalize(r.raw) == NormMode(Ordinary) && r.modelAdmitted then Invoke(r.id) else Refuse)
  else
    (if origin == HostUser then Invoke(r.id) else Refuse)
}

/** Per-occurrence activation cardinality of a decision. */
function ActivationCount(d: Decision): nat
{
  match d
  case Invoke(_) => 1
  case Refuse => 0
}

/**
 * The model-facing catalogue projection over aggregated sources. It is a
 * FILTER over the incumbent entries: it never renames, rewrites or substitutes
 * an identity.
 */
function ModelCatalog(entries: seq<Entry>): seq<Entry>
  decreases |entries|
{
  if |entries| == 0 then []
  else if InModelCatalog(entries[0].record) then [entries[0]] + ModelCatalog(entries[1..])
  else ModelCatalog(entries[1..])
}

// ---------------------------------------------------------------------------
// F01 — normalization conservation
// ---------------------------------------------------------------------------

lemma F01_NormalizationConservation()
  ensures Normalize(Absent) == NormMode(Ordinary)
  ensures Normalize(BoolFalse) == NormMode(Ordinary)
  ensures Normalize(BoolTrue) == NormMode(UserOnly)
  ensures Normalize(Malformed) == NormMalformed
{
}

lemma F01_DisabledDominates(r: Record, ch: Channel, origin: Origin)
  requires !r.enabled
  ensures Decide(r, ch, origin) == Refuse
{
}

lemma F01_MalformedUnusable(r: Record, ch: Channel, origin: Origin)
  requires r.raw == Malformed
  ensures Decide(r, ch, origin) == Refuse
  ensures !InModelCatalog(r)
{
}

// ---------------------------------------------------------------------------
// F02 — model exclusion
// ---------------------------------------------------------------------------

lemma F02_UserOnlyModelRefusal(r: Record, origin: Origin)
  requires r.raw == BoolTrue
  ensures Decide(r, ModelChannel, origin) == Refuse
  ensures !InModelCatalog(r)
{
}

/**
 * A refusal never produces another identity: the only non-refusal outcome for
 * record `r` is `Invoke(r.id)` — no fallback to a same-named record from
 * another source and no fabricated authorization.
 */
lemma F02_RefusalNeverSubstitutesIdentity(r: Record, ch: Channel, origin: Origin)
  ensures Decide(r, ch, origin) == Refuse || Decide(r, ch, origin) == Invoke(r.id)
{
}

// ---------------------------------------------------------------------------
// F03 — explicit user reachability
// ---------------------------------------------------------------------------

lemma F03_ExplicitUserReachability(r: Record)
  requires Normalize(r.raw) != NormMalformed
  requires r.enabled
  ensures Decide(r, UserChannel, HostUser) == Invoke(r.id)
{
}

/** Non-vacuity witness: an enabled user-only record IS reachable for the user. */
lemma F03_UserOnlyExplicitReachabilityWitness()
  ensures Decide(Record(0, true, BoolTrue, false), UserChannel, HostUser) == Invoke(0)
{
}

/** Provenance the model controls can never trigger the user branch. */
lemma F03_ModelControlledOriginCannotReachUserBranch(r: Record)
  ensures Decide(r, UserChannel, ModelControlled) == Refuse
{
}

/** Ordinary admitted modes stay reachable on BOTH channels. */
lemma F03_OrdinaryReachableOnBothChannels(r: Record)
  requires r.raw == BoolFalse
  requires r.enabled
  requires r.modelAdmitted
  ensures Decide(r, ModelChannel, ModelControlled) == Invoke(r.id)
  ensures Decide(r, UserChannel, HostUser) == Invoke(r.id)
{
}

// ---------------------------------------------------------------------------
// F04 — identity, composition and authority
// ---------------------------------------------------------------------------

/** Model-channel invocation requires the independent applicable admission. */
lemma F04_ModelAdmissionIsIndependentAndRequired(r: Record)
  ensures Decide(r, ModelChannel, HostUser) == Invoke(r.id) ==> r.modelAdmitted
{
}

/** A refresh that preserves the raw value preserves the normalized mode. */
lemma F04_RefreshPreservesNormalizedMode(r: Record, raw2: RawMode)
  requires raw2 == r.raw
  ensures Normalize(raw2) == Normalize(r.raw)
{
}

/**
 * The aggregated model catalogue only ever contains records that satisfy the
 * model-catalogue predicate, and every such entry is an ORIGINAL entry — no
 * identity substitution, no stale or user-only entry.
 */
lemma F04_ModelCatalogFiltersWithoutSubstitution(entries: seq<Entry>)
  ensures forall e :: e in ModelCatalog(entries) ==> InModelCatalog(e.record)
  ensures forall e :: e in ModelCatalog(entries) ==> e in entries
  ensures |ModelCatalog(entries)| <= |entries|
  decreases |entries|
{
  if |entries| == 0 {
  } else if InModelCatalog(entries[0].record) {
    F04_ModelCatalogFiltersWithoutSubstitution(entries[1..]);
  } else {
    F04_ModelCatalogFiltersWithoutSubstitution(entries[1..]);
  }
}

// ---------------------------------------------------------------------------
// F05 — disclosure
// ---------------------------------------------------------------------------

/**
 * Model-catalogue eligibility COINCIDES with an admissible model-channel
 * invocation: the disclosure channel and the invocation channel agree.
 */
lemma F05_CatalogCoincidesWithModelDecision(r: Record, origin: Origin)
  ensures InModelCatalog(r) <==> Decide(r, ModelChannel, origin) == Invoke(r.id)
{
}

// ---------------------------------------------------------------------------
// F06 — delivery conservation
// ---------------------------------------------------------------------------

lemma F06_SingleActivationPerOccurrence(r: Record, ch: Channel, origin: Origin)
  ensures ActivationCount(Decide(r, ch, origin)) <= 1
{
}

/**
 * A trusted explicit user dispatch of a user-only occurrence does not confer
 * model-channel authority on any later or concurrent model request.
 */
lemma F06_FormerExplicitDispatchDoesNotConferModelAuthority(r: Record, origin: Origin)
  requires r.raw == BoolTrue
  requires Decide(r, UserChannel, HostUser) == Invoke(r.id)
  ensures Decide(r, ModelChannel, origin) == Refuse
{
}

// ===========================================================================
// ACT-CLINEMM-MPS-02-C1 — FC1 obligations
//
// SCOPE (bounded, and deliberately narrow):
//   FC1-1 resolution-before-eligibility over COMPETING candidate identities;
//   FC1-2 projection separation (display never changes resolution);
//   FC1-3 host explicit-route reachability/conservation (incl. the
//         `expandSkillCommands` policy that decides it);
//   FC1-4 an ABSTRACT character-budget relation (name floor first, then
//         descriptions).
//
// The F04 catalogue theorem above concerns a record that is ALREADY selected
// and the catalogue filter. It is NOT a theorem about selecting from competing
// records; FC1-1/FC1-2 below are. The abstract budget relation is NOT a proof
// about JavaScript string processing — the ACTUAL renderer text is qualified by
// the executable production-correspondence witness (see the C1 witness suite
// and the budget rows of `mps02.formal-correspondence.ts`).
// ===========================================================================

/**
 * A competing candidate: the exact addressable identity (`address`), the bare
 * name it is reachable by (`bare`), and the normalized record it binds.
 */
datatype Candidate = Candidate(address: nat, bare: nat, record: Record)

/** The canonical resolution outcome for one request token over a candidate set. */
datatype Resolution =
  | NotResolved
  | ResolvedCandidate(c: Candidate)
  | AmbiguousCandidates(cs: seq<Candidate>)

/** Exact identity matches — the incumbent exact precedence boundary. */
function ExactMatch(cs: seq<Candidate>, req: nat): seq<Candidate>
  decreases |cs|
{
  if |cs| == 0 then []
  else if cs[0].address == req then [cs[0]] + ExactMatch(cs[1..], req)
  else ExactMatch(cs[1..], req)
}

/** Bare-name matches (the incumbent suffix / name fallback). */
function SuffixMatch(cs: seq<Candidate>, req: nat): seq<Candidate>
  decreases |cs|
{
  if |cs| == 0 then []
  else if cs[0].bare == req then [cs[0]] + SuffixMatch(cs[1..], req)
  else SuffixMatch(cs[1..], req)
}

/** One selected candidate, an ambiguity over the matched set, or nothing. */
function SelectOne(ms: seq<Candidate>): Resolution
{
  if |ms| == 0 then NotResolved
  else if |ms| == 1 then ResolvedCandidate(ms[0])
  else AmbiguousCandidates(ms)
}

/**
 * CANONICAL RESOLUTION — decided over the COMPLETE candidate set, BEFORE any
 * eligibility/admission decision. Exact identity beats the bare fallback.
 */
function Resolve(cs: seq<Candidate>, req: nat): Resolution
{
  var exact := ExactMatch(cs, req);
  if |exact| > 0 then SelectOne(exact) else SelectOne(SuffixMatch(cs, req))
}

/**
 * The single bounded MODEL-channel decision for one request: resolve, THEN
 * evaluate admission on the resolved candidate. A refusal is terminal.
 */
function DecideModelAt(cs: seq<Candidate>, req: nat): Decision
{
  match Resolve(cs, req)
  case NotResolved => Refuse
  case ResolvedCandidate(c) => Decide(c.record, ModelChannel, ModelControlled)
  case AmbiguousCandidates(_) => Refuse
}

/** The model-admissible projection of a candidate set (display only). */
function AdmissibleCandidates(cs: seq<Candidate>): seq<Candidate>
  decreases |cs|
{
  if |cs| == 0 then []
  else if InModelCatalog(cs[0].record) then [cs[0]] + AdmissibleCandidates(cs[1..])
  else AdmissibleCandidates(cs[1..])
}

/**
 * The choices OFFERED to the model for an ambiguity: only model-admissible
 * candidates of the ORIGINAL matched set. Never a restricted identity.
 */
function OfferedChoices(cs: seq<Candidate>, req: nat): seq<Candidate>
{
  match Resolve(cs, req)
  case AmbiguousCandidates(ms) => AdmissibleCandidates(ms)
  case _ => []
}

/** Every admissible candidate is an original candidate (filter, never rename). */
lemma FC1_2_AdmissibleIsOriginal(cs: seq<Candidate>)
  ensures forall c :: c in AdmissibleCandidates(cs) ==> InModelCatalog(c.record)
  ensures forall c :: c in AdmissibleCandidates(cs) ==> c in cs
  decreases |cs|
{
  if |cs| == 0 {
  } else if InModelCatalog(cs[0].record) {
    FC1_2_AdmissibleIsOriginal(cs[1..]);
  } else {
    FC1_2_AdmissibleIsOriginal(cs[1..]);
  }
}

/** A matched set is always a SUBSET of the candidate set it was drawn from. */
lemma FC1_2_MatchIsSubset(cs: seq<Candidate>, req: nat)
  ensures forall c :: c in ExactMatch(cs, req) ==> c in cs
  ensures forall c :: c in SuffixMatch(cs, req) ==> c in cs
  decreases |cs|
{
  if |cs| == 0 {
  } else {
    FC1_2_MatchIsSubset(cs[1..], req);
  }
}

// ---------------------------------------------------------------------------
// FC1-1 — resolution before eligibility
// ---------------------------------------------------------------------------

/**
 * A SELECTED candidate that is not model-admissible (disabled, user-only, or
 * no applicable admission) makes the decision terminal. It never becomes an
 * invocation of some OTHER identity.
 */
lemma FC1_1_DeniedSelectionIsTerminal(cs: seq<Candidate>, req: nat, c: Candidate)
  requires Resolve(cs, req) == ResolvedCandidate(c)
  requires !InModelCatalog(c.record)
  ensures DecideModelAt(cs, req) == Refuse
{
}

/** A decision can only ever invoke the identity resolution actually selected. */
lemma FC1_1_InvocationIsTheResolvedCandidate(cs: seq<Candidate>, req: nat, x: nat)
  requires DecideModelAt(cs, req) == Invoke(x)
  ensures exists c :: Resolve(cs, req) == ResolvedCandidate(c) && c.record.id == x
{
}

/**
 * An ORIGINAL ambiguity cannot become an ordinary invocation by discarding the
 * restricted candidates — it stays a refusal.
 */
lemma FC1_1_AmbiguityNeverBecomesInvocation(cs: seq<Candidate>, req: nat)
  requires exists ms :: Resolve(cs, req) == AmbiguousCandidates(ms)
  ensures DecideModelAt(cs, req) == Refuse
{
}

/** An admitted resolved candidate remains reachable — this is not reject-all. */
lemma FC1_1_AdmittedSelectionIsReachable(cs: seq<Candidate>, req: nat, c: Candidate)
  requires Resolve(cs, req) == ResolvedCandidate(c)
  requires InModelCatalog(c.record)
  ensures DecideModelAt(cs, req) == Invoke(c.record.id)
{
}

// -- concrete witnesses (non-vacuity of both the positive and the RED case) --

/** The exact native user-only `shared`: address 7, bare `shared` = 7. */
function NativeUserOnlyShared(): Candidate
{
  Candidate(7, 7, Record(7, true, BoolTrue, true))
}

/** A differently-namespaced ORDINARY `shared`: address 2, bare 7. */
function PluginOrdinaryShared(): Candidate
{
  Candidate(2, 7, Record(2, true, BoolFalse, true))
}

/**
 * R1 discriminator at the model level: with the COMPLETE candidate set the
 * denied exact identity is terminal (refuse); the filtered composition that
 * drops it would invoke the ordinary plugin identity — the wrong-skill
 * substitution the ACT forbids.
 */
lemma FC1_1_Witness_ExactDenialIsTerminalAndFilteringRedirects()
  ensures DecideModelAt([NativeUserOnlyShared(), PluginOrdinaryShared()], 7) == Refuse
  ensures DecideModelAt([PluginOrdinaryShared()], 7) == Invoke(2)
{
}

/** The explicit addressable ordinary plugin identity stays reachable. */
lemma FC1_1_Witness_OrdinaryExactStillReachable()
  ensures DecideModelAt([NativeUserOnlyShared(), PluginOrdinaryShared()], 2) == Invoke(2)
{
}

/** A mixed ambiguity stays a refusal and offers ONLY the ordinary choice. */
lemma FC1_2_Witness_MixedAmbiguityOffersOnlyOrdinary()
  ensures DecideModelAt(
      [Candidate(3, 7, Record(3, true, BoolTrue, true)), PluginOrdinaryShared()], 7)
    == Refuse
  ensures OfferedChoices(
      [Candidate(3, 7, Record(3, true, BoolTrue, true)), PluginOrdinaryShared()], 7)
    == [PluginOrdinaryShared()]
{
}

/** An all-restricted collision stays a refusal and offers nothing at all. */
lemma FC1_2_Witness_AllRestrictedCollisionOffersNothing()
  ensures DecideModelAt(
      [Candidate(3, 7, Record(3, true, BoolTrue, true)),
       Candidate(5, 7, Record(5, true, BoolTrue, true))], 7)
    == Refuse
  ensures OfferedChoices(
      [Candidate(3, 7, Record(3, true, BoolTrue, true)),
       Candidate(5, 7, Record(5, true, BoolTrue, true))], 7)
    == []
{
}
// ---------------------------------------------------------------------------
// FC1-2 — projection separation
// ---------------------------------------------------------------------------

/** Displayed/offered choices are admissible, original, and never restricted. */
lemma FC1_2_OfferedChoicesAreAdmissibleAndOriginal(cs: seq<Candidate>, req: nat)
  ensures forall c :: c in OfferedChoices(cs, req) ==> InModelCatalog(c.record)
  ensures forall c :: c in OfferedChoices(cs, req) ==> c in cs
{
  FC1_2_MatchIsSubset(cs, req);
  var r := Resolve(cs, req);
  if r.AmbiguousCandidates? {
    FC1_2_AdmissibleIsOriginal(r.cs);
    if |ExactMatch(cs, req)| > 0 {
      assert r.cs == ExactMatch(cs, req);
    } else {
      assert r.cs == SuffixMatch(cs, req);
    }
  }
}

/** A restricted (user-only) identity is never offered as a model choice. */
lemma FC1_2_RestrictedCandidateIsNeverOffered(cs: seq<Candidate>, req: nat)
  ensures forall c :: c in OfferedChoices(cs, req) ==> Normalize(c.record.raw) == NormMode(Ordinary)
{
  FC1_2_OfferedChoicesAreAdmissibleAndOriginal(cs, req);
}

/**
 * The catalogue PROJECTION never changes the resolution outcome: the model
 * decision is a function of the COMPLETE candidate set only, and the offered
 * choice list is derived from the same resolution — so filtering presentation
 * can never select a different candidate.
 */
lemma FC1_2_DecisionDependsOnlyOnCompleteCandidateSet(
  cs: seq<Candidate>,
  req: nat,
  x: nat
)
  requires DecideModelAt(cs, req) == Invoke(x)
  ensures exists c :: Resolve(cs, req) == ResolvedCandidate(c) && c.record.id == x
{
  FC1_1_InvocationIsTheResolvedCandidate(cs, req, x);
}

// ---------------------------------------------------------------------------
// FC1-3 — host explicit-route reachability and conservation
// ---------------------------------------------------------------------------

/** The incumbent runtime-command kinds. */
datatype CommandKind = SkillCommand | WorkflowCommand

/**
 * The bounded expansion decision of the trusted host user-command entry.
 *
 * This is the policy `resolveRuntimeSlashCommandFromWatcher` and
 * `createUserInstructionServiceProxy.resolveRuntimeSlashCommand` implement:
 * a WORKFLOW always expands; a SKILL expands when `expandSkillCommands` is not
 * false (the host default / the no-skills-tool case) and, when it IS false (the
 * skills tool is registered), expands only if the record is USER-ONLY — the
 * model tool can never serve a user-only skill, so the user entry is the only
 * delivery path.
 */
function ExpandAtHostEntry(mode: Mode, kind: CommandKind, expandSkillCommands: bool): bool
{
  if kind.WorkflowCommand? then true
  else if expandSkillCommands then true
  else mode.UserOnly?
}

/** Per-occurrence expansion cardinality: an emitted body is emitted once. */
function ExpansionCount(mode: Mode, kind: CommandKind, expandSkillCommands: bool): nat
{
  if ExpandAtHostEntry(mode, kind, expandSkillCommands) then 1 else 0
}

/** A user-only skill stays reachable with the skills tool registered. */
lemma FC1_3_UserOnlyReachableWithSkillsTool()
  ensures ExpandAtHostEntry(UserOnly, SkillCommand, false)
{
}

/** The ordinary pass-through and the user-only expansion stay DISTINCT. */
lemma FC1_3_OrdinaryPassThroughStaysDistinct()
  ensures !ExpandAtHostEntry(Ordinary, SkillCommand, false)
  ensures ExpandAtHostEntry(UserOnly, SkillCommand, false)
{
}

/** With `expandSkillCommands` true the incumbent expansion is conserved. */
lemma FC1_3_TrueModeExpandsEveryCommand(mode: Mode, kind: CommandKind)
  ensures ExpandAtHostEntry(mode, kind, true)
{
}

/** A workflow always expands (the skills tool does not serve workflows). */
lemma FC1_3_WorkflowAlwaysExpands(mode: Mode, expandSkillCommands: bool)
  ensures ExpandAtHostEntry(mode, WorkflowCommand, expandSkillCommands)
{
}

/** A body is emitted at most once per occurrence on the host route. */
lemma FC1_3_HostEntryEmitsAtMostOnce(mode: Mode, kind: CommandKind, expandSkillCommands: bool)
  ensures ExpansionCount(mode, kind, expandSkillCommands) <= 1
{
}

/**
 * The model channel can NEVER reach the explicit-user branch, and the host
 * entry expansion policy grants no model-channel authority: a model-controlled
 * request for a user-only record is refused whatever any prior host dispatch
 * did.
 */
lemma FC1_3_ModelCannotAcquireHostAuthority(r: Record, origin: Origin)
  requires r.raw == BoolTrue
  requires r.enabled
  ensures Decide(r, ModelChannel, origin) == Refuse
  ensures Decide(r, UserChannel, ModelControlled) == Refuse
{
}



// ---------------------------------------------------------------------------
// FC1-4 — FAIR reserve-first model-facing catalogue allocation
//
// ACT-CLINEMM-MPS-06 replaces the MPS-02 greedy alphabetical DescriptionSpend
// (which starved every description after the first that did not fit) with a
// reserve-first fair allocation. Lengths are UTF-16 code units; the arithmetic
// proves ALLOCATION BOUNDS, never semantic suitability (that correspondence is
// a production obligation).
// ---------------------------------------------------------------------------

/**
 * One addressable catalogue entry: the rendered address length and the
 * COMPACT description length (0 when there is no description).
 */
datatype BudgetItem = BudgetItem(addressLen: nat, descLen: nat)

// ACT-CLINEMM-MPS-06 bounded configuration constants.
const M06_CATALOGUE_DEFAULT: nat := 4096
const M06_CATALOGUE_CEILING: nat := 16384
const M06_DESC_DEMAND_CAP: nat := 240
const M06_MIN_GRANT: nat := 32
const M06_SEPARATOR: nat := 3

/** The mandatory name floor: addresses plus the ", " separators. */
function NameFloor(items: seq<BudgetItem>): nat
  decreases |items|
{
  if |items| == 0 then 0
  else if |items| == 1 then items[0].addressLen
  else items[0].addressLen + 2 + NameFloor(items[1..])
}

/** Sum of the addressable address lengths. */
function AddressSum(items: seq<BudgetItem>): nat
  decreases |items|
{
  if |items| == 0 then 0
  else items[0].addressLen + AddressSum(items[1..])
}

/** Bounded per-entry demand (0 when the entry has no description). */
function Demand(x: nat): nat
{
  if x > M06_DESC_DEMAND_CAP then M06_DESC_DEMAND_CAP else x
}

/** Minimum description grant, or the whole shorter demand if smaller. */
function MinGrantOf(d: nat): nat
{
  if d > M06_MIN_GRANT then M06_MIN_GRANT else d
}

/** Number of entries with a nonempty bounded description. */
function K(items: seq<BudgetItem>): nat
  decreases |items|
{
  if |items| == 0 then 0
  else (if Demand(items[0].descLen) > 0 then 1 else 0) + K(items[1..])
}

/** Reservation for one entry: separator + minimum grant, or 0 if no desc. */
function ReserveOne(item: BudgetItem): nat
{
  var d := Demand(item.descLen);
  if d > 0 then M06_SEPARATOR + MinGrantOf(d) else 0
}

/** Total reservation for every nonempty description. */
function ReserveSum(items: seq<BudgetItem>): nat
  decreases |items|
{
  if |items| == 0 then 0
  else ReserveOne(items[0]) + ReserveSum(items[1..])
}

/** True when EVERY nonempty description can receive its minimum. */
predicate DescribedOk(items: seq<BudgetItem>, limit: nat)
{
  K(items) > 0 && NameFloor(items) <= limit &&
    ReserveSum(items) <= limit - NameFloor(items)
}

/** Equal extra allowance per nonempty entry (integer floor); 0 if infeasible. */
function ExtraPerEntry(items: seq<BudgetItem>, limit: nat): nat
{
  if DescribedOk(items, limit) then
    (limit - NameFloor(items) - ReserveSum(items)) / K(items)
  else 0
}

/** Grant for one entry: min(demand, minimum + equal extra), capped by demand. */
function GrantFor(item: BudgetItem, extra: nat): nat
{
  var d := Demand(item.descLen);
  if d == 0 then 0
  else if MinGrantOf(d) + extra < d then MinGrantOf(d) + extra else d
}

/** Per-entry grants in order. */
function Grants(items: seq<BudgetItem>, extra: nat): seq<nat>
  decreases |items|
{
  if |items| == 0 then []
  else [GrantFor(items[0], extra)] + Grants(items[1..], extra)
}

/** Description spend (separator + grant) for one entry. */
function SpendOne(item: BudgetItem, extra: nat): nat
{
  var g := GrantFor(item, extra);
  if g > 0 then M06_SEPARATOR + g else 0
}

/** Description spend over all entries. */
function SpendSum(items: seq<BudgetItem>, extra: nat): nat
  decreases |items|
{
  if |items| == 0 then 0
  else SpendOne(items[0], extra) + SpendSum(items[1..], extra)
}

/**
 * Rendered catalogue length: the name floor under symmetric names-only
 * degradation, otherwise the name floor plus the fair description spend.
 */
function RenderedLength(items: seq<BudgetItem>, limit: nat): nat
{
  if DescribedOk(items, limit)
  then NameFloor(items) + SpendSum(items, ExtraPerEntry(items, limit))
  else NameFloor(items)
}

/** The name floor is exactly the addresses plus their separators. */
lemma FC1_4_NameFloorIsAddressesPlusSeparators(items: seq<BudgetItem>)
  ensures |items| > 0 ==> NameFloor(items) == AddressSum(items) + 2 * (|items| - 1)
  decreases |items|
{
  if |items| == 0 {
  } else if |items| == 1 {
  } else {
    FC1_4_NameFloorIsAddressesPlusSeparators(items[1..]);
  }
}

/** Every grant is bounded by its demand and (when nonempty) at least its minimum. */
lemma FC1_4_GrantForBounds(item: BudgetItem, extra: nat)
  ensures GrantFor(item, extra) <= Demand(item.descLen)
  ensures Demand(item.descLen) > 0 ==>
    GrantFor(item, extra) >= MinGrantOf(Demand(item.descLen))
{
}

/** One entry's spend is bounded by its reservation plus its extra share. */
lemma FC1_4_SpendOneBound(item: BudgetItem, extra: nat)
  ensures SpendOne(item, extra) <=
    ReserveOne(item) + (if Demand(item.descLen) > 0 then extra else 0)
{
  FC1_4_GrantForBounds(item, extra);
}

/** Total description spend is bounded by the reservation plus K*extra. */
lemma FC1_4_SpendSumBound(items: seq<BudgetItem>, extra: nat)
  ensures SpendSum(items, extra) <= ReserveSum(items) + K(items) * extra
  decreases |items|
{
  if |items| == 0 {
  } else {
    FC1_4_SpendSumBound(items[1..], extra);
    FC1_4_SpendOneBound(items[0], extra);
    if Demand(items[0].descLen) > 0 {
      assert K(items) == 1 + K(items[1..]);
      assert K(items) * extra == extra + K(items[1..]) * extra;
    } else {
      assert K(items) == K(items[1..]);
    }
  }
}

/** Floor division: b * (a / b) <= a. */
lemma M06_DivMulBound(a: nat, b: nat)
  requires b > 0
  ensures b * (a / b) <= a
{
  calc {
    a;
    == (a / b) * b + a % b;
    >= (a / b) * b;
    == b * (a / b);
  }
}

/**
 * When EVERY nonempty description can receive its minimum, the rendered
 * catalogue stays within the limit; otherwise the render is exactly the name
 * floor — no description is added and no addressable name is lost.
 */
lemma FC1_4_RenderedLengthRespectsNameFloor(items: seq<BudgetItem>, limit: nat)
  ensures DescribedOk(items, limit) ==> RenderedLength(items, limit) <= limit
  ensures !DescribedOk(items, limit) ==> RenderedLength(items, limit) == NameFloor(items)
{
  if DescribedOk(items, limit) {
    var extra := ExtraPerEntry(items, limit);
    var remain := limit - NameFloor(items) - ReserveSum(items);
    FC1_4_SpendSumBound(items, extra);
    M06_DivMulBound(remain, K(items));
    assert K(items) > 0;
    assert extra == remain / K(items);
    assert K(items) * extra <= remain;
    assert SpendSum(items, extra) <= limit - NameFloor(items);
  }
}

/** Every entry has exactly one grant. */
lemma FC1_4_GrantsLength(items: seq<BudgetItem>, extra: nat)
  ensures |Grants(items, extra)| == |items|
  decreases |items|
{
  if |items| > 0 {
    FC1_4_GrantsLength(items[1..], extra);
  }
}

// F06-03 (no alphabetical/positional starvation): FC1_4_GrantForBounds proves
// directly that, for EVERY entry with a nonempty demand, GrantFor(item, extra)
// is at least MinGrantOf(Demand) — the same GrantFor/ExtraPerEntry the fair
// allocator applies to every entry independently of its address position.
// (A quantified over-index variant was removed because it produced no
// warning-free Dafny rendering; the per-entry bound is the load-bearing fact.)

/**
 * Small concrete witnesses (the 20-entry production roster is bound through
 * the EXECUTABLE harness, which prints the model's own NameFloor / SpendSum /
 * RenderedLength values for that roster, and through the production
 * correspondence runner that renders the ACTUAL catalogue string).
 */
lemma FC1_4_Witness_TwoEntryBudget()
  ensures NameFloor([BudgetItem(38, 100), BudgetItem(38, 100)]) == 78
  ensures RenderedLength([BudgetItem(38, 100), BudgetItem(38, 100)], 1200) == 284
  ensures RenderedLength([BudgetItem(38, 100), BudgetItem(38, 100)], 200) == 200
  ensures RenderedLength([BudgetItem(38, 100), BudgetItem(38, 100)], 50) == 78
{
}

// ===========================================================================
// ACT-CLINEMM-MPS-06-C1 — F06 obligations (catalogue boundary, fairness,
// permutation neutrality and observation independence).
//
// These extend FC1-4 with the MPS-06 contractual obligations F06-01..F06-06.
// Lengths remain UTF-16 code units. These theorems prove ALLOCATION,
// IDENTITY and BOUND facts only — never semantic trigger suitability, which is
// a production-correspondence obligation of the executable witness suite.
// ===========================================================================

/**
 * An addressable catalogue entry carrying its ADDRESS IDENTITY alongside the
 * abstract budget record. The identity is an opaque label: the model never
 * renames, merges or reorders it, so identity conservation is a real theorem
 * and not a restatement.
 */
datatype AddressedItem = AddressedItem(id: nat, item: BudgetItem)

/** The budget projection of an addressed roster, order preserved. */
function BudgetOf(items: seq<AddressedItem>): seq<BudgetItem>
  decreases |items|
{
  if |items| == 0 then []
  else [items[0].item] + BudgetOf(items[1..])
}

/** The address identities of the roster, order preserved. */
function AddressedIds(items: seq<AddressedItem>): seq<nat>
  decreases |items|
{
  if |items| == 0 then []
  else [items[0].id] + AddressedIds(items[1..])
}

/**
 * One rendered catalogue SEGMENT: the address identity, whether a description
 * is attached, and the granted description length.
 */
datatype Segment = Segment(id: nat, described: bool, grant: nat)

/** The renderer's segment emission for a FIXED (feasible, extra) allocation. */
function RenderSegmentsWith(items: seq<AddressedItem>, feasible: bool, extra: nat): seq<Segment>
  decreases |items|
{
  if |items| == 0 then []
  else
    var g := if feasible then GrantFor(items[0].item, extra) else 0;
    [Segment(items[0].id, g > 0, g)] + RenderSegmentsWith(items[1..], feasible, extra)
}

/**
 * The renderer's segment emission for a budget limit: the fair allocation is
 * computed ONCE over the whole roster, then every segment is emitted from it.
 */
function RenderSegments(items: seq<AddressedItem>, limit: nat): seq<Segment>
{
  var b := BudgetOf(items);
  if DescribedOk(b, limit)
  then RenderSegmentsWith(items, true, ExtraPerEntry(b, limit))
  else RenderSegmentsWith(items, false, 0)
}

/** The address identities actually emitted by the renderer. */
function SegmentIds(segs: seq<Segment>): seq<nat>
  decreases |segs|
{
  if |segs| == 0 then []
  else [segs[0].id] + SegmentIds(segs[1..])
}

lemma F06_01_AddressedIdsLength(items: seq<AddressedItem>)
  ensures |AddressedIds(items)| == |items|
  decreases |items|
{
  if |items| > 0 {
    F06_01_AddressedIdsLength(items[1..]);
  }
}

lemma F06_01_SegmentIdsLength(segs: seq<Segment>)
  ensures |SegmentIds(segs)| == |segs|
  decreases |segs|
{
  if |segs| > 0 {
    F06_01_SegmentIdsLength(segs[1..]);
  }
}

lemma F06_01_SegmentIdsEqualInput(items: seq<AddressedItem>, feasible: bool, extra: nat)
  ensures SegmentIds(RenderSegmentsWith(items, feasible, extra)) == AddressedIds(items)
  decreases |items|
{
  if |items| > 0 {
    F06_01_SegmentIdsEqualInput(items[1..], feasible, extra);
  }
}

/**
 * F06-01 — NO eligible address is dropped, duplicated or reordered by the
 * projection, in EITHER allocation branch (including a name floor that alone
 * overflows the budget). The renderer emits the input identities verbatim.
 */
lemma F06_01_NoDroppedOrDuplicatedAddress(items: seq<AddressedItem>, limit: nat)
  ensures SegmentIds(RenderSegments(items, limit)) == AddressedIds(items)
  ensures |RenderSegments(items, limit)| == |items|
  ensures |SegmentIds(RenderSegments(items, limit))| == |items|
{
  var b := BudgetOf(items);
  if DescribedOk(b, limit) {
    F06_01_SegmentIdsEqualInput(items, true, ExtraPerEntry(b, limit));
  } else {
    F06_01_SegmentIdsEqualInput(items, false, 0);
  }
  F06_01_SegmentIdsLength(RenderSegments(items, limit));
  F06_01_AddressedIdsLength(items);
}

/** Sum of grants over the roster. */
function SumGrants(items: seq<BudgetItem>, extra: nat): nat
  decreases |items|
{
  if |items| == 0 then 0
  else GrantFor(items[0], extra) + SumGrants(items[1..], extra)
}

/** Number of entries that receive a positive description grant. */
function DescribedCount(items: seq<BudgetItem>, extra: nat): nat
  decreases |items|
{
  if |items| == 0 then 0
  else (if GrantFor(items[0], extra) > 0 then 1 else 0) + DescribedCount(items[1..], extra)
}

/** F06-02 — every described entry spends EXACTLY separator + its grant. */
lemma F06_02_SpendIsSeparatorPlusGrants(items: seq<BudgetItem>, extra: nat)
  ensures SpendSum(items, extra) ==
    M06_SEPARATOR * DescribedCount(items, extra) + SumGrants(items, extra)
  decreases |items|
{
  if |items| > 0 {
    F06_02_SpendIsSeparatorPlusGrants(items[1..], extra);
    var g := GrantFor(items[0], extra);
    if g > 0 {
      assert SpendOne(items[0], extra) == M06_SEPARATOR + g;
      assert DescribedCount(items, extra) == 1 + DescribedCount(items[1..], extra);
      assert SumGrants(items, extra) == g + SumGrants(items[1..], extra);
      assert M06_SEPARATOR * DescribedCount(items, extra) ==
        M06_SEPARATOR + M06_SEPARATOR * DescribedCount(items[1..], extra);
    } else {
      assert SpendOne(items[0], extra) == 0;
      assert DescribedCount(items, extra) == DescribedCount(items[1..], extra);
      assert SumGrants(items, extra) == SumGrants(items[1..], extra);
    }
  }
}

/** F06-02 — the fair spend never overruns the description budget share. */
lemma F06_02_NoOverflowSpending(items: seq<BudgetItem>, limit: nat)
  requires DescribedOk(items, limit)
  ensures SpendSum(items, ExtraPerEntry(items, limit)) <= limit - NameFloor(items)
{
  var extra := ExtraPerEntry(items, limit);
  var remain := limit - NameFloor(items) - ReserveSum(items);
  FC1_4_SpendSumBound(items, extra);
  M06_DivMulBound(remain, K(items));
  assert K(items) > 0;
  assert extra == remain / K(items);
  assert K(items) * extra <= remain;
  assert SpendSum(items, extra) <= limit - NameFloor(items);
}

/**
 * F06-02 — when the reservation does not fit, EVERY description is withheld
 * (symmetric names-only degradation); no name is lost and no description leaks.
 */
lemma F06_02_InsufficientReserveIsNamesOnly(items: seq<BudgetItem>, limit: nat)
  requires !DescribedOk(items, limit)
  ensures RenderedLength(items, limit) == NameFloor(items)
{
}

/** The effective per-entry grant vector (all zero when the reserve is infeasible). */
function ZeroGrants(n: nat): seq<nat>
  decreases n
{
  if n == 0 then []
  else [0] + ZeroGrants(n - 1)
}

function EffectiveGrants(items: seq<BudgetItem>, limit: nat): seq<nat>
{
  if DescribedOk(items, limit)
  then Grants(items, ExtraPerEntry(items, limit))
  else ZeroGrants(|items|)
}

lemma F06_03_ZeroGrantsLength(n: nat)
  ensures |ZeroGrants(n)| == n
  decreases n
{
  if n > 0 {
    F06_03_ZeroGrantsLength(n - 1);
  }
}

lemma F06_03_ZeroGrantsAllZero(n: nat, i: nat)
  requires 0 <= i < n
  requires |ZeroGrants(n)| == n
  ensures ZeroGrants(n)[i] == 0
  decreases n
{
  if i == 0 {
  } else {
    F06_03_ZeroGrantsLength(n - 1);
    F06_03_ZeroGrantsAllZero(n - 1, i - 1);
  }
}

lemma F06_03_GrantsAtIndex(items: seq<BudgetItem>, extra: nat, i: nat)
  requires 0 <= i < |items|
  requires |Grants(items, extra)| == |items|
  ensures Grants(items, extra)[i] == GrantFor(items[i], extra)
  decreases |items|
{
  if i == 0 {
  } else {
    FC1_4_GrantsLength(items[1..], extra);
    F06_03_GrantsAtIndex(items[1..], extra, i - 1);
  }
}

/** The effective grant vector always has exactly one slot per eligible entry. */
lemma F06_03_EffectiveGrantsLength(items: seq<BudgetItem>, limit: nat)
  ensures |EffectiveGrants(items, limit)| == |items|
{
  if DescribedOk(items, limit) {
    FC1_4_GrantsLength(items, ExtraPerEntry(items, limit));
  } else {
    F06_03_ZeroGrantsLength(|items|);
  }
}

/**
 * F06-03 — over the ACTUAL grant VECTOR: if every description can fit, every
 * positively demanded entry receives at least min(32, demand).
 */
lemma F06_03_FeasibleVectorRespectsMinimum(items: seq<BudgetItem>, limit: nat, i: nat)
  requires DescribedOk(items, limit)
  requires 0 <= i < |items|
  requires |EffectiveGrants(items, limit)| == |items|
  ensures Demand(items[i].descLen) > 0 ==>
    EffectiveGrants(items, limit)[i] >= MinGrantOf(Demand(items[i].descLen))
{
  var extra := ExtraPerEntry(items, limit);
  FC1_4_GrantsLength(items, extra);
  F06_03_GrantsAtIndex(items, extra, i);
  FC1_4_GrantForBounds(items[i], extra);
}

/** F06-03 — over the ACTUAL grant VECTOR: when infeasible, EVERY grant is 0. */
lemma F06_03_InfeasibleVectorIsAllZero(items: seq<BudgetItem>, limit: nat, i: nat)
  requires !DescribedOk(items, limit)
  requires 0 <= i < |items|
  requires |EffectiveGrants(items, limit)| == |items|
  ensures EffectiveGrants(items, limit)[i] == 0
{
  F06_03_ZeroGrantsLength(|items|);
  F06_03_ZeroGrantsAllZero(|items|, i);
}

/**
 * F06-03/F06-04 — no first-name privilege: two positions holding the SAME
 * record receive the SAME grant, because the grant inspects only the record's
 * own bounded demand and the roster-wide extra — never the index.
 */
lemma F06_04_NoPositionalPrivilege(items: seq<BudgetItem>, limit: nat, i: nat, j: nat)
  requires 0 <= i < |items|
  requires 0 <= j < |items|
  requires items[i] == items[j]
  requires |EffectiveGrants(items, limit)| == |items|
  ensures EffectiveGrants(items, limit)[i] == EffectiveGrants(items, limit)[j]
{
  if DescribedOk(items, limit) {
    var extra := ExtraPerEntry(items, limit);
    FC1_4_GrantsLength(items, extra);
    F06_03_GrantsAtIndex(items, extra, i);
    F06_03_GrantsAtIndex(items, extra, j);
  } else {
    F06_03_ZeroGrantsLength(|items|);
    F06_03_ZeroGrantsAllZero(|items|, i);
    F06_03_ZeroGrantsAllZero(|items|, j);
  }
}

// ---------------------------------------------------------------------------
// F06-05 — the numeric budget guard
// ---------------------------------------------------------------------------

/**
 * The abstract NUMERIC budget input: an integer magnitude plus a validity flag
 * standing for `Number.isSafeInteger(value)`. The production boundary accepts a
 * numeric budget ONLY when it is a safe integer inside the inclusive 0..16384
 * policy; every other numeric input normalizes to the 4096 DEFAULT — never
 * clamped to the ceiling, never coerced to names-only, never an exception.
 * `0` is a VALID names-only budget.
 *
 * ABSTRACTION: the real JavaScript guard (`Number.isSafeInteger` plus the range
 * conjuncts in `allocateSkillCatalogue`) and the string override normalization
 * (`normalizeSkillCatalogueBudget`) are bound by the executable production
 * controls (B01..B05) — this model only proves the normalized relation.
 */
datatype RawBudget = RawBudget(value: int, safeInt: bool)

function NormalizeNumericBudget(raw: RawBudget): nat
{
  if !raw.safeInt then M06_CATALOGUE_DEFAULT
  else if raw.value < 0 then M06_CATALOGUE_DEFAULT
  else if raw.value > M06_CATALOGUE_CEILING then M06_CATALOGUE_DEFAULT
  else raw.value as nat
}

lemma F06_05_OutOfRangeNumericFallsBackToDefault()
  ensures NormalizeNumericBudget(RawBudget(-1, true)) == M06_CATALOGUE_DEFAULT
  ensures NormalizeNumericBudget(RawBudget(16385, true)) == M06_CATALOGUE_DEFAULT
  ensures NormalizeNumericBudget(RawBudget(1000000, true)) == M06_CATALOGUE_DEFAULT
  ensures NormalizeNumericBudget(RawBudget(9007199254740991, true)) == M06_CATALOGUE_DEFAULT
{
}

lemma F06_05_UnsafeNumericFallsBackToDefault()
  ensures NormalizeNumericBudget(RawBudget(4096, false)) == M06_CATALOGUE_DEFAULT
  ensures NormalizeNumericBudget(RawBudget(0, false)) == M06_CATALOGUE_DEFAULT
{
}

lemma F06_05_InclusiveBoundsAreAccepted(value: int)
  requires 0 <= value <= M06_CATALOGUE_CEILING
  ensures NormalizeNumericBudget(RawBudget(value, true)) == value as nat
{
}

lemma F06_05_ZeroIsValidNamesOnlyBudget()
  ensures NormalizeNumericBudget(RawBudget(0, true)) == 0
{
}

lemma F06_05_CeilingIsAccepted()
  ensures NormalizeNumericBudget(RawBudget(M06_CATALOGUE_CEILING, true))
    == M06_CATALOGUE_CEILING
{
}

// NOTE (F06-05, bounded work): every allocation function above recurses on the
// ROSTER (`decreases |items|`) or on a roster-sized count (`decreases n`). No
// recursion measure is the budget magnitude, so the traversals are finite and
// roster-bounded for ANY limit. The production-measured instantiation of this
// bound is the E11 bounded-work witness, not a theorem here.

// ---------------------------------------------------------------------------
// F06-06 — observation independence
// ---------------------------------------------------------------------------

/**
 * F06-06 — the allocation is a PURE function of the eligible roster and the
 * normalized limit. No observation, telemetry or observer-state parameter
 * appears anywhere in the allocator signature itself; the load-bearing runtime
 * evidence (an absent / off / throwing / malformed / late observer cannot
 * alter allocation or completion) is the paired production witness V07/E10.
 *
 * ACT-CLINEMM-MPS-06-C2 upgrades the earlier reflexive "determinism" lemma to
 * a genuine bounded differential over two INDEPENDENTLY chosen observation
 * dispositions. The observation is a separate, optional report `ObservationReport`
 * that is allowed to differ; the projected allocation view (catalogue segments,
 * identities and grants) and the incumbent delivery/authority decision must be
 * EQUAL across any two dispositions for the same admitted roster and authority
 * input. This is an erasure/projection property, not a repeated pure call.
 */
lemma F06_06_EmptyRosterRendersNothing(limit: nat)
  ensures RenderedLength([], limit) == 0
  ensures |RenderSegments([], limit)| == 0
  ensures |EffectiveGrants([], limit)| == 0
{
}

/** A bounded observer disposition independently chosen for a paired run. */
datatype ObserverDisposition = ObsHealthy | ObsAbsent | ObsDisabled | ObsFault | ObsLoss

/** The optional structured telemetry report an observation may (not) produce. */
datatype ObservationReport = NoReport | Reported(count: nat)

/** Observation depends on ONLY its own disposition and an inert eligible count. */
function Observe(d: ObserverDisposition, eligible: nat): ObservationReport
{
  match d
  case ObsHealthy => Reported(eligible)
  case _ => NoReport
}

/** The incumbent delivery/authority input — independent of any observation. */
datatype AuthorityInput = AuthorityInput(admitted: bool)
datatype DeliveryDecision = Deliver | Deny

/** Incumbent completion/authority decision: a function of the authority input. */
function DeliverAuthority(a: AuthorityInput): DeliveryDecision
{
  if a.admitted then Deliver else Deny
}

/** The observable allocation view (catalogue segments, grants and length). */
datatype AllocationView = AllocationView(
  segments: seq<Segment>,
  grants: seq<nat>,
  rendered: nat
)

function Allocate(items: seq<AddressedItem>, limit: nat): AllocationView
{
  var b := BudgetOf(items);
  AllocationView(RenderSegments(items, limit), EffectiveGrants(b, limit), RenderedLength(b, limit))
}

/** A paired run result: the allocation view, the optional report and the decision. */
datatype RunResult = RunResult(
  view: AllocationView,
  report: ObservationReport,
  decision: DeliveryDecision
)

/**
 * One run under a chosen observation disposition. The observation is genuinely
 * wired into the result (its report is a field), so the disposition is not an
 * ignored parameter — yet the allocation view and the authority decision do
 * not depend on it.
 */
function RunObserved(
  d: ObserverDisposition,
  items: seq<AddressedItem>,
  limit: nat,
  a: AuthorityInput
): RunResult
{
  RunResult(Allocate(items, limit), Observe(d, |items|), DeliverAuthority(a))
}

/**
 * F06-06 — NON-INTERFERENCE: for ANY two independently chosen observation
 * dispositions, the projected catalogue/identity/grants view and the incumbent
 * delivery/authority decision are EQUAL for the same admitted roster, limit and
 * authority input. Only the optional telemetry report may differ.
 */
lemma F06_06_ObservationNonInterference(
  d1: ObserverDisposition,
  d2: ObserverDisposition,
  items: seq<AddressedItem>,
  limit: nat,
  a: AuthorityInput
)
  ensures RunObserved(d1, items, limit, a).view == RunObserved(d2, items, limit, a).view
  ensures RunObserved(d1, items, limit, a).decision
    == RunObserved(d2, items, limit, a).decision
  ensures RunObserved(d1, items, limit, a).view.segments
    == RenderSegments(items, limit)
{
}

/** The observation is genuinely wired: two dispositions CAN produce different reports. */
lemma F06_06_ObservationIsActuallyWired()
  ensures Observe(ObsHealthy, 3) == Reported(3)
  ensures Observe(ObsAbsent, 3) == NoReport
  ensures Observe(ObsFault, 3) == NoReport
  ensures Observe(ObsHealthy, 3) != Observe(ObsAbsent, 3)
  ensures RunObserved(ObsHealthy, [], 0, AuthorityInput(true)).report
    != RunObserved(ObsAbsent, [], 0, AuthorityInput(true)).report
{
}

/** The authority decision depends only on the authority input, never the observer. */
lemma F06_06_AuthorityIndependentOfObserver(a: AuthorityInput)
  ensures forall d: ObserverDisposition :: DeliverAuthority(a) == RunObserved(d, [], 0, a).decision
{
}

// ===========================================================================
// ACT-CLINEMM-MPS-06-C2 — F06 proof-adequacy extension (eligibility-linked
// identity projection, segment/spend/vector tie-together, cross-sequence
// permutation & rename conservation, unified numeric guard relation).
// ===========================================================================

// ---------------------------------------------------------------------------
// F06-01 — eligibility-linked identity/segment projection
// ---------------------------------------------------------------------------

/**
 * A catalogue candidate carrying its normalized MPS02 record (the eligibility
 * relation `InModelCatalog` is NOT assumed — it is the filter) and its budget.
 */
datatype CatalogueCandidate = CatalogueCandidate(record: Record, item: BudgetItem)

/** The model-eligible records of a candidate roster, order preserved. */
function EligibleRecords(cs: seq<CatalogueCandidate>): seq<Record>
  decreases |cs|
{
  if |cs| == 0 then []
  else if InModelCatalog(cs[0].record) then [cs[0].record] + EligibleRecords(cs[1..])
  else EligibleRecords(cs[1..])
}

/** The addressed eligible projection fed to the fair allocator, order preserved. */
function EligibleAddressed(cs: seq<CatalogueCandidate>): seq<AddressedItem>
  decreases |cs|
{
  if |cs| == 0 then []
  else if InModelCatalog(cs[0].record) then
    [AddressedItem(cs[0].record.id, cs[0].item)] + EligibleAddressed(cs[1..])
  else EligibleAddressed(cs[1..])
}

/** The record identities, order preserved. */
function RecordIds(rs: seq<Record>): seq<nat>
  decreases |rs|
{
  if |rs| == 0 then []
  else [rs[0].id] + RecordIds(rs[1..])
}

lemma InModelCatalogImplies(r: Record)
  requires InModelCatalog(r)
  ensures r.enabled
  ensures Normalize(r.raw) == NormMode(Ordinary)
  ensures r.modelAdmitted
{
}

/** Every eligible record is in the model catalogue and is enabled/ordinary/admitted. */
lemma F06_01_EligibleRecordsAreModelCatalog(cs: seq<CatalogueCandidate>)
  ensures forall r :: r in EligibleRecords(cs) ==> InModelCatalog(r)
  ensures forall r :: r in EligibleRecords(cs) ==>
    (r.enabled && Normalize(r.raw) == NormMode(Ordinary) && r.modelAdmitted)
  decreases |cs|
{
  if |cs| > 0 {
    F06_01_EligibleRecordsAreModelCatalog(cs[1..]);
    if InModelCatalog(cs[0].record) {
      InModelCatalogImplies(cs[0].record);
    }
  }
}

/** Disabled, user-only and malformed records are NOT eligible. */
lemma F06_01_DisabledExcludedFromEligible(r: Record)
  requires !r.enabled
  ensures !InModelCatalog(r)
{
}

lemma F06_01_UserOnlyExcludedFromEligible(r: Record)
  requires r.raw == BoolTrue
  ensures !InModelCatalog(r)
{
}

lemma F06_01_MalformedExcludedFromEligible(r: Record)
  requires r.raw == Malformed
  ensures !InModelCatalog(r)
{
}

/** The eligible-addressed identities are exactly the eligible-record identities. */
lemma F06_01_EligibleAddressedIdsMatchRecords(cs: seq<CatalogueCandidate>)
  ensures AddressedIds(EligibleAddressed(cs)) == RecordIds(EligibleRecords(cs))
  decreases |cs|
{
  if |cs| > 0 {
    F06_01_EligibleAddressedIdsMatchRecords(cs[1..]);
  }
}

/**
 * F06-01 — the emitted segment identity rows are the ELIGIBLE projection: the
 * renderer emits the eligible identities verbatim (no drop/duplicate/reorder),
 * in BOTH allocation branches (including a name floor that alone overflows),
 * and every emitted identity is a model-eligible record's id.
 */
lemma F06_01_EmittedIdentitiesAreEligibleProjection(
  cs: seq<CatalogueCandidate>,
  limit: nat
)
  ensures SegmentIds(RenderSegments(EligibleAddressed(cs), limit))
    == AddressedIds(EligibleAddressed(cs))
  ensures SegmentIds(RenderSegments(EligibleAddressed(cs), limit))
    == RecordIds(EligibleRecords(cs))
  ensures |RenderSegments(EligibleAddressed(cs), limit)| == |EligibleAddressed(cs)|
  ensures forall r :: r in EligibleRecords(cs) ==> InModelCatalog(r)
{
  F06_01_NoDroppedOrDuplicatedAddress(EligibleAddressed(cs), limit);
  F06_01_EligibleAddressedIdsMatchRecords(cs);
  F06_01_EligibleRecordsAreModelCatalog(cs);
}

// ---------------------------------------------------------------------------
// F06-02 / F06-03 — segment grant vector, spend and FC1-4 functions tied
// together at the executable entrypoint
// ---------------------------------------------------------------------------

/** Sum of a natural-number vector. */
function SeqSum(xs: seq<nat>): nat
  decreases |xs|
{
  if |xs| == 0 then 0
  else xs[0] + SeqSum(xs[1..])
}

/** The grants a rendered segment stream actually emits, order preserved. */
function SegmentGrants(segs: seq<Segment>): seq<nat>
  decreases |segs|
{
  if |segs| == 0 then []
  else [segs[0].grant] + SegmentGrants(segs[1..])
}

lemma BudgetOfLength(items: seq<AddressedItem>)
  ensures |BudgetOf(items)| == |items|
  decreases |items|
{
  if |items| > 0 {
    BudgetOfLength(items[1..]);
  }
}

lemma EffectiveGrantsFeasible(items: seq<BudgetItem>, limit: nat)
  requires DescribedOk(items, limit)
  ensures EffectiveGrants(items, limit) == Grants(items, ExtraPerEntry(items, limit))
{
}

lemma EffectiveGrantsInfeasible(items: seq<BudgetItem>, limit: nat)
  requires !DescribedOk(items, limit)
  ensures EffectiveGrants(items, limit) == ZeroGrants(|items|)
{
}

lemma RenderWithFeasibleMatchesGrants(items: seq<AddressedItem>, extra: nat)
  ensures SegmentGrants(RenderSegmentsWith(items, true, extra))
    == Grants(BudgetOf(items), extra)
  decreases |items|
{
  if |items| > 0 {
    RenderWithFeasibleMatchesGrants(items[1..], extra);
  }
}

lemma RenderWithInfeasibleAllZero(items: seq<AddressedItem>, extra: nat)
  ensures SegmentGrants(RenderSegmentsWith(items, false, extra)) == ZeroGrants(|items|)
  decreases |items|
{
  if |items| > 0 {
    RenderWithInfeasibleAllZero(items[1..], extra);
  }
}

/** F06-03 — the emitted segment grant VECTOR equals the FC1-4 effective vector. */
lemma F06_02_SegmentGrantsEqualEffective(items: seq<AddressedItem>, limit: nat)
  ensures SegmentGrants(RenderSegments(items, limit))
    == EffectiveGrants(BudgetOf(items), limit)
{
  var b := BudgetOf(items);
  BudgetOfLength(items);
  if DescribedOk(b, limit) {
    RenderWithFeasibleMatchesGrants(items, ExtraPerEntry(b, limit));
  } else {
    RenderWithInfeasibleAllZero(items, 0);
  }
}

lemma SeqSumGrantsMatches(items: seq<BudgetItem>, extra: nat)
  ensures SeqSum(Grants(items, extra)) == SumGrants(items, extra)
  decreases |items|
{
  if |items| > 0 {
    SeqSumGrantsMatches(items[1..], extra);
  }
}

lemma SeqSumZeroGrants(n: nat)
  ensures SeqSum(ZeroGrants(n)) == 0
  decreases n
{
  if n > 0 {
    SeqSumZeroGrants(n - 1);
  }
}

/** F06-03 — the emitted grant vector's sum equals the fair spend SumGrants. */
lemma F06_03_EmittedGrantSumTiesToSpend(items: seq<AddressedItem>, limit: nat)
  ensures SeqSum(SegmentGrants(RenderSegments(items, limit))) ==
    (if DescribedOk(BudgetOf(items), limit)
     then SumGrants(BudgetOf(items), ExtraPerEntry(BudgetOf(items), limit))
     else 0)
{
  var b := BudgetOf(items);
  F06_02_SegmentGrantsEqualEffective(items, limit);
  if DescribedOk(b, limit) {
    SeqSumGrantsMatches(b, ExtraPerEntry(b, limit));
  } else {
    SeqSumZeroGrants(|b|);
  }
}

/** F06-02 — the rendered length ties to floor + separators + described + grants. */
lemma F06_03_RenderedEqualsFloorPlusSpendParts(items: seq<AddressedItem>, limit: nat)
  ensures DescribedOk(BudgetOf(items), limit) ==>
    RenderedLength(BudgetOf(items), limit) ==
      NameFloor(BudgetOf(items))
      + M06_SEPARATOR * DescribedCount(BudgetOf(items), ExtraPerEntry(BudgetOf(items), limit))
      + SumGrants(BudgetOf(items), ExtraPerEntry(BudgetOf(items), limit))
{
  var b := BudgetOf(items);
  if DescribedOk(b, limit) {
    F06_02_SpendIsSeparatorPlusGrants(b, ExtraPerEntry(b, limit));
  }
}

// ---------------------------------------------------------------------------
// F06-04 — cross-sequence permutation / rename conservation
// ---------------------------------------------------------------------------

/** A generic additive fold over a per-item measure. */
function SumF(items: seq<BudgetItem>, f: BudgetItem -> nat): nat
  decreases |items|
{
  if |items| == 0 then 0
  else f(items[0]) + SumF(items[1..], f)
}

function AddressLenOf(b: BudgetItem): nat { b.addressLen }
function KOf(b: BudgetItem): nat { if Demand(b.descLen) > 0 then 1 else 0 }

lemma SumF_EqualsAddressSum(items: seq<BudgetItem>)
  ensures SumF(items, AddressLenOf) == AddressSum(items)
  decreases |items|
{
  if |items| > 0 {
    SumF_EqualsAddressSum(items[1..]);
  }
}

lemma SumF_EqualsK(items: seq<BudgetItem>)
  ensures SumF(items, KOf) == K(items)
  decreases |items|
{
  if |items| > 0 {
    SumF_EqualsK(items[1..]);
  }
}

lemma SumF_EqualsReserveSum(items: seq<BudgetItem>)
  ensures SumF(items, ReserveOne) == ReserveSum(items)
  decreases |items|
{
  if |items| > 0 {
    SumF_EqualsReserveSum(items[1..]);
  }
}

/**
 * A permutation relation over budget items, expressed by repeated occurrence
 * removal — it allows DUPLICATE equal records and does NOT assume unique
 * address lengths. It captures an explicit occurrence matching between the two
 * sequences.
 */
predicate IsPermutation(a: seq<BudgetItem>, b: seq<BudgetItem>)
  decreases |a|
{
  if |a| == 0 then |b| == 0
  else |b| == |a| && (exists k :: 0 <= k < |b| && b[k] == a[0] && IsPermutation(a[1..], b[0..k] + b[k+1..]))
}

lemma IsPermutationLength(a: seq<BudgetItem>, b: seq<BudgetItem>)
  requires IsPermutation(a, b)
  ensures |a| == |b|
{
  if |a| == 0 {
  } else {
    var k :| 0 <= k < |b| && b[k] == a[0] && IsPermutation(a[1..], b[0..k] + b[k+1..]);
  }
}

lemma SumF_RemoveAt(items: seq<BudgetItem>, k: nat, f: BudgetItem -> nat)
  requires 0 <= k < |items|
  ensures SumF(items, f) == f(items[k]) + SumF(items[0..k] + items[k+1..], f)
  decreases k
{
  if k == 0 {
    assert items[0..0] + items[1..] == items[1..];
  } else {
    assert items[0..k] + items[k+1..] == [items[0]] + (items[1..k] + items[k+1..]);
    assert items[1..k] + items[k+1..] == items[1..][0..k-1] + items[1..][k..];
    SumF_RemoveAt(items[1..], k - 1, f);
  }
}

lemma SumF_IsPermutation(a: seq<BudgetItem>, b: seq<BudgetItem>, f: BudgetItem -> nat)
  requires IsPermutation(a, b)
  ensures SumF(a, f) == SumF(b, f)
  decreases |a|
{
  if |a| == 0 {
  } else {
    var k :| 0 <= k < |b| && b[k] == a[0] && IsPermutation(a[1..], b[0..k] + b[k+1..]);
    SumF_RemoveAt(b, k, f);
    SumF_IsPermutation(a[1..], b[0..k] + b[k+1..], f);
  }
}

lemma MemberInRemoveAt(b: seq<BudgetItem>, k: nat, x: BudgetItem)
  requires 0 <= k < |b|
  requires x in b
  requires x != b[k]
  ensures x in b[0..k] + b[k+1..]
{
}

lemma IsPermutation_MemberOfB(a: seq<BudgetItem>, b: seq<BudgetItem>, x: BudgetItem)
  requires IsPermutation(a, b)
  requires x in b
  ensures x in a
  decreases |a|
{
  if |a| == 0 {
  } else {
    var k :| 0 <= k < |b| && b[k] == a[0] && IsPermutation(a[1..], b[0..k] + b[k+1..]);
    if x == b[k] {
      assert x == a[0];
    } else {
      MemberInRemoveAt(b, k, x);
      IsPermutation_MemberOfB(a[1..], b[0..k] + b[k+1..], x);
    }
  }
}

/**
 * F06-04 — across two sequences that are an occurrence-matched permutation of
 * the same (address-length, bounded-demand) item multiset, the name floor, the
 * reservation, the described count, the feasibility and the roster-wide extra
 * are ALL equal.
 */
lemma F06_04_RosterWideEqualities(a: seq<BudgetItem>, b: seq<BudgetItem>, limit: nat)
  requires IsPermutation(a, b)
  ensures NameFloor(a) == NameFloor(b)
  ensures ReserveSum(a) == ReserveSum(b)
  ensures K(a) == K(b)
  ensures AddressSum(a) == AddressSum(b)
  ensures DescribedOk(a, limit) == DescribedOk(b, limit)
  ensures ExtraPerEntry(a, limit) == ExtraPerEntry(b, limit)
{
  IsPermutationLength(a, b);
  SumF_EqualsAddressSum(a);
  SumF_EqualsAddressSum(b);
  SumF_IsPermutation(a, b, AddressLenOf);
  SumF_EqualsK(a);
  SumF_EqualsK(b);
  SumF_IsPermutation(a, b, KOf);
  SumF_EqualsReserveSum(a);
  SumF_EqualsReserveSum(b);
  SumF_IsPermutation(a, b, ReserveOne);
  if |a| > 0 {
    FC1_4_NameFloorIsAddressesPlusSeparators(a);
    FC1_4_NameFloorIsAddressesPlusSeparators(b);
  } else {
    assert |b| == 0;
  }
  assert DescribedOk(a, limit) == DescribedOk(b, limit);
  if DescribedOk(a, limit) {
    assert ExtraPerEntry(a, limit)
      == (limit - NameFloor(a) - ReserveSum(a)) / K(a);
    assert ExtraPerEntry(b, limit)
      == (limit - NameFloor(b) - ReserveSum(b)) / K(b);
  } else {
    assert ExtraPerEntry(a, limit) == 0;
    assert ExtraPerEntry(b, limit) == 0;
  }
}

/**
 * F06-04 — per-occurrence grant correspondence: every occurrence in the second
 * sequence has a matched occurrence in the first with the SAME item
 * (address-length and bounded demand) and the SAME effective grant. This relates
 * each matched identity/occurrence, not merely sorted grant counts or lengths.
 */
lemma F06_04_PerOccurrenceGrantCorrespondence(
  a: seq<BudgetItem>,
  b: seq<BudgetItem>,
  limit: nat,
  j: nat
)
  requires IsPermutation(a, b)
  requires 0 <= j < |b|
  requires |EffectiveGrants(a, limit)| == |a|
  requires |EffectiveGrants(b, limit)| == |b|
  ensures exists i :: (0 <= i < |a| && a[i] == b[j] && EffectiveGrants(a, limit)[i] == EffectiveGrants(b, limit)[j])
{
  IsPermutationLength(a, b);
  F06_04_RosterWideEqualities(a, b, limit);
  IsPermutation_MemberOfB(a, b, b[j]);
  var i :| 0 <= i < |a| && a[i] == b[j];
  if DescribedOk(a, limit) {
    var extra := ExtraPerEntry(a, limit);
    EffectiveGrantsFeasible(a, limit);
    EffectiveGrantsFeasible(b, limit);
    FC1_4_GrantsLength(a, extra);
    FC1_4_GrantsLength(b, extra);
    F06_03_GrantsAtIndex(a, extra, i);
    F06_03_GrantsAtIndex(b, ExtraPerEntry(b, limit), j);
    assert EffectiveGrants(a, limit)[i] == GrantFor(a[i], extra);
    assert EffectiveGrants(b, limit)[j] == GrantFor(b[j], ExtraPerEntry(b, limit));
    assert ExtraPerEntry(b, limit) == extra;
    assert GrantFor(a[i], extra) == GrantFor(b[j], extra);
  } else {
    EffectiveGrantsInfeasible(a, limit);
    EffectiveGrantsInfeasible(b, limit);
    F06_03_ZeroGrantsLength(|a|);
    F06_03_ZeroGrantsLength(|b|);
    F06_03_ZeroGrantsAllZero(|a|, i);
    F06_03_ZeroGrantsAllZero(|b|, j);
  }
}

// ---------------------------------------------------------------------------
// F06-05 — unified numeric guard validity relation
// ---------------------------------------------------------------------------

/**
 * F06-05 — the complete normalized relation: a numeric budget is accepted iff it
 * is a safe integer inside the inclusive 0..16384 policy (zero included), and
 * every other numeric input (negative, out of range, non-safe) yields 4096.
 */
lemma F06_05_ValidityRelation(value: int, safeInt: bool)
  ensures NormalizeNumericBudget(RawBudget(value, safeInt)) ==
    (if safeInt && 0 <= value <= M06_CATALOGUE_CEILING
     then value as nat
     else M06_CATALOGUE_DEFAULT)
{
}


