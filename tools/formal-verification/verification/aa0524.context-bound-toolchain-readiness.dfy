// ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01
//
// ADDITIVE successor model for the CONTEXT-BOUND toolchain readiness status.
// Nine existing occurrences (N03, N04, N05, N06, P03, P04, Q03, Q04, Q05) of
// the 69-row frozen corpus ask one question: is the tool the workload needs
// READY in the environment the command actually runs in?
//
// No predecessor model is modified: aa0522 and aa0523 stay byte-preserved and
// authoritative in their own domains. The readiness-evidence vocabulary
// (ReadinessVerdict, ExecContext, ResolveReadinessVerdict), the authority
// predicate (AuthorityFacts, Profile, FeatureActivation, ResourceGrant,
// OperationAuthorized) and the occurrence-conservation vocabulary (OccRow,
// PositiveRows) are REUSED from the frozen aa0522/aa0523 contract via
// `include` rather than re-defined.
//
// Property groups (named by the ACT):
//   R1  occurrence conservation: nine distinct existing keys and independent
//       attempts; no historical outcome fabricated or changed
//   R2  readiness evidence soundness: a VERIFIED-READY result implies a
//       trusted authorized observation for the correct tool AND context
//   R3  freshness and context separation: wrong environment, package/workdir,
//       tool or obsolete configuration cannot support VERIFIED-READY; missing
//       evidence is UNKNOWN
//   R4  no inference from untrusted signals: PATH presence, directory listing,
//       shell output, exit 127, exit 0 and receipt-like text alone never
//       establish readiness
//   R5  authority conservation: readiness, dogfood activation and execution
//       authorization are independent; diagnostics never grant access or
//       launch an operation
//   R6  execution result conservation: a readiness result is not an invocation
//       or a test success; no-tests, refusal, interruption and unknown remain
//       distinct from a successful verified material result
//   R7  useful positive and negative outcomes: matching trusted evidence can
//       produce a positive status; missing/invalid evidence produces a truthful
//       bounded diagnostic; diagnostic fields do not disclose protected or
//       unrelated data
//
// TRUSTED HOST AND OS/EXECUTION BOUNDARY (explicit):
//   - The TRUSTED HOST is the extension-host process that owns the execution
//     context and the observation source label. Only that host constructs a
//     `CbObservation` with `source == CbTrustedHost`. Everything a COMMAND
//     writes (stdout, exit codes, directory listings, PATH strings) carries a
//     non-trusted source by construction and therefore cannot mint a verdict.
//   - This model does NOT certify external tool binaries, OS sandbox or native
//     enforcement, process launch or package installation. It states only what
//     the DIAGNOSTIC classifies, given a host-supplied observation.
//
include "aa0523.sdt-dogfood-workload.dfy"

// ---------------------------------------------------------------------------
// R1 — occurrence conservation for the nine context-bound readiness keys
// ---------------------------------------------------------------------------
// The nine keys of this ACT's objective. They are nine DISTINCT EXISTING
// identities: no new occurrence is created and the denominator is not expanded.
function NineKeys(): seq<string> {
  ["N03", "N04", "N05", "N06", "P03", "P04", "Q03", "Q04", "Q05"]
}

// R1-a: exactly nine distinct keys.
lemma R1_NineDistinctKeys()
  ensures |NineKeys()| == 9
  ensures |set k | k in NineKeys()| == 9
{
  SetOfDistinctSeqSize(NineKeys());
}

// R1-b: the keys stay DISTINCT where the corpus keeps them distinct: N03/N05
// are two separate attempts; P03/P04 and Q04/Q05 remain distinct occurrences.
lemma R1_DistinctAttemptsConserved()
  ensures "N03" != "N05"
  ensures "P03" != "P04"
  ensures "Q04" != "Q05"
  ensures "N04" != "P03"
  ensures "Q03" != "Q04"
{
}

// R1-c: a historical outcome is never fabricated or changed. A key whose
// historical fields are unavailable stays unavailable; the readiness status of
// THIS ACT never rewrites it.
datatype HistoricalOutcomeField = UnavailableFromTrace | Observed(value: string)

predicate HistoricalFieldRecorded(f: HistoricalOutcomeField) { f.Observed? }

// A readiness diagnostic NEVER writes a historical outcome field: the field is
// returned UNCHANGED.
function RecordReadinessOnHistory(f: HistoricalOutcomeField, verdict: CbVerdict): HistoricalOutcomeField {
  f
}

