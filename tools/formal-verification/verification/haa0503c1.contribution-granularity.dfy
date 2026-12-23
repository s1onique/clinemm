// ACT-CLINEMM-HAA-05-03-C1-CONTRIBUTION-GRANULARITY-AND-CONTROL-CONSERVATION-01
//
// COMPOSED model of the managed granularity of the bounded host-mediated
// extension hook contract.
//
// The parent model (`haa0503.host-mediated-extension-hook-contract.dfy`)
// qualifies the ADMISSION DECISION for one contribution class. This model
// adds the ACTUAL granularity observed at the production composition seam:
//
//   * the `afterTool` stage result carries INDEPENDENT contribution
//     dimensions — the RESULT TRANSFORMATION (`result`) and the control
//     dimensions (`stop`/`reason` short-circuit control, `appendContext`);
//   * the operator policy is scoped to the RESULT TRANSFORMATION dimension
//     ONLY — never to the whole hook stage;
//   * structural / life-cycle eligibility is unchanged and outranks the
//     operator grant;
//   * the host's own core layer is never filtered;
//   * source order (host core first, extension second) and the `stop`
//     short-circuit semantics of the typed merger are modelled verbatim;
//   * the effective result observation is `control.result ?? ctx.result`.
//
// WHAT IS NOT CLAIMED
//   No proof of native isolation, code safety, arbitrary extension behaviour,
//   sandbox containment, confinement of any other hook stage, or model
//   adherence. The model is finite over the declared inputs.
//
// No `assume`, no `axiom`, no `verify false`.
include "haa0503.host-mediated-extension-hook-contract.dfy"

// ---------------------------------------------------------------------- //
// The INDEPENDENT contribution dimensions of one hook layer               //
// ---------------------------------------------------------------------- //

datatype HookResult = HookResult(
  wantsStop: bool,
  transformsResult: bool,
  appendsContext: bool)

datatype Origin = HostCore | Extension

datatype ResultSource = PreExisting | FromHostCore | FromExtension

datatype MergeOutcome = MergeOutcome(
  effectiveResult: ResultSource,
  stopped: bool,
  appendedContext: bool)

function OriginSource(o: Origin): ResultSource {
  if o == HostCore then FromHostCore else FromExtension
}

// ---------------------------------------------------------------------- //
// The typed hook-result merger (production: mergeRuntimeHooks().afterTool) //
// ---------------------------------------------------------------------- //
//
// A layer contributes only the dimensions it returns. `stop` short-circuits
// the remaining layers and returns THAT layer's contribution alone, so the
// effective result observation falls back to the pre-existing result when the
// stopping layer does not itself transform it.

function ApplyLayer(
  running: ResultSource,
  appendedSoFar: bool,
  layer: HookResult,
  origin: Origin)
  : MergeOutcome
{
  if layer.wantsStop then
    MergeOutcome(
      if layer.transformsResult then OriginSource(origin) else PreExisting,
      true,
      layer.appendsContext)
  else
    MergeOutcome(
      if layer.transformsResult then OriginSource(origin) else running,
      false,
      appendedSoFar || layer.appendsContext)
}

// Source-order composition: host core layer first, extension layer second.
function MergeAfterTool(host: HookResult, ext: HookResult): MergeOutcome {
  var first := ApplyLayer(PreExisting, false, host, HostCore);
  if first.stopped then first
  else ApplyLayer(first.effectiveResult, first.appendedContext, ext, Extension)
}

// ---------------------------------------------------------------------- //
// The managed granularity (production: composeExtensionHookLayers)        //
// ---------------------------------------------------------------------- //

// production: isResultTransformScopeDecline — the decline is scoped to the
// RESULT TRANSFORMATION dimension on an OTHERWISE ELIGIBLE extension.
function ScopeDeclineReason(r: Reason): bool {
  r == OperatorGrantAbsent || r == OperatorDenied
}

function IsScopeDecline(d: Decision): bool {
  match d
  case Admitted => false
  case Declined(r) => ScopeDeclineReason(r)
}

// The delivered contribution of ONE layer under the managed route.
function Delivered(
  route: Route,
  decision: Decision,
  r: HookResult,
  isExtension: bool)
  : HookResult
{
  if !isExtension then r                       // host core is never filtered
  else if route == LegacyRoute then r          // incumbent route conserved
  else
    match decision
    case Admitted => r
    case Declined(reason) =>
      if ScopeDeclineReason(reason) then
        // withhold ONLY the result transformation, conserve the controls
        HookResult(r.wantsStop, false, r.appendsContext)
      else
        // structural / life-cycle decline: no invocation authority at all
        HookResult(false, false, false)
}

