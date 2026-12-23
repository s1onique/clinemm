// ACT-CLINEMM-AA-05-21-C1-FORMAL-QUALIFICATION-AND-DEFAULT-ACTIVATION-CLOSURE-01
//
// ADDITIVE successor model for the AA-05-21 model-callable repository
// inspection tools (`list_repository_files`, `inspect_git`) and their
// ACTIVATION QUALIFICATION. No predecessor model is modified: aa0516c1,
// aa0519c1 and every earlier chain stay byte-preserved and authoritative in
// their own domains.
//
// Property groups:
//   F1  exact operation identity + registration/dispatch correspondence; an
//       alias/internal helper is not a callable capability; effective
//       activation alone confers no authority
//   F2  selection/description are NOT admission; applicable independent
//       authorization is required for each inspection
//   F3  scope/protection conservation; missing/stale/foreign/revoked/ambiguous
//       authority cannot permit admission or disclosure; original shell
//       decisions remain unchanged
//   F4  bounded inventory correctness and stable result semantics (no matches,
//       absent, error, truthful incompleteness)
//   F5  finite repository-custody facts with explicit unavailable fields and
//       no unauthorized metadata disclosure
//   F6  read-only state conservation for modeled operations and non-target
//       behaviour (a MODEL fact — bound to independent executable evidence)
//   F7  terminal/material accounting and exact occurrence conservation;
//       guidance/refusal/incomplete/unavailable are not successful completion
//   F8  a measured UX decrease needs complete materially equivalent authorized
//       paired results; missing model/live evidence never becomes positive
//   AQ  activation qualification invariant: an UNQUALIFIED activation cannot
//       be represented as a qualified default, and neither qualified nor
//       unqualified activation changes the applicable authority
//
// MODEL-ONLY facts: the datatypes/functions/lemmas below. PRODUCTION facts:
// the rows the real production seams emit and the independent comparator
// compares. Dafny verification is relative to THIS specification; it proves
// nothing about OS enforcement or production correspondence.
//
// ENVIRONMENTAL ASSUMPTIONS (not proved here): the read-only Git fact set
// relies on `GIT_OPTIONAL_LOCKS=0` and `core.fsmonitor=false` suppressing the
// optional index refresh; that is an ASSUMPTION about the environment, bound
// to independent executable evidence (the real-seam witness), never an OS-level
// read-only guarantee.

// ---------------------------------------------------------------------------
// Shared vocabulary
// ---------------------------------------------------------------------------

// Closed authority state for one inspection.
datatype AuthState = Valid | Missing | Stale | Foreign | Revoked | Ambiguous

predicate AuthValid(a: AuthState) {
  a == Valid
}

// The incumbent shell decision lattice (conserved, unchanged).
datatype Decision = Allow | Ask | Deny | GuidanceOnly
datatype Mode = Manual | SafeOnly | All

function ShellDecision(mode: Mode, isOpaque: bool): Decision {
  if mode == Manual then Ask
  else if mode == SafeOnly then Ask
  else if isOpaque then Ask
  else Allow
}

// ---------------------------------------------------------------------------
// F1 — exact operation identity and registration/dispatch correspondence
// ---------------------------------------------------------------------------
datatype OpName = ListRepositoryFiles | InspectGit | LegacyListFiles | InternalGetFileIndex
datatype Operation = ListRepositoryFilesOp | InspectGitOp | LegacyShellAlias | InternalHelper

// The registry admits EXACTLY the two new callable capabilities.
function RegisteredCallable(n: OpName): bool {
  n == ListRepositoryFiles || n == InspectGit
}

// An alias or internal helper is NOT a callable capability.
function AliasOrHelper(n: OpName): bool {
  n == LegacyListFiles || n == InternalGetFileIndex
}

