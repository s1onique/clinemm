// ACT-CLINEMM-DHP-03-02-DURABLE-TOOL-RESULT-REFERENCE-RECOVERY-01
//
// SOURCE-LINKED FORMAL MODEL of the production durable tool-result reference
// recovery decision seam:
//
//   sdk/packages/core/src/session/services/tool-result-cache.ts
//     toolResultReferenceId(sessionId, toolUseId, content)
//     ToolResultCache.uriForResult(result)
//     ToolResultCache.read(uri)                     (resident -> canonical fallback)
//     ToolResultCache.advanceIteration / clear      (volatile eviction)
//   sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts
//     canonicalRecoveryOccurrences()                (authoritative retained set)
//     MessageBuilder.getToolResultRecovery          (model-facing notice)
//
// ABSTRACTION / EXPLICIT ASSUMPTIONS (stated; NOT encoded as axioms):
//
//   A1. PAYLOAD. A canonical tool result's content is modelled as `seq<nat>`
//       (the production content is UTF-8 text or JSON text; exact byte
//       correspondence to the real string is established by the real-seam
//       tests, not by this model).
//   A2. CONTENT DIGEST AND COLLISION RESISTANCE. The production reference
//       identity is a SHA-256 hex digest over (owning sessionId, canonical
//       tool_use_id, content). This model identifies the digest with the
//       exact content value (Reference.content). That identification is an
//       EXPLICIT CRYPTOGRAPHIC ASSUMPTION: SHA-256 collision resistance makes
//       "same digest" equivalent to "same canonical content". The model does
//       NOT prove collision resistance and does not claim it.
//   A3. OCCURRENCE IDENTITY. Occurrence identity is (toolUseId, content)
//       inside ONE owning session. The digest/content alone is NOT occurrence
//       identity: two occurrences with equal payload and distinct tool-use ids
//       are distinct. The reference identity (sessionId, toolUseId, content)
//       is opaque; occurrence identity is a pair, reference identity a triple.
//   A4. AUTHORITATIVE RETENTION. `State.retained` is the canonical input the
//       OWNING session presents as its eligible oversized tool-result
//       occurrences at the decision boundary (production:
//       canonicalRecoveryOccurrences over the session's own transcript). The
//       boundary between that retained set and an acknowledged durable save is
//       an EXPLICIT ENVIRONMENTAL ASSUMPTION: this model does not prove
//       filesystem acknowledgment/durability. That boundary is established
//       (with stated limits) by the real-seam persistence tests (R1/R2/R8),
//       not here.
//   A5. VOLATILE RESIDENCY. `State.resident` is the bounded in-memory
//       ToolResultCache residency (bytes / idle-iteration bounded). It is an
//       optimization: it can satisfy a lookup inside one runtime instance, it
//       never survives `clear`/eviction or a reconstructed runtime.
//   A5b. RESIDENT BINDING AND STALENESS (ACT-CLINEMM-DHP-03-02-C1).
//       Production stores, with each resident copy, the occurrence identity it
//       was issued for (session, tool-use id, canonical-content digest). A
//       resident entry is modelled as carrying exactly that reference binding
//       (WellFormed). Production does NOT eagerly evict a resident copy when
//       the authoritative occurrence goes away, so a STALE resident entry is a
//       REACHABLE state; every decision here filters resident entries by
//       authoritative retention (`ResidentHit` / `ResidentResolution`), which
//       is what the production decision seam does. A resident entry for a
//       different occurrence of the same tool-use id is therefore never a hit.
//   A6. OUT OF SCOPE. Filesystem persistence fidelity, fsync/atomic write,
//       OS process restart, editor/host integration and live provider
//       behaviour are NOT modelled as theorems here; they are covered (with
//       stated limits) by the real-seam tests.
//
// PROOF OBLIGATIONS: F1 identity soundness/non-aliasing, F2 stable identity
// across reconstruction, F3 orthogonal lifetimes (eviction vs authoritative
// removal), F4 publication/unavailable-state safety, F5 exact content
// conservation, F6 finite-transition composition. NonVacuityReachableStates
// proves concrete reachable positive and unavailable states.

datatype Occurrence = Occurrence(toolUseId: string, content: seq<nat>)

datatype Reference = Reference(
  sessionId: string,
  toolUseId: string,
  content: seq<nat>
)

datatype CachedEntry = CachedEntry(ref: Reference, occurrence: Occurrence)

datatype State = State(
  owner: string,
  retained: seq<Occurrence>,
  resident: seq<CachedEntry>,
  producerCalls: nat
)

// ACT-CLINEMM-DHP-03-02-C1 notice decision. `Notice(occ)` means the model-facing
// projection offers a recovery reference; the reference denotes EXACTLY `occ`.
datatype NoticeDecision =
  | NoNotice
  | Notice(occurrence: Occurrence)

datatype Reason = OwnerMismatch | NoCanonicalMatch | AmbiguousCanonicalMatch

datatype Resolution =
  | ResolvedFromResident(occurrence: Occurrence)
  | ResolvedFromCanonical(occurrence: Occurrence)
  | Unavailable(reason: Reason)

datatype Step =
  | Publish(occ: Occurrence, committed: bool)
  | Reconstruct
  | Evict
  | RemoveAuthoritative(occ: Occurrence)

function RefOf(sessionId: string, occ: Occurrence): Reference {
  Reference(sessionId, occ.toolUseId, occ.content)
}

predicate EligibleOccurrence(occ: Occurrence) {
  occ.toolUseId != ""
}

// ACT-CLINEMM-DHP-03-02-C1: a resident entry carries the binding of the
// occurrence it was issued for. Production does NOT eagerly evict a resident
// entry when the authoritative occurrence goes away (authoritative removal is
// the occurrence leaving the owning session's retained transcript). Such a
// STALE resident entry is permitted in a reachable state; every decision below
// filters resident entries by authoritative retention, so a stale entry is
// never observable. This models the actual supported production transition
// instead of assuming the cache is cleaned in lock-step with the transcript.
predicate WellFormed(s: State) {
  forall i :: 0 <= i < |s.resident| ==>
    s.resident[i].ref == RefOf(s.owner, s.resident[i].occurrence)
}

// ---------------------------------------------------------------------------
// Canonical occurrence matching (production: canonicalMatches(id))
// ---------------------------------------------------------------------------

function CanonicalMatches(
  retained: seq<Occurrence>,
  ref: Reference,
  sessionId: string
): seq<Occurrence>
  decreases |retained|
{
  if |retained| == 0 then []
  else if RefOf(sessionId, retained[0]) == ref then
    [retained[0]] + CanonicalMatches(retained[1..], ref, sessionId)
  else
    CanonicalMatches(retained[1..], ref, sessionId)
}

