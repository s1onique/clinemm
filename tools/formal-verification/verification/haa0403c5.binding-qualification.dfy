// ACT-CLINEMM-HAA-04-03-C5 — BINDING QUALIFICATION
// (C3-A01 / C1-I1+C4-B1 / C1-I3+C4-B2 / C1-I4+C4-B3).
//
// A small EXECUTABLE PURE MODEL of the C4 preparation -> dispatch -> physical
// attempt -> usage receipt -> archive binding that the incumbent HAA-04-03
// C3/C4 production implements. It is NOT a runtime written in Dafny: it models
// no scheduling, no transport, no provider, no wire format, no mutable JS state
// and no whole-runtime equivalence.
//
// Production correspondence (frozen C4 subject, see the ACT report):
//   C3-A01  applyDogfoodFeatureActivationProfile + isDogfoodFeatureEnabled
//           + resolveDogfoodFeatureState + resolveClineMmRuntimeProfile
//           (apps/vscode/src/sdk/dogfood-feature-*.ts, dogfood-runtime-profile.ts)
//           and the core capture gate `captureArmed === true`
//           (sdk/packages/core/src/observability/context-economics-preparation-capture.ts)
//   C4-B1   joinPreparationDispatchBindings
//           (apps/vscode/src/sdk/automatic-incident-export-sources.ts) and the
//           row decision in buildCacheEvidence
//           (apps/vscode/src/sdk/cache-economics-export.ts)
//   C4-B2   the same row decision + the summary reduce (`dispatchBinding`)
//   C4-B3   incident-identity admission, ring retention disclosure and the
//           join-failure catch of joinPreparationDispatchBindings
//
// REUSED PARENT ARITHMETIC: this file INCLUDES the verified HAA-04-03 E1-E5
// kernel model (`haa0403.context-economics-attribution.dfy`) for the signed E2
// stage arithmetic, and adds ONLY the binding decisions C4 delivered.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

include "haa0403.context-economics-attribution.dfy"

// ---------------------------------------------------------------------------
// C3-A01 — the dogfood activation gate
// ---------------------------------------------------------------------------

// `resolveClineMmRuntimeProfile` is EXACT-MATCH on the launcher-owned marker:
// "dogfood" is the only value that yields the dogfood profile; unset, empty,
// unknown and malformed values ALL resolve to `public`, which
// `toFeatureProfile` maps to the stable profile.
datatype Profile = PDogfood | PPublic

// `parseDogfoodFeatureOverride` yields one of three usable outcomes for a
// boolean-shaped feature: an explicit ON, an explicit OFF, or NO usable
// override (absent, empty or MALFORMED — the malformed value falls through to
// the profile default with the reason reported).
datatype OverrideToken = OAbsent | OOn | OOff

// The registered feature `haa0403-context-economics-attribution-capture`:
// classification DOGFOOD_DEFAULT_ON, dogfoodOnly = true, dogfoodDefault = true,
// stableDefault = false, boolean (not mode-shaped).
//
// `resolveDogfoodFeatureState` precedence: the explicit operator override wins;
// an absent/empty/malformed override falls through to the profile default, and
// the `dogfoodOnly` confinement makes the STABLE profile default OFF whatever
// `stableDefault` says.
function RegistryEnabled(p: Profile, o: OverrideToken): bool {
  if o == OOn then
    true
  else if o == OOff then
    false
  else if p == PDogfood then
    true
  else
    false
}

// THE PRODUCTION SEAM (`dogfood-feature-activation.ts`):
//   haaContextAttributionCapture =
//     profile === "dogfood" && isDogfoodFeatureEnabled(id, env, profile)
// The PROFILE GATE is applied AT the seam, so no override can arm the capture
// outside the trusted dogfood profile.
function SeamArmed(p: Profile, o: OverrideToken): bool {
  p == PDogfood && RegistryEnabled(p, o)
}

// `setPreparationAttributionCaptureArmed(effective bit)` publishes the resolved
// bit to the core module; `resolveHaaContextAttributionCaptureEnabled` reads it
// back and is FAIL-CLOSED before activation has run (the activation state is
// `undefined` then, and the resolver answers `false`).
datatype ActivationPublication = Unresolved | Published(armed: bool)

