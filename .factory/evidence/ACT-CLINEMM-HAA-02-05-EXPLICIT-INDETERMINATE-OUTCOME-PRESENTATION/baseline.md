# ACT-CLINEMM-HAA-02-05 — Baseline (W1, executed RED)

## Executed gap witness at the actual consumer (NOT a translator mock)

- Fixture: production projection row shape for an unmatched persisted command occurrence
  (`say:"command"`, `text:"echo delta"`, `partial:false`, `commandCompleted:true`) rendered through the REAL
  `ChatRowContent` + REAL `CommandOutputRow` in the incumbent webview Vitest/jsdom harness.
- Command (working directory `apps/vscode/webview-ui`, baseline source `ENTRY_HEAD 5dbde20d` restored into
  `ChatRow.tsx` / `CommandOutputRow.tsx` for the measurement, then restored back to the committed subject):
  `bun x vitest run src/components/chat/__tests__/act-clinemm-haa-02-05.missing-historical-result-row.test.tsx --reporter=verbose`
- Exit: 1. `Tests  2 failed | 5 passed (7)`.
- Receipt: `raw/05-baseline-red-webview-at-entry-head.txt`

### Observed baseline output (exact DOM text)
- Gap witness (T2, unmatched occurrence): `"Cline wants to execute this command:Completed```shell\necho delta\n```"`
  - the row's ONLY status text was **"Completed"** — a terminal outcome claim the transcript never recorded;
  - there was NO missing-result / unknown-outcome distinction anywhere in the row;
  - no output section was rendered (correct: nothing invented).
- Positive control (T1, matched occurrence, same status/representation): rendered `ALPHA-OBSERVED` and `"Completed"`
  — ordinary result preserved.
- T7 (two rows, one known and one absent): zero "No recorded result" occurrences (expected 1).
- T3 / T4 / T5 / T8 passed at baseline (empty result, reported error, pending streaming row, and no new action
  affordance / unchanged command text).

## RED classification (honest)
This RED demonstrates the **absence of the newly intended presentation capability** at the selected consumer.
It is NOT an assertion that the baseline renderer declared a successful external effect — the row claimed
"Completed" for the command lifecycle while the operator could not tell whether a result had been recorded at all.

## Source-only baseline facts (not executed here)
- `filterVisibleMessages` (`messageUtils.ts:123-130`) removes the empty `completion_result` ask row from rendered
  rows: source-read only in this ACT.
- `BUTTON_CONFIGS.completion_result` → "Start New Task" (`buttonConfig.ts:164-172`): source-read only in this ACT.
- The `completion_result` ask row emission (`message-translator.ts:4043-4050`) is executed at the projection seam
  (T8 host witness) but its webview control consumer was not executed here.

## Baseline projection evidence (composed, parent)
- HAA-02-02 R3/R4 (`FINAL_HEAD` re-run at the committed subject, 9 passed) had already established that an unmatched
  persisted occurrence projects `command:<command text>` only, with no `Output:` section and no error row, and that
  the marker `resultNotRecorded` did not exist. This ACT re-ran that suite on the committed subject
  (`raw/02-parent-haa0202-witness.json`, `observedPassed=9`, `FRESH_AFTER_REBUILD`) as the conservation control.
