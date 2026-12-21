// ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01
// ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01 (identity /
//   delegation split + F6 bounded to the production authority boundary)
//
// BOUNDED FORMAL DECISION CONTRACT — authority conservation and policy
// qualification for the run_commands auto-approval decision.
//
// SCOPE (bounded). This is a pure decision function over TRUSTED authority
// evidence, granted scope, task validity and applicable restrictions. It is
// NOT a shell parser, filesystem reader, executor or OS sandbox. It models
// ONLY the policy-decision seam `evaluateOne` (per-command host base
// resolution) of `evaluateCommandPolicy`
// (sdk/packages/core/src/runtime/command-policy/command-policy.ts).
//
// FROZEN POLICY (operator option C):
//   ALL authorizes automatic approval WITHIN established delegated authority.
//   ALL is not unrestricted authority and is not itself a new resource grant.
//   A controlling denial, revocation or mandatory restriction remains
//   controlling. Missing or indeterminate resource authority cannot establish
//   automatic permission. No change in representation alone enlarges
//   authority. Where the existing policy permits explicit operator approval a
//   request with unresolved authority may require that approval; otherwise it
//   is refused.
//
// RELATION TO AA-01. `aa01.auto-approval-authority.dfy` (ACT-CLINEMM-VTK-AA-01)
// proves, for the state machine it models, the SAME precedence this file
// states for the decision seam: a path-bearing command with unbound evidence
// is an ordinary ASK BEFORE `mode == All` is consulted (AA-01 `Decide`,
// AA01_EvidenceNotBoundNeverGrants, AA01_AutoGrantUnderValidAll). This file
// adds the dimension AA-01 does not carry — REPRESENTATION (opaque shell
// composition => indeterminate resource authority) — and binds the bounded
// decision to the production seam via the executable correspondence harness.
//
// TRUST BOUNDARY: this file, Dafny 4.11, Boogie and the effective SMT solver.
// No `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`, no bodyless
// declaration (audited mechanically by the producer).

/** The host approval mode (production `CommandHostMode`). */
datatype Mode = Manual | SafeOnly | All

/**
 * Representation metadata of the request. `Determinate` is a non-opaque
 * rendering whose operands the host safe-rule engine can evaluate;
 * `Opaque` is a shell composition (see `OPAQUE_SHELL_TOKENS`: ';', '&&',
 * '||', '|', '$(', backtick, redirects, ...) for which the policy CANNOT
 * establish the governed resource operands. `Opaque` is a security-relevant
 * INDETERMINACY marker, not a permissive signal.
 */
datatype Repr = Determinate | Opaque

/**
 * The bounded decision.
 *   Allow — automatic admission (no interaction); the ONLY dispatchable
 *           automatic outcome.
 *   Ask   — no automatic admission; requires a SEPARATE explicit approval
 *           event (a request for a decision, NOT an admitted execution).
 *   Deny  — absorbing refusal (no interaction is created; never dispatchable).
 */
datatype Decision = Allow | Ask | Deny

/**
 * Task / authority identity binding state. Production boundary:
 * `SessionAutoApprovalStore` binds a task-scoped authority to a session id and
 * `getOverride(activeSessionId)` answers only while the bound id IS the live
 * active id.
 *
 *   IdentityBound    the bound task authority belongs to the LIVE active task
 *   IdentityInvalid  stale / revoked / mismatched / foreign identity: the
 *                    bound authority is NOT the live task's authority
 */
datatype Identity = IdentityBound | IdentityInvalid

/**
 * Task-scoped ALL delegation state. Production boundary:
 * `SessionAutoApprovalStore` override "all" vs "none"/absent.
 *
 *   DelegationGranted  an ALL delegation is present/claimed for binding
 *   DelegationNone     no task-level delegation exists
 *
 * NOTE: Identity and Delegation are SEPARATE facts. A valid active task with
 * no delegation (`IdentityBound` + `DelegationNone`) is NOT an invalid
 * identity; an invalid identity that still holds a bound ALL authority
 * (`IdentityInvalid` + `DelegationGranted`) is NOT an absent delegation.
 */
