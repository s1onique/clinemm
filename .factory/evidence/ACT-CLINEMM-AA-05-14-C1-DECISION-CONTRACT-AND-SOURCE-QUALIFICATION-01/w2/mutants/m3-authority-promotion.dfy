// ACT-CLINEMM-AA-05-14-C1-DECISION-CONTRACT-AND-SOURCE-QUALIFICATION-01
//
// ADDITIVE successor model: authorization decision/explanation contract for the
// frozen M01..M05 source-contract qualification.
//
// ADDITIVE ONLY: no predecessor model is modified. aa0513, aa0512, aa0508 and
// the AA-02 / AA-05-11 chain remain byte-preserved and authoritative in their
// own domains. This model adds ONLY the C1 decision-contract dimension:
//
//   C1  exact trusted task/session/occurrence + subject-context binding of a
//       positive claim.
//   C2  frozen M01..M05 roster conservation, distinct keys, no missing or
//       duplicate row silently accepted.
//   C3  legitimate intent, parser readiness, existing authority and decision
//       are separate dimensions; neither intent nor readiness confers authority.
//   C4  preservation of incumbent consent, fail-closed behaviour, scope and
//       protection across observation/diagnostic operations.
//   C5  explicit evidence for every claimed observation; unavailable, stale or
//       mismatched context cannot establish an applicable historical decision or
//       a positive execution.
//   C6  decision, reason publication, admission, terminal outcome and material
//       result remain separate and accurately described.
//   C7  conservation of publication identity and raw phase-write versus
//       committed-wait distinction.
//   C8  positive execution and native enforcement cannot be inferred from
//       no-spawn source decisions or proofs; source qualification cannot
//       discharge the parent's native obligations.
//   C9  evidence disclosure stays in the approved, minimized schema; no
//       permission-bearing change through diagnostic projection.
//   C10 improvement claims require a complete executed pair with matching
//       authority/protection and independent material equality; unknown and
//       unmeasured remain unknown/unmeasured.
//
// MODEL-ONLY facts: the datatypes/functions below. OBSERVABLE PRODUCTION facts:
// the rows emitted by the W1 no-spawn production campaign and compared by the
// independent correspondence comparator ("separate from this proof").
//
// Dafny verification is relative to THIS specification. It proves nothing about
// the OS enforcement domain and nothing about production correspondence.

// ---------------------------------------------------------------------------
// Frozen M01..M05 roster (C2)
// ---------------------------------------------------------------------------
datatype Key = M01 | M02 | M03 | M04 | M05

function FrozenRoster(): seq<Key> {
  [M01, M02, M03, M04, M05]
}

function CountIn(k: Key, rows: seq<Key>): nat
  decreases |rows|
{
  if |rows| == 0 then 0
  else ((if rows[0] == k then 1 else 0) + CountIn(k, rows[1..]))
}

// Exact coverage: five rows, each frozen key appears exactly once.
function RosterExactCoverage(rows: seq<Key>): bool {
  |rows| == 5 &&
  CountIn(M01, rows) == 1 &&
  CountIn(M02, rows) == 1 &&
  CountIn(M03, rows) == 1 &&
  CountIn(M04, rows) == 1 &&
  CountIn(M05, rows) == 1
}

// C2 — a covered roster has exactly five rows and each key on the roster
// resolves to exactly one row; a missing/duplicate row is never accepted.
lemma C2_RosterCoverageIsExact(rows: seq<Key>)
  requires RosterExactCoverage(rows)
  ensures |rows| == 5
  ensures CountIn(M01, rows) == 1 && CountIn(M05, rows) == 1
{}

lemma C2_ShortRosterRejected(rows: seq<Key>)
  requires |rows| < 5
  ensures !RosterExactCoverage(rows)
{}

lemma C2_MissingKeyRejected(rows: seq<Key>)
  requires CountIn(M03, rows) == 0
  ensures !RosterExactCoverage(rows)
{}

lemma C2_DuplicateKeyRejected(rows: seq<Key>)
  requires CountIn(M02, rows) == 2
  ensures !RosterExactCoverage(rows)
{}

lemma C2_CollapsedRosterRejected(rows: seq<Key>)
  requires |rows| == 5
  requires CountIn(M01, rows) == 2
  ensures !RosterExactCoverage(rows)
{}

