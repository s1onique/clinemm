// MUTANT c5c5_m12 of tools/formal-verification/verification/opd01c5c5.source-admission-successor.dfy
// Intended rejection obligation: P4 — the diagnostic would add a side effect to the functional state updater
// The gate REQUIRES this file to fail verification on its intended postcondition.
// ACT-CLINEMM-OPD-01-A02-SOURCE-ADMISSION-SUCCESSOR-QUALIFICATION-01 —
// SOURCE-BOUND SUCCESSOR QUALIFICATION MODEL (P1-P6).
//
// VERSIONED MINIMAL SUCCESSOR of the frozen OPD models. The two predecessor
// models (`opd01c3c3.terminal-application-authority.dfy` and
// `opd01c3c8.terminal-admission-atomicity.dfy`) are PRESERVED BYTE-EXACT and are
// only INCLUDED here (never modified, never redefined). This model adds ONLY the
// obligations that the genuine OPD-owned production delta (the C8-C1
// terminal-occurrence admission observation and the C8-C1-C1 bounded
// producer/reason attribution projection inside
// `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`) actually requires:
//
//   P1  Source evidence identity and exact subject binding.
//   P2  Successor admission conservation (frozen predecessors, no partial
//       evidence, no chronology/authority shortcut).
//   P3  Terminal owner/occurrence authority conservation — PER LIFECYCLE STATE,
//       not generalized from one observed state (reuses the frozen C8 semantics).
//   P4  Diagnostic noninterference: the added observation/capture cannot alter
//       verdicts, ownership, terminal outcomes, scheduling/accounting or
//       recovery effects.
//   P5  Evidence fidelity: established identity/attribution only, finite
//       permitted fields, honest unknown/redaction/loss semantics, absent facts
//       stay absent, no invented provenance.
//   P6  Predecessor composition and outcome conservation: only ALL-PASS composes
//       to PASS; failed/unavailable/interrupted/partial is never promoted.
//
// PROOF BOUNDARY (honest classification). This model proves the ABSTRACT
// identity/admission/conservation contract. It does NOT prove that a real
// filesystem hash equals the modeled digest, and it does NOT prove manifest
// authority. Those are established by the INDEPENDENT EXECUTED checks:
// `validateOpdSourceManifest` recomputes sha256 over the real bytes, and the
// executed oracle correspondence compares independently observed production
// rows against rows computed from this verified model. No model result here is
// promoted to live/OS enforcement, and no live occurrence is established.

include "../opd01c3c8.terminal-admission-atomicity.dfy"

module Opd01C5C5SourceAdmissionSuccessor {

  import C3 = Opd01C3C3TerminalApplicationAuthority
  import C8 = Opd01C3C8TerminalAdmissionAtomicity

  // =====================================================================
  // P1 — SOURCE EVIDENCE IDENTITY AND EXACT SUBJECT BINDING
  // =====================================================================
  // A subject is one source/dependency FILE identified by its authority-map
  // KEY and by the digest of its bytes. A receipt binds ONE key to ONE digest
  // over an EXPLICIT dependency scope. `establishedAt` records WHEN the receipt
  // was issued and carries no authority of its own.
  //
  // PROOF BOUNDARY: `digest` is an ABSTRACT content identity. The real
  // sha256-of-bytes binding is established by the executed validator, never by
  // this model (see the header).
  type SubjectKey = string
  type Digest = nat
  type ContentBytes = seq<nat>

  datatype Subject = Subject(key: SubjectKey, bytes: ContentBytes, digest: Digest)

  datatype Receipt = Receipt(
    subjectKey: SubjectKey,
    subjectDigest: Digest,
    scope: seq<SubjectKey>,
    establishedAt: nat
  )

  // Every dependency of the subject must be INSIDE the receipt's bound scope.
  function ScopeCovers(scope: seq<SubjectKey>, deps: seq<SubjectKey>): bool {
    forall d :: d in deps ==> d in scope
  }

  // The ONE admission predicate: exact key, exact digest, covered scope.
  function ReceiptAdmits(r: Receipt, s: Subject, deps: seq<SubjectKey>): bool {
    s.key == r.subjectKey && s.digest == r.subjectDigest && ScopeCovers(r.scope, deps)
  }

