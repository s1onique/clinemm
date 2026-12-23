// ACT-CLINEMM-HAA-05-03-HOST-MEDIATED-EXTENSION-CAPABILITY-CONTRACT-01
//
// BOUNDED MODEL of the host-mediated admission decision for ONE extension
// hook contribution class: the `afterTool` result-transformation
// contribution of a capability-managed extension.
//
// WHAT IS MODELLED (and nothing more)
//   declaration (manifest capability) versus operator-owned authorization;
//   host ownership of the decision; a valid identity and an enabled
//   lifecycle; admitted / declined outcomes with bounded reasons; the LEGACY
//   route classification; conservation of the host's own core contribution
//   when an extension contribution is declined.
//
// WHAT IS NOT CLAIMED
//   No proof of native isolation, code safety, arbitrary extension behaviour,
//   sandbox containment, confinement of any other hook stage, or model
//   adherence. Admission here is a finite decision over the declared inputs.
//
// No `assume`, no `axiom`, no `verify false`.

// ---------------------------------------------------------------------- //
// Closed vocabularies                                                      //
// ---------------------------------------------------------------------- //

datatype CapabilityDeclaration = DeclaresHooks | NoHooksDeclaration

datatype Lifecycle = Enabled | Disabled

datatype HookPresence = SuppliesHook | NoHook

/** The operator-owned grant resolved for one extension name. */
datatype Grant = Granted | Denied | Absent

/** A policy entry: an explicit boolean grant or NO entry at all. */
datatype GrantEntry = GrantTrue | GrantFalse | GrantNone

datatype Identity = ValidName(name: string) | InvalidName

datatype Reason =
  AdmittedReason
  | InvalidIdentity
  | DeclarationAbsent
  | HookAbsent
  | LifecycleDisabled
  | OperatorGrantAbsent
  | OperatorDenied

datatype Decision = Admitted | Declined(reason: Reason)

datatype Route = LegacyRoute | ManagedRoute

datatype Contribution = HostCoreResult | ExtensionResult | NoContribution

// ---------------------------------------------------------------------- //
// The production functions (mirrored)                                      //
// ---------------------------------------------------------------------- //

/** Named entry wins over the "*" default; an absent entry grants nothing. */
function ResolveGrant(named: GrantEntry, wildcard: GrantEntry): Grant {
  match named
  case GrantTrue => Granted
  case GrantFalse => Denied
  case GrantNone =>
    match wildcard
    case GrantTrue => Granted
    case GrantFalse => Denied
    case GrantNone => Absent
}

/** The host-owned admission decision (production: resolveExtensionHookAdmission). */
function Decide(
  identity: Identity,
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle,
  grant: Grant)
  : Decision
{
  match identity
  case InvalidName => Declined(InvalidIdentity)
  case ValidName(_) =>
    if decl == NoHooksDeclaration then Declined(DeclarationAbsent)
    else if hook == NoHook then Declined(HookAbsent)
    else if lifecycle == Disabled then Declined(LifecycleDisabled)
    else
      match grant
      case Denied => Declined(OperatorDenied)
      case Absent => Declined(OperatorGrantAbsent)
      case Granted => Admitted
}

/** An absent operator policy selects LEGACY (production: isManagedAfterToolRoute). */
function RouteOf(managed: bool): Route {
  if managed then ManagedRoute else LegacyRoute
}

/**
 * Whether the extension's afterTool contribution applies to the effective
 * result. On LEGACY the incumbent behaviour is conserved; on MANAGED only an
 * ADMITTED contribution applies.
 */
function ExtensionApplies(route: Route, decision: Decision): bool {
  if route == LegacyRoute then true
  else
    match decision
    case Admitted => true
    case Declined(_) => false
}

/**
 * The effective composed result: the host's own core contribution is ALWAYS
 * conserved; an extension contribution replaces it only when it applies.
 */
function Compose(hostCore: bool, route: Route, decision: Decision): Contribution {
  if ExtensionApplies(route, decision) then ExtensionResult
  else if hostCore then HostCoreResult
  else NoContribution
}

// ---------------------------------------------------------------------- //
// T1 — declaration is never enough to admit                                //
// ---------------------------------------------------------------------- //

lemma AbsentGrantNeverAdmits(
  identity: Identity,
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle)
  ensures Decide(identity, decl, hook, lifecycle, Absent) != Admitted
{
}

lemma DeniedGrantNeverAdmits(
  identity: Identity,
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle)
  ensures Decide(identity, decl, hook, lifecycle, Denied) != Admitted
{
}

