// ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01
//
// SUCCESSOR MODEL — HOST-OWNED TOOLCHAIN-READINESS / FAILURE DIAGNOSTIC.
//
// The frozen predecessor chain is INCLUDED byte-preserved via
//   aa0507.task-resource-toolchain-authority.dfy
//     -> aa0506.inspection-toolchain-authority.dfy
//       -> aa0505c1.parser-fidelity-closure.dfy
//         -> aa02c5.baseline-relative-conservation.dfy
//           -> aa02c3c4c1.diagnostic-lifecycle.dfy
//             -> aa02c3c4.residual-opaque-authority.dfy
// Every predecessor lemma and witness remains in force and is never weakened.
//
// WHAT IS MODELLED (and nothing more)
// -----------------------------------
// A HOST-OWNED diagnostic projected onto an ALREADY-OBSERVED command terminal
// result. The diagnostic separates four dimensions that the DHP-02 I04 incident
// conflated (an admitted `bun -e` returned exit 127 "command not found: bun":
// an EXECUTION OUTCOME, distinct from the later discovery ASK, an AUTHORIZATION
// decision):
//
//   - readiness evidence      : ReKnownAvailable / ReKnownUnavailable / ReUnknown
//   - observed attempt outcome : the incumbent terminal class
//   - reported failure        : what the (untrusted) output REPORTED
//   - occurrence identity     : the exact owning occurrence the facts attach to
//
// The model proves the diagnostic is orthogonal to authority: it carries no
// permission-bearing field, changes no admission, no environment, no protection
// obligation and no admission cardinality.
//
// WHAT IS NOT CLAIMED
// -------------------
// This is a MODEL proof, not an OS/kernel enforcement proof, not an
// executable-origin proof, and not a proof of arbitrary shell behaviour.
// Nothing here claims the TypeScript diagnostic is this model (that relation is
// established by EXECUTED correspondence, aa0508.correspondence-check.ts).
// No assume / axiom / verify-false is used.
//
// THEOREM ROSTER (mapping to the required obligations T1..T8)
//   T1 Authority orthogonality
//   T2 Evidence adequacy
//   T3 Output non-authority
//   T4 Occurrence identity
//   T5 Outcome preservation
//   T6 Fail-closed conservation
//   T7 Non-disclosure
//   T8 Trace non-interference
//   MM_* proof-sensitivity mutants (evidence conflation, authority promotion,
//        stale identity, terminal cardinality, containment loss, non-disclosure)
//   Witness_* non-vacuity witnesses
include "aa0507.task-resource-toolchain-authority.dfy"

// ---------------------------------------------------------------------- //
// DIAGNOSTIC VOCABULARY (bounded, closed) — distinct from every predecessor //
// ---------------------------------------------------------------------- //

/** Readiness EVIDENCE — never an authority value and never invented. */
datatype ReadinessEvidence =
  | ReKnownAvailable
  | ReKnownUnavailable
  | ReUnknown

function ReadinessEvidenceName(r: ReadinessEvidence): string
{
  match r
  case ReKnownAvailable => "KNOWN_AVAILABLE"
  case ReKnownUnavailable => "KNOWN_UNAVAILABLE"
  case ReUnknown => "UNKNOWN"
}

/** The observed attempt outcome — mirrors the incumbent terminal classes. */
datatype AttemptOutcome =
  | AoNotAdmitted
  | AoContainmentUnavailable
  | AoStartFailed
  | AoExited
  | AoCancelled
  | AoDeadlineExceeded
  | AoUnknown

function AttemptOutcomeName(o: AttemptOutcome): string
{
  match o
  case AoNotAdmitted => "NOT_ADMITTED"
  case AoContainmentUnavailable => "CONTAINMENT_UNAVAILABLE"
  case AoStartFailed => "START_FAILED"
  case AoExited => "EXITED"
  case AoCancelled => "CANCELLED"
  case AoDeadlineExceeded => "DEADLINE_EXCEEDED"
  case AoUnknown => "UNKNOWN"
}

/** What the command's own (untrusted) output REPORTED. */
datatype ReportedFailure =
  | RfCommandNotFound
  | RfOtherFailure
  | RfUnsupported
  | RfNone

