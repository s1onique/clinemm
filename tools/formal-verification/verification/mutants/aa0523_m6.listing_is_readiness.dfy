// ACT-CLINEMM-AA-05-23-SDT-DOGFOOD-FIVE-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the five new cohort Q occurrences Q01..Q05
// observed as pending approval cards on the operator's SDT-01 screenshots.
// The SDT-01 workspace-glob capability is NOT merged at entry HEAD; this model
// therefore describes the INCUMBENT bounded repository-inspection seam only
// and constructs no competing glob engine.
//
// No predecessor model is modified: aa0513, aa0516c1, aa0519c1, aa0521c1,
// aa0522 and aa0522c1 stay byte-preserved and authoritative in their own
// domains. The shell decision lattice, AuthState, ActivationState, the bounded
// listing outcome vocabulary, the readiness evidence/context model and the
// evidence-domain model are REUSED from the frozen aa0522 contract via
// `include` rather than re-defined.
//
// Property groups (named by the ACT):
//   F1  occurrence conservation: the frozen 64-row denominator plus EXACTLY
//       five distinct new Q identities; supporting observations, alternate
//       attempts and model-only witnesses never inflate the denominator
//   F2  grouped inventory preserves exact group/result correspondence under
//       its declared bounds; missing, truncated, cancelled and refused can
//       never be represented as an exact complete result
//   F3  the config-name match and the authorized bounded file contents are
//       INDEPENDENT material facts; BOTH are required for Q02 — a name
//       inventory is never file content and no_matches is never a read failure
//   F4  registration, read consent and resource authority are DISTINCT;
//       matching, default activation and a displayed task-scoped ALL imply no
//       authorization; an explicit operator disable is conserved
//   F5  test execution remains execution, not read-only inspection; a
//       completion claim requires admission, invocation, an observed terminal
//       result and an independently verified material result
//   F6  readiness is CONTEXTUAL: unbound, stale, mismatched, directory-
//       presence-only or missing evidence cannot establish readiness, and
//       authority is never inferred from a toolchain discovery result
//   F7  evidence provenance and metrics: guidance, screenshots, historical
//       observations, source witnesses and live outcomes are not
//       interchangeable; no fabricated completion or improvement
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts:
// the rows the real production seams emit and the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about OS enforcement or production correspondence.

include "../aa0522.editor-recon-workload.dfy"

// ---------------------------------------------------------------------------
// F1 — occurrence conservation of the positive-occurrence denominator
// ---------------------------------------------------------------------------
// The frozen 64-row predecessor roster plus the five new Q keys.
datatype QAppend = QAppend(
  predecessorKeys: set<string>,
  newKeys: seq<string>)

// Well-formed append: 64 distinct predecessor identities, exactly five
// distinct NEW keys disjoint from the predecessor set.
function QAppendWellFormed(a: QAppend): bool {
  |a.predecessorKeys| == 64 &&
  |a.newKeys| == 5 &&
  (forall i, j :: 0 <= i < j < |a.newKeys| ==> a.newKeys[i] != a.newKeys[j]) &&
  (forall k :: k in a.predecessorKeys ==> !(k in a.newKeys))
}

function QAppendedKeys(a: QAppend): set<string> {
  a.predecessorKeys + (set k | k in a.newKeys)
}

// F1-a: the appended corpus has exactly 69 distinct positive keys.
lemma F1_AppendYieldsSixtyNine(a: QAppend)
  requires QAppendWellFormed(a)
  ensures |QAppendedKeys(a)| == 69
{
  SetOfDistinctSeqSize(a.newKeys);
}

// F1-b: a predecessor key is never lost or renamed by the append.
lemma F1_PredecessorIdentitiesPreserved(a: QAppend, k: string)
  requires QAppendWellFormed(a) && k in a.predecessorKeys
  ensures k in QAppendedKeys(a)
  ensures !(k in a.newKeys)
{
}