/** Admission IMPLIES a host-owned operator grant. */
lemma AdmittedImpliesOperatorGrant(
  identity: Identity,
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle,
  grant: Grant)
  requires Decide(identity, decl, hook, lifecycle, grant) == Admitted
  ensures grant == Granted
{
}

/** A declared-hooks extension with no operator grant is declined. */
lemma DeclaredHooksWithoutGrantIsDeclined(
  identity: Identity,
  lifecycle: Lifecycle,
  hook: HookPresence)
  requires identity.ValidName?
  requires lifecycle == Enabled
  requires hook == SuppliesHook
  ensures Decide(identity, DeclaresHooks, hook, lifecycle, Absent) ==
    Declined(OperatorGrantAbsent)
{
}

// ---------------------------------------------------------------------- //
// T2 — valid identity and enabled lifecycle are required                   //
// ---------------------------------------------------------------------- //

lemma AdmittedRequiresValidIdentity(
  identity: Identity,
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle,
  grant: Grant)
  requires Decide(identity, decl, hook, lifecycle, grant) == Admitted
  ensures identity.ValidName?
{
}

lemma AdmittedRequiresEnabledLifecycle(
  identity: Identity,
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle,
  grant: Grant)
  requires Decide(identity, decl, hook, lifecycle, grant) == Admitted
  ensures lifecycle == Enabled
{
}

lemma InvalidIdentityIsDeclined(
  decl: CapabilityDeclaration,
  hook: HookPresence,
  lifecycle: Lifecycle,
  grant: Grant)
  ensures Decide(InvalidName, decl, hook, lifecycle, grant) == Declined(InvalidIdentity)
{
}

// ---------------------------------------------------------------------- //
// T3 — expected admitted / non-admitted outcomes                           //
// ---------------------------------------------------------------------- //

lemma AdmittedCaseIsAdmitted(n: string)
  ensures Decide(ValidName(n), DeclaresHooks, SuppliesHook, Enabled, Granted) == Admitted
{
}

lemma DeclarationAbsentCaseIsDeclined(n: string)
  ensures Decide(ValidName(n), NoHooksDeclaration, SuppliesHook, Enabled, Granted) ==
    Declined(DeclarationAbsent)
{
}

lemma HookAbsentCaseIsDeclined(n: string)
  ensures Decide(ValidName(n), DeclaresHooks, NoHook, Enabled, Granted) == Declined(HookAbsent)
{
}

lemma DisabledCaseIsDeclined(n: string)
  ensures Decide(ValidName(n), DeclaresHooks, SuppliesHook, Disabled, Granted) ==
    Declined(LifecycleDisabled)
{
}

lemma DeniedCaseIsDeclined(n: string)
  ensures Decide(ValidName(n), DeclaresHooks, SuppliesHook, Enabled, Denied) ==
    Declined(OperatorDenied)
{
}

// ---------------------------------------------------------------------- //
// T4 — route classification and conservation                               //
// ---------------------------------------------------------------------- //

lemma AbsentPolicyIsLegacy()
  ensures RouteOf(false) == LegacyRoute
{
}

lemma EmptyPolicyIsManaged()
  ensures RouteOf(true) == ManagedRoute
{
}

lemma LegacyRouteConservesApplication(decision: Decision)
  ensures ExtensionApplies(LegacyRoute, decision)
{
}

lemma ManagedDeclinedLeavesHostCore(decision: Decision, hostCore: bool)
  requires decision.Declined?
  ensures Compose(hostCore, ManagedRoute, decision) ==
    (if hostCore then HostCoreResult else NoContribution)
{
}

lemma ManagedAdmittedApplies(decision: Decision)
  requires decision == Admitted
  ensures ExtensionApplies(ManagedRoute, decision)
{
}

/** A declined contribution never changes the host's own core contribution. */
lemma DeclinedPreservesHostCore(hostCore: bool, route: Route, decision: Decision)
  requires decision.Declined?
  requires ExtensionApplies(route, decision) == false
  ensures Compose(hostCore, route, decision) ==
    (if hostCore then HostCoreResult else NoContribution)
{
}

/** Grant resolution precedence: a named denial beats a wildcard grant. */
lemma NamedDenialBeatsWildcardAllow()
  ensures ResolveGrant(GrantFalse, GrantTrue) == Denied
{
}

lemma WildcardAllowFillsAbsentNamed()
  ensures ResolveGrant(GrantNone, GrantTrue) == Granted
{
}

lemma AllAbsentGrantsNothing()
  ensures ResolveGrant(GrantNone, GrantNone) == Absent
{
}

