// ACT-CLINEMM-AA-05-30-C1-HOST-MANAGED-SESSION-EVIDENCE-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
//
// AS-BUILT FORMAL MODEL of the host-managed session evidence contract.
//
// HONESTY CONTRACT FOR THIS MODEL
// ------------------------------
// This model describes the relation the CURRENT PRODUCTION SOURCE actually
// implements, not the relation one might wish it implemented. Where the source
// does NOT establish a stated obligation, this file PROVES THE COUNTEREXAMPLE
// rather than assuming the obligation away. In particular:
//
//   * `H1ReservationIsNotIdentityBased` proves that a host managed store whose
//     canonical destination lies INSIDE the authorized task repository is
//     ADMITTED by the as-built editor-scope decision. Protection of the store is
//     therefore derived from TASK-REPOSITORY EXTERNAL SCOPE, not from the store's
//     reserved identity.
//   * `DecisionIndependentOfHostStoreIdentity` proves the decision function has
//     no dependence on the `isHostStore` attribute at all.
//
// DECLARED EXTERNAL PREMISES (not proved here; modelled as inputs):
//   - canonical path resolution (POSIX realpath + nearest existing ancestor) is
//     performed by the host filesystem, not by this model;
//   - the grant boundary refuses a store configured inside a workspace root
//     (measured by the P1a/P1b production-seam witnesses);
//   - native OS confinement is NOT modelled and NOT claimed;
//   - prompt/model compliance with rendered guidance is NOT modelled.
//
// NOTHING here asserts kernel behaviour or native enforcement.

// ---------------------------------------------------------------------------
// 1. DESTINATION IDENTITY AND THE AS-BUILT SCOPE DECISION
// ---------------------------------------------------------------------------

datatype Class = Inside | Outside | Unavailable

datatype Dest = Dest(
  identityKnown: bool,   // the trusted canonical classifier resolved the destination
  insideTaskRoot: bool,  // the canonical destination lies inside the authorized task repository
  isHostStore: bool      // the destination IS the host-managed session evidence store
)

/**
 * Mirrors `classifyEditTarget` / `evaluateEditMutationScope`
 * (apps/vscode/src/sdk/editor-mutation-scope.ts): the ONLY consulted inputs are
 * canonical resolvability and containment in the task root.
 *
 * NOTE THE DELIBERATE ABSENCE: `d.isHostStore` is NOT consulted. That absence is
 * the finding this ACT records, and the lemmas below prove it.
 */
function Classify(d: Dest): Class {
  if !d.identityKnown then Unavailable
  else if d.insideTaskRoot then Inside
  else Outside
}

datatype Verdict = VAdmitted | VUnavailable | VOutside

/** Whole-request decision: any outside/unavailable member refuses the WHOLE call. */
function ScopeDecision(ds: seq<Dest>): Verdict {
  if |ds| == 0 then VUnavailable
  else if ExistsUnavailable(ds) then VUnavailable
  else if ExistsOutside(ds) then VOutside
  else VAdmitted
}

predicate ExistsUnavailable(ds: seq<Dest>) {
  exists i :: 0 <= i < |ds| && Classify(ds[i]) == Unavailable
}

predicate ExistsOutside(ds: seq<Dest>) {
  exists i :: 0 <= i < |ds| && Classify(ds[i]) == Outside
}

// ---------------------------------------------------------------------------
// 2. WHAT THE AS-BUILT DECISION DOES ESTABLISH  (external-scope protection)
// ---------------------------------------------------------------------------

/** A store OUTSIDE the task repository is refused. This is the real protection. */
lemma StoreOutsideRootIsRefused(d: Dest)
  requires d.identityKnown && d.isHostStore && !d.insideTaskRoot
  ensures ScopeDecision([d]) == VOutside
{
  assert Classify(d) == Outside;
  assert [d][0] == d && 0 <= 0 < |[d]|;
  assert ExistsOutside([d]);
  assert forall i :: 0 <= i < |[d]| ==> Classify([d][i]) != Unavailable;
  assert !ExistsUnavailable([d]);
}