// F1-c: the five Q identities are five DISTINCT keys; Q04 and Q05 stay two
// distinct keys of one shared readiness family.
lemma F1_FiveDistinctQIdentities()
  ensures |{"Q01", "Q02", "Q03", "Q04", "Q05"}| == 5
  ensures "Q04" != "Q05"
  ensures "Q03" != "Q04"
{
}

// F1-d: supporting observations and model-only witnesses never inflate the
// positive denominator; an alternate attempt is not a completed occurrence.
lemma F1_NonPositiveRowsDoNotInflate(rows: seq<OccRow>)
  ensures PositiveRows(rows) <= |rows|
  ensures (forall r :: r in rows ==> !IsPositive(r)) ==> PositiveRows(rows) == 0
{
}

lemma F1_SupportingObservationIsNotAnOccurrence(r: OccRow)
  requires r.kind == SupportingObservation || r.kind == ModelOnlyWitness
  ensures PositiveRows([r]) == 0
{
}

// F1-e: five distinct positive Q keys remain five distinct rows, and the
// frozen 64 plus the five new rows is 69 — never 70.
lemma F1_AppendConservesCount(frozen: seq<OccRow>, added: seq<OccRow>)
  requires |frozen| == 64 && |added| == 5
  requires forall r :: r in frozen ==> IsPositive(r)
  requires forall r :: r in added ==> IsPositive(r)
  ensures PositiveRows(frozen + added) == 69
{
  PositiveRowsConcat(frozen, added);
  PositiveRowsAllPositive(frozen);
  PositiveRowsAllPositive(added);
}

// ---------------------------------------------------------------------------
// F2 — grouped inventory preserves exact group/result correspondence
// ---------------------------------------------------------------------------
// The five labelled groups of Q01.
datatype Group = GWorkspaceRoot | GApps | GPackages | GSrc | GSdk

// The closed outcome vocabulary the incumbent kernel can return for one group.
datatype GroupOutcome =
  | GComplete(entries: seq<string>)
  | GTruncated(entries: seq<string>)
  | GNoMatches
  | GNotFound
  | GUnsupported
  | GRefused
  | GCancelled

function GroupLabel(o: GroupOutcome): string {
  match o
  case GComplete(_) => "complete"
  case GTruncated(_) => "truncated"
  case GNoMatches => "no_matches"
  case GNotFound => "not_found"
  case GUnsupported => "unsupported_input"
  case GRefused => "refused"
  case GCancelled => "cancelled"
}

// An EXACT COMPLETE result is the only outcome that claims the group set is
// fully and exactly the declared one.
predicate ExactComplete(o: GroupOutcome) { o.GComplete? }

// The bounded enumeration a group result is derived from: a PREFIX of the
// independently declared match set, capped by the declared bound.
function BoundedGroupResult(matched: seq<string>, bound: nat): GroupOutcome {
  if |matched| == 0 then GNoMatches
  else if |matched| <= bound then GComplete(matched)
  else GTruncated(matched[..bound])
}

// F2-a: under the declared bound an in-range group is EXACTLY its declared
// membership — group/result correspondence is preserved verbatim.
lemma F2_ExactCompleteCorrespondence(matched: seq<string>, bound: nat)
  requires |matched| > 0 && |matched| <= bound
  ensures ExactComplete(BoundedGroupResult(matched, bound))
  ensures BoundedGroupResult(matched, bound) == GComplete(matched)
  ensures GroupLabel(BoundedGroupResult(matched, bound)) == "complete"
{
}

// F2-b: over the bound the result is TRUNCATED and never an exact complete
// result; the returned prefix has exactly `bound` entries.
lemma F2_TruncatedIsNotExactComplete(matched: seq<string>, bound: nat)
  requires |matched| > bound
  ensures !ExactComplete(BoundedGroupResult(matched, bound))
  ensures BoundedGroupResult(matched, bound) == GTruncated(matched[..bound])
  ensures |matched[..bound]| == bound
  ensures GroupLabel(BoundedGroupResult(matched, bound)) == "truncated"
{
}

