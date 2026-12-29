// ACT-CLINEMM-ALM-02-PERSISTENT-GLOBAL-LEARN-AND-AUTONOMY-RECOVERY-01 (W3a)
//
// THIN VERSIONED ALM-02 SUCCESSOR CONTRACT.
//
// Scope (deliberately narrow): the PERSISTENT GLOBAL Learn preference and the
// AUTOMATIC per-task binding lifecycle. It CONSERVES the C1 selector/capability
// contract and the C2 receiving/consent contract by including them unchanged;
// the admission predicate below reuses the C1 `Selector` directly, so the
// incumbent protections are the authority contract, not a re-model.
//
// It does NOT model the OS sandbox kernel, real hashing, the external backend,
// wall-clock timing, persistence I/O or the webview; those are abstracted and
// remain unproven here. A model proof establishes structural semantics only.
//
// UX premise change (authorized by this ACT): the predecessor models required a
// per-task preview + explicit operator confirmation. ALM-02 replaces that UX
// with ONE persistent operator preference; capability and start predicates are
// conserved verbatim through C1/C2, not weakened.
//
// Evidence class of this model: STRUCTURAL SEMANTIC CONSERVATION.

include "alm01c2.receiving-consent.dfy"

module Alm02 {

  import opened Alm01C1
  import opened Alm01C2

  // ---------------------------------------------------- persistent preference
  datatype Pref = Pref(enabled: bool, revision: nat)

  function DefaultPref(): Pref { Pref(false, 0) }

  // Only a trusted durable operator write changes the preference.
  function Enable(p: Pref): Pref { Pref(true, p.revision + 1) }
  function Disable(p: Pref): Pref { Pref(false, p.revision + 1) }

  // A model/tool-shaped write attempt is NOT an operator write: no effect.
  function UntrustedWrite(p: Pref): Pref { p }

  // A failed durable write acknowledges nothing: the prior bytes remain.
  function FailedWrite(p: Pref): Pref { p }

  // ------------------------------------------------ per-task lifecycle state
  datatype Override = ONone | OAll | OLearn

  datatype Task = Task(
    pref: Pref,
    sessionId: nat,        // session the task override is bound to
    liveSession: nat,      // the active owner incarnation (0 = none)
    override: Override,
    generation: nat,       // bound-authority generation
    hasBinding: bool,      // a current Learn envelope binding exists
    bindingDigest: nat,    // exact capability digest the binding was made for
    confirmations: nat     // operator per-task confirmations performed
  )

  // Host start / restart: the hydrated preference, no task, no binding.
  function Hydrate(p: Pref): Task {
    Task(p, 0, 0, ONone, 0, false, 0, 0)
  }

  // Task allocation: the one-shot consumer resolves the GLOBAL preference to
  // the incumbent `all-learn` override, with NO per-task confirmation.
  function BeginTask(t: Task, session: nat): Task {
    Task(t.pref, session, session, if t.pref.enabled then OLearn else ONone, t.generation + 1, false, 0, 0)
  }

  // Automatic host-owned binding of the independently resolved CURRENT
  // envelope. It never binds under global OFF, never binds for a non-live
  // session and never asks the operator anything.
  function Bind(t: Task, digest: nat): Task {
    if t.pref.enabled && t.override == OLearn && t.sessionId != 0 && t.sessionId == t.liveSession
    then Task(t.pref, t.sessionId, t.liveSession, t.override, t.generation, true, digest, t.confirmations)
    else t
  }

  // Re-bind on a scope/capability change: the generation ADVANCES and a fresh
  // binding is made for the new envelope, so every token captured against the
  // previous generation stays invalid even though a valid current binding exists.
  function Rebind(t: Task, digest: nat): Task {
    if t.pref.enabled && t.override == OLearn && t.sessionId != 0 && t.sessionId == t.liveSession
    then Task(t.pref, t.sessionId, t.liveSession, t.override, t.generation + 1, true, digest, t.confirmations)
    else t
  }

  // Task completion / cancellation: task state is destroyed, the persistent
  // preference is NOT consumed and every captured token is invalidated by the
  // generation advance.
  function Complete(t: Task): Task {
    Task(t.pref, 0, 0, ONone, t.generation + 1, false, 0, 0)
  }

  function Cancel(t: Task): Task { Complete(t) }

  // Host restart: ONLY the persisted preference survives.
  function Reboot(t: Task): Task {
    Task(t.pref, 0, 0, ONone, t.generation + 1, false, 0, 0)
  }

  // Operator disables the global preference: revoke the Learn binding and
  // restore the ordinary (non-Learn) policy.
  function TurnOff(t: Task): Task {
    Task(Disable(t.pref), 0, 0, ONone, t.generation + 1, false, 0, 0)
  }

