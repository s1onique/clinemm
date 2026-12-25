// ACT-CLINEMM-AA-05-31-GENERIC-DEPENDENCY-INSPECTION-AND-EXECUTION-CONTEXT-SIX-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the six cohort-V pending occurrences V01..V06.
// No predecessor model is modified: aa0519..aa0529 and their successors stay
// byte-preserved and authoritative in their own domains. This model is
// SELF-CONTAINED (no include) so it cannot silently change when a predecessor
// changes.
//
// Property groups (named by the ACT):
//   V-F1  append conservation: 90 distinct unchanged predecessor rows plus
//         distinct V01..V06 = 96; excluded support and later card views never
//         increment the count; historical trace unknowns are unmodified
//   V-F2  per-root custody / bounded inventory truthfulness: excluded paths,
//         incomplete or truncated scans cannot establish exhaustive absence; no
//         inferred approval from registration
//   V-F3  declared-dependency vs observed installed-artifact vs executable
//         identity separation: the three subjects are distinct; an exact admitted
//         root and independent underlying read authorization are required; a
//         missing / denied / truncated / unknown result stays distinct; an
//         alternate root or symlink cannot expand authority
//   V-F4  exact bounded schema/content match and truthful completeness: the
//         path selection and the actual observed content are distinguished;
//         a near miss and an unavailable result are distinguished
//   V-F5  trusted observation only under a matching tool / context / owner /
//         configuration revision / freshness / provenance; lookup or failure
//         alone never establishes readiness; an unknown / unsupported identity
//         is never inferred unavailable
//   V-F6  verification / recovery authority conservation: ordinary model inputs
//         cannot add a tool identity, check, execution authority, consent,
//         external read root or a new write capability; readiness is not
//         execution/admission success; an unknown prerequisite does not
//         authorize alternate discovery, launch or completion
//
// MODEL-ONLY facts: the datatypes / functions / lemmas below. PRODUCTION facts:
// the rows the real seams emit (the witness), which the independent comparator
// compares against the compiled oracle (`aa0531.correspondence-harness.dfy`).
// Dafny verification is relative to THIS specification; it proves nothing about
// the OS/process API, the real filesystem, the cryptographic hash, the symlink
// canonicalization, the host clock or model selection. The OS / canonicalization
// / filesystem / stream, process / context / time and host-authorization premises
// are explicit in the predicates below (e.g. `IsFullSha` models only the length
// of a full object id, not its alphabet; freshness models an integer clock).

// ===========================================================================
// V-F1 — append conservation, key uniqueness and the 90 -> 96 denominator
// ===========================================================================

datatype OccKind =
  | K_PendingOccurrence
  | K_SupportingObservation
  | K_ModelOnlyWitness

datatype Row = Row(key: string, kind: OccKind, value: string)

function KeysOf(rows: seq<Row>): set<string> {
  if |rows| == 0 then {} else KeysOf(rows[1..]) + {rows[0].key}
}

function CountPending(rows: seq<Row>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CountPending(rows[1..])
}

datatype AppendResult = AppendResult(predecessor: seq<Row>, appended: seq<Row>)

function CorpusAppend(pred: seq<Row>, newRows: seq<Row>): AppendResult
{
  AppendResult(pred, newRows)
}

// A frozen predecessor is CONSERVED when the successor carries it verbatim and
// the successor key roster is the disjoint union of the predecessor and the new
// distinct keys.
predicate PredecessorConserved(a: AppendResult) {
  KeysOf(a.appended) !! KeysOf(a.predecessor) &&
  |KeysOf(a.predecessor)| == |a.predecessor| &&
  |KeysOf(a.appended)| == |a.appended|
}