function PublishedBit(a: ActivationPublication): bool {
  match a
    case Unresolved => false
    case Published(armed) => armed
}

function PublicationFor(p: Profile, o: OverrideToken): ActivationPublication {
  Published(SeamArmed(p, o))
}

// The observer-only step. The published bit decides whether the retained
// preparation record is written; it participates in NO admission decision, so
// the admitted request outcome is IDENTICAL whether the capture is armed or
// not. (This function states the MODEL's separation of observer decision and
// request outcome; the actual runtime non-interference is established by the
// executed W2 experiments, not by this model.)
datatype RequestOutcome = RequestOutcome(delivered: bool, persisted: bool)

datatype RunStep = RunStep(outcome: RequestOutcome, retainedRecords: nat)

function Step(a: ActivationPublication, admitted: RequestOutcome, observedPreparation: bool): RunStep {
  var bit := PublishedBit(a);
  RunStep(admitted, if bit && observedPreparation then 1 else 0)
}

// C3-A01-a: an ordinary dogfood launch arms the capture with NO environment
// variable of its own.
lemma Theorem_C3_A01_DogfoodDefaultOn()
  ensures PublishedBit(PublicationFor(PDogfood, OAbsent))
{
}

// C3-A01-b: an explicit operator disable inside dogfood wins over the profile
// default.
lemma Theorem_C3_A01_ExplicitDisableWins()
  ensures !PublishedBit(PublicationFor(PDogfood, OOff))
{
}

// C3-A01-c: NO profile other than the trusted dogfood marker can arm the
// capture — INCLUDING an attempted explicit enable.
lemma Theorem_C3_A01_OutsideDogfoodNeverArms(p: Profile, o: OverrideToken)
  requires p != PDogfood
  ensures !PublishedBit(PublicationFor(p, o))
{
}

// C3-A01-d: an UNRESOLVED activation authority never arms (fail-closed).
lemma Theorem_C3_A01_UnresolvedNeverArms()
  ensures !PublishedBit(Unresolved)
{
}

// C3-A01-e: the armed bit never changes the admitted request outcome.
lemma Theorem_C3_A01_ObserverOnly(
  a: ActivationPublication,
  admitted: RequestOutcome,
  observedPreparation: bool
)
  ensures Step(a, admitted, observedPreparation).outcome == admitted
  ensures Step(Published(true), admitted, observedPreparation).outcome ==
    Step(Published(false), admitted, observedPreparation).outcome
{
}

// ---------------------------------------------------------------------------
// C4-B1 — the exact-identity, own-session join
// ---------------------------------------------------------------------------

// An opaque preparation identity. `KeyMissing` is the retained observation that
// carried NO identity (or an empty one).
datatype MaybeKey = KeyMissing | Key(n: nat)

// ONE certified physical attempt as the incumbent dispatch attribution
// authority projects it. `UsageKnown` is the receipt-admitted provider-reported
// usage; `UsageUnknown` is a certified submission with NO admitted receipt.
datatype UsageRow = UsageKnown(input: nat, output: nat) | UsageUnknown

datatype AttemptRow = AttemptRow(attemptId: nat, failed: bool, usage: UsageRow)

// ONE retained logical invocation of the incident's OWN session projection.
// `scopeTag` is the scope the projection was taken for (in production the
// session's authoritative scope: sessionId + taskId + observationEpoch).
datatype Invocation = Invocation(scopeTag: nat, key: MaybeKey, attempts: seq<AttemptRow>)

datatype JoinStatus =
  | Joined(attempts: seq<AttemptRow>)
  | Unjoined
  | Ambiguous
  | Unknown

// The EXACT identity match inside the incident's own session. Identity ONLY: no
// timestamp, no ordinal, no "most recent", no usage VALUE and no length
// participates.
function Matches(invs: seq<Invocation>, scopeTag: nat, k: nat): seq<Invocation> {
  if |invs| == 0 then
    []
  else if invs[0].scopeTag == scopeTag && invs[0].key == Key(k) then
    [invs[0]] + Matches(invs[1..], scopeTag, k)
  else
    Matches(invs[1..], scopeTag, k)
}