// Production canonical resolution: exactly ONE canonical match resolves.
// Zero matches and ambiguous (>= 2) matches are honest unavailability.
function CanonicalResolution(
  retained: seq<Occurrence>,
  ref: Reference,
  sessionId: string
): Resolution {
  var matches := CanonicalMatches(retained, ref, sessionId);
  if |matches| == 0 then Unavailable(NoCanonicalMatch)
  else if |matches| == 1 then ResolvedFromCanonical(matches[0])
  else Unavailable(AmbiguousCanonicalMatch)
}

// Production resident lookup (ToolResultCache.entries) then canonical fallback.
// ACT-CLINEMM-DHP-03-02-C1: a resident entry answers a lookup ONLY when it is
// bound to the queried reference AND the occurrence it binds is still
// authoritatively retained. A stale resident entry is transparent.
function ResidentResolution(
  resident: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>,
  sessionId: string
): Resolution
  decreases |resident|
{
  if |resident| == 0 then CanonicalResolution(retained, ref, sessionId)
  else if resident[0].ref == ref && resident[0].occurrence in retained then
    ResolvedFromResident(resident[0].occurrence)
  else
    ResidentResolution(resident[1..], ref, retained, sessionId)
}

// Production read(uri): owning-session check, resident hit, else canonical.
function Resolve(s: State, ref: Reference): Resolution {
  if ref.sessionId != s.owner then
    Unavailable(OwnerMismatch)
  else
    ResidentResolution(s.resident, ref, s.retained, s.owner)
}

// Production notice decision (uriForResult): resident hit OR exactly one
// canonical match. Bound to the same availability condition as Resolve, and
// bound to the FULL occurrence identity: the resident entry must be bound to
// Reference(owner, occ.toolUseId, occ.content) AND the occurrence must still
// be authoritatively retained. A resident entry for a DIFFERENT occurrence
// (same tool-use id, different content) is not a hit, and an uncommitted or
// removed occurrence is never offered.
function ResidentHit(
  resident: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>
): bool
  decreases |resident|
{
  if |resident| == 0 then false
  else if resident[0].ref == ref && resident[0].occurrence in retained then true
  else ResidentHit(resident[1..], ref, retained)
}

function NoticeAvailable(s: State, occ: Occurrence): bool {
  ResidentHit(s.resident, RefOf(s.owner, occ), s.retained) ||
    |CanonicalMatches(s.retained, RefOf(s.owner, occ), s.owner)| == 1
}

// The notice decision names the EXACT occurrence the emitted reference
// denotes: either no notice, or that occurrence itself.
function NoticeDecisionOf(s: State, occ: Occurrence): NoticeDecision {
  if NoticeAvailable(s, occ) then Notice(occ) else NoNotice
}

predicate ResolutionAvailable(r: Resolution) {
  match r
  case Unavailable(_) => false
  case _ => true
}

// ---------------------------------------------------------------------------
// Supported lifecycle transitions
// ---------------------------------------------------------------------------

function FilterOutOccurrence(
  xs: seq<Occurrence>,
  occ: Occurrence
): seq<Occurrence>
  decreases |xs|
{
  if |xs| == 0 then []
  else if xs[0] == occ then FilterOutOccurrence(xs[1..], occ)
  else [xs[0]] + FilterOutOccurrence(xs[1..], occ)
}

function FilterOutResidentEntry(
  xs: seq<CachedEntry>,
  occ: Occurrence
): seq<CachedEntry>
  decreases |xs|
{
  if |xs| == 0 then []
  else if xs[0].occurrence == occ then FilterOutResidentEntry(xs[1..], occ)
  else [xs[0]] + FilterOutResidentEntry(xs[1..], occ)
}

// Publication: a committed eligible occurrence enters the authoritative
// retained set. Failed publication (committed == false) or an ineligible
// occurrence changes NOTHING (no durable availability is created).
function PublishStep(s: State, occ: Occurrence, committed: bool): State {
  if committed && EligibleOccurrence(occ) then
    State(s.owner, s.retained + [occ], s.resident, s.producerCalls)
  else
    s
}

function ApplyStep(s: State, step: Step): State {
  match step
  case Publish(occ, committed) => PublishStep(s, occ, committed)
  case Reconstruct => State(s.owner, s.retained, [], s.producerCalls)
  case Evict => State(s.owner, s.retained, [], s.producerCalls)
  // ACT-CLINEMM-DHP-03-02-C1 production refinement: authoritative removal is
  // the occurrence leaving the owning session's retained transcript. The
  // volatile cache is NOT eagerly cleaned in lock-step; the stale resident
  // entry stays in the cache but is filtered out of every decision by the
  // authoritative-retention condition, so availability ends immediately.
  case RemoveAuthoritative(occ) =>
    State(
      s.owner,
      FilterOutOccurrence(s.retained, occ),
      s.resident,
      s.producerCalls
    )
}

function ApplySteps(s: State, steps: seq<Step>): State
  decreases |steps|
{
  if |steps| == 0 then s
  else ApplySteps(ApplyStep(s, steps[0]), steps[1..])
}

// ---------------------------------------------------------------------------
// Helper lemmas: canonical match membership
// ---------------------------------------------------------------------------

lemma CanonicalMatchesInRetained(
  retained: seq<Occurrence>,
  ref: Reference,
  sessionId: string,
  occ: Occurrence
)
  requires occ in CanonicalMatches(retained, ref, sessionId)
  ensures occ in retained && RefOf(sessionId, occ) == ref
  decreases |retained|
{
  if |retained| > 0 {
    if RefOf(sessionId, retained[0]) == ref {
      if occ != retained[0] {
        CanonicalMatchesInRetained(retained[1..], ref, sessionId, occ);
      }
    } else {
      CanonicalMatchesInRetained(retained[1..], ref, sessionId, occ);
    }
  }
}

lemma CanonicalMatchesCovers(
  retained: seq<Occurrence>,
  ref: Reference,
  sessionId: string,
  occ: Occurrence
)
  requires occ in retained && RefOf(sessionId, occ) == ref
  ensures occ in CanonicalMatches(retained, ref, sessionId)
  decreases |retained|
{
  if |retained| > 0 {
    if RefOf(sessionId, retained[0]) == ref {
      if occ != retained[0] {
        CanonicalMatchesCovers(retained[1..], ref, sessionId, occ);
      }
    } else {
      CanonicalMatchesCovers(retained[1..], ref, sessionId, occ);
    }
  }
}

lemma CanonicalMatchesSingletonBound(
  retained: seq<Occurrence>,
  ref: Reference,
  sessionId: string
)
  requires |CanonicalMatches(retained, ref, sessionId)| == 1
  ensures CanonicalMatches(retained, ref, sessionId)[0] in retained
  ensures RefOf(sessionId, CanonicalMatches(retained, ref, sessionId)[0]) == ref
{
  var matches := CanonicalMatches(retained, ref, sessionId);
  var occ := matches[0];
  assert occ in matches;
  CanonicalMatchesInRetained(retained, ref, sessionId, occ);
}