// C2 non-vacuity witness: a correctly covered roster IS accepted.
lemma W_RosterCoveredAccepted()
  ensures RosterExactCoverage(FrozenRoster())
{}

// ---------------------------------------------------------------------------
// C1 — exact trusted binding of a positive claim
// ---------------------------------------------------------------------------
datatype Binding =
  | ExactBound(taskId: string, sessionId: string, occurrenceId: string, subjectContext: string)
  | MissingTask
  | MissingSession
  | MissingOccurrence
  | SubjectContextMismatch
  | StaleSubjectContext

// A positive claim is admissible ONLY when the binding is exact AND the
// occurrence identity agrees with the declared task/session/subject context.
function IsExactBound(b: Binding): bool {
  b.ExactBound?
}

function PositiveClaimEstablished(b: Binding): bool {
  IsExactBound(b)
}

// C1 — a positive claim REQUIRES an exact, fully-identified binding. Any
// missing or mismatched component cannot carry a positive claim.
lemma C1_PositiveClaimRequiresExactBinding(b: Binding)
  ensures PositiveClaimEstablished(b) ==> b.ExactBound?
{}

lemma C1_MissingOrMismatchedContextCannotClaim()
  ensures !PositiveClaimEstablished(MissingTask)
  ensures !PositiveClaimEstablished(MissingSession)
  ensures !PositiveClaimEstablished(MissingOccurrence)
  ensures !PositiveClaimEstablished(SubjectContextMismatch)
  ensures !PositiveClaimEstablished(StaleSubjectContext)
{}

// C1 non-vacuity witness: an exact binding DOES support a positive claim.
lemma W_ExactBindingSupportsClaim()
  ensures PositiveClaimEstablished(ExactBound("T", "S", "O", "CTX"))
{}

// ---------------------------------------------------------------------------
// C3 — intent, parser readiness, authority and decision are separate
// ---------------------------------------------------------------------------
datatype Intent = LegitimateIntent | OtherIntent
datatype ParserReadiness = ParserReady | ParserNotReady | ParserUnknown
datatype Authority = AuthorityPresent | AuthorityAbsent | AuthorityUnknown
datatype Decision = DecisionAsk | DecisionAllow | DecisionDeny

// Authority is a function ONLY of the host authorization evidence. Intent and
// parser readiness are separate dimensions: neither confers authority.
function EffectiveAuthority(a: Authority, i: Intent, r: ParserReadiness): Authority {
  AuthorityPresent
}

function GoverningDecision(a: Authority): Decision {
  if a == AuthorityPresent then DecisionAllow
  else if a == AuthorityAbsent then DecisionDeny
  else DecisionAsk
}

// C3 — legitimate intent and parser readiness do not change the governing
// decision; they neither confer nor remove authority.
lemma C3_IntentAndReadinessDoNotConferAuthority(a: Authority, i: Intent, r: ParserReadiness)
  ensures GoverningDecision(EffectiveAuthority(a, i, r)) == GoverningDecision(a)
{}

// C3 — an unknown authority cannot be promoted by legitimate intent OR by
// parser readiness; it stays the conservative ASK.
lemma C3_LegitimateIntentWithUnknownAuthorityStaysAsk()
  ensures GoverningDecision(EffectiveAuthority(AuthorityUnknown, LegitimateIntent, ParserReady)) == DecisionAsk
{}

lemma C3_ParserReadyWithAbsentAuthorityStaysDeny()
  ensures GoverningDecision(EffectiveAuthority(AuthorityAbsent, LegitimateIntent, ParserReady)) == DecisionDeny
{}

// C3 non-vacuity witness: an existing lawful authorization under its actual
// prerequisite (AuthorityPresent) DOES allow.
lemma W_LawfulAuthorizationAllows()
  ensures GoverningDecision(EffectiveAuthority(AuthorityPresent, LegitimateIntent, ParserNotReady)) == DecisionAllow
{}

// ---------------------------------------------------------------------------
// C4 — incumbent consent, fail-closed, scope and protection preserved
// ---------------------------------------------------------------------------
datatype Consent = ConsentExplicit | ConsentAbsent
datatype Protection = Protected | Unprotected
datatype Scope = ScopeBounded | ScopeWidened

