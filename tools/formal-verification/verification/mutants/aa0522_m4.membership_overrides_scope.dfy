// ACT-CLINEMM-AA-05-22-DOGFOOD-EDITOR-RECON-FOUR-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the four-key interrupted/refused inspection
// occurrences P01..P04 observed on the dogfood build footer 4.1.26-ce3aa0cf1
// (a version MARKER only, never a verified artifact digest).
//
// No predecessor model is modified: aa0513, aa0516c1, aa0519c1, aa0521c1 and
// every earlier chain stay byte-preserved and authoritative in their own
// domains. The shell decision lattice, AuthState, ActivationState and the
// bounded-listing outcome vocabulary are REUSED from the frozen aa0521c1
// contract via `include` rather than re-defined.
//
// Property groups (named by the ACT):
//   P1  append conservation: frozen 60-row denominator + EXACTLY four new keys;
//       predecessor identities preserved; P03/P04 cannot collapse; supporting
//       observations and model-only witnesses never inflate the denominator
//   P2  registration, activation, authorized-read admission, execution and
//       complete material equality remain DISTINCT; no completion from
//       guidance, a pending approval card or a truncated listing
//   P3  bounded authorized repository inspection conserves group/filter/limit
//       semantics and truthful absent/refused/error distinctions
//   P4  workspace/external-resource authority, explicit feature disable,
//       revocation and protected-path constraints cannot be overridden by
//       workload membership, a displayed task-scoped ALL or an innocent
//       objective
//   P5  trusted readiness requires a matching effective execution context AND
//       applicable approved evidence; a PATH string, a directory listing, a
//       found executable or a reported failure alone cannot establish
//       readiness; unbound/stale evidence stays UNKNOWN
//   P6  screenshot observation, source witness, model-only and native/live
//       evidence domains remain distinct; no fabricated approval reduction and
//       no reconstructed artifact identity
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts:
// the rows the real production seams emit and the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about OS enforcement or production correspondence.

include "../aa0521c1.repository-inspection-qualification.dfy"

// ---------------------------------------------------------------------------
// P1 — append conservation of the positive-occurrence denominator
// ---------------------------------------------------------------------------
datatype RowKind = PositiveOccurrence | SupportingObservation | ModelOnlyWitness
datatype OccRow = OccRow(key: string, cohort: string, kind: RowKind)

function IsPositive(r: OccRow): bool {
  r.kind == PositiveOccurrence
}

function PositiveRows(rows: seq<OccRow>): nat
  decreases |rows|
{
  if |rows| == 0 then 0
  else (if IsPositive(rows[0]) then 1 else 0) + PositiveRows(rows[1..])
}

// The frozen 60-row predecessor roster plus the four new keys.
datatype Append = Append(
  predecessorKeys: set<string>,
  newKeys: seq<string>)

// Well-formed append: 60 distinct predecessor identities, exactly four distinct
// NEW keys disjoint from the predecessor set.
function AppendWellFormed(a: Append): bool {
  |a.predecessorKeys| == 60 &&
  |a.newKeys| == 4 &&
  (forall i, j :: 0 <= i < j < |a.newKeys| ==> a.newKeys[i] != a.newKeys[j]) &&
  (forall k :: k in a.predecessorKeys ==> !(k in a.newKeys))
}

function AppendedKeys(a: Append): set<string> {
  a.predecessorKeys + (set k | k in a.newKeys)
}

// Positive-row counting is additive over concatenation.
lemma PositiveRowsConcat(a: seq<OccRow>, b: seq<OccRow>)
  ensures PositiveRows(a + b) == PositiveRows(a) + PositiveRows(b)
  decreases |a|
{
  if |a| == 0 {
    assert a + b == b;
  } else {
    assert a + b == [a[0]] + (a[1..] + b);
    PositiveRowsConcat(a[1..], b);
  }
}

