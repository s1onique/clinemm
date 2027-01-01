# ACT-CLINEMM-ALM-05-C10 — QUALIFICATION MANIFEST (PARTIAL / D2)

Designation: **PARTIAL / D2** — not a D1 seal. Root UNATTESTED.
Evidence root: `.factory/evidence/ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01/`

## Committed work (this ACT)

| Commit | Item | Verification executed |
| --- | --- | --- |
| `3577d2587` | c10-admission (W0) | identity/stash/corpus/anchor readback; W0 probe RED (4 defects) |
| `964dacb22` | c10-acceptance-content (W1a) | 27 pass / 0 fail; ablation 19/8; restore sha `cd37e804…` |
| `acf862e75` | c10-acceptance-native (W1b) | 39 pass / 0 fail; probe now refuses |
| `6fc284ee9` | c10-source-closure (W1c) | 42 pass / 0 fail; dependent 111 pass / 0 fail |

Settled ledger items: `c10-admission`, `c10-acceptance-content`,
`c10-acceptance-native`, `c10-source-closure` (semantic attestation, evidence
cited).

## Mandatory items NOT settled

`c10-observation-runner`, `c10-e-q05`, `c10-r-q06b-c`, `c10-r-q09`,
`c10-r-q12`, `c10-r-q14`, `c10-r-q15`, `c10-replay-conservation`,
`c10-native-toolchain`, `c10-formal-mutants`, `c10-correspondence`,
`c10-native-current`, `c10-seal`, `c10-evidence-account` (this account),
`repository-hygiene`, `extension-typecheck`, `root`.

## Per-cell disposition — 22 keys / 36 required cells (unchanged)

| Cell | Arm | Declared relation | Validated here? |
| --- | --- | --- | --- |
| D: 13 subkeys `Q01, Q02, Q03, Q03b, Q04, Q05, Q05b, Q05c, Q06, Q06b, Q06c, Q14, Q16` | D | `semantic_equality` | NO — no fresh oracle execution (W4/W5) |
| `E:Q05` | E | `capture_insufficient` | NO — W2a witness missing |
| `R:` 21 keys incl. `Q06b`, `Q06c`, `Q09`, `Q12`, `Q14`, `Q15` | R | mixed | NO — W2b–W2f witnesses missing for the six capture-insufficient rows |
| `T:Q17` | T | `structural_applicability` | NO — no fresh conservation run (W1d/W5) |

Declared population: 36 cells = 29 comparable + **7 `capture_insufficient`**
(`E:Q05, R:Q06b, R:Q06c, R:Q09, R:Q12, R:Q14, R:Q15`).
`validatedSemanticCount` = 0, `validatedStructuralCount` = 0,
`captureInsufficientCount` = 7, `missingCount` = 29. No cell is claimed as
validated equality; no receipt exists; no index entry exists; no `CURRENT`.

## Durable evidence members (hashed in SHA256SUMS.partial)

`TERMINAL-REPORT.md`, `MANIFEST.md`, `w0/ADMISSION.md`,
`w0/repro-c9-defects.ts`, `w1/W1A-CONTENT-EXACTNESS.md`,
`w1/W1B-NATIVE-GATE.md`, `w1/W1C-SOURCE-CLOSURE.md`,
`w1/content.c10.repaired.ts`.

Excluded from hashing by design: `SHA256SUMS.partial` itself (self-excluding)
and the untracked generated probe fixtures `w0/probe-witness-root/`,
`w0/probe-witness-root-global/`.