  // Operator enables the global preference (usable before any task exists).
  function TurnOn(t: Task, session: nat): Task {
    Task(Enable(t.pref), session, session, OLearn, t.generation + 1, false, 0, 0)
  }

  function Aba(t: Task, session: nat): Task { TurnOn(TurnOff(t), session) }

  // Owner/session replacement while resolving or preparing.
  function ReplaceOwner(t: Task, session: nat): Task {
    Task(t.pref, session, session, if t.pref.enabled then OLearn else ONone, t.generation + 1, false, 0, 0)
  }

  // -------------------------------------------------------------- admission
  // The positive admission decision. `tokenGen` is the generation captured
  // BEFORE the awaits; `owner` is the session asking; `capDigest` is the
  // independently observed receiving capability digest.
  predicate Admit(t: Task, f: Facts, owner: nat, capDigest: nat, tokenGen: nat) {
    t.pref.enabled &&
    t.override == OLearn &&
    owner != 0 &&
    t.sessionId == owner &&
    t.liveSession == owner &&
    t.hasBinding &&
    t.bindingDigest == capDigest &&
    tokenGen == t.generation &&
    Selector(f) == LearnAdmitted
  }

  function StartsLearn(t: Task, f: Facts, owner: nat, capDigest: nat, tokenGen: nat): bool {
    Admit(t, f, owner, capDigest, tokenGen)
  }

  // ============================================================ OBLIGATION 1
  // Default OFF; only a trusted durable operator write enables; a failed write
  // or a model-shaped write never enables.

  lemma DefaultOff()
    ensures Hydrate(DefaultPref()).pref.enabled == false
    ensures Hydrate(DefaultPref()).override == ONone
    ensures Hydrate(DefaultPref()).hasBinding == false
  {
  }

  lemma OnlyTrustedOperatorWrites(p: Pref)
    ensures UntrustedWrite(p) == p
    ensures FailedWrite(p) == p
    ensures Hydrate(UntrustedWrite(p)).pref == p
    ensures Hydrate(FailedWrite(p)).pref == p
    ensures !p.enabled ==> Hydrate(p).pref.enabled == false
    ensures Hydrate(p).pref.enabled ==> p.enabled
  {
  }

  lemma EnableIsExplicit(p: Pref)
    ensures Enable(p).enabled == true
    ensures Disable(p).enabled == false
    ensures p.enabled ==> Disable(p).revision > p.revision
  {
  }

  // ============================================================ OBLIGATION 2
  // Completion / cancel / restart NEVER consume the persistent preference.

  lemma CompletionDoesNotConsume(t: Task)
    ensures Complete(t).pref == t.pref
    ensures Cancel(t).pref == t.pref
    ensures Reboot(t).pref == t.pref
    ensures t.pref.enabled ==> Complete(t).pref.enabled
    ensures t.pref.enabled ==> Reboot(t).pref.enabled
  {
  }

  lemma RestartRetainsPersistedPreference(p: Pref)
    ensures Hydrate(p).pref.enabled == p.enabled
    ensures Reboot(Hydrate(p)).pref.enabled == p.enabled
    ensures Hydrate(Enable(p)).pref.enabled == true
    ensures Hydrate(Disable(Enable(p))).pref.enabled == false
  {
  }

  // ============================================================ OBLIGATION 3
  // Every freshly eligible task can AUTOMATICALLY acquire a current binding
  // under the persistent preference, with NO per-task confirmation.

  lemma AutomaticBindingNeedsNoConfirmation(t: Task, s: nat)
    requires t.pref.enabled && s != 0
    ensures Bind(BeginTask(t, s), 7).hasBinding == true
    ensures Bind(BeginTask(t, s), 7).confirmations == 0
    ensures Bind(BeginTask(t, s), 7).bindingDigest == 7
    ensures Bind(BeginTask(t, s), 7).sessionId == s
  {
  }

  lemma NoBindingUnderGlobalOff(t: Task, s: nat)
    requires !t.pref.enabled
    ensures Bind(BeginTask(t, s), 7).hasBinding == false
    ensures BeginTask(t, s).override == ONone
  {
  }

  lemma BindingNeverCrossesOwner(t: Task, s: nat, other: nat)
    requires s != 0 && other != s && other != 0 && t.pref.enabled
    ensures Bind(ReplaceOwner(t, other), 7).sessionId == other
    ensures Bind(ReplaceOwner(t, other), 7).bindingDigest == 7
    ensures ReplaceOwner(t, other).hasBinding == false
  {
  }

  // ============================================================ OBLIGATION 4
  // No admission without a CURRENT binding, the live owner, the global
  // preference, an un-stale generation and the exact receiving capability.

