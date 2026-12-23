// ACT-CLINEMM-HAA-05-03-C1 — EXECUTABLE DAFNY ORACLE for the managed
// contribution granularity of the afterTool stage.
//
// Compiled and EXECUTED (`dafny run --target js`) to emit one oracle row per
// bounded input of the granularity grid. The independent comparator
// (`haa0503c1.correspondence.ts`) compares each oracle row with
//   (a) an independently hand-derived expected outcome, and
//   (b) the REAL production composition/consumer
//       (`SessionRuntime.createRuntimeHooks().afterTool`, i.e. the typed
//       merger `mergeRuntimeHooks` plus the host-owned admission seam).
include "haa0503c1.contribution-granularity.dfy"

function RouteLabel(route: Route): string {
  if route == ManagedRoute then "managed" else "legacy"
}

function ReasonLabel(r: Reason): string {
  match r
  case AdmittedReason => "admitted"
  case InvalidIdentity => "invalid_identity"
  case DeclarationAbsent => "declaration_absent"
  case HookAbsent => "hook_absent"
  case LifecycleDisabled => "lifecycle_disabled"
  case OperatorGrantAbsent => "operator_grant_absent"
  case OperatorDenied => "operator_denied"
}

function DecisionReasonLabel(d: Decision): string {
  match d
  case Admitted => "admitted"
  case Declined(r) => ReasonLabel(r)
}

function ResultLabel(r: ResultSource): string {
  match r
  case PreExisting => "pre_existing"
  case FromHostCore => "host_core"
  case FromExtension => "extension"
}

function B(b: bool): string {
  if b then "true" else "false"
}

method EmitRow(
  key: string,
  route: Route,
  decision: Decision,
  host: HookResult,
  ext: HookResult)
{
  var out := EffectiveAfterTool(route, decision, host, ext);
  var deliveredExt := Delivered(route, decision, ext, true);
  print "HAA0503C1_ROW|", key,
    "|route=", RouteLabel(route),
    "|reason=", DecisionReasonLabel(decision),
    "|effective=", ResultLabel(out.effectiveResult),
    "|stopped=", B(out.stopped),
    "|appended=", B(out.appendedContext),
    "|delivered_transform=", B(deliveredExt.transformsResult),
    "|delivered_stop=", B(deliveredExt.wantsStop),
    "|delivered_appended=", B(deliveredExt.appendsContext),
    "\n";
}

method Main()
{
  var valid := ValidName("ext-a");
  var admitted := Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Granted);
  var grantAbsent := Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Absent);
  var denied := Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Denied);
  var disabled := Decide(valid, DeclaresHooks, SuppliesHook, Disabled, Granted);
  var noHook := Decide(valid, DeclaresHooks, NoHook, Enabled, Granted);

  var noHost := HookResult(false, false, false);
  var hostTransform := HookResult(false, true, false);
  var hostStopTransform := HookResult(true, true, false);
  var extTransform := HookResult(false, true, false);
  var extAppend := HookResult(false, false, true);
  var extStop := HookResult(true, false, false);
  var extStopAppend := HookResult(true, false, true);
  var extMixed := HookResult(false, true, true);

  // --- transformation-only, admitted / non-admitted ----------------------
  EmitRow("m01-admitted-transform", ManagedRoute, admitted, noHost, extTransform);
  EmitRow("m02-grant-absent-transform", ManagedRoute, grantAbsent, noHost, extTransform);
  EmitRow("m03-denied-transform", ManagedRoute, denied, noHost, extTransform);

  // --- control-only (appendContext) under a scoped decline ---------------
  EmitRow("m04-grant-absent-append", ManagedRoute, grantAbsent, noHost, extAppend);
  EmitRow("m05-denied-append", ManagedRoute, denied, noHost, extAppend);
  EmitRow("m06-admitted-append", ManagedRoute, admitted, noHost, extAppend);

  // --- control-only (stop short-circuit) under a scoped decline ----------
  EmitRow("m07-grant-absent-stop", ManagedRoute, grantAbsent, noHost, extStop);
  EmitRow("m08-grant-absent-stop-append", ManagedRoute, grantAbsent, noHost, extStopAppend);
  EmitRow("m09-admitted-stop-append", ManagedRoute, admitted, noHost, extStopAppend);

  // --- MIXED contribution: only the transformation is withheld -----------
  EmitRow("m10-grant-absent-mixed", ManagedRoute, grantAbsent, noHost, extMixed);
  EmitRow("m11-denied-mixed", ManagedRoute, denied, noHost, extMixed);
  EmitRow("m12-admitted-mixed", ManagedRoute, admitted, noHost, extMixed);

  // --- structurally / life-cycle ineligible: nothing delivered -----------
  EmitRow("m13-disabled-mixed", ManagedRoute, disabled, noHost, extMixed);
  EmitRow("m14-hook-absent-mixed", ManagedRoute, noHook, noHost, extMixed);
  EmitRow("m15-disabled-stop-append", ManagedRoute, disabled, noHost, extStopAppend);

  // --- host core conservation and source order ---------------------------
  EmitRow("m16-grant-absent-mixed-with-host", ManagedRoute, grantAbsent, hostTransform, extMixed);
  EmitRow("m17-admitted-mixed-with-host", ManagedRoute, admitted, hostTransform, extMixed);
  EmitRow("m18-host-stop-shortcircuits", ManagedRoute, admitted, hostStopTransform, extMixed);
  EmitRow("m19-grant-absent-stop-with-host", ManagedRoute, grantAbsent, hostTransform, extStop);

  // --- incumbent LEGACY route conserved ---------------------------------
  EmitRow("m20-legacy-mixed", LegacyRoute, grantAbsent, noHost, extMixed);
  EmitRow("m21-legacy-stop-append", LegacyRoute, disabled, noHost, extStopAppend);

  print "HAA0503C1_ORACLE_COMPLETE|rows=21\n";
}