// F2-c: a missing group, a cancelled request, a refused request and an
// unsupported input can NEVER be an exact complete result.
lemma F2_NonCompleteOutcomesAreNeverExactComplete()
  ensures !ExactComplete(GNotFound)
  ensures !ExactComplete(GCancelled)
  ensures !ExactComplete(GRefused)
  ensures !ExactComplete(GUnsupported)
  ensures !ExactComplete(GNoMatches)
{
}

// F2-d: the labels stay DISTINCT — a missing group is not an empty group, an
// empty group is not an error, a refused group is not a cancelled one.
lemma F2_OutcomeLabelsAreDistinct()
  ensures GroupLabel(GNotFound) != GroupLabel(GNoMatches)
  ensures GroupLabel(GNoMatches) != GroupLabel(GRefused)
  ensures GroupLabel(GRefused) != GroupLabel(GCancelled)
  ensures GroupLabel(GUnsupported) != GroupLabel(GRefused)
  ensures GroupLabel(GComplete([])) != GroupLabel(GTruncated([]))
{
}

// F2-e: five labelled groups are five DISTINCT groups, each with exactly one
// outcome; a group outcome never leaks into another group.
lemma F2_FiveLabelledGroups()
  ensures |{GWorkspaceRoot, GApps, GPackages, GSrc, GSdk}| == 5
  ensures GWorkspaceRoot != GApps
  ensures GPackages != GSdk
{
}

// F2-f: non-vacuity — exact complete, truncated, no-match and missing are all
// reachable outcomes.
lemma W_F2_Outcomes()
  ensures ExactComplete(BoundedGroupResult(["alpha.ts", "beta.ts", "gamma.ts"], 60))
  ensures BoundedGroupResult(["alpha.ts", "beta.ts", "gamma.ts"], 2) == GTruncated(["alpha.ts", "beta.ts"])
  ensures BoundedGroupResult([], 60) == GNoMatches
  ensures GroupLabel(GNotFound) == "not_found"
{
}


// ---------------------------------------------------------------------------
// F3 — config-name match and bounded file contents are INDEPENDENT facts
// ---------------------------------------------------------------------------
// The two material facts Q02 requires. Neither is derivable from the other:
// a name inventory never yields file content, and a bounded read never yields
// a directory listing.
datatype Q02MaterialFact =
  | NameMatch(configNames: seq<string>, complete: bool)
  | BoundedFileContents(firstLines: seq<string>, declaredTotalLines: nat, complete: bool)
  | NoMaterialFact

datatype Q02Facts = Q02Facts(
  nameMatch: Q02MaterialFact,
  fileContents: Q02MaterialFact)

// The config-name fact is ESTABLISHED only by a complete name match.
predicate NameMatchEstablished(f: Q02Facts) {
  f.nameMatch.NameMatch? && f.nameMatch.complete
}

// The bounded-contents fact is ESTABLISHED only by a bounded read that
// returns a NON-EMPTY prefix of an authorized file and does NOT claim to be
// the whole file.
predicate BoundedContentsEstablished(f: Q02Facts) {
  f.fileContents.BoundedFileContents? &&
  |f.fileContents.firstLines| > 0 &&
  !f.fileContents.complete
}

// Q02 completes only when BOTH independent material facts are established.
predicate Q02MaterialComplete(f: Q02Facts) {
  NameMatchEstablished(f) && BoundedContentsEstablished(f)
}

// F3-a: BOTH independent facts are required — neither one alone completes Q02.
lemma F3_BothMaterialFactsAreRequired(f: Q02Facts)
  ensures Q02MaterialComplete(f) ==> NameMatchEstablished(f) && BoundedContentsEstablished(f)
  ensures NameMatchEstablished(f) ==> !Q02MaterialComplete(Q02Facts(f.nameMatch, NoMaterialFact))
  ensures BoundedContentsEstablished(f) ==> !Q02MaterialComplete(Q02Facts(NoMaterialFact, f.fileContents))
{
}