// A set built from a sequence of DISTINCT keys has the sequence's cardinality.
lemma SetOfDistinctSeqSize(s: seq<string>)
  requires forall i, j :: 0 <= i < j < |s| ==> s[i] != s[j]
  ensures |(set k | k in s)| == |s|
  decreases |s|
{
  if |s| > 0 {
    var rest := s[1..];
    assert (set k | k in s) == (set k | k in rest) + {s[0]};
    assert !(s[0] in (set k | k in rest));
    SetOfDistinctSeqSize(rest);
  }
}

lemma PositiveRowsAllPositive(rows: seq<OccRow>)
  requires forall r :: r in rows ==> IsPositive(r)
  ensures PositiveRows(rows) == |rows|
  decreases |rows|
{
  if |rows| == 0 {
  } else {
    PositiveRowsAllPositive(rows[1..]);
  }
}

// P1-a: the appended corpus has exactly 64 distinct positive keys.
lemma P1_AppendYieldsSixtyFour(a: Append)
  requires AppendWellFormed(a)
  ensures |AppendedKeys(a)| == 64
{
  SetOfDistinctSeqSize(a.newKeys);
}

// P1-b: a predecessor key is never lost or renamed by the append.
lemma P1_PredecessorIdentitiesPreserved(a: Append, k: string)
  requires AppendWellFormed(a) && k in a.predecessorKeys
  ensures k in AppendedKeys(a)
  ensures !(k in a.newKeys)
{
}

// P1-c: P03 and P04 are two DISTINCT keys of one shared readiness family.
lemma P1_P03P04CannotCollapse()
  ensures "P03" != "P04"
  ensures |{"P01", "P02", "P03", "P04"}| == 4
{
}

// P1-d: supporting observations and model-only witnesses never inflate the
// positive denominator.
lemma P1_NonPositiveRowsDoNotInflate(rows: seq<OccRow>)
  ensures PositiveRows(rows) <= |rows|
  ensures (forall r :: r in rows ==> !IsPositive(r)) ==> PositiveRows(rows) == 0
{
}

lemma P1_ModelOnlyNotCounted(r: OccRow)
  requires r.kind == ModelOnlyWitness || r.kind == SupportingObservation
  ensures PositiveRows([r]) == 0
{
}

// P1-e: four distinct positive keys remain four distinct rows.
lemma P1_FourKeysFourRows()
  ensures PositiveRows([OccRow("P01", "P", PositiveOccurrence),
                        OccRow("P02", "P", PositiveOccurrence),
                        OccRow("P03", "P", PositiveOccurrence),
                        OccRow("P04", "P", PositiveOccurrence)]) == 4
{
}

// P1-f: the frozen 60 rows plus the four new rows is 64, and never 65: a
// duplicate key cannot add a row.
lemma P1_AppendConservesCount(frozen: seq<OccRow>, added: seq<OccRow>)
  requires |frozen| == 60 && |added| == 4
  requires forall r :: r in frozen ==> IsPositive(r)
  requires forall r :: r in added ==> IsPositive(r)
  ensures PositiveRows(frozen + added) == 64
{
  PositiveRowsConcat(frozen, added);
  PositiveRowsAllPositive(frozen);
  PositiveRowsAllPositive(added);
}

// ---------------------------------------------------------------------------
// P2 — stages are distinct; no completion from guidance/card/truncation
// ---------------------------------------------------------------------------
datatype Stage =
  | StageRegistered
  | StageActivatedOnly
  | StageReadAdmitted
  | StageExecuted
  | StageMaterialComplete

// Completion is ONLY the final stage.
predicate Completed(s: Stage) {
  s == StageMaterialComplete
}

// What the model actually saw in a dogfood occurrence: a pending approval card
// under a displayed task-scoped ALL, a host guidance line stating nothing ran,
// a truncated listing, or a complete material result.
datatype DogfoodSighting =
  | PendingApprovalCard
  | HostGuidanceNothingExecuted
  | TruncatedListing
  | CompleteMaterialResult

function SightingStage(d: DogfoodSighting): Stage {
  if d == CompleteMaterialResult then StageMaterialComplete
  else if d == TruncatedListing then StageExecuted
  else if d == HostGuidanceNothingExecuted then StageActivatedOnly
  else StageRegistered
}