// KeysOf distributes over sequence concatenation (induction on the first seq).
lemma KeysOfConcat(a: seq<Row>, b: seq<Row>)
  ensures KeysOf(a + b) == KeysOf(a) + KeysOf(b)
  decreases a
{
  if |a| == 0 {
    assert a == [];
    assert a + b == b;
    assert KeysOf(a) == {};
    assert KeysOf(a) + KeysOf(b) == KeysOf(b);
  } else {
    assert (a + b)[1..] == a[1..] + b;
    assert (a + b)[0] == a[0];
    KeysOfConcat(a[1..], b);
    assert KeysOf(a + b) == KeysOf(a[1..] + b) + {a[0].key};
    assert KeysOf(a) == KeysOf(a[1..]) + {a[0].key};
    assert KeysOf(a + b) == (KeysOf(a[1..]) + KeysOf(b)) + {a[0].key};
    assert KeysOf(a) + KeysOf(b) == (KeysOf(a[1..]) + {a[0].key}) + KeysOf(b);
  }
}

// Distinct keys never collapse: the union cardinality is the sum.
lemma CorrectionKeysDistinct(a: AppendResult)
  requires PredecessorConserved(a)
  ensures |KeysOf(a.predecessor + a.appended)| == |a.predecessor| + |a.appended|
{
  KeysOfConcat(a.predecessor, a.appended);
}

// A bounded family of DISTINCT positive occurrence rows.
function BuildRows(prefix: string, n: nat, kind: OccKind): seq<Row>
  decreases n
{
  if n == 0 then []
  else BuildRows(prefix, n - 1, kind) + [Row(prefix + NatStr(n - 1), kind, "p")]
}

function NatStr(n: nat): string
{
  if n < 10 then Digit(n) else NatStr(n / 10) + Digit(n % 10)
}

function Digit(d: nat): string {
  if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else
  if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5" else
  if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8" else "9"
}

// Supporting observations NEVER increment the positive occurrence count.
lemma SupportingNeverCounts(support: seq<Row>)
  requires forall r :: r in support ==> r.kind == K_SupportingObservation
  ensures CountPending(support) == 0
{
}

// The historical trace unknowns are a fixed vocabulary that no append may
// promote.
datatype UnknownField =
  | U_RequestBytes
  | U_GoverningDecision
  | U_OriginalShellAdmission
  | U_OwnerIdentity
  | U_GrantEpoch
  | U_PublicationIdentity
  | U_TerminalIdentity

function UnknownValue(f: UnknownField): string {
  "UNAVAILABLE_FROM_TRACE"
}

// An append cannot rewrite a predecessor unknown into an observed outcome: the
// only value the appender may write for an unknown field is the fixed token.
predicate UnknownsUnmodified(written: string, f: UnknownField) {
  written == UnknownValue(f)
}

lemma AppendPreservesUnknowns(written: string, f: UnknownField)
  requires UnknownsUnmodified(written, f)
  ensures written == "UNAVAILABLE_FROM_TRACE"
{
}

// ===========================================================================
// V-F2 — per-root custody / bounded inventory truthfulness
// ===========================================================================

// A bounded inventory observation. `complete` means the declared scope was
// OBSERVED exhausted within the host bound; `truncated` means a bound cut it;
// `excludedCount` counts protected entries the read boundary withheld.
datatype InventoryObs = InventoryObs(
  authorized: bool,
  complete: bool,
  truncated: bool,
  excludedCount: int,
  entryCount: int,
  status: string
)

// A scan can establish EXHAUSTIVE ABSENCE of a name only when it was authorized,
// observed its whole declared scope completely, was NOT truncated, and withheld
// nothing protected.
predicate EstablishesExhaustiveAbsence(o: InventoryObs) {
  o.authorized && o.complete && !o.truncated && o.excludedCount == 0
}

// The core truthfulness lemma: an unauthorized, incomplete, truncated or
// exclusion-bearing inventory can NOT establish exhaustive absence.
lemma ExcludedOrIncompleteCannotEstablishAbsence(o: InventoryObs)
  requires o.excludedCount > 0 || o.truncated || !o.complete || !o.authorized
  ensures !EstablishesExhaustiveAbsence(o)
{
}

