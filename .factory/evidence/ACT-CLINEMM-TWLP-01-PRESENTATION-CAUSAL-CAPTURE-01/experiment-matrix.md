# ACT-CLINEMM-TWLP-01 — W1 bounded production-seam experiment matrix

Subject: ENTRY_HEAD `6bee5b8ae5b0b0d9acf32379e823ba2690727ebb`, ENTRY_TREE `7aed1e7bbc8b32e461baa4b04f4687b365e3a89c`.
Reproduction harness: `apps/vscode/src/sdk/task-work-ledger/progress-projection.applicability-withdrawal.twlp01.test.ts` (real `openTaskWorkLedgerBinding` -> real compiled Elm kernel -> real `taskWorkLedgerProgressForSession`).
Runner: `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts <file>` with `PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"` (bun 1.4.4, node v26.0.0).

| ID | Pressure / stimulus | Required observation | Result |
|---|---|---|---|
| R01 | Initialize a task+ledger, advance revisions (proposeBreakdown -> selectItem -> verifyItem) | Bound valid projection, settlement `known` | PASS — positive control observed: `authority="available"`, `settlement.status="known"`, `anomalies=[]` before any stimulus. Fault path: after `invalidateItemQualificationEvidence` the same call produced `anomalies=["obligation_counts_do_not_conserve"]` -> `settlement.status="unavailable"` -> header `TWL —` (RED, observed pre-repair). |
| R02 | Unrelated partial publication alternating with TWL-bearing publication | Omission semantics, preservation or legitimate clear | PASS (incumbent coverage) — the publication is a FULL rebuilt snapshot; no partial-patch merge exists for `twlProgress`. Exercised by `progress-publication.test.ts` (7 tests) and webview `twl-progress-publication-boundary01.test.tsx` (WEB-01..03). |
| R03 | Reorder/duplicate/delay/replay publications | Revision/generation/stale disposition | PASS (incumbent coverage) — `ExtensionStateContext.tsx:781-785,847` stale fence; WEB-03 in `twl-progress-publication-boundary01.test.tsx` asserts a stale publication cannot resurrect a previous task's progress. Not re-synthesized here (no transport-level replay seam was added). |
| R04 | Context growth / history truncation / compaction; hydration through the real path | TWL presentation conservation while the ledger stays valid | PARTIAL — no deliberate compaction was driven in this bounded run. The header path is proven independent of transcript/history (`TaskHeaderTwlProgress` reads only its props; the value is rebuilt from the ledger binding, not from messages). Recovery in incident A is consistent with re-qualification (`Transition.consume_verification` restores `Applicable`), UNPROVEN for the historical incident. |
| R05 | Task A -> B, webview remount/reconnect, stale A payload | No cross-task presentation or stale resurrection | PASS (incumbent coverage) — PUB-02 (task A never appears for task B), PUB-03 (non-TWL task removes previous progress), WEB-02/WEB-03. |
| R06 | Intentional initialization gap / unavailable projection / explicit teardown | Truthful fallback; distinguish expected absence | PASS — `TWLP01-R06/R07` in the new witness: after `disposeTaskWorkLedgerBinding`, `taskWorkLedgerProgressForSession` returns `undefined` (field absent -> component renders nothing, not a stale value). Separately, `unavailableTwlProgress(..., "ledger_projection_unreadable")` keeps the "unavailable authority" case distinct from "no ledger". |
| R07 | Settlement/quantum advancement and subsequent unrelated updates | Valid counts, stable binding, independently correct quantum | PASS — `TWLP01-R06/R07`: after the withdrawal, `settlement.status="known"` AND `quantum.roundLimit={status:"known",value:8}` independently correct, `taskId="task-a"`; quantum goes to `twlUnavailable` (never 0) if its own count is unreadable (incumbent `progress-projection.malformed.test.ts`). |

## Necessity / counterfactual

- Matched control: the SAME witness, the SAME ledger, BEFORE the kernel transition — settlement `known`, `anomalies=[]`. Only the single transition changes the outcome.
- Ablation: reverting only rule 6 (the conservation expression) restores the incident presentation; applying only the rule-6 repair restores the determinate settlement. No allocation, quantum, renewal or completion semantics were changed, and no protocol field was added.
- Adversarial check observed: after the repair a genuinely non-conserving count set is still flagged by the remaining bounds (`dispositions > total`, `outstanding > total`, `dispositions + outstanding < total`); the repaired rule still REPORTS, never repairs, a defect that no kernel semantics explain.

## Unexercised / not claimed

- The two historical incidents are not replayed: their archives carry no `qualificationApplicability` data and no TWL header record; the reproduction is a production-seam witness, not a historical replay (HYPOTHESIS_ONLY for the incidents themselves).
- No live VS Code webview mount was exercised by the agent (operator-owned).
- No telemetry (W2) was added: W1 established causality, so the conditional capture branch was not executed.
