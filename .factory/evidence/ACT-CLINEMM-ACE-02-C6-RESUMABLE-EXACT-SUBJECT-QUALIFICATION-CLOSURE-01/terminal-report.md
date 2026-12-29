# ACT-CLINEMM-ACE-02-C6 — terminal report

**Disposition: D2 — ACE02_C6_BOUNDED_EXECUTABLE_QUALIFICATION_RESIDUAL**

SOURCE_QUALIFICATION=OPEN (see §9). PRODUCTION_DELTA=NONE. CORPUS_DELTA=NONE.
EXISTING_COMMITTED_FORMAL_MODEL_DELTA=NONE.

## 1. Admission and custody

| Fact | Value |
| --- | --- |
| checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| admitted C5 HEAD | `18111a372276e6695e9def4d7f266508008c87e7` |
| admitted C5 tree | `c9f03326fa254d47515d8c5a4e9511132e6e663f` |
| C5 comparator sha256 | `5c539444…0ba357` (unchanged; sole totality / typed-comparison authority) |
| admitted C5 draft harness sha256 | `dea152da…f14a2fd8` (modified under explicit C6 authority) |
| protected stash | `stash@{0}` (`SEP01-baseline-vscode`) preserved |

No reset, checkout, clean, stash manipulation or push was issued.

## 2. Committed increments (this ACT)

| Commit | Content |
| --- | --- |
| `06228c3d` | W1a L2 lemma body correction + `risk_v2_structured_strengthen` provenance |
| `aa1ed4a6` | W1b additive C6 qualifying admission entrypoint, fixture child, controls |
| `097d10d4` / `799c5c71` | W1b empty-roster ablation site and guard-cluster ablation |
| `438b7be6` | W3b C5/C6 semantic mutation campaign (11 mutants) |
| `6f53aa0e` | W2 compiled-oracle runner + declared-schema manifest derivation |
| `7cdc6c36` | W2c harness extension (C2 model untouched) |
| `c3929147` | W4 scoped canonical Biome formatting of the nine C6 sources |
| `9f670d3b` | renewed real-panel verdict, receipts and controls (post-format subject) |
| `f1c5d5e9` | W4 executable-identity ablation-site repair; admission controls renewed |
| `d16945ab` | evidence `SHA256SUMS` + independent readback record |

- QUALIFYING_SOURCE_HEAD = `f1c5d5e9f47b02d02a02547a3681f67e8b9614bf` (subject of the verification record)
- SEAL_EVIDENCE_HEAD = `d16945abe82fabec113b6981246cc4c76f6b3b73`

## 3. R1 — receipt admission (CLOSED)

- RED reproduced on the unchanged C5 comparator in qualifying mode with explicitly invalid
  fixtures (substituted executable/argv, empty source roster, relabeled selfqualification
  fixture): `normalPass=true, admissionErrors=0, expected=6, matched=6, mismatched=0, exit 0`.
- GREEN/controls: `w1/admission/admission-controls.json` — 17 controls,
  `allExpectationsMet=true`; the legitimate fixture exits 0 and every invalid copy is rejected
  with its own intended first admission error.
- Necessity: `allAblationsNecessary=true`. `ablate-executable-identity` and
  `ablate-argv-identity` are single-site necessary; the empty-source-roster rejection is
  doubly guarded and is honestly reported as a guard **cluster**.

## 4. R2 — formal (CLOSED)

- `dafny verify tools/formal-verification/verification/ace02c5.correspondence-harness.dfy`
  → **32 verified, 0 errors, exit 0** (baseline and post-restore).
- `dafny audit` on the same file → **0 findings**.
- Frozen C2 mutants renewed (`w3-c2-mutants-renewal.json`): **13/13 killed**, baseline and
  post-restore 40 verified, `restoreByteIdentical=true`.
- New C5/C6 semantic mutants (`w3-c6-mutants.w2c6.json`): **11/11 killed**,
  `restoreByteIdentical=true`, `originalDigest == postRestoreDigest`
  (`837d3691…6abc5`), included frozen C2 digest `664ead11…1b1e2` unchanged.
- No `assume` / `axiom` / `verify-false` in the harness; C2 model never modified.

## 5. R3 — capture and compiled oracle (CLOSED for the frozen declared schema)

- Manifest derived from the DECLARED schema (`w2/ace02c6.manifest.json`,
  sha256 `4a5b72b4…dc15f`): **113 declared entries / 24 declared keys**.
- Fresh real-seam runtime children: `runtime-core` 14 rows (sha `1bcac44d…`),
  `runtime-receiving` 10 rows (sha `43cf29de…`).
- Compiled oracle: **113 emissions**, rows sha `d04bf932…`.
- Three-way equality (`w2/c6-capture-measurement.json`): declared 113 = runtime 113 =
  oracle 113; missing 0, extra 0, duplicates 0, type mismatches 0, runtime-vs-oracle
  value differences 0.
- Real-panel qualifying verdict (`w2/panel/panel.verdict.json`): `normalPass=true`,
  `admissionErrors=0`, `expected=113`, `matched=113`, `mismatched=0`, `c5Exit=0`.
- Actual-panel intended-cause controls (`w2/panel/ctrl/panel-controls.json`):
  **14/14 rejected by intended cause**, `restoredByteIdentical=true`.

## 6. R4 — regressions, gates and seal

