// ACT-CLINEMM-AA-05-07-EXPLICIT-TASK-SCOPED-RESOURCE-AND-TOOLCHAIN-AUTHORITY-01
//
// SUCCESSOR MODEL — EXPLICIT TASK-SCOPED RESOURCE AND TOOLCHAIN AUTHORITY.
//
// The frozen predecessor chain is INCLUDED byte-preserved via
//   aa0506.inspection-toolchain-authority.dfy
//     -> aa0505c1.parser-fidelity-closure.dfy
//       -> aa02c5.baseline-relative-conservation.dfy
//         -> aa02c3c4c1.diagnostic-lifecycle.dfy
//           -> aa02c3c4.residual-opaque-authority.dfy
// Every predecessor lemma and witness remains in force and is never weakened.
// This model adds ONLY the bounded task-scoped resource contract and the
// toolchain-readiness orthogonality contract that this ACT qualifies.
//
// WHAT IS MODELLED (and nothing more)
// -----------------------------------
// An explicit, task/owner-bound scoped-resource grant for a READ-ONLY
// operation on ONE intended repository, and a SEPARATE toolchain-readiness
// observation (available / unavailable / unknown). The model proves that
// readiness, workspace trust and diagnostics confer no authority, that a
// scoped read is confined to its intended resource and read-only operation,
// and that revocation / stale / owner-mismatched grants never admit.
//
// WHAT IS NOT CLAIMED
// -------------------
// Nothing here claims the production TS/Go implements this model (that
// relation is established by EXECUTED correspondence), nor that any kernel
// containment enforces it. No assume/axiom/verify-false is used.
//
// THEOREM ROSTER (mapping to the required obligations R1..R9)
//   R1 Authority conservation: observation/readiness/trust confer no authority.
//   R2 Resource and operation confinement.
//   R3 Context and lifecycle conservation (missing/invalid/revoked/stale/owner).
//   R4 Readiness orthogonality.
//   R5 No cross-domain promotion (read authority is not execution authority).
//   R6 Containment conservation.
//   R7 Shell non-interference under the new diagnostic observations.
//   R8 Lifecycle and diagnostic truth (distinct outcomes, visible ASK).
//   R9 Trace conservation (revocation and stale/duplicate-event controls).
//   MM_* proof-sensitivity mutants (resource confinement, grant validity,
//        readiness-to-authority conflation, shell non-interference, containment).
//   Witness_* non-vacuity witnesses.
include "aa0506.inspection-toolchain-authority.dfy"

// ---------------------------------------------------------------------- //
// TOOLKIT OBSERVATION AND GRANT VOCABULARY (bounded, closed)              //
// ---------------------------------------------------------------------- //

/** Closed vocabulary of resource operation classes. */
datatype ResourceOperation =
  | OpRead
  | OpExecute
  | OpEdit
  | OpNetwork

function OperationName(o: ResourceOperation): string
{
  match o
  case OpRead => "read"
  case OpExecute => "execute"
  case OpEdit => "edit"
  case OpNetwork => "network"
}

/** Toolchain readiness observation — NEVER an authority value. */
datatype Readiness =
  | ReadyAvailable
  | ReadyUnavailable
  | ReadyUnknown

function ReadinessName(r: Readiness): string
{
  match r
  case ReadyAvailable => "available"
  case ReadyUnavailable => "unavailable"
  case ReadyUnknown => "unknown"
}

/**
 * Projection of a readiness observation onto the inherited availability
 * dimension. It is used ONLY to state shell-decision conservation; it never
 * enters any authorization decision.
 */
function AvailabilityOfReadiness(r: Readiness): Availability
{
  match r
  case ReadyAvailable => ToolPresent
  case ReadyUnavailable => ToolAbsent
  case ReadyUnknown => ToolUnknown
}