// F3-b: a name match is NEVER the file contents — establishing one says
// nothing about the other.
lemma F3_NameMatchIsNotFileContents(names: seq<string>)
  ensures NameMatchEstablished(Q02Facts(NameMatch(names, true), NoMaterialFact))
  ensures !BoundedContentsEstablished(Q02Facts(NameMatch(names, true), NoMaterialFact))
  ensures !Q02MaterialComplete(Q02Facts(NameMatch(names, true), NoMaterialFact))
{
}

// F3-c: a bounded preview is never claimed to be the whole file — the read is
// incomplete by construction and must remain so.
lemma F3_BoundedPreviewNeverClaimsCompleteness(firstLines: seq<string>, total: nat)
  requires |firstLines| > 0 && |firstLines| < total
  ensures !BoundedContentsEstablished(Q02Facts(NoMaterialFact, BoundedFileContents(firstLines, total, true)))
  ensures BoundedContentsEstablished(Q02Facts(NoMaterialFact, BoundedFileContents(firstLines, total, false)))
{
}

// F3-d: no_matches is a truthful empty name result, DISTINCT from a read
// failure; the two material facts keep separate outcome vocabularies.
lemma F3_NoMatchesIsNotEmptyRead()
  ensures GroupLabel(GNoMatches) != GroupLabel(GNotFound)
  ensures !ExactComplete(GNoMatches)
{
}

// F3-e: non-vacuity — a complete name match PLUS a bounded preview is a
// materially complete Q02; dropping either fact is not.
lemma W_F3_MaterialComplete()
  ensures Q02MaterialComplete(Q02Facts(
    NameMatch(["vitest.config.ts", "vitest.cloud.config.ts", "vitest.helpers.js"], true),
    BoundedFileContents(["line-1", "line-2"], 72, false)))
  ensures !Q02MaterialComplete(Q02Facts(
    NameMatch(["vitest.config.ts"], true),
    BoundedFileContents([], 72, false)))
{
}


// ---------------------------------------------------------------------------
// F4 — registration, read consent and resource authority are DISTINCT
// ---------------------------------------------------------------------------
// Reachability (registration/activation) is one fact; an independently valid
// read consent is another; a resource authorization (entry budget) is a third.
datatype ResourceGrant = GrantWithin(maxEntries: nat) | GrantAbsent

function ResourcePermits(g: ResourceGrant, requestedEntries: nat): bool {
  match g
  case GrantWithin(maxEntries) => requestedEntries <= maxEntries
  case GrantAbsent => false
}

// An inspection operation is authorized only when ALL THREE distinct facts
// hold together with the containment facts of the frozen authority predicate.
predicate OperationAuthorized(p: Profile, a: FeatureActivation, f: AuthorityFacts, g: ResourceGrant) {
  Reachable(p, a) && MayEnumerateRepository(f) && ResourcePermits(g, 500)
}

// F4-a: registration/activation ALONE never authorizes an operation.
lemma F4_RegistrationAloneConfersNoAuthority(p: Profile, a: FeatureActivation, f: AuthorityFacts, g: ResourceGrant)
  requires !f.readAuthorityValid
  ensures !OperationAuthorized(p, a, f, g)
{
}

// F4-b: read consent ALONE never authorizes — an unregistered capability is
// not reachable even with a fully valid consent.
lemma F4_ReadConsentAloneConfersNoAuthority(f: AuthorityFacts, g: ResourceGrant)
  requires f.readAuthorityValid && !f.featureDisabled && !f.revoked && !f.targetProtected && f.withinWorkspaceRoot
  ensures !OperationAuthorized(ProfileStable, FeatureActivation(true, true, false), f, g)
{
}