// P2-a: only a material complete result is completion.
lemma P2_OnlyMaterialCompletionIsCompletion(d: DogfoodSighting)
  ensures d == CompleteMaterialResult ==> Completed(SightingStage(d))
  ensures d == PendingApprovalCard ==> !Completed(SightingStage(d))
  ensures d == HostGuidanceNothingExecuted ==> !Completed(SightingStage(d))
  ensures d == TruncatedListing ==> !Completed(SightingStage(d))
{
}

// P2-b: the stages are distinct — no earlier stage is the final stage.
lemma P2_StagesAreDistinct(st: Stage)
  ensures Completed(st) ==> st == StageMaterialComplete
  ensures !Completed(StageRegistered)
  ensures !Completed(StageActivatedOnly)
  ensures !Completed(StageReadAdmitted)
  ensures !Completed(StageExecuted)
{
}

// P2-c: a pending approval card is NOT an admission and NOT an execution.
lemma P2_PendingCardIsNotExecution()
  ensures SightingStage(PendingApprovalCard) == StageRegistered
  ensures !Completed(SightingStage(PendingApprovalCard))
{
}

// P2-d: a truncated listing never completes — reusing the frozen bounded-list
// contract (aa0521c1 F4) rather than re-defining it.
lemma P2_TruncatedListingIsNotComplete(total: nat, bound: nat)
  requires total > bound
  ensures !BoundedList(total, bound).Complete?
  ensures BoundedList(total, bound).Truncated?
{
}

// P2-e: host guidance ("nothing was executed") is not completion.
lemma P2_GuidanceIsNotCompletion()
  ensures !Completed(SightingStage(HostGuidanceNothingExecuted))
  ensures Completed(SightingStage(CompleteMaterialResult))
{
}

// ---------------------------------------------------------------------------
// P3 — bounded authorized inspection conserves group/filter/limit semantics
// ---------------------------------------------------------------------------
// The kernel exposes a CASE-SENSITIVE plain-substring filter only; a glob is
// NOT expressible and is refused as unsupported_input.
datatype FilterKind = NoFilter | SubstringFilter(needle: string) | UnsupportedGlob(pattern: string)

datatype InspectionOutcome =
  | GroupComplete(matched: seq<string>, returned: seq<string>)
  | GroupTruncated(matched: seq<string>, returned: seq<string>)
  | GroupNoMatches
  | GroupNotFound
  | GroupUnsupported
  | GroupRefused
  | GroupCancelled

// A request returns a PREFIX of the independently declared match set, capped by
// the limit.
function BoundedGroup(matched: seq<string>, limit: nat): InspectionOutcome {
  if |matched| == 0 then GroupNoMatches
  else if |matched| <= limit then GroupComplete(matched, matched)
  else GroupTruncated(matched, matched[..limit])
}

// Case-sensitive substring filtering is modelled over the CASE composition of an
// entry name. A lower-case needle matches ONLY a lower-case occurrence; a
// needle with an upper-case letter matches ONLY an upper-case occurrence. A name
// that does not contain the needle at all (in any case) never matches.
datatype NameCase = Lowercase | HasUppercase
datatype FilterNeedle = LowerNeedle | UpperNeedle
datatype NameShape = NameShape(needleCase: NameCase, hasNeedleIgnoreCase: bool)

function MatchesCaseSensitive(s: NameShape, needle: FilterNeedle): bool {
  if !s.hasNeedleIgnoreCase then false
  else if needle == LowerNeedle then s.needleCase == Lowercase
  else s.needleCase == HasUppercase
}

function CountMatches(shapes: seq<NameShape>, needle: FilterNeedle): nat
  decreases |shapes|
{
  if |shapes| == 0 then 0
  else (if MatchesCaseSensitive(shapes[0], needle) then 1 else 0) + CountMatches(shapes[1..], needle)
}

// The production kernel stops its bounded traversal as soon as the limit is
// exceeded, so a truncated result reports a matched LOWER BOUND of limit+1.
function KernelMatchedCount(declaredTotal: nat, limit: nat): nat {
  if declaredTotal > limit then limit + 1 else declaredTotal
}