// F1 identity soundness: every successful lookup identifies exactly one
// retained occurrence of the OWNING session, bound to that reference.
lemma F1_IdentitySoundness(s: State, ref: Reference)
  requires WellFormed(s)
  ensures match Resolve(s, ref)
    case ResolvedFromResident(occ) =>
      ref.sessionId == s.owner && occ in s.retained && RefOf(s.owner, occ) == ref
    case ResolvedFromCanonical(occ) =>
      ref.sessionId == s.owner && occ in s.retained && RefOf(s.owner, occ) == ref
    case Unavailable(_) => true
{
  if ref.sessionId != s.owner {
    // OwnerMismatch: no occurrence is ever returned
  } else {
    var res := Resolve(s, ref);
    assert res == ResidentResolution(s.resident, ref, s.retained, s.owner);
    ResidentResolutionSound(s.resident, ref, s.retained, s.owner);
    ResidentResolutionCanonicalFallback(s.resident, ref, s.retained, s.owner);
    CanonicalResolutionBound(s.retained, ref, s.owner);
    if res.ResolvedFromResident? {
      var occ := res.occurrence;
      assert exists i :: (0 <= i < |s.resident| && s.resident[i].ref == ref && s.resident[i].occurrence in s.retained && s.resident[i].occurrence == occ);
      var i :| 0 <= i < |s.resident| && s.resident[i].ref == ref && s.resident[i].occurrence in s.retained && s.resident[i].occurrence == occ;
      assert s.resident[i].ref == RefOf(s.owner, s.resident[i].occurrence);
      assert RefOf(s.owner, occ) == ref;
      assert ref.sessionId == s.owner;
      assert occ in s.retained;
      assert occ == s.resident[i].occurrence;
    } else if res.ResolvedFromCanonical? {
      assert ResidentResolution(s.resident, ref, s.retained, s.owner) == CanonicalResolution(s.retained, ref, s.owner);
      assert CanonicalResolution(s.retained, ref, s.owner) == res;
    }
  }
}

lemma ResidentResolutionCanonicalFallback(
  resident: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>,
  sessionId: string
)
  ensures ResidentResolution(resident, ref, retained, sessionId).ResolvedFromCanonical? ==>
      ResidentResolution(resident, ref, retained, sessionId) ==
        CanonicalResolution(retained, ref, sessionId)
  decreases |resident|
{
  if |resident| > 0 {
    if !(resident[0].ref == ref && resident[0].occurrence in retained) {
      ResidentResolutionCanonicalFallback(resident[1..], ref, retained, sessionId);
    }
  }
}

lemma ResidentResolutionSound(
  resident: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>,
  sessionId: string
)
  ensures match ResidentResolution(resident, ref, retained, sessionId)
    case ResolvedFromResident(occ) =>
      exists i :: 0 <= i < |resident| &&
        resident[i].ref == ref && resident[i].occurrence in retained &&
        resident[i].occurrence == occ
    case _ => true
  decreases |resident|
{
  if |resident| > 0 {
    if !(resident[0].ref == ref && resident[0].occurrence in retained) {
      ResidentResolutionSound(resident[1..], ref, retained, sessionId);
      if ResidentResolution(resident[1..], ref, retained, sessionId).ResolvedFromResident? {
        var occ := ResidentResolution(resident[1..], ref, retained, sessionId).occurrence;
        assert exists i :: (0 <= i < |resident[1..]| && resident[1..][i].ref == ref && resident[1..][i].occurrence in retained && resident[1..][i].occurrence == occ);
        assert exists i :: (0 <= i < |resident| && resident[i].ref == ref && resident[i].occurrence in retained && resident[i].occurrence == occ);
      }
    }
  }
}

lemma CanonicalResolutionBound(
  retained: seq<Occurrence>,
  ref: Reference,
  sessionId: string
)
  ensures match CanonicalResolution(retained, ref, sessionId)
    case ResolvedFromCanonical(occ) =>
      occ in retained && RefOf(sessionId, occ) == ref
    case _ => true
{
  var matches := CanonicalMatches(retained, ref, sessionId);
  if |matches| == 1 {
    CanonicalMatchesSingletonBound(retained, ref, sessionId);
    assert matches[0] == CanonicalMatches(retained, ref, sessionId)[0];
  }
}

// ---------------------------------------------------------------------------
// Helper lemmas: filters, resident hit, canonical-match appends
// ---------------------------------------------------------------------------

lemma FilterOutOccurrenceSpec(
  xs: seq<Occurrence>,
  occ: Occurrence,
  x: Occurrence
)
  ensures (x in FilterOutOccurrence(xs, occ)) <==>
    (x in xs && x != occ)
  decreases |xs|
{
  if |xs| > 0 {
    if xs[0] == occ {
      FilterOutOccurrenceSpec(xs[1..], occ, x);
      assert FilterOutOccurrence(xs, occ) ==
        FilterOutOccurrence(xs[1..], occ);
    } else {
      FilterOutOccurrenceSpec(xs[1..], occ, x);
      var f := FilterOutOccurrence(xs, occ);
      assert f == [xs[0]] + FilterOutOccurrence(xs[1..], occ);
      assert (x in f) <==>
        (x == xs[0] || x in FilterOutOccurrence(xs[1..], occ));
    }
  } else {
    assert FilterOutOccurrence(xs, occ) == [];
  }
}

lemma FilterOutResidentEntrySpec(
  xs: seq<CachedEntry>,
  occ: Occurrence,
  e: CachedEntry
)
  ensures (e in FilterOutResidentEntry(xs, occ)) <==>
    (e in xs && e.occurrence != occ)
  decreases |xs|
{
  if |xs| > 0 {
    if xs[0].occurrence == occ {
      FilterOutResidentEntrySpec(xs[1..], occ, e);
      assert FilterOutResidentEntry(xs, occ) ==
        FilterOutResidentEntry(xs[1..], occ);
    } else {
      FilterOutResidentEntrySpec(xs[1..], occ, e);
      var f := FilterOutResidentEntry(xs, occ);
      assert f == [xs[0]] + FilterOutResidentEntry(xs[1..], occ);
      assert (e in f) <==>
        (e == xs[0] || e in FilterOutResidentEntry(xs[1..], occ));
    }
  } else {
    assert FilterOutResidentEntry(xs, occ) == [];
  }
}

lemma WellFormedResidentMember(s: State, e: CachedEntry)
  requires WellFormed(s)
  requires e in s.resident
  ensures e.ref == RefOf(s.owner, e.occurrence)
{
  var i :| 0 <= i < |s.resident| && s.resident[i] == e;
}

lemma ResidentHitImpliesEntry(
  xs: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>
)
  requires ResidentHit(xs, ref, retained)
  ensures exists i :: (0 <= i < |xs| &&
    xs[i].ref == ref && xs[i].occurrence in retained)
  decreases |xs|
{
  if |xs| > 0 {
    if !(xs[0].ref == ref && xs[0].occurrence in retained) {
      ResidentHitImpliesEntry(xs[1..], ref, retained);
      var i :| 0 <= i < |xs[1..]| &&
        xs[1..][i].ref == ref && xs[1..][i].occurrence in retained;
      assert xs[i + 1].ref == ref;
      assert xs[i + 1].occurrence in retained;
    }
  }
}