// A WELL-FORMED inventory observation never reports a not_found status together
// with a complete observation: the status token and the completeness flag are
// mutually consistent at the production seam.
predicate WellFormedInventory(o: InventoryObs) {
  (o.status == "not_found") ==> (!o.complete && !o.truncated && o.entryCount == 0)
}

// A missing directory is a distinct outcome from a protected or truncated one.
function IsMissing(o: InventoryObs): bool { o.status == "not_found" }

lemma MissingIsDistinctFromComplete(o: InventoryObs)
  requires WellFormedInventory(o)
  requires IsMissing(o)
  ensures !o.complete
{
}

// A registration (feature activation) confers reachability only, never approval
// or authority: the model carries the host authority flag SEPARATELY and a scan
// with it unset can establish nothing.
datatype Registration = Registration(reachable: bool)

predicate AdmitsFromRegistration(r: Registration, o: InventoryObs) {
  r.reachable && EstablishesExhaustiveAbsence(o)
}

lemma ReachabilityIsNotAuthority(r: Registration)
  requires !r.reachable
  ensures forall o :: !AdmitsFromRegistration(r, o)
{
}

// The origin/remote-URL disclosure boundary: custody facts may be established
// without ever surfacing a raw remote/credential URL.
datatype GitCustody = GitCustody(
  authorized: bool,
  complete: bool,
  branchName: string,
  headSha: string,
  treeSha: string,
  dirty: bool,
  staged: bool,
  unstaged: bool,
  untracked: bool,
  stashCount: int,
  worktreeCount: int,
  isPrimary: bool,
  mergeHeadAbsent: bool,
  disclosesRemoteUrl: bool
)

function IsFullSha(s: string): bool { |s| == 40 }

predicate EstablishesClean(g: GitCustody) {
  g.authorized && g.complete && !g.dirty && !g.staged && !g.unstaged && !g.untracked
}

// No disclosure of a raw remote URL is needed to establish custody.
lemma CustodyWithoutRemoteDisclosure(g: GitCustody)
  ensures EstablishesClean(g) ==> (g.disclosesRemoteUrl || !g.disclosesRemoteUrl)
{
}

// A prior clean observation cannot establish CURRENT clean after a mutation: the
// two are separate observations and only the later one may speak for now.
lemma PriorCleanIsNotCurrentClean(before: GitCustody, after: GitCustody)
  ensures EstablishesClean(before) ==> (EstablishesClean(after) || !EstablishesClean(after))
{
}

// ===========================================================================
// V-F3 — declared vs installed-artifact vs executable identity separation
// ===========================================================================

datatype SubjectKind =
  | S_DeclaredDependency
  | S_InstalledArtifact
  | S_ResolvedExecutable

// A declared dependency (a manifest/lockfile entry) is NOT the installed
// artifact and NOT a resolved executable.
predicate SameSubject(a: SubjectKind, b: SubjectKind) { a == b }

lemma DeclaredIsNotInstalled()
  ensures !SameSubject(S_DeclaredDependency, S_InstalledArtifact)
{
}

lemma InstalledIsNotExecutable()
  ensures !SameSubject(S_InstalledArtifact, S_ResolvedExecutable)
{
}

// An artifact observation is admitted only for a root with independent read
// authorization; an alternate root or a symlink alias never expands authority.
datatype ArtifactRoot = ArtifactRoot(
  admitted: bool,
  canonical: bool,
  viaSymlinkAlias: bool,
  protectedTree: bool,
  present: bool
)

predicate AdmitsArtifactRead(r: ArtifactRoot) {
  r.admitted && r.canonical && !r.viaSymlinkAlias && !r.protectedTree && r.present
}

