// ACT-CLINEMM-HAA-04-03-C7-C2 — ARCHIVE SCOPE QUALIFICATION EXECUTABLE PURE MODEL
//
// PRODUCTION CORRESPONDENCE:
//   joinPreparationDispatchBindings / joinCacheEvidence
//     (apps/vscode/src/sdk/automatic-incident-export-sources.ts)
//   buildCacheEvidence / dispatchBinding counts
//     (apps/vscode/src/sdk/cache-economics-export.ts)
//
// THE SEAM THIS MODELS: the RETAINED preparation row is selected by the
// incident's OWN session AND task (joinCacheEvidence), while the TDP projection
// the archive join reads is the session's AUTHORITATIVE scope (the binding
// resolver's current task/epoch, which may be a DIFFERENT task). The join must
// therefore compare the certified key's session AND task AND preparation
// identity EXACTLY.
//
// This file INCLUDES the verified C7-C1 model (and through it C7, C6-C1 and the
// HAA-04-03 E3 kernel) and reuses `TaskFact`, `EpochFact`, `PendingFound`,
// `BindingFactsEx`, `TaskEligible`, `EpochComparable` and `EpochEstablishedEqual`
// UNCHANGED. It adds ONLY the archive join:
//   X1  exact established session/task/preparation equality (mismatch dominates,
//       an unavailable required identity never joins)
//   X2  eligible candidate CARDINALITY: zero → unjoined, one → joined,
//       many → ambiguous; ineligible candidates cannot change the population
//   X3  attribution conservation: non-joined carries no attempt/usage; a joined
//       population comes from that candidate alone; known zero vs unknown usage
//   X4  composition with the C7-C1 exact task condition; the join is
//       observational (E2 / TDP authority unchanged); an unavailable usage
//       producer is NOT an identity fact
//   X5  EPOCH LIMIT: no epoch continuity from scope agreement alone; no
//       provider-wire or cost inference
//
// EXPLICIT AUTHORITY ASSUMPTIONS (opaque producer facts):
//   - `IdentityFact` / `EpochFact` are OPAQUE observations supplied by the
//     actual producers. `==` on the id is the declared namespace equality of the
//     producers; the model does NOT prove that two producer strings denote the
//     same real-world entity, nor anything about scheduling or the wire.
//   - The retained row carries NO epoch fact: the preparation-side epoch stays
//     `EpochAbsent` in every modelled combination (never modelled as known).
//   - The candidate population of a projection is SINGLE-SCOPE (one task/epoch),
//     so a same-projection foreign candidate is structurally unreachable; the
//     model still classifies one if supplied, and shows it ineligible.
//
// No assume, axiom, {:verify false}, bodyless obligation, extern or expect.

include "haa0403c7c1.exact-submission-scope.dfy"

// ---------------------------------------------------------------------------
// The identity FACTS of the archive join.
// ---------------------------------------------------------------------------

datatype IdentityFact =
  | IdentityAbsent
  | IdentityEstablished(id: string)

// X1 — an EXACT, positively established equality. An absent fact on EITHER
// side is not an equality and can never contribute a positive association.
function IdentityEqual(a: IdentityFact, b: IdentityFact): bool {
  match a
  case IdentityAbsent => false
  case IdentityEstablished(x) =>
    (match b
     case IdentityAbsent => false
     case IdentityEstablished(y) => x == y)
}

// A KNOWN mismatch: both sides positively established a DIFFERENT identity.
function IdentityKnownMismatch(a: IdentityFact, b: IdentityFact): bool {
  match a
  case IdentityAbsent => false
  case IdentityEstablished(x) =>
    (match b
     case IdentityAbsent => false
     case IdentityEstablished(y) => x != y)
}

// UNKNOWN: at least one side established no identity at all.
function IdentityUnestablished(a: IdentityFact, b: IdentityFact): bool {
  match a
  case IdentityAbsent => true
  case IdentityEstablished(_) => b.IdentityAbsent?
}

// The incident's OWN established identity (joinCacheEvidence). Both dimensions
// are required: an incident with an unavailable identity establishes nothing.
datatype IncidentIdentity = IncidentIdentity(
  session: IdentityFact,
  task: IdentityFact
)

// ONE retained preparation row, already selected by the incident's session AND
// task. `submitted` is the E3 outcome: the join is OBSERVATIONAL and never
// reads or changes it.
datatype RetainedRow = RetainedRow(
  session: IdentityFact,
  task: IdentityFact,
  preparationRequestId: IdentityFact,
  submitted: bool
)