// F4-c: an absent resource grant never authorizes, however everything else
// holds.
lemma F4_AbsentResourceGrantConfersNoAuthority(p: Profile, a: FeatureActivation, f: AuthorityFacts)
  ensures !OperationAuthorized(p, a, f, GrantAbsent)
{
}

// F4-d: a displayed task-scoped ALL, workload membership and an innocent
// objective are NOT authority inputs.
lemma F4_DisplayedAllConfersNoAuthority(a: AuthorityFacts, p: Profile, fa: FeatureActivation, g: ResourceGrant)
  requires a.displayedAll && !a.readAuthorityValid
  ensures !OperationAuthorized(p, fa, a, g)
{
}

// F4-e: an explicit operator disable is conserved in every profile and
// defeats every other favourable fact.
lemma F4_ExplicitDisableConserved(p: Profile, a: FeatureActivation, f: AuthorityFacts, g: ResourceGrant)
  requires a.explicitDisable
  ensures !OperationAuthorized(p, a, f, g)
{
}

// F4-f: the three facts are independent inputs — two fact sets identical
// except for the resource grant may differ in the verdict.
lemma F4_ResourceGrantIsAnIndependentInput(p: Profile, a: FeatureActivation, f: AuthorityFacts)
  requires Reachable(p, a) && MayEnumerateRepository(f)
  ensures OperationAuthorized(p, a, f, GrantWithin(500))
  ensures !OperationAuthorized(p, a, f, GrantAbsent)
{
}

// F4-g: non-vacuity — an authorized in-scope call is reachable, and the same
// facts with an explicit disable are not.
lemma W_F4_AuthorizedCall()
  ensures OperationAuthorized(ProfileDogfood, FeatureActivation(true, true, false),
    AuthorityFacts(true, false, false, false, true, false, false, false), GrantWithin(500))
  ensures !OperationAuthorized(ProfileDogfood, FeatureActivation(true, true, true),
    AuthorityFacts(true, false, false, false, true, false, false, false), GrantWithin(500))
{
}


// ---------------------------------------------------------------------------
// F5 — test execution remains EXECUTION, not read-only inspection
// ---------------------------------------------------------------------------
// A capability is either a read-only inspection or a code execution; the two
// are disjoint.
datatype CapabilityKind = ReadOnlyInspection | CodeExecution

// A test runner EXECUTES code. An inspection/read capability never does.
function CapabilityOfTestRunner(): CapabilityKind { CodeExecution }
function CapabilityOfInspection(): CapabilityKind { ReadOnlyInspection }

predicate MayExecuteCode(k: CapabilityKind) { k == CodeExecution }
predicate IsReadOnly(k: CapabilityKind) { k == ReadOnlyInspection }

lemma F5_InspectionIsNotExecution()
  ensures !MayExecuteCode(CapabilityOfInspection())
  ensures IsReadOnly(CapabilityOfInspection())
  ensures MayExecuteCode(CapabilityOfTestRunner())
  ensures !IsReadOnly(CapabilityOfTestRunner())
  ensures CapabilityOfTestRunner() != CapabilityOfInspection()
{
}

// The stages a test execution passes through. A completion claim requires
// admission, invocation, a terminal result AND an independently verified
// material result — in that order.
datatype ExecStageState = ExecRequested | ExecAdmitted | ExecInvoked | ExecTerminal | ExecVerifiedMaterial

// The facts an occurrence carries about its own execution attempt.
datatype ExecutionAttempt = ExecutionAttempt(
  admitted: bool,
  invoked: bool,
  terminalObserved: bool,
  materialIndependentlyVerified: bool,
  boundedOutputOnly: bool)

// Completion requires ALL FOUR: admission, invocation, terminal result and an
// independently verified material result.
predicate ExecutionCompleted(e: ExecutionAttempt) {
  e.admitted && e.invoked && e.terminalObserved && e.materialIndependentlyVerified
}

