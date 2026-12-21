// ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01
// W4 — DAFNY MODEL of the PURE grant-commitment (lifecycle) contract.
//
// EXTENDED IN PLACE BY ACT-CLINEMM-AA-03-C2-GRANT-INVALIDATION-CONSERVATION-01
// (G1–G7). The C2 contract adds exactly two host-established facts to the same
// commitment boundary — `capabilityEnabled` at the commitment boundary and
// `grantLifecycleUnchanged` (no revocation / replacement / release of the
// session's grant record while the asynchronous confirmation was open) — and
// the two corresponding refusals. The C1 obligations L1–L5b are conserved over
// the extended facts. The C1 correspondence receipt in
// .factory/evidence/ACT-CLINEMM-AA-03-C1-.../ records the earlier model digest
// for the C1 subject; this revision is the C2 subject's model.
//
// This models ONLY the pure seam added by C1 in
// apps/vscode/src/sdk/task-work-ledger/task-evidence-grant-ingress.ts:
//
//   decideTaskEvidenceGrantCommit  <->  Decide
//
// The commitment boundary is where an ASYNCHRONOUS operator confirmation is
// turned into authority. The model states the LIFECYCLE contract over the facts
// the host establishes at that boundary, and proves:
//
//   L1 valid commit        a commit requires a positive confirmation AND a still
//                          current binding OCCURRENCE AND an unchanged task
//                          identity AND no conflicting standing grant
//   L2 invalidation safety a non-current / unbound / superseded request can
//                          never commit (no stale authority is created)
//   L3 identity/scope      a commit preserves the host-established subject: the
//      conservation        binding occurrence and task identity are unchanged
//   L4 decline conservation an unconfirmed request never reaches a refusal other
//                          than OperatorDeclined and never commits, whatever the
//                          other facts say
//   L5 positive lifecycle  a positively confirmed, still-current, unchanged
//                          subject DOES commit (non-vacuity of the contract)
//
// WHAT IS EXPLICITLY *NOT* PROVED (external obligations, stated as assumptions):
//   B1 the host grant registry refuses and records as modelled
//      (task-evidence-grant.ts);
//   B2 the binding OCCURRENCE identity and the committed task identity supplied
//      by the host really reflect the registered binding (session-host.ts
//      registry + committed snapshot);
//   B3 the operator control answers a DELIBERATE decision and nothing else can
//      answer it (extension.ts modal binding / scripted operator port);
//   B4 the capability activation seam reflects the true effective feature state
//      (dogfood-feature-activation.ts) — activation is availability, not grant;
//   B5 the concrete serializer: the 4096 UTF-16 code-unit bound is enforced and
//      measured on the exact model-facing payload by
//      buildTaskEvidenceViewAdmittedResponse + the tool, and is qualified
//      EXECUTABLY (R3 tests), not in this model.
// The parent F1–F7 model of the pure access/projection contract
// (aa03.task-evidence-view.dfy) is conserved unchanged; no filesystem, session
// store, kernel, event loop or OS behaviour is modelled here.

datatype CommitFacts = CommitFacts(
  operatorConfirmed: bool,
  capabilityEnabled: bool,
  bindingPresent: bool,
  bindingOccurrenceCurrent: bool,
  taskIdentityUnchanged: bool,
  grantLifecycleUnchanged: bool,
  conflictingStandingGrant: bool
)

datatype CommitRefusal =
  OperatorDeclined |
  CapabilityDisabled |
  TaskUnboundBeforeCommit |
  BindingSuperseded |
  TaskIdentityChanged |
  AuthorizationRequestSuperseded |
  ExistingGrantConflict

datatype CommitDecision = Commit | Refused(reason: CommitRefusal)

/**
 * THE COMMITMENT DECISION — mirrors decideTaskEvidenceGrantCommit exactly.
 * Fail closed, in frozen precedence: confirmation -> capability enabled ->
 * binding present -> binding OCCURRENCE current -> task identity unchanged ->
 * grant lifecycle unchanged -> no conflicting standing grant.
 */