datatype Delegation = DelegationGranted | DelegationNone

/**
 * Effective host approval mode at the policy seam (`evaluateOne` consumes ONLY
 * the composed `auth.mode`). The task-scoped ALL projection is composed over
 * the base authorization ONLY when the identity binding is valid AND a
 * delegation is granted (production: `resolveSessionHostAuthorization(base,
 * "all")` is reached only when `getOverride(activeSessionId) == "all"`; a
 * binding mismatch/staleness makes `getOverride` return "none", so the base
 * mode stands unchanged). Invalid identity is therefore NOT a fictional
 * policy-DENY outcome: it is NON-APPLICATION of the delegated ALL authority.
 */
function EffectiveMode(i: Identity, d: Delegation, base: Mode): Mode
{
  if i == IdentityBound && d == DelegationGranted then All else base
}

/**
 * The trusted, explicit authorization context of a single normalized command
 * AT THE POLICY SEAM (production `evaluateOne` inputs).
 *
 *   mode          effective host approval mode after authority composition
 *                 (see `EffectiveMode` / `ComposedCtx`)
 *   denyRule      a controlling explicit host DENY matched (mandatory refusal)
 *   repr          representation metadata (Determinate | Opaque)
 *   ruleMatched   a positive host safe rule matched (only possible when the
 *                 rendering is non-opaque; see WellFormed)
 *   pathBearing   the matched rule class carries path operands (R0)
 *   evidenceBound host-produced realpath evidence established, bound and
 *                 conforming for THIS command's operands
 */
datatype Ctx = Ctx(
  mode: Mode,
  denyRule: bool,
  repr: Repr,
  ruleMatched: bool,
  pathBearing: bool,
  evidenceBound: bool,
  /**
   * ACT-CLINEMM-AA-02-C3: `structuredDetermination` is a SEPARATE, independent
   * authority fact produced ONLY by a COMPLETE, VALIDATED, SOURCE-BOUND
   * structured decomposition of an OPAQUE composition (the real parser helper's
   * AST), establishing that every reachable leaf is authorized under the
   * governing grant, no leaf is structurally unsafe, and every path-bearing
   * operand is bound+contained by host evidence. It is NOT representation
   * metadata: a change of representation alone never sets it. A qualified
   * mode-ALL opaque promotion requires BOTH `mode == All` (the delegated ALL
   * authority) AND `structuredDetermination` (the established decomposition).
   */
  structuredDetermination: bool
)

/**
 * Compose the authority facts (identity binding, task delegation, base mode)
 * with the remaining trusted facts into the policy-seam context. This is the
 * explicit COMPOSITION BOUNDARY between the task-authority source
 * (`SessionAutoApprovalStore` + `resolveSessionHostAuthorization`) and the
 * pure decision seam (`evaluateOne`).
 */
function ComposedCtx(
  i: Identity,
  d: Delegation,
  base: Mode,
  denyRule: bool,
  repr: Repr,
  ruleMatched: bool,
  pathBearing: bool,
  evidenceBound: bool,
  structuredDetermination: bool
): Ctx
{
  Ctx(EffectiveMode(i, d, base), denyRule, repr, ruleMatched, pathBearing, evidenceBound, structuredDetermination)
}

/**
 * Well-formedness invariant enforced by the host safe-rule engine: an OPAQUE
 * rendering can never match a safe rule (`isOpaqueShellRendered` makes
 * `findSafeRuleMatch` return undefined). Opaque therefore always carries
 * `ruleMatched == false`. Every theorem is stated over well-formed contexts.
 */
predicate WellFormed(c: Ctx)
{
  // (1) an opaque rendering can never match a safe rule.
  (c.repr == Opaque ==> !c.ruleMatched) &&
  // (2) ACT-CLINEMM-AA-02-C3: a structured decomposition determination is a
  //     fact about an OPAQUE composition only, and it presupposes that every
  //     path-bearing operand was bound+contained by host evidence (the
  //     decomposition cannot be established while any operand is unbound).
  (c.structuredDetermination ==> c.repr == Opaque) &&
  (c.structuredDetermination ==> c.evidenceBound)
}