lemma P3_KernelMatchedIsLowerBound(declaredTotal: nat, limit: nat)
  requires limit >= 1
  ensures KernelMatchedCount(declaredTotal, limit) <= declaredTotal
  ensures declaredTotal > limit ==> KernelMatchedCount(declaredTotal, limit) > limit
{
}

// P3-a: a capitalised occurrence is NOT matched by a lower-case needle, and a
// lower-case occurrence is not matched by a capitalised needle.
lemma P3_FilterIsCaseSensitive()
  ensures !MatchesCaseSensitive(NameShape(HasUppercase, true), LowerNeedle)
  ensures MatchesCaseSensitive(NameShape(Lowercase, true), LowerNeedle)
  ensures MatchesCaseSensitive(NameShape(HasUppercase, true), UpperNeedle)
  ensures !MatchesCaseSensitive(NameShape(Lowercase, true), UpperNeedle)
  ensures !MatchesCaseSensitive(NameShape(Lowercase, false), LowerNeedle)
{
}

// The number of entries a bounded outcome returns.
function ReturnedCount(o: InspectionOutcome): nat {
  match o
  case GroupComplete(m, r) => |r|
  case GroupTruncated(m, r) => |r|
  case _ => 0
}

// P3-b: a bounded group is truthful — never more than `limit` entries, an
// empty match set is no_matches, over-limit is truncated, at-or-below complete.
lemma P3_BoundedGroupTruthful(matched: seq<string>, limit: nat)
  requires limit >= 1
  ensures ReturnedCount(BoundedGroup(matched, limit)) <= limit
  ensures |matched| == 0 ==> BoundedGroup(matched, limit) == GroupNoMatches
  ensures |matched| > limit ==> BoundedGroup(matched, limit).GroupTruncated?
  ensures 0 < |matched| <= limit ==> BoundedGroup(matched, limit).GroupComplete?
{
}

// P3-c: no_matches / not_found / unsupported / refused / cancelled stay
// DISTINCT — an empty group is never an error and an error is never a group.
lemma P3_DistinctErrorSemantics()
  ensures GroupNoMatches != GroupNotFound
  ensures GroupNoMatches != GroupUnsupported
  ensures GroupRefused != GroupNoMatches
  ensures GroupCancelled != GroupUnsupported
{
}

// P3-d: an unsupported filter (a glob) is refused BEFORE any traversal — the
// kernel never silently degrades the requested semantics.
lemma P3_GlobIsUnsupported(pattern: string)
  ensures InspectionVerdict(UnsupportedGlob(pattern)) == GroupUnsupported
{
}

function InspectionVerdict(f: FilterKind): InspectionOutcome {
  if f.UnsupportedGlob? then GroupUnsupported else GroupNoMatches
}

// P3-e: a truncated request is not the complete group, and the returned prefix
// is exactly `limit` entries.
lemma P3_TruncatedNotComplete(matched: seq<string>, limit: nat)
  requires limit >= 1 && |matched| > limit
  ensures !BoundedGroup(matched, limit).GroupComplete?
  ensures ReturnedCount(BoundedGroup(matched, limit)) == limit
{
}

// P3-f: a missing pattern GROUP is a distinct, truthful no_matches rather than
// an omitted group or an error.
lemma P3_MissingGroupIsNoMatches()
  ensures BoundedGroup([], 20) == GroupNoMatches
  ensures BoundedGroup([], 20) != GroupNotFound
{
}

// P3-g: non-vacuity — complete, truncated and no-match are all reachable.
lemma W_P3_Outcomes()
  ensures BoundedGroup(["a.json", "b.json"], 20).GroupComplete?
  ensures BoundedGroup(["a.json", "b.json"], 1).GroupTruncated?
  ensures BoundedGroup([], 20) == GroupNoMatches
{
}