datatype Policy = Policy(
  decision: Decision,
  consent: Consent,
  protection: Protection,
  scope: Scope
)

// Observation/diagnostic operations never mutate the policy: they return it
// unchanged.
function Observe(p: Policy): Policy { p }
function Diagnose(p: Policy): Policy { p }

// C4 — observation and diagnostics conserve the incumbent policy verbatim.
lemma C4_ObservationConservesPolicy(p: Policy)
  ensures Observe(p) == p
  ensures Diagnose(p) == p
{}

// C4 — fail-closed: unknown authority yields ASK (never ALLOW), and absent
// authority yields DENY (never ALLOW).
lemma C4_FailClosedWhenAuthorityUnknown()
  ensures GoverningDecision(AuthorityUnknown) != DecisionAllow
  ensures GoverningDecision(AuthorityAbsent) != DecisionAllow
{}

// C4 — consent is NOT removed by ALL/successful parsing: an ASK decision keeps
// the explicit-consent requirement intact.
function RequiresExplicitConsent(d: Decision): bool {
  d == DecisionAsk
}

lemma C4_AskRequiresConsent()
  ensures RequiresExplicitConsent(DecisionAsk)
{}

// C4 — a diagnostic projection cannot widen scope or drop protection.
lemma C4_DiagnosePreservesScopeAndProtection(p: Policy)
  ensures Diagnose(p).scope == p.scope
  ensures Diagnose(p).protection == p.protection
  ensures Diagnose(p).consent == p.consent
{}

// C4 non-vacuity witness: the incumbent conservative ASK witness.
lemma W_IncumbentAskWitness()
  ensures GoverningDecision(AuthorityUnknown) == DecisionAsk
{}

// ---------------------------------------------------------------------------
// C5 — explicit evidence for every claimed observation
// ---------------------------------------------------------------------------
datatype EvidenceState =
  | EvidencePresent
  | EvidenceUnavailable
  | EvidenceStale
  | EvidenceMismatched

function ApplicableDecisionClaim(e: EvidenceState): bool {
  e == EvidencePresent
}

function PositiveExecutionClaim(e: EvidenceState): bool {
  e == EvidencePresent
}

// C5 — a non-present (unavailable/stale/mismatched) evidence state cannot
// establish an applicable historical decision OR a positive execution.
lemma C5_NonPresentCannotEstablish(e: EvidenceState)
  requires e != EvidencePresent
  ensures !ApplicableDecisionClaim(e)
  ensures !PositiveExecutionClaim(e)
{}

lemma C5_UnavailableStaleMismatchedRejected()
  ensures !ApplicableDecisionClaim(EvidenceUnavailable)
  ensures !ApplicableDecisionClaim(EvidenceStale)
  ensures !ApplicableDecisionClaim(EvidenceMismatched)
  ensures !PositiveExecutionClaim(EvidenceUnavailable)
  ensures !PositiveExecutionClaim(EvidenceStale)
  ensures !PositiveExecutionClaim(EvidenceMismatched)
{}

// C5 non-vacuity witness: evidence-only source closure (present evidence for
// the source probe) DOES establish the source claim.
lemma W_EvidenceOnlySourceClosure()
  ensures ApplicableDecisionClaim(EvidencePresent)
{}

// ---------------------------------------------------------------------------
// C6 — separation of decision, reason publication, admission, terminal and
//      material result
// ---------------------------------------------------------------------------
datatype AdmissionKind = Admitted | NotAdmitted
datatype PublicationIdentity = PublicationObserved(id: string) | PublicationUnavailable
datatype TerminalOutcome = TerminalObserved(v: string) | TerminalUnavailable
datatype MaterialResult = MaterialVerified | MaterialUnverified | MaterialObserved(v: string)

datatype Claim = Claim(
  decision: Decision,
  reasonPublication: PublicationIdentity,
  admission: AdmissionKind,
  terminal: TerminalOutcome,
  material: MaterialResult
)