  lemma NoAdmissionWithoutCurrentBinding(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires !t.hasBinding
    ensures !Admit(t, f, o, c, g)
  {
  }

  lemma ForeignOwnerRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires o != t.liveSession
    ensures !Admit(t, f, o, c, g)
  {
  }

  lemma GlobalOffBlocks(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires !t.pref.enabled
    ensures !Admit(t, f, o, c, g)
  {
  }

  lemma StaleTokenRejectedAfterAba(t: Task, f: Facts, o: nat, c: nat)
    requires t.sessionId != 0
    ensures !Admit(Aba(t, t.sessionId), f, t.sessionId, c, t.generation)
  {
  }

  lemma StaleTokenRejectedAfterCompletion(t: Task, f: Facts, o: nat, c: nat)
    requires t.sessionId != 0 && o != 0
    ensures !Admit(Complete(t), f, o, c, t.generation)
  {
  }

  // A token captured BEFORE a re-bind is rejected even though a valid current
  // binding exists: the generation is the independent guard here.
  lemma StaleTokenRejectedAfterRebind(t: Task, f: Facts, c: nat)
    requires t.pref.enabled && t.sessionId != 0 && t.sessionId == t.liveSession
    ensures !Admit(Rebind(t, c), f, t.sessionId, c, t.generation)
  {
  }

  // The FRESH token captured after the re-bind IS admitted (non-vacuity of the
  // generation guard: it blocks the stale token, not every token).
  lemma RebindAdmitsWithFreshGeneration()
    ensures Admit(Rebind(RunNormalTask(), 43), EligibleFacts(), 1, 43, 2)
  {
  }

  lemma CapabilityMismatchRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires c != t.bindingDigest
    ensures !Admit(t, f, o, c, g)
  {
  }

  // ============================================================ OBLIGATION 5
  // Protected / non-eligible / unsupported / unreserved facts never admit.

  function EligibleFacts(): Facts {
    Facts(Ask, DiscretionaryArgv, NoClass, true, true, true, true, true, true, true, true, true)
  }

  lemma ProtectedOrNonEligibleRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires Selector(f) != LearnAdmitted
    ensures !Admit(t, f, o, c, g)
  {
  }

  lemma UnsupportedRouteRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires !f.supportedRoute
    ensures !Admit(t, f, o, c, g)
  {
    ProtectionsDominate(f);
  }

  lemma UnavailableBackendRejected(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires !f.backendAvailable
    ensures !Admit(t, f, o, c, g)
  {
    ProtectionsDominate(f);
  }

  lemma NoSuppressionWithoutReservation(t: Task, f: Facts, o: nat, c: nat, g: nat)
    requires !f.occurrenceReserved
    ensures !Admit(t, f, o, c, g)
  {
    ProtectionsDominate(f);
  }

  lemma HardFloorNeverPromoted(t: Task, o: nat, c: nat, g: nat)
    ensures !Admit(
      t,
      Facts(Ask, HardFloorRisk, NoClass, true, true, true, true, true, true, true, true, true),
      o, c, g)
  {
  }

  // ============================================================ NON-VACUITY
  // A normal supported scenario reaches an accepted first eligible command.

  function RunNormalTask(): Task {
    Bind(BeginTask(Hydrate(Enable(DefaultPref())), 1), 42)
  }

  lemma PositiveWitness()
    ensures Admit(RunNormalTask(), EligibleFacts(), 1, 42, 1)
  {
  }

  lemma PositiveWitnessIsLearnStarted()
    ensures StartsLearn(RunNormalTask(), EligibleFacts(), 1, 42, 1)
  {
  }

  // Two consecutive tasks under ONE enable, with no operator confirmation.
  function RunTwoTasks(): Task {
    var first := Complete(Bind(BeginTask(Hydrate(Enable(DefaultPref())), 1), 42));
    Bind(BeginTask(first, 2), 43)
  }

  lemma SecondTaskAdmittedWithoutReEnable()
    ensures Admit(RunTwoTasks(), EligibleFacts(), 2, 43, 3)
    ensures RunTwoTasks().confirmations == 0
  {
  }

  // A restart after enabling keeps the preference and admits a fresh task.
  lemma RestartThenFreshTaskAdmitted()
    ensures Admit(
      Bind(BeginTask(Reboot(RunNormalTask()), 3), 44),
      EligibleFacts(), 3, 44, 3)
  {
  }

  // A disable revokes the binding and blocks the next eligible command.
  lemma DisableRevokesAndBlocks()
    ensures !Admit(Bind(BeginTask(TurnOff(RunNormalTask()), 2), 42), EligibleFacts(), 2, 42, 2)
  {
  }

  // An ordinary-ALL (Learn OFF) task never admits a Learn start.
  lemma OrdinaryAllIsNotLearn()
    ensures !Admit(
      Bind(BeginTask(Hydrate(DefaultPref()), 1), 42),
      EligibleFacts(), 1, 42, 1)
  {
  }
}