lemma ResidentResolutionNoHit(
  resident: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>,
  sessionId: string
)
  requires !ResidentHit(resident, ref, retained)
  ensures ResidentResolution(resident, ref, retained, sessionId) ==
    CanonicalResolution(retained, ref, sessionId)
  decreases |resident|
{
  if |resident| > 0 {
    assert !(resident[0].ref == ref && resident[0].occurrence in retained);
    assert !ResidentHit(resident[1..], ref, retained);
    ResidentResolutionNoHit(resident[1..], ref, retained, sessionId);
  }
}

lemma CanonicalMatchesAppendUnrelated(
  retained: seq<Occurrence>,
  appended: Occurrence,
  ref: Reference,
  sessionId: string
)
  requires RefOf(sessionId, appended) != ref
  ensures CanonicalMatches(retained + [appended], ref, sessionId) ==
    CanonicalMatches(retained, ref, sessionId)
  decreases |retained|
{
  if |retained| == 0 {
    assert retained + [appended] == [appended];
    assert CanonicalMatches([appended], ref, sessionId) == [];
  } else {
    assert (retained + [appended])[0] == retained[0];
    assert (retained + [appended])[1..] == retained[1..] + [appended];
    CanonicalMatchesAppendUnrelated(
      retained[1..], appended, ref, sessionId
    );
  }
}

lemma CanonicalMatchesAppendFresh(
  retained: seq<Occurrence>,
  appended: Occurrence,
  ref: Reference,
  sessionId: string
)
  requires RefOf(sessionId, appended) == ref
  requires |CanonicalMatches(retained, ref, sessionId)| == 0
  ensures CanonicalMatches(retained + [appended], ref, sessionId) ==
    [appended]
  decreases |retained|
{
  if |retained| == 0 {
    assert retained + [appended] == [appended];
    assert CanonicalMatches([appended], ref, sessionId) == [appended];
  } else {
    if RefOf(sessionId, retained[0]) == ref {
      CanonicalMatchesCovers(retained, ref, sessionId, retained[0]);
      assert retained[0] in CanonicalMatches(retained, ref, sessionId);
      assert false;
    }
    assert (retained + [appended])[1..] == retained[1..] + [appended];
    assert CanonicalMatches(retained, ref, sessionId) ==
      CanonicalMatches(retained[1..], ref, sessionId);
    CanonicalMatchesAppendFresh(
      retained[1..], appended, ref, sessionId
    );
  }
}

lemma InSingleton<T>(xs: seq<T>, x: T)
  requires |xs| == 1
  requires x in xs
  ensures x == xs[0]
{
  var i :| 0 <= i < |xs| && xs[i] == x;
  assert i == 0;
}

lemma InAppendLeft<T>(a: seq<T>, b: seq<T>, x: T)
  requires x in a
  ensures x in a + b
{
  var i :| 0 <= i < |a| && a[i] == x;
  assert i < |a + b|;
  assert (a + b)[i] == x;
}

lemma RefOfInjective(
  sessionId: string,
  a: Occurrence,
  b: Occurrence
)
  requires RefOf(sessionId, a) == RefOf(sessionId, b)
  ensures a == b
{
  assert RefOf(sessionId, a).toolUseId == a.toolUseId;
  assert RefOf(sessionId, b).toolUseId == b.toolUseId;
  assert RefOf(sessionId, a).content == a.content;
  assert RefOf(sessionId, b).content == b.content;
}

// F1 (non-aliasing / exact target): resolving the reference of a retained
// occurrence a can only ever yield a itself — never a different occurrence,
// even one with equal content but a different tool-use id.
lemma F1_OccurrenceExactTarget(s: State, a: Occurrence)
  requires WellFormed(s)
  requires a in s.retained
  ensures match Resolve(s, RefOf(s.owner, a))
    case ResolvedFromResident(o) => o == a
    case ResolvedFromCanonical(o) => o == a
    case Unavailable(_) => true
{
  var ref := RefOf(s.owner, a);
  F1_IdentitySoundness(s, ref);
  var r := Resolve(s, ref);
  if r.ResolvedFromResident? || r.ResolvedFromCanonical? {
    var o := r.occurrence;
    assert o in s.retained;
    assert RefOf(s.owner, o) == ref;
    assert RefOf(s.owner, o) == RefOf(s.owner, a);
    RefOfInjective(s.owner, o, a);
  }
}

// Resident-hit implies resident-resolution (used by the notice lemmas).
lemma ResidentHitImpliesResolvedFromResident(
  resident: seq<CachedEntry>,
  ref: Reference,
  retained: seq<Occurrence>,
  sessionId: string
)
  requires ResidentHit(resident, ref, retained)
  ensures ResidentResolution(resident, ref, retained, sessionId).ResolvedFromResident?
  decreases |resident|
{
  if |resident| > 0 {
    if !(resident[0].ref == ref && resident[0].occurrence in retained) {
      ResidentHitImpliesResolvedFromResident(
        resident[1..],
        ref,
        retained,
        sessionId
      );
    }
  }
}

