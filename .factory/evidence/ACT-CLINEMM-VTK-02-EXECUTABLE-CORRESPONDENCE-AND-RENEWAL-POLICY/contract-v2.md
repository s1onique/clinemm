# VTK-02 frozen contract - vtk02.renewal-budget.v2

Kernel: `renewalBudget(policy, receiptCredits)` in
`apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts:353-357`.
Executable span sha256 `60c1606571837014ab0aa48f51e9108457b8889d7e8887531060a481995ecff6`.

Frozen BEFORE proof execution. Annotation overlay:
`tools/formal-verification/verification/vtk02.renewal-budget.annotated-source.ts`.

Supersedes `vtk01.renewal-budget.v1` (all lower bounds, no upper bound).
v1 was satisfied by a mutant that allocated 1,000,000 extra renewals; v2 is not.

| ID | Clause | Category | Proved directly on the selected function |
|---|---|---|---|
| RB02 | `\result >= 0` | Safety: never negative | yes |
| RB01 | `\result == max(0,grace) + max(0,recovery) * (1 + max(0,credits))` | Exact budget formula | yes |
| RB03 | `credits <= 0 ==> \result == max(0,grace) + max(0,recovery)` | Exact base budget | yes |
| RB06 | `recovery == 0 ==> \result == max(0,grace)` | Zero-recovery independence | yes |

## Derived (NOT direct clauses)

RB04 (monotonicity in credits) and RB05 (marginal increase `positive(r)`) are
mathematical CONSEQUENCES of RB01, not independent invariants proved on their
own. They are reported as derived, never as separately established.

RB05 check: `B(c+1) - B(c) = max(0,r) * ((1 + (c+1)) - (1 + c)) = max(0,r)`.

## Preconditions

NONE. Verified: 0 `//@ requires` clauses; the gate rejects any injected
precondition as `CONTRACT_INTEGRITY_REJECTED`.

## Discriminator

Applied to the over-allocation mutant `ordinaryBudget + (credits > 0 ? 1000000 : 0)`:

- v1: `1 verified, 0 errors` — VERIFIED DESPITE OVER-ALLOCATION.
- v2: `0 verified, 1 error` at the RB01 clause — FORMAL_VERIFICATION_REJECTED.
