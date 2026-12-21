// ACT-CLINEMM-AA-02-C2-C1-FORMAL-CORRESPONDENCE-CLOSURE-01
//
// EXECUTABLE CORRESPONDENCE HARNESS (executes the verified decision contract).
//
// This file PROVES NOTHING. It compiles and EXECUTES the verified model's own
// decision functions (`ComposedCtx`, `Decide`, `EffectiveMode`) over the frozen
// abstract roster, so each row's model outcome is a PRODUCED value from the
// verified contract — not a value restated in TypeScript.
//
// Translation route (verification ENABLED, never --no-verify):
//   dafny translate js --include-runtime \
//     tools/formal-verification/verification/aa02c2c1.correspondence-harness.dfy \
//     -o <clean-disposable-dir>/aa02c2c1witness
//   bun <clean-disposable-dir>/aa02c2c1witness.js
//
// `Main` asserts NOTHING. The correspondence runner compares the emitted rows
// against the production seam observed through REAL production functions on
// inert fabricated fixtures, and includes a deliberate-disagreement comparator
// control.
include "aa02c2.authority-conservation.dfy"

function ModeName(m: Mode): string
{
  match m
  case Manual => "manual"
  case SafeOnly => "safe-only"
  case All => "all"
}

function ReprName(r: Repr): string
{
  match r
  case Determinate => "determinate"
  case Opaque => "opaque"
}

function IdentityName(i: Identity): string
{
  match i
  case IdentityBound => "identity_bound"
  case IdentityInvalid => "identity_invalid"
}

function DelegationName(d: Delegation): string
{
  match d
  case DelegationGranted => "delegation_granted"
  case DelegationNone => "delegation_none"
}

function DecisionName(decision: Decision): string
{
  match decision
  case Allow => "allow"
  case Ask => "ask"
  case Deny => "deny"
}

function BoolName(b: bool): string
{
  if b then "true" else "false"
}

/** Emit one model row: the abstract input facts AND the verified Decide value. */
method EmitRow(
  id: string,
  i: Identity,
  d: Delegation,
  base: Mode,
  denyRule: bool,
  repr: Repr,
  ruleMatched: bool,
  pathBearing: bool,
  evidenceBound: bool
) {
  var c := ComposedCtx(i, d, base, denyRule, repr, ruleMatched, pathBearing, evidenceBound, false);
  print "AA02C2C1_ROW|", id,
    "|identity=", IdentityName(i),
    "|delegation=", DelegationName(d),
    "|base=", ModeName(base),
    "|denyRule=", BoolName(denyRule),
    "|repr=", ReprName(repr),
    "|ruleMatched=", BoolName(ruleMatched),
    "|pathBearing=", BoolName(pathBearing),
    "|evidenceBound=", BoolName(evidenceBound),
    "|effectiveMode=", ModeName(c.mode),
    "|decision=", DecisionName(Decide(c)),
    "\n";
}

method Main() {
  // ---- F1: representation non-expansion / opaque conservative controls ----
  EmitRow("F1_OPAQUE_COMPOUND_ALL", IdentityBound, DelegationGranted, Manual, false, Opaque, false, false, false);
  EmitRow("F1_OPAQUE_IN_WORKSPACE_COMPOUND_ALL", IdentityBound, DelegationGranted, Manual, false, Opaque, false, false, false);
  // ---- F2: mandatory refusal conservation ----
  EmitRow("F2_HARD_DENY_OPAQUE_ALL", IdentityBound, DelegationGranted, Manual, true, Opaque, false, false, false);
  EmitRow("F2_HARD_DENY_DETERMINATE_ALL", IdentityBound, DelegationGranted, Manual, true, Determinate, true, true, true);
  // ---- F3: unknown-authority conservatism ----
  EmitRow("F3_DETERMINATE_OUTSIDE_ALL", IdentityBound, DelegationGranted, Manual, false, Determinate, true, true, false);
  EmitRow("F3_SAFE_ONLY_OUTSIDE", IdentityBound, DelegationNone, SafeOnly, false, Determinate, true, true, false);
  // ---- F4: valid-grant preservation positives ----
  EmitRow("F4_IN_WORKSPACE_DETERMINATE_ALL", IdentityBound, DelegationGranted, Manual, false, Determinate, true, true, true);
  EmitRow("F4_SAFE_ONLY_RULE_IN_WORKSPACE", IdentityBound, DelegationNone, SafeOnly, false, Determinate, true, true, true);
  // ---- F6: task identity / delegation identity states ----
  EmitRow("F6_VALID_TASK_DELEGATION_APPLIES", IdentityBound, DelegationGranted, Manual, false, Determinate, false, false, true);
  EmitRow("F6_ABSENT_DELEGATION_MANUAL_BASE", IdentityBound, DelegationNone, Manual, false, Determinate, false, false, true);
  EmitRow("F6_INVALID_IDENTITY_MISMATCH", IdentityInvalid, DelegationGranted, Manual, false, Determinate, false, false, true);
  EmitRow("F6_STALE_BOUND_AUTHORITY", IdentityInvalid, DelegationGranted, Manual, false, Determinate, false, false, true);
  EmitRow("F6_MISSING_ACTIVE_IDENTITY", IdentityInvalid, DelegationGranted, Manual, false, Determinate, false, false, true);
  EmitRow("F6_REVOKED_AUTHORITY", IdentityBound, DelegationNone, Manual, false, Determinate, false, false, true);
}