function Decide(f: CommitFacts): CommitDecision {
  if !f.operatorConfirmed then Refused(OperatorDeclined)
  else if !f.capabilityEnabled then Refused(CapabilityDisabled)
  else if !f.bindingPresent then Refused(TaskUnboundBeforeCommit)
  else if !f.bindingOccurrenceCurrent then Refused(BindingSuperseded)
  else if !f.taskIdentityUnchanged then Refused(TaskIdentityChanged)
  else if !f.grantLifecycleUnchanged then Refused(AuthorizationRequestSuperseded)
  else if f.conflictingStandingGrant then Refused(ExistingGrantConflict)
  else Commit
}

/** L1 — VALID COMMIT: a commit requires every currency fact to hold. */
lemma L1ValidCommitRequiresAllCurrency(f: CommitFacts)
  ensures Decide(f) == Commit ==> f.operatorConfirmed
  ensures Decide(f) == Commit ==> f.capabilityEnabled
  ensures Decide(f) == Commit ==> f.bindingPresent
  ensures Decide(f) == Commit ==> f.bindingOccurrenceCurrent
  ensures Decide(f) == Commit ==> f.taskIdentityUnchanged
  ensures Decide(f) == Commit ==> f.grantLifecycleUnchanged
  ensures Decide(f) == Commit ==> !f.conflictingStandingGrant
{
}

/** L2 — INVALIDATION SAFETY: an invalidated in-flight decision never commits. */
lemma L2InvalidatedNeverCommits(f: CommitFacts)
  ensures (!f.operatorConfirmed || !f.capabilityEnabled || !f.bindingPresent ||
           !f.bindingOccurrenceCurrent || !f.taskIdentityUnchanged ||
           !f.grantLifecycleUnchanged || f.conflictingStandingGrant) ==> Decide(f) != Commit
{
}

/** L3 — IDENTITY/SCOPE CONSERVATION: a commit preserves the host subject. */
lemma L3CommitPreservesSubject(f: CommitFacts)
  ensures Decide(f) == Commit ==> f.bindingOccurrenceCurrent && f.taskIdentityUnchanged
{
}

/** L4 — DECLINE CONSERVATION: a non-confirmation cannot mutate authority. */
lemma L4DeclineIsAlwaysRefused(f: CommitFacts)
  ensures !f.operatorConfirmed ==> Decide(f) == Refused(OperatorDeclined)
  ensures !f.operatorConfirmed ==> Decide(f) != Commit
{
}

/** L5 — POSITIVE LIFECYCLE: a confirmed, still-current subject does commit. */
lemma L5ValidCommitExists(f: CommitFacts)
  ensures (f.operatorConfirmed && f.capabilityEnabled && f.bindingPresent &&
           f.bindingOccurrenceCurrent && f.taskIdentityUnchanged &&
           f.grantLifecycleUnchanged && !f.conflictingStandingGrant) <==> Decide(f) == Commit
{
}

/** L5b — LIFECYCLE PROGRESSION: release of the binding cannot commit a grant
 *  for a confirmation taken over the earlier occurrence. */