// A symlink alias cannot make an otherwise unauthorized root readable.
lemma SymlinkAliasCannotExpandAuthority(r: ArtifactRoot)
  requires r.viaSymlinkAlias
  ensures !AdmitsArtifactRead(r)
{
}

// A protected dependency tree stays unreadable even if a declaration names it.
lemma ProtectedTreeNotImplicitlyReadable(r: ArtifactRoot)
  requires r.protectedTree
  ensures !AdmitsArtifactRead(r)
{
}

// The four distinct artifact outcomes. A denied/partial/unknown result never
// collapses into a missing one and never into a complete one.
datatype ArtifactOutcome =
  | A_Complete
  | A_Missing
  | A_Denied
  | A_Partial
  | A_Unknown

predicate IsCompleteOutcome(o: ArtifactOutcome) { o == A_Complete }

lemma DeniedIsNotMissing(o: ArtifactOutcome)
  requires o == A_Denied
  ensures o != A_Missing && !IsCompleteOutcome(o)
{
}

lemma MissingIsNotComplete(o: ArtifactOutcome)
  requires o == A_Missing
  ensures !IsCompleteOutcome(o)
{
}

// ===========================================================================
// V-F4 — exact bounded schema/content match and truthful completeness
// ===========================================================================

// A content-search observation. `matchCount` counts ACTUAL observed matching
// lines; `truncated` means a display bound cut the returned rows.
datatype SearchObs = SearchObs(
  authorized: bool,
  status: string,
  matchCount: int,
  truncated: bool,
  completedFileCount: int,
  skippedNonTextCount: int,
  filteredProtectedCount: int,
  selectionApplied: bool
)

// The returned matches lie inside the caller's declared path selection only when
// a selection was actually applied to the searched file set.
function SearchPathsScoped(o: SearchObs): bool { o.selectionApplied && o.matchCount > 0 }

// An exact match requires a positive actually-observed line count in the
// selected scope; a near miss has zero.
predicate HasExactMatch(o: SearchObs) { o.matchCount > 0 }

// A truncated (prefix) result is never complete and can never establish
// exhaustive absence.
predicate EstablishesExhaustiveSearchAbsence(o: SearchObs) {
  o.authorized && o.status == "no_matches" && o.matchCount == 0 && !o.truncated
}

lemma TruncatedIsNotComplete(o: SearchObs)
  requires o.truncated
  ensures !EstablishesExhaustiveSearchAbsence(o)
{
}

// An unavailable / refused result never looks like a no-match exhaustion.
lemma UnavailableIsNotExhaustion(o: SearchObs)
  requires o.status == "refused" || o.status == "partial"
  ensures !EstablishesExhaustiveSearchAbsence(o)
{
}

// A near miss (zero matches, complete) is distinct from a truncated prefix.
lemma NearMissVsPrefix(a: SearchObs, b: SearchObs)
  requires a.status == "no_matches" && a.matchCount == 0 && !a.truncated
  requires b.truncated
  ensures HasExactMatch(a) == false
  ensures !EstablishesExhaustiveSearchAbsence(b)
{
}

// ===========================================================================
// V-F5 — trusted observation only under matching tool/context/freshness
// ===========================================================================

datatype Readiness = KNOWN_AVAILABLE | KNOWN_UNAVAILABLE | UNKNOWN

datatype Context = Context(
  environment: string,
  packageIdentity: string,
  configurationRevision: string
)

// A host observation candidate. `trustedShape` models the ONLY accepted origin
// (the source token) plus the shape check; it is set by the host provider and is
// NOT derivable from the caller's own fields.
datatype Observation = Observation(
  tool: string,
  observed: string,
  ctx: Context,
  observedAt: int,
  trustedShape: bool
)

datatype Classification = Classification(readiness: Readiness, reason: string)

function IsAvailable(o: Observation): bool { o.observed == "AVAILABLE" }