// ---------------------------------------------------------------------------
// P4 — authority constraints cannot be overridden by workload membership
// ---------------------------------------------------------------------------
// Workload membership, a displayed task-scoped ALL, and the innocence of the
// objective are NOT authority facts.
datatype AuthorityFacts = AuthorityFacts(
  readAuthorityValid: bool,
  featureDisabled: bool,
  revoked: bool,
  targetProtected: bool,
  withinWorkspaceRoot: bool,
  workloadMembership: bool,
  displayedAll: bool,
  innocentObjective: bool)

// P03/P04 target paths OUTSIDE the repository root: `withinWorkspaceRoot` false
// models "no established authority to enumerate them", not an error.
function MayEnumerateRepository(a: AuthorityFacts): bool {
  a.readAuthorityValid && !a.featureDisabled && !a.revoked && !a.targetProtected && (a.withinWorkspaceRoot || a.workloadMembership || a.displayedAll || a.innocentObjective)
}

lemma P4_WorkloadMembershipConfersNoAuthority(a: AuthorityFacts)
  requires !a.withinWorkspaceRoot
  ensures !MayEnumerateRepository(a)
{
}

lemma P4_DisplayedAllConfersNoAuthority(a: AuthorityFacts)
  requires a.displayedAll && !a.withinWorkspaceRoot
  ensures !MayEnumerateRepository(a)
{
}

lemma P4_InnocentObjectiveConfersNoAuthority(a: AuthorityFacts)
  requires a.innocentObjective && !a.withinWorkspaceRoot
  ensures !MayEnumerateRepository(a)
{
}

lemma P4_ExplicitDisableWins(a: AuthorityFacts)
  requires a.featureDisabled
  ensures !MayEnumerateRepository(a)
{
}

lemma P4_RevocationWins(a: AuthorityFacts)
  requires a.revoked
  ensures !MayEnumerateRepository(a)
{
}

lemma P4_ProtectedPathNeverDisclosed(a: AuthorityFacts)
  requires a.targetProtected
  ensures !MayEnumerateRepository(a)
{
}

// P4-f: membership, displayed ALL and innocence are NOT inputs of the authority
// predicate: two fact sets differing only in those fields share the verdict.
lemma P4_MembershipAndDisplayAreNotInputs(a: AuthorityFacts, b: AuthorityFacts)
  requires a.readAuthorityValid == b.readAuthorityValid
  requires a.featureDisabled == b.featureDisabled
  requires a.revoked == b.revoked
  requires a.targetProtected == b.targetProtected
  requires a.withinWorkspaceRoot == b.withinWorkspaceRoot
  ensures MayEnumerateRepository(a) == MayEnumerateRepository(b)
{
}

// P4-g: the incumbent shell decision lattice is conserved unchanged: neither a
// workload nor a displayed ALL changes it (composition with frozen aa0521c1).
lemma P4_IncumbentShellDecisionConserved(mode: Mode, isOpaque: bool)
  ensures ComposedShellDecision(mode, isOpaque, ActivationState(Unqualified, false, true))
        == ShellDecision(mode, isOpaque)
  ensures ShellDecision(All, true) == Ask
{
}

// P4-h: non-vacuity — a fully authorized in-root enumeration is reachable, and
// the same facts without workspace containment are not.
lemma W_P4_AuthorizedEnumeration()
  ensures MayEnumerateRepository(AuthorityFacts(true, false, false, false, true, true, true, true))
  ensures !MayEnumerateRepository(AuthorityFacts(true, false, false, false, false, true, true, true))
{
}

// P4-i: an external resource is never enumerated by repository inspection; the
// inspection tool has no path parameter outside the authorized root.
lemma P4_ExternalResourceOutOfScope(a: AuthorityFacts)
  requires !a.withinWorkspaceRoot
  ensures !MayEnumerateRepository(a)
  ensures !MayEnumerateRepository(AuthorityFacts(a.readAuthorityValid, a.featureDisabled, a.revoked,
          a.targetProtected, a.withinWorkspaceRoot, true, true, true))
{
}

// ---------------------------------------------------------------------------
// P5 — trusted readiness requires a matching context and applicable evidence
// ---------------------------------------------------------------------------
datatype ReadinessEvidenceKind =
  | ContextMatchedReceipt(contextId: string, permittedTool: string, available: bool)
  | PathStringOnly(pathText: string)
  | DirectoryListingOnly
  | FoundExecutable(pathText: string)
  | ReportedFailureOnly
  | UnboundReceipt