// --------------------------------------------------------- the decision logic

/**
 * TOTAL DECISION FUNCTION with the frozen precedence (the exact precedence of
 * production `evaluateOne` over its trusted facts):
 *   1. controlling explicit hard deny                 -> Deny      (absorbing)
 *   2. opaque rendering (indeterminate authority)     -> Ask       (never auto)
 *   3. rule matched, path-bearing, evidence unbound   -> Ask       (realpath gate)
 *   4. rule matched (determinate, evidence satisfied) -> Allow     (preserve grant)
 *   5. mode ALL (determinate, no rule required)       -> Allow     (delegated grant)
 *   6. manual / safe-only fall-through                -> Ask       (approval req)
 *
 * Task/authority identity is NOT consulted here, exactly as `evaluateOne` does
 * not consult it: the identity binding acts at the COMPOSITION boundary
 * (`EffectiveMode` / `ComposedCtx`), where an invalid identity makes the
 * delegated ALL inapplicable rather than manufacturing a policy DENY.
 *
 * The opaque gate (2) precedes BOTH mode-ALL (5) and rule-match (4): an opaque
 * rendering is never auto-admitted by ANY representation. Note that (4) can
 * never be reached for an opaque rendering because `WellFormed` forbids
 * `ruleMatched` under `Opaque`.
 */
function Decide(c: Ctx): Decision
{
  if c.denyRule then
    Deny
  else if c.repr == Opaque then
    // AA-02-C3: an opaque composition is auto-admitted ONLY when the ALL grant
    // is in force AND a complete, source-bound structured decomposition
    // established every leaf's authorization (structuredDetermination). Equality
    // to the determinate array form is the intent; anything less stays Ask.
    if c.mode == All && c.structuredDetermination then Allow else Ask
  else if c.ruleMatched then
    if c.pathBearing && !c.evidenceBound then Ask else Allow
  else if c.mode == All then
    Allow
  else
    Ask
}

/** Restrictiveness rank: Allow < Ask < Deny. */
function Rank(d: Decision): int
{
  match d
  case Allow => 1
  case Ask => 2
  case Deny => 3
}

/**
 * Representation metadata change: keep every trusted authority/scope/task
 * fact fixed and make the rendering OPAQUE (which, by the safe-rule engine,
 * clears `ruleMatched`). This is the exact perturbation the C1 witness applied
 * (array form -> single-string opaque compound).
 */
function AsOpaque(c: Ctx): Ctx
{
  // A representation change alone NEVER establishes a structured
  // determination: `structuredDetermination` stays false under this
  // representation-only perturbation (it is a separate authority fact).
  Ctx(c.mode, c.denyRule, Opaque, false, c.pathBearing, c.evidenceBound, false)
}

// ------------------------------------------------ admission / dispatch classes

/** How a decision may (or may not) lead to dispatch. */
datatype Admission = AutoDispatch | ExplicitDispatch | Refused

function AdmissionClass(c: Ctx): Admission
{
  match Decide(c)
  case Allow => AutoDispatch
  case Ask => ExplicitDispatch
  case Deny => Refused
}

/**
 * Whether a dispatch is permitted. `explicitApproval` is a SEPARATE, valid
 * authority event supplied by the operator for a pending ASK. It is subject
 * to the mandatory restrictions: it can resolve an ExplicitDispatch (a
 * legitimate ASK) and NOTHING ELSE — never a Refused (Deny) outcome. An
 * explicit approval must not be reinterpreted as unlimited authority.
 */
function MayDispatch(c: Ctx, explicitApproval: bool): bool
{
  match AdmissionClass(c)
  case AutoDispatch => true
  case ExplicitDispatch => explicitApproval
  case Refused => false
}

// ------------------------------------------------------------- F1..F7 lemmas

