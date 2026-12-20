# ACT-CLINEMM-AA-02-C1 — W3 Dafny disposition

## Disposition: **FORMAL_NOT_APPLICABLE**

## Rationale
The ACT's W3 is conditional ("where applicable") and requires modelling "only that bounded [pure governing]
contract", with "explicit preconditions for trusted equivalence and policy identity" and without
"vacuous preconditions".

The bounded contract's load-bearing precondition is "requests that the trusted host has ALREADY established
as semantically equivalent" with "equal trusted operation/resource identity". For the differential under
qualification (array vs opaque single-string compound), the trusted host canNOT establish equal
operation/resource identity for the opaque compound: its `normalizeRunCommandsInput` treats the compound as
one opaque command and does NOT decompose it. That identity is a host-side shell-semantics property that is
explicitly OUT OF SCOPE for this ACT (no parser rewrite, no arbitrary command analysis).

Consequences:
- A pure formal model of the governing decision function over "equal trusted resource identity" would have
  to ASSUME the very equivalence the host cannot establish (an assumed/vacuous precondition the ACT forbids),
  or would have to model arbitrary shell semantics (explicitly out of scope).
- The intended policy at the mode-all / opaque seam is itself contradictory (see w2-disposition.md), so there
  is no single fixed contract to state and prove.

The existing formal infrastructure (`tools/formal-verification/verification/aa01.auto-approval-authority.dfy`)
models the auto-approval authority lattice with `pathBearing`/`Evidence` abstractions; it does not and cannot
model opaque-compound resource identity without the out-of-scope parser capability. Per the ACT ("Do not
create standalone formal infrastructure for its own sake"), no new formal model is added.

The representation-escalation counterexample is instead witnessed executably on the real production seam
(w1-witness.md; 7/7 probe). Correspondence is therefore evidenced at the production-decision level, not by
a formal model. Unmodeled parser / filesystem / race / executor / OS-containment behaviour remains
unqualified and is reported as such.