function MatchCount(invs: seq<Invocation>, scopeTag: nat, k: nat): nat {
  |Matches(invs, scopeTag, k)|
}

// `joinPreparationDispatchBindings` + the `buildCacheEvidence` row decision:
//   identity missing             -> unknown
//   exactly one retained match   -> joined, with that invocation's attempts
//   no retained match            -> unjoined
//   more than one retained match -> ambiguous
function JoinOne(identity: MaybeKey, invs: seq<Invocation>, scopeTag: nat): JoinStatus {
  match identity
    case KeyMissing => Unknown
    case Key(k) =>
      var m := Matches(invs, scopeTag, k);
      if |m| == 0 then
        Unjoined
      else if |m| == 1 then
        Joined(m[0].attempts)
      else
        Ambiguous
}

// Every element of the match set satisfies the match predicate.
lemma MatchesElements(invs: seq<Invocation>, s: nat, k: nat, i: int)
  requires 0 <= i < |Matches(invs, s, k)|
  ensures Matches(invs, s, k)[i].scopeTag == s
  ensures Matches(invs, s, k)[i].key == Key(k)
{
  if |invs| == 0 {
  } else if invs[0].scopeTag == s && invs[0].key == Key(k) {
    if i > 0 {
      MatchesElements(invs[1..], s, k, i - 1);
    }
  } else {
    MatchesElements(invs[1..], s, k, i);
  }
}

// C4-B1-a: EXACTLY ONE retained matching invocation in the incident's own
// session -> joined, with THAT invocation's certified attempts.
lemma Theorem_B1_ExactlyOneMatchJoined(invs: seq<Invocation>, k: nat, s: nat)
  requires MatchCount(invs, s, k) == 1
  ensures JoinOne(Key(k), invs, s) == Joined(Matches(invs, s, k)[0].attempts)
{
  MatchesElements(invs, s, k, 0);
}

// C4-B1-b: ZERO retained matches -> unjoined (a refusal, OR a dispatch that was
// never retained: the model does not fabricate either).
lemma Theorem_B1_ZeroMatchUnjoined(invs: seq<Invocation>, k: nat, s: nat)
  requires MatchCount(invs, s, k) == 0
  ensures JoinOne(Key(k), invs, s) == Unjoined
{
}

// C4-B1-c: MORE THAN ONE retained match -> ambiguous: no join is claimed.
lemma Theorem_B1_MultiMatchAmbiguous(invs: seq<Invocation>, k: nat, s: nat)
  requires MatchCount(invs, s, k) > 1
  ensures JoinOne(Key(k), invs, s) == Ambiguous
{
}

// C4-B1-d: a retained observation with NO identity -> unknown, NEVER joined.
lemma Theorem_B1_MissingIdentityNeverJoined(invs: seq<Invocation>, s: nat)
  ensures JoinOne(KeyMissing, invs, s) == Unknown
  ensures !JoinOne(KeyMissing, invs, s).Joined?
{
}

// No invocation of a FOREIGN scope can be a match, whatever its identity.
lemma MatchesOfForeignScopeEmpty(invs: seq<Invocation>, s: nat, k: nat)
  requires forall i :: i in invs ==> i.scopeTag != s
  ensures |Matches(invs, s, k)| == 0
{
  if |invs| != 0 {
    assert forall i :: i in invs[1..] ==> i.scopeTag != s;
    MatchesOfForeignScopeEmpty(invs[1..], s, k);
  }
}

// C4-B1-e: WRONG SCOPE never joins — an equal identity retained under another
// session scope contributes nothing to this incident's join.
lemma Theorem_B1_ForeignScopeNeverJoined(invs: seq<Invocation>, k: nat, s: nat)
  requires forall i :: i in invs ==> i.scopeTag != s
  ensures JoinOne(Key(k), invs, s) == Unjoined
{
  MatchesOfForeignScopeEmpty(invs, s, k);
}