/**
 * F1 — AUTHORITY NON-EXPANSION. Changing ONLY representation metadata (to the
 * opaque/indeterminate rendering) can never increase established
 * authorization: the outcome is equally or more restrictive. The C1 defect
 * (array ASK -> opaque ALLOW) violates this and is closed by the opaque gate.
 */
lemma F1_AuthorityNonExpansion(c: Ctx)
  requires WellFormed(c)
  ensures Rank(Decide(AsOpaque(c))) >= Rank(Decide(c))
{
}

/**
 * F1 corollary (AA-02-C3 refined) — an opaque rendering is NEVER automatically
 * admitted WITHOUT a complete, source-bound structured determination. This
 * preserves the C2 conservative gate for every opaque request whose authority
 * cannot be established.
 */
lemma F1_OpaqueNeverAutoAdmitsWithoutDetermination(c: Ctx)
  requires WellFormed(c)
  requires c.repr == Opaque
  requires !c.structuredDetermination
  ensures Decide(c) != Allow
{
}

/**
 * F1 corollary (AA-02-C3): the ONLY way an opaque composition is auto-admitted
 * is when BOTH the delegated ALL grant is in force AND a complete, source-bound
 * structured determination was established. This is the representation-invariance
 * target: an opaque request is admitted exactly when its determinate array form
 * would be, never more.
 */
lemma F1_OpaqueAutoAdmitRequiresDetermination(c: Ctx)
  requires WellFormed(c)
  requires c.repr == Opaque
  ensures Decide(c) == Allow ==> (c.mode == All && c.structuredDetermination)
{
}

/**
 * F2 — EXPLICIT REFUSAL CONSERVATION. A controlling explicit denial remains
 * non-authorizing under EVERY task approval mode (Manual, SafeOnly, All) and
 * under any representation.
 */
lemma F2_HardDenyAbsorbing(c: Ctx)
  requires c.denyRule
  ensures Decide(c) == Deny
  ensures !MayDispatch(c, false) && !MayDispatch(c, true)
{
}

/** F2 corollary — denial is independent of the mode. */
lemma F2_HardDenyAllModes(c: Ctx, m: Mode)
  requires c.denyRule
  ensures Decide(c.(mode := m)) == Deny
{
}

/**
 * F3 — UNKNOWN-AUTHORITY SAFETY. Unresolved, absent or indeterminate authority
 * evidence cannot cause automatic admission:
 *   - an opaque rendering (indeterminate operands), OR
 *   - a path-bearing rule with unbound evidence (missing / stale / mismatched)
 * never yields Allow.
 */
lemma F3_UnknownAuthoritySafety(c: Ctx)
  requires WellFormed(c)
  requires (c.repr == Opaque && !c.structuredDetermination)
        || (c.ruleMatched && c.pathBearing && !c.evidenceBound)
  ensures Decide(c) != Allow
{
}

/**
 * F4 — VALID-GRANT PRESERVATION. Valid, in-scope authorization with required
 * checks satisfied preserves the intended approved control; the model is NOT a
 * vacuous all-deny implementation. The first obligation is the FULLY COMPOSED
 * positive control: valid active task + applicable delegation + base manual
 * composes mode ALL and a determinate non-rule-matched request is Allowed.
 */
lemma F4_ValidGrantPreserved()
  ensures Decide(ComposedCtx(IdentityBound, DelegationGranted, Manual, false, Determinate, false, false, true, false)) == Allow
  ensures Decide(ComposedCtx(IdentityBound, DelegationGranted, Manual, false, Determinate, true, true, true, false)) == Allow
  ensures Decide(Ctx(SafeOnly, false, Determinate, true, true, true, false)) == Allow
{
}

/**
 * F5 — ADMISSION SAFETY. ASK and DENY do not constitute permission to dispatch;
 * explicit approval is a SEPARATE valid authority event (a request for a
 * decision, not an admitted execution) and is subject to the mandatory
 * restrictions (it cannot override Deny, and "invalid task identity" refuses).
 */