  // P1-positive (non-vacuity): the EXACT qualifying bytes ARE admitted.
  lemma P1_ExactSubjectAdmitted(r: Receipt, s: Subject, deps: seq<SubjectKey>)
    requires s.key == r.subjectKey
    requires s.digest == r.subjectDigest
    requires ScopeCovers(r.scope, deps)
    ensures ReceiptAdmits(r, s, deps)
  { }

  // P1-negative: CHANGED bytes of the same subject cannot inherit admission.
  lemma P1_ChangedBytesRefused(r: Receipt, s: Subject, deps: seq<SubjectKey>)
    requires s.digest != r.subjectDigest
    ensures !ReceiptAdmits(r, s, deps)
  { }

  // P1-negative: a digest match on a DIFFERENT file never admits this subject.
  lemma P1_DifferentFileDigestMatchRefused(r: Receipt, s: Subject, deps: seq<SubjectKey>)
    requires s.key != r.subjectKey
    ensures !ReceiptAdmits(r, s, deps)
  { }

  // P1-negative: an UNBOUND dependency refuses admission (the C8-C1-C1
  // production delta consumes a NEW module; until that module is inside the
  // bound scope the changed coordinator cannot be admitted).
  lemma P1_UnboundDependencyRefused(r: Receipt, s: Subject, deps: seq<SubjectKey>, d: SubjectKey)
    requires d in deps
    requires !(d in r.scope)
    ensures !ReceiptAdmits(r, s, deps)
  { }

  // P1 chronology: a LATER receipt timestamp confers NO admission.
  lemma P1_ChronologyConfersNoAdmission(r: Receipt, later: nat, s: Subject, deps: seq<SubjectKey>)
    requires s.digest != r.subjectDigest
    ensures !ReceiptAdmits(Receipt(r.subjectKey, r.subjectDigest, r.scope, later), s, deps)
  { }

  // P1 chronology: applicability is a PURE function of the bound identity and
  // scope — two receipts identical except for their establishment time admit
  // exactly the same subjects.
  lemma P1_ChronologyDoesNotChangeApplicability(r: Receipt, t1: nat, t2: nat, s: Subject, deps: seq<SubjectKey>)
    ensures ReceiptAdmits(Receipt(r.subjectKey, r.subjectDigest, r.scope, t1), s, deps) == ReceiptAdmits(r, s, deps)
    ensures ReceiptAdmits(Receipt(r.subjectKey, r.subjectDigest, r.scope, t2), s, deps) == ReceiptAdmits(r, s, deps)
  { }

  // P1 non-vacuity: the predecessor receipt REFUSES the successor candidate
  // bytes; a successor receipt bound to exactly those bytes AND to the new
  // dependency admits them.
  lemma P1_PredecessorReceiptRefusesSuccessorCandidate() {
    var pred := Receipt("production:coordinator", 100, ["production:coordinator"], 1);
    var candidate := Subject("production:coordinator", [1, 2, 3], 205);
    var deps := ["production:coordinator", "production:attribution"];
    var succ := Receipt("production:coordinator", 205, ["production:coordinator", "production:attribution"], 2);
    assert !ReceiptAdmits(pred, candidate, deps);
    assert ReceiptAdmits(succ, candidate, deps);
  }

  // =====================================================================
  // P2 — SUCCESSOR ADMISSION CONSERVATION
  // =====================================================================
  // The three load-bearing evidence classes a successor MUST actually have.
  datatype Evidence = Evidence(
    semanticVerified: bool,
    executableCorrespondence: bool,
    mutantsRejected: bool
  )

  function EvidenceComplete(e: Evidence): bool {
    e.semanticVerified && e.executableCorrespondence && e.mutantsRejected
  }

  datatype OptEvidence = NoEvidence | SomeEvidence(e: Evidence)

  // Frozen predecessor receipts are an APPEND-ONLY ledger: a successor
  // transition never rewrites, re-orders or removes a predecessor receipt.
  datatype Ledger = Ledger(receipts: seq<Receipt>)

  function Advance(l: Ledger, candidate: Receipt, e: Evidence, authority: bool): Ledger {
    if EvidenceComplete(e) && authority then Ledger(l.receipts + [candidate]) else l
  }

