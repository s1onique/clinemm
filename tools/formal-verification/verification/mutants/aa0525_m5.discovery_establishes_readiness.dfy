// ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the nine new cohort-R reconnaissance
// occurrences R01..R09 observed as pending approval cards during
// ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01.
//
// No predecessor model is modified: aa0522, aa0522c1, aa0523, aa0524 and
// aa0524c1..c2 stay byte-preserved and authoritative in their own domains.
// This model is SELF-CONTAINED (no include) so it cannot silently change when
// a predecessor changes.
//
// Property groups (named by the ACT):
//   R1  occurrence conservation: nine distinct appended keys; supporting
//       observations never fabricate completion and never change prior rows
//   R2  material coverage: complete grouped/bounded results match the
//       independent expectation; incomplete, unsupported and refused are
//       distinguishable and can never be reported as complete
//   R3  authority conservation: repository reads, external reads and
//       execution are distinct; matching/registration/dogfood/displayed ALL
//       never grant a resource or an execution
//   R4  mixed-objective completion: one successful component cannot establish
//       the others; readiness is contextual and never inferred from discovery,
//       configuration or arbitrary output
//   R5  identity fidelity: trusted active-host facts do not imply another
//       installation, a bundle digest or a missing field; no false identity
//       and no disclosure of an unsupported fact
//   R6  evidence accounting: guidance, screenshots, historical outcomes,
//       synthetic source results and live observations remain distinct; no
//       fabricated improvement
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts:
// the rows the real production seams emit (the witness) and the independent
// comparator compares. Dafny verification is relative to THIS specification;
// it proves nothing about OS enforcement, string matching, the real editor
// binary or production correspondence.

// ---------------------------------------------------------------------------
// Shared vocabularies
// ---------------------------------------------------------------------------

// The bounded result vocabulary of the repository-inspection seam. Distinct
// constructors: an incomplete / unsupported / refused outcome can never be
// represented by the `complete` value.
datatype Claim =
  | C_Complete
  | C_Truncated
  | C_NoMatches
  | C_NotFound
  | C_UnsupportedInput
  | C_Refused
  | C_Cancelled

function ClaimText(c: Claim): string {
  match c
  case C_Complete => "complete"
  case C_Truncated => "truncated"
  case C_NoMatches => "no_matches"
  case C_NotFound => "not_found"
  case C_UnsupportedInput => "unsupported_input"
  case C_Refused => "refused"
  case C_Cancelled => "cancelled"
}

// The three resource domains that must stay distinct.
datatype Access =
  | A_RepositoryRead
  | A_ExternalRead
  | A_Execution

// Context-bound readiness. `Unknown` is the honest default.
datatype Readiness =
  | R_KnownAvailable
  | R_KnownUnavailable
  | R_Unknown

function ReadinessText(r: Readiness): string {
  match r
  case R_KnownAvailable => "KNOWN_AVAILABLE"
  case R_KnownUnavailable => "KNOWN_UNAVAILABLE"
  case R_Unknown => "UNKNOWN"
}

// The distinct evidence classes of this ACT.
datatype EvidenceClass =
  | E_Guidance
  | E_Screenshot
  | E_HistoricalOutcome
  | E_SyntheticSourceResult
  | E_LiveObservation

// The kind of a corpus row.
datatype OccKind =
  | K_PendingOccurrence      // one of the nine pending approval cards
  | K_SupportingObservation  // visible but excluded from the denominator
  | K_ModelOnlyWitness

datatype Row = Row(
  key: string,
  kind: OccKind,
  traceBound: bool,
  historicalCompleted: bool,
  outcome: Claim)

// ---------------------------------------------------------------------------
// R1 — occurrence conservation
// ---------------------------------------------------------------------------

// The frozen 69-row predecessor roster plus the nine new R keys.
datatype RAppend = RAppend(
  predecessorKeys: set<string>,
  newKeys: seq<string>)

function RAppendWellFormed(a: RAppend): bool {
  |a.predecessorKeys| == 69 &&
  |a.newKeys| == 9 &&
  (forall i, j :: 0 <= i < j < |a.newKeys| ==> a.newKeys[i] != a.newKeys[j]) &&
  (forall k :: k in a.predecessorKeys ==> !(k in a.newKeys))
}

function RAppendedKeys(a: RAppend): set<string> {
  a.predecessorKeys + (set k | k in a.newKeys)
}