// F1/F4/F5 for the PROJECTION decision: the notice names the EXACT occurrence.
// It is emitted only for an authoritatively retained occurrence, and the
// reference it emits resolves to THAT occurrence — never to a different
// occurrence with the same content or the same tool-use id.
lemma F1_NoticeExactTarget(s: State, occ: Occurrence)
  requires WellFormed(s)
  ensures NoticeAvailable(s, occ) ==> occ in s.retained
  ensures NoticeAvailable(s, occ) ==>
    (match Resolve(s, RefOf(s.owner, occ))
      case ResolvedFromResident(o) => o == occ
      case ResolvedFromCanonical(o) => o == occ
      case Unavailable(_) => false)
{
  if NoticeAvailable(s, occ) {
    var ref := RefOf(s.owner, occ);
    assert ref.sessionId == s.owner;
    if ResidentHit(s.resident, ref, s.retained) {
      ResidentHitImpliesEntry(s.resident, ref, s.retained);
      var i :| 0 <= i < |s.resident| &&
        s.resident[i].ref == ref && s.resident[i].occurrence in s.retained;
      var e := s.resident[i];
      WellFormedResidentMember(s, e);
      assert e.ref == RefOf(s.owner, e.occurrence);
      assert RefOf(s.owner, e.occurrence) == ref;
      assert RefOf(s.owner, e.occurrence) == RefOf(s.owner, occ);
      RefOfInjective(s.owner, e.occurrence, occ);
      assert e.occurrence == occ;
      assert occ in s.retained;
      ResidentHitImpliesResolvedFromResident(s.resident, ref, s.retained, s.owner);
      assert Resolve(s, ref) ==
        ResidentResolution(s.resident, ref, s.retained, s.owner);
      ResidentResolutionSound(s.resident, ref, s.retained, s.owner);
      var o := Resolve(s, ref).occurrence;
      assert exists j :: (0 <= j < |s.resident| &&
        s.resident[j].ref == ref && s.resident[j].occurrence in s.retained &&
        s.resident[j].occurrence == o);
      var j :| 0 <= j < |s.resident| &&
        s.resident[j].ref == ref && s.resident[j].occurrence in s.retained &&
        s.resident[j].occurrence == o;
      WellFormedResidentMember(s, s.resident[j]);
      assert RefOf(s.owner, o) == ref;
      assert RefOf(s.owner, o) == RefOf(s.owner, occ);
      RefOfInjective(s.owner, o, occ);
      assert o == occ;
    } else {
      assert |CanonicalMatches(s.retained, ref, s.owner)| == 1;
      CanonicalMatchesSingletonBound(s.retained, ref, s.owner);
      var m := CanonicalMatches(s.retained, ref, s.owner);
      assert m[0] in s.retained;
      assert RefOf(s.owner, m[0]) == ref;
      assert RefOf(s.owner, m[0]) == RefOf(s.owner, occ);
      RefOfInjective(s.owner, m[0], occ);
      assert m[0] == occ;
      assert occ in s.retained;
      assert Resolve(s, ref) ==
        ResidentResolution(s.resident, ref, s.retained, s.owner);
      ResidentResolutionNoHit(s.resident, ref, s.retained, s.owner);
      assert CanonicalResolution(s.retained, ref, s.owner) ==
        ResolvedFromCanonical(m[0]);
      assert Resolve(s, ref) == ResolvedFromCanonical(occ);
    }
  }
}

// F4 publication/unavailable-state safety for the projection decision: an
// occurrence that was never committed (not authoritatively retained) or was
// removed gets NO notice.
lemma F4_NoticeOnlyForRetainedOccurrence(s: State, occ: Occurrence)
  requires WellFormed(s)
  ensures NoticeAvailable(s, occ) ==> occ in s.retained
{
  F1_NoticeExactTarget(s, occ);
}

// F5 exact content conservation for the projection decision.
lemma F5_NoticeResolvesExactContent(s: State, occ: Occurrence)
  requires WellFormed(s)
  ensures NoticeAvailable(s, occ) ==>
    (match Resolve(s, RefOf(s.owner, occ))
      case ResolvedFromResident(o) => o.content == occ.content
      case ResolvedFromCanonical(o) => o.content == occ.content
      case Unavailable(_) => false)
{
  F1_NoticeExactTarget(s, occ);
}

// F2 stable identity / re-entry conservation.
lemma F2_ReconstructConservesBinding(
  s: State,
  occ: Occurrence
)
  requires WellFormed(s)
  requires occ in s.retained
  requires |CanonicalMatches(s.retained, RefOf(s.owner, occ), s.owner)| == 1
  ensures ApplyStep(s, Reconstruct).retained == s.retained
  ensures ApplyStep(s, Reconstruct).resident == []
  ensures ApplyStep(s, Reconstruct).owner == s.owner
  ensures Resolve(ApplyStep(s, Reconstruct), RefOf(s.owner, occ)) ==
    ResolvedFromCanonical(occ)
  ensures ApplyStep(ApplyStep(s, Reconstruct), Reconstruct) ==
    ApplyStep(s, Reconstruct)
{
  var ref := RefOf(s.owner, occ);
  var t := ApplyStep(s, Reconstruct);
  assert t == State(s.owner, s.retained, [], s.producerCalls);
  assert ref.sessionId == s.owner;
  assert ResidentResolution(t.resident, ref, t.retained, t.owner) ==
    CanonicalResolution(s.retained, ref, s.owner);
  CanonicalMatchesCovers(s.retained, ref, s.owner, occ);
  assert occ in CanonicalMatches(s.retained, ref, s.owner);
  InSingleton(CanonicalMatches(s.retained, ref, s.owner), occ);
  assert CanonicalResolution(s.retained, ref, s.owner) ==
    ResolvedFromCanonical(occ);
}

// F3 orthogonal lifetimes (1): volatile eviction removes cache residency but
// cannot remove the authoritative retained binding or its recoverability.
lemma F3_EvictPreservesAuthoritativeRecovery(
  s: State,
  occ: Occurrence
)
  requires WellFormed(s)
  requires occ in s.retained
  requires |CanonicalMatches(s.retained, RefOf(s.owner, occ), s.owner)| == 1
  ensures ApplyStep(s, Evict).retained == s.retained
  ensures ApplyStep(s, Evict).resident == []
  ensures Resolve(ApplyStep(s, Evict), RefOf(s.owner, occ)) ==
    ResolvedFromCanonical(occ)
{
  var ref := RefOf(s.owner, occ);
  var t := ApplyStep(s, Evict);
  assert t == State(s.owner, s.retained, [], s.producerCalls);
  assert ref.sessionId == s.owner;
  CanonicalMatchesCovers(s.retained, ref, s.owner, occ);
  assert occ in CanonicalMatches(s.retained, ref, s.owner);
  InSingleton(CanonicalMatches(s.retained, ref, s.owner), occ);
  assert CanonicalResolution(s.retained, ref, s.owner) ==
    ResolvedFromCanonical(occ);
}



lemma FilteredRetainedHasNoOccurrenceRef(
  s: State,
  occ: Occurrence
)
  ensures |CanonicalMatches(
    FilterOutOccurrence(s.retained, occ),
    RefOf(s.owner, occ),
    s.owner
  )| == 0
{
  var filtered := FilterOutOccurrence(s.retained, occ);
  var ref := RefOf(s.owner, occ);
  var m := CanonicalMatches(filtered, ref, s.owner);
  if |m| > 0 {
    var x := m[0];
    assert x in m;
    CanonicalMatchesInRetained(filtered, ref, s.owner, x);
    FilterOutOccurrenceSpec(s.retained, occ, x);
    assert RefOf(s.owner, x) == ref;
    assert RefOf(s.owner, x) == RefOf(s.owner, occ);
    RefOfInjective(s.owner, x, occ);
    assert x == occ;
    assert x != occ;
  }
}