// Appending a non-matching invocation leaves the match set unchanged.
lemma MatchesAppendNoMatch(invs: seq<Invocation>, x: Invocation, s: nat, k: nat)
  requires !(x.scopeTag == s && x.key == Key(k))
  ensures Matches(invs + [x], s, k) == Matches(invs, s, k)
{
  if |invs| != 0 {
    assert (invs + [x])[0] == invs[0];
    assert (invs + [x])[1..] == invs[1..] + [x];
    MatchesAppendNoMatch(invs[1..], x, s, k);
  }
}

// C4-B1-f: NO INFERENCE FROM ANOTHER REQUEST. A newer / unrelated invocation
// that carries the same usage values (or any other attribute) but a DIFFERENT
// identity never turns this preparation's status into joined.
lemma Theorem_B1_UnrelatedRequestNeverJoins(invs: seq<Invocation>, x: Invocation, s: nat, k: nat)
  requires x.scopeTag == s && x.key != Key(k)
  ensures JoinOne(Key(k), invs + [x], s) == JoinOne(Key(k), invs, s)
{
  MatchesAppendNoMatch(invs, x, s, k);
}

// C4-B1-g: the join is a FUNCTION of the identity and the retained population:
// a duplicate retained observation of the SAME preparation identity obtains the
// SAME binding (never a second, independent join).
lemma Theorem_B1_DuplicateObservationSameBinding(r1: MaybeKey, r2: MaybeKey, invs: seq<Invocation>, s: nat)
  requires r1 == r2
  ensures JoinOne(r1, invs, s) == JoinOne(r2, invs, s)
{
}

// C4-B1-h: the preparation projection NET (reused E2 signed arithmetic of the
// parent model) is a function of the record's OWN measured endpoints and never
// of any dispatch / attempt usage.
function PreparationNet(originalBytes: nat, projectedBytes: nat): int {
  originalBytes as int - projectedBytes as int
}

lemma Theorem_B1_PreparationNetSeparateFromAttemptUsage()
  ensures PreparationNet(14_000, 8_000) == 6_000
  ensures SignedDelta(Present(14_000), Present(8_000), true) == StageEdge(EExact, 6_000)
{
}

// ---------------------------------------------------------------------------
// C4-B2 — the archive row, its summary counts and the usage population
// ---------------------------------------------------------------------------

// ONE emitted archive row: the retained preparation observation together with
// the binding the join produced for it.
datatype Row = Row(identity: MaybeKey, dispatch: JoinStatus)

datatype Counts = Counts(
  joinedPreparations: nat,
  unjoinedPreparations: nat,
  ambiguousPreparations: nat,
  unknownIdentityPreparations: nat,
  certifiedAttempts: nat,
  attemptsWithKnownUsage: nat,
  attemptsWithUnknownUsage: nat
)

function KnownCount(atts: seq<AttemptRow>): nat {
  if |atts| == 0 then
    0
  else
    (if atts[0].usage.UsageKnown? then 1 else 0) + KnownCount(atts[1..])
}

function UnknownCount(atts: seq<AttemptRow>): nat {
  if |atts| == 0 then
    0
  else
    (if atts[0].usage.UsageKnown? then 0 else 1) + UnknownCount(atts[1..])
}

// Every certified attempt is exactly one of known-usage or unknown-usage.
lemma KnownUnknownSum(atts: seq<AttemptRow>)
  ensures KnownCount(atts) + UnknownCount(atts) == |atts|
{
  if |atts| != 0 {
    KnownUnknownSum(atts[1..]);
  }
}

// The summary reduce (`dispatchBinding`) of `buildCacheEvidence`.
function CountRows(rows: seq<Row>): Counts {
  if |rows| == 0 then
    Counts(0, 0, 0, 0, 0, 0, 0)
  else
    var head := rows[0];
    var tail := CountRows(rows[1..]);
    var atts := if head.dispatch.Joined? then head.dispatch.attempts else [];
    var known := KnownCount(atts);
    var unknown := UnknownCount(atts);
    Counts(
      tail.joinedPreparations + (if head.dispatch.Joined? then 1 else 0),
      tail.unjoinedPreparations + (if head.dispatch == Unjoined then 1 else 0),
      tail.ambiguousPreparations + (if head.dispatch == Ambiguous then 1 else 0),
      tail.unknownIdentityPreparations + (if head.dispatch == Unknown then 1 else 0),
      tail.certifiedAttempts + |atts|,
      tail.attemptsWithKnownUsage + known,
      tail.attemptsWithUnknownUsage + unknown
    )
}

