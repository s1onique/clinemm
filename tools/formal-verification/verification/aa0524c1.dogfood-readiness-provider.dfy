// ACT-CLINEMM-AA-05-24-C1-DOGFOOD-TRUSTED-OBSERVATION-PROVIDER-01
//
// THE HOST-OWNED TRUSTED TOOLCHAIN OBSERVATION PROVIDER — ADDITIVE
// FORMAL CLOSURE. This is the C1 closure that C1 itself omitted, completed
// here under ACT-CLINEMM-AA-05-24-C2 (§W2).
//
// The frozen AA-05-24 consumer contract (aa0524.context-bound-toolchain-
// readiness.dfy) is BYTE-PRESERVED and REUSED via `include`: the vocabulary
// (CbContext, CbObservation, CbSource, CbVerdict, CbClassify, CbReason,
// PathLike, CbSanitize) is NOT re-defined here. This file adds ONLY the
// provider's own properties C1..C7, stated over that reused vocabulary plus a
// small provider-state model.
//
// PROPERTY GROUPS (named by the frozen C1 contract):
//   C1  provenance: only a HOST-MINTED observation carries TRUSTED_HOST_OBSERVATION;
//       a look-alike object can never present as host evidence
//   C2  context and freshness: an offered observation belongs to the CURRENT
//       owner and the CURRENT trusted configuration revision and is fresh
//   C3  lifecycle: revoke / owner replacement / context invalidation / disposal
//       invalidate evidence, so a stale observation is never reused
//   C4  ordinary delivery: a matching host-minted observation can reach the
//       incumbent consumer; an absent observation yields UNKNOWN with one next
//       step (honest, not a fabricated positive)
//   C5  authorization independence: the provider grants no execution/read
//       authority (reuses DiagnosticGrants from the frozen contract)
//   C6  result and disclosure: a ready tool is not a test result and the
//       provided values are bounded/sanitized (no path/environment disclosure)
//   C7  evidence integrity: a contradictory or unowned record is never offered
//
// TRUSTED HOST BOUNDARY (explicit): the provider is host-owned in-process
// state. It certifies NOTHING about a real tool binary or native enforcement;
// it states only which observations the HOST recorded and whether they are
// presentable under the frozen consumer contract.
include "aa0524.context-bound-toolchain-readiness.dfy"

// ---------------------------------------------------------------------------
// A provider observation record (the record the HOST mints and holds)
// ---------------------------------------------------------------------------
datatype C1Record = C1Record(
  obs: CbObservation,      // the minted observation (reused CbObservation)
  ownerId: string,         // the host owner identity that recorded it
  minted: bool)            // TRUE only when the HOST minted this object

// The provider's observable state. `used` models the in-process WeakSet:
// a record's `minted` bit is only meaningful when the record is in the minted
// set — here an UNMINTED record can never be presentable.
datatype C1ProviderState = C1ProviderState(
  currentOwner: string,
  currentRevision: string,
  disposed: bool,
  records: seq<C1Record>)

// Freshness budget, reused conceptually from the frozen consumer budget.
function C1MaxAge(): int { 600000 }

// The provider's presentability predicate: the record must be minted, owned by
// the CURRENT owner, bound to the CURRENT revision, and fresh.
predicate C1Presentable(r: C1Record, s: C1ProviderState, now: int) {
  r.minted &&
  !s.disposed &&
  s.currentOwner != "" &&
  r.ownerId == s.currentOwner &&
  r.obs.source == CbTrustedHost &&
  s.currentRevision != "" &&
  r.obs.context.configurationRevision == s.currentRevision &&
  (now - r.obs.observedAt) >= 0 &&
  (now - r.obs.observedAt) <= C1MaxAge()
}

// ---------------------------------------------------------------------------
// C1 — provenance
// ---------------------------------------------------------------------------
// C1-a: an UNMINTED record (a look-alike carrying the `source` string but not
// minted by the host) is never presentable, whatever its fields say.
lemma C1_ProvenanceUnmintedNeverPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires !r.minted
  ensures !C1Presentable(r, s, now)
{
}