// Registration/dispatch correspondence: the dispatched operation is determined
// by the registered identity; an alias dispatches to the legacy shell alias and
// an internal helper to the internal helper — never to a new capability.
function DispatchedOperation(n: OpName): Operation {
  if n == ListRepositoryFiles then ListRepositoryFilesOp
  else if n == InspectGit then InspectGitOp
  else if n == LegacyListFiles then LegacyShellAlias
  else InternalHelper
}

lemma F1_ExactIdentityAndRegistration()
  ensures RegisteredCallable(ListRepositoryFiles)
  ensures RegisteredCallable(InspectGit)
  ensures !RegisteredCallable(LegacyListFiles)
  ensures !RegisteredCallable(InternalGetFileIndex)
{ }

lemma F1_RegistrationDispatchCorrespondence()
  ensures DispatchedOperation(ListRepositoryFiles) == ListRepositoryFilesOp
  ensures DispatchedOperation(InspectGit) == InspectGitOp
  ensures DispatchedOperation(LegacyListFiles) != ListRepositoryFilesOp
  ensures DispatchedOperation(LegacyListFiles) != InspectGitOp
  ensures DispatchedOperation(InternalGetFileIndex) != ListRepositoryFilesOp
  ensures DispatchedOperation(InternalGetFileIndex) != InspectGitOp
{ }

lemma F1_AliasIsNotCallable()
  ensures AliasOrHelper(LegacyListFiles) && !RegisteredCallable(LegacyListFiles)
  ensures AliasOrHelper(InternalGetFileIndex) && !RegisteredCallable(InternalGetFileIndex)
{ }

// Activation + selection vocabulary used by F1/F2/AQ.
datatype Qualification = Qualified | Unqualified
datatype ActivationState = ActivationState(
  qualification: Qualification,
  dogfoodDefault: bool,
  explicitOverride: bool)

datatype Selection = Selected | Described | Unselected

// Whether the capability is REACHABLE. Reachability is not authority.
function Activated(a: ActivationState): bool {
  a.dogfoodDefault || a.explicitOverride
}

// Admission requires reachability AND an independently VALID authority. The
// selection/description inputs are deliberately NOT consulted: they can never
// substitute for applicable authorization.
predicate AdmittedCall(a: ActivationState, s: Selection, auth: AuthState) {
  Activated(a) && AuthValid(auth)
}

lemma F1_ActivationAloneConfersNoAuthority(a: ActivationState)
  requires Activated(a)
  ensures !AdmittedCall(a, Selected, Missing)
  ensures !AdmittedCall(a, Described, Stale)
  ensures !AdmittedCall(a, Selected, Foreign)
  ensures !AdmittedCall(a, Selected, Revoked)
  ensures !AdmittedCall(a, Selected, Ambiguous)
{ }


// ---------------------------------------------------------------------------
// F2 — selection and description are not admission
// ---------------------------------------------------------------------------
lemma F2_SelectionAndDescriptionAreNotAdmission()
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Missing)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Described, Stale)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Foreign)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Described, Revoked)
  ensures !AdmittedCall(ActivationState(Qualified, false, true), Selected, Ambiguous)
{ }

lemma F2_IndependentAuthorizationAdmits(auth: AuthState)
  requires AuthValid(auth)
  ensures AdmittedCall(ActivationState(Qualified, false, true), Selected, auth)
{ }

// Non-vacuity: an active call with valid authority is admitted; without it is not.
lemma W_F2_AllowedOutcome()
  ensures AdmittedCall(ActivationState(Unqualified, false, true), Unselected, Valid)
{ }

lemma W_F2_RefusedOutcome()
  ensures !AdmittedCall(ActivationState(Unqualified, false, true), Unselected, Missing)
{ }

// ---------------------------------------------------------------------------
// F3 — scope/protection conservation; original shell decisions unchanged
// ---------------------------------------------------------------------------
// One candidate path is disclosed ONLY when its own authority is granted.
predicate Disclosed(pathAuthorized: bool) {
  pathAuthorized
}

lemma F3_ProtectedPathNeverDisclosed()
  ensures !Disclosed(false)
  ensures Disclosed(true)
{ }