// F3 (stale resident copy): after authoritative removal the resident entry may
// still exist in the volatile cache, but it is filtered out by the
// authoritative-retention condition — no notice and no resolution.
lemma FilteredResidentHasNoRef(s: State, occ: Occurrence)
  requires WellFormed(s)
  ensures !ResidentHit(
    s.resident,
    RefOf(s.owner, occ),
    FilterOutOccurrence(s.retained, occ)
  )
{
  var filtered := FilterOutOccurrence(s.retained, occ);
  var ref := RefOf(s.owner, occ);
  if ResidentHit(s.resident, ref, filtered) {
    ResidentHitImpliesEntry(s.resident, ref, filtered);
    var i :| 0 <= i < |s.resident| &&
      s.resident[i].ref == ref && s.resident[i].occurrence in filtered;
    var e := s.resident[i];
    WellFormedResidentMember(s, e);
    assert e.ref == RefOf(s.owner, e.occurrence);
    assert RefOf(s.owner, e.occurrence) == ref;
    assert RefOf(s.owner, e.occurrence) == RefOf(s.owner, occ);
    RefOfInjective(s.owner, e.occurrence, occ);
    assert e.occurrence == occ;
    FilterOutOccurrenceSpec(s.retained, occ, occ);
    assert !(occ in filtered);
    assert false;
  }
}

// F3 orthogonal lifetimes (2): legitimate authoritative removal ends
// availability for that occurrence, and stale cache or re-entry (reconstruct /
// evict) cannot revive it.
lemma F3_AuthoritativeRemovalEndsAvailability(
  s: State,
  occ: Occurrence
)
  requires WellFormed(s)
  ensures ApplyStep(s, RemoveAuthoritative(occ)).retained ==
    FilterOutOccurrence(s.retained, occ)
  ensures ApplyStep(s, RemoveAuthoritative(occ)).resident ==
    s.resident
  ensures Resolve(
    ApplyStep(s, RemoveAuthoritative(occ)),
    RefOf(s.owner, occ)
  ) == Unavailable(NoCanonicalMatch)
  ensures Resolve(
    ApplyStep(ApplyStep(s, RemoveAuthoritative(occ)), Reconstruct),
    RefOf(s.owner, occ)
  ) == Unavailable(NoCanonicalMatch)
  ensures Resolve(
    ApplyStep(ApplyStep(s, RemoveAuthoritative(occ)), Evict),
    RefOf(s.owner, occ)
  ) == Unavailable(NoCanonicalMatch)
{
  var ref := RefOf(s.owner, occ);
  var t := ApplyStep(s, RemoveAuthoritative(occ));
  assert t.owner == s.owner;
  assert t.retained == FilterOutOccurrence(s.retained, occ);
  assert t.resident == s.resident;
  FilteredRetainedHasNoOccurrenceRef(s, occ);
  FilteredResidentHasNoRef(s, occ);
  assert !ResidentHit(t.resident, ref, t.retained);
  assert ref.sessionId == t.owner;
  ResidentResolutionNoHit(t.resident, ref, t.retained, t.owner);
  assert CanonicalResolution(t.retained, ref, t.owner) ==
    Unavailable(NoCanonicalMatch);
  var r := ApplyStep(t, Reconstruct);
  assert r.owner == t.owner;
  assert r.retained == t.retained;
  assert r.resident == [];
  assert ResidentResolution(r.resident, ref, r.retained, r.owner) ==
    CanonicalResolution(r.retained, ref, r.owner);
  assert CanonicalResolution(r.retained, ref, r.owner) ==
    Unavailable(NoCanonicalMatch);
  var e := ApplyStep(t, Evict);
  assert e.owner == t.owner;
  assert e.retained == t.retained;
  assert e.resident == [];
  assert ResidentResolution(e.resident, ref, e.retained, e.owner) ==
    CanonicalResolution(e.retained, ref, e.owner);
  assert CanonicalResolution(e.retained, ref, e.owner) ==
    Unavailable(NoCanonicalMatch);
}

// F4 publication safety: failed or ineligible publication changes nothing and
// therefore cannot promote any reference to durable availability.
lemma F4_FailedPublicationIsNoOp(s: State, occ: Occurrence)
  ensures ApplyStep(s, Publish(occ, false)) == s
{
}

lemma F4_IneligiblePublicationIsNoOp(s: State, occ: Occurrence)
  requires !EligibleOccurrence(occ)
  ensures ApplyStep(s, Publish(occ, true)) == s
{
}

// F4 unavailable-state safety: an unmapped (historical, random-UUID) or
// missing reference never produces a successful result.
lemma F4_UnmappedReferenceUnavailable(s: State, ref: Reference)
  requires WellFormed(s)
  requires ref.sessionId == s.owner
  requires !ResidentHit(s.resident, ref, s.retained)
  requires |CanonicalMatches(s.retained, ref, s.owner)| == 0
  ensures Resolve(s, ref) == Unavailable(NoCanonicalMatch)
{
  ResidentResolutionNoHit(s.resident, ref, s.retained, s.owner);
  assert CanonicalResolution(s.retained, ref, s.owner) ==
    Unavailable(NoCanonicalMatch);
  assert Resolve(s, ref) ==
    ResidentResolution(s.resident, ref, s.retained, s.owner);
}


// ---------------------------------------------------------------------------
// F5 exact content conservation
// ---------------------------------------------------------------------------

function Slice(content: seq<nat>, start: nat, end: nat): seq<nat>
  requires start <= end <= |content|
{
  content[start..end]
}

lemma F5_ResolutionConservesContent(s: State, ref: Reference)
  requires WellFormed(s)
  ensures match Resolve(s, ref)
    case ResolvedFromResident(occ) => occ.content == ref.content
    case ResolvedFromCanonical(occ) => occ.content == ref.content
    case Unavailable(_) => true
{
  F1_IdentitySoundness(s, ref);
  var r := Resolve(s, ref);
  if r.ResolvedFromResident? || r.ResolvedFromCanonical? {
    var occ := r.occurrence;
    assert RefOf(s.owner, occ) == ref;
    assert RefOf(s.owner, occ).content == ref.content;
    assert RefOf(s.owner, occ).content == occ.content;
  }
}

lemma F5_SliceConserved(
  content: seq<nat>,
  other: seq<nat>,
  start: nat,
  end: nat
)
  requires content == other
  requires start <= end <= |content|
  ensures Slice(content, start, end) == Slice(other, start, end)
{
}

lemma F5_TransitionsConserveProducerCalls(s: State, step: Step)
  ensures ApplyStep(s, step).producerCalls == s.producerCalls
{
  match step {
    case Publish(occ, committed) =>
      if committed && EligibleOccurrence(occ) {
        assert ApplyStep(s, step) ==
          State(s.owner, s.retained + [occ], s.resident, s.producerCalls);
      } else {
        assert ApplyStep(s, step) == s;
      }
    case Reconstruct =>
      assert ApplyStep(s, step) ==
        State(s.owner, s.retained, [], s.producerCalls);
    case Evict =>
      assert ApplyStep(s, step) ==
        State(s.owner, s.retained, [], s.producerCalls);
    case RemoveAuthoritative(occ) =>
      assert ApplyStep(s, step) ==
        State(
          s.owner,
          FilterOutOccurrence(s.retained, occ),
          s.resident,
          s.producerCalls
        );
  }
}

