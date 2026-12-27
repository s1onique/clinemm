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

