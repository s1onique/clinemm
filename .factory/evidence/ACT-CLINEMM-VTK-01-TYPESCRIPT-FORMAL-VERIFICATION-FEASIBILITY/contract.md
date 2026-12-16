# VTK-01 frozen contract - vtk01.renewal-budget.v1

Kernel: `renewalBudget(policy, receiptCredits)` in
`apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts` lines 353-357.

Frozen BEFORE any proof attempt; never edited afterwards. Each clause is an
INDEPENDENT characterisation of the budget, not a restatement of the
implementation expression.

| Id | Clause | Category |
|---|---|---|
| P1 | `\result >= 0` | Safety: a budget is never negative |
| P2 | `\result >= max(0, graceRenewalsWithoutProgress)` | Safety: the grace floor survives |
| P3 | `\result >= max(0, grace) + max(0, recovery)` | Progress: the base budget is never lost |
| P4 | `receiptCredits <= 0 ==> \result == max(0, grace) + max(0, recovery)` | Conservation: no credit, no enlargement |
| P5 | `receiptCredits >= 1 ==> \result >= max(0, grace) + 2*max(0, recovery)` | Progress: a recorded credit enlarges the budget |

Preconditions: NONE. Contract sha256 `6b6c65bb7a71e850a237f5a87698a700ddf9c41bf54bf9163864945d07821dc2`.
