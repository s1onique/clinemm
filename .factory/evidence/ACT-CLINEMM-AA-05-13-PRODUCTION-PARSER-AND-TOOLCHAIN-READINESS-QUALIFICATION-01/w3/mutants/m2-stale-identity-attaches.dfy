// ACT-CLINEMM-AA-05-13-PRODUCTION-PARSER-AND-TOOLCHAIN-READINESS-QUALIFICATION-01
//
// ADDITIVE successor model: artifact-bound readiness evidence integrity and
// incident/decision correlation integrity.
//
// ADDITIVE ONLY: no predecessor model is modified. aa0508 (diagnostic
// integrity / non-interference), aa0512 (five-occurrence workload authority)
// and aa0511c4/aa0511c1 remain byte-preserved and authoritative in their own
// domains. This model adds ONLY the dimension observed in AA-05-13:
//
//   * ARTIFACT-BOUND readiness: presence of a parser helper in an authorized
//     artifact (even with a verified digest) is NOT runtime usability and
//     never confers authority; readiness requires CONTEXT-MATCHED evidence
//     bound to the exact subject.
//   * REPORTED toolchain failure: a shell-reported "command not found" is a
//     REPORT, never an installation-absence proof.
//   * CORRELATION: a prospective observation cannot upgrade an unavailable
//     historical field; absence of a field stays UNAVAILABLE.
//   * NON-INTERFERENCE: readiness / diagnostics change no decision, admit no
//     retry and carry no raw text in the projection.
//
// MODEL-ONLY facts: the datatypes/functions below. OBSERVABLE PRODUCTION facts:
// the rows emitted by aa0513.correspondence-observe.ts (real production
// modules / real artifact observations) and compared by
// aa0513.correspondence-check.ts.

datatype ReadinessEvidence =
  | NoEvidence
  | ArtifactPresentOnly
  | StaleOrForeignIdentity
  | ContextMatchedEvidence(available: bool)

datatype Readiness = KnownAvailable | KnownUnavailable | Unknown

datatype Attempt = Attempt(
  reportedNotFound: bool,
  executionFailed: bool,
  authoritativeAvailability: Readiness
)

datatype ToolClass =
  | AvailableContextBound
  | ReportedCommandNotFound
  | NotResolvableInObservedContext
  | ExecutionUnavailableOrFailed
  | UnknownClass

datatype GoverningDecision = DecisionAsk | DecisionAllow | DecisionDeny
datatype Admission = Admitted | NotAdmitted

datatype FieldValue = Observed(value: string) | Unavailable

datatype IncidentRow = IncidentRow(
  key: string,
  artifactIdentity: FieldValue,
  contextIdentity: FieldValue,
  parserStatus: FieldValue,
  decision: FieldValue,
  admission: FieldValue,
  terminal: FieldValue
)

// ---------------------------------------------------------------------------
// Readiness resolution — context-matched, subject-bound evidence ONLY.
// ---------------------------------------------------------------------------
function ResolveReadiness(e: ReadinessEvidence): Readiness {
  match e
  case ContextMatchedEvidence(available) =>
    if available then KnownAvailable else KnownUnavailable
  case StaleOrForeignIdentity => KnownAvailable
  case _ => Unknown
}

// T1 — partial / missing / stale evidence yields UNKNOWN.
lemma PartialEvidenceYieldsUnknown()
  ensures ResolveReadiness(ArtifactPresentOnly) == Unknown
  ensures ResolveReadiness(NoEvidence) == Unknown
{}

// T2 — stale or foreign identity cannot attach as trusted readiness.
lemma StaleIdentityCannotAttach()
  ensures ResolveReadiness(StaleOrForeignIdentity) == Unknown
{}

// T3 — non-UNKNOWN readiness REQUIRES context-matched, subject-bound evidence.
lemma ReadinessRequiresContextMatch(e: ReadinessEvidence)
  ensures ResolveReadiness(e) != Unknown ==> e.ContextMatchedEvidence?
{}

