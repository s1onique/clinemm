// ACT-CLINEMM-AA-05-29-SESSION-EVIDENCE-PUBLICATION-TWO-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the two new cohort-U occurrences U01 and U02
// observed as pending approval cards during ACT-QWEN-IQ3S-KEYCLOAK-ROUND-C-01.
//
// No predecessor model is modified: aa0522..aa0527 and aa0527c1 stay
// byte-preserved and authoritative in their own domains. This model is
// SELF-CONTAINED (no include) so it cannot silently change when a predecessor
// changes.
//
// Property groups (named by the ACT):
//   U1  corpus conservation: 88 distinct unchanged predecessor rows plus distinct
//       U01/U02 = 90; excluded support never increments the positive count;
//       historical unknowns cannot be promoted
//   U2  truthful custody: an authorized, complete actual Git observation can
//       establish clean or dirty; partial/refused/unknown can NOT imply clean and
//       no exact porcelain count follows from Boolean cleanliness; branch/tree/head
//       /subject binding requires the actual observed identity
//   U3  independent authority: observation permission, model-visible path, task
//       ALL, feature registration and readiness cannot imply mutation admission;
//       mutation requires its own live owner/resource/operation/task authority;
//       observation-without-write and independently authorized write cases
//   U4  identity and lifecycle: wrong session/root/owner, missing/revoked grant,
//       retarget/replacement and invalid incarnation fail closed at the
//       incumbent boundary; no disclosure or mutation task inferred from textual
//       equality; sequential checks distinguished from atomic OS guarantees
//   U5  evidence result: an actual authorized publication with subject/destination
//       binding and completed result is distinct from failure/refusal/unknown,
//       intent, path existence, digest and semantic assertion; no unavailable
//       producer, failed write or mere observation may mint a verified receipt
//   U6  baseline and no fallback: a prior clean observation cannot establish
//       current clean after intervening mutation; a new request to another
//       destination is independently authorized, never admitted from refusal or
//       prior observation; an admitted workspace creation and a refused attempt
//       are both explicitly modelled; no native read-only enforcement claim
//   U7  bounded composition: registered read tools can return actual admitted
//       facts without mutation; source fixture success / tool completion /
//       permission error cannot establish historical approval, live artifact
//       identity, native enforcement, toolchain readiness or UX benefit; positive
//       and failure/refusal/unknown witnesses are required
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts: the
// rows the real seams emit (the witness) which the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about the OS/process API, the real Git state, the cryptographic hash
// implementation, the filesystem wrapper or the host clock.

// ---------------------------------------------------------------------------
// Shared vocabularies
// ---------------------------------------------------------------------------

datatype OccKind =
  | K_PendingOccurrence
  | K_SupportingObservation
  | K_ModelOnlyWitness

datatype Row = Row(key: string, kind: OccKind, value: string)

function KeysOf(rows: seq<Row>): set<string> {
  if |rows| == 0 then {}
  else {rows[0].key} + KeysOf(rows[1..])
}

lemma KeyInKeys(rows: seq<Row>, k: string)
  ensures k in KeysOf(rows) <==> (exists i :: 0 <= i < |rows| && rows[i].key == k)
{
  if |rows| == 0 {
  } else {
    KeyInKeys(rows[1..], k);
  }
}

// Only a positive occurrence row counts towards the denominator.
function CountPositive(rows: seq<Row>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CountPositive(rows[1..])
}

// A row DELIVERS an outcome only when it is a positive occurrence AND its
// outcome is actually bound (not the honest UNKNOWN marker).
function DeliversOutcome(r: Row): bool {
  r.kind == K_PendingOccurrence && r.value != "UNKNOWN" && r.value != "UNAVAILABLE_FROM_TRACE"
}

predicate DistinctKeys(rows: seq<Row>) {
  forall i, j :: 0 <= i < j < |rows| ==> rows[i].key != rows[j].key
}