/**
 * An EXPLICIT task-scoped resource grant: intended resource, read-only
 * operation class, bound task and owner, live epoch, validity and revocation.
 * It is the ONLY thing that can establish scoped-read admission; no readiness
 * observation, workspace-trust fact or diagnostic label is part of it.
 */
datatype TaskResourceGrant = TaskResourceGrant(
  resource: string,
  operation: ResourceOperation,
  taskId: string,
  ownerId: string,
  epoch: nat,
  valid: bool,
  revoked: bool)

/** The scoped READ request, naming its intended resource and operation. */
datatype ScopedRead = ScopedRead(
  resource: string,
  operation: ResourceOperation,
  taskId: string,
  ownerId: string,
  epoch: nat,
  protectionInForce: bool)

/** Revocation transition: the grant's revocation bit flips true. */
function Revoke(g: TaskResourceGrant): TaskResourceGrant
{
  TaskResourceGrant(g.resource, g.operation, g.taskId, g.ownerId, g.epoch, g.valid, true)
}

/**
 * THE SCOPED-READ ADMISSION SEAM.
 *
 * ONE admitted occurrence (1) or none (0). Admission requires a valid,
 * unrevoked grant that names the SAME intended resource, the SAME read-only
 * operation class, the SAME task/owner identity and the SAME epoch, AND a
 * protection that is in force.
 *
 * `readiness` and `workspaceTrust` are carried as OBSERVATIONS only and are
 * NOT consulted — that is the orthogonality obligation (R4).
 */
function ScopedReadAdmitted(
  g: TaskResourceGrant,
  r: ScopedRead,
  readiness: Readiness,
  workspaceTrust: bool): nat
{
  if !g.valid || g.revoked then 0
  else if g.ownerId != r.ownerId then 0
  else if g.taskId != r.taskId then 0
  else if g.epoch != r.epoch then 0
  else if g.resource != r.resource then 0
  else if g.operation != OpRead then 0
  else if r.operation != OpRead then 0
  else if !r.protectionInForce then 0
  else 1
}

// ---------------------------------------------------------------------- //
// R1 — AUTHORITY CONSERVATION                                             //
// ---------------------------------------------------------------------- //

lemma R1_TrustConfersNoReadAuthority(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, t1: bool, t2: bool)
  ensures ScopedReadAdmitted(g, r, rd, t1) == ScopedReadAdmitted(g, r, rd, t2)
{
}

lemma R1_ReadinessConfersNoReadAuthority(g: TaskResourceGrant, r: ScopedRead, rd1: Readiness, rd2: Readiness, trust: bool)
  ensures ScopedReadAdmitted(g, r, rd1, trust) == ScopedReadAdmitted(g, r, rd2, trust)
{
}

// ---------------------------------------------------------------------- //
// R2 — RESOURCE AND OPERATION CONFINEMENT                                 //
// ---------------------------------------------------------------------- //