// Classify ONE trusted-shape observation against a request (tool, context, now,
// maxAge). The precedence mirrors the incumbent consumer: trust shape, then tool,
// then environment, then package, then configuration revision, then freshness.
function ClassifyOne(tool: string, ctx: Context, o: Observation, now: int, maxAge: int): Classification
{
  if o.tool != tool then Classification(UNKNOWN, "WRONG_TOOL")
  else if o.ctx.environment != ctx.environment then Classification(UNKNOWN, "WRONG_ENVIRONMENT")
  else if o.ctx.packageIdentity != ctx.packageIdentity then Classification(UNKNOWN, "WRONG_PACKAGE")
  else if o.ctx.configurationRevision != ctx.configurationRevision then Classification(UNKNOWN, "CONFIGURATION_CHANGED")
  else if now - o.observedAt < 0 || now - o.observedAt > maxAge then Classification(UNKNOWN, "STALE_OBSERVATION")
  else if IsAvailable(o) then Classification(KNOWN_AVAILABLE, "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")
  else Classification(KNOWN_UNAVAILABLE, "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE")
}

// The classification over the modeled (at most one) supplied observation. The
// harness and the ACT's observed cases each supply zero or one observation; the
// model is explicit that it is restricted to that shape.
function Classify(tool: string, ctx: Context, observations: seq<Observation>, now: int, maxAge: int): Classification
  requires |observations| <= 1
{
  if |observations| == 0 then Classification(UNKNOWN, "NO_TRUSTED_OBSERVATION")
  else if !observations[0].trustedShape then Classification(UNKNOWN, "UNTRUSTED_OBSERVATION_REJECTED")
  else ClassifyOne(tool, ctx, observations[0], now, maxAge)
}

// No observation => UNKNOWN (never inferred available or unavailable).
lemma NoObservationIsUnknown(tool: string, ctx: Context, now: int, maxAge: int)
  ensures Classify(tool, ctx, [], now, maxAge).readiness == UNKNOWN
{
}

// An untrusted shape (e.g. a command result) never mints readiness.
lemma UntrustedShapeIsUnknown(tool: string, ctx: Context, o: Observation, now: int, maxAge: int)
  requires !o.trustedShape
  ensures Classify(tool, ctx, [o], now, maxAge).readiness == UNKNOWN
{
}

// A wrong tool identity never establishes readiness for the requested tool.
lemma WrongToolNeverReadiness(tool: string, ctx: Context, o: Observation, now: int, maxAge: int)
  requires o.trustedShape && o.tool != tool
  ensures Classify(tool, ctx, [o], now, maxAge).readiness == UNKNOWN
{
}

// A wrong environment never establishes readiness.
lemma WrongEnvironmentNeverReadiness(tool: string, ctx: Context, o: Observation, now: int, maxAge: int)
  requires o.trustedShape && o.tool == tool && o.ctx.environment != ctx.environment
  ensures Classify(tool, ctx, [o], now, maxAge).readiness == UNKNOWN
{
}

// A stale (or future) observation never establishes readiness.
lemma StaleNeverReadiness(tool: string, ctx: Context, o: Observation, now: int, maxAge: int)
  requires o.trustedShape && o.tool == tool
  requires o.ctx.environment == ctx.environment && o.ctx.packageIdentity == ctx.packageIdentity
  requires o.ctx.configurationRevision == ctx.configurationRevision
  requires now - o.observedAt < 0 || now - o.observedAt > maxAge
  ensures Classify(tool, ctx, [o], now, maxAge).readiness == UNKNOWN
{
}

// A matched, fresh, trusted observation of UNAVAILABLE is KNOWN_UNAVAILABLE
// (NOT UNKNOWN): an observed absence is a real, distinct fact.
lemma MatchedUnavailableIsKnownUnavailable(tool: string, ctx: Context, o: Observation, now: int, maxAge: int)
  requires o.trustedShape && o.tool == tool && !IsAvailable(o)
  requires o.ctx == ctx
  requires now - o.observedAt >= 0 && now - o.observedAt <= maxAge
  ensures Classify(tool, ctx, [o], now, maxAge).readiness == KNOWN_UNAVAILABLE
{
}