  // P2 conservation: predecessor receipts survive every transition byte-exact.
  lemma P2_PredecessorReceiptsImmutable(l: Ledger, candidate: Receipt, e: Evidence, authority: bool)
    ensures Advance(l, candidate, e, authority).receipts[..|l.receipts|] == l.receipts
    ensures |Advance(l, candidate, e, authority).receipts| >= |l.receipts|
  { }

  // P2-negative: missing evidence NEVER admits (no receipt is appended).
  lemma P2_MissingEvidenceRefused(l: Ledger, candidate: Receipt, authority: bool)
    ensures Advance(l, candidate, NoEvidenceCase(), authority) == l
  { }

  function NoEvidenceCase(): Evidence { Evidence(false, false, false) }

  // P2-negative: PARTIAL evidence never admits — each missing class alone is
  // sufficient to refuse the successor.
  lemma P2_PartialEvidenceMissingSemanticsRefused(l: Ledger, candidate: Receipt, authority: bool)
    ensures Advance(l, candidate, Evidence(false, true, true), authority) == l
  { }

  lemma P2_PartialEvidenceMissingExecutableRefused(l: Ledger, candidate: Receipt, authority: bool)
    ensures Advance(l, candidate, Evidence(true, false, true), authority) == l
  { }

  lemma P2_PartialEvidenceMissingMutantsRefused(l: Ledger, candidate: Receipt, authority: bool)
    ensures Advance(l, candidate, Evidence(true, true, false), authority) == l
  { }

  // P2-negative: WITHOUT the authorized lineage transition, complete evidence
  // alone cannot admit a successor.
  lemma P2_MissingAuthorityRefused(l: Ledger, candidate: Receipt, e: Evidence)
    requires EvidenceComplete(e)
    ensures Advance(l, candidate, e, false) == l
  { }

  // P2-positive (non-vacuity): complete evidence AND the authorized lineage
  // transition admit the successor and CONSERVE every predecessor.
  lemma P2_QualifiedSuccessorAdmitted(l: Ledger, candidate: Receipt, e: Evidence)
    requires EvidenceComplete(e)
    ensures Advance(l, candidate, e, true).receipts == l.receipts + [candidate]
    ensures Advance(l, candidate, e, true).receipts[..|l.receipts|] == l.receipts
    ensures |Advance(l, candidate, e, true).receipts| == |l.receipts| + 1
  { }

  // The composite successor verdict: evidence AND authority AND a receipt that
  // actually admits the candidate subject over its bound dependency scope.
  function SuccessorVerdict(
    candidate: Receipt,
    s: Subject,
    deps: seq<SubjectKey>,
    ev: OptEvidence,
    authority: bool
  ): bool {
    match ev
    case NoEvidence => false
    case SomeEvidence(e) => EvidenceComplete(e) && authority && ReceiptAdmits(candidate, s, deps)
  }

  lemma P2_NoEvidenceCannotAdmit(candidate: Receipt, s: Subject, deps: seq<SubjectKey>, authority: bool)
    ensures !SuccessorVerdict(candidate, s, deps, NoEvidence, authority)
  { }

  lemma P2_UnqualifiedSubjectCannotAdmit(candidate: Receipt, s: Subject, deps: seq<SubjectKey>, e: Evidence, authority: bool)
    requires s.digest != candidate.subjectDigest
    ensures !SuccessorVerdict(candidate, s, deps, SomeEvidence(e), authority)
  { }

  lemma P2_QualifiedSubjectAdmits(candidate: Receipt, s: Subject, deps: seq<SubjectKey>, e: Evidence)
    requires EvidenceComplete(e)
    requires ReceiptAdmits(candidate, s, deps)
    ensures SuccessorVerdict(candidate, s, deps, SomeEvidence(e), true)
  { }

  // =====================================================================
  // P3 — TERMINAL OWNER/OCCURRENCE AUTHORITY CONSERVATION (PER STATE)
  // =====================================================================
  // The frozen C8 admission predicate has THREE distinct lifecycle branches.
  // Each is qualified INDEPENDENTLY here: an observed one-state predicate is
  // never generalized to every lifecycle state.
  function Admitted(st: C8.State, arriving: C8.OptRun): bool { C8.Admits(st, arriving) }