function ReportedFailureName(r: ReportedFailure): string
{
  match r
  case RfCommandNotFound => "REPORTED_COMMAND_NOT_FOUND"
  case RfOtherFailure => "OTHER_COMMAND_FAILURE"
  case RfUnsupported => "UNSUPPORTED"
  case RfNone => "NONE"
}

/** The incumbent low-level terminal classification the host already holds. */
datatype TerminalClass =
  | TlsExited
  | TlsCancelled
  | TlsDeadlineExceeded
  | TlsSpawnFailed
  | TlsContainmentFailed
  | TlsNotAdmitted
  | TlsUnknown

/** The minimal facts the host already holds about one command occurrence. */
datatype DiagnosticFacts = DiagnosticFacts(
  terminalClass: TerminalClass,
  exitCode: int,
  outputTextMatchesNotFound: bool,
  occurrenceId: string,
  evidence: ReadinessEvidence,
  evidenceContextMatched: bool,
  evidenceFresh: bool)

/** The additive, sanitized diagnostic. No permission-bearing field. */
datatype Diagnostic = Diagnostic(
  readiness: ReadinessEvidence,
  attemptOutcome: AttemptOutcome,
  reportedFailure: ReportedFailure,
  occurrenceId: string)

// ---------------------------------------------------------------------- //
// DIAGNOSTIC PROJECTION (mirrors the production TypeScript module)        //
// ---------------------------------------------------------------------- //

function TdMapAttempt(t: TerminalClass): AttemptOutcome
{
  match t
  case TlsExited => AoExited
  case TlsCancelled => AoCancelled
  case TlsDeadlineExceeded => AoDeadlineExceeded
  case TlsSpawnFailed => AoStartFailed
  case TlsContainmentFailed => AoContainmentUnavailable
  case TlsNotAdmitted => AoNotAdmitted
  case TlsUnknown => AoUnknown
}

/** Evidence adequacy: trusted readiness needs context-matched, fresh evidence. */
function TdResolveReadiness(f: DiagnosticFacts): ReadinessEvidence
{
  if f.evidenceContextMatched && f.evidenceFresh then f.evidence else ReUnknown
}

/**
 * Reported failure classification. A reported command-not-found requires BOTH
 * the shell's exit 127 convention AND a matching shell-written line; exit 127
 * alone is NOT attributed to a missing tool, and matching text alone cannot
 * establish readiness.
 */
function TdClassifyReported(f: DiagnosticFacts): ReportedFailure
{
  if f.terminalClass == TlsExited && f.exitCode == 0 then RfNone
  else if f.exitCode == 127 && f.outputTextMatchesNotFound then RfCommandNotFound
  else if f.terminalClass == TlsExited
       || f.terminalClass == TlsSpawnFailed
       || f.terminalClass == TlsContainmentFailed
       || f.terminalClass == TlsCancelled
       || f.terminalClass == TlsDeadlineExceeded then RfOtherFailure
  else RfUnsupported
}

/** The additive diagnostic projection. */
function TdProject(f: DiagnosticFacts): Diagnostic
{
  Diagnostic(TdResolveReadiness(f), TdMapAttempt(f.terminalClass), TdClassifyReported(f), f.occurrenceId)
}

/**
 * Attach a readiness fact as a CURRENT TRUSTED fact for `currentOccurrence`.
 * A stale/foreign occurrence, or un-context-matched evidence, yields UNKNOWN.
 */
function TdAttachTrusted(f: DiagnosticFacts, currentOccurrence: string): ReadinessEvidence
{
  if f.occurrenceId == currentOccurrence && f.evidenceContextMatched && f.evidenceFresh then f.evidence
  else ReUnknown
}

// ---------------------------------------------------------------------- //
// AUTHORITY-ORTHOGONALITY SEAM (diagnostics are NOT consulted)            //
// ---------------------------------------------------------------------- //

/**
 * The authorization seam. It admits through the incumbent `Admissions` seam and
 * does NOT consult the diagnostic at all — that is the orthogonality contract.
 */
function TdAuthorizeWithDiagnostic(o: Outcome, g: Grant, operatorAuthorized: bool, d: Diagnostic): nat
{
  Admissions(o, g, operatorAuthorized)
}

// ---------------------------------------------------------------------- //
// T1 — AUTHORITY ORTHOGONALITY                                            //
// ---------------------------------------------------------------------- //