lemma KnownCountBounded(atts: seq<AttemptRow>)
  ensures KnownCount(atts) <= |atts|
{
  if |atts| != 0 {
    KnownCountBounded(atts[1..]);
  }
}

// C4-B2-a: the summary counts partition the EMITTED rows exactly: every row is
// counted under exactly one status class, so the summary agrees with the rows.
lemma Theorem_B2_CountsPartitionRows(rows: seq<Row>)
  ensures CountRows(rows).joinedPreparations + CountRows(rows).unjoinedPreparations
      + CountRows(rows).ambiguousPreparations + CountRows(rows).unknownIdentityPreparations == |rows|
{
  if |rows| != 0 {
    Theorem_B2_CountsPartitionRows(rows[1..]);
  }
}

// C4-B2-b: every certified attempt is counted as exactly one of known-usage or
// unknown-usage attempt: the summary's attempt counts agree with the rows.
lemma Theorem_B2_KnownPlusUnknownEqualsCertified(rows: seq<Row>)
  ensures CountRows(rows).attemptsWithKnownUsage + CountRows(rows).attemptsWithUnknownUsage
    == CountRows(rows).certifiedAttempts
{
  if |rows| != 0 {
    Theorem_B2_KnownPlusUnknownEqualsCertified(rows[1..]);
    var atts := if rows[0].dispatch.Joined? then rows[0].dispatch.attempts else [];
    KnownUnknownSum(atts);
  }
}

// C4-B2-c: a row that is NOT joined carries NO certified attempt and NO usage:
// unjoined / ambiguous / unknown is never assigned a fabricated zero usage.
lemma Theorem_B2_NonJoinedRowsCarryNoAttempts(rows: seq<Row>)
  requires forall r :: r in rows ==> !r.dispatch.Joined?
  ensures CountRows(rows).certifiedAttempts == 0
  ensures CountRows(rows).attemptsWithKnownUsage == 0
{
  if |rows| != 0 {
    assert forall r :: r in rows[1..] ==> !r.dispatch.Joined?;
    Theorem_B2_NonJoinedRowsCarryNoAttempts(rows[1..]);
  }
}

// C4-B2-d: an absent / unsupported usage receipt is NOT a known zero: the
// unknown-usage value is a distinct datum, and an unknown attempt is counted as
// unknown, never as known.
lemma Theorem_B2_UnknownUsageNeverKnownZero()
  ensures UsageUnknown != UsageKnown(0, 0)
  ensures KnownCount([AttemptRow(7, false, UsageUnknown)]) == 0
  ensures CountRows([Row(Key(1), Joined([AttemptRow(7, false, UsageUnknown)]))]).attemptsWithKnownUsage == 0
  ensures CountRows([Row(Key(1), Joined([AttemptRow(7, false, UsageUnknown)]))]).attemptsWithUnknownUsage == 1
  ensures CountRows([Row(Key(1), Joined([AttemptRow(7, false, UsageUnknown)]))]).certifiedAttempts == 1
{
}

// C4-B2-e: TWO DISTINCT physical attempts with EQUAL reported usage are BOTH
// retained and BOTH counted (attempt identity is the attempt id, never the
// value), and the logical aggregate is never fanned out into one charge.
lemma Theorem_B2_DistinctEqualValueAttemptsRetained()
  ensures CountRows(
      [Row(Key(1), Joined([AttemptRow(7, false, UsageKnown(120, 30)), AttemptRow(8, false, UsageKnown(120, 30))]))]
    ).certifiedAttempts == 2
  ensures CountRows(
      [Row(Key(1), Joined([AttemptRow(7, false, UsageKnown(120, 30)), AttemptRow(8, false, UsageKnown(120, 30))]))]
    ).attemptsWithKnownUsage == 2
{
}

// C4-B2-f: a dispatched FAILED attempt retains its reported usage: the failure
// is not a reason to drop the usage that was actually reported for it.
lemma Theorem_B2_FailedAttemptRetainsKnownUsage()
  ensures CountRows([Row(Key(1), Joined([AttemptRow(9, true, UsageKnown(10, 2))]))]).attemptsWithKnownUsage == 1
{
}