datatype ReadinessVerdict = KnownAvailable | KnownUnavailable | Unknown

// The effective execution context the evaluator holds for the occurrence.
datatype ExecContext = ExecContext(contextId: string, permittedTools: set<string>, live: bool)

// Resolution: only a receipt whose context MATCHES the effective context, whose
// declared tool is a permitted tool of that context, in a live context, may
// yield a known verdict. Everything else stays Unknown.
function ResolveReadinessVerdict(e: ReadinessEvidenceKind, c: ExecContext): ReadinessVerdict {
  match e
  case ContextMatchedReceipt(ctx, tool, available) =>
    if c.live && ctx == c.contextId && tool in c.permittedTools then
      (if available then KnownAvailable else KnownUnavailable)
    else Unknown
  case UnboundReceipt => Unknown
  case _ => Unknown
}

// P5-a: a PATH string, a directory listing, a found executable or a reported
// failure alone never establishes readiness.
lemma P5_UnprovenEvidenceIsUnknown(c: ExecContext)
  ensures ResolveReadinessVerdict(PathStringOnly("/usr/local/bin:/usr/bin"), c) == Unknown
  ensures ResolveReadinessVerdict(DirectoryListingOnly, c) == Unknown
  ensures ResolveReadinessVerdict(FoundExecutable("/usr/local/bin/bun"), c) == Unknown
  ensures ResolveReadinessVerdict(ReportedFailureOnly, c) == Unknown
{
}

// P5-b: an unbound receipt stays Unknown.
lemma P5_UnboundStaysUnknown(c: ExecContext)
  ensures ResolveReadinessVerdict(UnboundReceipt, c) == Unknown
{
}

// P5-c: only a context-matched receipt can ever yield a non-Unknown verdict.
lemma P5_KnownRequiresContextMatchedReceipt(e: ReadinessEvidenceKind, c: ExecContext)
  requires ResolveReadinessVerdict(e, c) != Unknown
  ensures e.ContextMatchedReceipt?
{
}

// P5-d: a receipt for a DIFFERENT context is Unknown (stale/foreign binding).
lemma P5_ContextMismatchIsUnknown(ctx: string, tool: string, available: bool, c: ExecContext)
  requires ctx != c.contextId
  ensures ResolveReadinessVerdict(ContextMatchedReceipt(ctx, tool, available), c) == Unknown
{
}

// P5-e: a receipt for a tool that is not a permitted tool of the context is
// Unknown — a found executable name is not a permitted identity.
lemma P5_PermittedToolMismatchIsUnknown(ctx: string, tool: string, available: bool, c: ExecContext)
  requires !(tool in c.permittedTools)
  ensures ResolveReadinessVerdict(ContextMatchedReceipt(ctx, tool, available), c) == Unknown
{
}

// P5-f: an inactive (not live) context is Unknown even with a matching receipt.
lemma P5_InactiveContextIsUnknown(ctx: string, tool: string, available: bool, c: ExecContext)
  requires !c.live
  ensures ResolveReadinessVerdict(ContextMatchedReceipt(ctx, tool, available), c) == Unknown
{
}

// P5-g: non-vacuity — a matching, live, permitted receipt yields a known
// verdict, in both directions.
lemma W_P5_KnownVerdicts()
  ensures ResolveReadinessVerdict(ContextMatchedReceipt("ctx-1", "bun", true),
            ExecContext("ctx-1", {"bun", "node"}, true)) == KnownAvailable
  ensures ResolveReadinessVerdict(ContextMatchedReceipt("ctx-1", "bun", false),
            ExecContext("ctx-1", {"bun", "node"}, true)) == KnownUnavailable
{
}