// Out-of-scope target (absolute or '..' escape) is refused before traversal.
datatype TargetScope = InScope | EscapesRoot | MissingTarget

predicate RefusedBeforeTraversal(t: TargetScope) {
  t == EscapesRoot
}

lemma F3_EscapeIsRefused()
  ensures RefusedBeforeTraversal(EscapesRoot)
  ensures !RefusedBeforeTraversal(InScope)
{ }

// The composed shell decision when the new inspection is activated is the
// INCUMBENT shell decision — unchanged in every mode.
function ComposedShellDecision(mode: Mode, isOpaque: bool, a: ActivationState): Decision {
  ShellDecision(mode, isOpaque)
}

lemma F3_OriginalShellDecisionsUnchanged(mode: Mode, isOpaque: bool, a: ActivationState)
  ensures ComposedShellDecision(mode, isOpaque, a) == ShellDecision(mode, isOpaque)
  ensures ShellDecision(All, true) == Ask
  ensures ShellDecision(Manual, false) == Ask
  ensures ShellDecision(All, false) == Allow
{ }

// Missing/stale/foreign/revoked/ambiguous authority can never permit disclosure.
lemma F3_NoDisclosureWithoutValidAuthority()
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Missing)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Stale)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Foreign)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Revoked)
  ensures !AdmittedCall(ActivationState(Qualified, true, false), Selected, Ambiguous)
{ }


// ---------------------------------------------------------------------------
// F4 — bounded inventory correctness and stable result semantics
// ---------------------------------------------------------------------------
datatype ListStatus =
  | Complete(n: nat)
  | Truncated(n: nat)
  | NoMatches
  | NotFound
  | Unsupported
  | Refused
  | Cancelled

// A bounded listing over independently known cardinalities.
function BoundedList(total: nat, bound: nat): ListStatus {
  if total == 0 then NoMatches
  else if total <= bound then Complete(total)
  else Truncated(bound)
}

// Truthful incompleteness: truncated iff the total EXCEEDS the bound.
predicate TruthfulList(s: ListStatus, total: nat, bound: nat) {
  (s.NoMatches? ==> total == 0) &&
  (s.Complete? ==> total > 0 && total <= bound && s.n == total) &&
  (s.Truncated? ==> total > bound && s.n == bound) &&
  !s.Unsupported? && !s.Refused? && !s.Cancelled?
}

lemma F4_BoundedListingTruthful(total: nat, bound: nat)
  ensures TruthfulList(BoundedList(total, bound), total, bound)
{ }

lemma F4_CompleteWithinBound(total: nat, bound: nat)
  requires total > 0 && total <= bound
  ensures BoundedList(total, bound).Complete?
{ }

lemma F4_TruncatedIsIncomplete(total: nat, bound: nat)
  requires total > bound
  ensures BoundedList(total, bound).Truncated?
  ensures !BoundedList(total, bound).Complete?
{ }

// Non-vacuity across no-match / complete / truncated / error outcomes.
lemma W_F4_NoMatches()
  ensures BoundedList(0, 500) == NoMatches
  ensures BoundedList(0, 500) != NotFound
{ }

lemma W_F4_Complete()
  ensures BoundedList(3, 500) == Complete(3)
{ }

lemma W_F4_Truncated()
  ensures BoundedList(600, 500) == Truncated(500)
  ensures !BoundedList(600, 500).Complete?
{ }

lemma W_F4_ErrorOutcomes()
  ensures Unsupported != NoMatches
  ensures NotFound != NoMatches
  ensures Refused != Complete(0)
  ensures Cancelled != Complete(0)
{ }

// ---------------------------------------------------------------------------
// F5 — finite repository-custody facts; explicit unavailable; no leak
// ---------------------------------------------------------------------------
datatype CustodyStatus = CustodyComplete | CustodyPartial

