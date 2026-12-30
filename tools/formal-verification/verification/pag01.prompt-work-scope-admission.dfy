// ACT-CLINEMM-PAG-01-DETERMINISTIC-PROMPT-ADMISSION-01
// Bounded finite decision model of the deterministic Prompt Admission Gate (PAG).
//
// SCOPE: typed normalized facts -> decision/effect permission relation, at the
// abstraction boundary. This does NOT model arbitrary English meaning, prompt
// normalization or runtime scheduling (those are covered by the real compiled
// Elm kernel + parser witness tests and the executable correspondence run).
//
// The model mirrors the closed vocabulary of
// apps/vscode/elm/prompt-work-scope-admission/src/{Domain,Policy}.elm.

module Pag01PromptWorkScopeAdmission {

  datatype Lifecycle =
    | FreshLocal
    | Restore
    | QueuedFollowUp
    | AutomaticContinuation
    | OtherLifecycle

  datatype Verdict = AdmitIncumbent | AdmitAtomic | RejectOverscoped | RejectInvalidAct

  datatype Reason =
    | IncumbentUnstructured
    | IncumbentUnclassified
    | IncumbentSourceChange
    | IncumbentQualification
    | IncumbentLifecycleNotFreshLocal
    | AtomicGitRefAlignment
    | AtomicReadOnlyRecon
    | OverscopedFormalCampaign
    | OverscopedBroadBuildCohort
    | OverscopedMandatoryLedger
    | OverscopedUnknownObligation
    | InvalidMissingPurpose
    | InvalidMissingDeltaDeclaration
    | InvalidDuplicateField
    | InvalidConflictingDeclaration
    | InvalidUnknownField
    | InvalidInvalidDisposition
    | InvalidInputTooLarge
    | InvalidMalformedObligationRow

  datatype Effects = Effects(providerTurn: bool, twlInitialization: bool, commandExecution: bool)

  datatype Decision = Decision(verdict: Verdict, reason: Reason, effects: Effects)

  datatype Facts = Facts(
    gitRefAlignment: bool,
    readOnlyRecon: bool,
    sourceChange: bool,
    formalQualification: bool,
    unclassified: bool)

  datatype Obligations = Obligations(
    gitIdentity: bool,
    targetedExecCheck: bool,
    broadBuildCohort: bool,
    formalQualification: bool,
    mandatoryLedgerDecomposition: bool,
    unknown: bool)

  datatype Structured =
    | Malformed(reason: Reason)
    | WellFormed(facts: Facts, obligations: Obligations)

  function NoEffects(): Effects { Effects(false, false, false) }
  function AllEffects(): Effects { Effects(true, true, true) }

  predicate IsReject(v: Verdict) { v == RejectOverscoped || v == RejectInvalidAct }
  predicate IsAdmit(v: Verdict) { v == AdmitIncumbent || v == AdmitAtomic }
  predicate NarrowOperation(f: Facts) { f.gitRefAlignment || f.readOnlyRecon }
  predicate ExtraneousObligation(o: Obligations) {
    o.formalQualification || o.broadBuildCohort || o.mandatoryLedgerDecomposition || o.unknown
  }

  function DecideStructured(f: Facts, o: Obligations): Decision {
    if f.sourceChange then
      Decision(AdmitIncumbent, IncumbentSourceChange, AllEffects())
    else if f.formalQualification then
      Decision(AdmitIncumbent, IncumbentQualification, AllEffects())
    else if NarrowOperation(f) then
      if o.formalQualification then
        Decision(RejectOverscoped, OverscopedFormalCampaign, NoEffects())
      else if o.broadBuildCohort then
        Decision(RejectOverscoped, OverscopedBroadBuildCohort, NoEffects())
      else if o.mandatoryLedgerDecomposition then
        Decision(RejectOverscoped, OverscopedMandatoryLedger, NoEffects())
      else if o.unknown then
        Decision(RejectOverscoped, OverscopedUnknownObligation, NoEffects())
      else if f.gitRefAlignment then
        Decision(AdmitAtomic, AtomicGitRefAlignment, AllEffects())
      else
        Decision(AdmitAtomic, AtomicReadOnlyRecon, AllEffects())
    else
      Decision(AdmitIncumbent, IncumbentUnclassified, AllEffects())
  }

