# C5-R4 W1 — native connected-corpus coverage correction (RED → GREEN)

ACT: ACT-CLINEMM-TWL-TL01-C5-R4-NATIVE-WITNESS-COVERAGE-AND-CURRENT-SEAL-01
Mode: QUALIFICATION_ONLY · PRODUCTION_DELTA=NONE

## 1. W1a — the RED: the predecessor candidate bound NEITHER receiving witness

Frozen from the real retained predecessor artifacts (unmodified, read-only):

| Fact | Observed |
| --- | --- |
| Predecessor receipt | `.factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01/c5r3-fresh-3/campaign-receipt.json` |
| Predecessor corpus | `.../c5r3-fresh-3/phases/CONNECTED_TESTS/corpus.json` |
| Observed corpus | **19 files / 106 tests**, `numPassedTests=106`, all files `passed` |
| Witness sources in the 25-entry input closure | **absent** |
| Witness sources in `CORPUS_TEST_RELS` (19 files) | **absent** |

Frozen roster (executed from the real JSON report, exact per-file counts match the ACT table):

```
7  execution-stagnation-settlement-composition01.essc01.production-seam.test.ts
14 execution-stagnation-terminal-settlement01.ests01.test.ts
2  task-work-ledger.completion-hold-dead-end01.test.ts
5  task-work-ledger.completion-hold-dead-end03.consumption.test.ts
3  task-work-ledger.completion-hold-dead-end04.blockers.test.ts
3  task-work-ledger.executable-qualification-recovery-liveness01.eqi03c1.test.ts
5  task-work-ledger.executable-qualification-runtime-composition01.eqi03.test.ts
2  task-work-ledger.executable-qualification-same-invocation01.eqi03c1.w2.test.ts
2  task-work-ledger.local-qualification-connected-recovery01.lqra01.w2.test.ts
3  task-work-ledger.local-qualification-selection01.lqra01.w4.test.ts
5  task-work-ledger.normal-session-provisioning.dev04.w1w3.test.ts
12 task-work-ledger.qualification-authority-separation01.qas01.test.ts
7  task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts
2  task-work-ledger.tl01-correspondence.producer.test.ts
6  task-work-ledger.tl01-qualification-admission-liveness01.test.ts
13 task-work-ledger.tl01c1.fresh-admission-route.test.ts
5  task-work-ledger.truthful-qualification-termination01.eqi02c1.test.ts
3  task-work-ledger.truthful-qualification-termination02.runtime-consumer.eqi02c1.test.ts
7  task-work-ledger.twl-tac01-c4.durable-restore.c4.test.ts
--------------------------------------------------------------- 106 (19 files)
```

Retained at `c5r4-predecessor-roster-19-106.json` (106 distinct `file :: fullName` keys).

### 1.1 Added mandatory receiving witnesses — real execution, not declaration counting

Real run (bun 1.4.4, `vitest run --reporter=json`), exit 0:

```
14 apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts
11 apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-receiving-authority.test.ts
25 passed / 0 failed / 0 pending / 0 todo
```

Combined frozen roster: **21 files / 131 tests / 131 distinct keys**, `106 + 14 + 11 = 131`.
Raw witness JSON retained at `c5r4-witness.json`; corrected roster at
`c5r4-corrected-roster-21-131.json`.

## 2. W1b — binding in the native qualification infrastructure

| Change | File |
| --- | --- |
| Both witness sources added to the native input closure (25 → 28 entries) | `tools/formal-verification/verification/twl-tl01.composed.campaign.ts` |
| Both witnesses added to `CORPUS_TEST_RELS` (19 → 21 files) | same |
| Frozen corpus roster added to the input closure (role `frozen-corpus-roster`) | same |
| New frozen roster artifact | `tools/formal-verification/verification/twl-tl01.corpus-roster.json` |
| Native consumer enforces the frozen coverage contract | `tools/formal-verification/status/twl-tl01.composed.receipt.ts` (`validateFrozenCorpus`) |
| Native consumer controls | `tools/formal-verification/status/twl-tl01.corpus-coverage.test.ts` |

The native consumer's CONNECTED_TESTS arm now validates the observed corpus against the
roster blob read from the EXECUTION COMMIT (independent provenance, never candidate
evidence): exact file set, exact per-file full-test identity multiset, every case `passed`,
`success === true`, zero failed/pending/todo, declared totals consistent with the actual
records, and both mandatory witnesses present with their exact case counts.

## 3. W1c — mandatory negative controls (native consumer)

`bun test status/twl-tl01.corpus-coverage.test.ts` → **11 pass / 0 fail** (36 expect calls).
Accepted: the valid 21/131 baseline. Rejected at the intended semantic boundary:

- the old 19/106 candidate (the REAL retained C5-R3 corpus.json) — `FILE_COUNT`,
  `TEST_COUNT`, `FILE_MISSING`, `WITNESS_MISSING` (both witnesses named);
- omission of one witness execution while its source hash is retained;
- count-only padding (declared 131 over 19 executed files);
- duplicated full-test identity; wrong full-test identity; foreign result file substitution;
- failed / pending / skipped case and a non-successful run;
- non-resolving, swapped or witness-free frozen roster;
- absent or malformed corpus artifact.

## 4. Regression runs

- `status/ctx01c2.composed.receipt.test.ts`, `status/ctx01c2.composed.receipt.c4.test.ts`,
  `status/canonical-v2-acceptance.test.ts` → 34 pass, 1 fail.
  The single failure is `CTX01-C4 QD01 R01` (ENOENT on a historical CTX-01-C2 evidence path)
  — a pre-existing, unrelated evidence-path absence in another family, not caused by this
  change and out of this ACT's scope (no unrelated-track repair).
- `status/twl-tl01.corpus-coverage.test.ts` → 11 pass / 0 fail.
