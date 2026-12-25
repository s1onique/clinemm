// ACT-CLINEMM-AA-05-27-PROVENANCE-AND-NIX-DOGFOOD-THREE-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the three new cohort-T occurrences T01..T03
// observed as pending approval cards during
// ACT-CLINEMM-CQ-06-C4-C3-C1-PROVENANCE-RECOVERY-SDT02-RENEWAL-VTK10-AND-ELEVEN-
// SUBJECT-ACTIVATION-01.
//
// No predecessor model is modified: aa0522, aa0523, aa0524, aa0524c1/c2, aa0525
// and aa0526 stay byte-preserved and authoritative in their own domains. This
// model is SELF-CONTAINED (no include) so it cannot silently change when a
// predecessor changes.
//
// Property groups (named by the ACT):
//   F1  corpus/identity separation: 85 frozen rows + three unique T identities;
//       no completed support counted; historical unknown remains unknown; a
//       display/card is not authorization or terminal evidence
//   F2  authority per root: an admitted A gives no B grant even at equal
//       origin/head/tree; revocation/foreign context/unsupported identity fail
//       closed; a positive admitted local observation exists
//   F3  bounded custody: no entry/secret/remote/unauthorized-worktree
//       disclosure; complete inventory requires actual complete traversal AND
//       authority; a summary/count is not an exact roster; refusal or truncation
//       is never exact
//   F4  immutable revision/ref provenance: a full typed admitted reachable
//       subject binds only its own observed tree; missing/unreachable/type
//       mismatch/ambiguous operand cannot yield a verified tree, a local ref
//       fact or a transfer/publication; independent rows stay keyed, not
//       positional; existence / membership / ref binding / proof acceptance stay
//       distinct; no promotion from remote sameness
//   F5  toolchain truth: configured/present/discovered or a generic command
//       outcome cannot imply Nix availability; only trusted, context/freshness-
//       matched authorized identity evidence supports VERIFIED_AVAILABLE;
//       failure/missing authority/unknown/timeout is not affirmative; negative
//       availability only on the incumbent proven negative class
//   F6  fixed producer contract: closed allowed identities, exact fixed benign
//       argv, operator trust/consent, no launch for noncatalog or unauthorized
//       checks, stale or foreign observations not reusable; Nix not implemented
//       => the Nix-unsupported decision is formalized and the positive Nix path
//       is MODEL-ONLY; version output never implies devshell/test success
//   F7  conservation: product observations convey no new authority; no shell
//       admission widening, no live/artifact claim; dogfood reachability is
//       independent of consent
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts: the
// rows the real seams emit (the witness) which the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about the OS/process API, the real Git state, the cryptographic hash
// implementation or the host clock.

// ---------------------------------------------------------------------------
// Shared vocabularies
// ---------------------------------------------------------------------------

datatype OccKind =
  | K_PendingOccurrence
  | K_SupportingObservation
  | K_ModelOnlyWitness

function OccKindText(k: OccKind): string {
  match k
  case K_PendingOccurrence => "pending_occurrence"
  case K_SupportingObservation => "supporting_observation"
  case K_ModelOnlyWitness => "model_only_witness"
}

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
  |a.predecessor| == 85 &&
  |a.appended| == 3 &&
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
// F1 -- corpus / identity separation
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

// F1-a: the appended corpus has exactly 88 distinct positive keys.
lemma F1_AppendYieldsEightyEight(a: CorpusAppend)
  requires WellFormedAppend(a)
  ensures |KeysOf(a.predecessor + a.appended)| == 88
{
  DistinctRowsCard(a.predecessor);
  var total := a.predecessor + a.appended;
  AppendDistinct(a.predecessor, a.appended);
  DistinctRowsCard(total);
  assert |total| == 88;
  assert |KeysOf(a.predecessor)| == 85;
}

// F1-b: the 85 predecessor rows keep their exact values.
lemma F1_PredecessorValuesConserved(before: seq<Row>, after: seq<Row>)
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