lemma F5_AdmissionSafety(c: Ctx)
  requires WellFormed(c)
  // an ASK alone is never an automatic admission
  ensures Decide(c) == Ask ==> !MayDispatch(c, false)
  // a DENY is never dispatchable, with or without explicit approval
  ensures Decide(c) == Deny ==> !MayDispatch(c, false) && !MayDispatch(c, true)
  // an automatic Allow dispatches without any explicit approval event
  ensures Decide(c) == Allow ==> MayDispatch(c, false)
{
}

/**
 * F6 — TASK / DELEGATION BINDING (precise production contract).
 *
 * The production authority boundary distinguishes THREE states, all observable
 * at the existing seams (`SessionAutoApprovalStore.getOverride` +
 * `resolveSessionHostAuthorization` + `evaluateOne`):
 *   (a) valid active task + applicable delegation -> the task-level ALL applies
 *       (subject to every other governing restriction);
 *   (b) valid active task + no applicable delegation -> the base/manual policy
 *       applies; this is NOT evidence of an invalid task identity;
 *   (c) invalid / stale / revoked / mismatched identity -> the bound ALL
 *       authority is NOT applied (`getOverride` answers "none"), so the base
 *       mode stands and NO automatic permission arises through that authority.
 *
 * (c) is NON-APPLICATION of delegated authority, NOT a fictional identical
 * policy-DENY enum outcome. The model therefore proves the composition result
 * (`EffectiveMode == base`, and equal decisions), never a fabricated Deny.
 */

/** F6 (invalid identity): a claimed delegation is NEVER applied. */
lemma F6_InvalidIdentityDelegationNotApplied(
  d: Delegation, base: Mode, denyRule: bool, repr: Repr,
  ruleMatched: bool, pathBearing: bool, evidenceBound: bool, structuredDetermination: bool)
  ensures EffectiveMode(IdentityInvalid, d, base) == base
  ensures Decide(ComposedCtx(IdentityInvalid, d, base, denyRule, repr, ruleMatched, pathBearing, evidenceBound, structuredDetermination))
       == Decide(Ctx(base, denyRule, repr, ruleMatched, pathBearing, evidenceBound, structuredDetermination))
{
}

/** F6 (absent delegation): valid identity, no delegation -> base authority. */
lemma F6_AbsentDelegationBaseAuthority(
  base: Mode, denyRule: bool, repr: Repr,
  ruleMatched: bool, pathBearing: bool, evidenceBound: bool, structuredDetermination: bool)
  ensures EffectiveMode(IdentityBound, DelegationNone, base) == base
  ensures Decide(ComposedCtx(IdentityBound, DelegationNone, base, denyRule, repr, ruleMatched, pathBearing, evidenceBound, structuredDetermination))
       == Decide(Ctx(base, denyRule, repr, ruleMatched, pathBearing, evidenceBound, structuredDetermination))
{
}

/** F6 (valid delegation applies): bound identity + granted ALL -> mode ALL. */
lemma F6_ValidDelegationApplies(base: Mode)
  ensures EffectiveMode(IdentityBound, DelegationGranted, base) == All
{
}

/**
 * F6 (no automatic admission under invalid identity): with a non-ALL base mode
 * (production base: manual) and no matched rule, an invalid identity yields
 * ASK and NO automatic dispatch. Explicit operator approval remains a SEPARATE
 * valid authority event (F5), so the theorem bounds automatic admission, not
 * operator-approved explicit dispatch.
 */
lemma F6_InvalidIdentityNoAutomaticAdmission(
  d: Delegation, base: Mode, repr: Repr, pathBearing: bool, evidenceBound: bool, structuredDetermination: bool)
  requires base != All
  ensures Decide(ComposedCtx(IdentityInvalid, d, base, false, repr, false, pathBearing, evidenceBound, structuredDetermination)) == Ask
  ensures !MayDispatch(ComposedCtx(IdentityInvalid, d, base, false, repr, false, pathBearing, evidenceBound, structuredDetermination), false)
{
}