/** Every lookalike path INSIDE the task repository stays admitted (no spelling policy). */
lemma LookalikeInsideRootIsAdmitted(d: Dest)
  requires d.identityKnown && d.insideTaskRoot
  ensures ScopeDecision([d]) == VAdmitted
{
  assert Classify(d) == Inside;
  assert forall i :: 0 <= i < |[d]| ==> Classify([d][i]) == Inside;
  assert !ExistsUnavailable([d]);
  assert !ExistsOutside([d]);
}

/** A multi-target request with ONE outside member is refused as a whole. */
lemma WholeRequestRefusedByOneOutsideMember(a: Dest, b: Dest)
  requires Classify(a) == Inside
  requires Classify(b) == Outside
  ensures ScopeDecision([a, b]) == VOutside
{
  assert [a, b][1] == b && 0 <= 1 < |[a, b]|;
  assert ExistsOutside([a, b]);
  assert forall i :: 0 <= i < |[a, b]| ==> Classify([a, b][i]) != Unavailable;
  assert !ExistsUnavailable([a, b]);
}

/** An unresolvable destination fails closed (unavailable dominates outside). */
lemma UnknownIdentityFailsClosed(d: Dest)
  requires !d.identityKnown
  ensures ScopeDecision([d]) == VUnavailable
{
  assert Classify(d) == Unavailable;
  assert [d][0] == d && 0 <= 0 < |[d]|;
  assert ExistsUnavailable([d]);
}

// ---------------------------------------------------------------------------
// 3. THE COUNTEREXAMPLE THIS ACT RECORDS  (obligation H1 / H2 NOT established)
// ---------------------------------------------------------------------------

/**
 * H1/H2 RESERVATION COUNTEREXAMPLE.
 *
 * A host-managed session evidence store whose canonical destination lies INSIDE
 * the authorized task repository is ADMITTED. The as-built decision admits it
 * regardless of the store's reserved identity.
 *
 * This is the formal shadow of the P2a production-seam witness
 * (evaluateEditMutationScope returned admitted=true, classification="inside").
 */
lemma H1ReservationIsNotIdentityBased(d: Dest)
  requires d.identityKnown && d.isHostStore && d.insideTaskRoot
  ensures ScopeDecision([d]) == VAdmitted
{
  assert Classify(d) == Inside;
  assert forall i :: 0 <= i < |[d]| ==> Classify([d][i]) == Inside;
  assert !ExistsUnavailable([d]);
  assert !ExistsOutside([d]);
}

/**
 * The decision function has NO dependence on host-store identity: two
 * destinations that differ ONLY in `isHostStore` receive the SAME verdict.
 * This is the sharpest statement of the missing reservation.
 */
lemma DecisionIndependentOfHostStoreIdentity(a: Dest, b: Dest)
  requires a.identityKnown == b.identityKnown
  requires a.insideTaskRoot == b.insideTaskRoot
  ensures Classify(a) == Classify(b)
  ensures ScopeDecision([a]) == ScopeDecision([b])
{
  assert Classify(a) == Classify(b);
  assert [a][0] == a && [b][0] == b;
  assert forall i :: 0 <= i < |[a]| ==> Classify([a][i]) == Classify([b][i]);
  assert ExistsUnavailable([a]) == ExistsUnavailable([b]);
  assert ExistsOutside([a]) == ExistsOutside([b]);
}

/**
 * THE MISSING PREMISE, stated as an explicit obligation.
 *
 * Protection of the store is conditional on the store lying OUTSIDE the
 * authorized task repository. That premise is enforced at the GRANT boundary
 * (openTWLEvidenceLocation refuses a store configured inside a workspace root),
 * but it is NOT enforced at the mutation boundary for a store directory that
 * already exists inside an authorized root.
 *
 * `GrantBoundaryRefuses` records the premise the grant boundary supplies.
 */
predicate GrantBoundaryRefuses(storeInsideWorkspaceRoot: bool) {
  storeInsideWorkspaceRoot  // the grant is refused, so no store authority arises
}

lemma ProtectionConditionalOnOutsideRootPremise(d: Dest, storeInsideWorkspaceRoot: bool)
  requires d.identityKnown && d.isHostStore
  requires !GrantBoundaryRefuses(storeInsideWorkspaceRoot)
  requires d.insideTaskRoot
  ensures ScopeDecision([d]) == VAdmitted
{
  // With the grant-boundary premise unmet (a store inside a root), the mutation
  // path admits the store. Recorded, not repaired.
  assert Classify(d) == Inside;
}