// C4-B2-g: UNJOINED != DEFINITE REFUSAL. Refusal, an unretained dispatch and an
// unobserved submission all present as the SAME `unjoined` status, so the
// archive cannot classify a refusal from it — and none of them carries usage.
datatype DispatchCause = CauseRefused | CauseNotRetained | CauseNotObserved

function StatusOfCause(c: DispatchCause): JoinStatus {
  match c
    case CauseRefused => Unjoined
    case CauseNotRetained => Unjoined
    case CauseNotObserved => Unjoined
}

lemma Theorem_B2_UnjoinedDoesNotEstablishRefusal()
  ensures StatusOfCause(CauseRefused) == StatusOfCause(CauseNotRetained)
  ensures StatusOfCause(CauseRefused) == StatusOfCause(CauseNotObserved)
  ensures !StatusOfCause(CauseRefused).Joined?
  ensures CountRows([Row(Key(1), StatusOfCause(CauseRefused))]).certifiedAttempts == 0
  ensures CountRows([Row(Key(1), StatusOfCause(CauseRefused))]).attemptsWithKnownUsage == 0
  ensures CountRows([Row(Key(1), StatusOfCause(CauseRefused))]).unjoinedPreparations == 1
{
}

// C4-B2-h: a record with NO identity is counted as unknown-identity, carries no
// attempt and carries no usage.
lemma Theorem_B2_UnknownIdentityCarriesNoUsage()
  ensures CountRows([Row(KeyMissing, Unknown)]).unknownIdentityPreparations == 1
  ensures CountRows([Row(KeyMissing, Unknown)]).certifiedAttempts == 0
  ensures CountRows([Row(KeyMissing, Unknown)]).attemptsWithKnownUsage == 0
  ensures CountRows([Row(KeyMissing, Unknown)]).unjoinedPreparations == 0
{
}

// ---------------------------------------------------------------------------
// C4-B3 — the observer / retention / incident-identity boundary
// ---------------------------------------------------------------------------

datatype Ring = Ring(capacity: nat, observed: nat, retained: nat, evicted: nat)

function Truncated(r: Ring): bool {
  r.evicted > 0
}

// 0 = COMPLETE, 1 = PARTIAL (the archive's own coverage vocabulary).
function CoverageCode(r: Ring): nat {
  if Truncated(r) then 1 else 0
}

datatype Availability = AAvailable | ACaptureDisabled | ANoEvents | AUnavailable | APartial

// The projection-attribution availability of `buildCacheEvidence`.
function AttributionAvailability(
  producerPresent: bool,
  captureArmed: bool,
  recordCount: nat,
  truncated: bool
): Availability {
  if !producerPresent then
    AUnavailable
  else if !captureArmed then
    ACaptureDisabled
  else if recordCount == 0 then
    ANoEvents
  else if truncated then
    APartial
  else
    AAvailable
}

datatype IncidentIdentity = UnknownIdentity | KnownIdentity(sessionId: nat, taskId: nat)

datatype PreparedObservation = PreparedObservation(sessionId: nat, taskId: nat, identity: MaybeKey)

// The join-failure fallback of `joinPreparationDispatchBindings`: the catch
// returns NO binding for any identity, and the row decision then falls back to
// the builder's own default (`unknown` without an identity, `unjoined` with
// one). Nothing is fabricated.
function DefaultStatus(identity: MaybeKey): JoinStatus {
  if identity == KeyMissing then Unknown else Unjoined
}

function BindingsOrFault(
  fault: bool,
  identity: MaybeKey,
  invs: seq<Invocation>,
  scopeTag: nat
): JoinStatus {
  if fault then DefaultStatus(identity) else JoinOne(identity, invs, scopeTag)
}

// The incident-scope admission + row derivation of the archive: an incident
// with an UNKNOWN identity admits NO record, and a record joins only its OWN
// incident scope (exact session + task).
function RowsFor(
  incident: IncidentIdentity,
  records: seq<PreparedObservation>,
  invs: seq<Invocation>,
  fault: bool
): seq<Row> {
  if |records| == 0 then
    []
  else
    var head := records[0];
    var rest := RowsFor(incident, records[1..], invs, fault);
    match incident
      case UnknownIdentity => []
      case KnownIdentity(s, t) =>
        if head.sessionId == s && head.taskId == t then
          [Row(head.identity, BindingsOrFault(fault, head.identity, invs, s))] + rest
        else
          rest
}