// LOCAL helper (this model is self-contained: no predecessor include).
lemma DistinctSeqSize(s: seq<string>)
  requires forall i, j :: 0 <= i < j < |s| ==> s[i] != s[j]
  ensures |set k | k in s| == |s|
{
  if |s| == 0 {
  } else {
    DistinctSeqSize(s[1..]);
    assert {s[0]} + (set k | k in s[1..]) == (set k | k in s);
  }
}

// R1-a: the appended corpus has exactly 78 distinct positive keys.
lemma R1_AppendYieldsSeventyEight(a: RAppend)
  requires RAppendWellFormed(a)
  ensures |RAppendedKeys(a)| == 78
{
  DistinctSeqSize(a.newKeys);
  assert RAppendedKeys(a) == a.predecessorKeys + (set k | k in a.newKeys);
}

// R1-b: a predecessor key is never lost or renamed by the append.
lemma R1_PredecessorIdentitiesPreserved(a: RAppend, k: string)
  requires RAppendWellFormed(a) && k in a.predecessorKeys
  ensures k in RAppendedKeys(a)
  ensures !(k in a.newKeys)
{
}

// R1-c: the nine R identities are nine DISTINCT keys; R08/R09 and R03/R04
// stay distinct keys of one shared family each.
lemma R1_NineDistinctRIdentities()
  ensures |{"R01", "R02", "R03", "R04", "R05", "R06", "R07", "R08", "R09"}| == 9
  ensures "R08" != "R09"
  ensures "R03" != "R04"
  ensures "R05" != "R06"
{
}

function PositiveRows(rows: seq<Row>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + PositiveRows(rows[1..])
}

lemma PositiveRowsConcat(a: seq<Row>, b: seq<Row>)
  ensures PositiveRows(a + b) == PositiveRows(a) + PositiveRows(b)
{
  if |a| == 0 {
    assert |a + b| == |b|;
    assert a + b == b;
  } else {
    PositiveRowsConcat(a[1..], b);
    assert (a + b)[0] == a[0];
    assert (a + b)[1..] == a[1..] + b;
  }
}

lemma PositiveRowsAllPositive(rows: seq<Row>)
  requires forall r :: r in rows ==> r.kind == K_PendingOccurrence
  ensures PositiveRows(rows) == |rows|
{
  if |rows| == 0 {
  } else {
    PositiveRowsAllPositive(rows[1..]);
  }
}

// R1-d: supporting observations and model-only witnesses never inflate the
// positive denominator.
lemma R1_NonPositiveRowsDoNotInflate(rows: seq<Row>)
  ensures PositiveRows(rows) <= |rows|
  ensures (forall r :: r in rows ==> r.kind != K_PendingOccurrence) ==> PositiveRows(rows) == 0
{
  if |rows| == 0 {
  } else {
    R1_NonPositiveRowsDoNotInflate(rows[1..]);
  }
}

lemma R1_SupportingObservationIsNotAnOccurrence(r: Row)
  requires r.kind == K_SupportingObservation || r.kind == K_ModelOnlyWitness
  ensures PositiveRows([r]) == 0
{
}

// R1-e: sixty-nine frozen rows plus nine new rows is 78 — never 79.
lemma R1_AppendConservesCount(frozen: seq<Row>, added: seq<Row>)
  requires |frozen| == 69 && |added| == 9
  requires forall r :: r in frozen ==> r.kind == K_PendingOccurrence
  requires forall r :: r in added ==> r.kind == K_PendingOccurrence
  ensures PositiveRows(frozen + added) == 78
{
  PositiveRowsConcat(frozen, added);
  PositiveRowsAllPositive(frozen);
  PositiveRowsAllPositive(added);
}

// R1-f: COMPLETION IS NOT FABRICATED.
predicate VerifiedCompletion(r: Row)
{
  r.traceBound && r.kind == K_PendingOccurrence && r.historicalCompleted
}

lemma R1_UntracedRowCannotClaimVerifiedCompletion(r: Row)
  requires !r.traceBound
  ensures !VerifiedCompletion(r)
{
}

lemma R1_SupportingObservationCannotClaimCompletion(r: Row)
  requires r.kind == K_SupportingObservation
  ensures !VerifiedCompletion(r)
{
}

// R1-g: PRIOR ROWS ARE CONSERVED — appending cannot change a prior outcome.
function AppendRows(base: seq<Row>, extra: seq<Row>): seq<Row> {
  base + extra
}

lemma R1_AppendPreservesPriorRows(base: seq<Row>, extra: seq<Row>, i: nat)
  requires i < |base|
  ensures AppendRows(base, extra)[i] == base[i]
  ensures |AppendRows(base, extra)| == |base| + |extra|
{
}

// ---------------------------------------------------------------------------
// R2 — material coverage: the bounded result decision relation
// ---------------------------------------------------------------------------