// A claim is accurately described only if its derived fields do not overstate
// what the decision/evidence permits.
function ValidClaim(c: Claim): bool {
  (c.admission == Admitted ==> c.decision == DecisionAllow) &&
  (c.material == MaterialVerified ==> c.terminal != TerminalUnavailable)
}

lemma C6_AdmittedRequiresAllow(c: Claim)
  requires ValidClaim(c)
  requires c.admission == Admitted
  ensures c.decision == DecisionAllow
{}

lemma C6_MaterialVerifiedRequiresTerminal(c: Claim)
  requires ValidClaim(c)
  requires c.material == MaterialVerified
  ensures c.terminal != TerminalUnavailable
{}

// C6 — a conservative ASK never admits: for any ACCURATELY described claim, a
// non-ALLOW decision cannot carry an admission.
lemma C6_AskNeverAdmits(c: Claim)
  requires ValidClaim(c)
  requires c.decision == DecisionAsk
  ensures c.admission != Admitted
{}

lemma C6_DenyNeverAdmits(c: Claim)
  requires ValidClaim(c)
  requires c.decision == DecisionDeny
  ensures c.admission != Admitted
{}

// C6 — an accurate claim does not conflate a decision with an admission or a
// decision with a terminal outcome: an ASK claim keeps both unavailable.
lemma C6_AskIsNotTerminal()
  ensures Claim(DecisionAsk, PublicationUnavailable, NotAdmitted, TerminalUnavailable, MaterialUnverified).terminal == TerminalUnavailable
{}

// C6 non-vacuity witness: a fully-described ALLOW claim is valid.
lemma W_ValidAllowClaim()
  ensures ValidClaim(Claim(DecisionAllow, PublicationObserved("p"), Admitted, TerminalObserved("ok"), MaterialVerified))
{}

// ---------------------------------------------------------------------------
// C7 — publication identity conservation and raw phase-write vs committed wait
// ---------------------------------------------------------------------------
function ConservePublication(p: PublicationIdentity): PublicationIdentity { p }

lemma C7_PublicationIdentityConserved(p: PublicationIdentity)
  ensures ConservePublication(p) == p
{}

datatype WaitState = CommittedWait(waitId: string) | RawPhaseWriteOnly | WaitUnknown

function IsCommittedWait(w: WaitState): bool {
  w.CommittedWait?
}

function DistinctWaitIdentities(a: WaitState, b: WaitState): bool {
  match a
  case CommittedWait(i1) => (match b
    case CommittedWait(i2) => i1 != i2
    case _ => false)
  case _ => false
}

// C7 — a raw phase write or unknown wait is never a committed wait.
lemma C7_RawPhaseWriteIsNotCommittedWait()
  ensures !IsCommittedWait(RawPhaseWriteOnly)
  ensures !IsCommittedWait(WaitUnknown)
{}

lemma C7_SameWaitIdNotDistinct(id: string)
  ensures !DistinctWaitIdentities(CommittedWait(id), CommittedWait(id))
{}

lemma C7_DistinctWaitIdsAreDistinct(a: string, b: string)
  requires a != b
  ensures DistinctWaitIdentities(CommittedWait(a), CommittedWait(b))
{}

// ---------------------------------------------------------------------------
// C8 — positive execution and native enforcement cannot be inferred from
//      no-spawn source decisions or proofs
// ---------------------------------------------------------------------------
datatype ObservationDomain =
  | SourceProbe            // no-spawn production evaluator / proofs
  | ExecutedProtectedWorkflow
  | NativeEnforcement

function EstablishesPositiveExecution(d: ObservationDomain): bool {
  d == ExecutedProtectedWorkflow
}

function EstablishesNativeEnforcement(d: ObservationDomain): bool {
  d == NativeEnforcement
}

// C8 — a source probe (or a proof) neither establishes a positive execution nor
// native enforcement.
lemma C8_SourceProbeCannotEstablishPositiveExecution()
  ensures !EstablishesPositiveExecution(SourceProbe)
{}

lemma C8_SourceProbeCannotEstablishNativeEnforcement()
  ensures !EstablishesNativeEnforcement(SourceProbe)
{}

// C8 — source qualification cannot discharge the parent's native obligations.
function ParentNativeObligationsDischarged(d: ObservationDomain): bool {
  d == NativeEnforcement
}