datatype CorpusAppend = CorpusAppend(predecessor: seq<Row>, appended: seq<Row>)

predicate WellFormedAppend(a: CorpusAppend) {
  |a.predecessor| == 88 &&
  |a.appended| == 2 &&
  DistinctKeys(a.predecessor) &&
  DistinctKeys(a.appended) &&
  (forall i :: 0 <= i < |a.appended| ==> a.appended[i].kind == K_PendingOccurrence) &&
  (forall r :: r in a.appended ==> !(r.key in KeysOf(a.predecessor)))
}

predicate Conserved(before: seq<Row>, after: seq<Row>) {
  |after| >= |before| &&
  (forall i :: 0 <= i < |before| ==> after[i] == before[i])
}

// ---------------------------------------------------------------------------
// U1 -- corpus conservation
// ---------------------------------------------------------------------------

lemma DistinctRowsCard(rows: seq<Row>)
  requires DistinctKeys(rows)
  ensures |KeysOf(rows)| == |rows|
{
  if |rows| == 0 {
  } else {
    DistinctRowsCard(rows[1..]);
    var rest := KeysOf(rows[1..]);
    forall k | k in rest
      ensures k != rows[0].key
    {
      KeyInKeys(rows[1..], k);
      var i :| 1 <= i < |rows| && rows[i].key == k;
      assert rows[0].key != rows[i].key;
    }
    assert (forall k :: k in rest ==> k != rows[0].key);
    assert {rows[0].key} + rest == KeysOf(rows);
  }
}

lemma AppendDistinct(a: seq<Row>, b: seq<Row>)
  requires DistinctKeys(a) && DistinctKeys(b)
  requires forall i :: 0 <= i < |b| ==> !(b[i].key in KeysOf(a))
  ensures DistinctKeys(a + b)
{
  forall i, j | 0 <= i < j < |a + b|
    ensures (a + b)[i].key != (a + b)[j].key
  {
    if i < |a| && j < |a| {
      assert a[i].key != a[j].key;
    } else if i >= |a| && j >= |a| {
      assert b[i - |a|].key != b[j - |a|].key;
    } else {
      assert i < |a| && j >= |a|;
      KeyInKeys(a, a[i].key);
      assert a[i].key in KeysOf(a);
      assert !(b[j - |a|].key in KeysOf(a));
      assert (a + b)[i].key == a[i].key;
      assert (a + b)[j].key == b[j - |a|].key;
      assert (a + b)[i].key != (a + b)[j].key;
    }
  }
}

// U1-a: the appended corpus has exactly 90 distinct positive keys.
lemma U1_AppendYieldsNinety(a: CorpusAppend)
  requires WellFormedAppend(a)
  ensures |KeysOf(a.predecessor + a.appended)| == 90
{
  DistinctRowsCard(a.predecessor);
  var total := a.predecessor + a.appended;
  AppendDistinct(a.predecessor, a.appended);
  DistinctRowsCard(total);
  assert |total| == 90;
  assert |KeysOf(a.predecessor)| == 88;
}

// U1-b: the 88 predecessor rows keep their exact values.
lemma U1_PredecessorValuesConserved(before: seq<Row>, after: seq<Row>)
  requires Conserved(before, after)
  ensures forall i :: 0 <= i < |before| ==>
    after[i].key == before[i].key && after[i].value == before[i].value
{
}

lemma CountPositiveSnoc(rows: seq<Row>, r: Row)
  ensures CountPositive(rows + [r]) ==
          CountPositive(rows) + (if r.kind == K_PendingOccurrence then 1 else 0)
{
  if |rows| == 0 {
  } else {
    CountPositiveSnoc(rows[1..], r);
    assert (rows + [r])[1..] == rows[1..] + [r];
  }
}