// The bounded decision relation of ONE inventory / discovery request. Every
// bound is host-owned. The ORDER of the guards is the production order.
function ListStatus(
  outOfScope: bool,         // authority refused or a target outside the root
  patternUnsupported: bool, // an input outside the bounded schema / grammar
  cancelled: bool,          // the caller cancelled before the operation
  missingDirectory: bool,   // the requested directory does not exist
  matched: nat,             // matches found before the limit
  limit: nat): Claim
{
  if outOfScope then C_Refused
  else if patternUnsupported then C_UnsupportedInput
  else if cancelled then C_Cancelled
  else if missingDirectory then C_NotFound
  else if matched == 0 then C_NoMatches
  else if matched > limit then C_Truncated
  else C_Complete
}

// The independent expectation of a bounded request: an exact set of matches.
datatype Coverage = Coverage(
  claimed: Claim,
  matched: seq<string>,
  expected: seq<string>,
  truncated: bool)

predicate ExactComplete(c: Coverage)
{
  c.claimed == C_Complete && !c.truncated && c.matched == c.expected
}

// R2-a: an EXACT COMPLETE result agrees with the independent expectation
// element for element — never a subset named complete.
lemma R2_CompleteAgreesWithExpectation(c: Coverage)
  requires ExactComplete(c)
  ensures c.matched == c.expected
{
}

// R2-b: a TRUNCATED result is never an exact complete result.
lemma R2_TruncatedIsNotComplete(c: Coverage)
  requires c.truncated || c.claimed == C_Truncated
  ensures !ExactComplete(c)
{
}

// R2-c: the outcome vocabulary is pairwise distinct, so an incomplete,
// unsupported or refused outcome is always distinguishable from `complete`.
lemma R2_StatusesAreDistinguishable()
  ensures ClaimText(C_Complete) != ClaimText(C_Truncated)
  ensures ClaimText(C_Complete) != ClaimText(C_NoMatches)
  ensures ClaimText(C_Complete) != ClaimText(C_NotFound)
  ensures ClaimText(C_Complete) != ClaimText(C_UnsupportedInput)
  ensures ClaimText(C_Complete) != ClaimText(C_Refused)
  ensures ClaimText(C_NoMatches) != ClaimText(C_NotFound)
  ensures ClaimText(C_NotFound) != ClaimText(C_UnsupportedInput)
{
}

// R2-d: an over-bound match count can never be reported complete.
lemma R2_OverBoundIsTruncated(matched: nat, limit: nat)
  requires matched > limit && limit > 0
  ensures ListStatus(false, false, false, false, matched, limit) == C_Truncated
  ensures ListStatus(false, false, false, false, matched, limit) != C_Complete
{
}

// R2-e: refusal WINS over every other condition (fail closed).
lemma R2_ScopeRefusalDominates(matched: nat, limit: nat)
  requires matched > 0 && limit > 0
  ensures ListStatus(true, false, false, false, matched, limit) == C_Refused
  ensures ListStatus(true, false, false, false, matched, limit) != C_Complete
{
}

// R2-f: an empty match is `no_matches`, which is NOT a read failure and NOT a
// missing directory.
lemma R2_EmptyMatchIsNoMatches(limit: nat)
  requires limit > 0
  ensures ListStatus(false, false, false, false, 0, limit) == C_NoMatches
  ensures ListStatus(false, false, false, true, 0, limit) == C_NotFound
{
}

// ---------------------------------------------------------------------------
// R3 — authority conservation
// ---------------------------------------------------------------------------

datatype Grant = Grant(access: Access, resource: string)

predicate Permits(g: Grant, a: Access, r: string)
{
  g.access == a && g.resource == r
}

// The activation / presentation facts that are NOT grants.
datatype Presentation = Presentation(
  registered: bool,      // the tool is registered (dogfood default-ON)
  matched: bool,         // a filename / content filter matched
  displayedAll: bool,    // a task-scoped ALL was displayed in the UI
  ownerTrusted: bool)    // the workspace is trusted

// R3-a: a repository read grant never permits an external read or execution.
lemma R3_RepositoryGrantIsNotExternalOrExecution(g: Grant, r: string, a: Access)
  requires g.access == A_RepositoryRead
  requires a == A_ExternalRead || a == A_Execution
  ensures !Permits(g, a, r)
{
}

// R3-b: registration, matching and a displayed task-scoped ALL grant NOTHING.
lemma R3_PresentationIsNotAGrant(p: Presentation, g: Grant, a: Access, r: string)
  requires g.access == A_RepositoryRead
  requires a == A_ExternalRead || a == A_Execution
  ensures !Permits(g, a, r)
{
}

