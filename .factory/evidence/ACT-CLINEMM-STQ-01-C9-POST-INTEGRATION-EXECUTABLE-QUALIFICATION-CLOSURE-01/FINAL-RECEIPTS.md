# ACT-CLINEMM-STQ-01-C9 — FINAL RECEIPTS AND DISPOSITION

ACT: `ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01`
Track: TWL completion control / STQ-01. Predecessor: STQ-01-C8, D2.
`PRODUCTION_DELTA = NONE`, `FORMAL_MODEL_DELTA = NONE`. Edit class: evidence-only.
No VSIX, no installation, no live dogfood, no push.

## 1. Subject identity (observed)

| Role | Commit | Tree |
| --- | --- | --- |
| ENTRY (actual clean integrated `main` = `origin/main`) | `14fbc4322a978728d0e4cc2e497871bbaf327371` | `9461f7a8f42c6729db7e8765687aa8b1cdb62e24` |
| QUALIFYING | `14fbc4322a978728d0e4cc2e497871bbaf327371` | `9461f7a8f42c6729db7e8765687aa8b1cdb62e24` |
| Seal commit (W1–W4 evidence, six rows, two comparator receipts) | `471a783879de518ab6b90b57cd25b9341b8fb92f` | `c9bf3e0aabc97b6c98bc3b2cf6e5e78697e3d4a7` |
| FINAL evidence-only chain (adds this receipts document) | `b556cb54e18dfd15ee245187140b2056732edd1c` | `275eab8c34b17cc3925d384a9794aa117cbc5194` |
| ACT-preparation observation (C8 seal, confirmed ancestor) | `272d80e648ad7bb439db9c396a6397ad17612135` | `0c16aad57ab2c073227c3ea217374643bde8b992` |

The FINAL chain is evidence-only: `git diff --name-only
14fbc4322a978728d0e4cc2e497871bbaf327371 471a783879de518ab6b90b57cd25b9341b8fb92f`
is exactly the 12 new files under
`.factory/evidence/ACT-CLINEMM-STQ-01-C9-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-CLOSURE-01/`,
and the only file added by `b556cb54e18dfd15ee245187140b2056732edd1c` is this
`FINAL-RECEIPTS.md`. Every qualifying input (models, harnesses, comparators,
oracle row files, witnesses, config, production and authority sources) is byte
conserved. Re-verification on the sealed HEAD is recorded in §4.

Custody: root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
origin `git@github.com:s1onique/clinemm.git`, branch `main`, clean tree before and
after the seal, no active Git operation, protected stash
`stash@{0} SEP01-baseline-vscode` untouched, four pre-existing prunable detached
worktrees under `/private/tmp` untouched.

Integrated C7/C8 conservation: the three commits between the C8 seal and ENTRY
(`7ed3a8b7f`, `1bd71f746` — ACT-CLINEMM-MPS-05-C1-C4 W1; `14fbc4322` —
ACT-CLINEMM-RCT-01-C2-C1-C1) touch 8 paths, none of which is an STQ-01 model,
oracle harness, comparator, C7/C8 witness or STQ production seam. C7 and C8
artifacts are present; the redundant `RowRun.primedKind?: string | undefined`
correction exists exactly once. No unexplained STQ production/model drift.
Historical rebase trigger remains **INFERRED** (not re-executed; the ACT forbade
redoing the rebase).

## 2. Fresh formal evidence (native toolchain, Dafny 4.11.0)

| Check | Observed |
| --- | --- |
| `dafny verify` per model | C1 **24**, C3 **12**, C5 E3.1 **22**, C5 C4 epilogue **20** — all `0 errors`, exit 0 |
| `dafny audit` separately per file | `0 findings` for each of the four models |
| `stq01c1.semantic-mutants.dfy` | **8 verified, 0 errors** (exit 0) |
| `stq01c3.semantic-mutants.dfy` | **0 verified, 10 errors** (exit 4) — all ten are `a postcondition could not be proved` (semantic counterexamples; no syntax/dependency/timeout error) |
| C5 inline rejection lemmas | re-proved inside the 22 / 20 verified declaration counts |

## 3. Fresh oracle streams and binding hashes