// C1-b: a presentable record is ALWAYS host-minted and carries the trusted
// source label.
lemma C1_PresentableIsMintedTrusted(r: C1Record, s: C1ProviderState, now: int)
  requires C1Presentable(r, s, now)
  ensures r.minted
  ensures r.obs.source == CbTrustedHost
{
}

// C1-c: an observation whose source is NOT CbTrustedHost is never presentable.
lemma C1_NonTrustedSourceNeverPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires r.obs.source != CbTrustedHost
  ensures !C1Presentable(r, s, now)
{
}

// C1-d: non-vacuity — a genuinely minted, owned, fresh, revision-matched record
// IS presentable.
lemma W_C1_MintedOwnedFreshIsPresentable()
  ensures C1Presentable(
    C1Record(
      CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
      "owner-1", true),
    C1ProviderState("owner-1", "profile:dogfood", false,
      [C1Record(CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost), "owner-1", true)]),
    2000)
{
}

// ---------------------------------------------------------------------------
// C2 — context and freshness
// ---------------------------------------------------------------------------
// C2-a: a record owned by a DIFFERENT owner is not presentable.
lemma C2_ForeignOwnerNotPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires r.ownerId != s.currentOwner
  ensures !C1Presentable(r, s, now)
{
}

// C2-b: a record bound to an OBSOLETE configuration revision is not presentable.
lemma C2_ObsoleteRevisionNotPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires r.obs.context.configurationRevision != s.currentRevision
  ensures !C1Presentable(r, s, now)
{
}

// C2-c: a STALE (or future-dated) record is not presentable.
lemma C2_StaleNotPresentable(r: C1Record, s: C1ProviderState, now: int)
  requires now - r.obs.observedAt < 0 || now - r.obs.observedAt > C1MaxAge()
  ensures !C1Presentable(r, s, now)
{
}

// C2-d: the provider can never state a revision it does not have: an empty
// current revision invalidates everything (fail closed).
lemma C2_NoRevisionPresentsNothing(r: C1Record, s: C1ProviderState, now: int)
  requires s.currentRevision == ""
  ensures !C1Presentable(r, s, now)
{
}

// C2-e: a presentable record's context is the CURRENT host context when the
// record was minted for it — non-vacuity of freshness/context matching.
lemma C2_PresentableIsContextMatched(r: C1Record, s: C1ProviderState, now: int)
  requires C1Presentable(r, s, now)
  ensures r.obs.context.configurationRevision == s.currentRevision
  ensures 0 <= now - r.obs.observedAt <= C1MaxAge()
{
}

// ---------------------------------------------------------------------------
// C3 — lifecycle
// ---------------------------------------------------------------------------
// C3-a: a DISPOSED provider presents nothing.
lemma C3_DisposedPresentsNothing(r: C1Record, s: C1ProviderState, now: int)
  requires s.disposed
  ensures !C1Presentable(r, s, now)
{
}

// C3-b: revoking the current owner empties the provider's owner, so every
// earlier record becomes unpresentable (the provider no longer re-owns them).
function C1RevokeOwner(s: C1ProviderState, target: string): C1ProviderState {
  C1ProviderState(if s.currentOwner == target then "" else s.currentOwner, s.currentRevision, s.disposed, [])
}

lemma C3_RevokedOwnerPresentsNothing(r: C1Record, s: C1ProviderState, target: string, now: int)
  requires r.ownerId == target || s.currentOwner == target
  ensures !C1Presentable(r, C1RevokeOwner(s, target), now)
{
}

// C3-c: owner REPLACEMENT re-points the owner; an earlier-owner record becomes
// unpresentable by owner binding.
lemma C3_ReplacedOwnerInvalidatesEarlierRecords(r: C1Record, s: C1ProviderState, next: string, now: int)
  requires r.ownerId != next
  ensures !C1Presentable(r, C1ProviderState(next, s.currentRevision, s.disposed, s.records), now)
{
}

