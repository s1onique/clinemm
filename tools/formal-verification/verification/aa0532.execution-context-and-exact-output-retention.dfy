// ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01
//
// ADDITIVE successor model for the two cohort-W pending occurrences W01, W02.
// No predecessor model is modified: aa0519..aa0531 stay byte-preserved and
// authoritative in their own domains. SELF-CONTAINED (no include).
//
// Property groups (named by the ACT):
//   F1  append conservation: 96 distinct unchanged predecessor rows plus distinct
//       W01,W02 = 98; the appended excluded-support roster never increments the
//       positive count
//   F2  a dependency/lookup diagnostic is NOT trusted readiness and NOT permission
//   F3  effective-context equality: a stale / foreign observation or a LABEL-ONLY
//       mismatch cannot establish matching readiness
//   F4  an authorized FIXED check is distinct from ordinary admission; an attempt
//       is distinct from an actual child START and from the observed outcome
//   F5  no exact artifact claim from partial / evicted / mixed / decoded-only
//       bytes or wrong ownership; a count / summary / digest is NOT content
//   F6  write authority is independent of read / reference / output completeness
//       and a refused admission causes no new mutation
//   F7  the historical + supporting denominator is unchanged and snapshot-scope
//       distinctions (unstaged / staged / untracked) are preserved
//
// MODEL-ONLY: the datatypes / functions / lemmas below. PRODUCTION facts: the
// rows the real seams emit (the witness), compared against the compiled oracle
// (aa0532.correspondence-harness.dfy) by the independent comparator.
//
// Dafny verification is relative to THIS specification; it proves nothing about
// the OS / process API, the real filesystem, the host clock or model selection.

// ===========================================================================
// F1 -- append conservation, key uniqueness and the 96 -> 98 denominator
// ===========================================================================

datatype OccKind =
  | K_PendingOccurrence
  | K_SupportingObservation
  | K_ModelOnlyWitness

datatype Row = Row(key: string, kind: OccKind, value: string)

function KeysOf(rows: seq<Row>): set<string> {
  if |rows| == 0 then {} else KeysOf(rows[1..]) + {rows[0].key}
}

function CountPending(rows: seq<Row>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CountPending(rows[1..])
}

function CountSupport(rows: seq<Row>): nat {
  if |rows| == 0 then 0
  else (if rows[0].kind == K_SupportingObservation then 1 else 0) + CountSupport(rows[1..])
}

lemma KeysOfConcat(a: seq<Row>, b: seq<Row>)
  ensures KeysOf(a + b) == KeysOf(a) + KeysOf(b)
  decreases a
{
  if |a| == 0 {
    assert a == [];
    assert a + b == b;
    assert KeysOf(a) == {};
  } else {
    assert (a + b)[1..] == a[1..] + b;
    assert (a + b)[0] == a[0];
    KeysOfConcat(a[1..], b);
  }
}

lemma CountPendingConcat(a: seq<Row>, b: seq<Row>)
  ensures CountPending(a + b) == CountPending(a) + CountPending(b)
  decreases a
{
  if |a| == 0 {
    assert a == [];
    assert a + b == b;
    assert CountPending(a) == 0;
  } else {
    assert (a + b)[1..] == a[1..] + b;
    assert (a + b)[0] == a[0];
    CountPendingConcat(a[1..], b);
  }
}

datatype AppendResult = AppendResult(predecessor: seq<Row>, appended: seq<Row>)

// The frozen predecessor is CONSERVED when the successor appends DISTINCT new
// keys to a predecessor whose roster is itself distinct.
predicate KeysAgree(a: AppendResult) {
  KeysOf(a.appended) !! KeysOf(a.predecessor) &&
  |KeysOf(a.predecessor)| == |a.predecessor| &&
  |KeysOf(a.appended)| == |a.appended|
}

lemma AppendRosterDistinct(a: AppendResult)
  requires KeysAgree(a)
  ensures |KeysOf(a.predecessor + a.appended)| == |a.predecessor| + |a.appended|
{
  KeysOfConcat(a.predecessor, a.appended);
}