lemma F5_StepsConserveProducerCalls(s: State, steps: seq<Step>)
  ensures ApplySteps(s, steps).producerCalls == s.producerCalls
  decreases |steps|
{
  if |steps| > 0 {
    F5_TransitionsConserveProducerCalls(s, steps[0]);
    F5_StepsConserveProducerCalls(ApplyStep(s, steps[0]), steps[1..]);
  }
}

lemma F5_RetainedContentConserved(s: State, step: Step, occ: Occurrence)
  requires occ in s.retained
  ensures occ in ApplyStep(s, step).retained ==>
    (exists x :: x in ApplyStep(s, step).retained && x == occ)
{
  match step {
    case Publish(appended, committed) =>
      if committed && EligibleOccurrence(appended) {
        InAppendLeft(s.retained, [appended], occ);
        assert occ in ApplyStep(s, step).retained;
      }
    case Reconstruct =>
      assert ApplyStep(s, step).retained == s.retained;
    case Evict =>
      assert ApplyStep(s, step).retained == s.retained;
    case RemoveAuthoritative(removed) =>
      FilterOutOccurrenceSpec(s.retained, removed, occ);
  }
}



// ---------------------------------------------------------------------------
// F6 finite-transition composition
// ---------------------------------------------------------------------------

lemma F6_StepPreservesWellFormed(s: State, step: Step)
  requires WellFormed(s)
  ensures WellFormed(ApplyStep(s, step))
{
  var t := ApplyStep(s, step);
  match step {
    case Publish(occ, committed) =>
      if committed && EligibleOccurrence(occ) {
        assert t ==
          State(s.owner, s.retained + [occ], s.resident, s.producerCalls);
        forall i | 0 <= i < |t.resident|
          ensures t.resident[i].ref ==
            RefOf(t.owner, t.resident[i].occurrence)
        {
          assert t.resident[i] == s.resident[i];
          assert t.resident[i].ref ==
            RefOf(s.owner, t.resident[i].occurrence);
        }
      } else {
        assert t == s;
      }
    case Reconstruct =>
      assert t == State(s.owner, s.retained, [], s.producerCalls);
    case Evict =>
      assert t == State(s.owner, s.retained, [], s.producerCalls);
    case RemoveAuthoritative(occ) =>
      assert t == State(
        s.owner,
        FilterOutOccurrence(s.retained, occ),
        s.resident,
        s.producerCalls
      );
      forall i | 0 <= i < |t.resident|
        ensures t.resident[i].ref ==
          RefOf(t.owner, t.resident[i].occurrence)
      {
        assert t.resident[i] == s.resident[i];
        assert t.resident[i].ref ==
          RefOf(s.owner, t.resident[i].occurrence);
      }
  }
}

lemma F6_StepsPreserveWellFormed(s: State, steps: seq<Step>)
  requires WellFormed(s)
  ensures WellFormed(ApplySteps(s, steps))
  decreases |steps|
{
  if |steps| > 0 {
    F6_StepPreservesWellFormed(s, steps[0]);
    F6_StepsPreserveWellFormed(ApplyStep(s, steps[0]), steps[1..]);
  }
}

lemma F6_StepsPreserveOwner(s: State, steps: seq<Step>)
  ensures ApplySteps(s, steps).owner == s.owner
  decreases |steps|
{
  if |steps| > 0 {
    F6_StepsPreserveOwner(ApplyStep(s, steps[0]), steps[1..]);
  }
}

lemma ApplyStepsUnfold3(s: State, a: Step, b: Step, c: Step)
  ensures ApplySteps(s, [a, b, c]) ==
    ApplyStep(ApplyStep(ApplyStep(s, a), b), c)
{
  assert ApplySteps(s, [a, b, c]) == ApplySteps(ApplyStep(s, a), [b, c]);
  assert ApplySteps(ApplyStep(s, a), [b, c]) ==
    ApplySteps(ApplyStep(ApplyStep(s, a), b), [c]);
  assert ApplySteps(ApplyStep(ApplyStep(s, a), b), [c]) ==
    ApplyStep(ApplyStep(ApplyStep(s, a), b), c);
}

lemma ApplyStepsUnfold4(s: State, a: Step, b: Step, c: Step, d: Step)
  ensures ApplySteps(s, [a, b, c, d]) ==
    ApplyStep(ApplyStep(ApplyStep(ApplyStep(s, a), b), c), d)
{
  assert ApplySteps(s, [a, b, c, d]) == ApplySteps(ApplyStep(s, a), [b, c, d]);
  ApplyStepsUnfold3(ApplyStep(s, a), b, c, d);
}

lemma F6_PublishReconstructEvictResolve(s: State, occ: Occurrence)
  requires WellFormed(s)
  requires EligibleOccurrence(occ)
  requires |CanonicalMatches(s.retained, RefOf(s.owner, occ), s.owner)| == 0
  ensures Resolve(
    ApplySteps(s, [Publish(occ, true), Reconstruct, Evict]),
    RefOf(s.owner, occ)
  ) == ResolvedFromCanonical(occ)
{
  var ref := RefOf(s.owner, occ);
  var t1 := ApplyStep(s, Publish(occ, true));
  assert t1 ==
    State(s.owner, s.retained + [occ], s.resident, s.producerCalls);
  CanonicalMatchesAppendFresh(s.retained, occ, ref, s.owner);
  assert CanonicalMatches(t1.retained, ref, t1.owner) == [occ];
  var t2 := ApplyStep(t1, Reconstruct);
  assert t2 == State(t1.owner, t1.retained, [], t1.producerCalls);
  var t3 := ApplyStep(t2, Evict);
  assert t3 == State(t2.owner, t2.retained, [], t2.producerCalls);
  ApplyStepsUnfold3(
    s,
    Publish(occ, true),
    Reconstruct,
    Evict
  );
  assert ApplySteps(s, [Publish(occ, true), Reconstruct, Evict]) == t3;
  assert ref.sessionId == t3.owner;
  assert !ResidentHit(t3.resident, ref, t3.retained);
  ResidentResolutionNoHit(t3.resident, ref, t3.retained, t3.owner);
  assert CanonicalMatches(t3.retained, ref, t3.owner) == [occ];
  assert CanonicalResolution(t3.retained, ref, t3.owner) ==
    ResolvedFromCanonical(occ);
}