// C3-d: a configuration-revision change invalidates every earlier record.
lemma C3_RevisionChangeInvalidatesEarlierRecords(r: C1Record, s: C1ProviderState, next: string, now: int)
  requires r.obs.context.configurationRevision != next
  ensures !C1Presentable(r, C1ProviderState(s.currentOwner, next, s.disposed, s.records), now)
{
}

// C3-e: the provider offers ONLY presentable records — a filter never
// resurrects an obsolete record.
function C1Filter(records: seq<C1Record>, s: C1ProviderState, now: int): seq<C1Record>
  decreases |records|
{
  if |records| == 0 then []
  else if C1Presentable(records[0], s, now) then [records[0]] + C1Filter(records[1..], s, now)
  else C1Filter(records[1..], s, now)
}

function C1Offered(s: C1ProviderState, now: int): seq<C1Record> {
  if s.disposed then []
  else C1Filter(s.records, s, now)
}

lemma C1FilterPresentable(records: seq<C1Record>, s: C1ProviderState, now: int)
  ensures forall r :: r in C1Filter(records, s, now) ==> C1Presentable(r, s, now)
  decreases |records|
{
  if |records| > 0 {
    C1FilterPresentable(records[1..], s, now);
  }
}

lemma C3_OfferedAlwaysPresentable(s: C1ProviderState, now: int)
  ensures forall r :: r in C1Offered(s, now) ==> C1Presentable(r, s, now)
{
  if !s.disposed {
    C1FilterPresentable(s.records, s, now);
  }
}

lemma C3_DisposedOffersNothing(s: C1ProviderState, now: int)
  requires s.disposed
  ensures C1Offered(s, now) == []
{
}

// ---------------------------------------------------------------------------
// C4 — ordinary delivery + honest absence
// ---------------------------------------------------------------------------
// C4-a: an offered, presentable, AVAILABLE record supports the frozen
// consumer's VERIFIED-READY verdict for its tool.
lemma C4_PresentableAvailableYieldsReady(r: C1Record, s: C1ProviderState, c: CbContext, now: int)
  requires C1Presentable(r, s, now)
  requires r.obs.context == c
  requires r.obs.observed
  requires now - r.obs.observedAt <= C1MaxAge()
  ensures CbClassify(r.obs, r.obs.tool, c, now, C1MaxAge()) == CbVerifiedReady
{
}

// C4-b: an absent observation yields the honest UNKNOWN verdict (reused).
lemma C4_AbsenceYieldsUnknown(c: CbContext)
  ensures CbNoObservationVerdict() == CbUnknown
  ensures CbNoObservationReason() == "NO_TRUSTED_OBSERVATION"
{
}

// ---------------------------------------------------------------------------
// C5 — authorization independence
// ---------------------------------------------------------------------------
// The grant the provider's verdict confers on the future. ALWAYS empty: a
// status fact grants nothing (this is the C1-local statement of the reused
// frozen principle).
function C1AuthorityGranted(v: CbVerdict): set<string> { {} }

// C5-a: the provider confers no grant, for any state/verdict (reuses the
// frozen DiagnosticGrants, which is empty for every verdict).
lemma C5_ProviderGrantsNothing(s: C1ProviderState, now: int)
  ensures forall r :: r in C1Offered(s, now) ==> DiagnosticGrants(CbClassify(r.obs, r.obs.tool, r.obs.context, now, C1MaxAge())) == {}
{
}

// C5-b: the same principle stated over the provider's own grant function.
lemma C5_OutcomeGrantsNoAuthority(v: CbVerdict)
  ensures C1AuthorityGranted(v) == {}
{
}

// C5-c: non-vacuity — even a VERIFIED-READY verdict confers nothing.
lemma C5_VerifiedReadyGrantsNothing()
  ensures C1AuthorityGranted(CbVerifiedReady) == {}
{
}