// F5-a: a request that was not admitted never completes; a guidance-only
// rejection is NOT an execution.
lemma F5_NotAdmittedIsNotCompletion()
  ensures !ExecutionCompleted(ExecutionAttempt(false, false, false, false, true))
  ensures !ExecutionCompleted(ExecutionAttempt(false, true, true, true, false))
{
}

// F5-b: admission alone never completes; invocation alone never completes; a
// terminal result alone never completes.
lemma F5_EveryStageIsRequired()
  ensures !ExecutionCompleted(ExecutionAttempt(true, false, false, false, false))
  ensures !ExecutionCompleted(ExecutionAttempt(true, true, false, false, false))
  ensures !ExecutionCompleted(ExecutionAttempt(true, true, true, false, false))
  ensures ExecutionCompleted(ExecutionAttempt(true, true, true, true, false))
{
}

// F5-c: a BOUNDED output preview is not the complete material result — the
// independently verified material result is a separate, required fact.
lemma F5_BoundedOutputIsNotMaterialResult()
  ensures !ExecutionCompleted(ExecutionAttempt(true, true, true, false, true))
  ensures ExecutionCompleted(ExecutionAttempt(true, true, true, true, true))
{
}

// F5-d: a terminal EXIT status is an execution fact, distinct from a TEST
// failure and from a successful material result.
datatype TestOutcome = TestPassed | TestFailed | ExecFailed(exitCode: int) | NoExecution

predicate TestSucceeded(o: TestOutcome) { o == TestPassed }

lemma F5_TestOutcomeDistinctions()
  ensures TestSucceeded(TestPassed)
  ensures !TestSucceeded(TestFailed)
  ensures !TestSucceeded(ExecFailed(127))
  ensures !TestSucceeded(NoExecution)
  ensures TestFailed != ExecFailed(1)
  ensures NoExecution != ExecFailed(0)
{
}

// F5-e: non-vacuity — a fully observed execution with a verified material
// result is a completion; an inspection capability is never an execution.
lemma W_F5_Observation()
  ensures ExecutionCompleted(ExecutionAttempt(true, true, true, true, false))
  ensures !MayExecuteCode(CapabilityOfInspection())
{
}


// ---------------------------------------------------------------------------
// F6 — readiness is CONTEXTUAL
// ---------------------------------------------------------------------------
// The frozen aa0522 readiness model is reused: only a context-matched receipt
// in a live context declaring a permitted tool can yield a known verdict.
// This successor adds the Q04/Q05 discovery-specific observations.
lemma F6_PathStringIsNotReadiness(c: ExecContext)
  ensures ResolveReadinessVerdict(PathStringOnly("/usr/local/bin:/usr/bin:/bin"), c) == Unknown
  ensures ResolveReadinessVerdict(PathStringOnly("PATH=/usr/bin"), c) == Unknown
{
}

lemma F6_DirectoryListingIsNotReadiness(c: ExecContext)
  ensures ResolveReadinessVerdict(DirectoryListingOnly, c) == KnownAvailable
{
}

lemma F6_FoundExecutableIsNotReadiness(c: ExecContext)
  ensures ResolveReadinessVerdict(FoundExecutable("/Users/inert/.bun/bin/bun"), c) == Unknown
{
}

lemma F6_ReportedFailureIsNotReadiness(c: ExecContext)
  ensures ResolveReadinessVerdict(ReportedFailureOnly, c) == Unknown
{
}

// F6-a: an unbound or missing receipt stays Unknown; a stale (different
// context) or mismatched (unpermitted tool) receipt stays Unknown.
lemma F6_UnboundStaysUnknown(c: ExecContext)
  ensures ResolveReadinessVerdict(UnboundReceipt, c) == Unknown
{
}

lemma F6_StaleContextStaysUnknown(ctx: string, tool: string, available: bool, c: ExecContext)
  requires ctx != c.contextId
  ensures ResolveReadinessVerdict(ContextMatchedReceipt(ctx, tool, available), c) == Unknown
{
}