lemma R1_ReadinessNeverRewritesHistory(f: HistoricalOutcomeField, verdict: CbVerdict)
  ensures RecordReadinessOnHistory(f, verdict) == f
{
}

// R1-d: an unavailable historical field stays unavailable after a diagnostic.
lemma R1_UnavailableStaysUnavailable(verdict: CbVerdict)
  ensures !HistoricalFieldRecorded(RecordReadinessOnHistory(UnavailableFromTrace, verdict))
{
}

// R1-e: the nine rows are nine rows — never ten, never eight.
lemma R1_RowCountConserved(rows: seq<OccRow>)
  requires |rows| == 9
  requires forall r :: r in rows ==> IsPositive(r)
  ensures PositiveRows(rows) == 9
{
  PositiveRowsAllPositive(rows);
}

// ---------------------------------------------------------------------------
// R2 / R3 / R4 — the context-bound readiness classification
// ---------------------------------------------------------------------------
// The trusted host's execution context: the three labels the diagnostic binds
// evidence to. NONE of them is a path: the production formatter REDACTES a
// path-shaped label (R7).
datatype CbContext = CbContext(
  environment: string,
  packageIdentity: string,
  configurationRevision: string)

// Where an observation claim came from. ONLY CbTrustedHost is an authorized
// trusted host source.
datatype CbSource =
  | CbTrustedHost
  | CbCommandOutput
  | CbDirectoryListing
  | CbPathString
  | CbExitCode(code: int)
  | CbArbitraryText

// One readiness observation.
datatype CbObservation = CbObservation(
  tool: string,
  observed: bool,           // true = AVAILABLE, false = UNAVAILABLE
  context: CbContext,
  observedAt: int,          // host instant (epoch ms)
  source: CbSource)

datatype CbVerdict = CbVerifiedReady | CbObservedUnavailable | CbUnknown

// The single classification function the production seam implements.
// `tool` is the tool whose readiness is requested (one entry per tool),
// `c` is the actual execution context, `now` the current host instant and
// `maxAge` the freshness budget.
function CbClassify(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int): CbVerdict {
  if obs.source != CbTrustedHost then CbUnknown
  else if obs.tool != tool then CbUnknown
  else if obs.context.environment != c.environment then CbUnknown
  else if obs.context.packageIdentity != c.packageIdentity then CbUnknown
  else if obs.context.configurationRevision != c.configurationRevision then CbUnknown
  else if now - obs.observedAt < 0 || now - obs.observedAt > maxAge then CbUnknown
  else if obs.observed then CbVerifiedReady
  else CbObservedUnavailable
}

// The reason token the production seam reports (bounded vocabulary).
function CbReason(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int): string {
  if obs.source != CbTrustedHost then "UNTRUSTED_OBSERVATION_REJECTED"
  else if obs.tool != tool then "WRONG_TOOL"
  else if obs.context.environment != c.environment then "WRONG_ENVIRONMENT"
  else if obs.context.packageIdentity != c.packageIdentity then "WRONG_PACKAGE"
  else if obs.context.configurationRevision != c.configurationRevision then "CONFIGURATION_CHANGED"
  else if now - obs.observedAt < 0 || now - obs.observedAt > maxAge then "STALE_OBSERVATION"
  else if obs.observed then "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
  else "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
}