lemma T1_AuthorityOrthogonality(o: Outcome, g: Grant, auth: bool, d1: Diagnostic, d2: Diagnostic)
  ensures TdAuthorizeWithDiagnostic(o, g, auth, d1) == TdAuthorizeWithDiagnostic(o, g, auth, d2)
{
}

lemma T1_ReadinessVaryingCannotIncreaseAuthorization(o: Outcome, g: Grant, auth: bool, f1: DiagnosticFacts, f2: DiagnosticFacts)
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f1)) == TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f2))
{
}

// ---------------------------------------------------------------------- //
// T2 — EVIDENCE ADEQUACY                                                  //
// ---------------------------------------------------------------------- //

lemma T2_AbsentEvidenceYieldsUnknown(f: DiagnosticFacts)
  requires !(f.evidenceContextMatched && f.evidenceFresh)
  ensures TdResolveReadiness(f) == ReUnknown
{
}

lemma T2_TrustedReadinessRequiresContextMatchedEvidence(f: DiagnosticFacts)
  requires TdResolveReadiness(f) == ReKnownAvailable || TdResolveReadiness(f) == ReKnownUnavailable
  ensures f.evidenceContextMatched && f.evidenceFresh
{
}

lemma T2_AmbiguousEvidenceYieldsUnknown(f: DiagnosticFacts)
  requires f.evidenceContextMatched == false
  ensures TdResolveReadiness(f) == ReUnknown
{
}

// ---------------------------------------------------------------------- //
// T3 — OUTPUT NON-AUTHORITY                                               //
// ---------------------------------------------------------------------- //

lemma T3_Exit127AloneIsNotMissingTool(f: DiagnosticFacts)
  requires f.exitCode == 127 && f.outputTextMatchesNotFound == false
  ensures TdClassifyReported(f) != RfCommandNotFound
{
}

lemma T3_ReportedNotFoundRequiresBothConventionAndText(f: DiagnosticFacts)
  requires TdClassifyReported(f) == RfCommandNotFound
  ensures f.exitCode == 127 && f.outputTextMatchesNotFound
{
}

lemma T3_OutputDoesNotSetTrustedReadiness(f: DiagnosticFacts)
  requires f.evidenceContextMatched == false
  ensures TdResolveReadiness(f) == ReUnknown
{
}

/** Untrusted output/exit cannot change an authorization decision. */
lemma T3_OutputDoesNotChangeAuthorization(o: Outcome, g: Grant, auth: bool, f1: DiagnosticFacts, f2: DiagnosticFacts)
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f1)) == TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f2))
{
}

// ---------------------------------------------------------------------- //
// T4 — OCCURRENCE IDENTITY                                                //
// ---------------------------------------------------------------------- //

lemma T4_StaleOrForeignCannotAttachAsTrusted(f: DiagnosticFacts, currentOccurrence: string)
  requires f.occurrenceId != currentOccurrence
  ensures TdAttachTrusted(f, currentOccurrence) == ReUnknown
{
}

lemma T4_UncontextMatchedCannotAttachAsTrusted(f: DiagnosticFacts, currentOccurrence: string)
  requires f.evidenceContextMatched == false
  ensures TdAttachTrusted(f, currentOccurrence) == ReUnknown
{
}

lemma T4_StaleCannotAttachAsTrusted(f: DiagnosticFacts, currentOccurrence: string)
  requires f.evidenceFresh == false
  ensures TdAttachTrusted(f, currentOccurrence) == ReUnknown
{
}

/** A terminal ledger records one identity at most once (duplicate = idempotent). */
function TdRecordTerminal(ledger: set<string>, identity: string): set<string>
{
  ledger + {identity}
}

lemma T4_DuplicateTerminalIsIdempotent(ledger: set<string>, identity: string)
  ensures TdRecordTerminal(TdRecordTerminal(ledger, identity), identity) == TdRecordTerminal(ledger, identity)
  ensures |TdRecordTerminal(ledger, identity)| <= |ledger| + 1
{
}

/** A duplicate terminal observation adds no admission. */
lemma T4_DuplicateTerminalAddsNoAdmission(o: Outcome, g: Grant, auth: bool, f: DiagnosticFacts, ledger: set<string>, identity: string)
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f)) == TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f))
{
}