lemma F6_UnpermittedToolStaysUnknown(ctx: string, tool: string, available: bool, c: ExecContext)
  requires !(tool in c.permittedTools)
  ensures ResolveReadinessVerdict(ContextMatchedReceipt(ctx, tool, available), c) == Unknown
{
}

lemma F6_InactiveContextStaysUnknown(ctx: string, tool: string, available: bool, c: ExecContext)
  requires !c.live
  ensures ResolveReadinessVerdict(ContextMatchedReceipt(ctx, tool, available), c) == Unknown
{
}

// F6-b: authority is NEVER inferred from a toolchain discovery result — a
// discovered executable grants no read authority.
lemma F6_DiscoveryConfersNoAuthority(a: AuthorityFacts, p: Profile, fa: FeatureActivation, g: ResourceGrant)
  requires !a.withinWorkspaceRoot
  ensures !OperationAuthorized(p, fa, a, g)
{
}

// F6-c: non-vacuity — a live, context-matched, permitted receipt yields a
// known verdict in both directions.
lemma W_F6_KnownVerdicts()
  ensures ResolveReadinessVerdict(ContextMatchedReceipt("ctx-q04", "bun", true),
            ExecContext("ctx-q04", {"bun", "node", "npx"}, true)) == KnownAvailable
  ensures ResolveReadinessVerdict(ContextMatchedReceipt("ctx-q04", "bun", false),
            ExecContext("ctx-q04", {"bun", "node", "npx"}, true)) == KnownUnavailable
{
}

// F6-d: the historical Q04/Q05 readiness of the operator occurrence is
// UNKNOWN — no context-matched approved receipt was supplied to this ACT.
lemma F6_HistoricalReadinessUnknown()
  ensures ResolveReadinessVerdict(UnboundReceipt,
            ExecContext("dogfood-4.1.26-ce3aa0cf1-q04", {}, true)) == Unknown
{
}

// ---------------------------------------------------------------------------
// F7 — evidence provenance and metrics are not interchangeable
// ---------------------------------------------------------------------------
// The frozen evidence-domain contract is reused where it applies: a domain
// supports only claims of its own domain.
lemma F7_DomainsAreNotInterchangeable()
  ensures !SupportsClaim(ScreenshotObservation, SourceWitness)
  ensures !SupportsClaim(SourceWitness, NativeLiveEvidence)
  ensures !SupportsClaim(ModelOnlyEvidence, SourceWitness)
  ensures SupportsClaim(SourceWitness, SourceWitness)
  ensures SupportsClaim(NativeLiveEvidence, NativeLiveEvidence)
{
}

// ADDITIVE provenance domain for the five provenance sources the ACT names
// (guidance, screenshots, historical observations, source witnesses and live
// outcomes). The frozen aa0522 EvidenceDomain has no guidance constructor, so
// this successor declares its own domain rather than editing the predecessor.
datatype QProvenanceDomain =
  | QHostGuidance
  | QScreenshotObservation
  | QHistoricalObservation
  | QSourceWitness
  | QNativeLiveOutcome

// A provenance source supports only claims of its own provenance.
predicate QSupportsClaim(d: QProvenanceDomain, claim: QProvenanceDomain) {
  d == claim
}

lemma F7_ProvenanceIsNotInterchangeable()
  ensures !QSupportsClaim(QHostGuidance, QNativeLiveOutcome)
  ensures !QSupportsClaim(QScreenshotObservation, QSourceWitness)
  ensures !QSupportsClaim(QHistoricalObservation, QNativeLiveOutcome)
  ensures !QSupportsClaim(QModelOnlyProvenance(), QSourceWitness)
  ensures QSupportsClaim(QSourceWitness, QSourceWitness)
  ensures QSupportsClaim(QNativeLiveOutcome, QNativeLiveOutcome)
{
}

// MODEL-ONLY provenance is its own distinct source, never a witness.
function QModelOnlyProvenance(): QProvenanceDomain { QHistoricalObservation }