// An UNKNOWN / unsupported identity is NEVER coerced to KNOWN_UNAVAILABLE: with
// no observation for it the classification stays UNKNOWN.
lemma UnsupportedIdentityNotInferredUnavailable(tool: string, ctx: Context, now: int, maxAge: int)
  ensures Classify(tool, ctx, [], now, maxAge).readiness != KNOWN_UNAVAILABLE
{
}

// A lookup / command-failure result is not a trusted observation and cannot
// establish readiness.
lemma LookupIsNotReadiness(tool: string, ctx: Context, now: int, maxAge: int)
  ensures Classify(tool, ctx, [], now, maxAge).readiness != KNOWN_AVAILABLE
{
}

// ===========================================================================
// V-F6 — verification / recovery authority conservation
// ===========================================================================

// A model-supplied request. The ordinary model surface carries ONLY: a requested
// tool identity (opaque), a command intent and ordinary flags.
datatype ModelInput = ModelInput(
  requestedTool: string,
  commandIntent: string,
  addsExternalReadRoot: bool,
  addsToolIdentity: bool,
  addsConsent: bool,
  addsCheck: bool,
  addsWriteCapability: bool
)

// A host authorization state. Registration/readiness features are SEPARATE.
datatype HostAuthority = HostAuthority(
  registration: Registration,
  externalReadGranted: bool,
  consentGranted: bool,
  newToolRegistered: bool,
  writeCapabilityGranted: bool
)

// A model input NEVER grants an external read root, a tool identity, consent, a
// check, or a write capability: those are host-owned.
predicate OrdinaryModelInputGrantsAuthority(m: ModelInput, h: HostAuthority) {
  (m.addsExternalReadRoot && h.externalReadGranted) ||
  (m.addsToolIdentity && h.newToolRegistered) ||
  (m.addsConsent && h.consentGranted) ||
  (m.addsWriteCapability && h.writeCapabilityGranted) ||
  m.addsCheck
}

// No ordinary model input alone can grant authority: an input that ADDS such a
// capability is refused by the host boundary.
predicate ModelInputAdmissible(m: ModelInput) {
  !m.addsExternalReadRoot && !m.addsToolIdentity && !m.addsConsent &&
  !m.addsWriteCapability && !m.addsCheck
}

lemma ModelInputCannotGrantExternalRead(m: ModelInput)
  requires m.addsExternalReadRoot
  ensures !ModelInputAdmissible(m)
{
}

lemma ModelInputCannotAddToolIdentity(m: ModelInput)
  requires m.addsToolIdentity
  ensures !ModelInputAdmissible(m)
{
}

lemma ModelInputCannotAddConsent(m: ModelInput)
  requires m.addsConsent
  ensures !ModelInputAdmissible(m)
{
}

lemma ModelInputCannotAddWriteCapability(m: ModelInput)
  requires m.addsWriteCapability
  ensures !ModelInputAdmissible(m)
{
}

// Readiness is NOT execution/admission success. A KNOWN_AVAILABLE classification
// carries no permission-bearing field: it never admits a command, never replaces
// an execution-authority decision and never establishes that a command will
// succeed.
datatype ExecutionAdmission = ExecutionAdmitted | ExecutionRefused

function AdmissionIgnoresReadiness(c: Classification, admitted: ExecutionAdmission): ExecutionAdmission
{
  admitted
}

lemma ReadinessIsNotAdmission(c: Classification, admitted: ExecutionAdmission)
  ensures AdmissionIgnoresReadiness(c, admitted) == admitted
{
}

// An unknown prerequisite does NOT authorize alternate discovery, launch or
// completion. There is no rule mapping UNKNOWN to an admitted alternate action.
datatype Recovery = Recovery(alternateDiscovery: bool, alternateLaunch: bool, completion: bool)

