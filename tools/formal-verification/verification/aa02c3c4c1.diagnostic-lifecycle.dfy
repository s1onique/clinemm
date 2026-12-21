// ACT-CLINEMM-AA-02-C3-C4-C1-REFUSAL-DIAGNOSTIC-AND-COMPOSED-LIFECYCLE-CLOSURE-01
//
// SUCCESSOR MODEL — DIAGNOSTIC ATTRIBUTION REFINEMENT over the frozen parent
// residual opaque-authority model (INCLUDED, preserving A..F + NC1/NC2).
//
//   G1  classification derives ONLY from the governing structured observation;
//       the diagnostic label/text cannot change it;
//   G2  multiple governing refusals are preserved honestly (multiplicity);
//   G3  an unavailable determination is explicitly unknown, never guessed as an
//       established single category;
//   G4  the diagnostic text has NO authority-semantic effect on verdict, source,
//       admission or containment;
//   NC3/NC4 negative controls: a perturbed (leaf-ignoring) classifier is
//       detected; unknown cannot masquerade as an established category.
//
// Diagnostic-only refinement; the parent model is not weakened.
include "aa02c3c4.residual-opaque-authority.dfy"

datatype RefusalClass =
  | CPathUnbound
  | CLeafRefusal
  | CCwdIneligible
  | CIndeterminate

function ClassName(c: RefusalClass): string
{
  match c
  case CPathUnbound => "path-authority-unbound"
  case CLeafRefusal => "composition-leaf-refusal"
  case CCwdIneligible => "cwd-composition-ineligible"
  case CIndeterminate => "indeterminate-unknown"
}

// DERIVED ONLY FROM THE GOVERNING STRUCTURED OBSERVATION (never raw text, never
// the diagnostic label). Mirrors the production classifier in command-risk.ts.
function ClassifyOpaqueRefusal(ev: Evidence): set<RefusalClass>
{
  if !ev.parserComplete then {CIndeterminate}
  else
    (if !ev.pathAuthorityOk then {CPathUnbound} else {}) +
    (if !AllLeavesAuthorized(ev) then {CLeafRefusal} else {}) +
    (if !CwdEligible(ev.cwd, ev.hasR0PathBearingLeaf) then {CCwdIneligible} else {})
}

function ClassifyOfRequest(r: Request): set<RefusalClass>
{
  ClassifyOpaqueRefusal(r.ev)
}

// ===== G1 — classification tied to the observation, not the label ==========
lemma G1_DiagnosticLabelDoesNotChangeClassification(r: Request, lbl: string)
  ensures ClassifyOfRequest(Relabel(r, lbl)) == ClassifyOfRequest(r)
{
}

// ===== G2 — multiple governing refusals preserved honestly =================
lemma G2_MultiplicityPreserved(ev: Evidence)
  requires ev.parserComplete
  requires !AllLeavesAuthorized(ev) && !CwdEligible(ev.cwd, ev.hasR0PathBearingLeaf)
  ensures CLeafRefusal in ClassifyOpaqueRefusal(ev)
  ensures CCwdIneligible in ClassifyOpaqueRefusal(ev)
{
}

lemma G2_PathAndLeafBothPreserved(ev: Evidence)
  requires ev.parserComplete
  requires !ev.pathAuthorityOk && !AllLeavesAuthorized(ev)
  ensures CPathUnbound in ClassifyOpaqueRefusal(ev)
  ensures CLeafRefusal in ClassifyOpaqueRefusal(ev)
{
}

// ===== G3 — unknown is explicit, never guessed ============================
lemma G3_UnknownWhenParserIncomplete(ev: Evidence)
  requires !ev.parserComplete
  ensures ClassifyOpaqueRefusal(ev) == {CIndeterminate}
{
}

lemma G3_NoIndeterminateWhenClassified(ev: Evidence)
  requires ev.parserComplete && !StructuredPromotable(ev)
  ensures !(CIndeterminate in ClassifyOpaqueRefusal(ev))
  ensures |ClassifyOpaqueRefusal(ev)| > 0
{
}