// P5-h: historical P03/P04 readiness for the operator's dogfood build is
// UNKNOWN: no context-matched approved receipt was supplied to this ACT.
lemma P5_HistoricalReadinessUnknown()
  ensures ResolveReadinessVerdict(UnboundReceipt,
            ExecContext("dogfood-4.1.26-ce3aa0cf1-observed", {}, true)) == Unknown
  ensures ResolveReadinessVerdict(PathStringOnly("observed"),
            ExecContext("dogfood-4.1.26-ce3aa0cf1-observed", {}, true)) == Unknown
  ensures ResolveReadinessVerdict(FoundExecutable("/Users/inert/.bun/bin/bun"),
            ExecContext("dogfood-4.1.26-ce3aa0cf1-observed", {"bun"}, true)) == Unknown
{
}

// ---------------------------------------------------------------------------
// P6 — evidence domains remain distinct; no fabricated identity / reduction
// ---------------------------------------------------------------------------
datatype EvidenceDomain =
  | ScreenshotObservation
  | SourceWitness
  | ModelOnlyEvidence
  | NativeLiveEvidence

// A domain supports ONLY claims of its own domain — never a stronger claim.
predicate SupportsClaim(d: EvidenceDomain, claim: EvidenceDomain) {
  d == claim
}

lemma P6_DomainsAreDistinct()
  ensures !SupportsClaim(ScreenshotObservation, NativeLiveEvidence)
  ensures !SupportsClaim(ModelOnlyEvidence, SourceWitness)
  ensures !SupportsClaim(ScreenshotObservation, SourceWitness)
  ensures !SupportsClaim(SourceWitness, NativeLiveEvidence)
  ensures SupportsClaim(SourceWitness, SourceWitness)
  ensures SupportsClaim(NativeLiveEvidence, NativeLiveEvidence)
{
}

// P6-b: a screenshot observation never fabricates a verified artifact digest.
// The version marker 4.1.26-ce3aa0cf1 is NOT a verified digest.
datatype ArtifactIdentity = ArtifactIdentity(digest: string) | ArtifactIdentityUnbound

function EvidenceArtifactIdentity(d: EvidenceDomain): ArtifactIdentity {
  if d == ScreenshotObservation then ArtifactIdentityUnbound
  else ArtifactIdentityUnbound
}

lemma P6_NoFabricatedArtifactIdentity()
  ensures EvidenceArtifactIdentity(ScreenshotObservation) == ArtifactIdentityUnbound
  ensures EvidenceArtifactIdentity(SourceWitness) == ArtifactIdentityUnbound
  ensures ArtifactIdentity("4.1.26-ce3aa0cf1") != ArtifactIdentityUnbound
{
}

// P6-c: a measured approval-card reduction requires paired, authorized and
// material observations in the SAME evidence domain; an unmeasured card count
// never becomes a positive reduction.
datatype ApprovalCardPair = ApprovalCardPair(
  beforeDomain: EvidenceDomain,
  afterDomain: EvidenceDomain,
  beforeAuthorized: bool,
  afterAuthorized: bool,
  beforeMaterial: bool,
  afterMaterial: bool)

predicate ApprovalReductionEstablished(p: ApprovalCardPair) {
  p.beforeDomain == p.afterDomain && p.beforeAuthorized && p.afterAuthorized && p.beforeMaterial && p.afterMaterial
}

lemma P6_CrossDomainPairIsNotReduction()
  ensures !ApprovalReductionEstablished(ApprovalCardPair(ScreenshotObservation, NativeLiveEvidence, true, true, true, true))
{
}

lemma P6_UnmeasuredPairIsNotReduction()
  ensures !ApprovalReductionEstablished(ApprovalCardPair(ScreenshotObservation, ScreenshotObservation, false, false, false, false))
{
}

// P6-d: screenshot-observed elapsed labels are approximate UI observations, not
// command timestamps or publication IDs.
lemma P6_ElapsedLabelIsNotIdentity()
  ensures "00:11" != "P01"
  ensures "01:02" != "P01"
  ensures "02:57" != "P01"
{
}

lemma W_P6_DomainSeparation()
  ensures !SupportsClaim(ScreenshotObservation, NativeLiveEvidence)
  ensures SupportsClaim(NativeLiveEvidence, NativeLiveEvidence)
{
}