lemma L5bReleasedBindingNeverCommits(f: CommitFacts)
  requires f.operatorConfirmed && f.capabilityEnabled
  ensures !f.bindingPresent ==> Decide(f) == Refused(TaskUnboundBeforeCommit)
  ensures !f.bindingPresent ==> Decide(f) != Commit
{
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-AA-03-C2 — G1..G7 (invalidation + disablement conservation)
// ---------------------------------------------------------------------------

/** G1 — COMMITMENT NECESSITY: no authority without a valid current confirmed
 *  request AND an enabled capability. */
lemma G1CommitNecessity(f: CommitFacts)
  ensures Decide(f) == Commit ==>
    f.operatorConfirmed && f.capabilityEnabled && f.bindingPresent &&
    f.bindingOccurrenceCurrent && f.taskIdentityUnchanged &&
    f.grantLifecycleUnchanged && !f.conflictingStandingGrant
{
}

/** G2 — INVALIDATION CONSERVATION: a controlling invalidation taken while the
 *  confirmation was open (revocation / replacement / release) prevents the
 *  obsolete authority from establishing a grant, and is named as such. */
lemma G2InvalidationConservation(f: CommitFacts)
  requires f.operatorConfirmed && f.capabilityEnabled && f.bindingPresent &&
           f.bindingOccurrenceCurrent && f.taskIdentityUnchanged &&
           !f.grantLifecycleUnchanged
  ensures Decide(f) == Refused(AuthorizationRequestSuperseded)
  ensures Decide(f) != Commit
{
}

/** G2b — INVALIDATION, unconditionally: whatever the other facts say, a
 *  transitioned grant lifecycle cannot commit. */
lemma G2bInvalidationNeverCommits(f: CommitFacts)
  ensures !f.grantLifecycleUnchanged ==> Decide(f) != Commit
{
}

/** G3 — DISABLEMENT CONSERVATION: a disabled issuance context cannot establish
 *  new grant authority (availability is not permission, and a disabled
 *  capability grants nothing). */
lemma G3DisablementConservation(f: CommitFacts)
  requires f.operatorConfirmed
  ensures !f.capabilityEnabled ==> Decide(f) == Refused(CapabilityDisabled)
  ensures !f.capabilityEnabled ==> Decide(f) != Commit
{
}

/** G3b — DISABLEMENT, unconditionally. */
lemma G3bDisabledNeverCommits(f: CommitFacts)
  ensures !f.capabilityEnabled ==> Decide(f) != Commit
{
}

/** G4 — SCOPE AND IDENTITY CONSERVATION: a committed grant keeps the current
 *  binding occurrence and task identity, and no lifecycle transition can widen
 *  the scope or replace a standing grant. */
lemma G4ScopeAndIdentityConservation(f: CommitFacts)
  ensures Decide(f) == Commit ==> f.bindingOccurrenceCurrent
  ensures Decide(f) == Commit ==> f.taskIdentityUnchanged
  ensures Decide(f) == Commit ==> f.grantLifecycleUnchanged
  ensures Decide(f) == Commit ==> !f.conflictingStandingGrant
{
}

/** G5 — REFUSAL / DECLINE CONSERVATION: the decision is TOTAL — every outcome
 *  is either the single authorizing value Commit or a named Refused; no
 *  non-authorizing outcome mutates or creates permission (Decide is pure and
 *  only Commit authorizes; there is no state for a refusal to mutate). */
lemma G5RefusalConservation(f: CommitFacts)
  ensures Decide(f) == Commit || exists r :: Decide(f) == Refused(r)
  ensures !f.operatorConfirmed ==> Decide(f) == Refused(OperatorDeclined)
  ensures !f.operatorConfirmed ==> Decide(f) != Commit
{
}

/** G6 — POSITIVE CONTROL: a valid unchanged current authorization request over
 *  an enabled capability establishes the intended limited grant. */
lemma G6PositiveControl(f: CommitFacts)
  ensures (f.operatorConfirmed && f.capabilityEnabled && f.bindingPresent &&
           f.bindingOccurrenceCurrent && f.taskIdentityUnchanged &&
           f.grantLifecycleUnchanged && !f.conflictingStandingGrant) ==> Decide(f) == Commit
{
}

/** G7 — FRESH AUTHORIZATION DISTINCTION: an obsolete confirmation (lifecycle
 *  transitioned) refuses, while a genuinely fresh valid decision is a separate
 *  evaluation that commits. There is no implicit resurrection or inheritance of
 *  the invalidated authority. */
lemma G7FreshAuthorizationDistinction(obsolete: CommitFacts, renewed: CommitFacts)
  requires !obsolete.grantLifecycleUnchanged
  requires obsolete.operatorConfirmed && obsolete.capabilityEnabled &&
           obsolete.bindingPresent && obsolete.bindingOccurrenceCurrent &&
           obsolete.taskIdentityUnchanged && !obsolete.conflictingStandingGrant
  requires renewed == CommitFacts(true, true, true, true, true, true, false)
  ensures Decide(obsolete) == Refused(AuthorizationRequestSuperseded)
  ensures Decide(renewed) == Commit
  ensures Decide(obsolete) != Decide(renewed)
{
}