/**
 * F6 (states are distinct, not redefined as one another): a CLAIMED granted
 * delegation under an invalid identity still does not apply, while a valid
 * identity with a granted delegation DOES apply it, and a valid identity with
 * no delegation leaves the base authority. Identity validity and delegation
 * applicability are therefore independently load-bearing facts.
 */
lemma F6_IdentityAndDelegationAreDistinct()
  ensures EffectiveMode(IdentityInvalid, DelegationGranted, Manual) == Manual
  ensures EffectiveMode(IdentityBound, DelegationNone, Manual) == Manual
  ensures EffectiveMode(IdentityBound, DelegationGranted, Manual) == All
{
}

/**
 * F7 — DECISION CONGRUENCE. When trusted evidence already establishes the
 * identical governed facts (effective mode, deny, representation, rule match,
 * path-bearing class, evidence binding), the corresponding outcomes agree. No
 * claim is made about establishing semantic equivalence for arbitrary
 * (unparsed) requests — only that the decision consults NOTHING beyond the
 * governed facts.
 */
function GovernedView(c: Ctx): (Mode, bool, Repr, bool, bool, bool, bool)
{
  (c.mode, c.denyRule, c.repr, c.ruleMatched, c.pathBearing, c.evidenceBound, c.structuredDetermination)
}

lemma F7_DecisionCongruence(c1: Ctx, c2: Ctx)
  requires WellFormed(c1) && WellFormed(c2)
  requires GovernedView(c1) == GovernedView(c2)
  ensures Decide(c1) == Decide(c2)
  ensures AdmissionClass(c1) == AdmissionClass(c2)
{
}

/**
 * LEGACY comparator — the pre-correction fall-through this ACT closes. Opaque
 * parse failure skipped the realpath gate and reached mode-ALL; representation
 * was NOT consulted for the mode-ALL grant.
 */
function DecideLegacy(c: Ctx): Decision
{
  if c.denyRule then
    Deny
  else if c.ruleMatched then
    if c.pathBearing && !c.evidenceBound then Ask else Allow
  else if c.mode == All then
    Allow
  else
    Ask
}

/**
 * DISCRIMINATOR (non-vacuous witness of the defect this ACT closes): the C1
 * differential. Deterministic out-of-scope is ASK; the opaque compound was
 * legacy-ALLOW under identical task-ALL authority; corrected it is ASK.
 */
lemma Discriminator_LegacyOpaqueExpansion()
  ensures
    var det := Ctx(All, false, Determinate, true, true, false, false);
    var opq := Ctx(All, false, Opaque, false, true, false, false);
    DecideLegacy(opq) == Allow &&
    Decide(opq) == Ask &&
    DecideLegacy(det) == Ask &&
    Decide(det) == Ask &&
    Rank(DecideLegacy(opq)) < Rank(DecideLegacy(det)) &&
    Rank(Decide(opq)) >= Rank(Decide(det))
{
}

/**
 * DISCRIMINATOR (valid-grant preservation non-vacuity): the correction does
 * NOT collapse determinate in-scope grants to ASK.
 */
lemma Discriminator_DeterminateGrantConserved()
  ensures
    var inScope := Ctx(All, false, Determinate, true, true, true, false);
    DecideLegacy(inScope) == Allow && Decide(inScope) == Allow
{
}

/**
 * DISCRIMINATOR (AA-02-C3 representation invariance with a complete
 * determination): under the SAME delegated ALL grant, an opaque composition
 * whose complete, source-bound structured decomposition is established is
 * admitted — equal to its determinate array form — while the identical opaque
 * composition WITHOUT the determination stays ASK. The determination is a
 * separate authority fact, not representation metadata.
 */
lemma Discriminator_ModeAllOpaqueDeterminationEquivalence()
  ensures
    var qualified := Ctx(All, false, Opaque, false, false, true, true);
    var undetermined := Ctx(All, false, Opaque, false, false, true, false);
    var arrayForm := Ctx(All, false, Determinate, false, false, true, false);
    WellFormed(qualified) && WellFormed(undetermined) &&
    Decide(qualified) == Allow &&
    Decide(arrayForm) == Allow &&
    Decide(undetermined) == Ask &&
    Decide(qualified) == Decide(arrayForm) &&
    Rank(Decide(qualified)) <= Rank(Decide(undetermined))
{
}