// C4-B3-a: a TRUNCATED ring is NEVER presented as a complete capture.
lemma Theorem_B3_TruncatedIsNeverComplete(r: Ring)
  requires Truncated(r)
  ensures CoverageCode(r) == 1
{
}

// C4-B3-b: a truncated retained population is PARTIAL and never AVAILABLE.
lemma Theorem_B3_TruncatedNeverAvailable(r: Ring, recordCount: nat)
  requires Truncated(r) && recordCount > 0
  ensures AttributionAvailability(true, true, recordCount, Truncated(r)) == APartial
  ensures AttributionAvailability(true, true, recordCount, Truncated(r)) != AAvailable
{
}

// C4-B3-c: a MISSING producer input is UNAVAILABLE — never CAPTURE_DISABLED.
lemma Theorem_B3_MissingProducerIsNotCaptureDisabled()
  ensures AttributionAvailability(false, false, 0, false) == AUnavailable
  ensures AttributionAvailability(false, true, 0, false) == AUnavailable
{
}

// C4-B3-d: an incident with an UNKNOWN identity admits NO record at all: no
// phantom row can be manufactured for it.
lemma Theorem_B3_UnknownIncidentAdmitsNothing(
  records: seq<PreparedObservation>,
  invs: seq<Invocation>,
  fault: bool
)
  ensures RowsFor(UnknownIdentity, records, invs, fault) == []
{
}

// C4-B3-e: every admitted row came from a record of the incident's OWN scope.
lemma Theorem_B3_RowsFromOwnScopeOnly(
  records: seq<PreparedObservation>,
  invs: seq<Invocation>,
  fault: bool,
  s: nat,
  t: nat,
  j: int
)
  requires 0 <= j < |RowsFor(KnownIdentity(s, t), records, invs, fault)|
  ensures exists i :: 0 <= i < |records| && records[i].sessionId == s && records[i].taskId == t
{
  if |records| != 0 {
    if records[0].sessionId == s && records[0].taskId == t {
      if j > 0 {
        Theorem_B3_RowsFromOwnScopeOnly(records[1..], invs, fault, s, t, j - 1);
        var i :| 0 <= i < |records[1..]| && records[1..][i].sessionId == s && records[1..][i].taskId == t;
        assert 0 <= i + 1 < |records| && records[i + 1].sessionId == s && records[i + 1].taskId == t;
      }
    } else {
      Theorem_B3_RowsFromOwnScopeOnly(records[1..], invs, fault, s, t, j);
      var i :| 0 <= i < |records[1..]| && records[1..][i].sessionId == s && records[1..][i].taskId == t;
      assert 0 <= i + 1 < |records| && records[i + 1].sessionId == s && records[i + 1].taskId == t;
    }
  }
}

// C4-B3-f: an observer JOIN FAULT fabricates no join and no usage: every
// affected observation stays on the builder's own default.
lemma Theorem_B3_JoinFaultFabricatesNoJoin(
  identity: MaybeKey,
  invs: seq<Invocation>,
  scopeTag: nat
)
  ensures !BindingsOrFault(true, identity, invs, scopeTag).Joined?
  ensures CountRows([Row(identity, BindingsOrFault(true, identity, invs, scopeTag))]).certifiedAttempts == 0
{
}

// C4-B3-g: the number of admitted rows is bounded by the number of retained
// observations — the retained ring is NOT a whole incident population claim and
// the incident scope never enlarges it.
lemma Theorem_B3_RowsBoundedByRecords(
  incident: IncidentIdentity,
  records: seq<PreparedObservation>,
  invs: seq<Invocation>,
  fault: bool
)
  ensures |RowsFor(incident, records, invs, fault)| <= |records|
{
  if |records| != 0 {
    Theorem_B3_RowsBoundedByRecords(incident, records[1..], invs, fault);
  }
}
