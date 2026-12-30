# ACT-CLINEMM-ALM-02-C5 — W3 fresh Dafny verify/audit and semantic mutants

Tool: Dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).
Committed qualifying subject for the campaign: `50fe1f0f14196f31df1ab8f0cd5f25a9903e32c5`
(tree `a2bfd0ee38b96cccd0fd8254049257ce8ca55393`). Repository sources are read-only in the
campaign; all mutants run in isolated /tmp copies (`/tmp/alm02c5-c2-mut`, `-c3-mut`, `-c4-mut`).
Campaign scripts adapted from the committed C4 w3 scripts (environmental paths/output destination
only; semantic transformations preserved) — `run-w3-campaign.sh`, `run-mutants-c2.sh`,
`run-mutants-c3.sh`, `run-mutants-c4.sh`; raw log `campaign-run.log`.

## Fresh verify + audit (committed bytes, pre-mutant)

| unit | verify | audit |
| --- | --- | --- |
| alm02c2.cwd-noop-composition.dfy | exit 0, 37 verified, 0 errors | exit 0, 0 findings |
| alm02c2.cwd-noop-composition.harness.dfy | exit 0, 23 verified, 0 errors | exit 0, 0 findings |
| alm02c2.correspondence-harness.dfy (compiled E oracle) | exit 0, 5 verified, 0 errors | exit 0, 0 findings |
| alm02c3.approval-relation.dfy | exit 0, 16 verified, 0 errors | exit 0, 0 findings |
| alm02c3.correspondence-harness.dfy | exit 0, 3 verified, 0 errors | exit 0, 0 findings |
| alm02c4.observed-relation.dfy | exit 0, 25 verified, 0 errors | exit 0, 0 findings |
| alm02c4.relation-harness.dfy | exit 0, 4 verified, 0 errors | exit 0, 0 findings |

Dependency closure (transitive formal includes) verified and audited separately:

| closure unit | verify | audit |
| --- | --- | --- |
| alm02c1.global-learn-activation.dfy | exit 0, 38 verified, 0 errors | exit 0, 0 findings |
| alm02.global-learn-lifecycle.dfy | exit 0, 50 verified, 0 errors | exit 0, 0 findings |
| alm01c2.receiving-consent.dfy | exit 0, 35 verified, 0 errors | exit 0, 0 findings |
| alm01c1.learn-admission.dfy | exit 0, 19 verified, 0 errors | exit 0, 0 findings |

Per-unit transcripts: `verify-*.txt`, `audit-*.txt`. Explicit E-harness denominator: 5 verified,
0 findings (no invented count). Six reported C4 units conserve 37/23/16/3/25/4 = 108 verified.

## Semantic mutants renewed (28/28 killed)

- C2 M01–M11 (11/11): each mutated model fails verification with semantic errors
  (`model_exit=4`); each harness run stays exit 0 (harness unaffected, as in C2).
  `c2-mutants-renewed.txt`.
- C3 MC01–MC07 (7/7): each mutated model fails verification (`model_exit=4`); abstract
  predicate scope as in C4. `c3-mutants-renewed.txt`.
- C4 M4.1–M4.8 (10/10, incl. M4.8 against the strengthened frozen lemmas): each fails
  verification with semantic errors (`model_exit=4`). `c4-mutants.txt`.
- Total 28/28 semantic kills, 0 survivors. All failures are verifier errors on semantic
  obligations (postcondition/assertion), not parser/import/tooling/timeout failures.

## Restore / post-mutant fresh verify+audit GREEN

No repository byte was mutated (mutants on /tmp copies). A fresh post-mutant campaign on the
restored committed subject (`postrestore-campaign.log`, `postrestore-verify-*.txt`,
`postrestore-audit-*.txt`, `postrestore-check.sh`) re-verified all seven mandatory units:
37/23/5/16/3/25/4 verified, 0 errors, 0 audit findings. Restored hashes are byte-identical to
the frozen manifest values (`immutable-bytes.txt`).

## Immutable formal / corpus bytes

`git diff --name-only d3d77c13..HEAD` lists only five ACT-owned qualification TS files
(`alm02c4.correspondence-runner.ts`, `alm02c4.trace-admission.ts`,
`alm02c5.control-roster.ts`, `alm02c5.necessity-ablation.ts`,
`alm02c5.receipt-controls.ts`). No `.dfy` byte and no corpus path changed. Frozen formal
sha256 values match the C2/C3 frozen manifest: `alm02c2.cwd-noop-composition.dfy`
`21f46d71…`; `alm02c2.cwd-noop-composition.harness.dfy` `0e2f2e61…`;
`alm02c2.correspondence-harness.dfy` `04612e63…`; `alm02c3.approval-relation.dfy`
`f685b992…`; `alm02c3.correspondence-harness.dfy` `8558ab04…`;
`alm02c4.observed-relation.dfy` `570b3884…`; `alm02c4.relation-harness.dfy` `885c53cd…`.

Required vocabulary: PRODUCTION_DELTA=NONE; CORPUS_DELTA=NONE; EXISTING_FORMAL_MODEL_DELTA=NONE;
NEW_FORMAL_MODEL_DELTA=NONE; FORMAL_HARNESS_DELTA=NONE.