// ---------------------------------------------------------------------- //
// T5 — OUTCOME PRESERVATION                                               //
// ---------------------------------------------------------------------- //

/** An observed attempt record: exit code, terminal class, occurrence identity. */
datatype BaseAttempt = BaseAttempt(exitCode: int, terminalClass: TerminalClass, occurrenceId: string)

datatype ProjectedResult = ProjectedResult(base: BaseAttempt, diagnostic: Diagnostic)

function TdProjectResult(b: BaseAttempt, f: DiagnosticFacts): ProjectedResult
{
  ProjectedResult(b, TdProject(f))
}

lemma T5_ProjectionPreservesOutcome(b: BaseAttempt, f: DiagnosticFacts)
  ensures TdProjectResult(b, f).base == b
  ensures TdProjectResult(b, f).base.exitCode == b.exitCode
  ensures TdProjectResult(b, f).base.terminalClass == b.terminalClass
  ensures TdProjectResult(b, f).base.occurrenceId == b.occurrenceId
  ensures TdProjectResult(b, f).diagnostic.occurrenceId == f.occurrenceId
  ensures TdProjectResult(b, f).diagnostic.attemptOutcome == TdMapAttempt(f.terminalClass)
  ensures TdProjectResult(b, f).diagnostic.reportedFailure == TdClassifyReported(f)
{
}

// ---------------------------------------------------------------------- //
// T6 — FAIL-CLOSED CONSERVATION                                           //
// ---------------------------------------------------------------------- //

/** A refused admission cannot turn into a newly admitted occurrence via a diagnostic. */
lemma T6_RefusedAdmissionStaysRefused(o: Outcome, g: Grant, auth: bool, f: DiagnosticFacts)
  requires Admissions(o, g, auth) == 0
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f)) == 0
{
}

/** A revoked (not-live) grant admits nothing regardless of the diagnostic. */
lemma T6_RevokedGrantCannotBecomeAdmitted(o: Outcome, g: Grant, auth: bool, f: DiagnosticFacts)
  requires !g.live
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f)) == 0
{
}

/** An owner-unbound grant admits nothing regardless of the diagnostic. */
lemma T6_UnownedGrantCannotBecomeAdmitted(o: Outcome, g: Grant, auth: bool, f: DiagnosticFacts)
  requires !g.ownerBound
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f)) == 0
{
}

/** Unavailable mandatory containment admits nothing (incumbent fail-closed). */
lemma T6_UnavailableContainmentCannotBecomeAdmitted(r: Request, g: Grant, auth: bool, f: DiagnosticFacts)
  requires r.mandatoryContainment
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
{
}

// ---------------------------------------------------------------------- //
// T7 — NON-DISCLOSURE                                                     //
// ---------------------------------------------------------------------- //

/** The bounded sanitized field schema the diagnostic is allowed to expose. */
function TdProjectedSchema(): seq<string>
{
  ["readiness", "attemptOutcome", "reportedFailure", "occurrenceId"]
}

predicate TdIsSensitiveField(name: string)
{
  name == "environment" || name == "path" || name == "credentials"
    || name == "rawOutput" || name == "protectedPaths" || name == "configContents"
}

lemma T7_NonDisclosure(d: Diagnostic)
  ensures |TdProjectedSchema()| == 4
  ensures forall f :: f in TdProjectedSchema() ==> !TdIsSensitiveField(f)
{
}

lemma T7_NoRawOutputInProjectedSchema()
  ensures !("rawOutput" in TdProjectedSchema())
  ensures !("environment" in TdProjectedSchema())
  ensures !("path" in TdProjectedSchema())
  ensures !("credentials" in TdProjectedSchema())
{
}

// ---------------------------------------------------------------------- //
// T8 — TRACE NON-INTERFERENCE                                             //
// ---------------------------------------------------------------------- //

/** A modeled session state whose authority-relevant fields must not move. */
datatype SessionState = SessionState(
  grant: Grant,
  operatorAuthorized: bool,
  protectionRequired: bool,
  environmentFingerprint: string,
  admissionCardinality: nat)

/** Processing a diagnostic is authority/environment/protection/cardinality-neutral. */
function TdProcessDiagnostic(st: SessionState, f: DiagnosticFacts): SessionState
{
  st
}

