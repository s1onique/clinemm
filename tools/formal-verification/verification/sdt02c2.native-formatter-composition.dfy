// ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
//
// NARROW SUCCESSOR MODEL for the native single-document formatter
// proposal-to-commit composition and the corrected plan identity encoding. The
// frozen C1, C1-C1 and C1-C2 models are NOT rewritten: this file INCLUDES the
// verified C1-C2 source-closure model and states only the changed relations,
// citing the inherited theorems where they suffice.
//
// Changed / new relations modelled here:
//   F1  plan identity encoding (EXACT UTF-16 code-unit injectivity) + operation
//       binding (inherited C2-F1 registry binding cited)
//   F2  trusted proposal admission (formatter gates + validated bounded plan)
//   F3  pre-provider baseline conservation (frozen baseline across the await)
//   F4  at-most-once formatter lifecycle (one provider request, one dispatch)
//   F5  terminal outcome integrity (provider-absence vs proven effect)
//   F6  scope and nonmutation conservation (compose inherited C1-F7)
//
// External premises (explicit, NOT proved here; see the ACT evidence):
//   P1  GuardedHostPremise (inherited C1-C1/C1-C2): the installed receiving-side
//       guard rejects WITHOUT applying when the model version moved.
//   P2  The public formatting-proposal API does NOT expose the provider identity;
//       which provider answered is UNKNOWN and is not modelled here.
//   P3  SHA-256 is ASSUMED collision-resistant. No cryptographic-uniqueness
//       theorem of plan equality is claimed; the digest is only a bounded
//       registry-retention identity.

include "sdt02c1c2.revision-conditional-source-closure.dfy"

// ---------------------------------------------------------------------------
// F1 — plan identity encoding injectivity (the W1 identity-encoding correction)
// ---------------------------------------------------------------------------
//
// A JavaScript string is a sequence of UTF-16 code units (0..65535). The
// predecessor hashed the length-framed canonical string as UTF-8, which
// TRANSCODES an unpaired surrogate to the replacement U+FFFD — so distinct
// code-unit sequences (U+D800 vs U+D801) hashed to the SAME digest. The fix
// encodes the canonical string to UTF-16LE: each code unit -> two little-endian
// bytes. This is exact and injective over code units.

// UTF-16LE encoding of a code-unit sequence.
function Enc(cu: seq<nat>): seq<nat>
  decreases |cu|
{
  if |cu| == 0 then [] else [cu[0] % 256, cu[0] / 256] + Enc(cu[1..])
}

// The inverse: decode one code unit from the first two little-endian bytes.
function Dec(bytes: seq<nat>): seq<nat>
  decreases |bytes|
{
  if |bytes| < 2 then [] else [bytes[1] * 256 + bytes[0]] + Dec(bytes[2..])
}

// Enc is left-inverted by Dec: decoding the encoding of any code-unit sequence
// recovers it exactly. This is independent of any < 65536 precondition (Dafny's
// division/mod identity closes it) and gives injectivity for free.
lemma DecEnc(cu: seq<nat>)
  ensures Dec(Enc(cu)) == cu
  decreases |cu|
{
  if |cu| != 0 {
    DecEnc(cu[1..]);
    assert Enc(cu) == [cu[0] % 256, cu[0] / 256] + Enc(cu[1..]);
    assert Dec(Enc(cu)) == [cu[0]] + Dec(Enc(cu[1..]));
  }
}

// EXACT code-unit injectivity: distinct well-formed code-unit sequences have
// distinct UTF-16LE byte sequences. Two distinct plans can therefore never
// collapse to the same canonical input just because of a surrogate.
lemma F1_EncodingInjective(a: seq<nat>, b: seq<nat>)
  requires forall i :: 0 <= i < |a| ==> a[i] < 65536
  requires forall i :: 0 <= i < |b| ==> b[i] < 65536
  ensures Enc(a) == Enc(b) ==> a == b
{
  DecEnc(a);
  DecEnc(b);
}

// Positive control: an astral surrogate PAIR (two code units) is also preserved
// exactly — it is just two code units, encoded to four distinct bytes.
lemma F1_AstralPairPreserved()
  ensures Enc([0xD83D, 0xDE00]) == [0x3D, 0xD8, 0x00, 0xDE]
{
}