// ONE certified logical invocation key of the TDP projection.
datatype CertifiedKey = CertifiedKey(
  session: IdentityFact,
  task: IdentityFact,
  preparationRequestId: IdentityFact,
  observationEpoch: EpochFact
)

// A usage observation that is KNOWN (possibly ZERO) or UNKNOWN. Unknown is
// NEVER converted to zero.
datatype UsageFact =
  | UsageKnown(value: nat)
  | UsageUnknown

datatype Attempt = Attempt(attemptId: string, usage: UsageFact)

datatype Candidate = Candidate(key: CertifiedKey, attempts: seq<Attempt>)

datatype AttemptBinding = AttemptBinding(attemptId: string, usage: UsageFact)

datatype ArchiveBinding =
  | Unjoined
  | Ambiguous
  | Joined(attempts: seq<AttemptBinding>)

// ---------------------------------------------------------------------------
// X1 — the EXACT eligible-candidate condition of the archive join.
// ---------------------------------------------------------------------------

function Eligible(incident: IncidentIdentity, row: RetainedRow, c: Candidate): bool {
  IdentityEqual(incident.session, row.session) &&
  IdentityEqual(incident.task, row.task) &&
  IdentityEqual(incident.session, c.key.session) &&
  IdentityEqual(incident.task, c.key.task) &&
  IdentityEqual(row.preparationRequestId, c.key.preparationRequestId)
}

// The ELIGIBLE candidate population of the projection (order preserving).
function EligibleSeq(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>): seq<Candidate> {
  if |candidates| == 0 then []
  else
    var rest := EligibleSeq(incident, row, candidates[..|candidates| - 1]);
    var last := candidates[|candidates| - 1];
    if Eligible(incident, row, last) then rest + [last] else rest
}

// The attempt bindings of ONE candidate, conserving each attempt's id and its
// KNOWN/UNKNOWN usage classification verbatim.
function AttemptBindings(attempts: seq<Attempt>): seq<AttemptBinding> {
  if |attempts| == 0 then []
  else [AttemptBinding(attempts[0].attemptId, attempts[0].usage)] + AttemptBindings(attempts[1..])
}

// X2 — the CARDINALITY decision: zero eligible → unjoined, exactly one →
// joined with THAT candidate's attempts, more than one → ambiguous.
function DecideFromEligible(eligible: seq<Candidate>): ArchiveBinding {
  if |eligible| == 0 then Unjoined
  else if |eligible| == 1 then Joined(AttemptBindings(eligible[0].attempts))
  else Ambiguous
}

function Decide(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>): ArchiveBinding {
  DecideFromEligible(EligibleSeq(incident, row, candidates))
}

function AttemptsOf(b: ArchiveBinding): seq<AttemptBinding> {
  match b
  case Unjoined => []
  case Ambiguous => []
  case Joined(attempts) => attempts
}

function KnownCount(bs: seq<AttemptBinding>): nat {
  if |bs| == 0 then 0
  else KnownCount(bs[1..]) + (if bs[0].usage.UsageKnown? then 1 else 0)
}

function UnknownCount(bs: seq<AttemptBinding>): nat {
  if |bs| == 0 then 0
  else UnknownCount(bs[1..]) + (if bs[0].usage.UsageUnknown? then 1 else 0)
}

// ---------------------------------------------------------------------------
// X1 — EXACT SCOPE proofs.
// ---------------------------------------------------------------------------

