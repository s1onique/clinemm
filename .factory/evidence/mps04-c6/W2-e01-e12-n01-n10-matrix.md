# MPS-04-C6 W2 — E01–E12 connected matrix and N01–N10 rejection campaign

Subject (sealed source): HEAD `30e74c897fb10ab07bb46ac26eb106ce95db61f2`,
TREE `11ec208a9766d543205042f8d8698a15894f8c6c`.
Machine-readable receipts: `admission-gate-receipt.json` (this directory).
All witnesses are **SYNTHETIC_REAL** — a scripted model/adapter driving the real
production seams (real SDK dispatcher, real host coordinator/cut, real webview
receiving). Not LIVE. No effectiveness/adherence claim.

## 1. Executed cohorts on the sealed subject

| Cohort | Command | Requested -> run | Result | Receipt |
| --- | --- | --- | --- | --- |
| Extension MPS04 cohort | `bun run --cwd apps/vscode test:vitest <14 mps04 files>` | 14 files -> 14 | **56 tests PASS** | session run on sealed subject |
| Extension terminal-telemetry cohort | `bun run --cwd apps/vscode test:vitest terminal-telemetry` | 11 files -> 11 | **91 tests PASS** | session run on sealed subject |
| SDK-core MPS cohort (MPS01, MPS02, MPS02-C1, MPS02-C2, MPS03, MPS04) | `bun run --cwd sdk/packages/core test:unit mps` | 12 files -> 12 | **95 tests PASS** | `cmd_my7652o5ad6dh13d` |
| SDK-core skill-exposure cohort | `bun run --cwd sdk/packages/core test:unit skill-exposure` | 2 files -> 2 | **27 tests PASS** | `cmd_my765o0sd0d48xhc` |
| Webview render/copy | `vitest run CompletionOutputRow.test.tsx terminalReportFraming.test.ts` | 2 files -> 2 | **69 tests PASS** | `cmd_my7668tjvgzp0fy9` |
| Correspondence + negative controls (E12) | `bun mps04c6.admission-gate.ts` | 34 roster cases, 26 controls | **34/34 compared, 0 mismatches; 26/26 rejected at intended predicate** | `admission-gate-receipt.json` |

No file was omitted by a wrong Vitest root: the extension cohort is rooted at
`apps/vscode`, the SDK cohort at `sdk/packages/core`, the webview cohort at
`apps/vscode/webview-ui`.

## 2. E01–E12 mapping (each E-ID -> executed cases on this subject)

Paths below are relative to `sdk/packages/core/src/extensions/` (SDK rows) or
`apps/vscode/src/` (extension rows).

| E-ID | Executed test file(s) / cases | Boundary evidence |
| --- | --- | --- |
| E01 | `tools/__tests__/mps04c3-i4b-catalogue-not-exposure.test.ts` (2); `config/__tests__/skill-exposure-telemetry.test.ts` (19); `sdk/mps04c3-i4c-coverage-authority.test.ts`; `sdk/__tests__/mps04c5-i2-structured-coverage.test.ts`; `sdk/__tests__/mps04c6-w1-r01-conserved-partial-observations.test.ts` (P03/P05) | effective discovery metadata only; known-empty vs unobserved direct zero; global unknown without positive support |
| E02 | `config/__tests__/mps04c3-i1-composed-observer.test.ts` (3); `config/__tests__/mps04c3-i2-submission-witness.test.ts` (3); `config/__tests__/skill-exposure-executor-seam.test.ts` (8); `tools/__tests__/mps04c3-i4c-hub-extension-observer.test.ts` (5); `tools/__tests__/mps04c3-i4j-hub-route-observation.test.ts` (4); `tools/__tests__/mps02c2-hub-identity-conservation.test.ts` (7); `tools/__tests__/mps02c1-identity-hub-disclosure-and-catalogue.test.ts` (12); `tools/__tests__/mps02-skill-invocation-mode-and-discovery.test.ts` (19); `tools/__tests__/mps02c2.receiver-observations.produce.test.ts` (1) | real tool call, delivered material, actual submitted adapter request, canonical version + occurrence identity; independent hub-route regression |
| E03 | `sdk/mps04c3-i4b-slash-routes.test.ts`; `sdk/__tests__/mps04c5-w2-e03-expansion-occurrence.test.ts`; `sdk/__tests__/mps04c5-i1-false-complete-coverage.test.ts`; `sdk/__tests__/mps04c6-w1-...` (P01/P02/P06); `skill-exposure-telemetry.test.ts` | trusted user-only expansion with stable occurrence; submitted exposure explicitly UNAVAILABLE (`NO_USER_MESSAGE_HANDOFF_PROVENANCE`); pass-through not double counted |
| E04 | `skill-exposure-telemetry.test.ts`; `skill-exposure-executor-seam.test.ts`; `mps04c3-i1-composed-observer.test.ts`; `sdk/__tests__/mps04c3-i4e-cancel-receiving.test.ts`; `sdk/__tests__/mps04c3-i4f-failed-terminal-receiving.test.ts` | typed refused/ambiguous/disabled/missing/running/failure/timeout/cancel/pending; denial is not load; absent/off/throwing observer conserved |
| E05 | `skill-exposure-telemetry.test.ts`; `mps04c3-i2-submission-witness.test.ts`; `mps04c5-w2-e03-expansion-occurrence.test.ts` | loaded-but-omitted/compacted/rewritten/equal-length change/prepared-but-not-submitted/unrelated text; construction never counted as handoff |
| E06 | `skill-exposure-telemetry.test.ts`; `config/__tests__/mps04c5-w2-e11-bounded-work.test.ts` (2); `sdk/__tests__/mps04c5-i2-structured-coverage.test.ts`; `sdk/__tests__/mps04c6-w1-...` (P04) | true request union, duplicate attempt/load/request dedupe, mixed-route coverage, no false global total, no inflated lower bound |
| E07 | `sdk/__tests__/mps04c3-i3a-terminal-cut.test.ts`; `sdk/__tests__/mps04c3-i3c-connected-publication.test.ts`; `sdk/mps04c3-i4c-coverage-authority.test.ts`; `skill-exposure-telemetry.test.ts`; `sdk/__tests__/mps04c6-w1-...` (P04 late/retired scope) | concurrent scopes/generations, retirement/eviction/recreation, stale/late callbacks, immutable cut/restore |
| E08 | `sdk/__tests__/mps04c6-w1-r01-conserved-partial-observations.test.ts` (P01–P06); `sdk/__tests__/mps04c5-i1-false-complete-coverage.test.ts`; `sdk/__tests__/mps04c5-i2-structured-coverage.test.ts`; `sdk/__tests__/mps04c4-i1-structured-report.test.ts`; `sdk/__tests__/mps04c3-i4c-complete-window.test.ts`; `sdk/mps04c3-i4c-coverage-authority.test.ts`; correspondence rows P01–P06 | metric coverage exact/unknown/lower-bound/disabled; full digest/identity survives unrelated loss; loss with empty and nonempty `toolResults`; exact zero only where positively observed |
| E09 | `sdk/__tests__/mps04c3-i3c-connected-publication.test.ts`; `sdk/__tests__/mps04c3-i4e-cancel-receiving.test.ts`; `sdk/__tests__/mps04c3-i4f-failed-terminal-receiving.test.ts`; `sdk/__tests__/mps04c5-w2-e09-restored-report.test.ts`; webview `CompletionOutputRow.test.tsx` (29) + `terminalReportFraming.test.ts` (40) | real ChatRow/CompletionOutputRow receiving; TWL on/off; failed/cancelled; persisted/restored structured receipt; display+copy once; same row identity/authority/text/outcome |
| E10 | `sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts` (5 tests, incl. the new N10 blocked/never-settling observer case) | paired incumbent-vs-observer healthy/off/absent/malformed/throwing/overflow/late/never-settling; authority/denial, ledger revision/transitions, outcome, row identity/cardinality, provider/tool bytes/counts and terminal progress conserved; the unresolved observer is never settled |
| E11 | `skill-exposure-telemetry.test.ts`; `mps04c5-w2-e11-bounded-work.test.ts` | measured bounded capture/cut work; oversize input/list/temp-set/hash/key; aggregate/dedupe saturation; bounded output/retention; no external I/O or observer await |
| E12 | `mps04c6.admission-gate.ts` controls N01–N10 (`admission-gate-receipt.json`, 26 control entries) + `mps04c3.correspondence.ts` structural negative controls | fail-closed admission: process failure, audit, subject/digest/tool identity, roster grammar/multiplicity, disconnected producer/handoff/receiver, dropped loss flag, non-interference witness |

