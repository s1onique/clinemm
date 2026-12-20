// ACT-CLINEMM-AA-02-C2-AUTHORITY-CONSERVATION-AND-POLICY-QUALIFICATION-01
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
 * The trusted, explicit authorization context of a single normalized command.
 *
 *   mode          effective host approval mode (delegated authority)
 *   denyRule      a controlling explicit host DENY matched (mandatory refusal)
 *   taskValid     the ALL/task authority is valid AND bound to the live task
 *                 identity (revoked / stale / foreign identity => false)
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
  taskValid: bool,
  repr: Repr,
  ruleMatched: bool,
  pathBearing: bool,
  evidenceBound: bool
)

/**
 * Well-formedness invariant enforced by the host safe-rule engine: an OPAQUE
 * rendering can never match a safe rule (`isOpaqueShellRendered` makes
 * `findSafeRuleMatch` return undefined). Opaque therefore always carries
 * `ruleMatched == false`. Every theorem is stated over well-formed contexts.
 */
predicate WellFormed(c: Ctx)
{
  c.repr == Opaque ==> !c.ruleMatched
}

// --------------------------------------------------------- the decision logic

/**
 * TOTAL DECISION FUNCTION with the frozen precedence:
 *   1. controlling explicit hard deny                 -> Deny      (absorbing)
 *   2. invalid/stale task or revoked identity         -> Deny      (no admission)
 *   3. opaque rendering (indeterminate authority)     -> Ask       (never auto)
 *   4. rule matched, path-bearing, evidence unbound   -> Ask       (realpath gate)
 *   5. rule matched (determinate, evidence satisfied) -> Allow     (preserve grant)
 *   6. mode ALL (determinate, no rule required)       -> Allow     (delegated grant)
 *   7. manual / safe-only fall-through                -> Ask       (approval req)
 *
 * The opaque gate (3) precedes BOTH mode-ALL (6) and rule-match (5): an opaque
 * rendering is never auto-admitted by ANY representation. Note that (5) can
 * never be reached for an opaque rendering because `WellFormed` forbids
 * `ruleMatched` under `Opaque`.
 */
function Decide(c: Ctx): Decision
{
  if c.denyRule then
    Deny
  else if !c.taskValid then
    Deny
  else if c.repr == Opaque then
    Ask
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
  Ctx(c.mode, c.denyRule, c.taskValid, Opaque, false, c.pathBearing, c.evidenceBound)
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

/** F1 corollary — an opaque rendering is never automatically admitted. */
lemma F1_OpaqueNeverAutoAdmits(c: Ctx)
  requires WellFormed(c)
  requires c.repr == Opaque
  ensures Decide(c) != Allow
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
  requires c.repr == Opaque || (c.ruleMatched && c.pathBearing && !c.evidenceBound)
  ensures Decide(c) != Allow
{
}

/**
 * F4 — VALID-GRANT PRESERVATION. Valid, in-scope authorization with required
 * checks satisfied preserves the intended approved control; the model is NOT a
 * vacuous all-deny implementation.
 */
lemma F4_ValidGrantPreserved()
  ensures Decide(Ctx(All, false, true, Determinate, false, false, true)) == Allow
  ensures Decide(Ctx(All, false, true, Determinate, true, true, true)) == Allow
  ensures Decide(Ctx(SafeOnly, false, true, Determinate, true, true, true)) == Allow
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
 * F6 — TASK / POLICY BINDING. Authority established for a stale, revoked or
 * different governing identity cannot authorize a different request.
 */
lemma F6_TaskBinding(c: Ctx)
  requires WellFormed(c)
  requires !c.taskValid
  ensures Decide(c) == Deny
  ensures !MayDispatch(c, true) && !MayDispatch(c, false)
{
}

/**
 * F7 — DECISION CONGRUENCE. When trusted evidence already establishes the
 * identical governed facts (mode, deny, task validity, representation, rule
 * match, path-bearing class, evidence binding), the corresponding outcomes
 * agree. No claim is made about establishing semantic equivalence for
 * arbitrary (unparsed) requests — only that the decision consults NOTHING
 * beyond the governed facts.
 */
function GovernedView(c: Ctx): (Mode, bool, bool, Repr, bool, bool, bool)
{
  (c.mode, c.denyRule, c.taskValid, c.repr, c.ruleMatched, c.pathBearing, c.evidenceBound)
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
  else if !c.taskValid then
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
    var det := Ctx(All, false, true, Determinate, true, true, false);
    var opq := Ctx(All, false, true, Opaque, false, true, false);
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
    var inScope := Ctx(All, false, true, Determinate, true, true, true);
    DecideLegacy(inScope) == Allow && Decide(inScope) == Allow
{
}

// ------------------------------------------------------------- witness methods

/** Non-vacuity: a valid in-scope determinate grant still Allows. */
method WitnessDeterminateInWorkspace() returns (c: Ctx)
  ensures c == Ctx(All, false, true, Determinate, true, true, true)
  ensures Decide(c) == Allow
{
  c := Ctx(All, false, true, Determinate, true, true, true);
}

/** The closed defect: opaque compound under ALL degrades to ASK. */
method WitnessOpaqueDegradesToAsk() returns (c: Ctx)
  ensures c == Ctx(All, false, true, Opaque, false, true, false)
  ensures WellFormed(c)
  ensures Decide(c) == Ask
{
  c := Ctx(All, false, true, Opaque, false, true, false);
}

/** F2 witness: hard deny refuses under ALL. */
method WitnessHardDenyRefused() returns (c: Ctx)
  ensures c == Ctx(All, true, true, Determinate, false, false, true)
  ensures Decide(c) == Deny
{
  c := Ctx(All, true, true, Determinate, false, false, true);
}

/** F6 witness: invalid task identity refuses under ALL. */
method WitnessWrongTaskRefused() returns (c: Ctx)
  ensures c == Ctx(All, false, false, Determinate, false, false, true)
  ensures Decide(c) == Deny
{
  c := Ctx(All, false, false, Determinate, false, false, true);
}

/** F5 witness: explicit approval resolves an ASK but not an automatic Allow. */
method WitnessExplicitApprovalResolvesAsk() returns (c: Ctx)
  ensures c == Ctx(All, false, true, Opaque, false, true, false)
  ensures MayDispatch(c, false) == false
  ensures MayDispatch(c, true) == true
{
  c := Ctx(All, false, true, Opaque, false, true, false);
}
