// ACT-CLINEMM-ALM-01-C2-EXACT-RECEIVING-CAPABILITY-AND-INFORMED-CONSENT-CLOSURE-01 (W3)
//
// THIN VERSIONED ALM C2 CONTRACT.
//
// Scope (deliberately narrow): the IMPLEMENTED host-issued Learn consent
// proposal + explicit confirmation, and the RECEIVING seam obligation: the
// capability actually handed to the sandbox backend must match the capability
// the operator confirmed, and the final synchronous start predicate must hold
// AFTER every await (including backend prepare).
//
// It does NOT model the OS sandbox kernel, actual hashing collisions, the
// external backend, or host ownership facts; those are abstracted and remain
// unproven here. A model proof establishes structural semantics only.
//
// Evidence class of this model: STRUCTURAL SEMANTIC CONSERVATION.

include "alm01c1.learn-admission.dfy"

module Alm01C2 {

  import opened Alm01C1

  // ---------------------------------------------------------------- vocabulary
  datatype SelectionKind = NoneSelected | AllSelected | LearnSelected

  datatype Proposal = Proposal(id: nat, owner: nat, generation: nat, digest: nat)

  // The consent + proposal state the host owns. `digest` values are abstract
  // capability-digest tags (genuinely independent observations are assumed to
  // be equality-comparable; hashing collisions are an explicit abstraction).
  datatype ConsentState = ConsentState(
    owner: nat,               // active session/owner incarnation
    generation: nat,          // bound-authority generation
    selection: SelectionKind,
    hasBinding: bool,         // a Learn envelope binding exists
    bindingDigest: nat,
    hasProposal: bool,        // a host-issued, unconsumed proposal is outstanding
    proposal: Proposal,
    consumed: bool
  )

  function LearnBound(s: ConsentState): bool {
    s.selection == LearnSelected && s.hasBinding
  }

  function Fresh(): ConsentState {
    ConsentState(1, 0, NoneSelected, false, 0, false, Proposal(0, 0, 0, 0), false)
  }

  // ---- host preview: NON-AUTHORIZING. Records the owner/generation it was
  // rendered under. It neither selects nor binds.
  function Preview(s: ConsentState, id: nat, digest: nat): ConsentState {
    ConsentState(s.owner, s.generation, s.selection, s.hasBinding, s.bindingDigest,
      true, Proposal(id, s.owner, s.generation, digest), false)
  }

  // ---- explicit operator confirmation: returns the displayed proposal id AND
  // the freshly observed digest. Binds ONLY against the current proposal.
  function Confirm(s: ConsentState, id: nat, digest: nat): ConsentState {
    if s.hasProposal && !s.consumed &&
       s.proposal.id == id &&
       s.proposal.owner == s.owner &&
       s.proposal.generation == s.generation &&
       s.proposal.digest == digest
    then ConsentState(s.owner, s.generation, LearnSelected, true, s.proposal.digest,
           s.hasProposal, s.proposal, true)
    else s
  }

  // ---- legacy direct `all-learn` (no confirmed proposal) selects nothing.
  function LegacyDirect(s: ConsentState): ConsentState {
    ConsentState(s.owner, s.generation, LearnSelected, false, 0, false, s.proposal, false)
  }

  // ---- an intervening bound-authority write advances the generation and
  // invalidates any outstanding proposal (the production generation check makes
  // a proposal minted at the old generation unusable).
  function AuthorityWrite(s: ConsentState): ConsentState {
    ConsentState(s.owner, s.generation + 1, s.selection, s.hasBinding, s.bindingDigest,
      false, s.proposal, false)
  }

  // ---- revocation / ABA / owner replacement clear the binding and the proposal.
  function Revoke(s: ConsentState): ConsentState {
    ConsentState(s.owner, s.generation + 1, AllSelected, false, 0, false, s.proposal, false)
  }

  function Aba(s: ConsentState): ConsentState {
    var off := ConsentState(s.owner, s.generation + 1, NoneSelected, false, 0, false, s.proposal, false);
    ConsentState(off.owner, off.generation + 1, AllSelected, false, 0, false, off.proposal, false)
  }

  function ReplaceOwner(s: ConsentState, newOwner: nat): ConsentState {
    ConsentState(newOwner, s.generation + 1, NoneSelected, false, 0, false, s.proposal, false)
  }

  // ---- an operator cancel of a pending preview invalidates the proposal only.
  function CancelProposal(s: ConsentState): ConsentState {
    ConsentState(s.owner, s.generation, s.selection, s.hasBinding, s.bindingDigest,
      false, s.proposal, s.consumed)
  }