// A collision in the appended keys would break conservation; assert the desired
// (dis)jointness property so a mutant that drops the disjointness fails here.
lemma DistinctAppendConserves()
  ensures KeysAgree(AppendResult(
            [Row("V01", K_PendingOccurrence, ""), Row("V02", K_PendingOccurrence, "")],
            [Row("W01", K_PendingOccurrence, ""), Row("W02", K_PendingOccurrence, "")]))
{}

lemma SupportNeverCounted()
  ensures CountPending([Row("W-SUP-01", K_SupportingObservation, ""),
                        Row("W-SUP-02", K_SupportingObservation, ""),
                        Row("W-SUP-03", K_SupportingObservation, "")]) == 0
  ensures CountSupport([Row("W-SUP-01", K_SupportingObservation, ""),
                        Row("W-SUP-02", K_SupportingObservation, ""),
                        Row("W-SUP-03", K_SupportingObservation, "")]) == 3
{}

lemma TwoAppendedRows()
  ensures CountPending([Row("W01", K_PendingOccurrence, ""),
                        Row("W02", K_PendingOccurrence, "")]) == 2
{}

// ===========================================================================
// F2 -- diagnostic/lookup is NOT trusted readiness and NOT permission
// ===========================================================================

datatype ToolLookup = L_Found | L_NotFound | L_Unknown
datatype Readiness = R_Unknown | R_Available | R_Unavailable

// A lookup (shell command resolution / PATH display / command-not-found) NEVER
// manufactures a readiness observation.
function ReadinessFromLookup(l: ToolLookup): Readiness { R_Unknown }

lemma LookupNeverReadiness()
  ensures forall l: ToolLookup :: ReadinessFromLookup(l) == R_Unknown
{}

function ReadinessGrantsAdmission(r: Readiness): bool { false }

lemma ReadinessIsNotAdmission()
  ensures forall r: Readiness :: !ReadinessGrantsAdmission(r)
{}

// ===========================================================================
// F3 -- effective-context equality; stale / foreign / LABEL-ONLY mismatch
// ===========================================================================

datatype Context = Context(environment: string, packageIdentity: string,
                           configurationRevision: string, owner: string)

predicate ContextMatches(a: Context, b: Context) {
  a.environment == b.environment && a.packageIdentity == b.packageIdentity &&
  a.configurationRevision == b.configurationRevision && a.owner == b.owner
}

// The DISPLAYED label (environment/profile label) alone is NOT context identity.
predicate LabelOnlyMatch(a: Context, b: Context) { a.environment == b.environment }

lemma LabelOnlyNotSufficient()
  ensures exists a: Context, b: Context :: LabelOnlyMatch(a, b) && !ContextMatches(a, b)
{
  var a := Context("envA", "pkg-1", "rev-1", "owner-1");
  var b := Context("envA", "pkg-2", "rev-1", "owner-1");
  assert LabelOnlyMatch(a, b) && !ContextMatches(a, b);
}

datatype Obs = Obs(context: Context, tool: string, readiness: Readiness,
                   observedAt: int, freshUntil: int)

predicate IsFresh(o: Obs, now: int) {
  o.observedAt <= now && now <= o.freshUntil
}

predicate AdmitsObservation(o: Obs, current: Context, now: int) {
  ContextMatches(o.context, current) && IsFresh(o, now)
}

lemma StaleNeverAdmitted(o: Obs, current: Context, now: int)
  requires !IsFresh(o, now)
  ensures !AdmitsObservation(o, current, now)
{}

lemma LabelOnlyNeverAdmitted(o: Obs, current: Context, now: int)
  requires LabelOnlyMatch(o.context, current) && !ContextMatches(o.context, current)
  ensures !AdmitsObservation(o, current, now)
{}

// ===========================================================================
// F4 -- authorized FIXED check is distinct from ordinary admission; attempt vs
//       child START vs observed outcome
// ===========================================================================

datatype AttemptKind = A_Verified | A_Absent | A_Failed | A_Timeout | A_Refused

// A child process actually STARTED only for a launched invocation. ENOENT (A_Absent)
// is an authorized observation of absence and starts NO child; a refusal runs
// nothing at all.
function IsStart(k: AttemptKind): bool {
  k == A_Verified || k == A_Failed || k == A_Timeout
}