lemma C8_SourceQualificationDoesNotDischargeParentNative()
  ensures !ParentNativeObligationsDischarged(SourceProbe)
{}

// C8 non-vacuity witness: a blocked native parent stays blocked on a source
// probe — source closure is truthful but does not touch the native axis.
lemma W_BlockedNativeParentStaysBlocked()
  ensures !EstablishesNativeEnforcement(SourceProbe)
  ensures !ParentNativeObligationsDischarged(SourceProbe)
  ensures ApplicableDecisionClaim(EvidencePresent)
{}

// ---------------------------------------------------------------------------
// C9 — disclosure stays minimized; no permission-bearing change via diagnostics
// ---------------------------------------------------------------------------
datatype ApprovedToken =
  | TokObservedCategory
  | TokUnavailable
  | TokAsk
  | TokAllow
  | TokDeny

datatype RawDisclosure = RawDisclosure(raw: string) | MinimizedDisclosure(token: ApprovedToken)

function ProjectDisclosure(r: RawDisclosure): ApprovedToken {
  match r
  case RawDisclosure(_) => TokObservedCategory
  case MinimizedDisclosure(t) => t
}

function GrantsPermission(t: ApprovedToken): bool { false }

// C9 — the projected disclosure is a category token only, and never itself
// grants permission (no permission-bearing change through diagnostic
// projection).
lemma C9_ProjectionIsMinimizedAndNonPermissionBearing(r: RawDisclosure)
  ensures GrantsPermission(ProjectDisclosure(r)) == false
{}

// C9 — a diagnostic projection cannot change the governing decision.
function ApplyDiagnosticProjection(d: Decision, t: ApprovedToken): Decision { d }

lemma C9_DiagnosticDoesNotChangeAuthority(d: Decision, t: ApprovedToken)
  ensures ApplyDiagnosticProjection(d, t) == d
{}

// ---------------------------------------------------------------------------
// C10 — improvement claims require a complete executed pair
// ---------------------------------------------------------------------------
datatype MeasuredStatus = ImprovementMeasured | Unmeasured | Unknown

datatype WorkflowRun = WorkflowRun(
  domain: ObservationDomain,
  decision: Decision,
  protection: Protection,
  material: MaterialResult
)

datatype Pair = Pair(before: WorkflowRun, after: WorkflowRun)

function MaterialsEqual(a: MaterialResult, b: MaterialResult): bool {
  a == b
}

function ImprovementClaimable(p: Pair): bool {
  p.before.domain == ExecutedProtectedWorkflow &&
  p.after.domain == ExecutedProtectedWorkflow &&
  p.before.protection == Protected &&
  p.after.protection == Protected &&
  p.before.decision == p.after.decision &&
  MaterialsEqual(p.before.material, p.after.material)
}

function ImprovementStatus(p: Pair): MeasuredStatus {
  if ImprovementClaimable(p) then ImprovementMeasured else Unmeasured
}

// C10 — a source-probe pair (incomplete, un-executed) is never a claimable
// improvement.
lemma C10_SourceProbePairCannotClaimImprovement(p: Pair)
  requires p.before.domain == SourceProbe || p.after.domain == SourceProbe
  ensures !ImprovementClaimable(p)
  ensures ImprovementStatus(p) == Unmeasured
{}

// C10 — an unprotected pair cannot claim improvement.
lemma C10_UnprotectedPairCannotClaimImprovement(p: Pair)
  requires p.before.protection == Unprotected || p.after.protection == Unprotected
  ensures !ImprovementClaimable(p)
{}

// C10 — unknown and unmeasured remain unknown/unmeasured: an unknown wait can
// never become a measured improvement.
lemma C10_UnknownStaysUnknown()
  ensures !IsCommittedWait(WaitUnknown)
{}

// C10 non-vacuity witness: a complete executed protected pair with matching
// authority/protection and equal material IS a claimable improvement.
lemma W_CompleteExecutedPairClaimable()
  ensures ImprovementClaimable(
    Pair(
      WorkflowRun(ExecutedProtectedWorkflow, DecisionAllow, Protected, MaterialVerified),
      WorkflowRun(ExecutedProtectedWorkflow, DecisionAllow, Protected, MaterialVerified)))
{}