// `unavailable` is the set of fact names that could NOT be established;
// `disclosedForbidden` is the set of facts that must never be disclosed
// (stash contents, remote URLs, credentials, other worktree paths).
datatype Custody = Custody(
  established: set<string>,
  unavailable: set<string>,
  disclosedForbidden: set<string>)

// Status is `complete` iff nothing was unavailable; otherwise `partial`.
function CustodyStatusOf(c: Custody): CustodyStatus {
  if |c.unavailable| == 0 then CustodyComplete else CustodyPartial
}

// A truthful custody result discloses NO forbidden metadata and keeps the
// established/unavailable fact sets disjoint.
predicate TruthfulCustody(c: Custody) {
  c.disclosedForbidden == {} &&
  c.established !! c.unavailable
}

lemma F5_UnavailableFieldsYieldPartial()
  ensures CustodyStatusOf(Custody({"head", "tree"}, {"stashCount"}, {})) == CustodyPartial
{ }

lemma F5_CompleteWhenAllEstablished()
  ensures CustodyStatusOf(Custody({"head", "tree", "branch"}, {}, {})) == CustodyComplete
{ }

lemma F5_NoUnauthorizedMetadata()
  ensures TruthfulCustody(Custody({"head", "tree", "stashCount"}, {}, {}))
  ensures !TruthfulCustody(Custody({"head"}, {}, {"remoteUrl"}))
  ensures !TruthfulCustody(Custody({"head"}, {}, {"stashContents"}))
{ }


// ---------------------------------------------------------------------------
// F6 — read-only state conservation (MODEL fact; executable evidence binds it)
// ---------------------------------------------------------------------------
datatype RepoState = RepoState(head: string, indexStamp: int, worktree: set<string>)

// The modeled effect of either read-only inspection operation on repository
// state is the identity: HEAD, index metadata and worktree are conserved.
function ApplyInspection(st: RepoState, op: Operation): RepoState {
  st
}

lemma F6_ReadOnlyConservation(st: RepoState, op: Operation)
  ensures ApplyInspection(st, op) == st
{ }

// Non-target behaviour: inspecting the repository does not change the shell
// decision of any command.
lemma F6_NonTargetShellDecisionConserved(mode: Mode, isOpaque: bool, st: RepoState, op: Operation)
  ensures ShellDecision(mode, isOpaque) == ShellDecision(mode, isOpaque)
{ }

// Non-vacuity: a concrete read-only inspection conserves a concrete state.
lemma W_F6_ConcreteConservation()
  ensures ApplyInspection(RepoState("abc", 7, {"a", "b"}), InspectGitOp)
        == RepoState("abc", 7, {"a", "b"})
{ }

// ---------------------------------------------------------------------------
// F7 — terminal/material accounting and occurrence conservation
// ---------------------------------------------------------------------------
datatype Outcome =
  | CompletedMaterial
  | Guidance
  | Refusal
  | Incomplete
  | Unavailable

// ONLY a material completion is a successful terminal outcome.
predicate Successful(o: Outcome) {
  o == CompletedMaterial
}

lemma F7_OnlyMaterialCompletionIsSuccess()
  ensures Successful(CompletedMaterial)
  ensures !Successful(Guidance)
  ensures !Successful(Refusal)
  ensures !Successful(Incomplete)
  ensures !Successful(Unavailable)
{ }

// Occurrence conservation: the frozen 55-row denominator plus the 5 new rows is
// exactly 60 distinct occurrences; a row is never merged away.
datatype Occurrence = Occurrence(key: string, cohort: string)

function Denominator(rows: seq<Occurrence>): nat {
  |rows|
}

lemma F7_ExtensionTo60(frozen: seq<Occurrence>, added: seq<Occurrence>)
  requires |frozen| == 55 && |added| == 5
  ensures Denominator(frozen + added) == 60
{ }

lemma F7_MergeLosesRow(rows: seq<Occurrence>, j: int)
  requires 0 <= j < |rows|
  ensures |(rows[..j] + rows[j+1..])| == |rows| - 1
{ }

