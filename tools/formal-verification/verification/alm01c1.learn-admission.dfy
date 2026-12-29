// ACT-CLINEMM-ALM-01-C1-SANDBOX-CAPABILITY-LEARNING-AND-EXECUTABLE-CLOSURE-01 (W5)
//
// THIN VERSIONED ALM C1 CONTRACT.
//
// Scope (deliberately narrow): the IMPLEMENTED Learn selector, the
// capability/consent/owner binding and the receiving obligation. It does NOT
// model the OS sandbox kernel behaviour and it does NOT model full shell
// semantics; those are out of scope and remain unproven here.
//
// Reason vocabulary is the production vocabulary (selector reasons / refusal
// classes are abstracted to their structure: Absent, only-avoidable,
// independently-established).
//
// Evidence class of this model: STRUCTURAL SEMANTIC CONSERVATION only.

module Alm01C1 {

  // ---------------------------------------------------------------- vocabulary
  datatype ShadowKind = Allow | Ask | Deny

  datatype ShadowSource =
    | DiscretionaryOpaque   // host_mode_all_opaque_authority_indeterminate
    | DiscretionaryArgv     // host_mode_all_argv_projection_indeterminate
    | HardFloorRisk         // risk_hard_floor
    | OtherSource

  // Structural projection of the incumbent `refusalClasses` classification:
  //   NoClass        -> the classification was absent/empty
  //   OnlyAvoidable  -> non-empty and EVERY class is an avoidable composition class
  //   NonAvoidable   -> at least one independently established (protected) class
  datatype RefusalShape = NoClass | OnlyAvoidable | NonAvoidable

  datatype Disposition = OrdinaryAllow | LearnAdmitted | Protected | NoIntervention

  // ---------------------------------------------------------------- the boundary facts
  datatype Facts = Facts(
    shadowKind: ShadowKind,
    source: ShadowSource,
    refusal: RefusalShape,
    hostModeAll: bool,
    hostMandatorySeatbelt: bool,
    supportedRoute: bool,
    backendAvailable: bool,
    consentCurrent: bool,
    envelopeBound: bool,
    envelopeMatches: bool,
    exactSubject: bool,
    occurrenceReserved: bool
  )

  predicate Environment(f: Facts) {
    f.hostModeAll && f.hostMandatorySeatbelt && f.supportedRoute && f.backendAvailable
  }

  predicate Binding(f: Facts) {
    f.consentCurrent && f.envelopeBound && f.envelopeMatches && f.exactSubject
  }

  predicate EvidenceReady(f: Facts) {
    f.occurrenceReserved
  }

  // The declared eligible discretionary case (protections already excluded).
  predicate EligibleCase(f: Facts) {
    f.shadowKind == Ask &&
    f.source != HardFloorRisk &&
    (f.source == DiscretionaryArgv ||
     (f.source == DiscretionaryOpaque && f.refusal == OnlyAvoidable))
  }

  predicate Eligible(f: Facts) {
    EligibleCase(f) && Environment(f) && Binding(f) && EvidenceReady(f)
  }

  // The NORMATIVE selector, protections first — mirrors selectLearnAdmission.
  function Selector(f: Facts): Disposition {
    if f.shadowKind == Deny then Protected
    else if f.shadowKind == Allow then OrdinaryAllow
    else if f.shadowKind != Ask then NoIntervention
    else if f.source == HardFloorRisk then Protected
    else if f.source == DiscretionaryArgv then
      if Environment(f) && Binding(f) && EvidenceReady(f) then LearnAdmitted else NoIntervention
    else if f.source == DiscretionaryOpaque then
      if f.refusal == NoClass then NoIntervention
      else if f.refusal == NonAvoidable then Protected
      else if Environment(f) && Binding(f) && EvidenceReady(f) then LearnAdmitted else NoIntervention
    else NoIntervention
  }

  // ============================================================ OBLIGATION 1/2
  // Default/ordinary path conservation; shadow verdict never rewritten;
  // protections dominate Learn; no unknown authorization promotes.

  lemma OrdinaryPathConserved(f: Facts)
    ensures f.shadowKind == Allow ==> Selector(f) == OrdinaryAllow
    ensures f.shadowKind == Deny ==> Selector(f) == Protected
  {
  }

  lemma ShadowsNeverRewritten(f: Facts)
    ensures Selector(f) == LearnAdmitted ==> f.shadowKind == Ask
    ensures Selector(f) == LearnAdmitted ==> f.source == DiscretionaryOpaque || f.source == DiscretionaryArgv
    ensures f.source == HardFloorRisk ==> Selector(f) != LearnAdmitted
  {
  }

  lemma ProtectionsDominate(f: Facts)
    ensures f.shadowKind == Ask && f.source == HardFloorRisk ==> Selector(f) == Protected
    ensures f.source == DiscretionaryOpaque && f.refusal == NonAvoidable ==> Selector(f) != LearnAdmitted
    ensures !Environment(f) ==> Selector(f) != LearnAdmitted
    ensures !Binding(f) ==> Selector(f) != LearnAdmitted
    ensures !EvidenceReady(f) ==> Selector(f) != LearnAdmitted
  {
  }

  // No admission without the positive predicates (no unknown promotion).
  lemma NoAdmissionWithoutConsent(f: Facts)
    ensures !f.consentCurrent ==> Selector(f) != LearnAdmitted
  {
  }

  lemma NoAdmissionWithoutMatchingEnvelope(f: Facts)
    ensures !f.envelopeMatches ==> Selector(f) != LearnAdmitted
  {
  }