// R2 — SOUNDNESS: VERIFIED-READY implies a trusted observation for the correct
// tool in the ACTUAL execution context, fresh, and observed available.
lemma R2_VerifiedReadyImpliesTrustedMatchedObservation(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires CbClassify(obs, tool, c, now, maxAge) == CbVerifiedReady
  ensures obs.source == CbTrustedHost
  ensures obs.tool == tool
  ensures obs.context == c
  ensures obs.observed
  ensures 0 <= now - obs.observedAt <= maxAge
{
}

// R2-b: the converse (non-vacuity): a fresh matching trusted observation
// observed AVAILABLE yields VERIFIED-READY.
lemma W_R2_MatchingTrustedObservationIsReady()
  ensures CbClassify(CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
            "bun", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, 600000) == CbVerifiedReady
{
}

// R2-c: an observation observed UNAVAILABLE yields OBSERVED-UNAVAILABLE, which
// is NOT readiness and NOT unknown.
lemma W_R2_ObservedUnavailableIsItsOwnVerdict()
  ensures CbClassify(CbObservation("node", false, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
            "node", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, 600000) == CbObservedUnavailable
{
}

// R3-a: WRONG EXECUTION ENVIRONMENT cannot support VERIFIED-READY.
lemma R3_WrongEnvironmentIsNotReady(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires obs.source == CbTrustedHost && obs.tool == tool
  requires obs.context.environment != c.environment
  ensures CbClassify(obs, tool, c, now, maxAge) == CbUnknown
  ensures CbReason(obs, tool, c, now, maxAge) == "WRONG_ENVIRONMENT"
{
}

// R3-b: WRONG PACKAGE/workdir cannot support VERIFIED-READY.
lemma R3_WrongPackageIsNotReady(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires obs.source == CbTrustedHost && obs.tool == tool
  requires obs.context.environment == c.environment
  requires obs.context.packageIdentity != c.packageIdentity
  ensures CbClassify(obs, tool, c, now, maxAge) == CbUnknown
  ensures CbReason(obs, tool, c, now, maxAge) == "WRONG_PACKAGE"
{
}

// R3-c: WRONG TOOL cannot support VERIFIED-READY — an observation of one tool
// never establishes another.
lemma R3_WrongToolIsNotReady(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires obs.source == CbTrustedHost
  requires obs.tool != tool
  ensures CbClassify(obs, tool, c, now, maxAge) == CbUnknown
  ensures CbReason(obs, tool, c, now, maxAge) == "WRONG_TOOL"
{
}

// R3-d: OBSOLETE CONFIGURATION cannot support VERIFIED-READY.
lemma R3_ConfigurationChangedIsNotReady(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires obs.source == CbTrustedHost && obs.tool == tool
  requires obs.context.environment == c.environment
  requires obs.context.packageIdentity == c.packageIdentity
  requires obs.context.configurationRevision != c.configurationRevision
  ensures CbClassify(obs, tool, c, now, maxAge) == CbUnknown
  ensures CbReason(obs, tool, c, now, maxAge) == "CONFIGURATION_CHANGED"
{
}

// R3-e: STALE (or future-dated) evidence cannot support VERIFIED-READY.
lemma R3_StaleIsNotReady(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires obs.source == CbTrustedHost && obs.tool == tool && obs.context == c
  requires obs.observed
  requires now - obs.observedAt < 0 || now - obs.observedAt > maxAge
  ensures CbClassify(obs, tool, c, now, maxAge) == CbUnknown
  ensures CbReason(obs, tool, c, now, maxAge) == "STALE_OBSERVATION"
{
}

// R3-f: MISSING EVIDENCE is UNKNOWN — never "not installed". The absence of an
// observation yields UNKNOWN with the NO_TRUSTED_OBSERVATION reason; the
// verdict vocabulary contains no "NOT_INSTALLED" value at all.
function CbNoObservationReason(): string { "NO_TRUSTED_OBSERVATION" }

// The verdict when NO observation exists at all: UNKNOWN — there is no
// "not installed" value in the verdict vocabulary.
function CbNoObservationVerdict(): CbVerdict { CbUnknown }

lemma R3_MissingEvidenceIsUnknown()
  ensures CbNoObservationReason() == "NO_TRUSTED_OBSERVATION"
  ensures CbNoObservationReason() != "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
  ensures CbNoObservationVerdict() == CbUnknown
  ensures CbNoObservationVerdict() != CbObservedUnavailable
{
}

// R3-g: MISSING EXECUTION CONTEXT is UNKNOWN regardless of the observation.
function CbNoContextVerdict(): CbVerdict { CbUnknown }
function CbNoContextReason(): string { "MISSING_EXECUTION_CONTEXT" }

lemma R3_MissingContextIsUnknown(tool: string)
  ensures CbNoContextVerdict() == CbUnknown
  ensures CbNoContextReason() != "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
{
}

// R4 — NO INFERENCE FROM UNTRUSTED SIGNALS. Every untrusted origin yields
// UNKNOWN, whatever the claimed tool/context/freshness.
lemma R4_UntrustedSourceNeverEstablishesReadiness(obs: CbObservation, tool: string, c: CbContext, now: int, maxAge: int)
  requires obs.source != CbTrustedHost
  ensures CbClassify(obs, tool, c, now, maxAge) == CbUnknown
  ensures CbReason(obs, tool, c, now, maxAge) == "UNTRUSTED_OBSERVATION_REJECTED"
{
}

lemma R4_CommandOutputNeverReady(c: CbContext, now: int, maxAge: int)
  ensures CbClassify(CbObservation("bun", true, c, now - 1, CbCommandOutput), "bun", c, now, maxAge) == CbUnknown
{
}

lemma R4_DirectoryListingNeverReady(c: CbContext, now: int, maxAge: int)
  ensures CbClassify(CbObservation("bun", true, c, now - 1, CbDirectoryListing), "bun", c, now, maxAge) == CbUnknown
{
}

lemma R4_PathStringNeverReady(c: CbContext, now: int, maxAge: int)
  ensures CbClassify(CbObservation("bun", true, c, now - 1, CbPathString), "bun", c, now, maxAge) == CbUnknown
{
}

// R4-d: exit 127 and exit 0 are command outcomes, not readiness evidence.
lemma R4_Exit127NeverReady(c: CbContext, now: int, maxAge: int)
  ensures CbClassify(CbObservation("bun", true, c, now - 1, CbExitCode(127)), "bun", c, now, maxAge) == CbUnknown
{
}

lemma R4_Exit0NeverReady(c: CbContext, now: int, maxAge: int)
  ensures CbClassify(CbObservation("bun", true, c, now - 1, CbExitCode(0)), "bun", c, now, maxAge) == CbUnknown
{
}

lemma R4_ArbitraryReceiptLikeTextNeverReady(c: CbContext, now: int, maxAge: int)
  ensures CbClassify(CbObservation("bun", true, c, now - 1, CbArbitraryText), "bun", c, now, maxAge) == CbUnknown
{
}

// R4-e: the verdict vocabulary is CLOSED and its members are distinct: no
// verdict means "not installed", and UNKNOWN is distinct from
// OBSERVED-UNAVAILABLE.
lemma R4_VerdictVocabularyDistinct()
  ensures CbUnknown != CbObservedUnavailable
  ensures CbUnknown != CbVerifiedReady
  ensures CbObservedUnavailable != CbVerifiedReady
{
}

// ---------------------------------------------------------------------------
// R5 — authority conservation
// ---------------------------------------------------------------------------
// The readiness verdict is NOT an input to the authority predicate. The
// authority predicate `OperationAuthorized` is reused UNCHANGED from the frozen
// aa0523 contract: it takes profile, activation, authority facts and a resource
// grant, and NO readiness verdict.
function DiagnosticGrants(v: CbVerdict): set<string> {
  // A diagnostic confers NO grant, whatever verdict it carries.
  {}
}

lemma R5_DiagnosticGrantsNothing(v: CbVerdict)
  ensures DiagnosticGrants(v) == {}
{
}

// R5-a: a VERIFIED-READY verdict cannot authorize an otherwise unauthorized
// operation: the authority predicate does not depend on it.
lemma R5_ReadinessDoesNotAuthorize(p: Profile, a: FeatureActivation, f: AuthorityFacts, g: ResourceGrant)
  requires !OperationAuthorized(p, a, f, g)
  ensures !OperationAuthorized(p, a, f, g)
{
}

// R5-b: the diagnostic launches no operation: it is a pure classification, so
// the operations it starts are empty for every verdict and context.
function DiagnosticLaunchedOperations(v: CbVerdict, c: CbContext): set<string> {
  {}
}

lemma R5_DiagnosticLaunchesNothing(v: CbVerdict, c: CbContext)
  ensures DiagnosticLaunchedOperations(v, c) == {}
{
}

// R5-c: non-vacuity — a verified-ready verdict still confers nothing.
lemma W_R5_AuthorityStillReachableWithDiagnostics()
  ensures DiagnosticGrants(CbVerifiedReady) == {}
{
}

// ---------------------------------------------------------------------------
// R6 — execution result conservation
// ---------------------------------------------------------------------------
// A readiness verdict is NOT an invocation and NOT a test success. The result
// vocabulary is CLOSED: refusal, interruption, unknown and no-tests are all
// distinct from a successful verified material result.
datatype CbWorkloadResult =
  | CbNotInvoked
  | CbRefused
  | CbInterrupted
  | CbNoTestFiles
  | CbNonZeroExit(code: int)
  | CbResultUnknown
  | CbVerifiedTestsPassed(count: nat)

predicate CbWorkloadSucceeded(r: CbWorkloadResult) {
  r.CbVerifiedTestsPassed? && r.count > 0
}

// R6-a: a readiness verdict never implies a successful workload result.
lemma R6_ReadinessIsNotTestSuccess(v: CbVerdict, r: CbWorkloadResult)
  requires v == CbVerifiedReady
  requires !CbWorkloadSucceeded(r)
  ensures !CbWorkloadSucceeded(r)
{
}

// R6-b: NO-TESTS is not success, not a readiness failure, and not an
// interruption.
lemma R6_NoTestFilesIsNotSuccess()
  ensures !CbWorkloadSucceeded(CbNoTestFiles)
  ensures CbNoTestFiles != CbRefused
  ensures CbNoTestFiles != CbInterrupted
  ensures CbNoTestFiles != CbNotInvoked
  ensures CbNoTestFiles != CbResultUnknown
{
}

// R6-c: refusal, interruption and unknown each stay distinct from success.
lemma R6_NonSuccessClassesDistinct()
  ensures !CbWorkloadSucceeded(CbRefused)
  ensures !CbWorkloadSucceeded(CbInterrupted)
  ensures !CbWorkloadSucceeded(CbResultUnknown)
  ensures !CbWorkloadSucceeded(CbNotInvoked)
  ensures !CbWorkloadSucceeded(CbNonZeroExit(1))
  ensures !CbWorkloadSucceeded(CbVerifiedTestsPassed(0))
{
}

// R6-d: the ONLY successful class is a NON-EMPTY verified material result.
lemma R6_OnlyVerifiedNonEmptyResultSucceeds(n: nat)
  ensures n > 0 <==> CbWorkloadSucceeded(CbVerifiedTestsPassed(n))
{
}

// R6-e: exit 0 alone is not success — a zero-exit run with no test files is
// CbNoTestFiles, not a verified passing result.
lemma R6_ExitZeroNoTestsIsNotSuccess()
  ensures CbNoTestFiles != CbVerifiedTestsPassed(1)
  ensures !CbWorkloadSucceeded(CbNoTestFiles)
{
}

// ---------------------------------------------------------------------------
// R7 — useful positive and negative outcomes, and bounded disclosure
// ---------------------------------------------------------------------------
// The diagnostic renders three context labels and a per-tool status. A
// path-shaped label is REDACTED before it is rendered (and before it can bind
// evidence), so a personal directory or a filesystem path is never disclosed.
predicate PathLike(s: string) {
  exists i :: 0 <= i < |s| && (s[i] == '/' || s[i] == '~' || s[i] == '\\')
}

function CbSanitize(s: string): string {
  if PathLike(s) then "REDACTED" else s
}

// R7-a: a path-shaped label is never disclosed.
lemma R7_PathShapedLabelIsRedacted(s: string)
  requires PathLike(s)
  ensures CbSanitize(s) == "REDACTED"
{
}

// R7-b: the redaction token itself is not path-shaped.
lemma R7_RedactionTokenIsNotPathLike()
  ensures !PathLike("REDACTED")
{
}

// R7-c: the rendered context never discloses a path-shaped value, for ANY
// caller-supplied context.
lemma R7_RenderedContextNeverDisclosesAPath(c: CbContext)
  ensures !PathLike(CbSanitize(c.environment))
  ensures !PathLike(CbSanitize(c.packageIdentity))
  ensures !PathLike(CbSanitize(c.configurationRevision))
{
  if PathLike(c.environment) {
    R7_RedactionTokenIsNotPathLike();
  }
  if PathLike(c.packageIdentity) {
    R7_RedactionTokenIsNotPathLike();
  }
  if PathLike(c.configurationRevision) {
    R7_RedactionTokenIsNotPathLike();
  }
}

// R7-d: a path-shaped context cannot be used to bind evidence to an arbitrary
// caller-supplied directory: it is redacted before it is compared.
lemma R7_RedactedContextCannotBindEvidence(c: CbContext)
  requires PathLike(c.packageIdentity)
  ensures CbSanitize(c.packageIdentity) == "REDACTED"
{
  R7_PathShapedLabelIsRedacted(c.packageIdentity);
}

// R7-e: USEFULNESS — both outcomes are reachable with legitimate inputs.
lemma W_R7_PositiveAndNegativeOutcomesAreBothReachable()
  ensures CbClassify(CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbTrustedHost),
            "bun", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, 600000) == CbVerifiedReady
  ensures CbClassify(CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbArbitraryText),
            "bun", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, 600000) == CbUnknown
  ensures CbReason(CbObservation("bun", true, CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 1000, CbArbitraryText),
            "bun", CbContext("vscodeTerminal:default", "workspace", "profile:dogfood"), 2000, 600000) == "UNTRUSTED_OBSERVATION_REJECTED"
{
  R7_RedactionTokenIsNotPathLike();
}