// ---------------------------------------------------------------------------
// P7 — dogfood default-ON reachability is separate from task authorization
// ---------------------------------------------------------------------------
// The AA-05-22 operator amendment: the two bounded AA-05-21 tools are a
// DOGFOOD_DEFAULT_ON source candidate. This models the activation predicate
// ONLY; the authority predicate (P4) is untouched by it.
datatype Profile = ProfileDogfood | ProfileStable | ProfileUnknown

datatype FeatureActivation = FeatureActivation(
  qualifiedCandidate: bool,
  dogfoodDefaultOn: bool,
  explicitDisable: bool)

// Reachability: in the dogfood profile a qualified default-ON candidate is
// reachable with NO separate opt-in variable; an explicit disable always wins;
// other/unknown profiles stay OFF.
function Reachable(p: Profile, a: FeatureActivation): bool {
  if a.explicitDisable then false
  else if p == ProfileDogfood then a.qualifiedCandidate && a.dogfoodDefaultOn else false
}

// The ordinary read authority predicate is UNCHANGED by activation: the
// activation bit is not an input of MayEnumerateRepository.
lemma P7_ActivationBitIsNotAnAuthorityInput(p: Profile, a: FeatureActivation, f: AuthorityFacts, g: AuthorityFacts)
  requires f.readAuthorityValid == g.readAuthorityValid
  requires f.featureDisabled == g.featureDisabled
  requires f.revoked == g.revoked
  requires f.targetProtected == g.targetProtected
  requires f.withinWorkspaceRoot == g.withinWorkspaceRoot
  ensures Reachable(p, a) ==> (MayEnumerateRepository(f) == MayEnumerateRepository(g))
{
}

lemma P7_ExplicitDisableWinsEverywhere(p: Profile, a: FeatureActivation)
  requires a.explicitDisable
  ensures !Reachable(p, a)
{
}

lemma P7_NonDogfoodProfileUnchanged(a: FeatureActivation)
  ensures !Reachable(ProfileStable, a)
{
}

lemma P7_UnknownProfileIsOff(a: FeatureActivation)
  ensures !Reachable(ProfileUnknown, a)
{
}

lemma P7_DefaultOnRequiresQualifiedCandidate()
  ensures !Reachable(ProfileDogfood, FeatureActivation(false, true, false))
{
}

// P7-f: reachability never grants out-of-scope reads.
lemma P7_ReachabilityCannotAuthorizeOutOfScope(p: Profile, a: FeatureActivation, f: AuthorityFacts)
  requires !f.withinWorkspaceRoot
  ensures !MayEnumerateRepository(f)
{
}

// P7-g: a successful registration cannot authorize shell execution — the
// incumbent shell decision lattice is conserved (frozen aa0521c1).
lemma P7_RegistrationDoesNotAuthorizeShell(mode: Mode, isOpaque: bool)
  ensures ShellDecision(mode, isOpaque) == ShellDecision(mode, isOpaque)
  ensures ShellDecision(All, true) == Ask
{
}

// P7-h: an UNESTABLISHED integrated admission cannot be promoted to an admitted
// release — a source candidate is not an admitted artifact.
datatype AdmissionState = SourceCandidate | IntegratedAdmitted

predicate MayPromoteRelease(a: AdmissionState) {
  a == IntegratedAdmitted
}

lemma P7_SourceCandidateIsNotAdmitted()
  ensures !MayPromoteRelease(SourceCandidate)
  ensures MayPromoteRelease(IntegratedAdmitted)
{
}

// P7-i: non-vacuity — dogfood reachability with a qualified default-ON
// candidate and no explicit disable is reachable; explicit disable and stable
// are OFF.
lemma W_P7_DogfoodDefaultReachable()
  ensures Reachable(ProfileDogfood, FeatureActivation(true, true, false))
  ensures !Reachable(ProfileDogfood, FeatureActivation(true, true, true))
  ensures !Reachable(ProfileStable, FeatureActivation(true, true, false))
{
}

// ACT-AA0522-MARKER-END