| Stream | Rows / distinct keys | Fresh row SHA-256 | Consumed historical file |
| --- | --- | --- | --- |
| C1 | 54 / 54 (partition 27/25/1/1) | `76ffe98770b53bd4e0d68b862c6b90cee2b68775698a93fcd88c534d9822ee5f` | C6 w3 (byte-identical) |
| C3 | 54 / 54 (18 release rows) | `8a38fb97b4ff912645be938e58407c85acd4aed8b4bfca2a9ee96c67ab17bd42` | C6 w3 (byte-identical) |
| E3.1 original | 512 / 512 (6/344/128/4/30) | `4d1e7c8eaf51bb4c4b9fe54291b7f250b9bf8dcb15fae29094f61e2c9d3eb092` | C6 w3 (byte-identical) |
| E3.1 C7 realized | 512 / 512 | `1426f110d3d7db53d4ebf61f2d2ed5e05b29f42529636043b1ea1a23bf68c366` | C7 w1 (byte-identical) |
| E3.1 C7 composed | 512 / 512 | `7f73e190883f0e9c7ec4f4fa3a72169ee5fbd491534d7ec1465bd1d8cb20d9c9` | C7 w1 (byte-identical) |
| C4 epilogue | 12 / 12 (six effect fields) | `1fee52bd32412f773b58ee28d9037ddcd6dc1b152919a65ba3f703903c2b7f2e` | C5 w3 (byte-identical) |

Comparator receipts bound to the fresh input files:
`stq01c1.correspondence-receipt.c9.json` (`oracleSha256`
`76ffe987…22ee5f`, denominator 54 = expected, mismatches 0, partition
27/25/1/1 on both sides, negative control detected) and
`stq01c3.correspondence-receipt.c9.json` (`oracleSha256` `8a38fb97…17bd42`,
denominator 54, 36 decisions / 18 releases, **21** real production projection
rows compared, mismatches 0, invariants 0, negative control detected).

## 4. Witness and regression results

- **GREEN** — C8 connected: 3 files, **26 passed | 1 skipped** (skipped = env-gated
  `STQ01C3_GATE_ABLATION`). R3 owned pending-result hold → real dispatch/read →
  ordinary authorized release; 12×6 epilogue correspondence (10 light + 2 real
  connected accepted-success arms, `mismatches: []`); DP1–DP4 **10** witnesses.
  Composition `REAL_PRODUCTION_SEAM`, NOT LIVE.
- **GREEN** — STQ-01 parent `…dead-end01.stq01.test.ts`: **7 passed** (incl. G06
  fresh PASS and G06 positive recovery).
- **RED (preserved)** — C7 `w1.1` 1 failed, C7 `w1.3` 2 failed, and the incumbent
  C5 `w3.3` E3.1 correspondence 1 failed, all with the same admission denial
  (`enqueueCompletionContinuationIfHeld` → `request_superseded`; kernel
  `reject_stale_identity/session_mismatch` on the `independent_result_drain`
  branch, which `Policy.elm` cannot produce).
- **Established cause** — the gitignored compiled Elm vendor artifact in this
  workspace (`30dbf762…d48bbb`) is not the C5/C6 qualified kernel
  (`7ad88bd8…ff13`) and is not built from the committed Elm source; the canonical
  rebuild is blocked because **elm 0.19.2 is absent** (only 0.19.1 exists;
  `build-elm.sh` fails closed with `HALT_ELM_TOOLCHAIN_VERSION_MISMATCH`). No
  tracked production source or model drift is implicated.
- **Gates** — repository hygiene **PASS** and canonical extension typecheck
  **exit 0**, observed on the qualifying subject and re-observed on the sealed
  HEAD. Scoped Biome **NOT_APPLICABLE** (evidence-only, proved by scope). Native
  formal registration **NOT_APPLICABLE** (no registered STQ subject; no roster
  entry, waiver or marking created).

## 5. Disposition

**D2 — `STQ01_C9_BOUNDED_QUALIFICATION_OR_EXTERNAL_GATE_RESIDUAL`.**

Named residual (one, external): the compiled E3.1 kernel artifact cannot be
rebuilt to its qualified identity without **Elm 0.19.2**. STQ-owned evidence is
otherwise closed: fresh proofs, audits, mutants, six fresh oracle streams with
bound hashes, C1/C3 fresh-row correspondence, byte-equality binding of every
consumed row file, C8 connected witnesses, parent regression and both gates are
current on the sealed subject.

Smallest reopen condition: make elm 0.19.2 available (e.g.
`ELM_BIN=/abs/path/elm-0.19.2`), run
`bash apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh`, confirm
the vendor SHA-256 returns to
`7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13`, then re-run
`task-work-ledger.c7.w1.1`, `task-work-ledger.c7.w1.3` and
`task-work-ledger.c5.w3.3-correspondence.test.ts` on the sealed subject plus the
named but unexecuted incumbent regressions (C6 R1/R2/R4, C5 W3.5, E3.1 pinned
authority suites, hbclo01 / hbop01 / hbocp01 baseline conservation). No D1 or
"source-qualified" label is claimed. No STQ production or formal-model repair is
proposed under C9, and no successor ACT is created.
