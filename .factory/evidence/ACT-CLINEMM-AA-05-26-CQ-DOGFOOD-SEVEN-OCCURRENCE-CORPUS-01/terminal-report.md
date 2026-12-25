# ACT-CLINEMM-AA-05-26-CQ-DOGFOOD-SEVEN-OCCURRENCE-CORPUS-01 — terminal report

Disposition: **D2 / bounded source qualification (partial)** — the corpus append,
additive formal model, compiled oracle, mutants, comparator and short gates are
complete and executed; the LIVE CQ acceptance runs and the complete production
projection rows remain OPEN with exact reopen conditions (see scoreboard).

## 1. Corpus denominator (W0)
- ENTRY HEAD d2089938dfbeebb68773676538985ac887150c29 / tree defc5aff99d7928539eab27961a32af1c0768aed, main, tracked CLEAN.
- Predecessor AA-05-25 ledger: 78 rows, sha256 2246afc1ed271ecc3ce7a48bbf6032468849edcb42155ffe6846898ca6389e0f; its SHA256SUMS verified 20/20 OK.
- Successor ledger: **85 rows**, 85 unique keys, prefix-78 JSON deep-equal to the frozen predecessor, sha256 0abef7d144097e5d2fa75ab5dbe24b2813fcb01e6fd9189f9ed870724d5c2039.
- per_cohort: I=7 J=7 K=25 L=5 M=5 N=6 O=5 P=4 Q=5 R=9 **S=7** (sum 85).
- Appended keys S01..S07; supporting observations excluded = 6 (OBS-01..OBS-06).
- No claim that a similar K/M shape never occurred before.

## 2. Seven-key table
See `w1/scoreboard.md`. Recurring families 3 (S01, S03, S04); new objectives 4
(S02 index projection, S05 nine-subject strict status, S06 keyed map, S07 check-mode
report integrity).

## 3. Source / production delta and necessity
**No production source change.** The ACT verdict is that the incumbent seams
already carry the in-scope generic decisions; the ACT therefore adds ONLY additive
proof/oracle/witness/comparator artifacts:
- `tools/formal-verification/verification/aa0526.cq-dogfood-workload.dfy` (F1..F7 model)
- `tools/formal-verification/verification/aa0526.correspondence-harness.dfy` (compiled oracle)
- `apps/vscode/src/sdk/aa0526.cq-dogfood-workload.witness.test.ts` (real-seam witness)
- `.factory/evidence/ACT-CLINEMM-AA-05-26-.../` (this directory)
No new CQ-specific tool, no approval exemption, no command whitelist, no workflow
DSL, no proof evaluator, no second evaluator.

## 4. Generic capability matrix and cross-domain reuse
| Capability | Relation | Exercised |
|---|---|---|
| bounded command execution -> terminal observation | F5 | real child processes: exit 0, exit 3, timeout, SIGKILL, stderr-separated |
| wrapper display vs producer exit | F5 | displayed EXIT=0 with unobserved producer exit is NOT success |
| structured result projection | F6 | exact/missing/duplicate/extra/incomplete keyed roster |
| domain-independent projection | F7 | same relation for CQ and non-CQ reports |
| raw-byte content digest | F3 | real sha256 over real accepted-receipts.index.json bytes |
| authority/readiness admission | F2/F4 | model-only decision relations |
- `f7-domains`: `sameRelation=true` is the cross-domain reuse witness.

## 5. Raw producer terminal vs structured verdict vs presentation
- Producer terminal: observed separately (real process status/signal) — never derived from display.
- Structured verdict: application-level, independent (`f7-domain`).
- Presentation: a projection; never modifies raw outcome.

## 6. CQ acceptance cases
- S05/S06 nine required subject IDs are declared in the ledger for both rows (exact
  identity, not positional order): vtk-kernel.renewal-budget, espc02.epistemic-progress-authority,
  sdt05.exact-content-search, sdt02.revision-safe-formatter, vtk-kernel.renewal-classification,
  vtk-kernel.renewal-decision, vtk-kernel.editor-auto-approval, vtk-kernel.local-receipt-gate,
  vtk-kernel.local-observed-subject.
- Live CQ strict/CI runs: **OPEN** (no live/paid provider run in this bounded ACT).
- The S05 displayed EXIT=0 is a SHELL WRAPPER exit (pipeline `| tail -40; echo EXIT=$?`),
  neither success nor failure of the freshness producer (OBS-04).

## 7. Formal qualification (W2)
- Pinned Dafny **4.11.0** (/run/current-system/sw/bin/dafny).
- `dafny verify` additive model: **97 verified, 0 errors**; `dafny audit`: **0 findings**.
- Semantic mutants: **7/7 rejected** (one per F1..F7), each at its intended obligation,
  no parse error / timeout accepted; baseline restored and re-verified (97 verified).
- Compiled oracle: `dafny run --target:py` 15 rows (`w2/oracle-rows.txt`).
- Witness observed: 5 rows (`w1/observed-rows.txt`).
- Comparator: `CORRESPONDENCE_PASS` (5 matched, 10 MODEL_ONLY, 0 mismatch); selftest
  rejects all 7 sensitivity controls (missing/extra/duplicate/malformed/mismatch/
  false_completion/wrong_denominator).
- Trusted external boundary: OS/process API, binary and Git state, cryptographic hash
  implementation and host clock are NOT established by the Dafny decision relation.

## 8. Short gates (W3)
- repository-hygiene: **PASS** on subject HEAD d32d8275c2683eeda9abcdf0b17ec7bcb2d38b1c / tree d81f2f36c683290463ea4f3cdc87d3686a1b72a3.
- extension-typecheck (`tsc --noEmit`): **EXIT=0** on the same subject.
- focused lint (biome, witness file): **EXIT=0**.
- Witness vitest: 4 passed.

## 9. Identities
- Qualifying source commit: see `w4/final-head.txt` (and w3 logs SUBJECT_HEAD).
- No fetch/merge/switch/reset/push performed.

## 10. Honest limitations
MODEL_SELECTION NOT_EXECUTED; LIVE NOT_OBSERVED; ARTIFACT UNBOUND; UX_IMPROVEMENT UNMEASURED.
Excluded as instructed: dogfood-feature conservation script, vscode:prepublish, full
qualify.sh, VSIX, packaging/install, hosted CQ runs, LQA, Tart, native OS enforcement,
live replay, paid provider trials.

## 11. Operator-only handoff
Live CQ strict freshness and CI check-mode runs on the real snapshot remain operator-
authorized work (exact reopen: run the incumbent CQ CLI in check/strict mode against a
unique ACT-owned output path; then a second ACT can promote those rows from OPEN).