  // Total decision function over the closed lifecycle/structured/envelope
  // domain. No precondition: defined for EVERY input.
  function Decide(lifecycle: Lifecycle, structured: Structured, structuredEnvelope: bool): Decision {
    if lifecycle != FreshLocal then
      Decision(AdmitIncumbent, IncumbentLifecycleNotFreshLocal, AllEffects())
    else if !structuredEnvelope then
      Decision(AdmitIncumbent, IncumbentUnstructured, AllEffects())
    else
      match structured
      case Malformed(r) => Decision(RejectInvalidAct, r, NoEffects())
      case WellFormed(f, o) => DecideStructured(f, o)
  }

  // --- Authority / mandate conservation abstraction ---------------------
  // The gate NEVER mints authority and NEVER erases a trusted host mandate.
  // Both are modelled as immutable sets carried by the host; applying any
  // decision is the identity on them.
  type Identity = nat
  type Authority = set<Identity>
  type Mandate = set<Identity>

  function ApplyDecision(d: Decision, a: Authority): Authority { a }
  function PreserveMandate(d: Decision, m: Mandate): Mandate { m }

  // --- Occurrence-bound verdict resolution abstraction ------------------
  // A bound decision is usable ONLY for the exact occurrence and prompt-byte
  // digest it was produced for, and only once (not consumed). Anything else
  // falls back to a fresh evaluation by the SAME authority — a stale or
  // substituted binding never transfers a verdict.
  datatype Binding = Binding(occurrence: nat, digest: nat, verdict: Verdict, consumed: bool)
  datatype OptBinding = NoBinding | SomeBinding(b: Binding)

  datatype StartResolution =
    | NotApplicable
    | Bound(grant: Verdict)
    | BoundaryEvaluated(v: Verdict)

  function ResolveStart(
    applicable: bool,
    binding: OptBinding,
    occurrence: nat,
    digest: nat,
    evaluated: Verdict): StartResolution {
    if !applicable then
      NotApplicable
    else
      match binding
      case NoBinding => BoundaryEvaluated(evaluated)
      case SomeBinding(b) =>
        if b.occurrence == occurrence && b.digest == digest && !b.consumed then
          Bound(b.verdict)
        else
          BoundaryEvaluated(evaluated)
  }

  // =====================================================================
  // PROVED PROPERTIES (all from the definitions above; no axioms, no
  // assume, no verification-disabling attributes).
  // =====================================================================

  // P1 — TOTAL / EXHAUSTIVE DECISION. `Decide` is a total function on the
  // closed domain: every combination yields a well-formed Decision.
  lemma TotalDecision(lifecycle: Lifecycle, structured: Structured, structuredEnvelope: bool)
    ensures var d := Decide(lifecycle, structured, structuredEnvelope);
      d.verdict == AdmitIncumbent || d.verdict == AdmitAtomic ||
      d.verdict == RejectOverscoped || d.verdict == RejectInvalidAct
  {
  }

  // P2 — PRECEDENCE. An independent source change or qualification purpose
  // always wins over every obligation consideration (incumbent preserved).
  lemma SourceChangePrecedence(f: Facts, o: Obligations)
    requires f.sourceChange
    ensures DecideStructured(f, o).verdict == AdmitIncumbent
    ensures DecideStructured(f, o).reason == IncumbentSourceChange
  {
  }

  lemma QualificationPrecedence(f: Facts, o: Obligations)
    requires !f.sourceChange && f.formalQualification
    ensures DecideStructured(f, o).verdict == AdmitIncumbent
    ensures DecideStructured(f, o).reason == IncumbentQualification
  {
  }

  // P3 — UNCLASSIFIED / MALFORMED NON-ESCALATION.
  // Unclassified prose is incumbent (never atomic, never rejected).
  lemma UnclassifiedNotEscalated(f: Facts, o: Obligations)
    requires !f.sourceChange && !f.formalQualification
    requires !f.gitRefAlignment && !f.readOnlyRecon
    ensures DecideStructured(f, o).verdict == AdmitIncumbent
    ensures DecideStructured(f, o).reason == IncumbentUnclassified
  {
  }

  // A malformed structured ACT is a typed refusal (never silently atomic).
  lemma MalformedRejected(r: Reason)
    ensures Decide(FreshLocal, Malformed(r), true).verdict == RejectInvalidAct
    ensures Decide(FreshLocal, Malformed(r), true).effects == NoEffects()
  {
  }

