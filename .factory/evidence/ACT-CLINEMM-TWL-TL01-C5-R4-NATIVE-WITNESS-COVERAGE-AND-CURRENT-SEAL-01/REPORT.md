# C5-R4 terminal report — native witness coverage, acceptance and seal

ACT: `ACT-CLINEMM-TWL-TL01-C5-R4-NATIVE-WITNESS-COVERAGE-AND-CURRENT-SEAL-01`
Subject: `twl-tl01.terminal-liveness-and-qualification-admission`
Scope: `TWL_TL01_COMPOSED_SOURCE_QUALIFICATION`
Mode: QUALIFICATION_ONLY · PRODUCTION_DELTA=NONE · PUSH=NONE · NO_DEDICATED_TESTBED · LIVE_BEHAVIOR_NOT_OBSERVED

Disposition: **D1 — TWL_TL01_C5_R4_NATIVE_WITNESSES_131_CURRENT_AND_SEALED**
(SOURCE_QUALIFIED; NOT_LIVE_QUALIFIED).

## 1. Custody

| Fact | Value |
| --- | --- |
| Repository top-level | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY_HEAD | `7b338d6247c18fc483691e584226c3af9a2c00ef` |
| ENTRY_TREE | `92708daa8712478e52dcf8065cc37748c6412f13` |
| QUALIFYING_HEAD | `b37ced43bf3bf0ec75085c4db889f041f204e349` |
| QUALIFYING_TREE | `f87fe52d7df49bee7621a3bca8a5e19ff18edf71` |
| ENTRY worktree | clean (0 porcelain entries), no git operation markers |
| Protected stashes (untouched) | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (daf01-wip), `7e501263a5a52a1793458e4d273ab29f9622461d` (prior main WIP) |

Effective toolchain (probed, pinned nix shell): dafny 4.11.0, z3 4.16.0, node v22.22.3,
bun 1.4.4 (`SHA256 0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc`).

## 2. Native acceptance and selection

| Fact | Value |
| --- | --- |
| acceptanceId | `ACC-CQ03-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-8a63740ba001` |
| receiptPath | `.factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01/invocation-b37ced43bf3b/campaign-receipt.json` |
| receiptSha256 | `66d2a0125ebd7951f98d8a9de5c7fd46aa3f4534ee825e87a5210fa0f9bc9083` |
| inputFingerprint | `b430e65c6e6a45a14b5b424c010e0267ee4e7d380446f3c59f688787739c4040` |
| acceptanceState | `ACCEPTED` (published by the canonical writer, `acceptanceStage: INDEX_PUBLISHED`) |
| acceptedByAct | `ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION` |
| requiredScopes | MODEL_VERIFY_AUDIT, MUTATION_CAMPAIGN, ORACLE_CORRESPONDENCE, CONNECTED_TESTS, FINAL_COMPOSED_QUALIFICATION |
| Index carrier commit | `e4be92102e1c1223a9b3fe1b57d59a7d99d35fe2` |
| Selection | `ACCEPTED_INDEX_ENTRY` |

Source-input closure: **28** whole-file entries (25 incumbent + the two receiving witness
sources + the frozen corpus roster), recorded before and after with identical hashes.

## 3. Native qualification verdict (accepted receipt)

`verdict COMPOSED_PASS`, `reasons []`, all four phases PASS.

| Gate | Observed |
| --- | --- |
| MODEL_VERIFY_AUDIT | modelVerified 65 / modelErrors 0, harnessVerified 2 / harnessErrors 0, auditFindings 0, dafnyAuditOk true |
| MUTATION_CAMPAIGN | baseline clean, declaredMutants 16, allKilled true, killedRows 16 |
| ORACLE_CORRESPONDENCE | comparedRows 150, mismatchCount 0, controlsRequired 17 / controlsRejected 17, oracleDenominator 288, producerDenominator 150, 7/7 artifacts recorded (incl. `admission-rows.txt`) |
| CONNECTED_TESTS | liveness 6/0, recovery 2/0, corpus exit 0 + receipt, e-roster exit 0 ok true, families 18, subkeys 35, subkeysBound 35 |
| FINAL_COMPOSED_QUALIFICATION | PASS, zero reasons |

## 4. Corrected native corpus coverage (21 files / 131 tests)

Frozen roster (repo-relative path + full test name, 131 distinct keys) is
`tools/formal-verification/verification/twl-tl01.corpus-roster.json`, bound into the input
closure (role `frozen-corpus-roster`) and validated by the native consumer.