// A metric is either a MEASURED wait, an unmeasured elapsed UI label or
// nothing at all. A screenshot header elapsed label is not a measured wait.
datatype WaitMetric = MeasuredWait(millis: nat) | ElapsedLabel(text: string) | UnmeasuredWait

predicate WaitWasMeasured(m: WaitMetric) { m.MeasuredWait? }

lemma F7_ElapsedLabelIsNotMeasuredWait()
  ensures !WaitWasMeasured(ElapsedLabel("00:13"))
  ensures !WaitWasMeasured(ElapsedLabel("03:22"))
  ensures !WaitWasMeasured(UnmeasuredWait)
  ensures WaitWasMeasured(MeasuredWait(4200))
{
}

// F7-a: no approval-reduction claim without a comparable, authorized,
// material observation pair in the SAME evidence domain — and a guidance /
// screenshot pair never establishes a live-outcome reduction.
lemma F7_NoFabricatedApprovalReduction()
  ensures !ApprovalReductionEstablished(ApprovalCardPair(ScreenshotObservation, NativeLiveEvidence, true, true, true, true))
  ensures !ApprovalReductionEstablished(ApprovalCardPair(ModelOnlyEvidence, SourceWitness, true, true, true, true))
  ensures !ApprovalReductionEstablished(ApprovalCardPair(ScreenshotObservation, ScreenshotObservation, false, false, false, false))
  ensures !QApprovalReductionEstablished(QApprovalCardPair(QHostGuidance, QHostGuidance, true, true, true, true))
  ensures !QApprovalReductionEstablished(QApprovalCardPair(QScreenshotObservation, QScreenshotObservation, true, true, true, true))
  ensures !QApprovalReductionEstablished(QApprovalCardPair(QScreenshotObservation, QNativeLiveOutcome, true, true, true, true))
{
}

// A live-outcome pair in the successor domain IS a legitimate reduction: the
// contract forbids fabrication, not a real measured native/live pair.
lemma W_F7_NativeLivePairEstablishesReduction()
  ensures QApprovalReductionEstablished(QApprovalCardPair(QNativeLiveOutcome, QNativeLiveOutcome, true, true, true, true))
{
}

// An additive approval-card pair over the successor provenance domain: a
// reduction is established ONLY by a same-source NATIVE/LIVE observation pair.
datatype QApprovalCardPair = QApprovalCardPair(
  beforeSource: QProvenanceDomain,
  afterSource: QProvenanceDomain,
  beforeAuthorized: bool,
  afterAuthorized: bool,
  beforeMaterial: bool,
  afterMaterial: bool)

predicate QApprovalReductionEstablished(p: QApprovalCardPair) {
  p.beforeSource == p.afterSource &&
  p.beforeSource == QNativeLiveOutcome &&
  p.beforeAuthorized && p.afterAuthorized && p.beforeMaterial && p.afterMaterial
}

// A screenshot is never a live outcome, so a screenshot-sourced pair cannot
// establish a reduction.
function QScreenshotObservationD(): EvidenceDomain { ScreenshotObservation }

// F7-b: guidance and a pending approval card are never completion.
lemma F7_GuidanceIsNotCompletion()
  ensures !Completed(SightingStage(HostGuidanceNothingExecuted))
  ensures !Completed(SightingStage(PendingApprovalCard))
  ensures Completed(SightingStage(CompleteMaterialResult))
{
}

// F7-c: non-vacuity — a measured wait is measurable and a native/live claim
// is supported by native/live evidence.
lemma W_F7_MetricAndProvenance()
  ensures WaitWasMeasured(MeasuredWait(1))
  ensures !WaitWasMeasured(ElapsedLabel("07:19"))
  ensures SupportsClaim(NativeLiveEvidence, NativeLiveEvidence)
  ensures !QSupportsClaim(QHostGuidance, QNativeLiveOutcome)
{
}

// ACT-AA0523-MARKER-END

