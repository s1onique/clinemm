# ACT-CLINEMM-AA-02-C1 — W2 disposition (NO PRODUCTION CHANGE)

## Disposition: **D4 AA02_C1_POLICY_CONTRACT_DECISION_REQUIRED** — no production delta

## What is established
- W1 reproduced, on the current subject and the real production policy seam, a representation-dependent
  authorization result: under identical task-ALL authority, the same out-of-workspace passive read is
  ASK in the array form and ALLOW in the opaque single-string compound form. The compound form is MORE
  permissive purely because the representation changed.
- Causal seam: `evaluateOne` precedence in `command-policy.ts`. The workspace realpath gate (step 2) only
  fires when an R0 safe rule matches; `isOpaqueShellRendered` prevents any rule from matching an opaque
  compound, so it falls to step 3 `mode:"all"` -> ALLOW.
- This conflicts with the accepted parent AA-02 invariant ("task ALL does NOT override the workspace
  resource boundary") and with the bounded contract ("a representation change must not make the result
  more permissive"; "unknown is not authorization"; "do not interpret ALL as an unrestricted grant").
- No intervening correction exists: no commit since AA-02 touched `command-policy` or `sdk-tool-policies`.

## Why no bounded local correction is made
1. The documented intent (`command-safe-rules.ts`): opaque composition "never matches a rule. They degrade
   to ASK unless an explicit user rule overrides them." The observed step-3 mode-all ALLOW is the
   fall-through, not a declared legitimate authority distinction (same grant, same resource, only
   representation differs).
2. A sound fix requires knowing the compound's resource operands. The only host evidence available for an
   opaque compound is the generic whitespace operand extractor, which yields non-path tokens (`echo`,
   `cat`, `&&`, trailing-`;` paths). Gating mode-all on "any non-contained operand" would make essentially
   ALL opaque compounds ASK under ALL — breaking legitimate in-workspace compound grants (correction02
   in-workspace witness) and effectively changing the meaning of ALL (explicitly forbidden).
3. A narrower gate on "resolved-and-outside" operands is unreliable/representation-dependent (a trailing
   `;` makes an operand resolve to null -> ENOENT) and would also tighten unrelated non-R0 mode-all
   commands — an over-broad blast radius.
4. Properly establishing compound operand identity requires shell parsing / arbitrary command analysis —
   explicitly OUT OF SCOPE for this ACT.
5. The ACT instructs: "If a meaningful security invariant cannot be preserved with a local correction, halt
   and state the contract or design decision needed." and "If a policy-semantic decision remains ambiguous,
   obtain the operator's explicit contract decision before changing behavior."

## The policy-semantic question requiring an explicit operator decision
Does the workspace resource boundary apply **universally under task ALL** (all representations, including
opaque compounds and non-R0 commands), or only to **R0-rule-matched shapes** (current behaviour)?
The current policy is contradictory: under task ALL a simple `cat <outside>` is refused (R0 gate) while an
opaque `cat <outside>; echo` (and arbitrary non-R0 commands) are allowed by mode-all.
Options for the operator:
- (A) Treat the boundary as R0-shape-scoped only, and document that opaque compounds under ALL are
  intentionally allowed (relying on OS-level Seatbelt as the compensating defense) — then the differential
  becomes a documented distinction (would move to D1 POLICY_DIFFERENCE_INTENTIONAL / D2).
- (B) Commission shell-aware compound operand analysis (a parser-scope ACT) so the boundary can be applied
  consistently across opaque representations.
- (C) Redefine the relationship between mode ALL and the workspace resource boundary.

No production source change is made without that decision.

## Conservation (verified, unchanged by this ACT)
- Hard denials remain DENY (`host_hard_deny`) even under task ALL for the compound form.
- Valid in-workspace grants remain ALLOW (simple and compound).
- Non-override (manual) read remains ASK.
- Single-string outside read remains ASK (`host_workspace_realpath_authority`).