  // ============================================================ OBLIGATION 1
  // Preview has no authority; matching current explicit confirmation only;
  // stale proposal / owner / generation / ABA / changed envelope cannot bind;
  // positive reachability.

  lemma PreviewNoAuthority(s: ConsentState, id: nat, digest: nat)
    ensures Preview(s, id, digest).selection == s.selection
    ensures Preview(s, id, digest).hasBinding == s.hasBinding
    ensures LearnBound(Preview(s, id, digest)) == LearnBound(s)
  {
  }

  lemma ConfirmRequiresCurrentProposal(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s)
    ensures LearnBound(Confirm(s, id, digest)) ==>
      (s.hasProposal && !s.consumed && s.proposal.id == id &&
       s.proposal.owner == s.owner && s.proposal.generation == s.generation &&
       s.proposal.digest == digest)
  {
  }

  lemma StaleProposalNeverBinds(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s)
    requires s.hasProposal && (s.proposal.generation != s.generation || s.proposal.owner != s.owner)
    ensures !LearnBound(Confirm(s, id, digest))
  {
  }

  lemma MismatchedProposalNeverBinds(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s)
    requires s.hasProposal && (id != s.proposal.id || digest != s.proposal.digest)
    ensures !LearnBound(Confirm(s, id, digest))
  {
  }

  lemma ConsumedNeverBindsAgain(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s) && s.consumed
    ensures !LearnBound(Confirm(s, id, digest))
  {
  }

  lemma InvalidationClearsBinding(s: ConsentState, o: nat)
    ensures !LearnBound(Revoke(s))
    ensures !LearnBound(Aba(s))
    ensures !LearnBound(ReplaceOwner(s, o))
    ensures !LearnBound(LegacyDirect(s))
  {
  }

  lemma CancelledProposalNeverBinds(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s)
    ensures !LearnBound(Confirm(CancelProposal(s), id, digest))
  {
  }

  lemma AbaProposalCannotBind(s: ConsentState, id: nat, digest: nat)
    ensures !LearnBound(Confirm(Aba(s), id, digest))
  {
  }

  lemma GenerationAdvanceProposalCannotBind(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s) && s.hasProposal
    ensures !LearnBound(Confirm(AuthorityWrite(s), id, digest))
  {
    var a := AuthorityWrite(s);
    assert a.hasProposal == false;
    assert Confirm(a, id, digest) == a;
    assert LearnBound(a) == LearnBound(s);
  }

  lemma ConfirmedEnvelopeConserved(s: ConsentState, id: nat, digest: nat)
    requires !LearnBound(s)
    ensures LearnBound(Confirm(s, id, digest)) ==> Confirm(s, id, digest).bindingDigest == digest
  {
  }

  lemma PositiveReachabilityConsent()
    ensures LearnBound(Confirm(Preview(Fresh(), 7, 42), 7, 42))
    ensures Confirm(Preview(Fresh(), 7, 42), 7, 42).bindingDigest == 42
  {
  }

  // ============================================================ OBLIGATION 2
  // Receiving seam: the capability actually handed to the backend must equal the
  // confirmed envelope; prepare is not start; revocation / authority change
  // after approval and before or during prepare prevents a start; the final
  // synchronous predicate requires current binding + actual prepared match; no
  // fallback on failure; one start per bound entry; each later entry is guarded
  // on its own; refusal with a prepared resource follows cleanup with no start.

  datatype Receiver = Receiver(
    learnAdmission: bool,
    bindingGeneration: nat,
    bindingDigest: nat,
    confirmedDigest: nat,
    liveGeneration: nat,
    liveConsent: bool,
    ownerLive: bool,
    capabilityDigest: nat,          // independently observed at the receiver
    capabilityNonexpanding: bool,   // exact, or a justified non-expanding refinement
    backendAvailable: bool,
    prepared: bool,
    preparedMatchesHanded: bool,    // prepared authority equals the capability handed in
    finalConsentLive: bool,         // live consent at the FINAL synchronous boundary
    finalGeneration: nat
  )

  predicate PrePrepareOk(r: Receiver) {
    r.learnAdmission && r.ownerLive && r.liveConsent &&
    r.liveGeneration == r.bindingGeneration &&
    r.confirmedDigest == r.bindingDigest &&
    r.capabilityDigest == r.bindingDigest &&
    r.capabilityNonexpanding &&
    r.backendAvailable
  }