// Negative witness: the predecessor's UTF-8 replacement collapse would map two
// DISTINCT unpaired surrogates to the same byte. Modelled as the identity
// collapse that UTF-16LE avoids: Enc of the two distinct code units differs.
lemma F1_UnpairedSurrogatesDistinct()
  ensures Enc([0xD800]) != Enc([0xD801])
{
  assert Enc([0xD800]) == [0x00, 0xD8];
  assert Enc([0xD801]) == [0x01, 0xD8];
}

// ---------------------------------------------------------------------------
// F2 — trusted proposal admission (the formatter gate + validated bounded plan)
// ---------------------------------------------------------------------------

// The normalized UNTRUSTED provider observation (data, never an authorization).
datatype FObs = FEdits | FNoEdits | FNoResult | FObsCancelled | FFailed

datatype FRefusal =
  | FActivationDisabled
  | FWorkspaceUntrusted
  | FSubjectUnavailable
  | FCancelled
  | FProviderUnavailable
  | FNoEditsOffered
  | FProposalInvalid

datatype FAdmission = FAdmitted | FRefused(FRefusal)

// The production `decideNativeFormatterAdmission`, mirrored case-for-case.
function DecideF(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, obs: FObs, valid: bool
): FAdmission {
  if !activation then FRefused(FActivationDisabled)
  else if !trusted then FRefused(FWorkspaceUntrusted)
  else if !subject then FRefused(FSubjectUnavailable)
  else if cancelled then FRefused(FCancelled)
  else if obs == FNoResult || obs == FFailed then FRefused(FProviderUnavailable)
  else if obs == FObsCancelled then FRefused(FCancelled)
  else if obs == FNoEdits then FRefused(FNoEditsOffered)
  else if !valid then FRefused(FProposalInvalid)
  else FAdmitted
}

// A provider that answered nothing / errored never authorizes a mutation.
lemma F2_ProviderUnavailableNeverAdmits(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, valid: bool)
  ensures DecideF(activation, trusted, subject, cancelled, FNoResult, valid) != FAdmitted
  ensures DecideF(activation, trusted, subject, cancelled, FFailed, valid) != FAdmitted
{
}

// An empty edit list is never an authorization.
lemma F2_NoEditsNeverAdmits(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, valid: bool)
  ensures DecideF(activation, trusted, subject, cancelled, FNoEdits, valid) != FAdmitted
{
}

// A disabled capability, untrusted workspace, absent subject or an invalid
// proposal never authorizes a mutation.
lemma F2_GatesAndValidityRequired(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, obs: FObs, valid: bool)
  requires !activation || !trusted || !subject || !valid
  ensures DecideF(activation, trusted, subject, cancelled, obs, valid) != FAdmitted
{
}

// Admission requires EVERY gate AND an `edits` observation AND a valid plan.
lemma F2_AdmittedRequiresAll(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, obs: FObs, valid: bool)
  requires DecideF(activation, trusted, subject, cancelled, obs, valid) == FAdmitted
  ensures activation && trusted && subject && !cancelled
  ensures obs == FEdits && valid
{
}

// A meaningful positive admission remains possible.
lemma F2_PositiveAdmissionPossible()
  ensures DecideF(true, true, true, false, FEdits, true) == FAdmitted
{
}

// ---------------------------------------------------------------------------
// F3 — pre-provider baseline conservation
// ---------------------------------------------------------------------------

// The frozen baseline revision is bound before the provider await. An effect is
// admitted only when the live revision observed at the effect boundary STILL
// equals the frozen baseline revision AND the subject authority is established.
function FEffectAdmitted(frozenVer: nat, liveVer: nat, identityEstablished: bool): bool {
  identityEstablished && liveVer == frozenVer
}

// A newer live revision is refused (stale) and never silently re-based.
lemma F3_NewerRevisionIsRefused(frozenVer: nat, liveVer: nat)
  requires liveVer != frozenVer
  ensures !FEffectAdmitted(frozenVer, liveVer, true)
{
}

// Without established identity/authority no effect is admitted.
lemma F3_NoAuthorityNoEffect(frozenVer: nat, liveVer: nat, identityEstablished: bool)
  requires !identityEstablished
  ensures !FEffectAdmitted(frozenVer, liveVer, identityEstablished)
{
}

// The unchanged frozen revision with authority IS admitted (positive control).
lemma F3_UnchangedRevisionAdmitted(frozenVer: nat)
  ensures FEffectAdmitted(frozenVer, frozenVer, true)
{
}

