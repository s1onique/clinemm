# DEV-01 — Committed source identity

ACT: `ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01` (DEV-01, provisional)
Terminal disposition: **`VERIFICATION_MISSING_SEAM_ISOLATED`**

## Entry identity (what the reconnaissance observed)

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `4a349f02b47758d9d37ced143ff666e461571442` |
| ENTRY_TREE | `1d4a7a4665e71c6222a430487c95275185285c8c` |
| Branch | `main` |
| Entry working tree | clean (`git status --porcelain` = 0 entries) |
| Protected stash | `stash@{0} On main: SEP01-baseline-vscode` — preserved, untouched |

## Evidence commit (this ACT's only delta)

| Fact | Value |
| --- | --- |
| EVIDENCE_COMMIT | `afe3820d57b9eb11b1ca2571140151ce9e56bdd3` |
| EVIDENCE_TREE | `3887e8c0b9b9b2b7d759c26b380c7a02ee43e5cc` |
| Subject | `evidence(dev-01): record the deterministic execution verification reconnaissance, capability inventory and terminal disposition` |
| Delta | `.factory/evidence/ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01/` only (4 documents + 3 terminal receipts) |
| Production source changed | **NONE** |
| Post-commit working tree | clean |
| Secret scan (pre-commit gitleaks) | no leaks found |

## Verification binding

The executed witnesses (9 files / 63 tests) ran against the ENTRY working tree,
which was clean and identical in source content to ENTRY_HEAD. No production
source exists in this ACT's delta, so there is no "tested but uncommitted source"
gap: the only committed content is the evidence that records the result.

| Run | Result |
| --- | --- |
| R1 executable-qualification {trust-boundary, consumer, producer, runtime-composition} | 4 files / 17 tests passed, exit 0 |
| R2 executable-qualification adversarial02 | 1 file / 3 tests passed, exit 0 |
| R3 qas01 + lqs01 + lqai01.w4 + lqs01c1 | 4 files / 43 tests passed, exit 0 |
| **Total** | **9 files / 63 tests, 0 failures** |

## Gates

| Gate | Result |
| --- | --- |
| `leamas ledger validate` | **PASSED** |
| `ledger-render-board.sh --check` | **OK — no drift** |
| Canonical ledger items created | **none** (DEV-01/DEV-02 and the epic are provisional identifiers) |
| VSIX build / install / GUI launch | **not performed** — operator-only |