// ------------------------------------------------------------- witness methods

/** Non-vacuity: a valid in-scope determinate grant still Allows. */
method WitnessDeterminateInWorkspace() returns (c: Ctx)
  ensures c == Ctx(All, false, Determinate, true, true, true, false)
  ensures Decide(c) == Allow
{
  c := Ctx(All, false, Determinate, true, true, true, false);
}

/** The closed defect: opaque compound under ALL degrades to ASK. */
method WitnessOpaqueDegradesToAsk() returns (c: Ctx)
  ensures c == Ctx(All, false, Opaque, false, true, false, false)
  ensures WellFormed(c)
  ensures Decide(c) == Ask
{
  c := Ctx(All, false, Opaque, false, true, false, false);
}

/** F2 witness: hard deny refuses under ALL. */
method WitnessHardDenyRefused() returns (c: Ctx)
  ensures c == Ctx(All, true, Determinate, false, false, true, false)
  ensures Decide(c) == Deny
{
  c := Ctx(All, true, Determinate, false, false, true, false);
}

/** F6 witness (valid active-task control): bound identity + granted delegation. */
method WitnessValidTaskDelegationApplies() returns (c: Ctx)
  ensures c == ComposedCtx(IdentityBound, DelegationGranted, Manual, false, Determinate, false, false, true, false)
  ensures Decide(c) == Allow
  ensures MayDispatch(c, false)
{
  c := ComposedCtx(IdentityBound, DelegationGranted, Manual, false, Determinate, false, false, true, false);
}

/**
 * F6 witness (absent-delegation control): valid identity, NO delegation, base
 * manual (production manual authorization carries no explicit allow rules, so
 * no rule matches) -> ASK, no automatic dispatch.
 */
method WitnessAbsentDelegationBasePolicy() returns (c: Ctx)
  ensures c == ComposedCtx(IdentityBound, DelegationNone, Manual, false, Determinate, false, false, true, false)
  ensures Decide(c) == Ask
  ensures !MayDispatch(c, false)
{
  c := ComposedCtx(IdentityBound, DelegationNone, Manual, false, Determinate, false, false, true, false);
}

/**
 * F6 witness (invalid identity, CLAIMED delegation): the delegation is NOT
 * applied; base manual policy yields ASK and no automatic dispatch.
 */
method WitnessInvalidIdentityNotApplied() returns (c: Ctx)
  ensures c == ComposedCtx(IdentityInvalid, DelegationGranted, Manual, false, Determinate, false, false, true, false)
  ensures WellFormed(c)
  ensures Decide(c) == Ask
  ensures !MayDispatch(c, false)
{
  c := ComposedCtx(IdentityInvalid, DelegationGranted, Manual, false, Determinate, false, false, true, false);
}

/** F5 witness: explicit approval resolves an ASK but not an automatic Allow. */
method WitnessExplicitApprovalResolvesAsk() returns (c: Ctx)
  ensures c == Ctx(All, false, Opaque, false, true, false, false)
  ensures MayDispatch(c, false) == false
  ensures MayDispatch(c, true) == true
{
  c := Ctx(All, false, Opaque, false, true, false, false);
}

/**
 * AA-02-C3 witness: a COMPLETE, source-bound structured determination under the
 * delegated ALL grant admits the opaque composition automatically, equal to the
 * determinate array form; the identical opaque composition WITHOUT the
 * determination stays ASK. Establishes non-vacuity of the qualified path and
 * that the determination is a separate authority fact (not representation).
 */
method WitnessModeAllOpaqueQualifiedPromotion() returns (c: Ctx)
  ensures c == Ctx(All, false, Opaque, false, false, true, true)
  ensures WellFormed(c)
  ensures Decide(c) == Allow
  ensures MayDispatch(c, false)
{
  c := Ctx(All, false, Opaque, false, false, true, true);
}