lemma Lemma_X1_EligibleImpliesExactScope(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  ensures Eligible(incident, row, c) ==>
    (IdentityEqual(incident.session, row.session) &&
     IdentityEqual(incident.task, row.task) &&
     IdentityEqual(incident.session, c.key.session) &&
     IdentityEqual(incident.task, c.key.task) &&
     IdentityEqual(row.preparationRequestId, c.key.preparationRequestId))
{
}

// A KNOWN task mismatch dominates even when session and preparation agree.
lemma Lemma_X1_KnownTaskMismatchDominates(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  requires IdentityKnownMismatch(row.task, c.key.task)
  ensures !Eligible(incident, row, c)
{
}

// An UNKNOWN (absent) required identity never yields a positive association.
lemma Lemma_X1_UnknownIdentityNeverJoins(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  requires IdentityUnestablished(incident.session, row.session) ||
           IdentityUnestablished(incident.task, row.task) ||
           IdentityUnestablished(incident.session, c.key.session) ||
           IdentityUnestablished(incident.task, c.key.task) ||
           IdentityUnestablished(row.preparationRequestId, c.key.preparationRequestId)
  ensures !Eligible(incident, row, c)
{
}

// The preparation identity alone (with an equal session) never establishes a
// join: a task-unknown candidate is ineligible even when preparation agrees.
lemma Lemma_X1_PreparationOnlyIsNeverEnough(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  requires IdentityEqual(row.preparationRequestId, c.key.preparationRequestId)
  requires IdentityEqual(incident.session, c.key.session)
  requires c.key.task.IdentityAbsent?
  ensures !Eligible(incident, row, c)
{
}

// ---------------------------------------------------------------------------
// X2 — ELIGIBLE CARDINALITY proofs.
// ---------------------------------------------------------------------------

// Soundness: every member of the eligible population IS eligible.
lemma Lemma_X2_EligibleSeqMemberIsEligible(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>, i: nat)
  requires 0 <= i < |EligibleSeq(incident, row, candidates)|
  ensures Eligible(incident, row, EligibleSeq(incident, row, candidates)[i])
  decreases |candidates|
{
  if |candidates| == 0 {
  } else {
    var last := candidates[|candidates| - 1];
    var prefix := candidates[..|candidates| - 1];
    var rest := EligibleSeq(incident, row, prefix);
    if Eligible(incident, row, last) {
      if i < |rest| {
        Lemma_X2_EligibleSeqMemberIsEligible(incident, row, prefix, i);
      }
    } else {
      Lemma_X2_EligibleSeqMemberIsEligible(incident, row, prefix, i);
    }
  }
}

// Completeness: every eligible candidate IS a member of the population.
lemma Lemma_X2_EligibleCandidateIsMember(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>, c: Candidate)
  requires c in candidates
  requires Eligible(incident, row, c)
  ensures c in EligibleSeq(incident, row, candidates)
  decreases |candidates|
{
  if |candidates| == 0 {
  } else {
    var last := candidates[|candidates| - 1];
    var prefix := candidates[..|candidates| - 1];
    if c == last {
    } else {
      Lemma_X2_EligibleCandidateIsMember(incident, row, prefix, c);
    }
  }
}

// ZERO eligible → UNJOINED.
lemma Lemma_X2_ZeroEligibleIsUnjoined(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  requires |EligibleSeq(incident, row, candidates)| == 0
  ensures Decide(incident, row, candidates) == Unjoined
{
}

// EXACTLY ONE eligible → JOINED with THAT candidate's attempt bindings.
lemma Lemma_X2_OneEligibleIsJoined(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  requires |EligibleSeq(incident, row, candidates)| == 1
  ensures Decide(incident, row, candidates) ==
    Joined(AttemptBindings(EligibleSeq(incident, row, candidates)[0].attempts))
{
}

// MORE THAN ONE eligible → AMBIGUOUS, never a heuristic pick.
lemma Lemma_X2_ManyEligibleIsAmbiguous(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  requires |EligibleSeq(incident, row, candidates)| > 1
  ensures Decide(incident, row, candidates) == Ambiguous
{
}

// An INELIGIBLE candidate cannot create or change the eligible population.
lemma Lemma_X2_IneligibleCandidateDoesNotChangePopulation(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>, c: Candidate)
  requires !Eligible(incident, row, c)
  ensures EligibleSeq(incident, row, candidates + [c]) == EligibleSeq(incident, row, candidates)
  ensures Decide(incident, row, candidates + [c]) == Decide(incident, row, candidates)
{
  var all := candidates + [c];
  assert all[..|all| - 1] == candidates;
  assert all[|all| - 1] == c;
}

// Positive NON-VACUITY: the joined branch is inhabited.
function SameTaskCandidate(): Candidate {
  Candidate(
    CertifiedKey(IdentityEstablished("session-1"), IdentityEstablished("task-A"),
      IdentityEstablished("prep-1"), EpochObserved(1)),
    [Attempt("attempt-1", UsageKnown(0))])
}

function TaskARow(): RetainedRow {
  RetainedRow(IdentityEstablished("session-1"), IdentityEstablished("task-A"),
    IdentityEstablished("prep-1"), true)
}

function TaskAIncident(): IncidentIdentity {
  IncidentIdentity(IdentityEstablished("session-1"), IdentityEstablished("task-A"))
}

lemma Lemma_X2_PositiveNonvacuity()
  ensures |EligibleSeq(TaskAIncident(), TaskARow(), [SameTaskCandidate()])| == 1
  ensures Decide(TaskAIncident(), TaskARow(), [SameTaskCandidate()]) ==
    Joined([AttemptBinding("attempt-1", UsageKnown(0))])
{
}

// A DUPLICATE (two eligible candidates of the same scope) classifies AMBIGUOUS.
lemma Lemma_X2_DuplicateCandidateIsAmbiguous()
  ensures Decide(TaskAIncident(), TaskARow(), [SameTaskCandidate(), SameTaskCandidate()]) == Ambiguous
{
}

// A DISTINCT certified RETRY of the same logical invocation is ONE candidate
// with more than one attempt: BOTH attempts are conserved.
lemma Lemma_X2_RetryAttemptsConserve()
  ensures AttemptBindings(
      [Attempt("attempt-1", UsageKnown(0)), Attempt("attempt-2", UsageUnknown)]) ==
    [AttemptBinding("attempt-1", UsageKnown(0)), AttemptBinding("attempt-2", UsageUnknown)]
{
}

// ---------------------------------------------------------------------------
// X3 — ATTRIBUTION CONSERVATION proofs.
// ---------------------------------------------------------------------------

lemma Lemma_X3_NonJoinedCarriesNoAttempts(b: ArchiveBinding)
  requires !b.Joined?
  ensures AttemptsOf(b) == []
{
}

lemma Lemma_X3_JoinedDerivesFromThatCandidateAlone(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  requires Decide(incident, row, candidates).Joined?
  ensures AttemptsOf(Decide(incident, row, candidates)) ==
    AttemptBindings(EligibleSeq(incident, row, candidates)[0].attempts)
{
  assert |EligibleSeq(incident, row, candidates)| == 1;
}

// A KNOWN ZERO usage is conserved as known; an UNKNOWN usage is never converted
// to zero.
lemma Lemma_X3_KnownZeroConservedAndUnknownNotZero()
  ensures AttemptBindings([Attempt("a", UsageKnown(0))]) == [AttemptBinding("a", UsageKnown(0))]
  ensures AttemptBindings([Attempt("a", UsageUnknown)]) == [AttemptBinding("a", UsageUnknown)]
  ensures KnownCount([AttemptBinding("a", UsageKnown(0))]) == 1
  ensures UnknownCount([AttemptBinding("a", UsageKnown(0))]) == 0
  ensures KnownCount([AttemptBinding("a", UsageUnknown)]) == 0
  ensures UnknownCount([AttemptBinding("a", UsageUnknown)]) == 1
{
}

lemma Lemma_X3_KnownPlusUnknownConservesPopulation(bs: seq<AttemptBinding>)
  ensures KnownCount(bs) + UnknownCount(bs) == |bs|
  decreases |bs|
{
  if |bs| == 0 {
  } else {
    Lemma_X3_KnownPlusUnknownConservesPopulation(bs[1..]);
  }
}

// The retained row's E3 flag is NOT read by the join: the eligibility predicate
// never mentions it.
lemma Lemma_X3_EligibleIndependentOfE2Flag(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  ensures Eligible(incident, row, c) ==
    Eligible(incident, RetainedRow(row.session, row.task, row.preparationRequestId, !row.submitted), c)
{
}

// … hence the eligible population is identical.
lemma Lemma_X3_EligibleSeqIndependentOfE2Flag(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  ensures EligibleSeq(incident, row, candidates) ==
    EligibleSeq(incident, RetainedRow(row.session, row.task, row.preparationRequestId, !row.submitted), candidates)
  decreases |candidates|
{
  if |candidates| > 0 {
    var prefix := candidates[..|candidates| - 1];
    Lemma_X3_EligibleSeqIndependentOfE2Flag(incident, row, prefix);
    Lemma_X3_EligibleIndependentOfE2Flag(incident, row, candidates[|candidates| - 1]);
  }
}

// The retained row's E3 flag is NOT read by the join: the decision is identical
// for a submitted and an unsubmitted row of the same scope.
lemma Lemma_X3_JoinIndependentOfE2Flag(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  ensures Decide(incident, row, candidates) ==
    Decide(incident, RetainedRow(row.session, row.task, row.preparationRequestId, !row.submitted), candidates)
{
  Lemma_X3_EligibleSeqIndependentOfE2Flag(incident, row, candidates);
}

// ---------------------------------------------------------------------------
// X4 — RUNTIME/EXPORT COMPOSITION with the C7-C1 exact task condition.
// ---------------------------------------------------------------------------

// The identity fact as the C7-C1 task fact (same established/absent shape).
function ToTaskFact(x: IdentityFact): TaskFact {
  match x
  case IdentityAbsent => TaskAbsent
  case IdentityEstablished(id) => TaskEstablished(id)
}

// The C7-C1 binding facts of ONE submitted certified invocation against the
// pending retained row: the task facts are the ARCHIVE'S OWN observed facts.
function ArchiveTaskFacts(row: RetainedRow, c: Candidate): BindingFactsEx {
  BindingFactsEx(
    true, true, true, PendingFound,
    ToTaskFact(c.key.task), ToTaskFact(row.task),
    EpochAbsent, EpochAbsent,
    false, false, false, false)
}

// An invocation REFUSED by the C7-C1 exact task condition (a foreign task, an
// unknown task, or a conflicting fact) can NEVER be an eligible archive
// candidate: the archive join is at least as strict as the runtime guard.
lemma Lemma_X4_RefusedByC7C1IsNeverEligible(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  requires !TaskEligible(ArchiveTaskFacts(row, c))
  ensures !Eligible(incident, row, c)
{
}

// The same statement in the OTHER direction: an eligible archive candidate
// satisfies the C7-C1 exact task condition for its own observed task facts.
lemma Lemma_X4_EligibleImpliesC7C1TaskEligible(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  requires Eligible(incident, row, c)
  ensures TaskEligible(ArchiveTaskFacts(row, c))
{
}

// A foreign task-B invocation with the SAME session and preparation identity is
// refused by BOTH authorities.
lemma Lemma_X4_ForeignTaskSameSessionPreparationIsRefused()
  ensures !TaskEligible(ArchiveTaskFacts(
    TaskARow(),
    Candidate(
      CertifiedKey(IdentityEstablished("session-1"), IdentityEstablished("task-B"),
        IdentityEstablished("prep-1"), EpochObserved(1)),
      [Attempt("attempt-1", UsageKnown(0))])))
  ensures Decide(
    TaskAIncident(), TaskARow(),
    [Candidate(
      CertifiedKey(IdentityEstablished("session-1"), IdentityEstablished("task-B"),
        IdentityEstablished("prep-1"), EpochObserved(1)),
      [Attempt("attempt-1", UsageKnown(0))])]) == Unjoined
{
}

// The join is OBSERVATIONAL: the decision is independent of the E2/E3 row flag
// (already shown in X3) and of the C7-C1 lineage authority. The independent TDP
// certification is not modified: its key is read, never rewritten.
lemma Lemma_X4_DecideReadsTheKeyOnly(incident: IncidentIdentity, row: RetainedRow, c: Candidate)
  ensures Eligible(incident, row, c) ==
    Eligible(incident, row, Candidate(CertifiedKey(c.key.session, c.key.task,
      c.key.preparationRequestId, c.key.observationEpoch), []))
{
}

// An UNAVAILABLE usage producer is NOT an identity fact: it does not appear in
// the eligibility predicate or the decision at all. Both archive producer
// branches therefore reach the SAME eligibility decision.
function DecideProducerBranch(branchPresent: bool, incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>): ArchiveBinding {
  if branchPresent then Decide(incident, row, candidates) else Decide(incident, row, candidates)
}

lemma Lemma_X4_UsageProducerPresenceIsNotAnIdentityFact(incident: IncidentIdentity, row: RetainedRow, candidates: seq<Candidate>)
  ensures DecideProducerBranch(true, incident, row, candidates) ==
    DecideProducerBranch(false, incident, row, candidates)
  ensures DecideProducerBranch(true, incident, row, candidates) == Decide(incident, row, candidates)
{
}

// ---------------------------------------------------------------------------
// X5 — EPOCH LIMIT.
//
// The retained row carries NO epoch fact: the preparation-side epoch stays
// `EpochAbsent` in every modelled combination. A task/session/preparation
// agreement therefore never derives epoch continuity, and the model makes no
// provider-wire or cost inference at all.
// ---------------------------------------------------------------------------

lemma Lemma_X5_NoEpochContinuityFromScopeAgreement(c: Candidate)
  ensures !EpochComparable(c.key.observationEpoch, EpochAbsent)
  ensures !EpochEstablishedEqual(c.key.observationEpoch, EpochAbsent)
{
  match c.key.observationEpoch
  case EpochAbsent => {}
  case EpochObserved(_) => {}
}

// The epoch fact NEVER influences the archive join: the decision is identical
// for any observation epoch of the certified key.
lemma Lemma_X5_DecisionIndependentOfEpoch(incident: IncidentIdentity, row: RetainedRow, c: Candidate, e: EpochFact)
  ensures Eligible(incident, row, c) ==
    Eligible(incident, row, Candidate(CertifiedKey(c.key.session, c.key.task,
      c.key.preparationRequestId, e), c.attempts))
{
}

// A task-exact archive association is NOT a provider-wire or cache-hit claim:
// the model has no wire, cache-hit or cost fact, so no such inference exists.
lemma Lemma_X5_TaskExactAssociationIsNotAWireClaim()
  ensures Decide(TaskAIncident(), TaskARow(), [SameTaskCandidate()]) ==
    Joined([AttemptBinding("attempt-1", UsageKnown(0))])
{
}