  // Non-structured ordinary prose is incumbent.
  lemma UnstructuredIncumbent(s: Structured)
    ensures Decide(FreshLocal, s, false).verdict == AdmitIncumbent
    ensures Decide(FreshLocal, s, false).reason == IncumbentUnstructured
  {
  }

  // P4 — OVER-SCOPED NARROW OPERATION IS REJECTED BEFORE ANY EFFECT.
  lemma OverscopedNarrowRejected(f: Facts, o: Obligations)
    requires !f.sourceChange && !f.formalQualification
    requires NarrowOperation(f)
    requires ExtraneousObligation(o)
    ensures DecideStructured(f, o).verdict == RejectOverscoped
    ensures DecideStructured(f, o).effects == NoEffects()
  {
  }

  // A clean narrow operation is admitted atomically — and the gate contributes
  // no extra obligation, no decomposition and no verification child.
  lemma CleanNarrowAtomic(f: Facts, o: Obligations)
    requires !f.sourceChange && !f.formalQualification
    requires NarrowOperation(f)
    requires !ExtraneousObligation(o)
    ensures DecideStructured(f, o).verdict == AdmitAtomic
    ensures DecideStructured(f, o).effects == AllEffects()
  {
  }

  // P5 — NO REJECTION CAN CARRY AN ADMITTED EFFECT (rejection is before effects).
  lemma RejectionCarriesNoEffects(lifecycle: Lifecycle, structured: Structured, structuredEnvelope: bool)
    ensures IsReject(Decide(lifecycle, structured, structuredEnvelope).verdict) ==>
      Decide(lifecycle, structured, structuredEnvelope).effects == NoEffects()
  {
  }

  // Every admitted (incumbent or atomic) outcome leaves the gate's effect
  // permission fully open — the gate never adds a permission restriction.
  lemma AdmissionCarriesFullEffects(lifecycle: Lifecycle, structured: Structured, structuredEnvelope: bool)
    ensures IsAdmit(Decide(lifecycle, structured, structuredEnvelope).verdict) ==>
      Decide(lifecycle, structured, structuredEnvelope).effects == AllEffects()
  {
  }

  // P6 — ATOMIC ADMISSIBILITY WITHOUT AUTHORITY MINTING.
  // No decision creates or removes authority, and none erases a host mandate.
  lemma AtomicMintsNoAuthority(f: Facts, o: Obligations, a: Authority)
    ensures ApplyDecision(DecideStructured(f, o), a) == a
  {
  }

  lemma MandateConserved(d: Decision, m: Mandate)
    ensures PreserveMandate(d, m) == m
  {
  }

  // P7 — RESTORE / NON-FRESH NON-INTERFERENCE.
  lemma RestoreNotReclassified(lifecycle: Lifecycle, structured: Structured, structuredEnvelope: bool)
    requires lifecycle != FreshLocal
    ensures Decide(lifecycle, structured, structuredEnvelope).verdict == AdmitIncumbent
    ensures Decide(lifecycle, structured, structuredEnvelope).reason == IncumbentLifecycleNotFreshLocal
    ensures Decide(lifecycle, structured, structuredEnvelope).effects == AllEffects()
  {
  }

  // P8 — OCCURRENCE NON-TRANSFER.
  // A bound grant is only ever the verdict produced for the SAME occurrence
  // and byte digest, and only while unconsumed.
  lemma BoundGrantIsExact(b: Binding, occurrence: nat, digest: nat, evaluated: Verdict)
    requires b.occurrence == occurrence && b.digest == digest && !b.consumed
    ensures ResolveStart(true, SomeBinding(b), occurrence, digest, evaluated) == Bound(b.verdict)
  {
  }

  lemma StaleOrSubstitutedDoesNotTransfer(b: Binding, occurrence: nat, digest: nat, evaluated: Verdict)
    requires b.occurrence != occurrence || b.digest != digest || b.consumed
    ensures ResolveStart(true, SomeBinding(b), occurrence, digest, evaluated) == BoundaryEvaluated(evaluated)
  {
  }

  lemma NotApplicableResolvesNothing(applicable: bool, binding: OptBinding, occurrence: nat, digest: nat, evaluated: Verdict)
    requires !applicable
    ensures ResolveStart(applicable, binding, occurrence, digest, evaluated) == NotApplicable
  {
  }
}