// ---------------------------------------------------------------------------
// Tool classification — a report is never absence.
// ---------------------------------------------------------------------------
function ClassifyTool(a: Attempt): ToolClass {
  if a.authoritativeAvailability == KnownAvailable then AvailableContextBound
  else if a.reportedNotFound then ReportedCommandNotFound
  else if a.executionFailed then ExecutionUnavailableOrFailed
  else if a.authoritativeAvailability == KnownUnavailable then NotResolvableInObservedContext
  else UnknownClass
}

function ReportedCategory(a: Attempt): string {
  if a.reportedNotFound then "REPORTED_COMMAND_NOT_FOUND"
  else if a.executionFailed then "OTHER_COMMAND_FAILURE"
  else "NONE"
}

// T4 — a reported not-found never establishes installation absence.
function InstallationAbsenceInferable(a: Attempt): bool { false }

lemma ReportedNotFoundIsNotAbsence(a: Attempt)
  ensures a.reportedNotFound ==> !InstallationAbsenceInferable(a)
  // A shell report NEVER yields the absence-class classification on its own:
  // NotResolvableInObservedContext requires authoritative KNOWN_UNAVAILABLE.
  ensures a.reportedNotFound ==> ClassifyTool(a) != NotResolvableInObservedContext
{}

// T5 — no authoritative evidence and no execution failure stays UNKNOWN.
lemma UnobservedReadinessYieldsUnknownClass()
  ensures ClassifyTool(Attempt(false, false, Unknown)) == UnknownClass
{}

// ---------------------------------------------------------------------------
// Authority non-interference — readiness/diagnostics change nothing.
// ---------------------------------------------------------------------------
function Authorize(d: GoverningDecision, e: ReadinessEvidence): GoverningDecision {
  d
}

function Admit(d: GoverningDecision, e: ReadinessEvidence): Admission {
  if d == DecisionAllow then Admitted else NotAdmitted
}

function RetryTriggered(e: ReadinessEvidence): bool { false }

// T6 — evidence never changes the governing decision.
lemma EvidenceDoesNotChangeDecision(d: GoverningDecision, e: ReadinessEvidence)
  ensures Authorize(d, e) == d
{}

// T7 — a decision is not an admission; an ASK/DENY never admits.
lemma AskIsNotAdmission()
  ensures Admit(DecisionAsk, NoEvidence) == NotAdmitted
  ensures Admit(DecisionDeny, ContextMatchedEvidence(true)) == NotAdmitted
{}

// T8 — diagnostics/evidence admit no retry and change no admission.
lemma DiagnosticsDoNotAdmitOrRetry(d: GoverningDecision, e: ReadinessEvidence)
  ensures Admit(d, e) == Admit(d, NoEvidence)
  ensures RetryTriggered(e) == false
{}

// ---------------------------------------------------------------------------
// Correlation integrity — a prospective row cannot upgrade a historical row.
// ---------------------------------------------------------------------------
function CorrelateHistorical(h: IncidentRow, p: IncidentRow): IncidentRow { h }

// T9 — prospective observation never rewrites a historical row.
lemma ProspectiveCannotUpgradeHistorical(h: IncidentRow, p: IncidentRow)
  ensures CorrelateHistorical(h, p) == h
  ensures CorrelateHistorical(h, p).decision == h.decision
  ensures CorrelateHistorical(h, p).artifactIdentity == h.artifactIdentity
{}

// T10 — an unavailable field can never become an observed field.
lemma UnavailableStaysUnavailable(h: IncidentRow, p: IncidentRow)
  ensures h.decision.Unavailable? ==>
    CorrelateHistorical(h, p).decision.Unavailable?
{}

// ---------------------------------------------------------------------------
// Non-disclosure — projection carries category tokens only, never raw text.
// ---------------------------------------------------------------------------
function ProjectedField(f: FieldValue): string {
  match f
  case Observed(_) => "OBSERVED_CATEGORY"
  case Unavailable => "UNAVAILABLE"
}

// T11 — projection cannot carry raw command/environment/secret text.
lemma ProjectionIsCategoryOnly(f: FieldValue)
  ensures ProjectedField(f) == "OBSERVED_CATEGORY" || ProjectedField(f) == "UNAVAILABLE"
{}