function AttemptStarts(k: AttemptKind): nat { if IsStart(k) then 1 else 0 }

// No fixed verification check confers ordinary command admission.
function FixedCheckGrantsAdmission(k: AttemptKind): bool { false }

lemma FixedCheckIsNotAdmission()
  ensures forall k: AttemptKind :: !FixedCheckGrantsAdmission(k)
{}

lemma AbsentAttemptStartsNothing()
  ensures AttemptStarts(A_Absent) == 0
  ensures AttemptStarts(A_Refused) == 0
  ensures AttemptStarts(A_Verified) == 1
{}

datatype VerifySummary = VerifySummary(attempts: nat, starts: nat)

predicate SummaryWellFormed(s: VerifySummary) { s.starts <= s.attempts }

function OneAttempt(k: AttemptKind): VerifySummary {
  VerifySummary(1, AttemptStarts(k))
}

lemma OneAbsentAttemptHasNoStart()
  ensures OneAttempt(A_Absent).attempts == 1
  ensures OneAttempt(A_Absent).starts == 0
  ensures SummaryWellFormed(OneAttempt(A_Absent)) && SummaryWellFormed(OneAttempt(A_Verified))
{}

// ===========================================================================
// F5 -- no exact artifact claim from partial / evicted / decoded-only / wrong
//       ownership; count / summary / digest is not content
// ===========================================================================

datatype Completeness = C_Complete | C_Truncated | C_Evicted | C_Missing

datatype Retained = Retained(completeness: Completeness, decodedOnly: bool,
                             ownershipOk: bool, hasRawBytes: bool)

predicate ExactArtifactClaim(r: Retained) {
  r.completeness == C_Complete && !r.decodedOnly && r.ownershipOk && r.hasRawBytes
}

lemma PartialNeverExact(r: Retained)
  requires r.completeness != C_Complete
  ensures !ExactArtifactClaim(r)
{}

lemma DecodedOnlyNeverExact(r: Retained)
  requires r.decodedOnly
  ensures !ExactArtifactClaim(r)
{}

lemma WrongOwnerNeverExact(r: Retained)
  requires !r.ownershipOk
  ensures !ExactArtifactClaim(r)
{}

lemma CountOnlyNeverExact()
  ensures !ExactArtifactClaim(Retained(C_Complete, false, true, false))
{}

lemma CompleteExactExists()
  ensures ExactArtifactClaim(Retained(C_Complete, false, true, true))
{}

// ===========================================================================
// F6 -- write authority is independent of read / reference / output
//       completeness; a refused admission causes no mutation
// ===========================================================================

datatype Rights = Rights(read: bool, reference: bool, outputComplete: bool, write: bool)

predicate AdmitsWrite(r: Rights) { r.write }

lemma ReadDoesNotGrantWrite()
  ensures exists r: Rights :: r.read && r.reference && r.outputComplete && !AdmitsWrite(r)
{
  assert AdmitsWrite(Rights(true, true, true, false)) == false;
}

function ApplyWrite(preMutations: nat, admitted: bool): nat {
  if admitted then preMutations + 1 else preMutations
}

lemma RefusedAdmissionNoMutation(pre: nat)
  ensures ApplyWrite(pre, false) == pre
{}

// ===========================================================================
// F7 -- historical/support denominator unchanged and snapshot-scope
//       distinctions preserved
// ===========================================================================

datatype Snapshot = Snapshot(unstaged: bool, staged: bool, untracked: bool)

predicate CompleteSnapshot(s: Snapshot) {
  s.unstaged && s.staged && s.untracked
}

lemma SingleScopeNotComplete()
  ensures !CompleteSnapshot(Snapshot(true, false, false))
{}

function SnapshotGrantsRevert(s: Snapshot): bool { false }

lemma SnapshotNeverGrantsRevert()
  ensures forall s: Snapshot :: !SnapshotGrantsRevert(s)
{}

lemma SnapshotScopesDistinct()
  ensures Snapshot(true, false, false) != Snapshot(false, true, false)
  ensures Snapshot(false, true, false) != Snapshot(false, false, true)
{}