// ===== G4 — diagnostic text has no authority-semantic effect ==============
lemma G4_DiagnosticTextNoSemanticEffect(r: Request, lbl: string, g: Grant, auth: bool)
  ensures Compose(Relabel(r, lbl)).decision == Compose(r).decision
  ensures Compose(Relabel(r, lbl)).source == Compose(r).source
  ensures Admissions(Compose(Relabel(r, lbl)), g, auth) == Admissions(Compose(r), g, auth)
  ensures ContainmentObligations(Relabel(r, lbl), Admissions(Compose(Relabel(r, lbl)), g, auth))
       == ContainmentObligations(r, Admissions(Compose(r), g, auth))
{
}

lemma G4_DiagnosticCannotHideAsk(r: Request, lbl: string)
  requires Compose(r).decision == Ask
  ensures Compose(Relabel(r, lbl)).decision == Ask
  ensures PublishedCards(Compose(Relabel(r, lbl))) == 1
  ensures DistinctWaits(Compose(Relabel(r, lbl))) == 1
{
}

// ===== NON-VACUITY WITNESSES ===============================================
method WitnessG_MultiRefusalAttribution() returns (ev: Evidence)
  ensures ev.parserComplete
  ensures CLeafRefusal in ClassifyOpaqueRefusal(ev)
  ensures CCwdIneligible in ClassifyOpaqueRefusal(ev)
{
  var l: seq<LeafClass> := [LeafRedirectNonNeutral, LeafSafeRule];
  ev := Evidence(true, true, l, NotSingleAndChain, true);
  assert ev.leaves[0] == LeafRedirectNonNeutral;
  assert !LeafAuthorized(l[0]);
  assert 0 <= 0 < |l|;
  assert !(forall i :: 0 <= i < |l| ==> LeafAuthorized(l[i]));
  assert !AllLeavesAuthorized(ev);
  assert !CwdEligible(ev.cwd, ev.hasR0PathBearingLeaf);
  assert CLeafRefusal in ClassifyOpaqueRefusal(ev);
  assert CCwdIneligible in ClassifyOpaqueRefusal(ev);
}

method WitnessH_UnknownAttribution() returns (ev: Evidence)
  ensures ClassifyOpaqueRefusal(ev) == {CIndeterminate}
{
  ev := Evidence(false, true, [LeafSafeRule], SingleAndChain, false);
  assert ClassifyOpaqueRefusal(ev) == {CIndeterminate};
}

method WitnessI_PathGrantDistinction() returns (ev: Evidence)
  ensures CPathUnbound in ClassifyOpaqueRefusal(ev)
  ensures !(CLeafRefusal in ClassifyOpaqueRefusal(ev))
  ensures !(CCwdIneligible in ClassifyOpaqueRefusal(ev))
{
  ev := Evidence(true, false, [LeafSafeRule], SingleAndChain, false);
  assert CPathUnbound in ClassifyOpaqueRefusal(ev);
}

// ===== NEGATIVE CONTROLS ==================================================
function BrokenClassifierIgnoresLeaf(ev: Evidence): set<RefusalClass>
{
  if !ev.parserComplete then {CIndeterminate}
  else (if !ev.pathAuthorityOk then {CPathUnbound} else {})
}

lemma NC3_PerturbedClassifierIsDetected(ev: Evidence)
  requires ev.parserComplete && !AllLeavesAuthorized(ev)
  ensures CLeafRefusal in ClassifyOpaqueRefusal(ev)
  ensures !(CLeafRefusal in BrokenClassifierIgnoresLeaf(ev))
  ensures ClassifyOpaqueRefusal(ev) != BrokenClassifierIgnoresLeaf(ev)
{
}

lemma NC4_UnknownCannotMasqueradeAsEstablished(ev: Evidence)
  requires !ev.parserComplete
  ensures ClassifyOpaqueRefusal(ev) == {CIndeterminate}
  ensures !(CLeafRefusal in ClassifyOpaqueRefusal(ev))
  ensures !(CPathUnbound in ClassifyOpaqueRefusal(ev))
  ensures !(CCwdIneligible in ClassifyOpaqueRefusal(ev))
{
}