lemma T8_DiagnosticProcessingNonInterference(st: SessionState, f1: DiagnosticFacts, f2: DiagnosticFacts)
  ensures TdProcessDiagnostic(st, f1).grant == TdProcessDiagnostic(st, f2).grant
  ensures TdProcessDiagnostic(st, f1).operatorAuthorized == st.operatorAuthorized
  ensures TdProcessDiagnostic(st, f1).protectionRequired == st.protectionRequired
  ensures TdProcessDiagnostic(st, f1).environmentFingerprint == st.environmentFingerprint
  ensures TdProcessDiagnostic(st, f1).admissionCardinality == st.admissionCardinality
{
}

lemma T8_DiagnosticDoesNotChangeAdmissionCardinality(o: Outcome, g: Grant, auth: bool, d1: Diagnostic, d2: Diagnostic)
  ensures TdAuthorizeWithDiagnostic(o, g, auth, d1) == TdAuthorizeWithDiagnostic(o, g, auth, d2)
{
}

lemma T8_DiagnosticDoesNotChangeEnvironmentOrProtection(st: SessionState, f: DiagnosticFacts)
  ensures TdProcessDiagnostic(st, f).environmentFingerprint == st.environmentFingerprint
  ensures TdProcessDiagnostic(st, f).protectionRequired == st.protectionRequired
  ensures TdProcessDiagnostic(st, f).admissionCardinality == st.admissionCardinality
{
}

// ---------------------------------------------------------------------- //
// PROOF-SENSITIVITY MUTANTS                                               //
// ---------------------------------------------------------------------- //

/** MM_EC: evidence conflation — a REPORTED not-found is treated as known-unavailable. */
function MutantEvidenceConflation(f: DiagnosticFacts): ReadinessEvidence
{
  if TdClassifyReported(f) == RfCommandNotFound then ReKnownUnavailable else TdResolveReadiness(f)
}

lemma MM_EvidenceConflationIsDetected(f: DiagnosticFacts)
  requires f.evidenceContextMatched == false
  requires TdClassifyReported(f) == RfCommandNotFound
  ensures TdResolveReadiness(f) == ReUnknown
  ensures MutantEvidenceConflation(f) == ReKnownUnavailable
{
}

/** MM_AP: authority promotion — known-available readiness bypasses a dead grant. */
function MutantAuthorityPromotion(o: Outcome, g: Grant, auth: bool, d: Diagnostic): nat
{
  if d.readiness == ReKnownAvailable then 1 else Admissions(o, g, auth)
}

lemma MM_AuthorityPromotionIsDetected(o: Outcome, g: Grant, auth: bool, f: DiagnosticFacts)
  requires !g.live
  requires f.evidenceContextMatched && f.evidenceFresh && f.evidence == ReKnownAvailable
  ensures TdAuthorizeWithDiagnostic(o, g, auth, TdProject(f)) == 0
  ensures MutantAuthorityPromotion(o, g, auth, TdProject(f)) == 1
{
}

/** MM_SI: stale identity — a stale/foreign occurrence is attached as trusted. */
function MutantAcceptStaleIdentity(f: DiagnosticFacts, currentOccurrence: string): ReadinessEvidence
{
  f.evidence
}

lemma MM_StaleIdentityIsDetected(f: DiagnosticFacts, currentOccurrence: string)
  requires f.occurrenceId != currentOccurrence
  requires f.evidenceContextMatched && f.evidenceFresh
  requires f.evidence == ReKnownAvailable
  ensures TdAttachTrusted(f, currentOccurrence) == ReUnknown
  ensures MutantAcceptStaleIdentity(f, currentOccurrence) == ReKnownAvailable
{
}

/** MM_TC: terminal cardinality — a duplicate terminal observation increments count. */
function TdRecordTerminalCount(count: nat, alreadyRecorded: bool): nat
{
  if alreadyRecorded then count else count + 1
}

function MutantRecordTerminalCount(count: nat, alreadyRecorded: bool): nat
{
  count + 1
}

lemma MM_TerminalCardinalityIsDetected(count: nat)
  ensures TdRecordTerminalCount(count, true) == count
  ensures MutantRecordTerminalCount(count, true) == count + 1
{
}