## 3. N01–N10 rejection campaign (executed inside the admission gate)

Every entry below is from `admission-gate-receipt.json` (`controls[]`, each with
`rejectedAtIntended: true`; `baseline.admitted=true`, `conditions=[]`;
`pass=true`). Total control entries: **26**.

| N | Control id(s) | Injected fault | Rejection predicate actually fired |
| --- | --- | --- | --- |
| N01 | N01 | oracle exit 3 with valid-looking rows | `oracle-exit-nonzero` |
| N02 | N02 | producer exit 3 with valid-looking output | `producer-exit-nonzero` |
| N03 | N03 | audit exit 1 | `audit-exit-nonzero` |
| N04 | N04a, N04b | audit findings unparseable (-1); findings 2 on exit 0 | `audit-findings-missing`; `audit-findings-nonzero` |
| N05 | N05a, N05b | valid rows with wrong/stale subject HEAD; wrong/stale TREE | `subject-head-mismatch`; `subject-tree-mismatch` |
| N06 | N06a–N06e | wrong model / harness / translated-artifact digest; wrong Dafny version; wrong version/source/material digest in a produced row | `model-digest-mismatch`; `harness-digest-mismatch`; `oracle-artifact-digest-mismatch`; `dafny-version-mismatch`; `comparator-mismatch` |
| N07 | N07a–N07f | NC1 corrupted value (C06); NC2 missing key (C07); NC3 extra key (C99); NC4 duplicate key; NC5 malformed row (C05); NC7 empty output | `comparator-mismatch`; `roster-rows-invalid` + `comparator-roster-count-mismatch`. NC7 is classified as **empty output**, not credited as stale-subject rejection |
| N08 | N08a, N08b, N08c | disconnected producer; disconnected handoff; disconnected receiver/cut | `boundary-producer-missing`; `boundary-handoff-missing`; `boundary-receiver-missing` |
| N09 | N09a, N09b | loss flag dropped on V04 (claims OBSERVED_COMPLETE); surviving metric dropped on V01 (claims empty row set) | `comparator-mismatch` from the real conservation witness, not a string mutation |
| N10 | N10a, N10b, N10c | non-interference witness exit 1 with green counts; witness not executed (0 passed); observer made a completion dependency | `noninterference-witness-exit-nonzero`; `noninterference-witness-not-executed`; `noninterference-witness-failed` |

The positive baseline of the same gate run: verify 66/0, audit 0 findings,
oracle 34 rows, producer exit 0, comparator 34/0, boundary 433/433/433,
non-interference witness exit 0 with 5 passed / 0 failed, baseline admitted
with zero conditions.