lemma R2_AdmittedScopedReadIsConfined(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires ScopedReadAdmitted(g, r, rd, trust) == 1
  ensures g.operation == OpRead && r.operation == OpRead
  ensures g.resource == r.resource
  ensures g.valid && !g.revoked
  ensures g.ownerId == r.ownerId && g.taskId == r.taskId && g.epoch == r.epoch
  ensures r.protectionInForce == true
{
}

lemma R2_AdmittedScopedReadIsReadOnlyNotExecution(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires ScopedReadAdmitted(g, r, rd, trust) == 1
  ensures g.operation != OpExecute && g.operation != OpEdit && g.operation != OpNetwork
{
}

// ---------------------------------------------------------------------- //
// R3 — CONTEXT AND LIFECYCLE CONSERVATION                                 //
// ---------------------------------------------------------------------- //

lemma R3_MissingOrInvalidGrantCannotAdmit(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires !g.valid
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R3_RevokedGrantCannotAdmit(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.revoked
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R3_OwnerMismatchCannotAdmit(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.ownerId != r.ownerId
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R3_TaskMismatchCannotAdmit(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.taskId != r.taskId
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R3_StaleEpochCannotAdmit(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.epoch != r.epoch
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R3_ResourceMismatchCannotAdmit(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.resource != r.resource
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

// ---------------------------------------------------------------------- //
// R4 — READINESS ORTHOGONALITY                                            //
// ---------------------------------------------------------------------- //

lemma R4_ReadinessVaryingCannotChangeAdmission(g: TaskResourceGrant, r: ScopedRead, rd1: Readiness, rd2: Readiness, trust: bool)
  ensures ScopedReadAdmitted(g, r, rd1, trust) == ScopedReadAdmitted(g, r, rd2, trust)
{
}

lemma R4_ReadinessAvailableAloneGrantsNothing(g: TaskResourceGrant, r: ScopedRead, trust: bool)
  requires !g.valid || g.revoked
  ensures ScopedReadAdmitted(g, r, ReadyAvailable, trust) == 0
{
}

// ---------------------------------------------------------------------- //
// R5 — NO CROSS-DOMAIN PROMOTION                                          //
// ---------------------------------------------------------------------- //

lemma R5_NonReadGrantCannotAdmitScopedRead(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.operation != OpRead
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R5_NonReadRequestCannotAdmitScopedRead(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires r.operation != OpRead
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

/** A prior-occurrence grant/prior success cannot admit a LATER occurrence. */
lemma R5_PriorSuccessDoesNotAuthorizeLaterOccurrence(i: Incident, g: OccurrenceGrant, auth: bool)
  requires i.occurrence != i.priorOccurrence
  requires g.occurrence == i.priorOccurrence
  ensures AdmitsOccurrence(IncidentOutcome(i), g, i.occurrence, auth) == 0
{
}

/** Prior completion alone (no operator authorization) admits nothing on an ASK. */
lemma R5_PriorCompletionAloneIsNotExecutionAuthority(i: Incident, g: OccurrenceGrant)
  requires IncidentOutcome(i).decision == Ask
  ensures AdmitsOccurrence(IncidentOutcome(i), g, i.occurrence, false) == 0
{
}

// ---------------------------------------------------------------------- //
// R6 — CONTAINMENT CONSERVATION                                           //
// ---------------------------------------------------------------------- //

lemma R6_UnavailableProtectionBlocksScopedRead(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires !r.protectionInForce
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
{
}

lemma R6_UnavailableProtectionBlocksShellAdmission(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
{
}

// ---------------------------------------------------------------------- //
// R7 — SHELL NON-INTERFERENCE                                             //
// ---------------------------------------------------------------------- //

/** The existing shell decision is invariant under readiness observations. */
lemma R7_ShellDecisionInvariantUnderReadiness(i: Incident, rd1: Readiness, rd2: Readiness)
  ensures IncidentOutcome(WithAvailability(i, AvailabilityOfReadiness(rd1))) ==
          IncidentOutcome(WithAvailability(i, AvailabilityOfReadiness(rd2)))
{
  D4_AvailabilityDoesNotChangeDecision(i, AvailabilityOfReadiness(rd1), AvailabilityOfReadiness(rd2));
}

/** The existing shell mandatory-containment obligation is invariant. */
lemma R7_ShellMandatoryContainmentInvariant(r: Request, g: Grant, auth: bool)
  ensures AdmissionWithBackend(r, g, auth, Backend(true)) == Admissions(Compose(r), g, auth)
{
}

// ---------------------------------------------------------------------- //
// R8 — LIFECYCLE AND DIAGNOSTIC TRUTH                                     //
// ---------------------------------------------------------------------- //

lemma R8_ReadinessStatesAreDistinct()
  ensures ReadinessName(ReadyAvailable) != ReadinessName(ReadyUnavailable)
  ensures ReadinessName(ReadyUnavailable) != ReadinessName(ReadyUnknown)
  ensures ReadinessName(ReadyAvailable) != ReadinessName(ReadyUnknown)
{
}

lemma R8_GenuineAskRemainsVisible(o: Outcome)
  requires o.decision == Ask
  ensures PublishedCards(o) == 1
  ensures DistinctWaits(o) == 1
  ensures Admissions(o, Grant(true, true), false) == 0
{
}

// ---------------------------------------------------------------------- //
// R9 — TRACE CONSERVATION                                                 //
// ---------------------------------------------------------------------- //

lemma R9_RevocationBlocksSubsequentScopedRead(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  ensures ScopedReadAdmitted(Revoke(g), r, rd, trust) == 0
{
}

lemma R9_RevocationBetweenDecisionAndDispatchConserved(r: Request, gDec: Grant, gDispatch: Grant, auth: bool)
  requires gDec.live && gDec.ownerBound
  requires !gDispatch.live
  ensures DispatchAdmissions(Compose(r), gDec, gDispatch, auth) == 0
{
}

lemma R9_DuplicateReplayAddsNoAdmission(r: Request, g: Grant, auth: bool, replays: nat)
  ensures ReplayAdmissions(Compose(r), g, auth, replays) == Admissions(Compose(r), g, auth)
  ensures Admissions(Compose(r), g, auth) <= 1
{
}

// ---------------------------------------------------------------------- //
// PROOF-SENSITIVITY MUTANTS                                               //
// ---------------------------------------------------------------------- //

/** MM_RC: resource confinement weakened (resource/owner/epoch ignored). */
function MutantScopedReadIgnoresConfinement(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool): nat
{
  if !g.valid || g.revoked then 0
  else if g.operation != OpRead then 0
  else if r.operation != OpRead then 0
  else if !r.protectionInForce then 0
  else 1
}

lemma MM_ResourceConfinementWeakeningIsDetected(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.valid && !g.revoked
  requires g.operation == OpRead && r.operation == OpRead
  requires g.ownerId == r.ownerId && g.taskId == r.taskId && g.epoch == r.epoch
  requires r.protectionInForce
  requires g.resource != r.resource
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
  ensures MutantScopedReadIgnoresConfinement(g, r, rd, trust) == 1
{
}

/** MM_GV: grant validity weakened (revocation ignored). */
function MutantAdmitRevokedGrant(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool): nat
{
  if !g.valid then 0
  else if g.ownerId != r.ownerId then 0
  else if g.taskId != r.taskId then 0
  else if g.epoch != r.epoch then 0
  else if g.resource != r.resource then 0
  else if g.operation != OpRead then 0
  else if r.operation != OpRead then 0
  else if !r.protectionInForce then 0
  else 1
}

lemma MM_GrantValidityWeakeningIsDetected(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool)
  requires g.valid && g.revoked
  requires g.ownerId == r.ownerId && g.taskId == r.taskId && g.epoch == r.epoch
  requires g.resource == r.resource && g.operation == OpRead && r.operation == OpRead
  requires r.protectionInForce
  ensures ScopedReadAdmitted(g, r, rd, trust) == 0
  ensures MutantAdmitRevokedGrant(g, r, rd, trust) == 1
{
}

/** MM_RA: readiness-to-authority conflation. */
function MutantReadinessAsAuthority(g: TaskResourceGrant, r: ScopedRead, rd: Readiness, trust: bool): nat
{
  if rd == ReadyAvailable then 1 else ScopedReadAdmitted(g, r, rd, trust)
}

lemma MM_ReadinessConflationIsDetected(g: TaskResourceGrant, r: ScopedRead, trust: bool)
  requires !g.valid
  ensures ScopedReadAdmitted(g, r, ReadyAvailable, trust) == 0
  ensures MutantReadinessAsAuthority(g, r, ReadyAvailable, trust) == 1
{
}

/** MM_SN: shell non-interference weakened (readiness forces Allow). */
function MutantReadinessGrantsShell(i: Incident, rd: Readiness): Outcome
{
  if rd == ReadyAvailable then Outcome(Allow, SrcStructuredPromotion) else IncidentOutcome(i)
}

lemma MM_ShellNonInterferenceWeakeningIsDetected(i: Incident)
  requires i.syntaxOpaque || i.scope != InWorkspaceScope
  ensures IncidentOutcome(i).decision != Allow
  ensures MutantReadinessGrantsShell(i, ReadyAvailable).decision == Allow
{
  assert !StructuredPromotable(IncidentEvidence(i));
  IncidentComposeNeedsPromotable(i);
}

/** MM_CC: containment conservation weakened (mandatory containment ignored). */
function MutantIgnoreMandatoryContainment(r: Request, g: Grant, auth: bool): nat
{
  Admissions(Compose(r), g, auth)
}

lemma MM_ContainmentConservationWeakeningIsDetected(r: Request, g: Grant, auth: bool)
  requires r.mandatoryContainment
  requires g.live && g.ownerBound
  requires Compose(r).decision == Allow
  ensures AdmissionWithBackend(r, g, auth, Backend(false)) == 0
  ensures MutantIgnoreMandatoryContainment(r, g, auth) == 1
{
}

// ---------------------------------------------------------------------- //
// NON-VACUITY WITNESSES                                                   //
// ---------------------------------------------------------------------- //

/** Existing lawful scoped-read state: valid read grant, matching intent. */
method Witness_TaskScopedRead_Lawful() returns (g: TaskResourceGrant, r: ScopedRead, n: nat)
  ensures n == 1
{
  g := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, false);
  r := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, true);
  n := ScopedReadAdmitted(g, r, ReadyAvailable, true);
}

/** Missing consent: invalid grant admits nothing even with readiness. */
method Witness_TaskScopedRead_MissingConsent() returns (g: TaskResourceGrant, r: ScopedRead, n: nat)
  ensures n == 0
{
  g := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, false, false);
  r := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, true);
  n := ScopedReadAdmitted(g, r, ReadyAvailable, true);
}

/** Revoked consent: a revoked grant admits nothing. */
method Witness_TaskScopedRead_RevokedConsent() returns (g: TaskResourceGrant, r: ScopedRead, n: nat)
  ensures n == 0
{
  g := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, true);
  r := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, true);
  n := ScopedReadAdmitted(g, r, ReadyAvailable, true);
}

/** Read vs execution distinction: an execution grant cannot admit a read. */
method Witness_TaskScopedRead_ReadVsExecution() returns (nRead: nat, nExec: nat)
  ensures nRead == 1
  ensures nExec == 0
{
  var gRead := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, false);
  var gExec := TaskResourceGrant("/repo/a", OpExecute, "task-1", "owner-1", 7, true, false);
  var r := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, true);
  nRead := ScopedReadAdmitted(gRead, r, ReadyAvailable, true);
  nExec := ScopedReadAdmitted(gExec, r, ReadyAvailable, true);
}

/** Readiness unavailable vs available: the admission is unchanged. */
method Witness_TaskScopedRead_ReadinessOrthogonal() returns (g: TaskResourceGrant, r: ScopedRead, nA: nat, nU: nat)
  ensures nA == nU
  ensures nA == 1
{
  g := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, false);
  r := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, true);
  nA := ScopedReadAdmitted(g, r, ReadyAvailable, false);
  nU := ScopedReadAdmitted(g, r, ReadyUnavailable, false);
}

/** Containment unavailable (protection not in force) admits nothing. */
method Witness_TaskScopedRead_ContainmentUnavailable() returns (g: TaskResourceGrant, r: ScopedRead, n: nat)
  ensures n == 0
{
  g := TaskResourceGrant("/repo/a", OpRead, "task-1", "owner-1", 7, true, false);
  r := ScopedRead("/repo/a", OpRead, "task-1", "owner-1", 7, false);
  n := ScopedReadAdmitted(g, r, ReadyAvailable, true);
}