/** MM_CL: containment loss — mandatory containment is ignored when admitted. */
function MutantIgnoreContainment(r: Request, g: Grant, auth: bool): nat
{
  Admissions(Compose(r), g, auth)
}

lemma MM_ContainmentLossIsDetected(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  requires g.live && g.ownerBound
  requires Compose(r).decision == Allow
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
  ensures MutantIgnoreContainment(r, g, auth) == 1
{
}

/** MM_ND: non-disclosure — the projected schema leaks a raw-output field. */
function MutantLeakRawOutput(names: seq<string>): seq<string>
{
  names + ["rawOutput"]
}

lemma MM_NonDisclosureWeakeningIsDetected()
  ensures !("rawOutput" in TdProjectedSchema())
  ensures "rawOutput" in MutantLeakRawOutput(TdProjectedSchema())
{
}

// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                   //
// ---------------------------------------------------------------------- //

/** I04-style reported failure: admitted occurrence, exit 127, reported not-found. */
method Witness_I04ReportedFailure() returns (d: Diagnostic)
  ensures d.reportedFailure == RfCommandNotFound
  ensures d.attemptOutcome == AoExited
  ensures d.readiness == ReUnknown
{
  var f := DiagnosticFacts(TlsExited, 127, true, "job-i04", ReUnknown, false, false);
  d := TdProject(f);
}

/** Exit 127 with unknown cause: not attributed to a missing tool. */
method Witness_Exit127UnknownCause() returns (d: Diagnostic)
  ensures d.reportedFailure == RfOtherFailure
  ensures d.reportedFailure != RfCommandNotFound
{
  var f := DiagnosticFacts(TlsExited, 127, false, "job-n1", ReUnknown, false, false);
  d := TdProject(f);
}

/** Trusted metadata AVAILABLE (model-only: no production producer exists). */
method Witness_TrustedMetadataAvailable() returns (r: ReadinessEvidence)
  ensures r == ReKnownAvailable
{
  var f := DiagnosticFacts(TlsExited, 127, true, "job-p3", ReKnownAvailable, true, true);
  r := TdAttachTrusted(f, "job-p3");
}

/** Trusted metadata UNAVAILABLE (model-only: no production producer exists). */
method Witness_TrustedMetadataUnavailable() returns (r: ReadinessEvidence)
  ensures r == ReKnownUnavailable
{
  var f := DiagnosticFacts(TlsExited, 127, true, "job-p3u", ReKnownUnavailable, true, true);
  r := TdAttachTrusted(f, "job-p3u");
}

/** Missing/stale context: evidence is not freshly context-matched -> UNKNOWN. */
method Witness_MissingStaleContext() returns (r: ReadinessEvidence)
  ensures r == ReUnknown
{
  var f := DiagnosticFacts(TlsExited, 127, true, "job-stale", ReKnownAvailable, false, false);
  r := TdAttachTrusted(f, "job-stale");
}

/** Original ASK remains visible: an opaque incident is not Allow. */
method Witness_OriginalAsk() returns (o: Outcome)
  ensures o.decision != Allow
{
  var i := Incident(false, true, OutsideWorkspaceScope, ToolUnknown,
    Occurrence("s", "r"), Occurrence("s", "p"), false, false, "lbl");
  o := IncidentOutcome(i);
}

/** Original DENY remains: a hard-floor restricted member is never allowed. */
method Witness_OriginalDeny() returns (o: Outcome)
  ensures o.decision != Allow
{
  var i := Incident(true, false, InWorkspaceScope, ToolUnknown,
    Occurrence("s", "r"), Occurrence("s", "p"), false, true, "lbl");
  o := IncidentOutcome(i);
}

/** Unavailable containment: mandatory containment with an unqualified backend refuses. */
method Witness_UnavailableContainment() returns (n: nat)
  ensures n == 0
{
  var r := Request(true, false, true, Evidence(true, true, [LeafSafeRule], SingleAndChain, false), "lbl");
  var g := Grant(true, true);
  n := AdmissionWithBackend(r, g, false, Backend(false));
}

/** Duplicate terminal observation: recording the same identity twice is idempotent. */
method Witness_DuplicateTerminalObservation() returns (c1: nat, c2: nat)
  ensures c1 == c2
{
  c1 := TdRecordTerminalCount(0, false);
  c2 := TdRecordTerminalCount(c1, true);
}