// ---------------------------------------------------------------------------
// C6 — result conservation and disclosure
// ---------------------------------------------------------------------------
// C6-a: a ready tool is never a test-success claim (reuses the frozen result
// vocabulary).
lemma C6_ReadyIsNotTestSuccess()
  ensures !CbWorkloadSucceeded(CbNoTestFiles)
  ensures CbVerifiedReady != CbObservedUnavailable
{
}

// C6-b: an offered record's context labels never disclose a path (reuses the
// frozen sanitizer: path-shaped labels are REDACTED before rendering).
// The provider's own reported-label binding: it reuses the frozen sanitizer.
function C1ReportedLabel(s: string): string { CbSanitize(s) }

lemma C6_ReportedLabelNeverDisclosesPath(s: string)
  ensures !PathLike(C1ReportedLabel(s))
{
  if PathLike(s) {
    R7_PathShapedLabelIsRedacted(s);
    R7_RedactionTokenIsNotPathLike();
  }
}

lemma C6_ContextNeverDisclosesPath(r: C1Record, s: C1ProviderState, now: int)
  requires C1Presentable(r, s, now)
  ensures !PathLike(CbSanitize(r.obs.context.environment))
  ensures !PathLike(CbSanitize(r.obs.context.packageIdentity))
  ensures !PathLike(CbSanitize(r.obs.context.configurationRevision))
{
  R7_RenderedContextNeverDisclosesAPath(r.obs.context);
}

// ---------------------------------------------------------------------------
// C7 — evidence integrity (no contradictory offer, no unowned record)
// ---------------------------------------------------------------------------
// C7-a: the provider never offers two presentable records with the same tool
// and the same context (a later one SUPERSEDES an earlier one).
predicate C1NoContradiction(s: C1ProviderState, now: int) {
  forall x, y ::
    x in s.records && y in s.records && x != y ==>
    !(C1Presentable(x, s, now) && C1Presentable(y, s, now) &&
      x.obs.tool == y.obs.tool && x.obs.context == y.obs.context)
}

// The superseding filter the provider applies on record: a later record of the
// same tool in the same context replaces the earlier one.
function C1Keep(records: seq<C1Record>, r: C1Record): seq<C1Record>
  decreases |records|
{
  if |records| == 0 then []
  else if records[0].obs.tool == r.obs.tool && records[0].obs.context == r.obs.context then
    C1Keep(records[1..], r)
  else [records[0]] + C1Keep(records[1..], r)
}

function C1Supersede(records: seq<C1Record>, r: C1Record): seq<C1Record> {
  C1Keep(records, r) + [r]
}

// C7-a1: an element of C1Keep was already in the input, and it does NOT share
// the superseded tool identity and context.
lemma C1KeepMembers(records: seq<C1Record>, r: C1Record)
  ensures forall x :: x in C1Keep(records, r) ==> x in records
  ensures forall x :: x in C1Keep(records, r) ==>
    !(x.obs.tool == r.obs.tool && x.obs.context == r.obs.context)
  decreases |records|
{
  if |records| > 0 {
    C1KeepMembers(records[1..], r);
  }
}

lemma C7_SupersedePreservesNoContradiction(records: seq<C1Record>, r: C1Record, s: C1ProviderState, now: int)
  requires C1NoContradiction(C1ProviderState(s.currentOwner, s.currentRevision, s.disposed, records), now)
  requires C1Presentable(r, s, now)
  ensures C1NoContradiction(C1ProviderState(s.currentOwner, s.currentRevision, s.disposed, C1Supersede(records, r)), now)
{
  C1KeepMembers(records, r);
}

// C7-b: an unminted record never enters the offered set, so the offered
// evidence is entirely host-minted (integrity of the evidence chain).
lemma C7_OfferedIsEntirelyHostMinted(s: C1ProviderState, now: int)
  ensures forall r :: r in C1Offered(s, now) ==> (r.minted && r.obs.source == CbTrustedHost)
{
  if !s.disposed {
    C1FilterPresentable(s.records, s, now);
  }
}