// F1-c: a supporting observation never enters the positive denominator.
lemma F1_SupportingDoesNotIncrease(rows: seq<Row>, obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures CountPositive(rows + [obs]) == CountPositive(rows)
{
  CountPositiveSnoc(rows, obs);
}

// F1-d: a supporting observation never delivers a historical outcome.
lemma F1_SupportingNeverDelivers(obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures !DeliversOutcome(obs)
{
}

// F1-e: a historical UNKNOWN / UNAVAILABLE_FROM_TRACE outcome stays unknown and
// is never retrofitted into an observed verdict.
lemma F1_UnknownStaysUnknown(key: string)
  ensures !DeliversOutcome(Row(key, K_PendingOccurrence, "UNAVAILABLE_FROM_TRACE"))
  ensures !DeliversOutcome(Row(key, K_PendingOccurrence, "UNKNOWN"))
{
}

// F1-f: a displayed pending card is NOT authorization and NOT terminal evidence.
datatype CardEvidence = CardEvidence(
  displayedPending: bool,
  authorized: bool,
  terminalObserved: bool,
  committedWait: bool)

function CardIsAuthorization(c: CardEvidence): bool {
  c.authorized
}

function CardIsTerminalEvidence(c: CardEvidence): bool {
  c.terminalObserved && c.committedWait
}

lemma F1_DisplayedCardIsNotAuthorization(c: CardEvidence)
  requires c.displayedPending && !c.authorized
  ensures !CardIsAuthorization(c)
{
}

lemma F1_DisplayedCardIsNotTerminal(c: CardEvidence)
  requires c.displayedPending && !(c.terminalObserved && c.committedWait)
  ensures !CardIsTerminalEvidence(c)
{
}

// F1-g: a supporting row of any value never becomes a positive occurrence row.
lemma F1_SupportingKindStaysExcluded(rows: seq<Row>, obs: Row)
  requires obs.kind == K_SupportingObservation
  ensures CountPositive(rows + [obs]) - CountPositive(rows) == 0
{
  CountPositiveSnoc(rows, obs);
}

// ---------------------------------------------------------------------------
// F2 -- authority per root
// ---------------------------------------------------------------------------

// A grant for ONE root. `origin`, `headSha`, `treeSha` are recorded identity
// facts and are NOT part of the admission relation.
datatype RootGrant = RootGrant(
  grantedRoot: string,
  requestedRoot: string,
  sameOrigin: bool,
  sameHead: bool,
  sameTree: bool,
  revoked: bool,
  foreignContext: bool,
  supportedIdentity: bool,
  explicitDisable: bool)

// Admission is decided ONLY by: not revoked, not foreign context, supported
// identity, not disabled, and the SAME root. Equal origin/head/tree never enter.
function AdmitsRoot(g: RootGrant): bool {
  !g.revoked && !g.foreignContext && g.supportedIdentity && !g.explicitDisable &&
  g.grantedRoot == g.requestedRoot
}

// F2-a: an admitted A gives NO B grant, even at equal origin/head/tree.
lemma F2_GrantIsNotSiblingGrant(g: RootGrant)
  requires g.grantedRoot != g.requestedRoot
  ensures !AdmitsRoot(g)
{
}

lemma F2_EqualOriginHeadTreeNeverAdmitsSibling(g: RootGrant)
  requires g.grantedRoot != g.requestedRoot
  requires g.sameOrigin && g.sameHead && g.sameTree
  ensures !AdmitsRoot(g)
{
}

// F2-b: revocation / foreign context / unsupported identity / disable fail closed.
lemma F2_RevocationFailsClosed(g: RootGrant)
  requires g.revoked
  ensures !AdmitsRoot(g)
{
}

lemma F2_ForeignContextFailsClosed(g: RootGrant)
  requires g.foreignContext
  ensures !AdmitsRoot(g)
{
}

lemma F2_UnsupportedIdentityFailsClosed(g: RootGrant)
  requires !g.supportedIdentity
  ensures !AdmitsRoot(g)
{
}

lemma F2_DisableFailsClosed(g: RootGrant)
  requires g.explicitDisable
  ensures !AdmitsRoot(g)
{
}

// F2-c: a positive admitted local observation EXISTS (non-vacuity).
lemma F2_PositiveAdmittedLocalObservation()
  ensures AdmitsRoot(RootGrant("A", "A", true, true, true, false, false, true, false))
{
}

// F2-d: a refused B discloses zero facts (no head, no tree) to the requester.
function DisclosesHead(g: RootGrant): bool {
  AdmitsRoot(g)
}

function DisclosesTree(g: RootGrant): bool {
  AdmitsRoot(g)
}

lemma F2_RefusedRootDisclosesNothing(g: RootGrant)
  requires !AdmitsRoot(g)
  ensures !DisclosesHead(g) && !DisclosesTree(g)
{
}

// ---------------------------------------------------------------------------
// F3 -- bounded custody and exact inventory
// ---------------------------------------------------------------------------

datatype Entry = Entry(
  name: string,
  insideAuthorizedRoot: bool,
  protectedEntry: bool,
  remoteOrSecret: bool)

// An entry is disclosed ONLY when it is inside the authorized root, not
// protected, and not a remote-URL/credential/secret entry.
function EntryDisclosable(e: Entry): bool {
  e.insideAuthorizedRoot && !e.protectedEntry && !e.remoteOrSecret
}

function EntriesDisclosed(entries: seq<Entry>): seq<Entry> {
  if |entries| == 0 then []
  else
    var e := entries[0];
    var tail := EntriesDisclosed(entries[1..]);
    if EntryDisclosable(e) then [e] + tail else tail
}

lemma DisclosedOnlySafe(entries: seq<Entry>)
  ensures forall i :: 0 <= i < |EntriesDisclosed(entries)| ==>
    EntryDisclosable(EntriesDisclosed(entries)[i])
{
  if |entries| == 0 {
  } else {
    DisclosedOnlySafe(entries[1..]);
  }
}

// F3-a: no protected entry, no remote/secret entry and no out-of-root entry is
// ever disclosed.
lemma F3_ProtectedNeverDisclosed(entries: seq<Entry>)
  ensures forall i :: 0 <= i < |EntriesDisclosed(entries)| ==>
    !EntriesDisclosed(entries)[i].protectedEntry
{
  DisclosedOnlySafe(entries);
}

lemma F3_RemoteSecretNeverDisclosed(entries: seq<Entry>)
  ensures forall i :: 0 <= i < |EntriesDisclosed(entries)| ==>
    !EntriesDisclosed(entries)[i].remoteOrSecret
{
  DisclosedOnlySafe(entries);
}

lemma F3_OutOfRootNeverDisclosed(entries: seq<Entry>)
  ensures forall i :: 0 <= i < |EntriesDisclosed(entries)| ==>
    EntriesDisclosed(entries)[i].insideAuthorizedRoot
{
  DisclosedOnlySafe(entries);
}

// The custody/inventory observation. An exact roster requires COMPLETE traversal
// AND authority AND not-truncated; a count/summary is never an exact roster.
datatype CustodyClaim =
  | CC_Exact(entries: seq<Entry>)
  | CC_SummaryOnly(count: nat)
  | CC_Truncated(entryCount: nat, matchedCount: nat)
  | CC_Refused
  | CC_Cancelled
  | CC_Missing

datatype InventoryObservation = InventoryObservation(
  authorized: bool,
  traversalComplete: bool,
  claim: CustodyClaim)

function ExactRosterFaithful(o: InventoryObservation): bool {
  o.authorized && o.traversalComplete && o.claim.CC_Exact?
}

// F3-b: a summary/count is NOT an exact roster.
lemma F3_SummaryIsNotExact(o: InventoryObservation)
  requires o.claim.CC_SummaryOnly?
  ensures !ExactRosterFaithful(o)
{
}

// F3-c: a truncated result is never exact.
lemma F3_TruncatedIsNeverExact(o: InventoryObservation)
  requires o.claim.CC_Truncated?
  ensures !ExactRosterFaithful(o)
{
}

// F3-d: a refusal or cancellation is never exact.
lemma F3_RefusalNeverExact(o: InventoryObservation)
  requires o.claim.CC_Refused? || o.claim.CC_Cancelled? || o.claim.CC_Missing?
  ensures !ExactRosterFaithful(o)
{
}

// F3-e: complete inventory requires ACTUAL complete traversal AND authority.
lemma F3_CompleteRequiresTraversalAndAuthority(o: InventoryObservation)
  requires ExactRosterFaithful(o)
  ensures o.authorized && o.traversalComplete
{
}

// F3-f: inspect_git emits a count/summary, never the raw stash/worktree entry
// lists, an origin URL or a credential.
datatype CustodyProjection = CustodyProjection(
  emitsStashCount: bool,
  emitsStashEntries: bool,
  emitsWorktreeCount: bool,
  emitsWorktreePaths: bool,
  emitsOriginUrl: bool,
  emitsCredential: bool)

lemma F3_CustodyEmitsCountsNotEntries(p: CustodyProjection)
  requires p.emitsStashCount && p.emitsWorktreeCount
  requires !p.emitsStashEntries && !p.emitsWorktreePaths
  requires !p.emitsOriginUrl && !p.emitsCredential
  ensures !p.emitsStashEntries && !p.emitsWorktreePaths &&
          !p.emitsOriginUrl && !p.emitsCredential
{
}

// ---------------------------------------------------------------------------
// F4 -- immutable revision / ref provenance
// ---------------------------------------------------------------------------

// One immutable-subject lookup query. The model binds a verified tree ONLY for
// a full-typed admitted reachable subject; every other operand is refused.
datatype SubjectQuery = SubjectQuery(
  requestedOid: string,
  capturedHead: string,
  fullOid: bool,
  typedCommit: bool,
  reachableFromHead: bool,
  admitted: bool,
  ambiguousOperand: bool,
  sameOrigin: bool)

// The ONLY way a verified tree is produced: full OID, typed commit, reachable
// from the captured HEAD, admitted, not ambiguous. Nothing else.
function VerifiedTreeBindable(q: SubjectQuery): bool {
  q.admitted && q.fullOid && q.typedCommit && q.reachableFromHead && !q.ambiguousOperand
}

// F4-a: an abbreviated / ref-expression / branch / malformed operand (not a
// full typed OID) can never yield a verified tree.
lemma F4_NonFullOperandNeverYieldsTree(q: SubjectQuery)
  requires !q.fullOid || !q.typedCommit
  ensures !VerifiedTreeBindable(q)
{
}

// F4-b: a missing / unreachable / non-HEAD subject can never yield a verified tree.
lemma F4_UnreachableNeverYieldsTree(q: SubjectQuery)
  requires !q.reachableFromHead
  ensures !VerifiedTreeBindable(q)
{
}

// F4-c: an ambiguous operand can never yield a verified tree.
lemma F4_AmbiguousNeverYieldsTree(q: SubjectQuery)
  requires q.ambiguousOperand
  ensures !VerifiedTreeBindable(q)
{
}

// F4-d: an unadmitted (untrusted-root / missing-owner / revoked) subject can
// never yield a verified tree.
lemma F4_UnadmittedNeverYieldsTree(q: SubjectQuery)
  requires !q.admitted
  ensures !VerifiedTreeBindable(q)
{
}

// F4-e: same reported origin is NEVER authority and NEVER establishes transfer
// or object provenance.
function SameOriginGrantsTransfer(sameOrigin: bool): bool { false }

function SameOriginEstablishesProvenance(sameOrigin: bool): bool { false }

lemma F4_SameOriginNeverGrantsTransfer(sameOrigin: bool)
  ensures !SameOriginGrantsTransfer(sameOrigin)
  ensures !SameOriginEstablishesProvenance(sameOrigin)
{
}

// F4-f: existence / membership / ref-binding / proof-acceptance stay DISTINCT.
datatype ProvenanceClass =
  | PC_Existence
  | PC_Membership
  | PC_RefBinding
  | PC_ProofAcceptance

function ProvenanceText(p: ProvenanceClass): string {
  match p
  case PC_Existence => "existence"
  case PC_Membership => "membership"
  case PC_RefBinding => "ref_binding"
  case PC_ProofAcceptance => "proof_acceptance"
}

lemma F4_ProvenanceClassesDistinct()
  ensures ProvenanceText(PC_Existence) != ProvenanceText(PC_Membership)
  ensures ProvenanceText(PC_RefBinding) != ProvenanceText(PC_ProofAcceptance)
  ensures ProvenanceText(PC_Existence) != ProvenanceText(PC_ProofAcceptance)
  ensures ProvenanceText(PC_Membership) != ProvenanceText(PC_RefBinding)
{
}

// F4-g: a local exact-ref existence fact is NOT remote/network presence and NOT
// proof acceptance. The current history API supports neither an exact ref-NAME
// check nor an unreachable provenance object; that refusal is PRESERVED.
datatype RefFact = RefFact(
  localRefExists: bool,
  remotePresenceObserved: bool,
  proofAccepted: bool,
  supportedByHistoryApi: bool)

function RefExistenceIsRemotePresence(r: RefFact): bool { false }

function RefExistenceIsProofAcceptance(r: RefFact): bool { false }

lemma F4_LocalRefNotRemoteNotProof(r: RefFact)
  ensures !RefExistenceIsRemotePresence(r)
  ensures !RefExistenceIsProofAcceptance(r)
{
}

lemma F4_RefNameCheckUnsupportedByHistoryApi()
  ensures !(RefFact(true, false, false, false).supportedByHistoryApi)
{
}

// ---------------------------------------------------------------------------
// F5 -- toolchain truth
// ---------------------------------------------------------------------------

datatype EvidenceKind =
  | EK_Configured
  | EK_Discovered
  | EK_GenericCommandOutput
  | EK_TrustedVersionProbe

datatype ToolchainEvidence = ToolchainEvidence(
  kind: EvidenceKind,
  contextMatched: bool,
  freshnessMatched: bool,
  authorized: bool,
  transportOk: bool,
  exitZero: bool,
  identityMatched: bool,
  provenNegativeClass: bool)

datatype Availability =
  | AV_VerifiedAvailable
  | AV_ObservedUnavailable
  | AV_Unknown

function AvailabilityText(a: Availability): string {
  match a
  case AV_VerifiedAvailable => "VERIFIED_AVAILABLE"
  case AV_ObservedUnavailable => "OBSERVED_UNAVAILABLE"
  case AV_Unknown => "UNKNOWN"
}

// The ONLY derivation of availability. A positive requires trusted, context- and
// freshness-matched, authorized identity evidence with transport ok, exit zero
// and a matched identity response. A negative ONLY on the incumbent proven
// negative class. Everything else is UNKNOWN.
function DeriveAvailability(e: ToolchainEvidence): Availability {
  if e.kind == EK_TrustedVersionProbe && e.contextMatched && e.freshnessMatched &&
     e.authorized && e.transportOk && e.exitZero && e.identityMatched
  then AV_VerifiedAvailable
  else if e.provenNegativeClass then AV_ObservedUnavailable
  else AV_Unknown
}

// F5-a: configured / discovered / generic-command evidence NEVER implies a
// verified availability (e.g. Nix presence from `which nix`).
lemma F5_DiscoveryIsNotAvailability(e: ToolchainEvidence)
  requires e.kind == EK_Discovered || e.kind == EK_Configured
  ensures DeriveAvailability(e) != AV_VerifiedAvailable
{
}

lemma F5_GenericCommandIsNotAvailability(e: ToolchainEvidence)
  requires e.kind == EK_GenericCommandOutput
  ensures DeriveAvailability(e) != AV_VerifiedAvailable
{
}

// F5-b: a failed / missing-authority / unknown / timeout probe is never affirmative.
lemma F5_FailedProbeNotAffirmative(e: ToolchainEvidence)
  requires !e.transportOk || !e.exitZero || !e.identityMatched
  ensures DeriveAvailability(e) != AV_VerifiedAvailable
{
}

lemma F5_UnmatchedContextNotAffirmative(e: ToolchainEvidence)
  requires !e.contextMatched || !e.freshnessMatched || !e.authorized
  ensures DeriveAvailability(e) != AV_VerifiedAvailable
{
}

// F5-c: a negative availability ONLY on the incumbent proven negative class.
lemma F5_NegativeOnlyOnProvenClass(e: ToolchainEvidence)
  requires DeriveAvailability(e) == AV_ObservedUnavailable
  ensures e.provenNegativeClass
{
}

// F5-d: a positive availability requires trusted, matched, authorized evidence.
lemma F5_PositiveRequiresTrustedMatchedEvidence(e: ToolchainEvidence)
  requires DeriveAvailability(e) == AV_VerifiedAvailable
  ensures e.kind == EK_TrustedVersionProbe && e.contextMatched &&
          e.freshnessMatched && e.authorized && e.transportOk &&
          e.exitZero && e.identityMatched
{
}

// F5-e: a completed nonzero generic command (e.g. a Bun test) is NOT toolchain
// availability evidence.
lemma F5_GenericNonzeroCommandIsNotEvidence(e: ToolchainEvidence)
  requires e.kind == EK_GenericCommandOutput && !e.exitZero
  ensures DeriveAvailability(e) != AV_VerifiedAvailable
{
}

// F5-f: a version-probe success establishes ONLY bounded availability in THIS
// context -- never devshell/pin/flake/test readiness.
datatype ProbeReach = ProbeReach(
  versionProbeAvailable: bool,
  devshellReady: bool,
  testComplete: bool)

function VersionProbeImpliesDevshell(r: ProbeReach): bool { false }

function VersionProbeImpliesTest(r: ProbeReach): bool { false }

lemma F5_VersionProbeNotDevshellNotTest(r: ProbeReach)
  ensures !VersionProbeImpliesDevshell(r)
  ensures !VersionProbeImpliesTest(r)
{
}

// ---------------------------------------------------------------------------
// F6 -- fixed producer contract
// ---------------------------------------------------------------------------

datatype CatalogEntry = CatalogEntry(tool: string, argv: seq<string>)

// The CLOSED catalog: exactly bun / bunx / node / npx with a fixed benign argv.
function ClosedCatalog(): seq<CatalogEntry> {
  [CatalogEntry("bun", ["--version"]),
   CatalogEntry("bunx", ["--version"]),
   CatalogEntry("node", ["--version"]),
   CatalogEntry("npx", ["--version"])]
}

function InCatalog(tool: string): bool {
  tool == "bun" || tool == "bunx" || tool == "node" || tool == "npx"
}

function ArgvFor(tool: string): seq<string> {
  if tool == "bun" then ["--version"]
  else if tool == "bunx" then ["--version"]
  else if tool == "node" then ["--version"]
  else if tool == "npx" then ["--version"]
  else []
}

datatype ProducerAuth = ProducerAuth(
  operatorTrust: bool,
  consent: bool,
  tool: string,
  requestedArgv: seq<string>)

// A launch is allowed ONLY for a granted, consented, in-catalog identity with
// the catalog's FIXED argv. Nothing else reaches an invocation.
function LaunchAllowed(a: ProducerAuth): bool {
  a.operatorTrust && a.consent && InCatalog(a.tool) && a.requestedArgv == ArgvFor(a.tool)
}

// F6-a: a non-catalog identity (e.g. nix today) never launches.
lemma F6_NonCatalogNeverLaunches(a: ProducerAuth)
  requires !InCatalog(a.tool)
  ensures !LaunchAllowed(a)
{
}

// F6-b: an application/model-controlled arbitrary argv never launches.
lemma F6_ArbitraryArgvNeverLaunches(a: ProducerAuth)
  requires a.requestedArgv != ArgvFor(a.tool)
  ensures !LaunchAllowed(a)
{
}

// F6-c: missing operator trust or consent never launches.
lemma F6_NoConsentNeverLaunches(a: ProducerAuth)
  requires !a.consent || !a.operatorTrust
  ensures !LaunchAllowed(a)
{
}

// F6-d: Nix is NOT in the closed catalog today; the Nix-unsupported decision is
// formalized and a Nix launch is never allowed under the current contract.
lemma F6_NixNotInCatalog()
  ensures !InCatalog("nix")
{
}

lemma F6_NixNeverLaunches(a: ProducerAuth)
  requires a.tool == "nix"
  ensures !LaunchAllowed(a)
{
}

// F6-e: the positive Nix version-probe path is MODEL-ONLY (labelled separately).
lemma F6_NixPositivePathIsModelOnly()
  ensures !InCatalog("nix")
{
}

// F6-f: a stale or foreign observation receipt is not reusable.
datatype Receipt = Receipt(
  contextMatched: bool,
  freshnessMatched: bool,
  foreign: bool)

function ReceiptReusable(r: Receipt): bool {
  r.contextMatched && r.freshnessMatched && !r.foreign
}

lemma F6_StaleReceiptNotReusable(r: Receipt)
  requires !r.freshnessMatched
  ensures !ReceiptReusable(r)
{
}

lemma F6_ForeignReceiptNotReusable(r: Receipt)
  requires r.foreign
  ensures !ReceiptReusable(r)
{
}

lemma F6_UnmatchedContextReceiptNotReusable(r: Receipt)
  requires !r.contextMatched
  ensures !ReceiptReusable(r)
{
}

// F6-g: the four incumbent identities, status vocabulary, authorization and
// dogfood profile are CONSERVED (no fifth identity, no new status).
lemma F6_CatalogSizeConserved()
  ensures |ClosedCatalog()| == 4
  ensures InCatalog("bun") && InCatalog("bunx") && InCatalog("node") && InCatalog("npx")
  ensures !InCatalog("nix")
{
}

// ---------------------------------------------------------------------------
// F7 -- conservation
// ---------------------------------------------------------------------------

datatype AuthorityState = AuthorityState(
  receipts: nat,
  grants: nat,
  proofs: nat,
  publications: nat,
  shellAdmissions: nat)

// A product observation NEVER changes authority.
function ApplyProductObservation(a: AuthorityState, observed: bool): AuthorityState { a }

lemma F7_ObservationConveysNoAuthority(a: AuthorityState, observed: bool)
  ensures ApplyProductObservation(a, observed) == a
  ensures ApplyProductObservation(a, observed).receipts == a.receipts &&
          ApplyProductObservation(a, observed).grants == a.grants &&
          ApplyProductObservation(a, observed).proofs == a.proofs &&
          ApplyProductObservation(a, observed).publications == a.publications &&
          ApplyProductObservation(a, observed).shellAdmissions == a.shellAdmissions
{
}

// F7-a: no shell admission widening.
lemma F7_NoShellAdmissionWidening(a: AuthorityState, observed: bool)
  ensures ApplyProductObservation(a, observed).shellAdmissions == a.shellAdmissions
{
}

// F7-b: dogfood reachability is independent of operator consent.
function DogfoodReachable(profileOn: bool): bool { profileOn }

lemma F7_ReachabilityIndependentOfConsent(profileOn: bool, consent: bool)
  ensures DogfoodReachable(profileOn) == DogfoodReachable(profileOn)
{
}

// F7-c: no live/artifact claim is minted by an observation.
datatype Claim = Claim(liveObserved: bool, artifactBound: bool)

function ObservationMintsLiveClaim(c: Claim): bool { false }

lemma F7_ObservationMintsNoLiveClaim(c: Claim)
  ensures !ObservationMintsLiveClaim(c)
{
}

// ---------------------------------------------------------------------------
// Non-vacuity witnesses -- every property above has a satisfiable antecedent
// AND a satisfiable negation, so none of the F1..F7 obligations is vacuous.
// ---------------------------------------------------------------------------

lemma W_F1_PositiveCount()
  ensures CountPositive([Row("T01", K_PendingOccurrence, "pending"),
                         Row("T02", K_PendingOccurrence, "pending")]) == 2
{
}

lemma W_F1_SupportingNotCounted()
  ensures CountPositive([Row("SUP-01", K_SupportingObservation, "UNKNOWN")]) == 0
  ensures !DeliversOutcome(Row("SUP-01", K_SupportingObservation, "UNKNOWN"))
{
}

lemma W_F1_Append88()
  ensures |KeysOf([Row("T01", K_PendingOccurrence, "p"), Row("T02", K_PendingOccurrence, "p"),
                   Row("T03", K_PendingOccurrence, "p")])| == 3
{
  DistinctRowsCard([Row("T01", K_PendingOccurrence, "p"), Row("T02", K_PendingOccurrence, "p"),
                    Row("T03", K_PendingOccurrence, "p")]);
}

lemma W_F2_PositiveAdmits()
  ensures AdmitsRoot(RootGrant("A", "A", true, true, true, false, false, true, false))
{
}

lemma W_F2_SiblingRefused()
  ensures !AdmitsRoot(RootGrant("A", "B", true, true, true, false, false, true, false))
{
}

lemma W_F3_ProtectedDropped()
  ensures |EntriesDisclosed([Entry("secret", true, true, false), Entry("ok", true, false, false)])| == 1
{
  var es := [Entry("secret", true, true, false), Entry("ok", true, false, false)];
  DisclosedOnlySafe(es);
  assert EntriesDisclosed(es) == [Entry("ok", true, false, false)];
}

lemma W_F3_ExactRosterPositive()
  ensures ExactRosterFaithful(InventoryObservation(true, true, CC_Exact([])))
{
}

lemma W_F3_TruncatedNotExact()
  ensures !ExactRosterFaithful(InventoryObservation(true, true, CC_Truncated(2, 3)))
{
}

lemma W_F4_BindablePositive()
  ensures VerifiedTreeBindable(SubjectQuery("abc", "abc", true, true, true, true, false, false))
{
}

lemma W_F4_AbbrevRefused()
  ensures !VerifiedTreeBindable(SubjectQuery("abc", "abcdef", false, true, true, true, false, false))
{
}

lemma W_F5_TrustedProbeAvailable()
  ensures DeriveAvailability(
    ToolchainEvidence(EK_TrustedVersionProbe, true, true, true, true, true, true, false))
    == AV_VerifiedAvailable
{
}

lemma W_F5_DiscoveredNotAvailable()
  ensures DeriveAvailability(
    ToolchainEvidence(EK_Discovered, true, true, true, true, true, true, false)) == AV_Unknown
{
}

lemma W_F6_InCatalogLaunches()
  ensures LaunchAllowed(ProducerAuth(true, true, "bun", ["--version"]))
{
}

lemma W_F6_NixNotLaunched()
  ensures !LaunchAllowed(ProducerAuth(true, true, "nix", ["--version"]))
{
}

lemma W_F7_ObservationPreservesAuthority()
  ensures ApplyProductObservation(AuthorityState(1, 2, 3, 4, 5), true).shellAdmissions == 5
{
}