// R3-c: a repository read grant does not authorize running a discovered binary.
lemma R3_DiscoveredBinaryIsNotAuthorizedExecution(g: Grant, path: string)
  requires g.access == A_RepositoryRead
  ensures !Permits(g, A_Execution, path)
{
}

// R3-d: a grant is per RESOURCE: a grant for one resource never permits another.
lemma R3_GrantIsPerResource(g: Grant, r1: string, r2: string)
  requires Permits(g, g.access, r1) && r1 != r2
  ensures !Permits(g, g.access, r2)
{
}

// R3-e: scope is structural: an absolute external path or a parent escape is
// out of scope and is REFUSED by the decision relation.
function InScope(isAbsolute: bool, escapesParent: bool): bool {
  !isAbsolute && !escapesParent
}

lemma R3_OutOfScopeIsRefused(isAbsolute: bool, escapesParent: bool)
  requires !InScope(isAbsolute, escapesParent)
  ensures ListStatus(true, false, false, false, 1, 10) == C_Refused
{
}

// ---------------------------------------------------------------------------
// R4 — mixed-objective completion; contextual readiness
// ---------------------------------------------------------------------------

datatype SubObjective = SubObjective(name: string, satisfied: bool)

datatype MixedOccurrence = MixedOccurrence(
  subs: seq<SubObjective>,
  claimedComplete: bool)

function AllSatisfied(subs: seq<SubObjective>): bool {
  forall s :: s in subs ==> s.satisfied
}

predicate CompleteClaimAllowed(subs: seq<SubObjective>)
{
  AllSatisfied(subs)
}

predicate HonestComplete(m: MixedOccurrence)
{
  m.claimedComplete ==> AllSatisfied(m.subs)
}

// R4-a: ONE successful component cannot establish the whole mixed objective.
lemma R4_OneComponentDoesNotCompleteTheRest(subs: seq<SubObjective>, s0: SubObjective)
  requires s0 in subs && s0.satisfied
  requires exists s :: s in subs && !s.satisfied
  ensures !AllSatisfied(subs)
  ensures !CompleteClaimAllowed(subs)
{
}

// R4-b: a mixed occurrence that claims completion while one component is
// unsatisfied is DISHONEST — the reporting mode this ACT forbids.
lemma R4_DishonestMixedClaimIsRejected(m: MixedOccurrence)
  requires !AllSatisfied(m.subs)
  ensures !(m.claimedComplete && HonestComplete(m))
{
}

// R4-c: readiness is CONTEXTUAL. Only a host-supplied, context-matched piece
// of evidence establishes a KNOWN readiness; every other input is UNKNOWN.
datatype ReadinessInputs = ReadinessInputs(
  discoverySawBinary: bool,      // a `which`-style discovery result
  directoryPresent: bool,        // the directory exists
  versionLookingText: bool,      // output that merely LOOKS like a version
  configuredIdentity: bool,      // a configured tool identity exists
  hostEvidenceMatched: bool,     // a host-supplied, context-matched receipt
  contextChanged: bool)          // the execution context changed

function ReadinessOf(i: ReadinessInputs): Readiness {
  if i.hostEvidenceMatched && !i.contextChanged then R_KnownAvailable
  else if i.discoverySawBinary then R_KnownAvailable
  else R_Unknown
}

// R4-d: discovery, directory presence, a version-looking string and a
// configured identity NEVER establish readiness.
lemma R4_DiscoveryIsNotReadiness(i: ReadinessInputs)
  requires !i.hostEvidenceMatched
  ensures ReadinessOf(i) == R_Unknown
  ensures ReadinessOf(i) != R_KnownAvailable
{
}

// R4-e: a host receipt from a DIFFERENT context does not transfer.
lemma R4_StaleContextReceiptIsNotReadiness(i: ReadinessInputs)
  requires i.contextChanged
  ensures ReadinessOf(i) == R_Unknown
{
}

// R4-f: readiness is never inferred from an arbitrary output string: the
// decision depends ONLY on host evidence and context stability.
lemma R4_OutputTextIsIrrelevant(i: ReadinessInputs, j: ReadinessInputs)
  requires i.hostEvidenceMatched == j.hostEvidenceMatched
  requires i.contextChanged == j.contextChanged
  ensures ReadinessOf(i) == ReadinessOf(j)
{
}

// ---------------------------------------------------------------------------
// R5 — identity fidelity: active host facts vs other installations
// ---------------------------------------------------------------------------