| # | Corpus file (under `apps/vscode/src/sdk/__tests__/`) | Tests |
| --- | --- | --- |
| 1 | execution-stagnation-settlement-composition01.essc01.production-seam.test.ts | 7 |
| 2 | execution-stagnation-terminal-settlement01.ests01.test.ts | 14 |
| 3 | task-work-ledger.completion-hold-dead-end01.test.ts | 2 |
| 4 | task-work-ledger.completion-hold-dead-end03.consumption.test.ts | 5 |
| 5 | task-work-ledger.completion-hold-dead-end04.blockers.test.ts | 3 |
| 6 | task-work-ledger.executable-qualification-recovery-liveness01.eqi03c1.test.ts | 3 |
| 7 | task-work-ledger.executable-qualification-runtime-composition01.eqi03.test.ts | 5 |
| 8 | task-work-ledger.executable-qualification-same-invocation01.eqi03c1.w2.test.ts | 2 |
| 9 | task-work-ledger.local-qualification-connected-recovery01.lqra01.w2.test.ts | 2 |
| 10 | task-work-ledger.local-qualification-selection01.lqra01.w4.test.ts | 3 |
| 11 | task-work-ledger.normal-session-provisioning.dev04.w1w3.test.ts | 5 |
| 12 | task-work-ledger.qualification-authority-separation01.qas01.test.ts | 12 |
| 13 | task-work-ledger.stale-terminal-qualification-dead-end01.stq01.test.ts | 7 |
| 14 | task-work-ledger.tl01-correspondence.producer.test.ts | 2 |
| 15 | task-work-ledger.tl01-qualification-admission-liveness01.test.ts | 6 |
| 16 | task-work-ledger.tl01c1.fresh-admission-route.test.ts | 13 |
| 17 | task-work-ledger.truthful-qualification-termination01.eqi02c1.test.ts | 5 |
| 18 | task-work-ledger.truthful-qualification-termination02.runtime-consumer.eqi02c1.test.ts | 3 |
| 19 | task-work-ledger.twl-tac01-c4.durable-restore.c4.test.ts | 7 |
| 20 | task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts **(new mandatory witness)** | 14 |
| 21 | task-work-ledger.tl01c5r2.restore-receiving-authority.test.ts **(new mandatory witness)** | 11 |
| | **Total** | **131** |

Incumbent preservation: 106 cases across files 1–19 are unchanged
(`c5r4-predecessor-roster-19-106.json`); `106 + 14 + 11 = 131`.

Receiving witness identities in the accepted receipt's input closure:
`…restore-dispatch-consumption.test.ts` sha256 `7668b0f4aeb7cf67…`,
`…restore-receiving-authority.test.ts` sha256 `48bdcae8fdabc9e8…`, frozen roster
`twl-tl01.corpus-roster.json` sha256 `310e82c99848f3d8…`. Raw executed result receipt:
`…/invocation-b37ced43bf3b/phases/CONNECTED_TESTS/corpus.json` (21 files, 131 total,
131 passed, 0 failed, 0 pending, 0 todo, `success: true`).

### 4.1 Native rejecting controls (14 pass / 0 fail)

`tools/formal-verification/status/twl-tl01.corpus-coverage.test.ts` proves acceptance of the
valid 21/131 baseline and genuine rejection of: the real old 19/106 candidate; omission of
either witness' source input/hash; omission of a witness execution while its source hash is
retained; count-only padding; stale/swapped or witness-free frozen roster; absent roster hash;
duplicated full-test identity; wrong full-test identity; wrong/substituted file;
skipped/failed/pending case; an inconsistent declared total; absent/malformed corpus artifact;
plus the three TL01 selector-admission controls (admitted only while unindexed, refused when
unselected, refused when an unmeasured diagnostic appears).

## 5. Strict CURRENT with genuine host observation

```
bun tools/formal-verification/status/freshness-status.ts --strict \
  --require twl-tl01.terminal-liveness-and-qualification-admission --observe-host
```

- `EXIT=0`, applicability **CURRENT**, scope `TWL_TL01_COMPOSED_SOURCE_QUALIFICATION`, reasons `[]`
- sourceFreshness **MATCHED / COMPLETE_WHOLE_FILE**, 28 recorded inputs
- selection source `ACCEPTED_INDEX_ENTRY`
- observer `{ dafny: 4.11.0, node: v22.22.3, bun: 1.4.4, probeErrors: [] }` — genuinely executed,
  not `SUPPRESSED_OBSERVER`

## 6. Production-zero delta and seal integrity

`git diff --name-status 7b338d6247c18fc483691e584226c3af9a2c00ef HEAD` → 5 modified, 104 added.
Every non-evidence path is qualification tooling:

```
tools/formal-verification/status/accepted-receipts.index.json
tools/formal-verification/status/selective-requalify.ts
tools/formal-verification/status/twl-tl01.composed.receipt.ts
tools/formal-verification/status/twl-tl01.corpus-coverage.test.ts
tools/formal-verification/verification/twl-tl01.composed.campaign.ts
tools/formal-verification/verification/twl-tl01.corpus-roster.json
tools/formal-verification/verification/twl-tl01.e-subkeys.json
```

No application production path, no compiled Elm authority, no formal model/harness/oracle, and
no receiving witness byte changed. PUSH=NONE.

`manifest.json` lists 39 bound artifacts with size and sha256; `SHA256SUMS` is the
`sha256sum`-compatible projection (self-reference exclusions: `SHA256SUMS`, `manifest.json`,
`REPORT.md`). Independent check: `shasum -a 256 -c …/SHA256SUMS` → 39 OK, 0 FAILED.