  // P3 / Idle branch: an idle lifecycle admits any terminal (conserved positive
  // control — the successor does NOT narrow the incumbent semantics).
  lemma P3_IdleAdmits(st: C8.State, arriving: C8.OptRun)
    requires st.phase == C8.Idle
    ensures Admitted(st, arriving)
  { }

  // P3 / owner-bound branch: a DIFFERENT occurrence is rejected, and the WHOLE
  // current-owner semantic state (phase, stamp, owner, generation, translator,
  // marker, cause, history) is conserved with NO side effect.
  lemma P3_OwnerBoundForeignOccurrenceRejected(st: C8.State, r: C8.RunId)
    requires st.phase != C8.Idle
    requires st.owner.YesRun?
    requires r != st.owner.r
    ensures !Admitted(st, C8.YesRun(r))
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed) == st
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).owner == st.owner
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).phase == st.phase
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).stamp == st.stamp
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).history == st.history
  { }

  // P3 / owner-bound branch POSITIVE control: the accepted owner's OWN
  // occurrence is admitted and progresses (owner conserved, seq advances).
  lemma P3_OwnerBoundOwnOccurrenceAdmitted(st: C8.State, r: C8.RunId)
    requires st.phase != C8.Idle
    requires st.owner == C8.YesRun(r)
    ensures Admitted(st, C8.YesRun(r))
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).owner == st.owner
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).stamp == st.stamp + 1
    ensures C8.ApplyTerminal(st, C8.YesRun(r), true, C3.Unavailable, C8.Completed).phase == C8.Completed
  { }

  // P3 / pending-start branch: EVERY terminal (present or absent occurrence) is
  // rejected while a successor start is pending — including the legitimate
  // predecessor occurrence.
  lemma P3_PendingStartRejectsEveryTerminal(st: C8.State, arriving: C8.OptRun)
    requires st.phase != C8.Idle
    requires !st.owner.YesRun?
    requires st.pendingStart
    ensures !Admitted(st, arriving)
    ensures C8.ApplyTerminal(st, arriving, true, C3.Unavailable, C8.Completed) == st
    ensures C8.ApplyTerminal(st, arriving, true, C3.Unavailable, C8.Completed).history == st.history
  { }

  // P3 / unbound-owner branch (no owner, no pending start): conserved positive
  // control — the successor does NOT weaken or tighten this branch.
  lemma P3_UnboundOwnerAdmits(st: C8.State, arriving: C8.OptRun)
    requires st.phase != C8.Idle
    requires !st.owner.YesRun?
    requires !st.pendingStart
    ensures Admitted(st, arriving)
  { }

  // P3 side-effect conservation: a REJECTED terminal deposits no deferred marker
  // and cannot transfer the accepted generation (delegated to the frozen C8
  // obligation, reused unchanged).
  lemma P3_RejectedTerminalNoDeferredSideEffect(st: C8.State, arriving: C8.OptRun, interrupted: bool)
    requires !Admitted(st, arriving)
    ensures C8.Deposit(st, arriving, interrupted) == st
    ensures C8.Deposit(st, arriving, interrupted).marker == st.marker
    ensures C8.Deposit(st, arriving, interrupted).generation == st.generation
  {
    C8.FA2_RejectedTerminalDepositsNothing(st, arriving, interrupted);
  }

  // =====================================================================
  // P4 — DIAGNOSTIC NONINTERFERENCE
  // =====================================================================
  // The added C8-C1 capture and the C8-C1-C1 attribution projection are modeled
  // as a PURE READ that produces a RECORD — never as part of the functional
  // state updater. The seam is expressible as: verdict + next state (which never
  // mention the record) plus the record itself.
  datatype OccurrenceIdentity = NoOccurrence | YesOccurrence(r: C8.RunId)

  datatype Linkage = BoundExactOccurrence | Unbound
  datatype ProducerOrigin = RuntimeTerminalRecord | UnknownOrigin
  datatype ReasonClass =
    ReasonCompleted | ReasonMaxIterations | ReasonAborted | ReasonMistakeLimit |
    ReasonError | ReasonUnknown | ReasonRedacted

  datatype Capture = Capture(
    stage: string,
    verdict: bool,
    incomingTerminalOccurrence: OccurrenceIdentity,
    acceptedOwnerOccurrence: OccurrenceIdentity,
    producerOrigin: ProducerOrigin,
    producerLinkage: Linkage,
    terminalReasonClass: ReasonClass
  )

  datatype OptCapture = NoCapture | YesCapture(c: Capture)

  function IdentityOf(o: C8.OptRun): OccurrenceIdentity {
    if o.YesRun? then YesOccurrence(o.r) else NoOccurrence
  }

  // The attribution projection: `matches` is the number of retained runtime
  // terminal records whose OWN identity is this EXACT occurrence (the incumbent
  // exact-occurrence join fails closed on zero AND on ambiguity).
  function Attribution(observed: OccurrenceIdentity, matches: nat): (ProducerOrigin, Linkage) {
    if observed.NoOccurrence? then (UnknownOrigin, Unbound)
    else if matches == 1 then (RuntimeTerminalRecord, BoundExactOccurrence)
    else (UnknownOrigin, Unbound)
  }

  // The observation: a PURE READ of the state and the incoming event.
  function CaptureOf(
    st: C8.State,
    arriving: C8.OptRun,
    recorded: bool,
    matches: nat,
    rc: ReasonClass
  ): OptCapture {
    if !recorded then NoCapture
    else
      var links := Attribution(IdentityOf(arriving), matches);
      YesCapture(Capture(
        "terminal_occurrence_admission",
        C8.Admits(st, arriving),
        IdentityOf(arriving),
        IdentityOf(st.owner),
        links.0,
        links.1,
        rc
      ))
  }

  // The functional seam WITHOUT the observation (the pre-delta behavior).
  function AdmitUnobserved(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase
  ): (bool, C8.State) {
    (C8.Admits(st, arriving), C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase))
  }

  // The functional seam WITH the observation (the qualified successor).
  function AdmitObserved(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase,
    recorded: bool,
    matches: nat,
    rc: ReasonClass
  ): (bool, C8.State, OptCapture) {
    var v := C8.Admits(st, arriving);
    var cap := CaptureOf(st, arriving, recorded, matches, rc);
    (v, (if cap.YesCapture? && !v then C8.Supersede(C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase)) else C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase)), cap) // MUTANT M12
  }

  // P4 — the governing verdict and the next lifecycle state are IDENTICAL with
  // and without the observation, for EVERY state, EVERY event, EVERY evidence
  // configuration and EVERY recorder gate setting.
  lemma P4_DiagnosticNonInterference(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase,
    recorded: bool,
    matches: nat,
    rc: ReasonClass
  )
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).0
          == AdmitUnobserved(st, arriving, interrupted, cause, committedPhase).0
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).1
          == AdmitUnobserved(st, arriving, interrupted, cause, committedPhase).1
  { }

  // P4 — ownership, sequencing (accounting), generation, deferred marker and the
  // historical record are conserved: the observed seam changes none of them.
  lemma P4_AccountingAndOwnershipConserved(
    st: C8.State,
    arriving: C8.OptRun,
    interrupted: bool,
    cause: C3.Cause,
    committedPhase: C8.Phase,
    recorded: bool,
    matches: nat,
    rc: ReasonClass
  )
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).1.owner
          == C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).owner
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).1.stamp
          == C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).stamp
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).1.generation
          == C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).generation
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).1.marker
          == C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).marker
    ensures AdmitObserved(st, arriving, interrupted, cause, committedPhase, recorded, matches, rc).1.history
          == C8.ApplyTerminal(st, arriving, interrupted, cause, committedPhase).history
  { }

  // P4 — the captured verdict can NEVER disagree with the authority it observes
  // (the production computes ONE verdict and reuses it for both).
  lemma P4_CapturedVerdictEqualsGoverningVerdict(
    st: C8.State,
    arriving: C8.OptRun,
    matches: nat,
    rc: ReasonClass
  )
    ensures CaptureOf(st, arriving, true, matches, rc).YesCapture?
    ensures CaptureOf(st, arriving, true, matches, rc).c.verdict == C8.Admits(st, arriving)
  { }

  // P4 — DISARMED (the production default): no record is manufactured and there
  // is no observable state change.
  lemma P4_DisarmedProducesNoRecord(st: C8.State, arriving: C8.OptRun, matches: nat, rc: ReasonClass)
    ensures CaptureOf(st, arriving, false, matches, rc) == NoCapture
  { }

  // P4 — the diagnostic NEVER authorizes: even a fully attributed (bound) record
  // cannot admit a terminal the governing predicate rejects, and the lifecycle
  // stays conserved.
  lemma P4_BoundAttributionCannotAuthorizeRejectedTerminal(st: C8.State, arriving: C8.OptRun)
    requires !C8.Admits(st, arriving)
    // A BOUND attribution requires a PRESENT occurrence (an absent occurrence is
    // never attributed — see P5); the rejected-terminal conservation below holds
    // for every arrival, and this witness shows the strongest diagnostic case.
    requires arriving.YesRun?
    ensures CaptureOf(st, arriving, true, 1, ReasonUnknown).YesCapture?
    ensures CaptureOf(st, arriving, true, 1, ReasonUnknown).c.producerLinkage == BoundExactOccurrence
    ensures CaptureOf(st, arriving, true, 1, ReasonUnknown).c.verdict == false
    ensures AdmitObserved(st, arriving, true, C3.Unavailable, C8.Completed, true, 1, ReasonUnknown).0 == false
    ensures AdmitObserved(st, arriving, true, C3.Unavailable, C8.Completed, true, 1, ReasonUnknown).1 == st
  { }

  // =====================================================================
  // P5 — EVIDENCE FIDELITY
  // =====================================================================
  // The bounded reason classification is a FINITE vocabulary projection. The
  // raw value is never recorded: an absent/non-string value is `UNKNOWN`, a
  // free-form value outside the recognised vocabulary is `REASON_REDACTED`.
  datatype OptString = AbsentString | PresentString(s: string)

  function RecognizeLegacyReason(s: string): bool {
    s == "completed" || s == "max_iterations" || s == "aborted" ||
    s == "mistake_limit" || s == "error"
  }

  function ClassifyLegacyReason(r: OptString): ReasonClass {
    if r.AbsentString? then ReasonUnknown
    else if !RecognizeLegacyReason(r.s) then ReasonRedacted
    else if r.s == "completed" then ReasonCompleted
    else if r.s == "max_iterations" then ReasonMaxIterations
    else if r.s == "aborted" then ReasonAborted
    else if r.s == "mistake_limit" then ReasonMistakeLimit
    else ReasonError
  }

  // P5 — an ABSENT fact stays absent: it is never coerced, defaulted or
  // backfilled into a recognised class.
  lemma P5_AbsentReasonStaysUnknown()
    ensures ClassifyLegacyReason(AbsentString) == ReasonUnknown
  { }

  // P5 — the recognised closed vocabulary projects to its own class.
  lemma P5_RecognisedReasonsClassify()
    ensures ClassifyLegacyReason(PresentString("completed")) == ReasonCompleted
    ensures ClassifyLegacyReason(PresentString("max_iterations")) == ReasonMaxIterations
    ensures ClassifyLegacyReason(PresentString("aborted")) == ReasonAborted
    ensures ClassifyLegacyReason(PresentString("mistake_limit")) == ReasonMistakeLimit
    ensures ClassifyLegacyReason(PresentString("error")) == ReasonError
  { }

  // P5 — a FREE-FORM value is REDACTED (never recorded verbatim).
  lemma P5_FreeFormReasonRedacted(s: string)
    requires !RecognizeLegacyReason(s)
    ensures ClassifyLegacyReason(PresentString(s)) == ReasonRedacted
  { }

  // P5 — no disclosure: two DIFFERENT free-form values are indistinguishable in
  // the bounded record, so the record cannot reproduce either raw value.
  lemma P5_FreeFormValuesIndistinguishable(s1: string, s2: string)
    requires !RecognizeLegacyReason(s1)
    requires !RecognizeLegacyReason(s2)
    ensures ClassifyLegacyReason(PresentString(s1)) == ClassifyLegacyReason(PresentString(s2))
  { }

  // P5 — attribution truthfulness: only a UNIQUE exact-occurrence runtime record
  // binds; an absent occurrence, zero matches and ambiguous matches all stay
  // explicitly UNBOUND/UNKNOWN. A foreign identity never borrows another
  // occurrence's record (it yields zero matches).
  lemma P5_AbsentOccurrenceNeverAttributed(matches: nat)
    ensures Attribution(NoOccurrence, matches) == (UnknownOrigin, Unbound)
  { }

  lemma P5_ZeroMatchesUnbound(r: C8.RunId)
    ensures Attribution(YesOccurrence(r), 0) == (UnknownOrigin, Unbound)
  { }

  lemma P5_AmbiguousMatchesUnbound(r: C8.RunId, matches: nat)
    requires matches != 1
    ensures Attribution(YesOccurrence(r), matches) == (UnknownOrigin, Unbound)
  { }

  lemma P5_UniqueExactMatchBinds(r: C8.RunId)
    ensures Attribution(YesOccurrence(r), 1) == (RuntimeTerminalRecord, BoundExactOccurrence)
  { }

  // P5 — conserved absence in the RECORD itself: an absent incoming occurrence
  // is recorded as absent (NoOccurrence), NEVER backfilled from the accepted
  // owner or from the attribution evidence.
  lemma P5_AbsentIncomingRecordedAbsent(st: C8.State, matches: nat, rc: ReasonClass)
    ensures CaptureOf(st, C8.NoRun, true, matches, rc).YesCapture?
    ensures CaptureOf(st, C8.NoRun, true, matches, rc).c.incomingTerminalOccurrence == NoOccurrence
    ensures CaptureOf(st, C8.NoRun, true, matches, rc).c.producerOrigin == UnknownOrigin
    ensures CaptureOf(st, C8.NoRun, true, matches, rc).c.producerLinkage == Unbound
  { }

  // P5 — the incumbent accepted-owner identity is recorded as it IS: absent when
  // the coordinator has no bound accepted owner.
  lemma P5_AcceptedOwnerReflectsState(st: C8.State, arriving: C8.OptRun, matches: nat, rc: ReasonClass)
    ensures CaptureOf(st, arriving, true, matches, rc).YesCapture?
    ensures CaptureOf(st, arriving, true, matches, rc).c.acceptedOwnerOccurrence == IdentityOf(st.owner)
  { }

  // P5 — the record carries the FINITE reason class it was given (the bounded
  // projection is total: every raw value maps into the finite class set).
  lemma P5_EveryRawValueHasFiniteClass(r: OptString)
    ensures ClassifyLegacyReason(r) == ReasonUnknown ||
            ClassifyLegacyReason(r) == ReasonRedacted ||
            ClassifyLegacyReason(r) == ReasonCompleted ||
            ClassifyLegacyReason(r) == ReasonMaxIterations ||
            ClassifyLegacyReason(r) == ReasonAborted ||
            ClassifyLegacyReason(r) == ReasonMistakeLimit ||
            ClassifyLegacyReason(r) == ReasonError
  { }

  // =====================================================================
  // P6 — PREDECESSOR COMPOSITION AND OUTCOME CONSERVATION
  // =====================================================================
  datatype Outcome = Pass | Fail | Unavailable | Interrupted | Partial

  // The composed verdict of a verification roster. PASS requires a NON-EMPTY
  // roster in which EVERY obligation is PASS. A failed, unavailable, interrupted
  // or partial outcome is never promoted to PASS.
  function Compose(outcomes: seq<Outcome>): Outcome {
    if |outcomes| == 0 then Unavailable
    else if (forall i :: 0 <= i < |outcomes| ==> outcomes[i] == Pass) then Pass
    else if (exists i :: 0 <= i < |outcomes| && outcomes[i] == Fail) then Fail
    else if (exists i :: 0 <= i < |outcomes| && outcomes[i] == Interrupted) then Interrupted
    else if (exists i :: 0 <= i < |outcomes| && outcomes[i] == Partial) then Partial
    else Unavailable
  }

  // P6 — PASS iff a non-empty roster is uniformly PASS.
  lemma P6_PassRequiresAllPass(outs: seq<Outcome>)
    ensures Compose(outs) == Pass ==> |outs| > 0 && (forall i :: 0 <= i < |outs| ==> outs[i] == Pass)
    ensures (|outs| > 0 && (forall i :: 0 <= i < |outs| ==> outs[i] == Pass)) ==> Compose(outs) == Pass
  { }

  // P6 — an EMPTY roster is not a pass (no vacuous success).
  lemma P6_EmptyRosterNotPass()
    ensures Compose([]) == Unavailable
    ensures Compose([]) != Pass
  { }

  // P6 — non-PASS outcomes are never promoted, in isolation or in composition.
  lemma P6_FailureNeverPromoted()
    ensures Compose([Pass, Fail]) == Fail
    ensures Compose([Pass, Fail]) != Pass
  {
    var s := [Pass, Fail];
    assert |s| == 2 && s[0] == Pass && s[1] == Fail;
    assert !(forall i :: 0 <= i < |s| ==> s[i] == Pass);
    assert (exists i :: 0 <= i < |s| && s[i] == Fail);
  }

  lemma P6_UnavailableNeverPromoted()
    ensures Compose([Pass, Unavailable]) == Unavailable
    ensures Compose([Pass, Unavailable]) != Pass
  {
    var s := [Pass, Unavailable];
    assert |s| == 2 && s[0] == Pass && s[1] == Unavailable;
    assert !(forall i :: 0 <= i < |s| ==> s[i] == Pass);
    assert !(exists i :: 0 <= i < |s| && s[i] == Fail);
    assert !(exists i :: 0 <= i < |s| && s[i] == Interrupted);
    assert !(exists i :: 0 <= i < |s| && s[i] == Partial);
  }

  lemma P6_InterruptedNeverPromoted()
    ensures Compose([Pass, Interrupted]) == Interrupted
    ensures Compose([Pass, Interrupted]) != Pass
  {
    var s := [Pass, Interrupted];
    assert |s| == 2 && s[0] == Pass && s[1] == Interrupted;
    assert !(forall i :: 0 <= i < |s| ==> s[i] == Pass);
    assert !(exists i :: 0 <= i < |s| && s[i] == Fail);
    assert (exists i :: 0 <= i < |s| && s[i] == Interrupted);
  }

  lemma P6_PartialNeverPromoted()
    ensures Compose([Pass, Partial]) == Partial
    ensures Compose([Pass, Partial]) != Pass
  {
    var s := [Pass, Partial];
    assert |s| == 2 && s[0] == Pass && s[1] == Partial;
    assert !(forall i :: 0 <= i < |s| ==> s[i] == Pass);
    assert !(exists i :: 0 <= i < |s| && s[i] == Fail);
    assert !(exists i :: 0 <= i < |s| && s[i] == Interrupted);
    assert (exists i :: 0 <= i < |s| && s[i] == Partial);
  }

  // P6 — the successor TARGET composes every affected predecessor obligation
  // with the successor obligation: nothing is dropped and nothing is replaced.
  datatype Obligation = Obligation(name: string)

  function SuccessorTarget(predecessors: seq<Obligation>, successor: Obligation): seq<Obligation> {
    predecessors + [successor]
  }

  lemma P6_EveryPredecessorObligationApplies(predecessors: seq<Obligation>, successor: Obligation)
    ensures forall o :: o in predecessors ==> o in SuccessorTarget(predecessors, successor)
    ensures successor in SuccessorTarget(predecessors, successor)
    ensures |SuccessorTarget(predecessors, successor)| == |predecessors| + 1
    ensures SuccessorTarget(predecessors, successor)[..|predecessors|] == predecessors
  { }

  // P6 — unrelated guarantees are unchanged: a distinct obligation is never
  // removed, weakened or rewritten by the successor composition.
  lemma P6_UnrelatedGuaranteeUnchanged(predecessors: seq<Obligation>, successor: Obligation, o: Obligation)
    requires o != successor
    requires o in predecessors
    ensures o in SuccessorTarget(predecessors, successor)
  { }
}