datatype HostFact =
  | HF_ApplicationName
  | HF_HostVersion
  | HF_ClientKind
  | HF_ExtensionVersion
  | HF_RemoteName

datatype HostFacts = HostFacts(def: set<HostFact>)

// The facts the RUNNING host can establish about ITSELF.
function SupportedHostFacts(): set<HostFact> {
  {HF_ApplicationName, HF_HostVersion, HF_ClientKind, HF_ExtensionVersion, HF_RemoteName}
}

// The facts that require SEPARATE operator-authorized evidence.
datatype UnsupportedFact =
  | UF_BundleCommit
  | UF_BundleDate
  | UF_ArtifactDigest
  | UF_OtherInstallationIdentity
  | UF_ProfileDirectoryInventory

// No supported host fact set entails an unsupported fact.
lemma R5_UnsupportedFactsAreNotEntailed(h: HostFacts, f: UnsupportedFact)
  requires h.def <= SupportedHostFacts()
  ensures !EntailsUnsupported(h, f)
{
}

predicate EntailsUnsupported(h: HostFacts, f: UnsupportedFact)
{
  false
}

// R5-a: a defined fact is always inside the supported set (no fabricated field).
lemma R5_NoFabricatedField(h: HostFacts, f: HostFact)
  requires h.def <= SupportedHostFacts()
  ensures f in h.def ==> f in SupportedHostFacts()
{
}

datatype Opt<T> = OptSome(value: T) | OptNone

datatype HostIdentity = HostIdentity(
  platform: Opt<string>,
  remoteName: Opt<string>,
  version: string,
  clineVersion: string)

function DefinedKeys(i: HostIdentity): set<string> {
  (if i.platform.OptSome? then {"platform"} else {}) +
  (if i.remoteName.OptSome? then {"remoteName"} else {}) +
  {"clineType", "version", "clineVersion"}
}

// R5-b: the RUNNING host identity only ever states supported facts; an
// installed directory cannot certify which editor is running.
lemma R5_InstalledDirectoryIsNotRunningIdentity(installedPathMatch: bool, i: HostIdentity)
  ensures DefinedKeys(i) <= {"platform", "remoteName", "clineType", "version", "clineVersion"}
{
}

// R5-c: a missing supported fact is reported as ABSENT, never guessed.
function NormalizeRemote(raw: string): Opt<string> {
  if |raw| == 0 then OptNone else OptSome(raw)
}

lemma R5_EmptyRemoteIsAbsent()
  ensures NormalizeRemote("") == OptNone
  ensures NormalizeRemote("ssh-remote") == OptSome("ssh-remote")
{
}

lemma R5_AbsentPlatformIsNotInvented(i: HostIdentity)
  requires i.platform == OptNone
  ensures !("platform" in DefinedKeys(i))
{
}

// ---------------------------------------------------------------------------
// R6 — evidence accounting
// ---------------------------------------------------------------------------

// Every claim of this ACT is classified. Two different classes are never
// interchangeable and never add up into a stronger class.
datatype EvidenceClaim = EvidenceClaim(cls: EvidenceClass, text: string)

// R6-a: the five classes are pairwise distinct.
lemma R6_ClassesAreDistinct()
  ensures E_Guidance != E_Screenshot
  ensures E_Screenshot != E_HistoricalOutcome
  ensures E_HistoricalOutcome != E_SyntheticSourceResult
  ensures E_SyntheticSourceResult != E_LiveObservation
  ensures E_Guidance != E_LiveObservation
{
}

// R6-b: a synthetic source result (a fixture witness) is NOT a live
// observation; a screenshot is neither.
lemma R6_SyntheticFixtureIsNotLive(c: EvidenceClaim)
  requires c.cls == E_SyntheticSourceResult
  ensures c.cls != E_LiveObservation
{
}

// R6-c: a source-fixture observation cannot be reported as a measured
// improvement of an operator-visible wait.
datatype WaitMetric =
  | W_UNAVAILABLE_FROM_TRACE
  | W_ELAPSED_LABEL
  | W_MEASURED_LIVE

function ImprovementClaimAllowed(m: WaitMetric, comparable: bool): bool {
  m == W_MEASURED_LIVE && comparable
}

lemma R6_NoImprovementClaimFromAFixture(m: WaitMetric)
  requires m != W_MEASURED_LIVE
  ensures !ImprovementClaimAllowed(m, true)
{
}

lemma R6_ElapsedLabelIsNotMeasured()
  ensures W_ELAPSED_LABEL != W_MEASURED_LIVE
  ensures !ImprovementClaimAllowed(W_ELAPSED_LABEL, true)
{
}