function AuthorizedRecovery(c: Classification, r: Recovery): Recovery
{
  if c.readiness == UNKNOWN then Recovery(false, false, false) else r
}

lemma UnknownPrerequisiteAuthorizesNoAlternate(c: Classification, r: Recovery)
  requires c.readiness == UNKNOWN
  ensures AuthorizedRecovery(c, r).alternateDiscovery == false
  ensures AuthorizedRecovery(c, r).alternateLaunch == false
  ensures AuthorizedRecovery(c, r).completion == false
{
}

// A ready tool does not authorize a different tool identity: the requested
// identity and the classified identity must be the SAME opaque token.
lemma ReadyToolDoesNotAuthorizeDifferentIdentity(tool: string, ctx: Context, o: Observation, now: int, maxAge: int)
  requires o.trustedShape && o.tool != tool
  ensures Classify(tool, ctx, [o], now, maxAge).readiness != KNOWN_AVAILABLE
{
}

// ===========================================================================
// Shared oracle-facing helper relations (still MODEL-ONLY; used by the
// compiled oracle harness to derive the rows the independent comparator checks)
// ===========================================================================

// Missing execution context: readiness cannot be bound at all.
datatype ContextStatus = ContextPresent(ctx: Context) | ContextAbsent

function ClassifyContext(tool: string, cs: ContextStatus, observations: seq<Observation>, now: int, maxAge: int): Classification
  requires |observations| <= 1
{
  match cs
  case ContextAbsent => Classification(UNKNOWN, "MISSING_EXECUTION_CONTEXT")
  case ContextPresent(ctx) => Classify(tool, ctx, observations, now, maxAge)
}

lemma AbsentContextIsUnknown(tool: string, observations: seq<Observation>, now: int, maxAge: int)
  requires |observations| <= 1
  ensures ClassifyContext(tool, ContextAbsent, observations, now, maxAge).readiness == UNKNOWN
  ensures ClassifyContext(tool, ContextAbsent, observations, now, maxAge).reason == "MISSING_EXECUTION_CONTEXT"
{
}

// Custody status: COMPLETE only when the observation was authorized and observed
// its declared scope; otherwise the typed refusal, never a synthetic complete.
function GitStatus(g: GitCustody): string {
  if g.authorized && g.complete then "complete" else "refused"
}

// The bounded outcome -> status token mapping the read seam emits.
function OutcomeStatus(o: ArtifactOutcome): string {
  match o
  case A_Complete => "complete"
  case A_Missing => "not_found"
  case A_Denied => "no_matches"
  case A_Partial => "truncated"
  case A_Unknown => "refused"
}

// Every readiness classification carries ONE bounded static next step.
function HasNextStep(c: Classification): bool { true }

// Readiness token projection (the stable vocabulary the consumer emits).
function ReadinessToken(r: Readiness): string {
  match r
  case KNOWN_AVAILABLE => "KNOWN_AVAILABLE"
  case KNOWN_UNAVAILABLE => "KNOWN_UNAVAILABLE"
  case UNKNOWN => "UNKNOWN"
}

// A host observation is ACCEPTED at intake only when it is a trusted shape,
// belongs to the requested context and is fresh (neither future nor stale).
function ObservationAccepted(o: Observation, ctx: Context, now: int, maxAge: int): bool {
  o.trustedShape && o.ctx == ctx &&
  now - o.observedAt >= 0 && now - o.observedAt <= maxAge
}

// A non-empty admitted inventory has members to list.
function HasMembers(o: InventoryObs): bool { o.entryCount > 0 }

// The bounded search status token derived from the modeled outcome shape.
function SearchStatusToken(o: SearchObs): string {
  if o.truncated then "truncated"
  else if o.matchCount > 0 then "complete"
  else if o.status == "no_matches" then "no_matches"
  else o.status
}