  predicate FinalStartOk(r: Receiver) {
    r.ownerLive && r.finalConsentLive &&
    r.finalGeneration == r.bindingGeneration &&
    r.prepared && r.preparedMatchesHanded &&
    r.capabilityDigest == r.bindingDigest &&
    r.confirmedDigest == r.bindingDigest &&
    r.capabilityNonexpanding
  }

  function LearnStarts(r: Receiver): bool {
    r.learnAdmission && PrePrepareOk(r) && FinalStartOk(r)
  }

  // Ordinary (non-Learn) admissions are NOT governed by the Learn guard.
  function Starts(r: Receiver): bool {
    if r.learnAdmission then LearnStarts(r) else true
  }

  function StartCount(r: Receiver): nat {
    if Starts(r) then 1 else 0
  }

  function CleanupRequired(r: Receiver): bool {
    r.learnAdmission && r.prepared && !LearnStarts(r)
  }

  lemma LearnStartImpliesLearnAdmission(r: Receiver)
    ensures LearnStarts(r) ==> r.learnAdmission
  {
  }

  lemma StartRequiresExactReceivingCapability(r: Receiver)
    ensures LearnStarts(r) ==> r.capabilityDigest == r.bindingDigest
    ensures LearnStarts(r) ==> r.bindingDigest == r.confirmedDigest
  {
  }

  lemma ReceivingCapabilityNonexpansionRequired(r: Receiver)
    ensures LearnStarts(r) ==> r.capabilityNonexpanding
  {
  }

  lemma PrepareIsNotStart(r: Receiver)
    ensures r.learnAdmission && !FinalStartOk(r) ==> !LearnStarts(r)
  {
  }

  lemma PrePrepareGuardRequired(r: Receiver)
    ensures r.learnAdmission && !PrePrepareOk(r) ==> !LearnStarts(r)
  {
  }

  lemma RevocationDuringPreparePreventsStart(r: Receiver)
    requires r.learnAdmission
    requires !r.finalConsentLive || r.finalGeneration != r.bindingGeneration
    ensures !LearnStarts(r)
    ensures !Starts(r)
  {
  }

  lemma PreparedDriftDuringPreparePreventsStart(r: Receiver)
    requires r.learnAdmission && !r.preparedMatchesHanded
    ensures !LearnStarts(r)
  {
  }

  lemma UnavailableBackendOrFailedPrepareNeverStarts(r: Receiver)
    requires r.learnAdmission && (!r.backendAvailable || !r.prepared)
    ensures !LearnStarts(r)
  {
  }

  lemma RefusalImpliesNoStart(r: Receiver)
    ensures r.learnAdmission && !LearnStarts(r) ==> !Starts(r)
  {
  }

  lemma CleanupOnRefusalWithPreparedResource(r: Receiver)
    requires r.learnAdmission && r.prepared && !LearnStarts(r)
    ensures CleanupRequired(r)
    ensures !Starts(r)
  {
  }

  lemma AtMostOneStartPerEntry(r: Receiver)
    ensures StartCount(r) <= 1
  {
  }

  lemma EntriesIndependentlyGuarded(r1: Receiver, r2: Receiver)
    requires r2.learnAdmission && !LearnStarts(r2)
    ensures StartCount(r1) + StartCount(r2) == StartCount(r1)
  {
  }

  lemma OrdinaryPathUnaffected(r: Receiver)
    requires !r.learnAdmission
    ensures Starts(r)
  {
  }

  function HappyReceiver(): Receiver {
    Receiver(true, 0, 42, 42, 0, true, true, 42, true, true, true, true, true, 0)
  }

  lemma PositiveReachabilityReceiving()
    ensures LearnStarts(HappyReceiver())
    ensures Starts(HappyReceiver())
    ensures StartCount(HappyReceiver()) == 1
  {
  }

  // ============================================================ OBLIGATION 3
  // A Learn admission inherits the C1 protected constraints: a protected or
  // ordinary-allow disposition never becomes a Learn admission, and every Learn
  // admission still requires the C1 environment/binding/evidence predicates.

  lemma LearnAdmissionInheritsProtections(f: Facts)
    ensures Selector(f) == Protected ==> Selector(f) != LearnAdmitted
    ensures Selector(f) == OrdinaryAllow ==> Selector(f) != LearnAdmitted
    ensures Selector(f) == LearnAdmitted ==> Environment(f) && Binding(f) && EvidenceReady(f)
  {
  }

}