| Gate | Result |
| --- | --- |
| focused incumbent regressions (core) | **37 pass / 0 fail** (112 expects, 5 files) |
| focused incumbent regressions (extension) | **22 pass / 0 fail** (164 expects, 3 files) |
| scoped canonical Biome (9 C6 sources) | **clean** — "Checked 9 files. No fixes applied." |
| host-verified `repository-hygiene` | **PASS** — 30154 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| host-verified `extension-typecheck` | **exit 0** — `tsc --noEmit -p tsconfig.json` in `apps/vscode` |
| seal | `SHA256SUMS` over **222** evidence files (73 tracked, 149 untracked); readback **222/222 verified**; worktree-vs-committed-blob mismatches **0**; independent `shasum -a 256 -c` OK for every entry |

Working tree: no tracked modification; only untracked permitted evidence plus the untracked
`dafny run --target:py` output directory
`tools/formal-verification/verification/ace02c5.correspondence-harness-py/`.

## 7. Honest evidence classification

- `verify` / `audit` receipts are actual tool executions on the committed harness bytes.
- Mutation kills are actual `dafny verify` child failures naming the intended lemma range;
  no survivor and no invalid companion was recorded.
- Admission and panel controls run on **explicitly invalid control fixtures**: intended-cause
  sensitivity evidence, not production correspondence.
- `EFFECTIVENESS=MEASURED_STRICT_REDUCTION` is inherited/reconfirmed only for the existing
  C2/C4 synthetic-real F01 experiment, whose premises are unchanged; no new effectiveness
  campaign was run.
- `LIVE=NOT_OBSERVED`, `MODEL_ADOPTION=NOT_OBSERVED`, `INSTALLED_ARTIFACT=UNBOUND`,
  `OS_STARTS=NOT_OBSERVED`, `WAIT_REDUCTION=NOT_MEASURED`.

## 8. What is NOT claimed

- No production change, no corpus expansion, no dedicated testbed, no architectural or
  ledger redesign, no packaging / VSIX / push / installation / GUI dogfood / successor.
- The 149 untracked evidence files are covered by `SHA256SUMS` as working-tree files only;
  they were not committed because the repository's `gitleaks` pre-commit scanner
  false-positives on `"key":"…"` JSON/JSONL fields. The scanner and its allowlist were not
  modified.

## 9. Residual (precise) — the basis for D2

The declared-schema correspondence is exact and total (113/113 matched, 0 admitted errors).
The residual is the **semantic depth of four required W2b observations**, which the frozen
panel rows do not establish. These are missing observables, not value mismatches: the rows
exist, are typed, and agree with the compiled oracle.

1. **N06 / Q3 — no refusal observed.** `N06_foreign_binding`
   (`apps/vscode/src/sdk/__tests__/ace02c4.panel-receiving.witness.test.ts` ~L792-805) runs a
   foreign-premise approved ASK and records `decisionKind=ask`,
   `decisionSource=host_workspace_realpath_authority`, `approvalEvaluations=1`, `admissions=1`,
   `fixtureStarts=1`, `terminalCount=1`. The ACT requires a real stale / foreign / revoked
   receiving receipt / plan / grant / occurrence **refusal**, expressly *"not ordinary approved
   ASK with foreign evidence"*. Not established.
2. **N01 — rejection not measured.** `N01_malformed`
   (`sdk/packages/core/src/extensions/tools/ace02c4.panel-capture.witness.test.ts` ~L231-243)
   records `outcome="allow"` for a forged-scope entry, and `dispatchObserved: false` is a
   **literal constant** in the emission, not a measured counter. The required *"malformed /
   extra / forged scope rejected with measured zero receiving and starts"* is not established
   by this row. (The incumbent N01 registration-boundary refusal tests do pass — 10 tests in
   `ace02.direct-argv-admission.witness.test.ts` — but that is witness-test evidence, not the
   frozen correspondence row.)
3. **F02 — only one arm recorded.** `F02_neutral_legacy` records the legacy arm
   (`legacyRegistration: true`) only; the required **both** neutral paired arms are not
   recorded in the row. (The incumbent test *"F02 neutral: … completes identically in both
   arms"* passes.)
4. **F03 — no schema-vs-authority distinction.** `F03_negative_arms` records
   `baselineAdmissions`, `baselineStarts`, `repairedAdmissions`, `repairedStarts`,
   `repairedDecisionKind="ask"`; the required distinction between **schema refusal** and
   **authority refusal** is not recorded.

Closing these requires new row fields → a new declared manifest → a renewed compiled oracle,
verify, audit and mutation campaign → a renewed panel and seal. That work is outside this
report and was not started; no attestation in this ACT claims it.

## 10. Reopen conditions

1. Add a measured foreign / stale / revoked refusal observation for N06/Q3 (real receiving
   receipt / plan / grant / occurrence refusal), a measured N01 refusal counter (zero
   receiving, zero starts), the second F02 arm, and the F03 schema-vs-authority distinction.
2. Extend the Dafny harness to project the new declared fields; re-run `dafny verify`,
   `dafny audit`, and the C6 semantic mutation campaign.
3. Re-run the compiled oracle and the real panel; require exact equality at the new
   denominator with 0 admission errors; renew the actual-panel intended-cause controls.
4. Re-run the gates (`repository-hygiene`, `extension-typecheck`, scoped Biome) and re-seal.

