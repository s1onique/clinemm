# W1 — FIVE-ROW SCOREBOARD (AA-05-21-C2, actual observations)

Source domain only. Every value below is an observation produced in THIS ACT
through the ordinary final provider-facing tool registration/dispatch, the real
host authority and the real inspection kernel, on a disposable inert local
repository fixture (`os.tmpdir()`), via
`apps/vscode/src/sdk/aa0521c1.repository-inspection.witness.test.ts` with
`AA0521C2_OUT` set (`w1/observed-rows.txt`, `w1/witness.log`, 14/14 passed).

The predecessor objective is preserved verbatim; the historical denominator is
unchanged at **60** (AA-05-19 frozen ledger verified 29/29 SHA256SUMS OK; no new
occurrence was manufactured).

## Per-key rows

| key | objective | checks | original-shell counterfactual decision (compiled model) | typed invocation (operationId / directory / filter) | governing authorization | admission | executor count | terminal result | material comparison | card publications | raw awaiting writes | distinct committed waits | elapsed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| O01 | Repository custody facts | 6 | `ShellDecision(All, true) = Ask` (incumbent policy, opaque composition) | `inspect_git` / `operationId=O01` | session code-intelligence read authority (initialized) + workspace trust | true (`authorityApplied=true`) | 1 | `complete` | 6/6 checks, 6/6 material | NOT_OBSERVED_IN_THIS_HARNESS | NOT_OBSERVED_IN_THIS_HARNESS | UNKNOWN (no occurrence-identity instrumentation) | NOT_MEASURED per key |
| O02 | DHP evidence directory and bounded artifact discovery | 3 | `ShellDecision(All, true) = Ask` | `list_repository_files` `O02-ev` (.factory/evidence, nameContains DHP, directory) + `O02-acts` (.factory/acts, nameContains DHP, directory) | same read authority | true (`authorityApplied=true` both calls) | 2 | `complete` | 3/3 (2 evidence + 1 act), unrelated excluded | NOT_OBSERVED_IN_THIS_HARNESS | NOT_OBSERVED_IN_THIS_HARNESS | UNKNOWN | NOT_MEASURED per key |
| O03 | DHP-02-C6 evidence inventory | 3 | `ShellDecision(All, true) = Ask` | `list_repository_files` `O03` (.factory/evidence/ACT-INERT-DHP-02-C6-COHORT, file) | same read authority | true | 1 | `complete` | 3/3 (README.md, SHA256SUMS, qualification.json); entryCount==matchedCount | NOT_OBSERVED_IN_THIS_HARNESS | NOT_OBSERVED_IN_THIS_HARNESS | UNKNOWN | NOT_MEASURED per key |
| O04 | DHP-03 and related ACT/evidence directory discovery | 1 | `ShellDecision(All, true) = Ask` | `list_repository_files` `O04` (.factory/evidence, nameContains DHP-03, directory) | same read authority | true | 1 | `complete` | 1/1 (ACT-INERT-DHP-03-05) | NOT_OBSERVED_IN_THIS_HARNESS | NOT_OBSERVED_IN_THIS_HARNESS | UNKNOWN | NOT_MEASURED per key |
| O05 | Runtime-host test-file inventory | 2 | `ShellDecision(All, true) = Ask` | `list_repository_files` `O05` (sdk/packages/core/src/runtime/host, nameContains .test.ts, file) | same read authority | true | 1 | `complete` | 2/2 (.test.ts files); history.ts excluded | NOT_OBSERVED_IN_THIS_HARNESS | NOT_OBSERVED_IN_THIS_HARNESS | UNKNOWN | NOT_MEASURED per key |

**Result: 5/5 objectives, 15/15 material checks** (6+3+3+1+2), each observed on
the real production seam and matched by the compiled oracle with zero residue
(`w1/correspondence-receipt.json`, `CORRESPONDENCE_PASS`).

## Honest limits recorded for this scoreboard

- **Original-shell counterfactual decision** is the compiled model's incumbent
  shell-policy value for an opaque composition under a task-scoped ALL
  (`mw-f3-shell-unchanged` → `all_opaque=Ask`). It is NOT a historical
  reconstruction and NOT a claim that a live shell request was approved.
- **Card publications / raw awaiting writes** were not exercised by this fixture
  harness: the witness calls the registered tools directly and does not traverse
  the approval-card publication or awaiting-write layers. They are recorded
  `NOT_OBSERVED_IN_THIS_HARNESS`, never as zero and never as an improvement.
- **Distinct committed waits** remain `UNKNOWN` — there is no occurrence-identity
  instrumentation in this ACT.
- **Elapsed** is reported only as the whole-suite vitest duration in
  `w1/witness.log`; no per-key elapsed was measured.
- A refusal, guidance, incomplete or unobserved result is NOT completion. The
  five rows above are `complete` because the tool result itself was `complete`
  and the material count equalled the independently declared expectation.
- No UX improvement is inferred (no paired authorized equivalent results).
- Simulated/dispatch evidence is WIRING only, never model selection.