lemma F6_PublishReconstructEvictRemoveRevokes(s: State, occ: Occurrence)
  requires WellFormed(s)
  requires EligibleOccurrence(occ)
  ensures Resolve(
    ApplySteps(
      s,
      [Publish(occ, true), Reconstruct, Evict, RemoveAuthoritative(occ)]
    ),
    RefOf(s.owner, occ)
  ) == Unavailable(NoCanonicalMatch)
{
  var t1 := ApplyStep(s, Publish(occ, true));
  var t2 := ApplyStep(t1, Reconstruct);
  var t3 := ApplyStep(t2, Evict);
  ApplyStepsUnfold3(s, Publish(occ, true), Reconstruct, Evict);
  assert ApplySteps(s, [Publish(occ, true), Reconstruct, Evict]) == t3;
  F6_StepsPreserveWellFormed(s, [Publish(occ, true), Reconstruct, Evict]);
  var t4 := ApplyStep(t3, RemoveAuthoritative(occ));
  ApplyStepsUnfold4(
    s,
    Publish(occ, true),
    Reconstruct,
    Evict,
    RemoveAuthoritative(occ)
  );
  assert ApplySteps(
    s,
    [Publish(occ, true), Reconstruct, Evict, RemoveAuthoritative(occ)]
  ) == t4;
  assert t4.owner == s.owner;
  F3_AuthoritativeRemovalEndsAvailability(t3, occ);
  assert RefOf(t3.owner, occ) == RefOf(s.owner, occ);
  assert Resolve(t4, RefOf(s.owner, occ)) == Unavailable(NoCanonicalMatch);
}

lemma F6_UnrelatedOccurrencePreserved(
  s: State,
  keep: Occurrence,
  other: Occurrence
)
  requires WellFormed(s)
  requires EligibleOccurrence(other)
  requires keep in s.retained
  requires |CanonicalMatches(s.retained, RefOf(s.owner, keep), s.owner)| == 1
  requires RefOf(s.owner, other) != RefOf(s.owner, keep)
  ensures Resolve(
    ApplySteps(s, [Publish(other, true), Reconstruct, Evict]),
    RefOf(s.owner, keep)
  ) == ResolvedFromCanonical(keep)
{
  var keepRef := RefOf(s.owner, keep);
  var t1 := ApplyStep(s, Publish(other, true));
  assert t1 ==
    State(s.owner, s.retained + [other], s.resident, s.producerCalls);
  CanonicalMatchesAppendUnrelated(s.retained, other, keepRef, s.owner);
  assert CanonicalMatches(t1.retained, keepRef, t1.owner) ==
    CanonicalMatches(s.retained, keepRef, s.owner);
  assert |CanonicalMatches(t1.retained, keepRef, t1.owner)| == 1;
  var t2 := ApplyStep(t1, Reconstruct);
  assert t2 == State(t1.owner, t1.retained, [], t1.producerCalls);
  var t3 := ApplyStep(t2, Evict);
  assert t3 == State(t2.owner, t2.retained, [], t2.producerCalls);
  ApplyStepsUnfold3(s, Publish(other, true), Reconstruct, Evict);
  assert ApplySteps(s, [Publish(other, true), Reconstruct, Evict]) == t3;
  assert keepRef.sessionId == t3.owner;
  assert !ResidentHit(t3.resident, keepRef, t3.retained);
  ResidentResolutionNoHit(t3.resident, keepRef, t3.retained, t3.owner);
  CanonicalMatchesCovers(t3.retained, keepRef, t3.owner, keep);
  assert keep in CanonicalMatches(t3.retained, keepRef, t3.owner);
  InSingleton(CanonicalMatches(t3.retained, keepRef, t3.owner), keep);
  assert CanonicalResolution(t3.retained, keepRef, t3.owner) ==
    ResolvedFromCanonical(keep);
}

// Non-vacuity: concrete reachable positive and unavailable states.
lemma NonVacuityReachableStates()
  ensures WellFormed(State("s", [Occurrence("t1", [1, 2])], [], 1))
  ensures Resolve(
    State("s", [Occurrence("t1", [1, 2])], [], 1),
    Reference("s", "t1", [1, 2])
  ) == ResolvedFromCanonical(Occurrence("t1", [1, 2]))
  ensures Resolve(
    State("s", [Occurrence("t1", [1, 2])], [], 1),
    Reference("s", "t1", [9, 9])
  ) == Unavailable(NoCanonicalMatch)
  ensures RefOf("s", Occurrence("t1", [1, 2])) !=
    RefOf("s", Occurrence("t2", [1, 2]))
  // ACT-CLINEMM-DHP-03-02-C1 non-vacuity: a REACHABLE state may hold a stale
  // resident entry (occurrence no longer authoritatively retained); it is
  // well-formed but offers no notice and resolves to unavailable.
  ensures WellFormed(State("s", [], [CachedEntry(RefOf("s", Occurrence("t1", [1, 2])), Occurrence("t1", [1, 2]))], 1))
  ensures !NoticeAvailable(State("s", [], [CachedEntry(RefOf("s", Occurrence("t1", [1, 2])), Occurrence("t1", [1, 2]))], 1), Occurrence("t1", [1, 2]))
  ensures Resolve(State("s", [], [CachedEntry(RefOf("s", Occurrence("t1", [1, 2])), Occurrence("t1", [1, 2]))], 1), RefOf("s", Occurrence("t1", [1, 2]))) == Unavailable(NoCanonicalMatch)
  // ... and a resident entry bound to a DIFFERENT content than the query does
  // not make that query available.
  ensures !NoticeAvailable(State("s", [Occurrence("t1", [1, 2])], [CachedEntry(RefOf("s", Occurrence("t1", [1, 2])), Occurrence("t1", [1, 2]))], 1), Occurrence("t1", [9, 9]))
{
  var occA := Occurrence("t1", [1, 2]);
  var occB := Occurrence("t2", [1, 2]);
  var occA2 := Occurrence("t1", [9, 9]);
  var stale := State("s", [], [CachedEntry(RefOf("s", occA), occA)], 1);
  assert WellFormed(stale);
  assert !ResidentHit(stale.resident, RefOf("s", occA), stale.retained);
  assert !NoticeAvailable(stale, occA);
  ResidentResolutionNoHit(stale.resident, RefOf("s", occA), stale.retained, "s");
  assert CanonicalResolution(stale.retained, RefOf("s", occA), "s") == Unavailable(NoCanonicalMatch);
  assert Resolve(stale, RefOf("s", occA)) == Unavailable(NoCanonicalMatch);
  var otherQuery := State("s", [occA], [CachedEntry(RefOf("s", occA), occA)], 1);
  assert WellFormed(otherQuery);
  assert RefOf("s", occA2) != RefOf("s", occA);
  assert !ResidentHit(otherQuery.resident, RefOf("s", occA2), otherQuery.retained);
  assert |CanonicalMatches(otherQuery.retained, RefOf("s", occA2), "s")| == 0;
  assert !NoticeAvailable(otherQuery, occA2);
  assert RefOf("s", occA) != RefOf("s", occB);
  var s0 := State("s", [occA], [], 1);
  assert WellFormed(s0);
  assert CanonicalMatches(s0.retained, RefOf("s", occA), "s") == [occA];
  assert CanonicalResolution(s0.retained, RefOf("s", occA), "s") ==
    ResolvedFromCanonical(occA);
  assert CanonicalMatches(
    s0.retained,
    Reference("s", "t1", [9, 9]),
    "s"
  ) == [];
  assert CanonicalResolution(
    s0.retained,
    Reference("s", "t1", [9, 9]),
    "s"
  ) == Unavailable(NoCanonicalMatch);
}