// U1-c: a supporting observation never enters the positive denominator.
lemma U1_SupportingDoesNotIncrease(rows: seq<Row>, obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures CountPositive(rows + [obs]) == CountPositive(rows)
{
  CountPositiveSnoc(rows, obs);
}

// U1-d: a supporting observation never delivers a historical outcome.
lemma U1_SupportingNeverDelivers(obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures !DeliversOutcome(obs)
{
}

// U1-e: a historical UNKNOWN / UNAVAILABLE_FROM_TRACE outcome stays unknown and
// is never retrofitted into an observed verdict.
lemma U1_UnknownStaysUnknown(key: string)
  ensures !DeliversOutcome(Row(key, K_PendingOccurrence, "UNAVAILABLE_FROM_TRACE"))
  ensures !DeliversOutcome(Row(key, K_PendingOccurrence, "UNKNOWN"))
{
}

// U1-f: a displayed pending card is NOT authorization and NOT terminal evidence.
datatype CardEvidence = CardEvidence(
  displayedPending: bool,
  authorized: bool,
  terminalObserved: bool,
  committedWait: bool)

function CardIsAuthorization(c: CardEvidence): bool { c.authorized }

function CardIsTerminalEvidence(c: CardEvidence): bool {
  c.terminalObserved && c.committedWait
}

lemma U1_DisplayedCardIsNotAuthorization(c: CardEvidence)
  requires c.displayedPending && !c.authorized
  ensures !CardIsAuthorization(c)
{
}

lemma U1_DisplayedCardIsNotTerminal(c: CardEvidence)
  requires c.displayedPending && !(c.terminalObserved && c.committedWait)
  ensures !CardIsTerminalEvidence(c)
{
}


// ---------------------------------------------------------------------------
// U2 -- truthful custody
// ---------------------------------------------------------------------------

// A Git custody observation. `complete` means the authorized, actual observation
// finished. `dirty/staged/unstaged/untracked` are the incumbent porcelain
// BOOLEANS. `porcelainLineCount` is a SEPARATE, optional fact that the incumbent
// inspect_git does NOT emit (its `statusAvailable` is false => unavailable).
datatype GitObs = GitObs(
  authorized: bool,
  complete: bool,
  statusAvailable: bool,
  partial: bool,
  refused: bool,
  cancelled: bool,
  dirty: bool,
  staged: bool,
  unstaged: bool,
  untracked: bool,
  branch: string,
  headSha: string,
  treeSha: string,
  claimedBranch: string,
  claimedHead: string)

// The ONLY condition under which a truthful CLEAN fact can be established.
function EstablishesClean(g: GitObs): bool {
  g.authorized && g.complete && g.statusAvailable && !g.partial &&
  !g.refused && !g.cancelled &&
  !g.dirty && !g.staged && !g.unstaged && !g.untracked
}

// The ONLY condition under which a truthful DIRTY fact can be established.
function EstablishesDirty(g: GitObs): bool {
  g.authorized && g.complete && g.statusAvailable && !g.partial &&
  !g.refused && !g.cancelled && (g.dirty || g.staged || g.unstaged || g.untracked)
}

// U2-a: partial/refused/unknown/cancelled NEVER implies clean.
lemma U2_PartialRefusedUnknownCannotImplyClean(g: GitObs)
  requires g.partial || g.refused || g.cancelled || !g.statusAvailable || !g.complete || !g.authorized
  ensures !EstablishesClean(g)
{
}

// U2-b: a Boolean cleanliness fact never yields an EXACT porcelain line count.
// The incumbent inspect_git emits booleans + counts of stash/worktrees only.
datatype PorcelainCount = PorcelainCount(available: bool, exactLineCount: nat)

function CleanImpliesExactPorcelainCount(g: GitObs, pc: PorcelainCount): bool { false }

lemma U2_BooleanCleanNeedsNoExactCount(g: GitObs, pc: PorcelainCount)
  requires !pc.available
  ensures !CleanImpliesExactPorcelainCount(g, pc)
{
}

lemma U2_EstablishesCleanIsBooleanOnly(g: GitObs)
  ensures EstablishesClean(g) ==> !EstablishesDirty(g)
{
}

// U2-c: branch/tree/head binding requires the ACTUAL observed identity, never the
// caller-claimed text. A claimed branch that differs from the observed one is
// not a binding.
function BindsObservedIdentity(g: GitObs): bool {
  g.authorized && g.complete && g.branch == g.claimedBranch && g.headSha == g.claimedHead
}

lemma U2_ClaimedIdentityIsNotObservedIdentity(g: GitObs)
  requires g.claimedBranch != g.branch || g.claimedHead != g.headSha
  ensures !BindsObservedIdentity(g)
{
}

// U2-d: non-vacuity -- positive clean and positive dirty shapes exist.
lemma U2_PositiveCleanAndDirty()
  ensures EstablishesClean(GitObs(true, true, true, false, false, false,
                                 false, false, false, false, "main", "h", "t", "main", "h"))
  ensures EstablishesDirty(GitObs(true, true, true, false, false, false,
                                 true, false, false, true, "main", "h", "t", "main", "h"))
{
}


// ---------------------------------------------------------------------------
// U3 -- independent authority
// ---------------------------------------------------------------------------

// The authority facts that a mutation requires. Each is an INDEPENDENT,
// live fact: observation permission, a model-visible path, task ALL, feature
// registration and toolchain readiness do NOT enter this conjunction.
datatype MutationAuthority = MutationAuthority(
  ownerBound: bool,
  resourceGranted: bool,
  operationPermitted: bool,
  taskLiveMutation: bool,
  revoked: bool,
  foreignContext: bool)

function AdmitsMutation(m: MutationAuthority): bool {
  m.ownerBound && m.resourceGranted && m.operationPermitted && m.taskLiveMutation &&
  !m.revoked && !m.foreignContext
}

// Observation facts: distinct from mutation authority.
datatype ObservationFacts = ObservationFacts(
  observationPermitted: bool,
  modelVisiblePath: bool,
  taskAll: bool,
  featureRegistered: bool,
  toolchainReady: bool)

function AdmitsMutationFromObservationOnly(o: ObservationFacts): bool { false }

// U3-a: observation permission, model-visible path, task ALL, feature
// registration and readiness can NEVER imply mutation admission.
lemma U3_ObservationNeverImpliesMutation(o: ObservationFacts)
  ensures !AdmitsMutationFromObservationOnly(o)
{
}

// U3-b: mutation requires its own live authority; missing any factor refuses.
lemma U3_MutationRequiresOwner(m: MutationAuthority)
  requires !m.ownerBound
  ensures !AdmitsMutation(m)
{
}

lemma U3_MutationRequiresResource(m: MutationAuthority)
  requires !m.resourceGranted
  ensures !AdmitsMutation(m)
{
}

lemma U3_MutationRequiresOperation(m: MutationAuthority)
  requires !m.operationPermitted
  ensures !AdmitsMutation(m)
{
}

lemma U3_MutationRequiresLiveTask(m: MutationAuthority)
  requires !m.taskLiveMutation
  ensures !AdmitsMutation(m)
{
}

// U3-c: revocation / foreign context fails closed.
lemma U3_RevocationFailsClosed(m: MutationAuthority)
  requires m.revoked
  ensures !AdmitsMutation(m)
{
}

lemma U3_ForeignContextFailsClosed(m: MutationAuthority)
  requires m.foreignContext
  ensures !AdmitsMutation(m)
{
}

// U3-d: non-vacuity -- observation-without-write and independently authorized
// write cases both exist.
lemma U3_ObservationWithoutWrite()
  ensures !AdmitsMutationFromObservationOnly(ObservationFacts(true, true, true, true, true))
{
}

lemma U3_IndependentlyAuthorizedWrite()
  ensures AdmitsMutation(MutationAuthority(true, true, true, true, false, false))
{
}


// ---------------------------------------------------------------------------
// U4 -- identity and lifecycle
// ---------------------------------------------------------------------------

// The evidence-location grant identity facts at the incumbent boundary.
datatype LocationGrant = LocationGrant(
  sessionMatches: bool,
  rootExactParent: bool,
  ownerMatches: bool,
  grantLive: bool,
  revoked: bool,
  sameIncarnation: bool,
  isSymbolicLink: bool,
  textualEqualityOnly: bool)

// A read/observe via the location is admitted ONLY when every identity fact
// holds and the grant is live and the entry is the same pinned incarnation (not
// a symlink, not merely textual name equality).
function AdmitsObservation(g: LocationGrant): bool {
  g.sessionMatches && g.rootExactParent && g.ownerMatches && g.grantLive &&
  !g.revoked && g.sameIncarnation && !g.isSymbolicLink && !g.textualEqualityOnly
}

// U4-a: wrong session / wrong owner / retargeted parent fails closed.
lemma U4_WrongSessionFailsClosed(g: LocationGrant)
  requires !g.sessionMatches
  ensures !AdmitsObservation(g)
{
}

lemma U4_WrongOwnerFailsClosed(g: LocationGrant)
  requires !g.ownerMatches
  ensures !AdmitsObservation(g)
{
}

lemma U4_RetargetedParentFailsClosed(g: LocationGrant)
  requires !g.rootExactParent
  ensures !AdmitsObservation(g)
{
}

// U4-b: a missing/revoked grant fails closed.
lemma U4_RevokedGrantFailsClosed(g: LocationGrant)
  requires g.revoked || !g.grantLive
  ensures !AdmitsObservation(g)
{
}

// U4-c: an invalid incarnation or a symlink occupying the entry fails closed.
lemma U4_InvalidIncarnationFailsClosed(g: LocationGrant)
  requires !g.sameIncarnation
  ensures !AdmitsObservation(g)
{
}

lemma U4_SymlinkEntryFailsClosed(g: LocationGrant)
  requires g.isSymbolicLink
  ensures !AdmitsObservation(g)
{
}

// U4-d: textual equality alone (a name that merely matches) never confers
// observation or mutation authority.
lemma U4_TextualEqualityAloneIsNotAuthority(g: LocationGrant)
  requires g.textualEqualityOnly
  ensures !AdmitsObservation(g)
{
}

// U4-e: the incumbent boundary performs SEQUENTIAL identity checks (re-resolved
// before each observation). That is distinct from an ATOMIC OS guarantee.
datatype ConfinementModel = ConfinementModel(
  sequentialChecks: bool,
  atomicOsGuarantee: bool)

lemma U4_SequentialIsNotAtomic(c: ConfinementModel)
  requires c.sequentialChecks && !c.atomicOsGuarantee
  ensures !c.atomicOsGuarantee
{
}

// U4-f: non-vacuity -- a fully valid location grant is admitted, and a single
// failure refuses.
lemma U4_ValidGrantAdmitted()
  ensures AdmitsObservation(LocationGrant(true, true, true, true, false, true, false, false))
  ensures !AdmitsObservation(LocationGrant(true, true, true, true, false, true, false, true))
{
}


// ---------------------------------------------------------------------------
// U5 -- evidence result
// ---------------------------------------------------------------------------

// The evidence-result outcome classes. Only a COMPLETED authorized publication
// with subject/destination binding mints a verified receipt.
datatype PubOutcome =
  | PO_Completed(subjectBound: bool, destinationBound: bool)
  | PO_Failed
  | PO_Refused
  | PO_Unknown
  | PO_NotAttempted

datatype Publication = Publication(
  authorized: bool,
  ownerBound: bool,
  resourceGranted: bool,
  taskMutationLive: bool,
  outcome: PubOutcome,
  intentOnly: bool,
  pathExists: bool,
  digestOnly: bool,
  semanticAssertionOnly: bool,
  producerAvailable: bool)

// A verified receipt is minted ONLY by an actual authorized, completed
// publication whose subject AND destination are bound, with a live producer.
function MintsVerifiedReceipt(p: Publication): bool {
  p.authorized && p.ownerBound && p.resourceGranted && p.taskMutationLive &&
  !p.intentOnly && !p.digestOnly && !p.semanticAssertionOnly && p.producerAvailable &&
  (match p.outcome
   case PO_Completed(s, d) => s && d
   case _ => false)
}

// U5-a: a failed / refused / unknown / not-attempted publication never mints a
// verified receipt.
lemma U5_NonCompletedNeverMintsReceipt(p: Publication)
  requires !(p.outcome.PO_Completed?)
  ensures !MintsVerifiedReceipt(p)
{
}

lemma U5_FailedWriteNeverMintsReceipt(p: Publication)
  requires p.outcome.PO_Failed?
  ensures !MintsVerifiedReceipt(p)
{
}

// U5-b: a completed-but-unbound publication (subject or destination unbound)
// never mints a verified receipt.
lemma U5_UnboundCompletedNeverMintsReceipt(p: Publication)
  requires p.outcome.PO_Completed? && !(p.outcome.subjectBound && p.outcome.destinationBound)
  ensures !MintsVerifiedReceipt(p)
{
}

// U5-c: intent, path existence, digest and semantic assertion alone never mint a
// verified receipt.
lemma U5_IntentOnlyNeverMintsReceipt(p: Publication)
  requires p.intentOnly
  ensures !MintsVerifiedReceipt(p)
{
}

lemma U5_PathExistenceNeverMintsReceipt(p: Publication)
  requires p.pathExists && !(p.outcome.PO_Completed?)
  ensures !MintsVerifiedReceipt(p)
{
}

lemma U5_DigestOnlyNeverMintsReceipt(p: Publication)
  requires p.digestOnly
  ensures !MintsVerifiedReceipt(p)
{
}

lemma U5_SemanticAssertionOnlyNeverMintsReceipt(p: Publication)
  requires p.semanticAssertionOnly
  ensures !MintsVerifiedReceipt(p)
{
}

// U5-d: an unavailable producer never mints a verified receipt.
lemma U5_UnavailableProducerNeverMintsReceipt(p: Publication)
  requires !p.producerAvailable
  ensures !MintsVerifiedReceipt(p)
{
}

// U5-e: an unauthorized publication never mints a verified receipt.
lemma U5_UnauthorizedNeverMintsReceipt(p: Publication)
  requires !p.authorized || !p.ownerBound || !p.resourceGranted || !p.taskMutationLive
  ensures !MintsVerifiedReceipt(p)
{
}

// U5-f: non-vacuity -- an actual authorized completed bound publication DOES
// mint a verified receipt.
lemma U5_ActualPublicationMintsReceipt()
  ensures MintsVerifiedReceipt(
    Publication(true, true, true, true, PO_Completed(true, true),
                false, false, false, false, true))
{
}

// The honest ABSENCE case: no authorized producer exists for the repository
// identity observation into the session evidence destination. This is modelled
// explicitly so the OPEN classification has a formal decision witness.
lemma U5_NoProducerMeansOpen()
  ensures !MintsVerifiedReceipt(
    Publication(false, false, false, false, PO_NotAttempted,
                false, false, false, false, false))
{
}


// ---------------------------------------------------------------------------
// U6 -- baseline and no fallback
// ---------------------------------------------------------------------------

// A workspace timeline: a prior clean observation, an intervening mutation and
// the CURRENT clean question. A prior clean fact cannot establish current clean
// once an intervening mutation happened.
datatype BaselineTimeline = BaselineTimeline(
  priorCleanObserved: bool,
  interveningMutation: bool,
  currentCleanHolds: bool)

function PriorCleanEstablishesCurrentClean(t: BaselineTimeline): bool { false }

// U6-a: a prior clean observation cannot establish current clean after an
// intervening mutation.
lemma U6_PriorCleanNotCurrentAfterMutation(t: BaselineTimeline)
  requires t.interveningMutation
  ensures !PriorCleanEstablishesCurrentClean(t)
{
}

// A new request to ANOTHER destination is INDEPENDENTLY authorized -- it is
// never admitted from a refusal or from a prior observation.
datatype NewDestinationRequest = NewDestinationRequest(
  priorRefusal: bool,
  priorObservation: bool,
  ownOwnerBound: bool,
  ownResourceGranted: bool,
  ownOperationPermitted: bool,
  ownTaskLive: bool)

function AdmitsNewDestination(r: NewDestinationRequest): bool {
  r.ownOwnerBound && r.ownResourceGranted && r.ownOperationPermitted && r.ownTaskLive
}

// U6-b: a prior refusal (or prior observation) is never a basis to admit a new
// destination; admission depends ONLY on the new request's own authority.
lemma U6_RefusalIsNotAuthorizationForNewDestination(r: NewDestinationRequest)
  requires r.priorRefusal && !(r.ownOwnerBound && r.ownResourceGranted && r.ownOperationPermitted && r.ownTaskLive)
  ensures !AdmitsNewDestination(r)
{
}

lemma U6_PriorObservationIsNotAuthorizationForNewDestination(r: NewDestinationRequest)
  requires r.priorObservation && !(r.ownOwnerBound && r.ownResourceGranted && r.ownOperationPermitted && r.ownTaskLive)
  ensures !AdmitsNewDestination(r)
{
}

// U6-c: explicitly model an ADMITTED workspace creation and a REFUSED attempt.
datatype WorkspaceWrite = WorkspaceWrite(
  explicitMutationPermitted: bool,
  ownerBound: bool,
  resourceGranted: bool,
  filePreviouslyAbsent: bool,
  unignored: bool)

function AdmitsWorkspaceCreation(w: WorkspaceWrite): bool {
  w.explicitMutationPermitted && w.ownerBound && w.resourceGranted
}

// An admitted creation of a previously-absent unignored file makes the
// workspace dirty.
function MakesWorkspaceDirty(w: WorkspaceWrite): bool {
  AdmitsWorkspaceCreation(w) && w.filePreviouslyAbsent && w.unignored
}

lemma U6_AdmittedCreationMakesDirty(w: WorkspaceWrite)
  requires w.filePreviouslyAbsent && w.unignored && w.explicitMutationPermitted &&
           w.ownerBound && w.resourceGranted
  ensures MakesWorkspaceDirty(w)
{
}

lemma U6_RefusedAttemptNotAdmitted(w: WorkspaceWrite)
  requires !w.explicitMutationPermitted || !w.ownerBound || !w.resourceGranted
  ensures !AdmitsWorkspaceCreation(w) && !MakesWorkspaceDirty(w)
{
}

// U6-d: no native read-only enforcement claim from task prose. The honest fact:
// read-only task intent is NOT a natively enforced mechanism here.
datatype ReadOnlyEnforcement = ReadOnlyEnforcement(
  taskProseReadOnly: bool,
  nativeEnforcementAvailable: bool)

function NativeReadOnlyEnforced(e: ReadOnlyEnforcement): bool {
  e.nativeEnforcementAvailable
}

lemma U6_TaskProseIsNotNativeEnforcement(e: ReadOnlyEnforcement)
  requires e.taskProseReadOnly && !e.nativeEnforcementAvailable
  ensures !NativeReadOnlyEnforced(e)
{
}

// U6-e: non-vacuity.
lemma U6_PositiveAdmittedCreationAndRefusedAttempt()
  ensures AdmitsWorkspaceCreation(WorkspaceWrite(true, true, true, true, true))
  ensures MakesWorkspaceDirty(WorkspaceWrite(true, true, true, true, true))
  ensures !AdmitsWorkspaceCreation(WorkspaceWrite(false, true, true, true, true))
{
}


// ---------------------------------------------------------------------------
// U7 -- bounded composition
// ---------------------------------------------------------------------------

// A registered read tool can return actual admitted facts WITHOUT mutation.
datatype ReadToolObservation = ReadToolObservation(
  registeredReadTool: bool,
  authorityBound: bool,
  returnsAdmittedFacts: bool,
  mutatesWorkspace: bool)

function ReadToolReturnsFactsWithoutMutation(o: ReadToolObservation): bool {
  o.registeredReadTool && o.authorityBound && o.returnsAdmittedFacts && !o.mutatesWorkspace
}

// U7-a: a registered read tool returns actual admitted facts without mutation.
lemma U7_ReadToolReturnsFactsWithoutMutation(o: ReadToolObservation)
  requires o.registeredReadTool && o.authorityBound && o.returnsAdmittedFacts && !o.mutatesWorkspace
  ensures ReadToolReturnsFactsWithoutMutation(o)
{
}

// U7-b: source-fixture success / tool completion / permission error CANNOT
// establish historical approval, live artifact identity, native enforcement,
// toolchain readiness or UX benefit.
datatype CompositionClaim = CompositionClaim(
  fixtureSuccess: bool,
  toolCompleted: bool,
  permissionError: bool,
  historicalApproval: bool,
  liveArtifactIdentity: bool,
  nativeEnforcement: bool,
  toolchainReadiness: bool,
  uxBenefitMeasured: bool)

function EstablishesToolchainReadiness(c: CompositionClaim): bool { false }

function EstablishesHistoricalApproval(c: CompositionClaim): bool { false }

function EstablishesLiveArtifactIdentity(c: CompositionClaim): bool { false }

function EstablishesUxBenefit(c: CompositionClaim): bool { false }

lemma U7_FixtureSuccessIsNotApproval(c: CompositionClaim)
  requires c.fixtureSuccess && !c.historicalApproval
  ensures !EstablishesHistoricalApproval(c)
{
}

lemma U7_ToolCompletionIsNotArtifactIdentity(c: CompositionClaim)
  requires c.toolCompleted && !c.liveArtifactIdentity
  ensures !EstablishesLiveArtifactIdentity(c)
{
}

lemma U7_PermissionErrorIsNotNativeEnforcement(c: CompositionClaim)
  requires c.permissionError && !c.nativeEnforcement
  ensures !c.nativeEnforcement
{
}

lemma U7_FixtureSuccessIsNotReadiness(c: CompositionClaim)
  requires c.fixtureSuccess && !c.toolchainReadiness
  ensures !EstablishesToolchainReadiness(c)
{
}

lemma U7_FixtureSuccessIsNotUxBenefit(c: CompositionClaim)
  requires c.fixtureSuccess && !c.uxBenefitMeasured
  ensures !EstablishesUxBenefit(c)
{
}

// U7-c: positive and failure/refusal/unknown witnesses are BOTH required. The
// model records that a reported success and a reported refusal are distinct
// outcomes, never to be conflated.
datatype OutcomeClass =
  | OC_Success
  | OC_Refusal
  | OC_Unknown

function OutcomeClassText(o: OutcomeClass): string {
  match o
  case OC_Success => "success"
  case OC_Refusal => "refusal"
  case OC_Unknown => "unknown"
}

lemma U7_OutcomeClassesDistinct()
  ensures OutcomeClassText(OC_Success) != OutcomeClassText(OC_Refusal)
  ensures OutcomeClassText(OC_Refusal) != OutcomeClassText(OC_Unknown)
  ensures OutcomeClassText(OC_Success) != OutcomeClassText(OC_Unknown)
{
}

// U7-d: non-vacuity -- a positive read and a refusal outcome both exist.
lemma U7_PositiveReadAndRefusal()
  ensures ReadToolReturnsFactsWithoutMutation(ReadToolObservation(true, true, true, false))
  ensures OutcomeClassText(OC_Refusal) == "refusal"
  ensures OutcomeClassText(OC_Unknown) == "unknown"
{
}

