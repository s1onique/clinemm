// ACT-CLINEMM-HAA-05-03 — EXECUTABLE DAFNY ORACLE for the bounded
// host-mediated extension hook admission decision.
//
// Compiled and EXECUTED (`dafny run --target js`) to emit one oracle row per
// bounded input. The independent comparator
// (`tools/formal-verification/verification/haa0503.correspondence.ts`)
// compares each oracle row with (a) an independently hand-derived expected
// outcome and (b) the REAL production seam
// (`resolveExtensionHookAdmission` / `isManagedAfterToolRoute` in
// `@cline/shared`) for the SAME bounded input domain.
include "haa0503.host-mediated-extension-hook-contract.dfy"

function GrantLabel(g: Grant): string {
  match g
  case Granted => "Granted"
  case Denied => "Denied"
  case Absent => "Absent"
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

function AdmittedLabel(d: Decision): string {
  match d
  case Admitted => "true"
  case Declined(_) => "false"
}

function DecisionReasonLabel(d: Decision): string {
  match d
  case Admitted => "admitted"
  case Declined(r) => ReasonLabel(r)
}

function RouteLabel(route: Route): string {
  if route == ManagedRoute then "managed" else "legacy"
}

function ContributionLabel(c: Contribution): string {
  match c
  case HostCoreResult => "host_core"
  case ExtensionResult => "extension"
  case NoContribution => "none"
}

method EmitRow(
  key: string,
  decision: Decision,
  route: Route,
  hostCore: bool)
{
  print "HAA0503_ROW|", key,
    "|admitted=", AdmittedLabel(decision),
    "|reason=", DecisionReasonLabel(decision),
    "|route=", RouteLabel(route),
    "|applies=", if ExtensionApplies(route, decision) then "true" else "false",
    "|effective=", ContributionLabel(Compose(hostCore, route, decision)),
    "|effective_legacy=", ContributionLabel(Compose(hostCore, LegacyRoute, decision)),
    "\n";
}

method Main()
{
  var valid := ValidName("ext-a");
  var invalid := InvalidName;

  // --- bounded grid: one row per decision condition ----------------------
  // k01 admitted: declared + hook + enabled + operator grant.
  EmitRow("k01-admitted", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Granted), ManagedRoute, true);
  // k02 operator grant absent: declaration ALONE never admits.
  EmitRow("k02-grant-absent", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Absent), ManagedRoute, true);
  // k03 operator explicitly denied.
  EmitRow("k03-denied", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Denied), ManagedRoute, true);
  // k04 declaration absent even with a grant.
  EmitRow("k04-decl-absent", Decide(valid, NoHooksDeclaration, SuppliesHook, Enabled, Granted), ManagedRoute, true);
  // k05 hook absent even with a grant.
  EmitRow("k05-hook-absent", Decide(valid, DeclaresHooks, NoHook, Enabled, Granted), ManagedRoute, true);
  // k06 lifecycle disabled even with a grant.
  EmitRow("k06-disabled", Decide(valid, DeclaresHooks, SuppliesHook, Disabled, Granted), ManagedRoute, true);
  // k07 invalid identity even with a grant.
  EmitRow("k07-invalid-id", Decide(invalid, DeclaresHooks, SuppliesHook, Enabled, Granted), ManagedRoute, true);
  // k08 invalid identity wins over every other condition.
  EmitRow("k08-invalid-id-precedence", Decide(invalid, NoHooksDeclaration, NoHook, Disabled, Denied), ManagedRoute, false);
  // k09 admitted with no host core: extension contribution only.
  EmitRow("k09-admitted-no-core", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Granted), ManagedRoute, false);
  // k10 declined with no host core: nothing effective.
  EmitRow("k10-declined-no-core", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Absent), ManagedRoute, false);
  // k11 LEGACY route: incumbent application conserved even without a grant.
  EmitRow("k11-legacy-conserved", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Absent), LegacyRoute, true);
  // k12 LEGACY route with a host core contribution (extension replaces it).
  EmitRow("k12-legacy-with-core", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, Absent), LegacyRoute, true);

  // --- grant-resolution precedence rows ----------------------------------
  // g01 named denial beats wildcard allow.
  EmitRow("g01-named-deny", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, ResolveGrant(GrantFalse, GrantTrue)), ManagedRoute, true);
  // g02 wildcard allow fills an absent named entry.
  EmitRow("g02-wildcard-allow", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, ResolveGrant(GrantNone, GrantTrue)), ManagedRoute, true);
  // g03 no entry at all grants nothing.
  EmitRow("g03-none", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, ResolveGrant(GrantNone, GrantNone)), ManagedRoute, true);
  // g04 named allow beats wildcard denial.
  EmitRow("g04-named-allow", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, ResolveGrant(GrantTrue, GrantFalse)), ManagedRoute, true);
  // g05 wildcard denial fills an absent named entry.
  EmitRow("g05-wildcard-deny", Decide(valid, DeclaresHooks, SuppliesHook, Enabled, ResolveGrant(GrantNone, GrantFalse)), ManagedRoute, true);

  print "HAA0503_ORACLE_COMPLETE|rows=17\n";
}