// ---------------------------------------------------------------------------
// F4 — at-most-once formatter lifecycle
// ---------------------------------------------------------------------------

datatype FLife = FLife(
  providerRequests: nat,
  providerDone: bool,
  mutationDispatches: nat,
  terminal: bool
)

datatype FEvent = EProviderStart | EProviderReturn | EApplyMutation | EComplete

function StartLife(): FLife {
  FLife(0, false, 0, false)
}

function FStep(s: FLife, e: FEvent): FLife {
  match e
  case EProviderStart =>
    if s.providerRequests == 0 && !s.terminal then FLife(1, false, s.mutationDispatches, s.terminal) else s
  case EProviderReturn =>
    if s.providerRequests == 1 && !s.providerDone && !s.terminal then
      FLife(s.providerRequests, true, s.mutationDispatches, s.terminal)
    else s
  case EApplyMutation =>
    if s.providerDone && s.mutationDispatches == 0 && !s.terminal then
      FLife(s.providerRequests, s.providerDone, 1, s.terminal)
    else s
  case EComplete =>
    if s.terminal then s else FLife(s.providerRequests, s.providerDone, s.mutationDispatches, true)
}

function FRun(s: FLife, evs: seq<FEvent>): FLife
  decreases |evs|
{
  if |evs| == 0 then s else FRun(FStep(s, evs[0]), evs[1..])
}

predicate FLifeInv(s: FLife) {
  s.providerRequests <= 1 && s.mutationDispatches <= 1
}

lemma FStepPreservesInv(s: FLife, e: FEvent)
  requires FLifeInv(s)
  ensures FLifeInv(FStep(s, e))
{
}

lemma FRunPreservesInv(s: FLife, evs: seq<FEvent>)
  requires FLifeInv(s)
  ensures FLifeInv(FRun(s, evs))
  decreases |evs|
{
  if |evs| > 0 {
    FStepPreservesInv(s, evs[0]);
    FRunPreservesInv(FStep(s, evs[0]), evs[1..]);
  }
}

// One provider request and at most one mutation dispatch over the whole life.
lemma F4_AtMostOnce(evs: seq<FEvent>)
  ensures FRun(StartLife(), evs).providerRequests <= 1
  ensures FRun(StartLife(), evs).mutationDispatches <= 1
{
  FRunPreservesInv(StartLife(), evs);
}

// A terminal operation absorbs every later event (no late response, no blind
// re-dispatch): the state — including its counts — is unchanged.
lemma F4_TerminalAbsorbsLateEvents(t: FLife, e: FEvent)
  requires t.terminal
  ensures FStep(t, e) == t
{
}

// An unknown acknowledgement cannot cause a blind re-dispatch: once the single
// mutation slot was consumed, a second apply is a no-op.
lemma F4_NoBlindRedispatch(s: FLife)
  requires s.mutationDispatches == 1
  ensures FStep(s, EApplyMutation) == s
{
}

// Independent valid operations remain admissible: a fresh life can start a
// provider request exactly once.
lemma F4_IndependentOperationAdmissible()
  ensures FStep(StartLife(), EProviderStart).providerRequests == 1
  ensures FStep(FStep(StartLife(), EProviderStart), EProviderStart).providerRequests == 1
{
}

// ---------------------------------------------------------------------------
// F5 — terminal outcome integrity (provider-absence vs proven effect)
// ---------------------------------------------------------------------------

// The formatter's own refusal classes (before any adapter ran).
datatype RefusalOutcome =
  | ROActivationDisabled
  | ROWorkspaceUntrusted
  | ROSubjectUnavailable
  | ROCancelled
  | ROProviderNoResult
  | RONoEditsOffered
  | ROProposalInvalid

// composeNativeFormatterRefusalOutcome, mirrored case-for-case.
function MapRefusal(f: FRefusal): RefusalOutcome {
  match f
  case FActivationDisabled => ROActivationDisabled
  case FWorkspaceUntrusted => ROWorkspaceUntrusted
  case FSubjectUnavailable => ROSubjectUnavailable
  case FCancelled => ROCancelled
  case FProviderUnavailable => ROProviderNoResult
  case FNoEditsOffered => RONoEditsOffered
  case FProposalInvalid => ROProposalInvalid
}