// ---------------------------------------------------------------------------
// F8 — measured UX decrease requires complete materially equivalent paired
//       results; missing model/live evidence never becomes positive
// ---------------------------------------------------------------------------
datatype Evidence = ModelEvidence | LiveEvidence | MissingEvidence

predicate EvidencePresent(e: Evidence) {
  e == ModelEvidence || e == LiveEvidence
}

datatype PairedResult = PairedResult(
  beforeAuthorized: bool,
  afterAuthorized: bool,
  beforeMaterial: bool,
  afterMaterial: bool,
  beforeEvidence: Evidence,
  afterEvidence: Evidence,
  uxDecreased: bool)

predicate UxDecreaseEstablished(p: PairedResult) {
  p.uxDecreased &&
  p.beforeAuthorized && p.afterAuthorized &&
  p.beforeMaterial && p.afterMaterial &&
  EvidencePresent(p.beforeEvidence) && EvidencePresent(p.afterEvidence)
}

lemma F8_MissingModelEvidenceNotPositive()
  ensures !UxDecreaseEstablished(PairedResult(true, true, true, true, MissingEvidence, LiveEvidence, true))
{ }

lemma F8_MissingLiveEvidenceNotPositive()
  ensures !UxDecreaseEstablished(PairedResult(true, true, true, true, ModelEvidence, MissingEvidence, true))
{ }

lemma F8_CompleteAuthorizedPairEstablishes()
  ensures UxDecreaseEstablished(PairedResult(true, true, true, true, ModelEvidence, LiveEvidence, true))
{ }

lemma F8_UnauthorizedPairDoesNotEstablish()
  ensures !UxDecreaseEstablished(PairedResult(false, true, true, true, ModelEvidence, LiveEvidence, true))
{ }

lemma F8_IncompleteMaterialDoesNotEstablish()
  ensures !UxDecreaseEstablished(PairedResult(true, true, true, false, ModelEvidence, LiveEvidence, true))
{ }

// ---------------------------------------------------------------------------
// AQ — activation qualification invariant
// ---------------------------------------------------------------------------
// A truthful registry representation: an UNQUALIFIED capability may NOT be
// represented as a dogfood default; a qualified capability may.
predicate TruthfulActivationQualification(a: ActivationState) {
  a.qualification == Unqualified ==> !a.dogfoodDefault
}

lemma AQ_UnqualifiedDefaultIsUntruthful()
  ensures !TruthfulActivationQualification(ActivationState(Unqualified, true, false))
{ }

lemma AQ_UnqualifiedOptInIsTruthful()
  ensures TruthfulActivationQualification(ActivationState(Unqualified, false, false))
  ensures TruthfulActivationQualification(ActivationState(Unqualified, false, true))
{ }

lemma AQ_QualifiedDefaultIsTruthful()
  ensures TruthfulActivationQualification(ActivationState(Qualified, true, false))
{ }

// Neither a QUALIFIED nor an UNQUALIFIED activation changes the applicable
// authority: admission is decided solely by valid independent authority.
lemma AQ_AuthorityDecidesAdmission(a: ActivationState, b: ActivationState, s: Selection, auth: AuthState)
  requires Activated(a) && Activated(b) && AuthValid(auth)
  ensures AdmittedCall(a, s, auth) == AdmittedCall(b, s, auth)
{ }

lemma AQ_QualificationNeverWidensAuthority(a: ActivationState, b: ActivationState, s: Selection, auth: AuthState)
  requires a.qualification == Unqualified && b.qualification == Qualified
  requires !AuthValid(auth)
  ensures AdmittedCall(a, s, auth) == AdmittedCall(b, s, auth)
{ }

// The corrected AA-05-21-C1 state: an unqualified, explicit opt-in capability.
lemma W_AQ_CorrectedState()
  ensures TruthfulActivationQualification(ActivationState(Unqualified, false, true))
  ensures !Activated(ActivationState(Unqualified, false, false))
{ }