// The composed effective outcome of the afterTool stage.
function EffectiveAfterTool(
  route: Route,
  decision: Decision,
  host: HookResult,
  ext: HookResult)
  : MergeOutcome
{
  MergeAfterTool(
    Delivered(route, decision, host, false),
    Delivered(route, decision, ext, true))
}

// ---------------------------------------------------------------------- //
// C1 — host core and legacy route are conserved                          //
// ---------------------------------------------------------------------- //

lemma HostCoreNeverFiltered(route: Route, decision: Decision, h: HookResult)
  ensures Delivered(route, decision, h, false) == h
{
}

lemma LegacyRouteConserved(decision: Decision, e: HookResult)
  ensures Delivered(LegacyRoute, decision, e, true) == e
{
}

lemma AdmittedConserved(route: Route, e: HookResult)
  ensures Delivered(route, Admitted, e, true) == e
{
}

// ---------------------------------------------------------------------- //
// C2 — a scope decline withholds ONLY the result transformation           //
// ---------------------------------------------------------------------- //

lemma ScopeDeclineWithholdsResult(
  decision: Decision,
  e: HookResult)
  requires IsScopeDecline(decision)
  ensures Delivered(ManagedRoute, decision, e, true).transformsResult == false
{
}

lemma ScopeDeclineConservesIndependentControls(
  decision: Decision,
  e: HookResult)
  requires IsScopeDecline(decision)
  ensures Delivered(ManagedRoute, decision, e, true).wantsStop == e.wantsStop
  ensures Delivered(ManagedRoute, decision, e, true).appendsContext ==
    e.appendsContext
{
}

// ---------------------------------------------------------------------- //
// C3 — an eligibility decline grants no invocation or control authority    //
// ---------------------------------------------------------------------- //

lemma EligibilityDeclineGrantsNothing(
  route: Route,
  decision: Decision,
  e: HookResult)
  requires route == ManagedRoute
  requires decision.Declined?
  requires !IsScopeDecline(decision)
  ensures Delivered(route, decision, e, true) == HookResult(false, false, false)
{
}

// ---------------------------------------------------------------------- //
// C4 — no permission amplification in the COMPOSED outcome                //
// ---------------------------------------------------------------------- //

lemma NoTransformAmplification(
  decision: Decision,
  host: HookResult,
  ext: HookResult)
  requires decision.Declined?
  ensures EffectiveAfterTool(ManagedRoute, decision, host, ext).effectiveResult
    != FromExtension
{
}

lemma EligibilityDeclineNoControlEffect(
  decision: Decision,
  host: HookResult,
  ext: HookResult)
  requires decision.Declined?
  requires !IsScopeDecline(decision)
  requires !host.wantsStop
  ensures EffectiveAfterTool(ManagedRoute, decision, host, ext).stopped == false
  ensures EffectiveAfterTool(ManagedRoute, decision, host, ext).appendedContext
    == host.appendsContext
{
}

// ---------------------------------------------------------------------- //
// C5 — independent control dimensions are conserved in the COMPOSITION    //
// ---------------------------------------------------------------------- //

lemma ScopeDeclineConservesComposedControls(
  decision: Decision,
  host: HookResult,
  ext: HookResult)
  requires IsScopeDecline(decision)
  ensures EffectiveAfterTool(ManagedRoute, decision, host, ext).stopped
    == EffectiveAfterTool(LegacyRoute, decision, host, ext).stopped
  ensures EffectiveAfterTool(ManagedRoute, decision, host, ext).appendedContext
    == EffectiveAfterTool(LegacyRoute, decision, host, ext).appendedContext
{
}

// ---------------------------------------------------------------------- //
// C6 — source order and the short-circuit semantics are conserved         //
// ---------------------------------------------------------------------- //

lemma HostStopShortCircuitsExtension(host: HookResult, ext: HookResult)
  requires host.wantsStop
  ensures MergeAfterTool(host, ext) ==
    MergeOutcome(
      if host.transformsResult then FromHostCore else PreExisting,
      true,
      host.appendsContext)
{
}

lemma ExtensionResultRequiresExtensionTransform(
  decision: Decision,
  host: HookResult,
  ext: HookResult)
  requires !host.wantsStop
  ensures EffectiveAfterTool(ManagedRoute, decision, host, ext).effectiveResult
      == FromExtension
    ==> Delivered(ManagedRoute, decision, ext, true).transformsResult
{
}

lemma AdmittedTransformApplies(host: HookResult, ext: HookResult)
  requires !host.wantsStop
  requires ext.transformsResult
  ensures MergeAfterTool(host, ext).effectiveResult == FromExtension
{
}