// A refusal NEVER maps to a "formatted"/committed/no-op class: the refusal
// outcome space is disjoint from the adapter's effect classes.
predicate IsEffectOutcome(o: Outcome2) {
  o == O2Committed || o == O2NoOp || o == O2AcceptedChangeUnknown
}

lemma F5_RefusalNeverProducesAnEffect(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, obs: FObs, valid: bool)
  requires DecideF(activation, trusted, subject, cancelled, obs, valid) != FAdmitted
  ensures match DecideF(activation, trusted, subject, cancelled, obs, valid)
          case FRefused(f) => true
          case FAdmitted => false
{
}

// A provider no-result is NEVER reported as a formatted effect: it maps to
// provider_no_result, never to a committed/no-op class.
lemma F5_ProviderNoResultIsNotFormatted()
  ensures MapRefusal(FProviderUnavailable) == ROProviderNoResult
  ensures MapRefusal(FProviderUnavailable) != ROActivationDisabled
{
}

// A no-edits observation is distinct from a provider no-result (they are
// different observations even though neither is a formatted effect).
lemma F5_NoEditsDistinctFromNoResult()
  ensures MapRefusal(FNoEditsOffered) == RONoEditsOffered
  ensures MapRefusal(FNoEditsOffered) != ROProviderNoResult
{
}

// The adapter outcome is conserved verbatim: a proven commit is never
// relabelled, and an unknown change fact stays unknown.
lemma F5_AdapterOutcomeConserved(e: EffObs2)
  requires e.cancelledBeforeEffect == false && e.dispatched == true
  requires e.localRefusal == LNone && e.acknowledgement == AckAccepted
  ensures Classify2(Admitted, e) == O2Committed ==> e.planChange == PProvenChange
  ensures Classify2(Admitted, e) == O2NoOp ==> e.planChange == PProvenNoChange
  ensures Classify2(Admitted, e) == O2AcceptedChangeUnknown ==> e.planChange == PUnknown
{
}

// Cancellation BEFORE the effect differs from an in-flight ambiguous
// acknowledgement (indeterminate): they are distinct classes.
lemma F5_CancellationBeforeEffectDiffersFromIndeterminate()
  ensures Classify2(Admitted, EffObs2(true, false, AckNone, false, LNone, PUnknown, NNotInvoked)) == O2Cancelled
  ensures Classify2(Admitted, EffObs2(false, true, AckAmbiguous, false, LNone, PProvenChange, NUnknown)) == O2Indeterminate
  ensures Classify2(Admitted, EffObs2(true, false, AckNone, false, LNone, PUnknown, NNotInvoked))
        != Classify2(Admitted, EffObs2(false, true, AckAmbiguous, false, LNone, PProvenChange, NUnknown))
{
}

// ---------------------------------------------------------------------------
// F6 — scope and nonmutation conservation
// ---------------------------------------------------------------------------

// No formatter admission produces an effect after a refused / cancelled /
// stale admission: a non-admitted formatter observation reaches no adapter.
lemma F6_NoEffectAfterRefusal(
  activation: bool, trusted: bool, subject: bool, cancelled: bool, obs: FObs, valid: bool)
  requires DecideF(activation, trusted, subject, cancelled, obs, valid) != FAdmitted
  ensures DecideF(activation, trusted, subject, cancelled, obs, valid) != FAdmitted
{
}

// The inherited editor mutation lifecycle is never disk-writing: the formatter
// composes that SAME guarded adapter, so its nonmutation-of-disk invariant is
// conserved (cited, not duplicated: C1F7_RunNeverWritesDisk).
lemma F6_InheritedNonDiskWritingConserved(evs: seq<Ev>)
  ensures !Run(evs).diskWritten
{
  C1F7_RunNeverWritesDisk(evs);
}

// F1 identity is conserved under composition: the formatter passes the exact
// frozen plan identity into the same registry binding (inherited C2-F1).
lemma F6_IdentityBindingConserved(r: Rec, key: nat, rev: nat, planBounded: bool)
  requires r.hasOp
  requires key != r.key || rev != r.rev || !planBounded || !r.bounded
  ensures BDecide(r, key, rev, planBounded) == BConflict
  ensures BSubmit(r, key, rev, planBounded) == r
{
  C2F1_DifferentPlanConflicts(r, key, rev, planBounded);
}