  lemma NoSuppressionWithoutReservedRecord(f: Facts)
    ensures !f.occurrenceReserved ==> Selector(f) != LearnAdmitted
  {
  }

  // The declared eligible case and ALL positive predicates, and nothing else.
  lemma AdmissionIffEligible(f: Facts)
    ensures Selector(f) == LearnAdmitted <==> Eligible(f)
  {
    if f.shadowKind == Deny {
    } else if f.shadowKind == Allow {
    } else if f.shadowKind != Ask {
    } else if f.source == HardFloorRisk {
    } else if f.source == DiscretionaryArgv {
    } else if f.source == DiscretionaryOpaque {
      if f.refusal == NoClass {
      } else if f.refusal == NonAvoidable {
      } else {
      }
    } else {
    }
  }

  // Positive reachability: the admitted case is not vacuous.
  function Witness(): Facts {
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true)
  }

  function WitnessOpaque(): Facts {
    Facts(Ask, DiscretionaryOpaque, OnlyAvoidable, true, true, true, true, true, true, true, true, true)
  }

  lemma PositiveReachability()
    ensures Selector(Witness()) == LearnAdmitted
    ensures Selector(WitnessOpaque()) == LearnAdmitted
  {
  }

  // ================================================================ OBLIGATION 3/4
  // Consent, owner/generation, effective envelope and subject/occurrence identity
  // are conserved through receiving; revocation or change after an await prevents
  // a new start. A Learn start implies independently required, prepared
  // containment; unavailable backend or failed prepare imply no Learn start.

  datatype Receiving = Receiving(
    admitted: bool,
    admittedGeneration: nat,
    generation: nat,
    ownerLive: bool,
    consentCurrent: bool,
    envelopeMatches: bool,
    subjectExact: bool,
    recorded: bool,
    backendAvailable: bool,
    prepared: bool
  )

  function ReceivingAdmits(r: Receiving): bool {
    r.admitted &&
    r.ownerLive &&
    r.consentCurrent &&
    r.envelopeMatches &&
    r.subjectExact &&
    r.recorded &&
    r.generation == r.admittedGeneration &&
    r.backendAvailable &&
    r.prepared
  }

  lemma StaleBindingNeverStarts(r: Receiving)
    ensures !r.ownerLive ==> !ReceivingAdmits(r)
    ensures !r.consentCurrent ==> !ReceivingAdmits(r)
    ensures !r.envelopeMatches ==> !ReceivingAdmits(r)
    ensures !r.subjectExact ==> !ReceivingAdmits(r)
    ensures r.generation != r.admittedGeneration ==> !ReceivingAdmits(r)
  {
  }

  lemma LearnStartImpliesContainment(r: Receiving)
    ensures ReceivingAdmits(r) ==> r.prepared
    ensures ReceivingAdmits(r) ==> r.envelopeMatches && r.recorded
  {
  }

  lemma BackendUnavailableNeverStarts(r: Receiving)
    ensures !r.backendAvailable ==> !ReceivingAdmits(r)
  {
  }

  lemma PrepareFailedNeverStarts(r: Receiving)
    ensures !r.prepared ==> !ReceivingAdmits(r)
  {
  }

  // ================================================================ OBLIGATION 5
  // At-most-once start per occurrence; a distinct repeat occurrence is permitted.

  function StartOnce(ms: multiset<string>, occ: string): multiset<string> {
    if ms[occ] == 0 then ms + multiset{occ} else ms
  }

  lemma AtMostOncePerOccurrence(ms: multiset<string>, occ: string)
    requires ms[occ] <= 1
    ensures StartOnce(ms, occ)[occ] <= 1
  {
  }

  lemma DuplicateStartRefused(ms: multiset<string>, occ: string)
    requires ms[occ] == 1
    ensures StartOnce(ms, occ) == ms
  {
  }

  lemma DistinctOccurrenceAllowed(ms: multiset<string>, a: string, b: string)
    requires a != b
    requires ms[b] == 0
    ensures StartOnce(ms, a)[b] == 0
    ensures StartOnce(StartOnce(ms, a), b)[b] == 1
  {
  }

  // ================================================================ OBLIGATION 6
  // Evidence counts/coverage conserve observed events; unknown/unavailable is
  // NOT a measured zero; the completion cut is idempotent and task-isolated.

  datatype NatOpt = Absent | Present(n: nat)

  datatype Report = Report(runId: string, admitted: nat, recorded: nat, dumpAvailable: bool)

  function DumpCount(r: Report): NatOpt {
    if r.dumpAvailable then Present(r.recorded) else Absent
  }

  lemma UnknownAvailabilityNotMeasuredZero(r: Report)
    ensures !r.dumpAvailable ==> DumpCount(r) == Absent
    ensures r.dumpAvailable ==> DumpCount(r) == Present(r.recorded)
  {
  }

  datatype CutState = CutState(cutCount: nat, report: Report)

  function CutOnce(s: CutState): CutState {
    if s.cutCount == 0 then CutState(1, s.report) else s
  }

  lemma CompletionCutIdempotent(s: CutState)
    ensures CutOnce(CutOnce(s)) == CutOnce(s)
  {
  }

  datatype MaybeReport = NotThisSession | ThisSession(report: Report)

  function CutFor(r: Report, sessionId: string): MaybeReport {
    if r.runId == sessionId then ThisSession(r) else NotThisSession
  }

  lemma CutTaskIsolated(r: Report, sessionId: string)
    ensures r.runId != sessionId ==> CutFor(r, sessionId) == NotThisSession
  {
  }
}
